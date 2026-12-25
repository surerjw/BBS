import { ARENA } from './types';
import { counterLabelTextCache } from './counterTextSpriteCache';

/** 반격 기회가 열려 있는 시간 (60fps 기준 270프레임 = 4.5초) */
export const COUNTER_WINDOW = 270;

/** 완벽한 반격 판정 구간 (게이지 진행도 0~1) */
export const PERFECT_FROM = 0.55;
export const PERFECT_TO = 0.8;

/** 남은 프레임을 게이지 진행도(0~1)로 바꾼다. */
export function counterProgress(timer: number, window = COUNTER_WINDOW): number {
  const span = window > 0 ? window : COUNTER_WINDOW;
  return Math.min(1, Math.max(0, 1 - timer / span));
}

/** 완벽한 반격 구간 안에 있는지 확인한다. */
export function isPerfectTiming(timer: number, window = COUNTER_WINDOW): boolean {
  const progress = counterProgress(timer, window);
  return progress >= PERFECT_FROM && progress <= PERFECT_TO;
}

export type CounterAccent = {
  /** 조준 표시 기본 색 */
  line: string;
  /** 완벽 구간 색 */
  perfect: string;
  /** 안내 문구 색 */
  label: string;
};

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * 반격 기회 동안 보스 위에 조준 표시를, 화면 아래에 타이밍 게이지를 그린다.
 * 게이지는 왼쪽에서 오른쪽으로 차오르고, 금빛 구간에서 공격하면 '완벽한 반격'이 된다.
 */
export function drawCounterTiming(
  ctx: CanvasRenderingContext2D,
  options: {
    timer: number;
    tick: number;
    target: { x: number; y: number; radius: number };
    accent: CounterAccent;
    /** 반격 창 길이(프레임). 기본값은 기존 `COUNTER_WINDOW`(270). */
    window?: number;
  },
): void {
  const { timer, tick, target, accent } = options;
  const window = options.window && options.window > 0 ? options.window : COUNTER_WINDOW;
  const progress = counterProgress(timer, window);
  const perfect = isPerfectTiming(timer, window);
  const glow = perfect ? accent.perfect : accent.line;

  // ---- 보스 위 조준 표시 ----
  ctx.save();
  ctx.translate(target.x, target.y);
  const pulse = 1 + Math.sin(tick * 0.18) * 0.045;
  const radius = target.radius * pulse;
  ctx.rotate(tick * 0.02);
  ctx.strokeStyle = glow;
  ctx.lineWidth = perfect ? 3.5 : 2.5;
  ctx.shadowColor = glow;
  ctx.shadowBlur = perfect ? 18 : 10;
  for (let i = 0; i < 4; i++) {
    const start = (i * Math.PI) / 2 + 0.16;
    ctx.beginPath();
    ctx.arc(0, 0, radius, start, start + 0.5);
    ctx.stroke();
  }
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 0.75;
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * (radius + 4), Math.sin(angle) * (radius + 4));
    ctx.lineTo(Math.cos(angle) * (radius + 14), Math.sin(angle) * (radius + 14));
    ctx.stroke();
  }
  ctx.restore();

  // ---- 타이밍 게이지 ----
  const barW = 260;
  const barH = 16;
  const bx = (ARENA.w - barW) / 2;
  const by = ARENA.h - 40;

  ctx.save();
  counterLabelTextCache.draw(ctx, {
    text: perfect ? '지금이다!' : '반격 타이밍',
    color: perfect ? accent.perfect : accent.label,
    x: ARENA.w / 2,
    y: by - 8,
    font: 'bold 12px ui-sans-serif, system-ui, sans-serif',
    align: 'center',
    shadowColor: 'rgba(2, 6, 23, 0.9)',
    shadowBlur: 6,
  });

  // 트랙
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
  roundRect(ctx, bx, by, barW, barH, barH / 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // 완벽 구간
  const bandX = bx + 2 + (barW - 4) * PERFECT_FROM;
  const bandW = (barW - 4) * (PERFECT_TO - PERFECT_FROM);
  ctx.globalAlpha = perfect ? 0.95 : 0.5;
  ctx.fillStyle = accent.perfect;
  roundRect(ctx, bandX, by + 3, bandW, barH - 6, (barH - 6) / 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // 차오르는 게이지
  const innerW = (barW - 4) * progress;
  if (innerW > 0.5) {
    const gradient = ctx.createLinearGradient(bx, 0, bx + barW, 0);
    gradient.addColorStop(0, accent.line);
    gradient.addColorStop(1, accent.perfect);
    ctx.fillStyle = gradient;
    ctx.globalAlpha = 0.85;
    roundRect(ctx, bx + 2, by + 3, Math.max(innerW, 4), barH - 6, (barH - 6) / 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // 현재 위치 마커
  const markerX = bx + 2 + (barW - 4) * progress;
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(markerX, by - 2);
  ctx.lineTo(markerX, by + barH + 2);
  ctx.stroke();

  // 남은 시간
  ctx.textAlign = 'left';
  ctx.font = 'bold 11px ui-sans-serif, system-ui, sans-serif';
  ctx.fillStyle = accent.label;
  ctx.shadowColor = 'rgba(2, 6, 23, 0.9)';
  ctx.shadowBlur = 6;
  ctx.fillText(`${(Math.max(0, timer) / 60).toFixed(1)}s`, bx + barW + 10, by + barH - 3);
  ctx.restore();
}
