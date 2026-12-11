/**
 * Void 자동 회피·계측 하네스 (게임 코드·DB 무변경, CMD-20261211-015).
 *
 * 목적
 * - `src/game/voidBoss.ts`의 **실제 엔진 함수**(createVoidEngine / startVoidPattern / stepVoid /
 *   voidHitTest / voidPatternDue / voidPlayerGravity / voidStagePatterns)를 그대로 호출해,
 *   게임 로직을 복제하지 않고 헤드리스로 전투를 돌린다.
 * - `src/components/VoidBattle.tsx`의 bossTurn 프레임 순서를 그대로 재현한다:
 *     ① (폭주면 stepRampage / 아니면 maintainPatterns → attackTimer 감소 → 창 종료 처리)
 *     ② stepVoid → ③ voidHitTest(플레이어 중심, 반지름 7) → ④ 피해/무적 → ⑤ 중력 + 입력 이동
 * - 플레이어 이동 속도(보스 턴 2.6px/f), 피격 반지름 7, 무적 90f, HP 5, 중력·반전·붕괴 흡인 부스트,
 *   압축 안전 영역(중심점 판정 + 54f 유예)까지 모두 실제 코드 경로로 반영한다.
 *
 * 계측의 두 축 (반드시 구분해서 보고한다)
 * - ① 회피 가능 경로: 탐색(greedy/lookahead) 에이전트의 생존·피격·최소 여유 거리.
 *   에이전트가 죽어도 "회피 불가"가 아니다(탐색 한계일 수 있다).
 * - ② 이론상 회피 불가 프레임: 그 프레임의 피격 판정에 쓰인 탄환 배치에 대해
 *   아레나 어디에도 "맞지 않는 위치"가 없는 경우(0px 여유). 격자 표본으로 판정하고,
 *   의심 프레임은 1px 격자로 재확인한다.
 *
 * 가정·한계는 `docs/VOID_DODGE_HARNESS.md`에 정리한다. 이 파일은 테스트/도구 계층이며
 * 게임 코드·프로덕션 번들·DB에 아무것도 쓰지 않는다.
 */

import { ARENA, type Difficulty } from '../src/game/types';
import {
  COLLAPSE_GAP_HALF_RAD,
  VOID_RAMPAGE_DURATION,
  VOID_RAMPAGE_PHASES,
  VOID_RAMPAGE_STARTS,
  VOID_RAMPAGE_WARNING,
  createVoidEngine,
  startVoidPattern,
  stepVoid,
  voidBase,
  voidCycleRow,
  voidHitTest,
  voidPatternDue,
  voidPlayerGravity,
  voidPullMax,
  voidStagePatterns,
  voidWindow,
  type VoidBullet,
  type VoidEngine,
  type VoidEvent,
  type VoidMods,
  type VoidPattern,
} from '../src/game/voidBoss';

// ── VoidBattle.tsx에서 가져온 상수(게임 값과 어긋나면 테스트가 잡는다) ───────────────
/** `voidHitTest(engine, px, py, 7)`의 플레이어 반지름. */
export const PLAYER_RADIUS = 7;
/** bossTurn 이동 속도(px/frame). 반격 창은 4.2지만 회피 구간은 모두 2.6이다. */
export const PLAYER_SPEED = 2.6;
/** 플레이어 중심 좌표 클램프: Math.min(ARENA.w - 14, Math.max(14, ...)). */
export const PLAYER_CLAMP = 14;
/** PLAYER_MAX_HP. */
export const PLAYER_MAX_HP = 5;
/** 피격 후 무적 90f. */
export const INVULN_FRAMES = 90;
/** IMPOSSIBLE_ATTACK_DURATION. */
export const IMPOSSIBLE_WINDOW = 540;
/** 압축 영역 밖 54f 유예(stepVoid 내부 상수와 같은 값 — 테스트로 대조). */
export const COMPRESS_GRACE_FRAMES = 54;

// ── 결정론적 난수 ───────────────────────────────────────────────────────────
// 게임 코드는 Math.random을 쓴다(반전 방향·궤도 스폰·탄환 seed). 하네스는 실행 전에
// 시드 난수를 설치하고, 룩어헤드 중 소비한 난수를 되돌려(restoreRandom) 실제 프레임과
// 예측 프레임이 같은 수열을 쓰게 한다.
let prngState = 0x9e3779b9;

export function seedRandom(seed: number): void {
  prngState = seed >>> 0;
}

export function randomState(): number {
  return prngState;
}

export function restoreRandom(state: number): void {
  prngState = state;
}

