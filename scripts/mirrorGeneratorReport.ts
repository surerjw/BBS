/**
 * Mirror S1 생성기·공정성 필터 리포트.
 *
 * 실행: npm run report:mirror-generator
 *
 * 출력·저장(`docs/data/mirror-s1/`)
 *  1. 16개 난이도×단계 생성 표(유닛별 예고/발사/판정)
 *  2. 생성 표 ↔ S0 공식 표 차이
 *  3. 생성 표 ↔ 설계 표(§4-2-1·§19-4) 차이
 *  4. 무한 사다리 1~20사이클 생성·검증
 *  5. 공정성 필터 통과/실패 사례(고장 주입)
 *  6. 실패·생성 불가 계획(과밀·짧은 창)
 *  7. 결정론(두 실행 해시)
 *
 * 게임 코드·번들·DB에 아무것도 쓰지 않는다(테스트/도구 계층).
 */
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  MIRROR_WINDOW,
  mirrorEndlessProgram,
  mirrorProgram,
  mirrorWarningStarts,
  type MirrorProgram,
} from '../src/game/mirrorBoss';
import {
  MIRROR_STAGE_PLANS,
  diffMirrorPrograms,
  generateMirrorEndlessPrograms,
  generateMirrorStagePrograms,
  mirrorFairnessFilter,
  mirrorPlanForCycle,
  scheduleMirrorPlan,
  type MirrorPlan,
} from '../src/game/mirrorGenerator';

const OUT = join('docs', 'data', 'mirror-s1');
mkdirSync(OUT, { recursive: true });
const PLAYER = { x: 240, y: 380 };

const cloneProgram = (p: MirrorProgram): MirrorProgram => JSON.parse(JSON.stringify(p)) as MirrorProgram;
const byWarn = (p: MirrorProgram) => [...p.units].sort((a, b) => a.warnStart - b.warnStart || a.id.localeCompare(b.id) || a.entity.localeCompare(b.entity));

// ── 1. 16개 표 ──────────────────────────────────────────────────────────────
const stage = generateMirrorStagePrograms(PLAYER);
const stageRows: Array<Record<string, unknown>> = [];
console.log('## 1. 난이도×단계 생성 표\n');
for (const r of stage) {
  const p = r.program!;
  const f = mirrorFairnessFilter(p);
  const starts = mirrorWarningStarts(p);
  let minGap = Infinity;
  for (let i = 1; i < starts.length; i += 1) minGap = Math.min(minGap, starts[i] - starts[i - 1]);
  console.log(`### ${r.plan.key} — ${p.units.length}유닛 · 동시예고 ${f.metrics.maxConcurrentWarnings} · 동시공격 ${f.metrics.maxConcurrentAttacks} · 새예고 최소 ${minGap}f · 마지막 판정 ${f.metrics.lastEnd}f`);
  console.log('| 개체 | 공격 | 예고 | 발사 | 판정 |');
  console.log('| --- | --- | --- | --- | --- |');
  for (const u of byWarn(p)) {
    const fire = u.activations.map((a) => a.start).join(' / ');
    const act = u.activations.map((a) => `${a.start}~${a.start + a.frames}`).join(' / ');
    console.log(`| ${u.entity} | ${u.id} | ${u.warnStart}~${u.warnStart + u.warnFrames} | ${fire} | ${act} |`);
  }
  stageRows.push({
    key: r.plan.key,
    difficulty: r.plan.difficulty,
    stage: r.plan.stage,
    delta: p.delta,
    cloneCount: p.cloneCount,
    window: p.window,
    warnDeadline: p.warnDeadline,
    units: byWarn(p).map((u) => ({
      id: u.id,
      entity: u.entity,
      warnStart: u.warnStart,
      warnEnd: u.warnStart + u.warnFrames,
      warnFrames: u.warnFrames,
      fire: u.activations.map((a) => a.start),
      actEnd: u.activations.map((a) => a.start + a.frames),
      damage: u.activations.map((a) => a.damage),
    })),
    metrics: f.metrics,
    fairnessPass: f.pass,
    checks: f.checks,
    placements: r.placements,
    failures: r.failures,
  });
  console.log('');
}
writeFileSync(join(OUT, 'generated.json'), JSON.stringify({ generatorVersion: 1, programs: stageRows }, null, 2));

