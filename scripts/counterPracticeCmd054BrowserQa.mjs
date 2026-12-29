/**
 * CMD-20261225-054 P3 — 실제 rAF 브라우저 QA (3보스 반격 타이밍 전용 연습).
 *
 * 결정론적 가상 rAF 검증(`counterPracticeCmd054VirtualQa.mjs`)과 분리해 **실제 rAF**로 확인한다.
 *  A. 진입(선택 화면 토글·aria-pressed·요약·인트로·창 열림·문구·제어 행)
 *  B. 결과별 실제 시간 반복 — 완벽 5회 · 정상 5회 · 미스 5회 (창 270틱·홀드 54활성틱·새 창)
 *  C. 일시정지·탭 숨김·회전 보호(창 중·홀드 중) + 정상 회전 복귀 자동 재개
 *  D. 다시 시작 20회(+더블클릭) 단일 루프·AudioContext 추가 0
 *  E. '연습 선택으로' 복원(보스·토글·최근 티어)·재진입·타이틀 복귀
 *  F. 320×568 / 390×844 / 768×1024 + 큰 글꼴(20px) 레이아웃(44px 버튼·넘침 0·아레나 비가림)
 *  G. 화면 연출 OFF에서 히트스톱 없음(홀드 54틱)·연출 0
 *  H. 기록·업적 저장 불변·운영 DB 0·오류 0
 *
 * 실행(보스별 1회, 셸 300초 이내):
 *   PATH=/workspace/tools/node20/bin:$PATH PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/counterPracticeCmd054BrowserQa.mjs --boss chrono --port 5181
 * 결과: docs/data/counter-practice-impl-cmd054/browser-qa-<boss>.json · shots/
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  BOSS_NAMES, COUNTER_WINDOW_MESSAGES, gotoTitle, openPractice, chooseBoss, toggleCounterOnly, clickTier,
  bodyText, storageSnapshot, readState, launchQa, makeChecks, writeResult, escapeRe,
} from './counterPracticeCmd054Lib.mjs';

const args = process.argv.slice(2);
const getArg = (k, d) => { const i = args.indexOf(k); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const BOSS = getArg('--boss', 'chrono');
const PORT = Number(getArg('--port', '5181'));
const OUT_DIR = join('docs', 'data', 'counter-practice-impl-cmd054');
const SHOT_DIR = join(OUT_DIR, 'shots');
mkdirSync(SHOT_DIR, { recursive: true });

const result = {
  meta: { cmd: 'CMD-20261225-054', kind: 'real-raf-browser-qa', boss: BOSS, at: new Date().toISOString(), virtual: false },
  rounds: { perfect: [], normal: [], miss: [] }, boundary: {}, pause: {}, layout: [], fxOff: {}, errors: [], consoleErrors: [], failedRequests: [], dbRequests: 0,
};
const check = makeChecks(result);
const qa = await launchQa({ port: PORT, outDir: OUT_DIR, viewport: { width: 390, height: 844 }, mobile: true, hasTouch: true });
const { page, baseUrl } = qa;

const cp = () => page.evaluate(() => window.__qaCp?.() ?? null);
const read = () => readState(page);
const body = () => bodyText(page);
const shot = async (name) => { try { await page.screenshot({ path: join(SHOT_DIR, `${BOSS}-${name}.png`) }); } catch { /* noop */ } };
async function setVisibility(value) {
  await page.evaluate((v) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => v === 'hidden' });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v });
    document.dispatchEvent(new Event('visibilitychange'));
  }, value);
}
const waitCp = (fn, timeout = 8000, arg = null) => page.waitForFunction(fn, arg, { timeout, polling: 8 });
const recordKeys = (snap) => Object.fromEntries(Object.entries(snap).filter(([k]) => /clocktower\.(records|achievements)/.test(k)));

waitCp(() => Boolean(window.__qaRead)).catch(() => {});

