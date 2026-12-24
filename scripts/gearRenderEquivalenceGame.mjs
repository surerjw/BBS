/**
 * CMD-20261225-008 P3-b — 기어 나이트 전체 게임 동등성 캡처 하네스 (소스 무변경 · 로컬 env-less dist 대상).
 *   가상 rAF 60Hz + 가상 시계(setTimeout/Date.now) + 고정 시드 Math.random → 같은 pump = 같은 tick·같은 난수 소비.
 *   전투 캔버스 480×480 PNG + RGBA SHA-256, 상태 스냅샷, 전 tick 상태 digest, 프레임 Canvas 콜 수,
 *   타이틀 초상 캔버스(기어 나이트 선택) 픽셀과 캔버스 생성 수를 기록한다.
 *
 * 실행 예:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/gearRenderEquivalenceGame.mjs --dir dist-baseline --label baseline \
 *        --out docs/data/gearknight-raster-cmd010/equiv-game/baseline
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
const OUT = resolve(args.out ?? join('docs', 'data', 'gearknight-raster-cmd010', 'equiv-game', LABEL));
const PORT = Number(process.env.QA_PORT ?? 4595);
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
    errors: [], log: [], canvasCreate: 0,
    lastFrame: null, counting: false, frameCalls: 0, frameOps: null,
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
    if (Array.isArray(c.bullets) && c.boss && c.player && typeof c.tick === 'number' && Array.isArray(c.particles) && 'rampageActive' in c && !c.engine && !c.gk) return { boss: 'chrono', tick: c.tick };
    if (c.gk && c.player && Array.isArray(c.particles) && 'enhancedSlash' in c) return { boss: 'gearknight', tick: c.tick };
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
        hook = hook.next; hidx += 1;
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
    if (raw.state.boss === 'gearknight') {
      const g = s.gk;
      return {
        boss: 'gearknight', tick: s.tick, overlay: s.overlay, turn: s.turn, hp: s.playerHp, stage: s.stageNo, cycle: s.cycle,
        kind: s.currentKind, segmentTick: s.segmentTick, attackTimer: s.boss.attackTimer, patternTick: s.boss.patternTick,
        bossHits: s.bossHits, rampage: !!s.rampageActive, rampageTick: s.rampageTick, rampagePhase: s.rampagePhase,
        enhancedSlash: !!s.enhancedSlash, enhancedThrow: !!s.enhancedThrow, counterTimer: s.counterTimer,
        hurtFlash: s.hurtFlash, px: r3(s.player.x), py: r3(s.player.y), invuln: s.player.invuln, keys: s.keys ? s.keys.size : 0,
        fx: { shake: r3(s.fx.shake), flash: r3(s.fx.flash), freeze: s.fx.freeze, waves: s.fx.waves.length },
        thrown: (g.thrown || []).map((x) => [r2(x.x), r2(x.y), r3(x.vx), r3(x.vy), x.r, r3(x.spin), x.returning ? 1 : 0, x.returning ? r3(x.returnAngle ?? 0) : 0, x.age]),
        rotors: (g.rotors || []).map((x) => [r2(x.cx), r2(x.cy), r3(x.vx), x.outerR, x.teeth, r3(x.angle), r3(x.spinSpeed), x.gapDeg, x.armWidth]),
        slashes: (g.slashes || []).map((x) => [x.orientation, r2(x.pos), x.width, x.windup, x.residue, x.fired ? 1 : 0, x.echo ? 1 : 0]),
        chainGears: (g.chainGears || []).map((x) => [r2(x.x), r2(x.y), r3(x.vx), x.r, r3(x.angle), x.engaged ? 1 : 0, x.shotsFired ? 1 : 0, x.engageAt, x.shots, x.active ? 1 : 0]),
        particles: s.particles.length, floats: s.floats.map((f) => [f.text, f.life]),
        cycleBanner: s.cycleBanner ? [s.cycleBanner.text, s.cycleBanner.life, s.cycleBanner.maxLife] : null,
      };
    }
    return raw.state;
  };
  const compactLine = () => {
    const raw = findRaw();
    if (!raw) return 'none';
    if (raw.state.boss !== 'gearknight') return JSON.stringify(raw.state);
    const s = raw.ref; const g = s.gk;
    return JSON.stringify({
      b: 'g', t: s.tick, o: s.overlay, hp: s.playerHp, sg: s.stageNo, cy: s.cycle, ck: s.currentKind, st: s.segmentTick,
      at: s.boss.attackTimer, pt: s.boss.patternTick, bh: s.bossHits, ra: s.rampageActive ? 1 : 0, rt: s.rampageTick, rp: s.rampagePhase,
      es: s.enhancedSlash ? 1 : 0, et: s.enhancedThrow ? 1 : 0, ct: s.counterTimer, hf: s.hurtFlash,
      px: r3(s.player.x), py: r3(s.player.y), inv: s.player.invuln, keys: s.keys ? [...s.keys].sort().join(',') : '',
      fx: [r3(s.fx.shake), r3(s.fx.flash), s.fx.freeze, s.fx.waves.length],
      th: g.thrown.map((x) => [r2(x.x), r2(x.y), r3(x.vx), r3(x.vy), x.r, r3(x.spin), x.returning ? 1 : 0, r3(x.returnAngle ?? 0), x.age]),
      ro: g.rotors.map((x) => [r2(x.cx), r2(x.cy), r3(x.vx), x.outerR, x.teeth, r3(x.angle), r3(x.spinSpeed), x.gapDeg, x.armWidth]),
      sl: g.slashes.map((x) => [x.orientation, r2(x.pos), x.width, x.windup, x.residue, x.fired ? 1 : 0, x.echo ? 1 : 0]),
      cg: g.chainGears.map((x) => [r2(x.x), r2(x.y), r3(x.vx), x.r, r3(x.angle), x.engaged ? 1 : 0, x.shotsFired ? 1 : 0, x.engageAt, x.shots, x.active ? 1 : 0]),
      pa: s.particles.length, fl: s.floats.map((f) => [f.text, f.life]), cb: s.cycleBanner ? [s.cycleBanner.text, s.cycleBanner.life] : null,
    });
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
  vt.pumpOne = (log) => {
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
    if (log) vt.log.push(compactLine());
  };

  const pressKeys = (want) => {
    const held = window.__held || (window.__held = new Set());
    for (const k of [...held]) if (!want.has(k)) { window.dispatchEvent(new KeyboardEvent('keyup', { code: k })); held.delete(k); }
    for (const k of want) if (!held.has(k)) { window.dispatchEvent(new KeyboardEvent('keydown', { code: k, cancelable: true })); held.add(k); }
  };
  // 기어 나이트 자동 회피(간단): 가장 가까운 탄환/회전기어/검격 띠에서 멀어지는 방향 (2틱마다 결정)
  let botFrame = 0;
  const botStep = () => {
    const raw = findRaw();
    if (!raw || raw.state.boss !== 'gearknight') return;
    const s = raw.ref;
    if (s.overlay === 'playerTurn') { pressKeys(new Set()); return; }
    if (s.overlay !== 'bossTurn') { pressKeys(new Set()); return; }
    botFrame += 1;
    if (botFrame % 2 === 0) return;
    const g = s.gk;
    const dirs = [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];
    const speed = 2.6;
    let best = null;
    for (const [dx, dy] of dirs) {
      const len = Math.hypot(dx, dy); const ux = len ? dx / len : 0; const uy = len ? dy / len : 0;
      let px = s.player.x; let py = s.player.y; let minClear = 1e9;
      for (let t = 1; t <= 30; t += 1) {
        px = Math.min(466, Math.max(14, px + ux * speed)); py = Math.min(466, Math.max(14, py + uy * speed));
        for (const b of g.thrown) {
          const d = Math.hypot(b.x + b.vx * t - px, b.y + b.vy * t - py) - (b.r + 7);
          if (d < minClear) minClear = d;
        }
        for (const r of g.rotors) {
          const d = Math.hypot(r.cx + r.vx * t - px, r.cy - py) - (r.outerR + 7);
          if (d < minClear && d > -40) minClear = Math.min(minClear, d < 0 ? d * 0 + 1 : d);
        }
        for (const sl of g.slashes) {
          const half = sl.width / 2 + 7;
          const active = sl.fired ? sl.residue + t > 0 : sl.windup <= t;
          if (!active) continue;
          const inBand = sl.orientation === 'h' ? Math.abs(py - sl.pos) < half : Math.abs(px - sl.pos) < half;
          if (inBand && t <= (sl.fired ? sl.residue + 2 : sl.windup + 2)) { const d = -2 + t * 0.1; if (d < minClear) minClear = d; }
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

  const vcs = {
    findRaw,
    state,
    tick: () => { const raw = findRaw(); return raw ? raw.ref.tick : -1; },
    lastFrame: () => vt.lastFrame,
    canvasCreate: () => vt.canvasCreate,
    pumpAsync: async (n, opts = {}) => {
      const log = opts.log !== false; const botOn = !!opts.bot;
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
    resetDigest: () => { vt.log = []; },
    shellState: () => ({
      pendingRaf: vt.q.size, timers: vt.timers.size, intervals: vt.intervals.size,
      canvasCreate: vt.canvasCreate, errors: vt.errors.slice(0, 6), errorCount: vt.errors.length,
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
  method: '가상 rAF 60Hz + 가상 시계 + 고정 시드 Math.random · 480×480 PNG/ RGBA SHA-256 · 동일 tick 캡처 · 기어 나이트 전용 시나리오',
  captures: [], scenarios: {}, consoleErrors: [], pageErrors: [], failedRequests: [], dbRequests: [], dbWrites: [], titlePortrait: [],
};
{
  let prev = null;
  try { prev = JSON.parse(await readFile(join(OUT, 'result.json'), 'utf8')); } catch { /* first */ }
  if (prev) {
    const runIds = ONLY ? ONLY : null;
    const groupOf = (scenario) => scenario.replace(/-first$|-second$/, '');
    report.captures = (prev.captures ?? []).filter((c) => !(runIds ? runIds.has(groupOf(c.scenario)) : true));
    for (const [k, v] of Object.entries(prev.scenarios ?? {})) if (!(runIds ? runIds.has(k) : true)) report.scenarios[k] = v;
    report.titlePortrait = (prev.titlePortrait ?? []).filter((c) => !(runIds ? runIds.has(c.scenario) : true));
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function gotoTitle(page, base) {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 30000 });
  await sleep(60);
}
async function selectBoss(page, bossName, difficultyLabel, modeLabel = null) {
  await page.getByRole('button', { name: /보스 변경/ }).click();
  const card = page.locator('button', { hasText: bossName }).first();
  await card.scrollIntoViewIfNeeded(); await card.click(); await sleep(60);
  if (difficultyLabel) { await page.getByRole('button', { name: new RegExp(difficultyLabel) }).first().click(); await sleep(50); }
  if (modeLabel) { await page.getByRole('button', { name: new RegExp(modeLabel) }).first().click(); await sleep(50); }
}
async function challengeAndStart(page) {
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  const start = page.getByRole('button', { name: /전투 시작/ }).first();
  await start.waitFor({ timeout: 20000 }); await sleep(50); await start.click(); await sleep(20);
}
async function openGearPractice(page, base, patternLabel, tier) {
  await gotoTitle(page, base);
  await page.getByRole('button', { name: /패턴 연습/ }).click();
  await page.getByRole('heading', { name: '패턴 연습' }).waitFor({ timeout: 10000 });
  await page.getByRole('button', { name: '기어 나이트', exact: true }).click(); await sleep(60);
  await page.locator('button', { hasText: patternLabel }).first().click(); await sleep(50);
  await page.getByRole('button', { name: new RegExp(tier) }).first().click(); await sleep(40);
  const start = page.getByRole('button', { name: /전투 시작|연습 시작/ }).first();
  await start.waitFor({ timeout: 20000 }); await sleep(50); await start.click(); await sleep(20);
}
async function gotoPlaytest(page, base, v) {
  await page.goto(`${base}?playtest=${v}`, { waitUntil: 'domcontentloaded' });
  const start = page.getByRole('button', { name: '전투 시작' }).first();
  await start.waitFor({ timeout: 30000 }); await sleep(60); await start.click(); await sleep(20);
}

