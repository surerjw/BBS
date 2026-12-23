/**
 * CMD-20261224-005 — P0 vs P0+P1 비교 계측 (mobile-4x-fast3g, 5회).
 *
 * 실행 예
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers node scripts/bgmLoadingFixProbe.mjs \
 *        --dir /workspace/tmp-bgm-cmd005-p0-dist --scenario single --runs 5 \
 *        --out docs/data/bgm-loading-fix-cmd005/probe-p0/single.json
 *
 * 시나리오(기존 perfOpt622bAudioProbe와 동일한 사용자 경로)
 *   single         타이틀 → 미러 선택(1초) → 도전 → 전투 시작: 전투 시작→미러 BGM 시작, 다운로드·디코드·프레임
 *   rapidAudio     미러 인트로 → 타이틀 → 보이드 진입: 마지막 보이드 BGM 시작까지·이전 곡 다운로드 경쟁
 *   reenterLoading 미러 인트로 → 타이틀 → 즉시 미러 재입장: 재입장→미러 BGM 시작, 다운로드 경쟁
 *
 * 기존 스크립트와의 차이: CDP Network 이벤트로 실제 전송 바이트(dataReceived 합)·요청 상태·취소 여부·
 * 겹침 구간을 정확히 집계한다(중단된 요청의 부분 전송 바이트 포함).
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
const ENV_NAME = args.env ?? 'mobile-4x-fast3g';
const SCENARIO = args.scenario ?? 'single';
const RUNS = Number(args.runs ?? 5);
const OUT = path.resolve(REPO_ROOT, args.out ?? path.join('docs', 'data', 'bgm-loading-fix-cmd005', 'probe', `${SCENARIO}-${ENV_NAME}.json`));

const ENVS = {
  desktop: {
    name: 'desktop',
    context: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
    cpuRate: 1, network: null,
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

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  try {
    let urlPath = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    if (urlPath.startsWith('/BBS/')) urlPath = urlPath.slice('/BBS/'.length);
    else if (urlPath === '/BBS') urlPath = '';
    if (urlPath === '' || urlPath === '/') urlPath = 'index.html';
    const filePath = path.normalize(path.join(DIR, urlPath));
    if (!filePath.startsWith(DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('not found'); return;
    }
    const ext = path.extname(filePath);
    const compressible = ['.html', '.js', '.css', '.svg', '.json'].includes(ext);
    const useGzip = compressible && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
    const raw = useGzip ? zlib.gzipSync(fs.readFileSync(filePath)) : null;
    const bytes = raw ? raw.length : fs.statSync(filePath).size;
    res.writeHead(200, {
      'Content-Type': MIME[ext] ?? 'application/octet-stream', 'Content-Length': bytes,
      'Cache-Control': /^assets\//.test(urlPath) ? 'public, max-age=600' : 'no-cache',
      ...(useGzip ? { 'Content-Encoding': 'gzip' } : {}),
    });
    if (raw) res.end(raw); else fs.createReadStream(filePath).pipe(res);
  } catch (err) { res.writeHead(500); res.end(String(err)); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const SITE_URL = `http://127.0.0.1:${server.address().port}/BBS/`;

// ───────────────────────────── 페이지 계측 ─────────────────────────────
function pageInstrumentation() {
  const perf = window.__perf = { clicks: [], starts: [], decodes: [], longTasks: [], marks: {} };
  const bufUrl = new WeakMap();
  try {
    const origAB = Response.prototype.arrayBuffer;
    Response.prototype.arrayBuffer = function wrappedAB(...a) {
      const url = this && typeof this.url === 'string' ? this.url : null;
      return origAB.apply(this, a).then((ab) => { try { if (url && ab) bufUrl.set(ab, url); } catch { /* noop */ } return ab; });
    };
  } catch { /* noop */ }
  try {
    new PerformanceObserver((list) => { for (const e of list.getEntries()) perf.longTasks.push({ t: Math.round(e.startTime), dur: Math.round(e.duration) }); }).observe({ entryTypes: ['longtask'] });
  } catch { /* ignore */ }

  document.addEventListener('click', (e) => {
    const btn = e.target && e.target.closest ? e.target.closest('button') : null;
    if (!btn) return;
    perf.clicks.push({ t: performance.now(), text: (btn.textContent || '').trim().slice(0, 24) });
  }, true);

  const round = (n) => Math.round(n * 10) / 10;
  const proto = window.BaseAudioContext && window.BaseAudioContext.prototype;
  if (proto && typeof proto.decodeAudioData === 'function' && !proto.__probeDecode) {
    proto.__probeDecode = true;
    const orig = proto.decodeAudioData;
    proto.decodeAudioData = function wrapped(...a) {
      const t0 = performance.now();
      const data = a[0];
      const url = data ? bufUrl.get(data) ?? null : null;
      const bytes = data && typeof data.byteLength === 'number' ? data.byteLength : null;
      const rec = { t: round(t0), url, bytes, durMs: null, duration: null, ok: null };
      perf.decodes.push(rec);
      const p = orig.apply(this, a);
      try {
        p.then((buf) => { rec.ok = true; rec.durMs = round(performance.now() - t0); rec.duration = buf && typeof buf.duration === 'number' ? round(buf.duration) : null; }, () => { rec.ok = false; rec.durMs = round(performance.now() - t0); });
      } catch { /* ignore */ }
      return p;
    };
  }
  if (proto && typeof proto.createBufferSource === 'function' && !proto.__probeSource) {
    proto.__probeSource = true;
    const origCreate = proto.createBufferSource;
    proto.createBufferSource = function wrapped(...a) {
      const src = origCreate.apply(this, a);
      try {
        const origStart = src.start.bind(src);
        src.start = (...sa) => {
          const buf = src.buffer;
          perf.starts.push({ t: performance.now(), duration: buf && typeof buf.duration === 'number' ? round(buf.duration) : null, url: buf ? bufUrl.get(buf) ?? null : null, loop: !!src.loop });
          return origStart(...sa);
        };
      } catch { /* ignore */ }
      return src;
    };
  }

  let titleMarked = false;
  const scan = () => {
    if (!titleMarked && document.body && Array.from(document.querySelectorAll('button')).some((b) => /보스전 도전/.test(b.textContent || '') && b.getClientRects().length)) {
      titleMarked = true; perf.marks.titleInteractiveMs = Math.round(performance.now());
    }
    requestAnimationFrame(scan);
  };
  requestAnimationFrame(scan);
}

