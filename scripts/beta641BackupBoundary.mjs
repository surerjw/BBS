/**
 * CMD-20261225-026 P0 — 읽기 경로 동기 백업 쓰기 경계 검증(배리어 기반 경쟁 순서 의도 재현).
 *
 * 실행: node scripts/beta641BackupBoundary.mjs
 *
 * - `git show dc7b965:src/lib/{achievements,bestRecords}.ts`(수정 전)와 현재 소스(수정 후)를 각각
 *   Node용 ESM으로 번들하고, 시나리오마다 새 복사본을 동적 import해 독립 모듈 상태(새 탭)를 만든다.
 * - MockStorage + MockLocks(Web Locks 지원 환경)로 실제 배타 락 직렬화와 저장소 쓰기를 계측한다.
 * - 배리어(barrier): MockStorage.getItem 훅으로 "탭 A가 백업 키를 읽은 직후 ~ 쓰기 직전"에
 *   탭 B의 저장 경로(미지 원문 백업 + 정상 원문 커밋)를 의도적으로 끼워 넣어 경쟁 순서를 재현한다.
 * - 수정 전(dc7b965): 배리어 경쟁에서 가치 있는 백업(raw Z)이 오래된 raw X로 덮여 유실됨을 확인.
 * - 수정 후: 같은 경쟁 순서를 락 게이트로 재현해도 백업 유실 0, 무락 백업 쓰기 0, 요청 폭주 0 등을 확인.
 * - 결과: docs/data/beta-641/release/p0-backup-boundary.json
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const OUT_DIR = join('docs', 'data', 'beta-641', 'release');
const TMP = join(ROOT, '.tmp-test', 'beta641-p0');
const ACH_KEY = 'clocktower.achievements.v1';
const ACH_BACKUP = 'clocktower.achievements.v1.backup';
const ACH_LOCK = 'clocktower.achievements.v1';
const REC_KEY = 'clocktower.records.best.v1';
const REC_BACKUP = 'clocktower.records.best.v1.backup';
const REC_LOCK = 'clocktower.records.best.v1';

mkdirSync(OUT_DIR, { recursive: true });
rmSync(TMP, { recursive: true, force: true });
mkdirSync(join(TMP, 'prefix'), { recursive: true });
mkdirSync(join(TMP, 'postfix'), { recursive: true });
mkdirSync(join(TMP, 'tabs'), { recursive: true });

// ── 번들 준비: 수정 전(dc7b965) / 수정 후(현재 소스) ──────────────────────────
function buildBundle(id, opts) {
  const dir = join(TMP, id);
  if (opts.extract) {
    for (const [file, out] of opts.extract) {
      const source = execFileSync('git', ['show', `dc7b965:src/lib/${file}`], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
      writeFileSync(join(dir, out), source);
    }
  }
  writeFileSync(join(dir, 'entry.ts'), opts.entry);
  const outfile = join(dir, 'bundle.mjs');
  execFileSync(join(ROOT, 'node_modules', '.bin', 'esbuild'), [
    join(dir, 'entry.ts'), '--bundle', '--platform=node', '--format=esm', `--outfile=${outfile}`, '--log-level=error',
  ], { stdio: 'inherit' });
  if (!existsSync(outfile)) throw new Error(`번들 실패: ${id}`);
}

buildBundle('prefix', {
  extract: [['achievements.ts', 'achievements.ts'], ['bestRecords.ts', 'bestRecords.ts']],
  entry: "export * from './achievements';\nexport * from './bestRecords';\n",
});
buildBundle('postfix', {
  entry: "export * from '../../../src/lib/achievements';\nexport * from '../../../src/lib/bestRecords';\n",
});

let tabSeq = 0;
async function newTab(kind) {
  tabSeq += 1;
  const file = join(TMP, 'tabs', `tab-${kind}-${tabSeq}.mjs`);
  copyFileSync(join(TMP, kind, 'bundle.mjs'), file);
  return import(pathToFileURL(file).href);
}

// ── Mock 저장소·락 (배리어 훅·계측) ──────────────────────────────────────────
class MockStorage {
  constructor(seed = {}, opts = {}) {
    this.map = new Map(Object.entries(seed));
    this.writes = new Map();
    this.attempts = new Map();
    this.unlockedWrites = new Map();
    this.failSetKeys = new Set(opts.failSetKeys ?? []);
    this.lockHeld = () => true;
    this.lockNameFor = (k) => (k === ACH_KEY || k === ACH_BACKUP ? ACH_LOCK : k === REC_KEY || k === REC_BACKUP ? REC_LOCK : null);
    this.barrier = null; // { key, onRead, fired }
  }
  getItem(k) {
    if (this.barrier && this.barrier.key === k && !this.barrier.running) {
      const stale = this.map.has(k) ? this.map.get(k) : null;
      this.barrier.running = true;
      this.barrier.fired += 1;
      try { this.barrier.onRead(); } finally { this.barrier.running = false; }
      return stale;
    }
    return this.map.has(k) ? this.map.get(k) : null;
  }
  setItem(k, v) {
    this.attempts.set(k, (this.attempts.get(k) ?? 0) + 1);
    if (this.failSetKeys.has(k)) {
      const e = new Error(`quota:${k}`);
      e.name = 'QuotaExceededError';
      throw e;
    }
    const lockName = this.lockNameFor(k);
    if (lockName && !this.lockHeld(lockName)) this.unlockedWrites.set(k, (this.unlockedWrites.get(k) ?? 0) + 1);
    this.map.set(k, String(v));
    this.writes.set(k, (this.writes.get(k) ?? 0) + 1);
  }
  removeItem(k) { this.map.delete(k); }
  clear() { this.map.clear(); }
  key(i) { return [...this.map.keys()][i] ?? null; }
  get length() { return this.map.size; }
  raw(k) { return this.map.has(k) ? this.map.get(k) : null; }
  writeCount(k) { return this.writes.get(k) ?? 0; }
  attemptCount(k) { return this.attempts.get(k) ?? 0; }
  unlocked(k) { return this.unlockedWrites.get(k) ?? 0; }
  totalUnlocked() { let n = 0; for (const v of this.unlockedWrites.values()) n += v; return n; }
}

class MockLocks {
  constructor(opts = {}) {
    this.mode = opts.mode ?? 'normal'; // normal | gate | reject | timeout
    this.held = new Set();
    this.queues = new Map();
    this.requests = [];
    this.active = 0;
    this.maxActive = 0;
    this.nested = 0;
    this.callbackDepth = 0;
  }
  isHeld(name) { return this.held.has(name); }
  request(name, options, callback) {
    let cb = callback;
    let opts = options;
    if (typeof options === 'function') { cb = options; opts = undefined; }
    this.requests.push({ name, hasSignal: Boolean(opts && opts.signal), mode: opts && opts.mode });
    if (this.mode === 'reject') {
      const err = new Error('lock denied');
      err.name = 'SecurityError';
      return Promise.reject(err);
    }
    return new Promise((resolve, reject) => {
      const entry = { name, cb, resolve, reject, cancelled: false, granted: false };
      const q = this.queues.get(name) ?? [];
      q.push(entry);
      this.queues.set(name, q);
      const signal = opts && opts.signal;
      if (signal) {
        const abort = () => {
          if (entry.cancelled || entry.granted) return;
          entry.cancelled = true;
          const err = new Error('lock request aborted');
          err.name = 'AbortError';
          reject(err);
          this.pump(name);
        };
        if (signal.aborted) { abort(); return; }
        signal.addEventListener('abort', abort, { once: true });
      }
      if (this.mode === 'normal') this.pump(name);
      // gate: releaseNext() 로만 부여 / timeout: 부여하지 않음(AbortSignal 로만 종료)
    });
  }
  runEntry(name, entry) {
    entry.granted = true;
    this.held.add(name);
    this.active += 1;
    this.maxActive = Math.max(this.maxActive, this.active);
    if (this.callbackDepth > 0) this.nested += 1;
    let out;
    let error = null;
    this.callbackDepth += 1;
    try { out = entry.cb(); } catch (err) { error = err; }
    this.callbackDepth -= 1;
    this.held.delete(name);
    this.active -= 1;
    if (error) entry.reject(error); else entry.resolve(out);
  }
  pump(name) {
    const q = this.queues.get(name) ?? [];
    while (q.length && q[0].cancelled) q.shift();
    if (this.held.has(name) || q.length === 0) return;
    const entry = q.shift();
    setTimeout(() => {
      if (entry.cancelled) { this.pump(name); return; }
      this.runEntry(name, entry);
      this.pump(name);
    }, 0);
  }
  /** gate 모드: 대기 중인 첫 요청을 결정론적으로 부여한다. */
  releaseNext() {
    for (const [name, q] of this.queues) {
      while (q.length && q[0].cancelled) q.shift();
      if (q.length === 0 || this.held.has(name)) continue;
      const entry = q.shift();
      this.runEntry(name, entry);
      return { name };
    }
    return null;
  }
  pendingCount() {
    let n = 0;
    for (const q of this.queues.values()) n += q.filter((e) => !e.cancelled).length;
    return n;
  }
}

