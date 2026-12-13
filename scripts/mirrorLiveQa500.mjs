/**
 * Beta 5.0.0 라이브 검증 (GitHub Pages, 실제 배포본).
 *
 * 실행
 *   node scripts/mirrorLiveQa500.mjs
 * 환경: QA_OUT(기본 docs/data/mirror-s5/live) · QA_URL(기본 https://surerjw.github.io/BBS/)
 *
 * 검증
 * - 타이틀 버전 표기 · 패치노트 버전 표기
 * - 미러 보통 1판(방치 패배) → DB 저장 요청 POST /rest/v1/clock_tower_records 상태
 * - 저장 후 타이틀 기록 목록에 미러 항목이 보이는가(조회)
 * - 기존 3보스(크로노·기어 나이트·보이드) 진입 회귀 — 전투 시작까지, 기록 저장 없음
 * - 콘솔 오류 0 · 실패 요청 0
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT = process.env.QA_OUT ?? join('docs', 'data', 'mirror-s5', 'live');
const URL = process.env.QA_URL ?? 'https://surerjw.github.io/BBS/';
const HEADFUL = process.env.QA_HEADFUL === '1';

const report = {
  startedAt: new Date().toISOString(),
  baseUrl: URL,
  runs: [],
  shots: [],
  consoleErrors: [],
  failedRequests: [],
  dbWrites: [],
  notes: [],
};

const browser = await chromium.launch({ headless: !HEADFUL });

async function newPage(viewport) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const text = m.text();
    if (/Failed to load resource: the server responded with a status of 404/.test(text)) return;
    report.consoleErrors.push(text);
  });
  page.on('pageerror', (e) => report.consoleErrors.push(String(e)));
  page.on('requestfailed', (req) => {
    report.failedRequests.push(`${req.method()} ${req.url()} · ${req.failure()?.errorText ?? ''}`);
  });
  page.on('response', (res) => {
    const url = res.url();
    if (url.includes('/rest/v1/clock_tower_records') && ['POST', 'PATCH', 'PUT', 'DELETE'].includes(res.request().method())) {
      report.dbWrites.push(`${res.request().method()} ${url} → ${res.status()}`);
    }
    if (res.status() >= 400 && !url.endsWith('favicon.svg')) {
      report.failedRequests.push(`${res.request().method()} ${url} → ${res.status()}`);
    }
  });
  return { context, page };
}

async function shot(page, name) {
  const file = join(OUT, `${name}.png`);
  await page.screenshot({ path: file, fullPage: false });
  report.shots.push({ name, file });
}

async function aliveHearts(page) {
  return page.locator('span.text-rose-500', { hasText: '♥' }).count();
}

async function openBoss(page, name) {
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await page.getByText('보스 선택').waitFor({ timeout: 10000 });
  const card = page.locator('button', { hasText: name }).first();
  await card.scrollIntoViewIfNeeded();
  await card.click();
  await page.getByRole('button', { name: /보스전 도전/ }).click();
}

try {
  mkdirSync(OUT, { recursive: true });

  // ── 실행 1: 타이틀·패치노트 버전 표기 ─────────────────────────────────
  {
    const { context, page } = await newPage({ width: 390, height: 844 });
    const run = { label: 'title-version' };
    await page.goto(URL, { waitUntil: 'networkidle' });
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 30000 });
    await page.waitForTimeout(800);
    run.versionText = (await page.locator('span', { hasText: /Beta \d+\.\d+\.\d+/ }).last().textContent().catch(() => ''))?.trim() ?? '';
    await shot(page, '01-title-beta500');

    await page.getByRole('button', { name: /패치노트/ }).first().click();
    await page.getByText('패치노트').first().waitFor({ timeout: 5000 });
    run.patchVersion = (await page.locator('span', { hasText: /Beta \d+\.\d+\.\d+/ }).first().textContent().catch(() => ''))?.trim() ?? '';
    run.patchFirstChange = (await page.locator('li').first().textContent().catch(() => ''))?.slice(0, 160) ?? '';
    await shot(page, '02-patch-notes-beta500');
    report.runs.push(run);
    await context.close();
  }

  // ── 실행 2: 미러 보통 1판(방치 패배) → DB 저장·조회 ───────────────────
  {
    const { context, page } = await newPage({ width: 390, height: 844 });
    const run = { label: 'mirror-normal-defeat-db', hearts: [] };
    await page.goto(URL, { waitUntil: 'networkidle' });
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 30000 });
    await openBoss(page, '미러');
    await page.getByRole('button', { name: '전투 시작' }).click();
    await page.getByText(/회피 중/).first().waitFor({ timeout: 15000 });
    await shot(page, '03-mirror-battle');
    for (let i = 0; i < 45; i += 1) {
      const hearts = await aliveHearts(page);
      if (run.hearts[run.hearts.length - 1] !== hearts) run.hearts.push(hearts);
      if (await page.getByText('패배...').count()) break;
      await page.waitForTimeout(1000);
    }
    run.defeat = (await page.getByText('패배...').count()) > 0;
    await shot(page, '04-mirror-defeat');
    // 저장 요청이 끝날 시간을 준다.
    await page.waitForTimeout(2500);
    run.dbWritesDuringRun = [...report.dbWrites];

    // 패배 오버레이의 '타이틀로'(마지막 버튼)로 돌아간다.
    await page.getByRole('button', { name: '타이틀로' }).last().click();
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
    await page.waitForTimeout(2500);
    run.recentLines = await page.evaluate(() =>
      document.body.innerText
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line && /미러/.test(line))
        .slice(0, 8),
    );
    await shot(page, '05-title-after-record');
    report.runs.push(run);
    await context.close();
  }

  // ── 실행 3: 기존 3보스 진입 회귀(전투 시작까지만, 기록 없음) ───────────
  {
    const { context, page } = await newPage({ width: 390, height: 844 });
    const run = { label: 'regression-old-bosses', entries: [] };
    await page.goto(URL, { waitUntil: 'networkidle' });
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 30000 });
    for (const [name, title] of [
      ['크로노', '시계탑의 관리자 크로노'],
      ['기어 나이트', '기계 탑의 수호자 기어 나이트'],
      ['보이드', '공허의 지배자 보이드'],
    ]) {
      const before = report.dbWrites.length;
      await openBoss(page, name);
      await page.getByRole('button', { name: '전투 시작' }).click();
      const entered = await page
        .locator('h1', { hasText: title })
        .first()
        .waitFor({ timeout: 15000 })
        .then(() => true)
        .catch(() => false);
      await page.waitForTimeout(800);
      run.entries.push({ boss: name, entered, dbWrites: report.dbWrites.length - before });
      // 전투 중 나가기: HUD '타이틀로' → '기록 없이 나가기' 2단계.
      await page.getByRole('button', { name: '타이틀로' }).first().click();
      const armed = page.getByRole('button', { name: '기록 없이 나가기' });
      if (await armed.count()) await armed.first().click();
      await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
      await page.waitForTimeout(500);
    }
    await shot(page, '06-old-bosses-back-to-title');
    report.runs.push(run);
    await context.close();
  }
} finally {
  await browser.close();
  report.finishedAt = new Date().toISOString();
  writeFileSync(join(OUT, 'result.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify({
    ok: report.consoleErrors.length === 0 && report.failedRequests.length === 0,
    dbWrites: report.dbWrites,
    consoleErrors: report.consoleErrors,
    failedRequests: report.failedRequests,
    runs: report.runs,
    shots: report.shots.length,
  }, null, 2));
}
