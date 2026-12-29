/**
 * CMD-20261225-057 — RC-03 기록·업적 저장 상태 표시 및 오류 안내 정합성 영구 회귀 테스트.
 * 실행: npm run test:storage-status-cmd057
 *
 * 검증 계약
 *  A. 저장 상태 라벨 계약 — bestSaveStateLabel(저장 대기/메모리 보관/읽기 전용/정상) · '저장 완료' 문구 0.
 *  B. F-01 — 결과 화면 라벨은 pendingSave 단독이 아니라 bestSaveStateLabel 로 결정한다.
 *     (레거시 미지원+용량초과: storage='memory'·pendingSave=false 인데도 '이 탭에만 보관 중').
 *  C. F-02 — 업적 손상 원문·저장 상태는 획득 0종에서도 데이터(notice/라벨/한계 안내)로 존재하고,
 *     타이틀은 획득 수와 무관하게 상태 안내를 표시하며 미획득 업적 이름을 노출하지 않는다.
 *  D. F-03 — 정상 빈 기록('아직 무한모드 기록이 없습니다.')과 손상·읽기 실패('기록을 확인할 수 없습니다.')를
 *     한글 notice 문자열이 아니라 readStatus 상태 필드로 구분한다. 읽기 전용은 값 유지 + 안내.
 *  E. F-07 — 서버 기록 오류는 env-less(Vercel)와 일시 실패 문구를 구분하고 내부 오류 문자열을 화면에 내보내지 않는다.
 *  F. readOnly 전달 — outcomeFromSubmit·reconcileBestOutcome 모두 readOnly 를 최신 파일 상태로 반영한다.
 *  G. 저장 무결성 — 저장 스키마·키 변경 0, 신규 제출·업적 지급 0, 구독자 증가 0, Web Locks 미지원 안내 유지.
 */
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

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
/** 실제 저장 키 쓰기를 계수하고 원하면 실패시킨다. rawSet 은 테스트가 시드(다른 탭/시스템 쓰기)를 주입할 때 쓴다. */
class CountingStorage extends MemoryStorage {
  writes: string[] = [];
  failKeys = new Set<string>();
  rawSet(key: string, value: string): void { super.setItem(key, value); }
  override setItem(key: string, value: string): void {
    if (this.failKeys.has(key)) throw new DOMException('QuotaExceededError (test)', 'QuotaExceededError');
    this.writes.push(key);
    super.setItem(key, value);
  }
}
function installStorage(storage: Storage): void {
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true, writable: true });
}
function setLocks(locks: unknown): void {
  Object.defineProperty(globalThis, 'navigator', { value: { locks }, configurable: true, writable: true });
}

const BEST_KEY = 'clocktower.records.best.v1';
const BEST_BACKUP_KEY = 'clocktower.records.best.v1.backup';
const ACH_KEY = 'clocktower.achievements.v1';
const ACH_BACKUP_KEY = 'clocktower.achievements.v1.backup';
const T0 = '2026-12-29T00:00:00.000Z';

function entry(bossId: string, mode: string, difficulty: string, survivalMs: number, over: Record<string, unknown> = {}) {
  return {
    key: `${bossId}:${mode}:${difficulty}:survival`, bossId, mode, difficulty, metric: 'survival',
    survivalMs, survivalSeconds: Math.floor(survivalMs / 1000), cycle: 1, stage: 1, reachVersion: 2, hpLeft: 0,
    outcome: 'defeat', achievedAt: T0, updatedAt: T0, schemaVersion: 1, synced: false, syncId: `seed-${bossId}-${mode}`,
    syncedAt: null, ...over,
  };
}
function bestFile(records: unknown[], extra: Record<string, unknown> = {}) {
  return { schemaVersion: 1, updatedAt: T0, records, ...extra };
}
function achUnlock(id: string, bossId: string, difficulty: string) {
  return {
    id, bossId, difficulty, unlockedAt: T0, firstUnlockedAt: T0,
    metric: { key: 'rotorInsideMs', value: 10500, threshold: 10000 },
    run: { survivalMs: 600000, cycle: 12, stage: 4, outcome: 'victory' }, schemaVersion: 1,
  };
}

