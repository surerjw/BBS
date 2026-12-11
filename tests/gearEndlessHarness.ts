/**
 * Gear Knight 무한모드 계측 하네스 (CMD-20261211-017, 게임 코드·DB 무변경).
 *
 * `GearKnightBattle.tsx`의 **무한모드 보스 턴 루프**를 같은 순서로 재현하고,
 * 패턴 발동·변형 조합·slashEcho·회전기어 안전 경로·투척/회수 겹침을 계측한다.
 *
 * 재현하는 컴포넌트 순서(프레임 1회)
 *   1) `maintainPatterns(stage)`  — 투척 간격·재시작 간격·강화 검격 2차 묶음
 *   2) `stepGearKnight(...)` → `gearKnightHitTest(px, py, 7)` → 피해 처리
 *   3) `attackTimer -= 1`, `segmentTick += 1`, 창 종료 판정
 *   4) 이동(보스 턴 2.6px/f)·무적 감소
 * 실제 함수(`startGearAttack`·`spawnThrowWave`·`stepGearKnight`·`gearKnightHitTest`)와
 * 실제 표(`endlessCycleRow`·`endlessMods`·`endlessSequence`)를 그대로 호출한다.
 * 컴포넌트 자체를 구동하지 않으므로, 이 파일의 결과는 **엔진 계측**이며 실플레이가 아니다.
 */
import { ARENA, type Difficulty } from '../src/game/types';
import {
  CHAIN_BULLET_RADIUS,
  countThrownGears,
  createGearKnightState,
  gearKnightHitTest,
  planTwinThrowWave,
  rotorAngles,
  spawnThrowWave,
  startGearAttack,
  stepGearKnight,
  type GearAttackKind,
  type GearKnightState,
  type GearMods,
  type SlashAttack,
  type ThrownGear,
} from '../src/game/gearKnight';
import { endlessCycleRow, endlessMods, endlessSequence } from '../src/game/gearKnightCurve';
import { denseMetrics, rasterizeGears, type DenseMetrics, type RasterResult, type VisibilityGear } from './gearVisibility';

export const PLAYER_RADIUS = 7;
export const PLAYER_SPEED = 2.6;
export const PLAYER_CLAMP = 14;
export const PLAYER_MAX_HP = 5;
export const INVULN_FRAMES = 90;
/** 컴포넌트의 `s.restartInterval` (무한모드·불가능 공통 150). */
export const RESTART_INTERVAL = 150;
/** `spawnThrowWave` 안의 SOFT_CAP. 일반 투척 기어만 센다. */
export const THROW_SOFT_CAP = 16;
/** 무한모드는 `gearDifficulty = 'impossible'`로 고정된다(컴포넌트 분기). */
export const GEAR_ENDLESS_DIFFICULTY: Difficulty = 'impossible';

// ── 결정론적 난수 ───────────────────────────────────────────────────────────
// `gearKnight.ts`는 `Math.random`을 쓴다(회전기어 각도·검격 위치·톱니 각도).
// 실행 전에 시드 난수를 설치하고, 룩어헤드가 소비한 난수를 되돌려 실제 프레임과 예측이
// 같은 수열을 쓰게 한다.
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
export function installSeededRandom(): () => void {
  const original = Math.random;
  Math.random = seededRandom;
  return () => {
    Math.random = original;
  };
}

// ── 상태 ────────────────────────────────────────────────────────────────────
export interface GearPlayer {
  x: number;
  y: number;
  hp: number;
  invuln: number;
}

export interface SpawnStat {
  /** `startGearAttack`로 묶음을 시작한 횟수(패턴 단위) */
  groups: number;
  /** 만들어진 SlashAttack 수(echo 포함) */
  slashes: number;
  /** 만들어진 echo SlashAttack 수 */
  echoSlashes: number;
  /** 투척 웨이브 시도 횟수(SOFT_CAP 때문에 실제로 기어가 안 나온 경우 포함) */
  throwAttempts: number;
  /** 투척 웨이브에서 실제로 만들어진 기어 수 */
  gears: number;
  /** SOFT_CAP 때문에 아무 기어도 못 만든 웨이브 수 */
  throwSuppressed: number;
  /** 만든 chain 기어 수 */
  chainGears: number;
  /** chain 기어가 발사한 탄환 수 */
  chainShots: number;
  /** 회전기어 생성 수 */
  rotors: number;
  /** SOFT_CAP(16)을 넘긴 채로 끝난 투척 웨이브 수(투척 기어 기준, twinThrow는 room을 무시하고 4~6개를 낸다) */
  capExceeded: number;
  /** twinThrow(2방향 교차 투척) 분기로 나간 웨이브 수 (room 0으로 억제된 웨이브 포함) */
  twinWaves: number;
  /** twinThrow 웨이브가 실제로 만든 기어 수 합 */
  twinGears: number;
  /** twinThrow 웨이브가 room을 넘겨 만든 초과 기어 수 합(초과분만) */
  twinOverRoom: number;
}

/**
 * 투척 웨이브 1회의 정밀 기록(CMD-20261211-019, 8~12사이클 재계측).
 * `spawnThrowWave`를 호출하기 전후의 상한 상태와, 게임 코드가 계산하는 `room`·`n`·`perSide`를
 * 같은 식으로 다시 계산해 실제 생성량과 대조한다.
 */
export interface ThrowWaveRecord {
  tick: number;
  cycle: number;
  stage: number;
  /** 이 케이스(창) 안에서 몇 번째 투척 웨이브인지(1부터). 초기 웨이브 포함. */
  waveIndex: number;
  /** 웨이브를 만든 경로: 창 시작 시 초기 생성 / `throwInterval` 주기 재발동 */
  trigger: 'start' | 'interval';
  /** 호출 전 화면에 남은 실제 투척 기어 수(톱니 탄환 제외) */
  gearsBefore: number;
  /** 게임 코드의 `room = max(0, SOFT_CAP - countThrownGears)` */
  room: number;
  /** 게임 코드의 `n`(상한·room으로 잘린 목표 개수) */
  n: number;
  twin: boolean;
  extraThrows: number;
  forceThrows?: number;
  /** twinThrow일 때 왼쪽 방향 생성 수 */
  twinLeft?: number;
  /** twinThrow일 때 오른쪽 방향 생성 수 */
  twinRight?: number;
  /** 실제로 만들어진 기어 수 */
  added: number;
  gearsAfter: number;
  /** 게임 코드가 이 웨이브에서 만들 것으로 계산되는 수(twin이면 perSide×2, 아니면 n) */
  expectedAdded: number;
  /** `added - room`(양수면 room을 넘겨 생성 = 상한 초과 원인) */
  overRoom: number;
  suppressed: boolean;
  /** 웨이브 종료 시점의 실제 투척 기어가 SOFT_CAP(16)을 넘었는가 */
  capExceeded: boolean;
  /** 상한 초과분(gearsAfter - SOFT_CAP, 음수면 여유) */
  overCap: number;
}

