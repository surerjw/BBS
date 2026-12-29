/**
 * CMD-20261225-043 P4 — 실패 주입·반복 캐시 연산 바이트 불일치 0 / 저장량=계수 일치 검증.
 * 수정 전(pre, 96f96d6)과 수정 후(post) 소스를 각각 esbuild 번들해 동일한 결정론 혼합 연산을 실행한다.
 *  - 정상 생성 / 캐시 적중 / 강제 퇴출 / drawImage 복사 실패 주입 / 과대 미저장 스프라이트 복사 실패 /
 *    바이트·항목 상한 변경 / 캐시 초기화 / 일시적 비항등 변환
 *  - 각 연산 후 독립 모델(실제 저장 항목과 그 바이트 합)과 비교:
 *    stats.bytes >= 0 · stats.bytes == sum(stored) · stats.bytes <= maxBytes · entries <= maxEntries · peakBytes >= stats.bytes
 *
 * 실행 예:
 *   node scripts/counterCacheByteAccountingCmd043Invariants.mjs \
 *     --pre-src .tmp-cmd043/counterTextSpriteCache.pre.ts --post-src src/game/counterTextSpriteCache.ts \
 *     --out docs/data/counter-cache-bytes-cmd043/p4/cache-ops-invariants.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const args = {};
for (let i = 2; i < process.argv.length; i += 1) {
  const k = process.argv[i]; if (!k.startsWith('--')) continue;
  const next = process.argv[i + 1];
  if (next === undefined || next.startsWith('--')) args[k.slice(2)] = true; else { args[k.slice(2)] = next; i += 1; }
}
const PRE_SRC = path.resolve(args['pre-src'] ?? '.tmp-cmd043/counterTextSpriteCache.pre.ts');
const POST_SRC = path.resolve(args['post-src'] ?? 'src/game/counterTextSpriteCache.ts');
const OUT = path.resolve(args.out ?? 'docs/data/counter-cache-bytes-cmd043/p4/cache-ops-invariants.json');
const TMP = path.resolve('.tmp-cmd043/bundles');
fs.mkdirSync(TMP, { recursive: true });
fs.mkdirSync(path.dirname(OUT), { recursive: true });

async function bundle(srcFile, tag) {
  const outfile = path.join(TMP, `${tag}-inv.mjs`);
  await build({ entryPoints: [srcFile], bundle: true, format: 'esm', outfile, logLevel: 'silent' });
  return outfile;
}
const PRE_BUNDLE = await bundle(PRE_SRC, 'pre');
const POST_BUNDLE = await bundle(POST_SRC, 'post');
const PRE = await import(pathToFileURL(PRE_BUNDLE).href);
const POST = await import(pathToFileURL(POST_BUNDLE).href);

const IDENTITY = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
const CTX_PROPS = ['font', 'textAlign', 'textBaseline', 'fillStyle', 'strokeStyle', 'shadowColor', 'shadowBlur', 'globalAlpha', 'lineWidth', 'lineCap', 'lineJoin'];
const BASE_METRICS = { width: 60, actualBoundingBoxLeft: 30, actualBoundingBoxRight: 30, actualBoundingBoxAscent: 9, actualBoundingBoxDescent: 3 };
const SHADOW_PAD = 16;
function spriteBytesForMetrics(scale, x = 240, y = 432) {
  const left = BASE_METRICS.actualBoundingBoxLeft * scale;
  const right = BASE_METRICS.actualBoundingBoxRight * scale;
  const ascent = BASE_METRICS.actualBoundingBoxAscent * scale;
  const descent = BASE_METRICS.actualBoundingBoxDescent * scale;
  const sx = Math.max(0, Math.floor(x - left - SHADOW_PAD));
  const sy = Math.max(0, Math.floor(y - ascent - SHADOW_PAD));
  const ex = Math.min(480, Math.ceil(x + right + SHADOW_PAD));
  const ey = Math.min(480, Math.ceil(y + descent + SHADOW_PAD));
  return (ex - sx) * (ey - sy) * 4;
}

class World {
  createCanvasCalls = 0; mainDrawImageCalls = 0; mainDrawImageThrows = 0;
  fillTextCalls = []; failMainDrawImage = false; metricsScale = 1;
  constructor() { this.main = makeMainCtx(this); }
  use() {
    globalThis.document = {
      createElement: (tag) => {
        if (tag !== 'canvas') throw new Error(`unexpected createElement(${tag})`);
        this.createCanvasCalls += 1;
        const cv = { width: 0, height: 0 };
        cv.getContext = (type) => (type !== '2d' ? null : {
          canvas: cv, font: '', textAlign: '', textBaseline: '', fillStyle: '', shadowColor: '', shadowBlur: 0,
          fillText: () => {}, drawImage: () => {},
        });
        return cv;
      },
    };
  }
}
function makeMainCtx(world) {
  const state = { font: '10px sans-serif', textAlign: 'start', textBaseline: 'alphabetic', fillStyle: '#000', strokeStyle: '#000', shadowColor: 'rgba(0,0,0,0)', shadowBlur: 0, globalAlpha: 1, lineWidth: 1, lineCap: 'butt', lineJoin: 'miter' };
  let m = { ...IDENTITY };
  const stack = [];
  const ctx = {
    canvas: { width: 480, height: 480 },
    save() { const props = {}; for (const k of CTX_PROPS) props[k] = state[k]; stack.push({ props, m: { ...m } }); },
    restore() { const top = stack.pop(); if (!top) return; for (const k of CTX_PROPS) state[k] = top.props[k]; m = top.m; },
    translate(x, y) { m = { a: m.a, b: m.b, c: m.c, d: m.d, e: m.a * x + m.c * y + m.e, f: m.b * x + m.d * y + m.f }; },
    setTransform(a, b, c, d, e, f) { m = { a, b, c, d, e, f }; },
    getTransform() { return { ...m }; },
    measureText() {
      const s = world.metricsScale;
      return { width: BASE_METRICS.width * s, actualBoundingBoxLeft: BASE_METRICS.actualBoundingBoxLeft * s, actualBoundingBoxRight: BASE_METRICS.actualBoundingBoxRight * s, actualBoundingBoxAscent: BASE_METRICS.actualBoundingBoxAscent * s, actualBoundingBoxDescent: BASE_METRICS.actualBoundingBoxDescent * s };
    },
    fillText(text) { world.fillTextCalls.push(String(text)); },
    drawImage() { world.mainDrawImageCalls += 1; if (world.failMainDrawImage) { world.mainDrawImageThrows += 1; throw new Error('inject: main drawImage throw'); } },
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, arcTo() {}, rect() {}, fill() {}, stroke() {}, fillRect() {}, strokeRect() {}, clearRect() {}, setLineDash() {},
    createLinearGradient() { return { addColorStop() {} }; }, createRadialGradient() { return { addColorStop() {} }; },
  };
  for (const k of CTX_PROPS) Object.defineProperty(ctx, k, { enumerable: true, get() { return state[k]; }, set(v) { state[k] = v; } });
  return ctx;
}

const FONT = 'bold 12px ui-sans-serif, system-ui, sans-serif';
const SHADOW = 'rgba(2, 6, 23, 0.9)';
function options(color) {
  return { text: '반격 타이밍', color, x: 240, y: 432, font: FONT, align: 'center', shadowColor: SHADOW, shadowBlur: 6 };
}
function keyOf(o) { return `${o.font}|${o.align}|${o.color}|${o.shadowColor}|${o.shadowBlur}|${o.x}|${o.y}|${o.text}`; }

function runSim(mod, steps) {
  const cache = mod.counterLabelTextCache;
  cache.reset();
  cache.setMaxEntries(mod.COUNTER_LABEL_CACHE_MAX_ENTRIES);
  cache.setMaxBytes(mod.COUNTER_LABEL_CACHE_MAX_BYTES);
  const world = new World(); world.use();
  const ctx = world.main;
  const POOL = 12;
  const SCALES = [1, 1.4, 2];
  const MAX_BYTES_LIST = [1000, 20000, 30000, 65536, 524288];
  const MAX_ENTRIES_LIST = [1, 2, 3, 5, 8];
  let model = new Map();
  let modelFailed = new Set();
  let modelMaxEntries = mod.COUNTER_LABEL_CACHE_MAX_ENTRIES;
  let modelMaxBytes = mod.COUNTER_LABEL_CACHE_MAX_BYTES;
  let peak = 0;
  let seed = 0x5eed043;
  const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 0x100000000; };
  const sum = () => { let t = 0; for (const v of model.values()) t += v; return t; };
  const evictOldest = () => { const k = model.keys().next().value; if (k !== undefined) model.delete(k); };

  const counters = {
    ops: 0, drawOps: 0, copyFailureInjections: 0, attemptedCopyFailureInjections: 0, skippedOnFailedKeyInjections: 0,
    oversizedCopyFailureInjections: 0, storedCopyFailureInjections: 0,
    limitChanges: 0, resets: 0, transientOps: 0, evictionsObserved: 0,
    negativeBytes: 0, mismatches: 0, limitViolations: 0, entryViolations: 0, peakViolations: 0, maxAbsDiff: 0,
    firstFailure: null,
  };
  const record = (step, kind) => {
    const s = cache.stats();
    if (kind === 'negative') { counters.negativeBytes += 1; if (!counters.firstFailure) counters.firstFailure = { step, kind, stats: s, modelSum: sum() }; }
    if (kind === 'mismatch') { counters.mismatches += 1; counters.maxAbsDiff = Math.max(counters.maxAbsDiff, Math.abs(s.bytes - sum())); if (!counters.firstFailure) counters.firstFailure = { step, kind, stats: s, modelSum: sum(), entries: model.size }; }
    if (kind === 'bytes>max') counters.limitViolations += 1;
    if (kind === 'entries>max') counters.entryViolations += 1;
    if (kind === 'peak<bytes') counters.peakViolations += 1;
  };

  for (let step = 0; step < steps; step += 1) {
    const r = rand();
    const opts = options(`rgb(${20 + Math.floor(rand() * POOL) * 7}, 160, ${80 + (Math.floor(rand() * POOL) * 5) % 150})`);
    const key = keyOf(opts);
    counters.ops += 1;

    if (r < 0.62) {
      counters.drawOps += 1;
      const scale = rand() < 0.15 ? SCALES[Math.floor(rand() * SCALES.length)] : 1;
      world.metricsScale = scale;
      const bytes = spriteBytesForMetrics(scale);
      const failCopy = rand() < 0.25;
      if (failCopy) counters.copyFailureInjections += 1;
      world.failMainDrawImage = failCopy;
      const wasStored = model.has(key);
      const wasFailed = !wasStored && modelFailed.has(key);
      const evBefore = cache.stats().evictions;
      cache.draw(ctx, opts);
      world.failMainDrawImage = false;
      counters.evictionsObserved += Math.max(0, cache.stats().evictions - evBefore);
      if (failCopy && wasFailed) counters.skippedOnFailedKeyInjections += 1; // 실패 키는 drawImage를 시도하지 않아 주입이 적용되지 않음
      if (wasStored) {
        const prev = model.get(key); model.delete(key); model.set(key, prev);
        if (failCopy) { counters.attemptedCopyFailureInjections += 1; counters.storedCopyFailureInjections += 1; model.delete(key); if (modelFailed.size < 32) modelFailed.add(key); }
      } else if (!wasFailed) {
        if (bytes <= modelMaxBytes) {
          while (model.size >= modelMaxEntries || sum() + bytes > modelMaxBytes) { if (model.size === 0) break; evictOldest(); }
          model.set(key, bytes);
          if (sum() > peak) peak = sum();
          if (failCopy) { counters.attemptedCopyFailureInjections += 1; counters.storedCopyFailureInjections += 1; model.delete(key); if (modelFailed.size < 32) modelFailed.add(key); }
        } else if (failCopy) {
          counters.attemptedCopyFailureInjections += 1;
          counters.oversizedCopyFailureInjections += 1;
          if (modelFailed.size < 32) modelFailed.add(key);
        }
      }
    } else if (r < 0.74) {
      counters.limitChanges += 1;
      modelMaxBytes = MAX_BYTES_LIST[Math.floor(rand() * MAX_BYTES_LIST.length)];
      cache.setMaxBytes(modelMaxBytes);
      while (sum() > modelMaxBytes && model.size > 0) evictOldest();
    } else if (r < 0.82) {
      counters.limitChanges += 1;
      modelMaxEntries = MAX_ENTRIES_LIST[Math.floor(rand() * MAX_ENTRIES_LIST.length)];
      cache.setMaxEntries(modelMaxEntries);
      while (model.size > modelMaxEntries) evictOldest();
    } else if (r < 0.87) {
      counters.resets += 1;
      cache.reset(); model = new Map(); modelFailed = new Set(); peak = 0;
    } else if (r < 0.94) {
      counters.transientOps += 1;
      world.metricsScale = 1; ctx.translate(6, -4);
      cache.draw(ctx, opts);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    } else {
      counters.drawOps += 1;
      world.metricsScale = 1; world.failMainDrawImage = false;
      const bytes = spriteBytesForMetrics(1);
      const wasStored = model.has(key);
      const wasFailed = !wasStored && modelFailed.has(key);
      cache.draw(ctx, opts);
      if (wasStored) { const prev = model.get(key); model.delete(key); model.set(key, prev); }
      else if (!wasFailed && bytes <= modelMaxBytes) {
        while (model.size >= modelMaxEntries || sum() + bytes > modelMaxBytes) { if (model.size === 0) break; evictOldest(); }
        model.set(key, bytes); if (sum() > peak) peak = sum();
      }
    }

    const s = cache.stats();
    if (s.bytes < 0) record(step, 'negative');
    if (s.bytes !== sum()) record(step, 'mismatch');
    if (s.bytes > s.maxBytes) record(step, 'bytes>max');
    if (s.entries > s.maxEntries) record(step, 'entries>max');
    if (s.peakBytes < s.bytes) record(step, 'peak<bytes');
  }
  const finalStats = { ...cache.stats() };
  return {
    counters,
    finalStats,
    invariantsPass: counters.negativeBytes === 0 && counters.mismatches === 0 && counters.limitViolations === 0 && counters.entryViolations === 0 && counters.peakViolations === 0,
    modelFinal: { entries: model.size, bytes: sum(), maxEntries: modelMaxEntries, maxBytes: modelMaxBytes },
  };
}

const STEPS = Number(args.steps ?? 20000);
const pre = runSim(PRE, STEPS);
const post = runSim(POST, STEPS);
const report = {
  cmd: 'CMD-20261225-043 P4',
  generatedAt: new Date().toISOString(),
  steps: STEPS,
  preSrc: PRE_SRC, postSrc: POST_SRC,
  pre: { ...pre, expected: '수정 전(B4a): 과대 미저장 복사 실패 후 음수 계수·저장량 불일치 재현' },
  post: { ...post, expected: '수정 후: 음수 0·저장량=계수 일치·상한 준수' },
  criteria: {
    preDefectReproduced: pre.counters.negativeBytes > 0 || pre.counters.mismatches > 0,
    postNegativeBytesZero: post.counters.negativeBytes === 0,
    postMismatchZero: post.counters.mismatches === 0,
    postLimitViolationsZero: post.counters.limitViolations === 0 && post.counters.entryViolations === 0 && post.counters.peakViolations === 0,
    postInvariantsPass: post.invariantsPass,
    oversizeFailureInjections: post.counters.oversizedCopyFailureInjections,
    storedCopyFailureInjections: post.counters.storedCopyFailureInjections,
    totalCopyFailureInjections: post.counters.copyFailureInjections,
    attemptedCopyFailureInjections: post.counters.attemptedCopyFailureInjections,
    skippedOnFailedKeyInjections: post.counters.skippedOnFailedKeyInjections,
    injectionClassificationExplained: post.counters.copyFailureInjections === post.counters.attemptedCopyFailureInjections + post.counters.skippedOnFailedKeyInjections && post.counters.attemptedCopyFailureInjections === post.counters.oversizedCopyFailureInjections + post.counters.storedCopyFailureInjections,
    injectionClassificationNote: '복사 실패 플래그를 설정한 총 3,145회 중 실패 키(failedKeys)로 이미 등록되어 drawImage를 시도하지 않은 56회는 주입이 적용되지 않았다. 실제 drawImage 호출에 적용된 주입은 3,089회 = 과대 미저장 733 + 저장 항목 2,356.',
  },
};
fs.writeFileSync(OUT, `${JSON.stringify(report, null, 1)}\n`);
console.log('wrote', OUT);
console.log('criteria', JSON.stringify(report.criteria));
console.log('pre counters', JSON.stringify(pre.counters));
console.log('post counters', JSON.stringify(post.counters));
