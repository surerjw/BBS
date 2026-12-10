import type { GearAttackKind, GearMods } from './gearKnight';

/**
 * 기어 나이트 무한모드 사이클 곡선 (G1-03) + 변형 패턴 배치 (G1-05).
 *
 * 지금까지 `GearKnightBattle.tsx` 안에 흩어져 있던 사이클별 수치
 * (`endlessMods`, `endlessThrowInterval`, `attackDurationFor`, 강화 검격 진입 사이클)를
 * 이 표 하나로 모았다. 사이클을 조정하려면 이 파일의 표만 고치면 된다.
 *
 * 설계 원칙
 * - 1~2사이클: 수치만 천천히 오르고 변형은 없다. 사이클 리듬을 익히는 구간.
 * - 3사이클부터: 홀수 사이클은 회전기어 계열, 짝수 사이클은 투척 계열 변형이 붙는다.
 * - 9사이클: 속도·회전·투척 간격·공격 창·추가 투척이 모두 상한에 도달한다.
 * - 10사이클 이후: 수치는 더 올리지 않고(반응 불가능해지지 않게) 단계 구성·변형 조합·
 *   전환 대기 시간으로 긴장을 유지한다. 4단계 구성이 사이클마다 돌아가므로
 *   같은 4단계가 매번 같게 느껴지지 않는다.
 */

/** 무한모드에서만 쓰는 변형 패턴. 엔진 쪽 구현은 `GearMods`의 대응 플래그가 담당한다. */
export type GearVariant = 'rotorReverse' | 'twinThrow' | 'slashEcho' | 'curvedReturn';

export const GEAR_VARIANT_LABEL: Record<GearVariant, string> = {
  rotorReverse: '역방향 회전기어',
  twinThrow: '2방향 교차 투척',
  slashEcho: '검격 2연타',
  curvedReturn: '곡선 귀환',
};

export interface EndlessCycleRow {
  cycle: number;
  /** 공격 창 길이(프레임, 60fps 기준) */
  attackDuration: number;
  /** 투척 기어 재시작 간격(프레임). 작을수록 자주 던진다. */
  throwInterval: number;
  /** 단계 전환 대기(ms). 후반 사이클에서 쉬는 시간을 줄인다. */
  transitionMs: number;
  /** 투척·회전 이동 속도 배율 */
  speedScale: number;
  /** 회전기어 회전 속도 배율 */
  rotorSpinScale: number;
  /** 기어 던지기 한 번에 더하는 기어 수 */
  extraThrows: number;
  /** 기어 톱니 수 추가 */
  extraChain: number;
  /** 기어 톱니 하나가 발사하는 탄환 수 추가 */
  extraChainShots: number;
  /** 검격 강화형(3연격 + 수직 3연격) 사용 */
  enhancedSlash: boolean;
  /** 2단계에서 동시에 쓰는 패턴 수 */
  stage2Patterns: 2 | 3;
  /** 이 사이클에 켜지는 변형 */
  variants: GearVariant[];
  /** 표에 적는 이 사이클의 성격 */
  label: string;
}

/**
 * 사이클 1~12 명시 표. 13사이클 이후는 12사이클 행을 그대로 쓰되
 * 단계 구성만 사이클에 따라 계속 돌아간다(정체 구간에서도 매번 다른 조합).
 *
 * 상한 근거
 * - speedScale 1.20: 불가능 기본(1.0) 대비 20%. 플레이어 이동 속도(2.6)는 그대로라
 *   회피 반경이 줄어드는 체감은 있지만, 90프레임 무적·하트 5개 기준 한 번의 실수가
 *   즉사로 이어지지 않는 선(1.18~1.22)에서 멈춘다.
 * - rotorSpinScale 1.16: 회전기어 안전 통로(63~75도)를 읽을 시간이 남는 상한.
 * - throwInterval 70프레임: 투척 기어가 화면을 가로지르는 시간과 겹치지 않는 하한.
 * - attackDuration 630프레임(10.5초): 한 단계 공격이 11초를 넘으면 집중력이 먼저 무너진다.
 */
