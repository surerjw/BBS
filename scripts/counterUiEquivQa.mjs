/**
 * CMD-20261225-012 P3 — 반격 타이밍 UI 동등성·비회귀 QA (가상 rAF 60Hz · 고정 시드 · 같은 tick 캡처).
 *
 * 빌드(dist-baseline / dist-a / dist-b / dist-ab)마다 같은 가상 프레임 pump 로 4보스 반격 창을 지나며:
 *   - 매 tick 결정론적 상태 요약을 로그로 쌓아 SHA-256 digest (기준선과 후보 상태 비교: 판정·피해·기록 산식 0 diff 확인)
 *   - 반격 창 대표 시점(진입 첫 프레임 · 완벽 구간 직전 122 · 진입 121 · 내부 100 · 종료 54 · 직후 53 · 마지막 1 · miss)의
 *     캔버스 480×480 PNG + 상태 + 프레임 콜 수
 *   - 성공(정상 200 / 완벽 100) · 실패(miss) · 같은 프레임 Space 중복/자동 반복 · 일시정지/재개 · 반격 후 다음 단계 전환
 *   - 타이틀 복귀·재입장 · 화면 연출 OFF · 모바일 320/390 + 모바일 반격 버튼(pointerdown)
 * 실행 예:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers LD_LIBRARY_PATH=... \
 *   node scripts/counterUiEquivQa.mjs --dir dist-baseline --label baseline --out docs/data/counter-ui-cmd012/equiv/baseline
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
const DIR = resolve(args.dir ?? 'dist-baseline');
const LABEL = args.label ?? 'baseline';
const OUT = resolve(args.out ?? join('docs', 'data', 'counter-ui-cmd012', 'equiv', LABEL));
const ONLY = args.runs ? new Set(args.runs.split(',')) : null;
const BOSSES = (args.bosses ?? 'chrono,gearknight,void,mirror').split(',').map((s) => s.trim());
const PORT = Number(process.env.QA_PORT ?? 4596) + Math.floor(Math.random() * 100);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
await mkdir(OUT, { recursive: true });

const server = createServer(async (req, res) => {
  try {
    let u = (req.url ?? '/').split('?')[0]; if (u.startsWith('/BBS/')) u = u.slice(4);
    const rel = normalize(decodeURIComponent(u === '/' || u === '' ? '/index.html' : u)).replace(/^\/+/, '');
    const file = join(DIR, rel); const st = await stat(file).catch(() => null);
    if (!st || !st.isFile()) { res.writeHead(404); res.end('nf'); return; }
    const d = await readFile(file);
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream', 'content-length': String(d.length), 'cache-control': 'no-store' });
    res.end(d);
  } catch { res.writeHead(500); res.end('err'); }
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
const base = `http://127.0.0.1:${PORT}/BBS/`;

const INIT_SCRIPT = () => {
  var EQ = window.__eq || (window.__eq = { log: [], caps: [] });
  EQ.log = EQ.log || []; EQ.caps = EQ.caps || [];
  let __a = 0x9e3779b9 >>> 0;
  Math.random = () => { __a = (__a + 0x6d2b79f5) >>> 0; let t = __a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const nativeST = window.setTimeout.bind(window);
  window.__realST = nativeST;
  const vt = { hz: 60, now: 1000, nextId: 1, timerSeq: 1, q: new Map(), timers: new Map(), intervals: new Map(), errors: [], canvasCreate: 0, lastFrame: null, counting: false, frameCalls: 0, frameOps: null };
  window.__vt = vt;
  const nativeCreateElement = document.createElement.bind(document);
  document.createElement = function (tag, ...rest) { if (String(tag).toLowerCase() === 'canvas') vt.canvasCreate += 1; return nativeCreateElement(tag, ...rest); };
  Date.now = () => Math.floor(vt.now);
  window.setTimeout = function (fn, ms, ...a) { const id = vt.timerSeq++; vt.timers.set(id, { due: vt.now + Math.max(0, Number(ms) || 0), fn, args: a }); return id; };
  window.clearTimeout = (id) => vt.timers.delete(id);
  window.setInterval = function (fn, ms, ...a) { const id = vt.timerSeq++; const every = Math.max(1, Number(ms) || 0); vt.intervals.set(id, { every, due: vt.now + every, fn, args: a }); return id; };
  window.clearInterval = (id) => vt.intervals.delete(id);
  window.requestAnimationFrame = (cb) => { const id = vt.nextId++; vt.q.set(id, cb); return id; };
  window.cancelAnimationFrame = (id) => vt.q.delete(id);

  const FN_OPS = ['save', 'restore', 'translate', 'rotate', 'scale', 'setTransform', 'resetTransform', 'beginPath', 'closePath', 'moveTo', 'lineTo', 'quadraticCurveTo', 'bezierCurveTo', 'arc', 'arcTo', 'ellipse', 'rect', 'roundRect', 'fill', 'stroke', 'fillRect', 'strokeRect', 'clearRect', 'clip', 'fillText', 'strokeText', 'measureText', 'setLineDash', 'createLinearGradient', 'createRadialGradient', 'createConicGradient', 'getImageData', 'putImageData', 'drawImage'];
  const PROP_OPS = ['fillStyle', 'strokeStyle', 'globalAlpha', 'lineWidth', 'lineCap', 'lineJoin', 'shadowBlur', 'shadowColor', 'shadowOffsetX', 'shadowOffsetY', 'font', 'textAlign', 'textBaseline', 'globalCompositeOperation', 'filter', 'imageSmoothingEnabled'];
  const proto = CanvasRenderingContext2D.prototype;
  for (const name of FN_OPS) {
    const orig = proto[name]; if (typeof orig !== 'function') continue;
    proto[name] = function (...a) { if (vt.counting) { vt.frameCalls += 1; vt.frameOps[name] = (vt.frameOps[name] || 0) + 1; } return orig.apply(this, a); };
  }
  for (const prop of PROP_OPS) {
    const d = Object.getOwnPropertyDescriptor(proto, prop); if (!d || !d.get || !d.set) continue;
    Object.defineProperty(proto, prop, { configurable: true, enumerable: d.enumerable, get: d.get, set: function (v) { if (vt.counting) { vt.frameCalls += 1; vt.frameOps['set:' + prop] = (vt.frameOps['set:' + prop] || 0) + 1; } return d.set.call(this, v); } });
  }
  vt.runTimers = () => {
    for (;;) {
      let best = null;
      for (const [id, t] of vt.timers) if (t.due <= vt.now && (!best || t.due < best.t.due)) best = { id, t, interval: false };
      for (const [id, t] of vt.intervals) if (t.due <= vt.now && (!best || t.due < best.t.due)) best = { id, t, interval: true };
      if (!best) break;
      const { id, t, interval } = best;
      if (interval) t.due = vt.now + t.every; else vt.timers.delete(id);
      try { if (typeof t.fn === 'function') t.fn(...(t.args || [])); } catch (e) { vt.errors.push(String(e && e.stack ? e.stack : e).slice(0, 300)); }
    }
  };
  vt.pumpOne = (log = true) => {
    vt.now += 1000 / vt.hz; vt.runTimers();
    const cbs = [...vt.q.values()]; vt.q.clear();
    for (const cb of cbs) { vt.frameCalls = 0; vt.frameOps = {}; vt.counting = true; try { cb(vt.now); } catch (e) { vt.errors.push(String(e && e.stack ? e.stack : e).slice(0, 300)); } vt.counting = false; if (vt.frameCalls > 0) vt.lastFrame = { calls: vt.frameCalls, ops: vt.frameOps }; }
    vt.runTimers();
    if (log) EQ.log.push(EQ.line());
  };

  const classify = (c) => {
    if (!c || typeof c !== 'object') return null;
    if (Array.isArray(c.bullets) && c.boss && c.player && typeof c.tick === 'number' && 'rampageActive' in c && !c.engine && !c.gk) return 'chrono';
    if (c.gk && c.player && 'enhancedSlash' in c) return 'gearknight';
    if (c.engine && c.player && Array.isArray(c.patterns)) return 'void';
    if (c.program && typeof c.clock === 'number' && Array.isArray(c.particles) && !c.boss && !c.engine && !c.gk) return 'mirror';
    return null;
  };
  const findRaw = () => {
    const canvas = [...document.querySelectorAll('canvas')].find((c) => c.width === 480 && c.height === 480) || document.querySelector('canvas');
    if (!canvas) return null;
    const fk = Object.keys(canvas).find((k) => k.startsWith('__reactFiber$')); if (!fk) return null;
    let root = canvas[fk]; while (root.return) root = root.return;
    const stack = [root]; let guard = 0;
    while (stack.length && guard < 4000) {
      guard += 1; const f = stack.pop(); if (!f) continue;
      let hook = f.memoizedState; let hidx = 0;
      while (hook && hidx < 160) {
        const ms = hook.memoizedState;
        if (ms && typeof ms === 'object' && ms.current && typeof ms.current === 'object') { const b = classify(ms.current); if (b) return { boss: b, ref: ms.current }; }
        hook = hook.next; hidx += 1;
      }
      if (f.child) stack.push(f.child); if (f.sibling) stack.push(f.sibling);
    }
    return null;
  };
  const r2 = (v) => (typeof v === 'number' ? +v.toFixed(2) : v);
  const r3 = (v) => (typeof v === 'number' ? +v.toFixed(3) : v);
  const sumArr = (arr, fns) => arr.reduce((acc, x) => acc.map((v, i) => v + (fns[i](x) || 0)), fns.map(() => 0)).map(r2);
  EQ.raw = findRaw;
  EQ.snap = () => {
    const raw = findRaw(); if (!raw) return null;
    const s = raw.ref;
    if (raw.boss === 'mirror') {
      const r = window.__mirrorBattle && window.__mirrorBattle.read ? window.__mirrorBattle.read() : {};
      return { boss: 'mirror', tick: s.tick, clock: s.clock, overlay: r.overlay, counterTimer: s.counterTimer, hits: r.hits, hp: r.hp, stage: r.stage, cycle: r.cycle, px: r2(s.player.x), py: r2(s.player.y), particles: s.particles.length, floats: s.floats.map((f) => f.text), keys: s.keys ? s.keys.size : 0 };
    }
    return { boss: raw.boss, tick: s.tick, overlay: s.overlay, turn: s.turn, counterTimer: s.counterTimer, counterConsumed: s.counterConsumed, counterFlash: s.counterFlash, bossHits: s.bossHits, bossHp: s.boss ? s.boss.hp : null, playerHp: s.playerHp, px: r2(s.player.x), py: r2(s.player.y), particles: s.particles.length, floats: s.floats.map((f) => f.text), keys: s.keys ? s.keys.size : 0, rampage: !!s.rampageActive };
  };
  EQ.line = () => {
    const raw = findRaw(); if (!raw) return 'none';
    const s = raw.ref;
    if (raw.boss === 'mirror') {
      const r = window.__mirrorBattle && window.__mirrorBattle.read ? window.__mirrorBattle.read() : {};
      return JSON.stringify({ b: 'm', t: s.tick, cl: s.clock, ov: r.overlay, ct: s.counterTimer, h: r.hits, hp: r.hp, st: r.stage, cy: r.cycle, tr: s.transitionFrames, px: r3(s.player.x), py: r3(s.player.y), pa: s.particles.length, fl: s.floats.map((f) => [f.text, f.life]), keys: s.keys ? [...s.keys].sort().join(',') : '' });
    }
    const common = { t: s.tick, ov: s.overlay, tn: s.turn, ct: s.counterTimer, cc: s.counterConsumed ? 1 : 0, cf: s.counterFlash, bh: s.bossHits, hp: s.playerHp, px: r3(s.player.x), py: r3(s.player.y), pa: s.particles.length, fl: s.floats.map((f) => [f.text, f.life]), k: s.keys ? [...s.keys].sort().join(',') : '' };
    if (raw.boss === 'chrono') {
      const bs = s.bullets, bl = s.boss.blades || [];
      return JSON.stringify({ b: 'c', ...common, bhp: s.boss.hp, at: s.boss.attackTimer, pt: s.boss.patternTick, ak: s.boss.attackKind, ra: s.rampageActive ? 1 : 0, rt: s.rampageTick, nb: bs.length, bs: sumArr(bs, [(x) => x.x, (x) => x.y, (x) => x.vx, (x) => x.vy]), nbl: bl.length, bl: sumArr(bl, [(x) => x.pos, (x) => x.timer, (x) => x.width]), fx: [r3(s.fx.shake), r3(s.fx.flash), s.fx.freeze, s.fx.waves.length] });
    }
    if (raw.boss === 'gearknight') {
      const g = s.gk;
      return JSON.stringify({ b: 'g', ...common, ck: s.currentKind, sg: s.stageNo, cy: s.cycle, st: s.segmentTick, at: s.boss.attackTimer, pt: s.boss.patternTick, es: s.enhancedSlash ? 1 : 0, et: s.enhancedThrow ? 1 : 0, ra: s.rampageActive ? 1 : 0, th: g.thrown.map((x) => [r2(x.x), r2(x.y), r2(x.vx), r2(x.vy), x.r, r3(x.spin), x.returning ? 1 : 0]), ro: g.rotors.map((x) => [r2(x.cx), r2(x.cy), r3(x.vx), x.outerR, x.teeth, r3(x.angle)]), sl: g.slashes.map((x) => [x.orientation, r2(x.pos), x.width, x.windup, x.residue, x.fired ? 1 : 0]), cg: g.chainGears.map((x) => [r2(x.x), r2(x.y), r3(x.vx), x.r, r3(x.angle), x.active ? 1 : 0]), fx: [r3(s.fx.shake), r3(s.fx.flash), s.fx.freeze, s.fx.waves.length] });
    }
    const e = s.engine;
    const eb = e.bullets || [];
    return JSON.stringify({ b: 'v', ...common, at: s.attackTimer, ad: s.attackDuration, pat: s.patterns, sg: s.stageNo, cy: s.cycle, ra: s.rampageActive ? 1 : 0, nb: eb.length, bs: sumArr(eb, [(x) => x.x, (x) => x.y, (x) => x.vx, (x) => x.vy]), fx: [r3(s.fx.shake), r3(s.fx.flash), s.fx.freeze, s.fx.waves.length] });
  };
  EQ.pump = (n) => { for (let i = 0; i < n; i += 1) vt.pumpOne(true); };
  EQ.pumpAsync = async (n) => { for (let i = 0; i < n; i += 1) { vt.pumpOne(true); if (i % 6 === 5) await new Promise((r) => nativeST(r, 0)); } };
  EQ.resetLog = () => { EQ.log = []; };
  EQ.digest = async () => { const text = EQ.log.join('\n'); const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)); return { ticks: EQ.log.length, sha256: [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join(''), chars: text.length }; };
  EQ.platform = () => ({ pendingRaf: vt.q.size, canvasCreate: vt.canvasCreate, errors: vt.errors.slice(0, 4), errorCount: vt.errors.length, canvases: [...document.querySelectorAll('canvas')].map((c) => ({ w: c.width, h: c.height, cssW: Math.round(c.getBoundingClientRect().width) })) });
  EQ.capture = async (name) => {
    const canvas = [...document.querySelectorAll('canvas')].find((c) => c.width === 480 && c.height === 480) || document.querySelector('canvas');
    if (!canvas) throw new Error('canvas not found');
    const img = canvas.getContext('2d').getImageData(0, 0, 480, 480).data;
    const buf = await crypto.subtle.digest('SHA-256', img);
    return { name, dataUrl: canvas.toDataURL('image/png'), rgbaSha256: [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join(''), state: EQ.snap(), lastFrame: vt.lastFrame ? { calls: vt.lastFrame.calls, ops: vt.lastFrame.ops } : null, canvasCreate: vt.canvasCreate };
  };
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = { label: LABEL, distDir: DIR, generatedAt: new Date().toISOString(), runs: {}, errors: { console: [], page: [], failed: [], dbWrites: [] } };
let seq = 0;
{
  let prev = null;
  try { prev = JSON.parse(await readFile(join(OUT, 'result.json'), 'utf8')); } catch { /* first */ }
  if (prev && prev.label === LABEL && prev.runs) {
    report.runs = { ...prev.runs };
    report.errors = { console: prev.errors?.console ?? [], page: prev.errors?.page ?? [], failed: prev.errors?.failed ?? [], dbWrites: prev.errors?.dbWrites ?? [] };
    seq = Math.max(0, ...Object.values(prev.runs).flatMap((r) => (r.caps || []).map((c) => c.id || 0)));
  }
}

