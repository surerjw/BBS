/**
 * CMD-20261225-015 — 크로노 전수 QA용 헤드리스 하네스 (게임 코드 무변경).
 *
 * 목적
 * - `src/game/bullets.ts`·`chronoCurve.ts`·`counter.ts`·`achievementTrackers.ts`·`types.ts`의
 *   **실제 게임 함수**를 그대로 호출하고, `src/components/BossBattle.tsx`의 메인 루프 순서를
 *   그대로 옮겨 헤드리스로 전투를 돌린다(엔진 복제가 아니라 오케스트레이션 미러).
 * - 프레임 순서(BossBattle.tsx `loop`):
 *     ① tick++ · freeze 확인/감소 · stage/chronoSpec 계산 · clockRef.advance(inPlay && !frozen)
 *     ② bossTurn && !frozen: timeReverseTimer 또는 (attackTimer--, patternTick++, 웨이브 스폰 → stepBlades →
 *        stepBullets → offscreen 제거 → hitsPlayer(반지름 7) → 발사된 탄 제거 → 창 종료 전이)
 *     ③ inPlay && timeReverseTimer<=0 && !frozen: playerTurn 카운터 타이머/미스 → counterHold →
 *        (900ms 예약 공격 — 컴포넌트에서는 setTimeout) → 입력 이동(보스 턴 2.6 / 반격 턴 4.2 px/f, 클램프 14) →
 *        invuln-- → hurtFlash--
 * - 900ms 예약(setTimeout)은 60fps 기준 54프레임 대기로 모사한다(`waitFrames`, 기본 54).
 * - 무작위(`Math.random`)는 시드 PRNG로 교체한다.
 * - 이 파일은 테스트/도구 계층이며 프로덕션 번들·DB에 아무것도 쓰지 않는다.
 */

import {
  ARENA,
  hpToStage,
  type AttackKind,
  type Bullet,
  type Difficulty,
  type WarningLine,
} from '../src/game/types';
import {
  spawnAttack,
  stepBullets,
  stepBlades,
  offscreen,
  hitsPlayer,
} from '../src/game/bullets';
import {
  chronoStageSpec,
  onAttackWindowEnd,
  onCounterResolved,
  onReversalEnd,
  type ChronoStageSpec,
} from '../src/game/chronoCurve';
import { COUNTER_WINDOW, isPerfectTiming } from '../src/game/counter';
import {
  ACHIEVEMENT_THRESHOLDS,
  createChronoRampageTracker,
  evaluateChronoAchievement,
} from '../src/game/achievementTrackers';

export const PLAYER_RADIUS = 7;
export const PLAYER_CLAMP = 14;
export const PLAYER_MAX_HP = 5;
export const INVULN_FRAMES = 90;
export const ATTACK_DURATION = 450;
export const IMPOSSIBLE_ATTACK_DURATION = 540;
export const INFINITE_REVERSAL_DURATION = 180;
export const RAMPAGE_WARNING_DURATION = 120;
export const RAMPAGE_DURATION = 22 * 60;
export const BOSS_X = ARENA.w / 2;
export const BOSS_Y = 110;
export const BOSS_MAX_HP = 16;
export const BOSS_HITS_TO_WIN = 4;
/** 900ms `scheduleNextAttack` 대기(60fps 환산). */
export const DEFAULT_WAIT_FRAMES = 54;

export type SimMode = 'normal' | 'impossible' | 'endless';
export type CounterPolicy = 'perfect' | 'normal' | 'miss' | 'early';

export interface SimOptions {
  mode: SimMode;
  difficulty: Difficulty;
  hp?: number;
  startPos?: { x: number; y: number };
  /** 화면 연출 ON(기본, 히트스톱 freeze 발생) / OFF(freeze 없음) */
  fxFreeze?: boolean;
  /** 단일 공격 창만 격리 실행(전이 없음) */
  singleWindow?: boolean;
  /** 단일 창: 난이도별 hp 파생 단계(1~4) */
  stage?: 1 | 2 | 3 | 4;
  /** 단일 창: 공격 종류 */
  kind?: AttackKind;
  /** 단일 창: 무한모드 사이클/단계 */
  cycle?: number;
  /** 반격 자동 정책(기본 perfect) */
  counterPolicy?: CounterPolicy;
  /** 900ms 대기 프레임 */
  waitFrames?: number;
  /** 최대 실행 프레임(안전 상한) */
  maxFrames?: number;
  /** 정적 분석용: 플레이어를 무형(ghost)으로 둔다 — 피격·탄 제거 없음(필드 전개만). */
  ghost?: boolean;
  /**
   * CMD-20261225-016: 900ms 다음 공격 예약 대기(`pendingKind !== null`) 동안 공격 진행을 차단한다.
   * - false: CMD-015 기준선(BossBattle.tsx 수정 전 루프) 재현 — 대기 중에도 attackTimer/patternTick이 진행된다.
   * - true(기본): CMD-016 수정 후 컴포넌트(`nextAttackRef.current == null` 가드) 미러.
   */
  pendingGuard?: boolean;
}