export interface GearSim {
  cycle: number;
  stage: number;
  difficulty: Difficulty;
  player: GearPlayer;
  gk: GearKnightState;
  sequence: GearAttackKind[];
  mods: GearMods;
  /** 표에서 그대로 읽은 실제 적용값 */
  attackDuration: number;
  throwInterval: number;
  restartInterval: number;
  enhancedSlash: boolean;
  attackTimer: number;
  patternTick: number;
  segmentTick: number;
  tick: number;
  /** 강화 검격 2차 묶음(컴포넌트와 같은 상태) */
  enhancedSlashSecondWaveStarted: boolean;
  slashStartTick: number;
  enhancedSlashSecondOrientation: 'h' | 'v';
  hpLost: number;
  hits: number;
  /** 강화 검격 2차 묶음 대기 상수의 재현값(컴포넌트: slashStartTick + 138) */
  secondWaveDelay: number;
  /** 이 케이스에서 수집하는 표본(실제 시뮬레이션에만 채운다) */
  stats: SpawnStat;
  frameEvents: GearFrameEvent[];
  seenSlashes: Set<SlashAttack>;
  seenThrown: Set<ThrownGear>;
  slashFires: Array<{ tick: number; pos: number; orientation: 'h' | 'v'; echo: boolean; width: number }>;
  gearTurns: Array<{ tick: number; x: number; y: number; curved: boolean }>;
  gearReturns: Array<{ turnTick: number; endTick: number; straight: number; curved: boolean; reached: boolean; maxDev: number }>;
  /** 투척 기어의 회수 시작 시각(객체 → tick) */
  turnTicks: Map<ThrownGear, { tick: number; x: number; y: number; maxDev: number }>;
  /** 이 창에서 발생한 모든 투척 웨이브 기록(twinThrow 초과 추적) */
  throwWaves: ThrowWaveRecord[];
  chainEngages: Array<{ tick: number; x: number; y: number; shots: number }>;
  /** 회전기어별 등장/퇴장 tick */
  rotorLifetimes: Array<{ id: number; born: number; died: number | null }>;
  rotorIds: Map<object, number>;
  nextRotorId: number;
}

export interface GearFrameEvent {
  tick: number;
  kind: 'group' | 'throw' | 'throwSuppressed' | 'chain' | 'rotor';
  detail?: string;
}

export interface GearFrameRecord {
  tick: number;
  cycle: number;
  stage: number;
  hp: number;
  invuln: number;
  thrown: number;
  /** 화면에 남은 실제 투척 기어 수(state.thrown에서 톱니 탄환 제외) */
  thrownGears: number;
  chainBullets: number;
  chainActive: number;
  rotors: number;
  liveSlashes: number;
  safety: number;
  playerX: number;
  playerY: number;
  attackTimer: number;
  segmentTick: number;
}

export interface GearHitRecord {
  tick: number;
  cycle: number;
  stage: number;
  damage: number;
  hpBefore: number;
  hpAfter: number;
  x: number;
  y: number;
  sources: string[];
  safety: number;
}

export interface GearCaseOptions {
  cycle: number;
  stage: number;
  seed: number;
  hp?: number;
  startPos?: { x: number; y: number };
  /** 회전기어 안전 경로 분석을 켠다(격자 탐색 — 비용이 크다). */
  corridor?: boolean;
  /** 안전 경로 격자 간격(px). 기본 8. */
  corridorStep?: number;
  /** 시인성(밀집도) 표본을 모은다. 개체 수가 적은 프레임은 건너뛴다. */
  visibility?: boolean;
  /** 시인성 표본을 모을 최소 기어 개체 수(기본 10) */
  visibilityMinObjects?: number;
}

/**
 * `endlessMods`가 회전기어와 함께 켜 두는 공정성 규칙을 그대로 적용한 결과.
 * (컴포넌트는 `endlessMods`를 부르므로 하네스도 같은 함수만 쓴다.)
 */
export function effectiveMods(cycle: number, sequence: GearAttackKind[]): GearMods {
  return endlessMods(cycle, sequence);
}

export function createGearSim(opts: GearCaseOptions): GearSim {
  const row = endlessCycleRow(opts.cycle);
  const sequence = endlessSequence(opts.stage, opts.cycle);
  const enhancedSlash = row.enhancedSlash && sequence.includes('slash');
  const start = opts.startPos ?? { x: ARENA.w / 2, y: ARENA.h - 70 };
  return {
    cycle: opts.cycle,
    stage: opts.stage,
    difficulty: GEAR_ENDLESS_DIFFICULTY,
    player: { x: start.x, y: start.y, hp: opts.hp ?? PLAYER_MAX_HP, invuln: 0 },
    gk: createGearKnightState(),
    sequence,
    mods: effectiveMods(opts.cycle, sequence),
    attackDuration: row.attackDuration,
    throwInterval: row.throwInterval,
    restartInterval: RESTART_INTERVAL,
    enhancedSlash,
    attackTimer: row.attackDuration,
    patternTick: 0,
    segmentTick: 0,
    tick: 0,
    enhancedSlashSecondWaveStarted: false,
    slashStartTick: 0,
    enhancedSlashSecondOrientation: 'h',
    hpLost: 0,
    hits: 0,
    secondWaveDelay: 138,
    stats: emptyStats(),
    frameEvents: [],
    seenSlashes: new Set(),
    seenThrown: new Set(),
    slashFires: [],
    gearTurns: [],
    gearReturns: [],
    turnTicks: new Map(),
    chainEngages: [],
    rotorLifetimes: [],
    rotorIds: new Map(),
    nextRotorId: 1,
    throwWaves: [],
  };
}

function emptyStats(): SpawnStat {
  return { groups: 0, slashes: 0, echoSlashes: 0, throwAttempts: 0, gears: 0, throwSuppressed: 0, chainGears: 0, chainShots: 0, rotors: 0, capExceeded: 0, twinWaves: 0, twinGears: 0, twinOverRoom: 0 };
}

/** 룩어헤드용 복제. 표본 수집 필드는 새로 만든다(게임 상태만 복제). */
function cloneSim(sim: GearSim): GearSim {
  const copy: GearSim = {
    ...sim,
    player: { ...sim.player },
    gk: structuredClone(sim.gk),
    mods: { ...sim.mods },
    sequence: [...sim.sequence],
    stats: emptyStats(),
    frameEvents: [],
    seenSlashes: new Set(),
    seenThrown: new Set(),
    slashFires: [],
    gearTurns: [],
    gearReturns: [],
    turnTicks: new Map(),
    chainEngages: [],
    rotorLifetimes: [],
    rotorIds: new Map(),
    nextRotorId: 1,
    throwWaves: [],
  };
  return copy;
}

