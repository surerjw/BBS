import type { BossId } from '../game/types';
import { formatDuration, formatReach } from '../game/modes';
import type { BestEntry, BestRecordOutcome } from '../lib/bestRecords';
import {
  compareGrowth,
  formatGrowthDelta,
  GROWTH_FIRST_DETAIL,
  GROWTH_FIRST_LABEL,
  GROWTH_NEW_BEST_LABEL,
  GROWTH_TIE_LABEL,
} from '../lib/recordsGrowth';

/**
 * CMD-20261225-059 P2 — 무한모드 결과 화면의 성장 비교 줄(4보스 공용).
 * - 최고 기록 갱신/최초 기록/동률/미달/비교 불가를 render 시점 outcome 으로 판정한다(reconcile 반영값).
 * - 저장 상태 라벨·읽기 전용 안내는 기존 결과 화면이 그대로 담당한다(영구 저장 확정을 주장하는 문구 0).
 */
function bestRecordLine(bossId: BossId, best: BestEntry | null): string {
  if (!best) return '최고 기록 —';
  return `최고 기록 ${formatDuration(best.survivalMs)} · ${formatReach(bossId, best.cycle, best.stage, best.reachVersion)}`;
}

export default function ResultGrowth({ bossId, outcome, idleClassName }: {
  bossId: BossId;
  outcome: BestRecordOutcome;
  idleClassName: string;
}) {
  const growth = compareGrowth(outcome);

  if (growth.kind === 'unavailable') {
    // 기존 계약 그대로: 갱신이면 '최고 기록 갱신!', 아니면 확인 가능한 최고 기록만(성장 비교·수치 없음).
    // 읽기 전용으로 전이된 경우에는 확정 갱신 표시를 하지 않는다(읽기 전용 안내는 기존 결과 화면이 담당).
    return (
      <p className={outcome.isNewBest && !outcome.readOnly ? 'font-bold text-amber-300' : idleClassName}>
        {outcome.isNewBest && !outcome.readOnly ? GROWTH_NEW_BEST_LABEL : bestRecordLine(bossId, outcome.best)}
      </p>
    );
  }

  if (growth.kind === 'first') {
    return (
      <>
        <p className="font-bold text-amber-300">{GROWTH_FIRST_LABEL}</p>
        <p className="text-xs font-normal text-amber-200/70">{GROWTH_FIRST_DETAIL}</p>
      </>
    );
  }

  if (growth.kind === 'improved') {
    const prev = growth.previousBest;
    const cur = growth.thisRun;
    const prevReach = formatReach(bossId, prev.cycle, prev.stage, prev.reachVersion);
    const curReach = formatReach(bossId, cur.cycle, cur.stage, cur.reachVersion);
    const timeWord = cur.metric === 'clearTime' ? '기록 시간' : '생존 시간';
    const timeLine = growth.elapsedDeltaMs === 0
      ? `이전 최고 ${formatDuration(prev.survivalMs)} → 이번 ${formatDuration(cur.survivalMs)} (${timeWord} 동일)`
      : `이전 최고 ${formatDuration(prev.survivalMs)} → 이번 ${formatDuration(cur.survivalMs)} (${formatGrowthDelta(growth.elapsedDeltaMs)})`;
    // 시간 증가 없이 도달로 갱신된 경우 도달 성과를 강조한다(+0초 표시 금지).
    const reachOnly = !growth.timeImproved;
    return (
      <>
        <p className="font-bold text-amber-300">{GROWTH_NEW_BEST_LABEL}</p>
        <p className="text-amber-100/90">{timeLine}</p>
        {cur.metric !== 'clearTime' && (growth.reachComparable ? (
          growth.reachImproved ? (
            <p className={reachOnly ? 'font-bold text-amber-300' : 'text-amber-200'}>
              도달 {prevReach} → {curReach}
            </p>
          ) : (
            <p className="text-xs font-normal text-amber-200/70">도달 동일 · {curReach}</p>
          )
        ) : (
          <p className="text-xs font-normal text-amber-200/70">도달 비교 없음 — 이전 최고 {prevReach} · 이번 {curReach}</p>
        ))}
        {growth.hpLeftImproved && (
          <p className="text-amber-200">남은 HP {prev.hpLeft} → {cur.hpLeft}</p>
        )}
      </>
    );
  }

  if (growth.kind === 'tie') {
    return (
      <>
        <p className={idleClassName}>{bestRecordLine(bossId, growth.best)}</p>
        <p className="text-xs font-normal text-amber-200/70">{GROWTH_TIE_LABEL}</p>
      </>
    );
  }

  // missed — 이번 기록은 기존 최고에 미달. 상승 표현·갱신 문구를 쓰지 않는다.
  const detail = growth.elapsedDeltaMs !== 0
    ? `기존 최고 대비 ${formatGrowthDelta(growth.elapsedDeltaMs)}`
    : growth.reachComparable
      ? `생존 시간은 최고와 같습니다 · 최고 도달 ${formatReach(bossId, growth.best.cycle, growth.best.stage, growth.best.reachVersion)}`
      : '생존 시간은 최고와 같습니다 · 도달 기준이 달라 비교하지 않습니다';
  return (
    <>
      <p className={idleClassName}>{bestRecordLine(bossId, growth.best)}</p>
      <p className="text-xs font-normal text-amber-200/70">{detail}</p>
    </>
  );
}
