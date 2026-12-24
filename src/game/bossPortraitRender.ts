/**
 * 보스 초상 · 본체 공용 경량 렌더러 (CMD-20261224-013).
 *
 * 타이틀 초상(BossPortrait)과 각 보스 전투 렌더러가 **같은 보스 본체 그리기 코드**를
 * 공유한다. 이 파일은 전투 전용 일러스트(탄환·검격 띠·특이점·거울 경고 등)와 전투 엔진
 * (gearKnight·voidBoss·mirrorBoss·effects)에 의존하지 않아, 타이틀 첫 화면의 정적
 * 클로저에 전투 전용 코드가 딸려 들어오지 않는다. 그리기 연산·수치는 기존과 동일하다.
 */
import { hpToStage } from './types';
import type { SlashAttack } from './gearKnight';
import { drawMirrorEntity } from './mirrorEntityPrimitives';

const TAU = Math.PI * 2;

function parseHex(hex: string): [number, number, number] {
  const v = hex.replace('#', '');
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
}

/** 두 색 사이를 섞는다. rage(0~1)에 따라 금빛 → 핏빛으로 바뀌는 연출에 쓴다. */
function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = parseHex(a);
  const [r2, g2, b2] = parseHex(b);
  const k = Math.max(0, Math.min(1, t));
  const to = (v: number) => Math.round(v).toString(16).padStart(2, '0');
  return `#${to(r1 + (r2 - r1) * k)}${to(g1 + (g2 - g1) * k)}${to(b1 + (b2 - b1) * k)}`;
}

