/**
 * CMD-20261225-045 P4 — 실제 브라우저 장시간 계측 비회귀 (기어 나이트 우선 · 실제 rAF · 약 235초).
 *
 * 세 가지 계측 방식을 같은 조건에서 독립 실행한다.
 *   legacy037 : CMD-037 기존 전체 계측 (__lr.frames 타임스탬프 배열 30,000 상한 · instanceRef 강한 참조)
 *   bounded   : 후보 A — 온라인 누적 통계 + 고정 크기 링 버퍼(3,600) + 고정 히스토그램(1,101칸) + WeakRef 인스턴스 추적
 *   minimal042: CMD-042 최소 계측(__min, 래퍼 없음, 표본 시 스칼라 읽기만)
 *
 * 공통: 1280×800 · headless Chromium · 무한모드(impossible) · 무피격 강제(invuln=90, 하네스만) · 고정 시드 mulberry32(42)
 *       · 표본마다 CDP collectGarbage 전/후 perf·cdp heap · 셸 1회 상한 300초 유지(세션 235초 + 종료·수거 확인 < 300초)
 *       · 운영 DB 금지(/rest/v1/** 차단·기록) · 제품 코드 변경 0.
 *
 * 실행:
 *   PATH=/workspace/tools/node20/bin:$PATH PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/longRunQaInstrumentationCmd045Session.mjs --mode bounded --rep 1 --seconds 235 \
 *        --out docs/data/long-run-qa-instrumentation-cmd045/p4/bounded/rep1.json
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { extname, join, normalize, resolve } from 'node:path';
import { installFrameStats, referenceStatsFromIntervals } from './longRunQaInstrumentationCmd045Stats.mjs';

function parseArgs(argv) {
  const a = {};
  for (let i = 2; i < argv.length; i += 1) {
    const k = argv[i];
    if (!k.startsWith('--')) continue;
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) a[k.slice(2)] = true;
    else { a[k.slice(2)] = next; i += 1; }
  }
  return a;
}
const args = parseArgs(process.argv);
const MODE = String(args.mode ?? 'bounded').toLowerCase();
if (!['legacy037', 'bounded', 'minimal042'].includes(MODE)) throw new Error(`unknown mode ${MODE}`);
const REP = Number(args.rep ?? 1);
const BOSS = args.boss ?? 'gearknight';
const SEED = args.seed === undefined ? 42 : Number(args.seed);
const SECONDS = Number(args.seconds ?? 235);
const SAMPLE_AT = String(args['sample-at'] ?? (SECONDS >= 235 ? '1,30,60,90,120,150,180,210,230,235' : '1,30,60,90,120,150,180,210,230,' + SECONDS))
  .split(',').map(Number).filter((v) => Number.isFinite(v) && v > 0);
// 5060/5061 은 Chromium 이 unsafe port(ERR_UNSAFE_PORT)로 차단하므로 모드 대역을 분리한다.
const PORT = Number(args.port ?? (MODE === 'legacy037' ? 5040 + REP : MODE === 'bounded' ? 5200 + REP : 5240 + REP));
const DIST = resolve(process.env.QA_DIST ?? 'dist');
const OUT = resolve(args.out ?? join('docs', 'data', 'long-run-qa-instrumentation-cmd045', 'p4', MODE, `rep${REP}.json`));
const DO_REENTRY = args.reentry !== 'false' && args.reentry !== false;
mkdirSync(resolve(OUT, '..'), { recursive: true });
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
const BOSS_CARDS = { chrono: '크로노', gearknight: '기어 나이트', void: '보이드', mirror: '미러' };
const LABELS = 'MODE: ENDLESS · RAF: REAL_TIME · SURVIVAL: DAMAGE_SUPPRESSED_QA · CONTINUOUS_SESSION: TRUE · NATURAL_SURVIVAL: FALSE';

const server = await new Promise((res) => {
  const s = createServer((req, resp) => {
    const url = (req.url ?? '/').split('?')[0];
    const u = url.startsWith('/BBS/') ? url.slice('/BBS'.length) : url;
    const rel = normalize(decodeURIComponent(u === '/' || u === '' ? '/index.html' : u)).replace(/^\/+/, '');
    const file = join(DIST, rel);
    try { const d = readFileSync(file); resp.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' }); resp.end(d); }
    catch { if (extname(rel)) { resp.writeHead(404); resp.end('nf'); } else { try { resp.writeHead(200, { 'content-type': MIME['.html'] }); resp.end(readFileSync(join(DIST, 'index.html'))); } catch { resp.writeHead(404); resp.end('nf'); } } }
  });
  s.listen(PORT, '127.0.0.1', () => res(s));
});

// 결정론 시드(mulberry32) — CMD-042 와 같은 seed 42
const SEED_INIT = SEED === 0 ? '' : String.raw`
(() => {
  let s = (${SEED} >>> 0) || 1;
  Math.random = function () {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})();
`;

// 공통 findRefs/snap 스니펫 (세 모드 동일 판정)
const FINDREFS = String.raw`
  const findRefs = () => {
    const canvas = document.querySelector('canvas'); if (!canvas) return null;
    for (const k of Object.keys(canvas).filter((x) => x.startsWith('__reactFiber$'))) {
      let root = canvas[k]; while (root.return) root = root.return;
      const stack = [root]; let stdRef = null; let sceneRef = null; let flowRef = null;
      while (stack.length) {
        const f = stack.pop(); if (!f) continue;
        let hook = f.memoizedState; let idx = 0;
        while (hook && idx < 400) {
          const ms = hook.memoizedState;
          if (ms && typeof ms === 'object' && ms.current && typeof ms.current === 'object') {
            const c = ms.current;
            if (!stdRef && c.player && c.keys instanceof Set && typeof c.tick === 'number' && typeof c.overlay === 'string' && typeof c.counterTimer === 'number' && c.fx) stdRef = ms;
            if (!sceneRef && c.player && c.keys instanceof Set && typeof c.clock === 'number' && c.program && c.fired instanceof Set && c.fx) sceneRef = ms;
            if (!flowRef && typeof c.overlay === 'string' && typeof c.hp === 'number' && typeof c.hits === 'number' && typeof c.stage === 'number' && typeof c.cycle === 'number' && typeof c.pausedFrom === 'string') flowRef = ms;
          }
          hook = hook.next; idx += 1;
        }
        if (f.child) stack.push(f.child); if (f.sibling) stack.push(f.sibling);
      }
      if (stdRef) return { kind: 'std', stateRef: stdRef };
      if (sceneRef) return { kind: 'mirror', sceneRef, flowRef };
    }
    return null;
  };
`;
const SNAPFN = String.raw`
  const snapFn = (r) => {
    if (!r) return null;
    if (r.kind === 'std') {
      const c = r.stateRef.current;
      const boss = c.gk ? 'gearknight' : c.engine ? 'void' : 'chrono';
      const gk = c.gk; const eng = c.engine;
      const units = gk ? (gk.thrown.length + gk.rotors.length + gk.slashes.length + (gk.chainGears ? gk.chainGears.length : 0)) : eng ? (eng.bullets.filter((b) => b.orbit).length) : (c.boss && c.boss.blades ? c.boss.blades.length : 0);
      const bullets = c.bullets ? c.bullets.length : eng ? eng.bullets.length : 0;
      return { kind: 'std', boss, overlay: c.overlay, tick: c.tick, cycle: c.cycle, stageNo: c.stageNo, hp: c.player.hp ?? c.playerHp, keys: c.keys.size, joystick: c.joystick ? Math.hypot(c.joystick.x, c.joystick.y) : 0, bullets, units, particles: c.particles ? c.particles.length : 0, floats: c.floats ? c.floats.length : 0, fxWaves: c.fx && c.fx.waves ? c.fx.waves.length : 0, counterTimer: c.counterTimer, turn: c.turn, bossHits: c.bossHits,
        gkCounts: gk ? { thrown: gk.thrown.length, rotors: gk.rotors.length, slashes: gk.slashes.length, chainGears: gk.chainGears.length } : null };
    }
    const c = r.sceneRef.current; const fl = r.flowRef ? r.flowRef.current : null;
    return { kind: 'mirror', boss: 'mirror', overlay: fl.overlay, tick: c.tick, cycle: fl.cycle, stageNo: fl.stage, hp: fl.hp, hits: fl.hits, keys: c.keys.size, joystick: c.joystick ? Math.hypot(c.joystick.x, c.joystick.y) : 0, bullets: c.program.units.length, units: c.program.units.length, particles: c.floats.length, floats: c.floats.length, fxWaves: 0, counterTimer: c.counterTimer, turn: null, bossHits: fl.hits, clock: c.clock };
  };
`;

// ── A: CMD-037 기존 전체 계측(__lr) ──
const LEGACY_INIT = String.raw`
(() => {
  const lr = {
    frames: [], activeRaf: new Set(), timers: new Set(), listeners: new Map(),
    audio: { contexts: 0, sourcesActive: 0, sourcesCreated: 0, starts: 0 }, canvases: 0,
    errors: [], driverOn: false, presses: 0, sceneKind: null, ticks: [], startedAt: 0,
    qaWeak: null,
  };
  window.__lr = lr;
  const origRAF = window.requestAnimationFrame.bind(window);
  const origCAF = window.cancelAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => {
    const id = origRAF((t) => { lr.activeRaf.delete(id); lr.frames.push(t); if (lr.frames.length > 30000) lr.frames.splice(0, lr.frames.length - 30000); try { cb(t); } catch (e) { lr.errors.push(String(e).slice(0, 200)); } });
    lr.activeRaf.add(id); return id;
  };
  window.cancelAnimationFrame = (id) => { lr.activeRaf.delete(id); return origCAF(id); };
  const oST = window.setTimeout.bind(window); const oCT = window.clearTimeout.bind(window);
  window.setTimeout = (cb, ms, ...rest) => { let id; const w = (...a) => { lr.timers.delete(id); cb(...a); }; id = oST(w, ms, ...rest); lr.timers.add(id); return id; };
  window.clearTimeout = (id) => { lr.timers.delete(id); return oCT(id); };
  const oSI = window.setInterval.bind(window); const oCI = window.clearInterval.bind(window);
  window.setInterval = (cb, ms, ...rest) => { const id = oSI(cb, ms, ...rest); lr.timers.add(id); return id; };
  window.clearInterval = (id) => { lr.timers.delete(id); return oCI(id); };
  const oAdd = window.addEventListener.bind(window); const oRem = window.removeEventListener.bind(window);
  window.addEventListener = (type, fn, opts) => { const l = lr.listeners.get(type) ?? []; l.push(fn); lr.listeners.set(type, l); return oAdd(type, fn, opts); };
  window.removeEventListener = (type, fn, opts) => { const l = lr.listeners.get(type) ?? []; lr.listeners.set(type, l.filter((x) => x !== fn)); return oRem(type, fn, opts); };
  const OrigAC = window.AudioContext || window.webkitAudioContext;
  if (OrigAC) {
    class LrAC extends OrigAC {
      constructor(...a) { super(...a); lr.audio.contexts += 1; }
      createBufferSource() {
        const n = super.createBufferSource(); lr.audio.sourcesCreated += 1;
        const st = n.start.bind(n); const sp = n.stop.bind(n); let live = false;
        n.start = (...x) => { if (!live) { live = true; lr.audio.sourcesActive += 1; lr.audio.starts += 1; } const r = st(...x); return r; };
        n.stop = (...x) => { if (live) { live = false; lr.audio.sourcesActive -= 1; } return sp(...x); };
        return n;
      }
    }
    window.AudioContext = LrAC; window.webkitAudioContext = LrAC;
  }
  const oCreate = document.createElement.bind(document);
  document.createElement = function (tag, ...rest) { if (String(tag).toLowerCase() === 'canvas') lr.canvases += 1; return oCreate(tag, ...rest); };
` + FINDREFS + SNAPFN + String.raw`
  lr.findRefs = findRefs;
  lr.snap = () => snapFn(findRefs());
  lr.mem = () => (performance.memory ? { used: performance.memory.usedJSHeapSize, total: performance.memory.totalJSHeapSize } : null);
  // CMD-037 windowStats 와 동일 계약(최근 windowMs; frames 배열 전체를 필터)
  lr.windowStats = (windowMs) => {
    const now = performance.now(); const arr = lr.frames.filter((t) => t >= now - windowMs);
    const iv = []; for (let i = 1; i < arr.length; i += 1) iv.push(arr[i] - arr[i - 1]);
    iv.sort((a, b) => a - b);
    const q = (p) => (iv.length ? iv[Math.min(iv.length - 1, Math.floor(iv.length * p))] : null);
    return { frames: arr.length, fps: +(arr.length / (windowMs / 1000)).toFixed(1), p50: q(0.5) !== null ? +q(0.5).toFixed(1) : null, p95: q(0.95) !== null ? +q(0.95).toFixed(1) : null, p99: q(0.99) !== null ? +q(0.99).toFixed(1) : null, max: iv.length ? +iv[iv.length - 1].toFixed(1) : null, over33: iv.filter((v) => v > 33.4).length, over50: iv.filter((v) => v > 50).length, over100: iv.filter((v) => v > 100).length };
  };
  lr.resource = () => ({ activeRaf: lr.activeRaf.size, timers: lr.timers.size, windowListeners: (() => { let n = 0; for (const l of lr.listeners.values()) n += l.length; return n; })(), audioContexts: lr.audio.contexts, audioSourcesActive: lr.audio.sourcesActive, audioStarts: lr.audio.starts, canvasesCreated: lr.canvases, connectedCanvases: document.querySelectorAll('canvas').length, domNodes: document.querySelectorAll('*').length, mem: lr.mem(), errors: lr.errors.length });
  lr.instanceFramesLen = () => lr.frames.length;
  lr.sameInstance = () => { const r = findRefs(); if (!r || !lr.instanceRef) return null; return (r.kind === 'std' ? r.stateRef : r.sceneRef) === lr.instanceRef; };
  lr.qaCaptureWeak = () => { const r = findRefs(); if (!r) return false; const hook = r.kind === 'std' ? r.stateRef : r.sceneRef; lr.qaWeak = new WeakRef(hook.current); return true; };
  lr.qaWeakAlive = () => (lr.qaWeak ? lr.qaWeak.deref() !== undefined : null);
  lr.clearHarnessData = () => { lr.instanceRef = null; lr.frames = []; lr.ticks = []; };
  lr.harnessRetains = () => {
    const r = findRefs(); if (!r) return { checked: false, retains: null };
    const hook = r.kind === 'std' ? r.stateRef : r.sceneRef; const state = hook.current;
    const seen = new Set();
    const walk = (o, d, path) => {
      if (!o || typeof o !== 'object' || d < 0 || seen.has(o) || typeof o === 'function') return null;
      seen.add(o);
      if (o === hook) return path + '===hook';
      if (o === state) return path + '===state';
      if (o instanceof Set) { let i = 0; for (const v of o) { const m = walk(v, d - 1, path + '#' + (i += 1)); if (m) return m; } return null; }
      if (o instanceof Map) { for (const [k, v] of o) { const mk = walk(k, d - 1, path + '.k'); if (mk) return mk; const mv = walk(v, d - 1, path + '.' + String(k)); if (mv) return mv; } return null; }
      if (ArrayBuffer.isView(o)) return null;
      for (const k of Object.keys(o)) { const m = walk(o[k], d - 1, path + '.' + k); if (m) return m; }
      return null;
    };
    const hit = walk(lr, 4, '__lr');
    return { checked: true, retains: hit !== null, path: hit };
  };
  lr.start = (opts) => {
    lr.startedAt = performance.now(); lr.driverOn = true; lr.opts = opts; lr.ticks = []; lr.instanceRef = null; lr.framesAtStart = lr.frames.length;
    let lastTick = null; let lastTickAt = performance.now();
    const step = () => {
      if (!lr.driverOn) return;
      try {
        const r = findRefs();
        if (r) {
          if (!lr.instanceRef) lr.instanceRef = r.kind === 'std' ? r.stateRef : r.sceneRef;
          lr.sceneKind = r.kind;
          if (r.kind === 'std') {
            const c = r.stateRef.current;
            if (opts.invulnForce) c.player.invuln = 90;
            if (c.overlay === 'intro') { const b = [...document.querySelectorAll('button')].find((x) => /전투 시작/.test(x.textContent || '')); if (b) b.click(); }
            if (typeof c.tick === 'number') { const now = performance.now(); if (lastTick !== null && now - lastTickAt >= 1000) { lr.ticks.push((c.tick - lastTick) / ((now - lastTickAt) / 1000)); lastTick = c.tick; lastTickAt = now; } else if (lastTick === null) { lastTick = c.tick; lastTickAt = now; } }
          } else {
            const c = r.sceneRef.current; const fl = r.flowRef.current;
            if (opts.invulnForce) c.player.invuln = 90;
            if (fl.overlay === 'intro') { const b = [...document.querySelectorAll('button')].find((x) => /전투 시작/.test(x.textContent || '')); if (b) b.click(); }
            if (typeof c.tick === 'number') { const now = performance.now(); if (lastTick !== null && now - lastTickAt >= 1000) { lr.ticks.push((c.tick - lastTick) / ((now - lastTickAt) / 1000)); lastTick = c.tick; lastTickAt = now; } else if (lastTick === null) { lastTick = c.tick; lastTickAt = now; } }
          }
        }
      } catch (e) { lr.errors.push(String(e).slice(0, 200)); }
      origRAF(step);
    };
    origRAF(step);
  };
  lr.stopDriver = () => { lr.driverOn = false; };
})();
`;

// ── B: 후보 A — 온라인 누적 통계 + 링 버퍼(3,600) + 히스토그램(1,101) + WeakRef 인스턴스 ──
const BOUNDED_INIT = String.raw`
(() => {
  const installFrameStats = ${installFrameStats.toString()};
  const stats = installFrameStats(window);
  const lrq = {
    stats, activeRaf: new Set(), timers: new Set(), listeners: new Map(),
    audio: { contexts: 0, sourcesActive: 0, sourcesCreated: 0, starts: 0 }, canvases: 0,
    errors: [], driverOn: false, presses: 0, sceneKind: null, ticks: [], startedAt: 0,
    missCount: 0, visListenerAttached: false,
    inst: { wr: null, releasedWR: null, id: 0, kind: null, created: 0, released: 0, seq: 0, ids: new WeakMap(), releaseReasons: [] },
  };
  window.__lrq = lrq;
  const origRAF = window.requestAnimationFrame.bind(window);
  const origCAF = window.cancelAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => {
    const id = origRAF((t) => { lrq.activeRaf.delete(id); stats.onFrame(t); try { cb(t); } catch (e) { if (lrq.errors.length < 50) lrq.errors.push(String(e).slice(0, 200)); } });
    lrq.activeRaf.add(id); return id;
  };
  window.cancelAnimationFrame = (id) => { lrq.activeRaf.delete(id); return origCAF(id); };
  const oST = window.setTimeout.bind(window); const oCT = window.clearTimeout.bind(window);
  window.setTimeout = (cb, ms, ...rest) => { let id; const w = (...a) => { lrq.timers.delete(id); cb(...a); }; id = oST(w, ms, ...rest); lrq.timers.add(id); return id; };
  window.clearTimeout = (id) => { lrq.timers.delete(id); return oCT(id); };
  const oSI = window.setInterval.bind(window); const oCI = window.clearInterval.bind(window);
  window.setInterval = (cb, ms, ...rest) => { const id = oSI(cb, ms, ...rest); lrq.timers.add(id); return id; };
  window.clearInterval = (id) => { lrq.timers.delete(id); return oCI(id); };
  const oAdd = window.addEventListener.bind(window); const oRem = window.removeEventListener.bind(window);
  window.addEventListener = (type, fn, opts) => { const l = lrq.listeners.get(type) ?? []; l.push(fn); lrq.listeners.set(type, l); return oAdd(type, fn, opts); };
  window.removeEventListener = (type, fn, opts) => { const l = lrq.listeners.get(type) ?? []; lrq.listeners.set(type, l.filter((x) => x !== fn)); return oRem(type, fn, opts); };
  const OrigAC = window.AudioContext || window.webkitAudioContext;
  if (OrigAC) {
    class LrAC extends OrigAC {
      constructor(...a) { super(...a); lrq.audio.contexts += 1; }
      createBufferSource() {
        const n = super.createBufferSource(); lrq.audio.sourcesCreated += 1;
        const st = n.start.bind(n); const sp = n.stop.bind(n); let live = false;
        n.start = (...x) => { if (!live) { live = true; lrq.audio.sourcesActive += 1; lrq.audio.starts += 1; } const r = st(...x); return r; };
        n.stop = (...x) => { if (live) { live = false; lrq.audio.sourcesActive -= 1; } return sp(...x); };
        return n;
      }
    }
    window.AudioContext = LrAC; window.webkitAudioContext = LrAC;
  }
  const oCreate = document.createElement.bind(document);
  document.createElement = function (tag, ...rest) { if (String(tag).toLowerCase() === 'canvas') lrq.canvases += 1; return oCreate(tag, ...rest); };
` + FINDREFS + SNAPFN + String.raw`
  lrq.findRefs = findRefs;
  lrq.snap = () => snapFn(findRefs());
  lrq.mem = () => (performance.memory ? { used: performance.memory.usedJSHeapSize, total: performance.memory.totalJSHeapSize } : null);
  lrq.frameStats = () => stats.snapshot();
  lrq.resource = () => ({ activeRaf: lrq.activeRaf.size, timers: lrq.timers.size, windowListeners: (() => { let n = 0; for (const l of lrq.listeners.values()) n += l.length; return n; })(), audioContexts: lrq.audio.contexts, audioSourcesActive: lrq.audio.sourcesActive, audioStarts: lrq.audio.starts, canvasesCreated: lrq.canvases, connectedCanvases: document.querySelectorAll('canvas').length, domNodes: document.querySelectorAll('*').length, mem: lrq.mem(), errors: lrq.errors.length });
  lrq.sameInstance = () => { const r = findRefs(); const inst = lrq.inst; if (!r || !inst.wr) return null; const hook = r.kind === 'std' ? r.stateRef : r.sceneRef; return inst.wr.deref() === hook; };
  lrq.instanceInfo = () => { const inst = lrq.inst; const wr = inst.wr; const cur = findRefs(); const hook = cur ? (cur.kind === 'std' ? cur.stateRef : cur.sceneRef) : null; return { hasCurrent: Boolean(wr), id: inst.id, kind: inst.kind, created: inst.created, released: inst.released, seq: inst.seq, sameAsCurrent: wr && hook ? wr.deref() === hook : null, currentAlive: wr ? wr.deref() !== undefined : null, releasedAlive: inst.releasedWR ? inst.releasedWR.deref() !== undefined : null, lastReleaseReason: inst.releaseReasons[inst.releaseReasons.length - 1] ?? null, releaseReasons: inst.releaseReasons.slice() }; };
  lrq.releaseInstance = (reason) => { const inst = lrq.inst; if (!inst.wr) return false; inst.releasedWR = inst.wr; inst.wr = null; inst.released += 1; inst.releaseReasons.push(String(reason)); if (inst.releaseReasons.length > 20) inst.releaseReasons.shift(); return true; };
  lrq.harnessRetains = () => {
    const r = findRefs(); if (!r) return { checked: false, retains: null };
    const hook = r.kind === 'std' ? r.stateRef : r.sceneRef; const state = hook.current;
    const seen = new Set();
    const walk = (o, d, path) => {
      if (!o || typeof o !== 'object' || d < 0 || seen.has(o) || typeof o === 'function') return null;
      seen.add(o);
      if (o === hook) return path + '===hook';
      if (o === state) return path + '===state';
      if (o instanceof Set) { let i = 0; for (const v of o) { const m = walk(v, d - 1, path + '#' + (i += 1)); if (m) return m; } return null; }
      if (o instanceof Map) { for (const [k, v] of o) { const mk = walk(k, d - 1, path + '.k'); if (mk) return mk; const mv = walk(v, d - 1, path + '.' + String(k)); if (mv) return mv; } return null; }
      if (ArrayBuffer.isView(o)) return null;
      for (const k of Object.keys(o)) { const m = walk(o[k], d - 1, path + '.' + k); if (m) return m; }
      return null;
    };
    const hit = walk(lrq, 4, '__lrq');
    return { checked: true, retains: hit !== null, path: hit };
  };
  lrq.start = (opts) => {
    lrq.startedAt = performance.now(); lrq.driverOn = true; lrq.opts = opts; lrq.ticks = []; lrq.missCount = 0;
    lrq.inst.wr = null; lrq.inst.releasedWR = null; lrq.inst.id = 0; lrq.inst.kind = null; lrq.inst.created = 0; lrq.inst.released = 0; lrq.inst.releaseReasons = [];
    stats.reset(); // 세션 재시작 계약: 통계·링·히스토그램·일시정지 이벤트 초기화
    if (!lrq.visListenerAttached && typeof document !== 'undefined') {
      lrq.visListenerAttached = true;
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) stats.pause('visibility');
        else stats.resume();
      });
    }
    let lastTick = null; let lastTickAt = performance.now();
    const step = () => {
      if (!lrq.driverOn) return;
      try {
        const r = findRefs();
        if (!r) {
          lrq.missCount += 1;
          if (lrq.inst.wr && lrq.missCount > 20) lrq.releaseInstance('unmounted-auto');
        } else {
          lrq.missCount = 0;
          const hook = r.kind === 'std' ? r.stateRef : r.sceneRef;
          const inst = lrq.inst;
          if (!inst.wr || inst.wr.deref() !== hook) {
            let id = inst.ids.get(hook); if (!id) { id = ++inst.seq; inst.ids.set(hook, id); }
            inst.wr = new WeakRef(hook); inst.id = id; inst.kind = r.kind; inst.created += 1;
          }
          lrq.sceneKind = r.kind;
          if (r.kind === 'std') {
            const c = r.stateRef.current;
            if (opts.invulnForce) c.player.invuln = 90;
            if (c.overlay === 'intro') { const b = [...document.querySelectorAll('button')].find((x) => /전투 시작/.test(x.textContent || '')); if (b) b.click(); }
            if (typeof c.tick === 'number') { const now = performance.now(); if (lastTick !== null && now - lastTickAt >= 1000) { lrq.ticks.push((c.tick - lastTick) / ((now - lastTickAt) / 1000)); if (lrq.ticks.length > 60) lrq.ticks.shift(); lastTick = c.tick; lastTickAt = now; } else if (lastTick === null) { lastTick = c.tick; lastTickAt = now; } }
          } else {
            const c = r.sceneRef.current; const fl = r.flowRef.current;
            if (opts.invulnForce) c.player.invuln = 90;
            if (fl.overlay === 'intro') { const b = [...document.querySelectorAll('button')].find((x) => /전투 시작/.test(x.textContent || '')); if (b) b.click(); }
            if (typeof c.tick === 'number') { const now = performance.now(); if (lastTick !== null && now - lastTickAt >= 1000) { lrq.ticks.push((c.tick - lastTick) / ((now - lastTickAt) / 1000)); if (lrq.ticks.length > 60) lrq.ticks.shift(); lastTick = c.tick; lastTickAt = now; } else if (lastTick === null) { lastTick = c.tick; lastTickAt = now; } }
          }
        }
      } catch (e) { if (lrq.errors.length < 50) lrq.errors.push(String(e).slice(0, 200)); }
      origRAF(step);
    };
    origRAF(step);
  };
  lrq.stopDriver = () => { lrq.driverOn = false; };
})();
`;

// ── C: CMD-042 최소 계측(__min) ──
const MINIMAL_INIT = String.raw`
(() => {
  const mn = { errors: [], timer: 0, driverOn: false, startedAt: 0, instWR: null, instKind: null, opts: null };
  window.__min = mn;
` + FINDREFS + SNAPFN + String.raw`
  mn.findRefs = findRefs;
  mn.snap = () => snapFn(findRefs());
  mn.mem = () => (performance.memory ? { used: performance.memory.usedJSHeapSize, total: performance.memory.totalJSHeapSize } : null);
  mn.dom = () => ({ domNodes: document.querySelectorAll('*').length, connectedCanvases: document.querySelectorAll('canvas').length });
  mn.markStart = () => { mn.startedAt = performance.now(); };
  mn.sameInstance = () => { const r = findRefs(); if (!r || !mn.instWR) return null; const cur = r.kind === 'std' ? r.stateRef : r.sceneRef; return mn.instWR.deref() === cur; };
  mn.capture = () => { const r = findRefs(); if (!r) return false; const obj = r.kind === 'std' ? r.stateRef : r.sceneRef; mn.instWR = new WeakRef(obj); mn.instKind = r.kind; return true; };
  mn.start = (opts) => {
    mn.opts = opts; mn.driverOn = true; mn.startedAt = performance.now(); mn.capture();
    mn.timer = window.setInterval(() => {
      if (!mn.driverOn) return;
      try {
        const r = findRefs(); if (!r) return;
        if (r.kind === 'std') {
          const c = r.stateRef.current;
          if (opts.invulnForce) c.player.invuln = 90;
          if (c.overlay === 'intro') { const b = [...document.querySelectorAll('button')].find((x) => /전투 시작/.test(x.textContent || '')); if (b) b.click(); }
        } else {
          const c = r.sceneRef.current; const fl = r.flowRef.current;
          if (opts.invulnForce) c.player.invuln = 90;
          if (fl.overlay === 'intro') { const b = [...document.querySelectorAll('button')].find((x) => /전투 시작/.test(x.textContent || '')); if (b) b.click(); }
        }
      } catch (e) { mn.errors.push(String(e).slice(0, 200)); }
    }, 20);
  };
  mn.stop = () => { mn.driverOn = false; if (mn.timer) { window.clearInterval(mn.timer); mn.timer = 0; } mn.instWR = null; };
  mn.elapsed = () => (mn.startedAt ? +((performance.now() - mn.startedAt) / 1000).toFixed(2) : null);
})();
`;

const INIT = MODE === 'legacy037' ? LEGACY_INIT : MODE === 'bounded' ? BOUNDED_INIT : MINIMAL_INIT;
const MODE_LABEL = { legacy037: 'A — CMD-037 기존 전체 계측(__lr, frames 배열 30,000 상한)', bounded: 'B — 후보 A 개선 제한 메모리 계측(온라인 누적 통계 + 링 3,600 + 히스토그램 1,101 + WeakRef)', minimal042: 'C — CMD-042 최소 계측(__min, 래퍼 없음)' }[MODE];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
if (SEED_INIT) await context.addInitScript(SEED_INIT);
await context.addInitScript(INIT);
const page = await context.newPage();
const errors = []; const dbRequests = []; let pageLoads = 0; let mainFrameNavigations = 0;
page.on('load', () => { pageLoads += 1; });
page.on('framenavigated', (f) => { if (f === page.mainFrame()) mainFrameNavigations += 1; });
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
page.on('console', (m) => { if (m.type() === 'error' && !/Supabase environment variables are not configured/.test(m.text())) errors.push(m.text().slice(0, 200)); });
await page.route('**/rest/v1/**', (route) => { dbRequests.push(route.request().method()); return route.abort(); });
const cdp = await context.newCDPSession(page);
await cdp.send('HeapProfiler.enable');

const distAssets = readdirSync(join(DIST, 'assets')).map((f) => { const p = join(DIST, 'assets', f); const b = readFileSync(p); return { file: f, bytes: b.length, sha256: createHash('sha256').update(b).digest('hex') }; });
const indexJs = distAssets.find((a) => /^index-.*\.js$/.test(a.file)) ?? null;
const browserVersion = browser.version();

const report = {
  command: 'CMD-20261225-045 P4 실제 브라우저 계측 비회귀',
  mode: MODE, modeLabel: MODE_LABEL, rep: REP, boss: BOSS, seed: SEED, secondsRequested: SECONDS, sampleAt: SAMPLE_AT,
  labels: LABELS, modeGame: 'ENDLESS', raf: 'REAL_TIME', survival: 'DAMAGE_SUPPRESSED_QA', continuousSession: true, naturalSurvival: false,
  generatedAt: new Date().toISOString(),
  env: { node: process.version, playwright: '1.49.1', browserVersion, headless: true, launchArgs: ['--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'], viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, distIndex: indexJs, worktree: '/workspace/BBS_long_run_qa_instrumentation_cmd045', baseCommit: '21c7c73', liveVersion: 'Beta 6.4.5 44132bb', build: 'Beta 6.4.5 기준 빌드(제품 코드 0줄 변경)' },
  method: '실제 rAF · 1280×800 headless Chromium(SW 래스터) · 무한모드 · 무피격 강제(invuln=90, 하네스만) · 고정 시드 mulberry32(42) · 표본마다 CDP collectGarbage 전/후 perf usedJSHeapSize + Runtime.getHeapUsage · 셸 300초 상한 유지',
  url: `http://127.0.0.1:${PORT}/BBS/`,
  samples: [], legacyFrames: null, postSession: null, summary: null, errors, dbRequests, timing: {},
};
const save = () => writeFileSync(OUT, JSON.stringify(report, null, 2));

async function gotoBattle(boss) {
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await page.getByText('보스 선택').waitFor({ timeout: 10000 });
  await sleep(80);
  await page.locator('button', { hasText: BOSS_CARDS[boss] }).first().click(); await sleep(80);
  await page.locator('button', { hasText: '무한' }).filter({ has: page.locator('span') }).first().click(); await sleep(60);
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 20000 });
  await sleep(80);
  await page.getByRole('button', { name: '전투 시작' }).click();
  await sleep(150);
}
async function returnToTitle() {
  await page.evaluate(() => { const btns = [...document.querySelectorAll('button')].filter((b) => /타이틀로/.test(b.textContent || '') && b.offsetParent !== null); for (const b of btns) b.click(); });
  await sleep(250);
  await page.evaluate(() => { const a = [...document.querySelectorAll('button')].find((b) => (b.textContent || '').includes('기록 없이 나가기') && b.offsetParent !== null); if (a) a.click(); });
  await sleep(1400);
}

async function measureOnce() {
  const prePerf = await page.evaluate(() => (performance.memory ? performance.memory.usedJSHeapSize : null));
  let preCdp = null; try { preCdp = await cdp.send('Runtime.getHeapUsage'); } catch { /* noop */ }
  try { await cdp.send('HeapProfiler.collectGarbage'); } catch { /* noop */ }
  const postPerf = await page.evaluate(() => (performance.memory ? performance.memory.usedJSHeapSize : null));
  let postCdp = null; try { postCdp = await cdp.send('Runtime.getHeapUsage'); } catch { /* noop */ }
  return {
    heapBeforeGcBytes: prePerf, heapAfterGcBytes: postPerf,
    cdpBefore: preCdp ? { usedSize: preCdp.usedSize, totalSize: preCdp.totalSize, embedderHeapUsedSize: preCdp.embedderHeapUsedSize, backingStorageSize: preCdp.backingStorageSize } : null,
    cdpAfter: postCdp ? { usedSize: postCdp.usedSize, totalSize: postCdp.totalSize, embedderHeapUsedSize: postCdp.embedderHeapUsedSize, backingStorageSize: postCdp.backingStorageSize } : null,
  };
}

