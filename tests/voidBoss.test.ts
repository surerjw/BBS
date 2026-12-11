/**
 * `src/game/voidBoss.ts` · `src/game/voidRender.ts` 단위 테스트.
 *
 * 실행: npm run test:void
 * esbuild로 번들한 뒤 node로 실행한다(별도 테스트 프레임워크 의존성 없음).
 *
 * 검증 범위
 * - CMD-20261211-013: 특이점 붕괴의 **탄환 생성 제외 각도**와 **예고 렌더 안전 통로 각도**가
 *   같은 상수(COLLAPSE_GAP_HALF_RAD = 15°)를 쓰는지. 화면에 안전하다고 그려진 구간에
 *   탄환이 생성되지 않아야 한다.
 * - CMD-20261211-012: 무한모드 흡인 최대치·공간 압축 깊이가 1→12사이클에서 점진 상승하고
 *   12사이클에 상한(1.2 / 0.6)에 도달하며 13사이클 이후는 12사이클 값을 재사용하는지.
 *   1사이클은 불가능 단독과 같은 값(흡인 1.05, 압축 1단계 0.5562)에서 시작한다.
 */
import {
  COLLAPSE_GAP_HALF_DEG,
  COLLAPSE_GAP_HALF_RAD,
  VOID_COLLAPSE_CHARGE_FRAMES,
  VOID_COLLAPSE_MIN_INTERVAL_FRAMES,
  VOID_PULL_CAP,
  createVoidEngine,
  startVoidPattern,
  stepVoid,
  voidCycleRow,
  voidEndlessCompressDepth,
  voidEndlessPullMax,
  voidCycleProgress,
  voidPullMax,
  voidBase,
  voidPatternDue,
  voidStagePatterns,
  VOID_COMPRESS_CYCLE_FRAMES,
  VOID_COMPRESS_HOLD_FRAMES,
  VOID_COMPRESS_PATTERN_FRAMES,
  VOID_COMPRESS_REST_FRAMES,
  VOID_COMPRESS_SHRINK_FRAMES,
  VOID_COMPRESS_WARN_FRAMES,
  VOID_COMPRESS_EXPAND_FRAMES,
  VOID_ORBIT_WARN_FRAMES,
  VOID_ORBIT_MAX_WAVES,
  VOID_ORBIT_DISSOLVE_FRAMES,
  predictOrbitWave,
  VOID_RAMPAGE_PHASES,
  VOID_RAMPAGE_STARTS,
  VOID_RAMPAGE_DURATION,
  VOID_RAMPAGE_WARNING,
  type VoidBullet,
  type VoidEngine,
  type VoidEvent,
  type VoidMods,
  type VoidPattern,
} from '../src/game/voidBoss';
import { drawVoidCollapse, drawVoidStructures } from '../src/game/voidRender';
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

function equal(name: string, actual: unknown, expected: unknown): void {
  check(name, Object.is(actual, expected), { actual, expected });
}

const TAU = Math.PI * 2;
function angleToGap(angle: number, gap: number): number {
  let d = Math.abs(angle - gap) % TAU;
  if (d > Math.PI) d = TAU - d;
  return d;
}
function minGapDeg(angle: number, gaps: number[]): number {
  return (Math.min(...gaps.map((g) => angleToGap(angle, g))) * 180) / Math.PI;
}

function modsForCycle(cycle: number): VoidMods {
  const row = voidCycleRow(cycle);
  return {
    pullScale: row.pullScale,
    bulletBonus: row.bulletBonus,
    speedScale: row.speedScale,
    compressDepth: row.compressDepth,
    cadenceScale: row.cadenceScale,
  };
}

/** 특이점 붕괴를 실제로 발동시켜 생성된 탄환 목록을 얻는다. */
function runCollapse(difficulty: Difficulty, mods: VoidMods): { waves: VoidBullet[]; shards: VoidBullet[]; gaps: number[]; center: { x: number; y: number }; requested: number } {
  const engine = createVoidEngine();
  const player = { x: 240, y: 380 };
  startVoidPattern(engine, 'collapse', difficulty, 1, player, mods);
  const gaps = [...engine.collapse.gaps];
  const center = { x: engine.collapse.x, y: engine.collapse.y };
  const requested = 18 + voidBase(difficulty).bulletBonus + (mods.bulletBonus ?? 0);
  for (let i = 0; i < 400; i += 1) {
    stepVoid(engine, difficulty, player, mods);
    if (engine.collapse.phase === 'blast') break;
  }
  return {
    waves: engine.bullets.filter((b) => b.kind === 'wave'),
    shards: engine.bullets.filter((b) => b.kind === 'shard'),
    gaps,
    center,
    requested,
  };
}

// ── 공통 각도 상수 ────────────────────────────────────────────────────────
equal('안전 통로 반각(도)', COLLAPSE_GAP_HALF_DEG, 15);
check('안전 통로 반각(라디안) 일치', Math.abs(COLLAPSE_GAP_HALF_RAD - (15 * Math.PI) / 180) < 1e-12, COLLAPSE_GAP_HALF_RAD);

// ── 탄환 생성 제외: 어떤 난이도·사이클에서도 그려진 통로 안에 탄환이 없다 ──
const CASES: { label: string; difficulty: Difficulty; mods: VoidMods }[] = [
  { label: 'easy', difficulty: 'easy', mods: {} },
  { label: 'normal', difficulty: 'normal', mods: {} },
  { label: 'hard', difficulty: 'hard', mods: {} },
  { label: 'impossible', difficulty: 'impossible', mods: {} },
  { label: 'endless1', difficulty: 'impossible', mods: modsForCycle(1) },
  { label: 'endless6', difficulty: 'impossible', mods: modsForCycle(6) },
  { label: 'endless12', difficulty: 'impossible', mods: modsForCycle(12) },
  { label: 'endless13', difficulty: 'impossible', mods: modsForCycle(13) },
];

for (const c of CASES) {
  const { waves, shards, gaps, center, requested } = runCollapse(c.difficulty, c.mods);
  const degs = waves.map((b) => minGapDeg(Math.atan2(b.y - center.y, b.x - center.x), gaps));
  const worst = degs.length > 0 ? Math.min(...degs) : Number.NaN;
  check(`${c.label} 붕괴 탄환 생성됨(${waves.length}/${requested}, 파편 ${shards.length})`, waves.length > 0 && waves.length <= requested, { waves: waves.length, requested });
  check(
    `${c.label} 모든 탄환이 안전 통로(±${COLLAPSE_GAP_HALF_DEG}°) 밖`,
    degs.every((deg) => deg >= COLLAPSE_GAP_HALF_DEG - 1e-6),
    { worst: worst.toFixed(4) },
  );
  check(`${c.label} 통로 안쪽 탄환 0발`, worst >= COLLAPSE_GAP_HALF_DEG - 1e-6, worst);
}

// ── 예고 렌더가 같은 반각을 쓰는지: 그린 호의 각도 범위를 직접 확인 ─────────
type ArcRecord = { x: number; y: number; r: number; from: number; to: number };
const arcs: ArcRecord[] = [];
const ctxProxy = new Proxy({} as Record<string, unknown>, {
  get(target, key) {
    if (key === 'arc') return (x: number, y: number, r: number, from: number, to: number) => { arcs.push({ x, y, r, from, to }); };
    if (/^create.*Gradient$/.test(String(key))) return () => ({ addColorStop() {} });
    if (key === 'measureText') return () => ({ width: 10 });
    if (key in target) return target[key];
    return () => {};
  },
  set(target, key, value) { target[key as string] = value; return true; },
});

