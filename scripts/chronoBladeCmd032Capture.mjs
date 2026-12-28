/**
 * CMD-20261225-032 — 크로노 검격 위험 범위 시각화 동일 tick 캡처 하네스.
 *
 * 실행 예:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/chronoBladeCmd032Capture.mjs --dir .tmp-test/dist-baseline --label baseline \
 *        --out docs/data/beta-643/release/p0/visual/baseline [--scenarios practice-basic,...]
 *
 * - 실제 env-less 빌드(dist)를 정적 서버로 제공한다.
 * - 가상 rAF 60Hz + 가상 시계(setTimeout/Date.now) + 고정 시드 Math.random으로
 *   기준선·후보를 같은 시드·같은 tick에서 비교한다.
 * - 480×480 전투 캔버스 PNG + RGBA SHA-256 + 상태 스냅샷 + 프레임별 상태 digest.
 * - 모바일 320×568 / 390×844는 실제 화면 스크린숏(view)과 넘침 계측을 함께 저장한다.
 * - 운영 DB 금지: /rest/v1/ 요청 기록·차단.
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir, stat, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { extname, join, normalize, resolve } from 'node:path';

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i += 1) {
    const k = argv[i];
    if (!k.startsWith('--')) continue;
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) args[k.slice(2)] = true;
    else { args[k.slice(2)] = next; i += 1; }
  }
  return args;
}
const args = parseArgs(process.argv);
const DIR = resolve(args.dir ?? 'dist');
const LABEL = args.label ?? 'baseline';
const OUT = resolve(args.out ?? join('docs', 'data', 'beta-643', 'release', 'p0', 'visual', LABEL));
const PORT = Number(process.env.QA_PORT ?? 4731);
const ONLY = args.scenarios ? new Set(args.scenarios.split(',').map((s) => s.trim())) : null;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };

function startServer() {
  const server = createServer(async (req, res) => {
    try {
      let u = (req.url ?? '/').split('?')[0];
      if (u.startsWith('/BBS/')) u = u.slice('/BBS'.length);
      const rel = normalize(decodeURIComponent(u === '/' || u === '' ? '/index.html' : u)).replace(/^\/+/, '');
      const file = join(DIR, rel);
      const st = await stat(file).catch(() => null);
      if (!st || !st.isFile()) { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('nf'); return; }
      const d = await readFile(file);
      res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream', 'content-length': String(d.length), 'cache-control': 'no-store' });
      res.end(d);
    } catch { res.writeHead(500); res.end('err'); }
  });
  return new Promise((r) => server.listen(PORT, '127.0.0.1', () => r(server)));
}

function INIT_SCRIPT() {
  let __a = (window.__seed ?? 0x9e3779b9) >>> 0;
  Math.random = () => {
    __a = (__a + 0x6d2b79f5) >>> 0;
    let t = __a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const nativeSetTimeout = window.setTimeout.bind(window);
  window.__realSetTimeout = nativeSetTimeout;
  const vt = {
    hz: 60, now: 1000, nextId: 1, timerSeq: 1,
    q: new Map(), timers: new Map(), intervals: new Map(),
    errors: [], canvasCreate: 0,
    lastFrame: null, counting: false, frameCalls: 0, frameOps: null,
    hash: { h1: 0x811c9dc5, h2: 0x9e3779b9, chars: 0, frames: 0 },
  };
  window.__vt = vt;
  const nativeCreateElement = document.createElement.bind(document);
  document.createElement = function (tag, ...rest) {
    if (String(tag).toLowerCase() === 'canvas') vt.canvasCreate += 1;
    return nativeCreateElement(tag, ...rest);
  };
  Date.now = () => Math.floor(vt.now);
  window.setTimeout = function (fn, ms, ...a) {
    const id = vt.timerSeq++;
    vt.timers.set(id, { due: vt.now + Math.max(0, Number(ms) || 0), fn, args: a });
    return id;
  };
  window.clearTimeout = function (id) { vt.timers.delete(id); };
  window.setInterval = function (fn, ms, ...a) {
    const id = vt.timerSeq++;
    const every = Math.max(1, Number(ms) || 0);
    vt.intervals.set(id, { every, due: vt.now + every, fn, args: a });
    return id;
  };
  window.clearInterval = function (id) { vt.intervals.delete(id); };
  window.requestAnimationFrame = (cb) => { const id = vt.nextId++; vt.q.set(id, cb); return id; };
  window.cancelAnimationFrame = (id) => vt.q.delete(id);

  const FN_OPS = ['save', 'restore', 'translate', 'rotate', 'scale', 'transform', 'setTransform', 'resetTransform', 'beginPath', 'closePath', 'moveTo', 'lineTo', 'quadraticCurveTo', 'bezierCurveTo', 'arc', 'arcTo', 'ellipse', 'rect', 'roundRect', 'fill', 'stroke', 'fillRect', 'strokeRect', 'clearRect', 'clip', 'fillText', 'strokeText', 'measureText', 'setLineDash', 'createLinearGradient', 'createRadialGradient', 'createConicGradient', 'createPattern', 'getImageData', 'putImageData', 'drawImage'];
  const PROP_OPS = ['fillStyle', 'strokeStyle', 'globalAlpha', 'lineWidth', 'lineCap', 'lineJoin', 'miterLimit', 'shadowBlur', 'shadowColor', 'shadowOffsetX', 'shadowOffsetY', 'font', 'textAlign', 'textBaseline', 'globalCompositeOperation', 'filter', 'lineDashOffset', 'imageSmoothingEnabled'];
  const proto = CanvasRenderingContext2D.prototype;
  for (const name of FN_OPS) {
    const orig = proto[name];
    if (typeof orig !== 'function') continue;
    proto[name] = function (...a) {
      if (vt.counting) { vt.frameCalls += 1; vt.frameOps[name] = (vt.frameOps[name] || 0) + 1; }
      return orig.apply(this, a);
    };
  }
  for (const prop of PROP_OPS) {
    const d = Object.getOwnPropertyDescriptor(proto, prop);
    if (!d || !d.get || !d.set) continue;
    Object.defineProperty(proto, prop, {
      configurable: true, enumerable: d.enumerable, get: d.get,
      set: function (v) {
        if (vt.counting) { vt.frameCalls += 1; vt.frameOps['set:' + prop] = (vt.frameOps['set:' + prop] || 0) + 1; }
        return d.set.call(this, v);
      },
    });
  }

  const classify = (c) => {
    if (!c || typeof c !== 'object') return null;
    if (Array.isArray(c.bullets) && c.boss && c.player && typeof c.tick === 'number' && Array.isArray(c.boss.blades) && 'rampageActive' in c) return { kind: 'chrono' };
    if (c.gk && c.player && Array.isArray(c.particles) && 'enhancedSlash' in c) return { kind: 'gearknight' };
    if (c.engine && c.player && Array.isArray(c.patterns)) return { kind: 'void' };
    if (c.program && typeof c.clock === 'number' && Array.isArray(c.particles) && !c.boss && !c.engine && !c.gk) return { kind: 'mirror' };
    return null;
  };
  const findRaw = () => {
    const canvas = [...document.querySelectorAll('canvas')].find((c) => c.width === 480 && c.height === 480) ?? document.querySelector('canvas');
    if (!canvas) return null;
    const fk = Object.keys(canvas).find((k) => k.startsWith('__reactFiber$'));
    if (!fk) return null;
    let root = canvas[fk];
    while (root.return) root = root.return;
    const stack = [root];
    let guard = 0;
    while (stack.length && guard < 5000) {
      guard += 1;
      const f = stack.pop();
      if (!f) continue;
      let hook = f.memoizedState;
      let hidx = 0;
      while (hook && hidx < 220) {
        const ms = hook.memoizedState;
        if (ms && typeof ms === 'object' && ms.current && typeof ms.current === 'object') {
          const k = classify(ms.current);
          if (k) return { ref: ms.current, kind: k.kind };
        }
        hook = hook.next; hidx += 1;
      }
      if (f.child) stack.push(f.child);
      if (f.sibling) stack.push(f.sibling);
    }
    return null;
  };
  const r3 = (v) => (typeof v === 'number' ? +v.toFixed(3) : v);
  const r2 = (v) => (typeof v === 'number' ? +v.toFixed(2) : v);
  const stageOf = (s) => {
    const hp = Math.max(1, 16 - s.bossHits * 4);
    return hp > 12 ? 1 : hp > 8 ? 2 : hp > 4 ? 3 : 4;
  };
  const chronoState = (s) => ({
    boss: 'chrono', tick: s.tick, overlay: s.overlay, turn: s.turn, hp: s.player.hp, playerHp: s.playerHp, invuln: s.player.invuln,
    px: r3(s.player.x), py: r3(s.player.y), bossHits: s.bossHits, stage: stageOf(s), stageNo: s.stageNo, cycle: s.cycle, reversalArmed: !!s.reversalArmed,
    attackKind: s.boss.attackKind, attackTimer: s.boss.attackTimer, attackDuration: s.boss.attackDuration ?? s.attackDuration,
    patternTick: s.boss.patternTick, rampageActive: !!s.rampageActive, rampageStarted: !!s.rampageStarted, timeReverseTimer: s.timeReverseTimer,
    counterTimer: s.counterTimer, counterConsumed: !!s.counterConsumed, counterHold: s.counterHold, hurtFlash: s.hurtFlash,
    lastAttackTick: s.lastAttackTick, bossHp: s.boss.hp, bossPhase: s.boss.phase, bossX: r3(s.boss.x), bossY: r3(s.boss.y),
    blades: s.boss.blades.map((l) => [l.orientation, r2(l.pos), l.width, l.timer, l.fired ? 1 : 0]),
    bullets: s.bullets.map((b) => [r2(b.x), r2(b.y), r3(b.vx), r3(b.vy), b.r, b.kind, b.hue, b.homing || 0, b.bounces ?? null, b.reverseAfter ?? null, b.reversed ? 1 : 0, b.reverseAge ?? 0, b.life ?? null]),
    particles: s.particles.length,
    floats: s.floats.map((f) => [f.text, f.life]),
    fx: {
      shake: r3(s.fx.shake), shakeMax: s.fx.shakeMax, shakeMag: r3(s.fx.shakeMag), flash: s.fx.flash, flashMax: s.fx.flashMax, flashAlpha: s.fx.flashAlpha,
      freeze: s.fx.freeze, waves: s.fx.waves.map((w) => [r2(w.x), r2(w.y), w.r0, w.r1, w.life, w.maxLife, w.color, w.width]),
    },
    cycleBanner: s.cycleBanner ? [s.cycleBanner.text, s.cycleBanner.life] : null,
  });
  const otherState = (s, kind) => ({
    boss: kind, tick: s.tick, overlay: s.overlay, turn: s.turn, hp: s.player?.hp ?? s.playerHp ?? null,
    px: r3(s.player?.x), py: r3(s.player?.y), invuln: s.player?.invuln ?? null,
    cycle: s.cycle ?? null, stage: s.stageNo ?? s.stage ?? null,
    counters: { bullets: s.bullets?.length ?? null, particles: s.particles?.length ?? null, patterns: s.patterns?.length ?? null, program: s.program ? 1 : 0 },
  });
  const state = () => {
    const raw = findRaw();
    if (!raw) return null;
    return raw.kind === 'chrono' ? chronoState(raw.ref) : otherState(raw.ref, raw.kind);
  };
  const compact = () => {
    const raw = findRaw();
    if (!raw) return 'none';
    if (raw.kind !== 'chrono') return JSON.stringify(otherState(raw.ref, raw.kind));
    const s = raw.ref;
    return JSON.stringify([
      s.tick, s.overlay, s.turn, s.player.hp, r2(s.player.x), r2(s.player.y), s.player.invuln,
      s.bossHits, s.stageNo, s.cycle, s.reversalArmed ? 1 : 0,
      s.boss.attackKind, s.boss.attackTimer, s.boss.patternTick, s.rampageActive ? 1 : 0, s.rampageStarted ? 1 : 0, s.timeReverseTimer,
      s.counterTimer, s.counterConsumed ? 1 : 0, s.counterHold, s.hurtFlash, s.boss.hp,
      s.boss.blades.map((l) => [l.orientation, r2(l.pos), l.width, l.timer, l.fired ? 1 : 0]),
      s.bullets.map((b) => [r2(b.x), r2(b.y), r3(b.vx), r3(b.vy), b.r, b.kind, b.homing || 0, b.reversed ? 1 : 0, b.reverseAge ?? 0, b.bounces ?? null]),
      s.fx.shake, r2(s.fx.flash), s.fx.freeze, s.fx.waves.length,
      s.floats.map((f) => [f.text, f.life]),
      s.cycleBanner ? [s.cycleBanner.text, s.cycleBanner.life] : 0,
    ]);
  };
  const mixHash = (str) => {
    let h1 = vt.hash.h1; let h2 = vt.hash.h2;
    for (let i = 0; i < str.length; i += 1) {
      const c = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 16777619);
      h2 = Math.imul(h2 ^ c, 2246822519);
    }
    vt.hash.h1 = h1 >>> 0; vt.hash.h2 = h2 >>> 0; vt.hash.chars += str.length; vt.hash.frames += 1;
  };
  vt.runTimers = () => {
    for (;;) {
      let best = null;
      for (const [id, t] of vt.timers) if (t.due <= vt.now && (!best || t.due < best.t.due)) best = { id, t, interval: false };
      for (const [id, t] of vt.intervals) if (t.due <= vt.now && (!best || t.due < best.t.due)) best = { id, t, interval: true };
      if (!best) break;
      const { id, t, interval } = best;
      if (interval) t.due = vt.now + t.every; else vt.timers.delete(id);
      try { if (typeof t.fn === 'function') t.fn(...(t.args || [])); } catch (e) { vt.errors.push(String(e && e.stack ? e.stack : e).slice(0, 400)); }
    }
  };
  vt.pumpOne = (log = true) => {
    vt.now += 1000 / vt.hz;
    vt.runTimers();
    const cbs = [...vt.q.values()];
    vt.q.clear();
    for (const cb of cbs) {
      vt.frameCalls = 0; vt.frameOps = {}; vt.counting = true;
      try { cb(vt.now); } catch (e) { vt.errors.push(String(e && e.stack ? e.stack : e).slice(0, 400)); }
      vt.counting = false;
      if (vt.frameCalls > 0) vt.lastFrame = { calls: vt.frameCalls, ops: vt.frameOps, now: +vt.now.toFixed(3) };
    }
    vt.runTimers();
    if (log) mixHash(compact());
  };

  const pressSpace = () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', repeat: false, bubbles: true, cancelable: true }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', bubbles: true, cancelable: true }));
  };
  const yieldTask = () => new Promise((r) => {
    const ch = new MessageChannel();
    ch.port1.onmessage = () => { try { ch.port1.close(); } catch { /* noop */ } r(); };
    ch.port2.postMessage(0);
  });
  const matchSpec = (spec, s) => {
    const blades = s.boss.blades;
    const unfired = blades.filter((l) => !l.fired);
    const firedVisible = blades.filter((l) => l.fired && l.timer > -14);
    if (spec.cycle !== undefined && s.cycle !== spec.cycle) return false;
    if (spec.stageNo !== undefined && s.stageNo !== spec.stageNo) return false;
    if (spec.stageMin !== undefined && stageOf(s) < spec.stageMin) return false;
    if (spec.stageMax !== undefined && stageOf(s) > spec.stageMax) return false;
    if (spec.bossHitsMin !== undefined && s.bossHits < spec.bossHitsMin) return false;
    if (spec.attackKind !== undefined && s.boss.attackKind !== spec.attackKind) return false;
    if (spec.overlay !== undefined && s.overlay !== spec.overlay) return false;
    if (spec.rampageActive !== undefined && !!s.rampageActive !== spec.rampageActive) return false;
    if (spec.rampageElapsedMin !== undefined && (!s.rampageActive || s.boss.patternTick - 120 < spec.rampageElapsedMin)) return false;
    if (spec.unfiredMin !== undefined && unfired.length < spec.unfiredMin) return false;
    if (spec.unfiredMaxTimer !== undefined && !unfired.some((l) => l.timer <= spec.unfiredMaxTimer)) return false;
    if (spec.diagonalMin !== undefined && blades.filter((l) => l.orientation === 'd1' || l.orientation === 'd2').length < spec.diagonalMin) return false;
    if (spec.firedVisibleMin !== undefined && firedVisible.length < spec.firedVisibleMin) return false;
    if (spec.firedTotalMin !== undefined && blades.filter((l) => l.fired).length < spec.firedTotalMin) return false;
    if (spec.firedVisibleMaxTimer !== undefined && !firedVisible.some((l) => l.timer <= spec.firedVisibleMaxTimer)) return false;
    if (spec.noVisibleBlades !== undefined && ((unfired.length + firedVisible.length) === 0) !== !!spec.noVisibleBlades) return false;
    if (spec.patternTickMin !== undefined && s.boss.patternTick < spec.patternTickMin) return false;
    if (spec.hpAtMost !== undefined && s.player.hp > spec.hpAtMost) return false;
    if (spec.bossTurnReady !== undefined && !(s.overlay === 'bossTurn' && !s.fx.freeze)) return false;
    return true;
  };

  const vcs = {
    findRaw, state, compact, matchSpec, stageOf,
    tick: () => { const raw = findRaw(); return raw ? raw.ref.tick : -1; },
    lastFrame: () => vt.lastFrame,
    canvasCreate: () => vt.canvasCreate,
    pressSpace,
    pumpAsync: async (n, opts = {}) => {
      const log = opts.log !== false;
      for (let i = 0; i < n; i += 1) {
        vt.pumpOne(log);
        if (i % 8 === 7) await new Promise((r) => nativeSetTimeout(r, 0));
      }
      return { tick: vcs.tick(), state: vcs.state() };
    },
    run: async (spec, opts = {}) => {
      const maxFrames = opts.maxFrames ?? 3000;
      for (let i = 0; i < maxFrames; i += 1) {
        const raw0 = findRaw();
        if (!raw0) return { ok: false, error: 'no scene' };
        const s0 = raw0.ref;
        if (raw0.kind === 'chrono') {
          if (opts.autoCounter && s0.overlay === 'playerTurn' && s0.turn === 'player' && !s0.counterConsumed && s0.counterTimer > 0) pressSpace();
          if (opts.invulnForce && s0.overlay === 'bossTurn') s0.player.invuln = 90;
        }
        vt.pumpOne(true);
        if (i % 2 === 1) await yieldTask();
        const raw = findRaw();
        if (!raw) continue;
        const s = raw.ref;
        const matched = raw.kind === 'chrono' ? matchSpec(spec, s) : true;
        if (matched) return { ok: true, frames: i + 1, tick: s.tick, state: state() };
        if (!opts.allowEnd && (s.overlay === 'defeat' || s.overlay === 'victory')) {
          return { ok: false, ended: true, frames: i + 1, tick: s.tick, state: state() };
        }
      }
      return { ok: false, timeout: true, frames: maxFrames, tick: vcs.tick(), state: state() };
    },
    digest: async () => {
      const text = `${vt.hash.frames}:${vt.hash.chars}:${vt.hash.h1.toString(16).padStart(8, '0')}:${vt.hash.h2.toString(16).padStart(8, '0')}`;
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      const sha = [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
      return { frames: vt.hash.frames, chars: vt.hash.chars, rolling: [vt.hash.h1.toString(16).padStart(8, '0'), vt.hash.h2.toString(16).padStart(8, '0')], sha256: sha };
    },
    shellState: () => ({
      pendingRaf: vt.q.size, timers: vt.timers.size, intervals: vt.intervals.size,
      canvasCreate: vt.canvasCreate, errors: vt.errors.slice(0, 6), errorCount: vt.errors.length,
      canvases: [...document.querySelectorAll('canvas')].map((c) => ({ w: c.width, h: c.height, cssW: Math.round(c.getBoundingClientRect().width), cssH: Math.round(c.getBoundingClientRect().height) })),
      dpr: window.devicePixelRatio, viewport: { w: window.innerWidth, h: window.innerHeight },
      scrollWidth: document.documentElement.scrollWidth, scrollHeight: document.documentElement.scrollHeight,
    }),
    probeBlade: (p) => {
      const raw = findRaw(); const s = raw.ref;
      s.player.hp = 5; s.player.invuln = p.invuln ?? 0; s.player.x = p.px; s.player.y = p.py;
      s.fx.freeze = p.freeze ?? 0;
      s.boss.blades = [{ orientation: p.orientation, pos: p.pos, width: 26, timer: p.timer ?? 1, fired: false }];
      const hpBefore = s.player.hp;
      vt.pumpOne(true);
      const s2 = findRaw().ref;
      const b = s2.boss.blades[0] ?? null;
      return { hpBefore, hpAfter: s2.player.hp, invulnAfter: s2.player.invuln, timerAfter: b ? b.timer : null, fired: b ? b.fired : null, freezeAfter: s2.fx.freeze, tick: s2.tick, overlay: s2.overlay };
    },
    probeHitstop: (p) => {
      const raw = findRaw(); const s = raw.ref;
      s.player.hp = 5; s.player.invuln = 0; s.player.x = p.px; s.player.y = p.py;
      s.fx.freeze = 5;
      s.boss.blades = [{ orientation: p.orientation, pos: p.pos, width: 26, timer: 1, fired: false }];
      const out = [];
      for (let i = 0; i < 9; i += 1) {
        vt.pumpOne(true);
        const s2 = findRaw().ref;
        const b = s2.boss.blades[0] ?? null;
        out.push({ frame: i + 1, tick: s2.tick, timer: b ? b.timer : null, fired: b ? b.fired : null, hp: s2.player.hp, invuln: s2.player.invuln, freeze: s2.fx.freeze });
      }
      return out;
    },
    setPlayer: (p) => {
      const s = findRaw().ref;
      s.player.x = p.px; s.player.y = p.py;
      if (p.hp !== undefined) s.player.hp = p.hp;
      if (p.invuln !== undefined) s.player.invuln = p.invuln;
      return { tick: s.tick, hp: s.player.hp, invuln: s.player.invuln, px: s.player.x, py: s.player.y };
    },
    samplePixels: (points) => {
      const canvas = [...document.querySelectorAll('canvas')].find((c) => c.width === 480 && c.height === 480);
      const ctx = canvas.getContext('2d');
      return points.map(([x, y]) => {
        const d = ctx.getImageData(x, y, 1, 1).data;
        return [d[0], d[1], d[2], d[3]];
      });
    },
    timePump: (n, log = false) => {
      const t0 = performance.now();
      for (let i = 0; i < n; i += 1) vt.pumpOne(log);
      return performance.now() - t0;
    },
    getBlades: () => {
      const s = findRaw().ref;
      return s.boss.blades.map((l) => ({ orientation: l.orientation, pos: l.pos, width: l.width, timer: l.timer, fired: l.fired }));
    },
  };
  window.__vcs = vcs;
}

