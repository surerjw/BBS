/**
 * CMD-20261225-005 — 4보스 공통 성능·메모리·오디오 감사 P0/P1 실측 하네스.
 *   (소스 무변경 · 로컬 env-less dist 대상 · headless Chromium Playwright)
 *
 * 실행 예:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/commonPerfAudit.mjs --phase p0 --envs desktop --bosses chrono,gearknight,void,mirror --runs 5
 *
 *   --phase p0  : 공통 성능 기준선 (4보스 대표 고부하 시나리오 × 환경 × runs 회) → out/p0/<env>.json
 *   --phase p1  : 고부하 패턴별 프로파일 (시나리오별 1회, profile 모드: Canvas 연산별 횟수·시간) → out/p1/<scenario>.json
 *   --envs      : desktop,mobile,lowend,v60,v120,v144 (쉼표)
 *   --bosses    : chrono,gearknight,void,mirror (쉼표; p1은 --scenarios 우선)
 *   --scenarios : p1 시나리오 id (쉼표)
 *   --runs      : 환경×보스당 반복 수 (기본 5)
 *   --window    : 관측 창(ms). 미지정 시 시나리오 기본값
 *   --mode      : count(기본, 호출 횟수만) | profile(호출 횟수+소요 시간)
 *   --out       : 원자료 폴더 (기본 docs/data/common-perf-cmd005)
 */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { commonPerfInstrument } from './lib/commonPerfInstrument.mjs';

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
const PHASE = args.phase ?? 'p0';
const OUT = path.resolve(args.out ?? path.join('docs', 'data', 'common-perf-cmd005'));
const RUNS = Number(args.runs ?? 5);
const MODE = args.mode ?? (PHASE === 'p1' ? 'profile' : 'count');
const ROOT = path.resolve(args.dist ?? 'dist');
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.json': 'application/json', '.ico': 'image/x-icon' };

