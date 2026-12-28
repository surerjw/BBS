/**
 * CMD-20261225-032 Beta 6.4.3 — Web Locks 미지원 환경 기록·업적 저장 안내 브라우저 QA 재검증(가상 rAF·실제 컴포넌트 dist).
 *
 * 실행:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   QA_PORT=4796 node scripts/beta642StorageNoticeQa.mjs
 *
 * - dist: env-less 빌드 산출물(후보)을 정적 서버로 제공.
 * - 운영 DB 금지: **\/rest\/v1\/** 요청 기록·차단(abort).
 * - 환경 분기: normal(Web Locks 지원) / unsupported(navigator.locks undefined) / unclear(locks={}).
 * - 락 거부·타임아웃·용량 실패는 페이지 훅으로 주입한다.
 * - 결과: docs/data/beta-643/release/storage-notice-qa/p2-browser-qa.json · 스크린숏 docs/data/beta-643/release/storage-notice-qa/shots/
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4896);
const OUT_DIR = join('docs', 'data', 'beta-643', 'release', 'storage-notice-qa');
const SHOT_DIR = join(OUT_DIR, 'shots');
const DIST = join(process.cwd(), 'dist');
const DIAG = join(process.cwd(), '.tmp-test', 'cmd032-diag');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };

const NOTICE_TITLE = '기록 및 업적 저장 안내';
const NOTICE_BODY = '이 브라우저에서는 게임을 여러 탭에서 동시에 실행하면 기록이나 업적이 유실될 수 있습니다. 원활한 저장을 위해 게임을 한 탭에서만 이용해 주세요.';
const REC_KEY = 'clocktower.records.best.v1';
const REC_BACKUP = 'clocktower.records.best.v1.backup';
const ACH_KEY = 'clocktower.achievements.v1';
const ACH_BACKUP = 'clocktower.achievements.v1.backup';

mkdirSync(SHOT_DIR, { recursive: true });
rmSync(DIAG, { recursive: true, force: true });
mkdirSync(DIAG, { recursive: true });
execFileSync(join(process.cwd(), 'node_modules', '.bin', 'esbuild'), [
  'scripts/beta641SubDiagEntry.tsx', '--bundle', '--format=esm', '--splitting',
  `--outdir=${DIAG}`, '--entry-names=diag', '--chunk-names=chunks/[name]-[hash]',
  '--jsx=automatic', '--define:process.env.NODE_ENV="production"',
  '--define:import.meta.env={"BASE_URL":"/BBS/","VITE_SUPABASE_URL":"","VITE_SUPABASE_ANON_KEY":""}',
  '--loader:.css=empty', '--log-level=error',
], { stdio: 'inherit' });
if (!readdirSync(DIAG).some((f) => f.startsWith('diag'))) throw new Error('diag 번들 생성 실패');
const distCss = readdirSync(join(DIST, 'assets')).find((f) => f.endsWith('.css')) ?? null;
const diagHtml = `<!doctype html><html><head><meta charset="utf-8"><title>cmd028 sub diag</title>${distCss ? `<link rel="stylesheet" href="/assets/${distCss}">` : ''}</head><body><div id="root"></div><script type="module" src="/diag/diag.js"></script></body></html>`;

/** 가상 rAF·가상 타이머·가상 AudioContext·React fiber ref 탐색(기존 CMD-024/026 하네스와 같은 방식). */
const VIRTUAL_RUNTIME = String.raw`
function initScript() {
  let __a = 0x9e3779b9 >>> 0;
  Math.random = () => { __a = (__a + 0x6d2b79f5) >>> 0; let t = __a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const vt = {
    hz: 60, vt: 1000, nextRaf: 1, rafQ: new Map(), timers: new Map(), timerId: 1, errors: [],
    refs: null, fetchLog: [], audio: { contexts: 0 },
  };
  window.__vt = vt;
  Date.now = () => Math.floor(vt.vt);
  try { Object.defineProperty(performance, 'now', { value: () => vt.vt, configurable: true }); } catch { /* noop */ }
  window.requestAnimationFrame = (cb) => { const id = vt.nextRaf++; vt.rafQ.set(id, cb); return id; };
  window.cancelAnimationFrame = (id) => vt.rafQ.delete(id);
  window.setTimeout = function (cb, delay, ...rest) {
    const ms = Math.max(0, Number(delay) || 0);
    const rec = { cb, due: vt.vt + ms, cleared: false, fired: false, id: vt.timerId++, args: rest, ms };
    vt.timers.set(rec.id, rec);
    return rec.id;
  };
  window.clearTimeout = function (id) { const rec = vt.timers.get(id); if (rec) { rec.cleared = true; vt.timers.delete(rec.id); } return undefined; };
  vt.pump = (n = 1) => {
    for (let i = 0; i < n; i += 1) {
      vt.vt += 1000 / vt.hz;
      for (;;) {
        let best = null;
        for (const rec of vt.timers.values()) {
          if (rec.cleared || rec.fired) continue;
          if (rec.due <= vt.vt && (!best || rec.due < best.due || (rec.due === best.due && rec.id < best.id))) best = rec;
        }
        if (!best) break;
        best.fired = true;
        vt.timers.delete(best.id);
        try { best.cb(...best.args); } catch (e) { vt.errors.push(String(e)); }
      }
      const cbs = [...vt.rafQ.values()];
      vt.rafQ.clear();
      for (const cb of cbs) { try { cb(vt.vt); } catch (e) { vt.errors.push(String(e)); } }
    }
  };
  vt.yield = () => new Promise((r) => { const ch = new MessageChannel(); ch.port1.onmessage = () => { try { ch.port1.close(); } catch { /* noop */ } r(); }; ch.port2.postMessage(0); });
  vt.settle = async (n = 2) => { for (let i = 0; i < n; i += 1) await vt.yield(); };
  vt.resetRefs = () => { vt.refs = null; };
  vt.findRefs = () => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return null;
    for (const k of Object.keys(canvas).filter((x) => x.startsWith('__reactFiber$'))) {
      let root = canvas[k];
      while (root.return) root = root.return;
      const stack = [root];
      let stdRef = null; let sceneRef = null; let flowRef = null; let trackerRef = null;
      while (stack.length) {
        const f = stack.pop();
        if (!f) continue;
        let hook = f.memoizedState;
        let idx = 0;
        while (hook && idx < 400) {
          const ms = hook.memoizedState;
          if (ms && typeof ms === 'object' && ms.current && typeof ms.current === 'object') {
            const c = ms.current;
            if (!stdRef && c.player && c.keys instanceof Set && typeof c.tick === 'number' && typeof c.overlay === 'string' && typeof c.counterTimer === 'number' && c.fx) stdRef = ms;
            if (!sceneRef && c.player && c.keys instanceof Set && typeof c.clock === 'number' && c.program && c.fired instanceof Set && c.fx) sceneRef = ms;
            if (!flowRef && typeof c.overlay === 'string' && typeof c.hp === 'number' && typeof c.hits === 'number' && typeof c.stage === 'number' && typeof c.cycle === 'number' && typeof c.pausedFrom === 'string') flowRef = ms;
            if (!trackerRef && typeof c.step === 'function' && typeof c.result === 'function') trackerRef = ms;
          }
          hook = hook.next;
          idx += 1;
        }
        if (f.child) stack.push(f.child);
        if (f.sibling) stack.push(f.sibling);
      }
      if (stdRef) return { kind: 'std', stateRef: stdRef, trackerRef };
      if (sceneRef) return { kind: 'mirror', sceneRef, flowRef };
    }
    return null;
  };
  vt.getRefs = () => { if (!vt.refs || !document.querySelector('canvas')) vt.refs = vt.findRefs(); return vt.refs; };
  vt.key = (type, code, opts = {}) => {
    const key = opts.key ?? (code === 'Space' ? ' ' : code);
    window.dispatchEvent(new KeyboardEvent(type, { code, key, repeat: Boolean(opts.repeat), cancelable: true, bubbles: true }));
  };
  window.fetch = ((origFetch) => (input, init) => {
    const url = typeof input === 'string' ? input : (input && input.url) || String(input);
    if (/\/audio\//.test(url)) return Promise.resolve({ ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(2048) });
    return origFetch(input, init);
  })(window.fetch.bind(window));
  function makeGainParam() { return { value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime() {} }; }
  function fakeNode(kind) {
    return { kind, type: '', Q: { value: 0 }, frequency: makeGainParam(), playbackRate: { value: 1 }, gain: makeGainParam(), connect() {}, disconnect() {}, start() {}, stop() {}, onended: null };
  }
  class FakeAudioContext {
    constructor() { vt.audio.contexts += 1; this.state = 'running'; this.sampleRate = 44100; this.destination = { kind: 'destination' }; }
    get currentTime() { return vt.vt / 1000; }
    resume() { return Promise.resolve(); }
    close() { return Promise.resolve(); }
    createGain() { return fakeNode('gain'); }
    createBiquadFilter() { return fakeNode('filter'); }
    createDynamicsCompressor() { const n = fakeNode('compressor'); for (const k of ['threshold', 'knee', 'ratio', 'attack', 'release']) n[k] = makeGainParam(); return n; }
    createBufferSource() { const n = fakeNode('source'); n.buffer = null; n.loop = false; return n; }
    createOscillator() { return fakeNode('osc'); }
    createBuffer(channels, length, sampleRate) { return { duration: length / sampleRate, sampleRate, numberOfChannels: channels, length, getChannelData: () => new Float32Array(length) }; }
    decodeAudioData() { return Promise.resolve({ duration: 60, sampleRate: 44100, numberOfChannels: 2, length: 44100 * 60 }); }
  }
  window.AudioContext = FakeAudioContext;
  window.webkitAudioContext = FakeAudioContext;
}
initScript();
`;

