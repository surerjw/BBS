import type { Difficulty } from './types';
import { ARENA } from './types';

const TAU = Math.PI * 2;
const rand = (a: number, b: number) => a + Math.random() * (b - a);

export type GearAttackKind = 'throw' | 'rotor' | 'slash' | 'chain';

/**
 * 톱니(chain) 패턴이 발사하는 탄환의 반지름.
 *
 * 톱니 탄환은 일반 투척 기어(반지름 12)와 **같은 `state.thrown` 배열**에 쌓인다.
 * 두 패턴은 생성·이동·충돌·피해 경로가 다르므로, 투척 상한(SOFT_CAP)을 셀 때는
 * 반드시 이 값으로 걸러 실제 투척 기어만 세야 한다(Beta 4.2.7).
 */
export const CHAIN_BULLET_RADIUS = 9;
export type PracticeTier = 'basic' | 'enhanced';

/**
 * 검격 웨이브 사이 최소 간격(px). **모든 난이도에 적용되는 보편 규칙이 아니다.**
 *
 * 판정 반폭은 `width/2 + 플레이어 반지름(7)`이고 폭은 난이도별로 다르다
 * (쉬움 63 → 반폭 38.5, 보통 49 → 31.5, 어려움·불가능 39 → 26.5).
 * 65px는 **어려움·불가능 폭(26.5)에서 도출한 값**이라, 그 두 난이도에서만 위험 대역 사이에
 * 12px 빈 구간이 남는다. 보통은 최소 틈 2px, 쉬움은 이론상 최대 12px 겹친다.
 *
 * 실제 배치는 65px를 **하한**으로만 쓰고 창(300px)을 나눠 배치하므로 중심 간격이 더 넓다
 * (20,000회 감사 평균: 쉬움 104.5 · 보통 86.2 · 어려움 75.5). 겹침이 생기는 쉬움도
 * 웨이브가 2개뿐이어서 조준 창 안 빈 틈 중앙값 35px·위험 점유율 42%로 회피 공간이 남는다
 * (`docs/GEAR_SLASH_GAP_AUDIT.md`). 난이도별 파라미터화는 사람 플레이 후에 판단한다.
 *
 * 강화(3연격) 검격은 폭이 33으로 좁아 같은 여유를 더 넓게 두려고 85px를 쓴다.
 */
export const SLASH_WAVE_MIN_GAP = 65;
export const SLASH_WAVE_ENHANCED_MIN_GAP = 85;
/**
 * 수직(플레이어 조준) 검격의 조준 창 폭(px). 예전 코드가 `playerX ± 150`으로 쓰던 폭과 같다.
 * 창 폭 자체는 유지하고 그 **안에서** 구간을 나눠 최소 간격을 보장한다.
 */
export const SLASH_AIM_SPAN = 300;

/** 사운드 트리거용 구조물 이벤트. 게임 로직에는 영향을 주지 않는다. */
export type GearKnightEvent = 'gearReturn' | 'slashFire' | 'chainEngage';

/**
 * 불가능 난이도·무한모드에서만 쓰는 추가 압박 값.
 * 기본값(빈 객체)이면 기존 쉬움/보통/어려움 동작이 그대로 유지된다.
 */
export interface GearMods {
  /** 추가 회전기어 수 */
  extraRotors?: number;
  /** 기어 던지기 한 번에 던지는 기어 수 */
  extraThrows?: number;
  /** 기어 던지기 수를 이 값으로 고정 (회전기어와 겹칠 때 사용) */
  forceThrows?: number;
  /** 추가 기어 톱니 수 */
  extraChain?: number;
  /** 기어 톱니 하나가 발사하는 탄환 수 */
  extraChainShots?: number;
  /** 추가 검격 파도 수 */
  extraSlashWaves?: number;
  /** 회전 속도 배율 */
  rotorSpinScale?: number;
  /** 안전 통로 각도(도). 다른 패턴과 겹칠 때 넓힌다 */
  rotorGapDeg?: number;
  /** 투척·회전 이동 속도 배율 */
  speedScale?: number;
  /** 회전기어가 오른쪽에서 왼쪽으로 훑고 지나간다(역방향). 그리기·판정 모두 같은 값을 쓴다. */
  rotorReverse?: boolean;
  /** 회전기어의 회전 방향을 모두 같은 방향으로 돌린다 */
  rotorSpinReverse?: boolean;
  /** 투척 기어를 좌우 두 갈래로 나눠 교차시킨다 */
  twinThrow?: boolean;
  /** 같은 위치에서 검격이 한 번 더 발사된다 */
  slashEcho?: boolean;
  /** 귀환 궤도가 S자로 휜다 */
  curvedReturn?: boolean;
}