async function newContext(browser, kind = 'desktop', extra = {}) {
  const cfg = kind === 'mobile390'
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' }
    : kind === 'mobile320'
      ? { viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' }
      : { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false };
  const context = await browser.newContext(cfg);
  const page = await context.newPage();
  const tag = `[${LABEL}/${kind}]`;
  page.on('console', (m) => { if (m.type() === 'error' && !/Supabase|Failed to load resource/.test(m.text())) report.errors.console.push(`${tag} ${m.text().slice(0, 240)}`); });
  page.on('pageerror', (e) => report.errors.page.push(`${tag} ${String(e).slice(0, 240)}`));
  page.on('request', (req) => { if (/supabase|clock_tower_records|\/rest\/v1\//.test(req.url()) && ['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method())) report.errors.dbWrites.push(`${tag} ${req.method()} ${req.url().slice(0, 120)}`); });
  page.on('response', (res) => { if (res.status() >= 400 && !res.url().endsWith('favicon.svg')) report.errors.failed.push(`${tag} ${res.status()} ${res.url().slice(0, 100)}`); });
  await page.addInitScript(() => { window.__eq = { log: [], caps: [] }; });
  await page.addInitScript(INIT_SCRIPT);
  if (extra.fxOff) {
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => window.localStorage.setItem('clocktower.settings.v1', JSON.stringify({ joystickMode: 'auto', screenEffects: false })));
  }
  return { context, page };
}

async function gotoTitle(page) {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 30000 });
  await sleep(80);
}
const CARD = { chrono: '크로노', gearknight: '기어 나이트', void: '보이드', mirror: '미러' };
async function startBossBattle(page, boss, opts = {}) {
  if (opts.reload !== false) await gotoTitle(page);
  await page.getByRole('button', { name: /보스 변경/ }).click();
  const card = page.locator('button', { hasText: CARD[boss] }).first();
  await card.scrollIntoViewIfNeeded(); await card.click(); await sleep(60);
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  const start = page.getByRole('button', { name: /전투 시작/ }).first();
  await start.waitFor({ timeout: 15000 }); await sleep(60); await start.click(); await sleep(30);
}
async function startMirrorCounterPractice(page) {
  await gotoTitle(page);
  await page.getByRole('button', { name: /패턴 연습/ }).click();
  await page.getByRole('heading', { name: '패턴 연습' }).waitFor({ timeout: 10000 });
  await page.getByRole('button', { name: '미러', exact: true }).click(); await sleep(80);
  await page.getByRole('button', { name: /반격 타이밍만 연습/ }).click(); await sleep(60);
  await page.getByRole('button', { name: /기본형/ }).first().click();
  const start = page.getByRole('button', { name: /연습 시작|전투 시작/ }).first();
  await start.waitFor({ timeout: 15000 }); await sleep(60); await start.click(); await sleep(30);
}
async function startBattle(page, boss) {
  if (boss === 'mirror') await startMirrorCounterPractice(page);
  else await startBossBattle(page, boss);
}

async function saveCapture(cap, tag) {
  seq += 1;
  const file = `${String(seq).padStart(3, '0')}-${tag}-${cap.name}.png`;
  await writeFile(join(OUT, file), Buffer.from(cap.dataUrl.split(',')[1], 'base64'));
  const rec = { id: seq, name: cap.name, tag, file: file, rgbaSha256: cap.rgbaSha256, state: cap.state, lastFrame: cap.lastFrame, canvasCreate: cap.canvasCreate };
  return rec;
}

async function pageReachPlayerTurn(page, maxPumps = 3600) {
  await page.evaluate(async (maxPumps) => {
    const eq = window.__eq;
    let n = 0; let s = eq.snap();
    while (n < maxPumps) {
      eq.pump(1); n += 1;
      if (n % 6 === 0) await new Promise((r) => window.__realST(r, 0));
      s = eq.snap();
      if (s && (s.overlay === 'playerTurn' || s.overlay === 'defeat' || s.overlay === 'victory')) break;
    }
    eq.__reached = { n, state: s };
  }, maxPumps);
  return page.evaluate(() => window.__eq.__reached);
}

// ── 실행부 ────────────────────────────────────────────────────────────────
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });

