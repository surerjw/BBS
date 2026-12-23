/**
 * CMD-20261224-003 P2 — 코드 스플리팅 안전장치 Playwright 검증.
 *
 * 실행: node scripts/perfOpt622ValidationQa.mjs
 * 대상: env-less `vite build` 결과(dist)를 로컬 정적 서버(/BBS/, GitHub Pages와 같은 gzip·캐시 헤더)로 서빙
 * 출력: docs/data/perf-opt-622/validation/result.json + 스크린숏
 *
 * 검증 항목
 * 1. loading-state      — 청크 지연 중 로딩 화면 표시(타이틀 즉시 로드 유지), 로딩 중 전투 UI·캔버스·공격 입력 없음
 * 2. loading-cancel-switch — 로딩 중 취소 → 다른 보스로 전환 → 늦게 도착한 이전 전투 청크가 전투를 시작하지 않음
 * 3. double-click       — '보스전 도전' 연속 2회 클릭에도 청크 요청 1회·전투 화면 1개(이중 시작 없음)
 * 4. chunk-failure-retry — 첫 청크 요청 실패(네트워크) → 에러 화면(흰 화면 아님) → '다시 시도' → 재요청 성공 → 전투 진입
 * 5. stale-chunk-404    — 삭제된 청크 404(오래된 HTML) → 에러 화면 + 타이틀 복귀(선택 정보 유지) + 2회 실패 시 새로고침 안내 → 페이지 새로고침 후 정상 진입
 * 6. all-bosses-chunks  — 보스 4종 각각 첫 진입 시 해당 보스 청크만 요청(다른 보스 청크 0), 콜드 타이틀에는 보스 청크 0, 콘솔/페이지 오류 0, DB 요청 0
 * 7. battle-clock-start — 로딩 완료 후 '전투 시작'을 누르기 전에는 전투가 시작되지 않고, 누른 뒤에만 시작됨(기존 흐름 유지)
 */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const DIR = path.resolve(REPO_ROOT, process.env.QA_DIST ?? 'dist');
const OUT = path.resolve(REPO_ROOT, 'docs', 'data', 'perf-opt-622', 'validation');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.json': 'application/json',
};