const engine = createVoidEngine();
startVoidPattern(engine, 'collapse', 'hard', 1, { x: 240, y: 380 }, {});
arcs.length = 0;
drawVoidCollapse(ctxProxy as unknown as CanvasRenderingContext2D, engine, 12);

equal('예고 렌더가 gap마다 1개씩 4개 통로 호를 그림', arcs.filter((a) => a.to - a.from < Math.PI).length, 4);
const wedgeArcs = arcs.filter((a) => a.to - a.from < Math.PI);
for (const [i, arc] of wedgeArcs.entries()) {
  const gap = engine.collapse.gaps[i];
  const half = (arc.to - arc.from) / 2;
  const center = arc.from + half;
  check(`예고 ${i + 1}번 통로 중심이 gap과 일치`, Math.abs(center - gap) < 1e-9, { center, gap });
  check(`예고 ${i + 1}번 통로 반각 = 탄환 제외 반각`, Math.abs(half - COLLAPSE_GAP_HALF_RAD) < 1e-9, { half, expected: COLLAPSE_GAP_HALF_RAD });
}

// ── CMD-20261211-012: 1→12사이클 점진 상승, 12사이클 상한, 13+ 상한 재사용 ─────
equal('VOID_PULL_CAP', VOID_PULL_CAP, 1.2);

// 진행도: 1사이클 0, 12사이클 1, 13사이클 이후 1 고정.
equal('사이클 진행도 1사이클', voidCycleProgress(1), 0);
equal('사이클 진행도 12사이클', voidCycleProgress(12), 1);
equal('사이클 진행도 13사이클', voidCycleProgress(13), 1);
equal('사이클 진행도 30사이클', voidCycleProgress(30), 1);

// 1사이클 = 불가능 단독과 같은 값에서 시작한다.
{
  const c1 = createVoidEngine();
  startVoidPattern(c1, 'compress', 'impossible', 1, { x: 240, y: 380 }, {});
  check('불가능 단독 1단계 압축 0.5562', Math.abs(c1.compress.depth - 0.5562) < 1e-9, c1.compress.depth);
  const c4 = createVoidEngine();
  startVoidPattern(c4, 'compress', 'impossible', 4, { x: 240, y: 380 }, {});
  equal('불가능 단독 4단계 압축 0.6', c4.compress.depth, 0.6);
}

// 1·6·12사이클 흡인 적용값: 1.05 / 1.1182 / 1.20, 13사이클은 12사이클 재사용.
{
  const expected: Record<number, number> = { 1: 1.05, 6: 1.1181818181818182, 12: VOID_PULL_CAP, 13: VOID_PULL_CAP };
  for (const cycle of [1, 6, 12, 13]) {
    const actual = voidPullMax('impossible', modsForCycle(cycle));
    check(`무한 ${cycle}사이클 흡인 ${expected[cycle].toFixed(4)}`, Math.abs(actual - expected[cycle]) < 1e-9, { actual, expected: expected[cycle] });
  }
  check('voidEndlessPullMax도 같은 값', Math.abs(voidEndlessPullMax(12) - VOID_PULL_CAP) < 1e-12, voidEndlessPullMax(12));
}

// 1단계 압축: 1사이클 0.5562 → 6사이클 ≈0.5761 → 12사이클 0.6000 상한, 13사이클 재사용.
{
  const expected: Record<number, number> = { 1: 0.5562, 6: 0.5761090909090909, 12: 0.6, 13: 0.6 };
  for (const cycle of [1, 6, 12, 13]) {
    const c = createVoidEngine();
    startVoidPattern(c, 'compress', 'impossible', 1, { x: 240, y: 380 }, modsForCycle(cycle));
    check(`무한 ${cycle}사이클 1단계 압축 ${expected[cycle].toFixed(4)}`, Math.abs(c.compress.depth - expected[cycle]) < 1e-9, { actual: c.compress.depth, expected: expected[cycle] });
  }
}

// 1~12사이클 단조 증가 + 13·20사이클은 12사이클 값 그대로(상한 재사용).
{
  const pull = Array.from({ length: 12 }, (_, i) => voidPullMax('impossible', modsForCycle(i + 1)));
  check('흡인 1~12사이클 단조 증가', pull.every((v, i) => i === 0 || v > pull[i - 1]), pull);
  check('흡인 12사이클 상한 도달', Math.abs(pull[11] - VOID_PULL_CAP) < 1e-9, pull[11]);
  equal('흡인 13사이클 = 12사이클', voidPullMax('impossible', modsForCycle(13)), pull[11]);
  equal('흡인 20사이클 = 12사이클', voidPullMax('impossible', modsForCycle(20)), pull[11]);

  const depth1 = Array.from({ length: 12 }, (_, i) => {
    const c = createVoidEngine();
    startVoidPattern(c, 'compress', 'impossible', 1, { x: 240, y: 380 }, modsForCycle(i + 1));
    return c.compress.depth;
  });
  check('압축 1~12사이클 단조 증가', depth1.every((v, i) => i === 0 || v > depth1[i - 1]), depth1);
  check('압축 12사이클 상한 도달', Math.abs(depth1[11] - 0.6) < 1e-9, depth1[11]);

  // 4단계는 단계 배율(×1.12) 때문에 1~12사이클 모두 상한 0.6이다(문서에 명시).
  for (const cycle of [1, 6, 12] as const) {
    const c = createVoidEngine();
    startVoidPattern(c, 'compress', 'impossible', 4, { x: 240, y: 380 }, modsForCycle(cycle));
    equal(`무한 ${cycle}사이클 4단계 압축 0.6(단계 배율로 상한)`, c.compress.depth, 0.6);
  }
}

// 표 대신 공식이 단일 출처임을 고정한다.
for (const cycle of [1, 4, 8, 12]) {
  const row = voidCycleRow(cycle);
  check(`표 compressDepth = 공식 (${cycle}사이클)`, Math.abs(row.compressDepth - voidEndlessCompressDepth(cycle)) < 1e-12, row.compressDepth);
}

// ── Beta 4.2.3 · CMD-20261211 후보 C: 공간 압축 재발동 규칙 회귀 ────────────
//
// F-1(재발동 타이머 < 패턴 길이 384f → expand 도중 재발동, halfW 1프레임 143px 점프)의
// 재발 방지 검사다. `VoidBattle.tsx`가 매 프레임 쓰는 호출 순서
// (패턴 유지 → `stepVoid`)와 `voidPatternDue` 게이트를 그대로 재현한다.
equal('압축 재발동 주기 상수 450f(예고 30+192+120+72+휴지 36)', VOID_COMPRESS_CYCLE_FRAMES, 450);
equal('압축 1회 414f(예고 30 + 수축 192 + 유지 120 + 확장 72)', VOID_COMPRESS_PATTERN_FRAMES, 414);
equal('압축 예고 30f(0.5초)', VOID_COMPRESS_WARN_FRAMES, 30);
equal('압축 휴지 36f', VOID_COMPRESS_REST_FRAMES, 36);

/** 압축 1회 = 예고 30f + 수축 192f + 유지 120f + 확장 72f */
const COMPRESS_PATTERN_FRAMES = VOID_COMPRESS_PATTERN_FRAMES;

function expectedCompressDepth(difficulty: Difficulty, stage: number, mods: VoidMods): number {
  return Math.min(0.6, (voidBase(difficulty).compressDepth + (mods.compressDepth ?? 0)) * (1 + stage * 0.03));
}

function expectedCompressInterval(difficulty: Difficulty, mods: VoidMods): number {
  const cadence = voidBase(difficulty).cadenceScale * (mods.cadenceScale ?? 1);
  return Math.max(Math.round(420 * cadence), VOID_COMPRESS_CYCLE_FRAMES);
}