function seededRandom(): number {
  prngState = (prngState + 0x6d2b79f5) >>> 0;
  let t = prngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Math.random을 시드 난수로 교체한다. 반환값을 호출하면 원래대로 되돌린다. */
export function installSeededRandom(): () => void {
  const original = Math.random;
  Math.random = seededRandom;
  return () => {
    Math.random = original;
  };
}

// ── 시뮬레이션 상태 ─────────────────────────────────────────────────────────
export type ScenarioKind = 'impossible' | 'stage4' | 'rampage' | 'endless';

export interface DodgePlayer {
  x: number;
  y: number;
  hp: number;
  invuln: number;
}

export interface DodgeSim {
  scenario: ScenarioKind;
  difficulty: Difficulty;
  player: DodgePlayer;
  engine: VoidEngine;
  patterns: VoidPattern[];
  mods: VoidMods;
  stageNo: number;
  cycle: number;
  tick: number;
  attackTimer: number;
  attackDuration: number;
  rampageActive: boolean;
  rampageStarted: boolean;
  rampageTick: number;
  rampagePhase: number;
  hits: number;
  finished: boolean;
  finishReason: 'rampage-clear' | 'defeat' | 'frame-limit' | 'stage-end';
  /** true면 한 단계의 공격 창이 끝나면 판을 끝낸다(무한모드 사이클 매트릭스 계측용). */
  singleStage: boolean;
  /**
   * 단계 시작(`startStage`)에서 발동한 패턴 이벤트. 프레임 이벤트와 합쳐 세기 위해 모아 둔다.
   * 하네스 전용이며 게임 코드에는 없다.
   */
  pendingEvents: VoidEvent[];
}

export interface DodgeOptions {
  scenario: ScenarioKind;
  hp?: number;
  startPos?: { x: number; y: number };
  /** 무한모드 사이클(1~). scenario 'endless'에서만 쓴다. */
  cycle?: number;
  /** 무한모드 단계(1~4). 기본 1. */
  stage?: number;
  /** 한 단계만 실행하고 끝낸다(기본 true — 사이클 매트릭스 계측). false면 4단계 뒤 다음 사이클로 이어진다. */
  singleStage?: boolean;
}

/**
 * `VoidBattle.modsFor`의 불가능 모드 분기와 같은 값.
 */
export function impossibleMods(stage: number): VoidMods {
  return stage === 4 ? { bulletBonus: 4, cadenceScale: 0.92 } : {};
}

/**
 * `VoidBattle.modsFor`의 무한모드 분기와 같은 값(사이클 표 행 그대로).
 */
export function endlessMods(cycle: number): VoidMods {
  const row = voidCycleRow(cycle);
  return {
    pullScale: row.pullScale,
    bulletBonus: row.bulletBonus,
    speedScale: row.speedScale,
    compressDepth: row.compressDepth,
    cadenceScale: row.cadenceScale,
  };
}

export function createDodgeSim(opts: DodgeOptions): DodgeSim {
  const start = opts.startPos ?? { x: ARENA.w / 2, y: ARENA.h - 84 };
  const endless = opts.scenario === 'endless';
  const sim: DodgeSim = {
    scenario: opts.scenario,
    difficulty: 'impossible',
    player: { x: start.x, y: start.y, hp: opts.hp ?? PLAYER_MAX_HP, invuln: 0 },
    engine: createVoidEngine(),
    patterns: [],
    mods: {},
    stageNo: 1,
    cycle: opts.cycle ?? 1,
    tick: 0,
    attackTimer: IMPOSSIBLE_WINDOW,
    attackDuration: IMPOSSIBLE_WINDOW,
    rampageActive: false,
    rampageStarted: false,
    rampageTick: 0,
    rampagePhase: -1,
    hits: 0,
    finished: false,
    finishReason: 'frame-limit',
    singleStage: endless ? (opts.singleStage ?? true) : false,
    pendingEvents: [],
  };
  if (opts.scenario === 'rampage') {
    // startRampage()와 같은 초기 상태. 불가능 4단계를 이미 통과했다고 가정한 격리 실행이다.
    sim.engine = createVoidEngine();
    sim.patterns = [];
    sim.rampageActive = true;
    sim.rampageStarted = true;
    sim.rampageTick = 0;
    sim.rampagePhase = -1;
    sim.attackTimer = VOID_RAMPAGE_WARNING + VOID_RAMPAGE_DURATION;
  } else if (opts.scenario === 'stage4') {
    // 4단계 창(540f)만 격리 실행. 앞 단계에서 쌓인 피해/피격 상태를 배제한다.
    startStage(sim, 4);
  } else {
    startStage(sim, endless ? (opts.stage ?? 1) : 1);
  }
  return sim;
}

/** `startBossTurn()`의 단계 시작 부분과 같은 순서(엔진 새로 만들고 패턴 발동). */
export function startStage(sim: DodgeSim, stage: number): void {
  sim.engine = createVoidEngine();
  sim.stageNo = stage;
  sim.patterns = voidStagePatterns(stage, sim.difficulty, sim.cycle);
  sim.mods = sim.scenario === 'endless' ? endlessMods(sim.cycle) : impossibleMods(stage);
  sim.attackDuration = sim.scenario === 'endless' ? voidWindow('endless', sim.cycle) : IMPOSSIBLE_WINDOW;
  sim.attackTimer = sim.attackDuration;
  for (const pattern of sim.patterns) {
    sim.pendingEvents.push(...startVoidPattern(sim.engine, pattern, sim.difficulty, stage, sim.player, sim.mods));
  }
}

function startRampage(sim: DodgeSim): void {
  sim.engine = createVoidEngine();
  sim.patterns = [];
  sim.rampageActive = true;
  sim.rampageStarted = true;
  sim.rampagePhase = -1;
  sim.rampageTick = 0;
  sim.attackTimer = VOID_RAMPAGE_WARNING + VOID_RAMPAGE_DURATION;
}

function maintainPatterns(sim: DodgeSim, anchor: { x: number; y: number }): VoidEvent[] {
  const events: VoidEvent[] = [];
  for (const pattern of sim.patterns) {
    if (!voidPatternDue(sim.engine, pattern)) continue;
    events.push(...startVoidPattern(sim.engine, pattern, sim.difficulty, sim.stageNo, anchor, sim.mods));
  }
  return events;
}

/**
 * `endAttackWindow()`. 하네스는 플레이어가 반격에 성공했다고 가정하고 다음 단계를 바로 연다
 * (반격 창·900ms 전환 연출은 공격이 없으므로 회피 계측에 영향을 주지 않는다).
 * 무한모드는 단계 4 뒤에 다음 사이클 1단계로 넘어간다(`advanceEndless`).
 */
function endAttackWindow(sim: DodgeSim): void {
  if (sim.scenario === 'endless') {
    if (sim.singleStage) {
      sim.finished = true;
      sim.finishReason = 'stage-end';
      return;
    }
    if (sim.stageNo >= 4) sim.cycle += 1;
    startStage(sim, sim.stageNo >= 4 ? 1 : sim.stageNo + 1);
    return;
  }
  if (sim.stageNo === 4 && !sim.rampageStarted) {
    startRampage(sim);
    return;
  }
  if (sim.stageNo < 4) {
    startStage(sim, sim.stageNo + 1);
    return;
  }
  sim.finished = true;
  sim.finishReason = 'rampage-clear';
}

/** `stepRampage()`와 같은 시간표 진행(예열 120f → 5구간). */
function stepRampage(sim: DodgeSim, anchor: { x: number; y: number }): VoidEvent[] {
  const events: VoidEvent[] = [];
  sim.rampageTick += 1;
  const total = VOID_RAMPAGE_WARNING + VOID_RAMPAGE_DURATION;
  sim.attackTimer = Math.max(0, total - sim.rampageTick);
  if (sim.rampageTick < VOID_RAMPAGE_WARNING) return events; // 예열: 공격 없음
  const run = sim.rampageTick - VOID_RAMPAGE_WARNING;
  if (run >= VOID_RAMPAGE_DURATION) {
    // 종료 프레임도 폭주 구간으로 기록되도록 rampageActive는 유지하고 finished로 멈춘다.
    sim.finished = true;
    sim.finishReason = 'rampage-clear';
    return events;
  }
  const phaseIndex = VOID_RAMPAGE_PHASES.findIndex(
    (phase, index) => run >= VOID_RAMPAGE_STARTS[index] && run < VOID_RAMPAGE_STARTS[index] + phase.duration,
  );
  if (phaseIndex >= 0 && phaseIndex !== sim.rampagePhase) {
    sim.rampagePhase = phaseIndex;
    sim.engine = createVoidEngine();
    const phase = VOID_RAMPAGE_PHASES[phaseIndex];
    sim.patterns = phase.patterns;
    sim.mods = phase.mods;
    for (const pattern of phase.patterns) {
      // 폭주 구간 패턴은 stage 4 기준으로 시작한다(stepRampage와 동일).
      events.push(...startVoidPattern(sim.engine, pattern, 'impossible', 4, anchor, phase.mods));
    }
  }
  events.push(...maintainPatterns(sim, anchor));
  return events;
}

/**
 * 한 프레임 진행. `anchor`는 패턴 발동 위치(조준) 계산에 쓰는 플레이어 좌표다.
 * 실제 실행에서는 현재 플레이어, 룩어헤드에서는 고정 기준점을 넘긴다.
 * `movePlayer=false`면 이동·피해를 적용하지 않는다(엔진 전개만 진행하는 예측용).
 */
function advanceStep(
  sim: DodgeSim,
  anchor: { x: number; y: number },
  input: { x: number; y: number },
  movePlayer: boolean,
): {
  events: VoidEvent[];
  bulletHit: number;
  compressDamage: number;
  margin: number;
  gravity: { x: number; y: number };
  spawned: number;
  hitByNewBullet: boolean;
} {
  sim.tick += 1;
  const beforeBullets = movePlayer ? new Set(sim.engine.bullets) : null;
  let events: VoidEvent[];
  if (sim.rampageActive) {
    events = stepRampage(sim, anchor);
  } else {
    events = maintainPatterns(sim, anchor);
    sim.attackTimer -= 1;
    if (sim.attackTimer <= 0 && sim.player.hp > 0) endAttackWindow(sim);
  }
  const result = stepVoid(sim.engine, sim.difficulty, movePlayer ? sim.player : anchor, sim.mods);
  events = events.concat(result.events);
  // ③ 피격 판정은 이동 **전** 좌표로 한다(컴포넌트와 같은 순서).
  const bulletHit = voidHitTest(sim.engine, sim.player.x, sim.player.y, PLAYER_RADIUS);
  const margin = clearanceAt(sim.engine, sim.player.x, sim.player.y);
  // 이번 프레임에 새로 생긴 탄환(같은 프레임 판정 → 반응할 수 없는 피격) 추적.
  let spawned = 0;
  let hitByNewBullet = false;
  if (beforeBullets) {
    for (const b of sim.engine.bullets) {
      if (beforeBullets.has(b)) continue;
      spawned += 1;
      if (!hitByNewBullet && Math.hypot(b.x - sim.player.x, b.y - sim.player.y) <= b.r + PLAYER_RADIUS) {
        hitByNewBullet = true;
      }
    }
  }
  // ⑤ 중력 + 입력 이동(컴포넌트와 같은 식).
  const gravity = voidPlayerGravity(sim.engine, sim.player, sim.difficulty, sim.mods);
  let dx = input.x;
  let dy = input.y;
  const len = Math.hypot(dx, dy);
  if (len > 0) {
    const strength = Math.min(1, len);
    dx = (dx / len) * PLAYER_SPEED * strength;
    dy = (dy / len) * PLAYER_SPEED * strength;
  } else {
    dx = 0;
    dy = 0;
  }
  if (movePlayer) {
    sim.player.x = Math.min(ARENA.w - PLAYER_CLAMP, Math.max(PLAYER_CLAMP, sim.player.x + dx + gravity.x));
    sim.player.y = Math.min(ARENA.h - PLAYER_CLAMP, Math.max(PLAYER_CLAMP, sim.player.y + dy + gravity.y));
    if (sim.player.invuln > 0) sim.player.invuln -= 1;
  }
  return { events, bulletHit, compressDamage: result.damage, margin, gravity, spawned, hitByNewBullet };
}

export interface HitRecord {
  tick: number;
  stageNo: number;
  rampage: boolean;
  rampagePhase: number;
  rampageRun: number;
  compressPhase: string;
  x: number;
  y: number;
  margin: number;
  source: 'bullet' | 'compress';
  /** 같은 프레임에 새로 생성된 탄환에 의한 피격(반응할 수 없음). */
  byNewBullet: boolean;
  /** 이번 프레임 새로 생성된 탄환 수. */
  spawned: number;
  invulnBefore: number;
}

export const BULLET_KINDS = ['orbital', 'wave', 'shard'] as const;
export type BulletKindCounts = Record<(typeof BULLET_KINDS)[number], number>;

/**
 * 탄환의 **생성 시점 종류**를 기억한다. 궤도 탄환은 수명이 끝나면 `kind`가 'wave'로
 * 바뀌므로(접선으로 풀려남), 나중 `kind`만 세면 궤도탄이 붕괴 파동으로 섞인다.
 * 이 표는 하네스(도구 계층)에만 있고 게임 코드에는 아무 영향이 없다.
 */
let bulletKind = new WeakMap<VoidBullet, VoidBullet['kind']>();

export function resetBulletKindTracking(): void {
  bulletKind = new WeakMap();
}

function countBulletsByOrigin(engine: VoidEngine): { live: BulletKindCounts; spawned: BulletKindCounts } {
  const live: BulletKindCounts = { orbital: 0, wave: 0, shard: 0 };
  const spawned: BulletKindCounts = { orbital: 0, wave: 0, shard: 0 };
  for (const b of engine.bullets) {
    let kind = bulletKind.get(b);
    if (!kind) {
      kind = b.kind;
      bulletKind.set(b, kind);
      spawned[kind] += 1;
    }
    live[kind] += 1;
  }
  return { live, spawned };
}

export function bulletOrigin(b: VoidBullet): VoidBullet['kind'] {
  return bulletKind.get(b) ?? b.kind;
}

export interface FrameRecord {
  tick: number;
  stageNo: number;
  rampage: boolean;
  rampagePhase: number;
  rampageRun: number;
  compressPhase: string;
  halfW: number;
  outTimer: number;
  collapsePhase: string;
  collapseCharge: number;
  flipPhase: string;
  bullets: number;
  /** 생성 시점 종류별 현재 탄환 수(궤도탄은 방출 뒤에도 'orbital'로 센다). */
  byKind: BulletKindCounts;
  /** 이번 프레임 새로 생성된 탄환의 종류별 수. */
  spawnedByKind: BulletKindCounts;
  spawned: number;
  /** 압축 깊이(단계 배율·상한 적용 뒤 엔진 값). 압축이 idle이면 직전 값. */
  compressDepth: number;
  margin: number;
  gravityX: number;
  gravityY: number;
  hit: boolean;
  invuln: number;
  hp: number;
  playerX: number;
  playerY: number;
  attackTimer: number;
}

/** 실제 프레임 1회. 피해·무적·이동을 모두 적용한다. */
export function stepDodgeSim(sim: DodgeSim, input: { x: number; y: number }): {
  record: FrameRecord;
  hit: HitRecord | null;
  events: VoidEvent[];
} {
  const invulnBefore = sim.player.invuln;
  const state = advanceStep(sim, sim.player, input, true);
  const kindLive = countBulletsByOrigin(sim.engine);
  let hit: HitRecord | null = null;
  const damage = Math.max(state.compressDamage, state.bulletHit);
  if ((state.compressDamage > 0 || state.bulletHit > 0) && sim.player.hp > 0 && invulnBefore <= 0) {
    sim.player.hp = Math.max(0, sim.player.hp - damage);
    sim.player.invuln = INVULN_FRAMES;
    sim.hits += 1;
    hit = {
      tick: sim.tick,
      stageNo: sim.stageNo,
      rampage: sim.rampageActive,
      rampagePhase: sim.rampagePhase,
      rampageRun: sim.rampageActive ? sim.rampageTick - VOID_RAMPAGE_WARNING : -1,
      compressPhase: sim.engine.compress.phase,
      x: sim.player.x,
      y: sim.player.y,
      margin: state.margin,
      source: state.compressDamage > 0 && state.bulletHit <= 0 ? 'compress' : 'bullet',
      byNewBullet: state.hitByNewBullet,
      spawned: state.spawned,
      invulnBefore,
    };
    if (sim.player.hp <= 0) {
      sim.finished = true;
      sim.finishReason = 'defeat';
    }
  }
  const record: FrameRecord = {
    tick: sim.tick,
    stageNo: sim.stageNo,
    rampage: sim.rampageActive,
    rampagePhase: sim.rampagePhase,
    rampageRun: sim.rampageActive ? sim.rampageTick - VOID_RAMPAGE_WARNING : -1,
    compressPhase: sim.engine.compress.phase,
    halfW: sim.engine.compress.halfW,
    outTimer: sim.engine.compress.outTimer,
    collapsePhase: sim.engine.collapse.phase,
    collapseCharge: sim.engine.collapse.charge,
    flipPhase: sim.engine.flip.phase,
    bullets: sim.engine.bullets.length,
    byKind: kindLive.live,
    spawnedByKind: kindLive.spawned,
    spawned: state.spawned,
    compressDepth: sim.engine.compress.depth,
    margin: state.margin,
    gravityX: state.gravity.x,
    gravityY: state.gravity.y,
    hit: hit !== null,
    invuln: sim.player.invuln,
    hp: sim.player.hp,
    playerX: sim.player.x,
    playerY: sim.player.y,
    attackTimer: sim.attackTimer,
  };
  return { record, hit, events: state.events };
}

/** 룩어헤드 1프레임: 엔진만 전개하고 플레이어는 움직이지 않는다. */
export function stepProbe(sim: DodgeSim, anchor: { x: number; y: number }): void {
  advanceStep(sim, anchor, { x: 0, y: 0 }, false);
}

// ── 여유 거리 계산 ──────────────────────────────────────────────────────────
/** 플레이어 중심에서 가장 가까운 탄환 표면까지의 거리(px). 탄환이 없으면 Infinity. */
export function clearanceAt(engine: VoidEngine, x: number, y: number): number {
  let best = Number.POSITIVE_INFINITY;
  for (const b of engine.bullets) {
    const d = Math.hypot(b.x - x, b.y - y) - (b.r + PLAYER_RADIUS);
    if (d < best) best = d;
  }
  return best;
}

export function angleDelta(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

/**
 * 붕괴 예고 위험도(px). 화면에 그려지는 예고(폭발점·남은 프레임·4개 안전 통로)와 같은 정보만 쓴다.
 * 예고 중에는 탄환이 없으므로 탄환 여유만 보는 에이전트는 폭발 중심에 서 있다가 맞는다.
 *
 * 모델: 폭발까지 남은 프레임 + 파동이 이 거리까지 오는 시간 대비,
 * 통로 밖에서 통로까지 가로로 이동하는 데 걸리는 시간을 비교한다.
 * 늦으면(음수 slack) 그만큼을 음수 여유로 돌려준다. 통로 안이거나 충분히 멀면 cap.
 */
export function collapseWarningMargin(
  engine: VoidEngine,
  x: number,
  y: number,
  opts: { cap: number; weight: number; speedMul?: number },
): number {
  const c = engine.collapse;
  if (c.phase !== 'charge' && c.phase !== 'blast') return opts.cap;
  const blastIn = c.phase === 'charge' ? Math.max(0, c.charge) : 0;
  const dx = x - c.x;
  const dy = y - c.y;
  const d = Math.hypot(dx, dy);
  if (d < 1e-6) return -opts.weight;
  const angle = Math.atan2(dy, dx);
  let outside = Number.POSITIVE_INFINITY;
  for (const gap of c.gaps) outside = Math.min(outside, angleDelta(angle, gap) - COLLAPSE_GAP_HALF_RAD);
  if (outside <= 0) return opts.cap; // 통로 안
  const lateral = d * Math.sin(Math.min(Math.PI / 2, outside));
  const ringArrival = Math.max(0, d - 30) / (1.9 * (opts.speedMul ?? 1.18)); // 파동 도달 프레임
  const need = lateral / PLAYER_SPEED; // 통로까지 가로 이동 프레임
  const slack = blastIn + ringArrival - need;
  // 통로까지 갈 시간이 남은 만큼 여유를 돌려준다. slack 0 이하면 음수(위험).
  if (slack >= WARN_RAMP_FRAMES) return opts.cap;
  return Math.max(-opts.cap, (slack / WARN_RAMP_FRAMES) * opts.cap);
}

/** 기본 탄환 속도 배율(파동 도달 시간 추정용). 난이도·사이클 mods를 반영한다. */
function speedMulFor(difficulty: Difficulty, mods: VoidMods): number {
  return voidBase(difficulty).speedScale * (mods.speedScale ?? 1);
}

/** 예고 여유를 깎기 시작하는 잔여 프레임(약 1초). */
const WARN_RAMP_FRAMES = 60;

/**
 * 궤도 탄막의 생성 링(반경 76/98px) 위에 서 있는 위험. 코어는 화면에 그려지지만
 * 파동 생성에는 별도 예고가 없으므로, 링 위에 있으면 같은 프레임에 맞을 수 있다.
 */
export function orbitRingMargin(
  engine: VoidEngine,
  patterns: VoidPattern[],
  x: number,
  y: number,
  opts: { cap: number; weight: number },
): number {
  const core = engine.orbit.core;
  if (!core || !patterns.includes('orbit')) return opts.cap;
  const d = Math.hypot(x - core.x, y - core.y);
  const band = Math.abs(d - 87); // 두 링(76/98)의 중간
  const margin = (band - 28) * opts.weight;
  return margin >= opts.cap ? opts.cap : margin;
}

export function isCompressRestricting(engine: VoidEngine): boolean {
  const z = engine.compress;
  return z.phase === 'shrink' || z.phase === 'hold' || z.phase === 'expand';
}

/** 안전 영역 밖으로 나간 거리(px). 안이면 0. */
export function outsideSafeRect(engine: VoidEngine, x: number, y: number): number {
  const z = engine.compress;
  const dx = Math.max(0, Math.abs(x - ARENA.w / 2) - z.halfW);
  const dy = Math.max(0, Math.abs(y - ARENA.h / 2) - z.halfH);
  return Math.hypot(dx, dy);
}

/** 탄환 근접 조회용 격자. 룩어헤드 점수 계산에서만 쓴다(실제 피격은 voidHitTest). */
export class BulletIndex {
  private readonly cell = 32;
  private readonly map = new Map<number, VoidBullet[]>();

  constructor(bullets: VoidBullet[]) {
    for (const b of bullets) {
      const key = this.key(Math.floor(b.x / this.cell), Math.floor(b.y / this.cell));
      const list = this.map.get(key);
      if (list) list.push(b);
      else this.map.set(key, [b]);
    }
  }

  private key(cx: number, cy: number): number {
    return (cy + 8) * 64 + (cx + 8);
  }

  /** x,y에서 가장 가까운 탄환 표면까지의 거리. cap 이상이면 cap을 돌려준다. */
  clearanceAt(x: number, y: number, cap: number): number {
    const cx = Math.floor(x / this.cell);
    const cy = Math.floor(y / this.cell);
    let best = cap;
    for (let gy = cy - 1; gy <= cy + 1; gy++) {
      for (let gx = cx - 1; gx <= cx + 1; gx++) {
        const list = this.map.get(this.key(gx, gy));
        if (!list) continue;
        for (const b of list) {
          const d = Math.hypot(b.x - x, b.y - y) - (b.r + PLAYER_RADIUS);
          if (d < best) best = d;
        }
      }
    }
    return best;
  }
}

// ── 0px 여유(이론상 회피 불가) 판정 ─────────────────────────────────────────
export interface SafetyResult {
  /** 아레나 표본 중 최대 여유(px). 0 이하면 그 프레임에 맞지 않는 위치가 없다. */
  maxClearance: number;
  at: { x: number; y: number };
  /** 여유 > 0 인 표본 수 / 전체 표본 수. */
  freeSamples: number;
  samples: number;
  /** 압축 안전 영역 안으로 제한했을 때의 최대 여유(제한이 없으면 null). */
  maxClearanceInside: number | null;
  insideFreeSamples: number;
  insideSamples: number;
  step: number;
  refined: boolean;
}

/**
 * 프레임의 탄환 배치에 대해 "맞지 않는 위치"가 존재하는지 격자로 확인한다.
 * 표본점은 실제로 그 좌표에서의 거리를 계산하므로, freeSamples > 0 은 존재 증명이다.
 * 반대로 maxClearance <= 0 은 격자가 좁은 틈을 놓쳤을 수 있으므로 1px로 재확인한다.
 */
export function analyzeFrameSafety(
  engine: VoidEngine,
  opts: { step?: number; cap?: number } = {},
): SafetyResult {
  const step = opts.step ?? 8;
  const cap = opts.cap ?? 40;
  const result = scanSafety(engine, step, cap);
  if (result.maxClearance <= 0 && step > 1) {
    const refined = scanSafety(engine, 1, cap);
    return { ...refined, refined: true };
  }
  return result;
}

function scanSafety(engine: VoidEngine, step: number, cap: number): SafetyResult {
  const cells = new Map<number, VoidBullet[]>();
  const CELL = 48;
  for (const b of engine.bullets) {
    const key = (Math.floor(b.y / CELL) + 4) * 64 + (Math.floor(b.x / CELL) + 4);
    const list = cells.get(key);
    if (list) list.push(b);
    else cells.set(key, [b]);
  }
  const z = engine.compress;
  const restricting = isCompressRestricting(engine);
  const minX = PLAYER_CLAMP;
  const maxX = ARENA.w - PLAYER_CLAMP;
  const minY = PLAYER_CLAMP;
  const maxY = ARENA.h - PLAYER_CLAMP;
  let best = -Number.POSITIVE_INFINITY;
  let bestX = minX;
  let bestY = minY;
  let free = 0;
  let samples = 0;
  let insideBest = -Number.POSITIVE_INFINITY;
  let insideFree = 0;
  let insideSamples = 0;
  for (let y = minY; y <= maxY; y += step) {
    for (let x = minX; x <= maxX; x += step) {
      const cx = Math.floor(x / CELL);
      const cy = Math.floor(y / CELL);
      let clr = cap;
      for (let gy = cy - 1; gy <= cy + 1 && clr > -1; gy++) {
        for (let gx = cx - 1; gx <= cx + 1 && clr > -1; gx++) {
          const list = cells.get((gy + 4) * 64 + (gx + 4));
          if (!list) continue;
          for (const b of list) {
            const d = Math.hypot(b.x - x, b.y - y) - (b.r + PLAYER_RADIUS);
            if (d < clr) clr = d;
            if (clr < -40) break;
          }
        }
      }
      samples += 1;
      if (clr > 0) free += 1;
      if (clr > best) {
        best = clr;
        bestX = x;
        bestY = y;
      }
      if (restricting) {
        const inside = Math.abs(x - ARENA.w / 2) <= z.halfW && Math.abs(y - ARENA.h / 2) <= z.halfH;
        if (inside) {
          insideSamples += 1;
          if (clr > 0) insideFree += 1;
          if (clr > insideBest) insideBest = clr;
        }
      }
    }
  }
  return {
    maxClearance: best,
    at: { x: bestX, y: bestY },
    freeSamples: free,
    samples,
    maxClearanceInside: restricting ? insideBest : null,
    insideFreeSamples: insideFree,
    insideSamples,
    step,
    refined: false,
  };
}

// ── 탐색 회피 에이전트 ──────────────────────────────────────────────────────
export type AgentKind = 'lookahead' | 'greedy' | 'idle';

export interface AgentConfig {
  kind: AgentKind;
  /** 룩어헤드 프레임 수. greedy는 1로 고정. */
  horizon: number;
  /** 빔 폭(살아남은 후보 중 상위 개수). */
  beam: number;
  /** 여유 거리 상한(px). 이보다 멀면 모두 같게 취급한다. */
  cap: number;
  /** 압축 영역 밖 체류에 주는 벌점 배율. */
  compressWeight: number;
  /** 붕괴 예고(링·안전 통로)를 읽고 통로로 이동할지. false면 탄환만 본다. */
  readWarnings: boolean;
}

export const DEFAULT_AGENT: AgentConfig = {
  kind: 'lookahead',
  horizon: 32,
  beam: 20,
  cap: 24,
  compressWeight: 2,
  readWarnings: true,
};

/** 8방향 + 정지. 컴포넌트가 입력 벡터를 정규화하므로 단위 벡터면 충분하다. */
const DIRS: Array<[number, number]> = [
  [0, 0],
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [Math.SQRT1_2, Math.SQRT1_2],
  [Math.SQRT1_2, -Math.SQRT1_2],
  [-Math.SQRT1_2, Math.SQRT1_2],
  [-Math.SQRT1_2, -Math.SQRT1_2],
];

interface BeamState {
  x: number;
  y: number;
  first: [number, number];
  minMargin: number;
  score: number;
  /** 루트(현재 위치)에서 출발한 상태인지. 첫 입력을 기록하는 기준이다. */
  root: boolean;
}

/**
 * 다음 프레임에 낼 입력을 고른다.
 * - 고정 기준점(anchor)으로 엔진을 K프레임 전개해 탄환 타임라인을 만들고(실제 stepVoid 사용),
 *   빔 탐색으로 이동 경로를 평가한다. 탄환 전개는 플레이어와 무관하므로 후보마다 복제하지 않는다.
 * - 여유 거리는 **게임과 같은 시점**으로 잰다: 프레임 k의 피격 판정은 이동 전 좌표(P_{k-1})와
 *   stepVoid 이후 탄환(B_k)의 비교다. 그래서 각 후보는 "지금 서 있는 자리 vs B_k"를 먼저 평가받고,
 *   그 다음 이동한 좌표가 다음 프레임의 평가 대상이 된다.
 * - 난수는 전개에 쓴 만큼 되돌려, 실제 프레임의 패턴 발동과 예측이 같은 수열을 쓰게 한다.
 */
export function chooseInput(sim: DodgeSim, cfg: AgentConfig = DEFAULT_AGENT): { x: number; y: number } {
  if (cfg.kind === 'idle') return { x: 0, y: 0 };
  const horizon = cfg.kind === 'greedy' ? 1 : Math.max(1, cfg.horizon);
  const savedRandom = randomState();
  const anchor = { x: sim.player.x, y: sim.player.y };
  const probe: DodgeSim = structuredClone(sim);
  const speedMul = speedMulFor(sim.difficulty, sim.mods);
  let beam: BeamState[] = [
    { x: sim.player.x, y: sim.player.y, first: [0, 0], minMargin: Number.POSITIVE_INFINITY, score: 0, root: true },
  ];
  try {
    for (let k = 0; k < horizon; k++) {
      stepProbe(probe, anchor);
      const index = new BulletIndex(probe.engine.bullets);
      const restricting = isCompressRestricting(probe.engine);
      const outWeight = cfg.compressWeight * (probe.engine.compress.outTimer >= COMPRESS_GRACE_FRAMES - 12 ? 3 : 1);
      const next: BeamState[] = [];
      for (const state of beam) {
        // 이 프레임의 실제 피격 판정: 이동 전 좌표 vs stepVoid 이후 탄환.
        let margin = index.clearanceAt(state.x, state.y, cfg.cap);
        if (cfg.readWarnings) {
          margin = Math.min(margin, collapseWarningMargin(probe.engine, state.x, state.y, { cap: cfg.cap, weight: 24, speedMul }));
          margin = Math.min(margin, orbitRingMargin(probe.engine, probe.patterns, state.x, state.y, { cap: cfg.cap, weight: 0.6 }));
        }
        if (restricting) {
          const out = outsideSafeRect(probe.engine, state.x, state.y);
          if (out > 0) margin = Math.min(margin, -out * outWeight);
        }
        const minMargin = Math.min(state.minMargin, margin);
        // 중력은 실제 함수로 계산한다(반전·붕괴 예고 부스트 포함).
        const gravity = voidPlayerGravity(probe.engine, state, probe.difficulty, probe.mods);
        for (const [dx, dy] of DIRS) {
          const nx = Math.min(ARENA.w - PLAYER_CLAMP, Math.max(PLAYER_CLAMP, state.x + dx * PLAYER_SPEED + gravity.x));
          const ny = Math.min(ARENA.h - PLAYER_CLAMP, Math.max(PLAYER_CLAMP, state.y + dy * PLAYER_SPEED + gravity.y));
          // 다음 프레임의 판정은 B_{k+1}로 하지만, 방향 선택의 기울기를 주기 위해 B_k 기준 예측도 섞는다.
          const predictedBullet = Math.min(index.clearanceAt(nx, ny, cfg.cap), cfg.cap);
          const predictedWarn = cfg.readWarnings
            ? Math.min(
                collapseWarningMargin(probe.engine, nx, ny, { cap: cfg.cap, weight: 24, speedMul }),
                orbitRingMargin(probe.engine, probe.patterns, nx, ny, { cap: cfg.cap, weight: 0.6 }),
              )
            : cfg.cap;
          const predicted = Math.min(predictedBullet, predictedWarn);
          next.push({
            x: nx,
            y: ny,
            first: state.root ? [dx, dy] : state.first,
            minMargin: Math.min(minMargin, predicted * 0.9),
            score: 0,
            root: false,
          });
        }
      }
      // 점수: 지금까지의 최소 여유(위험)를 우선하고, 동률이면 아레나 중앙 쪽으로 정렬한다.
      for (const state of next) {
        const centerPull = -Math.hypot(state.x - ARENA.w / 2, state.y - ARENA.h / 2) * 0.002;
        state.score = state.minMargin * 10 + centerPull;
      }
      next.sort((a, b) => b.score - a.score);
      beam = next.slice(0, Math.max(1, cfg.beam));
      if (beam.length === 0) break;
    }
  } finally {
    restoreRandom(savedRandom);
  }
  const best = beam.reduce((a, b) => (b.score > a.score ? b : a), beam[0]);
  return { x: best.first[0], y: best.first[1] };
}

// ── 실행·집계 ───────────────────────────────────────────────────────────────
export interface RunOptions {
  scenario: ScenarioKind;
  seed: number;
  agent?: AgentConfig;
  hp?: number;
  startPos?: { x: number; y: number };
  /** 무한모드 사이클(1~). scenario 'endless'에서만 쓴다. */
  cycle?: number;
  /** 무한모드 단계(1~4). 기본 1. */
  stage?: number;
  /** 무한모드에서 한 단계만 실행하고 끝낼지(기본 true). */
  singleStage?: boolean;
  /** 프레임별 안전 분석(0px 여유)을 수행할지. */
  analyze?: boolean;
  /** 분석 주기(기본 1 = 매 프레임). */
  analyzeEvery?: number;
  maxFrames?: number;
  /** 프레임 기록 보관 여부(장시간 실행 시 메모리 절약). */
  keepRecords?: boolean;
}

export interface PhaseStat {
  key: string;
  frames: number;
  hits: number;
  minMargin: number;
  maxBullets: number;
  minHalfW: number;
  /** 분석한 프레임 중 안전 영역 안에서 가장 좁았던 최대 여유(px). 분석 안 했으면 null. */
  minInsideClearance: number | null;
  /** 분석한 프레임 중 가장 작았던 "맞지 않는 표본" 비율. */
  minFreeRatio: number | null;
}

export interface AppliedParams {
  difficulty: Difficulty;
  cycle: number;
  stageNo: number;
  attackWindow: number;
  /** 사이클 표/모드가 넘긴 흡인 배율 원시값. */
  pullScaleRaw: number;
  /** 사이클 표가 넘긴 압축 깊이 가산 원시값. */
  compressDepthRaw: number;
  /** 실제 적용 흡인 상한(px/frame). */
  pullMax: number;
  /** clamp(0.6) 전 계산값: (base 0.54 + raw) × (1 + stage×0.03). */
  compressDepthPreClamp: number;
  /** 실제 적용 압축 깊이(엔진이 쓴 값). 압축 패턴이 없으면 null. */
  compressDepthApplied: number | null;
  speedMul: number;
  bulletBonusTotal: number;
}

export interface AnalysisInfo {
  analyzeEvery: number;
  analyzedFrames: number;
  frames: number;
}

export interface RunResult {
  scenario: ScenarioKind;
  seed: number;
  agent: AgentKind;
  frames: number;
  seconds: number;
  hits: HitRecord[];
  hpLeft: number;
  finished: boolean;
  finishReason: DodgeSim['finishReason'];
  /** 실행한 사이클·단계(무한모드 매트릭스 계측용). */
  cycle: number;
  stageNo: number;
  attackWindow: number;
  patterns: VoidPattern[];
  /** 패턴 발동 이벤트 횟수(전체 프레임 합). */
  eventCounts: Record<string, number>;
  maxByKind: BulletKindCounts;
  maxByKindTick: BulletKindCounts;
  spawnedByKind: BulletKindCounts;
  removedByKind: BulletKindCounts;
  applied: AppliedParams;
  analysis: AnalysisInfo;
  minMargin: number;
  minMarginTick: number;
  minSafety: number;
  minSafetyTick: number;
  /** 프레임 중 가장 좁았던 "맞지 않는 표본" 비율. */
  minFreeRatio: number;
  minFreeRatioTick: number;
  /** 0px 여유(이론상 회피 불가) 프레임 목록. */
  impossibleFrames: Array<{ tick: number; stageNo: number; rampagePhase: number; maxClearance: number }>;
  /** 압축 안전 영역 안에 안전한 위치가 0개인 프레임(밖으로 밀려나는 강제 구간). */
  forcedOutsideFrames: Array<{ tick: number; stageNo: number; rampagePhase: number; maxInside: number }>;
  framesWithBullets: number;
  maxBullets: number;
  maxBulletsTick: number;
  phases: PhaseStat[];
  records: FrameRecord[];
  safetySamples: number;
}

function phaseKey(rec: FrameRecord): string {
  if (rec.rampage) {
    const run = rec.rampageRun;
    if (run < 0) return '폭주 예열';
    if (run >= VOID_RAMPAGE_DURATION) return '폭주 종료';
    const idx = VOID_RAMPAGE_STARTS.findIndex(
      (start, i) => run >= start && run < start + VOID_RAMPAGE_PHASES[i].duration,
    );
    return `폭주 ${idx + 1}구간`;
  }
  return `불가능 ${rec.stageNo}단계`;
}

export interface RunOptionsEndless {
  /** 무한모드 사이클. */
  cycle: number;
  /** 무한모드 단계(기본 1). */
  stage?: number;
  /** 한 단계만 실행하고 종료(기본 true). */
  singleStage?: boolean;
}

export function runDodge(opts: RunOptions): RunResult {
  const agent = opts.agent ?? DEFAULT_AGENT;
  // 시드는 시뮬레이션 생성 전에 설치한다(첫 패턴 발동이 난수를 쓰기 때문).
  seedRandom(opts.seed);
  const restore = installSeededRandom();
  resetBulletKindTracking();
  const sim = createDodgeSim({
    scenario: opts.scenario,
    hp: opts.hp,
    startPos: opts.startPos,
    cycle: opts.cycle,
    stage: opts.stage,
    singleStage: opts.singleStage,
  });
  const records: FrameRecord[] = [];
  const hits: HitRecord[] = [];
  const phases = new Map<string, PhaseStat>();
  const impossibleFrames: RunResult['impossibleFrames'] = [];
  const forcedOutsideFrames: RunResult['forcedOutsideFrames'] = [];
  const analyzeEvery = Math.max(1, opts.analyzeEvery ?? 1);
  const eventCounts: Record<string, number> = {};
  const maxByKind: BulletKindCounts = { orbital: 0, wave: 0, shard: 0 };
  const maxByKindTick: BulletKindCounts = { orbital: 0, wave: 0, shard: 0 };
  const spawnedByKind: BulletKindCounts = { orbital: 0, wave: 0, shard: 0 };
  const removedByKind: BulletKindCounts = { orbital: 0, wave: 0, shard: 0 };
  let prevBullets = new Set<VoidBullet>();
  let compressDepthApplied: number | null = null;
  let analyzedFrames = 0;
  let minMargin = Number.POSITIVE_INFINITY;
  let minMarginTick = 0;
  let minSafety = Number.POSITIVE_INFINITY;
  let minSafetyTick = 0;
  let minFreeRatio = Number.POSITIVE_INFINITY;
  let minFreeRatioTick = 0;
  let maxBullets = 0;
  let maxBulletsTick = 0;
  let framesWithBullets = 0;
  let safetySamples = 0;
  const maxFrames = opts.maxFrames ?? 100_000;

  try {
    // 단계 시작에서 발동한 패턴도 발동 횟수에 포함한다(스폰 시점의 이벤트).
    const drain = (): VoidEvent[] => {
      const pending = sim.pendingEvents;
      sim.pendingEvents = [];
      return pending;
    };
    for (const event of drain()) eventCounts[event] = (eventCounts[event] ?? 0) + 1;
    while (!sim.finished && sim.tick < maxFrames) {
      const input = chooseInput(sim, agent);
      const step = stepDodgeSim(sim, input);
      const { record, hit } = step;
      const events = [...drain(), ...step.events];
      for (const event of events) eventCounts[event] = (eventCounts[event] ?? 0) + 1;
      for (const kind of BULLET_KINDS) {
        if (record.byKind[kind] > maxByKind[kind]) {
          maxByKind[kind] = record.byKind[kind];
          maxByKindTick[kind] = record.tick;
        }
        spawnedByKind[kind] += record.spawnedByKind[kind];
      }
      const current = new Set(sim.engine.bullets);
      for (const b of prevBullets) {
        if (!current.has(b)) removedByKind[bulletOrigin(b)] += 1;
      }
      prevBullets = current;
      if (compressDepthApplied === null && record.compressPhase !== 'idle') {
        compressDepthApplied = record.compressDepth;
      }
      const key = phaseKey(record);
      const stat = phases.get(key) ?? { key, frames: 0, hits: 0, minMargin: Number.POSITIVE_INFINITY, maxBullets: 0, minHalfW: Number.POSITIVE_INFINITY, minInsideClearance: null, minFreeRatio: null };
      stat.frames += 1;
      stat.minMargin = Math.min(stat.minMargin, record.margin);
      stat.maxBullets = Math.max(stat.maxBullets, record.bullets);
      stat.minHalfW = Math.min(stat.minHalfW, record.halfW);
      phases.set(key, stat);
      if (hit) {
        hits.push(hit);
        stat.hits += 1;
      }
      if (record.bullets > 0) framesWithBullets += 1;
      if (record.margin < minMargin) {
        minMargin = record.margin;
        minMarginTick = record.tick;
      }
      if (record.bullets > maxBullets) {
        maxBullets = record.bullets;
        maxBulletsTick = record.tick;
      }
      if (opts.analyze && record.tick % analyzeEvery === 0) {
        const safety = analyzeFrameSafety(sim.engine, { step: 8, cap: 60 });
        safetySamples += 1;
        analyzedFrames += 1;
        if (safety.maxClearance < minSafety) {
          minSafety = safety.maxClearance;
          minSafetyTick = record.tick;
        }
        const ratio = safety.samples > 0 ? safety.freeSamples / safety.samples : 0;
        if (ratio < minFreeRatio) {
          minFreeRatio = ratio;
          minFreeRatioTick = record.tick;
        }
        stat.minFreeRatio = stat.minFreeRatio === null ? ratio : Math.min(stat.minFreeRatio, ratio);
        if (safety.maxClearanceInside !== null) {
          stat.minInsideClearance =
            stat.minInsideClearance === null
              ? safety.maxClearanceInside
              : Math.min(stat.minInsideClearance, safety.maxClearanceInside);
        }
        if (safety.maxClearance <= 0) {
          impossibleFrames.push({
            tick: record.tick,
            stageNo: record.stageNo,
            rampagePhase: record.rampagePhase,
            maxClearance: safety.maxClearance,
          });
        }
        if (safety.maxClearanceInside !== null && safety.maxClearanceInside <= 0) {
          forcedOutsideFrames.push({
            tick: record.tick,
            stageNo: record.stageNo,
            rampagePhase: record.rampagePhase,
            maxInside: safety.maxClearanceInside,
          });
        }
      }
      if (opts.keepRecords) records.push(record);
    }
  } finally {
    restore();
  }

  return {
    scenario: opts.scenario,
    seed: opts.seed,
    agent: agent.kind,
    frames: sim.tick,
    seconds: sim.tick / 60,
    hits,
    hpLeft: sim.player.hp,
    finished: sim.finished,
    finishReason: sim.finishReason,
    cycle: sim.cycle,
    stageNo: sim.stageNo,
    attackWindow: sim.attackDuration,
    patterns: sim.patterns,
    eventCounts,
    maxByKind,
    maxByKindTick,
    spawnedByKind,
    removedByKind,
    applied: {
      difficulty: sim.difficulty,
      cycle: sim.cycle,
      stageNo: sim.stageNo,
      attackWindow: sim.attackDuration,
      pullScaleRaw: sim.mods.pullScale ?? 1,
      compressDepthRaw: sim.mods.compressDepth ?? 0,
      pullMax: voidPullMax(sim.difficulty, sim.mods),
      compressDepthPreClamp:
        (voidBase(sim.difficulty).compressDepth + (sim.mods.compressDepth ?? 0)) * (1 + sim.stageNo * 0.03),
      compressDepthApplied,
      speedMul: speedMulFor(sim.difficulty, sim.mods),
      bulletBonusTotal: voidBase(sim.difficulty).bulletBonus + (sim.mods.bulletBonus ?? 0),
    },
    analysis: { analyzeEvery: opts.analyze ? analyzeEvery : 0, analyzedFrames, frames: sim.tick },
    minMargin,
    minMarginTick,
    minSafety,
    minSafetyTick,
    minFreeRatio,
    minFreeRatioTick,
    impossibleFrames,
    forcedOutsideFrames,
    framesWithBullets,
    maxBullets,
    maxBulletsTick,
    phases: [...phases.values()],
    records,
    safetySamples,
  };
}
