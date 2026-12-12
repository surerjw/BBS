/**
 * Mirror S0 프레임 캡처 (Playwright).
 *
 * 실행: npm run qa:mirror-frames  (먼저 `npx vite --host 127.0.0.1 --port 4191` 필요)
 * 환경: QA_URL(기본 http://127.0.0.1:4191/scripts/mirrorFrames.html) · QA_OUT
 *
 * 하는 일
 * - 하네스 페이지의 각 캔버스를 PNG로 저장한다(스크린숏 증거).
 * - 픽셀 통계(예고 화소 수·대비)를 뽑아 JSON으로 남긴다.
 * - 렌더가 보고한 **예고 도형 수**를 그대로 기록한다(ME-21: B4 = 1도형).
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const URL = process.env.QA_URL ?? 'http://127.0.0.1:4191/scripts/mirrorFrames.html';
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'mirror-s0', 'shots');
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1560, height: 1000 } });
const page = await context.newPage();
const consoleErrors = [];
page.on('console', (m) => {
  if (m.type() === 'error') consoleErrors.push(m.text());
});
page.on('pageerror', (e) => consoleErrors.push(String(e)));

const report = { url: URL, panels: [], consoleErrors };

try {
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__mirrorHarness?.ready === true, null, { timeout: 20000 });
  const panels = await page.evaluate(() => window.__mirrorHarness.panels);

  for (const panel of panels) {
    const canvas = page.locator(`canvas[data-panel="${panel.id}"]`);
    await canvas.scrollIntoViewIfNeeded();
    const file = join(OUT, `${panel.id}.png`);
    await canvas.screenshot({ path: file });
    const stats = await page.evaluate((id) => window.__mirrorHarness.analyze(id), panel.id);
    const counts = await page.evaluate((id) => window.__mirrorHarness.counts(id), panel.id);
    const entry = { id: panel.id, label: panel.label, file, ...stats, counts };
    report.panels.push(entry);
    console.log(
      `PASS ${panel.id}: warn=${stats.warnPixels}px contrast=${stats.contrast.toFixed(2)}:1 shapes=${counts.shapes} units=${counts.units} points=[${counts.points}] segments=[${counts.segments}]`,
    );
  }

  // 하네스 전체 페이지도 한 장 남긴다(색 제거 전후 비교용).
  await page.screenshot({ path: join(OUT, '00-page.png'), fullPage: false });
} catch (error) {
  report.error = String(error);
  console.log('FAIL', String(error));
} finally {
  writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  console.log(`저장: ${join(OUT, 'report.json')} · 콘솔 오류 ${consoleErrors.length}건`);
  await browser.close();
}
process.exit(report.error ? 1 : 0);
