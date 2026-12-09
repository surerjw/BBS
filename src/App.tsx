import { useState } from 'react';
import TitleScreen from './components/TitleScreen';
import BossBattle from './components/BossBattle';
import GearKnightBattle from './components/GearKnightBattle';
import type { Difficulty } from './game/types';

export type BossId = 'chrono' | 'gearknight';

function App() {
  const [screen, setScreen] = useState<'title' | BossId>('title');
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');

  return screen === 'title' ? (
    <TitleScreen onStart={(boss, d) => { setDifficulty(d); setScreen(boss); }} />
  ) : screen === 'chrono' ? (
    <BossBattle onExit={() => setScreen('title')} difficulty={difficulty} />
  ) : (
    <GearKnightBattle onExit={() => setScreen('title')} difficulty={difficulty} />
  );
}

export default App;
