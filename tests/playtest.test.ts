/**
 * 테스트 진입(?playtest=8|10|12) 회귀 테스트 — Gear Knight 8·10·12사이클 관찰 모드.
 *
 * 실행: npm run test:playtest
 *
 * 검증 범위 (게임 규칙·수치 무변경, 테스트 진입 경로만)
 * - URL 파싱 계약: `8`·`10`·`12` 문자열만 통과, 그 밖의 값·파라미터 없음은 `null`.
 * - 통과한 기술서가 무한모드 엔진 경로(보스 gearknight·mode endless·difficulty impossible)를 쓰는지.
 * - 시작 사이클이 실제 8·10·12의 표 행을 쓰는지(`endlessSequence`·`endlessMods`·`endlessCycleRow`).
 * - 13+ 상한을 넘기는 값이 애초에 들어올 수 없다는 것(허용 목록 고정).
 *
 * 주의: 이 테스트는 브라우저에서의 기록·업적 차단(localStorage·Supabase 쓰기 0)을 증명하지 않는다.
 * 그 검증은 Playwright 실측(`docs/PLAYTEST_ENTRY_QA.md`)이 맡는다.
 */
import { parsePlaytestCycle, parsePlaytestLaunch, GEAR_PLAYTEST_CYCLES } from '../src/game/playtest';
import { endlessCycleRow, endlessMods, endlessSequence } from '../src/game/gearKnightCurve';
import { modeRules } from '../src/game/modes';
import { VOID_RAMPAGE_DURATION, VOID_RAMPAGE_PHASES, VOID_RAMPAGE_STARTS, VOID_RAMPAGE_WARNING } from '../src/game/voidBoss';

let passed = 0;
const failures: string[] = [];

