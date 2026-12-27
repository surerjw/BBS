/**
 * CMD-20261225-016 — 크로노 전환 스필(900ms 대기 잔여 스폰) 노드 하네스 검증.
 *
 * - `scripts/chronoE2eHarness.ts`(CMD-015, BossBattle 메인 루프 미러)의 `pendingGuard` 옵션을 쓴다.
 *   · `pendingGuard:false` = 수정 전 기준선(BossBattle.tsx `nextAttackRef` 가드 없음) 재현
 *   · `pendingGuard:true`  = 수정 후 컴포넌트(`nextAttackRef.current == null` 가드) 미러
 * - Node 하네스의 `waitFrames`는 **게임 스텝 수**다(60Hz 페이서: 900ms=54스텝, 30Hz rAF=27스텝).
 * - 실행:
 *     npx esbuild scripts/chronoFixCmd016NodeQa.ts --bundle --platform=node --format=esm --outfile=.tmp-test/chronoFixCmd016NodeQa.mjs
 *     node .tmp-test/chronoFixCmd016NodeQa.mjs            (기본: 수정 전 기준선 → p0/node-baseline.json)
 *     CMD016_OUT=... node .tmp-test/chronoFixCmd016NodeQa.mjs   (출력 경로 지정)
 * - 게임 코드·운영 DB·네트워크 없음. 테스트 도구 전용.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import type { Difficulty } from '../src/game/types';
import { hpToStage } from '../src/game/types';
import {
  BOSS_MAX_HP,
  createFullRun,
  installSeededRandom,
  seedRandom,
  stepChronoSim,
  type ChronoSim,
} from './chronoE2eHarness';

const OUT = process.env.CMD016_OUT ?? 'docs/data/chrono-qa-fixes-cmd016/p0';
const OUT_FILE = process.env.CMD016_FILE ?? 'node-baseline.json';
const DIFFS: Difficulty[] = ['easy', 'normal', 'hard', 'impossible'];
const WAIT_STEPS = [27, 54, 0]; // 30Hz rAF=27스텝 · 60Hz(120/144Hz rAF 포함 60Hz 페이서)=54스텝 · 즉시=0

function sha256(s: string): string {
  return createHash('sha256').update(s).digest('hex');
}

interface SpillEvent {
  frame: number;
  patternTick: number;
  kind: string;
  stage: number;
  bossHits: number;
  bullets: number;
  blades: number;
  bulletsInFieldAfter: number;
}

interface RunResult {
  difficulty: Difficulty;
  guard: boolean;
  waitSteps: number;
  outcome: string | null;
  frames: number;
  counterHits: { frame: number; bossHits: number; stageBefore: number; attackKindBefore: string; patternTickAtHit: number }[];
  stageStarts: { frame: number; bossHits: number; attackKind: string; attackDuration: number; patternTick: number }[];
  spills: SpillEvent[];
  bulletsAtStageStart: { frame: number; bossHits: number; attackKind: string; bullets: number; blades: number; patternTick: number }[];
  firstAttackFrames: { frame: number; bossHits: number; attackKind: string; patternTick: number; bulletsAfter: number; bladesAfter: number }[];
  waitFramesCount: number;
  maxBullets: number;
  hitsDuringWait: number;
  spawnCount: number;
  spawnPatternTicksByStage: Record<string, number[]>;
  victoryFrame: number | null;
  rampageEntryFrame: number | null;
  finalCounterFrame: number | null;
}

function runFlow(difficulty: Difficulty, guard: boolean, waitSteps: number, seed: number, maxFrames = 20000): RunResult {
  seedRandom(seed);
  const restore = installSeededRandom();
  const mode = difficulty === 'impossible' ? 'impossible' : 'normal';
  const sim: ChronoSim = createFullRun({
    mode,
    difficulty,
    counterPolicy: 'perfect',
    waitFrames: waitSteps,
    ghost: true, // 피격·탄 제거 없음 → 흐름 타이밍이 난수·피격에 의존하지 않는다
    pendingGuard: guard,
    maxFrames,
  });
  const out: RunResult = {
    difficulty, guard, waitSteps,
    outcome: null, frames: 0,
    counterHits: [], stageStarts: [], spills: [], bulletsAtStageStart: [], firstAttackFrames: [],
    waitFramesCount: 0, maxBullets: 0, hitsDuringWait: 0, spawnCount: 0,
    spawnPatternTicksByStage: {}, victoryFrame: null, rampageEntryFrame: null, finalCounterFrame: null,
  };
  let prevBossHits = 0;
  let prevAttackKind: string = sim.attackKind;
  let prevSpawns = 0;
  let prevRampage = false;
  let pendingEndedAtFrame = -1;
  let stageKey = 'init';
  try {
    let guardLoop = 0;
    while (!sim.finished && guardLoop < maxFrames) {
      const pendingBefore = sim.pendingKind !== null;
      const bossHitsBefore = sim.bossHits;
      const patternBefore = sim.patternTick;
      const kindBefore = sim.attackKind;
      const bulletsBefore = sim.bullets.length;
      const bladesBefore = sim.blades.length;
      const rafBefore = sim.rafTick;
      stageKey = `s${Math.min(4, hpToStage(Math.max(BOSS_MAX_HP - sim.bossHits * 4, 1)))}`;
      stepChronoSim(sim, { x: 0, y: 0 });
      guardLoop += 1;
      out.frames = sim.framesRun;
      if (pendingBefore) out.waitFramesCount += 1;
      if (sim.bossHits > prevBossHits) {
        out.counterHits.push({
          frame: sim.rafTick, bossHits: sim.bossHits,
          stageBefore: hpToStage(Math.max(BOSS_MAX_HP - prevBossHits * 4, 1)),
          attackKindBefore: kindBefore, patternTickAtHit: patternBefore,
        });
        if (sim.bossHits >= 4) out.finalCounterFrame = sim.rafTick;
      }
      // 새 스폰(대기 중이면 스필, 아니면 정상)
      while (prevSpawns < sim.spawnEvents.length) {
        const ev = sim.spawnEvents[prevSpawns];
        prevSpawns += 1;
        const curStage = sim.mode === 'endless' ? sim.stageNo : hpToStage(Math.max(BOSS_MAX_HP - sim.bossHits * 4, 1));
        (out.spawnPatternTicksByStage[stageKey] ??= []).push(ev.patternTick);
        if (pendingBefore) {
          out.spills.push({
            frame: ev.tick, patternTick: ev.patternTick, kind: ev.kind, stage: curStage,
            bossHits: sim.bossHits, bullets: ev.bullets, blades: ev.blades,
            bulletsInFieldAfter: sim.bullets.length,
          });
        }
      }
      // 다음 공격 예약 대기 종료 → 새 단계 시작(startBossTurn이 이 스텝 끝에 호출됨)
      if (pendingBefore && sim.pendingKind === null) {
        pendingEndedAtFrame = sim.rafTick;
        out.stageStarts.push({
          frame: sim.rafTick, bossHits: sim.bossHits, attackKind: sim.attackKind,
          attackDuration: sim.attackDuration, patternTick: sim.patternTick,
        });
        out.bulletsAtStageStart.push({
          frame: sim.rafTick, bossHits: sim.bossHits, attackKind: sim.attackKind,
          bullets: sim.bullets.length, blades: sim.blades.length, patternTick: sim.patternTick,
        });
      }
      // 새 단계 첫 공격 스텝(patternTick 1)
      if (!pendingBefore && sim.rafTick === pendingEndedAtFrame + 1) {
        out.firstAttackFrames.push({
          frame: sim.rafTick, bossHits: sim.bossHits, attackKind: sim.attackKind,
          patternTick: sim.patternTick, bulletsAfter: sim.bullets.length, bladesAfter: sim.blades.length,
        });
      }
      if (!prevRampage && sim.rampageActive) { out.rampageEntryFrame = sim.rafTick; prevRampage = true; }
      if (sim.bullets.length > out.maxBullets) out.maxBullets = sim.bullets.length;
      void bossHitsBefore; void bulletsBefore; void bladesBefore; void rafBefore;
      prevBossHits = sim.bossHits;
      prevAttackKind = sim.attackKind;
    }
  } finally {
    restore();
  }
  void prevAttackKind;
  out.outcome = sim.finishReason;
  out.spawnCount = sim.spawnEvents.length;
  out.hitsDuringWait = sim.hits.filter((h) => h.duringPendingWait).length;
  out.victoryFrame = sim.finishReason === 'victory' ? sim.rafTick : null;
  return out;
}

function stateDigest(sim: ChronoSim): string {
  return JSON.stringify({
    r: sim.rafTick, t: sim.tick, o: sim.overlay, tu: sim.turn, pt: sim.patternTick,
    ak: sim.attackKind, at: sim.attackTimer, ad: sim.attackDuration,
    b: sim.bullets.map((b) => [Math.round(b.x * 100), Math.round(b.y * 100), Math.round(b.vx * 100), Math.round(b.vy * 100), b.kind]),
    bl: sim.blades.map((l) => [l.orientation, Math.round(l.pos * 10), l.width, l.timer, l.fired ? 1 : 0]),
    pl: [Math.round(sim.player.x * 100), Math.round(sim.player.y * 100), sim.player.hp, sim.player.invuln],
    bh: sim.bossHits, cy: sim.cycle, st: sim.stageNo, ra: sim.reversalArmed ? 1 : 0, tr: sim.timeReverseTimer,
    rm: [sim.rampageActive ? 1 : 0, sim.rampageStarted ? 1 : 0], fz: sim.freeze,
    ct: sim.counterTimer, cc: sim.counterConsumed ? 1 : 0, ch: sim.counterHold,
  });
}

/**
 * 전 구간 tick-for-tick 비교용 해시 체인.
 * `skipPendingWait=true`는 900ms 예약 대기 프레임(`pendingKind !== null`, 수정 구간)을 양쪽 모두 제외하고
 * 그 밖의 프레임만 비교한다 — 수정 구간 밖 동등성 검증용.
 */
