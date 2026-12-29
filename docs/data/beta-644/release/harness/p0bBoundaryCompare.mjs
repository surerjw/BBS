/**
 * CMD-20261225-041 P0-B — 실제 실패 키·메모리 상한 경계 재확인 (수정 전 F vs 후보 A 동일 입력 비교).
 * 대상: src/game/counterTextSpriteCache.ts — F = 2950c36 블롭, A = 현재(후보 A)
 * 실행: node docs/data/beta-644/release/harness/p0bBoundaryCompare.mjs --f-bundle .tmp-p0b/F.mjs --a-bundle .tmp-p0b/A.mjs \
 *         --out docs/data/beta-644/release/p0/boundary/boundary-compare.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const args = {};
for (let i = 2; i < process.argv.length; i += 1) {
  const k = process.argv[i]; if (!k.startsWith('--')) continue;
  const next = process.argv[i + 1];
  if (next === undefined || next.startsWith('--')) args[k.slice(2)] = true; else { args[k.slice(2)] = next; i += 1; }
}
const F_BUNDLE = path.resolve(args['f-bundle'] ?? '.tmp-p0b/F.mjs');
const A_BUNDLE = path.resolve(args['a-bundle'] ?? '.tmp-p0b/A.mjs');
const OUT = path.resolve(args.out ?? 'docs/data/beta-644/release/p0/boundary/boundary-compare.json');
fs.mkdirSync(path.dirname(OUT), { recursive: true });

const F = await import(pathToFileURL(F_BUNDLE).href);
const A = await import(pathToFileURL(A_BUNDLE).href);

// ── 가짜 캔버스 세계 (tests/counterTransformCacheCmd040.test.ts 와 동일) ──────────
const IDENTITY = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
const CTX_PROPS = ['font', 'textAlign', 'textBaseline', 'fillStyle', 'strokeStyle', 'shadowColor', 'shadowBlur', 'globalAlpha', 'lineWidth', 'lineCap', 'lineJoin'];
const METRICS = { width: 60, actualBoundingBoxLeft: 30, actualBoundingBoxRight: 30, actualBoundingBoxAscent: 9, actualBoundingBoxDescent: 3 };

class World {
  createCanvasCalls = 0; offscreenCtxCalls = 0; offscreenDrawImageCalls = 0;
  mainDrawImageCalls = 0; mainDrawImageThrows = 0; getTransformCalls = 0; measureTextCalls = 0;
  fillTextCalls = [];
  failCreateCanvas = false; offscreenCtxMode = 'ok'; failGetTransform = false; failMainDrawImage = false; nonFiniteMetrics = false;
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
    measureText() { world.measureTextCalls += 1; if (world.nonFiniteMetrics) return { ...METRICS, actualBoundingBoxLeft: Number.NaN }; return { ...METRICS }; },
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
const norm = (s) => { const { transientFallbacks, ...rest } = s; return rest; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function snapshot(cache, world) {
  return { stats: { ...cache.stats() }, creates: world.createCanvasCalls, mainDraws: world.mainDrawImageCalls, drawThrows: world.mainDrawImageThrows, getTransformCalls: world.getTransformCalls, fillTexts: world.fillTextCalls.length };
}

const results = {};
function scenario(id, fn) {
  const rf = fn(F); const ra = fn(A);
  const eq = same(rf.compare, ra.compare);
  results[id] = { pass: eq, equalUnlessTransient: eq, F: rf, A: ra };
}
function runBoth(setup, steps) {
  const out = {};
  for (const [name, mod] of [['F', F], ['A', A]]) {
    const w = fresh(mod);
    setup(w, mod);
    const log = [];
    for (const step of steps) {
      step(w, mod);
      log.push(snapshot(w.cache, w.world));
    }
    out[name] = { mod, w, log };
  }
  const fLog = out.F.log.map((s) => ({ ...s, stats: norm(s.stats) }));
  const aLog = out.A.log.map((s) => ({ ...s, stats: norm(s.stats) }));
  return { compare: { F: fLog, A: aLog }, F: { log: out.F.log }, A: { log: out.A.log, transientFallbacksLog: out.A.log.map((s) => s.stats.transientFallbacks) } };
}

// B1. 실제 실패로 등록된 키의 후속 재시도 제한 유지
{
  const r = runBoth((w, mod) => { w.world.failCreateCanvas = true; }, [
    (w, mod) => { for (let i = 0; i < 3; i += 1) w.cache.draw(w.ctx, options()); },
    (w, mod) => { w.world.failCreateCanvas = false; for (let i = 0; i < 2; i += 1) w.cache.draw(w.ctx, options()); },
  ]);
  results.B1_actual_failure_retry_limit = { pass: same(r.compare.F, r.compare.A), ...r };
}

// B2. 실패 키 상한 32 밖 동작 — 40개 키 실패 후 등록/미등록 경계(1·32·33·40번 키) 재시도 비교
{
  const colors = Array.from({ length: 40 }, (_, i) => `rgb(${20 + i * 5}, 60, 90)`);
  const r = runBoth((w, mod) => { w.world.failCreateCanvas = true; }, [
    (w, mod) => { for (let i = 0; i < 40; i += 1) w.cache.draw(w.ctx, options({ color: colors[i] })); },
    (w, mod) => { w.world.failCreateCanvas = false; w.cache.draw(w.ctx, options({ color: colors[0] })); },      // 1번 키: 등록됨 → 재시도 0
    (w, mod) => { w.cache.draw(w.ctx, options({ color: colors[31] })); },                                      // 32번 키: 등록됨(상한 내 마지막) → 재시도 0
    (w, mod) => { w.cache.draw(w.ctx, options({ color: colors[32] })); },                                      // 33번 키: 상한 밖 → 이번에 빌드 성공
    (w, mod) => { w.cache.draw(w.ctx, options({ color: colors[39] })); },                                      // 40번 키: 상한 밖 → 빌드 성공
    (w, mod) => { w.cache.draw(w.ctx, options({ color: colors[32] })); },                                      // 33번 키 재호출: 캐시 히트
  ]);
  results.B2_failed_key_cap_boundary = { pass: same(r.compare.F, r.compare.A), ...r };
}

// B3a. 적중 중 getTransform 예외 — 기존 캐시 보존·복구 후 재사용
{
  const r = runBoth((w, mod) => {}, [
    (w, mod) => { w.cache.draw(w.ctx, options()); },                          // 정상 빌드
    (w, mod) => { w.world.failGetTransform = true; for (let i = 0; i < 3; i += 1) w.cache.draw(w.ctx, options()); },
    (w, mod) => { w.world.failGetTransform = false; for (let i = 0; i < 2; i += 1) w.cache.draw(w.ctx, options()); },
  ]);
  results.B3a_getTransform_exception_on_hit = { pass: same(r.compare.F, r.compare.A), ...r };
}
// B3b. 미스에서 getTransform 예외(unavailable) — 실패 키 계약 동일
{
  const r = runBoth((w, mod) => { w.world.failGetTransform = true; }, [
    (w, mod) => { for (let i = 0; i < 2; i += 1) w.cache.draw(w.ctx, options()); },
    (w, mod) => { w.world.failGetTransform = false; for (let i = 0; i < 2; i += 1) w.cache.draw(w.ctx, options()); },
  ]);
  results.B3b_getTransform_exception_on_miss = { pass: same(r.compare.F, r.compare.A), ...r };
}

// B4a. 미저장 과대 스프라이트(maxBytes 초과)에서 drawImage 복사 예외 — 바이트 계수 비교
{
  const r = runBoth((w, mod) => { mod.counterLabelTextCache.setMaxBytes(1000); w.world.failMainDrawImage = true; }, [
    (w, mod) => { w.cache.draw(w.ctx, options()); },
    (w, mod) => { w.world.failMainDrawImage = false; w.cache.draw(w.ctx, options()); },
    (w, mod) => { w.world.failMainDrawImage = false; w.cache.draw(w.ctx, options({ color: '#a5f3fc' })); },
  ]);
  const aStats = r.A.log.map((s) => s.stats);
  results.B4a_oversized_unstored_sprite_drawImage_exception = {
    pass: same(r.compare.F, r.compare.A), ...r,
    observation: { bytesAfterException: aStats[0].bytes, entriesAfterException: aStats[0].entries, negativeBytes: aStats[0].bytes < 0 },
  };
}
// B4b. 정상 저장된 스프라이트 drawImage 예외 — 바이트/항목 정리 계수 비교
{
  const r = runBoth((w, mod) => {}, [
    (w, mod) => { w.cache.draw(w.ctx, options()); },
    (w, mod) => { w.world.failMainDrawImage = true; w.cache.draw(w.ctx, options()); },
    (w, mod) => { w.world.failMainDrawImage = false; for (let i = 0; i < 2; i += 1) w.cache.draw(w.ctx, options()); },
  ]);
  results.B4b_stored_sprite_drawImage_exception = { pass: same(r.compare.F, r.compare.A), ...r };
}

// B5. 실제 실패 키의 후속 변환(흔들림/복귀) — 실패 키 임의 삭제 0 (F vs A 동일해야 함)
{
  const steps = [
    (w, mod) => { w.cache.draw(w.ctx, options()); }, // 실패 등록(failCreateCanvas=true)
    (w, mod) => { w.world.failCreateCanvas = false; w.ctx.translate(6, -4); for (let i = 0; i < 3; i += 1) w.cache.draw(w.ctx, options()); },
    (w, mod) => { w.ctx.setTransform(1, 0, 0, 1, 0, 0); for (let i = 0; i < 3; i += 1) w.cache.draw(w.ctx, options()); },
  ];
  const r = runBoth((w, mod) => { w.world.failCreateCanvas = true; }, steps);
  results.B5_failed_key_across_shake = { pass: same(r.compare.F, r.compare.A), ...r };
}

// B6. 의도적 변경 확인(참고) — 정상 캐시 후 흔들림·복귀: A는 복구, F는 지속 폴백(동일 아님)
{
  const r = runBoth((w, mod) => {}, [
    (w, mod) => { w.cache.draw(w.ctx, options()); },
    (w, mod) => { w.ctx.translate(6, -4); for (let i = 0; i < 3; i += 1) w.cache.draw(w.ctx, options()); },
    (w, mod) => { w.ctx.setTransform(1, 0, 0, 1, 0, 0); for (let i = 0; i < 3; i += 1) w.cache.draw(w.ctx, options()); },
  ]);
  results.B6_intentional_fix_reference = { intentionalDifference: !same(r.compare.F, r.compare.A), ...r };
}

// B7. 최초 흔들림 후 복귀 — 의도적 변경(참고): A는 복구, F는 지속 폴백
{
  const r = runBoth((w, mod) => { w.ctx.translate(6, -4); }, [
    (w, mod) => { w.cache.draw(w.ctx, options()); },
    (w, mod) => { w.ctx.setTransform(1, 0, 0, 1, 0, 0); for (let i = 0; i < 3; i += 1) w.cache.draw(w.ctx, options()); },
  ]);
  results.B7_intentional_transient_first_reference = { intentionalDifference: !same(r.compare.F, r.compare.A), ...r };
}

// 요약
const requiredIds = ['B1_actual_failure_retry_limit', 'B2_failed_key_cap_boundary', 'B3a_getTransform_exception_on_hit', 'B3b_getTransform_exception_on_miss', 'B4a_oversized_unstored_sprite_drawImage_exception', 'B4b_stored_sprite_drawImage_exception', 'B5_failed_key_across_shake'];
const summary = {
  cmd: 'CMD-20261225-041 P0-B',
  generatedAt: new Date().toISOString(),
  fBundle: F_BUNDLE, aBundle: A_BUNDLE,
  required: requiredIds.map((id) => ({ id, pass: results[id].pass })),
  allRequiredPass: requiredIds.every((id) => results[id].pass),
  existingBaselineBoundary: results.B4a_oversized_unstored_sprite_drawImage_exception.observation.negativeBytes ? {
    id: 'B4a_oversized_unstored_sprite_drawImage_exception',
    finding: 'maxBytes 초과로 저장되지 않은 스프라이트의 drawImage 예외 시 stats.bytes가 sprite.bytes만큼 차감되어 음수가 됨',
    F_identical: results.B4a_oversized_unstored_sprite_drawImage_exception.pass,
    detail: results.B4a_oversized_unstored_sprite_drawImage_exception.A.log.map((s) => ({ bytes: s.stats.bytes, entries: s.stats.entries, failures: s.stats.failures, fallbacks: s.stats.fallbacks, builds: s.stats.builds })),
    classification: 'EXISTING_BASELINE_F_AND_A_IDENTICAL — 신규 회귀 아님(범위 밖 수정 금지, 별도 보고)',
  } : null,
  intentionalDifferences: ['B6_intentional_fix_reference', 'B7_intentional_transient_first_reference'],
  results,
};
fs.writeFileSync(OUT, `${JSON.stringify(summary, null, 1)}\n`);
console.log('wrote', OUT);
for (const id of requiredIds) console.log(`${results[id].pass ? 'PASS' : 'FAIL'} ${id}`);
console.log('B6 intentional diff:', results.B6_intentional_fix_reference.intentionalDifference, '| B7 intentional diff:', results.B7_intentional_transient_first_reference.intentionalDifference);
console.log('existing baseline boundary:', summary.existingBaselineBoundary ? 'YES' : 'no');
