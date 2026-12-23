import { ARENA, type Difficulty } from './types';

/**
 * Glitch(글리치) — 「깨진 신호의 수호자」 1차 엔진 (2026-12-21, Beta 7.0.0 후보 · 로컬 glitch-v1).
 *
 * 정체성: 공격을 복제하는(Mirror) 것이 아니라 **전투의 규칙을 잠깐 바꾸는** 보스.
 * - 창이 시작될 때 규칙 카드 1장이 45f(쉬움 60f) 뜨고, 그 창 동안만 규칙이 적용된다.
 * - 규칙 카드는 판정 기하·피해·무적을 바꾸지 않는다(카드=문구=동작 1:1).
 * - 화면 왜곡은 배경·보스 실루엣·HUD 테두리에만(렌더 전용). 탄환·플레이어·예고는 왜곡 금지.
 * - 순수·결정론(`Math.random` 0) · 프레임 기준.
 *
 * 1차 구현 범위(GPT 검수 2026-12-21): 쉬움·보통·어려움 + 패턴 G1·G2·G3·G5 + 카드 R2·R3·R4·R7.
 * 불가능 시간표는 **초안(DRAFT)** 만 두고 UI·수치 확정은 보류. 무한·폭주·G4·G6·연습은 후속.
 */

export const GLITCH_ARENA = { w: ARENA.w, h: ARENA.h };
export const GLITCH_BOSS = { x: 240, y: 120 };
export const GLITCH_PLAYER_SPAWN = { x: 240, y: 396 };
export const GLITCH_PLAYER_RADIUS = 7;
export const GLITCH_PLAYER_MAX_HP = 5;
export const GLITCH_BOSS_HP = 16;
export const GLITCH_HITS_TO_WIN = 4;
export const GLITCH_INVULN_FRAMES = 90;
export const GLITCH_OFFSCREEN_MARGIN = 60;

export const GLITCH_WINDOW: Record<Difficulty, number> = { easy: 450, normal: 450, hard: 480, impossible: 540 };
export const GLITCH_COUNTER: Record<Difficulty, number> = { easy: 300, normal: 270, hard: 270, impossible: 270 };
export const GLITCH_WARN_MIN = 30;
export const GLITCH_NEW_WARNING_MIN = 24;
export const GLITCH_MAX_CONCURRENT_ATTACKS = 2;
export const GLITCH_MAX_CONCURRENT_WARNINGS = 4;
export const GLITCH_CARD_SHOW: Record<Difficulty, number> = { easy: 60, normal: 45, hard: 45, impossible: 45 };
export const GLITCH_R7_WARN_BONUS = 15;
export const GLITCH_TRANSITION_FRAMES = 54;

export type GlitchAttackId = 'G1' | 'G2' | 'G3' | 'G5';
export type GlitchRule = 'R2' | 'R3' | 'R4' | 'R7';

/** 카드 문구 ≤12자 — 이 표 하나가 문구의 단일 출처(다른 곳에서 문구를 만들지 않는다). */
export const GLITCH_CARD_TEXT: Record<GlitchRule, string> = {
  R2: '탄이 돌아온다',
  R3: '탄이 늦게 생긴다',
  R4: '바닥이 터진다',
  R7: '예고가 길어진다',
};

/** 카드가 가리키는 대상 패턴(1:1). R7은 창 전체의 예고 +15f 환경 카드. */
export const GLITCH_RULE_TARGET: Record<GlitchRule, GlitchAttackId | 'ALL'> = {
  R2: 'G2',
  R3: 'G5',
  R4: 'G3',
  R7: 'ALL',
};

export const GLITCH_PATTERN_NAME: Record<GlitchAttackId, string> = {
  G1: '깨진 신호',
  G2: '되감기 탄',
  G3: '글리치 타일',
  G5: '패킷 손실',
};

export const GLITCH_PATTERN_DESC: Record<GlitchAttackId, string> = {
  G1: '끊겨 그려지는 세로 띠 — 위치는 고정',
  G2: '갔다가 12f 멈춘 뒤 같은 길로 돌아오는 탄',
  G3: '3×3 타일 중 위험 칸이 예고 후 폭발',
  G5: '보스가 아니라 예고 원 자리에서 늦게 생기는 탄',
};

// ── 기하 ─────────────────────────────────────────────────────────────────────

