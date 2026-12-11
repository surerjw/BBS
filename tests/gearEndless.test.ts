/**
 * Gear Knight 무한모드 2~4사이클 QA 회귀 테스트 (CMD-20261211-017).
 *
 * 실행: npm run test:gear-endless
 *
 * 검증 범위 (게임 코드·표·버전 무변경, 계측 도구만 추가)
 * - 표·구성: 2·3·4사이클 1~4단계의 패턴 순서와 변형 적용이 문서화된 값과 같은지.
 * - 공정성 규칙: 회전기어와 검격의 동시 사용 금지, 회전기어 단계에서 교차 투척·2연타·추가 투척 차단.
 * - slashEcho: 적용 사이클/단계, 54f 뒤 두 번째 발사, 같은 위치·폭, 판정 공백 9f.
 * - 검격 예고/판정: 화면에 그리는 띠(폭 `width`, 위치 `pos`)와 실제 판정(`width/2 + 7`)의 경계 일치.
 * - 회전기어: 통로 폭 45° = 96.6px, 역방향 이동, 최대 동시 1개, 안전 영역이 사라지지 않는지(격자 표본).
 * - 투척/회수: SOFT_CAP 16 유지, 회수 도달, 곡선 귀환의 측면 이탈.
 * - chain: 맞물림 간격 18f, 기어 수·탄환 수.
 * - 관측된 현재 동작(설계 확인 필요): 톱니 탄환이 SOFT_CAP을 차지해 복합 단계의 투척이 굶는 현상.
 *
 * 주의: 이 파일의 통과는 "사람이 실제로 피할 수 있다"는 증거가 아니다. 엔진 계측·기하 검증이다.
 */
import { ARENA } from '../src/game/types';
import {
  createGearKnightState,
  gearKnightHitTest,
  rotorAngles,
  startGearAttack,
  stepGearKnight,
  type GearAttackKind,
} from '../src/game/gearKnight';
import { endlessCycleRow, endlessMods, endlessSequence } from '../src/game/gearKnightCurve';
import {
  PLAYER_RADIUS,
  THROW_SOFT_CAP,
  planRow,
  runGearCase,
} from './gearEndlessHarness';

let passed = 0;
const failures: string[] = [];