function runDigest(opts: { mode: 'normal' | 'impossible' | 'endless'; difficulty: Difficulty; guard: boolean; waitSteps: number; seed: number; maxFrames: number; skipPendingWait?: boolean }) {
  seedRandom(opts.seed);
  const restore = installSeededRandom();
  const sim = createFullRun({
    mode: opts.mode, difficulty: opts.difficulty, counterPolicy: 'perfect', waitFrames: opts.waitSteps,
    ghost: true, pendingGuard: opts.guard, maxFrames: opts.maxFrames,
  });
  const h = createHash('sha256');
  const frames: string[] = [];
  let compared = 0;
  let skipped = 0;
  try {
    let g = 0;
    while (!sim.finished && g < opts.maxFrames) {
      const pendingBefore = sim.pendingKind !== null;
      stepChronoSim(sim, { x: 0, y: 0 });
      g += 1;
      if (opts.skipPendingWait && pendingBefore) { skipped += 1; continue; }
      const d = stateDigest(sim);
      h.update(d);
      compared += 1;
      if (frames.length < 200000) frames.push(sha256(d).slice(0, 16));
    }
  } finally {
    restore();
  }
  return { hash: h.digest('hex'), frames: sim.framesRun, compared, skipped, outcome: sim.finishReason, frameDigests: frames };
}

