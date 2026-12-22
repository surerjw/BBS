/**
 * Void 전용 렌더러 (V2-07).
 *
 * 그리기만 담당한다. 판정·수치는 `voidBoss.ts`가 정하고 여기서는 그 값을 그대로 그린다.
 * - 적대감의 핵심: 검은 코어 주위의 휘어진 빛(중력 렌즈), 등심선으로 보이는 중력장, R/G 색수차.
 * - 화면 연출 off(`fxEnabled() === false`)에서도 경고선·안전 영역은 또렷하게 남긴다.
 */

import { ARENA } from './types';
import { fxEnabled } from './effects';
import {
  voidSafeRect,
  predictOrbitWave,
  COLLAPSE_GAP_HALF_RAD,
  VOID_COLLAPSE_FADE_FRAMES,
  VOID_COMPRESS_WARN_FRAMES,
  VOID_ORBIT_WARN_FRAMES,
  VOID_ORBIT_DISSOLVE_FRAMES,
  type VoidCollapseFade,
  type VoidEngine,
} from './voidBoss';

const TAU = Math.PI * 2;
const CORE_RADIUS = 34;

/** Void 아레나: 별이 죽은 공간. 크로노의 시계 문자판과 완전히 다른 바탕을 쓴다. */
export function drawVoidArena(ctx: CanvasRenderingContext2D, tick: number, core: { x: number; y: number }): void {
  const g = ctx.createLinearGradient(0, 0, ARENA.w, ARENA.h);
  g.addColorStop(0, '#05030f');
  g.addColorStop(0.5, '#0a0720');
  g.addColorStop(1, '#120a26');
  ctx.fillStyle = g;
  ctx.fillRect(-14, -14, ARENA.w + 28, ARENA.h + 28);

  // 별: 인덱스 기반 의사 난수라 매 프레임 흔들리지 않는다.
  ctx.save();
  for (let i = 0; i < 78; i++) {
    const hash = (i * 9301 + 49297) % 233280;
    const rnd = hash / 233280;
    const x = (rnd * 1.13 * ARENA.w) % ARENA.w;
    const y = ((rnd * 2.7 + i * 0.37) % 1) * ARENA.h;
    const twinkle = 0.35 + 0.35 * Math.sin(tick * 0.02 + i);
    ctx.globalAlpha = 0.18 + twinkle * 0.3;
    ctx.fillStyle = i % 7 === 0 ? '#a5b4fc' : '#c7d2fe';
    ctx.fillRect(x, y, 1.6, 1.6);
  }
  ctx.restore();

  // 특이점을 중심으로 휘어 들어가는 방사형 격자
  ctx.save();
  ctx.translate(core.x, core.y);
  ctx.strokeStyle = 'rgba(129, 140, 248, 0.08)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 24; i++) {
    const angle = (i / 24) * TAU + tick * 0.0015;
    ctx.beginPath();
    for (let r = 60; r < 620; r += 24) {
      const bend = 0.0009 * (620 - r);
      const px = Math.cos(angle + bend) * r;
      const py = Math.sin(angle + bend) * r;
      if (r === 60) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  ctx.restore();

  // 가장자리 비네트
  const vignette = ctx.createRadialGradient(ARENA.w / 2, ARENA.h / 2, 150, ARENA.w / 2, ARENA.h / 2, 380);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(2, 0, 12, 0.65)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, ARENA.w, ARENA.h);
}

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

/** 코어 주변에만 약한 색수차 고리를 더한다(화면 전체·탄환에는 적용하지 않는다). */
export function drawVoidChromatic(ctx: CanvasRenderingContext2D, x: number, y: number, tick: number): void {
  if (!fxEnabled()) return;
  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.strokeStyle = '#f43f5e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x - 2.4, y, CORE_RADIUS + 16 + Math.sin(tick * 0.05) * 2, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = '#38bdf8';
  ctx.beginPath();
  ctx.arc(x + 2.4, y, CORE_RADIUS + 16 + Math.sin(tick * 0.05) * 2, 0, TAU);
  ctx.stroke();
  ctx.restore();
}