async function runWindow(boss, kind, tagBase, opts = {}) {
  const { context, page } = await newContext(browser, kind, opts);
  try {
    await startBattle(page, boss);
    await page.evaluate(() => window.__eq.resetLog());
    const reached = await pageReachPlayerTurn(page);
    const caps = [];
    if (!reached.state || reached.state.overlay !== 'playerTurn') {
      return { error: 'playerTurn not reached', reached };
    }
    // 진입 첫 프레임(현재 프레임을 entry 로 캡처) + 그 다음 프레임(first-draw: 크로노는 entry 프레임에 아직 반격 UI가 그려지지 않아 이 프레임이 첫 UI 표시)
    caps.push(await saveCapture(await page.evaluate(() => window.__eq.capture('entry')), tagBase));
    const firstDraw = await page.evaluate(async () => { const eq = window.__eq; eq.pump(1); return await eq.capture('first-draw'); });
    caps.push(await saveCapture(firstDraw, tagBase));
    const targets = [122, 121, 100, 54, 53, 30, 1];
    const got = await page.evaluate(async (targets) => {
      const eq = window.__eq; const out = [];
      let cur = eq.snap(); let guard = 0;
      for (const t of targets) {
        while (cur && cur.counterTimer > t && guard < 400) { eq.pump(1); cur = eq.snap(); guard += 1; }
        if (cur && cur.counterTimer === t) out.push({ t, cap: await eq.capture('timer' + t) });
      }
      // 마지막 프레임 후 miss 경계까지
      let missAt = null; guard = 0;
      while (guard < 200) { eq.pump(1); cur = eq.snap(); guard += 1; if (cur && cur.overlay !== 'playerTurn') { missAt = { after: guard, state: cur }; break; } }
      const missCap = await eq.capture('miss');
      eq.pump(60); const nextCap = await eq.capture('next-attack-60f');
      return { out, missAt, missCap, nextCap, endState: eq.snap() };
    }, targets);
    for (const o of got.out) caps.push(await saveCapture(o.cap, tagBase));
    caps.push(await saveCapture(got.missCap, tagBase));
    caps.push(await saveCapture(got.nextCap, tagBase));
    const digest = await page.evaluate(() => window.__eq.digest());
    const platform = await page.evaluate(() => window.__eq.platform());
    return { reached, caps: caps.map(({ rgbaSha256, ...r }) => r), digest, platform, missAt: got.missAt ? { after: got.missAt.after, state: got.missAt.state } : null };
  } finally { await context.close(); }
}

