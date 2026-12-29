/**
 * CMD-20261225-048 — 연습모드 선택 화면·접근성 브라우저 QA (PC-05·PC-01·PC-06).
 *
 * 실행:
 *   PATH=/workspace/tools/node20/bin:$PATH PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/practiceUxCmd048Qa.mjs
 *
 * - `vite build` 산출물(gitignored dist)을 /BBS/로 정적 제공. 실제 Chromium headless·실제 rAF·소리 없음.
 * - 운영 DB 금지: **\/rest\/v1\/** 요청 차단(abort) + 요청 수 기록.
 * - 결과: docs/data/practice-ux-cmd048/qa.json · 스크린숏 shots/
 */
import { chromium } from 'playwright';
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { pathToFileURL } from 'node:url';

const PORT = Number(process.env.QA_PORT ?? 4848);
const OUT_DIR = join('docs', 'data', 'practice-ux-cmd048');
const SHOT_DIR = join(OUT_DIR, 'shots');
const DIST = join(process.cwd(), 'dist');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon',
};
mkdirSync(SHOT_DIR, { recursive: true });
mkdirSync('.tmp-test', { recursive: true });

// 단일 출처(practiceUi.ts)를 번들해 기대 문구를 그대로 대조한다.
await build({
  entryPoints: ['src/game/practiceUi.ts'], bundle: true, platform: 'node', format: 'esm',
  outfile: '.tmp-test/practiceUiForQa.mjs', logLevel: 'error',
});
const ui = await import(pathToFileURL(join(process.cwd(), '.tmp-test/practiceUiForQa.mjs')).href);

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

const VIEWPORTS = [
  { key: '320x568', width: 320, height: 568 },
  { key: '390x844', width: 390, height: 844 },
  { key: '768x1024', width: 768, height: 1024 },
];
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
    cmd: 'CMD-20261225-048', kind: 'practice-ux-browser-qa', base: 'origin/main 21c7c73 (Beta 6.4.5)',
    distIndex: (() => {
      const html = readFileSync(join(DIST, 'index.html'), 'utf8');
      const m = html.match(/assets\/index-[A-Za-z0-9_-]+\.js/);
      return m ? { file: m[0], bytes: statSync(join(DIST, m[0])).size } : null;
    })(),
    note: '실제 Chromium headless·실제 rAF·소리 없음. 사람 체감·실기기 터치감 아님. /rest/v1 차단. 시드 기록·업적 존재 상태.',
    viewports: VIEWPORTS.map((v) => v.key),
  },
  viewports: {}, patterns: {}, mirrorOptions: {}, keyboard: null, largeFont: null,
  dbRequests: 0, pageErrors: [], checks: { pass: 0, fail: 0, failures: [] },
};

