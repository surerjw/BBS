/**
 * CMD-20261224-004 P2 — 오디오 최초 로딩 병목 계측(코드 변경 0).
 *
 * 실행 예
 *   node scripts/perfOpt622bAudioProbe.mjs --dir dist --env mobile-4x-fast3g --scenario single --runs 5 \
 *        --out docs/data/perf-opt-622-b/audio/single-mobile.json
 *   node scripts/perfOpt622bAudioProbe.mjs --dir dist --env mobile-4x-fast3g --scenario rapidAudio --runs 5 ...
 *   node scripts/perfOpt622bAudioProbe.mjs --dir dist --env mobile-4x-fast3g --scenario reenterLoading --runs 5 ...
 *
 * - 오디오 엔진(`src/game/sound.ts`)·음원 변경 0. 페이지에 주입한 계측만 사용한다:
 *   fetch/Resource Timing(.mp3), AudioContext.prototype.decodeAudioData 래핑, BaseAudioContext.prototype.createBufferSource → start 래핑.
 * - 시나리오
 *   single         타이틀 → 미러 선택(1초) → 도전 → 전투 시작 클릭 → 실제 미러 BGM 재생 시작까지.
 *                  그동안(로딩 중) rAF 프레임·입력(좌우 이동) 성능과 재생 시작 후 4초 성능을 나눠 기록.
 *   rapidAudio     미러 진입(인트로) 직후 타이틀로 → 보이드 진입: 이전 곡과 신규 곡 다운로드 경쟁·실제 재생·버퍼 잔류 양상.
 *   reenterLoading 미러 진입(인트로) → 타이틀 → 곧바로 미러 재입장(같은 곡 로딩 중): 미러 BGM이 실제로 시작되는지.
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
const OUT = path.resolve(REPO_ROOT, args.out ?? path.join('docs', 'data', 'perf-opt-622-b', 'audio', `${SCENARIO}-${ENV_NAME}.json`));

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
  try {
    new PerformanceObserver((list) => { for (const e of list.getEntries()) perf.longTasks.push({ t: Math.round(e.startTime), dur: Math.round(e.duration) }); }).observe({ entryTypes: ['longtask'] });
  } catch { /* ignore */ }

  document.addEventListener('click', (e) => {
    const btn = e.target && e.target.closest ? e.target.closest('button') : null;
    if (!btn) return;
    perf.clicks.push({ t: performance.now(), text: (btn.textContent || '').trim().slice(0, 24) });
  }, true);

  const wrapDecode = (proto) => {
    if (!proto || typeof proto.decodeAudioData !== 'function') return;
    const orig = proto.decodeAudioData;
    proto.decodeAudioData = function wrapped(...a) {
      const t0 = performance.now();
      const bytes = a[0] && typeof a[0].byteLength === 'number' ? a[0].byteLength : null;
      const p = orig.apply(this, a);
      try {
        p.then((buf) => { perf.decodes.push({ t: round(t0), durMs: round(performance.now() - t0), bytes, duration: buf && typeof buf.duration === 'number' ? round(buf.duration * 100) / 100 : null, channels: buf?.numberOfChannels ?? null }); }, () => {});
      } catch { /* ignore */ }
      return p;
    };
  };
  function round(n) { return Math.round(n * 10) / 10; }
  wrapDecode(window.BaseAudioContext && window.BaseAudioContext.prototype);
  if (!window.BaseAudioContext) wrapDecode(window.AudioContext && window.AudioContext.prototype);

  const baseProto = window.BaseAudioContext && window.BaseAudioContext.prototype;
  if (baseProto && typeof baseProto.createBufferSource === 'function') {
    const origCreate = baseProto.createBufferSource;
    baseProto.createBufferSource = function wrapped(...a) {
      const src = origCreate.apply(this, a);
      if (typeof src.start === 'function') {
        const origStart = src.start.bind(src);
        src.start = (...startArgs) => {
          try {
            perf.starts.push({ t: performance.now(), duration: src.buffer && typeof src.buffer.duration === 'number' ? Math.round(src.buffer.duration * 100) / 100 : null, channels: src.buffer?.numberOfChannels ?? null, loop: !!src.loop });
          } catch { /* ignore */ }
          return origStart(...startArgs);
        };
      }
      return src;
    };
  }

  let titleMarked = false;
  const scan = () => {
    if (!titleMarked && document.body && Array.from(document.querySelectorAll('button')).some((b) => (b.textContent || '').includes('보스전 도전') && b.getClientRects().length)) {
      titleMarked = true; perf.marks.titleInteractiveMs = Math.round(performance.now());
    }
    requestAnimationFrame(scan);
  };
  requestAnimationFrame(scan);
}

