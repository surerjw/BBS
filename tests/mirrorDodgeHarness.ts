/**
 * Mirror 자동 회피·공정성 하네스 (S0).
 *
 * 목적
 * - `src/game/mirrorBoss.ts`의 **실제 판정 함수**(`mirrorWarningAlive`·`mirrorActivationIndex`·
 *   `mirrorHitTest`)만 써서 안전 통로(F-1)와 도달 시간(F-2)을 잰다. 게임 로직을 복제하지 않는다.
 * - 판정 모델이 해석적(띠·폴리라인·원)이므로 **격자 근사 없이** 각 지점의 여유(clearance)를
 *   정확히 계산할 수 있다. 격자는 "가장 넓은 빈 원"의 후보를 찾는 데만 쓰고, 후보는 국소 탐색으로 정밀화한다.
 *
 * 두 축을 구분한다(설계 §14-1)
 * - ① 안전 통로 폭(F-1): 매 프레임 "플레이어 중심이 들어갈 수 있는 가장 큰 빈 원"의 지름.
 *   위험 판정이 활성인 프레임만 잰다. 40px 미만이면 그 프레임이 위반 후보다.
 * - ② 생존 가능성(F-2·강제 피격): 시작 위치에서 공격 창 끝까지 **연속으로 안전한** 경로가 있는지.
 *   이동은 프레임당 2px(격자 2px·4방향)로 **보수적으로** 계산한다(실제 2.6px/f보다 느리다).
 *   "생존 불가"가 곧 "사람이 못 피한다"는 뜻은 아니다 — 격자·속도 근사의 한계를 함께 기록한다.
 *
 * 이 파일은 테스트/도구 계층이며 게임 코드·번들·DB에 아무것도 쓰지 않는다.
 */

import { ARENA } from '../src/game/types';
import {
  MIRROR_PLAYER_RADIUS,
  mirrorActivationIndex,
  mirrorOrbitPosition,
  mirrorThrowPosition,
  distanceToPolyline,
  type MirrorProgram,
  type MirrorUnit,
} from '../src/game/mirrorBoss';

/** 플레이어 중심 클램프(기존 보스와 같은 14px). */
export const PLAYER_CLAMP = 14;
/** 보스 턴 이동 속도(px/frame). */
export const PLAYER_SPEED = 2.6;
/** 피격 반지름. */
export const PLAYER_RADIUS = MIRROR_PLAYER_RADIUS;

/** 한 지점의 여유(px). 활성 판정과 벽까지의 최소 거리. 음수면 이미 위험하다. */
export function frameClearance(program: MirrorProgram, t: number, x: number, y: number): number {
  // 화면 경계: 플레이어 중심은 14px 안쪽까지만 갈 수 있다.
  let clearance = Math.min(x - PLAYER_CLAMP, y - PLAYER_CLAMP, ARENA.w - PLAYER_CLAMP - x, ARENA.h - PLAYER_CLAMP - y);
  for (const unit of program.units) {
    const index = mirrorActivationIndex(unit, t);
    if (index < 0) continue;
    const hit = unit.hit;
    if (hit.kind === 'band') {
      const d = hit.orient === 'h' ? Math.abs(y - hit.pos) : Math.abs(x - hit.pos);
      clearance = Math.min(clearance, d - (hit.half + PLAYER_RADIUS));
    } else if (hit.kind === 'poly') {
      const act = unit.activations[index];
      const points = act.segment === undefined ? hit.points : [hit.points[act.segment], hit.points[act.segment + 1]];
      clearance = Math.min(clearance, distanceToPolyline(x, y, points) - (hit.half + PLAYER_RADIUS));
    } else if (hit.kind === 'orbit') {
      const p = mirrorOrbitPosition(hit, t, unit.activations[index].start);
      clearance = Math.min(clearance, Math.hypot(p.x - x, p.y - y) - (hit.coreR + PLAYER_RADIUS));
    } else {
      const p = mirrorThrowPosition(hit, t, unit.activations[index].start);
      clearance = Math.min(clearance, Math.hypot(p.x - x, p.y - y) - (hit.radius + PLAYER_RADIUS));
    }
  }
  return clearance;
}

export function isFrameActive(program: MirrorProgram, t: number): boolean {
  return program.units.some((u) => mirrorActivationIndex(u, t) >= 0);
}

export interface CorridorResult {
  frame: number;
  width: number;
  x: number;
  y: number;
}

/**
 * 매 프레임의 "가장 넓은 빈 원" 지름을 잰다.
 * 8px 격자로 후보를 찾고, 상위 후보를 4→2→1→0.5px로 국소 정밀화한다.
 */