let PORT = 4390;
function createServer(rootDir) {
  const hits = [];
  const server = http.createServer((req, res) => {
    let urlPath = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    if (urlPath.startsWith('/BBS/')) urlPath = urlPath.slice('/BBS/'.length);
    if (!urlPath || urlPath === '/') urlPath = 'index.html';
    const filePath = path.normalize(path.join(rootDir, urlPath));
    if (!filePath.startsWith(rootDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      hits.push({ path: `/${urlPath}`, status: 404, bytes: 0 });
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('not found');
      return;
    }
    const ext = path.extname(filePath);
    const compressible = ['.html', '.js', '.css', '.svg', '.json'].includes(ext);
    const gz = compressible && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
    const raw = gz ? zlib.gzipSync(fs.readFileSync(filePath)) : null;
    const body = raw ?? fs.readFileSync(filePath);
    hits.push({ path: `/${urlPath}`, status: 200, bytes: body.length });
    res.writeHead(200, {
      'Content-Type': MIME[ext] ?? 'application/octet-stream',
      'Content-Length': String(body.length),
      'Cache-Control': /^assets\//.test(urlPath) ? 'public, max-age=600' : 'no-cache',
      ...(gz ? { 'Content-Encoding': 'gzip' } : {}),
    });
    res.end(body);
  });
  return new Promise((resolve) => server.listen(PORT, '127.0.0.1', () => resolve({ server, hits })));
}

const ENVS = {
  desktop: { label: 'Desktop 1280×800 · CPU/네트워크 제한 없음', viewport: { width: 1280, height: 800 }, dpr: 1, mobile: false, touch: false, cpu: 1, net: null },
  mobile: { label: '모바일 390×844 dpr2 · CPU 4× · 1.6Mbps/93.75kbps · RTT 150ms', viewport: { width: 390, height: 844 }, dpr: 2, mobile: true, touch: true, ua: UA_ANDROID, cpu: 4, net: { latency: 150, downloadThroughput: 200000, uploadThroughput: 93750 } },
  lowend: { label: '저사양 모바일 320×568 dpr2 · CPU 6× · 1.6Mbps · RTT 150ms', viewport: { width: 320, height: 568 }, dpr: 2, mobile: true, touch: true, ua: UA_ANDROID, cpu: 6, net: { latency: 150, downloadThroughput: 200000, uploadThroughput: 93750 } },
  v60: { label: '가상 60Hz rAF (Desktop 1280×800, CPU 제한 없음)', viewport: { width: 1280, height: 800 }, dpr: 1, mobile: false, touch: false, cpu: 1, net: null, virtualHz: 60 },
  v120: { label: '가상 120Hz rAF (Desktop 1280×800, CPU 제한 없음)', viewport: { width: 1280, height: 800 }, dpr: 1, mobile: false, touch: false, cpu: 1, net: null, virtualHz: 120 },
  v144: { label: '가상 144Hz rAF (Desktop 1280×800, CPU 제한 없음)', viewport: { width: 1280, height: 800 }, dpr: 1, mobile: false, touch: false, cpu: 1, net: null, virtualHz: 144 },
};

// ───────────────────────── UI 내비게이션 ─────────────────────────
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function gotoTitle(page, base) {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 30000 });
  await page.waitForTimeout(200);
}
async function selectBossDifficulty(page, bossName, difficultyLabel) {
  await page.getByRole('button', { name: /보스 변경/ }).click();
  const card = page.locator('button', { hasText: bossName }).first();
  await card.scrollIntoViewIfNeeded();
  await card.click();
  await page.waitForTimeout(150);
  if (difficultyLabel) {
    await page.getByRole('button', { name: new RegExp(difficultyLabel) }).first().click();
    await page.waitForTimeout(120);
  }
}
async function challengeAndStart(page, startLabel = /전투 시작|연습 시작/) {
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  const start = page.getByRole('button', { name: startLabel }).first();
  await start.waitFor({ timeout: 20000 });
  await page.waitForTimeout(120);
  await start.click();
  await page.waitForTimeout(60);
}
async function gotoPlaytest(page, base, value) {
  await page.goto(`${base}?playtest=${value}`, { waitUntil: 'domcontentloaded' });
  const start = page.getByRole('button', { name: '전투 시작' }).first();
  await start.waitFor({ timeout: 30000 });
  await page.waitForTimeout(150);
  await start.click();
  await page.waitForTimeout(60);
}
async function openPractice(page, base, { bossName, patternLabel, tier = '강화형', mirrorOpt = null }) {
  await gotoTitle(page, base);
  await page.getByRole('button', { name: /패턴 연습/ }).click();
  await page.getByRole('heading', { name: '패턴 연습' }).waitFor({ timeout: 10000 });
  await page.getByRole('button', { name: bossName, exact: true }).click();
  await page.waitForTimeout(200);
  await page.locator('button', { hasText: patternLabel }).first().click();
  await page.waitForTimeout(120);
  if (mirrorOpt === 'rampage') {
    await page.getByRole('button', { name: /최종 폭주 연습/ }).click();
    await page.waitForTimeout(100);
  }
  await page.getByRole('button', { name: new RegExp(tier) }).first().click();
  const start = page.getByRole('button', { name: /전투 시작|연습 시작/ }).first();
  await start.waitFor({ timeout: 20000 });
  await page.waitForTimeout(120);
  await start.click();
  await page.waitForTimeout(60);
}

