/**
 * CMD-20261225-049 P0 — DEF-01 미러 연습 모드 선택값 경합 수정 + P0 문구 보완 브라우저 QA.
 *
 * 실행:
 *   PATH=/workspace/tools/node20/bin:$PATH PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/beta646SelectionQa.mjs
 *
 * - `vite build` 산출물을 /BBS/로 정적 제공. 실제 Chromium headless·실제 rAF·소리 없음.
 * - 운영 DB 금지: /rest/v1/** 요청 차단 + 요청 수 기록.
 * - 단일 출처(src/game/practiceUi.ts)를 esbuild 번들해 기대 상태·문구를 대조.
 * - 결과: docs/data/beta-646/release/p0/selection-qa.json · shots/
 */
import { chromium } from 'playwright';
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { pathToFileURL } from 'node:url';

const PORT = Number(process.env.QA_PORT ?? 4864);
const OUT_DIR = join('docs', 'data', 'beta-646', 'release', 'p0');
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
  outfile: '.tmp-test/practiceUiForQa649.mjs', logLevel: 'error',
});
const ui = await import(pathToFileURL(join(process.cwd(), '.tmp-test/practiceUiForQa649.mjs')).href);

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

const OPTION_LABELS = ['패턴만', '1단계', '2단계', '3단계', '4단계', '없음', '1사이클', '4사이클', '6사이클', '8사이클', '10사이클', '반격 타이밍만 연습', '최종 폭주 연습'];
const TOGGLE_OPTIONS = [
  { group: 'stage', stage: 0 }, { group: 'stage', stage: 1 }, { group: 'stage', stage: 2 }, { group: 'stage', stage: 3 }, { group: 'stage', stage: 4 },
  { group: 'cycle', cycle: 1 }, { group: 'cycle', cycle: 4 }, { group: 'cycle', cycle: 6 }, { group: 'cycle', cycle: 8 }, { group: 'cycle', cycle: 10 },
  { group: 'counter' }, { group: 'rampage' },
];
function optionId(option) {
  if (option.group === 'stage') return option.stage === 0 ? '패턴만' : `${option.stage}단계`;
  if (option.group === 'cycle') return option.cycle === 0 ? '없음' : `${option.cycle}사이클`;
  if (option.group === 'counter') return '반격 타이밍만 연습';
  return '최종 폭주 연습';
}
function optionToAction(label) {
  if (label === '패턴만') return { kind: 'stage', stage: 0 };
  if (/^[1-4]단계$/.test(label)) return { kind: 'stage', stage: Number(label[0]) };
  if (label === '없음') return { kind: 'cycle', cycle: 0 };
  if (/^(\d+)사이클$/.test(label)) return { kind: 'cycle', cycle: Number(label.replace('사이클', '')) };
  if (label.startsWith('반격')) return { kind: 'counter' };
  return { kind: 'rampage' };
}
function expectedPressedLabel(state) {
  const ids = TOGGLE_OPTIONS.filter((option) => ui.mirrorPracticeOptionPressed(state, option)).map(optionId);
  return ids.length === 1 ? ids[0] : `INVALID:${ids.join('+')}`;
}
function expectedSummary(state, pattern) {
  const kind = ui.mirrorPracticeKindFrom({
    mirrorStage: state.stage !== 0 ? state.stage : undefined,
    mirrorCycle: state.cycle !== 0 ? state.cycle : undefined,
    mirrorCounterOnly: state.counterOnly || undefined,
    mirrorRampage: state.rampage || undefined,
  });
  if (kind === 'counter') return '반격 타이밍';
  if (kind === 'rampage') return '최종 폭주';
  if (kind === 'cycle') return `무한 ${state.cycle}사이클`;
  if (kind === 'stage') return `${state.stage}단계`;
  return pattern === 'C1' ? '되감긴 시계' : pattern;
}

