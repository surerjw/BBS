/**
 * CMD-20261225-015 — 크로노 구간 계측 지표(정적 위협 격자 + 봇 실행).
 *
 * - 정적 분석은 ghost 플레이어(피격·탄 제거 없음)로 공격 창을 돌려, 각 프레임의
 *   격자(2~8px 간격) 위험(0/1/2 피해)을 기록한다. 이 격자로 위협 영역 비율·최소 회피 통로 폭·
 *   고정 안전지대(정지 무피격)·정지 생존 위치를 계산한다. 자동 회피와 별개의 "이론/기하" 증거다.
 * - 봇 분석은 실제 피격·무적·이동을 적용한 시뮬레이션이다. 봇 성공률은 사람 클리어 확률이 아니다.
 */

import { ARENA, type Bullet, type Difficulty, type AttackKind } from '../src/game/types';
import {
  createIsolatedWindow,
  createEndlessWindow,
  stepChronoSim,
  seedRandom,
  installSeededRandom,
  type ChronoSim,
  type SpawnEvent,
  type HitEvent,
} from './chronoE2eHarness';
import { chooseInput, observedClearance, bladeMargin, PLAYER_R, CLAMP, type BotCfg } from './chronoE2eBot';

export const GRID_MIN = CLAMP;
export const GRID_MAX = ARENA.w - CLAMP;
export const GRID_STEP = 8;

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
const MAX_CAP = 48; // cell 64 · 5x5 이웃이면 반경 48px 이내 탄환을 모두 본다(정확).

/** 프레임의 격자 위험(피해 0/1/2)과 여유(px). 포인트 순서는 buildGrid 순. */
export function frameHazard(sim: ChronoSim, points: GridPoint[] = DEFAULT_GRID): { hazard: Uint8Array; clearance: Float32Array } {
  const n = points.length;
  const hazard = new Uint8Array(n);
  const clearance = new Float32Array(n);
  const bullets = sim.bullets;
  // 셀 버킷(64px) · 5x5 이웃 조회 → 여유 48px 이내 판정은 정확하다.
  const CELL = 64;
  const GX = Math.ceil(ARENA.w / CELL);
  const buckets: Array<Bullet[] | undefined> = new Array(GX * GX);
  for (const b of bullets) {
    if (b.x < -62 || b.x > ARENA.w + 62 || b.y < -62 || b.y > ARENA.h + 62) continue;
    const cx = Math.min(GX - 1, Math.max(0, Math.floor(b.x / CELL)));
    const cy = Math.min(GX - 1, Math.max(0, Math.floor(b.y / CELL)));
    const k = cy * GX + cx;
    const list = buckets[k];
    if (list) list.push(b);
    else buckets[k] = [b];
  }
  const struck: Array<{ orientation: string; pos: number }> = [];
  for (const l of sim.blades) {
    if (l.fired && l.timer === 0) struck.push(l);
  }
  for (let i = 0; i < n; i += 1) {
    const p = points[i];
    let clr = MAX_CAP;
    let dmg = 0;
    const cx = Math.min(GX - 1, Math.max(0, Math.floor(p.x / CELL)));
    const cy = Math.min(GX - 1, Math.max(0, Math.floor(p.y / CELL)));
    for (let gy = Math.max(0, cy - 2); gy <= Math.min(GX - 1, cy + 2); gy += 1) {
      for (let gx = Math.max(0, cx - 2); gx <= Math.min(GX - 1, cx + 2); gx += 1) {
        const list = buckets[gy * GX + gx];
        if (!list) continue;
        for (const b of list) {
          const d = Math.hypot(b.x - p.x, b.y - p.y) - (b.r + PLAYER_R);
          if (d < clr) clr = d;
          if (d < 0) {
            const bd = b.kind === 'heavy' ? 2 : 1;
            if (bd > dmg) dmg = bd;
          }
        }
      }
    }
    for (const l of struck) {
      const lm = bladeMargin(l as never, p.x, p.y);
      if (lm < clr) clr = lm;
      if (lm < 0 && dmg < 2) dmg = 2;
    }
    hazard[i] = dmg;
    clearance[i] = clr;
  }
  return { hazard, clearance };
}

/** 프레임의 최대 여유(px, 상한 없음) — 16px 격자 + 완전 탐색(조기 종료). 회피 통로 폭 = 2×이 값. */
const COARSE_PTS: GridPoint[] = buildGrid(24);
export function coarseMaxClearance(sim: ChronoSim): number {
  const bullets = sim.bullets;
  let bestAll = 0;
  for (let i = 0; i < COARSE_PTS.length; i += 1) {
    const p = COARSE_PTS[i];
    let best = 480;
    for (let j = 0; j < bullets.length; j += 1) {
      const b = bullets[j];
      const dx = Math.abs(b.x - p.x);
      if (dx >= best + 15) continue;
      const dy = Math.abs(b.y - p.y);
      if (dy >= best + 15) continue;
      const d = Math.hypot(dx, dy) - (b.r + PLAYER_R);
      if (d < best) best = d;
    }
    if (best > bestAll) bestAll = best;
  }
  return bestAll;
}

