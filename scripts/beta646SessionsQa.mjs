/**
 * CMD-20261225-048 — 4보스 연습 전투 세션·미러 고급 옵션·비연습 HUD 비회귀·저장 불변 브라우저 QA.
 *
 * 실행:
 *   PATH=/workspace/tools/node20/bin:$PATH PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/practiceUxCmd048Sessions.mjs
 *
 * - 32세션: 4보스×4패턴×기본형/강화형 (320×568)
 * - 미러 고급 8세션(2단계·4단계·무한 4/10사이클·반격 타이밍·최종 폭주 × 기본/강화)
 * - 390×844·768×1024 대표 전투 레이아웃 4보스
 * - 비연습 일반·불가능·무한 4보스×3모드 = 12세션 HUD 비회귀
 * - 시드 기록·업적이 든 localStorage가 연습 진입/진행/종료 내내 불변인지 비교
 * - 연습 패배 1회(기어 던지기)로 결과 오버레이 '연습 모드 · 기록 미저장' 확인
 * 결과: docs/data/practice-ux-cmd048/sessions.json · shots/battle-*.png
 */
import { chromium } from 'playwright';
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { pathToFileURL } from 'node:url';

const PORT = Number(process.env.QA_PORT ?? 4865);
const OUT_DIR = join('docs', 'data', 'beta-646', 'release', 'p2-sessions');
const SHOT_DIR = join(OUT_DIR, 'shots');
const DIST = join(process.cwd(), 'dist');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon',
};
mkdirSync(SHOT_DIR, { recursive: true });
mkdirSync('.tmp-test', { recursive: true });

await build({
  entryPoints: ['src/game/practiceUi.ts'], bundle: true, platform: 'node', format: 'esm',
  outfile: '.tmp-test/practiceUiForSessions.mjs', logLevel: 'error',
});
const ui = await import(pathToFileURL(join(process.cwd(), '.tmp-test/practiceUiForSessions.mjs')).href);