// ───────────────────────────── CDP Network ─────────────────────────────
function setupNet(cdp) {
  const byId = new Map();
  const list = [];
  cdp.on('Network.requestWillBeSent', (e) => {
    const url = e.request.url;
    if (!/\.mp3(\?|$)/.test(url)) return;
    const rec = { id: e.requestId, file: url.split('/').pop().split('?')[0], startTs: e.timestamp, endTs: null, status: null, bytes: 0, failed: null, canceled: false, finished: false };
    byId.set(e.requestId, rec); list.push(rec);
  });
  cdp.on('Network.responseReceived', (e) => { const r = byId.get(e.requestId); if (r) r.status = e.response.status; });
  cdp.on('Network.dataReceived', (e) => { const r = byId.get(e.requestId); if (r) r.bytes += e.encodedDataLength || 0; });
  cdp.on('Network.loadingFinished', (e) => { const r = byId.get(e.requestId); if (r) { r.endTs = e.timestamp; r.finished = true; } });
  cdp.on('Network.loadingFailed', (e) => { const r = byId.get(e.requestId); if (r) { r.endTs = e.timestamp; r.failed = e.errorText ?? 'failed'; r.canceled = !!e.canceled; } });
  return {
    list,
    snapshot() {
      return list.map((r) => ({
        file: r.file, status: r.status, bytes: r.bytes,
        startMs: Math.round(r.startTs * 1000), endMs: r.endTs != null ? Math.round(r.endTs * 1000) : null,
        durationMs: r.endTs != null ? Math.round((r.endTs - r.startTs) * 1000) : null,
        finished: r.finished, canceled: r.canceled, failed: r.failed,
      }));
    },
  };
}
function overlapMs(a, b) {
  const s = Math.max(a.startMs, b.startMs);
  const e = Math.min(a.endMs ?? a.startMs, b.endMs ?? b.startMs);
  return e > s ? e - s : 0;
}
function maxConcurrent(intervals) {
  const events = [];
  for (const r of intervals) {
    if (r.startMs == null) continue;
    events.push([r.startMs, 1]);
    events.push([r.endMs ?? r.startMs, -1]);
  }
  events.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  let cur = 0; let max = 0;
  for (const [, d] of events) { cur += d; if (cur > max) max = cur; }
  return max;
}

