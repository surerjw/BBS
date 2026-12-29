/**
 * CMD-20261225-059 P2 — 전투 결과 성장 비교 순수 함수(부수효과·저장 접근 0).
 *
 * - 판정의 단일 출처는 bestRecords.isBetter() 다. 최고 기록 갱신 여부를 다시 계산하지 않는다.
 * - previousBest 는 '제출 직전 해당 탭이 확인한 동일 키 최고 기록 스냅숏'이다(제출 후 상태 변화로 덮어쓰지 않는다).
 * - 이 함수는 렌더 시점의 outcome(isNewBest·best 는 reconcile 반영값)을 읽는다. 다른 탭의 더 높은 기록이 확인되어
 *   isNewBest 가 false 로 수렴하면 성장 주장을 즉시 철회하고, 실제 최신 최고(outcome.best) 기준 동률/미달로 재분류한다.
 * - 읽기 전용(readOnly)·유효하지 않은 제출(thisRun=null)은 비교를 표시하지 않는다(unavailable).
 * - 이전 기록을 확인할 수 없었던 제출(previousReadable=false, 예: 손상 원문·저장소 불가)은 최초 기록이나
 *   '최고 기록 갱신!'으로 표시하지 않고 unconfirmed('이번 전투 기록' + '기존 기록과 비교할 수 없습니다.')로 분류한다
 *   (CMD-20261225-060 P0-A). previousReadable 은 제출 전 상태 스냅숏이며 제출 후 정상화·reconcile로 바뀌지 않는다).
 * - 실제 밀리초 값으로만 비교한다. 초 단위 표시가 같아도 값이 다르면 동률이 아니다.
 * - reachVersion(v1 구 기준 / v2 사이클·단계)이 다르면 도달 증가량·화살표를 만들지 않는다(reachComparable=false).
 * - clearTime 은 미래 호환용이다(실제 생성 경로 없음): 시간이 짧을수록 우수, 같으면 hpLeft 큰 쪽.
 */
import { isBetter, type BestEntry, type BestRecordOutcome } from './bestRecords';

export const GROWTH_FIRST_LABEL = '최초 기록';
export const GROWTH_FIRST_DETAIL = '비교할 이전 기록 없음';
export const GROWTH_NEW_BEST_LABEL = '최고 기록 갱신!';
export const GROWTH_TIE_LABEL = '이번 기록은 최고와 동률입니다.';
export const GROWTH_UNCONFIRMED_LABEL = '이번 전투 기록';
export const GROWTH_UNCONFIRMED_DETAIL = '기존 기록과 비교할 수 없습니다.';

export type GrowthComparison =
  | { kind: 'unavailable' }
  | { kind: 'unconfirmed'; thisRun: BestEntry }
  | { kind: 'first'; thisRun: BestEntry }
  | {
    kind: 'improved';
    previousBest: BestEntry;
    thisRun: BestEntry;
    /** 시간 변화 사실: thisRun.survivalMs − previousBest.survivalMs (생존은 +가 향상, clearTime 은 −가 향상) */
    elapsedDeltaMs: number;
    timeImproved: boolean;
    reachComparable: boolean;
    reachImproved: boolean;
    hpLeftImproved: boolean;
  }
  | { kind: 'tie'; best: BestEntry; thisRun: BestEntry }
  | { kind: 'missed'; best: BestEntry; thisRun: BestEntry; elapsedDeltaMs: number; reachComparable: boolean };

export type GrowthOutcomeInput = Pick<
  BestRecordOutcome,
  'previousBest' | 'thisRun' | 'previousReadable' | 'isNewBest' | 'readOnly' | 'best'
>;

/** 완전한 동률: 서로 우월하지 않다(isBetter 단일 출처). metric 이 다르면 비교 대상이 아니다. */
export function isGrowthTie(a: BestEntry, b: BestEntry): boolean {
  if (a.metric !== b.metric) return false;
  return !isBetter(a, b) && !isBetter(b, a);
}