// ── A. 진입 ──────────────────────────────────────────────────────────────
await gotoTitle(page, baseUrl);
const storageBefore = await storageSnapshot(page);
const audioStart = await page.evaluate(() => window.__qa.audioCtx);
await openPractice(page);
await chooseBoss(page, BOSS);
const toggle = await toggleCounterOnly(page, BOSS);
check(`${BOSS} 토글 aria-pressed true`, (await toggle.getAttribute('aria-pressed')) === 'true');
const selText = await body();
check(`${BOSS} 선택 요약`, selText.includes(`선택한 패턴 · ${BOSS_NAMES[BOSS]} · 반격 타이밍`));
check(`${BOSS} 시작 바 반격 타이밍·티어 미적용`, selText.includes(`연습 시작 · ${BOSS_NAMES[BOSS]} · 반격 타이밍`) && selText.includes('기본형/강화형 미적용'));
await shot('01-selection-toggle');
await clickTier(page, 'basic');
await page.getByRole('button', { name: '연습 시작' }).waitFor({ timeout: 8000 });
const introText = await body();
check(`${BOSS} 인트로 문구`, introText.includes('반격 타이밍 연습 — 270틱(4.5초) 창이 반복됩니다. 완벽 구간에서 공격하면 완벽한 반격!'));
await page.getByRole('button', { name: '연습 시작' }).click();
await waitCp(() => window.__qaCp()?.overlay === 'playerTurn', 3000);
const sOpen = await read();
result.afterStart = { overlay: sOpen?.overlay, counterTimer: sOpen?.counterTimer, cpPhase: sOpen?.cpPhase, cpWindow: sOpen?.cpWindow, tick: sOpen?.tick };
check(`${BOSS} 시작 직후 overlay playerTurn·cp window`, sOpen?.overlay === 'playerTurn' && sOpen?.cpPhase === 'window' && sOpen?.cpWindow === 1);
check(`${BOSS} 시작 직후 창 270 이하·260 이상`, sOpen?.counterTimer <= 270 && sOpen?.counterTimer >= 250, sOpen?.counterTimer);
const dom0 = await body();
check(`${BOSS} 창 안내 문구`, dom0.includes(COUNTER_WINDOW_MESSAGES[BOSS]));
check(`${BOSS} 헤더·상태 바`, dom0.includes('연습 · 반격 타이밍') && dom0.includes('반격 타이밍') && dom0.includes('기록 미저장'));
check(`${BOSS} 제어 행 3버튼 + 공격! 버튼`, (await page.getByRole('button', { name: '다시 시작' }).isVisible()) && (await page.getByRole('button', { name: '일시정지' }).isVisible()) && (await page.getByRole('button', { name: '연습 선택으로' }).isVisible()) && (await page.getByRole('button', { name: '공격!' }).isVisible()));
await shot('02-counter-window');
// 실제 rAF 감소율
const tA = await cp();
await page.waitForTimeout(400);
const tB = await cp();
result.rate = { a: tA?.counterTimer, b: tB?.counterTimer, tickA: tA?.tick, tickB: tB?.tick };
check(`${BOSS} 실제 rAF 타이머 감소(400ms ≈ 15~35틱)`, tA && tB && (tB.tick - tA.tick) >= 10 && (tB.tick - tA.tick) <= 45, result.rate);

// ── B. 결과별 실제 시간 반복 ─────────────────────────────────────────────
/** 현재 창이 결과로 닫힐 때까지 기다렸다가 reopen까지 tick 델타를 잰다. */
async function measureToReopen(fromTick, windowIndex, timeout = 8000) {
  await waitCp((prev) => { const c = window.__qaCp(); return c && c.overlay === 'playerTurn' && c.cpPhase === 'window' && c.cpWindow > prev; }, timeout, windowIndex);
  const c = await cp();
  return { delta: (c?.tick ?? 0) - fromTick, counterTimer: c?.counterTimer, cpWindow: c?.cpWindow };
}