export interface ThrownGear {
  x: number;
  y: number;
  originX: number;
  originY: number;
  vx: number;
  vy: number;
  r: number;
  spin: number;
  spinSpeed: number;
  // travel outward for `outFrames`, then either return to the boss or stop
  outFrames: number;
  age: number;
  returning: boolean;
  hitCooldown: number;
  // once returning, the fixed return angle (set when the turn begins)
  returnAngle?: number;
  // returning gears drift sideways on the way back (무한모드 변형)
  curveReturn?: boolean;
}

export interface Rotor {
  cx: number;
  cy: number;
  vx: number;
  outerR: number;
  teeth: number;
  angle: number;
  spinSpeed: number;
  /**
   * 안전 통로의 **전체 폭**(도). 이빨 하나의 각도 주기에서 이 값만큼이 통로다.
   * 그리기(`drawRotor` wedge)와 충돌 판정(`gearKnightHitTest`)이 같은 값을 같은 의미로 쓴다.
   * (예전에는 이 값을 통로의 절반으로 계산해 그려진 통로가 설정값의 절반이었다 — CMD-20261211-005)
   */
  gapDeg: number;
  armWidth: number;
  danger: boolean;
}

export interface SlashAttack {
  orientation: 'h' | 'v';
  pos: number;
  width: number;
  // countdown to impact
  windup: number;
  // lingering residual after the swing
  residue: number;
  fired: boolean;
  slashSign: 1 | -1; // which half of the blade sweep reads as the sword arc
  /** 같은 자리에서 두 번째로 발사되는 검격(무한모드 검격 2연타) */
  echo?: boolean;
}

export interface ChainGear {
  x: number;
  y: number;
  vx: number;
  r: number;
  angle: number;
  spinSpeed: number;
  // bullets fired outward when this gear engages
  engaged: boolean;
  shotsFired: boolean;
  engageAt: number; // frame countdown before this gear engages
  shots: number;
  active: boolean;
}

export interface GearKnightState {
  attackKind: GearAttackKind;
  rotors: Rotor[];
  thrown: ThrownGear[];
  slashes: SlashAttack[];
  chainGears: ChainGear[];
  chainIndex: number;
}

export function createGearKnightState(): GearKnightState {
  return { attackKind: 'throw', rotors: [], thrown: [], slashes: [], chainGears: [], chainIndex: 0 };
}

/** Number of simultaneous rotors for the rotating-gear pattern. */
function rotorCount(difficulty: Difficulty, stage: number, extra = 0): number {
  const base = difficulty === 'easy'
    ? 1
    : difficulty === 'normal'
      ? (stage >= 3 ? 2 : 1)
      // 불가능의 회전기어는 다른 패턴과 겹치는 경우가 많아 한 개만 내보내
      // 안전 통로를 읽을 여지를 남긴다.
      : difficulty === 'impossible'
        ? 1
        : (stage >= 3 ? 3 : 2); // hard
  return Math.min(3, base + extra);
}

