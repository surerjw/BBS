/**
 * CMD-20261224-003 P0/P2 — 코드 스플리팅 Before/After 성능 계측.
 *
 * 실행 예
 *   node scripts/perfOpt622Measure.mjs --dir /workspace/perf_opt_622_evidence/before-dist \
 *        --label before --env desktop --runs 5 --out docs/data/perf-opt-622/before/desktop.json
 *   node scripts/perfOpt622Measure.mjs --dir dist --label after --env mobile-4x-fast3g --runs 5 \
 *        --out docs/data/perf-opt-622/after/mobile-4x-fast3g.json
 *
 * - env-less `vite build` 결과(dist)를 로컬 정적 서버(`/BBS/` base, GitHub Pages와 같은
 *   `assets/*` Cache-Control: max-age=600)로 서빙한다. 운영 DB·외부 네트워크 요청은 없다.
 * - 환경: desktop(1280x800, 제한 없음) / mobile-4x-fast3g(390x844, isMobile, CPU 4x,
 *   download 1.6 Mbps · upload 750 kbps · RTT 150 ms — DevTools Fast 3G 계열 모사)
 *   ※ 서버 CPU 제한 모사 결과이며 실제 모바일 실기기 측정값이 아니다.
 * - 측정: 최초 타이틀 표시/조작 가능 시점(페이지 내부 mark), 초기 JS 전송량(raw/gzip),
 *   JS 파싱·컴파일·실행(CDP Tracing + Performance.getMetrics), 미러·크로노 첫 진입/재입장,
 *   전투 10초 rAF 프레임 간격·긴 프레임·JS heap, 오디오(.mp3) 다운로드·디코드 지연,
 *   서버 청크 요청 내역(불필요 보스 청크 0 확인), 콘솔/페이지 오류·DB 요청.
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
const DIR = path.resolve(REPO_ROOT, args.dir ?? 'dist');
const LABEL = args.label ?? 'after';
const ENV_NAME = args.env ?? 'desktop';
const RUNS = Number(args.runs ?? 5);
const OUT = path.resolve(REPO_ROOT, args.out ?? path.join('docs', 'data', 'perf-opt-622', LABEL, `${ENV_NAME}.json`));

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
    // DevTools Fast 3G 계열: 1.6 Mbps down / 750 kbps up / 150 ms RTT
    network: { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 93_750 },
    note: 'headless Chromium 390x844 isMobile, CDP CPU 4x 제한, Fast 3G 모사(1.6Mbps/750kbps/RTT 150ms)',
  },
};
const ENV = ENVS[ENV_NAME];
if (!ENV) throw new Error(`unknown env: ${ENV_NAME} (desktop | mobile-4x-fast3g)`);
if (!fs.existsSync(path.join(DIR, 'index.html'))) throw new Error(`dist not found: ${DIR}`);

// ───────────────────────────── 로컬 정적 서버 ─────────────────────────────
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.mp3': 'audio/mpeg',
  '.json': 'application/json',
  '.ico': 'image/x-icon',
};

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
    // GitHub Pages처럼 텍스트 자산은 gzip으로 전송한다(전송량 측정이 실제 배포와 같도록).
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
  } catch (err) {
    res.writeHead(500);
    res.end(String(err));
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const PORT = server.address().port;
const SITE_URL = `http://127.0.0.1:${PORT}/BBS/`;

// ───────────────────────────── 페이지 계측 스크립트 ─────────────────────────────
function pageInstrumentation() {
  const perf = { marks: {}, decodes: [], longTasks: [] };
  window.__perf = perf;
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        perf.longTasks.push({ start: Math.round(e.startTime), dur: Math.round(e.duration) });
      }
    }).observe({ entryTypes: ['longtask'] });
  } catch { /* longtask 미지원 */ }

  const wrapDecode = (proto) => {
    if (!proto || typeof proto.decodeAudioData !== 'function') return;
    const orig = proto.decodeAudioData;
    proto.decodeAudioData = function wrapped(...a) {
      const t0 = performance.now();
      const bytes = a[0] && typeof a[0].byteLength === 'number' ? a[0].byteLength : null;
      const p = orig.apply(this, a);
      try {
        p.then(
          (buf) => {
            perf.decodes.push({
              t: Math.round(t0),
              durMs: Math.round(performance.now() - t0),
              bytes,
              duration: buf && typeof buf.duration === 'number' ? buf.duration : null,
            });
          },
          () => {},
        );
      } catch { /* ignore */ }
      return p;
    };
  };
  wrapDecode(window.BaseAudioContext && window.BaseAudioContext.prototype);
  if (!window.BaseAudioContext) {
    wrapDecode(window.AudioContext && window.AudioContext.prototype);
    wrapDecode(window.OfflineAudioContext && window.OfflineAudioContext.prototype);
  }

  const scan = () => {
    if (document.body) {
      const text = document.body.innerText || '';
      if (perf.marks.titleTextMs == null && /clock tower/i.test(text)) {
        perf.marks.titleTextMs = Math.round(performance.now());
      }
      if (perf.marks.titleInteractiveMs == null) {
        const buttons = document.querySelectorAll('button');
        for (const b of buttons) {
          if ((b.textContent || '').includes('보스전 도전') && b.getClientRects().length > 0) {
            perf.marks.titleInteractiveMs = Math.round(performance.now());
            break;
          }
        }
      }
    }
    if (perf.marks.titleInteractiveMs != null) {
      perf.marks.titleInteractiveAt = performance.now();
      return;
    }
    requestAnimationFrame(scan);
  };
  requestAnimationFrame(scan);
}

