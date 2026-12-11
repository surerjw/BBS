/**
 * 4번째 파동 정리 잔상(12f)의 **실제 브라우저 렌더** 확인용 하네스 (CMD-20261212-027).
 *
 * 게임 코드·게임 화면에는 아무것도 추가하지 않는다. `src/game/voidBoss.ts`(엔진)와
 * `src/game/voidRender.ts`(실제 렌더러)를 브라우저 캔버스에서 직접 돌려, 배포본과 같은
 * 그리기 코드가 잔상을 그리는지 픽셀로 확인한다. `VoidBattle.tsx`의 draw 순서만 그대로 따른다.
 */
import { ARENA } from '../src/game/types';
import { createVoidEngine, startVoidPattern, stepVoid, voidPatternDue, type VoidEngine, type VoidMods } from '../src/game/voidBoss';
import {
  drawVoidArena,
  drawVoidBullets,
  drawVoidChromatic,
  drawVoidCollapse,
  drawVoidCore,
  drawVoidField,
  drawVoidStructures,
} from '../src/game/voidRender';

const PLAYER = { x: ARENA.w / 2, y: ARENA.h - 84 };
const MODS: VoidMods = { bulletBonus: 4, cadenceScale: 0.92 };

let engine: VoidEngine;
let tick = 0;
let cleanupTick: number | null = null;

/** 결정적 난수(코어 시작 위치만 난수를 쓴다). */
function seedRandom(seed: number): void {
  let s = seed >>> 0;
  Math.random = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function setup(seed = 7): void {
  seedRandom(seed);
  engine = createVoidEngine();
  tick = 0;
  cleanupTick = null;
  startVoidPattern(engine, 'orbit', 'impossible', 4, PLAYER, MODS);
}

/** 컴포넌트와 같은 순서(패턴 재발동 판정 → stepVoid). */
function stepOnce(): void {
  tick += 1;
  if (voidPatternDue(engine, 'orbit')) startVoidPattern(engine, 'orbit', 'impossible', 4, PLAYER, MODS);
  const beforeDissolve = engine.orbit.dissolve.length;
  stepVoid(engine, 'impossible', PLAYER, MODS);
  if (cleanupTick === null && engine.orbit.dissolve.length > beforeDissolve) cleanupTick = tick;
}

function draw(withDissolve = true): void {
  const canvas = document.getElementById('c') as HTMLCanvasElement;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, ARENA.w, ARENA.h);
  const saved = engine.orbit.dissolve;
  if (!withDissolve) engine.orbit.dissolve = [];
  const core = engine.core;
  drawVoidArena(ctx, tick, core);
  drawVoidField(ctx, engine, tick, 0.8);
  drawVoidCollapse(ctx, engine, tick);
  drawVoidCore(ctx, core.x, core.y, tick, 0, 0, engine.collapse.phase === 'charge' ? engine.collapse.charge : 0);
  drawVoidChromatic(ctx, core.x, core.y, tick);
  drawVoidStructures(ctx, engine, tick);
  drawVoidBullets(ctx, engine, tick, 0);
  engine.orbit.dissolve = saved;
}

interface DiffResult {
  diffPixels: number;
  maxDelta: number;
  dissolveLife: number;
  dissolveCount: number;
  orbital: number;
  released: number;
  activeWaves: number;
  tick: number;
}

/** 잔상을 포함/제외해 두 번 그린 뒤 픽셀 차이를 센다(잔상이 실제로 화면에 그려지는지). */
function diffFrame(): DiffResult {
  const canvas = document.getElementById('c') as HTMLCanvasElement;
  const ctx = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
  draw(true);
  const withImage = ctx.getImageData(0, 0, ARENA.w, ARENA.h).data;
  draw(false);
  const withoutImage = ctx.getImageData(0, 0, ARENA.w, ARENA.h).data;
  let diffPixels = 0;
  let maxDelta = 0;
  for (let i = 0; i < withImage.length; i += 4) {
    const d = Math.abs(withImage[i] - withoutImage[i]) + Math.abs(withImage[i + 1] - withoutImage[i + 1]) + Math.abs(withImage[i + 2] - withoutImage[i + 2]);
    if (d > 0) {
      diffPixels += 1;
      if (d > maxDelta) maxDelta = d;
    }
  }
  let orbital = 0;
  let released = 0;
  for (const b of engine.bullets) {
    if (b.orbit) orbital += 1;
    else if (b.kind !== 'shard') released += 1;
  }
  return {
    diffPixels,
    maxDelta,
    dissolveLife: engine.orbit.dissolve.length ? Math.max(...engine.orbit.dissolve.map((d) => d.life)) : 0,
    dissolveCount: engine.orbit.dissolve.length,
    orbital,
    released,
    activeWaves: engine.orbit.activeWaves.length,
    tick,
  };
}

(window as unknown as { __void: unknown }).__void = {
  setup: (seed?: number) => {
    setup(seed);
    draw(true);
    return { tick, activeWaves: engine.orbit.activeWaves.length };
  },
  step: (n: number) => {
    for (let i = 0; i < n; i++) stepOnce();
    draw(true);
    return { tick, cleanupTick, activeWaves: engine.orbit.activeWaves.length, dissolve: engine.orbit.dissolve.length };
  },
  /** 정리 프레임까지 진행한다(4번째 파동 생성 프레임). */
  runToCleanup: (limit = 900) => {
    while (cleanupTick === null && tick < limit) stepOnce();
    draw(true);
    return { tick, cleanupTick, activeWaves: engine.orbit.activeWaves.length, dissolve: engine.orbit.dissolve.length };
  },
  diff: () => diffFrame(),
  render: () => {
    draw(true);
    return { tick };
  },
};
