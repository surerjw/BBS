/**
 * CMD-20261225-010 P3 — 던져지는 기어 래스터 캐시(후보 A) 픽셀 차이 정밀 계측 (로컬 전용).
 *   기준선(d436d00)과 후보의 gearKnightRender 모듈을 각각 esbuild 번들로 묶어 같은 합성 상태를
 *   480×480 Canvas에 그린 뒤 RGBA 픽셀을 직접 비교한다(픽셀 차이 비율·최대 채널 차이·위치·회전각별).
 *   --ss N 으로 후보 소스의 THROWN_SPRITE_SUPERSAMPLE 값을 번들 시점에 바꿔 비교할 수 있다(QA 전용).
 *
 * 실행 예:
 *   node scripts/gearknightRasterEquiv.mjs --base-dir /workspace/BBS_gearknight_cache_release_cmd009 --cand-dir . --label ss2 --out docs/data/gearknight-raster-cmd010/equiv/sweep-ss2
 */
import { chromium } from 'playwright';
import { build } from 'esbuild';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i += 1) {
    const k = argv[i];
    if (!k.startsWith('--')) continue;
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) args[k.slice(2)] = true;
    else { args[k.slice(2)] = next; i += 1; }
  }
  return args;
}
const args = parseArgs(process.argv);
const CAND = path.resolve(args['cand-dir'] ?? '.');
const BASE = path.resolve(args['base-dir'] ?? '/workspace/BBS_gearknight_cache_release_cmd009');
const LABEL = args.label ?? 'cand';
const SS = args.ss ? Number(args.ss) : null;
const OUT = path.resolve(args.out ?? path.join('docs', 'data', 'gearknight-raster-cmd010', 'equiv', `sweep-${LABEL}`));
fs.mkdirSync(OUT, { recursive: true });

async function bundle(tag, srcDir, transform) {
  const out = path.join(OUT, `${tag}-bundle.js`);
  await build({
    stdin: { contents: "export { drawGearStructures } from './src/game/gearKnightRender.ts';", resolveDir: srcDir, loader: 'ts' },
    bundle: true, format: 'iife', globalName: tag, outfile: out, logLevel: 'silent',
    plugins: transform ? [{
      name: 'transform',
      setup(b) {
        b.onLoad({ filter: /gearKnightRender\.ts$/ }, async (a) => ({ contents: transform(await fs.promises.readFile(a.path, 'utf8')), loader: 'ts' }));
      },
    }] : [],
  });
  return out;
}
const SMOOTH = args.smoothing ? String(args.smoothing) : null;
const candTransform = (SS == null && !SMOOTH) ? null : (s) => {
  let t = s;
  if (SS != null) {
    const a = 'const THROWN_SPRITE_SUPERSAMPLE = 2;';
    if (!t.includes(a)) throw new Error('supersample const not found');
    t = t.replace(a, `const THROWN_SPRITE_SUPERSAMPLE = ${SS};`);
  }
  if (SMOOTH) {
    const b = '    ctx.drawImage(sprite.canvas, -sprite.half, -sprite.half, sprite.half * 2, sprite.half * 2);';
    if (!t.includes(b)) throw new Error('drawImage line not found');
    t = t.replace(b, `    ctx.imageSmoothingQuality = '${SMOOTH}' as ImageSmoothingQuality;\n${b}`);
  }
  return t;
};
const baseBundle = await bundle('base', BASE, null);
const candBundle = await bundle('cand', CAND, candTransform);