function installGlobals(storage, locks) {
  if (storage === null) delete globalThis.localStorage;
  else Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true, writable: true });
  if (locks === null) delete globalThis.navigator;
  else Object.defineProperty(globalThis, 'navigator', { value: { locks }, configurable: true, writable: true });
  if (storage && locks) storage.lockHeld = (name) => locks.isHeld(name);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(cond, timeoutMs = 3000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (cond()) return true;
    await sleep(5);
  }
  return cond();
}
async function flush(n = 6) { for (let i = 0; i < n; i += 1) await sleep(0); }

// ── 데이터 헬퍼 ────────────────────────────────────────────────────────────
function validUnlock(id, value = 10050, extra = {}) {
  return {
    id, bossId: id.startsWith('gear') ? 'gearknight' : id.startsWith('void') ? 'void' : 'chrono',
    difficulty: 'impossible', unlockedAt: '2026-12-28T00:00:00.000Z', firstUnlockedAt: '2026-12-28T00:00:00.000Z',
    metric: { key: 'rotorInsideMs', value, threshold: 10000 },
    run: { survivalMs: 120000, cycle: 1, stage: 4, outcome: 'victory' }, schemaVersion: 1, ...extra,
  };
}
const rawAchievementsFile = (unlocks, extra = {}) => JSON.stringify({ schemaVersion: 1, updatedAt: '2026-12-28T00:00:00.000Z', unlocks, ...extra });
function validRecord(bossId, survivalMs, extra = {}) {
  return {
    key: `${bossId}:normal:normal:survival`, bossId, mode: 'normal', difficulty: 'normal', metric: 'survival',
    survivalMs, survivalSeconds: Math.floor(survivalMs / 1000), cycle: 1, stage: 1, reachVersion: 1,
    hpLeft: 3, outcome: 'victory', achievedAt: '2026-12-28T00:00:00.000Z', updatedAt: '2026-12-28T00:00:00.000Z',
    schemaVersion: 1, synced: false, syncId: `sync-${bossId}-${survivalMs}`, syncedAt: null, ...extra,
  };
}
const rawRecordsFile = (records, extra = {}) => JSON.stringify({ schemaVersion: 1, updatedAt: '2026-12-28T00:00:00.000Z', records, ...extra });
const grantInput = (id, value = 8000) => ({
  id,
  bossId: id.startsWith('gear') ? 'gearknight' : id.startsWith('void') ? 'void' : 'chrono',
  difficulty: 'hard',
  metric: { key: id === 'void.eventHorizon' ? 'voidBandHoldMs' : id === 'chrono.hp1RampageClear' ? 'hpAtRampageEntry' : 'rotorInsideMs', value, threshold: 7500 },
  run: { survivalMs: 90000, cycle: 1, stage: 4, outcome: 'victory' },
});
const dropInput = { bossId: 'mirror', mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 30000, hpLeft: 4, cycle: 1, stage: 2 };

function containsUnknownEntry(backupRaw, marker) {
  return typeof backupRaw === 'string' && backupRaw.includes(marker);
}

// ── 결과 기록 ───────────────────────────────────────────────────────────────
const out = {
  generatedAt: new Date().toISOString(),
  command: 'CMD-20261225-026 P0',
  baseline: { live: 'Beta 6.4.0 f8c1fd3', originMain: '3e743f0', prefixCommit: 'dc7b965', postfix: 'working tree' },
  barrierMethod: 'MockStorage.getItem 훅: 탭 A가 백업 키를 읽은 직후(판정 직전) 탭 B의 저장 경로 상태 변경을 동기 실행한 뒤 stale 값을 반환. 수정 후에는 MockLocks gate 로 락 요청 순서를 의도적으로 고정.',
  prefix: {},
  postfix: {},
  summary: {},
};
let passCount = 0;
let failCount = 0;
const checks = [];
function record(group, name, ok, detail) {
  checks.push({ group, name, ok, detail });
  if (ok) passCount += 1; else failCount += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} [${group}] ${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 240)}`}`);
}