function envInit(kind) {
  return String.raw`
(() => {
  const kind = ${JSON.stringify(kind)};
  window.__lockCalls = [];
  window.__lockGate = { mode: 'normal', pending: [], calls: [] };
  try {
    if (kind === 'unsupported') {
      Object.defineProperty(navigator, 'locks', { value: undefined, configurable: true, writable: true });
    } else if (kind === 'unclear') {
      Object.defineProperty(navigator, 'locks', { value: {}, configurable: true, writable: true });
    } else if (navigator.locks && typeof navigator.locks.request === 'function') {
      const real = navigator.locks.request.bind(navigator.locks);
      navigator.locks.request = function (name, options, callback) {
        window.__lockCalls.push(name);
        window.__lockGate.calls.push(name);
        const gate = window.__lockGate;
        if (gate.mode === 'reject') {
          const err = new Error('lock denied'); err.name = 'SecurityError';
          return Promise.reject(err);
        }
        if (gate.mode === 'timeout') {
          const opts = (typeof options === 'function' ? {} : (options ?? {}));
          return new Promise((resolve, reject) => {
            const signal = opts && opts.signal;
            const fail = () => { const err = new Error('aborted'); err.name = 'AbortError'; reject(err); };
            if (signal) {
              if (signal.aborted) { fail(); return; }
              signal.addEventListener('abort', fail, { once: true });
            }
          });
        }
        if (gate.mode === 'hold') {
          return new Promise((resolve, reject) => { gate.pending.push({ name, options, callback, resolve, reject }); });
        }
        return real(name, options, callback);
      };
    }
  } catch (e) { window.__envError = String(e); }
  window.__lockGate.release = function () {
    window.__lockGate.mode = 'normal';
    const real = navigator.locks && typeof navigator.locks.request === 'function' ? navigator.locks.request : null;
    const list = window.__lockGate.pending.splice(0);
    for (const p of list) {
      if (!real) { p.reject(new Error('no lock manager')); continue; }
      real(p.name, p.options, p.callback).then(p.resolve, p.reject);
    }
  };
  window.__storageWrites = [];
  window.__storageFail = { key: null };
  const origSet = Storage.prototype.setItem;
  const origGet = Storage.prototype.getItem;
  window.__qaRawSet = (k, v) => origSet.call(localStorage, k, v);
  window.__qaRawGet = (k) => origGet.call(localStorage, k);
  window.__qaKeys = () => Object.keys(localStorage);
  Storage.prototype.setItem = function (k, v) {
    window.__storageWrites.push(String(k));
    if (window.__storageFail.key === '*' || window.__storageFail.key === k) {
      const err = new Error('quota'); err.name = 'QuotaExceededError'; throw err;
    }
    return origSet.call(this, k, v);
  };
  window.__addWindowListenerCount = 0;
  const origAdd = window.addEventListener.bind(window);
  const origRemove = window.removeEventListener.bind(window);
  window.__listeners = new Map();
  window.addEventListener = function (type, listener, options) {
    const entry = { listener, options };
    const list = window.__listeners.get(type) ?? [];
    list.push(entry);
    window.__listeners.set(type, list);
    return origAdd(type, listener, options);
  };
  window.removeEventListener = function (type, listener, options) {
    const list = window.__listeners.get(type) ?? [];
    window.__listeners.set(type, list.filter((e) => e.listener !== listener));
    return origRemove(type, listener, options);
  };
  window.__listenerCount = () => { let n = 0; for (const list of window.__listeners.values()) n += list.length; return n; };
  window.__listenerTypes = () => { const o = {}; for (const [k, list] of window.__listeners.entries()) o[k] = list.length; return o; };
})();
`;
}

function startServer() {
  const handler = (req, res) => {
    const url = (req.url ?? '/').split('?')[0];
    const send = (file, code = 200) => {
      try {
        const data = readFileSync(file);
        res.writeHead(code, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
        res.end(data);
      } catch { res.writeHead(404); res.end('nf'); }
    };
    if (url === '/diag/index.html' || url === '/diag/' || url === '/diag') {
      res.writeHead(200, { 'content-type': MIME['.html'] }); res.end(diagHtml); return;
    }
    if (url.startsWith('/diag/')) { send(join(DIAG, url.slice('/diag/'.length).replace(/\.\./g, ''))); return; }
    const u = url.startsWith('/BBS/') ? url.slice('/BBS'.length) : url;
    const rel = normalize(decodeURIComponent(u === '/' || u === '' ? '/index.html' : u)).replace(/^\/+/, '');
    const file = join(DIST, rel);
    try { readFileSync(file); send(file); } catch {
      if (extname(rel)) { res.writeHead(404); res.end('nf'); return; }
      send(join(DIST, 'index.html'));
    }
  };
  const server = createServer(handler);
  return new Promise((r) => server.listen(PORT, '127.0.0.1', () => r(server)));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitUntil(fn, timeoutMs = 5000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await fn()) return true;
    await sleep(20);
  }
  return fn();
}

const report = { generatedAt: new Date().toISOString(), command: 'CMD-20261225-028 P2 browser QA', scenarios: {}, checks: [] };
let passed = 0; let failed = 0;
function check(name, ok, detail) {
  report.checks.push({ name, ok: Boolean(ok), detail });
  if (ok) passed += 1; else failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 280)}`}`);
}

