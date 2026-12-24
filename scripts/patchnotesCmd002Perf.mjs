/**
 * CMD-20261225-002 P4 — PatchNotesModal 동적 로딩 성능 실측 (Beta 6.3.1 기준선 vs 후보, env-less 동일 빌드).
 *
 * 실행 예
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/patchnotesCmd002Perf.mjs --baseline-dir /workspace/BBS_patchnotes_cmd002_baseline/dist \
 *        --candidate-dir dist --runs 5 --out docs/data/patchnotes-cmd002/perf
 *
 * - desktop(1280x800, 제한 없음) / mobile(390x844 isMobile, CDP CPU 4x, 1.6Mbps/93.75kbps/RTT 150ms) 각 5회.
 * - 정밀 수치는 페이지 내부 이벤트 타임스탬프(click 이벤트 → rAF에서 로딩/본문/조작 가능 감지)로 측정.
 *   Playwright waitFor는 기능 성공 확인용으로만 사용한다.
 * - 측정: 초기 JS 원본/gzip, 타이틀 조작 가능 시점, 그 시점 누적 전송, 패치노트 미열기 시 청크 요청 0,
 *   최초 열기(클릭→로딩 표시, 클릭→본문 표시, 클릭→실제 조작 가능), 재열기(캐시), 청크 다운로드/파싱, 오류·DB.
 */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';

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
const BASE_DIR = path.resolve(args['baseline-dir']);
const CAND_DIR = path.resolve(args['candidate-dir'] ?? 'dist');
const RUNS = Number(args.runs ?? 5);
const OUT = path.resolve(args.out ?? path.join('docs', 'data', 'patchnotes-cmd002', 'perf'));
fs.mkdirSync(OUT, { recursive: true });

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.json': 'application/json' };
function createServer(rootDir) {
  const hits = [];
  const server = http.createServer((req, res) => {
    let urlPath = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    if (urlPath.startsWith('/BBS/')) urlPath = urlPath.slice('/BBS/'.length);
    if (!urlPath || urlPath === '/') urlPath = 'index.html';
    const filePath = path.normalize(path.join(rootDir, urlPath));
    if (!filePath.startsWith(rootDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      hits.push({ path: `/${urlPath}`, status: 404, bytes: 0 });
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('not found');
      return;
    }
    const ext = path.extname(filePath);
    const compressible = ['.html', '.js', '.css', '.svg', '.json'].includes(ext);
    const gz = compressible && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
    const raw = gz ? zlib.gzipSync(fs.readFileSync(filePath)) : null;
    const body = raw ?? fs.readFileSync(filePath);
    const cacheControl = /^assets\//.test(urlPath) ? 'public, max-age=600' : 'no-cache';
    hits.push({ path: `/${urlPath}`, status: 200, bytes: body.length });
    res.writeHead(200, {
      'Content-Type': MIME[ext] ?? 'application/octet-stream',
      'Content-Length': String(body.length),
      'Cache-Control': cacheControl,
      ...(gz ? { 'Content-Encoding': 'gzip' } : {}),
    });
    res.end(body);
  });
  return { server, hits };
}

const ENVS = {
  desktop: {
    context: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
    cpuRate: 1,
    network: null,
    note: 'headless Chromium 1280x800 · CPU/네트워크 제한 없음',
  },
  mobile: {
    context: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
    cpuRate: 4,
    network: { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 93_750 },
    note: 'headless Chromium 390x844 isMobile · CDP CPU 4x · 1.6Mbps/93.75kbps/RTT 150ms',
  },
};

const CHUNK_RE = /\/assets\/PatchNotesModal-[A-Za-z0-9_-]+\.js/;

function artifactSummary(dir) {
  const assets = path.join(dir, 'assets');
  const files = fs.readdirSync(assets);
  const indexJs = files.find((f) => /^index-.*\.js$/.test(f));
  const indexCss = files.find((f) => /^index-.*\.css$/.test(f));
  const patchChunks = files.filter((f) => /^PatchNotesModal-.*\.js$/.test(f));
  const info = (f) => {
    const p = path.join(assets, f);
    const buf = fs.readFileSync(p);
    return { file: f, rawBytes: buf.length, gzipBytes: zlib.gzipSync(buf, { level: 9 }).length, sha256: crypto.createHash('sha256').update(buf).digest('hex') };
  };
  const html = fs.readFileSync(path.join(dir, 'index.html'));
  return {
    dir,
    indexHtmlBytes: html.length,
    indexJs: info(indexJs),
    indexCss: info(indexCss),
    patchChunks: patchChunks.map(info),
  };
}

/** 페이지 내부 계측: click 이벤트와 rAF 전환 감지 시각을 performance.now()로 기록. */
function pageInstrumentation() {
  const pn = { triggerClicks: [], loadingShownMs: [], loadedShownMs: [], loadedInteractiveMs: [], dialogClosedMs: [], titleInteractiveMs: null, longTasks: [] };
  window.__pnPerf = pn;
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) pn.longTasks.push({ start: Math.round(e.startTime), dur: Math.round(e.duration) });
    }).observe({ entryTypes: ['longtask'] });
  } catch { /* noop */ }
  window.addEventListener('click', (event) => {
    const el = event.target instanceof Element ? event.target.closest('button') : null;
    if (el && el.getAttribute('aria-label') === '패치노트 열기') {
      pn.triggerClicks.push(Math.round(performance.now() * 10) / 10);
    }
  }, true);

  let prevState = 'none';
  let interactiveMarked = false;
  const scan = () => {
    const now = Math.round(performance.now() * 10) / 10;
    if (document.body) {
      if (pn.titleInteractiveMs == null) {
        for (const b of document.querySelectorAll('button')) {
          if ((b.textContent || '').includes('보스전 도전') && b.getClientRects().length > 0) {
            pn.titleInteractiveMs = now;
            break;
          }
        }
      }
      const loadingDlg = document.querySelector('[role="dialog"][aria-busy="true"]');
      const loadedDlg = document.querySelector('[role="dialog"]');
      let state = 'none';
      if (loadingDlg) state = 'loading';
      else if (loadedDlg && loadedDlg.querySelector('#patch-notes-title') && (loadedDlg.innerText || '').includes('업데이트 소식')) state = 'loaded';
      if (state !== prevState) {
        if (state === 'loading') pn.loadingShownMs.push(now);
        if (state === 'loaded') { pn.loadedShownMs.push(now); interactiveMarked = false; }
        if (state === 'none') pn.dialogClosedMs.push(now);
        prevState = state;
      }
      if (state === 'loaded' && !interactiveMarked) {
        const btn = loadedDlg.querySelector('button[aria-label="패치노트 닫기"]');
        if (btn) {
          const r = btn.getBoundingClientRect();
          const hit = r.width > 0 ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null;
          if (hit === btn || (hit && btn.contains(hit))) {
            pn.loadedInteractiveMs.push(now);
            interactiveMarked = true;
          }
        }
      }
    }
    requestAnimationFrame(scan);
  };
  requestAnimationFrame(scan);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const round1 = (n) => Math.round(n * 10) / 10;
