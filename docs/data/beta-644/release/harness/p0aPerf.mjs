/**
 * CMD-20261225-041 P0-A — 정상 경로 직접 성능 비교 (F_normal vs A_normal, + A_recovered 첫 복구 프레임 비용).
 *   3경로: F_normal(수정 전 정상 캐시) / A_normal(수정 후 정상 캐시, 처음부터 흔들림 없음) / A_recovered(수정 후 1f 흔들림 → 복구)
 *   비교 기준: 정상 경로 반복 FPS 하락 5% 미만 · 중대 프레임 안정성 회귀 없음 · steps/s 동일 · p95/p99 · 33/50ms 초과 프레임 · 첫 복구 프레임 비용
 *   3환경: Desktop 1280×800 (CPU 1×) · Mobile 390×844 CPU 4× · Lowend 320×568 CPU 6× (CDP 모사)
 *   장면: 4보스 일반 반격 창(보스별) · 최초 피격 직후 반격 창 + 이후 두 번째 반격 창 · 크로노 무한 후기(cycle 3) ·
 *         기어 나이트 렌더링 부담 장면 · 미러 쉬움 300f 반격 창
 *   각 환경·장면·경로 최소 5회 교대(회차마다 순서 회전) 측정 · 같은 조건 강제 반격 창(실제 컴포넌트·실제 rAF).
 *   측정: 전체 프레임 간격 FPS/steps/s/p95/p99/33·50ms 초과 · rAF 작업 시간 · Canvas draw 시간 ·
 *         반격 라벨 fillText/drawImage 시간·호출 수·항등/비항등 폴백 · 첫 복구 프레임 비용.
 *   실행:
 *     PLAYWRIGHT_BROWSERS_PATH=... node docs/data/counter-ui-transform-fix-cmd040/harness/p4Perf.mjs \
 *       --env desktop --scenes boss-chrono,boss-gearknight --runs 5 --measure-ms 2000 \
 *       --pre-dist /workspace/BBS_counter_transform_cmd039/dist --cand-dist dist \
 *       --out-dir docs/data/beta-644/release/p0/perf
 */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const args = {};
for (let i = 2; i < process.argv.length; i += 1) {
  const k = process.argv[i]; if (!k.startsWith('--')) continue;
  const next = process.argv[i + 1];
  if (next === undefined || next.startsWith('--')) args[k.slice(2)] = true; else { args[k.slice(2)] = next; i += 1; }
}
const PRE_DIST = path.resolve(args['pre-dist'] ?? '/workspace/BBS_counter_transform_cmd039/dist');
const CAND_DIST = path.resolve(args['cand-dist'] ?? 'dist');
const ENV = args.env ?? 'desktop';
const SCENES = (args.scenes ?? 'boss-chrono').split(',').map((s) => s.trim()).filter(Boolean);
const RUNS = Number(args.runs ?? 5);
const MEASURE_MS = Number(args['measure-ms'] ?? 2000);
const OUT_DIR = path.resolve(args['out-dir'] ?? 'docs/data/beta-644/release/p0/perf');
fs.mkdirSync(OUT_DIR, { recursive: true });

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const ENVS = {
  desktop: { label: 'Desktop 1280×800 dpr1 · CPU 제한 없음', viewport: { width: 1280, height: 800 }, dpr: 1, mobile: false, touch: false, cpu: 1 },
  mobile: { label: 'Mobile 390×844 dpr2 · CPU 4×', viewport: { width: 390, height: 844 }, dpr: 2, mobile: true, touch: true, ua: UA_ANDROID, cpu: 4 },
  lowend: { label: 'Lowend 320×568 dpr2 · CPU 6×', viewport: { width: 320, height: 568 }, dpr: 2, mobile: true, touch: true, ua: UA_ANDROID, cpu: 6 },
};
const envCfg = ENVS[ENV];
if (!envCfg) throw new Error(`unknown env ${ENV}`);

