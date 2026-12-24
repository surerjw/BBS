/**
 * `src/game/mirrorGenerator.ts` 테스트 (Beta 6.0.0).
 *
 * 실행: npm run test:mirror-generator
 *
 * 검증
 * - 16개 난이도×단계 계획이 스케줄러에서 **블록 누락 없이** 전개되고 공정성 필터를 통과하는가
 * - 생성 결과가 엔진 `mirrorProgram`과 프레임 단위로 같은가(차이 0)
 * - 결정론(같은 입력 → 같은 해시), 플레이어 위치가 달라도 규칙을 지키는가
 * - 규칙별 **고장 사례**를 검사기가 잡아내는가(완화 금지)
 * - M1의 40px 지속 통로(설계 요구)와 단계 4 혼합 프로그램의 통로를 실제 판정으로 재는가
 * - G1은 미러 전용 분할 창 340px(Beta 6.3.0 P1, 원본 300px)에서 띠 간격 46px·통과 폭 32px(어려움·불가능)임을 기록하는가
 */
import {
  MIRROR_ATTACK_IDS,
  MIRROR_ENDLESS_NEW_WARNING_MIN,
  MIRROR_G1_SPAN,
  MIRROR_M_ACTIVE,
  MIRROR_MAX_ACTIVE_UNITS,
  MIRROR_MAX_CONCURRENT_ATTACKS,
  MIRROR_MAX_RESIDUAL_C1_UNITS,
  MIRROR_STAGE_PLANS,
  MIRROR_WINDOW,
  gearSlashBars,
  makeC1,
  makeM1,
  mirrorConcurrencyAt,
  mirrorConcurrentWarnings,
  mirrorEndlessParams,
  mirrorProgram,
  mirrorWarningCap,
  scheduleMirrorPlan,
  validateMirrorProgram,
  type MirrorProgram,
  type MirrorStagePlan,
} from '../src/game/mirrorBoss';
import {
  MIRROR_GENERATOR_VERSION,
  diffGeneratedAgainstOfficial,
  diffGeneratedEndlessAgainstOfficial,
  generateMirrorEndlessPrograms,
  generateMirrorStagePrograms,
  mirrorFairnessFilter,
  mirrorProgramHash,
} from '../src/game/mirrorGenerator';
import { analyzeProgram, corridorMargin, survivalDP } from './mirrorDodgeHarness';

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

function near(name: string, actual: number, expected: number, tol: number): void {
  check(name, Math.abs(actual - expected) <= tol, { actual, expected, tol });
}

// Beta 6.3.0 P2 — 확정 동시 공격 규칙(현재 ≤2 · 이전 C1 잔존 ≤2 · 전체 ≤3) 피크.
function concurrencyPeaks(program: MirrorProgram): { current: number; residual: number; total: number; tableBad: boolean } {
  let current = 0;
  let residual = 0;
  let total = 0;
  let tableBad = false;
  for (let t = 0; t < program.window; t += 1) {
    const c = mirrorConcurrencyAt(program, t);
    current = Math.max(current, c.current);
    residual = Math.max(residual, c.residualC1);
    total = Math.max(total, c.total);
    if (c.current > 2 || c.residualC1 > 2 || c.total > 3 || (c.current === 2 && c.residualC1 > 1)) tableBad = true;
  }
  return { current, residual, total, tableBad };
}

const PLAYER = { x: 240, y: 380 };
const STAGE_RESULTS = generateMirrorStagePrograms(PLAYER);

// ── 1. 16개 계획 — 블록 누락 없이 전개 ───────────────────────────────────────
equal('생성기 버전 2', MIRROR_GENERATOR_VERSION, 2);
equal('단계 계획 16개', MIRROR_STAGE_PLANS.length, 16);
for (const r of STAGE_RESULTS) {
  const expectedUnits = r.plan.blocks.reduce((n, b) => n + b.entities.length, 0);
  equal(`${r.plan.key} 블록 누락 0`, r.program.units.length, expectedUnits);
  const fairness = mirrorFairnessFilter(r.program);
  check(`${r.plan.key} 공정성 필터 통과`, fairness.pass, fairness.checks.filter((c) => !c.pass));
  equal(`${r.plan.key} 규칙 위반 0`, validateMirrorProgram(r.program).length, 0);
  check(`${r.plan.key} 창·마감`, r.program.window === (r.plan.difficulty === 'impossible' ? MIRROR_WINDOW.impossible : MIRROR_WINDOW.normal));
}

