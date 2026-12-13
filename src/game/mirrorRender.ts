/**
 * Mirror 보스 — 오프스크린 렌더러 (S0).
 *
 * 목적: 전투 컴포넌트(S3)에 연결하기 전에, **검증에 필요한 그림**을 같은 엔진 상태에서 그린다.
 * - B4가 연결된 폴리라인 **1개**로 읽히는가(V-1~V-4)
 * - 흑백(색 제거)에서도 예고 1개로 보이는가
 * - B4 예고와 B3 예고가 겹치는 구간의 판독성
 * - 본체/분신 실루엣·거울 조각·바닥 반사(α ≤ 0.12)
 *
 * 이 파일은 아직 어떤 컴포넌트에서도 import되지 않는다(프로덕션 번들 무영향).
 * 레이어 순서는 설계 §8-2를 따른다: 배경(반사) → 개체 → 투사체 → 파티클 → 잔상 → 예고선 → HUD.
 */

import {
  MIRROR_ARENA,
  MIRROR_B1_HALF,
  MIRROR_B3_CORE_RADIUS,
  MIRROR_B4_HALF,
  MIRROR_B4_SECOND_DELAY,
  MIRROR_B5_HALF,
  MIRROR_B5_DASH,
  MIRROR_BODY,
  MIRROR_CLONE_ANCHORS,
  MIRROR_SHARDS,
  MIRROR_SHARD_NORMALS_DEG,
  mirrorActivationIndex,
  mirrorOrbitPosition,
  mirrorShardGeometry,
  mirrorThrowPosition,
  mirrorWarningAlive,
  type MirrorEntityId,
  type MirrorGeom,
  type MirrorProgram,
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
} as const;

export interface MirrorRenderOptions {
  /** 색 제거(흑백) — V-4 검사용. 모든 색을 휘도로 바꾼다. */
  monochrome?: boolean;
  /** 이펙트(바닥 반사·파티클) 사용. false면 반사 0. */
  fx?: boolean;
  /** 지금 프레임의 활성 판정(피해) 표시를 그린다. */
  showHazards?: boolean;
  /**
   * 예고 레이어를 그리지 않는다(전투 컴포넌트가 플레이어를 그린 뒤
   * `drawMirrorWarnings`로 마지막에 그려 "예고가 최상위" 규칙 §7-3을 지킨다).
   */
  skipWarnings?: boolean;
  /** 배경(아레나 바닥·아치)을 그린다. 초상처럼 투명 배경이 필요할 때 false. */
  background?: boolean;
  /** 상단 HUD 한 줄(검증용). */
  caption?: string;
  /** 출력 배율(480 기준 좌표를 그대로 쓰고 캔버스만 축소). 304px 아레나 = 304/480. */
  scale?: number;
  /**
   * 선 두께 보정 배율. 배율 축소 시 장치 픽셀 두께를 유지하려면 `1/scale`을 준다.
   * 주지 않으면 1(좌표와 함께 얇아진다) — ME-14 비교용.
   */
  lineScale?: number;
  /** 바닥 반사 알파(기본 0.10, 설계 상한 0.12). R-1·R-4 비교용. */
  reflectionAlpha?: number;
}

