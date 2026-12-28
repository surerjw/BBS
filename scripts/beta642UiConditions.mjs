/**
 * CMD-20261225-029 Beta 6.4.2 — 실제 컴포넌트 브라우저 검증(조건 2①·②, 4보스 교차, 타이틀 로딩/저부하 계측) 비회귀 재검증.
 *
 * 실행:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   QA_PORT=4698 node scripts/beta642UiConditions.mjs
 *
 * - dist: 최종 env-less 빌드(dist/) — 버전·패치노트·UI 한계 안내·4보스 교차·타이틀 로딩.
 * - diag: esbuild 로 번들한 scripts/beta641SubDiagEntry.tsx(App + 구독자 수 진단) — 구독 중복 등록 검증.
 * - 가상 rAF·가상 타이머·가상 AudioContext 사용(실시간 페이지는 별도 real-clock context).
 * - 운영 DB 금지: **\/rest\/v1\/** 요청 기록·차단.
 * - 결과: docs/data/beta-642/release/ui-conditions.json
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4698);
const OUT_DIR = join('docs', 'data', 'beta-642', 'release');
const DIST = join(process.cwd(), 'dist');
const DIAG = join(process.cwd(), '.tmp-test', 'beta642-diag');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };

mkdirSync(OUT_DIR, { recursive: true });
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
const diagHtml = `<!doctype html><html><head><meta charset="utf-8"><title>beta641 sub diag</title>${distCss ? `<link rel="stylesheet" href="/assets/${distCss}">` : ''}</head><body><div id="root"></div><script type="module" src="/diag/diag.js"></script></body></html>`;

const INIT_SCRIPT = String.raw`
function initScript() {
  let __a = 0x9e3779b9 >>> 0;
  Math.random = () => { __a = (__a + 0x6d2b79f5) >>> 0; let t = __a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const vt = {
    hz: 60, vt: 1000, nextRaf: 1, rafQ: new Map(), timers: new Map(), timerId: 1, errors: [],
    refs: null, fetchLog: [], audio: { contexts: 0, noiseStarts: [], bgmStarts: [], oscillators: 0, sources: 0 },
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
      let stdRef = null; let trackerRef = null;
      while (stack.length) {
        const f = stack.pop();
        if (!f) continue;
        let hook = f.memoizedState;
        let idx = 0;
        while (hook && idx < 400) {
          const ms = hook.memoizedState;
          if (ms && typeof ms === 'object' && ms.current && typeof ms.current === 'object') {
            const c = ms.current;
            if (!stdRef && c.player && c.keys instanceof Set && typeof c.tick === 'number' && typeof c.overlay === 'string' && typeof c.counterTimer === 'number' && typeof c.bossHits === 'number' && c.fx) stdRef = ms;
            if (!trackerRef && typeof c.step === 'function' && typeof c.result === 'function') trackerRef = ms;
          }
          hook = hook.next;
          idx += 1;
        }
        if (f.child) stack.push(f.child);
        if (f.sibling) stack.push(f.sibling);
      }
      if (stdRef) return { kind: 'std', stateRef: stdRef, trackerRef };
    }
    return null;
  };
  vt.getRefs = () => { if (!vt.refs || !document.querySelector('canvas')) vt.refs = vt.findRefs(); return vt.refs; };
  vt.key = (type, code, opts = {}) => {
    const key = opts.key ?? (code === 'Space' ? ' ' : code === 'Enter' ? 'Enter' : code);
    window.dispatchEvent(new KeyboardEvent(type, { code, key, repeat: Boolean(opts.repeat), cancelable: true, bubbles: true }));
  };
  /** 기어 나이트 실제 컴포넌트 상태로 회전기어 누적 + 마지막 반격을 만들어 승리 결과 화면을 연다. */
  vt.driveGearVictory = async (frames = 660) => {
    const r = vt.getRefs();
    if (!r || r.kind !== 'std') return { ok: false, reason: 'no-std-ref' };
    const s = r.stateRef.current;
    const before = { overlay: s.overlay, bossHits: s.bossHits, tracker: r.trackerRef ? r.trackerRef.current.result() : null };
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
    vt.key('keydown', 'Space');
    vt.key('keyup', 'Space');
    await vt.settle(6);
    const post = r.stateRef.current;
    return { ok: true, before, afterTracker, post: { overlay: post.overlay, bossHits: post.bossHits }, hasTracker: Boolean(r.trackerRef) };
  };

  // ── 업적 락 게이트: 정상 / 보류(수동 해제) / 거부 ──
  const gate = { mode: 'normal', calls: [], pending: [] };
  window.__achGate = gate;
  if (navigator.locks && typeof navigator.locks.request === 'function') {
    gate.real = navigator.locks.request.bind(navigator.locks);
    navigator.locks.request = function (name, options, cb) {
      gate.calls.push(name);
      if (gate.mode === 'reject') {
        const err = new Error('lock denied'); err.name = 'SecurityError';
        return Promise.reject(err);
      }
      if (gate.mode === 'hold') {
        return new Promise((resolve, reject) => { gate.pending.push({ name, options, cb, resolve, reject }); });
      }
      return gate.real(name, options, cb);
    };
    gate.release = () => {
      gate.mode = 'normal';
      const list = gate.pending.splice(0);
      for (const p of list) gate.real(p.name, p.options, p.cb).then(p.resolve, p.reject);
    };
  }

  // ── 저장소 쓰기 실패 주입(용량 초과 모사) ──
  const storageHook = { failKey: null };
  window.__achStorage = storageHook;
  const origSet = Storage.prototype.setItem;
  window.__qaRawSet = (k, v) => origSet.call(localStorage, k, v);
  Storage.prototype.setItem = function (k, v) {
    if (storageHook.failKey === k) { const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; }
    return origSet.call(this, k, v);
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

writeFileSync('/tmp/init-runtime.txt', INIT_SCRIPT);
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

function extraInit() {
  const origGet = Storage.prototype.getItem;
  window.__qaRawGet = (k) => origGet.call(localStorage, k);
  window.__perfLocks = [];
  if (navigator.locks && typeof navigator.locks.request === 'function' && !window.__achGate) {
    const real = navigator.locks.request.bind(navigator.locks);
    navigator.locks.request = function (name, opts, cb) {
      window.__perfLocks.push(name);
      return real(name, opts, cb);
    };
  }
}

const report = { generatedAt: new Date().toISOString(), command: 'CMD-20261225-026 P2 browser', scenarios: {}, checks: [] };
let passed = 0; let failed = 0;
function check(name, ok, detail) {
  report.checks.push({ name, ok: Boolean(ok), detail });
  if (ok) passed += 1; else failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 240)}`}`);
}

