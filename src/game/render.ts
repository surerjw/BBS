import type { Bullet, WarningLine } from './types';
import { ARENA } from './types';
import { drawBoss } from './bossPortraitRender';

export { drawBoss };

const TAU = Math.PI * 2;

// CMD-20261225-006 — 크로노 아레나 배경 정적 레이어 캐시.
// 하단 정적 레이어(배경 그라디언트·중앙 후광·시계 문자판 원 2개·눈금 60개)는 tick과 무관하므로
// 비표시 오프스크린 캔버스(480×480)에 1회만 그려 두고 매 프레임 drawImage로 복사한다.
// tick에 따라 움직이는 분침·초침과 상단 레이어(비네트·테두리·모서리)는 기존과 동일하게 실시간으로 그린다.
// (상단 레이어를 반투명 사전 합성 캐시로 옮기는 방식은 픽셀 차이·순서 제약으로 채택하지 않았다 — docs/CHRONO_ARENA_CACHE_CMD006_20261225.md)
function strokeArenaNeedles(ctx: CanvasRenderingContext2D, tick: number): void {
  // 원점이 시계 중심으로 translate되어 있다고 가정한다(호출자가 save/translate/restore 담당).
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
}

/**
 * 아레나 배경을 레이어 단위로 그린다.
 *  - 'full'  : 기존 drawArena와 완전히 같은 호출 순서(하단 → 분침·초침 → 상단). 기어 나이트가 사용.
 *  - 'lower' : 하단 정적 레이어만(배경 그라디언트·중앙 후광·시계 문자판 원 2개·눈금 60개). 캐시 생성용.
 *  - 'upper' : 상단 정적 레이어만(비네트·테두리·모서리 장식). 크로노 캐시 경로에서 실시간으로 그린다.
 */
function paintArena(ctx: CanvasRenderingContext2D, tick: number, layer: 'full' | 'lower' | 'upper'): void {
  if (layer !== 'upper') {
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
    if (layer === 'full') strokeArenaNeedles(ctx, tick);
    ctx.restore();
  }

  if (layer !== 'lower') {
    const cx = ARENA.w / 2;
    const cy = ARENA.h / 2;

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
}

export function drawArena(ctx: CanvasRenderingContext2D, tick: number): void {
  paintArena(ctx, tick, 'full');
}

type ArenaCache = { lower: HTMLCanvasElement };
let arenaCache: ArenaCache | null | undefined;

function createArenaCache(): ArenaCache | null {
  if (typeof document === 'undefined') return null;
  try {
    // 비표시 HTMLCanvasElement(Worker 제외 · OffscreenCanvas 미지원 환경도 동일 동작).
    // 480×480 백킹스토어를 그대로 쓴다(DPR과 무관하게 전투 캔버스와 동일 크기).
    const canvas = document.createElement('canvas');
    canvas.width = ARENA.w;
    canvas.height = ARENA.h;
    const cctx = canvas.getContext('2d');
    if (!cctx) return null;
    paintArena(cctx, 0, 'lower');
    return { lower: canvas };
  } catch {
    return null;
  }
}

/**
 * 크로노 전투용 아레나 배경(CMD-20261225-006).
 * 정적 하단 레이어 캐시(비표시 480×480 캔버스 1개, 페이지 수명 동안 재사용)를 drawImage로 복사하고,
 * 분침·초침은 실시간으로, 상단 레이어(비네트·테두리·모서리)는 기존 코드 경로 그대로 그린다.
 * 캐시를 만들 수 없으면 기존 drawArena와 같은 경로로 폴백한다.
 */
export function drawArenaCached(ctx: CanvasRenderingContext2D, tick: number): void {
  if (arenaCache === undefined) arenaCache = createArenaCache();
  const cache = arenaCache;
  if (!cache) {
    paintArena(ctx, tick, 'full');
    return;
  }
  ctx.drawImage(cache.lower, 0, 0);
  ctx.save();
  ctx.translate(ARENA.w / 2, ARENA.h / 2);
  strokeArenaNeedles(ctx, tick);
  ctx.restore();
  paintArena(ctx, 0, 'upper');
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

/**
 * CMD-20261225-031 — 검격 경고 띠 표시 전용 여유(px).
 * 충돌 판정(`BossBattle.tsx` stepBlades 콜백: `const half = l.width / 2 + 6`)은 l.width(26)를
 * 그대로 쓰므로, 렌더링에서만 이 여유를 더한 판정 폭(반폭 19px = 전체 38px)을 드러낸다(l.width 불변).
 */
export const BLADE_HIT_MARGIN = 6;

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
      // CMD-20261225-031 후보 B: 기존 26px 중심 띠는 유지하고, 양쪽 6px(반폭 13→19px)에
      // 낮은 강도의 위험 여유 띠와 실제 판정 경계선을 렌더링 전용으로 추가한다.
      // l.width(26)는 판정 값이므로 변경하지 않는다. 투명도는 고정(점멸 없음).
      const centerWidth = l.width;
      const margin = BLADE_HIT_MARGIN;
      const hitHalf = centerWidth / 2 + margin; // 19px — 실제 충돌 판정 반폭(l.width / 2 + 6)
      const marginOffset = centerWidth / 2 + margin / 2; // 16px — 양쪽 6px 띠의 중심
      const progress = Math.max(0, Math.min(1, 1 - l.timer / 60));
      ctx.save();
      // 양쪽 6px 저강도 위험 여유 띠(고정 알파 0.18)
      ctx.globalAlpha = 0.18;
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = margin;
      ctx.beginPath();
      ctx.moveTo(x1 - uy * marginOffset, y1 + ux * marginOffset);
      ctx.lineTo(x2 - uy * marginOffset, y2 + ux * marginOffset);
      ctx.moveTo(x1 + uy * marginOffset, y1 - ux * marginOffset);
      ctx.lineTo(x2 + uy * marginOffset, y2 - ux * marginOffset);
      ctx.stroke();
      // 실제 위험 경계(±19px) 얇은 금빛 선(고정 알파 0.6)
      ctx.globalAlpha = 0.6;
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x1 - uy * hitHalf, y1 + ux * hitHalf);
      ctx.lineTo(x2 - uy * hitHalf, y2 + ux * hitHalf);
      ctx.moveTo(x1 + uy * hitHalf, y1 - ux * hitHalf);
      ctx.lineTo(x2 + uy * hitHalf, y2 - ux * hitHalf);
      ctx.stroke();
      // 기존 26px 중심 띠(기준선과 같은 색·알파·폭)
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = centerWidth;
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

