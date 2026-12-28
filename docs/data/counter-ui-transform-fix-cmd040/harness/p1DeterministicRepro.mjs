/**
 * CMD-20261225-039 P1 — 반격 라벨 텍스트 스프라이트 캐시 '일시적 비항등 변환 → 실패 키 등록' 결정론적 재현 12시나리오.
 * 로컬 QA 하네스 전용(제품 코드 무수정). 실제 `src/game/counter.ts` + `counterTextSpriteCache.ts`를 esbuild로 번들해
 * 기준선(`/workspace/_cmd012_base` 순수 fillText) 과 같은 조건으로 비교한다.
 *
 * 기록: 시나리오별 cache stats(builds/hits/misses/failures/fallbacks/entries/bytes/evictions) ·
 *       호출별 분류(비항등 변환 중 폴백 vs 항등 복귀 후 실패 키 때문에 지속된 폴백 vs 스프라이트 적중 vs 빌드).
 *
 * 실행:
 *   node docs/data/counter-ui-transform-cmd039/harness/p1DeterministicRepro.mjs \
 *     --cand-dir /workspace/BBS_counter_transform_cmd039 --base-dir /workspace/_cmd012_base \
 *     --out docs/data/counter-ui-transform-cmd039/p1-reproduction/p1-scenarios.json
 */
import { chromium } from 'playwright';
import { build } from 'esbuild';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const args = {};
for (let i = 2; i < process.argv.length; i += 1) {
  const k = process.argv[i]; if (!k.startsWith('--')) continue;
  const next = process.argv[i + 1];
  if (next === undefined || next.startsWith('--')) args[k.slice(2)] = true; else { args[k.slice(2)] = next; i += 1; }
}
const CAND = path.resolve(args['cand-dir'] ?? '.');
const BASE = path.resolve(args['base-dir'] ?? '/workspace/_cmd012_base');
const OUT = path.resolve(args.out ?? 'docs/data/counter-ui-transform-cmd039/p1-reproduction/p1-scenarios.json');
const OUT_DIR = path.dirname(OUT);
fs.mkdirSync(OUT_DIR, { recursive: true });

async function bundle(srcDir, globalName, tag, includeCaches) {
  const outfile = path.join(OUT_DIR, `.p1-${tag}.js`);
  const srcs = [
    `export { drawCounterTiming, isPerfectTiming, counterProgress, PERFECT_FROM, PERFECT_TO, COUNTER_WINDOW } from './src/game/counter.ts';`,
    ...(includeCaches ? [`export { counterLabelTextCache, counterTimeTextCache } from './src/game/counterTextSpriteCache.ts';`] : []),
  ];
  await build({ stdin: { contents: srcs.join('\n'), resolveDir: srcDir, loader: 'ts' }, bundle: true, format: 'iife', globalName, outfile, logLevel: 'silent' });
  return outfile;
}
const candBundle = await bundle(CAND, 'Cand', 'cand', true);
const baseBundle = await bundle(BASE, 'Base', 'base', false);

const qaServer = http.createServer((req, res) => {
  const u = (req.url ?? '/').split('?')[0];
  if (u === '/' || u === '/index.html') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end('<!doctype html><html><body></body></html>'); return; }
  const f = path.join(OUT_DIR, path.basename(decodeURIComponent(u)));
  if (!fs.existsSync(f)) { res.writeHead(404); res.end('nf'); return; }
  res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
  res.end(fs.readFileSync(f));
});
await new Promise((r) => qaServer.listen(0, '127.0.0.1', r));
const qaUrl = `http://127.0.0.1:${qaServer.address().port}/`;