export interface HitEvent {
  tick: number;
  rafTick: number;
  stageNo: number;
  cycle: number;
  rampage: boolean;
  patternTick: number;
  source: 'bullet' | 'blade';
  detail: string;
  dmg: number;
  hpAfter: number;
  x: number;
  y: number;
  invulnBefore: number;
  duringPendingWait: boolean;
}

export interface SpawnEvent {
  tick: number;
  patternTick: number;
  kind: AttackKind;
  combo: string[] | null;
  stage: number;
  bullets: number;
  blades: number;
  isRampage: boolean;
  rampageElapsed: number;
  interval: number;
  progress: number;
  waveId: number;
}

export interface ChronoSim {
  mode: SimMode;
  difficulty: Difficulty;
  singleWindow: boolean;
  fxFreeze: boolean;
  waitFrames: number;
  maxFrames: number;
  counterPolicy: CounterPolicy;
  ghost: boolean;

  rafTick: number;
  tick: number; // 실제 게임 `s.tick`(렌더 tick)
  patternTick: number;
  attackKind: AttackKind;
  attackDuration: number;
  attackTimer: number;
  bullets: Bullet[];
  blades: WarningLine[];
  player: { x: number; y: number; hp: number; invuln: number };
  /** stateRef.current.overlay (ref). React setOverlay는 다음 프레임 시작에 반영된다(useEffect 동기화 미러). */
  overlay: 'bossTurn' | 'playerTurn' | 'victory' | 'defeat';
  /** React overlay state(대기). 다음 step 시작에 ref로 복사된다. */
  reactOverlay: 'bossTurn' | 'playerTurn' | 'victory' | 'defeat';
  overlayPending: boolean;
  turn: 'boss' | 'player';
  counterTimer: number;
  counterConsumed: boolean;
  counterHold: number;
  bossHits: number;
  cycle: number;
  stageNo: 1 | 2 | 3 | 4;
  reversalArmed: boolean;
  timeReverseTimer: number;
  rampageActive: boolean;
  rampageStarted: boolean;
  freeze: number;
  pendingKind: AttackKind | null;
  pendingWait: number;
  pendingGuard: boolean;
  announcedStage: number;
  cycle12Cleared: boolean;

  // 판정·기록
  hpAtRampageEntry: number | null;
  hp1Eligible: boolean | null;
  cycle12Unlock: { survivalMs: number; cycle: number; stage: number } | null;
  endlessSubmit: { survivalMs: number; hpLeft: number; cycle: number; stage: number; outcome: 'defeat' } | null;
  clockFrames: number;
  hits: HitEvent[];
  spawnEvents: SpawnEvent[];
  waveIdSeq: number;
  bulletWave: WeakMap<Bullet, number>;
  bladeWave: WeakMap<WarningLine, number>;
  bulletBirth: WeakMap<Bullet, number>;
  bladeBirth: WeakMap<WarningLine, number>;

  counters: { tick: number; perfect: boolean; outcome: 'hit' | 'miss'; stageNo: number; cycle: number }[];
  reversals: { tick: number; fromCycle: number; toCycle: number; hullFrames: number }[];
  rampageEntries: { tick: number; hp: number; patternTick: number }[];
  rampageEnds: { tick: number; patternTick: number; frames: number }[];

  finished: boolean;
  finishReason: 'victory' | 'defeat' | 'window-end' | 'frame-limit' | null;
  framesRun: number;
  frameLog?: FrameSample[];
  sampleEvery: number;
}

