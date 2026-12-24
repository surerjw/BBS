/**
 * Beta 6.3.0 CMD-20261224-010 최종 출시 게이트 — 1f 기준 공정성 계측.
 * - 실제 이동 속도 2.6px/frame · 2.6px 격자 · 4방향+정지 DP(보수적, 실제 조이스틱의 부분집합)
 * - 40px 지속 통로: 2px 격자 · 여유 margin 20px · 4방향 DP (기존 harness corridorMargin과 동일 정의)
 * - 판정 기하·탄환 위치는 엔진 함수(mirrorRingBullets·mirrorSingularityBullets·distanceToPolyline·mirrorUnitFrameDistance)만 사용
 *   빠른 계산을 위해 정적 도형(band/poly/slashes/cracks)은 활성별 clearance 필드를 1회 계산해 두고,
 *   bullet(ring/singularity)은 엔진이 돌려준 탄환 좌표로 원 판정을 마스킹한다(엔진 판정과 동치임을 표본 교차검증).
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { ARENA } from '../src/game/types';
import {
  MIRROR_ARENA,
  MIRROR_ATTACK_IDS,
  MIRROR_MAX_ACTIVE_UNITS,
  MIRROR_MAX_CONCURRENT_ATTACKS,
  MIRROR_MAX_RESIDUAL_C1_UNITS,
  MIRROR_PLAYER_RADIUS,
  MIRROR_STAGE_PLANS,
  distanceToPolyline,
  mirrorActivationIndex,
  mirrorConcurrencyAt,
  mirrorEndlessProgram,
  mirrorHitTest,
  mirrorPracticeProgram,
  mirrorProgram,
  mirrorRampageProgram,
  mirrorRingBullets,
  mirrorSingularityBullets,
  mirrorUnitFrameDistance,
  mirrorWarningAlive,
  validateMirrorProgram,
  type MirrorActivation,
  type MirrorUnit,
} from '../src/game/mirrorBoss';
import { mirrorActiveSlashSegments } from '../src/game/mirrorRender';
import { mirrorPracticeProgramFor } from '../src/game/mirrorBattleFlow';
import { frameClearance, PLAYER_CLAMP, START_POINTS } from '../tests/mirrorDodgeHarness';

const PR = MIRROR_PLAYER_RADIUS;
const OUT = process.env.GATE_OUT ?? 'docs/data/beta-630-cmd010/gate';
const PLAYER = { x: 240, y: 396 }; // MirrorBattle 실제 스폰
const SPAWN = { x: 240, y: 396 };

interface GridDef { step: number; n: number; cells: number; pos: (i: number) => number; }
function makeGrid(step: number): GridDef {
  const n = Math.floor((ARENA.w - PLAYER_CLAMP * 2) / step + 1e-9) + 1;
  return { step, n, cells: n * n, pos: (i: number) => PLAYER_CLAMP + step * i };
}

/** 정적 도형(활성 1개)의 clearance 필드. bullet은 계산하지 않는다(별도). */
function staticClearanceField(unit: MirrorUnit, actIndex: number, g: GridDef): Float32Array | null {
  const hit = unit.hit;
  if (hit.kind === 'ring' || hit.kind === 'singularity') return null;
  const act = unit.activations[actIndex];
  const f = new Float32Array(g.cells);
  const n = g.n;
  const half = hit.kind === 'band' || hit.kind === 'poly' || hit.kind === 'cracks'
    ? hit.half
    : hit.kind === 'slashes'
      ? (hit.bars[act.segment ?? 0]?.half ?? 0)
      : 0;
  for (let j = 0; j < n; j += 1) {
    const y = g.pos(j);
    for (let i = 0; i < n; i += 1) {
      const x = g.pos(i);
      let d: number;
      if (hit.kind === 'band') d = (hit.orient === 'h' ? Math.abs(y - hit.pos) : Math.abs(x - hit.pos)) - (half + PR);
      else if (hit.kind === 'slashes') {
        const bar = hit.bars[act.segment ?? 0];
        d = bar ? (bar.orient === 'h' ? Math.abs(y - bar.pos) : Math.abs(x - bar.pos)) - (bar.half + PR) : Infinity;
      } else if (hit.kind === 'poly') d = distanceToPolyline(x, y, hit.points) - (hit.half + PR);
      else {
        const lines = act.role === 'mirror' ? hit.sourceLines : hit.lines;
        let best = Infinity;
        for (const line of lines) best = Math.min(best, distanceToPolyline(x, y, line));
        d = best - (hit.half + PR);
      }
      f[j * n + i] = d;
    }
  }
  return f;
}