const PRELUDE = () => {
  const W = 480;
  const ACCENTS = [
    { name: 'chrono', line: 'rgba(251, 191, 36, 0.9)', perfect: '#fef08a', label: '#fde68a', target: { x: 240, y: 108, radius: 52 } },
    { name: 'gearknight', line: 'rgba(148, 163, 184, 0.95)', perfect: '#67e8f9', label: '#a5f3fc', target: { x: 240, y: 120, radius: 64 } },
    { name: 'void', line: 'rgba(148, 163, 184, 0.95)', perfect: '#c4b5fd', label: '#ddd6fe', target: { x: 240, y: 130, radius: 64 } },
    { name: 'mirror', line: 'rgba(148, 163, 184, 0.95)', perfect: '#5eead4', label: '#ccfbf1', target: { x: 240, y: 120, radius: 62 } },
  ];
  window.__ev = [];
  window.__evMax = 20000;
  const LABELS = new Set(['반격 타이밍', '지금이다!']);
  const proto = CanvasRenderingContext2D.prototype;
  if (!proto.__qaHooked) {
    proto.__qaHooked = true;
    const origFillText = proto.fillText;
    const origDrawImage = proto.drawImage;
    const origMeasure = proto.measureText;
    proto.fillText = function (text, x, y, ...rest) {
      if (LABELS.has(text) && window.__ev.length < window.__evMax) {
        const cv = this.canvas;
        const connected = !!cv && cv.isConnected;
        window.__ev.push({ kind: connected ? 'label-fillText' : (cv && cv.width === W && cv.height === W ? 'build-fillText' : 'other-fillText'), text, connected, cw: cv?.width, ch: cv?.height });
      }
      return origFillText.call(this, text, x, y, ...rest);
    };
    proto.drawImage = function (src, ...rest) {
      if (src && src.tagName === 'CANVAS' && !src.isConnected && this.canvas && this.canvas.isConnected && src.height === 44 && src.width >= 60 && src.width <= 140 && window.__ev.length < window.__evMax) {
        window.__ev.push({ kind: 'label-sprite', w: src.width, h: src.height });
      }
      return origDrawImage.call(this, src, ...rest);
    };
    proto.measureText = function (text, ...rest) {
      if (LABELS.has(text) && this.canvas && this.canvas.isConnected && window.__ev.length < window.__evMax) {
        window.__ev.push({ kind: 'build-measure', text });
      }
      return origMeasure.call(this, text, ...rest);
    };
  }
  const identity = (ctx) => {
    try {
      const m = ctx.getTransform();
      return Math.abs(m.a - 1) < 1e-6 && Math.abs(m.b) < 1e-6 && Math.abs(m.c) < 1e-6 && Math.abs(m.d - 1) < 1e-6 && Math.abs(m.e) < 1e-6 && Math.abs(m.f) < 1e-6;
    } catch { return null; }
  };
  const delta = (a, b) => Object.fromEntries(['builds', 'hits', 'misses', 'failures', 'fallbacks', 'evictions', 'entries', 'bytes'].map((k) => [k, (b[k] ?? 0) - (a[k] ?? 0)]));
  window.__qa = {
    ACCENTS,
    make(extra) { const cv = document.createElement('canvas'); cv.width = W; cv.height = W; document.body.appendChild(cv); const ctx = cv.getContext('2d', { willReadFrequently: true, ...(extra ?? {}) }); return { cv, ctx }; },
    bg(ctx) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.shadowBlur = 0; ctx.shadowColor = 'rgba(0,0,0,0)'; ctx.setLineDash([]); ctx.fillStyle = '#0b1220'; ctx.fillRect(0, 0, W, W); ctx.fillStyle = 'rgba(148,163,184,0.35)'; ctx.fillRect(100, 420, 280, 40); ctx.fillStyle = 'rgba(254,240,138,0.6)'; ctx.fillRect(200, 424, 80, 8); },
    async diff(ctxA, ctxB) { const a = ctxA.getImageData(0, 0, W, W).data; const b = ctxB.getImageData(0, 0, W, W).data; let diffPx = 0, max = 0, gt8 = 0; for (let i = 0; i < a.length; i += 4) { let d = 0; for (let k = 0; k < 4; k++) d = Math.max(d, Math.abs(a[i + k] - b[i + k])); if (d > 0) diffPx++; if (d > max) max = d; if (d > 8) gt8++; } return { diffPx, max, gt8 }; },
    state(ctx) { return { font: ctx.font, textAlign: ctx.textAlign, textBaseline: ctx.textBaseline, fillStyle: ctx.fillStyle, shadowBlur: ctx.shadowBlur, shadowColor: ctx.shadowColor, globalAlpha: ctx.globalAlpha, m: (() => { try { const m = ctx.getTransform(); return [m.a, m.b, m.c, m.d, m.e, m.f]; } catch { return 'throw'; } })() }; },
    stats() { return { label: window.Cand.counterLabelTextCache.stats(), time: window.Cand.counterTimeTextCache.stats() }; },
    reset() { window.Cand.counterLabelTextCache.reset(); window.Cand.counterTimeTextCache.reset(); window.__ev.length = 0; },
    /** drawCounterTiming 1회 호출을 계측: 호출 전 변환 상태 · 이벤트 · 캐시 통계 증분. */
    call(ctx, opts, opts2 = {}) {
      const s0 = window.Cand.counterLabelTextCache.stats();
      const ev0 = window.__ev.length;
      let id = null;
      let threw = null;
      try {
        if (opts2.shake) { ctx.save(); ctx.translate(opts2.shake.x, opts2.shake.y); id = identity(ctx); window.Cand.drawCounterTiming(ctx, opts); ctx.restore(); }
        else { id = identity(ctx); window.Cand.drawCounterTiming(ctx, opts); }
      } catch (e) { threw = String(e && e.stack ? e.stack : e).slice(0, 240); }
      const s1 = window.Cand.counterLabelTextCache.stats();
      const evs = window.__ev.slice(ev0).map((e) => e.kind);
      const kind = evs.includes('label-sprite') ? 'sprite' : evs.includes('label-fillText') ? 'fallback' : 'none';
      return { id, threw, kind, events: evs, delta: delta(s0, s1), label: s1 };
    },
    /** 기준선 1회 호출 픽셀 비교. */
    async compareWithBase(ctxCand, accent, timer, tick, shake) {
      const b = this.make();
      this.bg(b.ctx);
      if (shake) { b.ctx.save(); b.ctx.translate(shake.x, shake.y); window.Base.drawCounterTiming(b.ctx, { timer, tick, target: accent.target, accent }); b.ctx.restore(); } else window.Base.drawCounterTiming(b.ctx, { timer, tick, target: accent.target, accent });
      const d = await this.diff(b.ctx, ctxCand);
      const sb = this.state(b.ctx), sc = this.state(ctxCand);
      const stateDiff = Object.keys(sb).filter((k) => JSON.stringify(sb[k]) !== JSON.stringify(sc[k])).map((k) => ({ k, base: sb[k], cand: sc[k] }));
      b.cv.remove();
      return { ...d, stateDiff };
    },
  };
};

