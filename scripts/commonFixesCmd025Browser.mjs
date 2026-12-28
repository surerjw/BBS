/**
 * CMD-20261225-025 P2 — 실제 컴포넌트 브라우저(가상 rAF) 업적 획득 UI·저장 상태 검증.
 *
 * 실행:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   QA_PORT=4682 node scripts/commonFixesCmd025Browser.mjs
 *
 * - 로컬 env-less dist를 정적 서버로 제공하고 가상 rAF·가상 타이머·가상 AudioContext로 실제 앱을 실행한다.
 * - 기어 나이트 불가능 전투에서 회전기어 누적(660프레임)과 마지막 타격을 실제 컴포넌트 상태로 만들어
 *   실제 결과 화면의 히든 업적 표시와 저장 대기/완료/메모리 보관 문구를 확인한다.
 * - 운영 DB 금지: **\/rest\/v1\/** 요청을 기록·차단한다.
 * - 결과: docs/data/achievement-integrity-cmd025/browser/p2-ui.json
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4682);
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'achievement-integrity-cmd025', 'browser');
const ROOT = process.env.QA_DIST ?? join(process.cwd(), 'dist');
const ACH_KEY = 'clocktower.achievements.v1';
const HIDDEN_NAMES = ['완벽한 톱니바퀴', '사건의 지평선', '시간의 틈새', '영원의 지배자'];
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };

await mkdir(OUT, { recursive: true });
function startServer() {
  const server = createServer((req, res) => {
    const url = (req.url ?? '/').split('?')[0];
    const u = url.startsWith('/BBS/') ? url.slice('/BBS'.length) : url;
    const rel = normalize(decodeURIComponent(u === '/' || u === '' ? '/index.html' : u)).replace(/^\/+/, '');
    const file = join(ROOT, rel);
    readFile(file).then((d) => { res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' }); res.end(d); })
      .catch(() => { if (extname(file)) { res.writeHead(404); res.end('nf'); return; } readFile(join(ROOT, 'index.html')).then((d) => { res.writeHead(200, { 'content-type': MIME['.html'] }); res.end(d); }); });
  });
  return new Promise((r) => server.listen(PORT, '127.0.0.1', () => r(server)));
}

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

const server = await startServer();
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitUntil(fn, timeoutMs = 4000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await fn()) return true;
    await sleep(20);
  }
  return fn();
}

async function newPage() {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  const dbRequests = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Supabase environment variables are not configured/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.route('**/rest/v1/**', (route) => { dbRequests.push(`${route.request().method()} ${route.request().url()}`); route.abort(); });
  await page.addInitScript(initScript);
  return { context, page, errors, dbRequests };
}
async function openTitle(page) {
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /보스 변경/ }).waitFor({ timeout: 15000 });
  await sleep(40);
}
async function isBattleChunkLoaded(page) {
  return page.evaluate(() => Boolean(document.querySelector('canvas')));
}
async function enterGearImpossible(page) {
  await openTitle(page);
  await page.getByRole('button', { name: /보스 변경/ }).click();
  const card = page.locator('button', { hasText: '기어 나이트' }).first();
  await card.scrollIntoViewIfNeeded();
  await card.click();
  await sleep(40);
  const diff = page.locator('button', { hasText: '불가능' }).filter({ has: page.locator('span') }).first();
  await diff.click();
  await sleep(40);
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 12000 });
  await sleep(30);
  await page.getByRole('button', { name: '전투 시작' }).click();
  await sleep(60);
  await page.evaluate(async () => { window.__vt.resetRefs(); await window.__vt.settle(3); window.__vt.pump(1); window.__vt.resetRefs(); });
}
async function bodyText(page) {
  return page.evaluate(() => document.body.innerText);
}
async function storageRaw(page, key) {
  return page.evaluate((k) => localStorage.getItem(k), key);
}

const results = { generatedAt: new Date().toISOString(), hiddenNames: HIDDEN_NAMES };
const TITLE_CHECK = {};

// ── 0. 타이틀: 미획득 히든 업적 사전 노출 0 / 저장된 업적 복원 ──────────────
{
  const { context, page, errors, dbRequests } = await newPage();
  await openTitle(page);
  const before = await bodyText(page);
  TITLE_CHECK.preUnlockHiddenNamesExposed = HIDDEN_NAMES.filter((name) => before.includes(name));
  TITLE_CHECK.preUnlockHintAbsent = !before.includes('히든 업적');
  await page.evaluate(({ key, raw }) => { window.__qaRawSet(key, raw); }, { key: ACH_KEY, raw: JSON.stringify({ schemaVersion: 1, updatedAt: '2026-12-28T00:00:00.000Z', unlocks: [{ id: 'gear.rotorPerfect', bossId: 'gearknight', difficulty: 'impossible', unlockedAt: '2026-12-28T00:00:00.000Z', firstUnlockedAt: '2026-12-28T00:00:00.000Z', metric: { key: 'rotorInsideMs', value: 11000, threshold: 10000 }, run: { survivalMs: 120000, cycle: 1, stage: 4, outcome: 'victory' }, schemaVersion: 1 }] }) });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /보스 변경/ }).waitFor({ timeout: 15000 });
  await sleep(60);
  const after = await bodyText(page);
  TITLE_CHECK.restoredAfterReload = after.includes('히든 업적 1/4') && after.includes('완벽한 톱니바퀴');
  TITLE_CHECK.otherHiddenNamesStillHidden = !after.includes('사건의 지평선') && !after.includes('시간의 틈새') && !after.includes('영원의 지배자');
  TITLE_CHECK.errors = errors.slice(0, 5);
  TITLE_CHECK.dbRequests = dbRequests.length;
  await context.close();
}
results.titleHidden = TITLE_CHECK;
console.log('[0] titleHidden:', JSON.stringify(TITLE_CHECK));

// 시나리오 공통: 승리 유도 후 결과 화면 문구·저장소 관측
async function runVictoryScenario(mode) {
  const { context, page, errors, dbRequests } = await newPage();
  if (mode === 'hold') await page.addInitScript(() => { window.__achGate.mode = 'hold'; });
  if (mode === 'reject') await page.addInitScript(() => { window.__achGate.mode = 'reject'; });
  await enterGearImpossible(page);
  if (mode === 'quota') await page.evaluate(() => { window.__achStorage.failKey = 'clocktower.achievements.v1'; });
  const driven = await page.evaluate(async () => window.__vt.driveGearVictory(660));
  await page.evaluate(async () => { await window.__vt.settle(6); });
  const textNow = await bodyText(page);
  const out = {
    mode,
    driven,
    unlockLineShown: textNow.includes('히든 업적 · 완벽한 톱니바퀴'),
    pendingLabelShown: textNow.includes('업적 저장 대기 중'),
    memoryLabelShown: textNow.includes('업적을 이 탭에만 보관 중'),
    storageImmediatelyAfter: await storageRaw(page, ACH_KEY),
    lockCalls: await page.evaluate(() => window.__achGate.calls.slice()),
  };
  if (mode === 'normal') {
    const committed = await waitUntil(async () => {
      const raw = await storageRaw(page, ACH_KEY);
      try { return (JSON.parse(raw).unlocks ?? []).some((u) => u.id === 'gear.rotorPerfect'); } catch { return false; }
    }, 3000);
    await page.evaluate(async () => { await window.__vt.settle(4); });
    const textAfter = await bodyText(page);
    const raw = await storageRaw(page, ACH_KEY);
    let unlock = null;
    try { unlock = (JSON.parse(raw).unlocks ?? [])[0] ?? null; } catch { /* noop */ }
    out.committed = committed;
    out.pendingLabelAfterCommit = textAfter.includes('업적 저장 대기 중');
    out.memoryLabelAfterCommit = textAfter.includes('업적을 이 탭에만 보관 중');
    out.unlockMetricValue = unlock?.metric?.value ?? null;
    out.unlockFirstUnlockedAtIso = typeof unlock?.firstUnlockedAt === 'string' && !Number.isNaN(Date.parse(unlock.firstUnlockedAt));
    out.unlockDifficulty = unlock?.difficulty ?? null;
    out.unlockStoredRaw = raw;
    // 타이틀 복귀 시 실제 업적 복원
    await page.getByRole('button', { name: /타이틀로/ }).last().click();
    const backToTitle = await waitUntil(async () => {
      try { return await page.getByRole('button', { name: /보스 변경/ }).isVisible(); } catch { return false; }
    }, 8000);
    if (!backToTitle) {
      try { await page.getByRole('button', { name: /타이틀로/ }).last().click(); } catch { /* noop */ }
    }
    await page.getByRole('button', { name: /보스 변경/ }).waitFor({ timeout: 12000 });
    await sleep(60);
    const titleText = await bodyText(page);
    out.restoredOnTitle = titleText.includes('히든 업적 1/4') && titleText.includes('완벽한 톱니바퀴');
  }
  if (mode === 'hold') {
    await sleep(150);
    out.stillPendingNoWrite = out.storageImmediatelyAfter === null && out.pendingLabelShown === true;
    await page.evaluate(() => window.__achGate.release());
    const committed = await waitUntil(async () => {
      const raw = await storageRaw(page, ACH_KEY);
      try { return (JSON.parse(raw).unlocks ?? []).some((u) => u.id === 'gear.rotorPerfect'); } catch { return false; }
    }, 3000);
    await page.evaluate(async () => { await window.__vt.settle(4); });
    const textAfter = await bodyText(page);
    out.releasedCommitted = committed;
    out.pendingLabelClearedAfterRelease = !textAfter.includes('업적 저장 대기 중');
    out.memoryLabelAfterRelease = textAfter.includes('업적을 이 탭에만 보관 중');
  }
  if (mode === 'reject') {
    await sleep(150);
    out.noWriteUnderReject = await storageRaw(page, ACH_KEY) === null;
    out.stillShowsPendingNotSaved = out.pendingLabelShown === true && out.memoryLabelShown === false;
  }
  if (mode === 'quota') {
    out.noWriteUnderQuota = await storageRaw(page, ACH_KEY) === null;
    // 저장 가능으로 복구 → 가상 타이머 backoff 재시도로 커밋
    await page.evaluate(async () => {
      window.__achStorage.failKey = null;
      window.__vt.pump(30); // ~500ms 가상 시간: 100·200·400ms backoff 타이머 발화
      await window.__vt.settle(4);
    });
    const committed = await waitUntil(async () => {
      const raw = await storageRaw(page, ACH_KEY);
      try { return (JSON.parse(raw).unlocks ?? []).some((u) => u.id === 'gear.rotorPerfect'); } catch { return false; }
    }, 3000);
    await page.evaluate(async () => { await window.__vt.settle(4); });
    const textAfter = await bodyText(page);
    out.recoveredCommitted = committed;
    out.memoryLabelClearedAfterRecover = !textAfter.includes('업적을 이 탭에만 보관 중');
  }
  out.errors = errors.slice(0, 5);
  out.dbRequests = dbRequests.length;
  await context.close();
  return out;
}

