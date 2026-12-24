/**
 * CMD-20261225-006 — 크로노 아레나 정적 배경 캐시: 픽셀·게임 로직 동등성 캡처 하네스.
 *   (소스 무변경 · 로컬 env-less dist 대상 · headless Chromium Playwright)
 *
 * 실행 예:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/chronoCacheEquivalence.mjs --dir dist-baseline --label baseline \
 *        --out docs/data/chrono-cache-cmd006/equiv/baseline
 *   --scenarios impossible-1,practice-hands,... (미지정 시 전체)
 *
 * - 가상 rAF 60Hz(가상 시계 vt + 가상 setTimeout/Date.now) + 고정 시드 Math.random →
 *   같은 tick = 같은 게임 상태·같은 난수 소비. baseline 과 후보를 동일 tick 에서 캡처한다.
 * - 전투 캔버스(480×480) PNG(toDataURL) + SHA-256 + 상태 스냅샷 + 프레임 Canvas 콜 수 + 전 tick 상태 digest.
 * - Canvas 생성 횟수(document.createElement('canvas'))로 캐시 캔버스 수·재사용을 계측한다.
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
const OUT = resolve(args.out ?? join('docs', 'data', 'chrono-cache-cmd006', 'equiv', LABEL));
const PORT = Number(process.env.QA_PORT ?? 4592);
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

/**
 * 페이지 주입 스크립트(가상 시계·시드·상태 읽기·Canvas 콜 계측·자동 회피 봇).
 * CMD-005 감사 하네스의 상태 분류·봇 알고리즘을 가상 rAF 펌프용으로 옮긴 것(게임 소스 무변경).
 */
