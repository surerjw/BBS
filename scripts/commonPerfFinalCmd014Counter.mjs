/**
 * CMD-20261225-014 P0 — 버전별 반격 UI(진입·안내 문구 전환·작업 시간) 실게임 rAF 계측.
 *   `counterUiRealPerf.mjs`(CMD-012) 기반에 프레임 타임스탬프·라벨 문구('반격 타이밍'/'지금이다!') 전환 기록을 추가.
 *
 * CMD-20261225-012 P0-B(실게임 4보스 반격 구간 프로파일) · P4(모바일 반격 구간 프레임 비교) — 실제 rAF 기반 측정.
 *
 * · 브라우저 rAF 를 감싸 프레임 콜백 시간(dur) · Canvas 연산 호출 수/시간(profile) · 프레임 끝 시점의 전투 상태
 *   (overlay·counterTimer·perfect)를 기록한다. 상태는 React fiber(읽기 전용) + 미러는 window.__mirrorBattle.read().
 * · 반격 구간 프레임 = overlay==='playerTurn' && counterTimer>0, 비반격(공격) 구간 = overlay==='bossTurn'.
 * · 시나리오:
 *    chrono | gearknight | void | mirror : 타이틀 → 보스 변경 → 난이도(기본 보통) → 보스전 도전 → 전투 시작, 무입력.
 *    mirror-counter : 패턴 연습 → 미러 → '반격 타이밍만 연습' → 기본형 (열자마자 반격 창).
 * · 환경: desktop(1280×800 dpr1) · mobile(390×844 dpr2 isMobile CPU 4× + 1.6Mbps/93.75kbps/RTT150) · lowend(320×568 dpr2 CPU 6×).
 *   headless Chromium 131 소프트웨어 래스터(CPU 스로틀 모사) — 실제 기기 GPU 성능 아님.
 *
 * 실행 예:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers LD_LIBRARY_PATH=... \
 *   node scripts/counterUiRealPerf.mjs --dist dist-baseline --label baseline --scenario mirror-counter --env mobile --runs 5 \
 *        --out docs/data/counter-ui-cmd012/perf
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
const DIST = path.resolve(args.dist ?? 'dist-baseline');
const LABEL = args.label ?? 'baseline';
const SCENARIO = args.scenario ?? 'mirror-counter';
const ENV = args.env ?? 'desktop';
const RUNS = Number(args.runs ?? 5);
const OUT = path.resolve(args.out ?? 'docs/data/counter-ui-cmd012/perf');
const PORT = Number(process.env.QA_PORT ?? 4650) + Math.floor(Math.random() * 120);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const ENVS = {
  desktop: { label: 'Desktop 1280×800 dpr1 · CPU/네트워크 제한 없음', viewport: { width: 1280, height: 800 }, dpr: 1, mobile: false, touch: false, cpu: 1, net: null },
  mobile: { label: '모바일 390×844 dpr2 · CPU 4× · 1.6Mbps/93.75kbps · RTT 150ms', viewport: { width: 390, height: 844 }, dpr: 2, mobile: true, touch: true, ua: UA_ANDROID, cpu: 4, net: { latency: 150, downloadThroughput: 200000, uploadThroughput: 93750 } },
  lowend: { label: '저사양 모바일 320×568 dpr2 · CPU 6× · 1.6Mbps · RTT 150ms', viewport: { width: 320, height: 568 }, dpr: 2, mobile: true, touch: true, ua: UA_ANDROID, cpu: 6, net: { latency: 150, downloadThroughput: 200000, uploadThroughput: 93750 } },
};
fs.mkdirSync(OUT, { recursive: true });

const server = http.createServer((req, res) => {
  let u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (u.startsWith('/BBS/')) u = u.slice(5);
  if (!u || u === '/') u = 'index.html';
  const f = path.join(DIST, path.normalize(u));
  if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
  const ext = path.extname(f);
  const gz = ['.html', '.js', '.css'].includes(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
  const body = gz ? zlib.gzipSync(fs.readFileSync(f)) : fs.readFileSync(f);
  res.writeHead(200, { 'Content-Type': MIME[ext] ?? 'application/octet-stream', 'Content-Length': String(body.length), ...(gz ? { 'Content-Encoding': 'gzip' } : {}), 'Cache-Control': 'no-store' });
  res.end(body);
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
const base = `http://127.0.0.1:${PORT}/BBS/`;

function INSTRUMENT() {
  const C = {
    on: false, frames: [], cur: null, perfNow: performance.now.bind(performance),
    FN_TIME: ['fillText', 'drawImage', 'stroke', 'fill', 'arc', 'beginPath', 'createLinearGradient', 'createRadialGradient'],
    FN_COUNT: ['save', 'restore', 'translate', 'rotate', 'moveTo', 'lineTo', 'fillRect', 'strokeRect', 'arcTo', 'closePath', 'ellipse', 'quadraticCurveTo', 'bezierCurveTo', 'setLineDash'],
    PROP: ['shadowBlur', 'fillStyle', 'strokeStyle', 'font', 'globalAlpha', 'textAlign', 'lineWidth', 'shadowColor'],
  };
  window.__cp2 = C;
  const classify = (c) => {
    if (!c || typeof c !== 'object') return null;
    if (Array.isArray(c.bullets) && c.boss && c.player && typeof c.tick === 'number' && 'rampageActive' in c && !c.engine && !c.gk) return 'chrono';
    if (c.gk && c.player && 'enhancedSlash' in c) return 'gearknight';
    if (c.engine && c.player && Array.isArray(c.patterns)) return 'void';
    if (c.program && typeof c.clock === 'number' && !c.boss && !c.engine && !c.gk) return 'mirror';
    return null;
  };
  C.readState = () => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return null;
    const fk = Object.keys(canvas).find((k) => k.startsWith('__reactFiber$'));
    if (!fk) return null;
    let root = canvas[fk]; while (root.return) root = root.return;
    const stack = [root]; let guard = 0;
    while (stack.length && guard < 4000) {
      guard += 1; const f = stack.pop(); if (!f) continue;
      let hook = f.memoizedState; let hidx = 0;
      while (hook && hidx < 160) {
        const ms = hook.memoizedState;
        if (ms && typeof ms === 'object' && ms.current && typeof ms.current === 'object') {
          const boss = classify(ms.current);
          if (boss) {
            const s = ms.current;
            if (boss === 'mirror') {
              const r = window.__mirrorBattle && window.__mirrorBattle.read ? window.__mirrorBattle.read() : null;
              return { boss, tick: s.tick, overlay: r ? r.overlay : null, counterTimer: r && r.counterTimer !== undefined ? r.counterTimer : s.counterTimer, hp: r ? r.hp : null, bossHits: r ? r.hits : null };
            }
            return { boss, tick: s.tick, overlay: s.overlay, counterTimer: s.counterTimer, hp: s.playerHp, bossHits: s.bossHits, turn: s.turn };
          }
        }
        hook = hook.next; hidx += 1;
      }
      if (f.child) stack.push(f.child); if (f.sibling) stack.push(f.sibling);
    }
    return null;
  };
  const nativeRaf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => nativeRaf((ts) => {
    let rec = null; const t0 = C.perfNow();
    if (C.on) { rec = { ts, dur: 0, drawT: 0, opT: {}, op: {}, calls: 0, st: null }; C.cur = rec; }
    try { cb(ts); } finally {
      if (rec) { rec.dur = +(C.perfNow() - t0).toFixed(4); C.cur = null; try { rec.st = C.readState(); } catch { /* noop */ } C.frames.push(rec); }
    }
  });
  const proto = CanvasRenderingContext2D.prototype;
  for (const name of C.FN_TIME) {
    const orig = proto[name]; if (typeof orig !== 'function') continue;
    proto[name] = function (...a) {
      const cur = C.cur;
      if (!cur) return orig.apply(this, a);
      const t0 = C.perfNow(); const r = orig.apply(this, a); const dt = C.perfNow() - t0;
      cur.calls += 1; cur.op[name] = (cur.op[name] || 0) + 1; cur.opT[name] = (cur.opT[name] || 0) + dt; cur.drawT += dt;
      if (name === 'fillText') {
        const txt = String(a[0]);
        if (txt === '반격 타이밍' || txt === '지금이다!') { cur.labels = cur.labels || []; cur.labels.push(txt); }
        else if (/^\d+\.\ds$/.test(txt)) cur.timeTexts = (cur.timeTexts || 0) + 1;
      }
      if (name === 'drawImage') {
        const src = a[0];
        if (src && typeof src.width === 'number' && typeof src.height === 'number' && src.height <= 100 && src.width <= 260) {
          cur.diSizes = cur.diSizes || {};
          const key = src.width + 'x' + src.height;
          cur.diSizes[key] = (cur.diSizes[key] || 0) + 1;
          // 반격 라벨 스프라이트: '반격 타이밍'이 '지금이다!'보다 넓다(세로 44, DPR/폰트 메트릭에 따라 가로만 다름)
          if (src.height >= 30 && src.height <= 60 && src.width >= 60 && src.width <= 130) {
            if (!cur.labels) cur.labels = [];
            cur.labels.push(src.width >= 89 ? '반격 타이밍' : '지금이다!');
            cur.spriteDraws = (cur.spriteDraws || 0) + 1;
          }
        }
      }
      return r;
    };
  }
  for (const name of C.FN_COUNT) {
    const orig = proto[name]; if (typeof orig !== 'function') continue;
    proto[name] = function (...a) {
      const cur = C.cur;
      if (cur) { cur.calls += 1; cur.op[name] = (cur.op[name] || 0) + 1; }
      return orig.apply(this, a);
    };
  }
  for (const prop of C.PROP) {
    const d = Object.getOwnPropertyDescriptor(proto, prop); if (!d || !d.set) continue;
    Object.defineProperty(proto, prop, {
      configurable: true, enumerable: d.enumerable, get: d.get,
      set(v) { const cur = C.cur; if (cur) { cur.calls += 1; cur.op['set:' + prop] = (cur.op['set:' + prop] || 0) + 1; } return d.set.call(this, v); },
    });
  }
  C.start = () => { C.frames = []; C.on = true; C.t0 = C.perfNow(); };
  C.stop = () => { C.on = false; return C.frames.map((f) => ({ ts: +f.ts.toFixed(1), dur: f.dur, drawT: +f.drawT.toFixed(3), calls: f.calls, op: f.op, opT: Object.fromEntries(Object.entries(f.opT).map(([k, v]) => [k, +v.toFixed(3)])), labels: f.labels || [], timeTexts: f.timeTexts || 0, diSizes: f.diSizes || {}, overlay: f.st ? f.st.overlay : null, counterTimer: f.st ? f.st.counterTimer : null, boss: f.st ? f.st.boss : null, tick: f.st ? f.st.tick : null, hp: f.st ? f.st.hp : null, bossHits: f.st ? f.st.bossHits : null })); };
  C.getT0 = () => C.t0 || 0;
  C.progress = () => { let counter = 0, attack = 0, total = 0, last = null; for (const f of C.frames) { total += 1; const st = f.st; if (st) { last = st; if (st.overlay === 'playerTurn' && st.counterTimer > 0) counter += 1; else if (st.overlay === 'bossTurn') attack += 1; } } return { total, counter, attack, overlay: last ? last.overlay : null, counterTimer: last ? last.counterTimer : null }; };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function gotoTitle(page) {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 30000 });
  await sleep(150);
}
const CARD = { chrono: '크로노', gearknight: '기어 나이트', void: '보이드', mirror: '미러' };
async function startScenario(page) {
  if (SCENARIO === 'mirror-counter') {
    await gotoTitle(page);
    await page.getByRole('button', { name: /패턴 연습/ }).click();
    await page.getByRole('heading', { name: '패턴 연습' }).waitFor({ timeout: 10000 });
    await page.getByRole('button', { name: '미러', exact: true }).click(); await sleep(150);
    await page.getByRole('button', { name: /반격 타이밍만 연습/ }).click(); await sleep(100);
    await page.getByRole('button', { name: /기본형/ }).first().click();
    const start = page.getByRole('button', { name: /연습 시작|전투 시작/ }).first();
    await start.waitFor({ timeout: 15000 }); await sleep(120); await start.click();
    return;
  }
  await gotoTitle(page);
  await page.getByRole('button', { name: /보스 변경/ }).click();
  const card = page.locator('button', { hasText: CARD[SCENARIO] }).first();
  await card.scrollIntoViewIfNeeded(); await card.click(); await sleep(150);
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  const start = page.getByRole('button', { name: /전투 시작|연습 시작/ }).first();
  await start.waitFor({ timeout: 15000 }); await sleep(120); await start.click();
}