const t0 = Date.now();
await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'domcontentloaded' });
await page.getByRole('button', { name: /보스 변경/ }).waitFor({ timeout: 20000 });
await sleep(250);
report.timing.titleReadyAtMs = Date.now() - t0;
report.titleBefore = await measureOnce();

await gotoBattle(BOSS);
if (MODE === 'legacy037') await page.evaluate(() => window.__lr.start({ invulnForce: true }));
else if (MODE === 'bounded') await page.evaluate(() => window.__lrq.start({ invulnForce: true }));
else await page.evaluate(() => window.__min.start({ invulnForce: true }));
report.timing.setupAtMs = Date.now() - t0;
console.log(`[${MODE} r${REP}] started ${BOSS} ${SECONDS}s (seed ${SEED})`);
const startWall = Date.now();

const extraFor = async () => page.evaluate(() => {
  if (window.__lr) {
    const lr = window.__lr; const ws = lr.windowStats(10000); const res = lr.resource();
    const stepsPerSec = lr.ticks.length ? +(lr.ticks.slice(-10).reduce((a, b) => a + b, 0) / Math.min(10, lr.ticks.length)).toFixed(1) : null;
    return { harness: 'legacy037', elapsedSec: +((performance.now() - lr.startedAt) / 1000).toFixed(2), navEntries: performance.getEntriesByType('navigation').length, sameInstance: lr.sameInstance(), ws, stepsPerSec, resource: res, snap: lr.snap(), lrErrors: lr.errors.length, framesLen: lr.frames.length, framesAtStart: lr.framesAtStart, battleFramesLen: lr.frames.length - lr.framesAtStart, framesBackingBytesEstimate: lr.frames.length * 8, harnessRetains: lr.harnessRetains(), instanceRefPresent: Boolean(lr.instanceRef) };
  }
  if (window.__lrq) {
    const q = window.__lrq; const fs = q.frameStats(); const res = q.resource();
    const stepsPerSec = q.ticks.length ? +(q.ticks.slice(-10).reduce((a, b) => a + b, 0) / Math.min(10, q.ticks.length)).toFixed(1) : null;
    return { harness: 'bounded', elapsedSec: +((performance.now() - q.startedAt) / 1000).toFixed(2), navEntries: performance.getEntriesByType('navigation').length, sameInstance: q.sameInstance(), frameStats: fs, stepsPerSec, resource: res, snap: q.snap(), lrErrors: q.errors.length, instanceInfo: q.instanceInfo(), harnessRetains: q.harnessRetains() };
  }
  const mn = window.__min;
  return { harness: 'minimal042', elapsedSec: mn.elapsed(), navEntries: performance.getEntriesByType('navigation').length, sameInstance: mn.sameInstance(), snap: mn.snap(), dom: mn.dom(), mem: mn.mem(), lrErrors: mn.errors.length };
});

