/**
 * CMD-20261225-014 P0 — 버전별 초기 로딩(JS 전송량·조작 가능 시각) · 보스 진입(즉시·사전 로딩·재입장)
 * 계측 하네스 (소스 무변경 · 로컬 env-less dist · headless Chromium · CPU/네트워크/뷰포트 통일).
 *
 * 실행 예:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/commonPerfFinalCmd014Entry.mjs --dist /workspace/_cmd014_dist/636 --label v636 \
 *        --envs desktop,mobile,lowend --boss mirror --runs 5 \
 *        --out docs/data/common-perf-final-cmd014/entry
 *
 * 산출: <out>/<label>/initial.<env>.json · <out>/<label>/<boss>.<scenario>.<env>.json
 *   scenario: immediate(보스 선택 직후 즉시 도전) / preload(선택 후 1000ms 대기) / reentry(같은 보스 재입장)
 *
 * 측정(모두 페이지 내부 performance.now() 동일 time origin):
 *  - initial: navigationStart → DOMContentLoaded → '보스전 도전' 버튼 표시·클릭 가능(rAF 확인)
 *    · JS 리소스 요청 수/transfer(encoded) 바이트/디코드 바이트 · title.mp3 요청·디코드·재생 시작 지연
 *  - entry: 카드 click → '보스전 도전' click → '전투 시작' 버튼 표시(ready) → 클릭 → 첫 게임 프레임(state tick>=2)
 *    · 카드 선택 이후 새 JS 청크(파일 수·전송 바이트) · mp3 요청/디코드/재생 시작 · long task
 *  - timer 기반 고정/가상 rAF 아님 · 실기기 GPU/디스플레이 아님.
 */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function parseArgs(argv) {
  const a = {};
  for (let i = 2; i < argv.length; i += 1) {
    const k = argv[i];
    if (!k.startsWith('--')) continue;
    const n = argv[i + 1];
    if (n === undefined || n.startsWith('--')) a[k.slice(2)] = true;
    else { a[k.slice(2)] = n; i += 1; }
  }
  return a;
}
const args = parseArgs(process.argv);
const DIST = path.resolve(args.dist ?? 'dist');
const LABEL = args.label ?? 'run';
const ENVS_ARG = String(args.envs ?? 'desktop,mobile,lowend').split(',').map((s) => s.trim()).filter(Boolean);
const BOSSES = String(args.boss ?? 'mirror').split(',').map((s) => s.trim()).filter(Boolean);
const SCENARIOS = String(args.scenarios ?? 'initial,immediate,preload,reentry').split(',').map((s) => s.trim()).filter(Boolean);
const RUNS = Number(args.runs ?? 5);
const OUT_ROOT = path.resolve(args.out ?? path.join('docs', 'data', 'common-perf-final-cmd014', 'entry'));
const OUT = path.join(OUT_ROOT, LABEL);
fs.mkdirSync(OUT, { recursive: true });

const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.json': 'application/json', '.ico': 'image/x-icon' };
const ENVS = {
  desktop: { label: 'Desktop 1280×800 dpr1 · 제한 없음', viewport: { width: 1280, height: 800 }, dpr: 1, mobile: false, touch: false, cpu: 1, net: null },
  mobile: { label: '모바일 390×844 dpr2 · CPU 4× · 1.6Mbps/93.75kbps · RTT 150ms', viewport: { width: 390, height: 844 }, dpr: 2, mobile: true, touch: true, ua: UA_ANDROID, cpu: 4, net: { latency: 150, downloadThroughput: 200000, uploadThroughput: 93750 } },
  lowend: { label: '저사양 320×568 dpr2 · CPU 6× · 1.6Mbps/93.75kbps · RTT 150ms', viewport: { width: 320, height: 568 }, dpr: 2, mobile: true, touch: true, ua: UA_ANDROID, cpu: 6, net: { latency: 150, downloadThroughput: 200000, uploadThroughput: 93750 } },
};
const BOSS_NAMES = { chrono: '크로노', gearknight: '기어 나이트', void: '보이드', mirror: '미러' };
const HEADINGS = { chrono: '시계탑의 관리자 크로노', gearknight: '기계 탑의 수호자 기어 나이트', void: '공허의 지배자 보이드', mirror: '거울의 수호자 미러' };
const CHUNK_RES = { chrono: /\/BossBattle-/, gearknight: /\/GearKnightBattle-/, void: /\/VoidBattle-/, mirror: /\/MirrorBattle-/ };

