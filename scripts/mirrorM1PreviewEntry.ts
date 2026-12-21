/**
 * M1 균열 형태 렌더 미리보기 진입점 (스크린숏 QA 전용, 2026-12-21).
 * 게임 엔진(`makeM1`)과 렌더러(`drawMirrorScene`·`drawMirrorWarnings`)를 그대로 불러
 * 한 프레임을 480×480 캔버스에 그린다 — 실제 전투 UI 없이 형태별 예고·판정을 확인한다.
 */
import { makeM1, type MirrorCrackForm, type MirrorProgram } from '../src/game/mirrorBoss';
import { drawMirrorScene, drawMirrorWarnings } from '../src/game/mirrorRender';

declare global {
  interface Window {
    renderM1?: (canvas: HTMLCanvasElement, form: string, variant: number, sideY: number, t: number) => void;
  }
}

window.renderM1 = (canvas, form, variant, sideY, t) => {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const unit = makeM1(0, 'hard', { x: 240, y: sideY }, 240, { form: form as MirrorCrackForm, variant });
  const program: MirrorProgram = {
    difficulty: 'hard', stage: 4, cycle: 1, delta: 24, cloneCount: 1, window: 450, warnDeadline: 360, counter: 270, units: [unit],
  };
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, 480, 480);
  drawMirrorScene(ctx, program, t, { background: true, showHazards: true, fx: true });
  const p = sideY >= 240 ? { x: 240, y: 380 } : { x: 240, y: 120 };
  ctx.beginPath();
  ctx.arc(p.x, p.y, 8, 0, Math.PI * 2);
  ctx.fillStyle = '#f43f5e';
  ctx.fill();
  drawMirrorWarnings(ctx, program, t);
};
export {};
