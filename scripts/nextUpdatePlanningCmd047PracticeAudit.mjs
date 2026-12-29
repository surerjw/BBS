/**
 * CMD-20261225-047 P2 — 4보스 연습모드 사용성 감사 (로컬 정적 감사 · 읽기 전용 · 제품 코드 0줄).
 *
 * 목적: 연습모드 진입·패턴 선택·기본형/강화형·연습 중 표시·모바일 320/390 레이아웃을
 *       현재 라이브 소스(Beta 6.4.5 = 21c7c73 · env-less build `index-CdMpLPqR.js` 288,995 B)에서
 *       실제 브라우저로 관찰해 개선 후보의 근거를 수집한다. 결함 확정·제품 수정 아님.
 *
 * 실행:
 *   PATH=/workspace/tools/node20/bin:$PATH PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/nextUpdatePlanningCmd047PracticeAudit.mjs
 *
 * - dist: env-less build 산출물(현재 라이브와 바이트 동일)을 /BBS/ 경로로 정적 제공.
 * - 운영 DB 금지: **\/rest\/v1\/** 요청 기록·차단(abort).
 * - 결과: docs/data/next-update-planning-cmd047/practice-audit.json · 스크린숏 same folder /shots/
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4837);
const OUT_DIR = join('docs', 'data', 'next-update-planning-cmd047');
const SHOT_DIR = join(OUT_DIR, 'shots');
const DIST = join(process.cwd(), 'dist');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon',
};

mkdirSync(SHOT_DIR, { recursive: true });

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
    res.writeHead(200, {
      'content-type': MIME[extname(file)] ?? 'application/octet-stream',
      'cache-control': 'no-store',
    });
    res.end(readFileSync(file));
  } catch {
    res.writeHead(404); res.end('nf');
  }
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

const BOSSES = [
  { id: 'chrono', name: '크로노', patterns: ['시곗바늘', '방사형 탄막', '모래시계', '검격 레이저'] },
  { id: 'gearknight', name: '기어 나이트', patterns: ['기어 던지기', '검격', '회전기어', '기어 톱니'] },
  { id: 'void', name: '보이드', patterns: ['특이점 붕괴', '중력 반전', '궤도 탄막', '공간 압축'] },
  { id: 'mirror', name: '미러', patterns: ['되감긴 시계', '되받은 검격', '되삼킨 특이점', '깨진 거울'] },
];
const VIEWPORTS = [
  { key: '320x568', width: 320, height: 568 },
  { key: '390x844', width: 390, height: 844 },
];

const browser = await chromium.launch({ headless: true });
const result = {
  meta: {
    cmd: 'CMD-20261225-047 P2',
    kind: 'practice-mode-usability-audit',
    base: 'origin/main 21c7c73 (Beta 6.4.5)',
    distIndex: readFileSync(join(DIST, 'assets', 'index-CdMpLPqR.js')).length,
    note: '실제 브라우저(Chromium headless · 실제 rAF · 소리 없음) 정적 감사. 사람 체감·실기기 아님. /rest/v1 차단.',
    viewports: VIEWPORTS.map((v) => v.key),
  },
  viewports: {},
  sourceRefs: {},
  interactions: {},
  dbRequests: 0,
  pageErrors: [],
};

async function collectLayout(page, label) {
  return page.evaluate((labelArg) => {
    const q = (sel) => document.querySelector(sel);
    const textOf = (el) => (el ? (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 120) : null);
    const btn = (label) => [...document.querySelectorAll('button')].find((b) => (b.innerText || '').replace(/\s+/g, ' ').trim().includes(label)) ?? null;
    const boxOf = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width), h: Math.round(r.height), visible: r.top >= 0 && r.left >= 0 && r.bottom <= window.innerHeight && r.right <= window.innerWidth };
    };
    const root = document.querySelector('#root')?.firstElementChild ?? null;
    const rootStyle = root ? getComputedStyle(root) : null;
    const scrollBefore = window.scrollY;
    window.scrollTo(0, 100000);
    const scrolledY = window.scrollY;
    window.scrollTo(0, scrollBefore);
    const buttons = [...document.querySelectorAll('button')].map((b) => {
      const r = b.getBoundingClientRect();
      return { text: (b.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 60), w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom) };
    }).filter((b) => b.w > 0 && b.h > 0);
    return {
      label: labelArg,
      innerWidth: window.innerWidth, innerHeight: window.innerHeight,
      docScrollHeight: document.documentElement.scrollHeight,
      docClientHeight: document.documentElement.clientHeight,
      bodyScrollHeight: document.body.scrollHeight,
      rootOverflow: rootStyle ? `${rootStyle.overflowX}/${rootStyle.overflowY}` : null,
      rootHeightClass: root ? root.className.slice(0, 120) : null,
      scrolledY,
      canScroll: scrolledY > 0,
      backButton: boxOf(btn('타이틀로 돌아가기')),
      tierBasic: boxOf(btn('기본형')),
      tierEnhanced: boxOf(btn('강화형')),
      headingVisible: (() => { const h = [...document.querySelectorAll('h1')].find((x) => x.innerText.includes('패턴 연습')); return boxOf(h); })(),
      visibleButtons: buttons.length,
      clippedButtons: buttons.filter((b) => b.bottom > window.innerHeight || b.top < 0).map((b) => b.text),
      smallTapButtons: buttons.filter((b) => b.h < 44).map((b) => `${b.text}(${b.w}x${b.h})`),
      bodyText: (document.body.innerText || '').replace(/\n+/g, ' | ').slice(0, 1200),
    };
  }, label);
}

async function openPractice(page) {
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'load' });
  await page.getByRole('button', { name: /패턴 연습/ }).first().waitFor({ timeout: 15000 });
  const clicks = [];
  await page.getByRole('button', { name: /패턴 연습/ }).first().click();
  clicks.push('타이틀: 패턴 연습');
  await page.getByRole('heading', { name: '패턴 연습' }).waitFor({ timeout: 5000 });
  return clicks;
}

for (const vp of VIEWPORTS) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, hasTouch: vp.width <= 390, isMobile: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => result.pageErrors.push(String(e)));
  await page.route('**/rest/v1/**', (route) => { result.dbRequests += 1; return route.abort(); });
  const vpOut = { title: null, bosses: {} };

  // 타이틀(기본: 크로노) 레이아웃 기준점
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'load' });
  await page.getByRole('button', { name: /패턴 연습/ }).first().waitFor({ timeout: 15000 });
  vpOut.title = await collectLayout(page, 'title');
  await page.screenshot({ path: join(SHOT_DIR, `title-${vp.key}.png`), fullPage: false });

  for (const boss of BOSSES) {
    const lsBefore = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, (localStorage.getItem(k) || '').length])));
    const clicks = await openPractice(page);
    const scrollYOnOpen = await page.evaluate(() => Math.round(window.scrollY));
    // 보스 선택
    await page.getByRole('button', { name: boss.name, exact: true }).first().click();
    clicks.push(`보스 선택: ${boss.name}`);
    await page.waitForTimeout(150);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(50);
    const layout = await collectLayout(page, `practice-${boss.id}`);
    layout.scrollYOnOpen = scrollYOnOpen;
    const patternButtons = await page.evaluate((names) => names.map((n) => {
      const b = [...document.querySelectorAll('button')].find((x) => (x.innerText || '').includes(n));
      if (!b) return { name: n, found: false };
      const r = b.getBoundingClientRect();
      return { name: n, found: true, w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom) };
    }), boss.patterns);
    const selectedInfo = await page.evaluate(() => {
      const h = [...document.querySelectorAll('button')].filter((b) => /border-amber-400|border-teal-300/.test(b.className)).map((b) => (b.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 50));
      return h;
    });
    await page.screenshot({ path: join(SHOT_DIR, `practice-${boss.id}-${vp.key}.png`), fullPage: false });

    // 기본형 → 인트로 → 시작 후 HUD 텍스트
    const tierBtn = await page.getByRole('button', { name: /기본형/ }).first().boundingBox();
    const tierBtnEnhanced = await page.getByRole('button', { name: /강화형/ }).first().boundingBox();
    await page.getByRole('button', { name: /기본형/ }).first().click();
    clicks.push('연습 단계: 기본형');
    const startBtn = page.getByRole('button', { name: /^(연습 시작|전투 시작)$/ });
    await startBtn.waitFor({ timeout: 15000 });
    const startLabel = (await startBtn.innerText()).trim();
    await page.waitForTimeout(200);
    const introText = await page.evaluate(() => (document.body.innerText || '').replace(/\n+/g, ' | ').slice(0, 600));
    await page.screenshot({ path: join(SHOT_DIR, `intro-${boss.id}-${vp.key}.png`) });
    await startBtn.click();
    clicks.push(`시작 버튼: ${startLabel}`);
    await page.waitForTimeout(900);
    const inBattle = await page.evaluate(() => (document.body.innerText || '').replace(/\n+/g, ' | ').slice(0, 800));
    const lsDuring = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, (localStorage.getItem(k) || '').length])));
    const inBattleControls = await page.evaluate(() => [...document.querySelectorAll('button')].map((b) => (b.innerText || '').replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 20));
    await page.screenshot({ path: join(SHOT_DIR, `inbattle-${boss.id}-${vp.key}.png`) });
    // 탈출(타이틀로): 즉시 또는 두 번(exitArmed)
    const titleBtn = page.locator('button', { hasText: /타이틀로|기록 없이 나가기/ }).first();
    await titleBtn.click();
    await page.waitForTimeout(100);
    const stillBattle = await page.evaluate(() => /타이틀로|기록 없이 나가기/.test(document.body.innerText));
    if (stillBattle) { await page.locator('button', { hasText: /기록 없이 나가기/ }).first().click().catch(() => {}); }
    await page.waitForTimeout(250);
    const lsAfter = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, (localStorage.getItem(k) || '').length])));

    vpOut.bosses[boss.id] = {
      clicks,
      layout,
      patternButtons,
      tierBoxes: { basic: tierBtn ? { w: Math.round(tierBtn.width), h: Math.round(tierBtn.height) } : null, enhanced: tierBtnEnhanced ? { w: Math.round(tierBtnEnhanced.width), h: Math.round(tierBtnEnhanced.height) } : null },
      selectedInfo,
      startLabel,
      introText,
      inBattle,
      inBattleControls,
      localStorage: { before: lsBefore, during: lsDuring, after: lsAfter },
    };
    // 타이틀 복귀 보장
    if (!(await page.getByRole('button', { name: /패턴 연습/ }).first().isVisible().catch(() => false))) {
      await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'load' });
      await page.getByRole('button', { name: /패턴 연습/ }).first().waitFor({ timeout: 15000 });
    }
  }
  result.viewports[vp.key] = vpOut;
  await ctx.close();
}

await browser.close();
server.close();

// 소스 근거(읽기 전용 grep 결과 요약 — 정적 인용)
result.sourceRefs = {
  titlePracticeEntry: 'src/components/TitleScreen.tsx L165-242 (practicePatterns · startPractice) · L300-385(패턴 연습 화면)',
  practiceRules: 'src/game/modes.ts L70-72 (practice: hasCounter false · canVictory false · measuresSurvival false · recordTarget none)',
  chronoPractice: 'src/components/BossBattle.tsx L120-122 · L689 · L1063-1064 · L1315 · L1431',
  gearPractice: 'src/components/GearKnightBattle.tsx L221-223 · L570-575 · L628-646 · L1044-1045 · L1297-1307',
  voidPractice: 'src/components/VoidBattle.tsx L164-168 · L485-490 · L548-563 · L930-931 · L1175-1185',
  mirrorPractice: 'src/components/MirrorBattle.tsx L157-185 · L293-324 · L599-640 · L895-905 · L1070-1095 · L1123-1140 · src/game/mirrorBattleFlow.ts L318-417',
  achievements: 'src/game/achievementTrackers.ts L157-186 (모든 evaluate* 함수 !ctx.isPractice)',
};

writeFileSync(join(OUT_DIR, 'practice-audit.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify({
  ok: true,
  dbRequests: result.dbRequests,
  pageErrors: result.pageErrors.slice(0, 5),
  summary: Object.fromEntries(Object.entries(result.viewports).map(([vk, v]) => [vk, {
    titleOverflow: v.title.docScrollHeight > v.title.innerHeight,
    bosses: Object.fromEntries(Object.entries(v.bosses).map(([bk, b]) => [bk, {
      docH: b.layout.docScrollHeight, innerH: b.layout.innerHeight, canScroll: b.layout.canScroll,
      clipped: b.layout.clippedButtons.length, small: b.layout.smallTapButtons.length,
      startLabel: b.startLabel,
    }])),
  }])),
}, null, 2));
