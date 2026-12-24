/**
 * Mirror 보스 — 오프스크린 렌더러 (Beta 6.0.0).
 *
 * 네 패턴을 원본 보스의 인상으로 그린다.
 * - C1 크로노 원형 탄막: 본체/분신 위치에서 퍼지는 청록 탄환 링(예고는 발사선 + 유령 탄환)
 * - G1 기어 나이트 검격: 화면을 가로지르는 띠(예고는 얇은 심 + 넓은 반투명 띠, 판정 중에는 밝게)
 * - V1 보이드 특이점: 170→42로 수축하는 차지 링 + 4방향 통로 + 폭발탄·파편
 * - M1 깨진 거울: 수평 분할 거울 면 → 반대편 균열 → 위아래 반전(y'=480−y)된 플레이어 쪽 균열
 *
 * 레이어: 거울 면(배경) → 개체 → 투사체 → 판정 → 예고(최상위).
 * 판정 기하는 `mirrorBoss.ts`가 돌려주는 **같은 데이터**만 그린다(그리기 = 판정).
 */

import {
  MIRROR_ARENA,
  MIRROR_BODY,
  MIRROR_CLONE_ANCHORS,
  MIRROR_M_ACTIVE,
  MIRROR_V_CHARGE,
  MIRROR_V_END_RADIUS,
  MIRROR_V_START_RADIUS,
  mirrorActivationIndex,
  mirrorRingBullets,
  mirrorSingularityBullets,
  mirrorWarningAlive,
  MIRROR_CRACK_FORM_LABEL,
  type MirrorCracks,
  type MirrorEntityId,
  type MirrorGeom,
  type MirrorProgram,
  type MirrorRing,
  type MirrorSingularity,
  type MirrorSlashes,
  type MirrorUnit,
  type Vec2,
} from './mirrorBoss';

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

export interface MirrorRenderOptions {
  monochrome?: boolean;
  fx?: boolean;
  showHazards?: boolean;
  skipWarnings?: boolean;
  background?: boolean;
  caption?: string;
  scale?: number;
  lineScale?: number;
  reflectionAlpha?: number;
}

export interface WarningDrawRecord {
  uid: number;
  id: string;
  entity: MirrorEntityId;
  shapes: number;
  points: number;
  segments: number;
  arrows: number;
  highlight: boolean;
}