/** #rrggbb 색에 투명도를 붙인다. */
function alpha(hex: string, a: number): string {
  const [r, g, b] = parseHex(hex);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, a))})`;
}

/** 톱니가 있는 기어 외곽선 경로. */
function gearPath(ctx: CanvasRenderingContext2D, radius: number, teeth: number, depth: number, phase = 0): void {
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

function drawOrbitGear(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  teeth: number,
  spin: number,
  lit: string,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(spin);
  const body = ctx.createRadialGradient(-radius * 0.3, -radius * 0.3, radius * 0.2, 0, 0, radius + 4);
  body.addColorStop(0, '#4a3a1c');
  body.addColorStop(0.6, '#2b2417');
  body.addColorStop(1, '#141109');
  ctx.fillStyle = body;
  gearPath(ctx, radius, teeth, radius * 0.28);
  ctx.fill();
  ctx.strokeStyle = lit;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.32, 0, TAU);
  ctx.stroke();
  ctx.globalAlpha = 0.5;
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * TAU + 0.3;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * radius * 0.34, Math.sin(a) * radius * 0.34);
    ctx.lineTo(Math.cos(a) * radius * 0.78, Math.sin(a) * radius * 0.78);
    ctx.stroke();
  }
  ctx.restore();
}

/** 크로노의 얼굴: 여러 겹의 시계 문자판. */
function drawChronoFace(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  tick: number,
  rage: number,
  stage: number,
): void {
  const rim = mix('#d6a83f', '#b91c1c', rage);
  const rimLight = mix('#ffe7a0', '#fca5a5', rage);
  const glow = mix('#63d6c2', '#fb7185', rage);

  // 바깥 베젤 (입체 금장)
  const bezel = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.2, cx, cy, r);
  bezel.addColorStop(0, rimLight);
  bezel.addColorStop(0.55, rim);
  bezel.addColorStop(1, '#6b3f0a');
  ctx.fillStyle = bezel;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#3f2506';
  ctx.lineWidth = 2;
  ctx.stroke();

  // 베젤 눈금
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * TAU - Math.PI / 2;
    const long = i % 3 === 0;
    ctx.strokeStyle = long ? 'rgba(63, 37, 6, 0.85)' : 'rgba(63, 37, 6, 0.45)';
    ctx.lineWidth = long ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 1), cy + Math.sin(a) * (r - 1));
    ctx.lineTo(cx + Math.cos(a) * (r - (long ? 6 : 3.5)), cy + Math.sin(a) * (r - (long ? 6 : 3.5)));
    ctx.stroke();
  }

  // 문자판
  const dialR = r * 0.76;
  const dial = ctx.createRadialGradient(cx, cy - dialR * 0.35, dialR * 0.15, cx, cy, dialR);
  dial.addColorStop(0, '#1d3040');
  dial.addColorStop(0.7, '#0d1824');
  dial.addColorStop(1, '#050a12');
  ctx.fillStyle = dial;
  ctx.beginPath();
  ctx.arc(cx, cy, dialR, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // 시간 눈금
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * TAU - Math.PI / 2;
    const long = i % 3 === 0;
    const pulse = 0.45 + 0.35 * Math.sin(tick * 0.06 - i * 0.5);
    ctx.strokeStyle = long ? `rgba(253, 230, 138, ${0.5 + pulse * 0.4})` : `rgba(251, 191, 36, ${0.25 + pulse * 0.25})`;
    ctx.lineWidth = long ? 2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * dialR * 0.72, cy + Math.sin(a) * dialR * 0.72);
    ctx.lineTo(cx + Math.cos(a) * dialR * 0.92, cy + Math.sin(a) * dialR * 0.92);
    ctx.stroke();
  }

  // 시곗바늘 (분침·시침) — 단계가 오를수록 빨라진다
  const minute = (tick * (0.006 + stage * 0.003)) % TAU;
  const hour = (tick * (0.0006 + stage * 0.0005) + 1.2) % TAU;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineCap = 'round';
  ctx.save();
  ctx.rotate(hour);
  ctx.strokeStyle = rimLight;
  ctx.shadowColor = glow;
  ctx.shadowBlur = 6;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(0, dialR * 0.1);
  ctx.lineTo(0, -dialR * 0.42);
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.rotate(minute);
  ctx.strokeStyle = '#f8fafc';
  ctx.shadowColor = glow;
  ctx.shadowBlur = 8;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, dialR * 0.12);
  ctx.lineTo(0, -dialR * 0.66);
  ctx.stroke();
  ctx.restore();
  // 중심 핀
  ctx.shadowBlur = 12;
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 2.6, 0, TAU);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.restore();

  // 눈 (문자판 위에 떠 있는 두 개의 빛)
  const blink = Math.sin(tick * 0.021) > 0.965;
  if (!blink) {
    ctx.save();
    ctx.shadowColor = glow;
    ctx.shadowBlur = 12;
    ctx.fillStyle = glow;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(
        cx + side * dialR * 0.3,
        cy - dialR * 0.24,
        dialR * 0.16,
        dialR * 0.075,
        side * 0.22,
        0,
        TAU,
      );
      ctx.fill();
    }
    ctx.restore();
  }

  // 왕관 장식
  ctx.save();
  ctx.strokeStyle = rim;
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  for (const [dx, len] of [[-r * 0.4, 8], [0, 13], [r * 0.4, 8]] as const) {
    ctx.beginPath();
    ctx.moveTo(cx + dx, cy - r + 2);
    ctx.lineTo(cx + dx * 1.15, cy - r - len);
    ctx.stroke();
  }
  ctx.fillStyle = rimLight;
  for (const [dx, len] of [[-r * 0.4, 8], [0, 13], [r * 0.4, 8]] as const) {
    ctx.beginPath();
    ctx.arc(cx + dx * 1.15, cy - r - len, 1.8, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * 시계탑의 관리자 크로노.
 * 겹겹의 시계 링·룬 링, 기어 궤도, 금장 갑주, 시계 문자판 얼굴, 시곗바늘 무기로 구성한다.
 * rage(0~1)가 오르면 금빛이 핏빛으로 바뀌고 링이 역회전한다.
 */
export function drawBoss(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  hp: number,
  tick: number,
  gears: { angle: number; dist: number; radius: number }[],
  hurtFlash: number,
  rage = 0,
): void {
  const stage = hpToStage(hp);
  const rageMix = Math.max(0, Math.min(1, rage));
  const bob = Math.sin(tick * 0.035) * 2.5;
  const gold = mix('#fbbf24', '#ef4444', rageMix);
  const goldLight = mix('#fde68a', '#fecaca', rageMix);
  const auraColor = mix('#2dd4bf', '#f43f5e', rageMix);

  ctx.save();
  if (hurtFlash > 0) {
    ctx.shadowColor = '#fff';
    ctx.shadowBlur = 26;
  }

  // ---- 뒤쪽 후광 ----
  const aura = ctx.createRadialGradient(x, y - 18, 14, x, y - 18, 126);
  aura.addColorStop(0, alpha(auraColor, 0.2));
  aura.addColorStop(0.55, alpha(auraColor, 0.07));
  aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = aura;
  ctx.fillRect(x - 130, y - 148, 260, 260);

  // ---- 바깥 시계 링 (시계 방향) ----
  const outerSpin = tick * (0.005 + rageMix * 0.016) * (rageMix > 0.5 ? -1 : 1);
  ctx.save();
  ctx.translate(x, y - 8 + bob * 0.25);
  ctx.rotate(outerSpin);
  ctx.strokeStyle = `rgba(251, 191, 36, ${0.2 + 0.12 * rageMix})`;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, 92, 0, TAU);
  ctx.stroke();
  for (let i = 0; i < 48; i += 1) {
    const a = (i / 48) * TAU;
    const long = i % 4 === 0;
    const pulse = 0.5 + 0.5 * Math.sin(tick * 0.05 - i * 0.42);
    ctx.strokeStyle = long
      ? `rgba(253, 230, 138, ${0.3 + 0.45 * pulse})`
      : `rgba(251, 191, 36, ${0.1 + 0.12 * pulse})`;
    ctx.lineWidth = long ? 2.4 : 1.1;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * (long ? 92 : 88), Math.sin(a) * (long ? 92 : 88));
    ctx.lineTo(Math.cos(a) * 78, Math.sin(a) * 78);
    ctx.stroke();
  }
  // 네 방위의 다이아몬드
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * TAU;
    ctx.save();
    ctx.translate(Math.cos(a) * 92, Math.sin(a) * 92);
    ctx.rotate(a);
    ctx.fillStyle = goldLight;
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.moveTo(0, -4.5);
    ctx.lineTo(3.6, 0);
    ctx.lineTo(0, 4.5);
    ctx.lineTo(-3.6, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // ---- 안쪽 룬 링 (반시계 방향) ----
  ctx.save();
  ctx.translate(x, y - 8 + bob * 0.25);
  ctx.rotate(-tick * (0.011 + rageMix * 0.02));
  ctx.strokeStyle = `rgba(99, 214, 194, ${0.18 + 0.2 * (1 - rageMix)})`;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, 0, 72, 0, TAU);
  ctx.stroke();
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * TAU;
    const glyphGlow = 0.35 + 0.4 * (0.5 + 0.5 * Math.sin(tick * 0.06 + i));
    ctx.save();
    ctx.translate(Math.cos(a) * 72, Math.sin(a) * 72);
    ctx.rotate(a + Math.PI / 2);
    ctx.strokeStyle = rageMix > 0.5
      ? `rgba(254, 202, 202, ${glyphGlow})`
      : `rgba(153, 246, 228, ${glyphGlow})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-3, -4);
    ctx.lineTo(3, -4);
    ctx.lineTo(0, 0);
    ctx.lineTo(3, 4);
    ctx.lineTo(-3, 4);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // ---- 공전 기어 ----
  for (let i = 0; i < gears.length; i += 1) {
    const gear = gears[i];
    const gx = x + Math.cos(gear.angle) * gear.dist;
    const gy = y - 8 + bob * 0.4 + Math.sin(gear.angle) * gear.dist * 0.55;
    drawOrbitGear(ctx, gx, gy, gear.radius, i % 2 === 0 ? 10 : 8, gear.angle * 3, gold);
  }

  ctx.save();
  ctx.translate(0, bob);

  // ---- 망토 (겹친 두 겹) ----
  const cape = ctx.createLinearGradient(x, y - 50, x, y + 90);
  cape.addColorStop(0, '#134e4a');
  cape.addColorStop(0.5, '#0f3d3e');
  cape.addColorStop(1, '#07231f');
  ctx.fillStyle = cape;
  ctx.strokeStyle = '#115e59';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y - 48);
  ctx.bezierCurveTo(x - 38, y - 30, x - 60, y + 24, x - 58, y + 78);
  ctx.quadraticCurveTo(x - 32, y + 92, x, y + 86);
  ctx.quadraticCurveTo(x + 32, y + 92, x + 58, y + 78);
  ctx.bezierCurveTo(x + 60, y + 24, x + 38, y - 30, x, y - 48);
  ctx.closePath();
  // 어두운 배경과 분리되는 실루엣 그림자
  ctx.save();
  ctx.shadowColor = 'rgba(2, 6, 23, 0.95)';
  ctx.shadowBlur = 22;
  ctx.fillStyle = '#06201f';
  ctx.fill();
  ctx.restore();
  ctx.fill();
  ctx.stroke();
  // 망토 주름
  ctx.strokeStyle = 'rgba(94, 234, 212, 0.16)';
  ctx.lineWidth = 1.2;
  for (const side of [-1, 1] as const) {
    ctx.beginPath();
    ctx.moveTo(x + side * 16, y + 2);
    ctx.quadraticCurveTo(x + side * 30, y + 40, x + side * 34, y + 74);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + side * 26, y - 12);
    ctx.quadraticCurveTo(x + side * 44, y + 26, x + side * 48, y + 66);
    ctx.stroke();
  }

  // 망토 안쪽 그늘
  ctx.fillStyle = 'rgba(2, 20, 20, 0.55)';
  ctx.beginPath();
  ctx.moveTo(x, y - 20);
  ctx.quadraticCurveTo(x - 26, y + 10, x - 30, y + 62);
  ctx.quadraticCurveTo(x - 12, y + 74, x, y + 70);
  ctx.quadraticCurveTo(x + 12, y + 74, x + 30, y + 62);
  ctx.quadraticCurveTo(x + 26, y + 10, x, y - 20);
  ctx.closePath();
  ctx.fill();

  // 망토 금장 테두리 + 눈금
  ctx.strokeStyle = gold;
  ctx.globalAlpha = 0.75;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x - 54, y + 74);
  ctx.quadraticCurveTo(x - 30, y + 86, x, y + 80);
  ctx.quadraticCurveTo(x + 30, y + 86, x + 54, y + 74);
  ctx.stroke();
  ctx.globalAlpha = 1;
  for (let i = -4; i <= 4; i += 1) {
    const t = i / 4;
    const px = x + t * 46;
    const py = y + 80 + Math.abs(t) * -5 + (1 - Math.abs(t)) * 4;
    ctx.beginPath();
    ctx.moveTo(px, py - 2);
    ctx.lineTo(px, py + 3);
    ctx.stroke();
  }

  // ---- 몸통 갑주 ----
  const plate = ctx.createLinearGradient(x - 24, y, x + 24, y + 46);
  plate.addColorStop(0, '#2a6467');
  plate.addColorStop(0.45, '#164244');
  plate.addColorStop(1, '#0a2226');
  ctx.fillStyle = plate;
  ctx.strokeStyle = gold;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - 26, y - 6);
  ctx.quadraticCurveTo(x, y - 20, x + 26, y - 6);
  ctx.lineTo(x + 20, y + 40);
  ctx.quadraticCurveTo(x, y + 50, x - 20, y + 40);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 허리 띠
  ctx.strokeStyle = alpha(gold, 0.85);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x - 22, y + 34);
  ctx.quadraticCurveTo(x, y + 41, x + 22, y + 34);
  ctx.stroke();
  ctx.fillStyle = goldLight;
  ctx.beginPath();
  ctx.arc(x, y + 38, 3, 0, TAU);
  ctx.fill();

  // 가슴 시계 문양
  ctx.save();
  ctx.translate(x, y + 18);
  ctx.strokeStyle = goldLight;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, 11.5, 0, TAU);
  ctx.stroke();
  ctx.globalAlpha = 0.5;
  ctx.beginPath();
  ctx.arc(0, 0, 9.2, 0, TAU);
  ctx.stroke();
  ctx.globalAlpha = 1;
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * TAU;
    const long = i % 3 === 0;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 11.5, Math.sin(a) * 11.5);
    ctx.lineTo(Math.cos(a) * (long ? 15 : 13), Math.sin(a) * (long ? 15 : 13));
    ctx.stroke();
  }
  ctx.save();
  ctx.rotate(tick * 0.03);
  ctx.strokeStyle = goldLight;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -6);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(4.5, 2.5);
  ctx.stroke();
  ctx.restore();
  ctx.shadowColor = auraColor;
  ctx.shadowBlur = 10;
  ctx.fillStyle = auraColor;
  ctx.beginPath();
  ctx.arc(0, 0, 2, 0, TAU);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.restore();

  // ---- 어깨 망토 날개 ----
  for (const side of [-1, 1] as const) {
    ctx.fillStyle = '#0d2b2e';
    ctx.strokeStyle = alpha(gold, 0.7);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x + side * 30, y - 10);
    ctx.lineTo(x + side * 66, y + 2);
    ctx.lineTo(x + side * 54, y + 20);
    ctx.lineTo(x + side * 32, y + 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = goldLight;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x + side * 62, y + 3);
    ctx.lineTo(x + side * 52, y + 18);
    ctx.stroke();
  }

  // ---- 어깨 장갑 (작은 시계 다이얼) ----
  for (const side of [-1, 1] as const) {
    ctx.save();
    ctx.translate(x + side * 40, y - 2);
    ctx.rotate(side * 0.18);
    const pauldron = ctx.createLinearGradient(0, -14, 0, 12);
    pauldron.addColorStop(0, '#1f4040');
    pauldron.addColorStop(1, '#0b2226');
    ctx.fillStyle = pauldron;
    ctx.strokeStyle = gold;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-13, 8);
    ctx.quadraticCurveTo(-16, -8, 0, -13);
    ctx.quadraticCurveTo(16, -8, 13, 8);
    ctx.quadraticCurveTo(0, 14, -13, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 작은 시계 장식
    ctx.strokeStyle = goldLight;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, -2, 5.5, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -2);
    ctx.lineTo(0, -6);
    ctx.moveTo(0, -2);
    ctx.lineTo(3.2, -0.4);
    ctx.stroke();
    ctx.restore();
  }

  // ---- 높은 깃 (목 뒤 장식) ----
  ctx.fillStyle = '#0b2226';
  ctx.strokeStyle = gold;
  ctx.lineWidth = 1.4;
  for (const side of [-1, 1] as const) {
    for (let i = 0; i < 2; i += 1) {
      const bx = x + side * (16 + i * 9);
      const len = 20 - i * 7;
      ctx.beginPath();
      ctx.moveTo(bx, y - 26);
      ctx.lineTo(bx + side * 7, y - 26 - len);
      ctx.lineTo(bx + side * 4, y - 24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  // ---- 얼굴 ----
  drawChronoFace(ctx, x, y - 42, 29, tick, rageMix, stage);

  // ---- 왼팔: 작은 시계 수정을 띄운 손 ----
  ctx.save();
  ctx.strokeStyle = '#0a2226';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 32, y + 2);
  ctx.quadraticCurveTo(x - 46, y + 12, x - 48, y + 26);
  ctx.stroke();
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = gold;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x - 34, y + 1);
  ctx.quadraticCurveTo(x - 46, y + 12, x - 47, y + 24);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#123234';
  ctx.strokeStyle = gold;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(x - 48, y + 30, 6.5, 0, TAU);
  ctx.fill();
  ctx.stroke();
  // 떠 있는 시계 수정
  ctx.save();
  ctx.translate(x - 54, y + 46 + Math.sin(tick * 0.05) * 2);
  ctx.rotate(tick * 0.02);
  ctx.strokeStyle = alpha(auraColor, 0.9);
  ctx.shadowColor = auraColor;
  ctx.shadowBlur = 10;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -7);
  ctx.lineTo(5, 0);
  ctx.lineTo(0, 7);
  ctx.lineTo(-5, 0);
  ctx.closePath();
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.restore();
  ctx.restore();

  // ---- 오른팔 ----
  ctx.save();
  ctx.strokeStyle = '#0a2226';
  ctx.lineWidth = 11;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + 32, y + 2);
  ctx.quadraticCurveTo(x + 50, y + 8, x + 54, y + 20);
  ctx.stroke();
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = gold;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x + 34, y + 1);
  ctx.quadraticCurveTo(x + 50, y + 8, x + 53, y + 18);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.restore();

  // ---- 시곗바늘 무기 (몸 바깥으로 비스듬히) ----
  ctx.save();
  ctx.translate(x + 54, y + 20);
  ctx.rotate(0.92 + Math.sin(tick * 0.019) * 0.05 + rageMix * 0.1);
  // 손잡이
  ctx.fillStyle = '#1f2937';
  ctx.strokeStyle = gold;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-5, -2);
  ctx.quadraticCurveTo(-5, -6, -1, -6);
  ctx.lineTo(1, -6);
  ctx.quadraticCurveTo(5, -6, 5, -2);
  ctx.lineTo(5, 30);
  ctx.quadraticCurveTo(5, 34, 1, 34);
  ctx.lineTo(-1, 34);
  ctx.quadraticCurveTo(-5, 34, -5, 30);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // 장식 링
  ctx.beginPath();
  ctx.arc(0, 34, 8, 0, TAU);
  ctx.stroke();
  // 바늘 칼날
  const blade = ctx.createLinearGradient(0, -104, 0, 6);
  blade.addColorStop(0, '#f8fafc');
  blade.addColorStop(0.35, goldLight);
  blade.addColorStop(1, gold);
  ctx.fillStyle = blade;
  ctx.shadowColor = auraColor;
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.moveTo(-7, 2);
  ctx.lineTo(7, 2);
  ctx.lineTo(3.4, -78);
  ctx.lineTo(0, -96);
  ctx.lineTo(-3.4, -78);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.lineTo(0, -90);
  ctx.stroke();
  // 손잡이 끝의 작은 시계추
  ctx.strokeStyle = gold;
  ctx.beginPath();
  ctx.arc(0, 40, 4, 0, TAU);
  ctx.stroke();
  ctx.restore();

  // 오른손 주먹
  ctx.save();
  ctx.translate(x + 54, y + 20);
  ctx.fillStyle = '#123234';
  ctx.strokeStyle = goldLight;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, 7, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.restore();
  ctx.restore();
}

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