/**
 * 검격 웨이브 위치 배치.
 *
 * 최소 간격을 **보장**하면서 배치가 지나치게 규칙적이지 않도록, 조준 창을 `waves + 1`개의
 * 가변 구간(앞 여백 + 웨이브 사이 + 뒤 여백)으로 나누고 각 웨이브를 자기 구간 안에서 무작위로 고른다.
 * 다음 구간은 항상 `pos + minGap`에서 시작하므로 이웃 웨이브 사이 간격은 `minGap` 이상이다.
 *
 * - 수평 검격: `[90, ARENA.h - 90]` 전체 높이를 나눈다(예전처럼 y를 고르게 퍼뜨린다).
 * - 수직 검격: 플레이어를 조준하는 `SLASH_AIM_SPAN`(300px) 창을 쓴다. 창 중심은 플레이어 x를 따르되
 *   (`[210, 270]`으로 제한), 플레이어가 벽 쪽이어도 창 폭이 줄지 않아 간격 규칙이 깨지지 않는다.
 * - 표에 있는 최대 웨이브 수(4)는 창 폭 300 · 간격 65(필요 195) 안에 항상 들어간다.
 *   들어가지 않는 조합이 생기면(현재 표에 없음) 간격을 창 폭에 맞춰 균등하게 줄인다.
 *
 * 이 함수는 위치만 정한다. 판정·폭·발사 순서(오름차순 `36 + 12i`)·예고 시간은 호출부 그대로다.
 */
export function planSlashPositions(waves: number, vertical: boolean, playerX: number, minGap: number): number[] {
  const minPos = vertical ? 60 : 90;
  const maxPos = vertical ? ARENA.w - 60 : ARENA.h - 90;
  const count = Math.max(1, Math.round(waves));
  let lo = minPos;
  let hi = maxPos;
  if (vertical) {
    // 최소 간격을 담을 수 있는 창 폭을 먼저 보장하고, 그 창을 플레이어 쪽에 붙인다.
    const span = Math.min(maxPos - minPos, Math.max(SLASH_AIM_SPAN, (count - 1) * minGap));
    const center = Math.min(maxPos - span / 2, Math.max(minPos + span / 2, playerX));
    lo = center - span / 2;
    hi = center + span / 2;
  }
  const span = hi - lo;
  if (count === 1) return [Math.min(hi, Math.max(lo, vertical ? playerX : (lo + hi) / 2))];
  const fitGap = Math.min(minGap, span / (count - 1));
  const slack = Math.max(0, span - (count - 1) * fitGap);
  // 여유분을 count + 1조각(앞 여백 + 웨이브 사이 + 뒤 여백)으로 나눈다.
  // 균등 셀에 고정 지터만 더하면 위치 편차가 10px 안쪽으로 줄어 배치가 외워지므로,
  // 조각 폭을 **균등 심플렉스**로 뽑아 간격 패턴 자체를 판마다 바꿨다.
  const weights: number[] = [];
  let weightSum = 0;
  for (let i = 0; i <= count; i++) {
    const w = Math.random();
    weights.push(w);
    weightSum += w;
  }
  const divisor = weightSum > 0 ? weightSum : count + 1;
  const positions: number[] = [];
  let cursor = lo;
  for (let i = 0; i < count; i++) {
    const segmentWidth = (weights[i] / divisor) * slack;
    positions.push(cursor + Math.random() * segmentWidth);
    cursor = positions[i] + fitGap;
  }
  return positions.sort((a, b) => a - b);
}