/** 중력장 등심선과 중력 반전 화살표. */
export function drawVoidField(
  ctx: CanvasRenderingContext2D,
  engine: VoidEngine,
  tick: number,
  pullMax: number,
): void {
  const { x, y } = engine.core;
  ctx.save();
  ctx.strokeStyle = 'rgba(129, 140, 248, 0.22)';
  ctx.lineWidth = 1.2;
  for (let i = 1; i <= 5; i++) {
    const radius = CORE_RADIUS + i * 46 + Math.sin(tick * 0.02 + i) * 3;
    const squash = 1 - i * 0.02;
    ctx.globalAlpha = 0.9 - i * 0.12;
    ctx.beginPath();
    ctx.ellipse(x, y, radius, radius * squash, tick * 0.0008 * (i % 2 === 0 ? 1 : -1), 0, TAU);
    ctx.stroke();
  }

  // 흡인 세기에 따라 코어로 빨려드는 짧은 선
  if (pullMax > 0.2) {
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = 'rgba(196, 181, 253, 0.5)';
    for (let i = 0; i < 14; i++) {
      const angle = (i / 14) * TAU + tick * 0.01;
      const outer = 200 + (i % 3) * 30;
      const inner = outer - 26 - pullMax * 18;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(angle) * outer, y + Math.sin(angle) * outer);
      ctx.lineTo(x + Math.cos(angle) * inner, y + Math.sin(angle) * inner);
      ctx.stroke();
    }
  }

  const flip = engine.flip;
  if (flip.phase !== 'idle') {
    // 탄환과 혼동되지 않도록 채운 삼각형 대신 테두리만 있는 큰 갈매기(chevron)를 쓴다.
    const warn = flip.phase === 'warn';
    // CMD-20261222-006 P0-A: sin(tick*0.4) ≈ 3.8Hz 반복 전환을 없애고 경고 갈매기를 지속 표시한다(그리기 전용).
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = warn ? 'rgba(250, 204, 21, 0.95)' : 'rgba(125, 211, 252, 0.9)';
    ctx.lineWidth = 3.2;
    const px = -flip.dirY;
    const py = flip.dirX;
    for (let i = -1; i <= 1; i++) {
      const cx = ARENA.w / 2 + px * i * 138;
      const cy = ARENA.h / 2 + py * i * 138;
      const tipX = cx + flip.dirX * 20;
      const tipY = cy + flip.dirY * 20;
      ctx.beginPath();
      ctx.moveTo(tipX - flip.dirX * 36 + px * 26, tipY - flip.dirY * 36 + py * 26);
      ctx.lineTo(tipX, tipY);
      ctx.lineTo(tipX - flip.dirX * 36 - px * 26, tipY - flip.dirY * 36 - py * 26);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * 차지 링 페이드 (연출 전용).
 *
 * `drawVoidCollapse`의 `charge` 분기와 **같은 모양**(수축 링·안전 통로·안쪽 점선)을 그리되,
 * `fade.timer`에 비례해 알파를 감쇠한다. 판정과 무관한 순수 시각 함수다.
 */
export function drawVoidCollapseFade(ctx: CanvasRenderingContext2D, fade: VoidCollapseFade, tick: number): void {
  const alpha = Math.max(0, Math.min(1, fade.timer / VOID_COLLAPSE_FADE_FRAMES));
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  // 수축 링 — CMD-20261222-006 P0-A: 0.3(≈2.86Hz, 1초 창 경계) → 0.2(≈1.91Hz) 완만한 변화
  ctx.strokeStyle = `rgba(250, 204, 21, ${0.45 + 0.3 * Math.sin(tick * 0.2)})`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(fade.x, fade.y, fade.radius, 0, TAU);
  ctx.stroke();
  // 안전 통로 4곳도 함께 사라진다.
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.95)';
  ctx.lineWidth = 6;
  for (const gap of fade.gaps) {
    ctx.beginPath();
    ctx.arc(fade.x, fade.y, fade.radius, gap - COLLAPSE_GAP_HALF_RAD, gap + COLLAPSE_GAP_HALF_RAD);
    ctx.stroke();
  }
  // 안쪽으로 빨려드는 점선
  ctx.strokeStyle = 'rgba(196, 181, 253, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 8]);
  ctx.beginPath();
  ctx.arc(fade.x, fade.y, fade.radius * 0.55, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

/** 특이점 붕괴 예고 링과 폭발 잔광. 예고 반경 = 판정 반경. */
export function drawVoidCollapse(ctx: CanvasRenderingContext2D, engine: VoidEngine, tick: number): void {
  const c = engine.collapse;
  if (c.phase === 'charge') {
    const progress = 1 - Math.max(0, c.charge) / 120;
    const radius = c.startRadius - (c.startRadius - 42) * progress;
    ctx.save();
    // 수축 링 — CMD-20261222-006 P0-A: 0.3(≈2.86Hz, 1초 창 경계) → 0.2(≈1.91Hz) 완만한 변화
    ctx.strokeStyle = `rgba(250, 204, 21, ${0.45 + 0.3 * Math.sin(tick * 0.2)})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(c.x, c.y, radius, 0, TAU);
    ctx.stroke();
    // 안전 통로 4곳을 밝게 표시. 반각은 탄환 생성 제외와 같은 상수(`COLLAPSE_GAP_HALF_RAD`)를 쓴다.
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.95)';
    ctx.lineWidth = 6;
    for (const gap of c.gaps) {
      ctx.beginPath();
      ctx.arc(c.x, c.y, radius, gap - COLLAPSE_GAP_HALF_RAD, gap + COLLAPSE_GAP_HALF_RAD);
      ctx.stroke();
    }
    // 안쪽으로 빨려드는 점선
    ctx.strokeStyle = 'rgba(196, 181, 253, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    ctx.arc(c.x, c.y, radius * 0.55, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  } else if (c.phase === 'blast') {
    const p = 1 - c.blastTimer / 24;
    const radius = 42 + p * 250;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - p);
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.95)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(c.x, c.y, radius, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(129, 140, 248, 0.8)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(c.x, c.y, radius * 0.82, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * 공간 압축 예고(30f) 전용 연출.  
 * 실제 수축 전 **0.5초** 동안 벽이 다가올 방향을 보여 준다. 이 단계의 안전 영역·판정은
 * 240px 그대로이고, 여기서 그리는 것은 전부 렌더링뿐이다(판정·피해·벽 이동 없음).
 * 수축 중 테두리(보라 점선)와 혼동되지 않게 **호박색 경고**를 쓴다.
 */
function drawVoidCompressWarn(ctx: CanvasRenderingContext2D, engine: VoidEngine): void {
  const z = engine.compress;
  const rect = voidSafeRect(engine); // 예고 중 = 240px 전체 아레나
  const p = Math.min(1, Math.max(0, z.t) / VOID_COMPRESS_WARN_FRAMES);
  // CMD-20261222-006 P0-A: sin(tick*0.9) ≈ 8.6Hz 스트로브를 없애고 진행도(p)에 따른 완만한 밝기 변화로 바꾼다.
  ctx.save();

  // 1) 아레나 가장자리를 따라 안쪽으로 말려드는 호박색 점선 (진행도만큼 오프셋을 당긴다)
  ctx.globalAlpha = 0.58 + 0.32 * p;
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 5;
  ctx.setLineDash([16, 10]);
  ctx.lineDashOffset = -p * 26;
  ctx.strokeRect(rect.x + 3, rect.y + 3, rect.w - 6, rect.h - 6);
  ctx.setLineDash([]);

  // 2) 네 방향에서 안쪽으로 밀려 들어오는 화살표 — 어느 쪽이 조여지는지 즉시 보인다.
  //    위쪽은 가운데 라벨과 겹치지 않게 좌우로 비켜 둔다.
  const travel = 8 + p * 22;
  ctx.globalAlpha = 0.55 + 0.45 * p;
  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 3.2;
  const cx = ARENA.w / 2;
  const cy = ARENA.h / 2;
  const arms: [number, number, number, number][] = [
    [0, 1, cx - 96, rect.y + travel],
    [0, 1, cx + 96, rect.y + travel],
    [0, -1, cx, rect.y + rect.h - travel],
    [1, 0, rect.x + travel, cy],
    [-1, 0, rect.x + rect.w - travel, cy],
  ];
  for (const [dx, dy, x, y] of arms) {
    for (let i = 0; i < 2; i += 1) {
      const ax = x + dx * i * 14;
      const ay = y + dy * i * 14;
      ctx.beginPath();
      ctx.moveTo(ax - dx * 14 + dy * 11, ay - dy * 14 - dx * 11);
      ctx.lineTo(ax, ay);
      ctx.lineTo(ax - dx * 14 - dy * 11, ay - dy * 14 + dx * 11);
      ctx.stroke();
    }
  }

  // 3) 상단 라벨 + 남은 예고 표시(3칸, 10f마다 하나씩) — 색으로 단계가 잰매 보이게 한다.
  ctx.globalAlpha = 0.82 + 0.13 * p;
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 15px ui-sans-serif, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('공간 압축 예고', cx, 34);
  ctx.restore();
}

/** 궤도 코어와 탄환, 공간 압축 안전 영역. */
export function drawVoidStructures(ctx: CanvasRenderingContext2D, engine: VoidEngine, tick: number): void {
  const orbit = engine.orbit.core;
  const warn = engine.orbit.warnTimer;
  if (orbit) {
    ctx.save();
    // CMD-20261222-006 P0-A: sin(tick*0.45) ≈ 4.3Hz → 0.2(≈1.91Hz) 완만한 표시
    const pulse = warn > 0 ? 0.55 + 0.45 * Math.sin(tick * 0.2) : 1;
    const glow = ctx.createRadialGradient(orbit.x, orbit.y, 4, orbit.x, orbit.y, orbit.radius * 1.6);
    glow.addColorStop(0, `rgba(14, 165, 233, ${0.3 * pulse})`);
    glow.addColorStop(1, 'rgba(2, 6, 23, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(orbit.x - orbit.radius * 1.6, orbit.y - orbit.radius * 1.6, orbit.radius * 3.2, orbit.radius * 3.2);
    ctx.strokeStyle = warn > 0 ? `rgba(103, 232, 249, ${0.35 + 0.5 * pulse})` : 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = warn > 0 ? 2.4 : 1.4;
    ctx.beginPath();
    ctx.arc(orbit.x, orbit.y, orbit.radius, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = '#04020c';
    ctx.beginPath();
    ctx.arc(orbit.x, orbit.y, 15, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(orbit.x, orbit.y, 17, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  // 궤도 파동 예고: 예고가 끝나는 프레임의 **실제 생성 좌표**를 그대로 미리 그린다.
  if (orbit && warn > 0) {
    const preview = predictOrbitWave(engine);
    if (preview) {
      const remain = warn / VOID_ORBIT_WARN_FRAMES;
      // CMD-20261222-006 P0-A: |sin(tick*0.32)| ≈ 6.1Hz 점멸을 없애고 남은 예고 시간에 따른 완만한 밝기(glow)로 바꾼다.
      // 예고 링·탄환 미리보기·남은 시간 호·라벨이 사라지지 않고 30f 동안 유지된다(그리기 전용).
      const glow = 0.72 + 0.28 * remain;
      ctx.save();
      ctx.setLineDash([5, 7]);
      ctx.strokeStyle = `rgba(103, 232, 249, ${0.5 * glow})`;
      ctx.lineWidth = 1.4;
      for (const radius of [orbit.radius, orbit.radius + 22]) {
        ctx.beginPath();
        ctx.arc(preview.core.x, preview.core.y, radius, 0, TAU);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      for (const b of preview.bullets) {
        ctx.fillStyle = `rgba(165, 243, 252, ${0.35 + 0.45 * glow})`;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r * 0.9, 0, TAU);
        ctx.fill();
      }
      // 남은 예고 시간을 코어 주변 호로 표시한다(숫자를 읽지 않아도 줄어드는 것이 보이게).
      ctx.strokeStyle = `rgba(250, 204, 21, ${0.8 * glow})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(orbit.x, orbit.y, 24, -Math.PI / 2, -Math.PI / 2 + TAU * remain);
      ctx.stroke();
      // 새 공격이 시작된다는 것을 글자로도 알린다(상시 링 그림과 구분되게).
      ctx.fillStyle = `rgba(250, 204, 21, ${0.85 * glow})`;
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('궤도 예고', orbit.x, orbit.y - 34);
      ctx.restore();
    }
  }

  // 정리된 파동의 잔상(피해 없음 — 갑자기 사라지는 시각적 혼란을 줄인다).
  if (engine.orbit.dissolve.length > 0) {
    ctx.save();
    for (const d of engine.orbit.dissolve) {
      const p = Math.max(0, d.life) / VOID_ORBIT_DISSOLVE_FRAMES;
      ctx.strokeStyle = `rgba(103, 232, 249, ${0.55 * p})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r + (1 - p) * 12, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  const z = engine.compress;
  if (z.phase === 'warn') {
    drawVoidCompressWarn(ctx, engine);
  } else if (z.phase !== 'idle') {
    const rect = voidSafeRect(engine);
    ctx.save();
    // 영역 밖을 어둡게 덮는다(판정은 0.9초 유예 후 피해).
    ctx.fillStyle = 'rgba(2, 0, 12, 0.62)';
    ctx.fillRect(0, 0, ARENA.w, rect.y);
    ctx.fillRect(0, rect.y + rect.h, ARENA.w, ARENA.h - rect.y - rect.h);
    ctx.fillRect(0, rect.y, rect.x, rect.h);
    ctx.fillRect(rect.x + rect.w, rect.y, ARENA.w - rect.x - rect.w, rect.h);

    // CMD-20261222-006 P0-A: 6f 토글(5Hz) 적색↔남색 경계 전환을 없애고, 영역 밖 유예 중에는 붉은 경계를 지속 표시한다.
    const danger = z.outTimer > 0;
    ctx.strokeStyle = danger ? 'rgba(248, 113, 113, 0.95)' : 'rgba(165, 180, 252, 0.85)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([10, 7]);
    ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
    ctx.setLineDash([]);

    // 모서리 브래킷
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.6)';
    const len = 18;
    for (const [cx, cy, sx, sy] of [
      [rect.x, rect.y, 1, 1],
      [rect.x + rect.w, rect.y, -1, 1],
      [rect.x, rect.y + rect.h, 1, -1],
      [rect.x + rect.w, rect.y + rect.h, -1, -1],
    ]) {
      ctx.beginPath();
      ctx.moveTo(cx + sx * len, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + sy * len);
      ctx.stroke();
    }

    // 유예 카운트다운
    if (z.outTimer > 0) {
      ctx.fillStyle = 'rgba(248, 113, 113, 0.85)';
      ctx.font = 'bold 14px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('영역 밖!', ARENA.w / 2, ARENA.h - 18);
    }
    ctx.restore();
  }

  void tick;
}

/** 탄환: 파동(보라 다이아), 파편(회색 삼각), 궤도(청록 원). 색수차는 적용하지 않는다(판정 가독성 우선). */
export function drawVoidBullets(ctx: CanvasRenderingContext2D, engine: VoidEngine, tick: number, rage: number): void {
  for (const b of engine.bullets) {
    const base = b.kind === 'orbital' ? '#67e8f9' : b.kind === 'shard' ? '#cbd5e1' : rage > 0.5 ? '#fda4af' : '#c4b5fd';

    ctx.save();
    ctx.shadowColor = base;
    ctx.shadowBlur = 10;
    ctx.fillStyle = base;
    if (b.kind === 'wave') {
      const angle = Math.atan2(b.vy, b.vx);
      ctx.translate(b.x, b.y);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(b.r + 3, 0);
      ctx.lineTo(-b.r, b.r * 0.85);
      ctx.lineTo(-b.r, -b.r * 0.85);
      ctx.closePath();
      ctx.fill();
    } else if (b.kind === 'shard') {
      ctx.translate(b.x, b.y);
      ctx.rotate(tick * 0.02 + b.seed);
      ctx.beginPath();
      ctx.moveTo(0, -b.r);
      ctx.lineTo(b.r, b.r);
      ctx.lineTo(-b.r, b.r);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.85)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r + 2.5, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }
}
