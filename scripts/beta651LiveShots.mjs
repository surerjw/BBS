/**
 * CMD-20261225-060 P4 — 라이브 대표 스크린숏(통합 기록 카드·전투 성장 비교·Vercel 환경 안내) 실제 배포본 캡처.
 * 결과: docs/data/beta-651/live/{40-title-records-card-beta651.png, 42-result-growth-improved-beta651.png,
 *       41-vercel-env-notice-beta651.png(vercel/), 44-mobile-390-title-records-card-beta651.png}
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { initScript as qaLibInit, readState } from './recordsGrowthUxCmd059Lib.mjs';

const PAGES = 'https://surerjw.github.io/BBS/';
const VERCEL = 'https://bbs-chrono.vercel.app/';
const OUT = join('docs', 'data', 'beta-651', 'live');
mkdirSync(OUT, { recursive: true });
const T0 = '2026-12-29T00:00:00.000Z';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mkRec = (boss, ms, cyc, stg, rv) => ({
  key: `${boss}:endless:impossible:survival`, bossId: boss, mode: 'endless', difficulty: 'impossible', metric: 'survival',
  survivalMs: ms, survivalSeconds: Math.floor(ms / 1000), cycle: cyc, stage: stg, reachVersion: rv, hpLeft: 0, outcome: 'defeat',
  achievedAt: T0, updatedAt: T0, schemaVersion: 1, synced: true, syncId: `seed-${boss}`, syncedAt: T0,
});
const mkAch = (ids) => ({
  schemaVersion: 1, updatedAt: T0,
  unlocks: ids.map((id) => ({
    id, bossId: id.startsWith('chrono') ? 'chrono' : 'gearknight', difficulty: 'impossible', unlockedAt: T0, firstUnlockedAt: T0,
    metric: { key: 'cycle12SurvivalMs', value: 12, threshold: 12 }, run: { survivalMs: 600000, cycle: 12, stage: 4, outcome: 'victory' }, schemaVersion: 1,
  })),
  storage: 'local', notice: null, pendingSave: false, pendingReason: null,
});

const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });

async function seedCtx(viewport, best, ach, qa = false) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  await ctx.route('**/rest/v1/**', (r) => r.abort());
  await ctx.addInitScript(({ b, a }) => {
    try {
      localStorage.setItem('clocktower.records.best.v1', JSON.stringify(b));
      localStorage.setItem('clocktower.achievements.v1', JSON.stringify(a));
      localStorage.setItem('__qa_seeded__', '1');
    } catch { /* noop */ }
  }, { b: best, a: ach });
  if (qa) await ctx.addInitScript(qaLibInit);
  return ctx;
}

// 1) Pages: 타이틀 통합 기록 카드(데스크톱·모바일)
{
  const best = { schemaVersion: 1, updatedAt: T0, records: [mkRec('chrono', 184000, 5, 3, 2)] };
  const ach = mkAch(['chrono.cycle12.cleared', 'gear.rotorPerfect']);
  for (const [name, viewport] of [['40-title-records-card-beta651', { width: 1280, height: 900 }], ['44-mobile-390-title-records-card-beta651', { width: 390, height: 844 }]]) {
    const ctx = await seedCtx(viewport, best, ach);
    const page = await ctx.newPage();
    await page.goto(PAGES, { waitUntil: 'load' });
    await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 20000 });
    await sleep(350);
    await page.evaluate(() => {
      const h = [...document.querySelectorAll('h2')].find((el) => (el.innerText || '').includes('나의 전투 기록 · 무한모드'));
      h?.scrollIntoView({ block: 'start' });
      window.scrollBy(0, -24);
    });
    await sleep(300);
    await page.screenshot({ path: join(OUT, `${name}.png`) });
    if (name.startsWith('40-')) await page.screenshot({ path: join(OUT, `${name}-full.png`), fullPage: true });
    await ctx.close();
  }
}

// 2) Pages: 무한모드 성장 비교(개선) 결과 화면
{
  const best = { schemaVersion: 1, updatedAt: T0, records: [mkRec('chrono', 100000, 1, 1, 2)] };
  const ctx = await seedCtx({ width: 390, height: 844 }, best, mkAch([]), true);
  const page = await ctx.newPage();
  await page.goto(PAGES, { waitUntil: 'load' });
  await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 20000 });
  await sleep(300);
  await page.locator('button', { hasText: '무한' }).filter({ has: page.locator('span') }).first().click();
  await sleep(80);
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: /전투 시작/ }).waitFor({ timeout: 12000 });
  await sleep(80);
  await page.getByRole('button', { name: /전투 시작/ }).click();
  const t0 = Date.now();
  while (Date.now() - t0 < 8000) { const st = await readState(page); if (st && st.overlay !== 'intro') break; await sleep(50); }
  await page.evaluate(() => window.__qaPatchClock?.(133000));
  await page.evaluate(() => window.__qaSetProgress?.(2, 1));
  await sleep(120);
  await page.evaluate(() => window.__qaForceDefeat?.());
  const t1 = Date.now();
  while (Date.now() - t1 < 9000) { const st = await readState(page); if (st && st.overlay === 'defeat') break; await sleep(60); }
  await sleep(500);
  await page.screenshot({ path: join(OUT, '42-result-growth-improved-beta651.png') });
  await ctx.close();
}

// 3) Vercel: env-less 환경 안내가 보이는 타이틀 최근 전투 기록 영역
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.goto(VERCEL, { waitUntil: 'load' });
  await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 20000 });
  await page.getByText('이 배포 환경에서는 서버 전투 기록을 이용할 수 없습니다.').first().waitFor({ timeout: 8000 });
  await sleep(300);
  await page.evaluate(() => {
    const p = [...document.querySelectorAll('p')].find((el) => (el.innerText || '').includes('이 배포 환경에서는 서버 전투 기록을 이용할 수 없습니다.'));
    p?.scrollIntoView({ block: 'center' });
  });
  await sleep(300);
  await page.screenshot({ path: join(OUT, 'vercel', '41-vercel-env-notice-beta651.png') });
  await page.screenshot({ path: join(OUT, 'vercel', '41-vercel-env-notice-beta651-full.png'), fullPage: true });
  await ctx.close();
}
await browser.close();
console.log('shots written');
