/**
 * CMD-20261225-032 P0-A — Beta 6.4.2(기준선) vs Beta 6.4.3 후보(검격 위험 범위 표시) 실제 rAF 성능 비교.
 *
 * · 가상 rAF 아님: 실제 requestAnimationFrame 타임스탬프로 프레임 간격을 잰다.
 * · 환경: desktop(1280×800 dpr1, CPU 제한 없음) · mobile(390×844 dpr2, CPU 4×) · lowend(320×568 dpr2, CPU 6×).
 *   CPU 4×·6×는 CDP Emulation.setCPUThrottlingRate(모사)이며 실제 기기 성능이 아니다.
 * · 시나리오: practice-basic · practice-enhanced(크로노 패턴 연습 검격 레이저 기본형/강화형) ·
 *   impossible-rampage(불가능 폭주 검격 밀집: rampage elapsed 600~1080 구간, patternTick 720에서 5초 측정).
 * · 환경별 기준선·후보 각 5회, 같은 브라우저 세션에서 회차마다 기준선→후보 순서로 번갈아 실행.
 * · 지표: FPS(캔버스 렌더 프레임/초) · steps/s · 프레임 간격 p50/p95/p99/max · 33ms·50ms 초과 프레임 ·
 *   프레임 작업 시간(rAF 콜백 dur) · Canvas draw 시간 · 호출 수 · 평균 경고선/탄환 수.
 * · /rest/v1/** 요청은 차단(운영 DB 요청·쓰기 0). 콘솔·페이지 오류 기록.
 *
 * 실행 예:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/beta643PerfP0.mjs --env desktop --scenes practice-basic,practice-enhanced,impossible-rampage \
 *        --runs 5 --measure-ms 5000 --out docs/data/beta-643/release/p0/perf
 */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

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
const BASE_DIST = path.resolve(args['base-dist'] ?? '.tmp-test/dist-base');
const CAND_DIST = path.resolve(args['cand-dist'] ?? '.tmp-test/dist-cand');
const ENV = args.env ?? 'desktop';
const SCENES = (args.scenes ?? 'practice-basic,practice-enhanced,impossible-rampage').split(',').map((s) => s.trim()).filter(Boolean);
const RUNS = Number(args.runs ?? 5);
const MEASURE_MS = Number(args['measure-ms'] ?? 5000);
const OUT = path.resolve(args.out ?? path.join('docs', 'data', 'beta-643', 'release', 'p0', 'perf'));
const PORT0 = Number(process.env.QA_PORT ?? 4750) + Math.floor(Math.random() * 100);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const ENVS = {
  desktop: { label: 'Desktop 1280×800 dpr1 · CPU 제한 없음', viewport: { width: 1280, height: 800 }, dpr: 1, mobile: false, touch: false, cpu: 1 },
  mobile: { label: 'Mobile 390×844 dpr2 · CPU 4×', viewport: { width: 390, height: 844 }, dpr: 2, mobile: true, touch: true, ua: UA_ANDROID, cpu: 4 },
  lowend: { label: 'Lowend 320×568 dpr2 · CPU 6×', viewport: { width: 320, height: 568 }, dpr: 2, mobile: true, touch: true, ua: UA_ANDROID, cpu: 6 },
};
fs.mkdirSync(OUT, { recursive: true });

