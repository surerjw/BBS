import { useEffect, useState } from 'react';
import { sound } from '../game/sound';

/** 사운드 설정(음소거·음량)을 React 상태로 구독한다. */
export function useSoundSettings() {
  const [settings, setSettings] = useState(() => sound.getSettings());
  useEffect(() => sound.subscribe(() => setSettings(sound.getSettings())), []);
  return settings;
}
