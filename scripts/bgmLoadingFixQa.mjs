/**
 * CMD-20261224-005 — BGM 로딩 경쟁/무음 버그 수정 합격 시나리오 8종 Playwright QA.
 *
 * 실행 예
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers node scripts/bgmLoadingFixQa.mjs \
 *        --dir dist --out docs/data/bgm-loading-fix-cmd005/qa-after.json
 *   (수정 전 재현: --dir /workspace/tmp-bgm-cmd005-baseline-dist --out .../qa-before.json)
 *
 * 시나리오 8종
 *   S1 미러→타이틀→미러 재입장 시 미러 BGM 정상 재생 (mobile-4x-fast3g, 수정 전 5/5 무음)
 *   S2 타이틀→미러→보이드 빠른 전환 시 마지막 보이드 BGM 정상 재생 (mobile-4x-fast3g)
 *   S3 동일 곡 중복 요청 시 중복 다운로드/디코드/재생 없음 (slowNet)
 *   S4 로딩 중 음소거(mute) 정책 정상 유지 (slowNet, 4a 음소거 유지 / 4b 로딩 중 해제)
 *   S5 로딩 중 전투 종료/타이틀 복귀 시 잘못된 BGM 재생 없음 (slowNet)
 *   S6 다운로드/디코드 실패 시 기존 복구 정책 유지·재시도 가능 (slowNet, 6a fetch 실패 / 6b 404 폴백 / 6c 디코드 실패)
 *   S7 기존 사운드 설정(음량·반복·크로스페이드) 불변 (desktop)
 *   S8 게임 RNG·판정·기록 영향 0건 — BGM 로딩 경로 Math.random 소비 0 + audioRngIsolationQa 결과 대조 (slowNet)
 *
 * 페이지 주입 계측만 사용한다(게임/오디오 코드 변경 0):
 *   Response.prototype.arrayBuffer(URL 태그) · decodeAudioData 래핑 · createBufferSource.start/stop 래핑 ·
 *   AudioParam 프로토타입 래핑(게인 커브) · CDP Network 바이트/요청 이력.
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
const OUT = path.resolve(REPO_ROOT, args.out ?? path.join('docs', 'data', 'bgm-loading-fix-cmd005', 'qa-after.json'));
const ONLY = args.only ? String(args.only).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean) : null;
const RNG_QA_RESULT = path.resolve(REPO_ROOT, args.rngQa ?? path.join('docs', 'data', 'bgm-loading-fix-cmd005', 'audio-rng-isolation', 'result.json'));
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

const ENVS = {
  'mobile-4x-fast3g': {
    context: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
    cpuRate: 4, network: { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 93_750 },
  },
  slowNet: {
    context: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true },
    cpuRate: 1, network: { offline: false, latency: 120, downloadThroughput: 150_000, uploadThroughput: 75_000 },
  },
  desktop: {
    context: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
    cpuRate: 1, network: null,
  },
};

// ───────────────────────────── 페이지 주입 계측 ─────────────────────────────
function pageInstrumentation() {
  const perf = window.__bgmQa = { clicks: [], starts: [], stops: [], decodes: [], fetches: [], gains: [], marks: {} };
  const abUrl = new WeakMap();
  const bufUrl = new WeakMap();

  // Response.arrayBuffer → ArrayBuffer에 요청 URL 태그(디코드 대상 파일 식별용)
  try {
    const origAB = Response.prototype.arrayBuffer;
    Response.prototype.arrayBuffer = function wrappedArrayBuffer(...a) {
      const url = this && typeof this.url === 'string' ? this.url : null;
      return origAB.apply(this, a).then((ab) => { try { if (url && ab) abUrl.set(ab, url); } catch { /* noop */ } return ab; });
    };
  } catch { /* noop */ }

  // fetch 계측(mp3 요청 시각·상태·오류)
  try {
    const origFetch = window.fetch;
    window.fetch = function wrappedFetch(...a) {
      const input = a[0];
      const url = typeof input === 'string' ? input : (input && typeof input.url === 'string' ? input.url : String(input));
      let rec = null;
      if (/\.mp3(\?|$)/.test(url)) { rec = { url, t: performance.now(), status: null, ok: null, error: null }; perf.fetches.push(rec); }
      const p = origFetch.apply(this, a);
      if (rec) p.then((res) => { rec.status = res.status; rec.ok = res.ok; }, (e) => { rec.error = String(e && e.message ? e.message : e); });
      return p;
    };
  } catch { /* noop */ }

  const protoOf = (name) => {
    const C = window[name];
    return C && C.prototype ? C.prototype : null;
  };
  const decodeProto = protoOf('BaseAudioContext');
  if (decodeProto && typeof decodeProto.decodeAudioData === 'function' && !decodeProto.__bgmQaDecode) {
    decodeProto.__bgmQaDecode = true;
    const orig = decodeProto.decodeAudioData;
    decodeProto.decodeAudioData = function wrappedDecode(...a) {
      const t0 = performance.now();
      const data = a[0];
      const url = data ? abUrl.get(data) ?? null : null;
      const bytes = data && typeof data.byteLength === 'number' ? data.byteLength : null;
      const rec = { t: round1(t0), url, bytes, ok: null, err: null };
      perf.decodes.push(rec);
      const p = orig.apply(this, a);
      try {
        p.then((buf) => {
          rec.ok = true; rec.durMs = round1(performance.now() - t0);
          rec.duration = buf && typeof buf.duration === 'number' ? round1(buf.duration) : null;
          try { if (buf) bufUrl.set(buf, url); } catch { /* noop */ }
        }, (e) => { rec.ok = false; rec.err = String(e); rec.durMs = round1(performance.now() - t0); });
      } catch { /* noop */ }
      return p;
    };
  }

  const bufProto = protoOf('BaseAudioContext');
  if (bufProto && typeof bufProto.createBufferSource === 'function' && !bufProto.__bgmQaSource) {
    bufProto.__bgmQaSource = true;
    const origCreate = bufProto.createBufferSource;
    bufProto.createBufferSource = function wrappedCreate(...a) {
      const src = origCreate.apply(this, a);
      try {
        const origStart = src.start.bind(src);
        src.start = (...sa) => {
          const buf = src.buffer;
          if (buf && typeof buf.duration === 'number' && buf.duration > 5) {
            perf.starts.push({ t: round1(performance.now()), duration: round1(buf.duration), url: bufUrl.get(buf) ?? null, loop: !!src.loop });
          }
          return origStart(...sa);
        };
        const origStop = src.stop.bind(src);
        src.stop = (...sa) => {
          const buf = src.buffer;
          perf.stops.push({ t: round1(performance.now()), duration: buf && typeof buf.duration === 'number' ? round1(buf.duration) : null, url: buf ? bufUrl.get(buf) ?? null : null });
          return origStop(...sa);
        };
      } catch { /* noop */ }
      return src;
    };
  }

  // AudioParam 프로토타입 래핑 — 게인 커브(setTargetAtTime/ramp) 기록
  const gainOwner = new WeakMap();
  try {
    const paramProto = window.AudioParam && window.AudioParam.prototype;
    if (paramProto && !paramProto.__bgmQaParam) {
      paramProto.__bgmQaParam = true;
      for (const fn of ['setValueAtTime', 'exponentialRampToValueAtTime', 'linearRampToValueAtTime', 'setTargetAtTime', 'cancelScheduledValues']) {
        const origFn = paramProto[fn];
        if (typeof origFn !== 'function') continue;
        paramProto[fn] = function wrappedParam(...pa) {
          const owner = gainOwner.get(this);
          if (owner) owner.calls.push({ fn, args: pa.slice(0, 3).map((v) => (typeof v === 'number' ? round1(v * 1000) / 1000 : v)), t: round1(performance.now()) });
          return origFn.apply(this, pa);
        };
      }
      // 직접 대입(gain.value = 0)도 기록한다 — init()의 초기 마스터/버스 게인.
      const valueDesc = Object.getOwnPropertyDescriptor(paramProto, 'value');
      if (valueDesc && valueDesc.get && valueDesc.set) {
        Object.defineProperty(paramProto, 'value', {
          configurable: true,
          get: valueDesc.get,
          set: function wrappedValue(v) {
            const owner = gainOwner.get(this);
            if (owner) owner.calls.push({ fn: 'setValue', args: [v], t: round1(performance.now()) });
            return valueDesc.set.call(this, v);
          },
        });
      }
    }
  } catch { /* noop */ }
  if (bufProto && typeof bufProto.createGain === 'function' && !bufProto.__bgmQaGain) {
    bufProto.__bgmQaGain = true;
    const origGain = bufProto.createGain;
    bufProto.createGain = function wrappedGain(...a) {
      const g = origGain.apply(this, a);
      const rec = { idx: perf.gains.length, calls: [] };
      perf.gains.push(rec);
      try { gainOwner.set(g.gain, rec); } catch { /* noop */ }
      return g;
    };
  }

  function round1(n) { return Math.round(n * 10) / 10; }

  document.addEventListener('click', (e) => {
    const btn = e.target && e.target.closest ? e.target.closest('button') : null;
    if (!btn) return;
    perf.clicks.push({ t: Math.round(performance.now()), text: (btn.textContent || '').trim().slice(0, 24) });
  }, true);

  const scan = () => {
    if (perf.marks.titleInteractiveMs == null && document.body && Array.from(document.querySelectorAll('button')).some((b) => /보스전 도전/.test(b.textContent || '') && b.getClientRects().length)) {
      perf.marks.titleInteractiveMs = Math.round(performance.now());
    }
    requestAnimationFrame(scan);
  };
  requestAnimationFrame(scan);
}

