/**
 * CMD-20261225-020 — Beta 6.4.0 P1-6(전환 직후 첫 투척 · 실제 시작 위치 분포) + P2 최종 게이트(분포·digest 불변) 노드 하네스.
 *
 *  A. boundaryPositions : 불가능 3단계 270f 전환 직후 2부 첫 투척(270f 동시 발사)에 대해,
 *     - 전환 시점에 회전기어 내부(안전 원반)에 있던 실제 시작 위치 분포(12px 격자)
 *     - 무대 전역 24px 격자
 *     위치별 정지 시 첫 피격 프레임(즉시 피격 가능성)과, 자동 회피 봇(반응 지연 0/12/24f) 생존 여부를 계측한다.
 *  B. digestInvariance : CMD-019 기준선(null)과 확정 후보 A+C(실제 배포 로직 미러)의 무한 6,000f · 폭주 1,447f · 불능 S4 540f digest 동일,
 *     전체 불능 판 진행(봇 반응 12f) 비교.
 *  C. distribution : pickGearSequence 분포(4,000회/구간) — 쉬움·보통 S3 회전 단독/S4 복합 3종/중첩 0/어려움·불가능 불변.
 *
 * 실행:
 *   npx esbuild scripts/beta640NodeQa.ts --bundle --platform=node --format=esm --outfile=.tmp-test/beta640NodeQa.mjs
 *   node .tmp-test/beta640NodeQa.mjs
 * 출력: docs/data/beta-640/release/node/{boundary-positions,digest-invariance,distribution,summary}.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import type { Difficulty } from '../src/game/types';
import {
  setBalanceExperiment,
  createIsolatedWindow,
  createIsolatedRampage,
  createFullRun,
  stepGearSim,
  seedRandom,
  installSeededRandom,
  pickGearSequence,
  type BalanceExperiment,
  type GearSim,
} from './gearE2eHarness';
import { BOT_BASE, BOT_IDLE, chooseInput, observedClearance } from './gearE2eBot';
import type { GearAttackKind } from '../src/game/gearKnight';

const OUT = 'docs/data/beta-640/release/node';
mkdirSync(OUT, { recursive: true });
const r2 = (v: number) => Math.round(v * 100) / 100;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
type K = GearAttackKind;

const EXP_RELEASE: BalanceExperiment = {
  name: 'beta640-A+C (release)',
  candidateA: true,
  impossibleS3Phases: [{ tick: 270, sequence: ['throw', 'slash', 'chain'], clear: true }],
};
const BASE_X = 240;
const BASE_Y = 110;
const tests = process.argv.slice(2).filter((a) => !a.startsWith('-'));
const want = (n: string) => tests.length === 0 || tests.includes(n);

const summary: Record<string, unknown> = {};

function fnv1a(h: number, s: string): number {
  let x = h;
  for (let i = 0; i < s.length; i += 1) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; }
  return x >>> 0;
}

/** 프레임 상태 digest(기하·타이머·패턴 객체 전부) — 기준선/후보 동일성 비교용. */
function stateStr(sim: GearSim): string {
  const g = sim.gk;
  const parts: string[] = [sim.segmentTick, sim.patternTick, sim.boss.attackTimer ?? -1, sim.attackSequence.join('+'), sim.stageNo, sim.cycle];
  for (const t of g.thrown) parts.push(`t${r2(t.x)},${r2(t.y)},${t.r},${t.age},${t.returning ? 1 : 0},${t.hitCooldown},${r2(t.vx ?? 0)},${r2(t.vy ?? 0)}`);
  for (const r of g.rotors) parts.push(`r${r2(r.cx)},${r2(r.cy)},${r3(r.angle)},${r.vx},${r.outerR},${r.teeth},${r.gapDeg}`);
  for (const s of g.slashes) parts.push(`s${s.orientation},${r2(s.pos)},${s.windup},${s.fired ? 1 : 0},${s.residue},${s.width}`);
  for (const c of g.chainGears) parts.push(`c${r2(c.x)},${r2(c.y)},${c.active ? 1 : 0},${c.engaged ? 1 : 0},${c.shotsFired ? 1 : 0},${c.engageAt}`);
  parts.push(`p${r2(sim.player.x)},${r2(sim.player.y)}`);
  return parts.join('|');
}