const server = await startServer();
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const base = `http://127.0.0.1:${PORT}`;

async function newPage(opts = {}) {
  const context = await browser.newContext({ viewport: opts.viewport ?? { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = []; const dbRequests = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/Supabase environment variables are not configured/.test(m.text()) && !/Failed to load resource: the server responded with a status of 404/.test(m.text()) && !/net::ERR_FAILED/.test(m.text())) {
      errors.push(m.text().slice(0, 300));
    }
  });
  await page.route('**/rest/v1/**', (route) => { dbRequests.push(`${route.request().method()} ${route.request().url()}`); route.abort(); });
  await page.addInitScript(VIRTUAL_RUNTIME);
  await page.addInitScript(envInit(opts.kind ?? 'normal'));
  await page.addInitScript(() => { window.__lockGate = window.__lockGate || { mode: 'normal', pending: [], calls: [], release() {} }; });
  if (opts.init) await page.addInitScript(opts.init);
  return { context, page, errors, dbRequests };
}

async function openTitle(page, path = '/BBS/') {
  await page.goto(base + path, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /보스 변경/ }).waitFor({ timeout: 15000 });
  await sleep(60);
}
async function bodyText(page) { return page.evaluate(() => document.body.innerText); }
async function shot(page, name) {
  const path = join(SHOT_DIR, name);
  await page.screenshot({ path });
  return path;
}
async function shotNotice(page, name) {
  const note = page.locator('[role="note"]').first();
  if (await note.count() > 0 && await note.isVisible()) {
    await note.scrollIntoViewIfNeeded().catch(() => {});
    await sleep(30);
  }
  return shot(page, name);
}
async function settleVt(page, n = 4) { await page.evaluate(async (n) => { await window.__vt.settle(n); }, n); }

const BOSS_CARDS = { chrono: '크로노', gearknight: '기어 나이트', void: '보이드', mirror: '미러' };
async function enterBoss(page, boss, opts = {}) {
  await page.getByRole('button', { name: /보스 변경/ }).click();
  const card = page.locator('button', { hasText: BOSS_CARDS[boss] }).first();
  await card.scrollIntoViewIfNeeded();
  await card.click();
  await sleep(40);
  if (opts.difficulty) {
    const diff = page.locator('button', { hasText: opts.difficulty }).filter({ has: page.locator('span') }).first();
    await diff.click();
    await sleep(40);
  }
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 12000 });
  await sleep(30);
  await page.getByRole('button', { name: '전투 시작' }).click();
  await sleep(60);
  await page.evaluate(async () => { window.__vt.resetRefs(); await window.__vt.settle(3); window.__vt.pump(1); window.__vt.resetRefs(); });
}

/** 표준 3보스(크로노·기어 나이트·보이드) 승리 결과 화면 열기: 유효 반격 1회 남기고 Space. */
async function driveStdVictory(page) {
  return page.evaluate(async () => {
    const r = window.__vt.getRefs();
    if (!r || r.kind !== 'std') return { ok: false, reason: 'no-std-ref' };
    const s = r.stateRef.current;
    s.bossHits = 3;
    s.player.invuln = 9999;
    s.counterConsumed = false;
    s.overlay = 'playerTurn';
    s.turn = 'player';
    s.counterTimer = 30;
    window.__vt.key('keydown', 'Space');
    window.__vt.key('keyup', 'Space');
    await window.__vt.settle(6);
    return { ok: true, overlay: r.stateRef.current.overlay };
  });
}

/** 기어 나이트 승리(불가능): 회전기어 내부 누적 660f + 마지막 반격 → 히든 업적·기록 저장 경로 모두 실행. */
async function driveGearVictory(page, frames = 660) {
  return page.evaluate(async (frames) => {
    const r = window.__vt.getRefs();
    if (!r || r.kind !== 'std') return { ok: false, reason: 'no-std-ref' };
    const s = r.stateRef.current;
    if (r.trackerRef) {
      const seg = {};
      for (let i = 0; i < frames; i += 1) r.trackerRef.current.step({ inside: true, active: true, segmentKey: seg, hpLostThisFrame: false });
    }
    const afterTracker = r.trackerRef ? r.trackerRef.current.result() : null;
    s.bossHits = 3;
    s.player.invuln = 9999;
    s.overlay = 'playerTurn';
    s.turn = 'player';
    s.counterTimer = 30;
    window.__vt.key('keydown', 'Space');
    window.__vt.key('keyup', 'Space');
    await window.__vt.settle(6);
    return { ok: true, afterTracker, overlay: r.stateRef.current.overlay };
  }, frames);
}

/** 미러 승리 결과 화면 열기: 반격 1회 남기고 Space. */
async function driveMirrorVictory(page) {
  return page.evaluate(async () => {
    const r = window.__vt.getRefs();
    if (!r || r.kind !== 'mirror' || !r.flowRef) return { ok: false, reason: 'no-mirror-ref' };
    const f = r.flowRef.current;
    f.hits = 3;
    f.overlay = 'playerTurn';
    f.pausedFrom = 'playerTurn';
    window.__vt.key('keydown', 'Space');
    window.__vt.key('keyup', 'Space');
    await window.__vt.settle(6);
    return { ok: true, overlay: r.flowRef.current.overlay };
  });
}
async function driveVictory(page, boss) {
  if (boss === 'mirror') return driveMirrorVictory(page);
  if (boss === 'gearknight') return driveStdVictory(page); // 일반 난이도 승리(기록 저장 경로)
  return driveStdVictory(page);
}

async function clickResultTitle(page) {
  const leave = page.getByRole('button', { name: '타이틀로', exact: true });
  const n = await leave.count();
  for (let i = n - 1; i >= 0; i -= 1) {
    if (await leave.nth(i).isVisible()) { await leave.nth(i).click({ timeout: 3000 }).catch(() => {}); break; }
  }
  await page.getByRole('button', { name: /보스 변경/ }).waitFor({ timeout: 12000 });
  await sleep(40);
}
async function exitToTitle(page) {
  const armed = page.getByRole('button', { name: '기록 없이 나가기' });
  if (await armed.count() > 0 && await armed.first().isVisible()) {
    await armed.first().click();
  } else {
    const leave = page.getByRole('button', { name: /타이틀로/ });
    const n = await leave.count();
    for (let i = n - 1; i >= 0; i -= 1) {
      if (await leave.nth(i).isVisible()) { await leave.nth(i).click({ timeout: 3000 }).catch(() => {}); break; }
    }
    await sleep(30);
    if (await armed.count() > 0 && await armed.first().isVisible()) await armed.first().click();
  }
  await page.getByRole('button', { name: /보스 변경/ }).waitFor({ timeout: 12000 });
  await sleep(40);
}

