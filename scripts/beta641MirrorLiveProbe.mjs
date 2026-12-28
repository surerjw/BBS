/**
 * CMD-20261225-026 P4 — 라이브(배포본) 미러 G1 SFX 정시 가상 rAF/AudioContext 프로브.
 *
 * 실행:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   QA_PORT=4680 node scripts/commonFixesCmd024Browser.mjs [p1] [cross]
 *
 * - 로컬 env-less dist를 정적 서버로 제공하고 가상 rAF·가상 타이머·가상 AudioContext로 실제 컴포넌트를 실행한다.
 * - 운영 DB 금지: **\/rest\/v1\/** 요청을 기록·차단한다.
 * - P1: 미러 G1·C1·V1·M1 실제 컴포넌트 발사음 이벤트(fired Set 추가 프레임)와 활성 시작 프레임 대조,
 *       일시정지/복귀·히트스톱·재도전(fired 초기화), 가상 AudioContext 노이즈 버스트(발사음) 교차 확인.
 * - cross: 4보스 교차 진입·전투·타이틀 복귀 스모크.
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4680);
const SITE = process.env.QA_SITE ?? 'pages';
const SITE_URL = process.env.QA_URL ?? (SITE === 'vercel' ? 'https://bbs-chrono.vercel.app/' : 'https://surerjw.github.io/BBS/');
const OUT = process.env.QA_OUT ?? (SITE === 'vercel' ? join('docs', 'data', 'beta-641', 'live', 'vercel') : join('docs', 'data', 'beta-641', 'live'));
const ROOT = process.env.QA_DIST ?? join(process.cwd(), 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
const tests = process.argv.slice(2).filter((a) => !a.startsWith('-'));
const want = (name) => tests.length === 0 || tests.includes(name);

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
  window.clearTimeout = function (id) { const rec = vt.timers.get(id); if (rec) { rec.cleared = true; vt.timers.delete(id); } return undefined; };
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
      let stdRef = null; let sceneRef = null; let flowRef = null;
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
          }
          hook = hook.next;
          idx += 1;
        }
        if (f.child) stack.push(f.child);
        if (f.sibling) stack.push(f.sibling);
      }
      if (stdRef) return { kind: 'std', stateRef: stdRef };
      if (sceneRef) return { kind: 'mirror', sceneRef, flowRef };
    }
    return null;
  };
  vt.getRefs = () => { if (!vt.refs || !document.querySelector('canvas')) vt.refs = vt.findRefs(); return vt.refs; };
  vt.mirrorInit = () => {
    const r = vt.getRefs();
    if (!r || r.kind !== 'mirror') return null;
    const c = r.sceneRef.current; const f = r.flowRef.current;
    return {
      overlay: f.overlay, clock: c.clock, tick: c.tick, fired: [...c.fired], freeze: c.fx.freeze,
      stage: f.stage, cycle: f.cycle, hp: f.hp, hits: f.hits, difficulty: f.difficulty, mode: f.mode,
      program: JSON.parse(JSON.stringify(c.program)),
    };
  };
  /** 1프레임 진행하며 fired Set에 새로 추가된 키·clock·overlay 기록. 무적 고정 옵션. */
  vt.mirrorFrame = (keepInvuln = true) => {
    const r = vt.getRefs();
    if (!r || r.kind !== 'mirror') return null;
    const c = r.sceneRef.current;
    if (keepInvuln) c.player.invuln = 9999;
    const before = new Set(c.fired);
    vt.pump(1);
    const added = [...c.fired].filter((k) => !before.has(k));
    const f = r.flowRef.current;
    return { clock: c.clock, overlay: f.overlay, added, size: c.fired.size, freeze: c.fx.freeze, transitionFrames: c.transitionFrames };
  };
  vt.jumpStage = (stage) => {
    const r = vt.getRefs();
    if (!r || r.kind !== 'mirror') return false;
    const c = r.sceneRef.current; const f = r.flowRef.current;
    f.stage = stage;
    f.overlay = 'transition';
    f.pausedFrom = 'transition';
    c.transitionFrames = 1;
    return true;
  };
  vt.setHidden = (hidden) => {
    try {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') });
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
    } catch { /* noop */ }
    document.dispatchEvent(new Event('visibilitychange'));
  };
  vt.key = (type, code, opts = {}) => {
    const key = opts.key ?? (code === 'Space' ? ' ' : code === 'Enter' ? 'Enter' : code);
    window.dispatchEvent(new KeyboardEvent(type, { code, key, repeat: Boolean(opts.repeat), cancelable: true, bubbles: true }));
  };
  vt.press = (code, opts = {}) => { vt.key('keydown', code, opts); vt.key('keyup', code, opts); };

  // ── 가상 AudioContext — 발사음 노이즈 버스트(start(when, offset, duration) 3인자) 시각 관측 ──
  const origFetch = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const url = typeof input === 'string' ? input : (input && input.url) || String(input);
    const m = /\/audio\/([a-z]+)\.mp3/.exec(url);
    if (!m) return origFetch(input, init);
    const rec = { track: m[1], url, at: Math.round(vt.vt), aborted: false, completed: false };
    vt.fetchLog.push(rec);
    return new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true; rec.completed = true;
        const buffer = new ArrayBuffer(2048);
        resolve({ ok: true, status: 200, arrayBuffer: async () => buffer });
      }, 0);
      const signal = init && init.signal;
      const abort = () => { if (settled) return; settled = true; rec.aborted = true; clearTimeout(timer); const err = new Error('The operation was aborted.'); err.name = 'AbortError'; reject(err); };
      if (signal) { if (signal.aborted) abort(); else signal.addEventListener('abort', abort, { once: true }); }
    });
  };
  function makeGainParam() { return { value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime() {} }; }
  function fakeNode(kind) {
    return { kind, type: '', Q: { value: 0 }, frequency: makeGainParam(), playbackRate: { value: 1 }, gain: makeGainParam(), connect() {}, disconnect() {}, start() {}, stop() {}, onended: null };
  }
  class FakeAudioContext {
    constructor() {
      vt.audio.contexts += 1;
      this.state = 'running'; this.sampleRate = 44100; this.destination = { kind: 'destination' };
    }
    get currentTime() { return vt.vt / 1000; }
    resume() { return Promise.resolve(); }
    close() { return Promise.resolve(); }
    createGain() { const n = fakeNode('gain'); n.gain = makeGainParam(); return n; }
    createBiquadFilter() { const n = fakeNode('filter'); n.frequency = makeGainParam(); n.Q = { value: 0 }; return n; }
    createDynamicsCompressor() { const n = fakeNode('compressor'); for (const k of ['threshold', 'knee', 'ratio', 'attack', 'release']) n[k] = makeGainParam(); n.reduction = 0; return n; }
    createBufferSource() {
      vt.audio.sources += 1;
      const n = fakeNode('source');
      n.buffer = null; n.loop = false;
      n.start = (...args) => {
        n.started = true;
        if (n.buffer && n.buffer.__track) {
          vt.audio.bgmStarts.push({ track: n.buffer.__track, at: Math.round(vt.vt) });
        } else if (args.length >= 3) {
          vt.audio.noiseStarts.push({ at: Math.round(vt.vt), whenMs: +(args[0] * 1000).toFixed(2), duration: args[2] });
        }
      };
      n.stop = () => { n.stopped = true; };
      return n;
    }
    createOscillator() {
      vt.audio.oscillators += 1;
      const n = fakeNode('osc');
      n.frequency = makeGainParam();
      n.start = () => { n.started = true; };
      return n;
    }
    createBuffer(channels, length, sampleRate) {
      return { duration: length / sampleRate, sampleRate, numberOfChannels: channels, length, getChannelData: () => new Float32Array(length) };
    }
    decodeAudioData(ab) {
      const track = ab && ab.__track ? ab.__track : null;
      return Promise.resolve({ __track: track, duration: 60, sampleRate: 44100, numberOfChannels: 2, length: 44100 * 60 });
    }
  }
  window.AudioContext = FakeAudioContext;
  window.webkitAudioContext = FakeAudioContext;
}

