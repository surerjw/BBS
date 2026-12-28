/**
 * CMD-20261225-026 P0 — 읽기 경로 동기 백업 쓰기 경계 영구 회귀 테스트.
 *
 * 실행: npm run test:beta641-backup-boundary
 *  - 스크립트가 `scripts/commonFixesCmd024RecordsEntry.ts` 를 `.tmp-test/beta641BoundaryTabBase.mjs` 로 번들한다.
 *  - 각 탭은 그 번들의 새 복사본을 동적 import 해 독립 모듈 상태를 만든다(같은 MockStorage·MockLocks 공유).
 *
 * 검증 계약(수정 후 — Web Locks 지원 환경):
 *  1. 조회(loadAchievements/loadBestRecords) 동기 반환 유지, 백업 쓰기는 같은 배타 락 안에서만 수행(무락 0).
 *  2. 백업 확보 전에는 성공 안내 금지(`확인 중`) → 락 안 재확인·백업 후 정확한 최종 안내로 갱신.
 *  3. 락 게이트(배리어)로 경쟁 순서를 의도 재현: 오래된 판정 후 최신 원문 재확인 → 가치 있는 백업 유실 0.
 *  4. 락 보유 중 조회: 대기만, 무락 백업 교체 0. 해제 후 1회만 백업.
 *  5. 락 거부·타임아웃: 무락 우회 0·성공 안내 금지·반복 조회 추가 요청 0.
 *  6. 반복 조회 30회: 락 요청 1회·백업 쓰기 1회·구독 알림 1회 수준·잔존 타이머 0.
 *  7. 기존 백업 유지(kept-existing) 시 원본 덮어쓰기 차단·신규 저장 보류(memory·pending·라벨·한계 안내).
 *  8. 실패 후 복구: 보류 유지 → 복구 시 백업 + 병합 커밋·유한 재시도·무락 0.
 *  9. 대기 중 원문이 정상으로 바뀌면 백업 0·기존 백업 유지.
 * 10. 상위 스키마(기록): 읽기 전용·원문 변경 0·백업/락 요청 0.
 * 11. 조건 2①: `achievementSaveLimitHint` 가 pending/memory 상태에서 탭 종료 한계를 정확히 안내.
 * 12. 조건 2②: subscribe/unsubscribe 계약(중복 등록 없음·해제 후 0·같은 상태 반복 알림 0).
 */
import { copyFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const BASE = join(ROOT, '.tmp-test', 'beta641BoundaryTabBase.mjs');
const ACH_KEY = 'clocktower.achievements.v1';
const ACH_BACKUP = 'clocktower.achievements.v1.backup';
const ACH_LOCK = 'clocktower.achievements.v1';
const REC_KEY = 'clocktower.records.best.v1';
const REC_BACKUP = 'clocktower.records.best.v1.backup';
const REC_LOCK = 'clocktower.records.best.v1';

if (!existsSync(BASE)) {
  console.error(`✗ 탭 번들 없음: ${BASE} — npm 스크립트(test:beta641-backup-boundary)로 실행하세요.`);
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
  unlockedByKey = new Map<string, number>();
  failSetKeys = new Set<string>();
  lockHeld: (name: string) => boolean = () => true;
  barrier: { key: string; onRead: () => void; fired: number; running?: boolean } | null = null;
  constructor(seed: Record<string, string> = {}, opts: { failSetKeys?: string[] } = {}) {
    for (const [k, v] of Object.entries(seed)) this.map.set(k, v);
    for (const k of opts.failSetKeys ?? []) this.failSetKeys.add(k);
  }
  lockNameFor(k: string): string | null {
    if (k === ACH_KEY || k === ACH_BACKUP) return ACH_LOCK;
    if (k === REC_KEY || k === REC_BACKUP) return REC_LOCK;
    return null;
  }
  getItem(k: string): string | null {
    if (this.barrier && this.barrier.key === k && !this.barrier.running) {
      const stale = this.map.has(k) ? this.map.get(k)! : null;
      this.barrier.running = true;
      this.barrier.fired += 1;
      try { this.barrier.onRead(); } finally { this.barrier.running = false; }
      return stale;
    }
    return this.map.has(k) ? this.map.get(k)! : null;
  }
  setItem(k: string, v: string): void {
    this.attemptsByKey.set(k, (this.attemptsByKey.get(k) ?? 0) + 1);
    if (this.failSetKeys.has(k)) {
      const e = new Error(`quota:${k}`); e.name = 'QuotaExceededError'; throw e;
    }
    const lockName = this.lockNameFor(k);
    if (lockName && !this.lockHeld(lockName)) this.unlockedByKey.set(k, (this.unlockedByKey.get(k) ?? 0) + 1);
    this.map.set(k, String(v));
    this.writesByKey.set(k, (this.writesByKey.get(k) ?? 0) + 1);
  }
  removeItem(k: string): void { this.map.delete(k); }
  clear(): void { this.map.clear(); }
  key(i: number): string | null { return [...this.map.keys()][i] ?? null; }
  get length(): number { return this.map.size; }
  raw(k: string): string | null { return this.map.has(k) ? this.map.get(k)! : null; }
  writes(k: string): number { return this.writesByKey.get(k) ?? 0; }
  attempts(k: string): number { return this.attemptsByKey.get(k) ?? 0; }
  unlockedTotal(): number { let n = 0; for (const v of this.unlockedByKey.values()) n += v; return n; }
}

class MockLocks {
  mode: 'normal' | 'gate' | 'reject' | 'timeout';
  held = new Set<string>();
  queues = new Map<string, Array<{ cb: () => unknown; resolve: (v: unknown) => void; reject: (e: unknown) => void; cancelled: boolean; granted: boolean }>>();
  requests: Array<{ name: string; hasSignal: boolean; mode?: string }> = [];
  active = 0;
  maxActive = 0;
  nested = 0;
  depth = 0;
  constructor(mode: 'normal' | 'gate' | 'reject' | 'timeout' = 'normal') { this.mode = mode; }
  isHeld(name: string): boolean { return this.held.has(name); }
  request(name: string, options: unknown, cb?: () => unknown): Promise<unknown> {
    let callback = cb;
    let opts = options as { signal?: AbortSignal; mode?: string } | undefined;
    if (typeof options === 'function') { callback = options as () => unknown; opts = undefined; }
    this.requests.push({ name, hasSignal: Boolean(opts?.signal), mode: opts?.mode });
    if (this.mode === 'reject') {
      const e = new Error('lock denied'); e.name = 'SecurityError';
      return Promise.reject(e);
    }
    return new Promise((resolve, reject) => {
      const entry = { cb: callback as () => unknown, resolve, reject, cancelled: false, granted: false };
      const q = this.queues.get(name) ?? [];
      q.push(entry);
      this.queues.set(name, q);
      const signal = opts?.signal;
      if (signal) {
        const abort = () => {
          if (entry.cancelled || entry.granted) return;
          entry.cancelled = true;
          const e = new Error('lock request aborted'); e.name = 'AbortError';
          reject(e);
          this.pump(name);
        };
        if (signal.aborted) { abort(); return; }
        signal.addEventListener('abort', abort, { once: true });
      }
      if (this.mode === 'normal') this.pump(name);
    });
  }
  runEntry(name: string, entry: { cb: () => unknown; resolve: (v: unknown) => void; reject: (e: unknown) => void; granted: boolean }): void {
    entry.granted = true;
    this.held.add(name);
    this.active += 1;
    this.maxActive = Math.max(this.maxActive, this.active);
    if (this.depth > 0) this.nested += 1;
    let out: unknown; let error: unknown = null;
    this.depth += 1;
    try { out = entry.cb(); } catch (err) { error = err; }
    this.depth -= 1;
    this.held.delete(name);
    this.active -= 1;
    if (error) entry.reject(error); else entry.resolve(out);
  }
  pump(name: string): void {
    const q = this.queues.get(name) ?? [];
    while (q.length && q[0].cancelled) q.shift();
    if (this.held.has(name) || q.length === 0) return;
    const entry = q.shift()!;
    setTimeout(() => {
      if (entry.cancelled) { this.pump(name); return; }
      this.runEntry(name, entry);
      this.pump(name);
    }, 0);
  }
  releaseNext(): string | null {
    for (const [name, q] of this.queues) {
      while (q.length && q[0].cancelled) q.shift();
      if (q.length === 0 || this.held.has(name)) continue;
      const entry = q.shift()!;
      this.runEntry(name, entry);
      return name;
    }
    return null;
  }
}

function installGlobals(storage: MockStorage | null, locks: MockLocks | null): void {
  if (storage === null) delete (globalThis as Record<string, unknown>).localStorage;
  else Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true, writable: true });
  if (locks === null) delete (globalThis as Record<string, unknown>).navigator;
  else Object.defineProperty(globalThis, 'navigator', { value: { locks }, configurable: true, writable: true });
  if (storage && locks) storage.lockHeld = (name) => locks.isHeld(name);
}