async function runHit(boss, mode, timerTarget) {
  const { context, page } = await newContext(browser, 'desktop');
  try {
    await startBattle(page, boss);
    await page.evaluate(() => window.__eq.resetLog());
    const reached = await pageReachPlayerTurn(page);
    if (!reached.state || reached.state.overlay !== 'playerTurn') return { error: 'playerTurn not reached', reached };
    const caps = [];
    const r = await page.evaluate(async (timerTarget) => {
      const eq = window.__eq; let cur = eq.snap(); let guard = 0;
      while (cur && cur.counterTimer > timerTarget && guard < 400) { eq.pump(1); cur = eq.snap(); guard += 1; }
      const before = eq.snap();
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', cancelable: true }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
      eq.pump(1); const f1 = eq.snap(); const cap1 = await eq.capture('hit-f1');
      eq.pump(2); const f3 = eq.snap(); const cap3 = await eq.capture('hit-f3');
      eq.pump(7); const cap10 = await eq.capture('hit-f10');
      eq.pump(20); const f30 = eq.snap();
      eq.pump(60); const capNext = await eq.capture('after-hit-90f');
      const end = eq.snap();
      return { before, f1, f3, f30, end, cap1, cap3, cap10, capNext };
    }, timerTarget);
    caps.push(await saveCapture(r.cap1, mode + '-perfect' + (mode === 'normal' ? '' : '')));
    caps.push(await saveCapture(r.cap3, mode));
    caps.push(await saveCapture(r.cap10, mode));
    caps.push(await saveCapture(r.capNext, mode));
    const digest = await page.evaluate(() => window.__eq.digest());
    return { reached, before: r.before, f1: r.f1, f3: r.f3, f30: r.f30, end: r.end, caps: caps.map(({ rgbaSha256, ...x }) => x), digest };
  } finally { await context.close(); }
}

