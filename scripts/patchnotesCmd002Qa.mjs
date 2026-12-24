/**
 * CMD-20261225-002 P3 — PatchNotesModal 동적 로딩 접근성·UX 10종 QA.
 *
 * 실행 (예)
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/patchnotesCmd002Qa.mjs --dir dist --baseline-dir /workspace/BBS_patchnotes_cmd002_baseline/dist \
 *        --out docs/data/patchnotes-cmd002/qa
 *
 * 검증 10종:
 *  1. 최초 열기 — 콜드 로드 시 패치노트 청크 0 → 버튼 클릭 시 로딩 화면 → 본문 정상 표시
 *  2. 닫기 후 재열기 — 캐시 재사용(청크 요청 1회 유지), Escape·배경·닫기 버튼 닫기
 *  3. 빠른 연속 클릭 — 모달 중복 0·청크 요청 1회
 *  4. 로딩 중 닫기 — 늦은 응답으로 자동 재개 0, 이후 재열기 캐시 사용
 *  5. 네트워크 요청 중단 — 타이틀 유지·오류 안내·다시 시도(캐시 회피 ?retry=1) 성공 / 닫기 후 재열기 재시도
 *  6. 구버전 청크 404 — 오류 안내·새로고침 경로 → 새로고침 후 복구
 *  7. 키보드 — Tab 포커스·Enter 열기·모달 내부 포커스 이동·Escape·닫기 버튼 Enter
 *  8. 모바일 320px — 넘침 없음·닫기 버튼 잘림 없음·탭 닫기 동작
 *  9. 모달 열린 중 보스 로딩 비간섭 — 전투 미시작·중복 보스 청크 0·DB 쓰기 0·오류 0 → 닫은 뒤 전투 진입 정상
 * 10. 패치노트 내용·디자인 — Beta 6.3.1 기준선 빌드와 본문·DOM·스크린숏 동일
 */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';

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
const DIR = path.resolve(args.dir ?? 'dist');
const BASE_DIR = args['baseline-dir'] ? path.resolve(args['baseline-dir']) : null;
const OUT = path.resolve(args.out ?? path.join('docs', 'data', 'patchnotes-cmd002', 'qa'));
fs.mkdirSync(OUT, { recursive: true });

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.json': 'application/json' };

function createServer(rootDir) {
  const hits = [];
  const server = http.createServer((req, res) => {
    let urlPath = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    if (urlPath.startsWith('/BBS/')) urlPath = urlPath.slice('/BBS/'.length);
    if (!urlPath || urlPath === '/') urlPath = 'index.html';
    const filePath = path.normalize(path.join(rootDir, urlPath));
    if (!filePath.startsWith(rootDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      hits.push({ path: `/${urlPath}`, status: 404 });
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
      'Cache-Control': 'public, max-age=600',
      ...(gz ? { 'Content-Encoding': 'gzip' } : {}),
    });
    res.end(body);
  });
  return { server, hits };
}

const cand = createServer(DIR);
await new Promise((r) => cand.server.listen(0, '127.0.0.1', r));
const CAND_URL = `http://127.0.0.1:${cand.server.address().port}/BBS/`;
let BASE_URL = null;
let baseServerObj = null;
if (BASE_DIR && fs.existsSync(path.join(BASE_DIR, 'index.html'))) {
  baseServerObj = createServer(BASE_DIR);
  await new Promise((r) => baseServerObj.server.listen(0, '127.0.0.1', r));
  BASE_URL = `http://127.0.0.1:${baseServerObj.server.address().port}/BBS/`;
}

const CHUNK_RE = /\/assets\/PatchNotesModal-[A-Za-z0-9_-]+\.js/;
const BOSS_CHUNK_RE = /\/assets\/(BossBattle|GearKnightBattle|VoidBattle|MirrorBattle|RotateNotice|achievementTrackers|gearKnightCurve)-/;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

const report = {
  generatedAt: new Date().toISOString(),
  candidateDir: DIR,
  baselineDir: BASE_DIR,
  scenarios: {},
  consoleErrorsUnexpected: [],
};

async function newPage(browser, { contextOptions = {}, url = CAND_URL } = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...contextOptions });
  const page = await context.newPage();
  const log = {
    consoleErrors: [],
    pageErrors: [],
    failedRequests: [],
    dbRequests: [],
    patchChunkRequests: [],
    bossChunkRequests: [],
    audioRequests: [],
  };
  page.on('console', (msg) => { if (msg.type() === 'error') log.consoleErrors.push(msg.text()); });
  page.on('pageerror', (err) => log.pageErrors.push(String(err)));
  page.on('requestfailed', (req) => log.failedRequests.push(`${req.method()} ${req.url()} · ${req.failure()?.errorText ?? ''}`));
  page.on('request', (req) => {
    const u = req.url();
    if (/\/rest\/v1\/|supabase\.co|mzuqlnajrxugutqdvnoi/.test(u)) log.dbRequests.push(`${req.method()} ${u}`);
    if (CHUNK_RE.test(u)) log.patchChunkRequests.push(u.replace(/^https?:\/\/[^/]+/, ''));
    if (BOSS_CHUNK_RE.test(u)) log.bossChunkRequests.push(u.replace(/^https?:\/\/[^/]+/, ''));
    if (/\.mp3(\?|$)/.test(u)) log.audioRequests.push(`${req.method()} ${u.replace(/^https?:\/\/[^/]+/, '')}`);
  });
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => (b.textContent || '').includes('보스전 도전') && b.getClientRects().length > 0), null, { timeout: 60000 });
  return { context, page, log };
}

