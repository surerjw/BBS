/**
 * CMD-20261225-019 — P3 보강 검증(정지 클리어 비율·4px 고정 안전지대·전체 판 봇·무한/폭주 불변·규칙 확인).
 *
 * 실행: npx esbuild scripts/gearBalanceCmd019Verify.ts --bundle --platform=node --format=esm --outfile=.tmp-test/gearBalanceCmd019Verify.mjs && node .tmp-test/gearBalanceCmd019Verify.mjs
 * 출력: docs/data/gearknight-balance-cmd019/p3/verify.json
 */
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import type { Difficulty } from '../src/game/types';
import {
  createFullRun,
  createIsolatedWindow,
  createIsolatedRampage,
  stepGearSim,
  seedRandom,
  installSeededRandom,
  setBalanceExperiment,
  pickGearSequence,
  clockMs,
  type GearSim,
  type BalanceExperiment,
} from './gearE2eHarness';
import { frameHazard, buildGrid, runStatic, runBotOnWindow } from './gearE2eMetrics';
import { chooseInput, BOT_BASE } from './gearE2eBot';
import type { GearAttackKind } from '../src/game/gearKnight';

const OUT = 'docs/data/gearknight-balance-cmd019/p3';
mkdirSync(OUT, { recursive: true });
const r3 = (v: number) => Math.round(v * 1000) / 1000;

const expA: BalanceExperiment = { name: 'candidateA', candidateA: true };
const expB: BalanceExperiment = { name: 'B0', impossibleStage3: 'B' };
const expC: BalanceExperiment = { name: 'C-phase@270', impossibleS3Phases: [{ tick: 270, sequence: ['throw', 'slash', 'chain'] }] };

// (a) 정지 전체 판 (입력 0 + 자동 완벽 반격)
function idleRun(difficulty: Difficulty, seed: number, exp: BalanceExperiment | null) {
  seedRandom(seed);
  const restore = installSeededRandom();
  setBalanceExperiment(exp);
  const mode = difficulty === 'impossible' ? 'impossible' : 'normal';
  const sim = createFullRun({ mode, difficulty, counterPolicy: 'perfect' });
  try {
    let g = 0;
    while (!sim.finished && g < 100000) { stepGearSim(sim, { x: 0, y: 0 }); g += 1; }
  } finally { restore(); setBalanceExperiment(null); }
  const src: Record<string, number> = {};
  for (const h of sim.hits) {
    const key = h.source === 'thrown' || h.source === 'chainShot' ? 'gear' : h.source;
    src[key] = (src[key] ?? 0) + 1;
  }
  return { difficulty, seed, experiment: exp?.name ?? 'baseline', outcome: sim.finishReason, frames: sim.framesRun, sec: r3(clockMs(sim) / 1000), hits: sim.hits.length, hpLeft: sim.player.hp, counters: sim.counters.length, hitSources: src };
}
function idleGroup(difficulty: Difficulty, exp: BalanceExperiment | null) {
  const n = difficulty === 'impossible' ? 20 : 30;
  const runs = Array.from({ length: n }, (_, i) => idleRun(difficulty, 8100 + i * 37, exp));
  const wins = runs.filter((r) => r.outcome === 'victory');
  const src: Record<string, number> = {};
  for (const r of runs) for (const [k, v] of Object.entries(r.hitSources)) src[k] = (src[k] ?? 0) + v;
  return {
    difficulty, experiment: exp?.name ?? 'baseline', runs: n, victories: wins.length, winRate: r3(wins.length / n),
    hitsMean: r3(runs.reduce((a, r) => a + r.hits, 0) / n),
    framesMean: Math.round(runs.reduce((a, r) => a + r.frames, 0) / n),
    hitSources: src, sample: runs.slice(0, 4),
  };
}

const idle: Array<Record<string, unknown>> = [];
const idleSpecs: Array<{ difficulty: Difficulty; exp: BalanceExperiment | null }> = [
  { difficulty: 'easy', exp: null }, { difficulty: 'easy', exp: expA },
  { difficulty: 'normal', exp: null }, { difficulty: 'normal', exp: expA },
  { difficulty: 'impossible', exp: null }, { difficulty: 'impossible', exp: expB }, { difficulty: 'impossible', exp: expC },
];
for (const sp of idleSpecs) {
  const g = idleGroup(sp.difficulty, sp.exp);
  idle.push(g);
  console.log('idle', JSON.stringify({ d: g.difficulty, exp: g.experiment, wins: g.victories, runs: g.runs, rate: g.winRate, hitsMean: g.hitsMean, src: g.hitSources }));
}