type CompressTrace = {
  patterns: VoidPattern[];
  starts: number[];
  expandRuns: number[];
  maxJump: number;
  maxJumpFrame: number;
  maxJumpFrom: number;
  maxJumpTo: number;
  minHalfW: number;
  finalHalfW: number;
};

/**
 * 공격 창 1회를 실제 루프 순서로 돌린다.
 * 플레이어는 안전 영역 중앙에 고정(회피 계산이 아니라 압축 타이밍만 본다).
 */
function traceCompress(
  difficulty: Difficulty,
  stage: number,
  mods: VoidMods,
  cycle: number,
  frames: number,
  patternsOverride?: VoidPattern[],
): CompressTrace {
  const patterns = patternsOverride ?? voidStagePatterns(stage, difficulty, cycle);
  const engine = createVoidEngine();
  const player = { x: 240, y: 240 };
  const trace: CompressTrace = {
    patterns,
    starts: [],
    expandRuns: [],
    maxJump: 0,
    maxJumpFrame: 0,
    maxJumpFrom: 0,
    maxJumpTo: 0,
    minHalfW: Number.POSITIVE_INFINITY,
    finalHalfW: engine.compress.halfW,
  };
  let expandRun = 0;
  for (let f = 1; f <= frames; f += 1) {
    for (const pattern of patterns) {
      if (!voidPatternDue(engine, pattern)) continue;
      const events = startVoidPattern(engine, pattern, difficulty, stage, player, mods);
      if (events.includes('compressStart')) trace.starts.push(f);
    }
    const before = engine.compress.halfW;
    stepVoid(engine, difficulty, player, mods);
    const after = engine.compress.halfW;
    const jump = Math.abs(after - before);
    if (jump > trace.maxJump) {
      trace.maxJump = jump;
      trace.maxJumpFrame = f;
      trace.maxJumpFrom = before;
      trace.maxJumpTo = after;
    }
    if (after < trace.minHalfW) trace.minHalfW = after;
    trace.finalHalfW = after;
    if (engine.compress.phase === 'expand') {
      expandRun += 1;
    } else if (expandRun > 0) {
      trace.expandRuns.push(expandRun);
      expandRun = 0;
    }
  }
  return trace;
}

function checkCompressTrace(
  label: string,
  difficulty: Difficulty,
  stage: number,
  mods: VoidMods,
  frames: number,
  trace: CompressTrace,
): void {
  const interval = expectedCompressInterval(difficulty, mods);
  const dil = { difficulty, stage, mods };
  check(`${label} 압축 패턴 포함`, trace.patterns.includes('compress'), trace.patterns);
  check(`${label} 압축 1회 이상 발동`, trace.starts.length >= 1, trace.starts.slice(0, 4));

  const gaps = trace.starts.slice(1).map((f, i) => f - trace.starts[i]);
  check(
    `${label} 재발동 간격 ≥ 420f`,
    gaps.every((g) => g >= 420),
    { gaps, ...dil },
  );
  check(
    `${label} 재발동 간격 = max(420×cadence, 450) = ${interval}f`,
    gaps.every((g) => g === interval),
    { gaps, interval, ...dil },
  );
  check(
    `${label} expand 매 주기 72f 완주`,
    trace.expandRuns.length >= 1 && trace.expandRuns.every((run) => run === 72),
    { expandRuns: trace.expandRuns.slice(0, 6), ...dil },
  );
  check(
    `${label} 프레임당 halfW 변화 ≤ 2.5px`,
    trace.maxJump <= 2.5,
    { maxJump: trace.maxJump, frame: trace.maxJumpFrame, from: trace.maxJumpFrom, to: trace.maxJumpTo, ...dil },
  );
  check(
    `${label} 프레임당 halfW 점프 0건(143px 튐 없음)`,
    !(trace.maxJump > 100),
    { maxJump: trace.maxJump, frame: trace.maxJumpFrame, ...dil },
  );
  const depth = expectedCompressDepth(difficulty, stage, mods);
  const expectedHalfW = 240 * (1 - depth);
  check(
    `${label} 최소 halfW ${expectedHalfW.toFixed(2)}px(깊이 불변)`,
    Math.abs(trace.minHalfW - expectedHalfW) < 1e-9,
    { actual: trace.minHalfW, expected: expectedHalfW, depth, ...dil },
  );
  const cycles = Math.floor(frames / COMPRESS_PATTERN_FRAMES);
  check(
    `${label} expand 완주 횟수 ≥ ${Math.min(cycles, Math.ceil(frames / 420) - 1)}`,
    trace.expandRuns.length >= Math.min(cycles, Math.ceil(frames / 420) - 1),
    { expandRuns: trace.expandRuns.length, frames, ...dil },
  );
}

// (1) 압축 종료 후 휴지 36f: expand가 끝난 프레임부터 정확히 36프레임 뒤에 재발동.
{
  const player = { x: 240, y: 240 };
  const engine = createVoidEngine();
  startVoidPattern(engine, 'compress', 'impossible', 4, player, {});
  for (let i = 0; i < COMPRESS_PATTERN_FRAMES; i += 1) stepVoid(engine, 'impossible', player, {});
  equal('expand 414f 후 phase idle', engine.compress.phase, 'idle');
  check('expand 완료 직후에는 재발동 불가(게이트)', !voidPatternDue(engine, 'compress'), engine.timers.compress);
  let rest = 0;
  while (!voidPatternDue(engine, 'compress') && rest < 200) {
    rest += 1;
    stepVoid(engine, 'impossible', player, {});
  }
  equal('압축 종료 후 휴지 정확히 36f', rest, VOID_COMPRESS_REST_FRAMES);
}

// (2) expand 중에는 게이트가 재발동을 막는다(쿨다운이 0으로 떨어진 뒤에도).
{
  const player = { x: 240, y: 240 };
  const engine = createVoidEngine();
  // 쿨다운 353f인 불가능 3단계: expand(343~414f) 중 354f에 타이머가 0이 된다.
  startVoidPattern(engine, 'compress', 'impossible', 3, player, {});
  for (let i = 0; i < 354; i += 1) stepVoid(engine, 'impossible', player, {});
  equal('354f(불가능 3단계) expand 중', engine.compress.phase, 'expand');
  equal('354f에 남은 쿨다운 0', engine.timers.compress, 0);
  check('쿨다운 0이어도 expand 중에는 재발동 불가', !voidPatternDue(engine, 'compress'), engine.compress.phase);
}

// (3) 불가능 3·4단계 — F-1이 보고된 핵심 시나리오.
{
  const cases: { label: string; stage: number; mods: VoidMods }[] = [
    { label: '불가능 3단계', stage: 3, mods: {} },
    { label: '불가능 4단계', stage: 4, mods: { bulletBonus: 4, cadenceScale: 0.92 } },
  ];
  for (const c of cases) {
    const trace = traceCompress('impossible', c.stage, c.mods, 1, 2000);
    checkCompressTrace(c.label, 'impossible', c.stage, c.mods, 2000, trace);
    // F-1 회귀 확인용: 예전 구현에서는 353f/325f 간격에 60.1px/117.3px가 났다.
    check(`${c.label} 재발동이 420f 주기로 4회 이상`, trace.starts.length >= 4, trace.starts);
  }
}

