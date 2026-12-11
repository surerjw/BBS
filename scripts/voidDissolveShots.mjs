/**
 * 4번째 파동 정리 잔상 렌더 확인 캡처 (CMD-20261212-027).
 * 실행: node scripts/voidDissolveShots.mjs
 *   → scripts/voidDissolveHarness.ts를 esbuild로 브라우저 번들로 묶어, Playwright Chromium이
 *     실제 캔버스에 그린 프레임을 저장한다. 게임 코드·배포본은 건드리지 않는다.
 */
import { chromium } from 'playwright';
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.join('docs', 'data', 'void-qa-20261212', 'cmd027', 'dissolve');
fs.mkdirSync(OUT, { recursive: true });

const bundle = await build({
  entryPoints: ['scripts/voidDissolveHarness.ts'],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  write: false,
});
const js = bundle.outputFiles[0].text;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 720, height: 640 }, deviceScaleFactor: 2 });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.setContent(
  `<!doctype html><html><body style="margin:0;background:#05040a">
   <canvas id="c" width="480" height="480" style="display:block"></canvas>
   <script>${js}</script></body></html>`,
);

const canvas = page.locator('#c');
const frames = [];
const diff = [];
const shot = async (name) => {
  const file = path.join(OUT, `${name}.png`);
  await canvas.screenshot({ path: file });
  frames.push(file);
};

const start = await page.evaluate(() => window.__void.setup(7));
const reached = await page.evaluate(() => window.__void.runToCleanup(900));
await shot('00-cleanup-frame');
diff.push({ name: 'cleanup', ...(await page.evaluate(() => window.__void.diff())) });
await page.evaluate(() => window.__void.render());

// 잔상이 남아 있는 동안 프레임별로 저장.
for (let i = 1; i <= 13; i++) {
  await page.evaluate((n) => window.__void.step(n), 1);
  const state = await page.evaluate(() => window.__void.diff());
  diff.push({ name: `after-${i}`, ...state });
  if (state.dissolveCount > 0) await shot(`${String(i).padStart(2, '0')}-dissolve-${i}`);
}

const meta = { url: 'inline harness (esbuild + Playwright)', start, reached, frames: frames.length, diff, errors };
fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify(meta, null, 1));
console.log(JSON.stringify({ start, reached, frames: frames.length, errors, diff }, null, 1));
await browser.close();
