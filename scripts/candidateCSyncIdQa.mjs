/**
 * CMD-20261223-009 P1 — Glitch 통합 후보(Glitch v1 Preview) Beta 6.2.1 동기화 식별·패치노트·로스터 QA (로컬 dist).
 * 실행:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   QA_OUT=docs/data/candidate-c-621-sync-20261223/identify node scripts/candidateCSyncIdQa.mjs
 *
 * 확인:
 * - 타이틀에 Beta 6.2.1 + 'Glitch v1 Preview · 테스트 후보' 식별 표기
 * - 패치노트: 최상단 Glitch v1 Preview 테스트 후보 항목(미출시 명시) + 라이브 Beta 6.2.1(기록 저장 안정성 개선) 항목 보존
 *   + 라이브 Beta 6.2.0 항목·미러 문구 로컬 정정('불가능 1·2단계의 고정 안전지대를 줄여 이동과 회피의 필요성을 높였습니다') 보존
 *   + 기존 문구('가만히 서 있으면') 부재
 * - 보스 로스터 5종(크로노·기어 나이트·보이드·미러·글리치), 글리치 태그 Preview, 글리치 선택 시
 *   미리보기 표시·쉬움/보통/어려움 3난이도만·패턴 연습 버튼 없음
 * - 기존 4보스 선택 시 미리보기 표시 없음·전투 인트로 진입 가능
 * - /rest/v1/** 요청 0(차단·계수), 콘솔·페이지 오류 0, 실패 요청 0·로컬 외 모든 도메인 요청 0
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4791);
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'candidate-c-621-sync-20261223', 'identify');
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

const report = { startedAt: new Date().toISOString(), checks: [], shots: [], consoleErrors: [], failedRequests: [], dbRequests: [], restBlocked: 0, requestHosts: {}, externalRequests: [] };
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
  await page.route('**/rest/v1/**', (route) => { report.restBlocked += 1; return route.abort(); });
  page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => report.consoleErrors.push(String(e)));
  page.on('request', (req) => {
    const url = req.url();
    let host = '(non-http)';
    try { host = new URL(url).host; } catch { /* data:, blob: etc. */ }
    report.requestHosts[host] = (report.requestHosts[host] ?? 0) + 1;
    if (host !== `127.0.0.1:${PORT}`) report.externalRequests.push(`${req.method()} ${url}`);
    if (url.includes('/rest/v1/')) report.dbRequests.push(`${req.method()} ${url}`);
  });
  page.on('response', (res) => {
    const url = res.url();
    if (url.startsWith(`http://127.0.0.1:${PORT}/BBS/`) && res.status() >= 400 && !url.endsWith('favicon.svg')) report.failedRequests.push(`${res.request().method()} ${url} → ${res.status()}`);
  });
  page.on('requestfailed', (req) => { const url = req.url(); if (url.startsWith(`http://127.0.0.1:${PORT}/BBS/`) && !url.includes('/rest/v1/')) report.failedRequests.push(`${req.method()} ${url} · ${req.failure()?.errorText ?? ''}`); });

  const shot = async (name) => { const file = join(OUT, `${name}.png`); await page.screenshot({ path: file, fullPage: false }); report.shots.push({ name, file }); };

  // ── 1. 타이틀 ────────────────────────────────────────────────────────────
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await sleep(400);
  const titleText = await page.locator('body').innerText();
  report.titleText = titleText.slice(0, 1200);
  check('타이틀 Beta 6.2.1 표기', titleText.includes('Beta 6.2.1'));
  check('타이틀 Glitch v1 Preview · 테스트 후보 식별 표기', titleText.includes('Glitch v1 Preview · 테스트 후보'));
  check('타이틀 음원 제외 테스트 Preview (임시 BGM 폴백) 표기', titleText.includes('음원 제외 테스트 Preview (임시 BGM 폴백)'));
  await shot('01-title');

  // ── 2. 패치노트 ──────────────────────────────────────────────────────────
  await page.getByRole('button', { name: /패치노트/ }).first().click();
  await sleep(400);
  const patchText = await page.locator('body').innerText();
  report.patchTextTop = patchText.slice(0, 2600);
  check('패치노트 최상단 Glitch v1 Preview 테스트 후보 항목', patchText.includes('Beta 6.2.1 — Glitch v1 Preview') && patchText.includes('테스트 후보') && patchText.includes('미출시'));
  check('패치노트 라이브 Beta 6.2.1 기록 저장 안정성 항목 보존', patchText.includes('기록 저장 안정성 개선') && patchText.includes('여러 탭 동시 플레이 저장 경합 개선'));
  check('패치노트 라이브 Beta 6.2.0 항목 보존', patchText.includes('미러 난이도 상향 + 60Hz 고정 페이싱·안정성 개선'));
  check('패치노트 미러 문구 로컬 정정', patchText.includes('불가능 1·2단계의 고정 안전지대를 줄여 이동과 회피의 필요성을 높였습니다'));
  check('패치노트 기존 문구(가만히 서 있으면) 부재', !patchText.includes('가만히 서 있으면'));
  check('패치노트 음원 제외 테스트 Preview·SFX 유지 명시', patchText.includes('음원 제외 테스트 Preview (임시 BGM 폴백)') && patchText.includes('glitch.mp3') && patchText.includes('mirror.mp3') && patchText.includes('전용 효과음 7종'));
  check('패치노트 실기기·사람 청취 검증 대기 명시', patchText.includes('실기기 스피커') && patchText.includes('사람 직접 청취 검증은 아직 대기'));
  check('패치노트 옛 임시 BGM 문구(mirror.mp3 임시 사용) 제거', !patchText.includes('임시로 미러 BGM') && !patchText.includes('전용 BGM은 아직 없으며'));
  await shot('02-patch-notes-top');
  await page.locator('div.overflow-y-auto').first().evaluate((el) => { el.scrollTop = 520; });
  await sleep(250);
  await shot('03-patch-notes-beta620');
  await page.locator('div.overflow-y-auto').first().evaluate((el) => { el.scrollTop = 0; });
  await page.getByRole('button', { name: '패치노트 닫기' }).click();
  await sleep(300);

  // ── 3. 보스 선택: 5종 로스터 + 글리치 ────────────────────────────────────
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await sleep(300);
  const rosterText = await page.locator('body').innerText();
  report.rosterText = rosterText.slice(0, 1500);
  for (const name of ['크로노', '기어 나이트', '보이드', '미러', '글리치']) check(`보스 로스터에 ${name}`, rosterText.includes(name));
  const glitchCard = page.locator('button', { hasText: '글리치' }).first();
  check('글리치 카드 태그 Preview', /Preview/.test(await glitchCard.innerText()));
  await shot('04-boss-roster');
  await glitchCard.scrollIntoViewIfNeeded();
  await glitchCard.click();
  await sleep(350);
  const glitchMain = await page.locator('body').innerText();
  report.glitchSelectedText = glitchMain.slice(0, 1800);
  check('글리치 선택 시 미리보기 식별 문구', glitchMain.includes('Glitch v1 Preview · 테스트 후보 (미출시 · 기록은 로컬 저장만)'));
  check('글리치 난이도 쉬움·보통·어려움 3종', glitchMain.includes('쉬움') && glitchMain.includes('보통') && glitchMain.includes('어려움'));
  check('글리치 불가능·무한 없음(난이도 버튼 3개)', (await page.getByRole('button', { name: /불가능|무한/ }).count()) === 0);
  check('글리치 패턴 연습 버튼 없음', (await page.getByRole('button', { name: /패턴 연습/ }).count()) === 0);
  await shot('05-glitch-selected');

  // ── 4. 기존 4보스: 미리보기 표시 없음 + 전투 인트로 진입 ───────────────
  const legacy = [['크로노', 'chrono'], ['기어 나이트', 'gearknight'], ['보이드', 'void'], ['미러', 'mirror']];
  report.legacyEntries = [];
  for (const [name, id] of legacy) {
    await page.getByRole('button', { name: /보스 변경/ }).click();
    await sleep(250);
    const card = page.locator('button', { hasText: name }).first();
    await card.scrollIntoViewIfNeeded();
    await card.click();
    await sleep(300);
    const bodyText = await page.locator('body').innerText();
    // 하단 공통 버전 영역의 'Glitch v1 Preview · 테스트 후보'는 항상 표시되므로,
    // 선택된 보스 패널의 미리보기 안내 문구(미출시 · 로컬 저장)로 구분한다.
    const noPreview = !bodyText.includes('Glitch v1 Preview · 테스트 후보 (미출시 · 기록은 로컬 저장만)');
    await page.getByRole('button', { name: /보스전 도전/ }).click();
    await sleep(400);
    const intro = await page.getByRole('button', { name: '전투 시작' }).count();
    report.legacyEntries.push({ boss: id, noPreview, intro: intro > 0 });
    check(`기존 보스 ${name} 미리보기 표시 없음`, noPreview);
    check(`기존 보스 ${name} 전투 인트로 진입`, intro > 0);
    await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  }
  await shot('06-back-to-title');

  check('콘솔·페이지 오류 0', report.consoleErrors.length === 0, report.consoleErrors.slice(0, 3));
  check('실패 요청 0', report.failedRequests.length === 0, report.failedRequests.slice(0, 3));
  check('운영 DB(/rest/v1) 요청 0', report.dbRequests.length === 0 && report.restBlocked === 0, { dbRequests: report.dbRequests, restBlocked: report.restBlocked });
  check('로컬 외 모든 도메인 요청 0(전체 request host 기록)', report.externalRequests.length === 0, { requestHosts: report.requestHosts, externalRequests: report.externalRequests.slice(0, 5) });

  await context.close();
} catch (e) {
  report.error = String(e);
  report.checks.push({ name: '실행 오류', ok: false, detail: String(e) });
  console.error(e);
} finally {
  await browser.close();
  server.close();
}

report.finishedAt = new Date().toISOString();
report.passed = report.checks.filter((c) => c.ok).length;
report.failed = report.checks.filter((c) => !c.ok).length;
report.ok = !report.error && report.failed === 0 && report.consoleErrors.length === 0 && report.failedRequests.length === 0 && report.dbRequests.length === 0 && report.externalRequests.length === 0;
writeFileSync(join(OUT, 'result.json'), JSON.stringify(report, null, 2));
console.log(`\n${report.ok ? '✓' : '✗'} candidateCSyncIdQa 통과 ${report.passed} / 실패 ${report.failed}`);
process.exit(report.ok ? 0 : 1);
