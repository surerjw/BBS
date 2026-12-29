/**
 * CMD-20261225-051 — P3 보이드 공간 압축 티어 표시 + P4 32조합 진입·표시·320/390/768·큰 글꼴 브라우저 QA.
 *
 * 실행:
 *   PATH=/workspace/tools/node20/bin:$PATH PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/practiceUx2Cmd051Qa.mjs
 *
 * 결과: docs/data/practice-ux-phase2-cmd051/qa.json · shots/
 */
import { build } from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  BOSS_IDS, BOSS_NAMES, PATTERNS, gotoTitle, openPractice, chooseBossAndPattern, clickTier,
  bodyText, storageSnapshot, readState, waitOverlay, launchQa, makeChecks, writeResult,
} from './practiceUx2Cmd051Lib.mjs';

const PORT = Number(process.env.QA_PORT ?? 5051);
const OUT_DIR = join('docs', 'data', 'practice-ux-phase2-cmd051');
const SHOT_DIR = join(OUT_DIR, 'shots');
mkdirSync(SHOT_DIR, { recursive: true });
mkdirSync('.tmp-test', { recursive: true });

await build({
  entryPoints: ['src/game/practiceUi.ts'], bundle: true, platform: 'node', format: 'esm',
  outfile: '.tmp-test/practiceUiForCmd051.mjs', logLevel: 'error',
});
const ui = await import(pathToFileURL(join(process.cwd(), '.tmp-test/practiceUiForCmd051.mjs')).href);

const result = {
  meta: { cmd: 'CMD-20261225-051', kind: 'practice-ux-phase2-browser-qa', at: new Date().toISOString(), port: PORT },
  combos: [], p3: {}, layouts: [], largeFont: {}, storage: {}, errors: [], consoleErrors: [], failedRequests: [], dbRequests: 0,
};
const check = makeChecks(result);
const qa = await launchQa({ port: PORT, outDir: OUT_DIR, viewport: { width: 320, height: 568 } });
const { page, baseUrl } = qa;
const blockOverlap = async () => page.evaluate(() => {
  // 조작 버튼이 아레나 캔버스를 가리지 않는지: 버튼 rect와 캔버스 rect 교차 0.
  const canvas = [...document.querySelectorAll('canvas')].find((c) => c.width === 480 && c.height === 480);
  if (!canvas) return null;
  const c = canvas.getBoundingClientRect();
  const buttons = [...document.querySelectorAll('button')].map((b) => ({ label: b.innerText.trim().slice(0, 20), r: b.getBoundingClientRect() }))
    .filter((b) => b.r.width > 0 && b.r.height > 0 && !b.label.includes('타이틀로'));
  const overlaps = buttons.filter((b) => !(b.r.right <= c.left || b.r.left >= c.right || b.r.bottom <= c.top || b.r.top >= c.bottom));
  const offscreen = buttons.filter((b) => b.r.top < -1 || b.r.bottom > window.innerHeight + 1 || b.r.left < -1 || b.r.right > window.innerWidth + 1);
  const small = buttons.filter((b) => b.r.height < 43.5);
  return {
    overlaps: overlaps.map((b) => b.label), offscreen: offscreen.map((b) => b.label), small: small.map((b) => ({ label: b.label, h: Math.round(b.r.height) })),
    scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth,
    canvas: { w: Math.round(c.width), h: Math.round(c.height) },
  };
});

await gotoTitle(page, baseUrl);
const storageBefore = await storageSnapshot(page);

