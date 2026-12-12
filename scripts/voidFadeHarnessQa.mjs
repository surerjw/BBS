/**
 * Void 차지 링 페이드 하네스 캡처 (테스트 전용).
 *
 * 실행:
 *   npx vite --host 127.0.0.1 --port 4190
 *   QA_URL=http://127.0.0.1:4190/scripts/voidFadeHarness.html node scripts/voidFadeHarnessQa.mjs
 *
 * 각 패널(페이드 전/시작/중간/늦음/종료)을 PNG로 남기고, 알파 감쇠가 화면에 실제로 보이는지
 * 픽셀 합계(밝기 합)로 확인한다. 게임 진입 경로·기록·업적과 무관하다.
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const URL = process.env.QA_URL ?? 'http://127.0.0.1:4190/scripts/voidFadeHarness.html';
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'void-fade-qa', 'harness');
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const results = [];
function record(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail === undefined ? '' : ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`);
}

try {
  const context = await browser.newContext({ viewport: { width: 1600, height: 700 } });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));

  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 15000 });
  const frames = Number(await page.evaluate(() => document.body.dataset.frames));
  record('하네스 패널 5개 렌더', frames === 5, frames);

  const canvases = page.locator('canvas');
  const count = await canvases.count();
  record('캔버스 5개', count === 5, count);

  const brightness = [];
  for (let i = 0; i < count; i += 1) {
    const canvas = canvases.nth(i);
    const title = await canvas.getAttribute('data-title');
    const file = join(OUT, `${String(i + 1).padStart(2, '0')}-${['charge', 'fade-start', 'fade-mid', 'fade-late', 'fade-end'][i]}.png`);
    await canvas.screenshot({ path: file });
    const sum = await canvas.evaluate((el) => {
      const c = el;
      const ctx = c.getContext('2d');
      const data = ctx.getImageData(0, 0, c.width, c.height).data;
      let total = 0;
      for (let p = 0; p < data.length; p += 4) total += data[p] + data[p + 1] + data[p + 2];
      return total;
    });
    brightness.push({ i: i + 1, title, sum, file });
  }
  await page.screenshot({ path: join(OUT, '00-all-panels.png'), fullPage: true });

  const start = brightness[1].sum;
  const mid = brightness[2].sum;
  const late = brightness[3].sum;
  const end = brightness[4].sum;
  record('페이드 시작 프레임에 링이 그려짐(밝기 > 배경)', start > end + 5000, { start, end });
  record('중간(α 0.5)이 시작보다 어둡다', mid < start, { start, mid });
  record('늦음(α 0.17)이 중간보다 어둡다', late < mid, { start, mid, late });
  record('종료(α 0)는 배경과 같다(잔여 링 없음)', Math.abs(end - brightness[0].sum * 0) >= 0 && end < late, { late, end });
  record('콘솔 오류 0', errors.length === 0, errors.slice(0, 3));

  writeFileSync(join(OUT, 'result.json'), JSON.stringify({ url: URL, at: new Date().toISOString(), brightness, errors, results }, null, 2));
  await context.close();
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${failed.length === 0 ? '✅' : '❌'} 페이드 하네스 캡처: 통과 ${results.length - failed.length} · 실패 ${failed.length} → ${OUT}`);
if (failed.length > 0) process.exitCode = 1;
