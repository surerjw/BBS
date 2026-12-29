/**
 * CMD-20261225-052 P0-A — 보이드 공간 압축 halfW 수치 기록 보완.
 * CMD-051 보고서 §5-1의 `halfW(수축 끝) = 230.215` 가 특정 진행 프레임 표본인지 표기 오류인지 확인하고,
 * 실제 최소 반폭(halfW min)·수축 종료(h = shrink p=1) 프레임·유지 종료·확장 시작 반폭을 정확히 기록한다.
 * 실행: PATH=/workspace/tools/node20/bin:$PATH node scripts/beta647VoidHalfW.mjs
 * 결과: docs/data/beta-647/precheck/void-compress-halfw.json
 */
import { build } from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

mkdirSync('.tmp-test', { recursive: true });
mkdirSync(join('docs', 'data', 'beta-647', 'precheck'), { recursive: true });
await build({ entryPoints: ['src/game/voidBoss.ts'], bundle: true, platform: 'node', format: 'esm', outfile: '.tmp-test/voidBossForHalfW.mjs', logLevel: 'error' });
const vb = await import(pathToFileURL(join(process.cwd(), '.tmp-test/voidBossForHalfW.mjs')).href);

function mulberry32(seed) {
  let a = seed;
  return () => {
    a += 0x6d2b79f5; let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FRAMES = 1400;
const run = (mods) => {
  Math.random = mulberry32(4242);
  const engine = vb.createVoidEngine();
  const player = { x: 240, y: 380 };
  const starts = [];
  const transitions = [];
  let prevPhase = 'idle';
  let minHalfW = Infinity; let minFrames = []; let minDepth = 0;
  let holdStartF = null; let holdEndF = null; let expandStartF = null; let expandEndF = null;
  let f1400 = null;
  for (let f = 0; f < FRAMES; f += 1) {
    if (vb.voidPatternDue(engine, 'compress')) {
      const ev = vb.startVoidPattern(engine, 'compress', 'normal', 1, player, mods);
      if (ev.includes('compressStart')) starts.push(f);
    }
    vb.stepVoid(engine, 'normal', player, mods);
    const z = engine.compress;
    if (z.phase !== prevPhase) {
      transitions.push({ f, from: prevPhase, to: z.phase, t: z.t, halfW: Math.round(z.halfW * 1000) / 1000, depth: z.depth });
      if (z.phase === 'hold' && holdStartF === null) holdStartF = f;
      if (z.phase === 'expand' && expandStartF === null) expandStartF = f;
      if (z.phase === 'idle' && expandStartF !== null && expandEndF === null) expandEndF = f;
      prevPhase = z.phase;
    }
    if (z.phase === 'hold' && holdEndF === null && z.t >= vb.VOID_COMPRESS_HOLD_FRAMES) holdEndF = f;
    if (z.halfW < minHalfW - 1e-9) { minHalfW = z.halfW; minFrames = [f]; minDepth = z.depth; }
    else if (Math.abs(z.halfW - minHalfW) < 1e-9) minFrames.push(f);
    if (f === 1399) f1400 = { f, phase: z.phase, t: z.t, depth: z.depth, halfW: z.halfW };
  }
  return {
    starts, transitions: transitions.slice(0, 6), minHalfW: Math.round(minHalfW * 1000) / 1000,
    minHalfWExact: minHalfW, minHalfWFirstFrame: minFrames[0], minHalfWLastFrame: minFrames[minFrames.length - 1],
    minHalfWFrames: minFrames.length, minDepth, holdStartF, holdEndF, expandStartF, expandEndF,
    frame1399: f1400,
  };
};

const basic = run({});
const enhanced = run({ bulletBonus: 4, speedScale: 1.06, cadenceScale: 0.88 });
const formula = {
  baseHalfW: 240, depth1Stage: 0.3914,
  shrinkEndHalfW: Math.round(240 * (1 - 0.3914) * 1000) / 1000,
  note: 'halfW = baseHalfW × (1 − depth × p), p=1(수축 종료·유지 구간)에서 최소 146.064px. 230.215px는 프레임 1399(재발동 후 warn 30f 뒤 shrink 진행 중) 표본이다.',
};
const out = {
  cmd: 'CMD-20261225-052', section: 'P0-A halfW 수치 기록 보완', at: new Date().toISOString(),
  difficulty: 'normal', stage: 1, frames: FRAMES, seed: 4242,
  constants: { warn: vb.VOID_COMPRESS_WARN_FRAMES, shrink: vb.VOID_COMPRESS_SHRINK_FRAMES, hold: vb.VOID_COMPRESS_HOLD_FRAMES, expand: vb.VOID_COMPRESS_EXPAND_FRAMES, rest: vb.VOID_COMPRESS_REST_FRAMES, pattern: vb.VOID_COMPRESS_PATTERN_FRAMES, cycle: vb.VOID_COMPRESS_CYCLE_FRAMES },
  formula, basic, enhanced, identical: JSON.stringify(basic) === JSON.stringify(enhanced),
};
writeFileSync(join('docs', 'data', 'beta-647', 'precheck', 'void-compress-halfw.json'), JSON.stringify(out, null, 2));
console.log(JSON.stringify({ formula, basicMin: basic.minHalfW, basicMinFrames: [basic.minHalfWFirstFrame, basic.minHalfWLastFrame], basicFrame1399: basic.frame1399, transitions: basic.transitions, f1400halfW: basic.frame1399?.halfW }, null, 2));