export function startGearAttack(
  state: GearKnightState,
  kind: GearAttackKind,
  difficulty: Difficulty,
  stage: number,
  playerX: number,
  enhanced = false,
  slashOrientation?: 'h' | 'v',
  mods: GearMods = {},
): void {
  state.attackKind = kind;

  if (kind === 'rotor') {
    const n = rotorCount(difficulty, stage, mods.extraRotors ?? 0);
    const reverse = mods.rotorReverse === true;
    for (let i = 0; i < n; i++) {
      // Rotors settle at fixed anchor points so the safe corridors are learnable.
      // 기본은 왼쪽에서 오른쪽으로, 역방향 변형은 오른쪽에서 왼쪽으로 훑고 지나간다.
      // Staggered starts prevent sudden overlapping spawns on the player.
      const lanes = [ARENA.h * 0.32, ARENA.h * 0.68, ARENA.h * 0.5];
      const outerR = difficulty === 'easy' ? 112 : difficulty === 'normal' ? 124 : 136;
      // Slower sweep gives the player time to read the moving safe gaps.
      const baseSpeed = difficulty === 'easy' ? 2.0 : difficulty === 'normal' ? 2.3 : difficulty === 'impossible' ? 2.21 : 2.6;
      const speed = baseSpeed * (mods.speedScale ?? 1);
      const spinBase = difficulty === 'easy' ? 0.0012 : difficulty === 'normal' ? 0.0016 : difficulty === 'impossible' ? 0.0016 : 0.0020;
      const spinDirection = mods.rotorSpinReverse ? -1 : (i % 2 === 0 ? 1 : -1);
      state.rotors.push({
        cx: reverse ? ARENA.w + outerR + 28 + i * 145 : -outerR - 28 - i * 145,
        cy: lanes[i % lanes.length],
        vx: reverse ? -speed : speed,
        outerR,
        teeth: difficulty === 'easy' ? 4 : difficulty === 'normal' ? 5 : 6,
        angle: rand(0, TAU),
        // Slower rotation leaves enough time to read the safe gaps, especially when patterns overlap.
        // 불가능에서는 회전·이동을 조금 늦추고 안전 통로를 넓혀 다른 패턴과 겹쳐도 피할 수 있게 한다.
        spinSpeed: spinBase * (mods.rotorSpinScale ?? 1) * spinDirection,
        // 전체 통로 폭(도). 6이빨은 이빨 주기 60°라 60 미만이어야 이빨이 남는다.
        gapDeg: mods.rotorGapDeg ?? (difficulty === 'easy' ? 60 : difficulty === 'normal' ? 50 : difficulty === 'impossible' ? 45 : 39),
        armWidth: difficulty === 'easy' ? 22 : difficulty === 'normal' ? 24 : 26,
        danger: true,
      });
    }
  }

  if (kind === 'slash') {
    // 기본형은 기존 단일 방향의 연속 검격을 유지한다.
    // 강화형은 같은 방향의 3연격 후, 일정 간격을 두고 수직 방향 3연격을 추가한다.
    const waves = (enhanced ? 3 : difficulty === 'easy' ? 2 : difficulty === 'normal' ? 3 : 4) + (mods.extraSlashWaves ?? 0);
    const vertical = slashOrientation ? slashOrientation === 'v' : Math.random() < 0.5;
    const minGap = enhanced ? SLASH_WAVE_ENHANCED_MIN_GAP : SLASH_WAVE_MIN_GAP;
    // 예전에는 후보를 12번 뽑아 65px 간격을 확인하고, 모두 실패하면 마지막 후보를 그대로 썼다.
    // 그래서 절반 이상의 판에서 대역이 겹쳤다(수직은 플레이어가 벽 쪽일 때 85%).
    // 이제는 조준 창을 **최소 간격을 담을 수 있는 구간들로 나눠** 웨이브를 하나씩 배치한다.
    const positions = planSlashPositions(waves, vertical, playerX, minGap);
    const slashAttacks: SlashAttack[] = [];
    for (let i = 0; i < positions.length; i++) {
      const pos = positions[i];
      slashAttacks.push({
        orientation: vertical ? 'v' : 'h',
        pos,
        // 표시 띠 두께 = 판정 폭. 판정은 `width/2 + 플레이어 반지름`을 쓰므로
        // 띠 폭에서 7px를 빼 체감 판정 증가를 +3.5px로 묶었다(CMD-20261211-004).
        width: enhanced ? 33 : difficulty === 'easy' ? 63 : difficulty === 'normal' ? 49 : 39,
        windup: 24,
        residue: 40,
        fired: false,
        slashSign: 1,
      });
    }
    slashAttacks.sort((a, b) => a.pos - b.pos);
    slashAttacks.forEach((slash, index) => {
      slash.windup = 36 + index * 12;
      state.slashes.push(slash);
    });
    if (mods.slashEcho) {
      // 검격 2연타: 같은 자리에서 0.9초 뒤 한 번 더 발라온다.
      // 경고선이 계속 남아 있으므로 "두 번 온다"를 보고 피할 수 있다.
      for (const slash of slashAttacks) {
        state.slashes.push({ ...slash, windup: slash.windup + 54, fired: false, residue: 40, echo: true });
      }
    }
  }

  if (kind === 'chain') {
    // One gear engages at a time; each engagement fires bullets outward and
    // passes the "spin" to the next gear, whose position the player can read.
    const count = (difficulty === 'easy' ? 3 : difficulty === 'normal' ? 4 : 4) + (mods.extraChain ?? 0);
    // Gears travel across the arena in staggered lanes, engaging in sequence.
    const chainSpeed = (difficulty === 'easy' ? 3.5 : difficulty === 'normal' ? 4.4 : difficulty === 'impossible' ? 5.0 : 5.5) * (mods.speedScale ?? 1);
    for (let i = 0; i < count; i++) {
      const a = rand(0, TAU);
      state.chainGears.push({
        x: -30 + i * 95,
        y: 70 + (i % 3) * 165,
        vx: chainSpeed,
        r: 24,
        angle: a,
        spinSpeed: 0.05,
        engaged: false,
        shotsFired: false,
        engageAt: 18 + i * 18,
        shots: (difficulty === 'easy' ? 4 : difficulty === 'normal' ? 5 : 5) + (mods.extraChainShots ?? 0),
        active: true,
      });
    }
  }
}

