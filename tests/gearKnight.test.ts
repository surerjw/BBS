/**
 * `src/game/gearKnight.ts` 판정·기하 회귀 테스트 (Beta 4.2.0).
 *
 * 실행: npm run test:gear
 * esbuild로 번들한 뒤 node로 실행한다(별도 테스트 프레임워크 의존성 없음).
 *
 * 검증 범위
 * - CMD-20261211-004: 검격 판정에 플레이어 반지름(7)을 더하고, 띠 폭을 7px 줄여
 *   판정 반폭이 `width/2 + 7`(쉬움 38.5 / 보통 31.5 / 어려움·불가능 26.5 / 강화·echo 23.5)이 되는지.
 * - CMD-20261211-005: 회전기어 통로가 `gapDeg`(전체 폭)와 일치하는지, 이빨 최근접점 계산을
 *   `max(0, |diff| - toothHalf)`로 고친 뒤 (a) 이빨 안쪽이 실제로 피격되고
 *   (b) 불가능 4단계(rotorGapDeg 50)가 통과 가능한지(수정 전 0°).
 * - CMD-20261211-006: 강화 검격 2차 묶음이 **묶음 시작 tick + 138f**에 나오는지,
 *   630f 창에서 묶음이 0/138/300/438/600에 시작해 SlashAttack 30개가 만들어지는지.
 */
import {
  createGearKnightState,
  gearKnightHitTest,
  rotorAngles,
  startGearAttack,
  stepGearKnight,
  type GearAttackKind,
  type GearMods,
  type Rotor,
} from '../src/game/gearKnight';
import type { Difficulty } from '../src/game/types';

let passed = 0;
const failures: string[] = [];

