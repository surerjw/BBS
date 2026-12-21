/**
 * Glitch 1차 심화 QA — 엔진 계측 (CMD-20261221-003, 2026-12-21)
 *
 * 1) 카드-적용 시점/문구 일치: 16개 프로그램의 카드 표시·적용 창, 규칙별 실제 동작(왕복·늦은 생성·타일 폭발·예고 +15) 확인,
 *    카드에 없는 규칙 동작이 창에 있는지 감사, 반격 창(창 종료 뒤)에 판정·규칙이 남지 않는지 확인.
 * 2) 중첩/회피 경로: 동시 공격·예고 구간, 프레임별 가장 넓은 빈 원, 40px 지속 통로(여유 20px), 시작 위치 생존.
 * 3) 정지/이동/자동 회피 비교: 같은 프로그램에서 스폰 정지 · 좌우 왕복 이동 · DP 자동 회피의 피해 비교.
 *
 * 실제 판정 함수(glitchHitTest·glitchUnitDistance)만 사용한다. 출력: docs/data/glitch-deep-qa-20261221/engine.json
 * 실행: npm run report:glitch-deep-qa
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Difficulty } from '../src/game/types';
import {
  G1_WARN,
  G2_STOP,
  G2_WARN,
  G3_WARN,
  G5_WARN,
  GLITCH_CARD_SHOW,
  GLITCH_CARD_TEXT,
  GLITCH_COUNTER,
  GLITCH_INVULN_FRAMES,
  GLITCH_PLAYER_MAX_HP,
  GLITCH_PLAYER_RADIUS,
  GLITCH_RULE_TARGET,
  glitchConcurrentAttacks,
  glitchConcurrentWarnings,
  glitchHitTest,
  glitchProgram,
  glitchRewindPosition,
  glitchUnitDistance,
  type GlitchProgram,
  type GlitchUnit,
} from '../src/game/glitchBoss';

const CLAMP = 14;
const PR = GLITCH_PLAYER_RADIUS;
const ARENA = 480;
const DIFFICULTIES: Difficulty[] = ['easy', 'normal', 'hard', 'impossible'];
const STAGES: Array<1 | 2 | 3 | 4> = [1, 2, 3, 4];
const SPAWN = { x: 240, y: 396 };
const STARTS = [
  { name: 'spawn', x: 240, y: 396 },
  { name: 'bottom-left', x: 60, y: 420 },
  { name: 'bottom-right', x: 420, y: 420 },
  { name: 'top-center', x: 240, y: 60 },
  { name: 'center', x: 240, y: 240 },
];
// P1: 대표 5곳 외 실제 스폰·벽·코너·이전 단계 끝(좌우 왕복 종료 위치) 주변
const EXTRA_STARTS = [
  { name: 'spawn', x: 240, y: 396 },
  { name: 'corner-tl', x: 24, y: 24 },
  { name: 'corner-tr', x: 456, y: 24 },
  { name: 'corner-bl', x: 24, y: 456 },
  { name: 'corner-br', x: 456, y: 456 },
  { name: 'wall-left', x: 24, y: 240 },
  { name: 'wall-right', x: 456, y: 240 },
  { name: 'wall-top', x: 240, y: 24 },
  { name: 'wall-bottom', x: 240, y: 456 },
  { name: 'prev-end-left', x: 102, y: 396 },
  { name: 'prev-end-right', x: 378, y: 396 },
  { name: 'inner-corner-tl', x: 40, y: 40 },
  { name: 'inner-corner-tr', x: 440, y: 40 },
  { name: 'inner-corner-bl', x: 40, y: 440 },
  { name: 'inner-corner-br', x: 440, y: 440 },
  { name: 'inner-wall-left', x: 40, y: 240 },
  { name: 'inner-wall-right', x: 440, y: 240 },
  { name: 'inner-wall-top', x: 240, y: 40 },
  { name: 'inner-wall-bottom', x: 240, y: 440 },
];

function baseWarn(id: GlitchUnit['id']): number {
  return id === 'G1' ? G1_WARN : id === 'G2' ? G2_WARN : id === 'G3' ? G3_WARN : G5_WARN;
}

function clearance(program: GlitchProgram, t: number, x: number, y: number, ignoreWall = false): number {
  let c = ignoreWall ? Infinity : Math.min(x - CLAMP, y - CLAMP, ARENA - CLAMP - x, ARENA - CLAMP - y);
  for (const u of program.units) {
    const d = glitchUnitDistance(u, t, x, y, PR);
    if (d < c) c = d;
  }
  return c;
}

function activeAt(program: GlitchProgram, t: number): boolean {
  return program.units.some((u) => t >= u.resolveStart && t < u.resolveStart + u.resolveFrames);
}

// ── 1. 카드 감사 ─────────────────────────────────────────────────────────────

interface CardAudit {
  key: string;
  difficulty: Difficulty;
  stage: number;
  draft: boolean;
  card: string | null;
  cardText: string | null;
  showFrames: number | null;
  window: number;
  cardTimingOk: boolean;
  ruleWorked: boolean | null;
  ruleDetail: string | null;
  behaviorsInWindow: string[];
  unannouncedBehaviors: string[];
  specialToCardOk: boolean;
  counterWindowDamage: number;
  counterActiveUnits: number;
}

function auditCard(d: Difficulty, st: 1 | 2 | 3 | 4): CardAudit {
  const prog = glitchProgram(d, st, SPAWN);
  const card = prog.card;
  const has = (id: GlitchUnit['id']) => prog.units.some((u) => u.id === id);
  const behaviors: string[] = [];
  if (has('G2')) behaviors.push('R2');
  if (has('G5')) behaviors.push('R3');
  if (has('G3')) behaviors.push('R4');

  let ruleWorked: boolean | null = null;
  let ruleDetail: string | null = null;
  let cardTimingOk = true;
  if (card) {
    cardTimingOk = card.showFrames === GLITCH_CARD_SHOW[d] && card.showFrames < prog.window && card.text === GLITCH_CARD_TEXT[card.rule];
    if (card.rule === 'R2') {
      const g2 = prog.units.filter((u): u is Extract<GlitchUnit, { id: 'G2' }> => u.id === 'G2');
      ruleWorked = g2.length > 0 && g2.every((u) => {
        const { from, to, outFrames } = u.geom;
        if (u.resolveFrames !== outFrames * 2 + G2_STOP) return false;
        const atStart = glitchRewindPosition(u, u.resolveStart);
        const atTurn = glitchRewindPosition(u, u.resolveStart + outFrames + G2_STOP);
        const atEnd = glitchRewindPosition(u, u.resolveStart + u.resolveFrames - 1);
        return Boolean(atStart && atTurn && atEnd)
          && Math.hypot(atStart!.x - from.x, atStart!.y - from.y) < 0.01
          && Math.hypot(atTurn!.x - to.x, atTurn!.y - to.y) < 0.01
          && Math.hypot(atEnd!.x - from.x, atEnd!.y - from.y) < u.geom.speed + 0.01;
      });
      ruleDetail = `G2 ${g2.length}발 왕복 ${g2.every((u) => u.resolveFrames === u.geom.outFrames * 2 + G2_STOP)}`;
    } else if (card.rule === 'R3') {
      const g5 = prog.units.filter((u): u is Extract<GlitchUnit, { id: 'G5' }> => u.id === 'G5');
      ruleWorked = g5.length > 0 && g5.every((u) => {
        const one: GlitchProgram = { ...prog, units: [u] };
        const before = glitchHitTest(one, u.resolveStart - 1, u.geom.x, u.geom.y, PR).damage;
        const at = glitchHitTest(one, u.resolveStart, u.geom.x, u.geom.y, PR).damage;
        return before === 0 && at === 1 && u.warnFrames === (card.rule === 'R7' ? 45 : G5_WARN);
      });
      ruleDetail = `G5 ${g5.length}발 예고 원에서 ${g5[0]?.warnFrames}f 뒤 생성`;
    } else if (card.rule === 'R4') {
      const g3 = prog.units.filter((u): u is Extract<GlitchUnit, { id: 'G3' }> => u.id === 'G3');
      ruleWorked = g3.length > 0 && g3.every((u) => {
        const one: GlitchProgram = { ...prog, units: [u] };
        const before = glitchHitTest(one, u.resolveStart - 1, u.geom.cx, u.geom.cy, PR).damage;
        const at = glitchHitTest(one, u.resolveStart, u.geom.cx, u.geom.cy, PR).damage;
        const after = glitchHitTest(one, u.resolveStart + 1, u.geom.cx, u.geom.cy, PR).damage;
        return before === 0 && at === 2 && after === 0 && u.resolveFrames === 1;
      });
      ruleDetail = `G3 ${g3.length}칸 폭발 1f·피해 2`;
    } else if (card.rule === 'R7') {
      ruleWorked = prog.units.every((u) => u.warnFrames === baseWarn(u.id) + 15);
      ruleDetail = `전 유닛 예고 +15 (유닛 ${prog.units.length})`;
    }
  } else {
    cardTimingOk = behaviors.length === 0;
  }

  // 카드가 말하지 않은 규칙 동작이 같은 창에 있는지 (G2 왕복·G5 늦은 생성·G3 폭발)
  const unannounced = behaviors.filter((r) => !card || card.rule !== r);
  const needRule: Record<string, string> = { G2: 'R2', G3: 'R4', G5: 'R3' };
  const specialToCardOk = [...new Set(prog.units.filter((u) => u.id !== 'G1').map((u) => u.id))].every((id) => needRule[id] === (card?.rule ?? null));

  // 반격 창: 창 종료 뒤 판정·규칙이 남지 않는다.
  let counterDamage = 0;
  let counterActive = 0;
  for (let t = prog.window; t < prog.window + GLITCH_COUNTER[d]; t += 1) {
    counterDamage = Math.max(counterDamage, glitchHitTest(prog, t, SPAWN.x, SPAWN.y, PR).damage);
    const active = prog.units.some((u) => t >= u.resolveStart && t < u.resolveStart + u.resolveFrames);
    if (active) counterActive += 1;
  }

  return {
    key: `${d}-${st}`,
    difficulty: d,
    stage: st,
    draft: prog.draft,
    card: card?.rule ?? null,
    cardText: card?.text ?? null,
    showFrames: card?.showFrames ?? null,
    window: prog.window,
    cardTimingOk,
    ruleWorked,
    ruleDetail,
    behaviorsInWindow: behaviors,
    unannouncedBehaviors: unannounced,
    specialToCardOk,
    counterWindowDamage: counterDamage,
    counterActiveUnits: counterActive,
  };
}

// ── 2. 중첩·회피 경로 (2px 격자 DP) ─────────────────────────────────────────

const STEP = 2;
const W = ARENA / STEP + 1; // 241
const N = W * W;

function inPlayable(i: number, j: number): boolean {
  const x = i * STEP;
  const y = j * STEP;
  return x >= CLAMP && y >= CLAMP && x <= ARENA - CLAMP && y <= ARENA - CLAMP;
}

function staticWallGrid(margin: number): Uint8Array {
  const g = new Uint8Array(N);
  for (let j = 0; j < W; j += 1) {
    for (let i = 0; i < W; i += 1) {
      if (!inPlayable(i, j)) continue;
      const x = i * STEP;
      const y = j * STEP;
      const wall = Math.min(x - CLAMP, y - CLAMP, ARENA - CLAMP - x, ARENA - CLAMP - y);
      g[j * W + i] = wall >= margin ? 1 : 0;
    }
  }
  return g;
}

interface DpResult {
  startSurvivable: Record<string, boolean>;
  extraStarts: Record<string, boolean>;
  marginUsed: number;
  frames: Uint8Array[] | null;
}

function dpBackward(program: GlitchProgram, margin: number, keepFrames: boolean, ignoreWall = false): DpResult {
  const wall = ignoreWall ? (() => { const g = new Uint8Array(N); for (let j = 0; j < W; j += 1) for (let i = 0; i < W; i += 1) if (inPlayable(i, j)) g[j * W + i] = 1; return g; })() : staticWallGrid(margin);
  const allPlayable = staticWallGrid(0);
  let next = program.units.some((u) => activeAt(program, program.window)) ? allPlayable : wall;
  // 마지막 프레임(window)은 공격 없음 → wall 기준이지만, 다음 프레임이 없으므로 창 끝에서 벽 안쪽이면 생존.
  next = wall;
  const frames: Uint8Array[] | null = keepFrames ? new Array(program.window + 1) : null;
  if (frames) frames[program.window] = next;

  for (let t = program.window - 1; t >= 0; t -= 1) {
    const active = activeAt(program, t);
    const cur = new Uint8Array(N);
    if (!active) {
      for (let j = 0; j < W; j += 1) {
        for (let i = 0; i < W; i += 1) {
          const idx = j * W + i;
          if (!wall[idx]) continue;
          let ok = next[idx] === 1;
          if (!ok && i > 0) ok = next[idx - 1] === 1;
          if (!ok && i < W - 1) ok = next[idx + 1] === 1;
          if (!ok && j > 0) ok = next[idx - W] === 1;
          if (!ok && j < W - 1) ok = next[idx + W] === 1;
          cur[idx] = ok ? 1 : 0;
        }
      }
    } else {
      // 활성 프레임: 셀별 여유를 계산한다.
      const free = new Uint8Array(N);
      for (let j = 0; j < W; j += 1) {
        for (let i = 0; i < W; i += 1) {
          if (!wall[j * W + i]) continue;
          const x = i * STEP;
          const y = j * STEP;
          free[j * W + i] = clearance(program, t, x, y, ignoreWall) >= margin ? 1 : 0;
        }
      }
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
    }
    next = cur;
    if (frames) frames[t] = cur;
  }

  const startSurvivable: Record<string, boolean> = {};
  for (const s of STARTS) {
    const i = Math.round(s.x / STEP);
    const j = Math.round(s.y / STEP);
    startSurvivable[s.name] = next[j * W + i] === 1;
  }
  const extraStarts: Record<string, boolean> = {};
  for (const s of EXTRA_STARTS) {
    const i = Math.round(s.x / STEP);
    const j = Math.round(s.y / STEP);
    extraStarts[s.name] = next[j * W + i] === 1;
  }
  return { startSurvivable, extraStarts, marginUsed: margin, frames };
}

// 프레임별 가장 넓은 빈 원(8px 격자 + 국소 정밀화)
function corridorScan(program: GlitchProgram): { minWidth: number; frame: number; activeFrames: number } {
  let minWidth = Infinity;
  let minFrame = -1;
  let activeFrames = 0;
  const step = 8;
  const coarse: Array<{ x: number; y: number; c: number }> = [];
  for (let t = 0; t < program.window; t += 1) {
    if (!activeAt(program, t)) continue;
    activeFrames += 1;
    coarse.length = 0;
    for (let y = CLAMP; y <= ARENA - CLAMP; y += step) {
      for (let x = CLAMP; x <= ARENA - CLAMP; x += step) {
        coarse.push({ x, y, c: clearance(program, t, x, y) });
      }
    }
    coarse.sort((a, b) => b.c - a.c);
    let best = 0;
    for (const cand of coarse.slice(0, 4)) {
      if (cand.c <= best) break;
      let bx = cand.x;
      let by = cand.y;
      let bc = cand.c;
      for (const s of [4, 2, 1, 0.5]) {
        let improved = true;
        while (improved) {
          improved = false;
          for (const [dx, dy] of [[s, 0], [-s, 0], [0, s], [0, -s], [s, s], [s, -s], [-s, s], [-s, -s]]) {
            const nx = Math.min(ARENA - CLAMP, Math.max(CLAMP, bx + dx));
            const ny = Math.min(ARENA - CLAMP, Math.max(CLAMP, by + dy));
            const nc = clearance(program, t, nx, ny);
            if (nc > bc + 1e-9) { bx = nx; by = ny; bc = nc; improved = true; }
          }
        }
      }
      if (bc > best) best = bc;
    }
    const width = best * 2;
    if (width < minWidth) { minWidth = width; minFrame = t; }
  }
  return { minWidth: Number((minWidth === Infinity ? 0 : minWidth).toFixed(2)), frame: minFrame, activeFrames };
}

// ── 3. 정지 / 이동 / 자동 회피 시뮬레이션 ────────────────────────────────────

interface SimResult {
  hits: number;
  damageTaken: number;
  hpLeft: number;
  hitFrames: Array<{ frame: number; damage: number; hp: number }>;
}

function simulate(program: GlitchProgram, posAt: (t: number, prev: { x: number; y: number }) => { x: number; y: number }, speed = 2.6): SimResult {
  let hp = GLITCH_PLAYER_MAX_HP;
  let invuln = 0;
  let pos = { x: SPAWN.x, y: SPAWN.y };
  const hitFrames: SimResult['hitFrames'] = [];
  let damageTaken = 0;
  let hits = 0;
  void speed;
  for (let t = 0; t < program.window; t += 1) {
    pos = posAt(t, pos);
    pos.x = Math.min(ARENA - CLAMP, Math.max(CLAMP, pos.x));
    pos.y = Math.min(ARENA - CLAMP, Math.max(CLAMP, pos.y));
    if (invuln > 0) { invuln -= 1; continue; }
    const hit = glitchHitTest(program, t, pos.x, pos.y, PR);
    if (hit.damage > 0) {
      hp = Math.max(0, hp - hit.damage);
      damageTaken += hit.damage;
      hits += 1;
      hitFrames.push({ frame: t, damage: hit.damage, hp });
      invuln = GLITCH_INVULN_FRAMES;
      if (hp <= 0) break;
    }
  }
  return { hits, damageTaken, hpLeft: hp, hitFrames };
}

function autoDodgePath(program: GlitchProgram, frames: Uint8Array[]): { survived: boolean; path: Array<{ x: number; y: number }>; verifyDamage: number; end: { x: number; y: number } | null } {
  let i = Math.round(SPAWN.x / STEP);
  let j = Math.round(SPAWN.y / STEP);
  if (frames[0][j * W + i] !== 1) return { survived: false, path: [], verifyDamage: -1, end: null };
  const path: Array<{ x: number; y: number }> = [{ x: i * STEP, y: j * STEP }];
  for (let t = 0; t < program.window; t += 1) {
    const next = frames[t + 1];
    const options = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
    let chosen: [number, number] | null = null;
    let bestClear = -Infinity;
    for (const [di, dj] of options) {
      const ni = i + di;
      const nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= W || nj >= W) continue;
      if (next[nj * W + ni] !== 1) continue;
      const c = activeAt(program, t) ? clearance(program, t, ni * STEP, nj * STEP) : clearance(program, t, ni * STEP, nj * STEP);
      if (c > bestClear) { bestClear = c; chosen = [ni, nj]; }
    }
    if (!chosen) return { survived: false, path, verifyDamage: -1, end: null };
    i = chosen[0];
    j = chosen[1];
    path.push({ x: i * STEP, y: j * STEP });
  }
  let verifyDamage = 0;
  for (let t = 0; t < program.window; t += 1) {
    verifyDamage = Math.max(verifyDamage, glitchHitTest(program, t, path[t].x, path[t].y, PR).damage);
  }
  return { survived: true, path, verifyDamage, end: path[path.length - 1] };
}

// ── P1 보완 계측: 점유율·최장 무공격·고정 안전지대·카드 가림·2.6px/f 정밀 DP ──

function timelineStats(program: GlitchProgram): { activeFrames: number; longestNoAttack: number; maxActiveUnits: number; maxConcurrentBands: number; maxConcurrentTiles: number; maxConcurrentBullets: number } {
  let activeFrames = 0;
  let longestNoAttack = 0;
  let curGap = 0;
  let maxActiveUnits = 0;
  let maxConcurrentBands = 0;
  let maxConcurrentTiles = 0;
  let maxConcurrentBullets = 0;
  for (let t = 0; t < program.window; t += 1) {
    const active = program.units.filter((u) => t >= u.resolveStart && t < u.resolveStart + u.resolveFrames);
    if (active.length > 0) {
      activeFrames += 1;
      curGap = 0;
    } else {
      curGap += 1;
      longestNoAttack = Math.max(longestNoAttack, curGap);
    }
    maxActiveUnits = Math.max(maxActiveUnits, active.length);
    maxConcurrentBands = Math.max(maxConcurrentBands, active.filter((u) => u.id === 'G1').length);
    maxConcurrentTiles = Math.max(maxConcurrentTiles, active.filter((u) => u.id === 'G3').length);
    maxConcurrentBullets = Math.max(maxConcurrentBullets, active.filter((u) => u.id === 'G2' || u.id === 'G5').length);
  }
  return { activeFrames, longestNoAttack, maxActiveUnits, maxConcurrentBands, maxConcurrentTiles, maxConcurrentBullets };
}

function fixedSafeZone(program: GlitchProgram): { fraction: number; spawnSafe: boolean; cells: number } {
  const step = 8;
  let total = 0;
  let safe = 0;
  let spawnSafe = true;
  for (let t = 0; t < program.window; t += 1) if (activeAt(program, t) && clearance(program, t, SPAWN.x, SPAWN.y) <= 0) spawnSafe = false;
  for (let y = CLAMP + 2; y <= ARENA - CLAMP - 2; y += step) {
    for (let x = CLAMP + 2; x <= ARENA - CLAMP - 2; x += step) {
      total += 1;
      let ok = true;
      for (let t = 0; t < program.window; t += 1) {
        if (!activeAt(program, t)) continue;
        if (clearance(program, t, x, y) <= 0) { ok = false; break; }
      }
      if (ok) safe += 1;
    }
  }
  return { fraction: Number((safe / total).toFixed(3)), spawnSafe, cells: safe };
}

function distToSeg(x: number, y: number, a: { x: number; y: number }, b: { x: number; y: number }): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l2));
  return Math.hypot(x - (a.x + dx * t), y - (a.y + dy * t));
}

/** 카드 사각형(240×40, x 120..360·y 8..48)이 첫 예고 도형과 겹치는 면적 비율. */
function cardCoverage(program: GlitchProgram): { maxFraction: number; frame: number } {
  if (!program.card) return { maxFraction: 0, frame: -1 };
  let max = 0;
  let maxFrame = -1;
  for (let t = 0; t < program.card.showFrames; t += 1) {
    let covered = 0;
    let total = 0;
    for (let y = 10; y <= 46; y += 4) {
      for (let x = 122; x <= 358; x += 4) {
        total += 1;
        let hit = false;
        for (const u of program.units) {
          if (t < u.warnStart || t >= u.resolveStart) continue;
          if (u.kind === 'band') {
            if (Math.abs(x - u.geom.x) <= u.geom.half) hit = true;
          } else if (u.kind === 'tile') {
            if (Math.hypot(x - u.geom.cx, y - u.geom.cy) <= u.geom.radius) hit = true;
          } else if (u.kind === 'packet') {
            if (Math.hypot(x - u.geom.x, y - u.geom.y) <= 12) hit = true;
          } else {
            if (distToSeg(x, y, u.geom.from, u.geom.to) <= 2) hit = true;
          }
        }
        if (hit) covered += 1;
      }
    }
    const f = covered / total;
    if (f > max) { max = f; maxFrame = t; }
  }
  return { maxFraction: Number(max.toFixed(3)), frame: maxFrame };
}