/**
 * `state.thrown` 안에서 **실제 투척 기어**의 수를 센다(톱니 탄환 제외).
 * `spawnThrowWave`의 SOFT_CAP 판정과 계측 도구가 같은 기준을 쓰도록 export한다.
 */
export function countThrownGears(thrown: readonly ThrownGear[]): number {
  let count = 0;
  for (const g of thrown) {
    if (g.r !== CHAIN_BULLET_RADIUS) count += 1;
  }
  return count;
}

/**
 * `twinThrow`(2방향 교차 투척)의 좌/우 생성 수.
 *
 * 기존 규칙은 `perSide = max(2, min(3, ceil(n/2)))`로 좌우에 **같은 수**를 무조건 뿌려서,
 * `room`(SOFT_CAP 여유)이 1~5일 때 상한을 넘겼다(최대 17~19개). 이제는 좌우 합계를 `room` 이하로
 * 자르고, 남는 한 개는 플레이어가 있는 쪽에 준다(`room 1`이면 그 쪽 한 방향만).
 * 반환값은 항상 `left + right <= room`이고 `left + right <= 6`이다.
 */
export function planTwinThrowWave(room: number, n: number, playerOnRight: boolean): { left: number; right: number; total: number } {
  const wantPerSide = Math.max(2, Math.min(3, Math.ceil(n / 2)));
  const total = Math.max(0, Math.min(room, wantPerSide * 2));
  const left = Math.floor(total / 2);
  const right = total - left;
  return playerOnRight ? { left, right, total } : { left: right, right: left, total };
}