// ───────────────────────────── 유틸 ─────────────────────────────
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const round1 = (n) => Math.round(n * 10) / 10;
function median(arr) { const a = arr.filter((v) => typeof v === 'number' && Number.isFinite(v)).sort((x, y) => x - y); if (!a.length) return null; const m = Math.floor(a.length / 2); return a.length % 2 ? a[m] : round1((a[m - 1] + a[m]) / 2); }
function worst(arr) { const a = arr.filter((v) => typeof v === 'number' && Number.isFinite(v)); if (!a.length) return null; return { min: a.reduce((m, v) => Math.min(m, v), Infinity), max: a.reduce((m, v) => Math.max(m, v), -Infinity) }; }

const TRACK = {
  title: { min: 80, max: 92, file: 'title.mp3' },
  chrono: { min: 80, max: 92, file: 'chrono.mp3' },
  gearknight: { min: 80, max: 92, file: 'gearknight.mp3' },
  void: { min: 88.5, max: 95, file: 'void.mp3' },
  mirror: { min: 55, max: 65, file: 'mirror.mp3' },
};
function identifyStart(s) {
  if (!s.duration || s.duration < 5) return null;
  if (s.duration >= 55 && s.duration <= 65) return 'mirror';
  if (s.duration >= 88.5 && s.duration <= 95) return 'void';
  if (s.duration >= 80 && s.duration < 88.5) return 'long87(title/chrono/gearknight)';
  return 'other';
}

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
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: false });
  await page.addInitScript(pageInstrumentation);
  return { context, page, state, cdp };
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
    starts: window.__perf.starts.map((s) => ({ t: Math.round(s.t), duration: s.duration, channels: s.channels, loop: s.loop })),
    decodes: window.__perf.decodes,
    longTasks: window.__perf.longTasks,
    marks: { ...window.__perf.marks },
    audioState: window.__clockTowerAudio?.state?.() ?? null,
    audioBgm: window.__clockTowerAudio?.bgm?.() ?? null,
  }));
}
async function mp3Resources(page) {
  return page.evaluate(() => performance.getEntriesByType('resource').filter((r) => /\.mp3(\?|$)/.test(r.name)).map((r) => ({
    file: r.name.split('/').pop(), startMs: Math.round(r.startTime), responseEndMs: Math.round(r.responseEnd), durationMs: Math.round(r.duration),
    transferSize: r.transferSize, encodedBodySize: r.encodedBodySize, decodedBodySize: r.decodedBodySize,
  })));
}
function overlapMs(a, b) {
  const s = Math.max(a.startMs, b.startMs);
  const e = Math.min(a.responseEndMs, b.responseEndMs);
  return e > s ? e - s : 0;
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

/** 전투 시작 직후부터 BGM 시작까지(최대 maxWait)와 시작 후 afterMs 구간의 rAF 프레임을 나눠 계측한다. */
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

// ───────────────────────────── 시나리오 ─────────────────────────────
async function runSingle(browser) {
  const { context, page, state } = await makePage(browser);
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
    const mp3 = await mp3Resources(page);
    const challenge = perf.clicks.find((c) => c.text.includes('보스전 도전'));
    const battleStart = [...perf.clicks].reverse().find((c) => c.text === '전투 시작');
    const bgmStart = perf.starts.find((s) => s.duration >= TRACK.mirror.min && s.duration <= TRACK.mirror.max && (battleStart ? s.t >= battleStart.t - 30000 : true));
    const titleRes = mp3.find((m) => m.file === 'title.mp3');
    const mirrorRes = mp3.find((m) => m.file === 'mirror.mp3');
    return {
      marks: perf.marks,
      clickTimes: { challenge: challenge?.t ?? null, battleStart: battleStart?.t ?? null },
      bgmPlayed: !!bgmStart,
      bgmStart: bgmStart ?? null,
      challengeToBgmPlayMs: bgmStart && challenge ? round1(bgmStart.t - challenge.t) : null,
      battleStartToBgmPlayMs: bgmStart && battleStart ? round1(bgmStart.t - battleStart.t) : null,
      bgmPlayedBeforeBattleStart: !!(bgmStart && battleStart && bgmStart.t < battleStart.t),
      starts: perf.starts.filter((s) => s.duration && s.duration > 5).map((s) => ({ t: s.t, duration: s.duration, track: identifyStart(s) })),
      decodes: perf.decodes,
      mp3: mp3.map((m) => ({ file: m.file, startMs: m.startMs, responseEndMs: m.responseEndMs, durationMs: m.durationMs, transferSize: m.transferSize, decodedBodySize: m.decodedBodySize })),
      mp3Concurrency: titleRes && mirrorRes ? { titleVsMirrorOverlapMs: overlapMs(titleRes, mirrorRes), titleStart: titleRes.startMs, mirrorStart: mirrorRes.startMs, titleEnd: titleRes.responseEndMs, mirrorEnd: mirrorRes.responseEndMs } : null,
      framesLoading: frameStatsOf(frames.loadingFrames),
      framesSteady: frameStatsOf(frames.steadyFrames),
      framesSplitMs: frames.splitT,
      longTasks: perf.longTasks.filter((l) => l.t >= (frames.startT - 500)).slice(0, 40),
      audioState: perf.audioState,
      audioBgm: perf.audioBgm,
      consoleErrors: state.consoleErrors,
      pageErrors: state.pageErrors,
      failedRequests: state.failedRequests,
      dbRequests: state.dbRequests,
    };
  } finally {
    await context.close().catch(() => {});
  }
}

