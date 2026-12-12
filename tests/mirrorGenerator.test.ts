/**
 * `src/game/mirrorGenerator.ts` 단위 테스트 — S1 생성기·무한 사다리·공정성 필터.
 *
 * 실행: npm run test:mirror-generator
 *
 * 검증 범위
 * - 16개 난이도×단계 표가 **생성기만으로** 산출되고 실패 0건인가
 * - 생성 표가 S0 공식 표(현재 런타임 경로)를 **프레임 단위로 재현**하는가(차이 0)
 * - 설계 §4-2-1(어려움 1단계)·§19-4(불가능 4단계)와의 차이가 **B3 예고 시작 +2f 두 행뿐**인가
 * - 무한 사다리 1~12사이클이 Δ·분신 수·예고 상한·역상(B6) 규칙대로 생성되고 공식 표와 같은가
 * - 공정성 필터가 정상 표 16+12개를 통과하고, 규칙별 **고장 사례를 잡아내는가**
 * - 결정론(같은 입력 → 같은 출력, `Math.random` 0)과 실패 시 완화 금지(F-12)
 */
import { readFileSync } from 'node:fs';
import type { Difficulty } from '../src/game/types';
import {
  MIRROR_B4_SECOND_DELAY,
  MIRROR_B5_ACTIVE,
  MIRROR_ENDLESS_NEW_WARNING_MIN,
  MIRROR_NEW_WARNING_MIN,
  MIRROR_WINDOW,
  mirrorConcurrentAttacks,
  mirrorEndlessParams,
  mirrorEndlessProgram,
  mirrorLearningOrderReport,
  mirrorProgram,
  mirrorWarningStarts,
  type MirrorProgram,
  type MirrorUnit,
} from '../src/game/mirrorBoss';
import {
  MIRROR_GENERATOR_VERSION,
  MIRROR_STAGE_PLANS,
  diffGeneratedAgainstOfficial,
  diffGeneratedEndlessAgainstOfficial,
  generateMirrorEndlessPrograms,
  generateMirrorStagePrograms,
  mirrorFairnessFilter,
  mirrorPlanForCycle,
  scheduleMirrorPlan,
  type MirrorPlan,
} from '../src/game/mirrorGenerator';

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
const DIFFICULTIES: Difficulty[] = ['easy', 'normal', 'hard', 'impossible'];

const cloneProgram = (p: MirrorProgram): MirrorProgram => JSON.parse(JSON.stringify(p)) as MirrorProgram;

// ── 1. 생성기 버전·계획 입력 ────────────────────────────────────────────────
equal('생성기 규칙 버전', MIRROR_GENERATOR_VERSION, 1);
equal('단계 계획 16개', MIRROR_STAGE_PLANS.length, 16);
equal('단계 계획 키 중복 없음', new Set(MIRROR_STAGE_PLANS.map((p) => p.key)).size, 16);
for (const d of DIFFICULTIES) {
  for (const s of [1, 2, 3, 4] as const) {
    const plan = MIRROR_STAGE_PLANS.find((p) => p.difficulty === d && p.stage === s);
    check(`${d} ${s}단계 계획 존재`, Boolean(plan));
    equal(`${d} ${s}단계 창`, plan?.window, d === 'impossible' ? MIRROR_WINDOW.impossible : MIRROR_WINDOW.normal);
  }
}

// ── 2. 16개 표 생성 ─────────────────────────────────────────────────────────
const generated = generateMirrorStagePrograms(PLAYER);
equal('16개 표 생성 결과 수', generated.length, 16);
equal('생성 실패 0건', generated.reduce((n, r) => n + r.failures.length, 0), 0);
equal('프로그램 16개 산출', generated.filter((r) => r.program !== null).length, 16);
for (const r of generated) {
  check(`${r.plan.key} 블록 전부 배치`, r.placements.length === r.plan.blocks.length, r.failures);
}

// ── 3. 생성 표 = S0 공식 표 (프레임 단위) ───────────────────────────────────
const stageDiff = diffGeneratedAgainstOfficial(PLAYER);
equal('생성 표 ↔ S0 공식 표 차이 행 0', stageDiff.length, 0);