/** 검격이 발사된 순간의 residue(최대 잔류 프레임)를 기억해 연출 진행률을 구한다. */
export const slashFireTotals = new WeakMap<SlashAttack, number>();

export function slashFireAge(sl: SlashAttack): number {
  if (!slashFireTotals.has(sl)) slashFireTotals.set(sl, Math.max(1, sl.residue));
  return Math.max(0, (slashFireTotals.get(sl) as number) - sl.residue);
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

export const CORE_RADIUS = 34;

/** 검은 코어 + 강착 원반 + 중력 렌즈 아크. */
export function drawVoidCore(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tick: number,
  hurtFlash: number,
  rage: number,
  charge: number,
): void {
  ctx.save();

  // 코어 뒤로 번지는 자외선 광휘
  const halo = ctx.createRadialGradient(x, y, CORE_RADIUS * 0.6, x, y, CORE_RADIUS * 5.2);
  const rageMix = Math.min(1, rage);
  halo.addColorStop(0, rageMix > 0.5 ? 'rgba(244, 63, 94, 0.32)' : 'rgba(129, 140, 248, 0.26)');
  halo.addColorStop(0.45, 'rgba(79, 70, 229, 0.12)');
  halo.addColorStop(1, 'rgba(2, 6, 23, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(x - CORE_RADIUS * 5.4, y - CORE_RADIUS * 5.4, CORE_RADIUS * 10.8, CORE_RADIUS * 10.8);

  // 붕괴 예고 중이면 코어가 부풀어 오른다.
  const pulse = charge > 0 ? 1 + 0.16 * (1 - Math.max(0, charge) / 120) : 1;

  // 강착 원반: 세 겹의 회전 호
  const ringColors = ['rgba(196, 181, 253, 0.85)', 'rgba(129, 140, 248, 0.7)', 'rgba(56, 189, 248, 0.55)'];
  for (let i = 0; i < 3; i++) {
    const radius = CORE_RADIUS * (1.5 + i * 0.42) * pulse;
    const dir = i % 2 === 0 ? 1 : -1;
    const spin = tick * (0.012 + i * 0.004) * dir;
    ctx.strokeStyle = ringColors[i];
    ctx.lineWidth = i === 0 ? 3.4 : 2.2;
    ctx.beginPath();
    ctx.arc(x, y, radius, spin, spin + Math.PI * (0.9 + i * 0.25));
    ctx.stroke();
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.arc(x, y, radius, spin + Math.PI, spin + Math.PI * 1.5);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // 중력 렌즈: 타원 아크가 코어를 감싼다.
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(tick * 0.004) * 0.15);
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 0, CORE_RADIUS * 2.6 * pulse, CORE_RADIUS * 0.7, 0, 0.15, Math.PI - 0.15);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, 0, CORE_RADIUS * 2.6 * pulse, CORE_RADIUS * 0.7, 0, Math.PI + 0.15, TAU - 0.15);
  ctx.stroke();
  ctx.restore();

  // 촉수: 코어에서 뻗어 흔들리는 어둠
  ctx.strokeStyle = rageMix > 0.5 ? 'rgba(248, 113, 113, 0.55)' : 'rgba(99, 102, 241, 0.5)';
  for (let i = 0; i < 6; i++) {
    const base = (i / 6) * TAU + tick * 0.006;
    const len = 58 + 16 * Math.sin(tick * 0.03 + i);
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(base) * CORE_RADIUS, y + Math.sin(base) * CORE_RADIUS);
    ctx.quadraticCurveTo(
      x + Math.cos(base + 0.4) * len * 0.7,
      y + Math.sin(base + 0.4) * len * 0.7,
      x + Math.cos(base + 0.15) * len,
      y + Math.sin(base + 0.15) * len,
    );
    ctx.stroke();
  }

  // 사건의 지평선(검은 원) + 광자 고리
  ctx.shadowColor = hurtFlash > 0 ? 'rgba(248, 113, 113, 0.9)' : 'rgba(139, 92, 246, 0.9)';
  ctx.shadowBlur = 26;
  ctx.fillStyle = '#02010a';
  ctx.beginPath();
  ctx.arc(x, y, CORE_RADIUS * pulse, 0, TAU);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = hurtFlash > 0 ? 'rgba(254, 202, 202, 0.95)' : 'rgba(221, 214, 254, 0.9)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(x, y, CORE_RADIUS * pulse + 2, 0, TAU);
  ctx.stroke();

  // 코어 안쪽의 특이점: 아주 작은 백색 점
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.beginPath();
  ctx.arc(x, y, 2.6, 0, TAU);
  ctx.fill();

  ctx.restore();
}

/** 타이틀 미러 초상 — 아레나의 본체·분신1 판(전투 시간표·프로그램·판정 코드 의존 0). */
export function drawMirrorPortrait(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  drawMirrorEntity(ctx, 'body', {});
  drawMirrorEntity(ctx, 'clone1', {});
  ctx.restore();
}