// ── 2. 엔진 표와의 차이 0 ───────────────────────────────────────────────────
equal('생성 표 ↔ 엔진 표 차이 0행', diffGeneratedAgainstOfficial(PLAYER).length, 0);
equal('무한 표 차이 0행', diffGeneratedEndlessAgainstOfficial(6, PLAYER).length, 0);

// ── 3. 결정론·플레이어 위치 ─────────────────────────────────────────────────
{
  const a = generateMirrorStagePrograms(PLAYER).map((r) => mirrorProgramHash(r.program));
  const b = generateMirrorStagePrograms(PLAYER).map((r) => mirrorProgramHash(r.program));
  check('결정론 — 16개 해시 동일', a.every((h, i) => h === b[i]), { a, b });
  const positions = [
    { x: 60, y: 420 },
    { x: 420, y: 60 },
    { x: 240, y: 240 },
    { x: 30, y: 250 },
  ];
  for (const p of positions) {
    const out = generateMirrorStagePrograms(p);
    check(`플레이어 ${p.x},${p.y} — 전 프로그램 위반 0`, out.every((r) => validateMirrorProgram(r.program).length === 0), p);
  }
  // 플레이어가 위쪽이면 M1의 거울 반쪽도 뒤집힌다.
  const top = mirrorProgram('normal', 4, { x: 240, y: 120 });
  const bottom = mirrorProgram('normal', 4, { x: 240, y: 380 });
  const topUnit = top.units.find((u) => u.id === 'M1')!;
  const bottomUnit = bottom.units.find((u) => u.id === 'M1')!;
  check(
    '플레이어 위치가 M1 분할 방향을 정한다',
    topUnit.hit.kind === 'cracks' && bottomUnit.hit.kind === 'cracks' && topUnit.hit.side === 'top' && bottomUnit.hit.side === 'bottom',
  );
}

// ── 4. 고장 사례 검출 ──────────────────────────────────────────────────────
function brokenPlan(mutate: (plan: MirrorStagePlan) => MirrorStagePlan): MirrorProgram {
  const base = MIRROR_STAGE_PLANS.find((p) => p.key === 'normal-4')!;
  return scheduleMirrorPlan(mutate(structuredClone(base)), PLAYER);
}
{
  const v1Overlap = mirrorProgram('normal', 3, PLAYER);
  const v1s = v1Overlap.units.filter((u) => u.id === 'V1');
  v1s[1].warnStart = v1s[0].warnStart + 10;
  for (const a of v1s[1].activations) a.start = v1s[0].activations[0].start + 5;
  check('특이점 동시 2개 검출', validateMirrorProgram(v1Overlap).some((v) => v.rule === 'V1-단일'));

  const tooEarly = brokenPlan((p) => {
    p.blocks = [
      { id: 'M1', entities: ['body'], rest: 0 },
      { id: 'C1', entities: ['body'], rest: 0 },
      { id: 'G1', entities: ['body'], rest: 0 },
      { id: 'V1', entities: ['body'], rest: 0 },
      { id: 'C1', entities: ['body'], rest: 0 },
    ];
    return p;
  });
  check('마감 뒤 새 예고 검출(F-8)', validateMirrorProgram(tooEarly).some((v) => v.rule === 'F-8'));

  // M1 반전을 깨뜨린 프로그램은 엔진 검증기가 잡는다.
  const bad = mirrorProgram('normal', 4, PLAYER);
  const m1 = bad.units.find((u) => u.id === 'M1')!;
  if (m1.hit.kind === 'cracks') {
    m1.hit.lines[0][0] = { x: m1.hit.lines[0][0].x, y: m1.hit.lines[0][0].y + 3 };
  }
  check('M1 반전 위반 검출', validateMirrorProgram(bad).some((v) => v.rule === 'M1-반전'));

  // P2 동시 활성 위반 검출 — 같은 웨이브에 현재 활성 C1 3유닛을 강제로 만들면 검증기가 잡는다.
  const over = mirrorProgram('normal', 1, PLAYER);
  const extra = makeC1('body', 0, 'normal', 1, 1);
  extra.wave = 0;
  over.units.push(extra);
  check('P2 현재 활성 공격 3 검출', validateMirrorProgram(over).some((v) => v.rule === '동시공격'), validateMirrorProgram(over).map((v) => v.rule));
}