export function corridorScan(program: MirrorProgram, framesPerSample = 1): {
  min: CorridorResult;
  series: CorridorResult[];
  activeFrames: number;
} {
  const series: CorridorResult[] = [];
  const step = 8;
  let min: CorridorResult = { frame: -1, width: Infinity, x: 0, y: 0 };
  let activeFrames = 0;
  for (let t = 0; t < program.window; t += framesPerSample) {
    if (!isFrameActive(program, t)) continue;
    activeFrames += 1;
    const candidates: Array<{ x: number; y: number; c: number }> = [];
    for (let y = PLAYER_CLAMP; y <= ARENA.h - PLAYER_CLAMP; y += step) {
      for (let x = PLAYER_CLAMP; x <= ARENA.w - PLAYER_CLAMP; x += step) {
        const c = frameClearance(program, t, x, y);
        if (c > 0) candidates.push({ x, y, c });
      }
    }
    candidates.sort((a, b) => b.c - a.c);
    let best = { x: 0, y: 0, c: -Infinity };
    for (const cand of candidates.slice(0, 6)) {
      let bx = cand.x;
      let by = cand.y;
      let bc = frameClearance(program, t, bx, by);
      for (const s of [4, 2, 1, 0.5]) {
        let improved = true;
        while (improved) {
          improved = false;
          for (const [dx, dy] of [
            [s, 0],
            [-s, 0],
            [0, s],
            [0, -s],
            [s, s],
            [s, -s],
            [-s, s],
            [-s, -s],
          ]) {
            const nx = Math.min(ARENA.w - PLAYER_CLAMP, Math.max(PLAYER_CLAMP, bx + dx));
            const ny = Math.min(ARENA.h - PLAYER_CLAMP, Math.max(PLAYER_CLAMP, by + dy));
            const nc = frameClearance(program, t, nx, ny);
            if (nc > bc + 1e-9) {
              bx = nx;
              by = ny;
              bc = nc;
              improved = true;
            }
          }
        }
      }
      if (bc > best.c) best = { x: bx, y: by, c: bc };
    }
    const result: CorridorResult = { frame: t, width: best.c * 2, x: best.x, y: best.y };
    series.push(result);
    if (result.width < min.width) min = result;
  }
  return { min, series, activeFrames };
}

// ─────────────────────────────────────────────────────────────────────────────
// 생존 가능성 DP (격자 2px · 4방향 · 프레임당 2px = 보수적)
// ─────────────────────────────────────────────────────────────────────────────

export const GRID_STEP = 2;
export const GRID_W = Math.floor(ARENA.w / GRID_STEP) + 1;
export const GRID_H = Math.floor(ARENA.h / GRID_STEP) + 1;

function cellX(i: number): number {
  return i * GRID_STEP;
}

function inPlayable(i: number, j: number): boolean {
  const x = cellX(i);
  const y = cellX(j);
  return x >= PLAYER_CLAMP && y >= PLAYER_CLAMP && x <= ARENA.w - PLAYER_CLAMP && y <= ARENA.h - PLAYER_CLAMP;
}

/** 프레임 t의 자유 격자(1 = 설 수 있음). */
export function freeGrid(program: MirrorProgram, t: number): Uint8Array {
  const grid = new Uint8Array(GRID_W * GRID_H);
  for (let j = 0; j < GRID_H; j += 1) {
    for (let i = 0; i < GRID_W; i += 1) {
      if (!inPlayable(i, j)) continue;
      grid[j * GRID_W + i] = frameClearance(program, t, cellX(i), cellX(j)) > 0 ? 1 : 0;
    }
  }
  return grid;
}

export interface SurvivalResult {
  /** 생존 가능한 시작 셀 집합(프레임 0 기준). */
  survivableStarts: Uint8Array;
  /** 각 프레임의 생존 가능 격자(질의용). */
  frames: Uint8Array[];
  /** 모든 셀이 자유였던 프레임 수(계산 생략). */
  skippedFrames: number;
}

/**
 * 뒤에서 앞으로 DP: `S[f](c)` = c에 서서 f..창끝까지 연속으로 안전하게 지낼 수 있는가.
 * 위험 판정이 없는 프레임은 전부 자유이므로 계산을 건너뛴다.
 */
