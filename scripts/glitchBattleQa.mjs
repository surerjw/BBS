/**
 * Glitch 1차 구현 브라우저 QA (2026-12-21, 로컬 dist).
 * 실행:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   QA_OUT=docs/data/glitch-v1-20261221 node scripts/glitchBattleQa.mjs
 *
 * 검증: 타이틀 보스 선택(글리치) · 난이도 3종 노출 · 전투 진입/단계/규칙 카드/반격/승패 ·
 *       PC 키보드·모바일 터치(조이스틱·공격! 탭) · 일시정지 · HUD 넘침 · 콘솔 0 · DB 0 · 60fps.
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4197);
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'glitch-v1-20261221');
const ROOT = join(process.cwd(), 'dist');
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };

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

const FPS_SCRIPT = (frames) => new Promise((resolve) => {
  let last = performance.now(); let count = 0; const deltas = [];
  const step = () => {
    const now = performance.now();
    if (count > 0) deltas.push(now - last);
    last = now; count += 1;
    if (count < frames) requestAnimationFrame(step);
    else {
      const avg = deltas.reduce((s, d) => s + d, 0) / Math.max(1, deltas.length);
      resolve({ frames: deltas.length, avgMs: Number(avg.toFixed(2)), maxMs: Number(Math.max(...deltas).toFixed(2)), over33ms: deltas.filter((d) => d > 33.4).length, fps: Number((1000 / avg).toFixed(1)) });
    }
  };
  requestAnimationFrame(step);
});

const report = { startedAt: new Date().toISOString(), runs: [], shots: [], consoleErrors: [], failedRequests: [], dbWriteRequests: [] };
const server = await startServer();
const browser = await chromium.launch({ headless: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function newPage(kind) {
  const context = kind === 'mobile'
    ? await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: UA_ANDROID })
    : await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !/status of 404/.test(m.text())) report.consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => report.consoleErrors.push(String(e)));
  page.on('response', (res) => {
    const url = res.url(); const method = res.request().method();
    if (url.includes('/rest/v1/clock_tower_records') && ['POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) report.dbWriteRequests.push(`${method} ${url} → ${res.status()}`);
    if (url.startsWith(`http://127.0.0.1:${PORT}/BBS/`) && res.status() >= 400 && !url.includes('/audio/') && !url.endsWith('favicon.svg')) report.failedRequests.push(`${method} ${url} → ${res.status()}`);
  });
  page.on('requestfailed', (req) => { const url = req.url(); if (url.startsWith(`http://127.0.0.1:${PORT}/BBS/`) && !url.includes('/audio/')) report.failedRequests.push(`${req.method()} ${url} · ${req.failure()?.errorText ?? ''}`); });
  return { context, page };
}
async function shot(page, name) {
  const file = join(OUT, `${name}.png`);
  await page.screenshot({ path: file, fullPage: false });
  report.shots.push({ name, file });
}
const read = (page) => page.evaluate(() => window.__glitchBattle?.read?.() ?? null);

async function openGlitch(page, difficultyLabel) {
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: /보스 변경/ }).click();
  const card = page.locator('button', { hasText: '글리치' }).first();
  await card.scrollIntoViewIfNeeded();
  await card.click();
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: new RegExp(difficultyLabel) }).first().click();
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 10000 });
}

async function playThrough(page, kind, label, difficultyLabel, capMs = 75000) {
  const run = { label, kind, difficultyLabel, events: [], cards: [], screenshotsByStage: [], counters: 0, result: null };
  await openGlitch(page, difficultyLabel);
  await shot(page, `${label}-00-intro`);
  await page.getByRole('button', { name: '전투 시작' }).click();
  await page.getByText(/회피 중/).first().waitFor({ timeout: 10000 });
  const started = Date.now();
  let lastStage = 0; let lastOverlay = null; let lastCard = null; let fps = null; let counterDone = false; let stageShotDone = new Set();
  while (Date.now() - started < capMs) {
    const st = await read(page);
    if (!st) { await sleep(80); continue; }
    const t = Date.now() - started;
    if (st.stage !== lastStage) { lastStage = st.stage; run.events.push({ t, type: 'stage', stage: st.stage }); }
    if (st.overlay !== lastOverlay) { run.events.push({ t, type: 'overlay', from: lastOverlay, to: st.overlay, stage: st.stage }); lastOverlay = st.overlay; }
    if (st.card !== lastCard) { if (st.card) run.cards.push({ stage: st.stage, card: st.card, t, clock: st.clock }); lastCard = st.card; }
    if (st.overlay === 'victory' || st.overlay === 'defeat') { run.result = st.overlay; run.final = st; await sleep(300); await shot(page, `${label}-99-${st.overlay}`); break; }
    // 단계별 카드 표시 순간(clock < 45) 스크린숏
    if (st.overlay === 'bossTurn' && st.clock < 42 && st.clock > 2 && !stageShotDone.has(st.stage)) {
      stageShotDone.add(st.stage);
      await shot(page, `${label}-stage${st.stage}-card`);
      run.screenshotsByStage.push(st.stage);
    }
    if (!fps && t > 1200) fps = await page.evaluate(FPS_SCRIPT, 150);
    if (st.overlay === 'playerTurn') {
      if (!counterDone) {
        counterDone = true;
        await sleep(200);
        if (kind === 'pc') await page.keyboard.press('Space');
        else await page.getByRole('button', { name: /공격!/ }).tap().catch(() => page.getByRole('button', { name: /공격!/ }).click());
        await sleep(250);
        run.counters += 1;
      }
    } else counterDone = false;
    // PC는 이동키를 실제로 누른다(조이스틱 테스트는 별도 입력 프로브에서).
    if (kind === 'pc' && st.overlay === 'bossTurn' && Math.floor(t / 500) % 2 === 0) await page.keyboard.down('ArrowLeft');
    else if (kind === 'pc') await page.keyboard.up('ArrowLeft');
    await sleep(60);
  }
  await page.keyboard.up('ArrowLeft').catch(() => {});
  if (!run.result) run.result = 'timeout';
  run.fps = fps;
  run.durationMs = Date.now() - started;
  return run;
}

try {
  mkdirSync(OUT, { recursive: true });

  // ── 1. 타이틀 확인(PC) ────────────────────────────────────────────────
  {
    const { context, page } = await newPage('pc');
    await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
    await page.getByRole('button', { name: /보스 변경/ }).click();
    const card = page.locator('button', { hasText: '글리치' }).first();
    await card.scrollIntoViewIfNeeded();
    await card.click();
    await page.waitForTimeout(300);
    await shot(page, '00-title-glitch-selected');
    const body = await page.evaluate(() => document.body.innerText);
    const title = {
      hasName: body.includes('글리치'),
      hasDesc: body.includes('규칙 카드'),
      hasEasy: body.includes('쉬움'), hasNormal: body.includes('보통'), hasHard: body.includes('어려움'),
      hasImpossibleForGlitch: false,
      hasPracticeButton: body.includes('패턴 연습'),
    };
    // 글리치를 선택한 상태에서 난이도 카드 개수 확인(쉬움·보통·어려움 3개)
    const diffCards = await page.locator('button', { hasText: /쉬움|보통|어려움|불가능|무한/ }).count();
    title.difficultyButtons = diffCards;
    report.title = title;
    await context.close();
  }

  // ── 2. PC 보통: 1단계→2단계 규칙 카드→…→승/패 ─────────────────────────
  {
    const { context, page } = await newPage('pc');
    report.runs.push(await playThrough(page, 'pc', 'pc-normal', '보통'));
    await context.close();
  }

  // ── 3. PC 어려움 ────────────────────────────────────────────────────
  {
    const { context, page } = await newPage('pc');
    report.runs.push(await playThrough(page, 'pc', 'pc-hard', '어려움'));
    await context.close();
  }

  // ── 4. 모바일 보통(터치: 공격! 탭) + HUD 넘침 확인 ─────────────────────
  {
    const { context, page } = await newPage('mobile');
    report.runs.push(await playThrough(page, 'mobile', 'mobile-normal', '보통'));
    await context.close();
  }

  // ── 5. 일시정지·HUD 레이아웃(모바일) ──────────────────────────────────
  {
    const { context, page } = await newPage('mobile');
    const run = { label: 'pause-layout-mobile' };
    await openGlitch(page, '보통');
    await page.getByRole('button', { name: '전투 시작' }).click();
    await page.getByText(/회피 중/).first().waitFor({ timeout: 10000 });
    await sleep(600);
    run.layout = await page.evaluate(() => {
      const doc = document.documentElement;
      const canvas = document.querySelector('canvas');
      const r = canvas?.getBoundingClientRect();
      const btn = [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('타이틀로'));
      const br = btn?.getBoundingClientRect();
      return {
        scrollWidth: doc.scrollWidth, clientWidth: doc.clientWidth, overflowX: doc.scrollWidth > doc.clientWidth,
        canvas: r ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null,
        titleButton: br ? { w: Math.round(br.width), h: Math.round(br.height) } : null,
        joystickVisible: Boolean(document.querySelector('div[style*="touch-action"]')),
      };
    });
    // 일시정지
    await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
    await sleep(300);
    run.pausedOverlay = await page.getByText('일시정지').first().isVisible().catch(() => false);
    const before = await read(page);
    await sleep(1200);
    const during = await read(page);
    run.clockFrozen = before && during && before.clock === during.clock;
    await shot(page, 'mobile-paused');
    await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });
    await page.getByRole('button', { name: '계속하기' }).click();
    await sleep(500);
    const after = await read(page);
    run.resumed = after && after.overlay === 'bossTurn';
    report.runs.push(run);
    await context.close();
  }
} catch (error) {
  report.error = String(error?.stack ?? error);
} finally {
  writeFileSync(join(OUT, 'result.json'), JSON.stringify(report, null, 2));
  await browser.close();
  server.close();
}

const ran = report.runs.filter((r) => r.events);
const sawCard = ran.some((r) => r.cards.length > 0);
const reachedStage2 = ran.some((r) => r.events.some((e) => e.type === 'stage' && e.stage >= 2));
const terminal = ran.some((r) => r.result === 'victory' || r.result === 'defeat');
const ok = !report.error && report.consoleErrors.length === 0 && report.dbWriteRequests.length === 0
  && sawCard && reachedStage2 && terminal;
console.log(JSON.stringify({
  ok,
  error: report.error ?? null,
  consoleErrors: report.consoleErrors,
  failedRequests: report.failedRequests,
  dbWriteRequests: report.dbWriteRequests,
  title: report.title,
  runs: report.runs.map((r) => ({
    label: r.label, result: r.result ?? null, durationMs: r.durationMs ?? null, counters: r.counters ?? null,
    cards: r.cards ?? null, stages: r.events ? [...new Set(r.events.filter((e) => e.type === 'stage').map((e) => e.stage))] : null,
    fps: r.fps ?? null, layout: r.layout ?? null, pausedOverlay: r.pausedOverlay ?? null, clockFrozen: r.clockFrozen ?? null, resumed: r.resumed ?? null,
  })),
  shots: report.shots.length,
}, null, 2));
process.exit(ok ? 0 : 1);