export interface FrameSample {
  frame: number;
  stageNo: number;
  cycle: number;
  attackKind: AttackKind;
  patternTick: number;
  attackTimer: number;
  bullets: number;
  blades: number;
  unfiredBlades: number;
  hp: number;
  invuln: number;
  playerX: number;
  playerY: number;
  overlay: string;
  timeReverseTimer: number;
  rampage: boolean;
  waveIdMax: number;
  liveWaves: number;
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

// ── BossBattle.tsx의 pickAttack 그대로 ───────────────────────────────────────
export function pickAttack(prev: AttackKind, stage: number, level: Difficulty): AttackKind {
  if (level === 'impossible') return 'mixed';
  const pool: AttackKind[] = stage >= 2
    ? ['hands', 'radial', 'hourglass', 'blades']
    : ['hands', 'radial', 'hourglass'];
  const canMix = level === 'hard' ? stage >= 3 : level === 'normal' ? stage >= 4 : false;
  if (canMix) pool.push('mixed');
  const options = pool.filter((k) => k !== prev);
  return options[Math.floor(Math.random() * options.length)];
}

/** 난이도×단계에서 `pickAttack`이 고를 수 있는 공격 종류 집합(직전 공격을 모르는 일반론). */
export function stageKindPool(difficulty: Difficulty, stage: 1 | 2 | 3 | 4): AttackKind[] {
  if (difficulty === 'impossible') return ['mixed'];
  const pool: AttackKind[] = stage >= 2
    ? ['hands', 'radial', 'hourglass', 'blades']
    : ['hands', 'radial', 'hourglass'];
  const canMix = difficulty === 'hard' ? stage >= 3 : difficulty === 'normal' ? stage >= 4 : false;
  if (canMix) pool.push('mixed');
  return pool;
}

function createSimBase(opts: SimOptions): ChronoSim {
  const start = opts.startPos ?? { x: ARENA.w / 2, y: ARENA.h - 70 };
  return {
    mode: opts.mode,
    difficulty: opts.difficulty,
    singleWindow: opts.singleWindow ?? false,
    fxFreeze: opts.fxFreeze ?? true,
    waitFrames: opts.waitFrames ?? DEFAULT_WAIT_FRAMES,
    maxFrames: opts.maxFrames ?? 2_000_000,
    counterPolicy: opts.counterPolicy ?? 'perfect',
    ghost: opts.ghost ?? false,
    rafTick: 0,
    tick: 0,
    patternTick: 0,
    attackKind: 'mixed',
    attackDuration: ATTACK_DURATION,
    attackTimer: ATTACK_DURATION,
    bullets: [],
    blades: [],
    player: { x: start.x, y: start.y, hp: opts.hp ?? PLAYER_MAX_HP, invuln: 0 },
    overlay: 'bossTurn',
    reactOverlay: 'bossTurn',
    overlayPending: false,
    turn: 'boss',
    counterTimer: 0,
    counterConsumed: false,
    counterHold: 0,
    bossHits: 0,
    cycle: 1,
    stageNo: 1,
    reversalArmed: false,
    timeReverseTimer: 0,
    rampageActive: false,
    rampageStarted: false,
    freeze: 0,
    pendingKind: null,
    pendingWait: 0,
    pendingGuard: opts.pendingGuard ?? true,
    announcedStage: 1,
    cycle12Cleared: false,
    hpAtRampageEntry: null,
    hp1Eligible: null,
    cycle12Unlock: null,
    endlessSubmit: null,
    clockFrames: 0,
    hits: [],
    spawnEvents: [],
    waveIdSeq: 0,
    bulletWave: new WeakMap(),
    bladeWave: new WeakMap(),
    bulletBirth: new WeakMap(),
    bladeBirth: new WeakMap(),
    counters: [],
    reversals: [],
    rampageEntries: [],
    rampageEnds: [],
    finished: false,
    finishReason: null,
    framesRun: 0,
    sampleEvery: 0,
  };
}

/** setOverlay(...) 미러 — ref는 다음 프레임 시작에 바뀐다(useEffect). */
function setOverlay(sim: ChronoSim, o: ChronoSim['overlay']): void {
  sim.reactOverlay = o;
  sim.overlayPending = true;
}

function freezeFor(sim: ChronoSim, frames: number): void {
  if (!sim.fxFreeze) return;
  sim.freeze = Math.max(sim.freeze, frames);
}

function clockMs(sim: ChronoSim): number {
  return Math.round(sim.clockFrames * (1000 / 60));
}

function beginPlayerTurn(sim: ChronoSim): void {
  sim.turn = 'player';
  sim.bullets = [];
  sim.blades = [];
  sim.counterTimer = COUNTER_WINDOW;
  sim.counterConsumed = false;
  setOverlay(sim, 'playerTurn'); // ref는 아직 bossTurn(같은 프레임 나머지 로직은 bossTurn 기준)
}

function startBossTurn(sim: ChronoSim, kind: AttackKind): void {
  sim.turn = 'boss';
  sim.counterConsumed = true;
  sim.attackKind = kind;
  const stage = sim.mode === 'endless' ? sim.stageNo : hpToStage(Math.max(BOSS_MAX_HP - sim.bossHits * 4, 1));
  const endlessSpec = sim.mode === 'endless' ? chronoStageSpec(sim.cycle, sim.stageNo) : null;
  const attackDuration = endlessSpec
    ? endlessSpec.duration
    : sim.mode === 'impossible' ? IMPOSSIBLE_ATTACK_DURATION : ATTACK_DURATION;
  sim.attackDuration = attackDuration;
  sim.attackTimer = attackDuration;
  sim.timeReverseTimer = 0;
  sim.patternTick = 0;
  sim.rampageActive = false;
  if (stage !== sim.announcedStage) {
    sim.announcedStage = stage;
    if (sim.bossHits > 0) freezeFor(sim, 4); // chronoPhaseBurst
  }
  setOverlay(sim, 'bossTurn');
}

function startRampage(sim: ChronoSim): void {
  sim.turn = 'boss';
  sim.rampageActive = true;
  sim.rampageStarted = true;
  if (sim.hpAtRampageEntry === null) sim.hpAtRampageEntry = sim.player.hp;
  sim.rampageEntries.push({ tick: sim.rafTick, hp: sim.player.hp, patternTick: sim.patternTick });
  sim.bullets = [];
  sim.blades = [];
  sim.attackKind = 'rampage';
  sim.attackDuration = RAMPAGE_WARNING_DURATION + RAMPAGE_DURATION;
  sim.attackTimer = sim.attackDuration;
  sim.patternTick = 0;
  sim.overlay = 'bossTurn';
  setOverlay(sim, 'bossTurn');
  freezeFor(sim, 7); // chronoRampageBurst
}

function endCycle(sim: ChronoSim): void {
  const transition = onAttackWindowEnd({ cycle: sim.cycle, stageNo: sim.stageNo, reversalArmed: sim.reversalArmed });
  if (transition.kind !== 'endCycle') return;
  sim.reversalArmed = transition.progress.reversalArmed;
  sim.timeReverseTimer = INFINITE_REVERSAL_DURATION;
  sim.attackTimer = INFINITE_REVERSAL_DURATION;
  sim.patternTick = 0;
  sim.bullets = [];
  sim.blades = [];
  if (transition.cycle12Cleared && !sim.cycle12Cleared) {
    sim.cycle12Cleared = true;
    sim.cycle12Unlock = { survivalMs: clockMs(sim), cycle: 12, stage: 4 };
  }
}

function completeReversal(sim: ChronoSim): void {
  if (!sim.reversalArmed) return;
  const fromCycle = sim.cycle;
  const next = onReversalEnd({ cycle: sim.cycle, stageNo: sim.stageNo, reversalArmed: sim.reversalArmed });
  sim.cycle = next.cycle;
  sim.stageNo = next.stageNo;
  sim.reversalArmed = next.reversalArmed;
  sim.bossHits = 0;
  sim.rampageActive = false;
  sim.rampageStarted = false;
  sim.announcedStage = 1;
  sim.reversals.push({ tick: sim.rafTick, fromCycle, toCycle: next.cycle, hullFrames: INFINITE_REVERSAL_DURATION });
  freezeFor(sim, 4); // chronoPhaseBurst
  startBossTurn(sim, 'mixed');
}

function resolveEndlessCounter(sim: ChronoSim, perfect: boolean): void {
  if (perfect) freezeFor(sim, 7);
  const next = onCounterResolved({ cycle: sim.cycle, stageNo: sim.stageNo, reversalArmed: sim.reversalArmed });
  sim.stageNo = next.stageNo;
  sim.turn = 'boss';
  sim.counterTimer = 0;
  sim.counterHold = 54;
}

function dealDamageToBoss(sim: ChronoSim, perfect: boolean): void {
  sim.bossHits += 1;
  if (perfect) freezeFor(sim, 7);
  if (sim.bossHits >= BOSS_HITS_TO_WIN) {
    sim.overlay = 'victory';
    setOverlay(sim, 'victory');
    sim.finished = true;
    sim.finishReason = 'victory';
    sim.hp1Eligible = evaluateChronoAchievement(
      { isPractice: false, outcome: 'victory', difficulty: sim.difficulty },
      sim.hpAtRampageEntry,
    );
    return;
  }
  const nextStage = hpToStage(BOSS_MAX_HP - sim.bossHits * 4);
  sim.pendingKind = pickAttack(sim.attackKind, nextStage, sim.mode === 'endless' ? 'hard' : sim.difficulty);
  sim.pendingWait = sim.waitFrames;
}

function attackBoss(sim: ChronoSim): void {
  if (sim.overlay !== 'playerTurn' || sim.turn !== 'player') return;
  if (sim.counterConsumed) return;
  const perfect = isPerfectTiming(sim.counterTimer);
  sim.counterConsumed = true;
  sim.counters.push({ tick: sim.rafTick, perfect, outcome: 'hit', stageNo: sim.stageNo, cycle: sim.cycle });
  if (sim.mode === 'endless') {
    resolveEndlessCounter(sim, perfect);
    return;
  }
  dealDamageToBoss(sim, perfect);
  if (sim.bossHits >= BOSS_HITS_TO_WIN) {
    sim.turn = 'boss';
    sim.overlay = 'victory';
    return;
  }
  sim.attackTimer = ATTACK_DURATION;
  sim.turn = 'boss';
  sim.overlay = 'bossTurn'; // 컴포넌트가 ref를 직접 대입
  setOverlay(sim, 'bossTurn');
}

function missCounter(sim: ChronoSim): void {
  if (sim.overlay !== 'playerTurn' || sim.turn !== 'player') return;
  sim.counterConsumed = true;
  sim.counters.push({ tick: sim.rafTick, perfect: false, outcome: 'miss', stageNo: sim.stageNo, cycle: sim.cycle });
  if (sim.mode === 'endless') {
    const next = onCounterResolved({ cycle: sim.cycle, stageNo: sim.stageNo, reversalArmed: sim.reversalArmed });
    sim.stageNo = next.stageNo;
    sim.turn = 'boss';
    sim.counterTimer = 0;
    sim.counterHold = 42;
    return;
  }
  const stage = hpToStage(Math.max(BOSS_MAX_HP - sim.bossHits * 4, 1));
  sim.overlay = 'bossTurn'; // 컴포넌트가 ref를 직접 대입
  startBossTurn(sim, pickAttack(sim.attackKind, stage, sim.difficulty));
}

function damagePlayer(sim: ChronoSim, amount: number, source: 'bullet' | 'blade', detail: string, tick: number, patternTick: number): boolean {
  if (sim.player.invuln > 0) return false;
  const invulnBefore = sim.player.invuln;
  sim.player.hp -= amount;
  sim.player.invuln = INVULN_FRAMES;
  const ev: HitEvent = {
    tick: sim.rafTick,
    rafTick: sim.rafTick,
    stageNo: sim.mode === 'endless' ? sim.stageNo : hpToStage(Math.max(BOSS_MAX_HP - sim.bossHits * 4, 1)),
    cycle: sim.cycle,
    rampage: sim.rampageActive,
    patternTick,
    source,
    detail,
    dmg: amount,
    hpAfter: Math.max(0, sim.player.hp),
    x: Math.round(sim.player.x * 10) / 10,
    y: Math.round(sim.player.y * 10) / 10,
    invulnBefore,
    duringPendingWait: sim.pendingKind !== null,
  };
  sim.hits.push(ev);
  if (sim.player.hp <= 0) {
    sim.player.hp = 0;
    sim.overlay = 'defeat';
    setOverlay(sim, 'defeat');
    sim.finished = true;
    sim.finishReason = 'defeat';
    if (sim.mode === 'endless') {
      sim.endlessSubmit = { survivalMs: clockMs(sim), hpLeft: 0, cycle: sim.cycle, stage: sim.stageNo, outcome: 'defeat' };
    }
  }
  return true;
}

/** 단일 공격 창 격리 시뮬레이션 생성. */
export function createIsolatedWindow(opts: {
  difficulty: Difficulty;
  stage: 1 | 2 | 3 | 4;
  kind: AttackKind;
  hp?: number;
  startPos?: { x: number; y: number };
  fxFreeze?: boolean;
  ghost?: boolean;
}): ChronoSim {
  const mode: SimMode = opts.difficulty === 'impossible' ? 'impossible' : 'normal';
  const sim = createSimBase({
    mode,
    difficulty: opts.difficulty,
    hp: opts.hp,
    startPos: opts.startPos,
    fxFreeze: opts.fxFreeze ?? true,
    singleWindow: true,
    ghost: opts.ghost ?? false,
  });
  sim.bossHits = opts.stage - 1;
  sim.stageNo = opts.stage;
  sim.announcedStage = opts.stage;
  sim.attackKind = opts.kind;
  sim.attackDuration = mode === 'impossible' ? IMPOSSIBLE_ATTACK_DURATION : ATTACK_DURATION;
  sim.attackTimer = sim.attackDuration;
  sim.patternTick = 0;
  sim.overlay = 'bossTurn';
  sim.turn = 'boss';
  // 4단계 불가능은 창 종료 시 폭주로 가지만 singleWindow가 그 전에 멈춘다.
  return sim;
}

/** 무한모드 단일 (사이클, 단계) 창 격리 시뮬레이션. */
export function createEndlessWindow(opts: {
  cycle: number;
  stage: 1 | 2 | 3 | 4;
  hp?: number;
  startPos?: { x: number; y: number };
  fxFreeze?: boolean;
  ghost?: boolean;
}): ChronoSim {
  const sim = createSimBase({ mode: 'endless', difficulty: 'impossible', hp: opts.hp, startPos: opts.startPos, fxFreeze: opts.fxFreeze ?? true, singleWindow: true, ghost: opts.ghost ?? false });
  sim.cycle = opts.cycle;
  sim.stageNo = opts.stage;
  sim.announcedStage = opts.stage;
  const spec = chronoStageSpec(opts.cycle, opts.stage);
  sim.attackKind = 'mixed';
  sim.attackDuration = spec.duration;
  sim.attackTimer = spec.duration;
  sim.patternTick = 0;
  sim.overlay = 'bossTurn';
  sim.turn = 'boss';
  return sim;
}

/** 불가능 최종 폭주 구간만 격리한 창(예고 120f + 본 공격 1320f). hpAtRampageEntry는 시작 시점 HP로 캡처. */
export function createIsolatedRampage(opts: { hp?: number; startPos?: { x: number; y: number }; fxFreeze?: boolean; ghost?: boolean }): ChronoSim {
  const sim = createSimBase({
    mode: 'impossible',
    difficulty: 'impossible',
    hp: opts.hp,
    startPos: opts.startPos,
    fxFreeze: opts.fxFreeze ?? true,
    singleWindow: true,
    ghost: opts.ghost ?? false,
  });
  sim.bossHits = 3;
  sim.stageNo = 4;
  sim.announcedStage = 4;
  sim.attackKind = 'rampage';
  sim.rampageActive = true;
  sim.rampageStarted = true;
  sim.hpAtRampageEntry = sim.player.hp;
  sim.rampageEntries.push({ tick: 0, hp: sim.player.hp, patternTick: 0 });
  sim.attackDuration = RAMPAGE_WARNING_DURATION + RAMPAGE_DURATION;
  sim.attackTimer = sim.attackDuration;
  sim.patternTick = 0;
  sim.overlay = 'bossTurn';
  sim.turn = 'boss';
  return sim;
}

/** 전체 판(일반/불가능/무한) 시뮬레이션 생성 — beginRun() 직후 상태. */
export function createFullRun(opts: SimOptions & { counterPolicy?: CounterPolicy }): ChronoSim {
  const sim = createSimBase(opts);
  sim.overlay = 'bossTurn';
  if (opts.mode === 'endless') {
    sim.cycle = 1;
    sim.stageNo = 1;
    sim.reversalArmed = false;
    sim.bossHits = 0;
  }
  const firstKind: AttackKind = opts.mode === 'endless' || opts.mode === 'impossible' ? 'mixed' : 'hands';
  startBossTurn(sim, firstKind);
  return sim;
}

export interface StepOut {
  frozen: boolean;
  spawned: number;
  spawnTicks: number[];
  hit: HitEvent | null;
  transitioned: boolean;
}

/** 한 프레임 진행(실제 BossBattle.tsx loop 미러). input은 방향 벡터(정규화는 내부에서). */
export function stepChronoSim(sim: ChronoSim, input: { x: number; y: number }): StepOut {
  const out: StepOut = { frozen: false, spawned: 0, spawnTicks: [], hit: null, transitioned: false };
  if (sim.finished) return out;
  sim.rafTick += 1;
  sim.framesRun += 1;
  if (sim.framesRun > sim.maxFrames) {
    sim.finished = true;
    sim.finishReason = 'frame-limit';
    return out;
  }
  if (sim.overlayPending) {
    sim.overlay = sim.reactOverlay;
    sim.overlayPending = false;
  }
  sim.tick += 1;
  const frozen = sim.freeze > 0;
  if (frozen) sim.freeze -= 1;
  out.frozen = frozen;

  const stage = sim.mode === 'endless' ? sim.stageNo : hpToStage(Math.max(BOSS_MAX_HP - sim.bossHits * 4, 1));
  const chronoSpec: ChronoStageSpec | null = sim.mode === 'endless' ? chronoStageSpec(sim.cycle, sim.stageNo) : null;
  const attackPatternStage = chronoSpec ? chronoSpec.intensity : stage;
  const inPlay = sim.overlay === 'bossTurn' || sim.overlay === 'playerTurn';
  if (inPlay && !frozen) sim.clockFrames += 1;

  if (sim.overlay === 'bossTurn' && !frozen) {
    if (sim.timeReverseTimer > 0) {
      sim.timeReverseTimer -= 1;
      sim.attackTimer = sim.timeReverseTimer;
      if (sim.timeReverseTimer === 0) completeReversal(sim);
    } else if (!sim.pendingGuard || sim.pendingKind === null) {
      sim.attackTimer -= 1;
      sim.patternTick += 1;
      const isRampage = sim.mode === 'impossible' && sim.rampageActive;
      const rampageElapsed = sim.patternTick - RAMPAGE_WARNING_DURATION;
      const interval = isRampage
        ? (rampageElapsed >= 1020 ? 110 : 105)
        : chronoSpec
          ? chronoSpec.waveInterval
          : Math.round(Math.max(96 - attackPatternStage * 8, 64) * (sim.mode === 'impossible' ? IMPOSSIBLE_ATTACK_DURATION / ATTACK_DURATION : 1));
      const shouldSpawn = !isRampage || rampageElapsed >= 0;
      if (shouldSpawn && sim.patternTick % interval === 1) {
        const progress = isRampage
          ? Math.max(0, rampageElapsed / RAMPAGE_DURATION)
          : 1 - sim.attackTimer / Math.max(1, sim.attackDuration ?? ATTACK_DURATION);
        const spawnKind: AttackKind = isRampage ? 'rampage' : sim.attackKind;
        const combo = chronoSpec && !isRampage ? chronoSpec.combo : undefined;
        const res = spawnAttack(
          spawnKind,
          sim.patternTick,
          BOSS_X,
          BOSS_Y,
          sim.player.x,
          sim.player.y,
          attackPatternStage,
          progress,
          sim.mode === 'endless' ? 'impossible' : sim.difficulty,
          combo,
        );
        sim.waveIdSeq += 1;
        const waveId = sim.waveIdSeq;
        for (const b of res.bullets) {
          sim.bulletWave.set(b, waveId);
          sim.bulletBirth.set(b, sim.rafTick);
        }
        for (const l of res.blades) {
          sim.bladeWave.set(l, waveId);
          sim.bladeBirth.set(l, sim.rafTick);
        }
        sim.bullets.push(...res.bullets);
        sim.blades.push(...res.blades);
        sim.spawnEvents.push({
          tick: sim.rafTick,
          patternTick: sim.patternTick,
          kind: spawnKind,
          combo: combo ? [...combo] : null,
          stage: attackPatternStage,
          bullets: res.bullets.length,
          blades: res.blades.length,
          isRampage,
          rampageElapsed,
          interval,
          progress,
          waveId,
        });
        out.spawned = res.bullets.length + res.blades.length;
        out.spawnTicks.push(sim.patternTick);
      }

      // blade strikes
      stepBlades(sim.blades, (l) => {
        if (sim.ghost) return;
        const half = l.width / 2 + 6;
        const px = sim.player.x;
        const py = sim.player.y;
        let inBand = false;
        if (l.orientation === 'h') inBand = Math.abs(py - l.pos) < half;
        else if (l.orientation === 'v') inBand = Math.abs(px - l.pos) < half;
        else if (l.orientation === 'd1') inBand = Math.abs(py - px) / Math.SQRT2 < half;
        else inBand = Math.abs(px + py - ARENA.w) / Math.SQRT2 < half;
        if (inBand) {
          const hit = damagePlayer(sim, 2, 'blade', `${l.orientation}:${Math.round(l.pos)}@${sim.patternTick}`, sim.rafTick, sim.patternTick);
          if (hit) out.hit = sim.hits[sim.hits.length - 1];
        }
      });

      stepBullets(sim.bullets, sim.player.x, sim.player.y);
      sim.bullets = sim.bullets.filter((b) => !offscreen(b));
      for (const b of sim.bullets) {
        if (!sim.ghost && hitsPlayer(b, sim.player.x, sim.player.y, PLAYER_RADIUS)) {
          const dmg = b.kind === 'heavy' ? 2 : 1;
          const hit = damagePlayer(sim, dmg, 'bullet', b.kind, sim.rafTick, sim.patternTick);
          if (hit) out.hit = sim.hits[sim.hits.length - 1];
          b.x = -999;
          b.y = -999;
        }
      }
      sim.bullets = sim.bullets.filter((b) => b.x > -500);

      if (sim.attackTimer <= 0 && sim.player.hp > 0) {
        out.transitioned = true;
        if (sim.singleWindow) {
          sim.finished = true;
          sim.finishReason = 'window-end';
        } else if (sim.mode === 'endless') {
          const transition = onAttackWindowEnd({ cycle: sim.cycle, stageNo: sim.stageNo, reversalArmed: sim.reversalArmed });
          if (transition.kind === 'nextStage') {
            sim.stageNo = transition.progress.stageNo;
            startBossTurn(sim, 'mixed');
          } else if (transition.kind === 'counter') {
            beginPlayerTurn(sim);
          } else {
            endCycle(sim);
          }
        } else if (sim.mode === 'impossible' && stage === 4 && !sim.rampageStarted) {
          startRampage(sim);
        } else {
          if (sim.rampageActive || sim.rampageStarted) {
            sim.rampageEnds.push({ tick: sim.rafTick, patternTick: sim.patternTick, frames: sim.attackDuration });
          }
          beginPlayerTurn(sim);
        }
      }
    }
  }

  if (inPlay && sim.timeReverseTimer <= 0 && !frozen) {
    if (sim.overlay === 'playerTurn') {
      sim.counterTimer -= 1;
      if (sim.counterTimer <= 0) missCounter(sim);
    }
    if (sim.counterHold > 0) {
      sim.counterHold -= 1;
      if (sim.counterHold === 0) startBossTurn(sim, 'mixed');
    }
    // 이동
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
  }

  // 예약 공격(900ms setTimeout) — 컴포넌트 밖 이벤트. 프레임 끝에서 처리한다.
  if (sim.pendingKind !== null && sim.overlay === 'bossTurn') {
    sim.pendingWait -= 1;
    if (sim.pendingWait <= 0) {
      const k = sim.pendingKind;
      sim.pendingKind = null;
      startBossTurn(sim, k);
    }
  }

  // 반격 자동 입력(플레이어가 playerTurn에서 Space/버튼을 누르는 순간) — 프레임 끝 이벤트로 처리.
  if (sim.overlay === 'playerTurn' && sim.turn === 'player' && !sim.counterConsumed) {
    const policy = sim.counterPolicy;
    if (policy && policy !== 'miss') {
      let press = false;
      if (policy === 'perfect') press = sim.counterTimer <= 90; // progress ≈ 0.667 (완벽 구간 0.55~0.80)
      else if (policy === 'normal') press = sim.counterTimer <= 210; // progress ≈ 0.22 (정상 구간)
      else if (policy === 'early') press = sim.counterTimer <= 265; // progress ≈ 0.019 (아주 이른 정상)
      if (press) attackBoss(sim);
    }
  }

  return out;
}

export function clockMsOf(sim: ChronoSim): number {
  return clockMs(sim);
}

export { ACHIEVEMENT_THRESHOLDS };
