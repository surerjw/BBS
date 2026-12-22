import { ARENA } from './types';
import { rotorAngles } from './gearKnight';
import type { ChainGear, GearKnightState, Rotor, SlashAttack, ThrownGear } from './gearKnight';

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
  /** 그 프레임의 검격 상태. 있으면 검을 들어 올렸다가 내리치는 자세로 그린다(렌더 전용). */
  slashes?: SlashAttack[],
): void {
  const swing = swordSwingPose(slashes);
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
  ctx.rotate(0.16 + Math.sin(tick * 0.02) * 0.04 + rageMix * 0.08 + swing.arm);

  // 휘두른 자리: 검 뒤로 남는 금빛 궤적(검격 자세 전용)
  if (swing.trail > 0.02) {
    ctx.save();
    ctx.globalAlpha = swing.trail * 0.5;
    ctx.fillStyle = 'rgba(253, 230, 138, 0.55)';
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.arc(0, 6, 96, -Math.PI / 2 - 0.85, -Math.PI / 2 - 0.05);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = swing.trail;
    ctx.strokeStyle = 'rgba(255, 251, 235, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 6, 96, -Math.PI / 2 - 0.85, -Math.PI / 2 - 0.05);
    ctx.stroke();
    ctx.restore();
  }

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

// ---------------------------------------------------------------------------
// 투사체 · 패턴 일러스트
// 충돌 판정(gearKnightHitTest)은 건드리지 않는다. 모든 도형의 바깥 경계는
// 실제 판정 크기(g.r / rotor.outerR / sl.width)를 넘지 않게 유지한다.
// ---------------------------------------------------------------------------

const STEEL_RIM = 'rgba(226, 232, 240, 0.85)';
const AMBER = '#f59e0b';
const AMBER_LIGHT = '#fde68a';
const AMBER_PALE = '#fef3c7';

/** 슬래시 예고가 시작된 시점의 카운트다운(렌더 전용 기억). */
const slashWindupTotals = new WeakMap<SlashAttack, number>();
/** 기어 톱니가 맞물리기까지의 대기(렌더 전용 기억). */
const chainEngageTotals = new WeakMap<ChainGear, number>();

/**
 * 톱니 달린 원형 기어 실루엣.
 * 몸통 원은 정확히 r(판정 반지름)이고, 톱니만 depth만큼 밖으로 튀어나온다.
 */
function gearToothPath(
  ctx: CanvasRenderingContext2D,
  r: number,
  teeth: number,
  depth: number,
): void {
  const step = TAU / teeth;
  const baseHalf = step * 0.24;
  const tipHalf = step * 0.13;
  ctx.beginPath();
  for (let i = 0; i < teeth; i += 1) {
    const a = i * step;
    const bx = Math.cos(a - baseHalf) * r;
    const by = Math.sin(a - baseHalf) * r;
    if (i === 0) ctx.moveTo(bx, by);
    else ctx.lineTo(bx, by);
    ctx.lineTo(Math.cos(a - tipHalf) * (r + depth), Math.sin(a - tipHalf) * (r + depth));
    ctx.lineTo(Math.cos(a + tipHalf) * (r + depth), Math.sin(a + tipHalf) * (r + depth));
    ctx.lineTo(Math.cos(a + baseHalf) * r, Math.sin(a + baseHalf) * r);
    ctx.arc(0, 0, r, a + baseHalf, a + step - baseHalf);
  }
  ctx.closePath();
}

/** 던져진 기어와 기어 톱니 탄환. */
function drawThrownGear(ctx: CanvasRenderingContext2D, g: ThrownGear, tick: number): void {
  const r = g.r;
  const heavy = r > 10;
  const teeth = heavy ? 8 : 7;
  const returning = g.returning && g.returnAngle !== undefined;
  const dir = returning ? (g.returnAngle as number) : Math.atan2(g.vy, g.vx);
  const trailLen = heavy ? 24 : 15;
  const rimColor = returning ? AMBER_LIGHT : STEEL_RIM;

  ctx.save();
  ctx.translate(g.x, g.y);

  // ---- 진행 반대 방향 잔상 ----
  ctx.save();
  ctx.rotate(dir + Math.PI);
  const trail = ctx.createLinearGradient(0, 0, trailLen, 0);
  trail.addColorStop(0, returning ? 'rgba(251, 191, 36, 0.5)' : 'rgba(148, 163, 184, 0.42)');
  trail.addColorStop(0.55, returning ? 'rgba(251, 191, 36, 0.14)' : 'rgba(148, 163, 184, 0.12)');
  trail.addColorStop(1, 'rgba(148, 163, 184, 0)');
  ctx.fillStyle = trail;
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.7);
  ctx.quadraticCurveTo(trailLen * 0.6, -r * 0.4, trailLen, 0);
  ctx.quadraticCurveTo(trailLen * 0.6, r * 0.4, 0, r * 0.7);
  ctx.closePath();
  ctx.fill();
  // 뒤따르는 유령 기어
  ctx.globalAlpha = 0.15;
  ctx.strokeStyle = returning ? AMBER : '#94a3b8';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(trailLen * 0.46, 0, r * 0.9, 0, TAU);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.restore();

  // ---- 몸통: 강철 그라디언트 ----
  ctx.save();
  ctx.rotate(g.spin);
  if (returning) {
    ctx.shadowColor = AMBER;
    ctx.shadowBlur = 14;
  } else if (heavy) {
    ctx.shadowColor = 'rgba(148, 163, 184, 0.75)';
    ctx.shadowBlur = 5;
  }
  const body = ctx.createRadialGradient(-r * 0.4, -r * 0.4, r * 0.08, 0, 0, r * 1.05);
  body.addColorStop(0, '#e8eef5');
  body.addColorStop(0.36, '#93a3b4');
  body.addColorStop(0.74, '#4c5c6e');
  body.addColorStop(1, '#1e293b');
  ctx.fillStyle = body;
  ctx.strokeStyle = rimColor;
  ctx.lineWidth = 1.4;
  gearToothPath(ctx, r, teeth, heavy ? 4 : 3);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;

  // 판 두께를 읽히게 하는 안쪽 링
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.5)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.74, 0, TAU);
  ctx.stroke();

  // 스포크
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.42)';
  ctx.lineWidth = Math.max(1, r * 0.12);
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * TAU + Math.PI / 4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.42);
    ctx.lineTo(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95);
    ctx.stroke();
  }

  // 허브
  const hub = ctx.createRadialGradient(-r * 0.14, -r * 0.14, r * 0.04, 0, 0, r * 0.44);
  hub.addColorStop(0, '#f8fafc');
  hub.addColorStop(0.55, '#94a3b8');
  hub.addColorStop(1, '#334155');
  ctx.fillStyle = hub;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.42, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = rimColor;
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // 축 구멍
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(1.2, r * 0.15), 0, TAU);
  ctx.fill();

  // 리벳
  ctx.fillStyle = returning ? AMBER_PALE : 'rgba(226, 232, 240, 0.82)';
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * TAU;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, Math.max(0.9, r * 0.07), 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  // ---- 되돌아오는 기어 표식: 점선으로 맥동하는 금빛 테 ----
  if (returning) {
    const pulse = 0.45 + 0.3 * Math.sin(tick * 0.24);
    ctx.globalAlpha = pulse;
    ctx.strokeStyle = AMBER;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, r + 5, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }

  ctx.restore();
}