// (4) 최종 폭주 3구간(압축+반전, Beta 4.2.5부터 414f 창) — 창 안에서 재발동이 없어야 한다.
{
  const mods: VoidMods = { compressDepth: 0.56, pullScale: 1.05, cadenceScale: 0.7 };
  const window = traceCompress('impossible', 4, mods, 1, 414, ['compress', 'flip']);
  equal('폭주 3구간 414f 창 안 압축 발동 1회', window.starts.length, 1);
  check('폭주 3구간 414f 창 안 재발동 없음', window.starts.length <= 1, window.starts);
  check('폭주 3구간 프레임당 halfW 변화 ≤ 2.5px', window.maxJump <= 2.5, {
    maxJump: window.maxJump,
    frame: window.maxJumpFrame,
  });
  equal('폭주 3구간 최소 halfW 96px', window.minHalfW, 96);
  equal('폭주 3구간 414f 끝에 halfW 240 복귀(확장 완주)', window.finalHalfW, 240);
  // 창이 끝난 뒤에도 같은 조건으로 계속 돌리면 420f 주기와 expand 72f가 성립한다.
  const long = traceCompress('impossible', 4, mods, 1, 1600, ['compress', 'flip']);
  checkCompressTrace('폭주 3구간(연장 실행)', 'impossible', 4, mods, 1600, long);
}

// (5) 무한모드 1~13사이클 3·4단계 — 전 사이클에서 주기·확장 완주·튐 없음.
{
  const failuresBefore = failures.length;
  for (let cycle = 1; cycle <= 13; cycle += 1) {
    const mods = modsForCycle(cycle);
    for (const stage of [3, 4]) {
      const frames = 2000;
      const trace = traceCompress('impossible', stage, mods, cycle, frames);
      checkCompressTrace(`무한 ${cycle}사이클 ${stage}단계`, 'impossible', stage, mods, frames, trace);
    }
  }
  check('무한 1~13사이클 3·4단계 검사 26건', failures.length === failuresBefore, failures.slice(failuresBefore));
}

// (6) 4난이도 × 4단계(사이클 1) — 압축이 들어가는 모든 조합.
{
  for (const difficulty of ['easy', 'normal', 'hard', 'impossible'] as Difficulty[]) {
    for (const stage of [1, 2, 3, 4]) {
      const patterns = voidStagePatterns(stage, difficulty, 1);
      if (!patterns.includes('compress')) continue;
      const mods: VoidMods = difficulty === 'impossible' && stage === 4 ? { bulletBonus: 4, cadenceScale: 0.92 } : {};
      const trace = traceCompress(difficulty, stage, mods, 1, 1000);
      checkCompressTrace(`${difficulty} ${stage}단계`, difficulty, stage, mods, 1000, trace);
    }
  }
}

// (7) 연습(공간 압축·기본) 대조군 — 예고 30f가 더해져 주기는 450f(7.5초), 깊이는 그대로.
{
  const trace = traceCompress('normal', 1, {}, 1, 1000, ['compress']);
  checkCompressTrace('연습(공간 압축·기본)', 'normal', 1, {}, 1000, trace);
  const gaps = trace.starts.slice(1).map((f, i) => f - trace.starts[i]);
  check('연습 재발동 간격 450f(예고 30f 포함)', gaps.every((g) => g === 450), gaps);
  check('연습 최소 halfW 146.1px(변화 0)', Math.abs(trace.minHalfW - 240 * (1 - 0.38 * 1.03)) < 1e-9, trace.minHalfW);
}

// ── Beta 4.2.5 · F-4: 압축 30f 예고 — halfW·피해 불변, 패턴 414f ─────────────────
//
// 예고 동안 안전 영역은 240px 그대로여야 하고, 영역 밖에 서 있어도 피해가 들어가면 안 된다.
// 예고 종료 다음 프레임부터 기존 수축(0.75px/f)이 시작되는지 프레임 단위로 본다.
{
  const player = { x: 240, y: 240 };
  const engine = createVoidEngine();
  const events = startVoidPattern(engine, 'compress', 'impossible', 4, player, {});
  check('압축 시작 시 compressStart 이벤트', events.includes('compressStart'), events);
  equal('압축 시작 phase = warn', engine.compress.phase, 'warn');
  equal('예고 시작 halfW 240', engine.compress.halfW, 240);

  let warnFrames = 0;
  let halfWChanged = 0;
  for (let i = 0; i < 29; i += 1) {
    stepVoid(engine, 'impossible', player, {});
    warnFrames += 1;
    if (engine.compress.halfW !== 240) halfWChanged += 1;
  }
  equal('예고 29f 시점 phase warn 유지', engine.compress.phase, 'warn');
  equal('예고 중 halfW 변화 0건', halfWChanged, 0);
  stepVoid(engine, 'impossible', player, {});
  equal('예고 정확히 30f 후 phase shrink', engine.compress.phase, 'shrink');
  equal('예고 종료 프레임 halfW 240 유지', engine.compress.halfW, 240);
  stepVoid(engine, 'impossible', player, {});
  equal('수축 첫 프레임 halfW 239.25(0.75px 감소)', engine.compress.halfW, 240 * (1 - 0.6 / 192));
  check('예고 중 프레임 수 30', warnFrames + 1 === VOID_COMPRESS_WARN_FRAMES, warnFrames + 1);
}

// 예고 중에는 플레이어가 영역 밖에 있어도 피해·유예가 시작되지 않는다.
{
  const corner = { x: 466, y: 466 };
  const engine = createVoidEngine();
  startVoidPattern(engine, 'compress', 'impossible', 4, corner, {});
  let damage = 0;
  for (let i = 0; i < VOID_COMPRESS_WARN_FRAMES; i += 1) {
    damage += stepVoid(engine, 'impossible', corner, {}).damage;
  }
  equal('예고 중 압축 피해 0', damage, 0);
  equal('예고 중 outTimer 0', engine.compress.outTimer, 0);
  equal('예고 종료 후에도 halfW 240', engine.compress.halfW, 240);
}

// 1주기 414f의 단계 분포: warn 30 / shrink 192 / hold 120 / expand 72.
{
  const player = { x: 240, y: 240 };
  const engine = createVoidEngine();
  startVoidPattern(engine, 'compress', 'impossible', 4, player, {});
  const counts: Record<string, number> = { warn: 0, shrink: 0, hold: 0, expand: 0, idle: 0 };
  let minHalfW = Number.POSITIVE_INFINITY;
  for (let i = 1; i <= VOID_COMPRESS_PATTERN_FRAMES; i += 1) {
    const before = engine.compress.phase;
    stepVoid(engine, 'impossible', player, {});
    counts[before] = (counts[before] ?? 0) + 1;
    minHalfW = Math.min(minHalfW, engine.compress.halfW);
  }
  equal(`압축 1주기 ${VOID_COMPRESS_PATTERN_FRAMES}f`, VOID_COMPRESS_PATTERN_FRAMES, 414);
  equal('예고 30f', counts.warn, VOID_COMPRESS_WARN_FRAMES);
  equal('수축 192f', counts.shrink, VOID_COMPRESS_SHRINK_FRAMES);
  equal('유지 120f', counts.hold, VOID_COMPRESS_HOLD_FRAMES);
  equal('확장 72f', counts.expand, VOID_COMPRESS_EXPAND_FRAMES);
  equal('1주기 후 phase idle', engine.compress.phase, 'idle');
  equal('최소 halfW 96px(깊이 0.6 불변)', minHalfW, 96);
}

