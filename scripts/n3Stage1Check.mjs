/**
 * N3 Stage 1 (익명 로그인 + 프로필 화면) 검증 자동화 — 로컬·Preview 공용 (CMD-20261212-032).
 *
 * 목적: 배포 한도가 풀린 뒤 Stage 1 Preview를 사람 손 없이 같은 순서로 확인하고 증거를 남긴다.
 *       지금은 로컬 빌드에 같은 스크립트를 돌려 절차 자체를 검증한다.
 *
 * 지키는 경계 (2026-12-12 GPT 승인):
 *   - 닉네임 실제 저장(profiles INSERT)은 실행하지 않는다. `QA_ALLOW_NICKNAME_SAVE=1`을
 *     명시하고 별도 승인을 받은 경우에만 저장 버튼을 누른다. 기본값은 0.
 *   - 기록 INSERT·RPC·DB DDL/DML을 실행하지 않는다. 이 스크립트는 화면과 읽기 요청만 다룬다.
 *   - 게임 코드는 건드리지 않는다. 검증 결과만 파일로 남긴다.
 *
 * 실행 예 (로컬 빌드, 127.0.0.1:4173 에서 서빙 중일 때):
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   NODE_PATH=/workspace/tmp-mobile-qa/node_modules \
 *   QA_URL=http://127.0.0.1:4173/ QA_LABEL=local-auth-on \
 *   QA_SUPABASE_URL=... QA_SUPABASE_ANON_KEY=... \
 *   node scripts/n3Stage1Check.mjs
 *
 * 실행 예 (배포 후 Preview):
 *   QA_URL=https://bbs-chrono-git-n3-client-integration-prep-surerjw.vercel.app/ QA_LABEL=preview \
 *   node scripts/n3Stage1Check.mjs
 *
 * 산출물: QA_OUT/result.json, QA_OUT/console.log, QA_OUT/*.png
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const URL_ = process.env.QA_URL || 'http://127.0.0.1:4173/';
const LABEL = process.env.QA_LABEL || 'local';
const OUT = process.env.QA_OUT || path.join('docs', 'data', 'n3-stage1-qa', LABEL);
const STATE = process.env.QA_STATE || path.join('.tmp-test', 'n3-stage1', 'storage.json');
const ALLOW_SAVE = process.env.QA_ALLOW_NICKNAME_SAVE === '1';
const MOBILE = process.env.QA_MOBILE === '1';
const SB_URL = (process.env.QA_SUPABASE_URL || '').replace(/\/+$/, '');
const SB_KEY = process.env.QA_SUPABASE_ANON_KEY || '';
const STEP_TIMEOUT = Number(process.env.QA_STEP_TIMEOUT || 20000);

fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(path.dirname(STATE), { recursive: true });

const viewport = MOBILE ? { width: 390, height: 844 } : { width: 1280, height: 800 };
const consoleLines = [];
const steps = [];
const requests = [];
const responses = [];
const failed = [];
const pageErrors = [];

function recordStep(id, title, ok, detail, extra = {}) {
  steps.push({ id, title, ok, detail, ...extra });
  const mark = ok ? 'PASS' : 'FAIL';
  console.log(`[${mark}] ${id} ${title} — ${detail}`);
}

function saveShot(page, name) {
  const file = path.join(OUT, `${name}.png`);
  return page.screenshot({ path: file, fullPage: false }).then(() => file);
}

/** Supabase 요청을 종류별로 분류한다(값이 아니라 경로만 본다). */
function classify(url) {
  const u = new URL(url);
  const p = u.pathname;
  if (!SB_URL || !url.startsWith(SB_URL)) return null;
  if (p.startsWith('/auth/v1/signup')) return { area: 'auth', kind: 'signup' };
  if (p.startsWith('/auth/v1/token')) return { area: 'auth', kind: 'token' };
  if (p.startsWith('/auth/v1/user')) return { area: 'auth', kind: 'user' };
  if (p.startsWith('/auth/v1/logout')) return { area: 'auth', kind: 'logout' };
  if (p.startsWith('/auth/v1/')) return { area: 'auth', kind: 'other' };
  if (p.startsWith('/rest/v1/rpc/')) return { area: 'rpc', kind: p.slice('/rest/v1/rpc/'.length) };
  if (p.startsWith('/rest/v1/')) {
    const table = p.slice('/rest/v1/'.length).split('?')[0];
    return { area: 'rest', kind: table };
  }
  return { area: 'other', kind: p };
}

