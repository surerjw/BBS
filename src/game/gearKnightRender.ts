const TAU = Math.PI * 2;

/**
 * Draws the Gear Knight boss: a mechanical knight armor fused with gears,
 * wielding a giant gear sword. Rendered on the shared battle canvas.
 */
export function drawGearKnightBoss(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tick: number,
  hurtFlash: number,
): void {
  ctx.save();
  if (hurtFlash > 0) {
    ctx.shadowColor = '#fff';
    ctx.shadowBlur = 30;
  }

  const idleBob = Math.sin(tick * 0.04) * 3;

  // ---- giant gear sword, resting on the right shoulder ----
  ctx.save();
  ctx.translate(x + 52, y - 10 + idleBob);
  ctx.rotate(0.6 + Math.sin(tick * 0.02) * 0.05);
  // blade = a large gear disc with a sharpened edge
  ctx.fillStyle = '#64748b';
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, -46, 30, 0, TAU);
  ctx.fill();
  ctx.stroke();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 30, -46 + Math.sin(a) * 30);
    ctx.lineTo(Math.cos(a) * 38, -46 + Math.sin(a) * 38);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(0, -46, 8, 0, TAU);
  ctx.stroke();
  // sword hilt/grip
  ctx.fillStyle = '#334155';
  ctx.fillRect(-5, -18, 10, 44);
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-14, 26);
  ctx.lineTo(14, 26);
  ctx.stroke();
  ctx.restore();

  // ---- knight armor body (steel with gold trim) ----
  ctx.save();
  ctx.translate(0, idleBob);
  // legs/base armor
  ctx.fillStyle = '#3f4a5a';
  ctx.strokeStyle = '#1f2733';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - 30, y + 70);
  ctx.lineTo(x + 30, y + 70);
  ctx.lineTo(x + 22, y + 28);
  ctx.lineTo(x - 22, y + 28);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // torso plate
  ctx.fillStyle = '#4b5768';
  ctx.beginPath();
  ctx.moveTo(x - 26, y + 30);
  ctx.quadraticCurveTo(x, y + 10, x + 26, y + 30);
  ctx.lineTo(x + 18, y - 4);
  ctx.lineTo(x - 18, y - 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // chest gear emblem, slowly turning
  ctx.save();
  ctx.translate(x, y + 16);
  ctx.rotate(tick * 0.02);
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 9, 0, TAU);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 9, Math.sin(a) * 9);
    ctx.lineTo(Math.cos(a) * 12, Math.sin(a) * 12);
    ctx.stroke();
  }
  ctx.restore();

  // pauldrons (shoulder gears)
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(x + side * 34, y + 8);
    ctx.rotate(side * tick * 0.03);
    ctx.fillStyle = '#3b4757';
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, TAU);
    ctx.fill();
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 13, Math.sin(a) * 13);
      ctx.lineTo(Math.cos(a) * 17, Math.sin(a) * 17);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---- helmet head: knight helm with a glowing visor slit ----
  ctx.fillStyle = '#556274';
  ctx.strokeStyle = '#1f2733';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - 20, y - 10);
  ctx.quadraticCurveTo(x - 22, y - 44, x, y - 48);
  ctx.quadraticCurveTo(x + 22, y - 44, x + 20, y - 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // helm crest
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x, y - 48);
  ctx.lineTo(x, y - 60);
  ctx.stroke();
  // visor slit with a cyan glow
  ctx.fillStyle = '#22d3ee';
  ctx.shadowColor = '#22d3ee';
  ctx.shadowBlur = 10;
  ctx.fillRect(x - 14, y - 32, 28, 6);
  ctx.shadowBlur = 0;

  ctx.restore();
  ctx.restore();
}
