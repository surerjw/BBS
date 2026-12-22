/**
 * P1-4 로컬 기록 무결성 브라우저 QA (2026-12-22, 로컬 dist, CMD-20261222-001).
 * 실행:
 *   QA_TARGET=mirror|glitch QA_OUT=docs/data/p14-records-20261222-<target> \
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/recordsIntegrityQa.mjs
 *
 * 독립 브라우저 프로필(localStorage 격리)·네트워크 쓰기 차단(모든 supabase 요청 abort·계수)에서
 * 정상 승리 1회 저장 · 기존 기록 보존 · 새로고침 유지 · 재도전 중복 0 · 기록 없이 나가기 0 ·
 * 연습/테스트 0 · 손상 JSON 복구를 확인한다. 정책 단위 테스트(tests/recordsIntegrity.test.ts)와 함께 본다.
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const TARGET = process.env.QA_TARGET ?? 'mirror';
const PORT = Number(process.env.QA_PORT ?? (TARGET === 'glitch' ? 4351 : 4352));
const OUT = process.env.QA_OUT ?? join('docs', 'data', `p14-records-20261222-${TARGET}`);
const ROOT = join(process.cwd(), 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
const CARD_NAME = TARGET === 'glitch' ? '글리치' : '미러';
const KEY = 'clocktower.records.best.v1';
const BACKUP = 'clocktower.records.best.v1.backup';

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

const report = { target: TARGET, startedAt: new Date().toISOString(), checks: [] };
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

async function newCtx(kind = 'pc') {
  const context = kind === 'mobile'
    ? await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' })
    : await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const dbRequests = [];
  const consoleErrors = [];
  await page.route('**/*supabase.co/**', (route) => { dbRequests.push(`${route.request().method()} ${route.request().url().slice(0, 100)}`); route.abort(); });
  page.on('request', (req) => { if (req.url().includes('supabase.co')) dbRequests.push(`${req.method()} ${req.url().slice(0, 100)}`); });
  page.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|Failed to load resource/.test(m.text())) consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => consoleErrors.push(String(e)));
  return { context, page, dbRequests, consoleErrors };
}
const readStore = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), KEY);
const readRaw = (page, k) => page.evaluate((key) => localStorage.getItem(key), k);
const read = (page) => page.evaluate((t) => (t === 'glitch' ? window.__glitchBattle?.read?.() : window.__mirrorBattle?.read?.()) ?? null, TARGET);
async function waitFor(page, pred, timeout = 12000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const r = await read(page);
    if (r && pred(r)) return r;
    await sleep(50);
  }
  return await read(page);
}
async function selectTarget(page) {
  await page.getByRole('button', { name: /보스 변경/ }).click();
  const card = page.locator('button', { hasText: CARD_NAME }).first();
  await card.scrollIntoViewIfNeeded(); await card.click(); await sleep(250);
}
async function enterBattle(page, diff) {
  if (diff) { await page.getByRole('button', { name: new RegExp(diff) }).first().click(); await sleep(120); }
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 10000 });
}

try {
  // ── A. 손상 JSON: 백업 + 안내 ────────────────────────────────────────────────
  {
    const { context, page } = await newCtx();
    await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
    await page.evaluate(([k]) => localStorage.setItem(k, '{broken json!!'), [KEY]);
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
    await sleep(500);
    const raw = await readRaw(page, KEY);
    const backup = await readRaw(page, BACKUP);
    const body = await page.locator('body').innerText();
    report.corrupt = { raw, backup, noticeShown: body.includes('기록을 읽지 못했습니다') };
    check('손상 JSON: 원문을 백업 키에 보존', backup === '{broken json!!', { backup });
    check('손상 JSON: 타이틀에 복구 안내 표시', body.includes('기록을 읽지 못했습니다'), body.slice(0, 120));
    await page.screenshot({ path: join(OUT, '01-corrupt-notice.png') });
    await context.close();
  }

  // ── B. 시드(기존 기록) 보존 + 승리 1회 저장 + 새로고침 + 재도전 + 종료 ─────
  {
    const { context, page, dbRequests, consoleErrors } = await newCtx();
    await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
    const seed = {
      schemaVersion: 1, updatedAt: '2026-12-20T00:00:00.000Z',
      records: [
        { key: 'chrono:normal:easy:survival', bossId: 'chrono', mode: 'normal', difficulty: 'easy', metric: 'survival', survivalMs: 4321, survivalSeconds: 4, cycle: 1, stage: 1, reachVersion: 2, hpLeft: 3, outcome: 'victory', achievedAt: '2026-12-20T00:00:00.000Z', updatedAt: '2026-12-20T00:00:00.000Z', schemaVersion: 1, synced: false, syncId: 'seed-chrono', syncedAt: null },
        { key: 'gearknight:endless:impossible:survival', bossId: 'gearknight', mode: 'endless', difficulty: 'impossible', metric: 'survival', survivalMs: 71_000, survivalSeconds: 71, cycle: 3, stage: 2, reachVersion: 1, hpLeft: 0, outcome: 'defeat', achievedAt: '2026-12-20T00:00:00.000Z', updatedAt: '2026-12-20T00:00:00.000Z', schemaVersion: 1, synced: false, syncId: 'seed-gear', syncedAt: null },
      ],
    };
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify(seed)]);
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
    await sleep(400);
    const before = await readStore(page);
    check('시드한 기존 기록 2건 그대로 로드', before?.records?.length === 2 && before.records.some((r) => r.key === 'chrono:normal:easy:survival'), before?.records?.map((r) => r.key));

    // 승리까지 자동 플레이
    await selectTarget(page);
    await enterBattle(page, '보통');
    await page.getByRole('button', { name: '전투 시작' }).click();
    const t0 = Date.now(); let end = null;
    while (Date.now() - t0 < 80000) {
      const r = await read(page);
      if (!r) break;
      if (r.overlay === 'victory' || r.overlay === 'defeat') { end = r; break; }
      if (r.overlay === 'playerTurn') { await sleep(180); await page.keyboard.press('Space'); await sleep(160); } else await sleep(60);
    }
    await sleep(400);
    const key = `${TARGET}:normal:normal:survival`;
    const afterWin = await readStore(page);
    const mine = afterWin?.records?.find((r) => r.key === key);
    report.victory = { end, key, mine, records: afterWin?.records?.map((r) => ({ key: r.key, ms: r.survivalMs, outcome: r.outcome })) };
    check('자동 플레이 결과 도달(승리/패배)', end?.overlay === 'victory' || end?.overlay === 'defeat', end?.overlay);
    check('결과 기록 1건 저장(정상 경로·결과 일치)', Boolean(mine) && mine.outcome === end?.overlay && mine.survivalMs > 0, mine);
    check('기존 시드 기록 2건 보존', afterWin?.records?.filter((r) => r.syncId === 'seed-chrono' || r.syncId === 'seed-gear').length === 2);
    check('총 기록 = 시드 2 + 신규 1', afterWin?.records?.length === 3, afterWin?.records?.map((r) => r.key));
    check('Supabase 요청 0(네트워크 쓰기 차단·로컬 전용 빌드)', dbRequests.length === 0, dbRequests.slice(0, 3));
    await page.screenshot({ path: join(OUT, '02-victory.png') });

    // 다시 도전 → 시작 직후 나가기: 중복 저장 0
    const sid = mine?.syncId;
    await page.getByRole('button', { name: '다시 도전' }).click();
    await sleep(250);
    await page.getByRole('button', { name: '전투 시작' }).click();
    await sleep(400);
    const afterRetryStart = await readStore(page);
    check('다시 도전 직후 기록 수 불변(중복 0)', afterRetryStart?.records?.length === 3 && afterRetryStart.records.find((r) => r.key === key)?.syncId === sid);
    await page.getByRole('button', { name: '타이틀로' }).first().click();
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 10000 });
    await sleep(300);
    const afterExit = await readStore(page);
    check('기록 없이 중도 종료: 기록 수 불변·기존 syncId 유지', afterExit?.records?.length === 3 && afterExit.records.find((r) => r.key === key)?.syncId === sid);
    // 새로고침(재로드) 후 유지
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
    await sleep(300);
    const afterReload = await readStore(page);
    check('새로고침 후 기록 3건·syncId 유지', afterReload?.records?.length === 3 && afterReload.records.find((r) => r.key === key)?.syncId === sid);

    // ── C. Mirror 전용: 무한 기록 없이 나가기 0 · 연습 0 · 테스트 0 ───────────
    if (TARGET === 'mirror') {
      await selectTarget(page);
      await enterBattle(page, '무한');
      await page.getByRole('button', { name: '전투 시작' }).click();
      await waitFor(page, (r) => r.overlay === 'bossTurn', 6000);
      await sleep(400);
      await page.getByRole('button', { name: '타이틀로' }).first().click();
      await sleep(200);
      await page.getByRole('button', { name: /기록 없이 나가기/ }).first().click();
      await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 10000 });
      await sleep(300);
      const afterEndlessLeave = await readStore(page);
      check('무한 기록 없이 나가기: endless 기록 0·기존 3건 보존', afterEndlessLeave?.records?.length === 3 && !afterEndlessLeave.records.some((r) => r.mode === 'endless' && r.bossId === 'mirror'));

      await page.getByRole('button', { name: /패턴 연습/ }).first().click();
      await page.getByText('패턴 연습', { exact: false }).first().waitFor({ timeout: 5000 });
      await page.locator('button', { hasText: '미러' }).first().click(); await sleep(250);
      await page.getByRole('button', { name: /기본형/ }).click();
      await page.getByRole('button', { name: '연습 시작' }).click();
      await waitFor(page, (r) => r.overlay === 'bossTurn', 6000);
      await sleep(500);
      await page.getByRole('button', { name: '타이틀로' }).first().click();
      await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 10000 });
      await sleep(300);
      const afterPractice = await readStore(page);
      check('연습 모드 종료: 기록 3건 불변(연습 저장 0)', afterPractice?.records?.length === 3);

      await page.goto(`http://127.0.0.1:${PORT}/BBS/?playtest=mirror-rampage`, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 10000 });
      await page.getByRole('button', { name: '전투 시작' }).click();
      await sleep(600);
      await page.getByRole('button', { name: '타이틀로' }).first().click();
      await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 10000 });
      await sleep(300);
      const afterPlaytest = await readStore(page);
      check('테스트(?playtest=mirror-rampage) 종료: 기록 3건 불변', afterPlaytest?.records?.length === 3);
    }
    check('브라우저 콘솔·페이지 오류 0', consoleErrors.length === 0, consoleErrors.slice(0, 3));
    report.dbRequests = dbRequests;
    await context.close();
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
console.log(`\n${failed === 0 ? '✓' : '✗'} recordsIntegrityQa[${TARGET}] 통과 ${passed} / 실패 ${failed}`);
if (failed > 0) process.exit(1);