const PAGE = () => {
  const W = 480, H = 480;
  const cb = document.createElement('canvas'); cb.width = W; cb.height = H;
  const cc = document.createElement('canvas'); cc.width = W; cc.height = H;
  const xb = cb.getContext('2d', { willReadFrequently: true });
  const xc = cc.getContext('2d', { willReadFrequently: true });
  const gear = (over) => ({ x: 240, y: 240, originX: 240, originY: 240, vx: 3, vy: 1.2, r: 12, spin: 0, spinSpeed: 0.15, outFrames: 60, age: 12, returning: false, hitCooldown: 0, ...over });
  const prep = (ctx, bg) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.setLineDash([]); ctx.shadowBlur = 0; ctx.shadowColor = 'rgba(0,0,0,0)';
    ctx.clearRect(0, 0, W, H);
    if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H); }
  };
  const drawScene = (ctx, R, sc) => {
    ctx.save();
    if (sc.shake) ctx.translate(sc.shake[0], sc.shake[1]);
    R.drawGearStructures(ctx, { attackKind: 'throw', rotors: [], thrown: sc.gears, slashes: [], chainGears: [], chainIndex: 0 }, sc.tick ?? 12);
    ctx.restore();
  };
  const diff = (a, b) => {
    // 'premultiplied' 보이는 차이: transparent 캔버스의 alpha≈1 픽셀 RGB 잡음은 무시하고
    // 배경 위에 합성했을 때 실제로 보이는 채널 차이(색×alpha/255, alpha)의 최대값으로 센다.
    let any = 0, gt2 = 0, gt8 = 0, gt16 = 0, gt32 = 0, maxD = 0, sumAbs = 0, rawMax = 0, rawAny = 0;
    let minX = W, minY = H, maxX = -1, maxY = -1;
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const i = (y * W + x) * 4;
        const a0 = a[i + 3], b0 = b[i + 3];
        const r0 = Math.abs(Math.round((a[i] * a0) / 255) - Math.round((b[i] * b0) / 255));
        const r1 = Math.abs(Math.round((a[i + 1] * a0) / 255) - Math.round((b[i + 1] * b0) / 255));
        const r2 = Math.abs(Math.round((a[i + 2] * a0) / 255) - Math.round((b[i + 2] * b0) / 255));
        const r3 = Math.abs(a0 - b0);
        const d = Math.max(r0, r1, r2, r3);
        const raw = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]), Math.abs(a0 - b0));
        if (raw > 0) rawAny += 1;
        if (raw > rawMax) rawMax = raw;
        if (d > 0) {
          any += 1; sumAbs += r0 + r1 + r2 + r3;
          if (d > maxD) maxD = d;
          if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
        }
        if (d > 2) gt2 += 1; if (d > 8) gt8 += 1; if (d > 16) gt16 += 1; if (d > 32) gt32 += 1;
      }
    }
    return {
      diffPixels: any, diffPct: +((any / (W * H)) * 100).toFixed(3),
      gt2, gt8, gt16, gt32, maxChannelDelta: maxD,
      meanAbsPerChangedPixel: any ? +(sumAbs / (any * 4)).toFixed(2) : 0,
      bbox: any ? [minX, minY, maxX, maxY] : null,
      rawDiffPixels: rawAny, rawMaxChannelDelta: rawMax,
    };
  };
  const alphaStats = (d) => {
    let n1 = 0, n128 = 0, sumA = 0;
    for (let i = 3; i < d.length; i += 4) { const a = d[i]; if (a > 0) { n1 += 1; sumA += a; } if (a > 128) n128 += 1; }
    return { nonZero: n1, gt128: n128, sumA };
  };

  window.__runSweep = async (scenarios, pngNames) => {
    const B = window.base, C = window.cand;
    const out = [];
    for (const sc of scenarios) {
      prep(xb, sc.bg); drawScene(xb, B, sc);
      prep(xc, sc.bg); drawScene(xc, C, sc);
      const a = xb.getImageData(0, 0, W, H).data;
      const b = xc.getImageData(0, 0, W, H).data;
      const st = diff(a, b);
      const row = { name: sc.name, group: sc.group, bg: sc.bg ?? 'transparent', ...st, baseAlpha: alphaStats(a), candAlpha: alphaStats(b) };
      row.alphaNonZeroDelta = row.candAlpha.nonZero - row.baseAlpha.nonZero;
      if (pngNames.includes(sc.name)) {
        row.basePng = cb.toDataURL('image/png');
        row.candPng = cc.toDataURL('image/png');
        // 4× 확대 크롭(중앙 96×96 → 384×384) 좌우 나란히
        const z = document.createElement('canvas'); z.width = 384 * 2 + 8; z.height = 384;
        const zc = z.getContext('2d'); zc.imageSmoothingEnabled = false;
        zc.fillStyle = '#000'; zc.fillRect(0, 0, z.width, z.height);
        zc.drawImage(cb, 192, 192, 96, 96, 0, 0, 384, 384);
        zc.drawImage(cc, 192, 192, 96, 96, 392, 0, 384, 384);
        row.zoomPng = z.toDataURL('image/png');
      }
      out.push(row);
    }
    return out;
  };
};

