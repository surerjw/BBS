/**
 * CMD-20261225-018 P4 — 기어 나이트 시각 안정성 추적용 캡처 하네스(기존 CMD-014 GameSeq 스크립트를 확장, 소스 무변경 · 로컬 env-less dist 대상).
 *   gearRenderEquivalenceGame.mjs(CMD-010)의 가상 rAF 60Hz·가상 시계·고정 시드 pump를 그대로 재사용해
 *   기준선(Beta 6.3.4, d436d00)과 A+B(bdde4e9) 트리의 **같은 tick** 프레임을 캡처한다.
 *   · 정지 대표 장면: playtest-8 t180 · hit-shake t84 · playtest-12 t150(검격 예고선 주변 기어) ·
 *     practice-throw-basic t80(플레이어 인접)/t180 · practice-throw-enhanced t180(복귀 밀집) ·
 *     diff-impossible t240 · endless-mode t240
 *   · 모바일 320/390px: 기어 던지기 강화형(실제 던지는 기어가 보이는 장면) + 화면에 표시된 캔버스 뷰 스크린숏(view)
 *   · 회전 시퀀스: practice-throw-basic tick 1..70 매 tick 캡처(--seq-dir 임시 폴더 · 연속 프레임 점멸 분석용)
 *
 * 실행 예:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/gearknightReadabilityCapture.mjs --dir dist-ab --label ab --scenarios playtest-8-t180,... \
 *        --out docs/data/gearknight-raster-cmd010/readability/ab --seq-dir /tmp/gearknight-seq/ab
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir, stat, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, extname, join, normalize, resolve } from 'node:path';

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
const OUT = resolve(args.out ?? join('docs', 'data', 'common-perf-final-cmd014', 'visual', 'game-seq', LABEL));
const FILE_BASE = args['file-base'] ?? `docs/data/common-perf-final-cmd014/visual/game-seq/${LABEL}`;
const SEQ_DIR = args['seq-dir'] ? resolve(args['seq-dir']) : resolve('/workspace/_cmd014_tmp/gameseq/' + LABEL);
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
if (SEQ_DIR) await mkdir(SEQ_DIR, { recursive: true });

const report = {
  label: LABEL, distDir: DIR, generatedAt: new Date().toISOString(),
  method: '가상 rAF 60Hz + 가상 시계 + 고정 시드 Math.random · 480×480 PNG/ RGBA SHA-256 · 동일 tick 캡처 · 기어 나이트 전용 시나리오',
  captures: [], scenarios: {}, seqFrames: [], viewShots: [], consoleErrors: [], pageErrors: [], failedRequests: [], dbRequests: [], dbWrites: [], titlePortrait: [],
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
    report.viewShots = (prev.viewShots ?? []).filter((c) => !(runIds ? runIds.has(c.scenario) : true));
    report.seqFrames = (prev.seqFrames ?? []).filter((c) => !(runIds ? runIds.has(c.scenario) : true));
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
  const isSeqFrame = scenario.startsWith('seq-');
  const dest = isSeqFrame && SEQ_DIR ? join(SEQ_DIR, name) : join(OUT, name);
  await mkdir(dirname(dest), { recursive: true });
  await writeFile(dest, buf);
  if (isSeqFrame) {
    report.seqFrames.push({ scenario, tickWanted, pngSha256: createHash('sha256').update(buf).digest('hex'), pngBytes: buf.length, frameCalls: info.lastFrame ? info.lastFrame.calls : null, frameOps: info.lastFrame ? info.lastFrame.ops : null, state: info.state ? { tick: info.state.tick, overlay: info.state.overlay, invuln: info.state.invuln, counterTimer: info.state.counterTimer, rampage: !!info.state.rampage, hurtFlash: info.state.hurtFlash, hp: info.state.hp, px: info.state.px, py: info.state.py, cycle: info.state.cycle, stage: info.state.stage, kind: info.state.kind, thrown: (info.state.thrown || []).length, rotors: (info.state.rotors || []).length, slashes: (info.state.slashes || []).length, chainGears: (info.state.chainGears || []).filter((g) => g[9] === 1).length } : null });
    return null;
  }
  seq += 1;
  const cap = {
    id: seq, scenario, tickWanted, tick: info.state ? info.state.tick : null, file: `${FILE_BASE}/${name}`,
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

async function newPage(browser, { env = 'desktop', fxOff = false } = {}) {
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
  await page.addInitScript((off) => { if (off) { try { window.localStorage.setItem('clocktower.settings.v1', JSON.stringify({ joystickMode: 'auto', screenEffects: false })); } catch { /* noop */ } } }, !!fxOff);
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
async function captureNext(page, scenario, n, opts = {}) {
  const botOn = !!opts.bot;
  for (let i = 1; i <= n; i += 1) {
    await page.evaluate(async (b) => { await window.__vcs.pumpAsync(1, { bot: b }); }, botOn);
    await capture(page, scenario, i);
  }
}
async function pumpUntilStage(page, cycleWanted, stageWanted, maxChunks = 200) {
  for (let c = 0; c < maxChunks; c += 1) {
    const st = await page.evaluate(() => { const raw = window.__vcs.findRaw(); const s = raw ? raw.ref : null; return s ? { cycle: s.cycle, stageNo: s.stageNo, overlay: s.overlay, hp: s.playerHp, tick: s.tick } : null; });
    if (st && st.cycle === cycleWanted && st.stageNo === stageWanted && st.overlay === 'bossTurn' && st.tick > 5) return st;
    await page.evaluate(async () => { await window.__vcs.pumpAsync(30, { bot: true, log: false }); });
  }
  throw new Error(`pumpUntilStage timeout c${cycleWanted}s${stageWanted}`);
}
async function captureView(page, scenario, tickWanted) {
  const rect = await page.evaluate(() => {
    const canvas = [...document.querySelectorAll('canvas')].find((c) => c.width === 480 && c.height === 480);
    if (!canvas) return null;
    const r = canvas.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height, dpr: window.devicePixelRatio, innerW: window.innerWidth, innerH: window.innerHeight, scrollW: document.documentElement.scrollWidth };
  });
  if (!rect) return null;
  const name = `${scenario}-t${String(tickWanted).padStart(4, '0')}-view.png`;
  const clip = { x: Math.max(0, Math.floor(rect.x)), y: Math.max(0, Math.floor(rect.y)), width: Math.min(rect.innerW, Math.ceil(rect.width)), height: Math.min(rect.innerH, Math.ceil(rect.height)) };
  await page.screenshot({ path: join(OUT, name), clip });
  const shot = { scenario, tickWanted, file: `${FILE_BASE}/${name}`, rect: { x: Math.round(rect.x), y: Math.round(rect.y), w: Math.round(rect.width), h: Math.round(rect.height) }, dpr: rect.dpr, innerW: rect.innerW, innerH: rect.innerH, scrollW: rect.scrollW };
  report.viewShots.push(shot);
  return shot;
}
async function captureAtView(page, scenario, ticks) {
  for (const t of [...ticks].sort((a, b) => a - b)) {
    const cur = await pumpTo(page, t);
    if (cur !== t) throw new Error(`tick mismatch ${scenario}: wanted ${t}, got ${cur}`);
    await capture(page, scenario, t);
    await captureView(page, scenario, t);
  }
}
async function finishScenario(page, scenarioId, extra = {}) {
  const digest = await page.evaluate(() => window.__vcs.digest());
  const shell = await page.evaluate(() => window.__vcs.shellState());
  report.scenarios[scenarioId] = { ...extra, digest, shell };
  await page.context().close();
  console.log(`· ${LABEL} ${scenarioId}: captures=${report.captures.filter((c) => c.scenario === scenarioId).length} ticks=${digest.ticks} digest=${digest.sha256.slice(0, 16)} canvasCreate=${shell.canvasCreate} errors=${shell.errorCount} heap=${shell.heap}`);
}

