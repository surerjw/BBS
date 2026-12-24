/**
 * CMD-20261224-015 P0 — 진입 의도 이벤트 마지막 경계 7종 검증 (48b1bd1 기준).
 *  ① Tab 포커스만: 전투 시작·BGM 다운로드·기록 조회/쓰기 없음 (보스 청크만)
 *  ② 포커스 후 다른 보스로 변경: 중간 보스 불필요 로딩 발생 여부 + 정책 평가용 실측
 *  ③ pointerdown 후 버튼 밖으로 드래그·해제(취소) → 전투 미시작, 이후 클릭 중복 요청 0
 *  ④ 모바일 터치(touchstart+pointerdown+click) → 중복 요청 0
 *  ⑤ 키보드 Enter/Space 장시간 누름(OS 자동 반복 repeat:true) → 중복 요청·오동작 0
 *  ⑥ 실패 이력 보스 → onPointerDown/onFocus가 실패 이력을 덮지 않고 ?retry=N 복구 유지
 *  ⑦ 빠른 연속 보스 변경 → 최종 선택 외 중간 보스 청크 요청 0
 *
 * 실행: QA_DIST=<dist> [QA_LABEL=afterA] node scripts/entryOpt015BoundaryQa.mjs
 * 비교(포커스 미구현 기준선 0760455): QA_DIST=<before-dist> QA_LABEL=before node scripts/entryOpt015BoundaryQa.mjs --focus-only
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
const LABEL = process.env.QA_LABEL ?? 'afterA';
const FOCUS_ONLY = process.argv.includes('--focus-only');
const OUT = path.join(REPO_ROOT, 'docs', 'data', 'entry-opt-cmd015', 'boundary');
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
const report = { startedAt: new Date().toISOString(), distDir: DIR, label: LABEL, focusOnly: FOCUS_ONLY, mode: FOCUS_ONLY ? 'focus' : 'boundary', checks: [], consoleErrors: [], pageErrors: [], dbRequests: [] };
const check = (name, pass, detail) => { report.checks.push({ name, pass: !!pass, detail }); process.stderr.write(`[${pass ? 'PASS' : 'FAIL'}] ${name} — ${JSON.stringify(detail).slice(0, 300)}\n`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const QA_INIT = () => {
  window.__qa = { focus: [], clicks: [], keys: [], ptr: [], tou: [], res: [] };
  const btnText = (t) => {
    const el = t && t.closest ? t.closest('button') : null;
    return (el?.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 24);
  };
  document.addEventListener('focusin', (e) => window.__qa.focus.push({ t: performance.now(), text: btnText(e.target), aria: e.target?.getAttribute?.('aria-label') ?? null }), true);
  document.addEventListener('keydown', (e) => window.__qa.keys.push({ t: performance.now(), key: e.key, code: e.code, repeat: e.repeat }), true);
  document.addEventListener('pointerdown', (e) => window.__qa.ptr.push({ t: performance.now(), type: 'down', btn: e.button, ptype: e.pointerType, text: btnText(e.target) }), true);
  document.addEventListener('pointerup', (e) => window.__qa.ptr.push({ t: performance.now(), type: 'up', btn: e.button, ptype: e.pointerType }), true);
  document.addEventListener('pointercancel', (e) => window.__qa.ptr.push({ t: performance.now(), type: 'cancel', ptype: e.pointerType }), true);
  document.addEventListener('touchstart', (e) => window.__qa.tou.push({ t: performance.now(), type: 'touchstart', n: e.touches.length }), true);
  document.addEventListener('touchend', (e) => window.__qa.tou.push({ t: performance.now(), type: 'touchend', n: e.touches.length }), true);
  document.addEventListener('click', (e) => window.__qa.clicks.push({ t: performance.now(), text: btnText(e.target), detail: e.detail }), true);
  try {
    new PerformanceObserver((list) => {
      for (const en of list.getEntries()) {
        if (!/\/assets\/|\.mp3/.test(en.name)) continue;
        window.__qa.res.push({ name: en.name.replace(location.origin, ''), initiatorType: en.initiatorType, start: Math.round(en.startTime * 10) / 10, end: Math.round(en.responseEnd * 10) / 10 });
      }
    }).observe({ type: 'resource', buffered: true });
  } catch { /* ignore */ }
};

async function open(opts = {}) {
  const ctxOpts = opts.mobile
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
    : { viewport: { width: 1280, height: 800 } };
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  await page.addInitScript(QA_INIT);
  const state = { js: [], mp3: [], db: [], console: [], page: [] };
  page.on('console', (m) => { if (m.type() === 'error') state.console.push(m.text().slice(0, 200)); });
  page.on('pageerror', (e) => state.page.push(String(e).slice(0, 200)));
  page.on('request', (req) => {
    const u = req.url().replace(/^https?:\/\/[^/]+/, '');
    if (/\.js(\?|$)/.test(u)) state.js.push({ u, t: Date.now() });
    if (/\.mp3(\?|$)/.test(u)) state.mp3.push({ u, t: Date.now() });
    if (/\/rest\/v1\//.test(u)) {
      const rec = { method: req.method(), u: u.split('?')[0], t: Date.now() };
      state.db.push(rec);
      if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method())) report.dbRequests.push(rec);
    }
  });
  if (opts.beforeGoto) await opts.beforeGoto(page);
  await page.goto(SITE, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /보스전 도전/ }).first().waitFor({ state: 'visible', timeout: 30000 });
  return { ctx, page, state };
}
const chunkCount = (state, prefix) => state.js.filter((r) => new RegExp('/assets/' + prefix + '-').test(r.u)).length;
const chunkUrls = (state, prefix) => state.js.filter((r) => new RegExp('/assets/' + prefix + '-').test(r.u)).map((r) => r.u);
const mp3List = (state) => state.mp3.map((r) => r.u);
const bossMp3 = (state) => state.mp3.filter((r) => !/title\.mp3/.test(r.u)).map((r) => r.u);
const dbCount = (state) => state.db.length;
const dbWrites = (state) => state.db.filter((r) => ['POST', 'PATCH', 'PUT', 'DELETE'].includes(r.method)).length;
const qa = (page) => page.evaluate(() => window.__qa);
const uiState = (page) => page.evaluate(() => ({
  title: Array.from(document.querySelectorAll('button')).some((b) => (b.textContent || '').includes('보스전 도전') && b.getClientRects().length > 0),
  startBtn: Array.from(document.querySelectorAll('button')).some((b) => (b.textContent || '').includes('전투 시작') && b.getClientRects().length > 0),
  loading: !!document.querySelector('[role="status"]'),
  canvas: document.querySelectorAll('canvas').length,
  alert: !!document.querySelector('[role="alert"]'),
  focusedText: (document.activeElement?.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 24),
}));