/** 회전기어: 판정과 같은 호 반경·각도 안전 구간을 그대로 시각화한다. */
function drawRotor(ctx: CanvasRenderingContext2D, rotor: Rotor, tick: number): void {
  const { outerR, armWidth, teeth } = rotor;
  const arcRadius = outerR - armWidth / 2;
  const innerEdge = arcRadius - armWidth / 2;
  const outerEdge = arcRadius + armWidth / 2;
  const { toothSweep, gapHalf, toothHalf } = rotorAngles(rotor);
  // gearKnightHitTest의 centerSafeRadius(28 + 플레이어 반지름) 중 중심부
  const safeCore = 28;

  ctx.save();
  ctx.translate(rotor.cx, rotor.cy);
  ctx.rotate(rotor.angle);

  // ---- 안전 통로(이빨 사이) 옅은 냉광 ----
  for (let t = 0; t < teeth; t += 1) {
    const center = t * toothSweep + toothSweep / 2;
    const wedge = ctx.createRadialGradient(0, 0, safeCore, 0, 0, outerEdge);
    wedge.addColorStop(0, 'rgba(103, 232, 249, 0.02)');
    wedge.addColorStop(0.72, 'rgba(103, 232, 249, 0.075)');
    wedge.addColorStop(1, 'rgba(103, 232, 249, 0.015)');
    ctx.fillStyle = wedge;
    ctx.beginPath();
    ctx.moveTo(
      Math.cos(center - gapHalf / 2) * safeCore,
      Math.sin(center - gapHalf / 2) * safeCore,
    );
    ctx.arc(0, 0, outerEdge, center - gapHalf / 2, center + gapHalf / 2);
    ctx.closePath();
    ctx.fill();
  }

  // ---- 회전하는 금속 이빨 ----
  for (let t = 0; t < teeth; t += 1) {
    const a0 = t * toothSweep;
    const from = a0 - toothHalf;
    const to = a0 + toothHalf;
    const shimmer = 0.5 + 0.5 * Math.sin(tick * 0.08 + t);
    const band = ctx.createRadialGradient(0, 0, innerEdge, 0, 0, outerEdge);
    band.addColorStop(0, '#7c2d12');
    band.addColorStop(0.2, '#b45309');
    band.addColorStop(0.48, AMBER);
    band.addColorStop(0.7, '#fcd34d');
    band.addColorStop(1, '#92400e');
    ctx.strokeStyle = band;
    ctx.lineWidth = armWidth;
    ctx.beginPath();
    ctx.arc(0, 0, arcRadius, from, to);
    ctx.stroke();

    // 바깥·안쪽 모서리 라인
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = `rgba(254, 243, 199, ${0.45 + 0.2 * shimmer})`;
    ctx.beginPath();
    ctx.arc(0, 0, outerEdge - 0.8, from, to);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(69, 26, 3, 0.75)';
    ctx.beginPath();
    ctx.arc(0, 0, innerEdge + 0.8, from, to);
    ctx.stroke();

    // 이빨 안쪽 홈
    ctx.strokeStyle = 'rgba(69, 26, 3, 0.35)';
    ctx.lineWidth = 1;
    for (const k of [0.34, 0.66] as const) {
      const a = from + (to - from) * k;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (innerEdge + 2), Math.sin(a) * (innerEdge + 2));
      ctx.lineTo(Math.cos(a) * (outerEdge - 2), Math.sin(a) * (outerEdge - 2));
      ctx.stroke();
    }

    // 안전 통로 경계 마커: 이빨 끝단과 정확히 일치
    ctx.strokeStyle = AMBER_PALE;
    ctx.lineWidth = 2;
    for (const a of [from, to] as const) {
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (innerEdge + 1), Math.sin(a) * (innerEdge + 1));
      ctx.lineTo(Math.cos(a) * (outerEdge - 1), Math.sin(a) * (outerEdge - 1));
      ctx.stroke();
    }
  }

  // ---- 중심 안전 구멍 ----
  const hub = ctx.createRadialGradient(-5, -5, 2, 0, 0, safeCore + 4);
  hub.addColorStop(0, 'rgba(30, 41, 59, 0.72)');
  hub.addColorStop(0.65, 'rgba(15, 23, 42, 0.55)');
  hub.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = hub;
  ctx.beginPath();
  ctx.arc(0, 0, safeCore + 4, 0, TAU);
  ctx.fill();

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([3, 4]);
  ctx.beginPath();
  ctx.arc(0, 0, safeCore, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 16, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = 'rgba(245, 158, 11, 0.75)';
  ctx.beginPath();
  ctx.arc(0, 0, 3, 0, TAU);
  ctx.fill();

  ctx.restore();
}

/** 검격 연출과 발사 궤적. 위험 폭은 sl.width를 그대로 유지한다. */
/* ---------------------------------------------------------------------------
 * CMD-20261211-010 — 검격 연출
 *
 * 판정은 `gearKnight.ts`의 `gearKnightHitTest`가 발사된 순간부터 residue 동안
 * `|pos - 플레이어 좌표| < width / 2`로 '폭 전체'에 적용한다. 그래서 연출도
 * 폭 전체를 검 한 자루의 날로 채워 그리고, 칼날이 지나간 곳만 위험해 보이는
 * 표현은 쓰지 않는다. 경고·발사 시점, 방향, 폭, 타이밍은 sl의 값만 읽는다.
 * --------------------------------------------------------------------------- */

/** 검격이 발사된 순간의 residue(최대 잔류 프레임)를 기억해 연출 진행률을 구한다. */
const slashFireTotals = new WeakMap<SlashAttack, number>();

