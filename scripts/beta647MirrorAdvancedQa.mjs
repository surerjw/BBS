/**
 * CMD-20261225-052 P0-B — 미러 고급 연습 옵션 실제 브라우저 복원 QA.
 * 대상: 2단계 · 4단계 · 무한 4사이클 · 무한 10사이클 · 반격 타이밍 · 최종 폭주.
 * 흐름: 모드 선택 → 연습 시작 → 연습 종료(QA 상태 주입 패배) → 패턴 선택으로 → 선택값 확인 → 같은 모드 재시작 → 실제 실행 확인.
 * 합격 기준: aria-pressed 중복 0 · 실제 실행 불일치 0 · 최근 티어 표시 오류 0.
 *
 * 실행:
 *   PATH=/workspace/tools/node20/bin:$PATH PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/beta647MirrorAdvancedQa.mjs
 * 결과: docs/data/beta-647/precheck/mirror-advanced.json · precheck/shots/
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { gotoTitle, openPractice, chooseBossAndPattern, bodyText, launchQa, makeChecks, writeResult } from './practiceUx2Cmd051Lib.mjs';

const PORT = Number(process.env.QA_PORT ?? 5162);
const OUT_DIR = join('docs', 'data', 'beta-647', 'precheck');
const SHOT_DIR = join(OUT_DIR, 'shots');
mkdirSync(SHOT_DIR, { recursive: true });

const result = { meta: { cmd: 'CMD-20261225-052', kind: 'mirror-advanced-practice-restore-browser-qa', at: new Date().toISOString() }, cases: [], errors: [], consoleErrors: [], failedRequests: [], dbRequests: 0 };
const check = makeChecks(result);
const qa = await launchQa({ port: PORT, outDir: OUT_DIR, viewport: { width: 390, height: 844 } });
const { page, baseUrl } = qa;

async function readMirrorExt() {
  return page.evaluate(() => {
    const canvas = [...document.querySelectorAll('canvas')].find((c) => c.width === 480 && c.height === 480);
    if (!canvas) return null;
    const fk = Object.keys(canvas).find((k) => k.startsWith('__reactFiber$'));
    if (!fk) return null;
    let root = canvas[fk];
    while (root.return) root = root.return;
    const refs = [];
    const stack = [root];
    let g = 0;
    while (stack.length && g < 8000) {
      g += 1;
      const f = stack.pop();
      if (!f) continue;
      let hook = f.memoizedState;
      let hi = 0;
      while (hook && hi < 260) {
        const ms = hook.memoizedState;
        if (ms && typeof ms === 'object' && ms.current && typeof ms.current === 'object') refs.push(ms.current);
        hook = hook.next; hi += 1;
      }
      if (f.child) stack.push(f.child);
      if (f.sibling) stack.push(f.sibling);
    }
    const state = refs.find((c) => c.program && typeof c.clock === 'number' && Array.isArray(c.particles) && !c.boss && !c.engine && !c.gk);
    const flow = refs.find((c) => c.mode && typeof c.overlay === 'string' && typeof c.hp === 'number' && typeof c.hits === 'number' && typeof c.cycle === 'number' && 'rampage' in c);
    if (!state || !flow) return null;
    const p = state.program;
    return {
      overlay: flow.overlay, mode: flow.mode, flowDifficulty: flow.difficulty, flowStage: flow.stage, flowCycle: flow.cycle,
      rampage: flow.rampage, hp: flow.hp, hits: flow.hits, clock: state.clock, tick: state.tick, counterTimer: state.counterTimer,
      program: { difficulty: p.difficulty, stage: p.stage, cycle: p.cycle, window: p.window, delta: p.delta, cloneCount: p.cloneCount, units: p.units?.length },
      keys: state.keys.size,
    };
  });
}

/** QA 상태 주입 — 패배 오버레이까지 빠르게 도달(제품 코드 무수정, 실제 rAF 실행과 구분). */
async function injectMirrorDefeat() {
  return page.evaluate(() => {
    const canvas = [...document.querySelectorAll('canvas')].find((c) => c.width === 480 && c.height === 480);
    if (!canvas) return 'no-canvas';
    const fk = Object.keys(canvas).find((k) => k.startsWith('__reactFiber$'));
    if (!fk) return 'no-fiber';
    let root = canvas[fk];
    while (root.return) root = root.return;
    const stack = [root];
    let g = 0;
    while (stack.length && g < 8000) {
      g += 1;
      const f = stack.pop();
      if (!f) continue;
      let hook = f.memoizedState;
      let hi = 0;
      while (hook && hi < 260) {
        const ms = hook.memoizedState;
        if (ms && typeof ms === 'object' && ms.mode === 'practice' && 'rampage' in ms && typeof ms.hp === 'number' && typeof ms.overlay === 'string' && hook.queue && typeof hook.queue.dispatch === 'function') {
          hook.queue.dispatch({ ...ms, hp: 0, overlay: 'defeat', pausedFrom: 'defeat' });
          return 'dispatched';
        }
        hook = hook.next; hi += 1;
      }
      if (f.child) stack.push(f.child);
      if (f.sibling) stack.push(f.sibling);
    }
    return 'not-found';
  });
}

