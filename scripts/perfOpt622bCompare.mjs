/**
 * CMD-20261224-004 P1 — 후보 A vs 후보 B 사전 로딩 비교 계측.
 *
 * 실행 예
 *   node scripts/perfOpt622bCompare.mjs --candidate a --dir /workspace/BBS_perf_opt_622/dist \
 *        --env mobile-4x-fast3g --runs 5 --out docs/data/perf-opt-622-b/compare/a-mobile-4x-fast3g.json
 *   node scripts/perfOpt622bCompare.mjs --candidate b --dir dist \
 *        --env desktop --runs 5 --out docs/data/perf-opt-622-b/compare/b-desktop.json
 *
 * - 후보 A(후보 B의 기준 커밋 89b023e에서 빌드한 dist)와 후보 B(dist)를 같은 조건에서 각 5회 측정한다.
 * - 환경: desktop(1280x800) / mobile-4x-fast3g(390x844, isMobile, CPU 4x, 1.6 Mbps / 750 kbps / RTT 150 ms)
 *   ※ headless Chromium 서버 모사 참고값이며 실제 모바일 실기기 값이 아니다.
 * - 시나리오(각 회차 새 BrowserContext = 빈 캐시):
 *   1. immediate     접속 직후(타이틀 조작 가능 즉시) 기본 선택 보스로 진입
 *   2. delay500/1000/2000  보스(미러) 선택 후 0.5·1·2초 뒤 진입 — delay2000은 전투 10초 프레임 계측 포함
 *   3. rapidSwitch   미러→보이드→기어 나이트→미러 빠른 연속 변경 → 불필요 청크 요청 확인 → 진입
 *   4. reentry       미러 진입·전투 시작 → 타이틀 복귀 → 같은 미러 재입장
 *   5. unstableAbort 첫 MirrorBattle 요청 1회 abort → 에러 화면/복구 경로
 *   6. stale404      MirrorBattle 404(삭제된 청크) → 에러 화면 → 타이틀 복귀(선택 유지) → 2회째 새로고침 안내 → 새로고침 후 정상 진입
 * - 운영 DB·외부 네트워크 요청 없음(env 없는 vite build = Supabase 미연결).
 */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i += 1) {
    const k = argv[i];
    if (k.startsWith('--')) {
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) args[k.slice(2)] = true;
      else { args[k.slice(2)] = next; i += 1; }
    }
  }
  return args;
}

const args = parseArgs(process.argv);
const DIR = path.resolve(REPO_ROOT, args.dir ?? 'dist');
const CANDIDATE = args.candidate ?? 'b';
const ENV_NAME = args.env ?? 'desktop';
const RUNS = Number(args.runs ?? 5);
const OUT = path.resolve(REPO_ROOT, args.out ?? path.join('docs', 'data', 'perf-opt-622-b', 'compare', `${CANDIDATE}-${ENV_NAME}.json`));

const ENVS = {
  desktop: {
    name: 'desktop',
    context: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
    cpuRate: 1,
    network: null,
    note: 'headless Chromium 1280x800, CPU/네트워크 제한 없음',
  },
  'mobile-4x-fast3g': {
    name: 'mobile-4x-fast3g',
    context: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
    cpuRate: 4,
    network: { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 93_750 },
    note: 'headless Chromium 390x844 isMobile, CDP CPU 4x 제한, Fast 3G 모사(1.6Mbps/750kbps/RTT 150ms)',
  },
};
const ENV = ENVS[ENV_NAME];
if (!ENV) throw new Error(`unknown env: ${ENV_NAME} (desktop | mobile-4x-fast3g)`);
if (!fs.existsSync(path.join(DIR, 'index.html'))) throw new Error(`dist not found: ${DIR}`);

// ───────────────────────────── 로컬 정적 서버 ─────────────────────────────
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.json': 'application/json', '.ico': 'image/x-icon',
};

let serverHits = [];
const server = http.createServer((req, res) => {
  try {
    let urlPath = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    const rawUrl = req.url;
    if (urlPath.startsWith('/BBS/')) urlPath = urlPath.slice('/BBS/'.length);
    else if (urlPath === '/BBS') urlPath = '';
    if (urlPath === '' || urlPath === '/') urlPath = 'index.html';
    const filePath = path.normalize(path.join(DIR, urlPath));
    if (!filePath.startsWith(DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      serverHits.push({ url: rawUrl, path: `/${urlPath}`, status: 404, bytes: 0 });
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('not found');
      return;
    }
    const ext = path.extname(filePath);
    const stat = fs.statSync(filePath);
    const compressible = ['.html', '.js', '.css', '.svg', '.json'].includes(ext);
    const useGzip = compressible && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
    const raw = useGzip ? zlib.gzipSync(fs.readFileSync(filePath)) : null;
    const bytes = raw ? raw.length : stat.size;
    serverHits.push({ url: rawUrl, path: `/${urlPath}`, status: 200, bytes });
    res.writeHead(200, {
      'Content-Type': MIME[ext] ?? 'application/octet-stream',
      'Content-Length': bytes,
      'Cache-Control': /^assets\//.test(urlPath) ? 'public, max-age=600' : 'no-cache',
      ...(useGzip ? { 'Content-Encoding': 'gzip' } : {}),
      'Access-Control-Allow-Origin': '*',
    });
    if (raw) res.end(raw);
    else fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    res.writeHead(500);
    res.end(String(err));
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const PORT = server.address().port;
const SITE_URL = `http://127.0.0.1:${PORT}/BBS/`;

// ───────────────────────────── 페이지 계측 스크립트 ─────────────────────────────
function pageInstrumentation() {
  const perf = window.__perf = { marks: {}, cycles: [], clicks: [], longTasks: [], initialJs: null, initialCss: null, initialAudio: null };
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) perf.longTasks.push({ start: Math.round(e.startTime), dur: Math.round(e.duration) });
    }).observe({ entryTypes: ['longtask'] });
  } catch { /* longtask 미지원 */ }

  document.addEventListener('click', (e) => {
    const btn = e.target && e.target.closest ? e.target.closest('button') : null;
    if (!btn) return;
    const text = (btn.textContent || '').trim();
    if (text.includes('보스전 도전')) perf.clicks.push({ kind: 'challenge', t: performance.now() });
    else if (text === '전투 시작') perf.clicks.push({ kind: 'battleStart', t: performance.now() });
  }, true);

  let introVisible = false;
  let currentCycle = null;
  const scan = () => {
    const body = document.body;
    if (body) {
      const text = body.innerText || '';
      if (perf.marks.titleTextMs == null && /clock tower/i.test(text)) perf.marks.titleTextMs = Math.round(performance.now());
      const buttons = Array.from(document.querySelectorAll('button'));
      const visible = (b) => b.getClientRects().length > 0;
      if (perf.marks.titleInteractiveMs == null) {
        const tb = buttons.find((b) => (b.textContent || '').includes('보스전 도전') && visible(b));
        if (tb) {
          perf.marks.titleInteractiveMs = Math.round(performance.now());
          // 타이틀 조작 가능 시점의 초기 JS/CSS/오디오 요청 스냅샷(그 시점 이전 리소스만).
          const res = performance.getEntriesByType('resource');
          const js = res.filter((r) => /\.js(\?|$)/.test(r.name)).map((r) => ({ path: r.name.replace(location.origin, ''), transferSize: r.transferSize, encodedBodySize: r.encodedBodySize, decodedBodySize: r.decodedBodySize, startMs: Math.round(r.startTime), durationMs: Math.round(r.duration) }));
          const css = res.filter((r) => /\.css(\?|$)/.test(r.name)).map((r) => ({ path: r.name.replace(location.origin, ''), transferSize: r.transferSize, decodedBodySize: r.decodedBodySize }));
          const audio = res.filter((r) => /\.mp3(\?|$)/.test(r.name)).map((r) => r.name.replace(location.origin, ''));
          perf.initialJs = { files: js, rawBytes: js.reduce((s, r) => s + r.decodedBodySize, 0), gzipBytes: js.reduce((s, r) => s + r.transferSize, 0) };
          perf.initialCss = { rawBytes: css.reduce((s, r) => s + r.decodedBodySize, 0), gzipBytes: css.reduce((s, r) => s + r.transferSize, 0) };
          perf.initialAudio = audio;
        }
      }
      const startBtn = buttons.find((b) => (b.textContent || '').trim() === '전투 시작' && visible(b));
      const hasCanvas = !!document.querySelector('canvas');
      if (startBtn && !introVisible) {
        introVisible = true;
        currentCycle = { introMs: performance.now(), controlMs: null };
        perf.cycles.push(currentCycle);
      } else if (!startBtn && introVisible) {
        introVisible = false;
        if (currentCycle && currentCycle.controlMs == null && hasCanvas) currentCycle.controlMs = performance.now();
      }
    }
    requestAnimationFrame(scan);
  };
  requestAnimationFrame(scan);
}

