/**
 * CMD-20261225-024 P0/P2 — 기록·업적 백업 무결성 전후 대조 하네스(노드).
 *
 * 실행:
 *   npx esbuild scripts/commonFixesCmd024RecordsEntry.ts --bundle --platform=node --format=esm \
 *     --outfile=.tmp-test/recordsBackupTabBase.mjs --log-level=error
 *   node scripts/commonFixesCmd024RecordsBackup.mjs --phase=before \
 *     --out=docs/data/common-fixes-cmd024/p0/records-backup-before.json
 *   node scripts/commonFixesCmd024RecordsBackup.mjs --phase=after \
 *     --out=docs/data/common-fixes-cmd024/p2/records-backup-after.json
 *
 * - 시나리오마다 tab 모듈의 새 복사본을 동적 import한다(모듈 메모리 상태 독립).
 * - localStorage·navigator.locks(배타 락)는 시나리오의 Mock을 globalThis에 설치해 공유한다.
 * - 실제 Supabase 접근 0. 운영 DB 0.
 */
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const BASE = join(ROOT, '.tmp-test', 'recordsBackupTabBase.mjs');
const args = process.argv.slice(2);
const PHASE = (args.find((a) => a.startsWith('--phase=')) ?? '--phase=after').slice('--phase='.length);
const OUT = (args.find((a) => a.startsWith('--out=')) ?? '--out=docs/data/common-fixes-cmd024/p2/records-backup-after.json').slice('--out='.length);

const REC_KEY = 'clocktower.records.best.v1';
const REC_BACKUP = 'clocktower.records.best.v1.backup';
const ACH_KEY = 'clocktower.achievements.v1';
const ACH_BACKUP = 'clocktower.achievements.v1.backup';
const LOCK_NAME = 'clocktower.records.best.v1';

let tabSeq = 0;
const checks = [];
function check(id, pass, actual, expected) {
  checks.push({ id, pass: Boolean(pass), actual, expected });
}

class MockStorage {
  constructor(seed = {}, opts = {}) {
    this.map = new Map(Object.entries(seed));
    this.writesByKey = new Map();
    this.readsByKey = new Map();
    this.failSetKeys = new Set(opts.failSetKeys ?? []);
    this.failGet = false;
    this.failAllSet = Boolean(opts.failAllSet);
    this.setAttemptsByKey = new Map();
  }
  getItem(k) {
    if (this.failGet) throw new Error('storage get denied');
    this.readsByKey.set(k, (this.readsByKey.get(k) ?? 0) + 1);
    return this.map.has(k) ? this.map.get(k) : null;
  }
  setItem(k, v) {
    this.setAttemptsByKey.set(k, (this.setAttemptsByKey.get(k) ?? 0) + 1);
    if (this.failAllSet || this.failSetKeys.has(k)) {
      const e = new Error(`quota:${k}`);
      e.name = 'QuotaExceededError';
      throw e;
    }
    this.map.set(k, String(v));
    this.writesByKey.set(k, (this.writesByKey.get(k) ?? 0) + 1);
  }
  removeItem(k) { this.map.delete(k); }
  clear() { this.map.clear(); }
  key(i) { return [...this.map.keys()][i] ?? null; }
  get length() { return this.map.size; }
  raw(k) { return this.map.has(k) ? this.map.get(k) : null; }
  writes(k) { return this.writesByKey.get(k) ?? 0; }
  attempts(k) { return this.setAttemptsByKey.get(k) ?? 0; }
}

