/**
 * CMD-20261224-013 P4 — 타이틀 초상 경량화 전/후 성능·전송량 계측 (Beta 6.3.0 기준선 vs P3 후보).
 *
 * 실행 예
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/portraitOpt013Measure.mjs --dir dist --label after --env desktop --runs 5 \
 *        --out docs/data/portrait-opt-cmd013/perf/after/desktop.json
 *
 * - env-less `vite build` 결과(dist)를 로컬 정적 서버(`/BBS/` base, assets max-age=600·텍스트 gzip)로 서빙.
 *   운영 DB·외부 네트워크 요청 없음.
 * - 환경: desktop(1280x800, 제한 없음) / mobile-4x-fast3g(390x844 isMobile, CDP CPU 4x,
 *   1.6Mbps/750kbps/RTT 150ms — DevTools Fast 3G 계열 모사, 실기기 값 아님).
 * - 측정: 타이틀 최초 표시/조작 가능, 초상 최초 표시, 초기 JS(raw/gzip), JS 파싱·실행(CDP Tracing),
 *   타이틀 CPU·JS heap, 전체 JS 누적 다운로드(타이틀 조작 가능·+1s·+3s·사전 로딩 완료·전투 조작 가능),
 *   보스 선택 전환, 사전 로딩 완료 시간, 미러 첫 전투·재입장, 전투 10초 FPS/p95/p99, 콘솔·요청·DB.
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
const DIR = path.resolve(args.dir ?? 'dist');
const LABEL = args.label ?? 'after';
const ENV_NAME = args.env ?? 'desktop';
const RUNS = Number(args.runs ?? 5);
const OUT = path.resolve(args.out ?? path.join('docs', 'data', 'portrait-opt-cmd013', 'perf', LABEL, `${ENV_NAME}.json`));

const ENVS = {
  desktop: {
    name: 'desktop',
    context: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
    cpuRate: 1,
    network: null,
    note: 'headless Chromium 1280x800, CPU/네트워크 제한 없음',
  },
  'mobile-4x-fast3g': {
    name: 'mobile-4x-fast3g',
    context: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
    cpuRate: 4,
    network: { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 93_750 },
    note: 'headless Chromium 390x844 isMobile, CDP CPU 4x 제한, Fast 3G 모사(1.6Mbps/750kbps/RTT 150ms)',
  },
};
const ENV = ENVS[ENV_NAME];
if (!ENV) throw new Error(`unknown env: ${ENV_NAME}`);
if (!fs.existsSync(path.join(DIR, 'index.html'))) throw new Error(`dist not found: ${DIR}`);

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.json': 'application/json', '.ico': 'image/x-icon' };
let serverHits = [];
function resetServerHits() { serverHits = []; }
function snapshotServerHits() { return serverHits.slice(); }
const server = http.createServer((req, res) => {
  try {
    let urlPath = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    if (urlPath.startsWith('/BBS/')) urlPath = urlPath.slice('/BBS/'.length);
    else if (urlPath === '/BBS') urlPath = '';
    if (urlPath === '' || urlPath === '/') urlPath = 'index.html';
    const filePath = path.normalize(path.join(DIR, urlPath));
    if (!filePath.startsWith(DIR)) { res.writeHead(403); res.end(); return; }
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      serverHits.push({ path: `/${urlPath}`, status: 404, bytes: 0 });
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('not found');
      return;
    }
    const ext = path.extname(filePath);
    const stat = fs.statSync(filePath);
    const cacheControl = /^assets\//.test(urlPath) ? 'public, max-age=600' : 'no-cache';
    const compressible = ['.html', '.js', '.css', '.svg', '.json'].includes(ext);
    const useGzip = compressible && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
    const raw = useGzip ? zlib.gzipSync(fs.readFileSync(filePath)) : null;
    const bytes = raw ? raw.length : stat.size;
    serverHits.push({ path: `/${urlPath}`, status: 200, bytes });
    res.writeHead(200, {
      'Content-Type': MIME[ext] ?? 'application/octet-stream',
      'Content-Length': bytes,
      'Cache-Control': cacheControl,
      ...(useGzip ? { 'Content-Encoding': 'gzip' } : {}),
      'Access-Control-Allow-Origin': '*',
    });
    if (raw) res.end(raw);
    else fs.createReadStream(filePath).pipe(res);
  } catch (err) { res.writeHead(500); res.end(String(err)); }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const PORT = server.address().port;
const SITE_URL = `http://127.0.0.1:${PORT}/BBS/`;

function pageInstrumentation() {
  const perf = { marks: {}, longTasks: [] };
  window.__perf = perf;
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) perf.longTasks.push({ start: Math.round(e.startTime), dur: Math.round(e.duration) });
    }).observe({ entryTypes: ['longtask'] });
  } catch { /* noop */ }

  const scan = () => {
    if (document.body) {
      const text = document.body.innerText || '';
      if (perf.marks.titleTextMs == null && /clock tower/i.test(text)) perf.marks.titleTextMs = Math.round(performance.now());
      if (perf.marks.titleInteractiveMs == null) {
        for (const b of document.querySelectorAll('button')) {
          if ((b.textContent || '').includes('보스전 도전') && b.getClientRects().length > 0) {
            perf.marks.titleInteractiveMs = Math.round(performance.now());
            break;
          }
        }
      }
      if (perf.marks.portraitFirstPaintMs == null) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const c = [...document.querySelectorAll('canvas')].find((x) => x.width === Math.round(260 * dpr) && x.height === Math.round(184 * dpr));
        if (c) {
          try {
            const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
            let any = false;
            for (let i = 3; i < d.length; i += 4) { if (d[i] > 0) { any = true; break; } }
            if (any) perf.marks.portraitFirstPaintMs = Math.round(performance.now());
          } catch { /* noop */ }
        }
      }
    }
    if (perf.marks.titleInteractiveMs != null && perf.marks.portraitFirstPaintMs != null) return;
    requestAnimationFrame(scan);
  };
  requestAnimationFrame(scan);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const round1 = (n) => Math.round(n * 10) / 10;