function dist(arr) {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b);
  const q = (p) => s[Math.min(s.length - 1, Math.max(0, Math.ceil(p * s.length) - 1))];
  const sum = s.reduce((a, v) => a + v, 0);
  return { n: s.length, avg: +(sum / s.length).toFixed(3), p50: +q(0.5).toFixed(3), p90: +q(0.9).toFixed(3), p99: +q(0.99).toFixed(3), max: +s[s.length - 1].toFixed(3) };
}
function summarize(frames) {
  const counter = frames.filter((f) => f.overlay === 'playerTurn' && f.counterTimer > 0);
  const attack = frames.filter((f) => f.overlay === 'bossTurn');
  const agg = (group) => {
    if (!group.length) return null;
    const sumOp = (k) => group.reduce((a, f) => a + (f.opT[k] || 0), 0);
    const sumOpN = (k) => group.reduce((a, f) => a + (f.op[k] || 0), 0);
    const opTotals = {}; const opTimeTotals = {};
    for (const f of group) { for (const [k, v] of Object.entries(f.op)) opTotals[k] = (opTotals[k] || 0) + v; for (const [k, v] of Object.entries(f.opT)) opTimeTotals[k] = (opTimeTotals[k] || 0) + v; }
    const round = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, +v.toFixed(2)]));
    return {
      frames: group.length,
      frameDur: dist(group.map((f) => f.dur)),
      drawT: dist(group.map((f) => f.drawT)),
      callsAvg: +(group.reduce((a, f) => a + f.calls, 0) / group.length).toFixed(1),
      fillTextCallsPerFrame: +(sumOpN('fillText') / group.length).toFixed(3),
      fillTextMsPerFrame: +(sumOp('fillText') / group.length).toFixed(4),
      drawImageCallsPerFrame: +(sumOpN('drawImage') / group.length).toFixed(3),
      drawImageMsPerFrame: +(sumOp('drawImage') / group.length).toFixed(4),
      opTotals, opTimeTotals: round(opTimeTotals),
      opTimePerFrame: Object.fromEntries(Object.entries(opTimeTotals).map(([k, v]) => [k, +(v / group.length).toFixed(4)])),
      frameOver33ms: group.filter((f) => f.dur > 33.34).length,
    };
  };
  const firstCounter = counter[0] || null;
  const firstAll = frames[0] || null;
  const perfectFrames = counter.filter((f) => (f.labels || []).includes('지금이다!'));
  const normalLabelFrames = counter.filter((f) => (f.labels || []).includes('반격 타이밍'));
  let labelTransitions = 0; let prevLabel = null;
  const labelSegments = [];
  for (const f of counter) {
    const lab = (f.labels || []).includes('지금이다!') ? '지금이다!' : (f.labels || []).includes('반격 타이밍') ? '반격 타이밍' : null;
    if (lab && prevLabel && lab !== prevLabel) labelTransitions += 1;
    if (lab) {
      const last = labelSegments[labelSegments.length - 1];
      if (last && last.label === lab) { last.frames += 1; last.endTs = f.ts; }
      else labelSegments.push({ label: lab, startTs: f.ts, endTs: f.ts, frames: 1 });
    }
    if (lab) prevLabel = lab;
  }
  const timing = {
    firstFrameTs: firstAll ? firstAll.ts : null,
    counterEntryMs: firstCounter && firstAll ? +(firstCounter.ts - firstAll.ts).toFixed(1) : null,
    firstLabelMs: firstCounter && firstAll ? +(firstCounter.ts - firstAll.ts).toFixed(1) : null,
    firstNormalLabelMs: normalLabelFrames[0] && firstAll ? +(normalLabelFrames[0].ts - firstAll.ts).toFixed(1) : null,
    firstPerfectLabelMs: perfectFrames[0] && firstAll ? +(perfectFrames[0].ts - firstAll.ts).toFixed(1) : null,
    normalLabelFrames: normalLabelFrames.length,
    perfectLabelFrames: perfectFrames.length,
    labelTransitions,
    timeTextFrames: counter.filter((f) => f.timeTexts > 0).length,
    drawImageSizes: (() => { const o = {}; for (const f of counter) for (const [k, v] of Object.entries(f.diSizes || {})) o[k] = (o[k] || 0) + v; return o; })(),
    labelSegments: labelSegments.map((s) => ({ ...s, startTs: firstAll ? +(s.startTs - firstAll.ts).toFixed(1) : null, endTs: firstAll ? +(s.endTs - firstAll.ts).toFixed(1) : null })),
  };
  return { counter: agg(counter), attack: agg(attack), framesAll: frames.length, timing }; 
}

