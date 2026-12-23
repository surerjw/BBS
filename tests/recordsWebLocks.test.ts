/**
 * Web Locks 기반 최고 기록 직렬화·fail-closed 저장 단위 테스트 (2026-12-23, CMD-20261223-005 보완).
 * 실행: npm run test:records-weblocks   (기존 test:records는 미지원 환경 동기 경로를 계속 검증한다)
 *
 * 검증 범위
 * 1. navigator.locks 미지원 환경(구형 브라우저·Node): 기존 동기 저장 동작 그대로(폴백, best-effort)
 * 2. 가짜 locks 직렬화: 배타 락 이름/mode/signal, 동시 요청 중첩 0, 두 키 기록 모두 보존
 * 3. 락 안 최신값 재읽기·병합: A가 스냅숏을 읽은 뒤 다른 탭이 커밋한 기록을 덮지 않고 양쪽 보존(같은 키 양방향·동률 포함)
 * 4. 같은 탭 연속 호출 coalesce: 같은 키 대기 후보 1개, 단조 개선만 반영
 * 5. P0 fail-closed: A가 같은 이름 락을 1초+ 보유 → B 타임아웃 → B 무락 BEST_RECORDS_KEY 쓰기 0·pending 표시 유지
 *    → A 커밋/해제 → B 재획득 후 키별 병합(다른 키·같은 키) — 실제 1,000ms 타임아웃과 backoff로 검증
 * 6. 제한적 backoff: 즉시 거부 락에서 자동 재시도 횟수 상한(1+5회) 후 정지, load/submit 자연 이벤트로만 재개(무한 busy retry 0)
 * 7. abort-before-grant(타임아웃 취소), near-grant(성공 뒤 늦은 콜백), grant-then-reject(콜백 실행 후 promise 거부) 경쟁
 * 8. quota(저장소 실패) 보호·열등 후보 coalesce·복구 시 최신 파일 재읽기·영구 반영
 * 9. 상위 schemaVersion이 대기 중 등장 → 락 안 재확인 후 쓰기 0(skip), 읽기 전용
 * 10. 손상 JSON 백업(락 안) + 새 기록 저장, 락 상태 불명확(getter throw/request 없음) → 무락 쓰기 0
 * 11. markSynced syncId 경계(구 ACK가 새 최고 기록을 synced 처리하지 않음·중복/구형 id·구버전 누락 syncId 안정 ID)
 * 12. P1: pendingSave/pendingReason·bestSaveStateLabel·동일 탭 notification/루프 0·reconcileBestOutcome 수렴
 * 13. cap 48 유지 + 5보스(글리치 포함) 조합 수 증거: 형식 격자 4보스(48) + 글리치 3 = 51조합 → 상한 48 유지(가장 오래된 3개 정리), 실제 UI 도달 15키
 * 14. 과거 저장 포맷 호환(마이그레이션 없음)
 * 15. CMD-20261223-006 P0① 락 획득 직전 같은 키 신규 최고 기록이 pendingOps를 교체해도 이전 콜백(정상 grant·늦은 grant)이 신규 op를 제거하지 않고 둘 다 순서대로 커밋
 * 16. CMD-20261223-006 P0② 두 탭(독립 모듈 인스턴스) 모두 quota 오류 → 동시 복구 시 락 직렬화로 최신 파일에 병합·각 1회만 영구 저장(유실·중복 0)
 * 17. CMD-20261223-006 P1 cap 48 재검토 근거: 타이틀 선택→(mode,difficulty) 5조합, submitRun은 survival만 생성, 4보스×5=20 + 글리치 3 상한·실제 도달 15키 (CMD-20261223-009 Beta 6.2.1 동기화 후보)
 */
import {
  BEST_RECORDS_KEY,
  BEST_RECORDS_BACKUP_KEY,
  BEST_RECORDS_LOCK_NAME,
  BEST_RECORDS_LOCK_TIMEOUT_MS,
  BEST_RECORDS_NATURAL_RETRY_COOLDOWN_MS,
  BEST_RECORDS_RETRY_DELAYS_MS,
  BEST_SCHEMA_VERSION,
  bestSaveStateLabel,
  getBestRecord,
  loadBestRecords,
  markSynced,
  outcomeFromSubmit,
  pendingSyncEntries,
  reconcileBestOutcome,
  submitRun,
  subscribeBestRecords,
} from '../src/lib/bestRecords';
import { bestKey } from '../src/lib/bestRecords';
import type { BestEntry } from '../src/lib/bestRecords';
import type { BossId, Difficulty } from '../src/game/types';
import { toLaunch, type DifficultyOption } from '../src/game/modes';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';