/** 읽기 전용 행 수 조회(anon 키). 쓰기는 하지 않는다. 실패하면 status만 남긴다. */
async function countRows(table) {
  if (!SB_URL || !SB_KEY) return { ok: false, reason: 'no-supabase-env' };
  try {
    const res = await fetch(`${SB_URL}/rest/v1/${table}?select=id&limit=1`, {
      headers: { apikey: SB_KEY, authorization: `Bearer ${SB_KEY}`, prefer: 'count=exact' },
    });
    const range = res.headers.get('content-range') || '';
    const total = range.includes('/') ? range.split('/')[1] : null;
    return { ok: res.ok, status: res.status, count: total === '*' ? null : Number(total) };
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : String(error) };
  }
}

const browser = await chromium.launch({ args: ['--no-sandbox'] });
const context = await browser.newContext({
  viewport,
  deviceScaleFactor: MOBILE ? 3 : 1,
  locale: 'ko-KR',
  timezoneId: 'Asia/Seoul',
  storageState: fs.existsSync(STATE) ? STATE : undefined,
});

const page = await context.newPage();

page.on('console', (msg) => {
  const line = `${new Date().toISOString()} [${msg.type()}] ${msg.text()}`;
  consoleLines.push(line);
});
page.on('pageerror', (error) => pageErrors.push(String(error && error.message ? error.message : error)));
page.on('request', (req) => requests.push({ url: req.url(), method: req.method() }));
const recordsResponses = [];
page.on('response', async (res) => {
  if (res.status() >= 400) responses.push({ url: res.url(), status: res.status() });
  if (res.url().includes('/rest/v1/clock_tower_records')) {
    let length = null;
    try {
      const body = await res.json();
      length = Array.isArray(body) ? body.length : null;
    } catch { length = null; }
    recordsResponses.push({ status: res.status(), count: length, contentRange: res.headers()['content-range'] || null });
  }
});
page.on('requestfailed', (req) => failed.push({ url: req.url(), error: req.failure()?.errorText }));

const before = { records: await countRows('clock_tower_records'), profiles: await countRows('profiles') };