for (const target of SAMPLE_AT) {
  const waitMs = startWall + target * 1000 - Date.now();
  if (waitMs > 0) await sleep(waitMs);
  const m = await measureOnce();
  const extra = await extraFor();
  const s = { atSec: target, wallAt: new Date().toISOString(), ...m, ...extra };
  report.samples.push(s); save();
  const heapMB = (m.heapAfterGcBytes / 1048576).toFixed(2);
  if (MODE === 'bounded') {
    const fs = extra.frameStats;
    const q95 = fs.totalQuantiles.p95;
    const r95 = fs.recent.p95;
    console.log(`[${MODE} r${REP}] t=${s.elapsedSec}s afterGC=${heapMB}MB frames=${fs.frameCount} fps=${fs.fpsTotal} p95≈${q95?.mid}[${q95?.lo},${q95?.hi}] recentP95=${r95} over33=${fs.over33} ring=${fs.ring.count} mem=${fs.memory.totalBytes}B same=${s.sameInstance} raf=${s.resource.activeRaf} timers=${s.resource.timers} listeners=${s.resource.windowListeners} instId=${s.instanceInfo?.id}`);
  } else if (MODE === 'legacy037') {
    console.log(`[${MODE} r${REP}] t=${s.elapsedSec}s afterGC=${heapMB}MB frames=${extra.framesLen} (~${(extra.framesBackingBytesEstimate / 1024).toFixed(1)}KiB) ws.fps=${extra.ws.fps} ws.p95=${extra.ws.p95} ws.over33=${extra.ws.over33} same=${s.sameInstance} raf=${s.resource.activeRaf} timers=${s.resource.timers} listeners=${s.resource.windowListeners}`);
  } else {
    console.log(`[${MODE} r${REP}] t=${s.elapsedSec}s afterGC=${heapMB}MB tick=${extra.snap?.tick} cyc=${extra.snap?.cycle}-${extra.snap?.stageNo} same=${s.sameInstance}`);
  }
}
report.timing.sessionEndAtMs = Date.now() - t0;

