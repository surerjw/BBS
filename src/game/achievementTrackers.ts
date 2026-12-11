/**
 * 히든 업적 판정 상태 기계 (CMD-20261211-007, 설계 `docs/ACHIEVEMENT_NUMERIC_PROPOSAL_20261211.md`).
 *
 * 게임 로직이 아니라 **판정만** 담당하는 순수 모듈이다. 전투 컴포넌트는 매 활성 프레임마다
 * 그 프레임의 실제 좌표·HP·phase를 넘기고(`step`), 전투가 끝나면 결과를 제출한다.
 * 렌더 좌표 추정이나 `setTimeout` 기반 타이머는 쓰지 않는다(공통 원칙 3).
 *
 * 공통 원칙 1: `active`가 아닌 프레임(일시정지·탭 비활성·전환·히트스톱)은 누적하지 않는다.
 */

/** 업적 지급 임계값. 밸런스를 바꾸면 이 한 곳만 고치고, 획득 엔트리에 당시 값을 남긴다. */
export const ACHIEVEMENT_THRESHOLDS = {
  /** 기어 나이트 「완벽한 톱니바퀴」: 회전기어 내부(중심 103px 미만) 유효 누적 */
  gearRotorInsideMs: 10_000,
  /** 보이드 「사건의 지평선」: 본체와 120~170px 거리 연속 유지 */
  voidBandHoldMs: 7_500,
  voidBandMinPx: 120,
  voidBandMaxPx: 170,
  /** 크로노 「시간의 틈새」: 폭주 진입 시점 HP */
  chronoHpAtRampageEntry: 1,
} as const;

const FRAME_MS = 1000 / 60;

function framesToMs(frames: number): number {
  return Math.round(frames * FRAME_MS);
}

// ── H-02 기어 나이트 「완벽한 톱니바퀴」 ────────────────────────────────

export interface RotorTrackerInput {
  /** 이번 프레임에 플레이어가 어떤 회전기어의 내부 원반 안에 있는가 */
  inside: boolean;
  /** 게임이 실제로 한 프레임 진행됐는가(보스 턴 + !frozen) */
  active: boolean;
  /**
   * 현재 접촉 중인 회전기어의 식별자(회전기어 객체 자체). 구간이 바뀌면 이전 구간의
   * "피해 이후 무효" 상태가 풀린다. 회전기어가 없으면 null.
   */
  segmentKey: unknown;
  /** 이번 프레임에 HP가 실제로 줄었는가 */
  hpLostThisFrame: boolean;
}

export interface RotorTrackerResult {
  insideMs: number;
  insideFrames: number;
}

/**
 * 회전기어 내부 체류 누적기.
 *
 * 누적 정책(승인 A3): 피해 프레임부터 **그 회전기어 구간이 끝날 때까지만** 무효.
 * 앞서 쌓은 유효 누적은 유지한다.
 */
export function createRotorTracker() {
  let insideFrames = 0;
  let currentSegment: unknown = null;
  let invalidSegment: unknown = null;
  let hasInvalidSegment = false;

  return {
    step(input: RotorTrackerInput): void {
      if (input.segmentKey !== currentSegment) {
        // 새 회전기어 구간: 이전 구간의 피해 무효 상태를 들고 가지 않는다.
        currentSegment = input.segmentKey;
        hasInvalidSegment = false;
        invalidSegment = null;
      }
      if (input.hpLostThisFrame) {
        hasInvalidSegment = true;
        invalidSegment = input.segmentKey;
      }
      const segmentInvalid = hasInvalidSegment && invalidSegment === input.segmentKey;
      // 회전기어가 없는 프레임(구간 식별자 null)은 내부가 아니다 — 누적하지 않는다.
      const hasSegment = input.segmentKey !== null && input.segmentKey !== undefined;
      if (input.active && hasSegment && input.inside && !segmentInvalid) insideFrames += 1;
    },
    result(): RotorTrackerResult {
      return { insideFrames, insideMs: framesToMs(insideFrames) };
    },
  };
}

// ── H-03 보이드 「사건의 지평선」 ────────────────────────────────────────