class MockLocks {
  constructor() {
    this.held = new Set();
    this.queues = new Map();
    this.calls = [];
    this.active = 0;
    this.maxActive = 0;
    this.writesWhileHeld = 0;
    this.writesWithoutLock = 0;
  }
  attachStorage(s) {
    const orig = s.setItem.bind(s);
    s.setItem = (k, v) => {
      if (k === REC_KEY) {
        if (this.held.has(LOCK_NAME)) this.writesWhileHeld += 1;
        else this.writesWithoutLock += 1;
      }
      orig(k, v);
    };
  }
  request(name, options, cb) {
    if (typeof options === 'function') { cb = options; options = {}; }
    options = options ?? {};
    this.calls.push({ name, mode: options.mode ?? null, hasSignal: Boolean(options.signal) });
    return new Promise((resolve, reject) => {
      const entry = { cb, resolve, reject, cancelled: false };
      const q = this.queues.get(name) ?? [];
      q.push(entry);
      this.queues.set(name, q);
      const signal = options.signal;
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
  pump(name) {
    const q = this.queues.get(name) ?? [];
    while (q.length && q[0].cancelled) q.shift();
    if (this.held.has(name) || q.length === 0) return;
    const e = q.shift();
    this.held.add(name);
    this.active += 1;
    this.maxActive = Math.max(this.maxActive, this.active);
    setTimeout(() => {
      if (e.cancelled) { this.held.delete(name); this.active -= 1; this.pump(name); return; }
      let out; let error = null;
      try { out = e.cb(); } catch (err) { error = err; }
      this.held.delete(name);
      this.active -= 1;
      if (error) e.reject(error); else e.resolve(out);
      this.pump(name);
    }, 0);
  }
}

function installGlobals(storage, locks) {
  if (storage === null) delete globalThis.localStorage;
  else Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true, writable: true });
  if (locks === null) delete globalThis.navigator;
  else Object.defineProperty(globalThis, 'navigator', { value: { locks }, configurable: true, writable: true });
}

async function newTab(label) {
  tabSeq += 1;
  const file = join(ROOT, '.tmp-test', `recordsBackupTab-${tabSeq}-${label}.mjs`);
  copyFileSync(BASE, file);
  return import(pathToFileURL(file).href);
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

function validRecord(bossId, survivalMs, extra = {}) {
  return {
    key: `${bossId}:normal:normal:survival`,
    bossId, mode: 'normal', difficulty: 'normal', metric: 'survival',
    survivalMs, survivalSeconds: Math.floor(survivalMs / 1000), cycle: 1, stage: 1, reachVersion: 1,
    hpLeft: 3, outcome: 'victory', achievedAt: '2026-12-27T00:00:00.000Z', updatedAt: '2026-12-27T00:00:00.000Z',
    schemaVersion: 1, synced: false, syncId: `sync-${bossId}-${survivalMs}`, syncedAt: null, ...extra,
  };
}
function rawRecordsFile(records) {
  return JSON.stringify({ schemaVersion: 1, updatedAt: '2026-12-27T00:00:00.000Z', records });
}
function validUnlock(id, value = 10050) {
  return {
    id, bossId: id.startsWith('gear') ? 'gearknight' : id.startsWith('void') ? 'void' : 'chrono',
    difficulty: 'impossible', unlockedAt: '2026-12-27T00:00:00.000Z', firstUnlockedAt: '2026-12-27T00:00:00.000Z',
    metric: { key: 'rotorInsideMs', value, threshold: 10000 },
    run: { survivalMs: 120000, cycle: 1, stage: 4, outcome: 'victory' }, schemaVersion: 1,
  };
}
function rawAchievementsFile(unlocks) {
  return JSON.stringify({ schemaVersion: 1, updatedAt: '2026-12-27T00:00:00.000Z', unlocks });
}
const unknownRecord = { bossId: 'futureboss', mode: 'normal', difficulty: 'easy', survivalMs: 2222 };
/** 안내문이 원본 백업 보관을 "성공"으로 주장하는지(부정형 "보관하지 못했습니다"는 제외). */
const claimsBackupSuccess = (notice) => /원본은 백업에 보관(?!하지)/.test(notice ?? '');
const claimsBackupSuccessCorrupt = (notice) => /원본은 백업에 보관(?!하지)/.test(notice ?? '');
const unknownUnlock = { id: 'future.achievement', bossId: 'futureboss', difficulty: 'easy', unlockedAt: '2026-12-27T00:00:00.000Z' };

const scenarios = {};

// ── A. 미지 기록 1건 + 정상 기록 ─────────────────────────────────────────────
{
  const raw = rawRecordsFile([validRecord('chrono', 10000), unknownRecord]);
  const storage = new MockStorage({ [REC_KEY]: raw });
  const locks = new MockLocks(); locks.attachStorage(storage);
  installGlobals(storage, locks);
  const tab = await newTab('unknown-record');
  const f = tab.loadBestRecords();
  const notice1 = f.notice;
  const backup1 = storage.raw(REC_BACKUP);
  const backupWrites1 = storage.writes(REC_BACKUP);
  const recs1 = f.records.map((r) => r.key);
  const sub = tab.submitRun({ bossId: 'mirror', mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 30000, hpLeft: 4, cycle: 1, stage: 2 });
  const committed = await waitFor(() => {
    const saved = JSON.parse(storage.raw(REC_KEY) ?? '{}');
    return Array.isArray(saved.records) && saved.records.length === 2;
  }, 2000);
  const savedAfter = JSON.parse(storage.raw(REC_KEY) ?? '{}');
  const backupAfter = storage.raw(REC_BACKUP);
  scenarios.unknownRecord1 = {
    notice: notice1,
    backupEqualsRaw: backup1 === raw,
    backupWrites: backupWrites1,
    validRecords: recs1,
    submitIsNewBest: sub.isNewBest,
    committed,
    savedKeysAfter: (savedAfter.records ?? []).map((r) => `${r.bossId}:${r.survivalMs}`),
    backupStillRaw: backupAfter === raw,
    backupWritesTotal: storage.writes(REC_BACKUP),
    lockWritesWhileHeld: locks.writesWhileHeld,
    lockWritesWithoutLock: locks.writesWithoutLock,
    maxActive: locks.maxActive,
  };
  check('A1 미지 기록 1건: 안내에 백업 보관 표기', (notice1 ?? '').includes('알 수 없는 기록 1건') && (notice1 ?? '').includes('백업에 보관'), notice1);
  check('A2 미지 기록 1건: 원본 raw 그대로 백업', backup1 === raw);
  check('A3 미지 기록 1건: 정상 기록 유지(1건)', recs1.length === 1 && recs1[0] === 'chrono:normal:normal:survival', recs1);
  check('A4 이후 정상 저장: 기록 2건 저장', committed && savedAfter.records.length === 2, savedAfter.records?.length);
  check('A5 이후 정상 저장: 미지 항목 원문 백업 유지(복구 가능)', backupAfter === raw);
  check('A6 락 계약: 무락 쓰기 0·동시 보유 최대 1', locks.writesWithoutLock === 0 && locks.maxActive === 1, { wl: locks.writesWithoutLock, max: locks.maxActive });
}

// ── B. 미지 업적 1건 + 정상 업적 ─────────────────────────────────────────────
{
  const raw = rawAchievementsFile([validUnlock('gear.rotorPerfect', 10020), unknownUnlock]);
  const storage = new MockStorage({ [ACH_KEY]: raw });
  installGlobals(storage, new MockLocks());
  const tab = await newTab('unknown-achievement');
  const f = tab.loadAchievements();
  const notice1 = f.notice;
  const backup1 = storage.raw(ACH_BACKUP);
  const backupWrites1 = storage.writes(ACH_BACKUP);
  const ids1 = f.unlocks.map((u) => u.id);
  const g = tab.grantAchievement({
    id: 'void.eventHorizon', bossId: 'void', difficulty: 'hard',
    metric: { key: 'voidBandHoldMs', value: 7600, threshold: 7500 },
    run: { survivalMs: 90000, cycle: 1, stage: 4, outcome: 'victory' },
  });
  const savedAfter = JSON.parse(storage.raw(ACH_KEY) ?? '{}');
  scenarios.unknownAchievement1 = {
    notice: notice1,
    backupEqualsRaw: backup1 === raw,
    backupWrites: backupWrites1,
    validUnlocks: ids1,
    granted: g.granted,
    savedIdsAfter: (savedAfter.unlocks ?? []).map((u) => u.id),
    backupStillRaw: storage.raw(ACH_BACKUP) === raw,
  };
  check('B1 미지 업적 1건: 안내에 백업 보관 표기', (notice1 ?? '').includes('알 수 없는 업적 1건') && (notice1 ?? '').includes('백업에 보관'), notice1);
  check('B2 미지 업적 1건: 원본 raw 그대로 백업', backup1 === raw);
  check('B3 미지 업적 1건: 정상 업적 유지(1건)', ids1.length === 1 && ids1[0] === 'gear.rotorPerfect', ids1);
  check('B4 이후 업적 지급: 정상 업적 2건 저장', g.granted && savedAfter.unlocks?.length === 2, savedAfter.unlocks?.length);
  check('B5 이후 업적 지급: 미지 항목 원문 백업 유지', storage.raw(ACH_BACKUP) === raw);
}

// ── C. 여러 미지 항목: 제외 개수 안내 정확 ──────────────────────────────────
{
  const rawRec = rawRecordsFile([
    validRecord('chrono', 10000),
    unknownRecord,
    { bossId: 'chrono', mode: 'weirdmode', difficulty: 'easy', survivalMs: 5 },
    { bossId: 'void', mode: 'normal', difficulty: 'normal', survivalMs: -5 },
  ]);
  const stR = new MockStorage({ [REC_KEY]: rawRec });
  installGlobals(stR, new MockLocks());
  const tabR = await newTab('multi-unknown-record');
  const fR = tabR.loadBestRecords();
  scenarios.multipleUnknownRecords = {
    notice: fR.notice,
    validRecords: fR.records.length,
    backupEqualsRaw: stR.raw(REC_BACKUP) === rawRec,
  };
  check('C1 여러 미지 기록(3건): 개수 안내 정확', (fR.notice ?? '').includes('알 수 없는 기록 3건'), fR.notice);
  check('C2 여러 미지 기록: 정상 1건 유지·원본 백업', fR.records.length === 1 && stR.raw(REC_BACKUP) === rawRec);

  const rawAch = rawAchievementsFile([validUnlock('gear.rotorPerfect'), unknownUnlock, { id: 'another.future' }]);
  const stA = new MockStorage({ [ACH_KEY]: rawAch });
  installGlobals(stA, new MockLocks());
  const tabA = await newTab('multi-unknown-achievement');
  const fA = tabA.loadAchievements();
  scenarios.multipleUnknownAchievements = {
    notice: fA.notice,
    validUnlocks: fA.unlocks.length,
    backupEqualsRaw: stA.raw(ACH_BACKUP) === rawAch,
  };
  check('C3 여러 미지 업적(2건): 개수 안내 정확', (fA.notice ?? '').includes('알 수 없는 업적 2건'), fA.notice);
  check('C4 여러 미지 업적: 정상 1건 유지·원본 백업', fA.unlocks.length === 1 && stA.raw(ACH_BACKUP) === rawAch);
}

// ── D. 동일 데이터 반복 로드: 불필요한 반복 백업 없음 ─────────────────────────
{
  const raw = rawRecordsFile([validRecord('chrono', 10000), unknownRecord]);
  const storage = new MockStorage({ [REC_KEY]: raw });
  installGlobals(storage, new MockLocks());
  const tab = await newTab('repeat-load-record');
  const notices = [];
  for (let i = 0; i < 6; i += 1) notices.push(tab.loadBestRecords().notice);
  scenarios.repeatLoadRecords = {
    loads: 6,
    backupWrites: storage.writes(REC_BACKUP),
    backupAttempts: storage.attempts(REC_BACKUP),
    backupEqualsRaw: storage.raw(REC_BACKUP) === raw,
    noticeEveryLoadAccurate: notices.every((n) => (n ?? '').includes('백업에 보관')),
  };
  check('D1 미지 기록 반복 6회 로드: 백업 쓰기 1회(반복 없음)', storage.writes(REC_BACKUP) === 1, storage.writes(REC_BACKUP));
  check('D2 반복 로드 모두 정확한 안내', notices.every((n) => (n ?? '').includes('알 수 없는 기록 1건') && (n ?? '').includes('백업에 보관')));

  const rawA = rawAchievementsFile([validUnlock('gear.rotorPerfect'), unknownUnlock]);
  const stA = new MockStorage({ [ACH_KEY]: rawA });
  installGlobals(stA, new MockLocks());
  const tabA = await newTab('repeat-load-achievement');
  for (let i = 0; i < 6; i += 1) tabA.loadAchievements();
  scenarios.repeatLoadAchievements = {
    loads: 6,
    backupWrites: stA.writes(ACH_BACKUP),
    backupAttempts: stA.attempts(ACH_BACKUP),
    backupEqualsRaw: stA.raw(ACH_BACKUP) === rawA,
  };
  check('D3 미지 업적 반복 6회 로드: 백업 쓰기 1회(반복 없음)', stA.writes(ACH_BACKUP) === 1, stA.writes(ACH_BACKUP));
}

// ── E. 기존 백업 존재(가치 있는 이전 백업): 무조건 덮어쓰지 않음 ──────────────
{
  const olderBackup = rawRecordsFile([{ bossId: 'olderfuture', mode: 'normal', difficulty: 'easy', survivalMs: 7777 }]);
  const raw = rawRecordsFile([validRecord('chrono', 10000), unknownRecord]);
  const storage = new MockStorage({ [REC_KEY]: raw, [REC_BACKUP]: olderBackup });
  const locks = new MockLocks(); locks.attachStorage(storage);
  installGlobals(storage, locks);
  const tab = await newTab('existing-backup-record');
  const f = tab.loadBestRecords();
  const notice1 = f.notice;
  const backupAfterLoad = storage.raw(REC_BACKUP);
  const backupWritesAfterLoad = storage.writes(REC_BACKUP);
  const sub = tab.submitRun({ bossId: 'mirror', mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 40000, hpLeft: 4, cycle: 1, stage: 2 });
  await sleep(150);
  const primaryAfterSubmit = storage.raw(REC_KEY);
  const memoryView = tab.loadBestRecords();
  scenarios.existingValuableBackupRecord = {
    notice: notice1,
    previousBackupPreserved: backupAfterLoad === olderBackup,
    backupWritesAfterLoad,
    submitIsNewBest: sub.isNewBest,
    primaryUnchangedAfterSubmit: primaryAfterSubmit === raw,
    viewPending: memoryView.pendingSave,
    viewPendingReason: memoryView.pendingReason,
    viewStorage: memoryView.storage,
    noticeAfterSubmit: memoryView.notice,
  };
  check('E1 기존 가치 있는 백업: 이전 백업 보존(덮어쓰기 0)', backupAfterLoad === olderBackup, backupAfterLoad);
  check('E2 기존 가치 있는 백업: 백업 쓰기 0', backupWritesAfterLoad === 0, backupWritesAfterLoad);
  check('E3 새 원본 미보관: 안내가 백업 보관 성공을 주장하지 않음', !claimsBackupSuccess(notice1) && (notice1 ?? '').includes('보관하지 못했습니다'), notice1);
  check('E4 백업 미확보 상태: 원본(미지 항목 포함) 조용히 덮어쓰지 않음', primaryAfterSubmit === raw, primaryAfterSubmit?.slice(0, 80));
}

// ── E2. 기존 백업이 현재 원본에 포함(가치 없음): 교체 허용 ───────────────────
{
  const olderSubset = rawRecordsFile([validRecord('chrono', 10000)]);
  const raw = rawRecordsFile([validRecord('chrono', 10000), unknownRecord]);
  const storage = new MockStorage({ [REC_KEY]: raw, [REC_BACKUP]: olderSubset });
  installGlobals(storage, new MockLocks());
  const tab = await newTab('existing-backup-superseded-record');
  const f = tab.loadBestRecords();
  scenarios.existingSupersededBackupRecord = {
    notice: f.notice,
    backupReplacedWithCurrent: storage.raw(REC_BACKUP) === raw,
    backupWrites: storage.writes(REC_BACKUP),
  };
  check('E5 기존 백업이 현재 원본에 포함(가치 없음): 현재 원본으로 교체 가능', storage.raw(REC_BACKUP) === raw && storage.writes(REC_BACKUP) === 1, { writes: storage.writes(REC_BACKUP) });

  const olderAchSubset = rawAchievementsFile([validUnlock('gear.rotorPerfect')]);
  const rawAch = rawAchievementsFile([validUnlock('gear.rotorPerfect'), unknownUnlock]);
  const stA = new MockStorage({ [ACH_KEY]: rawAch, [ACH_BACKUP]: olderAchSubset });
  installGlobals(stA, new MockLocks());
  const tabA = await newTab('existing-backup-superseded-achievement');
  tabA.loadAchievements();
  scenarios.existingSupersededBackupAchievement = {
    backupReplacedWithCurrent: stA.raw(ACH_BACKUP) === rawAch,
    backupWrites: stA.writes(ACH_BACKUP),
  };
  check('E6 기존 업적 백업이 현재 원본에 포함(가치 없음): 현재 원본으로 교체', stA.raw(ACH_BACKUP) === rawAch && stA.writes(ACH_BACKUP) === 1, stA.writes(ACH_BACKUP));
}

// ── F. 손상 JSON: 기존 복구 계약 유지 + 업적 백업 실패 안내 정확 ─────────────
{
  const storage = new MockStorage({ [REC_KEY]: '{broken json!!' });
  installGlobals(storage, new MockLocks());
  const tab = await newTab('corrupt-record');
  const f = tab.loadBestRecords();
  scenarios.corruptRecords = { notice: f.notice, backupEqualsRaw: storage.raw(REC_BACKUP) === '{broken json!!', records: f.records.length };
  check('F1 손상 기록: 원문 백업·안내 유지', storage.raw(REC_BACKUP) === '{broken json!!' && (f.notice ?? '').includes('기록을 읽지 못했습니다') && (f.notice ?? '').includes('원본은 백업에 보관'), f.notice);

  const stA = new MockStorage({ [ACH_KEY]: '{broken json' });
  installGlobals(stA, new MockLocks());
  const tabA = await newTab('corrupt-achievement');
  const fA = tabA.loadAchievements();
  scenarios.corruptAchievements = { notice: fA.notice, backupEqualsRaw: stA.raw(ACH_BACKUP) === '{broken json', unlocks: fA.unlocks.length };
  check('F2 손상 업적: 원문 백업·안내', stA.raw(ACH_BACKUP) === '{broken json' && (fA.notice ?? '').includes('업적을 읽지 못했습니다') && (fA.notice ?? '').includes('원본은 백업에 보관'), fA.notice);

  // 손상 업적 + 백업 저장 실패: 성공 안내 금지 (GPT 추가 발견)
  const stAFail = new MockStorage({ [ACH_KEY]: '{broken json' }, { failSetKeys: [ACH_BACKUP] });
  installGlobals(stAFail, new MockLocks());
  const tabAFail = await newTab('corrupt-achievement-backup-fail');
  const fAFail = tabAFail.loadAchievements();
  scenarios.corruptAchievementsBackupFail = { notice: fAFail.notice, backup: stAFail.raw(ACH_BACKUP) };
  check('F3 손상 업적+백업 실패: 성공 안내 금지·실패 안내', !claimsBackupSuccessCorrupt(fAFail.notice) && (fAFail.notice ?? '').includes('실패'), fAFail.notice);

  // 손상 기록 + 백업 저장 실패(기존 계약 유지 확인)
  const stRFail = new MockStorage({ [REC_KEY]: '{broken json!!' }, { failSetKeys: [REC_BACKUP] });
  installGlobals(stRFail, new MockLocks());
  const tabRFail = await newTab('corrupt-record-backup-fail');
  const fRFail = tabRFail.loadBestRecords();
  scenarios.corruptRecordsBackupFail = { notice: fRFail.notice, backup: stRFail.raw(REC_BACKUP) };
  check('F4 손상 기록+백업 실패: 성공 안내 금지·실패 안내', !claimsBackupSuccessCorrupt(fRFail.notice) && (fRFail.notice ?? '').includes('실패'), fRFail.notice);
}

// ── G. 백업 저장 실패(미지 항목 포함 정상 JSON): 성공 안내 금지·원본 유실 방지 ─
{
  const raw = rawRecordsFile([validRecord('chrono', 10000), unknownRecord]);
  const storage = new MockStorage({ [REC_KEY]: raw }, { failSetKeys: [REC_BACKUP] });
  const locks = new MockLocks(); locks.attachStorage(storage);
  installGlobals(storage, locks);
  const tab = await newTab('unknown-record-backup-fail');
  const f = tab.loadBestRecords();
  const notice1 = f.notice;
  const sub = tab.submitRun({ bossId: 'mirror', mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 50000, hpLeft: 4, cycle: 1, stage: 2 });
  await sleep(500);
  const primaryAfterFailed = storage.raw(REC_KEY);
  const viewAfterFailed = tab.loadBestRecords();
  // 백업 쓰기 복구 → 남은 재시도로 백업·저장 완료되어야 한다.
  storage.failSetKeys.delete(REC_BACKUP);
  const recovered = await waitFor(() => {
    const saved = JSON.parse(storage.raw(REC_KEY) ?? '{}');
    return storage.raw(REC_BACKUP) === raw && Array.isArray(saved.records) && saved.records.some((r) => r.bossId === 'mirror' && r.survivalMs === 50000);
  }, 4000);
  const finalRaw = JSON.parse(storage.raw(REC_KEY) ?? '{}');
  scenarios.recordBackupFail = {
    notice: notice1,
    backupPresentWhileFailing: storage.raw(REC_BACKUP) === raw,
    submitIsNewBest: sub.isNewBest,
    primaryUnchangedWhileFailing: primaryAfterFailed === raw,
    viewAfterFailed: { storage: viewAfterFailed.storage, pendingSave: viewAfterFailed.pendingSave, pendingReason: viewAfterFailed.pendingReason, notice: viewAfterFailed.notice },
    recoveredAfterBackupRestored: recovered,
    finalKeys: (finalRaw.records ?? []).map((r) => `${r.bossId}:${r.survivalMs}`).sort(),
    backupEqualsRaw: storage.raw(REC_BACKUP) === raw,
    backupAttempts: storage.attempts(REC_BACKUP),
    lockWritesWithoutLock: locks.writesWithoutLock,
  };
  check('G1 미지 기록+백업 실패: 안내가 성공을 주장하지 않고 실패 표기', !claimsBackupSuccess(notice1) && (notice1 ?? '').includes('실패'), notice1);
  check('G2 미지 기록+백업 실패: 원본(미지 항목 포함) 조용히 덮어쓰지 않음', primaryAfterFailed === raw, primaryAfterFailed?.slice(0, 80));
  check('G3 백업 복구 후: 백업 저장 + 새 기록 정상 커밋', recovered && finalRaw.records?.length === 2, { recovered, keys: finalRaw.records?.map((r) => r.bossId) });
  check('G4 백업 복구 후: 미지 항목 원문 복구 가능', storage.raw(REC_BACKUP) === raw);
  check('G5 락 계약: 무락 쓰기 0', locks.writesWithoutLock === 0, locks.writesWithoutLock);

  // 미지 업적 + 백업 실패
  const rawA = rawAchievementsFile([validUnlock('gear.rotorPerfect'), unknownUnlock]);
  const stA = new MockStorage({ [ACH_KEY]: rawA }, { failSetKeys: [ACH_BACKUP] });
  installGlobals(stA, new MockLocks());
  const tabA = await newTab('unknown-achievement-backup-fail');
  const fA = tabA.loadAchievements();
  const noticeA = fA.notice;
  const gA = tabA.grantAchievement({
    id: 'void.eventHorizon', bossId: 'void', difficulty: 'hard',
    metric: { key: 'voidBandHoldMs', value: 7600, threshold: 7500 },
    run: { survivalMs: 90000, cycle: 1, stage: 4, outcome: 'victory' },
  });
  const primaryAAfter = stA.raw(ACH_KEY);
  scenarios.achievementBackupFail = {
    notice: noticeA,
    backupPresentWhileFailing: stA.raw(ACH_BACKUP) === rawA,
    grantResult: gA,
    primaryUnchangedWhileFailing: primaryAAfter === rawA,
    backupAttempts: stA.attempts(ACH_BACKUP),
  };
  check('G6 미지 업적+백업 실패: 안내가 성공을 주장하지 않고 실패 표기', !claimsBackupSuccess(noticeA) && (noticeA ?? '').includes('실패'), noticeA);
  check('G7 미지 업적+백업 실패: 원본(미지 항목 포함) 조용히 덮어쓰지 않음', primaryAAfter === rawA, primaryAAfter?.slice(0, 80));
}

// ── H. 상위 schemaVersion 읽기 전용 계약 유지 ───────────────────────────────
{
  const futureRaw = JSON.stringify({
    schemaVersion: 2, updatedAt: '2026-12-27T00:00:00.000Z',
    records: [validRecord('mirror', 999999, { key: 'mirror:endless:impossible:survival', mode: 'endless', difficulty: 'impossible' }), unknownRecord],
  });
  const storage = new MockStorage({ [REC_KEY]: futureRaw });
  installGlobals(storage, new MockLocks());
  const tab = await newTab('future-schema');
  const ro = tab.loadBestRecords();
  const blocked = tab.submitRun({ bossId: 'mirror', mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 1_000_000, hpLeft: 5, cycle: 9, stage: 4 });
  scenarios.futureSchemaReadOnly = {
    readOnly: ro.readOnly,
    notice: ro.notice,
    backupPresent: storage.raw(REC_BACKUP) !== null,
    backupWrites: storage.writes(REC_BACKUP),
    primaryUnchanged: storage.raw(REC_KEY) === futureRaw,
    blockedIsNewBest: blocked.isNewBest,
  };
  check('H1 상위 schemaVersion: 읽기 전용·안내 유지', ro.readOnly === true && (ro.notice ?? '').includes('읽기만'), ro.notice);
  check('H2 상위 schemaVersion: 백업 쓰기 0·원문 불변·기록 거부', storage.raw(REC_BACKUP) === null && storage.raw(REC_KEY) === futureRaw && blocked.isNewBest === false);
}

// ── I. 저장 불가 환경: 예외 0·무한 재시도 0 ─────────────────────────────────
{
  const raw = rawRecordsFile([validRecord('chrono', 10000), unknownRecord]);
  const storage = new MockStorage({ [REC_KEY]: raw }, { failAllSet: true });
  const locks = new MockLocks(); locks.attachStorage(storage);
  installGlobals(storage, locks);
  let thrown = 0;
  let tab;
  try {
    tab = await newTab('storage-fail');
    tab.loadBestRecords();
    tab.submitRun({ bossId: 'mirror', mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 60000, hpLeft: 2, cycle: 1, stage: 2 });
    await sleep(3800);
  } catch {
    thrown += 1;
  }
  const view = tab.loadBestRecords();
  scenarios.storageUnavailable = {
    thrown,
    primaryIntact: storage.raw(REC_KEY) === raw,
    attemptsPrimary: storage.attempts(REC_KEY),
    attemptsBackup: storage.attempts(REC_BACKUP),
    view: { storage: view.storage, pendingSave: view.pendingSave, pendingReason: view.pendingReason },
  };
  check('I1 저장 불가 환경: 예외 0', thrown === 0, thrown);
  check('I2 저장 불가 환경: 유한 재시도(무한 재시도 0)', storage.attempts(REC_KEY) <= 8 && storage.attempts(REC_BACKUP) <= 8, { p: storage.attempts(REC_KEY), b: storage.attempts(REC_BACKUP) });
  check('I3 저장 불가 환경: 원본(미지 항목 포함) 유지', storage.raw(REC_KEY) === raw);

  // localStorage 자체가 없는 환경
  installGlobals(null, null);
  let thrownNoStorage = 0;
  let viewNoStorage = null;
  try {
    const tab2 = await newTab('no-storage');
    viewNoStorage = tab2.loadBestRecords();
    tab2.submitRun({ bossId: 'mirror', mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 1000, hpLeft: 1, cycle: 1, stage: 1 });
    tab2.grantAchievement({ id: 'void.eventHorizon', bossId: 'void', difficulty: 'easy', metric: { key: 'voidBandHoldMs', value: 9000, threshold: 7500 }, run: { survivalMs: 1, cycle: 1, stage: 1, outcome: 'victory' } });
  } catch {
    thrownNoStorage += 1;
  }
  scenarios.noLocalStorage = { thrown: thrownNoStorage, storage: viewNoStorage?.storage ?? null };
  check('I4 localStorage 없음: 예외 0·memory 보관', thrownNoStorage === 0 && viewNoStorage?.storage === 'memory', { thrown: thrownNoStorage, storage: viewNoStorage?.storage });
}

const passed = checks.filter((c) => c.pass).length;
const out = {
  generatedAt: new Date().toISOString(),
  phase: PHASE,
  issue: 'RECORDS_UNKNOWN_ENTRY_BACKUP_FIX_PENDING / CMD-20261225-024 P2',
  summary: { checks: checks.length, passed, failed: checks.length - passed },
  checks,
  scenarios,
};
mkdirSync(dirname(join(ROOT, OUT)), { recursive: true });
writeFileSync(join(ROOT, OUT), JSON.stringify(out, null, 2));
console.log(`[${PHASE}] checks ${passed}/${checks.length}`);
for (const c of checks.filter((x) => !x.pass)) console.log('FAIL', c.id, JSON.stringify(c.actual));
console.log('wrote', OUT);
