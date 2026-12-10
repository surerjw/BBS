import { useEffect, useRef, useState } from 'react';
import { getGameSettings, type JoystickMode } from './settings';

const TOUCH_QUERY = '(pointer: coarse), (hover: none)';
const MOBILE_UA = /android|iphone|ipad|ipod|mobile/i;

/** 손가락 입력이 기본인 기기인지(또는 모바일 브라우저인지) 판단한다. */
function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.matchMedia === 'function' && window.matchMedia(TOUCH_QUERY).matches) {
    return true;
  }
  // 미디어 쿼리가 거친 포인터를 보고하지 않는 모바일 브라우저를 위한 보조 판별
  return navigator.maxTouchPoints > 0 && MOBILE_UA.test(navigator.userAgent);
}

/**
 * 조이스틱 표시 여부.
 * - auto: 터치 입력이 있는 기기에서만 true. PC라도 화면을 터치하면 그때부터 표시한다.
 * - always: 기기와 무관하게 항상 표시한다.
 * - off: 터치 기기에서도 숨긴다.
 * 모드를 넘기지 않으면 설정 모달의 값(기본 auto)을 따른다.
 */
export function useTouchControls(mode?: JoystickMode): boolean {
  const touchedRef = useRef(false);
  const [show, setShow] = useState<boolean>(detectTouchDevice);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia(TOUCH_QUERY);
    const sync = () => setShow(query.matches || touchedRef.current || detectTouchDevice());
    sync();
    query.addEventListener?.('change', sync);

    const markTouch = () => {
      touchedRef.current = true;
      setShow(true);
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === 'touch') markTouch();
    };

    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('touchstart', markTouch, { passive: true });
    return () => {
      query.removeEventListener?.('change', sync);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('touchstart', markTouch);
    };
  }, []);

  const resolved = mode ?? getGameSettings().joystickMode;
  if (resolved === 'always') return true;
  if (resolved === 'off') return false;
  return show;
}