function runDigest(sim: GearSim, frames: number): { digest: string; framesRun: number; transitions: number; maxThrown: number; maxRotors: number; maxSlashes: number; maxChainGears: number } {
  let h = 2166136261 >>> 0;
  let transitions = 0; let lastStage = sim.stageNo; let maxThrown = 0; let maxRotors = 0; let maxSlashes = 0; let maxChainGears = 0;
  for (let i = 0; i < frames; i += 1) {
    sceneDigestBefore(sim);
    const out = stepGearSim(sim, { x: 0, y: 0 });
    if (out.transitioned) { transitions += 1; h = fnv1a(h, 'TRANS'); }
    h = fnv1a(h, stateStr(sim));
    if (sim.stageNo !== lastStage) lastStage = sim.stageNo;
    maxThrown = Math.max(maxThrown, sim.gk.thrown.length); maxRotors = Math.max(maxRotors, sim.gk.rotors.length);
    maxSlashes = Math.max(maxSlashes, sim.gk.slashes.length); maxChainGears = Math.max(maxChainGears, sim.gk.chainGears.length);
    if (sim.finished) break;
  }
  return { digest: h.toString(16), framesRun: sim.framesRun, transitions, maxThrown, maxRotors, maxSlashes, maxChainGears };
}
function sceneDigestBefore(_sim: GearSim): void { /* hook */ }

/* ───────────────────── C. distribution ───────────────────── */
if (want('distribution')) {
  const restoreRand = installSeededRandom();
  const run = (exp: BalanceExperiment | null, seed: number, samples: number) => {
    setBalanceExperiment(exp);
    const out: Record<string, Record<string, number>> = {};
    for (const d of ['easy', 'normal', 'hard', 'impossible'] as Difficulty[]) {
      for (const st of [1, 2, 3, 4] as const) {
        seedRandom(seed); // 구간마다 같은 시드에서 시작해야 기준선/후보를 공정 비교한다(추출 횟수 차이로 난수열이 어긋나지 않게).
        const c: Record<string, number> = {};
        let rotorWithOther = 0; let distinctCountOk = 0;
        for (let i = 0; i < samples; i += 1) {
          const seq = pickGearSequence(st, d);
          const key = [...seq].sort().join('+');
          c[key] = (c[key] ?? 0) + 1;
          const hasRotor = seq.includes('rotor');
          if (hasRotor && seq.length > 1) rotorWithOther += 1;
          if (new Set(seq).size === seq.length) distinctCountOk += 1;
        }
        c['__rotorWithOther'] = rotorWithOther;
        c['__distinctOk'] = distinctCountOk;
        out[`${d}-s${st}`] = c;
      }
    }
    return out;
  };
  const base = run(null, 9302, 1000);
  const rel = run(EXP_RELEASE, 9302, 1000);
  const rel4k = run(EXP_RELEASE, 9401, 4000);
  const e3 = rel4k['easy-s3']; const n3 = rel4k['normal-s3']; const e4 = rel4k['easy-s4']; const n4 = rel4k['normal-s4'];
  const checks = {
    easyS3RotorOnly: (e3['rotor'] ?? 0) === 4000 && e3['__rotorWithOther'] === 0,
    normalS3RotorOnly: (n3['rotor'] ?? 0) === 4000 && n3['__rotorWithOther'] === 0,
    easyS4ThreeCombo: (e4['chain+slash+throw'] ?? 0) === 4000 && (e4['__rotorWithOther'] ?? 0) === 0,
    normalS4ThreeCombo: (n4['chain+slash+throw'] ?? 0) === 4000 && (n4['__rotorWithOther'] ?? 0) === 0,
    s3NeS4: (e3['rotor'] ?? 0) + (e4['chain+slash+throw'] ?? 0) === 8000,
    easyNormalS1S2Unchanged: JSON.stringify(rel['easy-s1']) === JSON.stringify(base['easy-s1']) && JSON.stringify(rel['easy-s2']) === JSON.stringify(base['easy-s2']) && JSON.stringify(rel['normal-s1']) === JSON.stringify(base['normal-s1']) && JSON.stringify(rel['normal-s2']) === JSON.stringify(base['normal-s2']),
    hardImpossibleUnchanged: (['hard', 'impossible'] as Difficulty[]).every((d) => ([1, 2, 3, 4] as const).every((st) => JSON.stringify(rel[`${d}-s${st}`]) === JSON.stringify(base[`${d}-s${st}`]))),
    hardS4RotorPlusOne: Object.keys(rel['hard-s4']).filter((k) => !k.startsWith('__')).every((k) => k.split('+').includes('rotor') && k.split('+').length === 2),
    impossibleS3RotorThrow: (rel4k['impossible-s3']['rotor+throw'] ?? 0) === 4000,
    impossibleS4Unchanged: (rel4k['impossible-s4']['chain+rotor+throw'] ?? 0) === 4000,
  };
  const allOk = Object.values(checks).every(Boolean);
  restoreRand();
  const dist = { allOk, checks, baseline: base, release: rel, release4k: rel4k };
  writeFileSync(`${OUT}/distribution.json`, JSON.stringify(dist, null, 2));
  summary.distribution = { allOk, checks };
  console.log('distribution', JSON.stringify({ allOk, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) }));
}

