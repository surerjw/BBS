import type { Bullet, WarningLine } from './types';
import { ARENA, hpToStage } from './types';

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

export function drawArena(ctx: CanvasRenderingContext2D, tick: number): void {
  // 화면 흔들림 때 가장자리가 비지 않도록 조금 크게 칠한다.
  const g = ctx.createLinearGradient(0, 0, ARENA.w, ARENA.h);
  g.addColorStop(0, '#070d18');
  g.addColorStop(0.55, '#0b1220');
  g.addColorStop(1, '#101a2b');
  ctx.fillStyle = g;
  ctx.fillRect(-14, -14, ARENA.w + 28, ARENA.h + 28);

  const cx = ARENA.w / 2;
  const cy = ARENA.h / 2;

  // 중앙의 은은한 빛
  const halo = ctx.createRadialGradient(cx, cy - 30, 24, cx, cy - 30, 330);
  halo.addColorStop(0, 'rgba(45, 212, 191, 0.07)');
  halo.addColorStop(0.5, 'rgba(251, 191, 36, 0.03)');
  halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, ARENA.w, ARENA.h);

  // 시계 문자판 배경
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.085)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 172, 0, TAU);
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, 140, 0, TAU);
  ctx.stroke();
  for (let i = 0; i < 60; i += 1) {
    const a = (i / 60) * TAU;
    const long = i % 5 === 0;
    ctx.strokeStyle = long ? 'rgba(251, 191, 36, 0.16)' : 'rgba(251, 191, 36, 0.07)';
    ctx.lineWidth = long ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 158, Math.sin(a) * 158);
    ctx.lineTo(Math.cos(a) * (long ? 174 : 166), Math.sin(a) * (long ? 174 : 166));
    ctx.stroke();
  }
  // 분침(느리게)과 초침(빠르게)
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.10)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(-Math.PI / 2 + (tick / 600) % TAU) * 130, Math.sin(-Math.PI / 2 + (tick / 600) % TAU) * 130);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.16)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(-Math.PI / 2 + (tick / 120) % TAU) * 150, Math.sin(-Math.PI / 2 + (tick / 120) % TAU) * 150);
  ctx.stroke();
  ctx.restore();

  // 비네트
  const vignette = ctx.createRadialGradient(cx, cy, 150, cx, cy, 300);
  vignette.addColorStop(0, 'rgba(2, 6, 23, 0)');
  vignette.addColorStop(1, 'rgba(2, 6, 23, 0.55)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, ARENA.w, ARENA.h);

  // 테두리
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.5)';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, ARENA.w - 3, ARENA.h - 3);
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.14)';
  ctx.lineWidth = 1;
  ctx.strokeRect(7.5, 7.5, ARENA.w - 15, ARENA.h - 15);
  // 모서리 장식
  ctx.strokeStyle = 'rgba(253, 230, 138, 0.55)';
  ctx.lineWidth = 2;
  const corners: Array<[number, number, number, number]> = [
    [3, 3, 1, 1],
    [ARENA.w - 3, 3, -1, 1],
    [3, ARENA.h - 3, 1, -1],
    [ARENA.w - 3, ARENA.h - 3, -1, -1],
  ];
  for (const [x, y, sx, sy] of corners) {
    ctx.beginPath();
    ctx.moveTo(x, y + sy * 16);
    ctx.lineTo(x, y);
    ctx.lineTo(x + sx * 16, y);
    ctx.stroke();
  }
}

