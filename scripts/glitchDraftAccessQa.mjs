/**
 * P2-2 Glitch 불가능 초안 접근 차단 QA (2026-12-22, 로컬 dist, CMD-20261222-001).
 * 실행:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   QA_OUT=docs/data/p22-glitch-draft-20261222 node scripts/glitchDraftAccessQa.mjs
 *
 * 확인: 타이틀에서 글리치 선택 시 난이도는 쉬움/보통/어려움 3종뿐(불가능·무한·패턴 연습 없음),
 *       지원 3난이도 전투 창 길이 450/450/480(불가능 초안 540은 실행 경로 없음),
 *       URL 파라미터(?playtest=glitch 등)로 초안·전투 직접 진입 불가.
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4361);
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'p22-glitch-draft-20261222');
const ROOT = join(process.cwd(), 'dist');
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

const report = { startedAt: new Date().toISOString(), checks: [] };
let passed = 0; let failed = 0;
function check(name, ok, detail) {
  if (ok) passed += 1; else failed += 1;
  report.checks.push({ name, ok, ...(detail === undefined ? {} : { detail }) });
  console.log(`${ok ? '✓' : '✗'} ${name}${ok || detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 240)}`}`);
}

const server = await startServer();
const browser = await chromium.launch({ headless: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(OUT, { recursive: true });

const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await context.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
const read = () => page.evaluate(() => window.__glitchBattle?.read?.() ?? null);
async function waitFor(pred, timeout = 8000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) { const r = await read(); if (r && pred(r)) return r; await sleep(50); }
  return await read();
}

try {
  const base = `http://127.0.0.1:${PORT}/BBS/`;
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: /보스 변경/ }).click();
  const card = page.locator('button', { hasText: '글리치' }).first();
  await card.scrollIntoViewIfNeeded(); await card.click(); await sleep(250);

  const visibleButtons = await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0; }).map((b) => b.innerText.trim().replace(/\s+/g, ' ').slice(0, 30)));
  const has = (re) => visibleButtons.some((t) => re.test(t));
  report.titleButtons = visibleButtons;
  check('글리치 난이도: 쉬움 표시', has(/^쉬움/));
  check('글리치 난이도: 보통 표시', has(/^보통/));
  check('글리치 난이도: 어려움 표시', has(/^어려움/));
  check('글리치 난이도: 불가능 없음(초안 차단)', !has(/불가능/));
  check('글리치 난이도: 무한 없음', !has(/무한/));
  check('글리치: 패턴 연습 버튼 없음', !has(/패턴 연습/));
  await page.screenshot({ path: join(OUT, '01-title-glitch-difficulties.png') });

  // 지원 3난이도 실행 — 창 길이 450/450/480(초안 540 아님)
  for (const [label, wantWindow] of [['쉬움', 450], ['보통', 450], ['어려움', 480]]) {
    await page.getByRole('button', { name: new RegExp(label) }).first().click(); await sleep(120);
    await page.getByRole('button', { name: /보스전 도전/ }).click();
    await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 10000 });
    await page.getByRole('button', { name: '전투 시작' }).click();
    const r = await waitFor((x) => x.overlay === 'bossTurn' && x.clock >= 2, 6000);
    check(`${label} 전투 진입·창 ${wantWindow}f(초안 540 아님)`, r?.overlay === 'bossTurn' && r?.window === wantWindow, r);
    await page.getByRole('button', { name: '타이틀로' }).first().click();
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 10000 });
    await sleep(250);
    await page.getByRole('button', { name: /보스 변경/ }).click();
    await page.locator('button', { hasText: '글리치' }).first().click(); await sleep(200);
  }

  // URL 파라미터로 초안·전투 직접 진입 시도 → 타이틀 유지·글리치 훅 없음
  const urlCases = ['?playtest=glitch', '?playtest=glitch-impossible', '?playtest=impossible', '?difficulty=impossible', '?boss=glitch&difficulty=impossible', '?mode=impossible'];
  for (const q of urlCases) {
    await page.goto(`${base}${q}`, { waitUntil: 'networkidle' });
    await sleep(300);
    const body = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
    const hook = await page.evaluate(() => Boolean(window.__glitchBattle));
    const title = body.includes('CLOCK TOWER') && (body.includes('보스 변경') || body.includes('보스 선택'));
    check(`URL ${q}: 타이틀 유지·글리치 전투 직접 진입 0`, title && !hook, { title, hook });
  }
  check('브라우저 콘솔·페이지 오류 0', errors.length === 0, errors.slice(0, 3));
} catch (e) {
  report.error = String(e?.stack ?? e);
  check('QA 실행 완료', false, String(e?.message ?? e));
} finally {
  report.passed = passed; report.failed = failed;
  writeFileSync(join(OUT, 'result.json'), JSON.stringify(report, null, 2));
  await browser.close();
  server.close();
}
console.log(`\n${failed === 0 ? '✓' : '✗'} glitchDraftAccessQa 통과 ${passed} / 실패 ${failed}`);
if (failed > 0) process.exit(1);
