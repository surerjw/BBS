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
  type VoidBullet,
  type VoidMods,
} from '../src/game/voidBoss';
import { drawVoidCollapse } from '../src/game/voidRender';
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

// ── 결과 ──────────────────────────────────────────────────────────────────
if (failures.length > 0) {
  console.error(`✗ ${failures.length}건 실패 / ${passed}건 통과`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`✓ voidBoss 테스트 ${passed}건 모두 통과`);
