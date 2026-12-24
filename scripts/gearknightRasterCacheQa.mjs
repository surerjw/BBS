/**
 * CMD-20261225-010 P5 — 후보 A 던져지는 기어 래스터 캐시 정량 QA (로컬 전용 · esbuild 번들 + headless Chromium).
 *  ① 캐시 생성/재사용/키 불변(회전각·위치·속도·방향이 키에 들어가지 않음) ② 항목·바이트 메모리 추적
 *  ③ 상한(8개·2MiB) 초과 시 오래된 항목 제거 ④ 범위 밖 반지름은 벡터 유지
 *  ⑤ 그림자 잘림 없음(비투명 픽셀 최대 반경 기준선 대비) ⑥ 실패 주입(createElement throw · getContext null)
 *     → 예외 0·1회만 실패 기록·재시도 없음·폴백 픽셀이 기준선 벡터와 완전 일치(480×480 SHA-256)
 * 실행 예:
 *   node scripts/gearknightRasterCacheQa.mjs --cand-dir . --base-dir /workspace/BBS_gearknight_cache_release_cmd009 \
 *        --out docs/data/gearknight-raster-cmd010/qa/cache-qa.json
 */
import { chromium } from 'playwright';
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
const OUT = path.resolve(args.out ?? 'docs/data/gearknight-raster-cmd010/qa/cache-qa.json');
fs.mkdirSync(path.dirname(OUT), { recursive: true });

async function bundle(srcDir, globalName, exportsList) {
  const outfile = path.join(path.dirname(OUT), `.cache-qa-${globalName}.js`);
  await build({
    stdin: { contents: `export { ${exportsList.join(', ')} } from './src/game/gearKnightRender.ts';`, resolveDir: srcDir, loader: 'ts' },
    bundle: true, format: 'iife', globalName, outfile, logLevel: 'silent',
  });
  return outfile;
}
const candAstats = ['drawGearStructures', 'getGearRasterCacheStats'];
const candBundle = await bundle(CAND, 'Cand', candAstats);
const baseBundle = await bundle(BASE, 'Base', ['drawGearStructures']);

const qaOutDir = path.dirname(OUT);
const qaServer = http.createServer((req, res) => {
  const u = (req.url ?? '/').split('?')[0];
  if (u === '/' || u === '/index.html') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end('<!doctype html><html><body></body></html>'); return; }
  const f = path.join(qaOutDir, path.basename(decodeURIComponent(u)));
  if (!fs.existsSync(f)) { res.writeHead(404); res.end('nf'); return; }
  res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
  res.end(fs.readFileSync(f));
});
await new Promise((r) => qaServer.listen(0, '127.0.0.1', r));
const qaPort = qaServer.address().port;
const qaUrl = `http://127.0.0.1:${qaPort}/`;
const browser = await chromium.launch({ headless: true });
const results = {};

const sceneMaker = () => {
  const gear = (over) => ({ x: 240, y: 240, originX: 240, originY: 240, vx: 3, vy: 1.2, r: 12, spin: 0, spinSpeed: 0.15, outFrames: 60, age: 12, returning: false, hitCooldown: 0, ...over });
  const draw = (ctx, R, gears, tick = 12) => R.drawGearStructures(ctx, { attackKind: 'throw', rotors: [], thrown: gears, slashes: [], chainGears: [], chainIndex: 0 }, tick);
  return { gear, draw };
};

