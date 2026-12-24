/**
 * CMD-20261224-013 P4 보조 — 모바일 미러 첫 전투 진입 시나리오 비교.
 *   rapid  : 미러 카드 선택 직후(사전 로딩 200ms 디바운스 전) 바로 '보스전 도전' 클릭
 *   preload: 미러 카드 선택 후 1000ms 대기(선택 보스 사전 로딩 완료) 뒤 '보스전 도전' 클릭
 *
 * 실행: PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/portraitOpt013EntryScenarioQa.mjs --dir dist --label after --wait 0 --runs 3 --out ...json
 */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
function parseArgs(argv) { const a = {}; for (let i = 2; i < argv.length; i += 1) { const k = argv[i]; if (k.startsWith('--')) { const n = argv[i + 1]; if (n === undefined || n.startsWith('--')) a[k.slice(2)] = true; else { a[k.slice(2)] = n; i += 1; } } } return a; }
const args = parseArgs(process.argv);
const DIR = path.resolve(args.dir ?? 'dist');
const LABEL = args.label ?? 'after';
const WAIT = Number(args.wait ?? 0);
const RUNS = Number(args.runs ?? 3);
const OUT = path.resolve(args.out ?? path.join('docs', 'data', 'portrait-opt-cmd013', 'entry-scenario', `${LABEL}-wait${WAIT}.json`));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg' };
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
const report = { label: LABEL, waitMsAfterSelect: WAIT, distDir: DIR, env: 'mobile 390x844 dpr2 isMobile · CDP CPU 4x · 1.6Mbps/RTT150ms', runs: [], consoleErrors: [], pageErrors: [], dbWrites: [] };
for (let run = 0; run < RUNS; run += 1) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(m.text().slice(0, 200)); });
  page.on('pageerror', (e) => report.pageErrors.push(String(e).slice(0, 200)));
  page.on('request', (req) => { if (/\/rest\/v1\//.test(req.url()) && ['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method())) report.dbWrites.push(`${req.method()} ${req.url()}`); });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable'); await cdp.send('Performance.enable');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 93_750 });
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => (b.textContent || '').includes('보스전 도전') && b.getClientRects().length > 0), { timeout: 60000 });
  await page.waitForTimeout(3000);
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await page.getByText('BOSS SELECT').first().waitFor();
  const card = page.locator('button', { hasText: '미러' }).first();
  await card.scrollIntoViewIfNeeded();
  await card.click();
  await page.locator('h1', { hasText: '거울의 수호자 미러' }).first().waitFor({ state: 'visible' });
  if (WAIT > 0) await page.waitForTimeout(WAIT);
  const chunkBefore = await page.evaluate(() => { const r = performance.getEntriesByType('resource').find((x) => /MirrorBattle-.*\.js/.test(x.name)); return r ? { start: Math.round(r.startTime), end: Math.round(r.responseEnd), transferSize: r.transferSize, decodedBodySize: r.decodedBodySize } : null; });
  const t0 = await page.evaluate(() => performance.now());
  await page.getByRole('button', { name: /보스전 도전/ }).first().click();
  await page.getByRole('button', { name: '전투 시작' }).first().waitFor({ state: 'visible', timeout: 60000 });
  const entryMs = Math.round((await page.evaluate(() => performance.now())) - t0);
  const chunkAfter = await page.evaluate(() => { const r = performance.getEntriesByType('resource').find((x) => /MirrorBattle-.*\.js/.test(x.name)); return r ? { start: Math.round(r.startTime), end: Math.round(r.responseEnd), transferSize: r.transferSize, decodedBodySize: r.decodedBodySize } : null; });
  report.runs.push({ run: run + 1, entryMs, chunkBeforeClick: chunkBefore, chunkAfter: chunkAfter });
  await ctx.close();
}
await browser.close();
server.close();
fs.mkdirSync(path.dirname(OUT), { recursive: true });
// public 정리(타인 코드 스타일 유지용 주석 없음)
fs.writeFileSync(OUT, `${JSON.stringify(report, null, 2)}\n`);
const med = (a) => { const s = [...a].sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };
console.log(JSON.stringify({ label: LABEL, wait: WAIT, runs: report.runs.map((r) => r.entryMs), median: med(report.runs.map((r) => r.entryMs)), chunkBeforeClick: report.runs.map((r) => r.chunkBeforeClick), consoleErrors: report.consoleErrors.length, pageErrors: report.pageErrors.length, dbWrites: report.dbWrites.length }));