// 세션 종료 직후: 하네스 보관 상태·참조 유지 감사
const retentionDuringSession = await page.evaluate(() => {
  if (window.__lr) return window.__lr.harnessRetains();
  if (window.__lrq) return window.__lrq.harnessRetains();
  return { checked: false, retains: null };
});

// 전체 세션 정확 참조: legacy 는 frames 원문을 Node 로 가져와 계산(측정 종료 후 1회), bounded 는 온라인 통계 스냅샷
if (MODE === 'legacy037') {
  const fr = await page.evaluate(() => ({ frames: window.__lr.frames.slice(), framesAtStart: window.__lr.framesAtStart }));
  const frames = fr.frames;
  // 전투 세션 구간만(타이틀 화면 rAF 는 세션 시작 전에 쌓인 것 — start() 시점 framesAtStart 이후만)
  const battle = frames.slice(fr.framesAtStart);
  const intervals = []; for (let i = 1; i < battle.length; i += 1) intervals.push(battle[i] - battle[i - 1]);
  const ref = referenceStatsFromIntervals(intervals);
  const recentIntervals = intervals.slice(-3600);
  const refRecent = referenceStatsFromIntervals(recentIntervals);
  report.legacyFrames = { arrayLengthTotal: frames.length, framesAtStart: fr.framesAtStart, battleFramesLength: battle.length, backingBytesEstimateTotal: frames.length * 8, battleBackingBytesEstimate: battle.length * 8, firstTs: battle[0] ?? null, lastTs: battle[battle.length - 1] ?? null, capContract: 30000, exactFull: ref, exactRecent3600: refRecent };
  save();
} else if (MODE === 'bounded') {
  report.boundedFinalStats = await page.evaluate(() => window.__lrq.frameStats());
  save();
}