let serverHits = [];
const server = http.createServer((req, res) => {
  try {
    let urlPath = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    if (urlPath.startsWith('/BBS/')) urlPath = urlPath.slice('/BBS/'.length);
    else if (urlPath === '/BBS') urlPath = '';
    if (urlPath === '' || urlPath === '/') urlPath = 'index.html';
    const filePath = path.normalize(path.join(DIR, urlPath));
    if (!filePath.startsWith(DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      serverHits.push({ path: `/${urlPath}`, status: 404 });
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
    serverHits.push({ path: `/${urlPath}`, status: 200, bytes });
    res.writeHead(200, {
      'Content-Type': MIME[ext] ?? 'application/octet-stream',
      'Content-Length': bytes,
      'Cache-Control': /^assets\//.test(urlPath) ? 'public, max-age=600' : 'no-cache',
      ...(useGzip ? { 'Content-Encoding': 'gzip' } : {}),
    });
    if (raw) res.end(raw);
    else fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    res.writeHead(500);
    res.end(String(err));
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const PORT = server.address().port;
const SITE_URL = `http://127.0.0.1:${PORT}/BBS/`;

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
  process.stderr.write(`[${pass ? 'PASS' : 'FAIL'}] ${name}${detail ? ' — ' + detail : ''}\n`);
}

const browser = await chromium.launch({ headless: true });

// 보스 청크 URL(+재시도 캐시 회피 쿼리)과 일치하는 라우트 패턴
function routeFor(name) {
  return new RegExp('/assets/' + name + '-[^/]+' + String.fromCharCode(92) + '.js(' + String.fromCharCode(92) + '?.*)?$');
}

async function newPage(testName, viewport = { width: 1280, height: 800 }) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await context.newPage();
  report.consoleErrorsByTest[testName] = [];
  report.pageErrorsByTest[testName] = [];
  page.on('console', (m) => { if (m.type() === 'error') report.consoleErrorsByTest[testName].push(m.text()); });
  page.on('pageerror', (e) => report.pageErrorsByTest[testName].push(String(e)));
  page.on('request', (req) => {
    if (/\/rest\/v1\/|supabase\.co|mzuqlnajrxugutqdvnoi/.test(req.url())) {
      report.dbRequests.push(`${testName}: ${req.method()} ${req.url()}`);
    }
  });
  return { context, page };
}

async function shot(page, name) {
  const file = path.join(OUT, `${name}.png`);
  await page.screenshot({ path: file });
  report.screenshots.push({ name, file: path.relative(REPO_ROOT, file) });
}

async function waitTitle(page) {
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ state: 'visible', timeout: 30000 });
  await page.getByRole('button', { name: /보스전 도전/ }).first().waitFor({ state: 'visible', timeout: 30000 });
}

async function openBoss(page, cardText) {
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await page.getByText('보스 선택').first().waitFor({ timeout: 15000 });
  const card = page.locator('button', { hasText: cardText }).first();
  await card.scrollIntoViewIfNeeded();
  await card.click();
  await page.getByRole('button', { name: /보스전 도전/ }).first().waitFor({ timeout: 15000 });
}

async function leaveToTitleDom(page) {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    const state = await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      const titleBtn = buttons.find((x) => (x.textContent || '').includes('보스전 도전') && x.getClientRects().length > 0);
      if (titleBtn) return 'title';
      const exit = buttons.find((x) => ['타이틀로', '기록 없이 나가기', '기록 없이 타이틀로'].includes((x.textContent || '').trim()));
      if (exit) { exit.click(); return 'clicked'; }
      return 'none';
    });
    if (state === 'title') return true;
    await page.waitForTimeout(150);
  }
  return false;
}

let ctxRef = null;
let pageRef = null;