/** `startBossTurn`의 무한모드 분기와 같은 초기화. */
export function startGearStage(sim: GearSim): void {
  sim.gk = createGearKnightState();
  sim.segmentTick = 0;
  sim.enhancedSlashSecondWaveStarted = false;
  sim.slashStartTick = 0;
  sim.attackTimer = sim.attackDuration;
  sim.patternTick = 0;
  for (const kind of sim.sequence) {
    const before = { slashes: sim.gk.slashes.length, rotor: sim.gk.rotors.length, chain: sim.gk.chainGears.length };
    startGearAttack(sim.gk, kind, sim.difficulty, sim.stage, sim.player.x, kind === 'slash' && sim.enhancedSlash, undefined, sim.mods);
    sim.stats.groups += 1;
    if (sim.gk.slashes.length > before.slashes) {
      const added = sim.gk.slashes.slice(before.slashes);
      sim.stats.slashes += added.length;
      sim.stats.echoSlashes += added.filter((s) => s.echo).length;
    }
    if (sim.gk.rotors.length > before.rotor) sim.stats.rotors += sim.gk.rotors.length - before.rotor;
    if (sim.gk.chainGears.length > before.chain) sim.stats.chainGears += sim.gk.chainGears.length - before.chain;
    sim.frameEvents.push({ tick: sim.tick, kind: kind === 'rotor' ? 'rotor' : kind === 'chain' ? 'chain' : 'group', detail: kind });
    if (kind === 'slash' && sim.enhancedSlash) {
      sim.enhancedSlashSecondOrientation = sim.gk.slashes[0]?.orientation === 'h' ? 'v' : 'h';
    }
    if (kind === 'throw') {
      // 무한모드의 enhancedThrow는 항상 false다(연습 모드 전용).
      spawnThrowWaveTracked(sim, 0, false, 'start');
    }
  }
}

function spawnThrowWaveTracked(
  sim: GearSim,
  angleOffset: number,
  enhanced: boolean,
  trigger: 'start' | 'interval' = 'start',
): void {
  const before = sim.gk.thrown.length;
  const gearsBefore = countThrownGears(sim.gk.thrown);
  sim.stats.throwAttempts += 1;
  // 게임 코드와 같은 식(`spawnThrowWave`)으로 room·n·perSide를 다시 계산해 실제 생성량과 대조한다.
  const baseCount = enhanced ? 3 : sim.difficulty === 'easy' ? 2 : sim.difficulty === 'normal' ? 3 : 4;
  const room = Math.max(0, THROW_SOFT_CAP - gearsBefore);
  const n = Math.min(room, Math.max(1, Math.min(6, sim.mods.forceThrows ?? baseCount + (sim.mods.extraThrows ?? 0))));
  const twin = sim.mods.twinThrow === true;
  // 게임 코드와 같은 함수(`planTwinThrowWave`)로 좌우 생성을 계산한다(room 준수 단일 출처).
  const sides = twin ? planTwinThrowWave(room, n, sim.player.x >= ARENA.w / 2) : null;
  const expectedAdded = room === 0 ? 0 : twin ? (sides as { total: number }).total : n;

  spawnThrowWave(sim.gk, sim.difficulty, sim.stage, ARENA.w / 2, 110, sim.player.x, sim.player.y, enhanced, angleOffset, sim.mods);
  const added = sim.gk.thrown.length - before;
  const gearsAfter = countThrownGears(sim.gk.thrown);
  const record: ThrowWaveRecord = {
    tick: sim.tick,
    cycle: sim.cycle,
    stage: sim.stage,
    waveIndex: sim.throwWaves.length + 1,
    trigger,
    gearsBefore,
    room,
    n,
    twin,
    extraThrows: sim.mods.extraThrows ?? 0,
    forceThrows: sim.mods.forceThrows,
    twinLeft: sides?.left,
    twinRight: sides?.right,
    added,
    gearsAfter,
    expectedAdded,
    overRoom: added - room,
    suppressed: added <= 0,
    capExceeded: gearsAfter > THROW_SOFT_CAP,
    overCap: gearsAfter - THROW_SOFT_CAP,
  };
  sim.throwWaves.push(record);
  if (twin) {
    sim.stats.twinWaves += 1;
    sim.stats.twinGears += added;
    if (record.overRoom > 0) sim.stats.twinOverRoom += record.overRoom;
  }

  if (added <= 0) {
    sim.stats.throwSuppressed += 1;
    sim.frameEvents.push({ tick: sim.tick, kind: 'throwSuppressed' });
  } else {
    sim.stats.gears += added;
    if (gearsAfter > THROW_SOFT_CAP) {
      sim.stats.capExceeded += 1;
      sim.frameEvents.push({ tick: sim.tick, kind: 'throw', detail: `cap:${gearsAfter}` });
    } else {
      sim.frameEvents.push({ tick: sim.tick, kind: 'throw', detail: `${added}` });
    }
  }
}