function serve(distDir) {
  const server = http.createServer((req, res) => {
    let u = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (u.startsWith('/BBS/')) u = u.slice(5); if (!u || u === '/') u = 'index.html';
    const f = path.join(distDir, path.normalize(u));
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' }); res.end(fs.readFileSync(f));
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r(server)));
}
const preServer = await serve(PRE_DIST); const candServer = await serve(CAND_DIST);
const URLS = { pre: `http://127.0.0.1:${preServer.address().port}/BBS/`, cand: `http://127.0.0.1:${candServer.address().port}/BBS/` };
const CARD = { chrono: '크로노', gearknight: '기어 나이트', void: '보이드', mirror: '미러' };

function INSTRUMENT() {
  const C = { on: false, frames: [], cur: null, perfNow: performance.now.bind(performance), canvasCreate: 0 };
  window.__p4 = C;
  const nativeCreate = document.createElement.bind(document);
  document.createElement = function (tag, ...rest) { if (String(tag).toLowerCase() === 'canvas') C.canvasCreate += 1; return nativeCreate(tag, ...rest); };
  const classify = (c) => {
    if (!c || typeof c !== 'object') return null;
    if (Array.isArray(c.bullets) && c.boss && c.player && typeof c.tick === 'number' && 'rampageActive' in c && !c.engine && !c.gk) return 'chrono';
    if (c.gk && c.player && 'enhancedSlash' in c) return 'gearknight';
    if (c.engine && c.player && Array.isArray(c.patterns)) return 'void';
    if (c.program && typeof c.clock === 'number' && !c.boss && !c.engine && !c.gk) return 'mirror';
    return null;
  };
  const walk = (fn) => {
    for (const canvas of document.querySelectorAll('canvas')) {
      const fk = Object.keys(canvas).find((k) => k.startsWith('__reactFiber$')); if (!fk) continue;
      let root = canvas[fk]; while (root.return) root = root.return;
      const stack = [root]; let guard = 0;
      while (stack.length && guard < 6000) {
        guard += 1; const f = stack.pop(); if (!f) continue;
        let hook = f.memoizedState; let idx = 0;
        while (hook && idx < 220) {
          const ms = hook.memoizedState;
          if (ms && typeof ms === 'object' && ms.current && typeof ms.current === 'object') {
            const res = fn(ms.current);
            if (res) return res;
          }
          hook = hook.next; idx += 1;
        }
        if (f.child) stack.push(f.child); if (f.sibling) stack.push(f.sibling);
      }
    }
    return null;
  };
  C.readRaw = () => walk((c) => { const b = classify(c); return b ? { ref: c, boss: b } : null; });
  C.findMirrorFlow = () => walk((c) => (typeof c.overlay === 'string' && typeof c.difficulty === 'string' && 'hits' in c && 'stage' in c && 'cycle' in c && !('tick' in c) && !('program' in c) ? { current: c } : null));
  C.readState = () => {
    const raw = C.readRaw(); if (!raw) return null;
    const s = raw.ref;
    if (raw.boss === 'mirror') {
      const r = window.__mirrorBattle?.read?.() ?? {};
      return { boss: 'mirror', tick: s.tick, overlay: r.overlay ?? null, ct: r.counterTimer ?? s.counterTimer ?? 0, hp: r.hp ?? null, hits: r.hits ?? null, bullets: Array.isArray(s.program?.units) ? s.program.units.length : 0 };
    }
    return { boss: raw.boss, tick: s.tick, overlay: s.overlay ?? null, ct: s.counterTimer ?? 0, hp: s.player?.hp ?? null, bullets: Array.isArray(s.bullets) ? s.bullets.length : (s.gk ? 1 : 0) };
  };
  C.forceWindow = (opts) => {
    const raw = C.readRaw(); if (!raw) return { ok: false, reason: 'no scene' };
    const s = raw.ref;
    if (raw.boss === 'mirror') {
      const fl = C.findMirrorFlow(); if (!fl) return { ok: false, reason: 'no mirror flow' };
      s.counterTimer = opts.timer ?? 300; s.counterFlash = 0;
      fl.current.overlay = 'playerTurn';
      if (opts.shake && s.fx) { s.fx.shake = 8; s.fx.shakeMax = 8; s.fx.shakeMag = 3; }
      return { ok: true, boss: 'mirror', timer: opts.timer ?? 300 };
    }
    if (opts.cycle != null) s.cycle = opts.cycle;
    if (opts.stageNo != null) s.stageNo = opts.stageNo;
    s.turn = 'player'; s.overlay = 'playerTurn'; s.counterTimer = opts.timer ?? 270; s.counterConsumed = false; s.counterFlash = 0;
    if (opts.clear !== false) { s.bullets = []; if (s.boss && Array.isArray(s.boss.blades)) s.boss.blades = []; }
    if (opts.shake && s.fx) { s.fx.shake = 8; s.fx.shakeMax = 8; s.fx.shakeMag = 3; }
    return { ok: true, boss: raw.boss, timer: opts.timer ?? 270 };
  };
  const LABELS = new Set(['반격 타이밍', '지금이다!']);
  const isIdMat = (m) => !!m && Math.abs(m.a - 1) < 1e-6 && Math.abs(m.b) < 1e-6 && Math.abs(m.c) < 1e-6 && Math.abs(m.d - 1) < 1e-6 && Math.abs(m.e) < 1e-6 && Math.abs(m.f) < 1e-6;
  const nativeRaf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => nativeRaf((ts) => {
    let rec = null; const t0 = C.perfNow();
    if (C.on) { rec = { ts, dur: 0, drawT: 0, calls: 0, lfMs: 0, lfN: 0, lfId: 0, lfNonId: 0, ldMs: 0, ldN: 0, lmMs: 0, lmN: 0, ldId: 0, ldNonId: 0, st: null }; C.cur = rec; }
    try { cb(ts); } finally {
      if (rec) { rec.dur = +(C.perfNow() - t0).toFixed(4); C.cur = null; try { rec.st = C.readState(); } catch { /* noop */ } C.frames.push(rec); }
    }
  });
  const proto = CanvasRenderingContext2D.prototype;
  const oFill = proto.fillText; const oDraw = proto.drawImage; const oMeasure = proto.measureText;
  const addDraw = (cur, dt) => { if (cur) { cur.drawT += dt; cur.calls += 1; } };
  proto.fillText = function (text, x, y, ...rest) {
    const cur = C.cur; const isLabel = cur && LABELS.has(text) && this.canvas && this.canvas.isConnected;
    const t0 = C.perfNow(); const r = oFill.call(this, text, x, y, ...rest); const dt = C.perfNow() - t0;
    if (cur) { addDraw(cur, dt); if (isLabel) { cur.lfMs += dt; cur.lfN += 1; let id = false; try { id = isIdMat(this.getTransform()); } catch { id = false; } if (id) cur.lfId += 1; else cur.lfNonId += 1; } }
    return r;
  };
  proto.measureText = function (text, ...rest) {
    const cur = C.cur; const isLabel = cur && LABELS.has(text) && this.canvas && this.canvas.isConnected;
    const t0 = C.perfNow(); const r = oMeasure.call(this, text, ...rest); const dt = C.perfNow() - t0;
    if (isLabel) { cur.lmMs += dt; cur.lmN += 1; addDraw(cur, dt); }
    return r;
  };
  proto.drawImage = function (src, ...rest) {
    const cur = C.cur;
    const isLabelSprite = cur && rest.length === 2 && src && src.tagName === 'CANVAS' && !src.isConnected && this.canvas && this.canvas.isConnected && src.height === 44 && src.width >= 60 && src.width <= 140;
    const t0 = C.perfNow(); const r = oDraw.call(this, src, ...rest); const dt = C.perfNow() - t0;
    if (cur) { addDraw(cur, dt); if (isLabelSprite) { cur.ldMs += dt; cur.ldN += 1; let id = false; try { id = isIdMat(this.getTransform()); } catch { id = false; } if (id) cur.ldId += 1; else cur.ldNonId += 1; } }
    return r;
  };
  for (const name of ['stroke', 'fill', 'arc', 'beginPath', 'createLinearGradient', 'createRadialGradient']) {
    const orig = proto[name]; if (typeof orig !== 'function') continue;
    proto[name] = function (...a) { const cur = C.cur; if (!cur) return orig.apply(this, a); const t0 = C.perfNow(); const r = orig.apply(this, a); addDraw(cur, C.perfNow() - t0); return r; };
  }
  for (const name of ['save', 'restore', 'translate', 'rotate', 'scale', 'moveTo', 'lineTo', 'fillRect', 'strokeRect', 'arcTo', 'closePath', 'ellipse', 'quadraticCurveTo', 'bezierCurveTo', 'setLineDash', 'clearRect', 'clip', 'strokeText']) {
    const orig = proto[name]; if (typeof orig !== 'function') continue;
    proto[name] = function (...a) { const cur = C.cur; if (cur) cur.calls += 1; return orig.apply(this, a); };
  }
  for (const prop of ['shadowBlur', 'fillStyle', 'strokeStyle', 'font', 'globalAlpha', 'textAlign', 'lineWidth', 'shadowColor']) {
    const d = Object.getOwnPropertyDescriptor(proto, prop); if (!d || !d.set) continue;
    Object.defineProperty(proto, prop, { configurable: true, enumerable: d.enumerable, get: d.get, set(v) { const cur = C.cur; if (cur) cur.calls += 1; return d.set.call(this, v); } });
  }
  C.start = (label) => { C.frames = []; C.label = label; C.t0 = Date.now(); C.on = true; };
  C.stop = () => {
    C.on = false; const elapsedMs = Date.now() - C.t0;
    return { elapsedMs, frames: C.frames.map((f) => ({ ts: +f.ts.toFixed(3), dur: f.dur, drawT: +f.drawT.toFixed(3), calls: f.calls, lfMs: +f.lfMs.toFixed(4), lfN: f.lfN, lfId: f.lfId, lfNonId: f.lfNonId, ldMs: +f.ldMs.toFixed(4), ldN: f.ldN, ldId: f.ldId, ldNonId: f.ldNonId, lmMs: +f.lmMs.toFixed(4), lmN: f.lmN, ov: f.st ? f.st.overlay : null, ct: f.st ? f.st.ct : null, tick: f.st ? f.st.tick : null })) };
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function openBattleReal(page, url, boss, difficultyLabel = '보통') {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /보스 변경/ }).waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: /보스 변경/ }).click();
  const card = page.locator('button', { hasText: CARD[boss] }).first();
  await card.scrollIntoViewIfNeeded(); await card.click(); await sleep(40);
  if (difficultyLabel) {
    const d = page.locator('button', { hasText: difficultyLabel }).filter({ has: page.locator('span') }).first();
    if (await d.count()) { await d.click(); await sleep(30); }
  }
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  const start = page.getByRole('button', { name: /전투 시작|연습 시작/ }).first();
  await start.waitFor({ timeout: 10000 }); await start.click();
}
async function waitState(page, pred, timeoutMs = 5000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const st = await page.evaluate(() => window.__p4.readState());
    if (st && pred(st)) return st;
    await sleep(40);
  }
  return null;
}