try {
  // ─────────────────────── 1. loading-state ───────────────────────
  {
    const { context, page } = await newPage('loading-state');
    ctxRef = context; pageRef = page;
    let chunkHits = {};
    page.on('request', (req) => {
      const m = req.url().match(/\/assets\/([^/]+\.js)/);
      if (m) chunkHits[m[1]] = (chunkHits[m[1]] ?? 0) + 1;
    });
    // MirrorBattle 청크만 1.2초 지연시켜 로딩 화면을 관찰한다.
    await page.route(routeFor('MirrorBattle'), async (route) => {
      await new Promise((r) => setTimeout(r, 1200));
      await route.continue();
    });
    serverHits = [];
    await page.goto(SITE_URL, { waitUntil: 'domcontentloaded' });
    await waitTitle(page);
    const coldChunks = Object.keys(chunkHits).filter((k) => !/^index-/.test(k));
    check('cold-title-no-boss-chunk', coldChunks.length === 0, `cold chunk requests (index 제외): ${JSON.stringify(coldChunks)} / all: ${JSON.stringify(chunkHits)}`);

    await openBoss(page, '미러');
    await page.getByRole('button', { name: /보스전 도전/ }).first().click();
    // 로딩 화면이 즉시 표시되고 전투 UI가 아직 없어야 한다.
    await page.getByRole('status').waitFor({ state: 'visible', timeout: 3000 });
    const loadingState = await page.evaluate(() => ({
      text: document.querySelector('[role="status"]')?.textContent ?? '',
      canvasCount: document.querySelectorAll('canvas').length,
      hasStartButton: Array.from(document.querySelectorAll('button')).some((b) => (b.textContent || '').trim() === '전투 시작'),
      hasBossHeading: !!document.querySelector('h1') && Array.from(document.querySelectorAll('h1')).some((h) => (h.textContent || '').includes('거울의 수호자 미러')),
    }));
    await shot(page, '01-loading-mirror');
    check('loading-screen-visible', loadingState.text.includes('미러') && loadingState.text.includes('전투 준비 중'), JSON.stringify(loadingState));
    check('loading-no-battle-ui-or-canvas', loadingState.canvasCount === 0 && !loadingState.hasStartButton && !loadingState.hasBossHeading, JSON.stringify(loadingState));

    // 청크 도착 후 전투 인트로 표시
    await page.locator('h1', { hasText: '거울의 수호자 미러' }).first().waitFor({ state: 'visible', timeout: 15000 });
    const afterLoad = await page.evaluate(() => ({
      loadingGone: !document.querySelector('[role="status"]'),
      canvasCount: document.querySelectorAll('canvas').length,
      h1Count: Array.from(document.querySelectorAll('h1')).filter((h) => (h.textContent || '').includes('거울의 수호자 미러')).length,
    }));
    check('battle-mounted-after-chunk', afterLoad.loadingGone && afterLoad.canvasCount === 1 && afterLoad.h1Count === 1, JSON.stringify(afterLoad));
    const mirrorChunkReqs = Object.entries(chunkHits).filter(([k]) => /MirrorBattle/.test(k)).reduce((s, [, v]) => s + v, 0);
    const otherBossChunkReqs = Object.entries(chunkHits).filter(([k]) => /(BossBattle|GearKnightBattle|VoidBattle)/.test(k)).reduce((s, [, v]) => s + v, 0);
    check('only-needed-chunks-requested', mirrorChunkReqs === 1 && otherBossChunkReqs === 0, JSON.stringify(chunkHits));

    // 7. 전투 시작 전에는 전투가 시작되지 않음 (인트로 상태 유지)
    await page.waitForTimeout(1200);
    const beforeStart = await page.evaluate(() => ({
      hasStart: Array.from(document.querySelectorAll('button')).some((b) => (b.textContent || '').trim() === '전투 시작'),
      hasOverlayIntro: (document.body.innerText || '').includes('반격'),
    }));
    await page.getByRole('button', { name: '전투 시작' }).first().click();
    await page.getByRole('button', { name: '전투 시작' }).first().waitFor({ state: 'detached', timeout: 5000 });
    const afterStart = await page.evaluate(() => ({
      hasStart: Array.from(document.querySelectorAll('button')).some((b) => (b.textContent || '').trim() === '전투 시작'),
      hasCanvas: document.querySelectorAll('canvas').length,
    }));
    check('battle-waits-for-start-button', beforeStart.hasStart && !afterStart.hasStart && afterStart.hasCanvas === 1, JSON.stringify({ beforeStart, afterStart }));
    await context.close();
  }

  // ─────────────────────── 2. loading-cancel-switch ───────────────────────
  {
    const { context, page } = await newPage('loading-cancel-switch');
    ctxRef = context; pageRef = page;
    let releaseMirror = null;
    let mirrorReqCount = 0;
    const mirrorHeld = new Promise((resolve) => { releaseMirror = resolve; });
    await page.route(routeFor('MirrorBattle'), async (route) => {
      mirrorReqCount += 1;
      await mirrorHeld;
      await route.continue();
    });
    await page.goto(SITE_URL, { waitUntil: 'domcontentloaded' });
    await waitTitle(page);
    await openBoss(page, '미러');
    await page.getByRole('button', { name: /보스전 도전/ }).first().click();
    await page.getByRole('status').waitFor({ state: 'visible', timeout: 3000 });
    // 로딩 중 취소 → 타이틀(선택 정보 유지: 미러)
    await page.getByRole('button', { name: '취소하고 타이틀로' }).click();
    await waitTitle(page);
    const titleAfterCancel = await page.evaluate(() => document.body.innerText);
    const preservedMirror = titleAfterCancel.includes('거울의 수호자') && titleAfterCancel.includes('미러');
    check('cancel-returns-to-title-keeps-selection', preservedMirror, preservedMirror ? '타이틀에 미러 선택 유지' : titleAfterCancel.slice(0, 200));

    // 다른 보스(크로노)로 전환해 정상 진입
    await openBoss(page, '크로노');
    await page.getByRole('button', { name: /보스전 도전/ }).first().click();
    await page.locator('h1', { hasText: '시계탑의 관리자 크로노' }).first().waitFor({ state: 'visible', timeout: 15000 });
    // 이제 늦게 도착한 미러 청크를 풀어 준다.
    releaseMirror();
    await page.waitForTimeout(800);
    const afterLateChunk = await page.evaluate(() => ({
      headingTexts: Array.from(document.querySelectorAll('h1')).map((h) => (h.textContent || '').trim()),
      mirrorStartVisible: Array.from(document.querySelectorAll('button')).some((b) => (b.textContent || '').trim() === '전투 시작') &&
        (document.body.innerText || '').includes('거울의 수호자'),
    }));
    const stillChrono = afterLateChunk.headingTexts.some((t) => t.includes('시계탑의 관리자 크로노')) &&
      !afterLateChunk.headingTexts.some((t) => t.includes('거울의 수호자 미러'));
    check('late-previous-chunk-does-not-start-battle', stillChrono && mirrorReqCount === 1, JSON.stringify({ afterLateChunk, mirrorReqCount }));
    await context.close();
  }

  // ─────────────────────── 3. double-click ───────────────────────
  {
    const { context, page } = await newPage('double-click');
    ctxRef = context; pageRef = page;
    let gearChunkReqs = 0;
    page.on('request', (req) => { if (/\/assets\/GearKnightBattle-[^/]+\.js/.test(req.url())) gearChunkReqs += 1; });
    await page.route(routeFor('GearKnightBattle'), async (route) => {
      await new Promise((r) => setTimeout(r, 400));
      await route.continue();
    });
    await page.goto(SITE_URL, { waitUntil: 'domcontentloaded' });
    await waitTitle(page);
    await openBoss(page, '기어 나이트');
    // 한 틱 안에 연속 2회 클릭
    const clickInfo = await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').includes('보스전 도전'));
      btn.click();
      btn.click();
      return { found: !!btn };
    });
    await page.locator('h1', { hasText: '기계 탑의 수호자 기어 나이트' }).first().waitFor({ state: 'visible', timeout: 15000 });
    await page.waitForTimeout(500);
    const state = await page.evaluate(() => ({
      gearHeadingCount: Array.from(document.querySelectorAll('h1')).filter((h) => (h.textContent || '').includes('기계 탑의 수호자 기어 나이트')).length,
      startButtons: Array.from(document.querySelectorAll('button')).filter((b) => ['전투 시작', '연습 시작'].includes((b.textContent || '').trim())).length,
      statusVisible: !!document.querySelector('[role="status"]'),
      alertVisible: !!document.querySelector('[role="alert"]'),
    }));
    check('double-click-single-start', clickInfo.found && gearChunkReqs === 1 && state.gearHeadingCount === 1 && state.startButtons === 1 && !state.statusVisible && !state.alertVisible, JSON.stringify({ gearChunkReqs, state }));
    await context.close();
  }

  // ─────────────────────── 4. chunk-failure-retry (네트워크 실패 1회) ───────────────────────
  {
    const { context, page } = await newPage('chunk-failure-retry');
    ctxRef = context; pageRef = page;
    let mirrorAttempts = 0;
    await page.route(routeFor('MirrorBattle'), async (route) => {
      mirrorAttempts += 1;
      if (mirrorAttempts === 1) await route.abort('failed');
      else await route.continue();
    });
    await page.goto(SITE_URL, { waitUntil: 'domcontentloaded' });
    await waitTitle(page);
    await openBoss(page, '미러');
    await page.getByRole('button', { name: /보스전 도전/ }).first().click();
    await page.getByRole('alert').waitFor({ state: 'visible', timeout: 10000 });
    const errState = await page.evaluate(() => ({
      text: document.querySelector('[role="alert"]')?.textContent ?? '',
      whiteBackground: (document.body.innerText || '').trim().length === 0,
      hasRetry: Array.from(document.querySelectorAll('button')).some((b) => (b.textContent || '').trim() === '다시 시도'),
      hasTitleReturn: Array.from(document.querySelectorAll('button')).some((b) => (b.textContent || '').trim() === '타이틀로 돌아가기'),
      hasReload: Array.from(document.querySelectorAll('button')).some((b) => (b.textContent || '').trim() === '페이지 새로고침'),
    }));
    await shot(page, '02-error-network');
    check('failure-shows-error-screen-not-white', !errState.whiteBackground && errState.text.includes('불러오지 못했습니다') && errState.hasRetry && errState.hasTitleReturn && errState.hasReload, JSON.stringify({ text: errState.text.slice(0, 120), ...errState }));
    await page.getByRole('button', { name: '다시 시도' }).click();
    // 재시도가 실제로 청크를 다시 요청하는지
    await page.locator('h1', { hasText: '거울의 수호자 미러' }).first().waitFor({ state: 'visible', timeout: 15000 });
    const recovered = await page.evaluate(() => ({
      alertGone: !document.querySelector('[role="alert"]'),
      heading: Array.from(document.querySelectorAll('h1')).some((h) => (h.textContent || '').includes('거울의 수호자 미러')),
      canvas: document.querySelectorAll('canvas').length,
    }));
    await shot(page, '03-retry-success');
    check('retry-refetches-and-starts-battle', recovered.alertGone && recovered.heading && recovered.canvas === 1 && mirrorAttempts === 2, JSON.stringify({ mirrorAttempts, recovered }));
    await context.close();
  }

  // ─────────────────────── 5. stale-chunk-404 → 타이틀 복귀(선택 유지) → 2회 실패 안내 → 새로고침 ───────────────────────
  {
    const { context, page } = await newPage('stale-chunk-404');
    ctxRef = context; pageRef = page;
    let block404 = true;
    let mirror404Count = 0;
    await page.route(routeFor('MirrorBattle'), async (route) => {
      if (block404) {
        mirror404Count += 1;
        await route.fulfill({ status: 404, contentType: 'text/plain', body: 'stale chunk' });
      } else {
        await route.continue();
      }
    });
    await page.goto(SITE_URL, { waitUntil: 'domcontentloaded' });
    await waitTitle(page);
    await openBoss(page, '미러');
    // 난이도 '어려움' 선택(선택 정보 보존 확인용)
    await page.getByRole('button', { name: /어려움/ }).first().click();
    const diffSelectedBefore = await page.evaluate(() => {
      const b = Array.from(document.querySelectorAll('button')).find((x) => (x.textContent || '').includes('어려움'));
      return b ? b.className.includes('border-amber-400') : false;
    });
    await page.getByRole('button', { name: /보스전 도전/ }).first().click();
    await page.getByRole('alert').waitFor({ state: 'visible', timeout: 10000 });
    const firstError = await page.evaluate(() => ({
      text: document.querySelector('[role="alert"]')?.textContent ?? '',
      reloadHint: (document.querySelector('[role="alert"]')?.textContent ?? '').includes('페이지를 새로고침'),
    }));
    await shot(page, '04-error-404');
    // 1차 실패 → 타이틀로 복귀 → 선택 정보 유지
    await page.getByRole('button', { name: '타이틀로 돌아가기' }).click();
    await waitTitle(page);
    const preserved = await page.evaluate(() => {
      const text = document.body.innerText || '';
      const b = Array.from(document.querySelectorAll('button')).find((x) => (x.textContent || '').includes('어려움'));
      return {
        hasMirrorTitle: text.includes('거울의 수호자') && text.includes('미러'),
        diffSelected: b ? b.className.includes('border-amber-400') : false,
      };
    });
    check('error-title-return-preserves-boss-and-difficulty', preserved.hasMirrorTitle && diffSelectedBefore && preserved.diffSelected, JSON.stringify({ diffSelectedBefore, preserved }));

    // 다시 미러 도전 → 2차 실패 → 새로고침 안내 노출
    await page.getByRole('button', { name: /보스전 도전/ }).first().click();
    await page.getByRole('alert').waitFor({ state: 'visible', timeout: 10000 });
    const secondError = await page.evaluate(() => {
      const text = document.querySelector('[role="alert"]')?.textContent ?? '';
      return {
        reloadHint: text.includes('여러 번 실패했다면') && text.includes('페이지를 새로고침'),
        hasReloadButton: Array.from(document.querySelectorAll('button')).some((b) => (b.textContent || '').trim() === '페이지 새로고침'),
      };
    });
    await shot(page, '05-error-404-second');
    check('second-failure-shows-reload-guidance', firstError.reloadHint === false && secondError.reloadHint && secondError.hasReloadButton, JSON.stringify({ firstError, secondError, mirror404Count }));

    // 최신 배포(청크 존재)를 가정하고 페이지 새로고침 → 정상 진입
    block404 = false;
    await page.getByRole('button', { name: '페이지 새로고침' }).click();
    await page.waitForLoadState('domcontentloaded');
    await waitTitle(page);
    await openBoss(page, '미러');
    await page.getByRole('button', { name: /보스전 도전/ }).first().click();
    await page.locator('h1', { hasText: '거울의 수호자 미러' }).first().waitFor({ state: 'visible', timeout: 15000 });
    const afterReload = await page.evaluate(() => ({
      alertVisible: !!document.querySelector('[role="alert"]'),
      heading: Array.from(document.querySelectorAll('h1')).some((h) => (h.textContent || '').includes('거울의 수호자 미러')),
    }));
    await shot(page, '06-after-reload-recovered');
    check('page-reload-recovers-from-stale-chunk', afterReload.heading && !afterReload.alertVisible, JSON.stringify({ mirror404Count, afterReload }));
    await context.close();
  }

  // ─────────────────────── 6. all-bosses-chunks (보스별 fresh context) ───────────────────────
  {
    const bosses = [
      { card: '크로노', heading: '시계탑의 관리자 크로노', expected: [/BossBattle-/, /RotateNotice-/, /gearKnightCurve-/, /achievementTrackers-/], forbidden: [/GearKnightBattle-/, /VoidBattle-/, /MirrorBattle-/] },
      { card: '기어 나이트', heading: '기계 탑의 수호자 기어 나이트', expected: [/GearKnightBattle-/, /RotateNotice-/, /gearKnightCurve-/, /achievementTrackers-/], forbidden: [/BossBattle-/, /VoidBattle-/, /MirrorBattle-/] },
      { card: '보이드', heading: '공허의 지배자 보이드', expected: [/VoidBattle-/, /RotateNotice-/, /achievementTrackers-/], forbidden: [/BossBattle-/, /GearKnightBattle-/, /MirrorBattle-/] },
      { card: '미러', heading: '거울의 수호자 미러', expected: [/MirrorBattle-/, /RotateNotice-/], forbidden: [/BossBattle-/, /GearKnightBattle-/, /VoidBattle-/] },
    ];
    const perBoss = [];
    for (const b of bosses) {
      const { context, page } = await newPage(`all-bosses-${b.card}`);
      const chunks = [];
      page.on('request', (req) => {
        const m = req.url().match(/\/assets\/([^/]+\.js)/);
        if (m) chunks.push(m[1]);
      });
      await page.goto(SITE_URL, { waitUntil: 'domcontentloaded' });
      await waitTitle(page);
      const cold = chunks.slice().filter((c) => !/^index-/.test(c));
      await openBoss(page, b.card);
      await page.getByRole('button', { name: /보스전 도전/ }).first().click();
      await page.locator('h1', { hasText: b.heading }).first().waitFor({ state: 'visible', timeout: 15000 });
      const after = chunks.slice(cold.length).filter((c) => !/^index-/.test(c));
      const loaded = await page.evaluate(() => document.querySelectorAll('canvas').length === 1);
      const expectedOk = b.expected.every((re) => after.some((c) => re.test(c)));
      const forbiddenOk = b.forbidden.every((re) => !after.some((c) => re.test(c)));
      perBoss.push({ boss: b.card, cold, after, loaded, expectedOk, forbiddenOk });
      check(`boss-chunk-isolation-${b.card}`, cold.length === 0 && loaded && expectedOk && forbiddenOk, JSON.stringify({ cold, after }));
      await context.close();
    }
    report.bossChunks = perBoss;
  }

  // ─────────────────────── 7. 모바일(390x844) 로딩/에러 화면 렌더 확인 ───────────────────────
  {
    const { context, page } = await newPage('mobile-loading-ui', { width: 390, height: 844 });
    await page.route(routeFor('VoidBattle'), async (route) => {
      await new Promise((r) => setTimeout(r, 900));
      await route.continue();
    });
    await page.goto(SITE_URL, { waitUntil: 'domcontentloaded' });
    await waitTitle(page);
    await openBoss(page, '보이드');
    await page.getByRole('button', { name: /보스전 도전/ }).first().click();
    await page.getByRole('status').waitFor({ state: 'visible', timeout: 3000 });
    const mobileLoading = await page.evaluate(() => {
      const el = document.querySelector('[role="status"]');
      const r = el.getBoundingClientRect();
      return { width: r.width, height: r.height, text: el.textContent.slice(0, 80) };
    });
    await shot(page, '07-mobile-loading-void');
    check('mobile-loading-screen-layout', mobileLoading.width >= 380 && mobileLoading.height >= 800, JSON.stringify(mobileLoading));
    await page.locator('h1', { hasText: '공허의 지배자 보이드' }).first().waitFor({ state: 'visible', timeout: 15000 });
    await context.close();
  }
  // ─────────────────────── 8. playtest 직접 진입(?playtest=…) 경로 ───────────────────────
  {
    const cases = [
      { query: '?playtest=8', heading: '기계 탑의 수호자 기어 나이트', chunk: /GearKnightBattle-/ },
      { query: '?playtest=mirror-rampage', heading: '거울의 수호자 미러', chunk: /MirrorBattle-/ },
    ];
    for (const c of cases) {
      const { context, page } = await newPage(`playtest-${c.query}`);
      const chunks = [];
      page.on('request', (req) => {
        const m = new URL(req.url()).pathname.match(/\/assets\/((?!index-)[^/]+\.js)/);
        if (m) chunks.push(m[1]);
      });
      await page.goto(`${SITE_URL}${c.query}`, { waitUntil: 'domcontentloaded' });
      await page.locator('h1', { hasText: c.heading }).first().waitFor({ state: 'visible', timeout: 15000 });
      const ok = await page.evaluate(() => document.querySelectorAll('canvas').length >= 1);
      check(`playtest-direct-launch-${c.query}`, ok && chunks.length >= 1 && chunks.some((x) => c.chunk.test(x)), JSON.stringify({ chunks }));
      await context.close();
    }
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
  report.consoleErrorsByTest = report.consoleErrorsByTest;
  fs.writeFileSync(path.join(OUT, 'result.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify({ passed: report.passed, failed: report.failed, checks: results, fatalError: report.fatalError ?? null, dbRequests: report.dbRequests, consoleErrors: report.consoleErrorsByTest }, null, 2));
}