// (b) 4px 고정 안전지대 (12,996점)
function fixedSafeFine(label: string, spec: { difficulty: Difficulty; stage: 1 | 2 | 3 | 4; sequence: GearAttackKind[]; exp: BalanceExperiment | null; seed: number }) {
  const grid = buildGrid(4);
  seedRandom(spec.seed);
  const restore = installSeededRandom();
  setBalanceExperiment(spec.exp);
  const sim = createIsolatedWindow({ difficulty: spec.difficulty, stage: spec.stage, sequence: spec.sequence, ghost: true });
  const safe = new Uint8Array(grid.length).fill(1);
  let frames = 0; let maxThreat = 0;
  try {
    while (!sim.finished) {
      stepGearSim(sim, { x: 0, y: 0 });
      frames += 1;
      const { hazard } = frameHazard(sim, grid);
      let hc = 0;
      for (let i = 0; i < grid.length; i += 1) { if (hazard[i] > 0) { safe[i] = 0; hc += 1; } }
      if (hc / grid.length > maxThreat) maxThreat = hc / grid.length;
    }
  } finally { restore(); setBalanceExperiment(null); }
  let count = 0;
  const samples: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < grid.length; i += 1) if (safe[i]) { count += 1; if (samples.length < 8) samples.push(grid[i]); }
  return { label, difficulty: spec.difficulty, stage: spec.stage, sequence: spec.sequence, experiment: spec.exp?.name ?? 'baseline', seed: spec.seed, gridStep: 4, gridPoints: grid.length, frames, fixedSafePoints: count, ratio: r3(count / grid.length), maxThreat: r3(maxThreat), samples };
}
const fineSpecs = [
  { label: 'easy-A-S3-rotor', difficulty: 'easy' as Difficulty, stage: 3 as const, sequence: ['rotor'] as GearAttackKind[], exp: expA, seed: 9101 },
  { label: 'easy-A-S4-throw+slash+chain', difficulty: 'easy' as Difficulty, stage: 4 as const, sequence: ['throw', 'slash', 'chain'] as GearAttackKind[], exp: expA, seed: 9101 },
  { label: 'normal-A-S3-rotor', difficulty: 'normal' as Difficulty, stage: 3 as const, sequence: ['rotor'] as GearAttackKind[], exp: expA, seed: 9101 },
  { label: 'normal-A-S4-throw+slash+chain', difficulty: 'normal' as Difficulty, stage: 4 as const, sequence: ['throw', 'slash', 'chain'] as GearAttackKind[], exp: expA, seed: 9101 },
  { label: 'impossible-S3-baseline-rotor+throw', difficulty: 'impossible' as Difficulty, stage: 3 as const, sequence: ['rotor', 'throw'] as GearAttackKind[], exp: null, seed: 9101 },
  { label: 'impossible-S3-B0-rotor+throw+chain', difficulty: 'impossible' as Difficulty, stage: 3 as const, sequence: ['rotor', 'throw', 'chain'] as GearAttackKind[], exp: expB, seed: 9101 },
  { label: 'impossible-S3-C-phase270', difficulty: 'impossible' as Difficulty, stage: 3 as const, sequence: ['rotor', 'throw'] as GearAttackKind[], exp: expC, seed: 9101 },
  { label: 'impossible-S4-ref-rotor+throw+chain', difficulty: 'impossible' as Difficulty, stage: 4 as const, sequence: ['rotor', 'throw', 'chain'] as GearAttackKind[], exp: null, seed: 9101 },
];
const fine: Array<Record<string, unknown>> = [];
for (const sp of fineSpecs) {
  const t0 = performance.now();
  const r = fixedSafeFine(sp.label, sp);
  fine.push(r);
  console.log('fine', JSON.stringify({ l: r.label, pts: r.fixedSafePoints, ratio: r.ratio, frames: r.frames, maxThreat: r.maxThreat, ms: Math.round(performance.now() - t0) }));
}