/** 1px 격자·8방향·프레임당 이동거리 ≤2.6px(실제 보스턴 이동속도, 대각 정규화 반영) 40px 지속 통로 DP. */
function dpFine26(program: GlitchProgram, margin = 20): Record<string, boolean> {
  const Wp = ARENA + 1;
  const moves = [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1], [2, 1], [2, -1], [-2, 1], [-2, -1], [1, 2], [-1, 2], [1, -2], [-1, -2]].filter(([dx, dy]) => Math.hypot(dx, dy) <= 2.6 + 1e-9);
  const playable = new Uint8Array(Wp * Wp);
  for (let y = 0; y < Wp; y += 1) for (let x = 0; x < Wp; x += 1) if (x >= CLAMP && y >= CLAMP && x <= ARENA - CLAMP && y <= ARENA - CLAMP) playable[y * Wp + x] = 1;
  let next = playable;
  for (let t = program.window - 1; t >= 0; t -= 1) {
    const cur = new Uint8Array(Wp * Wp);
    const active = activeAt(program, t);
    const free = new Uint8Array(Wp * Wp);
    if (active) {
      for (let y = CLAMP; y <= ARENA - CLAMP; y += 1) {
        for (let x = CLAMP; x <= ARENA - CLAMP; x += 1) {
          if (clearance(program, t, x, y) >= margin) free[y * Wp + x] = 1;
        }
      }
    } else {
      free.set(playable);
    }
    for (let y = CLAMP; y <= ARENA - CLAMP; y += 1) {
      for (let x = CLAMP; x <= ARENA - CLAMP; x += 1) {
        const idx = y * Wp + x;
        if (!free[idx]) continue;
        let ok = false;
        for (const [dx, dy] of moves) {
          if (next[(y + dy) * Wp + (x + dx)] === 1) { ok = true; break; }
        }
        cur[idx] = ok ? 1 : 0;
      }
    }
    next = cur;
  }
  const res: Record<string, boolean> = {};
  for (const s of [...STARTS, ...EXTRA_STARTS]) res[s.name] = next[s.y * Wp + s.x] === 1;
  return res;
}

