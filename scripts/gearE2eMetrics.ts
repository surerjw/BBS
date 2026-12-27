/**
 * CMD-20261225-018 — 기어 나이트 구간 계측 지표 (크로노 CMD-015와 같은 격자·시드·반응 지연·정지 산식).
 *
 * - 정적 분석: ghost 플레이어(피격·제거 없음)로 공격 창을 돌려 격자(8px=3,249점 · 4px=12,996점)의
 *   프레임별 실제 피해 판정(0/1/2)과 여유(px)를 기록한다.
 * - 위협 = 그 프레임에 실제 피해를 주는 것: 던진 기어(r12)·톱니 탄환(r9)·연쇄 기어(r24, engaged)·
 *   회전기어 이빨 호(반경 밴드) · 발사되어 잔류 중인 검격 띠(residue>0).
 * - 고정 안전지대 = 창 전체에서 피해 0인 격자점. 정지 피해 = HP5·90f 무적 규칙으로 그 점에 서 있기.
 * - 최소 회피 통로 = 24px 격자(455점)에서 프레임별 최대 여유×2의 창 전체 최소(여유 상한 없음).
 * - 봇 분석 = 실제 피격·무적·이동을 적용한 시뮬레이션. 봇 성공률은 사람 클리어 확률이 아니다.
 */

import { ARENA, type Difficulty } from '../src/game/types';
import {
  stepGearSim,
  seedRandom,
  installSeededRandom,
  createIsolatedWindow,
  createIsolatedRampage,
  type GearSim,
  type HitEvent,
  type SpawnEvent,
  type GearAttackKind,
} from './gearE2eHarness';
import { chooseInput, observedClearance, rotorMargin, slashMargin, PLAYER_R, CLAMP, type BotCfg } from './gearE2eBot';

export const GRID_MIN = CLAMP;
export const GRID_MAX = ARENA.w - CLAMP;
export const GRID_STEP = 8;
const MAX_CAP = 48;
const CELL = 64;
const GX = Math.ceil(ARENA.w / CELL);
const GY = Math.ceil(ARENA.h / CELL);

export interface GridPoint {
  x: number;
  y: number;
}

export function buildGrid(step = GRID_STEP): GridPoint[] {
  const pts: GridPoint[] = [];
  for (let y = GRID_MIN; y <= GRID_MAX; y += step) {
    for (let x = GRID_MIN; x <= GRID_MAX; x += step) pts.push({ x, y });
  }
  return pts;
}
const DEFAULT_GRID = buildGrid(GRID_STEP);
const COARSE_PTS: GridPoint[] = buildGrid(24);

interface BucketItem { x: number; y: number; r: number }

function bucketThrown(sim: GearSim): Array<BucketItem[] | undefined> {
  const buckets: Array<BucketItem[] | undefined> = new Array(GX * GY);
  for (const t of sim.gk.thrown) {
    if (t.hitCooldown > 0) continue;
    if (t.x < -70 || t.x > ARENA.w + 70 || t.y < -70 || t.y > ARENA.h + 70) continue;
    const cx = Math.min(GX - 1, Math.max(0, Math.floor(t.x / CELL)));
    const cy = Math.min(GY - 1, Math.max(0, Math.floor(t.y / CELL)));
    const k = cy * GX + cx;
    const list = buckets[k];
    if (list) list.push({ x: t.x, y: t.y, r: t.r });
    else buckets[k] = [{ x: t.x, y: t.y, r: t.r }];
  }
  return buckets;
}