const ROWS: EndlessCycleRow[] = [
  {
    cycle: 1,
    attackDuration: 450,
    throwInterval: 100,
    transitionMs: 900,
    speedScale: 1,
    rotorSpinScale: 1,
    extraThrows: 0,
    extraChain: 0,
    extraChainShots: 0,
    enhancedSlash: false,
    stage2Patterns: 2,
    variants: [],
    label: '기본',
  },
  {
    cycle: 2,
    attackDuration: 480,
    throwInterval: 95,
    transitionMs: 900,
    speedScale: 1.025,
    rotorSpinScale: 1.02,
    extraThrows: 0,
    extraChain: 1,
    extraChainShots: 0,
    enhancedSlash: false,
    stage2Patterns: 2,
    variants: ['twinThrow'],
    label: '교차 투척',
  },
  {
    cycle: 3,
    attackDuration: 510,
    throwInterval: 90,
    transitionMs: 900,
    speedScale: 1.05,
    rotorSpinScale: 1.04,
    extraThrows: 1,
    extraChain: 1,
    extraChainShots: 0,
    enhancedSlash: false,
    stage2Patterns: 2,
    variants: ['rotorReverse', 'slashEcho'],
    label: '역회전',
  },
  {
    cycle: 4,
    attackDuration: 540,
    throwInterval: 85,
    transitionMs: 880,
    speedScale: 1.075,
    rotorSpinScale: 1.06,
    extraThrows: 1,
    extraChain: 1,
    extraChainShots: 1,
    enhancedSlash: false,
    stage2Patterns: 2,
    variants: ['twinThrow', 'curvedReturn'],
    label: '곡선 귀환',
  },
  {
    cycle: 5,
    attackDuration: 570,
    throwInterval: 80,
    transitionMs: 860,
    speedScale: 1.1,
    rotorSpinScale: 1.08,
    extraThrows: 2,
    extraChain: 1,
    extraChainShots: 1,
    enhancedSlash: true,
    stage2Patterns: 2,
    variants: ['rotorReverse', 'slashEcho'],
    label: '강화 검격',
  },
  {
    cycle: 6,
    attackDuration: 600,
    throwInterval: 75,
    transitionMs: 840,
    speedScale: 1.125,
    rotorSpinScale: 1.1,
    extraThrows: 2,
    extraChain: 1,
    extraChainShots: 1,
    enhancedSlash: true,
    stage2Patterns: 2,
    variants: ['twinThrow', 'curvedReturn'],
    label: '이중 압박',
  },
  {
    cycle: 7,
    attackDuration: 630,
    throwInterval: 70,
    transitionMs: 820,
    speedScale: 1.15,
    rotorSpinScale: 1.12,
    extraThrows: 2,
    extraChain: 1,
    extraChainShots: 2,
    enhancedSlash: true,
    stage2Patterns: 2,
    variants: ['rotorReverse', 'slashEcho', 'twinThrow'],
    label: '삼중 변형',
  },
  {
    cycle: 8,
    attackDuration: 630,
    throwInterval: 70,
    transitionMs: 800,
    speedScale: 1.175,
    rotorSpinScale: 1.14,
    extraThrows: 3,
    extraChain: 1,
    extraChainShots: 2,
    enhancedSlash: true,
    stage2Patterns: 2,
    variants: ['twinThrow', 'curvedReturn', 'slashEcho'],
    label: '전면 압박',
  },
  {
    cycle: 9,
    attackDuration: 630,
    throwInterval: 70,
    transitionMs: 800,
    speedScale: 1.2,
    rotorSpinScale: 1.16,
    extraThrows: 3,
    extraChain: 1,
    extraChainShots: 2,
    enhancedSlash: true,
    stage2Patterns: 2,
    variants: ['rotorReverse', 'twinThrow', 'slashEcho', 'curvedReturn'],
    label: '상한',
  },
  {
    cycle: 10,
    attackDuration: 630,
    throwInterval: 70,
    transitionMs: 760,
    speedScale: 1.2,
    rotorSpinScale: 1.16,
    extraThrows: 3,
    extraChain: 1,
    extraChainShots: 2,
    enhancedSlash: true,
    stage2Patterns: 3,
    variants: ['rotorReverse', 'twinThrow', 'slashEcho', 'curvedReturn'],
    label: '구성 확장',
  },
  {
    cycle: 11,
    attackDuration: 630,
    throwInterval: 70,
    transitionMs: 760,
    speedScale: 1.2,
    rotorSpinScale: 1.16,
    extraThrows: 3,
    extraChain: 1,
    extraChainShots: 2,
    enhancedSlash: true,
    stage2Patterns: 3,
    variants: ['rotorReverse', 'twinThrow', 'slashEcho', 'curvedReturn'],
    label: '구성 확장',
  },
  {
    cycle: 12,
    attackDuration: 630,
    throwInterval: 70,
    transitionMs: 740,
    speedScale: 1.2,
    rotorSpinScale: 1.16,
    extraThrows: 3,
    extraChain: 1,
    extraChainShots: 2,
    enhancedSlash: true,
    stage2Patterns: 3,
    variants: ['rotorReverse', 'twinThrow', 'slashEcho', 'curvedReturn'],
    label: '최종 압박',
  },
];

export const ENDLESS_TABLE_MAX_CYCLE = ROWS[ROWS.length - 1].cycle;

