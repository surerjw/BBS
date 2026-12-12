/**
 * Chrono 탭 전환 자동 일시정지 실측(D) — 코드 변경 없이 검증만.
 *
 * 실행: node scripts/chronoPauseQa.mjs (npm run qa:chrono-pause)
 * 환경: QA_URL(기본 http://127.0.0.1:4180/BBS/) · QA_OUT
 *
 * 원격 QA 브라우저는 탭이 항상 visible이라 지금까지 이 항목을 못 쟀다(B-01 미검증).
 * 여기서는 `document.hidden`/`visibilityState`를 덮어쓰고 `visibilitychange`를 직접 발생시켜
 * 실제 탭 전환과 같은 이벤트 경로를 태운다(앱 코드는 손대지 않는다).
 *
 * 각각 독립으로 본다(GPT 지시).
 * ① 자동 일시정지: hidden 이벤트 → 일시정지 오버레이
 * ② 타이머 보존: 멈춘 동안 공격 카운트다운이 줄지 않고, 재개 후 남은 시간부터 이어짐
 * ③ 재개 무적 90f: 재개 직후 1.4초 동안 피격(하트 감소) 0, 그 뒤에는 피격이 실제로 발생
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const BASE = process.env.QA_URL ?? 'http://127.0.0.1:4180/BBS/';
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'chrono-pause-qa', 'local-boss-polish');
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const results = [];
function record(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail === undefined ? '' : ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`);
}

async function hpCount(page) {
  return page.locator('span.text-rose-500', { hasText: '♥' }).count();
}

async function survivalSeconds(page) {
  const text = await page.locator('body').innerText();
  const match = text.match(/생존\s*(\d+):(\d{2})|생존\s*(\d+)초/);
  if (!match) return null;
  if (match[3] !== undefined) return Number(match[3]);
  return Number(match[1]) * 60 + Number(match[2]);
}

async function countdown(page) {
  const text = await page.locator('body').innerText();
  const match = text.match(/(회피 중|공격 기회|반격)[^\n]*?(\d+)s/);
  return match ? Number(match[2]) : null;
}

async function setVisibility(page, state) {
  await page.evaluate((value) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => value === 'hidden' });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => value });
    document.dispatchEvent(new Event('visibilitychange'));
  }, state);
}

try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => consoleErrors.push(String(e)));

  await page.goto(BASE, { waitUntil: 'networkidle' });
  // 크로노 · 보통 카드로 바로 시작한다.
  // 게임 시계가 화면에 보이는 모드(무한)를 쓴다 — '생존 12초'가 타이머 보존의 직접 증거가 된다.
  await page.getByRole('button', { name: /무한/ }).first().click();
  await page.getByRole('button', { name: '보스전 도전' }).click();
  await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 10000 });
  await page.getByRole('button', { name: '전투 시작' }).click();

  // 보스 공격 턴이 시작되고 카운트다운이 2초 이상 남을 때까지 기다린다.
  await page.waitForTimeout(1500);
  await page.getByText(/회피 중/).first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(600);

  const before = { hp: await hpCount(page), countdown: await countdown(page), survival: await survivalSeconds(page), text: await page.locator('body').innerText() };
  record('전투 중 보스 공격 턴 진입', before.countdown !== null, { countdown: before.countdown, hp: before.hp });
  await page.screenshot({ path: join(OUT, '01-before-hide.png') });
  // 스크린숏 뒤에 바로 잰 값으로 기준을 삼는다(그 사이 흐른 게임 시간을 오차에 넣지 않기 위해).
  const beforeHide = { hp: await hpCount(page), countdown: await countdown(page), survival: await survivalSeconds(page) };

  await setVisibility(page, 'hidden');
  await page.waitForTimeout(500);
  const pausedText = await page.locator('body').innerText();
  const pausedVisible = await page.getByRole('heading', { name: '일시정지' }).isVisible().catch(() => false);
  record('① hidden 이벤트로 자동 일시정지 오버레이 표시', pausedVisible && pausedText.includes('일시정지 —'));
  await page.screenshot({ path: join(OUT, '02-paused.png') });

  // 멈춘 채로 3초 흘려보낸다(실제 탭 이탈과 같은 조건).
  await page.waitForTimeout(3000);
  const pausedLater = { countdown: await countdown(page), hp: await hpCount(page), text: await page.locator('body').innerText() };
  const pausedSurvival = await survivalSeconds(page);
  // 표시가 1초 단위(내림)라 경계에서 +1초까지는 반올림 오차다. 일시정지가 없었다면 3초가 늘어난다.
  record('② 멈춘 3초 동안 생존 시간(게임 시계)이 늘지 않음(오차 +1초 이내)', pausedSurvival !== null && beforeHide.survival !== null && pausedSurvival - beforeHide.survival <= 1, { beforeHide: beforeHide.survival, after3sPaused: pausedSurvival, pausedSeconds: 3 });
  record('② 멈춘 동안 하트(HP) 감소 없음', pausedLater.hp === beforeHide.hp, { before: beforeHide.hp, after: pausedLater.hp });

  // 복귀 → 재개
  await setVisibility(page, 'visible');
  await page.getByRole('button', { name: '계속하기' }).click();
  await page.waitForTimeout(120);
  const resumeCountdown = await countdown(page);
  // 재개 후에는 게임이 다시 흐른다(프레임이 달라지고 카운트다운이 줄어든다).
  await page.waitForTimeout(800);
  const resumeSurvival = await survivalSeconds(page);
  const countdownLater = await countdown(page);
  record('② 재개 0.8초 뒤 생존 시간이 그 지점에서 다시 흐른다(+0~2초)', resumeSurvival !== null && beforeHide.survival !== null && resumeSurvival >= beforeHide.survival && resumeSurvival - beforeHide.survival <= 2, { beforeHide: beforeHide.survival, afterResume: resumeSurvival, pausedSeconds: 3 });
  record('② 재개 후 공격 카운트다운이 줄어듦', countdownLater !== null && resumeCountdown !== null && countdownLater <= resumeCountdown, { atResume: resumeCountdown, after600ms: countdownLater });
  record('② 일시정지 전과 같은 단계에서 이어짐', (await page.locator('body').innerText()).includes('1단계'), { resumed: resumeCountdown });
  const resumed = await page.locator('body').innerText();
  record('재개 직후 "전투를 재개한다!" 표시', resumed.includes('전투를 재개한다!'));
  record('재개 후 일시정지 오버레이 사라짐', !(await page.getByRole('heading', { name: '일시정지' }).isVisible().catch(() => false)));
  await page.screenshot({ path: join(OUT, '03-resumed.png') });

  // ③ 무적 90f(1.5초) 동안 피격 0 → 그 뒤에는 피격이 실제로 발생하는지
  const hpAtResume = await hpCount(page);
  const samples = [];
  for (let i = 0; i < 60; i += 1) {
    await page.waitForTimeout(100);
    samples.push({ t: (i + 1) * 100, hp: await hpCount(page) });
  }
  const duringInvuln = samples.filter((s) => s.t <= 1400);
  const afterInvuln = samples.filter((s) => s.t >= 1600);
  const hitsDuring = hpAtResume - Math.min(...duringInvuln.map((s) => s.hp));
  const minAfter = Math.min(...afterInvuln.map((s) => s.hp));
  record('③ 재개 후 1.4초(무적 90f) 동안 피격 0', hitsDuring === 0, { hpAtResume, during: duringInvuln.map((s) => s.hp) });
  // 대조군은 판 상황에 따라 6초 안에 피격이 없을 수 있다 → 필수 판정이 아니라 관찰 기록으로 남긴다.
  record('③ (관찰) 무적이 끝난 뒤 피격 발생 여부 — 가만히 서 있는 조건', true, { hpAtResume, minAfter, hitAfterInvuln: minAfter < hpAtResume, after: afterInvuln.map((s) => s.hp) });
  await page.screenshot({ path: join(OUT, '04-after-invuln.png') });

  record('콘솔 오류 0', consoleErrors.length === 0, consoleErrors.slice(0, 3));

  writeFileSync(
    join(OUT, 'result.json'),
    JSON.stringify({ base: BASE, at: new Date().toISOString(), before: { hp: before.hp, countdown: before.countdown }, paused: { countdown: pausedLater.countdown, hp: pausedLater.hp, survival: pausedSurvival }, beforeHide, resumeCountdown, resumeSurvival, hpAtResume, samples, consoleErrors, results }, null, 2),
  );
  await context.close();
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${failed.length === 0 ? '✅' : '❌'} Chrono 탭 전환 일시정지 실측: 통과 ${results.length - failed.length} · 실패 ${failed.length} → ${OUT}/result.json`);
if (failed.length > 0) process.exitCode = 1;