async function runRapidAudio(browser) {
  const { context, page, state } = await makePage(browser);
  try {
    await gotoTitle(page);
    await sleep(1500);
    await openBoss(page, '미러');
    await sleep(1000);
    await enterIntro(page, '거울의 수호자 미러');
    await sleep(300); // 인트로에서 잠깐 머문 뒤(미러.mp3 다운로드 진행 중) 타이틀로
    // 인트로 오버레이가 상단 HUD를 덮어서 DOM 클릭으로 나간다(인트로에서는 즉시 onExit).
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('button')).find((x) => (x.textContent || '').trim() === '타이틀로'); if (b) b.click(); });
    await page.getByRole('button', { name: /보스전 도전/ }).first().waitFor({ state: 'visible', timeout: 30000 });
    await sleep(300);
    await openBoss(page, '보이드');
    await sleep(1000);
    await enterIntro(page, '공허의 지배자 보이드');
    await page.getByRole('button', { name: '전투 시작' }).first().click();
    await page.getByRole('button', { name: '전투 시작' }).first().waitFor({ state: 'detached', timeout: 30000 });
    const maxWait = ENV.name === 'desktop' ? 20000 : 60000;
    // 보이드 BGM이 실제로 시작될 때까지 기다린다(최대 maxWait).
    const deadline = Date.now() + maxWait;
    let perf = await readPerf(page);
    while (Date.now() < deadline) {
      if (perf.starts.some((s) => s.duration >= TRACK.void.min && s.duration <= TRACK.void.max)) break;
      await sleep(500);
      perf = await readPerf(page);
    }
    await sleep(500);
    perf = await readPerf(page);
    const mp3 = await mp3Resources(page);
    const challengeVoid = [...perf.clicks].reverse().find((c) => c.text.includes('보스전 도전'));
    const battleStart = [...perf.clicks].reverse().find((c) => c.text === '전투 시작');
    const bgmStarts = perf.starts.filter((s) => s.duration && s.duration > 5).map((s) => ({ t: s.t, duration: s.duration, track: identifyStart(s) }));
    const voidStart = bgmStarts.find((s) => s.track === 'void');
    const mirrorStart = bgmStarts.find((s) => s.track === 'mirror');
    const overlaps = [];
    for (let i = 0; i < mp3.length; i += 1) for (let j = i + 1; j < mp3.length; j += 1) {
      const o = overlapMs(mp3[i], mp3[j]);
      if (o > 0) overlaps.push({ a: mp3[i].file, b: mp3[j].file, overlapMs: o });
    }
    return {
      bgmStarts,
      voidBgmPlayed: !!voidStart,
      voidBgmStart: voidStart ?? null,
      battleStartToVoidBgmMs: voidStart && battleStart ? round1(voidStart.t - battleStart.t) : null,
      challengeVoidToVoidBgmMs: voidStart && challengeVoid ? round1(voidStart.t - challengeVoid.t) : null,
      mirrorBgmPlayed: !!mirrorStart,
      mirrorStart: mirrorStart ?? null,
      decodes: perf.decodes,
      mp3: mp3.map((m) => ({ file: m.file, startMs: m.startMs, responseEndMs: m.responseEndMs, durationMs: m.durationMs, transferSize: m.transferSize, decodedBodySize: m.decodedBodySize })),
      mp3Overlaps: overlaps,
      concurrentMp3AtVoidEntry: mp3.filter((m) => m.startMs <= (challengeVoid?.t ?? 0) && m.responseEndMs >= (challengeVoid?.t ?? 0)).map((m) => m.file),
      audioBgm: perf.audioBgm,
      audioState: perf.audioState,
      clicks: perf.clicks.map((c) => ({ t: c.t, text: c.text })),
      consoleErrors: state.consoleErrors,
      pageErrors: state.pageErrors,
      failedRequests: state.failedRequests,
      dbRequests: state.dbRequests,
    };
  } finally {
    await context.close().catch(() => {});
  }
}