mkdirSync(OUT, { recursive: true });
const t0 = Date.now();
const result: Record<string, unknown> = {
  generatedAt: new Date().toISOString(),
  mode: 'Node harness (chronoE2eHarness.ts pendingGuard 옵션) · ghost · auto perfect counter · seed 8201/9101',
  note: 'waitSteps는 게임 스텝 수(60Hz 페이서). 30Hz rAF=27스텝, 60/120/144Hz rAF=54스텝(가상 rAF 브라우저 시험에서 확인).',
};

// ── 1) 프레임 스윕: 수정 전(guard=false) vs 수정 후(guard=true) ──────────────────────
const sweep: Record<string, unknown> = {};
for (const diff of DIFFS) {
  for (const w of WAIT_STEPS) {
    for (const guard of [false, true]) {
      const r = runFlow(diff, guard, w, 8201);
      sweep[`${diff}_w${w}_${guard ? 'guard' : 'baseline'}`] = r;
      console.log(
        `${diff} w${w} ${guard ? 'GUARD   ' : 'BASELINE'}`,
        'outcome', r.outcome, 'frames', r.frames,
        'spills', r.spills.length, r.spills.map((s) => `${s.kind}@${s.patternTick}x${s.bullets}b+${s.blades}bl`).join(','),
        'carryAtStageStart', r.bulletsAtStageStart.map((s) => s.bullets).join('/'),
        'waits', r.waitFramesCount,
      );
    }
  }
}
result.frameSweep = sweep;