function slashFireAge(sl: SlashAttack): number {
  if (!slashFireTotals.has(sl)) slashFireTotals.set(sl, Math.max(1, sl.residue));
  return Math.max(0, (slashFireTotals.get(sl) as number) - sl.residue);
}

/** 예고가 시작된 시점의 windup을 기억해 예고 진행률을 구한다(기존 동작 유지). */
function slashWindupProgress(sl: SlashAttack): number {
  if (!slashWindupTotals.has(sl)) slashWindupTotals.set(sl, Math.max(1, sl.windup));
  const total = slashWindupTotals.get(sl) as number;
  return Math.min(1, Math.max(0, 1 - sl.windup / total));
}

/**
 * 검을 휘두르는 팔 자세(라디안)와 잔상 강도.
 * 검격 상태의 windup/residue만 읽어 계산하며, 판정·타이밍에는 관여하지 않는다.
 * 두 번째(echo) 검격은 톱니가 이어받으므로 칼을 다시 휘두르지 않는다.
 */
function swordSwingPose(slashes?: SlashAttack[]): { arm: number; trail: number } {
  if (!slashes || slashes.length === 0) return { arm: 0, trail: 0 };
  let raise = 0;
  let strike = 0;
  for (const sl of slashes) {
    if (sl.echo) continue;
    if (!sl.fired) {
      const r = Math.max(0, Math.min(1, (24 - sl.windup) / 24));
      raise = Math.max(raise, r * r * (3 - 2 * r));
    } else {
      const age = slashFireAge(sl);
      if (age < 18) {
        const t = 1 - age / 18;
        strike = Math.max(strike, t * t * t);
      }
    }
  }
  return { arm: -0.9 * raise + 1.5 * strike, trail: strike };
}

/** 폭 전체가 판정인 검격 띠의 바탕과 경계. 위·아래 선이 곧 판정 폭이다. */
function drawDangerBand(
  ctx: CanvasRenderingContext2D,
  length: number,
  half: number,
  main: string,
  pale: string,
  strength: number,
): void {
  ctx.fillStyle = `rgba(${main}, ${0.06 + 0.13 * strength})`;
  ctx.fillRect(0, -half, length, half * 2);
  // 경계선은 residue가 끝날 때까지 사라지지 않게 최소 밝기를 둔다.
  ctx.strokeStyle = `rgba(${pale}, ${0.45 + 0.35 * strength})`;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -half);
  ctx.lineTo(length, -half);
  ctx.moveTo(0, half);
  ctx.lineTo(length, half);
  ctx.stroke();
}

/**
 * 검흔 두께 프로파일(0~1). 아레나 중앙 쪽(u≈0.42)이 가장 두껍고, 양 끝은 날카롭게 0으로 빠진다.
 * 실제 두께는 부르는 쪽에서 half(판정 띠 반폭)를 곱해 정한다 — 띠 밖으로 넘기지 않는다.
 */
function slashCutProfile(u: number): number {
  const t = Math.max(0, Math.min(1, u));
  const peak = 0.42;
  const rise = t < peak ? t / peak : (1 - t) / (1 - peak);
  return Math.pow(Math.max(0, rise), 0.55);
}

/** 두께 프로파일을 따라 0~front 구간을 잇는 렌즈 모양 경로(중심축 대칭). */
function slashCutLens(
  ctx: CanvasRenderingContext2D,
  front: number,
  length: number,
  halfPeak: number,
): void {
  const steps = Math.max(6, Math.min(40, Math.ceil(front / 12)));
  ctx.beginPath();
  for (let i = 0; i <= steps; i += 1) {
    const x = (front * i) / steps;
    const y = halfPeak * slashCutProfile(x / length);
    if (i === 0) ctx.moveTo(x, -y);
    else ctx.lineTo(x, -y);
  }
  for (let i = steps; i >= 0; i -= 1) {
    const x = (front * i) / steps;
    ctx.lineTo(x, halfPeak * slashCutProfile(x / length));
  }
  ctx.closePath();
}

/**
 * 발사된 검흔. 세워진 검이 화면을 베고 지나간 듯한 '두께'를 여러 겹으로 쌓는다.
 * 넓은 청백 광륜 → 은백 본체 → 고휘도 심 → 평행 발광 띠 순서다.
 * 모든 두께는 띠 반폭 half 안쪽에서 끝나, 위험 구역이 실제보다 넓어 보이지 않는다.
 * front는 칼날이 지나간 끝단이다.
 */
function drawSlashCut(
  ctx: CanvasRenderingContext2D,
  length: number,
  front: number,
  half: number,
  volume: number,
  alpha: number,
  echo: boolean,
): void {
  if (front <= 0.5 || alpha <= 0 || volume <= 0) return;
  const tint = echo ? '254, 205, 211' : '226, 232, 240';
  const cool = echo ? '244, 63, 94' : '186, 230, 253';
  const wide = Math.min(half, half * (0.72 + 0.26 * volume));
  const body = Math.min(half, half * 0.9 * volume);

  // 1) 넓은 광륜: 띠 경계(±half)에서 투명해져 판정 폭을 넘지 않는다.
  const bloom = ctx.createLinearGradient(0, -wide, 0, wide);
  bloom.addColorStop(0, `rgba(${cool}, 0)`);
  bloom.addColorStop(0.5, `rgba(${cool}, ${0.34 * alpha})`);
  bloom.addColorStop(1, `rgba(${cool}, 0)`);
  slashCutLens(ctx, front, length, wide);
  ctx.fillStyle = bloom;
  ctx.fill();

  if (body <= 0.3) return;

  // 2) 은백 본체: 중앙이 밝고 가장자리로 부드럽게 사라지는 볼륨.
  const grad = ctx.createLinearGradient(0, -body, 0, body);
  grad.addColorStop(0, `rgba(${tint}, 0)`);
  grad.addColorStop(0.1, `rgba(${tint}, ${0.3 * alpha})`);
  grad.addColorStop(0.3, `rgba(${tint}, ${0.62 * alpha})`);
  grad.addColorStop(0.5, `rgba(255, 255, 255, ${0.7 * alpha})`);
  grad.addColorStop(0.7, `rgba(${tint}, ${0.62 * alpha})`);
  grad.addColorStop(0.9, `rgba(${tint}, ${0.3 * alpha})`);
  grad.addColorStop(1, `rgba(${tint}, 0)`);
  slashCutLens(ctx, front, length, body);
  ctx.fillStyle = grad;
  ctx.fill();

  // 3) 청백 테: 본체 윤곽을 따라 얇게 둘러 빛의 두께를 읽게 한다(띠 경계 안쪽).
  slashCutLens(ctx, front, length, body);
  ctx.strokeStyle = `rgba(${cool}, ${0.55 * alpha})`;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // 4) 고휘도 심: 두께가 줄어도 끝까지 남아 '칼자국'으로 읽힌다.
  const coreHalf = Math.max(0.9, half * 0.12 + body * 0.22);
  const core = ctx.createLinearGradient(0, -coreHalf, 0, coreHalf);
  core.addColorStop(0, `rgba(${tint}, 0)`);
  core.addColorStop(0.5, `rgba(255, 255, 255, ${0.9 * alpha})`);
  core.addColorStop(1, `rgba(${tint}, 0)`);
  slashCutLens(ctx, front, length, coreHalf);
  ctx.fillStyle = core;
  ctx.fill();

  // 5) 겹친 발광 띠: 본체 안쪽 두 줄이 레이어감을 만든다.
  ctx.strokeStyle = `rgba(${cool}, ${0.45 * alpha})`;
  ctx.lineWidth = 1;
  for (const factor of [0.62, 0.95] as const) {
    slashCutLens(ctx, front, length, body * factor);
    ctx.stroke();
  }
}

