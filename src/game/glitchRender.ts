import { ARENA } from './types';
import {
  GLITCH_BOSS,
  glitchPacketPosition,
  glitchRewindPosition,
  G1_STAGGER,
  G3_BLAST_RADIUS,
  G3_CELL,
  G3_PULSE_FRAMES,
  type GlitchProgram,
  type GlitchUnit,
} from './glitchBoss';

/**
 * Glitch 렌더러 — 그리기 전용. 판정·시간표를 모른다(좌표는 엔진 데이터만 읽는다).
 * 왜곡(스캔라인·배경 파편)은 **배경·보스 실루엣에만** 적용하고,
 * 탄환·플레이어·예고 도형·규칙 카드에는 절대 적용하지 않는다.
 */

const TAU = Math.PI * 2;

export interface GlitchRenderOptions {
  background?: boolean;
  showHazards?: boolean;
  fx?: boolean;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/** 배경 — 스캔라인·느린 흐르는 띠·결정론 배경 파편(전부 왜곡 레이어, 판정과 무관). */
export function drawGlitchBackground(ctx: CanvasRenderingContext2D, t: number, fx = true): void {
  const g = ctx.createLinearGradient(0, 0, 0, ARENA.h);
  g.addColorStop(0, '#050a12');
  g.addColorStop(1, '#0a1420');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, ARENA.w, ARENA.h);

  // 3×3 타일 격자(플레이어가 칸을 셀 수 있게 옅게 항상 표시)
  ctx.save();
  ctx.strokeStyle = 'rgba(45, 212, 191, 0.10)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 3; i += 1) {
    ctx.beginPath();
    ctx.moveTo(G3_CELL * i, 0);
    ctx.lineTo(G3_CELL * i, ARENA.h);
    ctx.moveTo(0, G3_CELL * i);
    ctx.lineTo(ARENA.w, G3_CELL * i);
    ctx.stroke();
  }
  ctx.restore();

  if (!fx) return;
  // 스캔라인
  ctx.save();
  ctx.fillStyle = 'rgba(148, 233, 255, 0.035)';
  for (let y = 0; y < ARENA.h; y += 6) ctx.fillRect(0, y, ARENA.w, 1);
  // 천천히 흐르는 밝은 띠
  const sweep = (t * 1.8) % (ARENA.h + 80) - 40;
  const sg = ctx.createLinearGradient(0, sweep, 0, sweep + 44);
  sg.addColorStop(0, 'rgba(45, 212, 191, 0)');
  sg.addColorStop(0.5, 'rgba(45, 212, 191, 0.07)');
  sg.addColorStop(1, 'rgba(45, 212, 191, 0)');
  ctx.fillStyle = sg;
  ctx.fillRect(0, sweep, ARENA.w, 44);
  // 배경 파편 조각(깜빡임 3Hz 미만: 20f 주기로 위치만 바뀐다)
  const k = Math.floor(t / 20);
  for (let i = 0; i < 4; i += 1) {
    const y = ((k * 97 + i * 131) % 460) + 4;
    const w = 60 + ((k * 53 + i * 41) % 120);
    const x = (k * 71 + i * 173) % (ARENA.w - w);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(45, 212, 191, 0.05)' : 'rgba(255, 62, 165, 0.04)';
    ctx.fillRect(x, y, w, 3);
  }
  ctx.restore();
}

