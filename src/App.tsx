import { useEffect, useState } from 'react';
import TitleScreen from './components/TitleScreen';
import BossBattle from './components/BossBattle';
import GearKnightBattle from './components/GearKnightBattle';
import VoidBattle from './components/VoidBattle';
import MirrorBattle from './components/MirrorBattle';
import GlitchBattle from './components/GlitchBattle';
import { sound } from './game/sound';
import type { BossId } from './game/types';
import { toOption, type BattleLaunch, type DifficultyOption } from './game/modes';
import { parsePlaytestLaunch } from './game/playtest';

function App() {
  // `?playtest=8|10|12`로 들어오면 타이틀을 건너뛰고 Gear Knight 관찰 모드로 바로 시작한다.
  // 그 밖의 값·파라미터 없음이면 `null`이라 기존 동작과 완전히 같다.
  const [playtestLaunch] = useState<BattleLaunch | null>(() => parsePlaytestLaunch(window.location.search));
  const [screen, setScreen] = useState<'title' | BossId>(playtestLaunch ? playtestLaunch.bossId : 'title');
  // 실행 기술서 하나로 난이도·모드·연습 설정을 넘긴다(B-07 캐스팅 제거).
  const [launch, setLaunch] = useState<BattleLaunch>(
    playtestLaunch ?? { bossId: 'chrono', mode: 'normal', difficulty: 'normal' },
  );
  // 타이틀로 돌아왔을 때 직전 선택(난이도 카드)을 그대로 복원한다(B-04).
  const [option, setOption] = useState<DifficultyOption>('normal');

  // 화면마다 다른 BGM. 같은 곡이면 엔진이 무시하고, 곡이 바뀌면 크로스페이드한다.
  useEffect(() => {
    sound.setBgm(
      screen === 'title'
        ? 'title'
        : screen === 'chrono'
          ? 'chrono'
          : screen === 'gearknight'
            ? 'gearknight'
            : screen === 'void'
              ? 'void'
              : screen === 'glitch'
                ? 'glitch'
                : 'mirror',
    );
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
  ) : screen === 'void' ? (
    <VoidBattle onExit={() => setScreen('title')} launch={launch} />
  ) : screen === 'glitch' ? (
    <GlitchBattle onExit={() => setScreen('title')} launch={launch} />
  ) : (
    <MirrorBattle onExit={() => setScreen('title')} launch={launch} />
  );
}

export default App;
