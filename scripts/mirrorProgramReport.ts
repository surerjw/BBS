/**
 * Mirror Beta 6.0.0 프로그램 시간표 보고서 (QA 도구).
 *
 * 실행: npm run report:mirror-program
 *
 * 16개 난이도×단계 + 무한 1~8사이클 + 폭주 프로그램의 유닛 시간표·검증 결과를 출력한다.
 */
import {
  MIRROR_RAMPAGE_WINDOW,
  MIRROR_STAGE_PLANS,
  MIRROR_WINDOW,
  mirrorActivationIndex,
  mirrorConcurrentAttacks,
  mirrorEndlessProgram,
  mirrorProgram,
  mirrorRampageProgram,
  mirrorWarningStarts,
  scheduleMirrorPlan,
  validateMirrorProgram,
  type MirrorProgram,
} from '../src/game/mirrorBoss';

function summarize(program: MirrorProgram, key: string): void {
  const starts = mirrorWarningStarts(program);
  let maxAtk = 0;
  for (let t = 0; t < program.window; t += 1) maxAtk = Math.max(maxAtk, mirrorConcurrentAttacks(program, t));
  let lastEnd = 0;
  for (const u of program.units) for (const a of u.activations) lastEnd = Math.max(lastEnd, a.start + a.frames);
  const v = validateMirrorProgram(program);
  console.log(`\n## ${key} (${program.difficulty} · ${program.stage}단계 · 창 ${program.window}f · Δ${program.delta} · 분신 ${program.cloneCount})`);
  console.log(`warns [${starts.join(', ')}] · 동시공격 ≤${maxAtk} · 마지막 판정 ${lastEnd}f · 위반 ${v.length}`);
  for (const u of program.units) {
    const acts = u.activations.map((a) => `${a.start}+${a.frames}${a.role ? `(${a.role})` : ''}`).join(' ');
    const geom =
      u.hit.kind === 'ring'
        ? `링${u.hit.waves.length}×${u.hit.waves[0].count}발`
        : u.hit.kind === 'slashes'
          ? `검격${u.hit.bars.length}줄`
          : u.hit.kind === 'singularity'
            ? `특이점 ${u.hit.blastCount}발`
            : u.hit.kind === 'cracks'
              ? `균열 ${u.hit.lines.length}줄(${u.hit.side})`
              : u.hit.kind;
    console.log(`  ${u.id}/${u.entity.padEnd(6)} 예고 ${String(u.warnStart).padStart(4)}+${String(u.warnFrames).padStart(3)}  ${geom.padEnd(18)} 판정 ${acts}`);
  }
  for (const vv of v) console.log(`  ⚠ ${vv.rule}: ${vv.detail}`);
  // 판정이 있는 프레임이 실제로 존재하는지.
  const active = Array.from({ length: program.window }, (_, t) => t).filter((t) => program.units.some((u) => mirrorActivationIndex(u, t) >= 0));
  console.log(`  판정 프레임 ${active.length}개 (${active[0]}~${active.at(-1)})`);
}

for (const plan of MIRROR_STAGE_PLANS) {
  summarize(mirrorProgram(plan.difficulty, plan.stage), plan.key);
}
for (let cycle = 1; cycle <= 8; cycle += 1) summarize(mirrorEndlessProgram(cycle), `endless-${cycle}`);
summarize(mirrorRampageProgram(), 'rampage');

console.log('\n# 계획 ↔ 엔진 차이');
for (const plan of MIRROR_STAGE_PLANS) {
  const a = mirrorProgram(plan.difficulty, plan.stage);
  const b = scheduleMirrorPlan(plan);
  const same =
    a.units.length === b.units.length &&
    a.units.every((u, i) => u.warnStart === b.units[i].warnStart && u.warnFrames === b.units[i].warnFrames);
  console.log(`${plan.key}: ${same ? '동일' : '차이 있음'}`);
}
void MIRROR_WINDOW;
void MIRROR_RAMPAGE_WINDOW;