interface ProgramPrep {
  g: GridDef;
  wall: Float32Array;
  staticFields: Map<string, Float32Array>; // uid:actIndex
}

function prep(program: { units: MirrorUnit[] }, g: GridDef): ProgramPrep {
  const wall = new Float32Array(g.cells);
  for (let j = 0; j < g.n; j += 1) {
    const y = g.pos(j);
    for (let i = 0; i < g.n; i += 1) {
      const x = g.pos(i);
      wall[j * g.n + i] = Math.min(x - PLAYER_CLAMP, y - PLAYER_CLAMP, ARENA.w - PLAYER_CLAMP - x, ARENA.h - PLAYER_CLAMP - y);
    }
  }
  const staticFields = new Map<string, Float32Array>();
  for (const u of program.units) {
    for (let ai = 0; ai < u.activations.length; ai += 1) {
      const f = staticClearanceField(u, ai, g);
      if (f) staticFields.set(`${u.uid}:${ai}`, f);
    }
  }
  return { g, wall, staticFields };
}

/** 한 프레임의 자유 셀(clearance >= margin; margin 0이면 > 0) */
function freeFrame(program: { units: MirrorUnit[] }, prep: ProgramPrep, t: number, margin: number): Uint8Array {
  const g = prep.g;
  const out = new Uint8Array(g.cells);
  const strict = margin > 0 ? 'ge' : 'gt';
  for (let k = 0; k < g.cells; k += 1) {
    const w = prep.wall[k];
    out[k] = strict === 'ge' ? (w >= margin ? 1 : 0) : (w > 0 ? 1 : 0);
  }
  for (const u of program.units) {
    for (let ai = 0; ai < u.activations.length; ai += 1) {
      const a = u.activations[ai];
      if (t < a.start || t >= a.start + a.frames) continue;
      const f = prep.staticFields.get(`${u.uid}:${ai}`);
      if (f) {
        if (strict === 'ge') { for (let k = 0; k < g.cells; k += 1) if (out[k] && f[k] < margin) out[k] = 0; }
        else { for (let k = 0; k < g.cells; k += 1) if (out[k] && f[k] <= 0) out[k] = 0; }
        continue;
      }
      const hit = u.hit;
      if (hit.kind === 'ring' || hit.kind === 'singularity') {
        const bullets = hit.kind === 'ring'
          ? mirrorRingBullets(hit, t, a.start)
          : mirrorSingularityBullets(hit, t, a.start, a.role === 'shard' ? 'shard' : 'blast');
        for (const b of bullets) {
          const R = b.r + PR + margin;
          const i0 = Math.max(0, Math.floor((b.x - R - PLAYER_CLAMP) / g.step));
          const i1 = Math.min(g.n - 1, Math.ceil((b.x + R - PLAYER_CLAMP) / g.step));
          const j0 = Math.max(0, Math.floor((b.y - R - PLAYER_CLAMP) / g.step));
          const j1 = Math.min(g.n - 1, Math.ceil((b.y + R - PLAYER_CLAMP) / g.step));
          for (let j = j0; j <= j1; j += 1) {
            const dy = g.pos(j) - b.y;
            for (let i = i0; i <= i1; i += 1) {
              const k = j * g.n + i;
              if (!out[k]) continue;
              const dx = g.pos(i) - b.x;
              const d2 = dx * dx + dy * dy;
              if (strict === 'ge' ? d2 < R * R : d2 <= R * R) out[k] = 0;
            }
          }
        }
      }
    }
  }
  return out;
}