async function layoutMetrics(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth; const vh = window.innerHeight;
    const rectOf = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), height: Math.round(r.height) }; };
    const notice = document.querySelector('[role="note"]');
    const buttons = [...document.querySelectorAll('button')].filter((b) => {
      const r = b.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return false;
      const st = getComputedStyle(b);
      return st.visibility !== 'hidden' && st.display !== 'none';
    }).map((b) => {
      const r = b.getBoundingClientRect();
      const cx = r.left + r.width / 2; const cy = r.top + r.height / 2;
      const inViewport = cx >= 0 && cy >= 0 && cx <= vw && cy <= vh;
      let topmost = false;
      if (inViewport) { const el = document.elementFromPoint(cx, cy); topmost = Boolean(el) && (b === el || b.contains(el) || el.contains(b)); }
      return { text: (b.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 30), rect: rectOf(b), inViewport, topmost };
    });
    const nr = notice ? notice.getBoundingClientRect() : null;
    return {
      vw, vh,
      scrollWidth: document.documentElement.scrollWidth,
      horizontalOverflow: document.documentElement.scrollWidth > vw + 1,
      notice: rectOf(notice),
      noticeInViewport: nr ? (nr.top >= -1 && nr.bottom <= vh + 1 && nr.left >= -1 && nr.right <= vw + 1) : null,
      buttons,
    };
  });
}

// ═══ QA1. 정상 지원 환경 — 불필요한 경고 0·기존 저장 동작 유지 ═══
{
  const { context, page, errors, dbRequests } = await newPage({ kind: 'normal' });
  await openTitle(page);
  const titleText = await bodyText(page);
  const titleLocks = await page.evaluate(() => window.__lockCalls.slice());
  const titleKeys = await page.evaluate(() => window.__qaKeys());
  const noteCount = await page.locator('[role="note"]').count();
  check('QA1-1 정상 지원 타이틀: 저장 한계 안내 미표시(불필요 경고 0)',
    !titleText.includes(NOTICE_TITLE) && !titleText.includes('여러 탭에서 동시에') && noteCount === 0, { noteCount });
  check('QA1-2 정상 지원 타이틀: 락 요청 0', titleLocks.length === 0, titleLocks);
  check('QA1-3 정상 지원 타이틀: 저장 키 생성 0', titleKeys.length === 0, titleKeys);

  await enterBoss(page, 'gearknight', { difficulty: '불가능' });
  const driven = await driveGearVictory(page);
  await page.evaluate(async () => { await window.__vt.settle(6); });
  await sleep(80);
  await page.evaluate(async () => { await window.__vt.settle(4); });
  const resText = await bodyText(page);
  const resLocks = await page.evaluate(() => window.__lockCalls.slice());
  const keysNow = await page.evaluate(() => window.__qaKeys());
  const recRaw = await page.evaluate((k) => window.__qaRawGet(k), REC_KEY);
  const achRaw = await page.evaluate((k) => window.__qaRawGet(k), ACH_KEY);
  check('QA1-4 정상 지원 결과: 승리·히든 업적 표시·안내 0',
    driven.ok && resText.includes('승리!') && resText.includes('히든 업적 · 완벽한 톱니바퀴') && !resText.includes(NOTICE_TITLE),
    { driven, notice: resText.includes(NOTICE_TITLE) });
  check('QA1-5 정상 지원: 기존 락 직렬화 저장 경로 유지(업적 락 요청, 저장 완료)',
    resLocks.includes('clocktower.achievements.v1')
      && achRaw !== null && achRaw.includes('gear.rotorPerfect'),
    { resLocks, keys: keysNow });
  await shot(page, 'result-available-gearknight-1280.png');
  await clickResultTitle(page);
  // 보이드 승리는 기록 저장소(submitRun)를 쓰는 기존 경로 → 기록 락 요청·저장 확인
  await enterBoss(page, 'void', { difficulty: '보통' });
  const voidDrive = await driveStdVictory(page);
  await page.evaluate(async () => { await window.__vt.settle(6); });
  await sleep(80);
  await page.evaluate(async () => { await window.__vt.settle(4); });
  const voidText = await bodyText(page);
  const voidLocks = await page.evaluate(() => window.__lockCalls.slice());
  const voidRaw = await page.evaluate((k) => window.__qaRawGet(k), REC_KEY);
  check('QA1-6 정상 지원: 기록 락 경로 유지(보이드 승리 → 기록 락 요청·저장·안내 0)',
    voidDrive.ok && voidText.includes('승리!') && voidLocks.includes(REC_KEY)
      && voidRaw !== null && voidRaw.includes('void:normal:normal:survival') && !voidText.includes(NOTICE_TITLE),
    { voidLocks, stored: voidRaw !== null, driven: voidDrive });
  await clickResultTitle(page);
  const titleAgain = await bodyText(page);
  check('QA1-7 정상 지원: 타이틀 복귀 후에도 안내 0', !titleAgain.includes(NOTICE_TITLE) && (await page.locator('[role="note"]').count()) === 0);
  await shot(page, 'title-available-1280.png');
  check('QA1-8 정상 지원: 오류 0', errors.length === 0, errors.slice(0, 3));
  report.scenarios.qa1 = { titleLocks, resLocks, voidLocks, keysNow, errors, dbBlocked: dbRequests.length };
  await context.close();
}

// ═══ QA2. 미지원 환경 단일 탭 — 첫 저장 이전 안내 표시 ═══
{
  const s = await newPage({ kind: 'unsupported' });
  await openTitle(s.page);
  const text = await bodyText(s.page);
  const keys = await s.page.evaluate(() => window.__qaKeys());
  const noteCount = await s.page.locator('[role="note"]').count();
  const lockEnv = await s.page.evaluate(() => typeof navigator.locks);
  check('QA2-1 미지원 단일 탭: 첫 저장 이전(빈 저장소)에도 안내 표시',
    lockEnv === 'undefined' && text.includes(NOTICE_TITLE) && text.includes(NOTICE_BODY) && noteCount === 1, { lockEnv, noteCount });
  check('QA2-2 미지원 단일 탭: 안내 확인이 저장 키·기록을 만들지 않음(저장 키 0)', keys.length === 0, keys);
  check('QA2-3 미지원 단일 탭: 오류 0', s.errors.length === 0, s.errors.slice(0, 3));
  await shotNotice(s.page, 'title-unsupported-1280.png');
  report.scenarios.qa2 = { lockEnv, keys, noteCount, errors: s.errors };
  await s.context.close();
}

// ═══ QA3. 미지원 환경 4개 독립 페이지 — 모든 페이지에서 안내 표시 ═══
{
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.addInitScript(VIRTUAL_RUNTIME);
  await context.addInitScript(envInit('unsupported'));
  const pages = [];
  for (let i = 0; i < 4; i += 1) {
    const page = await context.newPage();
    page.on('pageerror', () => {});
    await page.route('**/rest/v1/**', (route) => route.abort());
    await page.goto(base + '/BBS/', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /보스 변경/ }).waitFor({ timeout: 15000 });
    await sleep(50);
    pages.push(page);
  }
  const states = [];
  for (let i = 0; i < pages.length; i += 1) {
    const page = pages[i];
    const text = await bodyText(page);
    const noteCount = await page.locator('[role="note"]').count();
    const keys = await page.evaluate(() => window.__qaKeys());
    states.push({ page: i + 1, hasNotice: text.includes(NOTICE_TITLE) && text.includes(NOTICE_BODY), noteCount, keys });
    await shotNotice(page, `title-unsupported-4pages-page${i + 1}.png`);
  }
  check('QA3-1 미지원 4개 독립 페이지: 모든 페이지에서 안내 표시(4/4)',
    states.length === 4 && states.every((st) => st.hasNotice && st.noteCount === 1), states);
  check('QA3-2 미지원 4개 페이지: 어느 페이지도 저장 키·기록을 만들지 않음',
    states.every((st) => st.keys.length === 0), states.map((st) => st.keys));
  report.scenarios.qa3 = states;
  await context.close();
}