// ═══════════════════════════════════════════════════════════════════════════
// A. 수정 전(dc7b965) — 배리어 기반 경쟁 순서 재현 (결함 재현)
// ═══════════════════════════════════════════════════════════════════════════
{
  const rawX = rawAchievementsFile([validUnlock('gear.rotorPerfect'), { id: 'future.alpha', bossId: 'future', tag: 'ALPHA-INFO' }]);
  const rawZ = rawAchievementsFile([validUnlock('gear.rotorPerfect', 11000), { id: 'future.beta', bossId: 'future', tag: 'BETA-INFO' }]);
  const cleanY = rawAchievementsFile([validUnlock('gear.rotorPerfect', 11000), validUnlock('void.eventHorizon', 8000)]);
  const storage = new MockStorage({ [ACH_KEY]: rawX });
  const locks = new MockLocks();
  installGlobals(storage, locks);
  const tabA = await newTab('prefix');
  const tabB = await newTab('prefix');
  storage.barrier = {
    key: ACH_BACKUP, fired: 0, running: false,
    onRead: () => {
      // 탭 B(저장 경로): 다른 원문 raw Z(미지 항목 BETA-INFO 포함)를 백업한 뒤 정상 원문 Y 로 커밋.
      storage.map.set(ACH_KEY, rawZ);
      tabB.loadAchievements(); // 수정 전 읽기 경로: 동기 백업 → BACKUP = rawZ
      storage.map.set(ACH_KEY, cleanY); // 커밋 완료 상태(백업 rawZ 확보 후 정상 원문 저장)
      storage.barrierBBackup = storage.raw(ACH_BACKUP) === rawZ;
    },
  };
  const viewA = tabA.loadAchievements();
  const backupFinal = storage.raw(ACH_BACKUP);
  out.prefix.achievements = {
    barrierFired: storage.barrier.fired,
    tabBBackedUpZ: storage.barrierBBackup === true,
    finalKeyIsCleanY: storage.raw(ACH_KEY) === cleanY,
    backupFinalIsRawX: backupFinal === rawX,
    backupFinalHasBetaInfo: containsUnknownEntry(backupFinal, 'BETA-INFO'),
    backupFinalHasAlphaInfo: containsUnknownEntry(backupFinal, 'ALPHA-INFO'),
    noticeA: viewA?.notice ?? null,
    backupWrites: storage.writeCount(ACH_BACKUP),
    valueLost: !containsUnknownEntry(backupFinal, 'BETA-INFO'),
  };
  record('prefix-ach', '배리어로 경쟁 순서 재현(getItem 훅 1회 발화)', storage.barrier.fired === 1, out.prefix.achievements);
  record('prefix-ach', '수정 전: 오래된 판정(raw X)이 가치 있는 백업(raw Z·BETA-INFO)을 덮어 유실', out.prefix.achievements.valueLost === true, out.prefix.achievements);
  record('prefix-ach', '수정 전: 유실된 BETA-INFO 는 KEY(clean Y)·BACKUP(raw X) 어디서도 복구 불가', !containsUnknownEntry(storage.raw(ACH_KEY), 'BETA-INFO') && !containsUnknownEntry(backupFinal, 'BETA-INFO'));
}
{
  // 같은 경쟁을 기록(bestRecords)에서도 재현.
  const rawX = rawRecordsFile([validRecord('chrono', 10000), { bossId: 'futureboss', mode: 'normal', difficulty: 'easy', survivalMs: 1111, tag: 'REC-ALPHA' }]);
  const rawZ = rawRecordsFile([validRecord('chrono', 12000), { bossId: 'futureboss', mode: 'normal', difficulty: 'easy', survivalMs: 2222, tag: 'REC-BETA' }]);
  const cleanY = rawRecordsFile([validRecord('chrono', 12000), validRecord('mirror', 30000)]);
  const storage = new MockStorage({ [REC_KEY]: rawX });
  const locks = new MockLocks();
  installGlobals(storage, locks);
  const tabA = await newTab('prefix');
  const tabB = await newTab('prefix');
  storage.barrier = {
    key: REC_BACKUP, fired: 0, running: false,
    onRead: () => {
      storage.map.set(REC_KEY, rawZ);
      tabB.loadBestRecords();
      storage.map.set(REC_KEY, cleanY);
      storage.barrierBBackup = storage.raw(REC_BACKUP) === rawZ;
    },
  };
  const viewA = tabA.loadBestRecords();
  const backupFinal = storage.raw(REC_BACKUP);
  out.prefix.records = {
    barrierFired: storage.barrier.fired,
    tabBBackedUpZ: storage.barrierBBackup === true,
    backupFinalHasBetaInfo: containsUnknownEntry(backupFinal, 'REC-BETA'),
    backupFinalHasAlphaInfo: containsUnknownEntry(backupFinal, 'REC-ALPHA'),
    noticeA: viewA?.notice ?? null,
    backupWrites: storage.writeCount(REC_BACKUP),
    valueLost: !containsUnknownEntry(backupFinal, 'REC-BETA'),
  };
  record('prefix-rec', '배리어로 경쟁 순서 재현(getItem 훅 1회 발화)', storage.barrier.fired === 1, out.prefix.records);
  record('prefix-rec', '수정 전: 오래된 판정(raw X)이 가치 있는 백업(raw Z·REC-BETA)을 덮어 유실', out.prefix.records.valueLost === true, out.prefix.records);
}