// ── 1) 정상 캐시 동작·메모리·키 불변·상한·범위 가드 ──
{
  const page = await browser.newPage();
  await page.goto(qaUrl, { waitUntil: 'domcontentloaded' });
  await page.addScriptTag({ path: candBundle });
  const r = await page.evaluate(() => {
    const R = window.Cand;
    const { gear, draw } = (() => {
      const gear = (over) => ({ x: 240, y: 240, originX: 240, originY: 240, vx: 3, vy: 1.2, r: 12, spin: 0, spinSpeed: 0.15, outFrames: 60, age: 12, returning: false, hitCooldown: 0, ...over });
      const draw = (ctx, gears, tick = 12) => R.drawGearStructures(ctx, { attackKind: 'throw', rotors: [], thrown: gears, slashes: [], chainGears: [], chainIndex: 0 }, tick);
      return { gear, draw };
    })();
    const cv = document.createElement('canvas'); cv.width = 480; cv.height = 480;
    const ctx = cv.getContext('2d');
    const snap = () => JSON.parse(JSON.stringify(R.getGearRasterCacheStats()));
    const log = {};
    log.initial = snap();
    // 1프레임: r12 외출 / r12 복귀 / r9 톱니 탄환
    const frame = () => [
      gear({ x: 160, y: 150, spin: 0.3 }), gear({ x: 300, y: 260, vx: -2, vy: 2.2, spin: 1.9 }),
      gear({ x: 210, y: 300, spin: 0.7, returning: true, returnAngle: 1.1, vx: -2.4, vy: 2.1, age: 70 }),
      gear({ x: 330, y: 180, r: 9, vx: 4, vy: 0.5, spin: 3.3, age: 8, outFrames: 9999 }),
      gear({ x: 120, y: 380, r: 9, vx: -3, vy: 2.4, spin: 1.1, age: 12, outFrames: 9999 }),
    ];
    draw(ctx, frame(), 12);
    log.afterFirstFrame = snap();
    // 같은 프레임 10회 반복 + 회전각 24종 스윕(키에 회전각·위치·속도·방향이 들어가지 않는지)
    for (let f = 0; f < 10; f += 1) draw(ctx, frame(), 12 + f);
    log.afterRepeat = snap();
    for (let i = 0; i < 24; i += 1) {
      const spin = (i / 24) * Math.PI * 2;
      draw(ctx, [
        gear({ x: 100 + i * 7, y: 120 + i * 5, vx: Math.cos(i) * 3, vy: Math.sin(i) * 3, spin }),
        gear({ x: 300 - i * 4, y: 300 + i * 3, spin: spin * 1.7, returning: true, returnAngle: i * 0.5, vx: -2, vy: 2, age: 70 }),
        gear({ x: 60 + i * 11, y: 400 - i * 4, r: 9, vx: 4, vy: 0.5, spin: spin * 0.7, age: 8, outFrames: 9999 }),
      ], 100 + i);
    }
    log.afterSpinSweep = snap();
    // 범위 가드(r=2, r=50) — 캐시에 추가되지 않고 벡터로 그려짐
    const before = snap();
    draw(ctx, [gear({ x: 240, y: 240, r: 2, vx: 3, vy: 1, spin: 0.5 }), gear({ x: 240, y: 240, r: 50, vx: 3, vy: 1, spin: 0.5 })], 5);
    log.rangeGuard = { before: { entries: before.entries, builds: before.builds, misses: before.misses }, after: snap(), canvasNonEmpty: !cv.getContext('2d').getImageData(0, 0, 480, 480).data.every((v) => v === 0) };
    // 상한(8개) 초과 유도 — r=13..30 (heavy, 외출) 서로 다른 반지름 키
    const rBefore = snap();
    for (let rr = 13; rr <= 30; rr += 1) draw(ctx, [gear({ x: 240, y: 240, r: rr, vx: 3, vy: 1, spin: 0.2, outFrames: 60 })], 3);
    log.eviction = { before: rBefore, after: snap() };
    return log;
  });
  results.normal = r;
  await page.close();
}

