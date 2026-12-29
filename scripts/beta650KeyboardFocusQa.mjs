/**
 * CMD-20261225-055 P0-A — 반격 타이밍 전용 연습 키보드 포커스 접근성 QA (결정론적 가상 rAF).
 *
 * GPT CMD-055 P0-A 승인 계약(3보스: 크로노·기어 나이트·보이드 각각):
 *   1. Tab·Shift+Tab 순환으로 모든 버튼(공격!·다시 시작·일시정지·연습 선택으로·타이틀로·사운드)에 실제 포커스 도달
 *   2. 전투 영역·Canvas·일반 배경 Space → 반격 1회
 *   3. 공격! 버튼 Space / Enter → 반격 1회 (포인터 click과 중복 소비 0)
 *   4. 다시 시작 버튼 Space / Enter → 연습 재시작 (새 창 270·windowIndex 1·tick 0)
 *   5. 일시정지 버튼 Space / Enter → 일시정지
 *   6. 재개 버튼 Space / Enter → 연습 재개
 *   7. 연습 선택으로 버튼 Space / Enter → 선택 화면 복귀(보스·반격 전용 토글 복원)
 *   8. 홀드 중 전투 영역 Space → 반격 소비 0
 *   9. 키보드 repeat → 중복 소비 0 · 같은 프레임 중복 입력 1회 소비
 *  10. 포커스된 버튼의 Space는 공격을 소비하지 않고 버튼만 활성화(일시정지 중 창·타이머 보존)
 *  11. 터치/마우스(pointerdown) 동작 유지 — Canvas·공격! 버튼 포인터 입력 1회 소비
 *
 * 실행:
 *   PATH=/workspace/tools/node20/bin:$PATH PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/beta650KeyboardFocusQa.mjs
 * 결과: docs/data/beta-650/precheck/keyboard-focus-qa.json
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  BOSS_NAMES, gotoTitle, openPractice, chooseBoss, toggleCounterOnly, clickTier,
  bodyText, readState, launchQa, makeChecks, writeResult,
} from './counterPracticeCmd054Lib.mjs';

const PORT = Number(process.env.QA_PORT ?? 5195);
const OUT_DIR = join('docs', 'data', 'beta-650', 'precheck');
mkdirSync(OUT_DIR, { recursive: true });

const result = {
  meta: { cmd: 'CMD-20261225-055', kind: 'keyboard-focus-virtual-raf-qa', at: new Date().toISOString(), virtual: true },
  bosses: {}, errors: [], consoleErrors: [], failedRequests: [], dbRequests: 0,
};
const check = makeChecks(result);
const qa = await launchQa({ port: PORT, outDir: OUT_DIR, viewport: { width: 390, height: 844 }, virtual: true });
const { page, baseUrl } = qa;

const vtStep = (n = 1) => page.evaluate((k) => window.__vtStep(k), n);
const read = () => readState(page);
const cp = () => page.evaluate(() => window.__qaCp?.() ?? null);
const body = () => bodyText(page);
const focusByText = (text) => page.evaluate((t) => {
  const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === t);
  if (!b) return false;
  b.focus();
  return document.activeElement === b;
}, text);
const blurActive = () => page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); });
const activeDesc = () => page.evaluate(() => {
  const a = document.activeElement;
  if (!a) return null;
  if (a.tagName !== 'BUTTON') return a.tagName;
  const t = (a.innerText || '').replace(/\s+/g, ' ').trim();
  return t || a.getAttribute('aria-label') || '버튼';
});
const floatsOf = (st) => (st?.floats ?? []).filter((x) => x === '강타!').length;
async function stepsToReopen(max = 120) {
  for (let i = 1; i <= max; i += 1) {
    await vtStep(1);
    const c = await cp();
    if (c && c.overlay === 'playerTurn' && c.cpPhase === 'window') return i;
  }
  return -1;
}
async function advanceTo(target, max = 400) {
  for (let i = 0; i < max; i += 1) {
    const c = await cp();
    if (c && c.cpPhase === 'window' && c.counterTimer === target) return i;
    await vtStep(1);
  }
  return -1;
}
async function enterCounterPractice(boss) {
  await gotoTitle(page, baseUrl);
  await openPractice(page);
  await chooseBoss(page, boss);
  await toggleCounterOnly(page, boss);
  await clickTier(page, 'basic');
  await page.getByRole('button', { name: '연습 시작' }).waitFor({ timeout: 8000 });
  await page.getByRole('button', { name: '연습 시작' }).click();
  await page.waitForTimeout(40);
}

const BOSSES = ['chrono', 'gearknight', 'void'];
for (const boss of BOSSES) {
  const out = {};
  result.bosses[boss] = out;
  await enterCounterPractice(boss);
  const s0 = await cp();
  check(`${boss} 진입 후 첫 창 270 playerTurn`, s0?.overlay === 'playerTurn' && s0?.cpPhase === 'window' && s0?.counterTimer === 270 && s0?.cpWindow === 1, s0);

  // ── 1. Tab·Shift+Tab 순환과 실제 포커스 ─────────────────────────────────
  await blurActive();
  const buttons = await page.evaluate(() => [...document.querySelectorAll('button')].map((b) => (b.innerText || '').replace(/\s+/g, ' ').trim() || b.getAttribute('aria-label') || '버튼'));
  const tabSeq = [];
  for (let i = 0; i < buttons.length + 2; i += 1) {
    await page.keyboard.press('Tab');
    tabSeq.push(await activeDesc());
  }
  out.tabSeq = tabSeq;
  out.buttons = buttons;
  check(`${boss} Tab 순환으로 모든 버튼 포커스 도달`, buttons.every((t) => tabSeq.includes(t)), { buttons, tabSeq });
  check(`${boss} Tab 순환으로 공격!·다시 시작·일시정지·연습 선택으로 포커스`, ['공격!', '다시 시작', '일시정지', '연습 선택으로'].every((t) => tabSeq.includes(t)), tabSeq);
  check(`${boss} Tab 순환이 모든 버튼을 지나 처음으로 되돌아옴`, tabSeq.length >= buttons.length && tabSeq[0] !== null && tabSeq[0] === tabSeq[tabSeq.length - 1] && buttons.every((t) => tabSeq.includes(t)), tabSeq);
  const beforeShift = await activeDesc();
  await page.keyboard.press('Shift+Tab');
  const afterShift = await activeDesc();
  check(`${boss} Shift+Tab 역방향 이동`, afterShift !== beforeShift && afterShift !== null, { beforeShift, afterShift });
  await blurActive();

  // ── 2. 전투 영역(배경) Space → 반격 1회 ────────────────────────────────
  await advanceTo(200);
  const fBg = floatsOf(await read());
  await page.keyboard.press('Space');
  await page.waitForTimeout(25);
  let st = await read();
  out.bgSpace = { phase: st?.cpPhase, result: st?.cpResult, hold: st?.cpHold, window: st?.cpWindow, floats: floatsOf(st) };
  check(`${boss} 전투 영역 Space → 반격 1회(정상·홀드 54)`, st?.cpPhase === 'hold' && st?.cpResult === 'normal' && st?.cpHold === 54 && st?.cpWindow === 1 && floatsOf(st) === fBg + 1, out.bgSpace);

  // ── 8. 홀드 중 전투 영역 Space → 반격 소비 0 ───────────────────────────
  await page.keyboard.press('Space');
  await page.waitForTimeout(25);
  st = await read();
  check(`${boss} 홀드 중 전투 영역 Space → 소비 0(홀드 54 유지)`, st?.cpPhase === 'hold' && st?.cpHold === 54 && st?.cpWindow === 1 && floatsOf(st) === fBg + 1, st);
  await vtStep(3);
  st = await read();
  check(`${boss} 홀드 3틱 뒤 51`, st?.cpHold === 51, st?.cpHold);
  await page.keyboard.press('Space');
  await page.waitForTimeout(25);
  st = await read();
  check(`${boss} 홀드 중반 Space → 소비 0(홀드 51 유지)`, st?.cpPhase === 'hold' && st?.cpHold === 51 && floatsOf(st) === fBg + 1, st);
  const reopenAfterHold = await stepsToReopen(80);
  check(`${boss} 첫 반격 뒤 남은 홀드 51틱 뒤 새 창`, reopenAfterHold === 51, reopenAfterHold);

  // ── 11. Canvas 포인터 입력(터치/마우스 유지) + 버튼 포커스 뒤 Canvas 클릭 ──
  await advanceTo(180);
  await focusByText('다시 시작');
  check(`${boss} Canvas 클릭 전 다시 시작 버튼 포커스`, (await activeDesc()) === '다시 시작');
  const fCanvas = floatsOf(await read());
  const canvas = page.locator('canvas').first();
  await canvas.click({ position: { x: 240, y: 240 } });
  await page.waitForTimeout(25);
  st = await read();
  out.canvasClick = { phase: st?.cpPhase, result: st?.cpResult, window: st?.cpWindow, active: await activeDesc(), floats: floatsOf(st) };
  check(`${boss} Canvas 포인터 입력 → 반격 1회(2번째 창)`, st?.cpPhase === 'hold' && st?.cpResult === 'normal' && st?.cpWindow === 2 && floatsOf(st) === fCanvas + 1, out.canvasClick);
  check(`${boss} Canvas 클릭 뒤 포커스가 다시 시작 버튼에 남지 않음(전투 영역 복귀)`, (await activeDesc()) !== '다시 시작', out.canvasClick.active);
  await stepsToReopen(80);

  // ── 3. 공격! 버튼 Space → 반격 1회 ──────────────────────────────────────
  await advanceTo(150);
  check(`${boss} 공격! 버튼 포커스(Space)`, await focusByText('공격!'));
  const fAttackSpace = floatsOf(await read());
  await page.keyboard.press('Space');
  await page.waitForTimeout(25);
  st = await read();
  out.attackSpace = { phase: st?.cpPhase, result: st?.cpResult, window: st?.cpWindow, floats: floatsOf(st) };
  check(`${boss} 공격! 버튼 Space → 반격 1회(중복 소비 0)`, st?.cpPhase === 'hold' && st?.cpResult === 'normal' && st?.cpWindow === 3 && floatsOf(st) === fAttackSpace + 1 && st?.cpHold === 54, out.attackSpace);
  await stepsToReopen(80);

  // ── 3b. 공격! 버튼 Enter → 반격 1회(완벽 구간) ───────────────────────────
  await advanceTo(100);
  check(`${boss} 공격! 버튼 포커스(Enter)`, await focusByText('공격!'));
  const fAttackEnter = floatsOf(await read());
  await page.keyboard.press('Enter');
  await page.waitForTimeout(25);
  st = await read();
  out.attackEnter = { phase: st?.cpPhase, result: st?.cpResult, window: st?.cpWindow, floats: floatsOf(st) };
  check(`${boss} 공격! 버튼 Enter → 반격 1회(완벽)`, st?.cpPhase === 'hold' && st?.cpResult === 'perfect' && st?.cpWindow === 4 && floatsOf(st) === fAttackEnter + 1, out.attackEnter);
  await stepsToReopen(100);

  // ── 11b. 공격! 버튼 포인터 click(pointerdown + click detail 1) → 1회 소비 ──
  await advanceTo(200);
  const fAttackPointer = floatsOf(await read());
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === '공격!');
    b?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 }));
    b?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
  });
  await page.waitForTimeout(25);
  st = await read();
  out.attackPointer = { phase: st?.cpPhase, result: st?.cpResult, window: st?.cpWindow, floats: floatsOf(st) };
  check(`${boss} 공격! 버튼 포인터 입력 → 반격 1회(click detail 1 중복 0)`, st?.cpPhase === 'hold' && st?.cpResult === 'normal' && st?.cpWindow === 5 && floatsOf(st) === fAttackPointer + 1, out.attackPointer);
  await stepsToReopen(80);

  // ── 4. 다시 시작 버튼 Space → 재시작 ───────────────────────────────────
  await advanceTo(150);
  check(`${boss} 다시 시작 버튼 포커스(Space)`, await focusByText('다시 시작'));
  await page.keyboard.press('Space');
  await page.waitForTimeout(25);
  st = await cp();
  out.restartSpace = { overlay: st?.overlay, phase: st?.cpPhase, timer: st?.counterTimer, window: st?.cpWindow, tick: st?.tick };
  check(`${boss} 다시 시작 버튼 Space → 재시작(새 창 270·windowIndex 1·tick 0)`, st?.overlay === 'playerTurn' && st?.cpPhase === 'window' && st?.counterTimer === 270 && st?.cpWindow === 1 && st?.tick === 0 && st?.cpResult === null, out.restartSpace);
  // ── 4b. 다시 시작 버튼 Enter → 재시작 ──────────────────────────────────
  await vtStep(10);
  st = await cp();
  check(`${boss} 재시작 뒤 10틱 260`, st?.counterTimer === 260 && st?.tick === 10, st);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(25);
  st = await cp();
  out.restartEnter = { overlay: st?.overlay, timer: st?.counterTimer, window: st?.cpWindow, tick: st?.tick };
  check(`${boss} 다시 시작 버튼 Enter → 재시작(새 창 270·tick 0)`, st?.overlay === 'playerTurn' && st?.cpPhase === 'window' && st?.counterTimer === 270 && st?.cpWindow === 1 && st?.tick === 0, out.restartEnter);

  // ── 5. 일시정지 버튼 Space → 일시정지 (반격 소비 0) ─────────────────────
  await vtStep(5);
  st = await cp();
  const timerBeforePause = st?.counterTimer;
  check(`${boss} 일시정지 버튼 포커스(Space)`, await focusByText('일시정지'));
  await page.keyboard.press('Space');
  await page.waitForTimeout(25);
  st = await read();
  out.pauseSpace = { overlay: st?.overlay, paused: st?.cpPaused, timer: st?.counterTimer, phase: st?.cpPhase, window: st?.cpWindow, result: st?.cpResult };
  check(`${boss} 일시정지 버튼 Space → 일시정지(창 보존·반격 소비 0)`, st?.overlay === 'paused' && st?.cpPaused === true && st?.counterTimer === timerBeforePause && st?.cpPhase === 'window' && st?.cpResult === null, out.pauseSpace);
  await vtStep(10);
  check(`${boss} 일시정지 중 타이머 동결`, (await cp())?.counterTimer === timerBeforePause, null);
  // ── 6. 재개 버튼 Enter(같은 버튼, 라벨 재개) → 재개 ─────────────────────
  check(`${boss} 재개 버튼 포커스 유지`, (await activeDesc()) === '재개');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(25);
  st = await read();
  out.resumeEnter = { overlay: st?.overlay, paused: st?.cpPaused, timer: st?.counterTimer };
  check(`${boss} 재개 버튼 Enter → 재개(타이머 보존)`, st?.overlay === 'playerTurn' && st?.cpPaused === false && st?.counterTimer === timerBeforePause, out.resumeEnter);
  await vtStep(1);
  check(`${boss} 재개 뒤 1틱 감소`, (await cp())?.counterTimer === timerBeforePause - 1, null);

  // ── 5b. 일시정지 버튼 Enter → 일시정지, 재개 버튼 Space → 재개 ──────────
  check(`${boss} 일시정지 버튼 포커스(Enter)`, await focusByText('일시정지'));
  await page.keyboard.press('Enter');
  await page.waitForTimeout(25);
  st = await read();
  check(`${boss} 일시정지 버튼 Enter → 일시정지`, st?.overlay === 'paused' && st?.cpPaused === true && st?.counterTimer === timerBeforePause - 1, st?.overlay);
  await page.keyboard.press('Space');
  await page.waitForTimeout(25);
  st = await read();
  check(`${boss} 재개 버튼 Space → 재개`, st?.overlay === 'playerTurn' && st?.cpPaused === false && st?.counterTimer === timerBeforePause - 1, st?.overlay);
  await vtStep(2);
  check(`${boss} 재개 뒤 창 계속 진행`, (await cp())?.counterTimer === timerBeforePause - 3, null);

  // ── 9. 키보드 repeat → 중복 소비 0 (전투 영역) ──────────────────────────
  await blurActive();
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', repeat: true, bubbles: true, cancelable: true })));
  await page.waitForTimeout(25);
  st = await cp();
  check(`${boss} 키보드 repeat Space → 소비 0(창 유지)`, st?.cpPhase === 'window' && st?.cpResult === null && st?.cpWindow === 1, st);
  // 같은 프레임 Space 2회 → 1회 소비
  const beforeDup = await cp();
  const fDup = floatsOf(await read());
  await page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true, cancelable: true }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true, cancelable: true }));
  });
  await page.waitForTimeout(25);
  st = await read();
  out.dupFrame = { phase: st?.cpPhase, result: st?.cpResult, window: st?.cpWindow, floats: floatsOf(st) - fDup };
  check(`${boss} 같은 프레임 Space 2회 → 정확히 1회 소비`, st?.cpPhase === 'hold' && st?.cpHold === 54 && st?.cpWindow === beforeDup?.cpWindow && floatsOf(st) === fDup + 1, out.dupFrame);
  await stepsToReopen(80);
  // Space + 공격! 버튼 같은 프레임 → 1회 소비
  await advanceTo(150);
  const fCombo = floatsOf(await read());
  await page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true, cancelable: true }));
    const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === '공격!');
    b?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 }));
  });
  await page.waitForTimeout(25);
  st = await read();
  check(`${boss} Space+공격! 버튼 같은 프레임 → 1회 소비`, st?.cpPhase === 'hold' && st?.cpWindow === 2 && floatsOf(st) === fCombo + 1, { w: st?.cpWindow, f: floatsOf(st) - fCombo });
  await stepsToReopen(80);

  // ── 7. 연습 선택으로 버튼 Space → 선택 화면 복귀 ─────────────────────────
  check(`${boss} 연습 선택으로 버튼 포커스(Space)`, await focusByText('연습 선택으로'));
  await page.keyboard.press('Space');
  await page.waitForTimeout(60);
  let back = await body();
  let details = page.locator('details').filter({ has: page.locator('summary', { hasText: `추가 연습 옵션 · ${BOSS_NAMES[boss]}` }) });
  if (!(await details.evaluate((el) => el.hasAttribute('open')))) await details.locator('summary').click();
  await page.waitForTimeout(40);
  const pressedSpace = await details.getByRole('button', { name: '반격 타이밍만 연습' }).getAttribute('aria-pressed');
  const bossPressedSpace = await page.locator('[aria-label="연습할 보스 선택"] button').filter({ hasText: new RegExp(`^${BOSS_NAMES[boss]}$`) }).getAttribute('aria-pressed');
  check(`${boss} 연습 선택으로 Space → 선택 화면 복귀(보스·토글 복원)`, back.includes('PRACTICE MODE') && back.includes(`선택한 패턴 · ${BOSS_NAMES[boss]} · 반격 타이밍`) && pressedSpace === 'true' && bossPressedSpace === 'true', { pressedSpace, bossPressedSpace });
  check(`${boss} 복귀 뒤 480 캔버스 0`, (await page.evaluate(() => [...document.querySelectorAll('canvas')].filter((c) => c.width === 480).length)) === 0);

  // ── 7b. 연습 선택으로 버튼 Enter → 선택 화면 복귀 ─────────────────────────
  await clickTier(page, 'basic');
  await page.getByRole('button', { name: '연습 시작' }).waitFor({ timeout: 8000 });
  await page.getByRole('button', { name: '연습 시작' }).click();
  await page.waitForTimeout(40);
  check(`${boss} 재진입 첫 창 270`, (await cp())?.counterTimer === 270);
  check(`${boss} 연습 선택으로 버튼 포커스(Enter)`, await focusByText('연습 선택으로'));
  await page.keyboard.press('Enter');
  await page.waitForTimeout(60);
  back = await body();
  details = page.locator('details').filter({ has: page.locator('summary', { hasText: `추가 연습 옵션 · ${BOSS_NAMES[boss]}` }) });
  if (!(await details.evaluate((el) => el.hasAttribute('open')))) await details.locator('summary').click();
  await page.waitForTimeout(40);
  const pressedEnter = await details.getByRole('button', { name: '반격 타이밍만 연습' }).getAttribute('aria-pressed');
  check(`${boss} 연습 선택으로 Enter → 선택 화면 복귀(토글 복원)`, back.includes('PRACTICE MODE') && back.includes(`선택한 패턴 · ${BOSS_NAMES[boss]} · 반격 타이밍`) && pressedEnter === 'true', { pressedEnter });

  out.done = true;
}

// ── storage·DB·오류 집계 ─────────────────────────────────────────────────
result.storageKeys = await page.evaluate(() => window.__qa.storageKeys);
const recordWrites = Object.entries(result.storageKeys ?? {}).filter(([k]) => /clocktower\.(records|achievements)/.test(k)).reduce((a, [, v]) => a + v, 0);
result.recordWrites = recordWrites;
result.dbRequests = qa.getDbRequests();
result.errors = qa.errors;
result.consoleErrors = qa.consoleErrors;
result.failedRequests = qa.failedRequests;
check('키보드 포커스 QA 기록·업적 저장 쓰기 0', recordWrites === 0, result.storageKeys);
check('키보드 포커스 QA 운영 DB 요청 0', result.dbRequests === 0, result.dbRequests);
check('키보드 포커스 QA pageerror 0', qa.errors.length === 0, qa.errors.slice(0, 3));
check('키보드 포커스 QA console error 0', qa.consoleErrors.length === 0, qa.consoleErrors.slice(0, 3));

writeResult(join(OUT_DIR, 'keyboard-focus-qa.json'), result);
console.log(`keyboard focus QA: ${result.checks.pass} pass / ${result.checks.fail} fail`);
if (result.checks.fail > 0) for (const f of result.checks.failures.slice(0, 40)) console.error(' -', f);
await qa.browser.close();
qa.server.close();
process.exit(result.checks.fail > 0 ? 1 : 0);
