/**
 * CMD-20261225-051 — PC-03 반복 연습(패턴 다시)·일시정지/재개·탭 숨김/회전 겹침·20회 연속 재시작 브라우저 QA.
 * 대상: 크로노(BossBattle) · 기어 나이트(GearKnightBattle) · 보이드(VoidBattle). 미러는 기존 조작 유지(비확대 확인만).
 *
 * 실행:
 *   PATH=/workspace/tools/node20/bin:$PATH PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/practiceUx2Cmd051Controls.mjs
 *
 * 결과: docs/data/practice-ux-phase2-cmd051/controls.json · shots/
 */
import { join } from 'node:path';
import {
  gotoTitle, openPractice, chooseBossAndPattern, clickTier, bodyText, readState, waitOverlay,
  launchQa, makeChecks, writeResult,
} from './practiceUx2Cmd051Lib.mjs';

const PORT = Number(process.env.QA_PORT ?? 5052);
const OUT_DIR = join('docs', 'data', 'practice-ux-phase2-cmd051');
const SHOT_DIR = join(OUT_DIR, 'shots');
const result = { meta: { cmd: 'CMD-20261225-051', kind: 'pc03-controls-browser-qa', at: new Date().toISOString() }, bosses: {}, mirror: {}, errors: [], consoleErrors: [], failedRequests: [], dbRequests: 0 };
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
  await openPractice(page);
  await chooseBossAndPattern(page, boss, patternLabel);
  await clickTier(page, tier);
  await page.getByRole('button', { name: '연습 시작' }).waitFor({ timeout: 8000 });
  await page.getByRole('button', { name: '연습 시작' }).click();
  await page.waitForTimeout(250);
}
async function exitToTitle() {
  await page.locator('button').filter({ hasText: /^타이틀로$/ }).first().click();
  await page.waitForTimeout(140);
}
async function waitForActivity(boss, timeout = 4000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const s = await readState(page);
    if (s && ((s.bullets ?? 0) > 0 || (s.thrown ?? 0) > 0 || (s.collapsePhase && s.collapsePhase !== 'idle') || (s.compressPhase && s.compressPhase !== 'idle'))) return s;
    await page.waitForTimeout(70);
  }
  return readState(page);
}

await gotoTitle(page, baseUrl);

const CASES = [
  { boss: 'chrono', pattern: '시곗바늘', view: (s) => ({ tick: s.tick, at: s.attackTimer, pt: s.patternTick, bullets: s.bullets, bx: s.bulletX, blades: s.blades }) },
  { boss: 'gearknight', pattern: '기어 던지기', view: (s) => ({ tick: s.tick, at: s.attackTimer, pt: s.patternTick, st: s.segmentTick, thrown: s.thrown, rotors: s.rotors, slashes: s.slashes }) },
  { boss: 'void', pattern: '공간 압축', view: (s) => ({ tick: s.tick, at: s.attackTimer, bullets: s.bullets, phase: s.compressPhase, ct: s.compressT, halfW: s.halfW }) },
];