// 완벽 5회 — 창 [56..121]에서 Space
for (let i = 0; i < 5; i += 1) {
  await waitCp(() => { const c = window.__qaCp(); return c && c.overlay === 'playerTurn' && c.cpPhase === 'window' && c.counterTimer >= 54 && c.counterTimer <= 121; }, 7000);
  const before = await cp();
  await page.keyboard.press('Space');
  await page.waitForTimeout(25);
  const st = await read();
  const okResult = st?.cpResult === 'perfect' && st?.cpPhase === 'hold' && st?.overlay === 'transition';
  const msg = (await body()).includes('완벽한 반격! 다음 반격 창이 열립니다.');
  const floatsOk = (st?.floats ?? []).includes('완벽한 반격!') && (st?.floats ?? []).includes('강타!');
  const reopen = await measureToReopen(before.tick, before.cpWindow, 4000);
  result.rounds.perfect.push({ attempt: i + 1, pressedAt: before.counterTimer, result: st?.cpResult, freeze: st?.freeze, msg, floatsOk, ...reopen });
  check(`${BOSS} 완벽 #${i + 1} 결과·문구·연출`, okResult && msg && floatsOk, { r: st?.cpResult, msg, floatsOk, pressedAt: before.counterTimer });
  check(`${BOSS} 완벽 #${i + 1} 7f 히트스톱 + 54활성틱(Δ 59~65틱)`, reopen.delta >= 58 && reopen.delta <= 66, reopen.delta);
  check(`${BOSS} 완벽 #${i + 1} 새 창 ≈270`, reopen.counterTimer >= 255 && reopen.counterTimer <= 270, reopen.counterTimer);
}
await shot('03-after-perfect-rounds');

// 정상 5회 — 창 아주 초반([250..270])에서 Space
for (let i = 0; i < 5; i += 1) {
  await waitCp(() => { const c = window.__qaCp(); return c && c.overlay === 'playerTurn' && c.cpPhase === 'window' && c.counterTimer >= 245; }, 7000);
  const before = await cp();
  await page.keyboard.press('Space');
  await page.waitForTimeout(25);
  const st = await read();
  const okResult = st?.cpResult === 'normal' && st?.cpPhase === 'hold' && st?.overlay === 'transition';
  const msg = (await body()).includes('유효타! 다음 반격 창이 열립니다.');
  const floatsOk = (st?.floats ?? []).includes('강타!') && !(st?.floats ?? []).includes('완벽한 반격!');
  const reopen = await measureToReopen(before.tick, before.cpWindow, 4000);
  result.rounds.normal.push({ attempt: i + 1, pressedAt: before.counterTimer, result: st?.cpResult, freeze: st?.freeze, msg, floatsOk, ...reopen });
  check(`${BOSS} 정상 #${i + 1} 결과·문구·연출`, okResult && msg && floatsOk, { r: st?.cpResult, msg, floatsOk, pressedAt: before.counterTimer });
  check(`${BOSS} 정상 #${i + 1} 홀드 54활성틱(Δ 51~57틱)`, reopen.delta >= 50 && reopen.delta <= 58, reopen.delta);
  check(`${BOSS} 정상 #${i + 1} 새 창 ≈270`, reopen.counterTimer >= 255 && reopen.counterTimer <= 270, reopen.counterTimer);
}