const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
const envCfg = ENVS[ENV];
const report = { generatedAt: new Date().toISOString(), sc: SCENARIO, env: ENV, envLabel: envCfg.label, dist: DIST, label: LABEL, runs: [] };
for (let r = 1; r <= RUNS; r += 1) {
  const context = await browser.newContext({
    viewport: envCfg.viewport, deviceScaleFactor: envCfg.dpr, isMobile: envCfg.mobile, hasTouch: envCfg.touch,
    ...(envCfg.ua ? { userAgent: envCfg.ua } : {}),
  });
  const page = await context.newPage();
  const errors = []; const dbWrites = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Supabase|Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 200)); });
  await page.route('**/rest/v1/**', (route) => { if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(route.request().method())) dbWrites.push(route.request().method()); route.abort(); });
  await page.addInitScript(INSTRUMENT);
  const cdp = await context.newCDPSession(page);
  if (envCfg.cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: envCfg.cpu });
  if (envCfg.net) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: envCfg.net.latency, downloadThroughput: envCfg.net.downloadThroughput, uploadThroughput: envCfg.net.uploadThroughput });
  try {
    await startScenario(page);
    await sleep(120);
    await page.evaluate(() => window.__cp2.start());
    const t0 = Date.now();
    let prog = { counter: 0, attack: 0 };
    while (Date.now() - t0 < 45000) {
      await sleep(400);
      prog = await page.evaluate(() => window.__cp2.progress());
      if (prog.counter >= 270) break;
      if (SCENARIO !== 'mirror-counter' && prog.counter >= 250 && prog.overlay !== 'playerTurn') break;
      if (prog.overlay === 'defeat' || prog.overlay === 'victory') break;
    }
    const frames = await page.evaluate(() => window.__cp2.stop());
    const sum = summarize(frames);
    report.runs.push({ run: r, elapsedMs: Date.now() - t0, progress: prog, summary: sum, errors: errors.slice(0, 3), dbWrites: dbWrites.slice(0, 3) });
    console.log(`[${LABEL}/${SCENARIO}/${ENV}] run${r} counter=${sum.counter ? sum.counter.frames : 0} durP50=${sum.counter ? sum.counter.frameDur.p50 : '-'} drawP50=${sum.counter ? sum.counter.drawT.p50 : '-'} fillText/f=${sum.counter ? sum.counter.fillTextMsPerFrame : '-'}ms ftCalls=${sum.counter ? sum.counter.fillTextCallsPerFrame : '-'} diCalls=${sum.counter ? sum.counter.drawImageCallsPerFrame : '-'}`);
  } catch (e) {
    report.runs.push({ run: r, error: String(e && e.stack ? e.stack : e).slice(0, 600) });
    console.log(`[${LABEL}/${SCENARIO}/${ENV}] run${r} ERROR ${String(e?.message ?? e).slice(0, 200)}`);
  }
  await context.close();
}
await browser.close();
server.close();