for (const c of CASES) {
  const out = { steps: {} };
  await enterPractice(c.boss, c.pattern, 'basic');
  // 1) 활동 대기를 하고 기준 tick 속도 측정
  await waitForActivity(c.boss);
  const baseTick0 = (await readState(page)).tick;
  await page.waitForTimeout(500);
  const baseTick1 = (await readState(page)).tick;
  const baselineTickDelta = baseTick1 - baseTick0;
  out.baselineTickDelta = baselineTickDelta;
  check(`${c.boss} 기준 tick 진행(0.5s)`, baselineTickDelta >= 5 && baselineTickDelta <= 80, baselineTickDelta);

  // 2) 수동 일시정지 — 공격 tick·타이머·탄환/구조 정지, 입력 초기화
  await waitForActivity(c.boss, 3000);
  await page.getByRole('button', { name: '일시정지' }).click();
  await page.waitForTimeout(80);
  const p1 = await readState(page);
  check(`${c.boss} 수동 일시정지 overlay=paused`, p1?.overlay === 'paused', p1?.overlay);
  check(`${c.boss} 일시정지 시 입력 초기화`, p1?.keys === 0 && p1?.jx === 0 && p1?.jy === 0, { keys: p1?.keys, jx: p1?.jx, jy: p1?.jy });
  const v1 = c.view(p1);
  await page.waitForTimeout(800);
  const p2 = await readState(page);
  const v2 = c.view(p2);
  check(`${c.boss} 일시정지 0.8s 동안 공격 상태 완전 정지`, JSON.stringify({ ...v1, tick: 0 }) === JSON.stringify({ ...v2, tick: 0 }), { v1, v2 });
  check(`${c.boss} 일시정지 중 overlay 유지`, p2?.overlay === 'paused', p2?.overlay);
  const pauseText = await bodyText(page);
  check(`${c.boss} 일시정지 안내 문구`, pauseText.includes('일시정지') && pauseText.includes('계속하기'), pauseText.slice(0, 160));
  if (c.boss === 'void') await page.screenshot({ path: join(SHOT_DIR, 'controls-paused-void-320x568.png') }).catch(() => {});

  // 3) 재개 — 공격 재개·무적 90f
  await page.getByRole('button', { name: '계속하기' }).click();
  await page.waitForTimeout(120);
  const r1 = await readState(page);
  check(`${c.boss} 재개 후 bossTurn`, r1?.overlay === 'bossTurn', r1?.overlay);
  check(`${c.boss} 재개 무적 부여`, r1?.invuln >= 80, r1?.invuln);
  await page.waitForTimeout(500);
  const r2 = await readState(page);
  check(`${c.boss} 재개 후 공격 진행 재개`, r2.tick > r1.tick && JSON.stringify(c.view(r1)) !== JSON.stringify(c.view(r2)));

  // 4) 수동 일시정지 + 탭 숨김→가시성 회복: 자동 재개 금지
  await page.getByRole('button', { name: '일시정지' }).click();
  await page.waitForTimeout(60);
  const mp1 = await readState(page);
  await setVisibility('hidden');
  await page.waitForTimeout(250);
  await setVisibility('visible');
  await page.waitForTimeout(500);
  const mp2 = await readState(page);
  check(`${c.boss} 수동 일시정지 중 가시성 회복 자동 재개 0`, mp2?.overlay === 'paused' && JSON.stringify({ ...c.view(mp1), tick: 0 }) === JSON.stringify({ ...c.view(mp2), tick: 0 }), { overlay: mp2?.overlay });
  await page.getByRole('button', { name: '계속하기' }).click();
  await page.waitForTimeout(120);
  check(`${c.boss} 수동 일시정지 후 버튼 재개 동작`, (await readState(page))?.overlay === 'bossTurn');

  // 5) 탭 숨김 자동 일시정지 → 가시성 회복만으로 자동 재개 0
  await setVisibility('hidden');
  await page.waitForTimeout(200);
  const h1 = await readState(page);
  check(`${c.boss} 탭 숨김 자동 일시정지`, h1?.overlay === 'paused', h1?.overlay);
  await setVisibility('visible');
  await page.waitForTimeout(400);
  check(`${c.boss} 탭 복귀만으로 자동 재개 0`, (await readState(page))?.overlay === 'paused');
  await page.getByRole('button', { name: '계속하기' }).click();
  await page.waitForTimeout(120);

  // 6) 가로 회전 자동 일시정지 → 세로 복귀 시 자동 재개(보이는 상태)
  await page.setViewportSize({ width: 640, height: 360 });
  await page.waitForTimeout(300);
  const rot1 = await readState(page);
  check(`${c.boss} 가로 회전 자동 일시정지`, rot1?.overlay === 'paused', rot1?.overlay);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.waitForTimeout(350);
  const rot2 = await readState(page);
  check(`${c.boss} 세로 복귀 자동 재개(보임)`, rot2?.overlay === 'bossTurn', rot2?.overlay);

  // 7) 회전 자동 일시정지 + 탭 숨김 겹침 → 숨김 중 세로 복귀: 자동 재개 금지, 가시성 회복에도 자동 재개 금지
  await page.setViewportSize({ width: 640, height: 360 });
  await page.waitForTimeout(300);
  check(`${c.boss} 회전 자동 일시정지(2)`, (await readState(page))?.overlay === 'paused');
  await setVisibility('hidden');
  await page.waitForTimeout(120);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.waitForTimeout(350);
  const hidRot1 = await readState(page);
  check(`${c.boss} 숨김 중 세로 복귀 자동 재개 0`, hidRot1?.overlay === 'paused', hidRot1?.overlay);
  await setVisibility('visible');
  await page.waitForTimeout(450);
  const hidRot2 = await readState(page);
  check(`${c.boss} 숨김+회전 겹침 후 가시성 회복 자동 재개 0`, hidRot2?.overlay === 'paused', hidRot2?.overlay);
  await page.getByRole('button', { name: '계속하기' }).click();
  await page.waitForTimeout(150);
  check(`${c.boss} 겹침 일시정지 수동 재개`, (await readState(page))?.overlay === 'bossTurn');

  // 8) 패턴 다시 — 피해 후 HP 복구·이전 공격 잔존 0·인트로 생략·rAF 유지
  await waitForActivity(c.boss, 3000);
  await page.waitForTimeout(700);
  await page.evaluate(() => window.__qaHitOnce());
  await page.waitForTimeout(220);
  const dmg = await readState(page);
  const maxHp = c.boss === 'void' ? 5 : 5;
  check(`${c.boss} 피해 발생(HP 감소)`, dmg.hp < maxHp && dmg.playerHp < maxHp, { hp: dmg.hp, playerHp: dmg.playerHp });
  const heartsBefore = await page.locator('span.text-rose-500', { hasText: '♥' }).count();
  const tickBeforeRestart = dmg.tick;
  const beforeRestart = c.view(dmg);
  await page.getByRole('button', { name: '패턴 다시' }).click();
  await page.waitForTimeout(70);
  const afterAgain = await readState(page);
  const afterText = await bodyText(page);
  check(`${c.boss} 패턴 다시 즉시 bossTurn(인트로 생략)`, afterAgain?.overlay === 'bossTurn' && !afterText.includes('연습 시작'), { overlay: afterAgain?.overlay, intro: afterText.includes('연습 시작') });
  check(`${c.boss} 패턴 다시 HP 전체 복구`, afterAgain.hp === maxHp && afterAgain.playerHp === maxHp, { hp: afterAgain.hp, playerHp: afterAgain.playerHp });
  check(`${c.boss} 패턴 다시 하트 표시 복구`, (await page.locator('span.text-rose-500', { hasText: '♥' }).count()) === maxHp);
  check(`${c.boss} 패턴 다시 tick 초기화(새 루프 아님·같은 루프 재시작)`, afterAgain.tick < 20, afterAgain.tick);
  check(`${c.boss} 패턴 다시 무적 0`, afterAgain.invuln === 0, afterAgain.invuln);
  const afterView = c.view(afterAgain);
  if (c.boss === 'chrono') {
    check('chrono 패턴 다시 이전 탄환 잔존 0(첫 웨이브만·화면 가장자리)', afterAgain.bullets <= 6 && (afterAgain.bulletX ?? []).every((x) => x <= 30 || x >= 450), { bullets: afterAgain.bullets, bx: afterAgain.bulletX, before: beforeRestart.bullets });
    check('chrono 패턴 다시 예고선 잔존 0', afterAgain.blades === 0, afterAgain.blades);
  } else if (c.boss === 'gearknight') {
    check('gearknight 패턴 다시 구조 초기화(첫 웨이브만)', afterAgain.thrown <= 3 && afterAgain.slashes === 0 && afterAgain.rotors === 0, { thrown: afterAgain.thrown, slashes: afterAgain.slashes, rotors: afterAgain.rotors, before: beforeRestart.thrown });
    check('gearknight 패턴 다시 segmentTick/patternTick 초기화', afterAgain.segmentTick < 20 && afterAgain.patternTick < 20, { st: afterAgain.segmentTick, pt: afterAgain.patternTick });
  } else {
    check('void 패턴 다시 엔진 초기화(압축 첫 예고·탄환 0)', afterAgain.bullets === 0 && afterAgain.compressT < 20 && afterAgain.patterns === 'compress', { bullets: afterAgain.bullets, ct: afterAgain.compressT, phase: afterAgain.compressPhase });
  }
  check(`${c.boss} 패턴 다시 공격 타이머 초기화`, afterView.at !== beforeRestart.at || afterAgain.attackTimer === null, { before: beforeRestart.at, after: afterView.at });
  void tickBeforeRestart;

  // 9) 20회 연속 재시작(다중 클릭 포함) — 중복 루프·오디오 루프 0
  const audioBefore = await page.evaluate(() => ({ ...window.__qa }));
  for (let i = 0; i < 20; i += 1) {
    await page.getByRole('button', { name: '패턴 다시' }).click({ delay: 0 });
    if (i % 4 === 3) await page.waitForTimeout(30);
  }
  await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === '패턴 다시'); b.click(); b.click(); });
  await page.waitForTimeout(120);
  const after20 = await readState(page);
  check(`${c.boss} 20회 연속 재시작 후 bossTurn`, after20?.overlay === 'bossTurn', after20?.overlay);
  check(`${c.boss} 20회 연속 재시작 후 HP 최대`, after20.hp === maxHp && after20.playerHp === maxHp);
  await page.waitForTimeout(250);
  const t0 = (await readState(page)).tick;
  await page.waitForTimeout(500);
  const t1 = (await readState(page)).tick;
  const afterDelta = t1 - t0;
  check(`${c.boss} 20회 재시작 후 tick 속도 정상(중복 루프 0)`, afterDelta > 5 && afterDelta <= Math.max(baselineTickDelta * 1.5 + 4, 55), { baselineTickDelta, afterDelta });
  check(`${c.boss} 20회 재시작 후 캔버스 1개`, (await page.locator('canvas').count()) === 1);
  const audioAfter = await page.evaluate(() => ({ ...window.__qa }));
  check(`${c.boss} 재시작 중 AudioContext 추가 생성 0`, audioAfter.audioCtx === audioBefore.audioCtx, { before: audioBefore.audioCtx, after: audioAfter.audioCtx });
  check(`${c.boss} 재시작 중 BGM 루프 소스 추가 0`, audioAfter.longAudioStarts === audioBefore.longAudioStarts, { before: audioBefore.longAudioStarts, after: audioAfter.longAudioStarts });
  check(`${c.boss} 재시작 후 기록·업적 저장 0`, JSON.stringify(await page.evaluate(() => ({ best: localStorage.getItem('clocktower.records.best.v1'), ach: localStorage.getItem('clocktower.achievements.v1') }))).includes('seed-best-1'));
  await page.screenshot({ path: join(SHOT_DIR, `controls-after20-${c.boss}-320x568.png`) }).catch(() => {});

  out.steps = { baselineTickDelta, afterDelta, hpAfter20: after20.hp, p1Overlay: p1.overlay, rot1Overlay: rot1.overlay, rot2Overlay: rot2.overlay, hidRot1: hidRot1?.overlay, hidRot2: hidRot2?.overlay };
  result.bosses[c.boss] = out;
  await exitToTitle();
}

