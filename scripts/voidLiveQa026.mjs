/**
 * Void 라이브 실플레이 확인 — 배포본 관찰 하네스 (CMD-20261211-026).
 *
 * 실행: node scripts/voidLiveQa026.mjs
 *   QA_URL=https://surerjw.github.io/BBS/ QA_OUT=docs/data/void-qa-20261212/live node scripts/voidLiveQa026.mjs
 *
 * 게임 코드·DB를 건드리지 않는다. **연습 모드만** 사용한다(연습 모드는 DB 저장 대상이 아니고
 * 최고 기록·업적도 갱신하지 않는다). 패배하지 않도록 8~10초만 관찰한 뒤 기록 없이 나간다.
 * 모으는 것: 콘솔 오류·경고, pageerror, 네트워크 실패, supabase 쓰기 요청 수,
 * rAF 프레임 수(실효 fps), 화면 텍스트(HUD), 캔버스 크기, 스크린숍.
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const URL_ = process.env.QA_URL || 'https://surerjw.github.io/BBS/';
const OUT = process.env.QA_OUT || path.join('docs', 'data', 'void-qa-20261212', 'live');
fs.mkdirSync(OUT, { recursive: true });

const consoleErrors = [];
const consoleWarnings = [];
const pageErrors = [];
const failedRequests = [];
const supabaseWrites = [];
const supabaseRequests = [];
const report = { url: URL_, startedAt: new Date().toISOString(), screens: [], durations: {} };

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
const page = await context.newPage();
page.on('console', (msg) => {
  const text = msg.text();
  if (msg.type() === 'error') consoleErrors.push(text);
  else if (msg.type() === 'warning') consoleWarnings.push(text);
});
page.on('pageerror', (err) => pageErrors.push(String(err)));
page.on('requestfailed', (req) => failedRequests.push(`${req.method()} ${req.url()} ${req.failure()?.errorText ?? ''}`));
page.on('request', (req) => {
  const url = req.url();
  if (!url.includes('supabase')) return;
  supabaseRequests.push(`${req.method()} ${url.split('?')[0]}`);
  if (req.method() !== 'GET') supabaseWrites.push(`${req.method()} ${url.split('?')[0]}`);
});

const t0 = Date.now();
await page.goto(URL_, { waitUntil: 'networkidle', timeout: 60000 });
await page.waitForTimeout(1200);
report.durations.loadMs = Date.now() - t0;

// 배포본 버전·번들 이름
report.version = (await page.locator('text=/Beta\\s*4\\.\\d+\\.\\d+/').first().textContent().catch(() => null))?.trim() ?? null;
report.bundles = await page.evaluate(() =>
  [...document.querySelectorAll('script[src]')].map((s) => s.getAttribute('src')).filter((s) => s && s.includes('index')),
);
report.titleText = (await page.locator('h1').first().textContent().catch(() => ''))?.replace(/\s+/g, ' ').trim();

// localStorage 스냅숏(전후 비교용) — 기록 보호 확인
const storageBefore = await page.evaluate(() => {
  const out = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    out[k] = localStorage.getItem(k)?.length ?? 0;
  }
  return out;
});

async function shot(name) {
  const file = path.join(OUT, `${name}.png`);
  await page.screenshot({ path: file });
  return file;
}

async function measureFps(ms) {
  return page.evaluate(
    (duration) =>
      new Promise((resolve) => {
        let frames = 0;
        const start = performance.now();
        const loop = () => {
          frames += 1;
          if (performance.now() - start < duration) requestAnimationFrame(loop);
          else resolve({ frames, ms: performance.now() - start });
        };
        requestAnimationFrame(loop);
      }),
    ms,
  );
}

/** 캔버스에서 10프레임 동안 화면이 변하는지(그리기 갱신) 확인. */
async function canvasSignature() {
  return page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return null;
    return { w: canvas.width, h: canvas.height, rect: canvas.getBoundingClientRect().width };
  });
}

async function pressKey(key, ms) {
  await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  await page.keyboard.up(key);
}

async function backToTitle() {
  const exit = page.getByRole('button', { name: '타이틀로' }).first();
  if (await exit.count()) {
    await exit.click();
    const armed = page.getByRole('button', { name: '기록 없이 나가기' }).first();
    if (await armed.count()) await armed.click();
  }
  await page.waitForTimeout(600);
}