async function main(): Promise<void> {
  // 모듈 상태(memoryFile·pendingOps) 격리를 위해 원본을 esbuild 로 번들해 케이스마다 새 인스턴스로 import 한다.
  execFileSync(join(process.cwd(), 'node_modules', '.bin', 'esbuild'), [
    'src/lib/bestRecords.ts', '--bundle', '--platform=node', '--format=esm', '--outfile=.tmp-test/cmd057Best.mjs', '--log-level=error',
  ], { cwd: process.cwd(), stdio: 'pipe' });
  execFileSync(join(process.cwd(), 'node_modules', '.bin', 'esbuild'), [
    'src/lib/achievements.ts', '--bundle', '--platform=node', '--format=esm', '--outfile=.tmp-test/cmd057Ach.mjs', '--log-level=error',
  ], { cwd: process.cwd(), stdio: 'pipe' });
  execFileSync(join(process.cwd(), 'node_modules', '.bin', 'esbuild'), [
    'src/lib/records.ts', '--bundle', '--platform=node', '--format=esm', '--outfile=.tmp-test/cmd057Records.mjs', '--log-level=error',
    '--alias:@supabase/supabase-js=./tests/fakeSupabase.ts',
    '--define:import.meta.env={"VITE_SUPABASE_URL":"","VITE_SUPABASE_ANON_KEY":""}',
  ], { cwd: process.cwd(), stdio: 'pipe' });
  const bestUrl = pathToFileURL(join(process.cwd(), '.tmp-test/cmd057Best.mjs')).href;
  const achUrl = pathToFileURL(join(process.cwd(), '.tmp-test/cmd057Ach.mjs')).href;
  const recUrl = pathToFileURL(join(process.cwd(), '.tmp-test/cmd057Records.mjs')).href;
  let seq = 0;
  const freshBest = async (): Promise<Record<string, unknown>> => { seq += 1; return import(`${bestUrl}?case=${seq}`); };
  const freshAch = async (): Promise<Record<string, unknown>> => { seq += 1; return import(`${achUrl}?case=${seq}`); };

  // ── A. 저장 상태 라벨 계약 ────────────────────────────────────────────────
  {
    const mod = await freshBest();
    equal('A1 정상 로컬: 라벨 null(성공 문구 없음)', mod.bestSaveStateLabel({ storage: 'local', pendingSave: false }), null);
    equal('A2 저장 대기: 라벨 "저장 대기 중"', mod.bestSaveStateLabel({ storage: 'local', pendingSave: true }), '저장 대기 중');
    equal('A3 메모리 보관(pendingSave 무관): 라벨 "이 탭에만 보관 중"', mod.bestSaveStateLabel({ storage: 'memory', pendingSave: false }), '이 탭에만 보관 중');
    equal('A4 메모리 보관+pending: 라벨 "이 탭에만 보관 중"', mod.bestSaveStateLabel({ storage: 'memory', pendingSave: true }), '이 탭에만 보관 중');
    equal('A5 읽기 전용: 라벨 null', mod.bestSaveStateLabel({ storage: 'local', pendingSave: false, readOnly: true }), null);
    equal('A6 빈 기록 문구', mod.BEST_EMPTY_RECORD_MESSAGE, '아직 무한모드 기록이 없습니다.');
    equal('A7 읽기 실패 문구', mod.BEST_UNREADABLE_RECORD_MESSAGE, '기록을 확인할 수 없습니다.');
    equal('A8 읽기 전용 안내 문구', mod.BEST_RECORD_READ_ONLY_MESSAGE, '기록 읽기 전용 — 새 기록을 저장하지 않습니다');
    check('A9 읽기 전용 안내는 저장 완료를 주장하지 않는다', !/저장 완료|저장되었습니다/.test(mod.BEST_RECORD_READ_ONLY_MESSAGE));
    equal('A10 상태 라벨 4종에 "저장 완료/저장되었습니다" 0',
      [mod.bestSaveStateLabel({ storage: 'local', pendingSave: false }), mod.bestSaveStateLabel({ storage: 'local', pendingSave: true }), mod.bestSaveStateLabel({ storage: 'memory', pendingSave: true }), mod.BEST_RECORD_READ_ONLY_MESSAGE].filter((s: string | null) => s && /저장 완료|저장되었습니다/.test(s)).length, 0);
  }

  // ── D-1. 정상 빈 기록: readStatus 'ok' ─────────────────────────────────────
  {
    setLocks(undefined);
    const storage = new CountingStorage();
    installStorage(storage);
    const mod = await freshBest();
    const file = mod.loadBestRecords();
    equal('D1 정상 빈 기록: readStatus ok', file.readStatus, 'ok');
    equal('D2 정상 빈 기록: notice null', file.notice, null);
    equal('D3 정상 빈 기록: 카드 문구 "아직 무한모드 기록이 없습니다."', mod.bestEmptyRecordMessage(file), '아직 무한모드 기록이 없습니다.');
    equal('D4 정상 조회: 기록 저장 키 쓰기 0', storage.writes.filter((k) => k === BEST_KEY || k === BEST_BACKUP_KEY).length, 0);
  }

  // ── D-2. 손상 원문: readStatus 'corrupt' + 백업 보호 유지 ──────────────────
  {
    setLocks(undefined);
    const storage = new CountingStorage();
    storage.rawSet(BEST_KEY, '{broken json');
    installStorage(storage);
    const mod = await freshBest();
    const file = mod.loadBestRecords();
    equal('D5 손상 원문: readStatus corrupt', file.readStatus, 'corrupt');
    equal('D6 손상 원문: notice 는 손상 안내', file.notice, '기록을 읽지 못했습니다. 원본은 백업에 보관했습니다.');
    equal('D7 손상 원문: 카드 문구 "기록을 확인할 수 없습니다."(기록 없음 오인 금지)', mod.bestEmptyRecordMessage(file), '기록을 확인할 수 없습니다.');
    equal('D8 손상 원문: 원문 백업 보관 경로 유지', storage.getItem(BEST_BACKUP_KEY), '{broken json');
    equal('D9 손상 원문: 기록은 빈 배열(값 유지 불가)', file.records.length, 0);
    const backupWritesBefore = storage.writes.filter((k) => k === BEST_BACKUP_KEY).length;
    mod.loadBestRecords();
    equal('D10 손상 원문 재조회: 같은 원문 백업 재쓰기 0', storage.writes.filter((k) => k === BEST_BACKUP_KEY).length, backupWritesBefore);
  }

  // ── D-3. 손상 원문 + 가치 있는 기존 백업: kept-existing 유지 ────────────────
  {
    setLocks(undefined);
    const storage = new CountingStorage();
    storage.rawSet(BEST_KEY, '{broken json');
    const existingBackup = JSON.stringify(bestFile([entry('gearknight', 'endless', 'impossible', 100000)]));
    storage.rawSet(BEST_BACKUP_KEY, existingBackup);
    installStorage(storage);
    const mod = await freshBest();
    const file = mod.loadBestRecords();
    equal('D11 손상+기존 백업: readStatus corrupt', file.readStatus, 'corrupt');
    equal('D12 손상+기존 백업: kept-existing 안내 유지', file.notice, '기록을 읽지 못했습니다. 이전 백업이 보존되어 원본은 백업에 보관하지 못했습니다.');
    equal('D13 손상+기존 백업: 기존 백업 내용 보존', storage.getItem(BEST_BACKUP_KEY), existingBackup);
    equal('D14 손상+기존 백업: 카드 문구 "기록을 확인할 수 없습니다."', mod.bestEmptyRecordMessage(file), '기록을 확인할 수 없습니다.');
  }

  // ── D-4. 유효 JSON + 미지 항목 제외: 읽기는 성공('ok') + 유효 기록 표시 ─────
  {
    setLocks(undefined);
    const storage = new CountingStorage();
    const unknown = { ...entry('glitch', 'endless', 'impossible', 111000), bossId: 'glitch', key: 'glitch:endless:impossible:survival' };
    storage.rawSet(BEST_KEY, JSON.stringify(bestFile([entry('chrono', 'endless', 'impossible', 184000), unknown])));
    installStorage(storage);
    const mod = await freshBest();
    const file = mod.loadBestRecords();
    equal('D15 미지 항목 제외: readStatus ok(읽기 성공)', file.readStatus, 'ok');
    check('D16 미지 항목 제외: 안내·유효 기록 유지', file.notice === '알 수 없는 기록 1건을 제외했습니다(원본은 백업에 보관).' && file.records.length === 1 && file.records[0].key === 'chrono:endless:impossible:survival', { notice: file.notice, records: file.records.length });
    equal('D17 미지 항목 제외: 다른 보스 빈 카드 문구는 정상 빈 기록', mod.bestEmptyRecordMessage(file), '아직 무한모드 기록이 없습니다.');
  }

  // ── D-5. 상위 스키마 읽기 전용: 값 유지 + 읽기 전용 안내 + readOnly 전달 ───
  {
    setLocks(undefined);
    const storage = new CountingStorage();
    storage.rawSet(BEST_KEY, JSON.stringify(bestFile([entry('chrono', 'endless', 'impossible', 184000, { cycle: 5, stage: 3 })], { schemaVersion: 2 })));
    installStorage(storage);
    const mod = await freshBest();
    const file = mod.loadBestRecords();
    equal('D18 읽기 전용: readOnly true', file.readOnly, true);
    equal('D19 읽기 전용: readStatus ok(읽기는 성공)', file.readStatus, 'ok');
    equal('D20 읽기 전용: 기존 값 유지(3:04 값)', file.records[0]?.survivalMs, 184000);
    equal('D21 읽기 전용: 안내 문구 유지', file.notice, '더 새로운 버전에서 저장된 기록입니다. 이 버전에서는 읽기만 합니다.');
    equal('D22 읽기 전용: 저장 상태 라벨 null', mod.bestSaveStateLabel(file), null);
    equal('D23 읽기 전용: 기록 있는 보스 외 빈 카드는 "이 버전에서 확인 가능한 기록이 없습니다."(CMD-20261225-059 P4 승인 문구 계약으로 갱신)', mod.bestEmptyRecordMessage(file), '이 버전에서 확인 가능한 기록이 없습니다.');
    const submitted = mod.submitRun({ bossId: 'chrono', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 50000, hpLeft: 0, cycle: 6, stage: 1 });
    check('D24 읽기 전용: submitRun 은 새 최고 아님·저장 0', submitted.isNewBest === false && submitted.file.readOnly === true && storage.writes.filter((k) => k === BEST_KEY).length === 0);
    const outcome = mod.outcomeFromSubmit(submitted, 'chrono:endless:impossible:survival');
    equal('D25 읽기 전용: outcomeFromSubmit 이 readOnly 를 전달', outcome.readOnly, true);
    equal('D26 읽기 전용: outcome 라벨 null(읽기 전용 안내가 담당)', mod.bestSaveStateLabel(outcome), null);

    // F. reconcile 이 최신 파일의 readOnly 를 반영한다(전환 양방향)
    const asReadOnly = mod.reconcileBestOutcome({ ...outcome, readOnly: false }, file);
    equal('D27 reconcile: 파일 readOnly true → outcome readOnly true', asReadOnly.readOnly, true);
    const asWritable = mod.reconcileBestOutcome(asReadOnly, { ...file, readOnly: false });
    equal('D28 reconcile: 파일 readOnly false → outcome readOnly false', asWritable.readOnly, false);
    equal('D29 reconcile: pendingSave·storage 도 파일 기준 반영', `${asWritable.pendingSave}/${asWritable.storage}`, 'false/local');
  }

  // ── D-6. 저장소를 읽을 수 없음: readStatus 'unavailable' ───────────────────
  {
    setLocks(undefined);
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('localStorage blocked (test)'); } });
    try {
      const mod = await freshBest();
      const file = mod.loadBestRecords();
      equal('D30 저장소 차단: storage memory', file.storage, 'memory');
      equal('D31 저장소 차단: readStatus unavailable', file.readStatus, 'unavailable');
      equal('D32 저장소 차단: 카드 문구 "기록을 확인할 수 없습니다."', mod.bestEmptyRecordMessage(file), '기록을 확인할 수 없습니다.');
      equal('D33 저장소 차단: 저장 상태 라벨 "이 탭에만 보관 중"', mod.bestSaveStateLabel(file), '이 탭에만 보관 중');
    } finally {
      installStorage(new MemoryStorage());
    }
  }

  // ── B. Web Locks 지원·락 거부: 저장 대기 중 + outcome 라벨 계약 ────────────
  {
    setLocks({ request: () => Promise.reject(new Error('SecurityError: lock denied (test)')) });
    const storage = new CountingStorage();
    installStorage(storage);
    const mod = await freshBest();
    const submitted = mod.submitRun({ bossId: 'chrono', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 40000, hpLeft: 0, cycle: 2, stage: 3, reachVersion: 2 });
    check('B1 락 거부: 낙관 제출·pendingSave true·readOnly false', submitted.isNewBest === true && submitted.file.pendingSave === true && submitted.file.readOnly === false, { pending: submitted.file.pendingSave });
    equal('B2 락 거부: 무락 저장 키 쓰기 0(fail-closed)', storage.writes.filter((k) => k === BEST_KEY).length, 0);
    const outcome = mod.outcomeFromSubmit(submitted, 'chrono:endless:impossible:survival');
    equal('B3 락 거부: outcome pendingSave true', outcome.pendingSave, true);
    equal('B4 락 거부: outcome 라벨 "저장 대기 중"', mod.bestSaveStateLabel(outcome), '저장 대기 중');
    equal('B5 락 거부: outcome readOnly false', outcome.readOnly, false);
    setLocks(undefined);
  }

  // ── B(핵심 F-01). 레거시 미지원 + 용량 초과: pendingSave=false 인데 메모리 보관 ──
  {
    setLocks(undefined);
    const storage = new CountingStorage();
    storage.rawSet(BEST_KEY, JSON.stringify(bestFile([entry('chrono', 'endless', 'impossible', 1000)])));
    storage.failKeys.add(BEST_KEY);
    installStorage(storage);
    const mod = await freshBest();
    const submitted = mod.submitRun({ bossId: 'chrono', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 5000, hpLeft: 0, cycle: 2, stage: 1, reachVersion: 2 });
    check('B6 레거시+용량초과: 새 최고·storage memory·pendingSave false', submitted.isNewBest === true && submitted.file.storage === 'memory' && submitted.file.pendingSave === false, { storage: submitted.file.storage, pending: submitted.file.pendingSave });
    equal('B7 레거시+용량초과: 영구 저장소는 기존 기록 유지(미저장)', JSON.parse(storage.getItem(BEST_KEY) as string).records[0].survivalMs, 1000);
    const outcome = mod.outcomeFromSubmit(submitted, 'chrono:endless:impossible:survival');
    equal('B8 F-01: outcome pendingSave false', outcome.pendingSave, false);
    equal('B9 F-01: outcome storage memory', outcome.storage, 'memory');
    equal('B10 F-01: pendingSave 단독 게이트라면 놓쳤을 라벨을 bestSaveStateLabel 이 "이 탭에만 보관 중" 으로 반환', mod.bestSaveStateLabel(outcome), '이 탭에만 보관 중');
  }

  // ── C. 업적 데이터: 획득 0종에서도 손상 notice·메모리 보관 라벨이 데이터로 존재 ──
  {
    setLocks(undefined);
    const storage = new CountingStorage();
    storage.rawSet(ACH_KEY, '{oops');
    installStorage(storage);
    const ach = await freshAch();
    const file = ach.loadAchievements();
    equal('C1 업적 손상 원문·0종: unlocks 0', file.unlocks.length, 0);
    equal('C2 업적 손상 원문·0종: notice 존재(타이틀 표시 경로가 필요)', file.notice, '업적을 읽지 못했습니다. 원본은 백업에 보관했습니다.');
    equal('C3 업적 손상 원문: 원문 백업 보관 유지', storage.getItem(ACH_BACKUP_KEY), '{oops');
  }
  {
    setLocks(undefined);
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('localStorage blocked (test)'); } });
    try {
      const ach = await freshAch();
      const file = ach.loadAchievements();
      equal('C4 업적 저장소 차단·0종: storage memory', file.storage, 'memory');
      equal('C5 업적 저장소 차단·0종: 저장 상태 라벨 "업적을 이 탭에만 보관 중"', ach.achievementSaveStateLabel(file), '업적을 이 탭에만 보관 중');
      equal('C6 업적 저장소 차단·0종: 한계 안내', ach.achievementSaveLimitHint(file), '이 탭을 닫으면 아직 저장되지 않은 업적은 복원되지 않을 수 있습니다.');
    } finally {
      installStorage(new MemoryStorage());
    }
  }
  {
    setLocks(undefined);
    const storage = new CountingStorage();
    storage.rawSet(ACH_KEY, JSON.stringify({ schemaVersion: 1, updatedAt: T0, unlocks: [achUnlock('gear.rotorPerfect', 'gearknight', 'impossible')] }));
    installStorage(storage);
    const ach = await freshAch();
    const file = ach.loadAchievements();
    check('C7 업적 정상 1종: 라벨·한계 안내 null(정상은 침묵)', file.unlocks.length === 1 && ach.achievementSaveStateLabel(file) === null && ach.achievementSaveLimitHint(file) === null && file.notice === null);
  }

  // ── E. F-07 서버 기록 오류: env-less 표식 오류 + 사용자 문구 계약 ───────────
  {
    const rec = await import(`${recUrl}?case=1`);
    equal('E1 env-less 안내 문구 원문', rec.SERVER_RECORDS_UNAVAILABLE_MESSAGE, '이 배포 환경에서는 서버 전투 기록을 이용할 수 없습니다. 이 기기의 기록은 계속 확인할 수 있습니다.');
    equal('E2 일시 실패 문구 원문', rec.SERVER_RECORDS_TRANSIENT_MESSAGE, '서버 전투 기록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.');
    let fetchError: unknown = null;
    try { await rec.fetchRecords(); } catch (error) { fetchError = error; }
    check('E3 env-less fetchRecords: ServerRecordsUnavailableError 로 거부', fetchError instanceof rec.ServerRecordsUnavailableError && rec.isServerRecordsUnavailable(fetchError) === true);
    check('E4 일반 오류는 unavailable 로 오분류하지 않는다', rec.isServerRecordsUnavailable(new Error('network down')) === false);
    let saveError: unknown = null;
    try { await rec.saveRecord({ result: 'victory', boss_id: 'chrono', maze_seconds: 10, hp_left: 3 }); } catch (error) { saveError = error; }
    check('E5 env-less saveRecord: 같은 표식 오류·기존 메시지 유지', saveError instanceof rec.ServerRecordsUnavailableError && (saveError as Error).message === 'Supabase environment variables are not configured.');
    check('E6 사용자 문구에 내부 env 문자열·저장 완료 주장 0',
      !/environment variables|Supabase|저장 완료|저장되었습니다/.test(rec.SERVER_RECORDS_UNAVAILABLE_MESSAGE + rec.SERVER_RECORDS_TRANSIENT_MESSAGE));
  }

  // ── F-01·F-02·F-03·F-07 소스 계약(타이틀·4보스 결과 화면) ────────────────────
  {
    const read = (path: string): string => readFileSync(join(process.cwd(), path), 'utf8');
    const title = read('src/components/TitleScreen.tsx');
    const records = read('src/lib/records.ts');
    const best = read('src/lib/bestRecords.ts');

    // F-01: 4보스 결과 화면 라벨 게이트 · 읽기 전용 안내 · reconcile readOnly
    for (const file of ['BossBattle.tsx', 'GearKnightBattle.tsx', 'VoidBattle.tsx', 'MirrorBattle.tsx']) {
      const src = read(`src/components/${file}`);
      check(`S1 ${file}: pendingSave 단독 게이트 제거`, !src.includes('runOutcome.pendingSave &&'));
      check(`S2 ${file}: 결과 라벨은 bestSaveStateLabel(runOutcome) 게이트`, src.includes('{bestSaveStateLabel(runOutcome) && (') && src.includes('{bestSaveStateLabel(runOutcome)}</p>'));
      check(`S3 ${file}: 읽기 전용 안내 렌더`, src.includes('{runOutcome.readOnly && (') && src.includes('{BEST_RECORD_READ_ONLY_MESSAGE}'));
      check(`S4 ${file}: BEST_RECORD_READ_ONLY_MESSAGE import`, /import \{[^}]*BEST_RECORD_READ_ONLY_MESSAGE[^}]*\} from '\.\.\/lib\/bestRecords'/.test(src));
      check(`S5 ${file}: reconcile 비교에 readOnly 포함`, src.includes('next.readOnly === prev.readOnly'));
      check(`S6 ${file}: "저장 완료" 성공 문구 0`, !/저장 완료|저장되었습니다/.test(src));
      check(`S7 ${file}: 결과 화면 StorageLimitNotice 유지`, src.includes('<StorageLimitNotice className="mx-auto max-w-sm" />'));
      check(`S8 ${file}: 구독자 증가 0(subscribeBestRecords 1회)`, (src.match(/subscribeBestRecords\(/g) ?? []).length === 1);
    }
    check('S9 GearKnight 플레이테스트 합성 outcome 에 readOnly:false 포함', /submittedSyncId: null, best: null, isNewBest: false, pendingSave: false, storage: 'local', readOnly: false/.test(read('src/components/GearKnightBattle.tsx')));

    // F-02: 업적 상태·손상 안내 독립 표시 · 비노출
    check('S10 타이틀: 업적 상태 블록은 획득 수와 무관(notice·saveHint·limitHint 포함 시 표시)',
      /\(hiddenUnlocks\.length > 0 \|\| achNotice \|\| achSaveHint \|\| achSaveLimitHint\) && \(/.test(title));
    check('S11 타이틀: achFile.notice 를 상태로 저장', title.includes('setAchNotice(achFile.notice)'));
    check('S12 타이틀: achNotice 렌더 경로', title.includes('{achNotice && <p'));
    check('S13 타이틀: 업적 저장 상태·한계 안내 렌더(획득 블록 밖)', /\{achSaveHint && <p[^>]*>\{achSaveHint\}<\/p>\}/.test(title) && /\{achSaveLimitHint && <p[^>]*>\{achSaveLimitHint\}<\/p>\}/.test(title));
    check('S14 타이틀: 미획득 업적 이름·메타 접근 0(ACHIEVEMENT_META 미사용)', !title.includes('ACHIEVEMENT_META'));
    check('S15 타이틀: 업적 이름은 획득 목록에서만 사용', (title.match(/achievementName\(/g) ?? []).length === 1);

    // F-03: 빈 기록/손상 구분
    check('S16 타이틀: "무한모드 기록 없음" 하드코딩 제거', !title.includes('무한모드 기록 없음'));
    check('S17 타이틀: bestEmptyRecordMessage(file) 로 상태 결정', title.includes('setBestEmptyMessage(bestEmptyRecordMessage(file))'));
    check('S18 타이틀: bestEmptyMessage 두 곳(보스 선택 카드·최고 기록 카드)', (title.match(/bestEmptyMessage\}/g) ?? []).length === 2);
    check('S19 타이틀: 읽기 전용 값·안내 유지(bestNotice 렌더)', title.includes('{bestNotice && <p'));
    check('S20 bestRecords: 손상·저장소 차단 모두 readStatus 상태로 판별(한글 notice 문자열 판별 0)',
      best.includes("emptyFile('local', recordsCorruptNotice(status), 'corrupt')") && best.includes("emptyFile('memory', null, 'unavailable')")
      && !/notice[^\n]*\.includes\(|\.includes\('[^']*기록[^']*'\)/.test(best));
    check('S21 bestRecords: readStatus 는 화면용·저장 파일에 기록되지 않음(parseFile readStatus ok, 저장 JSON 은 schemaVersion/updatedAt/records 만)',
      /notice: readOnly \? '더 새로운 버전에서 저장된 기록입니다\. 이 버전에서는 읽기만 합니다\.' : null,\s*\n\s*readStatus: 'ok',/.test(best));

    // F-07: 서버 오류 문구
    check('S22 타이틀: 사용자 문구는 isServerRecordsUnavailable 로 분기', title.includes('setLoadMessage(isServerRecordsUnavailable(error) ? SERVER_RECORDS_UNAVAILABLE_MESSAGE : SERVER_RECORDS_TRANSIENT_MESSAGE)'));
    check('S23 타이틀: 내부 오류 상세·env 문자열 화면 노출 0', !title.includes('오류 상세') && !title.includes('loadError') && !title.includes('environment variables') && !title.includes('errorObject.details'));
    check('S24 타이틀: 기술 오류는 console.warn 으로만 최소 기록', title.includes('console.warn(`[clocktower] 서버 전투 기록 조회 실패'));
    check('S25 records.ts: env-less·일시 오류 문구·표식 오류·판별 함수 유지',
      records.includes("SERVER_RECORDS_UNAVAILABLE_MESSAGE = '이 배포 환경에서는 서버 전투 기록을 이용할 수 없습니다. 이 기기의 기록은 계속 확인할 수 있습니다.';")
      && records.includes("SERVER_RECORDS_TRANSIENT_MESSAGE = '서버 전투 기록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.';")
      && records.includes('export class ServerRecordsUnavailableError extends Error')
      && records.includes('export function isServerRecordsUnavailable(error: unknown): boolean'));

    // G. 저장 무결성·정책 유지
    check('S26 Web Locks 미지원 안내 유지(타이틀·결과 화면 공용 컴포넌트)', title.includes('<StorageLimitNotice className="mt-2" />'));
    check('S27 TitleScreen: 기록·업적 제출·지급 호출 0(조회·표시 전용)', !/submitRun\(|grantAchievement\(|saveRecord\(/.test(title));
    check('S28 TitleScreen: 구독자 증가 0(기록 1·업적 1)', (title.match(/\bsubscribeBestRecords\(/g) ?? []).length === 1 && (title.match(/\bsubscribeAchievements\(/g) ?? []).length === 1);
    check('S29 TitleScreen: localStorage 직접 접근·신규 저장 키 0', !/localStorage\s*[.[]/.test(title) && !title.includes('window.localStorage'));
    check('S30 저장 키·스키마 버전 불변', best.includes("export const BEST_RECORDS_KEY = 'clocktower.records.best.v1';") && best.includes('export const BEST_SCHEMA_VERSION = 1;') && best.includes("export const BEST_RECORDS_LOCK_NAME = 'clocktower.records.best.v1';"));
    check('S31 records.ts: VOID/MIRROR DB 이중 가드 유지', records.includes('if (record.boss_id === \'void\' && !VOID_DB_ENABLED) return;') && records.includes('if (record.boss_id === \'mirror\' && !MIRROR_DB_ENABLED) return;'));
    check('S32 TitleScreen: "저장 완료/저장되었습니다" 성공 문구 0', !/저장 완료|저장되었습니다/.test(title));

    // 저장 스키마(영속 JSON)에 화면용 필드가 섞이지 않는다 — 런타임 저장값 키 확인
    setLocks(undefined);
    const storage = new CountingStorage();
    installStorage(storage);
    const mod = await freshBest();
    mod.submitRun({ bossId: 'chrono', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 12000, hpLeft: 0, cycle: 1, stage: 2, reachVersion: 2 });
    const raw = JSON.parse(storage.getItem(BEST_KEY) as string);
    check('S33 저장 파일 스키마 불변(최상위 schemaVersion·updatedAt·records, readStatus/readOnly 미저장)',
      Object.keys(raw).sort().join(',') === 'records,schemaVersion,updatedAt' && !('readStatus' in raw) && !('readOnly' in raw) && !('readStatus' in raw.records[0]));
  }
}

try {
  await main();
} catch (error) {
  failures.push(`예외: ${String((error as Error)?.stack ?? error).slice(0, 500)}`);
}

if (failures.length > 0) {
  console.error(`✗ storageStatusUxCmd057 ${failures.length}건 실패 / ${passed}건 통과`);
  for (const failure of failures.slice(0, 40)) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log(`✓ storageStatusUxCmd057 테스트 ${passed}건 모두 통과`);