const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const BOSS = {
  chrono: { name: '크로노', label: '시계탑의 관리자', chunk: 'BossBattle' },
  gearknight: { name: '기어 나이트', label: '기계 탑의 수호자', chunk: 'GearKnightBattle' },
  void: { name: '보이드', label: '공허의 지배자', chunk: 'VoidBattle' },
  mirror: { name: '미러', label: '거울의 수호자', chunk: 'MirrorBattle' },
};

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
  await page.goto(SITE_URL, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /보스 변경/ }).waitFor({ timeout: 15000 });
  await sleep(40);
}
async function selectBoss(page, bossId) {
  await page.getByRole('button', { name: /보스 변경/ }).click();
  const card = page.locator('button', { hasText: BOSS[bossId].name }).first();
  await card.scrollIntoViewIfNeeded();
  await card.click();
  await sleep(40);
}
async function selectDifficulty(page, label) {
  const btn = page.locator('button', { hasText: label }).filter({ has: page.locator('span') }).first();
  await btn.click();
  await sleep(40);
}
async function enterBattle(page, bossId, diffLabel) {
  await openTitle(page);
  await selectBoss(page, bossId);
  await selectDifficulty(page, diffLabel);
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 12000 });
  await sleep(30);
  await page.getByRole('button', { name: '전투 시작' }).click();
  await sleep(40);
  await page.evaluate(async () => { window.__vt.resetRefs(); await window.__vt.settle(2); window.__vt.pump(1); window.__vt.resetRefs(); });
}
async function jumpToStage(page, stage) {
  const ok = await page.evaluate((s) => {
    const vt = window.__vt;
    const done = vt.jumpStage(s);
    if (!done) return false;
    vt.pump(1); // transition 1→0 → openAttackWindow
    vt.resetRefs();
    return true;
  }, stage);
  if (!ok) throw new Error(`jumpStage ${stage} 실패 (미러 ref 미발견)`);
  await page.evaluate(() => window.__vt.pump(1)); // clock 1
  return page.evaluate(() => window.__vt.mirrorInit());
}