// ── 1. 32조합(4보스×4패턴×기본/강화) 진입·표시 ────────────────────────────
for (const boss of BOSS_IDS) {
  for (const patternLabel of PATTERNS[boss]) {
    const option = ui.PRACTICE_PATTERNS[boss].find((o) => o.label === patternLabel);
    for (const tier of ['basic', 'enhanced']) {
      const cfg = { bossId: boss, pattern: option.value, tier };
      const expected = {
        header: ui.practiceHeaderLabel(cfg), primary: ui.practicePrimaryLabel(cfg),
        status: ui.practiceTierStatusLabel(cfg), intro: ui.practiceIntroText(cfg), note: ui.practiceTierNote(cfg),
      };
      await openPractice(page);
      await chooseBossAndPattern(page, boss, patternLabel);
      const selectText = await bodyText(page);
      check(`32 ${boss}/${patternLabel} 선택 화면 안내`, selectText.includes(expected.note), expected.note);
      check(`32 ${boss}/${patternLabel} 선택 화면 회피 안내`, selectText.includes(ui.practiceGuideText(boss, option.value)));
      await clickTier(page, tier);
      await page.getByRole('button', { name: '연습 시작' }).waitFor({ timeout: 8000 });
      const introText = await bodyText(page);
      check(`32 ${boss}/${patternLabel}/${tier} 헤더`, introText.includes(expected.header), expected.header);
      check(`32 ${boss}/${patternLabel}/${tier} 상태 바 항목`, introText.includes(expected.primary) && introText.includes(expected.status) && introText.includes('기록 미저장'), expected.status);
      check(`32 ${boss}/${patternLabel}/${tier} 인트로 문구`, introText.includes(expected.intro), expected.intro);
      check(`32 ${boss}/${patternLabel}/${tier} 연습 시작 버튼`, introText.includes('연습 시작'));
      await page.screenshot({ path: join(SHOT_DIR, `intro-${boss}-${option.value}-${tier}-320x568.png`) }).catch(() => {});
      await page.getByRole('button', { name: '연습 시작' }).click();
      await page.waitForTimeout(550);
      const st = await readState(page);
      const battleText = await bodyText(page);
      check(`32 ${boss}/${patternLabel}/${tier} 전투 진입 bossTurn`, st && st.overlay === 'bossTurn', st && st.overlay);
      check(`32 ${boss}/${patternLabel}/${tier} 전투 HUD 상태`, battleText.includes(expected.header) && battleText.includes(expected.status) && battleText.includes('기록 미저장'));
      const layout = await blockOverlap();
      if (layout) {
        check(`32 ${boss}/${patternLabel}/${tier} 넘침 0`, layout.scrollWidth <= layout.innerWidth + 1, layout);
        check(`32 ${boss}/${patternLabel}/${tier} 버튼 가림 0`, layout.overlaps.length === 0, layout.overlaps);
        check(`32 ${boss}/${patternLabel}/${tier} 버튼 화면 안`, layout.offscreen.length === 0, layout.offscreen);
        check(`32 ${boss}/${patternLabel}/${tier} 버튼 44px+`, layout.small.length === 0, layout.small);
      }
      if (['chrono', 'gearknight', 'void'].includes(boss)) {
        check(`32 ${boss}/${patternLabel}/${tier} 연습 제어 버튼 존재`, await page.getByRole('button', { name: '패턴 다시' }).isVisible() && await page.getByRole('button', { name: '일시정지' }).isVisible());
      }
      result.combos.push({ boss, pattern: option.value, tier, header: expected.header, status: expected.status, ok: true });
      // 타이틀로(연습은 즉시)
      await page.locator('button').filter({ hasText: /^타이틀로$/ }).first().click();
      await page.waitForTimeout(120);
    }
  }
}

