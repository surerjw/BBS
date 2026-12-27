/**
 * CMD-20261225-015 P3 — 불가능 최종 폭주 검증(예고 120f · 본 공격 1,320f · 마지막 반격/승리 · HP1 히든 업적).
 * 실행: esbuild scripts/chronoE2eP3Rampage.ts --bundle --platform=node --format=esm --outfile=.tmp-test/chronoE2eP3Rampage.mjs && node .tmp-test/chronoE2eP3Rampage.mjs
 * 출력: docs/data/chrono-e2e-cmd015/p3/rampage.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { ARENA } from '../src/game/types';
import {
  createIsolatedRampage,
  createFullRun,
  stepChronoSim,
  seedRandom,
  installSeededRandom,
  clockMsOf,
  RAMPAGE_WARNING_DURATION,
  RAMPAGE_DURATION,
  type ChronoSim,
} from './chronoE2eHarness';
import { frameHazard, coarseMaxClearance, buildGrid } from './chronoE2eMetrics';
import { chooseInput, type BotCfg } from './chronoE2eBot';

const OUT = 'docs/data/chrono-e2e-cmd015/p3';
mkdirSync(OUT, { recursive: true });
const GRID = buildGrid(8);
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const out: Record<string, unknown> = {};

const BOT_BASE: BotCfg = { kind: 'lookahead', reaction: 0, horizon: 18, beam: 14, cap: 24, wallWeight: 0.5 };
const BOT_STRONG: BotCfg = { kind: 'lookahead', reaction: 0, horizon: 24, beam: 18, cap: 24, wallWeight: 0.5 };

// ── 1) 폭주 타임라인(고스트) ────────────────────────────────────────────────
function rampageTimeline(seed: number) {
  seedRandom(seed);
  const restore = installSeededRandom();
  const sim = createIsolatedRampage({ ghost: true });
  const phaseStats: Record<string, { frames: number; maxBullets: number; threatMax: number; corridorMin: number; meanThreat: number; fixedSafe: number }> = {};
  const everHit = new Uint8Array(GRID.length);
  const phaseEver: Record<string, Uint8Array> = {};
  const phaseFrames: Record<string, number> = {};
  try {
    while (!sim.finished) {
      stepChronoSim(sim, { x: 0, y: 0 });
      const elapsed = sim.patternTick - RAMPAGE_WARNING_DURATION;
      const phase = elapsed < 0 ? 'warning' : elapsed < 300 ? 'early(0-5s)' : elapsed < 600 ? 'mid1(5-10s)' : elapsed < 1080 ? 'mid2(10-18s)' : 'late(18-22s)';
      const { hazard, clearance } = frameHazard(sim, GRID);
      if (!phaseEver[phase]) { phaseEver[phase] = new Uint8Array(GRID.length); phaseFrames[phase] = 0; }
      phaseFrames[phase] += 1;
      let hitCount = 0;
      let maxClr = 0;
      // 상한 48px 격자 여유(위협 0 판정·최소 통로 근사)
      for (let i = 0; i < GRID.length; i += 1) {
        if (hazard[i] > 0) { hitCount += 1; everHit[i] = 1; phaseEver[phase][i] = 1; }
        if (clearance[i] > maxClr) maxClr = clearance[i];
      }
      const corridor = coarseMaxClearance(sim) * 2;
      const st = phaseStats[phase] ?? { frames: 0, maxBullets: 0, threatMax: 0, corridorMin: Infinity, meanThreat: 0, fixedSafe: 0 };
      st.frames += 1;
      st.maxBullets = Math.max(st.maxBullets, sim.bullets.length);
      st.threatMax = Math.max(st.threatMax, hitCount / GRID.length);
      st.corridorMin = Math.min(st.corridorMin, corridor);
      st.meanThreat += hitCount / GRID.length;
      phaseStats[phase] = st;
    }
  } finally { restore(); }
  for (const k of Object.keys(phaseStats)) {
    phaseStats[k].meanThreat = r3(phaseStats[k].meanThreat / phaseStats[k].frames);
    phaseStats[k].threatMax = r3(phaseStats[k].threatMax);
    phaseStats[k].corridorMin = r3(phaseStats[k].corridorMin);
    let safe = 0;
    for (let i = 0; i < GRID.length; i += 1) if (!phaseEver[k][i]) safe += 1;
    phaseStats[k].fixedSafe = safe;
  }
  const spawns = sim.spawnEvents.map((e) => ({ pt: e.patternTick, elapsed: e.rampageElapsed, combo: e.combo, bullets: e.bullets, blades: e.blades, interval: e.interval }));
  const firstSpawn = spawns[0];
  const comboSeq: string[] = [];
  for (const s of spawns) {
    const label = (s.combo ?? []).join('+');
    if (comboSeq[comboSeq.length - 1] !== label) comboSeq.push(label);
  }
  return {
    seed,
    framesRun: sim.framesRun,
    finalPatternTick: sim.patternTick,
    attackDuration: RAMPAGE_WARNING_DURATION + RAMPAGE_DURATION,
    warningFrames: RAMPAGE_WARNING_DURATION,
    bodyFrames: RAMPAGE_DURATION,
    spawnCount: spawns.length,
    firstSpawnPatternTick: firstSpawn?.pt ?? null,
    firstSpawnElapsed: firstSpawn?.elapsed ?? null,
    lastSpawnPatternTick: spawns[spawns.length - 1]?.pt ?? null,
    lastSpawnElapsed: spawns[spawns.length - 1]?.elapsed ?? null,
    spawnsBeforeWarningEnd: spawns.filter((s) => s.pt <= RAMPAGE_WARNING_DURATION).length,
    comboSequence: comboSeq,
    spawns,
    phaseStats,
  };
}
out.timeline = [rampageTimeline(5101), rampageTimeline(5102)];

// ── 2) 폭주 자동 회피: 반응 지연별 + HP1 ─────────────────────────────────────
function botRampage(seed: number, reaction: number, hp: number, cfgBase: BotCfg = BOT_BASE) {
  seedRandom(seed);
  const restore = installSeededRandom();
  const cfg: BotCfg = { ...cfgBase, reaction };
  const sim = createIsolatedRampage({ hp });
  let movePx = 0; let prevX = sim.player.x; let prevY = sim.player.y;
  try {
    while (!sim.finished) {
      const input = chooseInput(sim, cfg);
      stepChronoSim(sim, input);
      const d = Math.hypot(sim.player.x - prevX, sim.player.y - prevY);
      movePx += d; prevX = sim.player.x; prevY = sim.player.y;
    }
  } finally { restore(); }
  const byPhase: Record<string, number> = {};
  for (const h of sim.hits) {
    const el = h.patternTick - RAMPAGE_WARNING_DURATION;
    const phase = el < 0 ? 'warning' : el < 300 ? 'early' : el < 600 ? 'mid1' : el < 1080 ? 'mid2' : 'late';
    byPhase[phase] = (byPhase[phase] ?? 0) + 1;
  }
  return {
    seed, reaction, hpStart: hp, frames: sim.framesRun, hits: sim.hits.length, hpLeft: sim.player.hp, survived: sim.player.hp > 0,
    defeatFrame: sim.finishReason === 'defeat' ? sim.framesRun : null, windowCleared: sim.finishReason === 'window-end',
    hitsByPhase: byPhase, hitDetail: sim.hits.map((h) => `${h.source}:${h.detail}@${h.patternTick}`), movePx: Math.round(movePx),
  };
}
const rampageBot: Record<string, unknown> = {};
for (const reaction of [0, 6, 12, 18, 24, 30]) {
  const runs = [5201, 5202, 5203, 5204].map((s) => botRampage(s, reaction, 5));
  rampageBot[`hp5_r${reaction}`] = {
    runs: runs.length,
    survived: runs.filter((r) => r.survived).length,
    hitsMean: r3(runs.reduce((a, r) => a + r.hits, 0) / runs.length),
    hitsMax: Math.max(...runs.map((r) => r.hits)),
    detail: runs.map((r) => ({ seed: r.seed, hits: r.hits, hpLeft: r.hpLeft, byPhase: r.hitsByPhase })),
  };
}
for (const reaction of [0, 12, 24]) {
  const runs = [5201, 5202, 5203, 5204, 5205, 5206].map((s) => botRampage(s, reaction, 1));
  rampageBot[`hp1_r${reaction}`] = {
    runs: runs.length,
    survived: runs.filter((r) => r.survived).length,
    survivedSeeds: runs.filter((r) => r.survived).map((r) => r.seed),
    detail: runs.map((r) => ({ seed: r.seed, survived: r.survived, hits: r.hits, defeatFrame: r.defeatFrame })),
  };
}
out.botRampage = rampageBot;

// ── 3) 불가능 전체 경로(4단계→폭주→마지막 반격→승리) 자연 자동 플레이 ─────────────
function fullImpossible(seed: number, cfg: BotCfg, forceHpAtRampageEntry?: number) {
  seedRandom(seed);
  const restore = installSeededRandom();
  const sim: ChronoSim = createFullRun({ mode: 'impossible', difficulty: 'impossible', counterPolicy: 'perfect' });
  let bulletsAtRampageEntry = -1;
  let bladesAtRampageEntry = -1;
  let prevRampEntries = 0;
  try {
    let guard = 0;
    while (!sim.finished && guard < 50000) {
      if (typeof forceHpAtRampageEntry === 'number' && !sim.rampageStarted && sim.bossHits === 3 && sim.attackTimer <= 3) {
        sim.player.hp = forceHpAtRampageEntry;
      }
      stepChronoSim(sim, chooseInput(sim, cfg));
      if (sim.rampageEntries.length > prevRampEntries) {
        prevRampEntries = sim.rampageEntries.length;
        bulletsAtRampageEntry = sim.bullets.length;
        bladesAtRampageEntry = sim.blades.length;
      }
      guard += 1;
    }
  } finally { restore(); }
  const rampageEntry = sim.rampageEntries[0];
  const rampageEnd = sim.rampageEnds[0];
  const finalCounter = sim.counters[sim.counters.length - 1];
  return {
    seed,
    outcome: sim.finishReason,
    frames: sim.framesRun,
    clockSec: r3(clockMsOf(sim) / 1000),
    hpLeft: sim.player.hp,
    hits: sim.hits.length,
    hitsInStages: sim.hits.filter((h) => !h.rampage).map((h) => `${h.source}:${h.detail}@s${h.stageNo}`),
    hitsInRampage: sim.hits.filter((h) => h.rampage).map((h) => `${h.source}:${h.detail}@pt${h.patternTick}`),
    counters: sim.counters.length,
    countersPerfect: sim.counters.filter((c) => c.perfect).length,
    rampageEntryTick: rampageEntry?.tick ?? null,
    rampageEntryHp: sim.hpAtRampageEntry,
    rampageEntryCount: sim.rampageEntries.length,
    bulletsAtRampageEntry, bladesAtRampageEntry,
    rampageEndTick: rampageEnd?.tick ?? null,
    rampageFrames: rampageEnd ? rampageEnd.tick - rampageEntry.tick : null,
    rampageEndPatternTick: rampageEnd?.patternTick ?? null,
    finalCounter: finalCounter ? { tick: finalCounter.tick, perfect: finalCounter.perfect, outcome: finalCounter.outcome } : null,
    victoryAfterRampageFrames: finalCounter && rampageEnd ? finalCounter.tick - rampageEnd.tick : null,
    hp1AchievementEligible: sim.hp1Eligible,
    spawnCount: sim.spawnEvents.length,
    rampageSpawnCount: sim.spawnEvents.filter((e) => e.isRampage).length,
  };
}
const fullNatural = [5301, 5302, 5303, 5304, 5305, 5306].map((s) => fullImpossible(s, BOT_BASE));
out.fullNatural = fullNatural;

// 강제 HP 1 폭주 진입(조건 시험·자연 진행과 분리): hp=1로 폭주를 통과하면 승리 시 업적 조건 충족
const fullForced = [5401, 5402, 5403, 5404, 5405, 5406, 5407, 5408].map((s) => fullImpossible(s, BOT_STRONG, 1));
out.fullForcedHp1 = fullForced;
out.fullForcedHp1Summary = {
  attempts: fullForced.length,
  victories: fullForced.filter((r) => r.outcome === 'victory').length,
  victoriesWithHp1Eligible: fullForced.filter((r) => r.outcome === 'victory' && r.hp1AchievementEligible === true).length,
  victoriesWithHp2PlusEligible: fullForced.filter((r) => r.outcome === 'victory' && r.hp1AchievementEligible === false).length,
  note: 'forceHpAtRampageEntry=1: 폭주 직전 프레임에 player.hp를 1로 강제한 조건 시험. 자연 진행 결과와 분리한다.',
};
// HP 2 강제 대조(업적 미지급 조건)
const fullForcedHp2 = [5501, 5502, 5503, 5504].map((s) => fullImpossible(s, BOT_STRONG, 2));
out.fullForcedHp2 = fullForcedHp2.map((r) => ({ seed: r.seed, outcome: r.outcome, hpAtRampageEntry: r.rampageEntryHp, hp1AchievementEligible: r.hp1AchievementEligible }));

writeFileSync(`${OUT}/rampage.json`, JSON.stringify(out, null, 2));
console.log('TIMELINE', JSON.stringify({ first: out.timeline && (out.timeline as Array<Record<string, unknown>>)[0] }, (k, v) => (k === 'spawns' ? undefined : v), 1).slice(0, 2500));
console.log('BOT', JSON.stringify(rampageBot, null, 1).slice(0, 2500));
console.log('FULL NATURAL', JSON.stringify(fullNatural.map((r) => ({ seed: r.seed, outcome: r.outcome, hp: r.hpLeft, hits: r.hits, rampEntryHp: r.rampageEntryHp, rampFrames: r.rampageFrames, rampEndPt: r.rampageEndPatternTick, bulletsAtEntry: r.bulletsAtRampageEntry, finalCounter: r.finalCounter, victoryAfter: r.victoryAfterRampageFrames, hp1: r.hp1AchievementEligible, entryCount: r.rampageEntryCount })), null, 1));
console.log('FORCED HP1', JSON.stringify(out.fullForcedHp1Summary));
console.log('FORCED HP1 runs', JSON.stringify(fullForced.map((r) => ({ seed: r.seed, outcome: r.outcome, hpEntry: r.rampageEntryHp, hp1: r.hp1AchievementEligible, hitsInRampage: r.hitsInRampage.length }))));
console.log('FORCED HP2', JSON.stringify(out.fullForcedHp2));
