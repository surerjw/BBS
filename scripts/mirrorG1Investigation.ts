/**
 * G1(normal-2·hard-2) 지속 회피 통로 추가 조사 (GPT 최종 검수 조건).
 *
 * 실행: npx esbuild scripts/mirrorG1Investigation.ts --bundle --platform=node --format=esm --outfile=.tmp-test/g1.mjs && node .tmp-test/g1.mjs
 *
 * ① 프레임 단위 겹침 — 본체·분신 검격의 windup·잔류·발사 간격
 * ② 실제 이동 규칙(8방향 · 축당 2.6px/frame · 벽 클램프 14 · 충돌 반경 7)으로
 *    40px(여유 20px)·30·20·10·5·0px 기준 생존을 **144개 시작 위치**에서 재검증
 * ③ 대표 시작(아래보스)에서 실제 이동 경로를 찾아 최소 여유를 기록
 * ④ 띠 사이 물리적 여유(간격 − 폭 − 2×반경) 계산
 */
import { ARENA } from '../src/game/types';
import { MIRROR_PLAYER_RADIUS, mirrorProgram, type MirrorProgram } from '../src/game/mirrorBoss';
import { frameClearance } from '../tests/mirrorDodgeHarness';

const STEP = 2;
const CLAMP = 14;
const W = Math.floor(ARENA.w / STEP) + 1;
const H = Math.floor(ARENA.h / STEP) + 1;
const SPEED = 2.6;

function inPlayable(i: number, j: number): boolean {
  const x = i * STEP;
  const y = j * STEP;
  return x >= CLAMP && y >= CLAMP && x <= ARENA.w - CLAMP && y <= ARENA.h - CLAMP;
}

function freeGrid(program: MirrorProgram, t: number, margin: number): Uint8Array {
  const g = new Uint8Array(W * H);
  for (let j = 0; j < H; j += 1) {
    for (let i = 0; i < W; i += 1) {
      if (!inPlayable(i, j)) continue;
      g[j * W + i] = frameClearance(program, t, i * STEP, j * STEP) >= margin ? 1 : 0;
    }
  }
  return g;
}

/** 뒤에서 앞으로 DP. 이동은 8방향 1칸(2px, 대각 2.83px) — 실제(축당 2.6px)보다 보수적. */
function survive8(program: MirrorProgram, margin: number): Uint8Array {
  const all = new Uint8Array(W * H);
  for (let j = 0; j < H; j += 1) for (let i = 0; i < W; i += 1) all[j * W + i] = inPlayable(i, j) ? 1 : 0;
  let next = all;
  const dirs = [
    [0, 0],
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];
  for (let t = program.window - 1; t >= 0; t -= 1) {
    const free = freeGrid(program, t, margin);
    const cur = new Uint8Array(W * H);
    for (let j = 0; j < H; j += 1) {
      for (let i = 0; i < W; i += 1) {
        const idx = j * W + i;
        if (!free[idx]) continue;
        let ok = false;
        for (const [di, dj] of dirs) {
          const ni = i + di;
          const nj = j + dj;
          if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
          if (next[nj * W + ni] === 1) {
            ok = true;
            break;
          }
        }
        cur[idx] = ok ? 1 : 0;
      }
    }
    next = cur;
  }
  return next;
}

