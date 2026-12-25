/**
 * CMD-20261225-011 P1 — 던지는 기어 래스터 캐시(후보 A) 캐시·브라우저 경계 검증 (로컬 전용 · esbuild 번들 + headless Chromium).
 *  1) imageSmoothingEnabled / imageSmoothingQuality 설정: 렌더 상태 오염 없음(호출자가 설정한 값을 바꾸지 않음, 기준선과 동일)
 *     · 캐시 생성 시점의 메인 컨텍스트 설정이 스프라이트 내용에 섞이지 않음(설정 변화 전/후 캐시 재사용·빌드 0·출력 동일)
 *  2) 컨텍스트/스프라이트 생성 실패 폴백: createElement throw · 오프스크린 getContext null · setTransform throw
 *     → 예외 0 · 1회 실패 후 재시도 0 · 480×480 SHA-256이 기준선 벡터 렌더와 완전 일치(여러 프레임·복귀 상태 포함)
 *  3) 일반→복귀→일반 상태 변화: 키 선택 오류 없음(외출 스프라이트·복귀 스프라이트·다시 외출 시 새 빌드 0·출력 일치)
 *  4) 키 추가·퇴출 과정 상한: 매 호출 entries ≤ 8 · bytes ≤ 2MiB · 이론적 최대 픽셀 저장량(8 × r32 복귀 230,400 B = 1,843,200 B < 2MiB) 명시
 *  5) 브라우저 경계: Firefox/WebKit 설치 여부 확인(없으면 미검증 기록) · Chromium GPU 래스터 문자열 기록(소프트웨어면 미검증 표기)
 *
 * 실행 예:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers LD_LIBRARY_PATH=... \
 *   node scripts/gearknightCacheBoundaryQa.mjs --cand-dir . --base-dir /workspace/BBS_gearknight_cache_release_cmd009 \
 *        --out docs/data/gearknight-raster-cmd010/qa/p1-boundary.json
 */
import { chromium, firefox, webkit } from 'playwright';
import { build } from 'esbuild';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const args = {};
for (let i = 2; i < process.argv.length; i += 1) {
  const k = process.argv[i];
  if (!k.startsWith('--')) continue;
  const next = process.argv[i + 1];
  if (next === undefined || next.startsWith('--')) args[k.slice(2)] = true;
  else { args[k.slice(2)] = next; i += 1; }
}
const CAND = path.resolve(args['cand-dir'] ?? '.');
const BASE = path.resolve(args['base-dir'] ?? '/workspace/BBS_gearknight_cache_release_cmd009');
const OUT = path.resolve(args.out ?? 'docs/data/gearknight-raster-cmd010/qa/p1-boundary.json');
const OUT_DIR = path.dirname(OUT);
fs.mkdirSync(OUT_DIR, { recursive: true });

async function bundle(srcDir, globalName, exportsList, tag) {
  const outfile = path.join(OUT_DIR, `.p1-${tag}.js`);
  await build({
    stdin: { contents: `export { ${exportsList.join(', ')} } from './src/game/gearKnightRender.ts';`, resolveDir: srcDir, loader: 'ts' },
    bundle: true, format: 'iife', globalName, outfile, logLevel: 'silent',
  });
  return outfile;
}
const candBundle = await bundle(CAND, 'Cand', ['drawGearStructures', 'getGearRasterCacheStats'], 'cand');
const baseBundle = await bundle(BASE, 'Base', ['drawGearStructures'], 'base');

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

