/**
 * CMD-20261225-043 P3 — 외형·판정·공정성 동등성 (고립 Canvas, 3기준 비교 · CMD-040 하네스의 CMD-043 변형).
 *   pre = Beta 6.4.4 96f96d6(CMD-040 수정 포함) · cand = B4a 수정 후 · base = 순수 fillText.
 *   CMD-043은 B4a(예외 경로 계수)만 바꾸므로 정상·흔들림 복귀·전환 경로는 pre==cand 완전 동일이어야 한다(양쪽 모두 CMD-040 복구 계약).
 *   비교 대상: 수정 전 Beta 6.4.3 소스(2950c36) / 후보 A(현재 worktree) / 순수 fillText 기준선(/workspace/_cmd012_base)
 *   조건: DPR 1·1.25·1.5·2·3 · 뷰포트 크기 변경 · 최초 흔들림 1f·5f 및 정상 복귀 · 이동(조준 대상 변화)·피격(흔들림)·
 *         무적(tick 변화)·화면 연출 OFF(흔들림 없음) · 일반↔완벽 라벨 전환(timer 스윕) · 4보스 색 조합 ·
 *         미러 쉬움 300f 반격 창 · 컨텍스트 상태 비누출 · 라벨 영역 외 픽셀 변화 0 · AA 허용 오차 8 유지.
 *   실행:
 *     PLAYWRIGHT_BROWSERS_PATH=... node docs/data/counter-ui-transform-fix-cmd040/harness/p3Isolated.mjs \
 *       --pre-dir /workspace/BBS_counter_transform_cmd039 --cand-dir . --base-dir /workspace/_cmd012_base \
 *       --out docs/data/counter-ui-transform-fix-cmd040/p3-equivalence/isolated.json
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
const PRE = path.resolve(args['pre-dir'] ?? '/workspace/BBS_counter_transform_cmd039');
const CAND = path.resolve(args['cand-dir'] ?? '.');
const BASE = path.resolve(args['base-dir'] ?? '/workspace/_cmd012_base');
const OUT = path.resolve(args.out ?? 'docs/data/counter-ui-transform-fix-cmd040/p3-equivalence/isolated.json');
const OUT_DIR = path.dirname(OUT);
fs.mkdirSync(OUT_DIR, { recursive: true });

async function bundle(srcDir, globalName, tag, includeCaches) {
  const outfile = path.join(OUT_DIR, `.p3-${tag}.js`);
  const srcs = [
    `export { drawCounterTiming, isPerfectTiming, counterProgress, PERFECT_FROM, PERFECT_TO, COUNTER_WINDOW } from './src/game/counter.ts';`,
    ...(includeCaches ? [`export { counterLabelTextCache, counterTimeTextCache } from './src/game/counterTextSpriteCache.ts';`] : []),
  ];
  await build({ stdin: { contents: srcs.join('\n'), resolveDir: srcDir, loader: 'ts' }, bundle: true, format: 'iife', globalName, outfile, logLevel: 'silent' });
  return outfile;
}
const preBundle = await bundle(PRE, 'Pre', 'pre', true);
const candBundle = await bundle(CAND, 'Cand', 'cand', true);
const baseBundle = await bundle(BASE, 'Base', 'base', false);

const qaServer = http.createServer((req, res) => {
  const u = (req.url ?? '/').split('?')[0];
  if (u === '/' || u === '/index.html') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end('<!doctype html><html><body style="margin:0"></body></html>'); return; }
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
  const LABEL_BOX = { x0: 180, x1: 300, y0: 395, y1: 465 };
  window.__qa = {
    ACCENTS, LABEL_BOX, W,
    make(cssW, cssH) {
      const cv = document.createElement('canvas'); cv.width = W; cv.height = W;
      if (cssW) cv.style.width = `${cssW}px`; if (cssH) cv.style.height = `${cssH}px`;
      document.body.appendChild(cv);
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      return { cv, ctx };
    },
    bg(ctx) {
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      ctx.shadowBlur = 0; ctx.shadowColor = 'rgba(0,0,0,0)'; ctx.setLineDash([]);
      ctx.fillStyle = '#0b1220'; ctx.fillRect(0, 0, W, W);
      ctx.fillStyle = 'rgba(148,163,184,0.35)'; ctx.fillRect(100, 420, 280, 40);
      ctx.fillStyle = 'rgba(254,240,138,0.6)'; ctx.fillRect(200, 424, 80, 8);
    },
    snap(ctx) { return ctx.getImageData(0, 0, W, W).data; },
    diffData(a, b) {
      let diffPx = 0, max = 0, gt8 = 0, outside = 0; let x0 = W, x1 = -1, y0 = W, y1 = -1;
      for (let y = 0; y < W; y += 1) for (let x = 0; x < W; x += 1) {
        const i = (y * W + x) * 4; let d = 0;
        for (let k = 0; k < 4; k += 1) d = Math.max(d, Math.abs(a[i + k] - b[i + k]));
        if (d > 0) { diffPx += 1; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
          if (x < LABEL_BOX.x0 || x > LABEL_BOX.x1 || y < LABEL_BOX.y0 || y > LABEL_BOX.y1) outside += 1; }
        if (d > max) max = d; if (d > 8) gt8 += 1;
      }
      return { diffPx, max, gt8, outside, bbox: diffPx ? [x0, y0, x1, y1] : null };
    },
    state(ctx) {
      const m = ctx.getTransform();
      return { font: ctx.font, textAlign: ctx.textAlign, textBaseline: ctx.textBaseline, fillStyle: String(ctx.fillStyle), strokeStyle: String(ctx.strokeStyle),
        shadowBlur: ctx.shadowBlur, shadowColor: ctx.shadowColor, globalAlpha: ctx.globalAlpha, lineWidth: ctx.lineWidth, lineCap: ctx.lineCap,
        lineJoin: ctx.lineJoin, composite: ctx.globalCompositeOperation, dash: JSON.stringify(ctx.getLineDash()), m: [m.a, m.b, m.c, m.d, m.e, m.f].map((v) => +v.toFixed(4)) };
    },
    stats(R) { return { label: R.counterLabelTextCache.stats(), time: R.counterTimeTextCache.stats() }; },
    resetAll() { window.Pre.counterLabelTextCache.reset(); window.Cand.counterLabelTextCache.reset(); window.Base && window.Pre.counterTimeTextCache.reset(); window.Cand.counterTimeTextCache.reset(); },
  };
};

const report = {
  generatedAt: new Date().toISOString(), cmd: 'CMD-20261225-040 P3 isolated equivalence',
  preDir: PRE, candDir: CAND, baseDir: BASE, cases: {}, checks: [], notes: [],
};
let passed = 0; let failed = 0;
function check(name, ok, detail) {
  if (ok) passed += 1; else failed += 1;
  report.checks.push({ name, ok, ...(detail === undefined ? {} : { detail }) });
  if (!ok) console.log(`✗ ${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 300)}`}`);
}

const browser = await chromium.launch({ headless: true });

async function runCase(cfg) {
  const context = await browser.newContext({ viewport: cfg.viewport, deviceScaleFactor: cfg.dpr });
  const page = await context.newPage();
  await page.goto(qaUrl, { waitUntil: 'domcontentloaded' });
  await page.evaluate(PRELUDE);
  await page.addScriptTag({ path: preBundle });
  await page.addScriptTag({ path: candBundle });
  await page.addScriptTag({ path: baseBundle });
  const res = await page.evaluate(async (cfg) => {
    const qa = window.__qa; const W = qa.W;
    const mkTriple = (cssW, cssH) => ({ pre: qa.make(cssW, cssH), cand: qa.make(cssW, cssH), base: qa.make(cssW, cssH) });
    const out = { dprRequested: cfg.dpr, viewport: cfg.viewport, runtimeDpr: window.devicePixelRatio, cssBox: null, subtests: {}, diffs: [], stateDiffs: [] };
    const R = { pre: window.Pre, cand: window.Cand, base: window.Base };

    function drawAll(T, timer, tick, accent, opts = {}) {
      const o = { timer, tick, target: opts.target ?? accent.target, accent, ...(opts.window ? { window: opts.window } : {}) };
      qa.bg(T.pre.ctx); qa.bg(T.cand.ctx); qa.bg(T.base.ctx);
      if (opts.transform) { const tr = opts.transform; for (const k of ['pre', 'cand', 'base']) T[k].ctx.setTransform(...tr); }
      window.Pre.drawCounterTiming(T.pre.ctx, o);
      window.Cand.drawCounterTiming(T.cand.ctx, o);
      window.Base.drawCounterTiming(T.base.ctx, o);
      T.snaps = { pre: qa.snap(T.pre.ctx), cand: qa.snap(T.cand.ctx), base: qa.snap(T.base.ctx) };
      T.states = { pre: qa.state(T.pre.ctx), cand: qa.state(T.cand.ctx), base: qa.state(T.base.ctx) };
    }
    function compare(T, tag, allowBaseDiff = true) {
      const pv = qa.diffData(T.snaps.cand, T.snaps.pre);
      const bv = qa.diffData(T.snaps.cand, T.snaps.base);
      const st = { candVsPre: JSON.stringify(T.states.cand) === JSON.stringify(T.states.pre), candVsBase: JSON.stringify(T.states.cand) === JSON.stringify(T.states.base) };
      const row = { tag, candVsPre: pv, candVsBase: bv, stateCandVsPre: st.candVsPre, stateCandVsBase: st.candVsBase };
      out.diffs.push(row);
      return row;
    }
    function resetCaches() { window.Pre.counterLabelTextCache.reset(); window.Cand.counterLabelTextCache.reset(); window.Pre.counterTimeTextCache.reset(); window.Cand.counterTimeTextCache.reset(); }
    const cssW = cfg.css ?? null;
    const cssH = cfg.css ? Math.round(cfg.css * 480 / cfg.viewport.width) : null;
    if (cssW) { out.cssBox = [cssW, cssH]; }

    // ── C1 정상 최초 호출(4보스) ──
    resetCaches();
    {
      const T = mkTriple(cssW, cssH);
      for (let i = 0; i < qa.ACCENTS.length; i += 1) drawAll(T, 260, i, qa.ACCENTS[i]);
      const row = compare(T, 'C1-normal-first-4boss');
      const sPre = window.Pre.counterLabelTextCache.stats(); const sCand = window.Cand.counterLabelTextCache.stats();
      out.subtests.C1 = { buildsPre: sPre.builds, buildsCand: sCand.builds, failuresPre: sPre.failures, failuresCand: sCand.failures, transientCand: sCand.transientFallbacks, row };
    }
    // ── C2 최초 1프레임 흔들림 + 정상 복귀 ──
    resetCaches();
    let ref1 = null;
    {
      const T0 = mkTriple(cssW, cssH); const a = qa.ACCENTS[0];
      drawAll(T0, 260, 1, a); // 기존 정상 캐시 경로 기준(스프라이트 생성 프레임)
      ref1 = { pre: T0.snaps.pre, cand: T0.snaps.cand };
    }
    resetCaches();
    {
      const T = mkTriple(cssW, cssH); const a = qa.ACCENTS[0];
      drawAll(T, 260, 0, a, { transform: [1, 0, 0, 1, 6, -4] });
      const shake = compare(T, 'C2-shake1f-frame');
      const statsAfterShake = { pre: window.Pre.counterLabelTextCache.stats(), cand: window.Cand.counterLabelTextCache.stats() };
      drawAll(T, 260, 1, a); const recover = compare(T, 'C2-recover-first');
      const recoverVsNormalRef = { candVsPreNormal: qa.diffData(T.snaps.cand, ref1.pre), candVsCandNormal: qa.diffData(T.snaps.cand, ref1.cand), preShakenVsPreNormal: qa.diffData(T.snaps.pre, ref1.pre) };
      drawAll(T, 260, 2, a); const reuse = compare(T, 'C2-reuse');
      const sPre = window.Pre.counterLabelTextCache.stats(); const sCand = window.Cand.counterLabelTextCache.stats();
      out.subtests.C2 = { shake, recover, reuse, recoverVsNormalRef, statsAfterShake: { preFailures: statsAfterShake.pre.failures, candFailures: statsAfterShake.cand.failures, candTransient: statsAfterShake.cand.transientFallbacks }, final: { pre: { builds: sPre.builds, entries: sPre.entries, failures: sPre.failures }, cand: { builds: sCand.builds, entries: sCand.entries, failures: sCand.failures, transientFallbacks: sCand.transientFallbacks } } };
    }
    // ── C3 최초 5프레임 흔들림 + 정상 복귀 ──
    resetCaches();
    let ref5 = null;
    {
      const T0 = mkTriple(cssW, cssH); const a = qa.ACCENTS[1];
      drawAll(T0, 260, 5, a);
      ref5 = { pre: T0.snaps.pre, cand: T0.snaps.cand };
    }
    resetCaches();
    {
      const T = mkTriple(cssW, cssH); const a = qa.ACCENTS[1];
      for (let i = 0; i < 5; i += 1) drawAll(T, 260, i, a, { transform: [1, 0, 0, 1, 6, -4] });
      const shake5 = compare(T, 'C3-shake5f-frame5');
      drawAll(T, 260, 5, a); const recover = compare(T, 'C3-recover-first');
      const recoverVsNormalRef = { candVsPreNormal: qa.diffData(T.snaps.cand, ref5.pre), candVsCandNormal: qa.diffData(T.snaps.cand, ref5.cand), preShakenVsPreNormal: qa.diffData(T.snaps.pre, ref5.pre) };
      drawAll(T, 260, 6, a); const reuse = compare(T, 'C3-reuse');
      const sPre = window.Pre.counterLabelTextCache.stats(); const sCand = window.Cand.counterLabelTextCache.stats();
      out.subtests.C3 = { shake5, recover, reuse, recoverVsNormalRef, final: { pre: { builds: sPre.builds, failures: sPre.failures, entries: sPre.entries }, cand: { builds: sCand.builds, failures: sCand.failures, entries: sCand.entries, transientFallbacks: sCand.transientFallbacks } } };
    }
    // ── C4 4보스 스윕(일반↔완벽 전환) + 조준 대상 이동(이동 조건) — cand vs pre 픽셀 0, cand vs base AA≤8, 라벨 영역 외 0 ──
    resetCaches();
    {
      const T = mkTriple(cssW, cssH);
      const acc = [];
      for (const a of qa.ACCENTS) {
        for (let t = 270; t >= 1; t -= 3) { drawAll(T, t, 270 - t, { ...a, target: { ...a.target, x: a.target.x + ((t % 9) - 4), y: a.target.y + ((t % 5) - 2) } }); acc.push({ pre: qa.diffData(T.snaps.cand, T.snaps.pre), base: qa.diffData(T.snaps.cand, T.snaps.base) }); }
      }
      const maxPre = Math.max(...acc.map((x) => x.pre.max)); const maxBase = Math.max(...acc.map((x) => x.base.max));
      const gt8 = acc.reduce((s, x) => s + x.base.gt8, 0); const outside = Math.max(...acc.map((x) => x.base.outside));
      const stBad = acc.filter((_, i) => false).length;
      out.subtests.C4 = { frames: acc.length, candVsPreMax: maxPre, candVsBaseMax: maxBase, candVsBaseGt8: gt8, candVsBaseOutsideLabelMax: outside, stateCandVsPre: JSON.stringify(T.states.cand) === JSON.stringify(T.states.pre), stateCandVsBase: JSON.stringify(T.states.cand) === JSON.stringify(T.states.base) };
    }
    // ── C5 미러 쉬움 300f 반격 창 + 일반/완벽 전환 ──
    resetCaches();
    {
      const T = mkTriple(cssW, cssH); const a = qa.ACCENTS[3];
      const acc = [];
      for (let t = 300; t >= 1; t -= 5) { drawAll(T, t, 300 - t, a, { window: 300 }); acc.push({ pre: qa.diffData(T.snaps.cand, T.snaps.pre), base: qa.diffData(T.snaps.cand, T.snaps.base) }); }
      out.subtests.C5 = { frames: acc.length, candVsPreMax: Math.max(...acc.map((x) => x.pre.max)), candVsBaseMax: Math.max(...acc.map((x) => x.base.max)), candVsBaseGt8: acc.reduce((s, x) => s + x.base.gt8, 0), candVsBaseOutsideLabelMax: Math.max(...acc.map((x) => x.base.outside)) };
    }
    // ── C6 화면 연출 OFF(흔들림 없음) + 무적 tick 변화 ──
    resetCaches();
    {
      const T = mkTriple(cssW, cssH); const a = qa.ACCENTS[2];
      const acc = [];
      for (let tick = 0; tick < 40; tick += 1) { drawAll(T, 200, tick * 3, a); acc.push({ pre: qa.diffData(T.snaps.cand, T.snaps.pre).max, base: qa.diffData(T.snaps.cand, T.snaps.base).gt8 }); }
      out.subtests.C6 = { frames: acc.length, candVsPreMax: Math.max(...acc.map((x) => x.pre)), candVsBaseGt8: acc.reduce((s, x) => s + x.base, 0), stateCandVsBase: JSON.stringify(T.states.cand) === JSON.stringify(T.states.base) };
    }
    // ── C7 컨텍스트 상태 비누출: 흔들림·복귀·전환 후 14항 cand==pre==base ──
    resetCaches();
    {
      const T = mkTriple(cssW, cssH); const a = qa.ACCENTS[0];
      const bad = [];
      for (const [phase, timer, tick, trans] of [['normal', 200, 3, null], ['perfect', 100, 5, null], ['shake', 100, 6, [1, 0, 0, 1, 6, -4]], ['recover', 100, 7, [1, 0, 0, 1, 0, 0]], ['normal2', 200, 8, null]]) {
        drawAll(T, timer, tick, a, trans ? { transform: trans } : {});
        if (JSON.stringify(T.states.cand) !== JSON.stringify(T.states.pre)) bad.push({ phase, vs: 'pre', cand: T.states.cand, pre: T.states.pre });
        if (JSON.stringify(T.states.cand) !== JSON.stringify(T.states.base)) bad.push({ phase, vs: 'base', cand: T.states.cand, base: T.states.base });
      }
      out.subtests.C7 = { phases: 5, badCount: bad.length, bad: bad.slice(0, 2) };
    }
    return out;
  }, cfg);
  await context.close();
  return res;
}

const MATRIX = [
  { name: 'dpr1-desktop', dpr: 1, viewport: { width: 1280, height: 800 } },
  { name: 'dpr1.25', dpr: 1.25, viewport: { width: 1280, height: 800 } },
  { name: 'dpr1.5', dpr: 1.5, viewport: { width: 1280, height: 800 } },
  { name: 'dpr2-mobile390', dpr: 2, viewport: { width: 390, height: 844 } },
  { name: 'dpr3', dpr: 3, viewport: { width: 768, height: 1024 } },
  { name: 'viewport320-dpr2', dpr: 2, viewport: { width: 320, height: 568 } },
  { name: 'viewport768-dpr1', dpr: 1, viewport: { width: 768, height: 1024 } },
  { name: 'viewport390-dpr1', dpr: 1, viewport: { width: 390, height: 844 } },
  { name: 'viewport1280-dpr2', dpr: 2, viewport: { width: 1280, height: 800 } },
];
for (const m of MATRIX) {
  const r = await runCase(m);
  report.cases[m.name] = r;
  const s = r.subtests;
  const c1 = s.C1.row; const c2 = s.C2; const c3 = s.C3;
  const okState = (row) => row.stateCandVsPre && row.stateCandVsBase;
  check(`${m.name} C1 정상 최초 4보스: cand==pre 픽셀 0·AA≤8/Δ>8 0·상태 동일·빌드 4/실패 0`, c1.candVsPre.diffPx === 0 && c1.candVsBase.max <= 8 && c1.candVsBase.gt8 === 0 && okState(c1) && s.C1.buildsPre === 4 && s.C1.buildsCand === 4 && s.C1.failuresCand === 0, { c1: { candVsPre: c1.candVsPre, candVsBase: c1.candVsBase }, s1: s.C1 });
  check(`${m.name} C2 1f 흔들림: 흔들림 프레임 cand==base 0px·cand==pre 0px / 복귀 후 정상 캐시(pre)와 cand 0px·base AA≤8 / cand builds 1·failures 0·transient 1`, c2.shake.candVsBase.diffPx === 0 && c2.shake.candVsPre.diffPx === 0 && c2.recoverVsNormalRef.candVsPreNormal.diffPx === 0 && c2.recoverVsNormalRef.candVsCandNormal.diffPx === 0 && c2.recoverVsNormalRef.preShakenVsPreNormal.diffPx === 0 && c2.recover.candVsBase.max <= 8 && c2.recover.candVsBase.gt8 === 0 && c2.final.cand.builds === 1 && c2.final.cand.failures === 0 && c2.final.cand.transientFallbacks === 1 && c2.final.pre.failures === 0 && c2.final.pre.builds === 1, c2);
  check(`${m.name} C3 5f 흔들림: 흔들림 cand==base 0px·cand==pre 0px / 복귀 후 정상 캐시(pre)와 cand 0px·base AA≤8 / cand builds 1·failures 0·transient 5`, c3.shake5.candVsBase.diffPx === 0 && c3.shake5.candVsPre.diffPx === 0 && c3.recoverVsNormalRef.candVsPreNormal.diffPx === 0 && c3.recoverVsNormalRef.candVsCandNormal.diffPx === 0 && c3.recoverVsNormalRef.preShakenVsPreNormal.diffPx === 0 && c3.recover.candVsBase.max <= 8 && c3.recover.candVsBase.gt8 === 0 && c3.final.cand.builds === 1 && c3.final.cand.failures === 0 && c3.final.cand.transientFallbacks === 5 && c3.final.pre.failures === 0 && c3.final.pre.builds === 1, c3);
  check(`${m.name} C4 4보스 스윕+이동: cand==pre max 0 / cand vs base ≤8·Δ>8 0·라벨 영역 외 0·상태 cand==base`, s.C4.candVsPreMax === 0 && s.C4.candVsBaseMax <= 8 && s.C4.candVsBaseGt8 === 0 && s.C4.candVsBaseOutsideLabelMax === 0 && s.C4.stateCandVsPre && s.C4.stateCandVsBase, s.C4);
  check(`${m.name} C5 미러 쉬움 300f: cand==pre 0 / cand vs base ≤8·Δ>8 0·라벨 영역 외 0`, s.C5.candVsPreMax === 0 && s.C5.candVsBaseMax <= 8 && s.C5.candVsBaseGt8 === 0 && s.C5.candVsBaseOutsideLabelMax === 0, s.C5);
  check(`${m.name} C6 연출 OFF/tick 변화: cand==pre 0·base Δ>8 0·상태 동일`, s.C6.candVsPreMax === 0 && s.C6.candVsBaseGt8 === 0 && s.C6.stateCandVsBase, s.C6);
  check(`${m.name} C7 컨텍스트 상태 14종 비누출(정상·완벽·흔들림·복귀·전환)`, s.C7.badCount === 0, s.C7);
}

await browser.close(); qaServer.close();
report.passed = passed; report.failed = failed;
report.notes.push('pre = Beta 6.4.4 96f96d6 소스(/workspace/BBS_beta_644_release_cmd041, CMD-040 수정 포함) · cand = CMD-043 B4a 수정 후 · base = /workspace/_cmd012_base 순수 fillText.');
report.notes.push('라벨 영역 = x 180..300, y 395..465 (480×480 백킹) — 스프라이트 실제 범위(y 407..451)와 그림자 여유 포함.');
report.notes.push('C2/C3 흔들림 복귀는 pre·cand 모두 CMD-040 계약으로 정상 복구(양쪽 failures 0·transient 1/5) — CMD-043은 예외 계수 경로만 변경하므로 전 경로 cand==pre 0px.');
fs.writeFileSync(OUT, `${JSON.stringify(report, null, 2)}\n`);
console.log(`\n${failed === 0 ? '✓' : '✗'} P3 isolated equivalence ${passed} / ${failed}`);
process.exit(failed === 0 ? 0 : 1);