async function selectBoss(page, name, heading, opts = {}) {
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await page.getByText('BOSS SELECT').first().waitFor({ state: 'visible', timeout: 15000 });
  const card = page.locator('button', { hasText: name }).first();
  await card.scrollIntoViewIfNeeded();
  await card.click();
  await page.locator('h1', { hasText: heading }).first().waitFor({ state: 'visible', timeout: 15000 });
  if (opts.afterSelect) await opts.afterSelect();
}

/** CDP raw key Tab을 빠르게 보내 도전 버튼까지 포커스 이동. 도달 시각(페이지 performance.now)과 탭 수 반환. */
async function tabToChallenge(cdp, page, maxTabs = 16) {
  const before = await page.evaluate(() => performance.now());
  let tabs = 0;
  for (let i = 0; i < maxTabs; i += 1) {
    const focused = await page.evaluate(() => (document.activeElement?.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 24));
    if (focused.includes('보스전 도전')) break;
    await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 });
    tabs += 1;
  }
  const after = await page.evaluate(() => performance.now());
  const focused = await page.evaluate(() => (document.activeElement?.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 24));
  return { tabs, reached: focused.includes('보스전 도전'), focused, elapsedMs: Math.round(after - before) };
}

async function rawClick(cdp, page, locator) {
  const box = await locator.boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
}
/** 도전 버튼이 다시 DOM에 나타날 때까지 빠르게 폴링(React 렌더 대기). */
async function waitChallengeBack(page, timeoutMs = 3000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const ok = await page.evaluate(() => Array.from(document.querySelectorAll('button')).some((b) => (b.textContent || '').includes('보스전 도전') && b.getClientRects().length > 0));
    if (ok) return true;
    await sleep(2);
  }
  return false;
}
const resStart = (resources, prefix) => {
  const hit = resources.filter((r) => new RegExp('/assets/' + prefix + '-').test(r.name)).sort((a, b) => a.start - b.start)[0];
  return hit ? hit.start : null;
};

