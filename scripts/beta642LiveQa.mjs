// ===HEADER===
/**
 * Beta 6.4.2 라이브 실시간 스모크 + 저장 안내 경계 (GitHub Pages / Vercel, 실제 배포본) — CMD-20261225-029 P4 15항목.
 *
 * 실행:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   QA_SITE=pages  node scripts/beta642LiveQa.mjs
 *   QA_SITE=vercel node scripts/beta642LiveQa.mjs
 * 환경: QA_OUT(기본 docs/data/beta-642/live[/vercel]) · QA_URL
 *
 * 실시간: 타이틀 Beta 6.4.2·패치노트 4항·41항목·지연 0→1→1·정상 지원 안내 0·4보스 로스터/초상·4보스 전투 진입·BGM·5트랙 길이·모바일 320/390
 * 가상 rAF: 미지원 안내(타이틀·4보스 결과·320/390 넘침/버튼 접근성)·락 거부/타임아웃 무락 쓰기 0·손상/상위 스키마·히든 업적 비노출·연습 제외
 * 제약: 운영 DB 쓰기 차단·기록(쓰기 0 검증) · 결과·미지원 조건은 독립 브라우저 컨텍스트에 주입.
 */
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

const SITE = process.env.QA_SITE ?? 'pages';
const SITE_URL = process.env.QA_URL ?? (SITE === 'vercel' ? 'https://bbs-chrono.vercel.app/' : 'https://surerjw.github.io/BBS/');
const OUT = process.env.QA_OUT ?? (SITE === 'vercel' ? join('docs', 'data', 'beta-642', 'live', 'vercel') : join('docs', 'data', 'beta-642', 'live'));
const ORIGIN = new URL(SITE_URL).origin;

const EXPECT_VERSION = 'Beta 6.4.2';
const EXPECT_PREV = 'Beta 6.4.1';
const EXPECT_DATE = '2026.12.28 14:00 KST';
const EXPECT_TITLE = '기록 및 업적 저장 안내 개선';
const EXPECT_TAG = '안정성';
const PATCH_ITEMS = [
  '일부 브라우저에서 여러 탭을 동시에 사용하면 기록이나 업적이 유실될 수 있다는 안내를 추가했습니다.',
  '타이틀 화면과 보스전 결과 화면에서 저장 환경에 따른 안내를 확인할 수 있도록 개선했습니다.',
  '기록 및 업적 저장 방식과 기존 저장 상태 안내는 유지됩니다.',
  '기존 보스의 공격 패턴, 난이도, 판정, 음원 및 저장된 최고 기록은 변경되지 않았습니다.',
];
const NOTICE_TITLE = '기록 및 업적 저장 안내';
const NOTICE_BODY = '이 브라우저에서는 게임을 여러 탭에서 동시에 실행하면 기록이나 업적이 유실될 수 있습니다. 원활한 저장을 위해 게임을 한 탭에서만 이용해 주세요.';
const REC_KEY = 'clocktower.records.best.v1';
const REC_BACKUP = 'clocktower.records.best.v1.backup';
const ACH_KEY = 'clocktower.achievements.v1';
const ACH_BACKUP = 'clocktower.achievements.v1.backup';
const EXPECT_AUDIO = { 'chrono.mp3': 1393101, 'gearknight.mp3': 1393101, 'mirror.mp3': 950482, 'title.mp3': 1393101, 'void.mp3': 2148765 };
const PATCH_CHUNK_RE = /\/assets\/PatchNotesModal-[A-Za-z0-9_-]+\.js/;
const BATTLE_TITLE = {
  chrono: '시계탑의 관리자 크로노',
  gearknight: '기계 탑의 수호자 기어 나이트',
  void: '공허의 지배자 보이드',
  mirror: '거울의 수호자 미러',
};

const report = {
  site: SITE, baseUrl: SITE_URL, command: 'CMD-20261225-029 P4 live smoke', startedAt: new Date().toISOString(), httpStatus: null,
  consoleErrors: [], expectedEnvlessDbErrors: 0, failedRequests: [], dbWrites: [], dbGets: 0, blockedWrites: 0,
  patchChunkRequests: [], audioRequests: [], shots: [], checks: {}, details: {},
};
function check(name, ok, detail) {
  report.checks[name] = Boolean(ok);
  if (detail !== undefined) report.details[name] = detail;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 240)}`}`);
}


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
      const isAppLock = (name) => name === 'clocktower.records.best.v1' || name === 'clocktower.achievements.v1';
      navigator.locks.request = function (name, options, callback) {
        window.__lockCalls.push(name);
        window.__lockGate.calls.push(name);
        const gate = window.__lockGate;
        // 게이트는 기록·업적 저장 락에만 적용한다(Supabase auth 토큰 락 등 앱 외 락은 실동작에 맡긴다 — Pages env 빌드).
        if (!isAppLock(name)) return real(name, options, callback);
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

// ===HELPERS===
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitUntil(fn, timeoutMs = 5000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await fn()) return true;
    await sleep(20);
  }
  return fn();
}

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });

async function attachTracking(context, page, track) {
  page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith(ORIGIN)) return;
    const path = url.slice(ORIGIN.length);
    if (/\.js(\?|$)/.test(path)) track.js.push(path);
    if (PATCH_CHUNK_RE.test(path)) { track.patchChunk.push(path); report.patchChunkRequests.push(path); }
    if (/\.mp3(\?|$)/.test(path)) { track.audio.push(path); report.audioRequests.push({ path, site: SITE }); }
  });
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    // env-less 빌드(Vercel)에서 승리 기록의 선택적 DB 저장이 "미구성"으로 거부되는 기존 동작 — 네트워크 요청 0. 그 외 오류만 집계한다.
    if (/Supabase environment variables are not configured/.test(m.text())) { report.expectedEnvlessDbErrors = (report.expectedEnvlessDbErrors ?? 0) + 1; return; }
    report.consoleErrors.push(m.text().slice(0, 300));
  });
  page.on('pageerror', (e) => report.consoleErrors.push(String(e).slice(0, 300)));
  page.on('requestfailed', (req) => { if (!req.url().endsWith('favicon.svg')) report.failedRequests.push(`${req.method()} ${req.url()} · ${req.failure()?.errorText ?? ''}`); });
  page.on('response', (res) => {
    const url = res.url();
    if (url.includes('/rest/v1/')) {
      const method = res.request().method();
      if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) report.dbWrites.push(`${method} ${url} → ${res.status()}`);
      else if (method === 'GET') report.dbGets += 1;
    }
    if (res.status() >= 400 && !url.endsWith('favicon.svg')) report.failedRequests.push(`${res.request().method()} ${url} → ${res.status()}`);
  });
  await page.route('**/rest/v1/**', (route) => {
    const method = route.request().method();
    if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
      report.dbWrites.push(`BLOCKED ${method} ${route.request().url()}`);
      report.blockedWrites += 1;
      return route.abort();
    }
    return route.continue();
  });
  return context;
}

async function newRealPage(opts = {}) {
  const context = await browser.newContext({ viewport: opts.viewport ?? { width: 1280, height: 900 }, deviceScaleFactor: 1 });
  if (opts.init) await context.addInitScript(opts.init);
  const page = await context.newPage();
  const track = { js: [], patchChunk: [], audio: [] };
  await attachTracking(context, page, track);
  return { context, page, track };
}

async function newVtPage(opts = {}) {
  const context = await browser.newContext({ viewport: opts.viewport ?? { width: 1280, height: 900 }, deviceScaleFactor: 1 });
  await context.addInitScript(VIRTUAL_RUNTIME);
  await context.addInitScript(envInit(opts.kind ?? 'normal'));
  await context.addInitScript(() => { window.__lockGate = window.__lockGate || { mode: 'normal', pending: [], calls: [], release() {} }; });
  if (opts.init) await context.addInitScript(opts.init);
  // 테스트 컨텍스트의 운영 DB 무접촉: /rest/v1/** 요청을 네트워크로 보내지 않고 가짜 응답으로 처리(테스트 기록 제출 금지).
  await context.addInitScript(() => {
    const orig = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      if (/\/rest\/v1\//.test(url)) {
        const method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
        const body = method === 'GET' || method === 'HEAD' ? '[]' : '[]';
        return Promise.resolve(new Response(body, { status: method === 'GET' || method === 'HEAD' ? 200 : 201, headers: { 'content-type': 'application/json' } }));
      }
      return orig(input, init);
    };
  });
  const page = await context.newPage();
  const track = { js: [], patchChunk: [], audio: [] };
  await attachTracking(context, page, track);
  return { context, page, track };
}

async function openTitle(page) {
  await page.goto(SITE_URL, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /보스 변경/ }).waitFor({ timeout: 20000 });
  await sleep(80);
}
async function bodyText(page) { return page.evaluate(() => document.body.innerText); }
async function shot(page, name) {
  const file = join(OUT, `${name}.png`);
  await page.screenshot({ path: file, fullPage: false });
  report.shots.push({ name, file });
  return file;
}
async function shotNotice(page, name) {
  const note = page.locator('[role="note"]').first();
  if (await note.count() > 0 && await note.isVisible().catch(() => false)) {
    await note.scrollIntoViewIfNeeded().catch(() => {});
    await sleep(30);
  }
  return shot(page, name);
}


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

