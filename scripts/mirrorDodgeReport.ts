/**
 * Mirror S0 공정성 계측 리포트 (F-1 안전 통로 · F-2 도달 · B4 기하).
 *
 * 실행: npm run report:mirror-dodge
 * 결과: 콘솔 표 + `docs/data/mirror-s0/safety.json`
 *
 * 16개 프로그램(난이도 4 × 단계 4)에 대해
 * - 활성 프레임의 최소 안전 통로 폭(가장 넓은 빈 원 지름)과 그 프레임
 * - 대표 시작 위치 5곳에서의 생존 가능성(보수적 격자 DP)
 * 을 잰다. 게임 코드·번들·DB 무관.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  MIRROR_WARN_MIN,
  mirrorProgram,
  type MirrorProgram,
} from '../src/game/mirrorBoss';
import { analyzeProgram, b4SecondBandEscape } from '../tests/mirrorDodgeHarness';
import type { Difficulty } from '../src/game/types';

const OUT = join('docs', 'data', 'mirror-s0');
mkdirSync(OUT, { recursive: true });
const DIFFICULTIES: Difficulty[] = ['easy', 'normal', 'hard', 'impossible'];
const PLAYER = { x: 240, y: 380 };

const rows: string[] = [];
const records: unknown[] = [];
let worst = { program: '', width: Infinity, frame: 0 };
let failures = 0;

for (const difficulty of DIFFICULTIES) {
  for (const stage of [1, 2, 3, 4] as const) {
    const program = mirrorProgram(difficulty, stage, PLAYER);
    const s = analyzeProgram(program);
    const survived = s.starts.filter((x) => x.survivable).length;
    if (s.minCorridor.width < 40) failures += 1;
    if (s.minCorridor.width < worst.width) worst = { program: `${difficulty}-${stage}`, width: s.minCorridor.width, frame: s.minCorridor.frame };
    rows.push(
      `| ${difficulty} ${stage} | ${s.activeFrames} | ${s.minCorridor.width.toFixed(1)} | ${s.minCorridor.frame} | ${survived}/${s.starts.length} | ${s.starts.filter((x) => !x.survivable).map((x) => x.name).join(', ') || '—'} |`,
    );
    records.push({ difficulty, stage, ...s });
    console.log(
      `${difficulty}-${stage}: minCorridor=${s.minCorridor.width.toFixed(1)}px @${s.minCorridor.frame}f starts=${survived}/${s.starts.length} active=${s.activeFrames}`,
    );
  }
}

console.log('\n| 프로그램 | 활성 프레임 | 최소 통로(px) | 그 프레임 | 생존 시작점 | 생존 불가 시작점 |');
console.log('| --- | --- | --- | --- | --- | --- |');
console.log(rows.join('\n'));

console.log(`\n가장 좁은 통로: ${worst.program} ${worst.width.toFixed(1)}px @${worst.frame}f`);
console.log(`F-1(≥40px) 위반 프로그램: ${failures}개`);

// B4 2단 대역 도달 거리(설계 §3-3의 D 44px 검산) — 불가능 기준
const b4Program: MirrorProgram = mirrorProgram('impossible', 3, PLAYER);
const b4 = b4Program.units.find((u) => u.id === 'B4');
if (b4) {
  const esc = b4SecondBandEscape(b4);
  console.log(
    `\nB4 1단 바깥 자리에서 2단 대역을 벗어나는 데 필요한 최대 이동: ${esc.maxRequiredMove.toFixed(1)}px ` +
      `(18f 예산 ${esc.budget.toFixed(1)}px = 2.6px/f × 18f)`,
  );
  console.log(
    `→ ${(esc.maxRequiredMove / 2.6).toFixed(1)}f 필요 / 예고 ${b4.warnFrames}f·간격 18f → ${esc.maxRequiredMove <= esc.budget ? '충족' : '위반'}` +
      ` (설계 가정 D=44px → 2.6px/f 16.9f)`,
  );
}

writeFileSync(
  join(OUT, 'safety.json'),
  JSON.stringify({ generatedFor: 'Mirror S0', player: PLAYER, worst, failures, records }, null, 2),
);
console.log(`\n저장: ${join(OUT, 'safety.json')} (예고 하한 ${MIRROR_WARN_MIN}f)`);
