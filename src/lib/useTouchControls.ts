import { useEffect, useRef, useState } from 'react';

const TOUCH_QUERY = '(pointer: coarse), (hover: none)';

/**
 * 터치 입력이 있는 기기에서만 true.
 * - 손가락(거친 포인터) 기기이거나 hover가 없는 기기면 처음부터 표시한다.
 * - PC라도 화면을 터치하면 그때부터 표시한다.
 */
export function useTouchControls(): boolean {
  const touchedRef = useRef(false);
  const [show, setShow] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia(TOUCH_QUERY).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia(TOUCH_QUERY);
    const sync = () => setShow(query.matches || touchedRef.current);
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

  return show;
}
