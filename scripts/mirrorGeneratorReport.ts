/**
 * Mirror Beta 6.0.0 생성기·공정성 보고서 (QA 도구).
 *
 * 실행: npm run report:mirror-generator
 *
 * - 16개 계획의 공정성 필터 체크 표
 * - 엔진 표 ↔ 생성 표 차이
 * - 결정론 해시
 * - 무한 1~8사이클 요약
 */
import { MIRROR_STAGE_PLANS, mirrorEndlessProgram, mirrorProgram } from '../src/game/mirrorBoss';
import {
  diffGeneratedAgainstOfficial,
  generateMirrorEndlessPrograms,
  generateMirrorStagePrograms,
  mirrorFairnessFilter,
  mirrorProgramHash,
} from '../src/game/mirrorGenerator';

const results = generateMirrorStagePrograms();
let pass = 0;
for (const r of results) {
  const f = mirrorFairnessFilter(r.program);
  if (f.pass) pass += 1;
  console.log(`\n${r.plan.key} — ${f.pass ? '통과' : '실패'} (유닛 ${r.program.units.length}, 예고 ${r.warnings}회)`);
  for (const c of f.checks) console.log(`  ${c.pass ? 'O' : 'X'} ${c.rule}: ${c.detail}`);
  for (const v of f.violations) console.log(`  ⚠ ${v.rule}: ${v.detail}`);
}
console.log(`\n공정성 필터 ${pass}/${results.length} 통과`);
console.log(`엔진 표 차이 ${diffGeneratedAgainstOfficial().length}행`);

const hashes = results.map((r) => `${r.plan.key}:${mirrorProgramHash(r.program).toString(16)}`);
const again = generateMirrorStagePrograms().map((r) => `${r.plan.key}:${mirrorProgramHash(r.program).toString(16)}`);
console.log(`결정론 ${hashes.every((h, i) => h === again[i]) ? '동일' : '다름'}`);
console.log(hashes.join(' '));

for (const r of generateMirrorEndlessPrograms(8)) {
  const v = mirrorFairnessFilter(r.program);
  console.log(`${r.plan.key}: ${v.pass ? '통과' : '실패'} · 유닛 ${r.program.units.length} · Δ${r.program.delta}`);
}
void MIRROR_STAGE_PLANS;
void mirrorProgram;
void mirrorEndlessProgram;