// 예고 렌더: 전체 아레나 테두리 + "공간 압축 예고" 라벨, 수축과 다른 그림이어야 한다.
type RenderCapture = { strokeRects: { x: number; y: number; w: number; h: number }[]; texts: string[]; fills: number };
function captureRender(engine: VoidEngine): RenderCapture {
  const capture: RenderCapture = { strokeRects: [], texts: [], fills: 0 };
  const proxy = new Proxy({} as Record<string, unknown>, {
    get(target, key) {
      if (key === 'strokeRect') return (x: number, y: number, w: number, h: number) => { capture.strokeRects.push({ x, y, w, h }); };
      if (key === 'fillText') return (text: string) => { capture.texts.push(text); };
      if (key === 'fillRect') return () => { capture.fills += 1; };
      if (key === 'createRadialGradient' || key === 'createLinearGradient') return () => ({ addColorStop() {} });
      if (/^create.*Gradient$/.test(String(key))) return () => ({ addColorStop() {} });
      if (key === 'measureText') return () => ({ width: 10 });
      if (key in target) return target[key];
      return () => {};
    },
    set(target, key, value) { target[key as string] = value; return true; },
  });
  drawVoidStructures(proxy as unknown as CanvasRenderingContext2D, engine, 12);
  return capture;
}

{
  const player = { x: 240, y: 240 };
  const engine = createVoidEngine();
  startVoidPattern(engine, 'compress', 'impossible', 4, player, {});
  stepVoid(engine, 'impossible', player, {});
  const warnView = captureRender(engine);
  check('예고 화면에 "공간 압축 예고" 라벨', warnView.texts.includes('공간 압축 예고'), warnView.texts);
  check(
    '예고 테두리가 전체 아레나(480×480)',
    warnView.strokeRects.some((r) => r.w === 474 && r.h === 474),
    warnView.strokeRects.slice(0, 3),
  );
  equal('예고 중에는 바깥 어둠 오버레이 없음', warnView.fills, 0);

  for (let i = 0; i < 200; i += 1) stepVoid(engine, 'impossible', player, {});
  equal('200f 후 수축/유지 중', ['shrink', 'hold'].includes(engine.compress.phase), true);
  const shrinkView = captureRender(engine);
  check('수축 화면에는 예고 라벨 없음', !shrinkView.texts.includes('공간 압축 예고'), shrinkView.texts);
  check(
    '수축 테두리는 안전 영역 크기(<474)',
    shrinkView.strokeRects.some((r) => r.w < 400),
    shrinkView.strokeRects.slice(0, 3),
  );
}

// ── Beta 4.2.4 · A안: 폭주 3구간 완결, 구간 경계 점프 0 (Beta 4.2.5: 414f) ───────
//
// 360f 창에서는 확장이 49f에서 잘려 다음 구간 엔진이 halfW 240으로 시작할 때 48px 점프가 났다.
// 3구간을 384f로 늘려 시간표 자체를 고쳤고(4.2.4), F-4 예고 30f를 더해 414f가 됐다(4.2.5).
// `VoidBattle.tsx`의 stepRampage() 호출 순서(구간 전환 시 새 엔진 + 패턴 시작 → maintainPatterns
// → stepVoid)를 그대로 재현해 매 프레임 halfW를 잰다.
equal('폭주 총 길이 1,374f(22.9초)', VOID_RAMPAGE_DURATION, 1374);
{
  const durations = VOID_RAMPAGE_PHASES.map((phase) => phase.duration);
  const sum = durations.reduce((acc, d) => acc + d, 0);
  equal('폭주 총 길이 = 구간 duration 합', VOID_RAMPAGE_DURATION, sum);
  check(
    '폭주 5구간 시작 프레임 [0, 240, 600, 1014, 1194]',
    JSON.stringify(VOID_RAMPAGE_STARTS) === JSON.stringify([0, 240, 600, 1014, 1194]),
    VOID_RAMPAGE_STARTS,
  );
  check(
    '폭주 구간 duration [240, 360, 414, 180, 180]',
    JSON.stringify(durations) === JSON.stringify([240, 360, 414, 180, 180]),
    durations,
  );
  equal('폭주 3구간 414f(예고 30 + 수축 192 + 유지 120 + 확장 72)', durations[2], COMPRESS_PATTERN_FRAMES);
  check(
    '폭주 구간 경계 연속(겹침·빈틈 0)',
    VOID_RAMPAGE_STARTS.every((start, i) => (i === 0 ? start === 0 : start === VOID_RAMPAGE_STARTS[i - 1] + durations[i - 1])),
    VOID_RAMPAGE_STARTS,
  );
  equal(
    '마지막 구간 끝 = 폭주 총 길이',
    VOID_RAMPAGE_STARTS[VOID_RAMPAGE_STARTS.length - 1] + durations[durations.length - 1],
    VOID_RAMPAGE_DURATION,
  );
  equal('예고 120f 유지', VOID_RAMPAGE_WARNING, 120);
}

type RampageFrame = { tick: number; run: number; phase: number; compressPhase: string; halfW: number };

/** 폭주 1회(예고 120f + 1,374f)를 실제 루프 순서로 돌린다. 플레이어는 안전 영역 중앙 고정. */
function traceRampage(): {
  frames: RampageFrame[];
  phasesSeen: number[];
  maxJump: number;
  maxJumpRun: number;
  maxJumpPhase: number;
  boundaryJump: (run: number) => number | null;
  halfWAt: (run: number) => number | null;
} {
  const player = { x: 240, y: 240 };
  let engine = createVoidEngine();
  let patterns: VoidPattern[] = [];
  let mods: VoidMods = {};
  let phaseIndex = -1;
  const frames: RampageFrame[] = [];
  const phasesSeen: number[] = [];
  const jumps = new Map<number, number>();
  let maxJump = 0;
  let maxJumpRun = -1;
  let maxJumpPhase = -1;
  let prevHalfW = engine.compress.halfW;
  let tick = 0;
  for (;;) {
    tick += 1;
    // 예열 구간도 컴포넌트는 stepVoid를 돌린다(패턴 없음 → halfW 240 유지).
    if (tick < VOID_RAMPAGE_WARNING) {
      stepVoid(engine, 'impossible', player, mods);
      const halfW = engine.compress.halfW;
      const jump = Math.abs(halfW - prevHalfW);
      if (jump > maxJump) {
        maxJump = jump;
        maxJumpRun = -1;
        maxJumpPhase = phaseIndex;
      }
      frames.push({ tick, run: -1, phase: phaseIndex, compressPhase: engine.compress.phase, halfW });
      prevHalfW = halfW;
      continue;
    }
    const run = tick - VOID_RAMPAGE_WARNING;
    if (run >= VOID_RAMPAGE_DURATION) break;
    const next = VOID_RAMPAGE_PHASES.findIndex(
      (phase, index) => run >= VOID_RAMPAGE_STARTS[index] && run < VOID_RAMPAGE_STARTS[index] + phase.duration,
    );
    if (next >= 0 && next !== phaseIndex) {
      phaseIndex = next;
      engine = createVoidEngine();
      const phase = VOID_RAMPAGE_PHASES[next];
      patterns = phase.patterns;
      mods = phase.mods;
      phasesSeen.push(next);
      for (const pattern of patterns) {
        startVoidPattern(engine, pattern, 'impossible', 4, player, mods);
      }
    }
    for (const pattern of patterns) {
      if (!voidPatternDue(engine, pattern)) continue;
      startVoidPattern(engine, pattern, 'impossible', 4, player, mods);
    }
    const compressPhase = engine.compress.phase;
    stepVoid(engine, 'impossible', player, mods);
    const halfW = engine.compress.halfW;
    const jump = Math.abs(halfW - prevHalfW);
    if (jump > maxJump) {
      maxJump = jump;
      maxJumpRun = run;
      maxJumpPhase = phaseIndex;
    }
    jumps.set(run, jump);
    frames.push({ tick, run, phase: phaseIndex, compressPhase, halfW });
    prevHalfW = halfW;
  }
  return {
    frames,
    phasesSeen,
    maxJump,
    maxJumpRun,
    maxJumpPhase,
    boundaryJump: (run: number) => (jumps.has(run) ? jumps.get(run)! : null),
    halfWAt: (run: number) => {
      const frame = frames.find((f) => f.run === run);
      return frame ? frame.halfW : null;
    },
  };
}