// ───────────────────────────── 유틸 ─────────────────────────────
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const round1 = (n) => Math.round(n * 10) / 10;
function median(arr) {
  const a = arr.filter((v) => typeof v === 'number' && Number.isFinite(v)).sort((x, y) => x - y);
  if (!a.length) return null;
  const mid = Math.floor(a.length / 2);
  return a.length % 2 ? a[mid] : round1((a[mid - 1] + a[mid]) / 2);
}
function worst(arr) {
  const a = arr.filter((v) => typeof v === 'number' && Number.isFinite(v));
  if (!a.length) return null;
  return { min: a.reduce((m, v) => Math.min(m, v), Infinity), max: a.reduce((m, v) => Math.max(m, v), -Infinity) };
}
const BOSS_CHUNK = {
  chrono: /\/BossBattle-/,
  gearknight: /\/GearKnightBattle-/,
  void: /\/VoidBattle-/,
  mirror: /\/MirrorBattle-/,
};
function classifyChunkPath(p) {
  const out = [];
  for (const [boss, re] of Object.entries(BOSS_CHUNK)) if (re.test(p)) out.push(boss);
  return out.length ? out : null;
}
function routeFor(name) {
  return new RegExp('/assets/' + name + '-[^/]+' + String.fromCharCode(92) + '.js(' + String.fromCharCode(92) + '?.*)?$');
}

// ───────────────────────────── 페이지/시나리오 공통 ─────────────────────────────
async function makePage(browser, opts = {}) {
  const context = await browser.newContext(ENV.context);
  const page = await context.newPage();
  const state = { consoleErrors: [], pageErrors: [], failedRequests: [], dbRequests: [], jsRequests: [], mp3Requests: [] };
  page.on('console', (m) => { if (m.type() === 'error') state.consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => state.pageErrors.push(String(e)));
  page.on('requestfailed', (req) => state.failedRequests.push(`${req.method()} ${req.url()} · ${req.failure()?.errorText ?? ''}`));
  page.on('request', (req) => {
    const u = req.url();
    if (/\/assets\/[^/]+\.js(\?|$)/.test(u)) state.jsRequests.push(u.replace(/^https?:\/\/[^/]+/, ''));
    if (/\.mp3(\?|$)/.test(u)) state.mp3Requests.push(u.replace(/^https?:\/\/[^/]+/, ''));
    if (/\/rest\/v1\/|supabase\.co|mzuqlnajrxugutqdvnoi/.test(u)) state.dbRequests.push(`${req.method()} ${u}`);
  });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Performance.enable');
  if (ENV.cpuRate > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: ENV.cpuRate });
  if (ENV.network) await cdp.send('Network.emulateNetworkConditions', ENV.network);
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: false });
  await page.addInitScript(pageInstrumentation);
  if (opts.beforeGoto) await opts.beforeGoto(page, state);
  return { context, page, state, cdp };
}

async function gotoTitleInteractive(page) {
  await page.goto(SITE_URL, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__perf?.marks?.titleInteractiveMs != null, null, { timeout: 120000 });
}

async function openBoss(page, cardText) {
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await page.getByText('보스 선택').first().waitFor({ timeout: 30000 });
  const card = page.locator('button', { hasText: cardText }).first();
  await card.scrollIntoViewIfNeeded();
  await card.click();
  await page.getByRole('button', { name: /보스전 도전/ }).first().waitFor({ timeout: 30000 });
}

async function clickChallengeAndControl(page, heading, timeoutMs = 120000) {
  await page.getByRole('button', { name: /보스전 도전/ }).first().click();
  await page.locator('h1', { hasText: heading }).first().waitFor({ state: 'visible', timeout: timeoutMs });
  const start = page.getByRole('button', { name: '전투 시작' }).first();
  await start.waitFor({ state: 'visible', timeout: 30000 });
  await start.click();
  await page.getByRole('button', { name: '전투 시작' }).first().waitFor({ state: 'detached', timeout: 30000 });
  await sleep(140);
}

async function readPerf(page) {
  return page.evaluate(() => ({
    marks: { ...window.__perf.marks },
    initialJs: window.__perf.initialJs,
    initialCss: window.__perf.initialCss,
    initialAudio: window.__perf.initialAudio,
    cycles: window.__perf.cycles.map((c) => ({ introMs: c.introMs == null ? null : Math.round(c.introMs), controlMs: c.controlMs == null ? null : Math.round(c.controlMs) })),
    clicks: window.__perf.clicks.map((c) => ({ kind: c.kind, t: Math.round(c.t) })),
  }));
}

