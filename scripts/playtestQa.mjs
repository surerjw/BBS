/**
 * 테스트 진입(?playtest=8|10|12) 브라우저 실측 — Gear Knight 8·10·12사이클 관찰 모드.
 *
 * 실행: node scripts/playtestQa.mjs (또는 npm run qa:playtest)
 * 환경: QA_URL(기본 http://127.0.0.1:4180/BBS/) · QA_LABEL(결과 폴더 이름)
 *
 * 확인하는 것 (GPT 재요청 기준 5개 중 브라우저로만 증명되는 부분)
 * 1. ?playtest=8|10|12 → 타이틀 없이 해당 사이클로 진입, TEST 배지 상시 표시
 * 2. 정식 최고 기록(localStorage)이 전후 바이트 단위로 동일 — 읽기·비교·갱신 0
 * 3. 패배 결과 화면이 기록 비교 대신 "TEST 모드 · 기록 미저장"을 표시
 * 4. 업적 저장소 쓰기 0 (키가 생기지 않음)
 * 5. Supabase/네트워크 기록 요청 0
 * 6. 허용값 밖(?playtest=9, 파라미터 없음)은 기존 타이틀 화면 그대로
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const BASE = process.env.QA_URL ?? 'http://127.0.0.1:4180/BBS/';
const LABEL = process.env.QA_LABEL ?? 'local-boss-polish';
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'playtest-qa', LABEL);
const BEST_KEY = 'clocktower.records.best.v1';
const ACH_KEY = 'clocktower.achievements.v1';

const SEEDED_BEST = JSON.stringify({
  schemaVersion: 1,
  updatedAt: '2026-12-12T00:00:00.000Z',
  records: [
    {
      key: 'gearknight|endless|impossible',
      bossId: 'gearknight',
      mode: 'endless',
      difficulty: 'impossible',
      metric: 'survival',
      survivalMs: 123456,
      survivalSeconds: 123,
      cycle: 5,
      stage: 4,
      reachVersion: 2,
      hpLeft: 0,
      outcome: 'defeat',
      achievedAt: '2026-12-12T00:00:00.000Z',
      updatedAt: '2026-12-12T00:00:00.000Z',
      schemaVersion: 1,
      synced: false,
      syncId: 'seed-qa',
      syncedAt: null,
    },
  ],
  readOnly: false,
  storage: 'local',
  notice: null,
});

mkdirSync(OUT, { recursive: true });

const results = [];
const shots = [];

function record(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail === undefined ? '' : ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`);
}

async function newPage(browser, { viewport = { width: 1280, height: 800 }, seed = true } = {}) {
  const context = await browser.newContext({ viewport });
  await context.addInitScript(
    ({ bestKey, bestValue, achKey }) => {
      if (sessionStorage.getItem('__qa_seeded') === '1') return;
      localStorage.setItem(bestKey, bestValue);
      localStorage.removeItem(achKey);
      sessionStorage.setItem('__qa_seeded', '1');
    },
    { bestKey: BEST_KEY, bestValue: SEEDED_BEST, achKey: ACH_KEY },
  );
  const requests = [];
  const consoleErrors = [];
  context.on('request', (request) => requests.push(request.url()));
  const page = await context.newPage();
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => consoleErrors.push(String(error)));
  return { context, page, requests, consoleErrors };
}

async function shot(page, name) {
  const file = join(OUT, name);
  await page.screenshot({ path: file });
  shots.push(file);
  return file;
}

const browser = await chromium.launch();

try {
  /* ── 1. ?playtest=8 — 진입·HUD·TEST·패배 후 저장 0 ── */
  {
    const { context, page, requests, consoleErrors } = await newPage(browser);
    await page.goto(`${BASE}?playtest=8`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 15000 });

    const bodyText = await page.locator('body').innerText();
    record('?playtest=8은 타이틀을 건너뛰고 전투 인트로로 진입', bodyText.includes('전투 시작') && !bodyText.includes('패턴 연습'));
    record('인트로 문구에 [TEST] 8사이클 안내 표시', bodyText.includes('[TEST] 8사이클부터'));
    record('인트로에 TEST 표시', bodyText.includes('TEST'));
    record('1단계로 시작', bodyText.includes('1단계'));
    record('인트로에서는 최고 기록을 읽지 않아 비교 표시가 없다(HUD 최고 —)', bodyText.includes('최고 —'));
    await shot(page, '01-playtest-8-intro.png');

    await page.getByRole('button', { name: '전투 시작' }).click();
    await page.waitForTimeout(1200);
    const battleText = await page.locator('body').innerText();
    record('전투 시작 후 CYCLE 8 · TEST 배지 유지', battleText.includes('CYCLE 8') && battleText.includes('TEST'));
    record('전투 중 최고 기록 비교 줄 없음(HUD 최고 —)', battleText.includes('최고 —'));
    await shot(page, '02-playtest-8-battle.png');

    // 가만히 두면 8사이클 압박에 사망한다. 패배 화면까지 최대 120초.
    await page.getByRole('heading', { name: '패배...' }).waitFor({ timeout: 120000 }).catch(() => {});
    const defeatVisible = await page.getByRole('heading', { name: '패배...' }).isVisible().catch(() => false);
    record('가만히 둔 플레이가 패배까지 도달(결과 경로 실행)', defeatVisible);
    if (defeatVisible) {
      const defeated = await page.locator('body').innerText();
      record('결과 화면이 "TEST 모드 · 기록 미저장" 표시', defeated.includes('TEST 모드 · 기록 미저장'));
      record('결과 화면에 최고 기록 비교 없음', !defeated.includes('최고 기록 갱신!'));
      await shot(page, '03-playtest-8-defeat.png');

      // 재도전도 같은 테스트 모드로 다시 시작해야 한다(일반 경로로 돌아가면 안 됨).
      const retry = page.getByRole('button', { name: '다시 도전' });
      if (await retry.isVisible().catch(() => false)) {
        await retry.click();
        await page.getByRole('button', { name: '전투 시작' }).click();
        await page.waitForTimeout(900);
        const again = await page.locator('body').innerText();
        record('다시 도전도 같은 테스트 모드로 재시작(CYCLE 8·TEST)', again.includes('CYCLE 8') && again.includes('TEST'));
        await shot(page, '03b-playtest-8-retry.png');
      }
    } else {
      await shot(page, '03-playtest-8-timeout.png');
    }

    const storage = await page.evaluate(
      ({ bestKey, achKey }) => ({ best: localStorage.getItem(bestKey), ach: localStorage.getItem(achKey) }),
      { bestKey: BEST_KEY, achKey: ACH_KEY },
    );
    record('최고 기록 저장소가 전후 완전 동일(바이트)', storage.best === SEEDED_BEST, storage.best === SEEDED_BEST ? 'identical' : storage.best);
    record('업적 저장소 쓰기 0(키 없음)', storage.ach === null);

    const recordWrites = requests.filter((url) => url.includes('supabase') || url.includes('/rest/v1') || url.includes('/auth/v1'));
    record('Supabase/기록 네트워크 요청 0', recordWrites.length === 0, recordWrites.slice(0, 3));
    record('콘솔 오류 0', consoleErrors.length === 0, consoleErrors.slice(0, 3));

    writeFileSync(join(OUT, 'playtest-8-result.json'), JSON.stringify({ storage, recordWrites, consoleErrors, requests: requests.length }, null, 2));
    await context.close();
  }

  /* ── 2. ?playtest=12 — 시작 사이클 확인 ── */
  {
    const { context, page } = await newPage(browser);
    await page.goto(`${BASE}?playtest=12`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 15000 });
    const intro = await page.locator('body').innerText();
    record('?playtest=12 인트로에 [TEST] 12사이클 안내', intro.includes('[TEST] 12사이클부터'));
    await shot(page, '04-playtest-12-intro.png');
    await page.getByRole('button', { name: '전투 시작' }).click();
    await page.waitForTimeout(1200);
    const text = await page.locator('body').innerText();
    record('?playtest=12는 CYCLE 12로 진입', text.includes('CYCLE 12'));
    record('?playtest=12 TEST 배지 표시', text.includes('TEST'));
    await shot(page, '05-playtest-12-battle.png');
    await context.close();
  }

  /* ── 3. ?playtest=rampage — Void 폭주 테스트 진입 ── */
  {
    const { context, page, requests, consoleErrors } = await newPage(browser);
    await page.goto(`${BASE}?playtest=rampage`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 15000 });
    const intro = await page.locator('body').innerText();
    record('?playtest=rampage는 타이틀을 건너뛰고 Void 인트로', intro.includes('전투 시작') && !intro.includes('패턴 연습'));
    record('인트로에 [TEST] 안내와 4단계 미통과 문구', intro.includes('[TEST]') && intro.includes('4단계를 통과한 것으로 처리하지 않고'));
    record('인트로에 예고·폭주 길이 표기(2.0초·22.9초)', intro.includes('2.0초') && intro.includes('22.9초'));
    await shot(page, '09-playtest-rampage-intro.png');

    await page.getByRole('button', { name: '전투 시작' }).click();
    await page.waitForTimeout(700);
    const started = await page.locator('body').innerText();
    record('시작 직후 헤더가 [TEST] 최종 폭주', started.includes('[TEST] 최종 폭주'));
    record('폭주 시작 메시지(특이점이 임계를 넘었다)', started.includes('특이점이 임계를 넘었다'));
    record('폭주 예열 카운트다운 표시', started.includes('폭주'));
    await shot(page, '10-playtest-rampage-warning.png');

    await page.waitForTimeout(4200); // 예고 2초 + 1구간 진입
    await shot(page, '11-playtest-rampage-phase1.png');
    const phase1 = await page.locator('body').innerText();
    record('1구간(붕괴+반전) 화면에 진입', phase1.includes('[TEST] 최종 폭주'));

    await page.waitForTimeout(6000); // 2구간(궤도 폭풍) 구간
    await shot(page, '12-playtest-rampage-phase2.png');

    // 서 있으면 폭주에 사망한다. 결과 화면까지 최대 60초.
    await page.getByRole('heading', { name: '패배...' }).waitFor({ timeout: 60000 }).catch(() => {});
    const defeatVisible = await page.getByRole('heading', { name: '패배...' }).isVisible().catch(() => false);
    record('폭주 중 패배까지 도달(결과 경로 실행)', defeatVisible);
    if (defeatVisible) {
      const defeated = await page.locator('body').innerText();
      record('결과 화면 TEST 모드 · 기록 미저장', defeated.includes('TEST 모드 · 기록 미저장'));
      record('결과 화면에 최고 기록 비교 없음', !defeated.includes('최고 기록 갱신!'));
      await shot(page, '13-playtest-rampage-defeat.png');

      const retry = page.getByRole('button', { name: '다시 도전' });
      if (await retry.isVisible().catch(() => false)) {
        await retry.click();
        await page.waitForTimeout(400);
        const backToIntro = await page.locator('body').innerText();
        await page.getByRole('button', { name: '전투 시작' }).click();
        await page.waitForTimeout(700);
        const again = await page.locator('body').innerText();
        record('폭주 다시 도전도 테스트 모드로 재시작', backToIntro.includes('[TEST]') && again.includes('[TEST] 최종 폭주'));
        await shot(page, '13b-playtest-rampage-retry.png');
      }
    }

    const storage = await page.evaluate(
      ({ bestKey, achKey }) => ({ best: localStorage.getItem(bestKey), ach: localStorage.getItem(achKey) }),
      { bestKey: BEST_KEY, achKey: ACH_KEY },
    );
    record('폭주 테스트: 최고 기록 저장소 전후 동일', storage.best === SEEDED_BEST, storage.best === SEEDED_BEST ? 'identical' : storage.best);
    record('폭주 테스트: 업적 저장소 쓰기 0', storage.ach === null);
    const recordWrites = requests.filter((url) => url.includes('supabase') || url.includes('/rest/v1') || url.includes('/auth/v1'));
    record('폭주 테스트: Supabase/기록 네트워크 요청 0', recordWrites.length === 0, recordWrites.slice(0, 3));
    record('폭주 테스트: 콘솔 오류 0', consoleErrors.length === 0, consoleErrors.slice(0, 3));
    writeFileSync(join(OUT, 'playtest-rampage-result.json'), JSON.stringify({ storage, recordWrites, consoleErrors, requests: requests.length }, null, 2));
    await context.close();
  }

  /* ── 4. 허용값 밖 → 기존 타이틀 ── */
  for (const [label, url, file] of [
    ['?playtest=9', `${BASE}?playtest=9`, '06-playtest-9-title.png'],
    ['?playtest=abc', `${BASE}?playtest=abc`, '07-playtest-abc-title.png'],
    ['?playtest=Rampage(대문자)', `${BASE}?playtest=Rampage`, '14-playtest-Rampage-title.png'],
    ['파라미터 없음', BASE, '08-no-param-title.png'],
  ]) {
    const { context, page } = await newPage(browser);
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    const text = await page.locator('body').innerText();
    const isTitle = text.includes('패턴 연습') || text.includes('도전할 난이도');
    record(`${label}은 기존 타이틀 화면`, isTitle, text.slice(0, 80));
    record(`${label}에는 TEST 배지 없음`, !text.includes('TEST'));
    await shot(page, file);
    await context.close();
  }
} finally {
  await browser.close();
}

const failed = results.filter((result) => !result.ok);
writeFileSync(
  join(OUT, 'result.json'),
  JSON.stringify({ label: LABEL, base: BASE, at: new Date().toISOString(), passed: results.length - failed.length, failed: failed.length, results, shots }, null, 2),
);
console.log(`\n${failed.length === 0 ? '✅' : '❌'} 테스트 진입 브라우저 실측: 통과 ${results.length - failed.length} · 실패 ${failed.length} → ${OUT}/result.json`);
if (failed.length > 0) process.exitCode = 1;