function stats(arr) {
  const a = arr.filter((v) => typeof v === 'number' && Number.isFinite(v)).sort((x, y) => x - y);
  if (!a.length) return null;
  const mid = Math.floor(a.length / 2);
  const med = a.length % 2 ? a[mid] : round1((a[mid - 1] + a[mid]) / 2);
  return { median: med, min: a[0], max: a[a.length - 1], values: arr.map((v) => (typeof v === 'number' ? round1(v) : v)) };
}

async function runOnce(browser, siteUrl, envName, runIndex) {
  const ENV = ENVS[envName];
  const run = { run: runIndex + 1, consoleErrors: [], pageErrors: [], failedRequests: [], dbRequests: [] };
  const context = await browser.newContext(ENV.context);
  const page = await context.newPage();
  page.on('console', (msg) => { if (msg.type() === 'error') run.consoleErrors.push(msg.text()); });
  page.on('pageerror', (err) => run.pageErrors.push(String(err)));
  page.on('requestfailed', (req) => run.failedRequests.push(`${req.method()} ${req.url()} · ${req.failure()?.errorText ?? ''}`));
  page.on('request', (req) => {
    if (/\/rest\/v1\/|supabase\.co|mzuqlnajrxugutqdvnoi/.test(req.url())) run.dbRequests.push(`${req.method()} ${req.url()}`);
  });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Performance.enable');
  if (ENV.cpuRate > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: ENV.cpuRate });
  if (ENV.network) await cdp.send('Network.emulateNetworkConditions', ENV.network);
  await page.addInitScript(pageInstrumentation);

  await page.goto(siteUrl, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__pnPerf?.titleInteractiveMs != null, null, { timeout: 120000 });
  await sleep(1000);

  const atTitle1s = await page.evaluate(() => {
    const res = performance.getEntriesByType('resource').map((r) => ({
      path: r.name.replace(location.origin, ''), initiatorType: r.initiatorType, transferSize: r.transferSize,
      decodedBodySize: r.decodedBodySize, startTimeMs: Math.round(r.startTime), responseEndMs: Math.round(r.responseEnd), durationMs: Math.round(r.duration),
    }));
    const jsAll = res.filter((r) => /\.js(\?|$)/.test(r.path));
    const titleAt = window.__pnPerf.titleInteractiveMs;
    const jsAtTitle = jsAll.filter((r) => r.responseEndMs <= titleAt + 1);
    return {
      marks: { ...window.__pnPerf, longTasks: undefined },
      resources: res,
      atTitleJs: {
        files: jsAtTitle.map((r) => r.path),
        transferBytes: jsAtTitle.reduce((s, r) => s + r.transferSize, 0),
        decodedBytes: jsAtTitle.reduce((s, r) => s + r.decodedBodySize, 0),
      },
      nav: (() => { const n = performance.getEntriesByType('navigation')[0]; return n ? { domContentLoadedMs: Math.round(n.domContentLoadedEventEnd), loadEventMs: Math.round(n.loadEventEnd) } : null; })(),
    };
  });
  await sleep(2000); // 타이틀 유휴 + 사전 로딩 관찰 (패치노트 미열기 3초)
  const atTitle3s = await page.evaluate(() => ({
    patchChunkRequests: performance.getEntriesByType('resource').filter((r) => /PatchNotesModal-/.test(r.name)).length,
    jsPaths: performance.getEntriesByType('resource').filter((r) => /\.js(\?|$)/.test(r.name)).map((r) => r.name.replace(location.origin, '')),
    marks: { ...window.__pnPerf, longTasks: undefined },
  }));

  // 1) 최초 열기 — 신뢰된 클릭
  await page.getByRole('button', { name: '패치노트 열기' }).click();
  await page.waitForFunction(() => window.__pnPerf.loadedInteractiveMs.length >= 1, null, { timeout: 60000 });
  const afterFirstOpen = await page.evaluate(() => {
    const res = performance.getEntriesByType('resource').filter((r) => /PatchNotesModal-/.test(r.name) || /\.js(\?|$)/.test(r.name)).map((r) => ({
      path: r.name.replace(location.origin, ''), transferSize: r.transferSize, decodedBodySize: r.decodedBodySize,
      startTimeMs: Math.round(r.startTime), responseEndMs: Math.round(r.responseEnd), durationMs: Math.round(r.duration),
    }));
    return {
      marks: { ...window.__pnPerf, longTasks: undefined },
      jsResources: res,
      patchChunkEntries: res.filter((r) => /PatchNotesModal-/.test(r.path)),
      dialogTextOk: (document.querySelector('[role="dialog"]')?.innerText || '').includes('업데이트 소식'),
    };
  });
  // 조작 가능 교차 확인: 실제로 닫기 버튼 클릭 → 닫힘
  await page.getByRole('button', { name: '패치노트 닫기' }).click();
  await page.waitForFunction(() => !document.querySelector('[role="dialog"]'), null, { timeout: 15000 });
  const closedByTrustedClick = true;

  // 2) 재열기 — 캐시
  await page.getByRole('button', { name: '패치노트 열기' }).click();
  await page.waitForFunction(() => window.__pnPerf.loadedInteractiveMs.length >= 2, null, { timeout: 60000 });
  const afterReopen = await page.evaluate(() => ({
    marks: { ...window.__pnPerf, longTasks: undefined },
    patchChunkRequests: performance.getEntriesByType('resource').filter((r) => /PatchNotesModal-/.test(r.name)).length,
    patchChunkEntries: performance.getEntriesByType('resource').filter((r) => /PatchNotesModal-/.test(r.name)).map((r) => ({ path: r.name.replace(location.origin, ''), transferSize: r.transferSize, decodedBodySize: r.decodedBodySize, startTimeMs: Math.round(r.startTime), responseEndMs: Math.round(r.responseEnd) })),
  }));
  await page.getByRole('button', { name: '패치노트 닫기' }).click();
  await page.waitForFunction(() => !document.querySelector('[role="dialog"]'), null, { timeout: 15000 });

  const p = afterReopen.marks;
  const click1 = p.triggerClicks[0];
  const click2 = p.triggerClicks[1];
  run.metrics = {
    titleInteractiveMs: atTitle1s.marks.titleInteractiveMs,
    atTitleJsTransferBytes: atTitle1s.atTitleJs.transferBytes,
    atTitleJsDecodedBytes: atTitle1s.atTitleJs.decodedBytes,
    atTitleJsFiles: atTitle1s.atTitleJs.files,
    atTitle1sJsTransferBytes: atTitle1s.resources.filter((r) => /\.js(\?|$)/.test(r.path)).reduce((s, r) => s + r.transferSize, 0),
    atTitle1sJsDecodedBytes: atTitle1s.resources.filter((r) => /\.js(\?|$)/.test(r.path)).reduce((s, r) => s + r.decodedBodySize, 0),
    atTitle1sJsFiles: atTitle1s.resources.filter((r) => /\.js(\?|$)/.test(r.path)).map((r) => r.path),
    titlePatchChunkRequests: atTitle3s.patchChunkRequests,
    titleJsPaths: atTitle3s.jsPaths,
    clickToLoadingMs: p.loadingShownMs.length ? round1(p.loadingShownMs[0] - click1) : null,
    clickToLoadedMs: p.loadedShownMs.length ? round1(p.loadedShownMs[0] - click1) : null,
    clickToInteractiveMs: p.loadedInteractiveMs.length ? round1(p.loadedInteractiveMs[0] - click1) : null,
    reopenClickToLoadedMs: p.loadedShownMs.length >= 2 ? round1(p.loadedShownMs[1] - click2) : null,
    reopenClickToInteractiveMs: p.loadedInteractiveMs.length >= 2 ? round1(p.loadedInteractiveMs[1] - click2) : null,
    firstPatchChunkEntry: afterFirstOpen.patchChunkEntries[0] ?? null,
    firstOpenPatchChunkRequestCount: afterFirstOpen.patchChunkEntries.length,
    reopenPatchChunkRequestCount: afterReopen.patchChunkRequests,
    dialogTextOk: afterFirstOpen.dialogTextOk,
    closedByTrustedClick,
    longTasks: p.longTasks ?? [],
    titleMarks: { titleInteractiveMs: atTitle1s.marks.titleInteractiveMs },
    reopenMarksRaw: { triggerClicks: p.triggerClicks, loadingShownMs: p.loadingShownMs, loadedShownMs: p.loadedShownMs, loadedInteractiveMs: p.loadedInteractiveMs },
    nav: atTitle1s.nav,
  };
  run.consoleErrors = run.consoleErrors;
  run.pageErrors = run.pageErrors;
  run.failedRequests = run.failedRequests;
  run.dbRequests = run.dbRequests;
  await context.close();
  return run;
}