// ───────────────────────────── CDP 네트워크(실제 전송 바이트·요청) ─────────────────────────────
function setupNet(cdp) {
  const byId = new Map();
  const list = [];
  cdp.on('Network.requestWillBeSent', (e) => {
    const url = e.request.url;
    if (!/\.mp3(\?|$)/.test(url)) return;
    const rec = { id: e.requestId, file: url.split('/').pop().split('?')[0], url, startTs: e.timestamp, endTs: null, status: null, bytes: 0, failed: null, canceled: false, finished: false };
    byId.set(e.requestId, rec); list.push(rec);
  });
  cdp.on('Network.responseReceived', (e) => { const r = byId.get(e.requestId); if (r) r.status = e.response.status; });
  cdp.on('Network.dataReceived', (e) => { const r = byId.get(e.requestId); if (r) r.bytes += e.encodedDataLength || 0; });
  cdp.on('Network.loadingFinished', (e) => { const r = byId.get(e.requestId); if (r) { r.endTs = e.timestamp; r.finished = true; } });
  cdp.on('Network.loadingFailed', (e) => { const r = byId.get(e.requestId); if (r) { r.endTs = e.timestamp; r.failed = e.errorText ?? 'failed'; r.canceled = !!e.canceled; } });
  return {
    list,
    snapshot() { return list.map((r) => ({ ...r, durationMs: r.endTs != null ? Math.round((r.endTs - r.startTs) * 1000) : null })); },
  };
}