function median(arr) {
  const a = arr.filter((v) => typeof v === 'number' && Number.isFinite(v)).sort((x, y) => x - y);
  if (!a.length) return null;
  const mid = Math.floor(a.length / 2);
  return a.length % 2 ? a[mid] : round1((a[mid - 1] + a[mid]) / 2);
}
function worst(arr) {
  const a = arr.filter((v) => typeof v === 'number' && Number.isFinite(v));
  if (!a.length) return null;
  return { min: a.reduce((m, v) => Math.min(m, v), Infinity), max: a.reduce((m, v) => Math.max(m, v), -Infinity) };
}

function summarizeTrace(events) {
  const map = {
    'v8.parseOnBackground': 'backgroundParseMs',
    'v8.evaluateModule': 'evaluateModuleMs',
    'v8.callFunction': 'callFunctionMs',
    'V8.CompileCode': 'compileCodeMs',
    'V8.ParseProgram': 'parseProgramMs',
    'V8.PreParse': 'preParseMs',
    'V8.CompileIgnition': 'compileIgnitionMs',
  };
  const out = { backgroundParseMs: 0, evaluateModuleMs: 0, callFunctionMs: 0, compileCodeMs: 0, parseProgramMs: 0, preParseMs: 0, compileIgnitionMs: 0 };
  for (const e of events) {
    if (e.ph !== 'X' || typeof e.dur !== 'number') continue;
    const key = map[e.name];
    if (key) out[key] += e.dur / 1000;
  }
  for (const k of Object.keys(out)) out[k] = round1(out[k]);
  return out;
}

async function cdpMetrics(cdp) {
  const { metrics } = await cdp.send('Performance.getMetrics');
  const m = Object.fromEntries(metrics.map((x) => [x.name, x.value]));
  return {
    scriptDurationMs: round1((m.ScriptDuration ?? 0) * 1000),
    taskDurationMs: round1((m.TaskDuration ?? 0) * 1000),
    layoutDurationMs: round1((m.LayoutDuration ?? 0) * 1000),
    recalcStyleDurationMs: round1((m.RecalcStyleDuration ?? 0) * 1000),
    jsHeapUsedSize: m.JSHeapUsedSize ?? null,
    jsHeapTotalSize: m.JSHeapTotalSize ?? null,
    nodes: m.Nodes ?? null,
    documents: m.Documents ?? null,
  };
}