function serve(dir, port) {
  const server = http.createServer((req, res) => {
    let u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (u.startsWith('/BBS/')) u = u.slice(5);
    if (!u || u === '/') u = 'index.html';
    const f = path.join(dir, path.normalize(u));
    if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
    const ext = path.extname(f);
    const gz = ['.html', '.js', '.css'].includes(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
    const body = gz ? zlib.gzipSync(fs.readFileSync(f)) : fs.readFileSync(f);
    res.writeHead(200, { 'Content-Type': MIME[ext] ?? 'application/octet-stream', 'Content-Length': String(body.length), ...(gz ? { 'Content-Encoding': 'gzip' } : {}), 'Cache-Control': 'no-store' });
    res.end(body);
  });
  return new Promise((r) => server.listen(port, '127.0.0.1', () => r(server)));
}
const baseServer = await serve(BASE_DIST, PORT0);
const candServer = await serve(CAND_DIST, PORT0 + 1);

function INSTRUMENT() {
  const C = { on: false, frames: [], cur: null, perfNow: performance.now.bind(performance), keepInvuln: false };
  window.__p0 = C;
  const classify = (c) => {
    if (!c || typeof c !== 'object') return null;
    if (Array.isArray(c.bullets) && c.boss && c.player && typeof c.tick === 'number' && 'rampageActive' in c && !c.engine && !c.gk) return 'chrono';
    if (c.gk && c.player && 'enhancedSlash' in c) return 'gearknight';
    if (c.engine && c.player && Array.isArray(c.patterns)) return 'void';
    if (c.program && typeof c.clock === 'number' && !c.boss && !c.engine && !c.gk) return 'mirror';
    return null;
  };
  C.readRaw = () => {
    const canvas = [...document.querySelectorAll('canvas')].find((c) => c.width === 480 && c.height === 480) ?? document.querySelector('canvas');
    if (!canvas) return null;
    const fk = Object.keys(canvas).find((k) => k.startsWith('__reactFiber$'));
    if (!fk) return null;
    let root = canvas[fk]; while (root.return) root = root.return;
    const stack = [root]; let guard = 0;
    while (stack.length && guard < 5000) {
      guard += 1; const f = stack.pop(); if (!f) continue;
      let hook = f.memoizedState; let hidx = 0;
      while (hook && hidx < 220) {
        const ms = hook.memoizedState;
        if (ms && typeof ms === 'object' && ms.current && typeof ms.current === 'object') {
          const boss = classify(ms.current);
          if (boss) return { ref: ms.current, boss };
        }
        hook = hook.next; hidx += 1;
      }
      if (f.child) stack.push(f.child); if (f.sibling) stack.push(f.sibling);
    }
    return null;
  };
  C.readState = () => {
    const raw = C.readRaw();
    if (!raw) return null;
    const s = raw.ref;
    if (raw.boss !== 'chrono') return { boss: raw.boss, tick: s.tick ?? null, overlay: s.overlay ?? null };
    const blades = Array.isArray(s.boss?.blades) ? s.boss.blades : [];
    return {
      boss: 'chrono', tick: s.tick, overlay: s.overlay, turn: s.turn, hp: s.player.hp, invuln: s.player.invuln,
      attackKind: s.boss.attackKind, patternTick: s.boss.patternTick, rampage: !!s.rampageActive,
      blades: blades.length, bladesUnfired: blades.filter((l) => !l.fired).length,
      bullets: Array.isArray(s.bullets) ? s.bullets.length : 0,
    };
  };
  C.forceStart = (opts) => {
    const raw = C.readRaw();
    if (!raw || raw.boss !== 'chrono') return { ok: false, reason: 'no chrono' };
    const s = raw.ref;
    if (opts && opts.rampage) {
      s.turn = 'boss'; s.overlay = 'bossTurn';
      s.rampageActive = true; s.rampageStarted = true;
      s.bullets = []; s.boss.blades = [];
      s.boss.attackKind = 'rampage';
      s.boss.attackDuration = 120 + 1374;
      s.boss.patternTick = opts.patternTick ?? 720;
      s.boss.attackTimer = s.boss.attackDuration - s.boss.patternTick;
      s.boss.attackedThisTurn = false;
      s.fx.freeze = 0;
      s.bossHits = 3; // 실제 폭주 진입과 같은 4단계(bossHits 3 → hp 4)
      if (s.boss && typeof s.boss.hp === 'number') s.boss.hp = 4;
      s.player.hp = 5; s.player.invuln = 999999;
    } else {
      s.player.invuln = 999999;
      if (s.fx) s.fx.freeze = 0;
    }
    return { ok: true, state: C.readState() };
  };
  const nativeRaf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => nativeRaf((ts) => {
    let rec = null; const t0 = C.perfNow();
    if (C.on) { rec = { ts, dur: 0, drawT: 0, calls: 0, st: null }; C.cur = rec; }
    try { cb(ts); } finally {
      if (rec) {
        rec.dur = +(C.perfNow() - t0).toFixed(4);
        C.cur = null;
        try { rec.st = C.readState(); } catch { /* noop */ }
        C.frames.push(rec);
      }
    }
  });
  const FN_TIME = ['fillText', 'drawImage', 'stroke', 'fill', 'arc', 'beginPath', 'createLinearGradient', 'createRadialGradient'];
  const FN_COUNT = ['save', 'restore', 'translate', 'rotate', 'scale', 'moveTo', 'lineTo', 'fillRect', 'strokeRect', 'arcTo', 'closePath', 'ellipse', 'quadraticCurveTo', 'bezierCurveTo', 'setLineDash', 'clearRect', 'clip', 'strokeText'];
  const PROP = ['shadowBlur', 'fillStyle', 'strokeStyle', 'font', 'globalAlpha', 'textAlign', 'lineWidth', 'shadowColor'];
  const proto = CanvasRenderingContext2D.prototype;
  for (const name of FN_TIME) {
    const orig = proto[name]; if (typeof orig !== 'function') continue;
    proto[name] = function (...a) {
      const cur = C.cur;
      if (!cur) return orig.apply(this, a);
      const t0 = C.perfNow(); const r = orig.apply(this, a); const dt = C.perfNow() - t0;
      cur.calls += 1; cur.drawT += dt;
      return r;
    };
  }
  for (const name of FN_COUNT) {
    const orig = proto[name]; if (typeof orig !== 'function') continue;
    proto[name] = function (...a) {
      const cur = C.cur;
      if (cur) cur.calls += 1;
      return orig.apply(this, a);
    };
  }
  for (const prop of PROP) {
    const d = Object.getOwnPropertyDescriptor(proto, prop); if (!d || !d.set) continue;
    Object.defineProperty(proto, prop, {
      configurable: true, enumerable: d.enumerable, get: d.get,
      set(v) { const cur = C.cur; if (cur) cur.calls += 1; return d.set.call(this, v); },
    });
  }
  C.start = () => { C.frames = []; C.on = true; };
  C.stop = () => {
    C.on = false;
    return C.frames.map((f) => ({ ts: +f.ts.toFixed(3), dur: f.dur, drawT: +f.drawT.toFixed(3), calls: f.calls, tick: f.st ? f.st.tick : null, overlay: f.st ? f.st.overlay : null, blades: f.st ? f.st.blades : null, bladesUnfired: f.st ? f.st.bladesUnfired : null, bullets: f.st ? f.st.bullets : null, rampage: f.st ? f.st.rampage : null }));
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function gotoTitle(page, base) {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 30000 });
  await sleep(120);
}
async function openScene(page, base, scene) {
  if (scene === 'practice-basic' || scene === 'practice-enhanced') {
    await gotoTitle(page, base);
    await page.getByRole('button', { name: /패턴 연습/ }).click();
    await page.getByRole('heading', { name: '패턴 연습' }).waitFor({ timeout: 10000 });
    await page.getByRole('button', { name: '크로노', exact: true }).click(); await sleep(100);
    await page.locator('button', { hasText: '검격 레이저' }).first().click(); await sleep(80);
    await page.getByRole('button', { name: scene === 'practice-basic' ? /기본형/ : /강화형/ }).first().click(); await sleep(60);
    const start = page.getByRole('button', { name: /전투 시작|연습 시작/ }).first();
    await start.waitFor({ timeout: 20000 }); await sleep(80); await start.click();
    return;
  }
  if (scene === 'impossible-rampage') {
    await gotoTitle(page, base);
    await page.getByRole('button', { name: /보스 변경/ }).click();
    const card = page.locator('button', { hasText: '크로노' }).first();
    await card.scrollIntoViewIfNeeded(); await card.click(); await sleep(100);
    const label = page.locator('button', { hasText: '불가능' }).filter({ has: page.locator('span') }).first();
    await label.scrollIntoViewIfNeeded(); await label.click(); await sleep(80);
    await page.getByRole('button', { name: /보스전 도전/ }).click();
    const start = page.getByRole('button', { name: /전투 시작/ }).first();
    await start.waitFor({ timeout: 20000 }); await sleep(80); await start.click();
    return;
  }
  throw new Error(`unknown scene ${scene}`);
}

function quantile(sorted, p) { return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1))]; }
function dist(arr) {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b);
  const sum = s.reduce((a, v) => a + v, 0);
  return { n: s.length, avg: +(sum / s.length).toFixed(3), p50: +quantile(s, 0.5).toFixed(3), p90: +quantile(s, 0.9).toFixed(3), p95: +quantile(s, 0.95).toFixed(3), p99: +quantile(s, 0.99).toFixed(3), max: +s[s.length - 1].toFixed(3) };
}
function summarizeRun(frames, startedAt, stoppedAt) {
  const elapsedMs = stoppedAt - startedAt;
  const drawn = frames.filter((f) => f.calls > 0 && f.tick !== null);
  const ticks = drawn.map((f) => f.tick).filter((t) => typeof t === 'number');
  const sortedTicks = [...ticks].sort((a, b) => a - b);
  const intervals = [];
  for (let i = 1; i < drawn.length; i += 1) intervals.push(drawn[i].ts - drawn[i - 1].ts);
  const elapsedSec = elapsedMs / 1000;
  const fps = elapsedSec > 0 ? +(drawn.length / elapsedSec).toFixed(2) : null;
  const steps = ticks.length ? (sortedTicks[sortedTicks.length - 1] - sortedTicks[0]) : 0;
  const stepsPerSec = elapsedSec > 0 ? +(steps / elapsedSec).toFixed(2) : null;
  const over33 = intervals.filter((v) => v > 33.34).length;
  const over50 = intervals.filter((v) => v > 50).length;
  const meanOf = (key) => drawn.length ? +(drawn.reduce((a, f) => a + (f[key] ?? 0), 0) / drawn.length).toFixed(3) : null;
  return {
    elapsedMs,
    rafCallbacks: frames.length,
    drawnFrames: drawn.length,
    fps, steps, stepsPerSec,
    frameIntervalMs: dist(intervals),
    over33Ms: { count: over33, pct: intervals.length ? +(100 * over33 / intervals.length).toFixed(2) : null },
    over50Ms: { count: over50, pct: intervals.length ? +(100 * over50 / intervals.length).toFixed(2) : null },
    rafWorkMs: dist(drawn.map((f) => f.dur)),
    canvasDrawMs: dist(drawn.map((f) => f.drawT)),
    canvasCallsAvg: meanOf('calls'),
    bladesAvg: meanOf('blades'), bladesUnfiredAvg: meanOf('bladesUnfired'), bulletsAvg: meanOf('bullets'),
    firstTick: ticks.length ? sortedTicks[0] : null, lastTick: ticks.length ? sortedTicks[sortedTicks.length - 1] : null,
  };
}