/** `maintainPatterns`의 무한모드 경로와 같은 순서·조건. */
export function maintainPatterns(sim: GearSim): void {
  if (sim.sequence.includes('throw')) {
    // 컴포넌트의 enhancedThrow(0.8초 교차 투척)는 연습 모드 전용이라 무한모드에서는 쓰이지 않는다.
    if (sim.segmentTick > 0 && sim.segmentTick % sim.throwInterval === 0) {
      spawnThrowWaveTracked(sim, 0, false, 'interval');
    }
  }
  if (sim.segmentTick > 0 && sim.segmentTick % sim.restartInterval === 0) {
    for (const kind of sim.sequence) {
      if (kind === 'throw') continue;
      const stillActive = kind === 'rotor'
        ? sim.gk.rotors.length > 0
        : kind === 'slash'
          ? sim.gk.slashes.length > 0
          : sim.gk.chainGears.some((gear) => gear.active);
      if (!stillActive) {
        const before = { slashes: sim.gk.slashes.length, rotor: sim.gk.rotors.length, chain: sim.gk.chainGears.length };
        startGearAttack(sim.gk, kind, sim.difficulty, sim.stage, sim.player.x, kind === 'slash' && sim.enhancedSlash, undefined, sim.mods);
        sim.stats.groups += 1;
        if (sim.gk.rotors.length > before.rotor) sim.stats.rotors += sim.gk.rotors.length - before.rotor;
        if (sim.gk.slashes.length > before.slashes) {
          const added = sim.gk.slashes.slice(before.slashes);
          sim.stats.slashes += added.length;
          sim.stats.echoSlashes += added.filter((s) => s.echo).length;
        }
        if (sim.gk.chainGears.length > before.chain) sim.stats.chainGears += sim.gk.chainGears.length - before.chain;
        sim.frameEvents.push({ tick: sim.tick, kind: kind === 'rotor' ? 'rotor' : kind === 'chain' ? 'chain' : 'group', detail: `restart:${kind}` });
        if (kind === 'slash' && sim.enhancedSlash) {
          sim.enhancedSlashSecondWaveStarted = false;
          sim.slashStartTick = sim.segmentTick;
          sim.enhancedSlashSecondOrientation = sim.gk.slashes[0]?.orientation === 'h' ? 'v' : 'h';
        }
      }
    }
  }
  if (sim.enhancedSlash && !sim.enhancedSlashSecondWaveStarted && sim.segmentTick >= sim.slashStartTick + sim.secondWaveDelay) {
    const before = sim.gk.slashes.length;
    startGearAttack(sim.gk, 'slash', sim.difficulty, sim.stage, sim.player.x, true, sim.enhancedSlashSecondOrientation, sim.mods);
    sim.stats.groups += 1;
    if (sim.gk.slashes.length > before) {
      const added = sim.gk.slashes.slice(before);
      sim.stats.slashes += added.length;
      sim.stats.echoSlashes += added.filter((s) => s.echo).length;
    }
    sim.frameEvents.push({ tick: sim.tick, kind: 'group', detail: 'enhanced-2nd' });
    sim.enhancedSlashSecondWaveStarted = true;
  }
}

/**
 * 상태에 남아 있는 구조물의 안전 여유(px).
 * 0 미만이면 이미 피격 영역, 값이 클수록 여유가 크다. 상한은 `cap`.
 */
export function safetyAt(gk: GearKnightState, x: number, y: number, cap = 60, includeWarnings = true): number {
  let best = cap;
  for (const g of gk.thrown) best = Math.min(best, Math.hypot(g.x - x, g.y - y) - g.r - PLAYER_RADIUS);
  for (const g of gk.chainGears) {
    if (!g.active || !g.engaged) continue;
    best = Math.min(best, Math.hypot(g.x - x, g.y - y) - g.r - PLAYER_RADIUS);
  }
  for (const sl of gk.slashes) {
    // includeWarnings=false면 발사돼 실제로 위험한 검격만 센다(예고 중인 검격 제외).
    if (!includeWarnings && (!sl.fired || sl.residue <= 0)) continue;
    const half = sl.width / 2 + PLAYER_RADIUS;
    const band = sl.orientation === 'h' ? Math.abs(y - sl.pos) - half : Math.abs(x - sl.pos) - half;
    // 아직 발사 전인 검격도 같은 자리에 위험이 예고되어 있다.
    best = Math.min(best, band);
  }
  for (const r of gk.rotors) {
    if (!r.danger) continue;
    const dx = x - r.cx;
    const dy = y - r.cy;
    const dist = Math.hypot(dx, dy);
    const centerSafeRadius = 28 + PLAYER_RADIUS;
    if (dist <= centerSafeRadius) {
      best = Math.min(best, 6);
      continue;
    }
    const arcRadius = r.outerR - r.armWidth / 2;
    const collisionRadius = PLAYER_RADIUS + r.armWidth / 2;
    if (dist > arcRadius + collisionRadius || dist < arcRadius - collisionRadius) {
      const ringGap = dist > arcRadius ? dist - (arcRadius + collisionRadius) : (arcRadius - collisionRadius) - dist;
      best = Math.min(best, ringGap);
      continue;
    }
    const angleToPlayer = Math.atan2(dy, dx);
    const { toothSweep, toothHalf } = rotorAngles(r);
    let nearest = Number.POSITIVE_INFINITY;
    for (let t = 0; t < r.teeth; t += 1) {
      let diff = angleToPlayer - (r.angle + t * toothSweep);
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const angularOffset = Math.max(0, Math.abs(diff) - toothHalf);
      const nearestX = arcRadius * Math.cos(angularOffset);
      const nearestY = arcRadius * Math.sin(angularOffset);
      nearest = Math.min(nearest, Math.hypot(dist - nearestX, nearestY) - collisionRadius);
    }
    best = Math.min(best, nearest);
  }
  return best;
}

function hitSources(gk: GearKnightState, x: number, y: number): string[] {
  const sources: string[] = [];
  // `gearKnightHitTest`가 방금 맞힌 기어의 hitCooldown을 60으로 올렸다. 그 값이 이번 프레임 피해의 출처다.
  if (gk.thrown.some((g) => g.hitCooldown >= 59 && Math.hypot(g.x - x, g.y - y) < g.r + PLAYER_RADIUS)) sources.push('thrown');
  const rotorOnly = structuredClone(gk);
  rotorOnly.thrown = [];
  rotorOnly.chainGears = [];
  rotorOnly.slashes = [];
  if (gearKnightHitTest(rotorOnly, x, y, PLAYER_RADIUS) > 0) sources.push('rotor');
  const chainOnly = structuredClone(gk);
  chainOnly.thrown = [];
  chainOnly.rotors = [];
  chainOnly.slashes = [];
  if (gearKnightHitTest(chainOnly, x, y, PLAYER_RADIUS) > 0) sources.push('chainGear');
  const slashOnly = structuredClone(gk);
  slashOnly.thrown = [];
  slashOnly.rotors = [];
  slashOnly.chainGears = [];
  if (gearKnightHitTest(slashOnly, x, y, PLAYER_RADIUS) > 0) sources.push('slash');
  return sources;
}

export interface StepOutput {
  record: GearFrameRecord;
  hit: GearHitRecord | null;
  events: string[];
}