export interface GlitchBandGeom { x: number; half: number }
export interface GlitchRewindGeom {
  from: { x: number; y: number };
  to: { x: number; y: number };
  speed: number;
  outFrames: number;
  stopFrames: number;
  radius: number;
}
export interface GlitchTileGeom { cx: number; cy: number; radius: number }
export interface GlitchPacketGeom { x: number; y: number; angle: number; speed: number; radius: number }

interface UnitBase {
  uid: number;
  /** 같은 블록(패턴 1회) 단위 — 동시 공격 수는 개별 탄이 아니라 이 그룹으로 센다. */
  group: number;
  warnStart: number;
  warnFrames: number;
  resolveStart: number;
  resolveFrames: number;
  damage: number;
}
export type GlitchUnit =
  | (UnitBase & { id: 'G1'; kind: 'band'; geom: GlitchBandGeom })
  | (UnitBase & { id: 'G2'; kind: 'rewind'; geom: GlitchRewindGeom })
  | (UnitBase & { id: 'G3'; kind: 'tile'; geom: GlitchTileGeom })
  | (UnitBase & { id: 'G5'; kind: 'packet'; geom: GlitchPacketGeom });

export interface GlitchCardState {
  rule: GlitchRule;
  text: string;
  showFrames: number;
}

export interface GlitchProgram {
  difficulty: Difficulty;
  stage: 1 | 2 | 3 | 4;
  window: number;
  warnDeadline: number;
  counter: number;
  card: GlitchCardState | null;
  units: GlitchUnit[];
  draft: boolean;
}

// ── 상수(패턴) ───────────────────────────────────────────────────────────────

export const G1_BAND_HALF = 15; // 폭 30
export const G1_ACTIVE_FRAMES = 10;
export const G1_STAGGER = 8; // 3띠 시차 판정 → 동시 판정 최대 2
export const G1_WARN = 30;

export const G2_WARN = 40;
export const G2_SPEED = 4.2;
export const G2_RADIUS = 6;
export const G2_STOP = 12;
export const G2_FRACTION = 0.6;

export const G3_CELL = 160;
export const G3_BLAST_RADIUS = 60;
export const G3_WARN = 90; // 30f 점멸 + 60f 폭발 대기
export const G3_PULSE_FRAMES = 30;

export const G5_WARN = 30;
export const G5_RADIUS = 12;
export const G5_BULLET_RADIUS = 5;
export const G5_SPAWN_DIST = 90;
export const G5_SPEED = 2.2;
export const G5_PLAYER_MIN_DIST = 55;

export function glitchOffscreen(x: number, y: number): boolean {
  const m = GLITCH_OFFSCREEN_MARGIN;
  return x < -m || x > ARENA.w + m || y < -m || y > ARENA.h + m;
}

// ── 계획(단계별) ─────────────────────────────────────────────────────────────

export interface GlitchBlock {
  id: GlitchAttackId;
  /** 직전 블록 마지막 판정 종료 뒤 쉬는 프레임. */
  rest: number;
}
export interface GlitchStagePlan {
  key: string;
  difficulty: Difficulty;
  stage: 1 | 2 | 3 | 4;
  window: number;
  card: GlitchRule | null;
  blocks: GlitchBlock[];
  draft?: boolean;
}

const b = (id: GlitchAttackId, rest: number): GlitchBlock => ({ id, rest });

/**
 * 1차 구현 시간표 — 쉬움·보통·어려움. (GPT 지시: 1차에서는 여기까지 완성)
 * 불가능은 초안만 두고 수치를 확정하지 않는다(`draft: true`).
 */
