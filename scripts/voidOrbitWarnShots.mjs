/**
 * 궤도 예고 렌더 확인용 캡처(CMD-20261211-026) — 연습 모드 '궤도 탄막'에서 연속 프레임을 남긴다.
 * 실행: QA_URL=http://localhost:8081/BBS/ QA_OUT=docs/data/void-qa-20261212/orbit-warn node scripts/voidOrbitWarnShots.mjs
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const URL_ = process.env.QA_URL || 'https://surerjw.github.io/BBS/';
const OUT = process.env.QA_OUT || path.join('docs', 'data', 'void-qa-20261212', 'orbit-warn');
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));

await page.goto(URL_, { waitUntil: 'networkidle', timeout: 60000 });
await page.waitForTimeout(800);
await page.getByRole('button', { name: '패턴 연습' }).first().click();
await page.waitForTimeout(300);
await page.getByRole('button', { name: '보이드', exact: true }).first().click();
await page.getByRole('button', { name: /궤도 탄막/ }).first().click();
await page.getByRole('button', { name: /기본형/ }).first().click();
await page.waitForTimeout(500);
const startBtn = page.getByRole('button', { name: /연습 시작/ }).first();
if (await startBtn.count()) await startBtn.click();

const canvas = page.locator('canvas').first();
const files = [];
for (let i = 0; i < 24; i++) {
  const file = path.join(OUT, `frame-${String(i).padStart(2, '0')}.png`);
  await canvas.screenshot({ path: file });
  files.push(file);
  // 살짝 움직여 예고가 화면에 들어오게 한다.
  await page.keyboard.down(i % 2 === 0 ? 'ArrowLeft' : 'ArrowRight');
  await page.waitForTimeout(70);
  await page.keyboard.up(i % 2 === 0 ? 'ArrowLeft' : 'ArrowRight');
  await page.waitForTimeout(60);
}
fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify({ url: URL_, frames: files.length, errors }, null, 1));
console.log(JSON.stringify({ frames: files.length, errors }, null, 1));
await page.getByRole('button', { name: '타이틀로' }).first().click();
const armed = page.getByRole('button', { name: '기록 없이 나가기' }).first();
if (await armed.count()) await armed.click();
await browser.close();
