/**
 * CMD-20261225-018 P2 보강 검증 (크로노 CMD-015 verify와 같은 항목):
 *  (a) 정지 플레이(입력 0 + 자동 완벽 반격) 전체 판 클리어 비율 — 난이도별 30시드(불가능 20)
 *  (b) 반격 후 전환 대기 동안의 잔존 스폰(전환 스필) — 대기 프레임 54/27/0 · 무한모드 advanceEndless 포함
 *  (c) 고정 안전지대 4px 격자(12,996점) 재확인
 *  (d) 전체 판 자동 회피(봇 lookahead) 자연 플레이 표본
 * 출력: docs/data/gearknight-e2e-cmd018/p2/verify.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import type { Difficulty } from '../src/game/types';
import {
  createFullRun,
  createIsolatedWindow,
  stepGearSim,
  seedRandom,
  installSeededRandom,
  clockMs,
  type GearSim,
} from './gearE2eHarness';
import { frameHazard, buildGrid, runStatic } from './gearE2eMetrics';
import { chooseInput, BOT_BASE } from './gearE2eBot';

const OUT = 'docs/data/gearknight-e2e-cmd018/p2';
mkdirSync(OUT, { recursive: true });
const r3 = (v: number) => Math.round(v * 1000) / 1000;

// (a) 정지 전체 판
function idleRun(difficulty: Difficulty, seed: number) {
  seedRandom(seed);
  const restore = installSeededRandom();
  const mode = difficulty === 'impossible' ? 'impossible' : 'normal';
  const sim = createFullRun({ mode, difficulty, counterPolicy: 'perfect' });
  try {
    let g = 0;
    while (!sim.finished && g < 100000) { stepGearSim(sim, { x: 0, y: 0 }); g += 1; }
  } finally { restore(); }
  const src: Record<string, number> = {};
  for (const h of sim.hits) {
    const key = h.source === 'thrown' || h.source === 'chainShot' ? 'gear' : h.source;
    src[key] = (src[key] ?? 0) + 1;
  }
  return { difficulty, seed, outcome: sim.finishReason, frames: sim.framesRun, sec: r3(clockMs(sim) / 1000), hits: sim.hits.length, hpLeft: sim.player.hp, counters: sim.counters.length, hitSources: src };
}
const idleByDiff: Record<string, { runs: number; victories: number; winRate: number; hitsMean: number; hitSources: Record<string, number>; losses: number; sample: unknown[] }> = {};
for (const diff of ['easy', 'normal', 'hard', 'impossible'] as Difficulty[]) {
  const n = diff === 'impossible' ? 20 : 30;
  const runs = Array.from({ length: n }, (_, i) => idleRun(diff, 8100 + i * 37));
  const wins = runs.filter((r) => r.outcome === 'victory');
  const src: Record<string, number> = {};
  for (const r of runs) for (const [k, v] of Object.entries(r.hitSources)) src[k] = (src[k] ?? 0) + v;
  idleByDiff[diff] = {
    runs: n, victories: wins.length, winRate: r3(wins.length / n),
    hitsMean: r3(runs.reduce((a, r) => a + r.hits, 0) / n), hitSources: src, losses: n - wins.length,
    sample: runs.slice(0, 6),
  };
  console.log('idle', diff, JSON.stringify({ runs: n, wins: wins.length, rate: r3(wins.length / n), hitsMean: idleByDiff[diff].hitsMean, src }));
}

// (b) 전환 스필: 반격 후 900ms 대기(전환 상태) 동안 스폰·잔존 0 확인
function spillProbe(difficulty: Difficulty, seed: number, waitFrames: number) {
  seedRandom(seed);
  const restore = installSeededRandom();
  const mode = difficulty === 'impossible' ? 'impossible' : 'normal';
  const sim: GearSim = createFullRun({ mode, difficulty, counterPolicy: 'perfect', waitFrames });
  const rows: Array<Record<string, unknown>> = [];
  let transitioningFrames = 0;
  let pendingFrames = 0;
  const unitsAtFire: number[] = [];
  let maxUnitsDuringTransition = 0;
  let spawnsDuringTransition = 0;
  let hitsDuringTransition = 0;
  let bulletsAtTransitionStart = 0;
  let unitsAtStageStart: number[] = [];
  let prevSpawns = 0;
  let prevHits = 0;
  let wasTransition = false;
  let transitionStartTick = 0;
  try {
    let guard = 0;
    while (!sim.finished && guard < 60000) {
      const beforeOverlay = sim.overlay;
      const wasPending = sim.pending !== null;
      stepGearSim(sim, chooseInput(sim, BOT_BASE(0)));
      const inTransitionNow = wasPending && beforeOverlay === 'transition';
      const stillPending = sim.overlay === 'transition' && sim.pending !== null;
      if (inTransitionNow) transitioningFrames += 1;
      if (stillPending) {
        pendingFrames += 1;
        if (transitioningFrames === 1 || transitionStartTick === 0) transitionStartTick = sim.rafTick;
        const units = sim.gk.thrown.length + sim.gk.rotors.length + sim.gk.slashes.length + sim.gk.chainGears.length;
        if (units > maxUnitsDuringTransition) maxUnitsDuringTransition = units;
      } else if (wasPending && beforeOverlay === 'transition') {
        unitsAtFire.push(sim.gk.thrown.length + sim.gk.rotors.length + sim.gk.slashes.length + sim.gk.chainGears.length);
      }
      // 새 스폰이 전환 대기 중 발생했는지
      while (prevSpawns < sim.spawnEvents.length) {
        const ev = sim.spawnEvents[prevSpawns];
        if (inTransitionNow && ev.type !== 'start') spawnsDuringTransition += 1;
        if (ev.type === 'start' && wasPending) {
          unitsAtStageStart.push(sim.gk.thrown.length + sim.gk.rotors.length + sim.gk.slashes.length + sim.gk.chainGears.length);
        }
        prevSpawns += 1;
      }
      while (prevHits < sim.hits.length) {
        if (inTransitionNow || sim.hits[prevHits].duringTransition) hitsDuringTransition += 1;
        prevHits += 1;
      }
      if (wasPending && beforeOverlay === 'transition' && sim.overlay === 'bossTurn') {
        rows.push({ transitionStartTick, endedTick: sim.rafTick, waited: sim.rafTick - transitionStartTick, firstAction: 'startBossTurn', unitsNow: sim.gk.thrown.length });
      }
      wasTransition = beforeOverlay === 'transition';
      void wasTransition;
      guard += 1;
    }
  } finally { restore(); }
  return { difficulty, seed, waitFrames, outcome: sim.finishReason, frames: sim.framesRun, counters: sim.counters.length, transitions: sim.transitions.length, transitioningFrames, pendingFrames, maxUnitsDuringTransition, unitsAtFire, spawnsDuringTransition, hitsDuringTransition, unitsAtStageStart, rows, spawnCountTotal: sim.spawnEvents.length };
}
const spill: Record<string, unknown> = {};
for (const diff of ['easy', 'normal', 'hard', 'impossible'] as Difficulty[]) {
  spill[`${diff}_w54`] = spillProbe(diff, 8201, 54);
  spill[`${diff}_w27`] = spillProbe(diff, 8201, 27);
  spill[`${diff}_w0`] = spillProbe(diff, 8201, 0);
}
// 무한모드 전환(advanceEndless) 중 상태
function endlessTransitionProbe(seed: number) {
  seedRandom(seed);
  const restore = installSeededRandom();
  const sim = createFullRun({ mode: 'endless', difficulty: 'impossible', ghost: true });
  let transitionFrames = 0;
  let maxUnits = 0;
  let spawnDuring = 0;
  let prevSpawns = 0;
  const events: Array<Record<string, unknown>> = [];
  let prevStage = 1; let prevCycle = 1;
  try {
    let guard = 0;
    while (!sim.finished && guard < 5000) {
      const beforeOverlay = sim.overlay;
      const beforePending = sim.pending !== null;
      stepGearSim(sim, { x: 0, y: 0 });
      if (sim.overlay === 'transition') {
        transitionFrames += 1;
        const units = sim.gk.thrown.length + sim.gk.rotors.length + sim.gk.slashes.length + sim.gk.chainGears.length;
        if (units > maxUnits) maxUnits = units;
      }
      while (prevSpawns < sim.spawnEvents.length) {
        const ev = sim.spawnEvents[prevSpawns];
        if (ev.type !== 'start' && sim.overlay === 'transition') spawnDuring += 1;
        if (ev.type === 'start' && beforePending) {
          events.push({ tick: sim.rafTick, stage: sim.stageNo, cycle: sim.cycle, unitsAtStart: sim.gk.thrown.length, prevStage, prevCycle });
        }
        prevSpawns += 1;
      }
      if (sim.overlay === 'bossTurn') { prevStage = sim.stageNo; prevCycle = sim.cycle; }
      void beforeOverlay;
      guard += 1;
    }
  } finally { restore(); }
  return { seed, outcome: sim.finishReason, frames: sim.framesRun, transitionFrames, maxUnits, spawnDuring, events };
}
spill.endless = endlessTransitionProbe(8251);

// (c) 4px 고정 안전지대 재확인 (12,996점)
function fixedSafeFine(label: string, opts: { difficulty: Difficulty; stage: 1 | 2 | 3 | 4; sequence: Array<'throw' | 'rotor' | 'slash' | 'chain'>; rampage?: boolean; seed: number }) {
  const grid = buildGrid(4);
  const seedRandom0 = seedRandom;
  seedRandom0(opts.seed);
  const restore = installSeededRandom();
  let sim: GearSim;
  if (opts.rampage) {
    // runStatic의 rampage 경로를 쓰지 않고 직접 ghost 실행
    sim = createFullRun({ mode: 'impossible', difficulty: 'impossible', counterPolicy: 'perfect', ghost: true });
  } else {
    sim = createIsolatedWindow({ difficulty: opts.difficulty, stage: opts.stage, sequence: opts.sequence, ghost: true });
  }
  const safe = new Uint8Array(grid.length).fill(1);
  let frames = 0;
  let maxThreat = 0;
  try {
    if (opts.rampage) {
      // 불가능 4단계→폭주까지 전체 진행하며 폭주 구간만 집계
      let inRampage = false;
      let guard = 0;
      while (!sim.finished && guard < 20000) {
        stepGearSim(sim, { x: 0, y: 0 });
        guard += 1;
        if (sim.rampageActive) inRampage = true;
        if (inRampage && sim.overlay === 'bossTurn') {
          frames += 1;
          const { hazard } = frameHazard(sim, grid);
          let hc = 0;
          for (let i = 0; i < grid.length; i += 1) { if (hazard[i] > 0) { safe[i] = 0; hc += 1; } }
          if (hc / grid.length > maxThreat) maxThreat = hc / grid.length;
        }
        if (inRampage && !sim.rampageActive) break;
      }
    } else {
      while (!sim.finished) {
        stepGearSim(sim, { x: 0, y: 0 });
        frames += 1;
        const { hazard } = frameHazard(sim, grid);
        let hc = 0;
        for (let i = 0; i < grid.length; i += 1) { if (hazard[i] > 0) { safe[i] = 0; hc += 1; } }
        if (hc / grid.length > maxThreat) maxThreat = hc / grid.length;
      }
    }
  } finally { restore(); }
  let count = 0;
  const samples: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < grid.length; i += 1) if (safe[i]) { count += 1; if (samples.length < 10) samples.push(grid[i]); }
  return { label, ...opts, gridStep: 4, gridPoints: grid.length, frames, fixedSafePoints: count, ratio: r3(count / grid.length), maxThreat: r3(maxThreat), samples };
}
const fine = [
  fixedSafeFine('easy-s1-throw', { difficulty: 'easy', stage: 1, sequence: ['throw'], seed: 9101 }),
  fixedSafeFine('easy-s4-rotor+slash+chain', { difficulty: 'easy', stage: 4, sequence: ['rotor', 'slash', 'chain'], seed: 9101 }),
  fixedSafeFine('normal-s4-throw+slash+chain', { difficulty: 'normal', stage: 4, sequence: ['throw', 'slash', 'chain'], seed: 9101 }),
  fixedSafeFine('hard-s4-rotor+slash', { difficulty: 'hard', stage: 4, sequence: ['rotor', 'slash'], seed: 9101 }),
  fixedSafeFine('hard-s4-rotor+chain', { difficulty: 'hard', stage: 4, sequence: ['rotor', 'chain'], seed: 9101 }),
  fixedSafeFine('impossible-s2-all', { difficulty: 'impossible', stage: 2, sequence: ['throw', 'slash', 'chain'], seed: 9101 }),
  fixedSafeFine('impossible-s4-rotor+throw+chain', { difficulty: 'impossible', stage: 4, sequence: ['rotor', 'throw', 'chain'], seed: 9101 }),
  fixedSafeFine('impossible-rampage', { difficulty: 'impossible', stage: 4, sequence: [], rampage: true, seed: 9301 }),
];

// (d) 전체 판 자동 회피(봇) 자연 플레이 표본
function botFullRun(difficulty: Difficulty, seed: number, reaction: number) {
  seedRandom(seed);
  const restore = installSeededRandom();
  const mode = difficulty === 'impossible' ? 'impossible' : 'normal';
  const sim = createFullRun({ mode, difficulty, counterPolicy: 'perfect' });
  const bot = BOT_BASE(reaction);
  try {
    let guard = 0;
    while (!sim.finished && guard < 60000) {
      const input = sim.overlay === 'bossTurn' ? chooseInput(sim, bot) : { x: 0, y: 0 };
      stepGearSim(sim, input);
      guard += 1;
    }
  } finally { restore(); }
  return { difficulty, seed, reaction, outcome: sim.finishReason, frames: sim.framesRun, sec: r3(clockMs(sim) / 1000), hits: sim.hits.length, hpLeft: sim.player.hp, counters: sim.counters.length, countersPerfect: sim.counters.filter((c) => c.perfect).length, rotorInsideMs: sim.rotorInsideAtVictoryMs, rotorAch: sim.rotorAchievementEligible };
}
const botFull: Record<string, unknown[]> = {};
for (const diff of ['easy', 'normal', 'hard', 'impossible'] as Difficulty[]) {
  const seeds = diff === 'impossible' ? [5301, 5302, 5303, 5304, 5305, 5306] : [5401, 5402, 5403, 5404];
  botFull[diff] = seeds.map((s) => botFullRun(diff, s, 0));
  console.log('botFull', diff, JSON.stringify((botFull[diff] as Array<Record<string, unknown>>).map((r) => `${r.outcome}:${r.sec}s:hits${r.hits}:hp${r.hpLeft}`)));
}

writeFileSync(`${OUT}/verify.json`, JSON.stringify({ idleByDiff, spill, fixedSafeFine: fine, botFull }, null, 2));
console.log('idleByDiff', JSON.stringify(Object.fromEntries(Object.entries(idleByDiff).map(([k, v]) => [k, { runs: v.runs, wins: v.victories, rate: v.winRate, hitsMean: v.hitsMean }]))));
for (const k of Object.keys(spill)) {
  if (k === 'endless') { console.log('spill', k, JSON.stringify(spill[k])); continue; }
  const v = spill[k] as { transitioningFrames: number; pendingFrames: number; maxUnitsDuringTransition: number; unitsAtFire: number[]; spawnsDuringTransition: number; hitsDuringTransition: number; unitsAtStageStart: number[]; outcome: string };
  console.log('spill', k, 'transFrames', v.transitioningFrames, 'pendingFrames', v.pendingFrames, 'maxUnitsWhilePending', v.maxUnitsDuringTransition, 'unitsAtFire', JSON.stringify(v.unitsAtFire), 'spawns', v.spawnsDuringTransition, 'hits', v.hitsDuringTransition, 'outcome', v.outcome);
}
console.log('fine', JSON.stringify(fine.map((f) => ({ l: f.label, pts: f.fixedSafePoints, ratio: f.ratio, frames: f.frames, maxThreat: f.maxThreat, sample: f.samples.slice(0, 2) }))));