// (c) 전체 판 자동 회피(봇) 자연 플레이 표본
function botFullRun(difficulty: Difficulty, seed: number, exp: BalanceExperiment | null) {
  seedRandom(seed);
  const restore = installSeededRandom();
  setBalanceExperiment(exp);
  const mode = difficulty === 'impossible' ? 'impossible' : 'normal';
  const sim = createFullRun({ mode, difficulty, counterPolicy: 'perfect' });
  const bot = BOT_BASE(0);
  try {
    let guard = 0;
    while (!sim.finished && guard < 60000) {
      const input = sim.overlay === 'bossTurn' ? chooseInput(sim, bot) : { x: 0, y: 0 };
      stepGearSim(sim, input);
      guard += 1;
    }
  } finally { restore(); setBalanceExperiment(null); }
  return { difficulty, seed, experiment: exp?.name ?? 'baseline', outcome: sim.finishReason, frames: sim.framesRun, sec: r3(clockMs(sim) / 1000), hits: sim.hits.length, hpLeft: sim.player.hp, counters: sim.counters.length, hitSources: sim.hits.reduce((acc: Record<string, number>, h) => { const k = h.source === 'thrown' || h.source === 'chainShot' ? 'gear' : h.source; acc[k] = (acc[k] ?? 0) + 1; return acc; }, {}) };
}
const botFull: Array<Record<string, unknown>> = [];
const botSpecs: Array<{ difficulty: Difficulty; seeds: number[]; exp: BalanceExperiment | null }> = [
  { difficulty: 'easy', seeds: [5401, 5402, 5403, 5404], exp: expA },
  { difficulty: 'normal', seeds: [5401, 5402, 5403, 5404], exp: expA },
  { difficulty: 'impossible', seeds: [5301, 5302, 5303, 5304, 5305, 5306], exp: expC },
  { difficulty: 'impossible', seeds: [5301, 5302], exp: expB },
  { difficulty: 'impossible', seeds: [5301, 5302, 5303, 5304, 5305, 5306], exp: null },
];
for (const sp of botSpecs) {
  for (const seed of sp.seeds) {
    const r = botFullRun(sp.difficulty, seed, sp.exp);
    botFull.push(r);
    console.log('botFull', JSON.stringify({ d: r.difficulty, exp: r.experiment, seed: r.seed, out: r.outcome, sec: r.sec, hits: r.hits, hp: r.hpLeft }));
  }
}

