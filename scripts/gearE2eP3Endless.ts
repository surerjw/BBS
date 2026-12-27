/**
 * CMD-20261225-018 P3 — 기어 나이트 무한모드 1~13+ 사이클 검증.
 *  - 사이클 곡선 표(1~12 명시 + 13+ 재사용/회전) 코드 대조
 *  - 무피격(ghost) 가속 1→15 사이클 전이·구성·자원
 *  - 자연 자동 플레이(피격·패배 실제 적용) 표본
 *  - 사이클 1~13 × 4단계 52창 계측(정적 1시드 · 봇 반응 0/12/24 2시드) — 파트 분할 실행
 * 실행: node .tmp-test/gearE2eP3Endless.mjs main | cycles1-4 | cycles5-8 | cycles9-13 | merge
 * 출력: docs/data/gearknight-e2e-cmd018/p3/endless.json + windows-*.json
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import type { Difficulty } from '../src/game/types';
import {
  createFullRun,
  stepGearSim,
  seedRandom,
  installSeededRandom,
  clockMs,
  type GearSim,
  type GearAttackKind,
} from './gearE2eHarness';
import {
  endlessCycleRow,
  endlessMods,
  endlessSequence,
  cycleVariants,
  cycleHeadline,
  cycleAccent,
  ENDLESS_TABLE_MAX_CYCLE,
} from '../src/game/gearKnightCurve';
import { runStatic, runBotOnWindow, GRID_STEP } from './gearE2eMetrics';
import { BOT_BASE, chooseInput } from './gearE2eBot';

const OUT = 'docs/data/gearknight-e2e-cmd018/p3';
mkdirSync(OUT, { recursive: true });
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const part = process.argv[2] ?? 'main';
const CYCLES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];

function curveTable() {
  const rows = CYCLES.map((c) => {
    const row = endlessCycleRow(c);
    const stages = ([1, 2, 3, 4] as const).map((st) => {
      const seq = endlessSequence(st, c);
      const mods = endlessMods(c, seq);
      return {
        stage: st, sequence: seq, mods,
        enhancedSlash: (c >= 5) && seq.includes('slash'),
        rotorPresent: seq.includes('rotor'),
        fairNoRotorSlash: !(seq.includes('rotor') && seq.includes('slash')),
        variantFlags: Object.keys(mods).filter((k) => ['rotorReverse', 'twinThrow', 'slashEcho', 'curvedReturn'].includes(k) && (mods as Record<string, unknown>)[k]),
      };
    });
    return {
      cycle: c, label: cycleHeadline(c), variants: cycleVariants(c), accent: cycleAccent(c).main,
      rowReusedFrom12: c > ENDLESS_TABLE_MAX_CYCLE,
      attackDuration: row.attackDuration, throwInterval: row.throwInterval, transitionMs: row.transitionMs,
      speedScale: row.speedScale, rotorSpinScale: row.rotorSpinScale, extraThrows: row.extraThrows,
      extraChain: row.extraChain, extraChainShots: row.extraChainShots, enhancedSlashRow: row.enhancedSlash, stage2Patterns: row.stage2Patterns,
      stages,
    };
  });
  const monotone = (key: 'attackDuration' | 'speedScale' | 'rotorSpinScale' | 'extraThrows' | 'extraChain' | 'extraChainShots') => {
    const vals = rows.filter((r) => r.cycle <= 12).map((r) => r[key] as number);
    return vals.every((v, i) => i === 0 || v >= vals[i - 1]);
  };
  return {
    rows,
    checks: {
      tableMaxCycle: ENDLESS_TABLE_MAX_CYCLE,
      nonDecreasing: { attackDuration: monotone('attackDuration'), speedScale: monotone('speedScale'), rotorSpinScale: monotone('rotorSpinScale'), extraThrows: monotone('extraThrows'), extraChain: monotone('extraChain'), extraChainShots: monotone('extraChainShots'), throwIntervalNonIncreasing: rows.filter((r) => r.cycle <= 12).map((r) => r.throwInterval).every((v, i, a) => i === 0 || v <= a[i - 1]) },
      capAt: { speedScale: 1.2, rotorSpinScale: 1.16, attackDuration: 630, throwInterval: 70, extraThrows: 3, extraChain: 1, extraChainShots: 2 },
      post12SameNumbersAs12: rows.filter((r) => r.cycle >= 13).every((r) => ['attackDuration', 'throwInterval', 'transitionMs', 'speedScale', 'rotorSpinScale', 'extraThrows', 'extraChain', 'extraChainShots', 'stage2Patterns'].every((k) => r[k as 'attackDuration'] === (endlessCycleRow(12) as unknown as Record<string, never>)[k])),
      allCyclesFairNoRotorSlash: rows.every((r) => r.stages.every((s) => s.fairNoRotorSlash)),
      rotorSuppressesVariants: rows.every((r) => r.stages.filter((s) => s.rotorPresent).every((s) => !s.mods.twinThrow && !s.mods.slashEcho && (s.mods.extraThrows ?? 0) === 0 && ((s.mods.forceThrows ?? 0) === (r.cycle >= 4 ? 3 : 2)))),
      post12Stage4Fixed: rows.filter((r) => r.cycle >= 13).every((r) => r.stages[3].sequence.join('+') === 'rotor+throw+chain'),
      cycle8Label: cycleHeadline(8), cycle10Label: cycleHeadline(10), cycle12Label: cycleHeadline(12), cycle13Label: cycleHeadline(13),
      variantTable: rows.map((r) => ({ c: r.cycle, variants: r.variants, label: r.label, stage2Patterns: r.stage2Patterns })),
    },
  };
}

// ── ghost 1→15 사이클 ─────────────────────────────────────────────────────────
function ghostCycleRun(targetCycle: number) {
  seedRandom(6201);
  const restore = installSeededRandom();
  const sim: GearSim = createFullRun({ mode: 'endless', difficulty: 'impossible', ghost: true, maxFrames: 600000 });
  interface CycleRec {
    cycle: number; label: string; entryTick: number; frames: number;
    stages: Array<{ stageNo: number; sequence: GearAttackKind[]; mods: Record<string, unknown>; enhancedSlash: boolean; attackDuration: number; throwInterval: number; spawns: number; spawnTypes: string[]; maxThrown: number; maxChainShots: number; maxRotors: number; maxChainGears: number; maxSlashes: number }>;
    maxThrown: number; maxChainShots: number; maxRotors: number; maxChainGears: number; maxSlashes: number; transitions: number;
  }
  const cycles: CycleRec[] = [];
  let cur: CycleRec = { cycle: 1, label: cycleHeadline(1), entryTick: 1, frames: 0, stages: [], maxThrown: 0, maxChainShots: 0, maxRotors: 0, maxChainGears: 0, maxSlashes: 0, transitions: 0 };
  let seenSpawns = 0;
  let lastStage = 1; let lastCycle = 1;
  let stageRec: CycleRec['stages'][number] | null = null;
  const openStage = (st: number) => {
    const seq = endlessSequence(st, cur.cycle);
    const mods = endlessMods(cur.cycle, seq) as Record<string, unknown>;
    stageRec = { stageNo: st, sequence: seq, mods, enhancedSlash: (sim.enhancedSlash), attackDuration: sim.attackDuration, throwInterval: sim.throwInterval, spawns: 0, spawnTypes: [], maxThrown: 0, maxChainShots: 0, maxRotors: 0, maxChainGears: 0, maxSlashes: 0 };
    cur.stages.push(stageRec);
  };
  openStage(1);
  let maxThrownAll = 0, maxShotsAll = 0, maxRotorsAll = 0, maxChainGearsAll = 0, maxSlashesAll = 0;
  let transitionWaits: number[] = [];
  try {
    while (!sim.finished && sim.cycle <= targetCycle) {
      const beforeStage = sim.stageNo; const beforeCycle = sim.cycle;
      stepGearSim(sim, { x: 0, y: 0 });
      while (seenSpawns < sim.spawnEvents.length) {
        const ev = sim.spawnEvents[seenSpawns];
        if (stageRec && ev.type !== 'start' && ev.type !== 'rampagePhase') {
          stageRec.spawns += 1;
          if (stageRec.spawnTypes.length < 30) stageRec.spawnTypes.push(`${ev.type}${ev.kind ? '/' + ev.kind : ''}@${ev.segmentTick}`);
        }
        seenSpawns += 1;
      }
      cur.frames += 1;
      const th = sim.gk.thrown.length;
      const shots = sim.gk.thrown.filter((t) => t.r === 9).length;
      const rot = sim.gk.rotors.length;
      const cg = sim.gk.chainGears.filter((g) => g.active && g.engaged).length;
      const sl = sim.gk.slashes.length;
      cur.maxThrown = Math.max(cur.maxThrown, th); cur.maxChainShots = Math.max(cur.maxChainShots, shots);
      cur.maxRotors = Math.max(cur.maxRotors, rot); cur.maxChainGears = Math.max(cur.maxChainGears, cg); cur.maxSlashes = Math.max(cur.maxSlashes, sl);
      if (stageRec) { stageRec.maxThrown = Math.max(stageRec.maxThrown, th); stageRec.maxChainShots = Math.max(stageRec.maxChainShots, shots); stageRec.maxRotors = Math.max(stageRec.maxRotors, rot); stageRec.maxChainGears = Math.max(stageRec.maxChainGears, cg); stageRec.maxSlashes = Math.max(stageRec.maxSlashes, sl); }
      maxThrownAll = Math.max(maxThrownAll, th); maxShotsAll = Math.max(maxShotsAll, shots); maxRotorsAll = Math.max(maxRotorsAll, rot); maxChainGearsAll = Math.max(maxChainGearsAll, cg); maxSlashesAll = Math.max(maxSlashesAll, sl);
      if (sim.overlay === 'transition') cur.transitions += 1;
      if (sim.stageNo !== beforeStage || sim.cycle !== beforeCycle) {
        if (sim.cycle !== beforeCycle) {
          // cycle entry: sim.cycle updated at advanceEndless (transition start). 새 사이클 레코드 시작
          const tr = sim.transitions[sim.transitions.length - 1];
          if (tr) transitionWaits.push(tr.waitFrames);
          cycles.push(cur);
          lastCycle = sim.cycle;
          lastStage = sim.stageNo;
          cur = { cycle: sim.cycle, label: cycleHeadline(sim.cycle), entryTick: sim.rafTick, frames: 0, stages: [], maxThrown: 0, maxChainShots: 0, maxRotors: 0, maxChainGears: 0, maxSlashes: 0, transitions: 0 };
          openStage(sim.stageNo);
        } else if (sim.stageNo !== lastStage) {
          const tr = sim.transitions[sim.transitions.length - 1];
          if (tr) transitionWaits.push(tr.waitFrames);
          lastStage = sim.stageNo;
          openStage(sim.stageNo);
        }
      }
    }
  } finally { restore(); }
  if (cur.frames > 0 && cycles[cycles.length - 1]?.cycle !== cur.cycle) cycles.push(cur);
  // 검증: 각 단계 기록이 직접 호출한 endlessSequence/endlessMods와 일치?
  const mismatches: string[] = [];
  for (const c of cycles) {
    for (const st of c.stages) {
      const expSeq = endlessSequence(st.stageNo, c.cycle).join('+');
      const got = st.sequence.join('+');
      if (expSeq !== got) mismatches.push(`c${c.cycle}s${st.stageNo} seq exp ${expSeq} got ${got}`);
      const expMods = JSON.stringify(endlessMods(c.cycle, endlessSequence(st.stageNo, c.cycle)));
      if (expMods !== JSON.stringify(st.mods)) mismatches.push(`c${c.cycle}s${st.stageNo} mods exp ${expMods} got ${JSON.stringify(st.mods)}`);
    }
  }
  return {
    targetCycle, finalCycle: sim.cycle, finalStage: sim.stageNo, totalFrames: sim.framesRun, totalSec: r3(sim.framesRun / 60),
    transitionWaits, mismatchCount: mismatches.length, mismatches: mismatches.slice(0, 10),
    maxThrownAll, maxShotsAll, maxRotorsAll, maxChainGearsAll, maxSlashesAll,
    cycles: cycles.map((c) => ({ ...c, stages: c.stages.map((s) => ({ ...s })) })),
  };
}

function naturalRuns() {
  const out: Array<Record<string, unknown>> = [];
  for (const [seed, reaction] of [[6101, 0], [6102, 0], [6103, 0], [6104, 0], [6101, 12], [6102, 12], [6101, 24], [6102, 24]] as Array<[number, number]>) {
    seedRandom(seed);
    const restore = installSeededRandom();
    const sim = createFullRun({ mode: 'endless', difficulty: 'impossible', maxFrames: 60000 });
    const bot = BOT_BASE(reaction);
    const cycleLog: string[] = [];
    let lastCycle = 1;
    const t0 = performance.now();
    try {
      while (!sim.finished) {
        const input = sim.overlay === 'bossTurn' ? chooseInput(sim, bot) : { x: 0, y: 0 };
        stepGearSim(sim, input);
        if (sim.cycle !== lastCycle) { cycleLog.push(`${lastCycle}->${sim.cycle}@f${sim.rafTick}`); lastCycle = sim.cycle; }
      }
    } finally { restore(); }
    const src: Record<string, number> = {};
    for (const h of sim.hits) { const k = h.source === 'thrown' || h.source === 'chainShot' ? 'gear' : h.source; src[k] = (src[k] ?? 0) + 1; }
    out.push({
      seed, reaction, outcome: sim.finishReason, frames: sim.framesRun, sec: r3(clockMs(sim) / 1000), cycle: sim.cycle, stageNo: sim.stageNo,
      hits: sim.hits.length, hpLeft: sim.player.hp, hitSources: src, cycleLog, endlessSubmit: sim.endlessSubmit, elapsedMs: Math.round(performance.now() - t0),
    });
    console.log('natural', seed, reaction, JSON.stringify(out[out.length - 1]));
  }
  return out;
}

// ── Windows ──────────────────────────────────────────────────────────────────
if (part === 'cycles1-4' || part === 'cycles5-8' || part === 'cycles9-13') {
  const ranges: Record<string, [number, number]> = { 'cycles1-4': [1, 4], 'cycles5-8': [5, 8], 'cycles9-13': [9, 13] };
  const [lo, hi] = ranges[part];
  const windows: Array<Record<string, unknown>> = [];
  const t0 = performance.now();
  for (let cycle = lo; cycle <= hi; cycle += 1) {
    for (const stage of [1, 2, 3, 4] as const) {
      const seq = endlessSequence(stage, cycle);
      const row = endlessCycleRow(cycle);
      const mods = endlessMods(cycle, seq);
      const st = runStatic({ difficulty: 'impossible', stage, sequence: seq, cycle, seed: 6300 + cycle * 10 + stage });
      const bot: Record<string, unknown> = {};
      for (const reaction of [0, 12, 24]) {
        const runs = [6401, 6402].map((seed) => runBotOnWindow({ difficulty: 'impossible', stage, sequence: seq, cycle, seed, bot: { ...BOT_BASE(reaction) } }));
        bot[String(reaction)] = {
          survive: runs.filter((r) => r.survived).length, runs: runs.length,
          hitsMean: r3(runs.reduce((a, r) => a + r.hits, 0) / runs.length),
          hitsPer60sMean: r3(runs.reduce((a, r) => a + r.hits / (r.frames / 3600), 0) / runs.length),
          hitsMax: Math.max(...runs.map((r) => r.hits)),
          hitsPer60sMax: r3(Math.max(...runs.map((r) => r.hits / (r.frames / 3600)))),
          detail: runs.flatMap((r) => Object.entries(r.hitsDetail).map(([k, v]) => `${k}x${v}`)),
        };
      }
      windows.push({
        cycle, stage, label: cycleHeadline(cycle),
        sequence: seq, mods, enhancedSlash: row.enhancedSlash && seq.includes('slash'),
        row: { attackDuration: row.attackDuration, throwInterval: row.throwInterval, transitionMs: row.transitionMs, speedScale: row.speedScale, rotorSpinScale: row.rotorSpinScale, extraThrows: row.extraThrows, extraChain: row.extraChain, extraChainShots: row.extraChainShots, stage2Patterns: row.stage2Patterns },
        frames: st.frames,
        spawnCount: st.spawnCount,
        maxThrown: st.maxThrown, maxChainShots: st.maxChainShots, maxRotors: st.maxRotors, maxChainGearsActive: st.maxChainGearsActive, maxSlashes: st.maxSlashes, maxAttackUnits: st.maxAttackUnits,
        threatMax: r3(st.maxThreatRatio), threatCombinedMax: r3(st.maxThreatRatioCombined), threatSlashFrame: r3(st.maxThreatOnSlashFrame),
        corridorMinPx: r3(st.minCorridorPx), corridorMeanPx: r3(st.meanCorridorPx),
        fixedSafePoints: st.fixedSafePoints, fixedSafeRatio: r3(st.fixedSafeRatio), idleSurvivePoints: st.idleSurvivePoints, idleSurviveRatio: r3(st.idleSurviveRatio),
        minIdleHits: st.minIdleHits, medianIdleHits: st.medianIdleHits, maxIdleHits: st.maxIdleHits,
        zeroCorridor: st.minCorridorPx <= 0,
        bot,
      });
      const b0 = bot['0'] as { survive: number; hitsPer60sMean: number };
      const b12 = bot['12'] as { survive: number; hitsPer60sMean: number };
      const b24 = bot['24'] as { survive: number; hitsPer60sMean: number };
      console.log(`c${cycle}s${stage} ${seq.join('+')} dur${row.attackDuration} iv${row.throwInterval} spd${row.speedScale} spin${row.rotorSpinScale}: units ${st.maxAttackUnits} (thrown ${st.maxThrown}/shots ${st.maxChainShots}/rot ${st.maxRotors}) threat ${r3(st.maxThreatRatio)} (slashF ${r3(st.maxThreatOnSlashFrame)}) corridor ${r3(st.minCorridorPx)} fixed ${st.fixedSafePoints} idleSurv ${st.idleSurvivePoints} | r0 ${b0.survive}/2 h60=${b0.hitsPer60sMean} | r12 ${b12.survive}/2 h60=${b12.hitsPer60sMean} | r24 ${b24.survive}/2 h60=${b24.hitsPer60sMean}`);
    }
  }
  writeFileSync(`${OUT}/windows-${part}.json`, JSON.stringify({ part, windows }, null, 2));
  console.log(`wrote ${OUT}/windows-${part}.json (${windows.length} windows) in ${Math.round(performance.now() - t0)}ms`);
}

if (part === 'main') {
  console.log('curve table...');
  const curve = curveTable();
  console.log('ghost cycles...');
  const ghost = ghostCycleRun(15);
  console.log('natural runs...');
  const natural = naturalRuns();
  const out = {
    generatedAt: new Date().toISOString(),
    baseline: { commit: '1d5b050', headSrc: 'af38d23', live: 'Beta 6.3.7' },
    curve,
    ghostCycles: ghost,
    natural,
    achievements: { gearKnightAchievementIds: ['gear.rotorPerfect'], cycle12AchievementExists: false, note: '기어 나이트에는 12사이클 완료 업적이 없다(chrono.cycle12.cleared는 크로노 전용). playtest=8|10|12는 관찰 전용 진입([TEST] 배지·기록 미저장).' },
  };
  writeFileSync(`${OUT}/endless.json`, JSON.stringify(out, null, 2));
  console.log('curve checks', JSON.stringify(curve.checks));
  console.log('ghost', JSON.stringify({ finalCycle: ghost.finalCycle, totalFrames: ghost.totalFrames, totalSec: ghost.totalSec, mismatchCount: ghost.mismatchCount, transitionWaits: [...new Set(ghost.transitionWaits)], maxThrownAll: ghost.maxThrownAll, maxShotsAll: ghost.maxShotsAll, maxRotorsAll: ghost.maxRotorsAll, maxChainGearsAll: ghost.maxChainGearsAll, maxSlashesAll: ghost.maxSlashesAll }));
  console.log('cycle frames', JSON.stringify(ghost.cycles.map((c) => ({ c: c.cycle, f: c.frames, th: c.maxThrown, sh: c.maxChainShots, ro: c.maxRotors, sl: c.maxSlashes, stages: c.stages.map((s) => `${s.stageNo}:${s.sequence.join('+')}:${s.spawns}`).join(' | ') }))));
  console.log('natural summary', JSON.stringify(natural.map((n) => ({ seed: n.seed, r: n.reaction, out: n.outcome, sec: n.sec, c: n.cycle, s: n.stageNo, hits: n.hits, src: n.hitSources, log: n.cycleLog }))));
}

if (part === 'merge') {
  const mainFile = `${OUT}/endless.json`;
  if (!existsSync(mainFile)) { console.error('run main first'); process.exit(1); }
  const data = JSON.parse(readFileSync(mainFile, 'utf8'));
  const windows: Array<Record<string, unknown>> = [];
  for (const p of ['cycles1-4', 'cycles5-8', 'cycles9-13']) {
    const f = `${OUT}/windows-${p}.json`;
    if (!existsSync(f)) { console.error('missing', p); process.exit(1); }
    windows.push(...JSON.parse(readFileSync(f, 'utf8')).windows);
  }
  const agg = {
    windowCount: windows.length,
    zeroCorridor: windows.filter((w) => w.zeroCorridor).map((w) => `c${w.cycle}s${w.stage}`),
    fixedSafeZero: windows.filter((w) => (w.fixedSafePoints as number) === 0).map((w) => `c${w.cycle}s${w.stage}`),
    idleSurviveZero: windows.filter((w) => (w.idleSurvivePoints as number) === 0).map((w) => `c${w.cycle}s${w.stage}`),
    topThreat: [...windows].sort((a, b) => (b.threatCombinedMax as number) - (a.threatCombinedMax as number)).slice(0, 8).map((w) => ({ w: `c${w.cycle}s${w.stage}`, seq: w.sequence, threat: w.threatCombinedMax, slashFrame: w.threatSlashFrame, corridor: w.corridorMinPx })),
    minCorridor: [...windows].sort((a, b) => (a.corridorMinPx as number) - (b.corridorMinPx as number)).slice(0, 8).map((w) => ({ w: `c${w.cycle}s${w.stage}`, seq: w.sequence, corridor: w.corridorMinPx })),
    botFails: windows.flatMap((w) => [0, 12, 24].filter((r) => (w.bot as Record<string, { survive: number; runs: number }>)[String(r)].survive < (w.bot as Record<string, { runs: number }>)[String(r)].runs).map((r) => ({ w: `c${w.cycle}s${w.stage}`, r, seq: w.sequence, bot: (w.bot as Record<string, unknown>)[String(r)] }))),
    maxAttackUnits: Math.max(...windows.map((w) => w.maxAttackUnits as number)),
    maxThrown: Math.max(...windows.map((w) => w.maxThrown as number)),
    maxSlashes: Math.max(...windows.map((w) => w.maxSlashes as number)),
    maxRotors: Math.max(...windows.map((w) => w.maxRotors as number)),
    focus: windows.filter((w) => [8, 10, 12, 13].includes(w.cycle as number) && (w.stage as number) === 4).map((w) => ({ w: `c${w.cycle}s${w.stage}`, seq: w.sequence, row: w.row, threat: w.threatMax, slashFrame: w.threatSlashFrame, corridor: w.corridorMinPx, fixed: w.fixedSafePoints, idleSurv: w.idleSurvivePoints, units: w.maxAttackUnits, bot: w.bot })),
  };
  writeFileSync(mainFile, JSON.stringify({ ...data, windows, windowAggregate: agg }, null, 2));
  console.log('merged windows', windows.length, JSON.stringify({ zeroCorridor: agg.zeroCorridor, fixedSafeZero: agg.fixedSafeZero, idleSurviveZero: agg.idleSurviveZero, botFails: agg.botFails.map((b) => `${b.w} r${b.r}`), maxUnits: agg.maxAttackUnits, topThreat: agg.topThreat.slice(0, 5), minCorridor: agg.minCorridor.slice(0, 5) }));
}