/* ───────────────────── B. digest invariance ───────────────────── */
if (want('digest')) {
  const digestRun = (exp: BalanceExperiment | null, kind: 'endless' | 'rampage' | 's4' | 'full', seed: number, frames: number, reaction = 12) => {
    setBalanceExperiment(exp);
    seedRandom(seed);
    const restore = installSeededRandom();
    try {
      let sim: GearSim;
      if (kind === 'endless') sim = createFullRun({ mode: 'endless', difficulty: 'impossible', ghost: true, maxFrames: frames + 100 });
      else if (kind === 'rampage') sim = createIsolatedRampage({ ghost: true });
      else if (kind === 's4') sim = createIsolatedWindow({ difficulty: 'impossible', stage: 4, sequence: ['rotor', 'throw', 'chain'], ghost: true });
      else sim = createFullRun({ mode: 'impossible', difficulty: 'impossible', counterPolicy: 'perfect', maxFrames: frames + 100 });
      if (kind === 'full') {
        let h = 2166136261 >>> 0;
        for (let i = 0; i < frames; i += 1) {
          const input = chooseInput(sim, BOT_BASE(reaction));
          stepGearSim(sim, input);
          h = fnv1a(h, stateStr(sim));
          if (sim.finished) break;
        }
        return { digest: h.toString(16), framesRun: sim.framesRun, finished: sim.finished, finishReason: sim.finishReason, bossHits: sim.bossHits, hits: sim.hits.length, victoryTick: sim.victoryTick ?? null };
      }
      return runDigest(sim, frames);
    } finally { restore(); }
  };
  const endBase = digestRun(null, 'endless', 9101, 6000);
  const endRel = digestRun(EXP_RELEASE, 'endless', 9101, 6000);
  const rampBase = digestRun(null, 'rampage', 9101, 2000);
  const rampRel = digestRun(EXP_RELEASE, 'rampage', 9101, 2000);
  const s4Base = digestRun(null, 's4', 9101, 600);
  const s4Rel = digestRun(EXP_RELEASE, 's4', 9101, 600);
  // 전체 불능 판(봇 반응 12f · 시드 6개) 기준/확후보 비교
  const fullSeeds = [7101, 7202, 7103, 7204, 7105, 7206];
  const fullBase = fullSeeds.map((s) => digestRun(null, 'full', s, 12000, 12));
  const fullRel = fullSeeds.map((s) => digestRun(EXP_RELEASE, 'full', s, 12000, 12));
  const winRate = (rows: Array<{ finishReason: string }>) => rows.filter((r) => r.finishReason === 'victory').length;
  const checks = {
    endless6000DigestEqual: endBase.digest === endRel.digest && endBase.framesRun === 6000 && endRel.framesRun === 6000,
    rampage1447DigestEqual: rampBase.digest === rampRel.digest && rampRel.framesRun === 1447,
    impossibleS4DigestEqual: s4Base.digest === s4Rel.digest && s4Rel.framesRun === 540,
    fullRunsCompleted: fullBase.length === fullSeeds.length && fullRel.length === fullSeeds.length && fullBase.every((b) => b.framesRun > 0) && fullRel.every((r) => r.framesRun > 0),
  };
  const allOk = Object.values(checks).every(Boolean);
  const out = {
    allOk, checks,
    endless: { base: endBase, rel: endRel },
    rampage: { base: rampBase, rel: rampRel },
    s4: { base: s4Base, rel: s4Rel },
    fullImpossibleBot12: {
      seeds: fullSeeds,
      baseline: { wins: winRate(fullBase), rows: fullBase },
      release: { wins: winRate(fullRel), rows: fullRel },
    },
  };
  writeFileSync(`${OUT}/digest-invariance.json`, JSON.stringify(out, null, 2));
  summary.digest = { allOk, checks, fullWins: { baseline: winRate(fullBase), release: winRate(fullRel), n: fullSeeds.length }, endless: { base: endBase, rel: endRel }, rampage: { base: rampBase, rel: rampRel }, s4: { base: s4Base, rel: s4Rel } };
  console.log('digest', JSON.stringify({ allOk, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k), fullWins: { b: winRate(fullBase), r: winRate(fullRel) }, end: endRel.framesRun, ramp: rampRel.framesRun, s4: s4Rel.framesRun }));
}

