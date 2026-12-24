/**
 * CMD-20261224-006 — Beta 6.2.4 통합 후보(후보 B + BGM P0+P1) 통합 검증 Playwright QA.
 *
 * 실행
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/bgmIntegrationCmd006Qa.mjs --dir dist \
 *        --out docs/data/bgm-integration-cmd006/integration.json [--only p0,p1,p2]
 *
 * 섹션
 *   P0-B 700ms 취소 유예 경계를 실제 브라우저에서 재현: 서버가 title.mp3·mirror.mp3 응답을 붙잡은 상태에서
 *        보스 진입(재생 대상 mirror) 뒤 '타이틀로'로 title을 재선택하는 간격을 in-page 타이머 기록으로 측정.
 *        (a) 699ms 이하: 같은 곡 재선택 → 진행 중 다운로드 재사용(취소 0 · 재다운로드 0 · 재생 1회)
 *        (b) 701ms 이상: 유예 만료로 이전 요청 취소 → 새 다운로드 시작(요청 2회 중 1차 취소 · 재생 1회)
 *   P1    후보 B + P0+P1 통합 8항목 중 이 스크립트가 직접 확인하는 항목
 *         P1-1 콜드 로딩 불필요 BGM·보스 청크 요청 0
 *         P1-2 보스 코드 사전 로딩만으로 음악 변경 0
 *         P1-3 전투 진입 청크 로딩 중 취소 → 타이틀 음악 정상 복귀
 *         P1-4 진입 청크 실패 → 다시 시도(?retry=1) 후 해당 보스 BGM 정상 재생
 *         P1-5 빠른 보스 변경 → 마지막 보스 음악만 정상 재생
 *         P1-8 public/audio/* SHA-256 불변(특히 mirror.mp3 dac87311…)
 *         (P1-6 미러→타이틀→미러 재입장 무음 0은 scripts/bgmLoadingFixQa.mjs S1을 이 dist에 실행)
 *         (P1-7 로컬 기록·Web Locks는 npm test records/recordsWebLocks + scripts/webLocksRecordsQa.mjs 실행)
 *   P2   보스 연속 왕복 25회: 오디오 타이머 누적·AudioBufferSourceNode/gain 정리·디코드 버퍼 GC·
 *        힙 추이·음소거 토글·탭 숨김/복귀 상태.
 *
 * 페이지 주입 계측만 사용한다(게임/오디오 코드 변경 0).
 *   window.setTimeout/clearTimeout(유예 700·페이드 800/1050ms) · fetch(mp3) · Response.arrayBuffer URL 태그 ·
 *   decodeAudioData(디코드 수·FinalizationRegistry) · createBufferSource/start/stop(loop·버퍼>5s = BGM) ·
 *   createGain/createOscillator/createBiquadFilter + AudioNode.connect/disconnect(노드 정리) ·
 *   CDP Runtime.getHeapUsage/HeapProfiler.collectGarbage.
 */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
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
const OUT = path.resolve(REPO_ROOT, args.out ?? path.join('docs', 'data', 'bgm-integration-cmd006', 'integration.json'));
const ONLY = args.only ? String(args.only).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean) : ['p0', 'p1', 'p2'];
if (!fs.existsSync(path.join(DIR, 'index.html'))) throw new Error(`dist not found: ${DIR}`);

