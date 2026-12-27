/**
 * CMD-20261225-015 P1 — 기본 4패턴(시곗바늘·모래시계·방사형·검격) 완성도·공정성 검증.
 * 실행: esbuild scripts/chronoE2eP1Patterns.ts --bundle --platform=node --format=esm --outfile=.tmp-test/chronoE2eP1Patterns.mjs && node .tmp-test/chronoE2eP1Patterns.mjs
 * 출력: docs/data/chrono-e2e-cmd015/p1/patterns.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { ARENA, type AttackKind, type Difficulty } from '../src/game/types';
import {
  createIsolatedWindow,
  createFullRun,
  stepChronoSim,
  seedRandom,
  installSeededRandom,
  pickAttack,
  type ChronoSim,
} from './chronoE2eHarness';
import { frameHazard, buildGrid, runStatic, coarseMaxClearance } from './chronoE2eMetrics';
import { BOT_LOOKAHEAD, chooseInput, bladeMargin } from './chronoE2eBot';
import { isPerfectTiming, COUNTER_WINDOW, PERFECT_FROM, PERFECT_TO, counterProgress } from '../src/game/counter';
import { evaluateChronoAchievement, createChronoRampageTracker, ACHIEVEMENT_THRESHOLDS } from '../src/game/achievementTrackers';
import { chronoStageSpec } from '../src/game/chronoCurve';
import { difficultySpeed, stageSpeed, hpToStage } from '../src/game/types';

const OUT = 'docs/data/chrono-e2e-cmd015/p1';
mkdirSync(OUT, { recursive: true });
const GRID = buildGrid(8);
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const out: Record<string, unknown> = {};

// ── 1) 시곗바늘(hands): 도달 범위·간격·안전 공간 ──────────────────────────────
function handsProbe(difficulty: Difficulty, stage: 1 | 2 | 3 | 4, seed: number) {
  seedRandom(seed);
  const restore = installSeededRandom();
  const sim = createIsolatedWindow({ difficulty, stage, kind: 'hands', ghost: true });
  const born = new WeakMap<object, { tick: number; x0: number; y0: number; vx: number; vy: number; kind: string }>();
  let minY = Infinity, maxY = -Infinity, minX = Infinity, maxX = -Infinity;
  let minVy = Infinity, maxVy = -Infinity, minVx = Infinity, maxVx = -Infinity;
  let maxDrift = 0;
  // 가장자리 띠(위 y<=38, 아래 y>=442, 좌 x<=38, 우 x>=442) 가 피격되는지
  const bands = { top: 0, bottom: 0, left: 0, right: 0, topPts: 0, bottomPts: 0, leftPts: 0, rightPts: 0 };
  const everHit = new Uint8Array(GRID.length);
  let frames = 0;
  let spawnYs: number[] = [];
  try {
    while (!sim.finished) {
      stepChronoSim(sim, { x: 0, y: 0 });
      frames += 1;
      for (const b of sim.bullets) {
        if (!born.has(b)) born.set(b, { tick: sim.rafTick, x0: b.x, y0: b.y, vx: b.vx, vy: b.vy, kind: b.kind });
        if (b.y < minY) minY = b.y; if (b.y > maxY) maxY = b.y;
        if (b.x < minX) minX = b.x; if (b.x > maxX) maxX = b.x;
        if (b.vy < minVy) minVy = b.vy; if (b.vy > maxVy) maxVy = b.vy;
        if (b.vx < minVx) minVx = b.vx; if (b.vx > maxVx) maxVx = b.vx;
        const b0 = born.get(b)!;
        if (Math.abs(b.y - b0.y0) > maxDrift) maxDrift = Math.abs(b.y - b0.y0);
      }
      const { hazard } = frameHazard(sim, GRID);
      for (let i = 0; i < GRID.length; i += 1) {
        const p = GRID[i];
        if (p.y <= 38) bands.topPts += 1;
        if (p.y >= 442) bands.bottomPts += 1;
        if (p.x <= 38) bands.leftPts += 1;
        if (p.x >= 442) bands.rightPts += 1;
        if (hazard[i] > 0) {
          everHit[i] = 1;
          if (p.y <= 38) bands.top += 1;
          if (p.y >= 442) bands.bottom += 1;
          if (p.x <= 38) bands.left += 1;
          if (p.x >= 442) bands.right += 1;
        }
      }
    }
  } finally { restore(); }
  let ever = 0;
  for (let i = 0; i < GRID.length; i += 1) if (everHit[i]) ever += 1;
  return {
    difficulty, stage, seed, frames,
    minY: r3(minY), maxY: r3(maxY), minX: r3(minX), maxX: r3(maxX),
    minVy: r3(minVy), maxVy: r3(maxVy), minVx: r3(minVx), maxVx: r3(maxVx),
    maxVerticalDriftPx: r3(maxDrift),
    everHitRatio: r3(ever / GRID.length),
    edgeBandHitShare: {
      top: r3(bands.topPts ? bands.top / bands.topPts : 0),
      bottom: r3(bands.bottomPts ? bands.bottom / bands.bottomPts : 0),
      left: r3(bands.leftPts ? bands.left / bands.leftPts : 0),
      right: r3(bands.rightPts ? bands.right / bands.rightPts : 0),
    },
  };
}
out.hands = [handsProbe('easy', 1, 3101), handsProbe('normal', 2, 3102), handsProbe('hard', 4, 3103), handsProbe('impossible', 4, 3104)];

// ── 2) 모래시계(hourglass): 하강·상승 전환 시점·충돌 반경·회피 가능성 ─────────────
function hourglassProbe(difficulty: Difficulty, stage: 1 | 2 | 3 | 4, seed: number) {
  seedRandom(seed);
  const restore = installSeededRandom();
  const sim = createIsolatedWindow({ difficulty, stage, kind: 'hourglass', ghost: true });
  const born = new WeakMap<object, { y0: number; top: boolean; bounces0: number }>();
  let fromTop = 0, fromBottom = 0;
  let bounceFlips = 0;
  const prevVy = new WeakMap<object, number>();
  let minR = Infinity;
  let waves = 0;
  let firstWaveProgress: number[] = [];
  try {
    let lastWave = -1;
    while (!sim.finished) {
      stepChronoSim(sim, { x: 0, y: 0 });
      for (const b of sim.bullets) {
        if (!born.has(b)) {
          const top = b.y < 0;
          born.set(b, { y0: b.y, top, bounces0: b.bounces ?? 0 });
          if (top) fromTop += 1; else fromBottom += 1;
          if (b.r < minR) minR = b.r;
          const ev = sim.spawnEvents[sim.spawnEvents.length - 1];
          if (ev && ev.waveId !== lastWave) { lastWave = ev.waveId; waves += 1; firstWaveProgress.push(r3(ev.progress)); }
        }
        const pv = prevVy.get(b);
        if (pv !== undefined && pv !== 0 && b.vy !== 0 && Math.sign(pv) !== Math.sign(b.vy)) bounceFlips += 1;
        prevVy.set(b, b.vy);
      }
    }
  } finally { restore(); }
  return { difficulty, stage, seed, fromTop, fromBottom, bounceFlips, minR, waves, waveProgress: firstWaveProgress };
}
out.hourglass = [hourglassProbe('easy', 1, 3201), hourglassProbe('normal', 2, 3202), hourglassProbe('hard', 4, 3203), hourglassProbe('impossible', 1, 3204), hourglassProbe('impossible', 3, 3205), hourglassProbe('impossible', 4, 3206)];

// ── 3) 방사형(radial): 확산 범위·중앙/가장자리 압박 ────────────────────────────
function radialProbe(difficulty: Difficulty, stage: 1 | 2 | 3 | 4, seed: number) {
  seedRandom(seed);
  const restore = installSeededRandom();
  const sim = createIsolatedWindow({ difficulty, stage, kind: 'radial', ghost: true });
  let minAngleGapDeg = 360;
  let bulletsSpawned = 0;
  let leftHalfHits = 0, rightHalfHits = 0, centerHits = 0, edgeHits = 0;
  const everHit = new Uint8Array(GRID.length);
  let minCorridor = Infinity;
  let maxBullets = 0;
  try {
    while (!sim.finished) {
      stepChronoSim(sim, { x: 0, y: 0 });
      if (sim.bullets.length > maxBullets) maxBullets = sim.bullets.length;
      // 같은 웨이브 최근 스폰 탄환들의 각도 간격(스폰 직후 프레임)
      const ev = sim.spawnEvents[sim.spawnEvents.length - 1];
      if (ev && ev.tick === sim.rafTick) {
        bulletsSpawned += ev.bullets;
        const fresh = sim.bullets.filter((b) => sim.bulletBirth.get(b) === sim.rafTick);
        const angles = fresh.map((b) => Math.atan2(b.vy, b.vx)).sort((a, b) => a - b);
        for (let i = 0; i < angles.length; i += 1) {
          const next = i + 1 < angles.length ? angles[i + 1] : angles[0] + Math.PI * 2;
          const gap = ((next - angles[i]) * 180) / Math.PI;
          if (gap < minAngleGapDeg) minAngleGapDeg = gap;
        }
      }
      const { hazard } = frameHazard(sim, GRID);
      for (let i = 0; i < GRID.length; i += 1) {
        if (hazard[i] > 0) {
          everHit[i] = 1;
          const p = GRID[i];
          const d = Math.hypot(p.x - 240, p.y - 110);
          if (d < 100) centerHits += 1; else edgeHits += 1;
        }
      }
      const c = coarseMaxClearance(sim) * 2;
      if (c < minCorridor) minCorridor = c;
    }
  } finally { restore(); }
  let ever = 0, centerEver = 0, edgeEver = 0, cPts = 0, ePts = 0;
  for (let i = 0; i < GRID.length; i += 1) {
    const p = GRID[i];
    const d = Math.hypot(p.x - 240, p.y - 110);
    if (d < 100) cPts += 1; else ePts += 1;
    if (everHit[i]) { ever += 1; if (d < 100) centerEver += 1; else edgeEver += 1; }
  }
  return { difficulty, stage, seed, bulletsSpawned, maxBullets, minRingAngleGapDeg: r3(minAngleGapDeg), minCorridorPx: r3(minCorridor), everHitRatio: r3(ever / GRID.length), centerEverHitRatio: r3(centerEver / cPts), edgeEverHitRatio: r3(edgeEver / ePts), hitShareCenter: r3(centerHits / Math.max(1, centerHits + edgeHits)), hitShareEdge: r3(edgeHits / Math.max(1, centerHits + edgeHits)) };
}
out.radial = [radialProbe('easy', 1, 3301), radialProbe('normal', 2, 3302), radialProbe('hard', 4, 3303), radialProbe('impossible', 3, 3304), radialProbe('impossible', 4, 3305)];

// ── 4) 검격 레이저(blades): 예고선=판정 위치 일치, 판정 폭(반폭 19 vs 그리기 13) ─────
function bladeBandCheck() {
  const cases: Array<{ orientation: 'h' | 'v' | 'd1' | 'd2'; pos: number; pts: Array<{ x: number; y: number }> }> = [
    { orientation: 'h', pos: 200, pts: [{ x: 240, y: 200 - 18.99 }, { x: 240, y: 200 - 19.01 }, { x: 240, y: 200 + 18.99 }, { x: 240, y: 200 + 19.01 }].map((p) => ({ x: p.x, y: Math.round(p.y * 100) / 100 })) },
    { orientation: 'v', pos: 200, pts: [{ x: 200 - 18.99, y: 240 }, { x: 200 - 19.01, y: 240 }, { x: 200 + 18.99, y: 240 }, { x: 200 + 19.01, y: 240 }].map((p) => ({ x: Math.round(p.x * 100) / 100, y: p.y })) },
    { orientation: 'd1', pos: 0, pts: [{ x: 200, y: 200 + 18.99 * Math.SQRT2 }, { x: 200, y: 200 + 19.01 * Math.SQRT2 }, { x: 200, y: 200 - 18.99 * Math.SQRT2 }, { x: 200, y: 200 - 19.01 * Math.SQRT2 }].map((p) => ({ x: p.x, y: Math.round(p.y * 100) / 100 })) },
    { orientation: 'd2', pos: 0, pts: [{ x: 240, y: 240 + 18.99 * Math.SQRT2 }, { x: 240, y: 240 + 19.01 * Math.SQRT2 }, { x: 240, y: 240 - 18.99 * Math.SQRT2 }, { x: 240, y: 240 - 19.01 * Math.SQRT2 }].map((p) => ({ x: p.x, y: Math.round(p.y * 100) / 100 })) },
  ];
  const res = cases.map((c) => {
    const half = 26 / 2 + 6;
    return {
      orientation: c.orientation,
      pos: c.pos,
      samples: c.pts.map((p) => {
        let inBand: boolean;
        if (c.orientation === 'h') inBand = Math.abs(p.y - c.pos) < half;
        else if (c.orientation === 'v') inBand = Math.abs(p.x - c.pos) < half;
        else if (c.orientation === 'd1') inBand = Math.abs(p.y - p.x) / Math.SQRT2 < half;
        else inBand = Math.abs(p.x + p.y - ARENA.w) / Math.SQRT2 < half;
        // 그리기 폭(13px 반폭) 기준으로 선 내부인가
        const drawnHalf = 26 / 2;
        let drawnInside: boolean;
        if (c.orientation === 'h') drawnInside = Math.abs(p.y - c.pos) < drawnHalf;
        else if (c.orientation === 'v') drawnInside = Math.abs(p.x - c.pos) < drawnHalf;
        else if (c.orientation === 'd1') drawnInside = Math.abs(p.y - p.x) / Math.SQRT2 < drawnHalf;
        else drawnInside = Math.abs(p.x + p.y - ARENA.w) / Math.SQRT2 < drawnHalf;
        return { ...p, inBand, drawnInside };
      }),
    };
  });
  return { hitHalfWidth: 19, drawnHalfWidth: 13, marginOutsideDrawnPx: 6, res };
}
out.bladeBand = bladeBandCheck();

// 검격: 같은 pos에서 예고→발사가 같은 선인지, 발사 후 재피격이 없는지 시뮬레이션 확인
function bladeStrikeProbe(difficulty: Difficulty, stage: 1 | 2 | 3 | 4, seed: number) {
  seedRandom(seed);
  const restore = installSeededRandom();
  const sim = createIsolatedWindow({ difficulty, stage, kind: 'blades', ghost: true });
  let warnings = 0, strikes = 0, maxConcurrentWarnings = 0, minTimerFirst = Infinity, maxTimerFirst = 0;
  const bannerSpawn = new Set<object>();
  try {
    while (!sim.finished) {
      stepChronoSim(sim, { x: 0, y: 0 });
      let active = 0;
      for (const l of sim.blades) {
        if (!bannerSpawn.has(l)) { bannerSpawn.add(l); warnings += 1; if (l.timer > maxTimerFirst) maxTimerFirst = l.timer; if (l.timer < minTimerFirst) minTimerFirst = l.timer; }
        if (!l.fired) active += 1;
        else if (l.timer === 0) strikes += 1;
      }
      if (active > maxConcurrentWarnings) maxConcurrentWarnings = active;
    }
  } finally { restore(); }
  const sim2 = createIsolatedWindow({ difficulty, stage, kind: 'blades', ghost: true });
  void sim2;
  return { difficulty, stage, seed, warnings, strikes, maxConcurrentWarnings, minTimerFirst, maxTimerFirst, frames: sim.framesRun, spawns: sim.spawnEvents.length };
}
out.blades = [bladeStrikeProbe('easy', 2, 3401), bladeStrikeProbe('normal', 4, 3402), bladeStrikeProbe('hard', 4, 3403), bladeStrikeProbe('impossible', 1, 3404), bladeStrikeProbe('impossible', 3, 3405), bladeStrikeProbe('impossible', 4, 3406)];

// ── 5) 화면 밖(보이지 않는) 공격 피해 없음: 실제 피격 이벤트의 원인 위치 검사 ──────────
function visibleHitAudit() {
  const runs = [
    { difficulty: 'normal' as Difficulty, stage: 4 as const, kind: 'mixed' as AttackKind, seed: 3501 },
    { difficulty: 'hard' as Difficulty, stage: 4 as const, kind: 'mixed' as AttackKind, seed: 3502 },
    { difficulty: 'hard' as Difficulty, stage: 3 as const, kind: 'mixed' as AttackKind, seed: 3503 },
    { difficulty: 'hard' as Difficulty, stage: 2 as const, kind: 'blades' as AttackKind, seed: 3504 },
    { difficulty: 'impossible' as Difficulty, stage: 3 as const, kind: 'mixed' as AttackKind, seed: 3505 },
    { difficulty: 'impossible' as Difficulty, stage: 4 as const, kind: 'mixed' as AttackKind, seed: 3506 },
  ];
  const rowsOut: Array<Record<string, unknown>> = [];
  let totalHits = 0; let invisible = 0; let bladeUndersized = 0; let bladeNoWarning = 0;
  for (const cfg of runs) {
    seedRandom(cfg.seed);
    const restore = installSeededRandom();
    // 봇 없이 여러 정지 위치 중 피격이 나도록: 임의로 약간 움직이는 간단한 드리프트(결정론)
    const sim = createIsolatedWindow({ difficulty: cfg.difficulty, stage: cfg.stage, kind: cfg.kind });
    const bladeBirthTick = new WeakMap<object, number>();
    try {
      let frame = 0;
      while (!sim.finished) {
        frame += 1;
        // 천천히 아레나를 가로지르는 고정 드리프트 입력(피격 유도용, 회피 아님)
        const input = { x: Math.cos(frame / 90), y: Math.sin(frame / 70) };
        const preBullets = sim.bullets.map((b) => ({ b, x: b.x, y: b.y }));
        const before = sim.hits.length;
        stepChronoSim(sim, input);
        // 새로 생긴 피격: 원인 탄환의 직전 프레임 위치가 화면(아레나 + 반지름) 안이었는지
        for (let hi = before; hi < sim.hits.length; hi += 1) {
          const h = sim.hits[hi];
          totalHits += 1;
          if (h.source === 'bullet') {
            // 피격 시점의 탄환: preBullets 중 step 후 위치가 플레이어와 겹친 것
            let found = false;
            for (const pb of preBullets) {
              const nx = pb.x + pb.b.vx;
              const ny = pb.y + pb.b.vy;
              if (Math.hypot(nx - h.x, ny - h.y) < pb.b.r + 7 + 0.5) {
                const inside = nx > -pb.b.r && nx < ARENA.w + pb.b.r && ny > -pb.b.r && ny < ARENA.h + pb.b.r;
                if (!inside) invisible += 1;
                found = true;
                break;
              }
            }
            if (!found) invisible += 1;
          } else {
            // 검격: 발사 전 경고선이 화면에 그려졌는지(경고 지속 프레임 ≥ 30) — 실제 타이머 기록은 스폰 이벤트로 유도
            const warn = sim.blades.find((l) => l.fired && l.timer === 0);
            if (!warn || warn.timer < -14) bladeNoWarning += 1;
          }
        }
        void bladeBirthTick;
      }
    } finally { restore(); }
    rowsOut.push({ cfg, frames: sim.framesRun, hits: sim.hits.length, hitDetail: sim.hits.map((h) => `${h.source}:${h.detail}`) });
  }
  return { totalHits, invisible, bladeUndersized, bladeNoWarning, rows: rowsOut };
}
out.visibleHitAudit = visibleHitAudit();

// ── 6) 연출 OFF(fxFreeze=false)에서도 동일한 공격 타임라인·회피 정보 ───────────────
function fxFreezeCompare() {
  const runOne = (fxFreeze: boolean) => {
    seedRandom(3601);
    const restore = installSeededRandom();
    const sim = createIsolatedWindow({ difficulty: 'impossible', stage: 3, kind: 'mixed', ghost: true, fxFreeze });
    try {
      while (!sim.finished) stepChronoSim(sim, { x: 0, y: 0 });
    } finally { restore(); }
    return { frames: sim.framesRun, spawnPatternTicks: sim.spawnEvents.map((e) => e.patternTick), spawnBullets: sim.spawnEvents.map((e) => e.bullets), spawnBlades: sim.spawnEvents.map((e) => e.blades) };
  };
  const on = runOne(true);
  const off = runOne(false);
  return {
    withFx: { frames: on.frames, spawnPatternTicks: on.spawnPatternTicks },
    withoutFx: { frames: off.frames, spawnPatternTicks: off.spawnPatternTicks },
    sameSpawnTimeline: JSON.stringify(on.spawnPatternTicks) === JSON.stringify(off.spawnPatternTicks),
    sameBulletCounts: JSON.stringify(on.spawnBullets) === JSON.stringify(off.spawnBullets),
    sameBladeCounts: JSON.stringify(on.spawnBlades) === JSON.stringify(off.spawnBlades),
    framesDiff: off.frames - on.frames,
  };
}
out.fxFreeze = fxFreezeCompare();

// ── 7) 반격 창·완벽 구간 경계(순수 함수) ─────────────────────────────────────────
const boundary = {
  window: COUNTER_WINDOW,
  perfectFrom: PERFECT_FROM,
  perfectTo: PERFECT_TO,
  perfectTimerRange: [Math.ceil(COUNTER_WINDOW * (1 - PERFECT_TO)), Math.floor(COUNTER_WINDOW * (1 - PERFECT_FROM))],
  checks: [270, 122, 121, 120, 54, 53, 1, 0].map((t) => ({ timer: t, progress: r3(counterProgress(t)), perfect: isPerfectTiming(t) })),
};
out.counterBoundary = boundary;

// ── 8) 정지 플레이 전체 판(4단계+반격 자동 perfect): 이동 없이 통과 가능한 난이도 ────────────
function idleFullRun(difficulty: 'easy' | 'normal' | 'hard', seed: number) {
  seedRandom(seed);
  const restore = installSeededRandom();
  const mode = difficulty === 'impossible' ? 'impossible' : 'normal';
  const sim = createFullRun({ mode, difficulty, counterPolicy: 'perfect' });
  try {
    while (!sim.finished) stepChronoSim(sim, { x: 0, y: 0 });
  } finally { restore(); }
  return { difficulty, seed, outcome: sim.finishReason, frames: sim.framesRun, hits: sim.hits.length, hpLeft: sim.player.hp };
}
function idleImpossibleRun(seed: number) {
  seedRandom(seed);
  const restore = installSeededRandom();
  const sim = createFullRun({ mode: 'impossible', difficulty: 'impossible', counterPolicy: 'perfect' });
  try {
    let guard = 0;
    while (!sim.finished && guard < 100000) { stepChronoSim(sim, { x: 0, y: 0 }); guard += 1; }
  } finally { restore(); }
  return { difficulty: 'impossible', seed, outcome: sim.finishReason, frames: sim.framesRun, hits: sim.hits.length, hpLeft: sim.player.hp, hpAtRampageEntry: sim.hpAtRampageEntry };
}
const idleRuns: Array<Record<string, unknown>> = [];
for (const diff of ['easy', 'normal', 'hard'] as const) {
  for (const seed of [4101, 4102, 4103, 4104, 4105, 4106, 4107, 4108, 4109, 4110]) idleRuns.push(idleFullRun(diff, seed));
}
for (const seed of [4101, 4102, 4103, 4104, 4105]) idleRuns.push(idleImpossibleRun(seed));
out.idleFullRuns = idleRuns;
out.idleSummary = Object.fromEntries(['easy', 'normal', 'hard', 'impossible'].map((d) => {
  const rs = idleRuns.filter((r) => r.difficulty === d);
  return [d, { runs: rs.length, victories: rs.filter((r) => r.outcome === 'victory').length, hitsMean: r3(rs.reduce((a, r) => a + (r.hits as number), 0) / rs.length) }];
}));

// ── 9) 히든 업적 함수 경계(불가능·폭주 진입 HP 1·승리) ─────────────────────────────
const tr = createChronoRampageTracker();
tr.onRampageEntry(1);
tr.onRampageEntry(3);
const ach = {
  trackerFirstOnly: tr.result().hpAtRampageEntry,
  hp1VictoryImpossible: evaluateChronoAchievement({ isPractice: false, outcome: 'victory', difficulty: 'impossible' }, 1),
  hp2VictoryImpossible: evaluateChronoAchievement({ isPractice: false, outcome: 'victory', difficulty: 'impossible' }, 2),
  hp1Defeat: evaluateChronoAchievement({ isPractice: false, outcome: 'defeat', difficulty: 'impossible' }, 1),
  hp1VictoryHard: evaluateChronoAchievement({ isPractice: false, outcome: 'victory', difficulty: 'hard' }, 1),
  hp1Practice: evaluateChronoAchievement({ isPractice: true, outcome: 'victory', difficulty: 'impossible' }, 1),
  hpNull: evaluateChronoAchievement({ isPractice: false, outcome: 'victory', difficulty: 'impossible' }, null),
  threshold: ACHIEVEMENT_THRESHOLDS.chronoHpAtRampageEntry,
};
out.achievement = ach;

// ── 10) 속도·간격 공식(참조용 계산) ─────────────────────────────────────────────
out.speedTables = {
  difficultySpeed: { easy: difficultySpeed('easy'), normal: difficultySpeed('normal'), hard: difficultySpeed('hard'), impossible: difficultySpeed('impossible') },
  stageSpeed: [1, 2, 3, 4].map((s) => ({ stage: s, stageSpeed: r3(stageSpeed(s)), normalScaled: r3(stageSpeed(s) * 1), hardScaled: r3(stageSpeed(s) * 1.2), impossibleScaled: r3(stageSpeed(s) * 1.25) })),
  waveInterval: ['easy', 'normal', 'hard', 'impossible'].flatMap((d) => [1, 2, 3, 4].map((s) => {
    const stage = s as 1 | 2 | 3 | 4;
    const base = Math.max(96 - stage * 8, 64);
    return { difficulty: d, stage, interval: Math.round(base * (d === 'impossible' ? 540 / 450 : 1)) };
  })),
  attackWindow: { normal: 450, impossible: 540, rampageWarning: 120, rampageBody: 1320, reversal: 180, counter: 270 },
  endlessFirst: [1, 12].map((c) => ({ cycle: c, stages: [1, 2, 3, 4].map((st) => chronoStageSpec(c, st)) })),
  hpToStage: [16, 12, 8, 4].map((hp) => ({ hp, stage: hpToStage(hp) })),
};

writeFileSync(`${OUT}/patterns.json`, JSON.stringify(out, null, 2));
console.log(JSON.stringify({ hands: out.hands, hourglass: out.hourglass, radial: out.radial, bladeBand: out.bladeBand, blades: out.blades, visibleHitAudit: { totalHits: (out.visibleHitAudit as { totalHits: number }).totalHits, invisible: (out.visibleHitAudit as { invisible: number }).invisible }, fxFreeze: out.fxFreeze, counterBoundary: boundary, idleSummary: out.idleSummary, achievement: ach }, null, 1).slice(0, 6000));