const server = await startServer();
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
await mkdir(OUT, { recursive: true });

const report = {
  label: LABEL, distDir: DIR, generatedAt: new Date().toISOString(),
  method: '가상 rAF 60Hz + 가상 시계 + 고정 시드 Math.random · 480×480 캔버스 PNG/RGBA SHA-256 · 동일 tick 캡처',
  captures: [], scenarios: {}, consoleErrors: [], pageErrors: [], failedRequests: [], dbRequests: [], dbWrites: [],
};
const groupOf = (scenario) => (scenario.startsWith('cross-') ? 'cross-boss' : scenario);
{
  let prev = null;
  try { prev = JSON.parse(await readFile(join(OUT, 'result.json'), 'utf8')); } catch { /* first */ }
  if (prev) {
    const runIds = ONLY ?? null;
    report.captures = (prev.captures ?? []).filter((c) => !(runIds ? runIds.has(groupOf(c.scenario)) : true));
    for (const [k, v] of Object.entries(prev.scenarios ?? {})) {
      if (!(runIds ? runIds.has(groupOf(k)) : true)) report.scenarios[k] = v;
    }
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function newPage(browser, { env = 'desktop', seed = 0x9e3779b9, fx = true } = {}) {
  const cfg = env === 'mobile390'
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' }
    : env === 'mobile320'
      ? { viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' }
      : { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false };
  const context = await browser.newContext(cfg);
  const page = await context.newPage();
  const tag = `[${env}:${LABEL}]`;
  page.on('console', (m) => { if (m.type() === 'error' && !/Supabase environment variables are not configured/.test(m.text())) report.consoleErrors.push(`${tag} ${m.text().slice(0, 300)}`); });
  page.on('pageerror', (e) => report.pageErrors.push(`${tag} ${String(e).slice(0, 300)}`));
  page.on('request', (req) => {
    const url = req.url();
    if (/supabase|clock_tower_records|\/rest\/v1\//.test(url)) {
      report.dbRequests.push(`${tag} ${req.method()} ${url.split('/rest/v1/')[1]?.slice(0, 80)}`);
      if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method())) report.dbWrites.push(`${tag} ${req.method()} ${url}`);
    }
  });
  page.on('response', (res) => { if (res.status() >= 400 && !res.url().endsWith('favicon.svg')) report.failedRequests.push(`${tag} ${res.request().method()} ${res.url()} -> ${res.status()}`); });
  await page.route('**/rest/v1/**', (route) => route.abort());
  await page.addInitScript((s) => { window.__seed = s >>> 0; }, seed);
  await page.addInitScript((fxOn) => {
    try {
      if (!fxOn) localStorage.setItem('clocktower.settings.v1', JSON.stringify({ joystickMode: 'auto', screenEffects: false }));
    } catch { /* noop */ }
  }, fx);
  await page.addInitScript(INIT_SCRIPT);
  return { context, page };
}

const base = `http://127.0.0.1:${PORT}/BBS/`;
async function gotoTitle(page) {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 30000 });
  await sleep(60);
}
async function selectBoss(page, bossName, difficultyLabel) {
  await page.getByRole('button', { name: /보스 변경/ }).click();
  const card = page.locator('button', { hasText: bossName }).first();
  await card.scrollIntoViewIfNeeded(); await card.click(); await sleep(60);
  if (difficultyLabel) {
    const label = difficultyLabel === '무한' ? page.getByRole('button', { name: /무한/ }).first() : page.locator('button', { hasText: difficultyLabel }).filter({ has: page.locator('span') }).first();
    await label.scrollIntoViewIfNeeded(); await label.click(); await sleep(50);
  }
}
async function challengeAndStart(page) {
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  const start = page.getByRole('button', { name: /전투 시작/ }).first();
  await start.waitFor({ timeout: 20000 }); await sleep(50); await start.click(); await sleep(20);
}
async function openChronoBattle(page, difficultyLabel) {
  await gotoTitle(page);
  await selectBoss(page, '크로노', difficultyLabel);
  await challengeAndStart(page);
}
async function openChronoPractice(page, patternLabel, tier) {
  await gotoTitle(page);
  await page.getByRole('button', { name: /패턴 연습/ }).click();
  await page.getByRole('heading', { name: '패턴 연습' }).waitFor({ timeout: 10000 });
  await page.getByRole('button', { name: '크로노', exact: true }).click(); await sleep(60);
  await page.locator('button', { hasText: patternLabel }).first().click(); await sleep(50);
  await page.getByRole('button', { name: new RegExp(tier) }).first().click(); await sleep(40);
  const start = page.getByRole('button', { name: /전투 시작|연습 시작/ }).first();
  await start.waitFor({ timeout: 20000 }); await sleep(50); await start.click(); await sleep(20);
}