// ── 4. 설계 표 대조 ─────────────────────────────────────────────────────────
type DesignRow = { entity: string; id: string; warnStart: number; warnEnd: number; fire: number[]; actEnd: number[] };

const HARD1_DESIGN: DesignRow[] = [
  { entity: 'body', id: 'B1', warnStart: 0, warnEnd: 32, fire: [32], actEnd: [40] },
  { entity: 'clone1', id: 'B1', warnStart: 30, warnEnd: 62, fire: [62], actEnd: [70] },
  { entity: 'body', id: 'B2', warnStart: 90, warnEnd: 124, fire: [124], actEnd: [228] },
  { entity: 'clone2', id: 'B2', warnStart: 120, warnEnd: 154, fire: [154], actEnd: [258] },
  { entity: 'body', id: 'B3', warnStart: 280, warnEnd: 316, fire: [316], actEnd: [376] },
  { entity: 'clone1', id: 'B3', warnStart: 310, warnEnd: 346, fire: [346], actEnd: [406] },
];

const IMP4_DESIGN: DesignRow[] = [
  { entity: 'body', id: 'B1', warnStart: 0, warnEnd: 30, fire: [30], actEnd: [38] },
  { entity: 'clone1', id: 'B1', warnStart: 24, warnEnd: 54, fire: [54], actEnd: [62] },
  { entity: 'body', id: 'B2', warnStart: 120, warnEnd: 154, fire: [154], actEnd: [258] },
  { entity: 'clone2', id: 'B2', warnStart: 144, warnEnd: 178, fire: [178], actEnd: [282] },
  { entity: 'body', id: 'B4', warnStart: 240, warnEnd: 274, fire: [274, 292], actEnd: [282, 300] },
  { entity: 'body', id: 'B3', warnStart: 264, warnEnd: 301, fire: [301], actEnd: [361] },
  { entity: 'clone1', id: 'B3', warnStart: 288, warnEnd: 325, fire: [325], actEnd: [385] },
  { entity: 'body', id: 'B5', warnStart: 330, warnEnd: 362, fire: [362], actEnd: [409] },
  { entity: 'clone2', id: 'B5', warnStart: 354, warnEnd: 386, fire: [386], actEnd: [433] },
  { entity: 'body', id: 'B1', warnStart: 384, warnEnd: 414, fire: [414], actEnd: [422] },
  { entity: 'clone1', id: 'B1', warnStart: 408, warnEnd: 438, fire: [438], actEnd: [446] },
];

function byWarnStart(p: MirrorProgram): MirrorUnit[] {
  return [...p.units].sort((a, b) => a.warnStart - b.warnStart || a.id.localeCompare(b.id) || a.entity.localeCompare(b.entity));
}

function compareDesign(name: string, program: MirrorProgram, rows: DesignRow[]): Array<{ row: number; field: string; design: number; actual: number }> {
  const units = byWarnStart(program);
  equal(`${name} 행 수`, units.length, rows.length);
  const diffs: Array<{ row: number; field: string; design: number; actual: number }> = [];
  rows.forEach((row, i) => {
    const u = units[i];
    if (!u) {
      diffs.push({ row: i, field: 'missing', design: 0, actual: 0 });
      return;
    }
    if (u.id !== row.id || u.entity !== row.entity) diffs.push({ row: i, field: 'id/entity', design: 0, actual: 0 });
    if (u.warnStart !== row.warnStart) diffs.push({ row: i, field: 'warnStart', design: row.warnStart, actual: u.warnStart });
    if (u.warnStart + u.warnFrames !== row.warnEnd) diffs.push({ row: i, field: 'warnEnd', design: row.warnEnd, actual: u.warnStart + u.warnFrames });
    row.fire.forEach((f, j) => {
      if (u.activations[j]?.start !== f) diffs.push({ row: i, field: `fire${j + 1}`, design: f, actual: u.activations[j]?.start ?? -1 });
    });
    row.actEnd.forEach((e, j) => {
      const a = u.activations[j];
      if (!a || a.start + a.frames !== e) diffs.push({ row: i, field: `actEnd${j + 1}`, design: e, actual: a ? a.start + a.frames : -1 });
    });
  });
  return diffs;
}