let seq = 0;
async function capture(page, scenario, tickWanted) {
  const info = await page.evaluate(() => {
    const vcs = window.__vcs;
    const canvas = [...document.querySelectorAll('canvas')].find((c) => c.width === 480 && c.height === 480);
    if (!canvas) return { error: 'battle canvas not found' };
    const ctx = canvas.getContext('2d');
    const img = ctx.getImageData(0, 0, 480, 480).data;
    let nonTransparent = 0; let sumR = 0; let sumG = 0; let sumB = 0;
    for (let i = 0; i < img.length; i += 4) { if (img[i + 3] > 0) { nonTransparent += 1; sumR += img[i]; sumG += img[i + 1]; sumB += img[i + 2]; } }
    return { dataUrl: canvas.toDataURL('image/png'), canvasW: canvas.width, canvasH: canvas.height, nonTransparent, sumRGB: [sumR, sumG, sumB], state: vcs.state(), lastFrame: vcs.lastFrame(), canvasCreate: vcs.canvasCreate() };
  });
  if (info.error) throw new Error(`capture failed: ${scenario}/${tickWanted}: ${JSON.stringify(info)}`);
  const buf = Buffer.from(info.dataUrl.split(',')[1], 'base64');
  const name = `${scenario}-t${String(tickWanted).padStart(4, '0')}.png`;
  await writeFile(join(OUT, name), buf);
  seq += 1;
  const cap = {
    id: seq, scenario, tickWanted, tick: info.state ? info.state.tick : null, file: `docs/data/gearknight-raster-cmd010/equiv-game/${LABEL}/${name}`,
    pngSha256: createHash('sha256').update(buf).digest('hex'), pngBytes: buf.length, canvasW: info.canvasW, canvasH: info.canvasH,
    nonTransparent: info.nonTransparent, sumRGB: info.sumRGB,
    frameCalls: info.lastFrame ? info.lastFrame.calls : null, frameOps: info.lastFrame ? info.lastFrame.ops : null,
    canvasCreate: info.canvasCreate, state: info.state,
  };
  report.captures.push(cap);
  return cap;
}