async function resources(page) {
  return page.evaluate(() => performance.getEntriesByType('resource').map((r) => ({
    path: r.name.replace(location.origin, ''),
    startMs: Math.round(r.startTime),
    responseEndMs: Math.round(r.responseEnd),
    durationMs: Math.round(r.duration),
    transferSize: r.transferSize,
    decodedBodySize: r.decodedBodySize,
  })));
}

function chunkSummaryFromRequests(jsRequests) {
  const boss = { chrono: 0, gearknight: 0, void: 0, mirror: 0 };
  const shared = {};
  let index = 0;
  for (const p of jsRequests) {
    const base = p.split('?')[0];
    const b = classifyChunkPath(base);
    if (b) { for (const x of b) boss[x] += 1; continue; }
    const m = base.match(/\/assets\/([^/]+?)-[A-Za-z0-9_-]+\.js$/);
    if (m) shared[m[1]] = (shared[m[1]] ?? 0) + 1;
    else if (/\/assets\/index-/.test(base)) index += 1;
  }
  return { boss, shared, index };
}

function chunkTimeline(jsRequests, resList, tFrom, tTo) {
  const from = tFrom ?? -Infinity;
  const to = tTo ?? Infinity;
  const list = resList.filter((r) => /\/assets\/[^/]+\.js(\?|$)/.test(r.path) && r.startMs >= from && r.startMs <= to && !/\/assets\/index-/.test(r.path));
  const bossCounts = { chrono: 0, gearknight: 0, void: 0, mirror: 0 };
  const chunks = [];
  for (const r of list) {
    const b = classifyChunkPath(r.path);
    if (b) for (const x of b) bossCounts[x] += 1;
    chunks.push({ path: r.path, startMs: r.startMs, durationMs: r.durationMs, decodedBodySize: r.decodedBodySize });
  }
  return { bossCounts, chunks, requests: jsRequests.length };
}

async function leaveToTitle(page) {
  const deadline = Date.now() + 30000;
  const seen = [];
  while (Date.now() < deadline) {
    const state = await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      const titleBtn = buttons.find((x) => (x.textContent || '').includes('보스전 도전') && x.getClientRects().length > 0);
      if (titleBtn) return 'title';
      const exit = buttons.find((x) => ['타이틀로', '기록 없이 나가기', '기록 없이 타이틀로'].includes((x.textContent || '').trim()));
      if (exit) { exit.click(); return `clicked:${(exit.textContent || '').trim()}`; }
      return `none:${buttons.map((b) => (b.textContent || '').trim().slice(0, 14)).join('|')}`;
    });
    seen.push(state);
    if (state === 'title') return { ok: true };
    await sleep(200);
  }
  return { ok: false, seen: seen.slice(-6) };
}

// ───────────────────────────── 시나리오들 ─────────────────────────────
async function scenarioImmediate(browser) {
  const { context, page, state } = await makePage(browser);
  try {
    await gotoTitleInteractive(page);
    await clickChallengeAndControl(page, '시계탑의 관리자 크로노');
    const perf = await readPerf(page);
    const res = await resources(page);
    const challenge = perf.clicks.find((c) => c.kind === 'challenge');
    const cycle = perf.cycles[0];
    const beforeClick = chunkTimeline(state.jsRequests, res, null, challenge.t - 1);
    const afterClick = chunkTimeline(state.jsRequests, res, challenge.t, cycle.controlMs + 200);
    return {
      coldLoad: {
        titleTextMs: perf.marks.titleTextMs,
        titleInteractiveMs: perf.marks.titleInteractiveMs,
        initialJs: perf.initialJs,
        initialCss: perf.initialCss,
        initialAudio: perf.initialAudio,
      },
      entry: {
        entryMs: round1(cycle.introMs - challenge.t),
        introToControlMs: round1(cycle.controlMs - cycle.introMs),
        totalToControlMs: round1(cycle.controlMs),
        chunksBeforeClick: beforeClick.bossCounts,
        chunksAfterClick: afterClick.bossCounts,
        chunkPathsBeforeClick: beforeClick.chunks.map((c) => c.path),
        chunkPathsAfterClick: afterClick.chunks.map((c) => c.path),
        preloadBeforeChallenge: Object.values(beforeClick.bossCounts).reduce((a, b) => a + b, 0),
      },
      jsRequests: state.jsRequests,
      mp3Requested: state.mp3Requests,
      consoleErrors: state.consoleErrors,
      pageErrors: state.pageErrors,
      failedRequests: state.failedRequests,
      dbRequests: state.dbRequests,
    };
  } finally {
    await context.close().catch(() => {});
  }
}

