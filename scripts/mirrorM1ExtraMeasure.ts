/**
 * Mirror M1 추가 계측 — CMD-20261221-003 (중앙선 이동·양쪽 판정 회피 경로·형태별 통로)
 *
 * 실제 판정 함수(mirrorBoss.ts)와 자동 회피 하네스(tests/mirrorDodgeHarness.ts)만 쓴다.
 * 출력: docs/data/mirror-m1-forms-20261221/extra-measurements.json
 *
 * 실행: npm run report:mirror-m1-extra
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import {
  MIRROR_CRACK_FORMS,
  MIRROR_M1_FORM_BY_DIFFICULTY,
  makeM1,
  mirrorHitTest,
  type Difficulty,
  type MirrorProgram,
  type MirrorCrackForm,
} from '../src/game/mirrorBoss';
import {
  GRID_H,
  GRID_W,
  corridorMargin,
  corridorScan,
  frameClearance,
  gridIndex,
  survivalDP,
  survivableWithMargin,
} from '../tests/mirrorDodgeHarness';

const EXTRA_STARTS = [
  { name: 'spawn', x: 240, y: 396 },
  { name: 'centerline', x: 240, y: 240 },
  { name: 'centerline-above-8', x: 240, y: 232 },
  { name: 'centerline-below-8', x: 240, y: 248 },
  { name: 'top-center', x: 240, y: 120 },
  { name: 'top-left', x: 60, y: 180 },
  { name: 'top-right', x: 420, y: 180 },
  { name: 'bottom-left', x: 60, y: 420 },
  { name: 'bottom-right', x: 420, y: 420 },
  { name: 'left-center', x: 40, y: 240 },
  { name: 'right-center', x: 440, y: 240 },
  { name: 'corner-tl', x: 30, y: 30 },
  { name: 'corner-br', x: 450, y: 450 },
];

function prog(unit: ReturnType<typeof makeM1>): MirrorProgram {
  const two = unit.activations.length === 2;
  return {
    difficulty: two ? 'hard' : 'normal',
    stage: 4,
    cycle: 1,
    delta: 24,
    cloneCount: 1,
    window: 160,
    warnDeadline: 120,
    counter: 100,
    units: [unit],
  };
}

function inPlayable(i: number, j: number): boolean {
  const x = i * 2;
  const y = j * 2;
  return x >= 14 && y >= 14 && x <= 480 - 14 && y <= 480 - 14;
}

function extraStartSurvival(program: MirrorProgram, margin: number): Record<string, boolean> {
  const all = new Uint8Array(GRID_W * GRID_H);
  for (let j = 0; j < GRID_H; j += 1) for (let i = 0; i < GRID_W; i += 1) all[j * GRID_W + i] = inPlayable(i, j) ? 1 : 0;
  let next = all;
  for (let t = program.window - 1; t >= 0; t -= 1) {
    const free = new Uint8Array(GRID_W * GRID_H);
    for (let j = 0; j < GRID_H; j += 1) {
      for (let i = 0; i < GRID_W; i += 1) {
        if (!inPlayable(i, j)) continue;
        free[j * GRID_W + i] = frameClearance(program, t, i * 2, j * 2) >= margin ? 1 : 0;
      }
    }
    const cur = new Uint8Array(GRID_W * GRID_H);
    for (let j = 0; j < GRID_H; j += 1) {
      for (let i = 0; i < GRID_W; i += 1) {
        const idx = j * GRID_W + i;
        if (!free[idx]) continue;
        let ok = next[idx] === 1;
        if (!ok && i > 0) ok = next[idx - 1] === 1;
        if (!ok && i < GRID_W - 1) ok = next[idx + 1] === 1;
        if (!ok && j > 0) ok = next[idx - GRID_W] === 1;
        if (!ok && j < GRID_H - 1) ok = next[idx + GRID_W] === 1;
        cur[idx] = ok ? 1 : 0;
      }
    }
    next = cur;
  }
  const out: Record<string, boolean> = {};
  for (const s of EXTRA_STARTS) out[s.name] = next[gridIndex(s.x, s.y)] === 1;
  return out;
}

const results: Array<Record<string, unknown>> = [];
for (const form of MIRROR_CRACK_FORMS as MirrorCrackForm[]) {
  for (const variant of [0, 1]) {
    for (const difficulty of ['normal', 'hard'] as Difficulty[]) {
      if (variant === 1 && difficulty === 'normal') continue; // 변형 1은 양쪽 판정(hard)만 — 실행 시간 절약
      const unit = makeM1(0, difficulty, { x: 240, y: 380 }, 240, { form, variant });
      const program = prog(unit);
      const margin = corridorMargin(program, [20, 15, 10, 5, 2]);
      const scan = corridorScan(program);
      const dp = survivalDP(program);
      const firstStart = unit.activations[0].start;
      const firstEnd = firstStart + unit.activations[0].frames;
      const secondStart = unit.activations[1]?.start ?? -1;
      const secondEnd = unit.activations[1] ? secondStart + unit.activations[1].frames : -1;
      const minWidthIn = (from: number, to: number): number => {
        let w = Infinity;
        for (const row of scan.series) if (row.frame >= from && row.frame < to) w = Math.min(w, row.width);
        return w === Infinity ? 0 : w;
      };
      results.push({
        form,
        variant,
        difficulty,
        defaultFormForDifficulty: MIRROR_M1_FORM_BY_DIFFICULTY[difficulty] === form,
        twoSided: unit.activations.length === 2,
        activations: unit.activations.map((a) => ({ start: a.start, end: a.start + a.frames, role: a.role, damage: a.damage })),
        corridorMarginPx: margin.width,
        standardStartsPassed: margin.passedStarts.length,
        minFrameCorridorPx: Number(scan.min.width.toFixed(2)),
        minCorridorAtFrame: scan.min.frame,
        corridorFirstActiveMinPx: Number(minWidthIn(firstStart, firstEnd).toFixed(2)),
        corridorSecondActiveMinPx: unit.activations.length === 2 ? Number(minWidthIn(secondStart, secondEnd).toFixed(2)) : null,
        extraStartsMargin20: extraStartSurvival(program, 20),
        dpSurvivable: {
          topStart: dp.survivableStarts[gridIndex(240, 120)] === 1,
          bottomStart: dp.survivableStarts[gridIndex(240, 380)] === 1,
          centerline: dp.survivableStarts[gridIndex(240, 240)] === 1,
        },
      });
      console.log(
        `${form} v${variant} ${difficulty}: margin ${margin.width}px, starts ${margin.passedStarts.length}/5, minCorridor ${scan.min.width.toFixed(1)}px@${scan.min.frame}, firstActive ${minWidthIn(firstStart, firstEnd).toFixed(1)} / second ${unit.activations.length === 2 ? minWidthIn(secondStart, secondEnd).toFixed(1) : '-'}`,
      );
    }
  }
}

// 하네스의 survivableWithMargin과 위 래퍼가 같은 결과인지 표본 확인(구현 이중화 방지)
{
  const u = makeM1(0, 'hard', { x: 240, y: 380 }, 240, { form: 'cross', variant: 1 });
  const p = prog(u);
  const a = survivableWithMargin(p, 20)[gridIndex(240, 120)];
  const b = extraStartSurvival(p, 20)['top-center'] ? 1 : 0;
  if (a !== b) throw new Error(`margin grid mismatch: ${a} vs ${b}`);
}

const outPath = 'docs/data/mirror-m1-forms-20261221/extra-measurements.json';
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify({ generatedAt: new Date().toISOString(), results }, null, 2));
console.log(`saved ${outPath} (${results.length} programs)`);