report.fps = { desktop: await measureFps(2000) };
report.screens.push({ name: 'title', file: await shot('01-title'), text: report.titleText, version: report.version });

// ── 패턴 연습 → 보이드 → 각 패턴을 8초 관찰 ────────────────────────────────
const patterns = [
  { label: '특이점 붕괴', slug: 'collapse', playMs: 9000 },
  { label: '중력 반전', slug: 'flip', playMs: 7000 },
  { label: '궤도 탄막', slug: 'orbit', playMs: 9000 },
  { label: '공간 압축', slug: 'compress', playMs: 12000 },
];

for (const [index, pattern] of patterns.entries()) {
  await page.getByRole('button', { name: '패턴 연습' }).first().click();
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: '보이드', exact: true }).first().click();
  await page.waitForTimeout(200);
  await page.getByRole('button', { name: new RegExp(pattern.label) }).first().click();
  await page.waitForTimeout(200);
  const selectShot = await shot(`02-practice-${index + 1}-${pattern.slug}`);
  await page.getByRole('button', { name: /기본형/ }).first().click();
  await page.waitForTimeout(600);
  const startBtn = page.getByRole('button', { name: /연습 시작/ }).first();
  if (await startBtn.count()) {
    await startBtn.click();
    await page.waitForTimeout(500);
  }

  const canvas = await canvasSignature();
  const headerText = (await page.locator('h1').first().textContent().catch(() => ''))?.replace(/\s+/g, ' ').trim();
  const frameA = await page.locator('canvas').first().screenshot();
  await page.waitForTimeout(400);
  const frameB = await page.locator('canvas').first().screenshot();
  const canvasAnimating = Buffer.compare(frameA, frameB) !== 0;
  const bulletsSeen = new Set();
  // 8~12초 동안 키보드로 움직인다(자동 피격 최소화: 구석으로 몰지 않고 좌우 완만).
  const fps = await measureFps(2000);
  const start = Date.now();
  let step = 0;
  while (Date.now() - start < pattern.playMs) {
    step += 1;
    const wave = step % 6;
    const key = wave < 2 ? 'ArrowLeft' : wave < 4 ? 'ArrowRight' : wave < 5 ? 'ArrowUp' : 'ArrowDown';
    await pressKey(key, 220);
    // 화면 텍스트(HUD)에서 하트 상태를 읽는다.
    const body = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
    const heartMatch = body.match(/♥\s*(\d)/) || body.match(/하트\s*(\d)/);
    if (heartMatch) bulletsSeen.add(heartMatch[1]);
  }
  const bodyText = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 400));
  const file = await shot(`03-play-${index + 1}-${pattern.slug}`);
  report.screens.push({
    name: pattern.slug,
    file,
    selectShot,
    headerText,
    canvas,
    canvasAnimating,
    fps,
    hudSnippet: bodyText,
    heartValues: [...bulletsSeen],
  });
  await backToTitle();
}

// ── 타이틀 복귀 후 상태 확인 ────────────────────────────────────────────────
report.backToTitle = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 200));
const storageAfter = await page.evaluate(() => {
  const out = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    out[k] = localStorage.getItem(k)?.length ?? 0;
  }
  return out;
});
report.storage = { before: storageBefore, after: storageAfter, sameKeys: Object.keys(storageBefore).sort().join() === Object.keys(storageAfter).sort().join() };
report.storage.unchanged = Object.entries(storageBefore).every(([k, v]) => storageAfter[k] === v);
report.consoleErrors = consoleErrors;
report.consoleWarnings = consoleWarnings;
report.pageErrors = pageErrors;
report.failedRequests = failedRequests;
report.supabase = { requests: supabaseRequests, writes: supabaseWrites };
report.finishedAt = new Date().toISOString();

fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(report, null, 1));
await browser.close();
console.log(JSON.stringify({ ...report, screens: report.screens.map((s) => ({ ...s, file: path.relative(process.cwd(), s.file), selectShot: s.selectShot ? path.relative(process.cwd(), s.selectShot) : undefined })) }, null, 1));