// ── 2) 수정 전후 요약 ────────────────────────────────────────────────────────────
const summary: Record<string, unknown> = {};
for (const diff of DIFFS) {
  const row: Record<string, unknown> = {};
  for (const w of WAIT_STEPS) {
    const b = sweep[`${diff}_w${w}_baseline`] as RunResult;
    const g = sweep[`${diff}_w${w}_guard`] as RunResult;
    row[`w${w}`] = {
      baselineSpills: b.spills.length,
      guardSpills: g.spills.length,
      baselineBulletsAtStageStart: b.bulletsAtStageStart.map((s) => s.bullets),
      guardBulletsAtStageStart: g.bulletsAtStageStart.map((s) => s.bullets),
      baselineFrames: b.frames, guardFrames: g.frames,
      baselineVictoryFrame: b.victoryFrame, guardVictoryFrame: g.victoryFrame,
      baselineStageStartFrames: b.stageStarts.map((s) => s.frame),
      guardStageStartFrames: g.stageStarts.map((s) => s.frame),
      baselineCounterFrames: b.counterHits.map((c) => c.frame),
      guardCounterFrames: g.counterHits.map((c) => c.frame),
      spillDetail: b.spills,
    };
  }
  summary[diff] = row;
}
result.summary = summary;

// ── 3) 전 구간 동등성: 30Hz(대기 27스텝, 기준선 스필 0) 4난이도 — 대기 프레임 제외 ──────────
const equiv30: Record<string, unknown> = {};
for (const diff of DIFFS) {
  const mode = diff === 'impossible' ? 'impossible' : 'normal';
  const base = runDigest({ mode, difficulty: diff, guard: false, waitSteps: 27, seed: 8201, maxFrames: 20000, skipPendingWait: true });
  const guard = runDigest({ mode, difficulty: diff, guard: true, waitSteps: 27, seed: 8201, maxFrames: 20000, skipPendingWait: true });
  let firstDiff = -1;
  const n = Math.min(base.frameDigests.length, guard.frameDigests.length);
  for (let i = 0; i < n; i += 1) if (base.frameDigests[i] !== guard.frameDigests[i]) { firstDiff = i; break; }
  equiv30[diff] = {
    identical: base.hash === guard.hash,
    hashBaseline: base.hash, hashGuard: guard.hash,
    framesBaseline: base.frames, framesGuard: guard.frames,
    comparedFramesBaseline: base.compared, comparedFramesGuard: guard.compared,
    skippedWaitFramesBaseline: base.skipped, skippedWaitFramesGuard: guard.skipped,
    outcomeBaseline: base.outcome, outcomeGuard: guard.outcome,
    firstDiffFrame: firstDiff,
  };
  console.log('equiv30', diff, equiv30[diff]);
}
result.equiv30 = equiv30;