// ═══════════════════════════════════════════════════════════════════════════
// B. 수정 후(현재 소스) — P0 필수 검증 8항 (업적·기록 대칭)
// ═══════════════════════════════════════════════════════════════════════════
async function postfixAchievements() {
  const post = (out.postfix.achievements = {});

  // G1. 오래된 원문 판정 이후 백업 쓰기 경쟁 — 가치 있는 백업 유실 0 (락 게이트 배리어)
  {
    const rawX = rawAchievementsFile([validUnlock('gear.rotorPerfect'), { id: 'future.alpha', bossId: 'future', tag: 'ALPHA-INFO' }]);
    const rawZ = rawAchievementsFile([validUnlock('gear.rotorPerfect', 11000), { id: 'future.beta', bossId: 'future', tag: 'BETA-INFO' }]);
    const storage = new MockStorage({ [ACH_KEY]: rawX });
    const locks = new MockLocks({ mode: 'gate' });
    installGlobals(storage, locks);
    const tabA = await newTab('postfix');
    const tabB = await newTab('postfix');
    const viewA0 = tabA.loadAchievements(); // 백업 요청 A 대기(gate)
    const pendingNotice = viewA0.notice;
    // 경쟁: 다른 탭이 raw Z 로 원문을 바꾸고 Z 를 백업한 뒤 정상 원문 Y 로 커밋 완료.
    storage.map.set(ACH_KEY, rawZ);
    tabB.loadAchievements(); // 백업 요청 B 대기
    locks.releaseNext(); // B(또는 먼저 대기한 A) 부여 — 순서를 명시적으로 제어
    await flush();
    // A 의 요청이 먼저 부여되도록 gate 순서를 강제하려면: releaseNext 는 FIFO 이므로 A 가 먼저 부여됨.
    // A 락 안: 최신 원문=raw Z 재확인 → Z 백업 저장.
    await flush();
    locks.releaseNext(); // 남은 B 요청: 최신 원문=raw Z, 기존 백업=raw Z → present(추가 쓰기 0)
    await flush();
    const backupAfter = storage.raw(ACH_BACKUP);
    const viewA1 = tabA.loadAchievements();
    const viewB1 = tabB.loadAchievements();
    post.G1 = {
      pendingNotice,
      finalNoticeA: viewA1.notice,
      finalNoticeB: viewB1.notice,
      backupHasBetaInfo: containsUnknownEntry(backupAfter, 'BETA-INFO'),
      backupHasAlphaInfo: containsUnknownEntry(backupAfter, 'ALPHA-INFO'),
      backupWrites: storage.writeCount(ACH_BACKUP),
      lockRequests: locks.requests.length,
      unlockedWrites: storage.totalUnlocked(),
    };
    record('post-ach-G1', '오래된 원문 판정 이후 백업 쓰기 경쟁: 최신 raw Z 를 락 안에서 재확인해 백업(BETA-INFO 보존)', post.G1.backupHasBetaInfo === true, post.G1);
    record('post-ach-G1', '백업 확보 전 성공 안내 금지(초기 조회는 확인 중)', (pendingNotice ?? '').includes('확인 중') && !/원본은 백업에 보관/.test(pendingNotice ?? ''), pendingNotice);
    record('post-ach-G1', '완료 후 정확한 최종 안내·중복 백업 쓰기 0(1회)', /원본은 백업에 보관/.test(viewA1.notice ?? '') && storage.writeCount(ACH_BACKUP) === 1, post.G1);
    record('post-ach-G1', '무락 백업 쓰기 0·락 요청 중첩 0', storage.totalUnlocked() === 0 && locks.nested === 0, { unlocked: storage.totalUnlocked(), nested: locks.nested });
  }

  // G2. 서로 다른 보존 대상 원문 경쟁 — 복구 가능 정보 유실 0
  {
    // (a) 기존 가치 있는 백업 V vs 현재 원문 X(미지) → kept-existing: V 보존, 쓰기 0, X 덮어쓰기 차단.
    const backupV = rawAchievementsFile([validUnlock('gear.rotorPerfect', 15000)]);
    const rawX = rawAchievementsFile([validUnlock('gear.rotorPerfect', 10050), { id: 'future.alpha', bossId: 'future', tag: 'ALPHA-INFO' }]);
    const storage = new MockStorage({ [ACH_KEY]: rawX, [ACH_BACKUP]: backupV });
    const locks = new MockLocks();
    installGlobals(storage, locks);
    const tab = await newTab('postfix');
    tab.loadAchievements();
    await waitFor(() => (tab.loadAchievements().notice ?? '').includes('이전 백업이 보존되어'), 2000);
    const view = tab.loadAchievements();
    // (b) 오래된 판정(raw X)이 먼저 대기하다가, 락 획득 전에 원문이 정상 clean Y 로 바뀐 경우: 백업 쓰기 0, 기존 백업 유지.
    const rawX2 = rawAchievementsFile([validUnlock('gear.rotorPerfect'), { id: 'future.gamma', bossId: 'future', tag: 'GAMMA-INFO' }]);
    const cleanY = rawAchievementsFile([validUnlock('gear.rotorPerfect'), validUnlock('void.eventHorizon', 8000)]);
    const st2 = new MockStorage({ [ACH_KEY]: rawX2, [ACH_BACKUP]: backupV });
    const locks2 = new MockLocks({ mode: 'gate' });
    installGlobals(st2, locks2);
    const tab2 = await newTab('postfix');
    tab2.loadAchievements(); // 요청 대기
    st2.map.set(ACH_KEY, cleanY); // 다른 탭이 정상 원문으로 커밋
    locks2.releaseNext(); // 락 안 최신 원문 재확인 → 정상 → 백업 불필요
    await flush();
    const view2 = tab2.loadAchievements();
    // (c) 서로 다른 미지 원문 X·Z 가 동시에 경쟁 → 락 순서로 최신 원문 Z 백업 보존.
    const rawX3 = rawAchievementsFile([{ id: 'future.x', bossId: 'future', tag: 'X-INFO' }]);
    const rawZ3 = rawAchievementsFile([{ id: 'future.z', bossId: 'future', tag: 'Z-INFO' }]);
    const st3 = new MockStorage({ [ACH_KEY]: rawX3 });
    const locks3 = new MockLocks({ mode: 'gate' });
    installGlobals(st3, locks3);
    const tab3 = await newTab('postfix');
    const tab4 = await newTab('postfix');
    tab3.loadAchievements(); // X 요청 대기
    st3.map.set(ACH_KEY, rawZ3);
    tab4.loadAchievements(); // Z 요청 대기(먼저 대기한 X 요청이 먼저 부여됨)
    locks3.releaseNext(); // 첫 요청: 최신 원문 Z 재확인 → Z 백업
    await flush();
    locks3.releaseNext(); // 다음 요청: 최신 원문 Z, 백업 Z → present
    await flush();
    post.G2 = {
      keptExistingNotice: view.notice,
      backedUpXIntact: storage.raw(ACH_BACKUP) === backupV,
      keptExistingWrites: storage.writeCount(ACH_BACKUP),
      originalUntouched: storage.raw(ACH_KEY) === rawX,
      cleanRaceBackupWrites: st2.writeCount(ACH_BACKUP),
      cleanRaceBackupKept: st2.raw(ACH_BACKUP) === backupV,
      cleanRaceNotice: view2.notice,
      differentRawFinalBackupHasZ: containsUnknownEntry(st3.raw(ACH_BACKUP), 'Z-INFO'),
      differentRawBackupWrites: st3.writeCount(ACH_BACKUP),
    };
    record('post-ach-G2', '서로 다른 보존 대상 원문 경쟁: 가치 있는 이전 백업 유지(쓰기 0·복구 정보 보존)', post.G2.backedUpXIntact && post.G2.keptExistingWrites === 0 && (view.notice ?? '').includes('이전 백업이 보존되어'), post.G2);
    record('post-ach-G2', '대기 중 원문이 정상으로 바뀌면 백업 0·기존 백업 유지·불필요 쓰기 0', post.G2.cleanRaceBackupWrites === 0 && post.G2.cleanRaceBackupKept === true && post.G2.cleanRaceNotice === null, { writes: post.G2.cleanRaceBackupWrites, notice: post.G2.cleanRaceNotice });
    record('post-ach-G2', '서로 다른 미지 원문 경쟁: 최신 원문 Z 정보 백업 보존·유실 0', post.G2.differentRawFinalBackupHasZ === true && post.G2.differentRawBackupWrites === 1, post.G2);
  }

  // G3. 락 보유 중 다른 탭에서 조회 — 무락 백업 교체 0
  {
    const rawX = rawAchievementsFile([validUnlock('gear.rotorPerfect'), { id: 'future.alpha', bossId: 'future', tag: 'ALPHA-INFO' }]);
    const storage = new MockStorage({ [ACH_KEY]: rawX });
    const locks = new MockLocks({ mode: 'gate' });
    installGlobals(storage, locks);
    const tabA = await newTab('postfix');
    // 다른 탭이 락을 보유 중인 상태를 모사(gate: held 수동 점유 → 요청은 대기만).
    locks.held.add(ACH_LOCK);
    const reqBefore = locks.requests.length;
    const view = tabA.loadAchievements(); // 락 대기
    await sleep(30);
    const whileHeld = { backup: storage.raw(ACH_BACKUP), unlocked: storage.totalUnlocked(), pendingNotice: view.notice, lockReqs: locks.requests.length - reqBefore };
    record('post-ach-G3', '락 보유 중 다른 탭 조회: 대기 중 무락 백업 교체 0', whileHeld.backup === null && whileHeld.unlocked === 0 && (view.notice ?? '').includes('확인 중'), whileHeld);
    locks.held.delete(ACH_LOCK); // 락 해제
    locks.releaseNext(); // 대기 중인 읽기 백업 요청 부여
    await waitFor(() => /원본은 백업에 보관/.test(tabA.loadAchievements().notice ?? ''), 2000);
    const after = { backup: storage.raw(ACH_BACKUP), unlocked: storage.totalUnlocked(), notice: tabA.loadAchievements().notice, writes: storage.writeCount(ACH_BACKUP) };
    post.G3 = { whileHeld, after };
    record('post-ach-G3', '락 해제 후에만 백업 1회·무락 쓰기 0', after.backup === rawX && after.unlocked === 0 && after.writes === 1 && /원본은 백업에 보관/.test(after.notice ?? ''), post.G3);
  }

  // G4. 기존 백업 유지 상태에서 신규 저장 — 원문 무단 덮어쓰기 0
  {
    const backupV = rawAchievementsFile([validUnlock('gear.rotorPerfect', 15000)]);
    const rawX = rawAchievementsFile([validUnlock('gear.rotorPerfect', 10050), { id: 'future.alpha', bossId: 'future', tag: 'ALPHA-INFO' }]);
    const storage = new MockStorage({ [ACH_KEY]: rawX, [ACH_BACKUP]: backupV });
    const locks = new MockLocks();
    installGlobals(storage, locks);
    const tab = await newTab('postfix');
    tab.loadAchievements();
    await waitFor(() => (tab.loadAchievements().notice ?? '').includes('이전 백업이 보존되어'), 2000);
    const g = tab.grantAchievement(grantInput('void.eventHorizon', 8000));
    await sleep(120);
    const held = tab.loadAchievements();
    post.G4 = {
      keyUntouched: storage.raw(ACH_KEY) === rawX,
      backupKept: storage.raw(ACH_BACKUP) === backupV,
      backupWrites: storage.writeCount(ACH_BACKUP),
      grantSaveState: g.saveState,
      heldStorage: held.storage,
      heldPendingSave: held.pendingSave,
      heldLabel: tab.achievementSaveStateLabel(held),
      heldLimitHint: tab.achievementSaveLimitHint(held),
      unlockedWrites: storage.totalUnlocked(),
    };
    record('post-ach-G4', '기존 백업 유지 상태 신규 저장: 원문 무단 덮어쓰기 0·원본 유지', post.G4.keyUntouched && post.G4.backupKept && post.G4.backupWrites === 0, post.G4);
    record('post-ach-G4', '보류 상태 정확(memory·pending·라벨·한계 안내)·무락 쓰기 0', post.G4.heldStorage === 'memory' && post.G4.heldPendingSave === true && post.G4.heldLabel === '업적을 이 탭에만 보관 중' && (post.G4.heldLimitHint ?? '').includes('닫으면') && post.G4.unlockedWrites === 0, post.G4);
    tab.resetAchievementCache();
  }

  // G5. 백업 작업 중 락 거부·타임아웃 — 무락 우회 0
  {
    const rawX = rawAchievementsFile([validUnlock('gear.rotorPerfect'), { id: 'future.alpha', bossId: 'future', tag: 'ALPHA-INFO' }]);
    // (a) 거부
    const stReject = new MockStorage({ [ACH_KEY]: rawX });
    const lkReject = new MockLocks({ mode: 'reject' });
    installGlobals(stReject, lkReject);
    const tabR = await newTab('postfix');
    tabR.loadAchievements();
    await sleep(30);
    const viewR = tabR.loadAchievements();
    const rejectReqs = lkReject.requests.length;
    for (let i = 0; i < 10; i += 1) tabR.loadAchievements(); // 반복 조회에도 추가 요청 0
    post.G5Reject = {
      backup: stReject.raw(ACH_BACKUP),
      unlocked: stReject.totalUnlocked(),
      notice: viewR.notice,
      claimsSuccess: /원본은 백업에 보관/.test(viewR.notice ?? ''),
      lockRequests: rejectReqs,
      lockRequestsAfterRepeats: lkReject.requests.length,
    };
    record('post-ach-G5', '락 거부: 무락 쓰기 0·성공 안내 금지·반복 조회 추가 요청 0', post.G5Reject.backup === null && post.G5Reject.unlocked === 0 && post.G5Reject.claimsSuccess === false && (post.G5Reject.notice ?? '').includes('실패') && post.G5Reject.lockRequestsAfterRepeats === rejectReqs, post.G5Reject);
    tabR.resetAchievementCache();

    // (b) 타임아웃(1000ms 대기 상한, AbortSignal)
    const stTimeout = new MockStorage({ [ACH_KEY]: rawX });
    const lkTimeout = new MockLocks({ mode: 'timeout' });
    installGlobals(stTimeout, lkTimeout);
    const tabT = await newTab('postfix');
    const t0 = Date.now();
    tabT.loadAchievements();
    const settled = await waitFor(() => (tabT.loadAchievements().notice ?? '').includes('실패'), 1800);
    const elapsedMs = Date.now() - t0;
    post.G5Timeout = {
      settled,
      elapsedMs,
      backup: stTimeout.raw(ACH_BACKUP),
      unlocked: stTimeout.totalUnlocked(),
      notice: tabT.loadAchievements().notice,
      lockRequests: lkTimeout.requests.length,
      hasSignal: lkTimeout.requests.every((r) => r.hasSignal === true),
    };
    record('post-ach-G5', '락 타임아웃: 1000ms 상한 내 종료·무락 쓰기 0·성공 안내 금지·AbortSignal 사용', post.G5Timeout.settled && post.G5Timeout.elapsedMs >= 900 && post.G5Timeout.elapsedMs < 1800 && post.G5Timeout.backup === null && post.G5Timeout.unlocked === 0 && post.G5Timeout.hasSignal, post.G5Timeout);
    tabT.resetAchievementCache();
  }

  // G6. 반복 조회·구독 알림 — 백업 요청 폭주 0 (타이머 잔존 0 포함)
  {
    let timersCreated = 0;
    const realSet = globalThis.setTimeout;
    const realClear = globalThis.clearTimeout;
    const activeIds = new Set();
    globalThis.setTimeout = function patchedSet(fn, ms, ...rest) {
      timersCreated += 1;
      let id;
      id = realSet.call(globalThis, (...a) => { activeIds.delete(id); return fn(...a); }, ms, ...rest);
      activeIds.add(id);
      return id;
    };
    globalThis.clearTimeout = function patchedClear(id) {
      activeIds.delete(id);
      return realClear.call(globalThis, id);
    };
    try {
      const rawX = rawAchievementsFile([validUnlock('gear.rotorPerfect'), { id: 'future.alpha', bossId: 'future', tag: 'ALPHA-INFO' }]);
      const storage = new MockStorage({ [ACH_KEY]: rawX });
      const locks = new MockLocks();
      installGlobals(storage, locks);
      const tab = await newTab('postfix');
      let listenerCalls = 0;
      const unsubscribe = tab.subscribeAchievements(() => { listenerCalls += 1; });
      for (let i = 0; i < 50; i += 1) tab.loadAchievements();
      const afterBurst = { lockRequests: locks.requests.length, writesAtBurst: storage.writeCount(ACH_BACKUP) };
      await waitFor(() => storage.raw(ACH_BACKUP) === rawX, 1500);
      await sleep(60);
      const afterDone = { lockRequests: locks.requests.length, writes: storage.writeCount(ACH_BACKUP), listenerCalls, notice: tab.loadAchievements().notice };
      for (let i = 0; i < 50; i += 1) tab.loadAchievements();
      await sleep(30);
      const afterRepeat = { lockRequests: locks.requests.length, writes: storage.writeCount(ACH_BACKUP), listenerCalls, timersActive: activeIds.size, timersCreated };
      unsubscribe();
      post.G6 = { afterBurst, afterDone, afterRepeat, subscriberAfterUnsub: tab.getAchievementSubscriberCount() };
      record('post-ach-G6', '반복 조회 50회: 락 요청 1회(폭주 0)·완료 후 백업 쓰기 1회', afterBurst.lockRequests === 1 && afterDone.writes === 1 && afterBurst.writesAtBurst <= 1, { afterBurst, afterDone });
      record('post-ach-G6', '완료 후 추가 조회 50회: 추가 락 요청 0·추가 쓰기 0', afterRepeat.lockRequests === 1 && afterRepeat.writes === 1, afterRepeat);
      record('post-ach-G6', '구독 알림 완료 시 1회 수준·잔존 타이머 0', afterDone.listenerCalls >= 1 && afterDone.listenerCalls <= 3 && afterRepeat.timersActive === 0, post.G6);
      record('post-ach-G6', '구독 해제 후 구독자 0', post.G6.subscriberAfterUnsub === 0, post.G6.subscriberAfterUnsub);
    } finally {
      globalThis.setTimeout = realSet;
      globalThis.clearTimeout = realClear;
    }
  }

  // G7. 실패 후 복구 — 보류 데이터 정상 병합
  {
    const rawX = rawAchievementsFile([validUnlock('gear.rotorPerfect'), { id: 'future.alpha', bossId: 'future', tag: 'ALPHA-INFO' }]);
    const storage = new MockStorage({ [ACH_KEY]: rawX }, { failSetKeys: [ACH_BACKUP] });
    const locks = new MockLocks();
    installGlobals(storage, locks);
    const tab = await newTab('postfix');
    tab.loadAchievements();
    await waitFor(() => (tab.loadAchievements().notice ?? '').includes('실패'), 2000);
    const g = tab.grantAchievement(grantInput('void.eventHorizon', 7600));
    await sleep(120);
    const held = tab.loadAchievements();
    const attemptsDuringHold = storage.attemptCount(ACH_BACKUP);
    // 복구: 백업 쓰기 가능해지면 제한된 backoff 재시도로 백업 + 보류 업적 병합 커밋
    storage.failSetKeys.delete(ACH_BACKUP);
    const recovered = await waitFor(() => {
      const raw = storage.raw(ACH_KEY);
      try {
        const saved = JSON.parse(raw);
        return storage.raw(ACH_BACKUP) === rawX && Array.isArray(saved.unlocks) && saved.unlocks.some((u) => u.id === 'void.eventHorizon');
      } catch { return false; }
    }, 4000);
    await sleep(40);
    const finalView = tab.loadAchievements();
    post.G7 = {
      grantSaveState: g.saveState,
      heldStorage: held.storage,
      heldPending: held.pendingSave,
      originalIntact: storage.raw(ACH_KEY) === rawX || storage.raw(ACH_BACKUP) === rawX,
      attemptsDuringHold,
      totalBackupAttempts: storage.attemptCount(ACH_BACKUP),
      recovered,
      backupEqualsOriginal: storage.raw(ACH_BACKUP) === rawX,
      finalPending: finalView.pendingSave,
      finalStorage: finalView.storage,
      unlockedWrites: storage.totalUnlocked(),
      nested: locks.nested,
    };
    record('post-ach-G7', '실패 후 복구: 보류 유지→복구 후 백업 저장·보류 업적 병합', post.G7.recovered && post.G7.backupEqualsOriginal && post.G7.finalPending === false && post.G7.finalStorage === 'local', post.G7);
    record('post-ach-G7', '유한 재시도·무락 쓰기 0·중첩 0', post.G7.totalBackupAttempts - post.G7.attemptsDuringHold <= 12 && post.G7.unlockedWrites === 0 && post.G7.nested === 0, post.G7);
    tab.resetAchievementCache();
  }
  out.postfix.achievements = post;
}