const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
const envCfg = ENVS[ENV];
const report = {
  generatedAt: new Date().toISOString(), cmd: 'CMD-20261225-032 P0-A', env: ENV, envLabel: envCfg.label,
  method: '실제 rAF 타임스탬프 · CDP CPU 스로틀(모사) · headless Chromium 소프트웨어 래스터 · 같은 세션에서 회차마다 기준선→후보 교대',
  baseDist: BASE_DIST, candDist: CAND_DIST, runs: RUNS, measureMs: MEASURE_MS, scenes: SCENES,
  base: { label: 'Beta 6.4.2 기준선 152c6c6', results: [] }, cand: { label: 'Beta 6.4.3 후보(B) fb214bf', results: [] },
};

async function runOnce(label, base) {
  const context = await browser.newContext({
    viewport: envCfg.viewport, deviceScaleFactor: envCfg.dpr, isMobile: envCfg.mobile, hasTouch: envCfg.touch,
    ...(envCfg.ua ? { userAgent: envCfg.ua } : {}),
  });
  const page = await context.newPage();
  const errors = []; const dbWrites = []; const dbRequests = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Supabase|Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 200)); });
  page.on('request', (req) => { if (/\/rest\/v1\//.test(req.url())) { dbRequests.push(req.method()); if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method())) dbWrites.push(req.method()); } });
  await page.route('**/rest/v1/**', (route) => route.abort());
  await page.addInitScript(INSTRUMENT);
  const cdp = await context.newCDPSession(page);
  if (envCfg.cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: envCfg.cpu });
  const out = { label, scene: base.scene, run: base.run, summary: null, errors: [], dbWrites: 0, dbRequests: 0 };
  try {
    await openScene(page, base.url, base.scene);
    // 캔버스·상태 준비 대기
    for (let i = 0; i < 60; i += 1) {
      const st = await page.evaluate(() => window.__p0.readState());
      if (st && st.boss === 'chrono' && st.tick > 0) break;
      await sleep(100);
    }
    if (base.scene === 'impossible-rampage') {
      const forced = await page.evaluate(() => window.__p0.forceStart({ rampage: true, patternTick: 720 }));
      if (!forced.ok) throw new Error(`rampage inject failed ${JSON.stringify(forced)}`);
    } else {
      await page.evaluate(() => window.__p0.forceStart({}));
    }
    await sleep(700); // 워밍업(장면 안정화)
    const t0 = Date.now();
    await page.evaluate(() => window.__p0.start());
    await sleep(MEASURE_MS);
    const frames = await page.evaluate(() => window.__p0.stop());
    const t1 = Date.now();
    const stEnd = await page.evaluate(() => window.__p0.readState());
    out.summary = summarizeRun(frames, t0, t1);
    out.endState = stEnd;
  } catch (e) {
    out.error = String(e && e.stack ? e.stack : e).slice(0, 800);
  }
  out.errors = errors.slice(0, 5); out.dbWrites = dbWrites.length; out.dbRequests = dbRequests.length;
  await context.close();
  return out;
}

try {
  for (const scene of SCENES) {
    for (let r = 1; r <= RUNS; r += 1) {
      const b = await runOnce('base', { scene, run: r, url: `http://127.0.0.1:${PORT0}/BBS/` });
      report.base.results.push(b);
      console.log(`[${ENV}/${scene}] base  run${r} ${b.error ? `ERROR ${b.error.slice(0, 160)}` : `fps=${b.summary.fps} steps/s=${b.summary.stepsPerSec} p95=${b.summary.frameIntervalMs?.p95} durAvg=${b.summary.rafWorkMs?.avg} blades=${b.summary.bladesAvg} bullets=${b.summary.bulletsAvg}`}`);
      const c = await runOnce('cand', { scene, run: r, url: `http://127.0.0.1:${PORT0 + 1}/BBS/` });
      report.cand.results.push(c);
      console.log(`[${ENV}/${scene}] cand  run${r} ${c.error ? `ERROR ${c.error.slice(0, 160)}` : `fps=${c.summary.fps} steps/s=${c.summary.stepsPerSec} p95=${c.summary.frameIntervalMs?.p95} durAvg=${c.summary.rafWorkMs?.avg} blades=${c.summary.bladesAvg} bullets=${c.summary.bulletsAvg}`}`);
    }
  }
} finally {
  await browser.close();
  baseServer.close(); candServer.close();
}

const median = (arr) => { const s = arr.filter((v) => typeof v === 'number' && Number.isFinite(v)).sort((a, b) => a - b); return s.length ? +s[Math.floor(s.length / 2)].toFixed(3) : null; };
function aggregate(results) {
  const ok = results.filter((r) => r.summary);
  if (!ok.length) return null;
  const pick = (fn) => median(ok.map(fn));
  return {
    runs: ok.length,
    fps: pick((r) => r.summary.fps),
    stepsPerSec: pick((r) => r.summary.stepsPerSec),
    frameIntervalP50: pick((r) => r.summary.frameIntervalMs.p50),
    frameIntervalP95: pick((r) => r.summary.frameIntervalMs.p95),
    frameIntervalP99: pick((r) => r.summary.frameIntervalMs.p99),
    frameIntervalMax: pick((r) => r.summary.frameIntervalMs.max),
    over33Count: pick((r) => r.summary.over33Ms.count),
    over50Count: pick((r) => r.summary.over50Ms.count),
    rafWorkAvg: pick((r) => r.summary.rafWorkMs.avg),
    rafWorkP95: pick((r) => r.summary.rafWorkMs.p95),
    canvasDrawAvg: pick((r) => r.summary.canvasDrawMs.avg),
    canvasDrawP95: pick((r) => r.summary.canvasDrawMs.p95),
    canvasCallsAvg: pick((r) => r.summary.canvasCallsAvg),
    bladesAvg: pick((r) => r.summary.bladesAvg),
    bladesUnfiredAvg: pick((r) => r.summary.bladesUnfiredAvg),
    bulletsAvg: pick((r) => r.summary.bulletsAvg),
  };
}
report.summaryByScene = {};
for (const scene of SCENES) {
  const b = aggregate(report.base.results.filter((r) => r.scene === scene));
  const c = aggregate(report.cand.results.filter((r) => r.scene === scene));
  const rel = (bv, cv) => (typeof bv === 'number' && bv !== 0 && typeof cv === 'number' ? +(((cv - bv) / bv) * 100).toFixed(2) : null);
  report.summaryByScene[scene] = {
    base: b, cand: c,
    deltaPct: b && c ? {
      fps: rel(b.fps, c.fps), frameIntervalP95: rel(b.frameIntervalP95, c.frameIntervalP95), frameIntervalP99: rel(b.frameIntervalP99, c.frameIntervalP99),
      rafWorkAvg: rel(b.rafWorkAvg, c.rafWorkAvg), canvasDrawAvg: rel(b.canvasDrawAvg, c.canvasDrawAvg), over33Count: rel(b.over33Count, c.over33Count),
    } : null,
  };
}
const outFile = path.join(OUT, `${ENV}.json`);
fs.writeFileSync(outFile, `${JSON.stringify(report, null, 2)}\n`);
console.log(`summary[${ENV}] ${JSON.stringify(report.summaryByScene)}`);
console.log('saved', outFile);