export const GLITCH_STAGE_PLANS: GlitchStagePlan[] = [
  // ── 쉬움: G1·G3만 — 가장 단순한 규칙부터 ──────────────────────────────
  { key: 'easy-1', difficulty: 'easy', stage: 1, window: 450, card: null, blocks: [b('G1', 0), b('G1', 40)] },
  { key: 'easy-2', difficulty: 'easy', stage: 2, window: 450, card: 'R4', blocks: [b('G3', 0), b('G3', 40)] },
  { key: 'easy-3', difficulty: 'easy', stage: 3, window: 450, card: 'R4', blocks: [b('G1', 0), b('G3', 30), b('G1', 30)] },
  { key: 'easy-4', difficulty: 'easy', stage: 4, window: 450, card: 'R4', blocks: [b('G3', 0), b('G1', 30), b('G3', 30)] },
  // ── 보통: G1 → G2(R2) → G3(R4) → G5(R3) 소개 뒤 혼합 ─────────────────
  { key: 'normal-1', difficulty: 'normal', stage: 1, window: 450, card: null, blocks: [b('G1', 0), b('G1', 40)] },
  { key: 'normal-2', difficulty: 'normal', stage: 2, window: 450, card: 'R2', blocks: [b('G2', 0), b('G2', 30)] },
  { key: 'normal-3', difficulty: 'normal', stage: 3, window: 450, card: 'R4', blocks: [b('G3', 0), b('G3', 30)] },
  { key: 'normal-4', difficulty: 'normal', stage: 4, window: 450, card: 'R3', blocks: [b('G1', 0), b('G5', 30)] },
  // ── 어려움: 카드-특수 동작 1:1(CMD-20261221-005) — 카드 4종을 한 번씩 ──
  // hard-1 R2: G2 2발 왕복 + G1 3띠 / hard-2 R3: G5 3발 + G1 ×2 /
  // hard-3 R4: G3 3칸 + G1 ×2 / hard-4 R7(환경): G1 3띠 ×3 (특수 동작 없음)
  { key: 'hard-1', difficulty: 'hard', stage: 1, window: 480, card: 'R2', blocks: [b('G2', 0), b('G1', 30)] },
  { key: 'hard-2', difficulty: 'hard', stage: 2, window: 480, card: 'R3', blocks: [b('G5', 0), b('G1', 40), b('G1', 30)] },
  { key: 'hard-3', difficulty: 'hard', stage: 3, window: 480, card: 'R4', blocks: [b('G3', 0), b('G1', 30), b('G1', 30)] },
  {
    key: 'hard-4', difficulty: 'hard', stage: 4, window: 480, card: 'R7',
    blocks: [b('G1', 0), b('G1', 30), b('G1', 30)],
  },
  // ── 불가능(초안 — 수치 미확정, UI 미노출 · 카드-특수 1:1만 맞춰 초안 유지) ──
  { key: 'impossible-1', difficulty: 'impossible', stage: 1, window: 540, card: 'R2', blocks: [b('G2', 0), b('G1', 30), b('G1', 20)], draft: true },
  { key: 'impossible-2', difficulty: 'impossible', stage: 2, window: 540, card: 'R3', blocks: [b('G5', 0), b('G1', 30), b('G1', 30)], draft: true },
  { key: 'impossible-3', difficulty: 'impossible', stage: 3, window: 540, card: 'R4', blocks: [b('G3', 0), b('G1', 30), b('G1', 30)], draft: true },
  { key: 'impossible-4', difficulty: 'impossible', stage: 4, window: 540, card: 'R7', blocks: [b('G1', 0), b('G1', 20), b('G1', 20)], draft: true },
];

// ── 단위 생성 ────────────────────────────────────────────────────────────────

function bandsForDifficulty(d: Difficulty): number {
  return d === 'easy' || d === 'normal' ? 2 : 3;
}
function tilesForDifficulty(d: Difficulty): number {
  return d === 'easy' || d === 'normal' ? 2 : 3;
}
function rewindsForDifficulty(d: Difficulty): number {
  return d === 'hard' || d === 'impossible' ? 2 : 1;
}
function packetsForDifficulty(d: Difficulty): number {
  return d === 'impossible' ? 4 : 3;
}

function warnFor(base: number, card: GlitchRule | null): number {
  return base + (card === 'R7' ? GLITCH_R7_WARN_BONUS : 0);
}

/** 타일 3×3 — 체커보드 한 색(같은 색끼리는 상하좌우 인접이 없다). */
export function glitchTileCenters(): { cx: number; cy: number; parity: number }[] {
  const out: { cx: number; cy: number; parity: number }[] = [];
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 3; c += 1) {
      out.push({ cx: G3_CELL * c + G3_CELL / 2, cy: G3_CELL * r + G3_CELL / 2, parity: (r + c) % 2 });
    }
  }
  return out;
}

const rewindPerp = (ux: number, uy: number, offset: number) => ({
  x: -uy * offset,
  y: ux * offset,
});