// ── 5. 동시 공격·예고 상한 ─────────────────────────────────────────────────
for (const r of STAGE_RESULTS) {
  let maxWarn = 0;
  for (let t = 0; t < r.program.window; t += 1) {
    maxWarn = Math.max(maxWarn, mirrorConcurrentWarnings(r.program, t));
  }
  const peaks = concurrencyPeaks(r.program);
  check(`${r.plan.key} 현재 활성 공격 ≤2`, peaks.current <= MIRROR_MAX_CONCURRENT_ATTACKS, peaks.current);
  check(`${r.plan.key} 이전 C1 잔존 탄 ≤2`, peaks.residual <= MIRROR_MAX_RESIDUAL_C1_UNITS, peaks.residual);
  check(`${r.plan.key} 전체 활성 유닛 ≤3`, peaks.total <= MIRROR_MAX_ACTIVE_UNITS, peaks.total);
  equal(`${r.plan.key} 동시 공격 규칙 위반 0`, peaks.tableBad, false);
  check(`${r.plan.key} 동시 예고 상한`, maxWarn <= mirrorWarningCap(r.plan.difficulty), { maxWarn });
}

// ── 6. 무한모드 ────────────────────────────────────────────────────────────
for (const r of generateMirrorEndlessPrograms(8, PLAYER)) {
  check(`${r.plan.key} 규칙 위반 0`, validateMirrorProgram(r.program).length === 0, validateMirrorProgram(r.program).slice(0, 3));
  const peaks = concurrencyPeaks(r.program);
  check(`${r.plan.key} 동시 공격 규칙(현재 ≤2·잔존 ≤2·전체 ≤3)`, !peaks.tableBad && peaks.total <= MIRROR_MAX_ACTIVE_UNITS, peaks);
  check(`${r.plan.key} 새 예고 ≥18f`, (() => {
    const starts = [...new Set(r.program.units.map((u) => u.warnStart))].sort((a, b) => a - b);
    return starts.every((s, i) => i === 0 || s - starts[i - 1] >= MIRROR_ENDLESS_NEW_WARNING_MIN);
  })());
}
equal('무한 4사이클부터 Δ 축소', mirrorEndlessParams(5).delta < mirrorEndlessParams(3).delta, true);
equal('무한 4사이클부터 분신 2', mirrorEndlessParams(4).cloneCount, 2);

// ── 7. M1 40px 지속 통로 — 설계 요구 (균열 5형태 × 변형) ───────────────────
for (const form of ['parallel', 'irregular', 'radial', 'branch', 'cross'] as const) {
  for (const variant of [0, 1]) {
    const unit = makeM1(0, form === 'cross' ? 'impossible' : form === 'branch' ? 'hard' : 'normal', PLAYER, 240, { form, variant });
    const program: MirrorProgram = {
      difficulty: unit.activations.length === 2 ? 'hard' : 'normal',
      stage: 4, cycle: 1, delta: 24, cloneCount: 1, window: 450, warnDeadline: 360, counter: 270, units: [unit],
    };
    const one = corridorMargin(program);
    equal(`M1 ${form} v${variant} 40px 지속 통로`, one.width >= 40, true);
    equal(`M1 ${form} v${variant} 시작 5곳 생존`, one.passedStarts.length, 5);
  }
}
for (const difficulty of ['normal', 'hard'] as const) {
  const unit = makeM1(0, difficulty, PLAYER);
  const program: MirrorProgram = {
    difficulty,
    stage: 4,
    cycle: 1,
    delta: 24,
    cloneCount: 1,
    window: 450,
    warnDeadline: 360,
    counter: 270,
    units: [unit],
  };
  const m = corridorMargin(program);
  equal(`M1 ${difficulty} 40px 지속 통로`, m.width >= 40, true);
  equal(`M1 ${difficulty} 시작 5곳 생존`, m.passedStarts.length, 5);
  check(`M1 ${difficulty} 순간 빈 원 ≥40px`, analyzeProgram(program).minCorridor.width >= 40, analyzeProgram(program).minCorridor.width);
}