// ═══ QA4. 지원·미지원 혼합 환경 — 환경 분류 및 기존 계약 유지 ═══
{
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  const makePage = async (kind) => {
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(`${kind}:${String(e).slice(0, 200)}`));
    await page.route('**/rest/v1/**', (route) => route.abort());
    await page.addInitScript(VIRTUAL_RUNTIME);
    await page.addInitScript(envInit(kind));
    return page;
  };
  const pageA = await makePage('normal');
  await openTitle(pageA);
  const pageB = await makePage('unsupported');
  await pageB.goto(base + '/BBS/', { waitUntil: 'domcontentloaded' });
  await pageB.getByRole('button', { name: /보스 변경/ }).waitFor({ timeout: 15000 });
  await sleep(60);
  const textA = await bodyText(pageA);
  const textB = await bodyText(pageB);
  check('QA4-1 혼합: 지원 탭은 안내 0·미지원 탭은 안내 표시(환경 분류 일관)',
    !textA.includes(NOTICE_TITLE) && textB.includes(NOTICE_TITLE) && textB.includes(NOTICE_BODY),
    { aNotice: textA.includes(NOTICE_TITLE), bNotice: textB.includes(NOTICE_TITLE) });

  await enterBoss(pageA, 'void');
  const driven = await driveStdVictory(pageA);
  await pageA.evaluate(async () => { await window.__vt.settle(6); });
  await sleep(60);
  await pageA.evaluate(async () => { await window.__vt.settle(4); });
  const locksA = await pageA.evaluate(() => window.__lockCalls.slice());
  const locksB = await pageB.evaluate(() => window.__lockCalls.slice());
  const stored = await pageB.evaluate((k) => window.__qaRawGet(k), REC_KEY);
  const textBAfter = await bodyText(pageB);
  check('QA4-2 혼합: 지원 탭은 락으로 기록 저장(기존 계약 유지)',
    driven.ok && locksA.includes(REC_KEY) && stored !== null && stored.includes('void:normal:normal:survival'), { locksA, driven });
  check('QA4-3 혼합: 미지원 탭은 락 요청 0·공유 저장소에서 지원 탭 기록 보존(안내는 그대로 표시)',
    locksB.length === 0 && textBAfter.includes(NOTICE_TITLE), { locksB });
  await pageB.reload({ waitUntil: 'domcontentloaded' });
  await pageB.getByRole('button', { name: /보스 변경/ }).waitFor({ timeout: 15000 });
  await sleep(60);
  const textBReload = await bodyText(pageB);
  const storedAfterReload = await pageB.evaluate((k) => window.__qaRawGet(k), REC_KEY);
  check('QA4-4 혼합: 미지원 탭 새로고침 후에도 공유 기록 보존·안내 표시 유지',
    textBReload.includes(NOTICE_TITLE) && textBReload.includes('최고 생존 기록') && storedAfterReload !== null && storedAfterReload.includes('void:normal:normal:survival'),
    { hasTitle: textBReload.includes('최고 생존 기록'), stored: storedAfterReload !== null });
  report.scenarios.qa4 = { locksA, locksB, stored: stored !== null, errors };
  check('QA4-5 혼합: 페이지 오류 0', errors.length === 0, errors.slice(0, 3));
  await context.close();
}

// ═══ QA5. 락 거부 — 무락 쓰기 0·기존 보류 안내 유지·미지원 안내 미표시 ═══
{
  const { context, page, errors } = await newPage({ kind: 'normal' });
  await openTitle(page);
  await page.evaluate(() => { window.__lockGate.mode = 'reject'; });
  await enterBoss(page, 'gearknight', { difficulty: '불가능' });
  await driveGearVictory(page);
  await page.evaluate(async () => { await window.__vt.settle(6); });
  await sleep(140);
  const gearText = await bodyText(page);
  const PENDING_HINT = '탭을 닫기 전에 저장이 완료되어야 합니다. 저장되지 않은 업적은 복원되지 않을 수 있습니다.';
  const achPart = gearText.includes('업적 저장 대기 중') && gearText.includes(PENDING_HINT) && !gearText.includes(NOTICE_TITLE);
  const achRaw0 = await page.evaluate((k) => window.__qaRawGet(k), ACH_KEY);
  await shot(page, 'result-lock-reject-gearknight-1280.png');
  await clickResultTitle(page);
  const titleText = await bodyText(page);
  // 보이드 승리 → 기록 저장 경로(submitRun)도 락 거부 시 무락 쓰기 0·저장 대기 안내
  await enterBoss(page, 'void', { difficulty: '보통' });
  await driveStdVictory(page);
  await page.evaluate(async () => { await window.__vt.settle(6); });
  await sleep(140);
  const text = await bodyText(page);
  const recRaw = await page.evaluate((k) => window.__qaRawGet(k), REC_KEY);
  const achRaw = await page.evaluate((k) => window.__qaRawGet(k), ACH_KEY);
  const locks = await page.evaluate(() => window.__lockCalls.slice());
  check('QA5-1 락 거부: 무락 쓰기 0(기록·업적 키 null·두 락 모두 요청 시도)',
    recRaw === null && achRaw === null && achRaw0 === null && locks.includes(REC_KEY) && locks.includes(ACH_KEY),
    { recRaw: recRaw !== null, achRaw: achRaw !== null, locks });
  check('QA5-2 락 거부: 기존 보류 안내 유지(결과 업적 대기 라벨·탭 종료 한계, 타이틀 업적 대기)',
    achPart && titleText.includes('업적 저장 대기 중') && !text.includes(NOTICE_TITLE),
    { achPart, titlePending: titleText.includes('업적 저장 대기 중') });
  check('QA5-3 락 거부: 미지원 한계 안내는 표시하지 않음(정상 지원 환경이므로)',
    !gearText.includes(NOTICE_TITLE) && !titleText.includes(NOTICE_TITLE) && !text.includes(NOTICE_TITLE));
  check('QA5-4 락 거부: 오류 0', errors.length === 0, errors.slice(0, 3));
  report.scenarios.qa5 = { locks, recRaw: recRaw !== null, achRaw: achRaw !== null, achPart, titlePending: titleText.includes('업적 저장 대기 중') };
  await context.close();
}

// ═══ QA6. 락 타임아웃 — 무락 쓰기 0 ═══
{
  const { context, page, errors } = await newPage({ kind: 'normal' });
  await openTitle(page);
  await page.evaluate(() => { window.__lockGate.mode = 'timeout'; });
  await enterBoss(page, 'gearknight', { difficulty: '불가능' });
  await driveGearVictory(page);
  await page.evaluate(async () => { await window.__vt.settle(6); });
  await sleep(30);
  // 가상 타이머 1000ms 초과 → AbortSignal → AbortError(타임아웃)
  await page.evaluate(async () => { window.__vt.pump(70); await window.__vt.settle(8); });
  await sleep(60);
  const gearText = await bodyText(page);
  const PENDING_HINT = '탭을 닫기 전에 저장이 완료되어야 합니다. 저장되지 않은 업적은 복원되지 않을 수 있습니다.';
  const achPart = gearText.includes('업적 저장 대기 중') && gearText.includes(PENDING_HINT) && !gearText.includes(NOTICE_TITLE);
  await clickResultTitle(page);
  await enterBoss(page, 'void', { difficulty: '보통' });
  await driveStdVictory(page);
  await page.evaluate(async () => { await window.__vt.settle(6); });
  await sleep(30);
  await page.evaluate(async () => { window.__vt.pump(70); await window.__vt.settle(8); });
  await sleep(60);
  const text = await bodyText(page);
  const recRaw = await page.evaluate((k) => window.__qaRawGet(k), REC_KEY);
  const achRaw = await page.evaluate((k) => window.__qaRawGet(k), ACH_KEY);
  const locks = await page.evaluate(() => window.__lockCalls.slice());
  check('QA6-1 락 타임아웃: 무락 쓰기 0(기록·업적 키 null·두 락 모두 요청 시도)',
    recRaw === null && achRaw === null && locks.includes(REC_KEY) && locks.includes(ACH_KEY),
    { recRaw: recRaw !== null, achRaw: achRaw !== null, locks });
  check('QA6-2 락 타임아웃: 기존 보류 안내 유지·미지원 안내 미표시',
    achPart && !text.includes(NOTICE_TITLE),
    { achPart, notice: text.includes(NOTICE_TITLE) });
  check('QA6-3 락 타임아웃: 오류 0', errors.length === 0, errors.slice(0, 3));
  report.scenarios.qa6 = { locks, recRaw: recRaw !== null, achRaw: achRaw !== null, achPart };
  await shot(page, 'result-lock-timeout-void-1280.png');
  await context.close();
}