export function scheduleGlitchPlan(plan: GlitchStagePlan, player: { x: number; y: number } = GLITCH_PLAYER_SPAWN): GlitchProgram {
  let uid = 0;
  const nextUid = () => { uid += 1; return uid; };
  const cardRule = plan.card;
  const card: GlitchCardState | null = cardRule
    ? { rule: cardRule, text: GLITCH_CARD_TEXT[cardRule], showFrames: GLITCH_CARD_SHOW[plan.difficulty] }
    : null;
  // 카드 없는 특수 규칙 발동 금지(CMD-20261221-005) — R2=G2 왕복 / R3=G5 지연 / R4=G3 폭발.
  // G1은 기본 공격이라 어느 카드·카드 없는 창에서도 허용. R7은 환경 카드라 G1만 허용.
  const requiredCard: Partial<Record<GlitchAttackId, GlitchRule>> = { G2: 'R2', G3: 'R4', G5: 'R3' };
  for (const block of plan.blocks) {
    const need = requiredCard[block.id];
    if (need && cardRule !== need) {
      throw new Error(`카드-특수 위반: ${plan.key} ${block.id}는 ${need} 카드가 필요하지만 활성 카드는 ${cardRule ?? '없음'}`);
    }
  }
  const units: GlitchUnit[] = [];
  let prevEnd = 0;
  let lastWarn = Number.NEGATIVE_INFINITY;
  let blockIndex = 0;
  // 카드가 첫 공격 예고를 가리지 않도록(CMD-20261221-005 P1) 카드 표시가 끝난 뒤 첫 예고를 시작한다.
  // 카드 없는 창은 0f. 창 길이·블록 수·수치·창 종료 뒤 정리는 그대로다.
  const firstWarnStart = cardRule ? GLITCH_CARD_SHOW[plan.difficulty] : 0;

  for (const block of plan.blocks) {
    const start = Math.max(prevEnd + block.rest, lastWarn + GLITCH_NEW_WARNING_MIN, blockIndex === 0 ? firstWarnStart : 0);
    const blockUnits: GlitchUnit[] = [];

    if (block.id === 'G1') {
      const count = bandsForDifficulty(plan.difficulty);
      const spacing = count === 3 ? 130 : 160;
      const wf = warnFor(G1_WARN, cardRule);
      for (let i = 0; i < count; i += 1) {
        const x = 240 + (i - (count - 1) / 2) * spacing;
        const resolveStart = start + wf + i * G1_STAGGER;
        blockUnits.push({
          uid: nextUid(), group: blockIndex + 1, id: 'G1', kind: 'band',
          warnStart: start, warnFrames: wf,
          resolveStart, resolveFrames: G1_ACTIVE_FRAMES, damage: 2,
          geom: { x, half: G1_BAND_HALF },
        });
      }
    } else if (block.id === 'G2') {
      const count = rewindsForDifficulty(plan.difficulty);
      const wf = warnFor(G2_WARN, cardRule);
      // 목표점 = 예고 시작 시점의 플레이어 위치를 아레나 안쪽 80px로 제한한 점.
      const tx = Math.min(ARENA.w - 80, Math.max(80, player.x));
      const ty = Math.min(ARENA.h - 80, Math.max(100, player.y));
      let dx = tx - GLITCH_BOSS.x;
      let dy = ty - GLITCH_BOSS.y;
      let full = Math.hypot(dx, dy);
      if (full < 120) { dx = 0; dy = 1; full = 120; }
      const ux = dx / full;
      const uy = dy / full;
      for (let i = 0; i < count; i += 1) {
        const off = count === 2 ? (i === 0 ? -35 : 35) : 0;
        const p = rewindPerp(ux, uy, off);
        const from = { x: GLITCH_BOSS.x + p.x, y: GLITCH_BOSS.y + p.y };
        const outLen = full * G2_FRACTION;
        const outFrames = Math.max(1, Math.round(outLen / G2_SPEED));
        // 예고 도형과 판정이 정확히 같은 거리(speed × outFrames)를 쓴다.
        const exact = G2_SPEED * outFrames;
        const to = { x: from.x + ux * exact, y: from.y + uy * exact };
        blockUnits.push({
          uid: nextUid(), group: blockIndex + 1, id: 'G2', kind: 'rewind',
          warnStart: start, warnFrames: wf,
          resolveStart: start + wf, resolveFrames: outFrames * 2 + G2_STOP, damage: 1,
          geom: { from, to, speed: G2_SPEED, outFrames, stopFrames: G2_STOP, radius: G2_RADIUS },
        });
      }
    } else if (block.id === 'G3') {
      const count = tilesForDifficulty(plan.difficulty);
      const wf = warnFor(G3_WARN, cardRule);
      const parity = (blockIndex + plan.stage) % 2;
      const cells = glitchTileCenters().filter((c) => c.parity === parity);
      const offset = (blockIndex * 2 + plan.stage) % cells.length;
      for (let i = 0; i < count; i += 1) {
        const c = cells[(offset + i) % cells.length];
        blockUnits.push({
          uid: nextUid(), group: blockIndex + 1, id: 'G3', kind: 'tile',
          warnStart: start, warnFrames: wf,
          resolveStart: start + wf, resolveFrames: 1, damage: 2,
          geom: { cx: c.cx, cy: c.cy, radius: G3_BLAST_RADIUS },
        });
      }
    } else {
      const count = packetsForDifficulty(plan.difficulty);
      const wf = warnFor(G5_WARN, cardRule);
      // 생성 지점이 플레이어에게서 55px 이상 떨어지도록 결정론적으로 회전한다.
      let base = (blockIndex * 0.7 + plan.stage * 0.35) % (Math.PI * 2);
      const pts = () => Array.from({ length: count }, (_, i) => {
        const a = base + (i / count) * Math.PI * 2;
        return { a, x: GLITCH_BOSS.x + Math.cos(a) * G5_SPAWN_DIST, y: GLITCH_BOSS.y + Math.sin(a) * G5_SPAWN_DIST };
      });
      for (let tries = 0; tries < 24; tries += 1) {
        const bad = pts().some((p) => Math.hypot(p.x - player.x, p.y - player.y) < G5_PLAYER_MIN_DIST);
        if (!bad) break;
        base += (Math.PI / 12);
      }
      for (const p of pts()) {
        // 화면 밖으로 나가기까지의 프레임(원본 offscreen ±60px와 같은 규칙).
        let x = p.x; let y = p.y; let steps = 0;
        const vx = Math.cos(p.a) * G5_SPEED; const vy = Math.sin(p.a) * G5_SPEED;
        while (!glitchOffscreen(x, y) && steps < 2000) { x += vx; y += vy; steps += 1; }
        blockUnits.push({
          uid: nextUid(), group: blockIndex + 1, id: 'G5', kind: 'packet',
          warnStart: start, warnFrames: wf,
          resolveStart: start + wf, resolveFrames: Math.max(1, steps), damage: 1,
          geom: { x: p.x, y: p.y, angle: p.a, speed: G5_SPEED, radius: G5_BULLET_RADIUS },
        });
      }
    }

    units.push(...blockUnits);
    let end = start;
    for (const u of blockUnits) end = Math.max(end, u.resolveStart + u.resolveFrames);
    prevEnd = Math.max(prevEnd, end);
    lastWarn = Math.max(lastWarn, ...blockUnits.map((u) => u.warnStart));
    blockIndex += 1;
  }

  units.sort((a, c) => a.warnStart - c.warnStart || a.uid - c.uid);
  return {
    difficulty: plan.difficulty,
    stage: plan.stage,
    window: plan.window,
    warnDeadline: plan.window - 60,
    counter: GLITCH_COUNTER[plan.difficulty],
    card,
    units,
    draft: Boolean(plan.draft),
  };
}