const seqTicks = (n) => Array.from({ length: n }, (_, i) => i + 1);
const SCENARIOS = {
  'seq-practice-throw': async (browser) => {
    const { page } = await newPage(browser);
    await openGearPractice(page, base, '기어 던지기', '기본형');
    await captureAt(page, 'seq-practice-throw', seqTicks(180));
    await finishScenario(page, 'seq-practice-throw');
  },
  'seq-practice-throw-enhanced': async (browser) => {
    const { page } = await newPage(browser);
    await openGearPractice(page, base, '기어 던지기', '강화형');
    await captureAt(page, 'seq-practice-throw-enhanced', seqTicks(180));
    await finishScenario(page, 'seq-practice-throw-enhanced');
  },
  'seq-practice-rotor': async (browser) => {
    const { page } = await newPage(browser);
    await openGearPractice(page, base, '회전기어', '강화형');
    await captureAt(page, 'seq-practice-rotor', seqTicks(180));
    await finishScenario(page, 'seq-practice-rotor');
  },
  'seq-playtest12': async (browser) => {
    const { page } = await newPage(browser);
    await gotoPlaytest(page, base, 12);
    await captureAt(page, 'seq-playtest12', seqTicks(180));
    await finishScenario(page, 'seq-playtest12');
  },
  'seq-diff-impossible': async (browser) => {
    const { page } = await newPage(browser);
    await gotoTitle(page, base);
    await selectBoss(page, '기어 나이트', '불가능');
    await challengeAndStart(page);
    await captureAt(page, 'seq-diff-impossible', seqTicks(180));
    await finishScenario(page, 'seq-diff-impossible');
  },
  'seq-practice-slash-enhanced': async (browser) => {
    const { page } = await newPage(browser);
    await openGearPractice(page, base, '검격', '강화형');
    await captureAt(page, 'seq-practice-slash-enhanced', seqTicks(180));
    await finishScenario(page, 'seq-practice-slash-enhanced');
  },
  'seq-playtest12-s4': async (browser) => {
    const { page } = await newPage(browser);
    await gotoPlaytest(page, base, 12);
    const at = await pumpUntilStage(page, 12, 4);
    await captureNext(page, 'seq-playtest12-s4', 180, { bot: true });
    await finishScenario(page, 'seq-playtest12-s4', { pumpedTo: at });
  },
  'seq-hit-rotor': async (browser) => {
    const { page } = await newPage(browser);
    await gotoPlaytest(page, base, 12);
    const at = await pumpUntilStage(page, 12, 4);
    await captureNext(page, 'seq-hit-rotor', 240, { bot: false });
    await finishScenario(page, 'seq-hit-rotor', { pumpedTo: at });
  },
  'seq-playtest12-fxoff': async (browser) => {
    const { page } = await newPage(browser, { fxOff: true });
    await gotoPlaytest(page, base, 12);
    await captureAt(page, 'seq-playtest12-fxoff', seqTicks(180));
    await finishScenario(page, 'seq-playtest12-fxoff');
  },
  'seq-playtest12-m390': async (browser) => {
    const { page } = await newPage(browser, { env: 'mobile390' });
    await gotoPlaytest(page, base, 12);
    await captureAt(page, 'seq-playtest12-m390', seqTicks(180));
    await captureView(page, 'seq-playtest12-m390', 90);
    await finishScenario(page, 'seq-playtest12-m390');
  },
  'seq-playtest12-m320': async (browser) => {
    const { page } = await newPage(browser, { env: 'mobile320' });
    await gotoPlaytest(page, base, 12);
    await captureAt(page, 'seq-playtest12-m320', seqTicks(180));
    await captureView(page, 'seq-playtest12-m320', 90);
    await finishScenario(page, 'seq-playtest12-m320');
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

report.summary = { captures: report.captures.length, seqFrames: report.seqFrames.length, viewShots: report.viewShots.length, scenarios: Object.keys(report.scenarios).length, titlePortrait: report.titlePortrait.length, errors: report.consoleErrors.length + report.pageErrors.length };
const outFile = join(OUT, 'result.json');
await writeFile(outFile, `${JSON.stringify(report, null, 2)}\n`);
console.log(`readability capture ${LABEL}: captures=${report.summary.captures} scenarios=${report.summary.scenarios} title=${report.summary.titlePortrait} consoleErrors=${report.consoleErrors.length} pageErrors=${report.pageErrors.length} failed=${report.failedRequests.length} db=${report.dbRequests.length} writes=${report.dbWrites.length}`);
console.log(`written: ${outFile}`);