export interface WarningDrawRecord {
  uid: number;
  id: string;
  entity: MirrorEntityId;
  /** 그린 예고 도형 수(항상 1). */
  shapes: number;
  /** 폴리라인 점 수(B4 = 3). */
  points: number;
  segments: number;
  arrows: number;
  /** 1단 종료 후 2단 순차 강조(V-2). */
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

/** 장치 픽셀 두께를 유지하기 위한 선 두께 보정. */
function lw(opts: MirrorRenderOptions, width: number): number {
  return width * (opts.lineScale ?? 1);
}

/** sRGB 0~255 → 상대휘도(WCAG). R-1~R-4·색각 검증이 같은 식을 쓴다. */
export function relativeLuminance(rgb: [number, number, number]): number {
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
}

/** 두 색의 대비비(1~21). */
export function contrastRatio(a: [number, number, number], b: [number, number, number]): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

/** 색각 이상 3종 시뮬레이션 행렬(적록 2 · 청황 1). 픽셀에 그대로 곱한다. */
export const COLOR_BLIND_MATRICES: Record<'protanopia' | 'deuteranopia' | 'tritanopia', number[]> = {
  protanopia: [0.567, 0.433, 0, 0.558, 0.442, 0, 0, 0.242, 0.758],
  deuteranopia: [0.625, 0.375, 0, 0.7, 0.3, 0, 0, 0.3, 0.7],
  tritanopia: [0.95, 0.05, 0, 0, 0.433, 0.567, 0, 0.475, 0.525],
};

/** RGBA 픽셀 배열을 색각 이상 시뮬레이션 색으로 바꾼다(제자리). */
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

function entityCount(program: MirrorProgram): number {
  return program.cloneCount;
}

// ─────────────────────────────────────────────────────────────────────────────
// 배경·거울 조각·바닥 반사
// ─────────────────────────────────────────────────────────────────────────────

function drawBackground(ctx: CanvasRenderingContext2D, t: number, opts: MirrorRenderOptions): void {
  const g = ctx.createLinearGradient(0, 0, 0, MIRROR_ARENA.h);
  g.addColorStop(0, color('#0b1220', 1));
  g.addColorStop(1, color('#05060d', 1));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, MIRROR_ARENA.w, MIRROR_ARENA.h);

  // 시계탑 홀의 아치 힌트(정적 장식).
  ctx.strokeStyle = color('#1e293b', 0.9);
  ctx.lineWidth = lw(opts, 2);
  ctx.beginPath();
  ctx.arc(MIRROR_ARENA.w / 2, 40, 170, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();

  // 바닥 반사(α ≤ 0.12). 이펙트 끄기에서 완전히 0(R-5).
  // 아레나 **아래쪽 띠**(y ≥ 320)에만 그려 예고선·판정과 겹치지 않게 한다(R-3).
  if (opts.fx === false) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 320, MIRROR_ARENA.w, MIRROR_ARENA.h - 320);
  ctx.clip();
  ctx.globalAlpha = opts.reflectionAlpha ?? 0.1;
  ctx.translate(0, MIRROR_ARENA.h);
  ctx.scale(1, -1);
  drawEntities(ctx, t, { ...opts, fx: false, reflection: true } as MirrorRenderOptions & { reflection?: boolean });
  ctx.restore();
}

/**
 * 지금 화면에 살아 있는 B4 예고가 이 조각을 쓸 때, 그 조각의 **법선 각도**.
 *
 * Beta 5.1.0의 B4는 반사 경로를 플레이어에게 유도하므로 법선이 예고마다 달라진다.
 * 판(조각)을 고정 각도로 그대로 그리면 광선이 판을 비스듬히 뚫고 나가는 그림이 되어
 * "예고 = 판정" 판독이 흐려진다. 그래서 **살아 있는 예고가 있을 때만** 판을 그 법선에
 * 맞춰 돌려 그린다(조각은 개체가 아니므로 이동·판정은 없다 — 회전은 연출뿐이다).
 */
function shardNormalAt(i: number, t: number, program?: MirrorProgram): number {
  const fixed = (MIRROR_SHARD_NORMALS_DEG[i] * Math.PI) / 180;
  if (!program) return fixed;
  const shard = MIRROR_SHARDS[i];
  let best: MirrorUnit | null = null;
  for (const u of program.units) {
    if (u.id !== 'B4' || u.hit.kind !== 'poly' || u.hit.points.length !== 3) continue;
    if (!mirrorWarningAlive(u, t)) continue;
    const mid = u.hit.points[1];
    if (Math.hypot(mid.x - shard.x, mid.y - shard.y) > 0.5) continue;
    if (!best || u.warnStart > best.warnStart) best = u;
  }
  if (!best || best.hit.kind !== 'poly') return fixed;
  const incident = { x: shard.x - MIRROR_BODY.x, y: shard.y - MIRROR_BODY.y };
  const il = Math.hypot(incident.x, incident.y) || 1;
  const target = best.hit.points[2];
  const reflected = { x: target.x - shard.x, y: target.y - shard.y };
  const rl = Math.hypot(reflected.x, reflected.y) || 1;
  const n = { x: incident.x / il - reflected.x / rl, y: incident.y / il - reflected.y / rl };
  const nl = Math.hypot(n.x, n.y);
  if (nl < 1e-6) return fixed;
  return Math.atan2(n.y / nl, n.x / nl);
}