// ═══ QA7. 저장 용량 부족 — 거짓 저장 성공 안내 0 ═══
{
  const { context, page, errors } = await newPage({ kind: 'normal' });
  await openTitle(page);
  await page.evaluate((k) => { window.__storageFail.key = k; }, ACH_KEY);
  await enterBoss(page, 'gearknight', { difficulty: '불가능' });
  await driveGearVictory(page);
  await page.evaluate(async () => { await window.__vt.settle(6); });
  await sleep(100);
  const text = await bodyText(page);
  const achRaw = await page.evaluate((k) => window.__qaRawGet(k), ACH_KEY);
  const MEMORY_HINT = '이 탭을 닫으면 아직 저장되지 않은 업적은 복원되지 않을 수 있습니다.';
  check('QA7-1 용량 부족: 메모리 보관 라벨·한계 안내 표시, 거짓 저장 성공 0',
    achRaw === null && text.includes('업적을 이 탭에만 보관 중') && text.includes(MEMORY_HINT) && !text.includes('저장 완료') && !text.includes(NOTICE_TITLE),
    { achRaw: achRaw !== null, memory: text.includes('업적을 이 탭에만 보관 중'), hint: text.includes(MEMORY_HINT) });
  check('QA7-2 용량 부족: 오류 0', errors.length === 0, errors.slice(0, 3));
  // 해제 후 복구: 실패 직후 예약된 백오프 타이머(가상)를 진행하고 focus 자연 이벤트 → 재시도 → 영구 저장
  await page.evaluate(async () => { window.__storageFail.key = null; window.__vt.pump(20); await window.__vt.settle(8); });
  await sleep(80);
  await page.evaluate(async () => { window.dispatchEvent(new Event('focus')); await window.__vt.settle(8); });
  await sleep(80);
  await page.evaluate(async () => { await window.__vt.settle(4); });
  const committed = await waitUntil(async () => {
    const raw = await page.evaluate((k) => window.__qaRawGet(k), ACH_KEY);
    try { return (JSON.parse(raw).unlocks ?? []).some((u) => u.id === 'gear.rotorPerfect'); } catch { return false; }
  }, 3000);
  await page.evaluate(async () => { await window.__vt.settle(4); });
  const textAfter = await bodyText(page);
  check('QA7-3 용량 부족 해제 후 복구: 업적 저장 완료·메모리 라벨/한계 안내 사라짐',
    committed && !textAfter.includes('업적을 이 탭에만 보관 중') && !textAfter.includes(MEMORY_HINT), { committed });
  report.scenarios.qa7 = { committed };
  await context.close();
}

// ═══ QA8. 손상·상위 스키마 데이터 — 기존 백업·덮어쓰기 방지 계약 유지 ═══
{
  // 8a: 미지원 + 손상 기록/업적 원문
  const seedCorrupt = () => {
    try {
      localStorage.setItem('clocktower.records.best.v1', '{broken-json');
      localStorage.setItem('clocktower.achievements.v1', '{bad-unlock-json');
    } catch { /* noop */ }
  };
  const a = await newPage({ kind: 'unsupported', init: seedCorrupt });
  await openTitle(a.page);
  const textA = await bodyText(a.page);
  const recRaw = await a.page.evaluate((k) => window.__qaRawGet(k), REC_KEY);
  const recBackup = await a.page.evaluate((k) => window.__qaRawGet(k), REC_BACKUP);
  const achRaw = await a.page.evaluate((k) => window.__qaRawGet(k), ACH_KEY);
  const achBackup = await a.page.evaluate((k) => window.__qaRawGet(k), ACH_BACKUP);
  check('QA8-1 손상 원문(미지원): 기록 원문 백업 보존·원문 불변·기존 안내 유지',
    recRaw === '{broken-json' && recBackup === '{broken-json' && textA.includes('기록을 읽지 못했습니다. 원본은 백업에 보관했습니다.'),
    { recRaw, recBackup });
  check('QA8-2 손상 원문(미지원): 업적 원문 백업 보존·원문 불변(기존 백업 계약)',
    achRaw === '{bad-unlock-json' && achBackup === '{bad-unlock-json',
    { achRaw, achBackup });
  check('QA8-3 손상 원문(미지원): 미지원 한계 안내도 함께 표시(기존 안내와 공존)', textA.includes(NOTICE_TITLE) && textA.includes(NOTICE_BODY));
  await shotNotice(a.page, 'title-unsupported-corrupt-1280.png');
  await a.context.close();

  // 8b: 지원 + 상위 schemaVersion(2) 기록 → 읽기 전용·무쓰기·원문 불변
  const upperRaw = JSON.stringify({ schemaVersion: 2, updatedAt: '2026-12-28T00:00:00.000Z', records: [] });
  const seedUpper = `try { localStorage.setItem('clocktower.records.best.v1', ${JSON.stringify(upperRaw)}); } catch (e) {}`;
  const c = await newPage({ kind: 'normal', init: seedUpper });
  await openTitle(c.page);
  const textC = await bodyText(c.page);
  const rawC = await c.page.evaluate((k) => window.__qaRawGet(k), REC_KEY);
  const locksC = await c.page.evaluate(() => window.__lockCalls.slice());
  check('QA8-4 상위 스키마(지원): 읽기 전용 안내 유지·원문 불변·무락 요청 0·미지원 안내 미표시',
    textC.includes('더 새로운 버전에서 저장된 기록입니다. 이 버전에서는 읽기만 합니다.') && rawC === upperRaw && locksC.length === 0 && !textC.includes(NOTICE_TITLE),
    { locksC, rawSame: rawC === upperRaw });
  report.scenarios.qa8 = { recRaw, recBackup, achRaw, achBackup, upperRawSame: rawC === upperRaw };
  await c.context.close();
}