// (d) 무한·폭주·S4 불변 + 규칙 확인
function digestEndless(exp: BalanceExperiment | null) {
  seedRandom(6201);
  const restore = installSeededRandom();
  setBalanceExperiment(exp);
  const sim = createFullRun({ mode: 'endless', difficulty: 'impossible', counterPolicy: 'perfect', ghost: true, maxFrames: 6000 });
  try { let g = 0; while (!sim.finished && g < 6000) { stepGearSim(sim, { x: 0, y: 0 }); g += 1; } } finally { restore(); setBalanceExperiment(null); }
  return {
    frames: sim.framesRun,
    cycleEntries: sim.cycleEntries.map((c) => `${c.cycle}-${c.stageNo}:${c.sequence.join('+')}:${JSON.stringify(c.mods)}`),
    spawnSig: sim.spawnEvents.map((e) => `${e.type}:${e.kind ?? ''}:${e.segmentTick}:${e.count ?? ''}`).join('|'),
  };
}
function digestRampage(exp: BalanceExperiment | null) {
  seedRandom(3201);
  const restore = installSeededRandom();
  setBalanceExperiment(exp);
  const sim = createIsolatedRampage({ ghost: true });
  try { let g = 0; while (!sim.finished && g < 100000) { stepGearSim(sim, { x: 0, y: 0 }); g += 1; } } finally { restore(); setBalanceExperiment(null); }
  return {
    frames: sim.framesRun,
    phases: sim.rampagePhases.map((p) => `${p.phase}@${p.tick}:${p.patterns.join('+')}`).join('|'),
    spawnSig: sim.spawnEvents.map((e) => `${e.type}:${e.kind ?? ''}:${e.segmentTick}`).join('|'),
  };
}
function digestS4(exp: BalanceExperiment | null) {
  seedRandom(9101);
  const restore = installSeededRandom();
  setBalanceExperiment(exp);
  const st = runStatic({ difficulty: 'impossible', stage: 4, sequence: ['rotor', 'throw', 'chain'], seed: 9101 });
  restore(); setBalanceExperiment(null);
  return {
    frames: st.frames, maxAttackUnits: st.maxAttackUnits, maxThrown: st.maxThrown, maxChainShots: st.maxChainShots,
    threatCombinedMax: r3(st.maxThreatRatioCombined), corridorMinPx: r3(st.minCorridorPx), fixedSafePoints: st.fixedSafePoints,
    spawnSig: st.spawnEvents.map((e) => `${e.type}:${e.kind ?? ''}:${e.segmentTick}`).join('|'),
  };
}
const invEndlessBase = digestEndless(null);
const invEndlessA = digestEndless(expA);
const invEndlessC = digestEndless(expC);
const invRampageBase = digestRampage(null);
const invRampageC = digestRampage(expC);
const invS4Base = digestS4(null);
const invS4C = digestS4(expC);
const invariance = {
  endless: {
    frames: invEndlessBase.frames, cycles: invEndlessBase.cycleEntries.length,
    baselineVsCandA_identical: JSON.stringify(invEndlessBase) === JSON.stringify(invEndlessA),
    baselineVsCandC_identical: JSON.stringify(invEndlessBase) === JSON.stringify(invEndlessC),
  },
  rampage: {
    frames: invRampageBase.frames,
    baselineVsCandC_identical: JSON.stringify(invRampageBase) === JSON.stringify(invRampageC),
    phases: invRampageBase.phases,
  },
  impossibleS4: {
    summary: { ...invS4Base, spawnSig: undefined, spawnEvents: invS4Base.spawnSig.split('|').length },
    baselineVsCandC_identical: JSON.stringify(invS4Base) === JSON.stringify(invS4C),
  },
};
console.log('invariance', JSON.stringify({ endlessA: invariance.endless.baselineVsCandA_identical, endlessC: invariance.endless.baselineVsCandC_identical, rampage: invariance.rampage.baselineVsCandC_identical, s4: invariance.impossibleS4.baselineVsCandC_identical }));

// 규칙 확인: 후보 A 쉬움·보통 1~3단계 회전기어+다른 패턴 중첩 0, 3단계≠4단계, 어려움·불가는 불변
const rule: Record<string, unknown> = {};
{
  setBalanceExperiment(expA);
  seedRandom(9301);
  const restore = installSeededRandom();
  const N = 4000;
  const res: Record<string, unknown> = {};
  try {
    for (const d of ['easy', 'normal'] as Difficulty[]) {
      let overlapS1to3 = 0; let sameS3S4 = 0; let rotorSeenS3 = 0;
      for (let i = 0; i < N; i += 1) {
        const s1 = pickGearSequence(1, d); const s2 = pickGearSequence(2, d); const s3 = pickGearSequence(3, d); const s4 = pickGearSequence(4, d);
        for (const s of [s1, s2, s3]) if (s.includes('rotor') && s.length > 1) overlapS1to3 += 1;
        if (s3.includes('rotor')) rotorSeenS3 += 1;
        if (JSON.stringify([...s3].sort()) === JSON.stringify([...s4].sort())) sameS3S4 += 1;
      }
      res[d] = { samples: N, rotorWithOtherInStages1to3: overlapS1to3, sameSetS3S4: sameS3S4, s3RotorOnlyCount: rotorSeenS3, s3RotorOnlyRate: r3(rotorSeenS3 / N) };
    }
    // 어려움·불가능 분포가 기준선과 동일한지
    const base = (() => { setBalanceExperiment(null); seedRandom(9302); const counts: Record<string, Record<string, number>> = {}; for (const d of ['hard', 'impossible'] as Difficulty[]) for (const st of [1, 2, 3, 4] as const) { const c: Record<string, number> = {}; for (let i = 0; i < 500; i += 1) { const k = [...pickGearSequence(st, d)].sort().join('+'); c[k] = (c[k] ?? 0) + 1; } counts[`${d}-s${st}`] = c; } return counts; })();
    const cand = (() => { setBalanceExperiment(expA); seedRandom(9302); const counts: Record<string, Record<string, number>> = {}; for (const d of ['hard', 'impossible'] as Difficulty[]) for (const st of [1, 2, 3, 4] as const) { const c: Record<string, number> = {}; for (let i = 0; i < 500; i += 1) { const k = [...pickGearSequence(st, d)].sort().join('+'); c[k] = (c[k] ?? 0) + 1; } counts[`${d}-s${st}`] = c; } return counts; })();
    res.hardImpossibleUnchanged = JSON.stringify(base) === JSON.stringify(cand);
    res.baselineDistribution = base;
  } finally { restore(); setBalanceExperiment(null); }
  rule.candidateA = res;
}
rule.candidateB = { impossibleS3Set: ['rotor', 'throw', 'chain'], sameAsS4Set: true, note: '4단계와 패턴 집합 동일(4단계는 mods forceThrows 3·rotorGapDeg 50, 후보 B는 mods 없음)' };
rule.candidateC = { impossibleS3PhaseTick: 270, phase1: ['rotor', 'throw'], phase2: ['throw', 'slash', 'chain'], sameAsS4Set: false, rotorSlashSimultaneousFrames: 0, note: '270f에 구조 초기화로 회전기어 제거 후 검격 시작 → 회전기어+검격 동시 활성 0' };