// ── 미러: 기존 조작(+1f 포함) 유지·변경 최소 확인 ─────────────────────────
{
  await enterPractice('mirror', '되감긴 시계', 'basic');
  await page.waitForTimeout(600);
  const mirrorUi = await bodyText(page);
  for (const token of ['패턴 다시', '일시정지', '+1f']) {
    check(`mirror 기존 연습 조작 '${token}' 유지`, mirrorUi.includes(token));
  }
  const st1 = await readState(page);
  await page.getByRole('button', { name: '일시정지' }).click();
  await page.waitForTimeout(60);
  const st2 = await readState(page);
  check('mirror 일시정지 동작', st2?.overlay === 'paused', st2?.overlay);
  const clock1 = st2.clock;
  await page.waitForTimeout(400);
  const st3 = await readState(page);
  check('mirror 일시정지 중 clock 정지', st3.clock === clock1, { c1: clock1, c3: st3.clock });
  await page.locator('div.absolute.inset-0').getByRole('button', { name: '+1f' }).click();
  await page.waitForTimeout(120);
  const st4 = await readState(page);
  check('mirror +1f 프레임 진행 유지', st4.clock === clock1 + 1, { c1: clock1, c4: st4.clock });
  await page.locator('div.absolute.inset-0').getByRole('button', { name: '계속하기' }).click();
  await page.waitForTimeout(150);
  check('mirror 재개 동작', (await readState(page))?.overlay === 'bossTurn', (await readState(page))?.overlay);
  result.mirror = { st1Overlay: st1.overlay, st2Overlay: st2.overlay, clock1, st4clock: st4.clock };
  await exitToTitle();
}

result.errors = qa.errors; result.consoleErrors = qa.consoleErrors; result.failedRequests = qa.failedRequests; result.dbRequests = qa.getDbRequests();
check('pageerror 0', qa.errors.length === 0, qa.errors.slice(0, 3));
check('console error 0', qa.consoleErrors.length === 0, qa.consoleErrors.slice(0, 3));
check('실패 요청 0', qa.failedRequests.length === 0, qa.failedRequests.slice(0, 3));
check('운영 DB 요청 0', qa.getDbRequests() === 0, qa.getDbRequests());

writeResult(join(OUT_DIR, 'controls.json'), result);
console.log(`controls: pass=${result.checks.pass} fail=${result.checks.fail}`);
if (result.checks.fail) console.log(result.checks.failures.slice(0, 25).join('\n'));
await qa.context.close(); await qa.browser.close(); qa.server.close();
process.exit(result.checks.fail ? 1 : 0);
