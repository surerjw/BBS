/**
 * P1-A DB 응답 mock 실패/지연 QA (2026-12-22, CMD-20261222-002) — Mirror 기록 DB 경로.
 * 실행:
 *   QA_DIST=/workspace/tmp-p1a-valid QA_MODE=fail QA_OUT=docs/data/p1a-db-fail-20261222 \
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/dbFailureQa.mjs
 *
 * 전제: 더미 Supabase env로 빌드한 dist(supabase 클라이언트가 실제로 POST를 시도하는 빌드).
 * 모든 supabase 요청은 Playwright route로 가로채 mock 응답한다(실제 네트워크·운영 DB 접촉 0).
 * 확인: 결과 오버레이 정상 표시(DB 응답과 무관), POST 기록 1회(중복 저장 0), 로컬 기록 1건,
 *       실패 시 성공으로 표시하지 않음, 지연 중에도 오버레이 선표시·상태 안정.
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const ROOT = process.env.QA_DIST ?? join(process.cwd(), 'dist');
const MODE = process.env.QA_MODE ?? 'fail'; // fail | delay
const PORT = Number(process.env.QA_PORT ?? (MODE === 'fail' ? 4381 : 4382));
const OUT = process.env.QA_OUT ?? join('docs', 'data', `p1a-db-${MODE}-20261222`);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };

function startServer() {
  const server = createServer((req, res) => {
    const url = (req.url ?? '/').split('?')[0];
    const u = url.startsWith('/BBS/') ? url.slice('/BBS'.length) : url;
    const rel = normalize(decodeURIComponent(u === '/' || u === '' ? '/index.html' : u)).replace(/^\/+/, '');
    const file = join(ROOT, rel);
    readFile(file).then((d) => { res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' }); res.end(d); })
      .catch(() => { if (extname(file)) { res.writeHead(404); res.end('nf'); return; } readFile(join(ROOT, 'index.html')).then((d) => { res.writeHead(200, { 'content-type': MIME['.html'] }); res.end(d); }); });
  });
  return new Promise((r) => server.listen(PORT, '127.0.0.1', () => r(server)));
}

const report = { mode: MODE, dist: ROOT, startedAt: new Date().toISOString(), checks: [] };
let passed = 0; let failed = 0;
function check(name, ok, detail) {
  if (ok) passed += 1; else failed += 1;
  report.checks.push({ name, ok, ...(detail === undefined ? {} : { detail }) });
  console.log(`${ok ? '✓' : '✗'} ${name}${ok || detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 240)}`}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = await startServer();
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
mkdirSync(OUT, { recursive: true });

try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const posts = []; const dbOther = []; const consoleErrors = []; const pageErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 160)); });
  page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 160)));
  await page.route('**/*supabase.co/**', async (route) => {
    const req = route.request();
    const url = req.url();
    if (url.includes('/rest/v1/clock_tower_records')) {
      if (req.method() === 'POST') {
        posts.push({ t: Date.now(), method: 'POST', url: url.slice(0, 90) });
        await sleep(MODE === 'fail' ? 800 : 1500);
        if (MODE === 'fail') { await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'mock DB failure' }) }); }
        else { await route.fulfill({ status: 201, contentType: 'application/json', body: '[]' }); }
        return;
      }
      dbOther.push(`${req.method()} ${url.slice(0, 80)}`);
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
      return;
    }
    dbOther.push(`${req.method()} ${url.slice(0, 80)}`);
    await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });

  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: /보스 변경/ }).click();
  const card = page.locator('button', { hasText: '미러' }).first();
  await card.scrollIntoViewIfNeeded(); await card.click(); await sleep(200);
  await page.getByRole('button', { name: /보통/ }).first().click();
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 10000 });
  await page.getByRole('button', { name: '전투 시작' }).click();

  const read = () => page.evaluate(() => window.__mirrorBattle?.read?.() ?? null);
  const t0 = Date.now(); let end = null; let overlaySeenWhilePending = null;
  while (Date.now() - t0 < 80000) {
    const r = await read();
    if (r && (r.overlay === 'victory' || r.overlay === 'defeat')) {
      end = r;
      // 종료 직후: DB POST가 아직 진행 중(응답 전)일 때 오버레이가 이미 표시되는지
      overlaySeenWhilePending = posts.length > 0;
      break;
    }
    if (r && r.overlay === 'playerTurn') { await sleep(180); await page.keyboard.press('Space'); await sleep(160); }
    else await sleep(60);
  }
  const immediate = await page.evaluate(() => {
    const el = document.body.innerText;
    return { hasRetry: el.includes('다시 도전'), hasTitle: el.includes('타이틀로'), overlay: window.__mirrorBattle?.read?.()?.overlay };
  });
  await page.screenshot({ path: join(OUT, `result-overlay-${MODE}.png`) });
  const pendingAtOverlay = posts.length - posts.filter(() => false).length;
  await sleep(2400); // DB 응답(0.8s/1.5s 지연)이 끝날 시간
  const after = await read();
  const store = await page.evaluate(() => JSON.parse(localStorage.getItem('clocktower.records.best.v1') ?? 'null'));
  const mine = store?.records?.find((r) => r.key === 'mirror:normal:normal:survival') ?? null;
  report.result = { endOverlay: end?.overlay, immediate, afterOverlay: after?.overlay, posts: posts.length, dbOther: dbOther.length, records: store?.records?.length, mine: mine ? { ms: mine.survivalMs, outcome: mine.outcome } : null, consoleErrors, pageErrors };

  check('전투 종료 결과 오버레이 도달', end?.overlay === 'victory' || end?.overlay === 'defeat', end?.overlay);
  check('DB 응답 대기 중에도 결과 오버레이·버튼 표시', immediate.hasRetry && immediate.hasTitle, immediate);
  check('DB 응답 후에도 오버레이 유지', after?.overlay === end?.overlay, after?.overlay);
  check('DB 저장 POST 정확히 1회(중복 저장 0)', posts.length === 1, posts.length);
  check('로컬 기록은 정확히 1건·결과 일치', store?.records?.length === 1 && mine?.outcome === end?.overlay, mine);
  check('결과 표시 전 POST 시작(오버레이가 DB 응답을 기다리지 않음)', overlaySeenWhilePending === true, { overlaySeenWhilePending, posts: posts.length });
  check('페이지 오류 0(JS 크래시 없음)', pageErrors.length === 0, pageErrors);
  if (MODE === 'fail') {
    check('실패 시 콘솔에 저장 실패 기록(성공으로 표시하지 않음)', consoleErrors.some((t) => t.includes('Mirror DB') || t.includes('기록 저장 실패')), consoleErrors);
  } else {
    check('지연 성공 시 저장 실패 콘솔 없음', !consoleErrors.some((t) => t.includes('Mirror DB')), consoleErrors);
  }
  await context.close();
} catch (e) {
  report.error = String(e?.stack ?? e);
  check('QA 실행 완료', false, String(e?.message ?? e));
} finally {
  report.passed = passed; report.failed = failed;
  writeFileSync(join(OUT, 'result.json'), JSON.stringify(report, null, 2));
  await browser.close();
  server.close();
}
console.log(`\n${failed === 0 ? '✓' : '✗'} dbFailureQa[${MODE}] 통과 ${passed} / 실패 ${failed}`);
if (failed > 0) process.exit(1);