const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const summary = { generatedAt: new Date().toISOString(), runs: RUNS, artifacts: {}, envs: {} };
try {
  const candSrv = createServer(CAND_DIR);
  await new Promise((r) => candSrv.server.listen(0, '127.0.0.1', r));
  const candUrl = `http://127.0.0.1:${candSrv.server.address().port}/BBS/`;
  const baseSrv = createServer(BASE_DIR);
  await new Promise((r) => baseSrv.server.listen(0, '127.0.0.1', r));
  const baseUrl = `http://127.0.0.1:${baseSrv.server.address().port}/BBS/`;

  summary.artifacts.baseline = artifactSummary(BASE_DIR);
  summary.artifacts.candidate = artifactSummary(CAND_DIR);

  for (const envName of ['desktop', 'mobile']) {
    summary.envs[envName] = { note: ENVS[envName].note, baseline: {}, candidate: {} };
    for (const [label, url] of [['baseline', baseUrl], ['candidate', candUrl]]) {
      const runs = [];
      for (let i = 0; i < RUNS; i += 1) {
        // eslint-disable-next-line no-await-in-loop
        runs.push(await runOnce(browser, url, envName, i));
      }
      fs.writeFileSync(path.join(OUT, `${label}-${envName}.json`), JSON.stringify({ label, env: envName, runs }, null, 2));
      const m = runs.map((r) => r.metrics);
      const agg = {
        titleInteractiveMs: stats(m.map((x) => x.titleInteractiveMs)),
        atTitleJsTransferBytes: stats(m.map((x) => x.atTitleJsTransferBytes)),
        atTitleJsDecodedBytes: stats(m.map((x) => x.atTitleJsDecodedBytes)),
        atTitle1sJsTransferBytes: stats(m.map((x) => x.atTitle1sJsTransferBytes)),
        atTitle1sJsDecodedBytes: stats(m.map((x) => x.atTitle1sJsDecodedBytes)),
        titlePatchChunkRequests: stats(m.map((x) => x.titlePatchChunkRequests)),
        clickToLoadingMs: stats(m.map((x) => x.clickToLoadingMs)),
        clickToLoadedMs: stats(m.map((x) => x.clickToLoadedMs)),
        clickToInteractiveMs: stats(m.map((x) => x.clickToInteractiveMs)),
        reopenClickToLoadedMs: stats(m.map((x) => x.reopenClickToLoadedMs)),
        reopenClickToInteractiveMs: stats(m.map((x) => x.reopenClickToInteractiveMs)),
        firstOpenPatchChunkRequestCount: stats(m.map((x) => x.firstOpenPatchChunkRequestCount)),
        reopenPatchChunkRequestCount: stats(m.map((x) => x.reopenPatchChunkRequestCount)),
        consoleErrorsTotal: runs.reduce((s, r) => s + r.consoleErrors.length, 0),
        pageErrorsTotal: runs.reduce((s, r) => s + r.pageErrors.length, 0),
        failedRequestsTotal: runs.reduce((s, r) => s + r.failedRequests.length, 0),
        dbWritesTotal: runs.reduce((s, r) => s + r.dbRequests.filter((x) => !x.startsWith('GET ')).length, 0),
        dbReadsTotal: runs.reduce((s, r) => s + r.dbRequests.filter((x) => x.startsWith('GET ')).length, 0),
        allDialogTextOk: runs.every((r) => r.metrics.dialogTextOk === true),
        allClosedByTrustedClick: runs.every((r) => r.metrics.closedByTrustedClick === true),
      };
      summary.envs[envName][label] = agg;
    }
  }
  candSrv.server.close();
  baseSrv.server.close();
} finally {
  await browser.close();
}

