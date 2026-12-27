/**
 * CMD-20261225-015 P2 — 4난이도 × 4단계 = 16구간 계측.
 * 실행: esbuild scripts/chronoE2eP2Report.ts --bundle --platform=node --format=esm --outfile=.tmp-test/chronoE2eP2Report.mjs && node .tmp-test/chronoE2eP2Report.mjs
 * 출력: docs/data/chrono-e2e-cmd015/p2/segments.json, static-raw.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import type { AttackKind, Difficulty } from '../src/game/types';
import { stageKindPool } from './chronoE2eHarness';
import { runStatic, runBotOnWindow, GRID_STEP, type StaticResult, type BotRunResult } from './chronoE2eMetrics';
import type { BotCfg } from './chronoE2eBot';

const OUT_DIR = 'docs/data/chrono-e2e-cmd015/p2';
mkdirSync(OUT_DIR, { recursive: true });

const DIFFS: Difficulty[] = ['easy', 'normal', 'hard', 'impossible'];
const STAGES: Array<1 | 2 | 3 | 4> = [1, 2, 3, 4];
const REACTIONS = [0, 6, 12, 18, 24, 30];
const STATIC_SEEDS = [9101, 9202];
const BOT_SEEDS = [7101, 7202];

function botCfg(reaction: number): BotCfg {
  return { kind: 'lookahead', reaction, horizon: 18, beam: 14, cap: 24, wallWeight: 0.5 };
}

const r3 = (v: number) => Math.round(v * 1000) / 1000;

interface KindAggregate {
  difficulty: Difficulty;
  stage: number;
  kind: AttackKind;
  staticRuns: number;
  maxBullets: number;
  meanBullets: number;
  threatMax: number;
  threatCombinedMax: number;
  threatBladeFrameMax: number;
  corridorMinPx: number;
  corridorCapped: boolean;
  corridorMeanPx: number;
  fixedSafePoints: number;
  idleSurvivePoints: number;
  minIdleHits: number;
  medianIdleHits: number;
  maxIdleHits: number;
  liveWavesMax: number;
  overlapRatio: number;
  bladeStrikeFrames: number;
  spawnCount: number;
  bot: Record<string, { survive: number; runs: number; hitsMean: number; hitsPer60sMean: number; hitsMax: number; hpLeftMean: number; movePxMean: number; }>;
  botHitSources: Record<string, number>;
  fixedSafeFlag: boolean;
  idleSurviveFlag: boolean;
  zeroCorridorFlag: boolean;
}

const rawStatic: Record<string, unknown> = {};
const rows: KindAggregate[] = [];

const t0 = performance.now();
for (const difficulty of DIFFS) {
  for (const stage of STAGES) {
    const kinds = stageKindPool(difficulty, stage);
    for (const kind of kinds) {
      const statics: StaticResult[] = STATIC_SEEDS.map((seed) => runStatic({ difficulty, stage, kind, seed }));
      const key = `${difficulty}-s${stage}-${kind}`;
      rawStatic[key] = statics.map((s) => ({
        seed: STATIC_SEEDS[statics.indexOf(s)],
        frames: s.frames,
        gridPoints: s.gridPoints,
        gridStep: s.gridStep,
        maxBullets: s.maxBullets,
        meanBullets: r3(s.meanBullets),
        framesWithBullets: s.framesWithBullets,
        maxThreatRatio: r3(s.maxThreatRatio),
        maxThreatRatioCombined: r3(s.maxThreatRatioCombined),
        meanThreatRatio: r3(s.meanThreatRatio),
        bladeStrikeFrames: s.bladeStrikeFrames,
        maxThreatOnBladeFrame: r3(s.maxThreatOnBladeFrame),
        minCorridorPx: r3(s.minCorridorPx),
        corridorCapped: s.corridorCapped,
        minCorridorFrame: s.minCorridorFrame,
        meanCorridorPx: r3(s.meanCorridorPx),
        fixedSafePoints: s.fixedSafePoints,
        fixedSafeRatio: r3(s.fixedSafeRatio),
        idleSurvivePoints: s.idleSurvivePoints,
        idleSurviveRatio: r3(s.idleSurviveRatio),
        minIdleHits: s.minIdleHits,
        bestIdlePoint: s.bestIdlePoint,
        medianIdleHits: s.medianIdleHits,
        maxIdleHits: s.maxIdleHits,
        fixedSafeSample: s.fixedSafeSample,
        liveWavesMax: s.liveWavesMax,
        overlapFrames: s.overlapFrames,
        overlapRatio: r3(s.overlapRatio),
        spawnCount: s.spawnEvents.length,
        spawnTicks: s.spawnEvents.map((e) => ({ pt: e.patternTick, b: e.bullets, l: e.blades })),
      }));

      const bot: KindAggregate['bot'] = {};
      const botHitSources: Record<string, number> = {};
      for (const reaction of REACTIONS) {
        const runs: BotRunResult[] = BOT_SEEDS.map((seed) => runBotOnWindow({ difficulty, stage, kind, seed, bot: botCfg(reaction) }));
        const survive = runs.filter((r) => r.survived).length;
        // 피해 빈도: 피해 이벤트 수 / 창 길이(초) × 60
        const rates = runs.map((r) => (r.hits / (r.frames / 3600)));
        const hits = runs.map((r) => r.hits);
        bot[String(reaction)] = {
          survive,
          runs: runs.length,
          hitsMean: r3(hits.reduce((a, b) => a + b, 0) / runs.length),
          hitsPer60sMean: r3(rates.reduce((a, b) => a + b, 0) / runs.length),
          hitsMax: Math.max(...hits),
          hpLeftMean: r3(runs.reduce((a, b) => a + b.hpLeft, 0) / runs.length),
          movePxMean: Math.round(runs.reduce((a, b) => a + b.movePx, 0) / runs.length),
        };
        for (const r of runs) for (const [k, v] of Object.entries(r.hitsDetail)) botHitSources[k] = (botHitSources[k] ?? 0) + v;
      }

      const agg: KindAggregate = {
        difficulty,
        stage,
        kind,
        staticRuns: statics.length,
        maxBullets: Math.max(...statics.map((s) => s.maxBullets)),
        meanBullets: r3(statics.reduce((a, s) => a + s.meanBullets, 0) / statics.length),
        threatMax: r3(Math.max(...statics.map((s) => s.maxThreatRatio))),
        threatCombinedMax: r3(Math.max(...statics.map((s) => s.maxThreatRatioCombined))),
        threatBladeFrameMax: r3(Math.max(...statics.map((s) => s.maxThreatOnBladeFrame))),
        corridorMinPx: r3(Math.min(...statics.map((s) => s.minCorridorPx))),
        corridorCapped: statics.every((s) => s.corridorCapped),
        corridorMeanPx: r3(statics.reduce((a, s) => a + s.meanCorridorPx, 0) / statics.length),
        fixedSafePoints: Math.max(...statics.map((s) => s.fixedSafePoints)),
        idleSurvivePoints: Math.max(...statics.map((s) => s.idleSurvivePoints)),
        minIdleHits: Math.min(...statics.map((s) => s.minIdleHits)),
        medianIdleHits: Math.round(statics.reduce((a, s) => a + s.medianIdleHits, 0) / statics.length),
        maxIdleHits: Math.max(...statics.map((s) => s.maxIdleHits)),
        liveWavesMax: Math.max(...statics.map((s) => s.liveWavesMax)),
        overlapRatio: r3(statics.reduce((a, s) => a + s.overlapRatio, 0) / statics.length),
        bladeStrikeFrames: statics[0].bladeStrikeFrames,
        spawnCount: statics[0].spawnEvents.length,
        bot,
        botHitSources,
        fixedSafeFlag: statics.some((s) => s.fixedSafePoints > 0),
        idleSurviveFlag: statics.some((s) => s.idleSurvivePoints > 0),
        zeroCorridorFlag: statics.some((s) => s.minCorridorPx <= 0),
      };
      rows.push(agg);
      console.log(`${key}: bMax=${agg.maxBullets} threat=${agg.threatMax} corridorMin=${agg.corridorMinPx} fixed=${agg.fixedSafePoints} idleSurv=${agg.idleSurvivePoints} | bot r0 surv=${bot['0'].survive}/${bot['0'].runs} hits60=${bot['0'].hitsPer60sMean} | r12 surv=${bot['12'].survive}/${bot['12'].runs} hits60=${bot['12'].hitsPer60sMean} | r24 surv=${bot['24'].survive}/${bot['24'].runs} hits60=${bot['24'].hitsPer60sMean}`);
    }
  }
}

// ── 16구간 집계 ──────────────────────────────────────────────────────────────
interface StageSummary {
  difficulty: Difficulty;
  stage: number;
  kinds: AttackKind[];
  maxBulletsWorst: number;
  maxBulletsMean: number;
  threatWorst: number;
  threatMean: number;
  corridorMinPx: number;
  corridorMeanPx: number;
  fixedSafeKinds: string[];
  idleSurviveKinds: string[];
  zeroCorridorKinds: string[];
  overlapRatioMean: number;
  liveWavesMax: number;
  idleHitsPer60sWorst: number;
  idleHitsPer60sMean: number;
  botByReaction: Record<string, { survive: number; runs: number; surviveRate: number; hitsPer60sMean: number; hitsPer60sMax: number }>;
}
const stageSummaries: StageSummary[] = [];
for (const difficulty of DIFFS) {
  for (const stage of STAGES) {
    const rs = rows.filter((r) => r.difficulty === difficulty && r.stage === stage);
    const botByReaction: StageSummary['botByReaction'] = {};
    for (const reaction of REACTIONS) {
      const survive = rs.reduce((a, r) => a + r.bot[String(reaction)].survive, 0);
      const runs = rs.reduce((a, r) => a + r.bot[String(reaction)].runs, 0);
      botByReaction[String(reaction)] = {
        survive,
        runs,
        surviveRate: r3(survive / runs),
        hitsPer60sMean: r3(rs.reduce((a, r) => a + r.bot[String(reaction)].hitsPer60sMean, 0) / rs.length),
        hitsPer60sMax: r3(Math.max(...rs.map((r) => r.bot[String(reaction)].hitsPer60sMean))),
      };
    }
    const idleRates = rs.map((r) => r.medianIdleHits * (3600 / 450));
    stageSummaries.push({
      difficulty,
      stage,
      kinds: rs.map((r) => r.kind),
      maxBulletsWorst: Math.max(...rs.map((r) => r.maxBullets)),
      maxBulletsMean: r3(rs.reduce((a, r) => a + r.maxBullets, 0) / rs.length),
      threatWorst: r3(Math.max(...rs.map((r) => r.threatMax))),
      threatMean: r3(rs.reduce((a, r) => a + r.threatMax, 0) / rs.length),
      corridorMinPx: r3(Math.min(...rs.map((r) => r.corridorMinPx))),
      corridorMeanPx: r3(rs.reduce((a, r) => a + r.corridorMeanPx, 0) / rs.length),
      fixedSafeKinds: rs.filter((r) => r.fixedSafeFlag).map((r) => r.kind),
      idleSurviveKinds: rs.filter((r) => r.idleSurviveFlag).map((r) => r.kind),
      zeroCorridorKinds: rs.filter((r) => r.zeroCorridorFlag).map((r) => r.kind),
      overlapRatioMean: r3(rs.reduce((a, r) => a + r.overlapRatio, 0) / rs.length),
      liveWavesMax: Math.max(...rs.map((r) => r.liveWavesMax)),
      idleHitsPer60sWorst: r3(Math.max(...rs.map((r) => r.medianIdleHits * (3600 / 450)))),
      idleHitsPer60sMean: r3(idleRates.reduce((a, b) => a + b, 0) / idleRates.length),
      botByReaction,
    });
  }
}

// ── 탐색 판정: 난이도 역전 / 단계 하락 / 고정 안전지대 / 회피 불가 ───────────────
const findings: Array<{ id: string; kind: string; detail: string; data: unknown }> = [];
// 1) 같은 단계에서 impossible < hard?
for (const stage of STAGES) {
  const imp = stageSummaries.find((s) => s.difficulty === 'impossible' && s.stage === stage)!;
  const hard = stageSummaries.find((s) => s.difficulty === 'hard' && s.stage === stage)!;
  const impR0 = imp.botByReaction['0'].hitsPer60sMean;
  const hardR0 = hard.botByReaction['0'].hitsPer60sMean;
  const impR12 = imp.botByReaction['12'].hitsPer60sMean;
  const hardR12 = hard.botByReaction['12'].hitsPer60sMean;
  const impThreat = imp.threatWorst;
  const hardThreat = hard.threatWorst;
  const easier = [impR0 < hardR0, impR12 < hardR12, impThreat < hardThreat];
  findings.push({
    id: `inversion-impossible-vs-hard-stage${stage}`,
    kind: 'difficulty-inversion-scan',
    detail: `S${stage}: impossible r0 hits60 ${impR0} vs hard ${hardR0} · r12 ${impR12} vs ${hardR12} · threat ${impThreat} vs ${hardThreat}`,
    data: { imp, hard, flags: easier, flagCount: easier.filter(Boolean).length },
  });
}
// 2) 단계 상승 곡선(같은 난이도에서 이전 단계보다 지표가 낮아진 곳)
for (const difficulty of DIFFS) {
  const seq = STAGES.map((st) => stageSummaries.find((s) => s.difficulty === difficulty && s.stage === st)!);
  for (let i = 1; i < seq.length; i += 1) {
    const prev = seq[i - 1];
    const cur = seq[i];
    const drops = {
      threat: cur.threatWorst < prev.threatWorst,
      r0: cur.botByReaction['0'].hitsPer60sMean < prev.botByReaction['0'].hitsPer60sMean,
      r12: cur.botByReaction['12'].hitsPer60sMean < prev.botByReaction['12'].hitsPer60sMean,
      corridor: cur.corridorMinPx > prev.corridorMinPx,
    };
    findings.push({
      id: `stage-drop-${difficulty}-s${prev.stage}-to-s${cur.stage}`,
      kind: 'stage-progression-scan',
      detail: `${difficulty} S${prev.stage}→S${cur.stage}: threat ${prev.threatWorst}→${cur.threatWorst} · r0 ${prev.botByReaction['0'].hitsPer60sMean}→${cur.botByReaction['0'].hitsPer60sMean} · r12 ${prev.botByReaction['12'].hitsPer60sMean}→${cur.botByReaction['12'].hitsPer60sMean} · corridorMin ${prev.corridorMinPx}→${cur.corridorMinPx}`,
      data: { drops },
    });
  }
}
// 3) 고정 안전지대
for (const r of rows) {
  if (r.fixedSafeFlag) {
    findings.push({ id: `fixed-safe-${r.difficulty}-s${r.stage}-${r.kind}`, kind: 'fixed-safe-spot', detail: `고정 무피격 위치 ${r.fixedSafePoints}개(격자 ${GRID_STEP}px)`, data: { fixedSafePoints: r.fixedSafePoints, idleSurvivePoints: r.idleSurvivePoints, minIdleHits: r.minIdleHits } });
  } else if (r.idleSurviveFlag) {
    findings.push({ id: `idle-survive-${r.difficulty}-s${r.stage}-${r.kind}`, kind: 'idle-survive', detail: `정지로 창 통과 가능 위치 ${r.idleSurvivePoints}개(피격 0은 아님, 최소 피격 ${r.minIdleHits})`, data: { idleSurvivePoints: r.idleSurvivePoints, minIdleHits: r.minIdleHits } });
  }
  if (r.zeroCorridorFlag) {
    findings.push({ id: `zero-corridor-${r.difficulty}-s${r.stage}-${r.kind}`, kind: 'unavoidable-overlap', detail: `최소 회피 통로 0px 이하 프레임 존재`, data: { corridorMinPx: r.corridorMinPx } });
  }
}

const summary = {
  generatedAt: new Date().toISOString(),
  baseline: { commit: 'dd0b226', live: 'Beta 6.3.6 46face7' },
  method: {
    gridStep: GRID_STEP,
    gridPoints: (rows.length ? 3249 : 0),
    staticSeeds: STATIC_SEEDS,
    botSeeds: BOT_SEEDS,
    reactionsFrames: REACTIONS,
    bot: 'lookahead horizon 18 · beam 14 · cap 24 · wallWeight 0.5 · 반응 지연=새 탄환/경고선 인식까지 프레임',
    note: '봇 성공률은 사람 클리어 확률이 아니며, 정적 분석은 ghost 플레이어(피격·탄 제거 없음) 기준이다.',
    elapsedMs: Math.round(performance.now() - t0),
  },
  rows,
  stageSummaries,
  findings,
};
writeFileSync(`${OUT_DIR}/segments.json`, JSON.stringify(summary, null, 2));
writeFileSync(`${OUT_DIR}/static-raw.json`, JSON.stringify(rawStatic, null, 2));
console.log(`\nwrote ${OUT_DIR}/segments.json (${rows.length} kind rows, ${stageSummaries.length} stage summaries, ${findings.length} findings) in ${Math.round(performance.now() - t0)}ms`);

// 콘솔 요약표
for (const s of stageSummaries) {
  console.log(`[${s.difficulty} S${s.stage}] kinds=${s.kinds.join('/')} | bMax ${s.maxBulletsWorst} | threat ${s.threatWorst} | corridorMin ${s.corridorMinPx}px | overlap ${s.overlapRatioMean} | idle60s(worst) ${s.idleHitsPer60sWorst} | bot r0 ${s.botByReaction['0'].survive}/${s.botByReaction['0'].runs} hits60=${s.botByReaction['0'].hitsPer60sMean} | r12 ${s.botByReaction['12'].survive}/${s.botByReaction['12'].runs} hits60=${s.botByReaction['12'].hitsPer60sMean} | r24 ${s.botByReaction['24'].survive}/${s.botByReaction['24'].runs} hits60=${s.botByReaction['24'].hitsPer60sMean} | fixedSafe=${s.fixedSafeKinds.join(',') || '없음'} | idleSurvive=${s.idleSurviveKinds.join(',') || '없음'} | zeroCorr=${s.zeroCorridorKinds.join(',') || '없음'}`);
}