/** 프레임 1회. 입력은 컴포넌트와 같은 단위 벡터(정규화 전). */
export function stepGearSim(sim: GearSim, input: { x: number; y: number }): StepOutput {
  const events: string[] = [];
  const invulnBefore = sim.player.invuln;

  // 1) maintainPatterns
  maintainPatterns(sim);

  // 2) stepGearKnight + hitTest
  const thrownBeforeStep = new Set(sim.gk.thrown);
  stepGearKnight(sim.gk, sim.difficulty, (event) => {
    events.push(event);
    if (event === 'chainEngage') {
      // stepGearKnight 안에서 이미 engaged가 켜진 뒤 콜백이 온다.
      const g = sim.gk.chainGears.find((gear) => gear.engaged && !gear.shotsFired);
      if (g) sim.chainEngages.push({ tick: sim.tick, x: g.x, y: g.y, shots: g.shots });
    }
  });
  const dmg = gearKnightHitTest(sim.gk, sim.player.x, sim.player.y, PLAYER_RADIUS);
  let hit: GearHitRecord | null = null;
  if (dmg > 0 && sim.player.hp > 0 && invulnBefore <= 0) {
    const sources = hitSources(sim.gk, sim.player.x, sim.player.y);
    const hpBefore = sim.player.hp;
    sim.player.hp = Math.max(0, sim.player.hp - dmg);
    sim.player.invuln = INVULN_FRAMES;
    sim.hits += 1;
    sim.hpLost += hpBefore - sim.player.hp;
    hit = {
      tick: sim.tick,
      cycle: sim.cycle,
      stage: sim.stage,
      damage: dmg,
      hpBefore,
      hpAfter: sim.player.hp,
      x: sim.player.x,
      y: sim.player.y,
      sources,
      safety: safetyAt(sim.gk, sim.player.x, sim.player.y, 60, false),
    };
  }

  // 3) 타이머
  sim.attackTimer -= 1;
  sim.patternTick += 1;
  sim.segmentTick += 1;

  // 검격 발사 시각·투척 회수·chain 탄환·회전기어 수명 수집
  collectSpawns(sim, thrownBeforeStep);

  // 4) 이동
  const len = Math.hypot(input.x, input.y);
  if (len > 0) {
    const strength = Math.min(1, len);
    const dx = (input.x / len) * PLAYER_SPEED * strength;
    const dy = (input.y / len) * PLAYER_SPEED * strength;
    sim.player.x = Math.min(ARENA.w - PLAYER_CLAMP, Math.max(PLAYER_CLAMP, sim.player.x + dx));
    sim.player.y = Math.min(ARENA.h - PLAYER_CLAMP, Math.max(PLAYER_CLAMP, sim.player.y + dy));
  }
  if (sim.player.invuln > 0) sim.player.invuln -= 1;

  sim.tick += 1;

  const chainBullets = sim.gk.thrown.filter((g) => g.r === CHAIN_BULLET_RADIUS).length;
  const record: GearFrameRecord = {
    tick: sim.tick,
    cycle: sim.cycle,
    stage: sim.stage,
    hp: sim.player.hp,
    invuln: sim.player.invuln,
    thrown: sim.gk.thrown.length,
    thrownGears: countThrownGears(sim.gk.thrown),
    chainBullets,
    chainActive: sim.gk.chainGears.filter((g) => g.active).length,
    rotors: sim.gk.rotors.length,
    liveSlashes: sim.gk.slashes.filter((s) => s.fired && s.residue > 0).length,
    safety: safetyAt(sim.gk, sim.player.x, sim.player.y, 60, false),
    playerX: sim.player.x,
    playerY: sim.player.y,
    attackTimer: sim.attackTimer,
    segmentTick: sim.segmentTick,
  };
  return { record, hit, events };
}

function collectSpawns(sim: GearSim, beforeThrown: Set<ThrownGear>): void {
  for (const sl of sim.gk.slashes) {
    if (!sim.seenSlashes.has(sl)) {
      sim.seenSlashes.add(sl);
    }
    if (sl.fired && sl.residue > 0) {
      const already = sim.slashFires.some((f) => f.tick === sim.tick && f.pos === sl.pos && f.echo === (sl.echo === true) && f.orientation === sl.orientation);
      if (!already && sl.residue === (sim.difficulty === 'easy' ? 30 : 45) - 0) {
        // 발사 프레임에서만 residue가 최대값과 같다(직후 감소).
        sim.slashFires.push({ tick: sim.tick, pos: sl.pos, orientation: sl.orientation, echo: sl.echo === true, width: sl.width });
      }
    }
  }
  for (const g of sim.gk.thrown) {
    if (g.r === CHAIN_BULLET_RADIUS && !beforeThrown.has(g)) sim.stats.chainShots += 1;
    if (!sim.seenThrown.has(g)) {
      sim.seenThrown.add(g);
    }
    if (g.returning && !sim.turnTicks.has(g)) {
      sim.turnTicks.set(g, { tick: sim.tick, x: g.x, y: g.y, maxDev: 0 });
      sim.gearTurns.push({ tick: sim.tick, x: g.x, y: g.y, curved: g.curveReturn === true });
    }
    const turn = sim.turnTicks.get(g);
    if (turn && g.returning) {
      // 회수 시작점 → 보스까지의 직선에서 옆으로 벗어난 최대 거리(px). 곡선 귀환의 S자 폭.
      const dx = g.originX - turn.x;
      const dy = g.originY - turn.y;
      const len = Math.hypot(dx, dy);
      if (len > 1) {
        const dev = Math.abs(dx * (g.y - turn.y) - dy * (g.x - turn.x)) / len;
        turn.maxDev = Math.max(turn.maxDev, dev);
      }
    }
  }
  // 회수 완료/화면 이탈한 기어 정리
  for (const [g, info] of sim.turnTicks) {
    if (!sim.gk.thrown.includes(g)) {
      const straight = Math.hypot(info.x - ARENA.w / 2, info.y - 110);
      const reached = Math.hypot(g.x - g.originX, g.y - g.originY) <= 24;
      sim.gearReturns.push({ turnTick: info.tick, endTick: sim.tick, straight, curved: g.curveReturn === true, reached, maxDev: info.maxDev });
      sim.turnTicks.delete(g);
    }
  }
  for (const r of sim.gk.rotors) {
    if (!sim.rotorIds.has(r)) {
      const id = sim.nextRotorId++;
      sim.rotorIds.set(r, id);
      sim.rotorLifetimes.push({ id, born: sim.tick, died: null });
    }
  }
  for (const [rotor, id] of sim.rotorIds) {
    if (!sim.gk.rotors.includes(rotor)) {
      const entry = sim.rotorLifetimes.find((x) => x.id === id);
      if (entry && entry.died === null) entry.died = sim.tick;
      sim.rotorIds.delete(rotor);
    }
  }
}

// ── 안전 경로 분석 ──────────────────────────────────────────────────────────
export interface CorridorFrame {
  tick: number;
  safeCells: number;
  reachableCells: number;
  /** 격자 위에서 가장 넓은 안전 영역(연결 성분)의 셀 수 */
  largestRegion: number;
  /** 플레이어가 지금 안전한가 */
  playerSafe: boolean;
}

export interface CorridorState {
  step: number;
  cols: number;
  rows: number;
  /** 각 셀의 최초 도달 시각(프레임). Infinity면 아직 도달 못 함 */
  arrival: Float64Array;
  frames: CorridorFrame[];
}