function hashHits(hits) {
  const counts = {};
  for (const h of hits) counts[h.path] = (counts[h.path] ?? 0) + 1;
  return counts;
}
function hitsSince(before, after) {
  const counts = {};
  const base = hashHits(before);
  for (const h of after) counts[h.path] = (counts[h.path] ?? 0) + 1;
  for (const [p, n] of Object.entries(base)) counts[p] = (counts[p] ?? 0) - n;
  return Object.fromEntries(Object.entries(counts).filter(([, v]) => v > 0));
}

async function jsResourceTotals(page) {
  return page.evaluate(() => {
    const js = performance.getEntriesByType('resource').filter((r) => r.initiatorType === 'script' || /\.js(\?|$)/.test(r.name));
    const files = js.map((r) => ({
      path: r.name.replace(location.origin, ''),
      transferSize: r.transferSize,
      decodedBodySize: r.decodedBodySize,
      responseEndMs: Math.round(r.responseEnd),
      startTimeMs: Math.round(r.startTime),
    }));
    return {
      atMs: Math.round(performance.now()),
      requests: files.length,
      transferBytes: files.reduce((s, r) => s + r.transferSize, 0),
      decodedBytes: files.reduce((s, r) => s + r.decodedBodySize, 0),
      files,
    };
  });
}