async function selectionState() {
  return page.evaluate(() => {
    const allOptionBtns = [...document.querySelectorAll('details button')].filter((b) => b.hasAttribute('aria-pressed'));
    const pressed = allOptionBtns.filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => (b.textContent ?? '').replace(/\s+/g, ' ').trim());
    const pressedAll = allOptionBtns.filter((b) => b.getAttribute('aria-pressed') === 'true').length;
    const summary = document.querySelector('details summary')?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
    const startBar = document.querySelector('[data-practice-start-bar]')?.innerText.replace(/\s+/g, ' ').trim() ?? '';
    const tierButtons = [...document.querySelectorAll('[data-practice-start-bar] button')].map((b) => ({ text: b.innerText.replace(/\s+/g, ' ').trim(), recent: b.innerText.includes('최근 선택') }));
    const pressedBoss = [...document.querySelectorAll('[aria-label="연습할 보스 선택"] button')].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent.trim());
    const pressedPattern = [...document.querySelectorAll('[aria-label="연습할 패턴 선택"] button')].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent.trim());
    const stageLabels = [...document.querySelectorAll('[aria-label="미러 단계 선택"] button')].map((b) => ({ label: b.textContent.trim(), pressed: b.getAttribute('aria-pressed') === 'true' }));
    const cycleLabels = [...document.querySelectorAll('[aria-label="미러 무한 사이클 선택"] button')].map((b) => ({ label: b.textContent.trim(), pressed: b.getAttribute('aria-pressed') === 'true' }));
    return { hasPracticeSelect: Boolean(document.querySelector('[aria-label="연습할 패턴 선택"]')), optionCount: allOptionBtns.length, pressed, pressedAll, summary, startBar, tierButtons, pressedBoss, pressedPattern, stageLabels, cycleLabels };
  });
}

const CASES = [
  {
    id: 'stage2-basic', optionKind: 'stage', optionLabel: '2단계', tier: 'basic', expectedPressed: '2단계', primary: '2단계', header: '연습 · 2단계', status: '기본형',
    intro: '2단계 연습 — 기본형 · 기록·업적·통계에 반영되지 않습니다.',
    expectRun: (r) => r.overlay === 'bossTurn' && r.program.stage === 2 && r.program.difficulty === 'normal' && r.program.cycle === 1 && r.program.units === 6 && r.program.window === 450,
  },
  {
    id: 'stage4-enhanced', optionKind: 'stage', optionLabel: '4단계', tier: 'enhanced', expectedPressed: '4단계', primary: '4단계', header: '연습 · 4단계', status: '강화형',
    intro: '4단계 연습 — 강화형 · 기록·업적·통계에 반영되지 않습니다.',
    expectRun: (r) => r.overlay === 'bossTurn' && r.program.stage === 4 && r.program.difficulty === 'hard' && r.program.cloneCount === 2 && r.program.delta === 26 && r.program.units === 6,
  },
  {
    id: 'cycle4-basic', optionKind: 'cycle', optionLabel: '4사이클', tier: 'basic', expectedPressed: '4사이클', primary: '무한 4사이클', header: '연습 · 무한 4사이클', status: '기본형(강화형과 동일)',
    intro: '무한 4사이클 연습 — 기본형(강화형과 동일) · 기록·업적·통계에 반영되지 않습니다.',
    expectRun: (r) => r.overlay === 'bossTurn' && r.program.cycle === 4 && r.program.window === 600 && r.program.difficulty === 'impossible' && r.program.delta === 21,
  },
  {
    id: 'cycle10-basic', optionKind: 'cycle', optionLabel: '10사이클', tier: 'basic', expectedPressed: '10사이클', primary: '무한 10사이클', header: '연습 · 무한 10사이클', status: '기본형(강화형과 동일)',
    intro: '무한 10사이클 연습 — 기본형(강화형과 동일) · 기록·업적·통계에 반영되지 않습니다.',
    expectRun: (r) => r.overlay === 'bossTurn' && r.program.cycle === 10 && r.program.window === 600 && r.program.difficulty === 'impossible' && r.program.delta === 18,
  },
  {
    id: 'counter-basic', optionKind: 'counter', optionLabel: '반격 타이밍만 연습', tier: 'basic', expectedPressed: '반격 타이밍만 연습', primary: '반격 타이밍', header: '연습 · 반격 타이밍', status: '기본형(강화형과 동일)',
    intro: '반격 타이밍 연습 — 기본형(강화형과 동일) · 기록·업적·통계에 반영되지 않습니다.',
    expectRun: (r) => r.overlay === 'playerTurn' && r.counterTimer > 0 && r.counterTimer <= 270 && r.program.window === 450 && r.program.difficulty === 'normal',
  },
  {
    id: 'rampage-basic', optionKind: 'rampage', optionLabel: '최종 폭주 연습', tier: 'basic', expectedPressed: '최종 폭주 연습', primary: '최종 폭주', header: '연습 · 최종 폭주', status: '기본형(강화형과 동일)',
    intro: '최종 폭주 연습 — 기본형(강화형과 동일) · 기록·업적·통계에 반영되지 않습니다.',
    expectRun: (r) => r.overlay === 'bossTurn' && r.program.window === 1440 && r.program.difficulty === 'impossible' && r.program.units === 16 && r.program.delta === 24,
  },
];