function check(name: string, condition: boolean, detail?: unknown): void {
  if (condition) {
    passed += 1;
    return;
  }
  failures.push(`${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail)}`}`);
}

function near(name: string, actual: number, expected: number, tolerance = 1e-6): void {
  check(name, Math.abs(actual - expected) <= tolerance, { actual, expected, tolerance });
}

const TAU = Math.PI * 2;
const PLAYER_R = 7;

/* ────────────────────────── CMD-20261211-005: 회전기어 ────────────────────────── */

/** 로터를 원점에 두고 호 반경에서 각도를 훑어 "피격되지 않는 각도 폭"을 통로 하나 기준으로 구한다. */
function corridorDeg(rotor: Rotor): number {
  const state = createGearKnightState();
  state.rotors.push({ ...rotor, cx: 0, cy: 0, angle: 0 });
  const arcR = rotor.outerR - rotor.armWidth / 2;
  const step = (0.02 * Math.PI) / 180;
  let safe = 0;
  const samples = Math.round(TAU / step);
  for (let i = 0; i < samples; i += 1) {
    const a = i * step;
    const dmg = gearKnightHitTest(state, Math.cos(a) * arcR, Math.sin(a) * arcR, PLAYER_R);
    if (dmg === 0) safe += 1;
  }
  return (safe * 0.02) / rotor.teeth;
}

function rotorFor(difficulty: Difficulty, stage: number, mods: GearMods = {}): Rotor {
  const state = createGearKnightState();
  startGearAttack(state, 'rotor', difficulty, stage, 240, false, undefined, mods);
  return { ...state.rotors[0], cx: 0, cy: 0, angle: 0 };
}

// `gapDeg`는 통로의 전체 폭이다. 그리기와 판정이 같은 함수(rotorAngles)를 쓴다.
{
  const rotor = rotorFor('impossible', 1);
  const geometry = rotorAngles(rotor);
  near('gapDeg 45° → 이빨 사이 실제 간격 45°', ((geometry.toothSweep - 2 * geometry.toothHalf) * 180) / Math.PI, 45, 1e-9);
  near('gapDeg 45° → gapHalf(rad) = 45°', (geometry.gapHalf * 180) / Math.PI, 45, 1e-9);
  check('6이빨 이빨 폭 15°', Math.abs((geometry.toothHalf * 2 * 180) / Math.PI - 15) < 1e-9, (geometry.toothHalf * 2 * 180) / Math.PI);
}

// 난이도별 실제 통과 가능 통로 폭(수정 후 값).
const CORRIDORS: Array<{ label: string; difficulty: Difficulty; stage: number; mods: GearMods; expected: number }> = [
  { label: '쉬움 4이빨 60°', difficulty: 'easy', stage: 1, mods: {}, expected: 39.5 },
  { label: '보통 5이빨 50°', difficulty: 'normal', stage: 1, mods: {}, expected: 30.5 },
  { label: '어려움 6이빨 39°', difficulty: 'hard', stage: 1, mods: {}, expected: 20.3 },
  { label: '불가능 6이빨 45°', difficulty: 'impossible', stage: 1, mods: {}, expected: 26.3 },
  { label: '불가능 4단계 6이빨 50°', difficulty: 'impossible', stage: 4, mods: { rotorGapDeg: 50 }, expected: 31.3 },
];
for (const c of CORRIDORS) {
  const rotor = rotorFor(c.difficulty, c.stage, c.mods);
  near(`통로 폭 — ${c.label}`, corridorDeg(rotor), c.expected, 0.05);
}

// 회귀: 불가능 4단계는 수정 전 통과 0°였다(호 반경 112~132px 전 구간 피격). 지금은 통과 가능해야 한다.
{
  const rotor = rotorFor('impossible', 4, { rotorGapDeg: 50 });
  const corridor = corridorDeg(rotor);
  check('불가능 4단계 통로 통과 가능(수정 전 0°)', corridor > 25, corridor);
  const arcR = rotor.outerR - rotor.armWidth / 2;
  const state = createGearKnightState();
  state.rotors.push({ ...rotor, cx: 0, cy: 0 });
  // 통로 중심 각도(이빨 중간)에서 무피격.
  const gapCenter = TAU / rotor.teeth / 2;
  check('불가능 4단계 통로 중심 무피격', gearKnightHitTest(state, Math.cos(gapCenter) * arcR, Math.sin(gapCenter) * arcR, PLAYER_R) === 0);
}

// 회귀: 예전 clamp 식은 이빨 안쪽 3.84°까지 무피격이었다. 지금은 이빨 안쪽이 피격이어야 한다.
{
  const rotor = rotorFor('impossible', 1);
  const geometry = rotorAngles(rotor);
  const arcR = rotor.outerR - rotor.armWidth / 2;
  const state = createGearKnightState();
  state.rotors.push({ ...rotor, cx: 0, cy: 0, angle: 0 });
  // 이빨 중심(각도 0): 피격.
  check('이빨 중심 피격', gearKnightHitTest(state, arcR, 0, PLAYER_R) > 0);
  // 이빨 안쪽 경계에서 2° 들어간 지점(예전에는 무피격): 피격이어야 한다.
  const inside = geometry.toothHalf - (2 * Math.PI) / 180;
  check('이빨 안쪽 2° 침범 피격', gearKnightHitTest(state, Math.cos(inside) * arcR, Math.sin(inside) * arcR, PLAYER_R) > 0, inside);
  // 이빨 경계에서 통로 쪽으로 충분히 떨어진 지점(플레이어 반지름 확보): 무피격.
  const outside = geometry.toothHalf + (12 * Math.PI) / 180;
  check('이빨 밖 12° 지점 무피격', gearKnightHitTest(state, Math.cos(outside) * arcR, Math.sin(outside) * arcR, PLAYER_R) === 0);
}

// 중심 안전 반경(28 + pr)과 띠 반경 판정은 그대로다.
{
  const rotor = rotorFor('impossible', 1);
  const state = createGearKnightState();
  state.rotors.push({ ...rotor, cx: 0, cy: 0, angle: 0 });
  check('중심 34px(28+pr-1) 무피격', gearKnightHitTest(state, 34, 0, PLAYER_R) === 0);
  check('중심 안쪽 원반(36px) 무피격', gearKnightHitTest(state, 36, 0, PLAYER_R) === 0);
  check('이빨 고리 안쪽 경계(103px) 무피격', gearKnightHitTest(state, 102, 0, PLAYER_R) === 0);
}

/* ────────────────────────── CMD-20261211-004: 검격 ────────────────────────── */

function slashWidth(difficulty: Difficulty, enhanced: boolean): number {
  const state = createGearKnightState();
  startGearAttack(state, 'slash', difficulty, 1, 240, enhanced, 'h', {});
  return state.slashes[0].width;
}

function slashBoundary(width: number): { maxHit: number; minSafe: number } {
  const state = createGearKnightState();
  state.slashes.push({ orientation: 'h', pos: 240, width, windup: 0, residue: 40, fired: true, slashSign: 1 });
  let maxHit = 0;
  for (let d = 0; d <= 60; d += 0.1) {
    if (gearKnightHitTest(state, 240, 240 + d, PLAYER_R) === 0) {
      return { maxHit: d - 0.1, minSafe: d };
    }
    maxHit = d;
  }
  return { maxHit, minSafe: Infinity };
}

const SLASHES: Array<{ label: string; difficulty: Difficulty; enhanced: boolean; width: number; boundary: number }> = [
  { label: '쉬움', difficulty: 'easy', enhanced: false, width: 63, boundary: 38.5 },
  { label: '보통', difficulty: 'normal', enhanced: false, width: 49, boundary: 31.5 },
  { label: '어려움', difficulty: 'hard', enhanced: false, width: 39, boundary: 26.5 },
  { label: '불가능', difficulty: 'impossible', enhanced: false, width: 39, boundary: 26.5 },
  { label: '강화·echo', difficulty: 'hard', enhanced: true, width: 33, boundary: 23.5 },
];
for (const c of SLASHES) {
  near(`검격 폭 — ${c.label}`, slashWidth(c.difficulty, c.enhanced), c.width, 1e-9);
  const { maxHit, minSafe } = slashBoundary(c.width);
  near(`검격 판정 반폭 — ${c.label} (width/2 + pr)`, maxHit, c.boundary - 0.1, 0.11);
  near(`검격 무피격 경계 — ${c.label}`, minSafe, c.boundary, 0.11);
}

// 세로 검격도 같은 식(가로·세로 공통).
{
  const state = createGearKnightState();
  state.slashes.push({ orientation: 'v', pos: 240, width: 39, windup: 0, residue: 40, fired: true, slashSign: 1 });
  check('세로 검격 경계 안쪽 피격', gearKnightHitTest(state, 240 + 26, 300, PLAYER_R) > 0);
  check('세로 검격 경계 밖 무피격', gearKnightHitTest(state, 240 + 27, 300, PLAYER_R) === 0);
}

// 회귀: 플레이어 반지름을 반영하기 전에는 중심이 띠 밖 0.5~6.9px인 구간이 무피격이었다.
{
  const state = createGearKnightState();
  state.slashes.push({ orientation: 'h', pos: 240, width: 39, windup: 0, residue: 40, fired: true, slashSign: 1 });
  check('띠 밖 3px(그림은 겹침) 피격', gearKnightHitTest(state, 240, 240 + 22.5, PLAYER_R) > 0);
}

/* ────────────────────────── CMD-20261211-006: 강화 검격 2차 묶음 ────────────────────────── */

/**
 * `GearKnightBattle.tsx`의 maintainPatterns와 같은 순서를 재현해
 * 630f 공격 창에서 검격 묶음이 시작된 tick과 생성된 SlashAttack 수를 센다.
 */
function simulateEnhancedSlashWindow(duration = 630): { bundleTicks: number[]; created: number } {
  const mods: GearMods = { extraThrows: 3, extraChain: 1, extraChainShots: 2, speedScale: 1.2, rotorSpinScale: 1.0, slashEcho: true };
  const gk = createGearKnightState();
  const sequence: GearAttackKind[] = ['throw', 'slash', 'chain'];
  const player = { x: 240, y: 380 };
  const bundleTicks: number[] = [];
  let created = 0;
  let segmentTick = 0;
  let slashStartTick = 0;
  let secondWaveStarted = false;
  let secondOrientation: 'h' | 'v' = 'v';
  const restartInterval = 150;

  const startSlash = (tick: number): void => {
    const before = gk.slashes.length;
    startGearAttack(gk, 'slash', 'impossible', 3, player.x, true, secondOrientation, mods);
    created += gk.slashes.length - before;
    bundleTicks.push(tick);
    slashStartTick = tick;
    secondWaveStarted = false;
    secondOrientation = gk.slashes[0]?.orientation === 'h' ? 'v' : 'h';
  };

  // 공격 창 시작(tick 0)에 모든 패턴을 한 번씩 가동한다.
  startGearAttack(gk, 'throw', 'impossible', 3, player.x, false, undefined, mods);
  startSlash(0);
  startGearAttack(gk, 'chain', 'impossible', 3, player.x, false, undefined, mods);

  for (let tick = 1; tick <= duration; tick += 1) {
    segmentTick = tick;
    const maintain = (): void => {
      // throw는 이 테스트와 무관(검격 생성 수만 센다).
      if (segmentTick > 0 && segmentTick % restartInterval === 0) {
        for (const kind of sequence) {
          if (kind === 'throw') continue;
          const stillActive = kind === 'slash'
            ? gk.slashes.length > 0
            : gk.chainGears.some((gear) => gear.active);
          if (!stillActive) {
            if (kind === 'slash') startSlash(segmentTick);
            else startGearAttack(gk, kind, 'impossible', 3, player.x, false, undefined, mods);
          }
        }
      }
      if (!secondWaveStarted && segmentTick >= slashStartTick + 138) {
        const before = gk.slashes.length;
        startGearAttack(gk, 'slash', 'impossible', 3, player.x, true, secondOrientation, mods);
        created += gk.slashes.length - before;
        bundleTicks.push(segmentTick);
        secondWaveStarted = true;
      }
    };
    maintain();
    stepGearKnight(gk, 'impossible');
  }
  return { bundleTicks, created };
}

{
  const { bundleTicks, created } = simulateEnhancedSlashWindow(630);
  check('강화 검격 묶음 시작 tick = 0/138/300/438/600', JSON.stringify(bundleTicks) === JSON.stringify([0, 138, 300, 438, 600]), bundleTicks);
  check('한 프레임에 두 묶음이 생기지 않는다', new Set(bundleTicks).size === bundleTicks.length, bundleTicks);
  check('630f 창 SlashAttack 생성 30개(수정 전 36개)', created === 30, created);
  for (let i = 1; i < bundleTicks.length; i += 1) {
    const gap = bundleTicks[i] - bundleTicks[i - 1];
    check(`묶음 간격이 138f 이상 (${bundleTicks[i - 1]}→${bundleTicks[i]})`, gap >= 138, gap);
  }
}

// 재시작한 묶음에서도 2차 검격은 138f 뒤에 나온다(같은 프레임 중복 없음).
{
  const { bundleTicks } = simulateEnhancedSlashWindow(310);
  check('310f까지 묶음 0/138/300', JSON.stringify(bundleTicks) === JSON.stringify([0, 138, 300]), bundleTicks);
}

/* ────────────────────────── CMD-20261211-018: 검격 4웨이브 배치 ────────────────────────── */

/**
 * `Beta 4.2.8` 검격 배치: 65px(강화 85px) 최소 간격 보장, 조준 창 유지, 발사 순서 불변.
 * 배치 코드가 `Math.random`을 쓰므로 5,000~20,000회 반복해 **한 번도 깨지지 않는지** 확인한다.
 */
function slashPositions(difficulty: Difficulty, enhanced: boolean, orientation: 'h' | 'v', playerX = 240): number[] {
  const state = createGearKnightState();
  startGearAttack(state, 'slash', difficulty, 1, playerX, enhanced, orientation, {});
  return state.slashes.map((sl) => sl.pos);
}

const minSeparation = (positions: number[]): number => {
  const sorted = [...positions].sort((a, b) => a - b);
  let min = Number.POSITIVE_INFINITY;
  for (let i = 1; i < sorted.length; i += 1) min = Math.min(min, sorted[i] - sorted[i - 1]);
  return min;
};

for (const [label, difficulty, enhanced, orientation, gap, lo, hi] of [
  ['수평 4웨이브(불가능)', 'impossible', false, 'h', 65, 90, 390],
  ['수직 4웨이브(불가능)', 'impossible', false, 'v', 65, 90, 390],
  ['수평 3웨이브(보통)', 'normal', false, 'h', 65, 90, 390],
  ['수평 2웨이브(쉬움)', 'easy', false, 'h', 65, 90, 390],
  ['수평 3웨이브(강화)', 'hard', true, 'h', 85, 90, 390],
  ['수직 3웨이브(강화)', 'hard', true, 'v', 85, 90, 390],
] as Array<[string, Difficulty, boolean, 'h' | 'v', number, number, number]>) {
  let worstGap = Number.POSITIVE_INFINITY;
  let worstLo = Number.POSITIVE_INFINITY;
  let worstHi = Number.NEGATIVE_INFINITY;
  let countOk = true;
  for (let i = 0; i < 5000; i += 1) {
    const positions = slashPositions(difficulty, enhanced, orientation);
    if (positions.length !== (enhanced ? 3 : difficulty === 'easy' ? 2 : difficulty === 'normal' ? 3 : 4)) countOk = false;
    worstGap = Math.min(worstGap, minSeparation(positions));
    worstLo = Math.min(worstLo, ...positions);
    worstHi = Math.max(worstHi, ...positions);
  }
  check(`${label}: 웨이브 수 유지`, countOk);
  check(`${label}: 최소 간격 ${gap}px 이상 (5,000회)`, worstGap >= gap - 1e-9, worstGap);
  check(`${label}: 조준 창 [${lo}, ${hi}] 안`, worstLo >= lo - 1e-9 && worstHi <= hi + 1e-9, { worstLo, worstHi });
}

// 플레이어가 벽에 붙었을 때도 창이 줄지 않아 간격이 지켜진다(수정 전에는 벽 쪽에서 85%가 65px 미만).
for (const playerX of [7, 14, 60, 240, 420, 466]) {
  let worstGap = Number.POSITIVE_INFINITY;
  let worstLo = Number.POSITIVE_INFINITY;
  let worstHi = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < 3000; i += 1) {
    const positions = slashPositions('impossible', false, 'v', playerX);
    worstGap = Math.min(worstGap, minSeparation(positions));
    worstLo = Math.min(worstLo, ...positions);
    worstHi = Math.max(worstHi, ...positions);
  }
  check(`수직(플레이어 x=${playerX}): 최소 간격 65px 이상`, worstGap >= 65 - 1e-9, worstGap);
  check(`수직(플레이어 x=${playerX}): 화면 범위 [60, 420] 안`, worstLo >= 60 - 1e-9 && worstHi <= 420 + 1e-9, { worstLo, worstHi });
}

// 수직 검격은 계속 플레이어를 조준한다: 가장 가까운 웨이브가 조준 창(150px) 안에 있다.
{
  let worstNearest = 0;
  for (let i = 0; i < 3000; i += 1) {
    const playerX = 14 + Math.random() * 452;
    const positions = slashPositions('impossible', false, 'v', playerX);
    const nearest = Math.min(...positions.map((pos) => Math.abs(pos - playerX)));
    worstNearest = Math.max(worstNearest, nearest);
  }
  check('수직 검격: 가장 가까운 웨이브가 플레이어 150px 이내', worstNearest <= 150 + 1e-9, worstNearest);
}

// 발사 순서는 위치 오름차순 · 36 + 12i (불변).
{
  const state = createGearKnightState();
  startGearAttack(state, 'slash', 'impossible', 1, 240, false, 'h', {});
  const posAsc = state.slashes.map((sl) => sl.pos);
  check('검격 발사 순서: 위치 오름차순', posAsc.every((pos, i) => i === 0 || pos >= posAsc[i - 1]), posAsc);
  check('검격 예고: 36 + 12i', JSON.stringify(state.slashes.map((sl) => sl.windup)) === JSON.stringify([36, 48, 60, 72]), state.slashes.map((sl) => sl.windup));
}

// 배치가 고정 격자로 굳지 않았는지(패턴 암기 부작용) — 위치 편차와 간격 패턴 가짓수.
function placementDiversity(orientation: 'h' | 'v'): { sigmaMean: number; signatures: number; maxPatternShare: number } {
  const slots: number[][] = [[], [], [], []];
  const patterns = new Map<string, number>();
  const trials = 2000;
  for (let i = 0; i < trials; i += 1) {
    const sorted = [...slashPositions('impossible', false, orientation)].sort((a, b) => a - b);
    sorted.forEach((pos, k) => slots[k].push(pos));
    const pattern = sorted.slice(1).map((pos, k) => Math.round((pos - sorted[k]) / 10)).join('/');
    patterns.set(pattern, (patterns.get(pattern) ?? 0) + 1);
  }
  const sigma = slots.map((values) => {
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    return Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length);
  });
  const signatures = new Set(slots[0].map((_, i) => slots.map((values) => Math.round(values[i] / 25)).join('/'))).size;
  return {
    sigmaMean: sigma.reduce((a, b) => a + b, 0) / sigma.length,
    signatures,
    maxPatternShare: Math.max(...patterns.values()) / trials,
  };
}
for (const orientation of ['h', 'v'] as const) {
  const div = placementDiversity(orientation);
  check(`배치 다양성(${orientation}): 슬롯별 위치 σ 평균 ≥ 8px`, div.sigmaMean >= 8, div.sigmaMean);
  check(`배치 다양성(${orientation}): 25px 서명 2,000회 중 30가지 이상`, div.signatures >= 30, div.signatures);
  check(`배치 다양성(${orientation}): 같은 간격 패턴이 20%를 넘지 않음`, div.maxPatternShare <= 0.2, div.maxPatternShare);
}

/* ────────────────────────── 결과 ────────────────────────── */
if (failures.length > 0) {
  console.error(`✗ ${failures.length}건 실패 / ${passed}건 통과`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`✓ gearKnight 테스트 ${passed}건 모두 통과`);
