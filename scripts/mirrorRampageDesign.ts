/**
 * Mirror Beta 6.0.0 폭주 시간표 보고서 (QA 도구).
 *
 * 실행: npm run report:mirror-rampage
 *
 * 폭주 프로그램의 구간별 유닛·동시 공격·예고 간격을 출력한다.
 */
import {
  MIRROR_RAMPAGE_PHASES,
  MIRROR_RAMPAGE_WINDOW,
  mirrorConcurrentAttacks,
  mirrorConcurrentWarnings,
  mirrorRampageProgram,
  mirrorWarningStarts,
  validateMirrorProgram,
} from '../src/game/mirrorBoss';

const p = mirrorRampageProgram();
console.log(`폭주 창 ${p.window}f · 예고 마감 ${p.warnDeadline}f · Δ${p.delta} · 유닛 ${p.units.length}`);
console.log(`위반 ${validateMirrorProgram(p).length}건 · 새 예고 [${mirrorWarningStarts(p).join(', ')}]`);

for (const phase of MIRROR_RAMPAGE_PHASES) {
  let maxAtk = 0;
  let maxWarn = 0;
  for (let t = phase.start; t < phase.end; t += 1) {
    maxAtk = Math.max(maxAtk, mirrorConcurrentAttacks(p, t));
    maxWarn = Math.max(maxWarn, mirrorConcurrentWarnings(p, t));
  }
  const units = p.units.filter((u) => u.warnStart >= phase.start && u.warnStart < phase.end);
  console.log(
    `\n${phase.name} (${phase.start}~${phase.end}f) — 유닛 ${units.length} · 동시공격 ≤${maxAtk} · 동시예고 ≤${maxWarn}`,
  );
  for (const u of units) {
    console.log(`  ${u.id}/${u.entity} 예고 ${u.warnStart}+${u.warnFrames} 판정 ${u.activations.map((a) => `${a.start}+${a.frames}`).join(' ')}`);
  }
}
void MIRROR_RAMPAGE_WINDOW;
