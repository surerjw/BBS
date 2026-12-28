/**
 * CMD-20261225-024 P2 — 기록·업적 백업 무결성 영구 회귀 테스트.
 *
 * 실행: npm run test:records-backup-cmd024
 *  - 스크립트가 `scripts/commonFixesCmd024RecordsEntry.ts` 를 `.tmp-test/recordsBackupTabBase.mjs` 로 먼저 번들한다.
 *  - 각 시나리오는 그 번들의 **새 복사본을 동적 import** 해 독립 모듈 상태(새 탭)를 만든다.
 *
 * 계약(GPT CMD-20261225-024 P2 검증 11항):
 *  1 미지 기록 1건: 원본 raw 그대로 백업 + 정상 기록 유지
 *  2 미지 업적 1건: 원본 raw 그대로 백업 + 정상 업적 유지
 *  3 여러 미지 항목: 제외 개수 안내 정확
 *  4 이후 정상 저장: 미지 항목 원문 복구 가능(백업 유지)
 *  5 동일 데이터 반복 로드: 불필요한 반복 백업 없음
 *  6 기존 백업 존재: 가치 있는 이전 백업을 덮어쓰지 않음 / 현재 원본에 포함된 이전 백업만 교체
 *  7 손상 JSON: 기존 복구 계약 유지 + 손상 업적 백업 실패 시 성공 안내 금지
 *  8 백업 저장 실패: 성공 안내 금지·미지 항목 원본 조용히 덮어쓰지 않음·복구 후 저장
 *  9 상위 schemaVersion: 읽기 전용 계약 유지(백업·쓰기 0)
 * 10 다중 탭 기록 경합: 유실 0·무락 쓰기 0(모의 4탭 동시 제출)
 * 11 저장 불가 환경: 예외 0·무한 재시도 0·원본 유지
 */
import { copyFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const BASE = join(ROOT, '.tmp-test', 'recordsBackupTabBase.mjs');
const REC_KEY = 'clocktower.records.best.v1';
const REC_BACKUP = 'clocktower.records.best.v1.backup';
const ACH_KEY = 'clocktower.achievements.v1';
const ACH_BACKUP = 'clocktower.achievements.v1.backup';
const LOCK_NAME = 'clocktower.records.best.v1';

if (!existsSync(BASE)) {
  console.error(`✗ 탭 번들 없음: ${BASE} — npm 스크립트(test:records-backup-cmd024)로 실행하세요.`);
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
}

class MockLocks {
  held = new Set<string>();
  queues = new Map<string, Array<{ cb: () => unknown; resolve: (v: unknown) => void; reject: (e: unknown) => void; cancelled: boolean }>>();
  calls = 0;
  active = 0;
  maxActive = 0;
  writesWithoutLock = 0;
  attachStorage(s: MockStorage): void {
    const orig = s.setItem.bind(s);
    s.setItem = (k: string, v: string) => {
      if (k === REC_KEY && !this.held.has(LOCK_NAME)) this.writesWithoutLock += 1;
      orig(k, v);
    };
  }
  request(name: string, options: unknown, cb?: () => unknown): Promise<unknown> {
    let callback = cb;
    let opts = options as { signal?: AbortSignal };
    if (typeof options === 'function') { callback = options as () => unknown; opts = {}; }
    this.calls += 1;
    return new Promise((resolve, reject) => {
      const entry = { cb: callback as () => unknown, resolve, reject, cancelled: false };
      const q = this.queues.get(name) ?? [];
      q.push(entry);
      this.queues.set(name, q);
      const signal = opts.signal;
      if (signal) {
        const abort = () => {
          if (entry.cancelled) return;
          entry.cancelled = true;
          const err = new Error('lock request aborted'); err.name = 'AbortError';
          reject(err);
          this.pump(name);
        };
        if (signal.aborted) { abort(); return; }
        signal.addEventListener('abort', abort, { once: true });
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
      try { out = e.cb(); } catch (err) { error = err; }
      this.held.delete(name);
      this.active -= 1;
      if (error) e.reject(error); else e.resolve(out);
      this.pump(name);
    }, 0);
  }
}

function installGlobals(storage: MockStorage | null, locks: MockLocks | null): void {
  if (storage === null) delete (globalThis as Record<string, unknown>).localStorage;
  else Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true, writable: true });
  if (locks === null) delete (globalThis as Record<string, unknown>).navigator;
  else Object.defineProperty(globalThis, 'navigator', { value: { locks }, configurable: true, writable: true });
}