// ── 4) 무한모드 동등성(가드 무관: nextAttackRef 미사용) ─────────────────────────────
const eqEndless: Record<string, unknown> = {};
for (const diff of ['impossible'] as Difficulty[]) {
  const base = runDigest({ mode: 'endless', difficulty: diff, guard: false, waitSteps: 54, seed: 8201, maxFrames: 8000 });
  const guard = runDigest({ mode: 'endless', difficulty: diff, guard: true, waitSteps: 54, seed: 8201, maxFrames: 8000 });
  let firstDiff = -1;
  const n = Math.min(base.frameDigests.length, guard.frameDigests.length);
  for (let i = 0; i < n; i += 1) if (base.frameDigests[i] !== guard.frameDigests[i]) { firstDiff = i; break; }
  eqEndless[diff] = {
    identical: base.hash === guard.hash, hashBaseline: base.hash, hashGuard: guard.hash,
    framesBaseline: base.frames, framesGuard: guard.frames, outcomeBaseline: base.outcome, outcomeGuard: guard.outcome,
    firstDiffFrame: firstDiff,
  };
  console.log('equivEndless', diff, eqEndless[diff]);
}
result.equivEndless = eqEndless;

// ── 5) 60Hz 불가능 타임라인(수정 전후 이벤트 시각 동일 여부) ────────────────────────
const tl60: Record<string, unknown> = {};
for (const diff of DIFFS) {
  const b = sweep[`${diff}_w54_baseline`] as RunResult;
  const g = sweep[`${diff}_w54_guard`] as RunResult;
  const same = (a: unknown, c: unknown) => JSON.stringify(a) === JSON.stringify(c);
  const fa = (r: RunResult) => r.firstAttackFrames.map((f) => ({ frame: f.frame, bossHits: f.bossHits, attackKind: f.attackKind, patternTick: f.patternTick }));
  tl60[diff] = {
    stageStartFramesEqual: same(b.stageStarts.map((s) => s.frame), g.stageStarts.map((s) => s.frame)),
    firstAttackFramesEqual: same(fa(b), fa(g)),
    guardFirstAttackFrames: g.firstAttackFrames,
    baselineFirstAttackBulletsAfter: b.firstAttackFrames.map((f) => f.bulletsAfter),
    guardFirstAttackBulletsAfter: g.firstAttackFrames.map((f) => f.bulletsAfter),
    counterHitFramesEqual: same(b.counterHits.map((c) => c.frame), g.counterHits.map((c) => c.frame)),
    victoryFrameEqual: b.victoryFrame === g.victoryFrame,
    attackDurationEqual: same(b.stageStarts.map((s) => s.attackDuration), g.stageStarts.map((s) => s.attackDuration)),
    rampageEntryFrameEqual: b.rampageEntryFrame === g.rampageEntryFrame,
    finalCounterFrameEqual: b.finalCounterFrame === g.finalCounterFrame,
    baselineSpillCount: b.spills.length, guardSpillCount: g.spills.length,
    baselineTotalSpawns: b.spawnCount, guardTotalSpawns: g.spawnCount,
    spawnDelta: b.spawnCount - g.spawnCount,
    guardStageStarts: g.stageStarts,
    guardCounterHits: g.counterHits,
    guardFinalCounterFrame: g.finalCounterFrame,
    guardRampageEntryFrame: g.rampageEntryFrame,
    guardVictoryFrame: g.victoryFrame,
  };
  console.log('timeline60', diff, tl60[diff]);
}
result.timeline60 = tl60;
result.elapsedMs = Date.now() - t0;

writeFileSync(`${OUT}/${OUT_FILE}`, JSON.stringify(result, null, 2));
console.log('wrote', `${OUT}/${OUT_FILE}`, 'in', result.elapsedMs, 'ms');