// 요약(델타) 계산
const b = summary.artifacts.baseline;
const c = summary.artifacts.candidate;
summary.delta = {
  initialJsRawBytes: c.indexJs.rawBytes - b.indexJs.rawBytes,
  initialJsRawPct: round1(((c.indexJs.rawBytes - b.indexJs.rawBytes) / b.indexJs.rawBytes) * 100 * 100) / 100,
  initialJsGzipBytes: c.indexJs.gzipBytes - b.indexJs.gzipBytes,
  initialJsGzipPct: round1(((c.indexJs.gzipBytes - b.indexJs.gzipBytes) / b.indexJs.gzipBytes) * 100 * 100) / 100,
  cssRawBytes: c.indexCss.rawBytes - b.indexCss.rawBytes,
};
for (const envName of ['desktop', 'mobile']) {
  const eb = summary.envs[envName].baseline;
  const ec = summary.envs[envName].candidate;
  summary.envs[envName].delta = {
    titleInteractiveMsMedian: round1((ec.titleInteractiveMs.median ?? 0) - (eb.titleInteractiveMs.median ?? 0)),
    clickToLoadedMsMedian: ec.clickToLoadedMs && eb.clickToLoadedMs ? round1(ec.clickToLoadedMs.median - eb.clickToLoadedMs.median) : null,
    clickToInteractiveMsMedian: ec.clickToInteractiveMs && eb.clickToInteractiveMs ? round1(ec.clickToInteractiveMs.median - eb.clickToInteractiveMs.median) : null,
    reopenClickToInteractiveMsMedian: ec.reopenClickToInteractiveMs && eb.reopenClickToInteractiveMs ? round1(ec.reopenClickToInteractiveMs.median - eb.reopenClickToInteractiveMs.median) : null,
  };
}
fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(summary, null, 2));
console.log(JSON.stringify({
  artifacts: { baselineIndexJs: b.indexJs.rawBytes, candidateIndexJs: c.indexJs.rawBytes, baselineGzip: b.indexJs.gzipBytes, candidateGzip: c.indexJs.gzipBytes, delta: summary.delta },
  desktop: summary.envs.desktop,
  mobile: summary.envs.mobile,
}, null, 2));
console.log(OUT + '/summary.json');