async function runOnce(scene, pathName, round) {
  const isCand = pathName === 'A_normal' || pathName === 'A_recovered';
  const url = isCand ? URLS.cand : URLS.pre;
  const withShake = pathName === 'A_recovered';
  const context = await browser.newContext({ viewport: envCfg.viewport, deviceScaleFactor: envCfg.dpr, isMobile: envCfg.mobile, hasTouch: envCfg.touch, ...(envCfg.ua ? { userAgent: envCfg.ua } : {}) });
  const page = await context.newPage();
  const errors = []; const dbRequests = 0;
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Supabase|Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 200)); });
  await page.route('**/rest/v1/**', (route) => route.abort());
  await page.addInitScript(INSTRUMENT);
  const cdp = await context.newCDPSession(page);
  if (envCfg.cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: envCfg.cpu });
  const rec = { scene, path: pathName, round, segments: {}, errors: [] };
  try {
    const def = SCENE_DEFS[scene];
    await openBattleReal(page, url, def.boss, def.difficulty);
    const st = await waitState(page, (s) => s.tick > 0 && s.overlay === 'bossTurn', 5000);
    if (!st) throw new Error('battle did not reach bossTurn');
    if (def.waitBullets) await waitState(page, (s) => (s.bullets ?? 0) > 0, 2500);
    await sleep(260); // 워밍업
    // segment 1
    await page.evaluate((o) => { window.__p4.forceWindow(o); window.__p4.start('seg1'); }, { shake: withShake, clear: def.clear, timer: def.timer, cycle: def.cycle, stageNo: def.stageNo });
    await sleep(MEASURE_MS);
    const seg1 = await page.evaluate(() => window.__p4.stop());
    rec.segments.seg1 = seg1;
    if (def.secondWindow) {
      // 첫 창이 놓침으로 끝나 bossTurn 이 될 때까지 실제 시간 대기
      const ended = await waitState(page, (s) => s.overlay !== 'playerTurn' || s.ct <= 0, 4500);
      await sleep(120);
      // 두 번째 창 강제 오픈(정상 조건 — 흔들림 없음)
      await page.evaluate(() => { window.__p4.forceWindow({ shake: false, clear: true, timer: 270 }); window.__p4.start('seg2'); });
      await sleep(MEASURE_MS);
      rec.segments.seg2 = await page.evaluate(() => window.__p4.stop());
      rec.firstWindowEnded = !!ended;
    }
    rec.canvasCreate = await page.evaluate(() => window.__p4.canvasCreate);
    rec.errors = errors.slice(0, 3); rec.dbRequests = dbRequests;
  } catch (e) {
    rec.error = String(e && e.stack ? e.stack : e).slice(0, 400); rec.errors = errors.slice(0, 3);
    console.log(`[${ENV}/${scene}/${pathName}/r${round}] ERROR ${String(e?.message ?? e).slice(0, 160)}`);
  }
  await context.close();
  return rec;
}