/** DP를 뒤로 풀어 실제 이동 경로를 복원한다(2px 격자·8방향·프레임당 1칸). */
function extractPath(program: MirrorProgram, margin: number, start: { x: number; y: number }): { alive: boolean; minC: number; frames: number; points: number[] } {
  const frames: Uint8Array[] = [];
  const all = new Uint8Array(W * H);
  for (let j = 0; j < H; j += 1) for (let i = 0; i < W; i += 1) all[j * W + i] = inPlayable(i, j) ? 1 : 0;
  frames[program.window] = all;
  const dirs = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  for (let t = program.window - 1; t >= 0; t -= 1) {
    const free = freeGrid(program, t, margin);
    const cur = new Uint8Array(W * H);
    const next = frames[t + 1];
    for (let j = 0; j < H; j += 1) {
      for (let i = 0; i < W; i += 1) {
        const idx = j * W + i;
        if (!free[idx]) continue;
        let ok = false;
        for (const [di, dj] of dirs) {
          const ni = i + di;
          const nj = j + dj;
          if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
          if (next[nj * W + ni] === 1) { ok = true; break; }
        }
        cur[idx] = ok ? 1 : 0;
      }
    }
    frames[t] = cur;
  }
  let i = Math.round(start.x / STEP);
  let j = Math.round(start.y / STEP);
  if (frames[0][j * W + i] !== 1) return { alive: false, minC: 0, frames: 0, points: [] };
  let minC = Infinity;
  let count = 0;
  const points: number[] = [i * STEP, j * STEP];
  for (let t = 0; t < program.window; t += 1) {
    minC = Math.min(minC, frameClearance(program, t, i * STEP, j * STEP));
    let best: { i: number; j: number; c: number } | null = null;
    for (const [di, dj] of dirs) {
      const ni = i + di;
      const nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
      if (frames[t + 1][nj * W + ni] !== 1) continue;
      const c = frameClearance(program, Math.min(program.window - 1, t + 1), ni * STEP, nj * STEP);
      if (!best || c > best.c) best = { i: ni, j: nj, c };
    }
    if (!best) break;
    i = best.i;
    j = best.j;
    count += 1;
    if (count % 30 === 0) points.push(i * STEP, j * STEP);
  }
  return { alive: count >= program.window - 1, minC, frames: count, points };
}

function startsGrid(step = 40): Array<{ x: number; y: number }> {
  const out: Array<{ x: number; y: number }> = [];
  for (let y = CLAMP + 20; y <= ARENA.h - CLAMP - 20; y += step) {
    for (let x = CLAMP + 20; x <= ARENA.w - CLAMP - 20; x += step) out.push({ x, y });
  }
  return out;
}

/**
 * 대표 시작에서 실제 이동(축당 2.6px/frame, 8방향) 경로를 빔 서치로 찾는다.
 * 목표: 매 프레임 clearance > 0, 그중 최소 여유를 최대화.
 */
function beamPath(program: MirrorProgram, start: { x: number; y: number }): { alive: boolean; minClearance: number; path: Array<{ x: number; y: number }> } | null {
  interface State { x: number; y: number; minC: number; path: Array<{ x: number; y: number }> }
  let beam: State[] = [{ x: start.x, y: start.y, minC: frameClearance(program, 0, start.x, start.y), path: [{ x: start.x, y: start.y }] }];
  const dirs = [
    [0, 0],
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];
  for (let t = 1; t <= program.window; t += 1) {
    const candidates: State[] = [];
    for (const s of beam) {
      for (const [dx, dy] of dirs) {
        const nx = Math.min(ARENA.w - CLAMP, Math.max(CLAMP, s.x + dx * SPEED));
        const ny = Math.min(ARENA.h - CLAMP, Math.max(CLAMP, s.y + dy * SPEED));
        const c = frameClearance(program, Math.min(t, program.window - 1), nx, ny);
        if (c <= 0) continue;
        candidates.push({ x: nx, y: ny, minC: Math.min(s.minC, c), path: [...s.path, { x: nx, y: ny }] });
      }
    }
    if (candidates.length === 0) return { alive: false, minClearance: 0, path: beam[0].path };
    // 최소 여유가 큰 순 + 같은 값이면 현재 여유가 큰 순으로 상위 400개 유지.
    candidates.sort((a, b) => b.minC - a.minC || frameClearance(program, Math.min(t, program.window - 1), b.x, b.y) - frameClearance(program, Math.min(t, program.window - 1), a.x, a.y));
    beam = candidates.slice(0, 400);
  }
  const best = beam.reduce((a, b) => (b.minC > a.minC ? b : a), beam[0]);
  return { alive: true, minClearance: best.minC, path: best.path };
}

