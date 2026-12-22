/**
 * P1-1 전투 일시정지·생명주기 QA (2026-12-22, 로컬 dist, CMD-20261222-001).
 * 실행:
 *   QA_TARGET=glitch|mirror QA_OUT=docs/data/p11-lifecycle-20261222-<target> \
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/battleLifecycleQa.mjs
 *
 * 기존 QA(mirrorBattleQa·glitchBattleQa)가 본 1회성 pause는 건너뛰고, 미검증 조합을 추가한다.
 * 1) 공격(예고) 중 10초 pause·resume · 반격 중 pause·resume · 전환 중 pause·resume · visible만으로 자동 재개 안 함
 * 2) 모바일 가로 잠금·복귀 · 방향키 누른 채 blur/hidden · 터치 조이스틱 touchCancel
 * 3) 타이틀↔전투 3회 왕복(중복 rAF/리스너) · 패배/승리 후 재도전(잔존 0·중복 반격 0) · 종료 후 BGM 상태
 * 4) (Mirror) 무한·최종 폭주 pause
 * 측정은 벽시계가 아니라 게임 프레임(read hook clock/counterTimer/transitionFrames)으로 비교한다.
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const TARGET = process.env.QA_TARGET ?? 'glitch';
const PORT = Number(process.env.QA_PORT ?? (TARGET === 'glitch' ? 4321 : 4322));
const OUT = process.env.QA_OUT ?? join('docs', 'data', `p11-lifecycle-20261222-${TARGET}`);
const ROOT = join(process.cwd(), 'dist');
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
const CARD_NAME = TARGET === 'glitch' ? '글리치' : '미러';

function startServer() {
  const server = createServer((req, res) => {
    const url = (req.url ?? '/').split('?')[0];
    const withoutBase = url.startsWith('/BBS/') ? url.slice('/BBS'.length) : url;
    const rel = normalize(decodeURIComponent(withoutBase === '/' || withoutBase === '' ? '/index.html' : withoutBase)).replace(/^\/+/, '');
    const file = join(ROOT, rel);
    readFile(file).then((data) => { res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' }); res.end(data); })
      .catch(() => {
        if (extname(file)) { res.writeHead(404); res.end('not found'); return; }
        readFile(join(ROOT, 'index.html')).then((d) => { res.writeHead(200, { 'content-type': MIME['.html'] }); res.end(d); }).catch(() => { res.writeHead(404); res.end('nf'); });
      });
  });
  return new Promise((resolve) => server.listen(PORT, '127.0.0.1', () => resolve(server)));
}

const report = { target: TARGET, startedAt: new Date().toISOString(), runs: {}, checks: [] };
let passed = 0; let failed = 0;
function check(name, ok, detail) {
  if (ok) passed += 1; else failed += 1;
  report.checks.push({ name, ok, ...(detail === undefined ? {} : { detail }) });
  console.log(`${ok ? '✓' : '✗'} ${name}${ok || detail === undefined ? '' : ` — ${JSON.stringify(detail)}`}`);
}

const server = await startServer();
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(OUT, { recursive: true });

async function newPage(kind) {
  const context = kind === 'mobile'
    ? await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: UA_ANDROID })
    : await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page._consoleErrors = [];
  page._pageErrors = [];
  page._dbWrites = [];
  page.on('console', (m) => { if (m.type() === 'error') page._consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => page._pageErrors.push(String(e)));
  page.on('request', (req) => { if (req.url().includes('/rest/v1/clock_tower_records') && ['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method())) page._dbWrites.push(`${req.method()} ${req.url()}`); });
  return { context, page };
}

const read = (page) => page.evaluate((t) => (t === 'glitch' ? window.__glitchBattle?.read?.() : window.__mirrorBattle?.read?.()) ?? null, TARGET);
const hookExists = (page) => page.evaluate(() => Boolean(window.__glitchBattle || window.__mirrorBattle));

async function openBattle(page, difficultyLabel) {
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: /보스 변경/ }).click();
  const card = page.locator('button', { hasText: CARD_NAME }).first();
  await card.scrollIntoViewIfNeeded();
  await card.click();
  await page.waitForTimeout(250);
  if (difficultyLabel) {
    await page.getByRole('button', { name: new RegExp(difficultyLabel) }).first().click();
    await page.waitForTimeout(150);
  }
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 10000 });
}
async function startBattle(page) {
  await page.getByRole('button', { name: '전투 시작' }).click();
  await page.getByText(/회피 중/).first().waitFor({ timeout: 10000 });
}
async function setHidden(page, hidden) {
  await page.evaluate((h) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
}
async function waitFor(page, pred, timeout = 12000, step = 60) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const r = await read(page);
    if (r && pred(r)) return r;
    await sleep(step);
  }
  return await read(page);
}
async function shot(page, name) {
  await page.screenshot({ path: join(OUT, `${name}.png`) });
}

// ─────────────────────────────────────────────────────────────────────────────
// 실행 1: 공격(예고)·반격·전환 중 pause / 10초 대기 / resume / 자동 재개 없음
// ─────────────────────────────────────────────────────────────────────────────
{
  const { context, page } = await newPage('pc');
  const run = { label: 'pause-phases' };
  await openBattle(page, '보통');
  await startBattle(page);
  // 공격(예고) 중
  const boss = await waitFor(page, (r) => r.overlay === 'bossTurn' && r.clock >= 40, 10000);
  await setHidden(page, true);
  await sleep(150);
  const p1 = await read(page);
  const pausedText = await page.getByText('일시정지').first().isVisible().catch(() => false);
  await shot(page, '01-paused-bossturn');
  await sleep(10000); // 10초 대기
  const p2 = await read(page);
  await setHidden(page, false);
  await sleep(400);
  const p3 = await read(page); // 자동 재개 없음을 확인
  await page.getByRole('button', { name: '계속하기' }).click();
  await sleep(120);
  const p4 = await read(page);
  await sleep(400);
  const p5 = await read(page);
  run.bossTurnPause = { before: boss, p1, p2, p3, p4, p5, pausedText };
  check('공격 중 pause 오버레이 표시', pausedText === true);
  check('공격 중 pause: overlay=paused·pausedFrom=bossTurn', p1?.overlay === 'paused' && p1?.pausedFrom === 'bossTurn', p1);
  check('공격 중 10초 대기: clock·hp·transitionFrames 동결', p2?.clock === p1?.clock && p2?.hp === p1?.hp && p2?.transitionFrames === p1?.transitionFrames, { p1, p2 });
  check('visible 복귀만으로 자동 재개 없음(계속하기 전까지 paused)', p3?.overlay === 'paused' && p3?.clock === p1?.clock, p3);
  check('계속하기 후 bossTurn 재개·잔여 지점부터 진행', p4?.overlay === 'bossTurn' && p5?.clock > p2?.clock && p5?.clock < p2?.clock + 60, { p2, p4, p5 });

  // 반격 중
  const turn = await waitFor(page, (r) => r.overlay === 'playerTurn', 12000);
  const c1 = await read(page);
  await setHidden(page, true);
  await sleep(150);
  const c2 = await read(page);
  await page.keyboard.press('Space'); // 일시정지 중 반격 입력은 무시돼야 한다
  await sleep(100);
  const c2b = await read(page);
  await shot(page, '02-paused-playerturn');
  await sleep(1200);
  const c3 = await read(page);
  await setHidden(page, false);
  await sleep(200);
  await page.getByRole('button', { name: '계속하기' }).click();
  await sleep(300);
  const c4 = await read(page);
  run.playerTurnPause = { turn, c1, c2, c2b, c3, c4 };
  check('반격 중 pause: counterTimer·hits 동결(1.2초)', c2?.overlay === 'paused' && c2?.pausedFrom === 'playerTurn' && c3?.counterTimer === c2?.counterTimer && c3?.hits === c2?.hits, { c2, c3 });
  check('일시정지 중 Space 입력: 반격 등록 0', c2b?.hits === c2?.hits && c2b?.overlay === 'paused', { c2b });
  check('반격 재개: playerTurn 유지·남은 counterTimer에서 계속', c4?.overlay === 'playerTurn' && c4?.counterTimer <= c3?.counterTimer && c4?.counterTimer > 0, { c3, c4 });

  // 반격 성공 → 전환 중 pause
  await page.keyboard.press('Space');
  await sleep(120);
  const t1 = await read(page);
  await setHidden(page, true);
  await sleep(120);
  const t2 = await read(page);
  await shot(page, '03-paused-transition');
  await sleep(900);
  const t3 = await read(page);
  await setHidden(page, false);
  await sleep(150);
  await page.getByRole('button', { name: '계속하기' }).click();
  await sleep(100);
  const t4 = await read(page);
  const t5 = await waitFor(page, (r) => r.overlay === 'bossTurn', 5000);
  run.transitionPause = { t1, t2, t3, t4, t5 };
  check('반격 성공 후 transition 진입', t1?.overlay === 'transition' && t1?.transitionFrames > 0, t1);
  check('전환 중 pause: transitionFrames 동결', t2?.overlay === 'paused' && t2?.pausedFrom === 'transition' && t3?.transitionFrames === t2?.transitionFrames, { t2, t3 });
  check('전환 재개 후 다음 단계 bossTurn 진입(stage 2·hits 1)', t4?.overlay === 'transition' && t5?.overlay === 'bossTurn' && t5?.stage === 2 && t5?.hits === 1 && t5?.clock < 90, { t4, t5 });
  check('[pause-phases] 콘솔/페이지 오류 0·DB 쓰기 0', page._consoleErrors.length === 0 && page._pageErrors.length === 0 && page._dbWrites.length === 0, { c: page._consoleErrors.slice(0, 3), p: page._pageErrors.slice(0, 2), db: page._dbWrites });
  report.runs.pausePhases = run;
  await context.close();
}

// ─────────────────────────────────────────────────────────────────────────────
// 실행 2: 모바일 — 방향키 고착 · 가로 잠금·복귀 · 터치 조이스틱 touchCancel
// ─────────────────────────────────────────────────────────────────────────────
{
  const { context, page } = await newPage('mobile');
  const run = { label: 'landscape-input' };
  await openBattle(page, '보통');
  await startBattle(page);
  await waitFor(page, (r) => r.overlay === 'bossTurn' && r.clock >= 20, 10000);
  // 방향키를 누른 채 blur(키 떼는 keyup이 사라진 상황)
  const k0 = await read(page);
  await page.keyboard.down('ArrowLeft');
  await sleep(300);
  const k1 = await read(page);
  await setHidden(page, true);
  await sleep(200);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await sleep(150);
  const k2 = await read(page);
  await setHidden(page, false);
  await page.getByRole('button', { name: '계속하기' }).click();
  await sleep(350);
  const k3 = await read(page);
  await sleep(450);
  const k4 = await read(page);
  await page.keyboard.up('ArrowLeft').catch(() => {});
  run.keyStuck = { k0, k1, k2, k3, k4 };
  check('방향키 입력으로 실제 이동(px 감소)', k1?.px < k0?.px - 3, { k0: k0?.px, k1: k1?.px });
  check('blur/hidden 중 키 입력 해제', k2?.overlay === 'paused' && k2?.keys === 0, k2);
  check('재개 후 입력 고착 없음(px 정지)', Math.abs((k4?.px ?? 0) - (k3?.px ?? 0)) < 0.5, { k3: k3?.px, k4: k4?.px });

  // 가로 화면 잠금 → 세로 복귀
  await page.setViewportSize({ width: 640, height: 360 });
  await sleep(500);
  const g1 = await read(page);
  const gateVisible = await page.getByText('세로 화면으로 돌려 주세요').isVisible().catch(() => false);
  await shot(page, '04-landscape-gate');
  await sleep(700);
  const g2 = await read(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await sleep(500);
  const g3 = await read(page);
  const gateGone = await page.getByText('세로 화면으로 돌려 주세요').isVisible().catch(() => false);
  await sleep(400);
  const g4 = await read(page);
  run.landscape = { g1, g2, g3, g4, gateVisible, gateGone };
  check('가로(640×360)에서 세로 안내 표시', gateVisible === true);
  check('가로에서 전투 일시정지·프레임 동결', g1?.overlay === 'paused' && g2?.clock === g1?.clock, { g1, g2 });
  check('세로 복귀 시 안내 해제·전투 자동 재개', gateGone === false && g3?.overlay === 'bossTurn' && g4?.clock > g2?.clock, { g3, g4 });

  // 터치 조이스틱: 누른 채 touchCancel
  const joy = await page.evaluate(() => {
    const el = [...document.querySelectorAll('div')].find((d) => d.style && d.style.touchAction === 'none');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
  });
  const cdp = await context.newCDPSession(page);
  let joyMoved = null; let joyCancel = null; let joyPx = null;
  if (joy) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: joy.cx, y: joy.cy }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: joy.cx + 28, y: joy.cy }] });
    await sleep(350);
    const j1 = await read(page);
    joyMoved = j1?.joystick;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    await sleep(150);
    const j2 = await read(page);
    joyCancel = j2?.joystick;
    await sleep(350);
    const j3 = await read(page);
    joyPx = { px1: j2?.px, px2: j3?.px };
  }
  run.joystick = { joy, joyMoved, joyCancel, joyPx };
  check('터치 조이스틱 표시·입력 반영', Boolean(joy) && Math.abs(joyMoved?.x ?? 0) > 0.2, joyMoved);
  check('touchCancel 후 조이스틱 0·이동 정지', joyCancel?.x === 0 && joyCancel?.y === 0 && Math.abs((joyPx?.px2 ?? 0) - (joyPx?.px1 ?? 0)) < 0.5, { joyCancel, joyPx });
  check('[landscape-input] 콘솔/페이지 오류 0·DB 쓰기 0', page._consoleErrors.length === 0 && page._pageErrors.length === 0 && page._dbWrites.length === 0, { c: page._consoleErrors.slice(0, 3), p: page._pageErrors.slice(0, 2) });
  report.runs.landscapeInput = run;
  await context.close();
}

// ─────────────────────────────────────────────────────────────────────────────
// 실행 3: 타이틀↔전투 3회 왕복 · 승리 후 재도전(중복 반격 0·잔존 0·중복 rAF 0) · 종료 후 BGM
// ─────────────────────────────────────────────────────────────────────────────
{
  const { context, page } = await newPage('pc');
  const run = { label: 'reentry-retry', reentries: [], retry: null };
  for (let i = 1; i <= 3; i += 1) {
    await openBattle(page, '쉬움');
    await startBattle(page);
    await waitFor(page, (r) => r.overlay === 'bossTurn' && r.clock >= 5, 5000);
    const c0 = await read(page);
    await sleep(500);
    const c1 = await read(page);
    const bgmInBattle = await page.evaluate(() => window.__clockTowerAudio?.bgm?.() ?? null);
    await page.getByRole('button', { name: '타이틀로' }).first().click();
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 10000 });
    await sleep(350);
    const hookAfterExit = await hookExists(page);
    const bgmOnTitle = await page.evaluate(() => window.__clockTowerAudio?.bgm?.() ?? null);
    run.reentries.push({ i, c0, c1, delta: (c1?.clock ?? 0) - (c0?.clock ?? 0), bgmInBattle, bgmOnTitle, hookAfterExit });
    check(`왕복 ${i}: 전투 루프 1개(clock 증가 ${((c1?.clock ?? 0) - (c0?.clock ?? 0))}f/0.5s)`, (c1?.clock ?? 0) - (c0?.clock ?? 0) >= 18 && (c1?.clock ?? 0) - (c0?.clock ?? 0) <= 45);
    check(`왕복 ${i}: 종료 후 훅 해제·BGM title 복귀`, hookAfterExit === false && bgmOnTitle === 'title' && bgmInBattle === (TARGET === 'glitch' ? 'glitch' : 'mirror'), { hookAfterExit, bgmOnTitle, bgmInBattle });
  }

  // 자동 플레이: 승리까지(공격 기회마다 Space). 첫 반격 기회에 Space 2연타로 중복 반격 0 확인.
  await openBattle(page, '보통');
  await startBattle(page);
  const t0 = Date.now();
  let doubleCheck = null;
  let result = null;
  while (Date.now() - t0 < 80000) {
    const r = await read(page);
    if (!r) break;
    if (r.overlay === 'victory' || r.overlay === 'defeat') { result = r; break; }
    if (r.overlay === 'playerTurn') {
      await sleep(180);
      const beforeHits = r.hits;
      if (!doubleCheck) {
        await page.keyboard.press('Space');
        await sleep(40);
        await page.keyboard.press('Space');
        await sleep(120);
        const after = await read(page);
        doubleCheck = { beforeHits, afterHits: after?.hits, overlay: after?.overlay };
      } else {
        await page.keyboard.press('Space');
        await sleep(180);
      }
    } else {
      await sleep(60);
    }
  }
  run.retry = { doubleCheck, result };
  check('반격 Space 2연타: hits 1회만 증가', doubleCheck?.afterHits === (doubleCheck?.beforeHits ?? -1) + 1, doubleCheck);
  check('자동 플레이 결과 overlay 도달', result?.overlay === 'victory' || result?.overlay === 'defeat', result);

  if (result) {
    const bestBefore = await page.evaluate(() => JSON.parse(localStorage.getItem('clocktower.records.best.v1') ?? '{"records":[]}'));
    const countOutcome = () => page.evaluate((t) => {
      const f = JSON.parse(localStorage.getItem('clocktower.records.best.v1') ?? '{"records":[]}');
      return (f.records ?? []).filter((e) => e.bossId === t).length;
    }, TARGET);
    const savedCount1 = await countOutcome();
    // 다시 도전
    await page.getByRole('button', { name: '다시 도전' }).click();
    await sleep(250);
    const rr0 = await read(page);
    const introVisible = await page.getByRole('button', { name: '전투 시작' }).isVisible().catch(() => false);
    await page.getByRole('button', { name: '전투 시작' }).click();
    await sleep(600);
    const rr1 = await read(page);
    await sleep(300);
    const rr2 = await read(page);
    const savedCount2 = await countOutcome();
    run.retry.retryState = { rr0, rr1, rr2, introVisible, savedCount1, savedCount2, bestBeforeCount: bestBefore.records?.length ?? 0 };
    check('다시 도전 → intro·스테이트 초기화(clock 0·hp 5·hits 0·stage 1)', introVisible && rr0?.overlay === 'intro' && rr0?.clock === 0 && rr0?.hp === 5 && rr0?.hits === 0 && rr0?.stage === 1, rr0);
    check('재시작 후 루프 1개(clock 증가 정상)', rr1?.overlay === 'bossTurn' && (rr2?.clock ?? 0) - (rr1?.clock ?? 0) >= 10 && (rr2?.clock ?? 0) - (rr1?.clock ?? 0) <= 35, { rr1: rr1?.clock, rr2: rr2?.clock });
    check('재도전 시 기록 중복 저장 0', savedCount2 === savedCount1, { savedCount1, savedCount2 });
    // 종료 후 BGM
    await page.getByRole('button', { name: '타이틀로' }).first().click();
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 10000 });
    await sleep(350);
    const bgmTitle = await page.evaluate(() => window.__clockTowerAudio?.bgm?.() ?? null);
    const hookGone = await hookExists(page);
    run.retry.exit = { bgmTitle, hookGone };
    check('전투 종료 후 훅 해제·BGM title', bgmTitle === 'title' && hookGone === false, { bgmTitle, hookGone });
  }
  check('[reentry-retry] 콘솔/페이지 오류 0·DB 쓰기 0', page._consoleErrors.length === 0 && page._pageErrors.length === 0 && page._dbWrites.length === 0, { c: page._consoleErrors.slice(0, 3), p: page._pageErrors.slice(0, 2), db: page._dbWrites });
  report.runs.reentryRetry = run;
  await context.close();
}

// ─────────────────────────────────────────────────────────────────────────────
// 실행 4: Mirror 전용 — 무한 pause·기록 없이 나가기 / 최종 폭주 practice pause
// ─────────────────────────────────────────────────────────────────────────────
if (TARGET === 'mirror') {
  const { context, page } = await newPage('pc');
  const run = { label: 'mirror-modes' };
  // 무한
  await openBattle(page, '무한');
  await startBattle(page);
  await waitFor(page, (r) => r.overlay === 'bossTurn' && r.clock >= 30, 10000);
  const e0 = await read(page);
  await setHidden(page, true);
  await sleep(150);
  const e1 = await read(page);
  await sleep(700);
  const e2 = await read(page);
  await setHidden(page, false);
  await sleep(200);
  await page.getByRole('button', { name: '계속하기' }).click();
  await sleep(400);
  const e3 = await read(page);
  // 기록 없이 나가기(2단계 확인)
  await page.getByRole('button', { name: '타이틀로' }).first().click();
  await sleep(200);
  const armedText = await page.getByText(/기록 없이 나가기|기록 없이/).first().textContent().catch(() => '');
  await page.getByRole('button', { name: /기록 없이 나가기/ }).first().click();
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 10000 });
  await sleep(300);
  const bestMirrorEndless = await page.evaluate(() => {
    const f = JSON.parse(localStorage.getItem('clocktower.records.best.v1') ?? '{"records":[]}');
    return (f.records ?? []).filter((e) => e.bossId === 'mirror' && e.mode === 'endless').length;
  });
  run.endless = { e0, e1, e2, e3, armedText, bestMirrorEndless };
  check('무한 pause: clock 동결·resume 후 진행', e1?.overlay === 'paused' && e2?.clock === e1?.clock && e3?.overlay === 'bossTurn' && e3?.clock > e2?.clock, { e1, e2, e3 });
  check('무한 기록 없이 나가기: 2단계 확인·endless 기록 0', armedText.includes('기록 없이') && bestMirrorEndless === 0, { armedText, bestMirrorEndless });

  // 최종 폭주 연습 pause
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await page.locator('button', { hasText: '미러' }).first().click();
  await page.getByRole('button', { name: /패턴 연습/ }).click();
  await page.getByRole('button', { name: /최종 폭주 연습/ }).click();
  await page.getByRole('button', { name: /기본형/ }).click();
  await page.getByRole('button', { name: '연습 시작' }).click();
  await waitFor(page, (r) => r.overlay === 'bossTurn' && r.clock >= 20, 10000);
  const r0 = await read(page);
  await setHidden(page, true);
  await sleep(150);
  const r1 = await read(page);
  await sleep(700);
  const r2 = await read(page);
  await setHidden(page, false);
  await sleep(200);
  await page.getByRole('button', { name: '계속하기' }).click();
  await sleep(400);
  const r3 = await read(page);
  run.rampagePractice = { r0, r1, r2, r3 };
  check('최종 폭주 연습 pause: clock 동결·resume 후 진행', r1?.overlay === 'paused' && r2?.clock === r1?.clock && r3?.overlay === 'bossTurn' && r3?.clock > r2?.clock, { r1, r2, r3 });
  check('[mirror-modes] 콘솔/페이지 오류 0·DB 쓰기 0', page._consoleErrors.length === 0 && page._pageErrors.length === 0 && page._dbWrites.length === 0, { c: page._consoleErrors.slice(0, 3), p: page._pageErrors.slice(0, 2) });
  report.runs.mirrorModes = run;
  await context.close();
}

report.passed = passed; report.failed = failed;
writeFileSync(join(OUT, 'result.json'), JSON.stringify(report, null, 2));
await browser.close();
server.close();
console.log(`\n${failed === 0 ? '✓' : '✗'} battleLifecycleQa[${TARGET}] 통과 ${passed} / 실패 ${failed}`);
if (failed > 0) process.exit(1);