function verifyPathAtSpeed(program: GlitchProgram, path: Array<{ x: number; y: number }>, speed: number): { hits: number } {
  let p = { x: path[0].x, y: path[0].y };
  let hits = 0;
  for (let t = 0; t < program.window; t += 1) {
    const target = path[Math.min(path.length - 1, t + 1)];
    const dx = target.x - p.x;
    const dy = target.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d > 0) {
      const step = Math.min(speed, d);
      p = { x: p.x + (dx / d) * step, y: p.y + (dy / d) * step };
    }
    if (glitchHitTest(program, t, p.x, p.y, PR).damage > 0) hits += 1;
  }
  return { hits };
}

// ── 실행 ────────────────────────────────────────────────────────────────────

const out: {
  generatedAt: string;
  cardAudit: CardAudit[];
  programs: Array<Record<string, unknown>>;
  fine26: Record<string, Record<string, boolean>>;
  summary: Record<string, unknown>;
} = { generatedAt: new Date().toISOString(), cardAudit: [], programs: [], fine26: {}, summary: {} };

for (const d of DIFFICULTIES) for (const st of STAGES) out.cardAudit.push(auditCard(d, st));

for (const d of DIFFICULTIES) {
  for (const st of STAGES) {
    const key = `${d}-${st}`;
    const prog = glitchProgram(d, st, SPAWN);
    const scan = corridorScan(prog);
    const dp = dpBackward(prog, 20, false);
    const dpStrict = dpBackward(prog, 1, false);
    const dpAttackOnly = dpBackward(prog, 20, false, true); // 벽 여유 제외, 공격 판정 여유만 20px
    let maxAtk = 0;
    let maxWarn = 0;
    const overlapIntervals: Array<{ from: number; to: number }> = [];
    let overlapStart = -1;
    for (let t = 0; t < prog.window; t += 1) {
      const a = glitchConcurrentAttacks(prog, t);
      const w = glitchConcurrentWarnings(prog, t);
      if (a > maxAtk) maxAtk = a;
      if (w > maxWarn) maxWarn = w;
      if (a >= 2 && overlapStart < 0) overlapStart = t;
      if (a < 2 && overlapStart >= 0) { overlapIntervals.push({ from: overlapStart, to: t - 1 }); overlapStart = -1; }
    }
    if (overlapStart >= 0) overlapIntervals.push({ from: overlapStart, to: prog.window - 1 });

    const timeline = timelineStats(prog);
    const safeZone = fixedSafeZone(prog);
    const coverage = cardCoverage(prog);
    const stationary = simulate(prog, (_t, p) => p);
    // 좌우 왕복(단순 이동 정책) — y=396 고정, x 100..380, 2.6px/f
    let dir = -1;
    const patrol = simulate(prog, (_t, p) => {
      const nx = p.x + dir * 2.6;
      if (nx < 100) { dir = 1; return { x: 102.6, y: p.y }; }
      if (nx > 380) { dir = -1; return { x: 377.4, y: p.y }; }
      return { x: nx, y: p.y };
    });
    // 자동 회피(안전 여유 1px, 2px/프레임)
    const adFrames = dpBackward(prog, 1, true);
    const auto = autoDodgePath(prog, adFrames.frames!);

    const row = {
      key,
      difficulty: d,
      stage: st,
      draft: prog.draft,
      window: prog.window,
      card: prog.card?.rule ?? null,
      units: prog.units.length,
      maxConcurrentAttacks: maxAtk,
      maxConcurrentWarnings: maxWarn,
      overlapAttackIntervals: overlapIntervals,
      overlapAttackFrames: overlapIntervals.reduce((sum, o) => sum + (o.to - o.from + 1), 0),
      activeFrames: scan.activeFrames,
      minCorridorPx: scan.minWidth,
      minCorridorFrame: scan.frame,
      sustained40Margin: dp.marginUsed,
      sustained40Starts: dp.startSurvivable,
      sustained1Starts: dpStrict.startSurvivable,
      stationary: { hits: stationary.hits, damageTaken: stationary.damageTaken, hpLeft: stationary.hpLeft, hitFrames: stationary.hitFrames.map((h) => h.frame) },
      patrol: { hits: patrol.hits, damageTaken: patrol.damageTaken, hpLeft: patrol.hpLeft, hitFrames: patrol.hitFrames.map((h) => h.frame) },
      autoDodge: {
        survived: auto.survived,
        verifyDamage: auto.verifyDamage,
        followAt26: auto.survived ? verifyPathAtSpeed(prog, auto.path, 2.6).hits : -1,
        steps: auto.path.length,
        end: auto.end,
        pathSample: auto.path.filter((_p, i) => i % 30 === 0).map((p) => ({ t: auto.path.indexOf(p), x: p.x, y: p.y })),
      },
      timeline: { ...timeline, occupancy: Number((timeline.activeFrames / prog.window).toFixed(3)) },
      fixedSafeZone: safeZone,
      extraStarts40: dp.extraStarts,
      extraStarts40AttackOnly: dpAttackOnly.extraStarts,
      cardCoverage: coverage,
    };
    out.programs.push(row);
    console.log(
      `${key}: card ${row.card ?? '-'} | maxAtk ${maxAtk} overlap ${row.overlapAttackFrames}f | occupancy ${(timeline.activeFrames / prog.window * 100).toFixed(1)}% gap ${timeline.longestNoAttack}f | minCorridor ${scan.minWidth}px@${scan.frame} | 40px starts ${Object.values(dp.startSurvivable).filter(Boolean).length}/5 extra ${Object.values(dp.extraStarts).filter(Boolean).length}/${EXTRA_STARTS.length} | safeZone ${(safeZone.fraction * 100).toFixed(0)}% | stationary ${stationary.damageTaken} patrol ${patrol.damageTaken} autododge ${auto.survived} follow26 ${auto.survived ? verifyPathAtSpeed(prog, auto.path, 2.6).hits : -1} | cardCover ${(coverage.maxFraction * 100).toFixed(1)}%@${coverage.frame}f`,
    );
  }
}