/** 프레임의 격자 위험(피해 0/1/2)과 여유(px, 상한 48). */
export function frameHazard(sim: GearSim, points: GridPoint[] = DEFAULT_GRID): { hazard: Uint8Array; clearance: Float32Array } {
  const n = points.length;
  const hazard = new Uint8Array(n);
  const clearance = new Float32Array(n);
  const buckets = bucketThrown(sim);
  const gk = sim.gk;
  const chainActive = gk.chainGears.filter((c) => c.active && c.engaged);
  const rotors = gk.rotors.filter((r) => r.danger);
  const activeSlashes = gk.slashes.filter((s) => s.fired && s.residue > 0);
  for (let i = 0; i < n; i += 1) {
    const p = points[i];
    let clr = MAX_CAP;
    let dmg = 0;
    const cx = Math.min(GX - 1, Math.max(0, Math.floor(p.x / CELL)));
    const cy = Math.min(GY - 1, Math.max(0, Math.floor(p.y / CELL)));
    for (let gy = Math.max(0, cy - 2); gy <= Math.min(GY - 1, cy + 2); gy += 1) {
      for (let gx = Math.max(0, cx - 2); gx <= Math.min(GX - 1, cx + 2); gx += 1) {
        const list = buckets[gy * GX + gx];
        if (!list) continue;
        for (let j = 0; j < list.length; j += 1) {
          const t = list[j];
          const d = Math.hypot(t.x - p.x, t.y - p.y) - (t.r + PLAYER_R);
          if (d < clr) clr = d;
          if (d < 0 && dmg < 1) dmg = 1;
        }
      }
    }
    for (let j = 0; j < chainActive.length; j += 1) {
      const c = chainActive[j];
      const d = Math.hypot(c.x - p.x, c.y - p.y) - (c.r + PLAYER_R);
      if (d < clr) clr = d;
      if (d < 0 && dmg < 1) dmg = 1;
    }
    for (let j = 0; j < rotors.length; j += 1) {
      const r = rotors[j];
      const m = rotorMargin(r, p.x, p.y);
      if (m < clr) clr = m;
      if (m < 0 && dmg < 1) dmg = 1;
    }
    for (let j = 0; j < activeSlashes.length; j += 1) {
      const sl = activeSlashes[j];
      const m = slashMargin(sl, p.x, p.y);
      if (m < clr) clr = m;
      if (m < 0) dmg = 2;
    }
    hazard[i] = dmg;
    clearance[i] = clr;
  }
  return { hazard, clearance };
}

/** 24px 격자에서 프레임 최대 여유(px, 상한 없음). 회피 통로 폭 = 2×이 값. */
export function coarseMaxClearance(sim: GearSim): number {
  let bestAll = 0;
  const thrown = sim.gk.thrown.filter((t) => t.hitCooldown <= 0);
  const chainActive = sim.gk.chainGears.filter((c) => c.active && c.engaged);
  const rotors = sim.gk.rotors.filter((r) => r.danger);
  const activeSlashes = sim.gk.slashes.filter((s) => s.fired && s.residue > 0);
  for (let i = 0; i < COARSE_PTS.length; i += 1) {
    const p = COARSE_PTS[i];
    let best = Infinity;
    for (let j = 0; j < thrown.length; j += 1) {
      const t = thrown[j];
      const dx = Math.abs(t.x - p.x);
      if (dx >= 60) continue;
      const dy = Math.abs(t.y - p.y);
      if (dy >= 60) continue;
      const d = Math.hypot(dx, dy) - (t.r + PLAYER_R);
      if (d < best) best = d;
    }
    for (let j = 0; j < chainActive.length; j += 1) {
      const c = chainActive[j];
      const d = Math.hypot(c.x - p.x, c.y - p.y) - (c.r + PLAYER_R);
      if (d < best) best = d;
    }
    for (let j = 0; j < rotors.length; j += 1) {
      const m = rotorMargin(rotors[j], p.x, p.y);
      if (m < best) best = m;
    }
    for (let j = 0; j < activeSlashes.length; j += 1) {
      const m = slashMargin(activeSlashes[j], p.x, p.y);
      if (m < best) best = m;
    }
    if (best === Infinity) best = 480;
    if (best > bestAll) bestAll = best;
  }
  return bestAll;
}

