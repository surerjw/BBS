/**
 * CMD-20261225-018 — 기어 나이트 자동 회피 에이전트 (크로노 CMD-015 봇과 같은 모델).
 *
 * 모델
 * - `reaction`: 새로 나타난 기어·회전기어·연쇄 기어·검격 예고선을 인식하기까지의 지연 프레임(0/6/12/18/24/30f).
 * - `lookahead`: 빔 탐색(horizon 18 · beam 14 · cap 24 · wallWeight 0.5 — CMD-015와 동일 파라미터).
 *   현재 인식된 구조 상태를 복제해 `stepGearKnight`로 미래 프레임을 결정론적으로 전개하고(새 웨이브 스폰은 예지하지 않음),
 *   각 후보 위치의 최소 여유(px)를 점수화한다. 점수식·방향 9종·속도(보스 턴 2.6 / 반격 턴 4.2)·벽 가중은 CMD-015 봇과 같다.
 * - 여유(margin) = 피해 표면까지 거리(px). 기어·연쇄 기어·연쇄 탄환 = 중심거리−(r+7) · 검격 = (폭/2+7)−중심선까지 거리 ·
 *   회전기어 = 이빨 호까지 거리−(7+armWidth/2) (반경 밖/안쪽은 그 경계까지 거리, 중앙 원반은 안쪽 경계가 안전 경계).
 */

import { ARENA } from '../src/game/types';
import { stepGearKnight, type GearKnightState, type Rotor, type SlashAttack } from '../src/game/gearKnight';
import type { GearSim } from './gearE2eHarness';

export const PLAYER_R = 7;
export const CLAMP = 14;

export interface BotCfg {
  kind: 'idle' | 'lookahead';
  reaction: number;
  horizon: number;
  beam: number;
  cap: number;
  wallWeight: number;
}

export const BOT_BASE = (reaction = 0): BotCfg => ({ kind: 'lookahead', reaction, horizon: 18, beam: 14, cap: 24, wallWeight: 0.5 });
export const BOT_IDLE: BotCfg = { kind: 'idle', reaction: 0, horizon: 1, beam: 1, cap: 24, wallWeight: 0 };

const S = Math.SQRT1_2;
const DIRS: Array<[number, number]> = [
  [0, 0], [1, 0], [-1, 0], [0, 1], [0, -1],
  [S, S], [S, -S], [-S, S], [-S, -S],
];

const CELL = 64;
const GX = Math.ceil(ARENA.w / CELL);
const GY = Math.ceil(ARENA.h / CELL);

interface Probe {
  thrown: Array<{ x: number; y: number; r: number; hitCooldown: number }>;
  rotors: Rotor[];
  chainGears: Array<{ x: number; y: number; r: number; active: boolean; engaged: boolean }>;
  slashes: SlashAttack[];
}

function buildProbeBuckets(p: Probe): Array<Array<{ x: number; y: number; r: number; hitCooldown: number }> | undefined> {
  const buckets: Array<Array<{ x: number; y: number; r: number; hitCooldown: number }> | undefined> = new Array(GX * GY);
  for (const t of p.thrown) {
    if (t.hitCooldown > 0) continue;
    if (t.x < -40 || t.x > ARENA.w + 40 || t.y < -40 || t.y > ARENA.h + 40) continue;
    const cx = Math.min(GX - 1, Math.max(0, Math.floor(t.x / CELL)));
    const cy = Math.min(GY - 1, Math.max(0, Math.floor(t.y / CELL)));
    const k = cy * GX + cx;
    const list = buckets[k];
    if (list) list.push(t);
    else buckets[k] = [t];
  }
  return buckets;
}

/** 회전기어 부호 있는 여유(px): 이빨 호 표면까지 거리에서 플레이어 반지름을 뺀 값(충돌 반경 = 7 + armWidth/2). */
export function rotorMargin(r: Rotor, px: number, py: number): number {
  const dx = px - r.cx;
  const dy = py - r.cy;
  const dist = Math.hypot(dx, dy);
  const arcRadius = r.outerR - r.armWidth / 2;
  const collisionRadius = PLAYER_R + r.armWidth / 2;
  const inner = arcRadius - collisionRadius;
  if (dist < inner) return inner - dist;
  if (dist > arcRadius + collisionRadius) return dist - (arcRadius + collisionRadius);
  const angleToPlayer = Math.atan2(dy, dx);
  const toothSweep = (Math.PI * 2) / r.teeth;
  const toothHalf = toothSweep / 2 - ((r.gapDeg * Math.PI) / 180) / 2;
  let best = Infinity;
  for (let t = 0; t < r.teeth; t += 1) {
    const toothAngle = r.angle + t * toothSweep;
    let diff = angleToPlayer - toothAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const angularOffset = Math.max(0, Math.abs(diff) - toothHalf);
    const nearestX = arcRadius * Math.cos(angularOffset);
    const nearestY = arcRadius * Math.sin(angularOffset);
    const d = Math.hypot(dist - nearestX, nearestY) - collisionRadius;
    if (d < best) best = d;
  }
  return best;
}

