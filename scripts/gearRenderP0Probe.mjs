/**
 * CMD-20261225-008 P0 — 기어 나이트 함수별 렌더링 비용 실측 프로ーブ (로컬 전용).
 *   · 비압축 빌드(dist-p0)에서 Canvas 2D 호출을 Error.stack 최상단 함수별로 귀속 → 함수별 콜/연산 수
 *   · CDP V8 Profiler 샘플링 → 함수별 JS self time(네이티브 캔버스 호출 대기 포함)
 *   · CDP Trace → Paint(소프트웨어 래스터) / FireAnimationFrame 시간
 * 실행 예:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/gearRenderP0Probe.mjs --dir dist-p0 --scenario rotor-enhanced --env desktop --ms 6000 --out docs/data/gearknight-render-cmd008/p0/rotor-enhanced-desktop.json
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
const ROOT = path.resolve(args.dir ?? 'dist-p0');
const ENV = args.env ?? 'desktop';
const MS = Number(args.ms ?? 6000);
const OUT = path.resolve(args.out ?? 'docs/data/gearknight-render-cmd008/p0/probe.json');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.mp3': 'audio/mpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };
const PORT = Number(process.env.QA_PORT ?? 4610);
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

const server = http.createServer((req, res) => {
  let u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (u.startsWith('/BBS/')) u = u.slice(5);
  if (!u || u === '/') u = 'index.html';
  const f = path.join(ROOT, path.normalize(u));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
  const ext = path.extname(f);
  const gz = ['.html', '.js', '.css'].includes(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
  const body = gz ? zlib.gzipSync(fs.readFileSync(f)) : fs.readFileSync(f);
  res.writeHead(200, { 'Content-Type': MIME[ext] ?? 'application/octet-stream', 'Content-Length': String(body.length), ...(gz ? { 'Content-Encoding': 'gzip' } : {}) });
  res.end(body);
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

function INIT() {
  const P = { counting: false, ops: {}, fnOps: {}, fnCalls: {}, frames: 0, rafFrames: 0, curFrameCalls: 0, frameLog: [] };
  window.__p0 = P;
  const FN = ['save', 'restore', 'translate', 'rotate', 'scale', 'transform', 'setTransform', 'resetTransform', 'beginPath', 'closePath', 'moveTo', 'lineTo', 'quadraticCurveTo', 'bezierCurveTo', 'arc', 'arcTo', 'ellipse', 'rect', 'roundRect', 'fill', 'stroke', 'fillRect', 'strokeRect', 'clearRect', 'clip', 'fillText', 'strokeText', 'measureText', 'setLineDash', 'createLinearGradient', 'createRadialGradient', 'createConicGradient', 'createPattern', 'getImageData', 'putImageData', 'drawImage'];
  const PROP = ['fillStyle', 'strokeStyle', 'globalAlpha', 'lineWidth', 'lineCap', 'lineJoin', 'shadowBlur', 'shadowColor', 'set:font', 'set:textAlign', 'set:textBaseline'];
  const ORIG = Error.stackTraceLimit;
  Error.stackTraceLimit = 14;
  const label = () => {
    const st = new Error().stack || '';
    const lines = st.split('\n');
    for (let i = 2; i < lines.length; i += 1) {
      const m = lines[i].match(/at (?:new )?([A-Za-z0-9_$.<>]+) \(/);
      if (!m) continue;
      const n = m[1];
      if (n === 'label' || n === 'record' || n.startsWith('proto.') || n.startsWith('CanvasRenderingContext2D') || n === 'Object.<anonymous>') continue;
      return n;
    }
    return 'unknown';
  };
  const proto = CanvasRenderingContext2D.prototype;
  const record = (op) => {
    const fn = label();
    P.curFrameCalls += 1;
    P.fnCalls[fn] = (P.fnCalls[fn] || 0) + 1;
    let o = P.fnOps[fn]; if (!o) { o = P.fnOps[fn] = {}; }
    o[op] = (o[op] || 0) + 1;
  };
  for (const name of FN) {
    const orig = proto[name];
    if (typeof orig !== 'function') continue;
    proto[name] = function (...a) { if (P.counting) record(name); return orig.apply(this, a); };
  }
  for (const p of PROP) {
    const prop = p.replace('set:', '');
    const d = Object.getOwnPropertyDescriptor(proto, prop);
    if (!d || !d.set) continue;
    Object.defineProperty(proto, prop, { configurable: true, enumerable: d.enumerable, get: d.get, set: function (v) { if (P.counting) record('set:' + prop); return d.set.call(this, v); } });
  }

  // rAF 프레임 경계 계측(캔버스 호출이 있는 rAF만 프레임으로 집계)
  const nativeRaf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = function (cb) {
    return nativeRaf((ts) => {
      P.rafFrames += 1;
      const before = P.curFrameCalls;
      const wasCounting = P.counting;
      //ゲーム loop 안에서만 counting: 대략 Canvas 2D 호출이 발생한 rAF = 게임 프레임
      P.counting = wasCounting || P.forceCount;
      try { cb(ts); } finally {
        P.counting = wasCounting;
        if (P.curFrameCalls > before) { P.frames += 1; P.frameLog.push(P.curFrameCalls - before); }
      }
    });
  };

  // React fiber 상태 읽기(commonPerfInstrument와 동일 분류; 가볍게)
  const classify = (c) => {
    if (c && c.gk && c.player && Array.isArray(c.particles) && 'enhancedSlash' in c) return true;
    return false;
  };
  P.readState = () => {
    const canvas = [...document.querySelectorAll('canvas')].find((c) => c.width === 480 && c.height === 480) ?? document.querySelector('canvas');
    if (!canvas) return null;
    const fk = Object.keys(canvas).find((k) => k.startsWith('__reactFiber$'));
    if (!fk) return null;
    let root = canvas[fk];
    while (root.return) root = root.return;
    const stack = [root];
    let guard = 0;
    while (stack.length && guard < 4000) {
      guard += 1;
      const f = stack.pop();
      if (!f) continue;
      let hook = f.memoizedState; let hidx = 0;
      while (hook && hidx < 200) {
        const ms = hook.memoizedState;
        if (ms && typeof ms === 'object' && ms.current && typeof ms.current === 'object' && classify(ms.current)) {
          const s = ms.current;
          return {
            tick: s.tick, overlay: s.overlay, stage: s.stageNo, cycle: s.cycle, kind: s.currentKind ?? null,
            thrown: s.gk.thrown.length, rotors: s.gk.rotors.length, slashes: s.gk.slashes.length,
            chain: s.gk.chainGears.length, rampage: !!s.rampageActive, hp: s.playerHp,
          };
        }
        hook = hook.next; hidx += 1;
      }
      if (f.child) stack.push(f.child);
      if (f.sibling) stack.push(f.sibling);
    }
    return null;
  };
  P.reset = () => { P.fnCalls = {}; P.fnOps = {}; P.frames = 0; P.rafFrames = 0; P.curFrameCalls = 0; P.frameLog = []; };
  P.forceCount = false;
  void ORIG;
}
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });

const envCfg = ENV === 'mobile'
  ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA_ANDROID, cpu: 4 }
  : ENV === 'lowend'
    ? { viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA_ANDROID, cpu: 6 }
    : { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false, cpu: 1 };

const context = await browser.newContext({ viewport: envCfg.viewport, deviceScaleFactor: envCfg.deviceScaleFactor, isMobile: envCfg.isMobile, hasTouch: envCfg.hasTouch, userAgent: envCfg.userAgent, locale: 'ko-KR' });
await context.addInitScript(INIT);
const page = await context.newPage();
const client = await context.newCDPSession(page);
if (envCfg.cpu > 1) await client.send('Emulation.setCPUThrottlingRate', { rate: envCfg.cpu });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
const base = `http://127.0.0.1:${PORT}/BBS/`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function gotoTitle() {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 30000 });
  await sleep(100);
}
async function selectBossDifficulty(bossName, difficultyLabel) {
  await page.getByRole('button', { name: /보스 변경/ }).click();
  const card = page.locator('button', { hasText: bossName }).first();
  await card.scrollIntoViewIfNeeded(); await card.click(); await sleep(100);
  if (difficultyLabel) { await page.getByRole('button', { name: new RegExp(difficultyLabel) }).first().click(); await sleep(80); }
}
async function challengeAndStart() {
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  const start = page.getByRole('button', { name: /전투 시작|연습 시작/ }).first();
  await start.waitFor({ timeout: 20000 }); await sleep(100); await start.click();
}
async function openPractice(patternLabel, tier = '강화형') {
  await gotoTitle();
  await page.getByRole('button', { name: /패턴 연습/ }).click();
  await page.getByRole('heading', { name: '패턴 연습' }).waitFor({ timeout: 10000 });
  await page.getByRole('button', { name: '기어 나이트', exact: true }).click(); await sleep(120);
  await page.locator('button', { hasText: patternLabel }).first().click(); await sleep(80);
  await page.getByRole('button', { name: new RegExp(tier) }).first().click();
  const start = page.getByRole('button', { name: /전투 시작|연습 시작/ }).first();
  await start.waitFor({ timeout: 20000 }); await sleep(80); await start.click();
}
async function gotoPlaytest(v) {
  await page.goto(`${base}?playtest=${v}`, { waitUntil: 'domcontentloaded' });
  const start = page.getByRole('button', { name: '전투 시작' }).first();
  await start.waitFor({ timeout: 30000 }); await sleep(100); await start.click();
}

const SCENARIOS = {
  'easy-stage1': async () => { await gotoTitle(); await selectBossDifficulty('기어 나이트', '쉬움'); await challengeAndStart(); },
  'hard-stage1': async () => { await gotoTitle(); await selectBossDifficulty('기어 나이트', '어려움'); await challengeAndStart(); },
  'impossible-stage1': async () => { await gotoTitle(); await selectBossDifficulty('기어 나이트', '불가능'); await challengeAndStart(); },
  'throw-basic': async () => { await openPractice('기어 던지기', '기본형'); },
  'throw-enhanced': async () => { await openPractice('기어 던지기', '강화형'); },
  'rotor-basic': async () => { await openPractice('회전기어', '기본형'); },
  'rotor-enhanced': async () => { await openPractice('회전기어', '강화형'); },
  'slash-basic': async () => { await openPractice('검격', '기본형'); },
  'slash-enhanced': async () => { await openPractice('검격', '강화형'); },
  'chain-basic': async () => { await openPractice('기어 톱니', '기본형'); },
  'chain-enhanced': async () => { await openPractice('기어 톱니', '강화형'); },
  'endless8': async () => { await gotoPlaytest(8); },
  'endless10': async () => { await gotoPlaytest(10); },
  'endless12': async () => { await gotoPlaytest(12); },
};
const scenario = args.scenario ?? 'rotor-enhanced';
if (!SCENARIOS[scenario]) throw new Error(`unknown scenario ${scenario}`);

try {
  // 워밍업 없이 바로 전체 실행을 계측(측정 중 판정·상태가 기준과 달라지지 않게 무입력 정지 상태)
  await SCENARIOS[scenario]();
  await page.waitForFunction(() => { const s = window.__p0.readState(); return s && s.tick >= 2; }, null, { timeout: 8000, polling: 40 }).catch(() => {});
  // 게임 오버/전환으로 프레임이 멈추지 않도록 관측 중에는 상태만 기록.
  const COUNT = args.count !== 'false';
  await client.send('Profiler.enable');
  await client.send('Profiler.setSamplingInterval', { interval: 200 });
  await page.evaluate((count) => { window.__p0.reset(); window.__p0.forceCount = count; window.__p0.counting = count; }, COUNT);
  const states = [];
  const stateTimer = setInterval(async () => {
    try { const s = await page.evaluate(() => window.__p0.readState()); if (s) states.push(s); } catch { /* page busy */ }
  }, 250);
  const traceEvents = [];
  const onData = (d) => traceEvents.push(...d.value);
  client.on('Tracing.dataCollected', onData);
  const traceDone = new Promise((r) => client.once('Tracing.tracingComplete', r));
  await client.send('Tracing.start', { categories: 'devtools.timeline,blink,cc', transferMode: 'ReportEvents' });
  await client.send('Profiler.start');
  const t0 = Date.now();
  await sleep(MS);
  const { profile } = await client.send('Profiler.stop');
  const tEnd = Date.now();
  await client.send('Tracing.end');
  await traceDone;
  clearInterval(stateTimer);
  client.off('Tracing.dataCollected', onData);

  const p0 = await page.evaluate((count) => { const p = window.__p0; p.counting = false; return { fnCalls: p.fnCalls, fnOps: p.fnOps, frames: count ? p.frames : 0, frameLog: p.frameLog.slice(-400) }; }, COUNT);
  // 카운트 모드에서는 rAF 래퍼가 프레임을 세지만, 프로파일 전용 모드(count=false)에서도 게임 프레임 수를 세려면 rAF 수를 따로 센다.
  const rafFrames = await page.evaluate(() => window.__p0.rafFrames);

  // V8 프로파일: 노드별 self time 집계(함수명 기준, 익명/네이티브는 url로 묶음)
  const nodes = new Map(profile.nodes.map((n) => [n.id, n]));
  const total = profile.timeDeltas.reduce((a, v) => a + v, 0);
  const self = new Map();
  const selfByUrl = new Map();
  for (let i = 0; i < profile.samples.length; i += 1) {
    const n = nodes.get(profile.samples[i]);
    const dt = profile.timeDeltas[i] ?? 0;
    const cf = n.callFrame;
    const name = cf.functionName || '(anonymous)';
    self.set(name, (self.get(name) || 0) + dt);
    const url = (cf.url || '').split('/').pop() || '(native)';
    selfByUrl.set(url, (selfByUrl.get(url) || 0) + dt);
  }
  const selfTop = [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([name, us]) => ({ name, ms: +(us / 1000).toFixed(1), pct: +(us / Math.max(1, total) * 100).toFixed(2) }));

  // Trace 집계
  const meta = traceEvents.filter((e) => e.ph === 'M' && e.name === 'thread_name');
  const mainTids = new Set(meta.filter((m) => m.args && m.args.name === 'CrRendererMain').map((m) => `${m.pid}:${m.tid}`));
  const onMain = traceEvents.filter((e) => e.ph === 'X' && typeof e.dur === 'number' && mainTids.has(`${e.pid}:${e.tid}`));
  const agg = {};
  for (const e of onMain) { const a = agg[e.name] || (agg[e.name] = { n: 0, dur: 0 }); a.n += 1; a.dur += e.dur; }
  const pick = (k) => (agg[k] ? { n: agg[k].n, avgMs: +(agg[k].dur / agg[k].n / 1000).toFixed(3), totalMs: +(agg[k].dur / 1000).toFixed(1) } : null);
  const frames = rafFrames || 0;
  const callsPerFrame = {};
  for (const [fn, c] of Object.entries(p0.fnCalls)) callsPerFrame[fn] = +(c / Math.max(1, frames)).toFixed(2);
  const fnOpsPerFrame = {};
  for (const [fn, ops] of Object.entries(p0.fnOps)) {
    fnOpsPerFrame[fn] = {};
    for (const [op, c] of Object.entries(ops)) fnOpsPerFrame[fn][op] = +(c / Math.max(1, frames)).toFixed(2);
  }
  const frameLog = p0.frameLog || [];
  const avgCallsFrame = +(frameLog.reduce((a, v) => a + v, 0) / Math.max(1, frameLog.length)).toFixed(1);
  const durSec = (tEnd - t0) / 1000;
  const doc = {
    scenario, env: ENV, dir: ROOT, ms: MS, durationSec: +durSec.toFixed(2), generatedAt: new Date().toISOString(),
    frames, fps: +(frames / durSec).toFixed(1), avgCallsPerFrame: avgCallsFrame,
    statesSample: states.slice(0, 40),
    trace: { Paint: pick('Paint'), FireAnimationFrame: pick('FireAnimationFrame'), Layout: pick('Layout'), UpdateLayoutTree: pick('UpdateLayoutTree') },
    profileTotalMs: +(total / 1000).toFixed(1),
    selfTop, selfByUrl: [...selfByUrl.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([u, us]) => ({ url: u, ms: +(us / 1000).toFixed(1) })),
    callsPerFrame, fnOpsPerFrame, errors: errors.slice(0, 6),
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(doc, null, 2));
  console.log(`P0 ${scenario}/${ENV}: frames=${frames} fps=${doc.fps} calls/frame=${avgCallsFrame} Paint=${JSON.stringify(doc.trace.Paint)} rAF=${JSON.stringify(doc.trace.FireAnimationFrame)}`);
  console.log('top fn calls/frame:', Object.entries(callsPerFrame).sort((a, b) => b[1] - a[1]).slice(0, 18).map(([k, v]) => `${k}=${v}`).join(', '));
  console.log('top self ms:', selfTop.slice(0, 18).map((s) => `${s.name}=${s.ms}(${s.pct}%)`).join(', '));
  console.log('saved', OUT);
} finally {
  await context.close().catch(() => {});
  await browser.close().catch(() => {});
  server.close();
}