/**
 * 예고 단계의 중심선. 아직 발사 전임이 분명히 읽히도록 얇은 점선만 쓴다.
 * 발사 순간의 두꺼운 은백 검흔과 대비시켜 타격감을 살린다.
 */
function drawSlashWarningLine(
  ctx: CanvasRenderingContext2D,
  length: number,
  alpha: number,
  pale: string,
): void {
  if (alpha <= 0) return;
  ctx.save();
  ctx.setLineDash([6, 9]);
  ctx.strokeStyle = `rgba(${pale}, ${0.3 * alpha})`;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(length, 0);
  ctx.stroke();
  ctx.strokeStyle = `rgba(${pale}, ${0.7 * alpha})`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(length, 0);
  ctx.stroke();
  ctx.restore();
}

/**
 * 바닥에 **세워진** 톱니바퀴. 진행축(x)으로 좁은 타원이 바퀴의 옆면이고,
 * 테두리를 따라 선 이빨이 돌아간다 — 위에서 본 눕힌 원판이 아니라 세워진 바퀴로 읽힌다.
 * 크기·회전만 받아 그리며 판정·타이밍에는 관여하지 않는다.
 */
function drawStandingGear(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  teeth: number,
  spin: number,
  alpha: number,
): void {
  if (alpha <= 0.02 || ry < 1.2) return;
  const tooth = Math.max(1.9, ry * 0.34);
  const rim = Math.max(1, ry * 0.16);

  // 1) 뒤쪽 옆면: 살짝 밀어 그려 바퀴의 두께를 만든다.
  ctx.fillStyle = `rgba(26, 13, 6, ${0.85 * alpha})`;
  ctx.beginPath();
  ctx.ellipse(cx + rx * 0.95, cy, rx, ry, 0, 0, TAU);
  ctx.fill();

  // 2) 바퀴 몸통: 세워진 바퀴의 옆면. 위·아래 가장자리에만 빛이 걸린다.
  const body = ctx.createLinearGradient(cx, cy - ry, cx, cy + ry);
  body.addColorStop(0, `rgba(214, 150, 66, ${0.95 * alpha})`);
  body.addColorStop(0.16, `rgba(96, 56, 18, ${0.95 * alpha})`);
  body.addColorStop(0.5, `rgba(48, 24, 7, ${0.95 * alpha})`);
  body.addColorStop(0.84, `rgba(96, 56, 18, ${0.95 * alpha})`);
  body.addColorStop(1, `rgba(196, 128, 52, ${0.95 * alpha})`);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU);
  ctx.fill();

  // 2-1) 회전하는 테두리 홈: 바퀴가 구르는 결을 보여 준다.
  ctx.strokeStyle = `rgba(24, 12, 4, ${0.55 * alpha})`;
  ctx.lineWidth = Math.max(0.8, ry * 0.07);
  ctx.beginPath();
  for (let i = 0; i < teeth * 2; i += 1) {
    const a = spin * 1.3 + (i / (teeth * 2)) * TAU;
    const c = Math.cos(a);
    const s = Math.sin(a);
    ctx.moveTo(cx + c * rx * 0.86, cy + s * ry * 0.9);
    ctx.lineTo(cx + c * rx * 0.86, cy + s * ry * 0.99);
  }
  ctx.stroke();

  // 3) 이빨: 타원 테두리에서 바깥 법선 방향으로 뻗는다.
  ctx.strokeStyle = `rgba(245, 158, 11, ${0.98 * alpha})`;
  ctx.lineWidth = Math.max(1.4, rim * 0.95);
  ctx.beginPath();
  for (let i = 0; i < teeth; i += 1) {
    const a = spin + (i / teeth) * TAU;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const px = cx + c * rx;
    const py = cy + s * ry;
    const nx = c / rx;
    const ny = s / ry;
    const nl = Math.hypot(nx, ny) || 1;
    ctx.moveTo(px, py);
    ctx.lineTo(px + (nx / nl) * tooth, py + (ny / nl) * tooth);
  }
  ctx.stroke();

  // 4) 금속 테두리와 안쪽 테
  ctx.strokeStyle = `rgba(254, 243, 199, ${0.9 * alpha})`;
  ctx.lineWidth = rim;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = `rgba(120, 72, 24, ${0.9 * alpha})`;
  ctx.lineWidth = Math.max(0.9, rim * 0.9);
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 0.58, ry * 0.58, 0, 0, TAU);
  ctx.stroke();

  // 5) 스포크
  ctx.strokeStyle = `rgba(254, 243, 199, ${0.55 * alpha})`;
  ctx.lineWidth = Math.max(0.8, rim * 0.8);
  ctx.beginPath();
  for (let k = 0; k < 4; k += 1) {
    const a = spin * 0.5 + (k / 4) * TAU + Math.PI / 4;
    ctx.moveTo(cx + Math.cos(a) * rx * 0.16, cy + Math.sin(a) * ry * 0.16);
    ctx.lineTo(cx + Math.cos(a) * rx * 0.54, cy + Math.sin(a) * ry * 0.54);
  }
  ctx.stroke();

  // 6) 축
  ctx.fillStyle = `rgba(254, 240, 138, ${0.95 * alpha})`;
  ctx.beginPath();
  ctx.ellipse(cx, cy, Math.max(1, rx * 0.22), Math.max(1, ry * 0.22), 0, 0, TAU);
  ctx.fill();

  // 7) 앞쪽 가장자리 하이라이트: 세워진 바퀴의 날이 서 있는 쪽.
  ctx.strokeStyle = `rgba(255, 255, 255, ${0.5 * alpha})`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(cx - rx * 0.28, cy, rx * 0.62, ry * 0.86, 0, Math.PI * 0.62, Math.PI * 1.38);
  ctx.stroke();
}

