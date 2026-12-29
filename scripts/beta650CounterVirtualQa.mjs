/**
 * CMD-20261225-055 P3 — 결정론적 가상 rAF 브라우저 QA (3보스 반격 타이밍 전용 연습).
 *
 * window.requestAnimationFrame을 큐로 바꿔 `window.__vtStep(n)`으로 프레임을 정확히 1틱씩 진행한다.
 * 실제 rAF 검증(`counterPracticeCmd054BrowserQa.mjs`)과 분리된 결정론적 계약 검증이다.
 *
 * 실행:
 *   PATH=/workspace/tools/node20/bin:$PATH PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/counterPracticeCmd054VirtualQa.mjs
 * 결과: docs/data/beta-650/precheck/virtual-qa.json
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  BOSS_NAMES, COUNTER_WINDOW_MESSAGES, gotoTitle, openPractice, chooseBoss, toggleCounterOnly, clickTier,
  bodyText, storageSnapshot, readState, launchQa, makeChecks, writeResult,
} from './counterPracticeCmd054Lib.mjs';

const PORT = Number(process.env.QA_PORT ?? 5171);
const OUT_DIR = join('docs', 'data', 'beta-650', 'precheck');
mkdirSync(OUT_DIR, { recursive: true });

const result = { meta: { cmd: 'CMD-20261225-055', kind: 'virtual-raf-browser-qa', at: new Date().toISOString(), virtual: true }, bosses: {}, errors: [], consoleErrors: [], failedRequests: [], dbRequests: 0 };
const check = makeChecks(result);
const qa = await launchQa({ port: PORT, outDir: OUT_DIR, viewport: { width: 390, height: 844 }, virtual: true });
const { page, baseUrl } = qa;

const vtStep = (n = 1) => page.evaluate((k) => window.__vtStep(k), n);
const read = () => readState(page);
const cp = () => page.evaluate(() => window.__qaCp?.() ?? null);
const body = () => bodyText(page);
async function setVisibility(value) {
  await page.evaluate((v) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => v === 'hidden' });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v });
    document.dispatchEvent(new Event('visibilitychange'));
  }, value);
}
/** 가상 프레임을 진행해 현재 창의 cpTimer가 target이 될 때까지 민다. (도달 못 하면 -1) */
async function advanceUntilTimer(target, max = 400) {
  let stepped = 0;
  for (let i = 0; i < max; i += 1) {
    const c = await cp();
    if (!c) return -1;
    if (c.cpPhase === 'window' && c.counterTimer === target) return stepped;
    await vtStep(1);
    stepped += 1;
  }
  return -1;
}
/** 현재 overlay/phase에서 다음 reopen까지 정확히 몇 스텝인지 센다. */
async function stepsToReopen(max = 120) {
  for (let i = 1; i <= max; i += 1) {
    await vtStep(1);
    const c = await cp();
    if (c && c.overlay === 'playerTurn' && c.cpPhase === 'window') return i;
  }
  return -1;
}
/** 공통: 선택 화면에서 반격 전용 연습 시작 → 인트로 확인 → '연습 시작' 클릭 (프레임 진행 0). */
async function enterVirtualCounter(boss, tier = 'basic') {
  await gotoTitle(page, baseUrl);
  await openPractice(page);
  await chooseBoss(page, boss);
  const toggle = await toggleCounterOnly(page, boss);
  check(`${boss} 토글 aria-pressed true`, (await toggle.getAttribute('aria-pressed')) === 'true');
  const txtSel = await body();
  check(`${boss} 선택 요약 반격 타이밍`, txtSel.includes(`선택한 패턴 · ${BOSS_NAMES[boss]} · 반격 타이밍`), txtSel.slice(0, 200));
  check(`${boss} 반격 전용 선택 화면은 패턴 회피 안내 숨김`, !txtSel.includes('빈 각도로 빠져나가세요') && !txtSel.includes('통로 방향으로 빠져나가세요') && !txtSel.includes('되돌아오는 궤적까지') && !txtSel.includes('궤적 모두에서 옆으로 빠지세요') && !txtSel.includes('좌우 양옆에서'), null);
  check(`${boss} 시작 바 반격 타이밍`, txtSel.includes(`연습 시작 · ${BOSS_NAMES[boss]} · 반격 타이밍`));
  check(`${boss} 티어 미적용 안내`, txtSel.includes('기본형/강화형 미적용'));
  await clickTier(page, tier);
  await page.getByRole('button', { name: '연습 시작' }).waitFor({ timeout: 8000 });
  const introText = await body();
  check(`${boss} 인트로 반격 타이밍 연습 문구`, introText.includes('반격 타이밍 연습 — 270틱(4.5초) 창이 반복됩니다. 완벽 구간에서 공격하면 완벽한 반격!'));
  await page.getByRole('button', { name: '연습 시작' }).click();
  await page.waitForTimeout(30);
}

