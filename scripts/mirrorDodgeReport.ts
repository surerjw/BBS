/**
 * Mirror Beta 6.0.0 자동 회피·공정성 보고서 (QA 도구).
 *
 * 실행: npm run report:mirror-dodge
 *
 * 16개 단계 + M1 단독(4난이도) + 폭주에 대해
 * - 순간 빈 원(가장 넓은 안전 원의 지름)
 * - 30f 지속 안전 구역
 * - 40px 지속 통로(여유 20px 경로)와 대표 시작 5곳 생존
 * 을 출력한다. 자동 계측은 사람 체감을 대신하지 않는다.
 */
import { MIRROR_RAMPAGE_WINDOW, MIRROR_STAGE_PLANS, makeM1, mirrorProgram, mirrorRampageProgram, type MirrorProgram } from '../src/game/mirrorBoss';
import { analyzeProgram, corridorMargin, frameClearance, sustainedCorridorScan } from '../tests/mirrorDodgeHarness';

function report(program: MirrorProgram, key: string, withMargin = false): void {
  const a = analyzeProgram(program);
  const s = sustainedCorridorScan(program, 30, 4);
  const starts = a.starts.filter((x) => x.survivable).length;
  if (withMargin) {
    const m = corridorMargin(program);
    console.log(
      `${key.padEnd(14)} 순간 ${a.minCorridor.width.toFixed(0).padStart(3)}px@${String(a.minCorridor.frame).padStart(3)} · ` +
        `30f ${s.min.width.toFixed(0).padStart(3)}px · 40px통로 ${m.width >= 40 ? 'O' : 'X'}(${m.width}px) · 시작 ${m.passedStarts.length}/5`,
    );
    if (m.failedStarts.length > 0) console.log(`   실패 시작: ${m.failedStarts.join(', ')}`);
  } else {
    console.log(
      `${key.padEnd(14)} 순간 ${a.minCorridor.width.toFixed(0).padStart(3)}px@${String(a.minCorridor.frame).padStart(3)} · ` +
        `30f ${s.min.width.toFixed(0).padStart(3)}px · (40px 통로는 M1·normal-4에서 별도 계측) · 시작 ${starts}/5`,
    );
  }
}

const only = process.argv.slice(2).filter((a) => !a.startsWith('-'));
for (const plan of MIRROR_STAGE_PLANS) {
  if (only.length > 0 && !only.some((k) => plan.key.startsWith(k))) continue;
  report(mirrorProgram(plan.difficulty, plan.stage), plan.key, plan.key === 'normal-4');
  if (typeof globalThis.gc === 'function') globalThis.gc();
}

for (const difficulty of ['easy', 'normal', 'hard', 'impossible'] as const) {
  if (only.length > 0 && !only.includes('m1')) continue;
  const program: MirrorProgram = {
    difficulty,
    stage: 4,
    cycle: 1,
    delta: 24,
    cloneCount: 1,
    window: 450,
    warnDeadline: 360,
    counter: 270,
    units: [makeM1(0, difficulty, { x: 240, y: 380 })],
  };
  report(program, `M1-${difficulty}`, true);
}

console.log('\n# 폭주(1440f) 순간 통로 표본(8px 격자)');
if (only.length === 0 || only.includes('rampage')) {
  const rampage = mirrorRampageProgram();
  let worst = { t: 0, w: Infinity };
  for (let t = 0; t < MIRROR_RAMPAGE_WINDOW; t += 5) {
    let best = -Infinity;
    for (let y = 14; y <= 466; y += 8) {
      for (let x = 14; x <= 466; x += 8) best = Math.max(best, frameClearance(rampage, t, x, y));
    }
    if (best * 2 < worst.w) worst = { t, w: best * 2 };
  }
  console.log(`폭주 최소 순간 빈 원 ${worst.w.toFixed(0)}px @${worst.t}f`);
}
