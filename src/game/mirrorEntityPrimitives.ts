/**
 * 미러 개체(본체·분신) 그리기 공용 프리미티브 (CMD-20261224-013).
 *
 * 타이틀 초상(BossPortrait)과 전투 렌더러(mirrorRender)가 같은 판·색·좌표를 쓴다.
 * 전투 엔진(mirrorBoss)에는 의존하지 않는다.
 */

export type MirrorEntityId = 'body' | 'clone1' | 'clone2';

/** 본체(거울 판) 위치 — 원본 크로노처럼 아레나 상단 중앙. */
export const MIRROR_BODY: { x: number; y: number } = { x: 240, y: 120 };

/** 분신 1·2의 화면 위치(개체 식별자). 본체와 120px, 분신끼리 240px. */
export const MIRROR_CLONE_ANCHORS: Record<1 | 2, { x: number; y: number }> = {
  1: { x: 120, y: 120 },
  2: { x: 360, y: 120 },
};

export const MIRROR_COLORS = {
  body: '#e2e8f0',
  bodyEdge: '#5eead4',
  clone: '#f472b6',
  cloneEdge: '#a855f7',
  warnBody: '#e2e8f0',
  warnClone: '#f472b6',
  hazard: '#fca5a5',
  shard: '#94d3e8',
  floor: '#0b1020',
  ring: '#67e8f9',
  slash: '#f8fafc',
  singularity: '#a78bfa',
  crack: '#e0f2fe',
  crackWarn: '#fda4af',
} as const;

export interface MirrorEntityStyle {
  monochrome?: boolean;
  lineScale?: number;
}

function luminance(hex: string): number {
  const v = hex.replace('#', '');
  const r = parseInt(v.slice(0, 2), 16) / 255;
  const g = parseInt(v.slice(2, 4), 16) / 255;
  const b = parseInt(v.slice(4, 6), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function lw(opts: MirrorEntityStyle, width: number): number {
  return width * (opts.lineScale ?? 1);
}

export function mirrorColor(hex: string, alpha: number, monochrome?: boolean): string {
  const v = hex.replace('#', '');
  let r = parseInt(v.slice(0, 2), 16);
  let g = parseInt(v.slice(2, 4), 16);
  let b = parseInt(v.slice(4, 6), 16);
  if (monochrome) {
    const l = Math.round(luminance(hex) ** (1 / 2.2) * 255);
    r = l;
    g = l;
    b = l;
  }
  return `rgba(${r},${g},${b},${alpha})`;
}

function entityPlate(ctx: CanvasRenderingContext2D, x: number, y: number, broken: boolean): void {
  const w = 54;
  const h = 74;
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y - h / 2);
  ctx.lineTo(x + w / 2, y - h / 2);
  if (broken) {
    ctx.lineTo(x + w / 2, y - h / 6);
    ctx.lineTo(x + w / 5, y - h / 12);
    ctx.lineTo(x + w / 2, y + h / 8);
    ctx.lineTo(x + w / 2, y + h / 2);
  } else {
    ctx.lineTo(x + w / 2, y + h / 2);
  }
  ctx.lineTo(x - w / 2, y + h / 2);
  ctx.closePath();
}

/** 개체 판 하나를 그린다 — 본체는 온전한 판, 분신은 금 간 판. 호출당 save/restore 1쌍. */
export function drawMirrorEntity(
  ctx: CanvasRenderingContext2D,
  entity: MirrorEntityId,
  opts: MirrorEntityStyle,
  reflected = false,
): void {
  const anchor = entity === 'body' ? MIRROR_BODY : MIRROR_CLONE_ANCHORS[entity === 'clone1' ? 1 : 2];
  const broken = entity !== 'body';
  ctx.save();
  if (reflected) ctx.globalAlpha *= 0.35;
  entityPlate(ctx, anchor.x, anchor.y, broken);
  ctx.fillStyle = mirrorColor(broken ? MIRROR_COLORS.clone : MIRROR_COLORS.body, broken ? 0.16 : 0.22, opts.monochrome);
  ctx.fill();
  ctx.setLineDash(broken ? [6, 4] : []);
  ctx.strokeStyle = mirrorColor(broken ? MIRROR_COLORS.cloneEdge : MIRROR_COLORS.bodyEdge, 0.95, opts.monochrome);
  ctx.lineWidth = lw(opts, 2);
  ctx.stroke();
  ctx.setLineDash([]);
  for (const dx of [-10, 10]) {
    ctx.beginPath();
    ctx.ellipse(anchor.x + dx, anchor.y - 8, 5, 7, 0, 0, Math.PI * 2);
    ctx.fillStyle = mirrorColor(broken ? MIRROR_COLORS.clone : MIRROR_COLORS.bodyEdge, 0.9, opts.monochrome);
    ctx.fill();
  }
  ctx.restore();
}
