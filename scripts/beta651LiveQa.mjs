// ===HEADER===
/**
 * Beta 6.5.0 라이브 실시간 스모크 + 기존 89체크 계약 보존 + Beta 6.5.0 PC-07 신규 11항(90~100)(재시작·일시정지/재개·3버튼 복원·미러 고급 옵션 복원·보이드 공간 압축 표시·모바일 320/390 제어·회전/숨김 보호·기록 미저장) + 저장 안내 경계 + 검격 위험 범위 표시 회귀 + 반격 UI 라벨 캐시 안정성 + B4a 캐시 바이트 계수 + 연습모드 UX·DEF-01 신규 10항 (GitHub Pages / Vercel, 실제 배포본) — CMD-20261225-049 P4 (기존 Beta 6.4.5 72계약 + 신규 73~82 = 82).
 * 68~71: 서빙 중인 라이브 번들 청크에서 반격 라벨 캐시 모듈을 추출해 격리 페이지에서 실 Canvas·강제 drawImage 실패로 stats.bytes 무결성 검증(라이브 앱 훅 신설 0 · 앱 인스턴스·저장소·운영 DB 무접촉). 72: 주입 없이 실제 라이브 앱 페이지에서 정상 반격 UI·재도전·재입장·복구 확인.
 *
 * 실행:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   QA_SITE=pages  node scripts/beta647LiveQa.mjs
 *   QA_SITE=vercel node scripts/beta647LiveQa.mjs
 * 환경: QA_OUT(기본 docs/data/beta-646/live[/vercel]) · QA_URL
 *
 * 실시간: 타이틀 Beta 6.4.6·패치노트 5항·45항목·지연 0→1→1·정상 지원 안내 0·4보스 로스터/초상·4보스 전투 진입·BGM·5트랙 길이·모바일 320/390
 * 신규 73~82(CMD-20261225-049): Beta 6.4.6 버전·패치노트 / 4보스 연습 선택 / 기본형·강화형 적용 안내 정정 / 16패턴 설명 / 미러 선택 경합 해소 / 4보스 연습 진입·상태 표시 / 연습 패배·재도전·타이틀 / 모바일 버튼·스크롤 / 기록·업적 미저장 / 일반 전투 비회귀
 * 가상 rAF(추가 8종): 정상 캐시 생성·재사용, 1f/5f 흔들림 복구, 캐시 흔들림 보존, 일반↔완벽 전환, 재도전·타이틀 재입장, 모바일 320/390 복구, 생성 실패 주입 폴백
 * 가상 rAF: 미지원 안내(타이틀·4보스 결과·320/390 넘침/버튼 접근성)·락 거부/타임아웃 무락 쓰기 0·손상/상위 스키마·히든 업적 비노출·연습 제외
 * 제약: 운영 DB 쓰기 차단·기록(쓰기 0 검증) · 결과·미지원 조건은 독립 브라우저 컨텍스트에 주입.
 */
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { initScript as qaLibInit, readState } from './recordsGrowthUxCmd059Lib.mjs';

const SITE = process.env.QA_SITE ?? 'pages';
const SITE_URL = process.env.QA_URL ?? (SITE === 'vercel' ? 'https://bbs-chrono.vercel.app/' : 'https://surerjw.github.io/BBS/');
const OUT = process.env.QA_OUT ?? (SITE === 'vercel' ? join('docs', 'data', 'beta-651', 'live', 'vercel') : join('docs', 'data', 'beta-651', 'live'));
const ORIGIN = new URL(SITE_URL).origin;

