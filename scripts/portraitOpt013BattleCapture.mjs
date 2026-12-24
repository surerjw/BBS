/**
 * CMD-20261224-013 P2 — 공용 함수 추출 후 전투 장면 동일 프레임 비교용 캡처.
 *
 * 실행 예
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/portraitOpt013BattleCapture.mjs --dir dist --label after --out docs/data/portrait-opt-cmd013/battle/after
 *
 * - PC 1280x800(dpr1), 4보스 보통 난이도 전투에 진입해 '전투 시작' 후 가상 rAF를 30·120·180회 펌프한다.
 * - 전투 캔버스(480x480) PNG를 저장하고 SHA-256·비투명 픽셀 수·채널 합을 기록한다.
 * - 전투를 끝내지 않고 컨텍스트를 닫으므로 기록 저장(DB 쓰기)은 없다.
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir, stat, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { extname, join, normalize, resolve } from 'node:path';

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i += 1) {
    const k = argv[i];
    if (k.startsWith('--')) {
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) args[k.slice(2)] = true;
      else { args[k.slice(2)] = next; i += 1; }
    }
  }
  return args;
}
const args = parseArgs(process.argv);
const DIR = resolve(args.dir ?? 'dist');
const LABEL = args.label ?? 'after';
const OUT = resolve(args.out ?? join('docs', 'data', 'portrait-opt-cmd013', 'battle', LABEL));
const PORT = Number(process.env.QA_PORT ?? 4591);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
const BOSSES = [
  { id: 'chrono', name: '크로노', frames: [30, 120, 180] },
  { id: 'gearknight', name: '기어 나이트', frames: [30, 120, 180] },
  { id: 'void', name: '보이드', frames: [30, 120, 180] },
  { id: 'mirror', name: '미러', frames: [30, 120, 180] },
];

function startServer() {
  const server = createServer(async (req, res) => {
    try {
      let u = (req.url ?? '/').split('?')[0];
      if (u.startsWith('/BBS/')) u = u.slice('/BBS'.length);
      const rel = normalize(decodeURIComponent(u === '/' || u === '' ? '/index.html' : u)).replace(/^\/+/, '');
      const file = join(DIR, rel);
      const st = await stat(file).catch(() => null);
      if (!st || !st.isFile()) { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('nf'); return; }
      const d = await readFile(file);
      res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream', 'content-length': String(d.length), 'cache-control': 'no-store' });
      res.end(d);
    } catch { res.writeHead(500); res.end('err'); }
  });
  return new Promise((r) => server.listen(PORT, '127.0.0.1', () => r(server)));
}

const INIT_SCRIPT = () => {
  let __a = 0x9e3779b9 >>> 0;
  Math.random = () => { __a = (__a + 0x6d2b79f5) >>> 0; let t = __a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const vt = { hz: 60, vt: 1000, nextId: 1, q: new Map(), errors: [] };
  window.__vt = vt;
  window.requestAnimationFrame = (cb) => { const id = vt.nextId++; vt.q.set(id, cb); return id; };
  window.cancelAnimationFrame = (id) => vt.q.delete(id);
  vt.pump = (n) => { for (let i = 0; i < n; i += 1) { vt.vt += 1000 / vt.hz; const cbs = [...vt.q.values()]; vt.q.clear(); for (const cb of cbs) { try { cb(vt.vt); } catch (e) { vt.errors.push(String(e)); } } } };
};

const server = await startServer();
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
await mkdir(OUT, { recursive: true });
const report = {
  label: LABEL, distDir: DIR, generatedAt: new Date().toISOString(),
  method: 'PC 1280x800 dpr1 · virtual rAF 60Hz · battle canvas 480x480 PNG · pumps after 전투 시작 (30/120/180)',
  captures: [], consoleErrors: [], pageErrors: [], failedRequests: [], dbRequests: [], dbWrites: [],
};

for (const boss of BOSSES) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false });
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(`[${boss.id}] ${m.text().slice(0, 300)}`); });
  page.on('pageerror', (e) => report.pageErrors.push(`[${boss.id}] ${String(e).slice(0, 300)}`));
  page.on('request', (req) => {
    const url = req.url();
    if (url.includes('/rest/v1/')) {
      report.dbRequests.push(`[${boss.id}] ${req.method()} ${url.split('/rest/v1/')[1]?.slice(0, 80)}`);
      if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method())) report.dbWrites.push(`[${boss.id}] ${req.method()} ${url}`);
    }
  });
  page.on('response', (res) => { if (res.status() >= 400 && !res.url().endsWith('favicon.svg')) report.failedRequests.push(`[${boss.id}] ${res.request().method()} ${res.url()} -> ${res.status()}`); });
  await page.addInitScript(INIT_SCRIPT);
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'load' });
  await page.getByText('보스 변경').waitFor({ timeout: 20000 });
  if (boss.id !== 'chrono') {
    await page.getByText('보스 변경').click();
    await page.getByRole('button', { name: new RegExp(boss.name) }).click();
    await page.waitForFunction(() => !document.body.innerText.includes('BOSS SELECT'));
  }
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: '전투 시작' }).click();
  // 가상 rAF로 프레임을 진행하며(각 프레임 후 마이크로태스크 양보) 캔버스를 캡처한다.
  let pumped = 0;
  for (const frame of boss.frames) {
    const delta = frame - pumped;
    await page.evaluate(async (n) => {
      const vt = window.__vt;
      for (let i = 0; i < n; i += 1) { vt.pump(1); await new Promise((r) => setTimeout(r, 0)); }
    }, delta);
    pumped = frame;
    const info = await page.evaluate(() => {
      const canvas = [...document.querySelectorAll('canvas')].find((c) => c.width === 480 && c.height === 480);
      if (!canvas) return { error: 'battle canvas not found', canvases: [...document.querySelectorAll('canvas')].map((c) => ({ w: c.width, h: c.height })) };
      const ctx = canvas.getContext('2d');
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let nonTransparent = 0; let sumR = 0; let sumG = 0; let sumB = 0;
      for (let i = 0; i < img.length; i += 4) { if (img[i + 3] > 0) { nonTransparent += 1; sumR += img[i]; sumG += img[i + 1]; sumB += img[i + 2]; } }
      return { dataUrl: canvas.toDataURL('image/png'), canvasW: canvas.width, canvasH: canvas.height, nonTransparent, sumRGB: [sumR, sumG, sumB] };
    });
    if (info.error) throw new Error(`battle capture failed: ${boss.id}/${frame}: ${JSON.stringify(info)}`);
    const buf = Buffer.from(info.dataUrl.split(',')[1], 'base64');
    const file = join(OUT, `${boss.id}-${String(frame).padStart(3, '0')}f.png`);
    await writeFile(file, buf);
    report.captures.push({
      boss: boss.id, frame, file: file.replace(resolve('.') + '/', ''),
      pngSha256: createHash('sha256').update(buf).digest('hex'), pngBytes: buf.length,
      canvasW: info.canvasW, canvasH: info.canvasH, nonTransparentPixels: info.nonTransparent, sumRGB: info.sumRGB,
    });
  }
  await context.close();
}

await browser.close();
server.close();
const outJson = join(OUT, 'result.json');
await writeFile(outJson, `${JSON.stringify(report, null, 2)}\n`);
console.log(`battle captures: ${report.captures.length} · errors console=${report.consoleErrors.length} page=${report.pageErrors.length} failed=${report.failedRequests.length} db=${report.dbRequests.length} writes=${report.dbWrites.length}`);
console.log(`written: ${outJson}`);