export function glitchProgram(
  difficulty: Difficulty,
  stage: 1 | 2 | 3 | 4,
  player: { x: number; y: number } = GLITCH_PLAYER_SPAWN,
): GlitchProgram {
  const plan = GLITCH_STAGE_PLANS.find((p) => p.difficulty === difficulty && p.stage === stage);
  if (!plan) throw new Error(`glitch plan 없음: ${difficulty}-${stage}`);
  return scheduleGlitchPlan(plan, player);
}

export function glitchWarningStarts(program: GlitchProgram): number[] {
  return [...new Set(program.units.map((u) => u.warnStart))].sort((a, c) => a - c);
}

// ── 탄환 위치 ────────────────────────────────────────────────────────────────

/** G2 되감기 탄의 현재 위치. 활성 구간 밖이면 null. */
export function glitchRewindPosition(u: Extract<GlitchUnit, { id: 'G2' }>, t: number): { x: number; y: number } | null {
  const age = t - u.resolveStart;
  if (age < 0 || age >= u.resolveFrames) return null;
  const { from, to, speed, outFrames, stopFrames } = u.geom;
  const ux = (to.x - from.x) / Math.hypot(to.x - from.x, to.y - from.y);
  const uy = (to.y - from.y) / Math.hypot(to.x - from.x, to.y - from.y);
  const outLen = speed * outFrames;
  let d: number;
  if (age <= outFrames) d = Math.min(outLen, speed * age);
  else if (age <= outFrames + stopFrames) d = outLen;
  else d = Math.max(0, outLen - speed * (age - outFrames - stopFrames));
  return { x: from.x + ux * d, y: from.y + uy * d };
}