let tabSeq = 0;
interface TabModule {
  loadAchievements: () => { unlocks: Array<{ id: string }>; notice: string | null; storage: string; pendingSave: boolean; pendingReason: string | null };
  grantAchievement: (input: Record<string, unknown>) => { granted: boolean; improved: boolean; saveState: string; pendingSave: boolean };
  achievementSaveStateLabel: (f: { storage: string; pendingSave?: boolean }) => string | null;
  achievementSaveLimitHint: (f: { storage: string; pendingSave?: boolean }) => string | null;
  subscribeAchievements: (listener: (f: unknown) => void) => () => void;
  getAchievementSubscriberCount: () => number;
  resetAchievementCache: () => void;
  loadBestRecords: () => { records: Array<{ key: string }>; notice: string | null; readOnly: boolean; storage: string; pendingSave: boolean };
  submitRun: (r: Record<string, unknown>) => { isNewBest: boolean };
  subscribeBestRecords: (listener: (f: unknown) => void) => () => void;
  getBestRecordsSubscriberCount: () => number;
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function newTab(label: string): Promise<any> {
  tabSeq += 1;
  const file = join(ROOT, '.tmp-test', `beta641BoundaryTab-${tabSeq}-${label}.mjs`);
  copyFileSync(BASE, file);
  return import(pathToFileURL(file).href);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function flush(n = 6): Promise<void> { for (let i = 0; i < n; i += 1) await sleep(0); }
async function waitFor(cond: () => boolean, timeoutMs = 2500): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (cond()) return true;
    await sleep(5);
  }
  return cond();
}

function validUnlock(id: string, value = 10050, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id, bossId: id.startsWith('gear') ? 'gearknight' : id.startsWith('void') ? 'void' : 'chrono',
    difficulty: 'impossible', unlockedAt: '2026-12-28T00:00:00.000Z', firstUnlockedAt: '2026-12-28T00:00:00.000Z',
    metric: { key: 'rotorInsideMs', value, threshold: 10000 },
    run: { survivalMs: 120000, cycle: 1, stage: 4, outcome: 'victory' }, schemaVersion: 1, ...extra,
  };
}
const rawAchievementsFile = (unlocks: unknown[], extra: Record<string, unknown> = {}) => JSON.stringify({ schemaVersion: 1, updatedAt: '2026-12-28T00:00:00.000Z', unlocks, ...extra });
function validRecord(bossId: string, survivalMs: number, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    key: `${bossId}:normal:normal:survival`, bossId, mode: 'normal', difficulty: 'normal', metric: 'survival',
    survivalMs, survivalSeconds: Math.floor(survivalMs / 1000), cycle: 1, stage: 1, reachVersion: 1,
    hpLeft: 3, outcome: 'victory', achievedAt: '2026-12-28T00:00:00.000Z', updatedAt: '2026-12-28T00:00:00.000Z',
    schemaVersion: 1, synced: false, syncId: `sync-${bossId}-${survivalMs}`, syncedAt: null, ...extra,
  };
}
const rawRecordsFile = (records: unknown[], extra: Record<string, unknown> = {}) => JSON.stringify({ schemaVersion: 1, updatedAt: '2026-12-28T00:00:00.000Z', records, ...extra });
const grantInput = (id: string, value = 8000) => ({
  id, bossId: id.startsWith('void') ? 'void' : 'chrono', difficulty: 'hard',
  metric: { key: id === 'void.eventHorizon' ? 'voidBandHoldMs' : 'hpAtRampageEntry', value, threshold: 7500 },
  run: { survivalMs: 90000, cycle: 1, stage: 4, outcome: 'victory' },
});
const claimsSuccess = (notice: string | null) => /원본은 백업에 보관(?!하지)/.test(notice ?? '');