/** 보스 실루엣 — 세로로 갈라진 모니터 파편 4장 + 중앙 코어. */
export function drawGlitchBoss(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, fx = true): void {
  ctx.save();
  ctx.translate(x, y);
  const shards = [
    { dx: -52, dy: -8, w: 34, h: 92, skew: -0.08 },
    { dx: 52, dy: -8, w: 34, h: 92, skew: 0.08 },
    { dx: -22, dy: 2, w: 40, h: 108, skew: -0.03 },
    { dx: 22, dy: 2, w: 40, h: 108, skew: 0.03 },
  ];
  shards.forEach((s, i) => {
    const jx = fx ? Math.round(Math.sin(t * 0.045 + i * 1.7) * 1.5) + ((Math.floor(t / 47) % 9 === i) ? 5 : 0) : 0;
    ctx.save();
    ctx.translate(s.dx + jx, s.dy);
    ctx.rotate(s.skew);
    ctx.fillStyle = 'rgba(15, 34, 48, 0.92)';
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(46, 230, 214, 0.85)' : 'rgba(255, 62, 165, 0.6)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-s.w / 2, -s.h / 2 + 8);
    ctx.lineTo(s.w / 2 - 6, -s.h / 2);
    ctx.lineTo(s.w / 2, s.h / 2 - 10);
    ctx.lineTo(-s.w / 2 + 7, s.h / 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(148, 233, 255, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-s.w / 2 + 4, -s.h / 4);
    ctx.lineTo(s.w / 2 - 4, -s.h / 4 + 6);
    ctx.stroke();
    ctx.restore();
  });
  // 코어 — 청록 마름모, 결함 순간(2f)에만 마젠타
  const defect = fx && t % 53 < 2;
  ctx.save();
  ctx.translate(0, 2);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = defect ? '#ff3ea5' : '#2ee6d6';
  ctx.shadowColor = defect ? 'rgba(255, 62, 165, 0.9)' : 'rgba(46, 230, 214, 0.9)';
  ctx.shadowBlur = 18;
  ctx.fillRect(-13, -13, 26, 26);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#052029';
  ctx.fillRect(-6, -6, 12, 12);
  ctx.restore();
  ctx.restore();
}

/** 규칙 카드 + 적용 중 표시(창 끝까지). 카드는 예고·판정을 가리지 않는 상단 중앙 240×40. */
export function drawGlitchCard(ctx: CanvasRenderingContext2D, program: GlitchProgram, t: number): void {
  // CMD-20261221-005 발견 A: 공격 창이 끝나면 카드·배지·전용 테두리를 모두 그리지 않는다.
  // (반격·전환·결과 화면에서는 호출자가 이 함수를 부르지 않지만 여기서도 창 경계를 지킨다.)
  if (!program.card || t < 0 || t >= program.window) return;
  const { rule, text, showFrames } = program.card;
  const isR7 = rule === 'R7';
  const accent = isR7 ? '#fbbf24' : '#2ee6d6';

  // 적용 중 테두리(창 전체) — 카드가 사라진 뒤에도 규칙이 살아 있음을 보여 준다.
  const pulse = 0.35 + 0.15 * Math.sin(t * 0.08);
  ctx.save();
  ctx.strokeStyle = isR7 ? `rgba(251, 191, 36, ${pulse})` : `rgba(46, 230, 214, ${pulse})`;
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, ARENA.w - 3, ARENA.h - 3);
  ctx.restore();

  if (t < showFrames) {
    ctx.save();
    const x = (ARENA.w - 240) / 2;
    const y = 8;
    ctx.fillStyle = 'rgba(6, 14, 26, 0.92)';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    roundRect(ctx, x, y, 240, 40, 10);
    ctx.fill();
    ctx.stroke();
    // 아이콘(작은 사각 + 마젠타 틈)
    ctx.fillStyle = accent;
    ctx.fillRect(x + 12, y + 12, 16, 16);
    ctx.fillStyle = 'rgba(6, 14, 26, 0.95)';
    ctx.fillRect(x + 17, y + 12, 3, 16);
    ctx.font = 'bold 17px "Pretendard", "Noto Sans KR", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(text, x + 38, y + 21);
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = accent;
    ctx.fillText('규칙', x + 230, y + 21);
    ctx.restore();
  } else {
    // 적용 중 배지(카드가 사라진 뒤) — 작게, 전투 영역을 가리지 않는다.
    ctx.save();
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const label = `적용 중 · ${text}`;
    const w = ctx.measureText(label).width + 16;
    ctx.fillStyle = 'rgba(6, 14, 26, 0.78)';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5;
    roundRect(ctx, 8, 8, w, 20, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.fillText(label, 16, 18.5);
    ctx.restore();
  }
}