try {
  // 1) 타이틀 렌더
  await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: STEP_TIMEOUT });
  let titleOk = true;
  let titleDetail = '';
  try {
    await page.getByRole('button', { name: '보스전 도전' }).waitFor({ timeout: STEP_TIMEOUT });
    titleDetail = '보스전 도전 버튼 표시';
  } catch {
    titleOk = false;
    titleDetail = '타이틀 CTA(보스전 도전)가 나타나지 않음';
  }
  const canvasCount = await page.locator('canvas').count();
  const titleShot = await saveShot(page, '01-title');
  recordStep('S1', '타이틀 렌더', titleOk, `${titleDetail} · canvas ${canvasCount}개`, { shot: titleShot, canvasCount });

  // 2) 최근 전투 기록 로딩
  let recordsOk = false;
  let recordsDetail = '';
  let recordRows = 0;
  if (titleOk) {
    try {
      await page.getByRole('heading', { name: /최근 전투 기록/ }).waitFor({ timeout: STEP_TIMEOUT });
      const rowLocator = page.locator('ul > li', { hasText: /승리|패배/ });
      // 빈 목록 문구는 조회 완료 전에도 잠시 보이므로, 행·오류·서버 응답 중 하나로 종료를 판단한다.
      const deadline = Date.now() + STEP_TIMEOUT;
      let errored = 0;
      while (Date.now() < deadline) {
        recordRows = await rowLocator.count();
        errored = await page.getByText('기록을 불러올 수 없습니다.').count();
        const answeredZero = recordsResponses.length > 0 && recordsResponses.every((r) => r.count === 0);
        if (recordRows > 0 || errored > 0 || answeredZero) break;
        await page.waitForTimeout(250);
      }
      const loadFailed = errored;
      const emptyMessage = recordRows === 0 && loadFailed === 0 ? await page.getByText('아직 기록이 없습니다. 첫 도전의 주인공이 되어보세요!').count() : 0;
      const section = page.locator('div', { has: page.getByRole('heading', { name: /최근 전투 기록/ }) }).last();
      recordsOk = loadFailed === 0 && recordRows > 0;
      recordsDetail = loadFailed > 0
        ? '기록을 불러올 수 없습니다. 문구 표시'
        : emptyMessage > 0 ? '빈 목록 문구 표시(서버 0행)' : `${recordRows}건 표시`;
      await section.screenshot({ path: path.join(OUT, '02-records.png') }).catch(() => {});
    } catch (error) {
      recordsDetail = `기록 영역을 읽지 못함: ${error instanceof Error ? error.message : String(error)}`;
    }
  } else {
    recordsDetail = '타이틀 실패로 미실시';
  }
  recordStep('S2', '최근 전투 기록 로딩', recordsOk, recordsDetail, { rows: recordRows, responses: recordsResponses });

  // 3) 설정 → 계정
  let accountOk = false;
  let accountDetail = '';
  let accountLabel = '';
  if (titleOk) {
    try {
      await page.getByRole('button', { name: '설정 열기' }).click();
      await page.getByRole('heading', { name: 'SETTINGS' }).waitFor({ timeout: STEP_TIMEOUT });
      await page.getByRole('button', { name: /닉네임 (설정|미리보기)/ }).waitFor({ timeout: STEP_TIMEOUT });
      // 상태 문구는 세션 확인 뒤에 바뀌므로 확정될 때까지 기다린다.
      const deadline = Date.now() + STEP_TIMEOUT;
      let dialogText = '';
      while (Date.now() < deadline) {
        dialogText = await page.locator('dialog[aria-labelledby="settings-title"]').innerText();
        if (/익명 계정으로 플레이 중|게스트 \(|계정 연결됨/.test(dialogText)) break;
        await page.waitForTimeout(250);
      }
      accountLabel = dialogText.split('\n').map((l) => l.trim()).find((l) => /익명 계정으로 플레이 중|게스트|계정 연결됨/.test(l)) || '';
      accountOk = /익명 계정으로 플레이 중|게스트|계정 연결됨/.test(accountLabel);
      accountDetail = `계정 문구: ${accountLabel || '(없음)'}`;
      await saveShot(page, '03-settings-account');
    } catch (error) {
      accountDetail = `설정 화면을 열지 못함: ${error instanceof Error ? error.message : String(error)}`;
    }
  } else {
    accountDetail = '타이틀 실패로 미실시';
  }
  recordStep('S3', '설정 → 계정 상태 표시', accountOk, accountDetail, { accountLabel });

  // 4) 닉네임 화면 + 입력 검증 (서버 쓰기 없음)
  let nicknameOk = false;
  let nicknameDetail = '';
  let nicknameInfo = {};
  if (accountOk) {
    try {
      await page.getByRole('button', { name: /닉네임 (설정|미리보기)/ }).click();
      await page.getByRole('heading', { name: 'NICKNAME' }).waitFor({ timeout: STEP_TIMEOUT });
      const input = page.locator('#nickname-input');
      await input.waitFor({ timeout: STEP_TIMEOUT });

      // 4-1) 너무 짧은 값 → 클라이언트 검증 문구(서버 요청 없음)
      await input.fill('a');
      const shortHint = (await page.locator('#nickname-hint').innerText()).trim();

      // 4-2) 금칙어 → 클라이언트 검증 문구
      await input.fill('운영자');
      const reservedHint = (await page.locator('#nickname-hint').innerText()).trim();

      // 4-3) 허용 형식 → 미리보기와 키 표시, 저장 버튼은 누르지 않는다
      await input.fill('테스트기사');
      const previewVisible = await page.getByText('중복 비교 키:', { exact: false }).count();
      const saveButton = page.getByRole('button', { name: /닉네임 저장/ });
      const saveDisabled = await saveButton.isDisabled();
      const saveLabel = (await saveButton.innerText()).trim();

      nicknameInfo = { shortHint, reservedHint, previewVisible, saveDisabled, saveLabel, clickedSave: false };
      nicknameOk = previewVisible > 0 && !saveDisabled;
      nicknameDetail = `짧은 값 문구 "${shortHint}" · 금칙어 문구 "${reservedHint}" · 미리보기 ${previewVisible ? '표시' : '없음'} · 저장 버튼 "${saveLabel}"(비활성 ${saveDisabled})`;
      await saveShot(page, '04-nickname');

      if (ALLOW_SAVE) {
        // 별도 승인을 받은 경우에만 실행된다. 기본값은 도달하지 않는다.
        await saveButton.click();
        await page.waitForTimeout(2000);
        const message = await page.getByRole('status').allInnerTexts();
        nicknameInfo.clickedSave = true;
        nicknameInfo.saveMessages = message;
        nicknameDetail += ` · 저장 실행됨: ${message.join(' / ') || '(문구 없음)'}`;
      }
    } catch (error) {
      nicknameDetail = `닉네임 화면 검증 실패: ${error instanceof Error ? error.message : String(error)}`;
    }
  } else {
    nicknameDetail = '계정 화면 실패로 미실시';
  }
  recordStep('S4', '닉네임 화면·입력 검증(저장 미실행)', nicknameOk, nicknameDetail, nicknameInfo);

  // 5) 세션 유지(새로고침 후 익명 세션 키 유지)
  let sessionOk = false;
  let sessionDetail = '';
  let sessionInfo = {};
  if (titleOk) {
    try {
      const readAuthKeys = () => page.evaluate(() => {
        const keys = [];
        for (let i = 0; i < window.localStorage.length; i += 1) {
          const key = window.localStorage.key(i);
          if (key && /^sb-.*-auth-token/.test(key)) keys.push(key);
        }
        return keys;
      });
      const beforeKeys = await readAuthKeys();
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.getByRole('button', { name: '보스전 도전' }).waitFor({ timeout: STEP_TIMEOUT });
      const afterKeys = await readAuthKeys();
      sessionInfo = { beforeKeys, afterKeys };
      sessionOk = afterKeys.length > 0;
      sessionDetail = `새로고침 전 ${beforeKeys.length}개 → 후 ${afterKeys.length}개 (${afterKeys.join(', ') || '없음'})`;
      await saveShot(page, '05-after-reload');
    } catch (error) {
      sessionDetail = `세션 확인 실패: ${error instanceof Error ? error.message : String(error)}`;
    }
  } else {
    sessionDetail = '타이틀 실패로 미실시';
  }
  recordStep('S5', '세션 유지(새로고침)', sessionOk, sessionDetail, sessionInfo);
} catch (error) {
  recordStep('S0', '검증 실행', false, `예외: ${error instanceof Error ? error.message : String(error)}`);
} finally {
  await context.storageState({ path: STATE }).catch(() => {});
  await browser.close();
}

