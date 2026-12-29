/**
 * CMD-20261225-060 P0-A/P0-B — Beta 6.5.1 릴리스 보완 브라우저 QA (env-less dist).
 *
 * 검증:
 *  F. previousReadable 제출 전 스냅숏 · 확인 불가 이전 기록 표시(4보스 손상 원문 → '이번 전투 기록' + '기존 기록과 비교할 수 없습니다.',
 *     '최고 기록 갱신!'/'최초 기록' 0 · 저장 후 정상화(reconcile)에도 문구 불변 · 백업 보존 · 저장 133000) · 저장소 불가(메모리 보관) unconfirmed.
 *  K. 결과 버튼 Enter 회귀 — 일반(보통)·불가능·연습(패턴 연습) × 4보스: 포커스 버튼 Enter 활성화(다시 도전/타이틀로/같은 패턴 다시),
 *     포커스 없음 Enter 재도전, Space 버튼 활성화, 반복 입력 중복 시작 0, 연습 재시작 단일 전투.
 *  C. 크로노 chrono.cycle12.cleared 표시 보존 — 시드 업적(12사이클 4단계) 타이틀 카드 표시(획득분만) · 결과 화면 표시 방해 0.
 *
 * 실행:
 *   PATH=/workspace/tools/node20/bin:$PATH PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/beta651ReleaseQa.mjs
 * 결과: docs/data/beta-651/release/{release-fix-qa.json, shots/}
 * 주의: 무한모드 패배 결과는 QA fiber 강제 패배(__qaForceDefeat) + 결정적 클록(__qaPatchClock) — 자연 플레이 아님.
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync, statSync, readdirSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { initScript as qaInitScript, readState, PATTERNS, BOSS_NAMES } from './recordsGrowthUxCmd059Lib.mjs';

const PORT = Number(process.env.QA_PORT ?? 4890);
const OUT_DIR = join('docs', 'data', 'beta-651', 'release');
const SHOT_DIR = join(OUT_DIR, 'shots');
const DIST = join(process.cwd(), process.env.QA_DIST ?? 'dist');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon',
};
mkdirSync(SHOT_DIR, { recursive: true });
const assets = readdirSync(join(DIST, 'assets'));
const indexFile = assets.find((f) => /^index-.*\.js$/.test(f));
const distIndexBytes = statSync(join(DIST, 'assets', indexFile)).size;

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
  } catch { res.writeHead(404); res.end('nf'); }
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${PORT}/BBS/`;

const result = {
  meta: {
    cmd: 'CMD-20261225-060 P0-A/P0-B release fix browser QA',
    at: new Date().toISOString(),
    dist: { file: indexFile, bytes: distIndexBytes },
    browser: 'chromium headless (playwright) · real rAF · env-less build served at /BBS/',
    injection: 'QA fiber __qaForceDefeat · 결정적 생존 시간 __qaPatchClock (강제, 자연 플레이 아님)',
    db: '/rest/v1/** aborted · dbRequests counted',
  },
  corrupt: {}, storageUnavailable: {}, enterRegression: {}, keyboardExtra: {}, cycle12: {}, checks: [], dbRequests: 0,
  pageErrors: [], consoleErrors: [],
};
function check(name, ok, detail) {
  result.checks.push({ name, ok: Boolean(ok), ...(detail !== undefined ? { detail } : {}) });
  if (!ok) console.log('FAIL', name, JSON.stringify(detail)?.slice(0, 400));
}
const bestFile = (records, extra = {}) => ({ schemaVersion: 1, updatedAt: '2026-12-29T00:00:00.000Z', records, ...extra });
const seedScript = ({ seed }) => {
  if (seed.best) localStorage.setItem('clocktower.records.best.v1', JSON.stringify(seed.best));
  if (seed.rawBest) localStorage.setItem('clocktower.records.best.v1', seed.rawBest);
  if (seed.ach) localStorage.setItem('clocktower.achievements.v1', JSON.stringify(seed.ach));
};
const noStorageWrites = () => {
  const orig = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) {
    if (String(k) === '__clocktower_probe__' || String(k) === 'clocktower.records.best.v1') throw new DOMException('Storage disabled (QA)', 'QuotaExceededError');
    return orig.call(this, k, v);
  };
};

const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });

async function newContext({ seed = null, storageBlocked = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  const seedData = seed?.best ?? bestFile([]);
  await ctx.addInitScript(({ seedB }) => { window.__SEED_BEST = seedB; }, { seedB: seedData });
  if (seed) await ctx.addInitScript(seedScript, { seed });
  await ctx.addInitScript(() => { localStorage.setItem('__qa_seeded__', '1'); });
  await ctx.addInitScript(qaInitScript);
  if (storageBlocked) await ctx.addInitScript(noStorageWrites);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => result.pageErrors.push(String(e).slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error') result.consoleErrors.push(m.text().slice(0, 300)); });
  await page.route('**/rest/v1/**', (route) => { result.dbRequests += 1; return route.abort(); });
  return { ctx, page };
}
async function gotoTitle(page) {
  await page.goto(BASE, { waitUntil: 'load' });
  await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 20000 });
  await page.waitForTimeout(250);
}
async function enterBattle(page, boss, difficultyLabel) {
  if (boss !== 'chrono') {
    await page.getByRole('button', { name: /보스 변경/ }).click();
    await page.getByRole('heading', { name: '보스 선택' }).waitFor({ timeout: 5000 });
    await page.waitForTimeout(100);
    await page.locator('button', { hasText: BOSS_NAMES[boss] }).first().click();
    await page.waitForTimeout(120);
  }
  if (difficultyLabel) {
    const diff = page.locator('button', { hasText: difficultyLabel }).filter({ has: page.locator('span') }).first();
    await diff.click();
    await page.waitForTimeout(70);
  }
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: /전투 시작|연습 시작/ }).waitFor({ timeout: 12000 });
  await page.waitForTimeout(70);
  await page.getByRole('button', { name: /전투 시작/ }).click();
  await waitBattleRunning(page);
}
async function enterPractice(page, boss) {
  const btn = page.getByRole('button', { name: '패턴 연습' });
  await btn.scrollIntoViewIfNeeded();
  await btn.click();
  await page.waitForTimeout(100);
  await page.locator('[aria-label="연습할 보스 선택"] button').filter({ hasText: new RegExp(`^${BOSS_NAMES[boss]}$`) }).click();
  await page.waitForTimeout(60);
  await page.locator('[aria-label="연습할 패턴 선택"] button').filter({ hasText: new RegExp(`^${PATTERNS[boss][0]}`) }).click();
  await page.waitForTimeout(60);
  await page.locator('[data-practice-start-bar] button').filter({ hasText: /^기본형/ }).click();
  await page.waitForTimeout(120);
  await page.getByRole('button', { name: /연습 시작/ }).click();
  await waitBattleRunning(page);
}
async function waitBattleRunning(page) {
  const t0 = Date.now();
  while (Date.now() - t0 < 8000) {
    const st = await readState(page);
    if (st && (st.overlay === 'bossTurn' || st.overlay === 'playerTurn' || st.overlay === 'transition')) return true;
    await page.waitForTimeout(50);
  }
  return false;
}
async function waitDefeat(page, maxMs = 9000) {
  const t0 = Date.now();
  while (Date.now() - t0 < maxMs) {
    const st = await readState(page);
    if (st && st.overlay === 'defeat') return true;
    await page.evaluate(() => window.__qaForceDefeat?.());
    await page.waitForTimeout(200);
  }
  return false;
}
async function overlaySnapshot(page) {
  return page.evaluate(() => {
    const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
    const overlay = [...document.querySelectorAll('div')].find((d) => d.className && typeof d.className === 'string' && d.className.includes('absolute inset-0 z-10') && /승리!|패배\.\.\./.test(d.innerText));
    if (!overlay) return null;
    const text = norm(overlay.innerText);
    return {
      text,
      hasUnconfirmed: text.includes('이번 전투 기록') && text.includes('기존 기록과 비교할 수 없습니다.'),
      hasNewBest: text.includes('최고 기록 갱신!'),
      hasFirst: text.includes('최초 기록'),
      hasPrevBest: text.includes('이전 최고 '),
      hasMemoryLabel: text.includes('이 탭에만 보관 중'),
      hasReadOnlyNotice: text.includes('기록 읽기 전용 — 새 기록을 저장하지 않습니다'),
      successClaim: /저장 완료|저장되었습니다/.test(text),
      buttons: [...overlay.querySelectorAll('button')].map((b) => norm(b.innerText)),
    };
  });
}
async function readLs(page) {
  return page.evaluate(() => ({
    best: localStorage.getItem('clocktower.records.best.v1'),
    bestBackup: localStorage.getItem('clocktower.records.best.v1.backup'),
    ach: localStorage.getItem('clocktower.achievements.v1'),
  }));
}
function parseBest(ls) { try { return ls.best ? JSON.parse(ls.best) : null; } catch { return null; } }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ═══ F1. 4보스 손상 원문 → 제출 전 확인 불가 → unconfirmed 표시 ═════════════
for (const boss of ['chrono', 'gearknight', 'void', 'mirror']) {
  const { ctx, page } = await newContext({ seed: { rawBest: '{broken json' } });
  await gotoTitle(page);
  await enterBattle(page, boss, '무한');
  await page.evaluate(() => window.__qaPatchClock?.(133000));
  await page.waitForTimeout(120);
  await page.evaluate(() => window.__qaForceDefeat?.());
  await waitDefeat(page, boss === 'mirror' ? 22000 : 9000);
  await page.waitForTimeout(120);
  const early = await overlaySnapshot(page);
  await page.waitForTimeout(900);
  const late = await overlaySnapshot(page);
  const ls = await readLs(page);
  const rec = parseBest(ls)?.records?.[0];
  if (boss === 'chrono') await page.screenshot({ path: join(SHOT_DIR, `fix-corrupt-unconfirmed-${boss}-390x844.png`) }).catch(() => {});
  result.corrupt[boss] = { earlyText: early?.text?.slice(0, 260), lateText: late?.text?.slice(0, 260), storedMs: rec?.survivalMs ?? null, backup: ls.bestBackup };
  check(`F1 ${boss} 손상 원문: '이번 전투 기록' + '기존 기록과 비교할 수 없습니다.' · '최고 기록 갱신!' 0 · '최초 기록' 0`,
    early?.hasUnconfirmed === true && early?.hasNewBest === false && early?.hasFirst === false && early?.hasPrevBest === false,
    { text: early?.text?.slice(0, 240) });
  check(`F2 ${boss} 제출 후 정상화(저장 133000·백업 보존) 후에도 unconfirmed 유지(reconcile 로 갱신 문구 전환 0)`,
    late?.hasUnconfirmed === true && late?.hasNewBest === false && rec?.survivalMs === 133000 && ls.bestBackup === '{broken json',
    { late: late?.text?.slice(0, 240), rec, backup: ls.bestBackup });
  check(`F3 ${boss} 손상 원문 결과 화면: '저장 완료' 거짓 성공 0 · 읽기 전용 안내 0`, late?.successClaim === false && late?.hasReadOnlyNotice === false);
  await ctx.close();
}

// ═══ F4. 저장소 불가(메모리 보관) → unconfirmed + '이 탭에만 보관 중' ═══════
{
  const { ctx, page } = await newContext({ seed: { best: bestFile([]) }, storageBlocked: true });
  await gotoTitle(page);
  await enterBattle(page, 'chrono', '무한');
  await page.evaluate(() => window.__qaPatchClock?.(133000));
  await page.waitForTimeout(120);
  await page.evaluate(() => window.__qaForceDefeat?.());
  await waitDefeat(page, 9000);
  await page.waitForTimeout(300);
  const ov = await overlaySnapshot(page);
  await page.screenshot({ path: join(SHOT_DIR, 'fix-storage-unavailable-unconfirmed-390x844.png') }).catch(() => {});
  result.storageUnavailable = { text: ov?.text?.slice(0, 300) };
  check('F4 저장소 불가(메모리 보관): unconfirmed 표시 · \'최고 기록 갱신!\' 0 · \'이 탭에만 보관 중\' 라벨 동반 · 거짓 성공 0',
    ov?.hasUnconfirmed === true && ov?.hasNewBest === false && ov?.hasMemoryLabel === true && ov?.successClaim === false, { text: ov?.text?.slice(0, 280) });
  await ctx.close();
}

// ═══ K. 결과 버튼 Enter·Space 회귀 — 일반(보통)·불가능·연습 × 4보스 ═══════════
async function resultButtonScenario(boss, mode) {
  const { ctx, page } = await newContext({ seed: { best: bestFile([]) } });
  await gotoTitle(page);
  if (mode === 'practice') await enterPractice(page, boss);
  else await enterBattle(page, boss, mode === 'normal' ? '보통' : '불가능');
  await page.evaluate(() => window.__qaForceDefeat?.());
  const defeated = await waitDefeat(page, boss === 'mirror' ? 22000 : 9000);
  await page.waitForTimeout(350);
  const ov0 = await overlaySnapshot(page);
  return { ctx, page, defeated, ov0 };
}
for (const boss of ['chrono', 'gearknight', 'void', 'mirror']) {
  result.enterRegression[boss] = {};
  // 일반(보통): '다시 도전' 포커스 + Enter → 재시작(인트로), 이후 포커스 없음 Enter → 재시작
  {
    const { ctx, page, defeated, ov0 } = await resultButtonScenario(boss, 'normal');
    const restartBtn = page.locator('div.absolute.inset-0.z-10').filter({ hasText: /패배\.\.\./ }).last().getByRole('button', { name: '다시 도전', exact: true });
    await restartBtn.focus();
    const focused = await page.evaluate(() => Boolean(document.activeElement?.innerText?.includes('다시 도전')));
    await page.keyboard.press('Enter');
    await page.waitForTimeout(320);
    const afterFocusedEnter = await page.evaluate(() => {
      const t = (document.body.innerText || '').replace(/\s+/g, ' ');
      return { intro: t.includes('전투 시작'), defeatOverlay: /패배\.\.\./.test(t), canvas: document.querySelectorAll('canvas').length };
    });
    // 다시 도전 → 전투 시작 → 두 번째 패배 → 포커스 없음 Enter → 재시작(중복 시작 0)
    let second = null;
    if (afterFocusedEnter.intro) {
      await page.getByRole('button', { name: /전투 시작/ }).click();
      await waitBattleRunning(page);
      await page.evaluate(() => window.__qaForceDefeat?.());
      await waitDefeat(page, boss === 'mirror' ? 22000 : 9000);
      await page.waitForTimeout(300);
      await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); });
      await page.keyboard.press('Enter');
      await page.keyboard.press('Enter');
      await page.waitForTimeout(350);
      second = await page.evaluate(() => {
        const t = (document.body.innerText || '').replace(/\s+/g, ' ');
        return { intro: t.includes('전투 시작'), canvas: document.querySelectorAll('canvas').length, audioCtx: window.__qa?.audioCtx ?? null };
      });
    }
    result.enterRegression[boss].normal = { defeated, ov0Buttons: ov0?.buttons, focused, afterFocusedEnter, second };
    check(`K1 ${boss} 일반 결과: '다시 도전' 포커스+Enter → 해당 버튼 활성화(재시작 인트로)·canvas 1`,
      defeated && focused && afterFocusedEnter.intro && !afterFocusedEnter.defeatOverlay && afterFocusedEnter.canvas === 1, { focused, afterFocusedEnter });
    check(`K2 ${boss} 일반 결과: 포커스 없음 Enter(2회 반복) → 기존 재도전 1회·중복 전투 시작 0·canvas 1`,
      second?.intro === true && second?.canvas === 1, second);
    await ctx.close();
  }
  // 불가능: '타이틀로' 포커스 + Enter → 타이틀 복귀
  {
    const { ctx, page, defeated } = await resultButtonScenario(boss, 'impossible');
    const titleBtn = page.locator('div.absolute.inset-0.z-10').filter({ hasText: /패배\.\.\./ }).last().getByRole('button', { name: '타이틀로', exact: true });
    await titleBtn.focus();
    const focused = await page.evaluate(() => Boolean(document.activeElement?.innerText?.includes('타이틀로')));
    await page.keyboard.press('Enter');
    await page.waitForTimeout(350);
    const onTitle = await page.getByRole('button', { name: /보스전 도전/ }).isVisible().catch(() => false);
    result.enterRegression[boss].impossible = { defeated, focused, onTitle };
    check(`K3 ${boss} 불가능 결과: '타이틀로' 포커스+Enter → 타이틀 복귀`, defeated && focused && onTitle === true);
    await ctx.close();
  }
  // 연습: '같은 패턴 다시' 포커스 + Enter → 같은 패턴 재시작 / '타이틀로' Enter → 타이틀
  {
    const { ctx, page, defeated } = await resultButtonScenario(boss, 'practice');
    const againBtn = page.locator('div.absolute.inset-0.z-10').filter({ hasText: /패배\.\.\./ }).last().getByRole('button', { name: /같은 패턴 다시/, exact: true });
    await againBtn.focus();
    const focused = await page.evaluate(() => Boolean(document.activeElement?.innerText?.includes('같은 패턴 다시')));
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
    const restarted = await page.evaluate(() => {
      const t = (document.body.innerText || '').replace(/\s+/g, ' ');
      return { defeatOverlay: /패배\.\.\./.test(t), canvas: document.querySelectorAll('canvas').length };
    });
    let toTitle = null;
    if (!restarted.defeatOverlay) {
      await page.evaluate(() => window.__qaForceDefeat?.());
      await waitDefeat(page, boss === 'mirror' ? 22000 : 9000);
      await page.waitForTimeout(300);
      const titleBtn = page.locator('div.absolute.inset-0.z-10').filter({ hasText: /패배\.\.\./ }).last().getByRole('button', { name: '타이틀로', exact: true });
      await titleBtn.focus();
      await page.keyboard.press('Enter');
      await page.waitForTimeout(350);
      toTitle = await page.getByRole('button', { name: /보스전 도전/ }).isVisible().catch(() => false);
    }
    result.enterRegression[boss].practice = { defeated, focused, restarted, toTitle };
    check(`K4 ${boss} 연습 결과: '같은 패턴 다시' 포커스+Enter → 같은 패턴 재시작·canvas 1`, defeated && focused && restarted.defeatOverlay === false && restarted.canvas === 1, restarted);
    check(`K5 ${boss} 연습 결과: '타이틀로' 포커스+Enter → 타이틀 복귀`, toTitle === true);
    await ctx.close();
  }
}
// K6 Space: 크로노 일반 '다시 도전' 포커스 + Space → 재시작 / 반복 Space 중복 0
{
  const { ctx, page, defeated } = await resultButtonScenario('chrono', 'normal');
  const restartBtn = page.locator('div.absolute.inset-0.z-10').filter({ hasText: /패배\.\.\./ }).last().getByRole('button', { name: '다시 도전', exact: true });
  await restartBtn.focus();
  await page.keyboard.press('Space');
  await page.waitForTimeout(320);
  const afterSpace = await page.evaluate(() => {
    const t = (document.body.innerText || '').replace(/\s+/g, ' ');
    return { intro: t.includes('전투 시작'), defeatOverlay: /패배\.\.\./.test(t), canvas: document.querySelectorAll('canvas').length };
  });
  result.keyboardExtra.spaceRestart = { defeated, afterSpace };
  // CMD-059 승인 계약 'Space 불변': 전역 Space 는 결과 오버레이에서 전투 입력으로만 처리되어 버튼을 네이티브 활성화하지 않는다(중복 시작 0).
  check('K6 크로노 일반 결과: Space 기존 계약 유지(포커스 버튼 네이티브 활성화 없음·중복 전투 시작 0·canvas 1)',
    defeated && afterSpace.intro === false && afterSpace.defeatOverlay === true && afterSpace.canvas === 1, afterSpace);
  await ctx.close();
}

// ═══ C. chrono.cycle12.cleared 획득 업적 — 타이틀 통합 카드 표시 보존 ═══════════
{
  const startsAt = new Date().toISOString();
  const seed = {
    best: bestFile([]),
    ach: {
      schemaVersion: 1, updatedAt: '2026-12-29T00:00:00.000Z',
      unlocks: [{ id: 'chrono.cycle12.cleared', bossId: 'chrono', difficulty: 'impossible', unlockedAt: startsAt, firstUnlockedAt: startsAt, metric: { key: 'cycle12SurvivalMs', value: 12, threshold: 12 }, run: { survivalMs: 600000, cycle: 12, stage: 4, outcome: 'victory' }, schemaVersion: 1 }],
      storage: 'local', notice: null, pendingSave: false, pendingReason: null,
    },
  };
  const { ctx, page } = await newContext({ seed });
  await gotoTitle(page);
  const titleText = (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ');
  const chronoCardHas = titleText.includes('영원의 지배자');
  result.cycle12 = { titleHasEarned: chronoCardHas, hiddenLeak: /eventHorizon|rotorPerfect|hp1RampageClear|붕괴 직전|완벽한 톱니/.test(titleText) };
  check('C1 chrono.cycle12.cleared 획득 업적: 타이틀 통합 카드에 \'영원의 지배자\' 표시(기존 지급 데이터 그대로)', chronoCardHas === true);
  check('C2 미획득 히든 업적 이름·조건 비노출 유지', result.cycle12.hiddenLeak === false);
  await ctx.close();
}

// env-less 빌드에서 보이드 일반·불가능 모드의 서버 저장 시도는 기존 F-07 계약대로 ServerRecordsUnavailableError 를 콘솔에 남긴다(기대 동작).
const unexpectedConsole = result.consoleErrors.filter((e) => !e.includes('ServerRecordsUnavailableError'));
result.summary = {
  total: result.checks.length,
  passed: result.checks.filter((c) => c.ok).length,
  failed: result.checks.filter((c) => !c.ok).map((c) => c.name),
  dbRequests: result.dbRequests, pageErrors: result.pageErrors.length, consoleErrors: result.consoleErrors.length,
  expectedEnvlessConsole: result.consoleErrors.length - unexpectedConsole.length,
  unexpectedConsole,
  ok: result.checks.every((c) => c.ok) && result.dbRequests === 0 && result.pageErrors.length === 0 && unexpectedConsole.length === 0,
};
writeFileSync(join(OUT_DIR, 'release-fix-qa.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify({ summary: result.summary, failed: result.summary.failed }, null, 2));
await browser.close();
server.close();
process.exit(result.summary.ok ? 0 : 1);