export function createCorridorState(step: number, start: { x: number; y: number }): CorridorState {
  const cols = Math.floor((ARENA.w - 2 * PLAYER_CLAMP) / step) + 1;
  const rows = Math.floor((ARENA.h - 2 * PLAYER_CLAMP) / step) + 1;
  const arrival = new Float64Array(cols * rows).fill(Number.POSITIVE_INFINITY);
  // 시작점이 격자에 없을 수 있으므로 가장 가까운 셀에 0을 준다.
  const ci = Math.round((start.x - PLAYER_CLAMP) / step);
  const cj = Math.round((start.y - PLAYER_CLAMP) / step);
  arrival[cj * cols + ci] = 0;
  return { step, cols, rows, arrival, frames: [] };
}

/**
 * 프레임별 안전 영역·도달 가능성.
 * - 격자 간격 `step`(기본 8px)로 `gearKnightHitTest`가 0인 셀을 안전 셀로 본다.
 * - 도달 시각은 8방향 이동 비용(거리/2.6f)으로 완화하며, 그 셀이 **그 시각에 안전할 때만** 갱신한다.
 *   따라서 이동 속도 2.6px/f를 넘는 순간이동은 표현되지 않는다.
 * - 이 분석은 격자 표본이며 연속 공간의 증명이 아니다.
 */
export function analyzeCorridor(gk: GearKnightState, corridor: CorridorState, tick: number): CorridorFrame {
  const { step, cols, rows } = corridor;
  const safe = new Uint8Array(cols * rows);
  let safeCells = 0;
  for (let j = 0; j < rows; j += 1) {
    for (let i = 0; i < cols; i += 1) {
      const x = PLAYER_CLAMP + i * step;
      const y = PLAYER_CLAMP + j * step;
      if (gearKnightHitTest(gk, x, y, PLAYER_RADIUS) === 0) {
        safe[j * cols + i] = 1;
        safeCells += 1;
      }
    }
  }
  // 도달 시각 완화(전방 1스텝). 안전 셀만 갱신한다.
  const next = corridor.arrival.slice();
  for (let j = 0; j < rows; j += 1) {
    for (let i = 0; i < cols; i += 1) {
      if (!safe[j * cols + i]) continue;
      let best = next[j * cols + i];
      for (let dj = -1; dj <= 1; dj += 1) {
        for (let di = -1; di <= 1; di += 1) {
          if (di === 0 && dj === 0) continue;
          const ni = i + di;
          const nj = j + dj;
          if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue;
          const prev = corridor.arrival[nj * cols + ni];
          if (!Number.isFinite(prev)) continue;
          const cost = (Math.hypot(di, dj) * step) / PLAYER_SPEED;
          best = Math.min(best, prev + cost);
        }
      }
      if (best <= tick) next[j * cols + i] = Math.min(next[j * cols + i], best);
    }
  }
  corridor.arrival = next;
  let reachable = 0;
  for (let k = 0; k < next.length; k += 1) if (Number.isFinite(next[k])) reachable += 1;
  // 가장 넓은 연결 성분(안전 셀 4방향)
  const seen = new Uint8Array(cols * rows);
  let largest = 0;
  for (let k = 0; k < safe.length; k += 1) {
    if (!safe[k] || seen[k]) continue;
    let size = 0;
    const stack = [k];
    seen[k] = 1;
    while (stack.length) {
      const cur = stack.pop() as number;
      size += 1;
      const ci = cur % cols;
      const cj = (cur - ci) / cols;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const ni = ci + di;
        const nj = cj + dj;
        if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue;
        const nk = nj * cols + ni;
        if (safe[nk] && !seen[nk]) {
          seen[nk] = 1;
          stack.push(nk);
        }
      }
    }
    largest = Math.max(largest, size);
  }
  const frame: CorridorFrame = { tick, safeCells, reachableCells: reachable, largestRegion: largest, playerSafe: false };
  corridor.frames.push(frame);
  return frame;
}

/** 플레이어 좌표가 안전한지(코리도 프레임 표시용). */
export function markPlayerSafe(gk: GearKnightState, px: number, py: number, corridor: CorridorState): void {
  const frame = corridor.frames[corridor.frames.length - 1];
  if (frame) frame.playerSafe = gearKnightHitTest(gk, px, py, PLAYER_RADIUS) === 0;
  const ci = Math.round((px - PLAYER_CLAMP) / corridor.step);
  const cj = Math.round((py - PLAYER_CLAMP) / corridor.step);
  if (ci >= 0 && cj >= 0 && ci < corridor.cols && cj < corridor.rows) {
    const k = cj * corridor.cols + ci;
    corridor.arrival[k] = Math.min(corridor.arrival[k], corridor.frames.length - 1);
  }
}

// ── 회피 에이전트 ───────────────────────────────────────────────────────────
export type GearAgentKind = 'lookahead' | 'greedy' | 'idle';

export interface GearAgentConfig {
  kind: GearAgentKind;
  horizon: number;
  beam: number;
  cap: number;
}

export const DEFAULT_GEAR_AGENT: GearAgentConfig = { kind: 'lookahead', horizon: 20, beam: 14, cap: 40 };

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

interface BeamNode {
  x: number;
  y: number;
  first: [number, number];
  minSafety: number;
  score: number;
  root: boolean;
}

/**
 * 다음 프레임 입력 선택.
 * - 시드를 되돌려 클론에서 엔진을 K프레임 전개하고(실제 `stepGearKnight`),
 *   빔 탐색으로 가장 여유가 큰 경로의 첫 입력을 고른다.
 * - 패턴 발동(랜덤)은 전개 중에도 일어나지만, 되돌린 난수 덕분에 실제 프레임과
 *   같은 수열을 쓴다.
 */
export function chooseInput(sim: GearSim, cfg: GearAgentConfig = DEFAULT_GEAR_AGENT): { x: number; y: number } {
  if (cfg.kind === 'idle') return { x: 0, y: 0 };
  const horizon = cfg.kind === 'greedy' ? 1 : Math.max(1, cfg.horizon);
  const saved = randomState();
  const probe = cloneSim(sim);
  let beam: BeamNode[] = [{ x: sim.player.x, y: sim.player.y, first: [0, 0], minSafety: Number.POSITIVE_INFINITY, score: 0, root: true }];
  try {
    for (let k = 0; k < horizon; k += 1) {
      stepGearSim(probe, { x: 0, y: 0 });
      const next: BeamNode[] = [];
      for (const node of beam) {
        // 이 프레임 판정은 이동 전 좌표 기준(컴포넌트와 같은 순서)
        const here = safetyAt(probe.gk, node.x, node.y, cfg.cap);
        const harm = Math.min(here, cfg.cap);
        const minSafety = Math.min(node.minSafety, harm);
        for (const [dx, dy] of DIRS) {
          const nx = Math.min(ARENA.w - PLAYER_CLAMP, Math.max(PLAYER_CLAMP, node.x + dx * PLAYER_SPEED));
          const ny = Math.min(ARENA.h - PLAYER_CLAMP, Math.max(PLAYER_CLAMP, node.y + dy * PLAYER_SPEED));
          const predicted = Math.min(safetyAt(probe.gk, nx, ny, cfg.cap), cfg.cap) * 0.9;
          next.push({
            x: nx,
            y: ny,
            first: node.root ? [dx, dy] : node.first,
            minSafety: Math.min(minSafety, predicted),
            score: 0,
            root: false,
          });
        }
      }
      for (const node of next) {
        const bottomBias = (node.y - ARENA.h / 2) * 0.004;
        node.score = node.minSafety * 10 + bottomBias;
      }
      next.sort((a, b) => b.score - a.score);
      beam = next.slice(0, Math.max(1, cfg.beam));
      if (beam.length === 0) break;
    }
  } finally {
    restoreRandom(saved);
  }
  let best = beam[0];
  for (const node of beam) {
    if (node.score > best.score) best = node;
  }
  return { x: best.first[0], y: best.first[1] };
}