function INIT_SCRIPT() {
  // ── 고정 시드 Math.random ──
  let __a = 0x9e3779b9 >>> 0;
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
    errors: [], log: [], canvasCreate: 0, otherCreate: 0,
    lastFrame: null, counting: false, frameCalls: 0, frameOps: null,
  };
  window.__vt = vt;

  // ── document.createElement('canvas') 계측(캐시 캔버스 수·재사용) ──
  const nativeCreateElement = document.createElement.bind(document);
  document.createElement = function (tag, ...rest) {
    if (String(tag).toLowerCase() === 'canvas') vt.canvasCreate += 1;
    else vt.otherCreate += 1;
    return nativeCreateElement(tag, ...rest);
  };

  // ── 가상 시계(가상 setTimeout/Date.now/requestAnimationFrame) ──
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

  // ── Canvas 2D 호출 계측(rAF 콜백 실행 중에만) ──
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
      configurable: true,
      enumerable: d.enumerable,
      get: d.get,
      set: function (v) {
        if (vt.counting) { vt.frameCalls += 1; vt.frameOps['set:' + prop] = (vt.frameOps['set:' + prop] || 0) + 1; }
        return d.set.call(this, v);
      },
    });
  }

  // ── React fiber 상태 읽기(읽기 전용) ──
  const classify = (c) => {
    if (!c || typeof c !== 'object') return null;
    if (Array.isArray(c.bullets) && c.boss && c.player && typeof c.tick === 'number' && Array.isArray(c.particles) && 'rampageActive' in c && !c.engine && !c.gk) {
      return { boss: 'chrono', tick: c.tick };
    }
    if (c.gk && c.player && Array.isArray(c.particles) && 'enhancedSlash' in c) {
      return { boss: 'gearknight', tick: c.tick };
    }
    if (c.engine && c.player && Array.isArray(c.patterns)) return { boss: 'void', tick: c.tick };
    if (c.program && typeof c.clock === 'number' && Array.isArray(c.particles) && !c.boss && !c.engine && !c.gk) return { boss: 'mirror', tick: c.tick };
    return null;
  };
  const findRaw = () => {
    const canvas = [...document.querySelectorAll('canvas')].find((c) => c.width === 480 && c.height === 480);
    const anyCanvas = canvas ?? document.querySelector('canvas');
    if (!anyCanvas) return null;
    const fk = Object.keys(anyCanvas).find((k) => k.startsWith('__reactFiber$'));
    if (!fk) return null;
    let root = anyCanvas[fk];
    while (root.return) root = root.return;
    const stack = [root];
    let guard = 0;
    while (stack.length && guard < 4000) {
      guard += 1;
      const f = stack.pop();
      if (!f) continue;
      let hook = f.memoizedState;
      let hidx = 0;
      while (hook && hidx < 200) {
        const ms = hook.memoizedState;
        if (ms && typeof ms === 'object' && ms.current && typeof ms.current === 'object') {
          const s = classify(ms.current);
          if (s) return { ref: ms.current, state: s };
        }
        hook = hook.next;
        hidx += 1;
      }
      if (f.child) stack.push(f.child);
      if (f.sibling) stack.push(f.sibling);
    }
    return null;
  };

  const r3 = (v) => (typeof v === 'number' ? +v.toFixed(3) : v);
  const r2 = (v) => (typeof v === 'number' ? +v.toFixed(2) : v);
  const state = () => {
    const raw = findRaw();
    if (!raw) return null;
    const s = raw.ref;
    if (raw.state.boss === 'chrono') {
      return {
        boss: 'chrono', tick: s.tick, overlay: s.overlay, turn: s.turn,
        hp: s.player.hp, playerHp: s.playerHp, bossHits: s.bossHits, bossHp: s.boss.hp,
        stage: s.stageNo, cycle: s.cycle, attackKind: s.boss.attackKind, patternTick: s.boss.patternTick,
        attackTimer: s.boss.attackTimer, attackDuration: s.boss.attackDuration,
        counterTimer: s.counterTimer, counterConsumed: s.counterConsumed, counterFlash: s.counterFlash, counterSpin: s.counterSpin, counterHold: s.counterHold,
        hurtFlash: s.hurtFlash, rampage: s.rampageActive, rampageStarted: s.rampageStarted, timeReverseTimer: s.timeReverseTimer,
        px: r3(s.player.x), py: r3(s.player.y), invuln: s.player.invuln,
        fx: { shake: s.fx.shake, shakeMax: s.fx.shakeMax, shakeMag: s.fx.shakeMag, flash: s.fx.flash, freeze: s.fx.freeze, waves: s.fx.waves.length },
        bullets: s.bullets.length, blades: s.boss.blades.length, particles: s.particles.length, floats: s.floats.length,
        cycleBanner: s.cycleBanner ? s.cycleBanner.life : null,
      };
    }
    if (raw.state.boss === 'gearknight') {
      return { boss: 'gearknight', tick: s.tick, overlay: s.overlay, hp: s.playerHp, stage: s.stageNo, cycle: s.cycle, attackKind: s.currentKind, segmentTick: s.segmentTick };
    }
    return raw.state;
  };
  const compactLine = () => {
    const raw = findRaw();
    if (!raw) return 'none';
    const s = raw.ref;
    if (raw.state.boss === 'chrono') {
      return JSON.stringify({
        b: 'c', t: s.tick, o: s.overlay, tr: s.turn, hp: s.player.hp, php: s.playerHp, bh: s.bossHits, bhp: s.boss.hp,
        sg: s.stageNo, cy: s.cycle, ak: s.boss.attackKind, pt: s.boss.patternTick, at: s.boss.attackTimer,
        ct: s.counterTimer, cc: s.counterConsumed ? 1 : 0, cf: s.counterFlash, cs: s.counterSpin, ch: s.counterHold,
        hf: s.hurtFlash, ra: s.rampageActive ? 1 : 0, rs: s.rampageStarted ? 1 : 0, trv: s.timeReverseTimer,
        px: r3(s.player.x), py: r3(s.player.y), inv: s.player.invuln,
        fx: [s.fx.shake, s.fx.shakeMax, s.fx.shakeMag, s.fx.flash, s.fx.freeze, s.fx.waves.length],
        bl: s.bullets.map((b) => [r2(b.x), r2(b.y), r3(b.vx), r3(b.vy), b.r, b.kind, b.bounces ?? 0, b.reversed ? 1 : 0]),
        bd: s.boss.blades.map((l) => [l.orientation, r2(l.pos), l.width, l.timer, l.fired ? 1 : 0]),
        pa: s.particles.length, fl: s.floats.map((f) => [f.text, f.life]),
      });
    }
    if (raw.state.boss === 'gearknight') {
      const g = s.gk;
      return JSON.stringify({
        b: 'g', t: s.tick, o: s.overlay, hp: s.playerHp, sg: s.stageNo, cy: s.cycle, ck: s.currentKind, st: s.segmentTick,
        px: r3(s.player.x), py: r3(s.player.y),
        th: (g.thrown || []).map((x) => [r2(x.x), r2(x.y), r3(x.vx), r3(x.vy)]),
        ro: (g.rotors || []).length, sl: (g.slashes || []).length, cg: (g.chainGears || []).length,
        pa: s.particles.length,
      });
    }
    return JSON.stringify(raw.state);
  };

  // ── 프레임 펌프(가상 시계) ──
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
  vt.pumpOne = (log) => {
    vt.now += 1000 / vt.hz;
    vt.runTimers();
    const cbs = [...vt.q.values()];
    vt.q.clear();
    for (const cb of cbs) {
      vt.frameCalls = 0;
      vt.frameOps = {};
      vt.counting = true;
      try { cb(vt.now); } catch (e) { vt.errors.push(String(e && e.stack ? e.stack : e).slice(0, 400)); }
      vt.counting = false;
      if (vt.frameCalls > 0) vt.lastFrame = { calls: vt.frameCalls, ops: vt.frameOps, now: +vt.now.toFixed(3) };
    }
    vt.runTimers();
    if (log) vt.log.push(compactLine());
  };

  // ── 크로노 자동 회피 봇(CMD-005 감사 봇과 동일 알고리즘 · 키 이벤트만 사용) ──
  const bot = { frame: 0, held: new Set(), enabled: false };
  const pressKeys = (want) => {
    for (const k of [...bot.held]) if (!want.has(k)) { window.dispatchEvent(new KeyboardEvent('keyup', { code: k })); bot.held.delete(k); }
    for (const k of want) if (!bot.held.has(k)) { window.dispatchEvent(new KeyboardEvent('keydown', { code: k, cancelable: true })); bot.held.add(k); }
  };
  const botStep = () => {
    const raw = findRaw();
    if (!raw || raw.state.boss !== 'chrono') return;
    const s = raw.ref;
    if (s.overlay === 'playerTurn') {
      pressKeys(new Set());
      if (!s.counterConsumed) {
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', cancelable: true }));
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
      }
      return;
    }
    if (s.overlay !== 'bossTurn') { pressKeys(new Set()); return; }
    bot.frame += 1;
    if (bot.frame % 2 === 0) return;
    const bullets = s.bullets;
    const blades = s.boss.blades || [];
    let best = null;
    const dirs = [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];
    const speed = 2.6;
    for (const [dx, dy] of dirs) {
      const len = Math.hypot(dx, dy);
      const ux = len > 0 ? dx / len : 0;
      const uy = len > 0 ? dy / len : 0;
      let px = s.player.x;
      let py = s.player.y;
      let minClear = 1e9;
      for (let t = 1; t <= 40; t += 1) {
        px = Math.min(466, Math.max(14, px + ux * speed));
        py = Math.min(466, Math.max(14, py + uy * speed));
        for (const b of bullets) {
          const bx = b.x + b.vx * t;
          const by = b.y + b.vy * t;
          if (b.bounces) continue;
          const d = Math.hypot(bx - px, by - py) - (b.r + 7);
          if (d < minClear) minClear = d;
        }
        for (const b of bullets) {
          if (!b.bounces) continue;
          const d = Math.hypot(b.x - px, b.y - py) - (b.r + 7) - 14;
          if (d < minClear) minClear = d;
        }
        for (const l of blades) {
          const active = l.fired ? l.timer > -14 && l.timer <= t : l.timer <= t;
          if (!active) continue;
          const half = l.width / 2 + 7;
          let inBand = false;
          if (l.orientation === 'h') inBand = Math.abs(py - l.pos) < half;
          else if (l.orientation === 'v') inBand = Math.abs(px - l.pos) < half;
          else if (l.orientation === 'd1') inBand = Math.abs(py - px) / Math.SQRT2 < half;
          else inBand = Math.abs(px + py - 480) / Math.SQRT2 < half;
          if (inBand) { const d = -5 + t * 0.1; if (d < minClear) minClear = d; }
        }
        if (minClear < -100) break;
      }
      const wall = Math.min(px, 480 - px, py, 480 - py);
      const score = minClear + Math.min(wall, 40) * 0.02;
      if (!best || score > best.score) best = { score, dx: ux, dy: uy };
    }
    const want = new Set();
    if (best.dx < -0.35) want.add('ArrowLeft');
    if (best.dx > 0.35) want.add('ArrowRight');
    if (best.dy < -0.35) want.add('ArrowUp');
    if (best.dy > 0.35) want.add('ArrowDown');
    pressKeys(want);
  };

  // ── 외부 제어 API ──
  const vcs = {
    findRaw,
    state,
    tick: () => { const raw = findRaw(); return raw ? raw.ref.tick : -1; },
    lastFrame: () => vt.lastFrame,
    canvasCreate: () => vt.canvasCreate,
    resetDigest: () => { vt.log = []; },
    pumpAsync: async (n, opts = {}) => {
      const log = opts.log !== false;
      const botOn = !!opts.bot;
      for (let i = 0; i < n; i += 1) {
        if (botOn) botStep();
        vt.pumpOne(log);
        if (i % 8 === 7) await new Promise((r) => nativeSetTimeout(r, 0));
      }
      return { tick: vcs.tick(), lastFrame: vt.lastFrame };
    },
    digest: async () => {
      const text = vt.log.join('\n');
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      const sha = [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
      return { ticks: vt.log.length, sha256: sha, chars: text.length };
    },
    shellState: () => ({
      pendingRaf: vt.q.size, timers: vt.timers.size, intervals: vt.intervals.size,
      canvasCreate: vt.canvasCreate, otherCreate: vt.otherCreate,
      errors: vt.errors.slice(0, 6), errorCount: vt.errors.length,
      heap: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(2) : null,
      canvases: [...document.querySelectorAll('canvas')].map((c) => ({ w: c.width, h: c.height, cssW: Math.round(c.getBoundingClientRect().width), cssH: Math.round(c.getBoundingClientRect().height) })),
      dpr: window.devicePixelRatio, viewport: { w: window.innerWidth, h: window.innerHeight },
    }),
  };
  window.__vcs = vcs;
}