// ───────────────────────────── 유틸 ─────────────────────────────
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const round1 = (n) => Math.round(n * 10) / 10;
function median(arr) { const a = arr.filter((v) => typeof v === 'number' && Number.isFinite(v)).sort((x, y) => x - y); if (!a.length) return null; const m = Math.floor(a.length / 2); return a.length % 2 ? a[m] : round1((a[m - 1] + a[m]) / 2); }
function worst(arr) { const a = arr.filter((v) => typeof v === 'number' && Number.isFinite(v)); if (!a.length) return null; return { min: Math.min(...a), max: Math.max(...a) }; }

const TRACK = {
  mirror: { min: 55, max: 65, file: 'mirror.mp3' },
  void: { min: 88.5, max: 95, file: 'void.mp3' },
};
const fileOf = (u) => (u ? String(u).split('/').pop().split('?')[0] : null);
const isTrackStart = (s, track) => !!s && typeof s.duration === 'number' && s.duration >= TRACK[track].min && s.duration <= TRACK[track].max;

async function makePage(browser) {
  const context = await browser.newContext(ENV.context);
  const page = await context.newPage();
  const state = { consoleErrors: [], pageErrors: [], failedRequests: [], dbRequests: [] };
  page.on('console', (m) => { if (m.type() === 'error') state.consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => state.pageErrors.push(String(e)));
  page.on('requestfailed', (req) => state.failedRequests.push(`${req.method()} ${req.url()} · ${req.failure()?.errorText ?? ''}`));
  page.on('request', (req) => { if (/\/rest\/v1\/|supabase\.co|mzuqlnajrxugutqdvnoi/.test(req.url())) state.dbRequests.push(`${req.method()} ${req.url()}`); });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  if (ENV.cpuRate > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: ENV.cpuRate });
  if (ENV.network) await cdp.send('Network.emulateNetworkConditions', ENV.network);
  const net = setupNet(cdp);
  await page.addInitScript(pageInstrumentation);
  return { context, page, state, cdp, net };
}

async function gotoTitle(page) {
  await page.goto(SITE_URL, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__perf?.marks?.titleInteractiveMs != null, null, { timeout: 120000 });
}
async function openBoss(page, cardText) {
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await page.getByText('보스 선택').first().waitFor({ timeout: 30000 });
  const card = page.locator('button', { hasText: cardText }).first();
  await card.scrollIntoViewIfNeeded();
  await card.click();
  await page.getByRole('button', { name: /보스전 도전/ }).first().waitFor({ timeout: 30000 });
}
async function enterIntro(page, heading) {
  await page.getByRole('button', { name: /보스전 도전/ }).first().click();
  await page.locator('h1', { hasText: heading }).first().waitFor({ state: 'visible', timeout: 120000 });
  await page.getByRole('button', { name: '전투 시작' }).first().waitFor({ state: 'visible', timeout: 30000 });
}
async function readPerf(page) {
  return page.evaluate(() => ({
    clicks: window.__perf.clicks.map((c) => ({ t: Math.round(c.t), text: c.text })),
    starts: window.__perf.starts.map((s) => ({ t: Math.round(s.t), duration: s.duration, url: s.url, loop: s.loop })),
    decodes: window.__perf.decodes,
    longTasks: window.__perf.longTasks,
    marks: { ...window.__perf.marks },
    audioState: window.__clockTowerAudio?.state?.() ?? null,
    audioBgm: window.__clockTowerAudio?.bgm?.() ?? null,
  }));
}
function frameStatsOf(frames) {
  if (!frames.length) return null;
  const dts = frames.map((f) => f.dt);
  const sorted = [...dts].sort((x, y) => x - y);
  const sum = dts.reduce((s, v) => s + v, 0);
  const q = (p) => round1(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))]);
  return {
    frames: frames.length, windowMs: Math.round(frames[frames.length - 1].t - frames[0].t + frames[0].dt),
    avgFps: round1(1000 / (sum / dts.length)), p95: q(0.95), p99: q(0.99), max: round1(sorted[sorted.length - 1]),
    over25ms: dts.filter((v) => v > 25).length, over50ms: dts.filter((v) => v > 50).length, over100ms: dts.filter((v) => v > 100).length,
  };
}
async function measureFramesAroundBgm(page, targetTrack, maxWaitMs, afterMs) {
  const t = TRACK[targetTrack];
  return page.evaluate(async ({ min, max, maxWait, after }) => {
    const frames = [];
    let last = performance.now();
    const startT = last;
    let splitT = null;
    let bgmStartT = null;
    const send = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true }));
    let dir = 'ArrowLeft';
    send('keydown', dir);
    const moveTimer = setInterval(() => { send('keyup', dir); dir = dir === 'ArrowLeft' ? 'ArrowRight' : 'ArrowLeft'; send('keydown', dir); }, 450);
    await new Promise((resolve) => {
      const tick = (now) => {
        frames.push({ t: now - startT, dt: now - last });
        last = now;
        if (splitT == null) {
          const hit = window.__perf.starts.find((s) => s.duration >= min && s.duration <= max && s.t >= startT - 800);
          if (hit) { splitT = now - startT; bgmStartT = hit.t; }
        }
        if (splitT != null && now - startT >= splitT + after) resolve();
        else if (now - startT >= maxWait) resolve();
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    clearInterval(moveTimer);
    send('keyup', dir);
    const loadingFrames = splitT == null ? frames.slice() : frames.filter((f) => f.t <= splitT);
    const steadyFrames = splitT == null ? [] : frames.filter((f) => f.t >= splitT);
    return { startT, splitT: splitT == null ? null : Math.round(splitT), bgmStartT: bgmStartT == null ? null : Math.round(bgmStartT), loadingFrames, steadyFrames };
  }, { min: t.min, max: t.max, maxWait: maxWaitMs, after: afterMs });
}