// ── 케이스 실행 ─────────────────────────────────────────────────────────────
export interface GearCaseResult {
  cycle: number;
  stage: number;
  seed: number;
  sequence: GearAttackKind[];
  mods: GearMods;
  attackDuration: number;
  throwInterval: number;
  enhancedSlash: boolean;
  stats: SpawnStat;
  frames: number;
  hp: number;
  hpLost: number;
  hits: GearHitRecord[];
  frames_records: GearFrameRecord[];
  slashFires: GearSim['slashFires'];
  gearReturns: GearSim['gearReturns'];
  chainEngages: GearSim['chainEngages'];
  rotorLifetimes: GearSim['rotorLifetimes'];
  frameEvents: GearFrameEvent[];
  maxThrown: number;
  maxThrownTick: number;
  /** 최대 동시 실제 투척 기어 수(톱니 탄환 제외) */
  maxThrownGears: number;
  maxThrownGearsTick: number;
  maxChainBullets: number;
  maxChainActive: number;
  maxRotors: number;
  maxLiveSlashes: number;
  maxLiveSlashesTick: number;
  minSafety: number;
  minSafetyTick: number;
  /** 투척 기어끼리 겹친(중심 거리 < r1+r2) 최대 동시 쌍 수와 그 tick */
  maxOverlapPairs: number;
  maxOverlapTick: number;
  corridor: CorridorFrame[] | null;
  finished: 'window-end' | 'defeat';
  /** 투척 웨이브별 정밀 기록(twinThrow room 추적) */
  throwWaves: ThrowWaveRecord[];
  /** 시인성 표본(`opts.visibility`가 참일 때만). 밀집 프레임의 기하 지표 + 최밀집 프레임 래스터. */
  density: CaseDensity | null;
}

/** 밀집 프레임 1개의 기하 지표. */
export interface DensityFrame extends DenseMetrics {
  tick: number;
  /** 화면에 남은 실제 투척 기어 수(톱니 탄환 제외) */
  thrownGears: number;
  /** 톱니 탄환 수 */
  chainBullets: number;
}

/** 한 케이스의 시인성 표본. */
export interface CaseDensity {
  /** 개체 수가 `visibilityMinObjects` 이상인 프레임만(모든 기어 개체) */
  frames: DensityFrame[];
  /** 투척 기어만 센 프레임(톱니 탄환 제외). `thrownGears >= visibilityMinObjects` */
  thrownFrames: DensityFrame[];
  /** 투척 기어가 가장 많았던 프레임(동률이면 개체 수가 많은 쪽)의 배치와 래스터 요약 */
  peak: {
    tick: number;
    /** 그 프레임의 기록된 투척 기어 수(보스 앞 생성분 포함) */
    thrownGears: number;
    /** 보스 앞 80px을 뺀 "경기장 위" 투척 기어 수(시인성 기준) */
    onFieldThrown: number;
    metrics: DenseMetrics;
    raster: Omit<RasterResult, 'grid'>;
    /** 투척 기어만의 지표·래스터(수정 전 "17개 밀집" 비교 기준) */
    thrownMetrics: DenseMetrics;
    thrownRaster: Omit<RasterResult, 'grid'>;
    objects: VisibilityGear[];
  } | null;
}

export function runGearCase(opts: GearCaseOptions, agent: GearAgentConfig = DEFAULT_GEAR_AGENT): GearCaseResult {
  seedRandom(opts.seed);
  // 게임 코드(`gearKnight.ts`)의 `rand()`가 시드 수열을 쓰도록 실행 동안 교체한다.
  const restore = installSeededRandom();
  try {
    return runGearCaseInner(opts, agent);
  } finally {
    restore();
  }
}

