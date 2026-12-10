/**
 * 게임 시간 계측기 (G1-02).
 *
 * 생존 시간은 벽시계(`Date.now()`)가 아니라 **게임 루프가 실제로 진행한 프레임 수**로 센다.
 * 모든 판정·타이머가 프레임 기준이므로, 프레임 기준 시간이 곧 "같은 수의 공격을 견뎌낸 시간"이 되어
 * 기기 성능(프레임레이트)이나 탭 전환에 기록이 왜곡되지 않는다.
 */

export const TICK_MS = 1000 / 60;

export interface GameClock {
  /** 0프레임부터 새로 시작한다. */
  start(): void;
  /** 이번 루프에서 게임이 한 프레임 진행됐는지 받아, 진행된 경우에만 시간을 센다. */
  advance(frameStepped: boolean): void;
  /** 일시정지. 일시정지 중에는 advance가 무시된다. */
  pause(): void;
  resume(): void;
  isPaused(): boolean;
  /** 프레임 누적 시간(ms, 정수) */
  elapsedMs(): number;
  frames(): number;
  reset(): void;
}

export function createGameClock(): GameClock {
  let frames = 0;
  let running = false;
  let paused = false;

  return {
    start() {
      frames = 0;
      running = true;
      paused = false;
    },
    advance(frameStepped: boolean) {
      if (!running || paused || !frameStepped) return;
      frames += 1;
    },
    pause() {
      paused = true;
    },
    resume() {
      paused = false;
    },
    isPaused: () => paused,
    elapsedMs: () => Math.round(frames * TICK_MS),
    frames: () => frames,
    reset() {
      frames = 0;
      running = false;
      paused = false;
    },
  };
}