function netSummary(netList) {
  const byFile = {};
  for (const r of netList) {
    const b = (byFile[r.file] ??= { requests: 0, bytes: 0, completed: 0, canceled: 0, failed: 0, durationMs: [] });
    b.requests += 1; b.bytes += r.bytes;
    if (r.finished) b.completed += 1;
    if (r.canceled) b.canceled += 1;
    if (r.failed) b.failed += 1;
    if (r.durationMs != null) b.durationMs.push(r.durationMs);
  }
  const overlaps = [];
  for (let i = 0; i < netList.length; i += 1) for (let j = i + 1; j < netList.length; j += 1) {
    const o = overlapMs(netList[i], netList[j]);
    if (o > 0) overlaps.push({ a: netList[i].file, b: netList[j].file, overlapMs: o });
  }
  return {
    totalBytes: netList.reduce((s, r) => s + r.bytes, 0),
    totalRequests: netList.length,
    canceledRequests: netList.filter((r) => r.canceled).length,
    maxConcurrent: maxConcurrent(netList),
    overlaps,
    byFile,
  };
}

// ───────────────────────────── 시나리오 ─────────────────────────────
async function runSingle(browser) {
  const { context, page, state, net } = await makePage(browser);
  try {
    await gotoTitle(page);
    await sleep(1500);
    await openBoss(page, '미러');
    await sleep(1000);
    await enterIntro(page, '거울의 수호자 미러');
    await page.getByRole('button', { name: '전투 시작' }).first().click();
    await page.getByRole('button', { name: '전투 시작' }).first().waitFor({ state: 'detached', timeout: 30000 });
    const maxWait = ENV.name === 'desktop' ? 15000 : 45000;
    const frames = await measureFramesAroundBgm(page, 'mirror', maxWait, ENV.name === 'desktop' ? 3000 : 4000);
    const perf = await readPerf(page);
    const netList = net.snapshot();
    const ns = netSummary(netList);
    const challenge = perf.clicks.find((c) => c.text.includes('보스전 도전'));
    const battleStart = [...perf.clicks].reverse().find((c) => c.text === '전투 시작');
    const bgmStart = perf.starts.find((s) => isTrackStart(s, 'mirror') && (battleStart ? s.t >= battleStart.t - 30000 : true));
    return {
      marks: perf.marks,
      clickTimes: { challenge: challenge?.t ?? null, battleStart: battleStart?.t ?? null },
      bgmPlayed: !!bgmStart,
      bgmStart: bgmStart ?? null,
      challengeToBgmPlayMs: bgmStart && challenge ? round1(bgmStart.t - challenge.t) : null,
      battleStartToBgmPlayMs: bgmStart && battleStart ? round1(bgmStart.t - battleStart.t) : null,
      starts: perf.starts.filter((s) => s.duration && s.duration > 5),
      decodes: perf.decodes,
      net: ns,
      framesLoading: frameStatsOf(frames.loadingFrames),
      framesSteady: frameStatsOf(frames.steadyFrames),
      lateDecodesAfterBgmStart: bgmStart ? perf.decodes.filter((d) => d.url && !d.url.endsWith('/' + TRACK.mirror.file) && d.t + (d.durMs ?? 0) >= bgmStart.t) : [],
      audioState: perf.audioState, audioBgm: perf.audioBgm,
      consoleErrors: state.consoleErrors, pageErrors: state.pageErrors, dbRequests: state.dbRequests,
    };
  } finally { await context.close().catch(() => {}); }
}

