/**
 * 검격 웨이브 배치의 난수 소비량 계측 (CMD-20261211-019, 게임 코드 무변경).
 *
 * 실행: `GEAR_OUT=<경로> node .tmp-test/slashDrawProbe.mjs`
 *
 * `startGearAttack(state, 'slash', ...)`를 실제로 호출하면서 그 안에서 소비된 `Math.random`
 * 호출 수를 세고, 만들어진 웨이브 위치의 최소 간격을 함께 기록한다.
 * 목적: `Beta 4.2.7`(12회 후보 시도)과 `Beta 4.2.8`(`planSlashPositions`)이 **같은 시드에서도
 * 이후 난수열을 다르게 진행시키는 이유**를 수치로 남기는 것. 게임 코드는 읽기만 한다.
 */
import { writeFileSync } from 'node:fs';
import { createGearKnightState, startGearAttack } from '../src/game/gearKnight';
import { installSeededRandom, seedRandom } from '../tests/gearEndlessHarness';

interface Config {
  label: string;
  enhanced: boolean;
  orientation: 'h' | 'v';
  playerX: number;
  stage: number;
}

const CONFIGS: Config[] = [
  { label: '기본 수평', enhanced: false, orientation: 'h', playerX: 240, stage: 1 },
  { label: '기본 수직(가운데)', enhanced: false, orientation: 'v', playerX: 240, stage: 1 },
  { label: '기본 수직(벽 60)', enhanced: false, orientation: 'v', playerX: 60, stage: 1 },
  { label: '기본 수직(벽 420)', enhanced: false, orientation: 'v', playerX: 420, stage: 1 },
  { label: '강화 수평', enhanced: true, orientation: 'h', playerX: 240, stage: 3 },
  { label: '강화 수직(벽 60)', enhanced: true, orientation: 'v', playerX: 60, stage: 3 },
];

const SAMPLES = 400;
const seed = 20261211;

const restore = installSeededRandom();
let draws = 0;
const baseRandom = Math.random;
Math.random = () => {
  draws += 1;
  return baseRandom();
};

const groups = CONFIGS.map((cfg) => {
  const perCall: number[] = [];
  const minGaps: number[] = [];
  const counts: number[] = [];
  for (let i = 0; i < SAMPLES; i += 1) {
    seedRandom(seed + i);
    const state = createGearKnightState();
    draws = 0;
    startGearAttack(state, 'slash', 'impossible', cfg.stage, cfg.playerX, cfg.enhanced, cfg.orientation, {});
    perCall.push(draws);
    const pos = state.slashes.map((s) => s.pos).sort((a, b) => a - b);
    counts.push(pos.length);
    let min = Number.POSITIVE_INFINITY;
    for (let k = 1; k < pos.length; k += 1) min = Math.min(min, pos[k] - pos[k - 1]);
    minGaps.push(pos.length > 1 ? min : Number.NaN);
  }
  const mean = (v: number[]): number => v.reduce((a, b) => a + b, 0) / v.length;
  return {
    label: cfg.label,
    waves: counts[0],
    draws: { mean: mean(perCall), min: Math.min(...perCall), max: Math.max(...perCall) },
    under65: (minGaps.filter((g) => g < 65).length / SAMPLES) * 100,
    under53: (minGaps.filter((g) => g < 53).length / SAMPLES) * 100,
    minGapP50: [...minGaps].sort((a, b) => a - b)[Math.floor(SAMPLES / 2)],
  };
});

Math.random = baseRandom;
restore();

const payload = { baseline: process.env.GEAR_BASELINE ?? 'unknown', samples: SAMPLES, seed, groups };
process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
const jsonPath = process.env.GEAR_OUT;
if (jsonPath) {
  writeFileSync(jsonPath, JSON.stringify(payload));
}