export function survivalDP(program: MirrorProgram): SurvivalResult {
  const all = new Uint8Array(GRID_W * GRID_H);
  for (let j = 0; j < GRID_H; j += 1) for (let i = 0; i < GRID_W; i += 1) all[j * GRID_W + i] = inPlayable(i, j) ? 1 : 0;

  const frames: Uint8Array[] = new Array(program.window + 1);
  frames[program.window] = all;
  let skippedFrames = 0;
  for (let t = program.window - 1; t >= 0; t -= 1) {
    const next = frames[t + 1];
    if (!isFrameActive(program, t)) {
      // 위험이 없는 프레임: 다음 프레임의 생존 가능 집합을 그대로 쓸 수 있는지 확인
      let allNext = true;
      for (let k = 0; k < next.length; k += 1) {
        if (inPlayable(k % GRID_W, Math.floor(k / GRID_W)) && next[k] === 0) {
          allNext = false;
          break;
        }
      }
      if (allNext) {
        frames[t] = all;
        skippedFrames += 1;
        continue;
      }
    }
    const free = freeGrid(program, t);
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
    frames[t] = cur;
  }
  return { survivableStarts: frames[0], frames, skippedFrames };
}

export function gridIndex(x: number, y: number): number {
  const i = Math.round(Math.min(GRID_W - 1, Math.max(0, x / GRID_STEP)));
  const j = Math.round(Math.min(GRID_H - 1, Math.max(0, y / GRID_STEP)));
  return j * GRID_W + i;
}

export interface StartPoint {
  name: string;
  x: number;
  y: number;
}

/** 대표 시작 위치 — 중앙·모서리·보스 아래·좌우 벽. */
export const START_POINTS: StartPoint[] = [
  { name: 'center', x: 240, y: 300 },
  { name: 'bottom-left', x: 60, y: 420 },
  { name: 'bottom-right', x: 420, y: 420 },
  { name: 'below-body', x: 240, y: 180 },
  { name: 'left-wall', x: 40, y: 260 },
];

export interface ProgramSafety {
  minCorridor: CorridorResult;
  activeFrames: number;
  starts: Array<{ name: string; survivable: boolean }>;
  skippedFrames: number;
}

/** 한 프로그램의 F-1·F-2 측정. */
export function analyzeProgram(program: MirrorProgram): ProgramSafety {
  const { min, activeFrames } = corridorScan(program);
  const dp = survivalDP(program);
  const starts = START_POINTS.map((s) => ({ name: s.name, survivable: dp.survivableStarts[gridIndex(s.x, s.y)] === 1 }));
  return { minCorridor: min, activeFrames, starts, skippedFrames: dp.skippedFrames };
}

/** 특정 프레임에서 플레이어가 서 있을 수 있는 가장 넓은 빈 원(정밀). 진단·보고용. */
export function widestFreeDisk(program: MirrorProgram, t: number): CorridorResult {
  return corridorScan(program, 1).series.find((s) => s.frame === t) ?? { frame: t, width: 0, x: 0, y: 0 };
}

/**
 * B4 "1단을 피한 자리에서 2단까지 실제로 움직여야 하는 거리" (설계 §3-3의 D 검산).
 *
 * 1단 대역의 바로 바깥(여유 0)에 선 플레이어를 가정하고, 그 자리가 2단 대역 안이면
 * **대역을 벗어나는 데 필요한 최소 이동 거리**를 잰다. 두 경로는 조각에서 만나므로
 * 조각 근처가 최악값이다. 18f 간격에서 이동 가능한 거리는 2.6 × 18 = 46.8px이다.
 */
export function b4SecondBandEscape(unit: MirrorUnit): {
  maxRequiredMove: number;
  maxAt: { x: number; y: number };
  budget: number;
  frames: number;
} {
  const FRAMES = 18;
  const budget = 2.6 * FRAMES;
  if (unit.hit.kind !== 'poly' || unit.hit.points.length !== 3) {
    return { maxRequiredMove: 0, maxAt: { x: 0, y: 0 }, budget, frames: FRAMES };
  }
  const [a, b, c] = unit.hit.points;
  const band = unit.hit.half + PLAYER_RADIUS; // 13px
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  let maxRequiredMove = 0;
  let maxAt = { x: 0, y: 0 };
  for (let s = 0; s <= 1.0001; s += 0.02) {
    const px = a.x + dx * s;
    const py = a.y + dy * s;
    for (const side of [1, -1]) {
      const x = px + nx * side * band;
      const y = py + ny * side * band;
      if (x < PLAYER_CLAMP || y < PLAYER_CLAMP || x > ARENA.w - PLAYER_CLAMP || y > ARENA.h - PLAYER_CLAMP) continue;
      const d2 = distanceToPolyline(x, y, [b, c]);
      const required = Math.max(0, band - d2);
      if (required > maxRequiredMove) {
        maxRequiredMove = required;
        maxAt = { x, y };
      }
    }
  }
  return { maxRequiredMove, maxAt, budget, frames: FRAMES };
}
