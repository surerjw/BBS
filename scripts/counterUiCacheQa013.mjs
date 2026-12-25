/**
 * CMD-20261225-013 P0 — A 단독(Beta 6.3.6) 반격 라벨 스프라이트 캐시 경계 QA (CMD-012 `counterUiCacheQa.mjs`의 A 단독 변형).
 *  A(라벨 '반격 타이밍'·'지금이다!')만 활성화된 릴리스 트리에서 B(남은 시간 counterTimeTextCache) 인스턴스가 전혀 쓰이지 않음(builds/hits/misses 0)을 확인한다.
 *  후보 B 시간 캐시의 3방식 비교(C1~C3)는 CMD-012에서 완료·미채택되어 이 릴리스 트리에서는 수행하지 않는다.
 *
 *  A. 키·빌드 수: 반격 창 270프레임 스윕에서 라벨 2빌드/시간 46빌드(문자열당 1회)·같은 문자열 재사용 확인, tick·진행도 비키 확인
 *  B. 4보스 색 조합: 라벨 8빌드·entries 8(상한)·바이트 추적
 *  C. ① 같은 문자열 재사용(cap 1) vs ② 최근 문자열 LRU(cap 8/16/48) 비교
 *  D. 상한·퇴출: 추가 색·문구로 상한 초과 시 LRU 퇴출, entries/bytes/peak 불변 위반 0, 단일 스프라이트 > maxBytes 미캐시
 *  E. 실패 폴백 3종: createElement throw · 오프스크린 getContext null · drawImage throw → 예외 0·1회 실패 후 재시도 0·기준선과 480×480 SHA 일치
 *  F. 컨텍스트 상태 비오염: drawCounterTiming 후 font/textAlign/fillStyle/shadow/alpha/line/transform 기준선과 동일
 *  G. 비항등 변환: ctx.translate 후 호출 시 스프라이트 미사용·fillText 폴백 → 기준선과 SHA 일치
 *  H. DPR 1/2 동일 tick 픽셀 차이(≤7/255·Δ>8 0) — 텍스트 영역 밖 0
 *
 * 실행:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers LD_LIBRARY_PATH=... \
 *   node scripts/counterUiCacheQa.mjs --cand-dir . --base-dir /workspace/_cmd012_base --out docs/data/counter-ui-cmd012/qa/cache-qa.json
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
const OUT = path.resolve(args.out ?? 'docs/data/beta-636/release/cache-qa.json');
const OUT_DIR = path.dirname(OUT);
fs.mkdirSync(OUT_DIR, { recursive: true });

async function bundle(srcDir, globalName, tag, includeCaches) {
  const outfile = path.join(OUT_DIR, `.cache-qa-${tag}.js`);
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
const qaPort = qaServer.address().port;
const qaUrl = `http://127.0.0.1:${qaPort}/`;

const report = { generatedAt: new Date().toISOString(), candDir: CAND, baseDir: BASE, checks: [], notes: [], sections: {} };
let passed = 0; let failed = 0;
function check(name, ok, detail) {
  if (ok) passed += 1; else failed += 1;
  report.checks.push({ name, ok, ...(detail === undefined ? {} : { detail }) });
  console.log(`${ok ? '✓' : '✗'} ${name}${ok || detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 260)}`}`);
}

const PRELUDE = () => {
  const W = 480;
  const ACCENTS = [
    { name: 'chrono', line: 'rgba(251, 191, 36, 0.9)', perfect: '#fef08a', label: '#fde68a', target: { x: 240, y: 108, radius: 52 } },
    { name: 'gearknight', line: 'rgba(148, 163, 184, 0.95)', perfect: '#67e8f9', label: '#a5f3fc', target: { x: 240, y: 120, radius: 64 } },
    { name: 'void', line: 'rgba(148, 163, 184, 0.95)', perfect: '#c4b5fd', label: '#ddd6fe', target: { x: 240, y: 130, radius: 64 } },
    { name: 'mirror', line: 'rgba(148, 163, 184, 0.95)', perfect: '#5eead4', label: '#ccfbf1', target: { x: 240, y: 120, radius: 62 } },
  ];
  window.__qa = {
    ACCENTS,
    make(extra) { const cv = document.createElement('canvas'); cv.width = W; cv.height = W; const ctx = cv.getContext('2d', { willReadFrequently: true, ...(extra ?? {}) }); return { cv, ctx }; },
    bg(ctx) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.shadowBlur = 0; ctx.shadowColor = 'rgba(0,0,0,0)'; ctx.setLineDash([]); ctx.fillStyle = '#0b1220'; ctx.fillRect(0, 0, W, W); ctx.fillStyle = 'rgba(148,163,184,0.35)'; ctx.fillRect(100, 420, 280, 40); ctx.fillStyle = 'rgba(254,240,138,0.6)'; ctx.fillRect(200, 424, 80, 8); },
    async sha(ctx) { const d = ctx.getImageData(0, 0, W, W).data; const b = await crypto.subtle.digest('SHA-256', d); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join(''); },
    async diff(ctxA, ctxB) { const a = ctxA.getImageData(0, 0, W, W).data; const b = ctxB.getImageData(0, 0, W, W).data; let diffPx = 0, max = 0, gt8 = 0; for (let i = 0; i < a.length; i += 4) { let d = 0; for (let k = 0; k < 4; k++) d = Math.max(d, Math.abs(a[i + k] - b[i + k])); if (d > 0) diffPx++; if (d > max) max = d; if (d > 8) gt8++; } return { diffPx, max, gt8 }; },
    sweep(ctx, R, accent, from = 270, to = 1, ticks = null) { for (let t = from; t >= to; t -= 1) { window.__qa.bg(ctx); R.drawCounterTiming(ctx, { timer: t, tick: ticks ?? (from - t), target: accent.target, accent }); } },
    state(ctx) { return { font: ctx.font, textAlign: ctx.textAlign, textBaseline: ctx.textBaseline, fillStyle: ctx.fillStyle, strokeStyle: ctx.strokeStyle, shadowBlur: ctx.shadowBlur, shadowColor: ctx.shadowColor, globalAlpha: ctx.globalAlpha, lineWidth: ctx.lineWidth, lineCap: ctx.lineCap, lineJoin: ctx.lineJoin, dash: JSON.stringify(ctx.getLineDash()), m: (() => { const m = ctx.getTransform(); return [m.a, m.b, m.c, m.d, m.e, m.f]; })() }; },
    stats() { return { label: window.Cand.counterLabelTextCache.stats(), time: window.Cand.counterTimeTextCache.stats() }; },
    reset() { window.Cand.counterLabelTextCache.reset(); window.Cand.counterTimeTextCache.reset(); },
  };
};

const browser = await chromium.launch({ headless: true });
async function newPage(contextUnused, opts = {}) {
  const ctx = await browser.newContext(opts.context ?? { viewport: { width: 520, height: 520 } });
  const page = await ctx.newPage();
  await page.goto(qaUrl, { waitUntil: 'domcontentloaded' });
  await page.evaluate(PRELUDE);
  if (opts.prepare) await page.evaluate(opts.prepare);
  if (opts.beforeBundle) await page.evaluate(opts.beforeBundle);
  await page.addScriptTag({ path: baseBundle });
  await page.addScriptTag({ path: candBundle });
  return { ctx, page };
}

// ── A. 키·빌드 수 ──────────────────────────────────────────────────────────
{
  const { ctx, page } = await newPage();
  await page.evaluate(() => window.__qa.reset());
  const r = await page.evaluate(async () => {
    const qa = window.__qa; const { ctx } = qa.make(); const a = qa.ACCENTS[0];
    qa.sweep(ctx, window.Cand, a, 270, 1);
    const afterSweep = qa.stats();
    // tick·진행도 비키: timer 260 고정(문자열 동일·normal 문구)으로 tick 0..49 / 진행도 아님
    window.Cand.counterLabelTextCache.reset(); window.Cand.counterTimeTextCache.reset();
    for (let k = 0; k < 50; k += 1) { qa.bg(ctx); window.Cand.drawCounterTiming(ctx, { timer: 260, tick: k * 7, target: a.target, accent: a }); }
    const fixedTimer = qa.stats();
    // 같은 문자열 구간 내 timer 변화(270..265 → 모두 4.5s): 시간 빌드 1 유지
    window.Cand.counterLabelTextCache.reset(); window.Cand.counterTimeTextCache.reset();
    for (const t of [270, 269, 268, 267, 266, 265]) { qa.bg(ctx); window.Cand.drawCounterTiming(ctx, { timer: t, tick: t, target: a.target, accent: a }); }
    const sameString = qa.stats();
    return { afterSweep, fixedTimer, sameString };
  });
  report.sections.A = r;
  check('A1 반격 창 270프레임 스윕: 라벨 빌드 2(반격 타이밍→지금이다!) · hits 268', r.afterSweep.label.builds === 2 && r.afterSweep.label.hits === 268 && r.afterSweep.label.entries === 2, r.afterSweep.label);
  check('A2 B 시간 인스턴스(counterTimeTextCache) 미사용: builds 0 · hits 0 · misses 0', r.afterSweep.time.builds === 0 && r.afterSweep.time.hits === 0 && r.afterSweep.time.misses === 0, r.afterSweep.time);
  check('A3 tick·진행도는 키가 아님(timer 고정 50프레임 → 라벨 빌드 1 유지·hits 49 · 시간 인스턴스 0)', r.fixedTimer.label.builds === 1 && r.fixedTimer.label.hits === 49 && r.fixedTimer.time.builds === 0 && r.fixedTimer.time.hits === 0, { label: r.fixedTimer.label, time: r.fixedTimer.time });
  await ctx.close();
}

// ── B. 4보스 색 조합 ───────────────────────────────────────────────────────
{
  const { ctx, page } = await newPage();
  await page.evaluate(() => window.__qa.reset());
  const r = await page.evaluate(async () => {
    const qa = window.__qa; const { ctx } = qa.make();
    const per = [];
    for (const a of qa.ACCENTS) { qa.sweep(ctx, window.Cand, a, 270, 1); per.push({ boss: a.name, ...qa.stats() }); }
    return { per, final: qa.stats() };
  });
  report.sections.B = r;
  check('B1 4보스 스윕 후 라벨 빌드 8·entries 8(상한=8)·bytes≤512KiB', r.final.label.builds === 8 && r.final.label.entries === 8 && r.final.label.bytes === r.final.label.peakBytes && r.final.label.bytes <= 512 * 1024, r.final.label);
  check('B2 B 시간 인스턴스 미사용: 4보스 스윕 후 time builds 0 · hits 0 · entries 0', r.final.time.builds === 0 && r.final.time.hits === 0 && r.final.time.entries === 0, r.final.time);
  await ctx.close();
}

// ── C. (생략) 후보 B 시간 캐시 3방식 비교는 CMD-012에서 완료·미채택 — A 단독 릴리스 트리에서는 시간 인스턴스 미사용만 확인

// ── D. 상한·퇴출 ───────────────────────────────────────────────────────────
{
  const { ctx, page } = await newPage();
  await page.evaluate(() => window.__qa.reset());
  const r = await page.evaluate(async () => {
    const qa = window.__qa; const { ctx } = qa.make();
    let maxEntries = 0, maxBytes = 0, maxPeak = 0;
    const sample = () => { const s = qa.stats().label; maxEntries = Math.max(maxEntries, s.entries); maxBytes = Math.max(maxBytes, s.bytes); maxPeak = Math.max(maxPeak, s.peakBytes); return s; };
    // 라벨 캐시에 합성 색 14종 주입 → 상한 8개 유지·LRU 퇴출
    for (let i = 0; i < 14; i += 1) {
      qa.bg(ctx);
      window.Cand.counterLabelTextCache.draw(ctx, { text: '반격 타이밍', color: `rgb(${30 + i * 10}, 200, 120)`, x: 240, y: 432, font: 'bold 12px ui-sans-serif, system-ui, sans-serif', align: 'center', shadowColor: 'rgba(2, 6, 23, 0.9)', shadowBlur: 6 });
      sample();
    }
    const afterColors = qa.stats().label;
    // 다시 첫 색 사용 → LRU상 퇴출되어 재빌드 1
    const beforeRebuild = qa.stats().label.builds;
    qa.bg(ctx);
    window.Cand.counterLabelTextCache.draw(ctx, { text: '반격 타이밍', color: 'rgb(30, 200, 120)', x: 240, y: 432, font: 'bold 12px ui-sans-serif, system-ui, sans-serif', align: 'center', shadowColor: 'rgba(2, 6, 23, 0.9)', shadowBlur: 6 });
    const rebuilt = qa.stats().label.builds - beforeRebuild;
    // 단일 스프라이트 > maxBytes → 캐시하지 않음(매번 빌드 시도? store 거부) — 예외 0 확인
    window.Cand.counterLabelTextCache.reset(); window.Cand.counterLabelTextCache.setMaxBytes(1000);
    let threw = null;
    try { qa.bg(ctx); window.Cand.counterLabelTextCache.draw(ctx, { text: '반격 타이밍', color: '#ffffff', x: 240, y: 432, font: 'bold 12px ui-sans-serif, system-ui, sans-serif', align: 'center', shadowColor: 'rgba(2, 6, 23, 0.9)', shadowBlur: 6 }); } catch (e) { threw = String(e); }
    const tinyCap = { threw, entries: qa.stats().label.entries, builds: qa.stats().label.builds, bytes: qa.stats().label.bytes };
    window.Cand.counterLabelTextCache.setMaxBytes(512 * 1024);
    return { afterColors, rebuilt, maxEntries, maxBytes, maxPeak, tinyCap };
  });
  report.sections.D = r;
  check('D1 라벨 캐시 합성 색 14종: entries ≤8 유지·퇴출 발생·bytes/peak ≤512KiB', r.afterColors.entries === 8 && r.afterColors.evictions >= 6 && r.maxEntries <= 8 && r.maxBytes <= 512 * 1024 && r.maxPeak <= 512 * 1024, r.afterColors);
  check('D2 LRU: 퇴출된 첫 색 재사용 시 재빌드 1', r.rebuilt === 1, { rebuilt: r.rebuilt });
  check('D3 단일 스프라이트 > maxBytes: 예외 0·캐시 미저장(entries 0)', r.tinyCap.threw === null && r.tinyCap.entries === 0, r.tinyCap);
  await ctx.close();
}

// ── E. 실패 폴백 3종 ───────────────────────────────────────────────────────
async function fallbackCase(tag, injector) {
  const { ctx, page } = await newPage(null, {
    prepare: () => { const qa = window.__qa; window.__pre = { b1: qa.make(), c1: qa.make(), b2: qa.make(), c2: qa.make() }; },
    beforeBundle: injector,
  });
  const r = await page.evaluate(async () => {
    const qa = window.__qa; const baseC = window.__pre.b1; const candC = window.__pre.c1;
    let threw = null;
    try {
      for (const a of qa.ACCENTS) {
        for (let t = 270; t >= 1; t -= 1) {
          qa.bg(baseC.ctx); window.Base.drawCounterTiming(baseC.ctx, { timer: t, tick: 270 - t, target: a.target, accent: a });
          qa.bg(candC.ctx); window.Cand.drawCounterTiming(candC.ctx, { timer: t, tick: 270 - t, target: a.target, accent: a });
        }
      }
    } catch (e) { threw = String(e && e.stack ? e.stack : e).slice(0, 300); }
    let mism = 0; let frames = 0;
    try {
      const b = window.__pre.b2, c = window.__pre.c2;
      for (const a of qa.ACCENTS) for (let t = 270; t >= 1; t -= 3) {
        qa.bg(b.ctx); window.Base.drawCounterTiming(b.ctx, { timer: t, tick: t, target: a.target, accent: a });
        qa.bg(c.ctx); window.Cand.drawCounterTiming(c.ctx, { timer: t, tick: t, target: a.target, accent: a });
        const d = await qa.diff(b.ctx, c.ctx); frames += 1; if (d.diffPx !== 0) mism += 1;
      }
    } catch (e) { threw = threw ?? String(e && e.stack ? e.stack : e).slice(0, 300); }
    return { threw, frame: { mismatchFrames: mism, frames }, stats: qa.stats() };
  });
  check(`E-${tag} 예외 0·프레임 SHA 완전 일치(4보스×90프레임)`, r.threw === null && r.frame.mismatchFrames === 0, { threw: r.threw, frame: r.frame, stats: r.stats });
  check(`E-${tag} 폴백 통계: 라벨 builds 0·실패 키 8개 각 1회 실패 후 재시도 없음(fallbacks 1440) · 시간 인스턴스 미사용(0)`, r.stats.label.builds === 0 && r.stats.label.failures === 8 && r.stats.label.misses === 8 && r.stats.label.fallbacks === 1440 && r.stats.time.builds === 0 && r.stats.time.failures === 0 && r.stats.time.misses === 0, { label: r.stats.label, time: r.stats.time });
  await ctx.close();
  return r;
}
report.sections.E = {};
report.sections.E.createElement = await fallbackCase('createElement', () => {
  const orig = document.createElement.bind(document);
  document.createElement = function (tag, ...rest) { if (String(tag).toLowerCase() === 'canvas') throw new Error('QA inject: createElement canvas throw'); return orig(tag, ...rest); };
});
report.sections.E.getContext = await fallbackCase('getContext', () => {
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    if (type === '2d' && !this.isConnected) return null; // 오프스크린 캔버스 2D 컨텍스트 null
    return orig.call(this, type, ...rest);
  };
});
report.sections.E.drawImage = await fallbackCase('drawImage', () => {
  const orig = CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage = function () { throw new Error('QA inject: drawImage throw'); };
  window.__restoreDrawImage = () => { CanvasRenderingContext2D.prototype.drawImage = orig; };
});

// ── F. 컨텍스트 상태 비오염 · G. 비항등 변환 ─────────────────────────────────
{
  const { ctx, page } = await newPage();
  await page.evaluate(() => window.__qa.reset());
  const r = await page.evaluate(async () => {
    const qa = window.__qa; const b = qa.make(), c = qa.make();
    const diffs = [];
    for (const a of qa.ACCENTS) for (const t of [270, 121, 100, 54, 53, 1]) {
      qa.bg(b.ctx); qa.bg(c.ctx);
      window.Base.drawCounterTiming(b.ctx, { timer: t, tick: 12, target: a.target, accent: a });
      window.Cand.drawCounterTiming(c.ctx, { timer: t, tick: 12, target: a.target, accent: a });
      const sb = qa.state(b.ctx), sc = qa.state(c.ctx);
      for (const k of Object.keys(sb)) if (JSON.stringify(sb[k]) !== JSON.stringify(sc[k])) diffs.push({ boss: a.name, t, k, base: sb[k], cand: sc[k] });
      const b2 = qa.make(), c2 = qa.make();
      qa.bg(b2.ctx); qa.bg(c2.ctx);
      window.Base.drawCounterTiming(b2.ctx, { timer: t, tick: 12, target: a.target, accent: a, window: 240 });
      window.Cand.drawCounterTiming(c2.ctx, { timer: t, tick: 12, target: a.target, accent: a, window: 240 });
    }
    // G. 비항등 변환
    qa.reset();
    const gb = qa.make(), gc = qa.make();
    qa.bg(gb.ctx); qa.bg(gc.ctx); gb.ctx.translate(7, -3); gc.ctx.translate(7, -3);
    const a = qa.ACCENTS[0];
    window.Base.drawCounterTiming(gb.ctx, { timer: 250, tick: 5, target: a.target, accent: a });
    window.Cand.drawCounterTiming(gc.ctx, { timer: 250, tick: 5, target: a.target, accent: a });
    const gDiff = await qa.diff(gb.ctx, gc.ctx);
    return { diffs, gDiff, gStats: qa.stats() };
  });
  report.sections.F = { diffs: r.diffs };
  report.sections.G = { gDiff: r.gDiff, gStats: r.gStats };
  check('F1 drawCounterTiming 후 컨텍스트 상태 12종 기준선과 동일(4보스×6시점)', r.diffs.length === 0, r.diffs.slice(0, 5));
  check('G1 비항등 변환(translate) 컨텍스트: 스프라이트 미사용(fillText 폴백)·기준선과 완전 일치', r.gDiff.diffPx === 0 && r.gStats.label.builds === 0 && r.gStats.time.builds === 0, { gDiff: r.gDiff, gStats: r.gStats });
  await ctx.close();
}

// ── H. DPR 1/2 픽셀 차이 (동일 tick) ────────────────────────────────────────
report.sections.H = {};
for (const [tag, cfg] of [['dpr1', { viewport: { width: 1280, height: 800 } }], ['dpr2-mobile320', { viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }], ['dpr2-mobile390', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }]]) {
  const { ctx, page } = await newPage(null, { context: cfg });
  const r = await page.evaluate(async () => {
    const qa = window.__qa; const b = qa.make(), c = qa.make();
    let max = 0, gt8 = 0, gt16 = 0, pairs = 0;
    for (const a of qa.ACCENTS) for (const t of [270, 200, 122, 121, 100, 54, 53, 30, 1, 0]) {
      qa.bg(b.ctx); qa.bg(c.ctx);
      window.Base.drawCounterTiming(b.ctx, { timer: t, tick: 7, target: a.target, accent: a });
      window.Cand.drawCounterTiming(c.ctx, { timer: t, tick: 7, target: a.target, accent: a });
      const d = await qa.diff(b.ctx, c.ctx); pairs += 1; if (d.max > max) max = d.max; if (d.gt8) gt8 += 1; if (d.max > 16) gt16 += 1;
    }
    return { pairs, max, gt8, gt16 };
  });
  report.sections.H[tag] = r;
  check(`H-${tag} 동일 tick 40쌍: 최대 채널 차 ≤8/255 · Δ>8 0쌍`, r.max <= 8 && r.gt8 === 0, r);
  await ctx.close();
}

// ── 메모리 추적 요약 ────────────────────────────────────────────────────────
{
  const { ctx, page } = await newPage();
  await page.evaluate(() => window.__qa.reset());
  const r = await page.evaluate(() => {
    const qa = window.__qa; const { ctx } = qa.make();
    const sizes = {};
    for (const a of qa.ACCENTS) {
      qa.sweep(ctx, window.Cand, a, 270, 121); // normal
      qa.sweep(ctx, window.Cand, a, 120, 54);  // perfect
      sizes[a.name] = qa.stats();
    }
    return { sizes, final: qa.stats() };
  });
  report.memory = r;
  report.notes.push('bytes = 스프라이트 캔버스 픽셀 저장량(w×h×4) 합. 브라우저 내부 오버헤드·Skia 캐시는 포함하지 않음.');
  report.notes.push('라벨 상한 8개·512KiB(실제 4보스 조합 8개 ≈ ' + r.final.label.bytes + ' B), 시간 단일 슬롯·128KiB(≈ ' + r.final.time.bytes + ' B).');
}
await browser.close(); qaServer.close();
report.passed = passed; report.failed = failed;
fs.writeFileSync(OUT, `${JSON.stringify(report, null, 2)}\n`);
console.log(`\n${failed === 0 ? '✓' : '✗'} cache QA 013 (A 단독) ${passed} / ${failed}`);
process.exit(failed === 0 ? 0 : 1);