// ── 2. S0 공식 표와 차이 ────────────────────────────────────────────────────
console.log('## 2. 생성 표 ↔ S0 공식 표\n');
let stageDiffCount = 0;
const stageDiffs: Array<Record<string, unknown>> = [];
for (const plan of MIRROR_STAGE_PLANS) {
  const gen = scheduleMirrorPlan(plan, PLAYER).program!;
  const official = mirrorProgram(plan.difficulty, plan.stage, PLAYER);
  const rows = diffMirrorPrograms(official, gen, plan.key);
  stageDiffCount += rows.length;
  stageDiffs.push(...rows);
}
console.log(`- 16개 표 차이 행: **${stageDiffCount}**`);
writeFileSync(join(OUT, 'diff.json'), JSON.stringify({ stageDiffCount, rows: stageDiffs }, null, 2));

// ── 3. 설계 표와 차이 ───────────────────────────────────────────────────────
console.log('\n## 3. 생성 표 ↔ 설계 표\n');
type DesignRow = { unit: string; warnStart: number; warnEnd: number; fire: number[]; actEnd: number[] };
const HARD1: DesignRow[] = [
  { unit: 'body/B1', warnStart: 0, warnEnd: 32, fire: [32], actEnd: [40] },
  { unit: 'clone1/B1', warnStart: 30, warnEnd: 62, fire: [62], actEnd: [70] },
  { unit: 'body/B2', warnStart: 90, warnEnd: 124, fire: [124], actEnd: [228] },
  { unit: 'clone2/B2', warnStart: 120, warnEnd: 154, fire: [154], actEnd: [258] },
  { unit: 'body/B3', warnStart: 280, warnEnd: 316, fire: [316], actEnd: [376] },
  { unit: 'clone1/B3', warnStart: 310, warnEnd: 346, fire: [346], actEnd: [406] },
];
const IMP4: DesignRow[] = [
  { unit: 'body/B1', warnStart: 0, warnEnd: 30, fire: [30], actEnd: [38] },
  { unit: 'clone1/B1', warnStart: 24, warnEnd: 54, fire: [54], actEnd: [62] },
  { unit: 'body/B2', warnStart: 120, warnEnd: 154, fire: [154], actEnd: [258] },
  { unit: 'clone2/B2', warnStart: 144, warnEnd: 178, fire: [178], actEnd: [282] },
  { unit: 'body/B4', warnStart: 240, warnEnd: 274, fire: [274, 292], actEnd: [282, 300] },
  { unit: 'body/B3', warnStart: 264, warnEnd: 301, fire: [301], actEnd: [361] },
  { unit: 'clone1/B3', warnStart: 288, warnEnd: 325, fire: [325], actEnd: [385] },
  { unit: 'body/B5', warnStart: 330, warnEnd: 362, fire: [362], actEnd: [409] },
  { unit: 'clone2/B5', warnStart: 354, warnEnd: 386, fire: [386], actEnd: [433] },
  { unit: 'body/B1', warnStart: 384, warnEnd: 414, fire: [414], actEnd: [422] },
  { unit: 'clone1/B1', warnStart: 408, warnEnd: 438, fire: [438], actEnd: [446] },
];

const designDiffs: Array<Record<string, unknown>> = [];
for (const [key, design] of [
  ['hard-1', HARD1],
  ['impossible-4', IMP4],
] as const) {
  const p = stage.find((r) => r.plan.key === key)!.program!;
  const units = byWarn(p);
  console.log(`### ${key}`);
  console.log('| 행 | 열 | 설계 | 생성 | 차이 |');
  console.log('| --- | --- | --- | --- | --- |');
  design.forEach((row, i) => {
    const u = units[i];
    const fields: Array<[string, number, number]> = [
      ['warnStart', row.warnStart, u.warnStart],
      ['warnEnd', row.warnEnd, u.warnStart + u.warnFrames],
      ...row.fire.map((v, j) => [`fire${j + 1}`, v, u.activations[j].start] as [string, number, number]),
      ...row.actEnd.map((v, j) => [`actEnd${j + 1}`, v, u.activations[j].start + u.activations[j].frames] as [string, number, number]),
    ];
    for (const [field, a, b] of fields) {
      if (a === b) continue;
      designDiffs.push({ key, row: i, unit: row.unit, field, design: a, generated: b, delta: b - a });
      console.log(`| ${i + 1} ${row.unit} | ${field} | ${a} | ${b} | ${b - a > 0 ? '+' : ''}${b - a} |`);
    }
  });
  if (!designDiffs.some((d) => d.key === key)) console.log('| — | — | — | — | 차이 0 |');
  console.log('');
}
writeFileSync(join(OUT, 'design-diff.json'), JSON.stringify({ rows: designDiffs }, null, 2));