function anyAttackActive(program: { units: MirrorUnit[] }, t: number): boolean {
  return program.units.some((u) => mirrorActivationIndex(u, t) >= 0);
}

/** 자유 셀 격자에서 가장 큰 빈 원(셀 중심) 후보 찾기 — 거리 변환(2패스 chamfer) + 엔진 frameClearance로 정밀화 */
function largestDisk(program: { units: MirrorUnit[]; window: number }, free: Uint8Array, g: GridDef, t: number, topK = 4): { width: number; x: number; y: number } {
  const n = g.n;
  const INF = 1e9;
  const dist = new Float32Array(n * n);
  for (let k = 0; k < n * n; k += 1) dist[k] = free[k] ? INF : 0;
  for (let j = 0; j < n; j += 1) {
    for (let i = 0; i < n; i += 1) {
      const k = j * n + i;
      if (!free[k]) continue;
      let d = dist[k];
      if (i > 0) d = Math.min(d, dist[k - 1] + 1);
      if (j > 0) d = Math.min(d, dist[k - n] + 1);
      if (i > 0 && j > 0) d = Math.min(d, dist[k - n - 1] + Math.SQRT2);
      if (i < n - 1 && j > 0) d = Math.min(d, dist[k - n + 1] + Math.SQRT2);
      dist[k] = d;
    }
  }
  for (let j = n - 1; j >= 0; j -= 1) {
    for (let i = n - 1; i >= 0; i -= 1) {
      const k = j * n + i;
      if (!free[k]) continue;
      let d = dist[k];
      if (i < n - 1) d = Math.min(d, dist[k + 1] + 1);
      if (j < n - 1) d = Math.min(d, dist[k + n] + 1);
      if (i < n - 1 && j < n - 1) d = Math.min(d, dist[k + n + 1] + Math.SQRT2);
      if (i > 0 && j < n - 1) d = Math.min(d, dist[k + n - 1] + Math.SQRT2);
      dist[k] = d;
    }
  }
  // 상위 후보(거리 큰 셀, 서로 멀리)
  const cands: Array<{ k: number; d: number }> = [];
  for (let k = 0; k < n * n; k += 1) if (free[k] && dist[k] < INF) cands.push({ k, d: dist[k] });
  cands.sort((a, b) => b.d - a.d);
  const picked: Array<{ i: number; j: number }> = [];
  for (const c of cands) {
    const i = c.k % n; const j = Math.floor(c.k / n);
    if (picked.every((p) => Math.abs(p.i - i) + Math.abs(p.j - j) > 2)) picked.push({ i, j });
    if (picked.length >= topK) break;
  }
  let best = { c: -Infinity, x: 0, y: 0 };
  for (const p of picked) {
    let bx = g.pos(p.i); let by = g.pos(p.j);
    let bc = frameClearance(program as never, t, bx, by);
    for (const s of [g.step / 2, 1, 0.5]) {
      let improved = true;
      while (improved) {
        improved = false;
        for (const [dx, dy] of [[s, 0], [-s, 0], [0, s], [0, -s], [s, s], [s, -s], [-s, s], [-s, -s]]) {
          const nx = Math.min(ARENA.w - PLAYER_CLAMP, Math.max(PLAYER_CLAMP, bx + dx));
          const ny = Math.min(ARENA.h - PLAYER_CLAMP, Math.max(PLAYER_CLAMP, by + dy));
          const nc = frameClearance(program as never, t, nx, ny);
          if (nc > bc + 1e-9) { bx = nx; by = ny; bc = nc; improved = true; }
        }
      }
    }
    if (bc > best.c) best = { c: bc, x: bx, y: by };
  }
  return { width: best.c > 0 ? best.c * 2 : 0, x: best.x, y: best.y };
}