async function runReenterLoading(browser) {
  const { context, page, state } = await makePage(browser);
  try {
    await gotoTitle(page);
    await sleep(1500);
    await openBoss(page, '미러');
    await sleep(1000);
    await enterIntro(page, '거울의 수호자 미러'); // 미러.mp3 다운로드 시작
    await sleep(400);
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('button')).find((x) => (x.textContent || '').trim() === '타이틀로'); if (b) b.click(); });
    await page.getByRole('button', { name: /보스전 도전/ }).first().waitFor({ state: 'visible', timeout: 30000 });
    const tReenterClick = await page.evaluate(() => performance.now());
    await page.getByRole('button', { name: /보스전 도전/ }).first().click(); // 같은 미러 재입장(미러.mp3 아직 로딩 중)
    await page.locator('h1', { hasText: '거울의 수호자 미러' }).first().waitFor({ state: 'visible', timeout: 30000 });
    const maxWait = ENV.name === 'desktop' ? 15000 : 40000;
    const deadline = Date.now() + maxWait;
    let perf = await readPerf(page);
    while (Date.now() < deadline) {
      const startedAfter = perf.starts.some((s) => s.t >= tReenterClick && s.duration >= TRACK.mirror.min && s.duration <= TRACK.mirror.max);
      if (startedAfter) break;
      await sleep(500);
      perf = await readPerf(page);
    }
    await sleep(500);
    perf = await readPerf(page);
    const mp3 = await mp3Resources(page);
    const bgmStarts = perf.starts.filter((s) => s.duration && s.duration > 5).map((s) => ({ t: s.t, duration: s.duration, track: identifyStart(s) }));
    const mirrorStartedAfterReentry = bgmStarts.some((s) => s.track === 'mirror' && s.t >= tReenterClick);
    return {
      reenterClickT: Math.round(tReenterClick),
      mirrorBgmStartedAfterReentry: mirrorStartedAfterReentry,
      bgmStarts,
      decodes: perf.decodes,
      mp3: mp3.map((m) => ({ file: m.file, startMs: m.startMs, responseEndMs: m.responseEndMs, durationMs: m.durationMs, transferSize: m.transferSize, decodedBodySize: m.decodedBodySize })),
      audioBgm: perf.audioBgm,
      audioState: perf.audioState,
      consoleErrors: state.consoleErrors,
      pageErrors: state.pageErrors,
      failedRequests: state.failedRequests,
      dbRequests: state.dbRequests,
    };
  } finally {
    await context.close().catch(() => {});
  }
}

const RUNNERS = { single: runSingle, rapidAudio: runRapidAudio, reenterLoading: runReenterLoading };
if (!RUNNERS[SCENARIO]) throw new Error(`unknown scenario: ${SCENARIO}`);