export interface StaticResult {
  frames: number;
  gridPoints: number;
  gridStep: number;
  maxThrown: number;
  maxChainShots: number;
  maxGearsTotal: number;
  maxRotors: number;
  maxChainGearsActive: number;
  maxSlashes: number;
  maxUnfiredSlashes: number;
  maxActiveSlashes: number;
  maxAttackUnits: number;
  meanThrown: number;
  maxThreatRatio: number;
  maxThreatRatioCombined: number;
  maxThreatOnSlashFrame: number;
  meanThreatRatio: number;
  slashActiveFrames: number;
  minCorridorPx: number;
  minCorridorFrame: number;
  meanCorridorPx: number;
  fixedSafePoints: number;
  fixedSafeRatio: number;
  idleSurvivePoints: number;
  idleSurviveRatio: number;
  minIdleHits: number;
  bestIdlePoint: { x: number; y: number; hits: number } | null;
  medianIdleHits: number;
  maxIdleHits: number;
  fixedSafeSample: Array<{ x: number; y: number }>;
  spawnEvents: SpawnEvent[];
  maxSequenceLen: number;
  overlapRatio: number;
  spawnCount: number;
}

export interface WindowSpec {
  difficulty: Difficulty;
  stage: 1 | 2 | 3 | 4;
  sequence: GearAttackKind[];
  cycle?: number;
  enhancedSlash?: boolean;
  mods?: Record<string, unknown>;
  rampage?: boolean;
}

function buildWindow(spec: WindowSpec, opts: { ghost?: boolean; startPos?: { x: number; y: number }; fxFreeze?: boolean }): GearSim {
  if (spec.rampage) return createIsolatedRampage({ ghost: opts.ghost, startPos: opts.startPos, fxFreeze: opts.fxFreeze });
  return createIsolatedWindow({
    difficulty: spec.difficulty,
    stage: spec.stage,
    sequence: spec.sequence,
    cycle: spec.cycle,
    ghost: opts.ghost,
    startPos: opts.startPos,
    fxFreeze: opts.fxFreeze,
    enhancedSlash: spec.enhancedSlash,
    mods: spec.mods as never,
  });
}

