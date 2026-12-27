/**
 * CMD-20261225-019 — P1(쉬움·보통 후보 A) + P2(불가능 3단계 후보 B/C) 동일 조건 비교 계측.
 *
 * CMD-20261225-018 P2Report와 같은 격자(8px=3,249점)·시드(정적 9101/9202 · 봇 7101/7202)·
 * 반응 지연(0/6/12/18/24/30f)·산식을 그대로 재사용한다. 하네스(`gearE2eHarness.ts`)는
 * CMD-019 후보 분기(`setBalanceExperiment`)만 추가했고 기본(null)은 기준선과 동일하다.
 *
 * 실행:
 *   npx esbuild scripts/gearBalanceCmd019Segments.ts --bundle --platform=node --format=esm --outfile=.tmp-test/gearBalanceCmd019Segments.mjs
 *   node .tmp-test/gearBalanceCmd019Segments.mjs all
 * 출력: docs/data/gearknight-balance-cmd019/p1/candidate-a.json · p2/impossible-s3.json
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { Difficulty } from '../src/game/types';
import {
  pickGearSequence,
  seedRandom,
  installSeededRandom,
  setBalanceExperiment,
  type BalanceExperiment,
} from './gearE2eHarness';
import type { GearAttackKind, GearMods } from '../src/game/gearKnight';
import { runStatic, runBotOnWindow, type WindowSpec, type StaticResult, type BotRunResult } from './gearE2eMetrics';
import { BOT_BASE } from './gearE2eBot';

const OUT_P1 = 'docs/data/gearknight-balance-cmd019/p1';
const OUT_P2 = 'docs/data/gearknight-balance-cmd019/p2';
const OUT_BASE = 'docs/data/gearknight-e2e-cmd018/p2';
mkdirSync(OUT_P1, { recursive: true });
mkdirSync(OUT_P2, { recursive: true });

const r3 = (v: number) => Math.round(v * 1000) / 1000;
const r2 = (v: number) => Math.round(v * 100) / 100;
const REACTIONS = [0, 6, 12, 18, 24, 30];
const STATIC_SEEDS = [9101, 9202];
const BOT_SEEDS = [7101, 7202];

type K = GearAttackKind;

interface Spec {
  key: string;
  difficulty: Difficulty;
  stage: 1 | 2 | 3 | 4;
  sequence: K[];
  exp: BalanceExperiment | null;
  mods?: GearMods;
  note?: string;
}

function botCfg(reaction: number) {
  return { kind: 'lookahead' as const, reaction, horizon: 18, beam: 14, cap: 24, wallWeight: 0.5 };
}

function measureRow(sp: Spec): Record<string, unknown> {
  setBalanceExperiment(sp.exp);
  const t0 = performance.now();
  const win: WindowSpec = { difficulty: sp.difficulty, stage: sp.stage, sequence: sp.sequence, mods: sp.mods as never };
  const statics: StaticResult[] = STATIC_SEEDS.map((seed) => runStatic({ ...win, seed }));
  const bot: Record<string, unknown> = {};
  const botHitSources: Record<string, number> = {};
  for (const reaction of REACTIONS) {
    const runs: BotRunResult[] = BOT_SEEDS.map((seed) => runBotOnWindow({ ...win, seed, bot: botCfg(reaction) }));
    const survive = runs.filter((r) => r.survived).length;
    const rates = runs.map((r) => r.hits / (r.frames / 3600));
    const hits = runs.map((r) => r.hits);
    bot[String(reaction)] = {
      survive, runs: runs.length,
      hitsMean: r3(hits.reduce((a, b) => a + b, 0) / runs.length),
      hitsPer60sMean: r3(rates.reduce((a, b) => a + b, 0) / rates.length),
      hitsMax: Math.max(...hits),
      hpLeftMean: r3(runs.reduce((a, b) => a + b.hpLeft, 0) / runs.length),
      movePxMean: Math.round(runs.reduce((a, b) => a + b.movePx, 0) / runs.length),
      minClearanceMin: r2(Math.min(...runs.map((r) => r.minClearance))),
      hitSources: runs.map((r) => r.hitsDetail),
    };
    for (const r of runs) for (const [k, v] of Object.entries(r.hitsDetail)) botHitSources[k] = (botHitSources[k] ?? 0) + v;
  }
  const row = {
    key: sp.key, difficulty: sp.difficulty, stage: sp.stage, sequence: sp.sequence, mods: sp.mods ?? null,
    experiment: sp.exp?.name ?? 'baseline', note: sp.note ?? null,
    staticRuns: statics.length,
    maxThrown: Math.max(...statics.map((s) => s.maxThrown)),
    maxChainShots: Math.max(...statics.map((s) => s.maxChainShots)),
    maxRotors: Math.max(...statics.map((s) => s.maxRotors)),
    maxChainGearsActive: Math.max(...statics.map((s) => s.maxChainGearsActive)),
    maxSlashes: Math.max(...statics.map((s) => s.maxSlashes)),
    maxAttackUnits: Math.max(...statics.map((s) => s.maxAttackUnits)),
    meanThrown: r3(statics.reduce((a, s) => a + s.meanThrown, 0) / statics.length),
    threatMax: r3(Math.max(...statics.map((s) => s.maxThreatRatio))),
    threatCombinedMax: r3(Math.max(...statics.map((s) => s.maxThreatRatioCombined))),
    threatSlashFrameMax: r3(Math.max(...statics.map((s) => s.maxThreatOnSlashFrame))),
    meanThreatRatio: r3(statics.reduce((a, s) => a + s.meanThreatRatio, 0) / statics.length),
    corridorMinPx: r3(Math.min(...statics.map((s) => s.minCorridorPx))),
    corridorMeanPx: r3(statics.reduce((a, s) => a + s.meanCorridorPx, 0) / statics.length),
    fixedSafePoints: Math.max(...statics.map((s) => s.fixedSafePoints)),
    fixedSafeRatio: r3(Math.max(...statics.map((s) => s.fixedSafeRatio))),
    idleSurvivePoints: Math.max(...statics.map((s) => s.idleSurvivePoints)),
    minIdleHits: Math.min(...statics.map((s) => s.minIdleHits)),
    medianIdleHits: Math.round(statics.reduce((a, s) => a + s.medianIdleHits, 0) / statics.length),
    maxIdleHits: Math.max(...statics.map((s) => s.maxIdleHits)),
    idleHitsPer60sMedian: r3(statics.reduce((a, s) => a + s.medianIdleHits * (3600 / s.frames), 0) / statics.length),
    frames: statics[0].frames,
    zeroCorridor: statics.some((s) => s.minCorridorPx <= 0),
    spawnTypes: statics[0].spawnEvents.map((e) => `${e.type}${e.kind ? '/' + e.kind : ''}@${e.segmentTick}`),
    spawnCount: statics[0].spawnEvents.length,
    bot, botHitSources,
  };
  console.log(`${sp.key.padEnd(34)} units=${row.maxAttackUnits} threat=${row.threatMax} comb=${row.threatCombinedMax} slash=${row.threatSlashFrameMax} corr=${row.corridorMinPx} fixed=${row.fixedSafePoints}(${row.fixedSafeRatio}) idle=${row.idleSurvivePoints} medH=${row.medianIdleHits} | r0 ${(bot['0'] as { survive: number; hitsPer60sMean: number }).survive}/2 h60=${(bot['0'] as { survive: number; hitsPer60sMean: number }).hitsPer60sMean} r12 ${(bot['12'] as { survive: number; hitsPer60sMean: number }).survive}/2 ${(bot['12'] as { hitsPer60sMean: number }).hitsPer60sMean} r24 ${(bot['24'] as { survive: number; hitsPer60sMean: number }).survive}/2 ${(bot['24'] as { hitsPer60sMean: number }).hitsPer60sMean} r30 ${(bot['30'] as { survive: number; hitsPer60sMean: number }).survive}/2 ${(bot['30'] as { hitsPer60sMean: number }).hitsPer60sMean} | ${Math.round(performance.now() - t0)}ms`);
  setBalanceExperiment(null);
  return row;
}

function aggregate(rows: Array<Record<string, unknown>>) {
  const rs = rows as Array<{
    sequence: K[]; maxThrown: number; maxChainShots: number; maxRotors: number; maxChainGearsActive: number; maxSlashes: number; maxAttackUnits: number;
    threatMax: number; threatCombinedMax: number; threatSlashFrameMax: number; corridorMinPx: number; corridorMeanPx: number;
    fixedSafePoints: number; fixedSafeRatio: number; idleSurvivePoints: number; medianIdleHits: number; maxIdleHits: number; minIdleHits: number; frames: number; zeroCorridor: boolean;
    bot: Record<string, { survive: number; runs: number; hitsPer60sMean: number; hitsPer60sMax: number; hitsMax: number }>;
    botHitSources: Record<string, number>;
  }>;
  const botByReaction: Record<string, unknown> = {};
  for (const reaction of REACTIONS) {
    const survive = rs.reduce((a, r) => a + r.bot[String(reaction)].survive, 0);
    const runs = rs.reduce((a, r) => a + r.bot[String(reaction)].runs, 0);
    botByReaction[String(reaction)] = {
      survive, runs, surviveRate: r3(survive / runs),
      hitsPer60sMean: r3(rs.reduce((a, r) => a + r.bot[String(reaction)].hitsPer60sMean, 0) / rs.length),
      hitsPer60sMax: r3(Math.max(...rs.map((r) => r.bot[String(reaction)].hitsPer60sMax))),
      hitsMax: Math.max(...rs.map((r) => r.bot[String(reaction)].hitsMax)),
    };
  }
  const hitSources: Record<string, number> = {};
  for (const r of rs) for (const [k, v] of Object.entries(r.botHitSources)) hitSources[k] = (hitSources[k] ?? 0) + v;
  return {
    kinds: rs.map((r) => r.sequence.join('+')),
    maxAttackUnitsWorst: Math.max(...rs.map((r) => r.maxAttackUnits)),
    maxThrownWorst: Math.max(...rs.map((r) => r.maxThrown)),
    maxChainShotsWorst: Math.max(...rs.map((r) => r.maxChainShots)),
    maxRotorsWorst: Math.max(...rs.map((r) => r.maxRotors)),
    maxChainGearsWorst: Math.max(...rs.map((r) => r.maxChainGearsActive)),
    maxSlashesWorst: Math.max(...rs.map((r) => r.maxSlashes)),
    threatWorst: r3(Math.max(...rs.map((r) => r.threatMax))),
    threatCombinedWorst: r3(Math.max(...rs.map((r) => r.threatCombinedMax))),
    threatSlashFrameWorst: r3(Math.max(...rs.map((r) => r.threatSlashFrameMax))),
    corridorMinPx: r3(Math.min(...rs.map((r) => r.corridorMinPx))),
    corridorMeanPx: r3(rs.reduce((a, r) => a + r.corridorMeanPx, 0) / rs.length),
    fixedSafeRatioWorst: r3(Math.max(...rs.map((r) => r.fixedSafeRatio))),
    fixedSafeRatioMin: r3(Math.min(...rs.map((r) => r.fixedSafeRatio))),
    idleSurviveRatioMax: r3(Math.max(...rs.map((r) => r.idleSurvivePoints / 3249))),
    idleHitsPer60sWorst: r3(Math.max(...rs.map((r) => r.medianIdleHits * (3600 / r.frames)))),
    zeroCorridorKinds: rs.filter((r) => r.zeroCorridor).map((r) => r.sequence.join('+')),
    botByReaction, botHitSources: hitSources,
  };
}

function distribution(difficulty: Difficulty, stage: 1 | 2 | 3 | 4, exp: BalanceExperiment | null, n = 4000) {
  setBalanceExperiment(exp);
  seedRandom(9301);
  const restore = installSeededRandom();
  const counts: Record<string, number> = {};
  try {
    for (let i = 0; i < n; i += 1) {
      const seq = pickGearSequence(stage, difficulty);
      const key = [...seq].sort().join('+');
      counts[key] = (counts[key] ?? 0) + 1;
    }
  } finally { restore(); setBalanceExperiment(null); }
  return Object.fromEntries(Object.entries(counts).map(([k, v]) => [k, r3(v / n)]));
}

const mode = process.argv[2] ?? 'all';

// ── P1: 쉬움·보통 후보 A ─────────────────────────────────────────────────────
if (mode === 'all' || mode === 'p1') {
  const expA: BalanceExperiment = { name: 'candidateA', candidateA: true };
  const specs: Spec[] = [
    { key: 'easy-s3-rotor', difficulty: 'easy', stage: 3, sequence: ['rotor'], exp: expA, note: '후보 A: 3단계 회전기어 단독(easy 1대)' },
    { key: 'easy-s4-throw+slash+chain', difficulty: 'easy', stage: 4, sequence: ['throw', 'slash', 'chain'], exp: expA, note: '후보 A: 4단계 회전 제외 복합' },
    { key: 'normal-s3-rotor', difficulty: 'normal', stage: 3, sequence: ['rotor'], exp: expA, note: '후보 A: 3단계 회전기어 단독(normal 2대 — 기존 rotorCount)' },
    { key: 'normal-s3-rotor-1rotor-sens', difficulty: 'normal', stage: 3, sequence: ['rotor'], exp: expA, mods: { extraRotors: -1 }, note: '감도: normal 3단계 회전기어 1대(extraRotors -1)' },
    { key: 'normal-s4-throw+slash+chain', difficulty: 'normal', stage: 4, sequence: ['throw', 'slash', 'chain'], exp: expA, note: '후보 A: 4단계 회전 제외 복합' },
    // 하네스 기준선 충실도 스팟 체크(CMD-018 저장 row와 수치 일치 확인용)
    { key: 'baseline-check-easy-s3-rotor+slash+chain', difficulty: 'easy', stage: 3, sequence: ['rotor', 'slash', 'chain'], exp: null, note: '기준선 충실도 스팟 체크' },
    { key: 'baseline-check-normal-s4-throw+rotor+slash', difficulty: 'normal', stage: 4, sequence: ['throw', 'rotor', 'slash'], exp: null, note: '기준선 충실도 스팟 체크' },
  ];
  const rows: Array<Record<string, unknown>> = [];
  for (const sp of specs) rows.push(measureRow(sp));
  const candidateRows = rows.filter((r) => (r.experiment as string) === 'candidateA');
  const p1 = {
    generatedAt: new Date().toISOString(),
    baseline: { commit: '1d5b050', headSrc: 'af38d23', live: 'Beta 6.3.7' },
    experiment: {
      name: 'candidateA', code: 'commit 1a4480e (src/components/GearKnightBattle.tsx pickGearSequence)',
      rule: '쉬움·보통: S1 throw / S2 회전 제외 2종(기존) / S3 [rotor] / S4 [throw,slash,chain]. 어려움·불가능·무한·연습 불변.',
    },
    sequences: {
      easy: { s1: distribution('easy', 1, expA), s2: distribution('easy', 2, expA), s3: distribution('easy', 3, expA), s4: distribution('easy', 4, expA) },
      normal: { s1: distribution('normal', 1, expA), s2: distribution('normal', 2, expA), s3: distribution('normal', 3, expA), s4: distribution('normal', 4, expA) },
      hardUnchanged: { s3: distribution('hard', 3, expA), s4: distribution('hard', 4, expA) },
    },
    rows,
    summaries: {
      'easy-s3': aggregate(candidateRows.filter((r) => r.key === 'easy-s3-rotor')),
      'easy-s4': aggregate(candidateRows.filter((r) => r.key === 'easy-s4-throw+slash+chain')),
      'normal-s3': aggregate(candidateRows.filter((r) => r.key === 'normal-s3-rotor')),
      'normal-s4': aggregate(candidateRows.filter((r) => r.key === 'normal-s4-throw+slash+chain')),
    },
  };
  writeFileSync(`${OUT_P1}/candidate-a.json`, JSON.stringify(p1, null, 2));
  console.log('wrote', `${OUT_P1}/candidate-a.json`);
}

// ── P2: 불가능 3단계 후보 B / C ─────────────────────────────────────────────
if (mode === 'all' || mode === 'p2') {
  const expC = (tick: number, seq: K[]): BalanceExperiment => ({ name: `C-phase@${tick}->${seq.join('')}`, impossibleS3Phases: [{ tick, sequence: seq }] });
  const specs: Spec[] = [
    { key: 'baseline-s3-rotor+throw', difficulty: 'impossible', stage: 3, sequence: ['rotor', 'throw'], exp: null, note: '기준선 A(재실행 — CMD-018 대조)' },
    { key: 'baseline-s2-throw+slash+chain', difficulty: 'impossible', stage: 2, sequence: ['throw', 'slash', 'chain'], exp: null, note: '기준선 압박 곡선 참조(재실행)' },
    { key: 'baseline-s4-rotor+throw+chain', difficulty: 'impossible', stage: 4, sequence: ['rotor', 'throw', 'chain'], exp: null, note: '기준선 4단계 참조(재실행)' },
    { key: 'B0-rotor+throw+chain', difficulty: 'impossible', stage: 3, sequence: ['rotor', 'throw', 'chain'], exp: { name: 'B0', impossibleStage3: 'B' }, note: '후보 B(커밋 574debe): 3종 복합·mods 없음(기본 gap45·4발)' },
    { key: 'B1-force3', difficulty: 'impossible', stage: 3, sequence: ['rotor', 'throw', 'chain'], exp: { name: 'B1', impossibleStage3: 'B', impossibleS3Mods: { forceThrows: 3 } }, note: '감도: 후보 B + forceThrows 3' },
    { key: 'B2-force2', difficulty: 'impossible', stage: 3, sequence: ['rotor', 'throw', 'chain'], exp: { name: 'B2', impossibleStage3: 'B', impossibleS3Mods: { forceThrows: 2 } }, note: '감도: 후보 B + forceThrows 2' },
    { key: 'B3-force2-gap50', difficulty: 'impossible', stage: 3, sequence: ['rotor', 'throw', 'chain'], exp: { name: 'B3', impossibleStage3: 'B', impossibleS3Mods: { forceThrows: 2, rotorGapDeg: 50 } }, note: '감도: 후보 B + forceThrows 2·gap50' },
    { key: 'B4-force3-gap50', difficulty: 'impossible', stage: 3, sequence: ['rotor', 'throw', 'chain'], exp: { name: 'B4', impossibleStage3: 'B', impossibleS3Mods: { forceThrows: 3, rotorGapDeg: 50 } }, note: '감도: 후보 B + 4단계와 동일 mods(S4와 동일 구성)' },
    { key: 'C-phase270-TSC', difficulty: 'impossible', stage: 3, sequence: ['rotor', 'throw'], exp: expC(270, ['throw', 'slash', 'chain']), note: '후보 C(커밋 514ba93): 0~270f 회전기어+투척 → 270f 구조 초기화 후 투척+검격+톱니' },
    { key: 'C-phase240-TSC', difficulty: 'impossible', stage: 3, sequence: ['rotor', 'throw'], exp: expC(240, ['throw', 'slash', 'chain']), note: '감도: 전환 240f' },
    { key: 'C-phase300-TSC', difficulty: 'impossible', stage: 3, sequence: ['rotor', 'throw'], exp: expC(300, ['throw', 'slash', 'chain']), note: '감도: 전환 300f' },
    { key: 'C-phase330-TSC', difficulty: 'impossible', stage: 3, sequence: ['rotor', 'throw'], exp: expC(330, ['throw', 'slash', 'chain']), note: '감도: 전환 330f' },
    { key: 'C-chain@210-delayed', difficulty: 'impossible', stage: 3, sequence: ['rotor', 'throw'], exp: { name: 'C-chain@210', impossibleS3Schedule: [{ tick: 210, kind: 'chain' }] }, note: '감도: 회전+투척 유지 + 210f에 톱니 1회 합류' },
    { key: 'C-phase270-TS', difficulty: 'impossible', stage: 3, sequence: ['rotor', 'throw'], exp: expC(270, ['throw', 'slash']), note: '감도: 2부 투척+검격' },
    { key: 'C-phase270-TC', difficulty: 'impossible', stage: 3, sequence: ['rotor', 'throw'], exp: expC(270, ['throw', 'chain']), note: '감도: 2부 투척+톱니' },
  ];
  const rows: Array<Record<string, unknown>> = [];
  for (const sp of specs) rows.push(measureRow(sp));
  const p2 = {
    generatedAt: new Date().toISOString(),
    baseline: { commit: '1d5b050', headSrc: 'af38d23', live: 'Beta 6.3.7' },
    experiments: {
      B: 'commit 574debe — pickGearSequence impossible stage3 → [rotor,throw,chain] (mods 변경 없음)',
      C: 'commit 514ba93 — 불가능 3단계 제한적 2부 시간표: segmentTick 270에서 gk 초기화 후 attackSequence [throw,slash,chain] 가동(검격·톱니 450f 재가동)',
    },
    rows,
    distributions: {
      baselineImpossibleS3: distribution('impossible', 3, null, 100),
      B: distribution('impossible', 3, { name: 'B0', impossibleStage3: 'B' }, 100),
    },
    baselineReference: JSON.parse(readFileSync(`${OUT_BASE}/segments.json`, 'utf8')).stageSummaries
      .filter((s: { difficulty: string; kinds: string[] }) => s.difficulty === 'impossible' || (s.difficulty === 'hard' && (s.stage === 3 || s.stage === 4)))
      .map((s: Record<string, unknown>) => ({ difficulty: s.difficulty, stage: s.stage, kinds: s.kinds, threatCombinedWorst: s.threatCombinedWorst, threatSlashFrameWorst: s.threatSlashFrameWorst, corridorMinPx: s.corridorMinPx, fixedSafeRatioWorst: s.fixedSafeRatioWorst, idleHitsPer60sWorst: s.idleHitsPer60sWorst, maxAttackUnitsWorst: s.maxAttackUnitsWorst, botByReaction: s.botByReaction })),
  };
  writeFileSync(`${OUT_P2}/impossible-s3.json`, JSON.stringify(p2, null, 2));
  console.log('wrote', `${OUT_P2}/impossible-s3.json`);
}

setBalanceExperiment(null);