// P1 — 실제 이동속도 2.6px/f(1px 격자·8방향·대각 정규화) 정밀 40px 통로 비교(대표 5표)
{
  const targets: Array<[Difficulty, 1 | 2 | 3 | 4]> = [['normal', 3], ['normal', 4], ['hard', 1], ['hard', 2], ['hard', 4]];
  for (const [d, st] of targets) {
    const key = `${d}-${st}`;
    const t0 = Date.now();
    const prog = glitchProgram(d, st, SPAWN);
    out.fine26[key] = dpFine26(prog, 20);
    console.log(`fine26 ${key}: starts ${Object.values(out.fine26[key]).filter(Boolean).length}/${Object.keys(out.fine26[key]).length} (${Date.now() - t0}ms)`);
  }
}

// 요약
{
  const rows = out.programs as Array<Record<string, any>>;
  const live = rows.filter((r) => !r.draft);
  const sum = (arr: Array<Record<string, any>>, pick: (r: Record<string, any>) => number) => arr.reduce((s, r) => s + pick(r), 0);
  out.summary = {
    programs: rows.length,
    nonDraftPrograms: live.length,
    cardTimingOk: out.cardAudit.every((a) => a.cardTimingOk),
    ruleWorkedAll: out.cardAudit.filter((a) => a.card).every((a) => a.ruleWorked === true),
    unannouncedWindows: out.cardAudit.filter((a) => a.unannouncedBehaviors.length > 0).map((a) => ({ key: a.key, card: a.card, unannounced: a.unannouncedBehaviors })),
    counterWindowLeak: out.cardAudit.filter((a) => a.counterWindowDamage > 0 || a.counterActiveUnits > 0).map((a) => a.key),
    minCorridorPx: Math.min(...rows.map((r) => r.minCorridorPx)),
    sustained40AllStartsAllPrograms: rows.every((r) => Object.values(r.sustained40Starts).every(Boolean)),
    sustained40StartsFailed: rows.flatMap((r) => Object.entries(r.sustained40Starts).filter(([, v]) => !v).map(([k]) => `${r.key}:${k}`)),
    maxConcurrentAttacks: Math.max(...rows.map((r) => r.maxConcurrentAttacks)),
    stationaryTotalDamageLive: sum(live, (r) => r.stationary.damageTaken),
    patrolTotalDamageLive: sum(live, (r) => r.patrol.damageTaken),
    autoDodgeSurvivedAll: rows.every((r) => r.autoDodge.survived && r.autoDodge.verifyDamage === 0),
    autoDodgeFailed: rows.filter((r) => !r.autoDodge.survived || r.autoDodge.verifyDamage !== 0).map((r) => r.key),
    specialToCardOkAll: out.cardAudit.every((a) => a.specialToCardOk),
    extraStarts40FailedWallAndAttack: rows.flatMap((r) => Object.entries(r.extraStarts40).filter(([, v]) => !v).map(([k]) => `${r.key}:${k}`)),
    extraStarts40AttackOnlyFailed: rows.flatMap((r) => Object.entries(r.extraStarts40AttackOnly).filter(([, v]) => !v).map(([k]) => `${r.key}:${k}`)),
    extraStarts40AttackOnlyPassedCounts: Object.fromEntries(rows.map((r) => [r.key, Object.values(r.extraStarts40AttackOnly).filter(Boolean).length])),
    occupancyLive: Object.fromEntries(live.map((r) => [r.key, r.timeline.occupancy])),
    longestNoAttackLive: Object.fromEntries(live.map((r) => [r.key, r.timeline.longestNoAttack])),
    maxActiveUnits: Math.max(...rows.map((r) => r.timeline.maxActiveUnits)),
    fixedSafeZoneSpawnSafeAll: rows.every((r) => r.fixedSafeZone.spawnSafe),
    fixedSafeZoneMinFraction: Math.min(...rows.map((r) => r.fixedSafeZone.fraction)),
    cardCoverageMax: Object.fromEntries(rows.filter((r) => r.cardCoverage.maxFraction > 0).map((r) => [r.key, r.cardCoverage])),
    fine26Failed: Object.entries(out.fine26).flatMap(([k, v]) => Object.entries(v).filter(([, ok]) => !ok).map(([s]) => `${k}:${s}`)),
  };
}

const outPath = 'docs/data/glitch-deep-qa-20261221/engine.json';
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(out, null, 2));
console.log('SUMMARY', JSON.stringify(out.summary, null, 2));
console.log(`saved ${outPath}`);
