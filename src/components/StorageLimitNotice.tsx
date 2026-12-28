import { storageLimitNotice } from '../lib/storageLockEnvironment';

/**
 * Web Locks를 명확히 미지원하는 브라우저에만 보이는 기록·업적 저장 한계 안내 (CMD-20261225-028).
 * 타이틀 기록 영역과 4보스 결과 화면이 이 컴포넌트 하나로 같은 문구·정책을 쓴다.
 * - 정상 지원·상태 불명확 환경에서는 아무것도 그리지 않는다(불필요한 경고 0).
 * - 저장소 읽기/쓰기·리스너·타이머 없음 — 순수 동기 환경 확인만 한다.
 */
export default function StorageLimitNotice({ className = '' }: { className?: string }) {
  const notice = storageLimitNotice();
  if (!notice) return null;
  return (
    <div
      role="note"
      className={`rounded-lg border border-amber-500/25 bg-amber-500/5 px-3 py-2 text-left text-[11px] leading-relaxed text-amber-100/80 break-keep ${className}`}
    >
      <p className="font-bold text-amber-200/90">{notice.title}</p>
      <p className="mt-0.5">{notice.body}</p>
    </div>
  );
}