const server = await startServer();
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
await mkdir(OUT, { recursive: true });

const report = {
  label: LABEL, distDir: DIR, generatedAt: new Date().toISOString(),
  method: '가상 rAF 60Hz + 가상 시계(setTimeout/Date.now) + 고정 시드 Math.random · 캔버스 480×480 PNG · 동일 tick 캡처',
  captures: [], scenarios: {}, consoleErrors: [], pageErrors: [], failedRequests: [], dbRequests: [], dbWrites: [],
};
// 같은 label 로 시나리오를 나눠 실행할 때 기존 결과를 유지하고 이번 실행 시나리오만 교체·병합한다.
{
  let prev = null;
  try { prev = JSON.parse(await readFile(join(OUT, 'result.json'), 'utf8')); } catch { /* first run */ }
  if (prev) {
    const runIds = ONLY ? ONLY : null;
    report.captures = (prev.captures ?? []).filter((c) => !(runIds ? runIds.has(c.scenario) : true));
    for (const [k, v] of Object.entries(prev.scenarios ?? {})) {
      if (!(runIds ? runIds.has(k) : true)) report.scenarios[k] = v;
    }
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function gotoTitle(page, base) {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 30000 });
  await sleep(80);
}
async function selectBossDifficulty(page, bossName, difficultyLabel) {
  await page.getByRole('button', { name: /보스 변경/ }).click();
  const card = page.locator('button', { hasText: bossName }).first();
  await card.scrollIntoViewIfNeeded();
  await card.click();
  await sleep(80);
  if (difficultyLabel) {
    await page.getByRole('button', { name: new RegExp(difficultyLabel) }).first().click();
    await sleep(60);
  }
}
async function challengeAndStart(page, startLabel = /전투 시작/) {
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  const start = page.getByRole('button', { name: startLabel }).first();
  await start.waitFor({ timeout: 20000 });
  await sleep(60);
  await start.click();
  await sleep(30);
}
async function openPractice(page, base, { patternLabel, tier = '강화형' }) {
  await gotoTitle(page, base);
  await page.getByRole('button', { name: /패턴 연습/ }).click();
  await page.getByRole('heading', { name: '패턴 연습' }).waitFor({ timeout: 10000 });
  await page.getByRole('button', { name: '크로노', exact: true }).click();
  await sleep(80);
  await page.locator('button', { hasText: patternLabel }).first().click();
  await sleep(60);
  await page.getByRole('button', { name: new RegExp(tier) }).first().click();
  const start = page.getByRole('button', { name: /전투 시작|연습 시작/ }).first();
  await start.waitFor({ timeout: 20000 });
  await sleep(60);
  await start.click();
  await sleep(30);
}

