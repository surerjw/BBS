/**
 * CMD-20261225-059 — RC-02·LC-04 전투 결과 성장 비교 영구 회귀 테스트.
 * 실행: npm run test:records-growth-cmd059
 *
 * 검증 계약
 *  A. 성장 비교 순수 함수(recordsGrowth.compareGrowth·formatGrowthDelta) — 최초/갱신/동률/미달/비교 불가,
 *     실제 ms 비교(표시 초 동일 ≠ 동률), 1초 미만 향상(+0초 금지), 같은 시간+도달 상승 강조, 도달 하락 비상승,
 *     reachVersion v1↔v2 비교 금지, clearTime 방향(짧을수록 우수·hpLeft tie-break), 읽기 전용/조회 불가/철회 억제.
 *  B. submitRun·outcomeFromSubmit·reconcileBestOutcome 스냅숏 계약 — previousBest(제출 직전 스냅숏)·thisRun(정규화 비교값)
 *     ·previousReadable(정상 조회 여부), 읽기 전용/유효하지 않은 제출/손상/저장소 불가, 다른 탭 더 높은 기록·동률 reconcile.
 *  C. 소스 계약 — 무한모드 4보스 결과 화면만 ResultGrowth 사용, 일반·불가능·연습·플레이테스트 경로 불변,
 *     저장 스키마·키·구독자·제출/업적 지급 호출 증가 0, "저장 완료" 문구 0, 신규 저장소 0.
 */
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { BestEntry, BestRecordOutcome, BestRecordsFile, SubmitResult } from '../src/lib/bestRecords';
import type { GrowthComparison, GrowthOutcomeInput } from '../src/lib/recordsGrowth';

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
class CountingStorage extends MemoryStorage {
  writes: string[] = [];
  rawSet(key: string, value: string): void { super.setItem(key, value); }
  override setItem(key: string, value: string): void {
    this.writes.push(key);
    super.setItem(key, value);
  }
}
function installStorage(storage: Storage | undefined): void {
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true, writable: true });
}
function setLocks(locks: unknown): void {
  Object.defineProperty(globalThis, 'navigator', { value: locks === undefined ? {} : { locks }, configurable: true, writable: true });
}

const BEST_KEY = 'clocktower.records.best.v1';
const BEST_BACKUP_KEY = 'clocktower.records.best.v1.backup';
const T0 = '2026-12-29T00:00:00.000Z';
const KEY = 'chrono:endless:impossible:survival';

function mkEntry(o: {
  ms: number; cycle?: number; stage?: number; reachVersion?: 1 | 2; metric?: 'survival' | 'clearTime';
  hpLeft?: number; bossId?: string; mode?: string; difficulty?: string; syncId?: string; synced?: boolean;
}): BestEntry {
  const bossId = (o.bossId ?? 'chrono') as BestEntry['bossId'];
  const mode = (o.mode ?? 'endless') as BestEntry['mode'];
  const difficulty = (o.difficulty ?? 'impossible') as BestEntry['difficulty'];
  return {
    key: `${bossId}:${mode}:${difficulty}:${o.metric === 'clearTime' ? 'clearTime' : 'survival'}`,
    bossId, mode, difficulty, metric: o.metric === 'clearTime' ? 'clearTime' : 'survival',
    survivalMs: o.ms, survivalSeconds: Math.floor(o.ms / 1000),
    cycle: o.cycle ?? 1, stage: (o.stage ?? 1) as BestEntry['stage'], reachVersion: o.reachVersion ?? 2,
    hpLeft: o.hpLeft ?? 0, outcome: 'defeat', achievedAt: T0, updatedAt: T0, schemaVersion: 1,
    synced: o.synced ?? false, syncId: o.syncId ?? `seed-${o.ms}`, syncedAt: null,
  };
}
function bestFile(records: unknown[], extra: Record<string, unknown> = {}) {
  return { schemaVersion: 1, updatedAt: T0, records, ...extra };
}
function fileView(records: unknown[], over: Partial<BestRecordsFile> = {}): BestRecordsFile {
  return {
    schemaVersion: 1, updatedAt: T0, records: records as BestEntry[], readOnly: false, storage: 'local',
    pendingSave: false, pendingReason: null, notice: null, readStatus: 'ok', ...over,
  };
}
type BestModule = {
  submitRun: (result: Record<string, unknown>) => SubmitResult;
  outcomeFromSubmit: (result: SubmitResult, key: string) => BestRecordOutcome;
  reconcileBestOutcome: (outcome: BestRecordOutcome, file: BestRecordsFile) => BestRecordOutcome;
  loadBestRecords: () => BestRecordsFile;
  bestEmptyRecordMessage: (file: { readStatus?: string; readOnly?: boolean }) => string;
  bestSaveStateLabel: (file: { storage: 'local' | 'memory'; pendingSave: boolean; readOnly?: boolean }) => string | null;
};
type GrowthModule = {
  compareGrowth: (o: GrowthOutcomeInput) => GrowthComparison;
  formatGrowthDelta: (ms: number) => string;
  GROWTH_FIRST_LABEL: string;
  GROWTH_FIRST_DETAIL: string;
  GROWTH_NEW_BEST_LABEL: string;
  GROWTH_TIE_LABEL: string;
};
type ModesModule = {
  formatDuration: (ms: number) => string;
  formatReach: (bossId: string, cycle: number, stage: number, reachVersion?: number) => string;
};
function asKind<K extends GrowthComparison['kind']>(g: GrowthComparison, kind: K): Extract<GrowthComparison, { kind: K }> {
  if (g.kind !== kind) throw new Error(`expected growth kind ${kind}, got ${g.kind}`);
  return g as Extract<GrowthComparison, { kind: K }>;
}

