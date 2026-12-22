/**
 * P1-2 소형 모바일 레이아웃 QA (2026-12-22, 로컬 dist, CMD-20261222-001).
 * 실행:
 *   QA_TARGET=mirror|glitch QA_OUT=docs/data/p12-mobile-20261222-<target> \
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/smallMobileQa.mjs
 *
 * 과거 360×640·375×667 검증은 Beta 4.2.9/4.2.10(기존 3보스) 기준이므로, 이번 후보 커밋의
 * Mirror/Glitch 화면에서 320×568·360×640·375×667·390×844(+DPR 1/2/3)와 가로 568×320·640×360을
 * 다시 계측한다. 브라우저 뷰포트 에뮬레이션이며 안드로이드 실기기 검증이 아니다.
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const TARGET = process.env.QA_TARGET ?? 'mirror';
const PORT = Number(process.env.QA_PORT ?? (TARGET === 'glitch' ? 4331 : 4332));
const OUT = process.env.QA_OUT ?? join('docs', 'data', `p12-mobile-20261222-${TARGET}`);
const ROOT = join(process.cwd(), 'dist');
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
const CARD_NAME = TARGET === 'glitch' ? '글리치' : '미러';

const PORTRAITS = [
  { id: '320x568@2', w: 320, h: 568, dpr: 2 },
  { id: '360x640@1', w: 360, h: 640, dpr: 1 },
  { id: '360x640@2', w: 360, h: 640, dpr: 2 },
  { id: '360x640@3', w: 360, h: 640, dpr: 3 },
  { id: '375x667@2', w: 375, h: 667, dpr: 2 },
  { id: '390x844@3', w: 390, h: 844, dpr: 3 },
];
const LANDSCAPES = [
  { id: '568x320@2', w: 568, h: 320, dpr: 2 },
  { id: '640x360@2', w: 640, h: 360, dpr: 2 },
];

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

function MEASURE() {
  const W = window.innerWidth; const H = window.innerHeight;
  const doc = document.documentElement;
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && cs.opacity !== '0';
  };
  const R = (el) => {
    const r = el.getBoundingClientRect();
    return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1), right: +r.right.toFixed(1), bottom: +r.bottom.toFixed(1) };
  };
  const txt = (el) => (el.innerText || el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  const buttons = [...document.querySelectorAll('button, [role="button"]')].filter(visible).map((b) => {
    const r = b.getBoundingClientRect();
    return {
      text: txt(b).slice(0, 30), w: +r.width.toFixed(1), h: +r.height.toFixed(1),
      meets44: r.width >= 43.5 && r.height >= 43.5,
      offscreenX: r.left < -0.5 || r.right > W + 0.5,
      clipped: b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1,
    };
  });
  const clipped = [];
  for (const el of document.querySelectorAll('body *')) {
    if (!visible(el)) continue;
    const tag = el.tagName;
    if (['CANVAS', 'SCRIPT', 'STYLE', 'SVG', 'PATH', 'BR'].includes(tag)) continue;
    if (el.children.length > 0 && (el.innerText || '').trim().length > 60) continue; // 컨테이너 제외, 말단/짧은 텍스트만
    const cs = getComputedStyle(el);
    const ox = el.scrollWidth - el.clientWidth; const oy = el.scrollHeight - el.clientHeight;
    const cx = ox > 1 && (cs.overflowX === 'hidden' || cs.overflowX === 'clip' || cs.textOverflow === 'ellipsis');
    const cy = oy > 1 && (cs.overflowY === 'hidden' || cs.overflowY === 'clip');
    if ((cx || cy) && (el.innerText || '').trim()) clipped.push({ tag, text: txt(el).slice(0, 40), ox, oy, cls: String(el.className).slice(0, 70) });
  }
  const canvas = document.querySelector('canvas');
  const joystick = [...document.querySelectorAll('div')].find((d) => d.style && d.style.touchAction === 'none');
  const attack = [...document.querySelectorAll('button')].find((b) => visible(b) && /^공격!/.test(txt(b))) ?? null;
  const key = { canvas: canvas && visible(canvas) ? R(canvas) : null, joystick: joystick && visible(joystick) ? R(joystick) : null, attack: attack ? R(attack) : null };
  const overlap = (a, b) => {
    if (!a || !b) return null;
    const w = Math.min(a.right, b.right) - Math.max(a.x, b.x);
    const h = Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y);
    return w > 0.5 && h > 0.5 ? { w: +w.toFixed(1), h: +h.toFixed(1) } : null;
  };
  const overlaps = [];
  if (key.joystick) {
    if (overlap(key.joystick, key.canvas)) overlaps.push({ a: 'joystick', b: 'canvas', ...overlap(key.joystick, key.canvas) });
    if (overlap(key.joystick, key.attack)) overlaps.push({ a: 'joystick', b: 'attack', ...overlap(key.joystick, key.attack) });
    for (const el of document.querySelectorAll('button, p, span')) {
      if (!visible(el) || el === attack) continue;
      if (joystick.contains(el) || el.contains(joystick)) continue;
      const t = txt(el);
      if (!t || t === '♥') continue;
      const o = overlap(key.joystick, R(el));
      if (o) overlaps.push({ a: 'joystick', b: `text:${t.slice(0, 24)}`, ...o });
    }
  }
  if (key.attack && key.canvas && overlap(key.attack, key.canvas)) overlaps.push({ a: 'attack', b: 'canvas', ...overlap(key.attack, key.canvas) });
  const bodyText = (document.body.innerText || '').replace(/\s+/g, ' ');
  return {
    viewport: { W, H, dpr: window.devicePixelRatio, scrollW: doc.scrollWidth, scrollH: doc.scrollHeight, overflowX: doc.scrollWidth - W, overflowY: doc.scrollHeight - H },
    canvas: canvas ? { attrW: canvas.width, attrH: canvas.height, rect: key.canvas } : null,
    joystick: key.joystick, attack: key.attack,
    overlaps,
    buttons,
    clippedText: clipped.slice(0, 16),
    textSample: bodyText.slice(0, 160),
    has: {
      회피중: bodyText.includes('회피 중'), 공격: /공격!/.test(bodyText), 일시정지: bodyText.includes('일시정지'),
      연습: bodyText.includes('연습 ·'), 사이클: bodyText.includes('CYCLE '), 생존: bodyText.includes('생존 '),
      세로안내: bodyText.includes('세로 화면으로 돌려 주세요'),
    },
  };
}

const report = { target: TARGET, startedAt: new Date().toISOString(), states: {}, victory: null, landscapes: {}, checks: [] };
let passed = 0; let failed = 0;
function check(name, ok, detail) {
  if (ok) passed += 1; else failed += 1;
  report.checks.push({ name, ok, ...(detail === undefined ? {} : { detail }) });
  console.log(`${ok ? '✓' : '✗'} ${name}${ok || detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 260)}`}`);
}

const server = await startServer();
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(OUT, { recursive: true });

const read = (page) => page.evaluate((t) => (t === 'glitch' ? window.__glitchBattle?.read?.() : window.__mirrorBattle?.read?.()) ?? null, TARGET);
async function waitFor(page, pred, timeout = 12000, step = 60) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const r = await read(page);
    if (r && pred(r)) return r;
    await sleep(step);
  }
  return await read(page);
}
async function newMobileContext(vp) {
  const context = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: vp.dpr, isMobile: true, hasTouch: true, userAgent: UA_ANDROID });
  const page = await context.newPage();
  page._errors = [];
  page.on('console', (m) => { if (m.type() === 'error') page._errors.push(m.text()); });
  page.on('pageerror', (e) => page._errors.push(String(e)));
  return { context, page };
}
async function measure(page) { return page.evaluate(MEASURE); }
async function shot(page, name) { await page.screenshot({ path: join(OUT, `${name}.png`) }); }
async function toTitle(page) {
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
}
async function selectTargetOnTitle(page) {
  await page.getByRole('button', { name: /보스 변경/ }).click();
  const card = page.locator('button', { hasText: CARD_NAME }).first();
  await card.scrollIntoViewIfNeeded();
  await card.click();
  await sleep(250);
}
async function enterBattle(page, difficultyLabel) {
  if (difficultyLabel) { await page.getByRole('button', { name: new RegExp(difficultyLabel) }).first().click(); await sleep(120); }
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 10000 });
}
async function setHidden(page, hidden) {
  await page.evaluate((h) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
}

const PRIMARY_RE = /^(보스 변경|패치노트|설정|보스전 도전|전투 시작|계속하기|공격!|타이틀로|다시 도전|연습 시작|패턴 연습|패치노트 닫기|설정 닫기|쉬움|보통|어려움|불가능|무한|기록 없이)/;
function analyzeState(stateId, m, opts = {}) {
  check(`[${stateId}] 가로 넘침 0`, m.viewport.overflowX <= 0, m.viewport);
  if (opts.expectedW) check(`[${stateId}] 레이아웃 뷰포트 확장 없음(${opts.expectedW}px)`, m.viewport.W === opts.expectedW, { innerWidth: m.viewport.W, expected: opts.expectedW });
  const off = m.buttons.filter((b) => b.offscreenX);
  check(`[${stateId}] 버튼 화면 밖(x) 0`, off.length === 0, off);
  const clippedBtn = m.buttons.filter((b) => b.clipped);
  check(`[${stateId}] 버튼 텍스트 잘림 0`, clippedBtn.length === 0, clippedBtn);
  const smallPrimary = m.buttons.filter((b) => PRIMARY_RE.test(b.text) && !b.meets44);
  check(`[${stateId}] 주요 터치 목표 44×44 이상`, smallPrimary.length === 0, smallPrimary);
  check(`[${stateId}] 텍스트 잘림 0`, m.clippedText.length === 0, m.clippedText.slice(0, 5));
  if (opts.arena && m.canvas) {
    check(`[${stateId}] 캔버스 속성 480×480 유지`, m.canvas.attrW === 480 && m.canvas.attrH === 480, m.canvas);
    const r = m.canvas.rect; check(`[${stateId}] 캔버스 정사각·뷰포트 안`, r && Math.abs(r.w - r.h) <= 1 && r.x >= -0.5 && r.right <= m.viewport.W + 0.5, r);
  }
  if (!opts.noOverlapCheck && (opts.arena || m.overlaps.length > 0)) check(`[${stateId}] 조이스틱·버튼·캔버스·텍스트 겹침 0`, m.overlaps.length === 0, m.overlaps.slice(0, 6));
  if (opts.noOverlapCheck) {
    report.checks.push({ name: `[${stateId}] 겹침 검사 생략(모달·안내 오버레이 상태)`, ok: true });
  }
}

try {
  // ── 세로 뷰포트별 상태 계측 ────────────────────────────────────────────────
  for (const vp of PORTRAITS) {
    const { context, page } = await newMobileContext(vp);
    try {
      // 1) 타이틀
      await toTitle(page);
      await selectTargetOnTitle(page);
      const title = await measure(page);
      report.states[`${vp.id}/title`] = title; analyzeState(`${vp.id}/title`, title, { expectedW: vp.w });
      await shot(page, `${vp.id}-01-title`);

      // 2) 패치노트 모달
      await page.getByRole('button', { name: /패치노트/ }).first().click();
      await page.getByRole('dialog').first().waitFor({ timeout: 5000 });
      await sleep(250);
      const notes = await measure(page);
      report.states[`${vp.id}/patchNotes`] = notes; analyzeState(`${vp.id}/patchNotes`, notes, { expectedW: vp.w });
      const closeBtn = page.getByRole('button', { name: '패치노트 닫기' }).first();
      const cb = await closeBtn.boundingBox().catch(() => null);
      check(`[${vp.id}/patchNotes] 닫기 버튼 44×44 이상`, Boolean(cb) && cb.width >= 43.5 && cb.height >= 43.5, cb);
      await shot(page, `${vp.id}-02-patch-notes`);
      await closeBtn.click();
      await sleep(200);

      // 3) 전투 — 공격 창(예고·카드)
      await enterBattle(page, '보통');
      await page.getByRole('button', { name: '전투 시작' }).click();
      await waitFor(page, (r) => r.overlay === 'bossTurn' && r.clock >= 10, 8000);
      await sleep(180);
      const battle = await measure(page);
      const readBoss = await read(page);
      battle.read = { overlay: readBoss?.overlay, clock: readBoss?.clock, stage: readBoss?.stage, card: readBoss?.card ?? null };
      report.states[`${vp.id}/battle-bossTurn`] = battle; analyzeState(`${vp.id}/battle-bossTurn`, battle, { arena: true, expectedW: vp.w });
      check(`[${vp.id}/battle-bossTurn] 전투 HUD·캔버스 표시`, battle.has.회피중 || (readBoss?.overlay === 'bossTurn'), { has: battle.has, read: battle.read });
      await shot(page, `${vp.id}-03-battle-bossturn`);

      // 4) 반격 창
      await waitFor(page, (r) => r.overlay === 'playerTurn', 12000);
      await sleep(180);
      const counter = await measure(page);
      report.states[`${vp.id}/battle-playerTurn`] = counter; analyzeState(`${vp.id}/battle-playerTurn`, counter, { arena: true, expectedW: vp.w });
      check(`[${vp.id}/battle-playerTurn] 공격! 버튼 표시·44px`, Boolean(counter.attack) && counter.has.공격, { attack: counter.attack });
      await shot(page, `${vp.id}-04-battle-playerturn`);

      // 5) 일시정지 오버레이
      await setHidden(page, true);
      await sleep(220);
      const paused = await measure(page);
      report.states[`${vp.id}/paused`] = paused; analyzeState(`${vp.id}/paused`, paused, { arena: true, expectedW: vp.w });
      check(`[${vp.id}/paused] 일시정지 오버레이·계속하기 표시`, paused.has.일시정지 && paused.buttons.some((b) => b.text.includes('계속하기')), paused.buttons.map((b) => b.text));
      await shot(page, `${vp.id}-05-paused`);
      await setHidden(page, false);
      await page.getByRole('button', { name: '계속하기' }).click();
      await sleep(200);

      if (TARGET === 'mirror') {
        // 6) 무한 HUD
        await page.getByRole('button', { name: '타이틀로' }).first().click();
        await sleep(250);
        await selectTargetOnTitle(page);
        await enterBattle(page, '무한');
        await page.getByRole('button', { name: '전투 시작' }).click();
        await waitFor(page, (r) => r.overlay === 'bossTurn' && r.clock >= 8, 8000);
        await sleep(180);
        const endless = await measure(page);
        report.states[`${vp.id}/endless`] = endless; analyzeState(`${vp.id}/endless`, endless, { arena: true, expectedW: vp.w });
        check(`[${vp.id}/endless] CYCLE·생존 HUD 표시`, endless.has.사이클 && endless.has.생존, endless.has);
        await shot(page, `${vp.id}-06-endless`);
        await page.getByRole('button', { name: '타이틀로' }).first().click();
        await sleep(200);
        await page.getByRole('button', { name: /기록 없이 나가기/ }).first().click();
        await sleep(300);

        // 7) 연습 HUD
        await page.getByRole('button', { name: /패턴 연습/ }).first().click();
        await page.getByText('패턴 연습', { exact: false }).first().waitFor({ timeout: 5000 });
        await page.locator('button', { hasText: '미러' }).first().click();
        await sleep(250);
        await page.getByRole('button', { name: /기본형/ }).click();
        await page.getByRole('button', { name: '연습 시작' }).click();
        await waitFor(page, (r) => r.overlay === 'bossTurn' && r.clock >= 8, 8000);
        await sleep(180);
        const practice = await measure(page);
        report.states[`${vp.id}/practice`] = practice; analyzeState(`${vp.id}/practice`, practice, { arena: true, expectedW: vp.w });
        check(`[${vp.id}/practice] 연습 HUD 표시`, practice.has.연습, practice.has);
        await shot(page, `${vp.id}-07-practice`);
      }
      check(`${vp.id} 콘솔·페이지 오류 0`, page._errors.length === 0, page._errors.slice(0, 3));
    } finally {
      await context.close();
    }
  }

  // ── 승리·재도전 오버레이 (가장 작은 320×568) ──────────────────────────────
  {
    const vp = PORTRAITS[0];
    const { context, page } = await newMobileContext(vp);
    try {
      await toTitle(page);
      await selectTargetOnTitle(page);
      await enterBattle(page, '보통');
      await page.getByRole('button', { name: '전투 시작' }).click();
      const t0 = Date.now();
      let end = null;
      while (Date.now() - t0 < 80000) {
        const r = await read(page);
        if (!r) break;
        if (r.overlay === 'victory' || r.overlay === 'defeat') { end = r; break; }
        if (r.overlay === 'playerTurn') { await sleep(180); await page.keyboard.press('Space'); await sleep(160); }
        else await sleep(60);
      }
      await sleep(300);
      const victory = await measure(page);
      victory.read = end;
      report.victory = victory; analyzeState('320x568/victory', victory, { arena: true, expectedW: vp.w });
      const retry = victory.buttons.find((b) => b.text.includes('다시 도전'));
      check('320x568/victory 결과 오버레이 표시', end?.overlay === 'victory' || end?.overlay === 'defeat', end?.overlay);
      check('320x568/victory 다시 도전·타이틀로 버튼 44px', Boolean(retry) && retry.meets44 && victory.buttons.some((b) => b.text === '타이틀로' && b.meets44), victory.buttons.map((b) => ({ t: b.text, w: b.w, h: b.h })));
      await shot(page, `320x568-08-victory`);
      if (retry) {
        await page.getByRole('button', { name: '다시 도전' }).click();
        await sleep(300);
        const intro = await measure(page);
        report.states['320x568/retry-intro'] = intro; analyzeState('320x568/retry-intro', intro, { arena: true, expectedW: vp.w });
        await shot(page, `320x568-09-retry-intro`);
      }
      check('320x568 콘솔·페이지 오류 0(승리·재도전)', page._errors.length === 0, page._errors.slice(0, 3));
    } finally { await context.close(); }
  }

  // ── 가로 568×320 · 640×360: 세로 안내 잠금 ────────────────────────────────
  for (const vp of LANDSCAPES) {
    const { context, page } = await newMobileContext(PORTRAITS[5]); // 세로에서 전투 시작 후 가로로 회전
    try {
      await toTitle(page);
      await selectTargetOnTitle(page);
      await enterBattle(page, '보통');
      await page.getByRole('button', { name: '전투 시작' }).click();
      await waitFor(page, (r) => r.overlay === 'bossTurn' && r.clock >= 5, 5000);
      await page.setViewportSize({ width: vp.w, height: vp.h });
      await sleep(600);
      const m = await measure(page);
      report.landscapes[vp.id] = m; analyzeState(`${vp.id}/landscape`, m, { expectedW: vp.w, noOverlapCheck: true });
      check(`[${vp.id}/landscape] 세로 화면 안내 표시`, m.has.세로안내, m.has);
      await shot(page, `${vp.id}-10-landscape`);
      check(`${vp.id} 콘솔·페이지 오류 0`, page._errors.length === 0, page._errors.slice(0, 3));
    } finally { await context.close(); }
  }
} catch (error) {
  report.error = String(error?.stack ?? error);
  check('QA 실행 완료', false, String(error?.message ?? error));
} finally {
  report.passed = passed; report.failed = failed;
  writeFileSync(join(OUT, 'result.json'), JSON.stringify(report, null, 2));
  await browser.close();
  server.close();
}
console.log(`\n${failed === 0 ? '✓' : '✗'} smallMobileQa[${TARGET}] 통과 ${passed} / 실패 ${failed}`);
if (failed > 0) process.exit(1);