async function runDuplicate(boss) {
  const { context, page } = await newContext(browser, 'desktop');
  try {
    await startBattle(page, boss);
    await page.evaluate(() => window.__eq.resetLog());
    const reached = await pageReachPlayerTurn(page);
    if (!reached.state || reached.state.overlay !== 'playerTurn') return { error: 'playerTurn not reached', reached };
    const r = await page.evaluate(async () => {
      const eq = window.__eq; let cur = eq.snap(); let guard = 0;
      while (cur && cur.counterTimer > 200 && guard < 400) { eq.pump(1); cur = eq.snap(); guard += 1; }
      const before = eq.snap();
      // 같은 프레임 2연타 + 자동 반복(repeat) 4회
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', cancelable: true }));
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', repeat: true, cancelable: true }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', cancelable: true }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
      eq.pump(1);
      for (let i = 0; i < 4; i += 1) { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', repeat: true, cancelable: true })); eq.pump(1); }
      const after = eq.snap();
      const cap = await eq.capture('after-dup');
      return { before, after, cap };
    });
    const cap = await saveCapture(r.cap, 'dup');
    const digest = await page.evaluate(() => window.__eq.digest());
    return { reached, before: r.before, after: r.after, caps: [{ ...cap, rgbaSha256: undefined }], digest };
  } finally { await context.close(); }
}