/** Chrono 불가능 자동 진행(가상 봇) — 4단계를 버틴 뒤 최종 폭주에 도달하기 위한 하네스. */
async function startChronoRampageBot(page) {
  await page.evaluate(() => {
    const B = { on: true, held: new Set(), timer: null, log: [] };
    window.__chronoBot = B;
    const pressKeys = (want) => {
      for (const k of [...B.held]) if (!want.has(k)) { window.dispatchEvent(new KeyboardEvent('keyup', { code: k })); B.held.delete(k); }
      for (const k of want) if (!B.held.has(k)) { window.dispatchEvent(new KeyboardEvent('keydown', { code: k, cancelable: true })); B.held.add(k); }
    };
    const dirs = [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];
    const speed = 2.6;
    let frame = 0;
    B.timer = setInterval(() => {
      if (!B.on) return;
      const raw = window.__cp.findRaw();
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
      frame += 1;
      if (frame % 2 === 0) return; // 2틱마다 방향 결정
      const bullets = s.bullets;
      const blades = s.boss.blades || [];
      let best = null;
      for (const [dx, dy] of dirs) {
        const len = Math.hypot(dx, dy);
        const ux = len > 0 ? dx / len : 0; const uy = len > 0 ? dy / len : 0;
        let px = s.player.x; let py = s.player.y;
        let minClear = 1e9;
        for (let t = 1; t <= 40; t += 1) {
          px = Math.min(466, Math.max(14, px + ux * speed)); py = Math.min(466, Math.max(14, py + uy * speed));
          for (const b of bullets) {
            const bx = b.x + b.vx * t; const by = b.y + b.vy * t;
            if (b.bounces) continue; // 반사탄은 근사 무시(거리만 별도 여유)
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
        // 벽 여유(가장자리로 너무 붙지 않게 약한 선호)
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
    }, 16);
  });
}

// ───────────────────────── 시나리오 정의 ─────────────────────────
// P0: 4보스 대표 고부하(직접 도달 가능한 최상위 구간)
const P0_BOSSES = ['chrono', 'gearknight', 'void', 'mirror'];
const P0_SETUP = {
  chrono: { id: 'chrono-impossible-1', windowMs: 9000, setup: async (page, base) => { await gotoTitle(page, base); await selectBossDifficulty(page, '크로노', '불가능'); await challengeAndStart(page); } },
  gearknight: { id: 'gearknight-playtest-12', windowMs: 9000, setup: async (page, base) => { await gotoPlaytest(page, base, '12'); } },
  void: { id: 'void-rampage', windowMs: 9000, setup: async (page, base) => { await gotoPlaytest(page, base, 'rampage'); } },
  mirror: { id: 'mirror-rampage', windowMs: 9000, setup: async (page, base) => { await gotoPlaytest(page, base, 'mirror-rampage'); } },
};

// P1: 고부하 패턴별 프로파일 시나리오
const P1_SCENARIOS = {
  // Chrono
  'chrono-practice-hands': { boss: 'chrono', windowMs: 10000, setup: (p, b) => openPractice(p, b, { bossName: '크로노', patternLabel: '시곗바늘' }) },
  'chrono-practice-radial': { boss: 'chrono', windowMs: 10000, setup: (p, b) => openPractice(p, b, { bossName: '크로노', patternLabel: '방사형 탄막' }) },
  'chrono-practice-hourglass': { boss: 'chrono', windowMs: 10000, setup: (p, b) => openPractice(p, b, { bossName: '크로노', patternLabel: '모래시계' }) },
  'chrono-practice-blades': { boss: 'chrono', windowMs: 10000, setup: (p, b) => openPractice(p, b, { bossName: '크로노', patternLabel: '검격 레이저' }) },
  'chrono-impossible1': { boss: 'chrono', windowMs: 14000, setup: (p, b) => P0_SETUP.chrono.setup(p, b) },
  'chrono-rampage': {
    boss: 'chrono', windowMs: 24000, timeoutMs: 150000,
    setup: async (p, b) => {
      await gotoTitle(p, b); await selectBossDifficulty(p, '크로노', '불가능'); await challengeAndStart(p);
      await startChronoRampageBot(p);
      // state 기반으로 rampage 도달 대기(최대 90초): rampageActive && patternTick>=RAMPAGE_WARNING(120)
      await p.waitForFunction(() => { const s = window.__cp.readState(); return s && s.boss === 'chrono' && s.rampage && s.patternTick >= 118; }, null, { timeout: 120000, polling: 50 });
    },
  },
  // Gear Knight
  'gearknight-practice-throw': { boss: 'gearknight', windowMs: 10000, setup: (p, b) => openPractice(p, b, { bossName: '기어 나이트', patternLabel: '기어 던지기' }) },
  'gearknight-practice-slash': { boss: 'gearknight', windowMs: 10000, setup: (p, b) => openPractice(p, b, { bossName: '기어 나이트', patternLabel: '검격' }) },
  'gearknight-practice-rotor': { boss: 'gearknight', windowMs: 10000, setup: (p, b) => openPractice(p, b, { bossName: '기어 나이트', patternLabel: '회전기어' }) },
  'gearknight-practice-chain': { boss: 'gearknight', windowMs: 10000, setup: (p, b) => openPractice(p, b, { bossName: '기어 나이트', patternLabel: '기어 톱니' }) },
  'gearknight-playtest12': { boss: 'gearknight', windowMs: 14000, setup: (p, b) => P0_SETUP.gearknight.setup(p, b) },
  // Void
  'void-practice-collapse': { boss: 'void', windowMs: 10000, setup: (p, b) => openPractice(p, b, { bossName: '보이드', patternLabel: '특이점 붕괴' }) },
  'void-practice-flip': { boss: 'void', windowMs: 10000, setup: (p, b) => openPractice(p, b, { bossName: '보이드', patternLabel: '중력 반전' }) },
  'void-practice-orbit': { boss: 'void', windowMs: 10000, setup: (p, b) => openPractice(p, b, { bossName: '보이드', patternLabel: '궤도 탄막' }) },
  'void-practice-compress': { boss: 'void', windowMs: 10000, setup: (p, b) => openPractice(p, b, { bossName: '보이드', patternLabel: '공간 압축' }) },
  'void-rampage': { boss: 'void', windowMs: 24000, setup: (p, b) => P0_SETUP.void.setup(p, b) },
  // Mirror
  'mirror-practice-C1': { boss: 'mirror', windowMs: 10000, setup: (p, b) => openPractice(p, b, { bossName: '미러', patternLabel: '되감긴 시계' }) },
  'mirror-practice-G1': { boss: 'mirror', windowMs: 10000, setup: (p, b) => openPractice(p, b, { bossName: '미러', patternLabel: '되받은 검격' }) },
  'mirror-practice-V1': { boss: 'mirror', windowMs: 10000, setup: (p, b) => openPractice(p, b, { bossName: '미러', patternLabel: '되삼킨 특이점' }) },
  'mirror-practice-M1': { boss: 'mirror', windowMs: 10000, setup: (p, b) => openPractice(p, b, { bossName: '미러', patternLabel: '깨진 거울' }) },
  'mirror-practice-rampage': { boss: 'mirror', windowMs: 24000, setup: (p, b) => openPractice(p, b, { bossName: '미러', patternLabel: '되감긴 시계', mirrorOpt: 'rampage' }) },
  'mirror-rampage': { boss: 'mirror', windowMs: 24000, setup: (p, b) => P0_SETUP.mirror.setup(p, b) },
};

// ───────────────────────── 통계 유틸 ─────────────────────────
const r2 = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100) / 100 : null);
function dist(arr) {
  if (!arr || arr.length === 0) return null;
  const s = [...arr].sort((a, b) => a - b);
  const q = (p) => s[Math.min(s.length - 1, Math.max(0, Math.ceil(p * s.length) - 1))];
  const sum = s.reduce((a, v) => a + v, 0);
  return { n: s.length, avg: r2(sum / s.length), p50: r2(q(0.5)), p95: r2(q(0.95)), p99: r2(q(0.99)), max: r2(s[s.length - 1]) };
}
function summarizeRun(raw, meta) {
  const allFrames = raw.frames;
  // 관측 중 실제로 게임이 그린 프레임(calls>0)만 '전투 프레임'으로 따로 집계한다.
  // (Playwright 자체 rAF 폴링 등 calls=0 인 프레임이 섞여 들어옴 · 가상 주사율에서는 pacer 스킵 프레임도 calls=0)
  const frames = allFrames.filter((f) => f.calls > 0);
  const virtual = !!meta.virtualHz;
  const intervals = [];
  const gaps = [];
  for (let i = 1; i < frames.length; i += 1) {
    const d = frames[i].ts - frames[i - 1].ts;
    if (d > 0) { intervals.push(d); gaps.push(Math.max(0, d - frames[i - 1].dur)); }
  }
  const durs = frames.map((f) => f.dur);
  const draws = frames.map((f) => f.drawT);
  const calls = frames.map((f) => f.calls);
  const drops = virtual ? null : {
    gt25: intervals.filter((v) => v > 25).length,
    gt33: intervals.filter((v) => v > 33.34).length,
    gt50: intervals.filter((v) => v > 50).length,
    gt100: intervals.filter((v) => v > 100).length,
  };
  const samples = raw.samples || [];
  const peak = (key) => samples.reduce((m, s) => Math.max(m, s[key] ?? 0), 0);
  const tickFirst = samples.length ? samples[0].tick : null;
  const tickLast = samples.length ? samples[samples.length - 1].tick : null;
  const overlays = [...new Set(samples.map((s) => s.overlay).filter(Boolean))];
  const ticks = raw.ticks || [];
  return {
    ...meta,
    frames: frames.length,
    callbacksAll: allFrames.length,
    seconds: raw.realElapsed != null ? +(raw.realElapsed / 1000).toFixed(2) : null,
    virtualSeconds: virtual && raw.vtElapsed != null ? +(raw.vtElapsed / 1000).toFixed(2) : null,
    frameMs: dist(intervals),
    gapMs: dist(gaps),
    drops,
    workMs: dist(durs),
    drawMs: dist(draws),
    calls: { avg: r2(calls.reduce((a, v) => a + v, 0) / Math.max(1, calls.length)), max: calls.reduce((a, v) => Math.max(a, v), 0), total: raw.callsTotal },
    opTotals: raw.opTotals,
    opTimeTotals: raw.opTimeTotals,
    steps: { tickFirst, tickLast, tickDelta: tickFirst != null && tickLast != null ? tickLast - tickFirst : null, renderFrames: frames.length, callbacks: allFrames.length, skippedCallbacks: allFrames.length - frames.length },
    virtualTicks: virtual ? { count: ticks.length, lateMax: ticks.reduce((m, t) => Math.max(m, t.late), 0), lateAvg: r2(ticks.reduce((a, t) => a + t.late, 0) / Math.max(1, ticks.length)), ticksOverBudget: ticks.filter((t) => t.late > 2).length } : null,
    peaks: {
      bullets: peak('bullets'), blades: peak('blades'), particles: peak('particles'), floats: peak('floats'),
      waves: peak('waves'), units: peak('units'), rotors: peak('rotors'), slashes: peak('slashes'), chainGears: peak('chainGears'), orbitWaves: peak('orbitWaves'),
    },
    overlays,
    endState: samples.length ? samples[samples.length - 1] : null,
  };
}

// ───────────────────────── 단일 실행 ─────────────────────────
async function runOnce(browser, envName, envCfg, scenario, opts) {
  const context = await browser.newContext({
    viewport: envCfg.viewport,
    deviceScaleFactor: envCfg.dpr,
    isMobile: envCfg.mobile,
    hasTouch: envCfg.touch,
    userAgent: envCfg.ua,
    locale: 'ko-KR',
  });
  await context.addInitScript(commonPerfInstrument, { virtualHz: envCfg.virtualHz || 0 });
  const page = await context.newPage();
  const client = await context.newCDPSession(page);
  if (envCfg.cpu > 1) await client.send('Emulation.setCPUThrottlingRate', { rate: envCfg.cpu });
  if (envCfg.net) {
    await client.send('Network.enable');
    await client.send('Network.emulateNetworkConditions', { offline: false, ...envCfg.net });
  }
  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];
  const requests = [];
  const dbRequests = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 200)); });
  page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 300)));
  page.on('requestfailed', (r) => failedRequests.push({ url: r.url().slice(0, 140), err: r.failure()?.errorText }));
  page.on('request', (r) => {
    requests.push({ url: r.url(), method: r.method() });
    if (/supabase|clock_tower_records|\/rest\/v1\//.test(r.url())) dbRequests.push(`${r.method()} ${r.url().slice(0, 120)}`);
  });
  const base = `http://127.0.0.1:${PORT}/BBS/`;
  const t0 = Date.now();
  let result = null;
  try {
    await scenario.setup(page, base);
    // 전투 루프가 실제로 돌기 시작할 때까지(state.tick >= 2, 최대 8초)
    await page.waitForFunction(() => { const s = window.__cp.readState(); return !!(s && typeof s.tick === 'number' && s.tick >= 2); }, null, { timeout: 8000, polling: 40 }).catch(() => {});
    await client.send('HeapProfiler.enable').catch(() => {});
    await client.send('Performance.enable').catch(() => {});
    const readMetrics = async () => {
      try {
        const m = await client.send('Performance.getMetrics');
        const out = {};
        for (const x of m.metrics ?? []) out[x.name] = x.value;
        return out;
      } catch { return null; }
    };
    await client.send('HeapProfiler.collectGarbage').catch(() => {});
    const heapBefore = await page.evaluate(() => (performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(2) : null));
    const snapBefore = await page.evaluate(() => window.__cp.snapshot());
    const metricsBefore = await readMetrics();
    await page.evaluate(({ mode, windowMs, stopOnEnd }) => { window.__cp.setMode(mode); window.__cp.setStopOnEnd(stopOnEnd); window.__cp.observe(true, windowMs); }, { mode: opts.mode, windowMs: opts.windowMs, stopOnEnd: !!opts.stopOnEnd });
    await page.waitForFunction(() => window.__cp.windowDone === true, null, { timeout: opts.windowMs + (opts.timeoutMs ?? 20000), polling: 40 });
    const metricsAfter = await readMetrics();
    const raw = await page.evaluate(() => { window.__cp.observe(false); return window.__cp.takeFrames(); });
    await client.send('HeapProfiler.collectGarbage').catch(() => {});
    const heapAfter = await page.evaluate(() => (performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(2) : null));
    const snapAfter = await page.evaluate(() => window.__cp.snapshot());
    const metricsDelta = metricsBefore && metricsAfter ? {
      taskMs: r2((metricsAfter.TaskDuration - metricsBefore.TaskDuration) * 1000),
      scriptMs: r2((metricsAfter.ScriptDuration - metricsBefore.ScriptDuration) * 1000),
      layoutMs: r2((metricsAfter.LayoutDuration - metricsBefore.LayoutDuration) * 1000),
      styleMs: r2((metricsAfter.RecalcStyleDuration - metricsBefore.RecalcStyleDuration) * 1000),
      layoutCount: metricsAfter.LayoutCount - metricsBefore.LayoutCount,
      styleCount: metricsAfter.RecalcStyleCount - metricsBefore.RecalcStyleCount,
      nodes: metricsAfter.Nodes,
      documents: metricsAfter.Documents,
      eventListeners: metricsAfter.JSEventListeners,
    } : null;
    const meta = {
      env: envName, envLabel: envCfg.label, virtualHz: envCfg.virtualHz || 0,
      scenario: scenario.id, boss: scenario.boss, mode: opts.mode, windowMs: opts.windowMs,
      heap: { before: heapBefore, after: heapAfter, delta: heapBefore != null && heapAfter != null ? r2(heapAfter - heapBefore) : null },
      metricsDelta,
      longTasks: (raw.longTasks || []).map((t) => t.dur),
      snapshotBefore: { listeners: snapBefore.listeners, timeouts: snapBefore.timeouts, intervals: snapBefore.intervals, pendingRaf: snapBefore.pendingRaf },
      snapshotAfter: { listeners: snapAfter.listeners, timeouts: snapAfter.timeouts, intervals: snapAfter.intervals, pendingRaf: snapAfter.pendingRaf, dom: snapAfter.dom, audio: snapAfter.audio, listenerTypes: snapAfter.listenerTypes },
      dom: raw.dom,
      audioWindow: raw.audio,
      errors: { console: consoleErrors.slice(0, 6), page: pageErrors.slice(0, 6), failedRequests: failedRequests.slice(0, 8), dbRequests: dbRequests.slice(0, 8) },
      requests: { total: requests.length, audio: requests.filter((q) => /\.mp3/.test(q.url)).map((q) => q.url.split('/').pop()) },
      wallMs: Date.now() - t0,
    };
    result = { raw, summary: summarizeRun(raw, meta) };
  } catch (e) {
    const diag = await page.evaluate(() => { const c = window.__cp; if (!c) return null; return { vt: Math.round(c.vt), done: c.windowDone, obs: c.obs, vt0: c.vt0, wm: c.windowMs, ticks: c.ticks ? c.ticks.length : null, frames: c.frames.length, samples: c.samples.length, pending: c.pendingRaf.size, errors: c.errors.slice(0, 3), state: c.readState() }; }).catch(() => null);
    result = { raw: null, error: String(e && e.stack ? e.stack : e).slice(0, 1200), diag, summary: { env: envName, scenario: scenario.id, boss: scenario.boss, error: String(e?.message ?? e).slice(0, 300) } };
  } finally {
    await context.close().catch(() => {});
  }
  return result;
}

function saveJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const envNames = (args.envs ?? 'desktop').split(',').map((s) => s.trim()).filter(Boolean);
  for (const e of envNames) if (!ENVS[e]) throw new Error(`unknown env ${e}`);
  const { server, hits } = await createServer(ROOT);
  const browser = await chromium.launch({
    headless: true,
    args: ['--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info', '--js-flags=--expose-gc'],
  });
  try {
    if (PHASE === 'p0') {
      const bosses = (args.bosses ?? P0_BOSSES.join(',')).split(',').map((s) => s.trim()).filter(Boolean);
      for (const envName of envNames) {
        const envCfg = ENVS[envName];
        const file = path.join(OUT, 'p0', `${envName}.json`);
        const doc = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { env: envName, label: envCfg.label, generatedAt: new Date().toISOString(), bosses: {} };
        doc.label = envCfg.label;
        for (const boss of bosses) {
          const sc = { ...P0_SETUP[boss], boss };
          const windowMs = Number(args.window ?? sc.windowMs);
          const runs = [];
          for (let i = 0; i < RUNS; i += 1) {
            const t0 = Date.now();
            const r = await runOnce(browser, envName, envCfg, sc, { mode: MODE, windowMs, timeoutMs: sc.timeoutMs, stopOnEnd: false });
            runs.push(r.summary);
            console.log(`· P0 ${envName}/${boss} #${i + 1}: ${r.error ? 'ERR ' + r.error.slice(0, 120) : `work avg ${r.summary.workMs?.avg}ms p95 ${r.summary.workMs?.p95} p99 ${r.summary.workMs?.p99} max ${r.summary.workMs?.max} | calls avg ${r.summary.calls?.avg} max ${r.summary.calls?.max} | frameMs p95 ${r.summary.frameMs?.p95} p99 ${r.summary.frameMs?.p99} | drops25/33/50 ${r.summary.drops?.gt25}/${r.summary.drops?.gt33}/${r.summary.drops?.gt50} | peak bullets ${r.summary.peaks?.bullets} | heap ${r.summary.heap?.before}→${r.summary.heap?.after}`} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
            doc.bosses[boss] = { scenario: sc.id, windowMs, runs };
            saveJson(file, doc);
          }
        }
        saveJson(file, doc);
      }
    } else if (PHASE === 'p1') {
      const ids = args.scenarios ? args.scenarios.split(',').map((s) => s.trim()) : Object.keys(P1_SCENARIOS);
      for (const envName of envNames) {
        const envCfg = ENVS[envName];
        for (const id of ids) {
          const sc = { ...P1_SCENARIOS[id], id };
          if (!sc.setup) throw new Error(`unknown scenario ${id}`);
          const windowMs = Number(args.window ?? sc.windowMs);
          const t0 = Date.now();
          const r = await runOnce(browser, envName, envCfg, sc, { mode: MODE, windowMs, timeoutMs: sc.timeoutMs, stopOnEnd: !args['no-stop-on-end'] });
          const file = path.join(OUT, 'p1', `${id}${envName === 'desktop' ? '' : '-' + envName}.json`);
          const doc = {
            scenario: id, boss: sc.boss, env: envName, envLabel: envCfg.label, mode: MODE, windowMs,
            generatedAt: new Date().toISOString(),
            summary: r.summary,
            error: r.error ?? null,
            frames: r.raw ? r.raw.frames : null,
            samples: r.raw ? r.raw.samples : null,
            ticks: r.raw ? r.raw.ticks : null,
          };
          saveJson(file, doc);
          console.log(`· P1 ${envName}/${id}: ${r.error ? 'ERR ' + r.error.slice(0, 160) + (r.diag ? ' || DIAG ' + JSON.stringify(r.diag) : '') : `frames ${r.summary.frames} work avg ${r.summary.workMs?.avg} p95 ${r.summary.workMs?.p95} p99 ${r.summary.workMs?.p99} max ${r.summary.workMs?.max} | draw avg ${r.summary.drawMs?.avg} max ${r.summary.drawMs?.max} | calls avg ${r.summary.calls?.avg} max ${r.summary.calls?.max} | peak bullets ${r.summary.peaks?.bullets} particles ${r.summary.peaks?.particles} | steps ${r.summary.steps?.tickDelta} | heap ${r.summary.heap?.before}→${r.summary.heap?.after}`} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
        }
      }
    }
  } finally {
    await browser.close().catch(() => {});
    server.close();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
