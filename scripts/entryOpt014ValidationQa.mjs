/**
 * CMD-20261224-004 P0 — 후보 B(선택 보스 제한적 사전 로딩) 안전장치 Playwright 검증.
 *
 * 실행: node scripts/perfOpt622bValidationQa.mjs
 * 대상: env-less `vite build` 결과(dist)를 로컬 정적 서버(/BBS/, gzip·캐시 헤더)로 서빙
 * 출력: docs/data/perf-opt-622-b/validation/result.json + 스크린숏
 *
 * 검증 항목
 * - cold-no-boss-chunk-at-interactive / preload-after-interactive (최초 접속 시 4보스 청크 금지, 타이틀 조작 가능 뒤에만 사전 로딩)
 * - preload-selected-boss-only (기본 선택 크로노 1종만)
 * - preload-no-side-effects (마운트·전투 UI·공격·기록·DB·BGM·MP3 다운로드 없음)
 * - select-boss-preloads-and-entry-reuses-promise (선택 보스 1종, 진입 시 중복 요청 0)
 * - all-bosses-selected-only (4보스 각각 선택 시 해당 보스만)
 * - rapid-switch-debounce (빠른 연속 변경 시 중간 보스 청크 요청 0)
 * - immediate-click-before-preload (사전 로딩 전 즉시 진입 시 중복 요청 0)
 * - double-click-single-start
 * - preload-failure-silent-and-auto-recover (abort 1회: 타이틀에서 조용히 실패, 진입 시 ?retry=1 자동 복구)
 * - stale-404-recovery-preserved (404: 에러 화면·선택 유지·2회째 새로고침 안내·새로고침 후 정상 진입)
 * - playtest-direct-entry (?playtest 직접 진입)
 * - mobile-preload (모바일 뷰포트에서 사전 로딩 동작)
 */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const DIR = path.resolve(process.env.QA_DIST ?? path.join(REPO_ROOT, 'dist'));
const OUT = path.resolve(REPO_ROOT, 'docs', 'data', 'entry-opt-cmd014', 'validation');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.json': 'application/json',
};
const server = http.createServer((req, res) => {
  try {
    let urlPath = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    if (urlPath.startsWith('/BBS/')) urlPath = urlPath.slice('/BBS/'.length);
    else if (urlPath === '/BBS') urlPath = '';
    if (urlPath === '' || urlPath === '/') urlPath = 'index.html';
    const filePath = path.normalize(path.join(DIR, urlPath));
    if (!filePath.startsWith(DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('not found'); return;
    }
    const ext = path.extname(filePath);
    const compressible = ['.html', '.js', '.css', '.svg', '.json'].includes(ext);
    const useGzip = compressible && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
    const raw = useGzip ? zlib.gzipSync(fs.readFileSync(filePath)) : null;
    const bytes = raw ? raw.length : fs.statSync(filePath).size;
    res.writeHead(200, {
      'Content-Type': MIME[ext] ?? 'application/octet-stream', 'Content-Length': bytes,
      'Cache-Control': /^assets\//.test(urlPath) ? 'public, max-age=600' : 'no-cache',
      ...(useGzip ? { 'Content-Encoding': 'gzip' } : {}),
    });
    if (raw) res.end(raw); else fs.createReadStream(filePath).pipe(res);
  } catch (err) { res.writeHead(500); res.end(String(err)); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const SITE_URL = `http://127.0.0.1:${server.address().port}/BBS/`;

fs.mkdirSync(OUT, { recursive: true });
const report = {
  startedAt: new Date().toISOString(),
  distDir: DIR,
  checks: [],
  screenshots: [],
  consoleErrorsByTest: {},
  pageErrorsByTest: {},
  dbRequests: [],
  notes: [
    'headless Chromium(서버) 로컬 정적 서버 검증 — 운영 DB·외부 네트워크 없음',
    '청크 실패는 Playwright route interception으로 모사(네트워크 abort 1회 / 삭제된 청크 404)',
  ],
};
const results = [];
function check(name, pass, detail) {
  results.push({ name, pass: !!pass, detail });
  process.stderr.write(`[${pass ? 'PASS' : 'FAIL'}] ${name}${detail ? ' — ' + String(detail).slice(0, 220) : ''}\n`);
}

function routeFor(name) {
  return new RegExp('/assets/' + name + '-[^/]+' + String.fromCharCode(92) + '.js(' + String.fromCharCode(92) + '?.*)?$');
}
const BOSS_CHUNK_RES = { chrono: /\/BossBattle-/, gearknight: /\/GearKnightBattle-/, void: /\/VoidBattle-/, mirror: /\/MirrorBattle-/ };
function bossCounts(jsRequests) {
  const out = { chrono: 0, gearknight: 0, void: 0, mirror: 0 };
  for (const p of jsRequests) {
    for (const [b, re] of Object.entries(BOSS_CHUNK_RES)) if (re.test(p)) out[b] += 1;
  }
  return out;
}
function countRequests(jsRequests, name) {
  return jsRequests.filter((p) => new RegExp('/assets/' + name + '-[^/]+\\.js').test(p)).length;
}

function pageInstrumentation() {
  const perf = window.__perf = { marks: {}, bossChunkFirstSeen: {}, bossChunkResourceStarts: {}, preloadObservations: [] };
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        const m = e.name.match(/\/assets\/(BossBattle|GearKnightBattle|VoidBattle|MirrorBattle)-/);
        if (m && perf.bossChunkResourceStarts[m[1]] == null) perf.bossChunkResourceStarts[m[1]] = Math.round(e.startTime);
      }
    }).observe({ type: 'resource', buffered: true });
  } catch { /* ignore */ }
  let marked = false;
  const scan = () => {
    if (!marked && document.body) {
      const btn = Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').includes('보스전 도전') && b.getClientRects().length);
      if (btn) { marked = true; perf.marks.titleInteractiveMs = Math.round(performance.now()); }
    }
    requestAnimationFrame(scan);
  };
  requestAnimationFrame(scan);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ headless: true });