interface DpOptions { g: GridDef; margin: number; diagonal: boolean; }

function buildFreeFrames(program: { units: MirrorUnit[]; window: number }, opt: DpOptions): { prep: ProgramPrep; frames: Uint8Array[] } {
  const prep = prepGrid(program, opt.g);
  const frames: Uint8Array[] = [];
  for (let t = 0; t < program.window; t += 1) frames.push(freeFrame(program, prep, t, opt.margin));
  return { prep, frames };
}

function prepGrid(program: { units: MirrorUnit[] }, g: GridDef): ProgramPrep {
  return prep(program, g);
}

/** 뒤로 DP — survivable[t][cell] */
function backwardDP(frames: Uint8Array[], g: GridDef, diagonal: boolean): Uint8Array {
  const n = g.n;
  let next = new Uint8Array(g.cells).fill(1);
  const allFrames: Uint8Array[] = new Array(frames.length);
  for (let t = frames.length - 1; t >= 0; t -= 1) {
    const free = frames[t];
    const cur = new Uint8Array(g.cells);
    const diag = diagonal;
    for (let j = 0; j < n; j += 1) {
      for (let i = 0; i < n; i += 1) {
        const k = j * n + i;
        if (!free[k]) continue;
        let ok = next[k] === 1;
        if (!ok && i > 0 && next[k - 1]) ok = true;
        if (!ok && i < n - 1 && next[k + 1]) ok = true;
        if (!ok && j > 0 && next[k - n]) ok = true;
        if (!ok && j < n - 1 && next[k + n]) ok = true;
        if (!ok && diag) {
          if (i > 0 && j > 0 && next[k - n - 1]) ok = true;
          if (i < n - 1 && j > 0 && next[k - n + 1]) ok = true;
          if (i > 0 && j < n - 1 && next[k + n - 1]) ok = true;
          if (i < n - 1 && j < n - 1 && next[k + n + 1]) ok = true;
        }
        cur[k] = ok ? 1 : 0;
      }
    }
    allFrames[t] = cur;
    next = cur;
  }
  return allFrames[0];
}

function idxOf(g: GridDef, x: number, y: number): number {
  const i = Math.max(0, Math.min(g.n - 1, Math.round((x - PLAYER_CLAMP) / g.step)));
  const j = Math.max(0, Math.min(g.n - 1, Math.round((y - PLAYER_CLAMP) / g.step)));
  return j * g.n + i;
}

interface ProgramGateResult {
  key: string; kind: string; difficulty: string; stage: number; cycle?: number; window: number; units: number; attacks: string[];
  rules: string[];
  concurrency: { maxCurrent: number; maxResidualC1: number; maxTotal: number; violations: number };
  v1SingleViolations: number;
  windowEnd: { activeActivations: number; warningsAlive: number; hitSamples: number; maxDamage: number };
  g1RenderMismatch: number;
  survival1f: {
    spawnSurvivable: boolean; startResults: Record<string, boolean>; startsPassed: number;
    fixedSafeCells: number; fixedSafePct: number;
    minSafeCellsActive: number; minSafeCellsActivePct: number; minSafeFrame: number;
    minInstantCorridor: { width: number; frame: number; x: number; y: number };
    minSustained30f: { width: number; frame: number; x: number; y: number };
    diagonalLenientSpawn: boolean; diagonalLenientStarts: number;
  };
  corridor40: { margin: number; width: number; passedStarts: number; failedStarts: string[] };
  perFrameSamples?: unknown;
}

function computeV1Single(program: { units: MirrorUnit[]; window: number }): number {
  let bad = 0;
  for (let t = 0; t < program.window; t += 1) {
    let active = 0;
    for (const u of program.units) {
      if (u.id !== 'V1') continue;
      if (u.activations.some((a) => t >= a.start && t < a.start + a.frames)) active += 1;
    }
    if (active > 1) bad += 1;
  }
  return bad;
}

