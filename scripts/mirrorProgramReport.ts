/**
 * Mirror 프로그램 표·검증 출력 (S0).
 *
 * 실행: npm run report:mirror-program
 *
 * - 난이도×단계 프로그램을 엔진으로 만들고, 유닛별 예고/발사/판정 구간 표를 출력한다.
 * - `validateMirrorProgram()`의 위반 목록과 동시 예고·동시 공격·새 예고 간격을 함께 출력한다.
 * - 결과를 `docs/data/mirror-s0/programs.json`으로 저장해 문서·검수에 쓴다.
 *
 * 이 스크립트는 게임 코드·번들·DB에 아무것도 쓰지 않는다(테스트/도구 계층).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  MIRROR_SHARD_NORMALS_DEG,
  mirrorConcurrentAttacks,
  mirrorConcurrentWarnings,
  mirrorEntityCount,
  mirrorLearningOrderReport,
  mirrorProgram,
  mirrorShardGeometry,
  mirrorWarningStarts,
  validateMirrorProgram,
  type MirrorProgram,
} from '../src/game/mirrorBoss';
import type { Difficulty } from '../src/game/types';

const OUT = join('docs', 'data', 'mirror-s0');
mkdirSync(OUT, { recursive: true });

const DIFFICULTIES: Difficulty[] = ['easy', 'normal', 'hard', 'impossible'];
const PLAYER = { x: 240, y: 380 };

function span(program: MirrorProgram): { maxWarn: number; maxAttack: number; minGap: number; lastEnd: number } {
  let maxWarn = 0;
  let maxAttack = 0;
  let lastEnd = 0;
  for (let t = 0; t < program.window; t += 1) {
    maxWarn = Math.max(maxWarn, mirrorConcurrentWarnings(program, t));
    maxAttack = Math.max(maxAttack, mirrorConcurrentAttacks(program, t));
  }
  const starts = mirrorWarningStarts(program);
  let minGap = Infinity;
  for (let i = 1; i < starts.length; i += 1) minGap = Math.min(minGap, starts[i] - starts[i - 1]);
  for (const u of program.units) for (const a of u.activations) lastEnd = Math.max(lastEnd, a.start + a.frames);
  return { maxWarn, maxAttack, minGap, lastEnd };
}

const programs: MirrorProgram[] = [];
const rows: string[] = [];
rows.push('| 난이도 | 단계 | Δ | 분신 | 개체 | 예고 상한(실측) | 동시 공격(실측) | 새 예고 최소 간격 | 마지막 판정 종료 | 공격 창 |');
rows.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');

for (const difficulty of DIFFICULTIES) {
  for (const stage of [1, 2, 3, 4] as const) {
    const program = mirrorProgram(difficulty, stage, PLAYER);
    programs.push(program);
    const s = span(program);
    rows.push(
      `| ${difficulty} | ${stage} | ${program.delta} | ${program.cloneCount} | ${mirrorEntityCount(program)} | ${s.maxWarn} | ${s.maxAttack} | ${s.minGap}f | ${s.lastEnd}f | ${program.window}f |`,
    );
  }
}

const violations = programs.flatMap((p) =>
  validateMirrorProgram(p).map((v) => ({ program: `${p.difficulty}-${p.stage}`, ...v })),
);
const learning = mirrorLearningOrderReport(programs);

console.log('## 프로그램 요약\n');
console.log(rows.join('\n'));

console.log('\n## 위반\n');
if (violations.length === 0) console.log('없음');
for (const v of violations) console.log(`- [${v.program}] ${v.rule}: ${v.detail}`);

console.log('\n## 학습 순서(ME-19)\n');
for (const f of learning.firstAppearance) {
  console.log(`- ${f.difficulty} ${f.stage}단계 ${f.id} 최초 등장 개체=${f.entity} 단독단계=${f.soloStage}`);
}
if (learning.violations.length === 0) console.log('\n위반 없음');
for (const v of learning.violations) console.log(`- ${v.rule}: ${v.detail}`);

console.log('\n## B4 기하\n');
for (const index of [0, 1] as const) {
  const g = mirrorShardGeometry(index);
  console.log(
    `- 조각 ${index}: (${g.shard.x},${g.shard.y}) 입사 ${((Math.atan2(g.incident.y, g.incident.x) * 180) / Math.PI).toFixed(1)}° → 반사 ${((Math.atan2(g.reflected.y, g.reflected.x) * 180) / Math.PI).toFixed(1)}° 교차 ${g.crossDeg}° 끝 (${g.target.x.toFixed(0)},${g.target.y.toFixed(0)}) 길이 ${Math.hypot(g.target.x - g.shard.x, g.target.y - g.shard.y).toFixed(0)}px`,
  );
}
console.log(`- 조각 법선(고정 상수): ${MIRROR_SHARD_NORMALS_DEG.map((d) => `${d}°`).join(', ')}`);
console.log(`- 설계 가정 교차각 40~70°, 측정값은 위와 같다(반사 법칙 r = d − 2(d·n)n).`);

console.log('\n## 불가능 4단계 시간표(엔진 산출)\n');
const imp4 = mirrorProgram('impossible', 4, PLAYER);
console.log('| 개체 | 공격 | 예고 시작 | 예고 종료 | 발사 | 판정 활성 |');
console.log('| --- | --- | --- | --- | --- | --- |');
for (const u of imp4.units) {
  const acts = u.activations.map((a) => `${a.start}~${a.start + a.frames}`).join(' / ');
  const fires = u.activations.map((a) => a.start).join(' / ');
  console.log(
    `| ${u.entity} | ${u.id} | ${u.warnStart} | ${u.warnStart + u.warnFrames} | ${fires} | ${acts} |`,
  );
}
const pairs: string[] = [];
for (let t = 0; t < imp4.window; t += 1) {
  const n = mirrorConcurrentAttacks(imp4, t);
  if (n >= 2) pairs.push(String(t));
}
function ranges(frames: string[]): string[] {
  const nums = frames.map(Number);
  const out: string[] = [];
  let start = nums[0];
  let prev = nums[0];
  for (let i = 1; i < nums.length; i += 1) {
    if (nums[i] === prev + 1) {
      prev = nums[i];
      continue;
    }
    out.push(start === prev ? `${start}f` : `${start}~${prev + 1}f`);
    start = nums[i];
    prev = nums[i];
  }
  if (nums.length > 0) out.push(start === prev ? `${start}f` : `${start}~${prev + 1}f`);
  return out;
}
console.log(`\n- 동시 공격 2 구간: ${ranges(pairs).join(' / ')}`);

const warnPairs: string[] = [];
for (let t = 0; t < imp4.window; t += 1) {
  if (mirrorConcurrentWarnings(imp4, t) >= 2) warnPairs.push(String(t));
}
console.log(`- 동시 예고 2 구간: ${ranges(warnPairs).join(' / ')}`);
console.log(`- 새 예고 시작: ${mirrorWarningStarts(imp4).join(' · ')}`);

writeFileSync(
  join(OUT, 'programs.json'),
  JSON.stringify(
    {
      generatedFor: 'Mirror S0',
      player: PLAYER,
      rows,
      violations,
      learning,
      programs: programs.map((p) => ({ difficulty: p.difficulty, stage: p.stage, delta: p.delta, cloneCount: p.cloneCount, window: p.window, units: p.units })),
    },
    null,
    2,
  ),
);
console.log(`\n저장: ${join(OUT, 'programs.json')}`);