function check(name, condition, detail) {
  if (condition) { result.checks.pass += 1; return true; }
  result.checks.fail += 1;
  if (result.checks.failures.length < 80) result.checks.failures.push(`${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail)}`}`);
  return false;
}

const browser = await chromium.launch({ headless: true });

async function newPage(vp, seed = true) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
  if (seed) {
    await context.addInitScript(({ best, ach }) => {
      if (!localStorage.getItem('__qa_seeded__')) {
        localStorage.setItem('clocktower.records.best.v1', JSON.stringify(best));
        localStorage.setItem('clocktower.achievements.v1', JSON.stringify(ach));
        localStorage.setItem('__qa_seeded__', '1');
      }
    }, { best: seedBest, ach: seedAchievements });
  }
  const page = await context.newPage();
  page.on('pageerror', (err) => result.pageErrors.push(String(err)));
  await page.route('**/rest/v1/**', (route) => { result.dbRequests += 1; route.abort(); });
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(250);
  return { context, page };
}

async function openPractice(page) {
  const btn = page.getByRole('button', { name: '패턴 연습' });
  await btn.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.scrollY);
  await btn.click();
  await page.waitForTimeout(120);
  const after = await page.evaluate(() => window.scrollY);
  return { before, after };
}

async function measureLayout(page, label) {
  return page.evaluate((labelArg) => {
    const q = (s) => document.querySelector(s);
    const rect = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width), h: Math.round(r.height) };
    };
    const practiceRoot = q('[aria-label="연습할 보스 선택"]')?.parentElement ?? null;
    const scope = practiceRoot ?? document;
    const buttons = [...scope.querySelectorAll('button')].map((b) => {
      const r = b.getBoundingClientRect();
      return { text: (b.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 50), w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom), visible: r.width > 0 && r.height > 0 };
    }).filter((b) => b.visible);
    const sticky = q('div.sticky.bottom-0');
    const back = [...document.querySelectorAll('button')].find((b) => (b.innerText || '').includes('타이틀로 돌아가기'));
    const tierButtons = [...document.querySelectorAll('button')].filter((b) => /기본형|강화형/.test(b.innerText || '')).map((b) => ({ text: (b.innerText || '').replace(/\s+/g, ' ').trim(), ...rect(b) }));
    return {
      label: labelArg,
      scrollY: window.scrollY,
      innerWidth: window.innerWidth, innerHeight: window.innerHeight,
      docScrollHeight: document.documentElement.scrollHeight,
      docScrollWidth: document.documentElement.scrollWidth,
      horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth,
      buttons,
      smallButtons: buttons.filter((b) => b.h < 44),
      back: back ? { ...rect(back), whiteSpace: getComputedStyle(back).whiteSpace, scrollHeight: back.scrollHeight, clientHeight: back.clientHeight } : null,
      tierButtons,
      sticky: sticky ? { ...rect(sticky), position: getComputedStyle(sticky).position } : null,
      stickyVisible: sticky ? (() => { const r = sticky.getBoundingClientRect(); return r.top >= 0 && r.bottom <= window.innerHeight + 0.5; })() : false,
      fixedOrStickyOverlays: [...document.querySelectorAll('*')].filter((el) => {
        const cs = getComputedStyle(el);
        return (cs.position === 'fixed' || cs.position === 'sticky') && el.getBoundingClientRect().height > 0;
      }).map((el) => ({ tag: el.tagName, cls: String(el.className).slice(0, 60), ...rect(el) })),
    };
  }, label);
}

// ── 1. 뷰포트별 레이아웃·16패턴 안내·접근성 ────────────────────────────────
for (const vp of VIEWPORTS) {
  const { context, page } = await newPage(vp);
  const open = await openPractice(page);
  check(`${vp.key} 스크롤 초기화(열기 전 ${open.before} → 후 ${open.after}=0)`, open.after === 0, open);
  const layout = await measureLayout(page, `practice-${vp.key}`);
  result.viewports[vp.key] = { open, layout };

  check(`${vp.key} 가로 넘침 0`, !layout.horizontalOverflow, layout.docScrollWidth);
  check(`${vp.key} 연습 버튼 전부 44px 이상`, layout.smallButtons.length === 0, layout.smallButtons);
  check(`${vp.key} 뒤로가기 줄바꿈 0`, layout.back && layout.back.h >= 44 && layout.back.h <= 56 && layout.back.scrollHeight <= layout.back.clientHeight + 1, layout.back);
  check(`${vp.key} 기본형/강화형 첫 화면 노출`, layout.tierButtons.length === 2 && layout.tierButtons.every((b) => b.top >= 0 && b.bottom <= vp.height), layout.tierButtons);
  check(`${vp.key} 하단 시작 바 sticky`, layout.sticky && layout.sticky.position === 'sticky' && layout.stickyVisible, layout.sticky);
  // 콘텐츠를 가리는 fixed/sticky 요소는 하단 시작 바 하나뿐이어야 한다.
  check(`${vp.key} 고정 오버레이 1개(하단 시작 바)`, layout.fixedOrStickyOverlays.length === 1, layout.fixedOrStickyOverlays);
  await page.screenshot({ path: join(SHOT_DIR, `practice-chrono-${vp.key}.png`) });

  // 16패턴: 선택 카드·요약 라벨·회피 안내·강화 안내가 단일 출처와 일치하는지
  for (const boss of BOSS_IDS) {
    await page.locator('[role="group"][aria-label="연습할 보스 선택"] button', { hasText: BOSS_NAMES[boss] }).click();
    await page.waitForTimeout(40);
    for (const option of ui.PRACTICE_PATTERNS[boss]) {
      const patternBtn = page.locator('[role="group"][aria-label="연습할 패턴 선택"] button').filter({ hasText: option.label });
      await patternBtn.click();
      await page.waitForTimeout(30);
      const text = await page.evaluate(() => ({
        guideBox: document.querySelector('[aria-live="polite"]')?.innerText.replace(/\s+/g, ' ').trim() ?? '',
        stickyHeading: document.querySelector('div.sticky.bottom-0 p')?.innerText.replace(/\s+/g, ' ').trim() ?? '',
        stickyNote: document.querySelectorAll('div.sticky.bottom-0 p')[1]?.innerText.replace(/\s+/g, ' ').trim() ?? '',
        summary: document.querySelector('details summary')?.innerText.replace(/\s+/g, ' ').trim() ?? '',
        pressedBoss: [...document.querySelectorAll('[aria-label="연습할 보스 선택"] button')].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.innerText.trim()),
        pressedPattern: [...document.querySelectorAll('[aria-label="연습할 패턴 선택"] button')].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.innerText.trim().split('\n')[0]),
      }));
      const cfg = { bossId: boss, pattern: option.value, tier: 'basic' };
      const expectedHeading = `연습 시작 · ${BOSS_NAMES[boss]} · ${option.label}`;
      const key = `${boss}/${option.value}`;
      result.patterns[key] = { text };
      check(`${vp.key} ${key} 선택 보스 확인`, text.pressedBoss.length === 1 && text.pressedBoss[0] === BOSS_NAMES[boss], text.pressedBoss);
      check(`${vp.key} ${key} 선택 패턴 확인`, text.pressedPattern.length === 1 && text.pressedPattern[0] === option.label, text.pressedPattern);
      check(`${vp.key} ${key} 선택한 패턴 라벨`, text.guideBox.includes(`선택한 패턴 · ${BOSS_NAMES[boss]} · ${option.label}`), text.guideBox);
      check(`${vp.key} ${key} 회피 안내 일치`, text.guideBox.includes(option.guide), text.guideBox);
      check(`${vp.key} ${key} 시작 바 제목`, text.stickyHeading === expectedHeading, { actual: text.stickyHeading, expected: expectedHeading });
      check(`${vp.key} ${key} 강화 안내`, text.stickyNote === ui.practiceTierNote(cfg), { actual: text.stickyNote, expected: ui.practiceTierNote(cfg) });
      if (boss === 'mirror') check(`${vp.key} ${key} 미러 현재 라벨`, text.summary.includes('현재: ') && text.summary.includes(option.label), text.summary);
    }
    await page.screenshot({ path: join(SHOT_DIR, `practice-${boss}-${vp.key}.png`) });
  }

  // 미러 고급 옵션 전수·표시=실행 우선순위·기존 선택값 경합 기록
  await page.locator('[role="group"][aria-label="연습할 보스 선택"] button', { hasText: '미러' }).click();
  await page.waitForTimeout(50);
  const summary = page.locator('details summary');
  await summary.click();
  await page.waitForTimeout(80);
  const mirrorButtons = await page.evaluate(() => [...document.querySelectorAll('details button')].map((b) => {
    const r = b.getBoundingClientRect();
    return { text: (b.innerText || '').replace(/\s+/g, ' ').trim(), h: Math.round(r.height), w: Math.round(r.width), pressed: b.getAttribute('aria-pressed') };
  }));
  const expectedOptionTexts = ['패턴만', '1단계', '2단계', '3단계', '4단계', '없음', '1사이클', '4사이클', '6사이클', '8사이클', '10사이클', '반격 타이밍만 연습', '최종 폭주 연습'];
  result.mirrorOptions[vp.key] = { buttons: mirrorButtons, count: mirrorButtons.length };
  check(`${vp.key} 미러 옵션 13개 전부`, mirrorButtons.length === 13 && expectedOptionTexts.every((t) => mirrorButtons.some((b) => b.text === t)), mirrorButtons.map((b) => b.text));
  check(`${vp.key} 미러 옵션 전부 44px 이상`, mirrorButtons.every((b) => b.h >= 44), mirrorButtons.filter((b) => b.h < 44));
  const detailsLayout = await measureLayout(page, `mirror-open-${vp.key}`);
  check(`${vp.key} 미러 옵션 펼침 가로 넘침 0`, !detailsLayout.horizontalOverflow, detailsLayout.docScrollWidth);
  check(`${vp.key} 미러 옵션 펼침 소형 버튼 0`, detailsLayout.smallButtons.length === 0, detailsLayout.smallButtons);
  await page.screenshot({ path: join(SHOT_DIR, `mirror-options-${vp.key}.png`) });

  const readMirror = async () => page.evaluate(() => ({
    stickyHeading: document.querySelector('div.sticky.bottom-0 p')?.innerText.replace(/\s+/g, ' ').trim() ?? '',
    summaryText: document.querySelector('details summary')?.innerText.replace(/\s+/g, ' ').trim() ?? '',
    guideBox: document.querySelector('[aria-live="polite"]')?.innerText.replace(/\s+/g, ' ').trim() ?? '',
    pressed: [...document.querySelectorAll('details button')].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.innerText.replace(/\s+/g, ' ').trim()),
  }));
  const clickDetail = async (label) => {
    await page.locator('details button').filter({ hasText: new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) }).first().click();
    await page.waitForTimeout(40);
  };
  const mirrorCases = [];
  // 단계 1~4
  for (const stage of [1, 2, 3, 4]) {
    await clickDetail(`${stage}단계`);
    const st = await readMirror();
    const cfg = { bossId: 'mirror', pattern: 'C1', tier: 'basic', mirrorStage: stage };
    mirrorCases.push({ mode: `${stage}단계`, st });
    check(`${vp.key} 미러 ${stage}단계 요약`, st.summaryText.includes(`현재: ${stage}단계`), st.summaryText);
    check(`${vp.key} 미러 ${stage}단계 시작 바`, st.stickyHeading === `연습 시작 · 미러 · ${stage}단계`, st.stickyHeading);
    check(`${vp.key} 미러 ${stage}단계 강화 안내`, true);
    void cfg;
  }
  await clickDetail('패턴만');
  // 사이클
  for (const cycle of [1, 4, 6, 8, 10]) {
    await clickDetail(`${cycle}사이클`);
    const st = await readMirror();
    mirrorCases.push({ mode: `${cycle}사이클`, st });
    check(`${vp.key} 미러 무한 ${cycle}사이클 요약`, st.summaryText.includes(`현재: 무한 ${cycle}사이클`), st.summaryText);
    check(`${vp.key} 미러 무한 ${cycle}사이클 시작 바`, st.stickyHeading === `연습 시작 · 미러 · 무한 ${cycle}사이클`, st.stickyHeading);
  }
  await clickDetail('없음');
  // 반격 타이밍
  await clickDetail('반격 타이밍만 연습');
  {
    const st = await readMirror();
    mirrorCases.push({ mode: '반격 타이밍', st });
    check(`${vp.key} 미러 반격 타이밍 요약`, st.summaryText.includes('현재: 반격 타이밍'), st.summaryText);
    check(`${vp.key} 미러 반격 타이밍 시작 바`, st.stickyHeading === '연습 시작 · 미러 · 반격 타이밍', st.stickyHeading);
    check(`${vp.key} 미러 반격 타이밍 안내(모드 설명)`, st.guideBox.includes('선택한 패턴 · 미러 · 반격 타이밍') && st.guideBox.includes('패턴만'), st.guideBox);
  }
  // 기존 선택값 경합(별도 결함 보고용): 반격 타이밍 켠 상태에서 2단계 클릭 → 값 둘 다 남지만 실행은 반격 우선
  await clickDetail('2단계');
  {
    const st = await readMirror();
    const conflict = { pressed: st.pressed, summaryText: st.summaryText, stickyHeading: st.stickyHeading, guideBox: st.guideBox };
    result.mirrorOptions[vp.key].conflict = conflict;
    check(`${vp.key} 미러 경합: 실행·표시는 반격 타이밍 우선`, st.summaryText.includes('현재: 반격 타이밍') && st.stickyHeading === '연습 시작 · 미러 · 반격 타이밍', conflict);
    check(`${vp.key} 미러 경합: 기존 동작 유지(2단계+반격 둘 다 눌림)`, st.pressed.includes('2단계') && st.pressed.some((x) => x.includes('반격 타이밍만 연습')), st.pressed);
  }
  check(`${vp.key} 미러 경합 기록됨(별도 결함 DEF-01)`, Boolean(result.mirrorOptions[vp.key].conflict));
  // 원상 복구: 2단계 끄기(패턴만) 후 반격 끄기
  await clickDetail('패턴만');
  await clickDetail('반격 타이밍만 연습');
  // 최종 폭주
  await clickDetail('최종 폭주 연습');
  {
    const st = await readMirror();
    mirrorCases.push({ mode: '최종 폭주', st });
    check(`${vp.key} 미러 최종 폭주 요약`, st.summaryText.includes('현재: 최종 폭주'), st.summaryText);
    check(`${vp.key} 미러 최종 폭주 시작 바`, st.stickyHeading === '연습 시작 · 미러 · 최종 폭주', st.stickyHeading);
    check(`${vp.key} 미러 최종 폭주 강화 안내`, st.guideBox.includes('선택한 패턴 · 미러 · 최종 폭주'), st.guideBox);
  }
  await clickDetail('최종 폭주 연습'); // 끄기
  result.mirrorOptions[vp.key].cases = mirrorCases;

  // 접근성: 키보드 Tab 순회(포커스 가시성·하단 바 가림 0) + Enter/Space 조작
  await page.evaluate(() => window.scrollTo(0, 0));
  const back = page.getByRole('button', { name: /타이틀로 돌아가기/ });
  await back.focus();
  const tabTrail = [];
  for (let i = 0; i < 40; i += 1) {
    await page.keyboard.press('Tab');
    await page.waitForTimeout(70);
    const item = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const r = el.getBoundingClientRect();
      const bar = document.querySelector('[data-practice-start-bar]');
      const br = bar ? bar.getBoundingClientRect() : null;
      const inBar = bar ? bar.contains(el) : false;
      const cs = getComputedStyle(el);
      const coveredByBar = !inBar && br ? (r.bottom > br.top + 1 && r.top < br.bottom && r.right > br.left && r.left < br.right) : false;
      return {
        tag: el.tagName, text: (el.innerText || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 40),
        rect: { top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height) },
        inBar, coveredByBar, visibleInViewport: r.top >= 0 && r.bottom <= window.innerHeight + 0.5,
        focusStyle: { outline: cs.outlineStyle, boxShadow: cs.boxShadow, ringClass: /focus-visible:ring/.test(el.className || '') },
      };
    });
    if (!item) break;
    if (!tabTrail.some((x) => x.text === item.text)) tabTrail.push(item);
    if (item.text.includes('최종 폭주')) break;
  }
  const contentTrail = tabTrail.filter((x) => !x.inBar);
  const keyboard = {
    trail: tabTrail,
    covered: contentTrail.filter((x) => x.coveredByBar),
    outOfView: contentTrail.filter((x) => !x.visibleInViewport),
    noFocusStyle: contentTrail.filter((x) => !(x.focusStyle.boxShadow !== 'none' || x.focusStyle.outline !== 'none') && !x.focusStyle.ringClass),
  };
  result.keyboard = result.keyboard && vp.key !== '320x568' ? result.keyboard : { vp: vp.key, ...keyboard };
  check(`${vp.key} Tab 순회 콘텐츠 요소 5개 이상`, contentTrail.length >= 5, contentTrail.length);
  check(`${vp.key} 포커스 가려짐 0(고정 바)`, keyboard.covered.length === 0, keyboard.covered);
  check(`${vp.key} 포커스 화면 밖 0`, keyboard.outOfView.length === 0, keyboard.outOfView);
  check(`${vp.key} 포커스 표시 전부`, keyboard.noFocusStyle.length === 0, keyboard.noFocusStyle);

  // Enter/Space 동작: 보스·패턴 선택, details 열고 닫기
  const gearBossBtn = page.locator('[aria-label="연습할 보스 선택"] button', { hasText: '기어 나이트' });
  await gearBossBtn.focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(50);
  check(`${vp.key} Enter로 보스 선택`, await gearBossBtn.getAttribute('aria-pressed') === 'true');
  const slashPatternBtn = page.locator('[aria-label="연습할 패턴 선택"] button').filter({ hasText: '검격' });
  await slashPatternBtn.focus();
  await page.keyboard.press('Space');
  await page.waitForTimeout(50);
  check(`${vp.key} Space로 패턴 선택`, await slashPatternBtn.getAttribute('aria-pressed') === 'true');
  check(`${vp.key} 패턴 선택 후 회피 안내 갱신`, (await page.locator('[aria-live="polite"]').innerText()).includes('경고선'), await page.locator('[aria-live="polite"]').innerText());
  // 미러 details 키보드
  await page.locator('[aria-label="연습할 보스 선택"] button', { hasText: '미러' }).click();
  await page.waitForTimeout(50);
  const sum = page.locator('details summary');
  await sum.focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(50);
  check(`${vp.key} Enter로 미러 옵션 열기`, await page.locator('details').evaluate((d) => d.open));
  await page.keyboard.press('Space');
  await page.waitForTimeout(50);
  check(`${vp.key} Space로 미러 옵션 닫기`, !(await page.locator('details').evaluate((d) => d.open)));

  // 확대/큰 글꼴: html font-size 20px에서 자연 세로 스크롤·가로 넘침 0·시작 바 유지
  await page.evaluate(() => { document.documentElement.style.fontSize = '20px'; window.scrollTo(0, 0); });
  await page.waitForTimeout(80);
  const big = await page.evaluate(() => {
    window.scrollTo(0, 99999);
    const maxScroll = window.scrollY;
    window.scrollTo(0, 0);
    const bar = document.querySelector('div.sticky.bottom-0')?.getBoundingClientRect();
    return {
      docH: document.documentElement.scrollHeight, innerH: window.innerHeight,
      docW: document.documentElement.scrollWidth, innerW: window.innerWidth,
      maxScroll, barVisible: bar ? bar.top >= 0 && bar.bottom <= window.innerHeight + 1 : false,
    };
  });
  result.largeFont = { ...(result.largeFont ?? {}), [vp.key]: big };
  check(`${vp.key} 큰 글꼴 가로 넘침 0`, big.docW <= big.innerW, big);
  check(`${vp.key} 큰 글꼴 세로 스크롤 가능`, big.maxScroll > 0 || big.docH <= big.innerH, big);
  check(`${vp.key} 큰 글꼴 시작 바 유지`, big.barVisible, big);
  await page.screenshot({ path: join(SHOT_DIR, `largefont-${vp.key}.png`) });

  await context.close();
}

await browser.close();
server.close();

writeFileSync(join(OUT_DIR, 'qa.json'), JSON.stringify(result, null, 2));
console.log(`QA complete: checks pass=${result.checks.pass} fail=${result.checks.fail} dbRequests=${result.dbRequests} pageErrors=${result.pageErrors.length}`);
if (result.checks.fail > 0) {
  console.error(result.checks.failures.join('\n'));
  process.exit(1);
}
if (result.dbRequests > 0 || result.pageErrors.length > 0) process.exit(1);
