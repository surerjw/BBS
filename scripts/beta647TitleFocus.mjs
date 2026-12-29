/**
 * CMD-20261225-052 P1 보완 — Lowend 타이틀 조작 가능 시각 집중 재측정(교대 12회).
 * 6회 교대 측정에서 titleInteractiveMs 중앙값 +16.2%(+18.3ms)가 표본 변동인지 확인하기 위해
 * 타이틀 조작 가능 시각만 같은 조건(320×568 dpr2 CPU6×)으로 12회 교대 측정한다.
 * 실행: BASE_DIST=/workspace/BBS_beta_646_release_cmd049/dist node scripts/beta647TitleFocus.mjs --runs 12 --out docs/data/beta-647/perf
 */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const args = {};
for (let i = 2; i < process.argv.length; i += 1) { const k = process.argv[i]; if (!k.startsWith('--')) continue; const next = process.argv[i + 1]; if (next === undefined || next.startsWith('--')) args[k.slice(2)] = true; else { args[k.slice(2)] = next; i += 1; } }
const BASE_DIST = path.resolve(process.env.BASE_DIST ?? '/workspace/BBS_beta_646_release_cmd049/dist');
const CAND_DIST = path.resolve(args['cand-dist'] ?? 'dist');
const OUT_DIR = path.resolve(args.out ?? 'docs/data/beta-647/perf');
const RUNS = Number(args.runs ?? 12);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
function serve(distDir) {
  const server = http.createServer((req, res) => {
    let u = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (u.startsWith('/BBS/')) u = u.slice(5); if (!u || u === '/') u = 'index.html';
    const f = path.join(distDir, path.normalize(u));
    if (!f.startsWith(distDir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' }); res.end(fs.readFileSync(f));
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r(server)));
}
const bs = await serve(BASE_DIST); const cs = await serve(CAND_DIST);
const URLS = { base: `http://127.0.0.1:${bs.address().port}/BBS/`, cand: `http://127.0.0.1:${cs.address().port}/BBS/` };
const SCRIPT = `(() => {
  const norm = (s) => (s || '').replace(/\\s+/g, ' ').trim();
  const usable = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); if (r.width <= 0 || r.height <= 0) return false; const cx = r.left + r.width / 2; const cy = r.top + r.height / 2; if (cy < 0 || cy > innerHeight || cx < 0 || cx > innerWidth) return false; const top = document.elementFromPoint(cx, cy); return top === el || el.contains(top); };
  window.__t = { interactive: null, dcl: null, load: null };
  const tick = () => { const now = performance.now(); if (window.__t.interactive === null) { const bs = [...document.querySelectorAll('button')].filter((b) => !b.disabled); if (bs.some(usable)) window.__t.interactive = now; } requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  document.addEventListener('DOMContentLoaded', () => { window.__t.dcl = performance.now(); });
  window.addEventListener('load', () => { window.__t.load = performance.now(); });
})();`;
const browser = await chromium.launch({ headless: true, args: ['--disable-gpu', '--disable-dev-shm-usage'] });
async function one(build) {
  const ctx = await browser.newContext({ viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA_ANDROID });
  const page = await ctx.newPage();
  await page.route('**/rest/v1/**', (r) => r.abort());
  await page.addInitScript(SCRIPT);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await page.goto(URLS[build], { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForFunction('window.__t.interactive !== null', null, { timeout: 20000 });
  const t = await page.evaluate(() => ({ ...window.__t }));
  await ctx.close();
  return { build, titleInteractiveMs: Math.round(t.interactive * 10) / 10, dclMs: t.dcl === null ? null : Math.round(t.dcl * 10) / 10, loadMs: t.load === null ? null : Math.round(t.load * 10) / 10 };
}
const runs = [];
for (let i = 0; i < RUNS; i += 1) {
  const order = i % 2 === 0 ? ['base', 'cand'] : ['cand', 'base'];
  for (const b of order) { const r = await one(b); runs.push({ round: i + 1, ...r }); console.log(`title-focus ${i + 1} ${b}: ${r.titleInteractiveMs}ms (dcl ${r.dclMs}, load ${r.loadMs})`); }
}
const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const agg = {};
for (const b of ['base', 'cand']) { const v = runs.filter((r) => r.build === b).map((r) => r.titleInteractiveMs); agg[b] = { n: v.length, values: v, median: Math.round(median(v) * 10) / 10, min: Math.min(...v), max: Math.max(...v), mean: Math.round((v.reduce((a, c) => a + c, 0) / v.length) * 10) / 10 }; }
fs.writeFileSync(path.join(OUT_DIR, 'lowend-title-focus.json'), JSON.stringify({ env: 'lowend', runs: RUNS, finishedAt: new Date().toISOString(), agg, measurements: runs }, null, 2));
console.log('agg', JSON.stringify(agg));
await browser.close(); bs.close(); cs.close();