async function main(): Promise<void> {
  // ── 1. 업적: 락 게이트 배리어 경쟁 — 오래된 판정 후 최신 원문 재확인·백업 (G1) ──
  {
    const rawX = rawAchievementsFile([validUnlock('gear.rotorPerfect'), { id: 'future.alpha', bossId: 'future', tag: 'ALPHA-INFO' }]);
    const rawZ = rawAchievementsFile([validUnlock('gear.rotorPerfect', 11000), { id: 'future.beta', bossId: 'future', tag: 'BETA-INFO' }]);
    const storage = new MockStorage({ [ACH_KEY]: rawX });
    const locks = new MockLocks('gate');
    installGlobals(storage, locks);
    const tabA = await newTab('g1a') as TabModule;
    const tabB = await newTab('g1b') as TabModule;
    const v0 = tabA.loadAchievements();
    equal('G1-1 초기 조회: 동기 반환 + 백업 확인 중 안내(성공 주장 0)', v0.notice, '알 수 없는 업적 1건을 제외했습니다. 원본 백업을 확인 중입니다.');
    equal('G1-2 초기 조회: 아직 백업 쓰기 0(락 대기)', storage.raw(ACH_BACKUP), null);
    storage.map.set(ACH_KEY, rawZ); // 다른 탭이 원문을 raw Z 로 변경
    tabB.loadAchievements(); // B 요청 대기(큐: A → B)
    locks.releaseNext(); // A 락 안: 최신 원문 raw Z 재확인 → Z 백업
    await flush();
    locks.releaseNext(); // B: 최신 원문 Z, 기존 백업 Z → present
    await flush();
    const backup = storage.raw(ACH_BACKUP);
    check('G1-3 락 안 최신 원문(Z) 백업 — 가치 있는 정보 유실 0', (backup ?? '').includes('BETA-INFO') && !(backup ?? '').includes('ALPHA-INFO'), backup?.slice(0, 100));
    equal('G1-4 백업 쓰기 정확히 1회(중복 0)', storage.writes(ACH_BACKUP), 1);
    equal('G1-5 최종 안내 정확', tabA.loadAchievements().notice, '알 수 없는 업적 1건을 제외했습니다(원본은 백업에 보관).');
    check('G1-6 무락 쓰기 0·락 중첩 0·배타 락 이름', storage.unlockedTotal() === 0 && locks.nested === 0 && locks.requests.every((r) => r.name === ACH_LOCK && r.mode === 'exclusive' && r.hasSignal), { unlocked: storage.unlockedTotal(), nested: locks.nested, requests: locks.requests.length });
    tabA.resetAchievementCache(); tabB.resetAchievementCache();
  }

  // ── 2. 업적: 락 보유 중 조회 → 해제 후 1회 (G3) ──
  {
    const rawX = rawAchievementsFile([validUnlock('gear.rotorPerfect'), { id: 'future.alpha', bossId: 'future', tag: 'ALPHA-INFO' }]);
    const storage = new MockStorage({ [ACH_KEY]: rawX });
    const locks = new MockLocks('gate');
    installGlobals(storage, locks);
    const tab = await newTab('g3') as TabModule;
    locks.held.add(ACH_LOCK); // 다른 탭이 락 보유 중
    const view = tab.loadAchievements();
    await sleep(25);
    check('G3-1 락 보유 중: 대기만·무락 백업 교체 0·확인 중 안내', storage.raw(ACH_BACKUP) === null && storage.unlockedTotal() === 0 && (view.notice ?? '').includes('확인 중'), { backup: storage.raw(ACH_BACKUP), unlocked: storage.unlockedTotal() });
    locks.held.delete(ACH_LOCK);
    locks.releaseNext();
    await waitFor(() => claimsSuccess(tab.loadAchievements().notice), 1500);
    equal('G3-2 해제 후 백업 1회', storage.writes(ACH_BACKUP), 1);
    equal('G3-3 해제 후에도 무락 쓰기 0', storage.unlockedTotal(), 0);
    tab.resetAchievementCache();
  }

  // ── 3. 업적: 락 거부·타임아웃 — 무락 우회 0 (G5) ──
  {
    const rawX = rawAchievementsFile([validUnlock('gear.rotorPerfect'), { id: 'future.alpha', bossId: 'future', tag: 'ALPHA-INFO' }]);
    const stReject = new MockStorage({ [ACH_KEY]: rawX });
    const lkReject = new MockLocks('reject');
    installGlobals(stReject, lkReject);
    const tabR = await newTab('g5r') as TabModule;
    tabR.loadAchievements();
    await sleep(25);
    const viewR = tabR.loadAchievements();
    check('G5-1 락 거부: 무락 쓰기 0·성공 안내 금지·실패 안내', stReject.raw(ACH_BACKUP) === null && stReject.unlockedTotal() === 0 && !claimsSuccess(viewR.notice) && (viewR.notice ?? '').includes('실패'), viewR.notice);
    const reqs = lkReject.requests.length;
    for (let i = 0; i < 10; i += 1) tabR.loadAchievements();
    equal('G5-2 락 거부 후 반복 조회: 추가 락 요청 0(폭주 방지)', lkReject.requests.length, reqs);
    tabR.resetAchievementCache();

    const stTimeout = new MockStorage({ [ACH_KEY]: rawX });
    const lkTimeout = new MockLocks('timeout');
    installGlobals(stTimeout, lkTimeout);
    const tabT = await newTab('g5t') as TabModule;
    const t0 = Date.now();
    tabT.loadAchievements();
    const settled = await waitFor(() => (tabT.loadAchievements().notice ?? '').includes('실패'), 1800);
    const elapsed = Date.now() - t0;
    check('G5-3 락 타임아웃: 1000ms 상한·AbortSignal·무락 쓰기 0', settled && elapsed >= 900 && elapsed < 1800 && stTimeout.unlockedTotal() === 0 && lkTimeout.requests.every((r) => r.hasSignal), { settled, elapsed, unlocked: stTimeout.unlockedTotal() });
    tabT.resetAchievementCache();
  }

  // ── 4. 업적: 반복 조회·구독 알림 폭주 0 (G6) ──
  {
    const rawX = rawAchievementsFile([validUnlock('gear.rotorPerfect'), { id: 'future.alpha', bossId: 'future', tag: 'ALPHA-INFO' }]);
    const storage = new MockStorage({ [ACH_KEY]: rawX });
    const locks = new MockLocks('normal');
    installGlobals(storage, locks);
    const tab = await newTab('g6') as TabModule;
    let calls = 0;
    const unsub = tab.subscribeAchievements(() => { calls += 1; });
    for (let i = 0; i < 30; i += 1) tab.loadAchievements();
    equal('G6-1 반복 조회 30회: 락 요청 1회', locks.requests.length, 1);
    await waitFor(() => claimsSuccess(tab.loadAchievements().notice), 1500);
    await sleep(40);
    equal('G6-2 완료 후 백업 쓰기 1회', storage.writes(ACH_BACKUP), 1);
    check('G6-3 구독 알림 1~3회(완료 알림 포함·중복 폭주 0)', calls >= 1 && calls <= 3, { calls });
    for (let i = 0; i < 30; i += 1) tab.loadAchievements();
    await sleep(25);
    equal('G6-4 완료 후 반복 조회: 추가 락 요청 0', locks.requests.length, 1);
    equal('G6-5 완료 후 반복 조회: 추가 백업 쓰기 0', storage.writes(ACH_BACKUP), 1);
    equal('G6-6 구독자 1명', tab.getAchievementSubscriberCount(), 1);
    unsub();
    unsub(); // 두 번 해제해도 안전
    equal('G6-7 구독 해제 후 구독자 0', tab.getAchievementSubscriberCount(), 0);
    tab.resetAchievementCache();
  }

  // ── 5. 업적: 기존 백업 유지 + 신규 저장 보류 + 조건 2① 한계 안내 (G4) ──
  {
    const backupV = rawAchievementsFile([validUnlock('gear.rotorPerfect', 15000)]);
    const rawX = rawAchievementsFile([validUnlock('gear.rotorPerfect', 10050), { id: 'future.alpha', bossId: 'future', tag: 'ALPHA-INFO' }]);
    const storage = new MockStorage({ [ACH_KEY]: rawX, [ACH_BACKUP]: backupV });
    const locks = new MockLocks('normal');
    installGlobals(storage, locks);
    const tab = await newTab('g4') as TabModule;
    tab.loadAchievements();
    await waitFor(() => (tab.loadAchievements().notice ?? '').includes('이전 백업이 보존되어'), 1500);
    equal('G4-1 가치 있는 이전 백업 유지: 쓰기 0', storage.writes(ACH_BACKUP), 0);
    equal('G4-2 이전 백업 원문 그대로', storage.raw(ACH_BACKUP), backupV);
    const g = tab.grantAchievement(grantInput('void.eventHorizon', 7600));
    await sleep(100);
    const held = tab.loadAchievements();
    check('G4-3 원문 무단 덮어쓰기 0·보류 정확(memory·pending)', storage.raw(ACH_KEY) === rawX && held.storage === 'memory' && held.pendingSave === true && g.saveState === 'pending', { key: storage.raw(ACH_KEY) === rawX, storage: held.storage, pending: held.pendingSave, saveState: g.saveState });
    equal('G4-4 보류 라벨', tab.achievementSaveStateLabel(held), '업적을 이 탭에만 보관 중');
    check('G4-5 조건 2① 한계 안내(memory): 탭을 닫으면 복원되지 않을 수 있음', (tab.achievementSaveLimitHint(held) ?? '').includes('닫으면') && (tab.achievementSaveLimitHint(held) ?? '').includes('복원되지 않을 수 있습니다'), tab.achievementSaveLimitHint(held));
    equal('G4-6 영구 저장 상태(완료)에서는 한계 안내 없음', tab.achievementSaveLimitHint({ storage: 'local', pendingSave: false }), null);
    check('G4-7 조건 2① 한계 안내(pending): 탭을 닫기 전 저장 완료 필요', (tab.achievementSaveLimitHint({ storage: 'local', pendingSave: true }) ?? '').includes('닫기 전에 저장이 완료'), tab.achievementSaveLimitHint({ storage: 'local', pendingSave: true }));
    equal('G4-8 무락 쓰기 0', storage.unlockedTotal(), 0);
    tab.resetAchievementCache();
  }

  // ── 6. 업적: 대기 중 원문이 정상으로 바뀌면 백업 0 (G2b) ──
  {
    const backupV = rawAchievementsFile([validUnlock('gear.rotorPerfect', 15000)]);
    const rawX = rawAchievementsFile([validUnlock('gear.rotorPerfect'), { id: 'future.gamma', bossId: 'future', tag: 'GAMMA-INFO' }]);
    const cleanY = rawAchievementsFile([validUnlock('gear.rotorPerfect'), validUnlock('void.eventHorizon', 8000)]);
    const storage = new MockStorage({ [ACH_KEY]: rawX, [ACH_BACKUP]: backupV });
    const locks = new MockLocks('gate');
    installGlobals(storage, locks);
    const tab = await newTab('g2b') as TabModule;
    tab.loadAchievements(); // 요청 대기
    storage.map.set(ACH_KEY, cleanY); // 다른 탭이 정상 원문으로 커밋
    locks.releaseNext(); // 락 안 재확인 → 백업 불필요
    await flush();
    const view = tab.loadAchievements();
    check('G2b-1 정상 원문으로 바뀐 뒤: 백업 쓰기 0·기존 백업 유지·안내 없음', storage.writes(ACH_BACKUP) === 0 && storage.raw(ACH_BACKUP) === backupV && view.notice === null, { writes: storage.writes(ACH_BACKUP), notice: view.notice });
    tab.resetAchievementCache();
  }

  // ── 7. 업적: 실패 후 복구 — 보류 정상 병합 (G7) ──
  {
    const rawX = rawAchievementsFile([validUnlock('gear.rotorPerfect'), { id: 'future.alpha', bossId: 'future', tag: 'ALPHA-INFO' }]);
    const storage = new MockStorage({ [ACH_KEY]: rawX }, { failSetKeys: [ACH_BACKUP] });
    const locks = new MockLocks('normal');
    installGlobals(storage, locks);
    const tab = await newTab('g7') as TabModule;
    tab.loadAchievements();
    await waitFor(() => (tab.loadAchievements().notice ?? '').includes('실패'), 1500);
    tab.grantAchievement(grantInput('void.eventHorizon', 7600));
    await sleep(100);
    const held = tab.loadAchievements();
    const attemptsDuringHold = storage.attempts(ACH_BACKUP);
    check('G7-1 실패 보류: 원본 유지·memory·pending·정확한 안내', storage.raw(ACH_KEY) === rawX && held.storage === 'memory' && held.pendingSave === true && (held.notice ?? '').includes('실패'), { storage: held.storage, pending: held.pendingSave, notice: held.notice });
    storage.failSetKeys.delete(ACH_BACKUP);
    const recovered = await waitFor(() => {
      try {
        const saved = JSON.parse(storage.raw(ACH_KEY) ?? '{}');
        return storage.raw(ACH_BACKUP) === rawX && Array.isArray(saved.unlocks) && saved.unlocks.some((u: { id: string }) => u.id === 'void.eventHorizon');
      } catch { return false; }
    }, 4000);
    await sleep(30);
    const finalView = tab.loadAchievements();
    check('G7-2 복구: 백업 저장 + 보류 업적 병합 커밋', recovered && finalView.pendingSave === false && finalView.storage === 'local', { recovered, pending: finalView.pendingSave, storage: finalView.storage });
    check('G7-3 유한 재시도·무락 쓰기 0·중첩 0', storage.attempts(ACH_BACKUP) - attemptsDuringHold <= 12 && storage.unlockedTotal() === 0 && locks.nested === 0, { retries: storage.attempts(ACH_BACKUP) - attemptsDuringHold, unlocked: storage.unlockedTotal(), nested: locks.nested });
    tab.resetAchievementCache();
  }

  // ── 8. 기록: 대칭 경계(락 게이트 경쟁·반복 조회·거부·상위 스키마) ──
  {
    const rawX = rawRecordsFile([validRecord('chrono', 10000), { bossId: 'futureboss', mode: 'normal', difficulty: 'easy', survivalMs: 1111, tag: 'REC-ALPHA' }]);
    const rawZ = rawRecordsFile([validRecord('chrono', 12000), { bossId: 'futureboss', mode: 'normal', difficulty: 'easy', survivalMs: 2222, tag: 'REC-BETA' }]);
    const storage = new MockStorage({ [REC_KEY]: rawX });
    const locks = new MockLocks('gate');
    installGlobals(storage, locks);
    const tabA = await newTab('r1a') as TabModule;
    const tabB = await newTab('r1b') as TabModule;
    const v0 = tabA.loadBestRecords();
    equal('R1-1 초기 조회: 확인 중 안내(성공 주장 0)', v0.notice, '알 수 없는 기록 1건을 제외했습니다. 원본 백업을 확인 중입니다.');
    storage.map.set(REC_KEY, rawZ);
    tabB.loadBestRecords();
    locks.releaseNext();
    await flush();
    locks.releaseNext();
    await flush();
    const backup = storage.raw(REC_BACKUP);
    check('R1-2 락 안 최신 원문(Z) 백업·정보 보존·쓰기 1회', (backup ?? '').includes('REC-BETA') && storage.writes(REC_BACKUP) === 1 && storage.unlockedTotal() === 0, { backup: backup?.slice(0, 80), writes: storage.writes(REC_BACKUP) });
    equal('R1-3 최종 안내 정확', tabA.loadBestRecords().notice, '알 수 없는 기록 1건을 제외했습니다(원본은 백업에 보관).');
  }
  {
    const rawX = rawRecordsFile([validRecord('chrono', 10000), { bossId: 'futureboss', mode: 'normal', difficulty: 'easy', survivalMs: 1111, tag: 'REC-ALPHA' }]);
    const storage = new MockStorage({ [REC_KEY]: rawX });
    const locks = new MockLocks('normal');
    installGlobals(storage, locks);
    const tab = await newTab('r4') as TabModule;
    let calls = 0;
    const unsub = tab.subscribeBestRecords(() => { calls += 1; });
    for (let i = 0; i < 30; i += 1) tab.loadBestRecords();
    equal('R4-1 반복 조회 30회: 락 요청 1회', locks.requests.length, 1);
    await waitFor(() => storage.raw(REC_BACKUP) === rawX, 1500);
    await sleep(40);
    check('R4-2 백업 쓰기 1회·구독 알림 1~3회', storage.writes(REC_BACKUP) === 1 && calls >= 1 && calls <= 3, { writes: storage.writes(REC_BACKUP), calls });
    for (let i = 0; i < 30; i += 1) tab.loadBestRecords();
    await sleep(20);
    equal('R4-3 추가 조회: 추가 락 요청 0', locks.requests.length, 1);
    unsub();
    equal('R4-4 구독 해제 후 구독자 0', tab.getBestRecordsSubscriberCount(), 0);
  }
  {
    const rawX = rawRecordsFile([validRecord('chrono', 10000), { bossId: 'futureboss', mode: 'normal', difficulty: 'easy', survivalMs: 1111, tag: 'REC-ALPHA' }]);
    const stReject = new MockStorage({ [REC_KEY]: rawX });
    const lkReject = new MockLocks('reject');
    installGlobals(stReject, lkReject);
    const tab = await newTab('r3') as TabModule;
    tab.loadBestRecords();
    await sleep(25);
    const view = tab.loadBestRecords();
    check('R3-1 락 거부: 무락 쓰기 0·성공 안내 금지·실패 안내', stReject.raw(REC_BACKUP) === null && stReject.unlockedTotal() === 0 && !claimsSuccess(view.notice) && (view.notice ?? '').includes('실패'), view.notice);
  }
  {
    const futureRaw = JSON.stringify({ schemaVersion: 2, updatedAt: '2026-12-28T00:00:00.000Z', records: [validRecord('mirror', 999999), { bossId: 'futureboss', mode: 'normal', difficulty: 'easy', survivalMs: 5 }] });
    const storage = new MockStorage({ [REC_KEY]: futureRaw });
    const locks = new MockLocks('normal');
    installGlobals(storage, locks);
    const tab = await newTab('r5') as TabModule;
    const ro = tab.loadBestRecords();
    const blocked = tab.submitRun({ bossId: 'mirror', mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 1_000_000, hpLeft: 5, cycle: 9, stage: 4 });
    await sleep(40);
    check('R5-1 상위 스키마: 읽기 전용·원문 변경 0·백업 0·락 요청 0', ro.readOnly === true && storage.raw(REC_KEY) === futureRaw && storage.raw(REC_BACKUP) === null && locks.requests.length === 0 && blocked.isNewBest === false, { readOnly: ro.readOnly, lockReqs: locks.requests.length });
  }

  // ── 9. 미지원(레거시) 환경: 기존 동기 백업 계약 유지(회귀 0) ──
  {
    const rawX = rawAchievementsFile([validUnlock('gear.rotorPerfect'), { id: 'future.alpha', bossId: 'future', tag: 'ALPHA-INFO' }]);
    const storage = new MockStorage({ [ACH_KEY]: rawX });
    installGlobals(storage, null); // navigator.locks 없음
    const tab = await newTab('legacy') as TabModule;
    const view = tab.loadAchievements();
    check('L1 미지원 환경: 기존 동기 백업·정확한 안내 유지', storage.raw(ACH_BACKUP) === rawX && view.notice === '알 수 없는 업적 1건을 제외했습니다(원본은 백업에 보관).', view.notice);
  }
}

await main();

if (failures.length > 0) {
  console.error(`\n✗ beta641BackupBoundary 테스트 실패 ${failures.length}건 / 통과 ${passed}건`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log(`✓ beta641BackupBoundary 테스트 통과 ${passed}건`);