// ── 4. 무한 사다리 1~20 ────────────────────────────────────────────────────
console.log('## 4. 무한 사다리\n');
const endless = generateMirrorEndlessPrograms(20, PLAYER);
const endlessRows: Array<Record<string, unknown>> = [];
console.log('| 사이클 | Δ | 분신 | 예고 상한 | 역상 | 동시예고 | 동시공격 | 새예고 최소 | 마지막 판정 | 공식 표 차이 | 필터 |');
console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
for (const r of endless) {
  const p = r.program!;
  const f = mirrorFairnessFilter(p);
  const starts = mirrorWarningStarts(p);
  let minGap = Infinity;
  for (let i = 1; i < starts.length; i += 1) minGap = Math.min(minGap, starts[i] - starts[i - 1]);
  const official = mirrorEndlessProgram(r.plan.cycle, PLAYER);
  const diff = diffMirrorPrograms(official, p).length;
  console.log(`| ${r.plan.cycle} | ${p.delta} | ${p.cloneCount} | ${f.metrics.maxConcurrentWarnings} | ${p.reversed ? 'O' : '—'} | ${f.metrics.maxConcurrentWarnings} | ${f.metrics.maxConcurrentAttacks} | ${minGap}f | ${f.metrics.lastEnd}f | ${diff} | ${f.pass ? 'O' : 'X'} |`);
  endlessRows.push({
    cycle: r.plan.cycle,
    delta: p.delta,
    cloneCount: p.cloneCount,
    reversed: p.reversed,
    window: p.window,
    metrics: f.metrics,
    minNewWarningGap: minGap,
    fairnessPass: f.pass,
    officialDiff: diff,
    failures: r.failures,
    units: byWarn(p).map((u) => ({ id: u.id, entity: u.entity, warnStart: u.warnStart })),
  });
}
writeFileSync(join(OUT, 'endless.json'), JSON.stringify({ programs: endlessRows }, null, 2));

// ── 5. 공정성 필터 실패 사례(고장 주입) ─────────────────────────────────────
console.log('\n## 5. 공정성 필터 — 고장 주입 사례\n');
const baseHard4 = mirrorProgram('hard', 4, PLAYER);
const cases: Array<{ name: string; program: MirrorProgram }> = [];

{
  const p = cloneProgram(baseHard4);
  p.units[0].warnFrames = 20;
  cases.push({ name: 'W-1 예고 20f(<30f)', program: p });
}
{
  const p = cloneProgram(baseHard4);
  const extra = cloneProgram(baseHard4).units[0];
  extra.uid = 900;
  extra.warnStart = 10;
  extra.activations[0].start = extra.warnStart + extra.warnFrames;
  p.units.push(extra);
  cases.push({ name: 'P2 새 예고 간격 10f(<24f)', program: p });
}
{
  const p = cloneProgram(mirrorProgram('easy', 3, PLAYER));
  const b2body = p.units.find((u) => u.id === 'B2' && u.entity === 'body')!;
  const b2clone = p.units.find((u) => u.id === 'B2' && u.entity === 'clone1')!;
  b2body.warnStart = 0;
  b2body.activations[0].start = b2body.warnStart + b2body.warnFrames;
  b2clone.warnStart = p.delta;
  b2clone.activations[0].start = b2clone.warnStart + b2clone.warnFrames;
  cases.push({ name: 'F-4 동시 예고 2 > 쉬움 상한 1', program: p });
}
{
  const p = cloneProgram(mirrorProgram('hard', 1, PLAYER));
  const template = cloneProgram(baseHard4).units.find((u) => u.id === 'B2' && u.entity === 'body')!;
  p.units = [0, 1, 2].map((i) => {
    const u = cloneProgram({ ...p, units: [template] }).units[0];
    u.uid = 100 + i;
    u.warnStart = i * 30;
    u.activations[0].start = u.warnStart + u.warnFrames;
    return u;
  });
  cases.push({ name: '동시 공격 3중(>2)', program: p });
}
{
  const p = cloneProgram(baseHard4);
  const clone = p.units[1];
  clone.warnStart = p.units[0].warnStart + 10;
  clone.activations[0].start = clone.warnStart + clone.warnFrames;
  cases.push({ name: 'ME-01 복제 간격 10f ≠ Δ30', program: p });
}
{
  const p = cloneProgram(mirrorProgram('impossible', 1, PLAYER));
  (p.units[1].hit as { pos: number }).pos = (p.units[0].hit as { pos: number }).pos;
  cases.push({ name: 'F-10 동일 위치 복제', program: p });
}
{
  const p = cloneProgram(mirrorProgram('easy', 1, PLAYER));
  const last = p.units[p.units.length - 1];
  last.warnStart = p.window - 10;
  last.activations[0].start = last.warnStart + last.warnFrames;
  cases.push({ name: '창 밖 판정(>450f)', program: p });
}
{
  const p = cloneProgram(mirrorProgram('easy', 1, PLAYER));
  const last = p.units[p.units.length - 1];
  last.warnStart = p.warnDeadline + 1;
  last.activations[0].start = last.warnStart + last.warnFrames;
  cases.push({ name: 'F-8 반격 마감 뒤 새 예고', program: p });
}