let seq = 0;
async function capture(page, scenario, tickWanted) {
  const info = await page.evaluate(() => {
    const vcs = window.__vcs;
    const canvas = [...document.querySelectorAll('canvas')].find((c) => c.width === 480 && c.height === 480);
    if (!canvas) return { error: 'battle canvas not found', canvases: [...document.querySelectorAll('canvas')].map((c) => ({ w: c.width, h: c.height })) };
    const ctx = canvas.getContext('2d');
    const img = ctx.getImageData(0, 0, 480, 480).data;
    let nonTransparent = 0; let sumR = 0; let sumG = 0; let sumB = 0;
    for (let i = 0; i < img.length; i += 4) { if (img[i + 3] > 0) { nonTransparent += 1; sumR += img[i]; sumG += img[i + 1]; sumB += img[i + 2]; } }
    return {
      dataUrl: canvas.toDataURL('image/png'), canvasW: canvas.width, canvasH: canvas.height,
      nonTransparent, sumRGB: [sumR, sumG, sumB],
      state: vcs.state(), lastFrame: vcs.lastFrame(), canvasCreate: vcs.canvasCreate(),
    };
  });
  if (info.error) throw new Error(`capture failed: ${scenario}/${tickWanted}: ${JSON.stringify(info)}`);
  const buf = Buffer.from(info.dataUrl.split(',')[1], 'base64');
  const name = `${scenario}-t${String(tickWanted).padStart(4, '0')}.png`;
  const file = join(OUT, name);
  await writeFile(file, buf);
  seq += 1;
  const cap = {
    id: seq, scenario, tickWanted, tick: info.state ? info.state.tick : null, file: `docs/data/chrono-cache-cmd006/equiv/${LABEL}/${name}`,
    pngSha256: createHash('sha256').update(buf).digest('hex'), pngBytes: buf.length,
    canvasW: info.canvasW, canvasH: info.canvasH, nonTransparent: info.nonTransparent, sumRGB: info.sumRGB,
    frameCalls: info.lastFrame ? info.lastFrame.calls : null, frameOps: info.lastFrame ? info.lastFrame.ops : null,
    canvasCreate: info.canvasCreate, state: info.state,
  };
  report.captures.push(cap);
  return cap;
}