/** 예상 이벤트(단위·활성 시작 프레임 그룹) 목록을 프로그램 JSON에서 만든다. */
function expectedEvents(program) {
  const events = [];
  for (const unit of program.units) {
    const starts = new Map();
    unit.activations.forEach((a, i) => { if (!starts.has(a.start)) starts.set(a.start, i); });
    for (const [start, primary] of starts) events.push({ uid: unit.uid, id: unit.id, entity: unit.entity, start, key: unit.uid * 10 + primary });
  }
  return events;
}

/** 프레임 기록을 예상 이벤트와 대조한다. */
function analyzeFrames(program, frames, initFired) {
  const expected = expectedEvents(program);
  const calls = [];
  const allAdded = [];
  for (const fr of frames) {
    for (const key of fr.added) {
      calls.push({ key, clock: fr.clock });
      allAdded.push({ key, clock: fr.clock });
    }
  }
  // initFired(점프 직후 clock 1 프레임 포함)는 frames 이전에 추가된 것 — 호출로 합산
  const callByKey = new Map();
  for (const c of calls) {
    const arr = callByKey.get(c.key) ?? [];
    arr.push(c.clock);
    callByKey.set(c.key, arr);
  }
  const per = { expected: expected.length, onTime: 0, delayed: 0, missed: 0, afterEnd: 0, duplicates: 0, extraKeys: 0 };
  const expectedKeys = new Set(expected.map((e) => e.key));
  for (const e of expected) {
    const arr = callByKey.get(e.key) ?? [];
    if (arr.length === 0) { per.missed += 1; continue; }
    if (arr.length > 1) per.duplicates += arr.length - 1;
    const first = Math.min(...arr);
    const lag = first - e.start;
    if (lag === 0) per.onTime += 1;
    else {
      per.delayed += 1;
      if (first >= e.start + 60) per.afterEnd += 1;
    }
  }
  for (const k of callByKey.keys()) if (!expectedKeys.has(k)) per.extraKeys += 1;
  return { per, calls: allAdded, expectedCount: expected.length, initFiredCount: initFired?.length ?? 0 };
}

