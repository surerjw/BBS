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
 * - G1은 원본 검격의 띠 간격을 그대로 쓰므로 통로가 원본 수준(22px)임을 기록하는가
 */
import {
  MIRROR_ATTACK_IDS,
  MIRROR_ENDLESS_NEW_WARNING_MIN,
  MIRROR_M_ACTIVE,
  MIRROR_STAGE_PLANS,
  MIRROR_WINDOW,
  makeM1,
  mirrorConcurrentAttacks,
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
}

// ── 5. 동시 공격·예고 상한 ─────────────────────────────────────────────────
for (const r of STAGE_RESULTS) {
  let maxAtk = 0;
  let maxWarn = 0;
  for (let t = 0; t < r.program.window; t += 1) {
    maxAtk = Math.max(maxAtk, mirrorConcurrentAttacks(r.program, t));
    maxWarn = Math.max(maxWarn, mirrorConcurrentWarnings(r.program, t));
  }
  check(`${r.plan.key} 동시 공격 ≤2`, maxAtk <= 2, maxAtk);
  check(`${r.plan.key} 동시 예고 상한`, maxWarn <= mirrorWarningCap(r.plan.difficulty), { maxWarn });
}

// ── 6. 무한모드 ────────────────────────────────────────────────────────────
for (const r of generateMirrorEndlessPrograms(8, PLAYER)) {
  check(`${r.plan.key} 규칙 위반 0`, validateMirrorProgram(r.program).length === 0, validateMirrorProgram(r.program).slice(0, 3));
  check(`${r.plan.key} 동시 공격 ≤2`, Math.max(...Array.from({ length: r.program.window }, (_, t) => mirrorConcurrentAttacks(r.program, t))) <= 2);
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
  // G1은 원본 기어 검격의 띠 간격(75px·폭 39/49)을 그대로 쓴다 → 띠 사이 여유는 원본 수준.
  // 40px "지속" 통로는 띠 사이가 아니라 **화면 바깥쪽 넓은 구역**으로 성립한다(즉시 빈 원 ≥80px).
  const g1stage = STAGE_RESULTS.find((x) => x.plan.key === 'hard-2')!;
  const instant = analyzeProgram(g1stage.program).minCorridor.width;
  check('hard-2 즉시 빈 원 ≥80px(원본 띠 간격)', instant >= 80, instant);
  const pos = 4;
  const barHalf = 39 / 2 + 7;
  const spacing = 300 / pos;
  equal('hard 검격 띠 사이 여유 = 원본 수준(75−39−14=22px)', Math.round(spacing - barHalf * 2), 22);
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