{
  const trace = traceRampage();
  const attacks = trace.frames.filter((f) => f.run >= 0);
  equal('폭주 공격 1,374f 진행', attacks.length, VOID_RAMPAGE_DURATION);
  check('폭주 5구간 순서대로 진입', JSON.stringify(trace.phasesSeen) === JSON.stringify([0, 1, 2, 3, 4]), trace.phasesSeen);

  // 3구간(600~1014f)의 압축 단계 분포 — 프레임 시작 시점 phase 기준.
  const p3 = attacks.filter((f) => f.run >= VOID_RAMPAGE_STARTS[2] && f.run < VOID_RAMPAGE_STARTS[2] + VOID_RAMPAGE_PHASES[2].duration);
  const count = (phase: string) => p3.filter((f) => f.compressPhase === phase).length;
  equal('폭주 3구간 창 414f', p3.length, 414);
  equal('폭주 3구간 예고 30f(수축 전 0.5초)', count('warn'), 30);
  equal('폭주 3구간 수축 192f', count('shrink'), 192);
  equal('폭주 3구간 유지 120f', count('hold'), 120);
  equal('폭주 3구간 확장 72f(창 안 완주)', count('expand'), 72);
  equal('폭주 3구간 idle 0f(쉬는 틈 없이 압박)', count('idle'), 0);
  // 예고 30f는 halfW 240을 유지해야 한다.
  const warnFrames = p3.filter((f) => f.compressPhase === 'warn');
  check('폭주 3구간 예고 중 halfW 240 불변', warnFrames.every((f) => f.halfW === 240), warnFrames.map((f) => f.halfW).slice(0, 5));
  const p3Min = Math.min(...p3.map((f) => f.halfW));
  equal('폭주 3구간 최소 halfW 96px(깊이 0.6 불변)', p3Min, 96);
  const p3Last = p3[p3.length - 1].halfW;
  equal('폭주 3구간 마지막 프레임 halfW 240(전체 열림)', p3Last, 240);

  // 구간 경계: 새 엔진이 halfW 240으로 시작하므로 직전 프레임과의 차가 곧 경계 점프다.
  // 600f는 3구간 예고 첫 프레임이라 벽이 아예 움직이지 않는다(점프 0).
  for (const start of [240, 600, 1014, 1194]) {
    const jump = trace.boundaryJump(start) ?? Number.NaN;
    check(
      `폭주 ${VOID_RAMPAGE_STARTS.indexOf(start) + 1}구간 경계(${start}f) halfW 변화 ≤ 2.5px`,
      jump <= 2.5,
      { jump, halfW: trace.halfWAt(start) },
    );
  }
  equal('폭주 3구간 경계(1014f) 점프 0px — 48px 튐 제거', trace.boundaryJump(1014), 0);
  equal('폭주 2구간 경계(240f) 점프 0px', trace.boundaryJump(240), 0);
  equal('폭주 5구간 경계(1194f) 점프 0px', trace.boundaryJump(1194), 0);
  equal('4구간 진입 halfW 240', trace.halfWAt(1014), 240);
  equal('5구간 진입 halfW 240', trace.halfWAt(1194), 240);

  check(
    '폭주 전 구간 경계 포함 프레임당 halfW 변화 ≤ 2.5px',
    trace.maxJump <= 2.5,
    { maxJump: trace.maxJump, run: trace.maxJumpRun, phase: trace.maxJumpPhase },
  );
  check(
    '폭주 프레임당 halfW 100px 초과 점프 0건',
    !(trace.maxJump > 100),
    { maxJump: trace.maxJump, run: trace.maxJumpRun },
  );
  // 이론값: 수축 240×0.6/192 = 0.75px/f, 확장 240×0.6/72 = 2.0px/f.
  check('폭주 최대 halfW 변화 = 확장 2.0px/f', Math.abs(trace.maxJump - 2) < 1e-9, trace.maxJump);
}

// ── Beta 4.2.6 · 붕괴 재발동 하한: 폭주 1·4·5구간 폭발 복구 ──────────────────
//
// Beta 4.2.5까지 폭주 1·4·5구간은 cadence(0.55/0.55/0.5) 때문에 붕괴 재발동 간격이
// 106·106·97f로 차지(120f)보다 짧아, 차지가 끝나기 전에 다시 시작돼 `collapseBlast`가 0회였다.
// 하한 121f를 두어 폭발이 먼저 나도록 고쳤고, 불가능 1~4단계(178~193f)는 영향이 없어야 한다.
equal('붕괴 차지 120f 불변', VOID_COLLAPSE_CHARGE_FRAMES, 120);
equal('붕괴 재발동 하한 = 차지 + 1 = 121f', VOID_COLLAPSE_MIN_INTERVAL_FRAMES, 121);
check(
  '붕괴 재발동 하한 > 차지(폭발 전 리셋 금지)',
  VOID_COLLAPSE_MIN_INTERVAL_FRAMES > VOID_COLLAPSE_CHARGE_FRAMES,
  { min: VOID_COLLAPSE_MIN_INTERVAL_FRAMES, charge: VOID_COLLAPSE_CHARGE_FRAMES },
);

type CollapseTiming = { charge: number[]; blast: number[] };

function emptyTiming(): CollapseTiming {
  return { charge: [], blast: [] };
}

function collectCollapse(timing: CollapseTiming, events: VoidEvent[], frame: number): void {
  if (events.includes('collapseCharge')) timing.charge.push(frame);
  if (events.includes('collapseBlast')) timing.blast.push(frame);
}

/** 불가능 단계 창을 실제 루프 순서(maintainPatterns → stepVoid)로 돌려 붕괴 발동 프레임을 모은다. */
function traceStageCollapse(difficulty: Difficulty, stage: number, patterns: VoidPattern[], mods: VoidMods, frames = 540): CollapseTiming {
  const player = { x: 240, y: 240 };
  const engine = createVoidEngine();
  const timing = emptyTiming();
  const first: VoidEvent[] = [];
  for (const pattern of patterns) first.push(...startVoidPattern(engine, pattern, difficulty, stage, player, mods));
  const res = stepVoid(engine, difficulty, player, mods);
  collectCollapse(timing, first.concat(res.events), 0);
  for (let frame = 1; frame < frames; frame++) {
    const events: VoidEvent[] = [];
    for (const pattern of patterns) {
      if (!voidPatternDue(engine, pattern)) continue;
      events.push(...startVoidPattern(engine, pattern, difficulty, stage, player, mods));
    }
    const step = stepVoid(engine, difficulty, player, mods);
    collectCollapse(timing, events.concat(step.events), frame);
  }
  return timing;
}