try {
  // ═════════ ① Tab 포커스만 — 전투 시작·BGM·기록 조회/쓰기 없음 ═════════
  if (!FOCUS_ONLY) {
    {
      const { ctx, page, state } = await open();
      await sleep(1400); // 기본 크로노 유휴 사전 로딩 완료
      const snap = { js: state.js.length, mp3: state.mp3.length, db: state.db.length, writes: dbWrites(state), chrono: chunkCount(state, 'BossBattle') };
      const cdp = await ctx.newCDPSession(page);
      const tabInfo = await tabToChallenge(cdp, page);
      const qaFocus = await qa(page);
      const focusEntry = qaFocus.focus.find((f) => f.text.includes('보스전 도전'));
      await sleep(400);
      const st = await uiState(page);
      const after = { js: state.js.slice(snap.js), mp3: state.mp3.slice(snap.mp3), db: state.db.slice(snap.db), writes: dbWrites(state) };
      const newJs = after.js.filter((r) => !/mirror|gearknight|void/i.test(r.u)).map((r) => r.u);
      const newMp3 = after.mp3.map((r) => r.u);
      const newBossMp3 = newMp3.filter((u) => !/title\.mp3/.test(u));
      check('1-tab-focus-no-battle-no-boss-bgm-no-records',
        tabInfo.reached && snap.chrono === 1 && after.js.length === 0 && newBossMp3.length === 0 && after.db.length === 0 && after.writes === 0 && !st.startBtn && !st.loading && st.alert === false && st.title && state.console.length === 0 && state.page.length === 0,
        { snap, tabInfo, focusEntry, newJs, newMp3, newBossMp3, newDb: after.db.map((r) => `${r.method} ${r.u}`), st, console: state.console.length, pageErrors: state.page.length, note: 'Tab keydown의 title.mp3 1건은 기존 sound.ts bindUnlock(첫 keydown에서 sound.init→현재 BGM 타이틀 곡 로드)의 기준선 동작' });
      await ctx.close();
    }

    // ①-b 다른 보스 선택 후 빠른 Tab 포커스 → onFocus가 청크 요청을 앞당기는지(디바운스 200ms 전)
    let focusTiming = null;
    {
      const { ctx, page, state } = await open();
      await sleep(1400);
      await page.getByRole('button', { name: /보스 변경/ }).click();
      await page.getByText('BOSS SELECT').first().waitFor({ state: 'visible', timeout: 15000 });
      const card = page.locator('button', { hasText: '미러' }).first();
      await card.scrollIntoViewIfNeeded();
      const cdp = await ctx.newCDPSession(page);
      const beforeSel = await page.evaluate(() => performance.now());
      await rawClick(cdp, page, card);
      await waitChallengeBack(page);
      const tabInfo = await tabToChallenge(cdp, page);
      await sleep(450);
      const q = await qa(page);
      const tSel = q.clicks.filter((c) => c.text.includes('거울') || c.text.includes('미러')).map((c) => c.t)[0] ?? beforeSel;
      const tFocus = q.focus.filter((f) => f.text.includes('보스전 도전')).map((f) => f.t)[0] ?? null;
      const tRes = resStart(q.res, 'MirrorBattle');
      const st = await uiState(page);
      focusTiming = { tSel: Math.round(tSel), tFocus: tFocus === null ? null : Math.round(tFocus), tRes, focusMinusSel: tFocus === null ? null : Math.round(tFocus - tSel), resMinusFocus: tRes === null || tFocus === null ? null : Math.round(tRes - tFocus), resMinusSel: tRes === null ? null : Math.round(tRes - tSel), tabInfo, requests: chunkCount(state, 'MirrorBattle'), st, mp3: mp3List(state), js: state.js.map((r) => r.u) };
      report.focusTiming = { ...(report.focusTiming ?? {}), afterA_or_label: focusTiming };
      check('1b-focus-only-prefetches-selected-boss-chunk',
        tabInfo.reached && chunkCount(state, 'MirrorBattle') === 1 && !st.startBtn && !st.loading && st.title && (LABEL !== 'afterA' || (focusTiming.resMinusFocus !== null && focusTiming.resMinusFocus >= 0 && focusTiming.resMinusFocus < 120 && focusTiming.resMinusSel < 200)),
        focusTiming);
      await ctx.close();
    }

    // ═════════ ② 포커스 후 다른 보스로 변경 — 불필요 중간 로딩/정책 평가 ═════════
    {
      // ②-a 기본 크로노(이미 로드) 포커스 → 보스 변경(미러) → 미러만 추가 로드·중복 0
      const { ctx, page, state } = await open();
      await sleep(1400);
      const cdp = await ctx.newCDPSession(page);
      const t1 = await tabToChallenge(cdp, page);
      const chronoAfterFocus = chunkCount(state, 'BossBattle');
      await page.getByRole('button', { name: /보스 변경/ }).click();
      await page.getByText('BOSS SELECT').first().waitFor({ state: 'visible', timeout: 15000 });
      await page.locator('button', { hasText: '미러' }).first().click();
      await page.locator('h1', { hasText: '거울의 수호자 미러' }).first().waitFor({ state: 'visible', timeout: 15000 });
      await sleep(700);
      const mid = { chrono: chunkCount(state, 'BossBattle'), mirror: chunkCount(state, 'MirrorBattle'), void: chunkCount(state, 'VoidBattle'), gear: chunkCount(state, 'GearKnightBattle'), mp3: mp3List(state) };
      await page.getByRole('button', { name: /보스전 도전/ }).first().click();
      await page.getByRole('button', { name: '전투 시작' }).first().waitFor({ state: 'visible', timeout: 30000 });
      const end = { mirror: chunkCount(state, 'MirrorBattle'), mp3: mp3List(state), st: await uiState(page) };
      check('2a-focus-default-loaded-then-change-no-extra',
        t1.reached && chronoAfterFocus === 1 && mid.chrono === 1 && mid.mirror === 1 && mid.void === 0 && mid.gear === 0 && mid.mp3.filter((u) => !/title\.mp3/.test(u)).length === 0 && end.mirror === 1 && end.st.startBtn && state.console.length === 0 && state.page.length === 0,
        { t1, chronoAfterFocus, mid, end });
      await ctx.close();
    }
    {
      // ②-b 미러 선택 직후(디바운스 200ms 전) Tab 포커스로 미러 로드 → 곧바로 보이드로 변경: 중간 보스(미러) 로딩 발생 기록.
      //      같은 절차를 before(0760455, onFocus 없음)에도 실행해 정책 차이를 비교한다.
      const { ctx, page, state } = await open();
      await sleep(1400);
      await page.getByRole('button', { name: /보스 변경/ }).click();
      await page.getByText('BOSS SELECT').first().waitFor({ state: 'visible', timeout: 15000 });
      const mCard = page.locator('button', { hasText: '미러' }).first();
      await mCard.scrollIntoViewIfNeeded();
      const cdp = await ctx.newCDPSession(page);
      const clickRaw = async (loc) => { const b = await loc.boundingBox(); const x = b.x + b.width / 2; const y = b.y + b.height / 2; await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 }); await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 }); };
      const t0 = await page.evaluate(() => performance.now());
      await rawClick(cdp, page, mCard);
      await waitChallengeBack(page);
      const tabInfo = await tabToChallenge(cdp, page); // afterA: 포커스가 미러 청크를 당김 / before: 아무 일 없음
      // 곧바로 보스 변경 → 보이드 선택
      const switchBtn = page.locator('button', { hasText: '보스 변경' }).first();
      const tFocus = (await qa(page)).focus.filter((f) => f.text.includes('보스전 도전')).map((f) => f.t)[0] ?? null;
      await clickRaw(switchBtn);
      await page.getByText('BOSS SELECT').first().waitFor({ state: 'visible', timeout: 15000 });
      const vCard = page.locator('button', { hasText: '보이드' }).first();
      await vCard.scrollIntoViewIfNeeded();
      await clickRaw(vCard);
      const tSwitch = await page.evaluate(() => performance.now());
      await page.locator('h1', { hasText: '공허의 지배자 보이드' }).first().waitFor({ state: 'visible', timeout: 15000 });
      await sleep(800);
      const q = await qa(page);
      const tResMirror = resStart(q.res, 'MirrorBattle');
      const tResVoid = resStart(q.res, 'VoidBattle');
      const selGapMs = Math.round(tSwitch - t0);
      const info = {
        tabInfo, selToSwitchMs: selGapMs,
        focusMinusSel: tFocus === null ? null : Math.round(tFocus - t0),
        mirrorReqStartMinusSel: tResMirror === null ? null : Math.round(tResMirror - t0),
        voidReqStartMinusSel: tResVoid === null ? null : Math.round(tResVoid - t0),
        mirrorRequests: chunkCount(state, 'MirrorBattle'), voidRequests: chunkCount(state, 'VoidBattle'), gearRequests: chunkCount(state, 'GearKnightBattle'),
        mirrorUrls: chunkUrls(state, 'MirrorBattle'), voidUrls: chunkUrls(state, 'VoidBattle'), mp3: mp3List(state),
      };
      const validRapid = selGapMs < 200; // 두 번째 선택이 디바운스 안에 들어와야 '중간 선택 취소' 시나리오가 성립
      if (LABEL === 'before') {
        check('2b-before-rapid-switch-mirror-to-void-only-final', validRapid && info.mirrorRequests === 0 && info.voidRequests === 1 && info.gearRequests === 0, { validRapid, ...info });
      } else {
        // afterA: 포커스가 있었으므로 미러 1(포커스 당김) + 보이드 1(최종) — 중간 보스 로딩 1건 발생을 정직하게 기록
        check('2b-focus-then-switch-records-intermediate-mirror-preload', info.mirrorRequests === 1 && info.voidRequests === 1 && info.gearRequests === 0 && info.mirrorReqStartMinusSel !== null && info.mirrorReqStartMinusSel < selGapMs,
          { validRapid, ...info });
      }
      report.focusSwitch = { validRapid, label: LABEL, ...info };
      await ctx.close();
    }
    {
      // ②-d 같은 보스에서 도전 버튼 포커스를 반복해도 요청은 1회뿐(반복 다운로드 0)
      const { ctx, page, state } = await open();
      await sleep(1400);
      await page.getByRole('button', { name: /보스 변경/ }).click();
      await page.getByText('BOSS SELECT').first().waitFor({ state: 'visible', timeout: 15000 });
      const card = page.locator('button', { hasText: '미러' }).first();
      await card.scrollIntoViewIfNeeded();
      const cdp = await ctx.newCDPSession(page);
      await rawClick(cdp, page, card);
      await waitChallengeBack(page);
      await tabToChallenge(cdp, page); // 1차 포커스 → 미러 로드
      const cycle = [];
      for (let i = 0; i < 4; i += 1) {
        await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: 8, nativeVirtualKeyCode: 9 }); // Shift+Tab (blur)
        await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: 8, nativeVirtualKeyCode: 9 });
        await sleep(15);
        await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 });
        await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 });
        await sleep(15);
        cycle.push(chunkCount(state, 'MirrorBattle'));
      }
      await sleep(400);
      const q = await qa(page);
      const st = await uiState(page);
      const focusCount = q.focus.filter((f) => f.text.includes('보스전 도전')).length;
      check('2d-repeated-focus-same-boss-single-request',
        focusCount >= 4 && chunkCount(state, 'MirrorBattle') === 1 && chunkCount(state, 'VoidBattle') === 0 && chunkCount(state, 'GearKnightBattle') === 0 && cycle.every((c) => c === 1) && !st.startBtn && !st.loading && st.title,
        { focusCount, cycle, mirrorRequests: chunkCount(state, 'MirrorBattle'), st });
      await ctx.close();
    }
    {
      // ②-c 사람 속도 Tab(탭당 ~70ms, 총 >200ms): 미러 선택 후 디바운스가 이미 사전 로딩을 시작한 뒤 포커스 도달 → 추가 요청 0 (정책 영향 없음)
      const { ctx, page, state } = await open();
      await sleep(1400);
      await selectBoss(page, '미러', '거울의 수호자 미러', { afterSelect: () => sleep(260) });
      const cdp = await ctx.newCDPSession(page);
      const t0 = await page.evaluate(() => performance.now());
      let tabs = 0; let reached = false;
      for (let i = 0; i < 16; i += 1) {
        const focused = await page.evaluate(() => (document.activeElement?.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 24));
        if (focused.includes('보스전 도전')) { reached = true; break; }
        await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 });
        await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 });
        tabs += 1;
        await sleep(70);
      }
      const elapsed = Math.round((await page.evaluate(() => performance.now())) - t0);
      const q = await qa(page);
      await sleep(300);
      const st = await uiState(page);
      check('2c-human-speed-tab-after-debounce-no-extra-request',
        reached && chunkCount(state, 'MirrorBattle') === 1 && chunkCount(state, 'BossBattle') === 1 && chunkCount(state, 'VoidBattle') === 0 && chunkCount(state, 'GearKnightBattle') === 0 && !st.startBtn && !st.loading && st.title,
        { tabs, elapsedMs: elapsed, requests: chunkCount(state, 'MirrorBattle'), chrono: chunkCount(state, 'BossBattle'), void: chunkCount(state, 'VoidBattle'), gear: chunkCount(state, 'GearKnightBattle'), mp3: mp3List(state), focusEvents: q.focus.filter((f) => f.text.includes('보스전 도전')).length, st });
      await ctx.close();
    }
  } else {
    // before 기준선: ①-b / ②-b 동일 절차만 수행
    {
      const { ctx, page, state } = await open();
      await sleep(1400);
      await page.getByRole('button', { name: /보스 변경/ }).click();
      await page.getByText('BOSS SELECT').first().waitFor({ state: 'visible', timeout: 15000 });
      const card = page.locator('button', { hasText: '미러' }).first();
      await card.scrollIntoViewIfNeeded();
      const cdp = await ctx.newCDPSession(page);
      await rawClick(cdp, page, card);
      await waitChallengeBack(page);
      const tabInfo = await tabToChallenge(cdp, page);
      const tAfterFocus = await page.evaluate(() => performance.now());
      await sleep(60);
      const qEarly = await qa(page);
      const tRes = resStart(qEarly.res, 'MirrorBattle');
      check('before-focus-does-not-prefetch-before-debounce', tabInfo.reached && chunkCount(state, 'MirrorBattle') === 0, { tabInfo, earlyRequests: chunkCount(state, 'MirrorBattle'), tRes });
      check('before-tab-keydown-title-mp3-baseline-unlock', mp3List(state).some((u) => /title\.mp3/.test(u)), { mp3: mp3List(state), note: '기존 sound.ts bindUnlock(keydown)이 첫 keydown에 title.mp3를 요청하는 기준선 동작' });
      await sleep(400);
      check('before-debounce-loads-selected-boss', chunkCount(state, 'MirrorBattle') === 1 && (resStart((await qa(page)).res, 'MirrorBattle') ?? 99999) > 0, { requests: chunkCount(state, 'MirrorBattle'), tRes });
      await ctx.close();
    }
    {
      const { ctx, page, state } = await open();
      await sleep(1400);
      await page.getByRole('button', { name: /보스 변경/ }).click();
      await page.getByText('BOSS SELECT').first().waitFor({ state: 'visible', timeout: 15000 });
      const mCard = page.locator('button', { hasText: '미러' }).first();
      await mCard.scrollIntoViewIfNeeded();
      const cdp = await ctx.newCDPSession(page);
      const clickRaw = async (loc) => { const b = await loc.boundingBox(); const x = b.x + b.width / 2; const y = b.y + b.height / 2; await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 }); await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 }); };
      const t0 = await page.evaluate(() => performance.now());
      await rawClick(cdp, page, mCard);
      await waitChallengeBack(page);
      const tabInfo = await tabToChallenge(cdp, page);
      const switchBtn = page.locator('button', { hasText: '보스 변경' }).first();
      await clickRaw(switchBtn);
      await page.getByText('BOSS SELECT').first().waitFor({ state: 'visible', timeout: 15000 });
      const vCard = page.locator('button', { hasText: '보이드' }).first();
      await vCard.scrollIntoViewIfNeeded();
      await clickRaw(vCard);
      const tSwitch = await page.evaluate(() => performance.now());
      await page.locator('h1', { hasText: '공허의 지배자 보이드' }).first().waitFor({ state: 'visible', timeout: 15000 });
      await sleep(800);
      const selGapMs = Math.round(tSwitch - t0);
      const info = { tabInfo, selToSwitchMs: selGapMs, mirrorRequests: chunkCount(state, 'MirrorBattle'), voidRequests: chunkCount(state, 'VoidBattle'), gearRequests: chunkCount(state, 'GearKnightBattle'), mirrorUrls: chunkUrls(state, 'MirrorBattle'), voidUrls: chunkUrls(state, 'VoidBattle'), mp3: mp3List(state) };
      report.focusSwitch = { validRapid: selGapMs < 200, label: LABEL, ...info };
      check('2b-before-rapid-switch-mirror-to-void-only-final', selGapMs < 200 && info.mirrorRequests === 0 && info.voidRequests === 1 && info.gearRequests === 0, info);
      await ctx.close();
    }
  }

  if (!FOCUS_ONLY) {
    // ═════════ ③ pointerdown 후 버튼 밖으로 드래그·해제(취소) ═════════
    {
      const { ctx, page, state } = await open();
      await sleep(1400);
      await page.getByRole('button', { name: /보스 변경/ }).click();
      await page.getByText('BOSS SELECT').first().waitFor({ state: 'visible', timeout: 15000 });
      await page.locator('button', { hasText: '미러' }).first().click();
      await page.locator('h1', { hasText: '거울의 수호자 미러' }).first().waitFor({ state: 'visible', timeout: 15000 });
      const before = chunkCount(state, 'MirrorBattle');
      const btn = page.getByRole('button', { name: /보스전 도전/ }).first();
      const box = await btn.boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await sleep(50);
      const afterDown = chunkCount(state, 'MirrorBattle');
      const downState = await uiState(page);
      await page.mouse.move(box.x + box.width / 2, box.y + box.height + 140, { steps: 4 }); // 버튼 밖으로 드래그
      await page.mouse.up();
      await sleep(600);
      const stCancelled = await uiState(page);
      const afterCancel = { chunk: chunkCount(state, 'MirrorBattle'), mp3: bossMp3(state), db: dbCount(state), writes: dbWrites(state) };
      await btn.click();
      await page.getByRole('button', { name: '전투 시작' }).first().waitFor({ state: 'visible', timeout: 30000 });
      const stStarted = await uiState(page);
      const afterClick = { chunk: chunkCount(state, 'MirrorBattle'), mp3: mp3List(state), writes: dbWrites(state) };
      const q = await qa(page);
      check('3-pointerdown-drag-out-cancel-then-click-single-request',
        before === 0 && afterDown === 1 && !downState.startBtn && !downState.loading && !stCancelled.startBtn && !stCancelled.loading && stCancelled.title && stCancelled.alert === false && afterCancel.chunk === 1 && afterCancel.mp3.length === 0 && afterCancel.writes === 0 && stStarted.startBtn && !stStarted.title && afterClick.chunk === 1 && afterClick.writes === 0 && state.console.length === 0 && state.page.length === 0,
        { before, afterDown, downState, stCancelled, afterCancel, stStarted, afterClick, clickEvents: q.clicks.map((c) => c.text), ptrEvents: q.ptr.length });
      await ctx.close();
    }

    // ═════════ ④ 모바일 터치(touchstart+pointerdown+click) ═════════
    {
      const { ctx, page, state } = await open({ mobile: true });
      await sleep(1400);
      await page.getByRole('button', { name: /보스 변경/ }).tap();
      await page.getByText('BOSS SELECT').first().waitFor({ state: 'visible', timeout: 15000 });
      const card = page.locator('button', { hasText: '미러' }).first();
      await card.scrollIntoViewIfNeeded();
      await card.tap();
      await page.locator('h1', { hasText: '거울의 수호자 미러' }).first().waitFor({ state: 'visible', timeout: 15000 });
      const before = chunkCount(state, 'MirrorBattle');
      await page.getByRole('button', { name: /보스전 도전/ }).first().tap();
      await page.getByRole('button', { name: '전투 시작' }).first().waitFor({ state: 'visible', timeout: 30000 });
      await sleep(250);
      const q = await qa(page);
      const st = await uiState(page);
      const ptrDown = q.ptr.filter((p) => p.type === 'down' && p.text.includes('보스전 도전'));
      const touchEv = q.tou.length;
      const clicksOnBtn = q.clicks.filter((c) => c.text.includes('보스전 도전'));
      const okEvents = touchEv >= 2 && ptrDown.length >= 1 && clicksOnBtn.length === 1;
      check('4-mobile-touch-no-duplicate-request',
        before === 0 && okEvents && chunkCount(state, 'MirrorBattle') === 1 && st.startBtn && !st.title && st.canvas >= 1 && dbWrites(state) === 0 && state.console.length === 0 && state.page.length === 0,
        { before, touchEv, ptrDown: ptrDown.map((p) => ({ ptype: p.ptype, t: Math.round(p.t) })), clicksOnBtn: clicksOnBtn.length, pointers: q.ptr.filter((p) => (p.text ?? '').includes('보스전 도전') || p.type !== 'down').length, mirrorReqs: chunkUrls(state, 'MirrorBattle'), bossMp3: bossMp3(state), st, console: state.console, pageErrors: state.page });
      await ctx.close();
    }

    // ═════════ ⑤ 키보드 Enter / Space 장시간 누름(OS 자동 반복 repeat:true) ═════════
    {
      // Enter: keydown 자동 반복 중에도 진입 1회·요청 1회
      const { ctx, page, state } = await open();
      await sleep(1400);
      await selectBoss(page, '미러', '거울의 수호자 미러');
      await sleep(800); // 사전 로딩 완료(요청 1회 기준 확보)
      const preloaded = chunkCount(state, 'MirrorBattle');
      const cdp = await ctx.newCDPSession(page);
      const tabInfo = await tabToChallenge(cdp, page);
      await page.keyboard.down('Enter');
      for (let i = 0; i < 12; i += 1) { await page.keyboard.down('Enter'); await sleep(12); }
      await page.keyboard.up('Enter');
      await page.getByRole('button', { name: '전투 시작' }).first().waitFor({ state: 'visible', timeout: 30000 });
      await sleep(250);
      const q = await qa(page);
      const st = await uiState(page);
      const repeats = q.keys.filter((k) => k.key === 'Enter' && k.repeat).length;
      const nonRepeats = q.keys.filter((k) => k.key === 'Enter' && !k.repeat).length;
      const clicksOnBtn = q.clicks.filter((c) => c.text.includes('보스전 도전')).length;
      check('5a-enter-auto-repeat-single-entry-single-request',
        tabInfo.reached && preloaded === 1 && repeats >= 8 && nonRepeats === 1 && chunkCount(state, 'MirrorBattle') === 1 && st.startBtn && st.canvas >= 1 && dbWrites(state) === 0 && state.console.length === 0 && state.page.length === 0,
        { tabInfo, preloaded, repeats, nonRepeats, clicksOnBtn, mirrorReqs: chunkCount(state, 'MirrorBattle'), st, console: state.console, pageErrors: state.page });
      await ctx.close();
    }
    {
      // Space: keydown 자동 반복 중에는 진입하지 않고(버튼 활성화는 keyup), keyup 1회로 진입 1회·요청 1회
      const { ctx, page, state } = await open();
      await sleep(1400);
      await selectBoss(page, '미러', '거울의 수호자 미러');
      await sleep(800);
      const preloaded = chunkCount(state, 'MirrorBattle');
      const cdp = await ctx.newCDPSession(page);
      const tabInfo = await tabToChallenge(cdp, page);
      await page.keyboard.down('Space');
      for (let i = 0; i < 12; i += 1) { await page.keyboard.down('Space'); await sleep(12); }
      const midState = await uiState(page);
      await page.keyboard.up('Space');
      await page.getByRole('button', { name: '전투 시작' }).first().waitFor({ state: 'visible', timeout: 30000 });
      await sleep(250);
      const q = await qa(page);
      const st = await uiState(page);
      const repeats = q.keys.filter((k) => (k.key === ' ' || k.code === 'Space') && k.repeat).length;
      const clicksOnBtn = q.clicks.filter((c) => c.text.includes('보스전 도전')).length;
      check('5b-space-auto-repeat-no-start-until-keyup-single-request',
        tabInfo.reached && preloaded === 1 && repeats >= 8 && midState.title && !midState.startBtn && !midState.loading && clicksOnBtn === 1 && chunkCount(state, 'MirrorBattle') === 1 && st.startBtn && dbWrites(state) === 0 && state.console.length === 0 && state.page.length === 0,
        { tabInfo, preloaded, repeats, clicksOnBtn, midState, mirrorReqs: chunkCount(state, 'MirrorBattle'), st, console: state.console, pageErrors: state.page });
      await ctx.close();
    }

    // ═════════ ⑥ 실패 이력 보스 — onFocus/onPointerDown이 실패 이력을 덮지 않고 ?retry=N 복구 유지 ═════════
    {
      let attempts = 0;
      const { ctx, page, state } = await open({
        beforeGoto: async (pg) => {
          await pg.route(/\/assets\/MirrorBattle-[^/]+\.js(\?.*)?$/, async (route) => {
            attempts += 1;
            if (attempts === 1) await route.abort('failed');
            else await route.continue();
          });
        },
      });
      await sleep(1400);
      await selectBoss(page, '미러', '거울의 수호자 미러');
      await sleep(900); // 디바운스 사전 로딩이 첫 요청을 abort로 실패 → preloadFailedRef에 mirror
      const afterPreloadFail = attempts;
      const btn = page.getByRole('button', { name: /보스전 도전/ }).first();
      await btn.focus(); // onFocus → 실패 이력 보스는 건너뜀
      await sleep(350);
      const afterFocus = attempts;
      const box = await btn.boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down(); // onPointerDown → 건너뜀
      await sleep(80);
      const afterPointerDown = attempts;
      await page.mouse.up(); // click → start → ?retry=1 자동 복구
      await page.getByRole('button', { name: '전투 시작' }).first().waitFor({ state: 'visible', timeout: 30000 });
      await sleep(200);
      const st = await uiState(page);
      const urls = chunkUrls(state, 'MirrorBattle');
      check('6a-failed-preload-focus-pointerdown-skip-retry1-recovers',
        afterPreloadFail === 1 && afterFocus === 1 && afterPointerDown === 1 && attempts === 2 && st.startBtn && !st.alert && urls.some((u) => /retry=1/.test(u) && !/retry=1.*retry=1/.test(u)) && urls.filter((u) => /MirrorBattle/.test(u)).length === 2 && state.console.length <= 1 && state.page.length === 0 && dbWrites(state) === 0,
        { afterPreloadFail, afterFocus, afterPointerDown, attempts, urls, st, console: state.console, pageErrors: state.page });
      await ctx.close();
    }
    {
      // ⑥-b ?retry=2: 사전 로딩 실패(1) → 진입 retry=1도 실패 → 에러 화면 → '다시 시도' retry=2 성공 복구
      let attempts = 0;
      let failCount = 2;
      const { ctx, page, state } = await open({
        beforeGoto: async (pg) => {
          await pg.route(/\/assets\/MirrorBattle-[^/]+\.js(\?.*)?$/, async (route) => {
            attempts += 1;
            if (attempts <= failCount) await route.abort('failed');
            else await route.continue();
          });
        },
      });
      await sleep(1400);
      await selectBoss(page, '미러', '거울의 수호자 미러');
      await sleep(900);
      const afterPreloadFail = attempts; // 1
      const btn = page.getByRole('button', { name: /보스전 도전/ }).first();
      await btn.focus();
      await sleep(300);
      await btn.click(); // retry=1 (실패) → 에러 화면
      await page.getByRole('alert').waitFor({ state: 'visible', timeout: 15000 });
      const attemptsAtAlert = attempts;
      const alertHasRetryBtn = await page.evaluate(() => Array.from(document.querySelectorAll('button')).some((b) => (b.textContent || '').trim() === '다시 시도'));
      const retryUrlsBefore = chunkUrls(state, 'MirrorBattle');
      await page.getByRole('button', { name: '다시 시도' }).click(); // retry=2 (성공)
      await page.getByRole('button', { name: '전투 시작' }).first().waitFor({ state: 'visible', timeout: 30000 });
      await sleep(200);
      const st = await uiState(page);
      const urls = chunkUrls(state, 'MirrorBattle');
      check('6b-retry2-recovers-after-second-failure',
        afterPreloadFail === 1 && attemptsAtAlert === 2 && alertHasRetryBtn && attempts === 3 && st.startBtn && !st.alert && urls.some((u) => /retry=2/.test(u)) && urls.length === 3 && state.page.length === 0 && dbWrites(state) === 0,
        { afterPreloadFail, attemptsAtAlert, attempts, alertHasRetryBtn, retryUrlsBefore, urls, st, console: state.console, pageErrors: state.page });
      await ctx.close();
    }

    // ═════════ ⑦ 빠른 연속 보스 변경 → 최종 선택 외 중간 보스 청크 요청 0 ═════════
    {
      const { ctx, page, state } = await open();
      await sleep(1400); // 크로노 기본 사전 로딩 완료
      const cdp = await ctx.newCDPSession(page);
      const clickText = async (text, exact = false) => {
        const loc = exact ? page.locator('button', { hasText: text }).first() : page.locator('button', { hasText: text }).first();
        await rawClick(cdp, page, loc);
      };
      const tStart = await page.evaluate(() => performance.now());
      // 기어 나이트 선택 → (빠르게) 보이드 선택 → (빠르게) 미러 선택
      await clickText('보스 변경');
      await page.getByText('BOSS SELECT').first().waitFor({ state: 'visible', timeout: 15000 });
      await rawClick(cdp, page, page.locator('button', { hasText: '기어 나이트' }).first());
      await waitChallengeBack(page);
      await clickText('보스 변경');
      await page.getByText('BOSS SELECT').first().waitFor({ state: 'visible', timeout: 15000 });
      await rawClick(cdp, page, page.locator('button', { hasText: '보이드' }).first());
      await waitChallengeBack(page);
      await clickText('보스 변경');
      await page.getByText('BOSS SELECT').first().waitFor({ state: 'visible', timeout: 15000 });
      await rawClick(cdp, page, page.locator('button', { hasText: '미러' }).first());
      await waitChallengeBack(page);
      await page.locator('h1', { hasText: '거울의 수호자 미러' }).first().waitFor({ state: 'visible', timeout: 15000 });
      const tFinal = await page.evaluate(() => performance.now());
      const qMid = await qa(page);
      const selGapTotal = Math.round(tFinal - tStart);
      const midCounts = { gear: chunkCount(state, 'GearKnightBattle'), void: chunkCount(state, 'VoidBattle'), mirror: chunkCount(state, 'MirrorBattle') };
      await sleep(600); // 디바운스(200ms) 경과 후에도 최종 보스 1종만
      const counts = { gear: chunkCount(state, 'GearKnightBattle'), void: chunkCount(state, 'VoidBattle'), mirror: chunkCount(state, 'MirrorBattle') };
      await page.getByRole('button', { name: /보스전 도전/ }).first().click();
      await page.getByRole('button', { name: '전투 시작' }).first().waitFor({ state: 'visible', timeout: 30000 });
      const st = await uiState(page);
      const finalCounts = { gear: chunkCount(state, 'GearKnightBattle'), void: chunkCount(state, 'VoidBattle'), mirror: chunkCount(state, 'MirrorBattle') };
      const cardClicks = qMid.clicks.filter((c) => /기어|보이드|미러/.test(c.text)).map((c) => c.text);
      check('7-rapid-boss-switch-only-final-boss-chunk',
        selGapTotal < 200 && cardClicks.length === 3 && midCounts.gear === 0 && midCounts.void === 0 && midCounts.mirror <= 1 && counts.gear === 0 && counts.void === 0 && counts.mirror === 1 && finalCounts.gear === 0 && finalCounts.void === 0 && finalCounts.mirror === 1 && st.startBtn && dbWrites(state) === 0 && state.console.length === 0 && state.page.length === 0,
        { selGapTotal, cardClicks, midCounts, counts, finalCounts, st, mirrorUrls: chunkUrls(state, 'MirrorBattle'), console: state.console, pageErrors: state.page });
      await ctx.close();
    }
    {
      // ⑦-b 카드 선택만 연달아(그리드 내부 빠른 변경은 기존 검증 27/27) — 여기서는 '보스 변경' 재진입 없이
      //      도전 버튼에 포커스가 가지 않는 상태에서 빠른 3연속 선택을 CDP로 재현(기존 정책 확인).
      const { ctx, page, state } = await open();
      await sleep(1400);
      // 첫 선택(기어 나이트) → 디바운스 200ms 전에 다음 선택이 들어가도록, 별도 재진입 없이 연속 클릭이 불가능하므로
      // 키보드 대신 programmatic 재선택 대신 시간 측정으로 대체: 최종 선택 후 200ms 내 도전 클릭(즉시 진입) 시 최종 1종만 요청됨을 확인.
      const cdp = await ctx.newCDPSession(page);
      await page.getByRole('button', { name: /보스 변경/ }).click();
      await page.getByText('BOSS SELECT').first().waitFor({ state: 'visible', timeout: 15000 });
      await rawClick(cdp, page, page.locator('button', { hasText: '보이드' }).first());
      await waitChallengeBack(page);
      // 최종 선택 직후 즉시 도전(합성 클릭: pointerdown→click 0ms) → 포커스·포인터·키 모두 같은 Promise 재사용
      const cbtn = page.getByRole('button', { name: /보스전 도전/ }).first();
      await cbtn.scrollIntoViewIfNeeded();
      await rawClick(cdp, page, cbtn);
      await page.getByRole('button', { name: '전투 시작' }).first().waitFor({ state: 'visible', timeout: 30000 });
      const finalCounts = { gear: chunkCount(state, 'GearKnightBattle'), void: chunkCount(state, 'VoidBattle'), mirror: chunkCount(state, 'MirrorBattle') };
      check('7b-immediate-entry-after-final-select-single-request',
        finalCounts.void === 1 && finalCounts.gear === 0 && finalCounts.mirror === 0 && state.console.length === 0 && state.page.length === 0,
        { finalCounts, voidUrls: chunkUrls(state, 'VoidBattle'), console: state.console, pageErrors: state.page });
      await ctx.close();
    }
  }
} finally {
  await browser.close();
  server.close();
  report.passed = report.checks.filter((c) => c.pass).length;
  report.failed = report.checks.filter((c) => !c.pass).length;
  report.consoleErrors = report.consoleErrors;
  report.finishedAt = new Date().toISOString();
  fs.mkdirSync(OUT, { recursive: true });
  const fname = FOCUS_ONLY ? `focus-${LABEL}.json` : `result-${LABEL}.json`;
  fs.writeFileSync(path.join(OUT, fname), `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify({ file: fname, passed: report.passed, failed: report.failed }));
}