/** 예고 도형(최상위 레이어) — 왜곡 없음, 위치·모양은 엔진 데이터 그대로. */
export function drawGlitchWarnings(ctx: CanvasRenderingContext2D, program: GlitchProgram, t: number): void {
  ctx.save();
  for (const u of program.units) {
    if (t < u.warnStart || t >= u.resolveStart) continue;
    const age = t - u.warnStart;
    if (u.kind === 'band') {
      const phase = (age % 25) < 16 ? 0.20 : 0.09; // 25f 주기(2.4Hz < 3Hz) — 위치 고정, 투명도만 변한다
      const staged = age >= 8 + Math.max(0, 0); // G1_STAGGER 안내용(시각만)
      ctx.fillStyle = `rgba(46, 230, 214, ${phase})`;
      ctx.fillRect(u.geom.x - u.geom.half, 0, u.geom.half * 2, ARENA.h);
      ctx.strokeStyle = `rgba(125, 249, 255, ${staged ? 0.9 : 0.55})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.moveTo(u.geom.x - u.geom.half, 0);
      ctx.lineTo(u.geom.x - u.geom.half, ARENA.h);
      ctx.moveTo(u.geom.x + u.geom.half, 0);
      ctx.lineTo(u.geom.x + u.geom.half, ARENA.h);
      ctx.stroke();
      ctx.setLineDash([]);
      // 상단 화살촉(아래로 지나간다는 방향)
      ctx.fillStyle = 'rgba(190, 250, 255, 0.95)';
      ctx.beginPath();
      ctx.moveTo(u.geom.x, 18);
      ctx.lineTo(u.geom.x - 7, 8);
      ctx.lineTo(u.geom.x + 7, 8);
      ctx.closePath();
      ctx.fill();
    } else if (u.kind === 'rewind') {
      const { from, to } = u.geom;
      const ang = Math.atan2(to.y - from.y, to.x - from.x);
      // 가는 선 실선
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
      // 오는 선 점선(같은 좌표, 오프셋)
      ctx.strokeStyle = 'rgba(255, 62, 165, 0.7)';
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.moveTo(to.x, to.y);
      ctx.lineTo(from.x, from.y);
      ctx.stroke();
      ctx.setLineDash([]);
      // 도달점(정지 12f) 표시
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(to.x, to.y, 10, 0, TAU);
      ctx.stroke();
      // 화살촉
      ctx.fillStyle = 'rgba(226, 232, 240, 0.95)';
      ctx.save();
      ctx.translate(to.x, to.y);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(6, 0);
      ctx.lineTo(-4, -6);
      ctx.lineTo(-4, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (u.kind === 'tile') {
      const { cx, cy, radius } = u.geom;
      const pulsing = age < G3_PULSE_FRAMES;
      ctx.strokeStyle = 'rgba(46, 230, 214, 0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(cx - 78, cy - 78, 156, 156);
      if (pulsing) {
        // 25f 주기(2.4Hz < 3Hz) — 위치 고정, 투명도만 느리게 변한다(빠른 점멸 금지 · F-7).
        const a = (age % 25) < 16 ? 0.30 : 0.14;
        ctx.fillStyle = `rgba(255, 62, 165, ${a})`;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, TAU);
        ctx.fill();
      } else {
        // 폭발 대기 — 줄어드는 충전 링.
        // CMD-20261222-005 P0-2: arc()는 스윕 각도가 매 프레임 바뀔 때 캔버스 안티에일리어싱 외곽 픽셀이
        // 흔들려 원본 픽셀 점멸(3.44Hz)을 만들었다. 시작점(12시) 고정 3° 꼭짓점 폴리라인으로 같은 원을
        // 그려 외곽 픽셀을 안정화한다(그리기 전용 · 판정·예고 시간·수치 0 변경, 시각 오차 <0.03px).
        const p = (age - G3_PULSE_FRAMES) / Math.max(1, u.warnFrames - G3_PULSE_FRAMES);
        const span = TAU * Math.max(0, 1 - p);
        const seg = Math.PI / 60; // 3°
        const count = Math.max(1, Math.ceil(span / seg));
        ctx.strokeStyle = 'rgba(251, 146, 60, 0.9)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let i = 0; i <= count; i += 1) {
          const a = -Math.PI / 2 + Math.min(span, i * seg);
          const x = cx + Math.cos(a) * radius;
          const y = cy + Math.sin(a) * radius;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(255, 170, 90, 0.95)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 5]);
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      const { x, y } = u.geom;
      ctx.strokeStyle = 'rgba(46, 230, 214, 0.95)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y, 12, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 62, 165, 0.8)';
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(x, y, 20, (t * 0.05) % TAU, (t * 0.05) % TAU + TAU * 0.8);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(x - 6, y); ctx.lineTo(x + 6, y);
      ctx.moveTo(x, y - 6); ctx.lineTo(x, y + 6);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** 판정 오브젝트(탄환·띠 판정·폭발) — 왜곡 없음. */
export function drawGlitchObjects(ctx: CanvasRenderingContext2D, program: GlitchProgram, t: number): void {
  ctx.save();
  for (const u of program.units) {
    const age = t - u.resolveStart;
    if (u.kind === 'band') {
      if (age < 0 || age >= u.resolveFrames) continue;
      ctx.fillStyle = 'rgba(46, 230, 214, 0.82)';
      ctx.fillRect(u.geom.x - u.geom.half, 0, u.geom.half * 2, ARENA.h);
      ctx.fillStyle = 'rgba(240, 253, 255, 0.95)';
      ctx.fillRect(u.geom.x - 2, 0, 4, ARENA.h);
    } else if (u.kind === 'rewind') {
      const pos = glitchRewindPosition(u, t);
      if (!pos) continue;
      const prev = glitchRewindPosition(u, t - 2);
      if (prev) {
        ctx.strokeStyle = 'rgba(46, 230, 214, 0.35)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(pos.x, pos.y);
        ctx.stroke();
      }
      ctx.fillStyle = '#f0fdff';
      ctx.strokeStyle = '#2ee6d6';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, u.geom.radius, 0, TAU);
      ctx.fill();
      ctx.stroke();
      const stopped = age > u.geom.outFrames && age <= u.geom.outFrames + u.geom.stopFrames;
      if (stopped) {
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.95)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, u.geom.radius + 5, 0, TAU);
        ctx.stroke();
      }
    } else if (u.kind === 'tile') {
      if (age < 0 || age > 10) continue; // 판정은 age 0 한 프레임, 연출만 10f
      const a = 1 - age / 10;
      ctx.fillStyle = `rgba(255, 120, 70, ${0.55 * a})`;
      ctx.beginPath();
      ctx.arc(u.geom.cx, u.geom.cy, G3_BLAST_RADIUS + age * 3, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = `rgba(255, 230, 210, ${0.9 * a})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(u.geom.cx, u.geom.cy, G3_BLAST_RADIUS + age * 2, 0, TAU);
      ctx.stroke();
    } else {
      const pos = glitchPacketPosition(u, t);
      if (!pos) continue;
      const r = u.geom.radius;
      // 결함 사각 2겹(그리기만 — 위치는 하나)
      ctx.fillStyle = 'rgba(255, 62, 165, 0.55)';
      ctx.fillRect(pos.x - r + 2, pos.y - r, r * 2, r * 2);
      ctx.fillStyle = 'rgba(46, 230, 214, 0.95)';
      ctx.fillRect(pos.x - r, pos.y - r, r * 2, r * 2);
      ctx.fillStyle = '#f0fdff';
      ctx.fillRect(pos.x - 1.5, pos.y - 1.5, 3, 3);
    }
  }
  ctx.restore();
}

/** 전체 장면(배경→보스→오브젝트→카드). 예고는 호출자가 최상위로 따로 그린다. */
export function drawGlitchScene(ctx: CanvasRenderingContext2D, program: GlitchProgram, t: number, opts: GlitchRenderOptions = {}): void {
  const { background = true, showHazards = true, fx = true } = opts;
  if (background) drawGlitchBackground(ctx, t, fx);
  drawGlitchBoss(ctx, GLITCH_BOSS.x, GLITCH_BOSS.y, t, fx);
  if (showHazards) drawGlitchObjects(ctx, program, t);
}

export { G1_STAGGER };
export type { GlitchUnit };