/** 도달 비교는 같은 기준(reachVersion)일 때만 허용한다. */
export function isReachComparable(a: BestEntry, b: BestEntry): boolean {
  return a.reachVersion === b.reachVersion;
}

/** 같은 기준에서의 도달 상승 여부(cycle → stage 순). 기준이 다르면 false. */
export function isReachImproved(previous: BestEntry, thisRun: BestEntry): boolean {
  if (!isReachComparable(previous, thisRun)) return false;
  return thisRun.cycle > previous.cycle || (thisRun.cycle === previous.cycle && thisRun.stage > previous.stage);
}

export function compareGrowth(outcome: GrowthOutcomeInput): GrowthComparison {
  const thisRun = outcome.thisRun;
  // 읽기 전용·유효하지 않은 제출(thisRun=null)에서는 성장 비교를 표시하지 않는다.
  if (outcome.readOnly || !thisRun) return { kind: 'unavailable' };
  // 제출 전 기록을 확인할 수 없었던 경우(손상 원문·저장소 불가) — 최초 기록·최고 기록 갱신으로 오인시키지 않는다.
  if (!outcome.previousReadable) return { kind: 'unconfirmed', thisRun };

  if (outcome.isNewBest) {
    const previous = outcome.previousBest;
    if (!previous) return { kind: 'first', thisRun };
    if (!isBetter(thisRun, previous)) {
      // 방어: isNewBest 표시와 isBetter 판정이 어긋나면 갱신·성장 주장을 하지 않는다.
      if (isGrowthTie(thisRun, previous)) return { kind: 'tie', best: previous, thisRun };
      return {
        kind: 'missed',
        best: previous,
        thisRun,
        elapsedDeltaMs: thisRun.survivalMs - previous.survivalMs,
        reachComparable: isReachComparable(previous, thisRun),
      };
    }
    const elapsedDeltaMs = thisRun.survivalMs - previous.survivalMs;
    return {
      kind: 'improved',
      previousBest: previous,
      thisRun,
      elapsedDeltaMs,
      timeImproved: previous.metric === 'clearTime' ? elapsedDeltaMs < 0 : elapsedDeltaMs > 0,
      reachComparable: isReachComparable(previous, thisRun),
      reachImproved: isReachImproved(previous, thisRun),
      hpLeftImproved: previous.metric === 'clearTime' && elapsedDeltaMs === 0 && thisRun.hpLeft > previous.hpLeft,
    };
  }

  // 갱신되지 않음(또는 다른 탭 기록에 밀려 철회됨) — 실제 최신 최고(outcome.best)와 비교한다.
  const best = outcome.best;
  if (!best) return { kind: 'unavailable' };
  if (isGrowthTie(thisRun, best)) return { kind: 'tie', best, thisRun };
  return {
    kind: 'missed',
    best,
    thisRun,
    elapsedDeltaMs: thisRun.survivalMs - best.survivalMs,
    reachComparable: isReachComparable(best, thisRun),
  };
}

/**
 * 시간 변화 사실 표기: +31초 / −31초 / +0.4초 / +0.1초 미만 / +1분 5초.
 * 1초 미만 향상을 +0초로 표시하지 않는다(100ms 미만은 0.1초 미만으로 표기).
 */
export function formatGrowthDelta(elapsedDeltaMs: number): string {
  const rounded = Math.round(elapsedDeltaMs);
  if (rounded === 0) return '±0초';
  const sign = rounded < 0 ? '−' : '+';
  const ms = Math.abs(rounded);
  if (ms < 1000) {
    if (ms < 100) return `${sign}0.1초 미만`;
    return `${sign}${(Math.floor(ms / 100) / 10).toFixed(1)}초`;
  }
  const totalSeconds = Math.floor(ms / 1000);
  if (totalSeconds < 60) return `${sign}${totalSeconds}초`;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return seconds === 0 ? `${sign}${minutes}분` : `${sign}${minutes}분 ${seconds}초`;
}