// 종료·재도전·타이틀 복귀 시 참조 해제·수거 (P2/P4)
if (DO_REENTRY) {
  const post = { retentionDuringSession, steps: {} };
  if (MODE === 'legacy037') {
    await page.evaluate(() => { window.__lr.qaCaptureWeak(); window.__lr.stopDriver(); });
    await sleep(150);
    post.steps.beforeExit = await page.evaluate(() => ({ instanceRefPresent: Boolean(window.__lr.instanceRef), sameInstance: window.__lr.sameInstance() }));
    await returnToTitle();
    try { await cdp.send('HeapProfiler.collectGarbage'); } catch { /* noop */ }
    await sleep(200);
    try { await cdp.send('HeapProfiler.collectGarbage'); } catch { /* noop */ }
    await sleep(150);
    post.steps.afterTitleBeforeClear = await page.evaluate(() => ({ weakAlive: window.__lr.qaWeakAlive(), instanceRefPresent: Boolean(window.__lr.instanceRef), harnessRetainsBeforeClear: window.__lr.harnessRetains() }));
    await page.evaluate(() => window.__lr.clearHarnessData());
    try { await cdp.send('HeapProfiler.collectGarbage'); } catch { /* noop */ }
    await sleep(200);
    try { await cdp.send('HeapProfiler.collectGarbage'); } catch { /* noop */ }
    await sleep(150);
    post.steps.afterClear = await page.evaluate(() => ({ weakAlive: window.__lr.qaWeakAlive(), instanceRefPresent: Boolean(window.__lr.instanceRef) }));
    // 재입장: 새 인스턴스
    await gotoBattle(BOSS);
    await page.evaluate(() => window.__lr.start({ invulnForce: true }));
    await sleep(2200);
    post.steps.reentry = await page.evaluate(() => ({ tick: window.__lr.snap()?.tick ?? null, sameInstance: window.__lr.sameInstance(), framesLen: window.__lr.frames.length }));
    await page.evaluate(() => window.__lr.stopDriver());
    await sleep(120);
    await returnToTitle();
    try { await cdp.send('HeapProfiler.collectGarbage'); } catch { /* noop */ }
    await sleep(200);
    post.steps.final = await page.evaluate(() => ({ weakAlive: window.__lr.qaWeakAlive(), titleVisible: /Clock Tower/i.test(document.body.innerText), resource: window.__lr.resource() }));
  } else if (MODE === 'bounded') {
    // 드라이버를 계속 돌린 채 타이틀 복귀 → 언마운트 자동 감지(>20 miss)로 참조 해제
    post.steps.beforeExit = await page.evaluate(() => ({ instanceInfo: window.__lrq.instanceInfo(), harnessRetains: window.__lrq.harnessRetains(), frameStatsMemory: window.__lrq.frameStats().memory }));
    await returnToTitle();
    await sleep(1600); // 자동 해제 대기
    await page.evaluate(() => window.__lrq.stopDriver());
    try { await cdp.send('HeapProfiler.collectGarbage'); } catch { /* noop */ }
    await sleep(200);
    try { await cdp.send('HeapProfiler.collectGarbage'); } catch { /* noop */ }
    await sleep(150);
    post.steps.afterTitle = await page.evaluate(() => ({ instanceInfo: window.__lrq.instanceInfo(), harnessRetains: window.__lrq.harnessRetains(), resource: window.__lrq.resource() }));
    // 재입장: 새 인스턴스 id
    await gotoBattle(BOSS);
    await page.evaluate(() => window.__lrq.start({ invulnForce: true }));
    await sleep(2200);
    post.steps.reentry = await page.evaluate(() => ({ tick: window.__lrq.snap()?.tick ?? null, sameInstance: window.__lrq.sameInstance(), instanceInfo: window.__lrq.instanceInfo(), frameStatsFrameCount: window.__lrq.frameStats().frameCount, sessionId: window.__lrq.frameStats().sessionId }));
    await returnToTitle();
    await sleep(1600);
    await page.evaluate(() => window.__lrq.stopDriver());
    try { await cdp.send('HeapProfiler.collectGarbage'); } catch { /* noop */ }
    await sleep(200);
    try { await cdp.send('HeapProfiler.collectGarbage'); } catch { /* noop */ }
    await sleep(150);
    post.steps.final = await page.evaluate(() => ({ instanceInfo: window.__lrq.instanceInfo(), titleVisible: /Clock Tower/i.test(document.body.innerText), resource: window.__lrq.resource(), frameStats: window.__lrq.frameStats() }));
  } else {
    await page.evaluate(() => window.__min.stop());
    await sleep(150);
    await returnToTitle();
    try { await cdp.send('HeapProfiler.collectGarbage'); } catch { /* noop */ }
    await sleep(200);
    post.steps.afterTitle = await page.evaluate(() => ({ titleVisible: /Clock Tower/i.test(document.body.innerText), dom: window.__min.dom() }));
  }
  report.postSession = post;
  report.timing.reentryEndAtMs = Date.now() - t0;
  save();
}