const server = createServer((req, res) => {
  try {
    const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
    let p = url.pathname;
    if (p === '/') { res.writeHead(302, { location: '/BBS/' }); res.end(); return; }
    if (!p.startsWith('/BBS/')) { res.writeHead(404); res.end('nf'); return; }
    p = p.slice('/BBS/'.length);
    if (p === '' || p === '/') p = 'index.html';
    const file = normalize(join(DIST, p));
    if (!file.startsWith(DIST)) { res.writeHead(403); res.end(); return; }
    const st = statSync(file);
    if (st.isDirectory()) { res.writeHead(404); res.end('nf'); return; }
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(readFileSync(file));
  } catch {
    res.writeHead(404); res.end('nf');
  }
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

const BOSS_NAMES = { chrono: '크로노', gearknight: '기어 나이트', void: '보이드', mirror: '미러' };
const BOSS_IDS = ['chrono', 'gearknight', 'void', 'mirror'];

const seedBest = {
  schemaVersion: 1, updatedAt: '2026-12-28T00:00:00.000Z',
  records: [{
    key: 'chrono:endless:impossible:survival', bossId: 'chrono', mode: 'endless', difficulty: 'impossible', metric: 'survival',
    survivalMs: 123456, survivalSeconds: 123, cycle: 3, stage: 2, reachVersion: 2, hpLeft: 0, outcome: 'defeat',
    achievedAt: '2026-12-28T00:00:00.000Z', updatedAt: '2026-12-28T00:00:00.000Z', schemaVersion: 1, synced: true,
    syncId: 'seed-best-1', syncedAt: '2026-12-28T00:00:00.000Z',
  }],
  readOnly: false, storage: 'local', pendingSave: false, pendingReason: null, notice: null,
};
const seedAchievements = {
  schemaVersion: 1, updatedAt: '2026-12-28T00:00:00.000Z',
  unlocks: [{
    id: 'chrono.cycle12.cleared', bossId: 'chrono', difficulty: 'impossible',
    unlockedAt: '2026-12-28T00:00:00.000Z', firstUnlockedAt: '2026-12-28T00:00:00.000Z',
    metric: { key: 'cycle12SurvivalMs', value: 12, threshold: 12 },
    run: { survivalMs: 600000, cycle: 12, stage: 4, outcome: 'victory' }, schemaVersion: 1,
  }],
  storage: 'local', notice: null, pendingSave: false, pendingReason: null,
};

const result = {
  meta: {
    cmd: 'CMD-20261225-049', kind: 'practice-sessions-browser-qa(beta646)',
    note: 'Chromium headless·실제 rAF·소리 없음. 시드 기록 1개·업적 1개가 든 localStorage에서 연습 세션 전후 불변 확인. /rest/v1 차단.',
  },
  storage: { before: null, after: null, unchanged: null, keys: [] },
  sessions: [], mirrorAdvanced: [], nonPractice: [], layoutBattles: [], defeat: null,
  dbRequests: 0, pageErrors: [], checks: { pass: 0, fail: 0, failures: [] },
};
function check(name, condition, detail) {
  if (condition) { result.checks.pass += 1; return true; }
  result.checks.fail += 1;
  if (result.checks.failures.length < 100) result.checks.failures.push(`${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail)}`}`);
  return false;
}
function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 320, height: 568 } });
await context.addInitScript(({ best, ach }) => {
  if (!localStorage.getItem('__qa_seeded__')) {
    localStorage.setItem('clocktower.records.best.v1', JSON.stringify(best));
    localStorage.setItem('clocktower.achievements.v1', JSON.stringify(ach));
    localStorage.setItem('__qa_seeded__', '1');
  }
}, { best: seedBest, ach: seedAchievements });
const page = await context.newPage();
page.on('pageerror', (err) => result.pageErrors.push(String(err)));
await page.route('**/rest/v1/**', (route) => { result.dbRequests += 1; route.abort(); });

async function gotoTitle() {
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(200);
}
async function storageSnapshot() {
  return page.evaluate(() => Object.fromEntries(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)])));
}
async function openPractice() {
  const btn = page.getByRole('button', { name: '패턴 연습' });
  await btn.scrollIntoViewIfNeeded();
  await btn.click();
  await page.waitForTimeout(100);
}
async function chooseBossAndPattern(boss, patternLabel) {
  await page.locator('[aria-label="연습할 보스 선택"] button').filter({ hasText: new RegExp(`^${escapeRe(BOSS_NAMES[boss])}$`) }).click();
  await page.waitForTimeout(40);
  await page.locator('[aria-label="연습할 패턴 선택"] button').filter({ hasText: new RegExp(`^${escapeRe(patternLabel)}`) }).click();
  await page.waitForTimeout(40);
}
async function clickDetail(label) {
  const details = page.locator('details');
  if (!(await details.evaluate((d) => d.open))) {
    await page.locator('details summary').click();
    await page.waitForTimeout(60);
  }
  await page.locator('details button').filter({ hasText: new RegExp(`^${escapeRe(label)}`) }).first().click();
  await page.waitForTimeout(50);
}
async function clickTier(tier) {
  const label = tier === 'basic' ? '기본형' : '강화형';
  await page.locator('[data-practice-start-bar] button').filter({ hasText: new RegExp(`^${escapeRe(label)}`) }).click();
}
const epoch = () => page.evaluate(() => Date.now());

async function readBattleDom() {
  return page.evaluate(() => {
    const h1 = document.querySelector('h1');
    const pa = [...document.querySelectorAll('p')].map((p) => (p.innerText || '').trim()).filter(Boolean);
    const buttons = [...document.querySelectorAll('button')].map((b) => (b.innerText || '').replace(/\s+/g, ' ').trim());
    const canvas = document.querySelector('canvas');
    const cr = canvas ? canvas.getBoundingClientRect() : null;
    const strip = document.querySelector('[role="status"][aria-label="연습 상태"]');
    const stripRect = strip ? strip.getBoundingClientRect() : null;
    return {
      h1: h1 ? (h1.innerText || '').trim() : '',
      headerLabel: h1?.nextElementSibling?.textContent?.trim() ?? '',
      paragraphs: pa,
      buttons,
      stripText: strip ? (strip.innerText || '').replace(/\s+/g, ' ').trim() : null,
      stripVisible: stripRect ? stripRect.top >= 0 && stripRect.bottom <= window.innerHeight + 1 && stripRect.width > 0 : false,
      canvas: cr ? { w: Math.round(cr.width), h: Math.round(cr.height), top: Math.round(cr.top), bottom: Math.round(cr.bottom) } : null,
      horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth,
      bodyText: document.body.innerText.replace(/\s+/g, ' ').trim().slice(0, 1200),
    };
  });
}

async function runPractice({ boss, patternValue, patternLabel, tier, mirrorAction = null, vpKey = '320x568', shot = null, startRun = true }) {
  await openPractice();
  await chooseBossAndPattern(boss, patternLabel);
  if (mirrorAction) await clickDetail(mirrorAction);
  const cfgBase = { bossId: boss, pattern: patternValue, tier };
  const expectedMirror = mirrorAction === '2단계' ? { mirrorStage: 2 }
    : mirrorAction === '4단계' ? { mirrorStage: 4 }
      : mirrorAction === '4사이클' ? { mirrorCycle: 4 }
        : mirrorAction === '10사이클' ? { mirrorCycle: 10 }
          : mirrorAction === '반격 타이밍만 연습' ? { mirrorCounterOnly: true }
            : mirrorAction === '최종 폭주 연습' ? { mirrorRampage: true } : {};
  const cfg = { ...cfgBase, ...expectedMirror };
  const expectedHeader = ui.practiceHeaderLabel(cfg);
  const expectedIntro = ui.practiceIntroText(cfg);
  const expectedTierStatus = ui.practiceTierStatusLabel(cfg);
  const expectedPrimary = ui.practicePrimaryLabel(cfg);
  const pre = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').trim());
  check(`pre ${boss}/${patternValue}/${tier}/${mirrorAction ?? '-'} 선택 요약`, pre.includes(`연습 시작 · ${BOSS_NAMES[boss]} · ${expectedPrimary}`), { expectedPrimary });
  await clickTier(tier);
  await page.getByRole('button', { name: '연습 시작' }).waitFor({ state: 'visible', timeout: 8000 });
  await page.waitForTimeout(120);
  const introDom = await readBattleDom();
  const introOk = introDom.paragraphs.some((p) => p.includes(expectedIntro));
  const startBtnCount = introDom.buttons.filter((b) => b === '연습 시작').length;
  check(`intro ${boss}/${patternValue}/${tier}/${mirrorAction ?? '-'} 헤더`, introDom.headerLabel === expectedHeader, { actual: introDom.headerLabel, expected: expectedHeader });
  check(`intro ${boss}/${patternValue}/${tier}/${mirrorAction ?? '-'} 상태 바`, introDom.stripText && introDom.stripText.includes(expectedPrimary) && introDom.stripText.includes(expectedTierStatus) && introDom.stripText.includes('기록 미저장'), introDom.stripText);
  check(`intro ${boss}/${patternValue}/${tier}/${mirrorAction ?? '-'} 인트로 문구`, introOk, { expectedIntro, sample: introDom.paragraphs.slice(0, 8) });
  check(`intro ${boss}/${patternValue}/${tier}/${mirrorAction ?? '-'} 시작 버튼 '연습 시작'`, startBtnCount >= 1, introDom.buttons);
  check(`intro ${boss}/${patternValue}/${tier}/${mirrorAction ?? '-'} 비연습 '전투 시작' 없음`, !introDom.buttons.includes('전투 시작'), introDom.buttons);
  check(`intro ${boss}/${patternValue}/${tier}/${mirrorAction ?? '-'} 가로 넘침 0`, !introDom.horizontalOverflow);
  if (shot) await page.screenshot({ path: join(SHOT_DIR, shot) });

  let battleDom = null;
  if (startRun) {
    await page.getByRole('button', { name: '연습 시작' }).click();
    await page.waitForTimeout(650);
    battleDom = await readBattleDom();
    check(`battle ${boss}/${patternValue}/${tier}/${mirrorAction ?? '-'} 헤더`, battleDom.headerLabel === expectedHeader, { actual: battleDom.headerLabel, expected: expectedHeader });
    check(`battle ${boss}/${patternValue}/${tier}/${mirrorAction ?? '-'} 상태 바`, battleDom.stripText && battleDom.stripText.includes(expectedPrimary) && battleDom.stripText.includes(expectedTierStatus) && battleDom.stripText.includes('기록 미저장'), battleDom.stripText);
    check(`battle ${boss}/${patternValue}/${tier}/${mirrorAction ?? '-'} 상태 바 화면 안`, battleDom.stripVisible);
    check(`battle ${boss}/${patternValue}/${tier}/${mirrorAction ?? '-'} 가로 넘침 0`, !battleDom.horizontalOverflow);
    check(`battle ${boss}/${patternValue}/${tier}/${mirrorAction ?? '-'} 캔버스 표시`, battleDom.canvas && battleDom.canvas.w >= 160 && battleDom.canvas.h >= 160, battleDom.canvas);
    if (mirrorAction === '반격 타이밍만 연습') {
      check(`battle mirror 반격 타이밍 즉시 반격 창`, battleDom.bodyText.includes('반격 타이밍 연습') && battleDom.buttons.includes('공격!'), battleDom.bodyText.slice(0, 300));
    }
    if (mirrorAction === '최종 폭주 연습') {
      check(`battle mirror 최종 폭주 시작 문구`, battleDom.bodyText.includes('폭주'), battleDom.bodyText.slice(0, 300));
    }
    // 연습 종료(타이틀로) — 저장 불변은 전체 세션 끝에 한 번 더 비교
    await page.locator('button').filter({ hasText: /^타이틀로$/ }).first().click();
    await page.getByRole('button', { name: '패턴 연습' }).waitFor({ state: 'visible', timeout: 5000 });
    await page.waitForTimeout(80);
  }
  return { cfg: { boss, pattern: patternValue, tier, mirrorAction }, expected: { header: expectedHeader, primary: expectedPrimary, tierStatus: expectedTierStatus, intro: expectedIntro }, introDom, battleDom };
}

// ── 1. 시작 스냅샷 ──────────────────────────────────────────────────────────
await gotoTitle();
result.storage.before = await storageSnapshot();
result.storage.keys = Object.keys(result.storage.before);
check('시드 기록·업적 로드', result.storage.before['clocktower.records.best.v1']?.includes('123456') && result.storage.before['clocktower.achievements.v1']?.includes('chrono.cycle12.cleared'));
check('타이틀 로드 후 저장 불변', JSON.stringify(await storageSnapshot()) === JSON.stringify(result.storage.before));

// ── 2. 32세션: 4보스×4패턴×기본형/강화형 (320×568) ─────────────────────────
for (const boss of BOSS_IDS) {
  for (const option of ui.PRACTICE_PATTERNS[boss]) {
    for (const tier of ['basic', 'enhanced']) {
      const r = await runPractice({
        boss, patternValue: option.value, patternLabel: option.label, tier,
        shot: tier === 'basic' ? `battle-${boss}-${String(option.value)}-320x568.png` : null,
      });
      result.sessions.push(r);
      check(`session ${boss}/${option.value}/${tier} 저장 불변(진행 중)`, JSON.stringify(await storageSnapshot()) === JSON.stringify(result.storage.before));
      if (result.sessions.length % 8 === 0) console.log(`... practice sessions ${result.sessions.length}/32`);
    }
  }
}

// ── 3. 미러 고급 옵션 8세션 ─────────────────────────────────────────────────
const advanced = [
  ['2단계', null], ['2단계', 'enhanced'], ['4단계', null], ['4단계', 'enhanced'],
  ['4사이클', null], ['10사이클', 'enhanced'], ['반격 타이밍만 연습', null], ['반격 타이밍만 연습', 'enhanced'],
  ['최종 폭주 연습', null], ['최종 폭주 연습', 'enhanced'],
];
for (const [action, tierOpt] of advanced) {
  const tiers = tierOpt ? [tierOpt] : ['basic', 'enhanced'];
  for (const tier of tiers) {
    const r = await runPractice({
      boss: 'mirror', patternValue: 'C1', patternLabel: ui.PRACTICE_PATTERNS.mirror[0].label,
      tier, mirrorAction: action, shot: tier === 'basic' ? `battle-mirror-advanced-${action}-320x568.png` : null,
    });
    result.mirrorAdvanced.push(r);
  }
}

// ── 4. 390×844·768×1024 대표 전투 레이아웃 ────────────────────────────────
for (const vp of [{ key: '390x844', width: 390, height: 844 }, { key: '768x1024', width: 768, height: 1024 }]) {
  await page.setViewportSize({ width: vp.width, height: vp.height });
  for (const boss of BOSS_IDS) {
    const option = ui.PRACTICE_PATTERNS[boss][0];
    const r = await runPractice({
      boss, patternValue: option.value, patternLabel: option.label, tier: 'basic', vpKey: vp.key,
      shot: `battle-${boss}-${vp.key}.png`,
    });
    result.layoutBattles.push({ vp: vp.key, ...r });
  }
}
await page.setViewportSize({ width: 320, height: 568 });

// ── 5. 비연습 일반·불가능·무한 HUD 비회귀(4보스×3모드) ─────────────────────
const EXPECT_NONPRACTICE = {
  chrono: {
    normal: { header: '1단계 패턴', intro: '반격 기회에 금빛 구간을 노려 크로노를 4번 맞히면 승리!' },
    impossible: { header: '1단계 패턴', intro: '반격 기회에 금빛 구간을 노려 크로노를 4번 맞히면 승리!' },
    endless: { header: '1사이클 · 1단계', intro: '승리 없이 생존 시간만 겨룹니다.' },
  },
  gearknight: {
    normal: { header: '1단계 패턴', intro: '반격 기회에 금빛 구간을 노려 기어 나이트를 4번 맞히면 승리!' },
    impossible: { header: '1단계 · 불가능', intro: '4단계를 모두 넘기면 기어의 심장이 폭주합니다.' },
    endless: { header: '사이클 1 · 1단계', intro: '반격 없이 이어지는 공격을 버티며 생존 시간을 기록합니다.' },
  },
  void: {
    normal: { header: '1단계 패턴', intro: '반격 기회에 금빛 구간을 노려 보이드를 4번 맞히면 승리!' },
    impossible: { header: '1단계 · 불가능', intro: '4단계를 모두 넘기면 특이점이 폭주합니다.' },
    endless: { header: '사이클 1 · 1단계', intro: '반격 없이 이어지는 중력·공간 공격을 버티며 생존 시간을 기록합니다.' },
  },
  mirror: {
    normal: { header: '1단계 패턴', intro: '분신의 공격도 아프다.' },
    impossible: { header: '1단계 · 불가능', intro: '분신의 공격도 아프다.' },
    endless: { header: '사이클 1 · 1단계', intro: '반격 없이 이어지는 복제 공격을 버티며 생존 시간을 기록합니다.' },
  },
};
const DIFF_LABEL = { normal: '보통', impossible: '불가능', endless: '무한' };
for (const boss of BOSS_IDS) {
  for (const mode of ['normal', 'impossible', 'endless']) {
    await gotoTitle();
    // 보스 변경 → 보스 선택
    await page.getByRole('button', { name: /보스 변경/ }).click();
    await page.waitForTimeout(80);
    await page.locator('button').filter({ has: page.locator('h2', { hasText: BOSS_NAMES[boss] }) }).first().click();
    await page.waitForTimeout(80);
    await page.locator('button').filter({ hasText: new RegExp(`^${escapeRe(DIFF_LABEL[mode])}`) }).first().click();
    await page.waitForTimeout(50);
    await page.getByRole('button', { name: /보스전 도전/ }).click();
    await page.getByRole('button', { name: '전투 시작' }).waitFor({ state: 'visible', timeout: 8000 });
    await page.waitForTimeout(100);
    const dom = await readBattleDom();
    const expected = EXPECT_NONPRACTICE[boss][mode];
    check(`nonpractice ${boss}/${mode} 헤더`, dom.headerLabel === expected.header, { actual: dom.headerLabel, expected: expected.header });
    check(`nonpractice ${boss}/${mode} 인트로 유지`, dom.paragraphs.some((p) => p.includes(expected.intro)), { expectedIntro: expected.intro, paras: dom.paragraphs.slice(0, 8) });
    check(`nonpractice ${boss}/${mode} '전투 시작' 유지`, dom.buttons.includes('전투 시작'), dom.buttons);
    check(`nonpractice ${boss}/${mode} 연습 상태 바 없음`, dom.stripText === null && !dom.bodyText.includes('기록 미저장'), { strip: dom.stripText });
    result.nonPractice.push({ boss, mode, header: dom.headerLabel, paragraphs: dom.paragraphs, buttons: dom.buttons, stripText: dom.stripText });
  }
}

// ── 6. 연습 패배 1회(기어 던지기) — 결과 오버레이·저장 불변 ────────────────
{
  await gotoTitle();
  await openPractice();
  await chooseBossAndPattern('gearknight', '기어 던지기');
  await clickTier('basic');
  await page.getByRole('button', { name: '연습 시작' }).waitFor({ state: 'visible', timeout: 8000 });
  await page.getByRole('button', { name: '연습 시작' }).click();
  let defeated = false;
  const started = Date.now();
  while (Date.now() - started < 42000) {
    await page.waitForTimeout(500);
    const txt = await page.evaluate(() => document.body.innerText);
    if (txt.includes('패배...') && txt.includes('다시 도전')) { defeated = true; break; }
  }
  const dom = await readBattleDom();
  result.defeat = { defeated, elapsedMs: Date.now() - started, bodyText: dom.bodyText.slice(0, 600), storageDuring: await storageSnapshot() };
  check('연습 패배 오버레이 표시', defeated, { elapsedMs: Date.now() - started, body: dom.bodyText.slice(0, 200) });
  check('연습 패배 오버레이 기록 미저장 문구', dom.bodyText.includes('연습 모드 · 기록 미저장'));
  check('연습 패배 중 저장 불변', JSON.stringify(result.defeat.storageDuring) === JSON.stringify(result.storage.before));
  await page.screenshot({ path: join(SHOT_DIR, 'practice-defeat-gearknight-320x568.png') }).catch(() => {});
  // 정리: 다시 도전 후 타이틀로
  if (defeated) {
    await page.getByRole('button', { name: '다시 도전' }).click();
    await page.waitForTimeout(200);
  }
}

// ── 7. 최종 저장 불변 ───────────────────────────────────────────────────────
result.storage.after = await storageSnapshot();
result.storage.unchanged = JSON.stringify(result.storage.before) === JSON.stringify(result.storage.after);
check('전체 연습 세션 후 저장 불변(기록·업적 포함)', result.storage.unchanged, {
  beforeKeys: Object.keys(result.storage.before), afterKeys: Object.keys(result.storage.after),
});

await context.close();
await browser.close();
server.close();

writeFileSync(join(OUT_DIR, 'sessions.json'), JSON.stringify(result, null, 2));
console.log(`Sessions complete: checks pass=${result.checks.pass} fail=${result.checks.fail} sessions=${result.sessions.length} mirrorAdvanced=${result.mirrorAdvanced.length} nonPractice=${result.nonPractice.length} dbRequests=${result.dbRequests} pageErrors=${result.pageErrors.length}`);
if (result.checks.fail > 0) {
  console.error(result.checks.failures.join('\n'));
  process.exit(1);
}
if (result.dbRequests > 0 || result.pageErrors.length > 0) process.exit(1);