const hard1 = generated.find((r) => r.plan.key === 'hard-1')!.program!;
const imp4 = generated.find((r) => r.plan.key === 'impossible-4')!.program!;

const hard1Diff = compareDesign('어려움 1단계 §4-2-1', hard1, HARD1_DESIGN);
equal('어려움 1단계 설계 표 차이 0', hard1Diff.length, 0);

const imp4Diff = compareDesign('불가능 4단계 §19-4', imp4, IMP4_DESIGN);
equal('불가능 4단계 설계 표 차이 행 2개', imp4Diff.length, 2);
check('불가능 4단계 차이는 B3 예고 시작 +2f 두 행', imp4Diff.every((d) => d.field === 'warnStart' && d.actual - d.design === 2), imp4Diff);
equal('불가능 4단계 B3 본체 시작 266', imp4.units.find((u) => u.id === 'B3' && u.entity === 'body')?.warnStart, 266);
equal('불가능 4단계 B3 분신1 시작 290', imp4.units.find((u) => u.id === 'B3' && u.entity === 'clone1')?.warnStart, 290);
equal('불가능 4단계 마지막 판정 446', Math.max(...imp4.units.flatMap((u) => u.activations.map((a) => a.start + a.frames))), 446);
equal('불가능 4단계 동시 공격 최대 2', Math.max(...Array.from({ length: imp4.window }, (_, t) => mirrorConcurrentAttacks(imp4, t))), 2);

// B4·B3 겹침(266~274)과 B5분신2·B1본체 겹침(384~386) 보존.
const b4 = imp4.units.find((u) => u.id === 'B4')!;
const b3body = imp4.units.find((u) => u.id === 'B3' && u.entity === 'body')!;
const overlapStart = Math.max(b4.warnStart, b3body.warnStart);
const overlapEnd = Math.min(b4.warnStart + b4.warnFrames, b3body.warnStart + b3body.warnFrames);
equal('B4·B3 예고 겹침 266~274', `${overlapStart}~${overlapEnd}`, '266~274');
const b5clone2 = imp4.units.find((u) => u.id === 'B5' && u.entity === 'clone2')!;
const b1bodyLast = byWarnStart(imp4).filter((u) => u.id === 'B1' && u.entity === 'body').pop()!;
const overlap2Start = Math.max(b5clone2.warnStart, b1bodyLast.warnStart);
const overlap2End = Math.min(b5clone2.warnStart + b5clone2.warnFrames, b1bodyLast.warnStart + b1bodyLast.warnFrames);
equal('B5분신2·B1본체 예고 겹침 384~386', `${overlap2Start}~${overlap2End}`, '384~386');

// B4 그리기 구간(2단 강조)은 계수 구간보다 18f 길다 — 두 기준을 섞지 않는다.
equal('B4 2단 시차 18f', b4.activations[1].start - b4.activations[0].start, MIRROR_B4_SECOND_DELAY);
equal('B4 논리 예고 1개', b4.warning.kind === 'poly' && b4.warning.points.length === 3 ? 1 : 0, 1);
equal('B4 그리기 구간 종료 = 2단 발사', b4.activations[1].start, 292);

// ── 5. 규칙별 계측(생성 표 16개) ────────────────────────────────────────────
for (const r of generated) {
  const p = r.program!;
  const starts = mirrorWarningStarts(p);
  let minGap = Number.POSITIVE_INFINITY;
  for (let i = 1; i < starts.length; i += 1) minGap = Math.min(minGap, starts[i] - starts[i - 1]);
  check(`${r.plan.key} 새 예고 간격 ≥ ${MIRROR_NEW_WARNING_MIN}f`, minGap >= MIRROR_NEW_WARNING_MIN, minGap);
  check(`${r.plan.key} Δ 유지`, p.delta === (planDelta(r.plan)), { delta: p.delta });
}

function planDelta(plan: MirrorPlan): number {
  return plan.delta ?? { easy: 60, normal: 42, hard: 30, impossible: 24 }[plan.difficulty];
}

