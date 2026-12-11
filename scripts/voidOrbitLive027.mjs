/**
 * 배포본 라이브 관찰 — 연습 모드 '궤도 탄막'의 파동 수와 잔상 유무 (CMD-20261212-027).
 *
 * 실행: LD_LIBRARY_PATH=... PLAYWRIGHT_BROWSERS_PATH=... node scripts/voidOrbitLive027.mjs
 * 게임 코드·DB를 건드리지 않는다. **연습 모드만** 쓴다(기록·업적·최고 기록 대상 아님).
 * 목적: 연습 모드 공격 창(450f = 7.5초)에서 4번째 파동이 실제로 나오지 않는지,
 *       그에 따라 정리 잔상이 화면에 나타나지 않는지 배포본에서 확인한다.
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const URL_ = process.env.QA_URL || 'https://surerjw.github.io/BBS/';
const OUT = process.env.QA_OUT || path.join('docs', 'data', 'void-qa-20261212', 'cmd027', 'live-orbit');
fs.mkdirSync(OUT, { recursive: true });

const consoleErrors = [];
const consoleWarnings = [];
const pageErrors = [];
const supabaseWrites = [];
const supabaseRequests = [];
const report = { url: URL_, startedAt: new Date().toISOString(), frames: [] };

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
const page = await context.newPage();
page.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push(msg.text());
  else if (msg.type() === 'warning') consoleWarnings.push(msg.text());
});
page.on('pageerror', (err) => pageErrors.push(String(err)));
page.on('request', (req) => {
  const url = req.url();
  if (!url.includes('supabase')) return;
  supabaseRequests.push(`${req.method()} ${url.split('?')[0]}`);
  if (req.method() !== 'GET') supabaseWrites.push(`${req.method()} ${url.split('?')[0]}`);
});

await page.goto(URL_, { waitUntil: 'networkidle', timeout: 60000 });
await page.waitForTimeout(1200);
report.version = (await page.locator('text=/Beta\\s*4\\.\\d+\\.\\d+/').first().textContent().catch(() => null))?.trim() ?? null;
report.bundles = await page.evaluate(() =>
  [...document.querySelectorAll('script[src]')].map((s) => s.getAttribute('src')).filter((s) => s && s.includes('index')),
);
const storageBefore = await page.evaluate(() => {
  const out = {};
  for (let i = 0; i < localStorage.length; i++) out[localStorage.key(i)] = localStorage.getItem(localStorage.key(i))?.length ?? 0;
  return out;
});

await page.getByRole('button', { name: '패턴 연습' }).first().click();
await page.waitForTimeout(300);
await page.getByRole('button', { name: '보이드', exact: true }).first().click();
await page.waitForTimeout(200);
await page.getByRole('button', { name: /궤도 탄막/ }).first().click();
await page.waitForTimeout(200);
await page.getByRole('button', { name: /기본형/ }).first().click();
await page.waitForTimeout(600);
const startBtn = page.getByRole('button', { name: /연습 시작/ }).first();
if (await startBtn.count()) await startBtn.click();

const canvas = page.locator('canvas').first();
const t0 = Date.now();
let step = 0;
while (Date.now() - t0 < 12000) {
  step += 1;
  const elapsed = Date.now() - t0;
  if (step % 3 === 0) {
    const name = `f-${String(step).padStart(2, '0')}-${String(elapsed).padStart(5, '0')}ms`;
    const file = path.join(OUT, `${name}.png`);
    await canvas.screenshot({ path: file });
    report.frames.push({ step, elapsed, file: path.relative(process.cwd(), file) });
  }
  const wave = step % 6;
  const key = wave < 2 ? 'ArrowLeft' : wave < 4 ? 'ArrowRight' : wave < 5 ? 'ArrowUp' : 'ArrowDown';
  await page.keyboard.down(key);
  await page.waitForTimeout(180);
  await page.keyboard.up(key);
  await page.waitForTimeout(120);
}
report.hudSnippet = (await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '))).slice(0, 400);

await page.getByRole('button', { name: '타이틀로' }).first().click();
const armed = page.getByRole('button', { name: '기록 없이 나가기' }).first();
if (await armed.count()) await armed.click();
await page.waitForTimeout(600);
const storageAfter = await page.evaluate(() => {
  const out = {};
  for (let i = 0; i < localStorage.length; i++) out[localStorage.key(i)] = localStorage.getItem(localStorage.key(i))?.length ?? 0;
  return out;
});
report.storage = { before: storageBefore, after: storageAfter };
report.storage.unchanged =
  Object.keys(storageBefore).sort().join() === Object.keys(storageAfter).sort().join() &&
  Object.entries(storageBefore).every(([k, v]) => storageAfter[k] === v);
report.consoleErrors = consoleErrors;
report.consoleWarnings = consoleWarnings;
report.pageErrors = pageErrors;
report.supabase = { requests: supabaseRequests, writes: supabaseWrites };
report.finishedAt = new Date().toISOString();
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(report, null, 1));
console.log(JSON.stringify({ ...report, frames: report.frames.length }, null, 1));
await browser.close();