export interface StaticResult {
  frames: number;
  gridPoints: number;
  gridStep: number;
  maxBullets: number;
  meanBullets: number;
  framesWithBullets: number;
  maxThreatRatio: number; // 탄환만
  maxThreatRatioCombined: number; // 탄환 + 발사 프레임 경고선 띠
  meanThreatRatio: number;
  bladeStrikeFrames: number;
  maxThreatOnBladeFrame: number;
  minCorridorPx: number; // 2 * (프레임 최대 여유)의 창 전체 최소(상한 96px = 2*48)
  minCorridorFrame: number;
  corridorCapped: boolean; // 모든 프레임에서 최대 여유가 48px 상한이면 true(≥96px)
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
  liveWavesMax: number;
  overlapFrames: number;
  overlapRatio: number; // 2개 이상 웨이브가 동시에 살아 있는 프레임 비율
  waveAliveFrames: number;
}

/** ghost 로 창 하나를 돌려 정적 지표를 계산한다(봇·피격 없음, 필드 전개만). */
export function runStatic(opts: {
  difficulty?: Difficulty;
  stage?: 1 | 2 | 3 | 4;
  kind?: AttackKind;
  cycle?: number;
  seed: number;
  points?: GridPoint[];
  startPos?: { x: number; y: number };
  fxFreeze?: boolean;
}): StaticResult {
  let sim: ChronoSim;
  if (opts.cycle !== undefined) {
    sim = createEndlessWindow({ cycle: opts.cycle, stage: opts.stage ?? 1, ghost: true, startPos: opts.startPos, fxFreeze: opts.fxFreeze });
  } else {
    sim = createIsolatedWindow({
      difficulty: opts.difficulty ?? 'normal',
      stage: opts.stage ?? 1,
      kind: opts.kind ?? 'hands',
      ghost: true,
      startPos: opts.startPos,
      fxFreeze: opts.fxFreeze,
    });
  }
  const points = opts.points ?? DEFAULT_GRID;
  const n = points.length;
  seedRandom(opts.seed);
  const restore = installSeededRandom();
  const grids: Uint8Array[] = [];
  const threatSeries: number[] = [];
  let maxBullets = 0;
  let sumBullets = 0;
  let framesWithBullets = 0;
  let maxThreat = 0;
  let maxThreatCombined = 0;
  let maxThreatOnBladeFrame = 0;
  let bladeStrikeFrames = 0;
  let minCorridor = Infinity;
  let minCorridorFrame = 0;
  let sumCorridor = 0;
  let frames = 0;
  const waveLast = new Map<number, number>();

  try {
    while (!sim.finished) {
      stepChronoSim(sim, { x: 0, y: 0 });
      frames += 1;
      const { hazard, clearance } = frameHazard(sim, points);
      grids.push(hazard);
      let hitCount = 0;
      for (let i = 0; i < n; i += 1) {
        if (hazard[i] > 0) hitCount += 1;
      }
      const maxClr = coarseMaxClearance(sim);
      // 탄환만의 위협(경고선 제외)을 따로 세기 위해 발사 프레임 여부 확인
      const struckCount = sim.blades.filter((l) => l.fired && l.timer === 0).length;
      if (struckCount > 0) bladeStrikeFrames += 1;
      const threat = hitCount / n;
      if (struckCount > 0) {
        if (threat > maxThreatOnBladeFrame) maxThreatOnBladeFrame = threat;
      } else if (threat > maxThreat) maxThreat = threat;
      if (threat > maxThreatCombined) maxThreatCombined = threat;
      threatSeries.push(threat);
      const corridor = Math.max(0, maxClr * 2);
      sumCorridor += corridor;
      if (corridor < minCorridor) {
        minCorridor = corridor;
        minCorridorFrame = frames;
      }
      const nb = sim.bullets.length;
      if (nb > maxBullets) maxBullets = nb;
      sumBullets += nb;
      if (nb > 0) framesWithBullets += 1;
      for (const b of sim.bullets) {
        const w = sim.bulletWave.get(b);
        if (w !== undefined) waveLast.set(w, frames);
      }
      for (const l of sim.blades) {
        if (l.fired) continue;
        const w = sim.bladeWave.get(l);
        if (w !== undefined) waveLast.set(w, frames);
      }
    }
  } finally {
    restore();
  }

  // 정지 플레이어 분석(격자별)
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
  let fixedSafePoints = 0;
  let idleSurvivePoints = 0;
  let minIdle = Infinity;
  let maxIdle = 0;
  let bestIdx = -1;
  const hitArr: number[] = [];
  for (let i = 0; i < n; i += 1) {
    if (safeAll[i]) {
      fixedSafePoints += 1;
      if (fixedSafeSample.length < 12) fixedSafeSample.push({ x: points[i].x, y: points[i].y });
    }
    if (idleSurvive[i]) idleSurvivePoints += 1;
    const h = idleHits[i];
    hitArr.push(h);
    if (h < minIdle) {
      minIdle = h;
      bestIdx = i;
    }
    if (h > maxIdle) maxIdle = h;
  }
  hitArr.sort((a, b) => a - b);
  const medianIdle = hitArr.length ? hitArr[Math.floor(hitArr.length / 2)] : 0;

  // 웨이브 중첩: waveId별 생존 구간 [spawnTick(프레임), lastFrame]
  const waveStart = new Map<number, number>();
  for (const ev of sim.spawnEvents) waveStart.set(ev.waveId, ev.tick - 1); // tick은 rafTick
  const firstFrameByWave = new Map<number, number>();
  // spawnEvents.tick 은 rafTick(1부터). 프레임 인덱스(1..frames)와 같다.
  for (const ev of sim.spawnEvents) firstFrameByWave.set(ev.waveId, ev.tick);
  let liveWavesMax = 0;
  let overlapFrames = 0;
  let waveAliveFrames = 0;
  for (let f = 1; f <= frames; f += 1) {
    let live = 0;
    for (const [id, start] of firstFrameByWave) {
      const last = waveLast.get(id);
      if (last === undefined) continue; // 탄·경고선이 하나도 남지 않은 웨이브
      if (f >= start && f <= last) live += 1;
    }
    if (live > liveWavesMax) liveWavesMax = live;
    if (live >= 2) overlapFrames += 1;
    if (live >= 1) waveAliveFrames += 1;
  }

  return {
    frames,
    gridPoints: n,
    gridStep: GRID_STEP,
    corridorCapped: false,
    maxBullets,
    meanBullets: frames ? sumBullets / frames : 0,
    framesWithBullets,
    maxThreatRatio: maxThreat,
    maxThreatRatioCombined: maxThreatCombined,
    meanThreatRatio: threatSeries.length ? threatSeries.reduce((a, b) => a + b, 0) / threatSeries.length : 0,
    bladeStrikeFrames,
    maxThreatOnBladeFrame: maxThreatOnBladeFrame,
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
    liveWavesMax,
    overlapFrames,
    overlapRatio: frames ? overlapFrames / frames : 0,
    waveAliveFrames,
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
  maxBullets: number;
  /** 창 종료(정상 통과) 여부 */
  windowCleared: boolean;
}

export function runBotOnWindow(opts: {
  difficulty?: Difficulty;
  stage?: 1 | 2 | 3 | 4;
  kind?: AttackKind;
  cycle?: number;
  seed: number;
  bot: BotCfg;
  hp?: number;
  startPos?: { x: number; y: number };
  fxFreeze?: boolean;
}): BotRunResult {
  let sim: ChronoSim;
  if (opts.cycle !== undefined) {
    sim = createEndlessWindow({ cycle: opts.cycle, stage: opts.stage ?? 1, hp: opts.hp, startPos: opts.startPos, fxFreeze: opts.fxFreeze });
  } else {
    sim = createIsolatedWindow({
      difficulty: opts.difficulty ?? 'normal',
      stage: opts.stage ?? 1,
      kind: opts.kind ?? 'hands',
      hp: opts.hp,
      startPos: opts.startPos,
      fxFreeze: opts.fxFreeze,
    });
  }
  seedRandom(opts.seed);
  const restore = installSeededRandom();
  let movePx = 0;
  let maxStep = 0;
  let minClearance = Infinity;
  let maxBullets = 0;
  let prevX = sim.player.x;
  let prevY = sim.player.y;
  try {
    while (!sim.finished) {
      const input = chooseInput(sim, opts.bot);
      const before = sim.rafTick;
      stepChronoSim(sim, input);
      void before;
      const dx = sim.player.x - prevX;
      const dy = sim.player.y - prevY;
      const stepLen = Math.hypot(dx, dy);
      movePx += stepLen;
      if (stepLen > maxStep) maxStep = stepLen;
      prevX = sim.player.x;
      prevY = sim.player.y;
      const c = observedClearance(sim);
      if (c < minClearance) minClearance = c;
      if (sim.bullets.length > maxBullets) maxBullets = sim.bullets.length;
    }
  } finally {
    restore();
  }
  const detail: Record<string, number> = {};
  for (const h of sim.hits) {
    const key = h.source === 'blade' ? `blade:${h.detail.split(':')[0]}` : `bullet:${h.detail}`;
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
    maxBullets,
    windowCleared: sim.finishReason === 'window-end',
  };
}