// ── 6. 공정성 필터 통과 ─────────────────────────────────────────────────────
for (const r of generated) {
  const f = mirrorFairnessFilter(r.program!);
  check(`${r.plan.key} 공정성 필터 통과`, f.pass, { checks: f.checks.filter((c) => !c.pass), violations: f.violations });
  equal(`${r.plan.key} 검사 항목 수`, f.checks.length, 12);
}

const learning = mirrorLearningOrderReport(generated.map((r) => r.program!));
equal('생성 표 학습 순서 위반 0', learning.violations.length, 0);
check('생성 표 학습 순서 기록 15행 이상', learning.firstAppearance.length >= 15, learning.firstAppearance.length);

// ── 7. 무한 사다리 1~12사이클 ─────────────────────────────────────────------
const endless = generateMirrorEndlessPrograms(12, PLAYER);
equal('무한 생성 결과 12개', endless.length, 12);
equal('무한 생성 실패 0건', endless.reduce((n, r) => n + r.failures.length, 0), 0);
equal('무한 ↔ S0 공식 표 차이 0', diffGeneratedEndlessAgainstOfficial(12, PLAYER).length, 0);

const LADDER = [
  { max: 3, delta: 24, clones: 1, cap: 2, reversed: false },
  { max: 5, delta: 21, clones: 2, cap: 3, reversed: false },
  { max: 7, delta: 20, clones: 2, cap: 3, reversed: true },
  { max: 9, delta: 18, clones: 2, cap: 4, reversed: false },
  { max: 12, delta: 18, clones: 2, cap: 4, reversed: false },
];

for (const r of endless) {
  const cycle = r.plan.cycle;
  const params = mirrorEndlessParams(cycle);
  const step = LADDER.find((l) => cycle <= l.max)!;
  equal(`무한 ${cycle} Δ ${step.delta}`, r.program!.delta, step.delta);
  equal(`무한 ${cycle} 분신 ${step.clones}`, r.program!.cloneCount, step.clones);
  equal(`무한 ${cycle} 예고 상한 ${step.cap}`, params.warnCap, step.cap);
  equal(`무한 ${cycle} 역상 ${step.reversed}`, r.program!.reversed, step.reversed);
  equal(`무한 ${cycle} 공식 표와 동일`, JSON.stringify(diffInline(mirrorEndlessProgram(cycle, PLAYER), r.program!)), '[]');
  const f = mirrorFairnessFilter(r.program!);
  check(`무한 ${cycle} 공정성 통과`, f.pass, f.checks.filter((c) => !c.pass));
  check(`무한 ${cycle} 동시 공격 ≤ 2`, f.metrics.maxConcurrentAttacks <= 2, f.metrics.maxConcurrentAttacks);
  check(`무한 ${cycle} 동시 예고 ≤ 상한`, f.metrics.maxConcurrentWarnings <= step.cap, f.metrics.maxConcurrentWarnings);
  const starts = mirrorWarningStarts(r.program!);
  let minGap = Number.POSITIVE_INFINITY;
  for (let i = 1; i < starts.length; i += 1) minGap = Math.min(minGap, starts[i] - starts[i - 1]);
  check(`무한 ${cycle} 새 예고 간격 ≥ 18f`, minGap >= MIRROR_ENDLESS_NEW_WARNING_MIN, minGap);
  check(`무한 ${cycle} 4사이클+ B5 포함`, cycle < 4 || r.program!.units.some((u) => u.id === 'B5'), cycle);
}

// 역상(B6): 6~7사이클 B1 블록은 분신1이 본체보다 먼저 시작한다.
for (const cycle of [6, 7]) {
  const p = endless.find((r) => r.plan.cycle === cycle)!.program!;
  const b1 = byWarnStart(p).filter((u) => u.id === 'B1');
  equal(`무한 ${cycle} 역상 첫 B1 분신1`, b1[0].entity, 'clone1');
  equal(`무한 ${cycle} 역상 둘째 B1 본체`, b1[1].entity, 'body');
}