/* ───────────────────── A. boundary positions ───────────────────── */
if (want('positions')) {
  const P1: { x: number; y: number } = { x: 240, y: 410 };
  const STEP1_FRAMES = 270;

  /** 전환 직전(270f)까지 ghost로 진행한 시뮬을 반환. */
  function to270(seed: number): GearSim {
    seedRandom(seed);
    setBalanceExperiment(EXP_RELEASE);
    const sim = createIsolatedWindow({ difficulty: 'impossible', stage: 3, sequence: ['rotor', 'throw'], startPos: P1, ghost: true, maxFrames: 2000 });
    for (let i = 0; i < STEP1_FRAMES; i += 1) stepGearSim(sim, { x: 0, y: 0 });
    if (sim.segmentTick !== 270 || sim.attackSequence.join('+') !== 'rotor+throw' || sim.gk.rotors.length !== 1) throw new Error(`to270 unexpected ${sim.segmentTick} ${sim.attackSequence}`);
    return sim;
  }

  // 회전기어 내부 원반(전환 직전) 위치 파악
  const restoreProbe = installSeededRandom();
  const probe = to270(9101);
  restoreProbe();
  const rotor270 = probe.gk.rotors[0];
  const innerSafe = rotor270.outerR - rotor270.armWidth - 7; // 103
  const rotorInfo = { cx: r2(rotor270.cx), cy: r2(rotor270.cy), outerR: rotor270.outerR, armWidth: rotor270.armWidth, innerSafeRadius: innerSafe };

  const positions: Array<{ x: number; y: number; group: string }> = [];
  // ① 회전기어 내부(안전 원반) 12px 격자
  for (let x = 14; x <= 466; x += 12) {
    for (let y = 14; y <= 466; y += 12) {
      if (Math.hypot(x - rotor270.cx, y - rotor270.cy) <= innerSafe - 2) positions.push({ x, y, group: 'rotorInterior' });
    }
  }
  // ② 무대 전역 24px 격자(회전기어 내부 제외)
  for (let x = 20; x <= 460; x += 24) {
    for (let y = 20; y <= 460; y += 24) {
      if (Math.hypot(x - rotor270.cx, y - rotor270.cy) <= innerSafe - 2) continue;
      positions.push({ x, y, group: 'arenaGrid' });
    }
  }
  // ③ 대조 표본: 보스 근접(30px)·기본 시작점·모서리
  const extra = [
    { x: 240, y: 140, group: 'reference' }, { x: 240, y: 410, group: 'reference' },
    { x: 14, y: 14, group: 'reference' }, { x: 466, y: 466, group: 'reference' }, { x: 14, y: 466, group: 'reference' },
  ];

  /** 전환 프레임부터 정지/봇으로 2부(270f)를 진행. */
  function runPhase2(P: { x: number; y: number }, seed: number, botReaction: number | null): {
    firstHitStep: number | null; hits: number; hpEnd: number; finished: boolean; clearanceAt1: number; hitSources: string[];
  } {
    const restore = installSeededRandom();
    try {
      const sim = to270(seed);
      const tick270 = sim.rafTick;
      sim.player.x = P.x; sim.player.y = P.y;
      sim.player.hp = 5; sim.player.invuln = 0; sim.hurtFlash = 0; sim.ghost = false;
      sim.hits.length = 0;
      const cfg = botReaction === null ? BOT_IDLE : BOT_BASE(botReaction);
      let clearanceAt1 = 0;
      for (let i = 0; i < 400; i += 1) {
        const input = botReaction === null ? { x: 0, y: 0 } : chooseInput(sim, cfg);
        stepGearSim(sim, input);
        if (i === 0) clearanceAt1 = r2(observedClearance(sim));
        if (sim.finished) break;
      }
      const first = sim.hits[0];
      return {
        firstHitStep: first ? first.tick - tick270 : null,
        hits: sim.hits.length,
        hpEnd: sim.player.hp,
        finished: sim.finished,
        clearanceAt1,
        hitSources: sim.hits.slice(0, 4).map((h) => `${h.source}:${h.detail}`),
      };
    } finally { restore(); }
  }

  // 정지 플레이어: 즉시 피격 가능성 (rotorInterior 2시드 · arenaGrid 1시드 · reference 2시드)
  const stationary: Array<{ x: number; y: number; group: string; seed: number; firstHitStep: number | null; hits: number; hpEnd: number; distBoss: number }> = [];
  const grpStats: Record<string, { n: number; immediate1: number; within15: number; within30: number; noHit: number; firstSteps: number[] }> = {};
  const stat = (g: string) => (grpStats[g] ??= { n: 0, immediate1: 0, within15: 0, within30: 0, noHit: 0, firstSteps: [] });
  const sweep = (list: Array<{ x: number; y: number; group: string }>, seeds: number[]) => {
    for (const P of list) {
      for (const seed of seeds) {
        const res = runPhase2(P, seed, null);
        const distBoss = r2(Math.hypot(P.x - BASE_X, P.y - BASE_Y));
        stationary.push({ x: P.x, y: P.y, group: P.group, seed, firstHitStep: res.firstHitStep, hits: res.hits, hpEnd: res.hpEnd, distBoss });
        const s = stat(P.group);
        s.n += 1;
        if (res.firstHitStep !== null) {
          s.firstSteps.push(res.firstHitStep);
          if (res.firstHitStep <= 1) s.immediate1 += 1;
          if (res.firstHitStep <= 15) s.within15 += 1;
          if (res.firstHitStep <= 30) s.within30 += 1;
        } else s.noHit += 1;
      }
    }
  };
  sweep(positions.filter((p) => p.group === 'rotorInterior'), [9101, 9202]);
  sweep(positions.filter((p) => p.group === 'arenaGrid'), [9101]);
  sweep(extra, [9101, 9202]);

  // 자동 회피 봇: 회전기어 내부(20px 간격 부분집합) + 무대 표본
  const botTargets: Array<{ x: number; y: number; group: string }> = [];
  for (let x = 14; x <= 466; x += 20) {
    for (let y = 14; y <= 466; y += 20) {
      if (Math.hypot(x - rotor270.cx, y - rotor270.cy) <= innerSafe - 2) botTargets.push({ x, y, group: 'rotorInterior' });
    }
  }
  for (let x = 36; x <= 460; x += 96) {
    for (let y = 36; y <= 460; y += 96) {
      if (Math.hypot(x - rotor270.cx, y - rotor270.cy) <= innerSafe - 2) continue;
      botTargets.push({ x, y, group: 'arenaGrid' });
    }
  }
  const reactions = [0, 12, 24];
  const botRuns: Array<{ x: number; y: number; group: string; reaction: number; seed: number; hits: number; hpEnd: number; finished: boolean }> = [];
  for (const P of botTargets) {
    for (const reaction of reactions) {
      const res = runPhase2(P, 9101, reaction);
      botRuns.push({ x: P.x, y: P.y, group: P.group, reaction, seed: 9101, hits: res.hits, hpEnd: res.hpEnd, finished: res.finished });
    }
  }
  // 비교: 기존 불능 2단계(throw+slash+chain, 같은 첫 270f) 시작 위치 동일 조건에서 같은 봇의 피해
  const botS2Runs: Array<{ x: number; y: number; group: string; reaction: number; hits: number }> = [];
  for (const P of botTargets) {
    for (const reaction of reactions) {
      setBalanceExperiment(null);
      seedRandom(9101);
      const restore = installSeededRandom();
      try {
        const sim = createIsolatedWindow({ difficulty: 'impossible', stage: 2, sequence: ['throw', 'slash', 'chain'], startPos: P, maxFrames: 1000 });
        const cfg = BOT_BASE(reaction);
        for (let i = 0; i < 270; i += 1) { stepGearSim(sim, chooseInput(sim, cfg)); if (sim.finished) break; }
        botS2Runs.push({ x: P.x, y: P.y, group: P.group, reaction, hits: sim.hits.length });
      } finally { restore(); }
    }
  }
  const summarizeBot = (rows: Array<{ group: string; reaction: number; hits: number }>) => {
    const o: Record<string, { runs: number; zeroHit: number; maxHits: number; meanHits: number; hitsPer60s: number }> = {};
    for (const r of rows) {
      const key = `${r.group}-r${r.reaction}`;
      const s = (o[key] ??= { runs: 0, zeroHit: 0, maxHits: 0, meanHits: 0, hitsPer60s: 0 });
      s.runs += 1; if (r.hits === 0) s.zeroHit += 1; s.maxHits = Math.max(s.maxHits, r.hits); s.meanHits += r.hits; s.hitsPer60s += r.hits * (3600 / 270);
    }
    for (const k of Object.keys(o)) { o[k].meanHits = r2(o[k].meanHits / o[k].runs); o[k].hitsPer60s = r2(o[k].hitsPer60s / o[k].runs); }
    return o;
  };
  const botStats = summarizeBot(botRuns);
  const botStatsS2 = summarizeBot(botS2Runs);
  // 즉시(<=15f) 피격 위치가 있다면 거리 분포 확인 — 보스 근접/검격 예고 외 내부 시작 위치에 즉시 피격이 있는지
  const immediate = stationary.filter((s) => s.firstHitStep !== null && s.firstHitStep <= 15);
  const rotorImmediate = immediate.filter((s) => s.group === 'rotorInterior');
  const interiorFirstSteps = grpStats.rotorInterior?.firstSteps ?? [];
  const minInteriorHit = interiorFirstSteps.length ? Math.min(...interiorFirstSteps) : null;
  const sortedInterior = [...interiorFirstSteps].sort((a, b) => a - b);
  const pct = (arr: number[], q: number) => (arr.length ? arr[Math.min(arr.length - 1, Math.floor(arr.length * q))] : null);
  const s2Comparable = reactions.every((rc) => {
    const p2 = botStats[`rotorInterior-r${rc}`]; const s2 = botStatsS2[`rotorInterior-r${rc}`];
    if (!p2 || !s2) return false;
    return p2.meanHits <= s2.meanHits + 0.2 && p2.zeroHit >= Math.floor(s2.zeroHit - 0.15 * s2.runs);
  });
  const checks = {
    rotorInteriorHasPositions: (grpStats.rotorInterior?.n ?? 0) > 100,
    arenaGridHasPositions: (grpStats.arenaGrid?.n ?? 0) > 100,
    noImmediateHitInsideRotor: rotorImmediate.length === 0 && (minInteriorHit === null || minInteriorHit > 15),
    noTransitionFrameHitOutsideBoss: stationary.every((s) => s.firstHitStep !== 1 || s.distBoss <= 22.5),
    immediateHitsOnlyNearBoss: immediate.every((s) => s.distBoss <= 80),
    botPhase2NoHarderThanS2: s2Comparable,
    botTargetsCovered: (botStats['rotorInterior-r0']?.runs ?? 0) >= 10 && (botStats['arenaGrid-r0']?.runs ?? 0) >= 10,
  };
  const allOk = Object.values(checks).every(Boolean);
  const out = {
    allOk, checks,
    experiment: EXP_RELEASE.name,
    rotorAt270: rotorInfo,
    rule: '전환 프레임(270f pre-tick)에 gk 초기화 후 4발 투척(보스 240,110 → 플레이어 조준, 3.8px/f) + 검격 4웨이브(예고 36+12i, 폭 39) + 톱니 4기(18+18i 발동). 시작 위치는 전환 시점 플레이어 좌표(phase 1은 ghost로 진행해 270f에 좌표만 옮김).',
    stationarySummary: grpStats,
    rotorInteriorFirstHit: { n: interiorFirstSteps.length, noHit: grpStats.rotorInterior?.noHit ?? null, min: minInteriorHit, p10: pct(sortedInterior, 0.1), median: pct(sortedInterior, 0.5), p90: pct(sortedInterior, 0.9), within15: grpStats.rotorInterior?.within15 ?? null, within30: grpStats.rotorInterior?.within30 ?? null, immediate1: grpStats.rotorInterior?.immediate1 ?? null },
    immediateHits: { count: immediate.length, rotorInteriorCount: rotorImmediate.length, samples: immediate.slice(0, 12) },
    botSummary: botStats,
    botSummaryBaselineS2: botStatsS2,
    botTargetCount: botTargets.length,
    stationaryRows: stationary,
    botRuns,
    botS2Runs,
  };
  writeFileSync(`${OUT}/boundary-positions.json`, JSON.stringify(out, null, 2));
  summary.positions = { allOk, checks, rotorAt270: rotorInfo, rotorInteriorFirstHit: out.rotorInteriorFirstHit, immediateCount: immediate.length, rotorImmediate: rotorImmediate.length, botSummary: botStats, botSummaryBaselineS2: botStatsS2, groupN: { rotorInterior: grpStats.rotorInterior?.n, arenaGrid: grpStats.arenaGrid?.n, reference: grpStats.reference?.n } };
  console.log('positions', JSON.stringify({ allOk, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k), rotorInteriorFirstHit: out.rotorInteriorFirstHit, immediate: { count: immediate.length, rotorInterior: rotorImmediate.length }, botSummary: botStats, botS2: botStatsS2, groupN: { rot: grpStats.rotorInterior?.n, arena: grpStats.arenaGrid?.n } }));
}

writeFileSync(`${OUT}/summary.json`, JSON.stringify({ generatedAt: new Date().toISOString(), summary }, null, 2));
console.log('wrote', OUT);