function g1Mismatches(program: { units: MirrorUnit[]; window: number }): number {
  let bad = 0;
  for (let t = 0; t < program.window; t += 1) {
    for (const u of program.units) {
      if (u.id !== 'G1' || u.hit.kind !== 'slashes') continue;
      const active: number[] = [];
      for (const a of u.activations) if (t >= a.start && t < a.start + a.frames) active.push(a.segment ?? 0);
      const drawn = mirrorActiveSlashSegments(u, t);
      const A = new Set(active); const B = new Set(drawn);
      if (A.size !== B.size || [...A].some((x) => !B.has(x))) bad += 1;
    }
  }
  return bad;
}

function analyze(key: string, kind: string, program: ReturnType<typeof mirrorProgram>, opts: { sustained?: boolean } = {}): ProgramGateResult {
  const rules = validateMirrorProgram(program).map((v) => `${v.rule}:${v.detail}`);
  let maxCurrent = 0; let maxResidualC1 = 0; let maxTotal = 0; let violations = 0;
  for (let t = 0; t < program.window; t += 1) {
    const c = mirrorConcurrencyAt(program, t);
    maxCurrent = Math.max(maxCurrent, c.current);
    maxResidualC1 = Math.max(maxResidualC1, c.residualC1);
    maxTotal = Math.max(maxTotal, c.total);
    if (c.current > MIRROR_MAX_CONCURRENT_ATTACKS || c.residualC1 > MIRROR_MAX_RESIDUAL_C1_UNITS || c.total > MIRROR_MAX_ACTIVE_UNITS || (c.current === 2 && c.residualC1 > 1)) violations += 1;
  }
  const v1SingleViolations = computeV1Single(program);
  // 창 종료
  let activeEnd = 0; let warnEnd = 0; let maxDamage = 0;
  for (const u of program.units) {
    for (const a of u.activations) if (program.window >= a.start && program.window < a.start + a.frames) activeEnd += 1;
    if (mirrorWarningAlive(u, program.window)) warnEnd += 1;
  }
  const gEnd = makeGrid(2.6);
  for (let j = 0; j < gEnd.n; j += 1) for (let i = 0; i < gEnd.n; i += 1) {
    const hit = mirrorHitTest(program, program.window, gEnd.pos(i), gEnd.pos(j), PR);
    if (hit.damage > maxDamage) maxDamage = hit.damage;
  }
  const g1Mismatch = g1Mismatches(program);

  // 1f survival @2.6px grid
  const g26 = makeGrid(2.6);
  const prep26 = prepGrid(program, g26);
  const freeFrames: Uint8Array[] = [];
  for (let t = 0; t < program.window; t += 1) freeFrames.push(freeFrame(program, prep26, t, 0));
  const surv4 = backwardDP(freeFrames, g26, false);
  const surv8 = backwardDP(freeFrames, g26, true);
  const startResults: Record<string, boolean> = {};
  let startsPassed = 0;
  for (const s of START_POINTS) {
    const ok = surv4[idxOf(g26, s.x, s.y)] === 1;
    startResults[s.name] = ok; if (ok) startsPassed += 1;
  }
  const spawnSurvivable = surv4[idxOf(g26, SPAWN.x, SPAWN.y)] === 1;
  const diagLenientSpawn = surv8[idxOf(g26, SPAWN.x, SPAWN.y)] === 1;
  let diagStarts = 0; for (const s of START_POINTS) if (surv8[idxOf(g26, s.x, s.y)] === 1) diagStarts += 1;
  // fixed safe (전 프레임 자유)
  let fixedSafe = 0;
  for (let k = 0; k < g26.cells; k += 1) {
    let ok = true; for (let t = 0; t < program.window; t += 1) if (!freeFrames[t][k]) { ok = false; break; }
    if (ok) fixedSafe += 1;
  }
  // min safe cells per active frame + min instant corridor
  let minSafe = Infinity; let minSafeFrame = -1;
  let minCorridor = { width: Infinity, frame: -1, x: 0, y: 0 };
  for (let t = 0; t < program.window; t += 1) {
    if (!anyAttackActive(program, t)) continue;
    let cnt = 0; for (let k = 0; k < g26.cells; k += 1) if (freeFrames[t][k]) cnt += 1;
    if (cnt < minSafe) { minSafe = cnt; minSafeFrame = t; }
    const d = largestDisk(program, freeFrames[t], g26, t);
    if (d.width < minCorridor.width) minCorridor = { width: d.width, frame: t, x: d.x, y: d.y };
  }
  // 30f 지속 안전 구역 최소 폭 (2.6px 격자, blocked count sliding)
  let sustained = { width: Infinity, frame: -1, x: 0, y: 0 };
  if (opts.sustained !== false) {
    const horizon = 30;
    const n = g26.n;
    const counts = new Uint16Array(g26.cells);
    let minS = { width: Infinity, frame: -1, x: 0, y: 0 };
    for (let t = program.window - 1; t >= 0; t -= 1) {
      const add = freeFrames[t];
      for (let k = 0; k < g26.cells; k += 1) if (!add[k]) counts[k] += 1;
      const dropFrame = t + horizon + 1;
      if (dropFrame < program.window) { const drop = freeFrames[dropFrame]; for (let k = 0; k < g26.cells; k += 1) if (!drop[k] && counts[k] > 0) counts[k] -= 1; }
      const relevant = anyAttackActive(program, t) || anyAttackActive(program, Math.min(program.window - 1, t + horizon));
      if (!relevant) continue;
      // 지속 안전 셀: counts===0
      const grid = new Uint8Array(g26.cells);
      for (let k = 0; k < g26.cells; k += 1) grid[k] = counts[k] === 0 ? 1 : 0;
      // 거리 변환으로 후보만 빠르게
      const INF = 1e9; const dist = new Float32Array(g26.cells);
      for (let k = 0; k < g26.cells; k += 1) dist[k] = grid[k] ? INF : 0;
      for (let j = 0; j < n; j += 1) for (let i = 0; i < n; i += 1) {
        const k = j * n + i; if (!grid[k]) continue;
        let d = dist[k];
        if (i > 0) d = Math.min(d, dist[k - 1] + 1);
        if (j > 0) d = Math.min(d, dist[k - n] + 1);
        if (i > 0 && j > 0) d = Math.min(d, dist[k - n - 1] + Math.SQRT2);
        if (i < n - 1 && j > 0) d = Math.min(d, dist[k - n + 1] + Math.SQRT2);
        dist[k] = d;
      }
      for (let j = n - 1; j >= 0; j -= 1) for (let i = n - 1; i >= 0; i -= 1) {
        const k = j * n + i; if (!grid[k]) continue;
        let d = dist[k];
        if (i < n - 1) d = Math.min(d, dist[k + 1] + 1);
        if (j < n - 1) d = Math.min(d, dist[k + n] + 1);
        if (i < n - 1 && j < n - 1) d = Math.min(d, dist[k + n + 1] + Math.SQRT2);
        if (i > 0 && j < n - 1) d = Math.min(d, dist[k + n - 1] + Math.SQRT2);
        dist[k] = d;
      }
      let bestK = -1; let bestD = 0;
      for (let k = 0; k < g26.cells; k += 1) if (dist[k] > bestD && dist[k] < INF) { bestD = dist[k]; bestK = k; }
      if (bestK < 0) { minS = { width: 0, frame: t, x: 0, y: 0 }; break; }
      // 정밀화: 지속 셀의 clearance = min over 30f frameClearance
      const ci = bestK % n; const cj = Math.floor(bestK / n);
      let bx = g26.pos(ci); let by = g26.pos(cj);
      const sustClear = (x: number, y: number) => {
        let best = Infinity;
        for (let tt = t; tt <= Math.min(program.window - 1, t + horizon); tt += 1) best = Math.min(best, frameClearance(program as never, tt, x, y));
        return best;
      };
      let bc = sustClear(bx, by);
      for (const s of [g26.step / 2, 1, 0.5]) {
        let improved = true;
        while (improved) {
          improved = false;
          for (const [dx, dy] of [[s, 0], [-s, 0], [0, s], [0, -s], [s, s], [s, -s], [-s, s], [-s, -s]]) {
            const nx = Math.min(ARENA.w - PLAYER_CLAMP, Math.max(PLAYER_CLAMP, bx + dx));
            const ny = Math.min(ARENA.h - PLAYER_CLAMP, Math.max(PLAYER_CLAMP, by + dy));
            const nc = sustClear(nx, ny);
            if (nc > bc + 1e-9) { bx = nx; by = ny; bc = nc; improved = true; }
          }
        }
      }
      const width = bc > 0 ? bc * 2 : 0;
      if (width < minS.width) minS = { width, frame: t, x: bx, y: by };
    }
    sustained = minS;
  }

  // 40px 지속 통로 (2px 격자 · margin 20..) — harness corridorMargin과 동일 정의
  const g2 = makeGrid(2);
  const prep2 = prepGrid(program, g2);
  let corridor = { margin: 0, width: 0, passedStarts: 0, failedStarts: START_POINTS.map((s) => s.name) };
  for (const margin of [20, 15, 10, 5, 2]) {
    const frames: Uint8Array[] = [];
    for (let t = 0; t < program.window; t += 1) frames.push(freeFrame(program, prep2, t, margin));
    const surv = backwardDP(frames, g2, false);
    const passed: string[] = []; const failed: string[] = [];
    for (const s of START_POINTS) { if (surv[idxOf(g2, s.x, s.y)] === 1) passed.push(s.name); else failed.push(s.name); }
    if (failed.length === 0) { corridor = { margin, width: margin * 2, passedStarts: passed.length, failedStarts: failed }; break; }
    corridor = { margin, width: margin * 2, passedStarts: passed.length, failedStarts: failed };
  }

  const attacks = [...new Set(program.units.map((u) => u.id))].sort();
  return {
    key, kind, difficulty: program.difficulty, stage: program.stage, cycle: (program as { cycle?: number }).cycle, window: program.window, units: program.units.length, attacks,
    rules,
    concurrency: { maxCurrent, maxResidualC1, maxTotal, violations },
    v1SingleViolations,
    windowEnd: { activeActivations: activeEnd, warningsAlive: warnEnd, hitSamples: g26.cells, maxDamage },
    g1RenderMismatch: g1Mismatch,
    survival1f: {
      spawnSurvivable, startResults, startsPassed,
      fixedSafeCells: fixedSafe, fixedSafePct: +((fixedSafe / g26.cells) * 100).toFixed(2),
      minSafeCellsActive: minSafe === Infinity ? 0 : minSafe, minSafeCellsActivePct: minSafe === Infinity ? 0 : +((minSafe / g26.cells) * 100).toFixed(2), minSafeFrame,
      minInstantCorridor: { width: +minCorridor.width.toFixed(1), frame: minCorridor.frame, x: +minCorridor.x.toFixed(1), y: +minCorridor.y.toFixed(1) },
      minSustained30f: { width: +sustained.width.toFixed(1), frame: sustained.frame, x: +sustained.x.toFixed(1), y: +sustained.y.toFixed(1) },
      diagonalLenientSpawn: diagLenientSpawn, diagonalLenientStarts: diagStarts,
    },
    corridor40: corridor,
  };
}

