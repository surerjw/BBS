import { useEffect, useRef } from 'react';
import type { BossId } from '../game/types';
import { drawBoss } from '../game/render';
import { drawGearKnightBoss } from '../game/gearKnightRender';
import { drawVoidCore } from '../game/voidRender';
import { drawMirrorScene } from '../game/mirrorRender';
import { drawGlitchBoss } from '../game/glitchRender';
import { mirrorProgram } from '../game/mirrorBoss';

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
    // 미러 초상은 아레나 장면(본체·분신·거울 조각)을 그대로 축소해 보여 준다.
    // t = -5: 어떤 예고도 살아 있지 않은 프레임(초상에 공격 표시가 뜨지 않는다).
    const mirrorScene = boss === 'mirror' ? mirrorProgram('normal', 1) : null;
    let raf = 0;
    let tick = 0;

    const loop = () => {
      tick += 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      if (boss === 'mirror' && mirrorScene) {
        // 초상은 본체·분신1이 함께 보이는 영역으로 당겨 보여 준다(카드 96px에서도 형태가 읽힌다).
        const s = Math.min(width / 210, height / 170);
        ctx.save();
        ctx.translate(width / 2 - 175 * s, height / 2 - 135 * s);
        ctx.scale(s, s);
        ctx.beginPath();
        ctx.rect(0, 0, 480, 480);
        ctx.clip();
        drawMirrorScene(ctx, mirrorScene, -5, { background: false, showHazards: false, fx: true });
        ctx.restore();
        raf = requestAnimationFrame(loop);
        return;
      }
      ctx.save();
      ctx.translate(width / 2, height / 2 + 2 * scale);
      ctx.scale(scale, scale);
      if (boss === 'chrono') {
        for (const gear of gears) gear.angle += gear.speed;
        drawBoss(ctx, 0, 0, 16, tick, gears, 0, rage);
      } else if (boss === 'gearknight') {
        drawGearKnightBoss(ctx, 0, 0, tick, 0, rage);
      } else if (boss === 'glitch') {
        ctx.save();
        ctx.fillStyle = '#050a12';
        ctx.fillRect(-width, -height, width * 2, height * 2);
        ctx.restore();
        drawGlitchBoss(ctx, 0, -8, tick, true);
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