// ── 8. 혼합 단계 통로·생존 ─────────────────────────────────────────────────
{
  const r = STAGE_RESULTS.find((x) => x.plan.key === 'normal-4')!;
  const m = corridorMargin(r.program);
  equal('normal-4 40px 지속 통로', m.width >= 40, true);
  const dp = survivalDP(r.program);
  check('normal-4 대표 시작 생존', dp.survivableStarts.some((v) => v === 1));
  const instant = analyzeProgram(r.program).minCorridor.width;
  check('normal-4 순간 빈 원 ≥40px', instant >= 40, instant);
}
{
  // Beta 6.3.0 P1(CMD-20261224-008) — 미러 전용 G1 분할 창 300→340px.
  // 띠 폭·웨이브·windup·잔류·피해는 원본 그대로이고 위치 창만 넓혔다.
  // 40px "지속" 통로는 띠 사이가 아니라 **화면 바깥쪽 넓은 구역**으로 성립한다.
  // (바깥 여백이 108→93px로 줄어 외곽 순간 빈 원은 80→72px로 줄었지만 40px 기준은 유지된다.)
  const g1stage = STAGE_RESULTS.find((x) => x.plan.key === 'hard-2')!;
  const instant = analyzeProgram(g1stage.program).minCorridor.width;
  check('hard-2 즉시 빈 원 ≥40px(G1 340px 창, 외곽 여백 93px)', instant >= 40, instant);
  near('hard-2 즉시 빈 원 72px(P1 외곽 여백 감소 반영)', instant, 72, 0.5);
  equal('G1 분할 창 340px', MIRROR_G1_SPAN, 340);
  const spanCases: Array<{ d: 'easy' | 'normal' | 'hard' | 'impossible'; waves: number; width: number; edgeGap: number; corridor: number; outer: number }> = [
    { d: 'easy', waves: 2, width: 63, edgeGap: 107, corridor: 93, outer: 123.5 },
    { d: 'normal', waves: 3, width: 49, edgeGap: 64.3, corridor: 50.3, outer: 102.2 },
    { d: 'hard', waves: 4, width: 39, edgeGap: 46, corridor: 32, outer: 93 },
    { d: 'impossible', waves: 4, width: 39, edgeGap: 46, corridor: 32, outer: 93 },
  ];
  for (const c of spanCases) {
    const bars = gearSlashBars(c.d, false, 240);
    const pos = bars.map((b) => b.pos).sort((a, b) => a - b);
    const step = pos[1] - pos[0];
    equal(`G1 ${c.d} 띠 수 유지`, bars.length, c.waves);
    check(`G1 ${c.d} 띠 폭 유지 ${c.width}px`, bars.every((b) => Math.abs(b.half * 2 - c.width) < 1e-9));
    near(`G1 ${c.d} 중심 간격 ${step.toFixed(1)}px`, step, 340 / c.waves, 0.02);
    near(`G1 ${c.d} 빈 간격 ${c.edgeGap}px`, step - c.width, c.edgeGap, 0.1);
    near(`G1 ${c.d} 통과 폭(지름 14 제외) ${c.corridor}px`, step - c.width - 14, c.corridor, 0.1);
    near(`G1 ${c.d} 바깥 여백 ${c.outer}px`, pos[0] - bars[0].half, c.outer, 0.1);
    // 분할 창은 화면 안에 머문다(가로 [70,410], 세로 60..420 범위).
    check(`G1 ${c.d} 띠가 화면 안`, pos[0] - bars[0].half >= 0 && pos[pos.length - 1] + bars[0].half <= 480);
  }
  // 수직 창도 같은 폭 340을 쓰고 플레이어 x를 따라가되 화면 밖으로 나가지 않는다.
  for (const px of [14, 120, 240, 360, 466]) {
    const bars = gearSlashBars('hard', true, px);
    const pos = bars.map((b) => b.pos).sort((a, b) => a - b);
    near(`G1 세로 창 폭 340 (playerX ${px})`, pos[pos.length - 1] - pos[0], 340 / 4 * 3, 0.02);
    check(`G1 세로 띠 화면 안 (playerX ${px})`, pos[0] - bars[0].half >= 0 && pos[pos.length - 1] + bars[0].half <= 480, pos);
  }
  // 분신 복제는 같은 띠(간격 변화 0) — 기존 복제 규칙 유지.
  const p2 = mirrorProgram('hard', 2, PLAYER);
  const gb = p2.units.find((u) => u.id === 'G1' && u.entity === 'body')!;
  const gc = p2.units.find((u) => u.id === 'G1' && u.entity === 'clone1')!;
  check(
    'G1 340px 분신 띠 = 본체 띠',
    gb.hit.kind === 'slashes' && gc.hit.kind === 'slashes' && gb.hit.bars.every((b, i) => b.pos === gc.hit.bars[i].pos && b.half === gc.hit.bars[i].half),
  );
}

// ── 결과 ────────────────────────────────────────────────────────────────────
if (failures.length > 0) {
  console.error(`✗ mirrorGenerator ${failures.length}건 실패 / ${passed}건 통과`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`✓ mirrorGenerator 테스트 ${passed}건 모두 통과`);
void MIRROR_ATTACK_IDS;
void MIRROR_M_ACTIVE;