async function postfixRecords() {
  const post = (out.postfix.records = {});

  // R1. 배리어성 락 게이트 경쟁 — 최신 raw Z 보존
  {
    const rawX = rawRecordsFile([validRecord('chrono', 10000), { bossId: 'futureboss', mode: 'normal', difficulty: 'easy', survivalMs: 1111, tag: 'REC-ALPHA' }]);
    const rawZ = rawRecordsFile([validRecord('chrono', 12000), { bossId: 'futureboss', mode: 'normal', difficulty: 'easy', survivalMs: 2222, tag: 'REC-BETA' }]);
    const storage = new MockStorage({ [REC_KEY]: rawX });
    const locks = new MockLocks({ mode: 'gate' });
    installGlobals(storage, locks);
    const tabA = await newTab('postfix');
    const tabB = await newTab('postfix');
    const view0 = tabA.loadBestRecords();
    storage.map.set(REC_KEY, rawZ);
    tabB.loadBestRecords();
    locks.releaseNext(); // A → 최신 raw Z 재확인·백업
    await flush();
    locks.releaseNext(); // B → present
    await flush();
    const backup = storage.raw(REC_BACKUP);
    const viewA = tabA.loadBestRecords();
    post.R1 = {
      pendingNotice: view0.notice,
      backupHasBeta: containsUnknownEntry(backup, 'REC-BETA'),
      backupWrites: storage.writeCount(REC_BACKUP),
      finalNoticeA: viewA.notice,
      unlocked: storage.totalUnlocked(),
      lockRequests: locks.requests.length,
    };
    record('post-rec-R1', '오래된 원문 판정 이후 경쟁: 락 안 최신 raw Z 재확인·백업(BETA 보존)·쓰기 1회', post.R1.backupHasBeta && post.R1.backupWrites === 1 && post.R1.unlocked === 0, post.R1);
    record('post-rec-R1', '초기 안내는 확인 중(성공 주장 0)·완료 후 정확한 안내', (view0.notice ?? '').includes('확인 중') && /원본은 백업에 보관/.test(viewA.notice ?? ''), { pending: view0.notice, final: viewA.notice });
  }

  // R2. 락 보유 중 조회 — 무락 백업 교체 0 → 해제 후 1회
  {
    const rawX = rawRecordsFile([validRecord('chrono', 10000), { bossId: 'futureboss', mode: 'normal', difficulty: 'easy', survivalMs: 1111, tag: 'REC-ALPHA' }]);
    const storage = new MockStorage({ [REC_KEY]: rawX });
    const locks = new MockLocks({ mode: 'gate' });
    installGlobals(storage, locks);
    const tab = await newTab('postfix');
    locks.held.add(REC_LOCK);
    const view = tab.loadBestRecords();
    await sleep(30);
    const whileHeld = { backup: storage.raw(REC_BACKUP), unlocked: storage.totalUnlocked(), notice: view.notice };
    locks.held.delete(REC_LOCK);
    locks.releaseNext();
    await waitFor(() => /원본은 백업에 보관/.test(tab.loadBestRecords().notice ?? ''), 1500);
    post.R2 = { whileHeld, after: { backup: storage.raw(REC_BACKUP) === rawX, unlocked: storage.totalUnlocked(), writes: storage.writeCount(REC_BACKUP), notice: tab.loadBestRecords().notice } };
    record('post-rec-R2', '락 보유 중 조회: 무락 백업 교체 0·해제 후 1회 백업', whileHeld.backup === null && whileHeld.unlocked === 0 && post.R2.after.backup && post.R2.after.unlocked === 0 && post.R2.after.writes === 1, post.R2);
  }

  // R3. 락 거부·타임아웃 — 무락 우회 0
  {
    const rawX = rawRecordsFile([validRecord('chrono', 10000), { bossId: 'futureboss', mode: 'normal', difficulty: 'easy', survivalMs: 1111, tag: 'REC-ALPHA' }]);
    const stReject = new MockStorage({ [REC_KEY]: rawX });
    const lkReject = new MockLocks({ mode: 'reject' });
    installGlobals(stReject, lkReject);
    const tabR = await newTab('postfix');
    tabR.loadBestRecords();
    await sleep(30);
    const viewR = tabR.loadBestRecords();
    post.R3Reject = { backup: stReject.raw(REC_BACKUP), unlocked: stReject.totalUnlocked(), notice: viewR.notice, lockRequests: lkReject.requests.length };
    record('post-rec-R3', '락 거부: 무락 쓰기 0·성공 안내 금지', post.R3Reject.backup === null && post.R3Reject.unlocked === 0 && !/원본은 백업에 보관/.test(viewR.notice ?? '') && (viewR.notice ?? '').includes('실패'), post.R3Reject);

    const stTimeout = new MockStorage({ [REC_KEY]: rawX });
    const lkTimeout = new MockLocks({ mode: 'timeout' });
    installGlobals(stTimeout, lkTimeout);
    const tabT = await newTab('postfix');
    const t0 = Date.now();
    tabT.loadBestRecords();
    const settled = await waitFor(() => (tabT.loadBestRecords().notice ?? '').includes('실패'), 1800);
    post.R3Timeout = { settled, elapsedMs: Date.now() - t0, backup: stTimeout.raw(REC_BACKUP), unlocked: stTimeout.totalUnlocked(), lockRequests: lkTimeout.requests.length, hasSignal: lkTimeout.requests.every((r) => r.hasSignal) };
    record('post-rec-R3', '락 타임아웃: 1000ms 상한·무락 쓰기 0·AbortSignal', post.R3Timeout.settled && post.R3Timeout.elapsedMs >= 900 && post.R3Timeout.elapsedMs < 1800 && post.R3Timeout.unlocked === 0 && post.R3Timeout.hasSignal, post.R3Timeout);
  }

  // R4. 반복 조회 폭주 0
  {
    const rawX = rawRecordsFile([validRecord('chrono', 10000), { bossId: 'futureboss', mode: 'normal', difficulty: 'easy', survivalMs: 1111, tag: 'REC-ALPHA' }]);
    const storage = new MockStorage({ [REC_KEY]: rawX });
    const locks = new MockLocks();
    installGlobals(storage, locks);
    const tab = await newTab('postfix');
    let listenerCalls = 0;
    const unsub = tab.subscribeBestRecords(() => { listenerCalls += 1; });
    for (let i = 0; i < 50; i += 1) tab.loadBestRecords();
    await waitFor(() => storage.raw(REC_BACKUP) === rawX, 1500);
    await sleep(60);
    const done = { lockRequests: locks.requests.length, writes: storage.writeCount(REC_BACKUP), listenerCalls };
    for (let i = 0; i < 50; i += 1) tab.loadBestRecords();
    await sleep(30);
    post.R4 = { done, afterRepeats: { lockRequests: locks.requests.length, writes: storage.writeCount(REC_BACKUP) }, subscribersAfterUnsub: (unsub(), tab.getBestRecordsSubscriberCount()) };
    record('post-rec-R4', '반복 조회 50회: 락 요청 1·쓰기 1·추가 조회 요청 0·알림 1회 수준', post.R4.done.lockRequests === 1 && post.R4.done.writes === 1 && post.R4.afterRepeats.lockRequests === 1 && post.R4.done.listenerCalls >= 1 && post.R4.done.listenerCalls <= 3, post.R4);
  }

  // R5. 상위 스키마 — 원문 변경 0·백업/락 요청 0
  {
    const futureRaw = JSON.stringify({ schemaVersion: 2, updatedAt: '2026-12-28T00:00:00.000Z', records: [validRecord('mirror', 999999), { bossId: 'futureboss', mode: 'normal', difficulty: 'easy', survivalMs: 5 }] });
    const storage = new MockStorage({ [REC_KEY]: futureRaw });
    const locks = new MockLocks();
    installGlobals(storage, locks);
    const tab = await newTab('postfix');
    const ro = tab.loadBestRecords();
    const blocked = tab.submitRun(dropInput);
    await sleep(60);
    post.R5 = {
      readOnly: ro.readOnly,
      notice: ro.notice,
      backup: storage.raw(REC_BACKUP),
      keyUnchanged: storage.raw(REC_KEY) === futureRaw,
      lockRequests: locks.requests.length,
      writes: storage.writeCount(REC_KEY),
      blocked: blocked.isNewBest === false,
      unlocked: storage.totalUnlocked(),
    };
    record('post-rec-R5', '상위 스키마: 원문 변경 0·백업 0·락 요청 0·읽기 전용', post.R5.readOnly === true && post.R5.keyUnchanged && post.R5.backup === null && post.R5.lockRequests === 0 && post.R5.writes === 0 && post.R5.blocked === true, post.R5);
  }

  // R6. 기존 백업 유지 상태 신규 저장 — 원문 무단 덮어쓰기 0
  {
    const backupV = rawRecordsFile([validRecord('chrono', 15000)]);
    const rawX = rawRecordsFile([validRecord('chrono', 10000), { bossId: 'futureboss', mode: 'normal', difficulty: 'easy', survivalMs: 1111, tag: 'REC-ALPHA' }]);
    const storage = new MockStorage({ [REC_KEY]: rawX, [REC_BACKUP]: backupV });
    const locks = new MockLocks();
    installGlobals(storage, locks);
    const tab = await newTab('postfix');
    tab.loadBestRecords();
    await waitFor(() => (tab.loadBestRecords().notice ?? '').includes('이전 백업이 보존되어'), 2000);
    tab.submitRun({ ...dropInput, survivalMs: 40000 });
    await sleep(120);
    const held = tab.loadBestRecords();
    post.R6 = {
      keyUntouched: storage.raw(REC_KEY) === rawX,
      backupKept: storage.raw(REC_BACKUP) === backupV,
      backupWrites: storage.writeCount(REC_BACKUP),
      heldStorage: held.storage,
      heldPending: held.pendingSave,
      unlocked: storage.totalUnlocked(),
    };
    record('post-rec-R6', '기존 백업 유지 중 신규 저장: 원문 덮어쓰기 0·백업 유지·보류 정확', post.R6.keyUntouched && post.R6.backupKept && post.R6.backupWrites === 0 && post.R6.heldStorage === 'memory' && post.R6.heldPending === true && post.R6.unlocked === 0, post.R6);
  }
  out.postfix.records = post;
}

await postfixAchievements();
await postfixRecords();

out.checks = checks;
out.summary = {
  total: passCount + failCount,
  passed: passCount,
  failed: failCount,
  prefixDefectReproduced: out.prefix.achievements?.valueLost === true && out.prefix.records?.valueLost === true,
  allPostfixGatesPassed: failCount === 0,
};
out.generatedAt = new Date().toISOString();
writeFileSync(join(OUT_DIR, 'p0-backup-boundary.json'), JSON.stringify(out, null, 2));
console.log(`\n${failCount === 0 ? '✓' : '✗'} beta641 backup boundary: ${passCount}/${passCount + failCount} checks`);
process.exitCode = failCount === 0 ? 0 : 1;