// ───────────────────────────── 실행/집계 ─────────────────────────────
const report = {
  scenario: SCENARIO, env: ENV.name, envNote: ENV.note, distDir: DIR, runsRequested: RUNS,
  startedAt: new Date().toISOString(),
  notes: [
    '오디오 코드·음원 변경 0 — 페이지 주입 계측(Resource Timing, decodeAudioData·createBufferSource.start 래핑)만 사용',
    'headless Chromium(서버) 모사 측정이며 실제 모바일 실기기 청취/측정값이 아님',
    'BGM 시작 = AudioBufferSourceNode.start 호출 시각 중 버퍼 길이 5초 초과(BGM 트랙 길이로 식별)',
  ],
  runs: [],
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
if (args.resume && fs.existsSync(OUT)) {
  try { const prev = JSON.parse(fs.readFileSync(OUT, 'utf8')); if (prev.scenario === SCENARIO && prev.env === ENV.name && Array.isArray(prev.runs)) report.runs = prev.runs; } catch { /* ignore */ }
}
function aggregate() {
  const ok = report.runs.filter((r) => !r.error);
  const pick = (fn) => ok.map(fn).filter((v) => typeof v === 'number' && Number.isFinite(v));
  const stat = (fn) => ({ median: median(pick(fn)), worst: worst(pick(fn)) });
  const base = {
    validRuns: ok.length,
    errors: report.runs.filter((r) => r.error).map((r) => String(r.error).split('\n')[0]),
    consoleErrorsTotal: ok.reduce((s, r) => s + (r.consoleErrors?.length ?? 0), 0),
    pageErrorsTotal: ok.reduce((s, r) => s + (r.pageErrors?.length ?? 0), 0),
    dbRequestsTotal: ok.reduce((s, r) => s + (r.dbRequests?.length ?? 0), 0),
  };
  if (SCENARIO === 'single') {
    return {
      ...base,
      bgmPlayedRuns: ok.filter((r) => r.bgmPlayed).length,
      battleStartToBgmPlayMs: stat((r) => r.battleStartToBgmPlayMs),
      challengeToBgmPlayMs: stat((r) => r.challengeToBgmPlayMs),
      bgmPlayedBeforeBattleStartRuns: ok.filter((r) => r.bgmPlayedBeforeBattleStart).length,
      mirrorDownloadMs: stat((r) => r.mp3.find((m) => m.file === 'mirror.mp3')?.durationMs),
      titleDownloadMs: stat((r) => r.mp3.find((m) => m.file === 'title.mp3')?.durationMs),
      mirrorDecodeMs: stat((r) => r.decodes.find((d) => d.duration >= 55 && d.duration <= 65)?.durMs),
      titleDecodeMs: stat((r) => r.decodes.find((d) => d.duration >= 80 && d.duration <= 92)?.durMs),
      titleVsMirrorOverlapMs: stat((r) => r.mp3Concurrency?.titleVsMirrorOverlapMs),
      framesLoading: {
        avgFps: stat((r) => r.framesLoading?.avgFps),
        p95: stat((r) => r.framesLoading?.p95),
        p99: stat((r) => r.framesLoading?.p99),
        max: stat((r) => r.framesLoading?.max),
        over25ms: stat((r) => r.framesLoading?.over25ms),
        over50ms: stat((r) => r.framesLoading?.over50ms),
      },
      framesSteady: {
        avgFps: stat((r) => r.framesSteady?.avgFps),
        p95: stat((r) => r.framesSteady?.p95),
        max: stat((r) => r.framesSteady?.max),
        over50ms: stat((r) => r.framesSteady?.over50ms),
      },
      runsDetail: ok.map((r) => ({ run: r.run, battleStartToBgmPlayMs: r.battleStartToBgmPlayMs, starts: r.starts, mp3: r.mp3, decodes: r.decodes })),
    };
  }
  if (SCENARIO === 'rapidAudio') {
    return {
      ...base,
      voidBgmPlayedRuns: ok.filter((r) => r.voidBgmPlayed).length,
      mirrorBgmPlayedRuns: ok.filter((r) => r.mirrorBgmPlayed).length,
      battleStartToVoidBgmMs: stat((r) => r.battleStartToVoidBgmMs),
      challengeVoidToVoidBgmMs: stat((r) => r.challengeVoidToVoidBgmMs),
      concurrentMp3AtVoidEntry: ok.map((r) => r.concurrentMp3AtVoidEntry),
      mp3Overlaps: ok.map((r) => r.mp3Overlaps),
      runsDetail: ok.map((r) => ({ run: r.run, bgmStarts: r.bgmStarts, mp3: r.mp3, decodes: r.decodes, voidBgmPlayed: r.voidBgmPlayed })),
    };
  }
  return {
    ...base,
    mirrorBgmStartedAfterReentryRuns: ok.filter((r) => r.mirrorBgmStartedAfterReentry).length,
    runsDetail: ok.map((r) => ({ run: r.run, mirrorBgmStartedAfterReentry: r.mirrorBgmStartedAfterReentry, bgmStarts: r.bgmStarts, mp3: r.mp3, decodes: r.decodes })),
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
    process.stderr.write(`[audio/${SCENARIO}/${ENV.name}] run ${i + 1}/${RUNS} ${r.error ? 'ERROR ' + String(r.error).split('\n')[0] : 'ok'} (${Math.round(r.wallMs / 1000)}s)\n`);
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