function createServer(rootDir) {
  const hits = [];
  const server = http.createServer((req, res) => {
    let u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (u.startsWith('/BBS/')) u = u.slice('/BBS/'.length);
    if (!u || u === '/') u = 'index.html';
    const f = path.normalize(path.join(rootDir, u));
    if (!f.startsWith(rootDir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
    const ext = path.extname(f);
    const gz = ['.html', '.js', '.css', '.svg', '.json'].includes(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
    const raw = gz ? zlib.gzipSync(fs.readFileSync(f)) : fs.readFileSync(f);
    hits.push({ path: `/${u}`, bytes: raw.length });
    res.writeHead(200, { 'Content-Type': MIME[ext] ?? 'application/octet-stream', 'Content-Length': String(raw.length), 'Cache-Control': 'no-store', ...(gz ? { 'Content-Encoding': 'gzip' } : {}) });
    res.end(raw);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, hits })));
}

function instrument() {
  const M = window.__m = { t0: performance.now(), marks: {}, audioDecode: [], audioStart: [], readyAt: null, readyTimes: [], cardClicks: [], click: null, challengeDown: null };
  const origDecode = BaseAudioContext.prototype.decodeAudioData;
  BaseAudioContext.prototype.decodeAudioData = function (...a) {
    const st = performance.now();
    const p = origDecode.apply(this, a);
    if (p && p.then) p.then((buf) => { M.audioDecode.push({ start: Math.round(st), end: Math.round(performance.now()), dur: Math.round(performance.now() - st), seconds: buf ? +buf.duration.toFixed(2) : null }); }).catch(() => {});
    return p;
  };
  const origStart = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...a) {
    M.audioStart.push({ t: Math.round(performance.now()), loop: !!this.loop, bufSec: this.buffer ? +this.buffer.duration.toFixed(2) : null });
    return origStart.apply(this, a);
  };
  window.addEventListener('pointerdown', (e) => {
    const b = e.target && e.target.closest ? e.target.closest('button') : null;
    if (!b) return;
    const tx = b.textContent || '';
    if (tx.includes('보스전 도전') && M.challengeDown == null) M.challengeDown = e.timeStamp;
    else if (!tx.includes('보스전 도전')) {
      const h2 = b.querySelector('h2');
      const htx = h2 ? (h2.textContent || '') : '';
      for (const [k, n] of Object.entries({ chrono: '크로노', gearknight: '기어 나이트', void: '보이드', mirror: '미러' })) {
        if (htx.includes(n) && !(tx.includes('연습') || tx.includes('보스 변경'))) { M.cardClicks.push([k, Math.round(e.timeStamp)]); break; }
      }
    }
  }, true);
  window.addEventListener('click', (e) => {
    const b = e.target && e.target.closest ? e.target.closest('button') : null;
    if (!b) return;
    const tx = b.textContent || '';
    if (tx.includes('보스전 도전')) { M.click = M.click || []; M.click.push(Math.round(e.timeStamp)); }
    if (tx.includes('전투 시작') && M.startClick == null) M.startClick = Math.round(e.timeStamp);
  }, true);
  const check = () => {
    if (M.readyAt == null) {
      const btn = Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').includes('전투 시작') && b.getClientRects().length > 0);
      if (btn) { M.readyAt = Math.round(performance.now()); M.readyTimes = M.readyTimes || []; M.readyTimes.push(M.readyAt); }
    }
    if (M.titleReadyAt == null) {
      const btn = Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').includes('보스전 도전') && b.getClientRects().length > 0);
      if (btn) M.titleReadyAt = Math.round(performance.now());
    }
    if (M.titleBtnVisibleAt == null) {
      const btn = Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').includes('보스 변경') && b.getClientRects().length > 0);
      if (btn) M.titleBtnVisibleAt = Math.round(performance.now());
    }
    requestAnimationFrame(check);
  };
  requestAnimationFrame(check);
  try {
    new PerformanceObserver((list) => { M.longTasks = M.longTasks || []; for (const e of list.getEntries()) M.longTasks.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true });
  } catch { /* ignore */ }
  try {
    new PerformanceObserver((list) => { M.paints = M.paints || []; for (const e of list.getEntries()) M.paints.push([e.name, Math.round(e.startTime)]); }).observe({ type: 'paint', buffered: true });
  } catch { /* ignore */ }
  M.reset = () => { M.cardClicks = []; M.click = []; M.challengeDown = null; M.readyAt = null; M.readyTimes = []; M.startClick = null; M.longTasks = []; M.audioDecode = []; M.audioStart = []; };
  M.collect = () => ({
    now: Math.round(performance.now()),
    titleReadyAt: M.titleReadyAt ?? null,
    titleBtnVisibleAt: M.titleBtnVisibleAt ?? null,
    cardClicks: [...(M.cardClicks || [])],
    click: M.click ? [...M.click] : [],
    challengeDown: M.challengeDown ?? null,
    readyAt: M.readyAt ?? null,
    startClick: M.startClick ?? null,
    longTasks: M.longTasks ? [...M.longTasks] : [],
    audioDecode: [...M.audioDecode],
    audioStart: [...M.audioStart],
    paints: M.paints ? [...M.paints] : [],
    dcl: performance.getEntriesByType('navigation')[0] ? Math.round(performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd) : null,
    res: performance.getEntriesByType('resource').filter((r) => /\.js(\?|$)|\.mp3(\?|$)|\.css(\?|$)/.test(r.name)).map((r) => ({ p: r.name.replace(location.origin, ''), start: Math.round(r.startTime), end: Math.round(r.responseEnd), dur: Math.round(r.duration), tr: r.transferSize, dec: r.decodedBodySize, enc: r.encodedBodySize })),
    nav: (() => { const n = performance.getEntriesByType('navigation')[0]; return n ? { domInteractive: Math.round(n.domInteractive), domContentLoaded: Math.round(n.domContentLoadedEventEnd), loadEvent: Math.round(n.loadEventEnd), responseEnd: Math.round(n.responseEnd) } : null; })(),
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const med = (a) => { const s = [...a].filter((x) => typeof x === 'number' && Number.isFinite(x)).sort((x, y) => x - y); if (!s.length) return null; return s.length % 2 ? s[(s.length - 1) / 2] : Math.round(((s[s.length / 2 - 1] + s[s.length / 2]) / 2) * 10) / 10; };

async function newPage(browser, envCfg) {
  const context = await browser.newContext({ viewport: envCfg.viewport, deviceScaleFactor: envCfg.dpr, isMobile: envCfg.mobile, hasTouch: envCfg.touch, userAgent: envCfg.ua, locale: 'ko-KR' });
  await context.addInitScript(instrument);
  const page = await context.newPage();
  const client = await context.newCDPSession(page);
  if (envCfg.cpu > 1) await client.send('Emulation.setCPUThrottlingRate', { rate: envCfg.cpu });
  if (envCfg.net) {
    await client.send('Network.enable');
    await client.send('Network.emulateNetworkConditions', { offline: false, ...envCfg.net });
  }
  const now = { consoleErrors: [], pageErrors: [], dbWrites: [], failed: [] };
  page.on('console', (m) => { if (m.type() === 'error') now.consoleErrors.push(m.text().slice(0, 200)); });
  page.on('pageerror', (e) => now.pageErrors.push(String(e).slice(0, 200)));
  page.on('requestfailed', (r) => now.failed.push({ url: r.url().slice(0, 140), err: r.failure()?.errorText }));
  page.on('request', (r) => { if (/\/rest\/v1\//.test(r.url()) && ['POST', 'PATCH', 'PUT', 'DELETE'].includes(r.method())) now.dbWrites.push(`${r.method()} ${r.url().slice(0, 120)}`); });
  return { context, page, now };
}

async function runInitial(browser, envCfg, envName, base, runIdx) {
  const { context, page, now } = await newPage(browser, envCfg);
  try {
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /보스 변경/ }).first().waitFor({ state: 'visible', timeout: 60000 });
    await page.waitForFunction(() => window.__m.titleReadyAt != null, null, { timeout: 15000, polling: 30 }).catch(() => {});
    await sleep(250);
    const beforeGestureTs = await page.evaluate(() => Math.round(performance.now()));
    // 사용자 첫 제스처(pointerdown) → AudioContext 생성·title.mp3 요청·디코드·재생 시작(최대 12초 대기)
    if (envCfg.touch) await page.touchscreen.tap(6, 6).catch(() => {});
    if (!envCfg.touch) await page.mouse.click(6, 6).catch(() => {});
    await page.waitForFunction(() => (window.__m.audioStart || []).some((a) => a.loop), null, { timeout: 12000, polling: 50 }).catch(() => {});
    await sleep(250);
    const s = await page.evaluate(() => window.__m.collect());
    const js = s.res.filter((r) => /\.js/.test(r.p));
    const css = s.res.filter((r) => /\.css/.test(r.p));
    const mp3 = s.res.filter((r) => /\.mp3/.test(r.p));
    const titleLoopStart = (s.audioStart || []).filter((a) => a.loop)[0]?.t ?? null;
    return {
      run: runIdx + 1, env: envName,
      titleButtonVisibleMs: s.titleBtnVisibleAt, titleButtonClickableMs: s.titleReadyAt,
      dclMs: s.nav?.domContentLoaded, loadMs: s.nav?.loadEvent, fcpMs: (s.paints || []).find((p) => p[0] === 'first-contentful-paint')?.[1] ?? null,
      jsFiles: js.length, jsTransferBytes: js.reduce((a, r) => a + (r.tr || r.enc || 0), 0), jsDecodedBytes: js.reduce((a, r) => a + (r.dec || 0), 0),
      cssTransferBytes: css.reduce((a, r) => a + (r.tr || r.enc || 0), 0),
      jsList: js.map((r) => ({ p: r.p, start: r.start, end: r.end, tr: r.tr || r.enc, dec: r.dec })),
      mp3List: mp3.map((r) => ({ p: r.p, start: r.start, end: r.end, tr: r.tr || r.enc })),
      gestureAtMs: beforeGestureTs,
      audioRequestToPlayStartMs: mp3.length && titleLoopStart != null ? titleLoopStart - mp3[0].start : null,
      gestureToBgmStartMs: titleLoopStart != null ? titleLoopStart - beforeGestureTs : null,
      titleBgmPlayStartMs: titleLoopStart,
      titleBgmTransferBytes: mp3.reduce((a, r) => a + (r.tr || r.enc || 0), 0),
      audioDecode: s.audioDecode,
      longTasks: s.longTasks,
      errors: { console: now.consoleErrors, page: now.pageErrors, failed: now.failed, dbWrites: now.dbWrites },
    };
  } finally { await context.close().catch(() => {}); }
}

async function leaveToTitle(page) {
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    const state = await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      if (buttons.find((x) => (x.textContent || '').includes('보스전 도전') && x.getClientRects().length > 0)) return 'title';
      const exit = buttons.find((x) => ['타이틀로', '기록 없이 나가기', '기록 없이 타이틀로'].includes((x.textContent || '').trim()));
      if (exit) { exit.click(); return 'clicked'; }
      return 'none';
    });
    if (state === 'title') return;
    await sleep(100);
  }
  throw new Error('leaveToTitle timeout');
}

async function runEntry(browser, envCfg, envName, base, boss, scenario, runIdx) {
  const { context, page, now } = await newPage(browser, envCfg);
  try {
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /보스 변경/ }).first().waitFor({ state: 'visible', timeout: 60000 });
    await page.waitForFunction(() => window.__m.titleReadyAt != null, null, { timeout: 10000, polling: 30 });
    await sleep(1200);
    // 보스 선택
    await page.getByRole('button', { name: /보스 변경/ }).click();
    await page.getByText('BOSS SELECT').first().waitFor({ state: 'visible', timeout: 15000 });
    const card = page.locator('button', { hasText: BOSS_NAMES[boss] }).first();
    await card.scrollIntoViewIfNeeded();
    await card.click();
    await page.locator('h1', { hasText: HEADINGS[boss] }).first().waitFor({ state: 'visible', timeout: 15000 });
    if (scenario === 'preload' || scenario === 'reentry') await sleep(1000);
    else await sleep(0);
    let tReady1 = null;
    if (scenario === 'reentry') {
      const t0a = await page.evaluate(() => performance.now());
      await page.getByRole('button', { name: /보스전 도전/ }).first().click();
      await page.getByRole('button', { name: '전투 시작' }).first().waitFor({ state: 'visible', timeout: 60000 });
      const t1a = await page.evaluate(() => performance.now());
      tReady1 = Math.round(t1a - t0a);
      await leaveToTitle(page);
      await sleep(200);
      await page.evaluate(() => window.__m.reset());
      await sleep(50);
    }
    const t0 = await page.evaluate(() => performance.now());
    await page.getByRole('button', { name: /보스전 도전/ }).first().click();
    await page.getByRole('button', { name: '전투 시작' }).first().waitFor({ state: 'visible', timeout: 60000 });
    const t1 = await page.evaluate(() => performance.now());
    // 전투 시작 클릭 → 첫 게임 프레임(상태 tick>=2)까지 — 조작 가능 시점 참고치
    let startToFirstTickMs = null;
    let startClickMs = null;
    try {
      const sc = await page.evaluate(() => performance.now());
      startClickMs = sc;
      await page.getByRole('button', { name: '전투 시작' }).first().click();
      await page.waitForFunction(() => {
        const cv = document.querySelector('canvas');
        if (!cv) return false;
        const fk = Object.keys(cv).find((k) => k.startsWith('__reactFiber$'));
        if (!fk) return false;
        let root = cv[fk]; while (root.return) root = root.return;
        const stack = [root]; let g = 0;
        while (stack.length && g < 3000) {
          g += 1; const f = stack.pop(); if (!f) continue;
          let hook = f.memoizedState; let hi = 0;
          while (hook && hi < 160) {
            const ms = hook.memoizedState;
            if (ms && typeof ms === 'object' && ms.current && typeof ms.current === 'object' && typeof ms.current.tick === 'number' && ms.current.tick >= 2) return true;
            hook = hook.next; hi += 1;
          }
          if (f.child) stack.push(f.child); if (f.sibling) stack.push(f.sibling);
        }
        return false;
      }, null, { timeout: 12000, polling: 20 });
      const t2 = await page.evaluate(() => performance.now());
      startToFirstTickMs = Math.round(t2 - sc);
    } catch { /* 기록만 */ }
    await sleep(120);
    const s = await page.evaluate(() => window.__m.collect());
    const lastCard = s.cardClicks.length ? s.cardClicks[s.cardClicks.length - 1][1] : null;
    const click = s.click.length ? s.click[s.click.length - 1] : null;
    const res = s.res;
    const sinceCard = res.filter((r) => lastCard != null && r.start >= lastCard - 5);
    const chunks = {};
    for (const [id, re] of Object.entries(CHUNK_RES)) chunks[id] = sinceCard.filter((r) => re.test(r.p)).length;
    const jsNew = sinceCard.filter((r) => /\.js/.test(r.p));
    const mp3 = res.filter((r) => /\.mp3/.test(r.p));
    const mp3After = mp3.filter((r) => click != null && r.start > click);
    const loopStartsAfterClick = (s.audioStart || []).filter((a) => a.loop && click != null && a.t >= click);
    const decodeAfter = (s.audioDecode || []).filter((d) => click != null && d.start >= click);
    const longDuring = (s.longTasks || []).filter(([st, d]) => (click == null || st + d >= click) && (s.readyAt == null || st <= s.readyAt + 400));
    return {
      run: runIdx + 1, env: envName, boss, scenario,
      cardClick: lastCard, challengeClick: click, readyAt: s.readyAt,
      clickToReadyMs: click != null && s.readyAt != null ? s.readyAt - click : null,
      pwClickToReadyMs: Math.round(t1 - t0),
      selectToReadyMs: lastCard != null && s.readyAt != null ? s.readyAt - lastCard : null,
      reentryFirstClickToReadyMs: tReady1,
      startToFirstTickMs,
      newJsFiles: jsNew.map((r) => ({ p: r.p, start: r.start, end: r.end, tr: r.tr || r.enc, dec: r.dec })),
      newJsTransferBytes: jsNew.reduce((a, r) => a + (r.tr || r.enc || 0), 0),
      bossChunksSinceCard: chunks,
      mp3BeforeClick: mp3.filter((r) => click != null && r.start <= click).map((r) => r.p),
      mp3AfterClick: mp3After.map((r) => ({ p: r.p, start: r.start, end: r.end, tr: r.tr || r.enc })),
      bossBgmStartAfterClickMs: loopStartsAfterClick.length ? loopStartsAfterClick[0].t - click : null,
      decodeAfterClick: decodeAfter,
      longDuring,
      errors: { console: now.consoleErrors, page: now.pageErrors, failed: now.failed, dbWrites: now.dbWrites },
    };
  } finally { await context.close().catch(() => {}); }
}