function programsToRun(): Array<{ key: string; kind: string; program: ReturnType<typeof mirrorProgram> }> {
  const list: Array<{ key: string; kind: string; program: ReturnType<typeof mirrorProgram> }> = [];
  for (const plan of MIRROR_STAGE_PLANS) {
    list.push({ key: `${plan.difficulty}-${plan.stage}`, kind: 'regular', program: mirrorProgram(plan.difficulty, plan.stage, PLAYER, 1) });
  }
  list.push({ key: 'rampage', kind: 'rampage', program: mirrorRampageProgram(PLAYER) });
  for (const cycle of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 20]) {
    list.push({ key: `endless-${cycle}`, kind: 'endless', program: mirrorEndlessProgram(cycle, PLAYER) });
  }
  for (const pattern of MIRROR_ATTACK_IDS) {
    for (const tier of ['basic', 'enhanced'] as const) {
      list.push({ key: `practice-${pattern}-${tier}`, kind: 'practice', program: mirrorPracticeProgramFor({ pattern, tier }, PLAYER) });
    }
  }
  return list;
}

// ── 교차검증: 빠른 freeFrame vs 엔진 frameClearance ─────────────────────────
function crossValidate(program: ReturnType<typeof mirrorProgram>): { samples: number; mismatches: number } {
  const g = makeGrid(2.6);
  const p = prepGrid(program, g);
  let samples = 0; let mismatches = 0;
  for (const t of [0, 40, 120, 223, 300, program.window - 30, program.window - 1]) {
    if (t < 0 || t >= program.window) continue;
    const f = freeFrame(program, p, t, 0);
    for (let j = 0; j < g.n; j += 7) for (let i = 0; i < g.n; i += 7) {
      const x = g.pos(i); const y = g.pos(j);
      const fast = f[j * g.n + i] === 1;
      const exact = frameClearance(program, t, x, y) > 0;
      samples += 1; if (fast !== exact) mismatches += 1;
    }
  }
  return { samples, mismatches };
}