async function runOnce(browser, runIndex) {
  const run = { run: runIndex + 1, consoleErrors: [], pageErrors: [], failedRequests: [], dbRequests: [], phases: {}, screenshots: [] };
  const context = await browser.newContext(ENV.context);
  const page = await context.newPage();
  page.on('console', (msg) => { if (msg.type() === 'error') run.consoleErrors.push(msg.text()); });
  page.on('pageerror', (err) => run.pageErrors.push(String(err)));
  page.on('requestfailed', (req) => run.failedRequests.push(`${req.method()} ${req.url()} · ${req.failure()?.errorText ?? ''}`));
  page.on('request', (req) => { if (/\/rest\/v1\/|supabase\.co|mzuqlnajrxugutqdvnoi/.test(req.url())) run.dbRequests.push(`${req.method()} ${req.url()}`); });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Performance.enable');
  if (ENV.cpuRate > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: ENV.cpuRate });
  if (ENV.network) await cdp.send('Network.emulateNetworkConditions', ENV.network);
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: false });
  let traceEvents = [];
  cdp.on('Tracing.dataCollected', ({ value }) => { traceEvents.push(...value); });
  await page.addInitScript(pageInstrumentation);

  try {
    // ── A. 콜드 로딩 ──
    resetServerHits();
    const traceDone = new Promise((resolve) => cdp.once('Tracing.tracingComplete', resolve));
    await cdp.send('Tracing.start', { categories: 'devtools.timeline,v8,v8.execute,disabled-by-default-v8.compile' });
    const tNav = Date.now();
    await page.goto(SITE_URL, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForFunction(() => window.__perf?.marks?.titleInteractiveMs != null, null, { timeout: 120000 });
    const navWallMs = Date.now() - tNav;
    await cdp.send('Tracing.end');
    await traceDone;
    // 초상 최초 표시까지(최대 3초)
    const pDeadline = Date.now() + 3000;
    while (Date.now() < pDeadline && (await page.evaluate(() => window.__perf.marks.portraitFirstPaintMs == null))) await sleep(20);

    const marks = await page.evaluate(() => ({ ...window.__perf.marks }));
    const paintEntries = await page.evaluate(() => performance.getEntriesByType('paint').map((p) => ({ name: p.name, startTime: Math.round(p.startTime) })));
    const jsAtTitle = await jsResourceTotals(page);
    const resAtTitle = await page.evaluate(() => performance.getEntriesByType('resource').map((r) => ({
      path: r.name.replace(location.origin, ''), initiatorType: r.initiatorType, transferSize: r.transferSize, encodedBodySize: r.encodedBodySize,
      decodedBodySize: r.decodedBodySize, durationMs: Math.round(r.duration), startTimeMs: Math.round(r.startTime), responseEndMs: Math.round(r.responseEnd),
    })));
    const navTiming = await page.evaluate(() => {
      const n = performance.getEntriesByType('navigation')[0];
      return n ? { domContentLoadedMs: Math.round(n.domContentLoadedEventEnd), loadEventMs: Math.round(n.loadEventEnd), transferSize: n.transferSize, decodedBodySize: n.decodedBodySize } : null;
    });
    const coldMetrics = await cdpMetrics(cdp);
    const coldHits = snapshotServerHits();
    const coldCss = resAtTitle.filter((r) => /\.css(\?|$)/.test(r.path));
    const coldAudio = resAtTitle.filter((r) => /\.mp3(\?|$)/.test(r.path));
    const coldJs = resAtTitle.filter((r) => r.initiatorType === 'script' || /\.js(\?|$)/.test(r.path));

    run.phases.coldLoad = {
      titleTextMs: marks.titleTextMs,
      titleInteractiveMs: marks.titleInteractiveMs,
      portraitFirstPaintMs: marks.portraitFirstPaintMs ?? null,
      navWallMs,
      paint: paintEntries,
      navigation: navTiming,
      initialJs: {
        requests: coldJs.length,
        files: coldJs.map((r) => ({ path: r.path, transferSize: r.transferSize, decodedBodySize: r.decodedBodySize, durationMs: r.durationMs })),
        rawBytes: coldJs.reduce((s, r) => s + r.decodedBodySize, 0),
        gzipBytes: coldJs.reduce((s, r) => s + r.transferSize, 0),
      },
      initialCss: { rawBytes: coldCss.reduce((s, r) => s + r.decodedBodySize, 0), gzipBytes: coldCss.reduce((s, r) => s + r.transferSize, 0) },
      audioRequestedOnColdLoad: coldAudio.map((r) => r.path),
      jsTrace: summarizeTrace(traceEvents),
      cdpMetrics: coldMetrics,
      serverHits: hashHits(coldHits),
      longTasks: await page.evaluate(() => window.__perf.longTasks.slice()),
    };

    // ── B. 전체 JS 다운로드 누적 타임라인(+1s, +3s, 사전 로딩 완료) ──
    const tTitleEnd = await page.evaluate(() => performance.now());
    await sleep(1000);
    const jsPlus1s = await jsResourceTotals(page);
    await sleep(2000);
    const jsPlus3s = await jsResourceTotals(page);
    // 선택 보스(크로노) 사전 로딩 완료 대기: BossBattle-*.js 응답 완료(최대 6초)
    let preloadEntry = null;
    const plDeadline = Date.now() + 6000;
    while (Date.now() < plDeadline) {
      preloadEntry = await page.evaluate(() => {
        const r = performance.getEntriesByType('resource').find((x) => /BossBattle-.*\.js(\?|$)/.test(x.name));
        return r ? { path: r.name.replace(location.origin, ''), startTimeMs: Math.round(r.startTime), responseEndMs: Math.round(r.responseEnd), durationMs: Math.round(r.duration), transferSize: r.transferSize, decodedBodySize: r.decodedBodySize } : null;
      });
      if (preloadEntry && preloadEntry.responseEndMs > 0) break;
      await sleep(50);
    }
    const jsAtPreload = await jsResourceTotals(page);
    const allAtPreload = await page.evaluate(() => performance.getEntriesByType('resource').filter((r) => /\.js(\?|$)/.test(r.name)).map((r) => r.name.replace(location.origin, '')));
    run.phases.timeline = {
      titleInteractiveAtMs: Math.round(tTitleEnd),
      atTitleInteractive: { transferBytes: jsAtTitle.transferBytes, decodedBytes: jsAtTitle.decodedBytes, requests: jsAtTitle.requests },
      plus1s: { atMs: jsPlus1s.atMs, transferBytes: jsPlus1s.transferBytes, decodedBytes: jsPlus1s.decodedBytes, requests: jsPlus1s.requests, newFiles: jsPlus1s.files.filter((f) => !jsAtTitle.files.some((x) => x.path === f.path)).map((f) => f.path) },
      plus3s: { atMs: jsPlus3s.atMs, transferBytes: jsPlus3s.transferBytes, decodedBytes: jsPlus3s.decodedBytes, requests: jsPlus3s.requests, newFiles: jsPlus3s.files.filter((f) => !jsAtTitle.files.some((x) => x.path === f.path)).map((f) => f.path) },
      preloadComplete: {
        entry: preloadEntry,
        completeMs: preloadEntry ? Math.round(preloadEntry.responseEndMs) : null,
        jsPaths: allAtPreload,
        atMs: jsAtPreload.atMs,
        transferBytes: jsAtPreload.transferBytes,
        decodedBytes: jsAtPreload.decodedBytes,
        requests: jsAtPreload.requests,
        bossChunks: allAtPreload.filter((p) => /(BossBattle|GearKnightBattle|VoidBattle|MirrorBattle)-/.test(p)),
      },
    };

    // ── C. 보스 선택 전환 시간 ──
    const tGrid0 = await page.evaluate(() => performance.now());
    await page.getByRole('button', { name: /보스 변경/ }).click();
    await page.getByText('BOSS SELECT').first().waitFor({ timeout: 15000 });
    const gridOpenMs = Math.round((await page.evaluate(() => performance.now())) - tGrid0);
    async function selectBoss(cardText, headingText) {
      const t0 = await page.evaluate(() => performance.now());
      const card = page.locator('button', { hasText: cardText }).first();
      await card.scrollIntoViewIfNeeded();
      await card.click();
      await page.locator('h1', { hasText: headingText }).first().waitFor({ state: 'visible', timeout: 15000 });
      return Math.round((await page.evaluate(() => performance.now())) - t0);
    }
    const selectGearKnightMs = await selectBoss('기어 나이트', '기계 탑의 수호자 기어 나이트');
    await page.getByRole('button', { name: /보스 변경/ }).click();
    await page.getByText('BOSS SELECT').first().waitFor({ timeout: 15000 });
    const selectMirrorMs = await selectBoss('미러', '거울의 수호자 미러');
    run.phases.bossSwitch = { gridOpenMs, selectGearKnightMs, selectMirrorMs };

    // ── D. 미러 첫 전투 진입 → 전투 시작 → 10초 프레임 ──
    const hitsBeforeEntry = snapshotServerHits();
    const mBefore = await cdpMetrics(cdp);
    const tEntry = await page.evaluate(() => performance.now());
    await page.getByRole('button', { name: /보스전 도전/ }).first().click();
    // 전투 화면 진입 신호: 전투 화면의 '전투 시작' 버튼(타이틀에는 없는 버튼)
    await page.getByRole('button', { name: '전투 시작' }).first().waitFor({ state: 'visible', timeout: 120000 });
    const enterMs = Math.round((await page.evaluate(() => performance.now())) - tEntry);
    const mAfter = await cdpMetrics(cdp);
    const hitsAfterEntry = snapshotServerHits();
    run.phases.mirrorFirstEntry = {
      enterMs,
      scriptDeltaMs: round1(mAfter.scriptDurationMs - mBefore.scriptDurationMs),
      taskDeltaMs: round1(mAfter.taskDurationMs - mBefore.taskDurationMs),
      newServerHits: hitsSince(hitsBeforeEntry, hitsAfterEntry),
    };

    const startBtn = page.getByRole('button', { name: '전투 시작' }).first();
    await startBtn.waitFor({ state: 'visible', timeout: 30000 });
    const battleBefore = await cdpMetrics(cdp);
    const tStart = await page.evaluate(() => performance.now());
    await startBtn.click();
    await page.getByRole('button', { name: '전투 시작' }).first().waitFor({ state: 'detached', timeout: 30000 });
    const battleStartMs = Math.round((await page.evaluate(() => performance.now())) - tStart);
    await page.waitForTimeout(200);
    const jsAtBattle = await jsResourceTotals(page);
    const battleHeap0 = await cdpMetrics(cdp);
    const longTasksBeforeBattle = await page.evaluate(() => window.__perf.longTasks.length);
    const frameStats = await page.evaluate(async () => {
      const frames = [];
      let last = performance.now();
      const start = last;
      let dir = 'ArrowLeft';
      const send = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true }));
      send('keydown', dir);
      const moveTimer = setInterval(() => { send('keyup', dir); dir = dir === 'ArrowLeft' ? 'ArrowRight' : 'ArrowLeft'; send('keydown', dir); }, 450);
      await new Promise((resolve) => {
        const tick = (now) => {
          frames.push(now - last); last = now;
          if (now - start < 10000) requestAnimationFrame(tick);
          else resolve();
        };
        requestAnimationFrame(tick);
      });
      clearInterval(moveTimer); send('keyup', dir);
      const sorted = [...frames].sort((a, b) => a - b);
      const sum = frames.reduce((s, v) => s + v, 0);
      const round1 = (v) => Math.round(v * 10) / 10;
      const q = (p) => round1(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))]);
      return {
        frameCount: frames.length,
        durationMs: Math.round(performance.now() - start),
        avgFps: round1(1000 / (sum / frames.length)),
        p50: q(0.5), p95: q(0.95), p99: q(0.99), max: round1(sorted[sorted.length - 1]),
        over25ms: frames.filter((f) => f > 25).length,
        over50ms: frames.filter((f) => f > 50).length,
        over100ms: frames.filter((f) => f > 100).length,
      };
    });
    const battleHeap10 = await cdpMetrics(cdp);
    const longTasksDuringFrames = await page.evaluate((n) => window.__perf.longTasks.slice(n), longTasksBeforeBattle);
    const overlayText = await page.evaluate(() => {
      const t = document.body.innerText || '';
      if (t.includes('패배')) return 'defeat';
      if (t.includes('승리!')) return 'victory';
      if (t.includes('일시정지')) return 'paused';
      return 'playing';
    });
    const mp3AtBattle = await page.evaluate(() => performance.getEntriesByType('resource').filter((r) => /\.mp3(\?|$)/.test(r.name)).map((r) => ({
      path: r.name.replace(location.origin, ''), transferSize: r.transferSize, decodedBodySize: r.decodedBodySize, responseEndMs: Math.round(r.responseEnd), durationMs: Math.round(r.duration),
    })));
    run.phases.mirrorBattle = {
      battleStartMs,
      frames: frameStats,
      overlayAtEnd: overlayText,
      longTasks: longTasksDuringFrames,
      heap: {
        scriptBeforeStartMs: battleBefore.scriptDurationMs,
        scriptAtStartMs: battleHeap0.scriptDurationMs,
        scriptAt10sMs: battleHeap10.scriptDurationMs,
        heapAtStart: battleHeap0.jsHeapUsedSize,
        heapAt10s: battleHeap10.jsHeapUsedSize,
        heapDeltaBytes: battleHeap10.jsHeapUsedSize - battleHeap0.jsHeapUsedSize,
      },
      jsAtBattleInteractive: { atMs: jsAtBattle.atMs, transferBytes: jsAtBattle.transferBytes, decodedBytes: jsAtBattle.decodedBytes, requests: jsAtBattle.requests, newFiles: jsAtBattle.files.filter((f) => !jsAtTitle.files.some((x) => x.path === f.path)).map((f) => f.path) },
      mp3Resources: mp3AtBattle,
    };

    // ── E. 타이틀 복귀 → 미러 재입장 ──
    async function leaveToTitle() {
      const deadline = Date.now() + 30000;
      while (Date.now() < deadline) {
        const state = await page.evaluate(() => {
          const buttons = Array.from(document.querySelectorAll('button'));
          const titleBtn = buttons.find((x) => (x.textContent || '').includes('보스전 도전') && x.getClientRects().length > 0);
          if (titleBtn) return 'title';
          const exit = buttons.find((x) => ['타이틀로', '기록 없이 나가기', '기록 없이 타이틀로'].includes((x.textContent || '').trim()));
          if (exit) { exit.click(); return 'clicked'; }
          return 'none';
        });
        if (state === 'title') return;
        await page.waitForTimeout(150);
      }
      throw new Error('leaveToTitle timeout');
    }
    await leaveToTitle();
    const hitsBeforeRe = snapshotServerHits();
    await page.getByRole('button', { name: /보스 변경/ }).click();
    await page.getByText('BOSS SELECT').first().waitFor({ timeout: 15000 });
    const card = page.locator('button', { hasText: '미러' }).first();
    await card.scrollIntoViewIfNeeded();
    await card.click();
    await page.locator('h1', { hasText: '거울의 수호자 미러' }).first().waitFor({ state: 'visible', timeout: 15000 });
    const tRe = await page.evaluate(() => performance.now());
    await page.getByRole('button', { name: /보스전 도전/ }).first().click();
    await page.getByRole('button', { name: '전투 시작' }).first().waitFor({ state: 'visible', timeout: 120000 });
    const reentryMs = Math.round((await page.evaluate(() => performance.now())) - tRe);
    const hitsAfterRe = snapshotServerHits();
    run.phases.mirrorReentry = { reentryMs, newServerHits: hitsSince(hitsBeforeRe, hitsAfterRe) };
  } catch (err) {
    run.error = String(err && err.stack ? err.stack : err);
  } finally {
    await context.close().catch(() => {});
  }
  return run;
}