// 중앙값 요약
const okRuns = report.runs.filter((r) => r.summary && r.summary.counter);
const med = (arr) => { const s = [...arr].sort((a, b) => a - b); return s.length ? +s[Math.floor(s.length / 2)].toFixed(3) : null; };
report.summary = okRuns.length ? {
  runs: okRuns.length,
  counterFrameDurP50: med(okRuns.map((r) => r.summary.counter.frameDur.p50)),
  counterFrameDurAvg: med(okRuns.map((r) => r.summary.counter.frameDur.avg)),
  counterDrawTP50: med(okRuns.map((r) => r.summary.counter.drawT.p50)),
  counterDrawTAvg: med(okRuns.map((r) => r.summary.counter.drawT.avg)),
  counterFillTextMsPerFrame: med(okRuns.map((r) => r.summary.counter.fillTextMsPerFrame)),
  counterFillTextCallsPerFrame: med(okRuns.map((r) => r.summary.counter.fillTextCallsPerFrame)),
  counterDrawImageMsPerFrame: med(okRuns.map((r) => r.summary.counter.drawImageMsPerFrame)),
  counterDrawImageCallsPerFrame: med(okRuns.map((r) => r.summary.counter.drawImageCallsPerFrame)),
  counterCallsAvg: med(okRuns.map((r) => r.summary.counter.callsAvg)),
  counterOver33ms: med(okRuns.map((r) => r.summary.counter.frameOver33ms)),
  counterEntryMs: med(okRuns.map((r) => r.summary.timing.counterEntryMs)),
  firstPerfectLabelMs: med(okRuns.map((r) => r.summary.timing.firstPerfectLabelMs)),
  labelTransitions: med(okRuns.map((r) => r.summary.timing.labelTransitions)),
  normalLabelFrames: med(okRuns.map((r) => r.summary.timing.normalLabelFrames)),
  perfectLabelFrames: med(okRuns.map((r) => r.summary.timing.perfectLabelFrames)),
  attackFrameDurP50: med(okRuns.filter((r) => r.summary.attack).map((r) => r.summary.attack.frameDur.p50)),
  attackDrawTP50: med(okRuns.filter((r) => r.summary.attack).map((r) => r.summary.attack.drawT.p50)),
} : null;
const outFile = path.join(OUT, `${SCENARIO}-${ENV}-${LABEL}.json`);
fs.writeFileSync(outFile, `${JSON.stringify(report, null, 2)}\n`);
console.log('summary', JSON.stringify(report.summary));
console.log('saved', outFile);
