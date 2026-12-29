/**
 * CMD-20261225-051 — PC-04 패배 후 연습 동선(같은 패턴 다시·패턴 선택으로·타이틀로) + 일반/불가능/무한 결과 화면 불변 QA.
 *
 * 실행:
 *   PATH=/workspace/tools/node20/bin:$PATH PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/practiceUx2Cmd051Defeat.mjs
 *
 * 결과: docs/data/practice-ux-phase2-cmd051/defeat.json · shots/
 */
import { build } from 'esbuild';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  BOSS_NAMES, PATTERNS, gotoTitle, openPractice, chooseBossAndPattern, clickTier, bodyText, readState,
  waitOverlay, forceDefeatAndWait, launchQa, makeChecks, writeResult, escapeRe,
} from './practiceUx2Cmd051Lib.mjs';

const PORT = Number(process.env.QA_PORT ?? 5053);
const OUT_DIR = join('docs', 'data', 'practice-ux-phase2-cmd051');
const SHOT_DIR = join(OUT_DIR, 'shots');
mkdirSync(SHOT_DIR, { recursive: true });
mkdirSync('.tmp-test', { recursive: true });
await build({
  entryPoints: ['src/game/practiceUi.ts'], bundle: true, platform: 'node', format: 'esm',
  outfile: '.tmp-test/practiceUiForDefeat.mjs', logLevel: 'error',
});
const ui = await import(pathToFileURL(join(process.cwd(), '.tmp-test/practiceUiForDefeat.mjs')).href);

const result = { meta: { cmd: 'CMD-20261225-051', kind: 'pc04-defeat-flow-browser-qa', at: new Date().toISOString() }, bosses: {}, nonPractice: [], errors: [], consoleErrors: [], failedRequests: [], dbRequests: 0 };
const check = makeChecks(result);
const qa = await launchQa({ port: PORT, outDir: OUT_DIR, viewport: { width: 320, height: 568 } });
const { page, baseUrl } = qa;

async function enterPractice(boss, patternLabel, tier) {
  await openPractice(page);
  await chooseBossAndPattern(page, boss, patternLabel);
  await clickTier(page, tier);
  await page.getByRole('button', { name: '연습 시작' }).waitFor({ timeout: 8000 });
  await page.getByRole('button', { name: '연습 시작' }).click();
  await page.waitForTimeout(280);
}
async function defeatLayout() {
  return page.evaluate(() => {
    const overlay = [...document.querySelectorAll('div')].find((d) => d.className.includes && d.className.includes('absolute inset-0 z-10') && d.innerText.includes('패배...'));
    if (!overlay) return null;
    const buttons = [...overlay.querySelectorAll('button')].map((b) => ({ label: b.innerText.trim(), r: b.getBoundingClientRect() }));
    const offscreen = buttons.filter((b) => b.r.top < -1 || b.r.bottom > window.innerHeight + 1 || b.r.left < -1 || b.r.right > window.innerWidth + 1);
    const small = buttons.filter((b) => b.r.height < 43.5);
    const overlaps = [];
    for (let i = 0; i < buttons.length; i += 1) for (let j = i + 1; j < buttons.length; j += 1) {
      const a = buttons[i].r; const b = buttons[j].r;
      if (!(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom)) overlaps.push([buttons[i].label, buttons[j].label]);
    }
    return { labels: buttons.map((b) => b.label), offscreen: offscreen.map((b) => b.label), small: small.map((b) => b.label), overlaps, scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth };
  });
}
async function practiceSelectState() {
  return page.evaluate(() => {
    const pressedBoss = [...document.querySelectorAll('[aria-label="연습할 보스 선택"] button')].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.innerText.trim());
    const pressedPattern = [...document.querySelectorAll('[aria-label="연습할 패턴 선택"] button')].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.innerText.trim());
    const startBar = document.querySelector('[data-practice-start-bar]')?.innerText ?? '';
    const tierButtons = [...document.querySelectorAll('[data-practice-start-bar] button')].map((b) => ({ text: b.innerText.replace(/\s+/g, ' ').trim(), recent: b.innerText.includes('최근 선택') }));
    return {
      hasPracticeSelect: Boolean(document.querySelector('[aria-label="연습할 패턴 선택"]')),
      hasMainTitle: /보스전 도전/.test(document.body.innerText),
      pressedBoss, pressedPattern, startBar, tierButtons,
      mirrorDetails: document.querySelector('details summary')?.innerText ?? '',
    };
  });
}

