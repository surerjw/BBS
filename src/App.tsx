import { useEffect, useState } from 'react';
import TitleScreen from './components/TitleScreen';
import BossBattle from './components/BossBattle';
import GearKnightBattle from './components/GearKnightBattle';
import { sound } from './game/sound';
import type { Difficulty, AttackKind } from './game/types';
import type { GearAttackKind, PracticeTier } from './game/gearKnight';

export type BossId = 'chrono' | 'gearknight';

function App() {
  const [screen, setScreen] = useState<'title' | BossId>('title');
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const [lastBoss, setLastBoss] = useState<BossId>('chrono');
  const [practicePattern, setPracticePattern] = useState<GearAttackKind | AttackKind | undefined>(undefined);
  const [practiceTier, setPracticeTier] = useState<PracticeTier>('basic');

  // 화면마다 다른 BGM. 같은 곡이면 엔진이 무시하고, 곡이 바뀌면 크로스페이드한다.
  useEffect(() => {
    sound.setBgm(screen === 'title' ? 'title' : screen === 'chrono' ? 'chrono' : 'gearknight');
  }, [screen]);

  return screen === 'title' ? (
    <TitleScreen initialBoss={lastBoss} onStart={(boss, d, pattern, tier) => { setLastBoss(boss); setDifficulty(d); setPracticePattern(pattern); setPracticeTier(tier ?? 'basic'); setScreen(boss); }} />
  ) : screen === 'chrono' ? (
    <BossBattle onExit={() => setScreen('title')} difficulty={difficulty} practicePattern={practicePattern as AttackKind | undefined} practiceTier={practiceTier} />
  ) : (
    <GearKnightBattle onExit={() => setScreen('title')} difficulty={difficulty} practicePattern={practicePattern as GearAttackKind | undefined} practiceTier={practiceTier} />
  );
}

export default App;