/**
 * 2연타 후속타 — 첫 검격이 지나간 축 위로 세운 톱니들이 유성처럼 밀려온다.
 * 선두에는 큰 톱니가 촘촘히 몰려 있고, 뒤로 갈수록 간격·크기·밝기가 줄어들며
 * 빛의 꼬리가 길게 이어진다. 그리기 반경은 0.9배(CMD-010)를 유지하고
 * 모든 요소는 띠 반폭 ±half 안쪽에 머문다. 이동·회전·판정에는 관여하지 않는다.
 */
function drawEchoGearComet(
  ctx: CanvasRenderingContext2D,
  length: number,
  half: number,
  age: number,
  alpha: number,
  spinBase: number,
): void {
  if (alpha <= 0.02) return;
  const ry = Math.max(5, half * 0.76 * 0.9);
  // 선두는 화면을 가로지르는 속도로 달리고, 지나간 뒤에는 꼬리가 남는다.
  const headX = age * 21;
  const tailLen = length * 0.8;
  if (headX < -tailLen) return;

  // 1) 꼬리 빛줄기: 선두에서 뒤로 길게 사라지는 유성 꼬리(가는 심 + 넓은 잔광).
  const tail = ctx.createLinearGradient(headX, 0, headX - tailLen, 0);
  tail.addColorStop(0, `rgba(255, 236, 238, ${0.85 * alpha})`);
  tail.addColorStop(0.12, `rgba(255, 205, 211, ${0.5 * alpha})`);
  tail.addColorStop(0.45, `rgba(244, 63, 94, ${0.24 * alpha})`);
  tail.addColorStop(1, 'rgba(244, 63, 94, 0)');
  ctx.fillStyle = tail;
  ctx.beginPath();
  ctx.moveTo(headX, -ry * 0.88);
  ctx.quadraticCurveTo(headX - tailLen * 0.34, -ry * 0.42, headX - tailLen, 0);
  ctx.quadraticCurveTo(headX - tailLen * 0.34, ry * 0.42, headX, ry * 0.88);
  ctx.closePath();
  ctx.fill();

  // 선두 불꽃: 유성의 핵.
  const flare = ctx.createRadialGradient(headX, 0, 1, headX, 0, ry * 1.05);
  flare.addColorStop(0, `rgba(255, 255, 255, ${0.9 * alpha})`);
  flare.addColorStop(0.35, `rgba(255, 228, 230, ${0.45 * alpha})`);
  flare.addColorStop(1, 'rgba(244, 63, 94, 0)');
  ctx.fillStyle = flare;
  ctx.beginPath();
  ctx.ellipse(headX, 0, ry * 1.05, ry * 0.95, 0, 0, TAU);
  ctx.fill();
  // 유성의 심: 선두에서 앞쪽 절반만 남는 고휘도 줄기.
  const core = ctx.createLinearGradient(headX, 0, headX - tailLen * 0.55, 0);
  core.addColorStop(0, `rgba(255, 255, 255, ${0.85 * alpha})`);
  core.addColorStop(0.35, `rgba(255, 228, 230, ${0.4 * alpha})`);
  core.addColorStop(1, 'rgba(255, 228, 230, 0)');
  ctx.strokeStyle = core;
  ctx.lineWidth = Math.max(1.2, ry * 0.16);
  ctx.beginPath();
  ctx.moveTo(headX, 0);
  ctx.lineTo(headX - tailLen * 0.55, 0);
  ctx.stroke();

  // 2) 꼬리 스파크: 뒤로 갈수록 작고 흐려지며 양옆으로 흩어진다.
  ctx.fillStyle = `rgba(255, 241, 242, ${0.8 * alpha})`;
  for (let i = 0; i < 34; i += 1) {
    const t = i / 33;
    const x = headX - tailLen * Math.pow(t, 0.8);
    const off = Math.sin(i * 2.7 + spinBase * 3) * ry * 0.55 * (0.4 + 0.6 * t);
    const size = (3 - 2.1 * t) * (1 + 0.35 * Math.sin(i * 1.9));
    ctx.globalAlpha = (1 - t) * (1 - t) * alpha;
    ctx.fillRect(x, off - size / 2, size, size);
  }
  ctx.globalAlpha = 1;

  // 3) 세운 톱니: 선두에 촘촘히, 뒤로 갈수록 간격·크기·밝기가 줄어든다.
  const count = 12;
  for (let i = 0; i < count; i += 1) {
    const t = i / (count - 1);
    const back = i === 0 ? 0 : 4 + Math.pow(i, 1.9) * 3.4;
    const x = headX - back;
    if (x < -ry * 2 || x > length + ry * 2) continue;
    const scale = 1 - 0.52 * t;
    const a = alpha * (1 - 0.72 * t);
    const rx = Math.max(1.4, ry * 0.36 * scale);
    const rry = ry * scale;
    // 바퀴 뒤로 짧게 끌리는 잔상: 꼬리가 이어져 보이게 한다.
    const smear = ctx.createLinearGradient(x, 0, x - rry * 2.6, 0);
    smear.addColorStop(0, `rgba(255, 228, 230, ${0.35 * a})`);
    smear.addColorStop(1, 'rgba(244, 63, 94, 0)');
    ctx.fillStyle = smear;
    ctx.beginPath();
    ctx.moveTo(x, -rry * 0.5);
    ctx.lineTo(x - rry * 2.6, 0);
    ctx.lineTo(x, rry * 0.5);
    ctx.closePath();
    ctx.fill();
    drawStandingGear(ctx, x, 0, rx, rry, 9, spinBase + x / Math.max(4, rry) * 2, a);
  }

  // 4) 선두 절단면: 바퀴가 검흔을 가르고 나가는 지점.
  if (headX > 0 && headX < length + ry) {
    ctx.strokeStyle = `rgba(255, 245, 245, ${0.55 * alpha})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(headX, -half * 0.72);
    ctx.lineTo(headX, half * 0.72);
    ctx.stroke();
  }
}

/** 예고: 들어 올린 칼(또는 따라올 톱니)을 보여 주고, 판정 폭 전체를 미리 깔아 둔다. */
function drawSlashWindup(
  ctx: CanvasRenderingContext2D,
  sl: SlashAttack,
  length: number,
  half: number,
): void {
  const echo = sl.echo === true;
  const progress = slashWindupProgress(sl);
  // CMD-20261222-006 P0-A: 6f 토글(5Hz)로 검격 경고 띠·앞단 밝기가 반복 전환되던 것을 지속 표시로 바꾼다.
  // 판정 폭·예고 시간·수치는 그대로이고 그리기 알파만 고정한다(경고 띠는 사라지지 않는다).
  // 두 번째 경고는 발사 직전(windup<=18)에 한 번 더 강조해 "한 번 더 온다"를 읽게 한다.
  const reemphasis = echo && sl.windup <= 18;
  const main = echo ? '244, 63, 94' : '251, 191, 36';
  const pale = echo ? '254, 205, 211' : '254, 230, 138';
  const strength = 0.45 * (reemphasis ? 1.35 : 1) + progress * 0.25;

  // 판정 폭 전체를 먼저 보여 준다. 칼이 아직 내려오지 않았어도 이 띠는 위험하다.
  drawDangerBand(ctx, length, half, main, pale, strength);

  // 예고: 칼도 톱니도 그리지 않는다. 아직 발사 전임이 읽히도록 얇은 점선만 깔아 둔다.
  // 2연타 후속 톱니는 1타 검격이 지나간 뒤(발사 단계)에만 나타난다.
  drawSlashWarningLine(ctx, length, 0.55 + progress * 0.45, pale);

  // 남은 시간 눈금: 참격선 위의 짧은 금지표처럼 켜진다.
  const stepPx = 26;
  const count = Math.max(1, Math.floor(length / stepPx));
  for (let i = 0; i <= count; i += 1) {
    const t = i / count;
    const x = length * t;
    const lit = t <= progress;
    ctx.strokeStyle = lit ? `rgba(${pale}, 0.85)` : `rgba(${main}, 0.16)`;
    ctx.lineWidth = lit ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x, -3.4);
    ctx.lineTo(x, 3.4);
    ctx.stroke();
  }

  // 밝아지는 앞단: 참격선이 곧 뻗어 나갈 자리
  const headX = length * progress;
  ctx.strokeStyle = `rgba(${pale}, 0.9)`;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(headX, -7);
  ctx.lineTo(headX, 7);
  ctx.stroke();
}

/** 발사: 폭 전체가 즉시 위험해지고, 그 위로 세워진 검이 굵은 검흔을 남기며 지나간다. */
function drawSlashStrike(
  ctx: CanvasRenderingContext2D,
  sl: SlashAttack,
  length: number,
  half: number,
): void {
  const echo = sl.echo === true;
  const age = slashFireAge(sl);
  const total = slashFireTotals.get(sl) as number;
  // residue가 끝날 때까지 띠는 위험하게 남는다. 마지막 10프레임에서만 숨을 죽인다.
  const fade = Math.min(1, sl.residue / 10);
  const main = echo ? '244, 63, 94' : '251, 191, 36';
  const pale = echo ? '254, 205, 211' : '254, 230, 138';
  const intensity = Math.max(0.35, Math.min(1, sl.residue / Math.max(1, total * 0.6)));
  // 발사 직후 5프레임 동안 시작단→끝단으로 칼날이 쓸고 지나간다.
  const swept = length * Math.min(1, age / 5);

  // 1) 판정 폭 전체를 먼저 채운다(칼날이 아직 지나지 않은 곳도 위험하다).
  ctx.fillStyle = `rgba(${main}, ${0.1 + 0.16 * intensity})`;
  ctx.fillRect(0, -half, length, half * 2);

  // 두께 곡선: 3프레임 만에 최대로 팽창 → 잠깐 유지 → residue 앞부분에서 빠르게 가늘어진다.
  const inflate = Math.min(1, age / 3);
  const deflate = age <= 7 ? 1 : Math.max(0, 1 - (age - 7) / Math.max(6, total * 0.62));
  const volume = inflate * deflate;

  if (!echo) {
    // 2) 발동 순간 섬광: 띠 안쪽만 3프레임 하얗게 번쩍인다.
    if (age < 3) {
      const boom = ctx.createLinearGradient(0, -half, 0, half);
      boom.addColorStop(0, 'rgba(255, 255, 255, 0)');
      boom.addColorStop(0.5, `rgba(255, 255, 255, ${0.5 * (1 - age / 3)})`);
      boom.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = boom;
      ctx.fillRect(0, -half, length, half * 2);
    }
    // 3) 굵게 팽창했다가 가늘어지는 검흔(다중 레이어 발광).
    //    초반 몇 프레임은 뒤로 밀린 잔상 한 겹을 더 그어 베고 지나가는 속도를 만든다.
    if (age < 8) {
      ctx.save();
      ctx.translate(-22 * (1 - age / 8), 0);
      drawSlashCut(ctx, length, swept, half, volume * 0.8, 0.3 * (1 - age / 8), false);
      ctx.restore();
    }
    drawSlashCut(
      ctx,
      length,
      swept,
      half,
      volume,
      (0.55 + 0.45 * fade) * (0.72 + 0.28 * intensity),
      false,
    );
    // 4) 짧은 빛 입자: 중심축 근처에만 남아 위험 폭보다 넓게 보이지 않는다.
    if (age < 14) {
      const life = 1 - age / 14;
      ctx.fillStyle = `rgba(226, 232, 240, ${0.5 * life})`;
      for (let i = 0; i < 10; i += 1) {
        const x = (length / 10) * (i + 0.5) + Math.sin(i * 2.1 + age * 0.2) * 10;
        if (x > swept) break;
        const off = Math.sin(i * 1.7 + age * 0.35) * half * 0.62;
        ctx.fillRect(x, off - 1, 2.6 * life + 1, 1.6);
      }
    }
    // 5) 쓸고 가는 앞단: 흰 절단면 + 스파크(띠 높이를 넘지 않는다).
    if (swept < length) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(swept, -half);
      ctx.lineTo(swept, half);
      ctx.stroke();
      ctx.strokeStyle = `rgba(${pale}, 0.85)`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = 0; i < 7; i += 1) {
        const y = -half + (i / 6) * half * 2;
        const len = 6 + (i % 3) * 4;
        ctx.moveTo(swept - len, y - 2);
        ctx.lineTo(swept + 1, y + 2);
      }
      ctx.stroke();
    }
  } else {
    // 6) 두 번째 검격: 첫 검흔의 발광이 남은 축 위로 세운 톱니들이 유성처럼 밀려온다.
    drawSlashCut(ctx, length, length, half, volume * 0.38, 0.34 * (0.4 + 0.6 * fade), true);
    drawEchoGearComet(ctx, length, half, age, Math.min(1, 0.6 + age * 0.12) * (0.45 + 0.55 * fade), age * 0.12);
  }

  // 7) 판정 경계는 residue 끝까지 유지한다. 이 두 선이 곧 실제 피격 폭이다.
  ctx.strokeStyle = `rgba(${pale}, ${0.5 + 0.4 * fade})`;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -half);
  ctx.lineTo(length, -half);
  ctx.moveTo(0, half);
  ctx.lineTo(length, half);
  ctx.stroke();

  // 8) 남은 잔광: 칼자국 방향과 평행한 짧은 비산만 남긴다.
  if (swept >= length) {
    ctx.strokeStyle = `rgba(203, 213, 225, ${0.22 * fade})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const x = (length / 10) * (i + 0.5);
      const off = Math.sin(i * 1.7 + age * 0.06) * Math.max(1.5, half * 0.34);
      ctx.moveTo(x - 10, off);
      ctx.lineTo(x + 12, off);
    }
    ctx.stroke();
  }
}