// ───────────────────────────── 정적 서버(+ mp3 응답 hold) ─────────────────────────────
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.json': 'application/json', '.ico': 'image/x-icon' };
/** P0-B 경계 재현용: 지정한 mp3 파일 응답을 releaseFile()까지 붙잡는다. release 후 도착 요청은 즉시 응답. */
const holds = new Map();
function holdFile(file) {
  let resolve;
  const promise = new Promise((r) => { resolve = r; });
  holds.set(file, { promise, resolve, hits: 0, released: false });
}
function releaseFile(file) {
  const h = holds.get(file);
  if (!h) return;
  h.released = true;
  h.resolve();
}
function releaseAll() {
  for (const f of [...holds.keys()]) releaseFile(f);
  holds.clear();
}
const server = http.createServer(async (req, res) => {
  try {
    let urlPath = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    if (urlPath.startsWith('/BBS/')) urlPath = urlPath.slice('/BBS/'.length);
    else if (urlPath === '/BBS') urlPath = '';
    if (urlPath === '' || urlPath === '/') urlPath = 'index.html';
    const filePath = path.normalize(path.join(DIR, urlPath));
    if (!filePath.startsWith(DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('not found');
      return;
    }
    const ext = path.extname(filePath);
    if (ext === '.mp3') {
      const h = holds.get(path.basename(filePath));
      if (h) {
        h.hits += 1;
        await h.promise;
        if (res.destroyed || res.writableEnded || req.destroyed) return;
      }
    }
    const compressible = ['.html', '.js', '.css', '.svg', '.json'].includes(ext);
    const useGzip = compressible && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
    const raw = useGzip ? zlib.gzipSync(fs.readFileSync(filePath)) : null;
    const bytes = raw ? raw.length : fs.statSync(filePath).size;
    res.writeHead(200, {
      'Content-Type': MIME[ext] ?? 'application/octet-stream',
      'Content-Length': bytes,
      'Cache-Control': /^assets\//.test(urlPath) ? 'public, max-age=600' : 'no-cache',
      ...(useGzip ? { 'Content-Encoding': 'gzip' } : {}),
    });
    if (raw) res.end(raw);
    else fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    try { res.writeHead(500); res.end(String(err)); } catch { /* noop */ }
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const SITE_URL = `http://127.0.0.1:${server.address().port}/BBS/`;

// ───────────────────────────── 환경 ─────────────────────────────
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
  const now = () => Math.round(performance.now() * 10) / 10;
  const qa = window.__intQa = {
    fetches: [], decodes: [], starts: [], stops: [], timerRecs: [], nodes: [],
    marks: {}, plan: null, decodedTotal: 0, finalized: 0, peakPending: 0,
  };
  const abUrl = new WeakMap();
  const bufUrl = new WeakMap();
  const pendingTimers = new Map();
  const origSetTimeout = window.setTimeout.bind(window);
  const origClearTimeout = window.clearTimeout.bind(window);
  let registry = null;
  try { registry = new FinalizationRegistry(() => { qa.finalized += 1; }); } catch { registry = null; }

  // 타이머 계측: 유예 700ms · 페이드 정리 800/1050ms
  window.setTimeout = function wrappedSetTimeout(fn, delay, ...rest) {
    const d = typeof delay === 'number' && Number.isFinite(delay) ? delay : 0;
    const tracked = d === 700 || d === 800 || d === 1050;
    if (!tracked) return origSetTimeout(fn, delay, ...rest);
    const rec = { id: 0, delay: d, t: now(), cleared: false, clearedT: null, fired: false, firedT: null };
    const wrapped = () => {
      pendingTimers.delete(rec.id);
      rec.fired = true;
      rec.firedT = now();
      if (typeof fn === 'function') fn.apply(this, rest);
    };
    const id = origSetTimeout(wrapped, delay, ...rest);
    rec.id = id;
    pendingTimers.set(id, rec);
    qa.timerRecs.push(rec);
    if (pendingTimers.size > qa.peakPending) qa.peakPending = pendingTimers.size;
    if (d === 700 && qa.plan && !qa.plan.used) {
      const plan = qa.plan;
      plan.used = true;
      plan.scheduledAt = rec.t;
      const tryClick = (left) => {
        const btn = Array.from(document.querySelectorAll('button'))
          .find((b) => { const t = (b.textContent || '').trim(); return t === '타이틀로' || t === '취소하고 타이틀로'; });
        if (btn) { plan.clickedAt = now(); plan.clickedText = (btn.textContent || '').trim(); btn.click(); return; }
        if (left > 0) origSetTimeout(() => tryClick(left - 1), 15);
      };
      origSetTimeout(() => tryClick(10), plan.delay);
    }
    return id;
  };
  window.clearTimeout = function wrappedClearTimeout(id) {
    const rec = pendingTimers.get(id);
    if (rec) { rec.cleared = true; rec.clearedT = now(); pendingTimers.delete(id); }
    return origClearTimeout(id);
  };

  // Response.arrayBuffer → ArrayBuffer에 요청 URL 태그 + 본문 수신/중단 결과 기록(AbortController는 본문 스트림을 중단한다)
  try {
    const origAB = Response.prototype.arrayBuffer;
    Response.prototype.arrayBuffer = function wrappedArrayBuffer(...a) {
      const url = this && typeof this.url === 'string' ? this.url : null;
      let rec = null;
      if (url && /\.mp3(\?|$)/.test(url)) {
        for (let i = qa.fetches.length - 1; i >= 0; i -= 1) {
          const f = qa.fetches[i];
          if (f.ab == null && (f.url === url || f.url.endsWith(url) || url.endsWith(f.url))) { rec = f; break; }
        }
      }
      return origAB.apply(this, a).then((ab) => {
        try { if (url && ab) abUrl.set(ab, url); if (rec) rec.ab = 'ok'; } catch { /* noop */ }
        return ab;
      }, (e) => {
        try { if (rec) { rec.ab = 'error'; rec.abError = String((e && (e.name || e.message)) || e); rec.abErrorAt = now(); } } catch { /* noop */ }
        throw e;
      });
    };
  } catch { /* noop */ }

  // fetch(mp3) 계측
  try {
    const origFetch = window.fetch;
    window.fetch = function wrappedFetch(input, init) {
      const url = typeof input === 'string' ? input : (input && typeof input.url === 'string' ? input.url : String(input));
      let rec = null;
      if (/\.mp3(\?|$)/.test(url)) {
        rec = { url, file: url.split('/').pop().split('?')[0], t: now(), status: null, ok: null, responseAt: null, error: null, errorAt: null, ab: null, abError: null, abErrorAt: null };
        qa.fetches.push(rec);
      }
      const p = origFetch.apply(this, arguments);
      if (rec) {
        p.then((res) => { rec.status = res.status; rec.ok = res.ok; rec.responseAt = now(); },
          (e) => { rec.error = String((e && (e.name || e.message)) || e); rec.errorAt = now(); });
      }
      return p;
    };
  } catch { /* noop */ }

  const Bctx = window.BaseAudioContext && window.BaseAudioContext.prototype;
  if (Bctx && typeof Bctx.decodeAudioData === 'function' && !Bctx.__intQaDecode) {
    Bctx.__intQaDecode = true;
    const origDecode = Bctx.decodeAudioData;
    Bctx.decodeAudioData = function wrappedDecode(...a) {
      const data = a[0];
      const url = data ? (abUrl.get(data) ?? null) : null;
      const rec = { t: now(), url, file: url ? url.split('/').pop().split('?')[0] : null, ok: null, durMs: null, duration: null };
      qa.decodes.push(rec);
      const t0 = performance.now();
      const p = origDecode.apply(this, a);
      p.then((buf) => {
        rec.ok = true;
        rec.durMs = Math.round(performance.now() - t0);
        rec.duration = buf && typeof buf.duration === 'number' ? Math.round(buf.duration * 100) / 100 : null;
        qa.decodedTotal += 1;
        try {
          if (buf) {
            bufUrl.set(buf, url);
            if (registry) registry.register(buf, url || 'buf');
          }
        } catch { /* noop */ }
      }, (e) => { rec.ok = false; rec.err = String(e); });
      return p;
    };
  }

  const makeRec = (kind) => {
    const rec = { kind, connects: 0, disconnects: 0, started: false, stopped: false, isMusic: false, loop: false, url: null, duration: null, startT: null, stopT: null };
    qa.nodes.push(rec);
    return rec;
  };
  if (Bctx && typeof Bctx.createGain === 'function' && !Bctx.__intQaNodes) {
    Bctx.__intQaNodes = true;
    const wrap = (name, kind, after) => {
      const orig = Bctx[name];
      Bctx[name] = function wrappedCreate(...a) {
        const node = orig.apply(this, a);
        const rec = makeRec(kind);
        try { node.__intQaRec = rec; if (after) after(node, rec); } catch { /* noop */ }
        return node;
      };
    };
    wrap('createGain', 'gain');
    wrap('createBiquadFilter', 'biquad');
    wrap('createOscillator', 'oscillator');
    wrap('createBufferSource', 'bufferSource', (node, rec) => {
      const oStart = node.start.bind(node);
      node.start = (...sa) => {
        rec.started = true;
        rec.startT = now();
        try {
          rec.loop = !!node.loop;
          const buf = node.buffer;
          rec.isMusic = !!node.loop && !!buf && typeof buf.duration === 'number' && buf.duration > 5;
          rec.url = buf ? (bufUrl.get(buf) ?? null) : null;
          rec.duration = buf && typeof buf.duration === 'number' ? Math.round(buf.duration * 100) / 100 : null;
        } catch { /* noop */ }
        if (rec.isMusic) qa.starts.push({ t: rec.startT, url: rec.url, file: rec.url ? rec.url.split('/').pop().split('?')[0] : null, loop: rec.loop, duration: rec.duration });
        return oStart(...sa);
      };
      const oStop = node.stop.bind(node);
      node.stop = (...sa) => {
        rec.stopped = true;
        rec.stopT = now();
        if (rec.isMusic) qa.stops.push({ t: rec.stopT, url: rec.url, file: rec.url ? rec.url.split('/').pop().split('?')[0] : null });
        return oStop(...sa);
      };
    });
  }
  const AudioNodeProto = window.AudioNode && window.AudioNode.prototype;
  if (AudioNodeProto && !AudioNodeProto.__intQaConn) {
    AudioNodeProto.__intQaConn = true;
    const oConn = AudioNodeProto.connect;
    const oDisc = AudioNodeProto.disconnect;
    AudioNodeProto.connect = function wrappedConnect(...a) {
      try { if (this.__intQaRec) this.__intQaRec.connects += 1; } catch { /* noop */ }
      return oConn.apply(this, a);
    };
    AudioNodeProto.disconnect = function wrappedDisconnect(...a) {
      try { if (this.__intQaRec) this.__intQaRec.disconnects += 1; } catch { /* noop */ }
      return oDisc.apply(this, a);
    };
  }

  window.__intQaSummary = () => {
    const music = qa.nodes.filter((n) => n.kind === 'bufferSource' && n.isMusic);
    const activeNodes = qa.nodes.filter((n) => n.connects > 0 && n.disconnects === 0);
    const created = {};
    for (const n of qa.nodes) created[n.kind] = (created[n.kind] ?? 0) + 1;
    const activeByKind = {};
    for (const n of activeNodes) activeByKind[n.kind] = (activeByKind[n.kind] ?? 0) + 1;
    return {
      fetches: qa.fetches.map((f) => ({ ...f })),
      decodes: qa.decodes.map((d) => ({ ...d })),
      starts: qa.starts.map((s) => ({ ...s })),
      stops: qa.stops.map((s) => ({ ...s })),
      timerRecs: qa.timerRecs.map((r) => ({ ...r })),
      pendingTimers: Array.from(pendingTimers.values()).map((r) => ({ delay: r.delay, t: r.t })),
      peakPending: qa.peakPending,
      nodes: {
        created,
        activeCount: activeNodes.length,
        activeByKind,
        musicTotal: music.length,
        musicStarted: music.filter((n) => n.started).length,
        musicStopped: music.filter((n) => n.stopped).length,
        musicDisconnected: music.filter((n) => n.disconnects > 0).length,
        musicActive: music.filter((n) => n.started && !n.stopped).length,
        musicActiveDisconnected: music.filter((n) => n.started && !n.stopped && n.disconnects > 0).length,
        musicStoppedNotDisconnected: music.filter((n) => n.stopped && n.disconnects === 0).length,
      },
      buffers: { decodedTotal: qa.decodedTotal, finalized: qa.finalized },
      plan: qa.plan ? { ...qa.plan } : null,
      marks: { ...qa.marks },
      audio: {
        state: window.__clockTowerAudio?.state?.() ?? null,
        bgm: window.__clockTowerAudio?.bgm?.() ?? null,
        settings: window.__clockTowerAudio?.settings?.() ?? null,
      },
    };
  };

  const scan = () => {
    if (qa.marks.titleInteractiveMs == null && document.body) {
      const hit = Array.from(document.querySelectorAll('button')).some((b) => /보스전 도전/.test(b.textContent || '') && b.getClientRects().length);
      if (hit) qa.marks.titleInteractiveMs = Math.round(performance.now());
    }
    requestAnimationFrame(scan);
  };
  requestAnimationFrame(scan);
}

// ───────────────────────────── 공통 유틸 ─────────────────────────────
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fileOf = (u) => (u ? String(u).split('/').pop().split('?')[0] : null);
const BOSS_CHUNK_RES = { chrono: /\/BossBattle-/, gearknight: /\/GearKnightBattle-/, void: /\/VoidBattle-/, mirror: /\/MirrorBattle-/ };
function bossCounts(urls) {
  const out = { chrono: 0, gearknight: 0, void: 0, mirror: 0 };
  for (const p of urls) for (const [b, re] of Object.entries(BOSS_CHUNK_RES)) if (re.test(p)) out[b] += 1;
  return out;
}
function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

const checks = [];
let scenarioCurrent = '';
function check(name, ok, detail) {
  const rec = { scenario: scenarioCurrent, name, ok: !!ok, ...(detail === undefined ? {} : { detail }) };
  checks.push(rec);
  console.log(`${ok ? '✓' : '✗'} [${scenarioCurrent}] ${name}${ok || detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 500)}`}`);
}

async function makePage(browser, { env = 'desktop', preset, route, init } = {}) {
  const cfg = ENVS[env];
  const context = await browser.newContext(cfg.context);
  const page = await context.newPage();
  const state = { requests: [], jsRequests: [], mp3Requests: [], dbRequests: [], failed: [], responses: [], consoleErrors: [], pageErrors: [] };
  page.on('console', (m) => { if (m.type() === 'error') state.consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => state.pageErrors.push(String(e)));
  page.on('request', (req) => {
    const u = req.url();
    state.requests.push(u);
    if (/\.mp3(\?|$)/.test(u)) state.mp3Requests.push(u);
    if (/\/assets\/[^/]+\.js(\?|$)/.test(u)) state.jsRequests.push(u);
    if (/\/rest\/v1\/|supabase\.co|mzuqlnajrxugutqdvnoi/.test(u)) state.dbRequests.push(`${req.method()} ${u}`);
  });
  page.on('response', (res) => {
    const u = res.url();
    if (/\/assets\/[^/]+\.js(\?|$)/.test(u)) state.responses.push({ url: u, status: res.status() });
  });
  page.on('requestfailed', (req) => {
    const u = req.url();
    if (/\.mp3(\?|$)/.test(u) || /\/assets\/[^/]+\.js(\?|$)/.test(u)) state.failed.push({ url: u, error: req.failure()?.errorText ?? null });
  });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  try { await cdp.send('HeapProfiler.enable'); } catch { /* noop */ }
  try { await cdp.send('Runtime.enable'); } catch { /* noop */ }
  if (cfg.cpuRate > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cfg.cpuRate });
  if (cfg.network) await cdp.send('Network.emulateNetworkConditions', cfg.network);
  await page.addInitScript(pageInstrumentation);
  if (preset) await page.addInitScript((p) => { try { window.localStorage.setItem('clocktower.audio.v2', JSON.stringify(p)); } catch { /* noop */ } }, preset);
  if (init) await page.addInitScript(init);
  if (route) await route(page, context, state);
  return { context, page, state, cdp };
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

async function summary(page) {
  return page.evaluate(() => window.__intQaSummary());
}

async function waitStartCount(page, file, minCount, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const n = await page.evaluate((f) => (window.__intQa?.starts ?? []).filter((s) => s.file === f || (s.url && String(s.url).split('/').pop().split('?')[0] === f)).length, file);
    if (n >= minCount) return n;
    await sleep(120);
  }
  return null;
}

const startsOf = (tel, file) => tel.starts.filter((s) => s.file === file);
const fetchesOf = (tel, file) => tel.fetches.filter((f) => f.file === file);

// ───────────────────────────── P0-B: 699/701ms 경계 (실제 브라우저) ─────────────────────────────
async function boundaryAttempt(browser, mode, planDelay) {
  holdFile('title.mp3');
  holdFile('mirror.mp3');
  const { context, page, state } = await makePage(browser, { env: 'desktop' });
  const attempt = { mode, planDelay, gap: null, valid: false, checks: [], evidence: null, state: null };
  try {
    await gotoTitle(page);
    await openBoss(page, '미러'); // 첫 클릭으로 AudioContext 해금 → title.mp3 로딩 시작(hold) + 미러 청크 사전 로딩
    await sleep(800);
    await page.evaluate((delay) => {
      window.__intQa.plan = { delay, used: false, scheduledAt: null, clickedAt: null, clickedText: null };
    }, planDelay);
    await page.getByRole('button', { name: /보스전 도전/ }).first().click(); // screen=mirror → setBgm('mirror') → title 취소 유예 700ms 예약
    await page.waitForFunction(() => { const p = window.__intQa?.plan; return p && p.used && p.clickedAt != null; }, null, { timeout: 6000 });
    await sleep(80); // React effect(setBgm('title')) 반영
    const mid = await summary(page);
    const rec700 = mid.timerRecs.filter((r) => r.delay === 700).sort((a, b) => a.t - b.t);
    const first = rec700[0] ?? null;
    if (first && mode === '699') {
      if (first.cleared && typeof first.clearedT === 'number') attempt.gap = Math.round((first.clearedT - first.t) * 10) / 10;
    } else if (first && mode === '701') {
      const second = rec700[1] ?? null;
      if (!first.cleared && second) attempt.gap = Math.round((second.t - first.t) * 10) / 10;
    }
    attempt.timer700 = rec700;
    attempt.plan = mid.plan;

    // title 응답을 풀어 타이틀 BGM 재생을 확인하고, 미러 유예 만료·취소까지 기다린다.
    releaseFile('title.mp3');
    await waitStartCount(page, 'title.mp3', 1, 25000);
    await sleep(1200); // 미러 취소 유예(700ms) + 페이드 정리(1050ms)
    releaseFile('mirror.mp3');
    await sleep(250);
    const tel = await summary(page);
    attempt.evidence = tel;
    attempt.state = { consoleErrors: state.consoleErrors.slice(), pageErrors: state.pageErrors.slice(), dbRequests: state.dbRequests.slice(), failed: state.failed.slice(), mp3Requests: state.mp3Requests.slice(), jsRequests: state.jsRequests.slice(), responses: state.responses.slice() };

    const titleFetches = fetchesOf(tel, 'title.mp3');
    const mirrorFetches = fetchesOf(tel, 'mirror.mp3');
    const titleStarts = startsOf(tel, 'title.mp3');
    const mirrorStarts = startsOf(tel, 'mirror.mp3');
    const pending = tel.pendingTimers.length;
    const errs = expectedNetFreeConsole(state);

    if (mode === '699') {
      attempt.valid = attempt.gap != null && attempt.gap <= 699 && attempt.gap >= 300;
      attempt.checks = [
        ['경계 측정: 재선택 간격 ≤ 699ms', attempt.valid, { gapMs: attempt.gap, planDelay }],
        ['유예 안 재선택 → title 취소 0(clearTimeout으로 예약 거둠)', titleFetches.length === 1 && !titleFetches[0].error && titleFetches[0].ab === 'ok' && mirrorFetches.length === 1 && (!!mirrorFetches[0].error || mirrorFetches[0].ab === 'error'), { title: titleFetches.map((f) => ({ ok: f.ok, error: f.error, ab: f.ab })), mirror: mirrorFetches.map((f) => ({ ok: f.ok, error: f.error, ab: f.ab, abError: f.abError })) }],
        ['진행 중 다운로드 재사용: title 요청 1회·디코드 1회·재생 1회', titleFetches.length === 1 && tel.decodes.filter((d) => d.file === 'title.mp3').length === 1 && titleStarts.length === 1, { fetches: titleFetches.length, decodes: tel.decodes.filter((d) => d.file === 'title.mp3').length, starts: titleStarts.length }],
        ['더 이상 원하지 않는 mirror만 유예 뒤 취소·디코드/재생 0', mirrorFetches.length === 1 && (!!mirrorFetches[0].error || mirrorFetches[0].ab === 'error') && tel.decodes.filter((d) => d.file === 'mirror.mp3').length === 0 && mirrorStarts.length === 0, { mirror: mirrorFetches.map((f) => ({ error: f.error, errorAt: f.errorAt, ab: f.ab, abError: f.abError })), mirrorDecodes: tel.decodes.filter((d) => d.file === 'mirror.mp3').length, mirrorStarts: mirrorStarts.length }],
        ['최종 desired = title · BGM 재생 중 · 오디오 타이머 잔여 0', tel.audio.bgm === 'title' && tel.audio.state === 'running' && pending === 0, { bgm: tel.audio.bgm, state: tel.audio.state, pendingTimers: tel.pendingTimers }],
        ['콘솔/페이지 오류 0 · DB 요청 0', errs.length === 0 && state.pageErrors.length === 0 && state.dbRequests.length === 0, { consoleErrors: state.consoleErrors, pageErrors: state.pageErrors, db: state.dbRequests.length }],
      ];
    } else {
      attempt.valid = attempt.gap != null && attempt.gap >= 701 && attempt.gap <= 950;
      const f1 = titleFetches[0] ?? null;
      const f2 = titleFetches[1] ?? null;
      const abortedBeforeNew = !!(f1 && f1.error && f2 && f1.errorAt != null && f2.t - f1.errorAt >= -5);
      attempt.checks = [
        ['경계 측정: 재선택 간격 ≥ 701ms', attempt.valid, { gapMs: attempt.gap, planDelay }],
        ['유예 만료 → 이전 title 요청 취소(1차 error) 후 새 다운로드 시작(요청 2회)', titleFetches.length === 2 && !!f1?.error && !!f2 && !f2.error && f2.ab === 'ok' && abortedBeforeNew, { title: titleFetches.map((f) => ({ ok: f.ok, error: f.error, ab: f.ab, t: f.t, errorAt: f.errorAt })) }],
        ['새 다운로드로 title 정확히 1회 재생(이전 취소 요청 재생 0)', titleStarts.length === 1, { titleStarts: titleStarts.length, allStarts: tel.starts.map((s) => s.file) }],
        ['mirror 취소·디코드/재생 0 · desired = title · 오디오 타이머 잔여 0', mirrorFetches.length === 1 && (!!mirrorFetches[0].error || mirrorFetches[0].ab === 'error') && tel.decodes.filter((d) => d.file === 'mirror.mp3').length === 0 && mirrorStarts.length === 0 && tel.audio.bgm === 'title' && pending === 0, { mirror: mirrorFetches.map((f) => ({ error: f.error, ab: f.ab })), mirrorStarts: mirrorStarts.length, bgm: tel.audio.bgm, pendingTimers: tel.pendingTimers }],
        ['콘솔/페이지 오류 0 · DB 요청 0', errs.length === 0 && state.pageErrors.length === 0 && state.dbRequests.length === 0, { consoleErrors: state.consoleErrors, pageErrors: state.pageErrors, db: state.dbRequests.length }],
      ];
    }
    return attempt;
  } finally {
    releaseAll();
    await context.close().catch(() => {});
  }
}

function expectedNetFreeConsole(state) {
  // 의도적으로 취소한 fetch가 콘솔 오류를 남기지 않는지까지 확인한다(허용 목록 없음).
  return state.consoleErrors.slice();
}

async function runP0Boundary(browser, report) {
  scenarioCurrent = 'P0-B';
  const section = { attempts: {}, chosen: {} };
  for (const mode of ['699', '701']) {
    let planDelay = mode === '699' ? 650 : 715;
    const attempts = [];
    let chosen = null;
    for (let i = 0; i < 5; i += 1) {
      const a = await boundaryAttempt(browser, mode, planDelay);
      attempts.push({
        mode: a.mode, planDelay: a.planDelay, gap: a.gap, valid: a.valid,
        timer700: a.timer700, plan: a.plan,
        checks: a.checks, evidence: a.evidence ? {
          fetches: a.evidence.fetches, decodes: a.evidence.decodes, starts: a.evidence.starts, stops: a.evidence.stops,
          timerRecs: a.evidence.timerRecs, pendingTimers: a.evidence.pendingTimers, audio: a.evidence.audio,
        } : null, state: a.state,
      });
      if (a.valid) { chosen = a; break; }
      if (a.gap == null) planDelay += 25;
      else if (mode === '699') planDelay += a.gap <= 699 ? Math.round(692 - a.gap) : Math.round(688 - a.gap);
      else planDelay += a.gap < 701 ? Math.round(712 - a.gap) : Math.round(870 - a.gap);
      planDelay = Math.max(40, Math.min(2500, planDelay));
    }
    const last = chosen ?? (attempts.length ? attempts[attempts.length - 1] : null);
    section.attempts[mode] = attempts.map(({ checks: _c, evidence: _e, state: _s, ...rest }) => rest);
    if (!last) {
      check(`P0-B ${mode}ms 경계 시도 실행`, false, { attempts: section.attempts[mode] });
      continue;
    }
    if (!chosen) check(`P0-B ${mode}ms 경계 대역 도달(최대 5회 보정)`, false, { attempts: section.attempts[mode] });
    else check(`P0-B ${mode}ms 경계 대역 도달: 측정 간격 ${chosen.gap}ms`, true, { gapMs: chosen.gap, planDelay: chosen.planDelay });
    section.chosen[mode] = { gap: last.gap, planDelay: last.planDelay, valid: last.valid };
    for (const [name, ok, detail] of last.checks ?? []) check(`[${mode}ms] ${name}`, ok, detail);
    if (last.evidence) {
      const tel = last.evidence;
      report.p0Boundary = report.p0Boundary ?? {};
      report.p0Boundary[mode] = {
        gapMs: last.gap, planDelay: last.planDelay,
        titleFetches: fetchesOf(tel, 'title.mp3').map((f) => ({ t: f.t, ok: f.ok, error: f.error, errorAt: f.errorAt, responseAt: f.responseAt })),
        mirrorFetches: fetchesOf(tel, 'mirror.mp3').map((f) => ({ t: f.t, ok: f.ok, error: f.error, errorAt: f.errorAt })),
        starts: tel.starts.map((s) => ({ t: s.t, file: s.file })),
        decodeCount: tel.decodes.length,
        timer700: last.timer700,
        state: last.state,
      };
    }
  }
  return section;
}

// ───────────────────────────── P1 ─────────────────────────────
async function runP1Cold(browser) {
  scenarioCurrent = 'P1-1';
  const { context, page, state } = await makePage(browser, { env: 'desktop' });
  try {
    await gotoTitle(page);
    await page.waitForFunction(() => window.__intQa?.marks?.titleInteractiveMs != null, null, { timeout: 30000 });
    const jsAtInteractive = state.jsRequests.slice();
    const chunksAtInteractive = bossCounts(jsAtInteractive);
    await sleep(1800); // 유휴+200ms 사전 로딩 완료 대기
    const tel = await summary(page);
    const chunksAfter = bossCounts(state.jsRequests);
    const resEntries = await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name));
    check('조작 가능 시점까지 보스 청크 요청 0', Object.values(chunksAtInteractive).every((v) => v === 0), { jsAtInteractive });
    check('사전 로딩은 기본 선택 보스(크로노) 1종만 — 불필요한 보스 청크 0', chunksAfter.chrono === 1 && chunksAfter.gearknight === 0 && chunksAfter.void === 0 && chunksAfter.mirror === 0, chunksAfter);
    check('콜드 로딩 BGM(mp3) 요청 0 · 사전 로딩만으로 BGM 재생 0', state.mp3Requests.length === 0 && tel.starts.length === 0 && tel.fetches.length === 0 && tel.audio.state === 'none', { mp3Requests: state.mp3Requests, starts: tel.starts.length, fetches: tel.fetches.length, audio: tel.audio });
    check('오디오 리소스(mp3) 로드 0', !resEntries.some((n) => /\.mp3(\?|$)/.test(n)), resEntries.filter((n) => /\.mp3/.test(n)));
    check('콘솔/페이지 오류 0 · DB 요청 0 · 실패 요청 0', state.consoleErrors.length === 0 && state.pageErrors.length === 0 && state.dbRequests.length === 0 && state.failed.length === 0, { console: state.consoleErrors, page: state.pageErrors, db: state.dbRequests, failed: state.failed });
    return { chunksAtInteractive, chunksAfter, audio: tel.audio, mp3Requests: state.mp3Requests, jsRequests: state.jsRequests };
  } finally { await context.close().catch(() => {}); }
}

async function runP1PreloadNoMusic(browser) {
  scenarioCurrent = 'P1-2';
  const { context, page, state } = await makePage(browser, { env: 'desktop' });
  try {
    await gotoTitle(page);
    await sleep(1000);
    await openBoss(page, '미러'); // 첫 클릭(보스 변경)으로 AudioContext 해금 → title.mp3 재생 시작
    const titleStarted = await waitStartCount(page, 'title.mp3', 1, 20000);
    await sleep(1200); // 미러 청크 사전 로딩 완료
    const mid = await summary(page);
    const chunksAfterMirror = bossCounts(state.jsRequests);
    const mp3AfterMirror = state.mp3Requests.slice();
    check('선택 보스(미러) 청크 사전 로딩 완료', chunksAfterMirror.mirror === 1 && chunksAfterMirror.void === 0 && chunksAfterMirror.gearknight === 0, chunksAfterMirror);
    check('미러 코드 사전 로딩만으로 음악 변경 0(mirror.mp3 요청 0 · desired=title · title 1회 재생 유지)', mp3AfterMirror.every((u) => fileOf(u) === 'title.mp3') && mid.audio.bgm === 'title' && startsOf(mid, 'title.mp3').length === 1 && startsOf(mid, 'mirror.mp3').length === 0 && !!titleStarted, { mp3AfterMirror, bgm: mid.audio.bgm, starts: mid.starts.map((s) => s.file) });
    await openBoss(page, '보이드'); // 보이드 선택 → 보이드 청크 사전 로딩
    await sleep(1200);
    const end = await summary(page);
    const chunksEnd = bossCounts(state.jsRequests);
    check('보이드 선택·사전 로딩 뒤에도 void.mp3 요청 0 · 음악은 title 유지', chunksEnd.void === 1 && state.mp3Requests.every((u) => fileOf(u) === 'title.mp3') && end.audio.bgm === 'title' && startsOf(end, 'title.mp3').length === 1 && startsOf(end, 'void.mp3').length === 0, { chunksEnd, mp3: state.mp3Requests, bgm: end.audio.bgm, starts: end.starts.map((s) => s.file) });
    check('콘솔/페이지 오류 0 · DB 요청 0', state.consoleErrors.length === 0 && state.pageErrors.length === 0 && state.dbRequests.length === 0, { console: state.consoleErrors, page: state.pageErrors, db: state.dbRequests });
    return { chunksAfterMirror, chunksEnd, mp3Requests: state.mp3Requests, starts: end.starts.map((s) => s.file), bgm: end.audio.bgm };
  } finally { await context.close().catch(() => {}); }
}

async function runP1EntryCancel(browser) {
  scenarioCurrent = 'P1-3';
  const { context, page, state } = await makePage(browser, { env: 'mobile-4x-fast3g' });
  try {
    await gotoTitle(page);
    await openBoss(page, '미러'); // 클릭으로 AudioContext 해금 → title.mp3 로딩 시작(느린 망)
    const tEntryClick = await page.evaluate(() => performance.now());
    await page.getByRole('button', { name: /보스전 도전/ }).first().click();
    const cancelBtn = page.getByRole('button', { name: '취소하고 타이틀로' });
    let pathTaken = null;
    try {
      await cancelBtn.waitFor({ state: 'visible', timeout: 4000 });
      pathTaken = 'loading-cancel';
      await cancelBtn.click();
    } catch {
      await page.locator('h1', { hasText: '거울의 수호자 미러' }).first().waitFor({ state: 'visible', timeout: 15000 });
      pathTaken = 'intro-title-return';
      await page.evaluate(() => { const b = Array.from(document.querySelectorAll('button')).find((x) => (x.textContent || '').trim() === '타이틀로'); if (b) b.click(); });
    }
    await page.getByRole('button', { name: /보스전 도전/ }).first().waitFor({ state: 'visible', timeout: 30000 });
    const tBackTitle = await page.evaluate(() => performance.now());
    const titleHit = await waitStartCount(page, 'title.mp3', 1, 45000);
    await sleep(1500); // 미러 취소 유예·늦은 재생 방지 확인
    const tel = await summary(page);
    const titleFetches = fetchesOf(tel, 'title.mp3');
    const mirrorFetches = fetchesOf(tel, 'mirror.mp3');
    const titleStarts = startsOf(tel, 'title.mp3');
    const mirrorStarts = startsOf(tel, 'mirror.mp3');
    check('전투 진입 청크 로딩 중 취소 경로 실행(로딩 화면 또는 인트로 타이틀 복귀)', pathTaken != null, { pathTaken, tEntryClick, tBackTitle });
    check('타이틀 음악 정상 복귀: 취소 후 title.mp3 재생 1회 · desired=title · running', !!titleHit && titleStarts.length === 1 && tel.audio.bgm === 'title' && tel.audio.state === 'running', { titleHit, titleStarts: titleStarts.length, bgm: tel.audio.bgm, state: tel.audio.state });
    check('떠난 미러 BGM은 디코드/재생 0(유예 뒤 다운로드 중단) · 미러 청크는 백그라운드 완료', mirrorStarts.length === 0 && tel.decodes.filter((d) => d.file === 'mirror.mp3').length === 0 && mirrorFetches.length === 1 && (!!mirrorFetches[0].error || mirrorFetches[0].ab === 'error'), { mirrorStarts: mirrorStarts.length, mirrorDecodes: tel.decodes.filter((d) => d.file === 'mirror.mp3').length, mirror: mirrorFetches.map((f) => ({ ok: f.ok, error: f.error, ab: f.ab, abError: f.abError, abErrorAt: f.abErrorAt })) });
    check('title.mp3 요청 1회(유예 안 재선택 재사용) 또는 취소 후 재요청 1회 — 최종 정상', titleFetches.length >= 1 && titleFetches.length <= 2 && titleFetches[titleFetches.length - 1].ok === true, titleFetches.map((f) => ({ t: f.t, ok: f.ok, error: f.error })));
    check('오디오 타이머 잔여 0 · 콘솔/페이지 오류 0 · DB 요청 0', tel.pendingTimers.length === 0 && state.consoleErrors.length === 0 && state.pageErrors.length === 0 && state.dbRequests.length === 0, { pendingTimers: tel.pendingTimers, console: state.consoleErrors, page: state.pageErrors, db: state.dbRequests });
    return { pathTaken, tEntryClick, tBackTitle, titleFetches: titleFetches.map((f) => ({ t: f.t, ok: f.ok, error: f.error, ab: f.ab, abError: f.abError })), mirrorFetches: mirrorFetches.map((f) => ({ t: f.t, ok: f.ok, error: f.error, ab: f.ab, abError: f.abError, abErrorAt: f.abErrorAt })), starts: tel.starts.map((s) => ({ t: s.t, file: s.file })), decodes: tel.decodes.map((d) => ({ t: d.t, file: d.file, ok: d.ok })), timerRecs: tel.timerRecs, audio: tel.audio, pendingTimers: tel.pendingTimers, state: { failed: state.failed, mp3Requests: state.mp3Requests, jsRequests: state.jsRequests } };
  } finally { await context.close().catch(() => {}); }
}

async function runP1ChunkFailRetry(browser) {
  scenarioCurrent = 'P1-4';
  let attempts = 0;
  const { context, page, state } = await makePage(browser, {
    env: 'slowNet',
    route: async (pg) => {
      await pg.route(/\/assets\/MirrorBattle-[^/]+\.js(\?.*)?$/, async (route) => {
        attempts += 1;
        if (attempts === 1) await route.abort('failed');
        else await route.continue();
      });
    },
  });
  try {
    await gotoTitle(page);
    await sleep(900); // 기본 크로노 사전 로딩 완료
    await openBoss(page, '미러'); // 선택 직후 사전 로딩(200ms) 전에 진입한다
    await page.getByRole('button', { name: /보스전 도전/ }).first().click();
    await page.getByRole('alert').waitFor({ state: 'visible', timeout: 20000 });
    const errInfo = await page.evaluate(() => {
      const el = document.querySelector('[role="alert"]');
      const text = el?.textContent ?? '';
      return {
        text: text.slice(0, 120),
        hasRetry: Array.from(document.querySelectorAll('button')).some((b) => (b.textContent || '').trim() === '다시 시도'),
      };
    });
    check('진입 청크 실패 시 오류 화면·다시 시도 버튼 표시(흰 화면 아님)', errInfo.text.includes('불러오지 못했습니다') && errInfo.hasRetry, { errInfo, attempts });
    await page.getByRole('button', { name: '다시 시도' }).click();
    await page.locator('h1', { hasText: '거울의 수호자 미러' }).first().waitFor({ state: 'visible', timeout: 25000 });
    const retryReqs = state.jsRequests.filter((u) => /MirrorBattle/.test(u));
    const retryRes = state.responses.filter((r) => /MirrorBattle/.test(r.url));
    check('다시 시도 → ?retry=1 재요청 성공(200)', attempts === 2 && retryReqs.some((u) => /retry=1/.test(u)) && retryRes.some((r) => /retry=1/.test(r.url) && r.status === 200), { attempts, retryReqs, retryRes });
    await page.getByRole('button', { name: '전투 시작' }).first().click();
    await page.getByRole('button', { name: '전투 시작' }).first().waitFor({ state: 'detached', timeout: 15000 });
    const canvas = await page.evaluate(() => document.querySelectorAll('canvas').length >= 1);
    const hit = await waitStartCount(page, 'mirror.mp3', 1, 30000);
    await sleep(900);
    const tel = await summary(page);
    const allowed = state.consoleErrors.filter((e) => !/Failed to load resource|net::ERR|ERR_FAILED|Failed to fetch dynamically imported module|\[battle-load\] 전투 화면 오류/.test(e));
    check('재시도 성공 후 전투 화면 마운트', canvas, { canvas });
    check('해당 보스(미러) BGM 정상 재생 1회 · mirror.mp3 요청 1회 · desired=mirror', !!hit && startsOf(tel, 'mirror.mp3').length === 1 && fetchesOf(tel, 'mirror.mp3').length === 1 && tel.audio.bgm === 'mirror', { hit, starts: tel.starts.map((s) => s.file), mirrorFetches: fetchesOf(tel, 'mirror.mp3').map((f) => ({ ok: f.ok, error: f.error })), bgm: tel.audio.bgm });
    check('의도된 청크 실패 외 콘솔 오류 0 · 페이지 오류 0 · DB 요청 0 · 오디오 타이머 잔여 0', allowed.length === 0 && state.pageErrors.length === 0 && state.dbRequests.length === 0 && tel.pendingTimers.length === 0, { console: state.consoleErrors, unexpectedConsole: allowed, page: state.pageErrors, db: state.dbRequests, pendingTimers: tel.pendingTimers });
    return { attempts, retryReqs, retryRes, errInfo, starts: tel.starts.map((s) => ({ t: s.t, file: s.file })), mirrorFetches: fetchesOf(tel, 'mirror.mp3').map((f) => ({ t: f.t, ok: f.ok, error: f.error })), consoleErrors: state.consoleErrors };
  } finally { await context.close().catch(() => {}); }
}

async function runP1RapidSelect(browser) {
  scenarioCurrent = 'P1-5';
  const { context, page, state } = await makePage(browser, { env: 'mobile-4x-fast3g' });
  try {
    await gotoTitle(page);
    await sleep(900);
    const selections = await page.evaluate(async (names) => {
      const sleepLocal = (ms) => new Promise((r) => setTimeout(r, ms));
      const waitFor = async (pred, timeout = 12000) => { const t0 = performance.now(); while (performance.now() - t0 < timeout) { const v = pred(); if (v) return v; await sleepLocal(8); } return null; };
      const log = [];
      for (const name of names) {
        const openBtn = await waitFor(() => Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').includes('보스 변경') && b.getClientRects().length));
        openBtn.click();
        const card = await waitFor(() => Array.from(document.querySelectorAll('button')).find((b) => { const h2 = b.querySelector('h2'); return h2 && (h2.textContent || '').includes(name) && b.getClientRects().length; }));
        const t = performance.now();
        card.click();
        log.push({ name, t: Math.round(t) });
        await waitFor(() => Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').includes('보스전 도전') && b.getClientRects().length));
        await sleepLocal(30);
      }
      return log;
    }, ['미러', '보이드']);
    await sleep(1300); // 디바운스(200ms) 뒤 마지막 선택 보이드 1종만 사전 로딩
    const mid = await summary(page);
    const chunksMid = bossCounts(state.jsRequests);
    check('빠른 보스 변경(미러→보이드): 중간 미러 청크 요청 0 · 마지막 보이드 1회', chunksMid.void === 1 && chunksMid.mirror === 0 && chunksMid.gearknight === 0, { chunksMid, selections });
    check('선택 단계에서 음악 변경 0(mirror.mp3·void.mp3 요청 0 · desired=title)', state.mp3Requests.every((u) => fileOf(u) === 'title.mp3') && mid.audio.bgm === 'title' && startsOf(mid, 'mirror.mp3').length === 0 && startsOf(mid, 'void.mp3').length === 0, { mp3: state.mp3Requests, bgm: mid.audio.bgm, starts: mid.starts.map((s) => s.file) });
    await page.getByRole('button', { name: /보스전 도전/ }).first().click();
    await page.locator('h1', { hasText: '공허의 지배자 보이드' }).first().waitFor({ state: 'visible', timeout: 45000 });
    await page.getByRole('button', { name: '전투 시작' }).first().click();
    await page.getByRole('button', { name: '전투 시작' }).first().waitFor({ state: 'detached', timeout: 20000 });
    const hit = await waitStartCount(page, 'void.mp3', 1, 60000);
    await sleep(800);
    const tel = await summary(page);
    check('마지막 보스(보이드) BGM만 정상 재생 1회', !!hit && startsOf(tel, 'void.mp3').length === 1 && startsOf(tel, 'mirror.mp3').length === 0 && startsOf(tel, 'gearknight.mp3').length === 0 && startsOf(tel, 'title.mp3').length === 0, { hit, starts: tel.starts.map((s) => s.file) });
    check('void.mp3 요청 1회 · mirror.mp3 요청 0 · desired=void', fetchesOf(tel, 'void.mp3').length === 1 && fetchesOf(tel, 'mirror.mp3').length === 0 && tel.audio.bgm === 'void', { voidFetches: fetchesOf(tel, 'void.mp3').length, mirrorFetches: fetchesOf(tel, 'mirror.mp3').length, bgm: tel.audio.bgm });
    const allowed = state.consoleErrors.filter((e) => !/Failed to load resource|net::ERR|ERR_ABORTED/.test(e));
    check('콘솔/페이지 오류 0(취소된 이전 곡 요청 제외) · DB 요청 0', allowed.length === 0 && state.pageErrors.length === 0 && state.dbRequests.length === 0, { console: state.consoleErrors, allowed, page: state.pageErrors, db: state.dbRequests });
    return { selections, chunksMid, chunksAfter: bossCounts(state.jsRequests), starts: tel.starts.map((s) => ({ t: s.t, file: s.file })), fetches: tel.fetches.map((f) => ({ file: f.file, ok: f.ok, error: f.error })), audio: tel.audio, consoleErrors: state.consoleErrors };
  } finally { await context.close().catch(() => {}); }
}

function runP1AudioSha(report) {
  scenarioCurrent = 'P1-8';
  const EXPECTED = {
    'title.mp3': '280d1dba31dd433e830372094cb8b717633e318423fcb2c26df9b53e5d31fc06',
    'chrono.mp3': '244c7506dcecbdba246987e489c21ddba729146ab21e52fd2fa3a809e5cb3f0f',
    'gearknight.mp3': '26bad07eebf03fa167e090926fd44a2a2007cecbb3f8c619eab58ca0d1f99bc7',
    'void.mp3': '649d59566076ba9baa84ae062b76b8fcef57004b01a2d36b6d47d47c2969334a',
    'mirror.mp3': 'dac87311560b03761a254b404de26f9a693b3b8f00b171d2614226ecb52d08dd',
  };
  const rows = [];
  for (const [file, expected] of Object.entries(EXPECTED)) {
    const pub = path.join(REPO_ROOT, 'public', 'audio', file);
    const dist = path.join(DIR, 'audio', file);
    const pubSha = fs.existsSync(pub) ? sha256(pub) : null;
    const distSha = fs.existsSync(dist) ? sha256(dist) : null;
    rows.push({ file, expected, publicSha256: pubSha, distSha256: distSha, match: pubSha === expected && distSha === expected, publicBytes: fs.existsSync(pub) ? fs.statSync(pub).size : null });
  }
  const mirror = rows.find((r) => r.file === 'mirror.mp3');
  check('public/audio/* 5트랙 SHA-256 = Beta 6.2.2 기준선 불변(특히 mirror.mp3 dac87311…)', rows.every((r) => r.match), rows);
  check('mirror.mp3 SHA-256 = dac87311560b03761a254b404de26f9a693b3b8f00b171d2614226ecb52d08dd (950,482 bytes)', mirror.publicSha256 === 'dac87311560b03761a254b404de26f9a693b3b8f00b171d2614226ecb52d08dd' && mirror.publicBytes === 950482, mirror);
  report.audioSha256 = rows;
  return rows;
}

// ───────────────────────────── P2 장시간 오디오 상태 ─────────────────────────────
async function runP2LongRun(browser, report) {
  scenarioCurrent = 'P2';
  const CYCLES = 25;
  const { context, page, state, cdp } = await makePage(browser, { env: 'desktop' });
  const out = { cycles: CYCLES, heap: [], cycleTimes: [], muteToggle: null, visibility: null };
  try {
    const collectGc = async () => { try { await cdp.send('HeapProfiler.collectGarbage'); } catch { /* noop */ } };
    const heapOf = async () => {
      await collectGc();
      await sleep(250);
      let cdph = null;
      try { cdph = await cdp.send('Runtime.getHeapUsage'); } catch { /* noop */ }
      const mem = await page.evaluate(() => (performance.memory ? { used: performance.memory.usedJSHeapSize, total: performance.memory.totalJSHeapSize } : null));
      return { cdpUsed: cdph?.usedSize ?? null, cdpTotal: cdph?.totalSize ?? null, perf: mem };
    };
    await gotoTitle(page);
    await openBoss(page, '미러'); // 해금·미러 선택
    await waitStartCount(page, 'title.mp3', 1, 20000);
    await sleep(300);
    out.heap.push({ cycle: 0, ...(await heapOf()) });
    const activeAt = {};
    const snap = async (label) => {
      const tel = await summary(page);
      activeAt[label] = { activeCount: tel.nodes.activeCount, activeByKind: tel.nodes.activeByKind, musicActive: tel.nodes.musicActive, musicStopped: tel.nodes.musicStopped, musicDisconnected: tel.nodes.musicDisconnected };
      return tel;
    };
    for (let i = 1; i <= CYCLES; i += 1) {
      const t0 = Date.now();
      await page.getByRole('button', { name: /보스전 도전/ }).first().click();
      await page.locator('h1', { hasText: '거울의 수호자 미러' }).first().waitFor({ state: 'visible', timeout: 20000 });
      const mHit = await waitStartCount(page, 'mirror.mp3', i, 20000);
      await exitIntroToTitle(page);
      const tHit = await waitStartCount(page, 'title.mp3', i + 1, 20000);
      out.cycleTimes.push({ cycle: i, ms: Date.now() - t0, mirrorHit: !!mHit, titleHit: !!tHit });
      if (i === 5) { await sleep(1250); await snap('cycle5'); out.heap.push({ cycle: 5, ...(await heapOf()) }); }
      if (i === 10) {
        // 음소거 토글(타이틀 재생 중)
        const before = await summary(page);
        await page.getByRole('button', { name: '설정 열기' }).first().click();
        await page.getByRole('button', { name: '전체 소리 끄기' }).click();
        await sleep(350);
        const mutedTel = await summary(page);
        await page.getByRole('button', { name: '전체 소리 켜기' }).click();
        await sleep(350);
        const unmutedTel = await summary(page);
        await page.getByRole('button', { name: '설정 닫기' }).click();
        await sleep(250);
        out.muteToggle = {
          mutedSetting: mutedTel.audio.settings?.muted, unmutedSetting: unmutedTel.audio.settings?.muted,
          mutedBgm: mutedTel.audio.bgm, mutedState: mutedTel.audio.state,
          startsDelta: unmutedTel.starts.length - before.starts.length,
          desiredAfter: unmutedTel.audio.bgm,
        };
        check('음소거 토글: 설정 반영(true→false) · 재생 상태/곡 유지 · 새 재생 시작 0', out.muteToggle.mutedSetting === true && out.muteToggle.unmutedSetting === false && out.muteToggle.mutedState === 'running' && out.muteToggle.mutedBgm === 'title' && out.muteToggle.desiredAfter === 'title' && out.muteToggle.startsDelta === 0, out.muteToggle);
      }
      if (i === 12) {
        // 탭 숨김 → 복귀: 실제 bringToFront로 visibilityState 변화를 시도하고, 안 되면 이벤트를 모사한다.
        const before = await summary(page);
        const other = await context.newPage();
        let mode = 'bringToFront(real)';
        let during = null;
        await other.goto('about:blank');
        await other.bringToFront();
        await sleep(250);
        during = await page.evaluate(() => document.visibilityState);
        if (during !== 'hidden') {
          mode = 'simulated-visibilitychange';
          await page.bringToFront();
          await page.evaluate(() => {
            Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
            document.dispatchEvent(new Event('visibilitychange'));
          });
          await sleep(250);
          during = 'hidden(sim)';
          await page.evaluate(() => {
            Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
            document.dispatchEvent(new Event('visibilitychange'));
          });
        } else {
          await page.bringToFront();
        }
        await sleep(1300); // 페이드 정리(1050ms)까지 기다린 뒤 상태 확인
        const after = await summary(page);
        out.visibility = {
          mode, during, afterState: await page.evaluate(() => document.visibilityState),
          startsDelta: after.starts.length - before.starts.length,
          bgm: after.audio.bgm, state: after.audio.state, pendingTimers: after.pendingTimers.length,
        };
        await other.close().catch(() => {});
        await snap('cycle12');
        out.heap.push({ cycle: 12, ...(await heapOf()) });
      }
      if (i === CYCLES) { await sleep(1250); await snap('cycle25'); out.heap.push({ cycle: 25, ...(await heapOf()) }); }
    }
    await sleep(1800); // 페이드 정리(1050ms)·유예 타이머 만료
    await collectGc();
    await sleep(350);
    await collectGc();
    await sleep(350);
    const tel = await summary(page);
    out.heap.push({ cycle: 'end', ...(await heapOf()) });
    const telAfterGc = await summary(page);
    out.final = {
      starts: tel.starts.map((s) => s.file),
      stopsCount: tel.stops.length,
      timerRecs: tel.timerRecs.map((r) => ({ delay: r.delay, fired: r.fired, cleared: r.cleared, t: r.t })),
      pendingTimers: tel.pendingTimers,
      peakPending: tel.peakPending,
      nodes: tel.nodes,
      buffers: tel.buffers,
      audio: tel.audio,
      activeAt,
    };
    out.state = { consoleErrors: state.consoleErrors.slice(), pageErrors: state.pageErrors.slice(), dbRequests: state.dbRequests.slice(), jsMirrorRequests: state.jsRequests.filter((u) => /MirrorBattle/.test(u)).length };

    const titleStarts = startsOf(tel, 'title.mp3').length;
    const mirrorStarts = startsOf(tel, 'mirror.mp3').length;
    const missedCycles = out.cycleTimes.filter((c) => !c.mirrorHit || !c.titleHit).length;
    check(`${CYCLES}회 왕복 모두 BGM 재생 누락 0 (mirror ${mirrorStarts}회 · title ${titleStarts}회)`, missedCycles === 0 && mirrorStarts === CYCLES && titleStarts === CYCLES + 1, { missedCycles, mirrorStarts, titleStarts, cyclesSample: out.cycleTimes.slice(0, 3) });
    const timersByDelay = {};
    for (const r of tel.timerRecs) timersByDelay[r.delay] = (timersByDelay[r.delay] ?? 0) + 1;
    check('오디오 타이머 누적 0: 종료 후 잔여 0 · 모든 타이머 종료/취소 · 피크는 진행 중 재생 수만큼만', tel.pendingTimers.length === 0 && tel.timerRecs.every((r) => r.fired || r.cleared) && tel.peakPending <= 8, { pending: tel.pendingTimers, peakPending: tel.peakPending, recs: tel.timerRecs.length, byDelay: timersByDelay, unfiredOrUncleared: tel.timerRecs.filter((r) => !r.fired && !r.cleared).length });
    check('종료된 AudioBufferSourceNode 정리: 이전 곡 소스 전부 stop·disconnect · 현재 소스 1개만 재생 중', tel.nodes.musicStoppedNotDisconnected === 0 && tel.nodes.musicActive === 1 && tel.nodes.musicStarted === CYCLES * 2 + 1 && tel.nodes.musicStopped === CYCLES * 2 && tel.nodes.musicDisconnected === CYCLES * 2, { music: { total: tel.nodes.musicTotal, started: tel.nodes.musicStarted, stopped: tel.nodes.musicStopped, disconnected: tel.nodes.musicDisconnected, active: tel.nodes.musicActive, stoppedNotDisconnected: tel.nodes.musicStoppedNotDisconnected } });
    check('페이드 정리 후 활성 오디오 노드 수 고정(5회차=12회차=25회차 ≤ 6) — 노드 누적 정리', activeAt.cycle5 && activeAt.cycle12 && activeAt.cycle25 && activeAt.cycle5.activeCount === activeAt.cycle12.activeCount && activeAt.cycle25.activeCount === activeAt.cycle5.activeCount && activeAt.cycle25.activeCount <= 6, activeAt);
    const heap0 = out.heap[0]?.cdpUsed ?? null;
    const heap25 = out.heap[out.heap.length - 1]?.cdpUsed ?? null;
    const heapDelta = heap0 != null && heap25 != null ? heap25 - heap0 : null;
    check('디코드 버퍼 GC: 51회 디코드 후 GC 뒤 남은 버퍼 소수(이전 곡 버퍼 불필요 유지 0)', telAfterGc.buffers.decodedTotal >= CYCLES * 2 && (telAfterGc.buffers.decodedTotal - telAfterGc.buffers.finalized) <= 3, telAfterGc.buffers);
    check(`힙 추이: GC 후 used ${heap0} → ${heap25} (Δ ${heapDelta != null ? Math.round(heapDelta / 1024) : '?'} KiB, < 8 MiB)`, heapDelta != null && heapDelta < 8 * 1024 * 1024, out.heap);
    check('탭 숨김·복귀: BGM 상태 유지(추가 재생 0 · desired 유지 · running · 타이머 잔여 0)', !!out.visibility && out.visibility.startsDelta === 0 && out.visibility.bgm === 'title' && out.visibility.state === 'running' && out.visibility.pendingTimers === 0 && out.visibility.afterState === 'visible', out.visibility);
    check('보스 청크 재요청 0(모듈 캐시 재사용) · 콘솔/페이지 오류 0 · DB 요청 0', out.state.jsMirrorRequests === 1 && state.consoleErrors.length === 0 && state.pageErrors.length === 0 && state.dbRequests.length === 0, { jsMirrorRequests: out.state.jsMirrorRequests, console: state.consoleErrors, page: state.pageErrors, db: state.dbRequests });
    report.p2 = out;
    return out;
  } finally { await context.close().catch(() => {}); }
}

// ───────────────────────────── 실행 ─────────────────────────────
fs.mkdirSync(path.dirname(OUT), { recursive: true });
const distAssets = fs.readdirSync(path.join(DIR, 'assets')).filter((f) => /^(index-|BossBattle-|GearKnightBattle-|VoidBattle-|MirrorBattle-).*\.(js|css)$/.test(f)).sort();
const report = {
  cmd: 'CMD-20261224-006',
  startedAt: new Date().toISOString(),
  distDir: path.relative(REPO_ROOT, DIR) || 'dist',
  distAssets: distAssets.map((f) => ({ file: f, bytes: fs.statSync(path.join(DIR, 'assets', f)).size, sha256: sha256(path.join(DIR, 'assets', f)) })),
  notes: [
    'headless Chromium(서버) 로컬 정적 서버 검증 — 운영 DB·외부 네트워크 없음',
    'P0-B: title.mp3·mirror.mp3 응답을 서버에서 붙잡고, 700ms 유예 타이머 예약 시각 대비 타이틀 재선택 시각을 in-page window.setTimeout/clearTimeout 기록으로 0.1ms 단위 측정',
    'BGM 재생 시작 = AudioBufferSourceNode.start(loop=true, 버퍼 길이 > 5s) · 파일 식별 = Response.arrayBuffer URL 태그',
    'P2: CDP HeapProfiler.collectGarbage + Runtime.getHeapUsage, FinalizationRegistry로 디코드 버퍼 회수 추정(참고값)',
  ],
  checks: checks,
};
const browser = await chromium.launch({ headless: true, args: ['--enable-precise-memory-info'] });
try {
  if (ONLY.includes('p0')) await runP0Boundary(browser, report);
  if (ONLY.includes('p1')) {
    report.p1 = {};
    report.p1.cold = await runP1Cold(browser);
    report.p1.preloadNoMusic = await runP1PreloadNoMusic(browser);
    report.p1.entryCancel = await runP1EntryCancel(browser);
    report.p1.chunkFailRetry = await runP1ChunkFailRetry(browser);
    report.p1.rapidSelect = await runP1RapidSelect(browser);
    report.p1.audioSha256 = runP1AudioSha(report);
  }
  if (ONLY.includes('p2')) await runP2LongRun(browser, report);
} finally {
  await browser.close().catch(() => {});
  releaseAll();
  server.close();
}
report.finishedAt = new Date().toISOString();
const passed = checks.filter((c) => c.ok).length;
const failed = checks.length - passed;
report.passed = passed;
report.failed = failed;
fs.writeFileSync(OUT, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
console.log(`\n${failed === 0 ? '✓' : '✗'} bgmIntegrationCmd006Qa 통과 ${passed} / 실패 ${failed}`);
console.log(`written: ${OUT}`);
if (failed > 0) process.exit(1);