// ───────────────────────────── 유틸 ─────────────────────────────
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fileOf = (u) => (u ? String(u).split('/').pop().split('?')[0] : null);
const stripAssetHash = (u) => u;

const checksFlat = [];
let scenarioCurrent = '';
let prevReport = null;
if (args.resume && fs.existsSync(OUT)) {
  try { prevReport = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch { prevReport = null; }
}
if (prevReport && Array.isArray(prevReport.checks)) checksFlat.push(...prevReport.checks);
function check(name, ok, detail) {
  const rec = { scenario: scenarioCurrent, name, ok: !!ok, ...(detail === undefined ? {} : { detail }) };
  checksFlat.push(rec);
  console.log(`${ok ? '✓' : '✗'} [${scenarioCurrent}] ${name}${ok || detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 400)}`}`);
}

async function makePage(browser, { env, preset, route }) {
  const cfg = ENVS[env];
  const context = await browser.newContext(cfg.context);
  const page = await context.newPage();
  const state = { consoleErrors: [], pageErrors: [], failedRequests: [], dbRequests: [], mp3Requests: [] };
  page.on('console', (m) => { if (m.type() === 'error') state.consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => state.pageErrors.push(String(e)));
  page.on('requestfailed', (req) => { if (/\.mp3(\?|$)/.test(req.url())) state.failedRequests.push(`${fileOf(req.url())} · ${req.failure()?.errorText ?? ''}`); });
  page.on('request', (req) => {
    if (/\.mp3(\?|$)/.test(req.url())) state.mp3Requests.push(fileOf(req.url()));
    if (/\/rest\/v1\/|supabase\.co|mzuqlnajrxugutqdvnoi/.test(req.url())) state.dbRequests.push(`${req.method()} ${req.url()}`);
  });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  if (cfg.cpuRate > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cfg.cpuRate });
  if (cfg.network) await cdp.send('Network.emulateNetworkConditions', cfg.network);
  const net = setupNet(cdp);
  await page.addInitScript(pageInstrumentation);
  if (preset) await page.addInitScript((p) => { try { window.localStorage.setItem('clocktower.audio.v2', JSON.stringify(p)); } catch { /* noop */ } }, preset);
  if (route) await route(context, state);
  return { context, page, state, cdp, net };
}

async function gotoTitle(page) {
  await page.goto(SITE_URL, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.getByRole('button', { name: /보스전 도전/ }).first().waitFor({ state: 'visible', timeout: 120000 });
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

async function exitIntroToTitle(page) {
  await page.evaluate(() => {
    const b = Array.from(document.querySelectorAll('button')).find((x) => (x.textContent || '').trim() === '타이틀로');
    if (b) b.click();
  });
  await page.getByRole('button', { name: /보스전 도전/ }).first().waitFor({ state: 'visible', timeout: 30000 });
}

async function waitForStart(page, file, afterPerf, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const hit = await page.evaluate(({ file, after }) => {
      const s = (window.__bgmQa?.starts ?? []).find((x) => x.url && x.url.split('/').pop().split('?')[0] === file && (after == null || x.t >= after));
      return s ?? null;
    }, { file, after: afterPerf ?? null });
    if (hit) return hit;
    await sleep(300);
  }
  return null;
}

async function telemetry(page, net) {
  const p = await page.evaluate(() => ({
    starts: window.__bgmQa.starts,
    stops: window.__bgmQa.stops,
    decodes: window.__bgmQa.decodes,
    fetches: window.__bgmQa.fetches.map((f) => ({ url: f.url, t: Math.round(f.t), status: f.status, ok: f.ok, error: f.error })),
    gains: window.__bgmQa.gains,
    clicks: window.__bgmQa.clicks,
    audioBgm: window.__clockTowerAudio?.bgm?.() ?? null,
    audioState: window.__clockTowerAudio?.state?.() ?? null,
    settings: window.__clockTowerAudio?.settings?.() ?? null,
  }));
  p.net = net.snapshot();
  return p;
}
const startsOf = (tel, file) => tel.starts.filter((s) => fileOf(s.url) === file);
const fetchesOf = (tel, file) => tel.fetches.filter((f) => fileOf(f.url) === file);
const decodesOf = (tel, file) => tel.decodes.filter((d) => fileOf(d.url) === file);
const busCalls = (tel) => tel.gains[1]?.calls ?? [];
const masterCalls = (tel) => tel.gains[0]?.calls ?? [];
const lastTarget = (calls) => [...calls].reverse().find((c) => c.fn === 'setTargetAtTime')?.args?.[0] ?? null;
const lastGainValue = (calls) => {
  const c = [...calls].reverse().find((x) => x.fn === 'setTargetAtTime' || x.fn === 'setValue');
  return c ? c.args[0] : null;
};
const fadeGains = (tel) => tel.gains.slice(2);
const hasFadeIn = (gains, tAfter = 0) => gains.some((g) => g.calls.some((c) => c.fn === 'exponentialRampToValueAtTime' && c.args[0] === 1 && c.t >= tAfter));
const hasFadeOut = (gains) => gains.some((g) => g.calls.some((c) => c.fn === 'exponentialRampToValueAtTime' && c.args[0] < 0.01));

function summarizeStarts(tel) {
  return tel.starts.map((s) => ({ t: s.t, file: fileOf(s.url), duration: s.duration, loop: s.loop }));
}
function summarizeFetch(tel) {
  return tel.fetches.map((f) => ({ file: fileOf(f.url), status: f.status, error: f.error }));
}
function expectedNetConsole(errors) {
  // 실패 모사 시나리오에서 브라우저가 남기는 네트워크 리소스 오류만 허용한다.
  return errors.filter((e) => !/Failed to load resource|net::ERR|ERR_FAILED|404|500/.test(e));
}

// ───────────────────────────── 시나리오 ─────────────────────────────
async function runS1(browser) {
  scenarioCurrent = 'S1';
  const { context, page, state, net } = await makePage(browser, { env: 'mobile-4x-fast3g' });
  try {
    await gotoTitle(page);
    await sleep(1200);
    await openBoss(page, '미러');
    await sleep(1000);
    await enterIntro(page, '거울의 수호자 미러');
    await sleep(400);
    await exitIntroToTitle(page);
    await page.getByRole('button', { name: /보스전 도전/ }).first().waitFor({ state: 'visible', timeout: 30000 });
    const tReenter = await page.evaluate(() => performance.now());
    await page.getByRole('button', { name: /보스전 도전/ }).first().click();
    await page.locator('h1', { hasText: '거울의 수호자 미러' }).first().waitFor({ state: 'visible', timeout: 30000 });
    const hit = await waitForStart(page, 'mirror.mp3', tReenter, 50000);
    await sleep(800);
    const tel = await telemetry(page, net);
    const after = tel.starts.filter((s) => s.t >= tReenter);
    check('재입장 후 미러 BGM 실제 재생 시작(정확히 1회)', after.filter((s) => fileOf(s.url) === 'mirror.mp3').length === 1, { hit, starts: summarizeStarts(tel) });
    check('재입장 후 다른 곡(타이틀 등) 시작 없음', after.filter((s) => fileOf(s.url) !== 'mirror.mp3').length === 0, summarizeStarts(tel));
    check('desired BGM = mirror', tel.audioBgm === 'mirror', tel.audioBgm);
    check('mirror.mp3 요청 1회(진행 중 요청 재사용)', fetchesOf(tel, 'mirror.mp3').length === 1, summarizeFetch(tel));
    check('mirror.mp3 디코드 1회', decodesOf(tel, 'mirror.mp3').length === 1, decodesOf(tel, 'mirror.mp3'));
    check('콘솔/페이지 오류 0 · DB 요청 0', state.consoleErrors.length === 0 && state.pageErrors.length === 0 && state.dbRequests.length === 0, { console: state.consoleErrors, page: state.pageErrors, db: state.dbRequests });
    return { tel, state };
  } finally { await context.close().catch(() => {}); }
}

async function runS2(browser) {
  scenarioCurrent = 'S2';
  const { context, page, state, net } = await makePage(browser, { env: 'mobile-4x-fast3g' });
  try {
    await gotoTitle(page);
    await sleep(1200);
    await openBoss(page, '미러');
    await sleep(1000);
    await enterIntro(page, '거울의 수호자 미러');
    await sleep(300);
    await exitIntroToTitle(page);
    await sleep(300);
    await openBoss(page, '보이드');
    await sleep(1000);
    await enterIntro(page, '공허의 지배자 보이드');
    await page.getByRole('button', { name: '전투 시작' }).first().click();
    await page.getByRole('button', { name: '전투 시작' }).first().waitFor({ state: 'detached', timeout: 30000 });
    const hit = await waitForStart(page, 'void.mp3', null, 60000);
    await sleep(800);
    const tel = await telemetry(page, net);
    check('마지막 보이드 BGM 실제 재생 시작(1회)', !!hit && startsOf(tel, 'void.mp3').length === 1, { hit, starts: summarizeStarts(tel) });
    check('중간 미러 BGM은 재생되지 않음', startsOf(tel, 'mirror.mp3').length === 0, summarizeStarts(tel));
    check('desired BGM = void', tel.audioBgm === 'void', tel.audioBgm);
    check('곡별 요청 1회(title·mirror·void)', fetchesOf(tel, 'title.mp3').length === 1 && fetchesOf(tel, 'mirror.mp3').length === 1 && fetchesOf(tel, 'void.mp3').length === 1, summarizeFetch(tel));
    check('콘솔/페이지 오류 0 · DB 요청 0', state.consoleErrors.length === 0 && state.pageErrors.length === 0 && state.dbRequests.length === 0, { console: state.consoleErrors, page: state.pageErrors, db: state.dbRequests });
    return { tel, state };
  } finally { await context.close().catch(() => {}); }
}

async function runS3(browser) {
  scenarioCurrent = 'S3';
  const { context, page, state, net } = await makePage(browser, { env: 'slowNet' });
  try {
    await gotoTitle(page);
    await sleep(800);
    await openBoss(page, '미러');
    await sleep(800);
    await enterIntro(page, '거울의 수호자 미러');
    await sleep(400);
    await exitIntroToTitle(page);
    const tReenter = await page.evaluate(() => performance.now());
    await page.getByRole('button', { name: /보스전 도전/ }).first().click();
    await page.locator('h1', { hasText: '거울의 수호자 미러' }).first().waitFor({ state: 'visible', timeout: 30000 });
    const hit = await waitForStart(page, 'mirror.mp3', tReenter, 50000);
    await sleep(800);
    const tel = await telemetry(page, net);
    check('같은 곡 재요청(미러 진입 2회)에도 mirror.mp3 다운로드 1회', fetchesOf(tel, 'mirror.mp3').length === 1 && tel.net.filter((r) => r.file === 'mirror.mp3').length === 1 && state.mp3Requests.filter((f) => f === 'mirror.mp3').length === 1, { fetchLog: summarizeFetch(tel), cdp: tel.net.map((r) => r.file), browser: state.mp3Requests });
    check('mirror.mp3 디코드 1회', decodesOf(tel, 'mirror.mp3').length === 1, decodesOf(tel, 'mirror.mp3'));
    check('mirror.mp3 재생 시작 1회', startsOf(tel, 'mirror.mp3').length === 1 && !!hit, summarizeStarts(tel));
    check('title.mp3도 진행 중 재요청에 중복 다운로드 없음(1회)', fetchesOf(tel, 'title.mp3').length === 1 && tel.net.filter((r) => r.file === 'title.mp3').length === 1, { fetchLog: summarizeFetch(tel), cdp: tel.net.map((r) => r.file) });
    check('BGM 전체 재생 시작은 미러 1회뿐(타이틀 등 미재생)', tel.starts.length === 1 && fileOf(tel.starts[0].url) === 'mirror.mp3', summarizeStarts(tel));
    check('콘솔/페이지 오류 0 · DB 요청 0', state.consoleErrors.length === 0 && state.pageErrors.length === 0 && state.dbRequests.length === 0, { console: state.consoleErrors, page: state.pageErrors, db: state.dbRequests });
    return { tel, state };
  } finally { await context.close().catch(() => {}); }
}

async function runS4a(browser) {
  scenarioCurrent = 'S4a';
  const preset = { muted: true, sfxEnabled: true, volume: 0.7, bgmEnabled: true, bgmVolume: 0.45 };
  const { context, page, state, net } = await makePage(browser, { env: 'slowNet', preset });
  try {
    await gotoTitle(page);
    await sleep(800);
    await openBoss(page, '미러');
    await sleep(600);
    const mid = await telemetry(page, net);
    await enterIntro(page, '거울의 수호자 미러');
    const hit = await waitForStart(page, 'mirror.mp3', null, 50000);
    await sleep(600);
    const tel = await telemetry(page, net);
    check('음소거 상태에서도 로딩·재생 시작은 정상(미러 1회)', !!hit && startsOf(tel, 'mirror.mp3').length === 1, { hit, starts: summarizeStarts(tel) });
    check('로딩 중 음소거 정책: bgm 버스 게인 목표 0 유지(시작 직후에도 0)', lastTarget(busCalls(mid)) === 0 && lastTarget(busCalls(tel)) === 0 && busCalls(tel).some((c) => c.fn === 'setTargetAtTime' && c.args[0] === 0), { midBus: busCalls(mid), bus: busCalls(tel) });
    check('마스터 게인도 0(음소거)', lastGainValue(masterCalls(tel)) === 0, masterCalls(tel));
    check('음소거 중에도 소스 페이드 인(0.0001→1) 커브는 유지', hasFadeIn(fadeGains(tel)), fadeGains(tel).map((g) => g.calls));
    check('설정값 muted=true 유지', tel.settings?.muted === true && tel.settings?.bgmVolume === 0.45, tel.settings);
    check('콘솔/페이지 오류 0 · DB 요청 0', state.consoleErrors.length === 0 && state.pageErrors.length === 0 && state.dbRequests.length === 0, { console: state.consoleErrors, page: state.pageErrors, db: state.dbRequests });
    return { tel, state };
  } finally { await context.close().catch(() => {}); }
}

async function runS4b(browser) {
  scenarioCurrent = 'S4b';
  const preset = { muted: true, sfxEnabled: true, volume: 0.7, bgmEnabled: true, bgmVolume: 0.45 };
  const { context, page, state, net } = await makePage(browser, { env: 'slowNet', preset });
  try {
    await gotoTitle(page);
    await sleep(600);
    // 설정 모달에서 전체 소리 켜기(음소거 해제) — 로딩이 시작되기 전(첫 제스처가 설정 열기)
    await page.getByRole('button', { name: /설정 열기/ }).click();
    const before = await telemetry(page, net);
    await page.getByRole('button', { name: '전체 소리 켜기' }).click();
    await page.getByRole('button', { name: '설정 닫기' }).click();
    const unmuted = await telemetry(page, net);
    await openBoss(page, '미러');
    await sleep(800);
    await enterIntro(page, '거울의 수호자 미러');
    const hit = await waitForStart(page, 'mirror.mp3', null, 50000);
    await sleep(600);
    const tel = await telemetry(page, net);
    check('초기 음소거 상태: bgm 버스 게인 0', lastTarget(busCalls(before)) === 0 && before.settings?.muted === true, { bus: busCalls(before), settings: before.settings });
    check('로딩 중 음소거 해제 → bgm 버스 게인 0.45 적용', lastTarget(busCalls(unmuted)) === 0.45 && unmuted.settings?.muted === false, { bus: busCalls(unmuted), settings: unmuted.settings });
    check('해제 후 미러 BGM 정상 재생(1회)', !!hit && startsOf(tel, 'mirror.mp3').length === 1, { hit, starts: summarizeStarts(tel) });
    check('재생 시작 뒤에도 bgm 버스 게인 목표 0.45 유지', lastTarget(busCalls(tel)) === 0.45, busCalls(tel));
    check('소스 페이드 인 커브 유지', hasFadeIn(fadeGains(tel)), fadeGains(tel).map((g) => g.calls));
    check('콘솔/페이지 오류 0 · DB 요청 0', state.consoleErrors.length === 0 && state.pageErrors.length === 0 && state.dbRequests.length === 0, { console: state.consoleErrors, page: state.pageErrors, db: state.dbRequests });
    return { tel, state };
  } finally { await context.close().catch(() => {}); }
}

async function runS5(browser) {
  scenarioCurrent = 'S5';
  const { context, page, state, net } = await makePage(browser, { env: 'slowNet' });
  try {
    await gotoTitle(page);
    await sleep(800);
    await openBoss(page, '미러');
    await sleep(1000);
    await enterIntro(page, '거울의 수호자 미러');
    await sleep(400);
    const tExit = await page.evaluate(() => performance.now());
    await exitIntroToTitle(page);
    const titleHit = await waitForStart(page, 'title.mp3', null, 45000);
    // 미러 로딩이 늦게 끝나도 재생되지 않아야 한다 — 충분히 더 기다린다.
    await sleep(6000);
    const tel = await telemetry(page, net);
    check('타이틀 복귀 후 타이틀 BGM이 정상 재생(1회)', !!titleHit && startsOf(tel, 'title.mp3').length === 1, { titleHit, starts: summarizeStarts(tel) });
    check('전투를 떠난 뒤 미러 BGM은 재생되지 않음(0회)', startsOf(tel, 'mirror.mp3').length === 0, summarizeStarts(tel));
    check('복귀 이후 시작된 곡은 타이틀뿐', tel.starts.filter((s) => s.t >= tExit).every((s) => fileOf(s.url) === 'title.mp3'), summarizeStarts(tel));
    check('desired BGM = title', tel.audioBgm === 'title', tel.audioBgm);
    check('콘솔/페이지 오류 0 · DB 요청 0', state.consoleErrors.length === 0 && state.pageErrors.length === 0 && state.dbRequests.length === 0, { console: state.consoleErrors, page: state.pageErrors, db: state.dbRequests });
    return { tel, state };
  } finally { await context.close().catch(() => {}); }
}

async function runS6a(browser) {
  scenarioCurrent = 'S6a';
  let mirrorCalls = 0;
  const { context, page, state, net } = await makePage(browser, {
    env: 'slowNet',
    route: async (ctx) => {
      await ctx.route('**/audio/mirror.mp3', async (route) => {
        mirrorCalls += 1;
        if (mirrorCalls === 1) return route.abort('failed');
        return route.continue();
      });
    },
  });
  try {
    await gotoTitle(page);
    await sleep(800);
    await openBoss(page, '미러');
    await sleep(800);
    await enterIntro(page, '거울의 수호자 미러');
    await sleep(2500);
    const telA = await telemetry(page, net);
    await sleep(2000);
    const telB = await telemetry(page, net);
    check('다운로드 실패 시 무한 재시도 없음(요청 1회 유지)', fetchesOf(telA, 'mirror.mp3').length === 1 && fetchesOf(telB, 'mirror.mp3').length === 1, summarizeFetch(telB));
    check('실패 시 미러 BGM 재생 0회', startsOf(telB, 'mirror.mp3').length === 0, summarizeStarts(telB));
    // 타이틀로 복귀(타이틀 정상 재생) 후 미러 재입장 → 재시도 성공
    await exitIntroToTitle(page);
    const titleHit = await waitForStart(page, 'title.mp3', null, 45000);
    const tRetry = await page.evaluate(() => performance.now());
    await page.getByRole('button', { name: /보스전 도전/ }).first().click();
    await page.locator('h1', { hasText: '거울의 수호자 미러' }).first().waitFor({ state: 'visible', timeout: 30000 });
    const mirrorHit = await waitForStart(page, 'mirror.mp3', tRetry, 50000);
    await sleep(600);
    const tel = await telemetry(page, net);
    check('타이틀 복귀 시 타이틀 BGM 정상 재생(1회)', !!titleHit && startsOf(tel, 'title.mp3').length === 1, { titleHit, starts: summarizeStarts(tel) });
    check('재입장 시 재시도 성공: mirror.mp3 요청 2회·미러 BGM 재생 1회', fetchesOf(tel, 'mirror.mp3').length === 2 && startsOf(tel, 'mirror.mp3').length === 1 && !!mirrorHit, { fetchLog: summarizeFetch(tel), starts: summarizeStarts(tel) });
    check('desired BGM = mirror', tel.audioBgm === 'mirror', tel.audioBgm);
    check('예상 밖 콘솔/페이지 오류 0 · DB 요청 0', expectedNetConsole(state.consoleErrors).length === 0 && state.pageErrors.length === 0 && state.dbRequests.length === 0, { console: state.consoleErrors, page: state.pageErrors, db: state.dbRequests });
    return { tel, state };
  } finally { await context.close().catch(() => {}); }
}

async function runS6b(browser) {
  scenarioCurrent = 'S6b';
  const { context, page, state, net } = await makePage(browser, {
    env: 'slowNet',
    route: async (ctx) => {
      await ctx.route('**/audio/mirror.mp3', (route) => route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' }));
    },
  });
  try {
    await gotoTitle(page);
    await sleep(800);
    await openBoss(page, '미러');
    await sleep(800);
    await enterIntro(page, '거울의 수호자 미러');
    const hit = await waitForStart(page, 'chrono.mp3', null, 50000);
    await sleep(600);
    const tel = await telemetry(page, net);
    check('mirror.mp3 404 → 기존 폴백(chrono.mp3) 요청·재생 유지', fetchesOf(tel, 'mirror.mp3').length === 1 && fetchesOf(tel, 'chrono.mp3').length === 1 && !!hit && startsOf(tel, 'chrono.mp3').length === 1, { fetchLog: summarizeFetch(tel), starts: summarizeStarts(tel) });
    check('미러 파일 자체는 재생되지 않음', startsOf(tel, 'mirror.mp3').length === 0, summarizeStarts(tel));
    check('desired BGM(논리 트랙) = mirror 유지', tel.audioBgm === 'mirror', tel.audioBgm);
    check('예상 밖 콘솔/페이지 오류 0 · DB 요청 0', expectedNetConsole(state.consoleErrors).length === 0 && state.pageErrors.length === 0 && state.dbRequests.length === 0, { console: state.consoleErrors, page: state.pageErrors, db: state.dbRequests });
    return { tel, state };
  } finally { await context.close().catch(() => {}); }
}

async function runS6c(browser) {
  scenarioCurrent = 'S6c';
  let mirrorCalls = 0;
  const garbage = Buffer.from('this is definitely not an mp3 file.'.repeat(64));
  const { context, page, state, net } = await makePage(browser, {
    env: 'slowNet',
    route: async (ctx) => {
      await ctx.route('**/audio/mirror.mp3', async (route) => {
        mirrorCalls += 1;
        if (mirrorCalls === 1) return route.fulfill({ status: 200, contentType: 'audio/mpeg', body: garbage });
        return route.continue();
      });
    },
  });
  try {
    await gotoTitle(page);
    await sleep(800);
    await openBoss(page, '미러');
    await sleep(800);
    await enterIntro(page, '거울의 수호자 미러');
    await sleep(2500);
    const telA = await telemetry(page, net);
    await sleep(2000);
    const telB = await telemetry(page, net);
    check('디코드 실패 시 무한 재시도 없음(요청 1회 유지)', fetchesOf(telA, 'mirror.mp3').length === 1 && fetchesOf(telB, 'mirror.mp3').length === 1, summarizeFetch(telB));
    check('디코드 실패 기록 1회(ok=false) · 재생 0회', decodesOf(telB, 'mirror.mp3').length === 1 && decodesOf(telB, 'mirror.mp3')[0].ok === false && startsOf(telB, 'mirror.mp3').length === 0, { decodes: decodesOf(telB, 'mirror.mp3'), starts: summarizeStarts(telB) });
    await exitIntroToTitle(page);
    await waitForStart(page, 'title.mp3', null, 45000);
    const tRetry = await page.evaluate(() => performance.now());
    await page.getByRole('button', { name: /보스전 도전/ }).first().click();
    await page.locator('h1', { hasText: '거울의 수호자 미러' }).first().waitFor({ state: 'visible', timeout: 30000 });
    const mirrorHit = await waitForStart(page, 'mirror.mp3', tRetry, 50000);
    await sleep(600);
    const tel = await telemetry(page, net);
    check('재입장 시 재시도 성공: mirror.mp3 요청 2회·미러 BGM 재생 1회', fetchesOf(tel, 'mirror.mp3').length === 2 && startsOf(tel, 'mirror.mp3').length === 1 && !!mirrorHit, { fetchLog: summarizeFetch(tel), starts: summarizeStarts(tel), decodes: decodesOf(tel, 'mirror.mp3') });
    check('desired BGM = mirror', tel.audioBgm === 'mirror', tel.audioBgm);
    check('예상 밖 콘솔/페이지 오류 0 · DB 요청 0', expectedNetConsole(state.consoleErrors).length === 0 && state.pageErrors.length === 0 && state.dbRequests.length === 0, { console: state.consoleErrors, page: state.pageErrors, db: state.dbRequests });
    return { tel, state };
  } finally { await context.close().catch(() => {}); }
}

async function runS7(browser) {
  scenarioCurrent = 'S7';
  const preset = { muted: false, sfxEnabled: true, volume: 0.7, bgmEnabled: true, bgmVolume: 0.3 };
  const { context, page, state, net } = await makePage(browser, { env: 'desktop', preset });
  try {
    await gotoTitle(page);
    await sleep(800);
    await openBoss(page, '미러');
    const titleHit = await waitForStart(page, 'title.mp3', null, 20000);
    await sleep(1200);
    await enterIntro(page, '거울의 수호자 미러');
    const mirrorHit = await waitForStart(page, 'mirror.mp3', null, 20000);
    await sleep(1500);
    const tel = await telemetry(page, net);
    check('타이틀→미러 전환: 두 곡 모두 실제 재생 시작', !!titleHit && !!mirrorHit && startsOf(tel, 'title.mp3').length === 1 && startsOf(tel, 'mirror.mp3').length === 1, summarizeStarts(tel));
    check('BGM 반복 재생(loop=true) 불변', tel.starts.every((s) => s.loop === true), summarizeStarts(tel));
    check('배경음악 음량 설정(0.3)이 bgm 버스에 적용', lastTarget(busCalls(tel)) === 0.3 && busCalls(tel).some((c) => c.fn === 'setTargetAtTime' && c.args[0] === 0.3), busCalls(tel));
    check('크로스페이드: 새 곡 페이드 인(0.0001→1, 0.9s) 커브 존재', hasFadeIn(fadeGains(tel)), fadeGains(tel).map((g) => g.calls));
    check('크로스페이드: 이전 곡 페이드 아웃(→0.0001)과 정지 예약 실행', hasFadeOut(fadeGains(tel)) && tel.stops.filter((s) => fileOf(s.url) === 'title.mp3').length >= 1, { stops: tel.stops, gains: fadeGains(tel).map((g) => g.calls) });
    check('사운드 설정값 불변(음량·효과음·BGM·음소거)', JSON.stringify(tel.settings) === JSON.stringify(preset), { got: tel.settings, expected: preset });
    check('desired BGM = mirror', tel.audioBgm === 'mirror', tel.audioBgm);
    check('콘솔/페이지 오류 0 · DB 요청 0', state.consoleErrors.length === 0 && state.pageErrors.length === 0 && state.dbRequests.length === 0, { console: state.consoleErrors, page: state.pageErrors, db: state.dbRequests });
    return { tel, state };
  } finally { await context.close().catch(() => {}); }
}

async function runS8(browser) {
  scenarioCurrent = 'S8';
  const { context, page, state, net } = await makePage(browser, { env: 'slowNet' });
  try {
    await gotoTitle(page);
    // 타이틀/인트로 UI와 BGM 로딩 경로가 게임 Math.random을 소비하는지 계측
    await page.evaluate(() => {
      window.__origRandom = Math.random;
      window.__randomCalls = 0;
      Math.random = () => { window.__randomCalls += 1; return window.__origRandom(); };
    });
    await sleep(300);
    await openBoss(page, '미러');
    await sleep(800);
    await enterIntro(page, '거울의 수호자 미러');
    await sleep(400);
    await exitIntroToTitle(page);
    const tReenter = await page.evaluate(() => performance.now());
    await page.getByRole('button', { name: /보스전 도전/ }).first().click();
    await page.locator('h1', { hasText: '거울의 수호자 미러' }).first().waitFor({ state: 'visible', timeout: 30000 });
    const hit = await waitForStart(page, 'mirror.mp3', tReenter, 50000);
    await sleep(500);
    const tel = await telemetry(page, net);
    const rng = await page.evaluate(() => { const n = window.__randomCalls; Math.random = window.__origRandom; return n; });
    check('BGM 로딩·전환 경로(재입장 포함)에서 게임 Math.random 소비 0', rng === 0, rng);
    check('같은 경로에서 미러 BGM 정상 재생(1회)', !!hit && startsOf(tel, 'mirror.mp3').length === 1, summarizeStarts(tel));
    let rngQa = null;
    try { rngQa = JSON.parse(fs.readFileSync(RNG_QA_RESULT, 'utf8')); } catch { /* 없으면 별도 실행 결과로 대체 보고 */ }
    check('audioRngIsolationQa 전체 통과(오디오 ON/OFF·해금 지연·SFX 폭주 시 게임 상태 동일)', !!rngQa && rngQa.failed === 0 && rngQa.passed > 0, rngQa ? { passed: rngQa.passed, failed: rngQa.failed, path: path.relative(REPO_ROOT, RNG_QA_RESULT) } : { missing: path.relative(REPO_ROOT, RNG_QA_RESULT) });
    check('콘솔/페이지 오류 0 · DB 요청 0', state.consoleErrors.length === 0 && state.pageErrors.length === 0 && state.dbRequests.length === 0, { console: state.consoleErrors, page: state.pageErrors, db: state.dbRequests });
    return { tel, state, rngCalls: rng };
  } finally { await context.close().catch(() => {}); }
}

const RUNNERS = [
  ['s1', runS1], ['s2', runS2], ['s3', runS3], ['s4a', runS4a], ['s4b', runS4b],
  ['s5', runS5], ['s6a', runS6a], ['s6b', runS6b], ['s6c', runS6c], ['s7', runS7], ['s8', runS8],
];

const report = {
  cmd: 'CMD-20261224-005',
  startedAt: new Date().toISOString(),
  distDir: DIR,
  outPath: OUT,
  notes: [
    'headless Chromium 서버 모사 측정 — 실제 모바일 실기기/청취 검증 아님',
    'BGM 시작 = AudioBufferSourceNode.start 호출(버퍼 길이 > 5s) · 파일 식별 = Response.arrayBuffer URL 태그',
    '음량/크로스페이드 게인 = AudioParam 프로토타입 래핑 기록 (gains[0]=master, gains[1]=bgmBus)',
    '전송 바이트·요청 = CDP Network 이벤트',
  ],
  scenarios: prevReport?.scenarios ? { ...prevReport.scenarios } : {},
};
const selected = RUNNERS.filter(([k]) => !ONLY || ONLY.includes(k));
for (const [k] of selected) {
  delete report.scenarios[k];
  for (let i = checksFlat.length - 1; i >= 0; i -= 1) {
    if (String(checksFlat[i].scenario).toLowerCase() === k) checksFlat.splice(i, 1);
  }
}
const browser = await chromium.launch({ headless: true });
try {
  for (const [key, fn] of selected) {
    const t0 = Date.now();
    process.stderr.write(`[bgmQa] ${key} 시작…\n`);
    let result;
    try { result = await fn(browser); } catch (err) {
      scenarioCurrent = key.toUpperCase();
      check('시나리오 실행 오류 없음', false, String(err && err.stack ? err.stack : err).slice(0, 600));
      result = null;
    }
    report.scenarios[key] = { wallMs: Date.now() - t0, startedAt: new Date(t0).toISOString(), ...(result ? { telemetry: result } : {}) };
    process.stderr.write(`[bgmQa] ${key} 완료 ${(Date.now() - t0) / 1000}s\n`);
  }
} finally {
  await browser.close();
  server.close();
}

// 시나리오별 체크 집계 (checksFlat은 scenarioCurrent 기준으로 기록됨)
const byScenario = {};
for (const c of checksFlat) {
  (byScenario[c.scenario] ??= []).push(c);
}
let passed = 0; let failed = 0;
for (const [k, list] of Object.entries(byScenario)) {
  const ok = list.filter((c) => c.ok).length;
  passed += ok; failed += list.length - ok;
  if (report.scenarios[k.toLowerCase()]) {
    report.scenarios[k.toLowerCase()].checks = list;
    report.scenarios[k.toLowerCase()].passed = ok;
    report.scenarios[k.toLowerCase()].failed = list.length - ok;
  }
}
report.finishedAt = new Date().toISOString();
report.passed = passed; report.failed = failed;
report.checks = checksFlat;
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
console.log(`\n${failed === 0 ? '✓' : '✗'} bgmLoadingFixQa 통과 ${passed} / 실패 ${failed}`);
console.log(`written: ${OUT}`);
if (failed > 0) process.exit(1);