const caseRows: Array<Record<string, unknown>> = [];
console.log('| 고장 사례 | 필터 | 검출 규칙 |');
console.log('| --- | --- | --- |');
for (const c of cases) {
  const f = mirrorFairnessFilter(c.program);
  const rules = f.checks.filter((x) => !x.pass).map((x) => x.rule).concat(f.violations.map((v) => v.rule));
  console.log(`| ${c.name} | ${f.pass ? '통과(문제!)' : '실패(정상)'} | ${[...new Set(rules)].join(', ')} |`);
  caseRows.push({ name: c.name, pass: f.pass, detected: [...new Set(rules)], violations: f.violations });
}
writeFileSync(join(OUT, 'fairness.json'), JSON.stringify({ cases: caseRows }, null, 2));

// ── 6. 실패·생성 불가 계획 ──────────────────────────────────────────────────
console.log('\n## 6. 실패·생성 불가 계획\n');
const stressRows: Array<Record<string, unknown>> = [];
const stressPlans: Array<{ name: string; plan: MirrorPlan }> = [
  {
    name: 'B2 6블록 과밀(rest -200)',
    plan: {
      key: 'stress-b2-heavy',
      difficulty: 'impossible',
      stage: 4,
      cycle: 1,
      window: MIRROR_WINDOW.impossible,
      delta: 24,
      blocks: Array.from({ length: 6 }, () => ({ id: 'B2' as const, entities: ['body', 'clone1'] as ['body', 'clone1'], rest: -200 })),
    },
  },
  {
    name: 'B1 12블록(rest 0)',
    plan: {
      key: 'stress-b1-wall',
      difficulty: 'hard',
      stage: 4,
      cycle: 1,
      window: MIRROR_WINDOW.normal,
      blocks: Array.from({ length: 12 }, () => ({ id: 'B1' as const, entities: ['body', 'clone1'] as ['body', 'clone1'], rest: 0 })),
    },
  },
  { name: '무한 12사이클 창 300f', plan: { ...mirrorPlanForCycle(12), key: 'stress-window', window: 300 } },
];
for (const s of stressPlans) {
  const r = scheduleMirrorPlan(s.plan, PLAYER);
  console.log(`- **${s.name}**: 블록 ${r.placements.length}/${s.plan.blocks.length} 배치 · 실패 ${r.failures.length}건 → ${r.failures.slice(0, 3).map((f) => `${f.id} ${f.rule}(${f.detail})`).join(' / ') || '없음'}`);
  stressRows.push({ name: s.name, placed: r.placements.length, total: s.plan.blocks.length, failures: r.failures });
}
writeFileSync(join(OUT, 'stress.json'), JSON.stringify({ rows: stressRows }, null, 2));

// ── 7. 결정론 ──────────────────────────────────────────────────────────────
const hash = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 16);
const h1 = hash(generateMirrorStagePrograms(PLAYER).map((r) => r.program));
const h2 = hash(generateMirrorStagePrograms(PLAYER).map((r) => r.program));
const e1 = hash(generateMirrorEndlessPrograms(20, PLAYER).map((r) => r.program));
const e2 = hash(generateMirrorEndlessPrograms(20, PLAYER).map((r) => r.program));
console.log('\n## 7. 결정론\n');
console.log(`- 16개 표: ${h1} / ${h2} → ${h1 === h2 ? '동일' : '다름'}`);
console.log(`- 무한 1~20: ${e1} / ${e2} → ${e1 === e2 ? '동일' : '다름'}`);

console.log('\n## 요약\n');
console.log(`- 16개 표 생성 실패 0 · 공정성 필터 통과 ${stage.filter((r) => r.program && mirrorFairnessFilter(r.program).pass).length}/16`);
console.log(`- S0 공식 표 차이 ${stageDiffCount}행 · 설계 표 차이 ${designDiffs.length}행`);
console.log(`- 무한 1~20 공식 표 차이 ${endlessRows.reduce((n, r) => n + Number(r.officialDiff), 0)}행 · 필터 실패 ${endlessRows.filter((r) => !r.fairnessPass).length}건`);
console.log(`- 고장 사례 ${caseRows.filter((c) => !c.pass).length}/${caseRows.length} 검출`);