let tabSeq = 0;
interface TabModule {
  loadBestRecords: () => { records: Array<{ key: string; bossId: string; survivalMs: number }>; notice: string | null; readOnly: boolean; storage: string; pendingSave: boolean; pendingReason: string | null };
  submitRun: (r: Record<string, unknown>) => { isNewBest: boolean; file: { pendingSave: boolean; storage: string } };
  loadAchievements: () => { unlocks: Array<{ id: string }>; notice: string | null; storage: string };
  grantAchievement: (g: Record<string, unknown>) => { granted: boolean; improved: boolean };
  resetAchievementCache?: () => void;
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function newTab(label: string): Promise<any> {
  tabSeq += 1;
  const file = join(ROOT, '.tmp-test', `recordsBackupTestTab-${tabSeq}-${label}.mjs`);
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

function validRecord(bossId: string, survivalMs: number, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    key: `${bossId}:normal:normal:survival`,
    bossId, mode: 'normal', difficulty: 'normal', metric: 'survival',
    survivalMs, survivalSeconds: Math.floor(survivalMs / 1000), cycle: 1, stage: 1, reachVersion: 1,
    hpLeft: 3, outcome: 'victory', achievedAt: '2026-12-27T00:00:00.000Z', updatedAt: '2026-12-27T00:00:00.000Z',
    schemaVersion: 1, synced: false, syncId: `sync-${bossId}-${survivalMs}`, syncedAt: null, ...extra,
  };
}
const rawRecordsFile = (records: unknown[]) => JSON.stringify({ schemaVersion: 1, updatedAt: '2026-12-27T00:00:00.000Z', records });
function validUnlock(id: string, value = 10050): Record<string, unknown> {
  return {
    id, bossId: id.startsWith('gear') ? 'gearknight' : id.startsWith('void') ? 'void' : 'chrono',
    difficulty: 'impossible', unlockedAt: '2026-12-27T00:00:00.000Z', firstUnlockedAt: '2026-12-27T00:00:00.000Z',
    metric: { key: 'rotorInsideMs', value, threshold: 10000 },
    run: { survivalMs: 120000, cycle: 1, stage: 4, outcome: 'victory' }, schemaVersion: 1,
  };
}
const rawAchievementsFile = (unlocks: unknown[]) => JSON.stringify({ schemaVersion: 1, updatedAt: '2026-12-27T00:00:00.000Z', unlocks });
const unknownRecord = { bossId: 'futureboss', mode: 'normal', difficulty: 'easy', survivalMs: 2222 };
const unknownUnlock = { id: 'future.achievement', bossId: 'futureboss', difficulty: 'easy', unlockedAt: '2026-12-27T00:00:00.000Z' };
const claimsBackupSuccess = (notice: string | null) => /원본은 백업에 보관(?!하지)/.test(notice ?? '');

/** 모든 시나리오를 순차 실행한다(각 시나리오는 새 탭 모듈·새 저장소). */
async function main(): Promise<void> {
  // 1·4·5 records
  {
    const raw = rawRecordsFile([validRecord('chrono', 10000), unknownRecord]);
    const storage = new MockStorage({ [REC_KEY]: raw });
    const locks = new MockLocks(); locks.attachStorage(storage);
    installGlobals(storage, locks);
    const tab = await newTab('rec1') as TabModule;
    // CMD-20261225-026: Web Locks 지원 환경에서는 읽기 경로 백업이 락 안 비동기 작업으로 보호된다(같은 단언, 완료 후 재조회).
    tab.loadBestRecords();
    await waitFor(() => storage.raw(REC_BACKUP) === raw, 2000);
    const f = tab.loadBestRecords();
    equal('1 미지 기록: 안내 정확', f.notice, '알 수 없는 기록 1건을 제외했습니다(원본은 백업에 보관).');
    equal('1 미지 기록: 원본 raw 그대로 백업', storage.raw(REC_BACKUP), raw);
    equal('1 미지 기록: 정상 기록 유지', f.records.map((r) => r.key).join(','), 'chrono:normal:normal:survival');
    tab.submitRun({ bossId: 'mirror', mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 30000, hpLeft: 4, cycle: 1, stage: 2 });
    const committed = await waitFor(() => (JSON.parse(storage.raw(REC_KEY) ?? '{}').records ?? []).length === 2, 2000);
    check('4 이후 정상 저장: 2건 저장', committed);
    equal('4 이후 정상 저장: 미지 항목 원문 백업 유지(복구 가능)', storage.raw(REC_BACKUP), raw);
    const writesBefore = storage.writes(REC_BACKUP);
    for (let i = 0; i < 5; i += 1) tab.loadBestRecords();
    equal('5 반복 로드: 추가 백업 쓰기 0', storage.writes(REC_BACKUP), writesBefore);
    check('10 락 계약: 무락 쓰기 0·동시 보유 최대 1', locks.writesWithoutLock === 0 && locks.maxActive === 1, { wl: locks.writesWithoutLock, max: locks.maxActive });
  }

  // 2 achievements
  {
    const raw = rawAchievementsFile([validUnlock('gear.rotorPerfect'), unknownUnlock]);
    const storage = new MockStorage({ [ACH_KEY]: raw });
    installGlobals(storage, new MockLocks());
    const tab = await newTab('ach1') as TabModule;
    tab.loadAchievements();
    await waitFor(() => storage.raw(ACH_BACKUP) === raw, 2000);
    const f = tab.loadAchievements();
    equal('2 미지 업적: 안내 정확', f.notice, '알 수 없는 업적 1건을 제외했습니다(원본은 백업에 보관).');
    equal('2 미지 업적: 원본 raw 그대로 백업', storage.raw(ACH_BACKUP), raw);
    equal('2 미지 업적: 정상 업적 유지', f.unlocks.map((u) => u.id).join(','), 'gear.rotorPerfect');
    const g = tab.grantAchievement({
      id: 'void.eventHorizon', bossId: 'void', difficulty: 'hard',
      metric: { key: 'voidBandHoldMs', value: 7600, threshold: 7500 },
      run: { survivalMs: 90000, cycle: 1, stage: 4, outcome: 'victory' },
    });
    // CMD-20261225-025: Web Locks 환경에서는 지급이 업적 전용 락 안에서 비동기 커밋된다(동기 반환 계약 유지).
    const achCommitted = await waitFor(() => {
      const saved = JSON.parse(storage.raw(ACH_KEY) ?? '{}');
      return Array.isArray(saved.unlocks) && saved.unlocks.length === 2 && saved.unlocks.some((u: { id: string }) => u.id === 'void.eventHorizon');
    }, 2000);
    const saved = JSON.parse(storage.raw(ACH_KEY) ?? '{}');
    check('4 업적 지급 후 2건 저장', g.granted && achCommitted && (saved.unlocks ?? []).length === 2, saved.unlocks?.length);
    equal('4 업적 지급 후 미지 항목 원문 백업 유지', storage.raw(ACH_BACKUP), raw);
  }

  // 3 multiple unknowns
  {
    const rawRec = rawRecordsFile([validRecord('chrono', 10000), unknownRecord, { bossId: 'chrono', mode: 'weird', difficulty: 'easy', survivalMs: 5 }, { bossId: 'void', mode: 'normal', difficulty: 'normal', survivalMs: -5 }]);
    const stR = new MockStorage({ [REC_KEY]: rawRec });
    installGlobals(stR, new MockLocks());
    const tabR = await newTab('recMulti') as TabModule;
    tabR.loadBestRecords();
    await waitFor(() => stR.raw(REC_BACKUP) === rawRec, 2000);
    equal('3 미지 기록 3건: 개수 안내 정확', tabR.loadBestRecords().notice, '알 수 없는 기록 3건을 제외했습니다(원본은 백업에 보관).');
    equal('3 미지 기록: 원본 백업', stR.raw(REC_BACKUP), rawRec);

    const rawAch = rawAchievementsFile([validUnlock('gear.rotorPerfect'), unknownUnlock, { id: 'another.future' }]);
    const stA = new MockStorage({ [ACH_KEY]: rawAch });
    installGlobals(stA, new MockLocks());
    const tabA = await newTab('achMulti') as TabModule;
    tabA.loadAchievements();
    await waitFor(() => stA.raw(ACH_BACKUP) === rawAch, 2000);
    equal('3 미지 업적 2건: 개수 안내 정확', tabA.loadAchievements().notice, '알 수 없는 업적 2건을 제외했습니다(원본은 백업에 보관).');
    equal('3 미지 업적: 원본 백업', stA.raw(ACH_BACKUP), rawAch);
  }

  // 6 existing backup
  {
    const olderBackup = rawRecordsFile([{ bossId: 'olderfuture', mode: 'normal', difficulty: 'easy', survivalMs: 7777 }]);
    const raw = rawRecordsFile([validRecord('chrono', 10000), unknownRecord]);
    const storage = new MockStorage({ [REC_KEY]: raw, [REC_BACKUP]: olderBackup });
    const locks = new MockLocks(); locks.attachStorage(storage);
    installGlobals(storage, locks);
    const tab = await newTab('recOldBackup') as TabModule;
    tab.loadBestRecords();
    await waitFor(() => (tab.loadBestRecords().notice ?? '').includes('이전 백업이 보존되어'), 2000);
    const f = tab.loadBestRecords();
    equal('6 가치 있는 이전 백업 보존(덮어쓰기 0)', storage.raw(REC_BACKUP), olderBackup);
    equal('6 가치 있는 이전 백업: 쓰기 0', storage.writes(REC_BACKUP), 0);
    check('6 새 원본 미보관: 성공 안내 금지·정확한 문구', !claimsBackupSuccess(f.notice) && (f.notice ?? '').includes('이전 백업이 보존되어'), f.notice);
    tab.submitRun({ bossId: 'mirror', mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 40000, hpLeft: 4, cycle: 1, stage: 2 });
    await sleep(120);
    equal('6 백업 미확보: 미지 항목 포함 원본 조용히 덮어쓰지 않음', storage.raw(REC_KEY), raw);

    const olderSubset = rawRecordsFile([validRecord('chrono', 10000)]);
    const st2 = new MockStorage({ [REC_KEY]: raw, [REC_BACKUP]: olderSubset });
    installGlobals(st2, new MockLocks());
    const tab2 = await newTab('recSupersededBackup') as TabModule;
    tab2.loadBestRecords();
    await waitFor(() => st2.raw(REC_BACKUP) === raw, 2000);
    equal('6 현재 원본에 포함된 이전 백업은 현재 원본으로 교체', st2.raw(REC_BACKUP), raw);
    equal('6 교체 시 백업 쓰기 1회', st2.writes(REC_BACKUP), 1);

    const olderAch = rawAchievementsFile([validUnlock('gear.rotorPerfect')]);
    const rawAch = rawAchievementsFile([validUnlock('gear.rotorPerfect'), unknownUnlock]);
    const stA = new MockStorage({ [ACH_KEY]: rawAch, [ACH_BACKUP]: olderAch });
    installGlobals(stA, new MockLocks());
    const tabA = await newTab('achSupersededBackup') as TabModule;
    tabA.loadAchievements();
    await waitFor(() => stA.raw(ACH_BACKUP) === rawAch, 2000);
    equal('6 업적: 포함된 이전 백업은 현재 원본으로 교체', stA.raw(ACH_BACKUP), rawAch);
  }

  // 7 corrupt JSON
  {
    const storage = new MockStorage({ [REC_KEY]: '{broken json!!' });
    installGlobals(storage, new MockLocks());
    const tab = await newTab('recCorrupt') as TabModule;
    tab.loadBestRecords();
    await waitFor(() => claimsBackupSuccess(tab.loadBestRecords().notice), 2000);
    const f = tab.loadBestRecords();
    check('7 손상 기록: 원문 백업·안내 유지', storage.raw(REC_BACKUP) === '{broken json!!' && (f.notice ?? '').includes('기록을 읽지 못했습니다') && claimsBackupSuccess(f.notice), f.notice);

    const stA = new MockStorage({ [ACH_KEY]: '{broken json' });
    installGlobals(stA, new MockLocks());
    const tabA = await newTab('achCorrupt') as TabModule;
    tabA.loadAchievements();
    await waitFor(() => claimsBackupSuccess(tabA.loadAchievements().notice), 2000);
    const fA = tabA.loadAchievements();
    check('7 손상 업적: 원문 백업·안내', stA.raw(ACH_BACKUP) === '{broken json' && (fA.notice ?? '').includes('업적을 읽지 못했습니다') && claimsBackupSuccess(fA.notice), fA.notice);

    const stAFail = new MockStorage({ [ACH_KEY]: '{broken json' }, { failSetKeys: [ACH_BACKUP] });
    installGlobals(stAFail, new MockLocks());
    const tabAFail = await newTab('achCorruptFail') as TabModule;
    tabAFail.loadAchievements();
    await waitFor(() => (tabAFail.loadAchievements().notice ?? '').includes('실패'), 2000);
    const fAFail = tabAFail.loadAchievements();
    check('7 손상 업적+백업 실패: 성공 안내 금지·실패 안내', !claimsBackupSuccess(fAFail.notice) && (fAFail.notice ?? '').includes('실패'), fAFail.notice);
  }

  // 8 backup failure
  {
    const raw = rawRecordsFile([validRecord('chrono', 10000), unknownRecord]);
    const storage = new MockStorage({ [REC_KEY]: raw }, { failSetKeys: [REC_BACKUP] });
    const locks = new MockLocks(); locks.attachStorage(storage);
    installGlobals(storage, locks);
    const tab = await newTab('recBackupFail') as TabModule;
    tab.loadBestRecords();
    await waitFor(() => (tab.loadBestRecords().notice ?? '').includes('실패'), 2000);
    const f = tab.loadBestRecords();
    check('8 백업 실패: 성공 안내 금지·실패 안내', !claimsBackupSuccess(f.notice) && (f.notice ?? '').includes('실패'), f.notice);
    tab.submitRun({ bossId: 'mirror', mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 50000, hpLeft: 4, cycle: 1, stage: 2 });
    await sleep(400);
    equal('8 백업 실패: 미지 항목 포함 원본 조용히 덮어쓰지 않음', storage.raw(REC_KEY), raw);
    storage.failSetKeys.delete(REC_BACKUP);
    const recovered = await waitFor(() => {
      const saved = JSON.parse(storage.raw(REC_KEY) ?? '{}');
      return storage.raw(REC_BACKUP) === raw && Array.isArray(saved.records) && saved.records.length === 2;
    }, 4000);
    check('8 백업 복구 후: 백업 저장 + 새 기록 커밋', recovered, { backup: storage.raw(REC_BACKUP) === raw });
    equal('8 백업 복구 후: 무락 쓰기 0', locks.writesWithoutLock, 0);

    const rawA = rawAchievementsFile([validUnlock('gear.rotorPerfect'), unknownUnlock]);
    const stA = new MockStorage({ [ACH_KEY]: rawA }, { failSetKeys: [ACH_BACKUP] });
    installGlobals(stA, new MockLocks());
    const tabA = await newTab('achBackupFail') as TabModule;
    tabA.loadAchievements();
    await waitFor(() => (tabA.loadAchievements().notice ?? '').includes('실패'), 2000);
    const fA = tabA.loadAchievements();
    check('8 업적 백업 실패: 성공 안내 금지·실패 안내', !claimsBackupSuccess(fA.notice) && (fA.notice ?? '').includes('실패'), fA.notice);
    tabA.grantAchievement({ id: 'void.eventHorizon', bossId: 'void', difficulty: 'hard', metric: { key: 'voidBandHoldMs', value: 7600, threshold: 7500 }, run: { survivalMs: 90000, cycle: 1, stage: 4, outcome: 'victory' } });
    equal('8 업적 백업 실패: 원본(미지 항목 포함) 조용히 덮어쓰지 않음', stA.raw(ACH_KEY), rawA);
    // 비동기 재시도 타이머가 다음 시나리오의 전역 저장소에 닿지 않게 이 탭의 보류 큐만 정리한다(저장된 값은 그대로).
    tabA.resetAchievementCache?.();
  }

  // 9 future schema read-only
  {
    const futureRaw = JSON.stringify({ schemaVersion: 2, updatedAt: '2026-12-27T00:00:00.000Z', records: [validRecord('mirror', 999999), unknownRecord] });
    const storage = new MockStorage({ [REC_KEY]: futureRaw });
    installGlobals(storage, new MockLocks());
    const tab = await newTab('recFuture') as TabModule;
    const ro = tab.loadBestRecords();
    const blocked = tab.submitRun({ bossId: 'mirror', mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 1_000_000, hpLeft: 5, cycle: 9, stage: 4 });
    equal('9 상위 schemaVersion: 읽기 전용', ro.readOnly, true);
    check('9 상위 schemaVersion: 백업 쓰기 0·원문 불변·기록 거부', storage.raw(REC_BACKUP) === null && storage.raw(REC_KEY) === futureRaw && blocked.isNewBest === false);
  }

  // 10 multi-tab record race (모의 4탭 동시 8제출)
  {
    const seed = rawRecordsFile([validRecord('chrono', 10000), validRecord('gearknight', 20000), validRecord('void', 30000), validRecord('mirror', 40000)]);
    const storage = new MockStorage({ [REC_KEY]: seed });
    const locks = new MockLocks(); locks.attachStorage(storage);
    installGlobals(storage, locks);
    const tabs = await Promise.all([0, 1, 2, 3].map((i) => newTab(`race${i}`) as Promise<TabModule>));
    const submissions: Array<[number, string, number]> = [
      [0, 'chrono', 15000], [1, 'chrono', 12000],
      [0, 'gearknight', 25000], [1, 'gearknight', 22000],
      [2, 'void', 35000], [3, 'void', 55000],
      [2, 'mirror', 60000], [3, 'mirror', 45000],
    ];
    for (const [tabIdx, bossId, survivalMs] of submissions) {
      tabs[tabIdx].submitRun({ bossId, mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs, hpLeft: 3, cycle: 1, stage: 3 });
    }
    const settled = await waitFor(() => {
      const saved = JSON.parse(storage.raw(REC_KEY) ?? '{}').records ?? [];
      const byKey = new Map(saved.map((r: Record<string, unknown>) => [`${r.bossId}`, r.survivalMs]));
      return byKey.get('chrono') === 15000 && byKey.get('gearknight') === 25000 && byKey.get('void') === 55000 && byKey.get('mirror') === 60000;
    }, 3000);
    check('10 4탭 동시 8제출: 유실 0·키별 최댓값', settled);
    equal('10 다중 탭: 무락 쓰기 0', locks.writesWithoutLock, 0);
    check('10 다중 탭: 락 직렬화 최대 동시 보유 1', locks.maxActive === 1, locks.maxActive);
  }

  // 11 storage unavailable: 예외 0·유한 재시도·원본 유지
  {
    const raw = rawRecordsFile([validRecord('chrono', 10000), unknownRecord]);
    const storage = new MockStorage({ [REC_KEY]: raw }, { failAllSet: true });
    const locks = new MockLocks(); locks.attachStorage(storage);
    installGlobals(storage, locks);
    let thrown = 0;
    let tab: TabModule;
    try {
      tab = await newTab('recStorageFail') as TabModule;
      tab.loadBestRecords();
      tab.submitRun({ bossId: 'mirror', mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 60000, hpLeft: 2, cycle: 1, stage: 2 });
      await sleep(3600);
    } catch {
      thrown += 1;
    }
    equal('11 저장 불가 환경: 예외 0', thrown, 0);
    check('11 저장 불가 환경: 유한 재시도(무한 재시도 0)', storage.attempts(REC_KEY) <= 8 && storage.attempts(REC_BACKUP) <= 8, { primary: storage.attempts(REC_KEY), backup: storage.attempts(REC_BACKUP) });
    equal('11 저장 불가 환경: 원본(미지 항목 포함) 유지', storage.raw(REC_KEY), raw);
    void tab;
  }

  // 11b localStorage 없음
  {
    installGlobals(null, null);
    let thrown = 0;
    let storageKind: string | null = null;
    try {
      const tab = await newTab('noStorage') as TabModule;
      storageKind = tab.loadBestRecords().storage;
      tab.submitRun({ bossId: 'mirror', mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 1000, hpLeft: 1, cycle: 1, stage: 1 });
      tab.grantAchievement({ id: 'void.eventHorizon', bossId: 'void', difficulty: 'easy', metric: { key: 'voidBandHoldMs', value: 9000, threshold: 7500 }, run: { survivalMs: 1, cycle: 1, stage: 1, outcome: 'victory' } });
    } catch {
      thrown += 1;
    }
    check('11 localStorage 없음: 예외 0·memory 보관', thrown === 0 && storageKind === 'memory', { thrown, storageKind });
  }
}

await main();

if (failures.length > 0) {
  console.error(`\n✗ recordsBackupIntegrity 테스트 실패 ${failures.length}건 / 통과 ${passed}건`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log(`✓ recordsBackupIntegrity 테스트 통과 ${passed}건`);
