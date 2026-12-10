import { useState } from 'react';
import TitleScreen from './components/TitleScreen';
import BossBattle from './components/BossBattle';
import GearKnightBattle from './components/GearKnightBattle';
import type { Difficulty } from './game/types';
import type { GearAttackKind, PracticeTier } from './game/gearKnight';

export type BossId = 'chrono' | 'gearknight';

function App() {
  const [screen, setScreen] = useState<'title' | BossId>('title');
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const [lastBoss, setLastBoss] = useState<BossId>('chrono');
  const [practicePattern, setPracticePattern] = useState<GearAttackKind | undefined>(undefined);
  const [practiceTier, setPracticeTier] = useState<PracticeTier>('basic');

  return screen === 'title' ? (
    <TitleScreen initialBoss={lastBoss} onStart={(boss, d, pattern, tier) => { setLastBoss(boss); setDifficulty(d); setPracticePattern(pattern); setPracticeTier(tier ?? 'basic'); setScreen(boss); }} />
  ) : screen === 'chrono' ? (
    <BossBattle onExit={() => setScreen('title')} difficulty={difficulty} />
  ) : (
    <GearKnightBattle onExit={() => setScreen('title')} difficulty={difficulty} practicePattern={practicePattern} practiceTier={practiceTier} />
  );
}

export default App;