// Supabase 접근 집계
const supabaseCalls = requests
  .map((r) => ({ ...r, ...(classify(r.url) || {}) }))
  .filter((r) => r.area);
const tally = (list) => list.reduce((acc, item) => {
  const key = `${item.area}:${item.kind}`;
  acc[key] = (acc[key] || 0) + 1;
  return acc;
}, {});
const writes = supabaseCalls.filter((r) => r.area === 'rest' && r.method !== 'GET');
const rpcCalls = supabaseCalls.filter((r) => r.area === 'rpc');
const signups = supabaseCalls.filter((r) => r.kind === 'signup' && r.method === 'POST');

const after = { records: await countRows('clock_tower_records'), profiles: await countRows('profiles') };

const consoleErrors = consoleLines.filter((l) => l.includes('[error]'));
const result = {
  label: LABEL,
  url: URL_,
  startedAt: new Date().toISOString(),
  viewport,
  allowNicknameSave: ALLOW_SAVE,
  steps,
  passed: steps.every((s) => s.ok) && steps.length > 0,
  network: {
    total: requests.length,
    supabaseByKind: tally(supabaseCalls),
    recordsResponses,
    writesToRest: writes.map((w) => `${w.method} ${w.url.split('?')[0]}`),
    rpcCalls: rpcCalls.map((r) => r.kind),
    signupRequests: signups.length,
    failed: failed,
    httpErrors: responses,
  },
  console: {
    errors: consoleErrors,
    warnings: consoleLines.filter((l) => l.includes('[warning]')),
    pageErrors,
  },
  db: {
    before,
    after,
    recordsChanged: before.records.count !== null && after.records.count !== null ? after.records.count - before.records.count : null,
    profilesWriteRequests: writes.filter((w) => w.kind === 'profiles').length,
  },
};

fs.writeFileSync(path.join(OUT, 'result.json'), JSON.stringify(result, null, 2));
fs.writeFileSync(path.join(OUT, 'console.log'), consoleLines.join('\n'));

console.log(`\n요약: ${result.passed ? '전 단계 통과' : '실패 단계 있음'} · 콘솔 오류 ${consoleErrors.length}건 · 실패 요청 ${failed.length}건 · HTTP 4xx/5xx ${responses.length}건`);
console.log(`Supabase 호출: ${JSON.stringify(result.network.supabaseByKind)}`);
console.log(`profiles 쓰기 요청 ${result.db.profilesWriteRequests}건 · REST 쓰기 ${writes.length}건 · RPC ${rpcCalls.length}건 · auth signup ${signups.length}건`);
console.log(`records ${before.records.count} → ${after.records.count} (변화 ${result.db.recordsChanged})`);
console.log(`산출물: ${OUT}/result.json`);

process.exit(result.passed ? 0 : 1);