const SCENE_DEFS = {
  'boss-chrono': { boss: 'chrono', difficulty: '보통', clear: true, timer: 270 },
  'boss-gearknight': { boss: 'gearknight', difficulty: '보통', clear: true, timer: 270 },
  'boss-void': { boss: 'void', difficulty: '보통', clear: true, timer: 270 },
  'boss-mirror': { boss: 'mirror', difficulty: '보통', clear: true, timer: 270 },
  'hit-first-second': { boss: 'chrono', difficulty: '보통', clear: true, timer: 270, secondWindow: true },
  'chrono-endless-late': { boss: 'chrono', difficulty: '무한', clear: true, timer: 270, cycle: 3, stageNo: 4 },
  'gearknight-heavy': { boss: 'gearknight', difficulty: '보통', clear: false, timer: 270, waitBullets: true },
  'mirror-easy-300': { boss: 'mirror', difficulty: '쉬움', clear: true, timer: 300 },
};

function quantile(sorted, p) { return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1))]; }
function dist(arr) {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b); const sum = s.reduce((a, v) => a + v, 0);
  return { n: s.length, avg: +(sum / s.length).toFixed(3), p50: +quantile(s, 0.5).toFixed(3), p95: +quantile(s, 0.95).toFixed(3), p99: +quantile(s, 0.99).toFixed(3), max: +s[s.length - 1].toFixed(3) };
}
function summarizeSeg(seg) {
  if (!seg || !seg.frames?.length) return null;
  const frames = seg.frames;
  const win = frames.filter((f) => f.ov === 'playerTurn');
  const g = win.length ? win : frames;
  const drawn = g.filter((f) => (f.calls ?? 0) > 0);
  const dset = drawn.length ? drawn : g;
  const intervals = []; for (let i = 1; i < dset.length; i += 1) intervals.push(dset[i].ts - dset[i - 1].ts);
  const span = dset.length > 1 ? (dset[dset.length - 1].ts - dset[0].ts) / 1000 : 0;
  const ticks = dset.map((f) => f.tick).filter((t) => typeof t === 'number'); const sortedT = [...ticks].sort((a, b) => a - b);
  const steps = ticks.length ? sortedT[sortedT.length - 1] - sortedT[0] : 0;
  const sum = (k) => dset.reduce((a, f) => a + (f[k] ?? 0), 0);
  const n = dset.length;
  let firstRecovery = null;
  for (let i = 0; i < dset.length; i += 1) if ((dset[i].ldN ?? 0) > 0) { firstRecovery = { index: i, frameDur: dset[i].dur, ct: dset[i].ct, tick: dset[i].tick }; break; }
  let firstBuild = null;
  for (let i = 0; i < dset.length; i += 1) if ((dset[i].lmN ?? 0) > 0) { firstBuild = { index: i, frameDur: dset[i].dur, ct: dset[i].ct }; break; }
  const over33 = intervals.filter((v) => v > 33.34).length; const over50 = intervals.filter((v) => v > 50).length;
  return {
    frames: n, spanSec: +span.toFixed(3), fps: span > 0 ? +(n / span).toFixed(2) : null, steps, stepsPerSec: span > 0 ? +(steps / span).toFixed(2) : null,
    frameInterval: dist(intervals), over33, over50,
    rafDur: dist(dset.map((f) => f.dur)), drawT: dist(dset.map((f) => f.drawT)), callsAvg: +(sum('calls') / n).toFixed(1),
    counterUiMsPerFrame: +(((sum('lfMs') + sum('ldMs') + sum('lmMs')) / n)).toFixed(4),
    labelFillMsPerFrame: +(sum('lfMs') / n).toFixed(4), labelFillNPerFrame: +(sum('lfN') / n).toFixed(3),
    labelFillIdTotal: sum('lfId'), labelFillNonIdTotal: sum('lfNonId'),
    labelDrawMsPerFrame: +(sum('ldMs') / n).toFixed(4), labelDrawNPerFrame: +(sum('ldN') / n).toFixed(3),
    labelMeasureMsPerFrame: +(sum('lmMs') / n).toFixed(4), labelMeasureNTotal: sum('lmN'),
    firstRecoveryFrame: firstRecovery, firstBuildFrame: firstBuild,
  };
}
function median(arr) { const s = [...arr].filter((v) => typeof v === 'number').sort((a, b) => a - b); return s.length ? +s[Math.floor(s.length / 2)].toFixed(3) : null; }