/** 폭주 1회를 실제 루프 순서로 돌려 구간별 붕괴 발동 프레임(폭주 시작=0)을 모은다. */
function traceRampageCollapse(): CollapseTiming[] {
  const player = { x: 240, y: 240 };
  let engine = createVoidEngine();
  let patterns: VoidPattern[] = [];
  let mods: VoidMods = {};
  let phaseIndex = -1;
  const out = VOID_RAMPAGE_PHASES.map(() => emptyTiming());
  for (let tick = 1; ; tick++) {
    if (tick < VOID_RAMPAGE_WARNING) {
      stepVoid(engine, 'impossible', player, mods);
      continue;
    }
    const run = tick - VOID_RAMPAGE_WARNING;
    if (run >= VOID_RAMPAGE_DURATION) break;
    const next = VOID_RAMPAGE_PHASES.findIndex(
      (phase, index) => run >= VOID_RAMPAGE_STARTS[index] && run < VOID_RAMPAGE_STARTS[index] + phase.duration,
    );
    const events: VoidEvent[] = [];
    if (next >= 0 && next !== phaseIndex) {
      phaseIndex = next;
      engine = createVoidEngine();
      const phase = VOID_RAMPAGE_PHASES[next];
      patterns = phase.patterns;
      mods = phase.mods;
      for (const pattern of patterns) {
        events.push(...startVoidPattern(engine, pattern, 'impossible', 4, player, mods));
      }
    }
    for (const pattern of patterns) {
      if (!voidPatternDue(engine, pattern)) continue;
      events.push(...startVoidPattern(engine, pattern, 'impossible', 4, player, mods));
    }
    const step = stepVoid(engine, 'impossible', player, mods);
    collectCollapse(out[phaseIndex], events.concat(step.events), run);
  }
  return out;
}

{
  const rampage = traceRampageCollapse();
  for (const index of [0, 3, 4]) {
    const start = VOID_RAMPAGE_STARTS[index];
    const timing = rampage[index];
    const local = (frames: number[]) => frames.map((run) => run - start);
    equal(`폭주 ${index + 1}구간 붕괴 차지(구간 시작=0) [0, 121]`, JSON.stringify(local(timing.charge)), '[0,121]');
    equal(`폭주 ${index + 1}구간 붕괴 폭발(구간 시작=0) [119]`, JSON.stringify(local(timing.blast)), '[119]');
    check(
      `폭주 ${index + 1}구간 폭발이 다음 차지보다 먼저(간격 하한 동작)`,
      timing.blast.length === 1 && timing.charge.length > 1 && timing.blast[0] < timing.charge[1],
      timing,
    );
  }
  check('폭주 2구간은 붕괴 패턴이 없다(궤도 전용)', rampage[1].charge.length === 0 && rampage[1].blast.length === 0, rampage[1]);
  check('폭주 3구간은 붕괴 패턴이 없다(압축+반전)', rampage[2].charge.length === 0 && rampage[2].blast.length === 0, rampage[2]);
  // 폭발은 차지 시작 + 119f에 나고, 재발동은 +121f다(실측 프레임 순서).
  equal('붕괴 차지→폭발 119f(전 난이도 공통)', rampage[0].blast[0] - rampage[0].charge[0], 119);
}

{
  // 불가능 1~4단계는 하한(121f)보다 간격이 길어 타이밍이 그대로여야 한다.
  const stage1 = traceStageCollapse('impossible', 1, ['collapse', 'flip'], {});
  equal('불가능 1단계 차지 프레임 불변 [0, 193, 386]', JSON.stringify(stage1.charge), '[0,193,386]');
  equal('불가능 1단계 폭발 프레임 불변 [119, 312, 505]', JSON.stringify(stage1.blast), '[119,312,505]');
  const stage2 = traceStageCollapse('impossible', 2, ['orbit', 'collapse'], {});
  equal('불가능 2단계 차지 프레임 불변 [0, 193, 386]', JSON.stringify(stage2.charge), '[0,193,386]');
  equal('불가능 2단계 폭발 프레임 불변 [119, 312, 505]', JSON.stringify(stage2.blast), '[119,312,505]');
  const stage4 = traceStageCollapse('impossible', 4, ['collapse', 'orbit', 'compress', 'flip'], { bulletBonus: 4, cadenceScale: 0.92 });
  equal('불가능 4단계 차지 프레임 불변 [0, 178, 356, 534]', JSON.stringify(stage4.charge), '[0,178,356,534]');
  equal('불가능 4단계 폭발 프레임 불변 [119, 297, 475]', JSON.stringify(stage4.blast), '[119,297,475]');
  check('불가능 단계는 매 차지가 폭발로 이어진다', stage1.blast.length === stage1.charge.length && stage4.blast.length === 3, {
    stage1: stage1.blast.length,
    stage4: stage4.blast.length,
  });
}

{
  // 재발동 타이머 = max(round(230 × cadence), 121). 하한에 걸리는 곳은 폭주 1·4·5구간뿐이다.
  const timerCases: Array<{ label: string; difficulty: Difficulty; stage: number; mods: VoidMods; expected: number }> = [
    { label: '쉬움(쿨다운 지배)', difficulty: 'easy', stage: 1, mods: {}, expected: 288 },
    { label: '보통', difficulty: 'normal', stage: 1, mods: {}, expected: 230 },
    { label: '어려움', difficulty: 'hard', stage: 1, mods: {}, expected: 212 },
    { label: '불가능 1~3단계', difficulty: 'impossible', stage: 1, mods: {}, expected: 193 },
    { label: '불가능 4단계', difficulty: 'impossible', stage: 4, mods: { bulletBonus: 4, cadenceScale: 0.92 }, expected: 178 },
    // 무한모드는 단계 수치를 더하지 않고 사이클 행 값만 쓴다(cadence 0.84 × 0.85 = 0.714 → 164f).
    { label: '무한 12사이클', difficulty: 'impossible', stage: 4, mods: { cadenceScale: 0.85, bulletBonus: 4, speedScale: 1.1, compressDepth: 0, pullScale: 1 }, expected: 164 },
    { label: '폭주 1구간(하한)', difficulty: 'impossible', stage: 4, mods: VOID_RAMPAGE_PHASES[0].mods, expected: 121 },
    { label: '폭주 4구간(하한)', difficulty: 'impossible', stage: 4, mods: VOID_RAMPAGE_PHASES[3].mods, expected: 121 },
    { label: '폭주 5구간(하한)', difficulty: 'impossible', stage: 4, mods: VOID_RAMPAGE_PHASES[4].mods, expected: 121 },
  ];
  for (const item of timerCases) {
    const engine = createVoidEngine();
    startVoidPattern(engine, 'collapse', item.difficulty, item.stage, { x: 240, y: 300 }, item.mods);
    equal(`붕괴 재발동 타이머 — ${item.label}`, engine.timers.collapse, item.expected);
    check(`붕괴 재발동 타이머 > 차지 — ${item.label}`, engine.timers.collapse > VOID_COLLAPSE_CHARGE_FRAMES, engine.timers.collapse);
  }
  // 불가능 4단계 cadence 확인: 0.84 × 0.92 = 0.7728 → round(177.7) = 178f(하한 영향 없음).
  equal('불가능 4단계 cadence 원값', Math.round(230 * 0.84 * 0.92), 178);
}

