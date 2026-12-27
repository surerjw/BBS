/**
 * CMD-20261225-011 P0 — 회전 중 재샘플링 점멸·윤곽 떨림 확인용 동일 tick 회전 시퀀스 렌더 하네스 (로컬 전용).
 *   기준선(d436d00, Beta 6.3.4)과 후보(A+B, bdde4e9)의 gearKnightRender 모듈을 각각 esbuild 번들로 묶어
 *   같은 합성 장면을 70프레임 연속(매 프레임 spin += 0.15 rad — 게임의 던져지는 기어 spinSpeed와 동일)으로
 *   그려 PNG로 저장한다. 픽셀 시계열 분석은 scripts/gearknightReadabilityAnalyze.py가 수행한다.
 *   게임 소스·판정·수치는 변경하지 않는다(QA 전용 렌더 하네스).
 *
 * 실행 예:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/gearknightSpinSeq.mjs --base-dir /workspace/BBS_gearknight_cache_release_cmd009 --cand-dir . \
 *        --base-out /tmp/gearknight-spinseq/baseline --cand-out /tmp/gearknight-spinseq/ab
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
const BASE = path.resolve(args['base-dir'] ?? '/workspace/_cmd014_build_634');
const FRAMES = Number(args.frames ?? 180);
const BASE_OUT = path.resolve(args['base-out'] ?? '/workspace/_cmd014_tmp/spinseq/baseline');
const CAND_OUT = path.resolve(args['cand-out'] ?? '/workspace/_cmd014_tmp/spinseq/cand');
fs.mkdirSync(BASE_OUT, { recursive: true });
fs.mkdirSync(CAND_OUT, { recursive: true });

async function bundle(tag, srcDir, outDir) {
  const out = path.join(outDir, `${tag}-bundle.js`);
  await build({
    stdin: { contents: "export { drawGearStructures } from './src/game/gearKnightRender.ts';", resolveDir: srcDir, loader: 'ts' },
    bundle: true, format: 'iife', globalName: tag, outfile: out, logLevel: 'silent',
  });
  return out;
}
const workDir = fs.mkdtempSync(path.join(process.env.TMPDIR ?? '/tmp', 'gear-spinseq-'));
const baseBundle = await bundle('base', BASE, workDir);
const candBundle = await bundle('cand', CAND, workDir);
const server = http.createServer((req, res) => {
  const u = (req.url ?? '/').split('?')[0];
  if (u === '/' || u === '/index.html') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end('<!doctype html><html><body></body></html>'); return; }
  const f = path.join(workDir, path.basename(decodeURIComponent(u)));
  if (!fs.existsSync(f)) { res.writeHead(404); res.end('nf'); return; }
  res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
  res.end(fs.readFileSync(f));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'domcontentloaded' });
const PAGE = () => {
  const W = 480, H = 480;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  const gear = (over) => ({ x: 240, y: 240, originX: 240, originY: 240, vx: 3, vy: 1.2, r: 12, spin: 0, spinSpeed: 0.15, outFrames: 60, age: 12, returning: false, hitCooldown: 0, ...over });
  window.__renderSeq = (R, sceneId, frames) => {
    const out = [];
    for (let f = 0; f < frames; f += 1) {
      const spin = 0.15 * (f + 1);
      const tick = 12 + f;
      let gears;
      if (sceneId === 'r12out') gears = [gear({ x: 240, y: 240, spin })];
      else if (sceneId === 'r12ret') gears = [gear({ x: 240, y: 240, spin, returning: true, returnAngle: 0.7, vx: -2.1, vy: -2.4, age: 70 })];
      else if (sceneId === 'r9') gears = [gear({ x: 240, y: 240, r: 9, vx: 4, vy: 0.5, spin, age: 8, outFrames: 9999 })];
      else if (sceneId === 'cluster3') gears = [
        gear({ x: 170, y: 200, spin }),
        gear({ x: 310, y: 200, spin: spin + 1.1, returning: true, returnAngle: 0.7, vx: -2.1, vy: -2.4, age: 70 }),
        gear({ x: 240, y: 320, r: 9, vx: 4, vy: 0.5, spin: spin + 2.3, age: 8, outFrames: 9999 }),
      ];
      else if (sceneId === 'dense8') gears = [
        gear({ x: 110, y: 130, spin }),
        gear({ x: 180, y: 310, spin: spin + 0.6 }),
        gear({ x: 350, y: 130, spin: spin + 1.9, returning: true, returnAngle: 0.7, vx: -2.1, vy: -2.4, age: 70 }),
        gear({ x: 300, y: 330, spin: spin + 2.6 }),
        gear({ x: 80, y: 390, r: 9, vx: 4, vy: 0.5, spin: spin + 0.9, age: 8, outFrames: 9999 }),
        gear({ x: 390, y: 250, r: 9, vx: -3, vy: 2, spin: spin + 1.4, age: 8, outFrames: 9999 }),
        gear({ x: 240, y: 230, spin: spin + 3.1 }),
        gear({ x: 150, y: 230, spin: spin + 4.2, returning: true, returnAngle: 1.2, vx: -1.7, vy: 2.2, age: 70 }),
      ];
      else throw new Error('unknown scene ' + sceneId);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      ctx.setLineDash([]); ctx.shadowBlur = 0;
      ctx.fillStyle = '#0b1220'; ctx.fillRect(0, 0, W, H);
      R.drawGearStructures(ctx, { attackKind: 'throw', rotors: [], thrown: gears, slashes: [], chainGears: [], chainIndex: 0 }, tick);
      out.push(cv.toDataURL('image/png'));
    }
    return out;
  };
};
await page.evaluate(PAGE);
await page.addScriptTag({ url: `http://127.0.0.1:${port}/base-bundle.js` });
await page.addScriptTag({ url: `http://127.0.0.1:${port}/cand-bundle.js` });

const SCENES = (args.scenes ? args.scenes.split(',') : ['r12out', 'r12ret', 'r9', 'cluster3', 'dense8']);
try {
  for (const scene of SCENES) {
    for (const [tag, globalName, outDir] of [['baseline', 'base', BASE_OUT], ['ab', 'cand', CAND_OUT]]) {
      const urls = await page.evaluate(([g, s, n]) => window.__renderSeq(window[g], s, n), [globalName, scene, FRAMES]);
      urls.forEach((u, i) => {
        fs.writeFileSync(path.join(outDir, `${scene}-f${String(i + 1).padStart(3, '0')}.png`), Buffer.from(u.split(',')[1], 'base64'));
      });
      console.log(`· ${tag} ${scene}: ${urls.length} frames`);
    }
  }
} finally {
  await browser.close();
  server.close();
  fs.rmSync(workDir, { recursive: true, force: true });
}
console.log('spin sequence written');
