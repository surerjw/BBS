/**
 * Mirror Beta 6.0.0 방치(무입력) 생존 실측 (2026-12-21).
 * - 일반 불가능: 미러 → 불가능 → 전투 시작 후 아무 입력 없이(반격도 안 함) 하트/HP 변화 추적.
 * - 최종 폭주 연습(?playtest=mirror-rampage): 아무 입력 없이 24초 폭주에서 하트 변화 추적.
 * 게임 코드 무변경 · 로컬 dist만 사용 · DB 무접촉.
 *
 * 실행: PLAYWRIGHT_BROWSERS_PATH=... LD_LIBRARY_PATH=... QA_OUT=... node scripts/mirrorIdleProbe.mjs
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4196);
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'mirror-6121');
const ROOT = join(process.cwd(), 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };

function startServer() {
  const server = createServer((req, res) => {
    const url = (req.url ?? '/').split('?')[0];
    const withoutBase = url.startsWith('/BBS/') ? url.slice('/BBS'.length) : url;
    const rel = normalize(decodeURIComponent(withoutBase === '/' || withoutBase === '' ? '/index.html' : withoutBase)).replace(/^\/+/, '');
    const file = join(ROOT, rel);
    readFile(file).then((data) => { res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' }); res.end(data); })
      .catch(() => { if (extname(file)) { res.writeHead(404); res.end('not found'); } else { readFile(join(ROOT, 'index.html')).then((d) => { res.writeHead(200, { 'content-type': MIME['.html'] }); res.end(d); }).catch(() => { res.writeHead(404); res.end('nf'); }); } });
  });
  return new Promise((resolve) => server.listen(PORT, '127.0.0.1', () => resolve(server)));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = { startedAt: new Date().toISOString(), runs: {}, consoleErrors: [] };
const server = await startServer();
const browser = await chromium.launch({ headless: true });

async function newPage() {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !/status of 404/.test(m.text())) report.consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => report.consoleErrors.push(String(e)));
  return { context, page };
}
const hearts = (page) => page.locator('span.text-rose-500', { hasText: '♥' }).count();
const read = (page) => page.evaluate(() => window.__mirrorBattle?.read?.() ?? null);

/** 입력 없이 종료(승리/패배/제한시간)까지 상태 변화를 기록한다. */
async function traceIdle(page, capMs) {
  const t0 = Date.now();
  const events = [];
  let lastHp = null; let lastStage = null; let lastOverlay = null; let lastHearts = null; let lastRampage = null;
  let final = null;
  while (Date.now() - t0 < capMs) {
    const st = await read(page);
    if (!st) { await sleep(100); continue; }
    const t = Date.now() - t0;
    const h = await hearts(page);
    if (st.stage !== lastStage) { events.push({ t, type: 'stage', stage: st.stage, clock: st.clock }); lastStage = st.stage; }
    if (st.hp !== lastHp) { if (lastHp !== null) events.push({ t, type: 'hp', from: lastHp, to: st.hp, stage: st.stage, clock: st.clock, hearts: h }); lastHp = st.hp; }
    if (h !== lastHearts) { if (lastHearts !== null) events.push({ t, type: 'hearts', from: lastHearts, to: h }); lastHearts = h; }
    if (st.overlay !== lastOverlay) { events.push({ t, type: 'overlay', from: lastOverlay, to: st.overlay, stage: st.stage, clock: st.clock }); lastOverlay = st.overlay; }
    if (st.rampage !== undefined && st.rampage !== lastRampage) { events.push({ t, type: 'rampage', rampage: st.rampage, stage: st.stage, clock: st.clock }); lastRampage = st.rampage; }
    if (st.overlay === 'victory' || st.overlay === 'defeat') { final = st; break; }
    final = st;
    await sleep(120);
  }
  return { events, final, hearts: await hearts(page), durationMs: Date.now() - t0 };
}

try {
  mkdirSync(OUT, { recursive: true });

  // 1) 불가능 4단계 방치(반격도 하지 않음) — 패배 또는 반격 창 반복을 관찰
  {
    const { context, page } = await newPage();
    await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
    await page.getByRole('button', { name: /보스 변경/ }).click();
    await page.locator('button', { hasText: '미러' }).first().click();
    await page.getByRole('button', { name: /불가능/ }).first().click();
    await page.getByRole('button', { name: /보스전 도전/ }).click();
    await page.getByRole('button', { name: '전투 시작' }).click();
    await page.getByText(/회피 중/).first().waitFor({ timeout: 10000 });
    report.runs.impossibleIdle = await traceIdle(page, 150000);
    await context.close();
  }

  // 2) ?playtest=mirror-rampage 방치 — 24초 폭주 종료 후 마지막 반격 창까지
  {
    const { context, page } = await newPage();
    await page.goto(`http://127.0.0.1:${PORT}/BBS/?playtest=mirror-rampage`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 15000 });
    await page.getByRole('button', { name: '전투 시작' }).click();
    await page.getByText(/폭주 준비/).first().waitFor({ timeout: 10000 });
    report.runs.rampageIdle = await traceIdle(page, 60000);
    report.runs.rampageIdle.lastAttackButtonVisible = await page.getByRole('button', { name: '공격!' }).isVisible().catch(() => false);
    await context.close();
  }
} catch (error) {
  report.error = String(error?.stack ?? error);
} finally {
  writeFileSync(join(OUT, 'idle-probe.json'), JSON.stringify(report, null, 2));
  await browser.close();
  server.close();
}
console.log(JSON.stringify({
  error: report.error ?? null,
  consoleErrors: report.consoleErrors,
  impossibleIdleSummary: { final: report.runs.impossibleIdle?.final, hearts: report.runs.impossibleIdle?.hearts, durationMs: report.runs.impossibleIdle?.durationMs, damage: report.runs.impossibleIdle?.events.filter((e) => e.type === 'hp') },
  rampageIdleSummary: { final: report.runs.rampageIdle?.final, hearts: report.runs.rampageIdle?.hearts, durationMs: report.runs.rampageIdle?.durationMs, damage: report.runs.rampageIdle?.events.filter((e) => e.type === 'hp' || e.type === 'stage' || e.type === 'overlay').slice(0, 40), lastAttackButtonVisible: report.runs.rampageIdle?.lastAttackButtonVisible },
}, null, 2));