const run = (page, spec, opts = {}) => page.evaluate(({ spec, opts }) => window.__vcs.run(spec, opts), { spec, opts });
const capSeq = { n: Math.max(0, ...report.captures.map((c) => c.id || 0)) };
async function cap(page, scenario, name) {
  const info = await page.evaluate(async () => {
    const vcs = window.__vcs;
    const canvas = [...document.querySelectorAll('canvas')].find((c) => c.width === 480 && c.height === 480);
    if (!canvas) return { error: 'battle canvas not found' };
    const ctx = canvas.getContext('2d');
    const img = ctx.getImageData(0, 0, 480, 480).data;
    let nonTransparent = 0; let sumR = 0; let sumG = 0; let sumB = 0;
    for (let i = 0; i < img.length; i += 4) { if (img[i + 3] > 0) { nonTransparent += 1; sumR += img[i]; sumG += img[i + 1]; sumB += img[i + 2]; } }
    const hb = await crypto.subtle.digest('SHA-256', img);
    return {
      dataUrl: canvas.toDataURL('image/png'), canvasW: canvas.width, canvasH: canvas.height,
      rgbaSha256: [...new Uint8Array(hb)].map((b) => b.toString(16).padStart(2, '0')).join(''),
      nonTransparent, sumRGB: [sumR, sumG, sumB], state: vcs.state(), lastFrame: vcs.lastFrame(), canvasCreate: vcs.canvasCreate(),
      digest: await vcs.digest(),
    };
  });
  if (info.error) throw new Error(`capture failed: ${scenario}/${name}: ${JSON.stringify(info)}`);
  const buf = Buffer.from(info.dataUrl.split(',')[1], 'base64');
  const tick = info.state ? info.state.tick : 0;
  const fname = `${scenario}-${name}-t${String(tick).padStart(4, '0')}.png`;
  await writeFile(join(OUT, fname), buf);
  capSeq.n += 1;
  const item = {
    id: capSeq.n, scenario, name, tick, file: `docs/data/beta-643/release/p0/visual/${LABEL}/${fname}`,
    pngSha256: createHash('sha256').update(buf).digest('hex'), rgbaSha256: info.rgbaSha256, pngBytes: buf.length,
    canvasW: info.canvasW, canvasH: info.canvasH, nonTransparent: info.nonTransparent, sumRGB: info.sumRGB,
    frameCalls: info.lastFrame ? info.lastFrame.calls : null, frameCallsByOp: info.lastFrame ? info.lastFrame.ops : null,
    state: info.state, digest: info.digest,
  };
  report.captures.push(item);
  return item;
}
async function capView(page, scenario, name) {
  const tick = await page.evaluate(() => window.__vcs.tick());
  const fname = `${scenario}-${name}-t${String(tick).padStart(4, '0')}-view.png`;
  await page.screenshot({ path: join(OUT, fname), fullPage: false });
  const layout = await page.evaluate(() => window.__vcs.shellState());
  report.captures.push({
    id: ++capSeq.n, scenario, name: `${name}-view`, tick, view: true,
    file: `docs/data/beta-643/release/p0/visual/${LABEL}/${fname}`,
    layout, state: await page.evaluate(() => window.__vcs.state()),
  });
  return layout;
}
async function finishScenario(page, id, extra = {}) {
  const digest = await page.evaluate(() => window.__vcs.digest());
  const shell = await page.evaluate(() => window.__vcs.shellState());
  report.scenarios[id] = { ...extra, digest, shell };
  await page.context().close();
  console.log(`· ${LABEL} ${id}: captures=${report.captures.filter((c) => c.scenario === id).length} frames=${digest.frames} digest=${digest.sha256.slice(0, 16)} errors=${shell.errorCount}`);
}