function luminance(hex: string): number {
  const v = hex.replace('#', '');
  const r = parseInt(v.slice(0, 2), 16) / 255;
  const g = parseInt(v.slice(2, 4), 16) / 255;
  const b = parseInt(v.slice(4, 6), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function lw(opts: MirrorRenderOptions, width: number): number {
  return width * (opts.lineScale ?? 1);
}

export function relativeLuminance(rgb: [number, number, number]): number {
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
}

export function contrastRatio(a: [number, number, number], b: [number, number, number]): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

export const COLOR_BLIND_MATRICES: Record<'protanopia' | 'deuteranopia' | 'tritanopia', number[]> = {
  protanopia: [0.567, 0.433, 0, 0.558, 0.442, 0, 0, 0.242, 0.758],
  deuteranopia: [0.625, 0.375, 0, 0.7, 0.3, 0, 0, 0.3, 0.7],
  tritanopia: [0.95, 0.05, 0, 0, 0.433, 0.567, 0, 0.475, 0.525],
};

export function simulateColorBlind(
  data: Uint8ClampedArray,
  kind: 'protanopia' | 'deuteranopia' | 'tritanopia',
): void {
  const m = COLOR_BLIND_MATRICES[kind];
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    data[i] = Math.round(m[0] * r + m[1] * g + m[2] * b);
    data[i + 1] = Math.round(m[3] * r + m[4] * g + m[5] * b);
    data[i + 2] = Math.round(m[6] * r + m[7] * g + m[8] * b);
  }
}

function color(hex: string, alpha: number, monochrome?: boolean): string {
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

function drawEntities(ctx: CanvasRenderingContext2D, program: MirrorProgram, opts: MirrorRenderOptions, reflected = false): void {
  const entities: Array<{ entity: MirrorEntityId; x: number; y: number }> = [{ entity: 'body', ...MIRROR_BODY }];
  entities.push({ entity: 'clone1', ...MIRROR_CLONE_ANCHORS[1] });
  if (program.cloneCount === 2) entities.push({ entity: 'clone2', ...MIRROR_CLONE_ANCHORS[2] });
  for (const e of entities) {
    const broken = e.entity !== 'body';
    ctx.save();
    if (reflected) ctx.globalAlpha *= 0.35;
    entityPlate(ctx, e.x, e.y, broken);
    ctx.fillStyle = color(broken ? MIRROR_COLORS.clone : MIRROR_COLORS.body, broken ? 0.16 : 0.22, opts.monochrome);
    ctx.fill();
    ctx.setLineDash(broken ? [6, 4] : []);
    ctx.strokeStyle = color(broken ? MIRROR_COLORS.cloneEdge : MIRROR_COLORS.bodyEdge, 0.95, opts.monochrome);
    ctx.lineWidth = lw(opts, 2);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const dx of [-10, 10]) {
      ctx.beginPath();
      ctx.ellipse(e.x + dx, e.y - 8, 5, 7, 0, 0, Math.PI * 2);
      ctx.fillStyle = color(broken ? MIRROR_COLORS.clone : MIRROR_COLORS.bodyEdge, 0.9, opts.monochrome);
      ctx.fill();
    }
    ctx.restore();
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// M1 거울 면·분할선
// ─────────────────────────────────────────────────────────────────────────────

function activeCrackUnit(program: MirrorProgram, t: number): MirrorUnit | null {
  let best: MirrorUnit | null = null;
  for (const u of program.units) {
    if (u.id !== 'M1' || u.hit.kind !== 'cracks') continue;
    if (!mirrorWarningAlive(u, t) && mirrorActivationIndex(u, t) < 0) continue;
    if (!best || u.warnStart > best.warnStart) best = u;
  }
  return best;
}

/** 거울 면 — 분할선 반대쪽을 유리판처럼 그리고, 그 안에 위아래 반전된 반사를 비춘다. */
function drawMirrorField(
  ctx: CanvasRenderingContext2D,
  program: MirrorProgram,
  unit: MirrorUnit,
  t: number,
  opts: MirrorRenderOptions,
): void {
  const g = unit.hit as MirrorCracks;
  const top = g.side === 'bottom'; // 거울 반쪽이 위쪽인가
  const y0 = top ? 0 : g.split;
  const y1 = top ? g.split : MIRROR_ARENA.h;

  ctx.save();
  // 유리판
  const grad = ctx.createLinearGradient(0, y0, 0, y1);
  grad.addColorStop(0, color('#0f172a', 0.55, opts.monochrome));
  grad.addColorStop(1, color('#1e293b', 0.35, opts.monochrome));
  ctx.fillStyle = grad;
  ctx.fillRect(0, y0, MIRROR_ARENA.w, y1 - y0);

  // 반사: 거울 면을 분할선 기준으로 뒤집어 개체·위험을 비춘다(α ≤ 0.18).
  if (opts.fx !== false) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, y0, MIRROR_ARENA.w, y1 - y0);
    ctx.clip();
    ctx.globalAlpha = 0.16;
    ctx.translate(0, g.split * 2);
    ctx.scale(1, -1);
    drawEntities(ctx, program, opts, true);
    ctx.restore();
  }

  // 분할선 — 거울의 이음매.
  ctx.beginPath();
  ctx.moveTo(0, g.split);
  ctx.lineTo(MIRROR_ARENA.w, g.split);
  ctx.strokeStyle = color(MIRROR_COLORS.shard, 0.85, opts.monochrome);
  ctx.lineWidth = lw(opts, 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, g.split - 2);
  ctx.lineTo(MIRROR_ARENA.w, g.split - 2);
  ctx.strokeStyle = color('#ffffff', 0.22, opts.monochrome);
  ctx.lineWidth = lw(opts, 1);
  ctx.stroke();

  // 면 라벨(작게) — 어느 쪽이 거울인지 읽힌다.
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillStyle = color(MIRROR_COLORS.shard, 0.65, opts.monochrome);
  ctx.fillText(`거울 · ${MIRROR_CRACK_FORM_LABEL[g.form]}`, 10, top ? 16 : MIRROR_ARENA.h - 10);
  ctx.restore();
  void t;
}

function crackPath(ctx: CanvasRenderingContext2D, line: Vec2[]): void {
  ctx.beginPath();
  ctx.moveTo(line[0].x, line[0].y);
  for (let i = 1; i < line.length; i += 1) ctx.lineTo(line[i].x, line[i].y);
}

/** 균열 한 줄 — 금 간 유리처럼 밝은 심 + 번지는 빛. */
function drawCrackLine(
  ctx: CanvasRenderingContext2D,
  line: Vec2[],
  opts: MirrorRenderOptions,
  style: { core: string; alpha: number; width: number; dash?: number[]; progress?: number },
): void {
  const reveal = style.progress ?? 1;
  if (reveal <= 0) return;
  const count = Math.max(2, Math.round(line.length * reveal));
  const points = line.slice(0, count);
  crackPath(ctx, points);
  ctx.setLineDash(style.dash ?? []);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = color(style.core, style.alpha * 0.4, opts.monochrome);
  ctx.lineWidth = lw(opts, style.width * 2.4);
  ctx.stroke();
  ctx.strokeStyle = color(style.core, style.alpha, opts.monochrome);
  ctx.lineWidth = lw(opts, style.width);
  ctx.stroke();
  ctx.setLineDash([]);
}

// ─────────────────────────────────────────────────────────────────────────────
// 투사체 — C1 링 / V1 폭발탄
// ─────────────────────────────────────────────────────────────────────────────

function drawGearBullet(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, hue: string, opts: MirrorRenderOptions): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = color(hue, 0.95, opts.monochrome);
  ctx.fill();
  ctx.strokeStyle = color('#ffffff', 0.5, opts.monochrome);
  ctx.lineWidth = lw(opts, 1.5);
  ctx.stroke();
}

