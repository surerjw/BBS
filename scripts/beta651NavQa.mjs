/**
 * CMD-20261225-058 P2 — 모바일·키보드 접근성·동선 QA (RC-01 타이틀).
 *
 * 후보 A1(기존 기록 영역 내부 재구성)과 A2(A1 + 타이틀 상단 기록 이동 링크)의
 * "기록 영역 접근에 필요한 동작 수"를 동일 조건에서 실측 비교한다.
 * 실행:
 *   node scripts/recordsSummaryUxCmd058Nav.mjs --dist=dist --out=docs/data/records-summary-ux-cmd058/navigation-qa.json --label=A1
 * A2 실험 빌드는 --dist=.tmp-test/a2-dist --label=A2 --out=.tmp-test/navigation-qa-a2.json
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync, statSync, readdirSync, existsSync } from 'node:fs';
import { extname, join, normalize, dirname } from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? true]; }));
const DIST = join(process.cwd(), args.dist ?? 'dist');
const OUT = args.out ?? join('docs', 'data', 'beta-651', 'release', 'nav-qa', 'navigation-qa.json');
const LABEL = args.label ?? 'A1';
const PORT = Number(process.env.NAV_PORT ?? 4876);
const SHOT_DIR = join('docs', 'data', 'beta-651', 'release', 'nav-qa', 'shots');
mkdirSync(SHOT_DIR, { recursive: true });
if (!existsSync(OUT)) mkdirSync(dirname(OUT), { recursive: true });

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg' };
const server = createServer((req, res) => {
  try {
    const url = new URL(req.url, 'http://127.0.0.1');
    let p = url.pathname;
    if (!p.startsWith('/BBS/')) { res.writeHead(404); res.end('nf'); return; }
    p = p.slice('/BBS/'.length);
    if (!p || p === '/') p = 'index.html';
    const f = normalize(join(DIST, p));
    if (!f.startsWith(DIST)) { res.writeHead(403); res.end(); return; }
    const st = statSync(f); if (st.isDirectory()) { res.writeHead(404); res.end('nf'); return; }
    res.writeHead(200, { 'content-type': MIME[extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(readFileSync(f));
  } catch { res.writeHead(404); res.end('nf'); }
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${PORT}/BBS/`;

const T0 = '2026-12-29T00:00:00.000Z';
const entry = (bossId, ms, cycle, stage) => ({ key: `${bossId}:endless:impossible:survival`, bossId, mode: 'endless', difficulty: 'impossible', metric: 'survival', survivalMs: ms, survivalSeconds: Math.floor(ms / 1000), cycle, stage, reachVersion: 2, hpLeft: 0, outcome: 'defeat', achievedAt: T0, updatedAt: T0, schemaVersion: 1, synced: true, syncId: 's', syncedAt: T0 });
const SEED_BEST = { schemaVersion: 1, updatedAt: T0, records: [entry('chrono', 184000, 5, 3), entry('gearknight', 201000, 6, 4), entry('void', 336000, 11, 4), entry('mirror', 300000, 7, 2)] };
const SEED_ACH = { schemaVersion: 1, updatedAt: T0, unlocks: [
  { id: 'gear.rotorPerfect', bossId: 'gearknight', difficulty: 'impossible', unlockedAt: T0, firstUnlockedAt: T0, metric: { key: 'rotorInsideMs', value: 10500, threshold: 10000 }, run: { survivalMs: 600000, cycle: 12, stage: 4, outcome: 'victory' }, schemaVersion: 1 },
  { id: 'void.eventHorizon', bossId: 'void', difficulty: 'hard', unlockedAt: T0, firstUnlockedAt: T0, metric: { key: 'voidBandHoldMs', value: 7600, threshold: 7500 }, run: { survivalMs: 600000, cycle: 12, stage: 4, outcome: 'victory' }, schemaVersion: 1 },
  { id: 'chrono.hp1RampageClear', bossId: 'chrono', difficulty: 'impossible', unlockedAt: T0, firstUnlockedAt: T0, metric: { key: 'hpAtRampageEntry', value: 1, threshold: 1 }, run: { survivalMs: 600000, cycle: 12, stage: 4, outcome: 'victory' }, schemaVersion: 1 },
  { id: 'chrono.cycle12.cleared', bossId: 'chrono', difficulty: 'impossible', unlockedAt: T0, firstUnlockedAt: T0, metric: { key: 'cycle12SurvivalMs', value: 600000, threshold: 12 }, run: { survivalMs: 600000, cycle: 12, stage: 4, outcome: 'victory' }, schemaVersion: 1 },
] };

const VIEWPORTS = {
  'mobile-320x568': { width: 320, height: 568, fontSize: null },
  'mobile-390x844': { width: 390, height: 844, fontSize: null },
  'tablet-768x1024': { width: 768, height: 1024, fontSize: null },
  'desktop-1280x800': { width: 1280, height: 800, fontSize: null },
  'largefont-390x844': { width: 390, height: 844, fontSize: 20 },
  'largefont-1280x800': { width: 1280, height: 800, fontSize: 20 },
};

const result = { meta: { cmd: 'CMD-20261225-058 P2 navigation QA', candidate: LABEL, at: new Date().toISOString(), dist: args.dist ?? 'dist', browser: 'chromium headless (playwright) · env-less dist · /rest/v1/** aborted' }, viewports: {}, checks: [], dbRequests: 0, pageErrors: [] };
function check(name, ok, detail) { result.checks.push({ name, ok: Boolean(ok), ...(detail !== undefined ? { detail } : {}) }); if (!ok) console.log('FAIL', name, JSON.stringify(detail)?.slice(0, 300)); }

const browser = await chromium.launch({ headless: true });
async function newPage(vpKey) {
  const vp = VIEWPORTS[vpKey];
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, hasTouch: vp.width <= 390, isMobile: vp.width <= 390 });
  await ctx.addInitScript(({ best, ach, fs }) => {
    localStorage.setItem('clocktower.records.best.v1', JSON.stringify(best));
    localStorage.setItem('clocktower.achievements.v1', JSON.stringify(ach));
    if (fs) document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = `${fs}px`; });
  }, { best: SEED_BEST, ach: SEED_ACH, fs: vp.fontSize });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => result.pageErrors.push(String(e).slice(0, 200)));
  await page.route('**/rest/v1/**', (r) => { result.dbRequests += 1; return r.abort(); });
  return { ctx, page };
}
async function loadTitle(page) {
  await page.goto(BASE, { waitUntil: 'load' });
  await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 20000 });
  await page.waitForTimeout(300);
}
const geom = (page) => page.evaluate(() => {
  const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const h2 = [...document.querySelectorAll('h2')].find((x) => norm(x.innerText).includes('나의 전투 기록'));
  const sec = h2?.parentElement ?? null;
  const hr = h2?.getBoundingClientRect() ?? null;
  const sr = sec?.getBoundingClientRect() ?? null;
  const link = document.querySelector('[data-records-link]');
  const lr = link?.getBoundingClientRect() ?? null;
  const start = [...document.querySelectorAll('button')].find((b) => norm(b.innerText).includes('보스전 도전'));
  const stR = start?.getBoundingClientRect() ?? null;
  const cards = sec ? [...sec.querySelectorAll(':scope > ul > li')] : [];
  const firstCard = cards[0]?.getBoundingClientRect() ?? null;
  const lastCard = cards[cards.length - 1]?.getBoundingClientRect() ?? null;
  return {
    scrollY: Math.round(window.scrollY), innerHeight: window.innerHeight, innerWidth: window.innerWidth,
    docHeight: document.documentElement.scrollHeight,
    overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
    headingDocTop: h2 ? Math.round(hr.top + window.scrollY) : null,
    headingDocBottom: h2 ? Math.round(hr.bottom + window.scrollY) : null,
    sectionDocTop: sec ? Math.round(sr.top + window.scrollY) : null,
    sectionDocBottom: sec ? Math.round(sr.bottom + window.scrollY) : null,
    cardsDocTop: firstCard ? Math.round(firstCard.top + window.scrollY) : null,
    cardsDocBottom: lastCard ? Math.round(lastCard.bottom + window.scrollY) : null,
    cardsVisible: firstCard && lastCard ? (firstCard.top >= -1 && lastCard.bottom <= window.innerHeight + 1) : null,
    cardsInViewport: firstCard && lastCard ? (lastCard.bottom > 0 && firstCard.top < window.innerHeight) : null,
    headingVisible: hr ? (hr.top >= -1 && hr.bottom <= window.innerHeight + 1) : null,
    sectionVisible: sr ? (sr.top >= -1 && sr.bottom <= window.innerHeight + 1) : null,
    sectionInViewport: sr ? (sr.bottom > 0 && sr.top < window.innerHeight) : null,
    headingInViewport: hr ? (hr.bottom > 0 && hr.top < window.innerHeight) : null,
    startDocTop: start ? Math.round(stR.top + window.scrollY) : null,
    startInFirstViewport: start ? stR.top >= 0 && stR.bottom <= window.innerHeight : null,
    linkPresent: Boolean(link),
    linkRect: lr ? { top: Math.round(lr.top), bottom: Math.round(lr.bottom), left: Math.round(lr.left), right: Math.round(lr.right), w: Math.round(lr.width), h: Math.round(lr.height), inFirstViewport: lr.top >= 0 && lr.bottom <= window.innerHeight && lr.left >= 0 && lr.right <= window.innerWidth } : null,
    scrollBehavior: getComputedStyle(document.documentElement).scrollBehavior,
  };
});
const activeInfo = (page) => page.evaluate(() => {
  const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const el = document.activeElement;
  if (!el || el === document.body) return { tag: 'BODY', text: '', inRecords: false };
  const h2 = [...document.querySelectorAll('h2')].find((x) => norm(x.innerText).includes('나의 전투 기록'));
  const sec = h2?.parentElement ?? null;
  const r = el.getBoundingClientRect();
  const cx = r.left + r.width / 2; const cy = r.top + r.height / 2;
  const top = (cx >= 0 && cy >= 0 && cx <= innerWidth && cy <= innerHeight) ? document.elementFromPoint(cx, cy) : null;
  return {
    tag: el.tagName, text: norm(el.innerText || el.getAttribute('aria-label') || el.getAttribute('title') || '').slice(0, 40),
    id: el.id || null, isLink: el.hasAttribute('data-records-link'),
    inRecords: Boolean(sec && (sec === el || sec.contains(el))),
    rect: { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) },
    fullyInViewport: r.top >= -1 && r.bottom <= innerHeight + 1 && r.left >= -1 && r.right <= innerWidth + 1,
    covered: top ? !(top === el || el.contains(top) || top.contains(el)) : null,
    tabIndex: el.tabIndex,
  };
});

async function resetScroll(page) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(60);
}
async function tabThrough(page, maxTabs = 40) {
  const order = [];
  let toStart = null; let toPractice = null; let toRecordFocus = null; let toLink = null; const issues = [];
  for (let i = 1; i <= maxTabs; i += 1) {
    await page.keyboard.press('Tab');
    const a = await activeInfo(page);
    order.push({ step: i, tag: a.tag, text: a.text, inRecords: a.inRecords });
    if (a.text.includes('보스전 도전') && toStart === null) toStart = i;
    if (a.text.includes('패턴 연습') && toPractice === null) toPractice = i;
    if (a.inRecords && toRecordFocus === null) toRecordFocus = i;
    if (a.isLink && toLink === null) toLink = i;
    if (a.tag !== 'BODY' && (!a.fullyInViewport || a.covered === true)) issues.push({ step: i, text: a.text || a.tag, fullyInViewport: a.fullyInViewport, covered: a.covered, rect: a.rect });
    if (toStart !== null && i > toStart && a.tag === 'BODY') break;
    // 패치노트/설정 등에서 순환 방지: 도전 버튼 다음 몇 칸까지만 기록
    if (toStart !== null && i >= toStart + 4) break;
  }
  return { order, toStart, toPractice, toRecordFocus, toLink, issues };
}

for (const vpKey of Object.keys(VIEWPORTS)) {
  const v = result.viewports[vpKey] = {};
  const { ctx, page } = await newPage(vpKey);
  // 1. 초기 상태
  await loadTitle(page);
  v.initial = await geom(page);
  await page.screenshot({ path: join(SHOT_DIR, `nav-${LABEL}-${vpKey}-initial.png`), fullPage: false }).catch(() => {});

  // 2. 스크롤 동작 수 — PageDown (기록 카드 4개가 모두 화면 안에 들어올 때까지)
  {
    await resetScroll(page);
    let n = 0; let g = await geom(page);
    while (n < 12 && !(g.cardsVisible === true)) { await page.keyboard.press('PageDown'); await page.waitForTimeout(120); n += 1; g = await geom(page); }
    v.pageDownUntilCardsVisible = { actions: n, reached: g.cardsVisible === true, scrollY: g.scrollY, cardsInViewport: g.cardsInViewport };
  }
  // 3. 스크롤 동작 수 — wheel 300px
  {
    await resetScroll(page);
    let n = 0; let g = await geom(page);
    while (n < 20 && !(g.cardsVisible === true)) { await page.mouse.wheel(0, 300); await page.waitForTimeout(120); n += 1; g = await geom(page); }
    v.wheel300UntilCardsVisible = { actions: n, reached: g.cardsVisible === true, scrollY: g.scrollY, cardsInViewport: g.cardsInViewport };
  }
  // 4. Tab 순서·포커스 가림
  {
    await page.goto(BASE, { waitUntil: 'load' });
    await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 20000 });
    await page.waitForTimeout(250);
    await page.evaluate(() => { window.scrollTo(0, 0); document.body.focus?.(); });
    const t = await tabThrough(page);
    v.tabOrder = t.order; v.tabStopsToStart = t.toStart; v.tabStopsToPractice = t.toPractice; v.tabStopsToRecordsFocus = t.toRecordFocus; v.tabStopsToLink = t.toLink; v.focusIssues = t.issues;
  }
  // 5. 키보드 활성화 — 보스전 도전
  {
    await page.goto(BASE, { waitUntil: 'load' });
    await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 20000 });
    await page.waitForTimeout(200);
    let steps = 0; let ok = false;
    for (let i = 0; i < 20; i += 1) {
      await page.keyboard.press('Tab'); steps += 1;
      const a = await activeInfo(page);
      if (a.text.includes('보스전 도전')) { await page.keyboard.press('Enter'); ok = true; break; }
    }
    const launched = ok && await page.getByRole('button', { name: /전투 시작/ }).waitFor({ timeout: 8000 }).then(() => true).catch(() => false);
    v.keyboardStart = { tabStops: steps, enterPressed: ok, launched };
  }
  // 6. 키보드 활성화 — 패턴 연습 진입 + 연습 화면 첫 포커스
  {
    await page.goto(BASE, { waitUntil: 'load' });
    await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 20000 });
    await page.waitForTimeout(200);
    let steps = 0; let ok = false;
    for (let i = 0; i < 20; i += 1) {
      await page.keyboard.press('Tab'); steps += 1;
      const a = await activeInfo(page);
      if (a.text.includes('패턴 연습')) { await page.keyboard.press('Enter'); ok = true; break; }
    }
    const opened = ok && await page.getByRole('heading', { name: '패턴 연습' }).waitFor({ timeout: 5000 }).then(() => true).catch(() => false);
    let firstFocus = null;
    if (opened) {
      await page.waitForTimeout(200);
      await page.keyboard.press('Tab');
      firstFocus = await activeInfo(page);
    }
    v.keyboardPractice = { tabStops: steps, enterPressed: ok, opened, firstTabAfterOpen: firstFocus ? { tag: firstFocus.tag, text: firstFocus.text, fullyInViewport: firstFocus.fullyInViewport } : null };
  }
  // 7. A2 링크(있을 때만) — 키보드 탐색·활성화·포커스 처리·스크롤
  if (v.initial.linkPresent) {
    await page.goto(BASE, { waitUntil: 'load' });
    await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 20000 });
    await page.waitForTimeout(250);
    let steps = 0; let focused = false;
    for (let i = 0; i < 20; i += 1) {
      await page.keyboard.press('Tab'); steps += 1;
      const a = await activeInfo(page);
      if (a.isLink) { focused = true; break; }
    }
    const before = await geom(page);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(120);
    const afterActive = await activeInfo(page);
    const after = await geom(page);
    // 다음 Tab 이동 확인
    await page.keyboard.press('Tab');
    const nextFocus = await activeInfo(page);
    v.linkKeyboard = {
      tabStopsToLink: steps, focused, linkVisibleInFirstViewport: before.linkRect?.inFirstViewport,
      beforeScrollY: before.scrollY, afterScrollY: after.scrollY,
      scrollDelta: after.scrollY - before.scrollY, scrollBehavior: after.scrollBehavior,
      activeAfter: { tag: afterActive.tag, id: afterActive.id, text: afterActive.text, tabIndex: afterActive.tabIndex, inRecords: afterActive.inRecords },
      headingVisibleAfter: after.headingVisible, sectionInViewportAfter: after.sectionInViewport,
      nextTabAfterLink: { tag: nextFocus.tag, text: nextFocus.text, inRecords: nextFocus.inRecords },
      actionsToRecordsViaLink: steps + 1,
    };
  }
  await ctx.close();
}

// 공통 단언 — A1/A2 공통(통과해야 하는 접근성 최소선)
for (const vpKey of Object.keys(VIEWPORTS)) {
  const v = result.viewports[vpKey];
  check(`N ${vpKey}: 가로 넘침 0`, v.initial.overflow === false);
  check(`N ${vpKey}: Tab으로 보스전 도전 도달 + Enter 로 전투 시작`, v.keyboardStart.enterPressed === true && v.keyboardStart.launched === true, v.keyboardStart);
  check(`N ${vpKey}: Tab으로 패턴 연습 진입(Enter) + 연습 화면 첫 Tab 은 타이틀로 돌아가기`, v.keyboardPractice.opened === true && (v.keyboardPractice.firstTabAfterOpen?.text ?? '').includes('타이틀로 돌아가기'), v.keyboardPractice);
  check(`N ${vpKey}: Tab 순서에서 포커스 가림/화면 밖 0`, v.focusIssues.length === 0, v.focusIssues);
  if (v.initial.linkPresent) {
    check(`N ${vpKey}: A2 링크 — 첫 화면 안 가시성·Tab 도달·Enter 로 기록 영역 이동·포커스가 기록 영역 대상·auto 스크롤(애니메이션 없음)`,
      v.linkKeyboard.linkVisibleInFirstViewport === true && v.linkKeyboard.focused === true && v.linkKeyboard.activeAfter.inRecords === true && v.linkKeyboard.activeAfter.tabIndex === -1 && v.linkKeyboard.scrollBehavior === 'auto' && v.linkKeyboard.scrollDelta > 0 && v.linkKeyboard.sectionInViewportAfter === true, v.linkKeyboard);
  }
}

result.summary = { checks: result.checks.length, passed: result.checks.filter((c) => c.ok).length, failed: result.checks.filter((c) => !c.ok).map((c) => c.name), dbRequests: result.dbRequests, pageErrors: result.pageErrors.length };
writeFileSync(OUT, JSON.stringify(result, null, 2));
await browser.close(); server.close();
console.log(JSON.stringify(result.summary, null, 2));
for (const vpKey of Object.keys(VIEWPORTS)) {
  const v = result.viewports[vpKey];
  console.log(vpKey, JSON.stringify({
    headingDocTop: v.initial.headingDocTop, cardsRange: [v.initial.cardsDocTop, v.initial.cardsDocBottom], vh: v.initial.innerHeight, cardsVisibleInitially: v.initial.cardsVisible,
    pageDown: v.pageDownUntilCardsVisible.actions, wheel300: v.wheel300UntilCardsVisible.actions,
    tabToStart: v.tabStopsToStart, tabToPractice: v.tabStopsToPractice, tabToRecordsFocus: v.tabStopsToRecordsFocus, tabToLink: v.tabStopsToLink,
    link: v.linkKeyboard ? { tab: v.linkKeyboard.tabStopsToLink, actions: v.linkKeyboard.actionsToRecordsViaLink, scrollDelta: v.linkKeyboard.scrollDelta, active: v.linkKeyboard.activeAfter } : null,
  }));
}
