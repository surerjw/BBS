/**
 * 크로노 무한모드 사이클 곡선 (CMD-20261211-008, 설계 `docs/CHRONO_ENDLESS_CYCLE_DESIGN_20261211.md` 3장).
 *
 * 기존 `BossBattle.tsx` 안에 있던 무한모드 수치(`4단계 반복`, `min(20+2·loop,28)` 창 길이,
 * `hpToStage` 파생 단계)를 이 표 하나로 모은다. 사이클 난이도를 조정하려면 이 파일의 표만 고친다.
 *
 * 표기: A 시곗바늘(`hands`) · B 방사형(`radial`) · C 모래시계(`hourglass`) · D 검격(`blades`)
 * 조합은 "같은 공격 창에서 동시에 도는 패턴"의 목록이다.
 *
 * 설계 원칙
 * - 1~2사이클: 네 패턴을 하나씩 소개하고 곧바로 기존 조합으로 묶는다.
 * - 3~6사이클: 2조합 중심. 1단계는 항상 가장 가벼운 조합으로 열어 사이클마다 익숙한 시작을 남긴다.
 * - 7~12사이클: 3조합과 신규 조합을 투입하고, 12사이클 4단계만 4조합(ABCD)이다.
 * - 13사이클 이후: 수치(창 630·간격 78·강도 4)는 12사이클 행을 그대로 쓰고 단계 구성만 회전한다.
 * - 탄속 배율은 1.00 고정이다. 밀도는 웨이브 간격으로만 올린다(방사형 탄이 플레이어보다 빨라지지 않게).
 */

export type ChronoPattern = 'hands' | 'radial' | 'hourglass' | 'blades';

export interface ChronoStageSpec {
  /** 이 공격 창에서 동시에 도는 패턴 */
  combo: ChronoPattern[];
  /** 공격 창 길이(프레임, 60fps 기준) */
  duration: number;
  /** 패턴 강도(탄 수·겹 수). 기존 `min(stage,3)` 상한을 4까지 연다. */
  intensity: 1 | 2 | 3 | 4;
  /** 웨이브 간격(작을수록 자주 쏜다). 창 길이와 곱하지 않는다. */
  waveInterval: number;
}

export interface ChronoCycleRow {
  cycle: number;
  /** 사이클 배너에 쓰는 이름 */
  label: string;
  /** 1~4단계 순서 */
  stages: [ChronoStageSpec, ChronoStageSpec, ChronoStageSpec, ChronoStageSpec];
}

/** A/B/C/D 단축 표기. 표를 읽기 쉽게 유지한다. */
const A: ChronoPattern = 'hands';
const B: ChronoPattern = 'radial';
const C: ChronoPattern = 'hourglass';
const D: ChronoPattern = 'blades';

function stage(combo: ChronoPattern[], duration: number, intensity: 1 | 2 | 3 | 4, waveInterval: number): ChronoStageSpec {
  return { combo, duration, intensity, waveInterval };
}

/**
 * 1~12사이클 명시 표. 13사이클 이후는 이 표의 마지막 행 수치를 재사용한다.
 *
 * 상한 근거
 * - 창 길이 630프레임(10.5초): 기어 나이트·보이드 무한모드 상한(630·594)과 같은 호흡.
 * - 웨이브 간격 78프레임: 첫 사이클(96) 대비 +23% 밀도. 탄속(×1.00)은 그대로다.
 * - 강도 4: 현행 endless가 한 번도 쓰지 않던 값이며 불가능 4단계와 같은 탄속이다.
 */
const ROWS: ChronoCycleRow[] = [
  {
    cycle: 1,
    label: '첫 고리',
    stages: [stage([A], 450, 1, 96), stage([B], 450, 1, 96), stage([C], 480, 2, 96), stage([D], 540, 2, 96)],
  },
  {
    cycle: 2,
    label: '되돌아오는 바늘',
    stages: [stage([B], 450, 2, 96), stage([C], 480, 2, 96), stage([A, B], 480, 2, 96), stage([B, C, D], 540, 2, 96)],
  },
  {
    cycle: 3,
    label: '맞물린 톱니',
    stages: [stage([A, B], 480, 2, 93), stage([C], 480, 2, 93), stage([D], 510, 3, 93), stage([B, C, D], 570, 3, 93)],
  },
  {
    cycle: 4,
    label: '모래의 역류',
    stages: [stage([C], 480, 3, 93), stage([A, C], 510, 3, 93), stage([A, B], 510, 3, 93), stage([A, C, D], 570, 3, 93)],
  },
  {
    cycle: 5,
    label: '이중 시계',
    stages: [stage([A, C], 510, 3, 90), stage([B, C, D], 510, 3, 90), stage([A, B], 540, 3, 90), stage([A, C, D], 600, 3, 90)],
  },
  {
    cycle: 6,
    label: '세 갈래 바늘',
    stages: [stage([A, B], 510, 3, 90), stage([D], 540, 3, 90), stage([B, C, D], 540, 4, 90), stage([A, C, D], 600, 4, 90)],
  },
  {
    cycle: 7,
    label: '시계탑의 균열',
    stages: [stage([B, C, D], 540, 3, 87), stage([A, D], 540, 4, 87), stage([A, C, D], 570, 4, 87), stage([A, B, C], 600, 4, 87)],
  },
  {
    cycle: 8,
    label: '역행하는 모래',
    stages: [stage([C, D], 540, 4, 87), stage([A, B], 570, 4, 87), stage([B, C, D], 570, 4, 87), stage([A, C, D], 630, 4, 87)],
  },
  {
    cycle: 9,
    label: '멈추지 않는 추',
    stages: [stage([B, C], 570, 4, 84), stage([A, C, D], 570, 4, 84), stage([A, B, C], 600, 4, 84), stage([B, C, D], 630, 4, 84)],
  },
  {
    cycle: 10,
    label: '한 바퀴의 끝',
    stages: [stage([A, D], 570, 4, 84), stage([B, C, D], 600, 4, 84), stage([A, C, D], 600, 4, 84), stage([A, B, C], 630, 4, 84)],
  },
  {
    cycle: 11,
    label: '시계의 심장',
    stages: [stage([B, C, D], 600, 4, 80), stage([A, B, C], 600, 4, 80), stage([A, C, D], 630, 4, 80), stage([B, C, D], 630, 4, 80)],
  },
  {
    cycle: 12,
    label: '마지막 고리',
    stages: [stage([B, C, D], 630, 4, 78), stage([A, B, C], 630, 4, 78), stage([A, C, D], 630, 4, 78), stage([A, B, C, D], 630, 4, 78)],
  },
];