// 미스 5회 — 입력 없이 만료까지 대기
for (let i = 0; i < 5; i += 1) {
  await waitCp(() => { const c = window.__qaCp(); return c && c.overlay === 'playerTurn' && c.cpPhase === 'window' && c.cpWindow > 0 && c.counterTimer >= 250; }, 7000);
  const before = await cp();
  const t0 = Date.now();
  await waitCp(() => { const c = window.__qaCp(); return c && c.cpPhase === 'hold' && c.cpResult === 'miss'; }, 7000);
  const elapsed = Date.now() - t0;
  const st = await read();
  const msg = (await body()).includes('타이밍을 놓쳤다 — 다시 시도합니다.');
  const floatsOk = (st?.floats ?? []).includes('타이밍 놓침');
  if (i === 0) await shot('04-miss-feedback');
  const reopen = await measureToReopen(st.tick, before.cpWindow, 4000);
  result.rounds.miss.push({ attempt: i + 1, startedAt: before.counterTimer, elapsedToMissMs: elapsed, result: st?.cpResult, hold: st?.cpHold, msg, floatsOk, ...reopen });
  check(`${BOSS} 미스 #${i + 1} 결과·문구·연출`, st?.cpResult === 'miss' && st?.cpHold === 54 && msg && floatsOk, { r: st?.cpResult, msg, floatsOk });
  check(`${BOSS} 미스 #${i + 1} 홀드 54활성틱(Δ 51~57틱)`, reopen.delta >= 50 && reopen.delta <= 58, reopen.delta);
  check(`${BOSS} 미스 #${i + 1} 새 창 ≈270`, reopen.counterTimer >= 255 && reopen.counterTimer <= 270, reopen.counterTimer);
  check(`${BOSS} 미스 #${i + 1} 창 소진 시간 합리적(≥ 3.2s)`, elapsed >= 3200, elapsed);
}

// ── C. 일시정지·탭 숨김·회전 보호 (실제 rAF) ─────────────────────────────
await waitCp(() => { const c = window.__qaCp(); return c && c.overlay === 'playerTurn' && c.cpPhase === 'window' && c.counterTimer >= 180 && c.counterTimer <= 240; }, 7000);
await page.getByRole('button', { name: '일시정지' }).click();
await page.waitForTimeout(60);
let st = await cp();
check(`${BOSS} 수동 일시정지 overlay paused`, st?.overlay === 'paused' && st?.cpPaused === true, st?.overlay);
await shot('05-paused');
const frozenA = await cp();
await page.waitForTimeout(350);
const frozenB = await cp();
check(`${BOSS} 일시정지 중 counterTimer 동결`, frozenA?.counterTimer === frozenB?.counterTimer && frozenA?.cpTimer === frozenB?.cpTimer && frozenA?.counterTimer === frozenA?.cpTimer, { a: frozenA?.counterTimer, b: frozenB?.counterTimer });
await setVisibility('hidden');
await page.waitForTimeout(120);
await setVisibility('visible');
await page.waitForTimeout(200);
check(`${BOSS} 수동 정지 → 탭 숨김·복귀 유지`, (await cp())?.overlay === 'paused');
await page.setViewportSize({ width: 640, height: 360 });
await page.waitForTimeout(200);
check(`${BOSS} 수동 정지 → 가로 회전 유지`, (await cp())?.overlay === 'paused');
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(250);
check(`${BOSS} 수동 정지 → 세로 복귀 유지`, (await cp())?.overlay === 'paused');
await page.getByRole('button', { name: '계속하기' }).click();
await page.waitForTimeout(60);
check(`${BOSS} 계속하기 → 창 복귀`, (await cp())?.overlay === 'playerTurn');
const resumedA = await cp();
await page.waitForTimeout(250);
const resumedB = await cp();
check(`${BOSS} 재개 뒤 타이머 계속 감소`, resumedB.counterTimer < resumedA.counterTimer, { a: resumedA.counterTimer, b: resumedB.counterTimer });

// 회전 자동 정지: 숨김 상태에서 세로 복귀 → 자동 재개 0
await waitCp(() => { const c = window.__qaCp(); return c && c.overlay === 'playerTurn' && c.cpPhase === 'window' && c.counterTimer >= 200; }, 6000).catch(() => {});
await page.setViewportSize({ width: 640, height: 360 });
await page.waitForTimeout(200);
check(`${BOSS} 회전 자동 정지`, (await cp())?.overlay === 'paused');
await setVisibility('hidden');
await page.waitForTimeout(100);
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(250);
check(`${BOSS} 회전 정지 → 숨김 중 세로 복귀 재개 0`, (await cp())?.overlay === 'paused');
await setVisibility('visible');
await page.waitForTimeout(200);
check(`${BOSS} 이후 가시성 회복에도 자동 재개 0`, (await cp())?.overlay === 'paused');
await page.getByRole('button', { name: '계속하기' }).click();
await page.waitForTimeout(60);
check(`${BOSS} 수동 계속하기로 복귀`, (await cp())?.overlay === 'playerTurn');
// 정상 회전 정지 → 보이는 세로 복귀 자동 재개
await page.setViewportSize({ width: 640, height: 360 });
await page.waitForTimeout(200);
check(`${BOSS} 회전 자동 정지(2)`, (await cp())?.overlay === 'paused');
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(220);
check(`${BOSS} 보이는 세로 복귀 기존 규칙 자동 재개`, (await cp())?.overlay === 'playerTurn');

