/**
 * Beta 6.1.0 라이브 검증 (GitHub Pages, 실제 배포본).
 *
 * 실행
 *   node scripts/mirrorLiveQa600.mjs
 * 환경: QA_OUT(기본 docs/data/mirror-610/live) · QA_URL(기본 https://surerjw.github.io/BBS/)
 *
 * 검증
 * - 타이틀 **Beta 6.1.0** 표기 · 패치노트 최상단 **Beta 6.1.0** 항목(제목 "미러 — 되감긴 시계 수명 복원 + 깨진 거울 균열 다양화")
 * - 미러 보통 전투 진입 → 화면(스크린숏), **기록 없이** 나가 DB 쓰기 0
 * - 연습 모드 4패턴 라벨(C1·G1·V1·M1) 노출
 * - 연습 C1(크로노 원형 탄막) · M1(깨진 거울: 거울 균열 → 반전 → 깨짐) 장면 스크린숏
 * - 기존 3보스 진입 회귀(전투 시작까지만, 기록 없음)
 * - 콘솔 오류 0 · 실패 요청 0 · DB 쓰기 0
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT = process.env.QA_OUT ?? join('docs', 'data', 'mirror-610', 'live');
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
    if (url.includes('/rest/v1/') && ['POST', 'PATCH', 'PUT', 'DELETE'].includes(res.request().method())) {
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

async function openBoss(page, name) {
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await page.getByText('보스 선택').waitFor({ timeout: 10000 });
  const card = page.locator('button', { hasText: name }).first();
  await card.scrollIntoViewIfNeeded();
  await card.click();
  await page.getByRole('button', { name: /보스전 도전/ }).click();
}

/** 전투 중 나가기(기록 없이) — HUD '타이틀로' → '기록 없이 나가기'. */
async function leaveWithoutRecord(page) {
  await page.getByRole('button', { name: '타이틀로' }).first().click();
  const armed = page.getByRole('button', { name: '기록 없이 나가기' });
  if (await armed.count()) await armed.first().click();
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(400);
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
    await shot(page, '01-title-beta610');
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(300);
    await shot(page, '01b-title-beta610-version');
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(200);

    await page.getByRole('button', { name: /패치노트/ }).first().click();
    await page.getByText('패치노트').first().waitFor({ timeout: 5000 });
    run.patchVersion = (await page.locator('span', { hasText: /Beta \d+\.\d+\.\d+/ }).first().textContent().catch(() => ''))?.trim() ?? '';
    run.patchTitle = (await page.locator('article h3').first().textContent().catch(() => ''))?.trim() ?? '';
    run.patchBodyTop = (await page.locator('article li').first().textContent().catch(() => ''))?.trim().slice(0, 200) ?? '';
    await shot(page, '02-patch-notes-beta610');
    report.runs.push(run);
    await context.close();
  }

  // ── 실행 2: 미러 보통 전투 진입 (기록 없이 나감) ──────────────────────
  {
    const { context, page } = await newPage({ width: 390, height: 844 });
    const run = { label: 'mirror-normal-visual' };
    await page.goto(URL, { waitUntil: 'networkidle' });
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 30000 });
    await openBoss(page, '미러');
    await page.getByRole('button', { name: '전투 시작' }).click();
    await page.getByText(/회피 중/).first().waitFor({ timeout: 15000 });
    await page.waitForTimeout(1200);
    await shot(page, '03-mirror-normal-a');
    await page.waitForTimeout(2500);
    await shot(page, '04-mirror-normal-b');
    await page.waitForTimeout(2500);
    await shot(page, '05-mirror-normal-c');
    run.clock = await page.evaluate(() => window.__mirrorBattle?.read?.().clock ?? null);
    run.dbWritesDuringRun = [...report.dbWrites];
    await leaveWithoutRecord(page);
    await shot(page, '06-back-to-title');
    report.runs.push(run);
    await context.close();
  }

  // ── 실행 3: 연습 모드 — 4패턴 라벨 + C1 장면 ─────────────────────────
  {
    const { context, page } = await newPage({ width: 390, height: 844 });
    const run = { label: 'practice-labels-c1' };
    await page.goto(URL, { waitUntil: 'networkidle' });
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 30000 });
    await page.getByRole('button', { name: /패턴 연습/ }).click();
    await page.getByText('패턴 연습', { exact: false }).first().waitFor({ timeout: 5000 });
    await page.locator('button', { hasText: '미러' }).first().click();
    await page.waitForTimeout(400);
    run.labels = await page.evaluate(() =>
      Array.from(document.querySelectorAll('button'))
        .map((b) => (b.textContent ?? '').trim())
        .filter((t) => ['되감긴 시계', '되받은 검격', '되삼킨 특이점', '깨진 거울'].some((n) => t.includes(n))),
    );
    await shot(page, '07-practice-labels');
    await page.locator('button', { hasText: '되감긴 시계' }).first().click();
    await page.getByRole('button', { name: /기본형/ }).click();
    await page.getByRole('button', { name: '연습 시작' }).click();
    await page.getByText(/연습 ·/).first().waitFor({ timeout: 10000 });
    run.header = (await page.getByText(/연습 ·/).first().textContent().catch(() => '')) ?? '';
    await page.waitForTimeout(500);
    await shot(page, '08-practice-c1-warn');
    await page.waitForTimeout(800);
    await shot(page, '09-practice-c1-fire');
    await page.waitForTimeout(900);
    await shot(page, '10-practice-c1-rings');
    report.runs.push(run);
    await context.close();
  }

  // ── 실행 4: 연습 M1 — 거울 균열 → 위아래 반전 → 깨짐 ─────────────────
  {
    const { context, page } = await newPage({ width: 390, height: 844 });
    const run = { label: 'practice-m1' };
    await page.goto(URL, { waitUntil: 'networkidle' });
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 30000 });
    await page.getByRole('button', { name: /패턴 연습/ }).click();
    await page.getByText('패턴 연습', { exact: false }).first().waitFor({ timeout: 5000 });
    await page.locator('button', { hasText: '미러' }).first().click();
    await page.waitForTimeout(400);
    const m1 = page.locator('button', { hasText: '깨진 거울' }).first();
    run.found = (await m1.count()) > 0;
    if (run.found) await m1.click();
    await page.getByRole('button', { name: /기본형/ }).click();
    await page.getByRole('button', { name: '연습 시작' }).click();
    await page.getByText(/연습 ·/).first().waitFor({ timeout: 10000 });
    await page.waitForTimeout(420);
    await shot(page, '11-practice-m1-crack');
    await page.waitForTimeout(420);
    await shot(page, '12-practice-m1-flip');
    await page.waitForTimeout(420);
    await shot(page, '13-practice-m1-break');
    report.runs.push(run);
    await context.close();
  }

  // ── 실행 5: 기존 3보스 진입 회귀(전투 시작까지만, 기록 없음) ───────────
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
      await leaveWithoutRecord(page);
    }
    await shot(page, '14-old-bosses-back-to-title');
    report.runs.push(run);
    await context.close();
  }
} finally {
  await browser.close();
  report.finishedAt = new Date().toISOString();
  writeFileSync(join(OUT, 'result.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify({
    ok: report.consoleErrors.length === 0 && report.failedRequests.length === 0 && report.dbWrites.length === 0,
    dbWrites: report.dbWrites,
    consoleErrors: report.consoleErrors,
    failedRequests: report.failedRequests,
    runs: report.runs,
    shots: report.shots.length,
  }, null, 2));
}