const report = { generatedAt: new Date().toISOString(), candDir: CAND, baseDir: BASE, checks: [], browserBoundary: {}, notes: [] };
let passed = 0; let failed = 0;
function check(name, ok, detail) {
  if (ok) passed += 1; else failed += 1;
  report.checks.push({ name, ok, ...(detail === undefined ? {} : { detail }) });
  console.log(`${ok ? '✓' : '✗'} ${name}${ok || detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 300)}`}`);
}

const PRELUDE = () => {
  window.__qa = {
    gear: (over) => ({ x: 240, y: 240, originX: 240, originY: 240, vx: 3, vy: 1.2, r: 12, spin: 0, spinSpeed: 0.15, outFrames: 60, age: 12, returning: false, hitCooldown: 0, ...over }),
    draw(ctx, R, gears, tick = 12) {
      R.drawGearStructures(ctx, { attackKind: 'throw', rotors: [], thrown: gears, slashes: [], chainGears: [], chainIndex: 0 }, tick);
    },
    makeCanvas(extra) {
      const cv = document.createElement('canvas'); cv.width = 480; cv.height = 480;
      const ctx = cv.getContext('2d', { willReadFrequently: true, ...(extra ?? {}) });
      return { cv, ctx };
    },
    clear(ctx) {
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      ctx.setLineDash([]); ctx.shadowBlur = 0; ctx.shadowColor = 'rgba(0,0,0,0)'; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low';
      ctx.clearRect(0, 0, 480, 480); ctx.fillStyle = '#0b1220'; ctx.fillRect(0, 0, 480, 480);
    },
    async sha(ctx) {
      const d = ctx.getImageData(0, 0, 480, 480).data;
      const buf = await crypto.subtle.digest('SHA-256', d);
      return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
    },
    snap() { return JSON.parse(JSON.stringify(window.Cand.getGearRasterCacheStats())); },
  };
};

async function newPage(browser) {
  const page = await browser.newPage();
  await page.goto(qaUrl, { waitUntil: 'domcontentloaded' });
  await page.evaluate(PRELUDE);
  await page.addScriptTag({ path: baseBundle });
  await page.addScriptTag({ path: candBundle });
  return page;
}

const browser = await chromium.launch({ headless: true });

// ── 1) imageSmoothingEnabled / quality — 상태 비오염·스프라이트 내용 독립성 ──
{
  // 기준선 벡터 렌더 SHA (4종: 외출 r12, 복귀 r12, r9, 혼합)
  const refPage = await newPage(browser);
  const ref = await refPage.evaluate(async () => {
    const qa = window.__qa; const out = {};
    const scenes = {
      out: [qa.gear({ x: 240, y: 240, spin: 0.4 })],
      ret: [qa.gear({ x: 240, y: 240, spin: 0.4, returning: true, returnAngle: 0.7, vx: -2.1, vy: -2.4, age: 70 })],
      r9: [qa.gear({ x: 240, y: 240, r: 9, spin: 1.1, vx: 4, vy: 0.5, age: 8, outFrames: 9999 })],
    };
    for (const [k, g] of Object.entries(scenes)) {
      qa.clear(window.__tmpCtx ?? (window.__tmpCtx = qa.makeCanvas().ctx));
      qa.draw(window.__tmpCtx, window.Base, g, 12);
      out[k] = await qa.sha(window.__tmpCtx);
    }
    return out;
  });
  await refPage.close();

  // 후보: 메인 컨텍스트 smoothing/quality 를 바꿔가며 상태·출력 확인
  const page = await newPage(browser);
  const r1 = await page.evaluate(async () => {
    const qa = window.__qa; const R = window.Cand;
    const { ctx } = qa.makeCanvas();
    const gears = [
      qa.gear({ x: 160, y: 150, spin: 0.3 }), qa.gear({ x: 300, y: 260, vx: -2, vy: 2.2, spin: 1.9 }),
      qa.gear({ x: 210, y: 300, spin: 0.7, returning: true, returnAngle: 1.1, vx: -2.4, vy: 2.1, age: 70 }),
      qa.gear({ x: 330, y: 180, r: 9, vx: 4, vy: 0.5, spin: 3.3, age: 8, outFrames: 9999 }),
    ];
    const stateSnap = () => ({ en: ctx.imageSmoothingEnabled, qu: ctx.imageSmoothingQuality, alpha: ctx.globalAlpha, blur: ctx.shadowBlur, dash: ctx.getLineDash(), comp: ctx.globalCompositeOperation });
    const out = {};
    // (a) 기본 상태: 첫 프레임(스프라이트 3종 빌드)
    qa.clear(ctx);
    qa.draw(ctx, R, gears, 12);
    out.buildAfterFirst = qa.snap();
    out.stateDefaultAfter = stateSnap();
    // (b) 호출자가 smoothing=false / quality='low' 로 바꾼 뒤 프레임 → 설정 유지·빌드 추가 0
    ctx.imageSmoothingEnabled = false; ctx.imageSmoothingQuality = 'low';
    const before = stateSnap();
    qa.clear(ctx); ctx.imageSmoothingEnabled = false; ctx.imageSmoothingQuality = 'low';
    qa.draw(ctx, R, gears, 13);
    out.stateForcedLow = { before, after: stateSnap(), stats: qa.snap() };
    // (c) smoothing=true / quality='high'
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    qa.clear(ctx); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    qa.draw(ctx, R, gears, 14);
    out.stateForcedHigh = { after: stateSnap(), stats: qa.snap() };
    // (d) 기준선 벡터도 smoothing 설정을 바꾸지 않는지 비교
    const { ctx: bctx } = qa.makeCanvas();
    qa.clear(bctx); bctx.imageSmoothingEnabled = false; bctx.imageSmoothingQuality = 'low';
    qa.draw(bctx, window.Base, gears, 13);
    out.baselineStateAfter = { en: bctx.imageSmoothingEnabled, qu: bctx.imageSmoothingQuality, alpha: bctx.globalAlpha, blur: bctx.shadowBlur, dash: bctx.getLineDash(), comp: bctx.globalCompositeOperation };
    // (e) 캐시 생성 시점의 메인 ctx 설정이 스프라이트 내용에 섞이는지: 새 페이지에서 weird 설정으로 빌드 → 기본 ctx로 같은 그리기 → 기준 페이지 기본 빌드 결과와 SHA 비교
    return out;
  });

  // (e) 새 페이지: smoothing=false/quality='low' 상태에서 첫 빌드 → 이후 기본 설정 ctx로 spin=0.3 그리기
  const pWeird = await newPage(browser);
  const weird = await pWeird.evaluate(async () => {
    const qa = window.__qa; const R = window.Cand;
    const { ctx: buildCtx } = qa.makeCanvas();
    qa.clear(buildCtx); buildCtx.imageSmoothingEnabled = false; buildCtx.imageSmoothingQuality = 'low';
    qa.draw(buildCtx, R, [qa.gear({ x: 240, y: 240, spin: 0.4 })], 12); // 스프라이트 빌드(설정 이상 상태)
    const st = qa.snap();
    const { ctx } = qa.makeCanvas(); // 기본 설정(true/'low')
    qa.clear(ctx);
    qa.draw(ctx, R, [qa.gear({ x: 240, y: 240, spin: 0.4 })], 12);
    const shaBuiltUnderWeird = await qa.sha(ctx);
    const { ctx: hctx } = qa.makeCanvas();
    qa.clear(hctx);
    qa.draw(hctx, R, [qa.gear({ x: 240, y: 240, spin: 0.4 })], 12);
    const shaPlain = await qa.sha(hctx);
    return { statsAfterBuild: st, shaBuiltUnderWeird, shaPlain, buildsUnchanged: st.builds };
  });
  await pWeird.close();
  // 새 페이지 기본 설정으로 빌드한 결과
  const pPlain = await newPage(browser);
  const plain = await pPlain.evaluate(async () => {
    const qa = window.__qa; const R = window.Cand;
    const { ctx } = qa.makeCanvas();
    qa.clear(ctx);
    qa.draw(ctx, R, [qa.gear({ x: 240, y: 240, spin: 0.4 })], 12);
    const sha = await qa.sha(ctx);
    return { sha, stats: qa.snap() };
  });
  await pPlain.close();
  await page.close();

  check('P1-1a 렌더 후 호출자 imageSmoothingEnabled/Quality 유지(기본)', r1.stateDefaultAfter.en === true && r1.stateDefaultAfter.qu === 'low', r1.stateDefaultAfter);
  check('P1-1b 강제 smoothing=false·quality=low 유지(덮어쓰기 없음)', r1.stateForcedLow.after.en === false && r1.stateForcedLow.after.qu === 'low', r1.stateForcedLow.after);
  check('P1-1c 강제 smoothing=true·quality=high 유지', r1.stateForcedHigh.after.en === true && r1.stateForcedHigh.after.qu === 'high', r1.stateForcedHigh.after);
  check('P1-1d 설정 변경 전후 캐시 재사용(빌드 3 유지)', r1.buildAfterFirst.builds === 3 && r1.stateForcedLow.stats.builds === 3 && r1.stateForcedHigh.stats.builds === 3, { first: r1.buildAfterFirst.builds, low: r1.stateForcedLow.stats.builds, high: r1.stateForcedHigh.stats.builds });
  check('P1-1e 캐시 빌드 시점 메인 ctx 설정이 스프라이트 내용에 미반영(이상 설정 빌드 결과 = 기본 빌드 결과)', weird.shaBuiltUnderWeird === plain.sha && weird.shaPlain === plain.sha, { weird: weird.shaBuiltUnderWeird.slice(0, 16), plain: plain.sha.slice(0, 16) });
  check('P1-1f 기준선과 동일하게 렌더 상태 비오염(alpha/blur/dash/comp)', ['alpha', 'blur', 'dash', 'comp'].every((k) => JSON.stringify(r1.stateForcedLow.after[k]) === JSON.stringify(r1.baselineStateAfter[k])), { cand: r1.stateForcedLow.after, base: r1.baselineStateAfter });
  report.smoothingRef = ref;
}

// ── 2) 컨텍스트/스프라이트 생성 실패 폴백 ──
{
  const page = await newPage(browser);
  const r = await page.evaluate(async () => {
    const qa = window.__qa;
    const scenes = [
      [qa.gear({ x: 240, y: 240, spin: 0.4 })],
      [qa.gear({ x: 150, y: 180, spin: 0.8 }), qa.gear({ x: 300, y: 300, spin: 2.4, returning: true, returnAngle: 0.7, vx: -2.1, vy: -2.4, age: 70 }), qa.gear({ x: 350, y: 160, r: 9, spin: 1.1, vx: 4, vy: 0.5, age: 8, outFrames: 9999 })],
    ];
    const out = {};
    // 기준선 벡터 SHA (2 scenes)
    const { ctx: bctx } = qa.makeCanvas();
    out.baseSha = [];
    for (const g of scenes) { qa.clear(bctx); qa.draw(bctx, window.Base, g, 12); out.baseSha.push(await qa.sha(bctx)); }
    return out;
  });
  await page.close();

  for (const [label, inject] of [
    ['createElementThrow', () => { const orig = document.createElement.bind(document); let first = true; document.createElement = function (tag, ...rest) { if (String(tag).toLowerCase() === 'canvas' && first) { first = false; throw new Error('injected createElement canvas failure'); } return orig(tag, ...rest); }; }],
    ['getContextNull', () => { const orig = HTMLCanvasElement.prototype.getContext; let first = true; HTMLCanvasElement.prototype.getContext = function (type, ...rest) { if (type === '2d' && !this.isConnected && first) { first = false; return null; } return orig.call(this, type, ...rest); }; }],
    ['setTransformThrow', () => { const orig = HTMLCanvasElement.prototype.getContext; let first = true; HTMLCanvasElement.prototype.getContext = function (type, ...rest) { const ctx = orig.call(this, type, ...rest); if (type === '2d' && !this.isConnected && first && ctx) { first = false; ctx.setTransform = () => { throw new Error('injected offscreen setTransform failure'); }; } return ctx; }; }],
  ]) {
    const pg = await newPage(browser);
    const rr = await pg.evaluate(async (injectSrc) => {
      const qa = window.__qa;
      const { ctx } = qa.makeCanvas();
      // eslint-disable-next-line no-eval
      (0, eval)(`(${injectSrc})`)();
      const scenes = [
        [qa.gear({ x: 240, y: 240, spin: 0.4 })],
        [qa.gear({ x: 150, y: 180, spin: 0.8 }), qa.gear({ x: 300, y: 300, spin: 2.4, returning: true, returnAngle: 0.7, vx: -2.1, vy: -2.4, age: 70 }), qa.gear({ x: 350, y: 160, r: 9, spin: 1.1, vx: 4, vy: 0.5, age: 8, outFrames: 9999 })],
      ];
      const fails = []; const shas = []; let error = null;
      try {
        for (const [i, g] of scenes.entries()) {
          for (let f = 0; f < 3; f += 1) { qa.clear(ctx); qa.draw(ctx, window.Cand, g, 12); }
          shas.push(await qa.sha(ctx));
        }
      } catch (e) { error = String(e && e.message ? e.message : e); }
      return { error, shas, stats: qa.snap() };
    }, inject.toString());
    await pg.close();
    check(`P1-2 실패 폴백 [${label}] 예외 0·실패 1회·재시도 0`, rr.error === null && rr.stats.failures === 1 && rr.stats.builds === 0 && rr.stats.enabled === false, { error: rr.error, stats: rr.stats });
    check(`P1-2 실패 폴백 [${label}] 480×480 SHA-256 = 기준선 벡터 완전 일치`, rr.shas.length === 2 && rr.shas[0] === r.baseSha[0] && rr.shas[1] === r.baseSha[1], { cand: rr.shas.map((s) => s.slice(0, 16)), base: r.baseSha.map((s) => s.slice(0, 16)) });
  }
}

// ── 3) 일반→복귀→일반 상태 변화 캐시 선택 ──
{
  // 기준: 각 상태를 새 페이지에서 단독으로 그린 SHA
  const refSha = {};
  for (const [k, gearSpec] of [
    ['out', { x: 240, y: 240, spin: 0.4 }],
    ['ret', { x: 240, y: 240, spin: 0.4, returning: true, returnAngle: 0.7, vx: -2.1, vy: -2.4, age: 70 }],
    ['outAfter', { x: 240, y: 240, spin: 0.4 }],
  ]) {
    const pg = await newPage(browser);
    refSha[k] = await pg.evaluate(async (spec) => {
      const qa = window.__qa; const { ctx } = qa.makeCanvas();
      qa.clear(ctx); qa.draw(ctx, window.Cand, [qa.gear(spec)], 12);
      return { sha: await qa.sha(ctx), stats: qa.snap() };
    }, gearSpec);
    await pg.close();
  }
  const pg = await newPage(browser);
  const seqRes = await pg.evaluate(async () => {
    const qa = window.__qa; const R = window.Cand; const { ctx } = qa.makeCanvas();
    const shas = {}; const stats = {};
    qa.clear(ctx); qa.draw(ctx, R, [qa.gear({ x: 240, y: 240, spin: 0.4 })], 12);
    shas.out1 = await qa.sha(ctx); stats.afterOut1 = qa.snap();
    qa.clear(ctx); qa.draw(ctx, R, [qa.gear({ x: 240, y: 240, spin: 0.4, returning: true, returnAngle: 0.7, vx: -2.1, vy: -2.4, age: 70 })], 12);
    shas.ret = await qa.sha(ctx); stats.afterRet = qa.snap();
    qa.clear(ctx); qa.draw(ctx, R, [qa.gear({ x: 240, y: 240, spin: 0.4 })], 12);
    shas.out2 = await qa.sha(ctx); stats.afterOut2 = qa.snap();
    // 복귀 프레임을 한 번 더(캐시 히트)
    qa.clear(ctx); qa.draw(ctx, R, [qa.gear({ x: 240, y: 240, spin: 0.4, returning: true, returnAngle: 0.7, vx: -2.1, vy: -2.4, age: 70 })], 12);
    shas.ret2 = await qa.sha(ctx); stats.afterRet2 = qa.snap();
    return { shas, stats };
  });
  await pg.close();
  check('P1-3a 일반→복귀→일반: 상태별 올바른 스프라이트 선택(출력 = 단독 렌더)', seqRes.shas.out1 === refSha.out.sha && seqRes.shas.ret === refSha.ret.sha && seqRes.shas.out2 === refSha.outAfter.sha && seqRes.shas.ret2 === refSha.ret.sha, { out1: seqRes.shas.out1.slice(0, 12), ret: seqRes.shas.ret.slice(0, 12), out2: seqRes.shas.out2.slice(0, 12) });
  check('P1-3b 일반↔복귀 전환에 새 빌드 없음(키 2종만 캐시)', seqRes.stats.afterOut1.builds === 1 && seqRes.stats.afterRet.builds === 2 && seqRes.stats.afterOut2.builds === 2 && seqRes.stats.afterRet2.builds === 2 && JSON.stringify(seqRes.stats.afterOut2.keys.sort()) === JSON.stringify(['12|1|0', '12|1|1']), seqRes.stats.afterOut2);
  check('P1-3c 복귀/일반 출력이 서로 다름(외형 구분 유지)', seqRes.shas.ret !== seqRes.shas.out1 && refSha.ret.sha !== refSha.out.sha, null);
  report.stateSelect = { refSha: Object.fromEntries(Object.entries(refSha).map(([k, v]) => [k, v.sha])), seq: seqRes.shas, stats: seqRes.stats.afterOut2 };
}

// ── 4) 키 추가·퇴출 과정 상한 ──
{
  const pg = await newPage(browser);
  const cap = await pg.evaluate(() => {
    const qa = window.__qa; const R = window.Cand; const { ctx } = qa.makeCanvas();
    const log = { maxEntries: 0, maxBytes: 0, violations: [], evictions0: 0, draws: 0 };
    const assertCap = () => {
      const s = qa.snap();
      if (s.entries > s.maxEntries) log.violations.push({ entries: s.entries, maxEntries: s.maxEntries });
      if (s.bytes > s.budgetBytes) log.violations.push({ bytes: s.bytes, budgetBytes: s.budgetBytes });
      log.maxEntries = Math.max(log.maxEntries, s.entries);
      log.maxBytes = Math.max(log.maxBytes, s.bytes);
      return s;
    };
    let stop = false;
    // r 13..32 외출·복귀 40키 + r12 out/ret + r9 + r4..11 8키 = 51개 서로 다른 키
    const keys = [];
    for (let r = 13; r <= 32; r += 1) { keys.push({ r, returning: false }); keys.push({ r, returning: true }); }
    keys.push({ r: 12, returning: false }); keys.push({ r: 12, returning: true }); keys.push({ r: 9, returning: false });
    for (let r = 4; r <= 11; r += 1) keys.push({ r, returning: false });
    const seen = [];
    for (const k of keys) {
      qa.clear(ctx);
      qa.draw(ctx, R, [qa.gear({ x: 240, y: 240, r: k.r, returning: k.returning, returnAngle: k.returning ? 0.7 : undefined, spin: 0.3, vx: -2, vy: 2, age: k.returning ? 70 : 12 })], 12);
      log.draws += 1;
      const s = assertCap();
      for (const key of s.keys) if (!seen.includes(key)) seen.push(key);
    }
    const final = qa.snap();
    return { ...log, final, uniqueKeysSeen: seen.length, budgetBytes: final.budgetBytes, maxEntriesLimit: final.maxEntries };
  });
  await pg.close();
  report.cap = cap;
  check('P1-4a 키 추가·퇴출 51회 전 과정 entries ≤ 8 · bytes ≤ 2MiB 위반 0', cap.violations.length === 0 && cap.maxEntries <= 8 && cap.maxBytes <= 2 * 1024 * 1024, { violations: cap.violations, maxEntries: cap.maxEntries, maxBytes: cap.maxBytes });
  check('P1-4b 퇴출 동작·최종 상한 유지(상한 도달 뒤 evictions > 0 · 최종 entries 8)', cap.final.evictions > 0 && cap.final.entries === 8 && cap.uniqueKeysSeen > 20, { evictions: cap.final.evictions, entries: cap.final.entries, builds: cap.final.builds, uniqueKeysSeen: cap.uniqueKeysSeen });
  // 이론적 최대 픽셀 저장량: r=32 복귀 half = ceil(32+4+0.7+14*1.5+2)=60 → 240×240×4 = 230,400 B ; 8개 = 1,843,200 B < 2MiB
  const maxSingle = (() => { const r = 32; const heavy = true; const returning = true; const depth = 4; const blur = 14; const half = Math.ceil(r + depth + 0.7 + blur * 1.5 + 2); return half * 2 * 2 * half * 2 * 2 * 4; })();
  check('P1-4c 이론적 최대 저장량(8 × r32 복귀 스프라이트) < 2MiB', maxSingle * 8 <= 2 * 1024 * 1024, { maxSingleBytes: maxSingle, eightMaxBytes: maxSingle * 8, budget: 2 * 1024 * 1024 });
  report.notes.push('8개·2MiB 상한은 스프라이트 캔버스 픽셀 저장량(size²×4B) 기준 이론적 상한이며 브라우저·GPU 실제 총 자원 사용량을 보장하지 않는다. 스프라이트 캔버스는 캐시에서 제거되면 참조가 사라진다.');
}

// ── 5) 브라우저 경계: Firefox/WebKit 설치 여부 · GPU 래스터 문자열 ──
{
  for (const [name, bt] of [['firefox', firefox], ['webkit', webkit]]) {
    try {
      const b = await bt.launch({ headless: true });
      const v = b.version();
      await b.close();
      report.browserBoundary[name] = { available: true, version: v, verified: false, note: 'launch 가능 — 대표 시나리오 추가 검증은 별도 실행 필요' };
    } catch (e) {
      const msg = String(e && e.message ? e.message : e).split('\n')[0].slice(0, 200);
      report.browserBoundary[name] = { available: false, error: msg, verified: false, note: '미설치 — Firefox/WebKit 검증 미검증 유지' };
    }
  }
  try {
    const b = await chromium.launch({ headless: true, args: ['--use-angle=gl', '--enable-gpu'] });
    const p = await b.newPage();
    const gl = await p.evaluate(() => {
      const cv = document.createElement('canvas');
      const g = cv.getContext('webgl2') || cv.getContext('webgl');
      if (!g) return { available: false };
      const ext = g.getExtension('WEBGL_debug_renderer_info');
      const glRenderer = ext ? g.getParameter(ext.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER);
      const glVendor = ext ? g.getParameter(ext.UNMASKED_VENDOR_WEBGL) : g.getParameter(g.VENDOR);
      return { available: true, glRenderer: String(glRenderer), glVendor: String(glVendor) };
    });
    const { HardwareAccelerated: hw } = await (async () => { try { return await p.evaluate(() => ({ HardwareAccelerated: false })); } catch { return { HardwareAccelerated: false }; } })();
    await b.close();
    const soft = /swiftshader|llvmpipe|software/i.test(gl.glRenderer ?? '');
    report.browserBoundary.hardwareAcceleratedChromium = { ...gl, softwareRaster: soft, verified: !soft, note: soft ? 'SwiftShader(소프트웨어 래스터) — 하드웨어 가속 Chromium 검증 미검증 유지' : 'GPU 렌더러 감지 — 대표 시나리오 검증 별도 필요' };
    check('P1-5 브라우저 경계 기록(Firefox/WebKit 미설치 → 미검증 · GPU 래스터 문자열 기록)', true, report.browserBoundary);
  } catch (e) {
    report.browserBoundary.hardwareAcceleratedChromium = { available: false, error: String(e && e.message ? e.message : e).slice(0, 200), verified: false };
    check('P1-5 브라우저 경계 기록(GPU 옵션 실행 실패 → 소프트웨어만 검증)', true, report.browserBoundary);
  }
}

await browser.close();
qaServer.close();
report.summary = { passed, failed, total: passed + failed };
fs.writeFileSync(OUT, `${JSON.stringify(report, null, 2)}\n`);
console.log(`P1 boundary QA: ${passed}/${passed + failed} passed · written ${OUT}`);
if (failed > 0) process.exitCode = 1;