// ───────────────────────────── 유틸 ─────────────────────────────
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function round1(n) { return Math.round(n * 10) / 10; }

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
    if (key) out[key] += e.dur / 1000; // µs → ms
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

// ───────────────────────────── 1회 실행 ─────────────────────────────
async function runOnce(browser, runIndex) {
  const run = {
    run: runIndex + 1,
    consoleErrors: [],
    pageErrors: [],
    failedRequests: [],
    dbRequests: [],
    phases: {},
    screenshots: [],
  };
  const context = await browser.newContext(ENV.context);
  const page = await context.newPage();
  page.on('console', (msg) => {
    if (msg.type() === 'error') run.consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => run.pageErrors.push(String(err)));
  page.on('requestfailed', (req) => {
    run.failedRequests.push(`${req.method()} ${req.url()} · ${req.failure()?.errorText ?? ''}`);
  });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Performance.enable');
  if (ENV.cpuRate > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: ENV.cpuRate });
  if (ENV.network) await cdp.send('Network.emulateNetworkConditions', ENV.network);
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: false });

  let traceEvents = [];
  cdp.on('Tracing.dataCollected', ({ value }) => { traceEvents.push(...value); });

  // DB 요청 감시(운영 DB 요청 0 확인) — 콜드 로딩부터 수집
  page.on('request', (req) => {
    if (/\/rest\/v1\/|supabase\.co|mzuqlnajrxugutqdvnoi/.test(req.url())) {
      run.dbRequests.push(`${req.method()} ${req.url()}`);
    }
  });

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
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

    const titleMarks = await page.evaluate(() => ({ ...window.__perf.marks, decodes: undefined }));
    const paintEntries = await page.evaluate(() =>
      performance.getEntriesByType('paint').map((p) => ({ name: p.name, startTime: Math.round(p.startTime) })),
    );
    const resAtTitle = await page.evaluate(() =>
      performance.getEntriesByType('resource').map((r) => ({
        path: r.name.replace(location.origin, ''),
        initiatorType: r.initiatorType,
        transferSize: r.transferSize,
        encodedBodySize: r.encodedBodySize,
        decodedBodySize: r.decodedBodySize,
        durationMs: Math.round(r.duration),
        startTimeMs: Math.round(r.startTime),
        responseEndMs: Math.round(r.responseEnd),
      })),
    );
    const navTiming = await page.evaluate(() => {
      const n = performance.getEntriesByType('navigation')[0];
      return n ? {
        domContentLoadedMs: Math.round(n.domContentLoadedEventEnd),
        loadEventMs: Math.round(n.loadEventEnd),
        transferSize: n.transferSize,
        encodedBodySize: n.encodedBodySize,
        decodedBodySize: n.decodedBodySize,
      } : null;
    });
    const coldMetrics = await cdpMetrics(cdp);
    const coldHits = snapshotServerHits();
    const coldJs = resAtTitle.filter((r) => r.initiatorType === 'script' || /\.js(\?|$)/.test(r.path));
    const coldCss = resAtTitle.filter((r) => /\.css(\?|$)/.test(r.path));
    const coldAudio = resAtTitle.filter((r) => /\.mp3(\?|$)/.test(r.path));

    run.phases.coldLoad = {
      titleTextMs: titleMarks.titleTextMs,
      titleInteractiveMs: titleMarks.titleInteractiveMs,
      navWallMs,
      paint: paintEntries,
      navigation: navTiming,
      initialJs: {
        requests: coldJs.length,
        files: coldJs.map((r) => ({ path: r.path, transferSize: r.transferSize, encodedBodySize: r.encodedBodySize, decodedBodySize: r.decodedBodySize, durationMs: r.durationMs })),
        rawBytes: coldJs.reduce((s, r) => s + r.decodedBodySize, 0),
        gzipBytes: coldJs.reduce((s, r) => s + r.transferSize, 0),
      },
      initialCss: {
        rawBytes: coldCss.reduce((s, r) => s + r.decodedBodySize, 0),
        gzipBytes: coldCss.reduce((s, r) => s + r.transferSize, 0),
      },
      audioRequestedOnColdLoad: coldAudio.map((r) => r.path),
      jsTrace: summarizeTrace(traceEvents),
      cdpMetrics: coldMetrics,
      serverHits: hashHits(coldHits),
      longTasks: await page.evaluate(() => window.__perf.longTasks.slice()),
      consoleErrorsSoFar: run.consoleErrors.length,
    };

    // ── B. 보스 진입 도우미 ──
    async function openBoss(cardText) {
      await page.getByRole('button', { name: /보스 변경/ }).click();
      await page.getByText('보스 선택').first().waitFor({ timeout: 30000 });
      const card = page.locator('button', { hasText: cardText }).first();
      await card.scrollIntoViewIfNeeded();
      await card.click();
      await page.getByRole('button', { name: /보스전 도전/ }).first().waitFor({ timeout: 30000 });
    }

    async function startAndMeasureEntry(headingText) {
      const mBefore = await cdpMetrics(cdp);
      const hitsBefore = snapshotServerHits();
      const longBefore = await page.evaluate(() => window.__perf.longTasks.length);
      const t0 = performance.now();
      await page.getByRole('button', { name: /보스전 도전/ }).first().click();
      await page.locator('h1', { hasText: headingText }).first().waitFor({ state: 'visible', timeout: 120000 });
      const enterMs = Math.round(performance.now() - t0);
      const mAfter = await cdpMetrics(cdp);
      const hitsAfter = snapshotServerHits();
      const longAfter = await page.evaluate((n) => window.__perf.longTasks.slice(n), longBefore);
      return {
        enterMs,
        scriptDeltaMs: round1(mAfter.scriptDurationMs - mBefore.scriptDurationMs),
        taskDeltaMs: round1(mAfter.taskDurationMs - mBefore.taskDurationMs),
        jsHeapAfter: mAfter.jsHeapUsedSize,
        newServerHits: hitsSince(hitsBefore, hitsAfter),
        longTasks: longAfter,
      };
    }

    async function leaveToTitle() {
      const deadline = Date.now() + 30000;
      const seen = [];
      while (Date.now() < deadline) {
        const state = await page.evaluate(() => {
          const buttons = Array.from(document.querySelectorAll('button'));
          const titleBtn = buttons.find((x) => (x.textContent || '').includes('보스전 도전') && x.getClientRects().length > 0);
          if (titleBtn) return 'title';
          const exit = buttons.find((x) => ['타이틀로', '기록 없이 나가기', '기록 없이 타이틀로'].includes((x.textContent || '').trim()));
          if (exit) { exit.click(); return `clicked:${(exit.textContent || '').trim()}`; }
          return `none:${buttons.map((b) => (b.textContent || '').trim().slice(0, 12)).join('|')}`;
        });
        seen.push(state);
        if (state === 'title') return;
        await page.waitForTimeout(200);
      }
      throw new Error(`leaveToTitle timeout: ${seen.slice(-6).join(' , ')}`);
    }

    // ── B1. 미러 첫 진입 ──
    await openBoss('미러');
    run.phases.mirrorFirstEntry = await startAndMeasureEntry('거울의 수호자 미러');
    const introShot = path.join(path.dirname(OUT), `mirror-intro-${runIndex + 1}.png`);
    await page.screenshot({ path: introShot });
    run.screenshots.push(path.relative(REPO_ROOT, introShot));

    // ── B2. 미러 전투 시작 → 10초 프레임/heap/오디오 ──
    const startBtn = page.getByRole('button', { name: '전투 시작' }).first();
    await startBtn.waitFor({ state: 'visible', timeout: 30000 });
    const battleBefore = await cdpMetrics(cdp);
    const tStart = performance.now();
    await startBtn.click();
    await page.getByRole('button', { name: '전투 시작' }).first().waitFor({ state: 'detached', timeout: 30000 });
    const battleStartMs = Math.round(performance.now() - tStart);
    await page.waitForTimeout(200);
    const heaps = [];
    heaps.push({ label: 'battle+0s', ...(await cdpMetrics(cdp)) });
    const longTasksBeforeBattle = await page.evaluate(() => window.__perf.longTasks.length);

    // 10초 rAF + 좌우 이동 입력(전투 활성 유지)
    const frameStats = await page.evaluate(async () => {
      const frames = [];
      let last = performance.now();
      const start = last;
      let dir = 'ArrowLeft';
      const send = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true }));
      send('keydown', dir);
      const moveTimer = setInterval(() => {
        send('keyup', dir);
        dir = dir === 'ArrowLeft' ? 'ArrowRight' : 'ArrowLeft';
        send('keydown', dir);
      }, 450);
      await new Promise((resolve) => {
        const tick = (now) => {
          frames.push(now - last);
          last = now;
          if (now - start < 10000) requestAnimationFrame(tick);
          else resolve();
        };
        requestAnimationFrame(tick);
      });
      clearInterval(moveTimer);
      send('keyup', dir);
      const sorted = [...frames].sort((a, b) => a - b);
      const sum = frames.reduce((s, v) => s + v, 0);
      const round1 = (v) => Math.round(v * 10) / 10;
      const q = (p) => round1(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))]);
      return {
        frameCount: frames.length,
        durationMs: Math.round(performance.now() - start),
        avgFps: round1(1000 / (sum / frames.length)),
        p50: q(0.5),
        p95: q(0.95),
        p99: q(0.99),
        max: round1(sorted[sorted.length - 1]),
        over25ms: frames.filter((f) => f > 25).length,
        over50ms: frames.filter((f) => f > 50).length,
        over100ms: frames.filter((f) => f > 100).length,
        first3s: (() => {
          const first = [];
          let t = 0;
          for (const f of frames) { if (t > 3000) break; first.push(f); t += f; }
          const s = [...first].sort((a, b) => a - b);
          return {
            frames: first.length,
            avgFps: round1(1000 / (first.reduce((a, b) => a + b, 0) / first.length)),
            p95: round1(s[Math.floor(s.length * 0.95)]),
            max: round1(s[s.length - 1]),
            over50ms: first.filter((f) => f > 50).length,
          };
        })(),
      };
    });
    heaps.push({ label: 'battle+10s', ...(await cdpMetrics(cdp)) });

    // 오디오 디코드 로그·리소스(최대 8초 대기)
    let audioDecodes = [];
    const audioDeadline = Date.now() + 8000;
    while (Date.now() < audioDeadline) {
      audioDecodes = await page.evaluate(() => window.__perf.decodes.slice());
      if (audioDecodes.some((d) => d.bytes === 950482)) break;
      await page.waitForTimeout(250);
    }
    const audioResources = await page.evaluate(() =>
      performance.getEntriesByType('resource')
        .filter((r) => /\.mp3(\?|$)/.test(r.name))
        .map((r) => ({
          path: r.name.replace(location.origin, ''),
          transferSize: r.transferSize,
          encodedBodySize: r.encodedBodySize,
          decodedBodySize: r.decodedBodySize,
          startTimeMs: Math.round(r.startTime),
          responseEndMs: Math.round(r.responseEnd),
          durationMs: Math.round(r.duration),
        })),
    );
    const longTasksDuringFrames = await page.evaluate((n) => window.__perf.longTasks.slice(n), longTasksBeforeBattle);
    const battleOverlayText = await page.evaluate(() => {
      const t = document.body.innerText || '';
      if (t.includes('패배')) return 'defeat';
      if (t.includes('승리!')) return 'victory';
      if (t.includes('일시정지')) return 'paused';
      return 'playing';
    });

    run.phases.mirrorBattle = {
      battleStartMs,
      frames: frameStats,
      overlayAtEnd: battleOverlayText,
      longTasks: longTasksDuringFrames,
      heap: {
        beforeStart: battleBefore.jsHeapUsedSize,
        samples: heaps.map((h) => ({ label: h.label, jsHeapUsedSize: h.jsHeapUsedSize, nodes: h.nodes })),
        deltaBytesFromStart: heaps.length >= 2 ? heaps[heaps.length - 1].jsHeapUsedSize - heaps[0].jsHeapUsedSize : null,
      },
      audio: { decodes: audioDecodes, resources: audioResources },
    };

    await leaveToTitle();

    // ── B3. 미러 재입장(청크 캐시) ──
    await openBoss('미러');
    run.phases.mirrorReentry = await startAndMeasureEntry('거울의 수호자 미러');
    await leaveToTitle();

    // ── B4. 크로노 첫 진입 ──
    await openBoss('크로노');
    run.phases.chronoFirstEntry = await startAndMeasureEntry('시계탑의 관리자 크로노');
    await leaveToTitle();

    // ── B5. 크로노 재입장 ──
    await openBoss('크로노');
    run.phases.chronoReentry = await startAndMeasureEntry('시계탑의 관리자 크로노');
    await leaveToTitle();

    run.consoleErrors = [...run.consoleErrors];
  } catch (err) {
    run.error = String(err && err.stack ? err.stack : err);
  } finally {
    await context.close().catch(() => {});
  }
  return run;
}

