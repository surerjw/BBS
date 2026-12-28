/**
 * Web Locks 저장 잠금 환경 공용 판별 (CMD-20261225-028).
 *
 * `bestRecords.ts`·`achievements.ts` 가 각자 복제하던 `navigator.locks` 판별을 한곳으로 모아
 * 저장 경로와 안내가 같은 분류를 쓰도록 한다.
 * - 이 모듈의 판별은 `navigator.locks` 접근과 `request` 함수 여부만 동기 조회한다.
 *   락 요청·저장소 읽기/쓰기·리스너·타이머를 만들지 않는다(불필요한 락·저장 0).
 */

/**
 * navigator.locks 환경 분류.
 * - available: LockManager.request 를 쓸 수 있다 → 반드시 락 안에서만 저장 키를 쓴다.
 * - unsupported: navigator·navigator.locks 자체가 없다(구형 브라우저·Node) → 기존 동기 RMW 폴백(best-effort).
 * - unclear: navigator/locks/request 접근이 던지거나 request 가 함수가 아니다 → **상태 불명확으로 보고 락 없이 쓰지 않는다**.
 *   (CMD-20261225-029 P0: navigator 접근 예외를 unsupported 로 오판해 무락 쓰기를 허용하지 않는다.
 *    navigator.locks.request getter 예외도 UI 렌더를 포함한 어떤 호출부로도 전파하지 않는다.)
 */
export type LockEnvironment =
  | { kind: 'available'; locks: LockManager }
  | { kind: 'unsupported' }
  | { kind: 'unclear' };

export function lockEnvironment(): LockEnvironment {
  let nav: unknown;
  try {
    nav = (globalThis as unknown as { navigator?: unknown }).navigator;
  } catch {
    // navigator 접근 자체가 던지면 Web Locks 미지원을 "명확히" 알 수 없다 → fail-closed(unclear).
    return { kind: 'unclear' };
  }
  if (!nav || typeof nav !== 'object') return { kind: 'unsupported' };
  let locks: unknown;
  try {
    locks = (nav as { locks?: unknown }).locks;
  } catch {
    return { kind: 'unclear' };
  }
  if (locks === undefined || locks === null) return { kind: 'unsupported' };
  let request: unknown;
  try {
    request = (locks as { request?: unknown }).request;
  } catch {
    // request 속성 getter 예외도 예외를 밖으로 전파하지 않고 불명확으로 분류한다.
    return { kind: 'unclear' };
  }
  if (typeof request !== 'function') return { kind: 'unclear' };
  return { kind: 'available', locks: locks as LockManager };
}

/** 미지원 환경(navigator.locks 없음)만 기존 동기 폴백을 허용한다. */
export function isLegacySyncAllowed(): boolean {
  return lockEnvironment().kind === 'unsupported';
}

/**
 * Web Locks를 **명확히 미지원**하는 환경에만 보여 줄 기록·업적 저장 한계 안내(완화 조치).
 * - available(정상 지원): null — 기존 UI 유지, 불필요한 경고 0.
 * - unclear(지원 여부 불명확): null — 기존 fail-closed와 저장 보류 안내 유지.
 * - unsupported: 다중 탭 감지 여부와 관계없이 한계 안내를 표시한다(다중 탭 완전 감지 보장 없음).
 * 저장 안전성 자체의 해결이 아니며, 저장 구조·값을 바꾸지 않는 읽기 전용 안내다.
 */
export const STORAGE_LIMIT_NOTICE_TITLE = '기록 및 업적 저장 안내';
export const STORAGE_LIMIT_NOTICE_BODY = '이 브라우저에서는 게임을 여러 탭에서 동시에 실행하면 기록이나 업적이 유실될 수 있습니다. 원활한 저장을 위해 게임을 한 탭에서만 이용해 주세요.';

export interface StorageLimitNoticeContent {
  title: string;
  body: string;
}

export function storageLimitNotice(): StorageLimitNoticeContent | null {
  if (lockEnvironment().kind !== 'unsupported') return null;
  return { title: STORAGE_LIMIT_NOTICE_TITLE, body: STORAGE_LIMIT_NOTICE_BODY };
}