await gotoTitle(page, baseUrl);
const storageBefore = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)])));

for (const c of CASES) {
  const out = { id: c.id };
  await gotoTitle(page, baseUrl);
  await openPractice(page);
  await chooseBossAndPattern(page, 'mirror', '되감긴 시계');
  // 추가 연습 옵션 펼치기
  await page.locator('details summary').first().click();
  await page.waitForTimeout(60);
  if (c.optionKind === 'stage') {
    await page.locator('[aria-label="미러 단계 선택"] button').filter({ hasText: new RegExp(`^${c.optionLabel}$`) }).click();
  } else if (c.optionKind === 'cycle') {
    await page.locator('[aria-label="미러 무한 사이클 선택"] button').filter({ hasText: new RegExp(`^${c.optionLabel}$`) }).click();
  } else {
    await page.locator('details button').filter({ hasText: c.optionLabel }).first().click();
  }
  await page.waitForTimeout(80);

  // 1) 모드 선택 확인 — aria-pressed 단일
  const sel1 = await selectionState();
  out.select = sel1;
  check(`${c.id} 옵션 버튼 13개`, sel1.optionCount === 13, sel1.optionCount);
  check(`${c.id} 모드 선택 aria-pressed 정확히 1개`, sel1.pressedAll === 1 && sel1.pressed[0]?.startsWith(c.expectedPressed), { pressedAll: sel1.pressedAll, pressed: sel1.pressed });
  check(`${c.id} 선택 summary 현재 표시`, sel1.summary.includes(`현재: ${c.primary}`), sel1.summary);
  check(`${c.id} 시작 바 라벨 일치`, sel1.startBar.includes(`연습 시작 · 미러 · ${c.primary}`), sel1.startBar.slice(0, 160));
  check(`${c.id} 선택 시작 바 기본/강화 버튼`, sel1.tierButtons.some((b) => b.text.startsWith('기본형')) && sel1.tierButtons.some((b) => b.text.startsWith('강화형')), sel1.tierButtons.map((b) => b.text.slice(0, 20)));

  // 2) 연습 시작 → 인트로 → 실제 실행 확인 #1
  const tierWord = c.tier === 'enhanced' ? '강화형' : '기본형';
  await page.locator('[data-practice-start-bar] button').filter({ hasText: new RegExp(`^${tierWord}`) }).click();
  await page.getByRole('button', { name: '연습 시작' }).waitFor({ timeout: 8000 });
  const intro = await bodyText(page);
  check(`${c.id} 인트로 라벨·문구 일치`, intro.includes(c.header) && intro.includes(c.intro), { header: intro.includes(c.header), intro: intro.includes(c.intro) });
  await page.getByRole('button', { name: '연습 시작' }).click();
  await page.waitForTimeout(320);
  const run1 = await readMirrorExt();
  out.run1 = run1;
  check(`${c.id} 1차 실제 실행 일치`, Boolean(run1) && c.expectRun(run1), run1);
  check(`${c.id} 1차 실행 중 헤더·상태`, (await bodyText(page)).includes(c.header) && (await bodyText(page)).includes(c.status), { header: c.header, status: c.status });

  // 3) 연습 종료(QA 상태 주입 패배) → 패배 3버튼 확인 → 패턴 선택으로
  const inj = await injectMirrorDefeat();
  out.injectDefeat = inj;
  check(`${c.id} 패배 오버레이 도달(QA 상태 주입)`, inj === 'dispatched', inj);
  await page.getByRole('button', { name: '같은 패턴 다시' }).waitFor({ timeout: 4000 });
  const defeatText = await bodyText(page);
  check(`${c.id} 패배 3버튼 + 연습 모드 문구`, ['같은 패턴 다시', '패턴 선택으로', '타이틀로', '연습 모드 · 기록 미저장'].every((x) => defeatText.includes(x)), defeatText.slice(0, 200));
  if (c.id === 'stage4-enhanced' || c.id === 'counter-basic') await page.screenshot({ path: join(SHOT_DIR, `mirror-advanced-defeat-${c.id}-390x844.png`) }).catch(() => {});
  await page.getByRole('button', { name: '패턴 선택으로' }).click();
  await page.waitForTimeout(260);

  // 4) 선택값 복원 확인
  const sel2 = await selectionState();
  out.restored = sel2;
  check(`${c.id} 패턴 선택으로 → 연습 선택 화면`, sel2.hasPracticeSelect, sel2.hasPracticeSelect);
  check(`${c.id} 보스 유지(미러)`, sel2.pressedBoss.length === 1 && sel2.pressedBoss[0] === '미러', sel2.pressedBoss);
  check(`${c.id} 패턴 유지`, sel2.pressedPattern.length === 1 && sel2.pressedPattern[0].includes('되감긴 시계'), sel2.pressedPattern);
  check(`${c.id} 옵션 aria-pressed 중복 0(정확히 1개)`, sel2.pressedAll === 1 && sel2.pressed[0]?.startsWith(c.expectedPressed), { pressedAll: sel2.pressedAll, pressed: sel2.pressed });
  check(`${c.id} 옵션 summary 현재 복원`, sel2.summary.includes(`현재: ${c.primary}`), sel2.summary);
  const noteOk = c.optionKind === 'stage'
    ? sel2.startBar.includes('강화형은 어려움 난이도 수치로 해당 단계를 연습합니다.') || sel2.startBar.includes('기본형은 보통 수치')
    : sel2.startBar.includes('기본형/강화형 선택이 적용되지 않습니다');
  check(`${c.id} 시작 바 라벨·티어 안내 복원`, sel2.startBar.includes(`연습 시작 · 미러 · ${c.primary}`) && noteOk, sel2.startBar.slice(0, 240));
  check(`${c.id} 직전 티어 최근 선택 표시 정확`, sel2.tierButtons.filter((b) => b.recent).length === 1 && sel2.tierButtons.find((b) => b.recent)?.text.startsWith(tierWord), sel2.tierButtons);
  if (c.id === 'stage4-enhanced' || c.id === 'counter-basic') await page.screenshot({ path: join(SHOT_DIR, `mirror-advanced-restored-${c.id}-390x844.png`) }).catch(() => {});

  // 5) 같은 모드 재시작 → 실제 실행 확인 #2
  await page.locator('[data-practice-start-bar] button').filter({ hasText: new RegExp(`^${tierWord}`) }).click();
  await page.getByRole('button', { name: '연습 시작' }).waitFor({ timeout: 8000 });
  const intro2 = await bodyText(page);
  check(`${c.id} 재시작 인트로 일치`, intro2.includes(c.header) && intro2.includes(c.intro), { header: intro2.includes(c.header), intro: intro2.includes(c.intro) });
  await page.getByRole('button', { name: '연습 시작' }).click();
  await page.waitForTimeout(320);
  const run2 = await readMirrorExt();
  out.run2 = run2;
  check(`${c.id} 재시작 실제 실행 일치`, Boolean(run2) && c.expectRun(run2), run2);

  // 6) 타이틀로 복귀
  await page.locator('button').filter({ hasText: /^타이틀로$/ }).first().click();
  await page.waitForTimeout(220);
  const titleText = await bodyText(page);
  check(`${c.id} 타이틀로 → 메인 타이틀 복귀`, titleText.includes('보스전 도전'), titleText.slice(0, 120));
  result.cases.push(out);
}

// 7) 저장 불변 — 기록·업적 localStorage 시드 그대로, DB 0
const storageAfter = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)])));
check('저장 불변(기록·업적 시드 동일)', JSON.stringify(storageBefore) === JSON.stringify(storageAfter), { before: Object.keys(storageBefore), after: Object.keys(storageAfter) });

result.errors = qa.errors; result.consoleErrors = qa.consoleErrors; result.failedRequests = qa.failedRequests; result.dbRequests = qa.getDbRequests();
check('pageerror 0', qa.errors.length === 0, qa.errors.slice(0, 3));
check('console error 0', qa.consoleErrors.length === 0, qa.consoleErrors.slice(0, 3));
check('실패 요청 0', qa.failedRequests.length === 0, qa.failedRequests.slice(0, 3));
check('운영 DB 요청 0', qa.getDbRequests() === 0, qa.getDbRequests());

writeResult(join(OUT_DIR, 'mirror-advanced.json'), result);
console.log(`mirror-advanced: pass=${result.checks.pass} fail=${result.checks.fail}`);
if (result.checks.fail) console.log(result.checks.failures.slice(0, 30).join('\n'));
await qa.context.close(); await qa.browser.close(); qa.server.close();
process.exit(result.checks.fail ? 1 : 0);