function drawSlashAttack(ctx: CanvasRenderingContext2D, sl: SlashAttack): void {
  const half = sl.width / 2;
  const horizontal = sl.orientation === 'h';

  ctx.save();
  if (horizontal) ctx.translate(0, sl.pos);
  else {
    ctx.translate(sl.pos, 0);
    ctx.rotate(Math.PI / 2);
  }
  const length = horizontal ? ARENA.w : ARENA.h;

  if (!sl.fired) drawSlashWindup(ctx, sl, length, half);
  else drawSlashStrike(ctx, sl, length, half);

  ctx.restore();
}

/* ---------------------------------------------------------------------------
 * 예고와 발사 궤적 끝. 위험 폭은 sl.width를 그대로 유지한다.
 * --------------------------------------------------------------------------- */

/** 기어 톱니(연쇄 기어): 맞물리기 전 카운트다운, 맞물린 뒤 금빛 발광. */
function drawChainGear(ctx: CanvasRenderingContext2D, g: ChainGear, tick: number): void {
  const r = g.r;
  ctx.save();
  ctx.translate(g.x, g.y);

  // 진행 방향 잔상
  if (g.engaged) {
    const trail = ctx.createLinearGradient(0, 0, -30, 0);
    trail.addColorStop(0, 'rgba(251, 191, 36, 0.32)');
    trail.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = trail;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.6);
    ctx.quadraticCurveTo(-18, -r * 0.3, -30, 0);
    ctx.quadraticCurveTo(-18, r * 0.3, 0, r * 0.6);
    ctx.closePath();
    ctx.fill();
  }

  // 맞물리기 카운트다운 링
  if (!g.engaged) {
    if (!chainEngageTotals.has(g)) chainEngageTotals.set(g, Math.max(1, g.engageAt));
    const total = chainEngageTotals.get(g) as number;
    const progress = Math.min(1, Math.max(0, 1 - g.engageAt / total));
    ctx.globalAlpha = 0.45;
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r + 5, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 0.95;
    ctx.strokeStyle = AMBER;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, r + 5, -Math.PI / 2, -Math.PI / 2 + TAU * progress);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  ctx.rotate(g.angle);
  if (g.engaged) {
    ctx.shadowColor = AMBER;
    ctx.shadowBlur = 12;
  }
  const body = ctx.createRadialGradient(-r * 0.36, -r * 0.36, r * 0.08, 0, 0, r * 1.05);
  if (g.engaged) {
    body.addColorStop(0, '#fde68a');
    body.addColorStop(0.42, '#b45309');
    body.addColorStop(0.8, '#7c2d12');
    body.addColorStop(1, '#451a03');
  } else {
    body.addColorStop(0, '#94a3b8');
    body.addColorStop(0.42, '#4c5c6e');
    body.addColorStop(0.8, '#334155');
    body.addColorStop(1, '#0f172a');
  }
  ctx.fillStyle = body;
  ctx.strokeStyle = g.engaged ? AMBER_LIGHT : 'rgba(148, 163, 184, 0.8)';
  ctx.lineWidth = 2;
  gearToothPath(ctx, r, 10, 3.5);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;

  // 안쪽 링과 스포크
  ctx.strokeStyle = g.engaged ? 'rgba(254, 243, 199, 0.55)' : 'rgba(15, 23, 42, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.6, 0, TAU);
  ctx.stroke();
  ctx.lineWidth = 2;
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * TAU;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.34, Math.sin(a) * r * 0.34);
    ctx.lineTo(Math.cos(a) * r * 0.58, Math.sin(a) * r * 0.58);
    ctx.stroke();
  }

  // 허브와 중심 불빛
  const hub = ctx.createRadialGradient(-r * 0.1, -r * 0.1, 1, 0, 0, r * 0.34);
  hub.addColorStop(0, g.engaged ? '#fff7ed' : '#cbd5e1');
  hub.addColorStop(1, g.engaged ? '#92400e' : '#334155');
  ctx.fillStyle = hub;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.3, 0, TAU);
  ctx.fill();
  // CMD-20261222-006 P0-A: 0.3(≈2.86Hz, 1초 창 경계) → 0.2(≈1.91Hz) 완만한 변화
  ctx.fillStyle = g.engaged
    ? `rgba(254, 240, 138, ${0.7 + 0.3 * Math.sin(tick * 0.2)})`
    : 'rgba(148, 163, 184, 0.6)';
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(1.4, r * 0.09), 0, TAU);
  ctx.fill();

  ctx.restore();
}

