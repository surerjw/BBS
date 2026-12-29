/**
 * CMD-20261225-051 P3 — 보이드 공간 압축(compress) 기본형 vs 강화형 전 주기 동일 시드 비교 증거 생성.
 * 실행: PATH=/workspace/tools/node20/bin:$PATH node scripts/practiceUx2Cmd051P3.mjs
 * 결과: docs/data/practice-ux-phase2-cmd051/p3/void-compress-cycle.json
 */
import { build } from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

mkdirSync('.tmp-test', { recursive: true });
mkdirSync(join('docs', 'data', 'practice-ux-phase2-cmd051', 'p3'), { recursive: true });
await build({
  entryPoints: ['src/game/voidBoss.ts'], bundle: true, platform: 'node', format: 'esm',
  outfile: '.tmp-test/voidBossForP3.mjs', logLevel: 'error',
});
await build({
  entryPoints: ['src/game/practiceUi.ts'], bundle: true, platform: 'node', format: 'esm',
  outfile: '.tmp-test/practiceUiForP3.mjs', logLevel: 'error',
});
const vb = await import(pathToFileURL(join(process.cwd(), '.tmp-test/voidBossForP3.mjs')).href);
const ui = await import(pathToFileURL(join(process.cwd(), '.tmp-test/practiceUiForP3.mjs')).href);

function mulberry32(seed) {
  let a = seed;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function run(mods, frames) {
  Math.random = mulberry32(4242);
  const engine = vb.createVoidEngine();
  const player = { x: 240, y: 380 };
  const probe = { x: 200, y: 300 };
  const starts = [];
  const events = [];
  const samples = [];
  const digest = [];
  let totalDamage = 0;
  for (let f = 0; f < frames; f += 1) {
    if (vb.voidPatternDue(engine, 'compress')) {
      const ev = vb.startVoidPattern(engine, 'compress', 'normal', 1, player, mods);
      if (ev.includes('compressStart')) starts.push(f);
      for (const e of ev) events.push(`${f}:${e}`);
    }
    const res = vb.stepVoid(engine, 'normal', player, mods);
    for (const e of res.events) events.push(`${f}:${e}`);
    totalDamage += res.damage;
    const z = engine.compress;
    const g = vb.voidPlayerGravity(engine, probe.x, probe.y, 'normal', mods);
    digest.push(JSON.stringify({
      phase: z.phase, t: z.t, depth: Math.round(z.depth * 1e9) / 1e9,
      halfW: Math.round(z.halfW * 1e4) / 1e4, halfH: Math.round(z.halfH * 1e4) / 1e4,
      outTimer: z.outTimer, bullets: engine.bullets.length,
      gravity: [Math.round(g.x * 1e6) / 1e6, Math.round(g.y * 1e6) / 1e6], damage: res.damage,
    }));
    if ([0, 1, 29, 30, 31, 120, 221, 222, 223, 341, 342, 413, 414, 449, 450, 451, 900].includes(f) || z.phase !== (samples[samples.length - 1]?.phase)) {
      samples.push({ f, phase: z.phase, t: z.t, depth: z.depth, halfW: z.halfW, halfH: z.halfH, outTimer: z.outTimer });
    }
  }
  return { starts, events, digest: digest.join('|'), totalDamage, bulletsEnd: engine.bullets.length, finalDepth: engine.compress.depth, finalHalfW: engine.compress.halfW, samples };
}

const FRAMES = 1400;
const basic = run({}, FRAMES);
const enhanced = run({ bulletBonus: 4, speedScale: 1.06, cadenceScale: 0.88 }, FRAMES);
const cfgBasic = { bossId: 'void', pattern: 'compress', tier: 'basic' };
const cfgEnhanced = { bossId: 'void', pattern: 'compress', tier: 'enhanced' };

const out = {
  cmd: 'CMD-20261225-051', section: 'P3', at: new Date().toISOString(),
  difficulty: 'normal', stage: 1, frames: FRAMES, seed: 4242,
  mods: { basic: {}, enhanced: { bulletBonus: 4, speedScale: 1.06, cadenceScale: 0.88 } },
  result: {
    reactivationFramesBasic: basic.starts,
    reactivationFramesEnhanced: enhanced.starts,
    reactivationInterval: vb.VOID_COMPRESS_CYCLE_FRAMES,
    patternFrames: vb.VOID_COMPRESS_PATTERN_FRAMES,
    restFrames: vb.VOID_COMPRESS_REST_FRAMES,
    everyFrameDigestIdentical: basic.digest === enhanced.digest,
    eventSequenceIdentical: basic.events.join('|') === enhanced.events.join('|'),
    totalDamageBasic: basic.totalDamage,
    totalDamageEnhanced: enhanced.totalDamage,
    bulletsEndBasic: basic.bulletsEnd,
    bulletsEndEnhanced: enhanced.bulletsEnd,
    depthBasic: basic.finalDepth,
    depthEnhanced: enhanced.finalDepth,
    depthExpected: Math.round(0.38 * 1.03 * 1e9) / 1e9,
    halfWBasic: basic.finalHalfW,
    halfWEnhanced: enhanced.finalHalfW,
  },
  display: {
    basic: {
      applies: ui.practiceTierApplies(cfgBasic),
      status: ui.practiceTierStatusLabel(cfgBasic),
      intro: ui.practiceIntroText(cfgBasic),
      note: ui.practiceTierNote(cfgBasic),
    },
    enhanced: {
      applies: ui.practiceTierApplies(cfgEnhanced),
      status: ui.practiceTierStatusLabel(cfgEnhanced),
      intro: ui.practiceIntroText(cfgEnhanced),
      note: ui.practiceTierNote(cfgEnhanced),
    },
  },
  samples: basic.samples,
  sameSamplesEnhanced: basic.samples.map((s) => s.f),
};
writeFileSync(join('docs', 'data', 'practice-ux-phase2-cmd051', 'p3', 'void-compress-cycle.json'), JSON.stringify(out, null, 2));
console.log(`p3: digestIdentical=${out.result.everyFrameDigestIdentical} starts=${basic.starts} depth=${out.result.depthBasic} applies=${out.display.enhanced.applies}`);
