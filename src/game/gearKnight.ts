import type { Difficulty } from './types';
import { ARENA } from './types';

const TAU = Math.PI * 2;
const rand = (a: number, b: number) => a + Math.random() * (b - a);

export type GearAttackKind = 'throw' | 'rotor' | 'slash' | 'chain';
export type PracticeTier = 'basic' | 'enhanced';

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
  // safe corridor width measured at the rim, in degrees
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
        gapDeg: mods.rotorGapDeg ?? (difficulty === 'easy' ? 75 : difficulty === 'normal' ? 69 : difficulty === 'impossible' ? 75 : 63),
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
    const usedPositions: number[] = [];
    const slashAttacks: SlashAttack[] = [];
    for (let i = 0; i < waves; i++) {
      const minPos = vertical ? 60 : 90;
      const maxPos = vertical ? ARENA.w - 60 : ARENA.h - 90;
      const target = vertical ? playerX : rand(minPos, maxPos);
      let pos = target;
      for (let attempt = 0; attempt < 12; attempt++) {
        const candidate = vertical
          ? Math.min(maxPos, Math.max(minPos, target + rand(-150, 150)))
          : rand(minPos, maxPos);
        if (usedPositions.every((previous) => Math.abs(previous - candidate) >= (enhanced ? 85 : 65))) {
          pos = candidate;
          break;
        }
        pos = candidate;
      }
      usedPositions.push(pos);
      slashAttacks.push({
        orientation: vertical ? 'v' : 'h',
        pos,
        width: enhanced ? 40 : difficulty === 'easy' ? 70 : difficulty === 'normal' ? 56 : 46,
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
  const room = Math.max(0, SOFT_CAP - state.thrown.length);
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
    // 가운데가 아니라 옆으로 빠져나가게 만든다. 전체 수는 최대 6개로 묶어 둔다.
    const perSide = Math.max(2, Math.min(3, Math.ceil(n / 2)));
    const twinSpeed = 3.4 * (mods.speedScale ?? 1);
    for (const side of [-1, 1]) {
      for (let i = 0; i < perSide; i++) {
        const a = baseAngle + side * 0.52 + (i - (perSide - 1) / 2) * 0.17 + rand(-0.03, 0.03);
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
        r: 9, spin: 0, spinSpeed: 0.2,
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
    const toothSweep = TAU / r.teeth;
    const gapHalf = ((r.gapDeg * Math.PI) / 180) / 2;
    const toothHalf = toothSweep / 2 - gapHalf / 2;
    for (let t = 0; t < r.teeth; t++) {
      const toothAngle = r.angle + t * toothSweep;
      let diff = angleToPlayer - toothAngle;
      while (diff > Math.PI) diff -= TAU;
      while (diff < -Math.PI) diff += TAU;
      // Distance to the nearest point on the rendered circular tooth arc.
      const clampedDiff = Math.max(-toothHalf, Math.min(toothHalf, diff));
      const nearestX = arcRadius * Math.cos(clampedDiff);
      const nearestY = arcRadius * Math.sin(clampedDiff);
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
    const half = sl.width / 2;
    if (sl.orientation === 'h' ? Math.abs(py - sl.pos) < half : Math.abs(px - sl.pos) < half) {
      dmg = Math.max(dmg, 2);
    }
  }

  return dmg;
}

export function gearKnightCleared(state: GearKnightState): boolean {
  return state.thrown.length === 0 && state.rotors.length === 0 && state.slashes.length === 0 && state.chainGears.every((g) => !g.active);
}