// ── CMD-20261211-026: 궤도 파동 30f 예고 + 동시 파동 상한 3 ───────────────────
{
  equal('궤도 예고 30f(0.5초)', VOID_ORBIT_WARN_FRAMES, 30);
  equal('동시 궤도 파동 상한 3', VOID_ORBIT_MAX_WAVES, 3);
  equal('정리 잔상 12f', VOID_ORBIT_DISSOLVE_FRAMES, 12);
}
{
  // 패턴 시작 시 즉시 생성되지 않고, 정확히 30f 뒤에 생성되어야 한다.
  const engine = createVoidEngine();
  const player = { x: 240, y: 380 };
  const events = startVoidPattern(engine, 'orbit', 'impossible', 2, player, {});
  check('궤도 시작 시 orbitWarn 이벤트', events.includes('orbitWarn'), events);
  check('궤도 시작 시 orbitWave 이벤트 없음', !events.includes('orbitWave'), events);
  check('궤도 시작 프레임에 궤도탄 0발(예고만)', engine.bullets.length === 0, engine.bullets.length);
  equal('예고 타이머 30f', engine.orbit.warnTimer, 30);
  const spawnTicks: number[] = [];
  let prevOrbit = 0;
  for (let f = 1; f <= 240; f++) {
    const r = stepVoid(engine, 'impossible', player, {});
    if (r.events.includes('orbitWave')) spawnTicks.push(f);
    const orbiting = engine.bullets.filter((b) => b.orbit).length;
    if (f === 29) check('예고 29f까지 궤도탄 0발', orbiting === 0, orbiting);
    prevOrbit = orbiting;
  }
  check('첫 파동 생성 프레임 31f(패턴 시작 프레임은 그리지 않으므로 예고 30프레임 노출)', spawnTicks[0] === 31, spawnTicks);
  check('파동 생성 시 탄환이 생겼다', prevOrbit > 0, prevOrbit);
}
{
  // 예고 도형 좌표 = 실제 생성 좌표 (렌더가 predictOrbitWave로 그리는 값을 고정).
  const engine = createVoidEngine();
  const player = { x: 240, y: 380 };
  startVoidPattern(engine, 'orbit', 'impossible', 2, player, {});
  let predicted: ReturnType<typeof predictOrbitWave> = null;
  let spawned: Array<{ x: number; y: number }> = [];
  for (let f = 1; f <= 60; f++) {
    if (engine.orbit.warnTimer === 1) predicted = predictOrbitWave(engine);
    const before = new Set(engine.bullets);
    const r = stepVoid(engine, 'impossible', player, {});
    if (r.events.includes('orbitWave')) {
      // 생성 직후 좌표를 스냅숏한다(탄환은 이후 프레임에서 회전하므로 객체를 그대로 비교하면 어긋난다).
      spawned = engine.bullets.filter((b) => !before.has(b)).map((b) => ({ x: b.x, y: b.y }));
    }
  }
  check('예고 프리뷰 계산됨', predicted !== null);
  check('예고 탄환 수 = 생성 탄환 수', predicted?.bullets.length === spawned.length, {
    preview: predicted?.bullets.length,
    spawned: spawned.length,
  });
  let maxDiff = 0;
  for (let i = 0; i < Math.min(predicted?.bullets.length ?? 0, spawned.length); i++) {
    maxDiff = Math.max(maxDiff, Math.hypot(predicted!.bullets[i].x - spawned[i].x, predicted!.bullets[i].y - spawned[i].y));
  }
  check('예고 좌표와 생성 좌표 일치(오차 < 0.001px)', maxDiff < 0.001, maxDiff);
}
{
  // 동시 파동 상한: 4번째 파동이 생기면 가장 오래된 파동의 궤도탄만 정리된다.
  const engine = createVoidEngine();
  const player = { x: 240, y: 380 };
  const mods: VoidMods = { bulletBonus: 4, cadenceScale: 0.92 };
  startVoidPattern(engine, 'orbit', 'impossible', 4, player, mods);
  let waves = 0;
  let maxWaveIds = 0;
  let dissolveSeen = 0;
  let lastWarnTick = -1;
  const warnToSpawn: number[] = [];
  for (let f = 1; f <= 900; f++) {
    // 실제 컴포넌트의 maintainPatterns와 같은 순서로 재발동한다.
    if (voidPatternDue(engine, 'orbit')) {
      const ev = startVoidPattern(engine, 'orbit', 'impossible', 4, player, mods);
      if (ev.includes('orbitWarn')) lastWarnTick = f;
    }
    const r = stepVoid(engine, 'impossible', player, mods);
    if (r.events.includes('orbitWave')) {
      waves += 1;
      if (lastWarnTick >= 0) warnToSpawn.push(f - lastWarnTick);
    }
    maxWaveIds = Math.max(maxWaveIds, engine.orbit.activeWaves.length);
    if (engine.orbit.dissolve.length > 0) dissolveSeen += 1;
  }
  check('파동이 4회 이상 생성됐다(상한 시험 전제)', waves >= 4, waves);
  check('재발동 예고→생성 간격이 모두 30f', warnToSpawn.length >= 3 && warnToSpawn.every((d) => d === 30), warnToSpawn);
  check('동시 활성 파동 ≤ 3', maxWaveIds <= 3, maxWaveIds);
  check('정리 잔상이 발생했다', dissolveSeen > 0, dissolveSeen);
  const orbitIds = new Set<number>();
  for (const b of engine.bullets) if (b.orbit && b.orbit.wave !== undefined) orbitIds.add(b.orbit.wave);
  check('궤도탄 파동 종류 ≤ 3', orbitIds.size <= 3, [...orbitIds]);
}

// 궤도 예고 렌더: 예고 중에는 예상 생성 위치에 점선 링·유령 탄환·"궤도 예고" 라벨이 그려진다.
{
  const player = { x: 240, y: 300 };
  const engine = createVoidEngine();
  startVoidPattern(engine, 'orbit', 'normal', 1, player, {});
  for (let i = 0; i < 5; i += 1) stepVoid(engine, 'normal', player, {});
  const predicted = predictOrbitWave(engine);
  const arcs: Array<{ x: number; y: number; r: number }> = [];
  const texts: string[] = [];
  const proxy = new Proxy({} as Record<string, unknown>, {
    get(target, key) {
      if (key === 'arc') return (x: number, y: number, r: number) => { arcs.push({ x, y, r }); };
      if (key === 'fillText') return (text: string) => { texts.push(text); };
      if (key === 'createRadialGradient' || key === 'createLinearGradient') return () => ({ addColorStop() {} });
      if (key === 'measureText') return () => ({ width: 10 });
      if (key in target) return target[key];
      return () => {};
    },
    set(target, key, value) { target[key as string] = value; return true; },
  });
  drawVoidStructures(proxy as unknown as CanvasRenderingContext2D, engine, engine.tick);
  check('예고 중 "궤도 예고" 라벨', texts.includes('궤도 예고'), texts);
  const atPreview = arcs.filter((a) => predicted && Math.abs(a.x - predicted.core.x) < 0.51 && Math.abs(a.y - predicted.core.y) < 0.51);
  check('예고 링이 예상 생성 위치에 그려진다(76/98)', atPreview.some((a) => a.r === 76) && atPreview.some((a) => a.r === 98), atPreview);
  check('유령 탄환이 예고 위치에 그려진다', arcs.filter((a) => a.r < 5 && predicted && Math.abs(Math.hypot(a.x - predicted.core.x, a.y - predicted.core.y) - 76) < 3).length > 0, arcs.filter((a) => a.r < 5).length);
  // 예고가 끝난 뒤에는 라벨이 남지 않는다(상시 링 그림과 구분).
  for (let i = 0; i < 30; i += 1) stepVoid(engine, 'normal', player, {});
  const textsAfter: string[] = [];
  const proxy2 = new Proxy({} as Record<string, unknown>, {
    get(target, key) {
      if (key === 'fillText') return (text: string) => { textsAfter.push(text); };
      if (key === 'createRadialGradient' || key === 'createLinearGradient') return () => ({ addColorStop() {} });
      if (key === 'measureText') return () => ({ width: 10 });
      if (key in target) return target[key];
      return () => {};
    },
    set(target, key, value) { target[key as string] = value; return true; },
  });
  drawVoidStructures(proxy2 as unknown as CanvasRenderingContext2D, engine, engine.tick);
  equal('생성 뒤에는 예고 라벨 없음', textsAfter.includes('궤도 예고'), false);
}

// ── 결과 ──────────────────────────────────────────────────────────────────
if (failures.length > 0) {
  console.error(`✗ ${failures.length}건 실패 / ${passed}건 통과`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`✓ voidBoss 테스트 ${passed}건 모두 통과`);
