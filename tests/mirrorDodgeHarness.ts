/**
 * Mirror 자동 회피·공정성 하네스 (Beta 6.0.0).
 *
 * `src/game/mirrorBoss.ts`의 **실제 판정 함수**(`mirrorActivationIndex`·`mirrorUnitFrameDistance`·
 * `mirrorHitTest`)만 써서 안전 통로(F-1)와 생존(F-2)을 잰다. 게임 로직을 복제하지 않는다.
 *
 * 두 축을 구분한다.
 * - ① 안전 통로 폭: 매 프레임 "플레이어 중심이 들어갈 수 있는 가장 큰 빈 원"의 지름. 40px 미만이면 위반 후보.
 * - ② 생존 가능성: 시작 위치에서 창 끝까지 **연속으로 안전한** 경로가 있는지. 이동 2px/f(보수적).
 *
 * 40px 지속 통로는 "모든 프레임에서 여유 ≥ 20px인 경로가 존재하는가"로 검증한다(통로 폭 = 2 × 여유).
 * 자동 계측은 사람의 체감·판독을 대신하지 않는다.
 */

import { ARENA } from '../src/game/types';
import {
  MIRROR_PLAYER_RADIUS,
  mirrorActivationIndex,
  mirrorUnitFrameDistance,
  type MirrorProgram,
} from '../src/game/mirrorBoss';

export const PLAYER_CLAMP = 14;
export const PLAYER_SPEED = 2.6;
export const PLAYER_RADIUS = MIRROR_PLAYER_RADIUS;