export function drawPlayer(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  invuln: number,
): void {
  // CMD-20261222-005 P0-2 합성 점멸: 무적 점멸을 4f→12f 토글(주기 24f = 2.5Hz <3Hz)로 낮춰
  // 피격 직후 같은 위치에서 7.5Hz로 반복 전환되던 F-7 위반을 없앤다(그리기 전용 · 무적 시간 90f 불변).
  // CMD-20261222-006 P0-A 판독성: 12f 토글에서 어두운 위상(12f=0.2s 지속)의 0.35 알파는 PC/320px 모두
  // 배경 대비가 낮아(평균 7.8gray) 플레이어 위치를 읽기 어려웠으므로 0.55로 올린다(점멸 주기·무적 90f 불변, 그리기 전용).
  const blink = invuln > 0 && Math.floor(invuln / 12) % 2 === 0;
  ctx.save();
  ctx.globalAlpha = blink ? 0.55 : 1;
  // 바닥 그림자
  ctx.fillStyle = 'rgba(2, 6, 23, 0.4)';
  ctx.beginPath();
  ctx.ellipse(x, y + 12, 11, 4, 0, 0, TAU);
  ctx.fill();
  // heart
  ctx.shadowColor = 'rgba(244, 63, 94, 0.85)';
  ctx.shadowBlur = 12;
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
  // 하이라이트
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.beginPath();
  ctx.ellipse(x - 3, y - 4, 2.4, 3.4, -0.4, 0, TAU);
  ctx.fill();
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

// ---------------------------------------------------------------------------
// 탄환 일러스트 (CMD-20261211-010)
// 피해 판정은 `bullets.ts`의 `hitsPlayer`가 `(b.x, b.y, b.r)` 원 하나로 계산한다.
// 여기서는 그 원의 최대 반경(기존 실루엣과 같은 r+3.5)을 넘지 않는 도형만 그리고,
// 빛은 반투명 후광으로 표현한다. 탄환마다 gradient·shadowBlur를 만들지 않으므로
// 200발이 겹쳐도 탄환 1발당 비용이 일정하다(개별 radial gradient·shadowBlur 제거).
// 위치·크기 기준·이동·속도·충돌 반경·피해·생성/소멸 타이밍은 건드리지 않는다.
// ---------------------------------------------------------------------------

/** 어두운 배경 위에서도 실루엣이 읽히도록, 몸통 뒤에 옅은 빛무리와 어두운 테를 깐다. */
function bulletHalo(ctx: CanvasRenderingContext2D, r: number, hue: string): void {
  ctx.fillStyle = hue;
  ctx.globalAlpha = 0.14;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.55, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = '#050a14';
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.06, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;
}

/** 시곗바늘 탄: 진행 방향으로 뻗은 금빛 침 + 둥근 축. */
function drawHandBullet(ctx: CanvasRenderingContext2D, b: Bullet): void {
  const r = b.r;
  ctx.rotate(Math.atan2(b.vy, b.vx) + Math.PI / 2);
  bulletHalo(ctx, r, b.hue);

  // 지나온 자리의 짧은 꼬리
  ctx.globalAlpha = 0.24;
  ctx.fillStyle = b.hue;
  ctx.beginPath();
  ctx.moveTo(-r * 0.42, r * 0.55);
  ctx.lineTo(0, r * 2.5);
  ctx.lineTo(r * 0.42, r * 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  // 바늘: 좁고 긴 시곗바늘 몸통(어두운 금장 테두리 위에 금빛 날).
  ctx.fillStyle = '#7c2d12';
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.5);
  ctx.lineTo(r * 0.58, r * 0.86);
  ctx.quadraticCurveTo(0, r * 1.05, -r * 0.58, r * 0.86);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = b.hue;
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.34);
  ctx.lineTo(r * 0.36, r * 0.76);
  ctx.quadraticCurveTo(0, r * 0.94, -r * 0.36, r * 0.76);
  ctx.closePath();
  ctx.fill();

  // 침 끝의 흰 하이라이트와 중심선
  ctx.fillStyle = '#fffbeb';
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.26);
  ctx.lineTo(r * 0.13, -r * 0.2);
  ctx.lineTo(-r * 0.13, -r * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 251, 235, 0.65)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.1);
  ctx.lineTo(0, r * 0.72);
  ctx.stroke();

  // 축(중심 핀): 바늘의 회전축
  ctx.fillStyle = 'rgba(255, 251, 235, 0.92)';
  ctx.beginPath();
  ctx.arc(0, r * 0.46, r * 0.24, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#7c2d12';
  ctx.beginPath();
  ctx.arc(0, r * 0.46, r * 0.1, 0, TAU);
  ctx.fill();
}

/** 방사형 기어 탄: 청록·적·금 세 고리를 색으로 구분하는 톱니 원판. */
function drawGearBullet(ctx: CanvasRenderingContext2D, b: Bullet): void {
  const r = b.r;
  ctx.rotate((b.x + b.y) * 0.05);
  bulletHalo(ctx, r, b.hue);

  // 톱니: 실루엣 최대 반경은 기존과 같은 r+3.5.
  ctx.strokeStyle = b.hue;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * TAU;
    ctx.moveTo(Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7);
    ctx.lineTo(Math.cos(a) * (r + 3.5), Math.sin(a) * (r + 3.5));
  }
  ctx.stroke();

  // 판: 어두운 몸통 + 색 고리
  ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.92, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = b.hue;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.9, 0, TAU);
  ctx.stroke();
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.58, 0, TAU);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // 축
  ctx.fillStyle = b.hue;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.3, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.12, 0, TAU);
  ctx.fill();
}

/** 추적 중탄: 진홍 구슬과 회전하는 표적 고리. */
function drawHeavyBullet(ctx: CanvasRenderingContext2D, b: Bullet): void {
  const r = b.r;
  ctx.rotate((b.x + b.y) * 0.03);
  bulletHalo(ctx, r, b.hue);

  // 표적 고리(회전)
  ctx.strokeStyle = b.hue;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.88, 0, TAU);
  ctx.stroke();
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * TAU;
    ctx.moveTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9);
    ctx.lineTo(Math.cos(a) * r * 1.04, Math.sin(a) * r * 1.04);
  }
  ctx.stroke();

  // 몸통과 심
  ctx.fillStyle = 'rgba(76, 5, 25, 0.92)';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.84, 0, TAU);
  ctx.fill();
  ctx.fillStyle = b.hue;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.58, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#fff1f2';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.26, 0, TAU);
  ctx.fill();
}