const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
const PATHS = ['F_normal', 'A_normal', 'A_recovered'];
const ORDER = [['F_normal', 'A_normal', 'A_recovered'], ['A_normal', 'A_recovered', 'F_normal'], ['A_recovered', 'F_normal', 'A_normal'], ['A_normal', 'F_normal', 'A_recovered'], ['F_normal', 'A_recovered', 'A_normal']];
const outFile = path.join(OUT_DIR, `${ENV}.json`);
let report = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : { generatedAt: new Date().toISOString(), cmd: 'CMD-20261225-041 P0-A', env: ENV, envLabel: envCfg.label, runs: RUNS, measureMs: MEASURE_MS, results: {} };
report.preDist = PRE_DIST; report.candDist = CAND_DIST;
for (const scene of SCENES) {
  report.results[scene] = report.results[scene] ?? {};
  const def = SCENE_DEFS[scene];
  for (let r = 1; r <= RUNS; r += 1) {
    const order = ORDER[(r - 1) % ORDER.length];
    for (const p of order) {
      const rec = await runOnce(scene, p, r);
      const segs = {};
      for (const [k, seg] of Object.entries(rec.segments)) segs[k] = summarizeSeg(seg);
      report.results[scene][p] = report.results[scene][p] ?? [];
      report.results[scene][p].push({ round: r, segs, canvasCreate: rec.canvasCreate, errors: rec.errors, error: rec.error ?? null });
      const s1 = segs.seg1;
      console.log(`[${ENV}/${scene}/${p}/r${r}] ${s1 ? `fps=${s1.fps} steps/s=${s1.stepsPerSec} durP95=${s1.rafDur.p95} ui=${s1.counterUiMsPerFrame}ms lfId=${s1.labelFillIdTotal} lfNonId=${s1.labelFillNonIdTotal} ldN/f=${s1.labelDrawNPerFrame}` : rec.error ?? 'no seg'}${segs.seg2 ? ` | seg2: fps=${segs.seg2.fps} ui=${segs.seg2.counterUiMsPerFrame} lfId=${segs.seg2.labelFillIdTotal} ldN/f=${segs.seg2.labelDrawNPerFrame}` : ''}`);
      fs.writeFileSync(outFile, `${JSON.stringify(report, null, 2)}\n`);
    }
  }
}
report.summary = report.summary ?? {}; report.summary[SCENES.join(',')] = {};
for (const scene of SCENES) {
  for (const p of PATHS) {
    const arr = report.results[scene]?.[p] ?? [];
    const segNames = [...new Set(arr.flatMap((x) => Object.keys(x.segs)))];
    report.summary[SCENES.join(',')][`${scene}:${p}`] = Object.fromEntries(segNames.map((sn) => {
      const ss = arr.map((x) => x.segs[sn]).filter(Boolean);
      const pick = (fn) => median(ss.map(fn));
      return [sn, {
        runs: ss.length,
        fps: pick((s) => s.fps), stepsPerSec: pick((s) => s.stepsPerSec),
        frameIntervalP95: pick((s) => s.frameInterval?.p95), frameIntervalP99: pick((s) => s.frameInterval?.p99),
        over33: pick((s) => s.over33), over50: pick((s) => s.over50),
        rafDurP50: pick((s) => s.rafDur?.p50), rafDurP95: pick((s) => s.rafDur?.p95), rafDurP99: pick((s) => s.rafDur?.p99), rafDurMax: median(ss.map((s) => s.rafDur?.max)),
        drawTP50: pick((s) => s.drawT?.p50), callsAvg: pick((s) => s.callsAvg),
        counterUiMsPerFrame: pick((s) => s.counterUiMsPerFrame), labelFillMsPerFrame: pick((s) => s.labelFillMsPerFrame),
        labelFillNPerFrame: pick((s) => s.labelFillNPerFrame), labelFillIdTotal: pick((s) => s.labelFillIdTotal), labelFillNonIdTotal: pick((s) => s.labelFillNonIdTotal),
        labelDrawMsPerFrame: pick((s) => s.labelDrawMsPerFrame), labelDrawNPerFrame: pick((s) => s.labelDrawNPerFrame),
        labelMeasureNTotal: pick((s) => s.labelMeasureNTotal),
        firstRecoveryDur: median(ss.map((s) => s.firstRecoveryFrame?.frameDur)),
        firstBuildDur: median(ss.map((s) => s.firstBuildFrame?.frameDur)),
      }];
    }));
  }
}
fs.writeFileSync(outFile, `${JSON.stringify(report, null, 2)}\n`);
console.log('saved', outFile);
await browser.close(); preServer.close(); candServer.close();