const BOSSES = ['chrono', 'gearknight', 'void'];
for (const boss of BOSSES) {
  const out = { };
  result.bosses[boss] = out;
  await enterVirtualCounter(boss, 'basic');

  // ── 진입 직후(프레임 0) ──────────────────────────────────────────────
  const s0 = await read();
  out.afterStart = { overlay: s0?.overlay, turn: s0?.turn, counterTimer: s0?.counterTimer, cpPhase: s0?.cpPhase, cpTimer: s0?.cpTimer, cpWindow: s0?.cpWindow };
  check(`${boss} 시작 직후 overlay playerTurn`, s0?.overlay === 'playerTurn' && s0?.turn === 'player');
  check(`${boss} 시작 직후 창 270(프레임 0, 즉시 감소 없음)`, s0?.counterTimer === 270 && s0?.cpTimer === 270 && s0?.cpPhase === 'window' && s0?.cpWindow === 1);
  const dom0 = await body();
  check(`${boss} 창 안내 문구`, dom0.includes(COUNTER_WINDOW_MESSAGES[boss]), COUNTER_WINDOW_MESSAGES[boss]);
  check(`${boss} 헤더 연습 · 반격 타이밍`, dom0.includes('연습 · 반격 타이밍'));
  check(`${boss} 상태 바 기본형(강화형과 동일)`, /기본형\(강화형과 동일\)\s*기록 미저장|반격 타이밍\s*기본형\(강화형과 동일\)/.test(dom0), dom0.slice(0, 300));
  check(`${boss} 공격! 버튼(playerTurn)`, await page.getByRole('button', { name: '공격!' }).isVisible());
  check(`${boss} 제어 행 [다시 시작][일시정지][연습 선택으로]`, (await page.getByRole('button', { name: '다시 시작' }).isVisible()) && (await page.getByRole('button', { name: '일시정지' }).isVisible()) && (await page.getByRole('button', { name: '연습 선택으로' }).isVisible()));

  // ── 첫 틱: 270 → 269, 생성 프레임 감소 없음 확인 ────────────────────
  await vtStep(1);
  const t1 = await cp();
  check(`${boss} 첫 활성 틱 269`, t1?.counterTimer === 269 && t1?.cpTimer === 269, t1);

  // ── 경계 122(normal)·121(perfect)·54(perfect)·53(normal) ────────────
  // 122: 지금 269 → 122까지 147틱
  const to122 = await advanceUntilTimer(122);
  check(`${boss} 122틱 도달`, to122 >= 0, to122);
  await page.keyboard.press('Space');
  await page.waitForTimeout(20);
  let st = await read();
  check(`${boss} timer 122 Space → 정상`, st?.cpResult === 'normal' && st?.cpPhase === 'hold' && st?.overlay === 'transition', { r: st?.cpResult, timer: st?.counterTimer });
  check(`${boss} 정상 결과 홀드 54`, st?.cpHold === 54);
  await page.waitForTimeout(20);
  check(`${boss} 정상 메시지`, (await body()).includes('유효타! 다음 반격 창이 열립니다.'));
  check(`${boss} 정상 float 강타`, (st?.floats ?? []).includes('강타!'));
  check(`${boss} 정상 완벽 float 없음`, !(st?.floats ?? []).includes('완벽한 반격!'));
  // 정상 홀드는 54틱(히트스톱 없음)
  let steps = 0;
  for (let i = 1; i <= 60; i += 1) {
    await vtStep(1);
    const c = await cp();
    if (c.overlay === 'playerTurn') { steps = i; break; }
  }
  check(`${boss} 정상 홀드 정확히 54틱`, steps === 54, steps);
  st = await read();
  check(`${boss} 새 창 270·windowIndex 2`, st?.counterTimer === 270 && st?.cpWindow === 2 && st?.cpPhase === 'window' && st?.cpResult === null);
  await page.waitForTimeout(20);
  check(`${boss} 새 창 안내 문구`, (await body()).includes(COUNTER_WINDOW_MESSAGES[boss]));
  // reopen 프레임엔 감소 없음: 다음 틱 269
  await vtStep(1);
  check(`${boss} reopen 다음 틱 269`, (await cp())?.counterTimer === 269);

  // 121 perfect: 269 → 121까지 148틱
  const to121 = await advanceUntilTimer(121);
  check(`${boss} 121틱 도달`, to121 >= 0, to121);
  await page.keyboard.press('Space');
  await page.waitForTimeout(20);
  st = await read();
  check(`${boss} timer 121 Space → 완벽`, st?.cpResult === 'perfect' && st?.cpPhase === 'hold' && st?.overlay === 'transition');
  check(`${boss} 완벽 홀드 54`, st?.cpHold === 54);
  check(`${boss} 완벽 히트스톱 7f`, st?.freeze === 7, st?.freeze);
  await page.waitForTimeout(20);
  check(`${boss} 완벽 메시지`, (await body()).includes('완벽한 반격! 다음 반격 창이 열립니다.'));
  check(`${boss} 완벽 float`, (st?.floats ?? []).includes('완벽한 반격!') && (st?.floats ?? []).includes('강타!'));
  // 완벽: 7 frozen + 54 active = 61틱. 히트스톱 7틱 동안 홀드 54 동결(관찰 timing은 감소 후 값).
  let holdDuringFreeze = -1;
  let firstHoldDecrease = -1;
  let reopenAt = -1;
  let prevHold = 54;
  for (let i = 1; i <= 80; i += 1) {
    await vtStep(1);
    const c = await cp();
    if (c.overlay === 'playerTurn' && c.cpPhase === 'window') { reopenAt = i; break; }
    if (i <= 7 && c.cpHold !== 54) holdDuringFreeze = c.cpHold;
    if (c.cpHold < prevHold && firstHoldDecrease < 0) firstHoldDecrease = i;
    prevHold = c.cpHold;
  }
  check(`${boss} 히트스톱 7틱 동안 홀드 54 동결`, holdDuringFreeze === -1, holdDuringFreeze);
  check(`${boss} 홀드 감소는 8번째 틱부터(7f 히트스톱 제외)`, firstHoldDecrease === 8, firstHoldDecrease);
  check(`${boss} 완벽 7f 히트스톱 + 54활성틱 = 61틱 후 reopen`, reopenAt === 61, reopenAt);
  st = await read();
  check(`${boss} 완벽 뒤 새 창 270 windowIndex 3`, st?.counterTimer === 270 && st?.cpWindow === 3 && st?.cpResult === null);
  check(`${boss} 완벽 뒤 windowIndex 3`, st?.cpWindow === 3);

  // 54 perfect
  await advanceUntilTimer(54);
  await page.keyboard.press('Space');
  await page.waitForTimeout(20);
  st = await read();
  check(`${boss} timer 54 Space → 완벽`, st?.cpResult === 'perfect');
  // 7 frozen + 54 active → reopen
  let r54 = -1;
  for (let i = 1; i <= 80; i += 1) {
    await vtStep(1);
    const c = await cp();
    if (c.overlay === 'playerTurn' && c.cpPhase === 'window') { r54 = i; break; }
  }
  check(`${boss} 54 경계 완벽 61틱 뒤 reopen`, r54 === 61, r54);

  // 53 normal
  await advanceUntilTimer(53);
  await page.keyboard.press('Space');
  await page.waitForTimeout(20);
  st = await read();
  check(`${boss} timer 53 Space → 정상`, st?.cpResult === 'normal');
  let r53 = -1;
  for (let i = 1; i <= 70; i += 1) {
    await vtStep(1);
    const c = await cp();
    if (c.overlay === 'playerTurn' && c.cpPhase === 'window') { r53 = i; break; }
  }
  check(`${boss} 53 경계 정상 54틱 뒤 reopen`, r53 === 54, r53);

  // ── 시간 초과(미스): 만료까지 정확히 270틱, 미스 1회, 홀드 54틱 ────────
  const beforeMiss = await cp();
  check(`${boss} 미스 전 창 시작 상태`, beforeMiss?.cpPhase === 'window' && beforeMiss?.counterTimer === 270 && beforeMiss?.cpWindow === 5, beforeMiss);
  let missAt = -1;
  for (let i = 1; i <= 300; i += 1) {
    await vtStep(1);
    const c = await cp();
    if (c.cpPhase === 'hold' && c.cpResult === 'miss') { missAt = i; break; }
  }
  check(`${boss} 시간 초과 정확히 270틱`, missAt === 270, missAt);
  st = await read();
  check(`${boss} 미스 결과·홀드 54`, st?.cpResult === 'miss' && st?.cpHold === 54 && st?.overlay === 'transition' && st?.counterTimer === 0);
  await page.waitForTimeout(20);
  check(`${boss} 미스 메시지`, (await body()).includes('타이밍을 놓쳤다 — 다시 시도합니다.'));
  check(`${boss} 미스 float 타이밍 놓침`, (st?.floats ?? []).includes('타이밍 놓침'));
  // 홀드 중 입력 무시
  await vtStep(5);
  const holdMid = await cp();
  await page.keyboard.press('Space');
  await page.waitForTimeout(10);
  const holdAfterPress = await cp();
  check(`${boss} 홀드 중 Space 입력 무시`, holdAfterPress?.cpHold === holdMid?.cpHold && holdAfterPress?.cpPhase === 'hold' && holdAfterPress?.cpResult === 'miss');
  // 미스는 한 번만(홀드 동안 재발생 0) + 홀드 정확히 54틱
  let missAgain = 0;
  let reopenFromMiss = -1;
  for (let i = 6; i <= 80; i += 1) {
    await vtStep(1);
    const c = await cp();
    if (c.cpPhase === 'hold' && c.cpResult === 'miss' && c.cpHold === 54) missAgain += 1;
    if (c.overlay === 'playerTurn' && c.cpPhase === 'window') { reopenFromMiss = i; break; }
  }
  check(`${boss} 미스 홀드 54틱 뒤 reopen`, reopenFromMiss === 54, reopenFromMiss);
  check(`${boss} 미스 재발생 0`, missAgain === 0);
  check(`${boss} 미스 뒤 새 창 270 windowIndex 6`, (await cp())?.counterTimer === 270 && (await cp())?.cpWindow === 6);

  // ── 같은 프레임 중복 입력(Space 2회 + 공격! 버튼 + 캔버스 동시) ────────
  await vtStep(30);
  const dupBefore = await cp();
  await page.evaluate(() => {
    const canvas = [...document.querySelectorAll('canvas')].find((c) => c.width === 480 && c.height === 480);
    const btn = [...document.querySelectorAll('button')].find((b) => b.innerText.trim() === '공격!');
    const fire = (target, type) => target.dispatchEvent(new KeyboardEvent(type, { code: 'Space', key: ' ', bubbles: true, cancelable: true }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true, cancelable: true }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true, cancelable: true }));
    btn?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 }));
    canvas?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 }));
    void fire;
  });
  await page.waitForTimeout(25);
  st = await read();
  out.dupPress = { result: st?.cpResult, hold: st?.cpHold, window: st?.cpWindow, floats: st?.floats };
  check(`${boss} 같은 프레임 중복 입력 1회 소비`, st?.cpPhase === 'hold' && st?.cpHold === 54 && (st?.floats ?? []).filter((x) => x === '강타!').length === 1, st?.floats);
  check(`${boss} 중복 입력에도 windowIndex 1회만`, st?.cpWindow === 6);
  const afterDupReopen = await stepsToReopen(80);
  check(`${boss} 중복 입력 뒤 정상 홀드 54틱`, afterDupReopen === 54, afterDupReopen);

  // ── 키보드 repeat 차단 + 계속 누른 키로 다음 창 자동 소비 0 ───────────
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', repeat: true, bubbles: true, cancelable: true })));
  await page.waitForTimeout(15);
  st = await cp();
  check(`${boss} repeat keydown 무시`, st?.cpPhase === 'window' && st?.cpResult === null, st);
  // Space를 누른 채(키다운 유지) 창 1 소비 → 홀드 → 다음 창에서 repeat 이벤트만 → 자동 소비 0
  await page.keyboard.down('Space');
  await page.waitForTimeout(20);
  st = await cp();
  check(`${boss} 키다운 1회로 창 소비`, st?.cpPhase === 'hold');
  const heldReopen = await stepsToReopen(80);
  check(`${boss} 키 유지 중 다음 창 열림`, heldReopen > 0, heldReopen);
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', repeat: true, bubbles: true, cancelable: true })));
  await page.waitForTimeout(15);
  st = await cp();
  check(`${boss} 키 계속 누름: 다음 창 자동 소비 0`, st?.cpPhase === 'window' && st?.cpResult === null && st?.cpHold === 0, st);
  await page.keyboard.up('Space');
  await page.waitForTimeout(10);

  // ── UI 버튼 포커스 + Space (CMD-20261225-055 P0-A 승인 접근성 계약) ──────
  // (a) 일시정지 버튼에 포커스 → Space: 버튼이 활성화되어 일시정지, 반격 소비 0
  const beforeFocusPause = await cp();
  await page.evaluate(() => { [...document.querySelectorAll('button')].find((b) => b.innerText.trim() === '일시정지')?.focus(); });
  await page.keyboard.press('Space');
  await page.waitForTimeout(25);
  st = await read();
  check(`${boss} 일시정지 버튼 포커스+Space → 일시정지(반격 소비 0)`, st?.overlay === 'paused' && st?.cpPaused === true && st?.cpPhase === 'window' && st?.cpWindow === beforeFocusPause?.cpWindow, { o: st?.overlay, p: st?.cpPhase, w: st?.cpWindow });
  // 이어서 같은 버튼(라벨 재개)에 포커스가 남은 채 Space → 재개
  await page.keyboard.press('Space');
  await page.waitForTimeout(25);
  st = await read();
  check(`${boss} 재개 버튼 포커스+Space → 재개`, st?.overlay === 'playerTurn' && st?.cpPaused === false && st?.cpWindow === beforeFocusPause?.cpWindow, { o: st?.overlay, paused: st?.cpPaused });
  await stepsToReopen(80);
  // (b) 다시 시작 버튼에 포커스 → Space: 재시작(새 창 270·windowIndex 1·tick 0)
  await page.evaluate(() => { [...document.querySelectorAll('button')].find((b) => b.innerText.trim() === '다시 시작')?.focus(); });
  await page.keyboard.press('Space');
  await page.waitForTimeout(25);
  st = await cp();
  check(`${boss} 다시 시작 버튼 포커스+Space → 재시작(새 창 270·windowIndex 1·tick 0)`, st?.overlay === 'playerTurn' && st?.cpPhase === 'window' && st?.cpWindow === 1 && st?.counterTimer === 270 && st?.tick === 0, st);
  // 포커스를 전투 영역(본문)으로 되돌린 뒤 Space → 반격 1회 (버튼 밖 Space 경로 확인)
  await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); });
  await page.keyboard.press('Space');
  await page.waitForTimeout(25);
  st = await cp();
  check(`${boss} 배경(버튼 아님) Space → 반격 1회`, st?.cpPhase === 'hold' && st?.cpResult !== null, st);
  await stepsToReopen(80);

  // ── 일시정지: 창 중 정지·재개 (가상 프레임 동결) ──────────────────────
  await vtStep(40);
  const prePause = await cp();
  await page.getByRole('button', { name: '일시정지' }).click();
  await page.waitForTimeout(30);
  st = await cp();
  check(`${boss} 수동 일시정지 overlay paused`, st?.overlay === 'paused' && st?.cpPaused === true);
  await vtStep(40);
  const paused1 = await cp();
  check(`${boss} 일시정지 중 타이머 동결`, paused1?.counterTimer === prePause?.counterTimer && paused1?.cpTimer === prePause?.cpTimer, { a: prePause?.counterTimer, b: paused1?.counterTimer });
  await page.getByRole('button', { name: '계속하기' }).click();
  await page.waitForTimeout(30);
  st = await cp();
  check(`${boss} 재개 overlay 복귀`, st?.overlay === 'playerTurn' && st?.cpPaused === false);
  await vtStep(1);
  check(`${boss} 재개 뒤 이어서 감소`, (await cp())?.counterTimer === (prePause?.counterTimer ?? 0) - 1);

  // ── 홀드 중 일시정지(transition overlay) + 탭 숨김 보호 ───────────────
  await page.keyboard.press('Space');
  await page.waitForTimeout(20);
  await vtStep(10);
  const holdBefore = await cp();
  check(`${boss} 홀드 10틱`, holdBefore?.cpPhase === 'hold' && holdBefore?.cpHold === 44, holdBefore);
  await page.getByRole('button', { name: '일시정지' }).click();
  await page.waitForTimeout(30);
  st = await cp();
  check(`${boss} 홀드 중 일시정지 가능`, st?.overlay === 'paused' && st?.cpPaused === true, st);
  await vtStep(20);
  check(`${boss} 홀드 일시정지 중 hold 44 동결`, (await cp())?.cpHold === 44);
  await page.getByRole('button', { name: '계속하기' }).click();
  await page.waitForTimeout(30);
  await vtStep(1);
  check(`${boss} 홀드 재개 뒤 43`, (await cp())?.cpHold === 43, await cp());
  // 홀드 중 탭 숨김 → 자동 정지, 복귀해도 자동 재개 0
  await setVisibility('hidden');
  await page.waitForTimeout(20);
  const hiddenState = await cp();
  check(`${boss} 홀드 중 탭 숨김 자동 정지`, hiddenState?.overlay === 'paused' && hiddenState?.cpPaused === true, hiddenState);
  await vtStep(10);
  check(`${boss} 탭 숨김 중 hold 동결`, (await cp())?.cpHold === hiddenState?.cpHold);
  await setVisibility('visible');
  await page.waitForTimeout(30);
  check(`${boss} 탭 복귀 자동 재개 0`, (await cp())?.overlay === 'paused');
  await page.getByRole('button', { name: '계속하기' }).click();
  await page.waitForTimeout(30);
  const reopenAfterPause = await stepsToReopen(80);
  check(`${boss} 일시정지·숨김 뒤 남은 홀드 정확`, reopenAfterPause === hiddenState?.cpHold, { reopenAfterPause, expected: hiddenState?.cpHold });
  check(`${boss} 복귀 뒤 새 창 270`, (await cp())?.counterTimer === 270);

  // ── 다시 시작 20회 + 더블 클릭: 단일 루프·새 창 270·AudioContext 추가 0 ──
  const audioBefore = await page.evaluate(() => window.__qa.audioCtx);
  const qBefore = await page.evaluate(() => window.__vtQueued());
  check(`${boss} 재시작 전 vt 큐 1(rAF 1개)`, qBefore === 1, qBefore);
  let restartOk = true;
  for (let i = 0; i < 20; i += 1) {
    await vtStep(1 + (i % 7));
    await page.evaluate(() => {
      const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === '다시 시작');
      b?.click();
      if (b) b.click();
    });
    const c = await cp();
    if (!(c?.overlay === 'playerTurn' && c?.cpPhase === 'window' && c?.counterTimer === 270 && c?.cpWindow === 1 && c?.cpResult === null)) { restartOk = false; break; }
  }
  check(`${boss} 다시 시작 20회(+더블클릭) 항상 새 창 270`, restartOk);
  await vtStep(1);
  const afterRestartStep = await cp();
  check(`${boss} 재시작 뒤 첫 틱 269(단일 루프)`, afterRestartStep?.counterTimer === 269 && afterRestartStep?.tick === 1, afterRestartStep);
  await vtStep(4);
  const afterRestart5 = await cp();
  check(`${boss} 재시작 뒤 5틱 tick 5`, afterRestart5?.tick === 5 && afterRestart5?.counterTimer === 265, afterRestart5);
  const audioAfter = await page.evaluate(() => window.__qa.audioCtx);
  const canvasCount = await page.evaluate(() => window.__qaCanvasCount());
  const qAfter = await page.evaluate(() => window.__vtQueued());
  check(`${boss} 재시작 20회 뒤 AudioContext 추가 0`, audioAfter === audioBefore, { audioBefore, audioAfter });
  check(`${boss} 재시작 20회 뒤 캔버스 1`, canvasCount === 1, canvasCount);
  check(`${boss} 재시작 20회 뒤 rAF 1`, qAfter === 1, qAfter);

  // ── 이동 가능(피해 0) 확인 ────────────────────────────────────────────
  const pos1 = await read();
  await page.keyboard.down('ArrowLeft');
  await vtStep(5);
  await page.keyboard.up('ArrowLeft');
  const pos2 = await read();
  check(`${boss} 반격 창에서 플레이어 이동`, pos2.px < pos1.px, { from: pos1.px, to: pos2.px });
  check(`${boss} 이동 중 HP 5 유지`, pos2.playerHp === 5 && pos2.hp === 5);

  // ── 공격·기록 경로 0 누적 확인 ────────────────────────────────────────
  const stEnd = await read();
  out.finalState = {
    tick: stEnd.tick, overlay: stEnd.overlay, hp: stEnd.hp, playerHp: stEnd.playerHp, bossHits: stEnd.bossHits,
    bullets: stEnd.bullets ?? 0, blades: stEnd.blades ?? 0, thrown: stEnd.thrown ?? 0, rotors: stEnd.rotors ?? 0, slashes: stEnd.slashes ?? 0, chains: stEnd.chains ?? 0,
    attackTimer: stEnd.attackTimer ?? null, patternTick: stEnd.patternTick ?? null, segmentTick: stEnd.segmentTick ?? null,
    engineTick: stEnd.engineTick ?? null, patterns: stEnd.patterns ?? null, collapsePhase: stEnd.collapsePhase ?? null, flipPhase: stEnd.flipPhase ?? null, compressPhase: stEnd.compressPhase ?? null,
    bossHp: stEnd.bossHp ?? null, cycle: stEnd.cycle, stageNo: stEnd.stageNo,
  };
  check(`${boss} 탄환·검격·구조물 생성 0`, (stEnd.bullets ?? 0) === 0 && (stEnd.blades ?? 0) === 0 && (stEnd.thrown ?? 0) === 0 && (stEnd.rotors ?? 0) === 0 && (stEnd.slashes ?? 0) === 0 && (stEnd.chains ?? 0) === 0, out.finalState);
  check(`${boss} 보스 공격 진행 0`, boss === 'chrono' ? stEnd.patternTick === 0 : boss === 'gearknight' ? stEnd.patternTick === 0 && stEnd.segmentTick === 0 : stEnd.engineTick === 0, { pt: stEnd.patternTick, seg: stEnd.segmentTick, et: stEnd.engineTick });
  check(`${boss} bossHits 0·HP 5 유지`, stEnd.bossHits === 0 && stEnd.playerHp === 5 && stEnd.hp === 5);
  if (boss === 'chrono') check('chrono attackKind 미변경(hands)·attackTimer 0', stEnd.attackTimer === 0 && stEnd.bossHp === 16);
  if (boss === 'gearknight') check('gearknight attackTimer 없음(공격 미시작)·seq 빈 값', stEnd.attackTimer === null && stEnd.seq === '' && stEnd.segmentTick === 0);
  if (boss === 'void') {
    check('void 엔진 tick 0·패턴 0·상태 idle', stEnd.engineTick === 0 && stEnd.patterns === '' && stEnd.collapsePhase === 'idle' && stEnd.flipPhase === 'idle' && stEnd.compressPhase === 'idle', out.finalState);
  }
  check(`${boss} 승리·패배 오버레이 0`, stEnd.overlay !== 'victory' && stEnd.overlay !== 'defeat');

  // ── '연습 선택으로' 복귀·복원·재진입 ───────────────────────────────────
  await page.getByRole('button', { name: '연습 선택으로' }).click();
  await page.waitForTimeout(80);
  const back = await body();
  check(`${boss} 연습 선택으로 → 연습 선택 화면`, back.includes('PRACTICE MODE') && back.includes('패턴 연습') && back.includes('선택한 패턴 ·'), back.slice(0, 180));
  const bossPressed = await page.locator('[aria-label="연습할 보스 선택"] button').filter({ hasText: new RegExp(`^${BOSS_NAMES[boss]}$`) }).getAttribute('aria-pressed');
  check(`${boss} 복귀 시 보스 선택 유지`, bossPressed === 'true');
  const details = page.locator('details').filter({ has: page.locator('summary', { hasText: `추가 연습 옵션 · ${BOSS_NAMES[boss]}` }) });
  if (!(await details.evaluate((el) => el.hasAttribute('open')))) await details.locator('summary').click();
  await page.waitForTimeout(40);
  const toggleBack = details.getByRole('button', { name: '반격 타이밍만 연습' });
  check(`${boss} 복귀 시 토글 aria-pressed true`, (await toggleBack.getAttribute('aria-pressed')) === 'true');
  check(`${boss} 복귀 시 요약 반격 타이밍`, back.includes(`선택한 패턴 · ${BOSS_NAMES[boss]} · 반격 타이밍`));
  check(`${boss} 복귀 뒤 480 캔버스 0`, (await page.evaluate(() => [...document.querySelectorAll('canvas')].filter((c) => c.width === 480).length)) === 0);
  check(`${boss} 복귀 뒤 전투 루프 분리(재예약 없음)`, await page.evaluate(() => { const q1 = window.__vtQueued(); window.__vtStep(4); return window.__vtQueued() <= q1; }));
  // 재진입: 기본형 클릭 → 반격 전용 유지
  await clickTier(page, 'basic');
  await page.getByRole('button', { name: '연습 시작' }).waitFor({ timeout: 8000 });
  await page.getByRole('button', { name: '연습 시작' }).click();
  await page.waitForTimeout(30);
  const reintro = await read();
  check(`${boss} 연습 선택 복귀 뒤 재진입도 반격 전용`, reintro?.overlay === 'playerTurn' && reintro?.cpWindow === 1 && reintro?.counterTimer === 270 && reintro?.cpPhase === 'window', reintro?.overlay);
  await vtStep(1);
  check(`${boss} 재진입 첫 틱 269`, (await cp())?.counterTimer === 269);

  // ── 타이틀로: 잔존 0, 새 진입 270 ─────────────────────────────────────
  await page.getByRole('button', { name: '타이틀로', exact: true }).click();
  await page.waitForTimeout(80);
  const titleText = await body();
  check(`${boss} 타이틀로 → 메인 타이틀`, titleText.includes('보스전 도전') && !titleText.includes('연습할 보스 선택'));
  check(`${boss} 타이틀 복귀 뒤 480 캔버스 0`, (await page.evaluate(() => [...document.querySelectorAll('canvas')].filter((c) => c.width === 480).length)) === 0);
  check(`${boss} 타이틀 복귀 뒤 전투 루프 분리(재예약 없음)`, await page.evaluate(() => { const q1 = window.__vtQueued(); window.__vtStep(4); return window.__vtQueued() <= q1; }));

  // ── 일반 패턴 연습은 그대로(반격 창 없음) ────────────────────────────
  await openPractice(page);
  await chooseBoss(page, boss);
  const toggleOff = await toggleCounterOnly(page, boss, false);
  check(`${boss} 토글 해제 aria-pressed false`, (await toggleOff.getAttribute('aria-pressed')) === 'false');
  check(`${boss} 해제 요약 패턴 이름`, (await body()).includes('선택한 패턴 · ' + BOSS_NAMES[boss] + ' · '));
  await clickTier(page, 'basic');
  await page.getByRole('button', { name: '연습 시작' }).click();
  await page.waitForTimeout(30);
  await vtStep(5);
  const patternState = await read();
  check(`${boss} 기존 패턴 연습은 bossTurn(반격 창 미진입)`, patternState?.overlay === 'bossTurn' && patternState?.cpPhase === 'window' && patternState?.cpWindow === 1 && patternState?.counterTimer === 0, { overlay: patternState?.overlay, ct: patternState?.counterTimer });
  check(`${boss} 기존 패턴 연습 공격 진행(attackTimer 감소)`, boss === 'chrono' ? patternState?.attackTimer > 400 : boss === 'gearknight' ? patternState?.attackTimer > 400 : patternState?.attackTimer > 400, patternState?.attackTimer);
  await page.getByRole('button', { name: '타이틀로', exact: true }).click();
  await page.waitForTimeout(50);
  out.done = true;
}

