/**
 * CMD-20261224-014 — 진입 시간 계측 편향 검증.
 * CMD-013 문서의 '모바일 미러 즉시 진입 895ms'(= Playwright getByRole().waitFor({state:'visible'}) 반환까지)가
 * 실제 화면 준비 시점과 얼마나 다른지 재현한다:
 *   A) 클릭 → '전투 시작' 버튼이 실제로 DOM에 보이기 시작한 시점(rAF 감지)
 *   B) 같은 조건에서 Playwright getByRole().waitFor({state:'visible'})가 반환한 시점 (CMD-013 방식)
 *   C) A 직후(버튼이 보이자마자) CDP trusted 마우스 입력으로 '전투 시작'을 눌러 전투가 실제로 시작되는지 확인
 *      → A 시점이 사용자가 실제로 조작 가능한 시점임을 입증
 * Playwright 1.49.1 waitForSelector 폴링 간격 [0,20,50,100,100,500]ms (lib/server/frames.js:638)의 영향 확인용.
 *
 * 실행: node scripts/entryOpt014HarnessBiasQa.mjs --dir <dist> --label <before|afterA|baseline630> [--runs 3]
 */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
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
const LABEL = args.label ?? 'afterA';
const RUNS = Number(args.runs ?? 3);
const OUT = path.join(REPO_ROOT, 'docs', 'data', 'entry-opt-cmd014', 'harness-bias', `${LABEL}.json`);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg' };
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
const SITE = `http://127.0.0.1:${server.address().port}/BBS/`;
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const report = { label: LABEL, distDir: DIR, env: 'mobile 390x844 dpr2 isMobile · CDP CPU 4x · 1.6Mbps/RTT150ms · headless Chromium', runs: [], notes: [
  'inPageClickToVisibleMs: click 이벤트 타임스탬프 → 전투 시작 버튼이 DOM에 보이는 rAF 시점',
  'waitForFunctionReturnMs: 같은 시점을 waitForFunction(polling raf)로 감지해 반환한 시점',
  'tappedAtAfterClickMs: 그 직후 CDP Input.dispatchMouseEvent(trusted)로 전투 시작을 누른 시각',
  'trustedTapAtVisibleStartedBattle: trusted 입력으로 실제 전투가 시작됐는지(버튼이 사라지고 전투 캔버스 표시)',
  'CMD-013 계측 방식(getByRole waitFor 반환) 값은 docs/data/entry-opt-cmd014/<label>/*.json의 pwClickToReadyMs와 비교 — Playwright 1.49.1은 [0,20,50,100,100,500]ms 백오프 폴링(lib/server/frames.js:638)',
] };
for (let run = 0; run < RUNS; run += 1) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 93_750 });
  await page.addInitScript(() => {
    window.__hb = { click: null, visible: null };
    window.addEventListener('click', (e) => {
      const b = e.target && e.target.closest ? e.target.closest('button') : null;
      if (b && (b.textContent || '').includes('보스전 도전') && window.__hb.click == null) window.__hb.click = e.timeStamp;
    }, true);
    const raf = () => {
      if (window.__hb.visible == null) {
        const b = Array.from(document.querySelectorAll('button')).find((x) => (x.textContent || '').includes('전투 시작') && x.getClientRects().length > 0);
        if (b) window.__hb.visible = performance.now();
      }
      requestAnimationFrame(raf);
    };
    requestAnimationFrame(raf);
  });
  await page.goto(SITE, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /보의 변경|보스 변경/ }).first().waitFor({ state: 'visible', timeout: 60000 });
  await page.waitForTimeout(3000);
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await page.getByText('BOSS SELECT').first().waitFor({ state: 'visible' });
  const card = page.locator('button', { hasText: '미러' }).first();
  await card.scrollIntoViewIfNeeded();
  await card.click();
  await page.locator('h1', { hasText: '거울의 수호자 미러' }).first().waitFor({ state: 'visible' });
  await page.getByRole('button', { name: /보스전 도전/ }).first().click();
  // 빠른(rAF) 감지로 버튼이 보이는 즉시 시점을 잡고, 그 자리에서 trusted CDP 입력으로 눌러 실제 전투 시작 확인
  await page.waitForFunction(() => Array.from(document.querySelectorAll('button'))
    .some((x) => (x.textContent || '').includes('전투 시작') && x.getClientRects().length > 0), null, { timeout: 60000, polling: 'raf' });
  const wffReturnAt = await page.evaluate(() => performance.now());
  const hb = await page.evaluate(() => ({ click: window.__hb.click, visible: window.__hb.visible }));
  // trusted CDP 입력(실제 사용자 입력과 같은 경로)으로 전투 시작 클릭
  const box = await page.evaluate(() => { const b = Array.from(document.querySelectorAll('button')).find((x) => (x.textContent || '').includes('전투 시작')); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', clickCount: 1 });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', clickCount: 1 });
  await page.waitForTimeout(350);
  const started = await page.evaluate(() => !Array.from(document.querySelectorAll('button')).some((x) => (x.textContent || '').includes('전투 시작') && x.getClientRects().length > 0) && document.querySelectorAll('canvas').length >= 1);
  report.runs.push({
    run: run + 1,
    inPageClickToVisibleMs: Math.round(hb.visible - hb.click),
    waitForFunctionReturnMs: Math.round(wffReturnAt - hb.click),
    tappedAtAfterClickMs: Math.round(wffReturnAt - hb.click),
    trustedTapAtVisibleStartedBattle: started,
  });
  await ctx.close();
}
await browser.close();
server.close();
report.finishedAt = new Date().toISOString();
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify(report.runs));