function investigate(key: string, difficulty: 'normal' | 'hard', stage: 1 | 2 | 3 | 4): void {
  const p = mirrorProgram(difficulty, stage);
  console.log(`\n## ${key} — 창 ${p.window}f`);
  for (const u of p.units) {
    console.log(`  ${u.id}/${u.entity} 예고 ${u.warnStart}~${u.warnStart + u.warnFrames} · 판정 ${u.activations.map((a) => `${a.start}~${a.start + a.frames}`).join(', ')}`);
    if (u.hit.kind === 'slashes') {
      console.log(`    띠 ${u.hit.bars.map((b) => `${b.orient}${b.pos.toFixed(1)}(반폭 ${b.half})`).join(' ')}`);
    }
  }
  // 겹침 프레임
  const overlaps: string[] = [];
  for (let t = 0; t < p.window; t += 1) {
    const active = p.units.filter((u) => u.activations.some((a) => t >= a.start && t < a.start + a.frames));
    if (active.length >= 2) overlaps.push(String(t));
  }
  console.log(`  두 유닛 이상 판정 겹침: ${overlaps.length}프레임${overlaps.length ? ` (${overlaps[0]}~${overlaps[overlaps.length - 1]})` : ''}`);
  // 띠 사이 물리 여유
  const body = p.units.find((u) => u.id === 'G1' && u.entity === 'body');
  const clone = p.units.find((u) => u.id === 'G1' && u.entity !== 'body');
  if (body && body.hit.kind === 'slashes') {
    const pos = body.hit.bars.map((b) => b.pos).sort((a, b) => a - b);
    const gap = pos.length > 1 ? pos[1] - pos[0] : 0;
    console.log(
      `  띠 간격 ${gap.toFixed(1)}px · 폭 ${(body.hit.bars[0].half * 2).toFixed(1)}px · 판정 반폭 ${(body.hit.bars[0].half + MIRROR_PLAYER_RADIUS).toFixed(1)}px` +
        ` → 띠 사이 물리 여유 ${(gap - 2 * (body.hit.bars[0].half + MIRROR_PLAYER_RADIUS)).toFixed(1)}px`,
    );
    console.log(`  본체→분신 예고 간격 ${clone ? clone.warnStart - body.warnStart : '-'}f (Δ${p.delta}) · 잔류 ${body.activations[0].frames}f · 발사 간격 12f`);
  }
  // 144 시작 위치 생존
  const starts = startsGrid(40);
  for (const margin of [20, 15, 10, 5, 0]) {
    const grid = survive8(p, margin);
    let ok = 0;
    for (const s of starts) {
      const i = Math.round(s.x / STEP);
      const j = Math.round(s.y / STEP);
      if (grid[j * W + i] === 1) ok += 1;
    }
    console.log(`  8방향 2px 이동 · 여유 ${margin}px(${margin * 2}px 통로) 생존 ${ok}/${starts.length}`);
  }
  // 실제 이동 경로(대표 시작) — 보수적 2px 격자·8방향 DP 경로 복원
  for (const start of [
    { x: 240, y: 180 },
    { x: 240, y: 60 },
    { x: 240, y: 300 },
    { x: 60, y: 420 },
    { x: 420, y: 420 },
  ]) {
    for (const margin of [10, 20]) {
      const r = extractPath(p, margin, start);
      console.log(
        `  경로(여유 ${margin}px) ${start.x},${start.y}: ${r.alive ? `생존 ${r.frames}f · 최소 여유 ${r.minC.toFixed(1)}px` : '실패'} · trace ${r.points.slice(0, 12).join(' ')}`,
      );
    }
    void beamPath;
  }
}

investigate('normal-2', 'normal', 2);
investigate('hard-2', 'hard', 2);
