/**
 * CMD-20261225-043 P0/P4 — B4a 캐시 바이트 계수 결함 재현(수정 전/후) 및 기타 경계 동일성 비교.
 *
 * 대상: src/game/counterTextSpriteCache.ts
 *  - --pre-src : 수정 전 소스 파일(기준 96f96d6 블롭) — esbuild로 번들
 *  - --post-src: 수정 후 소스 파일(현재 worktree src/game/counterTextSpriteCache.ts)
 *  - --out     : 결과 JSON 경로
 *
 * 실행 예:
 *   node scripts/counterCacheByteAccountingCmd043Repro.mjs \
 *     --pre-src .tmp-cmd043/counterTextSpriteCache.pre.ts \
 *     --post-src src/game/counterTextSpriteCache.ts \
 *     --out docs/data/counter-cache-bytes-cmd043/p0/b4a-repro-pre-post.json
 *
 * P0 필수 재현 6항
 *  R1 빈 캐시에서 미저장 과대 스프라이트 복사 실패
 *  R2 기존 정상 스프라이트 보관 중 과대 스프라이트 복사 실패
 *  R3 실제 저장된 신규 스프라이트 복사 실패
 *  R4 기존 캐시 적중 항목 복사 실패
 *  R5 음수 계수가 이후 캐시 삽입·퇴출 판단에 미치는 영향
 *  R6 실제 기본 설정(8개·512 KiB)과 강제 축소 QA 상한(1,000 B) 재현 조건 구분
 *  + 기타 기존 경계(재시도 제한·실패 키 상한 32·getTransform 예외·저장 항목 복사 실패·흔들림 중 실패 키) 동일성 확인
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
const OUT = path.resolve(args.out ?? 'docs/data/counter-cache-bytes-cmd043/p0/b4a-repro-pre-post.json');
const TMP = path.resolve('.tmp-cmd043/bundles');
fs.mkdirSync(TMP, { recursive: true });
fs.mkdirSync(path.dirname(OUT), { recursive: true });

async function bundle(srcFile, tag) {
  const outfile = path.join(TMP, `${tag}.mjs`);
  await build({ entryPoints: [srcFile], bundle: true, format: 'esm', outfile, logLevel: 'silent' });
  return outfile;
}
const PRE_BUNDLE = await bundle(PRE_SRC, 'pre');
const POST_BUNDLE = await bundle(POST_SRC, 'post');
const PRE = await import(pathToFileURL(PRE_BUNDLE).href);
const POST = await import(pathToFileURL(POST_BUNDLE).href);

// ── 가짜 캔버스 세계 (CMD-040 회귀 테스트와 동일 + metricsScale 확장) ───────────
const IDENTITY = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
const CTX_PROPS = ['font', 'textAlign', 'textBaseline', 'fillStyle', 'strokeStyle', 'shadowColor', 'shadowBlur', 'globalAlpha', 'lineWidth', 'lineCap', 'lineJoin'];
const BASE_METRICS = { width: 60, actualBoundingBoxLeft: 30, actualBoundingBoxRight: 30, actualBoundingBoxAscent: 9, actualBoundingBoxDescent: 3 };

class World {
  createCanvasCalls = 0; offscreenCtxCalls = 0; offscreenDrawImageCalls = 0;
  mainDrawImageCalls = 0; mainDrawImageThrows = 0; getTransformCalls = 0; measureTextCalls = 0;
  fillTextCalls = [];
  failCreateCanvas = false; offscreenCtxMode = 'ok'; failGetTransform = false; failMainDrawImage = false; nonFiniteMetrics = false;
  metricsScale = 1;
  constructor() { this.main = makeMainCtx(this); }
  use() {
    globalThis.document = {
      createElement: (tag) => {
        if (tag !== 'canvas') throw new Error(`unexpected createElement(${tag})`);
        this.createCanvasCalls += 1;
        if (this.failCreateCanvas) throw new Error('inject: createElement canvas');
        const cv = { width: 0, height: 0, isOffscreen: true };
        cv.getContext = (type) => {
          if (type !== '2d') return null;
          this.offscreenCtxCalls += 1;
          if (this.offscreenCtxMode === 'throw') throw new Error('inject: offscreen getContext throw');
          if (this.offscreenCtxMode === 'null') return null;
          return { canvas: cv, font: '', textAlign: '', textBaseline: '', fillStyle: '', shadowColor: '', shadowBlur: 0, fillText: () => {}, drawImage: () => { this.offscreenDrawImageCalls += 1; } };
        };
        return cv;
      },
    };
  }
}

function makeMainCtx(world) {
  const state = { font: '10px sans-serif', textAlign: 'start', textBaseline: 'alphabetic', fillStyle: '#000000', strokeStyle: '#000000', shadowColor: 'rgba(0, 0, 0, 0)', shadowBlur: 0, globalAlpha: 1, lineWidth: 1, lineCap: 'butt', lineJoin: 'miter' };
  let m = { ...IDENTITY };
  const stack = [];
  const ctx = {
    canvas: { width: 480, height: 480 },
    save() { const props = {}; for (const k of CTX_PROPS) props[k] = state[k]; stack.push({ props, m: { ...m } }); },
    restore() { const top = stack.pop(); if (!top) return; for (const k of CTX_PROPS) state[k] = top.props[k]; m = top.m; },
    translate(x, y) { m = { a: m.a, b: m.b, c: m.c, d: m.d, e: m.a * x + m.c * y + m.e, f: m.b * x + m.d * y + m.f }; },
    rotate(rad) { const cos = Math.cos(rad); const sin = Math.sin(rad); m = { a: m.a * cos + m.c * sin, b: m.b * cos + m.d * sin, c: -m.a * sin + m.c * cos, d: -m.b * sin + m.d * cos, e: m.e, f: m.f }; },
    scale(sx, sy) { m = { a: m.a * sx, b: m.b * sx, c: m.c * sy, d: m.d * sy, e: m.e, f: m.f }; },
    setTransform(a, b, c, d, e, f) { m = { a, b, c, d, e, f }; },
    getTransform() { world.getTransformCalls += 1; if (world.failGetTransform) throw new Error('inject: getTransform throw'); return { ...m }; },
    measureText() {
      world.measureTextCalls += 1;
      const s = world.metricsScale;
      const metrics = { width: BASE_METRICS.width * s, actualBoundingBoxLeft: BASE_METRICS.actualBoundingBoxLeft * s, actualBoundingBoxRight: BASE_METRICS.actualBoundingBoxRight * s, actualBoundingBoxAscent: BASE_METRICS.actualBoundingBoxAscent * s, actualBoundingBoxDescent: BASE_METRICS.actualBoundingBoxDescent * s };
      if (world.nonFiniteMetrics) return { ...metrics, actualBoundingBoxLeft: Number.NaN };
      return metrics;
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
function options(over = {}) {
  return { text: '반격 타이밍', color: '#fde68a', x: 240, y: 432, font: FONT, align: 'center', shadowColor: SHADOW, shadowBlur: 6, ...over };
}
function fresh(mod) {
  const cache = mod.counterLabelTextCache;
  cache.reset();
  cache.setMaxEntries(mod.COUNTER_LABEL_CACHE_MAX_ENTRIES);
  cache.setMaxBytes(mod.COUNTER_LABEL_CACHE_MAX_BYTES);
  const world = new World(); world.use();
  return { cache, world, ctx: world.main };
}
function snap(cache, world) {
  const s = cache.stats();
  return {
    stats: { ...s },
    creates: world.createCanvasCalls,
    mainDraws: world.mainDrawImageCalls,
    drawThrows: world.mainDrawImageThrows,
    fills: world.fillTextCalls.length,
  };
}
function normStats(s) { const { transientFallbacks, ...rest } = s; return rest; }
function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

// ── P0 필수 재현 6항 (pre/post 각각 실행) ────────────────────────────────────────
const scenarios = {};

// R1 — 빈 캐시 · 시험용 상한 1,000 B · 16,192 B 과대 스프라이트 · 복사 실패
{
  const run = (mod) => {
    const w = fresh(mod);
    w.cache.setMaxBytes(1000);
    w.world.failMainDrawImage = true;
    w.cache.draw(w.ctx, options());
    const first = snap(w.cache, w.world);
    w.world.failMainDrawImage = false;
    for (let i = 0; i < 3; i += 1) w.cache.draw(w.ctx, options());
    return { first, afterRetries: snap(w.cache, w.world) };
  };
  const pre = run(PRE); const post = run(POST);
  scenarios.R1_empty_cache_oversized_copy_failure = {
    title: '빈 캐시에서 미저장 과대 스프라이트 복사 실패',
    pre, post,
    preNegativeBytes: pre.first.stats.bytes < 0,
    postNegativeBytes: post.first.stats.bytes < 0,
  };
}

// R2 — 기존 정상 스프라이트 보관 중 과대 스프라이트 복사 실패
{
  const run = (mod) => {
    const w = fresh(mod);
    // 16,192 B 정상 스프라이트 저장(기본 상한 512 KiB)
    w.cache.draw(w.ctx, options());
    const stored = snap(w.cache, w.world);
    // 시험 상한 30,000 B — 기존 항목(16,192 B)은 유지, 34,048 B 과대 스프라이트(metricsScale 2: 152×56×4)는 미저장
    w.cache.setMaxBytes(30000);
    w.world.metricsScale = 2;
    w.world.failMainDrawImage = true;
    w.cache.draw(w.ctx, options({ color: '#a5f3fc' }));
    const after = snap(w.cache, w.world);
    return { stored, after };
  };
  const pre = run(PRE); const post = run(POST);
  scenarios.R2_existing_entry_oversized_copy_failure = {
    title: '기존 정상 스프라이트 보관 중 과대 스프라이트 복사 실패',
    pre, post,
    preNegativeBytes: pre.after.stats.bytes < 0,
    postNegativeBytes: post.after.stats.bytes < 0,
    postPreservedExistingBytes: post.after.stats.bytes === post.stored.stats.bytes && post.after.stats.entries === 1,
  };
}

// R3 — 실제 저장된 신규 스프라이트 복사 실패 (기본 상한)
{
  const run = (mod) => {
    const w = fresh(mod);
    w.world.failMainDrawImage = true;
    w.cache.draw(w.ctx, options());
    const after = snap(w.cache, w.world);
    w.world.failMainDrawImage = false;
    for (let i = 0; i < 2; i += 1) w.cache.draw(w.ctx, options());
    return { after, end: snap(w.cache, w.world) };
  };
  const pre = run(PRE); const post = run(POST);
  scenarios.R3_stored_new_sprite_copy_failure = {
    title: '실제 저장된 신규 스프라이트 복사 실패',
    pre, post,
    preEqualsPost: same(pre, post),
  };
}

// R4 — 기존 캐시 적중 항목 복사 실패
{
  const run = (mod) => {
    const w = fresh(mod);
    w.cache.draw(w.ctx, options());
    const built = snap(w.cache, w.world);
    w.world.failMainDrawImage = true;
    w.cache.draw(w.ctx, options());
    const after = snap(w.cache, w.world);
    w.world.failMainDrawImage = false;
    w.cache.draw(w.ctx, options());
    return { built, after, end: snap(w.cache, w.world) };
  };
  const pre = run(PRE); const post = run(POST);
  scenarios.R4_cached_hit_copy_failure = {
    title: '기존 캐시 적중 항목 복사 실패',
    pre, post,
    preEqualsPost: same(pre, post),
  };
}

// R5 — 음수 계수가 이후 캐시 삽입·퇴출 판단에 미치는 영향
{
  const run = (mod) => {
    const w = fresh(mod);
    w.cache.setMaxBytes(30000);
    w.world.metricsScale = 2; // 34,048 B > 30,000 B → 미저장
    w.world.failMainDrawImage = true;
    w.cache.draw(w.ctx, options({ color: '#a5f3fc' })); // 복사 실패 → (수정 전) bytes = −34,048
    const afterFailure = snap(w.cache, w.world);
    w.world.metricsScale = 1;
    w.world.failMainDrawImage = false;
    w.cache.draw(w.ctx, options({ color: '#fca5a5' })); // 정상 16,192 B 삽입
    const afterOne = snap(w.cache, w.world);
    w.cache.draw(w.ctx, options({ color: '#86efac' })); // 정상 16,192 B 삽입(상한 30,000 B: 실제 합 32,384 B)
    const afterTwo = snap(w.cache, w.world);
    return { afterFailure, afterOne, afterTwo, actualStoredBytesAfterTwo: w.cache.stats().entries * 16192 };
  };
  const pre = run(PRE); const post = run(POST);
  scenarios.R5_negative_counter_affects_store_eviction = {
    title: '음수 계수가 이후 캐시 삽입·퇴출 판단에 미치는 영향',
    pre, post,
    preExceedsMaxBytesAfterTwo: pre.actualStoredBytesAfterTwo > 30000,
    postWithinMaxBytesAfterTwo: post.afterTwo.stats.bytes <= 30000 && post.afterTwo.stats.entries === 1,
  };
}

// R6 — 실제 기본 설정(8개·512 KiB)과 강제 축소 QA 상한 재현 조건 구분
{
  const run = (mod) => {
    const w = fresh(mod);
    const defaults = { maxEntries: w.cache.stats().maxEntries, maxBytes: w.cache.stats().maxBytes };
    // 기본 설정에서 정상 라벨 10키(서로 다른 색) — 16,192 B × 8 = 129,536 B ≤ 512 KiB
    const log = [];
    for (let i = 0; i < 10; i += 1) {
      w.cache.draw(w.ctx, options({ color: `rgb(${30 + i * 10}, 200, 120)` }));
      log.push(normStats(w.cache.stats()));
    }
    const normalLabelBytes = 92 * 44 * 4;
    return {
      defaults,
      normalLabelBytes,
      labelToMaxBytesPct: Number(((normalLabelBytes / defaults.maxBytes) * 100).toFixed(2)),
      oversizedThresholdAreaPx2: Math.ceil(defaults.maxBytes / 4),
      normalLabelAreaPx2: 92 * 44,
      reachableWithNormalLabelAtDefaults: normalLabelBytes > defaults.maxBytes,
      final: snap(w.cache, w.world),
      anyNegativeBytes: log.some((s) => s.bytes < 0),
      first: log[0],
    };
  };
  const pre = run(PRE); const post = run(POST);
  scenarios.R6_default_vs_forced_environment = {
    title: '실제 기본 설정(8개·512 KiB)과 강제 축소 QA 상한(1,000 B) 재현 조건 구분',
    pre, post,
    preEqualsPost: same(pre, post),
    note: '기본 8개·512 KiB에서 정상 라벨 스프라이트(16,192 B, 3.09%)는 항상 저장되어 store() 미저장 경로 자체가 성립하지 않는다. B4a는 maxBytes 1,000 B로 강제 축소하거나 단일 스프라이트 >512 KiB(픽셀 면적 131,072 px² 초과)인 시험 조건에서만 재현된다.',
  };
}

// ── 기타 기존 경계(수정 전후 동일해야 함) ──────────────────────────────────────
const boundary = {};
function runBoth(setup, steps) {
  const out = {};
  for (const [name, mod] of [['pre', PRE], ['post', POST]]) {
    const w = fresh(mod);
    setup(w, mod);
    const log = [];
    for (const step of steps) { step(w, mod); log.push(snap(w.cache, w.world)); }
    out[name] = log.map((s) => ({ ...s, stats: normStats(s.stats) }));
  }
  return { pre: out.pre, post: out.post, identical: same(out.pre, out.post) };
}
// B1 실제 실패 키 재시도 제한
boundary.B1_actual_failure_retry_limit = runBoth((w) => { w.world.failCreateCanvas = true; }, [
  (w, mod) => { for (let i = 0; i < 3; i += 1) w.cache.draw(w.ctx, options()); },
  (w, mod) => { w.world.failCreateCanvas = false; for (let i = 0; i < 2; i += 1) w.cache.draw(w.ctx, options()); },
]);
// B2 실패 키 상한 32 경계
{
  const colors = Array.from({ length: 40 }, (_, i) => `rgb(${20 + i * 5}, 60, 90)`);
  boundary.B2_failed_key_cap_boundary = runBoth((w) => { w.world.failCreateCanvas = true; }, [
    (w, mod) => { for (let i = 0; i < 40; i += 1) w.cache.draw(w.ctx, options({ color: colors[i] })); },
    (w, mod) => { w.world.failCreateCanvas = false; w.cache.draw(w.ctx, options({ color: colors[0] })); },
    (w, mod) => { w.cache.draw(w.ctx, options({ color: colors[31] })); },
    (w, mod) => { w.cache.draw(w.ctx, options({ color: colors[32] })); },
    (w, mod) => { w.cache.draw(w.ctx, options({ color: colors[39] })); },
    (w, mod) => { w.cache.draw(w.ctx, options({ color: colors[32] })); },
  ]);
}
// B3a 적중 중 getTransform 예외
boundary.B3a_getTransform_exception_on_hit = runBoth(() => {}, [
  (w, mod) => { w.cache.draw(w.ctx, options()); },
  (w, mod) => { w.world.failGetTransform = true; for (let i = 0; i < 3; i += 1) w.cache.draw(w.ctx, options()); },
  (w, mod) => { w.world.failGetTransform = false; for (let i = 0; i < 2; i += 1) w.cache.draw(w.ctx, options()); },
]);
// B3b 미스 getTransform 예외
boundary.B3b_getTransform_exception_on_miss = runBoth((w) => { w.world.failGetTransform = true; }, [
  (w, mod) => { for (let i = 0; i < 2; i += 1) w.cache.draw(w.ctx, options()); },
  (w, mod) => { w.world.failGetTransform = false; for (let i = 0; i < 2; i += 1) w.cache.draw(w.ctx, options()); },
]);
// B4b 저장된 스프라이트 drawImage 예외 (정상 계수 0)
boundary.B4b_stored_sprite_copy_failure = runBoth(() => {}, [
  (w, mod) => { w.cache.draw(w.ctx, options()); },
  (w, mod) => { w.world.failMainDrawImage = true; w.cache.draw(w.ctx, options()); },
  (w, mod) => { w.world.failMainDrawImage = false; for (let i = 0; i < 2; i += 1) w.cache.draw(w.ctx, options()); },
]);
// B5 실제 실패 키의 후속 흔들림/복귀 삭제 0
boundary.B5_failed_key_across_shake = runBoth((w) => { w.world.failCreateCanvas = true; }, [
  (w, mod) => { w.cache.draw(w.ctx, options()); },
  (w, mod) => { w.world.failCreateCanvas = false; w.ctx.translate(6, -4); for (let i = 0; i < 3; i += 1) w.cache.draw(w.ctx, options()); },
  (w, mod) => { w.ctx.setTransform(1, 0, 0, 1, 0, 0); for (let i = 0; i < 3; i += 1) w.cache.draw(w.ctx, options()); },
]);

const summary = {
  cmd: 'CMD-20261225-043 P0',
  generatedAt: new Date().toISOString(),
  preSrc: PRE_SRC,
  postSrc: POST_SRC,
  preBundle: PRE_BUNDLE,
  postBundle: POST_BUNDLE,
  p0Required: {
    R1: { preNegativeBytes: scenarios.R1_empty_cache_oversized_copy_failure.preNegativeBytes, postNegativeBytes: scenarios.R1_empty_cache_oversized_copy_failure.postNegativeBytes, preBytes: scenarios.R1_empty_cache_oversized_copy_failure.pre.first.stats.bytes, postBytes: scenarios.R1_empty_cache_oversized_copy_failure.post.first.stats.bytes },
    R2: { preNegativeBytes: scenarios.R2_existing_entry_oversized_copy_failure.preNegativeBytes, postNegativeBytes: scenarios.R2_existing_entry_oversized_copy_failure.postNegativeBytes, preBytes: scenarios.R2_existing_entry_oversized_copy_failure.pre.after.stats.bytes, postBytes: scenarios.R2_existing_entry_oversized_copy_failure.post.after.stats.bytes, postPreservedExistingBytes: scenarios.R2_existing_entry_oversized_copy_failure.postPreservedExistingBytes },
    R3_preEqualsPost: scenarios.R3_stored_new_sprite_copy_failure.preEqualsPost,
    R4_preEqualsPost: scenarios.R4_cached_hit_copy_failure.preEqualsPost,
    R5: { preBytesAfterTwo: scenarios.R5_negative_counter_affects_store_eviction.pre.afterTwo.stats.bytes, postBytesAfterTwo: scenarios.R5_negative_counter_affects_store_eviction.post.afterTwo.stats.bytes, preExceedsMaxBytesAfterTwo: scenarios.R5_negative_counter_affects_store_eviction.preExceedsMaxBytesAfterTwo, postWithinMaxBytesAfterTwo: scenarios.R5_negative_counter_affects_store_eviction.postWithinMaxBytesAfterTwo },
    R6_preEqualsPost: scenarios.R6_default_vs_forced_environment.preEqualsPost,
    R6_defaultAnyNegativeBytes: scenarios.R6_default_vs_forced_environment.post.anyNegativeBytes,
    R6_reachableWithNormalLabelAtDefaults: scenarios.R6_default_vs_forced_environment.post.reachableWithNormalLabelAtDefaults,
  },
  boundaryAllIdentical: Object.values(boundary).every((b) => b.identical),
  boundaryIds: Object.fromEntries(Object.entries(boundary).map(([k, v]) => [k, v.identical])),
  scenarios,
  boundary,
};
fs.writeFileSync(OUT, `${JSON.stringify(summary, null, 1)}\n`);
console.log('wrote', OUT);
console.log('R1 pre/post bytes:', summary.p0Required.R1.preBytes, '/', summary.p0Required.R1.postBytes);
console.log('R2 pre/post bytes:', summary.p0Required.R2.preBytes, '/', summary.p0Required.R2.postBytes, '| post preserved:', summary.p0Required.R2.postPreservedExistingBytes);
console.log('R3 identical:', summary.p0Required.R3_preEqualsPost, '| R4 identical:', summary.p0Required.R4_preEqualsPost, '| R6 identical:', summary.p0Required.R6_preEqualsPost);
console.log('R5 pre/post bytes after two inserts:', summary.p0Required.R5.preBytesAfterTwo, '/', summary.p0Required.R5.postBytesAfterTwo, '| pre exceeds max:', summary.p0Required.R5.preExceedsMaxBytesAfterTwo, '| post within:', summary.p0Required.R5.postWithinMaxBytesAfterTwo);
console.log('boundary all identical:', summary.boundaryAllIdentical, summary.boundaryIds);