await gotoTitle(page, baseUrl);

const CASES = [
  { boss: 'chrono', pattern: '검격 레이저', tier: 'enhanced' },
  { boss: 'gearknight', pattern: '기어 던지기', tier: 'enhanced' },
  { boss: 'void', pattern: '공간 압축', tier: 'enhanced' },
  { boss: 'mirror', pattern: '되감긴 시계', tier: 'basic' },
];

for (const c of CASES) {
  const option = ui.PRACTICE_PATTERNS[c.boss].find((o) => o.label === c.pattern);
  const cfg = { bossId: c.boss, pattern: option.value, tier: c.tier };
  const expected = { header: ui.practiceHeaderLabel(cfg), status: ui.practiceTierStatusLabel(cfg), intro: ui.practiceIntroText(cfg), note: ui.practiceTierNote(cfg) };
  const out = { pattern: option.value, tier: c.tier, expected };
  await enterPractice(c.boss, c.pattern, c.tier);
  const preFooter = await bodyText(page);
  check(`PC-04 ${c.boss} 연습 전투 상태 표시`, preFooter.includes(expected.header) && preFooter.includes(expected.status));

  // 1차 패배
  const d1 = await forceDefeatAndWait(page, c.boss === 'mirror' ? 9000 : 6000);
  check(`PC-04 ${c.boss} 패배 오버레이 도달`, Boolean(d1.st), d1);
  const t1 = await bodyText(page);
  const l1 = await defeatLayout();
  out.defeatText = t1.slice(0, 500);
  out.defeatLayout = l1;
  check(`PC-04 ${c.boss} 패배 3버튼`, Boolean(l1) && ['같은 패턴 다시', '패턴 선택으로', '타이틀로'].every((x) => l1.labels.includes(x)), l1?.labels);
  check(`PC-04 ${c.boss} 패배 화면 버튼에 다시 도전 없음`, Boolean(l1) && !l1.labels.includes('다시 도전'), l1?.labels);
  check(`PC-04 ${c.boss} 패배 화면 연습 모드·기록 미저장 문구`, t1.includes('연습 모드 · 기록 미저장'));
  check(`PC-04 ${c.boss} 패배 3버튼 320px 넘침 0·화면 안·44px+`, Boolean(l1) && l1.scrollWidth <= l1.innerWidth + 1 && l1.offscreen.length === 0 && l1.small.length === 0 && l1.overlaps.length === 0, l1);
  await page.screenshot({ path: join(SHOT_DIR, `defeat-${c.boss}-320x568.png`) }).catch(() => {});

  // 같은 패턴 다시 → 인트로 없이 즉시 같은 연습
  await page.getByRole('button', { name: '같은 패턴 다시' }).click();
  await page.waitForTimeout(100);
  const againState = await readState(page);
  const againText = await bodyText(page);
  check(`PC-04 ${c.boss} 같은 패턴 다시 즉시 bossTurn`, againState?.overlay === 'bossTurn', againState?.overlay);
  check(`PC-04 ${c.boss} 같은 패턴 다시 인트로 없음`, !againText.includes('연습 시작'), againText.slice(0, 160));
  check(`PC-04 ${c.boss} 같은 패턴 다시 보스·패턴·티어 유지`, againText.includes(expected.header) && againText.includes(expected.status) && againText.includes(option.label), { header: expected.header, status: expected.status });
  check(`PC-04 ${c.boss} 같은 패턴 다시 HP 최대`, againState?.hp === 5 && againState?.playerHp === 5, { hp: againState?.hp });

  // 2차 패배 → 패턴 선택으로
  const d2 = await forceDefeatAndWait(page, c.boss === 'mirror' ? 9000 : 6000);
  check(`PC-04 ${c.boss} 2차 패배 도달`, Boolean(d2.st), d2);
  await page.getByRole('button', { name: '패턴 선택으로' }).click();
  await page.waitForTimeout(250);
  const sel = await practiceSelectState();
  out.selectState = sel;
  check(`PC-04 ${c.boss} 패턴 선택으로 → 연습 선택 화면`, sel.hasPracticeSelect && !sel.hasMainTitle, { hasPracticeSelect: sel.hasPracticeSelect, hasMainTitle: sel.hasMainTitle });
  check(`PC-04 ${c.boss} 패턴 선택으로 보스 유지`, sel.pressedBoss.length === 1 && sel.pressedBoss[0] === BOSS_NAMES[c.boss], sel.pressedBoss);
  check(`PC-04 ${c.boss} 패턴 선택으로 패턴 유지`, sel.pressedPattern.length === 1 && sel.pressedPattern[0].includes(option.label), sel.pressedPattern);
  check(`PC-04 ${c.boss} 패턴 선택으로 시작 안내 유지`, sel.startBar.includes(`${BOSS_NAMES[c.boss]} · ${ui.practicePrimaryLabel(cfg)}`) && sel.startBar.includes(expected.note), sel.startBar);
  const tierWord = c.tier === 'enhanced' ? '강화형' : '기본형';
  check(`PC-04 ${c.boss} 패턴 선택으로 티어 표시 유지(최근 선택)`, sel.tierButtons.some((b) => b.text.startsWith(tierWord) && b.recent) && !sel.tierButtons.some((b) => b.text.startsWith(tierWord === '강화형' ? '기본형' : '강화형') && b.recent), sel.tierButtons);
  await page.screenshot({ path: join(SHOT_DIR, `return-practice-${c.boss}-320x568.png`) }).catch(() => {});

  // 선택 화면에서 같은 티어로 다시 시작 → 같은 연습 인트로
  await page.locator('[data-practice-start-bar] button').filter({ hasText: new RegExp(`^${tierWord}`) }).click();
  await page.getByRole('button', { name: '연습 시작' }).waitFor({ timeout: 6000 });
  const reIntro = await bodyText(page);
  check(`PC-04 ${c.boss} 선택 복귀 후 같은 티어 재시작 인트로 유지`, reIntro.includes(expected.intro), expected.intro);
  await page.getByRole('button', { name: '연습 시작' }).click();
  await page.waitForTimeout(250);

  // 3차 패배 → 타이틀로
  const d3 = await forceDefeatAndWait(page, c.boss === 'mirror' ? 9000 : 6000);
  check(`PC-04 ${c.boss} 3차 패배 도달`, Boolean(d3.st), d3);
  await page.locator('div.absolute.inset-0').getByRole('button', { name: '타이틀로' }).click();
  await page.waitForTimeout(220);
  const afterTitle = await practiceSelectState();
  const titleText = await bodyText(page);
  check(`PC-04 ${c.boss} 타이틀로 → 메인 타이틀 복귀`, afterTitle.hasMainTitle && !afterTitle.hasPracticeSelect, { main: afterTitle.hasMainTitle, ps: afterTitle.hasPracticeSelect });
  check(`PC-04 ${c.boss} 타이틀로 후 보스 선택 유지`, titleText.includes(BOSS_NAMES[c.boss]));
  result.bosses[c.boss] = out;
}

