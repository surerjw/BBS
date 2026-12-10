import { useEffect, useRef } from 'react';
import type { BossId } from '../game/types';
import { drawBoss } from '../game/render';
import { drawGearKnightBoss } from '../game/gearKnightRender';
import { drawVoidCore } from '../game/voidRender';

type BossPortraitProps = {
  boss: BossId;
  width?: number;
  height?: number;
  /** 캔버스 중앙 기준 확대/축소 */
  scale?: number;
  className?: string;
  /** 1에 가까울수록 폭주(붉은) 상태로 그린다. */
  rage?: number;
};

/**
 * 타이틀 화면의 보스 초상. 전투와 같은 Canvas 아트를 작은 캔버스에 그려
 * 일러스트와 실제 전투 모습이 어긋나지 않게 한다.
 */
export default function BossPortrait({
  boss,
  width = 200,
  height = 160,
  scale = 0.6,
  className,
  rage = 0,
}: BossPortraitProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    const gears = [
      { angle: 0, dist: 62, speed: 0.02, radius: 12 },
      { angle: 2.1, dist: 70, speed: -0.015, radius: 9 },
      { angle: 4.2, dist: 66, speed: 0.017, radius: 10 },
    ];
    let raf = 0;
    let tick = 0;

    const loop = () => {
      tick += 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.save();
      ctx.translate(width / 2, height / 2 + 2 * scale);
      ctx.scale(scale, scale);
      if (boss === 'chrono') {
        for (const gear of gears) gear.angle += gear.speed;
        drawBoss(ctx, 0, 0, 16, tick, gears, 0, rage);
      } else if (boss === 'gearknight') {
        drawGearKnightBoss(ctx, 0, 0, tick, 0, rage);
      } else {
        drawVoidCore(ctx, 0, 0, tick, 0, rage, 0);
      }
      ctx.restore();
      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [boss, width, height, scale, rage]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: '100%', maxWidth: width, aspectRatio: `${width} / ${height}` }}
      className={className}
      aria-hidden="true"
    />
  );
}