const only = process.env.GATE_ONLY ? process.env.GATE_ONLY.split(',') : null;
if (process.env.GATE_CROSS === '1') {
  mkdirSync(OUT, { recursive: true });
  const cvs: Record<string, unknown> = {};
  const allP = programsToRun();
  for (const key of ['impossible-1', 'hard-4', 'normal-4', 'rampage', 'practice-C1-basic', 'endless-3']) {
    const item = allP.find((x) => x.key === key)!;
    const t0 = Date.now();
    cvs[key] = { ...crossValidate(item.program), ms: Date.now() - t0 };
    console.log('cross', key, JSON.stringify(cvs[key]));
  }
  writeFileSync(join(OUT, 'cross-validation.json'), JSON.stringify(cvs, null, 1));
  process.exit(0);
}
mkdirSync(OUT, { recursive: true });
const all = programsToRun();
const selected = only ? all.filter((x) => only.some((o) => x.key === o || x.key.startsWith(`${o}-`))) : all;
const results: ProgramGateResult[] = [];
for (const item of selected) {
  const t0 = Date.now();
  const res = analyze(item.key, item.kind, item.program);
  results.push(res);
  console.log(`· ${item.key} [${Date.now() - t0}ms] rules=${res.rules.length} conc=${res.concurrency.maxCurrent}/${res.concurrency.maxResidualC1}/${res.concurrency.maxTotal} spawn=${res.survival1f.spawnSurvivable} starts=${res.survival1f.startsPassed}/5 fixed=${res.survival1f.fixedSafePct}% minCorr=${res.survival1f.minInstantCorridor.width} sust30=${res.survival1f.minSustained30f.width} corr40=${res.corridor40.width}(${res.corridor40.passedStarts}/5)`);
  writeFileSync(join(OUT, `${item.key}.json`), JSON.stringify(res, null, 1));
}

// cross validation on representative programs
if (!only) {
  const cvs: Record<string, unknown> = {};
  for (const key of ['impossible-1', 'hard-4', 'rampage']) {
    const item = all.find((x) => x.key === key)!;
    cvs[key] = crossValidate(item.program);
  }
  writeFileSync(join(OUT, 'cross-validation.json'), JSON.stringify(cvs, null, 1));
  console.log('cross-validation', JSON.stringify(cvs));
}

if (!only) writeFileSync(join(OUT, 'summary.json'), JSON.stringify({ generatedAt: new Date().toISOString(), base: 'tmp/beta-630-release-prep-cmd010', results }, null, 1));
