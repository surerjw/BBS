/**
 * CMD-20261225-025 — 업적 다중 탭 저장 무결성 · 백업 정책 보수화 · 보류 상태 영구 회귀 테스트.
 *
 * 실행: npm run test:achievement-integrity-cmd025
 *  - 스크립트가 `scripts/commonFixesCmd024RecordsEntry.ts` 를 `.tmp-test/achIntegrityTabBase.mjs` 로 먼저 번들한다.
 *  - 각 시나리오는 그 번들의 **새 복사본을 동적 import** 해 독립 모듈 상태(새 탭)를 만든다.
 *
 * 계약:
 *  A. 업적 전용 Web Lock(`clocktower.achievements.v1`) 직렬화 — 락 안에서만 ACHIEVEMENTS_KEY 쓰기(무락 쓰기 0)
 *  B. 서로 다른 업적 동시 지급 유실 0 / 동일 업적 최고 지표 유실 0 / 최초 획득 시각 보존 / 중복 0
 *  C. 획득 조건(granted)과 저장 상태(saveState) 분리 — pending/saved/memory 구분, 실패 시 성공 주장 0
 *  D. 락 타임아웃·거부·상태 불명확에서 무락 우회 0(fail-closed), 유한 재시도, 복구 시 병합
 *  E. 백업 생성 vs 지급 경합 원문 유실 0 / 백업·저장 실패 후 보류(메모리) 유지·복구 병합·무한 재시도 0
 *  F. 기록 저장과 업적 지급 병행 교차 오염 0 · 락 중첩 획득 0
 *  G. CMD-024 P4 — `isBackupSubsumedByCurrent` 보수적 가치 판정(기록·업적): 정보 보존 불확실 시 기존 백업 유지
 *  H. Web Locks 미지원 환경: 기존 동기 폴백 계약 유지
 */
import { copyFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const BASE = join(ROOT, '.tmp-test', 'achIntegrityTabBase.mjs');
const ACH_KEY = 'clocktower.achievements.v1';
const ACH_BACKUP = 'clocktower.achievements.v1.backup';
const ACH_LOCK = 'clocktower.achievements.v1';
const REC_KEY = 'clocktower.records.best.v1';
const REC_BACKUP = 'clocktower.records.best.v1.backup';
const REC_LOCK = 'clocktower.records.best.v1';

if (!existsSync(BASE)) {
  console.error(`✗ 탭 번들 없음: ${BASE} — npm 스크립트(test:achievement-integrity-cmd025)로 실행하세요.`);
  process.exit(1);
}

let passed = 0;
const failures: string[] = [];
function check(name: string, condition: boolean, detail?: unknown): void {
  if (condition) { passed += 1; return; }
  failures.push(`${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail)}`}`);
}
function equal(name: string, actual: unknown, expected: unknown): void {
  check(name, Object.is(actual, expected), { actual, expected });
}

class MockStorage {
  map = new Map<string, string>();
  writesByKey = new Map<string, number>();
  attemptsByKey = new Map<string, number>();
  failSetKeys = new Set<string>();
  failAllSet = false;
  failGet = false;
  /** 키별 setItem 이 호출된 시점에 락이 잡혀 있었는지 기록하는 계측기(선택) */
  lockProbe: ((key: string) => boolean) | null = null;
  writesWithoutLock = new Map<string, number>();
  constructor(seed: Record<string, string> = {}, opts: { failSetKeys?: string[]; failAllSet?: boolean } = {}) {
    for (const [k, v] of Object.entries(seed)) this.map.set(k, v);
    for (const k of opts.failSetKeys ?? []) this.failSetKeys.add(k);
    this.failAllSet = Boolean(opts.failAllSet);
  }
  getItem(k: string): string | null {
    if (this.failGet) throw new Error('storage get denied');
    return this.map.has(k) ? this.map.get(k)! : null;
  }
  setItem(k: string, v: string): void {
    this.attemptsByKey.set(k, (this.attemptsByKey.get(k) ?? 0) + 1);
    if (this.failAllSet || this.failSetKeys.has(k)) {
      const e = new Error(`quota:${k}`); e.name = 'QuotaExceededError'; throw e;
    }
    if (this.lockProbe && !this.lockProbe(k)) {
      this.writesWithoutLock.set(k, (this.writesWithoutLock.get(k) ?? 0) + 1);
    }
    this.map.set(k, String(v));
    this.writesByKey.set(k, (this.writesByKey.get(k) ?? 0) + 1);
  }
  removeItem(k: string): void { this.map.delete(k); }
  clear(): void { this.map.clear(); }
  raw(k: string): string | null { return this.map.has(k) ? this.map.get(k)! : null; }
  writes(k: string): number { return this.writesByKey.get(k) ?? 0; }
  attempts(k: string): number { return this.attemptsByKey.get(k) ?? 0; }
  unlockedWrites(k: string): number { return this.writesWithoutLock.get(k) ?? 0; }
}

interface LockEntry {
  name: string;
  cb: () => unknown;
  resolve: (v: unknown) => void;
  reject: (e: unknown) => void;
  cancelled: boolean;
  signal?: AbortSignal;
}

class MockLocks {
  held = new Set<string>();
  queues = new Map<string, LockEntry[]>();
  calls: string[] = [];
  active = 0;
  maxActive = 0;
  /** 정상 | 절대 부여 안 함(타임아웃 유도) | 즉시 거부 */
  mode: 'normal' | 'never' | 'reject' | 'throw' = 'normal';
  /** 락 콜백 실행 중(동기) 다른 락을 새로 요청한 횟수 = 중첩 획득 시도 */
  runningCallbacks = 0;
  nestedRequests = 0;
  request(name: string, options: unknown, cb?: () => unknown): Promise<unknown> {
    let callback = cb;
    let opts = options as { signal?: AbortSignal };
    if (typeof options === 'function') { callback = options as () => unknown; opts = {}; }
    this.calls.push(name);
    if (this.runningCallbacks > 0) this.nestedRequests += 1;
    if (this.mode === 'throw') throw new Error('locks unavailable');
    if (this.mode === 'reject') {
      const err = new Error('lock denied'); err.name = 'SecurityError';
      return Promise.reject(err);
    }
    if (this.mode === 'never') {
      return new Promise((resolve, reject) => {
        const signal = opts.signal;
        const abort = () => {
          const err = new Error('lock request aborted'); err.name = 'AbortError';
          reject(err);
        };
        if (signal) {
          if (signal.aborted) { abort(); return; }
          signal.addEventListener('abort', abort, { once: true });
        }
      });
    }
    return new Promise((resolve, reject) => {
      const entry: LockEntry = { name, cb: callback as () => unknown, resolve, reject, cancelled: false, signal: opts.signal };
      const q = this.queues.get(name) ?? [];
      q.push(entry);
      this.queues.set(name, q);
      if (opts.signal) {
        const abort = () => {
          if (entry.cancelled) return;
          entry.cancelled = true;
          const err = new Error('lock request aborted'); err.name = 'AbortError';
          reject(err);
          this.pump(name);
        };
        if (opts.signal.aborted) { abort(); return; }
        opts.signal.addEventListener('abort', abort, { once: true });
      }
      this.pump(name);
    });
  }
  pump(name: string): void {
    const q = this.queues.get(name) ?? [];
    while (q.length && q[0].cancelled) q.shift();
    if (this.held.has(name) || q.length === 0) return;
    const e = q.shift()!;
    this.held.add(name);
    this.active += 1;
    this.maxActive = Math.max(this.maxActive, this.active);
    setTimeout(() => {
      if (e.cancelled) { this.held.delete(name); this.active -= 1; this.pump(name); return; }
      let out: unknown; let error: unknown = null;
      this.runningCallbacks += 1;
      try { out = e.cb(); } catch (err) { error = err; } finally { this.runningCallbacks -= 1; }
      this.held.delete(name);
      this.active -= 1;
      if (error) e.reject(error); else e.resolve(out);
      this.pump(name);
    }, 0);
  }
  /** 대기 중인 요청을 버린다(정리용). */
  clear(): void {
    this.queues.clear();
  }
}

function installGlobals(storage: MockStorage | null, locks: MockLocks | null, locksOverride?: unknown): void {
  if (storage === null) delete (globalThis as Record<string, unknown>).localStorage;
  else Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true, writable: true });
  if (locksOverride !== undefined) {
    Object.defineProperty(globalThis, 'navigator', { value: { locks: locksOverride }, configurable: true, writable: true });
    return;
  }
  if (locks === null) delete (globalThis as Record<string, unknown>).navigator;
  else Object.defineProperty(globalThis, 'navigator', { value: { locks }, configurable: true, writable: true });
}

let tabSeq = 0;
interface TabModule {
  ACHIEVEMENTS_LOCK_NAME: string;
  ACHIEVEMENTS_LOCK_TIMEOUT_MS: number;
  BEST_RECORDS_LOCK_NAME: string;
  loadAchievements: () => {
    unlocks: Array<{ id: string; metric: { value: number }; firstUnlockedAt: string; unlockedAt: string }>;
    notice: string | null; storage: string; pendingSave: boolean; pendingReason: string | null;
  };
  grantAchievement: (g: Record<string, unknown>) => {
    granted: boolean; improved: boolean; saved: boolean; saveState: string; pendingSave: boolean; storage: string;
    unlock: { id: string; metric: { value: number }; firstUnlockedAt: string; unlockedAt: string };
  };
  getAchievement: (id: string) => { metric: { value: number } } | null;
  unlockedAchievements: () => Array<{ id: string }>;
  achievementSaveStateLabel: (f: { storage: 'local' | 'memory'; pendingSave?: boolean }) => string | null;
  subscribeAchievements: (fn: (file: { storage: string; pendingSave: boolean; unlocks: Array<{ id: string }> }) => void) => () => void;
  resetAchievementCache: () => void;
  loadBestRecords: () => { records: Array<{ key: string; bossId: string; survivalMs: number }>; notice: string | null; storage: string; pendingSave: boolean; pendingReason: string | null };
  submitRun: (r: Record<string, unknown>) => { isNewBest: boolean; file: { pendingSave: boolean; storage: string } };
  subscribeBestRecords: (fn: (file: { storage: string; pendingSave: boolean; records: Array<{ bossId: string }> }) => void) => () => void;
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function newTab(label: string): Promise<any> {
  tabSeq += 1;
  const file = join(ROOT, '.tmp-test', `achIntegrityTab-${tabSeq}-${label}.mjs`);
  copyFileSync(BASE, file);
  return import(pathToFileURL(file).href);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function waitFor(cond: () => boolean, timeoutMs = 3000): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (cond()) return true;
    await sleep(5);
  }
  return cond();
}

function grantInput(id: string, value: number): Record<string, unknown> {
  const meta: Record<string, { bossId: string; key: string; threshold: number }> = {
    'gear.rotorPerfect': { bossId: 'gearknight', key: 'rotorInsideMs', threshold: 10000 },
    'void.eventHorizon': { bossId: 'void', key: 'voidBandHoldMs', threshold: 7500 },
    'chrono.hp1RampageClear': { bossId: 'chrono', key: 'hpAtRampageEntry', threshold: 1 },
    'chrono.cycle12.cleared': { bossId: 'chrono', key: 'cycle12SurvivalMs', threshold: 12 },
  };
  const m = meta[id];
  return {
    id, bossId: m.bossId, difficulty: 'impossible',
    metric: { key: m.key, value, threshold: m.threshold },
    run: { survivalMs: 120000, cycle: 1, stage: 4, outcome: 'victory' },
  };
}
function validUnlock(id: string, value = 10050, extra: Record<string, unknown> = {}): Record<string, unknown> {
  const meta: Record<string, { bossId: string; key: string; threshold: number }> = {
    'gear.rotorPerfect': { bossId: 'gearknight', key: 'rotorInsideMs', threshold: 10000 },
    'void.eventHorizon': { bossId: 'void', key: 'voidBandHoldMs', threshold: 7500 },
    'chrono.hp1RampageClear': { bossId: 'chrono', key: 'hpAtRampageEntry', threshold: 1 },
    'chrono.cycle12.cleared': { bossId: 'chrono', key: 'cycle12SurvivalMs', threshold: 12 },
  };
  const m = meta[id];
  return {
    id, bossId: m.bossId, difficulty: 'impossible',
    unlockedAt: '2026-01-01T00:00:00.000Z', firstUnlockedAt: '2026-01-01T00:00:00.000Z',
    metric: { key: m.key, value, threshold: m.threshold },
    run: { survivalMs: 120000, cycle: 1, stage: 4, outcome: 'victory' }, schemaVersion: 1, ...extra,
  };
}
const rawAchievementsFile = (unlocks: unknown[], extraTop: Record<string, unknown> = {}) => JSON.stringify({
  schemaVersion: 1, updatedAt: '2026-01-01T00:00:00.000Z', unlocks, ...extraTop,
});
const unknownUnlock = { id: 'future.achievement', bossId: 'futureboss', difficulty: 'easy', unlockedAt: '2026-01-01T00:00:00.000Z' };

function validRecord(bossId: string, survivalMs: number, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    key: `${bossId}:normal:normal:survival`, bossId, mode: 'normal', difficulty: 'normal', metric: 'survival',
    survivalMs, survivalSeconds: Math.floor(survivalMs / 1000), cycle: 1, stage: 1, reachVersion: 1,
    hpLeft: 3, outcome: 'victory', achievedAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
    schemaVersion: 1, synced: false, syncId: `sync-${bossId}-${survivalMs}`, syncedAt: null, ...extra,
  };
}
const rawRecordsFile = (records: unknown[], extraTop: Record<string, unknown> = {}) => JSON.stringify({
  schemaVersion: 1, updatedAt: '2026-01-01T00:00:00.000Z', records, ...extraTop,
});
const unknownRecord = { bossId: 'futureboss', mode: 'normal', difficulty: 'easy', survivalMs: 2222 };

function parseUnlocks(raw: string | null): Array<{ id: string; metric: { value: number }; firstUnlockedAt: string; unlockedAt: string }> {
  try { return JSON.parse(raw ?? '{}').unlocks ?? []; } catch { return []; }
}

/** 모든 시나리오를 순차 실행하고, 시나리오 사이에 남은 타이머를 정리한다. */
async function main(): Promise<void> {
  // ── A. Web Locks 기본: 지급 즉시 반환(조건) + 락 안 커밋(저장) ─────────────
  {
    const storage = new MockStorage({});
    const locks = new MockLocks();
    installGlobals(storage, locks);
    storage.lockProbe = (k) => (k === ACH_KEY ? locks.held.has(ACH_LOCK) : true);
    const tab = await newTab('basic') as TabModule;
    equal('A1 업적 전용 락 이름(기록 락과 다름)', tab.ACHIEVEMENTS_LOCK_NAME, ACH_LOCK);
    check('A1 기록 락 이름과 서로 다름', tab.ACHIEVEMENTS_LOCK_NAME !== REC_LOCK);
    equal('A2 획득 전에는 업적 없음(히든 사전 노출 0)', tab.unlockedAchievements().length, 0);
    const events: Array<{ storage: string; pendingSave: boolean; unlocked: number }> = [];
    const unsub = tab.subscribeAchievements((file) => events.push({ storage: file.storage, pendingSave: file.pendingSave, unlocked: file.unlocks.length }));
    const g = tab.grantAchievement(grantInput('gear.rotorPerfect', 12000));
    equal('A3 지급 반환: 획득 조건 충족(granted)', g.granted, true);
    equal('A3 지급 반환: 즉시 저장 성공 주장 금지(pending)', g.saveState, 'pending');
    equal('A3 지급 반환: saved=false', g.saved, false);
    equal('A3 지급 반환: pendingSave=true', g.pendingSave, true);
    const optimistic = tab.loadAchievements();
    check('A4 반환 직후 이 탭 뷰에서 획득 조회 가능(낙관)', optimistic.unlocks.some((u) => u.id === 'gear.rotorPerfect') && optimistic.pendingSave === true);
    equal('A5 락 대기 중 라벨', tab.achievementSaveStateLabel(optimistic), '업적 저장 대기 중');
    const committed = await waitFor(() => parseUnlocks(storage.raw(ACH_KEY)).length === 1 && !tab.loadAchievements().pendingSave, 2000);
    check('A6 락 안에서 커밋 완료', committed, { raw: storage.raw(ACH_KEY) });
    const after = tab.loadAchievements();
    check('A6 커밋 후 이 탭 저장 상태 local·pendingSave false', after.storage === 'local' && after.pendingSave === false && after.notice === null);
    equal('A6 커밋 후 라벨 없음(저장 완료)', tab.achievementSaveStateLabel(after), null);
    check('A7 구독자가 저장 완료 상태를 받음', events.length > 0 && events[events.length - 1].pendingSave === false && events[events.length - 1].unlocked === 1, events);
    check('A8 락 이름은 업적 락만 사용', locks.calls.length > 0 && locks.calls.every((name) => name === ACH_LOCK), locks.calls.slice(0, 5));
    equal('A8 무락 ACH_KEY 쓰기 0', storage.unlockedWrites(ACH_KEY), 0);
    equal('A8 락 직렬화 최대 동시 보유 1', locks.maxActive, 1);
    unsub();
    tab.resetAchievementCache();
  }

  // ── B. 서로 다른 업적 4개 동시 지급 (4탭 × 10라운드) ───────────────────────
  {
    const ids = ['gear.rotorPerfect', 'void.eventHorizon', 'chrono.hp1RampageClear', 'chrono.cycle12.cleared'];
    const values = [12000, 8000, 1, 534000];
    let allRounds = true;
    const roundDetail: number[] = [];
    for (let round = 0; round < 10; round += 1) {
      const storage = new MockStorage({});
      const locks = new MockLocks();
      installGlobals(storage, locks);
      storage.lockProbe = (k) => (k === ACH_KEY ? locks.held.has(ACH_LOCK) : true);
      const tabs = await Promise.all([0, 1, 2, 3].map((i) => newTab(`diff${round}-${i}`) as Promise<TabModule>));
      const results = tabs.map((tab, i) => tab.grantAchievement(grantInput(ids[i], values[i])));
      const ok = await waitFor(() => parseUnlocks(storage.raw(ACH_KEY)).length === 4 && tabs.every((t) => !t.loadAchievements().pendingSave), 2500);
      const stored = parseUnlocks(storage.raw(ACH_KEY));
      const gotIds = stored.map((u) => u.id).sort().join(',');
      const expectIds = [...ids].sort().join(',');
      const unlockedOK = stored.every((u) => u.id && u.firstUnlockedAt && u.unlockedAt);
      if (!(ok && gotIds === expectIds && unlockedOK && results.every((r) => r.granted) && storage.unlockedWrites(ACH_KEY) === 0 && locks.nestedRequests === 0)) {
        allRounds = false;
      }
      roundDetail.push(stored.length);
      tabs.forEach((t) => t.resetAchievementCache());
      locks.clear();
      await sleep(2);
    }
    check('B1 서로 다른 업적 4개 동시 지급 10/10 라운드 유실 0', allRounds, roundDetail);
  }

  // ── C. 동일 업적 최고 지표 경쟁 (4탭 × 10라운드) + 최초 획득 시각 보존 ─────
  {
    const values = [11000, 12000, 13000, 14000];
    let maxPreserved = 0;
    let firstPreserved = 0;
    for (let round = 0; round < 10; round += 1) {
      const storage = new MockStorage({ [ACH_KEY]: rawAchievementsFile([validUnlock('gear.rotorPerfect', 10000)]) });
      const locks = new MockLocks();
      installGlobals(storage, locks);
      storage.lockProbe = (k) => (k === ACH_KEY ? locks.held.has(ACH_LOCK) : true);
      const tabs = await Promise.all([0, 1, 2, 3].map((i) => newTab(`metric${round}-${i}`) as Promise<TabModule>));
      tabs.forEach((t, i) => t.grantAchievement(grantInput('gear.rotorPerfect', values[i])));
      await waitFor(() => parseUnlocks(storage.raw(ACH_KEY))[0]?.metric.value === 14000 && tabs.every((t) => !t.loadAchievements().pendingSave), 2500);
      const stored = parseUnlocks(storage.raw(ACH_KEY));
      if (stored.length === 1 && stored[0].metric.value === 14000) maxPreserved += 1;
      if (stored[0]?.firstUnlockedAt === '2026-01-01T00:00:00.000Z') firstPreserved += 1;
      tabs.forEach((t) => t.resetAchievementCache());
      locks.clear();
      await sleep(2);
    }
    equal('C1 동일 업적 최고 지표 경쟁 10/10 최댓값 보존', maxPreserved, 10);
    equal('C2 최초 획득 시각 10/10 보존', firstPreserved, 10);
  }

  // ── D. 복수·반복 지급 혼합: 중복 0 · 유실 0 · 반복 비개선 지급 무시 ─────────
  {
    const storage = new MockStorage({});
    const locks = new MockLocks();
    installGlobals(storage, locks);
    storage.lockProbe = (k) => (k === ACH_KEY ? locks.held.has(ACH_LOCK) : true);
    const tabs = await Promise.all([0, 1, 2, 3].map((i) => newTab(`mix${i}`) as Promise<TabModule>));
    const g1 = tabs[0].grantAchievement(grantInput('gear.rotorPerfect', 12000));
    const g1b = tabs[0].grantAchievement(grantInput('gear.rotorPerfect', 15000)); // 같은 탭 연속 지급(개선)
    const g1c = tabs[0].grantAchievement(grantInput('gear.rotorPerfect', 11000)); // 비개선 반복
    const g2 = tabs[1].grantAchievement(grantInput('gear.rotorPerfect', 13000));
    const g3 = tabs[2].grantAchievement(grantInput('void.eventHorizon', 8000));
    const g4 = tabs[3].grantAchievement(grantInput('chrono.hp1RampageClear', 1));
    const g5 = tabs[3].grantAchievement(grantInput('void.eventHorizon', 7000)); // 다른 업적 있음에도 ID별 병합
    equal('D1 같은 탭 연속 개선 지급: 두 번째도 조건 충족', g1b.granted, false);
    equal('D1 같은 탭 연속 개선 지급: improved', g1b.improved, true);
    equal('D2 비개선 반복 지급은 미개선', g1c.improved, false);
    check('D2 비개선 반복 지급은 새 획득 아님', g1c.granted === false);
    equal('D3 다른 탭 같은 업적 지급은 최초 조건 충족', g2.granted, true);
    check('D4 모든 지급 반환은 저장 완료 주장 안 함', [g1, g1b, g1c, g2, g3, g4, g5].every((r) => r.saved === false && r.saveState === 'pending'));
    const ok = await waitFor(() => parseUnlocks(storage.raw(ACH_KEY)).length === 3 && tabs.every((t) => !t.loadAchievements().pendingSave), 2500);
    const stored = parseUnlocks(storage.raw(ACH_KEY));
    const byId = new Map(stored.map((u) => [u.id, u]));
    check('D5 혼합 지급 후 업적 3개·중복 0', ok && stored.length === 3 && new Set(stored.map((u) => u.id)).size === 3, stored.map((u) => `${u.id}:${u.metric.value}`));
    equal('D6 같은 업적 최종 최고 지표 15000', byId.get('gear.rotorPerfect')?.metric.value, 15000);
    equal('D7 void 업적 최고 지표 8000', byId.get('void.eventHorizon')?.metric.value, 8000);
    check('D8 r1 업적 지급 조건·지표 정상', byId.get('chrono.hp1RampageClear')?.metric.value === 1);
    equal('D9 무락 쓰기 0·중첩 락 0', storage.unlockedWrites(ACH_KEY) + locks.nestedRequests, 0);
    tabs.forEach((t) => t.resetAchievementCache());
  }

  // ── E. 최초 획득 시각 경쟁(4탭 동시 최초 지급) + 이후 개선 시 보존 ───────────
  {
    const storage = new MockStorage({});
    const locks = new MockLocks();
    installGlobals(storage, locks);
    const tabs = await Promise.all([0, 1, 2, 3].map((i) => newTab(`first${i}`) as Promise<TabModule>));
    tabs.forEach((t, i) => t.grantAchievement(grantInput('void.eventHorizon', 7500 + i)));
    await waitFor(() => parseUnlocks(storage.raw(ACH_KEY)).length === 1 && tabs.every((t) => !t.loadAchievements().pendingSave), 2500);
    const first = parseUnlocks(storage.raw(ACH_KEY))[0];
    check('E1 동시 최초 지급에도 항목 1건', parseUnlocks(storage.raw(ACH_KEY)).length === 1);
    check('E2 최초 획득 시각 확정', typeof first?.firstUnlockedAt === 'string' && first.firstUnlockedAt.length > 0);
    const savedFirst = first.firstUnlockedAt;
    const tab5 = await newTab('first-improve') as TabModule;
    tab5.grantAchievement(grantInput('void.eventHorizon', 9500));
    await waitFor(() => parseUnlocks(storage.raw(ACH_KEY))[0]?.metric.value === 9500 && !tab5.loadAchievements().pendingSave, 2000);
    const improved = parseUnlocks(storage.raw(ACH_KEY))[0];
    equal('E3 개선 후에도 최초 획득 시각 보존', improved.firstUnlockedAt, savedFirst);
    check('E4 개선 지표 반영(9500)', improved.metric.value === 9500);
    [...tabs, tab5].forEach((t) => t.resetAchievementCache());
  }

  // ── F. 백업 생성 vs 업적 지급 경합: 원문 유실 0 ───────────────────────────
  {
    const raw = rawAchievementsFile([validUnlock('gear.rotorPerfect'), unknownUnlock]);
    const storage = new MockStorage({ [ACH_KEY]: raw });
    const locks = new MockLocks();
    installGlobals(storage, locks);
    storage.lockProbe = (k) => (k === ACH_KEY ? locks.held.has(ACH_LOCK) : true);
    const tabs = await Promise.all([0, 1, 2, 3].map((i) => newTab(`backuprice${i}`) as Promise<TabModule>));
    tabs[0].loadAchievements(); // 읽기 경로 백업
    tabs[1].grantAchievement(grantInput('void.eventHorizon', 8000));
    tabs[2].grantAchievement(grantInput('chrono.hp1RampageClear', 1));
    tabs[3].grantAchievement(grantInput('chrono.cycle12.cleared', 534000));
    const ok = await waitFor(() => parseUnlocks(storage.raw(ACH_KEY)).length === 4 && tabs.every((t) => !t.loadAchievements().pendingSave), 2500);
    check('F1 백업 원문 = 최초 원문 그대로', storage.raw(ACH_BACKUP) === raw);
    check('F2 지급 3건 + 기존 1건 모두 유지', ok && parseUnlocks(storage.raw(ACH_KEY)).length === 4);
    equal('F3 무락 쓰기 0·중첩 락 0', storage.unlockedWrites(ACH_KEY) + locks.nestedRequests, 0);
    tabs.forEach((t) => t.resetAchievementCache());
  }

  // ── G. 백업 실패 보류: 메모리 유지 · 반복 조회 소실 0 · 복구 병합 · 유한 재시도 ─
  {
    const raw = rawAchievementsFile([validUnlock('gear.rotorPerfect'), unknownUnlock]);
    const storage = new MockStorage({ [ACH_KEY]: raw }, { failSetKeys: [ACH_BACKUP] });
    const locks = new MockLocks();
    installGlobals(storage, locks);
    storage.lockProbe = (k) => (k === ACH_KEY ? locks.held.has(ACH_LOCK) : true);
    const tab = await newTab('hold') as TabModule;
    const g = tab.grantAchievement(grantInput('void.eventHorizon', 8000));
    check('G1 지급 조건은 저장 실패와 분리(granted)', g.granted === true && g.saved === false && g.saveState === 'pending');
    await sleep(120);
    const held = tab.loadAchievements();
    check('G2 백업 미확보 → 원본 덮어쓰기 보류', storage.raw(ACH_KEY) === raw, storage.raw(ACH_KEY)?.slice(0, 60));
    check('G3 보류 상태: storage memory·pendingSave true·정확한 안내', held.storage === 'memory' && held.pendingSave === true && (held.notice ?? '').includes('실패'), held);
    check('G4 보류 중에도 이 탭에서 획득 조회 가능', held.unlocks.some((u) => u.id === 'void.eventHorizon') && held.unlocks.length === 2);
    equal('G5 보류 라벨(영구 저장 완료 주장 금지)', tab.achievementSaveStateLabel(held), '업적을 이 탭에만 보관 중');
    let repeatedKept = true;
    for (let i = 0; i < 8; i += 1) {
      const view = tab.loadAchievements();
      if (!view.unlocks.some((u) => u.id === 'void.eventHorizon') || view.storage !== 'memory') repeatedKept = false;
    }
    check('G6 반복 조회(8회)로 보류 데이터 소실 0', repeatedKept);
    check('G7 반복 조회 중에도 원본 유지·백업 실패 상태', storage.raw(ACH_KEY) === raw);
    const attemptsDuringHold = storage.attempts(ACH_BACKUP);
    // 복구: 백업 쓰기 가능해지면 제한된 backoff 재시도로 병합 커밋돼야 한다.
    storage.failSetKeys.delete(ACH_BACKUP);
    const recovered = await waitFor(() => {
      const stored = parseUnlocks(storage.raw(ACH_KEY));
      return storage.raw(ACH_BACKUP) === raw && stored.length === 2 && stored.some((u) => u.id === 'void.eventHorizon') && !tab.loadAchievements().pendingSave;
    }, 5000);
    check('G8 복구 후 백업 저장 + 보류 업적 병합 커밋', recovered, { backup: storage.raw(ACH_BACKUP) === raw, raw: storage.raw(ACH_KEY)?.slice(0, 80) });
    const final = tab.loadAchievements();
    check('G8 복구 후 storage local·pendingSave false', final.storage === 'local' && final.pendingSave === false);
    check('G9 유한 재시도(백업 시도 횟수 상한)', storage.attempts(ACH_BACKUP) <= attemptsDuringHold + 12, { during: attemptsDuringHold, total: storage.attempts(ACH_BACKUP) });
    equal('G10 무락 쓰기 0', storage.unlockedWrites(ACH_KEY), 0);
    tab.resetAchievementCache();
  }

  // ── H. 기록 저장 + 업적 지급 병행: 교차 오염 0 · 락 중첩 0 ─────────────────
  {
    const seedRec = rawRecordsFile([validRecord('chrono', 10000), validRecord('gearknight', 20000)]);
    const storage = new MockStorage({ [REC_KEY]: seedRec });
    const locks = new MockLocks();
    installGlobals(storage, locks);
    storage.lockProbe = (k) => {
      if (k === REC_KEY) return locks.held.has(REC_LOCK);
      if (k === ACH_KEY) return locks.held.has(ACH_LOCK);
      return true;
    };
    const tabs = await Promise.all([0, 1, 2, 3].map((i) => newTab(`parallel${i}`) as Promise<TabModule>));
    tabs[0].submitRun({ bossId: 'chrono', mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 15000, hpLeft: 3, cycle: 1, stage: 2 });
    tabs[1].grantAchievement(grantInput('gear.rotorPerfect', 12000));
    tabs[2].submitRun({ bossId: 'gearknight', mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 25000, hpLeft: 3, cycle: 1, stage: 2 });
    tabs[3].grantAchievement(grantInput('void.eventHorizon', 8000));
    const ok = await waitFor(() => {
      const rec = JSON.parse(storage.raw(REC_KEY) ?? '{}').records ?? [];
      const by = Object.fromEntries(rec.map((r: { bossId: string; survivalMs: number }) => [r.bossId, r.survivalMs]));
      return by.chrono === 15000 && by.gearknight === 25000 && parseUnlocks(storage.raw(ACH_KEY)).length === 2
        && tabs.every((t) => !t.loadAchievements().pendingSave && !t.loadBestRecords().pendingSave);
    }, 3000);
    check('H1 기록·업적 동시 저장 모두 반영(교차 오염 0)', ok);
    equal('H2 기록 키 무락 쓰기 0', storage.unlockedWrites(REC_KEY), 0);
    equal('H3 업적 키 무락 쓰기 0', storage.unlockedWrites(ACH_KEY), 0);
    equal('H4 락 중첩 획득 시도 0', locks.nestedRequests, 0);
    check('H5 두 락 이름 모두 사용', locks.calls.includes(REC_LOCK) && locks.calls.includes(ACH_LOCK));
    tabs.forEach((t) => t.resetAchievementCache());
  }

  // ── I. 락 타임아웃(부여 안 됨): 무락 우회 0 · pending 유지 · 복구 시 커밋 ─────
  {
    const storage = new MockStorage({});
    const locks = new MockLocks();
    locks.mode = 'never';
    installGlobals(storage, locks);
    const tab = await newTab('timeout') as TabModule;
    const events: Array<{ storage: string; pendingSave: boolean }> = [];
    tab.subscribeAchievements((file) => events.push({ storage: file.storage, pendingSave: file.pendingSave }));
    const g = tab.grantAchievement(grantInput('gear.rotorPerfect', 12000));
    check('I1 타임아웃 환경 반환: pending·saved=false', g.saveState === 'pending' && g.saved === false);
    await sleep(1200); // 첫 요청 타임아웃(1000ms) 경과
    equal('I2 타임아웃 후에도 무락 쓰기 0', storage.raw(ACH_KEY), null);
    const view = tab.loadAchievements();
    check('I3 보류 중 뷰: 낙관 획득·pendingSave true·storage local', view.unlocks.length === 1 && view.pendingSave === true && view.storage === 'local');
    check('I4 timeout 후 구독 알림에 저장 대기 상태 전달', events.some((e) => e.pendingSave === true), events);
    const callsWhileTimedOut = locks.calls.length;
    check('I5 재시도가 폭주하지 않음(2초 내 요청 수 제한)', callsWhileTimedOut <= 4, callsWhileTimedOut);
    // 복구: 락이 정상 부여되면 다음 재시도(또는 새 지급)에서 커밋된다.
    locks.mode = 'normal';
    const recovered = await waitFor(() => parseUnlocks(storage.raw(ACH_KEY)).length === 1 && !tab.loadAchievements().pendingSave, 5000);
    check('I6 락 복구 후 보류 지급 커밋', recovered, storage.raw(ACH_KEY));
    equal('I7 커밋 중에도 무락 쓰기 0', storage.unlockedWrites(ACH_KEY), 0);
    tab.resetAchievementCache();
    locks.clear();
  }

  // ── J. 락 거부·동기 예외: 예외 0·무락 쓰기 0·보류·복구 ─────────────────────
  {
    const storage = new MockStorage({});
    const locks = new MockLocks();
    locks.mode = 'reject';
    installGlobals(storage, locks);
    let thrown = 0;
    let tab: TabModule | null = null;
    try {
      tab = await newTab('reject') as TabModule;
      const g = tab.grantAchievement(grantInput('void.eventHorizon', 8000));
      check('J1 거부 환경 반환: 예외 0·pending', g.saveState === 'pending' && g.saved === false);
    } catch { thrown += 1; }
    equal('J1 예외 0', thrown, 0);
    await sleep(250);
    equal('J2 거부 후에도 무락 쓰기 0', storage.raw(ACH_KEY), null);
    check('J3 보류 중 조회 가능', tab !== null && tab.loadAchievements().unlocks.length === 1 && tab.loadAchievements().pendingSave === true);

    const locks2 = new MockLocks();
    locks2.mode = 'throw';
    const storage2 = new MockStorage({});
    installGlobals(storage2, locks2);
    let thrown2 = 0;
    let tab2: TabModule | null = null;
    try {
      tab2 = await newTab('throw') as TabModule;
      const g = tab2.grantAchievement(grantInput('gear.rotorPerfect', 12000));
      check('J4 동기 예외 환경 반환: pending', g.saveState === 'pending');
    } catch { thrown2 += 1; }
    equal('J4 동기 예외 0', thrown2, 0);
    await sleep(150);
    equal('J5 동기 예외 후에도 무락 쓰기 0', storage2.raw(ACH_KEY), null);
    locks2.mode = 'normal';
    const ok2 = await waitFor(() => parseUnlocks(storage2.raw(ACH_KEY)).length === 1, 4000);
    check('J6 락 복구 후 커밋', ok2 && tab2 !== null && !tab2.loadAchievements().pendingSave);
    tab?.resetAchievementCache();
    tab2?.resetAchievementCache();
    locks.clear(); locks2.clear();
  }

  // ── K. 상태 불명확(navigator.locks 객체는 있으나 request 없음): 무락 쓰기 금지 ─
  {
    const storage = new MockStorage({});
    installGlobals(storage, null, {});
    let thrown = 0;
    let tab: TabModule | null = null;
    try {
      tab = await newTab('unclear') as TabModule;
      const g = tab.grantAchievement(grantInput('gear.rotorPerfect', 12000));
      check('K1 상태 불명확: 예외 0·pending', g.saveState === 'pending');
    } catch { thrown += 1; }
    equal('K1 예외 0', thrown, 0);
    await sleep(200);
    equal('K2 상태 불명확에서 무락 쓰기 0', storage.raw(ACH_KEY), null);
    check('K3 보류 조회 가능', tab !== null && tab.loadAchievements().unlocks.length === 1 && tab.loadAchievements().pendingSave === true);
    tab?.resetAchievementCache();
  }

  // ── L. Web Locks 미지원: 기존 동기 폴백 계약 유지 ───────────────────────────
  {
    const storage = new MockStorage({});
    installGlobals(storage, null);
    const tab = await newTab('legacy') as TabModule;
    const g = tab.grantAchievement(grantInput('gear.rotorPerfect', 12000));
    check('L1 미지원 환경: 즉시 동기 저장', g.saveState === 'saved' && g.saved === true && g.pendingSave === false && storage.raw(ACH_KEY)?.includes('gear.rotorPerfect') === true);
    equal('L2 미지원 환경: 즉시 조회', tab.getAchievement('gear.rotorPerfect')?.metric.value, 12000);
    tab.resetAchievementCache();
  }

  // ── M. 저장소 쓰기 실패(용량): 보류 → 복구 병합, 성공 주장 0 ─────────────────
  {
    const storage = new MockStorage({}, { failSetKeys: [ACH_KEY] });
    const locks = new MockLocks();
    installGlobals(storage, locks);
    const tab = await newTab('quota') as TabModule;
    const g = tab.grantAchievement(grantInput('chrono.cycle12.cleared', 534000));
    check('M1 저장 실패에도 획득 조건 반환·저장 완료 주장 0', g.granted === true && g.saved === false);
    await sleep(150);
    const held = tab.loadAchievements();
    check('M2 쓰기 실패 후 보류: storage memory·pendingSave true', held.storage === 'memory' && held.pendingSave === true);
    check('M3 보류 중 조회·정확한 라벨', held.unlocks.some((u) => u.id === 'chrono.cycle12.cleared') && tab.achievementSaveStateLabel(held) === '업적을 이 탭에만 보관 중');
    const attempts = storage.attempts(ACH_KEY);
    storage.failSetKeys.delete(ACH_KEY);
    const recovered = await waitFor(() => parseUnlocks(storage.raw(ACH_KEY)).length === 1 && !tab.loadAchievements().pendingSave, 5000);
    check('M4 복구 후 보류 업적 커밋', recovered && storage.raw(ACH_KEY)?.includes('chrono.cycle12.cleared') === true);
    check('M5 유한 재시도', storage.attempts(ACH_KEY) <= attempts + 12, { before: attempts, after: storage.attempts(ACH_KEY) });
    equal('M6 무락 쓰기 0', storage.unlockedWrites(ACH_KEY), 0);
    tab.resetAchievementCache();
  }

  // ── N. CMD-024 P4 — 업적 백업 가치 판정 보수화 ─────────────────────────────
  {
    const keptCases: Array<{ name: string; backup: string; current: string }> = [
      {
        name: 'N1 과거 백업 지표가 더 좋아도 내용이 다르면 교체 금지',
        backup: rawAchievementsFile([validUnlock('gear.rotorPerfect', 15000)]),
        current: rawAchievementsFile([validUnlock('gear.rotorPerfect', 10050), unknownUnlock]),
      },
      {
        name: 'N2 인식 항목의 미지원 추가 필드가 다르면 교체 금지',
        backup: rawAchievementsFile([validUnlock('gear.rotorPerfect', 10050, { note: 'old' })]),
        current: rawAchievementsFile([validUnlock('gear.rotorPerfect', 10050), unknownUnlock]),
      },
      {
        name: 'N3 최초 획득 시각 메타데이터가 다르면 교체 금지',
        backup: rawAchievementsFile([validUnlock('gear.rotorPerfect', 10050, { firstUnlockedAt: '2025-12-01T00:00:00.000Z' })]),
        current: rawAchievementsFile([validUnlock('gear.rotorPerfect', 10050), unknownUnlock]),
      },
      {
        name: 'N4 원문 최상위 추가 정보가 다르면 교체 금지',
        backup: rawAchievementsFile([validUnlock('gear.rotorPerfect', 10050)], { legacyNote: 'keep' }),
        current: rawAchievementsFile([validUnlock('gear.rotorPerfect', 10050), unknownUnlock]),
      },
      {
        name: 'N5 미지원 스키마 버전의 백업은 교체 금지',
        backup: JSON.stringify({ schemaVersion: 2, updatedAt: '2026-01-01T00:00:00.000Z', unlocks: [validUnlock('gear.rotorPerfect', 10050)] }),
        current: rawAchievementsFile([validUnlock('gear.rotorPerfect', 10050), unknownUnlock]),
      },
      {
        name: 'N6 손상 JSON 백업은 교체 금지',
        backup: '{broken backup',
        current: rawAchievementsFile([validUnlock('gear.rotorPerfect', 10050), unknownUnlock]),
      },
      {
        name: 'N7 중복 항목이 사라진 원본으로 교체 금지',
        backup: rawAchievementsFile([validUnlock('gear.rotorPerfect', 10050), validUnlock('gear.rotorPerfect', 10050)]),
        current: rawAchievementsFile([validUnlock('gear.rotorPerfect', 10050), unknownUnlock]),
      },
      {
        name: 'N8 동일 ID지만 내용이 다른 미지 항목이 원문에만 있으면 교체 금지',
        backup: rawAchievementsFile([validUnlock('gear.rotorPerfect', 10050), { id: 'future.x', v: 1 }]),
        current: rawAchievementsFile([validUnlock('gear.rotorPerfect', 10050), { id: 'future.x', v: 2 }]),
      },
    ];
    for (const c of keptCases) {
      const storage = new MockStorage({ [ACH_KEY]: c.current, [ACH_BACKUP]: c.backup });
      installGlobals(storage, new MockLocks());
      const tab = await newTab(`bakkept-${tabSeq}`) as TabModule;
      // CMD-20261225-026: Web Locks 지원 환경의 읽기 경로 백업은 락 안 비동기 완료 후 같은 단언으로 확인한다.
      tab.loadAchievements();
      await waitFor(() => (tab.loadAchievements().notice ?? '').includes('이전 백업이 보존되어'), 2000);
      const f = tab.loadAchievements();
      check(`${c.name}: 기존 백업 유지`, storage.raw(ACH_BACKUP) === c.backup, storage.raw(ACH_BACKUP)?.slice(0, 80));
      check(`${c.name}: 성공 안내 금지·보존 안내`, (f.notice ?? '').includes('이전 백업이 보존되어'), f.notice);
      tab.resetAchievementCache();
    }
    // 교체 허용: 이전 항목 전부가 현재 원본에 내용 그대로 존재(추가 필드 허용).
    const subsetBackup = rawAchievementsFile([validUnlock('gear.rotorPerfect', 10050)]);
    const subsetCurrent = rawAchievementsFile([validUnlock('gear.rotorPerfect', 10050), unknownUnlock]);
    {
      const storage = new MockStorage({ [ACH_KEY]: subsetCurrent, [ACH_BACKUP]: subsetBackup });
      installGlobals(storage, new MockLocks());
      const tab = await newTab('bakreplace') as TabModule;
      tab.loadAchievements();
      await waitFor(() => storage.raw(ACH_BACKUP) === subsetCurrent, 2000);
      const f = tab.loadAchievements();
      check('N9 내용 그대로 포함된 이전 백업은 현재 원본으로 교체', storage.raw(ACH_BACKUP) === subsetCurrent);
      check('N9 안내 정확', f.notice === '알 수 없는 업적 1건을 제외했습니다(원본은 백업에 보관).', f.notice);
      tab.resetAchievementCache();
    }
    {
      const richerCurrent = rawAchievementsFile([validUnlock('gear.rotorPerfect', 10050, { extraFutureField: true }), unknownUnlock]);
      const storage = new MockStorage({ [ACH_KEY]: richerCurrent, [ACH_BACKUP]: subsetBackup });
      installGlobals(storage, new MockLocks());
      const tab = await newTab('bakreplace-richer') as TabModule;
      tab.loadAchievements();
      await waitFor(() => storage.raw(ACH_BACKUP) === richerCurrent, 2000);
      check('N10 현재 항목이 필드를 더 갖고 이전 정보를 그대로 포함하면 교체', storage.raw(ACH_BACKUP) === richerCurrent);
      tab.resetAchievementCache();
    }
  }

  // ── O. CMD-024 P4 — 기록 백업 가치 판정 보수화 ─────────────────────────────
  {
    const recKept: Array<{ name: string; backup: string; current: string }> = [
      {
        name: 'O1 과거 기록보다 수치가 좋아졌다는 이유만으로 교체 금지',
        backup: rawRecordsFile([validRecord('chrono', 5000)]),
        current: rawRecordsFile([validRecord('chrono', 10000), unknownRecord]),
      },
      {
        name: 'O2 인식 항목의 미지원 추가 필드가 다르면 교체 금지',
        backup: rawRecordsFile([validRecord('chrono', 10000, { note: 'old' })]),
        current: rawRecordsFile([validRecord('chrono', 10000), unknownRecord]),
      },
      {
        name: 'O3 최상위 추가 정보가 다르면 교체 금지',
        backup: rawRecordsFile([validRecord('chrono', 10000)], { legacy: true }),
        current: rawRecordsFile([validRecord('chrono', 10000), unknownRecord]),
      },
      {
        name: 'O4 미지원 스키마 버전 백업은 교체 금지',
        backup: JSON.stringify({ schemaVersion: 2, updatedAt: '2026-01-01T00:00:00.000Z', records: [validRecord('chrono', 10000)] }),
        current: rawRecordsFile([validRecord('chrono', 10000), unknownRecord]),
      },
      {
        name: 'O5 손상 백업은 교체 금지',
        backup: '{broken records backup',
        current: rawRecordsFile([validRecord('chrono', 10000), unknownRecord]),
      },
      {
        name: 'O6 중복 항목이 사라진 원본으로 교체 금지',
        backup: rawRecordsFile([validRecord('chrono', 10000), validRecord('chrono', 10000)]),
        current: rawRecordsFile([validRecord('chrono', 10000), unknownRecord]),
      },
    ];
    for (const c of recKept) {
      const storage = new MockStorage({ [REC_KEY]: c.current, [REC_BACKUP]: c.backup });
      installGlobals(storage, new MockLocks());
      const tab = await newTab(`recbakkept-${tabSeq}`) as TabModule;
      tab.loadBestRecords();
      await waitFor(() => (tab.loadBestRecords().notice ?? '').includes('이전 백업이 보존되어'), 2000);
      const f = tab.loadBestRecords();
      check(`${c.name}: 기존 백업 유지`, storage.raw(REC_BACKUP) === c.backup, storage.raw(REC_BACKUP)?.slice(0, 80));
      check(`${c.name}: 보존 안내 정확`, (f.notice ?? '').includes('이전 백업이 보존되어'), f.notice);
      tab.resetAchievementCache();
    }
    const subset = rawRecordsFile([validRecord('chrono', 10000)]);
    const current = rawRecordsFile([validRecord('chrono', 10000), unknownRecord]);
    {
      const storage = new MockStorage({ [REC_KEY]: current, [REC_BACKUP]: subset });
      installGlobals(storage, new MockLocks());
      const tab = await newTab('recbakreplace') as TabModule;
      tab.loadBestRecords();
      await waitFor(() => storage.raw(REC_BACKUP) === current, 2000);
      const f = tab.loadBestRecords();
      check('O7 내용 그대로 포함된 이전 백업은 교체', storage.raw(REC_BACKUP) === current);
      check('O7 안내 정확', f.notice === '알 수 없는 기록 1건을 제외했습니다(원본은 백업에 보관).', f.notice);
      tab.resetAchievementCache();
    }
  }

  // ── P. CMD-024 P4 — 기록 보류 상태: 메모리 유지·반복 조회·복구 병합·유한 재시도 ─
  {
    const raw = rawRecordsFile([validRecord('chrono', 10000), unknownRecord]);
    const storage = new MockStorage({ [REC_KEY]: raw }, { failSetKeys: [REC_BACKUP] });
    const locks = new MockLocks();
    installGlobals(storage, locks);
    storage.lockProbe = (k) => (k === REC_KEY ? locks.held.has(REC_LOCK) : true);
    const tab = await newTab('rechold') as TabModule;
    tab.submitRun({ bossId: 'mirror', mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 30000, hpLeft: 4, cycle: 1, stage: 2 });
    await sleep(150);
    const held = tab.loadBestRecords();
    check('P1 백업 미확보 → 원본 유지', storage.raw(REC_KEY) === raw);
    check('P2 보류 상태: storage memory·pendingSave true·새 기록 메모리 유지', held.storage === 'memory' && held.pendingSave === true && held.records.some((r) => r.bossId === 'mirror'));
    check('P3 보류 안내 정확', (held.notice ?? '').includes('실패'), held.notice);
    let repeated = true;
    for (let i = 0; i < 8; i += 1) {
      const v = tab.loadBestRecords();
      if (!v.records.some((r) => r.bossId === 'mirror') || v.storage !== 'memory' || v.pendingSave !== true) repeated = false;
    }
    check('P4 반복 조회(8회)로 보류 기록 소실 0', repeated);
    const attempts = storage.attempts(REC_BACKUP);
    storage.failSetKeys.delete(REC_BACKUP);
    const recovered = await waitFor(() => {
      const saved = JSON.parse(storage.raw(REC_KEY) ?? '{}').records ?? [];
      return storage.raw(REC_BACKUP) === raw && saved.length === 2 && !tab.loadBestRecords().pendingSave;
    }, 5000);
    check('P5 복구 후 백업 저장 + 보류 기록 병합', recovered);
    check('P6 복구 후 storage local·pendingSave false', tab.loadBestRecords().storage === 'local' && tab.loadBestRecords().pendingSave === false);
    check('P7 유한 재시도', storage.attempts(REC_BACKUP) <= attempts + 12, { before: attempts, after: storage.attempts(REC_BACKUP) });
    equal('P8 무락 기록 쓰기 0', storage.unlockedWrites(REC_KEY), 0);
    tab.resetAchievementCache();
  }
}

await main();

if (failures.length > 0) {
  console.error(`\n✗ achievementIntegrity 테스트 실패 ${failures.length}건 / 통과 ${passed}건`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log(`✓ achievementIntegrity 테스트 통과 ${passed}건`);