// ── storageWrites·DB·오류 집계 ────────────────────────────────────────────
result.storageKeys = await page.evaluate(() => window.__qa.storageKeys);
const recordWrites = Object.entries(result.storageKeys).filter(([k]) => /clocktower\.(records|achievements)/.test(k)).reduce((a, [, v]) => a + v, 0);
result.recordWrites = recordWrites;
result.dbRequests = qa.getDbRequests();
result.errors = qa.errors;
result.consoleErrors = qa.consoleErrors;
result.failedRequests = qa.failedRequests;
check('가상 QA 기록·업적 저장 쓰기 0', recordWrites === 0, result.storageKeys);
check('가상 QA 운영 DB 요청 0', result.dbRequests === 0, result.dbRequests);
check('가상 QA pageerror 0', qa.errors.length === 0, qa.errors.slice(0, 3));
check('가상 QA console error 0', qa.consoleErrors.length === 0, qa.consoleErrors.slice(0, 3));

writeResult(join(OUT_DIR, 'virtual-qa.json'), result);
console.log(`virtual QA: ${result.checks.pass} pass / ${result.checks.fail} fail`);
if (result.checks.fail > 0) {
  for (const f of result.checks.failures.slice(0, 40)) console.error(' -', f);
}
await qa.browser.close();
qa.server.close();
process.exit(result.checks.fail > 0 ? 1 : 0);