// ── 2) 그림자 잘림 검사: 기준선 vs 후보 비투명 픽셀 최대 반경·경계 여유 ──
{
  const compute = async (bundlePath, isCand) => {
    const page = await browser.newPage();
    await page.goto(qaUrl, { waitUntil: 'domcontentloaded' });
    await page.addScriptTag({ path: bundlePath });
    const out = await page.evaluate((cand) => {
      const R = cand ? window.Cand : window.Base;
      const gear = (over) => ({ x: 240, y: 240, originX: 240, originY: 240, vx: 3, vy: 1.2, r: 12, spin: 0, spinSpeed: 0.15, outFrames: 60, age: 12, returning: false, hitCooldown: 0, ...over });
      const cv = document.createElement('canvas'); cv.width = 480; cv.height = 480;
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      const res = {};
      for (const [name, g] of [
        ['r12-out', gear({ spin: 0.42 })],
        ['r12-return', gear({ spin: 0.42, returning: true, returnAngle: 0.7, vx: -2.1, vy: -2.4, age: 70 })],
        ['r9', gear({ r: 9, spin: 0.42, vx: 4, vy: 0.5, age: 8, outFrames: 9999 })],
      ]) {
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, 480, 480);
        R.drawGearStructures(ctx, { attackKind: 'throw', rotors: [], thrown: [g], slashes: [], chainGears: [], chainIndex: 0 }, 12);
        const d = ctx.getImageData(0, 0, 480, 480).data;
        let maxR = 0, nonZero = 0, sumA = 0, atBorder = 0;
        // 스프라이트 여유(half) 경계: r12 out 27, r12 return 40, r9 15 → 그 바깥(≥half)에 alpha가 남아 있으면 잘림 의심
        const half = name === 'r12-return' ? 40 : name === 'r12-out' ? 27 : 15;
        let outsideHalf = 0;
        for (let y = 0; y < 480; y += 1) {
          for (let x = 0; x < 480; x += 1) {
            const a = d[(y * 480 + x) * 4 + 3];
            if (!a) continue;
            const dist = Math.hypot(x - 240, y - 240);
            if (dist > maxR) maxR = dist;
            nonZero += 1; sumA += a;
            if (dist >= half) outsideHalf += 1;
          }
        }
        res[name] = { maxAlphaRadius: +maxR.toFixed(2), nonZero, sumAlpha: sumA, outsideSpriteHalf: outsideHalf, spriteHalf: half };
      }
      if (cand) res.__stats = JSON.parse(JSON.stringify(R.getGearRasterCacheStats()));
      return res;
    }, isCand);
    await page.close();
    return out;
  };
  const base = await compute(baseBundle, false);
  const cand = await compute(candBundle, true);
  results.clipping = { base, cand };
}