/** 해당 사이클의 파라미터 행. 13사이클 이후는 마지막 행을 그대로 쓴다(수치 정체, 구성만 회전). */
export function endlessCycleRow(cycle: number): EndlessCycleRow {
  const index = Math.min(Math.max(1, Math.floor(cycle)), ENDLESS_TABLE_MAX_CYCLE) - 1;
  return ROWS[index];
}

export function cycleVariants(cycle: number): GearVariant[] {
  return endlessCycleRow(cycle).variants;
}

/** 사이클별 추가 압박 값. 변형 플래그까지 여기서 한 번에 만든다. */
export function endlessMods(cycle: number, sequence: GearAttackKind[] = []): GearMods {
  const row = endlessCycleRow(cycle);
  const hasRotor = sequence.includes('rotor');
  const mods: GearMods = {
    extraThrows: row.extraThrows,
    extraChainShots: row.extraChainShots,
    extraChain: row.extraChain > 0 ? row.extraChain : 0,
    speedScale: row.speedScale,
    rotorSpinScale: row.rotorSpinScale,
  };

  for (const variant of row.variants) {
    if (variant === 'rotorReverse') mods.rotorReverse = true;
    else if (variant === 'twinThrow') mods.twinThrow = true;
    else if (variant === 'slashEcho') mods.slashEcho = true;
    else if (variant === 'curvedReturn') mods.curvedReturn = true;
  }

  // 공정성: 회전기어가 도는 동안에는 안전 통로를 읽을 여지를 남긴다.
  // (회전기어 + 검격 금지는 기존 규칙 그대로, 여기서는 투척 수와 교차 투척을 줄인다)
  if (hasRotor) {
    mods.twinThrow = false;
    mods.slashEcho = false;
    mods.extraThrows = 0;
    mods.forceThrows = row.cycle >= 4 ? 3 : 2;
  }

  return mods;
}

/** 회전기어와 검격은 동시에 쓰지 않는다. 안전 통로와 예고선이 겹치면 피할 수 없다. */
export function fairSequence(sequence: GearAttackKind[]): GearAttackKind[] {
  return sequence.includes('rotor') ? sequence.filter((kind) => kind !== 'slash') : sequence;
}

const STAGE2_PAIRS: GearAttackKind[][] = [
  ['throw', 'slash'],
  ['throw', 'chain'],
  ['slash', 'chain'],
];

const STAGE4_COMPS: GearAttackKind[][] = [
  ['rotor', 'throw'],
  ['rotor', 'chain'],
  ['rotor', 'throw', 'chain'],
];

/**
 * 무한모드 단계 구성 (G1-05).
 * 같은 단계라도 사이클에 따라 조합이 돌아가고, 후반에는 동시 패턴 수가 늘어난다.
 */
export function endlessSequence(stage: number, cycle: number): GearAttackKind[] {
  const row = endlessCycleRow(cycle);
  let sequence: GearAttackKind[];

  if (stage === 1) {
    sequence = cycle <= 2 ? ['throw'] : ['throw', cycle % 2 === 0 ? 'slash' : 'chain'];
  } else if (stage === 2) {
    sequence = row.stage2Patterns === 3
      ? ['throw', 'slash', 'chain']
      : STAGE2_PAIRS[(cycle - 1) % STAGE2_PAIRS.length];
  } else if (stage === 3) {
    sequence = ['throw', 'slash', 'chain'];
  } else {
    sequence = cycle <= 2
      ? ['rotor', 'throw']
      : STAGE4_COMPS[(cycle - 1) % STAGE4_COMPS.length];
  }

  return fairSequence(sequence);
}

/** 사이클 진입 배너에 쓰는 성격 문구. */
export function cycleHeadline(cycle: number): string {
  const row = endlessCycleRow(cycle);
  return row.label;
}

/** 사이클별 분위기 색. 그리기에만 쓰고 판정에는 관여하지 않는다. */
const ACCENTS = [
  { main: '#67e8f9', soft: 'rgba(103, 232, 249, 0.16)', deep: 'rgba(8, 47, 73, 0.55)' },
  { main: '#a78bfa', soft: 'rgba(167, 139, 250, 0.16)', deep: 'rgba(46, 16, 101, 0.5)' },
  { main: '#fbbf24', soft: 'rgba(251, 191, 36, 0.16)', deep: 'rgba(69, 26, 3, 0.5)' },
  { main: '#fb7185', soft: 'rgba(251, 113, 133, 0.16)', deep: 'rgba(76, 5, 25, 0.5)' },
  { main: '#34d399', soft: 'rgba(52, 211, 153, 0.16)', deep: 'rgba(6, 78, 59, 0.5)' },
];

export function cycleAccent(cycle: number): { main: string; soft: string; deep: string } {
  return ACCENTS[(Math.max(1, cycle) - 1) % ACCENTS.length];
}