async function runRapidAudio(browser) {
  const { context, page, state, net } = await makePage(browser);
  try {
    await gotoTitle(page);
    await sleep(1500);
    await openBoss(page, '미러');
    await sleep(1000);
    await enterIntro(page, '거울의 수호자 미러');
    await sleep(300);
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('button')).find((x) => (x.textContent || '').trim() === '타이틀로'); if (b) b.click(); });
    await page.getByRole('button', { name: /보스전 도전/ }).first().waitFor({ state: 'visible', timeout: 30000 });
    await sleep(300);
    await openBoss(page, '보이드');
    await sleep(1000);
    await enterIntro(page, '공허의 지배자 보이드');
    await page.getByRole('button', { name: '전투 시작' }).first().click();
    await page.getByRole('button', { name: '전투 시작' }).first().waitFor({ state: 'detached', timeout: 30000 });
    const maxWait = ENV.name === 'desktop' ? 20000 : 60000;
    const deadline = Date.now() + maxWait;
    let perf = await readPerf(page);
    while (Date.now() < deadline) {
      if (perf.starts.some((s) => isTrackStart(s, 'void'))) break;
      await sleep(500);
      perf = await readPerf(page);
    }
    await sleep(500);
    perf = await readPerf(page);
    const netList = net.snapshot();
    const ns = netSummary(netList);
    const challengeVoid = [...perf.clicks].reverse().find((c) => c.text.includes('보스전 도전'));
    const battleStart = [...perf.clicks].reverse().find((c) => c.text === '전투 시작');
    const bgmStarts = perf.starts.filter((s) => s.duration && s.duration > 5);
    const voidStart = bgmStarts.find((s) => isTrackStart(s, 'void'));
    const mirrorStart = bgmStarts.find((s) => isTrackStart(s, 'mirror'));
    return {
      bgmStarts,
      voidBgmPlayed: !!voidStart,
      voidBgmStart: voidStart ?? null,
      battleStartToVoidBgmMs: voidStart && battleStart ? round1(voidStart.t - battleStart.t) : null,
      challengeVoidToVoidBgmMs: voidStart && challengeVoid ? round1(voidStart.t - challengeVoid.t) : null,
      mirrorBgmPlayed: !!mirrorStart,
      decodes: perf.decodes,
      net: ns,
      audioBgm: perf.audioBgm, audioState: perf.audioState,
      consoleErrors: state.consoleErrors, pageErrors: state.pageErrors, dbRequests: state.dbRequests,
    };
  } finally { await context.close().catch(() => {}); }
}