export function slashMargin(sl: Pick<SlashAttack, 'orientation' | 'pos' | 'width'>, px: number, py: number): number {
  const half = sl.width / 2 + PLAYER_R;
  return sl.orientation === 'h' ? Math.abs(py - sl.pos) - half : Math.abs(px - sl.pos) - half;
}

function clearanceAt(
  buckets: ReturnType<typeof buildProbeBuckets>,
  probe: Probe,
  x: number,
  y: number,
  cap: number,
): number {
  let best = cap;
  const cx = Math.min(GX - 1, Math.max(0, Math.floor(x / CELL)));
  const cy = Math.min(GY - 1, Math.max(0, Math.floor(y / CELL)));
  for (let gy = cy - 1; gy <= cy + 1; gy += 1) {
    if (gy < 0 || gy >= GY) continue;
    for (let gx = cx - 1; gx <= cx + 1; gx += 1) {
      if (gx < 0 || gx >= GX) continue;
      const list = buckets[gy * GX + gx];
      if (!list) continue;
      for (let i = 0; i < list.length; i += 1) {
        const t = list[i];
        const d = Math.hypot(t.x - x, t.y - y) - (t.r + PLAYER_R);
        if (d < best) best = d;
      }
    }
  }
  for (let i = 0; i < probe.rotors.length; i += 1) {
    const r = probe.rotors[i];
    if (!r.danger) continue;
    const m = rotorMargin(r, x, y);
    if (m < best) best = m;
  }
  for (let i = 0; i < probe.chainGears.length; i += 1) {
    const c = probe.chainGears[i];
    if (!c.active || !c.engaged) continue;
    const d = Math.hypot(c.x - x, c.y - y) - (c.r + PLAYER_R);
    if (d < best) best = d;
  }
  for (let i = 0; i < probe.slashes.length; i += 1) {
    const sl = probe.slashes[i];
    // 예고 중(미발사)과 발사 후 잔류 모두 위험 띠로 간주(예고선은 즉시 보이는 정보).
    const m = slashMargin(sl, x, y);
    if (m < best) best = m;
  }
  return best;
}

function wallMargin(x: number, y: number): number {
  return Math.min(x - CLAMP, ARENA.w - CLAMP - x, y - CLAMP, ARENA.h - CLAMP - y);
}

interface BeamNode {
  x: number;
  y: number;
  first: [number, number];
  minM: number;
  pot: number;
  root: boolean;
  score?: number;
}

export interface PlannerView {
  probe: GearKnightState;
  difficulty: GearSim['gearDifficulty'];
  px: number;
  py: number;
  speed: number;
}