/** Spawn a wave of thrown gears aimed at or around the player. */
export function spawnThrowWave(
  state: GearKnightState,
  difficulty: Difficulty,
  stage: number,
  bossX: number,
  bossY: number,
  playerX: number,
  playerY: number,
  enhanced = false,
  angleOffset = 0,
  mods: GearMods = {},
): void {
  const baseAngle = Math.atan2(playerY - bossY, playerX - bossX) + angleOffset;
  // 강화형은 탄환 수를 과도하게 늘리지 않고, 교차하는 두 차례의 투척으로 압박한다.
  const baseCount = enhanced ? 3 : difficulty === 'easy' ? 2 : difficulty === 'normal' ? 3 : 4;
  // 화면에 남은 기어가 너무 많으면 회피 공간이 사라진다. 상한까지만 채운다(G1-03 상한 점검).
  const SOFT_CAP = 16;
  // 상한은 "화면에 남은 실제 투척 기어"만 센다. 톱니(chain) 탄환도 `state.thrown`에 쌓이지만
  // 별도 패턴의 탄환이므로 투척 상한을 잠식하지 않는다. 예전에는 이 배열 길이를 그대로 세서
  // 톱니 한 묶음(25~30발)만으로 상한이 차 투척 웨이브가 통째로 굶었다(Beta 4.2.7 버그 수정).
  const room = Math.max(0, SOFT_CAP - countThrownGears(state.thrown));
  if (room === 0) return;
  const n = Math.min(room, Math.max(1, Math.min(6, mods.forceThrows ?? baseCount + (mods.extraThrows ?? 0))));
  const spread = enhanced ? 0.62 : difficulty === 'easy' ? 0.5 : difficulty === 'normal' ? 0.7 : 0.9;

  /** 보스에서 각도 a로 기어 하나를 내보낸다. 매 위·터 공정 계산을 한 곳에 모은다. */
  const pushGear = (a: number, speed: number): void => {
    state.thrown.push({
      x: bossX,
      y: bossY,
      originX: bossX,
      originY: bossY,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      r: 12,
      spin: 0,
      spinSpeed: 0.15,
      // Arena 끝에 기어의 바깥쪽이 닿을 때까지 날아간 뒤 되돌아온다.
      outFrames: Math.max(1, Math.ceil(
        Math.min(
          Math.cos(a) > 0
            ? (ARENA.w - 12 - bossX) / Math.max(0.001, Math.cos(a))
            : (bossX - 12) / Math.max(0.001, -Math.cos(a)),
          Math.sin(a) > 0
            ? (ARENA.h - 12 - bossY) / Math.max(0.001, Math.sin(a))
            : (bossY - 12) / Math.max(0.001, -Math.sin(a)),
        ) / speed
      )),
      age: 0,
      returning: false,
      hitCooldown: 0,
      curveReturn: mods.curvedReturn === true,
    });
  };

  if (mods.twinThrow) {
    // 2방향 교차 투척: 플레이어 쪽으로 향하는 두 갈래 부채를 좌우에 떨어뜨려
    // 가운데가 아니라 옆으로 빠져나가게 만든다.
    // 좌우 합계는 `room`을 넘지 않는다(CMD-20261211-020). 한쪽에 몰릴 때는 그 쪽 부채 폭도 같이 좁힌다.
    const sides = planTwinThrowWave(room, n, playerX >= bossX);
    const twinSpeed = 3.4 * (mods.speedScale ?? 1);
    for (const side of [-1, 1] as const) {
      const count = side === -1 ? sides.left : sides.right;
      for (let i = 0; i < count; i++) {
        const a = baseAngle + side * 0.52 + (i - (count - 1) / 2) * 0.17 + rand(-0.03, 0.03);
        pushGear(a, twinSpeed);
      }
    }
    return;
  }

  for (let i = 0; i < n; i++) {
    const a = baseAngle + (i - (n - 1) / 2) * (spread / n) + rand(-0.05, 0.05);
    pushGear(a, 3.8 * (mods.speedScale ?? 1));
  }
}

/**
 * Advances one frame of every active Gear Knight structure.
 * Returns the thrown gears' current positions so the caller can test hits.
 */