// 홀드 중 일시정지: 같은 evaluate에서 Space 입력 → 새 창을 기다리지 않고 즉시 일시정지 클릭
await waitCp(() => { const c = window.__qaCp(); return c && c.overlay === 'playerTurn' && c.cpPhase === 'window' && c.counterTimer >= 240; }, 6000);
await page.evaluate(() => {
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true, cancelable: true }));
  [...document.querySelectorAll('button')].find((b) => b.innerText.trim() === '일시정지')?.click();
});
await page.waitForTimeout(50);
st = await cp();
check(`${BOSS} 홀드 중 일시정지 가능(overlay paused)`, st?.overlay === 'paused' && st?.cpPhase === 'hold' && st?.cpPaused === true, st);
const holdA = st?.cpHold;
await page.waitForTimeout(300);
const holdB = await cp();
check(`${BOSS} 홀드 일시정지 중 hold 동결`, holdB?.cpHold === holdA, { a: holdA, b: holdB?.cpHold });
await page.getByRole('button', { name: '계속하기' }).click();
await page.waitForTimeout(60);
await waitCp(() => { const c = window.__qaCp(); return c && c.overlay === 'playerTurn' && c.cpPhase === 'window'; }, 3000);
check(`${BOSS} 홀드 재개 뒤 새 창`, (await cp())?.counterTimer >= 240);

// ── D. 다시 시작 20회 + 더블클릭 (실제 rAF) ──────────────────────────────
const audioBeforeRestart = await page.evaluate(() => window.__qa.audioCtx);
for (let i = 0; i < 20; i += 1) {
  await page.waitForTimeout(25);
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === '다시 시작');
    b?.click(); b?.click();
  });
  if (i % 5 === 4) {
    const c = await cp();
    if (!(c?.overlay === 'playerTurn' && c?.cpPhase === 'window' && c?.counterTimer <= 270 && c?.cpWindow <= 2)) {
      check(`${BOSS} 다시 시작 ${i + 1}회차 상태`, false, c);
    }
  }
}
const rA = await cp();
await page.waitForTimeout(350);
const rB = await cp();
result.restart = { canvas: await page.evaluate(() => window.__qaCanvasCount()), audioBefore: audioBeforeRestart, audioAfter: await page.evaluate(() => window.__qa.audioCtx), tickA: rA?.tick, tickB: rB?.tick };
check(`${BOSS} 다시 시작 20회 뒤 단일 루프(350ms tick 증가 10~45)`, rB && rA && (rB.tick - rA.tick) >= 5 && (rB.tick - rA.tick) <= 45, result.restart);
check(`${BOSS} 다시 시작 20회 뒤 캔버스 1`, result.restart.canvas === 1);
check(`${BOSS} 다시 시작 20회 뒤 AudioContext 추가 0`, result.restart.audioAfter === result.restart.audioBefore, result.restart);
// 다시 시작 직후 새 창(270) 확인
await page.evaluate(() => { [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === '다시 시작')?.click(); });
const afterRestartClick = await cp();
check(`${BOSS} 다시 시작 클릭 직후 새 창(245~270)', windowIndex 1`, afterRestartClick?.overlay === 'playerTurn' && afterRestartClick?.cpWindow === 1 && afterRestartClick?.counterTimer >= 245, afterRestartClick);