// ═══ QA9. 기록·업적 복원 — 데이터 및 미획득 히든 업적 노출 정책 유지 ═══
{
  const seed = () => {
    try {
      localStorage.setItem('clocktower.records.best.v1', JSON.stringify({
        schemaVersion: 1, updatedAt: '2026-12-28T00:00:00.000Z',
        records: [{
          key: 'chrono:endless:impossible:survival', bossId: 'chrono', mode: 'endless', difficulty: 'impossible', metric: 'survival',
          survivalMs: 12345, survivalSeconds: 12, cycle: 2, stage: 3, reachVersion: 2, hpLeft: 4, outcome: 'defeat',
          achievedAt: '2026-12-28T00:00:00.000Z', updatedAt: '2026-12-28T00:00:00.000Z', schemaVersion: 1,
          synced: false, syncId: 'seed-sync-1', syncedAt: null,
        }],
      }));
      localStorage.setItem('clocktower.achievements.v1', JSON.stringify({
        schemaVersion: 1, updatedAt: '2026-12-28T00:00:00.000Z',
        unlocks: [{
          id: 'gear.rotorPerfect', bossId: 'gearknight', difficulty: 'impossible',
          unlockedAt: '2026-12-28T00:00:00.000Z', firstUnlockedAt: '2026-12-28T00:00:00.000Z',
          metric: { key: 'rotorInsideMs', value: 12000, threshold: 10000 },
          run: { survivalMs: 40000, cycle: 1, stage: 4, outcome: 'victory' }, schemaVersion: 1,
        }],
      }));
    } catch { /* noop */ }
  };
  const { context, page, errors } = await newPage({ kind: 'unsupported', init: seed });
  await openTitle(page);
  const text = await bodyText(page);
  const textNorm = text.replace(/\s+/g, ' ');
  const keys = await page.evaluate(() => window.__qaKeys());
  check('QA9-1 복원: 저장된 최고 기록(12초·2사이클 3단계) 표시 유지',
    textNorm.includes('12초') && textNorm.includes('2사이클 3단계'), { has12: textNorm.includes('12초'), hasReach: textNorm.includes('2사이클 3단계') });
  check('QA9-2 복원: 획득 히든 업적 1건만 노출(1/4·획득 이름), 미획득 3건 이름 비노출',
    text.includes('히든 업적 1/4') && text.includes('완벽한 톱니바퀴')
      && !text.includes('시간의 틈새') && !text.includes('사건의 지평선') && !text.includes('영원의 지배자'),
    { hiddenLine: text.match(/히든 업적[^\n]*/) ? text.match(/히든 업적[^\n]*/)[0] : null });
  check('QA9-3 복원: 안내 표시와 함께 저장 키 2개 외 추가 키 0(안내가 데이터를 바꾸지 않음)',
    text.includes(NOTICE_TITLE) && keys.length === 2 && keys.includes(REC_KEY) && keys.includes(ACH_KEY), keys);
  check('QA9-4 복원: 오류 0', errors.length === 0, errors.slice(0, 3));
  await shotNotice(page, 'title-unsupported-restored-1280.png');
  report.scenarios.qa9 = { keys, hiddenLine: text.match(/히든 업적[^\n]*/)?.[0] ?? null };
  await context.close();
}

// ═══ QA10. 4보스 결과·재도전·타이틀 복귀 (미지원) ═══
{
  const bossResults = {};
  for (const boss of ['chrono', 'gearknight', 'void', 'mirror']) {
    const { context, page, errors, dbRequests } = await newPage({ kind: 'unsupported' });
    await openTitle(page);
    await enterBoss(page, boss);
    const first = await driveVictory(page, boss);
    await page.evaluate(async () => { await window.__vt.settle(6); });
    await sleep(40);
    await page.evaluate(async () => { await window.__vt.settle(4); });
    const resultText = await bodyText(page);
    const noticeVisible = await page.locator('[role="note"]').isVisible().catch(() => false);
    const retryBtn = page.getByRole('button', { name: '다시 도전' });
    const titleBtn = page.getByRole('button', { name: '타이틀로', exact: true });
    const retryVisible = await retryBtn.isVisible().catch(() => false);
    const recRaw = await page.evaluate((k) => window.__qaRawGet(k), REC_KEY);
    const keySaved = recRaw !== null && recRaw.includes(`${boss}:normal:normal:survival`);
    const localRecordExpected = boss === 'void' || boss === 'mirror';
    // 크로노·기어 나이트의 비무한 승리는 기존에도 로컬 최고 기록(submitRun)을 쓰지 않는다(기존 동작 유지 확인).
    const savePathOk = localRecordExpected ? keySaved : !keySaved;
    await shot(page, `result-unsupported-${boss}-1280.png`);
    // 다시 도전 → 인트로 복귀
    let retryReset = false;
    if (retryVisible) {
      await retryBtn.click();
      await sleep(40);
      await page.evaluate(async () => { await window.__vt.settle(3); });
      retryReset = (await page.getByRole('button', { name: '다시 도전' }).isVisible().catch(() => false)) === false
        && (await page.getByRole('button', { name: '전투 시작' }).isVisible().catch(() => false));
    }
    // 두 번째 결과 → 타이틀로 복귀
    let backToTitle = false;
    if (retryReset) {
      await page.getByRole('button', { name: '전투 시작' }).click();
      await sleep(50);
      await page.evaluate(async () => { window.__vt.resetRefs(); await window.__vt.settle(3); window.__vt.pump(1); window.__vt.resetRefs(); });
      await driveVictory(page, boss);
      await page.evaluate(async () => { await window.__vt.settle(6); });
      await sleep(40);
      const n = await titleBtn.count();
      for (let i = n - 1; i >= 0; i -= 1) {
        if (await titleBtn.nth(i).isVisible()) { await titleBtn.nth(i).click({ timeout: 3000 }).catch(() => {}); break; }
      }
      await page.getByRole('button', { name: /보스 변경/ }).waitFor({ timeout: 12000 });
      await sleep(40);
      const t = await bodyText(page);
      backToTitle = t.includes('보스 변경') && t.includes(NOTICE_TITLE);
    }
    bossResults[boss] = {
      driven: first, victoryShown: resultText.includes('승리!'), noticeVisible,
      noticeText: resultText.includes(NOTICE_TITLE) && resultText.includes(NOTICE_BODY),
      retryVisible, retryReset, backToTitle, keySaved, localRecordExpected, savePathOk, dbBlocked: dbRequests.length, errors: errors.slice(0, 3),
    };
    check(`QA10 ${boss}: 결과 화면에 승리·안내 표시·기존 저장 경로 실행(미지원 동기/DB 시도)`,
      first.ok && resultText.includes('승리!') && noticeVisible && resultText.includes(NOTICE_TITLE) && resultText.includes(NOTICE_BODY) && savePathOk,
      { driven: first, noticeVisible, keySaved, localRecordExpected, savePathOk, dbBlocked: dbRequests.length });
    check(`QA10 ${boss}: 다시 도전(인트로 복귀)·타이틀로 복귀 정상`,
      retryVisible && retryReset && backToTitle, { retryVisible, retryReset, backToTitle });
    check(`QA10 ${boss}: 오류 0`, errors.length === 0, errors.slice(0, 3));
    await context.close();
  }
  report.scenarios.qa10 = bossResults;
}

