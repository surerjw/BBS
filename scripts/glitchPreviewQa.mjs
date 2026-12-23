/**
 * Glitch 1차 Vercel Preview 검증 (실제 배포 Preview URL, Playwright).
 *
 * 실행:
 *   QA_STATE=/workspace/tmp-glitch-sso/sso.json node scripts/glitchPreviewQa.mjs
 * 환경:
 *   QA_URL(기본 https://bbs-chrono-git-glitch-v1-surerjw.vercel.app/)
 *   QA_OUT(기본 docs/data/glitch-preview-20261221)
 *   QA_STATE(Vercel Deployment Protection SSO 쿠키 storageState — 저장소에 커밋하지 않음)
 *
 * 검증: 타이틀/보스 선택 글리치 · 난이도 3종 · PC 보통 전투 진행(카드·반격·승/패) ·
 *       모바일 진입·일시정지·넘침 · 콘솔/페이지 오류 0 · 실패 요청 0 · DB 쓰기 0.
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const TARGET_URL = process.env.QA_URL ?? 'https://bbs-chrono-git-glitch-v1-surerjw.vercel.app/';
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'glitch-preview-20261221');
const STATE = process.env.QA_STATE;
const ORIGIN = new URL(TARGET_URL).origin;
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

const report = {
  startedAt: new Date().toISOString(),
  url: TARGET_URL,
  title: null,
  runs: [],
  shots: [],
  consoleErrors: [],
  expectedNonFatal: [],
  pageErrors: [],
  failedRequests: [],
  dbWrites: [],
  restRequests: [],
  allDbTableWrites: [],
};

const browser = await chromium.launch({ headless: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function newPage(kind) {
  const context = await browser.newContext(kind === 'mobile'
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA_ANDROID, storageState: STATE }
    : { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1, storageState: STATE });
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => report.pageErrors.push(String(e)));
  page.on('requestfailed', (req) => {
    const u = req.url();
    const err = req.failure()?.errorText ?? '';
    if (req.method() === 'HEAD' && u.replace(/\/$/, '') === ORIGIN && err === 'net::ERR_ABORTED') { report.expectedNonFatal.push(`HEAD ${ORIGIN}/ · ERR_ABORTED(탐색 중 취소)`); return; }
    if (!u.includes('/audio/')) report.failedRequests.push(`${req.method()} ${u} · ${err}`);
  });
  page.on('response', (res) => {
    const u = res.url();
    const method = res.request().method();
    if (u.includes('/rest/v1/')) {
      report.restRequests.push(`${method} ${u.replace(ORIGIN, '')} → ${res.status()}`);
      if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) report.allDbTableWrites.push(`${method} ${u.replace(ORIGIN, '')} → ${res.status()}`);
    }
    if (u.includes('/audio/') && res.status() === 404) { report.expectedNonFatal.push(`404 ${u.replace(ORIGIN, '')} (미구현 BGM — mirror.mp3 폴백)`); return; }
    if (res.status() >= 400 && !u.includes('/audio/') && !u.endsWith('favicon.svg') && !u.includes('vercel.live')) {
      report.failedRequests.push(`${method} ${u.replace(ORIGIN, '')} → ${res.status()}`);
    }
  });
  return { context, page };
}
async function shot(page, name) {
  const file = join(OUT, `${name}.png`);
  await page.screenshot({ path: file, fullPage: false });
  report.shots.push({ name, file });
}
const read = (page) => page.evaluate(() => window.__glitchBattle?.read?.() ?? null);

async function openGlitch(page, difficultyLabel) {
  await page.goto(TARGET_URL, { waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 20000 });
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await page.locator('button', { hasText: '글리치' }).first().click();
  await page.waitForTimeout(300);
  const difficulties = await page.evaluate(() => Array.from(document.querySelectorAll('button'))
    .map((b) => (b.textContent ?? '').replace(/\s+/g, ' ').trim())
    .filter((t) => /^(쉬움|보통|어려움|불가능|무한)/.test(t)));
  if (difficultyLabel) {
    await page.getByRole('button', { name: new RegExp(difficultyLabel) }).first().click();
    await page.getByRole('button', { name: /보스전 도전/ }).click();
    await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 10000 });
  }
  return difficulties;
}

async function playThrough(page, kind, label, difficultyLabel, capMs = 80000) {
  const run = { label, kind, difficultyLabel, events: [], cards: [], screenshotsByStage: [], counters: 0, result: null };
  run.difficulties = await openGlitch(page, difficultyLabel);
  await shot(page, `${label}-00-intro`);
  await page.getByRole('button', { name: '전투 시작' }).click();
  await page.getByText(/회피 중/).first().waitFor({ timeout: 10000 });
  const started = Date.now();
  let lastStage = 0; let lastOverlay = null; let lastCard = null; let fps = null; let counterDone = false;
  const stageShotDone = new Set();
  while (Date.now() - started < capMs) {
    const st = await read(page);
    if (!st) { await sleep(80); continue; }
    const t = Date.now() - started;
    if (st.stage !== lastStage) { lastStage = st.stage; run.events.push({ t, type: 'stage', stage: st.stage }); }
    if (st.overlay !== lastOverlay) { run.events.push({ t, type: 'overlay', from: lastOverlay, to: st.overlay, stage: st.stage }); lastOverlay = st.overlay; }
    if (st.card !== lastCard) { if (st.card) run.cards.push({ stage: st.stage, card: st.card, t, clock: st.clock }); lastCard = st.card; }
    if (st.overlay === 'victory' || st.overlay === 'defeat') {
      run.result = st.overlay; run.final = { stage: st.stage, clock: st.clock };
      await sleep(300); await shot(page, `${label}-99-${st.overlay}`); break;
    }
    if (st.overlay === 'bossTurn' && st.clock < 42 && st.clock > 2 && !stageShotDone.has(st.stage)) {
      stageShotDone.add(st.stage);
      await shot(page, `${label}-stage${st.stage}-card`);
      run.screenshotsByStage.push(st.stage);
    } else if (st.overlay === 'bossTurn' && st.clock > 60 && st.clock < 140 && !stageShotDone.has(`${st.stage}-b`)) {
      stageShotDone.add(`${st.stage}-b`);
      await shot(page, `${label}-stage${st.stage}-attack`);
    }
    if (!fps && t > 1200) fps = await page.evaluate(async () => new Promise((resolve) => {
      let last = performance.now(); let count = 0; const deltas = [];
      const step = () => { const now = performance.now(); if (count > 0) deltas.push(now - last); last = now; count += 1;
        if (count < 90) requestAnimationFrame(step);
        else { const avg = deltas.reduce((s, d) => s + d, 0) / Math.max(1, deltas.length); resolve({ avgMs: Number(avg.toFixed(2)), fps: Number((1000 / avg).toFixed(1)) }); } };
      requestAnimationFrame(step);
    }));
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
    if (kind === 'pc' && st.overlay === 'bossTurn' && Math.floor(t / 500) % 2 === 0) await page.keyboard.down('ArrowLeft');
    else if (kind === 'pc') await page.keyboard.up('ArrowLeft');
    await sleep(60);
  }
  if (kind === 'pc') await page.keyboard.up('ArrowLeft').catch(() => {});
  if (!run.result) run.result = 'timeout';
  run.fps = fps;
  run.durationMs = Date.now() - started;
  return run;
}

try {
  mkdirSync(OUT, { recursive: true });

  // 타이틀·글리치 선택·난이도 3종
  {
    const { context, page } = await newPage('pc');
    await page.goto(TARGET_URL, { waitUntil: 'networkidle' });
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 20000 });
    report.title = {
      version: await page.locator('span', { hasText: /Beta \d+\.\d+\.\d+/ }).last().textContent().catch(() => ''),
      difficulties: await openGlitch(page, null),
      practiceHidden: !(await page.evaluate(() => document.body.innerText.includes('패턴 연습'))),
    };
    await shot(page, '01-title-glitch-selected');
    await context.close();
  }

  // PC 보통 전투 한 판
  {
    const { context, page } = await newPage('pc');
    report.runs.push(await playThrough(page, 'pc', 'pc-normal', '보통'));
    await context.close();
  }

  // 모바일 진입·레이아웃·일시정지
  {
    const { context, page } = await newPage('mobile');
    const run = { label: 'pause-layout-mobile' };
    run.difficulties = await openGlitch(page, '보통');
    await page.getByRole('button', { name: '전투 시작' }).click();
    await page.getByText(/회피 중/).first().waitFor({ timeout: 10000 });
    await sleep(600);
    run.layout = await page.evaluate(() => {
      const doc = document.documentElement;
      const canvas = document.querySelector('canvas');
      const r = canvas?.getBoundingClientRect();
      return { scrollWidth: doc.scrollWidth, clientWidth: doc.clientWidth, overflowX: doc.scrollWidth > doc.clientWidth, canvas: r ? { w: Math.round(r.width), h: Math.round(r.height) } : null };
    });
    await shot(page, 'mobile-01-battle');
    await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
    await sleep(300);
    run.pausedOverlay = await page.getByText('일시정지').first().isVisible().catch(() => false);
    const before = await read(page);
    await sleep(1000);
    const during = await read(page);
    run.clockFrozen = Boolean(before && during && before.clock === during.clock);
    await shot(page, 'mobile-02-paused');
    await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });
    await page.getByRole('button', { name: '계속하기' }).click();
    await sleep(500);
    const after = await read(page);
    run.resumed = Boolean(after && after.overlay === 'bossTurn');
    await context.close();
    report.runs.push(run);
  }
} catch (error) {
  report.error = String(error?.stack ?? error);
} finally {
  await browser.close();
  report.finishedAt = new Date().toISOString();
  writeFileSync(join(OUT, 'result.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
}

const audio404 = report.expectedNonFatal.filter((x) => x.startsWith('404 ')).length;
const realConsoleErrors = [...report.consoleErrors];
for (let i = 0; i < audio404; i += 1) {
  const idx = realConsoleErrors.findIndex((t) => /status of 404/.test(t));
  if (idx >= 0) realConsoleErrors.splice(idx, 1);
}
const pcRuns = report.runs.filter((r) => r.events);
const sawCard = pcRuns.some((r) => r.cards.length > 0);
const reachedStage2 = pcRuns.some((r) => r.events.some((e) => e.type === 'stage' && e.stage >= 2));
const terminal = pcRuns.some((r) => r.result === 'victory' || r.result === 'defeat');
const diffs = report.title?.difficulties ?? [];
const diffOk = diffs.length === 3 && diffs.some((d) => d.startsWith('쉬움')) && diffs.some((d) => d.startsWith('보통')) && diffs.some((d) => d.startsWith('어려움'));
const ok = !report.error && realConsoleErrors.length === 0 && report.pageErrors.length === 0 && report.failedRequests.length === 0
  && report.allDbTableWrites.length === 0 && sawCard && reachedStage2 && terminal && diffOk && report.title?.practiceHidden === true;
console.log(JSON.stringify({
  ok,
  error: report.error ?? null,
  title: report.title,
  consoleErrors: realConsoleErrors,
  consoleErrorsRaw: report.consoleErrors,
  expectedNonFatal: report.expectedNonFatal,
  pageErrors: report.pageErrors,
  failedRequests: report.failedRequests,
  dbWrites: report.allDbTableWrites,
  restRequests: report.restRequests,
  runs: report.runs.map((r) => ({
    label: r.label, result: r.result ?? null, durationMs: r.durationMs ?? null, counters: r.counters ?? null,
    difficulties: r.difficulties ?? null,
    cards: r.cards ?? null,
    stages: r.events ? [...new Set(r.events.filter((e) => e.type === 'stage').map((e) => e.stage))] : null,
    fps: r.fps ?? null, layout: r.layout ?? null, pausedOverlay: r.pausedOverlay ?? null, clockFrozen: r.clockFrozen ?? null, resumed: r.resumed ?? null,
  })),
  shots: report.shots.length,
}, null, 2));
process.exit(ok ? 0 : 1);