const server = await startServer();
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });

async function newPage(opts = {}) {
  const context = await browser.newContext({ viewport: opts.viewport ?? { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = []; const dbRequests = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Supabase environment variables are not configured/.test(m.text()) && !/Failed to load resource: the server responded with a status of 404/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.route('**/rest/v1/**', (route) => { dbRequests.push(`${route.request().method()} ${route.request().url()}`); route.abort(); });
  if (opts.virtual !== false) await page.addInitScript(INIT_SCRIPT);
  await page.addInitScript(extraInit);
  if (opts.init) await page.addInitScript(opts.init);
  return { context, page, errors, dbRequests };
}
const base = `http://127.0.0.1:${PORT}`;
async function openTitle(page, path = '/BBS/') {
  await page.goto(base + path, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /보스 변경/ }).waitFor({ timeout: 15000 });
  await sleep(50);
}
async function bodyText(page) { return page.evaluate(() => document.body.innerText); }
async function storageRaw(page, key) { return page.evaluate((k) => window.__qaRawGet(k), key); }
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
async function exitToTitle(page) {
  const armed = page.getByRole('button', { name: '기록 없이 나가기' });
  if (await armed.count() > 0 && await armed.first().isVisible()) {
    await armed.first().click();
  } else {
    const leave = page.getByRole('button', { name: /타이틀로/ });
    const n = await leave.count();
    // 결과 화면 오버레이가 HUD 버튼 위를 덮으므로 DOM 뒤쪽(결과 화면 버튼)부터 클릭한다.
    for (let i = n - 1; i >= 0; i -= 1) {
      if (await leave.nth(i).isVisible()) { await leave.nth(i).click({ timeout: 3000 }).catch(() => {}); break; }
    }
    await sleep(30);
    if (await armed.count() > 0 && await armed.first().isVisible()) await armed.first().click();
  }
  await page.getByRole('button', { name: /보스 변경/ }).waitFor({ timeout: 12000 });
  await sleep(40);
}

// ═══ Part 1. 조건 2① — 실제 결과 화면 저장 상태·한계 안내(dist, 가상 rAF) ═══
async function runHintScenario(mode) {
  const { context, page, errors, dbRequests } = await newPage();
  await openTitle(page);
  await enterBoss(page, 'gearknight', { difficulty: '불가능' });
  if (mode === 'hold' || mode === 'reject') await page.evaluate((m) => { window.__achGate.mode = m; }, mode);
  if (mode === 'quota') await page.evaluate(() => { window.__achStorage.failKey = 'clocktower.achievements.v1'; });
  const driven = await page.evaluate(async () => window.__vt.driveGearVictory(660));
  await page.evaluate(async () => { await window.__vt.settle(6); });
  await sleep(50); // 실제 타이머(Mock 아님)로 커밋/거부 콜백이 마무리될 시간을 준다
  await page.evaluate(async () => { await window.__vt.settle(3); });
  const textNow = await bodyText(page);
  const PENDING_HINT = '탭을 닫기 전에 저장이 완료되어야 합니다. 저장되지 않은 업적은 복원되지 않을 수 있습니다.';
  const MEMORY_HINT = '이 탭을 닫으면 아직 저장되지 않은 업적은 복원되지 않을 수 있습니다.';
  const out = {
    mode, driven,
    unlockShown: textNow.includes('히든 업적 · 완벽한 톱니바퀴'),
    pendingLabel: textNow.includes('업적 저장 대기 중'),
    memoryLabel: textNow.includes('업적을 이 탭에만 보관 중'),
    pendingHint: textNow.includes(PENDING_HINT),
    memoryHint: textNow.includes(MEMORY_HINT),
    lockCalls: await page.evaluate(() => window.__achGate.calls.slice()),
    storageNow: await storageRaw(page, 'clocktower.achievements.v1'),
  };
  if (mode === 'normal') {
    const committed = await waitUntil(async () => {
      const raw = await storageRaw(page, 'clocktower.achievements.v1');
      try { return (JSON.parse(raw).unlocks ?? []).some((u) => u.id === 'gear.rotorPerfect'); } catch { return false; }
    }, 3000);
    await settleVt(page, 4);
    const textAfter = await bodyText(page);
    out.committed = committed;
    out.pendingLabelAfter = textAfter.includes('업적 저장 대기 중');
    out.hintAfter = textAfter.includes(PENDING_HINT) || textAfter.includes(MEMORY_HINT);
    out.achLockCalls = out.lockCalls.filter((n) => n === 'clocktower.achievements.v1').length;
  }
  if (mode === 'hold') {
    await sleep(120);
    out.noWriteWhileHeld = out.storageNow === null;
    await page.evaluate(() => window.__achGate.release());
    out.committed = await waitUntil(async () => {
      const raw = await storageRaw(page, 'clocktower.achievements.v1');
      try { return (JSON.parse(raw).unlocks ?? []).some((u) => u.id === 'gear.rotorPerfect'); } catch { return false; }
    }, 3000);
    await settleVt(page, 4);
    const textAfter = await bodyText(page);
    out.pendingLabelCleared = !textAfter.includes('업적 저장 대기 중');
    out.hintCleared = !textAfter.includes(PENDING_HINT) && !textAfter.includes(MEMORY_HINT);
  }
  if (mode === 'reject') {
    await sleep(120);
    out.noWrite = out.storageNow === null;
  }
  if (mode === 'quota') {
    out.noWrite = out.storageNow === null;
    await page.evaluate(async () => { window.__achStorage.failKey = null; window.__vt.pump(30); await window.__vt.settle(4); });
    out.committed = await waitUntil(async () => {
      const raw = await storageRaw(page, 'clocktower.achievements.v1');
      try { return (JSON.parse(raw).unlocks ?? []).some((u) => u.id === 'gear.rotorPerfect'); } catch { return false; }
    }, 3000);
    await settleVt(page, 4);
    const textAfter = await bodyText(page);
    out.memoryLabelCleared = !textAfter.includes('업적을 이 탭에만 보관 중');
    out.hintCleared = !textAfter.includes(PENDING_HINT) && !textAfter.includes(MEMORY_HINT);
  }
  out.errors = errors.slice(0, 5);
  out.dbRequests = dbRequests.length;
  await context.close();
  return out;
}
for (const mode of ['normal', 'hold', 'reject', 'quota']) {
  const r = await runHintScenario(mode);
  report.scenarios[`hint_${mode}`] = r;
  if (mode === 'normal') {
    check('조건 2① 정상: 히든 업적 표시·커밋 후 대기/한계 문구 없음·업적 락 요청 1회', r.unlockShown && r.committed && !r.pendingLabelAfter && !r.hintAfter && r.achLockCalls === 1 && r.errors.length === 0, r);
  } else if (mode === 'hold') {
    check('조건 2① 락 지연: 대기 라벨 + 탭 종료 한계 안내 표시·쓰기 0 → 해제 후 문구 사라짐', r.unlockShown && r.pendingLabel && r.pendingHint && r.noWriteWhileHeld && r.committed && r.pendingLabelCleared && r.hintCleared, r);
  } else if (mode === 'reject') {
    check('조건 2① 락 거부: 대기 라벨 + 한계 안내·쓰기 0', r.pendingLabel && r.pendingHint && r.noWrite && r.errors.length === 0, r);
  } else {
    check('조건 2① 용량 실패: 메모리 라벨 + 탭 종료 한계 안내·쓰기 0 → 복구 후 사라짐', r.memoryLabel && r.memoryHint && r.noWrite && r.committed && r.memoryLabelCleared && r.hintCleared, r);
  }
}

// ═══ Part 2. 조건 2② — 실제 App 구독 중복 등록 검증(diag 번들) ═══
{
  const { context, page, errors, dbRequests } = await newPage();
  await openTitle(page, '/diag/index.html');
  const snap = async () => page.evaluate(() => ({ ach: window.__subDiag.achCount(), rec: window.__subDiag.recCount() }));
  const steps = [];
  const push = async (label) => { const s = await snap(); steps.push({ label, ...s }); return s; };
  await push('title-mount-1');
  for (let cycle = 1; cycle <= 3; cycle += 1) {
    await enterBoss(page, 'gearknight', { difficulty: '불가능' });
    await push(`battle-mount-cycle${cycle}`);
    await page.evaluate(() => window.__vt.driveGearVictory(660));
    await page.evaluate(async () => { await window.__vt.settle(6); });
    await push(`result-cycle${cycle}`);
    for (let retry = 1; retry <= 2; retry += 1) {
      const btn = page.getByRole('button', { name: '다시 도전' });
      if (await btn.count() === 0) break;
      await btn.first().click();
      await page.evaluate(async () => { window.__vt.resetRefs(); await window.__vt.settle(3); window.__vt.pump(1); window.__vt.resetRefs(); });
      await push(`retry${retry}-cycle${cycle}`);
      await page.evaluate(() => window.__vt.driveGearVictory(660));
      await page.evaluate(async () => { await window.__vt.settle(6); });
      await push(`result-after-retry${retry}-cycle${cycle}`);
    }
    await exitToTitle(page);
    await push(`title-return-cycle${cycle}`);
  }
  const maxAch = Math.max(...steps.map((s) => s.ach));
  const maxRec = Math.max(...steps.map((s) => s.rec));
  const mountedAll = steps.every((s) => s.ach <= 1 && s.rec <= 1);
  report.scenarios.subscriptions = { steps, maxAch, maxRec, errors: errors.slice(0, 5), dbRequests: dbRequests.length };
  check('조건 2② 타이틀·전투·결과·다시 도전·재입장 반복에도 구독자 최대 1(중복 등록 0)', mountedAll && maxAch === 1 && maxRec === 1 && errors.length === 0, { maxAch, maxRec, steps });
  await context.close();
}

// ═══ Part 3. 4보스 최초 진입·재입장 교차 회귀(dist) ═══
{
  const bosses = ['chrono', 'gearknight', 'void', 'mirror'];
  const results = [];
  const { context, page, errors, dbRequests } = await newPage();
  await openTitle(page);
  for (const boss of bosses) {
    for (let cycle = 1; cycle <= 2; cycle += 1) {
      const t0 = Date.now();
      await enterBoss(page, boss);
      const info = await page.evaluate(async () => {
        const canvas = document.querySelectorAll('canvas').length;
        const r = window.__vt.getRefs();
        const s = r?.stateRef?.current;
        const text = document.body.innerText;
        return { canvasCount: canvas, kind: r?.kind ?? null, overlay: s?.overlay ?? null, tick: s?.tick ?? null, hp: s?.player?.hp ?? null, mirrorText: text.includes('거울의 수호자 미러') };
      });
      results.push({ boss, cycle, ms: Date.now() - t0, ...info });
      await exitToTitle(page);
      results.push({ boss, cycle, exitedToTitle: true });
    }
  }
  const entries = results.filter((r) => r.overlay !== undefined);
  const okAll = entries.every((e) => e.boss === 'mirror'
    ? (e.canvasCount === 1 && e.mirrorText === true)
    : (e.kind === 'std' && e.overlay === 'bossTurn' && e.canvasCount <= 2 && typeof e.tick === 'number'));
  report.scenarios.crossBoss = { entries: results.filter((r) => r.overlay !== undefined), allExited: results.filter((r) => r.exitedToTitle).length, errors: errors.slice(0, 5), dbRequests: dbRequests.length };
  check('4보스 × 재입장 2회: 각 진입 bossTurn·캔버스 정상·타이틀 복귀·오류 0·DB 0', okAll && results.filter((r) => r.exitedToTitle).length === 8 && errors.length === 0 && dbRequests.length === 0, report.scenarios.crossBoss.entries.map((e) => `${e.boss}:${e.overlay}:${e.canvasCount}:${e.ms}ms`));
  await context.close();
}

// ═══ Part 4. 타이틀 최초 조작 가능 시각·저사양 모바일 초기 로딩·대기열 없을 때 락 요청 0 (실시간) ═══
{
  async function measure(viewport, throttle) {
    const { context, page, errors, dbRequests } = await newPage({ viewport, virtual: false });
    if (throttle > 1) {
      const cdp = await context.newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
    }
    const t0 = Date.now();
    await page.goto(base + '/BBS/', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /보스 변경/ }).waitFor({ timeout: 20000 });
    const interactiveMs = Date.now() - t0;
    await sleep(400);
    const after = await page.evaluate(() => ({
      locks: window.__perfLocks.slice(),
      scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth,
      has642: document.body.innerText.includes('Beta 6.4.2'),
      glitch: /glitch|글리치/i.test(document.body.innerText),
      buttons: document.querySelectorAll('button').length,
    }));
    const out = { viewport, throttle, interactiveMs, ...after, errors: errors.slice(0, 5), dbRequests: dbRequests.length };
    await context.close();
    return out;
  }
  const desktop = await measure({ width: 1280, height: 900 }, 1);
  const mobile4x = await measure({ width: 390, height: 844 }, 4);
  report.scenarios.loading = { desktop, mobile4x };
  check('타이틀 최초 조작 가능 시각(데스크톱 실시간) 기록·3초 이내', desktop.interactiveMs < 3000 && desktop.errors.length === 0, desktop.interactiveMs);
  check('저사양 모바일 모사(390×844·CPU 4x) 조작 가능·넘침 0·10초 이내', mobile4x.interactiveMs < 10000 && mobile4x.scrollW === mobile4x.innerW && mobile4x.errors.length === 0, mobile4x.interactiveMs);
  check('대기열 비어 있는 정상 타이틀 로드: 불필요한 업적/기록 락 요청 0', desktop.locks.length === 0 && mobile4x.locks.length === 0, { desktop: desktop.locks, mobile: mobile4x.locks });
  check('타이틀 Beta 6.4.2 표기·Glitch 0', desktop.has642 && !desktop.glitch && mobile4x.has642 && !mobile4x.glitch, { has642: desktop.has642, glitch: desktop.glitch });
}

report.summary = { total: passed + failed, passed, failed, allPassed: failed === 0 };
report.generatedAt = new Date().toISOString();
writeFileSync(join(OUT_DIR, 'ui-conditions.json'), JSON.stringify(report, null, 2));
console.log(`\n${failed === 0 ? '✓' : '✗'} beta642 ui conditions: ${passed}/${passed + failed}`);
await browser.close();
server.close();
process.exitCode = failed === 0 ? 0 : 1;