/** 인식된 현재 구조 상태에서 다음 1프레임 입력을 고른다(빔 탐색). */
export function planFromProbe(view: PlannerView, cfg: BotCfg): { x: number; y: number } {
  if (cfg.kind === 'idle') return { x: 0, y: 0 };
  const horizon = Math.max(1, cfg.horizon);
  const ghost: GearKnightState = {
    attackKind: view.probe.attackKind,
    rotors: view.probe.rotors.map((r) => ({ ...r })),
    thrown: view.probe.thrown.map((t) => ({ ...t })),
    slashes: view.probe.slashes.map((s) => ({ ...s })),
    chainGears: view.probe.chainGears.map((c) => ({ ...c })),
    chainIndex: view.probe.chainIndex,
  };
  let beam: BeamNode[] = [{ x: view.px, y: view.py, first: [0, 0], minM: cfg.cap, pot: 0, root: true }];
  const speed = view.speed;

  for (let k = 1; k <= horizon; k += 1) {
    stepGearKnight(ghost, view.difficulty);
    const probe: Probe = {
      thrown: ghost.thrown.map((t) => ({ x: t.x, y: t.y, r: t.r, hitCooldown: t.hitCooldown })),
      rotors: ghost.rotors,
      chainGears: ghost.chainGears,
      slashes: ghost.slashes,
    };
    const buckets = buildProbeBuckets(probe);
    const nextMap = new Map<number, BeamNode>();
    for (const node of beam) {
      const mV = Math.min(
        clearanceAt(buckets, probe, node.x, node.y, cfg.cap),
        wallMargin(node.x, node.y) * cfg.wallWeight,
      );
      const minM = Math.min(node.minM, mV);
      for (const [dx, dy] of DIRS) {
        let nx = node.x + dx * speed;
        let ny = node.y + dy * speed;
        if (nx < CLAMP) nx = CLAMP; else if (nx > ARENA.w - CLAMP) nx = ARENA.w - CLAMP;
        if (ny < CLAMP) ny = CLAMP; else if (ny > ARENA.h - CLAMP) ny = ARENA.h - CLAMP;
        let pred = clearanceAt(buckets, probe, nx, ny, cfg.cap);
        const wmN = wallMargin(nx, ny) * cfg.wallWeight;
        if (wmN < pred) pred = wmN;
        const pot = node.pot + Math.min(mV, cfg.cap);
        const child: BeamNode = {
          x: nx,
          y: ny,
          first: node.root ? [dx, dy] : node.first,
          minM,
          pot,
          root: false,
        };
        const score = minM * 10 + (pot / k) * 1.2 + Math.min(pred, minM) * 0.75;
        child.score = score;
        const key = Math.round(nx * 8) * 100000 + Math.round(ny * 8);
        const prev = nextMap.get(key);
        if (!prev || score > (prev.score ?? -Infinity)) nextMap.set(key, child);
      }
    }
    if (nextMap.size === 0) break;
    const arr = [...nextMap.values()];
    arr.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
    beam = arr.slice(0, Math.max(1, cfg.beam));
  }
  const best = beam[0];
  if (!best) return { x: 0, y: 0 };
  return { x: best.first[0], y: best.first[1] };
}

/** 반응 지연을 적용해 인식된(생성 지연이 지난) 구조만 남긴다. */
export function recognizedState(sim: GearSim, reaction: number): GearKnightState {
  const now = sim.rafTick;
  const fresh = (m: WeakMap<object, number>, obj: object): boolean => {
    if (reaction <= 0) return true;
    const b = m.get(obj);
    return b === undefined || now - b >= reaction;
  };
  const g = sim.gk;
  const recognizedThrown = new Set<object>();
  const gk: GearKnightState = {
    attackKind: g.attackKind,
    rotors: g.rotors.filter((r) => fresh(sim.rotorBirth, r)).map((r) => ({ ...r })),
    thrown: g.thrown.filter((t) => fresh(sim.thrownBirth, t)).map((t) => ({ ...t })),
    slashes: g.slashes.filter((s) => fresh(sim.slashBirth, s)).map((s) => ({ ...s })),
    chainGears: g.chainGears.filter((c) => fresh(sim.chainGearBirth, c)).map((c) => ({ ...c })),
    chainIndex: g.chainIndex,
  };
  for (const t of gk.thrown) recognizedThrown.add(t);
  void recognizedThrown;
  return gk;
}

export function chooseInput(sim: GearSim, cfg: BotCfg): { x: number; y: number } {
  if (cfg.kind === 'idle') return { x: 0, y: 0 };
  if (sim.overlay !== 'bossTurn' && sim.overlay !== 'playerTurn') return { x: 0, y: 0 };
  if (sim.overlay === 'playerTurn') return { x: 0, y: 0 };
  const probe = recognizedState(sim, cfg.reaction);
  return planFromProbe({
    probe,
    difficulty: sim.gearDifficulty,
    px: sim.player.x,
    py: sim.player.y,
    speed: sim.overlay === 'playerTurn' ? 4.2 : 2.6,
  }, cfg);
}

/** 현재 프레임의 실제 최소 여유(px) — 관측 지표용(에이전트 비사용). */
export function observedClearance(sim: GearSim, cap = 48): number {
  let best = cap;
  for (const t of sim.gk.thrown) {
    if (t.hitCooldown > 0) continue;
    const d = Math.hypot(t.x - sim.player.x, t.y - sim.player.y) - (t.r + PLAYER_R);
    if (d < best) best = d;
  }
  for (const r of sim.gk.rotors) {
    if (!r.danger) continue;
    const d = rotorMargin(r, sim.player.x, sim.player.y);
    if (d < best) best = d;
  }
  for (const c of sim.gk.chainGears) {
    if (!c.active || !c.engaged) continue;
    const d = Math.hypot(c.x - sim.player.x, c.y - sim.player.y) - (c.r + PLAYER_R);
    if (d < best) best = d;
  }
  for (const sl of sim.gk.slashes) {
    const d = slashMargin(sl, sim.player.x, sim.player.y);
    if (d < best) best = d;
  }
  return best;
}