async function newPage(browser, { env = 'desktop', storage = null } = {}) {
  const cfg = env === 'mobile390'
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' }
    : env === 'mobile320'
      ? { viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' }
      : { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false };
  const context = await browser.newContext(cfg);
  const page = await context.newPage();
  const tag = `[${env}]`;
  page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(`${tag} ${m.text().slice(0, 300)}`); });
  page.on('pageerror', (e) => report.pageErrors.push(`${tag} ${String(e).slice(0, 300)}`));
  page.on('request', (req) => {
    const url = req.url();
    if (/supabase|clock_tower_records|\/rest\/v1\//.test(url)) {
      report.dbRequests.push(`${tag} ${req.method()} ${url.split('/rest/v1/')[1]?.slice(0, 80)}`);
      if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method())) report.dbWrites.push(`${tag} ${req.method()} ${url}`);
    }
  });
  page.on('response', (res) => { if (res.status() >= 400 && !res.url().endsWith('favicon.svg')) report.failedRequests.push(`${tag} ${res.request().method()} ${res.url()} -> ${res.status()}`); });
  await page.addInitScript(INIT_SCRIPT);
  return { context, page };
}

const base = `http://127.0.0.1:${PORT}/BBS/`;

async function pumpTo(page, target) {
  const cur = await page.evaluate(() => window.__vcs.tick());
  if (target > cur) await page.evaluate(async (n) => { await window.__vcs.pumpAsync(n); }, target - cur);
  return page.evaluate(() => window.__vcs.tick());
}