export const ENDLESS_TABLE_MAX_CYCLE = ROWS[ROWS.length - 1].cycle;
/** 12사이클 4단계 창을 끝낸 순간이 12클리어 기준이다(D5). */
export const CYCLE_12_CLEAR_CYCLE = 12;
/** 공격 창·웨이브 간격에 곱하는 탄속 배율. 무한모드는 이 값을 1로 고정한다(D3). */
export const CHRONO_ENDLESS_SPEED_SCALE = 1;

/** 13사이클 이후 단계 1~3에 순환 배치하는 검증 조합. */
const POST12_ROTATION: ChronoPattern[][] = [[A, B], [B, C, D], [A, C, D]];

function post12Row(cycle: number): ChronoCycleRow {
  const base = ROWS[ROWS.length - 1];
  const offset = cycle - 13;
  const stages: ChronoStageSpec[] = [1, 2, 3].map((stageNo) => {
    const combo = POST12_ROTATION[(offset + stageNo - 1) % POST12_ROTATION.length];
    return stage(combo, base.stages[3].duration, 4, base.stages[3].waveInterval);
  });
  return {
    cycle,
    label: '끝없는 고리',
    stages: [stages[0], stages[1], stages[2], stage([A, B, C, D], base.stages[3].duration, 4, base.stages[3].waveInterval)],
  };
}

/** 해당 사이클의 파라미터 행. 13사이클 이후는 12사이클 수치 + 회전 구성. */
export function chronoCycleRow(cycle: number): ChronoCycleRow {
  const safe = Math.max(1, Math.floor(cycle));
  if (safe <= ENDLESS_TABLE_MAX_CYCLE) return ROWS[safe - 1];
  return post12Row(safe);
}

/** 사이클·단계의 공격 창 명세. */
export function chronoStageSpec(cycle: number, stageNo: number): ChronoStageSpec {
  const row = chronoCycleRow(cycle);
  const index = Math.min(3, Math.max(0, Math.floor(stageNo) - 1));
  return row.stages[index];
}

export function chronoCycleHeadline(cycle: number): string {
  return chronoCycleRow(cycle).label;
}

// ── 상태 전이 (순수 함수) ────────────────────────────────────────────────
//
// 컴포넌트는 이 함수들만 호출해 cycle/stageNo를 바꾼다. 사이클 증가는
// `onReversalEnd` 한 곳에서만 일어나고, `reversalArmed` 잠금이 중복 증가를 막는다.

export interface ChronoProgress {
  /** 1부터. 13 이상도 계속 증가한다. */
  cycle: number;
  stageNo: 1 | 2 | 3 | 4;
  /** 역행 연출 중 1회 전이 잠금. 역행이 끝날 때만 해제된다. */
  reversalArmed: boolean;
}

export function initialChronoProgress(): ChronoProgress {
  return { cycle: 1, stageNo: 1, reversalArmed: false };
}

export type ChronoWindowEnd =
  /** 다음 단계로 바로 진행(반격 없음) */
  | { kind: 'nextStage'; progress: ChronoProgress }
  /** 3단계 종료: 사이클당 1회 반격 기회(D1 C안) */
  | { kind: 'counter'; progress: ChronoProgress }
  /** 4단계 종료: 시간 역행으로 다음 사이클 */
  | { kind: 'endCycle'; progress: ChronoProgress; cycle12Cleared: boolean };

/** 공격 창이 끝난 직후의 전이. */
export function onAttackWindowEnd(progress: ChronoProgress): ChronoWindowEnd {
  if (progress.stageNo === 1) return { kind: 'nextStage', progress: { ...progress, stageNo: 2 } };
  if (progress.stageNo === 2) return { kind: 'nextStage', progress: { ...progress, stageNo: 3 } };
  if (progress.stageNo === 3) return { kind: 'counter', progress };
  return {
    kind: 'endCycle',
    progress: { ...progress, reversalArmed: true },
    cycle12Cleared: progress.cycle === CYCLE_12_CLEAR_CYCLE && progress.stageNo === 4,
  };
}

/** 반격(성공·타임아웃)을 마치면 4단계로 넘어간다. */
export function onCounterResolved(progress: ChronoProgress): ChronoProgress {
  return { ...progress, stageNo: 4 };
}

/** 역행 연출이 끝났을 때 다음 사이클로. 잠금이 없으면 아무 일도 하지 않는다(중복 증가 방지). */
export function onReversalEnd(progress: ChronoProgress): ChronoProgress {
  if (!progress.reversalArmed) return progress;
  return { cycle: progress.cycle + 1, stageNo: 1, reversalArmed: false };
}

/** 도달 표기용: `${cycle}사이클 ${stage}단계`. */
export function chronoReachLabel(cycle: number, stageNo: number): string {
  return `${Math.max(1, Math.floor(cycle))}사이클 ${Math.max(1, Math.min(4, Math.floor(stageNo)))}단계`;
}