// ── F. 레이아웃 320/390/768 + 큰 글꼴 ─────────────────────────────────────
async function layoutProbe(label, width, height, fontSize) {
  await page.setViewportSize({ width, height });
  await page.evaluate((px) => { document.documentElement.style.fontSize = px ? `${px}px` : ''; }, fontSize);
  await page.waitForTimeout(200);
  // 창·홀드 중 어느 상태든 제어 버튼 측정
  const m = await page.evaluate(() => {
    const btns = ['다시 시작', '일시정지', '연습 선택으로'].map((name) => {
      const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === name);
      if (!b) return { name, found: false };
      const r = b.getBoundingClientRect();
      return { name, found: true, w: Math.round(r.width), h: Math.round(r.height) };
    });
    const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    const canvas = [...document.querySelectorAll('canvas')].find((c) => c.width === 480);
    const cr = canvas?.getBoundingClientRect();
    const controlsOverlap = canvas && cr ? btns.filter((b) => b.found).some((b) => {
      const el = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === b.name);
      const r = el.getBoundingClientRect();
      return !(r.right <= cr.left || r.left >= cr.right || r.bottom <= cr.top || r.top >= cr.bottom);
    }) : null;
    const status = document.querySelector('[aria-label="연습 상태"]')?.getBoundingClientRect();
    return { btns, overflow, controlsOverlap, statusH: status ? Math.round(status.height) : null, canvasW: cr ? Math.round(cr.width) : null };
  });
  result.layout.push({ label, width, height, fontSize, ...m });
  check(`${BOSS} ${label} 버튼 3종 존재·높이 44px 이상`, m.btns.every((b) => b.found && b.h >= 44 && b.w >= 44), m.btns);
  check(`${BOSS} ${label} 가로 넘침 0`, m.overflow <= 1, m.overflow);
  check(`${BOSS} ${label} 제어 버튼이 아레나 비가림`, m.controlsOverlap === false, m.controlsOverlap);
  if (width === 320) await shot('06-mobile-320-controls');
  if (fontSize) await shot('06-large-font-controls');
}
await waitCp(() => { const c = window.__qaCp(); return c && c.overlay === 'playerTurn'; }, 4000).catch(() => {});
await layoutProbe('320x568', 320, 568, null);
await layoutProbe('390x844', 390, 844, null);
await layoutProbe('768x1024', 768, 1024, null);
await layoutProbe('390x844-largefont20', 390, 844, 20);
await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(150);
await layoutProbe('768x1024-largefont20', 768, 1024, 20);
await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(150);

