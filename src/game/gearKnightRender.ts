const TAU = Math.PI * 2;

/** 톱니 기어 외곽선 경로. */
function gearShape(
  ctx: CanvasRenderingContext2D,
  radius: number,
  teeth: number,
  depth: number,
  phase = 0,
): void {
  const step = TAU / teeth;
  ctx.beginPath();
  ctx.moveTo(Math.cos(phase + step * 0.12) * (radius + depth), Math.sin(phase + step * 0.12) * (radius + depth));
  for (let i = 0; i < teeth; i += 1) {
    const a = phase + i * step;
    ctx.lineTo(Math.cos(a + step * 0.16) * (radius + depth), Math.sin(a + step * 0.16) * (radius + depth));
    ctx.lineTo(Math.cos(a + step * 0.34) * (radius + depth), Math.sin(a + step * 0.34) * (radius + depth));
    ctx.lineTo(Math.cos(a + step * 0.42) * radius, Math.sin(a + step * 0.42) * radius);
    ctx.arc(0, 0, radius, a + step * 0.42, a + step * 0.92);
    ctx.lineTo(Math.cos(a + step * 1.02) * (radius + depth), Math.sin(a + step * 1.02) * (radius + depth));
  }
  ctx.closePath();
}

function drawGear(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  teeth: number,
  spin: number,
  fill: string,
  stroke: string,
  hub: boolean,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(spin);
  ctx.fillStyle = fill;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.6;
  gearShape(ctx, radius, teeth, Math.max(2, radius * 0.22));
  ctx.fill();
  ctx.stroke();
  if (hub) {
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.34, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 0.45;
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * TAU + 0.4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * radius * 0.36, Math.sin(a) * radius * 0.36);
      ctx.lineTo(Math.cos(a) * radius * 0.8, Math.sin(a) * radius * 0.8);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * 기계 탑의 수호자 기어 나이트.
 * 등 뒤 대형 기어, 겹친 강철 갑주, 발광 동력 코어, 기어 검, 시안 바이저로 구성한다.
 * rage(0~1)가 오르면 바이저·코어·테두리가 붉게 바뀐다.
 */
export function drawGearKnightBoss(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tick: number,
  hurtFlash: number,
  rage = 0,
): void {
  const rageMix = Math.max(0, Math.min(1, rage));
  const visorColor = rageMix > 0.35 ? '#ff6b6b' : '#35ddeb';
  const gold = rageMix > 0.35 ? '#f87171' : '#d6a83f';
  const goldLight = rageMix > 0.35 ? '#fecaca' : '#ffe7a0';
  const steel = '#526171';
  const steelDark = '#202b3a';
  const steelLight = '#a8b6c4';
  const bob = Math.sin(tick * 0.04) * 3;
  const breath = 0.5 + 0.5 * Math.sin(tick * 0.06);

  ctx.save();
  if (hurtFlash > 0) {
    ctx.shadowColor = '#fff';
    ctx.shadowBlur = 28;
  }

  // ---- 등 뒤 대형 기어 ----
  drawGear(ctx, x - 68, y - 4 + bob * 0.4, 31, 12, tick * 0.008, 'rgba(32, 43, 58, 0.85)', 'rgba(148, 163, 184, 0.5)', true);
  drawGear(ctx, x - 28, y - 74 + bob * 0.3, 13, 8, tick * 0.02, 'rgba(38, 50, 66, 0.85)', 'rgba(214, 168, 63, 0.55)', false);

  // ---- 등 뒤 기계 날개(프레임) ----
  ctx.fillStyle = steelDark;
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
  ctx.lineWidth = 1.5;
  for (const side of [-1, 1] as const) {
    ctx.beginPath();
    ctx.moveTo(x + side * 22, y - 4);
    ctx.lineTo(x + side * 62, y - 26);
    ctx.lineTo(x + side * 70, y + 4);
    ctx.lineTo(x + side * 40, y + 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = gold;
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.moveTo(x + side * 30, y - 2);
    ctx.lineTo(x + side * 62, y - 18);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
  }

  ctx.save();
  ctx.translate(0, bob);

  // ---- 등 뒤 망토 ----
  ctx.fillStyle = 'rgba(9, 16, 26, 0.92)';
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.7)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x - 26, y - 8);
  ctx.quadraticCurveTo(x - 48, y + 14, x - 44, y + 48);
  ctx.lineTo(x - 20, y + 34);
  ctx.lineTo(x + 20, y + 34);
  ctx.lineTo(x + 44, y + 48);
  ctx.quadraticCurveTo(x + 48, y + 14, x + 26, y - 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // ---- 기어 검 (오른쪽 어깨 위로) ----
  ctx.save();
  ctx.translate(x + 56, y + 18);
  ctx.rotate(0.16 + Math.sin(tick * 0.02) * 0.04 + rageMix * 0.08);

  // 날: 길게 뻗은 강철 칼날
  const bladeGrad = ctx.createLinearGradient(-10, -20, 10, -90);
  bladeGrad.addColorStop(0, steel);
  bladeGrad.addColorStop(0.45, steelLight);
  bladeGrad.addColorStop(1, steel);
  ctx.fillStyle = bladeGrad;
  ctx.strokeStyle = steelLight;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-10, -18);
  ctx.lineTo(10, -18);
  ctx.lineTo(6, -78);
  ctx.lineTo(0, -94);
  ctx.lineTo(-6, -78);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 날 위의 톱니 기어(기어 검의 상징)
  ctx.save();
  ctx.translate(0, -40);
  ctx.rotate(tick * 0.008);
  gearShape(ctx, 19, 10, 6);
  ctx.fillStyle = steel;
  ctx.fill();
  ctx.strokeStyle = steelLight;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.strokeStyle = gold;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, 0, 10, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = goldLight;
  ctx.beginPath();
  ctx.arc(0, 0, 2.4, 0, TAU);
  ctx.fill();
  ctx.restore();

  // 금장 홈과 날끝 하이라이트
  ctx.strokeStyle = gold;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(0, -34);
  ctx.moveTo(0, -50);
  ctx.lineTo(0, -82);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-4, -22);
  ctx.lineTo(-2, -76);
  ctx.stroke();

  // 가드와 손잡이
  ctx.strokeStyle = gold;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-15, -16);
  ctx.lineTo(15, -16);
  ctx.stroke();
  ctx.fillStyle = '#334155';
  ctx.strokeStyle = steelLight;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-5, -14);
  ctx.lineTo(5, -14);
  ctx.lineTo(5, 20);
  ctx.lineTo(-5, 20);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = goldLight;
  ctx.beginPath();
  ctx.arc(0, 24, 4, 0, TAU);
  ctx.fill();

  // 검을 쥔 주먹
  ctx.fillStyle = steelDark;
  ctx.strokeStyle = gold;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 6, 7, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // ---- 다리 ----
  for (const side of [-1, 1] as const) {
    const legGrad = ctx.createLinearGradient(x + side * 18, y + 26, x + side * 26, y + 80);
    legGrad.addColorStop(0, steel);
    legGrad.addColorStop(1, steelDark);
    ctx.fillStyle = legGrad;
    ctx.strokeStyle = steelDark;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x + side * 10, y + 26);
    ctx.lineTo(x + side * 30, y + 26);
    ctx.lineTo(x + side * 26, y + 66);
    ctx.lineTo(x + side * 34, y + 76);
    ctx.lineTo(x + side * 8, y + 76);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 무릎 관절
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = gold;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(x + side * 20, y + 48, 6, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = goldLight;
    ctx.beginPath();
    ctx.arc(x + side * 20, y + 48, 1.6, 0, TAU);
    ctx.fill();
    // 정강이 홈
    ctx.strokeStyle = 'rgba(168, 182, 196, 0.4)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x + side * 15, y + 58);
    ctx.lineTo(x + side * 26, y + 58);
    ctx.stroke();
  }

  // ---- 허리·허벅지 판금 (타셋) ----
  for (const side of [-1, 1] as const) {
    const tasset = ctx.createLinearGradient(x + side * 8, y + 24, x + side * 22, y + 44);
    tasset.addColorStop(0, '#465464');
    tasset.addColorStop(1, '#26313f');
    ctx.fillStyle = tasset;
    ctx.strokeStyle = gold;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x + side * 7, y + 22);
    ctx.lineTo(x + side * 25, y + 24);
    ctx.lineTo(x + side * 21, y + 44);
    ctx.lineTo(x + side * 9, y + 42);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // ---- 몸통 ----
  const torso = ctx.createLinearGradient(x - 24, y - 8, x + 24, y + 30);
  torso.addColorStop(0, steelLight);
  torso.addColorStop(0.35, steel);
  torso.addColorStop(1, '#2c3846');
  ctx.fillStyle = torso;
  ctx.strokeStyle = '#1a2431';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(x - 24, y - 6);
  ctx.lineTo(x + 24, y - 6);
  ctx.lineTo(x + 20, y + 26);
  ctx.quadraticCurveTo(x, y + 34, x - 20, y + 26);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // 가슴 판금 경계
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.6)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x - 18, y + 6);
  ctx.quadraticCurveTo(x, y + 14, x + 18, y + 6);
  ctx.stroke();
  // 금장 테두리
  ctx.strokeStyle = gold;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x - 22, y - 4);
  ctx.lineTo(x - 18, y + 25);
  ctx.moveTo(x + 22, y - 4);
  ctx.lineTo(x + 18, y + 25);
  ctx.stroke();

  // 동력 코어
  ctx.save();
  ctx.translate(x, y + 10);
  ctx.shadowColor = visorColor;
  ctx.shadowBlur = 16 + breath * 8;
  const core = ctx.createRadialGradient(0, 0, 1, 0, 0, 12);
  core.addColorStop(0, '#ffffff');
  core.addColorStop(0.35, visorColor);
  core.addColorStop(1, 'rgba(13, 148, 136, 0.15)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(0, 0, 11, 0, TAU);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = gold;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, TAU);
  ctx.stroke();
  ctx.save();
  ctx.rotate(tick * 0.03);
  ctx.strokeStyle = goldLight;
  ctx.lineWidth = 1.2;
  gearShape(ctx, 9, 8, 2.4);
  ctx.stroke();
  ctx.restore();
  ctx.restore();

  // ---- 어깨 장갑 (기어) ----
  for (const side of [-1, 1] as const) {
    drawGear(
      ctx,
      x + side * 36,
      y + 2,
      15,
      10,
      side * tick * 0.024,
      '#3b4757',
      steelLight,
      true,
    );
    ctx.save();
    ctx.translate(x + side * 36, y + 2);
    ctx.strokeStyle = gold;
    ctx.lineWidth = 1.6;
    ctx.globalAlpha = 0.8;
    ctx.beginPath();
    ctx.arc(0, 0, 21, 0.3, Math.PI - 0.3);
    ctx.stroke();
    ctx.restore();
  }

  // ---- 팔 ----
  // 왼팔(아래로 늘어뜨린 주먹)
  ctx.fillStyle = steel;
  ctx.strokeStyle = '#1a2431';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - 44, y + 8);
  ctx.lineTo(x - 56, y + 40);
  ctx.lineTo(x - 46, y + 44);
  ctx.lineTo(x - 34, y + 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = steelDark;
  ctx.strokeStyle = steelLight;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x - 58, y + 36);
  ctx.lineTo(x - 46, y + 36);
  ctx.lineTo(x - 47, y + 50);
  ctx.lineTo(x - 57, y + 50);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = gold;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x - 57, y + 38);
  ctx.lineTo(x - 47, y + 38);
  ctx.stroke();
  // 오른팔(검을 든 팔)
  ctx.fillStyle = steel;
  ctx.strokeStyle = '#1a2431';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + 40, y + 6);
  ctx.lineTo(x + 50, y - 4);
  ctx.lineTo(x + 58, y + 6);
  ctx.lineTo(x + 48, y + 18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // ---- 투구 ----
  const helm = ctx.createLinearGradient(x - 20, y - 58, x + 20, y - 14);
  helm.addColorStop(0, steelLight);
  helm.addColorStop(0.45, steel);
  helm.addColorStop(1, '#2c3846');
  ctx.fillStyle = helm;
  ctx.strokeStyle = '#1a2431';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(x - 21, y - 16);
  ctx.quadraticCurveTo(x - 24, y - 48, x - 10, y - 56);
  ctx.lineTo(x + 10, y - 56);
  ctx.quadraticCurveTo(x + 24, y - 48, x + 21, y - 16);
  ctx.lineTo(x + 15, y - 12);
  ctx.lineTo(x - 15, y - 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 이마 판금
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x - 18, y - 40);
  ctx.quadraticCurveTo(x, y - 47, x + 18, y - 40);
  ctx.stroke();
  // 금장 이마 띠
  ctx.strokeStyle = gold;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(x - 19, y - 44);
  ctx.quadraticCurveTo(x, y - 52, x + 19, y - 44);
  ctx.stroke();
  ctx.fillStyle = goldLight;
  ctx.beginPath();
  ctx.arc(x, y - 49, 2, 0, TAU);
  ctx.fill();

  // 투구 깃(금장)
  ctx.strokeStyle = gold;
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y - 54);
  ctx.quadraticCurveTo(x + 4, y - 64, x - 3, y - 70);
  ctx.stroke();
  ctx.fillStyle = goldLight;
  ctx.beginPath();
  ctx.arc(x - 3, y - 70, 2.6, 0, TAU);
  ctx.fill();

  // 볼가드
  ctx.fillStyle = steelDark;
  ctx.strokeStyle = steelLight;
  ctx.lineWidth = 1.2;
  for (const side of [-1, 1] as const) {
    ctx.beginPath();
    ctx.moveTo(x + side * 20, y - 30);
    ctx.lineTo(x + side * 25, y - 18);
    ctx.lineTo(x + side * 17, y - 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // 바이저 (얇은 시안 라인 + 발광)
  ctx.save();
  ctx.shadowColor = visorColor;
  ctx.shadowBlur = 14 + breath * 10;
  ctx.fillStyle = visorColor;
  ctx.beginPath();
  ctx.moveTo(x - 16, y - 30);
  ctx.lineTo(x + 16, y - 30);
  ctx.lineTo(x + 13, y - 25);
  ctx.lineTo(x - 13, y - 25);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  // 바이저 위 얇은 선
  ctx.strokeStyle = visorColor;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x - 18, y - 36);
  ctx.lineTo(x + 18, y - 36);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.restore();

  // 투구 리벳
  ctx.fillStyle = goldLight;
  for (const [dx, dy] of [[-15, -19], [15, -19], [-11, -46], [11, -46]] as const) {
    ctx.beginPath();
    ctx.arc(x + dx, y + dy, 1.5, 0, TAU);
    ctx.fill();
  }

  ctx.restore();
  ctx.restore();
}