const report = {
  label: LABEL, env: ENV.name, envNote: ENV.note, distDir: DIR, siteUrl: SITE_URL, runsRequested: RUNS,
  startedAt: new Date().toISOString(),
  notes: [
    'env-less vite build 결과를 로컬 정적 서버(/BBS/)로 서빙 — 운영 DB·외부 요청 없음',
    'headless Chromium(서버) 모사 측정이며 실제 모바일 실기기 값이 아님',
    'rAF 프레임 간격·JS heap은 참고값(서버 headless)',
    'CDP Tracing(devtools.timeline,v8,v8.execute,disabled-by-default-v8.compile)은 콜드 로딩 구간에만 켬',
  ],
  runs: [],
};
const browser = await chromium.launch({ headless: true });
fs.mkdirSync(path.dirname(OUT), { recursive: true });
try {
  for (let i = 0; i < RUNS; i += 1) {
    const r = await runOnce(browser, i);
    report.runs.push(r);
    process.stderr.write(`[${LABEL}/${ENV.name}] run ${i + 1}/${RUNS} ${r.error ? 'ERROR ' + r.error.split('\n')[0] : 'ok'}\n`);
  }
} finally {
  await browser.close();
  server.close();
  report.finishedAt = new Date().toISOString();
  const ok = report.runs.filter((r) => !r.error);
  const pick = (fn) => ok.map(fn).filter((v) => typeof v === 'number' && Number.isFinite(v));
  const agg = (fn) => ({ median: median(pick(fn)), worst: worst(pick(fn)) });
  report.aggregate = {
    validRuns: ok.length,
    errors: report.runs.filter((r) => r.error).map((r) => r.error),
    coldLoad: {
      titleTextMs: agg((r) => r.phases.coldLoad?.titleTextMs),
      titleInteractiveMs: agg((r) => r.phases.coldLoad?.titleInteractiveMs),
      portraitFirstPaintMs: agg((r) => r.phases.coldLoad?.portraitFirstPaintMs),
      initialJsRawBytes: agg((r) => r.phases.coldLoad?.initialJs?.rawBytes),
      initialJsGzipBytes: agg((r) => r.phases.coldLoad?.initialJs?.gzipBytes),
      scriptDurationMs: agg((r) => r.phases.coldLoad?.cdpMetrics?.scriptDurationMs),
      taskDurationMs: agg((r) => r.phases.coldLoad?.cdpMetrics?.taskDurationMs),
      backgroundParseMs: agg((r) => r.phases.coldLoad?.jsTrace?.backgroundParseMs),
      evaluateModuleMs: agg((r) => r.phases.coldLoad?.jsTrace?.evaluateModuleMs),
      callFunctionMs: agg((r) => r.phases.coldLoad?.jsTrace?.callFunctionMs),
      compileCodeMs: agg((r) => r.phases.coldLoad?.jsTrace?.compileCodeMs),
      jsHeapUsedSize: agg((r) => r.phases.coldLoad?.cdpMetrics?.jsHeapUsedSize),
    },
    timeline: {
      jsAtTitleTransferBytes: agg((r) => r.phases.timeline?.atTitleInteractive?.transferBytes),
      jsAtTitleDecodedBytes: agg((r) => r.phases.timeline?.atTitleInteractive?.decodedBytes),
      jsPlus1sTransferBytes: agg((r) => r.phases.timeline?.plus1s?.transferBytes),
      jsPlus1sDecodedBytes: agg((r) => r.phases.timeline?.plus1s?.decodedBytes),
      jsPlus3sTransferBytes: agg((r) => r.phases.timeline?.plus3s?.transferBytes),
      jsPlus3sDecodedBytes: agg((r) => r.phases.timeline?.plus3s?.decodedBytes),
      preloadCompleteMs: agg((r) => r.phases.timeline?.preloadComplete?.completeMs),
      jsAtPreloadTransferBytes: agg((r) => r.phases.timeline?.preloadComplete?.transferBytes),
      jsAtPreloadDecodedBytes: agg((r) => r.phases.timeline?.preloadComplete?.decodedBytes),
      jsAtBattleTransferBytes: agg((r) => r.phases.mirrorBattle?.jsAtBattleInteractive?.transferBytes),
      jsAtBattleDecodedBytes: agg((r) => r.phases.mirrorBattle?.jsAtBattleInteractive?.decodedBytes),
    },
    bossSwitch: {
      gridOpenMs: agg((r) => r.phases.bossSwitch?.gridOpenMs),
      selectGearKnightMs: agg((r) => r.phases.bossSwitch?.selectGearKnightMs),
      selectMirrorMs: agg((r) => r.phases.bossSwitch?.selectMirrorMs),
    },
    entries: {
      mirrorFirstMs: agg((r) => r.phases.mirrorFirstEntry?.enterMs),
      mirrorFirstScriptDeltaMs: agg((r) => r.phases.mirrorFirstEntry?.scriptDeltaMs),
      mirrorReentryMs: agg((r) => r.phases.mirrorReentry?.reentryMs),
      battleStartMs: agg((r) => r.phases.mirrorBattle?.battleStartMs),
    },
    battle: {
      avgFps: agg((r) => r.phases.mirrorBattle?.frames?.avgFps),
      p95FrameMs: agg((r) => r.phases.mirrorBattle?.frames?.p95),
      p99FrameMs: agg((r) => r.phases.mirrorBattle?.frames?.p99),
      maxFrameMs: agg((r) => r.phases.mirrorBattle?.frames?.max),
      over25ms: agg((r) => r.phases.mirrorBattle?.frames?.over25ms),
      over50ms: agg((r) => r.phases.mirrorBattle?.frames?.over50ms),
      over100ms: agg((r) => r.phases.mirrorBattle?.frames?.over100ms),
      heapAtStart: agg((r) => r.phases.mirrorBattle?.heap?.heapAtStart),
      heapDelta10s: agg((r) => r.phases.mirrorBattle?.heap?.heapDeltaBytes),
    },
    integrity: {
      consoleErrorsTotal: ok.reduce((s, r) => s + r.consoleErrors.length, 0),
      pageErrorsTotal: ok.reduce((s, r) => s + r.pageErrors.length, 0),
      failedRequestsTotal: ok.reduce((s, r) => s + r.failedRequests.length, 0),
      dbRequestsTotal: ok.reduce((s, r) => s + r.dbRequests.length, 0),
      coldAudioRequestedRuns: ok.filter((r) => (r.phases.coldLoad?.audioRequestedOnColdLoad ?? []).length > 0).length,
      coldBossChunkRuns: ok.filter((r) => (r.phases.coldLoad?.initialJs?.files ?? []).some((f) => /(BossBattle|GearKnightBattle|VoidBattle|MirrorBattle)-/.test(f.path))).length,
      preloadBossChunks: ok.map((r) => r.phases.timeline?.preloadComplete?.bossChunks),
      consoleErrorSamples: ok.flatMap((r) => r.consoleErrors).slice(0, 5),
    },
  };
  fs.writeFileSync(OUT, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify(report.aggregate, null, 2));
  console.log(`written: ${OUT}`);
}