async function runPause(boss) {
  const { context, page } = await newContext(browser, 'desktop');
  try {
    await startBattle(page, boss);
    await page.evaluate(() => window.__eq.resetLog());
    const reached = await pageReachPlayerTurn(page);
    if (!reached.state || reached.state.overlay !== 'playerTurn') return { error: 'playerTurn not reached', reached };
    const before = await page.evaluate(async () => {
      const eq = window.__eq; let cur = eq.snap(); let guard = 0;
      while (cur && cur.counterTimer > 200 && guard < 400) { eq.pump(1); cur = eq.snap(); guard += 1; }
      return eq.snap();
    });
    // 가시성 hidden → 일시정지
    await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    await sleep(60);
    const pausedState = await page.evaluate(async () => { const eq = window.__eq; eq.pump(5); return { snap: eq.snap(), cap: await eq.capture('paused') }; });
    const pausedVisible = await page.getByRole('heading', { name: '일시정지' }).isVisible().catch(() => false);
    await page.getByRole('button', { name: '계속하기' }).click().catch(() => {});
    await sleep(60);
    await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
    const resumed = await page.evaluate(async () => { const eq = window.__eq; eq.pump(2); return { snap: eq.snap(), cap: await eq.capture('resumed') }; });
    const caps = [await saveCapture(pausedState.cap, 'pause'), await saveCapture(resumed.cap, 'pause')];
    const digest = await page.evaluate(() => window.__eq.digest());
    return { reached, before, pausedVisible, pausedAfter5: pausedState.snap, resumedAfter2: resumed.snap, caps: caps.map(({ rgbaSha256, ...x }) => x), digest };
  } finally { await context.close(); }
}