/**
 * 기어 나이트의 모든 구조물(던진 기어·톱니 탄환·회전기어·검격·연쇄 기어)을 그린다.
 * 회전기어를 먼저 깔아 탄환이 항상 그 위에서 읽히게 한다.
 */
export function drawGearStructures(
  ctx: CanvasRenderingContext2D,
  state: GearKnightState,
  tick = 0,
): void {
  // 1) 검격 예고는 바닥 레이어에 깔아 위험 구역을 먼저 읽게 한다.
  //    같은 자리에 겹치는 강화 2연은 뒤에 오는 톱니(echo) 경고를 위에 그려 구분한다.
  for (const sl of state.slashes) {
    if (!sl.fired && !sl.echo) drawSlashAttack(ctx, sl);
  }
  for (const sl of state.slashes) {
    if (!sl.fired && sl.echo) drawSlashAttack(ctx, sl);
  }

  // 2) 회전기어
  for (const rotor of state.rotors) drawRotor(ctx, rotor, tick);

  // 3) 던진 기어와 기어 톱니 탄환
  for (const g of state.thrown) drawThrownGear(ctx, g, tick);

  // 4) 연쇄 기어
  for (const g of state.chainGears) {
    if (g.active) drawChainGear(ctx, g, tick);
  }

  // 5) 발사된 검격은 가장 위에서 잔광을 남긴다. 톱니(echo)는 칼자국 위에 남는다.
  for (const sl of state.slashes) {
    if (sl.fired && !sl.echo) drawSlashAttack(ctx, sl);
  }
  for (const sl of state.slashes) {
    if (sl.fired && sl.echo) drawSlashAttack(ctx, sl);
  }
}

