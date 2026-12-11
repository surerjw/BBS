import { useEffect, useState } from 'react';

/**
 * MH-01: 가로·저높이 화면 판정.
 *
 * 가로로 눕힌 폰(예: 640×360)에서는 480px 아레나를 세로 레이아웃에 담을 수 없어
 * 아레나가 잘린 채 전투가 진행된다. 이번 수정은 "가로 완전 지원"이 아니라
 * "세로 모드로 돌려 달라"는 안내 방식이므로, 해당 화면에서는 전투를 멈추고
 * 안내 화면만 보여 준다. (GPT CMD-20261211-022 C 통과 조건)
 *
 * - 데스크톱(높이 540px 초과)과 세로 화면은 이 판정에 걸리지 않는다.
 */
const QUERY = '(orientation: landscape) and (max-height: 540px)';

export function useLandscapeGate(): boolean {
  const [active, setActive] = useState(() => (typeof window === 'undefined' ? false : window.matchMedia(QUERY).matches));

  useEffect(() => {
    const mq = window.matchMedia(QUERY);
    const onChange = () => setActive(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return active;
}
