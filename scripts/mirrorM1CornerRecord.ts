/**
 * Mirror M1 모서리·벽 시작점 계측 — 벽 클램프(14px)와 공격 판정 여유를 분리해 기록 (CMD-20261221-005).
 * 실패를 삭제하지 않고 위치·측정 기준과 함께 남긴다.
 * 출력: docs/data/mirror-m1-forms-20261221/corner-and-wall.json
 * 실행: npm run report:mirror-m1-corner
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import {
  MIRROR_CRACK_FORMS,
  makeM1,
  mirrorUnitFrameDistance,
  type Difficulty,
  type MirrorProgram,
  type MirrorCrackForm,
} from '../src/game/mirrorBoss';

const CLAMP = 14;
const ARENA = 480;
const PR = 7;
const STEP = 2;
const W = ARENA / STEP + 1;
const N = W * W;

const STARTS = [
  { name: 'spawn', x: 240, y: 396 },
  { name: 'centerline', x: 240, y: 240 },
  { name: 'top-center', x: 240, y: 120 },
  { name: 'corner30-tl', x: 30, y: 30 },
  { name: 'corner30-tr', x: 450, y: 30 },
  { name: 'corner30-bl', x: 30, y: 450 },
  { name: 'corner30-br', x: 450, y: 450 },
  { name: 'wall30-left', x: 30, y: 240 },
  { name: 'wall30-right', x: 450, y: 240 },
  { name: 'wall30-top', x: 240, y: 30 },
  { name: 'wall30-bottom', x: 240, y: 450 },
  { name: 'corner40-tl', x: 40, y: 40 },
  { name: 'corner40-tr', x: 440, y: 40 },
  { name: 'corner40-bl', x: 40, y: 440 },
  { name: 'corner40-br', x: 440, y: 440 },
  { name: 'wall40-left', x: 40, y: 240 },
  { name: 'wall40-right', x: 440, y: 240 },
  { name: 'wall40-top', x: 240, y: 40 },
  { name: 'wall40-bottom', x: 240, y: 440 },
];

function wallClearance(x: number, y: number): number {
  return Math.min(x - CLAMP, y - CLAMP, ARENA - CLAMP - x, ARENA - CLAMP - y);
}

function attackClearance(program: MirrorProgram, t: number, x: number, y: number): number {
  let best = Infinity;
  for (const unit of program.units) {
    const d = mirrorUnitFrameDistance(unit, t, x, y, PR);
    if (d < best) best = d;
  }
  return best;
}

function clearance(program: MirrorProgram, t: number, x: number, y: number, ignoreWall: boolean): number {
  const a = attackClearance(program, t, x, y);
  if (ignoreWall) return a;
  return Math.min(wallClearance(x, y), a);
}

function inPlayable(i: number, j: number): boolean {
  const x = i * STEP;
  const y = j * STEP;
  return x >= CLAMP && y >= CLAMP && x <= ARENA - CLAMP && y <= ARENA - CLAMP;
}

function dp(program: MirrorProgram, margin: number, ignoreWall: boolean): Record<string, boolean> {
  // 벽 무시 모드에서도 플레이어가 이동할 수 있는 영역은 클램프 안쪽이다.
  const playable = new Uint8Array(N);
  for (let j = 0; j < W; j += 1) for (let i = 0; i < W; i += 1) if (inPlayable(i, j)) playable[j * W + i] = 1;
  let next = playable;
  for (let t = program.window - 1; t >= 0; t -= 1) {
    const active = program.units.some((u) => u.activations.some((a) => t >= a.start && t < a.start + a.frames));
    const free = new Uint8Array(N);
    if (active) {
      for (let j = 0; j < W; j += 1) {
        for (let i = 0; i < W; i += 1) {
          if (!playable[j * W + i]) continue;
          const x = i * STEP;
          const y = j * STEP;
          if (ignoreWall) {
            free[j * W + i] = attackClearance(program, t, x, y) >= margin ? 1 : 0;
          } else {
            if (wallClearance(x, y) < margin) continue;
            free[j * W + i] = attackClearance(program, t, x, y) >= margin ? 1 : 0;
          }
        }
      }
    } else {
      for (let j = 0; j < W; j += 1) {
        for (let i = 0; i < W; i += 1) {
          if (!playable[j * W + i]) continue;
          if (ignoreWall || wallClearance(i * STEP, j * STEP) >= margin) free[j * W + i] = 1;
        }
      }
    }
    const cur = new Uint8Array(N);
    for (let j = 0; j < W; j += 1) {
      for (let i = 0; i < W; i += 1) {
        const idx = j * W + i;
        if (!free[idx]) continue;
        let ok = next[idx] === 1;
        if (!ok && i > 0) ok = next[idx - 1] === 1;
        if (!ok && i < W - 1) ok = next[idx + 1] === 1;
        if (!ok && j > 0) ok = next[idx - W] === 1;
        if (!ok && j < W - 1) ok = next[idx + W] === 1;
        cur[idx] = ok ? 1 : 0;
      }
    }
    next = cur;
  }
  const out: Record<string, boolean> = {};
  for (const s of STARTS) {
    const i = Math.round(s.x / STEP);
    const j = Math.round(s.y / STEP);
    out[s.name] = next[j * W + i] === 1;
  }
  return out;
}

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

const results: Array<Record<string, unknown>> = [];
for (const form of MIRROR_CRACK_FORMS as MirrorCrackForm[]) {
  for (const variant of [0, 1]) {
    for (const difficulty of ['normal', 'hard'] as Difficulty[]) {
      if (variant === 1 && difficulty === 'normal') continue;
      const unit = makeM1(0, difficulty, { x: 240, y: 380 }, 240, { form, variant });
      const p = prog(unit);
      const full = dp(p, 20, false);
      const attackOnly = dp(p, 20, true);
      results.push({
        form,
        variant,
        difficulty,
        wallClamp: CLAMP,
        marginPx: 20,
        starts: STARTS.map((s) => ({
          name: s.name,
          x: s.x,
          y: s.y,
          wallClearancePx: wallClearance(s.x, s.y),
          passWallAndAttack20: full[s.name],
          passAttackOnly20: attackOnly[s.name],
        })),
      });
      const fullPass = Object.values(full).filter(Boolean).length;
      const attackPass = Object.values(attackOnly).filter(Boolean).length;
      console.log(`${form} v${variant} ${difficulty}: wall+attack 20px ${fullPass}/${STARTS.length} · attack-only 20px ${attackPass}/${STARTS.length}`);
    }
  }
}

const outPath = 'docs/data/mirror-m1-forms-20261221/corner-and-wall.json';
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify({ generatedAt: new Date().toISOString(), note: '벽 클램프 14px로 30px 위치의 벽 여유는 16px(<20) — 공격 판정 여유와 분리해 기록', results }, null, 2));
console.log(`saved ${outPath}`);