function runGearCaseInner(opts: GearCaseOptions, agent: GearAgentConfig): GearCaseResult {
  const sim = createGearSim(opts);
  startGearStage(sim);
  const corridor = opts.corridor ? createCorridorState(opts.corridorStep ?? 8, { x: sim.player.x, y: sim.player.y }) : null;
  const records: GearFrameRecord[] = [];
  const hits: GearHitRecord[] = [];
  let maxThrown = 0;
  let maxThrownTick = -1;
  let maxThrownGears = 0;
  let maxThrownGearsTick = -1;
  let maxChainBullets = 0;
  let maxChainActive = 0;
  let maxRotors = 0;
  let maxLiveSlashes = 0;
  let maxLiveSlashesTick = -1;
  let minSafety = Number.POSITIVE_INFINITY;
  let minSafetyTick = -1;
  let maxOverlapPairs = 0;
  let maxOverlapTick = -1;
  let finished: GearCaseResult['finished'] = 'window-end';
  let frames = 0;
  const densityFrames: DensityFrame[] = [];
  const thrownDensityFrames: DensityFrame[] = [];
  let peakObjects: VisibilityGear[] = [];
  let peakTick = -1;
  let peakThrown = -1;
  let peakOnField = -1;
  let peakCount = -1;
  const visibilityMinObjects = opts.visibilityMinObjects ?? 10;
  // 보스 앞에서 방금 태어나거나 회수되는 기어는 정상적으로 한 점에 겹친다.
  // 기존 `maxOverlapPairs`와 같은 규칙(보스 주변 80px 제외)을 시인성 표본에도 쓴다.
  const BOSS_X = ARENA.w / 2;
  const BOSS_Y = 110;

  while (sim.attackTimer > 0 && sim.player.hp > 0) {
    const input = chooseInput(sim, agent);
    const out = stepGearSim(sim, input);
    frames += 1;
    records.push(out.record);
    if (out.hit) hits.push(out.hit);
    if (out.record.thrown > maxThrown) {
      maxThrown = out.record.thrown;
      maxThrownTick = out.record.tick;
    }
    if (out.record.thrownGears > maxThrownGears) {
      maxThrownGears = out.record.thrownGears;
      maxThrownGearsTick = out.record.tick;
    }
    maxChainBullets = Math.max(maxChainBullets, out.record.chainBullets);
    maxChainActive = Math.max(maxChainActive, out.record.chainActive);
    maxRotors = Math.max(maxRotors, out.record.rotors);
    if (out.record.liveSlashes > maxLiveSlashes) {
      maxLiveSlashes = out.record.liveSlashes;
      maxLiveSlashesTick = out.record.tick;
    }
    if (out.record.safety < minSafety) {
      minSafety = out.record.safety;
      minSafetyTick = out.record.tick;
    }
    if (opts.visibility) {
      // 화면에 그려지는 기어 = 투척 기어(r=12) + 톱니 탄환(r=9). 둘 다 `drawThrownGear`로 그려진다.
      const objs: VisibilityGear[] = sim.gk.thrown
        .filter((g) => Math.hypot(g.x - BOSS_X, g.y - BOSS_Y) > 80)
        .map((g) => ({ x: g.x, y: g.y, r: g.r }));
      const thrownObjs = objs.filter((g) => g.r !== CHAIN_BULLET_RADIUS);
      if (objs.length >= visibilityMinObjects) {
        densityFrames.push({
          tick: out.record.tick,
          thrownGears: out.record.thrownGears,
          chainBullets: out.record.chainBullets,
          ...denseMetrics(objs),
        });
      }
      if (thrownObjs.length >= visibilityMinObjects) {
        thrownDensityFrames.push({
          tick: out.record.tick,
          thrownGears: out.record.thrownGears,
          chainBullets: out.record.chainBullets,
          ...denseMetrics(thrownObjs),
        });
      }
      // "가장 밀집한 프레임" = 경기장 위(보스 앞 80px 제외) 투척 기어가 가장 많은 프레임.
      // 동률이면 전체 개체 수가 많은 쪽. 보스 앞 생성분만 많은 프레임은 대표로 삼지 않는다.
      if (thrownObjs.length > peakOnField
        || (thrownObjs.length === peakOnField && objs.length > peakCount)) {
        peakOnField = thrownObjs.length;
        peakThrown = out.record.thrownGears;
        peakCount = objs.length;
        peakTick = out.record.tick;
        peakObjects = objs;
      }
    }
    // 겹침: 같은 웨이브로 보스 위치에서 함께 태어난 기어는 초기 몇 프레임 항상 겹친다.
    // 회수하는 기어가 보스로 모이는 것도 정상 동작이므로, 보스 주변 80px 안의 쌍은 제외하고
    // 경기장 안에서 두 기어가 붙어 다니는 경우(age>8)만 센다.
    const gears = sim.gk.thrown.filter((g) => g.r !== CHAIN_BULLET_RADIUS && g.age > 8
      && Math.hypot(g.x - ARENA.w / 2, g.y - 110) > 80);
    let pairs = 0;
    for (let i = 0; i < gears.length; i += 1) {
      for (let j = i + 1; j < gears.length; j += 1) {
        if (Math.hypot(gears[i].x - gears[j].x, gears[i].y - gears[j].y) < gears[i].r + gears[j].r) pairs += 1;
      }
    }
    if (pairs > maxOverlapPairs) {
      maxOverlapPairs = pairs;
      maxOverlapTick = out.record.tick;
    }
    if (corridor) {
      analyzeCorridor(sim.gk, corridor, frames);
      markPlayerSafe(sim.gk, sim.player.x, sim.player.y, corridor);
      corridor.frames[corridor.frames.length - 1].playerSafe = gearKnightHitTest(sim.gk, sim.player.x, sim.player.y, PLAYER_RADIUS) === 0;
    }
    if (sim.player.hp <= 0) {
      finished = 'defeat';
      break;
    }
  }

  return {
    cycle: opts.cycle,
    stage: opts.stage,
    seed: opts.seed,
    sequence: sim.sequence,
    mods: sim.mods,
    attackDuration: sim.attackDuration,
    throwInterval: sim.throwInterval,
    enhancedSlash: sim.enhancedSlash,
    stats: sim.stats,
    frames,
    hp: sim.player.hp,
    hpLost: sim.hpLost,
    hits,
    frames_records: records,
    slashFires: sim.slashFires,
    gearReturns: sim.gearReturns,
    chainEngages: sim.chainEngages,
    rotorLifetimes: sim.rotorLifetimes,
    frameEvents: sim.frameEvents,
    maxThrown,
    maxThrownTick,
    maxThrownGears,
    maxThrownGearsTick,
    maxChainBullets,
    maxChainActive,
    maxRotors,
    maxLiveSlashes,
    maxLiveSlashesTick,
    minSafety,
    minSafetyTick,
    maxOverlapPairs,
    maxOverlapTick,
    corridor: corridor ? corridor.frames : null,
    finished,
    throwWaves: sim.throwWaves,
    density: opts.visibility
      ? {
        frames: densityFrames,
        thrownFrames: thrownDensityFrames,
        peak: peakObjects.length > 0
          ? (() => {
            const metrics = denseMetrics(peakObjects);
            const raster = rasterizeGears(peakObjects, 2);
            const thrownObjects = peakObjects.filter((g) => g.r !== CHAIN_BULLET_RADIUS);
            const thrownMetrics = denseMetrics(thrownObjects);
            const thrownRaster = rasterizeGears(thrownObjects, 2);
            const { grid: _grid, ...rest } = raster;
            const { grid: _tgrid, ...thrownRest } = thrownRaster;
            return {
              tick: peakTick,
              thrownGears: peakThrown,
              onFieldThrown: peakOnField,
              metrics,
              raster: rest,
              thrownMetrics,
              thrownRaster: thrownRest,
              objects: peakObjects,
            };
          })()
          : null,
      }
      : null,
  };
}

/** 표 기준 정적 요약(시뮬레이션 없이 표·구성만). */
export interface GearPlanRow {
  cycle: number;
  stage: number;
  sequence: GearAttackKind[];
  mods: GearMods;
  attackDuration: number;
  throwInterval: number;
  enhancedSlash: boolean;
}

export function planRow(cycle: number, stage: number): GearPlanRow {
  const sequence = endlessSequence(stage, cycle);
  const row = endlessCycleRow(cycle);
  return {
    cycle,
    stage,
    sequence,
    mods: endlessMods(cycle, sequence),
    attackDuration: row.attackDuration,
    throwInterval: row.throwInterval,
    enhancedSlash: row.enhancedSlash && sequence.includes('slash'),
  };
}