function check(name: string, condition: boolean, detail?: unknown): void {
  if (condition) {
    passed += 1;
    return;
  }
  failures.push(`${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail)}`}`);
}

function eq<T>(name: string, actual: T, expected: T): void {
  check(name, actual === expected, { actual, expected });
}

/* ───────────────────────── 1. 허용 목록 ───────────────────────── */

eq('허용 사이클은 8·10·12 셋뿐', GEAR_PLAYTEST_CYCLES.join(','), '8,10,12');
check('허용 목록은 읽기 전용 상수로 고정', Array.isArray(GEAR_PLAYTEST_CYCLES));

/* ───────────────────────── 2. 값 파싱 ───────────────────────── */

for (const cycle of GEAR_PLAYTEST_CYCLES) {
  eq(`'${cycle}'은 ${cycle}사이클로 해석`, parsePlaytestCycle(String(cycle)), cycle);
}

const rejected = ['9', '11', '13', '0', '7', '08', '+8', '8.0', '8 ', ' 8', 'abc', '', 'null', 'NaN'];
for (const raw of rejected) {
  eq(`'${raw}'은 거부`, parsePlaytestCycle(raw), null);
}
eq('파라미터 없음(null)은 거부', parsePlaytestCycle(null), null);

/* ───────────────────────── 3. 기술서 구성 ───────────────────────── */

for (const cycle of GEAR_PLAYTEST_CYCLES) {
  const launch = parsePlaytestLaunch(`?playtest=${cycle}`);
  check(`?playtest=${cycle}는 launch를 만든다`, launch !== null);
  if (!launch) continue;
  eq(`?playtest=${cycle} 보스`, launch.bossId, 'gearknight');
  eq(`?playtest=${cycle} 모드`, launch.mode, 'endless');
  eq(`?playtest=${cycle} 난이도`, launch.difficulty, 'impossible');
  eq(`?playtest=${cycle} kind`, launch.playtest?.kind, 'gearknight-cycle');
  eq(`?playtest=${cycle} 시작 사이클`, launch.playtest?.startCycle, cycle);
  check(`?playtest=${cycle}는 연습 설정을 싣지 않는다`, launch.practice === undefined);
}

/* ───────────────────────── 4. 거부 경로 ───────────────────────── */

const rejectedSearches = [
  '',
  '?',
  '?foo=1',
  '?playtest=',
  '?playtest=9',
  '?playtest=13',
  '?playtest=08',
  '?playtest=8&playtest=9',
  '?test=8',
  '?playtest=eight',
];
for (const search of rejectedSearches) {
  eq(`'${search}'는 테스트 진입 아님`, parsePlaytestLaunch(search), null);
}

check('다른 파라미터가 함께 있어도 허용값은 통과', parsePlaytestLaunch('?utm=qa&playtest=10')?.playtest?.startCycle === 10);

/* ───────────────────────── 5-b. Void 폭주 테스트 진입 ───────────────────────── */

for (const raw of ['Rampage', 'RAMPAGE', 'rampage ', ' rampage', 'rampage=1', 'rampage2', '폭주']) {
  eq(`'${raw}'는 폭주 진입이 아님`, parsePlaytestLaunch(`?playtest=${encodeURIComponent(raw)}`), null);
}

{
  const launch = parsePlaytestLaunch('?playtest=rampage');
  check('?playtest=rampage는 launch를 만든다', launch !== null);
  if (launch) {
    eq('폭주 테스트 보스', launch.bossId, 'void');
    eq('폭주 테스트 모드', launch.mode, 'impossible');
    eq('폭주 테스트 난이도', launch.difficulty, 'impossible');
    eq('폭주 테스트 kind', launch.playtest?.kind, 'void-rampage');
    check('폭주 테스트는 시작 사이클을 싣지 않는다', !('startCycle' in (launch.playtest ?? {})));
  }
  eq('중복 rampage 파라미터는 거부', parsePlaytestLaunch('?playtest=rampage&playtest=rampage'), null);
  eq('rampage와 숫자를 섞으면 거부', parsePlaytestLaunch('?playtest=rampage&playtest=8'), null);
}

{
  // 폭주 시간표는 엔진 상수를 그대로 쓴다(테스트 진입이 새 시간표를 만들지 않는다).
  eq('폭주 예고 120f(2.0초)', VOID_RAMPAGE_WARNING, 120);
  eq('폭주 구간 5개', VOID_RAMPAGE_PHASES.length, 5);
  eq('폭주 공격 1,374f(22.9초)', VOID_RAMPAGE_DURATION, 1374);
  eq('폭주 1구간 240f(짧고 밀착)', VOID_RAMPAGE_PHASES[0].duration, 240);
  eq('폭주 2구간 360f(길고 광범위)', VOID_RAMPAGE_PHASES[1].duration, 360);
  eq('폭주 3구간은 압축 414f', VOID_RAMPAGE_PHASES[2].duration, 414);
  check('구간 시작 프레임이 누적합과 일치', VOID_RAMPAGE_STARTS[0] === 0 && VOID_RAMPAGE_STARTS[1] === 240 && VOID_RAMPAGE_STARTS[2] === 600);
  eq('불가능 난이도 규칙은 기록 대상 battle(컴포넌트가 차단)', modeRules('void', 'impossible').recordTarget, 'battle');
}

/* ───────────────────────── 5. 엔진 경로가 무한모드와 같다 ───────────────────────── */

const rules = modeRules('gearknight', 'endless');
eq('무한모드 recordTarget은 best(테스트 진입은 컴포넌트에서 차단)', rules.recordTarget, 'best');
eq('무한모드 승리 없음', rules.canVictory, false);
eq('무한모드 반격 없음(기어)', rules.hasCounter, false);

for (const cycle of GEAR_PLAYTEST_CYCLES) {
  const row = endlessCycleRow(cycle);
  const seq = endlessSequence(1, cycle);
  check(`${cycle}-1 구성이 비어 있지 않다`, seq.length > 0, seq);
  check(`${cycle}-1 모든 패턴이 기본 4종`, seq.every((k) => ['throw', 'rotor', 'slash', 'chain'].includes(k)), seq);
  const mods = endlessMods(cycle, seq);
  check(`${cycle} 모드 배율이 계산된다`, Number.isFinite(mods.speedScale ?? 1));
  check(`${cycle} 공격 창이 1사이클보다 길다`, row.attackDuration > endlessCycleRow(1).attackDuration, {
    cycle,
    attackDuration: row.attackDuration,
    cycle1: endlessCycleRow(1).attackDuration,
  });
}

check(
  '8·10·12는 서로 다른 표 행(라벨·전환 대기)을 쓴다',
  new Set(GEAR_PLAYTEST_CYCLES.map((cycle) => `${endlessCycleRow(cycle).label}/${endlessCycleRow(cycle).transitionMs}`)).size === 3,
  GEAR_PLAYTEST_CYCLES.map((cycle) => ({ cycle, row: endlessCycleRow(cycle) })),
);

/* ───────────────────────── 결과 ───────────────────────── */

if (failures.length > 0) {
  console.log(`\n❌ 테스트 진입 회귀 실패 ${failures.length}건 / 통과 ${passed}건`);
  for (const failure of failures) console.log(`  - ${failure}`);
  process.exit(1);
}
console.log(`✅ 테스트 진입(?playtest) 회귀 통과 ${passed}건`);
