/**
 * CMD-20261225-026 조건 2② — 실제 App 컴포넌트의 업적/기록 구독 중복 등록 검증용 진단 번들 엔트리.
 * 프로덕션 코드가 아니라 테스트 하네스가 esbuild 로 번들하는 전용 엔트리다(운영 번들에 포함되지 않음).
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from '../src/App';
import { getAchievementSubscriberCount, subscribeAchievements } from '../src/lib/achievements';
import { getBestRecordsSubscriberCount } from '../src/lib/bestRecords';

declare global {
  interface Window {
    __subDiag?: {
      achCount: () => number;
      recCount: () => number;
      subscribeNoop: () => () => void;
    };
  }
}

window.__subDiag = {
  achCount: () => getAchievementSubscriberCount(),
  recCount: () => getBestRecordsSubscriberCount(),
  subscribeNoop: () => subscribeAchievements(() => {}),
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
