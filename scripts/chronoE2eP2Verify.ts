/**
 * CMD-20261225-015 P2 보강 검증:
 *  - (a) 정지 플레이(idle, 자동 완벽 반격) 전체 판 통과율 — 시드 확대
 *  - (b) 반격 후 900ms 대기 구간의 잔여 스폰(전환 스필) — 난이도별·프레임 수(60fps 54f / 30fps 27f)
 *  - (c) 고정 안전지대 4px 격자 재확인(불가능 3·4단계, 시드 9101)
 * 출력: docs/data/chrono-e2e-cmd015/p2/verify.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import type { AttackKind, Difficulty } from '../src/game/types';
import { createFullRun, createIsolatedWindow, stepChronoSim, seedRandom, installSeededRandom, BOSS_MAX_HP, type ChronoSim } from './chronoE2eHarness';
import { hpToStage } from '../src/game/types';
import { frameHazard, buildGrid } from './chronoE2eMetrics';
import { chooseInput, type BotCfg } from './chronoE2eBot';

const OUT = 'docs/data/chrono-e2e-cmd015/p2';
mkdirSync(OUT, { recursive: true });
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const BOT: BotCfg = { kind: 'lookahead', reaction: 0, horizon: 18, beam: 14, cap: 24, wallWeight: 0.5 };

// (a) idle full runs
function idleRun(difficulty: Difficulty, seed: number) {
  seedRandom(seed);
  const restore = installSeededRandom();
  const sim = createFullRun({ mode: difficulty === 'impossible' ? 'impossible' : 'normal', difficulty, counterPolicy: 'perfect' });
  try {
    let guard = 0;
    while (!sim.finished && guard < 100000) { stepChronoSim(sim, { x: 0, y: 0 }); guard += 1; }
  } finally { restore(); }
  return { difficulty, seed, outcome: sim.finishReason, frames: sim.framesRun, hits: sim.hits.length, hpLeft: sim.player.hp };
}
const idleByDiff: Record<string, { runs: number; victories: number; winRate: number; hitsMean: number; hitSources: Record<string, number>; losses: number }> = {};
for (const diff of ['easy', 'normal', 'hard', 'impossible'] as Difficulty[]) {
  const n = diff === 'impossible' ? 20 : 30;
  const runs = Array.from({ length: n }, (_, i) => idleRun(diff, 8100 + i * 37));
  const wins = runs.filter((r) => r.outcome === 'victory');
  idleByDiff[diff] = { runs: n, victories: wins.length, winRate: r3(wins.length / n), hitsMean: r3(runs.reduce((a, r) => a + r.hits, 0) / n), hitSources: {}, losses: n - wins.length };
}
// idle ~ hit source breakdown via one run details
function idleDetail(difficulty: Difficulty, seed: number) {
  seedRandom(seed);
  const restore = installSeededRandom();
  const sim = createFullRun({ mode: difficulty === 'impossible' ? 'impossible' : 'normal', difficulty, counterPolicy: 'perfect' });
  try { while (!sim.finished) stepChronoSim(sim, { x: 0, y: 0 }); } finally { restore(); }
  const src: Record<string, number> = {};
  for (const h of sim.hits) src[h.source === 'blade' ? `blade:${h.detail.split(':')[0]}` : `bullet:${h.detail}`] = (src[h.source === 'blade' ? `blade:${h.detail.split(':')[0]}` : `bullet:${h.detail}`] ?? 0) + 1;
  return { outcome: sim.finishReason, hits: src, hitTicks: sim.hits.map((h) => `t${h.tick}:${h.source}:${h.detail}`) };
}
const idleSamples: Record<string, unknown> = {
  easy_win: idleDetail('easy', 8102), normal_win: idleDetail('normal', 8105), hard_win: idleDetail('hard', 8101),
};

// (b) 전환 스필: 반격 후 900ms 대기(예약 공격) 동안 patternTick이 이어져 옛 공격 종류로 스폰되는지
function spillProbe(difficulty: Difficulty, seed: number, waitFrames: number) {
  seedRandom(seed);
  const restore = installSeededRandom();
  const sim: ChronoSim = createFullRun({ mode: difficulty === 'impossible' ? 'impossible' : 'normal', difficulty, counterPolicy: 'perfect', waitFrames });
  const spills: Array<Record<string, unknown>> = [];
  const hitsDuringWait: string[] = [];
  let prevSpawns = 0;
  let prevHits = 0;
  try {
    let guard = 0;
    while (!sim.finished && guard < 50000) {
      const duringWaitBefore = sim.pendingKind !== null;
      const bossHitsBefore = sim.bossHits;
      const stageBefore = hpToStage(Math.max(BOSS_MAX_HP - bossHitsBefore * 4, 1));
      stepChronoSim(sim, chooseInput(sim, BOT));
      if (duringWaitBefore && sim.bullets.length >= 0) {
        while (prevSpawns < sim.spawnEvents.length) {
          const ev = sim.spawnEvents[prevSpawns];
          if (duringWaitBefore) spills.push({ tick: ev.tick, patternTick: ev.patternTick, kind: ev.kind, stage: ev.stage, bullets: ev.bullets, blades: ev.blades, afterCounterBossHits: bossHitsBefore, fromStage: stageBefore });
          prevSpawns += 1;
        }
      } else {
        prevSpawns = sim.spawnEvents.length;
      }
      while (prevHits < sim.hits.length) {
        const h = sim.hits[prevHits];
        if (h.duringPendingWait) hitsDuringWait.push(`t${h.tick}:${h.source}:${h.detail}`);
        prevHits += 1;
      }
      guard += 1;
    }
  } finally { restore(); }
  // 스폰 프레임에서의 대기 여부를 정확히 세려면 위 루프로 충분(스폰이 대기 프레임에 발생 → duringWaitBefore true)
  return { difficulty, seed, waitFrames, outcome: sim.finishReason, spills, hitsDuringWait, spawnCount: sim.spawnEvents.length };
}
const spill: Record<string, unknown> = {};
for (const diff of ['easy', 'normal', 'hard', 'impossible'] as Difficulty[]) {
  spill[`${diff}_w54`] = spillProbe(diff, 8201, 54);
  spill[`${diff}_w27`] = spillProbe(diff, 8201, 27);
  spill[`${diff}_w0`] = spillProbe(diff, 8201, 0);
}
// spill 상세: 대기 중 스폰된 웨이브의 탄환이 다음 단계 시작 후에도 남아 있는지(스폰 후 다음 startBossTurn에서 bullets 비움 없음)
function spillCarry(difficulty: Difficulty, seed: number) {
  seedRandom(seed);
  const restore = installSeededRandom();
  const sim = createFullRun({ mode: difficulty === 'impossible' ? 'impossible' : 'normal', difficulty, counterPolicy: 'perfect', waitFrames: 54 });
  const events: Array<Record<string, unknown>> = [];
  let prevStage: number | null = null;
  let prevBossHits = 0;
  let prevBullets = 0;
  try {
    let guard = 0;
    while (!sim.finished && guard < 50000 && events.length < 6) {
      const wasWait = sim.pendingKind !== null;
      const beforeSpawns = sim.spawnEvents.length;
      stepChronoSim(sim, chooseInput(sim, BOT));
      if (wasWait && sim.spawnEvents.length > beforeSpawns) {
        const ev = sim.spawnEvents[sim.spawnEvents.length - 1];
        events.push({ spillTick: ev.tick, spillPt: ev.patternTick, kind: ev.kind, bulletsAtSpawn: sim.bullets.length, stageNow: hpToStage(Math.max(BOSS_MAX_HP - sim.bossHits * 4, 1)), bossHits: sim.bossHits });
      }
      // 시작된 직후(대기 종료) 상태
      if (events.length > 0 && sim.pendingKind === null && events[events.length - 1].bulletsAtStageStart === undefined && sim.patternTick <= 3) {
        events[events.length - 1].bulletsAtStageStart = sim.bullets.length;
        events[events.length - 1].stageStartPt = sim.patternTick;
        events[events.length - 1].attackKindAtStageStart = sim.attackKind;
      }
      prevStage = sim.stageNo; prevBossHits = sim.bossHits; prevBullets = sim.bullets.length;
      guard += 1;
    }
  } finally { restore(); }
  void prevStage; void prevBossHits; void prevBullets;
  return events;
}
const spillCarryOut: Record<string, unknown> = {};
for (const diff of ['easy', 'normal', 'hard', 'impossible'] as Difficulty[]) spillCarryOut[diff] = spillCarry(diff, 8201);

// (c) 고정 안전지대 4px 격자 재확인
function fixedSafeFine(difficulty: Difficulty, stage: 1 | 2 | 3 | 4, kind: AttackKind, seed: number) {
  seedRandom(seed);
  const restore = installSeededRandom();
  const sim = createIsolatedWindow({ difficulty, stage, kind, ghost: true });
  const grid = buildGrid(4);
  const safe = new Uint8Array(grid.length).fill(1);
  try {
    while (!sim.finished) {
      stepChronoSim(sim, { x: 0, y: 0 });
      const { hazard } = frameHazard(sim, grid);
      for (let i = 0; i < grid.length; i += 1) if (hazard[i] > 0) safe[i] = 0;
    }
  } finally { restore(); }
  let count = 0;
  const samples: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < grid.length; i += 1) if (safe[i]) { count += 1; if (samples.length < 10) samples.push(grid[i]); }
  return { difficulty, stage, kind, seed, gridStep: 4, gridPoints: grid.length, fixedSafePoints: count, ratio: r3(count / grid.length), samples };
}
const fine = [
  fixedSafeFine('impossible', 3, 'mixed', 9101),
  fixedSafeFine('impossible', 4, 'mixed', 9101),
  fixedSafeFine('hard', 4, 'mixed', 9101),
  fixedSafeFine('normal', 4, 'mixed', 9101),
  fixedSafeFine('easy', 1, 'hands', 9101),
];

writeFileSync(`${OUT}/verify.json`, JSON.stringify({ idleByDiff, idleSamples, spill, spillCarry: spillCarryOut, fixedSafeFine: fine }, null, 2));
console.log('idleByDiff', JSON.stringify(idleByDiff));
console.log('idleSamples', JSON.stringify(idleSamples).slice(0, 800));
for (const k of Object.keys(spill)) { const v = spill[k] as { spills: unknown[]; hitsDuringWait: string[]; spawnCount: number; outcome: string }; console.log('spill', k, 'count', v.spills.length, JSON.stringify(v.spills), 'hitsDuringWait', v.hitsDuringWait.length, 'outcome', v.outcome, 'spawns', v.spawnCount); }
console.log('spillCarry', JSON.stringify(spillCarryOut));
console.log('fine', JSON.stringify(fine.map((f) => ({ d: f.difficulty, s: f.stage, k: f.kind, pts: f.fixedSafePoints, ratio: f.ratio, samples: f.samples.slice(0, 3) }))));