// ───────────────────────────── 전체 실행 ─────────────────────────────
const report = {
  label: LABEL,
  env: ENV.name,
  envNote: ENV.note,
  distDir: DIR,
  siteUrl: SITE_URL,
  runsRequested: RUNS,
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
  report.aggregate = {
    validRuns: ok.length,
    errors: report.runs.filter((r) => r.error).map((r) => r.error),
    coldLoad: {
      titleTextMs: { median: median(pick((r) => r.phases.coldLoad?.titleTextMs)), worst: worst(pick((r) => r.phases.coldLoad?.titleTextMs)) },
      titleInteractiveMs: { median: median(pick((r) => r.phases.coldLoad?.titleInteractiveMs)), worst: worst(pick((r) => r.phases.coldLoad?.titleInteractiveMs)) },
      initialJsRawBytes: { median: median(pick((r) => r.phases.coldLoad?.initialJs?.rawBytes)), worst: worst(pick((r) => r.phases.coldLoad?.initialJs?.rawBytes)) },
      initialJsGzipBytes: { median: median(pick((r) => r.phases.coldLoad?.initialJs?.gzipBytes)), worst: worst(pick((r) => r.phases.coldLoad?.initialJs?.gzipBytes)) },
      scriptDurationMs: { median: median(pick((r) => r.phases.coldLoad?.cdpMetrics?.scriptDurationMs)), worst: worst(pick((r) => r.phases.coldLoad?.cdpMetrics?.scriptDurationMs)) },
      taskDurationMs: { median: median(pick((r) => r.phases.coldLoad?.cdpMetrics?.taskDurationMs)), worst: worst(pick((r) => r.phases.coldLoad?.cdpMetrics?.taskDurationMs)) },
      backgroundParseMs: { median: median(pick((r) => r.phases.coldLoad?.jsTrace?.backgroundParseMs)), worst: worst(pick((r) => r.phases.coldLoad?.jsTrace?.backgroundParseMs)) },
      evaluateModuleMs: { median: median(pick((r) => r.phases.coldLoad?.jsTrace?.evaluateModuleMs)), worst: worst(pick((r) => r.phases.coldLoad?.jsTrace?.evaluateModuleMs)) },
      callFunctionMs: { median: median(pick((r) => r.phases.coldLoad?.jsTrace?.callFunctionMs)), worst: worst(pick((r) => r.phases.coldLoad?.jsTrace?.callFunctionMs)) },
      compileCodeMs: { median: median(pick((r) => r.phases.coldLoad?.jsTrace?.compileCodeMs)), worst: worst(pick((r) => r.phases.coldLoad?.jsTrace?.compileCodeMs)) },
      jsHeapUsedSize: { median: median(pick((r) => r.phases.coldLoad?.cdpMetrics?.jsHeapUsedSize)), worst: worst(pick((r) => r.phases.coldLoad?.cdpMetrics?.jsHeapUsedSize)) },
    },
    entries: {
      mirrorFirstMs: { median: median(pick((r) => r.phases.mirrorFirstEntry?.enterMs)), worst: worst(pick((r) => r.phases.mirrorFirstEntry?.enterMs)) },
      mirrorReentryMs: { median: median(pick((r) => r.phases.mirrorReentry?.enterMs)), worst: worst(pick((r) => r.phases.mirrorReentry?.enterMs)) },
      chronoFirstMs: { median: median(pick((r) => r.phases.chronoFirstEntry?.enterMs)), worst: worst(pick((r) => r.phases.chronoFirstEntry?.enterMs)) },
      chronoReentryMs: { median: median(pick((r) => r.phases.chronoReentry?.enterMs)), worst: worst(pick((r) => r.phases.chronoReentry?.enterMs)) },
      mirrorFirstScriptDeltaMs: { median: median(pick((r) => r.phases.mirrorFirstEntry?.scriptDeltaMs)), worst: worst(pick((r) => r.phases.mirrorFirstEntry?.scriptDeltaMs)) },
      chronoFirstScriptDeltaMs: { median: median(pick((r) => r.phases.chronoFirstEntry?.scriptDeltaMs)), worst: worst(pick((r) => r.phases.chronoFirstEntry?.scriptDeltaMs)) },
    },
    battle: {
      avgFps: { median: median(pick((r) => r.phases.mirrorBattle?.frames?.avgFps)), worst: worst(pick((r) => r.phases.mirrorBattle?.frames?.avgFps)) },
      p95FrameMs: { median: median(pick((r) => r.phases.mirrorBattle?.frames?.p95)), worst: worst(pick((r) => r.phases.mirrorBattle?.frames?.p95)) },
      p99FrameMs: { median: median(pick((r) => r.phases.mirrorBattle?.frames?.p99)), worst: worst(pick((r) => r.phases.mirrorBattle?.frames?.p99)) },
      maxFrameMs: { median: median(pick((r) => r.phases.mirrorBattle?.frames?.max)), worst: worst(pick((r) => r.phases.mirrorBattle?.frames?.max)) },
      over25ms: { median: median(pick((r) => r.phases.mirrorBattle?.frames?.over25ms)), worst: worst(pick((r) => r.phases.mirrorBattle?.frames?.over25ms)) },
      over50ms: { median: median(pick((r) => r.phases.mirrorBattle?.frames?.over50ms)), worst: worst(pick((r) => r.phases.mirrorBattle?.frames?.over50ms)) },
      over100ms: { median: median(pick((r) => r.phases.mirrorBattle?.frames?.over100ms)), worst: worst(pick((r) => r.phases.mirrorBattle?.frames?.over100ms)) },
      heapUsedAtStart: { median: median(pick((r) => r.phases.mirrorBattle?.heap?.samples?.[0]?.jsHeapUsedSize)), worst: worst(pick((r) => r.phases.mirrorBattle?.heap?.samples?.[0]?.jsHeapUsedSize)) },
      heapDelta10s: { median: median(pick((r) => r.phases.mirrorBattle?.heap?.deltaBytesFromStart)), worst: worst(pick((r) => r.phases.mirrorBattle?.heap?.deltaBytesFromStart)) },
      battleStartMs: { median: median(pick((r) => r.phases.mirrorBattle?.battleStartMs)), worst: worst(pick((r) => r.phases.mirrorBattle?.battleStartMs)) },
    },
    audio: {
      mirrorDecodeMs: {
        median: median(ok.flatMap((r) => r.phases.mirrorBattle?.audio?.decodes ?? []).filter((d) => d.bytes === 950482).map((d) => d.durMs)),
        worst: worst(ok.flatMap((r) => r.phases.mirrorBattle?.audio?.decodes ?? []).filter((d) => d.bytes === 950482).map((d) => d.durMs)),
      },
      titleDecodeMs: {
        median: median(ok.flatMap((r) => r.phases.mirrorBattle?.audio?.decodes ?? []).filter((d) => d.bytes === 1393101).map((d) => d.durMs)),
        worst: worst(ok.flatMap((r) => r.phases.mirrorBattle?.audio?.decodes ?? []).filter((d) => d.bytes === 1393101).map((d) => d.durMs)),
      },
      mirrorDownloadMs: {
        median: median(ok.flatMap((r) => r.phases.mirrorBattle?.audio?.resources ?? []).filter((x) => /mirror\.mp3/.test(x.path)).map((x) => x.durationMs)),
        worst: worst(ok.flatMap((r) => r.phases.mirrorBattle?.audio?.resources ?? []).filter((x) => /mirror\.mp3/.test(x.path)).map((x) => x.durationMs)),
      },
      titleDownloadMs: {
        median: median(ok.flatMap((r) => r.phases.mirrorBattle?.audio?.resources ?? []).filter((x) => /title\.mp3/.test(x.path)).map((x) => x.durationMs)),
        worst: worst(ok.flatMap((r) => r.phases.mirrorBattle?.audio?.resources ?? []).filter((x) => /title\.mp3/.test(x.path)).map((x) => x.durationMs)),
      },
    },
    integrity: {
      consoleErrorsTotal: ok.reduce((s, r) => s + r.consoleErrors.length, 0),
      pageErrorsTotal: ok.reduce((s, r) => s + r.pageErrors.length, 0),
      failedRequestsTotal: ok.reduce((s, r) => s + r.failedRequests.length, 0),
      dbRequestsTotal: ok.reduce((s, r) => s + r.dbRequests.length, 0),
      coldAudioRequestedRuns: ok.filter((r) => (r.phases.coldLoad?.audioRequestedOnColdLoad ?? []).length > 0).length,
      mirrorFirstNewHits: ok.map((r) => r.phases.mirrorFirstEntry?.newServerHits),
      mirrorReentryNewHits: ok.map((r) => r.phases.mirrorReentry?.newServerHits),
      chronoFirstNewHits: ok.map((r) => r.phases.chronoFirstEntry?.newServerHits),
      chronoReentryNewHits: ok.map((r) => r.phases.chronoReentry?.newServerHits),
    },
  };

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify(report.aggregate, null, 2));
  console.log(`written: ${OUT}`);
}