// ═══ QA11. PC·모바일 320/390px — 가로 넘침·중요 버튼 가림 0 ═══
{
  const viewports = [
    { name: '320', width: 320, height: 568 },
    { name: '390', width: 390, height: 844 },
  ];
  const layout = {};
  for (const vp of viewports) {
    // 타이틀: 미지원/지원
    for (const kind of ['unsupported', 'normal']) {
      const { context, page, errors } = await newPage({ kind, viewport: { width: vp.width, height: vp.height } });
      await openTitle(page);
      const m = await layoutMetrics(page);
      const noticeThere = kind === 'unsupported' ? (m.notice !== null && m.notice.height > 0) : m.notice === null;
      const challenge = m.buttons.find((b) => b.text.includes('보스전 도전'));
      const ok = !m.horizontalOverflow && noticeThere && (kind === 'unsupported' ? (m.notice.left >= 0 && m.notice.right <= vp.width) : true);
      check(`QA11 타이틀 ${vp.name}px ${kind}: 가로 넘침 0·안내 상태 정상·도전 버튼 표시`,
        ok && Boolean(challenge) && challenge.rect.right <= vp.width + 1 && challenge.rect.left >= -1,
        { horizontalOverflow: m.horizontalOverflow, notice: m.notice, challenge: challenge?.rect, errors: errors.slice(0, 2) });
      await shotNotice(page, `title-${kind === 'unsupported' ? 'unsupported' : 'available'}-${vp.name}.png`);
      layout[`title-${kind}-${vp.name}`] = { horizontalOverflow: m.horizontalOverflow, scrollWidth: m.scrollWidth, notice: m.notice };
      await context.close();
    }
    // 4보스 결과 화면
    for (const boss of ['chrono', 'gearknight', 'void', 'mirror']) {
      const { context, page, errors } = await newPage({ kind: 'unsupported', viewport: { width: vp.width, height: vp.height } });
      await openTitle(page);
      await enterBoss(page, boss);
      await driveVictory(page, boss);
      await page.evaluate(async () => { await window.__vt.settle(6); });
      await sleep(40);
      const m = await layoutMetrics(page);
      const retry = m.buttons.find((b) => b.text === '다시 도전');
      const titleCandidates = m.buttons.filter((b) => b.text === '타이틀로');
      const titleBtn = titleCandidates.find((b) => b.topmost) ?? titleCandidates[titleCandidates.length - 1];
      const noticeOk = m.notice !== null && m.noticeInViewport && m.notice.left >= 0 && m.notice.right <= vp.width;
      const btnsOk = Boolean(retry && titleBtn && retry.inViewport && retry.topmost && titleBtn.inViewport && titleBtn.topmost
        && retry.rect.left >= -1 && retry.rect.right <= vp.width + 1 && retry.rect.top >= -1 && retry.rect.bottom <= vp.height + 1
        && titleBtn.rect.left >= -1 && titleBtn.rect.right <= vp.width + 1 && titleBtn.rect.top >= -1 && titleBtn.rect.bottom <= vp.height + 1);
      check(`QA11 결과 ${boss} ${vp.name}px: 가로 넘침 0·안내 온전히 보임·재도전/타이틀 버튼 가림 0`,
        !m.horizontalOverflow && noticeOk && btnsOk,
        { horizontalOverflow: m.horizontalOverflow, notice: m.notice, noticeInViewport: m.noticeInViewport, retry: retry?.rect, retryTop: retry?.topmost, titleBtn: titleBtn?.rect, titleTop: titleBtn?.topmost });
      await shot(page, `result-unsupported-${boss}-${vp.name}.png`);
      layout[`result-${boss}-${vp.name}`] = {
        horizontalOverflow: m.horizontalOverflow, scrollWidth: m.scrollWidth, vw: m.vw, vh: m.vh,
        notice: m.notice, noticeInViewport: m.noticeInViewport,
        retry: retry ? { rect: retry.rect, inViewport: retry.inViewport, topmost: retry.topmost } : null,
        titleBtn: titleBtn ? { rect: titleBtn.rect, inViewport: titleBtn.inViewport, topmost: titleBtn.topmost } : null,
        errors: errors.slice(0, 2),
      };
      await context.close();
    }
  }
  report.scenarios.qa11 = layout;
}

// ═══ QA12. 저장 요청·리스너·타이머 잔존 0 (진단 번들) ═══
{
  const diagDir = '/diag/index.html';
  // normal 타이틀 기준값
  const n = await newPage({ kind: 'normal' });
  await openTitle(n.page, diagDir);
  const normalState = await n.page.evaluate(() => ({
    ach: window.__subDiag.achCount(), rec: window.__subDiag.recCount(),
    locks: window.__lockCalls.slice(), keys: window.__qaKeys(),
    timers: window.__vt.timers.size, listeners: window.__listenerCount(), listenerTypes: window.__listenerTypes(),
  }));
  await n.context.close();
  // unsupported 타이틀
  const u = await newPage({ kind: 'unsupported' });
  await openTitle(u.page, diagDir);
  const unsupportedState = await u.page.evaluate(() => ({
    ach: window.__subDiag.achCount(), rec: window.__subDiag.recCount(),
    locks: window.__lockCalls.slice(), keys: window.__qaKeys(),
    timers: window.__vt.timers.size, listeners: window.__listenerCount(), listenerTypes: window.__listenerTypes(),
    notice: document.querySelectorAll('[role="note"]').length,
  }));
  check('QA12-1 구독자 수: 정상 지원 타이틀 1/1 유지·미지원 타이틀도 1/1(안내가 구독/리스너를 추가하지 않음)',
    normalState.ach === 1 && normalState.rec === 1 && unsupportedState.ach === 1 && unsupportedState.rec === 1,
    { normal: normalState, unsupported: unsupportedState });
  check('QA12-2 타이머·window 리스너 수: 미지원 안내 표시가 정상 지원 타이틀과 동일(신규 잔존 자원 0)',
    unsupportedState.timers === normalState.timers && unsupportedState.listeners === normalState.listeners,
    { normalTimers: normalState.timers, unsupportedTimers: unsupportedState.timers, normalListeners: normalState.listeners, unsupportedListeners: unsupportedState.listeners, normalTypes: normalState.listenerTypes, unsupportedTypes: unsupportedState.listenerTypes });
  check('QA12-3 미지원 타이틀: 락 요청 0·저장 키 0·안내 1개', unsupportedState.locks.length === 0 && unsupportedState.keys.length === 0 && unsupportedState.notice === 1,
    { locks: unsupportedState.locks, keys: unsupportedState.keys, notice: unsupportedState.notice });
  // 타이틀→기어 결과→타이틀 왕복 후 구독자/키 잔존
  const c = await newPage({ kind: 'unsupported' });
  await openTitle(c.page, diagDir);
  await enterBoss(c.page, 'gearknight');
  await driveStdVictory(c.page);
  await c.page.evaluate(async () => { await window.__vt.settle(6); });
  await sleep(40);
  await clickResultTitle(c.page);
  const cycleState = await c.page.evaluate(() => ({
    ach: window.__subDiag.achCount(), rec: window.__subDiag.recCount(), keys: window.__qaKeys(),
    timers: window.__vt.timers.size, notice: document.querySelectorAll('[role="note"]').length,
    locks: window.__lockCalls.slice(),
  }));
  check('QA12-4 타이틀→기어 결과→타이틀 왕복 후 구독자 1/1·추가 키 0·락 요청 0',
    cycleState.ach === 1 && cycleState.rec === 1 && cycleState.keys.every((k) => k === REC_KEY || k === ACH_KEY) && cycleState.locks.length === 0 && cycleState.notice === 1,
    cycleState);
  report.scenarios.qa12 = { normalState, unsupportedState, cycleState };
  await c.context.close();
}

report.summary = { passed, failed, total: passed + failed };
writeFileSync(join(OUT_DIR, 'p2-browser-qa.json'), JSON.stringify(report, null, 2));
console.log(`\n${failed === 0 ? '✓' : '✗'} P2 브라우저 QA: ${passed}/${passed + failed} 통과`);
await browser.close();
server.close();
process.exit(failed === 0 ? 0 : 1);