results.uiNormal = await runVictoryScenario('normal');
console.log('[1] uiNormal:', JSON.stringify({ shown: results.uiNormal.unlockLineShown, committed: results.uiNormal.committed, metric: results.uiNormal.unlockMetricValue, restored: results.uiNormal.restoredOnTitle, db: results.uiNormal.dbRequests }));
results.uiHold = await runVictoryScenario('hold');
console.log('[2] uiHold:', JSON.stringify({ shown: results.uiHold.unlockLineShown, pending: results.uiHold.pendingLabelShown, noWrite: results.uiHold.stillPendingNoWrite, released: results.uiHold.releasedCommitted, cleared: results.uiHold.pendingLabelClearedAfterRelease }));
results.uiReject = await runVictoryScenario('reject');
console.log('[3] uiReject:', JSON.stringify({ shown: results.uiReject.unlockLineShown, pending: results.uiReject.pendingLabelShown, noWrite: results.uiReject.noWriteUnderReject }));
results.uiQuota = await runVictoryScenario('quota');
console.log('[4] uiQuota:', JSON.stringify({ shown: results.uiQuota.unlockLineShown, memory: results.uiQuota.memoryLabelShown, noWrite: results.uiQuota.noWriteUnderQuota, recovered: results.uiQuota.recoveredCommitted, cleared: results.uiQuota.memoryLabelClearedAfterRecover }));