export function stepGearKnight(
  state: GearKnightState,
  difficulty: Difficulty,
  onEvent?: (event: GearKnightEvent) => void,
): void {
  // thrown gears fly out, then boomerang back toward the boss
  for (const g of state.thrown) {
    g.age += 1;
    if (g.hitCooldown > 0) g.hitCooldown -= 1;
    g.spin += g.spinSpeed;
    if (!g.returning && g.age >= g.outFrames) {
      g.returning = true;
      // Reverse the original trajectory so the gear truly returns instead of flying away from the player.
      g.returnAngle = Math.atan2(-g.vy, -g.vx);
      onEvent?.('gearReturn');
    }
  }
  state.thrown = state.thrown.filter((g) => {
    if (g.returning && g.returnAngle !== undefined) {
      const speed = 4.0;
      let dx = g.originX - g.x;
      let dy = g.originY - g.y;
      const distance = Math.hypot(dx, dy);
      if (distance <= speed + 2) {
        g.x = g.originX;
        g.y = g.originY;
      } else {
        if (g.curveReturn) {
          // 곡선 귀환: 돌아가는 동안 진행 방향의 수직으로 목표점을 흔들어 S자 궤도를 만든다.
          // 남은 거리에 비례하므로 가까워질수록 흔들림이 줄어 보스로 수렴한다.
          const swing = Math.sin(g.age * 0.085) * Math.min(110, distance * 0.85);
          const px = -dy / distance;
          const py = dx / distance;
          dx += px * swing;
          dy += py * swing;
        }
        const length = Math.max(0.001, Math.hypot(dx, dy));
        g.x += (dx / length) * speed;
        g.y += (dy / length) * speed;
      }
    } else {
      g.x += g.vx;
      g.y += g.vy;
    }
    if (g.returning && Math.hypot(g.x - g.originX, g.y - g.originY) <= 24) return false;
    return g.x > -80 && g.x < ARENA.w + 80 && g.y > -80 && g.y < ARENA.h + 80;
  });

  // Rotors visibly sweep through the arena while rotating.
  for (const r of state.rotors) {
    r.angle += r.spinSpeed;
    r.cx += r.vx;
  }
  // 역방향 변형은 오른쪽에서 왼쪽으로 지나가므로 반대쪽 경계에서 지운다.
  state.rotors = state.rotors.filter((r) => (r.vx >= 0
    ? r.cx < ARENA.w + r.outerR + 32
    : r.cx > -r.outerR - 32));

  // slashes: windup, then fire, then lingering residue
  for (const sl of state.slashes) {
    if (!sl.fired) {
      sl.windup -= 1;
      if (sl.windup <= 0) {
        sl.fired = true;
        sl.residue = difficulty === 'easy' ? 30 : 45;
        onEvent?.('slashFire');
      }
    } else {
      sl.residue -= 1;
    }
  }
  state.slashes = state.slashes.filter((sl) => sl.fired && sl.residue > 0 || !sl.fired);

  // chain gears: each one activates, fires once, then crosses the arena
  for (const g of state.chainGears) {
    if (!g.active) continue;
    g.angle += g.spinSpeed;
    if (!g.engaged) {
      g.engageAt -= 1;
      if (g.engageAt <= 0) {
        g.engaged = true;
        onEvent?.('chainEngage');
      }
    }
    if (!g.engaged) continue;
    g.x += g.vx;
    if (g.x > ARENA.w + g.r + 30) g.active = false;
    if (g.shotsFired) continue;
    g.shotsFired = true;
    // Fire one ring of shots when this moving gear engages.
    for (let i = 0; i < g.shots; i++) {
      const a = (i / g.shots) * TAU + g.angle;
      state.thrown.push({
        x: g.x, y: g.y,
        originX: g.x, originY: g.y,
        vx: Math.cos(a) * 1.8, vy: Math.sin(a) * 1.8,
        r: CHAIN_BULLET_RADIUS, spin: 0, spinSpeed: 0.2,
        outFrames: 9999, age: 0, returning: false, hitCooldown: 0,
      });
    }
  }
}

/**
 * 플레이어가 회전기어의 **내부 원반**(이빨 고리 안쪽, 피해 불가 영역)에 있으면 그 회전기어를 돌려준다.
 *
 * `gearKnightHitTest`가 피해를 주지 않는 안쪽 경계와 정확히 같은 식을 쓴다:
 * `outerR - armWidth - pr` (= 불가능·어려움 103px). 기존 hitTest·상수는 한 줄도 바꾸지 않는다.
 * 히든 업적 「완벽한 톱니바퀴」의 유효 체류 판정 전용이다.
 */
export function gearRotorAt(state: GearKnightState, px: number, py: number, pr: number): Rotor | null {
  for (const r of state.rotors) {
    const innerLimit = r.outerR - r.armWidth - pr;
    if (Math.hypot(px - r.cx, py - r.cy) < innerLimit) return r;
  }
  return null;
}

/** 내부 원반 안에 있는가(불리언 편의 함수). */
export function gearRotorInterior(state: GearKnightState, px: number, py: number, pr: number): boolean {
  return gearRotorAt(state, px, py, pr) !== null;
}

/**
 * 회전기어의 각도 기하. 그리기(`drawRotor`)와 판정(`gearKnightHitTest`)이 **같은 함수**를 써서
 * 화면에 그려진 통로와 실제 안전 통로가 어긋나지 않게 한다(CMD-20261211-005).
 * `gapHalf`는 이빨과 이빨 사이 통로의 전체 각도(라디안)다.
 */