// ===MAIN===
try {
  const res = await fetch(SITE_URL, { redirect: 'follow' });
  report.httpStatus = res.status;
  check('http200', res.status === 200, res.status);

  // ═══ 1. 실시간 데스크톱: 타이틀 Beta 6.4.2·정상 지원 경고 0·패치노트·로스터·4보스 전투 진입·음원 ═══
  {
    const { context, page, track } = await newRealPage({ viewport: { width: 1280, height: 900 } });
    await page.goto(SITE_URL, { waitUntil: 'networkidle' });
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 20000 });
    await sleep(450);

    const titleText = await page.locator('body').innerText();
    report.details.titleExcerpt = titleText.slice(0, 300);
    check('titleHas642', titleText.includes(EXPECT_VERSION), { has642: titleText.includes('Beta 6.4.2') });
    check('titleNo641', !titleText.includes(EXPECT_PREV));
    check('titleNoGlitch', !/glitch|글리치/i.test(titleText));
    const normalNoteCount = await page.locator('[role="note"]').count();
    check('normalTitleNoNotice', normalNoteCount === 0 && !titleText.includes(NOTICE_TITLE) && !titleText.includes('여러 탭에서 동시에'), { normalNoteCount });

    const indexReq = track.js.find((p) => /\/assets\/index-[A-Za-z0-9_-]+\.js$/.test(p));
    report.details.indexChunk = indexReq ?? null;
    if (indexReq) {
      const idxTxt = await (await fetch(ORIGIN + indexReq)).text();
      report.details.index = { path: indexReq, bytes: Buffer.byteLength(idxTxt), sha256: createHash('sha256').update(idxTxt).digest('hex'), has642: idxTxt.includes('Beta 6.4.2'), has641: idxTxt.includes('Beta 6.4.1') };
      check('bundleHas642', idxTxt.includes('Beta 6.4.2') && !idxTxt.includes('Beta 6.4.1'));
    } else {
      check('bundleHas642', false, 'index chunk not seen');
    }
    await shot(page, '01-title-beta642');

    // 패치노트 — 지연 로딩 0 → 1 → 재열기 누적 1
    const chunkBeforeOpen = track.patchChunk.length;
    await page.getByRole('button', { name: '패치노트 열기' }).click();
    await page.getByRole('dialog').waitFor({ timeout: 10000 });
    await page.getByRole('dialog').getByText('Beta 6.4.2', { exact: true }).first().waitFor({ timeout: 15000 });
    await sleep(150);
    const modalText = await page.getByRole('dialog').innerText();
    const chunkAfterOpen = track.patchChunk.length;
    const versionsAll = modalText.match(/Beta \d+\.\d+\.\d+/g) ?? [];
    const versions = modalText.split('\n').map((l) => l.trim()).filter((l) => /^Beta \d+\.\d+\.\d+$/.test(l));
    const idx642 = modalText.indexOf('Beta 6.4.2');
    const idx641 = modalText.indexOf('Beta 6.4.1');
    const topSlice = idx642 >= 0 ? modalText.slice(idx642, idx641 > idx642 ? idx641 : idx642 + 1500) : '';
    report.details.patchTop = topSlice.slice(0, 800);
    report.details.patchVersionsTop5 = versions.slice(0, 5);
    report.details.patchVersionCount = versions.length;
    report.details.patchBetaMentions = versionsAll.length;
    check('patchLazyBeforeOpen0', chunkBeforeOpen === 0, chunkBeforeOpen);
    check('patchChunkAfterOpen1', chunkAfterOpen === 1, chunkAfterOpen);
    check('patchTopVersion', idx642 >= 0 && idx641 > idx642 && versions[0] === 'Beta 6.4.2' && versions[1] === 'Beta 6.4.1');
    check('patchTitle', topSlice.includes(EXPECT_TITLE));
    check('patchTag', topSlice.includes(EXPECT_TAG));
    check('patchDate', topSlice.includes(EXPECT_DATE) && /2026\.12\.28 \d{2}:\d{2} KST/.test(topSlice));
    check('patchItems', PATCH_ITEMS.every((t) => topSlice.includes(t)), PATCH_ITEMS.map((t) => topSlice.includes(t)));
    check('patchItemCount41', versions.length === 41 && versions[0] === 'Beta 6.4.2' && versions[1] === 'Beta 6.4.1' && versionsAll.length === 42, { count: versions.length, mentions: versionsAll.length });
    check('patchPrevDateKept', modalText.includes('2026.12.28 12:04 KST') && modalText.includes('2026.12.28 06:22 KST'));
    await shot(page, '02-patch-notes-beta642');
    await page.getByRole('button', { name: '패치노트 닫기' }).click();
    await sleep(200);
    await page.getByRole('button', { name: '패치노트 열기' }).click();
    await page.getByRole('dialog').waitFor({ timeout: 10000 });
    await sleep(150);
    check('patchLazySingle', track.patchChunk.length === 1, track.patchChunk.length);
    await page.getByRole('button', { name: '패치노트 닫기' }).click();
    await sleep(200);

    // 4보스 로스터·초상·Glitch 0
    await page.getByRole('button', { name: /보스 변경/ }).click();
    await page.getByText('보스 선택').waitFor({ timeout: 10000 });
    await sleep(200);
    const rosterText = await page.locator('body').innerText();
    const rosterNames = ['크로노', '기어 나이트', '보이드', '미러'].map((n) => rosterText.includes(n));
    const rosterMedia = await page.evaluate(() => ({ imgs: document.querySelectorAll('img').length, canvases: document.querySelectorAll('canvas').length }));
    report.details.rosterMedia = rosterMedia;
    check('roster4', rosterNames.every(Boolean), rosterNames);
    check('rosterNoGlitch', !/glitch|글리치/i.test(rosterText) && (await page.evaluate(() => typeof window.__glitchBattle === 'undefined')));
    check('rosterPortraits', rosterMedia.imgs + rosterMedia.canvases > 0, rosterMedia);
    await shot(page, '03-boss-roster-beta642');

    // 4보스 전투 진입·BGM(실시간) — 각 보스 기본 난이도로 진입 후 타이틀 복귀
    const battleResults = {};
    for (const boss of ['chrono', 'gearknight', 'void', 'mirror']) {
      if (!(await page.getByText('보스 선택').isVisible().catch(() => false))) {
        await page.getByRole('button', { name: /보스 변경/ }).click();
        await page.getByText('보스 선택').waitFor({ timeout: 10000 });
        await sleep(150);
      }
      await page.locator('button', { hasText: BOSS_CARDS[boss] }).first().click();
      await sleep(120);
      const normalBtn = page.locator('button', { hasText: '보통' }).first();
      if (await normalBtn.count()) { await normalBtn.click().catch(() => {}); await sleep(80); }
      await page.getByRole('button', { name: /보스전 도전/ }).click();
      await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 15000 });
      await sleep(80);
      await page.getByRole('button', { name: '전투 시작' }).click();
      await sleep(750);
      const bt = await page.locator('body').innerText();
      const canvasCount = await page.locator('canvas').count();
      const entered = bt.includes(BATTLE_TITLE[boss]) && canvasCount > 0 && !/glitch|글리치/i.test(bt);
      battleResults[boss] = { entered, canvasCount };
      if (boss === 'mirror') await shot(page, '04-mirror-battle-beta642');
      // 타이틀로 복귀
      await page.getByRole('button', { name: '타이틀로' }).first().click();
      await sleep(220);
      const armed = page.getByRole('button', { name: '기록 없이 나가기' });
      if (await armed.count()) { if (await armed.first().isVisible().catch(() => false)) await armed.first().click(); }
      await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
      await sleep(300);
    }
    report.details.battleResults = battleResults;
    check('fourBossBattleEnter', Object.values(battleResults).every((b) => b.entered), battleResults);

    const battleAudio = track.audio.slice();
    const bgmBoss = ['chrono', 'gearknight', 'void', 'mirror'].map((b) => battleAudio.some((p) => p.endsWith(`/audio/${b}.mp3`)));
    report.details.battleAudio = battleAudio;
    check('fourBossBgmRequested', bgmBoss.every(Boolean), bgmBoss);

    // 음원 5트랙 크기·디코드 길이
    const audio = await page.evaluate(async () => {
      const out = {};
      const ctx = new AudioContext();
      for (const name of ['chrono.mp3', 'gearknight.mp3', 'mirror.mp3', 'title.mp3', 'void.mp3']) {
        try {
          const r = await fetch(new URL(`audio/${name}`, location.href).href);
          const buf = await r.arrayBuffer();
          let duration = null;
          try { duration = Math.round((await ctx.decodeAudioData(buf.slice(0))).duration * 100) / 100; } catch { duration = null; }
          out[name] = { status: r.status, bytes: buf.byteLength, duration };
        } catch (e) { out[name] = { error: String(e) }; }
      }
      await ctx.close().catch(() => {});
      return out;
    });
    report.details.audio = audio;
    check('audio5Sizes', Object.entries(EXPECT_AUDIO).every(([k, v]) => audio[k]?.bytes === v), audio);
    check('audio5Durations', ['chrono.mp3', 'gearknight.mp3', 'mirror.mp3', 'title.mp3', 'void.mp3'].every((k) => typeof audio[k]?.duration === 'number' && audio[k].duration > 0));
    check('mirrorDuration5935', Math.abs((audio['mirror.mp3']?.duration ?? 0) - 59.35) <= 0.05, audio['mirror.mp3']?.duration);
    check('gearDuration87', Math.abs((audio['gearknight.mp3']?.duration ?? 0) - 87) <= 0.1, audio['gearknight.mp3']?.duration);
    await context.close();
  }

  // ═══ 2. 실시간 모바일 320/390 타이틀(정상 지원) — 넘침 0·경고 0 ═══
  for (const vp of [{ name: '320', width: 320, height: 568 }, { name: '390', width: 390, height: 844 }]) {
    const { context, page } = await newRealPage({ viewport: { width: vp.width, height: vp.height } });
    await page.goto(SITE_URL, { waitUntil: 'networkidle' });
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 20000 });
    await sleep(300);
    const m = await page.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth, has642: document.body.innerText.includes('Beta 6.4.2'), notes: document.querySelectorAll('[role="note"]').length }));
    report.details[`mobileTitle${vp.name}`] = m;
    check(`mobileTitleNoOverflow${vp.name}`, m.scrollW <= m.innerW + 1 && m.notes === 0 && m.has642, m);
    if (vp.name === '390') await shot(page, '05-mobile-390-title-beta642');
    await context.close();
  }

  // ═══ 3. 미지원 환경(가상 rAF): 타이틀 안내·4보스 결과 안내 ═══
  {
    const { context, page } = await newVtPage({ kind: 'unsupported' });
    await openTitle(page);
    const text = await bodyText(page);
    const keys = await page.evaluate(() => window.__qaKeys());
    const noteCount = await page.locator('[role="note"]').count();
    const lockEnv = await page.evaluate(() => typeof navigator.locks);
    check('unsupportedTitleNotice', lockEnv === 'undefined' && text.includes(NOTICE_TITLE) && text.includes(NOTICE_BODY) && noteCount === 1, { lockEnv, noteCount });
    check('unsupportedTitleNoKeys', keys.length === 0, keys);
    await shotNotice(page, '06-title-unsupported-notice-beta642');
    report.details.unsupportedTitle = { lockEnv, keys, noteCount };
    await context.close();
  }

  const unsupportedResult = {};
  for (const boss of ['chrono', 'gearknight', 'void', 'mirror']) {
    const { context, page } = await newVtPage({ kind: 'unsupported' });
    await openTitle(page);
    await enterBoss(page, boss);
    const first = await driveVictory(page, boss);
    await page.evaluate(async () => { await window.__vt.settle(6); });
    await sleep(40);
    await page.evaluate(async () => { await window.__vt.settle(4); });
    const resultText = await bodyText(page);
    const noticeVisible = await page.locator('[role="note"]').isVisible().catch(() => false);
    const ok = first.ok && resultText.includes('승리!') && noticeVisible && resultText.includes(NOTICE_TITLE) && resultText.includes(NOTICE_BODY);
    unsupportedResult[boss] = { driven: first, victory: resultText.includes('승리!'), noticeVisible, noticeText: resultText.includes(NOTICE_TITLE) && resultText.includes(NOTICE_BODY) };
    if (boss === 'gearknight') await shot(page, '07-result-unsupported-gearknight-beta642');
    check(`unsupportedResultNotice_${boss}`, ok, unsupportedResult[boss]);
    await context.close();
  }
  report.details.unsupportedResult = unsupportedResult;

  // ═══ 4. 미지원 모바일 320/390: 타이틀·4보스 결과 가로 넘침 0·안내 온전·버튼 접근성 ═══
  for (const vp of [{ name: '320', width: 320, height: 568 }, { name: '390', width: 390, height: 844 }]) {
    for (const kind of ['unsupported', 'normal']) {
      const { context, page } = await newVtPage({ kind, viewport: { width: vp.width, height: vp.height } });
      await openTitle(page);
      const m = await layoutMetrics(page);
      const noticeThere = kind === 'unsupported' ? (m.notice !== null && m.notice.height > 0 && m.notice.left >= 0 && m.notice.right <= vp.width) : m.notice === null;
      const challenge = m.buttons.find((b) => b.text.includes('보스전 도전'));
      const ok = !m.horizontalOverflow && noticeThere && Boolean(challenge) && challenge.rect.right <= vp.width + 1 && challenge.rect.left >= -1;
      check(`mobileTitle${vp.name}_${kind}`, ok, { horizontalOverflow: m.horizontalOverflow, notice: m.notice, challenge: challenge?.rect });
      if (kind === 'unsupported' && vp.name === '320') await shotNotice(page, '08-mobile-320-title-unsupported-beta642');
      await context.close();
    }
    let allResultsOk = true;
    const layouts = {};
    for (const boss of ['chrono', 'gearknight', 'void', 'mirror']) {
      const { context, page } = await newVtPage({ kind: 'unsupported', viewport: { width: vp.width, height: vp.height } });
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
      const ok = !m.horizontalOverflow && noticeOk && btnsOk;
      if (!ok) allResultsOk = false;
      layouts[boss] = { ok, horizontalOverflow: m.horizontalOverflow, noticeInViewport: m.noticeInViewport, retry: retry?.rect, titleBtn: titleBtn?.rect };
      if (boss === 'gearknight' && vp.name === '320') await shot(page, '09-mobile-320-result-unsupported-beta642');
      await context.close();
    }
    report.details[`unsupportedResultMobile${vp.name}`] = layouts;
    check(`unsupportedResultMobile${vp.name}`, allResultsOk, layouts);
  }

  // ═══ 5. 락 거부·타임아웃 — 저장 보류 안내·무락 쓰기 0·미지원 안내 미표시 ═══
  {
    const PENDING_HINT = '탭을 닫기 전에 저장이 완료되어야 합니다. 저장되지 않은 업적은 복원되지 않을 수 있습니다.';
    // 5a: 락 거부
    {
      const { context, page } = await newVtPage({ kind: 'normal' });
      await openTitle(page);
      await page.evaluate(() => { window.__lockGate.mode = 'reject'; });
      await enterBoss(page, 'gearknight', { difficulty: '불가능' });
      await driveGearVictory(page);
      await page.evaluate(async () => { await window.__vt.settle(6); });
      await sleep(140);
      const gearText = await bodyText(page);
      const achPart = gearText.includes('업적 저장 대기 중') && gearText.includes(PENDING_HINT) && !gearText.includes(NOTICE_TITLE);
      const achRaw0 = await page.evaluate((k) => window.__qaRawGet(k), ACH_KEY);
      await clickResultTitle(page);
      const titleText = await bodyText(page);
      await enterBoss(page, 'void', { difficulty: '보통' });
      await driveStdVictory(page);
      await page.evaluate(async () => { await window.__vt.settle(6); });
      await sleep(140);
      const text = await bodyText(page);
      const recRaw = await page.evaluate((k) => window.__qaRawGet(k), REC_KEY);
      const achRaw = await page.evaluate((k) => window.__qaRawGet(k), ACH_KEY);
      const locks = await page.evaluate(() => window.__lockCalls.slice());
      check('lockRejectNoLocklessWrite', recRaw === null && achRaw === null && achRaw0 === null && locks.includes(REC_KEY) && locks.includes(ACH_KEY), { locks });
      check('lockRejectPendingNotice', achPart && titleText.includes('업적 저장 대기 중') && !text.includes(NOTICE_TITLE), { achPart, titlePending: titleText.includes('업적 저장 대기 중') });
      await context.close();
    }
    // 5b: 락 타임아웃
    {
      const { context, page } = await newVtPage({ kind: 'normal' });
      await openTitle(page);
      await page.evaluate(() => { window.__lockGate.mode = 'timeout'; });
      await enterBoss(page, 'gearknight', { difficulty: '불가능' });
      await driveGearVictory(page);
      await page.evaluate(async () => { await window.__vt.settle(6); });
      await sleep(30);
      await page.evaluate(async () => { window.__vt.pump(70); await window.__vt.settle(8); });
      await sleep(60);
      const gearText = await bodyText(page);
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
      check('lockTimeoutNoLocklessWrite', recRaw === null && achRaw === null && locks.includes(REC_KEY) && locks.includes(ACH_KEY), { locks });
      check('lockTimeoutPendingNotice', achPart && !text.includes(NOTICE_TITLE), { achPart });
      await context.close();
    }
  }

  // ═══ 6. 손상 원본 백업·상위 스키마 읽기 전용 유지 ═══
  {
    const seedCorrupt = () => {
      try {
        localStorage.setItem('clocktower.records.best.v1', '{broken-json');
        localStorage.setItem('clocktower.achievements.v1', '{bad-unlock-json');
      } catch { /* noop */ }
    };
    const a = await newVtPage({ kind: 'unsupported', init: seedCorrupt });
    await openTitle(a.page);
    const textA = await bodyText(a.page);
    const recRaw = await a.page.evaluate((k) => window.__qaRawGet(k), REC_KEY);
    const recBackup = await a.page.evaluate((k) => window.__qaRawGet(k), REC_BACKUP);
    const achRaw = await a.page.evaluate((k) => window.__qaRawGet(k), ACH_KEY);
    const achBackup = await a.page.evaluate((k) => window.__qaRawGet(k), ACH_BACKUP);
    check('corruptBackupPreserved', recRaw === '{broken-json' && recBackup === '{broken-json' && achRaw === '{bad-unlock-json' && achBackup === '{bad-unlock-json' && textA.includes('기록을 읽지 못했습니다. 원본은 백업에 보관했습니다.') && textA.includes(NOTICE_TITLE), { recBackup, achBackup });
    await a.context.close();

    const upperRaw = JSON.stringify({ schemaVersion: 2, updatedAt: '2026-12-28T00:00:00.000Z', records: [] });
    const seedUpper = `try { localStorage.setItem('clocktower.records.best.v1', ${JSON.stringify(upperRaw)}); } catch (e) {}`;
    const c = await newVtPage({ kind: 'normal', init: seedUpper });
    await openTitle(c.page);
    const textC = await bodyText(c.page);
    const rawC = await c.page.evaluate((k) => window.__qaRawGet(k), REC_KEY);
    const locksC = await c.page.evaluate(() => window.__lockCalls.slice());
    const appLocksC = locksC.filter((n) => n === REC_KEY || n === ACH_KEY);
    check('upperSchemaReadOnly', textC.includes('더 새로운 버전에서 저장된 기록입니다. 이 버전에서는 읽기만 합니다.') && rawC === upperRaw && appLocksC.length === 0 && !textC.includes(NOTICE_TITLE), { appLocksC, rawSame: rawC === upperRaw });
    await c.context.close();
  }

  // ═══ 7. 기록 복원·미획득 히든 업적 비노출 ═══
  {
    const seed = () => {
      try {
        localStorage.setItem('clocktower.records.best.v1', JSON.stringify({
          schemaVersion: 1, updatedAt: '2026-12-28T00:00:00.000Z',
          records: [{
            key: 'chrono:endless:impossible:survival', bossId: 'chrono', mode: 'endless', difficulty: 'impossible', metric: 'survival',
            survivalMs: 12345, survivalSeconds: 12, cycle: 2, stage: 3, reachVersion: 2, hpLeft: 4, outcome: 'defeat',
            achievedAt: '2026-12-28T00:00:00.000Z', updatedAt: '2026-12-28T00:00:00.000Z', schemaVersion: 1, synced: false, syncId: 'seed-sync-1', syncedAt: null,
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
    const { context, page } = await newVtPage({ kind: 'unsupported', init: seed });
    await openTitle(page);
    const text = await bodyText(page);
    const textNorm = text.replace(/\s+/g, ' ');
    const keys = await page.evaluate(() => window.__qaKeys());
    check('hiddenAchievementNotExposed', text.includes('히든 업적 1/4') && text.includes('완벽한 톱니바퀴')
      && !text.includes('시간의 틈새') && !text.includes('사건의 지평선') && !text.includes('영원의 지배자'), { hiddenLine: text.match(/히든 업적[^\n]*/)?.[0] ?? null });
    check('recordRestore', textNorm.includes('12초') && textNorm.includes('2사이클 3단계'), { has12: textNorm.includes('12초'), hasReach: textNorm.includes('2사이클 3단계') });
    check('restoreKeysUnchanged', text.includes(NOTICE_TITLE) && keys.length === 2 && keys.includes(REC_KEY) && keys.includes(ACH_KEY), keys);
    await context.close();
  }

  // ═══ 8. 연습 모드 결과 — 미지원 안내 미표시 ═══
  {
    const { context, page } = await newVtPage({ kind: 'unsupported' });
    await openTitle(page);
    await page.getByRole('button', { name: /패턴 연습/ }).click();
    await page.getByRole('heading', { name: '패턴 연습' }).waitFor({ timeout: 10000 });
    await sleep(120);
    await page.getByRole('button', { name: '기어 나이트', exact: true }).click();
    await sleep(120);
    const patBtn = page.locator('button', { hasText: '회전기어' }).first();
    if (await patBtn.count()) await patBtn.click();
    await sleep(80);
    await page.getByRole('button', { name: /기본형/ }).first().click();
    const startBtn = page.getByRole('button', { name: /연습 시작|전투 시작/ }).first();
    await startBtn.waitFor({ timeout: 15000 });
    await sleep(60);
    await startBtn.click();
    await sleep(120);
    await page.evaluate(async () => { window.__vt.resetRefs(); await window.__vt.settle(3); window.__vt.pump(1); window.__vt.resetRefs(); });
    await driveStdVictory(page);
    await page.evaluate(async () => { await window.__vt.settle(6); });
    await sleep(60);
    const text = await bodyText(page);
    const noteCount = await page.locator('[role="note"]').count();
    check('practiceNoNotice', !text.includes(NOTICE_TITLE) && noteCount === 0, { noteCount, victory: text.includes('승리!') });
    report.details.practice = { victory: text.includes('승리!'), noteCount };
    await context.close();
  }

  // ═══ 종합 ═══
  check('consoleErrorsZero', report.consoleErrors.length === 0, report.consoleErrors.slice(0, 5));
  check('failedRequestsZero', report.failedRequests.length === 0, report.failedRequests.slice(0, 5));
  check('dbWritesZero', report.dbWrites.length === 0 && report.blockedWrites === 0, { dbWrites: report.dbWrites, blocked: report.blockedWrites, dbGets: report.dbGets });
  check('glitchZero', report.checks.titleNoGlitch && report.checks.rosterNoGlitch);

  report.required = [
    'http200', 'titleHas642', 'titleNo641', 'titleNoGlitch', 'normalTitleNoNotice', 'bundleHas642',
    'patchLazyBeforeOpen0', 'patchChunkAfterOpen1', 'patchTopVersion', 'patchTitle', 'patchTag', 'patchDate', 'patchItems', 'patchItemCount41', 'patchPrevDateKept', 'patchLazySingle',
    'roster4', 'rosterNoGlitch', 'rosterPortraits', 'fourBossBattleEnter', 'fourBossBgmRequested',
    'audio5Sizes', 'audio5Durations', 'mirrorDuration5935', 'gearDuration87',
    'mobileTitleNoOverflow320', 'mobileTitleNoOverflow390',
    'unsupportedTitleNotice', 'unsupportedTitleNoKeys',
    'unsupportedResultNotice_chrono', 'unsupportedResultNotice_gearknight', 'unsupportedResultNotice_void', 'unsupportedResultNotice_mirror',
    'mobileTitle320_unsupported', 'mobileTitle320_normal', 'mobileTitle390_unsupported', 'mobileTitle390_normal',
    'unsupportedResultMobile320', 'unsupportedResultMobile390',
    'lockRejectNoLocklessWrite', 'lockRejectPendingNotice', 'lockTimeoutNoLocklessWrite', 'lockTimeoutPendingNotice',
    'corruptBackupPreserved', 'upperSchemaReadOnly',
    'hiddenAchievementNotExposed', 'recordRestore', 'restoreKeysUnchanged',
    'practiceNoNotice',
    'consoleErrorsZero', 'failedRequestsZero', 'dbWritesZero', 'glitchZero',
  ];
  report.failed = report.required.filter((k) => !report.checks[k]);
  report.ok = report.failed.length === 0;
  report.finishedAt = new Date().toISOString();
  writeFileSync(join(OUT, 'live-qa.json'), JSON.stringify(report, null, 2));
  console.log(SITE, JSON.stringify({ ok: report.ok, failed: report.failed, checksPass: `${report.required.filter((k) => report.checks[k]).length}/${report.required.length}`, dbWrites: report.dbWrites.length, dbGets: report.dbGets, consoleErrors: report.consoleErrors.slice(0, 3), failedRequests: report.failedRequests.slice(0, 3), shots: report.shots.length }));
} catch (e) {
  report.error = String(e).slice(0, 500);
  report.ok = false;
  writeFileSync(join(OUT, 'live-qa.json'), JSON.stringify(report, null, 2));
  console.error(SITE, 'ERROR', String(e).slice(0, 600));
  process.exitCode = 1;
}
await browser.close();
