/**
 * CMD-20261224-014 P0/P1 보조 — 한 보스 즉시 진입의 리소스 타임라인 프로브.
 * 사용: node scripts/entryOpt014Probe.mjs --dir dist --boss mirror [--wait 0]
 */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function parseArgs(argv) {
  const a = {};
  for (let i = 2; i < argv.length; i += 1) {
    const k = argv[i];
    if (!k.startsWith('--')) continue;
    const n = argv[i + 1];
    if (n === undefined || n.startsWith('--')) a[k.slice(2)] = true;
    else { a[k.slice(2)] = n; i += 1; }
  }
  return a;
}
const args = parseArgs(process.argv);
const DIR = path.resolve(args.dir ?? 'dist');
const BOSS = args.boss ?? 'mirror';
const WAIT = Number(args.wait ?? 0);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg' };
const NAME = { chrono: '크로노', gearknight: '기어 나이트', void: '보이드', mirror: '미러' };
const HEAD = { chrono: '시계탑의 관리자 크로노', gearknight: '기계 탑의 수호자 기어 나이트', void: '공허의 지배자 보이드', mirror: '거울의 수호자 미러' };
const server = http.createServer((req, res) => {
  let u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (u.startsWith('/BBS/')) u = u.slice(5);
  if (!u || u === '/') u = 'index.html';
  const f = path.join(DIR, u);
  if (!fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); res.end(); return; }
  const ext = path.extname(f);
  const gz = ['.html', '.js', '.css'].includes(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
  const raw = gz ? zlib.gzipSync(fs.readFileSync(f)) : null;
  const st = fs.statSync(f);
  res.writeHead(200, { 'content-type': MIME[ext] ?? 'application/octet-stream', 'content-length': String(raw ? raw.length : st.size), 'cache-control': 'no-store', ...(gz ? { 'content-encoding': 'gzip' } : {}) });
  res.end(raw ?? fs.readFileSync(f));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const PORT = server.address().port;
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await cdp.send('Network.enable'); await cdp.send('Performance.enable');
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 93_750 });
const reqs = [];
page.on('request', (r) => { if (/\.(js|mp3)(\?|$)/.test(r.url())) reqs.push({ t: Date.now(), url: r.url().replace(/^https?:\/\/[^/]+/, '') }); });
await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => (b.textContent || '').includes('보스전 도전') && b.getClientRects().length > 0), { timeout: 60000 });
await page.waitForTimeout(3000);
const tOpen = await page.evaluate(() => performance.now());
await page.getByRole('button', { name: /보스 변경/ }).click();
await page.getByText('BOSS SELECT').first().waitFor();
const card = page.locator('button', { hasText: NAME[BOSS] }).first();
await card.scrollIntoViewIfNeeded();
await card.click();
await page.locator('h1', { hasText: HEAD[BOSS] }).first().waitFor({ state: 'visible' });
const tSelected = await page.evaluate(() => performance.now());
if (WAIT > 0) await page.waitForTimeout(WAIT);
const tClick = await page.evaluate(() => performance.now());
await page.getByRole('button', { name: /보스전 도전/ }).first().click();
await page.getByRole('button', { name: '전투 시작' }).first().waitFor({ state: 'visible', timeout: 60000 });
const tReady = await page.evaluate(() => performance.now());
const info = await page.evaluate(() => ({
  res: performance.getEntriesByType('resource').filter((r) => /\.js(\?|$)/.test(r.name)).map((r) => ({ p: r.name.replace(location.origin, ''), start: Math.round(r.startTime), end: Math.round(r.responseEnd), dur: Math.round(r.duration), tr: r.transferSize, dec: r.decodedBodySize })),
}));
console.log(JSON.stringify({ boss: BOSS, wait: WAIT, tSelected: Math.round(tSelected), tClick: Math.round(tClick), tReady: Math.round(tReady), selectToReady: Math.round(tReady - tSelected), clickToReady: Math.round(tReady - tClick), wholeSinceOpen: Math.round(tReady - tOpen) }));
for (const r of info.res) console.log(r.p.padEnd(46), 'start', String(r.start).padStart(6), 'end', String(r.end).padStart(6), 'dur', String(r.dur).padStart(5), 'tr', r.tr, 'dec', r.dec);
await browser.close(); server.close();