async function runReentry(boss) {
  const { context, page } = await newContext(browser, 'desktop');
  try {
    await startBattle(page, boss);
    await page.evaluate(() => window.__eq.resetLog());
    const reached = await pageReachPlayerTurn(page);
    const first = await page.evaluate(async () => window.__eq.capture('entry-first'));
    const create1 = first.canvasCreate;
    // 타이틀 복귀
    await page.getByRole('button', { name: /^타이틀로$/ }).first().click();
    await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 15000 }); await sleep(80);
    await page.evaluate(() => window.__eq.resetLog());
    await startBossBattle(page, boss, { reload: false });
    const reached2 = await pageReachPlayerTurn(page);
    const second = await page.evaluate(async () => window.__eq.capture('entry-second'));
    const caps = [await saveCapture(first, 'reentry'), await saveCapture(second, 'reentry')];
    const digest2 = await page.evaluate(() => window.__eq.digest());
    return { reachedFirst: { ok: !!reached.state && reached.state.overlay === 'playerTurn', n: reached.n }, reachedSecond: { ok: !!reached2.state && reached2.state.overlay === 'playerTurn', n: reached2.n }, canvasCreateFirst: create1, canvasCreateSecond: second.canvasCreate, caps: caps.map(({ rgbaSha256, ...x }) => x), digest2 };
  } finally { await context.close(); }
}

