/**
 * CMD-20261225-052 P0-C — 일시정지·환경 전환 최종 경계 검증 + 비연습(일반·불가능·무한) 회전·가시성 보호 재검증.
 *
 * 연습(크로노·기어 나이트·보이드):
 *  1) 수동 정지 → 탭 숨김·복귀: 수동 정지 유지
 *  2) 수동 정지 → 가로·세로 회전: 수동 정지 유지
 *  3) 회전 정지 → 숨김 상태에서 세로 복귀: 재개 안 함(이후 가시성 회복에도 자동 재개 0 → 수동 재개)
 *  4) 정상 회전 정지 → 보이는 세로 복귀: 기존 규칙대로 자동 재개
 *  5) 재시작 중 연속 클릭·Enter 입력: 중복 시작·새 루프 0
 *  6) 정지·재시작 중 타이틀 복귀: 이전 타이머·입력 잔존 0
 * 비연습(4보스 × 일반/불가능/무한): 탭 숨김 자동 정지·수동 재개 · 회전 자동 정지 → 보이는 세로 복귀 자동 재개 ·
 *  회전+숨김 겹침 시 세로 복귀/가시성 회복 자동 재개 0 · 수동 일시정지/패턴 다시 버튼 0.
 *
 * 실행:
 *   PATH=/workspace/tools/node20/bin:$PATH PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/beta647PauseBoundaryQa.mjs
 * 결과: docs/data/beta-647/precheck/pause-boundary.json · precheck/shots/
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  BOSS_NAMES, gotoTitle, openPractice, chooseBossAndPattern, clickTier, bodyText, readState, waitOverlay,
  launchQa, makeChecks, writeResult, escapeRe,
} from './practiceUx2Cmd051Lib.mjs';

const PORT = Number(process.env.QA_PORT ?? 5163);
const OUT_DIR = join('docs', 'data', 'beta-647', 'precheck');
const SHOT_DIR = join(OUT_DIR, 'shots');
mkdirSync(SHOT_DIR, { recursive: true });

const result = { meta: { cmd: 'CMD-20261225-052', kind: 'pause-environment-boundary-browser-qa', at: new Date().toISOString() }, practice: {}, nonPractice: [], errors: [], consoleErrors: [], failedRequests: [], dbRequests: 0 };
const check = makeChecks(result);
const qa = await launchQa({ port: PORT, outDir: OUT_DIR, viewport: { width: 320, height: 568 } });
const { page, baseUrl } = qa;

async function setVisibility(value) {
  await page.evaluate((v) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => v === 'hidden' });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v });
    document.dispatchEvent(new Event('visibilitychange'));
  }, value);
}
async function enterPractice(boss, patternLabel, tier = 'basic') {
  await gotoTitle(page, baseUrl);
  await openPractice(page);
  await chooseBossAndPattern(page, boss, patternLabel);
  await clickTier(page, tier);
  await page.getByRole('button', { name: '연습 시작' }).waitFor({ timeout: 8000 });
  await page.getByRole('button', { name: '연습 시작' }).click();
  await page.waitForTimeout(300);
}
async function enterNonPractice(boss, cardLabel) {
  await gotoTitle(page, baseUrl);
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await page.waitForTimeout(100);
  await page.locator('button').filter({ has: page.locator('h2', { hasText: BOSS_NAMES[boss] }) }).first().click();
  await page.waitForTimeout(120);
  await page.locator('button').filter({ hasText: new RegExp(`^${escapeRe(cardLabel)}`) }).first().click();
  await page.waitForTimeout(60);
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 8000 });
  await page.getByRole('button', { name: '전투 시작' }).click();
  await page.waitForTimeout(320);
}

// ── A. 연습 3보스 경계 검증 ─────────────────────────────────────────────
const PRACTICE = [
  { boss: 'chrono', pattern: '시곗바늘', view: (s) => ({ tick: s.tick, at: s.attackTimer, pt: s.patternTick, bullets: s.bullets, blades: s.blades }) },
  { boss: 'gearknight', pattern: '기어 던지기', view: (s) => ({ tick: s.tick, at: s.attackTimer, pt: s.patternTick, st: s.segmentTick, thrown: s.thrown, rotors: s.rotors, slashes: s.slashes }) },
  { boss: 'void', pattern: '공간 압축', view: (s) => ({ tick: s.tick, at: s.attackTimer, bullets: s.bullets, phase: s.compressPhase, ct: s.compressT, halfW: s.halfW }) },
];

for (const c of PRACTICE) {
  const out = {};
  await enterPractice(c.boss, c.pattern, 'basic');
  const base0 = (await readState(page)).tick;
  await page.waitForTimeout(500);
  const base1 = (await readState(page)).tick;
  const baseDelta = base1 - base0;
  out.baseDelta = baseDelta;
  check(`연습 ${c.boss} 기준 tick 진행`, baseDelta >= 5 && baseDelta <= 80, baseDelta);

  // 1) 수동 정지 → 탭 숨김·복귀: 수동 정지 유지
  await page.getByRole('button', { name: '일시정지' }).click();
  await page.waitForTimeout(80);
  const mp = await readState(page);
  check(`연습 ${c.boss} 수동 정지 overlay`, mp?.overlay === 'paused', mp?.overlay);
  const mpView = { ...c.view(mp), tick: 0 };
  await setVisibility('hidden');
  await page.waitForTimeout(200);
  await setVisibility('visible');
  await page.waitForTimeout(450);
  const mp2 = await readState(page);
  check(`연습 ${c.boss} 수동 정지 → 탭 숨김·복귀 유지`, mp2?.overlay === 'paused' && JSON.stringify({ ...c.view(mp2), tick: 0 }) === JSON.stringify(mpView), { overlay: mp2?.overlay, v1: mpView, v2: c.view(mp2) });

  // 2) 수동 정지 → 가로·세로 회전: 수동 정지 유지
  await page.setViewportSize({ width: 640, height: 360 });
  await page.waitForTimeout(300);
  const mrot = await readState(page);
  check(`연습 ${c.boss} 수동 정지 → 가로 회전 유지`, mrot?.overlay === 'paused' && JSON.stringify({ ...c.view(mrot), tick: 0 }) === JSON.stringify(mpView), { overlay: mrot?.overlay });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.waitForTimeout(400);
  const mrot2 = await readState(page);
  check(`연습 ${c.boss} 수동 정지 → 세로 복귀 유지`, mrot2?.overlay === 'paused' && JSON.stringify({ ...c.view(mrot2), tick: 0 }) === JSON.stringify(mpView), { overlay: mrot2?.overlay });
  await page.getByRole('button', { name: '계속하기' }).click();
  await page.waitForTimeout(150);
  check(`연습 ${c.boss} 수동 정지 버튼 재개`, (await readState(page))?.overlay === 'bossTurn');

  // 3) 회전 자동 정지 → 숨김 상태에서 세로 복귀: 재개 안 함 → 가시성 회복에도 자동 재개 0
  await page.setViewportSize({ width: 640, height: 360 });
  await page.waitForTimeout(300);
  check(`연습 ${c.boss} 회전 자동 정지`, (await readState(page))?.overlay === 'paused');
  await setVisibility('hidden');
  await page.waitForTimeout(120);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.waitForTimeout(350);
  const hr1 = await readState(page);
  check(`연습 ${c.boss} 회전 정지 → 숨김 중 세로 복귀 재개 0`, hr1?.overlay === 'paused', hr1?.overlay);
  await setVisibility('visible');
  await page.waitForTimeout(450);
  const hr2 = await readState(page);
  check(`연습 ${c.boss} 회전+숨김 겹침 후 가시성 회복 자동 재개 0`, hr2?.overlay === 'paused', hr2?.overlay);
  await page.getByRole('button', { name: '계속하기' }).click();
  await page.waitForTimeout(150);
  check(`연습 ${c.boss} 겹침 정지 수동 재개`, (await readState(page))?.overlay === 'bossTurn');

  // 4) 정상 회전 자동 정지 → 보이는 세로 복귀: 기존 규칙대로 자동 재개
  await page.setViewportSize({ width: 640, height: 360 });
  await page.waitForTimeout(300);
  check(`연습 ${c.boss} 정상 회전 자동 정지(2)`, (await readState(page))?.overlay === 'paused');
  await page.setViewportSize({ width: 320, height: 568 });
  await page.waitForTimeout(380);
  const rr = await readState(page);
  check(`연습 ${c.boss} 정상 회전 정지 → 보이는 세로 복귀 자동 재개`, rr?.overlay === 'bossTurn', rr?.overlay);

  // 5) 재시작 중 연속 클릭·Enter: 중복 시작·새 루프 0
  await page.waitForTimeout(200);
  const audioBefore = await page.evaluate(() => ({ ...window.__qa }));
  for (let i = 0; i < 20; i += 1) {
    await page.getByRole('button', { name: '패턴 다시' }).click({ delay: 0 });
    if (i % 3 === 1) await page.keyboard.press('Enter');
  }
  for (let i = 0; i < 8; i += 1) await page.keyboard.press('Enter');
  await page.waitForTimeout(140);
  const afterBurst = await readState(page);
  check(`연습 ${c.boss} 연속 클릭·Enter 후 bossTurn`, afterBurst?.overlay === 'bossTurn', afterBurst?.overlay);
  check(`연습 ${c.boss} 연속 클릭·Enter 후 HP 최대`, afterBurst?.hp === 5 && afterBurst?.playerHp === 5, { hp: afterBurst?.hp });
  check(`연습 ${c.boss} 연속 클릭·Enter 후 tick 초기화(단일 재시작)`, afterBurst.tick < 40, afterBurst.tick);
  await page.waitForTimeout(250);
  const t0 = (await readState(page)).tick;
  await page.waitForTimeout(500);
  const t1 = (await readState(page)).tick;
  const burstDelta = t1 - t0;
  out.burstDelta = burstDelta;
  check(`연습 ${c.boss} 연속 입력 후 tick 단일 루프 속도`, burstDelta > 5 && burstDelta <= Math.max(baseDelta * 1.5 + 4, 60), { baseDelta, burstDelta });
  check(`연습 ${c.boss} 연속 입력 후 캔버스 1개`, (await page.locator('canvas').count()) === 1);
  const audioAfter = await page.evaluate(() => ({ ...window.__qa }));
  check(`연습 ${c.boss} 연속 입력 중 AudioContext 추가 0`, audioAfter.audioCtx === audioBefore.audioCtx, { b: audioBefore.audioCtx, a: audioAfter.audioCtx });
  check(`연습 ${c.boss} 연속 입력 중 BGM 루프 소스 추가 0`, audioAfter.longAudioStarts === audioBefore.longAudioStarts, { b: audioBefore.longAudioStarts, a: audioAfter.longAudioStarts });

  // 6) 정지·재시작 중 타이틀 복귀: 이전 타이머·입력 잔존 0
  // 6a) 정지 중 타이틀 복귀
  await page.getByRole('button', { name: '일시정지' }).click();
  await page.waitForTimeout(80);
  await page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowLeft' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowDown' }));
  });
  await page.locator('button').filter({ hasText: '기록 없이 타이틀로' }).first().click();
  await page.waitForTimeout(260);
  check(`연습 ${c.boss} 정지 중 타이틀로 → 타이틀 복귀`, (await bodyText(page)).includes('보스전 도전'));
  check(`연습 ${c.boss} 타이틀에서 전투 상태 언마운트`, (await readState(page)) === null);
  await page.waitForTimeout(450);
  check(`연습 ${c.boss} 타이틀 체류 중 오류·잔존 상태 0`, (await readState(page)) === null && qa.errors.length === 0, qa.errors.slice(0, 2));
  // 6b) 재시작 직후 타이틀 복귀 → 재진입 시 입력·타이머 잔존 0
  await enterPractice(c.boss, c.pattern, 'basic');
  await page.getByRole('button', { name: '패턴 다시' }).click();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(30);
  await page.locator('button').filter({ hasText: /^타이틀로$/ }).first().click();
  await page.waitForTimeout(240);
  check(`연습 ${c.boss} 재시작 중 타이틀로 → 타이틀 복귀`, (await bodyText(page)).includes('보스전 도전'));
  await enterPractice(c.boss, c.pattern, 'basic');
  const re = await readState(page);
  check(`연습 ${c.boss} 재진입 입력 잔존 0`, re?.keys === 0 && re?.jx === 0 && re?.jy === 0, { keys: re?.keys, jx: re?.jx, jy: re?.jy });
  const reText = await bodyText(page);
  check(`연습 ${c.boss} 재진입 이전 정지 문구 잔존 0`, !reText.includes('일시정지 — 패턴을 멈췄습니다') && reText.includes('패턴 다시'), reText.slice(0, 160));
  const rt0 = (await readState(page)).tick;
  await page.waitForTimeout(600);
  const rt1 = (await readState(page)).tick;
  check(`연습 ${c.boss} 재진입 tick 단일 속도`, rt1 - rt0 >= 5 && rt1 - rt0 <= Math.max(baseDelta * 1.5 + 4, 70), { delta: rt1 - rt0, baseDelta });
  check(`연습 ${c.boss} 재진입 후 정지 문구 없음·overlay 정상`, (await readState(page))?.overlay === 'bossTurn' && !(await bodyText(page)).includes('일시정지 — 패턴을 멈췄습니다'));
  await page.screenshot({ path: join(SHOT_DIR, `pause-boundary-${c.boss}-320x568.png`) }).catch(() => {});
  result.practice[c.boss] = out;
}

// ── B. 비연습 4보스 × 일반·불가능·무한 ─────────────────────────────────
const MODES = [ { card: '보통', key: 'normal' }, { card: '불가능', key: 'impossible' }, { card: '무한', key: 'endless' } ];
for (const boss of ['chrono', 'gearknight', 'void', 'mirror']) {
  for (const m of MODES) {
    const id = `${boss}/${m.key}`;
    const out = { id };
    await enterNonPractice(boss, m.card);
    const st0 = await readState(page);
    check(`비연습 ${id} 전투 시작 bossTurn`, st0?.overlay === 'bossTurn', st0?.overlay);
    const txt = await bodyText(page);
    check(`비연습 ${id} 수동 일시정지·패턴 다시 버튼 0`, !txt.includes('패턴 다시') && !txt.includes('일시정지'), txt.slice(0, 120));
    // 탭 숨김 자동 정지 → 가시성 회복 자동 재개 0 → 수동 재개
    await setVisibility('hidden');
    await page.waitForTimeout(220);
    const h1 = await readState(page);
    check(`비연습 ${id} 탭 숨김 자동 정지`, h1?.overlay === 'paused', h1?.overlay);
    await setVisibility('visible');
    await page.waitForTimeout(400);
    const h2 = await readState(page);
    check(`비연습 ${id} 가시성 회복만 자동 재개 0`, h2?.overlay === 'paused', h2?.overlay);
    await page.getByRole('button', { name: '계속하기' }).click();
    await page.waitForTimeout(150);
    check(`비연습 ${id} 수동 계속하기 재개`, (await readState(page))?.overlay === 'bossTurn');
    // 정상 회전 자동 정지 → 보이는 세로 복귀 자동 재개
    await page.setViewportSize({ width: 640, height: 360 });
    await page.waitForTimeout(300);
    check(`비연습 ${id} 가로 회전 자동 정지`, (await readState(page))?.overlay === 'paused');
    await page.setViewportSize({ width: 320, height: 568 });
    await page.waitForTimeout(380);
    check(`비연습 ${id} 보이는 세로 복귀 자동 재개`, (await readState(page))?.overlay === 'bossTurn', (await readState(page))?.overlay);
    // 회전 정지 + 숨김 → 세로 복귀(숨김) → 자동 재개 0 → 가시성 회복도 자동 재개 0
    await page.setViewportSize({ width: 640, height: 360 });
    await page.waitForTimeout(300);
    check(`비연습 ${id} 회전 자동 정지(2)`, (await readState(page))?.overlay === 'paused');
    await setVisibility('hidden');
    await page.waitForTimeout(120);
    await page.setViewportSize({ width: 320, height: 568 });
    await page.waitForTimeout(350);
    const r1 = await readState(page);
    check(`비연습 ${id} 회전 정지 → 숨김 중 세로 복귀 재개 0`, r1?.overlay === 'paused', r1?.overlay);
    await setVisibility('visible');
    await page.waitForTimeout(450);
    const r2 = await readState(page);
    check(`비연습 ${id} 회전+숨김 겹침 후 가시성 회복 자동 재개 0`, r2?.overlay === 'paused', r2?.overlay);
    await page.getByRole('button', { name: '계속하기' }).click();
    await page.waitForTimeout(150);
    check(`비연습 ${id} 겹침 정지 수동 재개`, (await readState(page))?.overlay === 'bossTurn');
    result.nonPractice.push(out);
  }
}

result.errors = qa.errors; result.consoleErrors = qa.consoleErrors; result.failedRequests = qa.failedRequests; result.dbRequests = qa.getDbRequests();
check('pageerror 0', qa.errors.length === 0, qa.errors.slice(0, 3));
check('console error 0', qa.consoleErrors.length === 0, qa.consoleErrors.slice(0, 3));
check('실패 요청 0', qa.failedRequests.length === 0, qa.failedRequests.slice(0, 3));
check('운영 DB 요청 0', qa.getDbRequests() === 0, qa.getDbRequests());

writeResult(join(OUT_DIR, 'pause-boundary.json'), result);
console.log(`pause-boundary: pass=${result.checks.pass} fail=${result.checks.fail}`);
if (result.checks.fail) console.log(result.checks.failures.slice(0, 40).join('\n'));
await qa.context.close(); await qa.browser.close(); qa.server.close();
process.exit(result.checks.fail ? 1 : 0);