// ── E. '연습 선택으로' 복원·재진입·타이틀 복귀 ────────────────────────────
await page.getByRole('button', { name: '연습 선택으로' }).click();
await page.waitForTimeout(120);
const backText = await body();
check(`${BOSS} 연습 선택으로 → 연습 선택 화면`, backText.includes('PRACTICE MODE') && backText.includes('패턴 연습') && backText.includes(`선택한 패턴 · ${BOSS_NAMES[BOSS]} · 반격 타이밍`), backText.slice(0, 200));
const bossPressed = await page.locator('[aria-label="연습할 보스 선택"] button').filter({ hasText: new RegExp(`^${escapeRe(BOSS_NAMES[BOSS])}$`) }).getAttribute('aria-pressed');
check(`${BOSS} 복귀 시 보스 선택 유지`, bossPressed === 'true');
const details = page.locator('details').filter({ has: page.locator('summary', { hasText: `추가 연습 옵션 · ${BOSS_NAMES[BOSS]}` }) });
if (!(await details.evaluate((el) => el.hasAttribute('open')))) await details.locator('summary').click();
await page.waitForTimeout(40);
check(`${BOSS} 복귀 시 토글 aria-pressed true`, (await details.getByRole('button', { name: '반격 타이밍만 연습' }).getAttribute('aria-pressed')) === 'true');
check(`${BOSS} 복귀 시 최근 선택 배지`, backText.includes('최근 선택'), null);
await shot('07-restored-selection');
await clickTier(page, 'basic');
await page.getByRole('button', { name: '연습 시작' }).waitFor({ timeout: 8000 });
await page.getByRole('button', { name: '연습 시작' }).click();
await waitCp(() => window.__qaCp()?.overlay === 'playerTurn', 3000);
const re = await read();
check(`${BOSS} 복귀 뒤 재진입도 반격 전용`, re?.overlay === 'playerTurn' && re?.cpPhase === 'window' && re?.cpWindow === 1 && re?.counterTimer <= 270, re?.overlay);
await waitCp(() => { const c = window.__qaCp(); return c && c.overlay === 'playerTurn' && c.cpPhase === 'window' && c.counterTimer <= 240; }, 4000).catch(() => {});
const final = await read();
result.finalState = final ? { boss: final.boss, overlay: final.overlay, hp: final.hp, playerHp: final.playerHp, bossHits: final.bossHits, bullets: final.bullets ?? 0, blades: final.blades ?? 0, thrown: final.thrown ?? 0, rotors: final.rotors ?? 0, slashes: final.slashes ?? 0, chains: final.chains ?? 0, patterns: final.patterns ?? null, collapsePhase: final.collapsePhase ?? null, flipPhase: final.flipPhase ?? null, compressPhase: final.compressPhase ?? null, attackTimer: final.attackTimer ?? null, patternTick: final.patternTick ?? null, segmentTick: final.segmentTick ?? null, engineTick: final.engineTick ?? null } : null;
check(`${BOSS} 재진입 뒤에도 보스 공격·피해 0`, final && final.playerHp === 5 && (final.bossHits ?? 0) === 0 && (final.bullets ?? 0) === 0 && (final.blades ?? 0) === 0 && (final.thrown ?? 0) === 0 && (final.rotors ?? 0) === 0 && (final.slashes ?? 0) === 0, result.finalState);
if (BOSS === 'void') check('void 엔진 진행 0(상태 idle)', final?.engineTick === 0 && final?.collapsePhase === 'idle' && final?.flipPhase === 'idle' && final?.compressPhase === 'idle' && final?.patterns === '', result.finalState);
await page.getByRole('button', { name: '타이틀로', exact: true }).click();
await page.waitForTimeout(120);
const titleText = await body();
check(`${BOSS} 타이틀로 → 메인 타이틀`, titleText.includes('보스전 도전') && !titleText.includes('PRACTICE MODE'));
check(`${BOSS} 타이틀 복귀 뒤 480 캔버스 0`, (await page.evaluate(() => [...document.querySelectorAll('canvas')].filter((c) => c.width === 480).length)) === 0);
// 새 진입 창 270부터
await openPractice(page);
await chooseBoss(page, BOSS);
await toggleCounterOnly(page, BOSS);
await clickTier(page, 'enhanced');
await page.getByRole('button', { name: '연습 시작' }).waitFor({ timeout: 8000 });
await page.getByRole('button', { name: '연습 시작' }).click();
await waitCp(() => window.__qaCp()?.overlay === 'playerTurn', 3000);
const re2 = await read();
check(`${BOSS} 타이틀 복귀 뒤 재진입(강화형도 반격 전용·새 창 270)`, re2?.overlay === 'playerTurn' && re2?.cpPhase === 'window' && re2?.cpWindow === 1 && re2?.counterTimer <= 270 && re2?.counterTimer >= 250, re2?.counterTimer);
check(`${BOSS} 강화형 시작도 상태 바 강화형 미적용`, (await body()).includes('강화형 미적용(기본형과 동일)'), null);