// ── 2. P3 보이드 공간 압축 — 다섯 상태 표시 ───────────────────────────────
{
  const cfgEnhanced = { bossId: 'void', pattern: 'compress', tier: 'enhanced' };
  const cfgBasic = { bossId: 'void', pattern: 'compress', tier: 'basic' };
  await openPractice(page);
  await chooseBossAndPattern(page, 'void', '공간 압축');
  // ① 선택 화면 + ② 시작 버튼 주변 안내
  const selectText = await bodyText(page);
  const p3 = {
    selection: {
      text: selectText.slice(0, 700),
      hasPattern: selectText.includes('공간 압축'),
      noteSaysNoDiff: selectText.includes('차이가 없습니다'),
      noteMatches: selectText.includes(ui.practiceTierNote(cfgBasic)),
      guide: selectText.includes(ui.practiceGuideText('void', 'compress')),
    },
  };
  check('P3① 선택 화면 공간 압축 선택 표시', p3.selection.hasPattern && p3.selection.guide);
  check('P3① 선택 화면에 강화형 차이 주장 없음', !selectText.includes('강화형은') && !selectText.includes('강화형으로 어려움'), selectText.slice(0, 400));
  check('P3② 시작 버튼 주변 안내 = 차이 없음', p3.selection.noteSaysNoDiff && p3.selection.noteMatches, p3.selection.noteMatches);
  await page.screenshot({ path: join(SHOT_DIR, 'p3-void-compress-selection-320x568.png') }).catch(() => {});
  // ③ 연습 인트로 (강화형)
  await clickTier(page, 'enhanced');
  await page.getByRole('button', { name: '연습 시작' }).waitFor({ timeout: 6000 });
  const introText = await bodyText(page);
  p3.intro = { text: introText.slice(0, 600), ok: introText.includes(ui.practiceIntroText(cfgEnhanced)) };
  check('P3③ 연습 인트로 차이 없음 문구', p3.intro.ok && introText.includes('기본형과 강화형의 차이가 없습니다'), ui.practiceIntroText(cfgEnhanced));
  // ④ 전투 HUD
  await page.getByRole('button', { name: '연습 시작' }).click();
  await page.waitForTimeout(450);
  const hudText = await bodyText(page);
  p3.hud = { status: ui.practiceTierStatusLabel(cfgEnhanced), text: hudText.slice(0, 600), ok: hudText.includes('강화형 미적용(기본형과 동일)') };
  check('P3④ 전투 HUD 미적용 표시', p3.hud.ok && hudText.includes('연습 · 공간 압축'), ui.practiceTierStatusLabel(cfgEnhanced));
  // ⑤ 재도전 후 상태: 패턴 다시(연습 중) → 패턴 다시 직후 HUD, 패배 → 같은 패턴 다시 직후 HUD
  await page.getByRole('button', { name: '패턴 다시' }).click();
  await page.waitForTimeout(400);
  const afterAgainText = await bodyText(page);
  check('P3⑤ 패턴 다시 후 HUD 상태 유지', afterAgainText.includes('강화형 미적용(기본형과 동일)') && afterAgainText.includes('연습 · 공간 압축'));
  // 빠른 패배: HP 1 후 압축 벽에 밀려 밖으로 나가게 둔다(자연 판정) — 오래 걸리면 위협 주입
  await page.evaluate(() => window.__qaForceDefeat());
  const defeated = await waitOverlay(page, 'defeat', 9000);
  check('P3⑤ 공간 압축 패배 도달', Boolean(defeated), defeated);
  if (defeated) {
    await page.screenshot({ path: join(SHOT_DIR, 'p3-void-compress-defeat-320x568.png') }).catch(() => {});
    await page.getByRole('button', { name: '같은 패턴 다시' }).click();
    await page.waitForTimeout(400);
    const redeText = await bodyText(page);
    p3.afterRedeploy = { text: redeText.slice(0, 600), ok: redeText.includes('강화형 미적용(기본형과 동일)') && redeText.includes('연습 · 공간 압축') };
    check('P3⑤ 같은 패턴 다시 후 HUD 상태 유지', p3.afterRedeploy.ok, redeText.slice(0, 300));
    check('P3⑤ 같은 패턴 다시 후 인트로 없음', !redeText.includes('연습 시작'));
    await page.locator('button').filter({ hasText: /^타이틀로$/ }).first().click();
    await page.waitForTimeout(120);
  }
  result.p3 = p3;
  check('P3 강화형 상태 계약(단일 출처)', ui.practiceTierApplies(cfgEnhanced) === false && ui.practiceTierStatusLabel(cfgEnhanced) === '강화형 미적용(기본형과 동일)');
}

// ── 3. 390×844·768×1024 대표 레이아웃 + 큰 글꼴 20px ─────────────────────
for (const vp of [{ key: '390x844', width: 390, height: 844 }, { key: '768x1024', width: 768, height: 1024 }]) {
  await page.setViewportSize({ width: vp.width, height: vp.height });
  await gotoTitle(page, baseUrl);
  for (const boss of ['chrono', 'gearknight', 'void', 'mirror']) {
    await openPractice(page);
    await chooseBossAndPattern(page, boss, PATTERNS[boss][0]);
    await clickTier(page, 'basic');
    await page.getByRole('button', { name: '연습 시작' }).waitFor({ timeout: 6000 });
    await page.getByRole('button', { name: '연습 시작' }).click();
    await page.waitForTimeout(450);
    const layout = await blockOverlap();
    check(`레이아웃 ${vp.key} ${boss} 넘침 0`, layout && layout.scrollWidth <= layout.innerWidth + 1, layout);
    check(`레이아웃 ${vp.key} ${boss} 버튼 가림 0`, layout && layout.overlaps.length === 0, layout && layout.overlaps);
    check(`레이아웃 ${vp.key} ${boss} 버튼 화면 안`, layout && layout.offscreen.length === 0, layout && layout.offscreen);
    result.layouts.push({ vp: vp.key, boss, layout });
    if (boss === 'gearknight') await page.screenshot({ path: join(SHOT_DIR, `controls-gearknight-${vp.key}.png`) }).catch(() => {});
    await page.locator('button').filter({ hasText: /^타이틀로$/ }).first().click();
    await page.waitForTimeout(100);
  }
}