async function runReenterLoading(browser) {
  const { context, page, state, net } = await makePage(browser);
  try {
    await gotoTitle(page);
    await sleep(1500);
    await openBoss(page, '미러');
    await sleep(1000);
    await enterIntro(page, '거울의 수호자 미러');
    await sleep(400);
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('button')).find((x) => (x.textContent || '').trim() === '타이틀로'); if (b) b.click(); });
    await page.getByRole('button', { name: /보스전 도전/ }).first().waitFor({ state: 'visible', timeout: 30000 });
    const tReenterClick = await page.evaluate(() => performance.now());
    await page.getByRole('button', { name: /보스전 도전/ }).first().click();
    await page.locator('h1', { hasText: '거울의 수호자 미러' }).first().waitFor({ state: 'visible', timeout: 30000 });
    const maxWait = ENV.name === 'desktop' ? 15000 : 40000;
    const deadline = Date.now() + maxWait;
    let perf = await readPerf(page);
    while (Date.now() < deadline) {
      if (perf.starts.some((s) => s.t >= tReenterClick && isTrackStart(s, 'mirror'))) break;
      await sleep(500);
      perf = await readPerf(page);
    }
    await sleep(500);
    perf = await readPerf(page);
    const netList = net.snapshot();
    const ns = netSummary(netList);
    const mirrorStart = perf.starts.find((s) => s.t >= tReenterClick && isTrackStart(s, 'mirror'));
    return {
      reenterClickT: Math.round(tReenterClick),
      mirrorBgmStartedAfterReentry: !!mirrorStart,
      mirrorStart: mirrorStart ?? null,
      reenterToMirrorStartMs: mirrorStart ? round1(mirrorStart.t - tReenterClick) : null,
      bgmStarts: perf.starts.filter((s) => s.duration && s.duration > 5),
      decodes: perf.decodes,
      net: ns,
      audioBgm: perf.audioBgm, audioState: perf.audioState,
      consoleErrors: state.consoleErrors, pageErrors: state.pageErrors, dbRequests: state.dbRequests,
    };
  } finally { await context.close().catch(() => {}); }
}

const RUNNERS = { single: runSingle, rapidAudio: runRapidAudio, reenterLoading: runReenterLoading };
if (!RUNNERS[SCENARIO]) throw new Error(`unknown scenario: ${SCENARIO}`);