export function glitchPacketPosition(u: Extract<GlitchUnit, { id: 'G5' }>, t: number): { x: number; y: number } | null {
  const age = t - u.resolveStart;
  if (age < 0 || age >= u.resolveFrames) return null;
  const x = u.geom.x + Math.cos(u.geom.angle) * u.geom.speed * age;
  const y = u.geom.y + Math.sin(u.geom.angle) * u.geom.speed * age;
  if (glitchOffscreen(x, y)) return null;
  return { x, y };
}

// ── 판정 ─────────────────────────────────────────────────────────────────────

export function glitchUnitDistance(u: GlitchUnit, t: number, px: number, py: number, pr = GLITCH_PLAYER_RADIUS): number {
  if (t < u.resolveStart || t >= u.resolveStart + u.resolveFrames) return Infinity;
  if (u.kind === 'band') return Math.abs(px - u.geom.x) - (u.geom.half + pr);
  if (u.kind === 'tile') return Math.hypot(px - u.geom.cx, py - u.geom.cy) - (u.geom.radius + pr);
  if (u.kind === 'rewind') {
    const pos = glitchRewindPosition(u, t);
    if (!pos) return Infinity;
    return Math.hypot(pos.x - px, pos.y - py) - (u.geom.radius + pr);
  }
  const pos = glitchPacketPosition(u, t);
  if (!pos) return Infinity;
  return Math.hypot(pos.x - px, pos.y - py) - (u.geom.radius + pr);
}

export interface GlitchHitResult { damage: number; uids: number[] }

/** 플레이어 중심·반지름에 대한 피해. 같은 프레임 여러 판정이 겹쳐도 최대 피해 1회. */
export function glitchHitTest(program: GlitchProgram, t: number, px: number, py: number, pr = GLITCH_PLAYER_RADIUS): GlitchHitResult {
  let damage = 0;
  const uids: number[] = [];
  for (const u of program.units) {
    if (glitchUnitDistance(u, t, px, py, pr) <= 0) {
      uids.push(u.uid);
      damage = Math.max(damage, u.damage);
    }
  }
  return { damage, uids };
}

// ── 공정성 검증 ──────────────────────────────────────────────────────────────

export interface GlitchViolation { rule: string; detail: string }

/** 동시 공격 수 — 한 패턴(블록)에서 나온 여러 탄/타일은 1개로 센다. */
export function glitchConcurrentAttacks(program: GlitchProgram, t: number): number {
  const g = new Set<number>();
  for (const u of program.units) if (t >= u.resolveStart && t < u.resolveStart + u.resolveFrames) g.add(u.group);
  return g.size;
}
export function glitchConcurrentWarnings(program: GlitchProgram, t: number): number {
  const g = new Set<number>();
  for (const u of program.units) if (t >= u.warnStart && t < u.resolveStart) g.add(u.group);
  return g.size;
}

