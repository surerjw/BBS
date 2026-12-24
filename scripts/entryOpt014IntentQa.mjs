/**
 * CMD-20261224-014 실험 A — 도전 버튼 '진입 의도' 입력별 동작 QA.
 *  - pointerdown(취소 포함): 청크 로딩만 시작, 전투 마운트·기록·BGM 없음 → 이후 실제 클릭은 같은 Promise 재사용(요청 1회)
 *  - 키보드 focus → 청크 로딩, Enter/Space → 진입(요청 1회)
 *  - 키보드 Enter(keydown)만으로 진입
 *  - 사전 로딩 실패 보스에서 pointerdown은 조용히 건너뛰고 클릭 시 ?retry=1 자동 복구
 * 실행: QA_DIST=... node scripts/entryOpt014IntentQa.mjs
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
const OUT = path.join(REPO_ROOT, 'docs', 'data', 'entry-opt-cmd014', 'intent');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg' };
const server = http.createServer((req, res) => {
  let u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (u.startsWith('/BBS/')) u = u.slice(5);
  if (!u || u === '/') u = 'index.html';
  const f = path.join(DIR, u);
  if (!fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); res.end(); return; }
  const ext = path.extname(f);
  const gz = ['.html', '.js', '.css'].includes(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
  const raw = gz ? zlib.gzipSync(fs.readFileSync(f)) : null;
  const st = fs.statSync(f);
  res.writeHead(200, { 'content-type': MIME[ext] ?? 'application/octet-stream', 'content-length': String(raw ? raw.length : st.size), 'cache-control': 'no-store', ...(gz ? { 'content-encoding': 'gzip' } : {}) });
  res.end(raw ?? fs.readFileSync(f));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const SITE = `http://127.0.0.1:${server.address().port}/BBS/`;
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const report = { startedAt: new Date().toISOString(), distDir: DIR, checks: [], consoleErrors: [], pageErrors: [], dbWrites: [] };
const check = (name, pass, detail) => { report.checks.push({ name, pass: !!pass, detail }); process.stderr.write(`[${pass ? 'PASS' : 'FAIL'}] ${name} — ${JSON.stringify(detail).slice(0, 220)}\n`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function open(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const js = [];
  const mp3 = [];
  page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(m.text().slice(0, 160)); });
  page.on('pageerror', (e) => report.pageErrors.push(String(e).slice(0, 160)));
  page.on('request', (req) => {
    const u = req.url();
    if (/\.js(\?|$)/.test(u)) js.push(u.replace(/^https?:\/\/[^/]+/, ''));
    if (/\.mp3(\?|$)/.test(u)) mp3.push(u.replace(/^https?:\/\/[^/]+/, ''));
    if (/\/rest\/v1\//.test(u) && ['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method())) report.dbWrites.push(req.method() + ' ' + u);
  });
  if (opts.beforeGoto) await opts.beforeGoto(page);
  await page.goto(SITE, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /보스전 도전/ }).first().waitFor({ state: 'visible', timeout: 30000 });
  await sleep(1200); // 기본 크로노 사전 로딩 완료
  return { ctx, page, js, mp3 };
}
async function selectBoss(page, name, heading) {
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await page.getByText('BOSS SELECT').first().waitFor({ state: 'visible', timeout: 15000 });
  const card = page.locator('button', { hasText: name }).first();
  await card.scrollIntoViewIfNeeded();
  await card.click();
  await page.locator('h1', { hasText: heading }).first().waitFor({ state: 'visible', timeout: 15000 });
}
const countChunk = (js, prefix) => js.filter((p) => new RegExp('/assets/' + prefix + '-').test(p)).length;
const uiState = (page) => page.evaluate(() => ({
  startBtn: Array.from(document.querySelectorAll('button')).some((b) => (b.textContent || '').includes('전투 시작') && b.getClientRects().length > 0),
  loading: !!document.querySelector('[role="status"]'),
  canvas: document.querySelectorAll('canvas').length,
  alert: !!document.querySelector('[role="alert"]'),
}));

try {
  // 1) pointerdown 후 취소(밖에서 놓기): 청크만 로딩, 전투 미시작 → 이어서 클릭하면 같은 요청 재사용
  {
    const { ctx, page, js, mp3 } = await open();
    await selectBoss(page, '미러', '거울의 수호자 미러');
    const before = countChunk(js, 'MirrorBattle');
    const btn = page.getByRole('button', { name: /보스전 도전/ }).first();
    const box = await btn.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await sleep(60);
    const afterDown = countChunk(js, 'MirrorBattle');
    // 버튼 밖으로 끌어 취소 후 놓기
    await page.mouse.move(10, 10);
    await page.mouse.up();
    await sleep(500);
    const stCancelled = await uiState(page);
    const mp3AfterDown = mp3.slice();
    const bossMp3AfterDown = mp3.filter((p) => !/title\.mp3/.test(p)).length;
    await btn.click();
    await page.getByRole('button', { name: '전투 시작' }).first().waitFor({ state: 'visible', timeout: 30000 });
    const afterClick = countChunk(js, 'MirrorBattle');
    check('pointerdown-prefetches-without-starting', before === 0 && afterDown === 1 && !stCancelled.startBtn && !stCancelled.loading && stCancelled.alert === false,
      { before, afterDown, stCancelled, mp3AfterDown });
    // 포인터다운 순간 title.mp3는 타이틀 루트 onPointerDownCapture의 sfx.uiClick()이 기존부터 요청(기준선과 동일) — 보스 BGM는 0이어야 한다.
    check('pointerdown-cancel-then-click-single-request', afterClick === 1 && bossMp3AfterDown === 0, { afterClick, bossMp3AfterDown, mirrorReqs: js.filter((p) => /MirrorBattle/.test(p)), mp3AfterDown });
    await ctx.close();
  }

  // 2) 키보드 focus → 청크 로딩, Enter → 진입(요청 1회)
  {
    const { ctx, page, js } = await open();
    await selectBoss(page, '보이드', '공허의 지배자 보이드');
    const before = countChunk(js, 'VoidBattle');
    const btn = page.getByRole('button', { name: /보스전 도전/ }).first();
    await btn.focus();
    await sleep(500);
    const afterFocus = countChunk(js, 'VoidBattle');
    const stFocused = await uiState(page);
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: '전투 시작' }).first().waitFor({ state: 'visible', timeout: 30000 });
    const afterEnter = countChunk(js, 'VoidBattle');
    check('keyboard-focus-prefetches-and-enter-enters', before === 0 && afterFocus === 1 && !stFocused.startBtn && !stFocused.loading && afterEnter === 1,
      { before, afterFocus, afterEnter, stFocused });
    await ctx.close();
  }

  // 3) 키보드 Space(keydown → keyup 클릭): keydown에서 로딩 시작, keyup click으로 진입
  {
    const { ctx, page, js } = await open();
    await selectBoss(page, '미러', '거울의 수호자 미러');
    const before = countChunk(js, 'MirrorBattle');
    const btn = page.getByRole('button', { name: /보스전 도전/ }).first();
    await btn.focus();
    await sleep(400);
    const afterFocus = countChunk(js, 'MirrorBattle');
    await page.keyboard.down('Space');
    await sleep(80);
    const afterKeyDown = countChunk(js, 'MirrorBattle');
    await page.keyboard.up('Space');
    await page.getByRole('button', { name: '전투 시작' }).first().waitFor({ state: 'visible', timeout: 30000 });
    const afterSpace = countChunk(js, 'MirrorBattle');
    check('keyboard-space-keydown-prefetch-and-enter', before === 0 && afterFocus === 1 && afterKeyDown === 1 && afterSpace === 1,
      { before, afterFocus, afterKeyDown, afterSpace });
    await ctx.close();
  }

  // 4) 사전 로딩 실패 보스: pointerdown은 재시도하지 않고 클릭 시 retry=1로 복구(요청 2회: 실패 1 + 재시도 1)
  {
    let attempts = 0;
    const { ctx, page, js } = await open({
      beforeGoto: async (pg) => {
        await pg.route(/\/assets\/MirrorBattle-[^/]+\.js(\?.*)?$/, async (route) => {
          attempts += 1;
          if (attempts === 1) await route.abort('failed');
          else await route.continue();
        });
      },
    });
    await selectBoss(page, '미러', '거울의 수호자 미러');
    await sleep(900); // 디바운스 사전 로딩이 첫 요청을 abort로 실패
    const attemptsAfterPreloadFail = attempts;
    const btn = page.getByRole('button', { name: /보스전 도전/ }).first();
    const box = await btn.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await sleep(60);
    await page.mouse.up();
    await page.getByRole('button', { name: '전투 시작' }).first().waitFor({ state: 'visible', timeout: 30000 });
    const st = await uiState(page);
    check('failed-preload-pointerdown-skipped-then-retry-recovers', attemptsAfterPreloadFail === 1 && attempts === 2 && st.startBtn && !st.alert && js.some((u) => /MirrorBattle.*retry=1/.test(u)),
      { attemptsAfterPreloadFail, attempts, st, urls: js.filter((u) => /MirrorBattle/.test(u)) });
    await ctx.close();
  }
} finally {
  await browser.close();
  server.close();
  report.passed = report.checks.filter((c) => c.pass).length;
  report.failed = report.checks.filter((c) => !c.pass).length;
  report.finishedAt = new Date().toISOString();
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'result.json'), `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify({ passed: report.passed, failed: report.failed }));
}
