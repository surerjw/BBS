/**
 * Glitch 1차 심화 QA — 브라우저(Playwright) (CMD-20261221-003, 2026-12-21)
 *
 * 실행:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   QA_OUT=docs/data/glitch-deep-qa-20261221 QA_SECTION=glitch node scripts/glitchDeepQa.mjs
 *   ... QA_SECTION=regression node scripts/glitchDeepQa.mjs
 *
 * glitch: PC 보통·어려움 + 모바일 보통 완주하며 카드 표시(clock<45/60) → 적용 중 배지(clock>=45/60) →
 *         반격 창 전환을 단계별로 캡처·기록. 카드-적용 시점 런타임 확인.
 * regression: 기존 보스 4종(크로노·기어 나이트·보이드·미러) PC/모바일 진입 스모크(콘솔 0·실패 요청 0·DB 0).
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4198);
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'glitch-deep-qa-20261221');
const SECTION = process.env.QA_SECTION ?? 'glitch';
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

const report = { section: SECTION, startedAt: new Date().toISOString(), runs: [], regression: [], shots: [], consoleErrors: [], failedRequests: [], dbWriteRequests: [] };
const server = await startServer();
const browser = await chromium.launch({ headless: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(OUT, { recursive: true });

async function newPage(kind) {
  const context = kind === 'mobile'
    ? await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA_ANDROID })
    : await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const issues = { consoleErrors: [], failedRequests: [], dbWriteRequests: [] };
  page.on('console', (m) => { if (m.type() === 'error' && !/status of 404/.test(m.text())) issues.consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => issues.consoleErrors.push(String(e)));
  page.on('response', (res) => {
    const url = res.url(); const method = res.request().method();
    if (url.includes('/rest/v1/clock_tower_records') && ['POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) issues.dbWriteRequests.push(`${method} ${url} → ${res.status()}`);
    if (url.startsWith(`http://127.0.0.1:${PORT}/BBS/`) && res.status() >= 400 && !url.includes('/audio/') && !url.endsWith('favicon.svg')) issues.failedRequests.push(`${method} ${url} → ${res.status()}`);
  });
  page.on('requestfailed', (req) => { const url = req.url(); if (url.startsWith(`http://127.0.0.1:${PORT}/BBS/`) && !url.includes('/audio/')) issues.failedRequests.push(`${req.method()} ${url} · ${req.failure()?.errorText ?? ''}`); });
  return { context, page, issues };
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

async function runGlitch(page, issues, kind, label, difficultyLabel, capMs = 85000) {
  const run = { label, kind, difficultyLabel, events: [], stageChecks: [], cards: [], shots: [], fps: null, result: null, counters: 0 };
  await openGlitch(page, difficultyLabel);
  await page.getByRole('button', { name: '전투 시작' }).click();
  await page.getByText(/회피 중/).first().waitFor({ timeout: 10000 });
  const started = Date.now();
  let lastStage = 0; let lastOverlay = null; let lastCard = null; let fps = null; let counterDone = false;
  const stageDone = new Set();
  while (Date.now() - started < capMs) {
    const st = await read(page);
    if (!st) { await sleep(60); continue; }
    const t = Date.now() - started;
    if (st.stage !== lastStage) { lastStage = st.stage; run.events.push({ t, type: 'stage', stage: st.stage }); }
    if (st.overlay !== lastOverlay) { run.events.push({ t, type: 'overlay', from: lastOverlay, to: st.overlay, stage: st.stage }); lastOverlay = st.overlay; }
    if (st.card !== lastCard) { if (st.card) run.cards.push({ stage: st.stage, card: st.card, t, clock: st.clock }); lastCard = st.card; }

    // 카드 표시 → 적용 중 배지 → 반격 창 시점을 단계마다 기록
    if (st.overlay === 'bossTurn') {
      const showFrames = st.card ? (difficultyLabel === '쉬움' ? 60 : 45) : 0;
      let chk = run.stageChecks.find((c) => c.stage === st.stage && c.window === st.window);
      if (!chk) { chk = { stage: st.stage, window: st.window, card: st.card, showFrames, samples: {} }; run.stageChecks.push(chk); }
      if (st.clock >= 4 && st.clock < showFrames && !chk.samples.cardShown) {
        chk.samples.cardShown = { clock: st.clock, card: st.card };
        const name = `${label}-s${st.stage}-card-${st.clock}f`;
        await shot(page, name); run.shots.push(name);
      }
      if (st.card && st.clock >= showFrames + 4 && !chk.samples.badgeShown) {
        chk.samples.badgeShown = { clock: st.clock, card: st.card };
        const name = `${label}-s${st.stage}-badge-${st.clock}f`;
        await shot(page, name); run.shots.push(name);
      }
    } else if (st.overlay === 'playerTurn') {
      let chk = run.stageChecks.find((c) => c.stage === st.stage && c.window === st.window);
      if (chk && !chk.samples.counterWindow) {
        chk.samples.counterWindow = { clock: st.clock, counterTimer: st.counterTimer, card: st.card };
        const name = `${label}-s${st.stage}-counter`;
        await shot(page, name); run.shots.push(name);
      }
    }
    if (st.overlay === 'victory' || st.overlay === 'defeat') {
      run.result = st.overlay; run.final = st;
      await sleep(250); await shot(page, `${label}-99-${st.overlay}`);
      break;
    }
    if (!fps && t > 1200) fps = await page.evaluate(FPS_SCRIPT, 150);
    if (st.overlay === 'playerTurn') {
      if (!counterDone) {
        counterDone = true;
        await sleep(180);
        if (kind === 'pc') await page.keyboard.press('Space');
        else await page.getByRole('button', { name: /공격!/ }).tap().catch(() => page.getByRole('button', { name: /공격!/ }).click());
        await sleep(220);
        run.counters += 1;
      }
    } else counterDone = false;
    // 실제 입력: PC는 좌우 키를 번갈아, 모바일은 조이스틱 영역을 누르고 있지 않으면 이동 없음(1차 QA와 같은 방식)
    if (kind === 'pc' && st.overlay === 'bossTurn') {
      const phase = Math.floor(t / 600) % 2;
      await page.keyboard.up('ArrowLeft').catch(() => {});
      await page.keyboard.up('ArrowRight').catch(() => {});
      await page.keyboard.down(phase === 0 ? 'ArrowLeft' : 'ArrowRight');
    } else if (kind === 'pc') {
      await page.keyboard.up('ArrowLeft').catch(() => {});
      await page.keyboard.up('ArrowRight').catch(() => {});
    }
    await sleep(55);
  }
  await page.keyboard.up('ArrowLeft').catch(() => {});
  await page.keyboard.up('ArrowRight').catch(() => {});
  if (!run.result) run.result = 'timeout';
  run.fps = fps;
  run.durationMs = Date.now() - started;
  run.issues = issues;
  return run;
}

const BOSSES = [
  { id: 'chrono', name: '크로노', waitText: /회피 중|보스/ },
  { id: 'gearknight', name: '기어 나이트', waitText: /회피 중|보스/ },
  { id: 'void', name: '보이드', waitText: /회피 중|보스/ },
  { id: 'mirror', name: '미러', waitText: /회피 중|보스/ },
];

try {
  if (SECTION === 'glitch') {
    for (const [kind, label, diff] of [['pc', 'pc-normal', '보통'], ['pc', 'pc-hard', '어려움'], ['mobile', 'mobile-normal', '보통']]) {
      const { context, page, issues } = await newPage(kind);
      const run = await runGlitch(page, issues, kind, label, diff);
      report.runs.push(run);
      await context.close();
    }
  } else if (SECTION === 'regression') {
    for (const kind of ['pc', 'mobile']) {
      for (const boss of BOSSES) {
        const { context, page, issues } = await newPage(kind);
        const entry = { kind, boss: boss.id, ok: false, steps: [] };
        try {
          await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
          await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
          await page.getByRole('button', { name: /보스 변경/ }).click();
          await page.getByText('보스 선택').waitFor({ timeout: 5000 });
          const card = page.locator('button', { hasText: boss.name }).first();
          await card.scrollIntoViewIfNeeded();
          await card.click();
          await page.waitForTimeout(250);
          await page.getByRole('button', { name: /보통/ }).first().click();
          await page.getByRole('button', { name: /보스전 도전/ }).click();
          await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 10000 });
          entry.steps.push('intro');
          await page.getByRole('button', { name: '전투 시작' }).click();
          await page.waitForTimeout(1500);
          entry.steps.push('battle-started');
          entry.overlayText = (await page.evaluate(() => document.body.innerText)).slice(0, 400);
          await shot(page, `reg-${kind}-${boss.id}`);
          entry.issues = issues;
          entry.ok = issues.consoleErrors.length === 0 && issues.failedRequests.length === 0 && issues.dbWriteRequests.length === 0;
        } catch (err) {
          entry.error = String(err?.message ?? err);
          entry.issues = issues;
        }
        report.regression.push(entry);
        await context.close();
      }
    }
  }
} catch (error) {
  report.error = String(error?.stack ?? error);
} finally {
  for (const r of report.runs) for (const c of r.issues.consoleErrors) report.consoleErrors.push(c);
  for (const r of report.regression) if (r.issues) { for (const c of r.issues.consoleErrors) report.consoleErrors.push(c); }
  writeFileSync(join(OUT, SECTION === 'glitch' ? 'glitch-runtime.json' : 'regression.json'), JSON.stringify(report, null, 2));
  await browser.close();
  server.close();
}

const okGlitch = SECTION === 'glitch' && !report.error && report.consoleErrors.length === 0 && report.dbWriteRequests.length === 0
  && report.runs.every((r) => (r.result === 'victory' || r.result === 'defeat') && r.stageChecks.length >= 4 && r.cards.length >= 1);
const okReg = SECTION === 'regression' && !report.error && report.regression.length === 8 && report.regression.every((r) => r.ok);
console.log(JSON.stringify({
  section: SECTION,
  ok: SECTION === 'glitch' ? okGlitch : okReg,
  error: report.error ?? null,
  consoleErrors: report.consoleErrors,
  runs: report.runs.map((r) => ({
    label: r.label, result: r.result, durationMs: r.durationMs, counters: r.counters, cards: r.cards, fps: r.fps,
    stageChecks: r.stageChecks.map((c) => ({ stage: c.stage, card: c.card, showFrames: c.showFrames, samples: c.samples })),
    shots: r.shots,
  })),
  regression: report.regression.map((r) => ({ kind: r.kind, boss: r.boss, ok: r.ok, steps: r.steps, error: r.error ?? null, issues: r.issues })),
}, null, 2));
process.exit((SECTION === 'glitch' ? okGlitch : okReg) ? 0 : 1);