results.summary = {
  hiddenPreExposureZero: TITLE_CHECK.preUnlockHiddenNamesExposed.length === 0 && TITLE_CHECK.preUnlockHintAbsent === true,
  restoredAfterReload: TITLE_CHECK.restoredAfterReload === true,
  normalUnlockShown: results.uiNormal.unlockLineShown === true,
  normalCommittedSaved: results.uiNormal.committed === true && results.uiNormal.unlockMetricValue === 11000 && results.uiNormal.unlockDifficulty === 'impossible',
  normalNoPendingAfterCommit: results.uiNormal.pendingLabelAfterCommit === false && results.uiNormal.memoryLabelAfterCommit === false,
  normalRestoredOnTitle: results.uiNormal.restoredOnTitle === true,
  holdShowsPendingNoFalseWrite: results.uiHold.stillPendingNoWrite === true,
  holdReleaseCommitsAndClears: results.uiHold.releasedCommitted === true && results.uiHold.pendingLabelClearedAfterRelease === true,
  rejectNoWriteStaysPending: results.uiReject.noWriteUnderReject === true && results.uiReject.stillShowsPendingNotSaved === true,
  quotaShowsMemoryNoFalseWrite: results.uiQuota.memoryLabelShown === true && results.uiQuota.noWriteUnderQuota === true,
  quotaRecoverCommitsAndClears: results.uiQuota.recoveredCommitted === true && results.uiQuota.memoryLabelClearedAfterRecover === true,
  allErrorsZero: [TITLE_CHECK, results.uiNormal, results.uiHold, results.uiReject, results.uiQuota].every((r) => (r.errors ?? []).length === 0),
  dbRequestsZero: [TITLE_CHECK, results.uiNormal, results.uiHold, results.uiReject, results.uiQuota].every((r) => (r.dbRequests ?? 0) === 0),
};
results.summary.allPass = Object.entries(results.summary).filter(([k]) => k !== 'allPass').every(([, v]) => v === true);

await writeFile(join(OUT, 'p2-ui.json'), JSON.stringify(results, null, 2));
console.log('wrote', join(OUT, 'p2-ui.json'), JSON.stringify(results.summary));
await browser.close();
server.close();