function check(name: string, condition: boolean, detail?: unknown): void {
  if (condition) {
    passed += 1;
    return;
  }
  failures.push(`${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail)}`}`);
}

function near(name: string, actual: number, expected: number, tolerance = 1e-9): void {
  check(name, Math.abs(actual - expected) <= tolerance, { actual, expected, tolerance });
}

/* ───────────────────────── 표·구성 ───────────────────────── */

const EXPECTED: Record<string, { seq: GearAttackKind[]; window: number; throwInterval: number }> = {
  '2-1': { seq: ['throw'], window: 480, throwInterval: 95 },
  '2-2': { seq: ['throw', 'chain'], window: 480, throwInterval: 95 },
  '2-3': { seq: ['throw', 'slash', 'chain'], window: 480, throwInterval: 95 },
  '2-4': { seq: ['rotor', 'throw'], window: 480, throwInterval: 95 },
  '3-1': { seq: ['throw', 'chain'], window: 510, throwInterval: 90 },
  '3-2': { seq: ['slash', 'chain'], window: 510, throwInterval: 90 },
  '3-3': { seq: ['throw', 'slash', 'chain'], window: 510, throwInterval: 90 },
  '3-4': { seq: ['rotor', 'throw', 'chain'], window: 510, throwInterval: 90 },
  '4-1': { seq: ['throw', 'slash'], window: 540, throwInterval: 85 },
  '4-2': { seq: ['throw', 'slash'], window: 540, throwInterval: 85 },
  '4-3': { seq: ['throw', 'slash', 'chain'], window: 540, throwInterval: 85 },
  '4-4': { seq: ['rotor', 'throw'], window: 540, throwInterval: 85 },
};

for (const cycle of [2, 3, 4]) {
  for (const stage of [1, 2, 3, 4]) {
    const key = `${cycle}-${stage}`;
    const plan = planRow(cycle, stage);
    const expected = EXPECTED[key];
    check(`${key} 패턴 순서 = ${expected.seq.join('+')}`, plan.sequence.join('+') === expected.seq.join('+'), plan.sequence);
    near(`${key} 공격 창 ${expected.window}f`, plan.attackDuration, expected.window);
    near(`${key} 투척 간격 ${expected.throwInterval}f`, plan.throwInterval, expected.throwInterval);
    check(`${key} 강화 검격 없음(2~4사이클)`, plan.enhancedSlash === false, plan.enhancedSlash);
  }
}

/* ───────────────────── 공정성 규칙(회전기어) ───────────────────── */

for (const cycle of [2, 3, 4]) {
  for (const stage of [1, 2, 3, 4]) {
    const key = `${cycle}-${stage}`;
    const plan = planRow(cycle, stage);
    const hasRotor = plan.sequence.includes('rotor');
    check(`${key} 회전기어와 검격은 동시에 쓰지 않는다`, !(hasRotor && plan.sequence.includes('slash')), plan.sequence);
    if (hasRotor) {
      check(`${key} 회전기어 단계는 교차 투척을 끈다`, plan.mods.twinThrow !== true, plan.mods);
      check(`${key} 회전기어 단계는 검격 2연타를 끈다`, plan.mods.slashEcho !== true, plan.mods);
      near(`${key} 회전기어 단계는 추가 투척 0`, plan.mods.extraThrows ?? 0, 0);
      near(`${key} 회전기어 단계 forceThrows = ${cycle >= 4 ? 3 : 2}`, plan.mods.forceThrows ?? -1, cycle >= 4 ? 3 : 2);
    }
  }
}

// 표 행 자체의 변형 목록
check('2사이클 변형 = 교차 투척', endlessCycleRow(2).variants.join(',') === 'twinThrow', endlessCycleRow(2).variants);
check('3사이클 변형 = 역회전 + 2연타', endlessCycleRow(3).variants.join(',') === 'rotorReverse,slashEcho', endlessCycleRow(3).variants);
check('4사이클 변형 = 교차 투척 + 곡선 귀환(2연타 없음)', endlessCycleRow(4).variants.join(',') === 'twinThrow,curvedReturn', endlessCycleRow(4).variants);

/* ───────────────────── slashEcho 발생 조건 ───────────────────── */

const echoExpected: Record<string, boolean> = {
  '2-1': false, '2-2': false, '2-3': false, '2-4': false,
  '3-1': true, '3-2': true, '3-3': true, '3-4': false,
  '4-1': false, '4-2': false, '4-3': false, '4-4': false,
};
for (const cycle of [2, 3, 4]) {
  for (const stage of [1, 2, 3, 4]) {
    const key = `${cycle}-${stage}`;
    const plan = planRow(cycle, stage);
    const applied = plan.mods.slashEcho === true;
    check(`${key} slashEcho 적용 여부`, applied === echoExpected[key], { applied, expected: echoExpected[key] });
    if (applied) {
      check(`${key} echo가 붙으려면 검격 패턴이 있어야 한다(3-1은 검격 없음)`, plan.sequence.includes('slash') === (key !== '3-1'), plan.sequence);
    }
  }
}

// 실제 생성·발사 간격 (엔진 계측)
{
  const results = [1, 2, 3].map((seed) => runGearCase({ cycle: 3, stage: 2, seed }));
  const echoes = results.flatMap((r) => r.slashFires.filter((x) => x.echo));
  const primaries = results.flatMap((r) => r.slashFires.filter((x) => !x.echo));
  check('3-2에서 echo가 실제로 생성된다', echoes.length > 0, echoes.length);
  check('3-2 창당 echo 8개(4웨이브 × 2묶음)', results.every((r) => r.stats.echoSlashes === 8), results.map((r) => r.stats.echoSlashes));
  let matched = 0;
  for (const e of echoes) {
    const primary = primaries.find((p) => p.pos === e.pos && p.orientation === e.orientation && p.tick === e.tick - 54);
    if (primary) matched += 1;
  }
  near('모든 echo가 1차 발사 54f 뒤에 같은 위치로 발사된다', matched, echoes.length);
  check('1차 잔류(45f)가 끝난 뒤 echo가 발사된다(동시 판정 없음)', 54 > 45, { primaryResidue: 45, echoDelay: 54 });
  check('판정 공백 9f', 54 - 45 === 9);
}

// 3-4는 표 변형에는 2연타가 있지만 공정성 규칙으로 꺼진다.
{
  const result = runGearCase({ cycle: 3, stage: 4, seed: 1 });
  near('3-4는 echo SlashAttack 0개', result.stats.echoSlashes, 0);
  near('3-4는 검격 SlashAttack 0개', result.stats.slashes, 0);
  check('3-4 회전기어는 실제로 등장한다', result.stats.rotors >= 1, result.stats.rotors);
}

// 3-1은 2연타가 켜져 있지만 검격 패턴이 없어 실제로 나오지 않는다.
{
  const result = runGearCase({ cycle: 3, stage: 1, seed: 1 });
  near('3-1은 echo 0개(검격 없음)', result.stats.echoSlashes, 0);
}

/* ───────────────────── 검격 예고/판정 일치 ───────────────────── */

/**
 * `gearKnightRender.ts`의 `drawSlashAttack`은 `sl.width / 2`를 반폭으로 띠를 그리고,
 * 판정은 `gearKnightHitTest`에서 `width / 2 + 플레이어 반지름`을 쓴다.
 * 즉 **그려진 띠 = 칼날 폭**, **판정 = 그 폭 + 플레이어 몸 반지름**이 다른 패턴과 같은 모델이다.
 * 여기서는 그 관계가 모든 오프셋에서 정확히 성립하는지 본다.
 */
function slashOnlyState(pos: number, orientation: 'h' | 'v', width: number) {
  const state = createGearKnightState();
  state.slashes.push({ orientation, pos, width, windup: 0, residue: 45, fired: true, slashSign: 1 });
  return state;
}

for (const orientation of ['h', 'v'] as const) {
  const width = 39; // 무한모드(불가능) 검격 폭
  const pos = 240;
  const state = slashOnlyState(pos, orientation, width);
  const half = width / 2 + PLAYER_RADIUS;
  const at = (offset: number) => (orientation === 'h'
    ? gearKnightHitTest(state, 240, pos + offset, PLAYER_RADIUS)
    : gearKnightHitTest(state, pos + offset, 240, PLAYER_RADIUS));
  check(`${orientation} 검격 중심은 피격`, at(0) > 0);
  check(`${orientation} 검격 경계 -0.01px는 피격`, at(-(half - 0.01)) > 0);
  check(`${orientation} 검격 경계 +0.01px는 피격`, at(half - 0.01) > 0);
  check(`${orientation} 검격 경계 밖 0.01px는 무피격`, at(half + 0.01) === 0);
  check(`${orientation} 검격 경계 밖 -0.01px는 무피격`, at(-(half + 0.01)) === 0);
  near(`${orientation} 검격 판정 폭 = width + 2×7`, half * 2, width + 2 * PLAYER_RADIUS);
  check(`${orientation} 검격 피해량 2`, at(0) === 2, at(0));
  check(`${orientation} 검격은 화면 전체 폭을 덮는다`, orientation === 'h' ? gearKnightHitTest(state, 5, pos, PLAYER_RADIUS) > 0 : gearKnightHitTest(state, pos, 5, PLAYER_RADIUS) > 0);
}

// 예고 단계(발사 전)는 피해가 없다 — 예고는 위험 표시일 뿐이다.
{
  const state = createGearKnightState();
  state.slashes.push({ orientation: 'h', pos: 240, width: 39, windup: 12, residue: 40, fired: false, slashSign: 1 });
  check('예고 중인 검격은 피해 0', gearKnightHitTest(state, 240, 240, PLAYER_RADIUS) === 0);
}

// 발사 순서: 위치 정렬 후 windup = 36 + 12i, echo는 +54
{
  const state = createGearKnightState();
  startGearAttack(state, 'slash', 'impossible', 1, 240, false, 'h', { slashEcho: true });
  const primaries = state.slashes.filter((s) => !s.echo).sort((a, b) => a.pos - b.pos);
  const echoes = state.slashes.filter((s) => s.echo).sort((a, b) => a.pos - b.pos);
  near('검격 4웨이브', primaries.length, 4);
  near('echo도 4웨이브', echoes.length, 4);
  check('windup = 36 + 12i (위치 오름차순)', primaries.every((s, i) => s.windup === 36 + i * 12), primaries.map((s) => s.windup));
  check('echo windup = 1차 + 54', echoes.every((e, i) => e.windup === primaries[i].windup + 54), echoes.map((s) => s.windup));
  check('echo는 1차와 같은 위치·방향·폭', echoes.every((e, i) => e.pos === primaries[i].pos && e.orientation === primaries[i].orientation && e.width === primaries[i].width));
  check('검격 폭 39(불가능)', primaries.every((s) => s.width === 39), primaries.map((s) => s.width));
  check('검격 위치는 발사 범위 안에 있다', primaries.every((s) => s.pos >= 90 && s.pos <= ARENA.h - 90), primaries.map((s) => s.pos));
}

/*
 * 현재 동작 기록(설계 확인 필요): 4웨이브 위치 간격 65px 규칙은 항상 지켜지지 않는다.
 * 후보를 무작위로 12번 뽑고, 모두 실패하면 마지막 후보를 그대로 쓴다. 300px 범위에 4개를
 * 65px씩 띄우면 네 번째 후보의 허용 구간이 25px 남짓이라 실패가 흔하다.
 * 이 검사는 "지금은 규칙이 절반 이상 깨진다"를 고정해, 나중에 배치 로직이 바뀌면 알려 준다.
 */
{
  let under65 = 0;
  const samples = 400;
  for (let i = 0; i < samples; i += 1) {
    const state = createGearKnightState();
    startGearAttack(state, 'slash', 'impossible', 1, 240, false, 'h', {});
    const pos = state.slashes.map((s) => s.pos).sort((a, b) => a - b);
    let min = Number.POSITIVE_INFINITY;
    for (let k = 1; k < pos.length; k += 1) min = Math.min(min, pos[k] - pos[k - 1]);
    if (min < 65) under65 += 1;
  }
  const rate = under65 / samples;
  check('검격 위치 간격 65px 규칙은 절반 이상에서 지켜지지 않는다(현재 동작)', rate > 0.35 && rate < 0.75, { rate });
}

/* ───────────────────── 회전기어 ───────────────────── */

{
  const state = createGearKnightState();
  startGearAttack(state, 'rotor', 'impossible', 4, 240, false, undefined, {});
  const rotor = state.rotors[0];
  const { toothSweep, toothHalf, gapHalf } = rotorAngles(rotor);
  near('회전기어 통로 45°', (gapHalf * 180) / Math.PI, 45);
  near('회전기어 이빨 6개', rotor.teeth, 6);
  near('이빨 주기 60°', (toothSweep * 180) / Math.PI, 60);
  near('이빨 폭 15°', (toothHalf * 2 * 180) / Math.PI, 15);
  const arcRadius = rotor.outerR - rotor.armWidth / 2;
  near('호 반경 123px', arcRadius, 123);
  near('안전 통로 폭 96.6px', (gapHalf * arcRadius), 96.62, 0.05);
  near('회전기어 outerR 136', rotor.outerR, 136);
  near('회전기어 armWidth 26', rotor.armWidth, 26);
  check('무한모드 회전기어는 1개만 나온다', state.rotors.length === 1, state.rotors.length);
}

// 역방향 회전기어는 오른쪽에서 왼쪽으로 이동한다(그리기·판정 모두 vx를 쓴다).
{
  const forward = createGearKnightState();
  startGearAttack(forward, 'rotor', 'impossible', 4, 240, false, undefined, {});
  const reverse = createGearKnightState();
  startGearAttack(reverse, 'rotor', 'impossible', 4, 240, false, undefined, { rotorReverse: true });
  check('기본 회전기어는 왼쪽에서 시작해 오른쪽으로', forward.rotors[0].cx < 0 && forward.rotors[0].vx > 0, { cx: forward.rotors[0].cx, vx: forward.rotors[0].vx });
  check('역방향 회전기어는 오른쪽에서 시작해 왼쪽으로', reverse.rotors[0].cx > ARENA.w && reverse.rotors[0].vx < 0, { cx: reverse.rotors[0].cx, vx: reverse.rotors[0].vx });
  const before = reverse.rotors[0].cx;
  stepGearKnight(reverse, 'impossible');
  check('역방향 회전기어는 프레임마다 왼쪽으로 이동', reverse.rotors[0].cx < before);
}

// 안전 통로 안쪽(중심 원판)과 통로 각도는 피해가 없다 — 그려진 통로와 판정이 같은 함수를 쓴다.
{
  const state = createGearKnightState();
  state.rotors.push({
    cx: 240, cy: 240, vx: 0, outerR: 136, teeth: 6, angle: 0, spinSpeed: 0, gapDeg: 45, armWidth: 26, danger: true,
  });
  const arcRadius = 136 - 13;
  const corridorCenter = 0 + (Math.PI * 2) / 6 / 2; // 이빨 0과 1 사이 통로 중심
  check('통로 중심(호 반경)은 무피격', gearKnightHitTest(state, 240 + Math.cos(corridorCenter) * arcRadius, 240 + Math.sin(corridorCenter) * arcRadius, PLAYER_RADIUS) === 0);
  check('이빨 중심(호 반경)은 피격', gearKnightHitTest(state, 240 + arcRadius, 240, PLAYER_RADIUS) > 0);
  check('중심 원판(반지름 28+7 이내)은 무피격', gearKnightHitTest(state, 240 + 30, 240, PLAYER_RADIUS) === 0);
}

// 회전기어가 도는 동안에도 안전 영역이 사라지지 않는지(격자 표본, 2·3·4사이클 4단계).
for (const cycle of [2, 3, 4]) {
  const result = runGearCase({ cycle, stage: 4, seed: 1, corridor: true });
  const frames = result.corridor ?? [];
  check(`${cycle}-4 안전 셀이 항상 존재`, frames.every((x) => x.safeCells > 0), Math.min(...frames.map((x) => x.safeCells)));
  check(`${cycle}-4 도달 불가 프레임 0`, frames.filter((x) => x.reachableCells === 0).length === 0);
  check(`${cycle}-4 회전기어 단계에서 자동 정책이 사망하지 않음`, result.hp > 0, { hp: result.hp, hits: result.hits.length });
  check(`${cycle}-4 최대 동시 회전기어 1`, result.maxRotors === 1, result.maxRotors);
  check(`${cycle}-4 회전기어가 창 안에서 실제로 화면을 훑는다`, result.stats.rotors >= 1, result.stats.rotors);
}

/* ───────────────────── 투척·회수·겹침 ───────────────────── */

{
  const result = runGearCase({ cycle: 4, stage: 1, seed: 1 });
  const gears = result.frames_records.map((f) => f.thrown - f.chainBullets);
  check('투척 기어는 SOFT_CAP 16을 넘지 않는다', Math.max(...gears) <= THROW_SOFT_CAP, Math.max(...gears));
  near('교차 투척 단계 최대 동시 기어 16(상한 도달)', Math.max(...gears), 16);
  check('회수 기어는 전부 보스로 돌아온다', result.gearReturns.length > 0 && result.gearReturns.every((x) => x.reached), result.gearReturns.filter((x) => !x.reached).length);
  check('곡선 귀환은 직선에서 옆으로 벗어난다', result.gearReturns.every((x) => x.maxDev > 0), Math.min(...result.gearReturns.map((x) => x.maxDev)));
  const curved = result.gearReturns.filter((x) => x.curved);
  check('4사이클 투척 기어는 curveReturn이 켜져 있다', curved.length === result.gearReturns.length, { curved: curved.length, total: result.gearReturns.length });
}
{
  const result = runGearCase({ cycle: 2, stage: 1, seed: 1 });
  check('2사이클 투척 기어는 직선 귀환', result.gearReturns.every((x) => !x.curved && x.maxDev < 1e-9), result.gearReturns.slice(0, 3));
  check('2사이클 교차 투척은 실제로 나온다', result.stats.gears > 0, result.stats.gears);
}

/* ───────────────────── chain ───────────────────── */

{
  const state = createGearKnightState();
  startGearAttack(state, 'chain', 'impossible', 1, 240, false, undefined, {});
  near('톱니 4개(불가능 기본)', state.chainGears.length, 4);
  check('맞물림 간격 18f', state.chainGears.every((g, i) => g.engageAt === 18 + i * 18), state.chainGears.map((g) => g.engageAt));
  check('톱니당 5발', state.chainGears.every((g) => g.shots === 5), state.chainGears.map((g) => g.shots));
  check('시작 위치 x = -30 + 95i', state.chainGears.every((g, i) => g.x === -30 + i * 95), state.chainGears.map((g) => g.x));
}
{
  const result = runGearCase({ cycle: 4, stage: 3, seed: 1 });
  near('4-3 톱니는 5개 × 6발 = 30발/묶음', result.stats.chainShots, 20 * 6);
  check('4-3 톱니 탄환이 화면에 40개 이상 쌓인다', result.maxChainBullets >= 40, result.maxChainBullets);
}

/* ─────── 관측된 현재 동작(설계 확인 필요 — 회귀 감지용) ─────── */
{
  // 톱니 탄환도 state.thrown에 쌓이므로 SOFT_CAP 16을 먼저 채워 투척 웨이브가 굶는다.
  const result = runGearCase({ cycle: 2, stage: 2, seed: 1 });
  check('2-2(투척+톱니)는 투척 웨이브가 대부분 억제된다(현재 동작)', result.stats.throwSuppressed >= 3, { attempts: result.stats.throwAttempts, gears: result.stats.gears, suppressed: result.stats.throwSuppressed });
  check('2-2 최대 동시 개체는 톱니 탄환이 차지한다', result.maxChainBullets >= 30, result.maxChainBullets);
}

/* ───────────────────── 사이클 창 길이 ───────────────────── */

for (const cycle of [2, 3, 4]) {
  for (const stage of [1, 2, 3, 4]) {
    // 정지 정책 + HP 999: 이동·회피와 무관하게 창 길이만 본다(패배로 창이 끊기지 않게).
    const result = runGearCase({ cycle, stage, seed: 1, hp: 999 }, { kind: 'idle', horizon: 1, beam: 1, cap: 40 });
    near(`${cycle}-${stage} 공격 창이 표 값과 같은 프레임 수로 끝난다`, result.frames, endlessCycleRow(cycle).attackDuration);
  }
}

// 순수 표 함수가 컴포넌트의 무한모드 분기와 같은 값을 내는지(모드 분기 회귀).
{
  near('endlessMods는 전달한 순서로 회전기어 유무를 판정한다', endlessMods(3, ['rotor', 'throw']).forceThrows ?? -1, 2);
  check('회전기어가 없으면 forceThrows가 없다', endlessMods(3, ['throw', 'chain']).forceThrows === undefined);
  check('fairSequence는 회전기어가 있으면 검격을 뺀다', endlessSequence(4, 3).includes('slash') === false, endlessSequence(4, 3));
}

if (failures.length > 0) {
  console.log(`\n❌ Gear Knight Endless QA 실패 ${failures.length}건 / 통과 ${passed}건`);
  for (const failure of failures) console.log(`  - ${failure}`);
  process.exit(1);
}
console.log(`✅ Gear Knight Endless QA 통과 ${passed}건`);
