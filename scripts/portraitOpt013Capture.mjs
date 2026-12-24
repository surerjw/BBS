/**
 * CMD-20261224-013 P2 — BossPortrait 초상 외형·애니메이션 결정론적 캡처.
 *
 * 실행 예
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/portraitOpt013Capture.mjs --dir dist --label after --out docs/data/portrait-opt-cmd013/portraits/after
 *
 * - env-less `vite build` 결과(dist)를 로컬 정적 서버(`/BBS/` base)로 서빙한다. 운영 DB·외부 요청 없음.
 * - requestAnimationFrame을 가상 큐로 바꿔(60Hz 타임스탬프) 벽시계와 무관하게 같은 프레임 수를 그린다.
 *   프레임 표기: 1f = 최초 페인트(tick=1), 이후 tick = 펌프 횟수.
 * - 환경: PC 1280x800(dpr1) · 일반 모바일 390x844(dpr2, isMobile) · 소형 모바일 320x568(dpr2, isMobile)
 * - 4보스 × 공통 [1,30,60,120,300]f + 보스 고유 주기 대표 시점(크로노 314 · 기어 나이트 105 · 보이드 209)
 * - 타이틀 메인 초상 캔버스(논리 260x184)의 PNG를 저장하고 SHA-256·비투명 픽셀 수·채널 합을 기록한다.
 * - 반복 보스 선택(크로노 재선택 30f) 동일성·해제 후 rAF 큐 크기도 기록한다.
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
const OUT = resolve(args.out ?? join('docs', 'data', 'portrait-opt-cmd013', 'portraits', LABEL));
const PORT = Number(process.env.QA_PORT ?? 4590);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };

const VIEWPORTS = [
  { name: 'pc-1280x800', viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
  { name: 'mobile-390x844', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  { name: 'small-320x568', viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
];
const BOSSES = [
  { id: 'chrono', name: '크로노', frames: [1, 30, 60, 120, 300, 314] },
  { id: 'gearknight', name: '기어 나이트', frames: [1, 30, 60, 105, 120, 300] },
  { id: 'void', name: '보이드', frames: [1, 30, 60, 120, 209, 300] },
  { id: 'mirror', name: '미러', frames: [1, 30, 60, 120, 300] },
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
  label: LABEL,
  distDir: DIR,
  generatedAt: new Date().toISOString(),
  method: 'local dist /BBS/ · virtual rAF 60Hz · main portrait canvas (260x184 logical) PNG · frame 1f = first paint (tick=1)',
  viewports: {},
  captures: [],
  repeatChecks: [],
  consoleErrors: [],
  pageErrors: [],
  failedRequests: [],
  dbRequests: [],
  dbWrites: [],
  allRequests: [],
};

const getMainCanvasInfo = () => {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const wantW = Math.round(260 * dpr);
  const wantH = Math.round(184 * dpr);
  const canvases = [...document.querySelectorAll('canvas')].map((c, i) => ({ i, w: c.width, h: c.height }));
  return { dpr, wantW, wantH, canvases };
};

async function captureCanvasPng(page) {
  // 메인 초상 캔버스(논리 260x184)의 픽셀·PNG를 읽는다.
  return page.evaluate(() => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const wantW = Math.round(260 * dpr);
    const wantH = Math.round(184 * dpr);
    const canvas = [...document.querySelectorAll('canvas')].find((c) => c.width === wantW && c.height === wantH);
    if (!canvas) return { error: 'main canvas not found', canvases: [...document.querySelectorAll('canvas')].map((c) => ({ w: c.width, h: c.height })) };
    const ctx = canvas.getContext('2d');
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let nonTransparent = 0; let sumR = 0; let sumG = 0; let sumB = 0; let sumA = 0;
    for (let i = 0; i < img.length; i += 4) {
      const a = img[i + 3];
      if (a > 0) { nonTransparent += 1; sumR += img[i]; sumG += img[i + 1]; sumB += img[i + 2]; sumA += a; }
    }
    return { dataUrl: canvas.toDataURL('image/png'), canvasW: canvas.width, canvasH: canvas.height, nonTransparent, sumR, sumG, sumB, sumA };
  });
}

for (const vp of VIEWPORTS) {
  const context = await browser.newContext({ viewport: vp.viewport, deviceScaleFactor: vp.deviceScaleFactor, isMobile: vp.isMobile, hasTouch: vp.hasTouch });
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(`[${vp.name}] ${m.text().slice(0, 300)}`); });
  page.on('pageerror', (e) => report.pageErrors.push(`[${vp.name}] ${String(e).slice(0, 300)}`));
  page.on('request', (req) => {
    const url = req.url(); const method = req.method();
    report.allRequests.push(`[${vp.name}] ${method} ${url.replace(`http://127.0.0.1:${PORT}`, '')}`);
    if (url.includes('/rest/v1/')) {
      report.dbRequests.push(`[${vp.name}] ${method} ${url.split('/rest/v1/')[1]?.slice(0, 80)}`);
      if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) report.dbWrites.push(`[${vp.name}] ${method} ${url}`);
    }
  });
  page.on('response', (res) => { if (res.status() >= 400 && !res.url().endsWith('favicon.svg')) report.failedRequests.push(`[${vp.name}] ${res.request().method()} ${res.url()} -> ${res.status()}`); });
  await page.addInitScript(INIT_SCRIPT);
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'load' });
  await page.getByText('보스 변경').waitFor({ timeout: 20000 });
  const vpReport = { name: vp.name, deviceScaleFactor: vp.deviceScaleFactor, viewport: vp.viewport, initialQueueSize: null, bossQueueSizes: {} };
  vpReport.initialQueueSize = await page.evaluate(() => window.__vt.q.size);
  await mkdir(join(OUT, vp.name), { recursive: true });

  let current = 'chrono';
  for (const boss of BOSSES) {
    if (boss.id !== current) {
      await page.getByText('보스 변경').click();
      await page.getByRole('button', { name: new RegExp(boss.name) }).click();
      await page.waitForFunction(() => !document.body.innerText.includes('BOSS SELECT'));
      current = boss.id;
    }
    // 새 보스 효과가 rAF 1개를 예약했는지 확인
    const q = await page.evaluate(() => window.__vt.q.size);
    vpReport.bossQueueSizes[boss.id] = q;
    let tick = 0;
    for (const frame of boss.frames) {
      const delta = frame - tick;
      if (delta > 0) await page.evaluate((n) => window.__vt.pump(n), delta);
      tick = frame;
      const info = await captureCanvasPng(page);
      if (info.error) throw new Error(`capture failed: ${vp.name}/${boss.id}/${frame}: ${JSON.stringify(info)}`);
      const b64 = info.dataUrl.split(',')[1];
      const buf = Buffer.from(b64, 'base64');
      const sha = createHash('sha256').update(buf).digest('hex');
      const file = join(OUT, vp.name, `${boss.id}-${String(frame).padStart(3, '0')}f.png`);
      await writeFile(file, buf);
      report.captures.push({
        viewport: vp.name, boss: boss.id, frame, file: file.replace(resolve('.') + '/', ''),
        pngSha256: sha, pngBytes: buf.length, canvasW: info.canvasW, canvasH: info.canvasH,
        nonTransparentPixels: info.nonTransparent, sumRGB: [info.sumR, info.sumG, info.sumB], sumA: info.sumA,
      });
    }
  }
  // 반복 보스 선택: 미러 → 크로노 재선택 후 30f 캡처 (첫 크로노 30f와 비교)
  await page.getByText('보스 변경').click();
  const gridQueue = await page.evaluate(() => window.__vt.q.size);
  vpReport.gridQueueSize = gridQueue;
  await page.getByRole('button', { name: /크로노/ }).click();
  await page.waitForFunction(() => !document.body.innerText.includes('BOSS SELECT'));
  vpReport.queueAfterReselect = await page.evaluate(() => window.__vt.q.size);
  await page.evaluate(() => window.__vt.pump(30));
  const info = await captureCanvasPng(page);
  const buf = Buffer.from(info.dataUrl.split(',')[1], 'base64');
  const file = join(OUT, vp.name, 'chrono-reselect-030f.png');
  await writeFile(file, buf);
  report.repeatChecks.push({ viewport: vp.name, file: file.replace(resolve('.') + '/', ''), pngSha256: createHash('sha256').update(buf).digest('hex'), canvasW: info.canvasW, canvasH: info.canvasH, nonTransparentPixels: info.nonTransparent });
  report.viewports[vp.name] = vpReport;
  await context.close();
}

await browser.close();
server.close();
const outJson = join(OUT, 'result.json');
await writeFile(outJson, `${JSON.stringify(report, null, 2)}\n`);
console.log(`captured ${report.captures.length} portraits + ${report.repeatChecks.length} repeat checks for ${LABEL}`);
console.log(`errors: console=${report.consoleErrors.length} page=${report.pageErrors.length} failed=${report.failedRequests.length} db=${report.dbRequests.length} writes=${report.dbWrites.length}`);
console.log(`written: ${outJson}`);