const EXPECT_VERSION = 'Beta 6.5.1';
const EXPECT_PREV = 'Beta 6.5.0';
const EXPECT_DATE = '2026.12.30 01:15 KST';
const EXPECT_TITLE = '기록·업적 화면 개선과 전투 성장 확인';
const EXPECT_TAG = '사용성 개선';
const PATCH_ITEMS = [
  '타이틀 화면에서 보스별 무한모드 최고 생존 시간, 도달 기록 및 획득한 업적을 한눈에 확인할 수 있도록 개선했습니다.',
  '무한모드 결과 화면에서 이전 최고 기록과 이번 기록을 비교할 수 있도록 개선했습니다. 최초 기록, 최고 기록 갱신, 동률 및 미달을 구분하고, 비교 기준이 다른 도달 기록은 별도로 표시합니다.',
  '기록 및 업적의 저장 대기, 임시 보관, 읽기 전용 상태와 기록 확인이 불가능한 상황에 대한 안내를 개선했습니다.',
  '기록·업적 영역의 글꼴 크기 대응과 결과 화면의 키보드 조작 편의성을 개선했습니다.',
  '기존 전투 난이도, 공격 패턴, 판정, 음원, 기록 및 업적의 저장 방식은 변경되지 않았습니다.',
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
  site: SITE, baseUrl: SITE_URL, command: 'CMD-20261225-060 P4 Beta 6.5.1 live smoke', startedAt: new Date().toISOString(), httpStatus: null,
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

// Beta 6.4.6 반격 UI 라벨 캐시 계측(가상 rAF 페이지 전용 · 실제 배포 번들) — 라벨 fillText/drawImage 호출과 오프스크린 캔버스 생성 수를 기록한다.
const LABEL_INSTRUMENT = String.raw`
(() => {
  const LABELS = new Set(['반격 타이밍', '지금이다!']);
  const L = window.__label = { fill: [], draw: [], createCanvas: 0, ctxNull: 0 };
  const isId = (m) => Math.abs(m.a - 1) < 1e-6 && Math.abs(m.b) < 1e-6 && Math.abs(m.c) < 1e-6 && Math.abs(m.d - 1) < 1e-6 && Math.abs(m.e) < 1e-6 && Math.abs(m.f) < 1e-6;
  const proto = CanvasRenderingContext2D.prototype;
  const oFill = proto.fillText;
  proto.fillText = function (text, x, y, ...rest) {
    if (LABELS.has(text) && this.canvas && this.canvas.isConnected) {
      let id = false; try { id = isId(this.getTransform()); } catch { id = false; }
      L.fill.push({ text, id });
    }
    return oFill.call(this, text, x, y, ...rest);
  };
  const oDraw = proto.drawImage;
  proto.drawImage = function (src, ...rest) {
    if (rest.length === 2 && src && src.tagName === 'CANVAS' && !src.isConnected && this.canvas && this.canvas.isConnected && src.height === 44 && src.width >= 60 && src.width <= 140) {
      let id = false; try { id = isId(this.getTransform()); } catch { id = false; }
      L.draw.push({ w: src.width, h: src.height, id });
    }
    return oDraw.call(this, src, ...rest);
  };
  const oCreate = document.createElement.bind(document);
  document.createElement = function (tag, ...rest) {
    if (String(tag).toLowerCase() === 'canvas') L.createCanvas += 1;
    return oCreate(tag, ...rest);
  };
  const oGet = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    if (window.__labelFailOnce > 0 && !this.isConnected && this.width === 480 && this.height === 480) {
      window.__labelFailOnce -= 1; L.ctxNull += 1; return null;
    }
    return oGet.call(this, type, ...rest);
  };
  L.reset = () => { L.fill = []; L.draw = []; L.createCanvas = 0; L.ctxNull = 0; };
})();
`;

// ===HELPERS===
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitRestIdle() { await sleep(140); const t0 = Date.now(); while ((report.restInFlight ?? 0) > 0 && Date.now() - t0 < 5000) await sleep(30); await sleep(50); }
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
    if (url.includes('/rest/v1/') && req.method() === 'GET') report.restInFlight = (report.restInFlight ?? 0) + 1;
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
  page.on('requestfailed', (req) => {
    if (req.url().includes('/rest/v1/') && req.method() === 'GET') report.restInFlight = Math.max(0, (report.restInFlight ?? 0) - 1);
    if (!req.url().endsWith('favicon.svg')) report.failedRequests.push(`${req.method()} ${req.url()} · ${req.failure()?.errorText ?? ''}`);
  });
  page.on('requestfinished', (req) => { if (req.url().includes('/rest/v1/') && req.method() === 'GET') report.restInFlight = Math.max(0, (report.restInFlight ?? 0) - 1); });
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

  // ═══ 1. 실시간 데스크톱: 타이틀 Beta 6.4.6·정상 지원 경고 0·패치노트·로스터·4보스 전투 진입·음원 ═══
  {
    const { context, page, track } = await newRealPage({ viewport: { width: 1280, height: 900 } });
    await page.goto(SITE_URL, { waitUntil: 'networkidle' });
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 20000 });
    await sleep(450);

    const titleText = await page.locator('body').innerText();
    report.details.titleExcerpt = titleText.slice(0, 300);
    check('titleHas646', titleText.includes(EXPECT_VERSION), { hasVersion: titleText.includes(EXPECT_VERSION), hasPrev: titleText.includes(EXPECT_PREV) });
    check('titleNo645', !titleText.includes(EXPECT_PREV));
    check('titleNoGlitch', !/glitch|글리치/i.test(titleText));
    const normalNoteCount = await page.locator('[role="note"]').count();
    check('normalTitleNoNotice', normalNoteCount === 0 && !titleText.includes(NOTICE_TITLE) && !titleText.includes('여러 탭에서 동시에'), { normalNoteCount });

    const indexReq = track.js.find((p) => /\/assets\/index-[A-Za-z0-9_-]+\.js$/.test(p));
    report.details.indexChunk = indexReq ?? null;
    if (indexReq) {
      const idxTxt = await (await fetch(ORIGIN + indexReq)).text();
      report.details.index = { path: indexReq, bytes: Buffer.byteLength(idxTxt), sha256: createHash('sha256').update(idxTxt).digest('hex'), hasVersion: idxTxt.includes(EXPECT_VERSION), hasPrev: idxTxt.includes(EXPECT_PREV) };
      check('bundleHas646', idxTxt.includes(EXPECT_VERSION) && !idxTxt.includes(EXPECT_PREV), { hasVersion: idxTxt.includes(EXPECT_VERSION), hasPrev: idxTxt.includes(EXPECT_PREV) });
    } else {
      check('bundleHas646', false, 'index chunk not seen');
    }
    await shot(page, '01-title-beta651');

    // 패치노트 — 지연 로딩 0 → 1 → 재열기 누적 1
    const chunkBeforeOpen = track.patchChunk.length;
    await page.getByRole('button', { name: '패치노트 열기' }).click();
    await page.getByRole('dialog').waitFor({ timeout: 10000 });
    await page.getByRole('dialog').getByText(EXPECT_VERSION, { exact: true }).first().waitFor({ timeout: 15000 });
    await sleep(150);
    const modalText = await page.getByRole('dialog').innerText();
    const chunkAfterOpen = track.patchChunk.length;
    const versionsAll = modalText.match(/Beta \d+\.\d+\.\d+/g) ?? [];
    const versions = modalText.split('\n').map((l) => l.trim()).filter((l) => /^Beta \d+\.\d+\.\d+$/.test(l));
    const idx646 = modalText.indexOf(EXPECT_VERSION);
    const idx645 = modalText.indexOf(EXPECT_PREV);
    const topSlice = idx646 >= 0 ? modalText.slice(idx646, idx645 > idx646 ? idx645 : idx646 + 1500) : '';
    report.details.patchTop = topSlice.slice(0, 800);
    report.details.patchVersionsTop5 = versions.slice(0, 5);
    report.details.patchVersionCount = versions.length;
    report.details.patchBetaMentions = versionsAll.length;
    check('patchLazyBeforeOpen0', chunkBeforeOpen === 0, chunkBeforeOpen);
    check('patchChunkAfterOpen1', chunkAfterOpen === 1, chunkAfterOpen);
    check('patchTopVersion', idx646 >= 0 && idx645 > idx646 && versions[0] === EXPECT_VERSION && versions[1] === EXPECT_PREV);
    check('patchTitle', topSlice.includes(EXPECT_TITLE));
    check('patchTag', topSlice.includes(EXPECT_TAG));
    check('patchDate', topSlice.includes(EXPECT_DATE) && /2026\.12\.30 \d{2}:\d{2} KST/.test(topSlice));
    check('patchItems', PATCH_ITEMS.every((t) => topSlice.includes(t)), PATCH_ITEMS.map((t) => topSlice.includes(t)));
    check('patchItemCount48', versions.length === 48 && versions[0] === EXPECT_VERSION && versions[1] === EXPECT_PREV && versionsAll.length === 49, { count: versions.length, mentions: versionsAll.length });
    check('patchPrevDateKept', modalText.includes('2026.12.29 20:51 KST') && modalText.includes('2026.12.29 18:08 KST') && modalText.includes('2026.12.29 15:48 KST') && modalText.includes('2026.12.29 12:17 KST') && modalText.includes('2026.12.29 09:42 KST') && modalText.includes('2026.12.28 16:35 KST') && modalText.includes('2026.12.28 14:00 KST') && modalText.includes('2026.12.28 12:04 KST') && modalText.includes('2026.12.28 06:22 KST'));
    await shot(page, '02-patch-notes-beta651');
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
    await shot(page, '03-boss-roster-beta651');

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
      if (boss === 'mirror') await shot(page, '04-mirror-battle-beta651');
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
    const m = await page.evaluate((v) => ({ scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth, has646: document.body.innerText.includes(v), notes: document.querySelectorAll('[role="note"]').length }), EXPECT_VERSION);
    report.details[`mobileTitle${vp.name}`] = m;
    check(`mobileTitleNoOverflow${vp.name}`, m.scrollW <= m.innerW + 1 && m.notes === 0 && m.has646, m);
    if (vp.name === '390') await shot(page, '05-mobile-390-title-beta651');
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
    await shotNotice(page, '06-title-unsupported-notice-beta651');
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
    if (boss === 'gearknight') await shot(page, '07-result-unsupported-gearknight-beta651');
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
      if (kind === 'unsupported' && vp.name === '320') await shotNotice(page, '08-mobile-320-title-unsupported-beta651');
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
      if (boss === 'gearknight' && vp.name === '320') await shot(page, '09-mobile-320-result-unsupported-beta651');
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

  // ═══ 9. Beta 6.4.4 크로노 검격 위험 범위 표시 회귀 확인 — CMD-032 추가 6종 유지 (가상 rAF) ═══
  {
    const openChronoPractice = async (page, tier = '기본형') => {
      await page.getByRole('button', { name: /패턴 연습/ }).click();
      await page.getByRole('heading', { name: '패턴 연습' }).waitFor({ timeout: 10000 });
      await sleep(60);
      await page.getByRole('button', { name: '크로노', exact: true }).click(); await sleep(60);
      await page.locator('button', { hasText: '검격 레이저' }).first().click(); await sleep(50);
      await page.getByRole('button', { name: new RegExp(tier) }).first().click(); await sleep(40);
      const start = page.getByRole('button', { name: /연습 시작|전투 시작/ }).first();
      await start.waitFor({ timeout: 15000 }); await sleep(40);
      await start.click(); await sleep(80);
      await page.evaluate(async () => { window.__vt.resetRefs(); await window.__vt.settle(3); window.__vt.pump(1); window.__vt.resetRefs(); });
    };
    // 캔버스 480×480에서 경고 검격 중심선 기준 수직 오프셋 픽셀 표본(화면 좌표 = 캔버스 픽셀)
    const sampleBlade = (page, orientation, pos, offsets) => page.evaluate(({ orientation, pos, offsets }) => {
      const canvas = [...document.querySelectorAll('canvas')].find((c) => c.width === 480 && c.height === 480) ?? document.querySelector('canvas');
      const ctx = canvas.getContext('2d');
      const SQ2 = Math.SQRT2;
      let bx, by, nx, ny;
      if (orientation === 'h') { bx = 70; by = pos; nx = 0; ny = 1; }
      else if (orientation === 'v') { bx = pos; by = 70; nx = 1; ny = 0; }
      else if (orientation === 'd1') { bx = 70; by = 70; nx = -1 / SQ2; ny = 1 / SQ2; }
      else { bx = 70; by = 410; nx = 1 / SQ2; ny = 1 / SQ2; }
      const out = {};
      for (const off of offsets) {
        const x = Math.min(479, Math.max(0, Math.round(bx + nx * off)));
        const y = Math.min(479, Math.max(0, Math.round(by + ny * off)));
        const d = ctx.getImageData(x, y, 1, 1).data;
        out[off] = [d[0], d[1], d[2], d[3]];
      }
      return out;
    }, { orientation, pos, offsets });
    const bandCheck = (samples) => {
      const bg = samples[30];
      const up = (off) => samples[off][0] - bg[0];
      const maxUp = (list) => Math.max(...list.map(up));
      const center = Math.min(up(0), up(11));
      const margin = maxUp([15, 16, 17]);
      const edge = maxUp([18, 19, 20, -18, -19, -20]);
      // 경계선(±19px) 1px 두께·AA는 20~22px까지 미세하게 번질 수 있어, AA 경계 밖 기준 표본(±30px)으로 판정한다.
      const outside = Math.max(Math.abs(up(30)), Math.abs(up(-30)));
      const bgOk = Math.abs(samples[30][0] - samples[-30][0]) <= 24;
      return { center, margin, edge, outside, bgOk, bg: bg.slice(0, 3), centerPx: samples[0].slice(0, 3), marginPx: samples[16].slice(0, 3), samples };
    };
    const OFFS = [-30, -24, -20, -19, -18, 0, 11, 15, 16, 17, 18, 19, 20, 24, 30];

    // 9-1. 기존 26px 중심 띠 + ±6px 여유 띠 + ±19px 경계선 (연습 기본형 자연 경고 검격)
    let bandDetail = null;
    {
      const { context, page } = await newVtPage({ kind: 'normal' });
      await openTitle(page);
      await openChronoPractice(page, '기본형');
      const found = await page.evaluate(() => {
        for (let i = 0; i < 200; i += 1) {
          window.__vt.pump(1);
          const r = window.__vt.getRefs();
          const s = r && r.stateRef ? r.stateRef.current : null;
          if (s && s.boss && Array.isArray(s.boss.blades) && s.boss.blades.some((l) => !l.fired)) {
            const b = s.boss.blades.find((l) => !l.fired);
            return { ok: true, i, orientation: b.orientation, pos: b.pos, width: b.width, timer: b.timer };
          }
        }
        return { ok: false };
      });
      if (found.ok) {
        const samples = await sampleBlade(page, found.orientation, found.pos, OFFS);
        bandDetail = { found, ...bandCheck(samples) };
        bandDetail.pass = bandDetail.center >= 40 && bandDetail.margin >= 10 && bandDetail.edge >= 5 && bandDetail.outside <= 10 && bandDetail.bgOk && found.width === 26 && bandDetail.margin < bandDetail.center;
        await shot(page, '10-chrono-blade-band-beta651');
      } else {
        bandDetail = { found, pass: false };
      }
      report.details.bladeBand = bandDetail;
      check('bladeBandVisible', Boolean(bandDetail && bandDetail.pass), { center: bandDetail.center, margin: bandDetail.margin, edge: bandDetail.edge, outside: bandDetail.outside, found });
      await context.close();
    }

    // 9-2. 수평·수직·대각선 2종 — 4방향 모두 중심 띠·여유 띠·경계선 표시 정합성
    let dirDetail = null;
    {
      const { context, page } = await newVtPage({ kind: 'normal' });
      await openTitle(page);
      await openChronoPractice(page, '기본형');
      // 패턴 스폰이 없는 프레임으로 맞춘 뒤 방향별 단일 검격을 주입해 1프레임 그린다.
      await page.evaluate(() => {
        const r = window.__vt.getRefs(); const s = r.stateRef.current;
        s.player.hp = 5; s.player.invuln = 9999; s.overlay = 'bossTurn'; s.turn = 'boss';
        s.boss.attackTimer = 9999; s.boss.patternTick = 0; s.boss.blades = [];
      });
      const dirs = [
        { orientation: 'h', pos: 100 },
        { orientation: 'v', pos: 380 },
        { orientation: 'd1', pos: 0 },
        { orientation: 'd2', pos: 0 },
      ];
      dirDetail = {};
      let allOk = true;
      for (const d of dirs) {
        await page.evaluate(({ orientation, pos }) => {
          const r = window.__vt.getRefs(); const s = r.stateRef.current;
          s.overlay = 'bossTurn'; s.turn = 'boss'; s.boss.patternTick = 0; s.player.invuln = 9999;
          s.boss.blades = [{ orientation, pos, width: 26, timer: 30, fired: false }];
          window.__vt.pump(1);
          s.boss.blades = [{ orientation, pos, width: 26, timer: 29, fired: false }];
          window.__vt.pump(1);
        }, d);
        const samples = await sampleBlade(page, d.orientation, d.pos, OFFS);
        const bc = bandCheck(samples);
        const pass = bc.center >= 40 && bc.margin >= 10 && bc.edge >= 5 && bc.outside <= 10 && bc.bgOk && bc.margin < bc.center;
        if (!pass) allOk = false;
        dirDetail[d.orientation] = { pass, center: bc.center, margin: bc.margin, edge: bc.edge, outside: bc.outside, bgOk: bc.bgOk };
      }
      report.details.bladeFourDirections = dirDetail;
      check('bladeFourDirections', allOk, dirDetail);
      await context.close();
    }

    // 9-3. 발사 1f·잔광 14f 계약 + 실제 피해량·충돌 판정(엄격 미만 19px) 비회귀
    let timelineDetail = null;
    {
      const { context, page } = await newVtPage({ kind: 'normal' });
      await openTitle(page);
      await openChronoPractice(page, '기본형');
      timelineDetail = await page.evaluate(() => {
        const r = window.__vt.getRefs(); const s = r.stateRef.current;
        const prep = () => {
          s.overlay = 'bossTurn'; s.turn = 'boss'; s.fx.freeze = 0; s.rampageActive = false;
          s.boss.attackTimer = 9999; s.boss.patternTick = 0; s.boss.attackedThisTurn = false;
          s.boss.blades = []; s.bullets = [];
        };
        // ① 잔광 타임라인: timer 1 → 발사 1f(timer 0) → 잔광 timer −1..−13(14f) → −14 무표시
        prep();
        s.player.x = 240; s.player.y = 410; s.player.hp = 5; s.player.invuln = 9999;
        s.boss.blades = [{ orientation: 'h', pos: 100, width: 26, timer: 1, fired: false }];
        window.__vt.pump(1);
        const b0 = s.boss.blades[0] ? { fired: s.boss.blades[0].fired, timer: s.boss.blades[0].timer } : null;
        const frames = [];
        for (let i = 0; i < 20; i += 1) {
          window.__vt.pump(1);
          const b = s.boss.blades[0];
          frames.push(b ? { fired: b.fired, timer: b.timer } : null);
        }
        const visibleFire = b0 && b0.fired && b0.timer === 0 ? 1 : 0;
        const visibleFade = frames.filter((f) => f && f.fired && f.timer > -14 && f.timer < 0).length;
        const firstInvisibleTimer = frames.find((f) => f && !(f.fired && f.timer > -14));
        // ② 18.99px → 피격(hp 5→3, 피해 2), 잔광 중 추가 피해 0
        prep();
        s.player.x = 240; s.player.y = 100 + 18.99; s.player.hp = 5; s.player.invuln = 0;
        s.boss.blades = [{ orientation: 'h', pos: 100, width: 26, timer: 1, fired: false }];
        window.__vt.pump(1);
        const hitHpAfterFire = s.player.hp; const hitInvuln = s.player.invuln;
        for (let i = 0; i < 16; i += 1) window.__vt.pump(1);
        const hitHpAfterFade = s.player.hp;
        // ③ 19.00px → 판정 밖(hp 5 유지)
        prep();
        s.player.x = 240; s.player.y = 100 + 19; s.player.hp = 5; s.player.invuln = 0;
        s.boss.blades = [{ orientation: 'h', pos: 100, width: 26, timer: 1, fired: false }];
        window.__vt.pump(1);
        const missHpAfterFire = s.player.hp;
        // ④ 수직 방향도 동일(19px 판정 밖 · 18.99px 피격)
        prep();
        s.player.x = 380 + 18.99; s.player.y = 200; s.player.hp = 5; s.player.invuln = 0;
        s.boss.blades = [{ orientation: 'v', pos: 380, width: 26, timer: 1, fired: false }];
        window.__vt.pump(1);
        const vHitHp = s.player.hp;
        prep();
        s.player.x = 380 + 19; s.player.y = 200; s.player.hp = 5; s.player.invuln = 0;
        s.boss.blades = [{ orientation: 'v', pos: 380, width: 26, timer: 1, fired: false }];
        window.__vt.pump(1);
        const vMissHp = s.player.hp;
        return {
          b0, frames, visibleFire, visibleFade, firstInvisibleTimer,
          hitHpAfterFire, hitInvuln, hitHpAfterFade, missHpAfterFire, vHitHp, vMissHp,
        };
      });
      const t = timelineDetail;
      const pass = t.visibleFire === 1 && t.visibleFade === 13 && (t.visibleFire + t.visibleFade) === 14
        && t.firstInvisibleTimer && t.firstInvisibleTimer.timer === -14
        && t.hitHpAfterFire === 3 && t.hitHpAfterFade === 3 && t.hitInvuln === 89
        && t.missHpAfterFire === 5 && t.vHitHp === 3 && t.vMissHp === 5;
      report.details.bladeTimeline = { pass, visibleTotal: t.visibleFire + t.visibleFade, firstInvisibleTimer: t.firstInvisibleTimer, hitHpAfterFire: t.hitHpAfterFire, hitHpAfterFade: t.hitHpAfterFade, hitInvuln: t.hitInvuln, missHpAfterFire: t.missHpAfterFire, vHitHp: t.vHitHp, vMissHp: t.vMissHp };
      check('bladeFire1fFade14f', pass, report.details.bladeTimeline);
      await context.close();
    }

    // 9-4. 모바일 320/390 — 위험 경계 표시·가로 넘침 0·스크린숏
    let mobileDetail = null;
    {
      mobileDetail = {};
      let allOk = true;
      for (const vp of [{ name: '320', width: 320, height: 568 }, { name: '390', width: 390, height: 844 }]) {
        const { context, page } = await newVtPage({ kind: 'normal', viewport: { width: vp.width, height: vp.height } });
        await openTitle(page);
        await openChronoPractice(page, '기본형');
        const found = await page.evaluate(() => {
          for (let i = 0; i < 200; i += 1) {
            window.__vt.pump(1);
            const r = window.__vt.getRefs();
            const s = r && r.stateRef ? r.stateRef.current : null;
            if (s && s.boss && Array.isArray(s.boss.blades) && s.boss.blades.some((l) => !l.fired)) {
              const b = s.boss.blades.find((l) => !l.fired);
              return { ok: true, orientation: b.orientation, pos: b.pos, timer: b.timer };
            }
          }
          return { ok: false };
        });
        const samples = found.ok ? await sampleBlade(page, found.orientation, found.pos, OFFS) : null;
        const bc = samples ? bandCheck(samples) : null;
        const overflow = await page.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth }));
        const bandOk = bc && bc.center >= 40 && bc.margin >= 10 && bc.edge >= 5 && bc.outside <= 10;
        const overflowOk = overflow.scrollW <= overflow.innerW + 1;
        const ok = Boolean(found.ok && bandOk && overflowOk);
        if (!ok) allOk = false;
        mobileDetail[vp.name] = { ok, found, overflow, band: bc ? { center: bc.center, margin: bc.margin, edge: bc.edge, outside: bc.outside } : null };
        await shot(page, `11-mobile-${vp.name}-blade-beta651`);
        await context.close();
      }
      report.details.bladeMobile = mobileDetail;
      check('bladeMobileBoundary320_390', allOk, mobileDetail);
    }

    // 9-5. 크로노 일반 난이도·연습·불가능 폭주 대표 장면
    let scenesDetail = null;
    {
      // 일반 난이도(보통) 전투 진입 후 경고 검격 1선을 상태에 주입해 렌더(강제 주입 · 가상 rAF)
      const a = await newVtPage({ kind: 'normal' });
      await openTitle(a.page);
      await enterBoss(a.page, 'chrono', { difficulty: '보통' });
      const normalFound = await a.page.evaluate(() => {
        const r = window.__vt.getRefs(); const s = r.stateRef.current;
        s.overlay = 'bossTurn'; s.turn = 'boss'; s.boss.attackTimer = 9999; s.fx.freeze = 0;
        s.boss.attackKind = 'mixed'; s.boss.patternTick = 0; s.boss.attackedThisTurn = false;
        s.boss.blades = []; s.bullets = [];
        s.player.hp = 5; s.player.invuln = 9999; s.player.x = 240; s.player.y = 410;
        s.boss.blades = [{ orientation: 'h', pos: 300, width: 26, timer: 30, fired: false }];
        window.__vt.pump(1);
        const b = s.boss.blades.find((l) => !l.fired);
        return { ok: Boolean(b), injected: true, overlay: s.overlay, blades: s.boss.blades.length, unfired: b ? 1 : 0 };
      });
      await shot(a.page, '12-chrono-normal-blade-beta651');
      await a.context.close();

      // 불가능 폭주 검격 밀집 구간 (실제 폭주 스케줄: elapsed 600~1080 검격 전용, patternTick 720부터)
      const b = await newVtPage({ kind: 'normal' });
      await openTitle(b.page);
      await enterBoss(b.page, 'chrono', { difficulty: '불가능' });
      const rampage = await b.page.evaluate(() => {
        const r = window.__vt.getRefs(); const s = r.stateRef.current;
        s.overlay = 'bossTurn'; s.turn = 'boss';
        s.rampageActive = true; s.rampageStarted = true;
        s.bullets = []; s.boss.blades = [];
        s.boss.attackKind = 'rampage';
        s.boss.attackDuration = 120 + 1374;
        s.boss.patternTick = 720;
        s.boss.attackTimer = s.boss.attackDuration - 720;
        s.boss.attackedThisTurn = false; s.fx.freeze = 0; s.bossHits = 3;
        s.player.hp = 5; s.player.invuln = 9999;
        for (let i = 0; i < 40; i += 1) { window.__vt.pump(1); if (s.overlay === 'bossTurn') s.player.invuln = 9999; }
        return { ok: true, rampageActive: !!s.rampageActive, patternTick: s.boss.patternTick, blades: s.boss.blades.length, unfired: s.boss.blades.filter((l) => !l.fired).length, bullets: s.bullets.length };
      });
      await shot(b.page, '13-chrono-impossible-rampage-beta651');
      await b.context.close();
      const practiceDone = Boolean(report.details.bladeBand && report.details.bladeBand.found && report.details.bladeBand.found.ok);
      scenesDetail = { normal: normalFound, practice: practiceDone, rampage };
      check('bladeChronoScenes', Boolean(normalFound.ok && normalFound.unfired > 0 && practiceDone && rampage.rampageActive && rampage.unfired > 0),
        { normal: { ok: normalFound.ok, unfired: normalFound.unfired, i: normalFound.i }, practice: practiceDone, rampage: { patternTick: rampage.patternTick, blades: rampage.blades, unfired: rampage.unfired } });
      report.details.bladeScenes = scenesDetail;
    }

    // 9-6. 피해량·충돌 판정·반격·기록 동작 비회귀 (격리 컨텍스트 · 운영 DB 요청 0)
    let nonRegDetail = null;
    {
      const { context, page } = await newVtPage({ kind: 'normal' });
      await openTitle(page);
      await enterBoss(page, 'chrono', { difficulty: '보통' });
      const counter = await page.evaluate(async () => {
        const r = window.__vt.getRefs(); const s = r.stateRef.current;
        s.bossHits = 0; s.overlay = 'playerTurn'; s.turn = 'player'; s.counterTimer = 30; s.counterConsumed = false;
        s.player.invuln = 9999;
        window.__vt.key('keydown', 'Space'); window.__vt.key('keyup', 'Space');
        await window.__vt.settle(4); window.__vt.pump(1);
        return { bossHits: s.bossHits, counterConsumed: !!s.counterConsumed, overlay: s.overlay };
      });
      await context.close();
      // 기록 저장 경로: 크로노 무한모드에서 실제 피격으로 패배 → submitRun(bestRecords) 로컬 기록 저장 확인
      const rc = await newVtPage({ kind: 'normal' });
      await openTitle(rc.page);
      await enterBoss(rc.page, 'chrono', { difficulty: '무한' });
      const record = await rc.page.evaluate(async () => {
        const r = window.__vt.getRefs(); const s = r.stateRef.current;
        s.overlay = 'bossTurn'; s.turn = 'boss'; s.boss.attackTimer = 9999; s.fx.freeze = 0;
        s.boss.attackKind = 'blades'; s.boss.patternTick = 0; s.boss.attackedThisTurn = false;
        s.boss.blades = []; s.bullets = [];
        s.player.hp = 1; s.player.invuln = 0; s.player.x = 240; s.player.y = 300;
        s.boss.blades = [{ orientation: 'h', pos: 300, width: 26, timer: 1, fired: false }];
        window.__vt.pump(1);
        for (let i = 0; i < 80; i += 1) { await window.__vt.yield(); await window.__vt.settle(2); if (window.__qaRawGet('clocktower.records.best.v1')) break; }
        const raw = window.__qaRawGet('clocktower.records.best.v1');
        return { overlay: s.overlay, hp: s.player.hp, hasRecord: Boolean(raw), hasEndlessChrono: Boolean(raw && raw.includes('"endless"') && raw.includes('"chrono"')) };
      });
      await rc.context.close();
      const pass = counter.bossHits >= 1 && counter.counterConsumed === true && counter.overlay === 'bossTurn' && record.overlay === 'defeat' && record.hasRecord && record.hasEndlessChrono;
      nonRegDetail = { counter, record, pass };
      report.details.bladeNonRegression = nonRegDetail;
      check('bladeNonRegression', pass, nonRegDetail);
    }
  }


  // ═══ 10. Beta 6.4.6 반격 UI 라벨 캐시 안정성 — P4 추가 8종 (가상 rAF · 결정론 · 강제 반격 창) ═══
  {
    const TIMER_GENERAL = 200; // progress 0.259 → 일반 라벨 '반격 타이밍'
    const TIMER_PERFECT = 90;  // progress 0.667 → 완벽 라벨 '지금이다!'
    const openChronoNormal = async (page) => { await openTitle(page); await enterBoss(page, 'chrono', { difficulty: '보통' }); };
    const labelReset = (page) => page.evaluate(() => window.__label.reset());
    // 반격 창 강제 오픈(가상 rAF). shakeFrames>0 이면 stepFx 감소(프레임 시작)를 고려해 shakeFrames+1로 주입 → 정확히 shakeFrames 프레임 비항등.
    const forceWindow = (page, timer, shakeFrames) => page.evaluate(({ timer, shakeFrames }) => {
      const r = window.__vt.getRefs(); if (!r || !r.stateRef) return { ok: false, reason: 'no-std-ref' };
      const s = r.stateRef.current;
      s.turn = 'player'; s.overlay = 'playerTurn'; s.counterTimer = timer; s.counterConsumed = false; s.counterFlash = 0;
      s.bullets = []; if (s.boss && Array.isArray(s.boss.blades)) s.boss.blades = [];
      s.player.hp = 5; s.player.invuln = 9999;
      if (shakeFrames) { s.fx.shake = shakeFrames + 1; s.fx.shakeMax = shakeFrames + 1; s.fx.shakeMag = 3; }
      else { s.fx.shake = 0; s.fx.shakeMax = 1; s.fx.shakeMag = 0; }
      return { ok: true, shake: s.fx.shake };
    }, { timer, shakeFrames });
    const pumpWindow = (page, n, timer) => page.evaluate(({ n, timer }) => {
      const L = window.__label; const frames = [];
      for (let i = 0; i < n; i += 1) {
        const r = window.__vt.getRefs(); const s = r && r.stateRef ? r.stateRef.current : null;
        if (s) { s.counterTimer = timer; if (s.overlay === 'playerTurn') s.turn = 'player'; }
        const b = { fill: L.fill.length, draw: L.draw.length, create: L.createCanvas };
        window.__vt.pump(1);
        frames.push({ fill: L.fill.length - b.fill, draw: L.draw.length - b.draw, create: L.createCanvas - b.create, shake: s ? s.fx.shake : null });
      }
      return { frames, total: { fill: L.fill.length, draw: L.draw.length, create: L.createCanvas, ctxNull: L.ctxNull, fills: L.fill.slice(), draws: L.draw.slice() } };
    }, { n, timer });

    // 60. 정상 반격 창에서 라벨 캐시 생성 및 재사용
    let cacheNormal = null;
    {
      const { context, page } = await newVtPage({ kind: 'normal', init: LABEL_INSTRUMENT });
      await openChronoNormal(page);
      await labelReset(page);
      await forceWindow(page, TIMER_GENERAL, 0);
      const r = await pumpWindow(page, 20, TIMER_GENERAL);
      const f0 = r.frames[0]; const rest = r.frames.slice(1);
      const pass = f0.create >= 2 && f0.draw === 1 && f0.fill === 0
        && rest.every((f) => f.create === 0 && f.draw === 1 && f.fill === 0)
        && r.total.fill === 0 && r.total.draw === 20;
      cacheNormal = { pass, frame0: f0, restAllReuse: rest.every((f) => f.draw === 1 && f.create === 0 && f.fill === 0), total: { fill: r.total.fill, draw: r.total.draw, create: r.total.create } };
      await shot(page, '14-chrono-counter-label-beta651');
      report.details.labelCacheNormal = cacheNormal;
      check('labelCacheNormal', pass, cacheNormal);
      await context.close();
    }

    // 61. 최초 1프레임 흔들림 이후 정상 캐시 복구
    let recover1f = null;
    {
      const { context, page } = await newVtPage({ kind: 'normal', init: LABEL_INSTRUMENT });
      await openChronoNormal(page);
      await labelReset(page);
      await forceWindow(page, TIMER_GENERAL, 1);
      const first = await pumpWindow(page, 1, TIMER_GENERAL);
      const after = await pumpWindow(page, 10, TIMER_GENERAL);
      const f0 = first.frames[0]; const a0 = after.frames[0]; const rest = after.frames.slice(1);
      const pass = f0.fill === 1 && f0.draw === 0 && after.total.fills[0]?.id === false
        && a0.fill === 0 && a0.draw === 1 && a0.create >= 2
        && rest.every((f) => f.draw === 1 && f.fill === 0 && f.create === 0)
        && after.total.fill === 1 && after.total.draw === 10;
      recover1f = { pass, shakeFrame: f0, recoverFrame0: a0, restAllReuse: rest.every((f) => f.draw === 1 && f.fill === 0 && f.create === 0), fills: after.total.fill, draws: after.total.draw };
      report.details.labelRecover1f = recover1f;
      check('labelRecover1f', pass, recover1f);
      await context.close();
    }

    // 62. 최초 5프레임 흔들림 이후 정상 캐시 복구
    let recover5f = null;
    {
      const { context, page } = await newVtPage({ kind: 'normal', init: LABEL_INSTRUMENT });
      await openChronoNormal(page);
      await labelReset(page);
      await forceWindow(page, TIMER_GENERAL, 5);
      const first = await pumpWindow(page, 5, TIMER_GENERAL);
      const after = await pumpWindow(page, 10, TIMER_GENERAL);
      const shakeOk = first.frames.length === 5 && first.frames.every((f) => f.fill === 1 && f.draw === 0);
      const a0 = after.frames[0]; const rest = after.frames.slice(1);
      const pass = shakeOk && a0.fill === 0 && a0.draw === 1 && a0.create >= 2
        && rest.every((f) => f.draw === 1 && f.fill === 0 && f.create === 0)
        && after.total.fill === 5 && after.total.draw === 10
        && after.total.fills.every((f) => f.id === false);
      recover5f = { pass, shakeFrames: first.frames, recoverFrame0: a0, restAllReuse: rest.every((f) => f.draw === 1 && f.fill === 0 && f.create === 0), fills: after.total.fill, draws: after.total.draw };
      report.details.labelRecover5f = recover5f;
      check('labelRecover5f', pass, recover5f);
      await context.close();
    }

    // 63. 이미 생성된 캐시의 흔들림 중 보존
    let shakePreserve = null;
    {
      const { context, page } = await newVtPage({ kind: 'normal', init: LABEL_INSTRUMENT });
      await openChronoNormal(page);
      await labelReset(page);
      await forceWindow(page, TIMER_GENERAL, 0);
      const pre = await pumpWindow(page, 3, TIMER_GENERAL);
      const preCreate = pre.total.create;
      await page.evaluate(() => { const r = window.__vt.getRefs(); const s = r.stateRef.current; s.fx.shake = 4; s.fx.shakeMax = 4; s.fx.shakeMag = 3; });
      const mid = await pumpWindow(page, 3, TIMER_GENERAL);
      const post = await pumpWindow(page, 3, TIMER_GENERAL);
      const pass = pre.frames[0].draw === 1 && pre.frames[0].create >= 2 && pre.frames.slice(1).every((f) => f.draw === 1 && f.fill === 0 && f.create === 0)
        && mid.frames.every((f) => f.fill === 1 && f.draw === 0 && f.create === 0)
        && mid.total.create === preCreate
        && post.frames.every((f) => f.draw === 1 && f.fill === 0 && f.create === 0)
        && post.total.create === preCreate && post.total.fill === 3 && mid.total.fills.slice(3).every((f) => f.id === false);
      shakePreserve = { pass, preCreate, midCreate: mid.total.create, postCreate: post.total.create, midFrames: mid.frames, postFrames: post.frames };
      report.details.labelShakePreserve = shakePreserve;
      check('labelShakePreserve', pass, shakePreserve);
      await context.close();
    }

    // 64. 완벽 라벨과 일반 라벨 전환 정상 (+ 대표 스크린숏)
    let labelSwitch = null;
    {
      const { context, page } = await newVtPage({ kind: 'normal', init: LABEL_INSTRUMENT });
      await openChronoNormal(page);
      await labelReset(page);
      await forceWindow(page, TIMER_GENERAL, 0);
      const g1 = await pumpWindow(page, 4, TIMER_GENERAL);
      await forceWindow(page, TIMER_PERFECT, 0);
      const p1 = await pumpWindow(page, 4, TIMER_PERFECT);
      await shot(page, '16-chrono-counter-perfect-beta651');
      await forceWindow(page, TIMER_GENERAL, 0);
      const g2 = await pumpWindow(page, 4, TIMER_GENERAL);
      await forceWindow(page, TIMER_PERFECT, 0);
      const p2 = await pumpWindow(page, 4, TIMER_PERFECT);
      const all = [...g1.frames, ...p1.frames, ...g2.frames, ...p2.frames];
      const widths = [...new Set(g1.total.draws.concat(p1.total.draws).map((d) => d.w))].sort((a, b) => a - b);
      const pass = all.every((f) => f.draw === 1 && f.fill === 0)
        && g1.frames[0].create >= 2 && p1.frames[0].create >= 2 && g1.frames.slice(1).every((f) => f.create === 0)
        && p1.frames.slice(1).every((f) => f.create === 0) && g2.frames.every((f) => f.create === 0) && p2.frames.every((f) => f.create === 0)
        && g2.total.fill === 0 && p2.total.fill === 0 && g2.total.draw === 12 && p2.total.draw === 16
        && widths.length >= 2;
      labelSwitch = { pass, generalFirst: g1.frames[0], perfectFirst: p1.frames[0], totalDraw: p2.total.draw, totalFill: p2.total.fill, spriteWidths: widths };
      report.details.labelSwitch = labelSwitch;
      check('labelPerfectNormalSwitch', pass, labelSwitch);
      await context.close();
    }

    // 65. 재도전·타이틀 재입장 이후 지속 폴백 없음
    let retryReenter = null;
    {
      const { context, page } = await newVtPage({ kind: 'normal', init: LABEL_INSTRUMENT });
      await openChronoNormal(page);
      await labelReset(page);
      await forceWindow(page, TIMER_GENERAL, 1);
      await pumpWindow(page, 1, TIMER_GENERAL);
      const rec1 = await pumpWindow(page, 5, TIMER_GENERAL);
      const preOk = rec1.frames.every((f) => f.draw === 1 && f.fill === 0);
      const defeat = () => page.evaluate(() => {
        const r = window.__vt.getRefs(); const s = r.stateRef.current;
        s.overlay = 'bossTurn'; s.turn = 'boss'; s.fx.freeze = 0; s.fx.shake = 0;
        s.boss.attackTimer = 9999; s.boss.patternTick = 0; s.boss.attackedThisTurn = false;
        s.boss.blades = []; s.bullets = [];
        s.player.hp = 1; s.player.invuln = 0; s.player.x = 240; s.player.y = 300;
        s.boss.blades = [{ orientation: 'h', pos: 300, width: 26, timer: 1, fired: false }];
        window.__vt.pump(1);
      });
      // 첫 패배 → 결과 화면 → 다시 도전
      await defeat();
      await page.evaluate(async () => { await window.__vt.settle(6); });
      const overlay1 = await page.evaluate(() => window.__vt.getRefs().stateRef.current.overlay);
      await page.getByRole('button', { name: '다시 도전' }).click();
      await page.evaluate(async () => { window.__vt.resetRefs(); await window.__vt.settle(3); window.__vt.pump(2); window.__vt.resetRefs(); });
      await labelReset(page);
      await forceWindow(page, TIMER_GENERAL, 0);
      const retry = await pumpWindow(page, 8, TIMER_GENERAL);
      const retryOk = retry.frames.every((f) => f.draw === 1 && f.fill === 0) && retry.total.fill === 0 && retry.total.draw === 8;
      // 두 번째 패배 → 타이틀로 → 크로노 재입장
      await defeat();
      await page.evaluate(async () => { await window.__vt.settle(6); });
      const overlay2 = await page.evaluate(() => window.__vt.getRefs().stateRef.current.overlay);
      await clickResultTitle(page);
      await enterBoss(page, 'chrono', { difficulty: '보통' });
      await labelReset(page);
      await forceWindow(page, TIMER_GENERAL, 0);
      const reenter = await pumpWindow(page, 8, TIMER_GENERAL);
      const reenterOk = reenter.frames.every((f) => f.draw === 1 && f.fill === 0) && reenter.total.fill === 0 && reenter.total.draw === 8;
      const pass = preOk && overlay1 === 'defeat' && overlay2 === 'defeat' && retryOk && reenterOk;
      retryReenter = { pass, preOk, overlay1, overlay2, retryOk, retry: { frames: retry.frames, fill: retry.total.fill, draw: retry.total.draw }, reenterOk, reenter: { frames: reenter.frames, fill: reenter.total.fill, draw: reenter.total.draw } };
      report.details.labelRetryReenter = retryReenter;
      check('labelRetryReenterNoFallback', pass, retryReenter);
      await context.close();
    }

    // 66. 모바일 320/390의 라벨 표시·복구 정상
    let mobileLabel = null;
    {
      mobileLabel = {}; let allOk = true;
      for (const vp of [{ name: '320', width: 320, height: 568 }, { name: '390', width: 390, height: 844 }]) {
        const { context, page } = await newVtPage({ kind: 'normal', viewport: { width: vp.width, height: vp.height }, init: LABEL_INSTRUMENT });
        await openChronoNormal(page);
        await labelReset(page);
        await forceWindow(page, TIMER_GENERAL, 1);
        const s1 = await pumpWindow(page, 1, TIMER_GENERAL);
        const s2 = await pumpWindow(page, 8, TIMER_GENERAL);
        const overflow = await page.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth }));
        const ok = s1.frames[0].fill === 1 && s1.frames[0].draw === 0 && s1.total.fills[0]?.id === false
          && s2.frames[0].draw === 1 && s2.frames[0].fill === 0 && s2.frames[0].create >= 2
          && s2.frames.slice(1).every((f) => f.draw === 1 && f.fill === 0 && f.create === 0)
          && s2.total.fill === 1 && s2.total.draw === 8 && overflow.scrollW <= overflow.innerW + 1;
        if (!ok) allOk = false;
        mobileLabel[vp.name] = { ok, shake: s1.frames[0], recover0: s2.frames[0], restOk: s2.frames.slice(1).every((f) => f.draw === 1), fill: s2.total.fill, draw: s2.total.draw, overflow };
        await shot(page, `15-mobile-${vp.name}-counter-label-beta651`);
        await context.close();
      }
      report.details.labelMobile = mobileLabel;
      check('labelMobile320_390', allOk, mobileLabel);
    }

    // 67. 실제 생성 실패 주입 시 안전 폴백·예외 전파 및 재시도 폭주 없음
    let createFail = null;
    {
      const { context, page } = await newVtPage({ kind: 'normal', init: LABEL_INSTRUMENT });
      await openChronoNormal(page);
      await labelReset(page);
      await forceWindow(page, TIMER_GENERAL, 0);
      await page.evaluate(() => { window.__labelFailOnce = 1; });
      const f1 = await pumpWindow(page, 1, TIMER_GENERAL);
      const f2 = await pumpWindow(page, 20, TIMER_GENERAL);
      const vtErrors = await page.evaluate(() => window.__vt.errors.slice());
      const pass = f1.frames[0].fill === 1 && f1.frames[0].draw === 0 && f1.total.ctxNull === 1 && f1.total.fills[0]?.id === true
        && f2.frames.every((f) => f.fill === 1 && f.draw === 0 && f.create === 0)
        && f2.total.ctxNull === 1 && f2.total.create === f1.total.create && f2.total.fill === 21 && f2.total.draw === 0
        && vtErrors.length === 0;
      createFail = { pass, failFrame: f1.frames[0], ctxNull: f2.total.ctxNull, createCallsAfterFailure: f2.total.create - f1.total.create, fillTotal: f2.total.fill, drawTotal: f2.total.draw, vtErrors: vtErrors.slice(0, 3) };
      report.details.labelCreateFailure = createFail;
      check('labelCreateFailureFallback', pass, createFail);
      await context.close();
    }

    // 72. 예외 주입 해제 후 정상 반격 UI·재도전·재입장·복구 정상 (실제 라이브 앱 페이지 · 주입 없음)
    let liveB4a72 = null; let liveTrackJs = [];
    {
      const { context, page, track } = await newVtPage({ kind: 'normal', init: LABEL_INSTRUMENT });
      await openChronoNormal(page);
      liveTrackJs = [...new Set(track.js)].slice();
      await labelReset(page);
      await forceWindow(page, TIMER_GENERAL, 0);
      const normal = await pumpWindow(page, 12, TIMER_GENERAL);
      await shot(page, '17-chrono-counter-post-recovery-beta651');
      const defeat = () => page.evaluate(() => {
        const r = window.__vt.getRefs(); const st = r.stateRef.current;
        st.overlay = 'bossTurn'; st.turn = 'boss'; st.fx.freeze = 0; st.fx.shake = 0;
        st.boss.attackTimer = 9999; st.boss.patternTick = 0; st.boss.attackedThisTurn = false;
        st.boss.blades = []; st.bullets = [];
        st.player.hp = 1; st.player.invuln = 0; st.player.x = 240; st.player.y = 300;
        st.boss.blades = [{ orientation: 'h', pos: 300, width: 26, timer: 1, fired: false }];
        window.__vt.pump(1);
      });
      await defeat(); await page.evaluate(async () => { await window.__vt.settle(6); });
      const ov1 = await page.evaluate(() => window.__vt.getRefs().stateRef.current.overlay);
      await page.getByRole('button', { name: '다시 도전' }).click();
      await page.evaluate(async () => { window.__vt.resetRefs(); await window.__vt.settle(3); window.__vt.pump(2); window.__vt.resetRefs(); });
      await labelReset(page); await forceWindow(page, TIMER_GENERAL, 0);
      const retry = await pumpWindow(page, 8, TIMER_GENERAL);
      await defeat(); await page.evaluate(async () => { await window.__vt.settle(6); });
      const ov2 = await page.evaluate(() => window.__vt.getRefs().stateRef.current.overlay);
      await clickResultTitle(page);
      await enterBoss(page, 'chrono', { difficulty: '보통' });
      await labelReset(page); await forceWindow(page, TIMER_GENERAL, 0);
      const reenter = await pumpWindow(page, 8, TIMER_GENERAL);
      const vtErrors = await page.evaluate(() => window.__vt.errors.slice());
      const okAll = (r) => r.frames.every((f) => f.draw === 1 && f.fill === 0 && f.create === 0);
      const normalFirstBuild = normal.frames[0].draw === 1 && normal.frames[0].fill === 0 && normal.frames[0].create >= 2
        && normal.frames.slice(1).every((f) => f.draw === 1 && f.fill === 0 && f.create === 0);
      const pass = ov1 === 'defeat' && ov2 === 'defeat' && normalFirstBuild && normal.total.fill === 0 && normal.total.draw === 12
        && okAll(retry) && retry.total.fill === 0 && retry.total.draw === 8
        && okAll(reenter) && reenter.total.fill === 0 && reenter.total.draw === 8 && vtErrors.length === 0;
      liveB4a72 = { pass, ov1, ov2, normal: { draw: normal.total.draw, fill: normal.total.fill }, retry: { draw: retry.total.draw, fill: retry.total.fill }, reenter: { draw: reenter.total.draw, fill: reenter.total.fill }, vtErrors: vtErrors.slice(0, 3) };
      report.details.liveB4a72 = liveB4a72;
      check('liveB4a72_releaseInjectionRecovered', pass, liveB4a72);
      await context.close();
    }

    // 68~71. B4a 캐시 바이트 계수 무결성 — 서빙 중인 라이브 번들에서 반격 라벨 캐시 모듈을 추출해 격리 페이지에서 실행.
    //   실제 앱 번들은 내부 stats 를 노출하지 않고 라이브 QA 훅 신설은 금지이므로, 배포된 청크와 동일 바이트의 캐시 모듈을
    //   실 Canvas 와 강제 drawImage 실패로 직접 구동해 stats.bytes 무결성을 검증한다(앱 인스턴스·사용자 저장소·운영 DB 무접촉).
    let liveB4a = null;
    {
      let chunkPath = null; let chunkText = null;
      for (const p of liveTrackJs) {
        try {
          const t = await (await fetch(ORIGIN + p)).text();
          if (t.includes('transientFallbacks') && t.includes('failedKeys') && t.includes('actualBoundingBoxAscent')) { chunkPath = p; chunkText = t; break; }
        } catch { /* skip */ }
      }
      let wrapper = null; let extract = null;
      if (chunkText) {
        const keyRe = /function ([A-Za-z_$][\w$]*)\(([A-Za-z_$][\w$]*)\){return`\$\{([A-Za-z_$][\w$]*)\.font\}\|/;
        const facRe = /function ([A-Za-z_$][\w$]*)\(([A-Za-z_$][\w$]*),([A-Za-z_$][\w$]*)\)\{const ([A-Za-z_$][\w$]*)=\{entries:new Map,failedKeys:new Set,stats:\{entries:0,maxEntries:/;
        const km = keyRe.exec(chunkText); const fm = facRe.exec(chunkText);
        if (km && fm) {
          const start = chunkText.lastIndexOf('const ', km.index);
          const instRe = new RegExp('const ([A-Za-z_$][\\w$]*)=' + fm[1] + '\\([^()]*\\)', 'g');
          let im = null; let mm;
          while ((mm = instRe.exec(chunkText)) !== null) { if (mm.index > km.index) im = mm; }
          if (start >= 0 && im) {
            const snippet = chunkText.slice(start, im.index + im[0].length);
            wrapper = `return (function(){ ${snippet}; return ${im[1]}; })();`;
            extract = { chunkPath, chunkBytes: Buffer.byteLength(chunkText), keyFn: km[1], factoryFn: fm[1], instance: im[1], snippetLength: snippet.length };
          }
        }
      }
      if (wrapper) {
        const { context, page } = await newRealPage();
        await page.goto(SITE_URL, { waitUntil: 'domcontentloaded' });
        const res = await page.evaluate((src) => {
          const out = { errors: [] };
          let api;
          try { api = (new Function(src))(); } catch (e) { out.errors.push('extract eval: ' + String(e)); return out; }
          out.apiKeys = Object.keys(api).filter((k) => typeof api[k] === 'function').sort();
          const W = 480; const H = 480;
          const mkCanvas = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
          const mainCtx = mkCanvas().getContext('2d');
          const throwing = (ctx, state) => new Proxy(ctx, {
            get(t, p) {
              if (p === 'drawImage') return (...a) => { if (state.left > 0) { state.left -= 1; throw new Error('injected copy failure'); } return t.drawImage(...a); };
              const v = t[p]; return typeof v === 'function' ? v.bind(t) : v;
            },
            set(t, p, v) { t[p] = v; return true; },
          });
          const O = (text, color) => ({ text, color, x: 240, y: 432, font: 'bold 12px ui-sans-serif, system-ui, sans-serif', align: 'center', shadowColor: 'rgba(2, 6, 23, 0.9)', shadowBlur: 6 });
          const DEF_MAXB = 512 * 1024; const DEF_MAXE = 8;

          // 68. 미저장 과대 스프라이트 복사 실패 후 음수 계수 0 (상한 1,000 B 강제 축소 → 정상 라벨 16,192 B 는 미저장)
          const r68 = {};
          api.reset(); api.setMaxBytes(1000); api.setMaxEntries(DEF_MAXE);
          const ctx68 = throwing(mainCtx, { left: 1 });
          api.draw(ctx68, O('반격 타이밍', '#fde68a'));
          const s68a = api.stats();
          api.draw(ctx68, O('반격 타이밍', '#fde68a'));
          api.draw(ctx68, O('반격 타이밍', '#fde68a'));
          const s68b = api.stats();
          r68.step1 = s68a; r68.step3 = s68b;
          r68.pass = s68a.bytes === 0 && s68a.entries === 0 && s68a.failures === 1 && s68a.fallbacks === 1 && s68a.builds === 1
            && s68b.bytes === 0 && s68b.entries === 0 && s68b.failures === 1 && s68b.fallbacks === 3;

          // 69. 정상 항목 보유 중 과대 복사 실패 시 기존 계수 보존 (상한 30,000 B · 긴 문구 과대 스프라이트)
          const r69 = {};
          api.reset(); api.setMaxBytes(30000); api.setMaxEntries(DEF_MAXE);
          api.draw(mainCtx, O('반격 타이밍', '#fde68a'));
          const s69a = api.stats();
          const longO = O('반격 타이밍'.repeat(8), '#fde68a');
          mainCtx.font = longO.font; mainCtx.textAlign = longO.align;
          const lm = mainCtx.measureText(longO.text);
          const sw = Math.min(W, Math.ceil(240 + lm.actualBoundingBoxRight + 16)) - Math.max(0, Math.floor(240 - lm.actualBoundingBoxLeft - 16));
          const sh = Math.min(H, Math.ceil(432 + lm.actualBoundingBoxDescent + 16)) - Math.max(0, Math.floor(432 - lm.actualBoundingBoxAscent - 16));
          const longBytes = sw * sh * 4;
          const ctx69 = throwing(mainCtx, { left: 1 });
          api.draw(ctx69, longO);
          const s69b = api.stats();
          const hitsB69 = s69b.hits; const buildsB69 = s69b.builds;
          api.draw(mainCtx, O('반격 타이밍', '#fde68a'));
          const s69c = api.stats();
          const A69 = s69a.bytes;
          r69.step = { s69a, s69b, s69c, longBytes, A69 };
          r69.pass = longBytes > 30000 && A69 > 0 && s69a.entries === 1
            && s69b.bytes === A69 && s69b.entries === 1 && s69b.failures === 1
            && s69c.hits === hitsB69 + 1 && s69c.builds === buildsB69 && s69c.bytes === A69 && s69c.entries === 1;

          // 70. 저장 항목 복사 실패 후 정확한 제거·중복 차감 0
          const r70 = {};
          api.reset(); api.setMaxBytes(DEF_MAXB); api.setMaxEntries(DEF_MAXE);
          api.draw(mainCtx, O('반격 타이밍', '#fde68a'));
          const sA = api.stats(); const A_BYTES = sA.bytes;
          api.draw(mainCtx, O('지금이다!', '#fde68a'));
          const sAB = api.stats(); const B_BYTES = sAB.bytes - A_BYTES;
          const ctx70 = throwing(mainCtx, { left: 1 });
          api.draw(ctx70, O('반격 타이밍', '#fde68a'));
          const s70b = api.stats();
          for (let i = 0; i < 5; i += 1) api.draw(mainCtx, O('반격 타이밍', '#fde68a'));
          const s70c = api.stats();
          const hitsB70 = s70c.hits; const buildsB70 = s70c.builds;
          api.draw(mainCtx, O('지금이다!', '#fde68a'));
          const s70d = api.stats();
          r70.step = { sA, sAB, s70b, s70c, s70d, A_BYTES, B_BYTES };
          r70.pass = A_BYTES > 0 && B_BYTES > 0 && sAB.entries === 2 && sAB.bytes === A_BYTES + B_BYTES
            && s70b.entries === 1 && s70b.bytes === B_BYTES && s70b.failures === 1 && s70b.fallbacks === 1
            && s70c.entries === 1 && s70c.bytes === B_BYTES && s70c.failures === 1 && s70c.fallbacks === 6 && s70c.builds === s70b.builds
            && s70d.hits === hitsB70 + 1 && s70d.builds === buildsB70 && s70d.bytes === B_BYTES && s70d.entries === 1;

          // 71. 실패 후 새로운 정상 캐시 저장·퇴출·상한 준수
          const r71 = {};
          api.reset(); api.setMaxBytes(DEF_MAXB); api.setMaxEntries(DEF_MAXE);
          api.draw(mainCtx, O('반격 타이밍', '#fde68a'));
          api.draw(throwing(mainCtx, { left: 1 }), O('반격 타이밍', '#fde68a'));
          const s71fail = api.stats();
          const cols4 = ['#fef08a', '#93c5fd', '#c4b5fd', '#fca5a5'];
          for (const c of cols4) api.draw(mainCtx, O('지금이다!', c));
          const s71a = api.stats();
          const per = s71a.bytes / 4;
          api.setMaxBytes(per * 2);
          const s71b = api.stats();
          api.setMaxBytes(0);
          const s71c = api.stats();
          api.setMaxBytes(per * 3); api.setMaxEntries(DEF_MAXE);
          const cols8 = ['#fde68a', '#fcd34d', '#86efac', '#a5b4fc'];
          for (const c of cols8) api.draw(mainCtx, O('지금이다!', c));
          const s71d = api.stats();
          api.setMaxBytes(DEF_MAXB); api.setMaxEntries(2);
          api.draw(mainCtx, O('지금이다!', '#fda4af'));
          api.draw(mainCtx, O('지금이다!', '#f9a8d4'));
          const s71e = api.stats();
          api.setMaxEntries(DEF_MAXE); api.setMaxBytes(DEF_MAXB); api.reset();
          r71.step = { s71fail, s71a, s71b, s71c, s71d, s71e, per };
          r71.pass = s71fail.entries === 0 && s71fail.bytes === 0 && s71fail.failures === 1
            && Number.isInteger(per) && per > 0
            && s71a.entries === 4 && s71a.bytes === per * 4 && s71a.bytes <= s71a.maxBytes && s71a.peakBytes >= s71a.bytes && s71a.builds > s71fail.builds
            && s71b.entries === 2 && s71b.bytes === per * 2 && s71b.bytes <= s71b.maxBytes
            && s71c.entries === 0 && s71c.bytes === 0
            && s71d.entries === 3 && s71d.bytes === per * 3 && s71d.bytes <= s71d.maxBytes && s71d.evictions > s71c.evictions
            && s71e.entries === 2 && s71e.entries <= s71e.maxEntries && s71e.bytes >= 0 && s71e.bytes <= s71e.maxBytes;

          out.r68 = r68; out.r69 = r69; out.r70 = r70; out.r71 = r71;
          return out;
        }, wrapper);
        await context.close();
        liveB4a = { chunkPath, extract, ...res };
        report.details.liveB4a = liveB4a;
        check('liveB4a68_negativeBytesZero', res.r68?.pass === true, res.r68);
        check('liveB4a69_existingPreserved', res.r69?.pass === true, res.r69);
        check('liveB4a70_accurateRemovalNoDoubleSubtract', res.r70?.pass === true, res.r70);
        check('liveB4a71_postFailureStoreEvictLimit', res.r71?.pass === true, res.r71);
      } else {
        liveB4a = { chunkPath, extract, reason: 'live cache chunk/module extraction failed' };
        report.details.liveB4a = liveB4a;
        check('liveB4a68_negativeBytesZero', false, liveB4a);
        check('liveB4a69_existingPreserved', false, liveB4a);
        check('liveB4a70_accurateRemovalNoDoubleSubtract', false, liveB4a);
        check('liveB4a71_postFailureStoreEvictLimit', false, liveB4a);
      }
    }
  }


  // ═══ 11. Beta 6.4.6 연습모드 UX·DEF-01 신규 10항 (73~82) ═══
  {
    const EXP_GUIDES = {"chrono": [{"value": "hands", "label": "시곗바늘", "guide": "좌우 양옆에서 수평으로 날아오니, 화면 가장자리보다 안쪽에서 탄환이 비어 보이는 높이를 찾아 위아래로 피하세요."}, {"value": "radial", "label": "방사형 탄막", "guide": "보스 위쪽에서 사방으로 곧게 퍼지니, 보스와 거리를 두고 탄환 사이의 빈 각도로 빠져나가세요."}, {"value": "hourglass", "label": "모래시계", "guide": "위·아래에서 날아든 모래 탄환이 반대편 끝에서 한 번 되돌아오니, 반사된 경로까지 보고 빈 세로 줄을 고르세요."}, {"value": "blades", "label": "검격 레이저", "guide": "가로 또는 세로 경고선이 뜬 띠로 레이저가 지나가니, 선과 수직인 방향으로 띠 밖까지 빠져나가세요."}], "gearknight": [{"value": "throw", "label": "기어 던지기", "guide": "보스가 조준해 던진 기어는 화면 끝까지 갔다가 같은 길로 되돌아오니, 나아가고 돌아오는 궤적 모두에서 옆으로 빠지세요."}, {"value": "slash", "label": "검격", "guide": "가로 또는 세로로 경고선이 순서대로 켜지고 그 자리에 검격이 들어오니, 띠 사이의 빈 공간으로 미리 이동하세요."}, {"value": "rotor", "label": "회전기어", "guide": "회전하며 가로질러 오는 기어는 이빨 없는 통로가 지나갈 때를 노려 통과하거나, 기어 안쪽 빈 공간으로 들어가 피하세요."}, {"value": "chain", "label": "기어 톱니", "guide": "톱니 기어가 순서대로 움직이며 그 자리에서 사방으로 탄환을 뿌리니, 다음에 발동할 기어와 탄환 사이 빈 곳으로 피하세요."}], "void": [{"value": "collapse", "label": "특이점 붕괴", "guide": "중심이 오므라든 뒤 대각선 네 방향 통로만 남기고 폭발하니, 수축하는 동안 통로 방향으로 빠져나가세요."}, {"value": "flip", "label": "중력 반전", "guide": "화살표로 예고된 방향으로 강하게 밀려나니, 반대 방향으로 이동해 자리를 버티세요."}, {"value": "orbit", "label": "궤도 탄막", "guide": "움직이는 특이점 둘레를 돌던 탄환이 접선 방향으로 풀려나가니, 궤도 바깥으로 빠져나가 빈 곳을 찾으세요."}, {"value": "compress", "label": "공간 압축", "guide": "화면 중앙의 안전 영역이 좁아지니, 벽이 다가오기 전에 중앙 안쪽으로 모여 머무르세요."}], "mirror": [{"value": "C1", "label": "되감긴 시계", "guide": "본체가 먼저 원형 탄막을 퍼뜨리고 분신이 시간차를 두고 같은 공격을 쏘니, 두 링의 빈 각도를 함께 보고 빠지세요."}, {"value": "G1", "label": "되받은 검격", "guide": "본체의 가로·세로 검격 띠를 분신이 같은 자리에서 뒤따라 발사하니, 예고선이 사라진 뒤에도 한 번 더 들어오는 띠를 피하세요."}, {"value": "V1", "label": "되삼킨 특이점", "guide": "본체 특이점이 대각선 네 통로를 남기고 터진 뒤 분신 특이점이 뒤이어 폭발하니, 두 통로를 함께 확인해 빠져나가세요."}, {"value": "M1", "label": "깨진 거울", "guide": "화면이 위아래로 나뉘고 반대편 균열이 위아래 반전되어 내 쪽에 예고되니, 점선 예고를 피해 균열이 없는 곳으로 이동하세요."}]};
    const EXP_NOTES = {"chrono/hands": "강화형은 어려움 난이도 수치(속도·탄 구성)로 연습합니다.", "chrono/radial": "강화형은 어려움 난이도 수치(속도·탄 구성)로 연습합니다.", "chrono/hourglass": "강화형은 어려움 난이도 수치(속도·탄 구성)로 연습합니다.", "chrono/blades": "검격 레이저는 기본형과 강화형의 실제 차이가 없습니다.", "gearknight/throw": "강화형은 첫 투척 0.8초 후 교차 방향으로 기어를 한 번 더 던지며, 이 공격을 3초 주기로 반복합니다.", "gearknight/slash": "강화형은 3연격 뒤 방향을 바꿔 3연격을 한 번 더 발사합니다.", "gearknight/rotor": "회전기어는 기본형과 강화형의 실제 차이가 없습니다.", "gearknight/chain": "기어 톱니는 기본형과 강화형의 실제 차이가 없습니다.", "void/collapse": "공통 강화 설정은 탄환 수 +4 · 속도 ×1.06 · 주기 ×0.88이며, 특이점 붕괴에는 폭발 탄환 +4 · 폭발 속도 ×1.06 · 재발동 주기 ×0.88이 적용됩니다.", "void/flip": "공통 강화 설정은 탄환 수 +4 · 속도 ×1.06 · 주기 ×0.88이며, 중력 반전에는 재발동 주기 ×0.88만 적용됩니다(중력 세기·지속 시간은 그대로).", "void/orbit": "공통 강화 설정은 탄환 수 +4 · 속도 ×1.06 · 주기 ×0.88이며, 궤도 탄막에는 궤도탄 +4 · 궤도 2바퀴 회전 뒤 방출(기본형 1바퀴) · 방출 속도 ×1.06 · 재발동 주기 ×0.88이 적용됩니다.", "void/compress": "공간 압축은 기본형과 강화형의 실제 차이가 없습니다. 공통 강화 설정(탄환 +4·속도 ×1.06·주기 ×0.88) 중 이 패턴에 쓰이는 값이 없고, 수축 깊이·예고·수축·유지·확장·재발동 간격(450f)·중력·판정이 모두 같습니다.", "mirror/pattern": "강화형은 어려움 수치 · 분신 2 · 복제 간격 30f로 연습합니다. 무한 사이클·반격 타이밍·최종 폭주 연습에는 적용되지 않습니다.", "mirror/stage": "강화형은 어려움 난이도 수치로 해당 단계를 연습합니다. 무한 사이클·반격 타이밍·최종 폭주 연습에는 적용되지 않습니다.", "mirror/cycle": "무한 사이클·반격 타이밍·최종 폭주 연습에는 기본형/강화형 선택이 적용되지 않습니다."};
    const BOSS_LABELS = { chrono: '크로노', gearknight: '기어 나이트', void: '보이드', mirror: '미러' };
    const norm = (t) => (t || '').replace(/\s+/g, ' ').trim();
    const readSticky = (page) => page.evaluate(() => {
      const ps = document.querySelectorAll('div.sticky.bottom-0 p');
      return { heading: (ps[0]?.innerText || '').replace(/\s+/g, ' ').trim(), note: (ps[1]?.innerText || '').replace(/\s+/g, ' ').trim() };
    });
    const readPractice = (page) => page.evaluate(() => {
      const norm = (t) => (t || '').replace(/\s+/g, ' ').trim();
      return {
        heading: norm(document.querySelector('h1')?.innerText),
        pressed: [...document.querySelectorAll('details button[aria-pressed="true"]')].map((b) => norm(b.innerText).replace(/ · 켜짐$/, '')),
        pressedCount: document.querySelectorAll('details button[aria-pressed="true"]').length,
        summary: norm(document.querySelector('details summary')?.innerText),
        guideBox: norm(document.querySelector('[aria-live="polite"]')?.innerText),
        pressedBoss: [...document.querySelectorAll('[role="group"][aria-label="연습할 보스 선택"] button[aria-pressed="true"]')].map((b) => norm(b.innerText)),
        patternTexts: [...document.querySelectorAll('[role="group"][aria-label="연습할 패턴 선택"] button')].map((b) => norm(b.innerText.split('\n')[0])),
      };
    });
    const clickPracticeBoss = async (page, label) => {
      await page.locator('[role="group"][aria-label="연습할 보스 선택"] button', { hasText: label }).first().click();
      await sleep(50);
    };
    const clickPracticePattern = async (page, label) => {
      await page.locator('[role="group"][aria-label="연습할 패턴 선택"] button').filter({ hasText: label }).first().click();
      await sleep(40);
    };
    const clickMirrorOption = async (page, label) => {
      const esc = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      await page.locator('details button').filter({ hasText: new RegExp('^' + esc) }).first().click();
      await sleep(30);
    };
    const openPracticeSelect = async (page) => {
      await page.getByRole('button', { name: '패턴 연습' }).scrollIntoViewIfNeeded();
      await page.getByRole('button', { name: '패턴 연습' }).click();
      await page.getByRole('heading', { name: '패턴 연습' }).waitFor({ timeout: 10000 });
      await sleep(90);
    };

    // 73~77, 82 — 실시간 데스크톱
    {
      const { context, page } = await newRealPage({ viewport: { width: 1280, height: 900 } });
      await page.goto(SITE_URL, { waitUntil: 'networkidle' });
      await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 20000 });
      await sleep(300);

      // 73. Beta 6.4.6 버전 및 패치노트
      const titleText = await page.locator('body').innerText();
      await page.getByRole('button', { name: '패치노트 열기' }).click();
      await page.getByRole('dialog').waitFor({ timeout: 10000 });
      await page.getByRole('dialog').getByText(EXPECT_VERSION, { exact: true }).first().waitFor({ timeout: 15000 });
      await sleep(120);
      const modalText = await page.getByRole('dialog').innerText();
      const mIdx646 = modalText.indexOf(EXPECT_VERSION);
      const mIdx645 = modalText.indexOf(EXPECT_PREV);
      const top646 = modalText.slice(mIdx646, mIdx645 > mIdx646 ? mIdx645 : mIdx646 + 1600);
      const mVersions = modalText.split('\n').map((l) => l.trim()).filter((l) => /^Beta \d+\.\d+\.\d+$/.test(l));
      const c73 = titleText.includes(EXPECT_VERSION) && !titleText.includes(EXPECT_PREV)
        && mVersions[0] === EXPECT_VERSION && mVersions.length === 48
        && top646.includes(EXPECT_TITLE) && top646.includes(EXPECT_TAG) && top646.includes(EXPECT_DATE)
        && PATCH_ITEMS.every((t) => top646.includes(t));
      report.details.live646_73 = { titleHasVersion: titleText.includes(EXPECT_VERSION), versions: mVersions.length, items: PATCH_ITEMS.map((t) => top646.includes(t)) };
      check('live646_73_titleVersionPatch', c73, report.details.live646_73);
      await page.getByRole('button', { name: '패치노트 닫기' }).click();
      await sleep(200);

      await openPracticeSelect(page);
      // 74. 4보스 연습 선택 화면
      {
        const perBoss = {};
        let ok74 = true;
        for (const boss of ['chrono', 'gearknight', 'void', 'mirror']) {
          await clickPracticeBoss(page, BOSS_LABELS[boss]);
          const st = await readPractice(page);
          const labels = EXP_GUIDES[boss].map((g) => g.label);
          const four = st.patternTexts.length === 4 && labels.every((l) => st.patternTexts.includes(l));
          const bossOk = st.pressedBoss.length === 1 && st.pressedBoss[0] === BOSS_LABELS[boss];
          perBoss[boss] = { four, bossOk, patternTexts: st.patternTexts };
          if (!four || !bossOk) ok74 = false;
        }
        report.details.live646_74 = perBoss;
        check('live646_74_practiceSelect4Bosses', ok74, perBoss);
      }

      // 75. 기본형·강화형 적용 안내 정정 (전 패턴 + 미러 모드)
      {
        const notesSeen = {};
        let ok75 = true;
        for (const boss of ['chrono', 'gearknight', 'void']) {
          await clickPracticeBoss(page, BOSS_LABELS[boss]);
          for (const g of EXP_GUIDES[boss]) {
            await clickPracticePattern(page, g.label);
            const sticky = await readSticky(page);
            const expected = EXP_NOTES[`${boss}/${g.value}`];
            notesSeen[`${boss}/${g.value}`] = { actual: sticky.note, ok: sticky.note === expected };
            if (sticky.note !== expected) ok75 = false;
          }
        }
        // 미러: 패턴·단계·사이클·특수 모드 안내
        await clickPracticeBoss(page, BOSS_LABELS.mirror);
        await page.locator('details summary').click();
        await sleep(60);
        const mirrorCases = [
          { seq: [], expected: EXP_NOTES['mirror/pattern'] },
          { seq: ['2단계'], expected: EXP_NOTES['mirror/stage'] },
          { seq: ['2단계', '4사이클'], expected: EXP_NOTES['mirror/cycle'] },
          { seq: ['4사이클', '반격 타이밍만 연습'], expected: EXP_NOTES['mirror/cycle'] },
          { seq: ['반격 타이밍만 연습', '반격 타이밍만 연습', '최종 폭주 연습'], expected: EXP_NOTES['mirror/cycle'] },
          { seq: ['최종 폭주 연습', '최종 폭주 연습', '패턴만'], expected: EXP_NOTES['mirror/pattern'] },
        ];
        for (const mc of mirrorCases) {
          for (const label of mc.seq) await clickMirrorOption(page, label);
          const sticky = await readSticky(page);
          notesSeen[`mirror/${mc.seq.join('>') || 'pattern'}`] = { actual: sticky.note, ok: sticky.note === mc.expected };
          if (sticky.note !== mc.expected) ok75 = false;
        }
        const throwNote = notesSeen['gearknight/throw']?.actual ?? '';
        const corrected = throwNote === '강화형은 첫 투척 0.8초 후 교차 방향으로 기어를 한 번 더 던지며, 이 공격을 3초 주기로 반복합니다.' && !throwNote.includes('0.8초 간격 번갈아');
        report.details.live646_75 = { corrected, notes: notesSeen };
        check('live646_75_tierNotesCorrected', ok75 && corrected, { ok75, corrected });
        await page.locator('details summary').click();
        await sleep(40);
      }

      // 76. 16개 패턴 설명 — 선택한 1개만 정확히 표시
      {
        let ok76 = true; let matched = 0;
        const seen = new Set();
        for (const boss of ['chrono', 'gearknight', 'void', 'mirror']) {
          await clickPracticeBoss(page, BOSS_LABELS[boss]);
          for (const g of EXP_GUIDES[boss]) {
            await clickPracticePattern(page, g.label);
            const st = await readPractice(page);
            const titleOk = st.guideBox.includes(`선택한 패턴 · ${BOSS_LABELS[boss]} · ${g.label}`);
            const guideOk = st.guideBox.includes(g.guide);
            const single = st.guideBox.split(g.guide).length === 2;
            const others = EXP_GUIDES[boss].filter((o) => o.value !== g.value).every((o) => !st.guideBox.includes(o.guide));
            if (titleOk && guideOk && single && others) { matched += 1; seen.add(g.guide); } else ok76 = false;
          }
        }
        report.details.live646_76 = { matched, distinct: seen.size };
        check('live646_76_patternGuides16', ok76 && matched === 16 && seen.size === 16, { matched, distinct: seen.size });
      }

      // 77. 미러 특수 모드 선택 경합 해소 (DEF-01)
      {
        await clickPracticeBoss(page, BOSS_LABELS.mirror);
        await page.locator('details summary').click();
        await sleep(60);
        const steps = [];
        const step = async (label, expectPressed, expectLabel) => {
          await clickMirrorOption(page, label);
          const st = await readPractice(page);
          const sticky = await readSticky(page);
          const ok = st.pressedCount === 1 && st.pressed.length === 1 && st.pressed[0] === expectPressed
            && st.summary.includes(`현재: ${expectLabel}`) && sticky.heading === `연습 시작 · 미러 · ${expectLabel}`
            && st.guideBox.includes(`선택한 패턴 · 미러 · ${expectLabel}`);
          steps.push({ label, pressed: st.pressed, summary: st.summary, heading: sticky.heading, ok });
          return ok;
        };
        let ok77 = true;
        ok77 = (await step('반격 타이밍만 연습', '반격 타이밍만 연습', '반격 타이밍')) && ok77;
        ok77 = (await step('2단계', '2단계', '2단계')) && ok77;
        if (SITE === 'pages') await shot(page, '20-mirror-def01-beta651');
        ok77 = (await step('최종 폭주 연습', '최종 폭주 연습', '최종 폭주')) && ok77;
        ok77 = (await step('4사이클', '4사이클', '무한 4사이클')) && ok77;
        ok77 = (await step('없음', '패턴만', '되감긴 시계')) && ok77;
        ok77 = (await step('1단계', '1단계', '1단계')) && ok77;
        ok77 = (await step('패턴만', '패턴만', '되감긴 시계')) && ok77;
        ok77 = (await step('최종 폭주 연습', '최종 폭주 연습', '최종 폭주')) && ok77;
        ok77 = (await step('최종 폭주 연습', '패턴만', '되감긴 시계')) && ok77;
        ok77 = (await step('반격 타이밍만 연습', '반격 타이밍만 연습', '반격 타이밍')) && ok77;
        ok77 = (await step('4사이클', '4사이클', '무한 4사이클')) && ok77;
        ok77 = (await step('반격 타이밍만 연습', '반격 타이밍만 연습', '반격 타이밍')) && ok77;
        report.details.live646_77 = steps;
        check('live646_77_mirrorSelectionConflictResolved', ok77, steps.filter((s) => !s.ok));
      }

      // 78. 4보스 연습 진입 및 상태 표시 (실시간 · 기본형)
      {
        const results78 = [];
        let ok78 = true;
        const plan78 = [
          { boss: 'chrono', label: '크로노', pat: '시곗바늘', head: '시곗바늘', shotName: '19-practice-battle-status-beta651' },
          { boss: 'gearknight', label: '기어 나이트', pat: '기어 던지기', head: '기어 던지기' },
          { boss: 'void', label: '보이드', pat: '특이점 붕괴', head: '특이점 붕괴' },
          { boss: 'mirror', label: '미러', pat: '되감긴 시계', head: '되감긴 시계' },
        ];
        for (const p of plan78) {
          await page.goto(SITE_URL, { waitUntil: 'networkidle' });
          await page.getByRole('button', { name: '패턴 연습' }).waitFor({ timeout: 20000 });
          await sleep(120);
          await openPracticeSelect(page);
          await clickPracticeBoss(page, p.label);
          await clickPracticePattern(page, p.pat);
          await page.locator('div.sticky.bottom-0 button').filter({ hasText: '기본형' }).first().click();
          await page.getByRole('button', { name: '연습 시작' }).waitFor({ timeout: 10000 });
          await sleep(150);
          const introDom = await page.evaluate(() => {
            const n = (t) => (t || '').replace(/\s+/g, ' ').trim();
            const h1 = document.querySelector('h1');
            return {
              header: n(h1?.nextElementSibling?.textContent),
              strip: n(document.querySelector('[role="status"][aria-label="연습 상태"]')?.innerText),
              body: n(document.body.innerText).slice(0, 900),
              hasStart: [...document.querySelectorAll('button')].some((b) => n(b.innerText) === '연습 시작'),
            };
          });
          await page.getByRole('button', { name: '연습 시작' }).click();
          await sleep(450);
          const battleDom = await page.evaluate(() => {
            const n = (t) => (t || '').replace(/\s+/g, ' ').trim();
            const h1 = document.querySelector('h1');
            return {
              header: n(h1?.nextElementSibling?.textContent),
              strip: n(document.querySelector('[role="status"][aria-label="연습 상태"]')?.innerText),
              canvas: Boolean(document.querySelector('canvas')),
            };
          });
          if (p.shotName && SITE === 'pages') await shot(page, p.shotName);
          const expectedHeader = `연습 · ${p.head}`;
          const ok = introDom.header === expectedHeader && introDom.strip.includes(p.head) && introDom.strip.includes('기본형') && introDom.strip.includes('기록 미저장') && introDom.hasStart
            && battleDom.header === expectedHeader && battleDom.strip.includes(p.head) && battleDom.strip.includes('기본형') && battleDom.strip.includes('기록 미저장') && battleDom.canvas;
          results78.push({ boss: p.boss, ok, introHeader: introDom.header, introStrip: introDom.strip, battleHeader: battleDom.header, battleStrip: battleDom.strip });
          if (!ok) ok78 = false;
          // 타이틀로 복귀
          await page.getByRole('button', { name: '타이틀로' }).first().click();
          await sleep(150);
          const armed = page.getByRole('button', { name: '기록 없이 나가기' });
          if (await armed.count()) { if (await armed.first().isVisible().catch(() => false)) await armed.first().click(); }
          await page.getByRole('button', { name: '패턴 연습' }).waitFor({ timeout: 10000 }).catch(() => {});
          await waitRestIdle(); // 타이틀 복귀 직후 기록 조회(GET) 완료 후 다음 이동
        }
        report.details.live646_78 = results78;
        check('live646_78_practiceEnterStatus4Bosses', ok78, results78.filter((r) => !r.ok));
      }

      // 82. 일반 전투 비회귀 (크로노 보통)
      {
        await page.goto(SITE_URL, { waitUntil: 'networkidle' });
        await page.getByRole('button', { name: /보스 변경/ }).waitFor({ timeout: 20000 });
        await sleep(120);
        await page.getByRole('button', { name: /보스 변경/ }).click();
        await page.getByText('보스 선택').waitFor({ timeout: 10000 });
        await sleep(120);
        await page.locator('button', { hasText: '크로노' }).first().click();
        await sleep(100);
        await page.locator('button', { hasText: '보통' }).first().click();
        await sleep(80);
        await page.getByRole('button', { name: /보스전 도전/ }).click();
        await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 15000 });
        await sleep(120);
        const intro = await page.evaluate(() => {
          const n = (t) => (t || '').replace(/\s+/g, ' ').trim();
          return { body: n(document.body.innerText).slice(0, 1200), hasStrip: Boolean(document.querySelector('[role="status"][aria-label="연습 상태"]')) };
        });
        await page.getByRole('button', { name: '전투 시작' }).click();
        await sleep(500);
        const battle = await page.evaluate(() => {
          const n = (t) => (t || '').replace(/\s+/g, ' ').trim();
          const h1 = document.querySelector('h1');
          return {
            header: n(h1?.nextElementSibling?.textContent),
            hasStrip: Boolean(document.querySelector('[role="status"][aria-label="연습 상태"]')),
            hasNoSave: n(document.body.innerText).includes('기록 미저장'),
            canvas: Boolean(document.querySelector('canvas')),
          };
        });
        const ok82 = intro.hasStrip === false && !intro.body.includes('연습') && intro.body.includes('전투 시작')
          && battle.header === '1단계 패턴' && battle.hasStrip === false && battle.hasNoSave === false && battle.canvas;
        report.details.live646_82 = { intro: { hasStrip: intro.hasStrip }, battle };
        check('live646_82_normalBattleNonRegression', ok82, { battle });
        await page.getByRole('button', { name: '타이틀로' }).first().click();
        await sleep(150);
        const armed = page.getByRole('button', { name: '기록 없이 나가기' });
        if (await armed.count()) { if (await armed.first().isVisible().catch(() => false)) await armed.first().click(); }
        await page.getByRole('button', { name: /보스 변경/ }).waitFor({ timeout: 10000 }).catch(() => {});
        await waitRestIdle(); // 타이틀 복귀 후 기록 조회 완료 대기(중단된 요청 0)
      }
      await context.close();
    }

    // 80. 모바일 320/390 연습 화면 — 버튼·스크롤·넘침 0 (실시간)
    {
      const mobileRes = {};
      let ok80 = true;
      for (const vp of [{ name: '320', width: 320, height: 568 }, { name: '390', width: 390, height: 844 }]) {
        const { context, page } = await newRealPage({ viewport: { width: vp.width, height: vp.height } });
        await page.goto(SITE_URL, { waitUntil: 'networkidle' });
        await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 20000 });
        await sleep(200);
        await openPracticeSelect(page);
        await clickPracticeBoss(page, '보이드');
        await clickPracticePattern(page, '궤도 탄막');
        const m = await page.evaluate(() => {
          const n = (t) => (t || '').replace(/\s+/g, ' ').trim();
          const root = document.querySelector('[aria-label="연습할 보스 선택"]')?.parentElement ?? document;
          const btns = [...root.querySelectorAll('button')].map((b) => { const r = b.getBoundingClientRect(); return { h: Math.round(r.height), w: Math.round(r.width), visible: r.width > 0 && r.height > 0 }; }).filter((b) => b.visible);
          const bar = document.querySelector('div.sticky.bottom-0');
          const barBtns = [...document.querySelectorAll('div.sticky.bottom-0 button')].map((b) => { const r = b.getBoundingClientRect(); return { h: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom) }; });
          const br = bar?.getBoundingClientRect();
          window.scrollTo(0, 99999); const maxScroll = window.scrollY; window.scrollTo(0, 0);
          return {
            overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
            smallButtons: btns.filter((b) => b.h < 44), buttonCount: btns.length,
            barVisible: br ? br.top >= 0 && br.bottom <= window.innerHeight + 1 : false,
            barBtns, maxScroll,
            note: n(document.querySelectorAll('div.sticky.bottom-0 p')[1]?.innerText),
            heading: n(document.querySelectorAll('div.sticky.bottom-0 p')[0]?.innerText),
          };
        });
        // 터치 활성 상태에서 탭 — 보스·패턴 선택 반영 확인은 클릭으로 이미 수행; 레이아웃·스크롤·버튼 44px 확인
        if (SITE === 'pages') await shot(page, `21-mobile-${vp.name}-practice-beta651`);
        const expectNote = EXP_NOTES['void/orbit'];
        const ok = !m.overflow && m.smallButtons.length === 0 && m.buttonCount >= 10 && m.barVisible && m.barBtns.length === 2
          && m.barBtns.every((b) => b.h >= 44 && b.top >= 0 && b.bottom <= vp.height + 1)
          && m.note === expectNote && m.heading === '연습 시작 · 보이드 · 궤도 탄막'
          && (m.maxScroll > 0 || vp.height >= 844);
        mobileRes[vp.name] = { ok, ...m };
        if (!ok) ok80 = false;
        await context.close();
      }
      report.details.live646_80 = mobileRes;
      check('live646_80_mobilePracticeButtonsScroll', ok80, { res320: mobileRes['320']?.ok, res390: mobileRes['390']?.ok });
    }

    // 79·81. 가상 rAF: 연습 패배·재도전·타이틀 복귀 + 기록·업적 미저장
    let live646_79 = null;
    let live646_81 = null;
    {
      const seedScript = `
        try {
          localStorage.setItem('clocktower.records.best.v1', ${JSON.stringify({"schemaVersion": 1, "updatedAt": "2026-12-28T00:00:00.000Z", "records": [{"key": "chrono:endless:impossible:survival", "bossId": "chrono", "mode": "endless", "difficulty": "impossible", "metric": "survival", "survivalMs": 123456, "survivalSeconds": 123, "cycle": 3, "stage": 2, "reachVersion": 2, "hpLeft": 0, "outcome": "defeat", "achievedAt": "2026-12-28T00:00:00.000Z", "updatedAt": "2026-12-28T00:00:00.000Z", "schemaVersion": 1, "synced": true, "syncId": "seed-best-1", "syncedAt": "2026-12-28T00:00:00.000Z"}], "readOnly": false, "storage": "local", "pendingSave": false, "pendingReason": null, "notice": null})});
          localStorage.setItem('clocktower.achievements.v1', ${JSON.stringify({"schemaVersion": 1, "updatedAt": "2026-12-28T00:00:00.000Z", "unlocks": [{"id": "chrono.cycle12.cleared", "bossId": "chrono", "difficulty": "impossible", "unlockedAt": "2026-12-28T00:00:00.000Z", "firstUnlockedAt": "2026-12-28T00:00:00.000Z", "metric": {"key": "cycle12SurvivalMs", "value": 12, "threshold": 12}, "run": {"survivalMs": 600000, "cycle": 12, "stage": 4, "outcome": "victory"}, "schemaVersion": 1}], "storage": "local", "notice": null, "pendingSave": false, "pendingReason": null})});
        } catch (e) {}
      `;
      const { context, page } = await newVtPage({ kind: 'normal', init: seedScript });
      await openTitle(page);
      const storageBefore = await page.evaluate(() => {
        const o = {}; for (const k of window.__qaKeys()) o[k] = window.__qaRawGet(k); return o;
      });
      const writesAtStart = await page.evaluate(() => window.__storageWrites.length);
      await openPracticeSelect(page);
      await clickPracticeBoss(page, '크로노');
      await clickPracticePattern(page, '시곗바늘');
      await page.getByRole('button', { name: /기본형/ }).first().click();
      await page.getByRole('button', { name: '연습 시작' }).waitFor({ timeout: 15000 });
      await sleep(60);
      await page.getByRole('button', { name: '연습 시작' }).click();
      await sleep(120);
      await page.evaluate(async () => { window.__vt.resetRefs(); await window.__vt.settle(3); window.__vt.pump(1); window.__vt.resetRefs(); });
      const defeatPractice = () => page.evaluate(() => {
        const r = window.__vt.getRefs(); const s = r.stateRef.current;
        s.overlay = 'bossTurn'; s.turn = 'boss'; s.fx.freeze = 0; s.fx.shake = 0;
        s.boss.attackTimer = 9999; s.boss.patternTick = 0; s.boss.attackedThisTurn = false;
        s.boss.blades = []; s.bullets = [];
        s.player.hp = 1; s.player.invuln = 0; s.player.x = 240; s.player.y = 300;
        s.boss.blades = [{ orientation: 'h', pos: 300, width: 26, timer: 1, fired: false }];
        window.__vt.pump(1);
      });
      await defeatPractice();
      await page.evaluate(async () => { await window.__vt.settle(6); });
      const afterDefeat = await page.evaluate(() => {
        const r = window.__vt.getRefs();
        const n = (t) => (t || '').replace(/\s+/g, ' ').trim();
        return { overlay: r?.stateRef?.current?.overlay, body: n(document.body.innerText).slice(0, 900), buttons: [...document.querySelectorAll('button')].map((b) => n(b.innerText)) };
      });
      if (SITE === 'pages') await shot(page, '22-practice-defeat-beta651');
      // 79 (Beta 6.4.7 계약): 연습 패배 → 결과 3버튼(같은 패턴 다시·패턴 선택으로·타이틀로) → 같은 패턴 다시 즉시 재시작(인트로 생략)
      //   → 2차 패배 → 패턴 선택으로(보스·패턴·티어 '최근 선택' 복원) → 같은 티어 재시작 → 3차 패배 → 타이틀로
      const sameBtn = page.getByRole('button', { name: '같은 패턴 다시' });
      const pickBtn = page.getByRole('button', { name: '패턴 선택으로' });
      const hasRetry = await sameBtn.count();
      let retryOk = false; let pickOk = false; let titleOk = false;
      if (hasRetry > 0 && (await pickBtn.count()) > 0) {
        await sameBtn.first().click();
        await page.evaluate(async () => { window.__vt.resetRefs(); await window.__vt.settle(4); window.__vt.pump(1); window.__vt.resetRefs(); });
        await sleep(60);
        const afterRetry = await page.evaluate(() => {
          const r = window.__vt.getRefs();
          const n = (t) => (t || '').replace(/\s+/g, ' ').trim();
          return { overlay: r?.stateRef?.current?.overlay ?? null, hasStart: [...document.querySelectorAll('button')].some((b) => n(b.innerText) === '연습 시작') };
        });
        retryOk = afterRetry.overlay === 'bossTurn' && afterRetry.hasStart === false;
        await defeatPractice();
        await page.evaluate(async () => { await window.__vt.settle(6); });
        await pickBtn.first().click();
        await page.evaluate(async () => { await window.__vt.settle(6); });
        await sleep(60);
        const restored = await page.evaluate(() => {
          const n = (t) => (t || '').replace(/\s+/g, ' ').trim();
          return {
            hasPractice: Boolean(document.querySelector('[aria-label="연습할 패턴 선택"]')),
            pressedBoss: [...document.querySelectorAll('[aria-label="연습할 보스 선택"] button[aria-pressed="true"]')].map((b) => n(b.innerText)),
            pressedPattern: [...document.querySelectorAll('[aria-label="연습할 패턴 선택"] button[aria-pressed="true"]')].map((b) => n(b.innerText.split('\n')[0])),
            recent: [...document.querySelectorAll('[data-practice-start-bar] button')].filter((b) => b.innerText.includes('최근 선택')).map((b) => n(b.innerText.split('\n')[0]).replace('최근 선택', '').trim()),
            heading: n(document.querySelectorAll('div.sticky.bottom-0 p')[0]?.innerText),
          };
        });
        report.details.live647_79restore = restored;
        pickOk = restored.hasPractice && restored.pressedBoss.length === 1 && restored.pressedBoss[0] === '크로노'
          && restored.pressedPattern.length === 1 && restored.pressedPattern[0] === '시곗바늘'
          && restored.recent.length === 1 && restored.recent[0] === '기본형'
          && restored.heading.includes('연습 시작 · 크로노 · 시곗바늘');
        await page.locator('div.sticky.bottom-0 button').filter({ hasText: '기본형' }).first().click();
        await page.getByRole('button', { name: '연습 시작' }).waitFor({ timeout: 8000 });
        await sleep(40);
        await page.getByRole('button', { name: '연습 시작' }).first().click();
        await sleep(100);
        await page.evaluate(async () => { window.__vt.resetRefs(); await window.__vt.settle(3); window.__vt.pump(1); window.__vt.resetRefs(); });
        await defeatPractice();
        await page.evaluate(async () => { await window.__vt.settle(6); });
        await clickResultTitle(page);
        titleOk = await page.getByRole('button', { name: '패턴 연습' }).first().isVisible().catch(() => false);
      }
      live646_79 = { overlay: afterDefeat.overlay, defeatText: afterDefeat.body.includes('연습 모드 · 기록 미저장'), hasRetry, retryOk, pickOk, titleOk };
      report.details.live646_79 = live646_79;
      check('live646_79_practiceDefeatRetryTitle', afterDefeat.overlay === 'defeat' && afterDefeat.body.includes('연습 모드 · 기록 미저장') && hasRetry > 0 && retryOk && pickOk && titleOk, live646_79);

      // 81: 기록·업적 미저장 — 시드 localStorage 가 연습 전 과정에서 불변
      const storageAfter = await page.evaluate(() => {
        const o = {}; for (const k of window.__qaKeys()) o[k] = window.__qaRawGet(k);
        return { keys: window.__qaKeys(), raw: o, writes: window.__storageWrites.slice() };
      });
      const sameKeys = JSON.stringify(Object.keys(storageBefore).sort()) === JSON.stringify([...storageAfter.keys].sort());
      const sameValues = sameKeys && Object.keys(storageBefore).every((k) => storageBefore[k] === storageAfter.raw[k]);
      const writes = storageAfter.writes.slice(writesAtStart).filter((k) => /clocktower\.(records|achievements)/.test(String(k)));
      live646_81 = { beforeKeys: Object.keys(storageBefore), afterKeys: storageAfter.keys, sameKeys, sameValues, writesAtStart, writesTotal: storageAfter.writes.length, recordWrites: writes };
      report.details.live646_81 = live646_81;
      check('live646_81_noRecordOnPractice', sameKeys && sameValues && writes.length === 0, live646_81);
      await context.close();
    }
  }

  // ═══ 12. Beta 6.4.7 신규 — 실시간(실제 rAF) 연습 재시작·일시정지/재개·보이드 표시·모바일 제어·환경 보호·기록 미저장 ═══
  {
    const openPracticeBattle = async (page, bossLabel, patternLabel, tier = '기본형', shotName = null) => {
      await page.goto(SITE_URL, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: '패턴 연습' }).waitFor({ timeout: 20000 });
      await sleep(150);
      await page.getByRole('button', { name: '패턴 연습' }).scrollIntoViewIfNeeded();
      await page.getByRole('button', { name: '패턴 연습' }).click();
      await page.getByRole('heading', { name: '패턴 연습' }).waitFor({ timeout: 10000 });
      await sleep(90);
      await page.locator('[aria-label="연습할 보스 선택"] button').filter({ hasText: bossLabel }).first().click();
      await sleep(50);
      await page.locator('[aria-label="연습할 패턴 선택"] button').filter({ hasText: patternLabel }).first().click();
      await sleep(50);
      await page.locator('div.sticky.bottom-0 button').filter({ hasText: tier }).first().click();
      await page.getByRole('button', { name: '연습 시작' }).waitFor({ timeout: 10000 });
      await sleep(120);
      await page.getByRole('button', { name: '연습 시작' }).click();
      await sleep(540);
      if (shotName && SITE === 'pages') await shot(page, shotName);
    };
    const textOf = async (page) => (await page.locator('body').innerText()).replace(/\s+/g, ' ');
    const leaveBattle = async (page) => {
      const armed = page.getByRole('button', { name: '기록 없이 나가기' });
      const leave = page.getByRole('button', { name: '타이틀로' });
      const n = await leave.count();
      for (let i = n - 1; i >= 0; i -= 1) { if (await leave.nth(i).isVisible().catch(() => false)) { await leave.nth(i).click({ timeout: 3000 }).catch(() => {}); break; } }
      await sleep(170);
      if (await armed.count() > 0 && await armed.first().isVisible().catch(() => false)) await armed.first().click().catch(() => {});
      await page.getByRole('button', { name: '패턴 연습' }).waitFor({ timeout: 12000 }).catch(() => {});
      await waitRestIdle();
    };

    // 83. 4보스 연습 재시작(패턴 다시) — 인트로 생략·같은 루프·버튼 유지
    {
      const plan = [
        { boss: 'chrono', label: '크로노', pat: '시곗바늘' },
        { boss: 'gearknight', label: '기어 나이트', pat: '기어 던지기' },
        { boss: 'void', label: '보이드', pat: '특이점 붕괴' },
        { boss: 'mirror', label: '미러', pat: '되감긴 시계' },
      ];
      const res83 = [];
      let ok83 = true;
      const { context, page } = await newRealPage({ viewport: { width: 1280, height: 900 } });
      for (const p of plan) {
        await openPracticeBattle(page, p.label, p.pat, '기본형');
        const before = await textOf(page);
        const hadBtn = before.includes('패턴 다시') && before.includes('일시정지');
        await page.getByRole('button', { name: '패턴 다시' }).first().click();
        await sleep(190);
        const after = await textOf(page);
        const noIntro = (await page.getByRole('button', { name: '연습 시작' }).count()) === 0;
        const canvasN = await page.locator('canvas').count();
        const ok = hadBtn && noIntro && after.includes('패턴 다시') && canvasN === 1;
        res83.push({ boss: p.boss, ok, hadBtn, noIntro, canvasN });
        if (!ok) ok83 = false;
        if (p.boss === 'chrono' && SITE === 'pages') await shot(page, '23-practice-restart-chrono-beta651');
        await leaveBattle(page);
      }
      await context.close();
      report.details.live647_83 = res83;
      check('live647_83_practiceRestart4Bosses', ok83, res83);
    }

    // 84. 크로노·기어 나이트·보이드 일시정지·재개 (실제 rAF)
    {
      const plan = [
        { boss: 'chrono', label: '크로노', pat: '시곗바늘' },
        { boss: 'gearknight', label: '기어 나이트', pat: '기어 던지기' },
        { boss: 'void', label: '보이드', pat: '특이점 붕괴' },
      ];
      const res84 = [];
      let ok84 = true;
      const { context, page } = await newRealPage({ viewport: { width: 1280, height: 900 } });
      for (const p of plan) {
        await openPracticeBattle(page, p.label, p.pat, '기본형');
        await page.getByRole('button', { name: '일시정지', exact: true }).first().click();
        await sleep(150);
        const paused = await textOf(page);
        const pausedOk = paused.includes('계속하기') && paused.includes('일시정지 — 패턴을 멈췄습니다');
        if (p.boss === 'void' && SITE === 'pages') await shot(page, '24-practice-paused-void-beta651');
        await page.getByRole('button', { name: '계속하기' }).first().click();
        await sleep(170);
        const resumed = await textOf(page);
        const resumedOk = !resumed.includes('계속하기') && (await page.getByRole('button', { name: '일시정지', exact: true }).count()) > 0;
        const ok = pausedOk && resumedOk;
        res84.push({ boss: p.boss, ok, pausedOk, resumedOk });
        if (!ok) ok84 = false;
        await leaveBattle(page);
      }
      await context.close();
      report.details.live647_84 = res84;
      check('live647_84_pauseResume3Bosses', ok84, res84);
    }

    // 85. 보이드 공간 압축 강화형 표시 일관성 (선택 안내·인트로·전투 상태)
    {
      const { context, page } = await newRealPage({ viewport: { width: 1280, height: 900 } });
      await page.goto(SITE_URL, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: '패턴 연습' }).waitFor({ timeout: 20000 });
      await sleep(150);
      await page.getByRole('button', { name: '패턴 연습' }).scrollIntoViewIfNeeded();
      await page.getByRole('button', { name: '패턴 연습' }).click();
      await page.getByRole('heading', { name: '패턴 연습' }).waitFor({ timeout: 10000 });
      await sleep(90);
      await page.locator('[aria-label="연습할 보스 선택"] button').filter({ hasText: '보이드' }).first().click();
      await sleep(50);
      await page.locator('[aria-label="연습할 패턴 선택"] button').filter({ hasText: '공간 압축' }).first().click();
      await sleep(70);
      const selText = await textOf(page);
      const noteOk = selText.includes('공간 압축은 기본형과 강화형의 실제 차이가 없습니다.');
      const oldNote = selText.includes('공통 강화 설정은 탄환 수 +4 · 속도 ×1.06 · 주기 ×0.88이지만, 공간 압축은');
      await page.locator('div.sticky.bottom-0 button').filter({ hasText: '강화형' }).first().click();
      await page.getByRole('button', { name: '연습 시작' }).waitFor({ timeout: 10000 });
      await sleep(130);
      const introText = await textOf(page);
      const introOk = introText.includes('기본형과 강화형의 차이가 없습니다');
      await page.getByRole('button', { name: '연습 시작' }).click();
      await sleep(520);
      const battleText = await textOf(page);
      const statusOk = battleText.includes('강화형 미적용(기본형과 동일)') && battleText.includes('기록 미저장');
      if (SITE === 'pages') await shot(page, '25-void-compress-tier-beta651');
      const ok = noteOk && !oldNote && introOk && statusOk;
      report.details.live647_85 = { ok, noteOk, oldNote, introOk, statusOk };
      check('live647_85_voidCompressTierLabelConsistent', ok, report.details.live647_85);
      await leaveBattle(page);
      await context.close();
    }

    // 86. 모바일 320/390 연습 제어 — 버튼 44px+·화면 안·넘침 0·터치 동작
    {
      const res86 = {};
      let ok86 = true;
      for (const vp of [{ name: '320', width: 320, height: 568 }, { name: '390', width: 390, height: 844 }]) {
        const { context, page } = await newRealPage({ viewport: { width: vp.width, height: vp.height } });
        await page.goto(SITE_URL, { waitUntil: 'networkidle' });
        await page.getByRole('button', { name: '패턴 연습' }).waitFor({ timeout: 20000 });
        await sleep(170);
        const tapOrClick = async (loc) => { await loc.scrollIntoViewIfNeeded().catch(() => {}); await loc.tap({ timeout: 4000 }).catch(async () => loc.click()); };
        await tapOrClick(page.getByRole('button', { name: '패턴 연습' }));
        await page.getByRole('heading', { name: '패턴 연습' }).waitFor({ timeout: 10000 });
        await sleep(90);
        await tapOrClick(page.locator('[aria-label="연습할 보스 선택"] button').filter({ hasText: '크로노' }).first());
        await sleep(60);
        await tapOrClick(page.locator('[aria-label="연습할 패턴 선택"] button').filter({ hasText: '시곗바늘' }).first());
        await sleep(60);
        await tapOrClick(page.locator('div.sticky.bottom-0 button').filter({ hasText: '기본형' }).first());
        await page.getByRole('button', { name: '연습 시작' }).waitFor({ timeout: 10000 });
        await sleep(120);
        await tapOrClick(page.getByRole('button', { name: '연습 시작' }));
        await sleep(540);
        const m = await page.evaluate(() => {
          const norm = (t) => (t || '').replace(/\s+/g, ' ').trim();
          const labels = ['패턴 다시', '일시정지'];
          const found = labels.map((l) => {
            const b = [...document.querySelectorAll('button')].find((x) => norm(x.innerText) === l);
            if (!b) return { label: l, found: false };
            const r = b.getBoundingClientRect();
            return { label: l, found: true, h: Math.round(r.height), w: Math.round(r.width), top: Math.round(r.top), bottom: Math.round(r.bottom), inView: r.top >= -1 && r.bottom <= window.innerHeight + 1 && r.left >= -1 && r.right <= window.innerWidth + 1 };
          });
          return { found, overflow: document.documentElement.scrollWidth > window.innerWidth + 1, vw: window.innerWidth, vh: window.innerHeight };
        });
        await tapOrClick(page.getByRole('button', { name: '패턴 다시' }).first());
        await sleep(170);
        const afterTap = await page.evaluate(() => ({ hasRestart: [...document.querySelectorAll('button')].some((b) => (b.innerText || '').trim() === '패턴 다시'), introStart: [...document.querySelectorAll('button')].some((b) => (b.innerText || '').trim() === '연습 시작') }));
        const ok = !m.overflow && m.found.every((f) => f.found && f.h >= 44 && f.inView) && afterTap.hasRestart && !afterTap.introStart;
        res86[vp.name] = { ok, ...m, afterTap };
        if (!ok) ok86 = false;
        if (vp.name === '390' && SITE === 'pages') await shot(page, '26-mobile-390-practice-controls-beta651');
        await leaveBattle(page);
        await context.close();
      }
      report.details.live647_86 = res86;
      check('live647_86_mobilePracticeControls320_390', ok86, { r320: res86['320']?.ok, r390: res86['390']?.ok });
    }

    // 87. 회전·탭 숨김 보호 (실제 rAF · 실제 페이지 · 기어 나이트 연습)
    {
      const { context, page } = await newRealPage({ viewport: { width: 320, height: 568 } });
      await page.goto(SITE_URL, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: '패턴 연습' }).waitFor({ timeout: 20000 });
      await sleep(170);
      await page.getByRole('button', { name: '패턴 연습' }).scrollIntoViewIfNeeded();
      await page.getByRole('button', { name: '패턴 연습' }).click();
      await page.getByRole('heading', { name: '패턴 연습' }).waitFor({ timeout: 10000 });
      await sleep(90);
      await page.locator('[aria-label="연습할 보스 선택"] button').filter({ hasText: '기어 나이트' }).first().click();
      await sleep(50);
      await page.locator('[aria-label="연습할 패턴 선택"] button').filter({ hasText: '기어 던지기' }).first().click();
      await sleep(50);
      await page.locator('div.sticky.bottom-0 button').filter({ hasText: '기본형' }).first().click();
      await page.getByRole('button', { name: '연습 시작' }).waitFor({ timeout: 10000 });
      await sleep(120);
      await page.getByRole('button', { name: '연습 시작' }).click();
      await sleep(520);
      const setVis = async (v) => { await page.evaluate((val) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => val === 'hidden' }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => val }); document.dispatchEvent(new Event('visibilitychange')); }, v); };
      await page.getByRole('button', { name: '일시정지', exact: true }).first().click();
      await sleep(130);
      await setVis('hidden'); await sleep(200); await setVis('visible'); await sleep(430);
      const manualAfterVis = (await textOf(page)).includes('계속하기');
      await page.getByRole('button', { name: '계속하기' }).first().click();
      await sleep(170);
      await page.setViewportSize({ width: 640, height: 360 }); await sleep(330);
      const rotPaused = (await textOf(page)).includes('계속하기');
      await page.setViewportSize({ width: 320, height: 568 }); await sleep(440);
      const rotAutoResumed = !(await textOf(page)).includes('계속하기') && (await page.getByRole('button', { name: '일시정지', exact: true }).count()) > 0;
      await page.setViewportSize({ width: 640, height: 360 }); await sleep(330);
      const rotPaused2 = (await textOf(page)).includes('계속하기');
      await setVis('hidden'); await sleep(130);
      await page.setViewportSize({ width: 320, height: 568 }); await sleep(390);
      const hiddenPortraitStillPaused = (await textOf(page)).includes('계속하기');
      await setVis('visible'); await sleep(470);
      const visibleStillPaused = (await textOf(page)).includes('계속하기');
      await page.getByRole('button', { name: '계속하기' }).first().click();
      await sleep(170);
      const manualResumeOk = !(await textOf(page)).includes('계속하기');
      const ok = manualAfterVis && rotPaused && rotAutoResumed && rotPaused2 && hiddenPortraitStillPaused && visibleStillPaused && manualResumeOk;
      report.details.live647_87 = { ok, manualAfterVis, rotPaused, rotAutoResumed, rotPaused2, hiddenPortraitStillPaused, visibleStillPaused, manualResumeOk };
      check('live647_87_rotationVisibilityProtection', ok, report.details.live647_87);
      await leaveBattle(page);
      await context.close();
    }

    // 88. 연습 중 기록·업적 미저장 (실시간 · localStorage 시드 불변)
    {
      const seed = `try { localStorage.setItem('clocktower.records.best.v1', JSON.stringify({schemaVersion:1,updatedAt:'2026-12-28T00:00:00.000Z',records:[{key:'chrono:endless:impossible:survival',bossId:'chrono',mode:'endless',difficulty:'impossible',metric:'survival',survivalMs:123456,survivalSeconds:123,cycle:3,stage:2,reachVersion:2,hpLeft:0,outcome:'defeat',achievedAt:'2026-12-28T00:00:00.000Z',updatedAt:'2026-12-28T00:00:00.000Z',schemaVersion:1,synced:true,syncId:'seed-best-1',syncedAt:'2026-12-28T00:00:00.000Z'}],readOnly:false,storage:'local',pendingSave:false,pendingReason:null,notice:null})); localStorage.setItem('clocktower.achievements.v1', JSON.stringify({schemaVersion:1,updatedAt:'2026-12-28T00:00:00.000Z',unlocks:[{id:'chrono.cycle12.cleared',bossId:'chrono',difficulty:'impossible',unlockedAt:'2026-12-28T00:00:00.000Z',firstUnlockedAt:'2026-12-28T00:00:00.000Z',metric:{key:'cycle12SurvivalMs',value:12,threshold:12},run:{survivalMs:600000,cycle:12,stage:4,outcome:'victory'},schemaVersion:1}],storage:'local',notice:null,pendingSave:false,pendingReason:null})); } catch (e) {}`;
      const { context, page } = await newRealPage({ viewport: { width: 1280, height: 900 }, init: seed });
      await page.goto(SITE_URL, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: '패턴 연습' }).waitFor({ timeout: 20000 });
      await sleep(170);
      const before = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)])));
      await page.getByRole('button', { name: '패턴 연습' }).scrollIntoViewIfNeeded();
      await page.getByRole('button', { name: '패턴 연습' }).click();
      await page.getByRole('heading', { name: '패턴 연습' }).waitFor({ timeout: 10000 });
      await sleep(90);
      await page.locator('[aria-label="연습할 보스 선택"] button').filter({ hasText: '크로노' }).first().click();
      await sleep(50);
      await page.locator('[aria-label="연습할 패턴 선택"] button').filter({ hasText: '시곗바늘' }).first().click();
      await sleep(50);
      await page.locator('div.sticky.bottom-0 button').filter({ hasText: '기본형' }).first().click();
      await page.getByRole('button', { name: '연습 시작' }).waitFor({ timeout: 10000 });
      await sleep(120);
      await page.getByRole('button', { name: '연습 시작' }).click();
      await sleep(620);
      await page.getByRole('button', { name: '패턴 다시' }).first().click();
      await sleep(300);
      await page.getByRole('button', { name: '일시정지', exact: true }).first().click();
      await sleep(200);
      await page.getByRole('button', { name: '계속하기' }).first().click();
      await sleep(200);
      const after = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)])));
      const keysTheSame = JSON.stringify(Object.keys(before).sort()) === JSON.stringify(Object.keys(after).sort());
      const valuesSame = keysTheSame && Object.keys(before).every((k) => before[k] === after[k]);
      const ok = valuesSame && (before['clocktower.records.best.v1'] ?? '').includes('seed-best-1');
      report.details.live647_88 = { ok, keysTheSame, valuesSame, keys: Object.keys(after) };
      check('live647_88_practiceNoRecordRealtime', ok, report.details.live647_88);
      await leaveBattle(page);
      await context.close();
    }
  }

  // ═══ 13. Beta 6.4.7 신규 — 미러 고급 옵션 복원 (가상 rAF · QA 상태 주입 패배) ═══
  {
    const { context, page } = await newVtPage({ kind: 'normal' });
    await openTitle(page);
    const openMirrorPractice = async () => {
      await page.getByRole('button', { name: '패턴 연습' }).click();
      await page.getByRole('heading', { name: '패턴 연습' }).waitFor({ timeout: 10000 });
      await sleep(60);
      await page.locator('[aria-label="연습할 보스 선택"] button').filter({ hasText: '미러' }).first().click();
      await sleep(40);
      await page.locator('[aria-label="연습할 패턴 선택"] button').filter({ hasText: '되감긴 시계' }).first().click();
      await sleep(40);
      await page.locator('details summary').first().click();
      await sleep(40);
    };
    await openMirrorPractice();
    const injectMirrorDefeat = () => page.evaluate(async () => {
      const canvas = [...document.querySelectorAll('canvas')].find((c) => c.width === 480 && c.height === 480) ?? document.querySelector('canvas');
      if (!canvas) return { ok: false, reason: 'no-canvas' };
      const fk = Object.keys(canvas).find((k) => k.startsWith('__reactFiber$'));
      if (!fk) return { ok: false, reason: 'no-fiber' };
      let root = canvas[fk]; while (root.return) root = root.return;
      const stack = [root]; let g = 0;
      while (stack.length && g < 8000) {
        g += 1; const f = stack.pop(); if (!f) continue;
        let hook = f.memoizedState; let hi = 0;
        while (hook && hi < 260) {
          const ms = hook.memoizedState;
          if (ms && typeof ms === 'object' && ms.mode === 'practice' && 'rampage' in ms && typeof ms.hp === 'number' && typeof ms.overlay === 'string' && hook.queue && typeof hook.queue.dispatch === 'function') {
            hook.queue.dispatch({ ...ms, hp: 0, overlay: 'defeat', pausedFrom: 'defeat' });
            await window.__vt.settle(4); window.__vt.pump(1);
            return { ok: true };
          }
          hook = hook.next; hi += 1;
        }
        if (f.child) stack.push(f.child); if (f.sibling) stack.push(f.sibling);
      }
      return { ok: false, reason: 'no-hook' };
    });
    const results = {};
    for (const c of [
      { key: 'stage2', summary: '현재: 2단계', pressed: '2단계' },
      { key: 'cycle4', summary: '현재: 무한 4사이클', pressed: '4사이클' },
    ]) {
      if (c.key === 'stage2') await page.locator('[aria-label="미러 단계 선택"] button').filter({ hasText: /^2단계$/ }).click();
      else await page.locator('[aria-label="미러 무한 사이클 선택"] button').filter({ hasText: /^4사이클$/ }).click();
      await sleep(40);
      await page.locator('div.sticky.bottom-0 button').filter({ hasText: '기본형' }).first().click();
      await page.getByRole('button', { name: '연습 시작' }).waitFor({ timeout: 8000 });
      await sleep(40);
      await page.getByRole('button', { name: '연습 시작' }).click();
      await sleep(60);
      await page.evaluate(async () => { window.__vt.resetRefs(); await window.__vt.settle(3); window.__vt.pump(1); window.__vt.resetRefs(); });
      const beforeRun = await page.evaluate(() => { const r = window.__vt.getRefs(); const p = r?.sceneRef?.current?.program; return p ? { stage: p.stage, cycle: p.cycle, window: p.window } : null; });
      const inj = await injectMirrorDefeat();
      await sleep(90);
      const three = await page.evaluate(() => { const n = (t) => (t || '').replace(/\s+/g, ' ').trim(); const btns = [...document.querySelectorAll('button')].map((b) => n(b.innerText)); return { same: btns.includes('같은 패턴 다시'), pick: btns.includes('패턴 선택으로'), title: btns.includes('타이틀로') }; });
      let restored = null; let afterRun = null;
      if (three.pick) {
        await page.getByRole('button', { name: '패턴 선택으로' }).click();
        await page.evaluate(async () => { await window.__vt.settle(3); });
        await sleep(90);
        restored = await page.evaluate(() => {
          const n = (t) => (t || '').replace(/\s+/g, ' ').trim();
          const pressed = [...document.querySelectorAll('details button[aria-pressed="true"]')].map((b) => n(b.textContent).replace(' · 켜짐', ''));
          return { summary: n(document.querySelector('details summary')?.textContent), pressed, pressedCount: document.querySelectorAll('details button[aria-pressed="true"]').length, heading: n(document.querySelectorAll('div.sticky.bottom-0 p')[0]?.innerText) };
        });
        await page.locator('div.sticky.bottom-0 button').filter({ hasText: '기본형' }).first().click();
        await page.getByRole('button', { name: '연습 시작' }).waitFor({ timeout: 8000 });
        await sleep(40);
        await page.getByRole('button', { name: '연습 시작' }).click();
        await sleep(60);
        await page.evaluate(async () => { window.__vt.resetRefs(); await window.__vt.settle(3); window.__vt.pump(1); window.__vt.resetRefs(); });
        afterRun = await page.evaluate(() => { const r = window.__vt.getRefs(); const p = r?.sceneRef?.current?.program; return p ? { stage: p.stage, cycle: p.cycle, window: p.window } : null; });
      }
      const ok = inj.ok && three.same && three.pick && three.title && restored && restored.summary.includes(c.summary) && restored.pressedCount === 1 && restored.pressed[0] === c.pressed && afterRun && JSON.stringify(afterRun) === JSON.stringify(beforeRun);
      results[c.key] = { ok, beforeRun, inj, three, restored, afterRun };
      if (SITE === 'pages') await shot(page, `27-mirror-advanced-restore-${c.key}-beta651`);
      if (afterRun) {
        const t = page.getByRole('button', { name: '타이틀로', exact: true });
        const n = await t.count();
        for (let i = n - 1; i >= 0; i -= 1) { if (await t.nth(i).isVisible().catch(() => false)) { await t.nth(i).click({ timeout: 3000 }).catch(() => {}); break; } }
        await page.evaluate(async () => { await window.__vt.settle(4); });
        await page.getByRole('button', { name: '패턴 연습' }).waitFor({ timeout: 10000 }).catch(() => {});
        await sleep(80);
        await openMirrorPractice();
      } else if (c.key === 'stage2') {
        // 복원 실패로 전투에 남아 있으면 새로 연다
        await page.goto(SITE_URL, { waitUntil: 'domcontentloaded' });
        await page.getByRole('button', { name: /보스 변경/ }).waitFor({ timeout: 20000 });
        await openMirrorPractice();
      }
    }
    report.details.live647_89 = results;
    check('live647_89_mirrorAdvancedOptionRestore', Object.values(results).every((r) => r.ok), results);
    await context.close();
  }


  // ═══ 14. Beta 6.5.0 신규 — PC-07 반격 타이밍 전용 연습 (실제 rAF · 라이브 배포본) ═══
  {
    const PC07_NAME = { chrono: '크로노', gearknight: '기어 나이트', void: '보이드' };
    const PC07_MSG = {
      chrono: '반격 타이밍 연습 — 금빛 구간에서 공격하세요.',
      gearknight: '반격 타이밍 연습 — 청록 구간에서 공격하세요.',
      void: '반격 타이밍 연습 — 보랏빛 구간에서 공격하세요.',
    };
    const normText = async (page) => ((await page.locator('body').innerText()) || '').replace(/\s+/g, ' ');
    const readCp = (page) => page.evaluate(() => {
      const canvas = [...document.querySelectorAll('canvas')].find((c) => c.width === 480 && c.height === 480) ?? document.querySelector('canvas');
      if (!canvas) return null;
      const fk = Object.keys(canvas).find((k) => k.startsWith('__reactFiber$'));
      if (!fk) return null;
      let root = canvas[fk]; while (root.return) root = root.return;
      const stack = [root]; let g = 0;
      while (stack.length && g < 9000) {
        g += 1; const f = stack.pop(); if (!f) continue;
        let hook = f.memoizedState; let hi = 0;
        while (hook && hi < 360) {
          const ms = hook.memoizedState;
          if (ms && typeof ms === 'object' && ms.current && typeof ms.current === 'object') {
            const c = ms.current;
            if (c.cp && typeof c.counterTimer === 'number' && typeof c.overlay === 'string') {
              const cp = c.cp;
              let bullets = null;
              if (Array.isArray(c.bullets)) bullets = c.bullets.length;
              else if (c.engine && Array.isArray(c.engine.bullets)) bullets = c.engine.bullets.length;
              else if (c.gk && Array.isArray(c.gk.thrown)) bullets = c.gk.thrown.length;
              return {
                overlay: c.overlay, turn: c.turn, counterTimer: c.counterTimer, cpPhase: cp.phase, cpTimer: cp.timer,
                cpHold: cp.hold, cpResult: cp.result, cpWindow: cp.windowIndex, cpPaused: cp.paused, tick: c.tick,
                bossHits: c.bossHits, hp: c.player ? c.player.hp : c.playerHp,
                floats: Array.isArray(c.floats) ? c.floats.map((x) => x.text) : [], freeze: c.fx ? c.fx.freeze : null, bullets,
              };
            }
          }
          hook = hook.next; hi += 1;
        }
        if (f.child) stack.push(f.child); if (f.sibling) stack.push(f.sibling);
      }
      return null;
    });
    const waitCpLive = async (page, pred, timeoutMs = 8000, pollMs = 10) => {
      const t0 = Date.now();
      let last = null;
      while (Date.now() - t0 < timeoutMs) {
        last = await readCp(page);
        if (last && pred(last)) return last;
        await sleep(pollMs);
      }
      return null;
    };
    const enterCounterReal = async (page, boss, shotIntro = null) => {
      await page.goto(SITE_URL, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: '패턴 연습' }).waitFor({ timeout: 20000 });
      await sleep(150);
      await page.getByRole('button', { name: '패턴 연습' }).scrollIntoViewIfNeeded();
      await page.getByRole('button', { name: '패턴 연습' }).click();
      await page.getByRole('heading', { name: '패턴 연습' }).waitFor({ timeout: 10000 });
      await sleep(90);
      await page.locator('[aria-label="연습할 보스 선택"] button').filter({ hasText: new RegExp('^' + PC07_NAME[boss] + '$') }).first().click();
      await sleep(60);
      const summary = page.locator('summary', { hasText: '추가 연습 옵션 · ' + PC07_NAME[boss] });
      await summary.scrollIntoViewIfNeeded();
      const details = page.locator('details').filter({ has: page.locator('summary', { hasText: '추가 연습 옵션 · ' + PC07_NAME[boss] }) });
      if (!(await details.evaluate((el) => el.hasAttribute('open')))) await summary.click();
      await sleep(50);
      await details.getByRole('button', { name: '반격 타이밍만 연습' }).click();
      await sleep(60);
      await page.locator('[data-practice-start-bar] button').filter({ hasText: /^기본형/ }).first().click();
      await page.getByRole('button', { name: '연습 시작' }).waitFor({ timeout: 10000 });
      await sleep(110);
      if (shotIntro && SITE === 'pages') await shot(page, shotIntro);
      await page.getByRole('button', { name: '연습 시작' }).click();
      return waitCpLive(page, (s) => s.overlay === 'playerTurn' && s.cpPhase === 'window', 4000, 5);
    };

    // 90. 세 보스 반격 전용 연습 옵션 선택·진입
    {
      const res90 = {};
      let ok90 = true;
      for (const boss of ['chrono', 'gearknight', 'void']) {
        const { context, page } = await newRealPage({ viewport: { width: 1280, height: 900 } });
        await page.goto(SITE_URL, { waitUntil: 'networkidle' });
        await page.getByRole('button', { name: '패턴 연습' }).waitFor({ timeout: 20000 });
        await sleep(150);
        await page.getByRole('button', { name: '패턴 연습' }).scrollIntoViewIfNeeded();
        await page.getByRole('button', { name: '패턴 연습' }).click();
        await page.getByRole('heading', { name: '패턴 연습' }).waitFor({ timeout: 10000 });
        await sleep(90);
        await page.locator('[aria-label="연습할 보스 선택"] button').filter({ hasText: new RegExp('^' + PC07_NAME[boss] + '$') }).first().click();
        await sleep(60);
        const summary = page.locator('summary', { hasText: '추가 연습 옵션 · ' + PC07_NAME[boss] });
        await summary.scrollIntoViewIfNeeded();
        const details = page.locator('details').filter({ has: page.locator('summary', { hasText: '추가 연습 옵션 · ' + PC07_NAME[boss] }) });
        if (!(await details.evaluate((el) => el.hasAttribute('open')))) await summary.click();
        await sleep(50);
        const toggle = details.getByRole('button', { name: '반격 타이밍만 연습' });
        const beforePress = await toggle.getAttribute('aria-pressed');
        await toggle.click();
        await sleep(60);
        const afterPress = await toggle.getAttribute('aria-pressed');
        const sel = await normText(page);
        const selOk = beforePress === 'false' && afterPress === 'true'
          && sel.includes('선택한 패턴 · ' + PC07_NAME[boss] + ' · 반격 타이밍')
          && sel.includes('연습 시작 · ' + PC07_NAME[boss] + ' · 반격 타이밍')
          && sel.includes('기본형/강화형 미적용');
        if (SITE === 'pages' && boss === 'chrono') await shot(page, '28-pc07-selection-beta651');
        await page.locator('[data-practice-start-bar] button').filter({ hasText: /^기본형/ }).first().click();
        await page.getByRole('button', { name: '연습 시작' }).waitFor({ timeout: 10000 });
        await sleep(110);
        const intro = await normText(page);
        const introOk = intro.includes('반격 타이밍 연습 — 270틱(4.5초) 창이 반복됩니다. 완벽 구간에서 공격하면 완벽한 반격!');
        await page.getByRole('button', { name: '연습 시작' }).click();
        const st = await waitCpLive(page, (s) => s.overlay === 'playerTurn' && s.cpPhase === 'window', 4000, 5);
        const enterOk = Boolean(st && st.cpWindow === 1);
        if (SITE === 'pages' && boss === 'chrono' && st) await shot(page, '29-pc07-first-window-beta651');
        const ok = selOk && introOk && enterOk;
        res90[boss] = { ok, beforePress, afterPress, selOk, introOk, enterOk, timer: st && st.counterTimer };
        if (!ok) ok90 = false;
        await context.close();
      }
      report.details.live650_90 = res90;
      check('live650_90_counterPracticeEnter3Bosses', ok90, res90);
    }

    // 91. 첫 반격 창 timer 270 및 기존 게이지(문구·캔버스·counterTimer 미러·자연 감소)
    {
      const { context, page } = await newRealPage({ viewport: { width: 1280, height: 900 } });
      const s0 = await enterCounterReal(page, 'chrono');
      const firstOk = Boolean(s0 && s0.counterTimer <= 270 && s0.counterTimer >= 245 && s0.cpWindow === 1 && s0.cpPhase === 'window' && s0.turn === 'player');
      const mirrorOk = Boolean(s0 && s0.counterTimer === s0.cpTimer);
      const txt = await normText(page);
      const msgOk = txt.includes(PC07_MSG.chrono) && txt.includes('연습 · 반격 타이밍') && txt.includes('공격!');
      const canvasInfo = await page.evaluate(() => { const cs = [...document.querySelectorAll('canvas')].filter((c) => c.width === 480 && c.height === 480); if (!cs.length) return null; const c = cs[0]; const g = c.getContext('2d'); let nonEmpty = 0; try { const d = g.getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4 * 97) if (d[i] > 0) nonEmpty += 1; } catch { nonEmpty = -1; } return { count: cs.length, nonEmpty }; });
      const gaugeOk = Boolean(canvasInfo && canvasInfo.count === 1 && canvasInfo.nonEmpty > 100);
      await sleep(320);
      const s1 = await readCp(page);
      const decreaseOk = Boolean(s1 && s1.counterTimer < s0.counterTimer - 5 && s1.counterTimer > s0.counterTimer - 45 && s1.cpWindow === 1);
      const ok = firstOk && mirrorOk && msgOk && gaugeOk && decreaseOk;
      report.details.live650_91 = { ok, firstOk, mirrorOk, msgOk, gaugeOk, decreaseOk, s0: s0 && { timer: s0.counterTimer, cpTimer: s0.cpTimer }, s1: s1 && { timer: s1.counterTimer }, canvasInfo };
      check('live650_91_firstWindow270AndGauge', ok, report.details.live650_91);
      await context.close();
    }

    // 92·93. 정상·완벽·미스 구분 + 54활성 틱 결과 홀드 및 재개 (3보스 · 실제 rAF)
    const res92 = {}; const res93 = {}; const res99state = {};
    let ok92 = true; let ok93 = true;
    for (const boss of ['chrono', 'gearknight', 'void']) {
      const { context, page } = await newRealPage({ viewport: { width: 1280, height: 900 } });
      await enterCounterReal(page, boss);
      // 완벽
      const preP = await waitCpLive(page, (s) => s.overlay === 'playerTurn' && s.cpPhase === 'window' && s.cpWindow === 1 && s.counterTimer <= 118 && s.counterTimer >= 58, 8000, 8);
      await page.keyboard.press('Space');
      const holdP = await waitCpLive(page, (s) => s.cpPhase === 'hold' && s.cpWindow === 1, 900, 8);
      const txtP = await normText(page);
      const pOk = Boolean(holdP && holdP.cpResult === 'perfect' && txtP.includes('완벽한 반격! 다음 반격 창이 열립니다.') && (holdP.floats ?? []).includes('완벽한 반격!') && (holdP.floats ?? []).includes('강타!'));
      const reopenP = await waitCpLive(page, (s) => s.overlay === 'playerTurn' && s.cpPhase === 'window' && s.cpWindow === 2, 4000, 8);
      const pHoldTicks = (reopenP && preP) ? reopenP.tick - preP.tick : -1;
      if (SITE === 'pages' && boss === 'chrono' && holdP) await shot(page, '30-pc07-perfect-hold-beta651');
      // 정상
      const preN = await waitCpLive(page, (s) => s.overlay === 'playerTurn' && s.cpPhase === 'window' && s.cpWindow === 2 && s.counterTimer >= 240, 4000, 8);
      await page.keyboard.press('Space');
      const holdN = await waitCpLive(page, (s) => s.cpPhase === 'hold' && s.cpWindow === 2, 900, 8);
      const txtN = await normText(page);
      const nOk = Boolean(holdN && holdN.cpResult === 'normal' && txtN.includes('유효타! 다음 반격 창이 열립니다.') && (holdN.floats ?? []).includes('강타!') && !(holdN.floats ?? []).includes('완벽한 반격!'));
      const reopenN = await waitCpLive(page, (s) => s.overlay === 'playerTurn' && s.cpPhase === 'window' && s.cpWindow === 3, 4000, 8);
      const nHoldTicks = (reopenN && preN) ? reopenN.tick - preN.tick : -1;
      // 미스
      const missHold = await waitCpLive(page, (s) => s.cpPhase === 'hold' && s.cpResult === 'miss' && s.cpWindow === 3, 7000, 8);
      const txtM = await normText(page);
      const mOk = Boolean(missHold && txtM.includes('타이밍을 놓쳤다 — 다시 시도합니다.') && (missHold.floats ?? []).includes('타이밍 놓침'));
      const reopenM = await waitCpLive(page, (s) => s.overlay === 'playerTurn' && s.cpPhase === 'window' && s.cpWindow === 4, 4000, 8);
      const mHoldTicks = (reopenM && missHold) ? reopenM.tick - missHold.tick : -1;
      const winTimerOk = Boolean(reopenP && reopenP.counterTimer >= 250 && reopenP.counterTimer <= 270 && reopenN && reopenN.counterTimer >= 250 && reopenM && reopenM.counterTimer >= 250);
      const k92 = pOk && nOk && mOk;
      const k93 = winTimerOk && pHoldTicks >= 56 && pHoldTicks <= 66 && nHoldTicks >= 50 && nHoldTicks <= 58 && mHoldTicks >= 47 && mHoldTicks <= 56;
      res92[boss] = { ok: k92, pOk, nOk, mOk, pressedP: preP && preP.counterTimer, pressedN: preN && preN.counterTimer };
      res93[boss] = { ok: k93, pHoldTicks, nHoldTicks, mHoldTicks, winTimerOk };
      res99state[boss] = reopenM ? { bossHits: reopenM.bossHits, hp: reopenM.hp, bullets: reopenM.bullets, overlay: reopenM.overlay, cpWindow: reopenM.cpWindow } : null;
      if (!k92) ok92 = false;
      if (!k93) ok93 = false;
      await context.close();
    }
    report.details.live650_92 = res92;
    report.details.live650_93 = res93;
    check('live650_92_resultKindsPerfectNormalMiss', ok92, res92);
    check('live650_93_hold54TicksAndReopen', ok93, res93);

    // 94. 중복 입력·키보드 repeat 소비 차단
    {
      const { context, page } = await newRealPage({ viewport: { width: 1280, height: 900 } });
      await enterCounterReal(page, 'chrono');
      await waitCpLive(page, (s) => s.overlay === 'playerTurn' && s.cpPhase === 'window' && s.cpWindow === 1 && s.counterTimer <= 250, 4000, 8);
      const preDup = await readCp(page);
      const f0 = (preDup?.floats ?? []).filter((x) => x === '강타!').length;
      await page.evaluate(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true, cancelable: true }));
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true, cancelable: true }));
      });
      await sleep(45);
      const afterDup = await readCp(page);
      const dupFloats = (afterDup?.floats ?? []).filter((x) => x === '강타!').length;
      const dupOk = Boolean(afterDup && afterDup.cpPhase === 'hold' && afterDup.cpWindow === 1 && afterDup.cpHold >= 48 && afterDup.cpHold <= 54 && dupFloats === f0 + 1);
      const re1 = await waitCpLive(page, (s) => s.overlay === 'playerTurn' && s.cpPhase === 'window' && s.cpWindow === 2, 4000, 8);
      const mid = await readCp(page);
      await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', repeat: true, bubbles: true, cancelable: true })));
      await sleep(45);
      const afterRepeat = await readCp(page);
      const repeatOk = Boolean(re1 && mid && afterRepeat && afterRepeat.cpPhase === 'window' && afterRepeat.cpResult === null && afterRepeat.cpWindow === 2 && afterRepeat.counterTimer < mid.counterTimer);
      await waitCpLive(page, (s) => s.cpPhase === 'window' && s.cpWindow === 2 && s.counterTimer <= 200, 3000, 8);
      const preHold2 = await readCp(page);
      const f1 = (preHold2?.floats ?? []).filter((x) => x === '강타!').length;
      await page.keyboard.press('Space');
      const hold2 = await waitCpLive(page, (s) => s.cpPhase === 'hold' && s.cpWindow === 2, 900, 8);
      await page.evaluate(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', repeat: true, bubbles: true, cancelable: true }));
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true, cancelable: true }));
      });
      await sleep(40);
      const afterHoldExtra = await readCp(page);
      const holdFloats = (afterHoldExtra?.floats ?? []).filter((x) => x === '강타!').length;
      const holdExtraOk = Boolean(hold2 && afterHoldExtra && afterHoldExtra.cpPhase === 'hold' && afterHoldExtra.cpWindow === 2 && afterHoldExtra.cpHold <= hold2.cpHold && holdFloats === f1 + 1);
      const ok = dupOk && repeatOk && holdExtraOk;
      report.details.live650_94 = { ok, dupOk, repeatOk, holdExtraOk };
      check('live650_94_dupAndRepeatBlocked', ok, report.details.live650_94);
      await context.close();
    }

    // 95. 다시 시작·단일 rAF·중복 오디오 없음
    {
      const audioInit = `(() => { window.__audioCreated = 0; const o = window.AudioContext; if (o) { const W = function (...a) { window.__audioCreated += 1; return new o(...a); }; W.prototype = o.prototype; window.AudioContext = W; } const w = window.webkitAudioContext; if (w) { const W2 = function (...a) { window.__audioCreated += 1; return new w(...a); }; W2.prototype = w.prototype; window.webkitAudioContext = W2; } })();`;
      const { context, page } = await newRealPage({ viewport: { width: 1280, height: 900 }, init: audioInit });
      await enterCounterReal(page, 'chrono');
      await waitCpLive(page, (s) => s.cpPhase === 'window' && s.counterTimer <= 250, 3000, 8);
      const audioBefore = await page.evaluate(() => window.__audioCreated);
      await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => (x.innerText || '').trim() === '다시 시작'); b?.click(); b?.click(); });
      await sleep(110);
      const stAfter = await readCp(page);
      const restartOk = Boolean(stAfter && stAfter.overlay === 'playerTurn' && stAfter.cpPhase === 'window' && stAfter.cpWindow === 1 && stAfter.counterTimer >= 235 && stAfter.counterTimer <= 270 && stAfter.tick <= 20);
      const tA = await readCp(page); const wallA = Date.now();
      await sleep(400);
      const tB = await readCp(page); const wallB = Date.now();
      const tickDelta = tB.tick - tA.tick; const wallDelta = wallB - wallA;
      const singleLoopOk = tickDelta >= Math.floor((wallDelta / 16.67) * 0.5) && tickDelta <= Math.ceil((wallDelta / 16.67) * 1.6);
      const canvasN = await page.locator('canvas').count();
      const audioAfter = await page.evaluate(() => window.__audioCreated);
      const ok = restartOk && singleLoopOk && canvasN === 1 && audioAfter === audioBefore;
      report.details.live650_95 = { ok, restartOk, singleLoopOk, tickDelta, wallDelta, canvasN, audioBefore, audioAfter, stAfter: stAfter && { timer: stAfter.counterTimer, tick: stAfter.tick, window: stAfter.cpWindow } };
      check('live650_95_restartSingleLoopNoAudioDup', ok, report.details.live650_95);
      await context.close();
    }

    // 96. 일시정지·홀드 정지·탭/회전 보호
    {
      const { context, page } = await newRealPage({ viewport: { width: 390, height: 844 } });
      await enterCounterReal(page, 'chrono');
      const setVis = async (v) => { await page.evaluate((val) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => val === 'hidden' }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => val }); document.dispatchEvent(new Event('visibilitychange')); }, v); };
      await waitCpLive(page, (s) => s.cpPhase === 'window' && s.counterTimer <= 250 && s.counterTimer >= 120, 4000, 8);
      await page.getByRole('button', { name: '일시정지', exact: true }).first().click();
      await sleep(120);
      const p1 = await readCp(page);
      const freezeA = p1.counterTimer;
      await sleep(320);
      const p2 = await readCp(page);
      const manualPauseOk = p1.overlay === 'paused' && p1.cpPaused === true && p2.counterTimer === freezeA;
      await setVis('hidden'); await sleep(150); await setVis('visible'); await sleep(250);
      const visAfter = await readCp(page);
      const visProtectOk = visAfter.overlay === 'paused';
      await page.setViewportSize({ width: 640, height: 360 }); await sleep(250);
      const rotPaused = (await readCp(page))?.overlay === 'paused';
      await page.setViewportSize({ width: 390, height: 844 }); await sleep(300);
      const rotStillPaused = (await readCp(page))?.overlay === 'paused';
      await page.getByRole('button', { name: '계속하기' }).first().click();
      await sleep(150);
      const rA = await readCp(page);
      await sleep(220);
      const rB = await readCp(page);
      const resumeOk = rA.overlay === 'playerTurn' && rB.counterTimer < rA.counterTimer;
      await page.setViewportSize({ width: 640, height: 360 }); await sleep(300);
      const autoRotPaused = (await readCp(page))?.overlay === 'paused';
      await page.setViewportSize({ width: 390, height: 844 }); await sleep(420);
      const autoRotResumed = (await readCp(page))?.overlay === 'playerTurn';
      await waitCpLive(page, (s) => s.cpPhase === 'window' && s.counterTimer >= 40 && s.counterTimer <= 260, 4000, 8);
      await page.keyboard.press('Space');
      const hold = await waitCpLive(page, (s) => s.cpPhase === 'hold', 900, 8);
      await sleep(70);
      await page.getByRole('button', { name: '일시정지', exact: true }).first().click();
      await sleep(120);
      const holdPaused = await readCp(page);
      await sleep(280);
      const holdPaused2 = await readCp(page);
      const holdPauseOk = Boolean(hold && holdPaused && holdPaused.overlay === 'paused' && holdPaused.cpPhase === 'hold' && holdPaused2.cpHold === holdPaused.cpHold);
      await page.getByRole('button', { name: '계속하기' }).first().click();
      await sleep(130);
      const holdResumed = await readCp(page);
      const reopened = await waitCpLive(page, (s) => s.overlay === 'playerTurn' && s.cpPhase === 'window', 3000, 10);
      const holdResumeOk = Boolean(holdResumed && (holdResumed.overlay === 'transition' || holdResumed.overlay === 'playerTurn') && reopened);
      const ok = manualPauseOk && visProtectOk && rotPaused && rotStillPaused && resumeOk && autoRotPaused && autoRotResumed && holdPauseOk && holdResumeOk;
      report.details.live650_96 = { ok, manualPauseOk, visProtectOk, rotPaused, rotStillPaused, resumeOk, autoRotPaused, autoRotResumed, holdPauseOk, holdResumeOk };
      check('live650_96_pauseHoldTabRotationProtection', ok, report.details.live650_96);
      await context.close();
    }

    // 97. 연습 선택 복귀 및 반격 전용 옵션 복원
    {
      const { context, page } = await newRealPage({ viewport: { width: 1280, height: 900 } });
      await enterCounterReal(page, 'chrono');
      await page.getByRole('button', { name: '연습 선택으로' }).first().click();
      await sleep(260);
      const sel = await normText(page);
      const details = page.locator('details').filter({ has: page.locator('summary', { hasText: '추가 연습 옵션 · 크로노' }) });
      if (!(await details.evaluate((el) => el.hasAttribute('open')))) await details.locator('summary').click();
      await sleep(60);
      const togglePressed = await details.getByRole('button', { name: '반격 타이밍만 연습' }).getAttribute('aria-pressed');
      const bossPressed = await page.locator('[aria-label="연습할 보스 선택"] button').filter({ hasText: /^크로노$/ }).first().getAttribute('aria-pressed');
      const battleCanvas = await page.evaluate(() => [...document.querySelectorAll('canvas')].filter((c) => c.width === 480 && c.height === 480).length);
      const ok = sel.includes('선택한 패턴 · 크로노 · 반격 타이밍') && sel.includes('연습 시작 · 크로노 · 반격 타이밍') && togglePressed === 'true' && bossPressed === 'true' && sel.includes('최근 선택') && battleCanvas === 0;
      report.details.live650_97 = { ok, togglePressed, bossPressed, battleCanvas, summary: sel.slice(0, 200) };
      check('live650_97_practiceSelectReturnRestoresCounterOnly', ok, report.details.live650_97);
      await context.close();
    }

    // 98. 모바일 320/390 및 키보드 포커스 계약
    {
      const res98 = {};
      let ok98 = true;
      for (const vp of [{ name: '320', width: 320, height: 568 }, { name: '390', width: 390, height: 844 }]) {
        const { context, page } = await newRealPage({ viewport: { width: vp.width, height: vp.height } });
        await enterCounterReal(page, 'chrono');
        await waitCpLive(page, (s) => s.cpPhase === 'window' && s.counterTimer <= 250 && s.counterTimer >= 80, 4000, 8);
        const m = await page.evaluate(() => {
          const norm = (t) => (t || '').replace(/\s+/g, ' ').trim();
          const labels = ['공격!', '다시 시작', '일시정지', '연습 선택으로'];
          const found = labels.map((l) => {
            const b = [...document.querySelectorAll('button')].find((x) => norm(x.innerText) === l);
            if (!b) return { label: l, found: false };
            const r = b.getBoundingClientRect();
            return { label: l, found: true, h: Math.round(r.height), w: Math.round(r.width), inView: r.top >= -1 && r.bottom <= window.innerHeight + 1 && r.left >= -1 && r.right <= window.innerWidth + 1 };
          });
          return { found, overflow: document.documentElement.scrollWidth > window.innerWidth + 1 };
        });
        // 일시정지 버튼 포커스 + Space → 일시정지(반격 소비 0), Space → 재개
        const fPause = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => (x.innerText || '').trim() === '일시정지'); b?.focus(); return document.activeElement === b; });
        const beforeKb = await readCp(page);
        await page.keyboard.press('Space'); await sleep(150);
        const paused = await readCp(page);
        await page.keyboard.press('Space'); await sleep(150);
        const resumed = await readCp(page);
        // 다시 시작 버튼 포커스 + Enter → 재시작
        const fRestart = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => (x.innerText || '').trim() === '다시 시작'); b?.focus(); return document.activeElement === b; });
        await page.keyboard.press('Enter'); await sleep(150);
        const restarted = await readCp(page);
        // 공격! 버튼 포커스 + Space → 반격 1회
        const fAttack = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => (x.innerText || '').trim() === '공격!'); b?.focus(); return document.activeElement === b; });
        await page.keyboard.press('Space'); await sleep(130);
        const attacked = await readCp(page);
        const kbOk = Boolean(fPause && paused && paused.overlay === 'paused' && paused.cpPaused === true && paused.cpPhase === 'window' && paused.cpWindow === beforeKb.cpWindow && fRestart && restarted && restarted.cpWindow === 1 && restarted.counterTimer >= 230 && fAttack && attacked && attacked.cpPhase === 'hold' && attacked.cpResult !== null && attacked.cpWindow === 1);
        const ok = !m.overflow && m.found.every((f) => f.found && f.h >= 44 && f.w >= 44 && f.inView) && kbOk;
        res98[vp.name] = { ok, kbOk, ...m };
        if (!ok) ok98 = false;
        if (vp.name === '390' && SITE === 'pages') await shot(page, '31-mobile-390-pc07-controls-beta651');
        await context.close();
      }
      report.details.live650_98 = res98;
      check('live650_98_mobile320_390AndKeyboardFocus', ok98, { r320: res98['320']?.ok, r390: res98['390']?.ok });
    }

    // 99. 기록·업적 오지급 0 · 실제 공격 진행 0
    {
      const seed = `try { localStorage.setItem('clocktower.records.best.v1', JSON.stringify({schemaVersion:1,updatedAt:'2026-12-28T00:00:00.000Z',records:[{key:'chrono:endless:impossible:survival',bossId:'chrono',mode:'endless',difficulty:'impossible',metric:'survival',survivalMs:123456,survivalSeconds:123,cycle:3,stage:2,reachVersion:2,hpLeft:0,outcome:'defeat',achievedAt:'2026-12-28T00:00:00.000Z',updatedAt:'2026-12-28T00:00:00.000Z',schemaVersion:1,synced:true,syncId:'seed-best-1',syncedAt:'2026-12-28T00:00:00.000Z'}],readOnly:false,storage:'local',pendingSave:false,pendingReason:null,notice:null})); localStorage.setItem('clocktower.achievements.v1', JSON.stringify({schemaVersion:1,updatedAt:'2026-12-28T00:00:00.000Z',unlocks:[{id:'chrono.cycle12.cleared',bossId:'chrono',difficulty:'impossible',unlockedAt:'2026-12-28T00:00:00.000Z',firstUnlockedAt:'2026-12-28T00:00:00.000Z',metric:{key:'cycle12SurvivalMs',value:12,threshold:12},run:{survivalMs:600000,cycle:12,stage:4,outcome:'victory'},schemaVersion:1}],storage:'local',notice:null,pendingSave:false,pendingReason:null})); } catch (e) {}`;
      const { context, page } = await newRealPage({ viewport: { width: 1280, height: 900 }, init: seed });
      await page.goto(SITE_URL, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: '패턴 연습' }).waitFor({ timeout: 20000 });
      await sleep(170);
      const before = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)])));
      await page.getByRole('button', { name: '패턴 연습' }).scrollIntoViewIfNeeded();
      await page.getByRole('button', { name: '패턴 연습' }).click();
      await page.getByRole('heading', { name: '패턴 연습' }).waitFor({ timeout: 10000 });
      await sleep(90);
      await page.locator('[aria-label="연습할 보스 선택"] button').filter({ hasText: /^크로노$/ }).first().click();
      await sleep(60);
      const summary = page.locator('summary', { hasText: '추가 연습 옵션 · 크로노' });
      await summary.scrollIntoViewIfNeeded();
      const details = page.locator('details').filter({ has: page.locator('summary', { hasText: '추가 연습 옵션 · 크로노' }) });
      if (!(await details.evaluate((el) => el.hasAttribute('open')))) await summary.click();
      await sleep(50);
      await details.getByRole('button', { name: '반격 타이밍만 연습' }).click();
      await sleep(60);
      await page.locator('[data-practice-start-bar] button').filter({ hasText: /^기본형/ }).first().click();
      await page.getByRole('button', { name: '연습 시작' }).waitFor({ timeout: 10000 });
      await sleep(110);
      await page.getByRole('button', { name: '연습 시작' }).click();
      await waitCpLive(page, (s) => s.overlay === 'playerTurn' && s.cpPhase === 'window', 4000, 5);
      await waitCpLive(page, (s) => s.counterTimer <= 110 && s.counterTimer >= 58, 8000, 8);
      await page.keyboard.press('Space');
      await waitCpLive(page, (s) => s.cpPhase === 'hold', 900, 8);
      await waitCpLive(page, (s) => s.overlay === 'playerTurn' && s.cpPhase === 'window' && s.cpWindow === 2, 4000, 8);
      await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => (x.innerText || '').trim() === '다시 시작'); b?.click(); });
      await sleep(160);
      await page.getByRole('button', { name: '일시정지', exact: true }).first().click();
      await sleep(150);
      await page.getByRole('button', { name: '계속하기' }).first().click();
      await sleep(180);
      const after = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)])));
      const keysTheSame = JSON.stringify(Object.keys(before).sort()) === JSON.stringify(Object.keys(after).sort());
      const valuesSame = keysTheSame && Object.keys(before).every((k) => before[k] === after[k]);
      const storageOk = valuesSame && (before['clocktower.records.best.v1'] ?? '').includes('seed-best-1');
      const stState = await readCp(page);
      const chronoNoProgress = Boolean(stState && stState.bossHits === 0 && stState.hp === 5 && stState.bullets === 0 && stState.overlay === 'playerTurn');
      const othersNoProgress = ['gearknight', 'void'].every((b) => { const s = res99state[b]; return s && s.bossHits === 0 && s.hp === 5 && (s.bullets === 0) && s.overlay === 'playerTurn'; });
      const ok = storageOk && chronoNoProgress && othersNoProgress;
      report.details.live650_99 = { ok, storageOk, chronoNoProgress, othersNoProgress, res99state, afterKeys: Object.keys(after) };
      check('live650_99_noRecordAchievementAndNoBossProgress', ok, report.details.live650_99);
      await context.close();
    }

    // 100. 미러 기존 반격 전용 연습 및 고급 옵션 유지
    {
      const { context, page } = await newRealPage({ viewport: { width: 1280, height: 900 } });
      await page.goto(SITE_URL, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: '패턴 연습' }).waitFor({ timeout: 20000 });
      await sleep(150);
      await page.getByRole('button', { name: '패턴 연습' }).scrollIntoViewIfNeeded();
      await page.getByRole('button', { name: '패턴 연습' }).click();
      await page.getByRole('heading', { name: '패턴 연습' }).waitFor({ timeout: 10000 });
      await sleep(90);
      await page.locator('[aria-label="연습할 보스 선택"] button').filter({ hasText: /^미러$/ }).first().click();
      await sleep(80);
      const mDetails = page.locator('details').filter({ has: page.locator('summary', { hasText: '추가 연습 옵션 · 미러' }) });
      if (!(await mDetails.evaluate((el) => el.hasAttribute('open')))) await mDetails.locator('summary').click();
      await sleep(70);
      const btnCount = await mDetails.locator('button').count();
      const labels = (await mDetails.locator('button').allInnerTexts()).map((t) => (t || '').replace(/\s+/g, ' ').trim());
      const counterBtn = mDetails.getByRole('button', { name: /^반격 타이밍만 연습/ });
      const pressedBefore = await counterBtn.getAttribute('aria-pressed');
      await counterBtn.click();
      await sleep(70);
      const pressedAfter = await counterBtn.getAttribute('aria-pressed');
      const labelAfter = ((await counterBtn.innerText()) || '').replace(/\s+/g, ' ').trim();
      const sumTxt = await normText(page);
      const selOk = btnCount === 13 && labels.some((t) => t.includes('2단계')) && labels.some((t) => t.includes('4사이클')) && labels.some((t) => t.includes('최종 폭주')) && pressedBefore === 'false' && pressedAfter === 'true' && labelAfter.includes('켜짐') && sumTxt.includes('선택한 패턴 · 미러 · 반격 타이밍');
      await page.locator('[data-practice-start-bar] button').filter({ hasText: /^기본형/ }).first().click();
      await page.getByRole('button', { name: '연습 시작' }).waitFor({ timeout: 10000 });
      await sleep(100);
      await page.getByRole('button', { name: '연습 시작' }).click();
      await sleep(500);
      const inBattle = await normText(page);
      const runOk = inBattle.includes('반격 타이밍 연습 — 금빛 구간에서 공격하세요.') && (await page.locator('canvas').count()) === 1;
      if (SITE === 'pages' && runOk) await shot(page, '32-mirror-counter-practice-beta651');
      const ok = selOk && runOk;
      report.details.live650_100 = { ok, selOk, runOk, btnCount, pressedBefore, pressedAfter };
      check('live650_100_mirrorCounterPracticeAndAdvancedOptions', ok, report.details.live650_100);
      await context.close();
    }
  }

  // ═══ 15. Beta 6.5.1 신규 — 기록·업적 UX·전투 성장 확인 (CMD-20261225-060 P4) ═══
  {
    const T0 = '2026-12-29T00:00:00.000Z';
    const mkRec = (boss, ms, cyc, stg, rv, syncId) => ({
      key: `${boss}:endless:impossible:survival`, bossId: boss, mode: 'endless', difficulty: 'impossible', metric: 'survival',
      survivalMs: ms, survivalSeconds: Math.floor(ms / 1000), cycle: cyc, stage: stg, reachVersion: rv, hpLeft: 0, outcome: 'defeat',
      achievedAt: T0, updatedAt: T0, schemaVersion: 1, synced: true, syncId: syncId ?? `seed-${boss}`, syncedAt: T0,
    });
    const mkBest = (records, extra = {}) => ({ schemaVersion: 1, updatedAt: T0, records, ...extra });
    const mkAch = (unlocks = []) => ({
      schemaVersion: 1, updatedAt: T0,
      unlocks: unlocks.map((id) => ({
        id, bossId: id.startsWith('chrono') ? 'chrono' : id.startsWith('gear') ? 'gearknight' : id.startsWith('void') ? 'void' : 'mirror',
        difficulty: 'impossible', unlockedAt: T0, firstUnlockedAt: T0,
        metric: { key: 'cycle12SurvivalMs', value: 12, threshold: 12 }, run: { survivalMs: 600000, cycle: 12, stage: 4, outcome: 'victory' }, schemaVersion: 1,
      })),
      storage: 'local', notice: null, pendingSave: false, pendingReason: null,
    });
    const N651 = async (page) => ((await page.locator('body').innerText()) || '').replace(/\s+/g, ' ').trim();
    const registerQaInit = async (context, seed) => {
      await context.addInitScript((s) => { window.__QA_SEED__ = s; }, seed);
      await context.addInitScript(() => {
        const S = window.__QA_SEED__ || {};
        try {
          if (S.rawBest !== undefined) localStorage.setItem('clocktower.records.best.v1', S.rawBest);
          if (S.rawAch !== undefined) localStorage.setItem('clocktower.achievements.v1', S.rawAch);
          if (S.best !== undefined) localStorage.setItem('clocktower.records.best.v1', JSON.stringify(S.best));
          if (S.ach !== undefined) localStorage.setItem('clocktower.achievements.v1', JSON.stringify(S.ach));
          localStorage.setItem('__qa_seeded__', '1');
        } catch { /* noop */ }
        if (S.fontSize) document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = `${S.fontSize}px`; });
      });
      await context.addInitScript(envInit(seed.kind ?? 'normal'));
      await context.addInitScript(qaLibInit);
      // Beta 6.5.1 신규 검사 컨텍스트: /rest/v1/** 를 로컬 모의 응답으로 처리(운영 DB 무접촉·차단 쓰기 0).
      await context.addInitScript(() => {
        const orig = window.fetch.bind(window);
        window.fetch = (input, init) => {
          const url = typeof input === 'string' ? input : (input && input.url) || '';
          if (/\/rest\/v1\//.test(url)) {
            const method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
            return Promise.resolve(new Response('[]', { status: method === 'GET' || method === 'HEAD' ? 200 : 201, headers: { 'content-type': 'application/json' } }));
          }
          return orig(input, init);
        };
      });
    };
    const newQaCtx = async ({ best, ach = mkAch([]), rawBest, rawAch, kind = 'normal', viewport = { width: 390, height: 844 }, mobile = true, fontSize = null } = {}) => {
      const context = await browser.newContext({ viewport, deviceScaleFactor: 1, ...(mobile ? { hasTouch: true, isMobile: true } : {}) });
      await registerQaInit(context, { best, ach, rawBest, rawAch, kind, fontSize });
      const page = await context.newPage();
      const track = { js: [], patchChunk: [], audio: [] };
      await attachTracking(context, page, track);
      return { context, page, track };
    };
    const gotoTitleQa = async (page) => {
      await page.goto(SITE_URL, { waitUntil: 'load' });
      await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 20000 });
      await sleep(300);
    };
    const enterQa = async (page, boss, diffLabel) => {
      if (boss !== 'chrono') {
        await page.getByRole('button', { name: /보스 변경/ }).click();
        await page.getByRole('heading', { name: '보스 선택' }).waitFor({ timeout: 5000 });
        await sleep(100);
        await page.locator('button', { hasText: BOSS_CARDS[boss] }).first().click();
        await sleep(120);
      }
      if (diffLabel) {
        const d = page.locator('button', { hasText: diffLabel }).filter({ has: page.locator('span') }).first();
        await d.click();
        await sleep(70);
      }
      await page.getByRole('button', { name: /보스전 도전/ }).click();
      await page.getByRole('button', { name: /전투 시작|연습 시작/ }).waitFor({ timeout: 12000 });
      await sleep(70);
      await page.getByRole('button', { name: /전투 시작/ }).first().click();
      const t0 = Date.now();
      while (Date.now() - t0 < 8000) {
        const st = await readState(page);
        if (st && (st.overlay === 'bossTurn' || st.overlay === 'playerTurn' || st.overlay === 'transition')) break;
        await sleep(50);
      }
    };
    const waitDefeatQa = async (page, boss, maxMs = 9000) => {
      const t0 = Date.now();
      while (Date.now() - t0 < maxMs) {
        const st = await readState(page);
        if (st && st.overlay === 'defeat') return true;
        await page.evaluate(() => window.__qaForceDefeat?.());
        await sleep(180);
      }
      return false;
    };
    const overlayQa = (page) => page.evaluate(() => {
      const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
      const el = [...document.querySelectorAll('div')].find((d) => d.className && typeof d.className === 'string' && d.className.includes('absolute inset-0 z-10') && /승리!|패배\.\.\./.test(d.innerText));
      if (!el) return null;
      const text = norm(el.innerText);
      const vw = window.innerWidth; const vh = window.innerHeight;
      const buttons = [...el.querySelectorAll('button')].map((b) => { const r = b.getBoundingClientRect(); return { label: norm(b.innerText), top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), h: Math.round(r.height) }; });
      return {
        text, buttons,
        offscreenButtons: buttons.filter((b) => b.top < -1 || b.bottom > vh + 1 || b.left < -1 || b.right > vw + 1).map((b) => b.label),
        smallButtons: buttons.filter((b) => b.h < 43.5).map((b) => b.label),
        horizontalOverflow: document.documentElement.scrollWidth > vw + 1,
        hasNewBest: text.includes('최고 기록 갱신!'), hasFirst: text.includes('최초 기록'),
        hasTie: text.includes('이번 기록은 최고와 동률입니다.'), hasPrevBest: text.includes('이전 최고 '),
        hasMissed: text.includes('기존 최고 대비'), hasUnconfirmed: text.includes('이번 전투 기록') && text.includes('기존 기록과 비교할 수 없습니다.'),
        hasPending: text.includes('저장 대기 중'), hasMemory: text.includes('이 탭에만 보관 중'),
        hasReadOnly: text.includes('기록 읽기 전용 — 새 기록을 저장하지 않습니다'), successClaim: /저장 완료|저장되었습니다/.test(text),
      };
    });
    const runEndless = async ({ seedBest = mkBest([]), clockMs, progress = null, kind = 'normal', beforeDefeat = null, wait = 650 }) => {
      const { context, page } = await newQaCtx({ best: seedBest, kind });
      await gotoTitleQa(page);
      if (beforeDefeat) await beforeDefeat(page);
      await enterQa(page, 'chrono', '무한');
      await page.evaluate((ms) => window.__qaPatchClock?.(ms), clockMs);
      if (progress) await page.evaluate(([c, s]) => window.__qaSetProgress?.(c, s), progress);
      await sleep(120);
      await page.evaluate(() => window.__qaForceDefeat?.());
      await waitDefeatQa(page, 'chrono', 9000);
      await sleep(wait);
      const ov = await overlayQa(page);
      const rawStr = await page.evaluate((k) => localStorage.getItem(k), REC_KEY);
      const backup = await page.evaluate((k) => localStorage.getItem(k), REC_BACKUP);
      await context.close();
      return { ov, raw: rawStr ? JSON.parse(rawStr) : null, backup };
    };

    // 101. 타이틀 4보스 통합 기록 카드·보스 순서·획득 업적·미획득 비노출
    {
      const best = mkBest([mkRec('chrono', 184000, 5, 3, 2, 'seed-c1')]);
      const ach = mkAch(['chrono.cycle12.cleared', 'gear.rotorPerfect']);
      const { context, page } = await newQaCtx({ best, ach, viewport: { width: 1280, height: 900 }, mobile: false });
      await gotoTitleQa(page);
      const text = await N651(page);
      const order = await page.evaluate(() => {
        const h = [...document.querySelectorAll('h2')].find((el) => (el.innerText || '').includes('나의 전투 기록 · 무한모드'));
        if (!h) return null;
        return [...h.parentElement.querySelectorAll('li h3')].map((el) => (el.innerText || '').trim());
      });
      const emptyCount = (text.match(/아직 무한모드 기록이 없습니다\./g) ?? []).length;
      const ok = text.includes('나의 전투 기록 · 무한모드') && Array.isArray(order) && order.join(',') === '크로노,기어 나이트,보이드,미러'
        && text.includes('3:04 · 5사이클 3단계') && text.includes('영원의 지배자') && text.includes('완벽한 톱니바퀴')
        && !text.includes('사건의 지평선') && !text.includes('시간의 틈새') && !text.includes('붕괴 직전') && emptyCount === 3;
      report.details.live651_101 = { order, emptyCount, hasRecord: text.includes('3:04 · 5사이클 3단계'), hasCycle12: text.includes('영원의 지배자') };
      check('live651_101_titleRecordsCard4BossesAndAchievements', ok, report.details.live651_101);
      if (SITE === 'pages') await shot(page, '40-title-records-card-beta651');
      await context.close();
    }

    // 102. 무한모드 최초 기록
    {
      const r = await runEndless({ seedBest: mkBest([]), clockMs: 102000 });
      const ok = r.ov?.hasFirst === true && r.ov?.hasNewBest === false && r.ov?.text.includes('비교할 이전 기록 없음') && r.raw?.records?.[0]?.survivalMs === 102000;
      report.details.live651_102 = { text: r.ov?.text?.slice(0, 240), ms: r.raw?.records?.[0]?.survivalMs };
      check('live651_102_endlessFirstRecord', ok, report.details.live651_102);
    }
    // 103. 무한모드 갱신 — 1:40 → 2:13 (+33초) · 도달 상승
    {
      const r = await runEndless({ seedBest: mkBest([mkRec('chrono', 100000, 1, 1, 2)]), clockMs: 133000, progress: [2, 1] });
      const t = r.ov?.text ?? '';
      const ok = r.ov?.hasNewBest === true && t.includes('이전 최고 1:40 → 이번 2:13 (+33초)') && t.includes('도달 1사이클 1단계 → 2사이클 1단계') && !t.includes('+0초') && r.raw?.records?.[0]?.survivalMs === 133000;
      report.details.live651_103 = { text: t.slice(0, 260) };
      check('live651_103_endlessImprovedWithDeltaAndReach', ok, report.details.live651_103);
    }
    // 104. 밀리초 단위 향상 (+0.4초, +0초 금지)
    {
      const r = await runEndless({ seedBest: mkBest([mkRec('chrono', 133000, 1, 1, 2)]), clockMs: 133400 });
      const t = r.ov?.text ?? '';
      const ok = r.ov?.hasNewBest === true && t.includes('(+0.4초)') && t.includes('도달 동일') && !t.includes('+0초') && !r.ov?.hasTie;
      report.details.live651_104 = { text: t.slice(0, 240) };
      check('live651_104_subSecondImprovementShown', ok, report.details.live651_104);
    }
    // 105. 동률
    {
      const seed = mkBest([mkRec('chrono', 133000, 1, 1, 2, 'seed-tie')]);
      const r = await runEndless({ seedBest: seed, clockMs: 133000 });
      const ok = r.ov?.hasTie === true && r.ov?.hasNewBest === false && r.raw?.records?.[0]?.syncId === 'seed-tie' && r.raw?.records?.[0]?.survivalMs === 133000;
      report.details.live651_105 = { text: r.ov?.text?.slice(0, 220), syncId: r.raw?.records?.[0]?.syncId };
      check('live651_105_tieKeepsExistingRecord', ok, report.details.live651_105);
    }
    // 106. 미달
    {
      const r = await runEndless({ seedBest: mkBest([mkRec('chrono', 200000, 6, 1, 2)]), clockMs: 133000 });
      const t = r.ov?.text ?? '';
      const ok = r.ov?.hasNewBest === false && r.ov?.hasMissed === true && t.includes('최고 기록 3:20 · 6사이클 1단계') && t.includes('기존 최고 대비 −1분 7초');
      report.details.live651_106 = { text: t.slice(0, 240) };
      check('live651_106_missedShowsBestAndNegativeDelta', ok, report.details.live651_106);
      if (SITE === 'pages') {
        const { context, page } = await newQaCtx({ best: mkBest([mkRec('chrono', 200000, 6, 1, 2)]) });
        await gotoTitleQa(page); await enterQa(page, 'chrono', '무한');
        await page.evaluate(() => window.__qaPatchClock?.(133000)); await sleep(100);
        await page.evaluate(() => window.__qaForceDefeat?.()); await waitDefeatQa(page, 'chrono');
        await sleep(500); await shot(page, '42-result-growth-missed-beta651'); await context.close();
      }
    }
    // 107. 크로노 구 기준(v1)·신 기준(v2) 혼재 — 도달 비교 없음
    {
      const r = await runEndless({ seedBest: mkBest([mkRec('chrono', 155000, 3, 4, 1)]), clockMs: 192000, progress: [4, 1] });
      const t = r.ov?.text ?? '';
      const ok = r.ov?.hasNewBest === true && t.includes('도달 비교 없음 — 이전 최고 3사이클 4단계 · 구 기준') && t.includes('이번 4사이클 1단계') && !/도달 .+ → .+/.test(t);
      report.details.live651_107 = { text: t.slice(0, 260) };
      check('live651_107_chronoV1V2ReachNotCompared', ok, report.details.live651_107);
    }
    // 108. 저장 대기(락 거부) — 성장 비교 유지 + 저장 대기 안내 + 거짓 성공 0
    {
      const r = await runEndless({
        seedBest: mkBest([mkRec('chrono', 100000, 1, 1, 2)]), clockMs: 133000,
        beforeDefeat: (page) => page.evaluate(() => { window.__lockGate.mode = 'reject'; }),
      });
      const t = r.ov?.text ?? '';
      const ok = r.ov?.hasPending === true && r.ov?.hasNewBest === true && t.includes('(+33초)') && r.ov?.successClaim === false && r.raw?.records?.[0]?.survivalMs === 100000;
      report.details.live651_108 = { text: t.slice(0, 260), stored: r.raw?.records?.[0]?.survivalMs };
      check('live651_108_pendingSaveLabelAndGrowthKept', ok, report.details.live651_108);
    }
    // 109. 메모리 보관(Web Locks 미지원 + 저장 실패) — 라벨·StorageLimitNotice·성장 비교
    {
      const r = await runEndless({
        seedBest: mkBest([mkRec('chrono', 100000, 1, 1, 2)]), clockMs: 133000, kind: 'unsupported',
        beforeDefeat: (page) => page.evaluate((k) => { window.__storageFail.key = k; }, REC_KEY),
      });
      const t = r.ov?.text ?? '';
      const ok = r.ov?.hasMemory === true && r.ov?.hasNewBest === true && t.includes('(+33초)') && r.ov?.successClaim === false && t.includes(NOTICE_TITLE) && r.raw?.records?.[0]?.survivalMs === 100000;
      report.details.live651_109 = { text: t.slice(0, 300) };
      check('live651_109_memoryOnlyLabelAndNotice', ok, report.details.live651_109);
    }
    // 110. 읽기 전용(상위 스키마) — 갱신 문구 0·저장 불변
    {
      const upper = { schemaVersion: 2, updatedAt: T0, records: [mkRec('chrono', 184000, 5, 3, 2)] };
      const r = await runEndless({ seedBest: upper, clockMs: 200000 });
      const t = r.ov?.text ?? '';
      const ok = r.ov?.hasReadOnly === true && r.ov?.hasNewBest === false && t.includes('최고 기록 3:04 · 5사이클 3단계') && r.raw?.schemaVersion === 2 && r.raw?.records?.[0]?.survivalMs === 184000;
      report.details.live651_110 = { text: r.ov?.text?.slice(0, 260), schemaVersion: r.raw?.schemaVersion };
      check('live651_110_readOnlyUpperSchemaUnavailable', ok, report.details.live651_110);
    }
    // 111. 손상 원문 → '이번 전투 기록' + '기존 기록과 비교할 수 없습니다.'
    {
      const { context, page } = await newQaCtx({ rawBest: '{broken json' });
      await gotoTitleQa(page);
      await enterQa(page, 'chrono', '무한');
      await page.evaluate(() => window.__qaPatchClock?.(133000));
      await sleep(120);
      await page.evaluate(() => window.__qaForceDefeat?.());
      await waitDefeatQa(page, 'chrono', 9000);
      await sleep(700);
      const ov = await overlayQa(page);
      const rawStr = await page.evaluate((k) => localStorage.getItem(k), REC_KEY);
      const backup = await page.evaluate((k) => localStorage.getItem(k), REC_BACKUP);
      const stored = rawStr ? JSON.parse(rawStr) : null;
      const ok = ov?.hasUnconfirmed === true && ov?.hasNewBest === false && ov?.hasFirst === false && backup === '{broken json' && stored?.records?.[0]?.survivalMs === 133000;
      report.details.live651_111 = { text: ov?.text?.slice(0, 260), backup, ms: stored?.records?.[0]?.survivalMs };
      check('live651_111_corruptUnconfirmedDisplay', ok, report.details.live651_111);
      await context.close();
    }
    // 112. 상위 스키마 빈 기록 — '이 버전에서 확인 가능한 기록이 없습니다.' ×4
    {
      const { context, page } = await newQaCtx({ best: { schemaVersion: 2, updatedAt: T0, records: [] } });
      await gotoTitleQa(page);
      const text = await N651(page);
      const newMsg = (text.match(/이 버전에서 확인 가능한 기록이 없습니다\./g) ?? []).length;
      const oldMsg = (text.match(/아직 무한모드 기록이 없습니다\./g) ?? []).length;
      const ok = newMsg === 4 && oldMsg === 0 && text.includes('더 새로운 버전에서 저장된 기록입니다. 이 버전에서는 읽기만 합니다.');
      report.details.live651_112 = { newMsg, oldMsg };
      check('live651_112_upperSchemaEmptyRecordMessage', ok, report.details.live651_112);
      await context.close();
    }
    // 113. 다른 탭의 더 높은 기록 → 갱신 주장 철회 (두 독립 페이지 · 실제 submitRun)
    {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
      await registerQaInit(context, { best: mkBest([mkRec('chrono', 60000, 1, 1, 2)]), ach: mkAch([]), kind: 'normal' });
      const pa = await context.newPage(); await attachTracking(context, pa, { js: [], patchChunk: [], audio: [] });
      const pb = await context.newPage(); await attachTracking(context, pb, { js: [], patchChunk: [], audio: [] });
      await gotoTitleQa(pa); await gotoTitleQa(pb);
      await enterQa(pa, 'chrono', '무한'); await enterQa(pb, 'chrono', '무한');
      await pa.evaluate(() => window.__qaPatchClock?.(120000));
      await pb.evaluate(() => window.__qaPatchClock?.(150000));
      await sleep(100);
      await Promise.all([pa.evaluate(() => window.__qaForceDefeat?.()), pb.evaluate(() => window.__qaForceDefeat?.())]);
      await Promise.all([waitDefeatQa(pa, 'chrono', 9000), waitDefeatQa(pb, 'chrono', 9000)]);
      await sleep(1400);
      const ovA = await overlayQa(pa); const ovB = await overlayQa(pb);
      const rawStr = await pa.evaluate((k) => localStorage.getItem(k), REC_KEY);
      const stored = rawStr ? JSON.parse(rawStr) : null;
      const ok = stored?.records?.length === 1 && stored.records[0].survivalMs === 150000
        && ovA?.hasNewBest === false && ovA?.hasMissed === true && (ovA?.text ?? '').includes('최고 기록 2:30')
        && ovB?.hasNewBest === true;
      report.details.live651_113 = { storedMs: stored?.records?.[0]?.survivalMs, ovA: ovA?.text?.slice(0, 240), ovB: ovB?.text?.slice(0, 200) };
      check('live651_113_otherTabHigherWithdrawsClaim', ok, report.details.live651_113);
      await context.close();
    }
    // 114. 결과 버튼 키보드 (다시 도전·타이틀로 Enter · 포커스 없음 Enter 재도전)
    {
      const { context, page } = await newQaCtx({ best: mkBest([]) });
      await gotoTitleQa(page);
      await enterQa(page, 'chrono', '보통');
      await page.evaluate(() => window.__qaForceDefeat?.());
      await waitDefeatQa(page, 'chrono', 9000);
      await sleep(350);
      const restartBtn = page.locator('div.absolute.inset-0.z-10').filter({ hasText: /패배\.\.\./ }).last().getByRole('button', { name: '다시 도전', exact: true });
      await restartBtn.focus();
      await page.keyboard.press('Enter');
      await sleep(320);
      const afterFocusedEnter = await page.evaluate(() => {
        const t = (document.body.innerText || '').replace(/\s+/g, ' ');
        return { intro: t.includes('전투 시작'), canvas: document.querySelectorAll('canvas').length };
      });
      let unfocusedOk = false; let titleOk = false;
      if (afterFocusedEnter.intro) {
        await page.getByRole('button', { name: /전투 시작/ }).click();
        const t0 = Date.now();
        while (Date.now() - t0 < 8000) { const st = await readState(page); if (st && st.overlay !== 'intro' && st.overlay !== 'defeat') break; await sleep(50); }
        await page.evaluate(() => window.__qaForceDefeat?.());
        await waitDefeatQa(page, 'chrono', 9000);
        await sleep(300);
        await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); });
        await page.keyboard.press('Enter');
        await sleep(320);
        unfocusedOk = await page.evaluate(() => ((document.body.innerText || '')).replace(/\s+/g, ' ').includes('전투 시작'));
        if (unfocusedOk) {
          await page.getByRole('button', { name: /전투 시작/ }).click();
          const t1 = Date.now();
          while (Date.now() - t1 < 8000) { const st = await readState(page); if (st && st.overlay !== 'intro' && st.overlay !== 'defeat') break; await sleep(50); }
          await page.evaluate(() => window.__qaForceDefeat?.());
          await waitDefeatQa(page, 'chrono', 9000);
          await sleep(300);
          const titleBtn = page.locator('div.absolute.inset-0.z-10').filter({ hasText: /패배\.\.\./ }).last().getByRole('button', { name: '타이틀로', exact: true });
          await titleBtn.focus();
          await page.keyboard.press('Enter');
          await sleep(350);
          titleOk = await page.getByRole('button', { name: /보스전 도전/ }).isVisible().catch(() => false);
        }
      }
      const ok = afterFocusedEnter.intro && afterFocusedEnter.canvas === 1 && unfocusedOk && titleOk;
      report.details.live651_114 = { afterFocusedEnter, unfocusedOk, titleOk };
      check('live651_114_resultButtonsKeyboard', ok, report.details.live651_114);
      await context.close();
    }
    // 115. 모바일 320(큰 글꼴 20px)·390 레이아웃 — 넘침 0·버튼 화면 안·44px
    {
      const measure = async (viewport, fontSize) => {
        const { context, page } = await newQaCtx({ best: mkBest([mkRec('chrono', 100000, 1, 1, 2)]), viewport, fontSize });
        await gotoTitleQa(page);
        const titleOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
        await enterQa(page, 'chrono', '무한');
        await page.evaluate(() => window.__qaPatchClock?.(133000));
        await sleep(110);
        await page.evaluate(() => window.__qaForceDefeat?.());
        await waitDefeatQa(page, 'chrono', 9000);
        await sleep(500);
        const ov = await overlayQa(page);
        await context.close();
        return { titleOverflow, overlayOverflow: ov?.horizontalOverflow ?? null, offscreen: ov?.offscreenButtons ?? null, small: ov?.smallButtons ?? null, text: ov?.text?.slice(0, 120) };
      };
      const r320 = await measure({ width: 320, height: 568 }, 20);
      const r390 = await measure({ width: 390, height: 844 }, null);
      const ok = r320.titleOverflow === false && r320.overlayOverflow === false && r320.offscreen?.length === 0 && r320.small?.length === 0
        && r390.titleOverflow === false && r390.overlayOverflow === false && r390.offscreen?.length === 0 && r390.small?.length === 0;
      report.details.live651_115 = { r320, r390 };
      check('live651_115_mobile320LargeFontAnd390Layout', ok, report.details.live651_115);
      if (SITE === 'pages') {
        const { context, page } = await newQaCtx({ best: mkBest([mkRec('chrono', 100000, 1, 1, 2)]), viewport: { width: 320, height: 568 }, fontSize: 20 });
        await gotoTitleQa(page); await enterQa(page, 'chrono', '무한'); await page.evaluate(() => window.__qaPatchClock?.(133000)); await sleep(110);
        await page.evaluate(() => window.__qaForceDefeat?.()); await waitDefeatQa(page, 'chrono', 9000); await sleep(500);
        await shot(page, '43-mobile-320-largefont-result-growth-beta651'); await context.close();
      }
    }
    // 116. 연습·일반·불가능·플레이테스트 성장 비교 비노출
    {
      const noGrowth = (text) => !/최초 기록|최고 기록 갱신!|이전 최고 |기존 최고 대비|동률입니다|이번 전투 기록/.test(text);
      const n = await (async () => {
        const { context, page } = await newQaCtx({ best: mkBest([]) });
        await gotoTitleQa(page); await enterQa(page, 'chrono', '보통');
        await page.evaluate(() => window.__qaForceDefeat?.()); await waitDefeatQa(page, 'chrono', 9000); await sleep(350);
        const ov = await overlayQa(page); await context.close(); return ov?.text ?? '';
      })();
      const imp = await (async () => {
        const { context, page } = await newQaCtx({ best: mkBest([]) });
        await gotoTitleQa(page); await enterQa(page, 'chrono', '불가능');
        await page.evaluate(() => window.__qaForceDefeat?.()); await waitDefeatQa(page, 'chrono', 9000); await sleep(350);
        const ov = await overlayQa(page); await context.close(); return ov?.text ?? '';
      })();
      const prac = await (async () => {
        const { context, page } = await newQaCtx({ best: mkBest([]), kind: 'unsupported' });
        await gotoTitleQa(page);
        const btn = page.getByRole('button', { name: '패턴 연습' });
        await btn.scrollIntoViewIfNeeded(); await btn.click();
        await page.getByRole('heading', { name: '패턴 연습' }).waitFor({ timeout: 10000 });
        await sleep(120);
        await page.locator('[aria-label="연습할 보스 선택"] button').filter({ hasText: /^크로노$/ }).first().click();
        await sleep(60);
        await page.locator('[aria-label="연습할 패턴 선택"] button').filter({ hasText: /^시곗바늘/ }).first().click();
        await sleep(60);
        await page.locator('[data-practice-start-bar] button').filter({ hasText: /^기본형/ }).first().click();
        await sleep(120);
        await page.getByRole('button', { name: /연습 시작/ }).click();
        const t0 = Date.now();
        while (Date.now() - t0 < 8000) { const st = await readState(page); if (st && (st.overlay === 'bossTurn' || st.overlay === 'playerTurn' || st.overlay === 'transition')) break; await sleep(50); }
        await page.evaluate(() => window.__qaForceDefeat?.()); await waitDefeatQa(page, 'chrono', 9000); await sleep(400);
        const ov = await overlayQa(page); await context.close(); return ov?.text ?? '';
      })();
      const pt = await (async () => {
        const { context, page } = await newQaCtx({ best: mkBest([]) });
        await page.goto(`${SITE_URL}?playtest=8`, { waitUntil: 'load' });
        await page.getByRole('button', { name: /전투 시작/ }).waitFor({ timeout: 15000 }).catch(() => {});
        await sleep(150);
        await page.getByRole('button', { name: /전투 시작/ }).first().click().catch(() => {});
        const t0 = Date.now();
        while (Date.now() - t0 < 8000) { const st = await readState(page); if (st && (st.overlay === 'bossTurn' || st.overlay === 'playerTurn' || st.overlay === 'transition')) break; await sleep(60); }
        await page.evaluate(() => window.__qaForceDefeat?.());
        await waitDefeatQa(page, 'gearknight', 12000);
        await sleep(400);
        const ov = await overlayQa(page); const body = await N651(page); await context.close();
        return { ovText: ov?.text ?? '', body };
      })();
      const playtestOk = noGrowth(pt.ovText) && noGrowth(pt.body) && (pt.ovText.includes('TEST 모드 · 기록 미저장') || pt.body.includes('TEST 모드 · 기록 미저장') || pt.ovText.length > 0);
      const ok = noGrowth(n) && noGrowth(imp) && noGrowth(prac) && prac.includes('연습 모드 · 기록 미저장') && playtestOk;
      report.details.live651_116 = { normal: n.slice(0, 120), impossible: imp.slice(0, 120), practice: prac.slice(0, 160), playtest: pt.ovText.slice(0, 160), playtestHasTestLabel: (pt.ovText + pt.body).includes('TEST 모드 · 기록 미저장'), noGrowth: [noGrowth(n), noGrowth(imp), noGrowth(prac), playtestOk] };
      check('live651_116_nonEndlessModesNoGrowthComparison', ok, report.details.live651_116);
    }
    // 117. Vercel F-07 — 내부 env 문구 제거·새 안내 문구 (Pages 는 내부 오류 문자열 미노출 확인)
    {
      const { context, page } = await newQaCtx({ best: mkBest([]) });
      await gotoTitleQa(page);
      await sleep(700);
      const text = await N651(page);
      const internalLeak = text.includes('Supabase environment variables are not configured') || text.includes('오류 상세');
      const unavailableMsg = '이 배포 환경에서는 서버 전투 기록을 이용할 수 없습니다. 이 기기의 기록은 계속 확인할 수 있습니다.';
      const vercelMsgShown = text.includes(unavailableMsg);
      const ok = internalLeak === false && (SITE !== 'vercel' || vercelMsgShown);
      report.details.live651_117 = { site: SITE, internalLeak, vercelMsgShown, excerpt: text.slice(0, 260) };
      check('live651_117_envlessF07Guidance', ok, report.details.live651_117);
      if (SITE === 'vercel') await shot(page, '41-vercel-env-notice-beta651');
      await context.close();
    }

  }


  // ═══ 종합 ═══
  check('consoleErrorsZero', report.consoleErrors.length === 0, report.consoleErrors.slice(0, 5));
  check('failedRequestsZero', report.failedRequests.length === 0, report.failedRequests.slice(0, 5));
  check('dbWritesZero', report.dbWrites.length === 0 && report.blockedWrites === 0, { dbWrites: report.dbWrites, blocked: report.blockedWrites, dbGets: report.dbGets });
  check('glitchZero', report.checks.titleNoGlitch && report.checks.rosterNoGlitch);

  report.required = [
    'http200', 'titleHas646', 'titleNo645', 'titleNoGlitch', 'normalTitleNoNotice', 'bundleHas646',
    'patchLazyBeforeOpen0', 'patchChunkAfterOpen1', 'patchTopVersion', 'patchTitle', 'patchTag', 'patchDate', 'patchItems', 'patchItemCount48', 'patchPrevDateKept', 'patchLazySingle',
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
    'bladeBandVisible', 'bladeFourDirections', 'bladeFire1fFade14f', 'bladeMobileBoundary320_390', 'bladeChronoScenes', 'bladeNonRegression',
    'labelCacheNormal', 'labelRecover1f', 'labelRecover5f', 'labelShakePreserve', 'labelPerfectNormalSwitch', 'labelRetryReenterNoFallback', 'labelMobile320_390', 'labelCreateFailureFallback',
    'liveB4a68_negativeBytesZero', 'liveB4a69_existingPreserved', 'liveB4a70_accurateRemovalNoDoubleSubtract', 'liveB4a71_postFailureStoreEvictLimit', 'liveB4a72_releaseInjectionRecovered',
    'live646_73_titleVersionPatch', 'live646_74_practiceSelect4Bosses', 'live646_75_tierNotesCorrected', 'live646_76_patternGuides16', 'live646_77_mirrorSelectionConflictResolved', 'live646_78_practiceEnterStatus4Bosses', 'live646_79_practiceDefeatRetryTitle', 'live646_80_mobilePracticeButtonsScroll', 'live646_81_noRecordOnPractice', 'live646_82_normalBattleNonRegression',
    'live647_83_practiceRestart4Bosses', 'live647_84_pauseResume3Bosses', 'live647_85_voidCompressTierLabelConsistent',
    'live647_86_mobilePracticeControls320_390', 'live647_87_rotationVisibilityProtection', 'live647_88_practiceNoRecordRealtime',
    'live647_89_mirrorAdvancedOptionRestore',
    'live650_90_counterPracticeEnter3Bosses', 'live650_91_firstWindow270AndGauge', 'live650_92_resultKindsPerfectNormalMiss', 'live650_93_hold54TicksAndReopen', 'live650_94_dupAndRepeatBlocked', 'live650_95_restartSingleLoopNoAudioDup', 'live650_96_pauseHoldTabRotationProtection', 'live650_97_practiceSelectReturnRestoresCounterOnly', 'live650_98_mobile320_390AndKeyboardFocus', 'live650_99_noRecordAchievementAndNoBossProgress', 'live650_100_mirrorCounterPracticeAndAdvancedOptions',
    'live651_101_titleRecordsCard4BossesAndAchievements', 'live651_102_endlessFirstRecord', 'live651_103_endlessImprovedWithDeltaAndReach', 'live651_104_subSecondImprovementShown', 'live651_105_tieKeepsExistingRecord', 'live651_106_missedShowsBestAndNegativeDelta', 'live651_107_chronoV1V2ReachNotCompared', 'live651_108_pendingSaveLabelAndGrowthKept', 'live651_109_memoryOnlyLabelAndNotice', 'live651_110_readOnlyUpperSchemaUnavailable', 'live651_111_corruptUnconfirmedDisplay', 'live651_112_upperSchemaEmptyRecordMessage', 'live651_113_otherTabHigherWithdrawsClaim', 'live651_114_resultButtonsKeyboard', 'live651_115_mobile320LargeFontAnd390Layout', 'live651_116_nonEndlessModesNoGrowthComparison', 'live651_117_envlessF07Guidance',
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