const browser = await chromium.launch({ headless: true });
const server = http.createServer((req, res) => {
  const u = (req.url ?? '/').split('?')[0];
  if (u === '/' || u === '/index.html') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end('<!doctype html><html><body></body></html>'); return; }
  const f = path.join(OUT, path.basename(decodeURIComponent(u)));
  if (!fs.existsSync(f)) { res.writeHead(404); res.end('nf'); return; }
  res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
  res.end(fs.readFileSync(f));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const page = await browser.newPage();
await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'domcontentloaded' });
await page.evaluate(PAGE);
await page.addScriptTag({ url: `http://127.0.0.1:${port}/base-bundle.js` });
await page.addScriptTag({ url: `http://127.0.0.1:${port}/cand-bundle.js` });

const g = (over) => ({ x: 240, y: 240, originX: 240, originY: 240, vx: 3, vy: 1.2, r: 12, spin: 0, spinSpeed: 0.15, outFrames: 60, age: 12, returning: false, hitCooldown: 0, ...over });
const scenarios = [];
const pngNames = new Set();
const spins = Array.from({ length: 24 }, (_, i) => (i / 24) * Math.PI * 2);
for (const spin of spins) {
  const deg = Math.round((spin * 180) / Math.PI);
  scenarios.push({ name: `r12out-spin${deg}`, group: 'r12-outbound-spin-sweep', bg: 'transparent', tick: 12, gears: [g({ spin })] });
  scenarios.push({ name: `r12ret-spin${deg}`, group: 'r12-returning-spin-sweep', bg: 'transparent', tick: 12, gears: [g({ spin, returning: true, returnAngle: 0.7, vx: -2.1, vy: -2.4, age: 70 })] });
  scenarios.push({ name: `r9-spin${deg}`, group: 'r9-chain-bullet-spin-sweep', bg: 'transparent', tick: 12, gears: [g({ spin, r: 9, vx: 4, vy: 0.5, age: 8, outFrames: 9999 })] });
}
const PNG_ANGLES = args['png-angles'] ? String(args['png-angles']).split(',').map(Number) : [0, 15, 45];
for (const deg of PNG_ANGLES) {
  pngNames.add(`r12out-spin${deg}`); pngNames.add(`r12ret-spin${deg}`); pngNames.add(`r9-spin${deg}`);
}
// 배경 위 / 서브픽셀 / 흔들림 / 복귀 점선 맥동(tick) / 화면 경계 잘림 / 다중 혼합
for (const deg of [0, 7, 33]) {
  scenarios.push({ name: `bg-dark-r12out-spin${deg}`, group: 'dark-bg', bg: '#0b1220', tick: 12, gears: [g({ spin: (deg * Math.PI) / 180 })] });
  scenarios.push({ name: `bg-dark-r12ret-spin${deg}`, group: 'dark-bg', bg: '#0b1220', tick: 12, gears: [g({ spin: (deg * Math.PI) / 180, returning: true, returnAngle: 0.7, vx: -2.1, vy: -2.4, age: 70 })] });
}
for (const [dx, dy] of [[0.3, 0.7], [0.5, 0.5], [0.25, 0.1]]) {
  for (const deg of [0, 19, 47]) {
    scenarios.push({ name: `subpx-${dx}-${dy}-spin${deg}`, group: 'subpixel-position', bg: 'transparent', tick: 12, gears: [g({ x: 240 + dx, y: 240 + dy, spin: (deg * Math.PI) / 180 })] });
  }
}
for (const [sx, sy] of [[0.7, -0.4], [-1.3, 0.6]]) {
  scenarios.push({ name: `shake-${sx}-${sy}`, group: 'shake-translate', bg: 'transparent', tick: 12, shake: [sx, sy], gears: [g({ x: 200, y: 210, spin: 0.83, returning: true, returnAngle: 0.7, vx: -2.1, vy: -2.4, age: 70 }), g({ x: 280, y: 250, spin: 1.91 })] });
}
for (const tick of [0, 7, 13, 20, 27, 33, 40]) {
  scenarios.push({ name: `ret-tick${tick}`, group: 'returning-pulse-tick', bg: 'transparent', tick, gears: [g({ spin: 0.55, returning: true, returnAngle: 0.7, vx: -2.1, vy: -2.4, age: 70 })] });
}
for (const [x, y] of [[-4, 5], [476, 10], [8, 474], [472, 468]]) {
  scenarios.push({ name: `edge-${x}-${y}`, group: 'screen-edge-clip', bg: 'transparent', tick: 12, gears: [g({ x, y, spin: 0.4, returning: true, returnAngle: -2.3, vx: -2.1, vy: 2.4, age: 70 })] });
}
scenarios.push({
  name: 'mixed-gear-set', group: 'mixed', bg: '#0b1220', tick: 25,
  gears: [
    g({ x: 120, y: 130, vx: 2.6, vy: 1.1, spin: 0.3 }),
    g({ x: 180, y: 210, vx: -1.6, vy: 2.9, spin: 1.7 }),
    g({ x: 250, y: 320, vx: 1.1, vy: -3.2, spin: 2.9 }),
    g({ x: 320, y: 100, vx: 3.1, vy: 0.6, spin: 4.2 }),
    g({ x: 150, y: 150, vx: -2.4, vy: 2.1, spin: 0.6, returning: true, returnAngle: 1.1, age: 70 }),
    g({ x: 330, y: 120, vx: 2.2, vy: 2.3, spin: 1.9, returning: true, returnAngle: -2.3, age: 74 }),
    g({ x: 250, y: 250, r: 9, vx: 4, vy: 0.5, spin: 3.3, age: 8, outFrames: 9999 }),
    g({ x: 330, y: 330, r: 9, vx: -4, vy: -2, spin: 1.7, age: 30, outFrames: 9999 }),
    g({ x: 200, y: 400, r: 9, vx: 2, vy: -2, spin: 4.4, age: 12, outFrames: 9999 }),
  ],
});
pngNames.add('mixed-gear-set');
let rows;
try {
  rows = await page.evaluate(([sc, png]) => window.__runSweep(sc, png), [scenarios, [...pngNames]]);
} finally {
  await browser.close();
  server.close();
}
for (const r of rows) {
  if (r.basePng) { fs.writeFileSync(path.join(OUT, `base-${r.name}.png`), Buffer.from(r.basePng.split(',')[1], 'base64')); delete r.basePng; }
  if (r.candPng) { fs.writeFileSync(path.join(OUT, `cand-${r.name}.png`), Buffer.from(r.candPng.split(',')[1], 'base64')); delete r.candPng; }
  if (r.zoomPng) { fs.writeFileSync(path.join(OUT, `zoom-${r.name}.png`), Buffer.from(r.zoomPng.split(',')[1], 'base64')); delete r.zoomPng; }
}
const groups = {};
for (const r of rows) {
  const gstat = groups[r.group] || (groups[r.group] = { total: 0, exact: 0, diffPixelsSum: 0, maxChannelDeltaMax: 0, maxDiffPixels: 0, gt8Sum: 0, diffPctMax: 0, examples: [] });
  gstat.total += 1;
  if (r.diffPixels === 0) gstat.exact += 1;
  gstat.diffPixelsSum += r.diffPixels;
  gstat.gt8Sum += r.gt8;
  gstat.maxChannelDeltaMax = Math.max(gstat.maxChannelDeltaMax, r.maxChannelDelta);
  gstat.maxDiffPixels = Math.max(gstat.maxDiffPixels, r.diffPixels);
  gstat.diffPctMax = Math.max(gstat.diffPctMax, r.diffPct);
  if (r.diffPixels > 0 && gstat.examples.length < 3) gstat.examples.push({ name: r.name, diffPixels: r.diffPixels, maxChannelDelta: r.maxChannelDelta, gt8: r.gt8 });
}
const doc = {
  label: LABEL, supersampleOverride: SS, smoothingOverride: SMOOTH, baseSrc: BASE, candSrc: CAND, generatedAt: new Date().toISOString(),
  method: '480×480 RGBA 픽셀 직접 비교(기준선 d436d00 vs 후보) · 던져지는 기어 회전 24각도 스윕 · 서브픽셀·흔들림·경계·tick·혼합',
  totals: {
    scenarios: rows.length, exact: rows.filter((r) => r.diffPixels === 0).length,
    diffPixelsMax: Math.max(...rows.map((r) => r.diffPixels)),
    maxChannelDeltaOverall: Math.max(...rows.map((r) => r.maxChannelDelta)),
  },
  groups, rows,
};
fs.writeFileSync(path.join(OUT, 'result.json'), `${JSON.stringify(doc, null, 2)}\n`);
console.log(`equiv sweep ${LABEL}: ${doc.totals.exact}/${rows.length} exact · maxDiffPixels=${doc.totals.diffPixelsMax} · maxChannelDelta=${doc.totals.maxChannelDeltaOverall}`);
for (const [k, v] of Object.entries(groups)) console.log(`  ${k.padEnd(26)} exact ${v.exact}/${v.total} · diffPx avg ${(v.diffPixelsSum / v.total).toFixed(1)} max ${v.maxDiffPixels} · maxDelta ${v.maxChannelDeltaMax} · gt8 sum ${v.gt8Sum}`);