const report = {
  generatedAt: new Date().toISOString(),
  cmd: 'CMD-20261225-039 P1 deterministic reproduction',
  candDir: CAND, baseDir: BASE, node: process.version,
  scenarios: {}, checks: [], notes: [],
};
let passed = 0; let failed = 0;
function check(name, ok, detail) {
  if (ok) passed += 1; else failed += 1;
  report.checks.push({ name, ok, ...(detail === undefined ? {} : { detail }) });
  console.log(`${ok ? '✓' : '✗'} ${name}${ok || detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 240)}`}`);
}

const browser = await chromium.launch({ headless: true });

async function newPage(opts = {}) {
  const ctx = await browser.newContext(opts.context ?? { viewport: { width: 520, height: 520 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  await page.goto(qaUrl, { waitUntil: 'domcontentloaded' });
  await page.evaluate(PRELUDE);
  if (opts.beforeBundle) await page.evaluate(opts.beforeBundle);
  await page.addScriptTag({ path: baseBundle });
  await page.addScriptTag({ path: candBundle });
  return { ctx, page, errors };
}
const SHAKE = { x: 3.4, y: -2.1 }; // shakeOffset 실사용 범위(진폭 수 px) 대표값

// ── S1 최초 항등행렬 호출 ──────────────────────────────────────────────────
{
  const { ctx, page, errors } = await newPage();
  const r = await page.evaluate(async (SHAKE) => {
    const qa = window.__qa; qa.reset(); const { ctx } = qa.make(); const a = qa.ACCENTS[0];
    const calls = [];
    for (const t of [270, 269, 268, 267, 266]) { qa.bg(ctx); calls.push(qa.call(ctx, { timer: t, tick: 270 - t, target: a.target, accent: a })); }
    const cmp = await qa.compareWithBase(ctx, a, 266, 4, null);
    return { calls: calls.map((c) => ({ id: c.id, kind: c.kind, delta: c.delta })), stats: qa.stats().label, cmp, ev: window.__ev.slice() };
  }, SHAKE);
  report.scenarios.S1 = r;
  const builds = r.calls.filter((c) => c.delta.builds === 1).length;
  const hits = r.calls.filter((c) => c.delta.hits === 1 && c.kind === 'sprite').length;
  check('S1 최초 항등행렬 호출: 첫 호출 빌드 1 · 이후 캐시 hit(스프라이트) · failures 0 · fallbacks 0 · entries 1 · 기준선 대비 최대 채널 차 ≤8', builds === 1 && hits === 4 && r.stats.builds === 1 && r.stats.failures === 0 && r.stats.fallbacks === 0 && r.stats.entries === 1 && r.stats.misses === 1 && r.cmp.max <= 8 && r.cmp.gt8 === 0 && errors.length === 0, { stats: r.stats, calls: r.calls, cmp: { diffPx: r.cmp.diffPx, max: r.cmp.max, gt8: r.cmp.gt8 } });
  await ctx.close();
}

// ── S2 최초 호출에서 1프레임 흔들림 ─────────────────────────────────────────
{
  const { ctx, page, errors } = await newPage();
  const r = await page.evaluate(async (SHAKE) => {
    const qa = window.__qa; qa.reset(); const { ctx } = qa.make(); const a = qa.ACCENTS[0];
    const calls = [];
    qa.bg(ctx); calls.push(qa.call(ctx, { timer: 270, tick: 0, target: a.target, accent: a }, { shake: SHAKE }));
    for (const t of [269, 268, 267, 266, 265]) { qa.bg(ctx); calls.push(qa.call(ctx, { timer: t, tick: 270 - t, target: a.target, accent: a })); }
    const cmp = await qa.compareWithBase(ctx, a, 265, 5, null);
    return { calls: calls.map((c) => ({ id: c.id, kind: c.kind, delta: c.delta })), stats: qa.stats().label, cmp };
  }, SHAKE);
  report.scenarios.S2 = r;
  const c = r.calls;
  const transient = c[0].id === false && c[0].kind === 'fallback' && c[0].delta.failures === 1 && c[0].delta.builds === 0;
  const persistent = c.slice(1).every((x) => x.id === true && x.kind === 'fallback' && x.delta.fallbacks === 1 && x.delta.builds === 0 && x.delta.misses === 0);
  check('S2 최초 호출 1프레임 흔들림: 실패 1회 등록 후 항등 복귀에도 캐시 생성 0(모든 프레임 fillText 폴백 · builds 0 · entries 0)', transient && persistent && r.stats.builds === 0 && r.stats.entries === 0 && r.stats.failures === 1 && r.stats.fallbacks === 6 && r.stats.misses === 1 && r.cmp.diffPx === 0 && errors.length === 0, { stats: r.stats, calls: c });
  await ctx.close();
}

// ── S3 최초 호출에서 5프레임 흔들림 ─────────────────────────────────────────
{
  const { ctx, page, errors } = await newPage();
  const r = await page.evaluate(async (SHAKE) => {
    const qa = window.__qa; qa.reset(); const { ctx } = qa.make(); const a = qa.ACCENTS[0];
    const calls = [];
    for (let t = 270; t >= 266; t -= 1) { qa.bg(ctx); calls.push(qa.call(ctx, { timer: t, tick: 270 - t, target: a.target, accent: a }, { shake: SHAKE })); }
    for (let t = 265; t >= 256; t -= 1) { qa.bg(ctx); calls.push(qa.call(ctx, { timer: t, tick: 270 - t, target: a.target, accent: a })); }
    const shakeCalls = calls.slice(0, 5).filter((x) => x.id === false);
    const identityCalls = calls.slice(5);
    return {
      firstFive: calls.slice(0, 5).map((x) => ({ id: x.id, kind: x.kind, delta: x.delta })),
      nextTen: identityCalls.map((x) => ({ id: x.id, kind: x.kind, delta: x.delta })),
      stats: qa.stats().label,
      shakeFallbackCalls: shakeCalls.filter((x) => x.kind === 'fallback').length,
      identityFallbackCalls: identityCalls.filter((x) => x.id === true && x.kind === 'fallback').length,
    };
  }, SHAKE);
  report.scenarios.S3 = r;
  check('S3 최초 호출 5프레임 흔들림: 흔들림 중 폴백 5 · 실패 키 1회 등록(재시도 0) · 항등 복귀 후 10프레임 지속 폴백 · builds 0', r.shakeFallbackCalls === 5 && r.identityFallbackCalls === 10 && r.stats.failures === 1 && r.stats.misses === 1 && r.stats.builds === 0 && r.stats.fallbacks === 15 && r.stats.entries === 0, { stats: r.stats, firstFive: r.firstFive, nextTen: r.nextTen.slice(0, 3) });
  await ctx.close();
}

// ── S4 정상 캐시 생성 후 흔들림 ─────────────────────────────────────────────
{
  const { ctx, page, errors } = await newPage();
  const r = await page.evaluate(async (SHAKE) => {
    const qa = window.__qa; qa.reset(); const { ctx } = qa.make(); const a = qa.ACCENTS[0];
    const calls = [];
    for (const t of [270, 269]) { qa.bg(ctx); calls.push(qa.call(ctx, { timer: t, tick: 270 - t, target: a.target, accent: a })); }
    for (const t of [268, 267, 266]) { qa.bg(ctx); calls.push(qa.call(ctx, { timer: t, tick: 270 - t, target: a.target, accent: a }, { shake: SHAKE })); }
    for (const t of [265, 264, 263]) { qa.bg(ctx); calls.push(qa.call(ctx, { timer: t, tick: 270 - t, target: a.target, accent: a })); }
    return { calls: calls.map((c) => ({ id: c.id, kind: c.kind, delta: c.delta })), stats: qa.stats().label };
  }, SHAKE);
  report.scenarios.S4 = r;
  const c = r.calls;
  const shakePhase = c.slice(2, 5);
  const after = c.slice(5);
  check('S4 정상 캐시 생성 후 흔들림: 흔들림 중 3프레임만 벡터 폴백(항목이 이미 있으므로 hits만 증가·failures 0·실패 키 미등록·fallbacks 통계 0) → 항등 복귀 후 drawImage 스프라이트 정상 복귀(3/3)', c[0].delta.builds === 1 && c[1].kind === 'sprite' && shakePhase.every((x) => x.id === false && x.kind === 'fallback' && x.delta.failures === 0 && x.delta.hits === 1) && after.every((x) => x.id === true && x.kind === 'sprite' && x.delta.hits === 1 && x.delta.fallbacks === 0) && r.stats.failures === 0 && r.stats.builds === 1 && r.stats.hits === 7 && r.stats.fallbacks === 0 && r.stats.entries === 1, { stats: r.stats, calls: c });
  await ctx.close();
}

// ── S5 일반 라벨 최초 등장 시 흔들림 ────────────────────────────────────────
{
  const { ctx, page, errors } = await newPage();
  const r = await page.evaluate(async (SHAKE) => {
    const qa = window.__qa; qa.reset(); const { ctx } = qa.make(); const a = qa.ACCENTS[0];
    const calls = [];
    // 270(반격 타이밍) 흔들림 → 이후 항등: 269..122 일반 라벨, 121..54 완벽 라벨(지금이다!) 최초 등장은 항등
    qa.bg(ctx); calls.push({ t: 270, ...qa.call(ctx, { timer: 270, tick: 0, target: a.target, accent: a }, { shake: SHAKE }) });
    for (const t of [269, 200, 122, 121, 100, 75, 54, 30, 1]) { qa.bg(ctx); calls.push({ t, ...qa.call(ctx, { timer: t, tick: 270 - t, target: a.target, accent: a }) }); }
    const normalKeyCalls = calls.filter((x) => x.t !== 121 && x.t !== 100 && x.t !== 75 && x.t !== 54); // normal text frames
    return {
      calls: calls.map((c) => ({ t: c.t, id: c.id, kind: c.kind, delta: c.delta })),
      stats: qa.stats().label,
      normalFallback: normalKeyCalls.slice(1).filter((x) => x.kind === 'fallback').length,
      perfectStats: calls.filter((x) => [121, 100, 75, 54].includes(x.t)).map((x) => ({ t: x.t, kind: x.kind, delta: x.delta })),
    };
  }, SHAKE);
  report.scenarios.S5 = r;
  check('S5 일반 라벨(반격 타이밍) 최초 등장이 흔들림: 해당 키만 실패 등록(이후 일반 라벨 전부 폴백 5프레임) · 완벽 라벨(지금이다!)은 항등에서 최초 등장해 빌드 1+적중 3', r.normalFallback === 5 && r.perfectStats[0].delta.builds === 1 && r.perfectStats.slice(1).every((x) => x.kind === 'sprite' && x.delta.hits === 1) && r.stats.builds === 1 && r.stats.failures === 1 && r.stats.entries === 1, { stats: r.stats, calls: r.calls });
  await ctx.close();
}

// ── S6 완벽 라벨 최초 등장 시 흔들림 ────────────────────────────────────────
{
  const { ctx, page, errors } = await newPage();
  const r = await page.evaluate(async (SHAKE) => {
    const qa = window.__qa; qa.reset(); const { ctx } = qa.make(); const a = qa.ACCENTS[0];
    const calls = [];
    for (const t of [270, 269]) { qa.bg(ctx); calls.push({ t, ...qa.call(ctx, { timer: t, tick: 270 - t, target: a.target, accent: a }) }); }
    qa.bg(ctx); calls.push({ t: 121, ...qa.call(ctx, { timer: 121, tick: 10, target: a.target, accent: a }, { shake: SHAKE }) }); // 지금이다! 최초 등장이 흔들림
    for (const t of [100, 75, 54, 53, 30, 269]) { qa.bg(ctx); calls.push({ t, ...qa.call(ctx, { timer: t, tick: 20, target: a.target, accent: a }) }); }
    return {
      calls: calls.map((c) => ({ t: c.t, id: c.id, kind: c.kind, delta: c.delta })),
      stats: qa.stats().label,
      perfectAfter: calls.filter((c) => [100, 75, 54].includes(c.t)).map((c) => ({ t: c.t, id: c.id, kind: c.kind, delta: c.delta })),
      normalAfter: calls.filter((c) => [53, 30, 269].includes(c.t)).map((c) => ({ t: c.t, id: c.id, kind: c.kind, delta: c.delta })),
    };
  }, SHAKE);
  report.scenarios.S6 = r;
  check('S6 완벽 라벨(지금이다!) 최초 등장이 흔들림: 그 키만 실패 등록(이후 항등 지금이다! 전부 폴백) · 기존 캐시 키(반격 타이밍)는 스프라이트 적중 유지', r.perfectAfter.length === 3 && r.perfectAfter.every((x) => x.id === true && x.kind === 'fallback') && r.normalAfter.every((x) => x.kind === 'sprite' && x.delta.hits === 1) && r.stats.builds === 1 && r.stats.failures === 1 && r.stats.entries === 1 && r.stats.fallbacks === 4, { stats: r.stats, calls: r.calls });
  await ctx.close();
}

// ── S7 오프스크린 캔버스 생성 예외 ──────────────────────────────────────────
{
  const { ctx, page, errors } = await newPage();
  const r = await page.evaluate(async () => {
    const qa = window.__qa; qa.reset(); const { ctx } = qa.make(); const a = qa.ACCENTS[0];
    // 메인 캔버스 생성 이후에 오프스크린 생성 예외를 주입한다.
    const orig = document.createElement.bind(document);
    let throws = 0;
    document.createElement = function (tag, ...rest) {
      if (String(tag).toLowerCase() === 'canvas' && !window.__allowCreate) { throws += 1; throw new Error('QA inject: createElement canvas throw'); }
      return orig(tag, ...rest);
    };
    const calls = [];
    for (const t of [270, 269, 268, 267, 266]) { qa.bg(ctx); calls.push({ t, ...qa.call(ctx, { timer: t, tick: 270 - t, target: a.target, accent: a }) }); }
    const afterThrowPhase = { stats: qa.stats().label, createThrows: throws };
    // 예외 원인이 사라진 뒤(생성 허용)에도 실패 키 때문에 재시도하지 않는다 — 기존 계약 확인
    window.__allowCreate = true;
    const afterRestore = [];
    for (const t of [265, 264]) { qa.bg(ctx); afterRestore.push({ t, ...qa.call(ctx, { timer: t, tick: 270 - t, target: a.target, accent: a }) }); }
    document.createElement = orig;
    return { calls: calls.map((c) => ({ t: c.t, id: c.id, kind: c.kind, delta: c.delta })), afterThrowPhase, afterRestore: afterRestore.map((c) => ({ t: c.t, kind: c.kind, delta: c.delta })), stats: qa.stats().label, createThrows: throws };
  });
  report.scenarios.S7 = r;
  check('S7 오프스크린 생성 예외: 첫 호출 1회 실패 후 failedKey 등록 · 재시도 폭주 0(생성 시도 1회 · 이후 폴백만) · 예외 전파 0', r.afterThrowPhase.stats.failures === 1 && r.afterThrowPhase.stats.misses === 1 && r.afterThrowPhase.createThrows === 1 && r.afterRestore.every((x) => x.kind === 'fallback' && x.delta.fallbacks === 1 && x.delta.misses === 0) && r.stats.fallbacks === 7 && r.stats.entries === 0 && errors.length === 0, { stats: r.stats, calls: r.calls });
  await ctx.close();
}

// ── S8 getContext() null · 예외 ─────────────────────────────────────────────
for (const mode of ['null', 'throw']) {
  const { ctx, page, errors } = await newPage({
    beforeBundle: (mode) => {
      window.__gcMode = mode;
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
        if (type === '2d' && !this.isConnected) {
          if (window.__gcMode === 'throw') throw new Error('QA inject: getContext throw');
          return null;
        }
        return orig.call(this, type, ...rest);
      };
    },
  });
  await page.evaluate((m) => { window.__gcMode = m; }, mode);
  const r = await page.evaluate(async () => {
    const qa = window.__qa; qa.reset(); const { ctx } = qa.make(); const a = qa.ACCENTS[0];
    const calls = [];
    for (const t of [270, 269, 268, 267]) { qa.bg(ctx); calls.push({ t, ...qa.call(ctx, { timer: t, tick: 270 - t, target: a.target, accent: a }) }); }
    const cmp = await qa.compareWithBase(ctx, a, 267, 3, null);
    return { calls: calls.map((c) => ({ t: c.t, kind: c.kind, delta: c.delta })), stats: qa.stats().label, cmp };
  });
  report.scenarios[`S8-${mode}`] = r;
  check(`S8 getContext ${mode}: 예외 전파 0 · 첫 호출 실패 1회 등록 후 폴백 지속(빌드 0) · 기준선 픽셀 완전 일치 · 컨텍스트 상태 동일`, r.calls[0].delta.failures === 1 && r.calls[0].delta.misses === 1 && r.calls.slice(1).every((x) => x.kind === 'fallback' && x.delta.fallbacks === 1 && x.delta.misses === 0) && r.stats.builds === 0 && r.stats.failures === 1 && r.stats.fallbacks === 4 && r.cmp.diffPx === 0 && r.cmp.stateDiff.length === 0 && errors.length === 0, { stats: r.stats, calls: r.calls, cmp: { diffPx: r.cmp.diffPx, stateDiff: r.cmp.stateDiff } });
  await ctx.close();
}

// ── S9 drawImage() 예외 (메인 캔버스로의 스프라이트 복사에서 throw) ─────────
{
  const { ctx, page, errors } = await newPage({
    beforeBundle: () => {
      const orig = CanvasRenderingContext2D.prototype.drawImage;
      let mainThrows = 0;
      CanvasRenderingContext2D.prototype.drawImage = function (src, ...rest) {
        if (this.canvas && this.canvas.isConnected && src && src.tagName === 'CANVAS' && !src.isConnected && src.height === 44) {
          mainThrows += 1;
          throw new Error('QA inject: main drawImage throw');
        }
        return orig.call(this, src, ...rest);
      };
      window.__mainThrows = () => mainThrows;
    },
  });
  const r = await page.evaluate(async () => {
    const qa = window.__qa; qa.reset(); const { ctx } = qa.make(); const a = qa.ACCENTS[0];
    const calls = [];
    for (const t of [270, 269, 268, 267, 266]) { qa.bg(ctx); calls.push({ t, ...qa.call(ctx, { timer: t, tick: 270 - t, target: a.target, accent: a }) }); }
    const cmp = await qa.compareWithBase(ctx, a, 266, 4, null);
    return { calls: calls.map((c) => ({ t: c.t, id: c.id, kind: c.kind, delta: c.delta })), stats: qa.stats().label, cmp, mainThrows: window.__mainThrows() };
  });
  report.scenarios.S9 = r;
  // 첫 호출: miss 1 · build 1(오프스크린 빌드 성공) → 메인 drawImage throw → failures 1 · fallbacks 1 · failedKeys 등록 · entries 삭제 · bytes 0 복원 → fillText 폴백
  // 이후: failedKeys 때문에 build 시도 없이 폴백. mainThrows는 첫 호출 1회뿐(재시도 0).
  check('S9 drawImage 예외: 첫 호출 빌드 1 후 복사 예외 → 실패 키 등록·항목 삭제(entries 0 · bytes 0 · builds 1 · failures 1) → 재시도 0(throw 1회뿐) · shadowBlur 포함 컨텍스트 상태 복원·기준선 픽셀 일치', r.calls[0].delta.builds === 1 && r.calls[0].delta.failures === 1 && r.calls[0].delta.fallbacks === 1 && r.calls[0].delta.entries === 0 && r.calls[0].delta.bytes === 0 && r.calls.slice(1).every((x) => x.kind === 'fallback' && x.delta.fallbacks === 1 && x.delta.misses === 0 && x.delta.failures === 0) && r.mainThrows === 1 && r.stats.builds === 1 && r.stats.failures === 1 && r.stats.fallbacks === 5 && r.stats.entries === 0 && r.stats.bytes === 0 && r.cmp.diffPx === 0 && r.cmp.stateDiff.length === 0 && errors.length === 0, { stats: r.stats, calls: r.calls, mainThrows: r.mainThrows, cmp: { diffPx: r.cmp.diffPx, stateDiff: r.cmp.stateDiff } });
  await ctx.close();
}

// ── S10 지원되지 않는 변환 API (getTransform 예외) ──────────────────────────
{
  const { ctx, page, errors } = await newPage({
    beforeBundle: () => {
      window.__gtBroken = true;
      const orig = CanvasRenderingContext2D.prototype.getTransform;
      CanvasRenderingContext2D.prototype.getTransform = function () {
        if (window.__gtBroken) throw new Error('QA inject: getTransform unsupported');
        return orig.call(this);
      };
      window.__gtRestore = () => { window.__gtBroken = false; };
    },
  });
  const r = await page.evaluate(async () => {
    const qa = window.__qa; qa.reset(); const { ctx } = qa.make(); const a = qa.ACCENTS[0];
    // getTransform 예외 상태: 호출해도 예외가 drawCounterTiming 밖으로 전파되지 않고 fillText 폴백
    const calls = [];
    for (const t of [270, 269, 268]) { qa.bg(ctx); calls.push({ t, ...qa.call(ctx, { timer: t, tick: 270 - t, target: a.target, accent: a }) }); }
    const cmpBroken = await (async () => { const b = qa.make(); qa.bg(b.ctx); window.Base.drawCounterTiming(b.ctx, { timer: 268, tick: 2, target: a.target, accent: a }); const d = await qa.diff(b.ctx, ctx); b.cv.remove(); return d; })();
    // 원인(API 예외)이 사라진 뒤에도 실패 키로 남는다(재시도 없음)
    window.__gtRestore();
    const after = [];
    for (const t of [267, 266]) { qa.bg(ctx); after.push({ t, id: qa.call(ctx, { timer: t, tick: 270 - t, target: a.target, accent: a }).kind }); }
    return { calls: calls.map((c) => ({ t: c.t, threw: c.threw, kind: c.kind, delta: c.delta })), after, stats: qa.stats().label, cmpBroken };
  });
  report.scenarios.S10 = r;
  check('S10 getTransform 예외(미지원 변환 API): drawCounterTiming 예외 전파 0 · 흰 화면 없음(기준선 픽셀 일치) · 첫 호출 1회 실패 등록 후 폴백 지속(재시도 0) · 이후 API 복구돼도 캐시 미사용', r.calls.every((c) => c.threw === null && c.kind === 'fallback') && r.calls[0].delta.failures === 1 && r.calls[0].delta.builds === 0 && r.cmpBroken.diffPx === 0 && r.after.every((x) => x.id === 'fallback') && r.stats.builds === 0 && r.stats.failures === 1 && r.stats.fallbacks === 5 && errors.length === 0, { stats: r.stats, calls: r.calls, cmpBroken: r.cmpBroken });
  await ctx.close();
}

// ── S11 반복 재입장·재도전 (같은 세션 지속 vs 새로고침 정상화) ──────────────
{
  const { ctx, page, errors } = await newPage();
  const r = await page.evaluate(async (SHAKE) => {
    const qa = window.__qa; qa.reset(); const { ctx } = qa.make(); const a = qa.ACCENTS[0];
    // 1차 전투: 첫 프레임 흔들림으로 실패 등록
    qa.bg(ctx); const first = qa.call(ctx, { timer: 270, tick: 0, target: a.target, accent: a }, { shake: SHAKE });
    // 같은 세션에서 '재도전' = 캐시 초기화 없음(모듈 싱글턴 유지) → 항등 호출은 폴백 지속
    const retry = [];
    for (const t of [270, 269, 268]) { qa.bg(ctx); retry.push(qa.call(ctx, { timer: t, tick: 270 - t, target: a.target, accent: a }).kind); }
    const sameSessionStats = qa.stats().label;
    // '타이틀 복귀 후 재입장'도 같은 페이지 세션 → 동일 실패 키 유지
    const reenter = [];
    for (const t of [270, 269]) { qa.bg(ctx); reenter.push(qa.call(ctx, { timer: t, tick: 270 - t, target: a.target, accent: a }).kind); }
    const finalSameSessionStats = qa.stats().label;
    // '새로고침' = 모듈 새 인스턴스(reset()으로 동등 재현)
    qa.reset();
    const afterReload = [];
    for (const t of [270, 269]) { qa.bg(ctx); afterReload.push(qa.call(ctx, { timer: t, tick: 270 - t, target: a.target, accent: a }).kind); }
    return { first: { kind: first.kind, delta: first.delta }, retry, sameSessionStats, reenter, finalSameSessionStats, afterReloadReset: afterReload, reloadStats: qa.stats().label };
  }, SHAKE);
  // 새 page(모듈 새 인스턴스) = 실제 새로고침과 동일한 새 모듈 로드
  const p2 = await newPage();
  const fresh = await p2.page.evaluate(async () => {
    const qa = window.__qa; const { ctx } = qa.make(); const a = qa.ACCENTS[0];
    const calls = [];
    for (const t of [270, 269]) { qa.bg(ctx); calls.push(qa.call(ctx, { timer: t, tick: 270 - t, target: a.target, accent: a }).kind); }
    return { calls, stats: qa.stats().label };
  });
  await p2.ctx.close();
  report.scenarios.S11 = { ...r, freshPage: fresh };
  check('S11 반복 재입장·재도전: 같은 페이지 세션에서는 실패 키 지속(재도전 3·재입장 2 모두 폴백, builds 0) · 새 페이지(새로고침)에서는 정상 빌드 1+적중 1', r.first.delta.failures === 1 && r.retry.every((k) => k === 'fallback') && r.reenter.every((k) => k === 'fallback') && r.finalSameSessionStats.builds === 0 && r.finalSameSessionStats.fallbacks === 6 && fresh.calls[0] === 'sprite' && fresh.calls[1] === 'sprite' && fresh.stats.builds === 1 && fresh.stats.hits === 1 && fresh.stats.failures === 0 && errors.length === 0, { sameSessionStats: r.sameSessionStats, retry: r.retry, reenter: r.reenter, fresh });
  await ctx.close();
}

// ── S12 여러 보스의 라벨 조합 (보스 간 영향) ───────────────────────────────
{
  const { ctx, page, errors } = await newPage();
  const r = await page.evaluate(async (SHAKE) => {
    const qa = window.__qa; qa.reset(); const { ctx } = qa.make();
    const timers = [270, 200, 121, 100, 54, 53, 20];
    // 크로노의 '반격 타이밍'만 흔들림에서 최초 등장 → 실패 등록
    const c0 = qa.ACCENTS[0];
    qa.bg(ctx); const chronoFirst = qa.call(ctx, { timer: 270, tick: 0, target: c0.target, accent: c0 }, { shake: SHAKE });
    const chronoRest = [];
    for (const t of timers.slice(1)) { qa.bg(ctx); const c = qa.call(ctx, { timer: t, tick: 270 - t, target: c0.target, accent: c0 }); chronoRest.push({ t, kind: c.kind, delta: c.delta }); }
    const others = {};
    for (const a of qa.ACCENTS.slice(1)) {
      const kinds = [];
      for (const t of timers) { qa.bg(ctx); kinds.push(qa.call(ctx, { timer: t, tick: 270 - t, target: a.target, accent: a }).kind); }
      others[a.name] = kinds;
    }
    // 크로노 재호출(항등): 여전히 실패 키 폴백인지
    qa.bg(ctx); const chronoAgain = qa.call(ctx, { timer: 270, tick: 5, target: c0.target, accent: c0 });
    return { chronoFirst: { kind: chronoFirst.kind, delta: chronoFirst.delta }, chronoRest, others, chronoAgain: { kind: chronoAgain.kind, delta: chronoAgain.delta }, stats: qa.stats().label };
  }, SHAKE);
  report.scenarios.S12 = r;
  const othersAllSprite = Object.values(r.others).every((kinds) => kinds.every((k) => k === 'sprite'));
  check('S12 여러 보스 라벨 조합: 실패 키는 보스별 (글꼴·색) 키로 분리 — 크로노 키만 실패 지속 · 다른 3보스 6키는 영향 0(전부 스프라이트) · entries 7(8키 중 1 실패)', othersAllSprite && Object.values(r.others).every((k) => k.length === 7) && r.stats.builds === 7 && r.stats.failures === 1 && r.stats.entries === 7 && r.chronoAgain.kind === 'fallback' && r.chronoRest.filter((x) => x.kind === 'fallback').length === 3 && errors.length === 0, { stats: r.stats, others: r.others, chronoFirst: r.chronoFirst, chronoAgain: r.chronoAgain });
  await ctx.close();
}

// ── CMD-036 349회 폴백 재분류(참고): P1 시나리오 합산 분류 ──────────────────
report.classificationNotes = [
  '폴백은 두 종류로 분리 집계한다: (a) 비항등 변환 중 발생한 폴백 — 그 프레임만 벡터 fillText(일시적, 스프라이트 캐시가 이미 있으면 failures 0으로 drawImage만 건너뜀; 없으면 이 호출이 실패 키를 등록). (b) 항등 변환인데도 실패 키 때문에 지속된 폴백 — 첫 실패 이후 같은 세션의 모든 동일 키 호출.',
  'CMD-036 P1의 벡터 폴백 349회는 (a)+(b) 합계이며, 비항등 변환 중 폴백은 장면3 첫 구간 6프레임뿐이었다(나머지 343회는 흔들림 종료 후 실패 키 지속 폴백).',
];

await browser.close(); qaServer.close();
report.passed = passed; report.failed = failed;
fs.writeFileSync(OUT, `${JSON.stringify(report, null, 2)}\n`);
console.log(`\n${failed === 0 ? '✓' : '✗'} P1 deterministic repro ${passed} / ${failed}`);
process.exit(failed === 0 ? 0 : 1);