/** 모래시계 알갱이: 떨어지는 방향으로 뾰족한 보랏빛 결정 + 흩어지는 모래. */
function drawSandBullet(ctx: CanvasRenderingContext2D, b: Bullet): void {
  const r = b.r;
  ctx.rotate(Math.atan2(b.vy, b.vx));
  bulletHalo(ctx, r, b.hue);

  // 뒤로 흘린 모래 알갱이(실루엣에 붙어 흐려지는 꼬리)
  ctx.fillStyle = b.hue;
  ctx.globalAlpha = 0.3;
  for (const [dx, dy, size] of [[-1.3, -0.3, 0.15], [-1.55, 0.24, 0.11], [-1.78, -0.04, 0.08]] as const) {
    ctx.beginPath();
    ctx.arc(dx * r, dy * r, size * r, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // 결정: 모래알 결정(마름모) — 흐르는 방향으로 뾰족하다.
  ctx.fillStyle = '#4c1d95';
  ctx.beginPath();
  ctx.moveTo(r * 1.02, 0);
  ctx.lineTo(0, -r * 0.72);
  ctx.lineTo(-r * 0.92, 0);
  ctx.lineTo(0, r * 0.72);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = b.hue;
  ctx.beginPath();
  ctx.moveTo(r * 0.8, 0);
  ctx.lineTo(0, -r * 0.5);
  ctx.lineTo(-r * 0.7, 0);
  ctx.lineTo(0, r * 0.5);
  ctx.closePath();
  ctx.fill();

  // 결정 중심의 밝은 결
  ctx.strokeStyle = 'rgba(237, 233, 254, 0.92)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(r * 0.52, 0);
  ctx.lineTo(-r * 0.4, 0);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.beginPath();
  ctx.arc(r * 0.06, 0, r * 0.17, 0, TAU);
  ctx.fill();
}

export function drawBullets(ctx: CanvasRenderingContext2D, bullets: Bullet[]): void {
  for (const b of bullets) {
    ctx.save();
    ctx.translate(b.x, b.y);
    if (b.kind === 'hand') drawHandBullet(ctx, b);
    else if (b.kind === 'gear') drawGearBullet(ctx, b);
    else if (b.kind === 'heavy') drawHeavyBullet(ctx, b);
    else drawSandBullet(ctx, b);
    ctx.restore();
  }
}

function bladeEnds(l: WarningLine): [number, number, number, number] {
  if (l.orientation === 'h') return [0, l.pos, ARENA.w, l.pos];
  if (l.orientation === 'v') return [l.pos, 0, l.pos, ARENA.h];
  if (l.orientation === 'd1') return [0, 0, ARENA.w, ARENA.h];
  return [ARENA.w, 0, 0, ARENA.h];
}

export function drawBlades(ctx: CanvasRenderingContext2D, blades: WarningLine[]): void {
  for (const l of blades) {
    const [x1, y1, x2, y2] = bladeEnds(l);
    const length = Math.hypot(x2 - x1, y2 - y1);
    const ux = (x2 - x1) / length;
    const uy = (y2 - y1) / length;

    if (!l.fired) {
      // 예고: 금빛 선 + 순차 점등되는 시계 눈금
      // CMD-20261222-006 P0-A: 8f 토글(3.75Hz)로 경고선 밝기가 반복 전환되던 것을 지속 표시로 바꾼다.
      // 판정 기하·예고 시간·수치는 그대로이고 그리기 알파만 고정한다(경고선은 사라지지 않는다).
      const progress = Math.max(0, Math.min(1, 1 - l.timer / 60));
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = l.width;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.globalAlpha = 0.9;
      ctx.setLineDash([10, 8]);
      ctx.strokeStyle = 'rgba(254, 243, 199, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.setLineDash([]);

      // 진행도에 따라 켜지는 눈금
      const stepPx = 26;
      const count = Math.floor(length / stepPx);
      for (let i = 0; i <= count; i += 1) {
        const t = i / Math.max(1, count);
        if (t > progress) break;
        const px = x1 + ux * stepPx * i;
        const py = y1 + uy * stepPx * i;
        ctx.strokeStyle = 'rgba(253, 230, 138, 0.95)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px - uy * 9, py + ux * 9);
        ctx.lineTo(px + uy * 9, py - ux * 9);
        ctx.stroke();
      }
      ctx.restore();
    } else if (l.timer > -14) {
      // 발사: 밝은 심 + 금빛 잔광
      const fade = Math.max(0, l.timer / -14 + 1);
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.shadowColor = '#fbbf24';
      ctx.shadowBlur = 26;
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.9)';
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.strokeStyle = '#fffbeb';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.shadowBlur = 0;
      // 양 끝에서 중심으로 접히는 마무리
      ctx.globalAlpha = fade * 0.8;
      ctx.strokeStyle = 'rgba(254, 243, 199, 0.6)';
      ctx.lineWidth = 1.4;
      const gap = (1 - fade) * length * 0.5;
      ctx.beginPath();
      ctx.moveTo(x1 + ux * gap, y1 + uy * gap);
      ctx.lineTo(x2 - ux * gap, y2 - uy * gap);
      ctx.stroke();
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
