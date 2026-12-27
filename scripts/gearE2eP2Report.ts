/**
 * CMD-20261225-018 P2 — 4난이도 × 4단계 = 16구간 + 불가능 폭주 계측.
 * 크로노 CMD-015와 동일 격자(8px=3,249점)·시드(정적 9101/9202 · 봇 7101/7202)·반응 지연(0/6/12/18/24/30f)·산식.
 * 실행(파트별로 나눠 실행 후 merge):
 *   node .tmp-test/gearE2eP2Report.mjs easy|normal|hard|impossible|rampage
 *   node .tmp-test/gearE2eP2Report.mjs merge
 * 출력: docs/data/gearknight-e2e-cmd018/p2/segments.json, static-raw.json
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import type { Difficulty } from '../src/game/types';
import { pickGearSequence, seedRandom, installSeededRandom } from './gearE2eHarness';
import type { GearAttackKind } from '../src/game/gearKnight';
import { runStatic, runBotOnWindow, GRID_STEP, type StaticResult, type BotRunResult, type WindowSpec } from './gearE2eMetrics';
import type { BotCfg } from './gearE2eBot';

const OUT_DIR = 'docs/data/gearknight-e2e-cmd018/p2';
mkdirSync(OUT_DIR, { recursive: true });
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const DIFFS: Difficulty[] = ['easy', 'normal', 'hard', 'impossible'];
const STAGES: Array<1 | 2 | 3 | 4> = [1, 2, 3, 4];
const REACTIONS = [0, 6, 12, 18, 24, 30];
const STATIC_SEEDS = [9101, 9202];
const BOT_SEEDS = [7101, 7202];

const PAIRS: GearAttackKind[][] = [['throw', 'slash'], ['throw', 'chain'], ['slash', 'chain']];
const TRIPLES_WITH_ROTOR: GearAttackKind[][] = [['throw', 'rotor', 'slash'], ['throw', 'rotor', 'chain'], ['rotor', 'slash', 'chain'], ['throw', 'slash', 'chain']];
const TRIPLE_ALL: GearAttackKind[][] = [['throw', 'slash', 'chain']];

function canonicalSequences(difficulty: Difficulty, stage: 1 | 2 | 3 | 4): GearAttackKind[][] {
  if (difficulty === 'impossible') {
    if (stage === 1) return [['throw', 'chain']];
    if (stage === 2) return [['throw', 'slash', 'chain']];
    if (stage === 3) return [['rotor', 'throw']];
    return [['rotor', 'throw', 'chain']];
  }
  if (stage === 1) return [['throw']];
  if (stage === 2) return PAIRS;
  if (difficulty === 'hard' && stage <= 3) {
    return stage === 2 ? PAIRS : TRIPLE_ALL;
  }
  if (stage === 4 && difficulty === 'hard') return [['rotor', 'throw'], ['rotor', 'slash'], ['rotor', 'chain']];
  // easy/normal stage 3·4: 4종 중 3종 무작위(회전기어 포함 가능)
  return TRIPLES_WITH_ROTOR;
}

function botCfg(reaction: number): BotCfg {
  return { kind: 'lookahead', reaction, horizon: 18, beam: 14, cap: 24, wallWeight: 0.5 };
}

const part = process.argv[2] ?? 'merge';

// ── 실제 pickGearSequence 분포 검증(모든 파트 공통 · merge에서 기록) ─────────────
function sequenceDistribution(): Record<string, unknown> {
  const res: Record<string, unknown> = {};
  seedRandom(9301);
  const restore = installSeededRandom();
  try {
    for (const difficulty of DIFFS) {
      for (const stage of STAGES) {
        const counts: Record<string, number> = {};
        const N = 4000;
        for (let i = 0; i < N; i += 1) {
          const seq = pickGearSequence(stage, difficulty);
          const key = [...seq].sort().join('+');
          counts[key] = (counts[key] ?? 0) + 1;
        }
        const observedSets = Object.keys(counts).sort();
        const expectedSets = canonicalSequences(difficulty, stage).map((s) => [...s].sort().join('+')).sort();
        res[`${difficulty}-s${stage}`] = {
          observed: Object.fromEntries(Object.entries(counts).map(([k, v]) => [k, r3(v / N)])),
          observedSets, expectedSets,
          setsMatch: JSON.stringify(observedSets) === JSON.stringify(expectedSets),
        };
      }
    }
  } finally { restore(); }
  return res;
}

if (part !== 'merge') {
  const specs: Array<{ difficulty: Difficulty; stage: 1 | 2 | 3 | 4; sequence: GearAttackKind[]; rampage?: boolean }> = [];
  if (part === 'rampage') {
    specs.push({ difficulty: 'impossible', stage: 4, sequence: ['rampage'], rampage: true });
  } else {
    const difficulty = part as Difficulty;
    for (const stage of STAGES) {
      for (const seq of canonicalSequences(difficulty, stage)) specs.push({ difficulty, stage, sequence: seq });
    }
  }
  const rows: Array<Record<string, unknown>> = [];
  const rawStatic: Record<string, unknown> = {};
  const t0 = performance.now();
  for (const sp of specs) {
    const spec: WindowSpec = { difficulty: sp.difficulty, stage: sp.stage, sequence: sp.sequence, rampage: sp.rampage };
    const key = `${sp.difficulty}-s${sp.stage}-${sp.sequence.join('+')}`;
    const statics: StaticResult[] = STATIC_SEEDS.map((seed) => runStatic({ ...spec, seed }));
    rawStatic[key] = statics.map((s, i) => ({
      seed: STATIC_SEEDS[i],
      frames: s.frames, gridPoints: s.gridPoints, gridStep: s.gridStep,
      maxThrown: s.maxThrown, maxChainShots: s.maxChainShots, maxRotors: s.maxRotors, maxChainGearsActive: s.maxChainGearsActive,
      maxSlashes: s.maxSlashes, maxUnfiredSlashes: s.maxUnfiredSlashes, maxActiveSlashes: s.maxActiveSlashes, maxAttackUnits: s.maxAttackUnits,
      meanThrown: r3(s.meanThrown),
      maxThreatRatio: r3(s.maxThreatRatio), maxThreatRatioCombined: r3(s.maxThreatRatioCombined), maxThreatOnSlashFrame: r3(s.maxThreatOnSlashFrame),
      meanThreatRatio: r3(s.meanThreatRatio), slashActiveFrames: s.slashActiveFrames,
      minCorridorPx: r3(s.minCorridorPx), minCorridorFrame: s.minCorridorFrame, meanCorridorPx: r3(s.meanCorridorPx),
      fixedSafePoints: s.fixedSafePoints, fixedSafeRatio: r3(s.fixedSafeRatio), idleSurvivePoints: s.idleSurvivePoints, idleSurviveRatio: r3(s.idleSurviveRatio),
      minIdleHits: s.minIdleHits, bestIdlePoint: s.bestIdlePoint, medianIdleHits: s.medianIdleHits, maxIdleHits: s.maxIdleHits,
      fixedSafeSample: s.fixedSafeSample, maxSequenceLen: s.maxSequenceLen, overlapRatio: r3(s.overlapRatio), spawnCount: s.spawnCount,
      spawnTypes: s.spawnEvents.map((e) => `${e.type}${e.kind ? '/' + e.kind : ''}@${e.segmentTick}`),
      zeroCorridor: s.minCorridorPx <= 0,
    }));
    const bot: Record<string, unknown> = {};
    const botHitSources: Record<string, number> = {};
    for (const reaction of REACTIONS) {
      const runs: BotRunResult[] = BOT_SEEDS.map((seed) => runBotOnWindow({ ...spec, seed, bot: botCfg(reaction) }));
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
      };
      for (const r of runs) for (const [k, v] of Object.entries(r.hitsDetail)) botHitSources[k] = (botHitSources[k] ?? 0) + v;
    }
    const row = {
      difficulty: sp.difficulty, stage: sp.stage, sequence: sp.sequence, rampage: Boolean(sp.rampage), kind: sp.rampage ? 'rampage' : 'sequence',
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
      frames: statics[0].frames,
      maxSequenceLen: Math.max(...statics.map((s) => s.maxSequenceLen)),
      zeroCorridor: statics.some((s) => s.minCorridorPx <= 0),
      bot, botHitSources,
    };
    rows.push(row);
    console.log(`${key}: maxUnits=${row.maxAttackUnits} throw=${row.maxThrown} shots=${row.maxChainShots} rot=${row.maxRotors} cg=${row.maxChainGearsActive} sl=${row.maxSlashes} threat=${row.threatCombinedMax} corridor=${row.corridorMinPx} fixed=${row.fixedSafePoints} idleSurv=${row.idleSurvivePoints} | r0 ${(bot['0'] as { survive: number; hitsPer60sMean: number }).survive}/2 h60=${(bot['0'] as { hitsPer60sMean: number }).hitsPer60sMean} | r12 ${(bot['12'] as { survive: number; hitsPer60sMean: number }).survive}/2 h60=${(bot['12'] as { hitsPer60sMean: number }).hitsPer60sMean} | r24 ${(bot['24'] as { survive: number; hitsPer60sMean: number }).survive}/2 h60=${(bot['24'] as { hitsPer60sMean: number }).hitsPer60sMean} | r30 ${(bot['30'] as { survive: number; hitsPer60sMean: number }).survive}/2 h60=${(bot['30'] as { hitsPer60sMean: number }).hitsPer60sMean}`);
  }
  writeFileSync(`${OUT_DIR}/segments-${part}.json`, JSON.stringify({ part, generatedAt: new Date().toISOString(), rows }, null, 2));
  writeFileSync(`${OUT_DIR}/static-raw-${part}.json`, JSON.stringify(rawStatic, null, 2));
  console.log(`wrote ${OUT_DIR}/segments-${part}.json (${rows.length} rows) in ${Math.round(performance.now() - t0)}ms`);
} else {
  // ── merge: 파트 결합 + 구간 요약 + findings ────────────────────────────────
  type Row = Record<string, unknown> & {
    difficulty: Difficulty; stage: number; sequence: GearAttackKind[]; kind: string; rampage: boolean;
    maxThrown: number; maxChainShots: number; maxRotors: number; maxChainGearsActive: number; maxSlashes: number; maxAttackUnits: number;
    threatMax: number; threatCombinedMax: number; threatSlashFrameMax: number; corridorMinPx: number; corridorMeanPx: number;
    fixedSafePoints: number; fixedSafeRatio: number; idleSurvivePoints: number; minIdleHits: number; medianIdleHits: number; maxIdleHits: number;
    frames: number; zeroCorridor: boolean; maxSequenceLen: number;
    bot: Record<string, { survive: number; runs: number; hitsPer60sMean: number; hitsPer60sMax: number; hitsMean: number; hitsMax: number; hpLeftMean: number; movePxMean: number; minClearanceMin: number }>;
    botHitSources: Record<string, number>;
  };
  const rows: Row[] = [];
  const rawStatic: Record<string, unknown> = {};
  for (const p of ['easy', 'normal', 'hard', 'impossible', 'rampage']) {
    const f = `${OUT_DIR}/segments-${p}.json`;
    if (!existsSync(f)) { console.error('missing part', p); process.exit(1); }
    rows.push(...JSON.parse(readFileSync(f, 'utf8')).rows);
    Object.assign(rawStatic, JSON.parse(readFileSync(`${OUT_DIR}/static-raw-${p}.json`, 'utf8')));
  }
  interface StageSummary {
    difficulty: Difficulty; stage: number; kinds: string[];
    maxThrownWorst: number; maxChainShotsWorst: number; maxRotorsWorst: number; maxChainGearsWorst: number; maxSlashesWorst: number; maxAttackUnitsWorst: number;
    threatWorst: number; threatCombinedWorst: number; threatSlashFrameWorst: number; threatMean: number;
    corridorMinPx: number; corridorMeanPx: number;
    fixedSafeKinds: string[]; idleSurviveKinds: string[]; zeroCorridorKinds: string[];
    fixedSafeRatioWorst: number; idleSurviveRatioWorst: number;
    idleHitsPer60sWorst: number; idleHitsPer60sMean: number;
    overlapRatioMean: number;
    botByReaction: Record<string, { survive: number; runs: number; surviveRate: number; hitsPer60sMean: number; hitsPer60sMax: number; hitsMax: number; movePxMean: number }>;
    botHitSources: Record<string, number>;
  }
  const stageSummaries: StageSummary[] = [];
  for (const difficulty of DIFFS) {
    for (const stage of STAGES) {
      const rs = rows.filter((r) => r.difficulty === difficulty && r.stage === stage && !r.rampage);
      if (!rs.length) continue;
      const botByReaction: StageSummary['botByReaction'] = {};
      for (const reaction of REACTIONS) {
        const survive = rs.reduce((a, r) => a + r.bot[String(reaction)].survive, 0);
        const runs = rs.reduce((a, r) => a + r.bot[String(reaction)].runs, 0);
        botByReaction[String(reaction)] = {
          survive, runs, surviveRate: r3(survive / runs),
          hitsPer60sMean: r3(rs.reduce((a, r) => a + r.bot[String(reaction)].hitsPer60sMean, 0) / rs.length),
          hitsPer60sMax: r3(Math.max(...rs.map((r) => r.bot[String(reaction)].hitsPer60sMean))),
          hitsMax: Math.max(...rs.map((r) => r.bot[String(reaction)].hitsMax)),
          movePxMean: Math.round(rs.reduce((a, r) => a + r.bot[String(reaction)].movePxMean, 0) / rs.length),
        };
      }
      const hitSources: Record<string, number> = {};
      for (const r of rs) for (const [k, v] of Object.entries(r.botHitSources)) hitSources[k] = (hitSources[k] ?? 0) + v;
      const idleRates = rs.map((r) => r.medianIdleHits * (3600 / r.frames));
      stageSummaries.push({
        difficulty, stage,
        kinds: rs.map((r) => r.sequence.join('+')),
        maxThrownWorst: Math.max(...rs.map((r) => r.maxThrown)),
        maxChainShotsWorst: Math.max(...rs.map((r) => r.maxChainShots)),
        maxRotorsWorst: Math.max(...rs.map((r) => r.maxRotors)),
        maxChainGearsWorst: Math.max(...rs.map((r) => r.maxChainGearsActive)),
        maxSlashesWorst: Math.max(...rs.map((r) => r.maxSlashes)),
        maxAttackUnitsWorst: Math.max(...rs.map((r) => r.maxAttackUnits)),
        threatWorst: r3(Math.max(...rs.map((r) => r.threatMax))),
        threatCombinedWorst: r3(Math.max(...rs.map((r) => r.threatCombinedMax))),
        threatSlashFrameWorst: r3(Math.max(...rs.map((r) => r.threatSlashFrameMax))),
        threatMean: r3(rs.reduce((a, r) => a + r.threatCombinedMax, 0) / rs.length),
        corridorMinPx: r3(Math.min(...rs.map((r) => r.corridorMinPx))),
        corridorMeanPx: r3(rs.reduce((a, r) => a + r.corridorMeanPx, 0) / rs.length),
        fixedSafeKinds: rs.filter((r) => r.fixedSafePoints > 0).map((r) => r.sequence.join('+')),
        idleSurviveKinds: rs.filter((r) => r.idleSurvivePoints > 0).map((r) => r.sequence.join('+')),
        zeroCorridorKinds: rs.filter((r) => r.zeroCorridor).map((r) => r.sequence.join('+')),
        fixedSafeRatioWorst: r3(Math.max(...rs.map((r) => r.fixedSafeRatio))),
        idleSurviveRatioWorst: r3(Math.max(...rs.map((r) => r.idleSurvivePoints > 0 ? (r.idleSurvivePoints / 3249) : 0))),
        idleHitsPer60sWorst: r3(Math.max(...idleRates)),
        idleHitsPer60sMean: r3(idleRates.reduce((a, b) => a + b, 0) / idleRates.length),
        overlapRatioMean: r3(rs.reduce((a, r) => a + (r.maxSequenceLen >= 2 ? 1 : 0), 0) / rs.length),
        botByReaction, botHitSources: hitSources,
      });
    }
  }
  const findings: Array<{ id: string; kind: string; detail: string; data?: unknown }> = [];
  for (const stage of STAGES) {
    const imp = stageSummaries.find((s) => s.difficulty === 'impossible' && s.stage === stage)!;
    const hard = stageSummaries.find((s) => s.difficulty === 'hard' && s.stage === stage)!;
    const flags = {
      r0: imp.botByReaction['0'].hitsPer60sMean < hard.botByReaction['0'].hitsPer60sMean,
      r12: imp.botByReaction['12'].hitsPer60sMean < hard.botByReaction['12'].hitsPer60sMean,
      r24: imp.botByReaction['24'].hitsPer60sMean < hard.botByReaction['24'].hitsPer60sMean,
      threat: imp.threatCombinedWorst < hard.threatCombinedWorst,
      corridor: imp.corridorMinPx > hard.corridorMinPx,
    };
    findings.push({
      id: `inversion-impossible-vs-hard-stage${stage}`, kind: 'difficulty-inversion-scan',
      detail: `S${stage}: impossible r0 ${imp.botByReaction['0'].hitsPer60sMean} vs hard ${hard.botByReaction['0'].hitsPer60sMean} · r12 ${imp.botByReaction['12'].hitsPer60sMean} vs ${hard.botByReaction['12'].hitsPer60sMean} · r24 ${imp.botByReaction['24'].hitsPer60sMean} vs ${hard.botByReaction['24'].hitsPer60sMean} · threat ${imp.threatCombinedWorst} vs ${hard.threatCombinedWorst} · corridorMin ${imp.corridorMinPx} vs ${hard.corridorMinPx}`,
      data: { flags, flagCount: Object.values(flags).filter(Boolean).length },
    });
  }
  for (const difficulty of DIFFS) {
    const seq = STAGES.map((st) => stageSummaries.find((s) => s.difficulty === difficulty && s.stage === st)!);
    for (let i = 1; i < seq.length; i += 1) {
      const prev = seq[i - 1];
      const cur = seq[i];
      const drops = {
        threat: cur.threatCombinedWorst < prev.threatCombinedWorst,
        r0: cur.botByReaction['0'].hitsPer60sMean < prev.botByReaction['0'].hitsPer60sMean,
        r12: cur.botByReaction['12'].hitsPer60sMean < prev.botByReaction['12'].hitsPer60sMean,
        r24: cur.botByReaction['24'].hitsPer60sMean < prev.botByReaction['24'].hitsPer60sMean,
        corridor: cur.corridorMinPx > prev.corridorMinPx,
      };
      findings.push({
        id: `stage-drop-${difficulty}-s${prev.stage}-to-s${cur.stage}`, kind: 'stage-progression-scan',
        detail: `${difficulty} S${prev.stage}→S${cur.stage}: threat ${prev.threatCombinedWorst}→${cur.threatCombinedWorst} · r0 ${prev.botByReaction['0'].hitsPer60sMean}→${cur.botByReaction['0'].hitsPer60sMean} · r12 ${prev.botByReaction['12'].hitsPer60sMean}→${cur.botByReaction['12'].hitsPer60sMean} · corridorMin ${prev.corridorMinPx}→${cur.corridorMinPx} · units ${prev.maxAttackUnitsWorst}→${cur.maxAttackUnitsWorst}`,
        data: { drops },
      });
    }
  }
  // 설계 요청 대조: 쉬움·보통 및 어려움 1~3단계 회전기어 불필요 중첩 금지 / 어려움 4단계 회전+1종 / 불능 강화 복합
  const rotorRule: Array<Record<string, unknown>> = [];
  for (const difficulty of DIFFS) {
    for (const stage of STAGES) {
      const seqs = canonicalSequences(difficulty, stage);
      const withRotor = seqs.filter((s) => s.includes('rotor'));
      rotorRule.push({
        difficulty, stage, sequences: seqs.map((s) => s.join('+')),
        rotorSequences: withRotor.map((s) => s.join('+')),
        containsRotor: withRotor.length > 0,
        maxOtherPatternsWithRotor: withRotor.length ? Math.max(...withRotor.map((s) => s.length - 1)) : 0,
      });
    }
  }
  for (const r of rows) {
    if (r.fixedSafePoints > 0) findings.push({ id: `fixed-safe-${r.difficulty}-s${r.stage}-${r.sequence.join('+')}`, kind: 'fixed-safe-spot', detail: `고정 무피격 위치 ${r.fixedSafePoints}개(8px 격자)`, data: { fixedSafePoints: r.fixedSafePoints, idleSurvivePoints: r.idleSurvivePoints, minIdleHits: r.minIdleHits } });
    if (r.zeroCorridor) findings.push({ id: `zero-corridor-${r.difficulty}-s${r.stage}-${r.sequence.join('+')}`, kind: 'unavoidable-overlap', detail: '최소 회피 통로 0px 이하 프레임 존재', data: { corridorMinPx: r.corridorMinPx } });
  }
  const summary = {
    generatedAt: new Date().toISOString(),
    baseline: { commit: '1d5b050', headSrc: 'af38d23', live: 'Beta 6.3.7', originMain: '1d5b050' },
    method: {
      gridStep: GRID_STEP, gridPoints: 3249, staticSeeds: STATIC_SEEDS, botSeeds: BOT_SEEDS, reactionsFrames: REACTIONS,
      bot: 'lookahead horizon 18 · beam 14 · cap 24 · wallWeight 0.5 · 반응 지연=새 기어/회전기어/연쇄 기어/검격 예고 인식까지 프레임 (CMD-015와 동일 파라미터)',
      threatDef: '그 프레임에 실제 피해를 주는 것: 던진 기어(r12)·톱니 탄환(r9)·연쇄 기어(r24 engaged)·회전기어 이빨 호·발사되어 잔류 중인 검격 띠(residue>0). 여유=피해 표면까지 px(상한 48). 회피 통로=24px 격자 최대 여유×2(상한 없음).',
      note: '봇 성공률은 사람 클리어 확률이 아니며, 정적 분석은 ghost 플레이어(피격·제거 없음) 기준이다. 시퀀스 순서 변형(예: easy S4 24순열)은 동일 집합으로 묶어 대표 순서 1개로 계측했다 — 순서는 난수 소비 순서만 바꾸고 동시 실행 패턴 집합은 같다.',
      sequenceDistribution: sequenceDistribution(),
    },
    rows, stageSummaries, rotorRule, findings,
  };
  writeFileSync(`${OUT_DIR}/segments.json`, JSON.stringify(summary, null, 2));
  writeFileSync(`${OUT_DIR}/static-raw.json`, JSON.stringify(rawStatic, null, 2));
  console.log(`merged ${rows.length} rows, ${stageSummaries.length} stage summaries, ${findings.length} findings`);
  for (const s of stageSummaries) {
    console.log(`[${s.difficulty} S${s.stage}] kinds=${s.kinds.join(',')} | units ${s.maxAttackUnitsWorst} (thrown ${s.maxThrownWorst}/shots ${s.maxChainShotsWorst}/rotor ${s.maxRotorsWorst}/chainGear ${s.maxChainGearsWorst}/slash ${s.maxSlashesWorst}) | threat ${s.threatCombinedWorst} (slashFrame ${s.threatSlashFrameWorst}) | corridorMin ${s.corridorMinPx}px | fixedSafe ${s.fixedSafeKinds.length}/${s.kinds.length} worst ${s.fixedSafeRatioWorst} | idleSurvive ${s.idleSurviveKinds.length}/${s.kinds.length} | idle60s ${s.idleHitsPer60sWorst} | bot r0 ${s.botByReaction['0'].survive}/${s.botByReaction['0'].runs} h60=${s.botByReaction['0'].hitsPer60sMean} | r12 ${s.botByReaction['12'].survive}/${s.botByReaction['12'].runs} h60=${s.botByReaction['12'].hitsPer60sMean} | r24 ${s.botByReaction['24'].survive}/${s.botByReaction['24'].runs} h60=${s.botByReaction['24'].hitsPer60sMean} | r30 ${s.botByReaction['30'].survive}/${s.botByReaction['30'].runs} h60=${s.botByReaction['30'].hitsPer60sMean} | zeroCorr=${s.zeroCorridorKinds.join(',') || '없음'}`);
  }
  console.log('rotorRule', JSON.stringify(rotorRule));
  console.log('findings', JSON.stringify(findings.filter((f) => f.kind !== 'fixed-safe-spot').map((f) => `${f.id}: ${f.detail}`)));
}
function r2(v: number): number { return Math.round(v * 100) / 100; }
