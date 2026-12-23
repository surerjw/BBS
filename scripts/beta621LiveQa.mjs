/**
 * Beta 6.2.1 라이브 검증 (GitHub Pages / Vercel, 실제 배포본).
 *
 * 실행
 *   QA_SITE=pages  node scripts/beta621LiveQa.mjs   (기본 · https://surerjw.github.io/BBS/)
 *   QA_SITE=vercel node scripts/beta621LiveQa.mjs   (https://bbs-chrono.vercel.app/)
 * 환경: QA_OUT(기본 docs/data/beta-621/live[/vercel]) · QA_URL · QA_HEADFUL=1
 *
 * 검증 (brief: Beta 6.2.1 origin/main 라이브 배포 및 검증)
 * - HTTP 200 · 타이틀 **Beta 6.2.1** 표기 · 패치노트 최상단 **Beta 6.2.1**(기록 저장 안정성 개선) 문구
 * - 4보스 로스터만 존재(글리치/Glitch 텍스트·버튼 0, __glitchBattle 없음)
 * - 미러·기존 3보스(크로노·기어 나이트·보이드) 전투 진입 → 기록 없이 나가기(DB 쓰기 0)
 * - 콘솔 오류 0 · 실패 요청 0 · 운영 DB 쓰기 0 (읽기 GET만)
 * - 라이브 번들에 `Beta 6.2.1`·`clocktower.records.best.v1`·`이 탭에만 보관 중`·`저장 대기 중` 포함
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SITE = process.env.QA_SITE ?? 'pages';
const URL = process.env.QA_URL ?? (SITE === 'vercel' ? 'https://bbs-chrono.vercel.app/' : 'https://surerjw.github.io/BBS/');
const OUT = process.env.QA_OUT ?? (SITE === 'vercel' ? join('docs', 'data', 'beta-621', 'live', 'vercel') : join('docs', 'data', 'beta-621', 'live'));
const HEADFUL = process.env.QA_HEADFUL === '1';

const report = {
  site: SITE,
  startedAt: new Date().toISOString(),
  baseUrl: URL,
  httpStatus: null,
  runs: [],
  shots: [],
  consoleErrors: [],
  failedRequests: [],
  dbWrites: [],
  dbGets: 0,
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
    if (url.includes('/rest/v1/')) {
      const method = res.request().method();
      if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) {
        report.dbWrites.push(`${method} ${url} → ${res.status()}`);
      } else if (method === 'GET') {
        report.dbGets += 1;
      }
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

  // ── 실행 1: HTTP 상태 · 타이틀 버전 · 패치노트 최상단 · 4보스 로스터 ──
  {
    const { context, page } = await newPage({ width: 390, height: 844 });
    const run = { label: 'title-patch-roster' };
    const response = await page.goto(URL, { waitUntil: 'networkidle' });
    report.httpStatus = response?.status() ?? null;
    run.httpStatus = report.httpStatus;
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 30000 });
    await page.waitForTimeout(800);

    run.versionText = (await page.locator('span', { hasText: /Beta \d+\.\d+\.\d+/ }).last().textContent().catch(() => ''))?.trim() ?? '';
    run.titleHasGlitchText = await page.evaluate(() => /글리치|glitch/i.test(document.body.innerText));
    run.glitchHook = await page.evaluate(() => typeof window.__glitchBattle !== 'undefined');
    run.envNotice = await page.evaluate(() => {
      const m = document.body.innerText.match(/기록을 불러올 수 없습니다[^\n]*/);
      return m ? m[0] : null;
    });
    await shot(page, '01-title-beta621');
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(300);
    await shot(page, '01b-title-beta621-version');
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(200);

    // 라이브 번들 확인
    run.bundle = await page.evaluate(async () => {
      const scripts = Array.from(document.querySelectorAll('script[src]')).map((s) => s.getAttribute('src'));
      let text = '';
      for (const src of scripts) {
        try {
          const r = await fetch(src);
          if (r.ok) text += await r.text();
        } catch { /* ignore */ }
      }
      return {
        scripts,
        bytes: text.length,
        hasBeta621: text.includes('Beta 6.2.1'),
        hasBestKey: text.includes('clocktower.records.best.v1'),
        hasPendingLabel: text.includes('이 탭에만 보관 중'),
        hasWaitingLabel: text.includes('저장 대기 중'),
        hasGlitch: /glitch|글리치/i.test(text),
      };
    });

    await page.getByRole('button', { name: /패치노트/ }).first().click();
    await page.getByText('패치노트').first().waitFor({ timeout: 5000 });
    run.patchVersion = (await page.locator('span', { hasText: /Beta \d+\.\d+\.\d+/ }).first().textContent().catch(() => ''))?.trim() ?? '';
    run.patchTitle = (await page.locator('article h3').first().textContent().catch(() => ''))?.trim() ?? '';
    run.patchHasStability = await page.evaluate(() => /기록 저장 안정성 개선/.test(document.body.innerText));
    run.patchHasMultiTabRace = await page.evaluate(() => /여러 탭에서 동시에 플레이할 때 발생할 수 있는 최고 기록 저장 경합을 개선/.test(document.body.innerText));
    run.patchHasPendingState = await page.evaluate(() => /저장 대기 중/.test(document.body.innerText) && /이 탭에만 보관 중/.test(document.body.innerText));
    run.patchHasKeepFormat = await page.evaluate(() => /기존 최고 기록·저장 형식 유지/.test(document.body.innerText));
    run.patchHasRefreshAdvice = await page.evaluate(() => /업데이트 이전에 열어 둔 게임 탭은 한 번 새로고침/.test(document.body.innerText));
    run.patchBodyTop = (await page.locator('article li').first().textContent().catch(() => ''))?.trim().slice(0, 220) ?? '';
    await shot(page, '02-patch-notes-beta621');

    const closeBtn = page.locator('button[aria-label="패치노트 닫기"]').first();
    if ((await closeBtn.count()) && (await closeBtn.isVisible())) await closeBtn.click();
    else await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    run.patchClosed = (await page.locator('[role="dialog"]').count()) === 0;

    await page.getByRole('button', { name: /보스 변경/ }).click();
    await page.getByText('보스 선택').waitFor({ timeout: 10000 });
    run.rosterTexts = await page.evaluate(() =>
      Array.from(document.querySelectorAll('button'))
        .map((b) => (b.textContent ?? '').replace(/\s+/g, ' ').trim())
        .filter((t) => ['크로노', '기어 나이트', '보이드', '미러', '글리치', 'Glitch'].some((n) => t.includes(n))),
    );
    run.rosterHasGlitch = await page.evaluate(() => /글리치|glitch/i.test(document.body.innerText));
    run.rosterBossNames = ['크로노', '기어 나이트', '보이드', '미러'].filter((n) => (run.rosterTexts ?? []).some((t) => t.includes(n)));
    run.rosterCount = (run.rosterBossNames ?? []).length;
    await shot(page, '03-boss-roster-beta621');
    report.runs.push(run);
    await context.close();
  }

  // ── 실행 2: 미러·기존 3보스 전투 진입 → 기록 없이 나가기 ─────────────
  {
    const { context, page } = await newPage({ width: 390, height: 844 });
    const run = { label: 'boss-entries', entries: [] };
    await page.goto(URL, { waitUntil: 'networkidle' });
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 30000 });
    for (const [name, title, shotName] of [
      ['미러', '거울의 수호자 미러', '04-mirror-beta621'],
      ['크로노', '시계탑의 관리자 크로노', null],
      ['기어 나이트', '기계 탑의 수호자 기어 나이트', null],
      ['보이드', '공허의 지배자 보이드', null],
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
      await page.waitForTimeout(1200);
      if (shotName) await shot(page, shotName);
      if (name === '미러') {
        run.mirrorClock = await page.evaluate(() => window.__mirrorBattle?.read?.().clock ?? null);
      }
      run.entries.push({ boss: name, entered, dbWrites: report.dbWrites.length - before });
      await leaveWithoutRecord(page);
    }
    await shot(page, '05-back-to-title-beta621');
    report.runs.push(run);
    await context.close();
  }
} finally {
  await browser.close();
  report.finishedAt = new Date().toISOString();
  writeFileSync(join(OUT, 'result.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify({
    site: report.site,
    httpStatus: report.httpStatus,
    ok: report.consoleErrors.length === 0 && report.failedRequests.length === 0 && report.dbWrites.length === 0,
    dbWrites: report.dbWrites,
    dbGets: report.dbGets,
    consoleErrors: report.consoleErrors,
    failedRequests: report.failedRequests,
    runs: report.runs,
    shots: report.shots,
  }, null, 2));
}