const result = {
  meta: {
    cmd: 'CMD-20261225-049', kind: 'def01-selection-browser-qa',
    distIndex: (() => {
      const html = readFileSync(join(DIST, 'index.html'), 'utf8');
      const m = html.match(/assets\/index-[A-Za-z0-9_-]+\.js/);
      return m ? { file: m[0], bytes: statSync(join(DIST, m[0])).size } : null;
    })(),
    note: 'Chromium headless·실제 클릭·/rest/v1 차단. 기대값은 src/game/practiceUi.ts 순수 함수로 계산.',
  },
  viewports: {}, pairs: {}, triples: {}, startChecks: [], notes: {}, dbRequests: 0, pageErrors: [],
  checks: { pass: 0, fail: 0, failures: [] },
};
function check(name, condition, detail) {
  if (condition) { result.checks.pass += 1; return true; }
  result.checks.fail += 1;
  if (result.checks.failures.length < 60) result.checks.failures.push(`${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail)}`}`);
  return false;
}

const browser = await chromium.launch({ headless: true });

async function newPage(vp) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
  const page = await context.newPage();
  page.on('pageerror', (err) => result.pageErrors.push(String(err)));
  await page.route('**/rest/v1/**', (route) => { result.dbRequests += 1; route.abort(); });
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(200);
  return { context, page };
}
async function openPracticeMirror(page) {
  const btn = page.getByRole('button', { name: '패턴 연습' });
  await btn.scrollIntoViewIfNeeded();
  await btn.click();
  await page.waitForTimeout(100);
  await page.locator('[role="group"][aria-label="연습할 보스 선택"] button', { hasText: '미러' }).click();
  await page.waitForTimeout(40);
  await page.locator('details summary').click();
  await page.waitForTimeout(80);
}
const clickLabel = async (page, label) => {
  const esc = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  await page.locator('details button').filter({ hasText: new RegExp(`^${esc}`) }).first().click();
  await page.waitForTimeout(12);
};
const readMirror = async (page) => page.evaluate(() => {
  const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const pressed = [...document.querySelectorAll('details button')]
    .filter((b) => b.getAttribute('aria-pressed') === 'true')
    .map((b) => norm(b.innerText).replace(/ · 켜짐$/, ''));
  const allPressed = [...document.querySelectorAll('button[aria-pressed="true"]')].map((b) => norm(b.innerText));
  return {
    pressed,
    allPressed,
    pressedCount: document.querySelectorAll('details button[aria-pressed="true"]').length,
    summaryText: norm(document.querySelector('details summary')?.innerText),
    stickyHeading: norm(document.querySelector('div.sticky.bottom-0 p')?.innerText),
    guideBox: norm(document.querySelector('[aria-live="polite"]')?.innerText),
  };
});
function verifyMirrorDom(tag, dom, state, patternName) {
  const expPressed = expectedPressedLabel(state);
  const expLabel = expectedSummary(state, patternName);
  const ok = dom.pressed.length === 1 && dom.pressed[0] === expPressed
    && dom.pressedCount === 1
    && dom.summaryText.includes(`현재: ${expLabel}`)
    && dom.stickyHeading === `연습 시작 · 미러 · ${expLabel}`
    && dom.guideBox.includes(`선택한 패턴 · 미러 · ${expLabel}`);
  check(tag, ok, { dom, expPressed, expLabel });
  return ok;
}

// ── 1. 390×844: 전이 쌍 169 전수 + 트리플 표본 + 시작=헤더 일치 ─────────────
const VPS = [
  { key: '390x844', width: 390, height: 844, full: true },
  { key: '320x568', width: 320, height: 568, full: false },
  { key: '768x1024', width: 768, height: 1024, full: false },
];
for (const vp of VPS) {
  const { context, page } = await newPage(vp);
  await openPracticeMirror(page);
  const buttons = await page.evaluate(() => [...document.querySelectorAll('details button')].map((b) => {
    const r = b.getBoundingClientRect();
    return { text: (b.innerText || '').replace(/\s+/g, ' ').trim(), h: Math.round(r.height) };
  }));
  result.viewports[vp.key] = { buttons };
  check(`${vp.key} 미러 옵션 13개`, buttons.length === 13 && OPTION_LABELS.every((t) => buttons.some((b) => b.text === t)), buttons.map((b) => b.text));
  check(`${vp.key} 미러 옵션 전부 44px 이상`, buttons.every((b) => b.h >= 44), buttons.filter((b) => b.h < 44));
  const layout = await page.evaluate(() => ({
    horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth,
    docScrollWidth: document.documentElement.scrollWidth,
  }));
  result.viewports[vp.key].layout = layout;
  check(`${vp.key} 미러 옵션 펼침 가로 넘침 0`, !layout.horizontalOverflow, layout.docScrollWidth);
  // 초기 상태: 패턴만 단일 선택
  verifyMirrorDom(`${vp.key} 초기 상태 단일 패턴`, await readMirror(page), ui.MIRROR_PRACTICE_SELECTION_NONE, 'C1');

  if (vp.full) {
    // 전이 쌍 13×13 전수 — 각 쌍은 패턴만으로 초기화 후 A → B 클릭
    let pairFails = 0;
    for (const labelA of OPTION_LABELS) {
      const stateA = ui.nextMirrorPracticeSelection(ui.MIRROR_PRACTICE_SELECTION_NONE, optionToAction(labelA));
      for (const labelB of OPTION_LABELS) {
        await clickLabel(page, '패턴만');
        await clickLabel(page, labelA);
        const domA = await readMirror(page);
        const okA = verifyMirrorDom(`${vp.key} A ${labelA}`, domA, stateA, 'C1');
        await clickLabel(page, labelB);
        const domB = await readMirror(page);
        const stateB = ui.nextMirrorPracticeSelection(stateA, optionToAction(labelB));
        const okB = verifyMirrorDom(`${vp.key} ${labelA}→${labelB}`, domB, stateB, 'C1');
        if (!okA || !okB) pairFails += 1;
      }
    }
    result.pairs = { total: 169, fails: pairFails };
    check('390x844 전이 쌍 169 전수 불일치 0', pairFails === 0, pairFails);

    // 트리플 표본 60 (결정론)
    let seed = 0x1234567;
    const nextRand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed; };
    let tripleFails = 0;
    const triples = [];
    for (let i = 0; i < 60; i += 1) {
      const seq = [OPTION_LABELS[nextRand() % 13], OPTION_LABELS[nextRand() % 13], OPTION_LABELS[nextRand() % 13]];
      await clickLabel(page, '패턴만');
      let state = ui.MIRROR_PRACTICE_SELECTION_NONE;
      let ok = true;
      for (const label of seq) {
        await clickLabel(page, label);
        state = ui.nextMirrorPracticeSelection(state, optionToAction(label));
        ok = verifyMirrorDom(`390x844 triple ${seq.join('→')}`, await readMirror(page), state, 'C1') && ok;
      }
      if (!ok) tripleFails += 1;
      triples.push({ seq, finalPressed: expectedPressedLabel(state) });
    }
    result.triples = { total: 60, fails: tripleFails, sample: triples.slice(0, 8) };
    check('390x844 트리플 표본 60 불일치 0', tripleFails === 0, tripleFails);

    // DEF-01 재현 시나리오 화면
    await clickLabel(page, '패턴만');
    await clickLabel(page, '반격 타이밍만 연습');
    await clickLabel(page, '2단계');
    const def1a = await readMirror(page);
    result.viewports[vp.key].def01CounterToStage = def1a;
    verifyMirrorDom('390x844 DEF-01 반격→2단계', def1a, { stage: 2, cycle: 0, counterOnly: false, rampage: false }, 'C1');
    await page.screenshot({ path: join(SHOT_DIR, 'def01-counter-to-stage-390.png') });
    await clickLabel(page, '패턴만');
    await clickLabel(page, '최종 폭주 연습');
    await clickLabel(page, '4사이클');
    const def1b = await readMirror(page);
    result.viewports[vp.key].def01RampageToCycle = def1b;
    verifyMirrorDom('390x844 DEF-01 폭주→4사이클', def1b, { stage: 0, cycle: 4, counterOnly: false, rampage: false }, 'C1');
    await page.screenshot({ path: join(SHOT_DIR, 'def01-rampage-to-cycle-390.png') });

    // 시작 → 전투 헤더·상태 바 일치 (각 모드)
    const scenarios = [
      { clicks: ['반격 타이밍만 연습', '2단계'], tier: '기본형', header: '연습 · 2단계', status: ['2단계', '기본형', '기록 미저장'], intro: '2단계 연습' },
      { clicks: ['반격 타이밍만 연습', '2단계'], tier: '강화형', header: '연습 · 2단계', status: ['2단계', '강화형', '기록 미저장'], intro: '2단계 연습' },
      { clicks: ['최종 폭주 연습', '4사이클'], tier: '강화형', header: '연습 · 무한 4사이클', status: ['무한 4사이클', '강화형 미적용(기본형과 동일)', '기록 미저장'], intro: '무한 4사이클' },
      { clicks: ['1단계'], tier: '기본형', header: '연습 · 1단계', status: ['1단계', '기본형'], intro: '1단계 연습' },
      { clicks: ['10사이클'], tier: '기본형', header: '연습 · 무한 10사이클', status: ['무한 10사이클', '기본형(강화형과 동일)'], intro: '무한 10사이클' },
      { clicks: ['반격 타이밍만 연습'], tier: '기본형', header: '연습 · 반격 타이밍', status: ['반격 타이밍', '기본형(강화형과 동일)'], intro: '반격 타이밍' },
      { clicks: ['최종 폭주 연습'], tier: '기본형', header: '연습 · 최종 폭주', status: ['최종 폭주', '기본형(강화형과 동일)'], intro: '최종 폭주' },
      { clicks: ['패턴만'], tier: '기본형', header: '연습 · 되감긴 시계', status: ['되감긴 시계', '기본형'], intro: '되감긴 시계' },
    ];
    for (const sc of scenarios) {
      await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(150);
      await openPracticeMirror(page);
      for (const label of sc.clicks) await clickLabel(page, label);
      const startBtn = page.locator('div.sticky.bottom-0 button').filter({ hasText: sc.tier }).first();
      await startBtn.scrollIntoViewIfNeeded();
      await startBtn.click();
      await page.waitForTimeout(450);
      const dom = await page.evaluate(() => {
        const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
        const spans = [...document.querySelectorAll('span')].map((el) => norm(el.innerText));
        const header = spans.find((t) => /^연습 · /.test(t)) ?? '';
        const statusEl = document.querySelector('[role="status"][aria-label="연습 상태"]');
        const status = norm(statusEl?.innerText);
        const bodyText = norm(document.body.innerText);
        return { header, status, bodyText: bodyText.slice(0, 4000), hasCanvas: Boolean(document.querySelector('canvas')) };
      });
      const ok = dom.header === sc.header && sc.status.every((s) => dom.status.includes(s)) && dom.bodyText.includes(sc.intro) && dom.hasCanvas;
      result.startChecks.push({ ...sc, dom, ok });
      check(`390x844 시작 ${sc.clicks.join('+')} ${sc.tier} → ${sc.header}`, ok, dom);
    }
    await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(150);
    await openPracticeMirror(page);
    await clickLabel(page, '반격 타이밍만 연습');
    await clickLabel(page, '8사이클');
    await page.screenshot({ path: join(SHOT_DIR, 'mirror-selection-390.png') });
  } else {
    // 320/768: 옵션별 클릭 1회 + DEF-01 2건
    for (const label of OPTION_LABELS) {
      await clickLabel(page, '패턴만');
      await clickLabel(page, label);
      const state = ui.nextMirrorPracticeSelection(ui.MIRROR_PRACTICE_SELECTION_NONE, optionToAction(label));
      verifyMirrorDom(`${vp.key} 클릭 ${label}`, await readMirror(page), state, 'C1');
    }
    await clickLabel(page, '패턴만');
    await clickLabel(page, '반격 타이밍만 연습');
    await clickLabel(page, '2단계');
    verifyMirrorDom(`${vp.key} DEF-01 반격→2단계`, await readMirror(page), { stage: 2, cycle: 0, counterOnly: false, rampage: false }, 'C1');
  }

  // 보이드 강화 안내(가장 긴 문구 포함) 레이아웃 — 가로 넘침 0 · 시작 버튼 화면 안 · 44px
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(150);
  await page.getByRole('button', { name: '패턴 연습' }).scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: '패턴 연습' }).click();
  await page.waitForTimeout(100);
  await page.locator('[role="group"][aria-label="연습할 보스 선택"] button', { hasText: '보이드' }).click();
  await page.waitForTimeout(40);
  for (const option of ui.PRACTICE_PATTERNS.void) {
    await page.locator('[role="group"][aria-label="연습할 패턴 선택"] button').filter({ hasText: option.label }).click();
    await page.waitForTimeout(30);
    const note = await page.evaluate(() => {
      const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
      const ps = document.querySelectorAll('div.sticky.bottom-0 p');
      const btns = [...document.querySelectorAll('div.sticky.bottom-0 button')].map((b) => {
        const r = b.getBoundingClientRect();
        return { text: norm(b.innerText), top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height) };
      });
      return {
        stickyHeading: norm(ps[0]?.innerText),
        stickyNote: norm(ps[1]?.innerText),
        horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth,
        btns,
        innerHeight: window.innerHeight,
        stickyBottom: Math.round(document.querySelector('div.sticky.bottom-0').getBoundingClientRect().bottom),
      };
    });
    const expected = ui.practiceTierNote({ bossId: 'void', pattern: option.value, tier: 'enhanced' });
    result.notes[`${vp.key}/void/${option.value}`] = note;
    check(`${vp.key} 보이드 ${option.label} 강화 안내 일치`, note.stickyNote === expected, { actual: note.stickyNote, expected });
    check(`${vp.key} 보이드 ${option.label} 가로 넘침 0`, !note.horizontalOverflow, note.horizontalOverflow);
    check(`${vp.key} 보이드 ${option.label} 시작 버튼 2개 화면 안·44px+`,
      note.btns.length === 2 && note.btns.every((b) => b.h >= 44 && b.top >= 0 && b.bottom <= note.innerHeight + 0.5), note.btns);
    if (option.value === 'orbit') await page.screenshot({ path: join(SHOT_DIR, `void-orbit-note-${vp.key}.png`) });
  }
  // 기어 나이트 투척 안내(정정 문구)
  await page.locator('[role="group"][aria-label="연습할 보스 선택"] button', { hasText: '기어 나이트' }).click();
  await page.waitForTimeout(40);
  await page.locator('[role="group"][aria-label="연습할 패턴 선택"] button').filter({ hasText: '기어 던지기' }).click();
  await page.waitForTimeout(30);
  const gearNote = await page.evaluate(() => (document.querySelectorAll('div.sticky.bottom-0 p')[1]?.innerText || '').replace(/\s+/g, ' ').trim());
  result.notes[`${vp.key}/gearknight/throw`] = gearNote;
  check(`${vp.key} 기어 던지기 강화 안내 정정 문구`,
    gearNote === '강화형은 첫 투척 0.8초 후 교차 방향으로 기어를 한 번 더 던지며, 이 공격을 3초 주기로 반복합니다.', gearNote);
  check(`${vp.key} 기어 던지기 안내에 과거 문구 없음`, !gearNote.includes('두 방향으로 0.8초 간격 번갈아'), gearNote);

  await context.close();
}

await browser.close();
server.close();
result.finishedAt = new Date().toISOString();
writeFileSync(join(OUT_DIR, 'selection-qa.json'), JSON.stringify(result, null, 2));
console.log(`checks pass=${result.checks.pass} fail=${result.checks.fail} dbRequests=${result.dbRequests} pageErrors=${result.pageErrors.length}`);
if (result.checks.fail > 0) {
  console.error(result.checks.failures.join('\n'));
  process.exit(1);
}
