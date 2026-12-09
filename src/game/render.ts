import type { Bullet, WarningLine } from './types';
import { ARENA, hpToStage } from './types';

const TAU = Math.PI * 2;

export function drawArena(ctx: CanvasRenderingContext2D, tick: number): void {
  // background
  const g = ctx.createLinearGradient(0, 0, ARENA.w, ARENA.h);
  g.addColorStop(0, '#0b1220');
  g.addColorStop(1, '#101827');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, ARENA.w, ARENA.h);

  // subtle clock-face backdrop
  ctx.save();
  ctx.translate(ARENA.w / 2, ARENA.h / 2);
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.08)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 170, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 120, 0, TAU);
  ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 160, Math.sin(a) * 160);
    ctx.lineTo(Math.cos(a) * 175, Math.sin(a) * 175);
    ctx.stroke();
  }
  ctx.restore();

  // rotating second hand in the backdrop
  ctx.save();
  ctx.translate(ARENA.w / 2, ARENA.h / 2);
  ctx.rotate((tick / 120) % TAU);
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.12)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -160);
  ctx.stroke();
  ctx.restore();

  // border
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.5)';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, ARENA.w - 3, ARENA.h - 3);
}

export function drawPlayer(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  invuln: number,
): void {
  const blink = invuln > 0 && Math.floor(invuln / 4) % 2 === 0;
  ctx.save();
  ctx.globalAlpha = blink ? 0.35 : 1;
  // heart
  ctx.fillStyle = '#f43f5e';
  ctx.strokeStyle = '#fecdd3';
  ctx.lineWidth = 2;
  ctx.beginPath();
  const s = 9;
  ctx.moveTo(x, y + s * 0.8);
  ctx.bezierCurveTo(x + s * 1.6, y - s * 0.4, x + s * 0.7, y - s * 1.4, x, y - s * 0.4);
  ctx.bezierCurveTo(x - s * 0.7, y - s * 1.4, x - s * 1.6, y - s * 0.4, x, y + s * 0.8);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawBoss(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  hp: number,
  tick: number,
  gears: { angle: number; dist: number; radius: number }[],
  hurtFlash: number,
): void {
  const stage = hpToStage(hp);
  ctx.save();
  if (hurtFlash > 0) {
    ctx.shadowColor = '#fff';
    ctx.shadowBlur = 30;
  }

  // floating gears
  for (const gear of gears) {
    const gx = x + Math.cos(gear.angle) * gear.dist;
    const gy = y + Math.sin(gear.angle) * gear.dist;
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(gear.angle * 3);
    ctx.strokeStyle = '#94a3b8';
    ctx.fillStyle = '#475569';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, gear.radius, 0, TAU);
    ctx.fill();
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * gear.radius, Math.sin(a) * gear.radius);
      ctx.lineTo(Math.cos(a) * (gear.radius + 4), Math.sin(a) * (gear.radius + 4));
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  // dark teal cloak
  ctx.fillStyle = '#0f3d3e';
  ctx.strokeStyle = '#134e4a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, y - 30);
  ctx.quadraticCurveTo(x + 55, y + 10, x + 40, y + 70);
  ctx.lineTo(x - 40, y + 70);
  ctx.quadraticCurveTo(x - 55, y + 10, x, y - 30);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // golden clock face head
  const headR = 34;
  const grad = ctx.createRadialGradient(x - 8, y - 30, 5, x, y - 15, headR + 8);
  grad.addColorStop(0, '#fef3c7');
  grad.addColorStop(0.5, '#fbbf24');
  grad.addColorStop(1, '#b45309');
  ctx.fillStyle = grad;
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y - 12, headR, 0, TAU);
  ctx.fill();
  ctx.stroke();

  // face tick marks
  ctx.strokeStyle = 'rgba(146, 64, 14, 0.7)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * (headR - 8), y - 12 + Math.sin(a) * (headR - 8));
    ctx.lineTo(x + Math.cos(a) * (headR - 3), y - 12 + Math.sin(a) * (headR - 3));
    ctx.stroke();
  }

  // eyes
  const blink = Math.sin(tick * 0.03) > 0.97;
  ctx.fillStyle = '#0b1220';
  if (!blink) {
    ctx.beginPath();
    ctx.ellipse(x - 12, y - 16, 4, 6, 0, 0, TAU);
    ctx.ellipse(x + 12, y - 16, 4, 6, 0, 0, TAU);
    ctx.fill();
  } else {
    ctx.strokeStyle = '#0b1220';
    ctx.beginPath();
    ctx.moveTo(x - 16, y - 16);
    ctx.lineTo(x - 8, y - 16);
    ctx.moveTo(x + 8, y - 16);
    ctx.lineTo(x + 16, y - 16);
    ctx.stroke();
  }

  // clock hands as weapon, rotating faster when hurt
  const handSpeed = stage === 3 ? 0.09 : stage === 2 ? 0.05 : 0.03;
  ctx.save();
  ctx.translate(x, y - 12);
  ctx.rotate((tick * handSpeed) % TAU);
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -headR - 16);
  ctx.stroke();
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(headR + 8, 12);
  ctx.stroke();
  ctx.restore();
  ctx.restore();
}