// ── 비연습(일반·불가능·무한) 결과 화면 불변 ────────────────────────────────
async function enterNonPractice(boss, diffLabel) {
  await gotoTitle(page, baseUrl);
  // 보스 변경
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await page.waitForTimeout(100);
  await page.locator('button').filter({ has: page.locator('h2', { hasText: BOSS_NAMES[boss] }) }).first().click();
  await page.waitForTimeout(120);
  await page.locator('button').filter({ hasText: new RegExp(`^${escapeRe(diffLabel)}`) }).first().click();
  await page.waitForTimeout(60);
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 8000 });
  await page.getByRole('button', { name: '전투 시작' }).click();
  await page.waitForTimeout(250);
}
for (const nc of [
  { boss: 'chrono', diff: '불가능', card: '불가능' },
  { boss: 'gearknight', diff: '일반', card: '보통' },
  { boss: 'gearknight', diff: '무한', card: '무한' },
]) {
  await enterNonPractice(nc.boss, nc.card);
  const during = await bodyText(page);
  check(`비연습 ${nc.boss}/${nc.diff} 패턴 다시 버튼 없음`, !during.includes('패턴 다시'));
  check(`비연습 ${nc.boss}/${nc.diff} 일시정지 버튼 없음`, !during.includes('일시정지'));
  const d = await forceDefeatAndWait(page, 6000);
  check(`비연습 ${nc.boss}/${nc.diff} 패배 도달`, Boolean(d.st), d);
  const txt = await bodyText(page);
  const layout = await page.evaluate(() => {
    const overlay = [...document.querySelectorAll('div')].find((x) => x.className.includes && x.className.includes('absolute inset-0 z-10') && (x.innerText.includes('패배...') || x.innerText.includes('승리!')));
    return overlay ? [...overlay.querySelectorAll('button')].map((b) => b.innerText.trim()) : null;
  });
  check(`비연습 ${nc.boss}/${nc.diff} 결과 화면 다시 도전·타이틀로 유지`, Boolean(layout) && layout.includes('다시 도전') && layout.includes('타이틀로'), layout);
  check(`비연습 ${nc.boss}/${nc.diff} 결과 화면 연습 3버튼 없음`, Boolean(layout) && !layout.includes('같은 패턴 다시') && !layout.includes('패턴 선택으로'), layout);
  check(`비연습 ${nc.boss}/${nc.diff} 연습 모드 문구 없음`, !txt.includes('연습 모드 · 기록 미저장'));
  await page.screenshot({ path: join(SHOT_DIR, `nonpractice-defeat-${nc.boss}-${nc.diff}-320x568.png`) }).catch(() => {});
  if (nc.diff !== '무한') {
    // 다시 도전 → 기존처럼 인트로로 복귀
    await page.getByRole('button', { name: '다시 도전' }).click();
    await page.waitForTimeout(180);
    const reText = await bodyText(page);
    check(`비연습 ${nc.boss}/${nc.diff} 다시 도전 → 기존 인트로(전투 시작) 유지`, reText.includes('전투 시작'), reText.slice(0, 200));
  } else {
    // 무한: 결과 화면 타이틀로 → 메인 타이틀 복귀
    await page.locator('div.absolute.inset-0').getByRole('button', { name: '타이틀로' }).click();
    await page.waitForTimeout(200);
    check('비연습 무한 결과 타이틀로 → 타이틀 복귀', (await bodyText(page)).includes('보스전 도전'));
  }
  result.nonPractice.push({ ...nc, layout });
}

result.errors = qa.errors; result.consoleErrors = qa.consoleErrors; result.failedRequests = qa.failedRequests; result.dbRequests = qa.getDbRequests();
check('pageerror 0', qa.errors.length === 0, qa.errors.slice(0, 3));
check('console error 0', qa.consoleErrors.length === 0, qa.consoleErrors.slice(0, 3));
check('실패 요청 0', qa.failedRequests.length === 0, qa.failedRequests.slice(0, 3));

writeResult(join(OUT_DIR, 'defeat.json'), result);
console.log(`defeat: pass=${result.checks.pass} fail=${result.checks.fail}`);
if (result.checks.fail) console.log(result.checks.failures.slice(0, 30).join('\n'));
await qa.context.close(); await qa.browser.close(); qa.server.close();
process.exit(result.checks.fail ? 1 : 0);