export interface VoidBandTrackerInput {
  /** 본체와의 거리가 밴드(120~170px) 안인가 */
  inBand: boolean;
  /** 게임이 실제로 한 프레임 진행됐는가 */
  active: boolean;
  /** 이번 프레임에 HP가 실제로 줄었는가 */
  damaged: boolean;
}

export interface VoidBandTrackerResult {
  holdMs: number;
  bestHoldMs: number;
  everDamaged: boolean;
}

/**
 * 거리 밴드 연속 유지 판정기.
 * - 밴드 이탈 시 연속 타이머는 0으로 초기화한다(설계 확정 사항).
 * - 일시정지·반격 창처럼 프레임이 진행되지 않는 구간은 타이머를 **멈춰 둔다**(끊지 않는다).
 * - 피해는 한 번이라도 발생하면 복구되지 않는다(`everDamaged`).
 */
export function createVoidBandTracker() {
  let holdFrames = 0;
  let bestFrames = 0;
  let everDamaged = false;

  return {
    step(input: VoidBandTrackerInput): void {
      if (input.damaged) everDamaged = true;
      if (!input.active) return;
      if (input.inBand) {
        holdFrames += 1;
        if (holdFrames > bestFrames) bestFrames = holdFrames;
      } else {
        holdFrames = 0;
      }
    },
    result(): VoidBandTrackerResult {
      return { holdMs: framesToMs(holdFrames), bestHoldMs: framesToMs(bestFrames), everDamaged };
    },
  };
}

// ── H-01 크로노 「시간의 틈새」 ─────────────────────────────────────────

export interface ChronoRampageTrackerResult {
  hpAtRampageEntry: number | null;
}

/**
 * 폭주 진입 시점의 HP를 한 번만 캡처한다(`startRampage()`가 유일한 진입 지점).
 * "폭주 중 HP 1 유지" 같은 문서에 없는 추가 조건은 두지 않는다 — HP 1에서는
 * 어떤 피해라도 즉시 패배하므로 결과적으로 강제된다.
 */
export function createChronoRampageTracker() {
  let hpAtEntry: number | null = null;

  return {
    onRampageEntry(hp: number): void {
      if (hpAtEntry === null) hpAtEntry = hp;
    },
    result(): ChronoRampageTrackerResult {
      return { hpAtRampageEntry: hpAtEntry };
    },
  };
}

// ── 지급 조건 (순수 함수) ────────────────────────────────────────────────

export interface AchievementContext {
  /** 연습 모드는 어떤 업적도 지급하지 않는다 */
  isPractice: boolean;
  outcome: 'victory' | 'defeat';
  difficulty: string;
}

/** 기어 나이트: 불가능 · 회전기어 내부 누적 10초 · 해당 전투 클리어 */
export function evaluateGearRotorAchievement(ctx: AchievementContext, insideMs: number): boolean {
  return !ctx.isPractice
    && ctx.outcome === 'victory'
    && ctx.difficulty === 'impossible'
    && insideMs >= ACHIEVEMENT_THRESHOLDS.gearRotorInsideMs;
}

/** 보이드: 어려움 전용 · 밴드 7.5초 연속 · 무피격 클리어 */
export function evaluateVoidAchievement(ctx: AchievementContext, holdMs: number, everDamaged: boolean): boolean {
  return !ctx.isPractice
    && ctx.outcome === 'victory'
    && ctx.difficulty === 'hard'
    && !everDamaged
    && holdMs >= ACHIEVEMENT_THRESHOLDS.voidBandHoldMs;
}

/** 크로노: 불가능 · 폭주 진입 HP 정확히 1 · 해당 전투 클리어 */
export function evaluateChronoAchievement(ctx: AchievementContext, hpAtRampageEntry: number | null): boolean {
  return !ctx.isPractice
    && ctx.outcome === 'victory'
    && ctx.difficulty === 'impossible'
    && hpAtRampageEntry === ACHIEVEMENT_THRESHOLDS.chronoHpAtRampageEntry;
}

/** 보이드 거리 밴드 판정. 경계값(120·170)은 포함이다. */
export function isVoidBandDistance(distance: number): boolean {
  return distance >= ACHIEVEMENT_THRESHOLDS.voidBandMinPx && distance <= ACHIEVEMENT_THRESHOLDS.voidBandMaxPx;
}