async function scenarioDelay(browser, delayMs, withFps) {
  const { context, page, state, cdp } = await makePage(browser);
  try {
    await gotoTitleInteractive(page);
    // 첫 선택(기본 크로노) 사전 로딩이 끝날 시간을 준 뒤 미러로 변경한다 — 선택 후 대기 시간만 분리해 측정.
    await page.waitForTimeout(1500);
    await openBoss(page, '미러');
    const tSel = await page.evaluate(() => performance.now());
    await page.waitForTimeout(delayMs);
    const reqBeforeChallenge = state.jsRequests.slice();
    await page.getByRole('button', { name: /보스전 도전/ }).first().click();
    await page.locator('h1', { hasText: '거울의 수호자 미러' }).first().waitFor({ state: 'visible', timeout: 120000 });
    const start = page.getByRole('button', { name: '전투 시작' }).first();
    await start.waitFor({ state: 'visible', timeout: 30000 });
    await start.click();
    await page.getByRole('button', { name: '전투 시작' }).first().waitFor({ state: 'detached', timeout: 30000 });
    await sleep(140);
    const perf = await readPerf(page);
    const res = await resources(page);
    const challenge = perf.clicks.find((c) => c.kind === 'challenge');
    const cycle = perf.cycles[0];
    const pre = chunkTimeline(state.jsRequests, res, tSel, challenge.t - 1);
    const entryPhase = chunkTimeline(state.jsRequests, res, challenge.t, cycle.controlMs + 200);
    const beforeSel = chunkTimeline(state.jsRequests, res, null, tSel - 1);
    const out = {
      delayRequestedMs: delayMs,
      selectionToChallengeMs: round1(challenge.t - tSel),
      selectionToControlMs: round1(cycle.controlMs - tSel),
      entry: {
        entryMs: round1(cycle.introMs - challenge.t),
        introToControlMs: round1(cycle.controlMs - cycle.introMs),
        totalToControlMs: round1(cycle.controlMs),
        preloadChunksBeforeClick: pre.bossCounts,
        preloadChunkPaths: pre.chunks.map((c) => c.path),
        preloadChunkCount: Object.entries(pre.bossCounts).filter(([k]) => k !== 'chrono').reduce((s, [, v]) => s + v, 0),
        chunksBeforeSelection: beforeSel.bossCounts,
        preloadedWhileDefaultSelected: beforeSel.bossCounts,
        entryChunks: entryPhase.bossCounts,
        entryChunkPaths: entryPhase.chunks.map((c) => c.path),
        entryChunkCount: Object.values(entryPhase.bossCounts).reduce((a, b) => a + b, 0),
        // 선택(미러) 이후 요청된 다른 보스 청크 — 0이어야 한다.
        unnecessaryBossChunksAfterSelection: entryPhase.bossCounts.chrono + entryPhase.bossCounts.gearknight + entryPhase.bossCounts.void +
          pre.bossCounts.chrono + pre.bossCounts.gearknight + pre.bossCounts.void,
        // 장면 전체에서 최종 선택 보스(미러)가 아닌 보스 청크 수(기본 선택 크로노 사전 로딩 포함).
        otherBossChunksNotFinal: beforeSel.bossCounts.chrono + beforeSel.bossCounts.gearknight + beforeSel.bossCounts.void +
          pre.bossCounts.chrono + pre.bossCounts.gearknight + pre.bossCounts.void +
          entryPhase.bossCounts.chrono + entryPhase.bossCounts.gearknight + entryPhase.bossCounts.void,
        requestsBeforeChallenge: chunkSummaryFromRequests(reqBeforeChallenge),
      },
      jsRequests: state.jsRequests,
      mp3Requested: state.mp3Requests,
      consoleErrors: state.consoleErrors,
      pageErrors: state.pageErrors,
      failedRequests: state.failedRequests,
      dbRequests: state.dbRequests,
    };
    if (withFps) {
      const frameStats = await page.evaluate(async () => {
        const frames = [];
        let last = performance.now();
        const startT = last;
        let dir = 'ArrowLeft';
        const send = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true }));
        send('keydown', dir);
        const moveTimer = setInterval(() => {
          send('keyup', dir);
          dir = dir === 'ArrowLeft' ? 'ArrowRight' : 'ArrowLeft';
          send('keydown', dir);
        }, 450);
        await new Promise((resolve) => {
          const tick = (now) => {
            frames.push(now - last);
            last = now;
            if (now - startT < 10000) requestAnimationFrame(tick);
            else resolve();
          };
          requestAnimationFrame(tick);
        });
        clearInterval(moveTimer);
        send('keyup', dir);
        const sorted = [...frames].sort((a, b) => a - b);
        const sum = frames.reduce((s, v) => s + v, 0);
        const r1 = (v) => Math.round(v * 10) / 10;
        const q = (p) => r1(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))]);
        const first = [];
        let t = 0;
        for (const f of frames) { if (t > 3000) break; first.push(f); t += f; }
        const fs = [...first].sort((a, b) => a - b);
        return {
          frameCount: frames.length,
          durationMs: Math.round(performance.now() - startT),
          avgFps: r1(1000 / (sum / frames.length)),
          p50: q(0.5), p95: q(0.95), p99: q(0.99), max: r1(sorted[sorted.length - 1]),
          over25ms: frames.filter((f) => f > 25).length,
          over50ms: frames.filter((f) => f > 50).length,
          over100ms: frames.filter((f) => f > 100).length,
          first3s: { frames: first.length, avgFps: r1(1000 / (first.reduce((a, b) => a + b, 0) / first.length)), p95: r1(fs[Math.floor(fs.length * 0.95)]), max: r1(fs[fs.length - 1]), over50ms: first.filter((f) => f > 50).length },
        };
      });
      const overlayAtEnd = await page.evaluate(() => {
        const t = document.body.innerText || '';
        if (t.includes('패배')) return 'defeat';
        if (t.includes('승리!')) return 'victory';
        if (t.includes('일시정지')) return 'paused';
        return 'playing';
      });
      out.frames = frameStats;
      out.overlayAtEnd = overlayAtEnd;
      const metrics = await cdp.send('Performance.getMetrics').catch(() => null);
      if (metrics) {
        const m = Object.fromEntries(metrics.metrics.map((x) => [x.name, x.value]));
        out.heapAfterBattle = m.JSHeapUsedSize ?? null;
        out.scriptDurationAfterBattleMs = round1((m.ScriptDuration ?? 0) * 1000);
      }
    }
    return out;
  } finally {
    await context.close().catch(() => {});
  }
}