/** ghost로 창 하나를 돌려 정적 지표를 계산한다. */
export function runStatic(opts: WindowSpec & { seed: number; points?: GridPoint[]; startPos?: { x: number; y: number }; fxFreeze?: boolean }): StaticResult {
  const points = opts.points ?? DEFAULT_GRID;
  const n = points.length;
  seedRandom(opts.seed);
  const restore = installSeededRandom();
  const sim = buildWindow(opts, { ghost: true, startPos: opts.startPos, fxFreeze: opts.fxFreeze });
  const grids: Uint8Array[] = [];
  const threatSeries: number[] = [];
  let maxThrown = 0, maxChainShots = 0, maxGearsTotal = 0, maxRotors = 0, maxChainGearsActive = 0;
  let maxSlashes = 0, maxUnfiredSlashes = 0, maxActiveSlashes = 0, maxAttackUnits = 0;
  let sumThrown = 0;
  let maxThreat = 0, maxThreatCombined = 0, maxThreatOnSlashFrame = 0;
  let slashActiveFrames = 0;
  let minCorridor = Infinity, minCorridorFrame = 0, sumCorridor = 0, frames = 0;
  let maxSequenceLen = 0, overlapFrames = 0;
  try {
    while (!sim.finished) {
      stepGearSim(sim, { x: 0, y: 0 });
      frames += 1;
      const { hazard } = frameHazard(sim, points);
      grids.push(hazard);
      let hitCount = 0;
      for (let i = 0; i < n; i += 1) if (hazard[i] > 0) hitCount += 1;
      const activeSlashN = sim.gk.slashes.filter((s) => s.fired && s.residue > 0).length;
      if (activeSlashN > 0) slashActiveFrames += 1;
      const threat = hitCount / n;
      if (activeSlashN > 0) {
        if (threat > maxThreatOnSlashFrame) maxThreatOnSlashFrame = threat;
      } else if (threat > maxThreat) maxThreat = threat;
      if (threat > maxThreatCombined) maxThreatCombined = threat;
      threatSeries.push(threat);
      const corridor = Math.max(0, coarseMaxClearance(sim) * 2);
      sumCorridor += corridor;
      if (corridor < minCorridor) { minCorridor = corridor; minCorridorFrame = frames; }
      const thrown = sim.gk.thrown;
      const chainShots = thrown.filter((t) => t.r === 9).length;
      if (thrown.length > maxThrown) maxThrown = thrown.length;
      if (chainShots > maxChainShots) maxChainShots = chainShots;
      if (thrown.length > maxGearsTotal) maxGearsTotal = thrown.length;
      if (sim.gk.rotors.length > maxRotors) maxRotors = sim.gk.rotors.length;
      const cgActive = sim.gk.chainGears.filter((c) => c.active && c.engaged).length;
      if (cgActive > maxChainGearsActive) maxChainGearsActive = cgActive;
      if (sim.gk.slashes.length > maxSlashes) maxSlashes = sim.gk.slashes.length;
      const unfired = sim.gk.slashes.filter((s) => !s.fired).length;
      if (unfired > maxUnfiredSlashes) maxUnfiredSlashes = unfired;
      if (activeSlashN > maxActiveSlashes) maxActiveSlashes = activeSlashN;
      const units = thrown.length + sim.gk.rotors.length + cgActive + activeSlashN + unfired;
      if (units > maxAttackUnits) maxAttackUnits = units;
      sumThrown += thrown.length;
      const seqLen = sim.attackSequence.length;
      if (seqLen > maxSequenceLen) maxSequenceLen = seqLen;
      if (seqLen >= 2) overlapFrames += 1;
    }
  } finally { restore(); }

  // 정지 플레이어 분석(격자별 · HP5·90f 무적)
  const safeAll = new Uint8Array(n).fill(1);
  const idleHits = new Uint16Array(n);
  const idleSurvive = new Uint8Array(n);
  const fixedSafeSample: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < n; i += 1) {
    let hp = 5;
    let invuln = 0;
    let hits = 0;
    for (let f = 0; f < frames; f += 1) {
      const dmg = grids[f][i];
      if (dmg > 0 && invuln <= 0) {
        hp -= dmg;
        invuln = 90;
        hits += 1;
      }
      if (invuln > 0) invuln -= 1;
    }
    idleHits[i] = hits;
    if (hits === 0) safeAll[i] = 1; else safeAll[i] = 0;
    if (hp > 0) idleSurvive[i] = 1;
  }
  let fixedSafePoints = 0, idleSurvivePoints = 0;
  let minIdle = Infinity, maxIdle = 0, bestIdx = -1;
  const hitArr: number[] = [];
  for (let i = 0; i < n; i += 1) {
    if (safeAll[i]) {
      fixedSafePoints += 1;
      if (fixedSafeSample.length < 12) fixedSafeSample.push({ x: points[i].x, y: points[i].y });
    }
    if (idleSurvive[i]) idleSurvivePoints += 1;
    const h = idleHits[i];
    hitArr.push(h);
    if (h < minIdle) { minIdle = h; bestIdx = i; }
    if (h > maxIdle) maxIdle = h;
  }
  hitArr.sort((a, b) => a - b);
  const medianIdle = hitArr.length ? hitArr[Math.floor(hitArr.length / 2)] : 0;

  return {
    frames,
    gridPoints: n,
    gridStep: opts.points ? Math.round(Math.sqrt((ARENA.w - 2 * CLAMP) ** 2 / n)) || GRID_STEP : GRID_STEP,
    maxThrown,
    maxChainShots,
    maxGearsTotal,
    maxRotors,
    maxChainGearsActive,
    maxSlashes,
    maxUnfiredSlashes,
    maxActiveSlashes,
    maxAttackUnits,
    meanThrown: frames ? sumThrown / frames : 0,
    maxThreatRatio: maxThreat,
    maxThreatRatioCombined: maxThreatCombined,
    maxThreatOnSlashFrame: maxThreatOnSlashFrame,
    meanThreatRatio: threatSeries.length ? threatSeries.reduce((a, b) => a + b, 0) / threatSeries.length : 0,
    slashActiveFrames,
    minCorridorPx: minCorridor === Infinity ? 0 : minCorridor,
    minCorridorFrame,
    meanCorridorPx: frames ? sumCorridor / frames : 0,
    fixedSafePoints,
    fixedSafeRatio: fixedSafePoints / n,
    idleSurvivePoints,
    idleSurviveRatio: idleSurvivePoints / n,
    minIdleHits: minIdle === Infinity ? 0 : minIdle,
    bestIdlePoint: bestIdx >= 0 ? { x: points[bestIdx].x, y: points[bestIdx].y, hits: minIdle } : null,
    medianIdleHits: medianIdle,
    maxIdleHits: maxIdle,
    fixedSafeSample,
    spawnEvents: sim.spawnEvents,
    maxSequenceLen,
    overlapRatio: frames ? overlapFrames / frames : 0,
    spawnCount: sim.spawnEvents.length,
  };
}