const results = { generatedAt: new Date().toISOString(), p1: {}, cross: {} };

// ═══════════════════════════════════════════════════════════════════════════
// P1 — 실제 컴포넌트 미러 발사음 이벤트
// ═══════════════════════════════════════════════════════════════════════════
if (want('p1')) {
  // 1) G1 보통 2단계 — 전체 창, 히트스톱, 일시정지/복귀, 재도전 초기화
  {
    const { context, page, errors, dbRequests } = await newPage();
    await enterBattle(page, 'mirror', '보통');
    const init = await jumpToStage(page, 2);
    // clock 1 프레임에서 추가된 fired도 기록
    const initFired = init.fired.slice();
    const frames = [];
    let stage2Done = false;
    for (let i = 0; i < 700; i += 1) {
      const fr = await page.evaluate(() => window.__vt.mirrorFrame(true));
      frames.push(fr);
      if (fr.overlay !== 'bossTurn') { stage2Done = true; break; }
    }
    const analysis = analyzeFrames(init.program, frames, initFired);
    // init.fired (clock1) 이벤트도 expected와 대조하기 쉽게: 보통 G1 2단계 시작은 36 이후이므로 init.fired는 0이어야 한다.
    const noiseAt = await page.evaluate(() => window.__vt.audio.noiseStarts.slice());
    const frameTimes = frames.map((f) => f);
    void frameTimes;
    const fireFrames = new Set(analysis.calls.map((c) => c.clock));
    results.p1.g1NormalStage2 = {
      programWindow: init.program.window,
      stage2Done,
      initFiredCount: initFired.length,
      totalFrames: frames.length,
      analysis: analysis.per,
      g1Expected: analysis.expectedCount,
      callCount: analysis.calls.length,
      callsSample: analysis.calls.slice(0, 12),
      audio: { noiseStarts: noiseAt.length, noiseFrames: [...new Set(noiseAt.map((n) => Math.round((n.at - 1000) / (1000 / 60))))].slice(0, 20), contexts: await page.evaluate(() => window.__vt.audio.contexts) },
      noiseStartsAtDistinctCallTimes: noiseAt.length >= analysis.calls.length,
      fireFrames: fireFrames.size,
      errors: errors.slice(0, 3),
      dbRequests: dbRequests.length,
    };
    await context.close();
  }

  // 2) G1 보통 2단계 — 일시정지/복귀(clock 40에서 숨김 → 20프레임 정지 → 복귀)
  {
    const { context, page, errors, dbRequests } = await newPage();
    await enterBattle(page, 'mirror', '보통');
    const init = await jumpToStage(page, 2);
    const frames = [];
    let pausedClock = null;
    let pausedFiredSize = null;
    for (let i = 0; i < 700; i += 1) {
      const fr = await page.evaluate(() => window.__vt.mirrorFrame(true));
      frames.push(fr);
      if (fr.clock === 40 && fr.overlay === 'bossTurn') {
        // 탭 숨김 → 일시정지
        await page.evaluate(() => window.__vt.setHidden(true));
        const snapPaused = await page.evaluate(() => { const r = window.__vt.getRefs(); return { overlay: r.flowRef.current.overlay, clock: r.sceneRef.current.clock, fired: r.sceneRef.current.fired.size }; });
        for (let p = 0; p < 20; p += 1) await page.evaluate(() => window.__vt.mirrorFrame(true));
        const snapAfterPause = await page.evaluate(() => { const r = window.__vt.getRefs(); return { overlay: r.flowRef.current.overlay, clock: r.sceneRef.current.clock, fired: r.sceneRef.current.fired.size }; });
        pausedClock = { before: snapPaused, after: snapAfterPause };
        await page.evaluate(() => window.__vt.setHidden(false));
        // 실제 복귀 경로: 화면의 「계속하기」 버튼 클릭
        await page.getByRole('button', { name: '계속하기' }).click();
        const snapResumed = await page.evaluate(() => { const r = window.__vt.getRefs(); return { overlay: r.flowRef.current.overlay, clock: r.sceneRef.current.clock, fired: r.sceneRef.current.fired.size }; });
        pausedFiredSize = snapResumed;
        const resumedFrame = await page.evaluate(() => window.__vt.mirrorFrame(true));
        frames.push(resumedFrame);
      }
      if (fr.overlay !== 'bossTurn' && fr.clock >= init.program.window) break;
    }
    const analysis = analyzeFrames(init.program, frames, init.fired);
    results.p1.g1PauseResume = {
      pausedClock, pausedFiredSize,
      analysis: analysis.per, calls: analysis.calls.slice(0, 12),
      errors: errors.slice(0, 3), dbRequests: dbRequests.length,
      pauseVerified: pausedClock !== null && pausedClock.before.clock === 40 && pausedClock.after.clock === 40 && pausedClock.after.overlay === 'paused' && pausedClock.after.fired === pausedClock.before.fired
        && pausedFiredSize && pausedFiredSize.overlay === 'bossTurn' && pausedFiredSize.clock === 40 && pausedFiredSize.fired === pausedClock.before.fired,
    };
    await context.close();
  }

  // 3) G1 보통 2단계 — 히트스톱(clock 45에서 6프레임 정지)
  {
    const { context, page, errors } = await newPage();
    await enterBattle(page, 'mirror', '보통');
    const init = await jumpToStage(page, 2);
    const frames = [];
    let hitstop = null;
    for (let i = 0; i < 700; i += 1) {
      if (hitstop === null) {
        const cur = await page.evaluate(() => { const r = window.__vt.getRefs(); return { clock: r.sceneRef.current.clock, overlay: r.flowRef.current.overlay }; });
        if (cur.clock === 45 && cur.overlay === 'bossTurn') {
          await page.evaluate(() => { const r = window.__vt.getRefs(); r.sceneRef.current.fx.freeze = 6; });
          const before = cur.clock;
          const during = [];
          for (let k = 0; k < 3; k += 1) {
            const fr = await page.evaluate(() => window.__vt.mirrorFrame(true));
            during.push({ clock: fr.clock, freeze: fr.freeze, added: fr.added.length });
          }
          hitstop = { before, during };
        }
      }
      const fr = await page.evaluate(() => window.__vt.mirrorFrame(true));
      frames.push(fr);
      if (fr.overlay !== 'bossTurn') break;
    }
    const analysis = analyzeFrames(init.program, frames, init.fired);
    results.p1.g1Hitstop = {
      hitstop, analysis: analysis.per,
      hitstopClockFrozen: hitstop !== null && hitstop.during.every((d) => d.clock === hitstop.before) && hitstop.during.every((d) => d.added === 0),
      errors: errors.slice(0, 3),
    };
    await context.close();
  }

  // 4) C1(1단계)·V1(3단계)·M1(어려움 4단계) + 재도전 fired 초기화
  {
    const { context, page, errors, dbRequests } = await newPage();
    await enterBattle(page, 'mirror', '보통');
    // C1 1단계
    const initC1 = await jumpToStage(page, 1);
    const framesC1 = [];
    for (let i = 0; i < 900; i += 1) {
      const fr = await page.evaluate(() => window.__vt.mirrorFrame(true));
      framesC1.push(fr);
      if (fr.overlay !== 'bossTurn') break;
    }
    const analysisC1 = analyzeFrames(initC1.program, framesC1, initC1.fired);
    // V1 3단계
    const initV1 = await jumpToStage(page, 3);
    const framesV1 = [];
    for (let i = 0; i < 900; i += 1) {
      const fr = await page.evaluate(() => window.__vt.mirrorFrame(true));
      framesV1.push(fr);
      if (fr.overlay !== 'bossTurn') break;
    }
    const analysisV1 = analyzeFrames(initV1.program, framesV1, initV1.fired);
    const v1Keys = [...new Set(framesV1.flatMap((f) => f.added))];
    const v1Units = initV1.program.units.filter((u) => u.id === 'V1');
    const v1DoubleAtStart = v1Units.filter((u) => framesV1.filter((f) => f.clock === u.activations[0].start && f.added.includes(u.uid * 10)).length !== 1).length;
    // M1 어려움 4단계
    const initM1 = await jumpToStage(page, 4);
    const framesM1 = [];
    for (let i = 0; i < 1200; i += 1) {
      const fr = await page.evaluate(() => window.__vt.mirrorFrame(true));
      framesM1.push(fr);
      if (fr.overlay !== 'bossTurn') break;
    }
    const analysisM1 = analyzeFrames(initM1.program, framesM1, initM1.fired);
    const m1Units = initM1.program.units.filter((u) => u.id === 'M1');
    const m1ActivationStarts = m1Units.reduce((s, u) => s + u.activations.length, 0);

    // 재도전(fired 초기화): 현재 playerTurn/other → defeat로 만들고 Enter → resetGame → 다시 2단계 점프
    await page.evaluate(() => {
      const r = window.__vt.getRefs();
      r.flowRef.current.overlay = 'defeat';
      r.flowRef.current.hp = 0;
    });
    await page.evaluate(() => { window.__vt.press('Enter'); window.__vt.pump(1); window.__vt.resetRefs(); });
    const initRetry = await jumpToStage(page, 2);
    const framesRetry = [];
    for (let i = 0; i < 700; i += 1) {
      const fr = await page.evaluate(() => window.__vt.mirrorFrame(true));
      framesRetry.push(fr);
      if (fr.overlay !== 'bossTurn') break;
    }
    const analysisRetry = analyzeFrames(initRetry.program, framesRetry, initRetry.fired);
    results.p1.patternsAndRetry = {
      c1: { units: initC1.program.units.filter((u) => u.id === 'C1').length, window: initC1.program.window, analysis: analysisC1.per, noiseCalls: analysisC1.calls.length },
      v1: { units: v1Units.length, activations: v1Units.reduce((s, u) => s + u.activations.length, 0), window: initV1.program.window, analysis: analysisV1.per, distinctKeys: v1Keys.length, doubleOrMissingAtStartUnits: v1DoubleAtStart, v1Index1KeyFired: v1Keys.some((k) => k % 10 === 1 && v1Units.some((u) => u.uid * 10 + 1 === k)) },
      m1: { units: m1Units.length, activations: m1ActivationStarts, window: initM1.program.window, analysis: analysisM1.per, multiStageUnits: m1Units.filter((u) => u.activations.length === 2).length },
      retryReset: { analysis: analysisRetry.per, calls: analysisRetry.calls.length },
      errors: errors.slice(0, 3), dbRequests: dbRequests.length,
    };
    await context.close();
  }

  // 5) M1 어려움 4단계(2차 활성 포함) — 1차·2차 시작 각 1회
  {
    const { context, page, errors, dbRequests } = await newPage();
    await enterBattle(page, 'mirror', '어려움');
    const init = await jumpToStage(page, 4);
    const frames = [];
    for (let i = 0; i < 1200; i += 1) {
      const fr = await page.evaluate(() => window.__vt.mirrorFrame(true));
      frames.push(fr);
      if (fr.overlay !== 'bossTurn') break;
    }
    const analysis = analyzeFrames(init.program, frames, init.fired);
    const m1Units = init.program.units.filter((u) => u.id === 'M1');
    results.p1.m1HardStage4 = {
      difficulty: init.difficulty,
      window: init.program.window,
      m1Units: m1Units.length,
      m1Activations: m1Units.reduce((s, u) => s + u.activations.length, 0),
      m1MultiStageUnits: m1Units.filter((u) => u.activations.length === 2).length,
      m1Starts: m1Units.slice(0, 2).map((u) => u.activations.map((a) => a.start)),
      analysis: analysis.per,
      errors: errors.slice(0, 3), dbRequests: dbRequests.length,
    };
    await context.close();
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// Cross — 4보스 교차 진입·전투·타이틀 복귀
// ═══════════════════════════════════════════════════════════════════════════
if (want('cross')) {
  const order = ['chrono', 'gearknight', 'void', 'mirror'];
  const report = [];
  for (const boss of order) {
    const { context, page, errors, dbRequests } = await newPage();
    const t0 = Date.now();
    await enterBattle(page, boss, '보통');
    await page.evaluate(async () => {
      const vt = window.__vt;
      for (let i = 0; i < 60; i += 1) {
        const r = vt.getRefs();
        if (r) {
          if (r.kind === 'std') { r.stateRef.current.player.invuln = 90; if (r.stateRef.current.player) r.stateRef.current.player.hp = 5; }
          else { r.sceneRef.current.player.invuln = 90; }
        }
        vt.pump(1);
        if (i % 5 === 0) await vt.yield();
      }
      vt.resetRefs();
    });
    const snap = await page.evaluate(() => {
      const vt = window.__vt;
      const r = vt.getRefs();
      if (!r) return null;
      if (r.kind === 'std') {
        const s = r.stateRef.current;
        return { kind: 'std', overlay: s.overlay, tick: s.tick, hp: s.playerHp ?? s.player?.hp ?? null, canvas: Boolean(document.querySelector('canvas')) };
      }
      const c = r.sceneRef.current; const f = r.flowRef.current;
      return { kind: 'mirror', overlay: f.overlay, tick: c.tick, clock: c.clock, stage: f.stage, fired: c.fired.size, canvas: Boolean(document.querySelector('canvas')) };
    });
    const hasExit = await page.locator('button', { hasText: '타이틀로' }).count();
    if (hasExit > 0) {
      await page.locator('button', { hasText: '타이틀로' }).first().click();
      await sleep(80);
      await page.getByRole('button', { name: /보스 변경/ }).waitFor({ timeout: 8000 });
    }
    const titleBack = await page.getByRole('button', { name: /보스 변경/ }).count();
    const vtErrors = await page.evaluate(() => window.__vt.errors.slice(0, 3));
    report.push({ boss, ms: Date.now() - t0, snap, exitedToTitle: titleBack > 0, errors: errors.slice(0, 3), vtErrors, dbRequests: dbRequests.length });
    await context.close();
  }
  results.cross = { bosses: report, allOk: report.every((r) => r.snap && r.snap.canvas && r.exitedToTitle && r.errors.length === 0 && r.dbRequests === 0) };
}

results.summary = {
  g1NormalStage2: (results.p1.g1NormalStage2?.analysis?.delayed ?? 1) === 0 && (results.p1.g1NormalStage2?.analysis?.missed ?? 1) === 0 && (results.p1.g1NormalStage2?.analysis?.onTime ?? 0) > 0,
  g1PauseResume: (results.p1.g1PauseResume?.analysis?.delayed ?? 1) === 0 && (results.p1.g1PauseResume?.analysis?.missed ?? 1) === 0,
  g1Hitstop: (results.p1.g1Hitstop?.analysis?.delayed ?? 1) === 0 && (results.p1.g1Hitstop?.analysis?.missed ?? 1) === 0,
  patternsAndRetry: (results.p1.patternsAndRetry?.c1?.analysis?.delayed ?? 1) === 0 && (results.p1.patternsAndRetry?.c1?.analysis?.missed ?? 1) === 0 && (results.p1.patternsAndRetry?.v1?.analysis?.delayed ?? 1) === 0 && (results.p1.patternsAndRetry?.v1?.analysis?.missed ?? 1) === 0 && (results.p1.patternsAndRetry?.m1?.analysis?.delayed ?? 1) === 0 && (results.p1.patternsAndRetry?.m1?.analysis?.missed ?? 1) === 0 && (results.p1.patternsAndRetry?.retryReset?.analysis?.delayed ?? 1) === 0,
  m1HardStage4: (results.p1.m1HardStage4?.analysis?.delayed ?? 1) === 0 && (results.p1.m1HardStage4?.analysis?.missed ?? 1) === 0,
};
results.summary.allPass = Object.values(results.summary).every(Boolean);
await writeFile(join(OUT, 'mirror-sfx-live.json'), JSON.stringify(results, null, 2));
console.log(JSON.stringify({ site: SITE, p1: results.p1, summary: results.summary, cross: results.cross.allOk, bosses: results.cross.bosses?.map((b) => ({ boss: b.boss, snapshot: b.snap?.overlay, exited: b.exitedToTitle, errors: b.errors.length, db: b.dbRequests })) }, null, 1));
await browser.close();
