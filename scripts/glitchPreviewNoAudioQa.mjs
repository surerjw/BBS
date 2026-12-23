/**
 * Glitch 음원 제외·DB 무연결 보호 Preview 후보 스모크 QA (로컬 dist, Playwright).
 * 실행:
 *   PATH=/workspace/.node/node-v22.14.0-linux-x64/bin:$PATH \
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   QA_OUT=docs/data/glitch-preview-noaudio-20261223 node scripts/glitchPreviewNoAudioQa.mjs
 *
 * 확인:
 * - 타이틀 `Beta 6.2.1` + `Glitch v1 Preview · 테스트 후보` + `음원 제외 테스트 Preview (임시 BGM 폴백)`
 * - 패치노트 최상단 음원 제외 Preview 항목(glitch.mp3 제외·mirror.mp3 임시 폴백·SFX 7종 코드 합성 유지)
 * - 보스 선택 5종 + 글리치 선택 시 3난이도·미리보기 배지·음원 제외 배지
 * - Glitch 전투 진입·전투 진행(보통) → BGM은 mirror.mp3 200 1건, glitch.mp3 요청 0·404 0
 * - 요청 host는 로컬 서버(127.0.0.1)뿐 — 외부 도메인 0·*.supabase.co 0·/rest/v1 0
 * - 콘솔/페이지 오류 0·실패 요청 0
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4793);
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'glitch-preview-noaudio-20261223');
const ROOT = process.env.QA_DIST ?? join(process.cwd(), 'dist');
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

const report = {
  startedAt: new Date().toISOString(),
  checks: [],
  shots: [],
  consoleErrors: [],
  failedRequests: [],
  requestHosts: {},
  externalRequests: [],
  supabaseRequests: [],
  restRequests: [],
  audioResponses: [],
  glitchMp3Requests: [],
  audio404: [],
};
const server = await startServer();
const browser = await chromium.launch({ headless: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function check(name, ok, detail) {
  report.checks.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? '✓' : '✗'} ${name}${detail !== undefined ? ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`);
}

try {
  await mkdir(OUT, { recursive: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => report.consoleErrors.push(String(e)));
  page.on('request', (req) => {
    const url = req.url();
    let host = '(non-http)';
    try { host = new URL(url).host; } catch { /* data:, blob: etc. */ }
    report.requestHosts[host] = (report.requestHosts[host] ?? 0) + 1;
    if (host !== `127.0.0.1:${PORT}` && host !== '(non-http)') report.externalRequests.push(`${req.method()} ${url}`);
    if (url.includes('.supabase.co')) report.supabaseRequests.push(`${req.method()} ${url}`);
    if (url.includes('/rest/v1/')) report.restRequests.push(`${req.method()} ${url}`);
    if (url.endsWith('/audio/glitch.mp3')) report.glitchMp3Requests.push(`${req.method()} ${url}`);
  });
  page.on('response', (res) => {
    const url = res.url();
    if (url.includes('/audio/')) {
      report.audioResponses.push(`${new URL(url).pathname} → ${res.status()}`);
      if (res.status() === 404) report.audio404.push(url);
    }
    if (url.startsWith(`http://127.0.0.1:${PORT}/BBS/`) && res.status() >= 400 && !url.endsWith('favicon.svg')) report.failedRequests.push(`${res.request().method()} ${url} → ${res.status()}`);
  });
  page.on('requestfailed', (req) => {
    const url = req.url();
    if (url.startsWith(`http://127.0.0.1:${PORT}/BBS/`) && !url.includes('/rest/v1/')) report.failedRequests.push(`${req.method()} ${url} · ${req.failure()?.errorText ?? ''}`);
  });

  const shot = async (name) => { const file = join(OUT, `${name}.png`); await page.screenshot({ path: file, fullPage: false }); report.shots.push({ name, file }); };

  // ── 1. 타이틀 ────────────────────────────────────────────────────────────
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await sleep(400);
  const titleText = await page.locator('body').innerText();
  report.titleText = titleText.slice(0, 1400);
  check('타이틀 Beta 6.2.1 표기', titleText.includes('Beta 6.2.1'));
  check('타이틀 Glitch v1 Preview · 테스트 후보 식별 표기', titleText.includes('Glitch v1 Preview · 테스트 후보'));
  check('타이틀 음원 제외 테스트 Preview (임시 BGM 폴백) 표기', titleText.includes('음원 제외 테스트 Preview (임시 BGM 폴백)'));
  check('타이틀 DB 무연결 안내(테스트 Preview · 기록은 이 기기에만 저장됩니다)', titleText.includes('테스트 Preview · 기록은 이 기기에만 저장됩니다'));
  await shot('01-title');

  // ── 2. 패치노트 ──────────────────────────────────────────────────────────
  await page.getByRole('button', { name: /패치노트/ }).first().click();
  await sleep(400);
  const patchText = await page.locator('body').innerText();
  report.patchTextTop = patchText.slice(0, 2600);
  check('패치노트 최상단 Glitch v1 Preview 테스트 후보 항목', patchText.includes('Beta 6.2.1 — Glitch v1 Preview') && patchText.includes('테스트 후보') && patchText.includes('미출시'));
  check('패치노트 음원 제외 테스트 Preview (임시 BGM 폴백) 명시', patchText.includes('음원 제외 테스트 Preview (임시 BGM 폴백)') && patchText.includes('glitch.mp3') && patchText.includes('mirror.mp3'));
  check('패치노트 전용 효과음 7종 코드 합성 유지 명시', patchText.includes('전용 효과음 7종') && patchText.includes('코드 합성'));
  check('패치노트 라이브 Beta 6.2.1 기록 저장 안정성 항목 보존', patchText.includes('기록 저장 안정성 개선') && patchText.includes('여러 탭 동시 플레이 저장 경합 개선'));
  await shot('02-patch-notes');
  await page.getByRole('button', { name: '패치노트 닫기' }).click();
  await sleep(300);

  // ── 3. 보스 선택: 5종 로스터 + 글리치 ────────────────────────────────────
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await sleep(300);
  const rosterText = await page.locator('body').innerText();
  for (const name of ['크로노', '기어 나이트', '보이드', '미러', '글리치']) check(`보스 로스터에 ${name}`, rosterText.includes(name));
  const glitchCard = page.locator('button', { hasText: '글리치' }).first();
  await shot('03-boss-roster');
  await glitchCard.scrollIntoViewIfNeeded();
  await glitchCard.click();
  await sleep(350);
  const glitchMain = await page.locator('body').innerText();
  report.glitchSelectedText = glitchMain.slice(0, 2000);
  check('글리치 선택 시 미리보기 식별 문구', glitchMain.includes('Glitch v1 Preview · 테스트 후보 (미출시 · 기록은 로컬 저장만)'));
  check('글리치 선택 시 음원 제외 테스트 Preview (임시 BGM 폴백) 배지', glitchMain.includes('음원 제외 테스트 Preview (임시 BGM 폴백)'));
  check('글리치 난이도 쉬움·보통·어려움 3종', glitchMain.includes('쉬움') && glitchMain.includes('보통') && glitchMain.includes('어려움'));
  check('글리치 불가능·무한 없음', (await page.getByRole('button', { name: /불가능|무한/ }).count()) === 0);
  await shot('04-glitch-selected');

  // ── 4. Glitch 전투 진입(보통) → 전투 진행 + BGM 요청 검증 ────────────────
  await page.getByRole('button', { name: /보통/ }).first().click();
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 10000 });
  await shot('05-glitch-intro');
  await page.getByRole('button', { name: '전투 시작' }).click();
  await page.getByText(/회피 중/).first().waitFor({ timeout: 10000 });
  // 전투가 실제로 진행되는지(clock 증가·stage) + BGM 디코드 시간 확보
  let st = null;
  const start = Date.now();
  while (Date.now() - start < 6000) {
    st = await page.evaluate(() => window.__glitchBattle?.read?.() ?? null);
    if (st && st.clock >= 90) break;
    await sleep(150);
  }
  report.battleState = st;
  check('Glitch 전투 진입·진행(clock ≥ 90, stage 1)', Boolean(st) && st.clock >= 90 && st.stage >= 1, st);
  await shot('06-glitch-battle');

  // BGM 요청·응답과 요청 host 기록 확인
  await sleep(500);
  const mirror200 = report.audioResponses.some((r) => r === '/BBS/audio/mirror.mp3 → 200');
  check('Glitch 전투 BGM = mirror.mp3 200 응답 ≥ 1', mirror200, report.audioResponses);
  check('glitch.mp3 요청 0건', report.glitchMp3Requests.length === 0, report.glitchMp3Requests);
  check('audio 404 응답 0건', report.audio404.length === 0, report.audio404);
  check('외부 도메인 요청 0건(로컬 127.0.0.1만)', report.externalRequests.length === 0, report.externalRequests);
  check('*.supabase.co 요청 0건', report.supabaseRequests.length === 0, report.supabaseRequests);
  check('/rest/v1 요청 0건', report.restRequests.length === 0, report.restRequests);
  check('콘솔·페이지 오류 0건', report.consoleErrors.length === 0, report.consoleErrors);
  check('실패 요청 0건', report.failedRequests.length === 0, report.failedRequests);
  check('요청 host는 127.0.0.1:PORT뿐', Object.keys(report.requestHosts).every((h) => h === `127.0.0.1:${PORT}` || h === '(non-http)'), report.requestHosts);

  const passed = report.checks.filter((c) => c.ok).length;
  report.passed = passed;
  report.total = report.checks.length;
  report.finishedAt = new Date().toISOString();
  writeFileSync(join(OUT, 'result.json'), JSON.stringify(report, null, 2));
  console.log(`\n${passed}/${report.checks.length} checks passed`);
  await context.close();
  if (passed !== report.checks.length) process.exitCode = 1;
} catch (err) {
  report.error = String(err && err.stack ? err.stack : err);
  try { writeFileSync(join(OUT, 'result.json'), JSON.stringify(report, null, 2)); } catch { /* ignore */ }
  console.error(err);
  process.exitCode = 1;
} finally {
  await browser.close().catch(() => {});
  server.close();
}