const { server, hits } = await createServer(DIST);
const PORT = server.address().port;
const base = `http://127.0.0.1:${PORT}/BBS/`;
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });

function summarize(rows, keys) {
  const out = {};
  for (const k of keys) {
    const vals = rows.map((r) => r[k]).filter((v) => typeof v === 'number' && Number.isFinite(v));
    out[k] = vals.length ? { median: med(vals), min: Math.min(...vals), max: Math.max(...vals), all: vals } : null;
  }
  return out;
}

try {
  for (const envName of ENVS_ARG) {
    const envCfg = ENVS[envName];
    if (SCENARIOS.includes('initial')) {
      const rows = [];
      for (let i = 0; i < RUNS; i += 1) {
        const r = await runInitial(browser, envCfg, envName, base, i);
        rows.push(r);
        console.log(`· initial ${LABEL} ${envName} #${i + 1}: clickable ${r.titleButtonClickableMs}ms · JS ${r.jsFiles} files ${r.jsTransferBytes}B (dec ${r.jsDecodedBytes}) · titleBgmStart ${r.titleBgmPlayStartMs}ms · err ${r.errors.console.length}/${r.errors.page.length}`);
      }
      const doc = { label: LABEL, env: envName, scenario: 'initial', runs: rows, summary: summarize(rows, ['titleButtonVisibleMs', 'titleButtonClickableMs', 'dclMs', 'loadMs', 'fcpMs', 'jsFiles', 'jsTransferBytes', 'jsDecodedBytes', 'cssTransferBytes', 'audioRequestToPlayStartMs', 'gestureToBgmStartMs', 'titleBgmPlayStartMs', 'titleBgmTransferBytes']) };
      fs.writeFileSync(path.join(OUT, `initial.${envName}.json`), JSON.stringify(doc, null, 2));
    }
    for (const boss of BOSSES) {
      for (const scenario of SCENARIOS.filter((x) => x !== 'initial')) {
        const rows = [];
        for (let i = 0; i < RUNS; i += 1) {
          const r = await runEntry(browser, envCfg, envName, base, boss, scenario, i);
          rows.push(r);
          console.log(`· ${boss}.${scenario} ${LABEL} ${envName} #${i + 1}: clickToReady ${r.clickToReadyMs}ms (pw ${r.pwClickToReadyMs}) · selectToReady ${r.selectToReadyMs}ms · startToTick ${r.startToFirstTickMs}ms · newJs ${r.newJsTransferBytes}B (${r.newJsFiles.map((f) => f.p.split('/').pop()).join(',')}) · bossBgm ${r.bossBgmStartAfterClickMs}ms · err ${r.errors.console.length}/${r.errors.page.length}${r.reentryFirstClickToReadyMs != null ? ` · first ${r.reentryFirstClickToReadyMs}ms` : ''}`);
        }
        const doc = { label: LABEL, env: envName, boss, scenario, runs: rows, summary: summarize(rows, ['clickToReadyMs', 'pwClickToReadyMs', 'selectToReadyMs', 'reentryFirstClickToReadyMs', 'startToFirstTickMs', 'newJsTransferBytes', 'bossBgmStartAfterClickMs']) };
        fs.writeFileSync(path.join(OUT, `${boss}.${scenario}.${envName}.json`), JSON.stringify(doc, null, 2));
      }
    }
  }
  fs.writeFileSync(path.join(OUT, `_server-hits-${ENVS_ARG.join('_')}.json`), JSON.stringify(hits.slice(0, 200), null, 2));
} finally {
  await browser.close().catch(() => {});
  server.close();
}