export function validateGlitchProgram(program: GlitchProgram): GlitchViolation[] {
  const out: GlitchViolation[] = [];
  for (const u of program.units) {
    if (u.warnFrames < GLITCH_WARN_MIN) out.push({ rule: 'F-1', detail: `${u.id}#${u.uid} 예고 ${u.warnFrames}f < 30f` });
    if (u.resolveStart < u.warnStart + u.warnFrames) out.push({ rule: '예고-판정', detail: `${u.id}#${u.uid} 판정 ${u.resolveStart} < 예고 종료 ${u.warnStart + u.warnFrames}` });
    if (u.resolveStart > u.warnStart + u.warnFrames + 16) out.push({ rule: '예고-판정', detail: `${u.id}#${u.uid} 판정 지연 ${u.resolveStart - (u.warnStart + u.warnFrames)}f > 16f` });
    if (u.resolveStart + u.resolveFrames > program.window) out.push({ rule: '창 안 종료', detail: `${u.id}#${u.uid} 판정 종료 ${u.resolveStart + u.resolveFrames} > ${program.window}` });
  }
  // 새 예고 간격 ≥24f
  const starts = glitchWarningStarts(program);
  for (let i = 1; i < starts.length; i += 1) {
    if (starts[i] - starts[i - 1] < GLITCH_NEW_WARNING_MIN) out.push({ rule: 'P2', detail: `새 예고 간격 ${starts[i] - starts[i - 1]}f < 24f` });
  }
  let maxAtk = 0; let maxWarn = 0;
  for (let t = 0; t < program.window; t += 1) {
    maxAtk = Math.max(maxAtk, glitchConcurrentAttacks(program, t));
    maxWarn = Math.max(maxWarn, glitchConcurrentWarnings(program, t));
  }
  if (maxAtk > GLITCH_MAX_CONCURRENT_ATTACKS) out.push({ rule: '동시공격', detail: `동시 공격 ${maxAtk} > 2` });
  if (maxWarn > GLITCH_MAX_CONCURRENT_WARNINGS) out.push({ rule: '동시예고', detail: `동시 예고 ${maxWarn} > 4` });
  // 카드–패턴 1:1
  if (program.card) {
    const target = GLITCH_RULE_TARGET[program.card.rule];
    if (target !== 'ALL' && !program.units.some((u) => u.id === target)) {
      out.push({ rule: '카드-규칙', detail: `${program.card.rule} 카드인데 ${target} 패턴이 없다` });
    }
    if (program.card.text !== GLITCH_CARD_TEXT[program.card.rule]) out.push({ rule: '카드-문구', detail: '문구가 단일 출처와 다르다' });
    if (program.card.rule === 'R7') {
      for (const u of program.units) {
        const base = u.id === 'G1' ? G1_WARN : u.id === 'G2' ? G2_WARN : u.id === 'G3' ? G3_WARN : G5_WARN;
        if (u.warnFrames !== base + GLITCH_R7_WARN_BONUS) out.push({ rule: 'R7', detail: `${u.id}#${u.uid} 예고 ${u.warnFrames} ≠ ${base + 15}` });
      }
    }
  }
  // 특수 동작 → 활성 카드 (양방향, CMD-20261221-005): 카드에 없는 특수 규칙은 발동하지 않는다.
  const activeRule = program.card?.rule ?? null;
  const needCard: Partial<Record<GlitchAttackId, GlitchRule>> = { G2: 'R2', G3: 'R4', G5: 'R3' };
  for (const u of program.units) {
    const need = needCard[u.id];
    if (need && activeRule !== need) {
      out.push({ rule: '카드-특수', detail: `${u.id}#${u.uid} 특수 동작인데 활성 카드 ${activeRule ?? '없음'} (${need} 필요)` });
    }
  }
  // 카드 없는 창: 특수 동작 0(기본 G1만). 위 검사가 G2/G3/G5를 모두 잡는다.
  // G3 같은 시점 폭발 타일은 상하좌우 인접 금지
  const tiles = program.units.filter((u): u is Extract<GlitchUnit, { id: 'G3' }> => u.id === 'G3');
  for (let i = 0; i < tiles.length; i += 1) {
    for (let j = i + 1; j < tiles.length; j += 1) {
      if (tiles[i].resolveStart !== tiles[j].resolveStart) continue;
      const manhattan = Math.abs(tiles[i].geom.cx - tiles[j].geom.cx) / G3_CELL + Math.abs(tiles[i].geom.cy - tiles[j].geom.cy) / G3_CELL;
      if (manhattan < 1.5) out.push({ rule: 'G3-인접', detail: `타일 (${tiles[i].geom.cx},${tiles[i].geom.cy})·(${tiles[j].geom.cx},${tiles[j].geom.cy}) 동시 폭발` });
    }
  }
  // G5 생성 지점은 예고 시작 시점 플레이어에게서 55px 이상 (호출자가 플레이어를 넘긴 기준은 검증기에서 재확인 불가 → 생성 시 보장)
  return out;
}

/** 같은 입력 → 같은 시간표(바이트) 결정론 확인용 해시. */
export function glitchProgramHash(program: GlitchProgram): string {
  const json = JSON.stringify(program);
  let h = 5381;
  for (let i = 0; i < json.length; i += 1) h = ((h * 33) ^ json.charCodeAt(i)) >>> 0;
  return h.toString(16).padStart(8, '0');
}