/** 무한모드 사이클 전환 배너 상태. 그리기 전용이며 판정에는 쓰지 않는다. */
export type CycleBanner = {
  text: string;
  sub: string;
  life: number;
  maxLife: number;
  accent: string;
  soft: string;
};

/**
 * 무한모드 사이클의 분위기 색조. 아레나 가장자리에 사이클 색 테두리와
 * 모서리 브래킷, 위쪽 눈금(도달 사이클 수)을 그린다.
 * 판정·충돌에는 전혀 관여하지 않는다.
 */
export function drawCycleAura(
  ctx: CanvasRenderingContext2D,
  cycle: number,
  tick: number,
  accent: { main: string; soft: string; deep: string },
  intensity = 1,
): void {
  const strength = Math.max(0, Math.min(1, intensity));
  if (strength <= 0) return;
  const pulse = 0.5 + 0.5 * Math.sin(tick * 0.06 + cycle * 1.7);

  ctx.save();

  // 가장자리 비네트 — 아레나 테두리로 갈수록 사이클 색이 번진다.
  const edge = ctx.createRadialGradient(
    ARENA.w / 2, ARENA.h / 2, ARENA.h * 0.36,
    ARENA.w / 2, ARENA.h / 2, ARENA.h * 0.8,
  );
  edge.addColorStop(0, 'rgba(0, 0, 0, 0)');
  edge.addColorStop(1, accent.deep);
  ctx.globalAlpha = 0.6 * strength;
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, ARENA.w, ARENA.h);

  // 테두리
  const border = ctx.createLinearGradient(0, 0, ARENA.w, ARENA.h);
  border.addColorStop(0, accent.main);
  border.addColorStop(0.5, accent.soft);
  border.addColorStop(1, accent.main);
  ctx.globalAlpha = strength * (0.3 + 0.25 * pulse);
  ctx.strokeStyle = border;
  ctx.lineWidth = 3;
  ctx.strokeRect(3, 3, ARENA.w - 6, ARENA.h - 6);

  // 모서리 브래킷
  const bracket = 26;
  const inset = 8;
  ctx.globalAlpha = strength * (0.45 + 0.35 * pulse);
  ctx.strokeStyle = accent.main;
  ctx.lineWidth = 2.5;
  const corners: Array<[number, number, number, number]> = [
    [inset, inset, 1, 1],
    [ARENA.w - inset, inset, -1, 1],
    [inset, ARENA.h - inset, 1, -1],
    [ARENA.w - inset, ARENA.h - inset, -1, -1],
  ];
  for (const [x, y, sx, sy] of corners) {
    ctx.beginPath();
    ctx.moveTo(x + sx * bracket, y);
    ctx.lineTo(x, y);
    ctx.lineTo(x, y + sy * bracket);
    ctx.stroke();
  }

  // 위쪽 눈금: 도달한 사이클 수만큼 짧은 표시를 채운다(최대 12).
  const total = 12;
  const filled = Math.min(total, Math.max(1, cycle));
  const gap = 12;
  const startX = ARENA.w / 2 - ((total - 1) * gap) / 2;
  for (let i = 0; i < total; i += 1) {
    const active = i < filled;
    ctx.globalAlpha = active ? strength * 0.85 : strength * 0.18;
    ctx.fillStyle = active ? accent.main : '#94a3b8';
    ctx.fillRect(startX + i * gap - 1.5, ARENA.h - 13, 3, active ? 7 : 4);
  }

  ctx.restore();
}

/**
 * `CYCLE N` 전환 배너. 사이클이 넘어갈 때만 잠깐 떠오르며,
 * 단계 전환(`gearPhaseBurst`)과 구분되는 큰 글자·색 띠를 쓴다.
 */
export function drawCycleBanner(ctx: CanvasRenderingContext2D, banner: CycleBanner): void {
  const t = 1 - banner.life / Math.max(1, banner.maxLife);
  const appear = Math.min(1, t / 0.16);
  const fade = banner.life <= 22 ? banner.life / 22 : 1;
  const alpha = Math.max(0, Math.min(1, appear * fade));
  if (alpha <= 0) return;
  const scale = 0.9 + 0.1 * Math.min(1, t / 0.35);
  const cy = ARENA.h * 0.42;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(ARENA.w / 2, cy);
  ctx.scale(scale, scale);

  // 색 띠
  const band = ctx.createLinearGradient(-ARENA.w / 2, 0, ARENA.w / 2, 0);
  band.addColorStop(0, 'rgba(2, 6, 23, 0)');
  band.addColorStop(0.5, 'rgba(2, 6, 23, 0.78)');
  band.addColorStop(1, 'rgba(2, 6, 23, 0)');
  ctx.fillStyle = band;
  ctx.fillRect(-ARENA.w / 2, -52, ARENA.w, 104);

  // 위·아래 색선
  const line = ctx.createLinearGradient(-200, 0, 200, 0);
  line.addColorStop(0, 'rgba(0, 0, 0, 0)');
  line.addColorStop(0.5, banner.accent);
  line.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.strokeStyle = line;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-210, -44);
  ctx.lineTo(210, -44);
  ctx.moveTo(-210, 44);
  ctx.lineTo(210, 44);
  ctx.stroke();

  // 본문
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 44px system-ui, -apple-system, "Segoe UI", "Apple SD Gothic Neo", sans-serif';
  ctx.shadowColor = banner.accent;
  ctx.shadowBlur = 24;
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(banner.text, 0, -6);
  ctx.shadowBlur = 0;
  ctx.font = '700 14px system-ui, -apple-system, "Segoe UI", "Apple SD Gothic Neo", sans-serif';
  ctx.fillStyle = banner.accent;
  ctx.fillText(banner.sub, 0, 30);

  ctx.restore();
}