async function dialogInfo(page) {
  return page.evaluate(() => {
    const dlg = document.querySelector('[role="dialog"], [role="alertdialog"]');
    if (!dlg) return null;
    const r = dlg.getBoundingClientRect();
    const closeBtn = dlg.querySelector('button[aria-label="패치노트 닫기"]');
    const cr = closeBtn ? closeBtn.getBoundingClientRect() : null;
    const h2 = dlg.querySelector('h2');
    return {
      role: dlg.getAttribute('role'),
      busy: dlg.getAttribute('aria-busy'),
      labelledby: dlg.getAttribute('aria-labelledby'),
      title: h2 ? h2.textContent : null,
      text: dlg.innerText,
      rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
      closeBtn: cr ? { x: Math.round(cr.x), y: Math.round(cr.y), w: Math.round(cr.width), h: Math.round(cr.height) } : null,
      hasCloseBtn: Boolean(closeBtn),
    };
  });
}

async function waitPatchLoaded(page, timeout = 30000) {
  await page.waitForFunction(() => {
    const dlg = document.querySelector('[role="dialog"]');
    return dlg && dlg.querySelector('#patch-notes-title') && (dlg.innerText || '').includes('업데이트 소식');
  }, null, { timeout });
}

async function waitPatchLoading(page, timeout = 15000) {
  await page.waitForFunction(() => {
    const dlg = document.querySelector('[role="dialog"][aria-busy="true"]');
    return dlg && (dlg.innerText || '').includes('패치노트를 불러오고 있습니다');
  }, null, { timeout });
}

async function waitPatchError(page, timeout = 15000) {
  await page.waitForFunction(() => {
    const dlg = document.querySelector('[role="alertdialog"]');
    return dlg && (dlg.innerText || '').includes('패치노트를 불러오지 못했습니다');
  }, null, { timeout });
}

async function articles(page) {
  return page.evaluate(() => [...document.querySelectorAll('[role="dialog"] article')].map((a) => ({
    version: a.querySelector('span')?.textContent ?? null,
    title: a.querySelector('h3')?.textContent ?? null,
    date: a.querySelector('p')?.textContent ?? null,
    changes: [...a.querySelectorAll('li')].map((li) => li.textContent ?? ''),
  })));
}

async function shot(page, name, opts = {}) {
  const file = path.join(OUT, name);
  await page.screenshot({ path: file, animations: 'disabled', ...opts });
  return path.relative(process.cwd(), file).replace(/\\/g, '/');
}

// 실패 주입 시나리오(요청 중단·404)에서는 브라우저가 남기는 로드 실패 메시지와 오류 바운더리 로그를 기대 오류로 분류한다.
const unexpectedConsole = (log, allowLoadFailure = false) => log.consoleErrors.filter((t) => {
  if (t.includes('[patch-notes-load]')) return false;
  if (allowLoadFailure && (/Failed to load resource/.test(t) || /Failed to fetch dynamically imported module/.test(t))) return false;
  return true;
});

const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });

try {
  // ───────────── 1. 최초 열기 ─────────────
  {
    const t = await newPage(browser);
    await sleep(1200); // 유휴 사전 로딩(기본 선택 보스)까지 지켜봄
    const coldPatchRequests = t.log.patchChunkRequests.slice();
    const coldBossRequests = t.log.bossChunkRequests.slice();
    await t.page.getByRole('button', { name: '패치노트 열기' }).click();
    await waitPatchLoaded(t.page);
    const info = await dialogInfo(t.page);
    const arts = await articles(t.page);
    const shotFirst = await shot(t.page, '01-first-open.png');
    const chunkRequestsAfterOpen = t.log.patchChunkRequests.length;

    // 닫기(Escape) 후 재열기 → 캐시
    await t.page.keyboard.press('Escape');
    await t.page.waitForFunction(() => !document.querySelector('[role="dialog"], [role="alertdialog"]'));
    const afterClose = await dialogInfo(t.page);
    await t.page.getByRole('button', { name: '패치노트 열기' }).click();
    await waitPatchLoaded(t.page);
    const reopenRequests = t.log.patchChunkRequests.length;
    const shotReopen = await shot(t.page, '02-reopen.png');

    // 배경 클릭 닫기
    await t.page.mouse.click(8, 8);
    await t.page.waitForFunction(() => !document.querySelector('[role="dialog"], [role="alertdialog"]'));
    const closedByBackdrop = (await dialogInfo(t.page)) === null;

    // 닫기 버튼 클릭
    await t.page.getByRole('button', { name: '패치노트 열기' }).click();
    await waitPatchLoaded(t.page);
    await t.page.getByRole('button', { name: '패치노트 닫기' }).click();
    await t.page.waitForFunction(() => !document.querySelector('[role="dialog"], [role="alertdialog"]'));
    const closedByButton = (await dialogInfo(t.page)) === null;

    report.scenarios.s1_firstOpen = {
      pass: coldPatchRequests.length === 0
        && info?.role === 'dialog'
        && arts.length > 0 && arts[0].version === 'Beta 6.3.1' && arts[0].title === '타이틀 화면 및 전투 로딩 최적화'
        && arts[0].date === '2026.12.25' && arts[0].changes.length === 5
        && arts[arts.length - 1].version === 'Beta 3.11.1'
        && chunkRequestsAfterOpen === 1
        && afterClose === null && reopenRequests === 1
        && closedByBackdrop && closedByButton
        && t.log.consoleErrors.length === 0 && t.log.pageErrors.length === 0 && t.log.failedRequests.length === 0
        && t.log.dbRequests.filter((r) => !r.startsWith('GET ')).length === 0,
      coldPatchChunkRequests: coldPatchRequests.length,
      coldBossChunkRequests: coldBossRequests.length,
      chunkRequestsAfterFirstOpen: chunkRequestsAfterOpen,
      chunkRequestsAfterReopen: reopenRequests,
      articleCount: arts.length,
      firstArticle: arts[0],
      lastArticle: { version: arts[arts.length - 1]?.version, title: arts[arts.length - 1]?.title, date: arts[arts.length - 1]?.date },
      closedByBackdrop,
      closedByButton,
      consoleErrors: t.log.consoleErrors,
      pageErrors: t.log.pageErrors,
      failedRequests: t.log.failedRequests,
      dbRequests: t.log.dbRequests,
      shots: [shotFirst, shotReopen],
    };
    await t.context.close();
  }

  // ───────────── 2/3. 빠른 연속 클릭 ─────────────
  {
    const t = await newPage(browser);
    await t.page.evaluate(() => {
      const b = document.querySelector('button[aria-label="패치노트 열기"]');
      for (let i = 0; i < 6; i += 1) b.click();
    });
    await waitPatchLoaded(t.page);
    const dialogCount = await t.page.evaluate(() => document.querySelectorAll('[role="dialog"], [role="alertdialog"]').length);
    const info = await dialogInfo(t.page);
    report.scenarios.s3_rapidClick = {
      pass: dialogCount === 1 && t.log.patchChunkRequests.length === 1 && Boolean(info?.title === '패치노트') && t.log.consoleErrors.length === 0 && t.log.pageErrors.length === 0,
      clicks: 6,
      dialogCount,
      chunkRequests: t.log.patchChunkRequests.length,
      consoleErrors: t.log.consoleErrors,
      pageErrors: t.log.pageErrors,
    };
    await t.context.close();
  }

  // ───────────── 4. 로딩 중 닫기(늦은 응답 자동 재개 0) ─────────────
  {
    const t = await newPage(browser);
    let intercepted = 0;
    await t.page.route(CHUNK_RE, async (route) => {
      intercepted += 1;
      await sleep(900);
      await route.continue();
    });
    await t.page.getByRole('button', { name: '패치노트 열기' }).click();
    await waitPatchLoading(t.page);
    const loadingInfo = await dialogInfo(t.page);
    const shotLoading = await shot(t.page, '03-loading.png');
    const closeBtnInLoading = loadingInfo?.hasCloseBtn === true && loadingInfo?.closeBtn?.w === 44;
    await t.page.keyboard.press('Escape');
    await t.page.waitForFunction(() => !document.querySelector('[role="dialog"], [role="alertdialog"]'));
    const closedDuringLoading = (await dialogInfo(t.page)) === null;
    await sleep(1400); // 늦은 응답 도착
    const autoReopened = (await dialogInfo(t.page)) !== null;
    const titleIntact = await t.page.evaluate(() => [...document.querySelectorAll('button')].some((b) => (b.textContent || '').includes('보스전 도전') && b.getClientRects().length > 0));
    await t.page.getByRole('button', { name: '패치노트 열기' }).click();
    await waitPatchLoaded(t.page);
    const chunkRequestsTotal = t.log.patchChunkRequests.length;
    report.scenarios.s4_closeDuringLoading = {
      pass: loadingInfo?.busy === 'true' && String(loadingInfo?.text).includes('패치노트를 불러오고 있습니다')
        && closeBtnInLoading && closedDuringLoading && !autoReopened && titleIntact
        && chunkRequestsTotal === 1 && intercepted === 1
        && t.log.consoleErrors.length === 0 && t.log.pageErrors.length === 0,
      loadingShown: { role: loadingInfo?.role, busy: loadingInfo?.busy, textSample: String(loadingInfo?.text || '').slice(0, 80), closeBtn: loadingInfo?.closeBtn },
      closedDuringLoading,
      autoReopenedAfterLateResponse: autoReopened,
      titleIntact,
      chunkRequestsTotal,
      interceptedCount: intercepted,
      consoleErrors: t.log.consoleErrors,
      pageErrors: t.log.pageErrors,
      shots: [shotLoading],
    };
    await t.context.close();
  }

  // ───────────── 5. 네트워크 요청 중단 → 실패 UI → 다시 시도 ─────────────
  {
    const t = await newPage(browser);
    let intercepted = 0;
    await t.page.route(CHUNK_RE, async (route) => {
      intercepted += 1;
      if (intercepted === 1) await route.abort('failed');
      else await route.continue();
    });
    await t.page.getByRole('button', { name: '패치노트 열기' }).click();
    await waitPatchError(t.page);
    const errInfo = await dialogInfo(t.page);
    const errButtons = await t.page.evaluate(() => [...document.querySelectorAll('[role="alertdialog"] button')].map((b) => b.textContent?.trim()));
    const shotError = await shot(t.page, '04-error-network.png');
    const titleIntact = await t.page.evaluate(() => [...document.querySelectorAll('button')].some((b) => (b.textContent || '').includes('보스전 도전') && b.getClientRects().length > 0));
    const rootNotEmpty = await t.page.evaluate(() => (document.getElementById('root')?.childElementCount ?? 0) > 0);
    await t.page.getByRole('button', { name: '다시 시도' }).click();
    await waitPatchLoaded(t.page);
    const retryInfo = await dialogInfo(t.page);
    const reqs = t.log.patchChunkRequests.slice();
    report.scenarios.s5_networkAbort = {
      pass: errInfo?.role === 'alertdialog' && titleIntact && rootNotEmpty
        && ['다시 시도', '닫기', '페이지 새로고침'].every((x) => errButtons.includes(x))
        && reqs.length === 2 && /retry=1$/.test(reqs[1]) && Boolean(retryInfo?.title === '패치노트')
        && unexpectedConsole(t.log, true).length === 0 && t.log.pageErrors.length === 0,
      errorShown: { role: errInfo?.role, textSample: String(errInfo?.text || '').slice(0, 120), buttons: errButtons },
      titleIntact,
      rootNotEmpty,
      requests: reqs,
      consoleErrors: t.log.consoleErrors,
      unexpectedConsoleErrors: unexpectedConsole(t.log, true),
      pageErrors: t.log.pageErrors,
      shots: [shotError],
    };
    await t.context.close();
  }
  // 5b. 실패 → 닫기 → 재열기(재시도)
  {
    const t = await newPage(browser);
    let intercepted = 0;
    await t.page.route(CHUNK_RE, async (route) => {
      intercepted += 1;
      if (intercepted === 1) await route.abort('failed');
      else await route.continue();
    });
    await t.page.getByRole('button', { name: '패치노트 열기' }).click();
    await waitPatchError(t.page);
    await t.page.getByRole('button', { name: '닫기', exact: true }).click();
    await t.page.waitForFunction(() => !document.querySelector('[role="dialog"], [role="alertdialog"]'));
    const closedAfterError = (await dialogInfo(t.page)) === null;
    await t.page.getByRole('button', { name: '패치노트 열기' }).click();
    await waitPatchLoaded(t.page);
    const reqs = t.log.patchChunkRequests.slice();
    report.scenarios.s5b_failureCloseReopen = {
      pass: closedAfterError && reqs.length === 2 && /retry=1$/.test(reqs[1]) && unexpectedConsole(t.log, true).length === 0 && t.log.pageErrors.length === 0,
      closedAfterError,
      requests: reqs,
      unexpectedConsoleErrors: unexpectedConsole(t.log, true),
      pageErrors: t.log.pageErrors,
    };
    await t.context.close();
  }

  // ───────────── 6. 구버전 청크 404 → 오류 안내·새로고침 복구 ─────────────
  {
    const t = await newPage(browser);
    let intercepted = 0;
    await t.page.route(CHUNK_RE, async (route) => {
      intercepted += 1;
      if (intercepted <= 2) await route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' });
      else await route.continue();
    });
    await t.page.getByRole('button', { name: '패치노트 열기' }).click();
    await waitPatchError(t.page);
    const err1 = await dialogInfo(t.page);
    const hasReloadHint = String(err1?.text).includes('페이지를 새로고침') && String(err1?.text).includes('최신 버전');
    const shot404 = await shot(t.page, '05-error-404.png');
    await t.page.getByRole('button', { name: '다시 시도' }).click();
    await waitPatchError(t.page);
    const err2 = await dialogInfo(t.page);
    const reqsBeforeReload = t.log.patchChunkRequests.slice();
    await Promise.all([
      t.page.waitForEvent('load', { timeout: 30000 }),
      t.page.getByRole('button', { name: '페이지 새로고침' }).click(),
    ]);
    await t.page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => (b.textContent || '').includes('보스전 도전') && b.getClientRects().length > 0), null, { timeout: 30000 });
    await t.page.getByRole('button', { name: '패치노트 열기' }).click();
    await waitPatchLoaded(t.page);
    const recoveredInfo = await dialogInfo(t.page);
    const reqs = t.log.patchChunkRequests.slice();
    report.scenarios.s6_stale404 = {
      pass: hasReloadHint && Boolean(err2?.text) && reqsBeforeReload.length === 2 && reqsBeforeReload[1].endsWith('?retry=1')
        && reqs.length === 3 && Boolean(recoveredInfo?.title === '패치노트') && intercepted === 3
        && unexpectedConsole(t.log, true).length === 0 && t.log.pageErrors.length === 0,
      error1: { textSample: String(err1?.text || '').slice(0, 140), hasReloadHint },
      error2ShownAfterRetry: Boolean(err2?.text),
      requestsBeforeReload: reqsBeforeReload,
      requestsAfterReloadAndOpen: reqs,
      recovered: recoveredInfo?.title === '패치노트',
      consoleErrors: t.log.consoleErrors,
      unexpectedConsoleErrors: unexpectedConsole(t.log, true),
      pageErrors: t.log.pageErrors,
      shots: [shot404],
    };
    await t.context.close();
  }

  // ───────────── 7. 키보드 ─────────────
  {
    const t = await newPage(browser);
    // Tab으로 패치노트 버튼 포커스
    let tabs = 0;
    let focusedLabel = '';
    for (let i = 0; i < 25; i += 1) {
      await t.page.keyboard.press('Tab');
      tabs += 1;
      focusedLabel = await t.page.evaluate(() => document.activeElement?.getAttribute('aria-label') || document.activeElement?.textContent?.trim().slice(0, 20) || '');
      if (focusedLabel === '패치노트 열기') break;
    }
    await t.page.keyboard.press('Enter');
    await waitPatchLoaded(t.page);
    const focusAfterOpen = await t.page.evaluate(() => ({
      tag: document.activeElement?.tagName,
      ariaLabel: document.activeElement?.getAttribute('aria-label'),
      insideDialog: Boolean(document.activeElement?.closest('[role="dialog"]')),
    }));
    const shotKeyboard = await shot(t.page, '06-keyboard-open.png');
    await t.page.keyboard.press('Escape');
    await t.page.waitForFunction(() => !document.querySelector('[role="dialog"], [role="alertdialog"]'));
    const closedByEscape = (await dialogInfo(t.page)) === null;
    // 재열기 후 닫기 버튼 Enter
    await t.page.getByRole('button', { name: '패치노트 열기' }).focus();
    await t.page.keyboard.press('Enter');
    await waitPatchLoaded(t.page);
    const focusReopen = await t.page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
    await t.page.keyboard.press('Enter');
    await t.page.waitForFunction(() => !document.querySelector('[role="dialog"], [role="alertdialog"]'));
    const closedByEnter = (await dialogInfo(t.page)) === null;
    // 로딩 중 키보드: 포커스 이동 + Escape (모듈 캐시가 없는 새 페이지에서 지연 응답으로 로딩 화면 유지)
    const t2 = await newPage(browser);
    await t2.page.route(CHUNK_RE, async (route) => {
      await sleep(1500);
      await route.continue();
    });
    await t2.page.getByRole('button', { name: '패치노트 열기' }).focus();
    await t2.page.keyboard.press('Enter');
    await waitPatchLoading(t2.page);
    const focusLoading = await t2.page.evaluate(() => ({
      ariaLabel: document.activeElement?.getAttribute('aria-label'),
      insideDialog: Boolean(document.activeElement?.closest('[role="dialog"]')),
    }));
    await t2.page.keyboard.press('Escape');
    let closedLoadingByEscape = await t2.page.evaluate(() => !document.querySelector('[role="dialog"], [role="alertdialog"]'));
    await sleep(1700);
    if (await t2.page.evaluate(() => Boolean(document.querySelector('[role="dialog"], [role="alertdialog"]')))) closedLoadingByEscape = false;
    await t2.context.close();
    report.scenarios.s7_keyboard = {
      pass: focusedLabel === '패치노트 열기' && tabs <= 5
        && focusAfterOpen.ariaLabel === '패치노트 닫기' && focusAfterOpen.insideDialog
        && closedByEscape && focusReopen === '패치노트 닫기' && closedByEnter
        && focusLoading.ariaLabel === '패치노트 닫기' && focusLoading.insideDialog && closedLoadingByEscape,
      tabsToPatchNotesButton: tabs,
      focusAfterOpen,
      closedByEscape,
      focusOnReopen: focusReopen,
      closedByCloseButtonEnter: closedByEnter,
      focusDuringLoading: focusLoading,
      closedLoadingByEscape,
      shots: [shotKeyboard],
    };
    await t.context.close();
  }

  // ───────────── 8. 모바일 320px ─────────────
  {
    const t = await newPage(browser, { contextOptions: { viewport: { width: 320, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } });
    let intercepted = 0;
    await t.page.route(CHUNK_RE, async (route) => {
      intercepted += 1;
      await sleep(500);
      await route.continue();
    });
    await t.page.getByRole('button', { name: '패치노트 열기' }).tap();
    await waitPatchLoading(t.page);
    const loadingRectInfo = await t.page.evaluate(() => {
      const dlg = document.querySelector('[role="dialog"]');
      const r = dlg.getBoundingClientRect();
      return { scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth, rect: { left: r.left, right: r.right, top: r.top, bottom: r.bottom } };
    });
    const shotMobLoading = await shot(t.page, '07-mobile-320-loading.png');
    await waitPatchLoaded(t.page);
    const mob = await t.page.evaluate(() => {
      const dlg = document.querySelector('[role="dialog"]');
      const r = dlg.getBoundingClientRect();
      const btn = dlg.querySelector('button[aria-label="패치노트 닫기"]');
      const cr = btn.getBoundingClientRect();
      const scroller = dlg.querySelector('.overflow-y-auto');
      const hit = document.elementFromPoint(cr.left + cr.width / 2, cr.top + cr.height / 2);
      return {
        innerWidth: window.innerWidth,
        innerHeight: window.innerHeight,
        docScrollWidth: document.documentElement.scrollWidth,
        bodyScrollWidth: document.body.scrollWidth,
        dialog: { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) },
        closeBtn: { left: Math.round(cr.left), right: Math.round(cr.right), top: Math.round(cr.top), bottom: Math.round(cr.bottom), width: Math.round(cr.width), height: Math.round(cr.height) },
        closeBtnHit: hit === btn || btn.contains(hit),
        scrollable: scroller ? { scrollHeight: scroller.scrollHeight, clientHeight: scroller.clientHeight } : null,
        articleCount: dlg.querySelectorAll('article').length,
      };
    });
    const shotMobLoaded = await shot(t.page, '08-mobile-320-loaded.png');
    await t.page.getByRole('button', { name: '패치노트 닫기' }).tap();
    await t.page.waitForFunction(() => !document.querySelector('[role="dialog"], [role="alertdialog"]'));
    const closedByTap = (await dialogInfo(t.page)) === null;
    report.scenarios.s8_mobile320 = {
      pass: loadingRectInfo.scrollWidth <= 320 && loadingRectInfo.rect.left >= 0 && loadingRectInfo.rect.right <= 320
        && mob.docScrollWidth <= 320 && mob.bodyScrollWidth <= 320
        && mob.dialog.left >= 0 && mob.dialog.right <= 320 && mob.dialog.top >= 0 && mob.dialog.bottom <= mob.innerHeight
        && mob.closeBtn.left >= 0 && mob.closeBtn.right <= 320 && mob.closeBtn.width === 44 && mob.closeBtn.height === 44
        && mob.closeBtnHit && closedByTap && mob.articleCount > 0
        && t.log.consoleErrors.length === 0 && t.log.pageErrors.length === 0,
      loading: loadingRectInfo,
      loaded: mob,
      closedByTap,
      consoleErrors: t.log.consoleErrors,
      pageErrors: t.log.pageErrors,
      shots: [shotMobLoading, shotMobLoaded],
    };
    await t.context.close();
  }

  // ───────────── 9. 모달 열린 중 보스 로딩 비간섭 ─────────────
  {
    const t = await newPage(browser);
    await sleep(1500); // 기본 선택 보스(크로노) 유휴 사전 로딩 관찰
    const bossBefore = t.log.bossChunkRequests.slice();
    await t.page.getByRole('button', { name: '패치노트 열기' }).click();
    await waitPatchLoaded(t.page);
    await sleep(2200);
    const during = await t.page.evaluate(() => ({
      titlePresent: [...document.querySelectorAll('button')].some((b) => (b.textContent || '').includes('보스전 도전') && b.getClientRects().length > 0),
      battleStartPresent: [...document.querySelectorAll('button')].some((b) => (b.textContent || '').trim() === '전투 시작'),
      dialogOpen: Boolean(document.querySelector('[role="dialog"]')),
      canvasCount: document.querySelectorAll('canvas').length,
    }));
    const bossDuring = t.log.bossChunkRequests.slice();
    const dupCounts = {};
    for (const p of bossDuring) dupCounts[p] = (dupCounts[p] ?? 0) + 1;
    const duplicates = Object.entries(dupCounts).filter(([, n]) => n > 1);
    const bossAudioDuring = t.log.audioRequests.filter((r) => /chrono|gearknight|mirror|void/i.test(r));
    const shotOpen = await shot(t.page, '09-modal-open.png');
    await t.page.keyboard.press('Escape');
    await t.page.waitForFunction(() => !document.querySelector('[role="dialog"], [role="alertdialog"]'));
    // 닫은 뒤 전투 진입 정상
    await t.page.getByRole('button', { name: '보스전 도전' }).click();
    await t.page.getByRole('button', { name: '전투 시작' }).first().waitFor({ state: 'visible', timeout: 30000 });
    const battleEntered = true;
    const bossChunkTotal = t.log.bossChunkRequests.slice();
    const dupCountsAfter = {};
    for (const p of bossChunkTotal) dupCountsAfter[p] = (dupCountsAfter[p] ?? 0) + 1;
    const dupAfter = Object.entries(dupCountsAfter).filter(([, n]) => n > 1);
    report.scenarios.s9_modalOpenBossLoading = {
      pass: during.titlePresent && !during.battleStartPresent && during.dialogOpen
        && duplicates.length === 0 && bossAudioDuring.length === 0
        && t.log.dbRequests.filter((r) => !r.startsWith('GET ')).length === 0
        && t.log.consoleErrors.length === 0 && t.log.pageErrors.length === 0
        && battleEntered && dupAfter.length === 0,
      bossChunksBeforeOpen: bossBefore,
      bossChunksWhileModalOpen: bossDuring,
      duplicateBossChunksWhileOpen: duplicates,
      bossAudioWhileOpen: bossAudioDuring,
      during,
      dbRequests: t.log.dbRequests,
      consoleErrors: t.log.consoleErrors,
      pageErrors: t.log.pageErrors,
      battleEnteredAfterClose: battleEntered,
      bossChunksAfterBattleEntry: bossChunkTotal,
      duplicateBossChunksAfter: dupAfter,
      shots: [shotOpen],
    };
    await t.context.close();
  }

  // ───────────── 11. 최종 접근성 경계 (GPT CMD-20261225-003 P0 3항목) ─────────────
  {
    const activeInfo = (p) => p.evaluate(() => {
      const el = document.activeElement;
      const dlg = document.querySelector('[role="alertdialog"], [role="dialog"]');
      return {
        tag: el?.tagName ?? null,
        ariaLabel: el?.getAttribute('aria-label') ?? null,
        text: (el?.textContent || '').trim().slice(0, 24),
        insideDialog: Boolean(dlg && el && dlg.contains(el)),
        battleStartPresent: [...document.querySelectorAll('button')].some((b) => (b.textContent || '').trim() === '전투 시작'),
        titlePresent: [...document.querySelectorAll('button')].some((b) => (b.textContent || '').includes('보스전 도전') && b.getClientRects().length > 0),
      };
    });
    // A. 로딩 상태 포커스 유지 + 닫힘 복원
    const a = await newPage(browser);
    let icptA = 0;
    await a.page.route(CHUNK_RE, async (route) => { icptA += 1; await sleep(900); await route.continue(); });
    await a.page.getByRole('button', { name: '패치노트 열기' }).focus();
    await a.page.keyboard.press('Enter');
    await waitPatchLoading(a.page);
    const loadingStart = await activeInfo(a.page);
    const loadingTabs = [];
    for (let i = 0; i < 4; i += 1) { await a.page.keyboard.press('Tab'); loadingTabs.push(await activeInfo(a.page)); }
    for (let i = 0; i < 2; i += 1) { await a.page.keyboard.press('Shift+Tab'); loadingTabs.push(await activeInfo(a.page)); }
    await a.page.keyboard.press('Escape');
    await a.page.waitForFunction(() => !document.querySelector('[role="dialog"], [role="alertdialog"]'));
    const afterLoadingClose = await activeInfo(a.page);
    await sleep(1200);
    const afterLateResponse = await activeInfo(a.page);
    await a.context.close();

    // B. 본문 상태 포커스 유지 + Enter/Space/배경 좌표 클릭 비간섭 + 닫힘 복원
    const b = await newPage(browser, { contextOptions: { viewport: { width: 1280, height: 1000 } } });
    await b.page.getByRole('button', { name: '패치노트 열기' }).focus();
    await b.page.keyboard.press('Enter');
    await waitPatchLoaded(b.page);
    const loadedStart = await activeInfo(b.page);
    const loadedTabs = [];
    for (let i = 0; i < 4; i += 1) { await b.page.keyboard.press('Tab'); loadedTabs.push(await activeInfo(b.page)); }
    for (let i = 0; i < 2; i += 1) { await b.page.keyboard.press('Shift+Tab'); loadedTabs.push(await activeInfo(b.page)); }
    // 배경 버튼 좌표를 덮고 있는 요소 확인: 도전 버튼·설정 버튼
    const pointInfo = (label, byAria) => b.page.evaluate(({ label, byAria }) => {
      const btn = [...document.querySelectorAll('button')].find((x) => (byAria ? x.getAttribute('aria-label') === label : (x.textContent || '').includes(label)));
      if (!btn) return null;
      const r = btn.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const top = document.elementFromPoint(cx, cy);
      const dlg = document.querySelector('[role="dialog"]');
      return { cx: Math.round(cx), cy: Math.round(cy), inViewport: cx >= 0 && cx <= window.innerWidth && cy >= 0 && cy <= window.innerHeight, topTag: top?.tagName ?? null, topIsDialog: Boolean(dlg && top && dlg.contains(top)), topOutsideDialog: Boolean(top && !(dlg && dlg.contains(top))), topIsTargetButton: top === btn || Boolean(top && btn.contains(top)) };
    }, { label, byAria });
    const challengerPoint = await pointInfo('보스전 도전', false);
    // 도전 버튼은 모달 본문 아래에 덮여 있어 elementFromPoint가 도전 버튼을 돌려주지 않아야 한다(클릭해도 전투가 시작되지 않음).
    const challengeClickState = challengerPoint ? await (async () => {
      await b.page.mouse.click(challengerPoint.cx, challengerPoint.cy);
      await sleep(150);
      return { dialogStillOpen: (await dialogInfo(b.page)) !== null, state: await activeInfo(b.page) };
    })() : null;
    // 설정 버튼은 모달 밖 우상단이라 오버레이(배경)에 덮인다 → 배경 클릭으로 닫힘, 설정 창·전투 시작 없음
    const backdropPoint = await pointInfo('설정 열기', true);
    let afterBackdropClickState = null;
    let afterBackdropDialogGone = false;
    let afterBackdropSettingsOpened = null;
    let spaceState = null;
    if (backdropPoint) {
      await b.page.mouse.click(backdropPoint.cx, backdropPoint.cy);
      await sleep(200);
      afterBackdropClickState = await activeInfo(b.page);
      afterBackdropDialogGone = (await dialogInfo(b.page)) === null;
      afterBackdropSettingsOpened = await b.page.evaluate(() => Boolean(document.querySelector('dialog[open]')));
      // 다시 열어 Space(닫기 버튼 포커스)로 닫기 테스트
      await b.page.getByRole('button', { name: '패치노트 열기' }).click();
      await waitPatchLoaded(b.page);
      await b.page.keyboard.press('Space');
      await sleep(200);
      spaceState = await activeInfo(b.page);
      if (await dialogInfo(b.page)) await b.page.keyboard.press('Escape');
    }
    await b.page.waitForFunction(() => !document.querySelector('[role="dialog"], [role="alertdialog"]'), null, { timeout: 10000 }).catch(() => {});
    await sleep(120);
    const afterLoadedClose = await activeInfo(b.page);
    await b.context.close();

    // C. 오류 상태 포커스 유지 + 닫힘 복원
    const c = await newPage(browser);
    let icptC = 0;
    await c.page.route(CHUNK_RE, async (route) => { icptC += 1; if (icptC === 1) await route.abort('failed'); else await route.continue(); });
    await c.page.getByRole('button', { name: '패치노트 열기' }).focus();
    await c.page.keyboard.press('Enter');
    await waitPatchError(c.page);
    const errorStart = await activeInfo(c.page);
    const errorTabs = [];
    for (let i = 0; i < 5; i += 1) { await c.page.keyboard.press('Tab'); errorTabs.push(await activeInfo(c.page)); }
    for (let i = 0; i < 2; i += 1) { await c.page.keyboard.press('Shift+Tab'); errorTabs.push(await activeInfo(c.page)); }
    await c.page.keyboard.press('Escape');
    await c.page.waitForFunction(() => !document.querySelector('[role="dialog"], [role="alertdialog"]'));
    const afterErrorClose = await activeInfo(c.page);
    await c.context.close();

    // D. 기준선(Beta 6.3.1) 같은 시나리오의 포커스 동작 기록(기존 모달 자체 문제 구분)
    let baselineFocus = null;
    if (BASE_URL) {
      const d = await newPage(browser, { url: BASE_URL });
      await d.page.getByRole('button', { name: '패치노트 열기' }).focus();
      await d.page.keyboard.press('Enter');
      await d.page.waitForFunction(() => {
        const dlg = document.querySelector('[role="dialog"]');
        return dlg && dlg.querySelector('#patch-notes-title');
      }, null, { timeout: 30000 });
      const baseStart = await activeInfo(d.page);
      const baseTabs = [];
      for (let i = 0; i < 3; i += 1) { await d.page.keyboard.press('Tab'); baseTabs.push(await activeInfo(d.page)); }
      await d.page.keyboard.press('Escape');
      await d.page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
      const baseAfterClose = await activeInfo(d.page);
      baselineFocus = { start: baseStart, tabs: baseTabs, afterClose: baseAfterClose };
      await d.context.close();
    }

    const allInside = (arr) => arr.every((x) => x.insideDialog === true);
    const noBattle = (arr) => arr.every((x) => x.battleStartPresent === false);
    report.scenarios.s11_accessibilityBoundary = {
      pass: loadingStart.insideDialog && allInside(loadingTabs) && noBattle(loadingTabs)
        && afterLoadingClose.ariaLabel === '패치노트 열기' && afterLoadingClose.insideDialog === false
        && afterLateResponse.battleStartPresent === false
        && loadedStart.insideDialog && allInside(loadedTabs) && noBattle(loadedTabs)
        && Boolean(challengerPoint) && challengerPoint.inViewport && challengerPoint.topIsTargetButton === false
        && challengeClickState && challengeClickState.state.battleStartPresent === false
        && Boolean(backdropPoint) && backdropPoint.inViewport && backdropPoint.topOutsideDialog && backdropPoint.topIsTargetButton === false
        && afterBackdropClickState && afterBackdropDialogGone && afterBackdropSettingsOpened === false && afterBackdropClickState.battleStartPresent === false && afterBackdropClickState.ariaLabel === '패치노트 열기'
        && spaceState && spaceState.battleStartPresent === false
        && afterLoadedClose.ariaLabel === '패치노트 열기'
        && errorStart.insideDialog && allInside(errorTabs) && noBattle(errorTabs)
        && afterErrorClose.ariaLabel === '패치노트 열기',
      loadingState: { start: loadingStart, tabs: loadingTabs, afterClose: afterLoadingClose, afterLateResponse },
      loadedState: { start: loadedStart, tabs: loadedTabs, challengerPoint, challengeClickState, backdropPoint, afterBackdropClick: afterBackdropClickState, afterBackdropDialogGone, afterBackdropSettingsOpened, afterSpace: spaceState, afterClose: afterLoadedClose },
      errorState: { start: errorStart, tabs: errorTabs, afterClose: afterErrorClose },
      baselineBeta631: baselineFocus,
    };
  }

  // ───────────── 10. 패치노트 내용·디자인 (기준선 빌드와 동일) ─────────────
  if (BASE_URL) {
    const base = await newPage(browser, { url: BASE_URL });
    await base.page.getByRole('button', { name: '패치노트 열기' }).click();
    await base.page.waitForFunction(() => {
      const dlg = document.querySelector('[role="dialog"]');
      return dlg && dlg.querySelector('#patch-notes-title') && (dlg.innerText || '').includes('업데이트 소식');
    }, null, { timeout: 30000 });
    const cand = await newPage(browser, { url: CAND_URL });
    await cand.page.getByRole('button', { name: '패치노트 열기' }).click();
    await waitPatchLoaded(cand.page);
    const baseText = await base.page.evaluate(() => document.querySelector('[role="dialog"]').innerText);
    const candText = await cand.page.evaluate(() => document.querySelector('[role="dialog"]').innerText);
    const baseHtml = await base.page.evaluate(() => document.querySelector('[role="dialog"]').outerHTML);
    const candHtml = await cand.page.evaluate(() => document.querySelector('[role="dialog"]').outerHTML);
    const baseArts = await articles(base.page);
    const candArts = await articles(cand.page);
    const dialogLoc = '[role="dialog"]';
    const basePng = await base.page.locator(dialogLoc).screenshot({ path: path.join(OUT, '10-baseline-dialog.png'), animations: 'disabled' });
    const candPng = await cand.page.locator(dialogLoc).screenshot({ path: path.join(OUT, '10-candidate-dialog.png'), animations: 'disabled' });
    report.scenarios.s10_contentAndDesign = {
      pass: baseText === candText && baseHtml === candHtml && JSON.stringify(baseArts) === JSON.stringify(candArts) && sha256(basePng) === sha256(candPng),
      innerTextEqual: baseText === candText,
      outerHtmlEqual: baseHtml === candHtml,
      articlesEqual: JSON.stringify(baseArts) === JSON.stringify(candArts),
      articleCount: candArts.length,
      screenshotEqual: sha256(basePng) === sha256(candPng),
      baselinePngSha256: sha256(basePng),
      candidatePngSha256: sha256(candPng),
      baselinePngBytes: basePng.length,
      candidatePngBytes: candPng.length,
    };
    await base.context.close();
    await cand.context.close();
  } else {
    report.scenarios.s10_contentAndDesign = { skipped: true, reason: 'baseline dist not found' };
  }
} finally {
  await browser.close();
  cand.server.close();
  baseServerObj?.server.close();
}

const results = Object.entries(report.scenarios).map(([k, v]) => ({ name: k, pass: v.pass === true }));
const allPass = results.every((r) => r.pass);
report.summary = { total: results.length, passed: results.filter((r) => r.pass).length, allPass, results };

fs.writeFileSync(path.join(OUT, 'result.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report.summary, null, 2));
console.log(OUT + '/result.json');
process.exit(allPass ? 0 : 1);