async function main(): Promise<void> {
  execFileSync(join(process.cwd(), 'node_modules', '.bin', 'esbuild'), [
    'src/lib/bestRecords.ts', '--bundle', '--platform=node', '--format=esm', '--outfile=.tmp-test/cmd059Best.mjs', '--log-level=error',
  ], { cwd: process.cwd(), stdio: 'pipe' });
  execFileSync(join(process.cwd(), 'node_modules', '.bin', 'esbuild'), [
    'src/lib/recordsGrowth.ts', '--bundle', '--platform=node', '--format=esm', '--outfile=.tmp-test/cmd059Growth.mjs', '--log-level=error',
  ], { cwd: process.cwd(), stdio: 'pipe' });
  execFileSync(join(process.cwd(), 'node_modules', '.bin', 'esbuild'), [
    'src/game/modes.ts', '--bundle', '--platform=node', '--format=esm', '--outfile=.tmp-test/cmd059Modes.mjs', '--log-level=error',
  ], { cwd: process.cwd(), stdio: 'pipe' });
  const bestUrl = pathToFileURL(join(process.cwd(), '.tmp-test/cmd059Best.mjs')).href;
  const growthUrl = pathToFileURL(join(process.cwd(), '.tmp-test/cmd059Growth.mjs')).href;
  const modesUrl = pathToFileURL(join(process.cwd(), '.tmp-test/cmd059Modes.mjs')).href;
  let seq = 0;
  const freshBest = async (): Promise<BestModule> => { seq += 1; return import(`${bestUrl}?case=${seq}`) as Promise<BestModule>; };
  const growth = await import(growthUrl) as GrowthModule;
  const modes = await import(modesUrl) as ModesModule;
  const compareGrowth = growth.compareGrowth;
  const formatGrowthDelta = growth.formatGrowthDelta;

  // ═══ A. 성장 비교 순수 함수 ═══════════════════════════════════════════════════
  setLocks(undefined);
  installStorage(new MemoryStorage());
  {
    const base = { previousReadable: true, readOnly: false };
    // A1 최초 기록
    const thisRun1 = mkEntry({ ms: 102000 });
    const g1 = asKind(compareGrowth({ ...base, previousBest: null, thisRun: thisRun1, isNewBest: true, best: thisRun1 }), 'first');
    check('A1 최초 기록: 정상 조회 + 이전 기록 없음 + 갱신 → kind first', g1.kind === 'first' && g1.thisRun.survivalMs === 102000);
    equal('A2 최초 기록 라벨 계약', growth.GROWTH_FIRST_LABEL, '최초 기록');
    equal('A3 최초 기록 상세 계약', growth.GROWTH_FIRST_DETAIL, '비교할 이전 기록 없음');

    // A4 생존 시간 향상(2:41 → 3:12, +31초 · 도달 4사이클 3단계 → 5사이클 3단계)
    const prev4 = mkEntry({ ms: 161000, cycle: 4, stage: 3 });
    const cur4 = mkEntry({ ms: 192000, cycle: 5, stage: 3 });
    const g4 = asKind(compareGrowth({ ...base, previousBest: prev4, thisRun: cur4, isNewBest: true, best: cur4 }), 'improved');
    check('A4 생존 시간 향상: kind improved · +31초 · 도달 상승 · 시간 향상', g4.kind === 'improved' && g4.elapsedDeltaMs === 31000 && g4.timeImproved === true
      && g4.reachComparable === true && g4.reachImproved === true && g4.hpLeftImproved === false, g4);
    equal('A5 +31초 표기', formatGrowthDelta(g4.elapsedDeltaMs), '+31초');
    equal('A6 이전 최고 표시 2:41(161000ms)', modes.formatDuration(g4.previousBest.survivalMs), '2:41');
    equal('A7 이번 기록 표시 3:12(192000ms)', modes.formatDuration(g4.thisRun.survivalMs), '3:12');
    equal('A8 도달 이전 표기(같은 기준 v2)', modes.formatReach('chrono', g4.previousBest.cycle, g4.previousBest.stage, g4.previousBest.reachVersion), '4사이클 3단계');
    equal('A9 도달 이번 표기(같은 기준 v2)', modes.formatReach('chrono', g4.thisRun.cycle, g4.thisRun.stage, g4.thisRun.reachVersion), '5사이클 3단계');
    equal('A10 갱신 문구는 기존 문구 그대로', growth.GROWTH_NEW_BEST_LABEL, '최고 기록 갱신!');

    // A11 완전 동률
    const tieRun = mkEntry({ ms: 192000, cycle: 5, stage: 3 });
    const g11 = asKind(compareGrowth({ ...base, previousBest: cur4, thisRun: tieRun, isNewBest: false, best: cur4 }), 'tie');
    check('A11 완전 동률: kind tie · 갱신 아님', g11.kind === 'tie' && g11.best.survivalMs === 192000 && g11.thisRun.survivalMs === 192000);
    equal('A12 동률 문구 계약(CMD-059 원문)', growth.GROWTH_TIE_LABEL, '이번 기록은 최고와 동률입니다.');

    // A13 초 단위 표시가 같아도 실제 ms 가 다르면 동률이 아니다(1초 미만 향상)
    const subSecond = mkEntry({ ms: 192400, cycle: 5, stage: 3 });
    const g13 = asKind(compareGrowth({ ...base, previousBest: cur4, thisRun: subSecond, isNewBest: true, best: subSecond }), 'improved');
    check('A13 1초 미만 향상: improved · elapsedDeltaMs 400 · timeImproved true', g13.kind === 'improved' && g13.elapsedDeltaMs === 400 && g13.timeImproved === true, g13);
    equal('A14 1초 미만 향상 표기 +0.4초(+0초 아님)', formatGrowthDelta(400), '+0.4초');
    const g14b = asKind(compareGrowth({ ...base, previousBest: subSecond, thisRun: mkEntry({ ms: 192000, cycle: 5, stage: 3 }), isNewBest: false, best: subSecond }), 'missed');
    check('A15 초 표시 동일(3:12)이지만 400ms 낮은 기록은 동률 아님(미달)', g14b.kind === 'missed' && g14b.elapsedDeltaMs === -400, g14b);
    equal('A16 미달 −0.4초 표기', formatGrowthDelta(-400), '−0.4초');

    // A17 기존 최고 미달
    const missRun = mkEntry({ ms: 161000, cycle: 4, stage: 3 });
    const g17 = asKind(compareGrowth({ ...base, previousBest: cur4, thisRun: missRun, isNewBest: false, best: cur4 }), 'missed');
    check('A17 미달: kind missed · elapsedDeltaMs −31000 · best 는 기존 최고', g17.kind === 'missed' && g17.elapsedDeltaMs === -31000 && g17.best.survivalMs === 192000);
    equal('A18 미달 −31초 표기', formatGrowthDelta(-31000), '−31초');

    // A19 같은 생존 시간 + 도달 단계 상승(시간 증가 없음 → 도달 성과 강조, +0초 표시 금지)
    const prev19 = mkEntry({ ms: 192000, cycle: 4, stage: 3 });
    const cur19 = mkEntry({ ms: 192000, cycle: 5, stage: 3 });
    const g19 = asKind(compareGrowth({ ...base, previousBest: prev19, thisRun: cur19, isNewBest: true, best: cur19 }), 'improved');
    check('A19 같은 시간+도달 상승: improved · timeImproved false · reachImproved true · elapsedDeltaMs 0',
      g19.kind === 'improved' && g19.timeImproved === false && g19.reachImproved === true && g19.elapsedDeltaMs === 0, g19);
    check('A20 동일 시간 표기: elapsedDeltaMs 0 표기는 ±0초(향상 +0초 표현 금지)', formatGrowthDelta(0) === '±0초' && formatGrowthDelta(0) !== '+0초');

    // A21 같은 시간 + 도달 하락 → 상승 아님
    const cur21 = mkEntry({ ms: 192000, cycle: 3, stage: 4 });
    const g21 = asKind(compareGrowth({ ...base, previousBest: prev19, thisRun: cur21, isNewBest: false, best: prev19 }), 'missed');
    check('A21 같은 시간+도달 하락: missed · elapsedDeltaMs 0 · reachComparable true', g21.kind === 'missed' && g21.elapsedDeltaMs === 0 && g21.reachComparable === true, g21);

    // A22 도달만 높고 생존이 낮으면 미달(isBetter 시간 우선 계약 유지)
    const cur22 = mkEntry({ ms: 185000, cycle: 9, stage: 4 });
    const g22 = asKind(compareGrowth({ ...base, previousBest: prev19, thisRun: cur22, isNewBest: false, best: prev19 }), 'missed');
    check('A22 생존 낮음+도달 높음: 미달(isBetter 단일 출처 — 시간 우선)', g22.kind === 'missed' && g22.elapsedDeltaMs === -7000);

    // A23 크로노 구·신 기준 혼재(v1 → v2): 도달 비교 금지
    const prevV1 = mkEntry({ ms: 155000, cycle: 3, stage: 4, reachVersion: 1 });
    const curV2 = mkEntry({ ms: 192000, cycle: 4, stage: 1, reachVersion: 2 });
    const g23 = asKind(compareGrowth({ ...base, previousBest: prevV1, thisRun: curV2, isNewBest: true, best: curV2 }), 'improved');
    check('A23 크로노 v1↔v2: improved 지만 reachComparable false · reachImproved false(도달 증가량·화살표 금지)',
      g23.kind === 'improved' && g23.timeImproved === true && g23.elapsedDeltaMs === 37000 && g23.reachComparable === false && g23.reachImproved === false, g23);
    equal('A24 v1 도달 표기 구 기준 보존', modes.formatReach('chrono', g23.previousBest.cycle, g23.previousBest.stage, g23.previousBest.reachVersion), '3사이클 4단계 · 구 기준');
    equal('A25 v2 도달 표기 보존', modes.formatReach('chrono', g23.thisRun.cycle, g23.thisRun.stage, g23.thisRun.reachVersion), '4사이클 1단계');
    check('A26 v1/v2 각 기록의 reachVersion 이 입력 그대로 보존(변환 0)', g23.previousBest.reachVersion === 1 && g23.thisRun.reachVersion === 2);
    const g23b = asKind(compareGrowth({ ...base, previousBest: mkEntry({ ms: 192000, cycle: 5, stage: 3, reachVersion: 1 }), thisRun: mkEntry({ ms: 192000, cycle: 5, stage: 3, reachVersion: 2 }), isNewBest: false, best: mkEntry({ ms: 192000, cycle: 5, stage: 3, reachVersion: 1 }) }), 'tie');
    check('A27 v1/v2 같은 숫자 동률: 도달 비교 없이 동률(isBetter 계약)', g23b.kind === 'tie' && g23b.best.reachVersion === 1);

    // A28 v2 → v1(신→구) 도달 상승도 비교 금지
    const g28 = asKind(compareGrowth({ ...base, previousBest: curV2, thisRun: mkEntry({ ms: 200000, cycle: 5, stage: 3, reachVersion: 1 }), isNewBest: true, best: mkEntry({ ms: 200000, cycle: 5, stage: 3, reachVersion: 1 }) }), 'improved');
    check('A28 v2 이전 최고 → v1 이번: reachComparable false · 도달 비교 없음', g28.kind === 'improved' && g28.reachComparable === false && g28.reachImproved === false);

    // A29 formatGrowthDelta 경계
    equal('A29 40ms → +0.1초 미만', formatGrowthDelta(40), '+0.1초 미만');
    equal('A30 100ms → +0.1초', formatGrowthDelta(100), '+0.1초');
    equal('A31 999ms → +0.9초', formatGrowthDelta(999), '+0.9초');
    equal('A32 1000ms → +1초', formatGrowthDelta(1000), '+1초');
    equal('A33 65000ms → +1분 5초', formatGrowthDelta(65000), '+1분 5초');
    equal('A34 −65000ms → −1분 5초', formatGrowthDelta(-65000), '−1분 5초');
    equal('A35 60000ms → +1분', formatGrowthDelta(60000), '+1분');

    // A36 clearTime 방향성(미래 호환 — 실제 생성 경로 없음): 짧을수록 우수
    const ctPrev = mkEntry({ ms: 192000, hpLeft: 2, metric: 'clearTime' });
    const ctFaster = mkEntry({ ms: 161000, hpLeft: 2, metric: 'clearTime' });
    const g36 = asKind(compareGrowth({ ...base, previousBest: ctPrev, thisRun: ctFaster, isNewBest: true, best: ctFaster }), 'improved');
    check('A36 clearTime 짧아짐: improved · elapsedDeltaMs −31000 · timeImproved true', g36.kind === 'improved' && g36.elapsedDeltaMs === -31000 && g36.timeImproved === true, g36);
    equal('A37 clearTime 향상 표기는 시간 변화 사실 −31초', formatGrowthDelta(g36.elapsedDeltaMs), '−31초');
    const g38 = asKind(compareGrowth({ ...base, previousBest: ctFaster, thisRun: mkEntry({ ms: 192000, hpLeft: 5, metric: 'clearTime' }), isNewBest: false, best: ctFaster }), 'missed');
    check('A38 clearTime 길어짐: isBetter false → 미달(elapsedDeltaMs +31000)', g38.kind === 'missed' && g38.elapsedDeltaMs === 31000, g38);
    const ctSameTimeHigherHp = mkEntry({ ms: 161000, hpLeft: 4, metric: 'clearTime' });
    const g39 = asKind(compareGrowth({ ...base, previousBest: ctFaster, thisRun: ctSameTimeHigherHp, isNewBest: true, best: ctSameTimeHigherHp }), 'improved');
    check('A39 clearTime 같은 시간+남은 HP 높음: improved · timeImproved false · hpLeftImproved true', g39.kind === 'improved' && g39.timeImproved === false && g39.hpLeftImproved === true, g39);
    const g40 = asKind(compareGrowth({ ...base, previousBest: ctFaster, thisRun: mkEntry({ ms: 161000, hpLeft: 2, metric: 'clearTime' }), isNewBest: false, best: ctFaster }), 'tie');
    check('A40 clearTime 같은 시간+같은 HP: tie', g40.kind === 'tie');

    // A41 비교 불가(읽기 전용·조회 불가·유효하지 않은 제출)
    check('A41 읽기 전용: 성장 비교 unavailable', compareGrowth({ ...base, readOnly: true, previousBest: cur4, thisRun: cur4, isNewBest: false, best: cur4 }).kind === 'unavailable');
    check('A41b 읽기 전용 전이 후(isNewBest true 여도): unavailable — 확정 갱신 표시 금지', compareGrowth({ ...base, readOnly: true, previousBest: prev4, thisRun: cur4, isNewBest: true, best: cur4 }).kind === 'unavailable');
    // CMD-20261225-060 P0-A 승인 계약: 조회 불가(previousReadable=false)는 최초 기록·갱신이 아니라 unconfirmed('이번 전투 기록').
    check('A42 조회 불가(previousReadable false): previousBest null 이어도 최초 기록으로 분류 금지 → unconfirmed', (() => {
      const g = compareGrowth({ previousReadable: false, readOnly: false, previousBest: null, thisRun: cur4, isNewBest: true, best: cur4 });
      return g.kind === 'unconfirmed' && g.thisRun.survivalMs === 192000;
    })());
    check('A43 thisRun null(유효하지 않은 제출 등): unavailable', compareGrowth({ ...base, previousBest: cur4, thisRun: null, isNewBest: false, best: cur4 }).kind === 'unavailable');
    check('A44 미갱신+best null: unavailable', compareGrowth({ ...base, previousBest: null, thisRun: cur4, isNewBest: false, best: null }).kind === 'unavailable');

    // A45 다른 탭의 더 높은 기록 확인(reconcile 후): 성장 주장 철회 → 실제 최신 최고 기준 미달
    const withdrawnHigher = asKind(compareGrowth({ ...base, previousBest: prev4, thisRun: cur4, isNewBest: false, best: mkEntry({ ms: 200000, cycle: 6, stage: 1, syncId: 'other-tab' }) }), 'missed');
    check('A45 다른 탭 더 높은 기록: improved 아님 · missed(최신 최고 200000 기준, elapsedDeltaMs −8000)',
      withdrawnHigher.kind === 'missed' && withdrawnHigher.best.survivalMs === 200000 && withdrawnHigher.elapsedDeltaMs === -8000, withdrawnHigher);
    // A46 다른 탭에서 동률 기록 제출: 갱신 아님 · 동률
    const withdrawnTie = asKind(compareGrowth({ ...base, previousBest: prev4, thisRun: cur4, isNewBest: false, best: mkEntry({ ms: 192000, cycle: 5, stage: 3, syncId: 'other-tab-tie' }) }), 'tie');
    check('A46 다른 탭 동률 기록: tie(갱신 아님)', withdrawnTie.kind === 'tie' && withdrawnTie.best.syncId === 'other-tab-tie');
    // A47 방어: isNewBest true 인데 isBetter 가 false(표시·판정 불일치)면 갱신·성장 주장 금지
    const guard = asKind(compareGrowth({ ...base, previousBest: cur4, thisRun: mkEntry({ ms: 150000, cycle: 5, stage: 3 }), isNewBest: true, best: cur4 }), 'missed');
    check('A47 isNewBest 와 isBetter 불일치 방어: 성장 아님 → missed', guard.kind === 'missed');
  }

  // ═══ B. submitRun · outcomeFromSubmit · reconcileBestOutcome 스냅숏 계약 ═══════
  setLocks(undefined);
  {
    const storage = new CountingStorage();
    installStorage(storage);
    const best = await freshBest();
    // B1 최초 기록
    const r1 = best.submitRun({ bossId: 'chrono', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 102000, hpLeft: 0, cycle: 1, stage: 1, reachVersion: 2 });
    check('B1 최초 제출: isNewBest true · previousBest null · thisRun 정규화 102000', r1.isNewBest === true && r1.previousBest === null && r1.thisRun.survivalMs === 102000
      && r1.thisRun.key === KEY && r1.thisRun.reachVersion === 2);
    const o1 = best.outcomeFromSubmit(r1, KEY);
    check('B2 최초 outcome: previousBest null · thisRun · previousReadable true · submittedSyncId', o1.previousBest === null && o1.thisRun.survivalMs === 102000
      && o1.previousReadable === true && typeof o1.submittedSyncId === 'string' && o1.isNewBest === true);
    equal('B3 최초 outcome → compareGrowth first', compareGrowth(o1).kind, 'first');
    check('B4 저장된 기록은 낙관 후보와 같은 syncId(기존 저장 경로 유지)', JSON.parse(storage.getItem(BEST_KEY)!).records[0].syncId === o1.submittedSyncId);

    // B5 갱신 — previousBest 는 제출 직전 값 스냅숏
    const r2 = best.submitRun({ bossId: 'chrono', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 133000, hpLeft: 0, cycle: 1, stage: 1, reachVersion: 2 });
    check('B5 갱신 제출: previousBest 102000 스냅숏 · thisRun 133000 · isNewBest true', r2.isNewBest === true && r2.previousBest.survivalMs === 102000 && r2.thisRun.survivalMs === 133000);
    const o2 = best.outcomeFromSubmit(r2, KEY);
    const g2 = asKind(compareGrowth(o2), 'improved');
    check('B6 갱신 outcome → improved · elapsedDeltaMs +31000', g2.kind === 'improved' && g2.elapsedDeltaMs === 31000 && g2.timeImproved === true && g2.previousBest.survivalMs === 102000);

    // B7 동률 제출(같은 시간·같은 도달)
    const r3 = best.submitRun({ bossId: 'chrono', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 133000, hpLeft: 0, cycle: 1, stage: 1, reachVersion: 2 });
    check('B7 동률 제출: isNewBest false · previousBest 133000 · thisRun 133000', r3.isNewBest === false && r3.previousBest.survivalMs === 133000 && r3.thisRun.survivalMs === 133000);
    const o3 = best.outcomeFromSubmit(r3, KEY);
    check('B8 동률 outcome → tie · submittedSyncId null', compareGrowth(o3).kind === 'tie' && o3.submittedSyncId === null);

    // B9 미달 제출
    const r4 = best.submitRun({ bossId: 'chrono', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 120000, hpLeft: 0, cycle: 1, stage: 1, reachVersion: 2 });
    const o4 = best.outcomeFromSubmit(r4, KEY);
    const g4 = asKind(compareGrowth(o4), 'missed');
    check('B9 미달 제출: isNewBest false · elapsedDeltaMs −13000 · best 133000', r4.isNewBest === false && g4.kind === 'missed' && g4.elapsedDeltaMs === -13000 && g4.best.survivalMs === 133000);
    equal('B10 미달 표기 −13초', formatGrowthDelta(g4.elapsedDeltaMs), '−13초');

    // B11 같은 시간 + 도달 상승 → 도달 성과 갱신
    const r5 = best.submitRun({ bossId: 'chrono', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 133000, hpLeft: 0, cycle: 2, stage: 1, reachVersion: 2 });
    const o5 = best.outcomeFromSubmit(r5, KEY);
    const g5 = asKind(compareGrowth(o5), 'improved');
    check('B11 같은 시간+도달 상승: isNewBest true · previousBest 1사이클 1단계 · timeImproved false · reachImproved true',
      r5.isNewBest === true && r5.previousBest.cycle === 1 && g5.kind === 'improved' && g5.timeImproved === false && g5.reachImproved === true && g5.elapsedDeltaMs === 0, g5);

    // B12 1ms 향상: 실제 ms 로 갱신 판정(초 표시 동일해도 동률 아님)
    const r6 = best.submitRun({ bossId: 'chrono', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 133001, hpLeft: 0, cycle: 2, stage: 1, reachVersion: 2 });
    const o6 = best.outcomeFromSubmit(r6, KEY);
    const g6 = asKind(compareGrowth(o6), 'improved');
    check('B12 1ms 향상: isNewBest true · improved · elapsedDeltaMs 1', r6.isNewBest === true && g6.kind === 'improved' && g6.elapsedDeltaMs === 1);
    equal('B13 1ms 향상 표기 +0.1초 미만(+0초 아님)', formatGrowthDelta(g6.elapsedDeltaMs), '+0.1초 미만');

    // B14 유효하지 않은 제출
    const bad = best.submitRun({ bossId: 'glitch', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 999999, hpLeft: 0, cycle: 1, stage: 1 });
    check('B14 유효하지 않은 제출: isNewBest false · previousBest null · thisRun null', bad.isNewBest === false && bad.previousBest === null && bad.thisRun === null);
    const oBad = best.outcomeFromSubmit(bad, KEY);
    check('B15 유효하지 않은 제출 outcome: previousReadable false · compareGrowth unavailable', oBad.previousReadable === false && compareGrowth(oBad).kind === 'unavailable');

    // B16~B20 reconcile — 스냅숏 보존 · 다른 탭 더 높은 기록 · 다른 탭 동률 · 읽기 전용 전이 · pending/storage 반영
    const otherHigher = fileView([mkEntry({ ms: 200000, cycle: 6, stage: 1, syncId: 'other-tab-higher' })]);
    const rec1 = best.reconcileBestOutcome(o2, otherHigher);
    check('B16 reconcile(다른 탭 더 높은 기록): isNewBest false · best 200000 · previousBest 스냅숏 102000 보존 · thisRun 보존',
      rec1.isNewBest === false && rec1.best.survivalMs === 200000 && rec1.previousBest.survivalMs === 102000 && rec1.thisRun.survivalMs === 133000);
    const rg1 = asKind(compareGrowth(rec1), 'missed');
    check('B17 철회 후 성장 주장 제거: improved 아님 · 최신 최고 기준 missed(−67000)', rg1.kind === 'missed' && rg1.elapsedDeltaMs === -67000 && rg1.best.survivalMs === 200000);
    const otherTie = fileView([mkEntry({ ms: 133000, cycle: 1, stage: 1, syncId: 'other-tab-tie' })]);
    const rec2 = best.reconcileBestOutcome(o2, otherTie);
    const rg2 = asKind(compareGrowth(rec2), 'tie');
    check('B18 reconcile(다른 탭 동률 기록): isNewBest false · tie(동률 표시, 갱신 아님)', rec2.isNewBest === false && rg2.kind === 'tie' && rg2.best.syncId === 'other-tab-tie');
    const rec3 = best.reconcileBestOutcome(o2, { ...otherHigher, readOnly: true });
    check('B19 reconcile(정상→읽기 전용): readOnly true · compareGrowth unavailable(확정 갱신 표시 금지)', rec3.readOnly === true && compareGrowth(rec3).kind === 'unavailable');
    const rec4 = best.reconcileBestOutcome(o2, { ...otherHigher, records: [o2.best as BestEntry], pendingSave: true, storage: 'memory' });
    check('B20 reconcile(저장 대기·메모리 보관): 비교 유지+실제 저장 상태 반영', rec4.pendingSave === true && rec4.storage === 'memory' && rec4.isNewBest === true && compareGrowth(rec4).kind === 'improved');
    const rec5 = best.reconcileBestOutcome(o2, fileView([mkEntry({ ms: 133000, cycle: 1, stage: 1, syncId: o2.submittedSyncId! })]));
    check('B21 reconcile(같은 판 후보 확정): isNewBest true 유지 · best syncId 일치', rec5.isNewBest === true && rec5.best.syncId === o2.submittedSyncId && compareGrowth(rec5).kind === 'improved');

    // B22 같은 키 대기 후보 대체 시에도 스냅숏은 제출 직전 탭 뷰
    const r7 = best.submitRun({ bossId: 'chrono', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 150000, hpLeft: 0, cycle: 2, stage: 1, reachVersion: 2 });
    check('B23 연속 제출: 직전 저장 최고 133001 이 previousBest', r7.previousBest.survivalMs === 133001 && r7.thisRun.survivalMs === 150000);
  }

  // B24~B27 읽기 전용(상위 스키마) · 손상 원문 · 저장소 불가
  {
    setLocks(undefined);
    const storage = new CountingStorage();
    storage.rawSet(BEST_KEY, JSON.stringify(bestFile([mkEntry({ ms: 184000, cycle: 5, stage: 3 })], { schemaVersion: 2 })));
    installStorage(storage);
    const best = await freshBest();
    const file = best.loadBestRecords();
    equal('B24 P4 상위 스키마 읽기 전용 빈 카드 문구', best.bestEmptyRecordMessage(file), '이 버전에서 확인 가능한 기록이 없습니다.');
    const writesBefore = storage.writes.filter((k) => k === BEST_KEY).length;
    const ro = best.submitRun({ bossId: 'chrono', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 200000, hpLeft: 0, cycle: 6, stage: 1, reachVersion: 2 });
    check('B25 읽기 전용 제출: isNewBest false · previousBest 184000 · thisRun null · 저장 쓰기 0', ro.isNewBest === false && ro.previousBest.survivalMs === 184000 && ro.thisRun === null
      && storage.writes.filter((k) => k === BEST_KEY).length === writesBefore);
    const oRo = best.outcomeFromSubmit(ro, KEY);
    check('B26 읽기 전용 outcome: readOnly true · previousReadable false · compareGrowth unavailable', oRo.readOnly === true && oRo.previousReadable === false && compareGrowth(oRo).kind === 'unavailable');
  }
  {
    setLocks(undefined);
    const storage = new CountingStorage();
    storage.rawSet(BEST_KEY, '{broken json');
    installStorage(storage);
    const best = await freshBest();
    const file = best.loadBestRecords();
    check('B27 손상 원문: readStatus corrupt', file.readStatus === 'corrupt');
    const r = best.submitRun({ bossId: 'chrono', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 100000, hpLeft: 0, cycle: 1, stage: 1, reachVersion: 2 });
    const o = best.outcomeFromSubmit(r, KEY);
    check('B28 손상 원문 제출: 최초 기록으로 분류하지 않는다(previousReadable false → unconfirmed) · 백업 보존',
      r.isNewBest === true && r.previousBest === null && o.previousReadable === false && compareGrowth(o).kind === 'unconfirmed' && storage.getItem(BEST_BACKUP_KEY) === '{broken json');
  }
  {
    setLocks(undefined);
    installStorage(undefined);
    const best = await freshBest();
    const file = best.loadBestRecords();
    equal('B29 저장소 불가: readStatus unavailable', file.readStatus, 'unavailable');
    const r = best.submitRun({ bossId: 'chrono', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 100000, hpLeft: 0, cycle: 1, stage: 1, reachVersion: 2 });
    const o = best.outcomeFromSubmit(r, KEY);
    check('B30 저장소 불가(메모리 보관) 제출: 비교 불가(unconfirmed) · storage memory 라벨', o.previousReadable === false && compareGrowth(o).kind === 'unconfirmed' && o.storage === 'memory' && best.bestSaveStateLabel(o) === '이 탭에만 보관 중');
  }

  // B31~B33 크로노 구 기준(v1) 저장 → 신 기준(v2) 제출 혼재(런타임)
  {
    setLocks(undefined);
    const storage = new CountingStorage();
    storage.rawSet(BEST_KEY, JSON.stringify(bestFile([mkEntry({ ms: 155000, cycle: 3, stage: 4, reachVersion: 1, syncId: 'legacy-v1' })])));
    installStorage(storage);
    const best = await freshBest();
    const r = best.submitRun({ bossId: 'chrono', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 192000, hpLeft: 0, cycle: 4, stage: 1, reachVersion: 2 });
    const o = best.outcomeFromSubmit(r, KEY);
    const g = asKind(compareGrowth(o), 'improved');
    check('B31 v1 최고 위에 v2 제출: previousBest reachVersion 1 보존 · thisRun 2 · improved · reachComparable false',
      r.isNewBest === true && o.previousBest.reachVersion === 1 && o.thisRun.reachVersion === 2 && g.kind === 'improved' && g.reachComparable === false && g.reachImproved === false, g);
    const stored = JSON.parse(storage.getItem(BEST_KEY)!).records[0];
    check('B32 저장 기록은 v2 로 교체되고 v1 도달 값은 변환되지 않음(새 키·이력 없음)', stored.reachVersion === 2 && stored.survivalMs === 192000
      && JSON.parse(storage.getItem(BEST_KEY)!).records.length === 1 && Object.keys(JSON.parse(storage.getItem(BEST_KEY)!) as object).sort().join(',') === 'records,schemaVersion,updatedAt');
    check('B33 저장 데이터에 비교·이력 필드 없음(previousBest/thisRun 비저장)', !('previousBest' in stored) && !('thisRun' in stored) && !('previousReadable' in stored) && !('history' in stored));
  }

  // ═══ C. 소스 계약 ═════════════════════════════════════════════════════════＝
  {
    const read = (path: string): string => readFileSync(join(process.cwd(), path), 'utf8');
    const bestSrc = read('src/lib/bestRecords.ts');
    const growthSrc = read('src/lib/recordsGrowth.ts');
    const resultGrowth = read('src/components/ResultGrowth.tsx');
    const pkg = read('package.json');
    const battles = ['BossBattle.tsx', 'GearKnightBattle.tsx', 'VoidBattle.tsx', 'MirrorBattle.tsx'];
    const battleSrc: Record<string, string> = Object.fromEntries(battles.map((f) => [f, read(`src/components/${f}`)]));

    check('C1 SubmitResult: previousBest·thisRun·previousReadable 반환 필드', bestSrc.includes('previousBest: BestEntry | null;\n  /** 이번 판에서 실제 비교에 사용한 정규화된 결과')
      && bestSrc.includes('thisRun: BestEntry | null;\n  /**\n   * CMD-20261225-060 P0-A') && bestSrc.includes('previousReadable: boolean;\n}'));
    check('C2 BestRecordOutcome: previousBest·thisRun·previousReadable(CMD-060: 제출 전 스냅숏 전달)', bestSrc.includes('previousBest: BestEntry | null;') && bestSrc.includes('previousReadable: boolean;')
      && bestSrc.includes('previousReadable: result.previousReadable,') && bestSrc.includes('const preSubmitReadable = file.readStatus === \'ok\' && !file.readOnly;'));
    check('C3 submitRun 모든 반환에 previousBest·thisRun·previousReadable 포함', (bestSrc.match(/return \{ file[^}]*previousBest/g) ?? []).length === 5
      && (bestSrc.match(/previousReadable: (false|preSubmitReadable)/g) ?? []).length === 5);
    check('C4 reconcileBestOutcome 은 스냅숏을 보존(...outcome)하고 isNewBest 를 최신 syncId 로만 판정',
      /export function reconcileBestOutcome\(outcome: BestRecordOutcome, file: BestRecordsFile\): BestRecordOutcome \{[\s\S]*?return \{\s*\.\.\.outcome,/.test(bestSrc)
      && bestSrc.includes("const isNewBest = outcome.submittedSyncId !== null && best !== null && best.syncId === outcome.submittedSyncId;"));
    check('C5 성장 비교 순수 함수는 isBetter 를 판정 단일 출처로 사용(갱신 알고리즘 재작성 0)',
      growthSrc.includes("import { isBetter, type BestEntry, type BestRecordOutcome } from './bestRecords';") && growthSrc.includes('return !isBetter(a, b) && !isBetter(b, a);')
      && !/survivalMs\s*[<>]=?\s*/.test(growthSrc.replace(/elapsedDeltaMs[^\n]*/g, '')));
    check('C6 recordsGrowth.ts: 저장 접근·부수효과 0(localStorage·key·쓰기·타이머·랜덤 0)', !/localStorage|IndexedDB|BEST_RECORDS_KEY|setItem|getItem|setTimeout|Date\.now|Math\.random|subscribe/.test(growthSrc));
    check('C7 신규 저장 키·스키마·저장소 0', bestSrc.includes("export const BEST_RECORDS_KEY = 'clocktower.records.best.v1';") && bestSrc.includes('export const BEST_SCHEMA_VERSION = 1;')
      && !/IndexedDB|indexedDB|history/i.test(growthSrc + resultGrowth) && !bestSrc.includes('historyKey') && (bestSrc.match(/clocktower\.[a-z.0-9]+/g) ?? []).sort().join(',') === 'clocktower.records.best.v1,clocktower.records.best.v1,clocktower.records.best.v1.backup');
    // 위 문자열 검사는 키 상수 3곳(KEY·LOCK_NAME·BACKUP)만 존재하는지 확인한다.
    check('C8 저장·업적 경로 호출 증가 0(submitRun·grantAchievement·subscribeBestRecords 횟수 불변)',
      (battleSrc['BossBattle.tsx'].match(/submitRun\(/g) ?? []).length === 1 && (battleSrc['GearKnightBattle.tsx'].match(/submitRun\(/g) ?? []).length === 1
      && (battleSrc['VoidBattle.tsx'].match(/submitRun\(/g) ?? []).length === 3 && (battleSrc['MirrorBattle.tsx'].match(/submitRun\(/g) ?? []).length === 2
      && battles.every((f) => (battleSrc[f].match(/subscribeBestRecords\(/g) ?? []).length === 1)
      && (battleSrc['BossBattle.tsx'].match(/grantAchievement\(/g) ?? []).length === 2 && (battleSrc['GearKnightBattle.tsx'].match(/grantAchievement\(/g) ?? []).length === 1
      && (battleSrc['VoidBattle.tsx'].match(/grantAchievement\(/g) ?? []).length === 1);
    check('C9 4보스 결과 화면: ResultGrowth 를 각 보스 id 로 1회 렌더(무한모드 runOutcome 블록 안)',
      battleSrc['BossBattle.tsx'].includes('<ResultGrowth bossId="chrono" outcome={runOutcome} idleClassName="text-amber-100/70" />')
      && battleSrc['GearKnightBattle.tsx'].includes('<ResultGrowth bossId="gearknight" outcome={runOutcome} idleClassName="text-amber-100/70" />')
      && battleSrc['VoidBattle.tsx'].includes('<ResultGrowth bossId="void" outcome={runOutcome} idleClassName="text-violet-100/70" />')
      && battleSrc['MirrorBattle.tsx'].includes('<ResultGrowth bossId="mirror" outcome={runOutcome} idleClassName="text-teal-100/70" />')
      && battles.every((f) => battleSrc[f].includes("import ResultGrowth from './ResultGrowth';")));
    check('C10 일반·불가능·연습·플레이테스트 경로 불변: runOutcome 은 무한모드에서만 설정',
      (battleSrc['BossBattle.tsx'].match(/setRunOutcome\(\{ \.\.\.outcomeFromSubmit/g) ?? []).length === 1
      && (battleSrc['VoidBattle.tsx'].match(/setRunOutcome\(\{ \.\.\.outcomeFromSubmit/g) ?? []).length === 1
      && battleSrc['GearKnightBattle.tsx'].includes('TEST 모드 · 기록 미저장') && battleSrc['VoidBattle.tsx'].includes('TEST 모드 · 기록 미저장')
      && battleSrc['BossBattle.tsx'].includes('연습 모드 · 기록 미저장'));
    check('C11 ResultGrowth: 기존 표기 함수(formatDuration·formatReach)만 사용(시간 문자열 직접 조립 0)·저장 완료 문구 0',
      resultGrowth.includes("import { formatDuration, formatReach } from '../game/modes';") && !/\/\s*60000|padStart/.test(resultGrowth)
      && !/저장 완료|저장되었습니다|저장되었음/.test(resultGrowth) && !/localStorage|setItem|useState|useEffect/.test(resultGrowth));
    check('C12 ResultGrowth: 최초/갱신/동률/미달/비교 불가 분기 — 제목·문구 계약 상수 사용',
      resultGrowth.includes("if (growth.kind === 'first')") && resultGrowth.includes("if (growth.kind === 'improved')")
      && resultGrowth.includes("if (growth.kind === 'tie')") && resultGrowth.includes('GROWTH_FIRST_LABEL') && resultGrowth.includes('GROWTH_FIRST_DETAIL')
      && resultGrowth.includes('GROWTH_NEW_BEST_LABEL') && resultGrowth.includes('GROWTH_TIE_LABEL') && resultGrowth.includes('도달 비교 없음')
      && resultGrowth.includes('기존 최고 대비') && resultGrowth.includes("if (growth.kind === 'unconfirmed')")
      && resultGrowth.includes('GROWTH_UNCONFIRMED_LABEL') && resultGrowth.includes('GROWTH_UNCONFIRMED_DETAIL')
      && !resultGrowth.includes("outcome.isNewBest && !outcome.readOnly ? GROWTH_NEW_BEST_LABEL"));
    check('C13 ResultGrowth: 저장 상태·읽기 전용 안내·StorageLimitNotice 는 기존 결과 화면 담당(중복 문구 0)',
      !resultGrowth.includes('BEST_RECORD_READ_ONLY_MESSAGE') && !resultGrowth.includes('StorageLimitNotice') && !resultGrowth.includes('bestSaveStateLabel')
      && battles.every((f) => battleSrc[f].includes('{bestSaveStateLabel(runOutcome)}</p>') && battleSrc[f].includes('{BEST_RECORD_READ_ONLY_MESSAGE}')));
    check('C14 결과 화면 "저장 완료/저장되었습니다" 문구 0', battles.every((f) => !/저장 완료|저장되었습니다/.test(battleSrc[f]))
      && !/저장 완료|저장되었습니다/.test(growthSrc) && !/저장 완료|저장되었습니다/.test(resultGrowth));
    check('C15 기존 결과 문구 회귀 0: "최고 기록 갱신!"·"최고 기록 "·"기존 StorageLimitNotice" 유지, 폐기 문구("이번 판이 최고!") 잔존 0',
      resultGrowth.includes('최고 기록 ${formatDuration(best.survivalMs)}') && !battles.some((f) => battleSrc[f].includes('이번 판이 최고!')));
    check('C16 GearKnight 플레이테스트 합성 outcome: 비교 불가(previousBest null·thisRun null·previousReadable false)',
      battleSrc['GearKnightBattle.tsx'].includes('readOnly: false, previousBest: null, thisRun: null, previousReadable: false, survivalMs, cycle, stage }'));
    check('C17 package.json: 신규 영구 회귀 스크립트 편입(기존 체인 보존)', pkg.includes('"test:records-growth-cmd059"') && pkg.includes('&& npm run test:records-growth-cmd059'));
    check('C18 결과 오버레이에 과도한 변경 없음: 전투 화면(canvas·아레나) 변경 0 — ResultGrowth 는 runOutcome 블록 안에서만', battles.every((f) => !battleSrc[f].includes('<ResultGrowth') || battleSrc[f].indexOf('<ResultGrowth') > battleSrc[f].indexOf('생존 {formatDuration(runOutcome.survivalMs)}')));
  }
}

try {
  await main();
} catch (error) {
  failures.push(`예외: ${String((error as Error)?.stack ?? error).slice(0, 500)}`);
}

if (failures.length > 0) {
  console.error(`✗ recordsGrowthUxCmd059 ${failures.length}건 실패 / ${passed}건 통과`);
  for (const failure of failures.slice(0, 40)) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log(`✓ recordsGrowthUxCmd059 테스트 ${passed}건 모두 통과`);
