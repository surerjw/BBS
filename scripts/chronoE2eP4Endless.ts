/**
 * CMD-20261225-015 P4 — 크로노 무한모드 장시간 검증(가속 시뮬레이션).
 * - 자연 진행(봇) 수명·기록
 * - 무피격(ghost) 가속으로 1→15사이클 전이·13+ 규칙·12클리어 1회성·역행/창 길이 검증
 * - 사이클 1~13 × 4단계 창 계측(위협/통로/고정 안전/봇 피해 빈도)
 * - 배열·자원 증가 추적(탄환/경고선 최대치, 누적 금지 확인)
 * 실행: esbuild scripts/chronoE2eP4Endless.ts --bundle --platform=node --format=esm --outfile=.tmp-test/chronoE2eP4Endless.mjs && node .tmp-test/chronoE2eP4Endless.mjs
 * 출력: docs/data/chrono-e2e-cmd015/p4/endless.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import {
  createFullRun,
  createEndlessWindow,
  stepChronoSim,
  seedRandom,
  installSeededRandom,
  clockMsOf,
  type ChronoSim,
  type SpawnEvent,
} from './chronoE2eHarness';
import { chronoStageSpec, chronoCycleRow, chronoCycleHeadline, onAttackWindowEnd, onReversalEnd, initialChronoProgress } from '../src/game/chronoCurve';
import { runStatic, runBotOnWindow, buildGrid } from './chronoE2eMetrics';
import { chooseInput, type BotCfg } from './chronoE2eBot';

const OUT = 'docs/data/chrono-e2e-cmd015/p4';
mkdirSync(OUT, { recursive: true });
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const out: Record<string, unknown> = {};

const BOT: BotCfg = { kind: 'lookahead', reaction: 0, horizon: 18, beam: 14, cap: 24, wallWeight: 0.5 };
const BOT_STRONG: BotCfg = { kind: 'lookahead', reaction: 0, horizon: 24, beam: 18, cap: 24, wallWeight: 0.5 };

// ── 1) 자연 진행(봇, 피격·무적 실제 적용) ────────────────────────────────────
function naturalEndless(seed: number, cfg: BotCfg, maxFrames = 120000) {
  seedRandom(seed);
  const restore = installSeededRandom();
  const sim = createFullRun({ mode: 'endless', difficulty: 'impossible', counterPolicy: 'perfect', maxFrames });
  const cycleLog: string[] = [];
  let lastCycle = 1;
  try {
    while (!sim.finished) {
      stepChronoSim(sim, chooseInput(sim, cfg));
      if (sim.cycle !== lastCycle) {
        cycleLog.push(`${lastCycle}->${sim.cycle}@f${sim.rafTick}`);
        lastCycle = sim.cycle;
      }
    }
  } finally { restore(); }
  return {
    seed,
    outcome: sim.finishReason,
    clockSec: r3(clockMsOf(sim) / 1000),
    frames: sim.framesRun,
    cycle: sim.cycle,
    stageNo: sim.stageNo,
    hpLeft: sim.player.hp,
    hits: sim.hits.length,
    reversals: sim.reversals.length,
    counters: sim.counters.length,
    countersPerfect: sim.counters.filter((c) => c.perfect).length,
    cycle12Unlock: sim.cycle12Unlock,
    endlessSubmit: sim.endlessSubmit,
    cycleLog,
    hitByStage: sim.hits.map((h) => `c${h.cycle}s${h.stageNo}:${h.source}:${h.detail}`),
  };
}
out.natural = [
  ...([6101, 6102, 6103, 6104].map((s) => ({ bot: 'h18b14', ...naturalEndless(s, BOT) }))),
  ...([6101, 6102].map((s) => ({ bot: 'h24b18', ...naturalEndless(s, BOT_STRONG) }))),
];

// ── 2) 무피격 가속 1→15사이클(전이·규칙·자원) ─────────────────────────────────
interface CycleRecord {
  cycle: number;
  label: string;
  entryTick: number;
  reversalTick: number | null;
  frames: number;
  stages: Array<{
    stageNo: number;
    expected: { combo: string[]; duration: number; intensity: number; waveInterval: number };
    spawns: Array<{ pt: number; combo: string; bullets: number; blades: number; interval: number }>;
    spawnsExpected: number;
  }>;
  maxBulletsInCycle: number;
  maxBladesArrayInCycle: number;
  maxUnfiredBladesInCycle: number;
}
function ghostCycleRun(targetCycle: number) {
  seedRandom(6201);
  const restore = installSeededRandom();
  const sim: ChronoSim = createFullRun({ mode: 'endless', difficulty: 'impossible', counterPolicy: 'perfect', ghost: true, maxFrames: 400000 });
  const cycles: CycleRecord[] = [];
  let cur: CycleRecord = { cycle: 1, label: chronoCycleHeadline(1), entryTick: 1, reversalTick: null, frames: 0, stages: [], maxBulletsInCycle: 0, maxBladesArrayInCycle: 0, maxUnfiredBladesInCycle: 0 };
  let seenSpawns = 0;
  let stageAtSpawn: number[] = [];
  let cycleAtSpawn: number[] = [];
  let lastStage = 1;
  let lastCycle = 1;
  let maxBulletsAll = 0;
  let maxBladesAll = 0;
  let maxUnfiredAll = 0;
  const stageOpen = (st: number) => {
    const spec = chronoStageSpec(cur.cycle, st);
    cur.stages.push({
      stageNo: st,
      expected: { combo: [...spec.combo], duration: spec.duration, intensity: spec.intensity, waveInterval: spec.waveInterval },
      spawns: [],
      spawnsExpected: Math.floor((spec.duration - 1) / spec.waveInterval) + 1,
    });
  };
  // 첫 단계 열기(프레임 1 이전)
  stageOpen(1);
  try {
    while (!sim.finished && sim.cycle <= targetCycle) {
      stepChronoSim(sim, { x: 0, y: 0 });
      // 스폰 이벤트 귀속(스텝 후 sim.stageNo/cycle 기준; 전이 프레임의 스폰은 그 전 단계 소속이므로 step 직전 값으로 보정)
      while (seenSpawns < sim.spawnEvents.length) {
        const ev: SpawnEvent = sim.spawnEvents[seenSpawns];
        stageAtSpawn.push(lastStage);
        cycleAtSpawn.push(lastCycle);
        seenSpawns += 1;
      }
      cur.frames += 1;
      cur.maxBulletsInCycle = Math.max(cur.maxBulletsInCycle, sim.bullets.length);
      cur.maxBladesArrayInCycle = Math.max(cur.maxBladesArrayInCycle, sim.blades.length);
      let unfired = 0;
      for (const l of sim.blades) if (!l.fired) unfired += 1;
      cur.maxUnfiredBladesInCycle = Math.max(cur.maxUnfiredBladesInCycle, unfired);
      maxBulletsAll = Math.max(maxBulletsAll, sim.bullets.length);
      maxBladesAll = Math.max(maxBladesAll, sim.blades.length);
      maxUnfiredAll = Math.max(maxUnfiredAll, unfired);
      // 전이 감지: 역행 시작 → 이전 창의 stage는 유지되다가 completeReversal에서 cycle+1/stage1
      if (sim.timeReverseTimer === 180 && cur.reversalTick === null) {
        cur.reversalTick = sim.rafTick;
      }
      if (sim.cycle !== lastCycle) {
        cycles.push(cur);
        lastCycle = sim.cycle;
        lastStage = 1;
        cur = { cycle: sim.cycle, label: chronoCycleHeadline(sim.cycle), entryTick: sim.rafTick, reversalTick: null, frames: 0, stages: [], maxBulletsInCycle: 0, maxBladesArrayInCycle: 0, maxUnfiredBladesInCycle: 0 };
        stageOpen(1);
      } else if (sim.stageNo !== lastStage) {
        lastStage = sim.stageNo;
        stageOpen(sim.stageNo);
      }
    }
  } finally { restore(); }
  // 스폰 귀속 반영
  for (let i = 0; i < sim.spawnEvents.length; i += 1) {
    const ev = sim.spawnEvents[i];
    const cyc = cycleAtSpawn[i] ?? 1;
    const st = stageAtSpawn[i] ?? 1;
    const rec = cycles.find((c) => c.cycle === cyc) ?? (cur.cycle === cyc ? cur : null);
    if (!rec) continue;
    const stRec = rec.stages.find((s) => s.stageNo === st);
    if (!stRec) continue;
    stRec.spawns.push({ pt: ev.patternTick, combo: (ev.combo ?? []).join('+'), bullets: ev.bullets, blades: ev.blades, interval: ev.interval });
  }
  if (sim.cycle === lastCycle && cur.frames > 0) cycles.push(cur);
  return {
    targetCycle,
    finalCycle: sim.cycle,
    finalStage: sim.stageNo,
    totalFrames: sim.framesRun,
    reversals: sim.reversals,
    cycle12Unlock: sim.cycle12Unlock,
    cycle12ClearedFlag: sim.cycle12Cleared,
    counters: sim.counters.length,
    maxBulletsAll,
    maxBladesAll,
    maxUnfiredAll,
    cycles,
  };
}
out.ghostCycles = ghostCycleRun(15);

// ── 3) 사이클 1~13 × 4단계 계측(정적 1시드 · 봇 반응 0/12/24 2시드) ───────────────
const windows: Array<Record<string, unknown>> = [];
const grid = buildGrid(8);
void grid;
for (let cycle = 1; cycle <= 13; cycle += 1) {
  for (const stage of [1, 2, 3, 4] as const) {
    const spec = chronoStageSpec(cycle, stage);
    const st = runStatic({ cycle, stage, seed: 6300 + cycle * 10 + stage });
    const bot: Record<string, unknown> = {};
    for (const reaction of [0, 12, 24]) {
      const runs = [6401, 6402].map((seed) => runBotOnWindow({ cycle, stage, seed, bot: { ...BOT, reaction } }));
      bot[String(reaction)] = {
        survive: runs.filter((r) => r.survived).length,
        runs: runs.length,
        hitsMean: r3(runs.reduce((a, r) => a + r.hits, 0) / runs.length),
        hitsPer60sMean: r3(runs.reduce((a, r) => a + r.hits / (r.frames / 3600), 0) / runs.length),
        hitsMax: Math.max(...runs.map((r) => r.hits)),
        detail: runs.flatMap((r) => Object.entries(r.hitsDetail).map(([k, v]) => `${k}x${v}`)),
      };
    }
    windows.push({
      cycle, stage, label: chronoCycleHeadline(cycle),
      spec: { combo: spec.combo.join('+'), duration: spec.duration, intensity: spec.intensity, waveInterval: spec.waveInterval },
      frames: st.frames,
      spawnCount: st.spawnEvents.length,
      spawnExpected: Math.floor((spec.duration - 1) / spec.waveInterval) + 1,
      maxBullets: st.maxBullets,
      threatMax: r3(st.maxThreatRatio),
      threatCombinedMax: r3(st.maxThreatRatioCombined),
      corridorMinPx: r3(st.minCorridorPx),
      corridorMeanPx: r3(st.meanCorridorPx),
      fixedSafePoints: st.fixedSafePoints,
      idleSurvivePoints: st.idleSurvivePoints,
      minIdleHits: st.minIdleHits,
      medianIdleHits: st.medianIdleHits,
      liveWavesMax: st.liveWavesMax,
      overlapRatio: r3(st.overlapRatio),
      zeroCorridor: st.minCorridorPx <= 0,
      bot,
    });
    console.log(`c${cycle}s${stage} ${spec.combo.join('+')} dur${spec.duration} int${spec.intensity} iv${spec.waveInterval}: bMax ${st.maxBullets} threat ${r3(st.maxThreatRatio)} corridor ${r3(st.minCorridorPx)} fixed ${st.fixedSafePoints} idleSurv ${st.idleSurvivePoints} spawns ${st.spawnEvents.length}/${windows[windows.length - 1].spawnExpected} | bot r0 ${(bot['0'] as {survive:number}).survive}/2 hits ${(bot['0'] as {hitsPer60sMean:number}).hitsPer60sMean} | r12 ${(bot['12'] as {survive:number}).survive}/2 hits ${(bot['12'] as {hitsPer60sMean:number}).hitsPer60sMean} | r24 ${(bot['24'] as {survive:number}).survive}/2 hits ${(bot['24'] as {hitsPer60sMean:number}).hitsPer60sMean}`);
  }
}
out.windows = windows;

// ── 4) 검증 요약 ────────────────────────────────────────────────────────────
const g = out.ghostCycles as ReturnType<typeof ghostCycleRun>;
const dataChecks = {
  cycleSequence: g.cycles.map((c) => c.cycle),
  reversalCount: g.reversals.length,
  reversalFramesEach: g.reversals.map((r) => r.tick - (g.cycles.find((c) => c.cycle === r.fromCycle)?.reversalTick ?? 0)),
  cycle12Unlock: g.cycle12Unlock,
  cycle12ClearTick: g.reversals.find((r) => r.fromCycle === 12)?.tick ?? null,
  post12: g.cycles.filter((c) => c.cycle >= 13).map((c) => ({ cycle: c.cycle, frames: c.frames, stages: c.stages.map((s) => ({ st: s.stageNo, combo: s.expected.combo.join('+'), dur: s.expected.duration, int: s.expected.intensity, iv: s.expected.waveInterval, spawns: s.spawns.length, exp: s.spawnsExpected, firstPt: s.spawns[0]?.pt, combosMatch: s.spawns.every((sp) => sp.combo === s.expected.combo.join('+')), intervalOk: s.spawns.every((sp, i) => sp.pt === 1 + i * s.expected.waveInterval) })) })),
  allCyclesSpecMatch: g.cycles.map((c) => ({
    cycle: c.cycle,
    frames: c.frames,
    maxBullets: c.maxBulletsInCycle,
    maxBladesArr: c.maxBladesArrayInCycle,
    maxUnfired: c.maxUnfiredBladesInCycle,
    stages: c.stages.map((s) => ({ st: s.stageNo, spawns: s.spawns.length, exp: s.spawnsExpected, combosMatch: s.spawns.every((sp) => sp.combo === s.expected.combo.join('+')), intervalOk: s.spawns.every((sp, i) => sp.pt === 1 + i * s.expected.waveInterval), dur: s.expected.duration, int: s.expected.intensity })),
  })),
  maxBulletsAll: g.maxBulletsAll,
  maxBladesAll: g.maxBladesAll,
  maxUnfiredAll: g.maxUnfiredAll,
  totalFrames15: g.totalFrames,
  totalSec15: r3(g.totalFrames / 60),
};
// 곡선 상태 함수 순수 검증(12클리어 1회성·잠금)
let prog = initialChronoProgress();
const trans: string[] = [];
for (let i = 0; i < 40; i += 1) {
  const e = onAttackWindowEnd(prog);
  if (e.kind === 'nextStage') { trans.push(`nextStage->${e.progress.stageNo}`); prog = e.progress; }
  else if (e.kind === 'counter') { trans.push(`counter@c${prog.cycle}s3`); prog = { ...prog, stageNo: 4 }; }
  else {
    trans.push(`endCycle c${prog.cycle} cleared=${e.cycle12Cleared}`);
    prog = onReversalEnd(e.progress);
    trans.push(`afterReversal->c${prog.cycle}s${prog.stageNo}`);
    if (prog.cycle > 14) break;
  }
}
dataChecks.pureTransitions = trans;
out.checks = dataChecks;

writeFileSync(`${OUT}/endless.json`, JSON.stringify(out, null, 2));
console.log('NATURAL', JSON.stringify((out.natural as Array<Record<string, unknown>>).map((r) => ({ seed: r.seed, bot: r.bot, outcome: r.outcome, sec: r.clockSec, cycle: r.cycle, stage: r.stageNo, hits: r.hits, reversals: r.reversals, submit: r.endlessSubmit, cycleLog: r.cycleLog }))));
console.log('GHOST checks', JSON.stringify({ ...dataChecks, allCyclesSpecMatch: undefined, post12: dataChecks.post12.map((p) => ({ cycle: p.cycle, frames: p.frames, ok: p.stages.every((s) => s.combosMatch && s.intervalOk && s.spawns === s.exp) })) }));
console.log('cycles arrays', JSON.stringify(dataChecks.allCyclesSpecMatch.map((c) => ({ c: c.cycle, f: c.frames, b: c.maxBullets, bl: c.maxBladesArr, unf: c.maxUnfired, ok: c.stages.every((s) => s.combosMatch && s.intervalOk && s.spawns === s.exp) }))));