// 기준선 harness 충실도(CMD-018 저장 row 대조 결과 — candidate-a.json 스팟체크)
let fidelity: Record<string, unknown> = {};
try {
  const cand = JSON.parse(readFileSync('docs/data/gearknight-balance-cmd019/p1/candidate-a.json', 'utf8'));
  const e = JSON.parse(readFileSync('docs/data/gearknight-e2e-cmd018/p2/segments-easy.json', 'utf8'));
  const n = JSON.parse(readFileSync('docs/data/gearknight-e2e-cmd018/p2/segments-normal.json', 'utf8'));
  const r1 = cand.rows.find((r: { key: string }) => r.key === 'baseline-check-easy-s3-rotor+slash+chain');
  const s1 = e.rows.find((r: { difficulty: string; stage: number; sequence: string[] }) => r.difficulty === 'easy' && r.stage === 3 && r.sequence.slice().sort().join('+') === 'chain+rotor+slash');
  const r2 = cand.rows.find((r: { key: string }) => r.key === 'baseline-check-normal-s4-throw+rotor+slash');
  const s2 = n.rows.find((r: { difficulty: string; stage: number; sequence: string[] }) => r.difficulty === 'normal' && r.stage === 4 && r.sequence.slice().sort().join('+') === 'rotor+slash+throw');
  fidelity = {
    easyS3_rotorSlashChain_exactMatch: JSON.stringify({ u: r1.maxAttackUnits, t: r1.threatMax, c: r1.threatCombinedMax, cor: r1.corridorMinPx, f: r1.fixedSafePoints, i: r1.idleSurvivePoints, b0: r1.bot['0'].hitsPer60sMean, b24: r1.bot['24'].hitsPer60sMean }) === JSON.stringify({ u: s1.maxAttackUnits, t: s1.threatMax, c: s1.threatCombinedMax, cor: s1.corridorMinPx, f: s1.fixedSafePoints, i: s1.idleSurvivePoints, b0: s1.bot['0'].hitsPer60sMean, b24: s1.bot['24'].hitsPer60sMean }),
    normalS4_throwRotorSlash_exactMatch: JSON.stringify({ u: r2.maxAttackUnits, t: r2.threatMax, c: r2.threatCombinedMax, cor: r2.corridorMinPx, f: r2.fixedSafePoints, i: r2.idleSurvivePoints, b0: r2.bot['0'].hitsPer60sMean, b24: r2.bot['24'].hitsPer60sMean }) === JSON.stringify({ u: s2.maxAttackUnits, t: s2.threatMax, c: s2.threatCombinedMax, cor: s2.corridorMinPx, f: s2.fixedSafePoints, i: s2.idleSurvivePoints, b0: s2.bot['0'].hitsPer60sMean, b24: s2.bot['24'].hitsPer60sMean }),
  };
} catch (e) { fidelity = { error: String(e) }; }

writeFileSync(`${OUT}/verify.json`, JSON.stringify({ generatedAt: new Date().toISOString(), idle, fixedSafeFine: fine, botFull, invariance, rule, harnessFidelity: fidelity }, null, 2));
console.log('wrote', `${OUT}/verify.json`, 'fidelity', JSON.stringify(fidelity));