// ── 3) 실패 주입 폴백: createElement('canvas') throw / getContext null → 예외 0·1회 실패·폴백 픽셀 = 기준선 벡터 ──
{
  const scene = () => {
    const gear = (over) => ({ x: 200, y: 220, originX: 240, originY: 240, vx: 3, vy: 1.2, r: 12, spin: 0.6, spinSpeed: 0.15, outFrames: 60, age: 12, returning: false, hitCooldown: 0, ...over });
    return [gear({}), gear({ x: 300, y: 260, returning: true, returnAngle: 0.9, vx: -2.4, vy: 2.1, age: 70, spin: 1.4 }), gear({ x: 120, y: 320, r: 9, vx: 4, vy: 0.5, spin: 2.2, age: 8, outFrames: 9999 })];
  };
  const sha = async (page, fn) => page.evaluate(async (fnSrc) => {
    const fn = new Function('return (' + fnSrc + ')')();
    return fn();
  }, fn.toString());

  // 기준선 벡터 픽셀 해시
  const basePage = await browser.newPage();
  await basePage.goto(qaUrl, { waitUntil: 'domcontentloaded' });
  await basePage.addScriptTag({ path: baseBundle });
  const baseHash = await basePage.evaluate(async () => {
    const R = window.Base;
    const gear = (over) => ({ x: 200, y: 220, originX: 240, originY: 240, vx: 3, vy: 1.2, r: 12, spin: 0.6, spinSpeed: 0.15, outFrames: 60, age: 12, returning: false, hitCooldown: 0, ...over });
    const cv = document.createElement('canvas'); cv.width = 480; cv.height = 480;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#0b1220'; ctx.fillRect(0, 0, 480, 480);
    const gears = [gear({}), gear({ x: 300, y: 260, returning: true, returnAngle: 0.9, vx: -2.4, vy: 2.1, age: 70, spin: 1.4 }), gear({ x: 120, y: 320, r: 9, vx: 4, vy: 0.5, spin: 2.2, age: 8, outFrames: 9999 })];
    for (let f = 0; f < 5; f += 1) R.drawGearStructures(ctx, { attackKind: 'throw', rotors: [], thrown: gears, slashes: [], chainGears: [], chainIndex: 0 }, 12 + f);
    const d = ctx.getImageData(0, 0, 480, 480).data;
    const h = await crypto.subtle.digest('SHA-256', d);
    return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
  });
  await basePage.close();

  const runInjection = async (mode) => {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
    await page.goto(qaUrl, { waitUntil: 'domcontentloaded' });
    await page.addScriptTag({ path: candBundle });
    const r = await page.evaluate(async (mode) => {
      const R = window.Cand;
      const cv = document.createElement('canvas'); cv.width = 480; cv.height = 480;
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      const nativeCreate = document.createElement.bind(document);
      let createCalls = 0;
      if (mode === 'createElement-throws') {
        document.createElement = function (tag, ...rest) {
          if (String(tag).toLowerCase() === 'canvas') { createCalls += 1; throw new Error('injected canvas create failure'); }
          return nativeCreate(tag, ...rest);
        };
      } else if (mode === 'getContext-null') {
        const nativeGet = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
          if (this !== cv) return null;
          return nativeGet.call(this, type, ...rest);
        };
      }
      const gear = (over) => ({ x: 200, y: 220, originX: 240, originY: 240, vx: 3, vy: 1.2, r: 12, spin: 0.6, spinSpeed: 0.15, outFrames: 60, age: 12, returning: false, hitCooldown: 0, ...over });
      const gears = [gear({}), gear({ x: 300, y: 260, returning: true, returnAngle: 0.9, vx: -2.4, vy: 2.1, age: 70, spin: 1.4 }), gear({ x: 120, y: 320, r: 9, vx: 4, vy: 0.5, spin: 2.2, age: 8, outFrames: 9999 })];
      let thrown = null;
      try {
        ctx.fillStyle = '#0b1220'; ctx.fillRect(0, 0, 480, 480);
        for (let f = 0; f < 5; f += 1) R.drawGearStructures(ctx, { attackKind: 'throw', rotors: [], thrown: gears, slashes: [], chainGears: [], chainIndex: 0 }, 12 + f);
        const d = ctx.getImageData(0, 0, 480, 480).data;
        const h = await crypto.subtle.digest('SHA-256', d);
        thrown = [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
      } catch (e) { thrown = 'THREW: ' + String(e); }
      // 실패 주입 후 원복 → 이후에도 재시도 루프 없이 벡터 유지인지 확인
      if (mode === 'createElement-throws') document.createElement = nativeCreate;
      if (mode === 'getContext-null') HTMLCanvasElement.prototype.getContext = Object.getPrototypeOf(ctx).constructor.prototype.getContext;
      return { sha: thrown, createCalls, stats: JSON.parse(JSON.stringify(R.getGearRasterCacheStats())) };
    }, mode);
    await page.close();
    return { mode, ...r, errors };
  };

  const control = await (async () => {
    const page = await browser.newPage();
    await page.goto(qaUrl, { waitUntil: 'domcontentloaded' });
    await page.addScriptTag({ path: candBundle });
    const r = await page.evaluate(async () => {
      const R = window.Cand;
      const gear = (over) => ({ x: 200, y: 220, originX: 240, originY: 240, vx: 3, vy: 1.2, r: 12, spin: 0.6, spinSpeed: 0.15, outFrames: 60, age: 12, returning: false, hitCooldown: 0, ...over });
      const cv = document.createElement('canvas'); cv.width = 480; cv.height = 480;
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      ctx.fillStyle = '#0b1220'; ctx.fillRect(0, 0, 480, 480);
      const gears = [gear({}), gear({ x: 300, y: 260, returning: true, returnAngle: 0.9, vx: -2.4, vy: 2.1, age: 70, spin: 1.4 }), gear({ x: 120, y: 320, r: 9, vx: 4, vy: 0.5, spin: 2.2, age: 8, outFrames: 9999 })];
      for (let f = 0; f < 5; f += 1) R.drawGearStructures(ctx, { attackKind: 'throw', rotors: [], thrown: gears, slashes: [], chainGears: [], chainIndex: 0 }, 12 + f);
      const d = ctx.getImageData(0, 0, 480, 480).data;
      const h = await crypto.subtle.digest('SHA-256', d);
      return { sha: [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join(''), stats: JSON.parse(JSON.stringify(R.getGearRasterCacheStats())) };
    });
    await page.close();
    return { mode: 'control', ...r };
  })();
  const failCreate = await runInjection('createElement-throws');
  const failCtx = await runInjection('getContext-null');
  results.fallback = {
    baselineVectorSha: baseHash, control,
    createElementThrows: failCreate, getContextNull: failCtx,
    checks: {
      controlSpriteUsedDiffersFromVector: control.sha !== baseHash && control.stats.builds === 3,
      createThrowShaMatchesBaseline: failCreate.sha === baseHash,
      getContextNullShaMatchesBaseline: failCtx.sha === baseHash,
      createThrowSucceededNoException: failCreate.sha === baseHash && failCreate.errors.length === 0,
      getContextNullSucceededNoException: failCtx.sha === baseHash && failCtx.errors.length === 0,
      createThrowSingleFailureNoRetry: failCreate.stats.failures === 1 && failCreate.stats.builds === 0,
      getContextNullSingleFailureNoRetry: failCtx.stats.failures === 1 && failCtx.stats.builds === 0,
      createCallsOnce: failCreate.createCalls === 1,
    },
  };
}

// ── 4) 요약 판정 ──
{
  const n = results.normal;
  const c = results.clipping;
  const f = results.fallback;
  const checks = {
    initialEmpty: n.initial.entries === 0 && n.initial.bytes === 0,
    firstFrameBuilds3: n.afterFirstFrame.builds === 3 && n.afterFirstFrame.entries === 3,
    firstFrameBytesExpected: n.afterFirstFrame.bytes === (108 * 108 + 160 * 160 + 60 * 60) * 4,
    repeatNoNewBuilds: n.afterRepeat.builds === 3 && n.afterRepeat.hits > n.afterFirstFrame.hits,
    spinSweepNoNewBuilds: n.afterSpinSweep.builds === 3 && n.afterSpinSweep.entries === 3,
    rangeGuardNoCache: n.rangeGuard.after.builds === n.rangeGuard.before.builds && n.rangeGuard.after.entries === 3 && n.rangeGuard.canvasNonEmpty,
    evictionCap8: n.eviction.after.entries === 8 && n.eviction.after.evictions >= 10 && n.eviction.after.bytes <= n.eviction.after.budgetBytes,
    budgetNeverExceeded: n.eviction.after.bytes <= 2 * 1024 * 1024,
    noShadowClipped: ['r12-out', 'r12-return', 'r9'].every((k) => c.cand[k].outsideSpriteHalf <= c.base[k].outsideSpriteHalf),
    shadowExtentCloseToBaseline: Math.abs(c.cand['r12-return'].maxAlphaRadius - c.base['r12-return'].maxAlphaRadius) <= 2.5 && Math.abs(c.cand['r12-out'].maxAlphaRadius - c.base['r12-out'].maxAlphaRadius) <= 2.5,
    ...f.checks,
  };
  const passed = Object.values(checks).filter(Boolean).length;
  results.summary = { checks, passed, total: Object.keys(checks).length, ok: passed === Object.keys(checks).length };
  fs.writeFileSync(OUT, `${JSON.stringify({ generatedAt: new Date().toISOString(), candDir: CAND, baseDir: BASE, ...results }, null, 2)}\n`);
  console.log(`cache QA: ${passed}/${Object.keys(checks).length} checks · normal ${JSON.stringify({ first: n.afterFirstFrame.entries, bytes: n.afterFirstFrame.bytes, builds: n.afterSpinSweep.builds, evictEntries: n.eviction.after.entries, evictions: n.eviction.after.evictions })}`);
  for (const [k, v] of Object.entries(checks)) if (!v) console.log('  FAIL', k);
  console.log('clipping:', JSON.stringify({ base: c.base, cand: c.cand }));
  console.log('fallback checks:', JSON.stringify(f.checks));
}
await browser.close();
qaServer.close();
