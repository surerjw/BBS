/**
 * CMD-20261225-060 — Beta 6.5.1 릴리스 필수 보완 2건의 영구 회귀 테스트(CMD-059 RC-02·LC-04 위에 추가).
 * 실행: npm run test:records-growth-release-cmd060
 *
 * 검증 계약
 *  A. previousReadable 은 반드시 **제출 전** 상태(readStatus 'ok' && !readOnly)로 확정한다.
 *     - 손상 원문 복구·저장 성공·reconcile(제출 후 정상화)로 previousReadable 이 바뀌지 않는다.
 *     - SubmitResult 5개 반환 경로 모두 previousReadable 포함 · outcomeFromSubmit 은 재계산 없이 그대로 전달.
 *     - 유효하지 않은 제출·읽기 전용은 항상 false · 다음 제출은 제출 시점 상태를 새로 본다.
 *  B. 확인 불가한 이전 기록은 '최초 기록'·'최고 기록 갱신!' 대신 unconfirmed —
 *     제목 `이번 전투 기록` + 보조 `기존 기록과 비교할 수 없습니다.` (정상 확인 기록 갱신 문구는 유지).
 *  C. 소스 계약: ResultGrowth 는 unconfirmed 에서만 새 두 문구를 쓰고 unavailable(읽기 전용·유효하지 않은 제출)에는
 *     '최고 기록 갱신!' 을 표시하지 않으며, 저장 JSON 에 스냅숏 필드가 들어가지 않는다.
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
  getBestRecordsSubscriberCount: () => number;
};
type GrowthModule = {
  compareGrowth: (o: GrowthOutcomeInput) => GrowthComparison;
  GROWTH_UNCONFIRMED_LABEL: string;
  GROWTH_UNCONFIRMED_DETAIL: string;
  GROWTH_FIRST_LABEL: string;
  GROWTH_NEW_BEST_LABEL: string;
  GROWTH_TIE_LABEL: string;
};
function asKind<K extends GrowthComparison['kind']>(g: GrowthComparison, kind: K): Extract<GrowthComparison, { kind: K }> {
  if (g.kind !== kind) throw new Error(`expected growth kind ${kind}, got ${g.kind}`);
  return g as Extract<GrowthComparison, { kind: K }>;
}
async function waitFor(cond: () => boolean, timeoutMs = 1500): Promise<boolean> {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    if (cond()) return true;
    await new Promise((r) => setTimeout(r, 5));
  }
  return cond();
}

async function main(): Promise<void> {
  execFileSync(join(process.cwd(), 'node_modules', '.bin', 'esbuild'), [
    'src/lib/bestRecords.ts', '--bundle', '--platform=node', '--format=esm', '--outfile=.tmp-test/cmd060Best.mjs', '--log-level=error',
  ], { cwd: process.cwd(), stdio: 'pipe' });
  execFileSync(join(process.cwd(), 'node_modules', '.bin', 'esbuild'), [
    'src/lib/recordsGrowth.ts', '--bundle', '--platform=node', '--format=esm', '--outfile=.tmp-test/cmd060Growth.mjs', '--log-level=error',
  ], { cwd: process.cwd(), stdio: 'pipe' });
  const bestUrl = pathToFileURL(join(process.cwd(), '.tmp-test/cmd060Best.mjs')).href;
  const growthUrl = pathToFileURL(join(process.cwd(), '.tmp-test/cmd060Growth.mjs')).href;
  let seq = 0;
  const freshBest = async (): Promise<BestModule> => { seq += 1; return import(`${bestUrl}?case=${seq}`) as Promise<BestModule>; };
  const growth = await import(growthUrl) as GrowthModule;
  const compareGrowth = growth.compareGrowth;

  // ═══ A. previousReadable — 제출 전 스냅숏 ══════════════════════════════════
  // A1~A3 Web Locks 경로: 손상 원문 → 제출(복구) → 커밋 후 파일 정상화 → reconcile 해도 previousReadable 불변
  {
    const storage = new CountingStorage();
    storage.rawSet(BEST_KEY, '{broken json');
    installStorage(storage);
    // 락 안에서 콜백을 즉시 실행하는 모의 Web Locks(지원 환경 경로).
    const fakeLocks = {
      request: (_name: string, _opts: unknown, cb: () => unknown) => Promise.resolve(cb()),
    };
    setLocks(fakeLocks);
    const best = await freshBest();
    const r = best.submitRun({ bossId: 'chrono', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 133000, hpLeft: 0, cycle: 1, stage: 2, reachVersion: 2 });
    check('A1 손상 원문(Web Locks) 제출: isNewBest true·previousBest null·previousReadable false·thisRun 133000',
      r.isNewBest === true && r.previousBest === null && r.previousReadable === false && r.thisRun?.survivalMs === 133000, r);
    const o = best.outcomeFromSubmit(r, KEY);
    check('A2 outcome: previousReadable false · compareGrowth unconfirmed(최초 기록·갱신 아님)', o.previousReadable === false && compareGrowth(o).kind === 'unconfirmed');
    // 커밋 완료 → 저장 원문이 정상 JSON 으로 복구(readStatus 'ok')
    const committed = await waitFor(() => {
      const raw = storage.getItem(BEST_KEY);
      try { return !!raw && JSON.parse(raw).records?.[0]?.survivalMs === 133000; } catch { return false; }
    });
    const latest = best.loadBestRecords();
    check('A3 제출 후 저장 정상화: 저장 133000·readStatus ok·백업 보존', committed === true && latest.readStatus === 'ok' && latest.records[0]?.survivalMs === 133000
      && storage.getItem(BEST_BACKUP_KEY) === '{broken json', { committed, rs: latest.readStatus, rec: latest.records[0] });

    // A4~A6 제출 후 정상화된 파일로 reconcile 해도 previousReadable·분류 불변
    const rec = best.reconcileBestOutcome(o, { ...latest, pendingSave: false });
    check('A4 reconcile(제출 후 정상 파일): previousReadable false 유지(재계산 0)', rec.previousReadable === false && rec.isNewBest === true);
    check('A5 reconcile 후에도 unconfirmed — "최고 기록 갱신!" 아님', compareGrowth(rec).kind === 'unconfirmed' && compareGrowth(rec).kind !== 'improved');
    const recRo = best.reconcileBestOutcome(o, { ...latest, readOnly: true });
    check('A6 reconcile(읽기 전용 전이): readOnly 우선 unavailable · previousReadable 스냅숏 false 유지', recRo.readOnly === true && recRo.previousReadable === false && compareGrowth(recRo).kind === 'unavailable');

    // A7 다음 제출은 제출 시점 상태를 새로 본다(이제 정상 조회 'ok' → previousReadable true)
    const r2 = best.submitRun({ bossId: 'chrono', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 150000, hpLeft: 0, cycle: 2, stage: 1, reachVersion: 2 });
    const o2 = best.outcomeFromSubmit(r2, KEY);
    const g2 = asKind(compareGrowth(o2), 'improved');
    check('A7 정상화 이후 새 제출: previousReadable true·previousBest 133000 스냅숏·improved +17초', r2.previousReadable === true && r2.previousBest?.survivalMs === 133000
      && g2.kind === 'improved' && g2.elapsedDeltaMs === 17000, g2);
    await waitFor(() => { try { return JSON.parse(storage.getItem(BEST_KEY) ?? '{}').records?.[0]?.survivalMs === 150000; } catch { return false; } });
  }

  // A8~A10 미지원(레거시 동기) 경로: 손상 원문 제출 → 반환 파일은 여전히 corrupt, 정상 파일로 reconcile 해도 불변
  {
    setLocks(undefined);
    const storage = new CountingStorage();
    storage.rawSet(BEST_KEY, '{broken json');
    installStorage(storage);
    const best = await freshBest();
    const r = best.submitRun({ bossId: 'chrono', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 100000, hpLeft: 0, cycle: 1, stage: 1, reachVersion: 2 });
    const o = best.outcomeFromSubmit(r, KEY);
    check('A8 손상 원문(레거시) 제출: previousReadable false · 파일 readStatus corrupt · unconfirmed',
      r.previousReadable === false && o.previousReadable === false && r.file.readStatus === 'corrupt' && compareGrowth(o).kind === 'unconfirmed', { rs: r.file.readStatus });
    const normalized = fileView([mkEntry({ ms: 100000, cycle: 1, stage: 1, syncId: r.best?.syncId ?? 'x' })], { readStatus: 'ok' });
    const rec = best.reconcileBestOutcome(o, normalized);
    check('A9 정상화 파일로 reconcile: previousReadable false 유지·unconfirmed 유지', rec.previousReadable === false && compareGrowth(rec).kind === 'unconfirmed' && rec.isNewBest === true);
    const r2 = best.submitRun({ bossId: 'chrono', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 120000, hpLeft: 0, cycle: 1, stage: 1, reachVersion: 2 });
    const o2 = best.outcomeFromSubmit(r2, KEY);
    check('A10 레거시 경로: 첫 제출이 저장 원문을 정상화했으므로 다음 제출은 제출 시점 상태(ok)를 새로 본다 → previousReadable true·improved +20초',
      r2.previousReadable === true && r2.previousBest?.survivalMs === 100000 && compareGrowth(o2).kind === 'improved' && o2.previousReadable === true);
  }

  // A11~A14 저장소 불가·읽기 전용·유효하지 않은 제출·정상 최초
  {
    setLocks(undefined);
    installStorage(undefined);
    const best = await freshBest();
    const r = best.submitRun({ bossId: 'chrono', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 100000, hpLeft: 0, cycle: 1, stage: 1, reachVersion: 2 });
    const o = best.outcomeFromSubmit(r, KEY);
    check('A11 저장소 불가(메모리 보관): previousReadable false · storage memory · unconfirmed', r.previousReadable === false && o.previousReadable === false
      && o.storage === 'memory' && compareGrowth(o).kind === 'unconfirmed');
  }
  {
    setLocks(undefined);
    const storage = new CountingStorage();
    storage.rawSet(BEST_KEY, JSON.stringify(bestFile([mkEntry({ ms: 184000, cycle: 5, stage: 3 })], { schemaVersion: 2 })));
    installStorage(storage);
    const best = await freshBest();
    const r = best.submitRun({ bossId: 'chrono', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 200000, hpLeft: 0, cycle: 6, stage: 1, reachVersion: 2 });
    const o = best.outcomeFromSubmit(r, KEY);
    check('A12 읽기 전용(상위 스키마): previousReadable false·thisRun null·unavailable(최초/갱신 표시 0)', r.previousReadable === false && o.previousReadable === false
      && o.readOnly === true && o.thisRun === null && compareGrowth(o).kind === 'unavailable');
  }
  {
    setLocks(undefined);
    installStorage(new MemoryStorage());
    const best = await freshBest();
    const bad = best.submitRun({ bossId: 'glitch', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 999999, hpLeft: 0, cycle: 1, stage: 1 });
    const oBad = best.outcomeFromSubmit(bad, KEY);
    check('A13 유효하지 않은 제출: previousReadable false·thisRun null·unavailable', bad.previousReadable === false && oBad.previousReadable === false
      && oBad.thisRun === null && compareGrowth(oBad).kind === 'unavailable');
    const r1 = best.submitRun({ bossId: 'chrono', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 102000, hpLeft: 0, cycle: 1, stage: 1, reachVersion: 2 });
    const o1 = best.outcomeFromSubmit(r1, KEY);
    check('A14 정상 빈 저장소 최초 제출: previousReadable true·previousBest null·first', r1.previousReadable === true && o1.previousReadable === true
      && o1.previousBest === null && compareGrowth(o1).kind === 'first');
    const rTie = best.submitRun({ bossId: 'chrono', mode: 'endless', difficulty: 'impossible', outcome: 'defeat', survivalMs: 102000, hpLeft: 0, cycle: 1, stage: 1, reachVersion: 2 });
    check('A15 동률(미갱신) 반환도 previousReadable 포함(true)·tie', rTie.isNewBest === false && rTie.previousReadable === true
      && compareGrowth(best.outcomeFromSubmit(rTie, KEY)).kind === 'tie');
  }

  // ═══ B. unconfirmed 문구 계약 ═══════════════════════════════════════════════
  {
    equal('B1 제목 계약: 이번 전투 기록', growth.GROWTH_UNCONFIRMED_LABEL, '이번 전투 기록');
    equal('B2 보조 계약: 기존 기록과 비교할 수 없습니다.', growth.GROWTH_UNCONFIRMED_DETAIL, '기존 기록과 비교할 수 없습니다.');
    equal('B3 기존 갱신 문구 보존', growth.GROWTH_NEW_BEST_LABEL, '최고 기록 갱신!');
    equal('B4 최초 문구 보존', growth.GROWTH_FIRST_LABEL, '최초 기록');
    equal('B5 동률 문구 보존', growth.GROWTH_TIE_LABEL, '이번 기록은 최고와 동률입니다.');
    const cur = mkEntry({ ms: 192000, cycle: 5, stage: 3 });
    const gUn = asKind(compareGrowth({ previousReadable: false, readOnly: false, previousBest: null, thisRun: cur, isNewBest: true, best: cur }), 'unconfirmed');
    check('B6 확인 불가(previousReadable false·isNewBest true): unconfirmed — first/improved/tie/missed 아님', gUn.kind === 'unconfirmed' && gUn.thisRun.survivalMs === 192000);
    check('B7 previousReadable false + best 존재(방어): 최신 기록으로 missed/동률 재분류하지 않고 unconfirmed 유지',
      compareGrowth({ previousReadable: false, readOnly: false, previousBest: null, thisRun: cur, isNewBest: false, best: mkEntry({ ms: 200000 }) }).kind === 'unconfirmed');
    check('B8 previousReadable true + 정상 갱신은 기존 improved 유지', (() => {
      const g = compareGrowth({ previousReadable: true, readOnly: false, previousBest: mkEntry({ ms: 161000, cycle: 4, stage: 3 }), thisRun: cur, isNewBest: true, best: cur });
      return g.kind === 'improved' && g.elapsedDeltaMs === 31000;
    })());
    check('B9 previousReadable true + 정상 최초는 first 유지', compareGrowth({ previousReadable: true, readOnly: false, previousBest: null, thisRun: cur, isNewBest: true, best: cur }).kind === 'first');
    check('B10 읽기 전용은 previousReadable true 여도 unavailable(기존 계약 유지)',
      compareGrowth({ previousReadable: true, readOnly: true, previousBest: null, thisRun: cur, isNewBest: false, best: null }).kind === 'unavailable');
    check('B11 thisRun null 은 previousReadable true 여도 unavailable', compareGrowth({ previousReadable: true, readOnly: false, previousBest: null, thisRun: null, isNewBest: false, best: null }).kind === 'unavailable');
  }

  // ═══ C. 소스 계약 ═════════════════════════════════════════════════════════════
  {
    const read = (path: string): string => readFileSync(join(process.cwd(), path), 'utf8');
    const bestSrc = read('src/lib/bestRecords.ts');
    const growthSrc = read('src/lib/recordsGrowth.ts');
    const resultGrowth = read('src/components/ResultGrowth.tsx');
    const pkg = read('package.json');
    const outcomeFn = bestSrc.slice(bestSrc.indexOf('export function outcomeFromSubmit'), bestSrc.indexOf('export function reconcileBestOutcome'));
    const submitFn = bestSrc.slice(bestSrc.indexOf('export function submitRun'), bestSrc.indexOf('export function markSynced'));
    check('C1 submitRun: 제출 전 상태로 preSubmitReadable 확정(readStatus ok && !readOnly)', submitFn.includes("const preSubmitReadable = file.readStatus === 'ok' && !file.readOnly;")
      && submitFn.indexOf('const preSubmitReadable') < submitFn.indexOf('if (file.readOnly)'));
    check('C2 submitRun 5개 반환 모두 previousReadable 포함(유효하지 않음·읽기 전용 false · 나머지 preSubmitReadable)',
      (submitFn.match(/return \{ file[^}]*previousReadable/g) ?? []).length === 5
      && (submitFn.match(/previousReadable: false/g) ?? []).length === 2
      && (submitFn.match(/previousReadable: preSubmitReadable/g) ?? []).length === 3);
    check('C3 outcomeFromSubmit: previousReadable 재계산 0(result.previousReadable 그대로 · result.file.readStatus 미참조)',
      outcomeFn.includes('previousReadable: result.previousReadable,') && !outcomeFn.includes('readStatus'));
    check('C4 reconcileBestOutcome: 스냅숏 보존(...outcome) — previousReadable 재기록 0', /export function reconcileBestOutcome\(outcome: BestRecordOutcome, file: BestRecordsFile\): BestRecordOutcome \{[\s\S]*?return \{\s*\.\.\.outcome,/.test(bestSrc)
      && !/previousReadable:/.test(bestSrc.slice(bestSrc.indexOf('export function reconcileBestOutcome'))));
    check('C5 recordsGrowth: unavailable(읽기 전용·thisRun null) → unconfirmed(previousReadable false) → 나머지 순서',
      growthSrc.includes("if (outcome.readOnly || !thisRun) return { kind: 'unavailable' };")
      && growthSrc.includes("if (!outcome.previousReadable) return { kind: 'unconfirmed', thisRun };")
      && growthSrc.indexOf("kind: 'unavailable'") < growthSrc.indexOf("kind: 'unconfirmed'"));
    check('C6 recordsGrowth: unconfirmed 는 thisRun 만 보유(갱신·성장 수치 필드 없음)', growthSrc.includes("| { kind: 'unconfirmed'; thisRun: BestEntry }"));
    check('C7 ResultGrowth: unconfirmed 분기에서 제목·보조 상수 렌더', resultGrowth.includes("if (growth.kind === 'unconfirmed')")
      && resultGrowth.includes('{GROWTH_UNCONFIRMED_LABEL}') && resultGrowth.includes('{GROWTH_UNCONFIRMED_DETAIL}'));
    check('C8 ResultGrowth: unavailable(읽기 전용·유효하지 않은 제출) 분기에 최고 기록 갱신 문구 0', (() => {
      const start = resultGrowth.indexOf("if (growth.kind === 'unavailable')");
      const end = resultGrowth.indexOf("if (growth.kind === 'unconfirmed')");
      const block = resultGrowth.slice(start, end);
      return start > 0 && end > start && !block.includes('GROWTH_NEW_BEST_LABEL') && block.includes('bestRecordLine(bossId, outcome.best)');
    })());
    check('C9 ResultGrowth: 최고 기록 갱신 문구는 improved 분기에서만 사용', (resultGrowth.match(/GROWTH_NEW_BEST_LABEL/g) ?? []).length === 2 /* import + improved 렌더 1곳 */
      && resultGrowth.indexOf('{GROWTH_NEW_BEST_LABEL}') > resultGrowth.indexOf("if (growth.kind === 'improved')"));
    check('C10 새 문구는 ResultGrowth 에서만(전투 컴포넌트 하드코딩 0)', ['BossBattle.tsx', 'GearKnightBattle.tsx', 'VoidBattle.tsx', 'MirrorBattle.tsx']
      .every((f) => !read(`src/components/${f}`).includes('기존 기록과 비교할 수 없습니다')));
    check('C11 저장 JSON 스냅숏 필드 0(previousReadable 은 저장하지 않는다 — 저장 객체 리터럴은 schemaVersion·updatedAt·records 만)',
      (bestSrc.match(/JSON\.stringify\(\{\s*schemaVersion: [^}]*records: [^}]*\}\)/g) ?? []).every((s) => !s.includes('previous') && !s.includes('thisRun')));
    check('C12 package.json 에 신규 영구 회귀 스크립트 편입(기존 체인 보존)', pkg.includes('"test:records-growth-release-cmd060"')
      && pkg.includes('&& npm run test:records-growth-release-cmd060"'));
  }
}

try {
  await main();
} catch (error) {
  failures.push(`예외: ${String((error as Error)?.stack ?? error).slice(0, 500)}`);
}

if (failures.length > 0) {
  console.error(`✗ recordsGrowthReleaseCmd060 ${failures.length}건 실패 / ${passed}건 통과`);
  for (const failure of failures.slice(0, 40)) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log(`✓ recordsGrowthReleaseCmd060 테스트 ${passed}건 모두 통과`);
