/**
 * Mirror S2 사람 판독 시트 캡처 (Playwright).
 *
 * 실행: npm run qa:mirror-s2-sheet  (vite dev 서버 필요)
 * 환경: QA_URL(기본 .../BBS/scripts/mirrorS2Sheet.html) · QA_OUT
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const URL = process.env.QA_URL ?? 'http://127.0.0.1:4191/BBS/scripts/mirrorS2Sheet.html';
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'mirror-s2', 'human');
mkdirSync(OUT, { recursive: true });

const SECTIONS = [
  ['sec-a', '01-480-304-color-mono'],
  ['sec-b', '02-body-clone'],
  ['sec-c', '03-b4-vs-b3'],
  ['sec-c2', '03b-b2-solid-dashed'],
  ['sec-c3', '03c-b3-solid-dashed'],
  ['sec-d', '04-b4-b3-sequence'],
  ['sec-e', '05-colorblind'],
];

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1080, height: 1400 }, deviceScaleFactor: 1 });
const page = await context.newPage();
const consoleErrors = [];
page.on('console', (m) => {
  if (m.type() === 'error') consoleErrors.push(m.text());
});
page.on('pageerror', (e) => consoleErrors.push(String(e)));

const report = { url: URL, files: [], consoleErrors };

try {
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__mirrorS2Sheet?.ready === true, null, { timeout: 20000 });
  for (const [id, name] of SECTIONS) {
    const el = page.locator(`#${id}`);
    await el.scrollIntoViewIfNeeded();
    const file = join(OUT, `${name}.png`);
    await el.screenshot({ path: file });
    const box = await el.boundingBox();
    report.files.push({ id, name, file, width: box?.width, height: box?.height });
    console.log(`${name}: ${Math.round(box?.width ?? 0)}×${Math.round(box?.height ?? 0)}`);
  }
  console.log(`저장: ${OUT} · 콘솔 오류 ${consoleErrors.length}건`);
} catch (error) {
  report.error = String(error);
  console.log('FAIL', String(error));
} finally {
  writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(report, null, 2));
  await browser.close();
}
process.exit(report.error ? 1 : 0);