const report = {
  scenario: SCENARIO, env: ENV.name, envNote: ENV.note, distDir: DIR, runsRequested: RUNS,
  startedAt: new Date().toISOString(),
  notes: [
    'headless Chromium(서버) 모사 측정 — 실제 모바일 실기기/청취 측정값 아님',
    'BGM 시작 = AudioBufferSourceNode.start 호출 중 버퍼 길이 5초 초과(길이로 트랙 식별)',
    '전송 바이트·요청·취소는 CDP Network(dataReceived 합) 기준 — 취소된 요청의 부분 전송량 포함',
  ],
  runs: [],
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
if (args.resume && fs.existsSync(OUT)) {
  try { const prev = JSON.parse(fs.readFileSync(OUT, 'utf8')); if (prev.scenario === SCENARIO && prev.env === ENV.name && Array.isArray(prev.runs)) report.runs = prev.runs; } catch { /* ignore */ }
}
function aggStat(pick) {
  const ok = report.runs.filter((r) => !r.error);
  const vals = ok.map(pick).filter((v) => typeof v === 'number' && Number.isFinite(v));
  return { median: median(vals), worst: worst(vals) };
}
function aggregate() {
  const ok = report.runs.filter((r) => !r.error);
  const base = {
    validRuns: ok.length,
    errors: report.runs.filter((r) => r.error).map((r) => String(r.error).split('\n')[0]),
    consoleErrorsTotal: ok.reduce((s, r) => s + (r.consoleErrors?.length ?? 0), 0),
    pageErrorsTotal: ok.reduce((s, r) => s + (r.pageErrors?.length ?? 0), 0),
    dbRequestsTotal: ok.reduce((s, r) => s + (r.dbRequests?.length ?? 0), 0),
  };
  const common = {
    totalMp3Bytes: aggStat((r) => r.net?.totalBytes),
    totalMp3Requests: aggStat((r) => r.net?.totalRequests),
    canceledMp3Requests: aggStat((r) => r.net?.canceledRequests),
    maxConcurrentMp3: aggStat((r) => r.net?.maxConcurrent),
    maxOverlapMs: aggStat((r) => (r.net?.overlaps?.length ? Math.max(...r.net.overlaps.map((o) => o.overlapMs)) : 0)),
    byFileBytes: Object.fromEntries(['title.mp3', 'mirror.mp3', 'void.mp3', 'chrono.mp3'].map((f) => [f, {
      median: median(ok.map((r) => r.net?.byFile?.[f]?.bytes).filter((v) => typeof v === 'number')),
      max: worst(ok.map((r) => r.net?.byFile?.[f]?.bytes)),
    }])),
    byFileRequests: Object.fromEntries(['title.mp3', 'mirror.mp3', 'void.mp3', 'chrono.mp3'].map((f) => [f, {
      median: median(ok.map((r) => r.net?.byFile?.[f]?.requests).filter((v) => typeof v === 'number')),
      max: worst(ok.map((r) => r.net?.byFile?.[f]?.requests)),
    }])),
    byFileCanceled: Object.fromEntries(['title.mp3', 'mirror.mp3', 'void.mp3', 'chrono.mp3'].map((f) => [f, {
      median: median(ok.map((r) => r.net?.byFile?.[f]?.canceled).filter((v) => typeof v === 'number')),
      max: worst(ok.map((r) => r.net?.byFile?.[f]?.canceled)),
    }])),
  };
  if (SCENARIO === 'single') {
    return {
      ...base,
      ...common,
      bgmPlayedRuns: ok.filter((r) => r.bgmPlayed).length,
      battleStartToBgmPlayMs: aggStat((r) => r.battleStartToBgmPlayMs),
      challengeToBgmPlayMs: aggStat((r) => r.challengeToBgmPlayMs),
      mirrorDownloadMs: aggStat((r) => r.net?.byFile?.['mirror.mp3']?.durationMs?.[0]),
      titleDownloadMs: aggStat((r) => r.net?.byFile?.['title.mp3']?.durationMs?.[0]),
      mirrorDecodeMs: aggStat((r) => r.decodes.find((d) => d.duration >= 55 && d.duration <= 65)?.durMs),
      titleDecodeMs: aggStat((r) => r.decodes.find((d) => d.duration >= 80 && d.duration <= 92)?.durMs),
      framesLoading: {
        avgFps: aggStat((r) => r.framesLoading?.avgFps),
        p95: aggStat((r) => r.framesLoading?.p95),
        max: aggStat((r) => r.framesLoading?.max),
        over25ms: aggStat((r) => r.framesLoading?.over25ms),
      },
      framesSteady: {
        avgFps: aggStat((r) => r.framesSteady?.avgFps),
        p95: aggStat((r) => r.framesSteady?.p95),
        max: aggStat((r) => r.framesSteady?.max),
        over50ms: aggStat((r) => r.framesSteady?.over50ms),
        over100ms: aggStat((r) => r.framesSteady?.over100ms),
      },
      lateDecodeRuns: ok.filter((r) => r.lateDecodesAfterBgmStart?.length > 0).length,
    };
  }
  if (SCENARIO === 'rapidAudio') {
    return {
      ...base,
      ...common,
      voidBgmPlayedRuns: ok.filter((r) => r.voidBgmPlayed).length,
      mirrorBgmPlayedRuns: ok.filter((r) => r.mirrorBgmPlayed).length,
      battleStartToVoidBgmMs: aggStat((r) => r.battleStartToVoidBgmMs),
      challengeVoidToVoidBgmMs: aggStat((r) => r.challengeVoidToVoidBgmMs),
    };
  }
  return {
    ...base,
    ...common,
    mirrorBgmStartedAfterReentryRuns: ok.filter((r) => r.mirrorBgmStartedAfterReentry).length,
    reenterToMirrorStartMs: aggStat((r) => r.reenterToMirrorStartMs),
  };
}

const browser = await chromium.launch({ headless: true });
try {
  for (let i = report.runs.length; i < RUNS; i += 1) {
    const t0 = Date.now();
    let r;
    try { r = { run: i + 1, ...(await RUNNERS[SCENARIO](browser)) }; } catch (err) { r = { run: i + 1, error: String(err && err.stack ? err.stack : err) }; }
    r.wallMs = Date.now() - t0;
    report.runs.push(r);
    process.stderr.write(`[probe/${SCENARIO}/${ENV.name}] run ${i + 1}/${RUNS} ${r.error ? 'ERROR ' + String(r.error).split('\n')[0] : 'ok'} (${Math.round(r.wallMs / 1000)}s)\n`);
    report.finishedAt = new Date().toISOString();
    report.aggregate = aggregate();
    fs.writeFileSync(OUT, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  }
} finally {
  await browser.close();
  server.close();
  report.finishedAt = new Date().toISOString();
  report.aggregate = aggregate();
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify(report.aggregate, null, 2));
  console.log(`written: ${OUT}`);
}