function diffInline(a: MirrorProgram, b: MirrorProgram): unknown[] {
  const rows: unknown[] = [];
  const au = byWarnStart(a);
  const bu = byWarnStart(b);
  if (au.length !== bu.length) rows.push({ count: [au.length, bu.length] });
  for (let i = 0; i < Math.min(au.length, bu.length); i += 1) {
    const x = au[i];
    const y = bu[i];
    if (x.id !== y.id || x.entity !== y.entity || x.warnStart !== y.warnStart || x.warnFrames !== y.warnFrames) {
      rows.push({ i, a: [x.id, x.entity, x.warnStart, x.warnFrames], b: [y.id, y.entity, y.warnStart, y.warnFrames] });
      continue;
    }
    const ax = x.activations.map((v) => `${v.start}+${v.frames}:${v.damage}`);
    const ay = y.activations.map((v) => `${v.start}+${v.frames}:${v.damage}`);
    if (ax.join(',') !== ay.join(',')) rows.push({ i, a: ax, b: ay });
  }
  return rows;
}

// ── 8. 결정론 ───────────────────────────────────────────────────────────────
const again = generateMirrorStagePrograms(PLAYER);
equal(
  '16개 표 두 번 생성 결과 동일',
  JSON.stringify(again.map((r) => r.program)),
  JSON.stringify(generated.map((r) => r.program)),
);
const endlessAgain = generateMirrorEndlessPrograms(12, PLAYER);
equal(
  '무한 1~12 두 번 생성 결과 동일',
  JSON.stringify(endlessAgain.map((r) => r.program)),
  JSON.stringify(endless.map((r) => r.program)),
);
const source = readFileSync('src/game/mirrorGenerator.ts', 'utf8');
check('생성기에 Math.random 호출 없음', !/Math\.random\s*\(/.test(source));

// ── 9. 공정성 필터 — 고장 사례 검출 ─────────────────────────────────────────
const baseHard4 = mirrorProgram('hard', 4, PLAYER);

function failureRules(p: MirrorProgram): string[] {
  const f = mirrorFairnessFilter(p);
  return f.checks.filter((c) => !c.pass).map((c) => c.rule).concat(f.violations.map((v) => v.rule));
}

// (a) 예고 하한 미달 — 20f
{
  const p = cloneProgram(baseHard4);
  p.units[0].warnFrames = 20;
  check('필터: 예고 20f 검출', failureRules(p).includes('F-3 예고 하한'), failureRules(p));
}
// (b) 새 예고 간격 10f
{
  const p = cloneProgram(baseHard4);
  p.units.push({ ...cloneProgram(baseHard4).units[0], uid: 900, warnStart: 10 });
  check('필터: 새 예고 10f 간격 검출', failureRules(p).includes('P2 새 예고 간격'), failureRules(p));
}
// (c) 동시 예고 상한 초과(쉬움 1) — 서로 다른 공격 2개를 같은 프레임에
{
  const p = cloneProgram(mirrorProgram('easy', 3, PLAYER));
  const b2body = p.units.find((u) => u.id === 'B2' && u.entity === 'body')!;
  const b2clone = p.units.find((u) => u.id === 'B2' && u.entity === 'clone1')!;
  b2body.warnStart = 0;
  b2body.activations[0].start = b2body.warnStart + b2body.warnFrames;
  b2clone.warnStart = p.delta;
  b2clone.activations[0].start = b2clone.warnStart + b2clone.warnFrames;
  check('필터: 동시 예고 상한 초과 검출', failureRules(p).includes('F-4 동시 예고'), failureRules(p));
}
// (d) 동시 공격 3중 — B2 본체 3개를 30f 간격으로(활성 104f)
{
  const p = cloneProgram(mirrorProgram('hard', 1, PLAYER));
  p.units = [];
  for (let i = 0; i < 3; i += 1) {
    const unit = cloneProgram(baseHard4).units.find((u) => u.id === 'B2' && u.entity === 'body')!;
    unit.uid = 100 + i;
    unit.warnStart = i * 30;
    unit.activations[0].start = unit.warnStart + unit.warnFrames;
    p.units.push(unit);
  }
  check('필터: 동시 공격 3중 검출', failureRules(p).includes('동시 공격 중첩'), failureRules(p));
}
// (e) 복제 간격이 Δ가 아님
{
  const p = cloneProgram(baseHard4);
  const clone = p.units[1];
  clone.warnStart = p.units[0].warnStart + 10;
  clone.activations[0].start = clone.warnStart + clone.warnFrames;
  check('필터: 복제 간격 10f 검출', failureRules(p).includes('ME-01 복제 지연'), failureRules(p));
}
// (f) 동일 위치 복제
{
  const p = cloneProgram(mirrorProgram('impossible', 1, PLAYER));
  const body = p.units[0];
  const clone = p.units[1];
  (clone.hit as { pos: number }).pos = (body.hit as { pos: number }).pos;
  check('필터: 동일 위치 복제 검출', failureRules(p).includes('F-10 동일 위치 복제'), failureRules(p));
}
// (g) 창 밖 판정
{
  const p = cloneProgram(mirrorProgram('easy', 1, PLAYER));
  const last = p.units[p.units.length - 1];
  last.warnStart = p.window - 10;
  last.activations[0].start = last.warnStart + last.warnFrames;
  check('필터: 창 밖 판정 검출', failureRules(p).includes('창 안 종료'), failureRules(p));
}
// (h) 반격 전환 마감 뒤 새 예고
{
  const p = cloneProgram(mirrorProgram('easy', 1, PLAYER));
  const last = p.units[p.units.length - 1];
  last.warnStart = p.warnDeadline + 1;
  last.activations[0].start = last.warnStart + last.warnFrames;
  check('필터: 마감 뒤 새 예고 검출', failureRules(p).includes('F-8 반격 창 마감'), failureRules(p));
}

// ── 10. 실패 시 완화 금지(F-12) ─────────────────────────────────────────────
{
  const stress: MirrorPlan = {
    key: 'stress-b2-heavy',
    difficulty: 'impossible',
    stage: 4,
    cycle: 1,
    window: MIRROR_WINDOW.impossible,
    delta: 24,
    blocks: Array.from({ length: 6 }, () => ({ id: 'B2' as const, entities: ['body', 'clone1'] as ['body', 'clone1'], rest: -200 })),
  };
  const r = scheduleMirrorPlan(stress, PLAYER);
  check('과밀 계획은 실패를 기록', r.failures.length > 0, r.failures.slice(0, 2));
  check('과밀 계획은 실패 블록을 빼고 진행', r.placements.length < stress.blocks.length, r.placements.length);
  check('과밀 계획 실패 사유는 동시 공격/F-4', r.failures.every((f) => f.rule === '동시공격' || f.rule === 'F-4'), r.failures);
  check('과밀 계획 결과 표도 규칙은 지킨다', r.program !== null && mirrorFairnessFilter(r.program).pass, r.program ? mirrorFairnessFilter(r.program).checks.filter((c) => !c.pass) : null);
  equal('과밀 계획은 예고를 늘리지 않는다', r.placements.every((pl) => r.plan.blocks[pl.blockIndex].rest === pl.rest), true);
}
{
  const stress: MirrorPlan = { ...mirrorPlanForCycle(12), key: 'stress-window', window: 300 };
  const r = scheduleMirrorPlan(stress, PLAYER);
  check('창이 짧으면 실패 기록', r.failures.length > 0, r.failures.slice(0, 2));
  check('창 부족 실패 사유는 W-window/F-8', r.failures.every((f) => f.rule === 'W-window' || f.rule === 'F-8'), r.failures);
}

// ── 11. B5 돌진/2단 여유 — 생성 표에서도 유지 ───────────────────────────────
for (const r of generated) {
  for (const u of r.program!.units) {
    if (u.id === 'B5') equal(`${r.plan.key} B5 판정 47f`, u.activations[0].frames, MIRROR_B5_ACTIVE);
  }
}

// ── 결과 ────────────────────────────────────────────────────────────────
if (failures.length > 0) {
  console.error(`✗ mirrorGenerator ${failures.length}건 실패 / ${passed}건 통과`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`✓ mirrorGenerator 테스트 ${passed}건 모두 통과`);