async function captureTitlePortrait(page, scenario, labels) {
  const info = await page.evaluate(async (labels) => {
    const out = [];
    const vcs = window.__vcs;
    const canvas = [...document.querySelectorAll('canvas')].find((c) => !(c.width === 480 && c.height === 480));
    if (!canvas) return { error: 'title portrait canvas not found', canvases: [...document.querySelectorAll('canvas')].map((c) => [c.width, c.height]) };
    let raf = 0;
    const cur = vcs.tick();
    // 가상 rAF pump로 타이틀 초상 애니메이션 프레임을 진행하며 캡처
    await vcs.pumpAsync(0);
    for (const [i, n] of labels.entries()) {
      await vcs.pumpAsync(n - (i === 0 ? 0 : labels[i - 1]));
      const ctx = canvas.getContext('2d');
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let nonTransparent = 0; let sum = 0;
      for (let k = 0; k < img.length; k += 4) { if (img[k + 3] > 0) { nonTransparent += 1; sum += img[k] + img[k + 1] + img[k + 2]; } }
      const buf = await crypto.subtle.digest('SHA-256', img);
      out.push({ frames: n, w: canvas.width, h: canvas.height, dataUrl: canvas.toDataURL('image/png'), rgbaSha256: [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join(''), nonTransparent, sumRGB: sum });
    }
    return { out, cur, canvases: [...document.querySelectorAll('canvas')].map((c) => [c.width, c.height, Math.round(c.getBoundingClientRect().width), Math.round(c.getBoundingClientRect().height)]) };
  }, labels);
  if (info.error) throw new Error(`title portrait failed: ${JSON.stringify(info)}`);
  for (const [i, r] of info.out.entries()) {
    const buf = Buffer.from(r.dataUrl.split(',')[1], 'base64');
    const name = `title-${scenario}-f${labels[i]}.png`;
    await writeFile(join(OUT, name), buf);
    report.titlePortrait.push({ scenario, frames: labels[i], w: r.w, h: r.h, file: `docs/data/gearknight-raster-cmd010/equiv-game/${LABEL}/${name}`, pngSha256: createHash('sha256').update(buf).digest('hex'), rgbaSha256: r.rgbaSha256, nonTransparent: r.nonTransparent, sumRGB: r.sumRGB, canvases: info.canvases });
  }
}

async function newPage(browser, { env = 'desktop' } = {}) {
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
async function captureAt(page, scenario, ticks) {
  for (const t of [...ticks].sort((a, b) => a - b)) {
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

const PRACTICE = [
  ['practice-throw-basic', '기어 던지기', '기본형', [1, 40, 80, 120, 180, 240, 320]],
  ['practice-throw-enhanced', '기어 던지기', '강화형', [1, 40, 80, 120, 180, 240, 320]],
  ['practice-rotor-basic', '회전기어', '기본형', [1, 30, 60, 100, 150, 200, 260]],
  ['practice-rotor-enhanced', '회전기어', '강화형', [1, 30, 60, 100, 150, 200, 260]],
  ['practice-slash-basic', '검격', '기본형', [1, 20, 36, 40, 48, 60, 80, 100, 140, 200]],
  ['practice-slash-enhanced', '검격', '강화형', [1, 20, 36, 48, 60, 80, 100, 120, 140, 160, 180, 220, 260, 300]],
  ['practice-chain-basic', '기어 톱니', '기본형', [1, 30, 60, 90, 120, 160, 200]],
  ['practice-chain-enhanced', '기어 톱니', '강화형', [1, 30, 60, 90, 120, 160, 200]],
];

const SCENARIOS = {
  ...Object.fromEntries(PRACTICE.map(([id, label, tier, ticks]) => [id, async (browser) => {
    const { page } = await newPage(browser);
    await openGearPractice(page, base, label, tier);
    await captureAt(page, id, ticks);
    await finishScenario(page, id);
  }])),
  async 'playtest-8'(browser) {
    const { page } = await newPage(browser);
    await gotoPlaytest(page, base, 8);
    await captureAt(page, 'playtest-8', [1, 2, 10, 20, 40, 58, 61, 90, 120, 180, 240, 300, 360]);
    await finishScenario(page, 'playtest-8');
  },
  async 'playtest-10'(browser) {
    const { page } = await newPage(browser);
    await gotoPlaytest(page, base, 10);
    await captureAt(page, 'playtest-10', [1, 10, 40, 61, 120, 200, 300, 400, 480]);
    await finishScenario(page, 'playtest-10');
  },
  async 'playtest-12'(browser) {
    const { page } = await newPage(browser);
    await gotoPlaytest(page, base, 12);
    await captureAt(page, 'playtest-12', [1, 10, 40, 61, 100, 150, 220, 300, 420, 540, 660]);
    await finishScenario(page, 'playtest-12');
  },
  async 'difficulty-entry'(browser) {
    for (const [d, key] of [['쉬움', 'easy'], ['보통', 'normal'], ['어려움', 'hard'], ['불가능', 'impossible']]) {
      const { page } = await newPage(browser);
      await gotoTitle(page, base);
      await selectBoss(page, '기어 나이트', d);
      await challengeAndStart(page);
      await captureAt(page, `diff-${key}`, [1, 40, 90, 150, 240]);
      await finishScenario(page, `diff-${key}`);
    }
  },
  async 'endless-mode'(browser) {
    const { page } = await newPage(browser);
    await gotoTitle(page, base);
    await selectBoss(page, '기어 나이트', '무한');
    await challengeAndStart(page);
    await captureAt(page, 'endless-mode', [1, 60, 120, 180, 240, 300, 360, 420, 480]);
    await finishScenario(page, 'endless-mode');
  },
  async 'hit-shake'(browser) {
    const { page } = await newPage(browser);
    await gotoTitle(page, base);
    await selectBoss(page, '기어 나이트', '불가능');
    await challengeAndStart(page);
    // 무입력 정지 상태로 피격을 기다린다(피격 시 hurtFlash·화면 흔들림).
    let hitTick = -1;
    let lastHp = null;
    for (let i = 0; i < 900 && hitTick < 0; i += 1) {
      await page.evaluate(() => window.__vcs.pumpAsync(1));
      const st = await page.evaluate(() => window.__vcs.state());
      if (st && st.hp !== undefined) {
        if (lastHp !== null && st.hp < lastHp) hitTick = st.tick;
        lastHp = st.hp;
      }
      if (st && (st.overlay === 'defeat' || st.overlay === 'victory')) break;
    }
    if (hitTick < 0) throw new Error('hit-shake: 피격을 감지하지 못함');
    const curTick = await page.evaluate(() => window.__vcs.tick());
    const ticks = [hitTick - 1, hitTick, hitTick + 1, hitTick + 2, hitTick + 3, hitTick + 4, hitTick + 5, hitTick + 6, hitTick + 8, hitTick + 12, hitTick + 20];
    await captureAt(page, 'hit-shake', ticks.filter((t) => t >= 1 && t >= curTick));
    await finishScenario(page, 'hit-shake', { hitTick });
  },
  async 'reentry'(browser) {
    const { page } = await newPage(browser);
    await openGearPractice(page, base, '검격', '강화형');
    await captureAt(page, 'reentry-first', [1, 60, 120]);
    const create1 = await page.evaluate(() => window.__vcs.canvasCreate());
    // SPA 안에서 타이틀로 복귀 → 같은 페이지에서 재진입(페이지 리로드 없음)
    await page.getByRole('button', { name: /^타이틀로$/ }).first().click();
    await page.getByRole('button', { name: /패턴 연습/ }).waitFor({ timeout: 15000 });
    await sleep(60);
    await page.getByRole('button', { name: /패턴 연습/ }).click();
    await page.getByRole('heading', { name: '패턴 연습' }).waitFor({ timeout: 10000 });
    await page.getByRole('button', { name: '기어 나이트', exact: true }).click(); await sleep(60);
    await page.locator('button', { hasText: '회전기어' }).first().click(); await sleep(50);
    await page.getByRole('button', { name: /강화형/ }).first().click(); await sleep(40);
    const start2 = page.getByRole('button', { name: /전투 시작|연습 시작/ }).first();
    await start2.waitFor({ timeout: 20000 }); await sleep(50); await start2.click(); await sleep(20);
    const create2 = await page.evaluate(() => window.__vcs.canvasCreate());
    await captureAt(page, 'reentry-second', [1, 60, 120]);
    await finishScenario(page, 'reentry', { canvasCreateFirst: create1, canvasCreateSecond: create2 });
  },
  async 'mobile-320'(browser) {
    const { page } = await newPage(browser, { env: 'mobile320' });
    await openGearPractice(page, base, '검격', '강화형');
    await captureAt(page, 'mobile-320', [1, 60, 120, 200]);
    await finishScenario(page, 'mobile-320');
  },
  async 'mobile-390'(browser) {
    const { page } = await newPage(browser, { env: 'mobile390' });
    await openGearPractice(page, base, '회전기어', '강화형');
    await captureAt(page, 'mobile-390', [1, 60, 120, 200]);
    await finishScenario(page, 'mobile-390');
  },
  async 'title-portrait'(browser) {
    for (const env of ['desktop', 'mobile390']) {
      const { page } = await newPage(browser, { env });
      await gotoTitle(page, base);
      // 기어 나이트 선택 → 타이틀 초상이 기어 나이트로 바뀜
      await page.getByRole('button', { name: /보스 변경/ }).click();
      const card = page.locator('button', { hasText: '기어 나이트' }).first();
      await card.scrollIntoViewIfNeeded(); await card.click(); await sleep(80);
      await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 10000 });
      // 타이틀 초상은 렌더 useEffect에서 rAF로 매 프레임 그림 → 가상 pump로 프레임 진행
      await captureTitlePortrait(page, `portrait-${env}`, [1, 2, 3, 30, 120, 300, 600]);
      await finishScenario(page, `title-portrait-${env}`);
    }
  },
};

try {
  for (const [id, fn] of Object.entries(SCENARIOS)) {
    if (ONLY && !ONLY.has(id)) continue;
    // title-portrait 는 내부에서 두 환경을 돌며 finishScenario 를 두 번 호출한다.
    try { await fn(browser); } catch (e) {
      report.scenarios[id] = { ...(report.scenarios[id] ?? {}), error: String(e && e.stack ? e.stack : e).slice(0, 1200) };
      console.log(`· ${LABEL} ${id}: ERROR ${String(e?.message ?? e).slice(0, 300)}`);
    }
  }
} finally {
  await browser.close();
  server.close();
}

report.summary = { captures: report.captures.length, scenarios: Object.keys(report.scenarios).length, titlePortrait: report.titlePortrait.length, errors: report.consoleErrors.length + report.pageErrors.length };
const outFile = join(OUT, 'result.json');
await writeFile(outFile, `${JSON.stringify(report, null, 2)}\n`);
console.log(`game equiv ${LABEL}: captures=${report.summary.captures} scenarios=${report.summary.scenarios} title=${report.summary.titlePortrait} consoleErrors=${report.consoleErrors.length} pageErrors=${report.pageErrors.length} failed=${report.failedRequests.length} db=${report.dbRequests.length} writes=${report.dbWrites.length}`);
console.log(`written: ${outFile}`);