export function rotorAngles(rotor: Pick<Rotor, 'teeth' | 'gapDeg'>): { toothSweep: number; gapHalf: number; toothHalf: number } {
  const toothSweep = TAU / rotor.teeth;
  const gapHalf = (rotor.gapDeg * Math.PI) / 180;
  return { toothSweep, gapHalf, toothHalf: toothSweep / 2 - gapHalf / 2 };
}

/** Collision tests for player (px, py) with pr. Returns damage amount, 0 if none. */
export function gearKnightHitTest(
  state: GearKnightState,
  px: number,
  py: number,
  pr: number,
): number {
  let dmg = 0;

  for (const g of state.thrown) {
    if (g.hitCooldown > 0) continue;
    const dx = g.x - px;
    const dy = g.y - py;
    if (dx * dx + dy * dy < (g.r + pr) * (g.r + pr)) {
      dmg = Math.max(dmg, 1);
      g.hitCooldown = 60;
    }
  }

  for (const r of state.rotors) {
    if (!r.danger) continue;
    const dx = px - r.cx;
    const dy = py - r.cy;
    const dist = Math.hypot(dx, dy);
    // The central opening is a fully safe area, including the player's radius.
    // Only the outer rotating tooth arcs can cause damage.
    const centerSafeRadius = 28 + pr;
    if (dist <= centerSafeRadius) continue;
    const arcRadius = r.outerR - r.armWidth / 2;
    const collisionRadius = pr + r.armWidth / 2;
    if (dist > arcRadius + collisionRadius || dist < arcRadius - collisionRadius) continue;
    const angleToPlayer = Math.atan2(dy, dx);
    const { toothSweep, toothHalf } = rotorAngles(r);
    for (let t = 0; t < r.teeth; t++) {
      const toothAngle = r.angle + t * toothSweep;
      let diff = angleToPlayer - toothAngle;
      while (diff > Math.PI) diff -= TAU;
      while (diff < -Math.PI) diff += TAU;
      // 이빨 호에서 플레이어 방향으로 가장 가까운 점까지의 각도 오프셋.
      // 이빨 밖(|diff| > toothHalf)에서는 실제 각도차만큼 떨어져야 한다.
      // 예전 `clamp(diff, ±toothHalf)`는 이빨 밖에서도 이빨 끝의 현(chord) 거리를 써서
      // 그려진 이빨 안쪽이 무피격이 되고, 통로가 넓을수록 판정이 뒤집혔다(CMD-20261211-005).
      const angularOffset = Math.max(0, Math.abs(diff) - toothHalf);
      const nearestX = arcRadius * Math.cos(angularOffset);
      const nearestY = arcRadius * Math.sin(angularOffset);
      const playerLocalX = dist;
      const distanceToArc = Math.hypot(playerLocalX - nearestX, nearestY);
      if (distanceToArc <= collisionRadius) {
        dmg = Math.max(dmg, 1);
        break;
      }
    }
  }

  for (const g of state.chainGears) {
    if (!g.active || !g.engaged) continue;
    const dx = g.x - px;
    const dy = g.y - py;
    if (dx * dx + dy * dy < (g.r + pr) * (g.r + pr)) dmg = Math.max(dmg, 1);
  }

  for (const sl of state.slashes) {
    if (!sl.fired || sl.residue <= 0) continue;
    // 검격도 플레이어 반지름을 더한다. 다른 패턴(기어 r+pr, 회전기어 armWidth/2+pr)과 같은 모델이다.
    const half = sl.width / 2 + pr;
    if (sl.orientation === 'h' ? Math.abs(py - sl.pos) < half : Math.abs(px - sl.pos) < half) {
      dmg = Math.max(dmg, 2);
    }
  }

  return dmg;
}

export function gearKnightCleared(state: GearKnightState): boolean {
  return state.thrown.length === 0 && state.rotors.length === 0 && state.slashes.length === 0 && state.chainGears.every((g) => !g.active);
}
