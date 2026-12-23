export type Vec = { x: number; y: number };

/** 보스 식별자. 화면 전환·기록 저장이 모두 이 값을 쓴다. */
/** 앱에서 허용하는 보스 ID 목록. DB는 개별 ID가 아니라 공통 형식만 검사한다. */
export type BossId = 'chrono' | 'gearknight' | 'void' | 'mirror' | 'glitch';

export interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  kind: 'hand' | 'sand' | 'gear' | 'heavy';
  hue: string;
  life?: number;
  // sand bullets bounce off walls a limited number of times
  bounces?: number;
  // homing turn rate for aimed sand bullets
  homing?: number;
  // impossible hourglass bullets reverse vertical direction once after this many frames
  reverseAfter?: number;
  reverseAge?: number;
  reversed?: boolean;
}

export interface WarningLine {
  // horizontal or vertical sweeping blade warning
  orientation: 'h' | 'v' | 'd1' | 'd2';
  pos: number; // y for h, x for v
  width: number;
  timer: number; // counts down to strike
  fired: boolean;
}

export interface GearOrbit {
  angle: number;
  dist: number;
  speed: number;
  radius: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export interface FloatText {
  x: number;
  y: number;
  text: string;
  life: number;
  color: string;
}

export type BossPhase = 'intro' | 'attack' | 'playerTurn' | 'victory' | 'defeat';

export type AttackKind = 'hands' | 'radial' | 'hourglass' | 'blades' | 'mixed' | 'rampage';

export const ARENA = { w: 480, h: 480 };

export interface PlayerState {
  x: number;
  y: number;
  hp: number;
  invuln: number;
}

export interface BossState {
  x: number;
  y: number;
  hp: number;
  phase: BossPhase;
  attackTimer: number;
  attackKind: AttackKind;
  patternTick: number;
  blades: WarningLine[];
  attackedThisTurn: boolean;
  // per-attack duration (endless/impossible modes vary this per stage)
  attackDuration?: number;
}

export type Difficulty = 'easy' | 'normal' | 'hard' | 'impossible';

export function difficultySpeed(d: Difficulty): number {
  return d === 'easy' ? 0.8 : d === 'hard' ? 1.2 : d === 'impossible' ? 1.25 : 1;
}

export function hpToStage(hp: number): 1 | 2 | 3 | 4 {
  if (hp > 12) return 1;
  if (hp > 8) return 2;
  if (hp > 4) return 3;
  return 4;
}

export function stageSpeed(stage: number): number {
  return 1 + (stage - 1) * 0.12;
}
