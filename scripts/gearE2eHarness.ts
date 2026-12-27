/**
 * CMD-20261225-018 — 기어 나이트 전수 QA용 헤드리스 하네스 (게임 코드 무변경).
 *
 * `src/game/gearKnight.ts`·`gearKnightCurve.ts`·`counter.ts`·`achievementTrackers.ts`의
 * 실제 게임 함수를 호출하고, `src/components/GearKnightBattle.tsx`의 메인 루프 순서를 그대로 옮긴다.
 * (엔진 복제가 아니라 오케스트레이션 미러)
 *
 * 프레임 순서(GearKnightBattle.tsx `loop`):
 *   ① tick++ · freeze 확인/감소 · inPlay && !frozen 게임 시계 advance
 *   ② bossTurn && !frozen: (rampage면 stepRampage) 아니면 maintainPatterns → stepStructures
 *      (stepGearKnight → gearKnightHitTest) → attackTimer--/patternTick++/segmentTick++ → 창 종료 전이
 *   ③ inPlay && !frozen: (playerTurn이면 counterTimer--/미스) → 이동(보스 턴 2.6 · 반격 턴 4.2 px/f, 클램프 14)
 *      → invuln--/hurtFlash-- → 회전기어 내부 트래커
 *   ④ setTimeout 전환(900ms 등)은 60fps 환산 프레임 수로 모사하고 프레임 끝에 처리.
 * 무작위(`Math.random`)는 시드 PRNG로 교체한다. 테스트/도구 계층이며 프로덕션 번들·DB에 쓰지 않는다.
 */

import { ARENA, hpToStage, type Difficulty } from '../src/game/types';
import {
  createGearKnightState,
  startGearAttack,
  spawnThrowWave,
  stepGearKnight,
  gearKnightHitTest,
  gearRotorAt,
  rotorAngles,
  type GearAttackKind,
  type GearMods,
  type GearKnightState,
  type ThrownGear,
  type Rotor,
  type SlashAttack,
  type ChainGear,
} from '../src/game/gearKnight';
import { endlessCycleRow, endlessMods, endlessSequence } from '../src/game/gearKnightCurve';
import { COUNTER_WINDOW, isPerfectTiming } from '../src/game/counter';
import {
  ACHIEVEMENT_THRESHOLDS,
  createRotorTracker,
  evaluateGearRotorAchievement,
} from '../src/game/achievementTrackers';

export const PLAYER_RADIUS = 7;
export const PLAYER_CLAMP = 14;
export const PLAYER_MAX_HP = 5;
export const INVULN_FRAMES = 90;
export const ATTACK_DURATION = 450;
export const IMPOSSIBLE_ATTACK_DURATION = 540;
export const RAMPAGE_WARNING_DURATION = 120;
export const RAMPAGE_DURATION = 22 * 60;
export const TRANSITION_MS = 900;
export const BOSS_X = ARENA.w / 2;
export const BOSS_Y = 110;
export const BOSS_MAX_HP = 16;
export const BOSS_HITS_TO_WIN = 4;
export const DEFAULT_WAIT_FRAMES = 54;

export type SimMode = 'normal' | 'impossible' | 'endless' | 'practice';
export type CounterPolicy = 'perfect' | 'normal' | 'miss' | 'early';

export interface RampagePhaseDef {
  duration: number;
  patterns: GearAttackKind[];
  enhancedSlash?: boolean;
  mods?: GearMods;
}
/** GearKnightBattle.tsx RAMPAGE_PHASES 그대로(메시지 제외). */
export const RAMPAGE_PHASES: RampagePhaseDef[] = [
  { duration: 210, patterns: ['throw', 'chain'], mods: { forceThrows: 2 } },
  { duration: 390, patterns: ['rotor', 'throw'], mods: { forceThrows: 2 } },
  { duration: 330, patterns: ['slash', 'chain'], enhancedSlash: true },
  { duration: 240, patterns: ['throw', 'chain'], mods: { forceThrows: 3 } },
  { duration: 150, patterns: ['slash'] },
];
export const RAMPAGE_STARTS: number[] = RAMPAGE_PHASES.map((_, i) =>
  RAMPAGE_PHASES.slice(0, i).reduce((s, p) => s + p.duration, 0),
);

function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * CMD-20261225-019 격리 후보 실험 설정(기본 null = CMD-018 기준선 그대로).
 * 게임 코드 커밋과 같은 로직을 하네스에 주입해 동일 조건 A/B 비교에 쓴다.
 *  - candidateA: 쉬움·보통 3단계 ['rotor'], 4단계 ['throw','slash','chain'] (회전 제외 복합)
 *  - impossibleStage3: 'baseline' | 'B' (rotor+throw+chain)
 *  - impossibleS3Mods: 불가능 3단계 mods(후보 B 변형)
 *  - impossibleS3Schedule: 불가능 3단계 제한적 시간표(후보 C) — [{ tick, kind }]을 그 segmentTick에 1회 발동
 */
export interface BalanceExperiment {
  name: string;
  candidateA?: boolean;
  impossibleStage3?: 'baseline' | 'B';
  impossibleS3Mods?: GearMods;
  impossibleS3Schedule?: Array<{ tick: number; kind: GearAttackKind }>;
  /** 후보 C(시간표 변형): 불가능 3단계에서 지정 tick에 시퀀스를 교체(구조 초기화)해 2부 시간표를 만든다. */
  impossibleS3Phases?: Array<{ tick: number; sequence: GearAttackKind[]; clear?: boolean }>;
}
let activeExperiment: BalanceExperiment | null = null;
export function setBalanceExperiment(exp: BalanceExperiment | null): void {
  activeExperiment = exp;
}
export function getBalanceExperiment(): BalanceExperiment | null {
  return activeExperiment;
}

/** GearKnightBattle.tsx `pickGearSequence` + CMD-019 후보 실험 분기(기본은 기준선과 동일). */
export function pickGearSequence(stage: number, difficulty: Difficulty): GearAttackKind[] {
  const three: GearAttackKind[] = ['throw', 'slash', 'chain'];
  if (difficulty === 'impossible') {
    if (stage === 1) return ['throw', 'chain'];
    if (stage === 2) return shuffle(three);
    if (stage === 3) {
      if (activeExperiment?.impossibleStage3 === 'B') return ['rotor', 'throw', 'chain'];
      return ['rotor', 'throw'];
    }
    return ['rotor', 'throw', 'chain'];
  }
  if (stage === 1) return ['throw'];
  if (difficulty === 'hard' && stage <= 3) {
    if (stage === 2) return shuffle(three).slice(0, 2);
    return shuffle(three);
  }
  if (stage === 2) return shuffle(three).slice(0, 2);
  if (stage === 4 && difficulty === 'hard') {
    return shuffle([...shuffle(three).slice(0, 1), 'rotor']);
  }
  if (activeExperiment?.candidateA) {
    // 후보 A: 쉬움·보통 3단계 회전기어 단독 학습 / 4단계 회전 제외 복합(throw+slash+chain)
    if (stage === 3) return ['rotor'];
    return shuffle(three);
  }
  return shuffle(['throw', 'rotor', 'slash', 'chain'] as GearAttackKind[]).slice(0, 3);
}