async function newPage(testName, opts = {}) {
  const viewport = opts.viewport ?? { width: 1280, height: 800 };
  const context = await browser.newContext({ viewport, deviceScaleFactor: opts.deviceScaleFactor ?? 1, isMobile: !!opts.isMobile, hasTouch: !!opts.isMobile });
  const page = await context.newPage();
  report.consoleErrorsByTest[testName] = [];
  report.pageErrorsByTest[testName] = [];
  const state = { jsRequests: [], mp3Requests: [], consoleErrors: [], pageErrors: [] };
  page.on('console', (m) => { if (m.type() === 'error') { report.consoleErrorsByTest[testName].push(m.text()); state.consoleErrors.push(m.text()); } });
  page.on('pageerror', (e) => { report.pageErrorsByTest[testName].push(String(e)); state.pageErrors.push(String(e)); });
  page.on('request', (req) => {
    const u = req.url();
    const rel = u.replace(/^https?:\/\/[^/]+/, '');
    if (/\/assets\/[^/]+\.js(\?|$)/.test(u)) state.jsRequests.push(rel);
    if (/\.mp3(\?|$)/.test(u)) state.mp3Requests.push(rel);
    if (/\/rest\/v1\/|supabase\.co|mzuqlnajrxugutqdvnoi/.test(u)) report.dbRequests.push(`${testName}: ${req.method()} ${u}`);
  });
  await page.addInitScript(pageInstrumentation);
  if (opts.beforeGoto) await opts.beforeGoto(page, state);
  return { context, page, state };
}

async function shot(page, name) {
  const file = path.join(OUT, `${name}.png`);
  await page.screenshot({ path: file });
  report.screenshots.push({ name, file: path.relative(REPO_ROOT, file) });
}
async function waitTitle(page) {
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ state: 'visible', timeout: 30000 });
  await page.getByRole('button', { name: /보스전 도전/ }).first().waitFor({ state: 'visible', timeout: 30000 });
  await page.waitForFunction(() => window.__perf?.marks?.titleInteractiveMs != null, null, { timeout: 30000 });
}
async function openBoss(page, cardText) {
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await page.getByText('보스 선택').first().waitFor({ timeout: 15000 });
  const card = page.locator('button', { hasText: cardText }).first();
  await card.scrollIntoViewIfNeeded();
  await card.click();
  await page.getByRole('button', { name: /보스전 도전/ }).first().waitFor({ timeout: 15000 });
}
async function readPerf(page) {
  return page.evaluate(() => ({
    marks: { ...window.__perf.marks },
    bossChunkResourceStarts: { ...window.__perf.bossChunkResourceStarts },
    audioState: window.__clockTowerAudio?.state?.() ?? null,
    audioBgm: window.__clockTowerAudio?.bgm?.() ?? null,
  }));
}