// ── 요약 ──
const samples = report.samples;
const mb = (b) => (b === null || b === undefined ? null : +(b / 1048576).toFixed(3));
const pick = (t) => samples.find((s) => s.atSec === t) ?? null;
const first = samples[0] ?? null;
const last = samples[samples.length - 1] ?? null;
const heapSeries = samples.map((s) => ({ atSec: s.atSec, elapsedSec: s.elapsedSec ?? null, afterGcMB: mb(s.heapAfterGcBytes), beforeGcMB: mb(s.heapBeforeGcBytes), cdpAfterMB: mb(s.cdpAfter?.usedSize), cdpBeforeMB: mb(s.cdpBefore?.usedSize), tick: s.snap?.tick ?? null, cycle: s.snap?.cycle ?? null, stage: s.snap?.stageNo ?? null }));
function slopeKBs(pts) {
  const v = pts.filter((p) => p.afterGcMB !== null && p.elapsedSec !== null);
  if (v.length < 2) return null;
  const n = v.length; const mx = v.reduce((a, p) => a + p.elapsedSec, 0) / n; const my = v.reduce((a, p) => a + p.afterGcMB * 1024, 0) / n;
  let num = 0; let den = 0; for (const p of v) { num += (p.elapsedSec - mx) * (p.afterGcMB * 1024 - my); den += (p.elapsedSec - mx) ** 2; }
  return den ? +(num / den).toFixed(2) : null;
}
const summary = {
  mode: MODE, rep: REP, seed: SEED, boss: BOSS,
  pageLoads, mainFrameNavigations,
  navEntriesAllSamples: [...new Set(samples.map((s) => s.navEntries))],
  sameInstanceAll: samples.some((s) => s.sameInstance === true) ? samples.every((s) => s.sameInstance === true || s.sameInstance === null) : null,
  sampleCount: samples.length,
  actualSessionSeconds: last ? Math.round((report.timing.sessionEndAtMs - report.timing.setupAtMs) / 1000) : null,
  heapAfterGcMB: {
    titleBefore: report.titleBefore ? mb(report.titleBefore.heapAfterGcBytes) : null,
    start: mb(first?.heapAfterGcBytes), t30: mb(pick(30)?.heapAfterGcBytes), t60: mb(pick(60)?.heapAfterGcBytes), t120: mb(pick(120)?.heapAfterGcBytes), t180: mb(pick(180)?.heapAfterGcBytes), t230: mb(pick(230)?.heapAfterGcBytes), end: mb(last?.heapAfterGcBytes),
    growth_60_to_end_MB: pick(60) && last ? +((last.heapAfterGcBytes - pick(60).heapAfterGcBytes) / 1048576).toFixed(3) : null,
    growth_start_to_end_MB: first && last ? +((last.heapAfterGcBytes - first.heapAfterGcBytes) / 1048576).toFixed(3) : null,
    slopeKBps_late_ge60: slopeKBs(heapSeries.filter((p) => p.atSec >= 60)),
    slopeKBps_all: slopeKBs(heapSeries),
  },
  cdpUsedAfterGcMB: { start: mb(first?.cdpAfter?.usedSize), t60: mb(pick(60)?.cdpAfter?.usedSize), end: mb(last?.cdpAfter?.usedSize), growth_60_to_end_MB: pick(60) && last ? +((last.cdpAfter.usedSize - pick(60).cdpAfter.usedSize) / 1048576).toFixed(3) : null },
  series: heapSeries,
  gameProgress: { tickStart: first?.snap?.tick ?? null, tickEnd: last?.snap?.tick ?? null, tickDelta: first?.snap?.tick !== undefined && last?.snap?.tick !== undefined ? last.snap.tick - first.snap.tick : null, cyclesSeen: [...new Set(samples.map((s) => s.snap?.cycle).filter((v) => v !== undefined))], overlayEnd: last?.snap?.overlay ?? null },
  resource: first?.resource && last?.resource ? { first: first.resource, last: last.resource } : (last?.dom ? { first: first?.dom ?? null, last: last.dom } : null),
  stepsPerSecLast: last?.stepsPerSec ?? null,
  consolePageErrors: errors.length, dbRequestCount: dbRequests.length,
  lrErrors: last?.lrErrors ?? null,
  totalProcessMs: Date.now() - t0,
};
if (MODE === 'legacy037') {
  summary.harnessRetained = { kind: 'framesArray', framesLenLast: last?.framesLen ?? null, battleFramesLenFirst: first?.battleFramesLen ?? null, battleFramesLenLast: last?.battleFramesLen ?? null, battleBytesFirst: (first?.battleFramesLen ?? 0) * 8, battleBytesLast: (last?.battleFramesLen ?? 0) * 8, estGrowthBytes: ((last?.battleFramesLen ?? 0) - (first?.battleFramesLen ?? 0)) * 8, wsLast10s: last?.ws ?? null, exactFull: report.legacyFrames?.exactFull ?? null, exactRecent3600: report.legacyFrames?.exactRecent3600 ?? null };
} else if (MODE === 'bounded') {
  const fsLast = last?.frameStats ?? null;
  summary.harnessRetained = { kind: 'fixedRingAndHistogram', memoryTotalBytes: fsLast?.memory.totalBytes ?? null, ringBytes: fsLast?.memory.ringBytes ?? null, histBytes: fsLast?.memory.histBytes ?? null, ringCountLast: fsLast?.ring.count ?? null, estGrowthBytes: 0, frameStatsLast: fsLast };
  summary.instance = { id: last?.instanceInfo?.id ?? null, created: last?.instanceInfo?.created ?? null };
} else {
  summary.harnessRetained = { kind: 'minimalNoWrappers', framesLenLast: null };
}
report.summary = summary;
save();
console.log(`[${MODE} r${REP}] DONE afterGC ${summary.heapAfterGcMB.start}→${summary.heapAfterGcMB.end}MB growth60→end=${summary.heapAfterGcMB.growth_60_to_end_MB}MB total=${(summary.totalProcessMs / 1000).toFixed(1)}s errs=${errors.length}/${summary.lrErrors} db=${dbRequests.length} retained=${JSON.stringify(summary.harnessRetained.kind)} ${summary.harnessRetained.estBytesLast ?? summary.harnessRetained.memoryTotalBytes ?? ''}`);
await browser.close();
server.close();
process.exit(0);