function drawShards(ctx: CanvasRenderingContext2D, opts: MirrorRenderOptions & { program?: MirrorProgram; at?: number }): void {
  for (let i = 0; i < MIRROR_SHARDS.length; i += 1) {
    const s = MIRROR_SHARDS[i];
    const n = shardNormalAt(i, opts.at ?? 0, opts.program);
    // 조각은 법선에 수직인 판(폭 26 × 높이 64). 경계 60px 조건은 도형 크기까지 포함한다.
    const dirX = Math.cos(n + Math.PI / 2);
    const dirY = Math.sin(n + Math.PI / 2);
    const halfW = 13;
    const halfH = 32;
    const corners = [
      { x: s.x - dirX * halfW - Math.cos(n) * halfH, y: s.y - dirY * halfW - Math.sin(n) * halfH },
      { x: s.x + dirX * halfW - Math.cos(n) * halfH, y: s.y + dirY * halfW - Math.sin(n) * halfH },
      { x: s.x + dirX * halfW + Math.cos(n) * halfH, y: s.y + dirY * halfW + Math.sin(n) * halfH },
      { x: s.x - dirX * halfW + Math.cos(n) * halfH, y: s.y - dirY * halfW + Math.sin(n) * halfH },
    ];
    ctx.beginPath();
    ctx.moveTo(corners[0].x, corners[0].y);
    for (let k = 1; k < 4; k += 1) ctx.lineTo(corners[k].x, corners[k].y);
    ctx.closePath();
    ctx.fillStyle = color('#1e293b', 0.85, opts.monochrome);
    ctx.fill();
    ctx.strokeStyle = color(MIRROR_COLORS.shard, 0.9, opts.monochrome);
    ctx.lineWidth = lw(opts, 2);
    ctx.stroke();
    // 유리 하이라이트
    ctx.beginPath();
    ctx.moveTo(corners[0].x, corners[0].y);
    ctx.lineTo(corners[2].x, corners[2].y);
    ctx.strokeStyle = color(MIRROR_COLORS.shard, 0.35, opts.monochrome);
    ctx.lineWidth = lw(opts, 1);
    ctx.stroke();
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 개체(본체·분신)
// ─────────────────────────────────────────────────────────────────────────────

function platePath(ctx: CanvasRenderingContext2D, x: number, y: number, broken: boolean): void {
  const w = 54;
  const h = 74;
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y - h / 2);
  ctx.lineTo(x + w / 2, y - h / 2);
  if (broken) {
    // 오른쪽 1/4이 깨진 형태(형태 단서 1차 — 색이 없어도 구분된다).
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

function drawEntities(
  ctx: CanvasRenderingContext2D,
  t: number,
  opts: MirrorRenderOptions & { reflection?: boolean },
): void {
  const program = (opts as { program?: MirrorProgram }).program;
  const clones = program ? entityCount(program) : 1;
  const entities: Array<{ entity: MirrorEntityId; x: number; y: number }> = [{ entity: 'body', ...MIRROR_BODY }];
  if (clones === 1) entities.push({ entity: 'clone1', ...MIRROR_CLONE_ANCHORS[1] });
  else entities.push({ entity: 'clone1', ...MIRROR_CLONE_ANCHORS[1] }, { entity: 'clone2', ...MIRROR_CLONE_ANCHORS[2] });

  for (const e of entities) {
    const broken = e.entity !== 'body';
    platePath(ctx, e.x, e.y, broken);
    ctx.fillStyle = color(broken ? MIRROR_COLORS.clone : MIRROR_COLORS.body, broken ? 0.16 : 0.22, opts.monochrome);
    ctx.fill();
    ctx.setLineDash(broken ? [6, 4] : []);
    ctx.strokeStyle = color(broken ? MIRROR_COLORS.cloneEdge : MIRROR_COLORS.bodyEdge, 0.95, opts.monochrome);
    ctx.lineWidth = lw(opts, 2);
    ctx.stroke();
    ctx.setLineDash([]);
    // 눈 1쌍(본체·분신 공통) — 형태 단서를 보강한다.
    const eyeY = e.y - 8;
    for (const dx of [-10, 10]) {
      ctx.beginPath();
      ctx.ellipse(e.x + dx, eyeY, 5, 7, 0, 0, Math.PI * 2);
      ctx.fillStyle = color(broken ? MIRROR_COLORS.clone : MIRROR_COLORS.bodyEdge, 0.9, opts.monochrome);
      ctx.fill();
    }
  }
  void t;
}

// ─────────────────────────────────────────────────────────────────────────────
// 예고 도형
// ─────────────────────────────────────────────────────────────────────────────

function arrowHead(ctx: CanvasRenderingContext2D, at: Vec2, angle: number, size: number, fill: string): void {
  ctx.beginPath();
  ctx.moveTo(at.x, at.y);
  ctx.lineTo(at.x - Math.cos(angle - 0.4) * size, at.y - Math.sin(angle - 0.4) * size);
  ctx.lineTo(at.x - Math.cos(angle + 0.4) * size, at.y - Math.sin(angle + 0.4) * size);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function polylineLength(points: Vec2[]): { total: number; parts: number[] } {
  const parts: number[] = [];
  let total = 0;
  for (let i = 0; i < points.length - 1; i += 1) {
    const len = Math.hypot(points[i + 1].x - points[i].x, points[i + 1].y - points[i].y);
    parts.push(len);
    total += len;
  }
  return { total, parts };
}

function drawWarningShape(
  ctx: CanvasRenderingContext2D,
  unit: MirrorUnit,
  t: number,
  opts: MirrorRenderOptions,
): WarningDrawRecord {
  const isClone = unit.entity !== 'body';
  const base = isClone ? MIRROR_COLORS.warnClone : MIRROR_COLORS.warnBody;
  const rgb = color(base, 0.95, opts.monochrome);
  const fill = color(base, 0.16, opts.monochrome);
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

  // 예고 진행도(0~1) — 도형이 안쪽으로 수축(본체) / 바깥으로 확장 후 고정(분신). §6-1 움직임 단서.
  const progress = Math.min(1, Math.max(0, (t - unit.warnStart) / Math.max(1, unit.warnFrames)));

  if (geom.kind === 'band') {
    ctx.beginPath();
    if (geom.orient === 'h') {
      const inset = (1 - progress) * geom.half;
      ctx.rect(0, geom.pos - (geom.half - inset), MIRROR_ARENA.w, (geom.half - inset) * 2);
    } else {
      const inset = (1 - progress) * geom.half;
      ctx.rect(geom.pos - (geom.half - inset), 0, (geom.half - inset) * 2, MIRROR_ARENA.h);
    }
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.setLineDash(isClone ? [8, 6] : []);
    ctx.strokeStyle = rgb;
    ctx.lineWidth = lw(opts, 3);
    ctx.stroke();
    ctx.setLineDash([]);
    record.segments = 1;
    return record;
  }

  if (geom.kind === 'poly') {
    const { points } = geom;
    record.points = points.length;
    record.segments = points.length - 1;
    // V-1: 연결된 폴리라인 **하나**(B4는 body→조각→목표 3점). 끊어 두 도형으로 그리지 않는다.
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i].x, points[i].y);
    // B2 왕복선은 2점 폴리라인이다 — B4(3점)와 달리 두꺼운 띠가 곧 예고선이므로
    // 점선을 띠 전체에 적용하고, 304px에서도 간격이 남도록 12/12를 쓴다.
    const thinLine = points.length === 2;
    ctx.lineCap = thinLine ? 'butt' : 'round';
    ctx.lineJoin = thinLine ? 'miter' : 'round';
    if (thinLine) ctx.setLineDash(isClone ? [12, 12] : []);
    ctx.lineWidth = geom.half * 2;
    ctx.strokeStyle = fill;
    ctx.stroke();
    if (!thinLine) ctx.setLineDash(isClone ? [8, 6] : []);
    ctx.lineWidth = lw(opts, 3);
    ctx.strokeStyle = rgb;
    ctx.stroke();
    ctx.setLineDash([]);
    // 화살촉: 각 구간의 진행 방향(실행 순서)을 표시한다(V-2).
    for (let i = 0; i < points.length - 1; i += 1) {
      const a = points[i];
      const b = points[i + 1];
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      const tip = { x: a.x + Math.cos(ang) * (Math.hypot(b.x - a.x, b.y - a.y) * 0.5), y: a.y + Math.sin(ang) * (Math.hypot(b.x - a.x, b.y - a.y) * 0.5) };
      arrowHead(ctx, tip, ang, 9, rgb);
      record.arrows += 1;
    }
    // V-2 순차 강조: 1단이 발사된 뒤에는 2단 구간만 밝아진다(별도 예고 도형이 아니라 같은 폴리라인의 강조).
    if (unit.activations.length > 1 && t >= unit.activations[0].start) {
      ctx.beginPath();
      ctx.moveTo(points[1].x, points[1].y);
      ctx.lineTo(points[2].x, points[2].y);
      ctx.lineWidth = geom.half * 2 + 4;
      ctx.strokeStyle = color(base, 0.35, opts.monochrome);
      ctx.stroke();
      record.highlight = true;
    }
    return record;
  }

  if (geom.kind === 'orbit') {
    // 궤도 경로(링) + 예고 종료 시점의 코어 위치(유령 코어) + 진행 방향 화살촉.
    ctx.beginPath();
    ctx.arc(geom.cx, geom.cy, geom.radius, 0, Math.PI * 2);
    ctx.setLineDash(isClone ? [10, 8] : []);
    ctx.lineWidth = lw(opts, 3);
    ctx.strokeStyle = rgb;
    ctx.stroke();
    ctx.setLineDash([]);
    const fire = unit.activations[0].start;
    const core = mirrorOrbitPosition(geom, fire, fire);
    ctx.beginPath();
    ctx.arc(core.x, core.y, geom.coreR, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.setLineDash(isClone ? [6, 5] : []);
    ctx.strokeStyle = rgb;
    ctx.lineWidth = lw(opts, 3);
    ctx.stroke();
    ctx.setLineDash([]);
    const dir = Math.sign(geom.spin) || 1;
    const tangent = Math.atan2(core.y - geom.cy, core.x - geom.cx) + (Math.PI / 2) * dir;
    arrowHead(ctx, { x: core.x + Math.cos(tangent) * -geom.coreR, y: core.y + Math.sin(tangent) * -geom.coreR }, tangent + Math.PI, 10, rgb);
    record.segments = 1;
    record.arrows = 1;
    return record;
  }

  // throw: 왕복 경로(가는 선) — 기체가 지나갈 자국.
  const start = { x: geom.x0, y: geom.y0 };
  const end = { x: geom.x0 + Math.cos(geom.angle) * geom.range, y: geom.y0 + Math.sin(geom.angle) * geom.range };
  ctx.beginPath();
  ctx.moveTo(start.x, start.y);
  ctx.lineTo(end.x, end.y);
  // 304px에서도 점선 간격이 남도록 12/12(480 기준)를 쓴다 — 304에서 7.6px.
  ctx.setLineDash(isClone ? [12, 12] : []);
  // 둥근 캡을 쓰면 두꺼운 점선의 간격이 캡으로 메워져 실선처럼 보인다(B2 분신). 여기서는 butt.
  ctx.lineCap = 'butt';
  ctx.lineWidth = geom.radius * 2;
  ctx.strokeStyle = fill;
  ctx.stroke();
  ctx.lineWidth = lw(opts, 3);
  ctx.strokeStyle = rgb;
  ctx.stroke();
  ctx.setLineDash([]);
  arrowHead(ctx, end, geom.angle, 10, rgb);
  record.segments = 1;
  record.arrows = 1;
  return record;
}

/** 살아 있는 예고를 모두 그린다. 반환값은 ME-21 계측용 기록이다. */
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
// 판정(위험) 표시 — 예고선 아래 레이어
// ─────────────────────────────────────────────────────────────────────────────

function drawHazards(ctx: CanvasRenderingContext2D, program: MirrorProgram, t: number, opts: MirrorRenderOptions): void {
  for (const unit of program.units) {
    const index = mirrorActivationIndex(unit, t);
    if (index < 0) continue;
    if (unit.hit.kind === 'throw') continue; // 기체는 개체 레이어에서 그린다
    ctx.save();
    ctx.globalAlpha = 0.5;
    if (unit.hit.kind === 'band') {
      ctx.fillStyle = color(MIRROR_COLORS.hazard, 0.35, opts.monochrome);
      if (unit.hit.orient === 'h') ctx.fillRect(0, unit.hit.pos - unit.hit.half, MIRROR_ARENA.w, unit.hit.half * 2);
      else ctx.fillRect(unit.hit.pos - unit.hit.half, 0, unit.hit.half * 2, MIRROR_ARENA.h);
    } else if (unit.hit.kind === 'poly') {
      const act = unit.activations[index];
      const pts = act.segment === undefined ? unit.hit.points : [unit.hit.points[act.segment], unit.hit.points[act.segment + 1]];
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.lineWidth = unit.hit.half * 2;
      ctx.strokeStyle = color(MIRROR_COLORS.hazard, 0.55, opts.monochrome);
      ctx.lineCap = 'round';
      ctx.stroke();
    } else if (unit.hit.kind === 'orbit') {
      const core = mirrorOrbitPosition(unit.hit, t, unit.activations[index].start);
      ctx.beginPath();
      ctx.arc(core.x, core.y, unit.hit.coreR, 0, Math.PI * 2);
      ctx.fillStyle = color(MIRROR_COLORS.hazard, 0.5, opts.monochrome);
      ctx.fill();
      ctx.strokeStyle = color(MIRROR_COLORS.hazard, 0.9, opts.monochrome);
      ctx.lineWidth = lw(opts, 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

/** B2 기체(활성일 때만) — 투사체 레이어. */
function drawProjectiles(ctx: CanvasRenderingContext2D, program: MirrorProgram, t: number, opts: MirrorRenderOptions): void {
  for (const unit of program.units) {
    const index = mirrorActivationIndex(unit, t);
    if (index < 0 || unit.hit.kind !== 'throw') continue;
    const pos = mirrorThrowPosition(unit.hit, t, unit.activations[index].start);
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, unit.hit.radius, 0, Math.PI * 2);
    ctx.fillStyle = color('#fcd34d', 0.95, opts.monochrome);
    ctx.fill();
    ctx.strokeStyle = color('#f59e0b', 1, opts.monochrome);
    ctx.lineWidth = lw(opts, 2);
    ctx.stroke();
    // 톱니(기어 차용) 표시
    for (let k = 0; k < 8; k += 1) {
      const a = (k / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(pos.x + Math.cos(a) * unit.hit.radius, pos.y + Math.sin(a) * unit.hit.radius);
      ctx.lineTo(pos.x + Math.cos(a) * (unit.hit.radius + 4), pos.y + Math.sin(a) * (unit.hit.radius + 4));
      ctx.strokeStyle = color('#fcd34d', 0.8, opts.monochrome);
      ctx.lineWidth = lw(opts, 2);
      ctx.stroke();
    }
  }
}

/** B5 돌진 중인 본체/분신 위치(움직이는 그림자). */
function drawDashBody(ctx: CanvasRenderingContext2D, program: MirrorProgram, t: number, opts: MirrorRenderOptions): void {
  for (const unit of program.units) {
    if (unit.id !== 'B5') continue;
    const index = mirrorActivationIndex(unit, t);
    if (index < 0 || unit.hit.kind !== 'poly') continue;
    const a = unit.hit.points[0];
    const b = unit.hit.points[1];
    const dir = { x: b.x - a.x, y: b.y - a.y };
    const len = Math.hypot(dir.x, dir.y);
    const p = (t - unit.activations[index].start) / unit.activations[index].frames;
    const at = { x: a.x + dir.x * Math.min(1, p), y: a.y + dir.y * Math.min(1, p) };
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.translate(at.x, at.y);
    ctx.rotate(Math.atan2(dir.y, dir.x) + Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(13, 12);
    ctx.lineTo(-13, 12);
    ctx.closePath();
    ctx.fillStyle = color(unit.entity === 'body' ? MIRROR_COLORS.body : MIRROR_COLORS.clone, 0.55, opts.monochrome);
    ctx.fill();
    ctx.strokeStyle = color(unit.entity === 'body' ? MIRROR_COLORS.bodyEdge : MIRROR_COLORS.cloneEdge, 0.9, opts.monochrome);
    ctx.lineWidth = lw(opts, 2);
    ctx.stroke();
    ctx.restore();
    void len;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 전체 장면
// ─────────────────────────────────────────────────────────────────────────────

export interface MirrorSceneResult {
  warnings: WarningDrawRecord[];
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
  if (opts.background !== false) drawBackground(ctx, t, { ...opts, program } as MirrorRenderOptions);
  drawShards(ctx, { ...opts, program, at: t });
  // 개체 레이어
  drawEntities(ctx, t, { ...opts, program } as MirrorRenderOptions);
  drawProjectiles(ctx, program, t, opts);
  drawDashBody(ctx, program, t, opts);
  if (opts.showHazards !== false) drawHazards(ctx, program, t, opts);
  // 예고선은 최상위(레이어 규칙 §7-3)
  const warnings = opts.skipWarnings ? [] : drawMirrorWarnings(ctx, program, t, opts);
  if (opts.caption) {
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = color('#cbd5e1', 0.95, opts.monochrome);
    ctx.fillText(opts.caption, 12, 22);
  }
  ctx.restore();
  return { warnings };
}

/** 화면 좌표(480 기준) 안내 — 하네스가 캔버스를 스케일할 때 쓴다. */
export const MIRROR_RENDER_SIZE = { w: MIRROR_ARENA.w, h: MIRROR_ARENA.h };

/** B4 두 구간의 기하(검증·보고용). */
export function b4PathPoints(): { shard: Vec2; target: Vec2; crossing: number; segments: number; width: number }[] {
  return [0, 1].map((i) => {
    const g = mirrorShardGeometry(i as 0 | 1);
    return { shard: g.shard, target: g.target, crossing: g.crossDeg, segments: 2, width: MIRROR_B4_HALF * 2 };
  });
}

/** 상수 재노출(하네스·문서용). */
export const MIRROR_RENDER_CONSTANTS = {
  b1Half: MIRROR_B1_HALF,
  b4Half: MIRROR_B4_HALF,
  b4SecondDelay: MIRROR_B4_SECOND_DELAY,
  b5Half: MIRROR_B5_HALF,
  b5Dash: MIRROR_B5_DASH,
  b3CoreRadius: MIRROR_B3_CORE_RADIUS,
};

/** 폴리라인 총 길이(보고용). */
export function polylineLen(points: Vec2[]): number {
  return polylineLength(points).total;
}
