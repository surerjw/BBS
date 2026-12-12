/**
 * Void 차지 링 페이드 하네스 (테스트 전용, 게임 번들 미포함).
 *
 * 목적: GPT 검수 요구 — "페이드 시작·중간·종료 스크린숏"을 실제 렌더 함수로 분리 렌더해 남긴다.
 * 실제 `createVoidEngine`·`startVoidPattern`·`stepVoid`·`snapshotVoidCollapseCharge`와
 * `drawVoidCollapse`·`drawVoidCollapseFade`를 그대로 쓴다. 게임 상태·기록·업적은 건드리지 않는다.
 */
import { ARENA } from '../src/game/types';
import {
  VOID_COLLAPSE_FADE_FRAMES,
  createVoidEngine,
  snapshotVoidCollapseCharge,
  startVoidPattern,
  stepVoid,
} from '../src/game/voidBoss';
import { drawVoidCollapse, drawVoidCollapseFade } from '../src/game/voidRender';

const SIZE = 300;
const PLAYER = { x: ARENA.w / 2, y: ARENA.h / 2 };

/** 차지가 거의 끝난(링이 닫힌) 엔진을 만든다 — 폭주 구간 경계와 같은 상태. */
function chargedEngine(frames: number) {
  const engine = createVoidEngine();
  startVoidPattern(engine, 'collapse', 'impossible', 1, PLAYER, {});
  for (let i = 0; i < frames; i += 1) stepVoid(engine, 'impossible', PLAYER, {});
  return engine;
}

function panel(title: string, draw: (ctx: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const figure = document.createElement('figure');
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  canvas.dataset.title = title;
  const caption = document.createElement('figcaption');
  caption.textContent = title;
  figure.append(canvas, caption);
  document.getElementById('panels')!.append(figure);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#05030f';
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.save();
  const scale = SIZE / ARENA.w;
  ctx.scale(scale, scale);
  ctx.translate(-(PLAYER.x - ARENA.w / 2), -(PLAYER.y - ARENA.h / 2));
  draw(ctx);
  ctx.restore();
  return canvas;
}

const engine = chargedEngine(113); // 차지 113/120 — 경계 직전(링 99% 닫힘)
const snap = snapshotVoidCollapseCharge(engine)!;

const panels: { key: string; canvas: HTMLCanvasElement }[] = [
  {
    key: 'charge',
    canvas: panel('charge (페이드 전, 실제 엔진 차지 링)', (ctx) => drawVoidCollapse(ctx, engine, 40)),
  },
  {
    key: 'fade-start',
    canvas: panel(`fade start (timer ${VOID_COLLAPSE_FADE_FRAMES}/12 = α 1.00)`, (ctx) =>
      drawVoidCollapseFade(ctx, { ...snap, timer: VOID_COLLAPSE_FADE_FRAMES }, 40)),
  },
  {
    key: 'fade-mid',
    canvas: panel('fade mid (timer 6/12 = α 0.50)', (ctx) => drawVoidCollapseFade(ctx, { ...snap, timer: 6 }, 40)),
  },
  {
    key: 'fade-late',
    canvas: panel('fade late (timer 2/12 = α 0.17)', (ctx) => drawVoidCollapseFade(ctx, { ...snap, timer: 2 }, 40)),
  },
  {
    key: 'fade-end',
    canvas: panel('fade end (timer 0/12 = α 0 — 아무것도 그리지 않음)', (ctx) =>
      drawVoidCollapseFade(ctx, { ...snap, timer: 0 }, 40)),
  },
];

// 패널 key를 QA 스크립트가 읽을 수 있게 남긴다.
for (const item of panels) item.canvas.dataset.key = item.key;

document.body.dataset.ready = '1';
document.body.dataset.frames = String(panels.length);
