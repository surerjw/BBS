import { useSyncExternalStore } from 'react';

/** 모바일 조이스틱 표시 방식 */
export type JoystickMode = 'auto' | 'always' | 'off';

export type GameSettings = {
  /** 자동(터치 기기에서만) / 항상 표시 / 항상 숨김 */
  joystickMode: JoystickMode;
  /** 화면 흔들림·플래시·테두리 맥동 같은 연출 사용 */
  screenEffects: boolean;
};

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  joystickMode: 'auto',
  screenEffects: true,
};

const KEY = 'clocktower.settings.v1';

function load(): GameSettings {
  if (typeof window === 'undefined') return DEFAULT_GAME_SETTINGS;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return DEFAULT_GAME_SETTINGS;
    const saved = JSON.parse(raw) as Partial<GameSettings>;
    return {
      joystickMode:
        saved.joystickMode === 'auto' || saved.joystickMode === 'always' || saved.joystickMode === 'off'
          ? saved.joystickMode
          : DEFAULT_GAME_SETTINGS.joystickMode,
      screenEffects:
        typeof saved.screenEffects === 'boolean' ? saved.screenEffects : DEFAULT_GAME_SETTINGS.screenEffects,
    };
  } catch {
    return DEFAULT_GAME_SETTINGS;
  }
}

let settings: GameSettings = load();
const listeners = new Set<() => void>();

/** Canvas 게임 루프에서도 매 프레임 부담 없이 읽을 수 있는 현재 설정. */
export function getGameSettings(): GameSettings {
  return settings;
}

export function updateGameSettings(patch: Partial<GameSettings>): void {
  settings = { ...settings, ...patch };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // 저장이 막힌 브라우저(사생활 모드)에서는 이번 세션에만 적용한다.
  }
  for (const listener of listeners) listener();
}

export function subscribeGameSettings(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** React UI가 설정을 구독한다. */
export function useGameSettings(): GameSettings {
  return useSyncExternalStore(subscribeGameSettings, getGameSettings, () => DEFAULT_GAME_SETTINGS);
}