async function runMobile(boss, kind) {
  const { context, page } = await newContext(browser, kind);
  try {
    await startBattle(page, boss);
    await page.evaluate(() => window.__eq.resetLog());
    const reached = await pageReachPlayerTurn(page);
    if (!reached.state || reached.state.overlay !== 'playerTurn') return { error: 'playerTurn not reached', reached };
    const caps = [];
    const entry = await page.evaluate(() => window.__eq.capture('entry'));
    const recEntry = await saveCapture(entry, kind);
    caps.push(recEntry);
    // 표시 뷰 스크린숏(캔버스 요소의 CSS 표시 영역)
    const canvasLoc = page.locator('canvas[width="480"]').first();
    const box = await canvasLoc.boundingBox();
    const view1 = await canvasLoc.screenshot();
    await writeFile(join(OUT, `${String(recEntry.id).padStart(3, '0')}-${kind}-entry-view.png`), view1);
    // 모바일 반격 버튼(캔버스 pointerdown) — 완벽 구간(timer 100)에서 탭
    const r = await page.evaluate(async () => {
      const eq = window.__eq; let cur = eq.snap(); let guard = 0;
      while (cur && cur.counterTimer > 100 && guard < 400) { eq.pump(1); cur = eq.snap(); guard += 1; }
      const before = eq.snap();
      const canvas = [...document.querySelectorAll('canvas')].find((x) => x.width === 480);
      canvas.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 7, isPrimary: true }));
      eq.pump(1); const after = eq.snap(); const cap = await eq.capture('after-tap');
      return { before, after, cap };
    });
    const recTap = await saveCapture(r.cap, kind);
    caps.push(recTap);
    const view2 = await canvasLoc.screenshot();
    await writeFile(join(OUT, `${String(recTap.id).padStart(3, '0')}-${kind}-after-tap-view.png`), view2);
    const digest = await page.evaluate(() => window.__eq.digest());
    return { reached, before: r.before, after: r.after, box, caps: caps.map(({ rgbaSha256, ...x }) => x), digest };
  } finally { await context.close(); }
}

try {
  for (const boss of BOSSES) {
    if (!ONLY || ONLY.has('window')) report.runs[`${boss}-window`] = await runWindow(boss, 'desktop', 'window');
    if (!ONLY || ONLY.has('perfect')) report.runs[`${boss}-perfect`] = await runHit(boss, 'perfect', 100);
    if (!ONLY || ONLY.has('normal')) report.runs[`${boss}-normal`] = await runHit(boss, 'normal', 200);
    if (!ONLY || ONLY.has('dup')) report.runs[`${boss}-dup`] = await runDuplicate(boss);
    if (!ONLY || ONLY.has('pause')) report.runs[`${boss}-pause`] = await runPause(boss);
    if (!ONLY || ONLY.has('fxoff')) report.runs[`${boss}-window-fxoff`] = await runWindow(boss, 'desktop', 'fxoff', { fxOff: true });
    if (!ONLY || ONLY.has('mobile320')) report.runs[`${boss}-mobile320`] = await runMobile(boss, 'mobile320');
    if (!ONLY || ONLY.has('mobile390')) report.runs[`${boss}-mobile390`] = await runMobile(boss, 'mobile390');
    if (boss === 'chrono' && (!ONLY || ONLY.has('reentry'))) report.runs['chrono-reentry'] = await runReentry('chrono');
  }
} finally {
  await browser.close(); server.close();
}

report.summary = { runs: Object.keys(report.runs).length, captures: seq, errors: report.errors.console.length + report.errors.page.length };
await writeFile(join(OUT, 'result.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log(`${LABEL}: runs=${report.summary.runs} captures=${seq} console=${report.errors.console.length} page=${report.errors.page.length} failed=${report.errors.failed.length} dbWrites=${report.errors.dbWrites.length}`);
for (const [k, v] of Object.entries(report.runs)) console.log(`  ${k}: ${v.error ? 'ERROR ' + v.error : 'ok'}${v.digest ? ' ticks=' + v.digest.ticks + ' digest=' + v.digest.sha256.slice(0, 12) : ''}`);
