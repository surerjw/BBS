import { useEffect, useState } from 'react';
import TitleScreen from './components/TitleScreen';
import BossBattle from './components/BossBattle';
import GearKnightBattle from './components/GearKnightBattle';
import VoidBattle from './components/VoidBattle';
import { sound } from './game/sound';
import type { BossId } from './game/types';
import { toOption, type BattleLaunch, type DifficultyOption } from './game/modes';
import { ensureSession, syncBestRecords } from './lib/auth';

function App() {
  const [screen, setScreen] = useState<'title' | BossId>('title');
  // 실행 기술서 하나로 난이도·모드·연습 설정을 넘긴다(B-07 캐스팅 제거).
  const [launch, setLaunch] = useState<BattleLaunch>({ bossId: 'chrono', mode: 'normal', difficulty: 'normal' });
  // 타이틀로 돌아왔을 때 직전 선택(난이도 카드)을 그대로 복원한다(B-04).
  const [option, setOption] = useState<DifficultyOption>('normal');

  // 인증 플래그가 켜진 배포에서만 익명 세션을 준비하고, 로컬 최고 기록 업로드 대기열을 비운다.
  // 두 기능은 기본 false이므로 현재 빌드에서는 네트워크 요청이 발생하지 않는다.
  useEffect(() => {
    let active = true;
    void ensureSession()
      .then(() => {
        if (active) return syncBestRecords();
        return undefined;
      })
      .catch((error: unknown) => console.warn('[auth] 초기 동기화 준비 실패', error));
    return () => {
      active = false;
    };
  }, []);

  // 화면마다 다른 BGM. 같은 곡이면 엔진이 무시하고, 곡이 바뀌면 크로스페이드한다.
  useEffect(() => {
    sound.setBgm(screen === 'title' ? 'title' : screen === 'chrono' ? 'chrono' : screen === 'gearknight' ? 'gearknight' : 'void');
  }, [screen]);

  const start = (next: BattleLaunch) => {
    setLaunch(next);
    setOption(toOption(next));
    setScreen(next.bossId);
  };

  return screen === 'title' ? (
    <TitleScreen initialBoss={launch.bossId} initialOption={option} onStart={start} />
  ) : screen === 'chrono' ? (
    <BossBattle onExit={() => setScreen('title')} launch={launch} />
  ) : screen === 'gearknight' ? (
    <GearKnightBattle onExit={() => setScreen('title')} launch={launch} />
  ) : (
    <VoidBattle onExit={() => setScreen('title')} launch={launch} />
  );
}

export default App;
