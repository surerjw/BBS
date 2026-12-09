import { useState } from 'react';
import TitleScreen from './components/TitleScreen';
import BossBattle from './components/BossBattle';
import type { Difficulty } from './game/types';

function App() {
  const [screen, setScreen] = useState<'title' | 'boss'>('title');
  const [difficulty, setDifficulty] = useState<Difficulty | 'infinite'>('normal');

  return screen === 'title' ? (
    <TitleScreen onStart={(d) => { setDifficulty(d); setScreen('boss'); }} />
  ) : (
    <BossBattle onExit={() => setScreen('title')} difficulty={difficulty} />
  );
}

export default App;
