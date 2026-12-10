import { ARENA } from './types';
import { getGameSettings } from '../lib/settings';

/**
 * 화면 연출(흔들림·플래시·충격파) 상태.
 * 설정에서 '화면 연출'을 끄면 생성 자체를 건너뛰므로 게임 규칙에는 영향이 없다.
 */
export type Shockwave = {
  x: number;
  y: number;
  r0: number;
  r1: number;
  life: number;
  maxLife: number;
  color: string;
  width: number;
  /** true면 감속하며 퍼지고, false면 등속 */
  easeOut?: boolean;
};

export type FxState = {
  shake: number;
  shakeMax: number;
  shakeMag: number;
  flash: number;
  flashMax: number;
  flashColor: string;
  flashAlpha: number;
  /** 게임 진행을 잠깐 멈추는 프레임 수 (시간 정지 연출) */
  freeze: number;
  waves: Shockwave[];
};

export function createFx(): FxState {
  return {
    shake: 0,
    shakeMax: 1,
    shakeMag: 0,
    flash: 0,
    flashMax: 1,
    flashColor: 'rgba(255, 255, 255, 1)',
    flashAlpha: 0.4,
    freeze: 0,
    waves: [],
  };
}

/** 화면 연출 설정이 켜져 있는지. Canvas 루프에서 매 프레임 읽어도 부담 없다. */
export function fxEnabled(): boolean {
  return getGameSettings().screenEffects;
}

export function addShake(fx: FxState, frames: number, mag: number): void {
  if (!fxEnabled()) return;
  if (frames * mag < fx.shake * fx.shakeMag) return;
  fx.shake = Math.max(fx.shake, frames);
  fx.shakeMax = Math.max(fx.shakeMax, frames);
  fx.shakeMag = Math.max(fx.shakeMag, mag);
}

export function addFlash(fx: FxState, frames: number, color: string, alpha = 0.4): void {
  if (!fxEnabled()) return;
  fx.flash = Math.max(fx.flash, frames);
  fx.flashMax = Math.max(fx.flashMax, frames);
  fx.flashColor = color;
  fx.flashAlpha = Math.max(fx.flashAlpha, alpha);
}

export function addFreeze(fx: FxState, frames: number): void {
  if (!fxEnabled()) return;
  fx.freeze = Math.max(fx.freeze, frames);
}

type WaveInput = Omit<Shockwave, 'maxLife'>;

export function addWave(fx: FxState, wave: WaveInput): void {
  if (!fxEnabled()) return;
  // 폭주 중 과도한 누적을 막는다.
  if (fx.waves.length > 24) fx.waves.shift();
  fx.waves.push({ ...wave, maxLife: wave.life });
}

export function stepFx(fx: FxState): void {
  if (fx.shake > 0) fx.shake -= 1;
  if (fx.flash > 0) {
    fx.flash -= 1;
    if (fx.flash === 0) fx.flashAlpha = 0;
  }
  for (const wave of fx.waves) wave.life -= 1;
  if (fx.waves.length > 0) fx.waves = fx.waves.filter((wave) => wave.life > 0);
}

/** 화면 흔들림 오프셋(px). 프레임마다 방향이 바뀌고 서서히 잦아든다. */
export function shakeOffset(fx: FxState, tick: number): { x: number; y: number } {
  if (fx.shake <= 0 || !fxEnabled()) return { x: 0, y: 0 };
  const k = Math.max(0, fx.shake / Math.max(1, fx.shakeMax));
  const amp = fx.shakeMag * k * k;
  return {
    x: Math.sin(tick * 1.9) * amp,
    y: Math.cos(tick * 2.7) * amp * 0.8,
  };
}

/** 화면 좌표계에 충격파와 플래시를 그린다. */
export function drawFx(ctx: CanvasRenderingContext2D, fx: FxState): void {
  if (!fxEnabled()) return;

  for (const wave of fx.waves) {
    const t = 1 - wave.life / Math.max(1, wave.maxLife);
    const eased = wave.easeOut === false ? t : 1 - (1 - t) * (1 - t);
    const r = wave.r0 + (wave.r1 - wave.r0) * eased;
    const alpha = Math.max(0, 1 - t);
    ctx.save();
    ctx.globalAlpha = alpha * alpha;
    ctx.strokeStyle = wave.color;
    ctx.lineWidth = Math.max(0.6, wave.width * (1 - t));
    ctx.beginPath();
    ctx.arc(wave.x, wave.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (fx.flash > 0) {
    const alpha = fx.flashAlpha * (fx.flash / Math.max(1, fx.flashMax));
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(0.85, alpha));
    ctx.fillStyle = fx.flashColor;
    ctx.fillRect(-40, -40, ARENA.w + 80, ARENA.h + 80);
    ctx.restore();
  }
}