let pageRef = null;
try {
  // ───────────── 1. 콜드 타이틀: 조작 가능 시점까지 보스 청크 0, 이후 선택 보스 1종만 사전 로딩 ─────────────
  {
    const { context, page, state } = await newPage('preload-flow');
    pageRef = page;
    await page.goto(SITE_URL, { waitUntil: 'domcontentloaded' });
    await waitTitle(page);
    const atInteractive = await readPerf(page);
    const reqsAtInteractive = state.jsRequests.slice();
    const coldBossChunks = bossCounts(reqsAtInteractive);
    check('cold-no-boss-chunk-at-interactive', Object.values(coldBossChunks).every((v) => v === 0) && Object.keys(atInteractive.bossChunkResourceStarts).length === 0,
      `jsRequests=${JSON.stringify(reqsAtInteractive)}`);
    const billsBefore = await page.evaluate(() => ({
      canvas: document.querySelectorAll('canvas').length,
      start: Array.from(document.querySelectorAll('button')).some((b) => (b.textContent || '').trim() === '전투 시작'),
      status: !!document.querySelector('[role="status"]'),
      h1Count: document.querySelectorAll('h1').length,
      mp3: performance.getEntriesByType('resource').filter((r) => /\.mp3/.test(r.name)).length,
    }));
    await sleep(1500);
    const afterPreload = await readPerf(page);
    const preloaded = bossCounts(state.jsRequests);
    const firstStart = Object.values(afterPreload.bossChunkResourceStarts)[0] ?? null;
    const delay = firstStart != null ? firstStart - afterPreload.marks.titleInteractiveMs : null;
    check('preload-after-interactive', preloaded.chrono === 1 && preloaded.gearknight === 0 && preloaded.void === 0 && preloaded.mirror === 0 && delay != null && delay >= 150,
      JSON.stringify({ preloaded, delayAfterInteractiveMs: delay, resourceStarts: afterPreload.bossChunkResourceStarts }));
    const billsAfter = await page.evaluate(() => ({
      canvas: document.querySelectorAll('canvas').length,
      start: Array.from(document.querySelectorAll('button')).some((b) => (b.textContent || '').trim() === '전투 시작'),
      status: !!document.querySelector('[role="status"]'),
      h1Count: document.querySelectorAll('h1').length,
      mp3: performance.getEntriesByType('resource').filter((r) => /\.mp3/.test(r.name)).length,
    }));
    check('preload-no-battle-mount', !billsBefore.start && !billsAfter.start && !billsAfter.status && billsBefore.canvas === billsAfter.canvas && billsBefore.h1Count === billsAfter.h1Count,
      JSON.stringify({ billsBefore, billsAfter }));
    check('preload-no-audio-or-mp3-before-gesture', afterPreload.audioState === 'none' && afterPreload.audioBgm === 'title' && billsAfter.mp3 === 0 && state.mp3Requests.length === 0,
      JSON.stringify({ audioState: afterPreload.audioState, audioBgm: afterPreload.audioBgm, mp3Entries: billsAfter.mp3, mp3Requests: state.mp3Requests }));
    await shot(page, '01-title-after-preload');
    check('preload-flow-no-errors-or-db', state.consoleErrors.length === 0 && state.pageErrors.length === 0 && report.dbRequests.filter((x) => x.startsWith('preload-flow:')).length === 0,
      JSON.stringify({ consoleErrors: state.consoleErrors, pageErrors: state.pageErrors }));
    await context.close();
  }

  // ───────────── 2. 기본 선택 크로노 진입: 사전 로딩 Promise 재사용(추가 요청 0) ─────────────
  {
    const { context, page, state } = await newPage('entry-reuse-chrono');
    await page.goto(SITE_URL, { waitUntil: 'domcontentloaded' });
    await waitTitle(page);
    await sleep(1500);
    const before = countRequests(state.jsRequests, 'BossBattle');
    const t0 = await page.evaluate(() => performance.now());
    await page.getByRole('button', { name: /보스전 도전/ }).first().click();
    await page.locator('h1', { hasText: '시계탑의 관리자 크로노' }).first().waitFor({ state: 'visible', timeout: 15000 });
    const entryMs = (await page.evaluate(() => performance.now())) - t0;
    await page.getByRole('button', { name: '전투 시작' }).first().waitFor({ state: 'visible', timeout: 15000 });
    const after = countRequests(state.jsRequests, 'BossBattle');
    const bc = bossCounts(state.jsRequests);
    check('entry-reuses-preload-promise-chrono', before === 1 && after === 1 && bc.gearknight === 0 && bc.void === 0 && bc.mirror === 0 && state.pageErrors.length === 0,
      JSON.stringify({ before, after, entryMs: Math.round(entryMs), bossCounts: bc }));
    await context.close();
  }

  // ───────────── 3. 보스 선택 → 그 보스만 사전 로딩 → 진입 시 중복 요청 0 ─────────────
  {
    const { context, page, state } = await newPage('select-preload');
    await page.goto(SITE_URL, { waitUntil: 'domcontentloaded' });
    await waitTitle(page);
    await sleep(1400); // 기본 크로노 사전 로딩 완료
    await openBoss(page, '미러');
    await sleep(1000);
    const afterSelect = bossCounts(state.jsRequests);
    const uiBeforeEntry = await page.evaluate(() => ({
      start: Array.from(document.querySelectorAll('button')).some((b) => (b.textContent || '').trim() === '전투 시작'),
      status: !!document.querySelector('[role="status"]'),
      canvas: document.querySelectorAll('canvas').length,
    }));
    check('select-mirror-preloads-only-mirror', afterSelect.mirror === 1 && afterSelect.chrono === 1 && afterSelect.void === 0 && afterSelect.gearknight === 0 && !uiBeforeEntry.start && !uiBeforeEntry.status && uiBeforeEntry.canvas === 1,
      JSON.stringify({ afterSelect, uiBeforeEntry }));
    await page.getByRole('button', { name: /보스전 도전/ }).first().click();
    await page.locator('h1', { hasText: '거울의 수호자 미러' }).first().waitFor({ state: 'visible', timeout: 15000 });
    await sleep(300);
    const afterEntry = bossCounts(state.jsRequests);
    check('entry-does-not-refetch-preloaded-chunk', afterEntry.mirror === 1 && state.jsRequests.filter((p) => /MirrorBattle/.test(p)).length === 1,
      JSON.stringify({ afterEntry, mirrorRequests: state.jsRequests.filter((p) => /MirrorBattle/.test(p)) }));
    await page.getByRole('button', { name: '전투 시작' }).first().click();
    await page.getByRole('button', { name: '전투 시작' }).first().waitFor({ state: 'detached', timeout: 5000 });
    const canvas = await page.evaluate(() => document.querySelectorAll('canvas').length === 1);
    check('select-preload-battle-works-and-clean', canvas && state.consoleErrors.length === 0 && state.pageErrors.length === 0,
      JSON.stringify({ canvas, consoleErrors: state.consoleErrors, pageErrors: state.pageErrors }));
    await context.close();
  }

  // ───────────── 4. 4보스 각각 선택: 선택 보스 1종만 사전 로딩 ─────────────
  {
    const bosses = [
      { card: '크로노', key: 'chrono', chunk: 'BossBattle', heading: '시계탑의 관리자 크로노' },
      { card: '기어 나이트', key: 'gearknight', chunk: 'GearKnightBattle', heading: '기계 탑의 수호자 기어 나이트' },
      { card: '보이드', key: 'void', chunk: 'VoidBattle', heading: '공허의 지배자 보이드' },
      { card: '미러', key: 'mirror', chunk: 'MirrorBattle', heading: '거울의 수호자 미러' },
    ];
    const rows = [];
    for (const b of bosses) {
      const { context, page, state } = await newPage(`all-bosses-${b.key}`);
      await page.goto(SITE_URL, { waitUntil: 'domcontentloaded' });
      await waitTitle(page);
      await sleep(1400); // 기본 크로노 사전 로딩 완료
      await openBoss(page, b.card);
      await sleep(900);
      const beforeEntry = bossCounts(state.jsRequests);
      const expectedBefore = { chrono: 1, gearknight: 0, void: 0, mirror: 0, [b.key]: 1 };
      const otherKeys = ['chrono', 'gearknight', 'void', 'mirror'].filter((k) => k !== b.key && k !== 'chrono');
      const onlySelected = otherKeys.every((k) => beforeEntry[k] === 0) && beforeEntry[b.key] === 1 && beforeEntry.chrono === 1;
      await page.getByRole('button', { name: /보스전 도전/ }).first().click();
      await page.locator('h1', { hasText: b.heading }).first().waitFor({ state: 'visible', timeout: 15000 });
      await sleep(250);
      const afterEntry = bossCounts(state.jsRequests);
      const noExtra = afterEntry[b.key] === 1;
      rows.push({ boss: b.key, beforeEntry, expectedBefore, afterEntry, onlySelected, noExtra });
      check(`boss-select-preload-isolation-${b.key}`, onlySelected && noExtra && state.pageErrors.length === 0, JSON.stringify(rows[rows.length - 1]));
      await context.close();
    }
    report.bossPreload = rows;
  }

  // ───────────── 5. 빠른 연속 보스 변경: 디바운스로 중간 보스 청크 요청 0 ─────────────
  {
    const { context, page, state } = await newPage('rapid-switch');
    await page.goto(SITE_URL, { waitUntil: 'domcontentloaded' });
    await waitTitle(page);
    await sleep(1400);
    const beforeRapid = bossCounts(state.jsRequests);
    const selections = await page.evaluate(async (names) => {
      const sleepLocal = (ms) => new Promise((r) => setTimeout(r, ms));
      const waitFor = async (pred, timeout = 8000) => { const t0 = performance.now(); while (performance.now() - t0 < timeout) { const v = pred(); if (v) return v; await sleepLocal(4); } return null; };
      const log = [];
      for (const name of names) {
        const openBtn = await waitFor(() => Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').includes('보스 변경') && b.getClientRects().length));
        openBtn.click();
        const card = await waitFor(() => Array.from(document.querySelectorAll('button')).find((b) => { const h2 = b.querySelector('h2'); return h2 && (h2.textContent || '').includes(name) && b.getClientRects().length; }));
        const t = performance.now();
        card.click();
        log.push({ name, t: Math.round(t) });
        await waitFor(() => Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').includes('보스전 도전') && b.getClientRects().length));
        await sleepLocal(30);
      }
      return log;
    }, ['미러', '보이드', '기어 나이트', '미러']);
    await sleep(900);
    const afterRapid = bossCounts(state.jsRequests);
    const intervals = [];
    for (let i = 1; i < selections.length; i += 1) intervals.push(selections[i].t - selections[i - 1].t);
    check('rapid-switch-debounce-only-final-boss', afterRapid.mirror === 1 && afterRapid.void === 0 && afterRapid.gearknight === 0 && afterRapid.chrono === beforeRapid.chrono,
      JSON.stringify({ beforeRapid, afterRapid, intervals }));
    await page.getByRole('button', { name: /보스전 도전/ }).first().click();
    await page.locator('h1', { hasText: '거울의 수호자 미러' }).first().waitFor({ state: 'visible', timeout: 15000 });
    const afterEntry = bossCounts(state.jsRequests);
    check('rapid-switch-entry-uses-preloaded', afterEntry.mirror === 1 && state.pageErrors.length === 0, JSON.stringify({ afterEntry }));
    await context.close();
  }

  // ───────────── 6. 사전 로딩 전 즉시 진입(기본 크로노): 사전 로딩과 진입이 겹쳐도 요청 1회 ─────────────
  {
    const { context, page, state } = await newPage('immediate-entry');
    await page.goto(SITE_URL, { waitUntil: 'domcontentloaded' });
    await waitTitle(page);
    await page.getByRole('button', { name: /보스전 도전/ }).first().click(); // 사전 로딩 타이머(200ms) 전
    await page.locator('h1', { hasText: '시계탑의 관리자 크로노' }).first().waitFor({ state: 'visible', timeout: 15000 });
    await sleep(600); // 혹시 남은 사전 로딩 타이머가 뒤늦게 요청하지 않는지 확인
    const bc = bossCounts(state.jsRequests);
    check('immediate-entry-no-duplicate-request', bc.chrono === 1 && bc.gearknight === 0 && bc.void === 0 && bc.mirror === 0 && state.consoleErrors.length === 0 && state.pageErrors.length === 0,
      JSON.stringify({ bossCounts: bc, jsRequests: state.jsRequests }));
    await context.close();
  }

  // ───────────── 7. 같은 틱 연속 2회 클릭: 이중 시작 없음 ─────────────
  {
    const { context, page, state } = await newPage('double-click');
    await page.goto(SITE_URL, { waitUntil: 'domcontentloaded' });
    await waitTitle(page);
    await sleep(1400);
    await openBoss(page, '미러');
    await sleep(900);
    const clickInfo = await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').includes('보스전 도전'));
      btn.click(); btn.click();
      return { found: !!btn };
    });
    await page.locator('h1', { hasText: '거울의 수호자 미러' }).first().waitFor({ state: 'visible', timeout: 15000 });
    await sleep(500);
    const st = await page.evaluate(() => ({
      headingCount: Array.from(document.querySelectorAll('h1')).filter((h) => (h.textContent || '').includes('거울의 수호자 미러')).length,
      startButtons: Array.from(document.querySelectorAll('button')).filter((b) => ['전투 시작', '연습 시작'].includes((b.textContent || '').trim())).length,
      status: !!document.querySelector('[role="status"]'),
      alert: !!document.querySelector('[role="alert"]'),
    }));
    check('double-click-single-start', clickInfo.found && countRequests(state.jsRequests, 'MirrorBattle') === 1 && st.headingCount === 1 && st.startButtons === 1 && !st.status && !st.alert,
      JSON.stringify({ mirrorReqs: countRequests(state.jsRequests, 'MirrorBattle'), st }));
    await context.close();
  }

  // ───────────── 8. 사전 로딩 실패(abort 1회): 타이틀에서 조용히 실패 → 진입 시 ?retry=1 자동 복구 ─────────────
  {
    let attempts = 0;
    const { context, page, state } = await newPage('preload-abort', {
      beforeGoto: async (pg) => {
        await pg.route(routeFor('MirrorBattle'), async (route) => {
          attempts += 1;
          if (attempts === 1) await route.abort('failed');
          else await route.continue();
        });
      },
    });
    await page.goto(SITE_URL, { waitUntil: 'domcontentloaded' });
    await waitTitle(page);
    await sleep(1400);
    await openBoss(page, '미러');
    await sleep(900); // 사전 로딩이 첫 요청을 abort로 실패
    const onTitle = await page.evaluate(() => ({
      alert: !!document.querySelector('[role="alert"]'),
      titleOk: Array.from(document.querySelectorAll('button')).some((b) => (b.textContent || '').includes('보스전 도전')),
      loading: !!document.querySelector('[role="status"]'),
    }));
    const attemptsAfterPreloadFail = attempts;
    check('preload-failure-silent-on-title', attemptsAfterPreloadFail === 1 && !onTitle.alert && onTitle.titleOk && !onTitle.loading && state.pageErrors.length === 0,
      JSON.stringify({ attemptsAfterPreloadFail, onTitle, pageErrors: state.pageErrors }));
    await page.getByRole('button', { name: /보스전 도전/ }).first().click();
    await page.locator('h1', { hasText: '거울의 수호자 미러' }).first().waitFor({ state: 'visible', timeout: 15000 });
    const recovered = await page.evaluate(() => ({
      alert: !!document.querySelector('[role="alert"]'),
      heading: Array.from(document.querySelectorAll('h1')).some((h) => (h.textContent || '').includes('거울의 수호자 미러')),
    }));
    const retryUrls = state.jsRequests.filter((p) => /MirrorBattle/.test(p));
    check('preload-failure-entry-auto-recovers-with-retry-query', recovered.heading && !recovered.alert && attempts === 2 && retryUrls.some((u) => /retry=1/.test(u)) && state.pageErrors.length === 0,
      JSON.stringify({ attempts, retryUrls, recovered, consoleErrors: state.consoleErrors.length, pageErrors: state.pageErrors }));
    await context.close();
  }

  // ───────────── 9. 삭제된 청크 404: 에러 화면 → 타이틀 복귀(선택 유지) → 2회째 새로고침 안내 → 새로고침 후 정상 진입 ─────────────
  {
    let block404 = true;
    let attempts = 0;
    const { context, page, state } = await newPage('stale-404', {
      beforeGoto: async (pg) => {
        await pg.route(routeFor('MirrorBattle'), async (route) => {
          attempts += 1;
          if (block404) await route.fulfill({ status: 404, contentType: 'text/plain', body: 'stale chunk' });
          else await route.continue();
        });
      },
    });
    await page.goto(SITE_URL, { waitUntil: 'domcontentloaded' });
    await waitTitle(page);
    await sleep(1400);
    await openBoss(page, '미러');
    await page.getByRole('button', { name: /어려움/ }).first().click();
    const diffBefore = await page.evaluate(() => {
      const b = Array.from(document.querySelectorAll('button')).find((x) => (x.textContent || '').includes('어려움'));
      return b ? b.className.includes('border-amber-400') : false;
    });
    await sleep(900); // 사전 로딩 404
    const titleAfterPreload404 = await page.evaluate(() => ({ alert: !!document.querySelector('[role="alert"]'), titleOk: Array.from(document.querySelectorAll('button')).some((b) => (b.textContent || '').includes('보스전 도전')) }));
    check('stale-404-preload-fails-silently', attempts === 1 && !titleAfterPreload404.alert && titleAfterPreload404.titleOk, JSON.stringify({ attempts, titleAfterPreload404 }));
    await page.getByRole('button', { name: /보스전 도전/ }).first().click();
    await page.getByRole('alert').waitFor({ state: 'visible', timeout: 15000 });
    const attemptsAtFirstAlert = attempts;
    const firstError = await page.evaluate(() => {
      const el = document.querySelector('[role="alert"]');
      const text = el?.textContent ?? '';
      return {
        text: text.slice(0, 160),
        reloadHint: text.includes('여러 번 실패했다면') && text.includes('페이지를 새로고침'),
        hasRetry: Array.from(document.querySelectorAll('button')).some((b) => (b.textContent || '').trim() === '다시 시도'),
        hasTitleReturn: Array.from(document.querySelectorAll('button')).some((b) => (b.textContent || '').trim() === '타이틀로 돌아가기'),
        hasReload: Array.from(document.querySelectorAll('button')).some((b) => (b.textContent || '').trim() === '페이지 새로고침'),
        white: (document.body.innerText || '').trim().length === 0,
      };
    });
    await shot(page, '02-error-404-after-preload');
    check('stale-404-shows-error-screen-not-white', !firstError.white && firstError.text.includes('불러오지 못했습니다') && firstError.hasRetry && firstError.hasTitleReturn && firstError.hasReload && !firstError.reloadHint,
      JSON.stringify({ attemptsAtFirstAlert, firstError }));
    await page.getByRole('button', { name: '타이틀로 돌아가기' }).click();
    await page.getByRole('button', { name: /보스전 도전/ }).first().waitFor({ state: 'visible', timeout: 15000 });
    await sleep(200);
    const preserved = await page.evaluate(() => {
      const text = document.body.innerText || '';
      const b = Array.from(document.querySelectorAll('button')).find((x) => (x.textContent || '').includes('어려움'));
      return { hasMirrorTitle: text.includes('거울의 수호자') && text.includes('미러'), diffSelected: b ? b.className.includes('border-amber-400') : false };
    });
    check('error-title-return-preserves-boss-and-difficulty', diffBefore && preserved.hasMirrorTitle && preserved.diffSelected, JSON.stringify({ diffBefore, preserved }));
    await page.getByRole('button', { name: /보스전 도전/ }).first().click();
    await page.getByRole('alert').waitFor({ state: 'visible', timeout: 15000 });
    const attemptsAtSecondAlert = attempts;
    const secondError = await page.evaluate(() => {
      const text = document.querySelector('[role="alert"]')?.textContent ?? '';
      return { reloadHint: text.includes('여러 번 실패했다면') && text.includes('페이지를 새로고침'), hasReload: Array.from(document.querySelectorAll('button')).some((b) => (b.textContent || '').trim() === '페이지 새로고침') };
    });
    check('second-failure-shows-reload-guidance', secondError.reloadHint && secondError.hasReload, JSON.stringify({ attemptsAtSecondAlert, secondError }));
    block404 = false;
    await page.getByRole('button', { name: '페이지 새로고침' }).click();
    await page.waitForLoadState('domcontentloaded', { timeout: 30000 });
    await waitTitle(page);
    await sleep(100);
    await openBoss(page, '미러');
    await sleep(1000); // 새로고침 후 미러 사전 로딩 성공
    const attemptsBeforeClick = attempts;
    await page.getByRole('button', { name: /보스전 도전/ }).first().click();
    await page.locator('h1', { hasText: '거울의 수호자 미러' }).first().waitFor({ state: 'visible', timeout: 15000 });
    const afterReload = await page.evaluate(() => ({
      alert: !!document.querySelector('[role="alert"]'),
      heading: Array.from(document.querySelectorAll('h1')).some((h) => (h.textContent || '').includes('거울의 수호자 미러')),
    }));
    check('page-reload-recovers-from-stale-chunk', afterReload.heading && !afterReload.alert && attempts === attemptsBeforeClick && state.pageErrors.length === 0,
      JSON.stringify({ attempts, attemptsBeforeClick, afterReload, pageErrors: state.pageErrors }));
    await shot(page, '03-after-reload-recovered');
    await context.close();
  }

  // ───────────── 10. playtest 직접 진입(?playtest=…) — 타이틀 없이 해당 보스 청크만 ─────────────
  {
    const cases = [
      { query: '?playtest=8', heading: '기계 탑의 수호자 기어 나이트', own: 'GearKnightBattle' },
      { query: '?playtest=mirror-rampage', heading: '거울의 수호자 미러', own: 'MirrorBattle' },
    ];
    for (const c of cases) {
      const { context, page, state } = await newPage(`playtest-${c.query}`);
      await page.goto(`${SITE_URL}${c.query}`, { waitUntil: 'domcontentloaded' });
      await page.locator('h1', { hasText: c.heading }).first().waitFor({ state: 'visible', timeout: 15000 });
      await sleep(600);
      const bc = bossCounts(state.jsRequests);
      const ownCount = countRequests(state.jsRequests, c.own);
      const ownKey = c.own === 'GearKnightBattle' ? 'gearknight' : 'mirror';
      const canvas = await page.evaluate(() => document.querySelectorAll('canvas').length >= 1);
      const otherBossesZero = Object.entries(bc).filter(([k]) => k !== ownKey).every(([, v]) => v === 0);
      check(`playtest-direct-launch-${c.query}`, canvas && ownCount === 1 && otherBossesZero && state.consoleErrors.length === 0 && state.pageErrors.length === 0,
        JSON.stringify({ bc, ownCount }));
      await context.close();
    }
  }

  // ───────────── 11. 모바일 뷰포트에서 사전 로딩 동작 ─────────────
  {
    const { context, page, state } = await newPage('mobile-preload', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true });
    await page.goto(SITE_URL, { waitUntil: 'domcontentloaded' });
    await waitTitle(page);
    const atInteractive = bossCounts(state.jsRequests);
    await sleep(1800);
    const after = bossCounts(state.jsRequests);
    check('mobile-preload-selected-boss-only', Object.values(atInteractive).every((v) => v === 0) && after.chrono === 1 && after.gearknight === 0 && after.void === 0 && after.mirror === 0 && state.pageErrors.length === 0,
      JSON.stringify({ atInteractive, after }));
    await context.close();
  }
} catch (err) {
  report.fatalError = String(err && err.stack ? err.stack : err);
  process.stderr.write(`FATAL: ${report.fatalError}\n`);
  if (pageRef) await shot(pageRef, '99-fatal').catch(() => {});
} finally {
  await browser.close();
  server.close();
  report.finishedAt = new Date().toISOString();
  report.checks = results;
  report.passed = results.filter((r) => r.pass).length;
  report.failed = results.filter((r) => !r.pass).length;
  fs.writeFileSync(path.join(OUT, 'result.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify({ passed: report.passed, failed: report.failed, checks: results, fatalError: report.fatalError ?? null, dbRequests: report.dbRequests, consoleErrors: report.consoleErrorsByTest, pageErrors: report.pageErrorsByTest }, null, 2));
}