// 큰 글꼴 20px: 연습 선택 화면 + 전투 조작 + 결과 화면
{
  await page.setViewportSize({ width: 390, height: 844 });
  await gotoTitle(page, baseUrl);
  await page.evaluate(() => { document.documentElement.style.fontSize = '20px'; });
  await openPractice(page);
  await chooseBossAndPattern(page, 'void', '공간 압축');
  const selOverflow = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  await page.screenshot({ path: join(SHOT_DIR, 'largefont-selection-390x844.png') }).catch(() => {});
  check('큰 글꼴 20px 선택 화면 가로 넘침 0', selOverflow.sw <= selOverflow.iw + 1, selOverflow);
  await clickTier(page, 'enhanced');
  await page.getByRole('button', { name: '연습 시작' }).waitFor({ timeout: 6000 });
  await page.getByRole('button', { name: '연습 시작' }).click();
  await page.waitForTimeout(450);
  const lf = await blockOverlap();
  check('큰 글꼴 20px 전투 가로 넘침 0', lf && lf.scrollWidth <= lf.innerWidth + 1, lf);
  check('큰 글꼴 20px 전투 버튼 가림 0', lf && lf.overlaps.length === 0, lf && lf.overlaps);
  check('큰 글꼴 20px 전투 버튼 화면 안', lf && lf.offscreen.length === 0, lf && lf.offscreen);
  await page.screenshot({ path: join(SHOT_DIR, 'largefont-battle-void-390x844.png') }).catch(() => {});
  await page.getByRole('button', { name: '패턴 다시' }).click();
  await page.waitForTimeout(200);
  const lfAfter = await blockOverlap();
  check('큰 글꼴 20px 패턴 다시 후 버튼 화면 안', lfAfter && lfAfter.offscreen.length === 0 && lfAfter.overlaps.length === 0, lfAfter);
  await page.getByRole('button', { name: '일시정지' }).click();
  await page.waitForTimeout(200);
  check('큰 글꼴 20px 일시정지 동작', (await readState(page))?.overlay === 'paused');
  await page.getByRole('button', { name: '계속하기' }).click();
  await page.waitForTimeout(200);
  await page.evaluate(() => window.__qaForceDefeat());
  const lfDef = await waitOverlay(page, 'defeat', 9000);
  const defButtons = { 같은: await page.getByRole('button', { name: '같은 패턴 다시' }).isVisible().catch(() => false), 선택: await page.getByRole('button', { name: '패턴 선택으로' }).isVisible().catch(() => false), 타이틀: await page.locator('button').filter({ hasText: /^타이틀로$/ }).last().isVisible().catch(() => false) };
  const defLayout = await blockOverlap();
  check('큰 글꼴 20px 결과 3버튼 노출', Boolean(lfDef) && defButtons.같은 && defButtons.선택 && defButtons.타이틀, defButtons);
  check('큰 글꼴 20px 결과 화면 넘침 0·버튼 화면 안', defLayout && defLayout.scrollWidth <= defLayout.innerWidth + 1 && defLayout.offscreen.length === 0, defLayout);
  await page.screenshot({ path: join(SHOT_DIR, 'largefont-defeat-void-390x844.png') }).catch(() => {});
  result.largeFont = { selOverflow, lf, lfAfter, defButtons, defLayout };
}

result.storage.before = storageBefore;
result.storage.after = await storageSnapshot(page);
result.storage.unchanged = JSON.stringify(storageBefore) === JSON.stringify(result.storage.after);
check('저장(localStorage) 세션 전후 불변', result.storage.unchanged, { before: Object.keys(storageBefore), after: Object.keys(result.storage.after) });
result.errors = qa.errors; result.consoleErrors = qa.consoleErrors; result.failedRequests = qa.failedRequests; result.dbRequests = qa.getDbRequests();
check('pageerror 0', qa.errors.length === 0, qa.errors.slice(0, 3));
check('console error 0', qa.consoleErrors.length === 0, qa.consoleErrors.slice(0, 3));
check('실패 요청 0', qa.failedRequests.length === 0, qa.failedRequests.slice(0, 3));
check('운영 DB 요청 0', qa.getDbRequests() === 0, qa.getDbRequests());

writeResult(join(OUT_DIR, 'qa.json'), result);
console.log(`qa: pass=${result.checks.pass} fail=${result.checks.fail}`);
if (result.checks.fail) console.log(result.checks.failures.slice(0, 20).join('\n'));
await qa.context.close();
await qa.browser.close();
qa.server.close();
process.exit(result.checks.fail ? 1 : 0);