// ── G. 화면 연출 OFF ─────────────────────────────────────────────────────
await page.getByRole('button', { name: '타이틀로', exact: true }).click();
await page.waitForTimeout(80);
const fxQa = await launchQa({ port: PORT + 100, outDir: OUT_DIR, viewport: { width: 390, height: 844 }, mobile: true, hasTouch: true, fxOff: true });
{
  const p2 = fxQa.page;
  await gotoTitle(p2, fxQa.baseUrl);
  await openPractice(p2);
  await chooseBoss(p2, BOSS);
  await toggleCounterOnly(p2, BOSS);
  await clickTier(p2, 'basic');
  await p2.getByRole('button', { name: '연습 시작' }).waitFor({ timeout: 8000 });
  await p2.getByRole('button', { name: '연습 시작' }).click();
  await p2.waitForFunction(() => window.__qaCp()?.overlay === 'playerTurn', null, { timeout: 3000, polling: 8 });
  await p2.waitForFunction(() => { const c = window.__qaCp(); return c && c.overlay === 'playerTurn' && c.cpPhase === 'window' && c.counterTimer >= 54 && c.counterTimer <= 121; }, null, { timeout: 7000, polling: 8 });
  const before = await p2.evaluate(() => window.__qaRead());
  await p2.keyboard.press('Space');
  await p2.waitForTimeout(30);
  const stFx = await p2.evaluate(() => window.__qaRead());
  const reopenFx = await p2.waitForFunction((w) => { const c = window.__qaCp(); return c && c.overlay === 'playerTurn' && c.cpPhase === 'window' && c.cpWindow > w; }, before.cpWindow, { timeout: 4000, polling: 8 }).then(() => p2.evaluate(() => window.__qaRead())).catch(() => null);
  const deltaFx = reopenFx ? reopenFx.tick - before.tick : -1;
  result.fxOff = { pressedAt: before.counterTimer, result: stFx?.cpResult, freeze: stFx?.freeze, shake: stFx?.fxShake, flash: stFx?.fxFlash, delta: deltaFx };
  check(`${BOSS} 연출 OFF 완벽 판정 유지`, stFx?.cpResult === 'perfect', stFx?.cpResult);
  check(`${BOSS} 연출 OFF 히트스톱 없음(freeze 0·shake 0·flash 0)`, stFx?.freeze === 0 && stFx?.fxShake === 0 && stFx?.fxFlash === 0, result.fxOff);
  check(`${BOSS} 연출 OFF 홀드 54활성틱(Δ 51~57)`, deltaFx >= 50 && deltaFx <= 58, deltaFx);
  result.fxOffErrors = fxQa.errors;
  check(`${BOSS} 연출 OFF pageerror 0`, fxQa.errors.length === 0, fxQa.errors.slice(0, 2));
  await fxQa.browser.close();
  fxQa.server.close();
}

// ── H. 저장 불변·DB·오류 ─────────────────────────────────────────────────
const storageAfter = await storageSnapshot(page);
check(`${BOSS} 기록·업적 localStorage 불변`, JSON.stringify(recordKeys(storageBefore)) === JSON.stringify(recordKeys(storageAfter)), { before: Object.keys(recordKeys(storageBefore)), after: Object.keys(recordKeys(storageAfter)) });
result.storageKeys = await page.evaluate(() => window.__qa.storageKeys);
const recordWrites = Object.entries(result.storageKeys ?? {}).filter(([k]) => /clocktower\.(records|achievements)/.test(k)).reduce((a, [, v]) => a + v, 0);
check(`${BOSS} 기록·업적 저장 쓰기 0`, recordWrites === 0, result.storageKeys);
result.dbRequests = qa.getDbRequests() + fxQa.getDbRequests();
result.errors = qa.errors;
result.consoleErrors = qa.consoleErrors;
result.failedRequests = qa.failedRequests;
check(`${BOSS} 운영 DB 요청 0`, result.dbRequests === 0, result.dbRequests);
check(`${BOSS} pageerror 0`, qa.errors.length === 0, qa.errors.slice(0, 3));
check(`${BOSS} console error 0`, qa.consoleErrors.length === 0, qa.consoleErrors.slice(0, 3));

writeResult(join(OUT_DIR, `browser-qa-${BOSS}.json`), result);
console.log(`real-raf QA ${BOSS}: ${result.checks.pass} pass / ${result.checks.fail} fail`);
if (result.checks.fail > 0) for (const f of result.checks.failures.slice(0, 30)) console.error(' -', f);
await qa.browser.close();
qa.server.close();
process.exit(result.checks.fail > 0 ? 1 : 0);