export interface BotRunResult {
  frames: number;
  duration: number;
  hits: number;
  hpLeft: number;
  survived: boolean;
  deathFrame: number | null;
  movePx: number;
  maxStep: number;
  minClearance: number;
  hitsDetail: Record<string, number>;
  hitList: HitEvent[];
  spawnTicks: number[];
  maxThrown: number;
  maxAttackUnits: number;
  windowCleared: boolean;
  finishReason: string | null;
}

export function runBotOnWindow(opts: WindowSpec & {
  seed: number;
  bot: BotCfg;
  hp?: number;
  startPos?: { x: number; y: number };
  fxFreeze?: boolean;
  maxFrames?: number;
}): BotRunResult {
  seedRandom(opts.seed);
  const restore = installSeededRandom();
  const sim = buildWindow(opts, { ghost: false, startPos: opts.startPos, fxFreeze: opts.fxFreeze });
  if (opts.hp !== undefined) sim.player.hp = opts.hp;
  if (opts.maxFrames) sim.maxFrames = opts.maxFrames;
  let movePx = 0;
  let maxStep = 0;
  let minClearance = Infinity;
  let maxThrown = 0;
  let maxAttackUnits = 0;
  let prevX = sim.player.x;
  let prevY = sim.player.y;
  try {
    while (!sim.finished) {
      const input = chooseInput(sim, opts.bot);
      stepGearSim(sim, input);
      const dx = sim.player.x - prevX;
      const dy = sim.player.y - prevY;
      const stepLen = Math.hypot(dx, dy);
      movePx += stepLen;
      if (stepLen > maxStep) maxStep = stepLen;
      prevX = sim.player.x;
      prevY = sim.player.y;
      const c = observedClearance(sim);
      if (c < minClearance) minClearance = c;
      if (sim.gk.thrown.length > maxThrown) maxThrown = sim.gk.thrown.length;
      const units = sim.gk.thrown.length + sim.gk.rotors.length
        + sim.gk.chainGears.filter((g) => g.active && g.engaged).length
        + sim.gk.slashes.length;
      if (units > maxAttackUnits) maxAttackUnits = units;
    }
  } finally { restore(); }
  const detail: Record<string, number> = {};
  for (const h of sim.hits) {
    const key = h.source.startsWith('thrown') || h.source.startsWith('chainShot') ? 'gear' : h.source;
    detail[key] = (detail[key] ?? 0) + 1;
  }
  return {
    frames: sim.framesRun,
    duration: sim.framesRun,
    hits: sim.hits.length,
    hpLeft: sim.player.hp,
    survived: sim.player.hp > 0,
    deathFrame: sim.finishReason === 'defeat' ? sim.framesRun : null,
    movePx,
    maxStep,
    minClearance: minClearance === Infinity ? 0 : minClearance,
    hitsDetail: detail,
    hitList: sim.hits,
    spawnTicks: sim.spawnEvents.map((e) => e.tick),
    maxThrown,
    maxAttackUnits,
    windowCleared: sim.finishReason === 'window-end',
    finishReason: sim.finishReason,
  };
}