async function scenarioRapid(browser) {
  const { context, page, state } = await makePage(browser);
  try {
    await gotoTitleInteractive(page);
    await page.waitForTimeout(1500); // 첫 선택 보스(크로노) 사전 로딩이 끝날 시간
    const beforeRapidChunks = chunkSummaryFromRequests(state.jsRequests.slice());
    const tRapidStart = await page.evaluate(() => performance.now());
    const selections = await page.evaluate(async (names) => {
      const sleepLocal = (ms) => new Promise((r) => setTimeout(r, ms));
      const waitFor = async (pred, timeout = 8000) => {
        const t0 = performance.now();
        while (performance.now() - t0 < timeout) {
          const v = pred();
          if (v) return v;
          await sleepLocal(4);
        }
        return null;
      };
      const log = [];
      for (const name of names) {
        const openBtn = await waitFor(() => Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').includes('보스 변경') && b.getClientRects().length));
        if (!openBtn) { log.push({ name, error: 'open-not-found' }); break; }
        openBtn.click();
        const card = await waitFor(() => Array.from(document.querySelectorAll('button')).find((b) => {
          const h2 = b.querySelector('h2');
          return h2 && (h2.textContent || '').includes(name) && b.getClientRects().length;
        }));
        if (!card) { log.push({ name, error: 'card-not-found' }); break; }
        const t = performance.now();
        card.click();
        log.push({ name, t: Math.round(t) });
        await waitFor(() => Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').includes('보스전 도전') && b.getClientRects().length));
        await sleepLocal(30);
      }
      return log;
    }, ['미러', '보이드', '기어 나이트', '미러']);
    await page.waitForTimeout(900); // 디바운스 + 청크 다운로드 대기
    const perfAfterRapid = await readPerf(page);
    const resAfterRapid = await resources(page);
    const duringRapid = chunkTimeline(state.jsRequests, resAfterRapid, tRapidStart, null);
    const beforeChallenge = state.jsRequests.slice();

    await clickChallengeAndControl(page, '거울의 수호자 미러');
    const perfEnd = await readPerf(page);
    const resEnd = await resources(page);
    const challenge = perfEnd.clicks.find((c) => c.kind === 'challenge');
    const cycle = perfEnd.cycles[0];
    const entryPhase = chunkTimeline(state.jsRequests, resEnd, challenge.t, cycle.controlMs + 200);
    const allTimeline = chunkTimeline(state.jsRequests, resEnd, tRapidStart, cycle.controlMs + 200);
    const intervals = [];
    for (let i = 1; i < selections.length; i += 1) intervals.push(selections[i].t - selections[i - 1].t);
    const finalBoss = 'mirror';
    let unnecessary = 0;
    for (const [b, n] of Object.entries(allTimeline.bossCounts)) if (b !== finalBoss) unnecessary += n;
    return {
      beforeRapidChunks: beforeRapidChunks.boss,
      beforeRapidShared: beforeRapidChunks.shared,
      selections,
      selectionIntervalsMs: intervals,
      maxSelectionIntervalMs: intervals.length ? Math.max(...intervals) : null,
      rapidTriggeredChunkPaths: duringRapid.chunks.map((c) => c.path),
      rapidTriggeredBossChunks: duringRapid.bossCounts,
      requestsBeforeChallenge: chunkSummaryFromRequests(beforeChallenge),
      entry: {
        entryMs: round1(cycle.introMs - challenge.t),
        introToControlMs: round1(cycle.controlMs - cycle.introMs),
        totalToControlMs: round1(cycle.controlMs),
        entryChunks: entryPhase.bossCounts,
        entryChunkPaths: entryPhase.chunks.map((c) => c.path),
      },
      allSinceRapidBossChunks: allTimeline.bossCounts,
      unnecessaryBossChunks: unnecessary,
      finalMirrorRequests: allTimeline.bossCounts.mirror,
      jsRequests: state.jsRequests,
      mp3Requested: state.mp3Requests,
      consoleErrors: state.consoleErrors,
      pageErrors: state.pageErrors,
      failedRequests: state.failedRequests,
      dbRequests: state.dbRequests,
    };
  } finally {
    await context.close().catch(() => {});
  }
}

async function scenarioReentry(browser) {
  const { context, page, state } = await makePage(browser);
  try {
    await gotoTitleInteractive(page);
    await page.waitForTimeout(50);
    await openBoss(page, '미러');
    await page.waitForTimeout(1000);
    await clickChallengeAndControl(page, '거울의 수호자 미러');
    const perf1 = await readPerf(page);
    const firstChallenge = perf1.clicks.find((c) => c.kind === 'challenge');
    const firstCycle = perf1.cycles[0];
    const left = await leaveToTitle(page);
    await page.getByRole('button', { name: /보스전 도전/ }).first().waitFor({ state: 'visible', timeout: 30000 });
    await page.waitForTimeout(120);
    const reqsBeforeReentry = state.jsRequests.slice();
    await clickChallengeAndControl(page, '거울의 수호자 미러');
    const perf2 = await readPerf(page);
    const res2 = await resources(page);
    const challenge2 = perf2.clicks.filter((c) => c.kind === 'challenge').slice(-1)[0];
    const cycle2 = perf2.cycles.filter((c) => c.introMs != null).slice(-1)[0];
    const reentryNew = chunkTimeline(state.jsRequests, res2, challenge2.t, cycle2.controlMs + 200);
    const newReqs = state.jsRequests.slice(reqsBeforeReentry.length);
    return {
      firstEntry: {
        entryMs: round1(firstCycle.introMs - firstChallenge.t),
        introToControlMs: round1(firstCycle.controlMs - firstCycle.introMs),
        totalToControlMs: round1(firstCycle.controlMs),
      },
      leftToTitle: left.ok,
      reentry: {
        entryMs: round1(cycle2.introMs - challenge2.t),
        introToControlMs: round1(cycle2.controlMs - cycle2.introMs),
        totalToControlMs: round1(cycle2.controlMs),
        newBossChunkCount: Object.values(reentryNew.bossCounts).reduce((a, b) => a + b, 0),
        newBossChunks: reentryNew.bossCounts,
        newJsRequests: newReqs,
      },
      jsRequests: state.jsRequests,
      mp3Requested: state.mp3Requests,
      consoleErrors: state.consoleErrors,
      pageErrors: state.pageErrors,
      failedRequests: state.failedRequests,
      dbRequests: state.dbRequests,
    };
  } finally {
    await context.close().catch(() => {});
  }
}

async function scenarioAbort(browser) {
  let attempts = 0;
  const { context, page, state } = await makePage(browser, {
    beforeGoto: async (pg) => {
      await pg.route(routeFor('MirrorBattle'), async (route) => {
        attempts += 1;
        if (attempts === 1) await route.abort('failed');
        else await route.continue();
      });
    },
  });
  try {
    await gotoTitleInteractive(page);
    await page.waitForTimeout(50);
    await openBoss(page, '미러');
    const tSel = await page.evaluate(() => performance.now());
    await page.waitForTimeout(1000);
    const attemptsBeforeClick = attempts;
    await page.getByRole('button', { name: /보스전 도전/ }).first().click();
    await page.waitForFunction(() => !!document.querySelector('[role="alert"]') || Array.from(document.querySelectorAll('h1')).some((h) => (h.textContent || '').includes('거울의 수호자 미러')), null, { timeout: 20000 });
    await sleep(300);
    let phase1 = await page.evaluate(() => ({
      alert: document.querySelector('[role="alert"]')?.textContent ?? null,
      hasHeading: Array.from(document.querySelectorAll('h1')).some((h) => (h.textContent || '').includes('거울의 수호자 미러')),
      hasStart: Array.from(document.querySelectorAll('button')).some((b) => (b.textContent || '').trim() === '전투 시작'),
      hasRetry: Array.from(document.querySelectorAll('button')).some((b) => (b.textContent || '').trim() === '다시 시도'),
      status: document.querySelector('[role="status"]')?.textContent ?? null,
    }));
    let manualRetry = false;
    if (phase1.alert && phase1.hasRetry) {
      manualRetry = true;
      await page.getByRole('button', { name: '다시 시도' }).click();
      await page.locator('h1', { hasText: '거울의 수호자 미러' }).first().waitFor({ state: 'visible', timeout: 20000 });
      await sleep(250);
    }
    let phase2 = null;
    if (manualRetry) {
      phase2 = await page.evaluate(() => ({
        alertGone: !document.querySelector('[role="alert"]'),
        hasHeading: Array.from(document.querySelectorAll('h1')).some((h) => (h.textContent || '').includes('거울의 수호자 미러')),
        hasStart: Array.from(document.querySelectorAll('button')).some((b) => (b.textContent || '').trim() === '전투 시작'),
      }));
    }
    // 전투 시작까지 눌러 복구 후 정상 동작 확인
    const startBtn = page.getByRole('button', { name: '전투 시작' }).first();
    await startBtn.waitFor({ state: 'visible', timeout: 15000 });
    await startBtn.click();
    await page.getByRole('button', { name: '전투 시작' }).first().waitFor({ state: 'detached', timeout: 15000 });
    await sleep(140);
    const perf = await readPerf(page);
    const res = await resources(page);
    const challenge = perf.clicks.find((c) => c.kind === 'challenge');
    const cycle = perf.cycles[0];
    const chunks = chunkTimeline(state.jsRequests, res, challenge.t, cycle.controlMs + 200);
    return {
      attemptsBeforeClick,
      firstAlertShown: !!phase1.alert,
      firstAlertText: phase1.alert ? phase1.alert.slice(0, 120) : null,
      firstStatusShown: !!phase1.status,
      manualRetry,
      retryPhase: phase2,
      recovered: true,
      entryMsAfterRecovery: round1(cycle.introMs - challenge.t),
      totalToControlMs: round1(cycle.controlMs),
      attemptsTotal: attempts,
      jsRequests: state.jsRequests,
      entryChunkPaths: chunks.chunks.map((c) => c.path),
      consoleErrors: state.consoleErrors,
      pageErrors: state.pageErrors,
      failedRequests: state.failedRequests,
      dbRequests: state.dbRequests,
    };
  } finally {
    await context.close().catch(() => {});
  }
}

async function scenario404(browser) {
  let block404 = true;
  let attempts = 0;
  const { context, page, state } = await makePage(browser, {
    beforeGoto: async (pg) => {
      await pg.route(routeFor('MirrorBattle'), async (route) => {
        attempts += 1;
        if (block404) await route.fulfill({ status: 404, contentType: 'text/plain', body: 'stale chunk' });
        else await route.continue();
      });
    },
  });
  try {
    await gotoTitleInteractive(page);
    await page.waitForTimeout(50);
    await openBoss(page, '미러');
    await page.getByRole('button', { name: /어려움/ }).first().click();
    const diffBefore = await page.evaluate(() => {
      const b = Array.from(document.querySelectorAll('button')).find((x) => (x.textContent || '').includes('어려움'));
      return b ? b.className.includes('border-amber-400') : false;
    });
    await page.waitForTimeout(1000);
    const attemptsBeforeClick = attempts;
    await page.getByRole('button', { name: /보스전 도전/ }).first().click();
    await page.getByRole('alert').waitFor({ state: 'visible', timeout: 15000 });
    await sleep(150);
    const attemptsAtFirstAlert = attempts;
    const firstError = await page.evaluate(() => {
      const el = document.querySelector('[role="alert"]');
      const text = el?.textContent ?? '';
      return { text: text.slice(0, 160), reloadHint: text.includes('페이지를 새로고침') && text.includes('여러 번 실패했다면') };
    });
    // 1차 실패 → 타이틀 복귀 → 선택 정보 유지
    await page.getByRole('button', { name: '타이틀로 돌아가기' }).click();
    await page.getByRole('button', { name: /보스전 도전/ }).first().waitFor({ state: 'visible', timeout: 30000 });
    await sleep(200);
    const preserved = await page.evaluate(() => {
      const text = document.body.innerText || '';
      const b = Array.from(document.querySelectorAll('button')).find((x) => (x.textContent || '').includes('어려움'));
      return { hasMirrorTitle: text.includes('거울의 수호자') && text.includes('미러'), diffSelected: b ? b.className.includes('border-amber-400') : false };
    });
    // 2차 실패 → 새로고침 안내
    await page.getByRole('button', { name: /보스전 도전/ }).first().click();
    await page.getByRole('alert').waitFor({ state: 'visible', timeout: 15000 });
    await sleep(150);
    const attemptsAtSecondAlert = attempts;
    const secondError = await page.evaluate(() => {
      const el = document.querySelector('[role="alert"]');
      const text = el?.textContent ?? '';
      return {
        reloadHint: text.includes('여러 번 실패했다면') && text.includes('페이지를 새로고침'),
        hasReloadButton: Array.from(document.querySelectorAll('button')).some((b) => (b.textContent || '').trim() === '페이지 새로고침'),
      };
    });
    // 최신 배포 가정: 404 해제 → 페이지 새로고침 → 정상 진입
    block404 = false;
    await page.getByRole('button', { name: '페이지 새로고침' }).click();
    await page.waitForLoadState('domcontentloaded', { timeout: 30000 });
    await page.waitForFunction(() => window.__perf?.marks?.titleInteractiveMs != null, null, { timeout: 120000 });
    await sleep(50);
    await openBoss(page, '미러');
    await page.waitForTimeout(1000);
    const attemptsBeforeReloadedClick = attempts;
    await page.getByRole('button', { name: /보스전 도전/ }).first().click();
    await page.locator('h1', { hasText: '거울의 수호자 미러' }).first().waitFor({ state: 'visible', timeout: 30000 });
    await sleep(200);
    const afterReload = await page.evaluate(() => ({
      alertVisible: !!document.querySelector('[role="alert"]'),
      heading: Array.from(document.querySelectorAll('h1')).some((h) => (h.textContent || '').includes('거울의 수호자 미러')),
    }));
    const startBtn = page.getByRole('button', { name: '전투 시작' }).first();
    await startBtn.waitFor({ state: 'visible', timeout: 15000 });
    await startBtn.click();
    await page.getByRole('button', { name: '전투 시작' }).first().waitFor({ state: 'detached', timeout: 15000 });
    return {
      attemptsBeforeClick,
      attemptsAtFirstAlert,
      firstAlert: firstError,
      diffBefore,
      preserved,
      attemptsAtSecondAlert,
      secondAlert: secondError,
      attemptsBeforeReloadedClick,
      attemptsTotal: attempts,
      afterReload,
      jsRequests: state.jsRequests,
      consoleErrors: state.consoleErrors,
      pageErrors: state.pageErrors,
      failedRequests: state.failedRequests,
      dbRequests: state.dbRequests,
    };
  } finally {
    await context.close().catch(() => {});
  }
}

async function runOnce(browser, runIndex) {
  const run = { run: runIndex + 1, scenarios: {} };
  const runner = async (name, fn) => {
    const t0 = Date.now();
    try {
      run.scenarios[name] = await fn(browser);
    } catch (err) {
      run.scenarios[name] = { error: String(err && err.stack ? err.stack : err) };
    }
    run.scenarios[name].wallMs = Date.now() - t0;
  };
  await runner('immediate', (b) => scenarioImmediate(b));
  await runner('delay500', (b) => scenarioDelay(b, 500, false));
  await runner('delay1000', (b) => scenarioDelay(b, 1000, false));
  await runner('delay2000', (b) => scenarioDelay(b, 2000, true));
  await runner('rapidSwitch', (b) => scenarioRapid(b));
  await runner('reentry', (b) => scenarioReentry(b));
  await runner('unstableAbort', (b) => scenarioAbort(b));
  await runner('stale404', (b) => scenario404(b));
  return run;
}

// ───────────────────────────── 집계 ─────────────────────────────
function aggregate(report) {
  const ok = report.runs.filter((r) => r.scenarios.immediate && !r.scenarios.immediate.error);
  const sc = (name) => ok.map((r) => r.scenarios[name]).filter((s) => s && !s.error);
  const pick = (list, fn) => list.map(fn).filter((v) => typeof v === 'number' && Number.isFinite(v));
  const stat = (list, fn) => ({ median: median(pick(list, fn)), worst: worst(pick(list, fn)) });
  const normal = ['immediate', 'delay500', 'delay1000', 'delay2000', 'rapidSwitch', 'reentry'];
  const allErrors = ok.flatMap((r) => Object.entries(r.scenarios).flatMap(([n, s]) => (s?.pageErrors ?? []).map((e) => `${n}: ${e}`)));
  const db = ok.flatMap((r) => Object.entries(r.scenarios).flatMap(([n, s]) => (s?.dbRequests ?? []).map((e) => `${n}: ${e}`)));
  const normalConsole = ok.flatMap((r) => normal.flatMap((n) => (r.scenarios[n]?.consoleErrors ?? []).map((e) => `${n}: ${e}`)));
  const im = sc('immediate');
  const d5 = sc('delay500');
  const d10 = sc('delay1000');
  const d20 = sc('delay2000');
  const rapid = sc('rapidSwitch');
  const reentry = sc('reentry');
  const abort = sc('unstableAbort');
  const s404 = sc('stale404');
  return {
    validRuns: ok.length,
    errors: report.runs.map((r) => Object.entries(r.scenarios).filter(([, s]) => s?.error).map(([n, s]) => `${n}: ${String(s.error).split('\n')[0]}`)).flat(),
    coldLoad: {
      titleTextMs: stat(im, (s) => s.coldLoad.titleTextMs),
      titleInteractiveMs: stat(im, (s) => s.coldLoad.titleInteractiveMs),
      initialJsRawBytes: stat(im, (s) => s.coldLoad.initialJs?.rawBytes),
      initialJsGzipBytes: stat(im, (s) => s.coldLoad.initialJs?.gzipBytes),
      initialCssRawBytes: stat(im, (s) => s.coldLoad.initialCss?.rawBytes),
      initialJsFiles: im.map((s) => (s.coldLoad.initialJs?.files ?? []).map((f) => f.path)),
      audioRequestedOnColdLoad: im.map((s) => s.coldLoad.initialAudio ?? []),
    },
    immediate: {
      entryMs: stat(im, (s) => s.entry.entryMs),
      introToControlMs: stat(im, (s) => s.entry.introToControlMs),
      totalToControlMs: stat(im, (s) => s.entry.totalToControlMs),
      preloadBeforeChallenge: stat(im, (s) => s.entry.preloadBeforeChallenge),
      chunksBeforeClick: im.map((s) => s.entry.chunksBeforeClick),
      chunksAfterClick: im.map((s) => s.entry.chunksAfterClick),
    },
    delay500: {
      entryMs: stat(d5, (s) => s.entry.entryMs),
      introToControlMs: stat(d5, (s) => s.entry.introToControlMs),
      selectionToControlMs: stat(d5, (s) => s.selectionToControlMs),
      totalToControlMs: stat(d5, (s) => s.entry.totalToControlMs),
      preloadChunkCount: stat(d5, (s) => s.entry.preloadChunkCount),
      entryChunkCount: stat(d5, (s) => s.entry.entryChunkCount),
      unnecessaryBossChunksAfterSelection: d5.map((s) => s.entry.unnecessaryBossChunksAfterSelection),
      otherBossChunksNotFinal: d5.map((s) => s.entry.otherBossChunksNotFinal),
      preloadedWhileDefaultSelected: d5.map((s) => s.entry.preloadedWhileDefaultSelected),
      selectionToChallengeMs: stat(d5, (s) => s.selectionToChallengeMs),
      preloadChunksBeforeClick: d5.map((s) => s.entry.preloadChunksBeforeClick),
      entryChunks: d5.map((s) => s.entry.entryChunks),
    },
    delay1000: {
      entryMs: stat(d10, (s) => s.entry.entryMs),
      introToControlMs: stat(d10, (s) => s.entry.introToControlMs),
      selectionToControlMs: stat(d10, (s) => s.selectionToControlMs),
      totalToControlMs: stat(d10, (s) => s.entry.totalToControlMs),
      preloadChunkCount: stat(d10, (s) => s.entry.preloadChunkCount),
      entryChunkCount: stat(d10, (s) => s.entry.entryChunkCount),
      unnecessaryBossChunksAfterSelection: d10.map((s) => s.entry.unnecessaryBossChunksAfterSelection),
      otherBossChunksNotFinal: d10.map((s) => s.entry.otherBossChunksNotFinal),
      preloadedWhileDefaultSelected: d10.map((s) => s.entry.preloadedWhileDefaultSelected),
      selectionToChallengeMs: stat(d10, (s) => s.selectionToChallengeMs),
      preloadChunksBeforeClick: d10.map((s) => s.entry.preloadChunksBeforeClick),
      entryChunks: d10.map((s) => s.entry.entryChunks),
    },
    delay2000: {
      entryMs: stat(d20, (s) => s.entry.entryMs),
      introToControlMs: stat(d20, (s) => s.entry.introToControlMs),
      selectionToControlMs: stat(d20, (s) => s.selectionToControlMs),
      totalToControlMs: stat(d20, (s) => s.entry.totalToControlMs),
      preloadChunkCount: stat(d20, (s) => s.entry.preloadChunkCount),
      entryChunkCount: stat(d20, (s) => s.entry.entryChunkCount),
      unnecessaryBossChunksAfterSelection: d20.map((s) => s.entry.unnecessaryBossChunksAfterSelection),
      otherBossChunksNotFinal: d20.map((s) => s.entry.otherBossChunksNotFinal),
      preloadedWhileDefaultSelected: d20.map((s) => s.entry.preloadedWhileDefaultSelected),
      selectionToChallengeMs: stat(d20, (s) => s.selectionToChallengeMs),
      preloadChunksBeforeClick: d20.map((s) => s.entry.preloadChunksBeforeClick),
      entryChunks: d20.map((s) => s.entry.entryChunks),
      frames: {
        avgFps: stat(d20, (s) => s.frames?.avgFps),
        p95: stat(d20, (s) => s.frames?.p95),
        p99: stat(d20, (s) => s.frames?.p99),
        max: stat(d20, (s) => s.frames?.max),
        over25ms: stat(d20, (s) => s.frames?.over25ms),
        over50ms: stat(d20, (s) => s.frames?.over50ms),
        first3sMax: stat(d20, (s) => s.frames?.first3s?.max),
        overlayAtEnd: d20.map((s) => s.overlayAtEnd),
      },
    },
    rapidSwitch: {
      selectionIntervalsMs: rapid.map((s) => s.selectionIntervalsMs),
      maxSelectionIntervalMs: stat(rapid, (s) => s.maxSelectionIntervalMs),
      rapidTriggeredBossChunks: rapid.map((s) => s.rapidTriggeredBossChunks),
      requestsBeforeChallengeBoss: rapid.map((s) => s.requestsBeforeChallenge.boss),
      entryMs: stat(rapid, (s) => s.entry.entryMs),
      totalToControlMs: stat(rapid, (s) => s.entry.totalToControlMs),
      entryChunks: rapid.map((s) => s.entry.entryChunks),
      unnecessaryBossChunks: rapid.map((s) => s.unnecessaryBossChunks),
      finalMirrorRequests: rapid.map((s) => s.finalMirrorRequests),
    },
    reentry: {
      firstEntryMs: stat(reentry, (s) => s.firstEntry.entryMs),
      entryMs: stat(reentry, (s) => s.reentry.entryMs),
      introToControlMs: stat(reentry, (s) => s.reentry.introToControlMs),
      totalToControlMs: stat(reentry, (s) => s.reentry.totalToControlMs),
      newBossChunkCount: reentry.map((s) => s.reentry.newBossChunkCount),
      newJsRequests: reentry.map((s) => s.reentry.newJsRequests.length),
      leftToTitleAll: reentry.every((s) => s.leftToTitle),
    },
    unstableAbort: {
      attemptsBeforeClick: abort.map((s) => s.attemptsBeforeClick),
      firstAlertShown: abort.map((s) => s.firstAlertShown),
      manualRetry: abort.map((s) => s.manualRetry),
      recoveredAll: abort.every((s) => s.recovered),
      attemptsTotal: abort.map((s) => s.attemptsTotal),
      entryMsAfterRecovery: stat(abort, (s) => s.entryMsAfterRecovery),
      totalToControlMs: stat(abort, (s) => s.totalToControlMs),
      consoleErrorCounts: abort.map((s) => s.consoleErrors.length),
      pageErrorCounts: abort.map((s) => s.pageErrors.length),
    },
    stale404: {
      attemptsBeforeClick: s404.map((s) => s.attemptsBeforeClick),
      attemptsAtFirstAlert: s404.map((s) => s.attemptsAtFirstAlert),
      firstAlertReloadHint: s404.map((s) => s.firstAlert.reloadHint),
      preservedAll: s404.every((s) => s.preserved.hasMirrorTitle && s.preserved.diffSelected),
      attemptsAtSecondAlert: s404.map((s) => s.attemptsAtSecondAlert),
      secondAlertGuidanceAll: s404.every((s) => s.secondAlert.reloadHint && s.secondAlert.hasReloadButton),
      attemptsBeforeReloadedClick: s404.map((s) => s.attemptsBeforeReloadedClick),
      attemptsTotal: s404.map((s) => s.attemptsTotal),
      afterReloadAll: s404.every((s) => s.afterReload.heading && !s.afterReload.alertVisible),
      consoleErrorCounts: s404.map((s) => s.consoleErrors.length),
      pageErrorCounts: s404.map((s) => s.pageErrors.length),
    },
    integrity: {
      consoleErrorsNormalScenarios: normalConsole,
      pageErrorsAll: allErrors,
      dbRequestsTotal: db,
      normalScenarios: normal,
      coldAudioRequestedRuns: im.filter((s) => (s.coldLoad.initialAudio ?? []).length > 0).length,
      mp3AllByIdle: {
        immediate: im.map((s) => s.mp3Requested),
        delay1000: d10.map((s) => s.mp3Requested),
        rapid: rapid.map((s) => s.mp3Requested),
      },
    },
  };
}

// ───────────────────────────── 전체 실행 ─────────────────────────────
const report = {
  candidate: CANDIDATE,
  env: ENV.name,
  envNote: ENV.note,
  distDir: DIR,
  siteUrl: SITE_URL,
  runsRequested: RUNS,
  startedAt: new Date().toISOString(),
  notes: [
    'env-less vite build 결과를 로컬 정적 서버(/BBS/, gzip, assets max-age=600)로 서빙 — 운영 DB·외부 요청 없음',
    'headless Chromium(서버) 모사 측정이며 실제 모바일 실기기 값이 아님',
    'entryMs = 보스전 도전 클릭 → 전투 인트로(전투 시작 버튼) 표시, totalToControlMs = 내비게이션 시작(performance.now 0) → 전투 시작 클릭 후 전투 진행 화면',
    '각 회차는 시나리오마다 새 BrowserContext(빈 캐시)를 쓴다',
  ],
  runs: [],
};

const browser = await chromium.launch({ headless: true });
fs.mkdirSync(path.dirname(OUT), { recursive: true });
if (args.resume && fs.existsSync(OUT)) {
  try {
    const prev = JSON.parse(fs.readFileSync(OUT, 'utf8'));
    if (prev.candidate === CANDIDATE && prev.env === ENV.name && Array.isArray(prev.runs)) report.runs = prev.runs;
  } catch { /* 이전 부분 결과 무시 */ }
}
try {
  for (let i = report.runs.length; i < RUNS; i += 1) {
    const r = await runOnce(browser, i);
    report.runs.push(r);
    const errNames = Object.entries(r.scenarios).filter(([, s]) => s.error).map(([n]) => n);
    process.stderr.write(`[${CANDIDATE}/${ENV.name}] run ${i + 1}/${RUNS} ${errNames.length ? 'ERROR ' + errNames.join(',') : 'ok'}\n`);
    // 도중에 끊겨도 이어서 할 수 있게 회차마다 저장한다.
    report.finishedAt = new Date().toISOString();
    report.aggregate = aggregate(report);
    fs.writeFileSync(OUT, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  }
} finally {
  await browser.close();
  server.close();
  report.finishedAt = new Date().toISOString();
  report.aggregate = aggregate(report);
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify(report.aggregate, null, 2));
  console.log(`written: ${OUT}`);
}
