/**
 * Void 모바일 조작 검증 (CMD-20261212-028) — 배포본을 모바일 뷰포트로 열고
 * 조이스틱 포인터 입력이 실제로 플레이어를 움직이는지 캔버스 픽셀로 확인한다.
 *
 * 게임 코드는 건드리지 않고, 배포본(`https://surerjw.github.io/BBS/`)만 사용한다.
 * 기록 보호: 무한모드 진입은 '기록 없이 나가기' 흐름만 쓰고, 종료 후 localStorage가 그대로인지 확인한다.
 * (무한모드는 오래 버티면 기록을 남길 수 있으므로 각 시도는 10초 이내로 끊는다.)
 *
 * 실행:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   QA_OUT=docs/data/void-qa-20261212/cmd028/mobile-input node scripts/voidMobileInput028.mjs
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const URL_ = process.env.QA_URL || 'https://surerjw.github.io/BBS/';
const OUT = process.env.QA_OUT || path.join('docs', 'data', 'void-qa-20261212', 'cmd028', 'mobile-input');
fs.mkdirSync(OUT, { recursive: true });

const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const VIEWPORTS = [
  { id: '360x640', width: 360, height: 640, dpr: 2, ua: UA_ANDROID },
  { id: '390x844', width: 390, height: 844, dpr: 3, ua: UA_ANDROID },
].filter((v) => !process.env.QA_VIEWPORTS || process.env.QA_VIEWPORTS.split(',').includes(v.id));

/** 캔버스에서 플레이어(하트 #f43f5e) 무게중심을 찾는다. 좌표는 아레나(480) 단위. */
const FIND_PLAYER = () => {
  const canvas = document.querySelector('canvas');
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const { width, height } = canvas;
  const data = ctx.getImageData(0, 0, width, height).data;
  let sumX = 0;
  let sumY = 0;
  let n = 0;
  let minX = width;
  let maxX = 0;
  let minY = height;
  let maxY = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      // #f43f5e = (244, 63, 94). 그림자·하이라이트를 제외한 본체만 잡는다.
      if (r > 225 && g < 90 && b > 60 && b < 130) {
        sumX += x;
        sumY += y;
        n += 1;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (n < 20) return { found: false, pixels: n };
  return {
    found: true,
    pixels: n,
    x: +(sumX / n).toFixed(2),
    y: +(sumY / n).toFixed(2),
    box: { minX, maxX, minY, maxY },
    canvas: { width, height },
  };
};

const JOYSTICK = () => {
  const base = [...document.querySelectorAll('div')].find((el) => String(el.className).includes('h-28 w-28'));
  if (!base) return null;
  const knob = base.querySelector('div');
  const rect = base.getBoundingClientRect();
  return {
    rect: { x: rect.x, y: rect.y, w: rect.width, h: rect.height, cx: rect.x + rect.width / 2, cy: rect.y + rect.height / 2 },
    knob: knob ? knob.style.transform : null,
  };
};

async function enterVoidEndless(page) {
  await page.goto(URL_, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: /보스 변경/ }).click({ timeout: 5000 });
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: /보이드/ }).first().click({ timeout: 5000 });
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: /^무한/ }).first().click({ timeout: 5000 });
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: /보스전 도전/ }).click({ timeout: 5000 });
  await page.waitForTimeout(900);
  const start = page.getByRole('button', { name: /전투 시작/ });
  if (await start.count()) await start.first().click({ timeout: 4000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(200);
}

const results = {};
const browser = await chromium.launch({ args: ['--no-sandbox', '--disable-gpu'] });

for (const vp of VIEWPORTS) {
  const ctx = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: vp.dpr,
    isMobile: true,
    hasTouch: true,
    userAgent: vp.ua,
  });
  const page = await ctx.newPage();
  const errors = [];
  const requests = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 200));
  });
  page.on('pageerror', (e) => errors.push(`PAGEERROR ${e.message.slice(0, 200)}`));
  page.on('request', (r) => {
    if (r.url().includes('supabase')) requests.push(`${r.method()} ${r.url().split('?')[0]}`);
  });
  await enterVoidEndless(page);
  const lsBefore = await page.evaluate(() => JSON.stringify(localStorage));
  const js0 = await page.evaluate(JOYSTICK);
  const p0 = await page.evaluate(FIND_PLAYER);
  await page.screenshot({ path: path.join(OUT, `${vp.id}-01-before.png`) });

  const rec = { viewport: vp.id, joystick: js0, playerBefore: p0, steps: [], errors, requests, lsBefore };

  if (js0) {
    // 왼쪽으로 40px 끌기(조이스틱 반경 42px 안).
    const y = js0.rect.cy;
    await page.mouse.move(js0.rect.cx, y);
    await page.mouse.down();
    await page.mouse.move(js0.rect.cx - 40, y, { steps: 8 });
    await page.waitForTimeout(120);
    rec.knobDuring = (await page.evaluate(JOYSTICK))?.knob ?? null;
    await page.waitForTimeout(700);
    const pLeft = await page.evaluate(FIND_PLAYER);
    await page.screenshot({ path: path.join(OUT, `${vp.id}-02-hold-left.png`) });
    await page.mouse.up();
    await page.waitForTimeout(300);
    rec.knobAfter = (await page.evaluate(JOYSTICK))?.knob ?? null;
    const pRest = await page.evaluate(FIND_PLAYER);

    // 오른쪽으로 40px 끌기.
    await page.mouse.move(js0.rect.cx, y);
    await page.mouse.down();
    await page.mouse.move(js0.rect.cx + 40, y, { steps: 8 });
    await page.waitForTimeout(700);
    const pRight = await page.evaluate(FIND_PLAYER);
    await page.mouse.up();
    await page.waitForTimeout(200);

    rec.steps.push({
      action: 'hold-left-700ms',
      player: pLeft,
      dx: p0?.found && pLeft?.found ? +(pLeft.x - p0.x).toFixed(2) : null,
    });
    rec.steps.push({ action: 'release-300ms', player: pRest });
    rec.steps.push({
      action: 'hold-right-700ms',
      player: pRight,
      dx: p0?.found && pRight?.found ? +(pRight.x - p0.x).toFixed(2) : null,
    });
  }

  // 기록 보호: 나가기(기록 없이) 후 localStorage 비교.
  try {
    await page.getByRole('button', { name: /^타이틀로$/ }).first().click({ timeout: 2000 });
    await page.waitForTimeout(400);
    await page.getByRole('button', { name: /^기록 없이 나가기$/ }).first().click({ timeout: 3000 });
    await page.waitForTimeout(800);
  } catch {
    rec.exitNote = '나가기 버튼을 찾지 못함(전투 10초 이내라 기록 미저장 상태로 창을 닫는다)';
  }
  rec.lsAfter = await page.evaluate(() => JSON.stringify(localStorage));
  rec.lsUnchanged = rec.lsBefore === rec.lsAfter;
  rec.dbWrites = rec.requests.filter((r) => r.startsWith('POST') || r.startsWith('PATCH'));
  results[vp.id] = rec;
  await ctx.close();
  console.log(`done ${vp.id}`);
}

await browser.close();
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 1));
console.log(`wrote ${path.join(OUT, 'results.json')}`);