/** 불가능 3단계 mods(기준선은 빈 객체 · 후보 B만 실험값). */
export function impossibleStage3Mods(): GearMods {
  return activeExperiment?.impossibleS3Mods ? { ...activeExperiment.impossibleS3Mods } : {};
}

export function gearDifficultyFor(mode: SimMode, difficulty: Difficulty): Difficulty {
  return mode === 'normal' || mode === 'practice' ? difficulty : 'impossible';
}

export function msToFrames(ms: number): number {
  return Math.max(0, Math.round((ms * 60) / 1000));
}

// ── 결정론적 난수 ──────────────────────────────────────────────────────────
let prngState = 0x9e3779b9;
export function seedRandom(seed: number): void {
  prngState = seed >>> 0;
}
function seededRandom(): number {
  prngState = (prngState + 0x6d2b79f5) >>> 0;
  let t = prngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function installSeededRandom(): () => void {
  const original = Math.random;
  Math.random = seededRandom;
  return () => {
    Math.random = original;
  };
}

export interface HitEvent {
  tick: number;
  stageNo: number;
  cycle: number;
  rampage: boolean;
  patternTick: number;
  source: string;
  detail: string;
  dmg: number;
  hpAfter: number;
  x: number;
  y: number;
  invulnBefore: number;
  duringTransition: boolean;
}

export interface SpawnEvent {
  tick: number;
  segmentTick: number;
  patternTick: number;
  type: 'start' | 'throwWave' | 'secondSlash' | 'restart' | 'rampagePhase' | 'chainEngage' | 'scheduled';
  kind: GearAttackKind | null;
  count?: number;
  extra?: Record<string, unknown>;
}

export interface PendingTransition {
  wait: number;
  totalWait: number;
  kind: 'counterNext' | 'endlessNext';
  nextStage: number;
  nextCycle?: number;
}

export interface GearSimOptions {
  mode: SimMode;
  difficulty: Difficulty;
  hp?: number;
  startPos?: { x: number; y: number };
  fxFreeze?: boolean;
  singleWindow?: boolean;
  stage?: 1 | 2 | 3 | 4;
  kind?: GearAttackKind;
  /** 단일 창: 시작 패턴 시퀀스(지정 시 kind/sequence 추론보다 우선). */
  sequence?: GearAttackKind[];
  cycle?: number;
  /** 1회성 창: 모드와 무관하게 지정 mods/enhanced 강제(연습·특수 검증용). */
  mods?: GearMods;
  enhancedSlash?: boolean;
  enhancedThrow?: boolean;
  /** 무한모드 창: row.enhancedSlash 적용 여부(기본 true) */
  applyEndlessRow?: boolean;
  counterPolicy?: CounterPolicy;
  /** 반격을 누를 정확한 counterTimer 값(지정 시 해당 값에서 1회 입력). */
  counterAt?: number;
  waitFrames?: number;
  maxFrames?: number;
  ghost?: boolean;
  /** 연습모드: 패턴·등급 */
  practicePattern?: GearAttackKind;
  practiceTier?: 'basic' | 'enhanced';
  /** 테스트 진입(무한 사이클 8/10/12) 시작 사이클 */
  startCycle?: number;
  isPlaytest?: boolean;
}

export interface GearSim {
  mode: SimMode;
  difficulty: Difficulty;
  gearDifficulty: Difficulty;
  isPractice: boolean;
  practicePattern?: GearAttackKind;
  practiceTier: 'basic' | 'enhanced';
  isPlaytest: boolean;
  singleWindow: boolean;
  fxFreeze: boolean;
  waitFrames: number;
  maxFrames: number;
  counterPolicy: CounterPolicy;
  counterAt: number | null;
  counterPressedAt: number | null;
  ghost: boolean;

  rafTick: number;
  tick: number;
  patternTick: number;
  segmentTick: number;
  attackSequence: GearAttackKind[];
  currentKind: GearAttackKind;
  attackDuration: number;
  attackTimer: number | undefined;
  boss: { x: number; y: number; hp: number; attackTimer: number | undefined; patternTick: number };
  gk: GearKnightState;
  player: { x: number; y: number; hp: number; invuln: number };
  overlay: 'intro' | 'bossTurn' | 'playerTurn' | 'transition' | 'victory' | 'defeat';
  turn: 'boss' | 'player';
  counterTimer: number;
  counterConsumed: boolean;
  bossHits: number;
  bossHp: number;
  cycle: number;
  stageNo: 1 | 2 | 3 | 4;
  mods: GearMods;
  throwInterval: number;
  restartInterval: number;
  enhancedThrow: boolean;
  enhancedSlash: boolean;
  enhancedSlashSecondWaveStarted: boolean;
  slashStartTick: number;
  enhancedSlashSecondOrientation: 'h' | 'v';
  rampageActive: boolean;
  rampageStarted: boolean;
  rampagePhase: number;
  rampageTick: number;
  freeze: number;
  announcedStage: number;
  hurtFlash: number;
  pending: PendingTransition | null;
  clockFrames: number;
  saved: boolean;

  hits: HitEvent[];
  spawnEvents: SpawnEvent[];
  counters: { tick: number; perfect: boolean; outcome: 'hit' | 'miss'; stageNo: number; cycle: number; counterTimer: number }[];
  transitions: { tick: number; fromStage: number; toStage: number; fromCycle: number; toCycle: number; waitFrames: number; kind: string }[];
  rampageEntries: { tick: number; stageNo: number; hp: number }[];
  rampagePhases: { tick: number; phase: number; patterns: GearAttackKind[]; enhancedSlash: boolean; run: number }[];
  cycleEntries: { tick: number; cycle: number; stageNo: number; sequence: string[]; mods: GearMods; enhancedSlash: boolean; attackDuration: number; throwInterval: number; transitionMs: number }[];
  victoryTick: number | null;
  defeatTick: number | null;
  survivalMs: number | null;
  endlessSubmit: { survivalMs: number; hpLeft: number; cycle: number; stage: number; outcome: 'defeat' } | null;
  rotorTracker: ReturnType<typeof createRotorTracker>;
  rotorInsideAtVictoryMs: number | null;
  rotorAchievementEligible: boolean | null;

  finished: boolean;
  finishReason: 'victory' | 'defeat' | 'window-end' | 'frame-limit' | null;
  framesRun: number;
  // 추적용 birth tick(반응 지연·분석)
  thrownBirth: WeakMap<object, number>;
  rotorBirth: WeakMap<object, number>;
  slashBirth: WeakMap<object, number>;
  chainGearBirth: WeakMap<object, number>;
}

function cloneGk(g: GearKnightState): GearKnightState {
  return {
    attackKind: g.attackKind,
    rotors: g.rotors.map((r) => ({ ...r })),
    thrown: g.thrown.map((t) => ({ ...t })),
    slashes: g.slashes.map((s) => ({ ...s })),
    chainGears: g.chainGears.map((c) => ({ ...c })),
    chainIndex: g.chainIndex,
  };
}
export { cloneGk };

export function clockMs(sim: GearSim): number {
  return Math.round(sim.clockFrames * (1000 / 60));
}

function freezeFor(sim: GearSim, frames: number): void {
  if (!sim.fxFreeze) return;
  sim.freeze = Math.max(sim.freeze, frames);
}

function baseSim(opts: GearSimOptions): GearSim {
  const start = opts.startPos ?? { x: ARENA.w / 2, y: ARENA.h - 70 };
  const mode = opts.mode;
  return {
    mode,
    difficulty: opts.difficulty,
    gearDifficulty: gearDifficultyFor(mode, opts.difficulty),
    isPractice: mode === 'practice',
    practicePattern: opts.practicePattern,
    practiceTier: opts.practiceTier ?? 'basic',
    isPlaytest: opts.isPlaytest ?? false,
    singleWindow: opts.singleWindow ?? false,
    fxFreeze: opts.fxFreeze ?? true,
    waitFrames: opts.waitFrames ?? DEFAULT_WAIT_FRAMES,
    maxFrames: opts.maxFrames ?? 2_000_000,
    counterPolicy: opts.counterPolicy ?? 'perfect',
    counterAt: opts.counterAt ?? null,
    counterPressedAt: null,
    ghost: opts.ghost ?? false,
    rafTick: 0,
    tick: 0,
    patternTick: 0,
    segmentTick: 0,
    attackSequence: [],
    currentKind: 'throw',
    attackDuration: ATTACK_DURATION,
    attackTimer: undefined,
    boss: { x: BOSS_X, y: BOSS_Y, hp: BOSS_MAX_HP, attackTimer: undefined, patternTick: 0 },
    gk: createGearKnightState(),
    player: { x: start.x, y: start.y, hp: opts.hp ?? PLAYER_MAX_HP, invuln: 0 },
    overlay: 'bossTurn',
    turn: 'boss',
    counterTimer: 0,
    counterConsumed: false,
    bossHits: 0,
    bossHp: BOSS_MAX_HP,
    cycle: 1,
    stageNo: 1,
    mods: {},
    throwInterval: 100,
    restartInterval: 150,
    enhancedThrow: false,
    enhancedSlash: false,
    enhancedSlashSecondWaveStarted: false,
    slashStartTick: 0,
    enhancedSlashSecondOrientation: 'h',
    rampageActive: false,
    rampageStarted: false,
    rampagePhase: -1,
    rampageTick: 0,
    freeze: 0,
    announcedStage: 1,
    hurtFlash: 0,
    pending: null,
    clockFrames: 0,
    saved: false,
    hits: [],
    spawnEvents: [],
    counters: [],
    transitions: [],
    rampageEntries: [],
    rampagePhases: [],
    cycleEntries: [],
    victoryTick: null,
    defeatTick: null,
    survivalMs: null,
    endlessSubmit: null,
    rotorTracker: createRotorTracker(),
    rotorInsideAtVictoryMs: null,
    rotorAchievementEligible: null,
    finished: false,
    finishReason: null,
    framesRun: 0,
    thrownBirth: new WeakMap(),
    rotorBirth: new WeakMap(),
    slashBirth: new WeakMap(),
    chainGearBirth: new WeakMap(),
  };
}

function markBirths(sim: GearSim): void {
  for (const t of sim.gk.thrown) if (!sim.thrownBirth.has(t)) sim.thrownBirth.set(t, sim.rafTick);
  for (const r of sim.gk.rotors) if (!sim.rotorBirth.has(r)) sim.rotorBirth.set(r, sim.rafTick);
  for (const s of sim.gk.slashes) if (!sim.slashBirth.has(s)) sim.slashBirth.set(s, sim.rafTick);
  for (const c of sim.gk.chainGears) if (!sim.chainGearBirth.has(c)) sim.chainGearBirth.set(c, sim.rafTick);
}

/** GearKnightBattle.tsx `startBossTurn` 미러. */
function startBossTurn(sim: GearSim, sequence: GearAttackKind[], stageOverride?: number, cycleOverride?: number): void {
  const stage = (stageOverride ?? hpToStage(Math.max(BOSS_MAX_HP - sim.bossHits * 4, 1))) as 1 | 2 | 3 | 4;
  const currentCycle = cycleOverride ?? sim.cycle;
  sim.turn = 'boss';
  sim.overlay = 'bossTurn';
  sim.gk = createGearKnightState();
  sim.attackSequence = [...sequence];
  sim.segmentTick = 0;
  sim.currentKind = sequence[0] ?? 'throw';
  sim.stageNo = stage;
  sim.cycle = currentCycle;
  sim.mods = sim.mode === 'endless'
    ? endlessMods(currentCycle, sequence)
    : sim.mode === 'impossible' && stage === 4
      ? { forceThrows: 3, rotorGapDeg: 50 }
      : sim.mode === 'impossible' && stage === 3
        ? impossibleStage3Mods()
        : {};
  sim.throwInterval = sim.mode === 'endless'
    ? endlessCycleRow(currentCycle).throwInterval
    : sim.mode === 'impossible' ? 90 : 100;
  sim.restartInterval = 150;
  sim.enhancedThrow = sim.isPractice && sim.practicePattern === 'throw' && sim.practiceTier === 'enhanced';
  sim.enhancedSlash = (sim.isPractice && sim.practicePattern === 'slash' && sim.practiceTier === 'enhanced')
    || (sim.mode === 'endless' && endlessCycleRow(currentCycle).enhancedSlash && sequence.includes('slash'));
  sim.enhancedSlashSecondWaveStarted = false;
  sim.slashStartTick = 0;
  sim.attackDuration = sim.isPractice ? ATTACK_DURATION
    : sim.mode === 'endless' ? endlessCycleRow(currentCycle).attackDuration
      : sim.mode === 'impossible' ? IMPOSSIBLE_ATTACK_DURATION : ATTACK_DURATION;
  sim.attackTimer = sim.attackDuration;
  sim.boss.attackTimer = sim.attackDuration;
  sim.patternTick = 0;
  sim.boss.patternTick = 0;
  sim.rampageActive = false;
  if (stage !== sim.announcedStage) {
    sim.announcedStage = stage;
    freezeFor(sim, 4); // gearPhaseBurst
  }
  for (const kind of sequence) {
    startGearAttack(sim.gk, kind, sim.gearDifficulty, stage, sim.player.x, kind === 'slash' && sim.enhancedSlash, undefined, sim.mods);
    if (kind === 'slash' && sim.enhancedSlash) {
      sim.enhancedSlashSecondOrientation = sim.gk.slashes[0]?.orientation === 'h' ? 'v' : 'h';
    }
    if (kind === 'throw') {
      spawnThrowWave(sim.gk, sim.gearDifficulty, stage, BOSS_X, BOSS_Y, sim.player.x, sim.player.y, sim.enhancedThrow, sim.enhancedThrow ? -0.22 : 0, sim.mods);
    }
  }
  markBirths(sim);
  sim.spawnEvents.push({ tick: sim.rafTick, segmentTick: 0, patternTick: 0, type: 'start', kind: null, extra: { sequence, stage, cycle: currentCycle, mods: sim.mods, enhancedSlash: sim.enhancedSlash } });
  if (sim.mode === 'endless') {
    const row = endlessCycleRow(currentCycle);
    sim.cycleEntries.push({ tick: sim.rafTick, cycle: currentCycle, stageNo: stage, sequence: [...sequence], mods: { ...sim.mods }, enhancedSlash: sim.enhancedSlash, attackDuration: sim.attackDuration, throwInterval: sim.throwInterval, transitionMs: row.transitionMs });
  }
}

function startRampage(sim: GearSim): void {
  sim.turn = 'boss';
  sim.overlay = 'bossTurn';
  sim.gk = createGearKnightState();
  sim.attackSequence = [];
  sim.segmentTick = 0;
  sim.rampageActive = true;
  sim.rampageStarted = true;
  sim.rampagePhase = -1;
  sim.rampageTick = 0;
  sim.attackTimer = RAMPAGE_WARNING_DURATION + RAMPAGE_DURATION;
  sim.boss.attackTimer = sim.attackDuration;
  sim.patternTick = 0;
  sim.boss.patternTick = 0;
  sim.rampageEntries.push({ tick: sim.rafTick, stageNo: sim.stageNo, hp: sim.player.hp });
  freezeFor(sim, 7); // gearRampageBurst
}

function beginPlayerTurn(sim: GearSim): void {
  sim.turn = 'player';
  sim.overlay = 'playerTurn';
  sim.gk = createGearKnightState();
  sim.counterTimer = COUNTER_WINDOW;
  sim.counterConsumed = false;
  sim.rampageActive = false;
  if (sim.singleWindow) {
    sim.finished = true;
    sim.finishReason = 'window-end';
  }
}

function advanceEndless(sim: GearSim): void {
  const nextStage = (sim.stageNo >= 4 ? 1 : sim.stageNo + 1) as 1 | 2 | 3 | 4;
  const nextCycle = sim.stageNo >= 4 ? sim.cycle + 1 : sim.cycle;
  const row = endlessCycleRow(nextCycle);
  sim.overlay = 'transition';
  sim.turn = 'boss';
  sim.boss.attackTimer = undefined;
  sim.gk = createGearKnightState();
  sim.stageNo = nextStage;
  sim.cycle = nextCycle;
  sim.announcedStage = nextStage;
  sim.pending = { wait: msToFrames(row.transitionMs), totalWait: msToFrames(row.transitionMs), kind: 'endlessNext', nextStage, nextCycle };
  if (nextStage === 1) {
    sim.bossHits = 0;
    sim.bossHp = BOSS_MAX_HP;
    freezeFor(sim, 6); // gearCycleBurst
  } else {
    freezeFor(sim, 4); // gearPhaseBurst
  }
  sim.transitions.push({ tick: sim.rafTick, fromStage: sim.stageNo, toStage: nextStage, fromCycle: sim.cycle, toCycle: nextCycle, waitFrames: msToFrames(row.transitionMs), kind: 'endless' });
}

function endAttackWindow(sim: GearSim): void {
  sim.boss.attackTimer = undefined;
  if (sim.singleWindow) {
    sim.finished = true;
    sim.finishReason = 'window-end';
    return;
  }
  if (sim.isPractice && sim.practicePattern) {
    startBossTurn(sim, [sim.practicePattern]);
    return;
  }
  if (sim.mode === 'endless') {
    advanceEndless(sim);
    return;
  }
  if (sim.mode === 'impossible' && sim.stageNo === 4 && !sim.rampageStarted) {
    startRampage(sim);
    return;
  }
  beginPlayerTurn(sim);
}

function maintainPatterns(sim: GearSim, stage: number): void {
  // 후보 C(시간표 변형): 불가능 3단계에서 지정 segmentTick에 시퀀스를 교체한다.
  if (activeExperiment?.impossibleS3Phases && sim.mode === 'impossible' && stage === 3 && !sim.rampageActive) {
    for (const ph of activeExperiment.impossibleS3Phases) {
      if (sim.segmentTick !== ph.tick) continue;
      if (ph.clear !== false) sim.gk = createGearKnightState();
      sim.attackSequence = [...ph.sequence];
      sim.enhancedSlash = false;
      sim.enhancedSlashSecondWaveStarted = false;
      sim.slashStartTick = sim.segmentTick;
      for (const kind of ph.sequence) {
        if (kind === 'throw') continue; // throw 웨이브는 아래 throw 블록(또는 phase 시작 보충)에서 생성
        startGearAttack(sim.gk, kind, sim.gearDifficulty, stage, sim.player.x, false, undefined, sim.mods);
        sim.spawnEvents.push({ tick: sim.rafTick, segmentTick: sim.segmentTick, patternTick: sim.patternTick, type: 'scheduled', kind, extra: { phaseTick: ph.tick } });
      }
      if (ph.sequence.includes('throw') && sim.segmentTick % sim.throwInterval !== 0) {
        spawnThrowWave(sim.gk, sim.gearDifficulty, stage, BOSS_X, BOSS_Y, sim.player.x, sim.player.y, false, 0, sim.mods);
      }
    }
  }
  if (sim.attackSequence.includes('throw')) {
    if (sim.enhancedThrow) {
      if (sim.segmentTick > 0 && (sim.segmentTick - 48) % 180 === 0) {
        spawnThrowWave(sim.gk, sim.gearDifficulty, stage, BOSS_X, BOSS_Y, sim.player.x, sim.player.y, true, 0.22, sim.mods);
        sim.spawnEvents.push({ tick: sim.rafTick, segmentTick: sim.segmentTick, patternTick: sim.patternTick, type: 'throwWave', kind: 'throw', extra: { offset: 0.22, enhanced: true } });
      } else if (sim.segmentTick > 0 && sim.segmentTick % 180 === 0) {
        spawnThrowWave(sim.gk, sim.gearDifficulty, stage, BOSS_X, BOSS_Y, sim.player.x, sim.player.y, true, -0.22, sim.mods);
        sim.spawnEvents.push({ tick: sim.rafTick, segmentTick: sim.segmentTick, patternTick: sim.patternTick, type: 'throwWave', kind: 'throw', extra: { offset: -0.22, enhanced: true } });
      }
    } else if (sim.segmentTick > 0 && sim.segmentTick % sim.throwInterval === 0) {
      const before = sim.gk.thrown.length;
      spawnThrowWave(sim.gk, sim.gearDifficulty, stage, BOSS_X, BOSS_Y, sim.player.x, sim.player.y, false, 0, sim.mods);
      sim.spawnEvents.push({ tick: sim.rafTick, segmentTick: sim.segmentTick, patternTick: sim.patternTick, type: 'throwWave', kind: 'throw', count: sim.gk.thrown.length - before });
    }
  }
  if (sim.segmentTick > 0 && sim.segmentTick % sim.restartInterval === 0) {
    for (const kind of sim.attackSequence) {
      if (kind === 'throw') continue;
      const stillActive = kind === 'rotor' ? sim.gk.rotors.length > 0
        : kind === 'slash' ? sim.gk.slashes.length > 0
          : sim.gk.chainGears.some((gear) => gear.active);
      if (!stillActive) {
        startGearAttack(sim.gk, kind, sim.gearDifficulty, stage, sim.player.x, kind === 'slash' && sim.enhancedSlash, undefined, sim.mods);
        sim.spawnEvents.push({ tick: sim.rafTick, segmentTick: sim.segmentTick, patternTick: sim.patternTick, type: 'restart', kind });
        if (kind === 'slash' && sim.enhancedSlash) {
          sim.enhancedSlashSecondWaveStarted = false;
          sim.slashStartTick = sim.segmentTick;
          sim.enhancedSlashSecondOrientation = sim.gk.slashes[0]?.orientation === 'h' ? 'v' : 'h';
        }
      }
    }
  }
  if (sim.enhancedSlash && !sim.enhancedSlashSecondWaveStarted && sim.segmentTick >= sim.slashStartTick + 138) {
    startGearAttack(sim.gk, 'slash', sim.gearDifficulty, stage, sim.player.x, true, sim.enhancedSlashSecondOrientation, sim.mods);
    sim.enhancedSlashSecondWaveStarted = true;
    sim.spawnEvents.push({ tick: sim.rafTick, segmentTick: sim.segmentTick, patternTick: sim.patternTick, type: 'secondSlash', kind: 'slash', extra: { orientation: sim.enhancedSlashSecondOrientation } });
  }
  // 후보 C 제한적 시간표: 불가능 3단계에서 지정 segmentTick에 패턴을 1회 발동한다.
  if (activeExperiment?.impossibleS3Schedule && sim.mode === 'impossible' && stage === 3 && !sim.rampageActive) {
    for (const ev of activeExperiment.impossibleS3Schedule) {
      if (sim.segmentTick === ev.tick) {
        startGearAttack(sim.gk, ev.kind, sim.gearDifficulty, stage, sim.player.x, false, undefined, sim.mods);
        sim.spawnEvents.push({ tick: sim.rafTick, segmentTick: sim.segmentTick, patternTick: sim.patternTick, type: 'scheduled', kind: ev.kind, extra: { tick: ev.tick } });
      }
    }
  }
  markBirths(sim);
}

/** 피해 원인 판별(무변경 순수 함수 · hitTest와 같은 식, 상태 변이 없음). */
export function analyzeHit(gk: GearKnightState, px: number, py: number, pr: number): { dmg: number; sources: Array<{ type: string; index: number; dmg: number; detail: string }> } {
  const sources: Array<{ type: string; index: number; dmg: number; detail: string }> = [];
  let dmg = 0;
  for (let i = 0; i < gk.thrown.length; i += 1) {
    const g = gk.thrown[i];
    if (g.hitCooldown > 0) continue;
    const dx = g.x - px;
    const dy = g.y - py;
    if (dx * dx + dy * dy < (g.r + pr) * (g.r + pr)) {
      dmg = Math.max(dmg, 1);
      sources.push({ type: g.r === 9 ? 'chainShot' : 'thrown', index: i, dmg: 1, detail: `r${g.r}${g.returning ? 'ret' : 'out'}` });
    }
  }
  for (let i = 0; i < gk.rotors.length; i += 1) {
    const r = gk.rotors[i];
    if (!r.danger) continue;
    const dx = px - r.cx;
    const dy = py - r.cy;
    const dist = Math.hypot(dx, dy);
    const centerSafeRadius = 28 + pr;
    if (dist <= centerSafeRadius) continue;
    const arcRadius = r.outerR - r.armWidth / 2;
    const collisionRadius = pr + r.armWidth / 2;
    if (dist > arcRadius + collisionRadius || dist < arcRadius - collisionRadius) continue;
    const angleToPlayer = Math.atan2(dy, dx);
    const { toothSweep, toothHalf } = rotorAngles(r);
    for (let t = 0; t < r.teeth; t += 1) {
      const toothAngle = r.angle + t * toothSweep;
      let diff = angleToPlayer - toothAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const angularOffset = Math.max(0, Math.abs(diff) - toothHalf);
      const nearestX = arcRadius * Math.cos(angularOffset);
      const nearestY = arcRadius * Math.sin(angularOffset);
      const distanceToArc = Math.hypot(dist - nearestX, nearestY);
      if (distanceToArc <= collisionRadius) {
        dmg = Math.max(dmg, 1);
        sources.push({ type: 'rotor', index: i, dmg: 1, detail: `tooth${t}@${(angleToPlayer * 180 / Math.PI).toFixed(1)}deg dist${dist.toFixed(1)}` });
        break;
      }
    }
  }
  for (let i = 0; i < gk.chainGears.length; i += 1) {
    const g = gk.chainGears[i];
    if (!g.active || !g.engaged) continue;
    const dx = g.x - px;
    const dy = g.y - py;
    if (dx * dx + dy * dy < (g.r + pr) * (g.r + pr)) {
      dmg = Math.max(dmg, 1);
      sources.push({ type: 'chainGear', index: i, dmg: 1, detail: `x${g.x.toFixed(1)}` });
    }
  }
  for (let i = 0; i < gk.slashes.length; i += 1) {
    const sl = gk.slashes[i];
    if (!sl.fired || sl.residue <= 0) continue;
    const half = sl.width / 2 + pr;
    if (sl.orientation === 'h' ? Math.abs(py - sl.pos) < half : Math.abs(px - sl.pos) < half) {
      dmg = Math.max(dmg, 2);
      sources.push({ type: 'slash', index: i, dmg: 2, detail: `${sl.orientation}:${sl.pos.toFixed(1)}@${sl.width}` });
    }
  }
  return { dmg, sources };
}

function damagePlayer(sim: GearSim, amount: number, detail: string): boolean {
  if (sim.player.hp <= 0 || sim.overlay === 'defeat' || sim.player.invuln > 0) return false;
  const invulnBefore = sim.player.invuln;
  sim.player.hp = Math.max(0, sim.player.hp - amount);
  sim.player.invuln = INVULN_FRAMES;
  sim.hurtFlash = 24;
  const ev: HitEvent = {
    tick: sim.rafTick,
    stageNo: sim.stageNo,
    cycle: sim.cycle,
    rampage: sim.rampageActive,
    patternTick: sim.patternTick,
    source: detail.split(':')[0],
    detail: detail.slice(detail.indexOf(':') + 1),
    dmg: amount,
    hpAfter: sim.player.hp,
    x: Math.round(sim.player.x * 10) / 10,
    y: Math.round(sim.player.y * 10) / 10,
    invulnBefore,
    duringTransition: sim.overlay === 'transition',
  };
  sim.hits.push(ev);
  if (sim.player.hp <= 0) {
    sim.overlay = 'defeat';
    sim.boss.attackTimer = undefined;
    sim.survivalMs = clockMs(sim);
    sim.defeatTick = sim.rafTick;
    sim.finished = true;
    sim.finishReason = 'defeat';
    if (sim.mode === 'endless') {
      const cycle = sim.cycle;
      const stage = Math.min(4, Math.max(1, sim.stageNo)) as 1 | 2 | 3 | 4;
      if (!sim.isPlaytest) {
        sim.endlessSubmit = { survivalMs: sim.survivalMs, hpLeft: 0, cycle, stage, outcome: 'defeat' };
      }
    } else if (!sim.isPractice && !sim.saved) {
      sim.saved = true;
    }
  }
  return true;
}

function stepStructures(sim: GearSim): void {
  stepGearKnight(sim.gk, sim.gearDifficulty);
  if (sim.ghost) return;
  const px = sim.player.x;
  const py = sim.player.y;
  const info = analyzeHit(sim.gk, px, py, PLAYER_RADIUS);
  const dmg = gearKnightHitTest(sim.gk, px, py, PLAYER_RADIUS);
  if (dmg > 0) {
    const detail = info.sources.length
      ? info.sources.map((s) => `${s.type}:${s.detail}`).join('|')
      : `unknown:${dmg}`;
    damagePlayer(sim, dmg, detail);
  }
}

function stepRampage(sim: GearSim): void {
  sim.rampageTick += 1;
  const total = RAMPAGE_WARNING_DURATION + RAMPAGE_DURATION;
  sim.boss.attackTimer = Math.max(0, total - sim.rampageTick);
  if (sim.rampageTick < RAMPAGE_WARNING_DURATION) return;
  const run = sim.rampageTick - RAMPAGE_WARNING_DURATION;
  if (run >= RAMPAGE_DURATION) {
    sim.rampageActive = false;
    sim.gk = createGearKnightState();
    sim.attackSequence = [];
    if (sim.singleWindow) {
      sim.finished = true;
      sim.finishReason = 'window-end';
    } else {
      beginPlayerTurn(sim);
    }
    return;
  }
  const phaseIndex = RAMPAGE_PHASES.findIndex((phase, index) => run >= RAMPAGE_STARTS[index] && run < RAMPAGE_STARTS[index] + phase.duration);
  if (phaseIndex >= 0 && phaseIndex !== sim.rampagePhase) {
    sim.rampagePhase = phaseIndex;
    sim.segmentTick = 0;
    sim.gk = createGearKnightState();
    const phase = RAMPAGE_PHASES[phaseIndex];
    sim.attackSequence = [...phase.patterns];
    sim.enhancedSlash = Boolean(phase.enhancedSlash);
    sim.enhancedSlashSecondWaveStarted = false;
    sim.slashStartTick = 0;
    sim.throwInterval = 70;
    sim.restartInterval = 240;
    sim.mods = phase.mods ?? {};
    for (const kind of phase.patterns) {
      startGearAttack(sim.gk, kind, 'impossible', 4, sim.player.x, kind === 'slash' && sim.enhancedSlash, undefined, sim.mods);
      if (kind === 'slash' && sim.enhancedSlash) {
        sim.enhancedSlashSecondOrientation = sim.gk.slashes[0]?.orientation === 'h' ? 'v' : 'h';
      }
      if (kind === 'throw') {
        spawnThrowWave(sim.gk, 'impossible', 4, BOSS_X, BOSS_Y, sim.player.x, sim.player.y, false, 0, sim.mods);
      }
    }
    sim.rampagePhases.push({ tick: sim.rafTick, phase: phaseIndex, patterns: [...phase.patterns], enhancedSlash: Boolean(phase.enhancedSlash), run });
    sim.spawnEvents.push({ tick: sim.rafTick, segmentTick: 0, patternTick: sim.patternTick, type: 'rampagePhase', kind: null, extra: { phase: phaseIndex, patterns: phase.patterns } });
  }
  maintainPatterns(sim, 4);
  stepStructures(sim);
  sim.segmentTick += 1;
}

function dealDamageToBoss(sim: GearSim, perfect: boolean): void {
  sim.bossHits += 1;
  sim.bossHp = Math.max(0, BOSS_MAX_HP - sim.bossHits * 4);
  sim.hurtFlash = perfect ? 34 : 24;
  if (perfect) freezeFor(sim, 7);
  sim.counters.push({ tick: sim.rafTick, perfect, outcome: 'hit', stageNo: sim.stageNo, cycle: sim.cycle, counterTimer: sim.counterTimer });
  if (sim.bossHits >= BOSS_HITS_TO_WIN) {
    sim.bossHp = 0;
    sim.overlay = 'victory';
    sim.victoryTick = sim.rafTick;
    sim.survivalMs = clockMs(sim);
    sim.finished = true;
    sim.finishReason = 'victory';
    sim.rotorInsideAtVictoryMs = sim.rotorTracker.result().insideMs;
    sim.rotorAchievementEligible = evaluateGearRotorAchievement(
      { isPractice: sim.isPractice, outcome: 'victory', difficulty: sim.gearDifficulty },
      sim.rotorTracker.result().insideMs,
    );
    if (!sim.isPractice && (sim.mode === 'normal' || sim.mode === 'impossible') && !sim.saved) sim.saved = true;
    return;
  }
  const nextStage = hpToStage(BOSS_MAX_HP - sim.bossHits * 4);
  sim.overlay = 'transition';
  sim.turn = 'boss';
  sim.stageNo = nextStage;
  sim.boss.attackTimer = undefined;
  sim.gk = createGearKnightState();
  sim.pending = { wait: sim.waitFrames, totalWait: sim.waitFrames, kind: 'counterNext', nextStage };
  sim.transitions.push({ tick: sim.rafTick, fromStage: nextStage, toStage: nextStage, fromCycle: sim.cycle, toCycle: sim.cycle, waitFrames: sim.waitFrames, kind: 'counterNext' });
}

function attackBoss(sim: GearSim): void {
  if (sim.overlay !== 'playerTurn' || sim.turn !== 'player') return;
  if (sim.counterConsumed) return;
  sim.counterConsumed = true;
  sim.counterPressedAt = sim.counterTimer;
  const perfect = isPerfectTiming(sim.counterTimer);
  dealDamageToBoss(sim, perfect);
  if (sim.bossHits >= BOSS_HITS_TO_WIN) return;
  sim.overlay = 'transition';
  sim.turn = 'boss';
}

function missCounter(sim: GearSim): void {
  if (sim.overlay !== 'playerTurn' || sim.turn !== 'player') return;
  sim.counterConsumed = true;
  sim.counters.push({ tick: sim.rafTick, perfect: false, outcome: 'miss', stageNo: sim.stageNo, cycle: sim.cycle, counterTimer: sim.counterTimer });
  const stage = hpToStage(Math.max(BOSS_MAX_HP - sim.bossHits * 4, 1));
  startBossTurn(sim, pickGearSequence(stage, sim.gearDifficulty), stage);
}

export interface StepOut {
  frozen: boolean;
  hit: HitEvent | null;
  transitioned: boolean;
}

/** 한 프레임 진행(GearKnightBattle.tsx loop 미러). input은 방향 벡터. */
export function stepGearSim(sim: GearSim, input: { x: number; y: number }): StepOut {
  const out: StepOut = { frozen: false, hit: null, transitioned: false };
  if (sim.finished) return out;
  sim.rafTick += 1;
  sim.framesRun += 1;
  if (sim.framesRun > sim.maxFrames) {
    sim.finished = true;
    sim.finishReason = 'frame-limit';
    return out;
  }
  sim.tick += 1;
  const hpBefore = sim.player.hp;
  const frozen = sim.freeze > 0;
  if (frozen) sim.freeze -= 1;
  out.frozen = frozen;
  const stage = sim.stageNo;
  const inPlay = sim.overlay === 'bossTurn' || sim.overlay === 'playerTurn';
  if (inPlay && !frozen) sim.clockFrames += 1;

  if (sim.overlay === 'bossTurn' && !frozen) {
    if (sim.rampageActive) {
      stepRampage(sim);
    } else {
      maintainPatterns(sim, stage);
      stepStructures(sim);
      if (sim.boss.attackTimer === undefined) sim.boss.attackTimer = sim.attackDuration;
      sim.boss.attackTimer -= 1;
      sim.attackTimer = sim.boss.attackTimer;
      sim.patternTick += 1;
      sim.boss.patternTick = sim.patternTick;
      sim.segmentTick += 1;
      if (sim.boss.attackTimer <= 0 && sim.player.hp > 0) {
        out.transitioned = true;
        endAttackWindow(sim);
      }
    }
  }

  if (inPlay && !frozen) {
    if (sim.overlay === 'playerTurn') {
      sim.counterTimer -= 1;
      if (sim.counterTimer <= 0) missCounter(sim);
    }
    const speed = sim.overlay === 'playerTurn' ? 4.2 : 2.6;
    let dx = input.x;
    let dy = input.y;
    const len = Math.hypot(dx, dy);
    if (len > 0) {
      const strength = Math.min(1, len);
      dx = (dx / len) * speed * strength;
      dy = (dy / len) * speed * strength;
      sim.player.x = Math.min(ARENA.w - PLAYER_CLAMP, Math.max(PLAYER_CLAMP, sim.player.x + dx));
      sim.player.y = Math.min(ARENA.h - PLAYER_CLAMP, Math.max(PLAYER_CLAMP, sim.player.y + dy));
    }
    if (sim.player.invuln > 0) sim.player.invuln -= 1;
    if (sim.hurtFlash > 0) sim.hurtFlash -= 1;
  }

  const insideRotor = gearRotorAt(sim.gk, sim.player.x, sim.player.y, PLAYER_RADIUS);
  sim.rotorTracker.step({
    inside: insideRotor !== null,
    active: sim.overlay === 'bossTurn' && !frozen,
    segmentKey: insideRotor ?? (sim.gk.rotors.length === 1 ? sim.gk.rotors[0] : null),
    hpLostThisFrame: sim.player.hp < hpBefore,
  });

  if (sim.hits.length && out.hit === null && sim.hits[sim.hits.length - 1].tick === sim.rafTick) {
    out.hit = sim.hits[sim.hits.length - 1];
  }

  // setTimeout 전환(프레임 끝 처리)
  if (sim.pending) {
    sim.pending.wait -= 1;
    if (sim.pending.wait <= 0) {
      const p = sim.pending;
      sim.pending = null;
      if (sim.overlay === 'transition') {
        if (p.kind === 'endlessNext') {
          startBossTurn(sim, endlessSequence(p.nextStage, p.nextCycle ?? sim.cycle), p.nextStage, p.nextCycle);
        } else {
          startBossTurn(sim, pickGearSequence(p.nextStage, sim.gearDifficulty), p.nextStage);
        }
      }
    }
  }

  // 반격 자동 입력(프레임 끝 · 실제 입력 이벤트 모사)
  if (sim.overlay === 'playerTurn' && sim.turn === 'player' && !sim.counterConsumed) {
    if (sim.counterAt !== null) {
      if (sim.counterTimer === sim.counterAt) attackBoss(sim);
    } else {
      const policy = sim.counterPolicy;
      if (policy === 'perfect') {
        if (sim.counterTimer <= 90) attackBoss(sim);
      } else if (policy === 'normal') {
        if (sim.counterTimer <= 210) attackBoss(sim);
      } else if (policy === 'early') {
        if (sim.counterTimer <= 265) attackBoss(sim);
      }
    }
  }
  return out;
}

/** 단일 공격 창(패턴 시퀀스) 격리 시뮬레이션. */
export function createIsolatedWindow(opts: {
  difficulty: Difficulty;
  stage: 1 | 2 | 3 | 4;
  sequence: GearAttackKind[];
  cycle?: number;
  hp?: number;
  startPos?: { x: number; y: number };
  fxFreeze?: boolean;
  ghost?: boolean;
  mods?: GearMods;
  enhancedSlash?: boolean;
  maxFrames?: number;
}): GearSim {
  const isEndless = opts.cycle !== undefined;
  const mode: SimMode = isEndless ? 'endless' : opts.difficulty === 'impossible' ? 'impossible' : 'normal';
  const sim = baseSim({
    mode,
    difficulty: opts.difficulty,
    hp: opts.hp,
    startPos: opts.startPos,
    fxFreeze: opts.fxFreeze ?? true,
    singleWindow: true,
    ghost: opts.ghost ?? false,
    maxFrames: opts.maxFrames ?? 100_000,
  });
  sim.bossHits = opts.stage - 1;
  sim.bossHp = BOSS_MAX_HP - sim.bossHits * 4;
  sim.stageNo = opts.stage;
  sim.announcedStage = opts.stage;
  sim.cycle = opts.cycle ?? 1;
  sim.overlay = 'bossTurn';
  sim.turn = 'boss';
  sim.attackSequence = [...opts.sequence];
  sim.currentKind = opts.sequence[0] ?? 'throw';
  sim.mods = opts.mods ?? (isEndless
    ? endlessMods(sim.cycle, opts.sequence)
    : mode === 'impossible' && opts.stage === 4 ? { forceThrows: 3, rotorGapDeg: 50 }
      : mode === 'impossible' && opts.stage === 3 ? impossibleStage3Mods() : {});
  sim.throwInterval = isEndless ? endlessCycleRow(sim.cycle).throwInterval : mode === 'impossible' ? 90 : 100;
  sim.restartInterval = 150;
  sim.enhancedSlash = opts.enhancedSlash ?? (isEndless && endlessCycleRow(sim.cycle).enhancedSlash && opts.sequence.includes('slash'));
  sim.attackDuration = isEndless ? endlessCycleRow(sim.cycle).attackDuration : mode === 'impossible' ? IMPOSSIBLE_ATTACK_DURATION : ATTACK_DURATION;
  sim.attackTimer = sim.attackDuration;
  sim.boss.attackTimer = sim.attackDuration;
  sim.patternTick = 0;
  sim.boss.patternTick = 0;
  sim.segmentTick = 0;
  for (const kind of opts.sequence) {
    startGearAttack(sim.gk, kind, sim.gearDifficulty, opts.stage, sim.player.x, kind === 'slash' && sim.enhancedSlash, undefined, sim.mods);
    if (kind === 'slash' && sim.enhancedSlash) {
      sim.enhancedSlashSecondOrientation = sim.gk.slashes[0]?.orientation === 'h' ? 'v' : 'h';
    }
    if (kind === 'throw') {
      spawnThrowWave(sim.gk, sim.gearDifficulty, opts.stage, BOSS_X, BOSS_Y, sim.player.x, sim.player.y, false, 0, sim.mods);
    }
  }
  markBirths(sim);
  sim.spawnEvents.push({ tick: 0, segmentTick: 0, patternTick: 0, type: 'start', kind: null, extra: { sequence: opts.sequence, stage: opts.stage, cycle: sim.cycle, mods: sim.mods, enhancedSlash: sim.enhancedSlash } });
  if (isEndless) {
    const row = endlessCycleRow(sim.cycle);
    sim.cycleEntries.push({ tick: 0, cycle: sim.cycle, stageNo: opts.stage, sequence: [...opts.sequence], mods: { ...sim.mods }, enhancedSlash: sim.enhancedSlash, attackDuration: sim.attackDuration, throwInterval: sim.throwInterval, transitionMs: row.transitionMs });
  }
  return sim;
}

/** 불가능 최종 폭주 구간만 격리한 창(예고 120f + 본 공격 1320f). */
export function createIsolatedRampage(opts: { hp?: number; startPos?: { x: number; y: number }; fxFreeze?: boolean; ghost?: boolean } = {}): GearSim {
  const sim = baseSim({
    mode: 'impossible',
    difficulty: 'impossible',
    hp: opts.hp,
    startPos: opts.startPos,
    fxFreeze: opts.fxFreeze ?? true,
    singleWindow: true,
    ghost: opts.ghost ?? false,
    maxFrames: 100_000,
  });
  sim.bossHits = 3;
  sim.bossHp = 4;
  sim.stageNo = 4;
  sim.announcedStage = 4;
  sim.overlay = 'bossTurn';
  sim.turn = 'boss';
  sim.rampageActive = true;
  sim.rampageStarted = true;
  sim.rampagePhase = -1;
  sim.rampageTick = 0;
  sim.attackDuration = RAMPAGE_WARNING_DURATION + RAMPAGE_DURATION;
  sim.attackTimer = sim.attackDuration;
  sim.boss.attackTimer = sim.attackDuration;
  sim.patternTick = 0;
  sim.boss.patternTick = 0;
  sim.rampageEntries.push({ tick: 0, stageNo: 4, hp: sim.player.hp });
  freezeFor(sim, 7);
  return sim;
}

/** 전체 판(일반/불가능/무한/연습) — startBattle() 직후 상태. */
export function createFullRun(opts: GearSimOptions): GearSim {
  const sim = baseSim(opts);
  sim.overlay = 'bossTurn';
  sim.turn = 'boss';
  sim.clockFrames = 0;
  const startCycle = opts.startCycle ?? 1;
  sim.cycle = opts.mode === 'endless' ? startCycle : 1;
  sim.stageNo = 1;
  sim.bossHits = 0;
  sim.bossHp = BOSS_MAX_HP;
  sim.announcedStage = 1;
  const first: GearAttackKind[] = sim.isPractice
    ? [opts.practicePattern ?? 'throw']
    : sim.mode === 'endless'
      ? endlessSequence(1, startCycle)
      : pickGearSequence(1, sim.gearDifficulty);
  startBossTurn(sim, first, 1, startCycle);
  return sim;
}

export { ACHIEVEMENT_THRESHOLDS };