export function drawBullets(ctx: CanvasRenderingContext2D, bullets: Bullet[]): void {
  for (const b of bullets) {
    ctx.save();
    ctx.translate(b.x, b.y);
    if (b.kind === 'hand') {
      ctx.rotate(Math.atan2(b.vy, b.vx) + Math.PI / 2);
      ctx.fillStyle = b.hue;
      ctx.beginPath();
      ctx.moveTo(0, -b.r * 1.4);
      ctx.lineTo(b.r * 0.7, b.r);
      ctx.lineTo(-b.r * 0.7, b.r);
      ctx.closePath();
      ctx.fill();
    } else if (b.kind === 'gear') {
      ctx.rotate((b.x + b.y) * 0.05);
      ctx.strokeStyle = b.hue;
      ctx.fillStyle = 'rgba(103, 232, 249, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, b.r, 0, TAU);
      ctx.fill();
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * b.r, Math.sin(a) * b.r);
        ctx.lineTo(Math.cos(a) * (b.r + 3), Math.sin(a) * (b.r + 3));
        ctx.stroke();
      }
    } else if (b.kind === 'heavy') {
      ctx.shadowColor = b.hue;
      ctx.shadowBlur = 12;
      ctx.fillStyle = b.hue;
      ctx.beginPath();
      ctx.arc(0, 0, b.r, 0, TAU);
      ctx.fill();
    } else {
      // sand
      ctx.rotate(Math.atan2(b.vy, b.vx));
      ctx.fillStyle = b.hue;
      ctx.beginPath();
      ctx.moveTo(-b.r, -b.r * 0.6);
      ctx.lineTo(b.r, -b.r * 0.6);
      ctx.lineTo(0, b.r);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();
  }
}

export function drawBlades(ctx: CanvasRenderingContext2D, blades: WarningLine[]): void {
  for (const l of blades) {
    if (!l.fired) {
      // warning stripes
      const flashing = Math.floor(l.timer / 8) % 2 === 0;
      ctx.save();
      ctx.globalAlpha = flashing ? 0.75 : 0.35;
      ctx.fillStyle = '#f87171';
      if (l.orientation === 'h') ctx.fillRect(0, l.pos - l.width / 2, ARENA.w, l.width);
      else if (l.orientation === 'v') ctx.fillRect(l.pos - l.width / 2, 0, l.width, ARENA.h);
      else {
        ctx.strokeStyle = '#f87171';
        ctx.lineWidth = l.width;
        ctx.beginPath();
        if (l.orientation === 'd1') {
          ctx.moveTo(0, 0);
          ctx.lineTo(ARENA.w, ARENA.h);
        } else {
          ctx.moveTo(ARENA.w, 0);
          ctx.lineTo(0, ARENA.h);
        }
        ctx.stroke();
      }
      ctx.restore();
    } else if (l.timer > -14) {
      // blade sweep
      ctx.save();
      ctx.globalAlpha = Math.max(l.timer / -14 + 1, 0);
      ctx.fillStyle = '#fecaca';
      ctx.shadowColor = '#f87171';
      ctx.shadowBlur = 18;
      if (l.orientation === 'h') ctx.fillRect(0, l.pos - 6, ARENA.w, 12);
      else if (l.orientation === 'v') ctx.fillRect(l.pos - 6, 0, 12, ARENA.h);
      else {
        ctx.strokeStyle = '#fecaca';
        ctx.lineWidth = 14;
        ctx.beginPath();
        if (l.orientation === 'd1') {
          ctx.moveTo(0, 0);
          ctx.lineTo(ARENA.w, ARENA.h);
        } else {
          ctx.moveTo(ARENA.w, 0);
          ctx.lineTo(0, ARENA.h);
        }
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}

export function drawParticles(
  ctx: CanvasRenderingContext2D,
  particles: { x: number; y: number; life: number; maxLife: number; color: string; size: number }[],
): void {
  for (const p of particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(p.life / p.maxLife, 0);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

export function drawFloats(
  ctx: CanvasRenderingContext2D,
  floats: { x: number; y: number; text: string; life: number; color: string }[],
): void {
  ctx.save();
  ctx.font = 'bold 18px ui-sans-serif, system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const f of floats) {
    ctx.save();
    ctx.globalAlpha = Math.min(f.life / 20, 1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
    ctx.restore();
  }
  ctx.restore();
}