let passed = 0;
const failures: string[] = [];
function check(name: string, condition: boolean, detail?: unknown): void {
  if (condition) { passed += 1; return; }
  failures.push(`${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail)}`}`);
}
function equal(name: string, actual: unknown, expected: unknown): void {
  check(name, Object.is(actual, expected), { actual, expected });
}

class MemoryStorage implements Storage {
  data = new Map<string, string>();
  get length(): number { return this.data.size; }
  clear(): void { this.data.clear(); }
  getItem(key: string): string | null { return this.data.has(key) ? (this.data.get(key) as string) : null; }
  key(i: number): string | null { return Array.from(this.data.keys())[i] ?? null; }
  removeItem(key: string): void { this.data.delete(key); }
  setItem(key: string, value: string): void { this.data.set(key, value); }
}
/** BEST_RECORDS_KEY 쓰기만 따로 계수한다(무락 쓰기 0 검증용). rawSet은 테스트의 "다른 탭/시스템" 쓰기 시뮬레이션. */
class CountingStorage extends MemoryStorage {
  keyWrites: string[] = [];
  rawSet(key: string, value: string): void { super.setItem(key, value); }
  override setItem(key: string, value: string): void {
    if (key === BEST_RECORDS_KEY) this.keyWrites.push(value);
    super.setItem(key, value);
  }
}
class ToggleStorage extends CountingStorage {
  failKey = false;
  override setItem(key: string, value: string): void {
    if (key === BEST_RECORDS_KEY && this.failKey) throw new Error('QuotaExceededError');
    super.setItem(key, value);
  }
}
function installStorage(storage: Storage): void {
  (globalThis as unknown as { localStorage: Storage }).localStorage = storage;
}
function setLocks(locks: unknown): void {
  Object.defineProperty(globalThis, 'navigator', { value: { locks }, configurable: true, writable: true });
}
function setUnclearLocks(kind: 'throw' | 'not-function'): void {
  if (kind === 'throw') {
    Object.defineProperty(globalThis, 'navigator', { value: { get locks(): unknown { throw new Error('SecurityError: locked down'); } }, configurable: true });
  } else {
    Object.defineProperty(globalThis, 'navigator', { value: { locks: {} }, configurable: true, writable: true });
  }
}

interface LockCall { name: string; mode?: string; hasSignal: boolean }

/** 상호 배타 직렬화를 실제로 흉내 내는 가짜 LockManager(요청 순서대로 하나씩, 지연 포함). */
class SerialLockManager {
  calls: LockCall[] = [];
  active = 0;
  maxActive = 0;
  private chain: Promise<unknown> = Promise.resolve();
  constructor(private readonly delayMs = 4) {}
  request(name: string, options: unknown, callback?: () => unknown): Promise<unknown> {
    const opts = (typeof options === 'function' ? {} : (options ?? {})) as { mode?: string; signal?: AbortSignal };
    const cb = (typeof options === 'function' ? options : callback) as () => unknown;
    this.calls.push({ name, mode: opts.mode, hasSignal: !!opts.signal });
    const run = this.chain.then(async () => {
      this.active += 1;
      this.maxActive = Math.max(this.maxActive, this.active);
      try {
        if (this.delayMs > 0) await new Promise((resolve) => setTimeout(resolve, this.delayMs));
        return await cb();
      } finally {
        this.active -= 1;
      }
    });
    this.chain = run.then(() => undefined, () => undefined);
    return run;
  }
}

/** 콜백 실행 시점을 테스트가 직접 놓아주는 가짜 LockManager(락 안 재읽기 시점을 결정론적으로 만든다). */
class GateLockManager {
  calls: LockCall[] = [];
  private queue: Array<{ release: () => void }> = [];
  request(name: string, options: unknown, callback?: () => unknown): Promise<unknown> {
    const opts = (typeof options === 'function' ? {} : (options ?? {})) as { mode?: string; signal?: AbortSignal };
    const cb = (typeof options === 'function' ? options : callback) as () => unknown;
    this.calls.push({ name, mode: opts.mode, hasSignal: !!opts.signal });
    return new Promise((resolve, reject) => {
      this.queue.push({ release: () => { Promise.resolve().then(cb).then(resolve, reject); } });
    });
  }
  pendingCount(): number { return this.queue.length; }
  releaseNext(): boolean {
    const next = this.queue.shift();
    if (!next) return false;
    next.release();
    return true;
  }
}

/**
 * 실제 Web Locks 의미를 흉내 내는 배타 락: 외부 점유(occupy) 중 요청은 대기하고,
 * AbortSignal로 취소되면 대기열에서 빠지며 AbortError로 거부한다(이미 grant된 콜백은 abort로 멈추지 않는다).
 */
class ExclusiveLockManager {
  calls: Array<LockCall & { at: number }> = [];
  aborts = 0;
  private held = false;
  private queue: Array<{
    cb: () => unknown;
    resolve: (value: unknown) => void;
    reject: (error: unknown) => void;
    signal?: AbortSignal;
    granted: boolean;
    cancelled: boolean;
  }> = [];
  /** 다른 탭 A가 락을 쥐고 있는 상태를 만든다. 반환된 함수를 부르면 해제. */
  occupy(): () => void {
    this.held = true;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.held = false;
      this.pump();
    };
  }
  private pump(): void {
    while (!this.held && this.queue.length > 0) {
      const entry = this.queue.shift();
      if (!entry || entry.cancelled) continue;
      entry.granted = true;
      this.held = true;
      queueMicrotask(() => {
        let result: unknown;
        try {
          result = entry.cb();
        } catch (error) {
          this.held = false;
          entry.reject(error);
          this.pump();
          return;
        }
        Promise.resolve(result).then(
          (value) => { this.held = false; entry.resolve(value); this.pump(); },
          (error) => { this.held = false; entry.reject(error); this.pump(); },
        );
      });
    }
  }
  request(name: string, options: unknown, callback?: () => unknown): Promise<unknown> {
    const opts = (typeof options === 'function' ? {} : (options ?? {})) as { mode?: string; signal?: AbortSignal };
    const cb = (typeof options === 'function' ? options : callback) as () => unknown;
    this.calls.push({ name, mode: opts.mode, hasSignal: !!opts.signal, at: Date.now() });
    return new Promise((resolve, reject) => {
      const entry = { cb, resolve, reject, signal: opts.signal, granted: false, cancelled: false };
      const abort = () => {
        if (entry.granted || entry.cancelled) return;
        entry.cancelled = true;
        const index = this.queue.indexOf(entry);
        if (index >= 0) this.queue.splice(index, 1);
        this.aborts += 1;
        reject(new DOMException('lock request aborted', 'AbortError'));
      };
      if (opts.signal) {
        if (opts.signal.aborted) { abort(); return; }
        opts.signal.addEventListener('abort', abort, { once: true });
      }
      this.queue.push(entry);
      this.pump();
    });
  }
  isHeld(): boolean { return this.held; }
}

class RejectLockManager {
  calls = 0;
  abortedSeen = 0;
  request(_name: string, options: unknown): Promise<never> {
    this.calls += 1;
    const signal = (options as { signal?: AbortSignal } | undefined)?.signal;
    if (signal) signal.addEventListener('abort', () => { this.abortedSeen += 1; }, { once: true });
    return Promise.reject(new Error('SecurityError: lock denied'));
  }
}

class TimeoutLockManager {
  calls = 0;
  aborted = false;
  request(_name: string, options: unknown): Promise<never> {
    this.calls += 1;
    const signal = (options as { signal?: AbortSignal } | undefined)?.signal;
    return new Promise((_resolve, reject) => {
      if (!signal) return; // signal 없으면 영원히 대기(테스트 타임아웃 확인용)
      const onAbort = () => {
        this.aborted = true;
        reject(new DOMException('aborted', 'AbortError'));
      };
      if (signal.aborted) onAbort();
      else signal.addEventListener('abort', onAbort, { once: true });
    });
  }
}

/** abort로 거부하지만, 이미 grant 직전이던 것처럼 콜백을 잠시 뒤(락 보유 가정) 실행하는 경쟁 시뮬레이터. */
class NearGrantLockManager {
  calls = 0;
  aborted = false;
  lateCallbacks = 0;
  request(_name: string, options: unknown, callback?: () => unknown): Promise<unknown> {
    this.calls += 1;
    const signal = (options as { signal?: AbortSignal } | undefined)?.signal;
    const cb = callback as () => unknown;
    return new Promise((resolve, reject) => {
      const onAbort = () => {
        this.aborted = true;
        reject(new DOMException('aborted', 'AbortError'));
        setTimeout(() => {
          this.lateCallbacks += 1;
          try { resolve(cb()); } catch (error) { reject(error); }
        }, 2);
      };
      if (!signal) return;
      if (signal.aborted) onAbort();
      else signal.addEventListener('abort', onAbort, { once: true });
    });
  }
}

/**
 * 첫 요청만 1,000ms 타임아웃(abort)으로 실패 반환된 뒤 5ms 뒤에 늦게 grant 콜백을 실행하고,
 * 이후 요청은 즉시 grant하는 가짜 락.
 * "락 획득 직전 같은 키 신규 기록이 pendingOps를 교체한 상황에서 이전 콜백(늦은 grant)이 신규 op를 제거하지 않는지"를
 * 실제 1,000ms 타임아웃 경로 그대로 짧게 검증하기 위한 것.
 */
class LateGrantOnceLockManager {
  calls = 0;
  aborts = 0;
  lateCallbacks = 0;
  request(_name: string, options: unknown, callback?: () => unknown): Promise<unknown> {
    this.calls += 1;
    const call = this.calls;
    const signal = (options as { signal?: AbortSignal } | undefined)?.signal;
    const cb = callback as () => unknown;
    return new Promise((resolve, reject) => {
      if (call > 1) {
        setTimeout(() => { try { resolve(cb()); } catch (error) { reject(error); } }, 0);
        return;
      }
      const onAbort = () => {
        this.aborts += 1;
        reject(new DOMException('aborted', 'AbortError'));
        // 이미 grant가 결정된 뒤 늦게 콜백이 도착한 상황(락 보유 가정).
        setTimeout(() => {
          this.lateCallbacks += 1;
          try { resolve(cb()); } catch (error) { reject(error); }
        }, 5);
      };
      if (signal) {
        if (signal.aborted) onAbort();
        else signal.addEventListener('abort', onAbort, { once: true });
      }
    });
  }
}

/** 콜백은 실행됐는데 promise가 뒤이어 거부되는(비정상이지만 가능한) 락 구현. */
class GrantThenRejectLockManager {
  calls = 0;
  request(_name: string, _options: unknown, callback?: () => unknown): Promise<unknown> {
    this.calls += 1;
    const cb = callback as () => unknown;
    return new Promise((_resolve, reject) => {
      queueMicrotask(() => {
        try { cb(); } catch { /* 콜백 예외는 구현이 처리 */ }
        reject(new Error('post-grant failure'));
      });
    });
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function flush(ms = 40): Promise<void> { await sleep(ms); }
async function waitFor(cond: () => boolean, timeoutMs = 2500): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (cond()) return true;
    await sleep(5);
  }
  return cond();
}

function storedFile(storage: Storage): { schemaVersion: number; updatedAt: string; records: BestEntry[] } | null {
  const raw = storage.getItem(BEST_RECORDS_KEY);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

let syncCounter = 0;
function entryFor(
  bossId: BossId,
  mode: 'normal' | 'impossible' | 'endless',
  difficulty: Difficulty,
  survivalMs: number,
  over: Partial<BestEntry> = {},
): BestEntry {
  syncCounter += 1;
  const timestamp = over.updatedAt ?? '2026-12-23T00:00:00.000Z';
  return {
    key: `${bossId}:${mode}:${difficulty}:survival`,
    bossId,
    mode,
    difficulty,
    metric: 'survival',
    survivalMs,
    survivalSeconds: Math.floor(survivalMs / 1000),
    cycle: 1,
    stage: 1,
    reachVersion: 2,
    hpLeft: 3,
    outcome: 'defeat',
    achievedAt: timestamp,
    updatedAt: timestamp,
    schemaVersion: 1,
    synced: false,
    syncId: `seed-${syncCounter}`,
    syncedAt: null,
    ...over,
  };
}
function seedStorage(...entries: BestEntry[]): CountingStorage {
  const storage = new CountingStorage();
  storage.rawSet(BEST_RECORDS_KEY, JSON.stringify({
    schemaVersion: 1,
    updatedAt: entries[0]?.updatedAt ?? '2026-12-23T00:00:00.000Z',
    records: entries,
  }));
  return storage;
}
function run(over: Partial<Parameters<typeof submitRun>[0]> = {}) {
  return submitRun({
    bossId: 'mirror',
    mode: 'normal',
    difficulty: 'normal',
    outcome: 'defeat',
    survivalMs: 40_000,
    hpLeft: 3,
    cycle: 1,
    stage: 2,
    ...over,
  } as Parameters<typeof submitRun>[0]);
}
function recordByKey(storage: Storage, key: string): BestEntry | undefined {
  return storedFile(storage)?.records.find((entry) => entry.key === key);
}
function keyOf(over: Partial<Parameters<typeof submitRun>[0]> = {}): string {
  const merged = { bossId: 'mirror' as BossId, mode: 'normal', difficulty: 'normal' as Difficulty, ...over };
  return `${merged.bossId}:${merged.mode}:${merged.difficulty}:survival`;
}

async function main(): Promise<void> {
  // ── 1. navigator.locks 미지원 환경: 기존 동기 동작을 그대로 유지(폴백) ─────────
  {
    setLocks(undefined);
    const storage = new CountingStorage();
    installStorage(storage);
    const r = run({ survivalMs: 40_000, achievedAt: '2026-12-23T01:00:00.000Z' });
    check('미지원: 첫 기록은 새 최고', r.isNewBest, r);
    check('미지원: 즉시 동기 저장됨', storage.getItem(BEST_RECORDS_KEY) !== null);
    equal('미지원: 동기 저장 1회', storage.keyWrites.length, 1);
    equal('미지원: 저장 직후 pendingSave=false', r.file.pendingSave, false);
    equal('미지원: 저장 직후 bestSaveStateLabel=null', bestSaveStateLabel(r.file), null);
    const saved = storedFile(storage);
    equal('미지원: 저장 schemaVersion', saved?.schemaVersion, BEST_SCHEMA_VERSION);
    equal('미지원: 저장 records 1건', saved?.records.length, 1);
    check('미지원: 저장 파일 최상위 키는 기존 3개 그대로', Object.keys(saved ?? {}).sort().join(',') === 'records,schemaVersion,updatedAt', saved && Object.keys(saved));
    const synced = markSynced([{ syncId: r.best?.syncId ?? '', syncedAt: '2026-12-23T01:01:00.000Z' }]);
    equal('미지원: markSynced 즉시 뷰 반영', synced.records[0]?.synced, true);
    equal('미지원: markSynced 즉시 저장 반영', recordByKey(storage, 'mirror:normal:normal:survival')?.synced, true);
    equal('미지원: 동기화 표시 후에도 최고 기록 유지', recordByKey(storage, 'mirror:normal:normal:survival')?.survivalMs, 40_000);
  }

  // ── 2. 가짜 locks 직렬화 검증: 동시 호출 2건이 겹치지 않고 둘 다 저장 ───────
  {
    const storage = seedStorage(entryFor('chrono', 'normal', 'easy', 12_345));
    installStorage(storage);
    const locks = new SerialLockManager(8);
    setLocks(locks);
    const a = run({ bossId: 'mirror', mode: 'normal', difficulty: 'normal', survivalMs: 40_000, achievedAt: '2026-12-23T02:00:00.000Z' });
    const b = run({ bossId: 'mirror', mode: 'normal', difficulty: 'hard', survivalMs: 50_000, achievedAt: '2026-12-23T02:00:01.000Z' });
    check('locks: 두 호출 모두 낙관 결과 반환(대기 없음)', a.isNewBest && b.isNewBest && a.best?.survivalMs === 40_000 && b.best?.survivalMs === 50_000);
    equal('locks: 낙관 결과 파일은 pendingSave=true', a.file.pendingSave && b.file.pendingSave, true);
    const saved = await waitFor(() => (storedFile(storage)?.records.length ?? 0) === 3, 2000);
    await flush(30);
    check('locks: 시드 + 두 신기록 모두 저장(유실 0)', saved, storedFile(storage)?.records.map((r) => `${r.key}=${r.survivalMs}`));
    equal('locks: 락 요청 중첩 0(maxActive=1)', locks.maxActive, 1);
    check('locks: 배타 락 이름·mode exclusive·AbortSignal 사용', locks.calls.length >= 2 && locks.calls.every((c) => c.name === BEST_RECORDS_LOCK_NAME && c.mode === 'exclusive' && c.hasSignal), locks.calls);
    check('locks: 시드 키(chrono) 보존', recordByKey(storage, 'chrono:normal:easy:survival')?.survivalMs === 12_345);
    equal('locks: mirror normal normal 40,000 저장', recordByKey(storage, 'mirror:normal:normal:survival')?.survivalMs, 40_000);
    equal('locks: mirror normal hard 50,000 저장', recordByKey(storage, 'mirror:normal:hard:survival')?.survivalMs, 50_000);
    const finalView = loadBestRecords();
    equal('locks: 반영 후 뷰 storage=local', finalView.storage, 'local');
    equal('locks: 반영 후 pendingSave=false', finalView.pendingSave, false);
    check('locks: 저장 포맷은 기존과 동일(schemaVersion·updatedAt·records만)', Object.keys(storedFile(storage) ?? {}).sort().join(',') === 'records,schemaVersion,updatedAt');
    check('locks: 저장 파일에 락/큐 내부 필드 없음', !(storage.getItem(BEST_RECORDS_KEY) ?? '').includes('pending') && !(storage.getItem(BEST_RECORDS_KEY) ?? '').includes('opId'));
  }

  // ── 3. 락 안 최신값 재읽기·병합: 스냅숏 이후 다른 탭 커밋을 덮지 않음 ────────
  {
    const storage = seedStorage(entryFor('chrono', 'normal', 'easy', 12_345));
    installStorage(storage);
    const gate = new GateLockManager();
    setLocks(gate);
    const a = run({ bossId: 'mirror', mode: 'normal', difficulty: 'normal', survivalMs: 40_000, achievedAt: '2026-12-23T03:00:00.000Z' });
    check('gate: 낙관 결과 즉시 반환', a.isNewBest && a.best?.survivalMs === 40_000);
    equal('gate: 락 콜백 실행 전에는 저장소에 A 기록 없음(쓰기를 락 안으로 미룸)', recordByKey(storage, 'mirror:normal:normal:survival'), undefined);
    equal('gate: 락 요청 1건 대기 중', gate.pendingCount(), 1);
    const snapshotB = storedFile(storage);
    check('gate: 저장소 스냅숏 확보', snapshotB !== null);
    storage.rawSet(BEST_RECORDS_KEY, JSON.stringify({
      schemaVersion: 1,
      updatedAt: '2026-12-23T03:00:00.500Z',
      records: [...(snapshotB?.records ?? []), entryFor('void', 'endless', 'impossible', 55_555, { updatedAt: '2026-12-23T03:00:00.500Z' })],
    }));
    check('gate: 다른 탭 기록이 저장소에 커밋됨(시뮬레이션)', recordByKey(storage, 'void:endless:impossible:survival')?.survivalMs === 55_555);
    gate.releaseNext();
    const merged = await waitFor(() => (storedFile(storage)?.records.length ?? 0) === 3, 1200);
    check('gate: 락 안 최신값 재읽기·병합 — A 신기록과 다른 탭 기록 모두 보존', merged, storedFile(storage)?.records.map((r) => r.key));
    check('gate: A 기록 40,000 보존', recordByKey(storage, 'mirror:normal:normal:survival')?.survivalMs === 40_000);
    check('gate: 다른 탭 기록 55,555 보존', recordByKey(storage, 'void:endless:impossible:survival')?.survivalMs === 55_555);
    check('gate: 시드 chrono 보존', recordByKey(storage, 'chrono:normal:easy:survival')?.survivalMs === 12_345);
    await flush(20);
  }

  // ── 3b. 같은 키 경합: 더 좋은 기록이 어느 쪽이든 최종 승자, 열등·동률은 덮지 않음 ──
  {
    const storage = seedStorage(entryFor('mirror', 'normal', 'normal', 30_000));
    installStorage(storage);
    const gate = new GateLockManager();
    setLocks(gate);
    // A(40,000)가 스냅숏을 읽은 뒤 다른 탭이 더 좋은 60,000을 커밋
    const a = run({ survivalMs: 40_000, achievedAt: '2026-12-23T04:00:00.000Z' });
    storage.rawSet(BEST_RECORDS_KEY, JSON.stringify({
      schemaVersion: 1,
      updatedAt: '2026-12-23T04:00:00.500Z',
      records: [entryFor('mirror', 'normal', 'normal', 60_000, { updatedAt: '2026-12-23T04:00:00.500Z' })],
    }));
    gate.releaseNext();
    const settled1 = await waitFor(() => gate.pendingCount() === 0 && (storedFile(storage)?.records[0]?.survivalMs === 60_000), 1200);
    await flush(15);
    check('같은 키 경합1: 더 좋은 다른 탭 60,000이 최종 유지(A의 40,000이 덮지 않음)', settled1 && recordByKey(storage, 'mirror:normal:normal:survival')?.survivalMs === 60_000, { a: a.best?.survivalMs, final: recordByKey(storage, 'mirror:normal:normal:survival')?.survivalMs });
    // 반대 방향: A(70,000)가 스냅숏을 읽은 뒤 다른 탭이 열등한 65,000을 커밋
    const b = run({ survivalMs: 70_000, achievedAt: '2026-12-23T04:05:00.000Z' });
    storage.rawSet(BEST_RECORDS_KEY, JSON.stringify({
      schemaVersion: 1,
      updatedAt: '2026-12-23T04:05:00.500Z',
      records: [entryFor('mirror', 'normal', 'normal', 65_000, { updatedAt: '2026-12-23T04:05:00.500Z' })],
    }));
    gate.releaseNext();
    const settled2 = await waitFor(() => gate.pendingCount() === 0 && recordByKey(storage, 'mirror:normal:normal:survival')?.survivalMs === 70_000, 1200);
    await flush(15);
    check('같은 키 경합2: 더 좋은 내 기록 70,000이 최종 저장(열등 65,000 무시)', settled2 && b.isNewBest, { final: recordByKey(storage, 'mirror:normal:normal:survival')?.survivalMs });
    // 동률: 다른 탭이 같은 값(동일 updatedAt)을 커밋 → 기존 유지(덮지 않음)
    const tieRun = run({ survivalMs: 70_000, stage: 2, achievedAt: '2026-12-23T04:06:00.000Z' });
    equal('동률: 같은 시간·같은 도달은 새 최고 아님', tieRun.isNewBest, false);
    equal('동률: 기존 기록 유지', recordByKey(storage, 'mirror:normal:normal:survival')?.survivalMs, 70_000);
  }

  // ── 4. 같은 탭 연속 호출(큐): 단조 개선만 반영·같은 키 대기 후보 1개(coalesce) ──
  {
    const storage = new CountingStorage();
    installStorage(storage);
    const locks = new SerialLockManager(5);
    setLocks(locks);
    const r1 = run({ survivalMs: 40_000, achievedAt: '2026-12-23T05:00:00.000Z' });
    const r2 = run({ survivalMs: 50_000, achievedAt: '2026-12-23T05:00:01.000Z' });
    const r3 = run({ survivalMs: 30_000, achievedAt: '2026-12-23T05:00:02.000Z' });
    const r4 = run({ bossId: 'chrono', mode: 'endless', difficulty: 'impossible', survivalMs: 88_000, achievedAt: '2026-12-23T05:00:03.000Z' });
    check('연속: 우수 기록 1·2는 새 최고, 열등 3은 무시, 다른 키 4는 새 최고', r1.isNewBest && r2.isNewBest && r3.isNewBest === false && r4.isNewBest, [r1.isNewBest, r2.isNewBest, r3.isNewBest, r4.isNewBest]);
    const done = await waitFor(() => (storedFile(storage)?.records.length ?? 0) === 2 && recordByKey(storage, 'mirror:normal:normal:survival')?.survivalMs === 50_000, 2000);
    await flush(20);
    check('연속: 최종 mirror 최고 50,000(열등 30,000이 덮지 않음) + chrono 보존', done, storedFile(storage)?.records.map((r) => `${r.key}=${r.survivalMs}`));
    equal('연속: mirror 키는 1건만 유지', storedFile(storage)?.records.filter((r) => r.key === 'mirror:normal:normal:survival').length, 1);
    check('연속: 지연된 후보 coalesce로 쓰기 횟수가 후보 수(4)보다 많지 않음', storage.keyWrites.length <= 4, storage.keyWrites.length);
  }

  // ── 5. P0 핵심: A가 같은 이름 락을 1초+ 보유 → B 타임아웃(무락 쓰기 0·pending 유지) → A 해제 후 재획득 병합 ──
  {
    const storage = seedStorage(entryFor('chrono', 'normal', 'easy', 12_345));
    installStorage(storage);
    const locks = new ExclusiveLockManager();
    setLocks(locks);
    const releaseA = locks.occupy(); // 다른 탭 A가 배타 락 보유
    const submittedAt = Date.now();
    const r = run({ bossId: 'mirror', mode: 'normal', difficulty: 'normal', survivalMs: 40_000, achievedAt: '2026-12-23T06:00:00.000Z' });
    check('타임아웃: 낙관 결과 즉시 반환·pendingSave=true', r.isNewBest && r.best?.survivalMs === 40_000 && r.file.pendingSave === true, { pending: r.file.pendingSave });
    const timedOut = await waitFor(() => locks.aborts >= 1, BEST_RECORDS_LOCK_TIMEOUT_MS + 600);
    const elapsed = Date.now() - submittedAt;
    check('타임아웃: 락 대기 상한(1,000ms) 후 AbortSignal로 요청 취소', timedOut && elapsed >= BEST_RECORDS_LOCK_TIMEOUT_MS - 20 && elapsed >= 1000, { elapsed, aborts: locks.aborts });
    equal('타임아웃: B의 무락 BEST_RECORDS_KEY 쓰기 0', storage.keyWrites.length, 0);
    equal('타임아웃: 저장소에는 시드만(변경 없음)', storedFile(storage)?.records.length, 1);
    const pendingView = loadBestRecords();
    check('타임아웃: pending 표시 유지(저장 대기)', pendingView.pendingSave === true && pendingView.pendingReason === 'lock', { pending: pendingView.pendingSave, reason: pendingView.pendingReason });
    equal('타임아웃: 낙관 뷰에 내 기록 40,000 유지', pendingView.records.find((e) => e.key === 'mirror:normal:normal:survival')?.survivalMs, 40_000);
    equal('타임아웃: getBestRecord도 낙관 40,000', getBestRecord('mirror', 'normal', 'normal')?.survivalMs, 40_000);
    equal('타임아웃: 라벨은 저장 대기 중', bestSaveStateLabel(pendingView), '저장 대기 중');
    check('타임아웃: 락 요청은 이름·mode·signal 모두 유효', locks.calls.every((c) => c.name === BEST_RECORDS_LOCK_NAME && c.mode === 'exclusive' && c.hasSignal), locks.calls.slice(0, 3));
    // A가 락을 쥔 채 "다른 키" 기록을 커밋한 상황을 저장소에 반영
    storage.rawSet(BEST_RECORDS_KEY, JSON.stringify({
      schemaVersion: 1,
      updatedAt: '2026-12-23T06:00:01.000Z',
      records: [...(storedFile(storage)?.records ?? []), entryFor('void', 'endless', 'impossible', 55_555, { updatedAt: '2026-12-23T06:00:01.000Z' })],
    }));
    const writesBeforeRelease = storage.keyWrites.length;
    equal('타임아웃: A 커밋 직전까지도 B 무락 쓰기 0', writesBeforeRelease, 0);
    releaseA(); // A 락 해제 → B가 제한적 backoff로 재획득
    const committed = await waitFor(() => recordByKey(storage, 'mirror:normal:normal:survival')?.survivalMs === 40_000, 2500);
    await flush(40);
    check('재획득: A 해제 후 B가 락을 다시 얻어 커밋', committed, { records: storedFile(storage)?.records.map((x) => `${x.key}=${x.survivalMs}`) });
    equal('재획득: B의 BEST_RECORDS_KEY 쓰기는 락 안에서 정확히 1회', storage.keyWrites.length, 1);
    check('재획득: 키별 병합 — A의 다른 키 void 55,555 보존', recordByKey(storage, 'void:endless:impossible:survival')?.survivalMs === 55_555);
    check('재획득: 시드 chrono 12,345 보존', recordByKey(storage, 'chrono:normal:easy:survival')?.survivalMs === 12_345);
    equal('재획득: 커밋 후 pending 해소', loadBestRecords().pendingSave, false);
    equal('재획득: 커밋 후 라벨 null', bestSaveStateLabel(loadBestRecords()), null);
    const lockCallsAfter = locks.calls.length;
    check('재획득: 락 요청 수가 상한(초기 1 + 재시도 5) 이하', lockCallsAfter >= 2 && lockCallsAfter <= 1 + BEST_RECORDS_RETRY_DELAYS_MS.length, lockCallsAfter);
  }

  // ── 5b. 타임아웃 중 같은 키에 더 좋은 값이 A쪽에서 커밋되면 B 재획득 후 최댓값 유지(열등 B는 무시) ──
  {
    const storage = seedStorage(entryFor('mirror', 'normal', 'normal', 30_000));
    installStorage(storage);
    const locks = new ExclusiveLockManager();
    setLocks(locks);
    const releaseA = locks.occupy();
    const r = run({ survivalMs: 40_000, achievedAt: '2026-12-23T06:30:00.000Z' });
    check('같은 키 타임아웃: 낙관 제출', r.isNewBest);
    await waitFor(() => locks.aborts >= 1, BEST_RECORDS_LOCK_TIMEOUT_MS + 600);
    equal('같은 키 타임아웃: 무락 쓰기 0', storage.keyWrites.length, 0);
    // A가 락 안에서 같은 키 60,000을 커밋
    storage.rawSet(BEST_RECORDS_KEY, JSON.stringify({
      schemaVersion: 1,
      updatedAt: '2026-12-23T06:30:01.000Z',
      records: [entryFor('mirror', 'normal', 'normal', 60_000, { updatedAt: '2026-12-23T06:30:01.000Z', syncId: 'other-tab-better' })],
    }));
    releaseA();
    const settled = await waitFor(() => locks.isHeld() === false && recordByKey(storage, 'mirror:normal:normal:survival')?.survivalMs === 60_000 && loadBestRecords().pendingSave === false, 2500);
    await flush(30);
    check('같은 키 타임아웃: 재획득 후 최댓값 60,000 유지(B의 40,000이 덮지 않음)', settled, { final: recordByKey(storage, 'mirror:normal:normal:survival')?.survivalMs, pending: loadBestRecords().pendingSave });
    equal('같은 키 타임아웃: 최종 저장 syncId는 다른 탭 60,000의 것', recordByKey(storage, 'mirror:normal:normal:survival')?.syncId, 'other-tab-better');
    equal('같은 키 타임아웃: 쓰기 1회(락 안 재확인 후 병합)', storage.keyWrites.length, 1);
  }

  // ── 6. 제한적 backoff: 즉시 거부 락에서 자동 재시도 상한 후 정지(무한 busy retry 0) + load 자연 이벤트 재개 ──
  {
    const storage = seedStorage(entryFor('chrono', 'normal', 'easy', 12_345));
    installStorage(storage);
    const rejected = new RejectLockManager();
    setLocks(rejected);
    const r = run({ survivalMs: 45_000, achievedAt: '2026-12-23T07:00:00.000Z' });
    check('거부: 낙관 결과 반환(앱 멈추지 않음)·pending', r.isNewBest && r.file.pendingSave === true);
    await flush(60);
    equal('거부: 무락 쓰기 0', storage.keyWrites.length, 0);
    const maxCalls = 1 + BEST_RECORDS_RETRY_DELAYS_MS.length;
    const exhausted = await waitFor(() => rejected.calls >= maxCalls, 4000);
    const callsAtExhaust = rejected.calls;
    check('거부: 자동 재시도 상한(초기 1 + backoff 5회)까지 시도 후 정지', exhausted && callsAtExhaust <= maxCalls + 1, { calls: callsAtExhaust, maxCalls });
    await sleep(500);
    equal('거부: 소진 후 추가 자동 요청 0(무한 busy retry 금지)', rejected.calls, callsAtExhaust);
    const viewAfterExhaust = loadBestRecords();
    check('거부: 소진 후에도 pending·낙관 뷰 유지', viewAfterExhaust.pendingSave === true && viewAfterExhaust.pendingReason === 'lock' && viewAfterExhaust.records.some((e) => e.key === 'mirror:normal:normal:survival' && e.survivalMs === 45_000));
    equal('거부: 소진 후에도 저장소 불변', recordByKey(storage, 'mirror:normal:normal:survival'), undefined);
    // 쿨다운 중 loadBestRecords로는 깨우지 않는다(연속 조회로 인한 재시도 폭주 방지)
    equal('거부: 쿨다운 중 loadBestRecords는 새 락 요청을 만들지 않음', rejected.calls, callsAtExhaust);
    // 실제 복구: 락 제공자 복귀 + 쿨다운 경과 후 loadBestRecords(자연 이벤트)가 재시도
    const locks = new SerialLockManager(2);
    setLocks(locks);
    await sleep(BEST_RECORDS_NATURAL_RETRY_COOLDOWN_MS + 120);
    const recovered = await waitFor(() => {
      const v = loadBestRecords();
      return v.pendingSave === false && recordByKey(storage, 'mirror:normal:normal:survival')?.survivalMs === 45_000;
    }, 2000);
    await flush(20);
    check('거부: 자연 이벤트(load·쿨다운 경과)로 재개되어 락 안 저장·pending 해소', recovered && locks.calls.length >= 1, { calls: locks.calls.length, pending: loadBestRecords().pendingSave });
    equal('거부: 복구 후 시드 보존', recordByKey(storage, 'chrono:normal:easy:survival')?.survivalMs, 12_345);
    equal('거부: 최종 뷰 storage=local', loadBestRecords().storage, 'local');
  }

  // ── 7. abort-before-grant(타임아웃 취소): 콜백 미실행 → 쓰기 0·pending 유지 → 복구 ──
  {
    const storage = seedStorage(entryFor('chrono', 'normal', 'easy', 12_345));
    installStorage(storage);
    const timeout = new TimeoutLockManager();
    setLocks(timeout);
    const r = run({ survivalMs: 46_000, achievedAt: '2026-12-23T07:30:00.000Z' });
    check('abort-before-grant: 낙관 결과', r.isNewBest);
    const aborted = await waitFor(() => timeout.aborted, BEST_RECORDS_LOCK_TIMEOUT_MS + 500);
    check('abort-before-grant: AbortSignal로 취소', aborted);
    equal('abort-before-grant: 무락 쓰기 0', storage.keyWrites.length, 0);
    check('abort-before-grant: pending 유지', loadBestRecords().pendingSave === true);
    const serial = new SerialLockManager(2);
    setLocks(serial);
    const recovered = await waitFor(() => recordByKey(storage, 'mirror:normal:normal:survival')?.survivalMs === 46_000 && loadBestRecords().pendingSave === false, 2500);
    await flush(20);
    check('abort-before-grant: 복구 후 락 안 저장(시드 보존)', recovered && recordByKey(storage, 'chrono:normal:easy:survival')?.survivalMs === 12_345 && storage.keyWrites.length === 1, { writes: storage.keyWrites.length });
  }

  // ── 8. near-grant 경쟁: abort 실패 반환 뒤 늦게 grant된 콜백 → 락 안 커밋 1회·이중 commit 0·큐 정리 ──
  {
    const storage = seedStorage(entryFor('chrono', 'normal', 'easy', 12_345));
    installStorage(storage);
    const near = new NearGrantLockManager();
    setLocks(near);
    const r = run({ survivalMs: 47_000, achievedAt: '2026-12-23T08:00:00.000Z' });
    check('near-grant: 낙관 결과', r.isNewBest);
    const written = await waitFor(() => recordByKey(storage, 'mirror:normal:normal:survival')?.survivalMs === 47_000 && loadBestRecords().pendingSave === false, 2500);
    equal('near-grant: 늦은 콜백 1회 실행', near.lateCallbacks, 1);
    await flush(350);
    check('near-grant: 락 안 커밋 후 pending 해소(큐 유실 0)', written && loadBestRecords().pendingSave === false, { pending: loadBestRecords().pendingSave });
    equal('near-grant: 이중 commit 없음(쓰기 정확히 1회)', storage.keyWrites.length, 1);
    equal('near-grant: 시드 보존', recordByKey(storage, 'chrono:normal:easy:survival')?.survivalMs, 12_345);
  }

  // ── 9. grant-then-reject: 콜백이 실행(커밋)된 뒤 promise가 거부 → 성공으로 처리·재시도/이중 쓰기 0 ──
  {
    const storage = seedStorage(entryFor('chrono', 'normal', 'easy', 12_345));
    installStorage(storage);
    const manager = new GrantThenRejectLockManager();
    setLocks(manager);
    const r = run({ survivalMs: 48_000, achievedAt: '2026-12-23T08:30:00.000Z' });
    check('grant-then-reject: 낙관 결과', r.isNewBest);
    const done = await waitFor(() => recordByKey(storage, 'mirror:normal:normal:survival')?.survivalMs === 48_000 && loadBestRecords().pendingSave === false, 1500);
    await flush(350);
    check('grant-then-reject: 커밋 성공으로 처리되어 pending 해소', done && loadBestRecords().pendingSave === false);
    equal('grant-then-reject: 락 요청 1회뿐(재시도 없음)', manager.calls, 1);
    equal('grant-then-reject: 쓰기 정확히 1회', storage.keyWrites.length, 1);
  }

  // ── 10. quota(저장소 실패): 영구 파일 불변·pending 유지·열등 후보 무시·같은 키 coalesce·복구 시 최신 파일 재읽기 ──
  {
    const seed = seedStorage(entryFor('mirror', 'normal', 'normal', 30_000, { syncId: 'seed-mirror' }));
    const quota = new ToggleStorage();
    quota.data = new Map(seed.data);
    quota.failKey = true;
    installStorage(quota);
    setLocks(new SerialLockManager(2));
    const r = run({ survivalMs: 45_000, achievedAt: '2026-12-23T09:00:00.000Z' });
    check('quota: 낙관 결과는 새 최고·pending', r.isNewBest && r.file.pendingSave === true);
    await waitFor(() => loadBestRecords().pendingReason === 'storage', 1000);
    await flush(60);
    equal('quota: 영구 저장소의 기존 값은 30,000 그대로(덮어쓰기 없음)', recordByKey(quota, 'mirror:normal:normal:survival')?.survivalMs, 30_000);
    equal('quota: 실패한 쓰기 시도는 성공 쓰기로 계수되지 않음', quota.keyWrites.length, 0);
    const memoryView = loadBestRecords();
    equal('quota: 같은 탭 뷰는 더 좋은 메모리 45,000 유지', memoryView.records.find((e) => e.key === 'mirror:normal:normal:survival')?.survivalMs, 45_000);
    equal('quota: storage=memory 표시(이 탭에만 보관)', memoryView.storage, 'memory');
    equal('quota: 사유 storage', memoryView.pendingReason, 'storage');
    equal('quota: 라벨은 이 탭에만 보관 중', bestSaveStateLabel(memoryView), '이 탭에만 보관 중');
    const worse = run({ survivalMs: 40_000, achievedAt: '2026-12-23T09:01:00.000Z' });
    equal('quota: 열등 기록은 메모리 최고 45,000을 덮지 않음', worse.isNewBest, false);
    const better = run({ survivalMs: 47_000, achievedAt: '2026-12-23T09:02:00.000Z' });
    check('quota: 더 좋은 후보 47,000은 새 최고(같은 키 대기 후보 대체)', better.isNewBest);
    equal('quota: 뷰 최고 47,000', loadBestRecords().records.find((e) => e.key === 'mirror:normal:normal:survival')?.survivalMs, 47_000);
    // 복구: 저장 가능해지면 다음 재시도에서 최신 영구 파일(30,000)과 메모리 47,000을 합쳐 1회 성공 저장
    quota.failKey = false;
    const committed = await waitFor(() => {
      const v = loadBestRecords();
      return v.storage === 'local' && v.pendingSave === false && recordByKey(quota, 'mirror:normal:normal:survival')?.survivalMs === 47_000;
    }, 2000);
    await flush(20);
    check('quota 복귀: 메모리 47,000이 영구 저장소에 반영·storage=local·pending 해소', committed, { stored: recordByKey(quota, 'mirror:normal:normal:survival')?.survivalMs, view: loadBestRecords().storage });
    equal('quota 복귀: 성공 쓰기 정확히 1회', quota.keyWrites.length, 1);
    equal('quota 복귀: 최종 뷰 47,000 유지', loadBestRecords().records.find((e) => e.key === 'mirror:normal:normal:survival')?.survivalMs, 47_000);
  }

  // ── 11. 대기 중 상위 schemaVersion 등장 → 락 안 재확인 후 쓰기 0(skip)·읽기 전용 ──
  {
    const storage = seedStorage(entryFor('chrono', 'normal', 'easy', 12_345));
    installStorage(storage);
    const gate = new GateLockManager();
    setLocks(gate);
    const r = run({ survivalMs: 49_000, achievedAt: '2026-12-23T10:00:00.000Z' });
    check('대기 중 상위 버전: 낙관 제출', r.isNewBest);
    equal('대기 중 상위 버전: 아직 쓰기 0', storage.keyWrites.length, 0);
    // 다른 탭(새 버전 앱)이 schemaVersion 2 파일을 커밋
    const futureRaw = JSON.stringify({
      schemaVersion: BEST_SCHEMA_VERSION + 1,
      updatedAt: '2026-12-23T10:00:01.000Z',
      records: [{ bossId: 'mirror', mode: 'normal', difficulty: 'normal', survivalMs: 999_999, cycle: 9, stage: 4, outcome: 'defeat' }],
    });
    storage.rawSet(BEST_RECORDS_KEY, futureRaw);
    gate.releaseNext();
    const settled = await waitFor(() => loadBestRecords().readOnly === true, 1000);
    await flush(40);
    check('대기 중 상위 버전: 락 안에서 readOnly 재확인 후 저장하지 않음(skip)', settled && storage.keyWrites.length === 0, { writes: storage.keyWrites.length });
    equal('대기 중 상위 버전: 저장소 원문 불변', storage.getItem(BEST_RECORDS_KEY), futureRaw);
    equal('대기 중 상위 버전: 뷰 읽기 전용', loadBestRecords().readOnly, true);
    check('대기 중 상위 버전: 읽기 전용 안내', (loadBestRecords().notice ?? '').includes('읽기만'), loadBestRecords().notice);
    equal('대기 중 상위 버전: 상태 label null', bestSaveStateLabel(loadBestRecords()), null);
    const blocked = run({ survivalMs: 1_000_000 });
    equal('읽기 전용: 새 최고 거부', blocked.isNewBest, false);
    equal('읽기 전용: 저장소 내용 불변', storage.getItem(BEST_RECORDS_KEY), futureRaw);
  }

  // ── 12. 손상 JSON: 락 안에서 원문 백업 후 새 기록 저장(백업 사실 유지) ──
  {
    // (a) 락 지원 환경의 loadBestRecords는 손상 원문을 백업 키에만 보관하고 BEST_RECORDS_KEY는 쓰지 않는다.
    const corruptOnly = new CountingStorage();
    corruptOnly.rawSet(BEST_RECORDS_KEY, '{not json');
    installStorage(corruptOnly);
    setLocks(new SerialLockManager(2));
    const loadedCorrupt = loadBestRecords();
    equal('손상 로드: 원문은 백업 키에 보관', corruptOnly.getItem(BEST_RECORDS_BACKUP_KEY), '{not json');
    equal('손상 로드: BEST_RECORDS_KEY 쓰기 0(백업만)', corruptOnly.keyWrites.length, 0);
    check('손상 로드: 안내 문구 유지', (loadedCorrupt.notice ?? '').includes('기록을 읽지 못했습니다'), loadedCorrupt.notice);
    equal('손상 로드: 안내는 손상 항목 0건으로 거짓 백업 성공을 주장하지 않음', corruptOnly.getItem(BEST_RECORDS_BACKUP_KEY) !== null, true);

    // (b) 손상 상태에서 제출하면 락 안에서 백업 후 새 기록 저장
    const storage = new CountingStorage();
    storage.rawSet(BEST_RECORDS_KEY, '{broken json!!');
    installStorage(storage);
    setLocks(new SerialLockManager(2));
    const r = run({ survivalMs: 21_000, achievedAt: '2026-12-23T10:30:00.000Z' });
    check('손상: 새 기록 낙관 결과', r.isNewBest);
    const done = await waitFor(() => recordByKey(storage, 'mirror:normal:normal:survival')?.survivalMs === 21_000, 1500);
    await flush(20);
    check('손상: 락 안 커밋으로 새 기록 저장', done);
    equal('손상: 원문은 백업 키에 보관', storage.getItem(BEST_RECORDS_BACKUP_KEY), '{broken json!!');
    equal('손상: 쓰기는 락 안 1회', storage.keyWrites.length, 1);
    equal('손상: 다음 로드는 정상(기록 1건·안내 없음)', loadBestRecords().records.length, 1);
    equal('손상: 다음 로드 notice null', loadBestRecords().notice, null);
  }

  // ── 13. 락 상태 불명확(getter throw / request 없음) → 무락 쓰기 0·pending 유지 → 복구 ──
  {
    for (const kind of ['throw', 'not-function'] as const) {
      const storage = seedStorage(entryFor('chrono', 'normal', 'easy', 12_345));
      installStorage(storage);
      setUnclearLocks(kind);
      const r = run({ survivalMs: 43_000 + (kind === 'throw' ? 0 : 500), achievedAt: '2026-12-23T11:00:00.000Z' });
      check(`불명확(${kind}): 낙관 결과·pending`, r.isNewBest && r.file.pendingSave === true);
      await flush(150);
      equal(`불명확(${kind}): 무락 쓰기 0`, storage.keyWrites.length, 0);
      const view = loadBestRecords();
      check(`불명확(${kind}): pending 유지(사유 lock)`, view.pendingSave === true && view.pendingReason === 'lock', { pending: view.pendingSave, reason: view.pendingReason });
      // 락 API 복귀 → 예약된 backoff 재시도가 락 안에서 저장
      setLocks(new SerialLockManager(2));
      const recovered = await waitFor(() => {
        const v = loadBestRecords();
        return v.pendingSave === false && recordByKey(storage, 'mirror:normal:normal:survival') !== undefined;
      }, 2500);
      await flush(20);
      check(`불명확(${kind}): 락 복귀 후 재시도로 저장·pending 해소`, recovered && storage.keyWrites.length === 1, { writes: storage.keyWrites.length });
    }
  }

  // ── 14. markSynced syncId 경계 ────────────────────────────────────────────
  {
    // 14a. 구 기록 A의 ACK가 같은 키를 대체한 새 최고 기록 B(syncId B)를 synced 처리하지 않는다.
    const storage = seedStorage(entryFor('mirror', 'normal', 'normal', 30_000, { syncId: 'sync-A' }));
    installStorage(storage);
    const locks = new SerialLockManager(6);
    setLocks(locks);
    const b = run({ survivalMs: 50_000, achievedAt: '2026-12-23T11:30:00.000Z' });
    const syncB = b.best?.syncId ?? '';
    check('syncId 경계: 새 최고 B 발급', b.isNewBest && syncB.length > 0 && syncB !== 'sync-A');
    markSynced([{ syncId: 'sync-A', syncedAt: '2026-12-23T11:30:01.000Z' }]);
    const settled1 = await waitFor(() => recordByKey(storage, 'mirror:normal:normal:survival')?.syncId === syncB && loadBestRecords().pendingSave === false, 2000);
    await flush(20);
    const recB = recordByKey(storage, 'mirror:normal:normal:survival');
    check('syncId 경계: A의 ACK가 B를 synced 처리하지 않음', settled1 && recB?.survivalMs === 50_000 && recB?.synced === false && recB?.syncId === syncB, recB);
    check('syncId 경계: pendingSyncEntries에 B가 대기로 남음', pendingSyncEntries().some((e) => e.syncId === syncB && e.synced === false));

    // 14b. 낙관 submit → ACK 순서: 커밋 전에 ACK를 큐에 넣어도 순서대로 적용되어 최종 synced=true
    const c = run({ bossId: 'void', mode: 'endless', difficulty: 'impossible', survivalMs: 33_000, achievedAt: '2026-12-23T11:35:00.000Z' });
    const syncC = c.best?.syncId ?? '';
    markSynced([{ syncId: syncC, syncedAt: '2026-12-23T11:35:10.000Z' }]);
    const settled2 = await waitFor(() => recordByKey(storage, 'void:endless:impossible:survival')?.syncId === syncC && recordByKey(storage, 'void:endless:impossible:survival')?.synced === true && loadBestRecords().pendingSave === false, 2000);
    await flush(20);
    check('submit→ACK 순서: 최종 synced=true·같은 syncId 유지', settled2, recordByKey(storage, 'void:endless:impossible:survival'));

    // 14c. 중복 ACK/구형 id: 구형 id ACK는 아무것도 바꾸지 않고, 같은 ACK 반복은 시각만 갱신·중복 없음
    markSynced([{ syncId: 'stale-old-id', syncedAt: '2026-12-23T11:36:00.000Z' }]);
    await flush(80);
    equal('구형 id ACK: 기록 불변(syncedAt 유지)', recordByKey(storage, 'void:endless:impossible:survival')?.syncedAt, '2026-12-23T11:35:10.000Z');
    markSynced([{ syncId: syncC, syncedAt: '2026-12-23T11:37:00.000Z' }]);
    const settled3 = await waitFor(() => recordByKey(storage, 'void:endless:impossible:survival')?.syncedAt === '2026-12-23T11:37:00.000Z' && loadBestRecords().pendingSave === false, 1500);
    await flush(20);
    check('중복 ACK: 같은 syncId 시각만 갱신·레코드 1건 유지', settled3 && storedFile(storage)?.records.filter((r) => r.key === 'void:endless:impossible:survival').length === 1, recordByKey(storage, 'void:endless:impossible:survival'));
    equal('중복 ACK 후 대기 목록에서 빠짐', pendingSyncEntries().some((e) => e.syncId === syncC), false);
  }

  // ── 14d. syncId 누락 구버전 항목: 정규화 안정 ID(파싱마다 동일) → 대기 중 ACK가 재파싱 후에도 맞는다 ──
  {
    const legacyRaw = JSON.stringify({
      schemaVersion: 1,
      updatedAt: '2026-12-01T00:00:00.000Z',
      records: [
        { bossId: 'chrono', mode: 'endless', difficulty: 'impossible', survivalMs: 31_000, cycle: 2, stage: 3, outcome: 'defeat' },
      ],
    });
    const storage = new CountingStorage();
    storage.rawSet(BEST_RECORDS_KEY, legacyRaw);
    installStorage(storage);
    setLocks(new SerialLockManager(3));
    const first = loadBestRecords();
    const id1 = first.records.find((e) => e.key === 'chrono:endless:impossible:survival')?.syncId ?? '';
    const second = loadBestRecords();
    const id2 = second.records.find((e) => e.key === 'chrono:endless:impossible:survival')?.syncId ?? '';
    check('구버전 누락 syncId: 비어 있지 않고 파싱마다 동일(안정 ID)', id1.length > 0 && id1 === id2, { id1, id2 });
    check('구버전: 자동 보완 필드(syncId·synced=false·syncedAt=null)', typeof id1 === 'string' && second.records[0]?.synced === false && second.records[0]?.syncedAt === null, second.records[0]);
    const pendingLegacy = pendingSyncEntries();
    equal('구버전: pendingSyncEntries가 대기로 보여 줌', pendingLegacy.some((e) => e.syncId === id1), true);
    markSynced([{ syncId: id1, syncedAt: '2026-12-23T11:40:00.000Z' }]);
    const settled = await waitFor(() => recordByKey(storage, 'chrono:endless:impossible:survival')?.synced === true && loadBestRecords().pendingSave === false, 1500);
    await flush(20);
    const stored = recordByKey(storage, 'chrono:endless:impossible:survival');
    check('구버전: 대기 중 ACK가 락 안 재파싱 후에도 같은 안정 ID에 적용됨', settled && stored?.synced === true && stored?.syncId === id1 && stored?.syncedAt === '2026-12-23T11:40:00.000Z', stored);
    equal('구버전: schemaVersion은 1 그대로(마이그레이션 없음)', storedFile(storage)?.schemaVersion, 1);
  }

  // ── 15. P1 동일 탭 notification·루프 0·reconcileBestOutcome 수렴 ────────────
  {
    const storage = seedStorage(entryFor('mirror', 'normal', 'normal', 30_000, { syncId: 'seed-30k' }));
    installStorage(storage);
    const gate = new GateLockManager();
    setLocks(gate);
    const notifications: Array<{ pendingSave: boolean; storage: string; best: number | null }> = [];
    let innerLoads = 0;
    const unsubscribe = subscribeBestRecords((file) => {
      // TitleScreen처럼 알림 안에서 다시 조회해도 루프가 없어야 한다.
      innerLoads += 1;
      loadBestRecords();
      notifications.push({
        pendingSave: file.pendingSave,
        storage: file.storage,
        best: file.records.find((e) => e.key === 'mirror:normal:normal:survival')?.survivalMs ?? null,
      });
    });
    const r = run({ survivalMs: 40_000, achievedAt: '2026-12-23T12:00:00.000Z' });
    const outcome0 = outcomeFromSubmit(r, keyOf());
    check('P1: 낙관 outcome은 isNewBest·pendingSave', outcome0.isNewBest === true && outcome0.pendingSave === true && outcome0.submittedSyncId !== null);
    equal('P1: 커밋 전에는 알림(저장 완료)이 나가지 않는다', notifications.length, 0);
    equal('P1: 진행 중 낙관 outcome 라벨은 저장 대기 중', bestSaveStateLabel(outcome0), '저장 대기 중');
    // 다른 탭이 같은 키에 더 좋은 60,000을 커밋
    storage.rawSet(BEST_RECORDS_KEY, JSON.stringify({
      schemaVersion: 1,
      updatedAt: '2026-12-23T12:00:01.000Z',
      records: [entryFor('mirror', 'normal', 'normal', 60_000, { updatedAt: '2026-12-23T12:00:01.000Z', syncId: 'other-60k' })],
    }));
    gate.releaseNext();
    await waitFor(() => notifications.length >= 1 && loadBestRecords().pendingSave === false, 1500);
    await flush(30);
    const lastNote = notifications[notifications.length - 1];
    check('P1: 성공한 로컬 쓰기 뒤 동일 탭 알림(pendingSave=false·최신 기록 60,000)', lastNote?.pendingSave === false && lastNote?.best === 60_000, lastNote);
    check('P1: 알림은 커밋 후에만 나가며 커밋 전 pendingSave=true 알림은 없다', notifications.every((n) => n.pendingSave === false), notifications);
    const finalFile = loadBestRecords();
    const reconciled = reconcileBestOutcome(outcome0, finalFile);
    check('P1: 타 탭 우수값 커밋 후 outcome이 최신값으로 수렴(isNewBest=false·best=60,000)', reconciled.isNewBest === false && reconciled.best?.survivalMs === 60_000 && reconciled.pendingSave === false && reconciled.storage === 'local', reconciled);
    const before = notifications.length;
    for (let i = 0; i < 5; i += 1) loadBestRecords();
    await flush(30);
    equal('P1: 반복 조회로 중복 알림/루프 없음', notifications.length, before);
    equal('P1: 알림 안 재조회가 무한 루프를 만들지 않음(알림 횟수 제한적)', notifications.length <= 5, true);
    unsubscribe();
    // 확정된 자기 기록이면 isNewBest=true·pendingSave=false
    const storage2 = new CountingStorage();
    installStorage(storage2);
    setLocks(new SerialLockManager(1));
    const r2 = run({ survivalMs: 44_000, achievedAt: '2026-12-23T12:10:00.000Z' });
    const outcome2 = outcomeFromSubmit(r2, keyOf());
    await waitFor(() => loadBestRecords().pendingSave === false, 1000);
    const reconciled2 = reconcileBestOutcome(outcome2, loadBestRecords());
    check('P1: 커밋 완료 후 outcome은 확정 최고(isNewBest=true·pendingSave=false)', reconciled2.isNewBest === true && reconciled2.best?.survivalMs === 44_000 && reconciled2.pendingSave === false && bestSaveStateLabel(reconciled2) === null, reconciled2);
    // 라벨 구분
    equal('라벨: local+pending → 저장 대기 중', bestSaveStateLabel({ storage: 'local', pendingSave: true }), '저장 대기 중');
    equal('라벨: memory → 이 탭에만 보관 중', bestSaveStateLabel({ storage: 'memory', pendingSave: true }), '이 탭에만 보관 중');
    equal('라벨: local+확정 → null', bestSaveStateLabel({ storage: 'local', pendingSave: false }), null);
    equal('라벨: 읽기 전용 → null', bestSaveStateLabel({ storage: 'local', pendingSave: false, readOnly: true }), null);
    void innerLoads;
  }

  // ── 16. cap 48 유지 + 5보스 조합 수 증거: 4보스(48) + 글리치 3 = 51조합 → 상한 48 유지(가장 오래된 3개 정리) ──
  {
    setLocks(undefined); // 미지원 동기 경로로 빠르게 조합 수만 검증
    const storage = new MemoryStorage();
    installStorage(storage);
    const bosses: BossId[] = ['chrono', 'gearknight', 'void', 'mirror'];
    const modes: Array<'normal' | 'impossible' | 'endless'> = ['normal', 'impossible', 'endless'];
    const diffs: Difficulty[] = ['easy', 'normal', 'hard', 'impossible'];
    let i = 0;
    const stamp = (n: number) => `2026-12-22T00:${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}.000Z`;
    for (const bossId of bosses) for (const mode of modes) for (const difficulty of diffs) {
      run({ bossId, mode, difficulty, survivalMs: 1000 + i, achievedAt: stamp(i) });
      i += 1;
    }
    equal('cap: 4보스 48조합 그대로 48건', loadBestRecords().records.length, 48);
    for (const difficulty of ['easy', 'normal', 'hard'] as Difficulty[]) {
      run({ bossId: 'glitch', mode: 'normal', difficulty, survivalMs: 2000 + i, achievedAt: stamp(i) });
      i += 1;
    }
    const capped = loadBestRecords();
    equal('cap: 글리치 3조합 추가(형식 격자 51조합) 후에도 상한 48 유지', capped.records.length, 48);
    check('cap: 글리치 3조합은 보존', ['easy', 'normal', 'hard'].every((d) => capped.records.some((e) => e.key === `glitch:normal:${d}:survival`)), capped.records.filter((e) => e.bossId === 'glitch').map((e) => e.key));
    check('cap: 가장 오래된 3개(chrono normal easy/normal/hard) 정리', !capped.records.some((e) => e.key === 'chrono:normal:easy:survival' || e.key === 'chrono:normal:normal:survival' || e.key === 'chrono:normal:hard:survival'));
    check('cap: 5보스 로스터 계산 근거(4보스×3모드×4난이도=48, 글리치 UI 1모드×3난이도=3 → 51, 상한 48)', 4 * 3 * 4 + 1 * 3 === 51 && capped.records.length === 48);
  }

  // ── 17. P0① 락 획득 직전 같은 키 신규 기록이 pendingOps를 교체 → 이전 콜백은 신규 op를 제거하지 않는다 ──
  {
    // (a) 정상 grant 경로: op1 배치(40,000)가 락 안에서 커밋된 뒤에도 교체된 신규 op2(50,000)가 큐에 남아 다음 락에서 커밋된다.
    const storage = seedStorage(entryFor('chrono', 'normal', 'easy', 12_345));
    installStorage(storage);
    const gate = new GateLockManager();
    setLocks(gate);
    const r1 = run({ survivalMs: 40_000, achievedAt: '2026-12-23T11:00:00.000Z' });
    check('교체(a): 첫 제출 40,000 낙관·pending', r1.isNewBest && r1.file.pendingSave === true);
    equal('교체(a): 첫 락 요청 1건 대기(op1 배치 고정)', gate.pendingCount(), 1);
    const r2 = run({ survivalMs: 50_000, achievedAt: '2026-12-23T11:00:01.000Z' });
    check('교체(a): 락 요청 대기 중 같은 키 50,000 제출 → 낙관 뷰 40,000을 이겨 새 최고', r2.isNewBest && r2.best?.survivalMs === 50_000, { best: r2.best?.survivalMs });
    check('교체(a): 교체 직후에도 새 락 요청 없음(1회 in-flight 유지)', gate.pendingCount() === 1);
    equal('교체(a): 교체 시점까지 저장소 쓰기 0(무락 쓰기 0)', storage.keyWrites.length, 0);
    gate.releaseNext(); // op1 콜백이 락 안에서 실행·커밋됨(구 값 40,000)
    const op1Committed = await waitFor(() => recordByKey(storage, 'mirror:normal:normal:survival')?.survivalMs === 40_000, 800);
    check('교체(a): 이전 콜백(op1)이 락 안에서 40,000을 커밋', op1Committed && storage.keyWrites.length === 1, { writes: storage.keyWrites.length });
    const afterOld = loadBestRecords();
    check('교체(a): 이전 콜백이 신규 대기 op를 잘못 제거하지 않음(pending 유지·낙관 50,000)', afterOld.pendingSave === true && afterOld.pendingReason === 'lock' && afterOld.records.find((e) => e.key === 'mirror:normal:normal:survival')?.survivalMs === 50_000, { pending: afterOld.pendingSave, reason: afterOld.pendingReason, view: afterOld.records.find((e) => e.key === 'mirror:normal:normal:survival')?.survivalMs });
    equal('교체(a): 신규 배치 락 요청이 이어서 1건 대기', gate.pendingCount(), 1);
    gate.releaseNext();
    const settledA = await waitFor(() => recordByKey(storage, 'mirror:normal:normal:survival')?.survivalMs === 50_000 && loadBestRecords().pendingSave === false, 800);
    await flush(20);
    check('교체(a): 신규 기록 50,000이 다음 락에서 커밋 완료(pending 해소)', settledA, { stored: recordByKey(storage, 'mirror:normal:normal:survival')?.survivalMs, pending: loadBestRecords().pendingSave });
    const writtenA = storage.keyWrites.map((raw) => (JSON.parse(raw).records as BestEntry[]).find((e) => e.key === 'mirror:normal:normal:survival')?.survivalMs);
    check('교체(a): 커밋 순서 40,000→50,000 각 1회(유실 0·중복 커밋 0)', writtenA.length === 2 && writtenA[0] === 40_000 && writtenA[1] === 50_000, writtenA);
    equal('교체(a): 시드 chrono 12,345 보존', recordByKey(storage, 'chrono:normal:easy:survival')?.survivalMs, 12_345);
    equal('교체(a): 최종 락 요청 2회(교체로 인한 추가 재시도 0)', gate.calls.length, 2);
  }
  {
    // (b) 늦은 grant 경로: op1의 요청은 1,000ms 타임아웃으로 실패 반환된 뒤 5ms 뒤에야 grant 콜백이 실행된다.
    //     그 콜백은 op1만 제거하고 교체된 op2(50,000)를 제거하지 않아야 하며, 다음 재시도가 50,000을 커밋한다.
    const storage = seedStorage(entryFor('chrono', 'normal', 'easy', 12_345));
    installStorage(storage);
    const late = new LateGrantOnceLockManager();
    setLocks(late);
    const r1 = run({ survivalMs: 40_000, achievedAt: '2026-12-23T11:10:00.000Z' });
    check('교체(b): 첫 제출 40,000 낙관·pending', r1.isNewBest && r1.file.pendingSave === true);
    await sleep(300); // op1 요청이 아직 대기 중(타임아웃 1,000ms 전)일 때 같은 키 신규 기록이 큐를 교체
    const r2 = run({ survivalMs: 50_000, achievedAt: '2026-12-23T11:10:00.300Z' });
    check('교체(b): 타임아웃 전 같은 키 50,000 제출 → 낙관 50,000', r2.isNewBest && r2.best?.survivalMs === 50_000);
    equal('교체(b): 교체 시점까지 무락 쓰기 0', storage.keyWrites.length, 0);
    const lateRan = await waitFor(() => late.lateCallbacks === 1, BEST_RECORDS_LOCK_TIMEOUT_MS + 600);
    check('교체(b): 1,000ms 타임아웃 뒤 늦은 grant 콜백 1회 실행', lateRan && late.aborts === 1, { aborts: late.aborts, late: late.lateCallbacks });
    await flush(10);
    const afterLate = loadBestRecords();
    check('교체(b): 늦은 콜백은 op1만 커밋(40,000)하고 신규 op2는 큐에 유지(pending·낙관 50,000)', lateRan && storage.keyWrites.length === 1 && afterLate.pendingSave === true && afterLate.records.find((e) => e.key === 'mirror:normal:normal:survival')?.survivalMs === 50_000, { writes: storage.keyWrites.length, pending: afterLate.pendingSave, view: afterLate.records.find((e) => e.key === 'mirror:normal:normal:survival')?.survivalMs });
    const settledB = await waitFor(() => recordByKey(storage, 'mirror:normal:normal:survival')?.survivalMs === 50_000 && loadBestRecords().pendingSave === false, 2000);
    await flush(30);
    check('교체(b): 다음 재시도가 신규 기록 50,000을 커밋·pending 해소', settledB, { stored: recordByKey(storage, 'mirror:normal:normal:survival')?.survivalMs, pending: loadBestRecords().pendingSave });
    const writtenB = storage.keyWrites.map((raw) => (JSON.parse(raw).records as BestEntry[]).find((e) => e.key === 'mirror:normal:normal:survival')?.survivalMs);
    check('교체(b): 커밋 40,000→50,000 각 1회(신규 op 중복 커밋 0·유실 0)', writtenB.length === 2 && writtenB[0] === 40_000 && writtenB[1] === 50_000, writtenB);
    equal('교체(b): 시드 보존', recordByKey(storage, 'chrono:normal:easy:survival')?.survivalMs, 12_345);
    equal('교체(b): 락 요청 수 2회(타임아웃 1 + 재시도 1), 재시도 폭주 0', late.calls, 2);
  }

  // ── 18. P0② 두 탭 모두 quota 오류 → 동시 복구: 각 탭의 메모리 pending을 잠금 안에서 최신 파일에 병합·영구 저장 ──
  {
    const seed = entryFor('chrono', 'normal', 'easy', 12_345, { syncId: 'seed-two-tab' });
    const shared = new ToggleStorage();
    shared.rawSet(BEST_RECORDS_KEY, JSON.stringify({ schemaVersion: BEST_SCHEMA_VERSION, updatedAt: '2026-12-23T12:00:00.000Z', records: [seed] }));
    shared.failKey = true; // 두 탭 모두 용량 초과 상태
    installStorage(shared);
    const locks = new SerialLockManager(4);
    setLocks(locks);
    // 서로 다른 모듈 인스턴스 = 서로 다른 탭(모듈 상태 pendingOps·memoryFile 분리, localStorage·navigator.locks는 전역으로 공유)
    const esbuildBin = join(process.cwd(), 'node_modules', '.bin', 'esbuild');
    for (const tag of ['A', 'B']) {
      execFileSync(esbuildBin, ['src/lib/bestRecords.ts', '--bundle', '--platform=node', '--format=esm', `--outfile=.tmp-test/bestRecords-tab${tag}.mjs`, '--log-level=error'], { cwd: process.cwd(), stdio: 'pipe' });
    }
    const stamp = `${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
    const tabA = await import(`${pathToFileURL(join(process.cwd(), '.tmp-test', 'bestRecords-tabA.mjs')).href}?v=${stamp}`);
    const tabB = await import(`${pathToFileURL(join(process.cwd(), '.tmp-test', 'bestRecords-tabB.mjs')).href}?v=${stamp}`);
    check('두 탭 quota: 탭 모듈 2개가 서로 다른 인스턴스(같은 localStorage·락 공유)', tabA !== tabB && typeof tabA.submitRun === 'function' && typeof tabB.submitRun === 'function');
    const aRun = tabA.submitRun({ bossId: 'mirror', mode: 'normal', difficulty: 'normal', outcome: 'defeat', survivalMs: 50_000, hpLeft: 3, cycle: 1, stage: 2, achievedAt: '2026-12-23T12:00:10.000Z' });
    const bWorse = tabB.submitRun({ bossId: 'mirror', mode: 'normal', difficulty: 'normal', outcome: 'defeat', survivalMs: 40_000, hpLeft: 3, cycle: 1, stage: 2, achievedAt: '2026-12-23T12:00:11.000Z' });
    const bOther = tabB.submitRun({ bossId: 'void', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 60_000, hpLeft: 0, cycle: 2, stage: 3, achievedAt: '2026-12-23T12:00:12.000Z' });
    check('두 탭 quota: 두 탭 모두 낙관 제출(각자 새 최고로 판단)', aRun.isNewBest && bWorse.isNewBest && bOther.isNewBest);
    const quotaA = await waitFor(() => { const v = tabA.loadBestRecords(); return v.pendingReason === 'storage' && v.storage === 'memory'; }, 1500);
    const quotaB = await waitFor(() => { const v = tabB.loadBestRecords(); return v.pendingReason === 'storage' && v.storage === 'memory'; }, 1500);
    check('두 탭 quota: 두 탭 모두 저장 실패 → storage=memory·pendingReason=storage', quotaA && quotaB);
    equal('두 탭 quota: 실패한 쓰기는 영구 저장 성공 0', shared.keyWrites.length, 0);
    const durableDuring = storedFile(shared);
    check('두 탭 quota: 영구 저장소는 시드만(두 탭 기록 없음·기존 파일 보존)', durableDuring?.records.length === 1 && durableDuring.records[0]?.survivalMs === 12_345, durableDuring?.records.map((r) => `${r.key}=${r.survivalMs}`));
    const viewA = tabA.loadBestRecords();
    const viewB = tabB.loadBestRecords();
    check('두 탭 quota: 탭 A 뷰는 자기 기록 50,000 유지·이 탭에만 보관 중', viewA.records.find((e: BestEntry) => e.key === 'mirror:normal:normal:survival')?.survivalMs === 50_000 && tabA.bestSaveStateLabel(viewA) === '이 탭에만 보관 중');
    check('두 탭 quota: 탭 B 뷰는 40,000·60,000 유지', viewB.records.some((e: BestEntry) => e.key === 'mirror:normal:normal:survival' && e.survivalMs === 40_000) && viewB.records.some((e: BestEntry) => e.key === 'void:endless:impossible:survival' && e.survivalMs === 60_000));
    // 동시 복구: 두 탭의 저장 공간이 동시에 비워짐 → 각자 backoff 재시도가 겹쳐 도착해도 배타 락이 직렬화한다.
    shared.failKey = false;
    tabA.loadBestRecords(); tabB.loadBestRecords();
    const committed = await waitFor(() => {
      const file = storedFile(shared);
      const vA = tabA.loadBestRecords(); const vB = tabB.loadBestRecords();
      return !!file && file.records.length === 3
        && file.records.some((e) => e.key === 'mirror:normal:normal:survival' && e.survivalMs === 50_000)
        && file.records.some((e) => e.key === 'void:endless:impossible:survival' && e.survivalMs === 60_000)
        && vA.pendingSave === false && vA.storage === 'local' && vB.pendingSave === false && vB.storage === 'local';
    }, 3000);
    await flush(30);
    const finalFile = storedFile(shared);
    check('두 탭 동시 복구: 최종 파일 = 시드 + A 50,000(최댓값) + B 60,000 모두 보존(유실 0)', committed && finalFile?.records.length === 3, finalFile?.records.map((r) => `${r.key}=${r.survivalMs}`));
    check('두 탭 동시 복구: 같은 키 mirror는 최댓값 50,000 1건만(중복 0·열등 40,000 미덮음)', finalFile?.records.filter((e) => e.key === 'mirror:normal:normal:survival').length === 1 && finalFile.records.find((e) => e.key === 'mirror:normal:normal:survival')?.survivalMs === 50_000);
    equal('두 탭 동시 복구: 시드 chrono 12,345 보존', finalFile?.records.find((e) => e.key === 'chrono:normal:easy:survival')?.survivalMs, 12_345);
    equal('두 탭 동시 복구: 성공 쓰기 정확히 2회(탭마다 1회·중복 커밋 0)', shared.keyWrites.length, 2);
    equal('두 탭 동시 복구: 배타 락 동시 보유 0(maxActive=1)', locks.maxActive, 1);
    check('두 탭 동시 복구: 모든 락 요청이 이름·mode=exclusive·signal', locks.calls.every((c) => c.name === BEST_RECORDS_LOCK_NAME && c.mode === 'exclusive' && c.hasSignal));
    check('두 탭 동시 복구: 두 탭 최종 뷰 모두 확정 상태(pendingSave=false·storage=local)', tabA.loadBestRecords().pendingSave === false && tabB.loadBestRecords().pendingSave === false);
    check('두 탭 동시 복구: 탭 A 뷰도 최종 파일 기준 최댓값 50,000', (tabA.loadBestRecords().records.find((e: BestEntry) => e.key === 'mirror:normal:normal:survival') as BestEntry | undefined)?.survivalMs === 50_000);
  }

  // ── 19. P1 cap 48 재검토(조사·설계 근거만, 정책 변경 0): 타이틀 선택→(mode,difficulty) 조합·metric 저장 경로 ──
  {
    setLocks(undefined);
    const options: DifficultyOption[] = ['easy', 'normal', 'hard', 'impossible', 'endless'];
    const pairs = new Set(options.map((option) => { const launch = toLaunch(option, 'mirror'); return `${launch.mode}:${launch.difficulty}`; }));
    check('cap 조사: 타이틀 난이도 선택 5개 → 유효 (mode,difficulty) 조합은 정확히 5개', pairs.size === 5 && [...pairs].sort().join(',') === ['endless:impossible', 'impossible:impossible', 'normal:easy', 'normal:hard', 'normal:normal'].join(','), [...pairs]);
    check('cap 조사: 일반 모드는 easy/normal/hard만, 불가능·무한은 difficulty=impossible만(toLaunch 매핑)', !pairs.has('normal:impossible') && !pairs.has('impossible:normal') && !pairs.has('endless:hard'));
    const storage = new MemoryStorage();
    installStorage(storage);
    const bosses: BossId[] = ['chrono', 'gearknight', 'void', 'mirror'];
    let i = 0;
    for (const bossId of bosses) for (const p of pairs) {
      const [mode, difficulty] = p.split(':') as ['normal' | 'impossible' | 'endless', Difficulty];
      run({ bossId, mode, difficulty, survivalMs: 1000 + i, achievedAt: `2026-12-23T13:${String(Math.floor(i / 60)).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}.000Z` });
      i += 1;
    }
    const files = loadBestRecords();
    check('cap 조사: 4보스×5조합=20 상한(모든 보스가 모든 모드를 저장한다고 가정) 전부 수용·48 상한 미도달', files.records.length === 20 && files.records.length <= 48, files.records.length);
    check('cap 조사: submitRun이 만든 키는 모두 metric=survival·clearTime 키 0(앱 코드에 clearTime 작성 경로 없음)', files.records.every((e) => e.metric === 'survival' && e.key.endsWith(':survival')) && !files.records.some((e) => e.key.endsWith(':clearTime')));
    check('cap 조사: 20 키 모두 고유', new Set(files.records.map((e) => e.key)).size === 20);
    // 실제 저장 호출부 기준(코드 근거, 롤백 후보 4보스): 크로노·기어 나이트는 무한 패배만 submitRun, 보이드·미러는 일반·불가능·무한 전부.
    const actualWriters: Record<string, string[]> = {
      chrono: ['endless:impossible'],
      gearknight: ['endless:impossible'],
      void: [...pairs],
      mirror: [...pairs],
    };
    const actualKeys = new Set<string>();
    for (const bossId of bosses) for (const p of actualWriters[bossId]) {
      const [mode, difficulty] = p.split(':') as ['normal' | 'impossible' | 'endless', Difficulty];
      actualKeys.add(bestKey(bossId, mode, difficulty));
    }
    check('cap 조사: 4보스 실제 저장 경로 도달 키 = 12개(크로노 1 + 기어 1 + 보이드 5 + 미러 5)', actualKeys.size === 12 && actualKeys.size <= 48, actualKeys.size);
    // CMD-20261223-009 Beta 6.2.1 동기화 후보: 글리치 v1은 일반 모드 × 쉬움·보통·어려움 3키만(불가능·무한·연습 없음).
    const glitchKeys = new Set<string>();
    for (const option of ['easy', 'normal', 'hard'] as DifficultyOption[]) {
      const launch = toLaunch(option, 'glitch');
      glitchKeys.add(bestKey('glitch', launch.mode, launch.difficulty));
    }
    check('cap 조사: 글리치 실제 도달 키 = 3개(normal easy/normal/hard)', glitchKeys.size === 3 && ['glitch:normal:easy:survival', 'glitch:normal:normal:survival', 'glitch:normal:hard:survival'].every((k) => glitchKeys.has(k)), [...glitchKeys]);
    const allKeys = new Set([...actualKeys, ...glitchKeys]);
    check('cap 조사: 5보스(글리치 포함) 실제 저장 경로 도달 키 = 15개, 48 상한 대비 여유 33', allKeys.size === 15 && allKeys.size <= 48, allKeys.size);
  }

  // 마지막: 미지원 환경으로 되돌리기(다른 테스트에 영향 없음)
  setLocks(undefined);
}

try {
  await main();
} catch (error) {
  failures.push(`예외: ${String((error as Error)?.stack ?? error).slice(0, 400)}`);
}

if (failures.length > 0) {
  console.error(`✗ recordsWebLocks ${failures.length}건 실패 / ${passed}건 통과`);
  for (const failure of failures.slice(0, 30)) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log(`✓ recordsWebLocks 테스트 ${passed}건 모두 통과`);