function drawProjectiles(ctx: CanvasRenderingContext2D, program: MirrorProgram, t: number, opts: MirrorRenderOptions): void {
  for (const unit of program.units) {
    const index = mirrorActivationIndex(unit, t);
    if (index < 0) continue;
    const act = unit.activations[index];
    if (unit.hit.kind === 'ring') {
      const hue = unit.entity === 'body' ? MIRROR_COLORS.ring : MIRROR_COLORS.clone;
      for (const b of mirrorRingBullets(unit.hit, t, act.start)) {
        drawGearBullet(ctx, b.x, b.y, b.r, hue, opts);
      }
    } else if (unit.hit.kind === 'singularity') {
      const role = act.role === 'shard' ? 'shard' : 'blast';
      for (const b of mirrorSingularityBullets(unit.hit, t, act.start, role)) {
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fillStyle = color(role === 'shard' ? '#cbd5e1' : MIRROR_COLORS.singularity, 0.95, opts.monochrome);
        ctx.fill();
      }
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 예고
// ─────────────────────────────────────────────────────────────────────────────

function drawRingWarning(ctx: CanvasRenderingContext2D, unit: MirrorUnit, geom: MirrorRing, t: number, opts: MirrorRenderOptions, record: WarningDrawRecord): void {
  const progress = Math.min(1, Math.max(0, (t - unit.warnStart) / Math.max(1, unit.warnFrames)));
  const isClone = unit.entity !== 'body';
  const hue = isClone ? MIRROR_COLORS.warnClone : MIRROR_COLORS.ring;
  // 발사선(원본 크로노 radial의 궤적) + 유령 탄환. 링이 수축하며 조여 온다.
  for (const wave of geom.waves) {
    for (let i = 0; i < wave.count; i += 1) {
      const a = wave.offset + (i / wave.count) * Math.PI * 2;
      const len = 34 + progress * 26;
      const x2 = geom.cx + Math.cos(a) * len;
      const y2 = geom.cy + Math.sin(a) * len;
      ctx.beginPath();
      ctx.moveTo(geom.cx, geom.cy);
      ctx.lineTo(x2, y2);
      ctx.setLineDash([5, 7]);
      ctx.strokeStyle = color(hue, isClone ? 0.4 : 0.55, opts.monochrome);
      ctx.lineWidth = lw(opts, 1.5);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(x2, y2, wave.bulletR * (0.6 + progress * 0.4), 0, Math.PI * 2);
      ctx.fillStyle = color(hue, isClone ? 0.35 : 0.5, opts.monochrome);
      ctx.fill();
      record.segments += 1;
    }
  }
  // 코어 — 시계 태엽.
  ctx.beginPath();
  ctx.arc(geom.cx, geom.cy, 14, 0, Math.PI * 2);
  ctx.strokeStyle = color(hue, 0.9, opts.monochrome);
  ctx.lineWidth = lw(opts, 2.5);
  ctx.stroke();
  record.shapes = geom.waves.length;
}

function drawSlashWarning(ctx: CanvasRenderingContext2D, unit: MirrorUnit, geom: MirrorSlashes, t: number, opts: MirrorRenderOptions, record: WarningDrawRecord): void {
  const isClone = unit.entity !== 'body';
  const hue = isClone ? MIRROR_COLORS.warnClone : MIRROR_COLORS.slash;
  const progress = Math.min(1, Math.max(0, (t - unit.warnStart) / Math.max(1, unit.warnFrames)));
  for (let i = 0; i < geom.bars.length; i += 1) {
    const bar = geom.bars[i];
    // 띠 = 실제 판정 폭(half × 2). 안쪽에 얇은 심을 그려 칼날이 지나갈 자리를 보인다.
    if (bar.orient === 'h') {
      ctx.fillStyle = color(hue, isClone ? 0.06 : 0.1, opts.monochrome);
      ctx.fillRect(0, bar.pos - bar.half, MIRROR_ARENA.w, bar.half * 2);
      ctx.beginPath();
      ctx.moveTo(0, bar.pos);
      ctx.lineTo(MIRROR_ARENA.w, bar.pos);
      ctx.setLineDash(isClone ? [14, 10] : []);
      ctx.strokeStyle = color(hue, isClone ? 0.5 : 0.75, opts.monochrome);
      ctx.lineWidth = lw(opts, 2.5);
      ctx.stroke();
      ctx.setLineDash([]);
      // 칼날 진행 화살촉
      const x = 12 + (MIRROR_ARENA.w - 24) * progress;
      ctx.beginPath();
      ctx.moveTo(x, bar.pos - 9);
      ctx.lineTo(x + 12, bar.pos);
      ctx.lineTo(x, bar.pos + 9);
      ctx.strokeStyle = color(hue, 0.8, opts.monochrome);
      ctx.lineWidth = lw(opts, 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = color(hue, isClone ? 0.06 : 0.1, opts.monochrome);
      ctx.fillRect(bar.pos - bar.half, 0, bar.half * 2, MIRROR_ARENA.h);
      ctx.beginPath();
      ctx.moveTo(bar.pos, 0);
      ctx.lineTo(bar.pos, MIRROR_ARENA.h);
      ctx.setLineDash(isClone ? [14, 10] : []);
      ctx.strokeStyle = color(hue, isClone ? 0.5 : 0.75, opts.monochrome);
      ctx.lineWidth = lw(opts, 2.5);
      ctx.stroke();
      ctx.setLineDash([]);
      const y = 12 + (MIRROR_ARENA.h - 24) * progress;
      ctx.beginPath();
      ctx.moveTo(bar.pos - 9, y);
      ctx.lineTo(bar.pos, y + 12);
      ctx.lineTo(bar.pos + 9, y);
      ctx.strokeStyle = color(hue, 0.8, opts.monochrome);
      ctx.lineWidth = lw(opts, 2);
      ctx.stroke();
    }
    record.segments += 1;
  }
  record.shapes = geom.bars.length;
}

/** 남은 시간(프레임) 비율 — 차지 링이 170→42로 줄어드는 진행도. */
function chargeProgress(unit: MirrorUnit, t: number): number {
  return Math.min(1, Math.max(0, (t - unit.warnStart) / Math.max(1, unit.warnFrames)));
}

function drawSingularityWarning(ctx: CanvasRenderingContext2D, unit: MirrorUnit, geom: MirrorSingularity, t: number, opts: MirrorRenderOptions, record: WarningDrawRecord): void {
  const p = chargeProgress(unit, t);
  const r = MIRROR_V_START_RADIUS - (MIRROR_V_START_RADIUS - MIRROR_V_END_RADIUS) * p;
  const isClone = unit.entity !== 'body';
  const hue = isClone ? MIRROR_COLORS.warnClone : MIRROR_COLORS.singularity;
  // 4방향 통로(원본 안전 통로) — 차지 링에서 비워 두는 부채꼴.
  for (const gap of geom.gaps) {
    ctx.beginPath();
    ctx.moveTo(geom.cx, geom.cy);
    ctx.arc(geom.cx, geom.cy, MIRROR_V_START_RADIUS, gap - geom.gapHalf, gap + geom.gapHalf);
    ctx.closePath();
    ctx.fillStyle = color(MIRROR_COLORS.bodyEdge, 0.07, opts.monochrome);
    ctx.fill();
  }
  // 차지 링
  ctx.beginPath();
  ctx.arc(geom.cx, geom.cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = color(hue, 0.85, opts.monochrome);
  ctx.lineWidth = lw(opts, 3);
  ctx.stroke();
  // 링 위의 통로 표시(판정 때 탄환이 비는 각도와 같은 값)
  for (const gap of geom.gaps) {
    ctx.beginPath();
    ctx.arc(geom.cx, geom.cy, r, gap - geom.gapHalf, gap + geom.gapHalf);
    ctx.strokeStyle = color(MIRROR_COLORS.bodyEdge, 0.95, opts.monochrome);
    ctx.lineWidth = lw(opts, 5);
    ctx.stroke();
  }
  // 중심 코어
  ctx.beginPath();
  ctx.arc(geom.cx, geom.cy, 8 + (1 - p) * 6, 0, Math.PI * 2);
  ctx.fillStyle = color('#0b1020', 0.9, opts.monochrome);
  ctx.fill();
  ctx.strokeStyle = color(hue, 0.95, opts.monochrome);
  ctx.lineWidth = lw(opts, 2);
  ctx.stroke();
  record.shapes = 1;
  record.segments = 1 + geom.gaps.length;
}

function drawCracksWarning(ctx: CanvasRenderingContext2D, unit: MirrorUnit, geom: MirrorCracks, t: number, opts: MirrorRenderOptions, record: WarningDrawRecord): void {
  const elapsed = t - unit.warnStart;
  // 0~24f: 거울 반쪽 균열이 생긴다. 24~48f: 플레이어 반쪽에 반전 균열 예고(점선). 48~72f: 최종 회피.
  const grow = Math.min(1, Math.max(0, elapsed / 24));
  const echo = Math.min(1, Math.max(0, (elapsed - 24) / 24));
  geom.sourceLines.forEach((line) => {
    drawCrackLine(ctx, line, opts, {
      core: MIRROR_COLORS.crack,
      alpha: 0.55 + 0.35 * Math.min(1, elapsed / 72),
      width: 2,
      progress: grow,
    });
    record.points += Math.round(line.length * grow);
    record.segments += Math.max(1, Math.round((line.length - 1) * grow));
  });
  if (echo > 0) {
    geom.lines.forEach((line) => {
      drawCrackLine(ctx, line, opts, {
        core: MIRROR_COLORS.crackWarn,
        alpha: 0.35 + 0.45 * echo,
        width: 2,
        dash: [10, 8],
        progress: echo,
      });
      record.points += Math.round(line.length * echo);
      record.segments += Math.max(1, Math.round((line.length - 1) * echo));
    });
  }
  // 충격점(방사형·교차형) — 균열이 뻗어 나온 자리를 옅은 고리로 표시한다(장식, 판정은 균열선).
  if (geom.impact) {
    const r = 8 + 4 * Math.max(0, 1 - elapsed / 72);
    ctx.beginPath();
    ctx.arc(geom.impact.x, geom.impact.y, r, 0, Math.PI * 2);
    ctx.strokeStyle = color(MIRROR_COLORS.crackWarn, 0.7, opts.monochrome);
    ctx.lineWidth = lw(opts, 2);
    ctx.stroke();
    record.shapes += 1;
  }
  // hard+ 2차(거울 반쪽도 깨진다) 예고 — 플레이어 쪽 판정이 시작되면 거울 쪽이 호박색으로 달아오른다.
  if (unit.activations.length > 1 && t >= unit.activations[0].start - 12) {
    geom.sourceLines.forEach((line) => {
      drawCrackLine(ctx, line, opts, { core: '#fbbf24', alpha: 0.5, width: 2.5 });
    });
    record.highlight = true;
  }
  record.shapes = geom.sourceLines.length + (echo > 0 ? geom.lines.length : 0) + (geom.impact ? 1 : 0);
}

function drawWarningShape(ctx: CanvasRenderingContext2D, unit: MirrorUnit, t: number, opts: MirrorRenderOptions): WarningDrawRecord {
  const record: WarningDrawRecord = {
    uid: unit.uid,
    id: unit.id,
    entity: unit.entity,
    shapes: 1,
    points: 0,
    segments: 0,
    arrows: 0,
    highlight: false,
  };
  const geom: MirrorGeom = unit.warning;
  if (geom.kind === 'ring') drawRingWarning(ctx, unit, geom, t, opts, record);
  else if (geom.kind === 'slashes') drawSlashWarning(ctx, unit, geom, t, opts, record);
  else if (geom.kind === 'singularity') drawSingularityWarning(ctx, unit, geom, t, opts, record);
  else if (geom.kind === 'cracks') drawCracksWarning(ctx, unit, geom, t, opts, record);
  return record;
}

/**
 * 이 프레임에 **판정 활성**인 G1 띠 세그먼트 목록(그리기·검증 공용).
 * Beta 6.3.0 P0 — G1은 windup 36+12i·잔류 30/45f가 서로 겹쳐 한 유닛에서 여러 띠가 동시에
 * 판정 활성이다. 첫 활성 띠 1개만 그리던 기존 처리는 "판정은 켜졌는데 표시가 없는 띠"를 만들었고,
 * 이 함수가 활성 세그먼트 전부를 돌려줘 drawHazards가 모두 그린다(판정·수치 변경 0).
 */
export function mirrorActiveSlashSegments(unit: MirrorUnit, t: number): number[] {
  const out: number[] = [];
  if (unit.id !== 'G1' || unit.hit.kind !== 'slashes') return out;
  for (const a of unit.activations) {
    if (t >= a.start && t < a.start + a.frames) out.push(a.segment ?? 0);
  }
  return out;
}

export function drawMirrorWarnings(
  ctx: CanvasRenderingContext2D,
  program: MirrorProgram,
  t: number,
  opts: MirrorRenderOptions = {},
): WarningDrawRecord[] {
  const records: WarningDrawRecord[] = [];
  for (const unit of program.units) {
    if (!mirrorWarningAlive(unit, t)) continue;
    records.push(drawWarningShape(ctx, unit, t, opts));
  }
  return records;
}

// ─────────────────────────────────────────────────────────────────────────────
// 판정(위험) 표시
// ─────────────────────────────────────────────────────────────────────────────

/** 판정(위험) 표시 — 테스트에서 단독 호출로 그려진 띠를 검증할 수 있게 export한다. */
export function drawMirrorHazards(
  ctx: CanvasRenderingContext2D,
  program: MirrorProgram,
  t: number,
  opts: MirrorRenderOptions = {},
): void {
  drawHazards(ctx, program, t, opts);
}

function drawHazards(ctx: CanvasRenderingContext2D, program: MirrorProgram, t: number, opts: MirrorRenderOptions): void {
  for (const unit of program.units) {
    if (unit.hit.kind === 'slashes') {
      // Beta 6.3.0 P0 — 현재 판정 활성인 모든 G1 세그먼트를 그린다(복수 띠 동시 활성 정상 표시).
      const segments = mirrorActiveSlashSegments(unit, t);
      if (segments.length === 0) continue;
      ctx.save();
      for (const segment of segments) {
        const bar = unit.hit.bars[segment];
        if (!bar) continue;
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = color(MIRROR_COLORS.hazard, 0.4, opts.monochrome);
        if (bar.orient === 'h') ctx.fillRect(0, bar.pos - bar.half, MIRROR_ARENA.w, bar.half * 2);
        else ctx.fillRect(bar.pos - bar.half, 0, bar.half * 2, MIRROR_ARENA.h);
        ctx.globalAlpha = 0.9;
        ctx.beginPath();
        if (bar.orient === 'h') {
          ctx.moveTo(0, bar.pos);
          ctx.lineTo(MIRROR_ARENA.w, bar.pos);
        } else {
          ctx.moveTo(bar.pos, 0);
          ctx.lineTo(bar.pos, MIRROR_ARENA.h);
        }
        ctx.strokeStyle = color('#ffffff', 0.85, opts.monochrome);
        ctx.lineWidth = lw(opts, 3);
        ctx.stroke();
      }
      ctx.restore();
      continue;
    }
    const index = mirrorActivationIndex(unit, t);
    if (index < 0) continue;
    const act = unit.activations[index];
    ctx.save();
    if (unit.hit.kind === 'ring' || unit.hit.kind === 'singularity') {
      // 탄환은 투사체 레이어에서 그린다. 링은 중심 잔광만 더한다.
      if (unit.hit.kind === 'ring') {
        ctx.globalAlpha = 0.25;
        ctx.beginPath();
        ctx.arc(unit.hit.cx, unit.hit.cy, 18, 0, Math.PI * 2);
        ctx.fillStyle = color(MIRROR_COLORS.ring, 0.5, opts.monochrome);
        ctx.fill();
      } else if (act.role === 'blast' && t - act.start < 12) {
        // 폭발 섬광
        const k = 1 - (t - act.start) / 12;
        ctx.globalAlpha = 0.5 * k;
        ctx.beginPath();
        ctx.arc(unit.hit.cx, unit.hit.cy, 30 + 40 * (1 - k), 0, Math.PI * 2);
        ctx.strokeStyle = color(MIRROR_COLORS.singularity, 0.9, opts.monochrome);
        ctx.lineWidth = lw(opts, 4);
        ctx.stroke();
      }
    } else if (unit.hit.kind === 'cracks') {
      const lines = act.role === 'mirror' ? unit.hit.sourceLines : unit.hit.lines;
      const k = Math.min(1, (t - act.start) / MIRROR_M_ACTIVE);
      if (unit.hit.impact) {
        const base = unit.hit.impact;
        // 거울 반쪽 판정이면 충격점도 y' = 480 − y로 뒤집는다.
        const ip = act.role === 'mirror' ? { x: base.x, y: MIRROR_ARENA.h - base.y } : base;
        ctx.beginPath();
        ctx.arc(ip.x, ip.y, 8 + 26 * k, 0, Math.PI * 2);
        ctx.fillStyle = color('#fde68a', 0.35 * (1 - k) + 0.15, opts.monochrome);
        ctx.fill();
      }
      for (const line of lines) {
        drawCrackLine(ctx, line, opts, { core: '#ffffff', alpha: 0.9, width: 3 });
        // 깨진 유리 조각 — 금 옆에 삼각 파편을 흔든다.
        const offset = Math.sin(k * Math.PI) * 10;
        for (let i = 0; i < line.length - 1; i += 2) {
          const a = line[i];
          const b = line[i + 1];
          const side = i % 4 === 0 ? 1 : -1;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y + side * offset);
          ctx.lineTo((a.x + b.x) / 2, a.y + side * (offset + 6));
          ctx.closePath();
          ctx.fillStyle = color('#bae6fd', 0.18, opts.monochrome);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 전체 장면
// ─────────────────────────────────────────────────────────────────────────────

export interface MirrorSceneResult {
  warnings: WarningDrawRecord[];
}

function drawBackground(ctx: CanvasRenderingContext2D, opts: MirrorRenderOptions): void {
  const g = ctx.createLinearGradient(0, 0, 0, MIRROR_ARENA.h);
  g.addColorStop(0, color('#0b1220', 1));
  g.addColorStop(1, color('#05060d', 1));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, MIRROR_ARENA.w, MIRROR_ARENA.h);
  ctx.strokeStyle = color('#1e293b', 0.9);
  ctx.lineWidth = lw(opts, 2);
  ctx.beginPath();
  ctx.arc(MIRROR_ARENA.w / 2, 40, 170, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();
}

export function drawMirrorScene(
  ctx: CanvasRenderingContext2D,
  program: MirrorProgram,
  t: number,
  opts: MirrorRenderOptions = {},
): MirrorSceneResult {
  ctx.save();
  const scale = opts.scale ?? 1;
  if (scale !== 1) ctx.scale(scale, scale);
  if (opts.background !== false) drawBackground(ctx, opts);

  // M1 거울 면은 개체 뒤에 깔린다.
  const crackUnit = activeCrackUnit(program, t);
  if (crackUnit && crackUnit.hit.kind === 'cracks') drawMirrorField(ctx, program, crackUnit, t, opts);

  drawEntities(ctx, program, opts);
  drawProjectiles(ctx, program, t, opts);
  if (opts.showHazards !== false) drawHazards(ctx, program, t, opts);
  const warnings = opts.skipWarnings ? [] : drawMirrorWarnings(ctx, program, t, opts);

  if (opts.caption) {
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = color('#cbd5e1', 0.95, opts.monochrome);
    ctx.fillText(opts.caption, 12, 22);
  }
  ctx.restore();
  return { warnings };
}

export const MIRROR_RENDER_SIZE = { w: MIRROR_ARENA.w, h: MIRROR_ARENA.h };

/** M1 균열의 플레이어/거울 반쪽 y값(보고·검증용). */
export function crackSpineReport(program: MirrorProgram): {
  unit: MirrorUnit;
  player: number[][];
  mirror: number[][];
  split: number;
  side: 'top' | 'bottom';
} | null {
  const unit = program.units.find((u) => u.id === 'M1' && u.hit.kind === 'cracks');
  if (!unit || unit.hit.kind !== 'cracks') return null;
  const g = unit.hit;
  return {
    unit,
    player: g.lines.map((line) => line.map((p) => Math.round(p.y))),
    mirror: g.sourceLines.map((line) => line.map((p) => Math.round(p.y))),
    split: g.split,
    side: g.side,
  };
}

void MIRROR_V_CHARGE;