// ── 기하 도우미(기준선 P0와 동일한 중심선 수직 거리 좌표) ──────────────────────
const SQRT2 = Math.SQRT2;
function endpoints(orientation, pos, arena = 480) {
  if (orientation === 'h') return [0, pos, arena, pos];
  if (orientation === 'v') return [pos, 0, pos, arena];
  if (orientation === 'd1') return [0, 0, arena, arena];
  return [arena, 0, 0, arena];
}
function pointAt(orientation, pos, d, side = 1) {
  if (orientation === 'h') return [240, pos + side * d];
  if (orientation === 'v') return [pos + side * d, 240];
  if (orientation === 'd1') {
    const dx = d * SQRT2;
    return [14, 14 + side * dx];
  }
  const dx = d * SQRT2;
  let py = 480 - 14 - side * dx;
  const probe = () => Math.abs(14 + py - 480) / SQRT2;
  if (d === 19) {
    let guard = 0;
    while (probe() < 19 && guard < 16) { py -= side * 4e-14; guard += 1; }
  }
  return [14, py];
}

const SCENARIOS = {
  async 'practice-basic'(browser) {
    const { page } = await newPage(browser, { seed: 0x51a7b001, fx: true });
    await openChronoPractice(page, '검격 레이저', '기본형');
    let r = await run(page, { unfiredMin: 1 }, { maxFrames: 30 });
    if (!r.ok) throw new Error(`practice-basic spawn 실패 ${JSON.stringify(r).slice(0, 200)}`);
    await cap(page, 'practice-basic', 'spawn');
    r = await run(page, { unfiredMaxTimer: 26 }, { maxFrames: 200 }); await cap(page, 'practice-basic', 'mid');
    r = await run(page, { unfiredMaxTimer: 2 }, { maxFrames: 200 }); await cap(page, 'practice-basic', 'prefire');
    r = await run(page, { firedTotalMin: 1 }, { maxFrames: 200 }); await cap(page, 'practice-basic', 'strike');
    r = await run(page, { firedVisibleMaxTimer: -6 }, { maxFrames: 200 }); await cap(page, 'practice-basic', 'fade');
    r = await run(page, { firedVisibleMaxTimer: -13 }, { maxFrames: 200 }); await cap(page, 'practice-basic', 'last-visible');
    r = await run(page, { noVisibleBlades: true, patternTickMin: 62 }, { maxFrames: 200 }); await cap(page, 'practice-basic', 'expired');
    r = await run(page, { unfiredMin: 1 }, { maxFrames: 200 }); await cap(page, 'practice-basic', 'wave2-spawn');
    await finishScenario(page, 'practice-basic');
  },

  async 'practice-enhanced'(browser) {
    const { page } = await newPage(browser, { seed: 0x51a7b002, fx: true });
    await openChronoPractice(page, '검격 레이저', '강화형');
    let r = await run(page, { unfiredMin: 1 }, { maxFrames: 30 });
    if (!r.ok) throw new Error('practice-enhanced spawn 실패');
    await cap(page, 'practice-enhanced', 'spawn');
    r = await run(page, { unfiredMaxTimer: 26 }, { maxFrames: 200 }); await cap(page, 'practice-enhanced', 'mid');
    r = await run(page, { firedTotalMin: 1 }, { maxFrames: 200 }); await cap(page, 'practice-enhanced', 'strike');
    r = await run(page, { firedVisibleMaxTimer: -12 }, { maxFrames: 200 }); await cap(page, 'practice-enhanced', 'last-visible');
    await finishScenario(page, 'practice-enhanced');
  },

  async 'diff-easy'(browser) {
    const { page } = await newPage(browser, { seed: 0x51a7e001, fx: true });
    await openChronoBattle(page, '쉬움');
    let r = await run(page, { unfiredMin: 1 }, { maxFrames: 6000, autoCounter: true, invulnForce: true });
    if (!r.ok) throw new Error(`diff-easy blades 미도달 ${JSON.stringify(r).slice(0, 200)}`);
    await cap(page, 'diff-easy', 'spawn');
    r = await run(page, { unfiredMaxTimer: 20 }, { maxFrames: 200 }); await cap(page, 'diff-easy', 'mid');
    r = await run(page, { unfiredMaxTimer: 2 }, { maxFrames: 200 }); await cap(page, 'diff-easy', 'prefire');
    r = await run(page, { firedTotalMin: 1 }, { maxFrames: 200 }); await cap(page, 'diff-easy', 'strike');
    r = await run(page, { firedVisibleMaxTimer: -8 }, { maxFrames: 200 }); await cap(page, 'diff-easy', 'fade');
    await finishScenario(page, 'diff-easy', { reachedStage: r.state ? r.state.stage : null });
  },

  async 'diff-normal'(browser) {
    const { page } = await newPage(browser, { seed: 0x51a7e002, fx: true });
    await openChronoBattle(page, '보통');
    let r = await run(page, { unfiredMin: 1, diagonalMin: 1 }, { maxFrames: 9000, autoCounter: true, invulnForce: true });
    if (!r.ok) throw new Error(`diff-normal diagonal 미도달 ${JSON.stringify(r).slice(0, 200)}`);
    await cap(page, 'diff-normal', 'diag-spawn');
    r = await run(page, { unfiredMaxTimer: 16 }, { maxFrames: 200 }); await cap(page, 'diff-normal', 'mid');
    r = await run(page, { firedTotalMin: 1 }, { maxFrames: 200 }); await cap(page, 'diff-normal', 'strike');
    r = await run(page, { firedVisibleMaxTimer: -8 }, { maxFrames: 200 }); await cap(page, 'diff-normal', 'fade');
    await finishScenario(page, 'diff-normal', { reached: r.state ? { stage: r.state.stage, cycles: r.state.cycle } : null });
  },

  async 'diff-hard'(browser) {
    const { page } = await newPage(browser, { seed: 0x51a7e403, fx: true });
    await openChronoBattle(page, '어려움');
    let r = await run(page, { unfiredMin: 1, diagonalMin: 1 }, { maxFrames: 9000, autoCounter: true, invulnForce: true });
    if (!r.ok) throw new Error(`diff-hard diagonal 미도달 ${JSON.stringify(r).slice(0, 200)}`);
    await cap(page, 'diff-hard', 'diag-spawn');
    r = await run(page, { unfiredMaxTimer: 16 }, { maxFrames: 200 }); await cap(page, 'diff-hard', 'mid');
    r = await run(page, { firedTotalMin: 1 }, { maxFrames: 200 }); await cap(page, 'diff-hard', 'strike');
    r = await run(page, { firedVisibleMaxTimer: -8 }, { maxFrames: 200 }); await cap(page, 'diff-hard', 'fade');
    await finishScenario(page, 'diff-hard');
  },

  async 'diff-impossible'(browser) {
    const { page } = await newPage(browser, { seed: 0x51a7e004, fx: true });
    await openChronoBattle(page, '불가능');
    let r = await run(page, { unfiredMin: 1 }, { maxFrames: 8000, autoCounter: true, invulnForce: true });
    if (!r.ok) throw new Error(`diff-impossible blades 미도달 ${JSON.stringify(r).slice(0, 200)}`);
    await cap(page, 'diff-impossible', 'stage-spawn');
    r = await run(page, { unfiredMaxTimer: 16 }, { maxFrames: 200 }); await cap(page, 'diff-impossible', 'mid');
    r = await run(page, { unfiredMaxTimer: 2 }, { maxFrames: 200 }); await cap(page, 'diff-impossible', 'prefire');
    r = await run(page, { firedTotalMin: 1 }, { maxFrames: 200 }); await cap(page, 'diff-impossible', 'strike');
    r = await run(page, { firedVisibleMaxTimer: -7 }, { maxFrames: 200 }); await cap(page, 'diff-impossible', 'fade');
    // 다음 웨이브(대각선 포함) 예고
    r = await run(page, { unfiredMin: 1, diagonalMin: 1 }, { maxFrames: 400 });
    if (r.ok) { await cap(page, 'diff-impossible', 'diag-spawn'); }
    // 폭주 진입
    r = await run(page, { rampageActive: true, patternTickMin: 2 }, { maxFrames: 6000, autoCounter: true, invulnForce: true });
    if (!r.ok) throw new Error(`diff-impossible rampage 미도달 ${JSON.stringify(r).slice(0, 200)}`);
    await cap(page, 'diff-impossible', 'rampage-start');
    r = await run(page, { rampageActive: true, unfiredMin: 1, rampageElapsedMin: 600 }, { maxFrames: 1800, invulnForce: true });
    if (!r.ok) throw new Error(`diff-impossible rampage blade 미도달 ${JSON.stringify(r).slice(0, 200)}`);
    await cap(page, 'diff-impossible', 'rampage-spawn');
    r = await run(page, { rampageActive: true, unfiredMaxTimer: 16 }, { maxFrames: 200, invulnForce: true }); await cap(page, 'diff-impossible', 'rampage-mid');
    r = await run(page, { rampageActive: true, firedTotalMin: 1 }, { maxFrames: 200, invulnForce: true }); await cap(page, 'diff-impossible', 'rampage-strike');
    r = await run(page, { rampageActive: true, unfiredMin: 4 }, { maxFrames: 300, invulnForce: true });
    if (r.ok) await cap(page, 'diff-impossible', 'rampage-overlap');
    r = await run(page, { rampageActive: true, unfiredMin: 1, rampageElapsedMin: 1080 }, { maxFrames: 1500, invulnForce: true });
    if (!r.ok) throw new Error('diff-impossible final combo 미도달');
    await cap(page, 'diff-impossible', 'final-combo');
    await finishScenario(page, 'diff-impossible');
  },

  async 'endless-early'(browser) {
    const { page } = await newPage(browser, { seed: 0x51a7e005, fx: true });
    await openChronoBattle(page, '무한');
    let r = await run(page, { unfiredMin: 1 }, { maxFrames: 6000, autoCounter: true, invulnForce: true });
    if (!r.ok) throw new Error(`endless-early blades 미도달 ${JSON.stringify(r).slice(0, 200)}`);
    await cap(page, 'endless-early', 'spawn-3lines');
    r = await run(page, { unfiredMaxTimer: 26 }, { maxFrames: 200 }); await cap(page, 'endless-early', 'mid');
    r = await run(page, { unfiredMaxTimer: 2 }, { maxFrames: 200 }); await cap(page, 'endless-early', 'prefire-first');
    r = await run(page, { firedTotalMin: 1 }, { maxFrames: 200 }); await cap(page, 'endless-early', 'strike-first');
    r = await run(page, { unfiredMaxTimer: 2 }, { maxFrames: 200 }); await cap(page, 'endless-early', 'prefire-v');
    r = await run(page, { firedTotalMin: 2 }, { maxFrames: 200 }); await cap(page, 'endless-early', 'strike-v');
    r = await run(page, { unfiredMaxTimer: 2 }, { maxFrames: 200 }); await cap(page, 'endless-early', 'prefire-diag');
    r = await run(page, { firedTotalMin: 3 }, { maxFrames: 200 }); await cap(page, 'endless-early', 'strike-diag');
    r = await run(page, { firedVisibleMaxTimer: -13 }, { maxFrames: 200 }); await cap(page, 'endless-early', 'last-visible');
    await finishScenario(page, 'endless-early');
  },

  async 'endless-late'(browser) {
    const { page } = await newPage(browser, { seed: 0x51a7e006, fx: true });
    await openChronoBattle(page, '무한');
    const t0 = Date.now();
    let r = await run(page, { cycle: 13, stageNo: 2, unfiredMin: 1 }, { maxFrames: 60000, autoCounter: true, invulnForce: true });
    if (!r.ok) throw new Error(`endless-late cycle13 미도달 ${JSON.stringify(r).slice(0, 200)}`);
    console.log(`  endless-late traversal ${(Date.now() - t0) / 1000}s tick=${r.tick}`);
    await cap(page, 'endless-late', 'c13s2-spawn');
    r = await run(page, { unfiredMaxTimer: 24 }, { maxFrames: 200, invulnForce: true }); await cap(page, 'endless-late', 'mid');
    r = await run(page, { unfiredMaxTimer: 2 }, { maxFrames: 200, invulnForce: true }); await cap(page, 'endless-late', 'prefire');
    r = await run(page, { firedTotalMin: 1 }, { maxFrames: 200, invulnForce: true }); await cap(page, 'endless-late', 'strike');
    r = await run(page, { unfiredMin: 1, patternTickMin: 75 }, { maxFrames: 300, invulnForce: true }); await cap(page, 'endless-late', 'wave2-spawn');
    await finishScenario(page, 'endless-late', { traversalMs: Date.now() - t0 });
  },

  async 'effect-off'(browser) {
    const { page } = await newPage(browser, { seed: 0x51a7b001, fx: false });
    await openChronoPractice(page, '검격 레이저', '기본형');
    let r = await run(page, { unfiredMin: 1 }, { maxFrames: 30 });
    if (!r.ok) throw new Error('effect-off spawn 실패');
    await cap(page, 'effect-off', 'spawn');
    r = await run(page, { unfiredMaxTimer: 26 }, { maxFrames: 200 }); await cap(page, 'effect-off', 'mid');
    r = await run(page, { unfiredMaxTimer: 2 }, { maxFrames: 200 }); await cap(page, 'effect-off', 'prefire');
    r = await run(page, { firedTotalMin: 1 }, { maxFrames: 200 }); await cap(page, 'effect-off', 'strike');
    r = await run(page, { firedVisibleMaxTimer: -8 }, { maxFrames: 200 }); await cap(page, 'effect-off', 'fade');
    await finishScenario(page, 'effect-off');
  },

  async 'boundary-real'(browser) {
    const { page } = await newPage(browser, { seed: 0x51a7b010, fx: true });
    await openChronoPractice(page, '검격 레이저', '기본형');
    let r = await run(page, { noVisibleBlades: true, patternTickMin: 62 }, { maxFrames: 200, invulnForce: true });
    if (!r.ok) throw new Error('boundary-real 준비 실패');
    const rows = [];
    const distances = [0, 12.99, 13, 13.01, 18.99, 19, 19.01];
    for (const orientation of ['h', 'v', 'd1', 'd2']) {
      const pos = orientation === 'h' || orientation === 'v' ? 240 : 0;
      for (const d of distances) {
        for (const side of [1, -1]) {
          const [px, py] = pointAt(orientation, pos, d, side);
          const res = await page.evaluate((p) => window.__vcs.probeBlade(p), { orientation, pos, px, py, invuln: 0, freeze: 0, timer: 1 });
          rows.push({ orientation, pos, distance: d, side, px: +px.toFixed(6), py: +py.toFixed(6), ...res, hit: res.hpAfter < res.hpBefore });
        }
      }
    }
    const invulnProbe = await page.evaluate(() => window.__vcs.probeBlade({ orientation: 'h', pos: 240, px: 240, py: 240, invuln: 90, freeze: 0, timer: 1 }));
    const hitstopProbe = await page.evaluate(() => window.__vcs.probeHitstop({ orientation: 'h', pos: 240, px: 240, py: 240 }));
    await finishScenario(page, 'boundary-real', { rows, invulnProbe, hitstopProbe });
  },

  async 'hit-invuln-shake'(browser) {
    const { page } = await newPage(browser, { seed: 0x51a7b011, fx: true });
    await openChronoPractice(page, '검격 레이저', '기본형');
    let r = await run(page, { unfiredMin: 1 }, { maxFrames: 30 });
    if (!r.ok) throw new Error('hit-invuln-shake spawn 실패');
    // 1) 피격: 첫 번째 경고선 중심선 위에 플레이어를 둔다.
    const blades1 = await page.evaluate(() => window.__vcs.getBlades());
    const l1 = blades1.find((b) => !b.fired);
    const [hx1, hy1] = l1.orientation === 'h' ? [240, l1.pos] : l1.orientation === 'v' ? [l1.pos, 240] : [240, 240];
    await page.evaluate((p) => window.__vcs.setPlayer(p), { px: hx1, py: hy1, hp: 5, invuln: 0 });
    r = await run(page, { firedTotalMin: 1 }, { maxFrames: 200 });
    const hitState = await page.evaluate(() => window.__vcs.state());
    await cap(page, 'hit-invuln-shake', 'hit-strike');
    await page.evaluate(() => window.__vcs.pumpAsync(2)); await cap(page, 'hit-invuln-shake', 'hit-shake2');
    await page.evaluate(() => window.__vcs.pumpAsync(2)); await cap(page, 'hit-invuln-shake', 'hit-shake4');
    await page.evaluate(() => window.__vcs.pumpAsync(4)); await cap(page, 'hit-invuln-shake', 'hit-shake8');
    // 2) 무적: 다음 웨이브에서 같은 조건이지만 invuln=90 → 피해 0.
    r = await run(page, { unfiredMin: 1 }, { maxFrames: 200 });
    const blades2 = await page.evaluate(() => window.__vcs.getBlades());
    const l2 = blades2.find((b) => !b.fired);
    const [hx2, hy2] = l2.orientation === 'h' ? [240, l2.pos] : l2.orientation === 'v' ? [l2.pos, 240] : [240, 240];
    await page.evaluate((p) => window.__vcs.setPlayer(p), { px: hx2, py: hy2, hp: 5, invuln: 90 });
    r = await run(page, { firedVisibleMin: 1 }, { maxFrames: 200 });
    const invulnState = await page.evaluate(() => window.__vcs.state());
    await cap(page, 'hit-invuln-shake', 'invuln-strike');
    // 3) 히트스톱: 세 번째 웨이브에서 freeze=5 주입 → 5프레임 정지 후 발사.
    r = await run(page, { unfiredMin: 1, patternTickMin: 150 }, { maxFrames: 200 });
    const blades3 = await page.evaluate(() => window.__vcs.getBlades());
    const l3 = blades3.find((b) => !b.fired);
    const [hx3, hy3] = l3.orientation === 'h' ? [240, l3.pos] : l3.orientation === 'v' ? [l3.pos, 240] : [240, 240];
    await page.evaluate((p) => window.__vcs.setPlayer(p), { px: hx3, py: hy3, hp: 5, invuln: 0 });
    r = await run(page, { unfiredMaxTimer: 2 }, { maxFrames: 200 });
    await page.evaluate(() => { const s = window.__vcs.findRaw().ref; s.fx.freeze = 5; });
    const hitstopFrames = [];
    let hitstopStrikeCap = false;
    for (let i = 0; i < 9; i += 1) {
      await page.evaluate(() => window.__vcs.pumpAsync(1));
      const st = await page.evaluate(() => window.__vcs.state());
      hitstopFrames.push({ step: i + 1, tick: st.tick, hp: st.hp, invuln: st.invuln, freeze: st.fx.freeze, blades: st.blades });
      if (i === 0) await cap(page, 'hit-invuln-shake', 'hitstop-frozen');
      if (!hitstopStrikeCap && st.hp < 5) { await cap(page, 'hit-invuln-shake', 'hitstop-strike'); hitstopStrikeCap = true; }
    }
    await finishScenario(page, 'hit-invuln-shake', {
      hit: { hpAfter: hitState.hp, invuln: hitState.invuln, fx: hitState.fx, blade: l1 },
      invuln: { hpAfter: invulnState.hp, invuln: invulnState.invuln, blade: l2 },
      hitstopFrames,
    });
  },

  async 'edge-corner'(browser) {
    const { page } = await newPage(browser, { seed: 0x51a7b012, fx: true });
    await openChronoPractice(page, '검격 레이저', '기본형');
    let r = await run(page, { noVisibleBlades: true, patternTickMin: 62 }, { maxFrames: 200, invulnForce: true });
    if (!r.ok) throw new Error('edge-corner 준비 실패');
    await page.evaluate(() => {
      const s = window.__vcs.findRaw().ref;
      s.player.invuln = 90;
      s.boss.blades = [
        { orientation: 'h', pos: 14, width: 26, timer: 30, fired: false },
        { orientation: 'v', pos: 466, width: 26, timer: 30, fired: false },
        { orientation: 'd1', pos: 0, width: 26, timer: 30, fired: false },
        { orientation: 'd2', pos: 0, width: 26, timer: 30, fired: false },
      ];
    });
    await page.evaluate(() => window.__vcs.pumpAsync(1));
    await cap(page, 'edge-corner', 'injected-4edges');
    await finishScenario(page, 'edge-corner');
  },

  async 'stability'(browser) {
    const { page } = await newPage(browser, { seed: 0x51a7b013, fx: true });
    await openChronoPractice(page, '검격 레이저', '기본형');
    let r = await run(page, { unfiredMin: 1 }, { maxFrames: 30 });
    if (!r.ok) throw new Error('stability spawn 실패');
    const blades = await page.evaluate(() => window.__vcs.getBlades());
    const l = blades.find((b) => !b.fired);
    const [x1, y1, x2, y2] = endpoints(l.orientation, l.pos);
    const len = Math.hypot(x2 - x1, y2 - y1);
    const ux = (x2 - x1) / len; const uy = (y2 - y1) / len;
    const nx = -uy; const ny = ux;
    // 중심선을 따라 선 중점에서 190px 떨어진 지점(시계 바늘 반경 150px 밖)을 표본으로 쓴다.
    const bx = (x1 + x2) / 2 + ux * 190; const by = (y1 + y2) / 2 + uy * 190;
    const pts = {
      center: [Math.round(bx), Math.round(by)],
      marginPlus: [Math.round(bx + nx * 16), Math.round(by + ny * 16)],
      marginMinus: [Math.round(bx - nx * 16), Math.round(by - ny * 16)],
      edgePlus: [Math.round(bx + nx * 19), Math.round(by + ny * 19)],
      edgeMinus: [Math.round(bx - nx * 19), Math.round(by - ny * 19)],
    };
    const order = Object.keys(pts);
    const samples = [];
    for (let i = 0; i < 14; i += 1) {
      await page.evaluate(() => window.__vcs.pumpAsync(1));
      const px = await page.evaluate((p) => window.__vcs.samplePixels(p), order.map((k) => pts[k]));
      const st = await page.evaluate(() => window.__vcs.state());
      samples.push({ frame: i + 1, tick: st.tick, blades: st.blades, pixels: Object.fromEntries(order.map((k, j) => [k, px[j]])) });
    }
    await finishScenario(page, 'stability', { blade: l, points: pts, samples });
  },

  async 'perf'(browser) {
    const { page } = await newPage(browser, { seed: 0x51a7b014, fx: true });
    await openChronoPractice(page, '검격 레이저', '기본형');
    let r = await run(page, { unfiredMin: 1 }, { maxFrames: 30 });
    if (!r.ok) throw new Error('perf spawn 실패');
    const timings = [];
    for (let k = 0; k < 6; k += 1) {
      const ms = await page.evaluate(() => window.__vcs.timePump(120, false));
      const lf = await page.evaluate(() => window.__vcs.lastFrame());
      timings.push({ round: k + 1, frames: 120, ms: +ms.toFixed(2), msPerFrame: +(ms / 120).toFixed(4), lastFrameCalls: lf ? lf.calls : null, lastFrameOps: lf ? lf.ops : null });
    }
    // 합성 4선 밀집 장면(화면 가장자리·대각 포함)
    const denseTimes = [];
    for (let k = 0; k < 4; k += 1) {
      await page.evaluate(() => {
        const s = window.__vcs.findRaw().ref;
        s.player.invuln = 90;
        s.boss.blades = [
          { orientation: 'h', pos: 100, width: 26, timer: 120, fired: false },
          { orientation: 'h', pos: 380, width: 26, timer: 120, fired: false },
          { orientation: 'v', pos: 120, width: 26, timer: 120, fired: false },
          { orientation: 'v', pos: 360, width: 26, timer: 120, fired: false },
          { orientation: 'd1', pos: 0, width: 26, timer: 120, fired: false },
          { orientation: 'd2', pos: 0, width: 26, timer: 120, fired: false },
        ];
      });
      const ms = await page.evaluate(() => window.__vcs.timePump(60, false));
      const lf = await page.evaluate(() => window.__vcs.lastFrame());
      denseTimes.push({ round: k + 1, frames: 60, ms: +ms.toFixed(2), msPerFrame: +(ms / 60).toFixed(4), lastFrameCalls: lf ? lf.calls : null, lastFrameOps: lf ? lf.ops : null });
    }
    await finishScenario(page, 'perf', { timings, denseTimes });
  },

  async 'mobile-320'(browser) {
    const { page } = await newPage(browser, { env: 'mobile320', seed: 0x51a7b001, fx: true });
    await openChronoPractice(page, '검격 레이저', '기본형');
    let r = await run(page, { unfiredMin: 1 }, { maxFrames: 30 });
    if (!r.ok) throw new Error('mobile-320 spawn 실패');
    await cap(page, 'mobile-320', 'spawn'); await capView(page, 'mobile-320', 'spawn');
    r = await run(page, { unfiredMaxTimer: 20 }, { maxFrames: 200 }); await cap(page, 'mobile-320', 'mid');
    r = await run(page, { firedTotalMin: 1 }, { maxFrames: 200 }); await cap(page, 'mobile-320', 'strike'); await capView(page, 'mobile-320', 'strike');
    r = await run(page, { firedVisibleMaxTimer: -8 }, { maxFrames: 200 }); await cap(page, 'mobile-320', 'fade');
    await finishScenario(page, 'mobile-320');
  },

  async 'mobile-390'(browser) {
    const { page } = await newPage(browser, { env: 'mobile390', seed: 0x51a7b002, fx: true });
    await openChronoPractice(page, '검격 레이저', '강화형');
    let r = await run(page, { unfiredMin: 1 }, { maxFrames: 30 });
    if (!r.ok) throw new Error('mobile-390 spawn 실패');
    await cap(page, 'mobile-390', 'spawn'); await capView(page, 'mobile-390', 'spawn');
    r = await run(page, { unfiredMaxTimer: 20 }, { maxFrames: 200 }); await cap(page, 'mobile-390', 'mid');
    r = await run(page, { firedTotalMin: 1 }, { maxFrames: 200 }); await cap(page, 'mobile-390', 'strike'); await capView(page, 'mobile-390', 'strike');
    r = await run(page, { firedVisibleMaxTimer: -8 }, { maxFrames: 200 }); await cap(page, 'mobile-390', 'fade');
    await finishScenario(page, 'mobile-390');
  },

  async 'cross-boss'(browser) {
    for (const [bossLabel, key] of [['기어 나이트', 'gearknight'], ['보이드', 'void'], ['미러', 'mirror']]) {
      const { page } = await newPage(browser, { seed: 0x51a7c000 + key.length, fx: true });
      await gotoTitle(page);
      await selectBoss(page, bossLabel, '보통');
      await challengeAndStart(page);
      const r = await page.evaluate(() => window.__vcs.pumpAsync(90));
      await cap(page, `cross-${key}`, 't');
      const digest = await page.evaluate(() => window.__vcs.digest());
      const shell = await page.evaluate(() => window.__vcs.shellState());
      report.scenarios[`cross-${key}`] = { digest, shell, state: r.state };
      await page.context().close();
      console.log(`· ${LABEL} cross-${key}: frames=${digest.frames} digest=${digest.sha256.slice(0, 16)} errors=${shell.errorCount}`);
    }
  },
};

try {
  for (const [id, fn] of Object.entries(SCENARIOS)) {
    if (ONLY && !ONLY.has(id)) continue;
    try { await fn(browser); } catch (e) {
      report.scenarios[id] = { ...(report.scenarios[id] ?? {}), error: String(e && e.stack ? e.stack : e).slice(0, 1500) };
      console.log(`· ${LABEL} ${id}: ERROR ${String(e?.message ?? e).slice(0, 400)}`);
    }
  }
} finally {
  await browser.close();
  server.close();
}

report.summary = { captures: report.captures.length, scenarios: Object.keys(report.scenarios).length, errors: report.consoleErrors.length + report.pageErrors.length };
const outFile = join(OUT, 'result.json');
await writeFile(outFile, `${JSON.stringify(report, null, 2)}\n`);
console.log(`capture ${LABEL}: captures=${report.summary.captures} scenarios=${report.summary.scenarios} consoleErrors=${report.consoleErrors.length} pageErrors=${report.pageErrors.length} failed=${report.failedRequests.length} db=${report.dbRequests.length} writes=${report.dbWrites.length}`);
console.log(`written: ${outFile}`);