/** tick 목록으로 캡처(오름차순). */
async function captureAt(page, scenario, ticks) {
  const wanted = [...ticks].sort((a, b) => a - b);
  for (const t of wanted) {
    const cur = await pumpTo(page, t);
    if (cur !== t) throw new Error(`tick mismatch ${scenario}: wanted ${t}, got ${cur}`);
    await capture(page, scenario, t);
  }
}

async function finishScenario(page, scenarioId, extra = {}) {
  const digest = await page.evaluate(() => window.__vcs.digest());
  const shell = await page.evaluate(() => window.__vcs.shellState());
  report.scenarios[scenarioId] = { ...extra, digest, shell };
  await page.context().close();
  console.log(`· ${LABEL} ${scenarioId}: captures=${report.captures.filter((c) => c.scenario === scenarioId).length} ticks=${digest.ticks} digest=${digest.sha256.slice(0, 16)} canvasCreate=${shell.canvasCreate} errors=${shell.errorCount} heap=${shell.heap}`);
}

const SCENARIOS = {
  async 'impossible-1'(browser) {
    const { page } = await newPage(browser, { env: 'desktop' });
    await gotoTitle(page, base);
    await selectBossDifficulty(page, '크로노', '불가능');
    await challengeAndStart(page);
    await captureAt(page, 'impossible-1', [1, 2, 3, 4, 5, 30, 60, 61, 120, 179, 180, 181, 239, 240, 241, 299, 300, 360, 420, 480, 540, 598, 599, 600, 601, 660, 720]);
    await finishScenario(page, 'impossible-1');
  },
  async 'normal-4difficulties'(browser) {
    for (const d of ['쉬움', '보통', '어려움']) {
      const { page } = await newPage(browser, { env: 'desktop' });
      await gotoTitle(page, base);
      await selectBossDifficulty(page, '크로노', d);
      await challengeAndStart(page);
      await captureAt(page, `normal-${d}`, [1, 30, 120, 260]);
      await finishScenario(page, `normal-${d}`);
    }
  },
  async 'practice-patterns'(browser) {
    for (const [id, label] of [['practice-hands', '시곗바늘'], ['practice-radial', '방사형 탄막'], ['practice-hourglass', '모래시계'], ['practice-blades', '검격 레이저']]) {
      const { page } = await newPage(browser, { env: 'desktop' });
      await openPractice(page, base, { patternLabel: label });
      await captureAt(page, id, [1, 30, 60, 150, 300]);
      await finishScenario(page, id);
    }
  },
  async 'hit-shake'(browser) {
    const { page } = await newPage(browser, { env: 'desktop' });
    await gotoTitle(page, base);
    await selectBossDifficulty(page, '크로노', '불가능');
    await challengeAndStart(page);
    // 피격(=흔들림 시작)까지 대기: 정지 상태로는 맞지 않아 위쪽으로 이동(ArrowUp)해 탄막에 진입한다.
    await page.evaluate(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowUp', cancelable: true })); });
    let hitTick = -1;
    for (let i = 0; i < 900 && hitTick < 0; i += 1) {
      await page.evaluate(() => window.__vcs.pumpAsync(1));
      const st = await page.evaluate(() => window.__vcs.state());
      if (st && st.hp < 5) hitTick = st.tick;
      if (st && st.overlay === 'defeat') break;
    }
    await page.evaluate(() => { window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowUp' })); });
    if (hitTick < 0) throw new Error('hit-shake: 피격을 감지하지 못함');
    // 피격 전후 프레임 캡처(흔들림·피격 플래시·무적 점멸) — 현재 tick(hitTick) 이후부터.
    const curTick = await page.evaluate(() => window.__vcs.tick());
    const ticks = [hitTick - 1, hitTick, hitTick + 1, hitTick + 2, hitTick + 3, hitTick + 4, hitTick + 5, hitTick + 6, hitTick + 7, hitTick + 8, hitTick + 12, hitTick + 30];
    await captureAt(page, 'hit-shake', ticks.filter((t) => t >= 1 && t >= curTick));
    await finishScenario(page, 'hit-shake', { hitTick });
  },
  async 'counter-window'(browser) {
    const { page } = await newPage(browser, { env: 'desktop' });
    await gotoTitle(page, base);
    await selectBossDifficulty(page, '크로노', '불가능');
    await challengeAndStart(page);
    // playerTurn 도달 대기(불가능 1단계 = 540프레임 창)
    let cur = 0;
    for (let i = 0; i < 60; i += 1) {
      await page.evaluate(() => window.__vcs.pumpAsync(10));
      cur = await page.evaluate(() => window.__vcs.tick());
      const st = await page.evaluate(() => window.__vcs.state());
      if (st.overlay === 'playerTurn') break;
    }
    const ptState = await page.evaluate(() => window.__vcs.state());
    if (ptState.overlay !== 'playerTurn') throw new Error('counter-window: playerTurn 미도달');
    const startTick = ptState.tick;
    // 반격 창: 시작 +0..+3, +30, +60, +90 (타이머 카운트다운 텍스트)
    await captureAt(page, 'counter-window', [startTick, startTick + 1, startTick + 2, startTick + 3, startTick + 30, startTick + 60, startTick + 90]);
    // Space 반격 → dealDamageToBoss → counterFlash/counterSpin/shake + scheduleNextAttack(900ms 가상 타이머)
    await page.evaluate(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', cancelable: true }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
    });
    const afterSpace = await page.evaluate(() => window.__vcs.state());
    const spaceTick = afterSpace.tick;
    await captureAt(page, 'counter-window', [spaceTick + 1, spaceTick + 2, spaceTick + 3, spaceTick + 5, spaceTick + 10, spaceTick + 20, spaceTick + 40, spaceTick + 53, spaceTick + 54, spaceTick + 55, spaceTick + 60, spaceTick + 80, spaceTick + 120]);
    await finishScenario(page, 'counter-window', { startTick, spaceTick, afterSpace });
  },
  async 'rampage'(browser) {
    const { page } = await newPage(browser, { env: 'desktop' });
    await gotoTitle(page, base);
    await selectBossDifficulty(page, '크로노', '불가능');
    await challengeAndStart(page);
    // 봇으로 1~4단계+반격 3회 통과 → 최종 폭주 진입(patternTick >= 1) 대기
    let reached = false;
    for (let i = 0; i < 500 && !reached; i += 1) {
      await page.evaluate(() => window.__vcs.pumpAsync(10, { bot: true }));
      const st = await page.evaluate(() => window.__vcs.state());
      if (st && st.rampage && st.patternTick >= 1) reached = true;
      if (st && (st.overlay === 'defeat' || st.overlay === 'victory')) break;
    }
    const st0 = await page.evaluate(() => window.__vcs.state());
    if (!st0 || !st0.rampage) throw new Error(`rampage: 폭주 도달 실패 ${JSON.stringify(st0)}`);
    const pt0 = st0.patternTick;
    const baseTick = st0.tick;
    // 폭주: 예열(0~120) · 진행(붉은 테두리·4콤보) — patternTick 기준 캡처
    const wantPt = [1, 30, 60, 90, 119, 120, 121, 150, 240, 360, 480, 600, 720];
    for (const pt of wantPt) {
      const need = baseTick + (pt - pt0);
      const curTick = await page.evaluate(() => window.__vcs.tick());
      if (need > curTick) await page.evaluate(async (n) => { await window.__vcs.pumpAsync(n, { bot: true }); }, need - curTick);
      const cur = await page.evaluate(() => window.__vcs.state());
      if (!cur || cur.overlay !== 'bossTurn' || !cur.rampage) { console.log(`  (rampage ended before patternTick ${pt}: overlay=${cur && cur.overlay} hp=${cur && cur.hp} tick=${cur && cur.tick})`); break; }
      await capture(page, 'rampage', cur.tick);
    }
    await finishScenario(page, 'rampage', { rampageEntry: st0 });
  },
  async 'reentry'(browser) {
    const { page } = await newPage(browser, { env: 'desktop' });
    await gotoTitle(page, base);
    await selectBossDifficulty(page, '크로노', '불가능');
    await challengeAndStart(page);
    await captureAt(page, 'reentry-first', [1, 60, 120]);
    const create1 = await page.evaluate(() => window.__vcs.canvasCreate());
    // 타이틀로 → 재진입
    await page.getByRole('button', { name: /^타이틀로$/ }).first().click();
    await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 15000 });
    await sleep(100);
    await challengeAndStart(page);
    const create2 = await page.evaluate(() => window.__vcs.canvasCreate());
    await captureAt(page, 'reentry-second', [1, 60, 120, 240]);
    await finishScenario(page, 'reentry', { canvasCreateFirst: create1, canvasCreateSecond: create2 });
  },
  async 'effects-off'(browser) {
    const { context, page } = await newPage(browser, { env: 'desktop' });
    await gotoTitle(page, base);
    await page.evaluate(() => { localStorage.setItem('clocktower.settings.v1', JSON.stringify({ joystickMode: 'auto', screenEffects: false })); });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 30000 });
    await selectBossDifficulty(page, '크로노', '불가능');
    await challengeAndStart(page);
    await captureAt(page, 'effects-off', [1, 60, 180, 360, 540, 600]);
    await finishScenario(page, 'effects-off');
    void context;
  },
  async 'mobile-320'(browser) {
    const { page } = await newPage(browser, { env: 'mobile320' });
    await gotoTitle(page, base);
    await selectBossDifficulty(page, '크로노', '불가능');
    await challengeAndStart(page);
    await captureAt(page, 'mobile-320', [1, 60, 180, 360]);
    await finishScenario(page, 'mobile-320');
  },
  async 'mobile-390'(browser) {
    const { page } = await newPage(browser, { env: 'mobile390' });
    await gotoTitle(page, base);
    await selectBossDifficulty(page, '크로노', '불가능');
    await challengeAndStart(page);
    await captureAt(page, 'mobile-390', [1, 60, 180, 360]);
    await finishScenario(page, 'mobile-390');
  },
  async 'endless'(browser) {
    const { page } = await newPage(browser, { env: 'desktop' });
    await gotoTitle(page, base);
    await selectBossDifficulty(page, '크로노', '무한');
    await challengeAndStart(page);
    await captureAt(page, 'endless', [1, 60, 120, 180, 240, 300, 360, 420, 480]);
    await finishScenario(page, 'endless');
  },
  async 'gearknight-check'(browser) {
    const { page } = await newPage(browser, { env: 'desktop' });
    await page.goto(`${base}?playtest=12`, { waitUntil: 'domcontentloaded' });
    const start = page.getByRole('button', { name: '전투 시작' }).first();
    await start.waitFor({ timeout: 30000 });
    await sleep(80);
    await start.click();
    await sleep(30);
    await captureAt(page, 'gearknight-check', [1, 60, 180]);
    await finishScenario(page, 'gearknight-check');
  },
};

try {
  for (const [id, fn] of Object.entries(SCENARIOS)) {
    if (ONLY && !ONLY.has(id)) continue;
    try {
      await fn(browser);
    } catch (e) {
      report.scenarios[id] = { ...(report.scenarios[id] ?? {}), error: String(e && e.stack ? e.stack : e).slice(0, 1200) };
      console.log(`· ${LABEL} ${id}: ERROR ${String(e?.message ?? e).slice(0, 300)}`);
    }
  }
} finally {
  await browser.close();
  server.close();
}

report.summary = { captures: report.captures.length, scenarios: Object.keys(report.scenarios).length, errors: report.consoleErrors.length + report.pageErrors.length };
const outFile = join(OUT, 'result.json');
await writeFile(outFile, `${JSON.stringify(report, null, 2)}\n`);
console.log(`equivalence capture ${LABEL}: captures=${report.summary.captures} scenarios=${report.summary.scenarios} consoleErrors=${report.consoleErrors.length} pageErrors=${report.pageErrors.length} failed=${report.failedRequests.length} db=${report.dbRequests.length} writes=${report.dbWrites.length}`);
console.log(`written: ${outFile}`);
