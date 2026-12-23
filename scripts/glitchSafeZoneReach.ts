/**
 * Glitch 고정 안전지대 — 스폰에서 도달 가능성 확인 (CMD-20261221-006).
 * 안전지대 셀: 그 창의 모든 활성 프레임에서 clearance > 0 인 8px 격자 셀(정지 기준).
 * 도달 가능: (a) 스폰 자체가 안전지대, 또는 (b) 첫 활성 프레임 전(경고 전)에 2.6px/f로 직선 이동해 안전지대 셀에 닿을 수 있음.
 * 출력: docs/data/glitch-deep-qa-20261221/safezone-reach.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import type { Difficulty } from '../src/game/types';
import { glitchProgram, glitchUnitDistance, GLITCH_PLAYER_RADIUS, type GlitchProgram } from '../src/game/glitchBoss';

const CLAMP = 14; const PR = GLITCH_PLAYER_RADIUS; const A = 480; const SPAWN = { x: 240, y: 396 };
const DIFFS: Difficulty[] = ['easy', 'normal', 'hard', 'impossible'];
const STAGES: Array<1 | 2 | 3 | 4> = [1, 2, 3, 4];
function clearance(program: GlitchProgram, t: number, x: number, y: number): number {
  let c = Math.min(x - CLAMP, y - CLAMP, A - CLAMP - x, A - CLAMP - y);
  for (const u of program.units) { const d = glitchUnitDistance(u, t, x, y, PR); if (d < c) c = d; }
  return c;
}
function activeAt(program: GlitchProgram, t: number): boolean {
  return program.units.some((u) => t >= u.resolveStart && t < u.resolveStart + u.resolveFrames);
}
const rows: Array<Record<string, unknown>> = [];
for (const d of DIFFS) for (const st of STAGES) {
  const prog = glitchProgram(d, st, SPAWN);
  let spawnSafe = true;
  for (let t = 0; t < prog.window; t += 1) if (activeAt(prog, t) && clearance(prog, t, SPAWN.x, SPAWN.y) <= 0) spawnSafe = false;
  const firstActive = Math.min(...prog.units.map((u) => u.resolveStart));
  let nearest = Infinity; let nearestCell: { x: number; y: number } | null = null; let safeCells = 0; let total = 0;
  for (let y = CLAMP + 2; y <= A - CLAMP - 2; y += 8) for (let x = CLAMP + 2; x <= A - CLAMP - 2; x += 8) {
    total += 1;
    let ok = true;
    for (let t = 0; t < prog.window; t += 1) { if (activeAt(prog, t) && clearance(prog, t, x, y) <= 0) { ok = false; break; } }
    if (!ok) continue;
    safeCells += 1;
    const dist = Math.hypot(x - SPAWN.x, y - SPAWN.y);
    if (dist < nearest) { nearest = dist; nearestCell = { x, y }; }
  }
  const travelFrames26 = Math.ceil(nearest / 2.6);
  const reachableBeforeFirst = spawnSafe || travelFrames26 <= firstActive;
  rows.push({
    key: `${d}-${st}`, draft: prog.draft, window: prog.window, firstActive, spawnSafe,
    safeFraction: Number((safeCells / total).toFixed(3)), nearestSafeCell: nearestCell,
    nearestDistPx: Number(nearest.toFixed(1)), travelFrames26, reachableBeforeFirst,
  });
  console.log(`${d}-${st}: firstActive ${firstActive}f, spawnSafe ${spawnSafe}, safe ${(safeCells / total * 100).toFixed(0)}%, nearest ${nearest.toFixed(0)}px (${travelFrames26}f@2.6) reachableBeforeFirst ${reachableBeforeFirst}`);
}
const outPath = 'docs/data/glitch-deep-qa-20261221/safezone-reach.json';
mkdirSync('docs/data/glitch-deep-qa-20261221', { recursive: true });
writeFileSync(outPath, JSON.stringify({ note: 'fixed safe zone = zero damage in all active frames (8px grid); reachableBeforeFirst = spawn safe OR straight-line travel at 2.6px/f before first active frame', rows }, null, 2));
console.log('saved', outPath);