/** 한 지점의 여유(px). 활성 판정과 벽까지의 최소 거리. 음수면 이미 위험하다. */
export function frameClearance(program: MirrorProgram, t: number, x: number, y: number): number {
  let clearance = Math.min(x - PLAYER_CLAMP, y - PLAYER_CLAMP, ARENA.w - PLAYER_CLAMP - x, ARENA.h - PLAYER_CLAMP - y);
  for (const unit of program.units) {
    if (mirrorActivationIndex(unit, t) < 0) continue;
    clearance = Math.min(clearance, mirrorUnitFrameDistance(unit, t, x, y, PLAYER_RADIUS));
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

/** 매 프레임의 "가장 넓은 빈 원" 지름. 8px 격자 → 4·2·1·0.5px 국소 정밀화. */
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
// 40px 지속 통로 — 모든 프레임에서 여유 ≥ margin인 경로가 있는가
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

function freeGridMargin(program: MirrorProgram, t: number, margin: number): Uint8Array {
  const grid = new Uint8Array(GRID_W * GRID_H);
  for (let j = 0; j < GRID_H; j += 1) {
    for (let i = 0; i < GRID_W; i += 1) {
      if (!inPlayable(i, j)) continue;
      grid[j * GRID_W + i] = frameClearance(program, t, cellX(i), cellX(j)) >= margin ? 1 : 0;
    }
  }
  return grid;
}

export function survivableWithMargin(program: MirrorProgram, margin: number): Uint8Array {
  const all = new Uint8Array(GRID_W * GRID_H);
  for (let j = 0; j < GRID_H; j += 1) for (let i = 0; i < GRID_W; i += 1) all[j * GRID_W + i] = inPlayable(i, j) ? 1 : 0;
  let next = all;
  for (let t = program.window - 1; t >= 0; t -= 1) {
    const free = freeGridMargin(program, t, margin);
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
  return next;
}

export interface MarginResult {
  margin: number;
  width: number;
  passedStarts: string[];
  failedStarts: string[];
}

/** F-1: 40px 지속 통로를 여유 기준으로 직접 검증한다(20px 여유 = 지름 40px). */
export function corridorMargin(program: MirrorProgram, margins: number[] = [20, 15, 10, 5, 2]): MarginResult {
  for (const margin of margins) {
    const grid = survivableWithMargin(program, margin);
    const passed: string[] = [];
    const failed: string[] = [];
    for (const start of START_POINTS) {
      if (grid[gridIndex(start.x, start.y)] === 1) passed.push(start.name);
      else failed.push(start.name);
    }
    if (failed.length === 0) return { margin, width: margin * 2, passedStarts: passed, failedStarts: failed };
  }
  return { margin: 0, width: 0, passedStarts: [], failedStarts: START_POINTS.map((s) => s.name) };
}

// ─────────────────────────────────────────────────────────────────────────────
// 30f 지속 안전 구역 폭
// ─────────────────────────────────────────────────────────────────────────────

export interface SustainedResult {
  frame: number;
  width: number;
  x: number;
  y: number;
}

function freeGridStep(program: MirrorProgram, t: number, step: number): Uint8Array {
  const cols = Math.floor((ARENA.w - PLAYER_CLAMP * 2) / step) + 1;
  const rows = Math.floor((ARENA.h - PLAYER_CLAMP * 2) / step) + 1;
  const grid = new Uint8Array(cols * rows);
  for (let j = 0; j < rows; j += 1) {
    const y = PLAYER_CLAMP + j * step;
    for (let i = 0; i < cols; i += 1) {
      const x = PLAYER_CLAMP + i * step;
      grid[j * cols + i] = frameClearance(program, t, x, y) > 0 ? 1 : 0;
    }
  }
  return grid;
}

function largestDisk(grid: Uint8Array, cols: number, rows: number, step: number): { width: number; x: number; y: number } {
  const INF = 1e9;
  const dist = new Float64Array(cols * rows);
  for (let k = 0; k < grid.length; k += 1) dist[k] = grid[k] ? INF : 0;
  for (let j = 0; j < rows; j += 1) {
    for (let i = 0; i < cols; i += 1) {
      const k = j * cols + i;
      if (!grid[k]) continue;
      let best = dist[k];
      if (i > 0) best = Math.min(best, dist[k - 1] + 1);
      if (j > 0) best = Math.min(best, dist[k - cols] + 1);
      if (i > 0 && j > 0) best = Math.min(best, dist[k - cols - 1] + Math.SQRT2);
      if (i < cols - 1 && j > 0) best = Math.min(best, dist[k - cols + 1] + Math.SQRT2);
      dist[k] = best;
    }
  }
  for (let j = rows - 1; j >= 0; j -= 1) {
    for (let i = cols - 1; i >= 0; i -= 1) {
      const k = j * cols + i;
      if (!grid[k]) continue;
      let best = dist[k];
      if (i < cols - 1) best = Math.min(best, dist[k + 1] + 1);
      if (j < rows - 1) best = Math.min(best, dist[k + cols] + 1);
      if (i < cols - 1 && j < rows - 1) best = Math.min(best, dist[k + cols + 1] + Math.SQRT2);
      if (i > 0 && j < rows - 1) best = Math.min(best, dist[k + cols - 1] + Math.SQRT2);
      dist[k] = best;
    }
  }
  let bestK = -1;
  let bestD = -1;
  for (let k = 0; k < dist.length; k += 1) {
    if (dist[k] > bestD && Number.isFinite(dist[k])) {
      bestD = dist[k];
      bestK = k;
    }
  }
  if (bestK < 0) return { width: 0, x: 0, y: 0 };
  const i = bestK % cols;
  const j = Math.floor(bestK / cols);
  return { width: bestD * step * 2, x: PLAYER_CLAMP + i * step, y: PLAYER_CLAMP + j * step };
}

export function sustainedCorridorScan(
  program: MirrorProgram,
  horizon = 30,
  step = 4,
): { min: SustainedResult; series: SustainedResult[] } {
  const cols = Math.floor((ARENA.w - PLAYER_CLAMP * 2) / step) + 1;
  const rows = Math.floor((ARENA.h - PLAYER_CLAMP * 2) / step) + 1;
  const free: Uint8Array[] = [];
  for (let t = 0; t < program.window; t += 1) free.push(freeGridStep(program, t, step));
  const series: SustainedResult[] = [];
  let min: SustainedResult = { frame: -1, width: Infinity, x: 0, y: 0 };
  const blocked = new Uint8Array(cols * rows);
  for (let t = program.window - 1; t >= 0; t -= 1) {
    const add = free[t];
    for (let k = 0; k < add.length; k += 1) if (!add[k]) blocked[k] = Math.min(255, blocked[k] + 1);
    const dropFrame = t + horizon + 1;
    if (dropFrame < program.window) {
      const drop = free[dropFrame];
      for (let k = 0; k < drop.length; k += 1) if (!drop[k] && blocked[k] > 0) blocked[k] -= 1;
    }
    const relevant = isFrameActive(program, t) || program.units.some((u) => mirrorActivationIndex(u, t + horizon) >= 0);
    if (!relevant) continue;
    const grid = new Uint8Array(cols * rows);
    for (let k = 0; k < blocked.length; k += 1) grid[k] = blocked[k] === 0 ? 1 : 0;
    const disk = largestDisk(grid, cols, rows, step);
    const result: SustainedResult = { frame: t, width: disk.width, x: disk.x, y: disk.y };
    series.push(result);
    if (result.width < min.width) min = result;
  }
  return { min, series };
}

export function sustainedAtFrameFine(program: MirrorProgram, frame: number, horizon = 30): SustainedResult {
  const step = 1;
  const cols = Math.floor((ARENA.w - PLAYER_CLAMP * 2) / step) + 1;
  const rows = Math.floor((ARENA.h - PLAYER_CLAMP * 2) / step) + 1;
  const blocked = new Uint8Array(cols * rows);
  for (let t = frame; t <= Math.min(program.window - 1, frame + horizon); t += 1) {
    const g = freeGridStep(program, t, step);
    for (let k = 0; k < g.length; k += 1) if (!g[k]) blocked[k] = 1;
  }
  const grid = new Uint8Array(cols * rows);
  for (let k = 0; k < blocked.length; k += 1) grid[k] = blocked[k] ? 0 : 1;
  const disk = largestDisk(grid, cols, rows, step);
  return { frame, width: disk.width, x: disk.x, y: disk.y };
}

// ─────────────────────────────────────────────────────────────────────────────
// 생존 DP (2px 격자 · 4방향 · 프레임당 2px)
// ─────────────────────────────────────────────────────────────────────────────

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
  survivableStarts: Uint8Array;
  frames: Uint8Array[];
  skippedFrames: number;
}

export function survivalDP(program: MirrorProgram): SurvivalResult {
  const all = new Uint8Array(GRID_W * GRID_H);
  for (let j = 0; j < GRID_H; j += 1) for (let i = 0; i < GRID_W; i += 1) all[j * GRID_W + i] = inPlayable(i, j) ? 1 : 0;

  const frames: Uint8Array[] = new Array(program.window + 1);
  frames[program.window] = all;
  let skippedFrames = 0;
  for (let t = program.window - 1; t >= 0; t -= 1) {
    const next = frames[t + 1];
    if (!isFrameActive(program, t)) {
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

/** 대표 시작 위치 — 중앙·모서리·보스 아래·좌우 벽·분할선 위/아래. */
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

export function analyzeProgram(program: MirrorProgram): ProgramSafety {
  const { min, activeFrames } = corridorScan(program);
  const dp = survivalDP(program);
  const starts = START_POINTS.map((s) => ({ name: s.name, survivable: dp.survivableStarts[gridIndex(s.x, s.y)] === 1 }));
  return { minCorridor: min, activeFrames, starts, skippedFrames: dp.skippedFrames };
}

export function widestFreeDisk(program: MirrorProgram, t: number): CorridorResult {
  return corridorScan(program, 1).series.find((s) => s.frame === t) ?? { frame: t, width: 0, x: 0, y: 0 };
}
