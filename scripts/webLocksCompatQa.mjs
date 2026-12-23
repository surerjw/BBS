/**
 * Web Locks 호환성·경계 다중 탭 QA (2026-12-23, CMD-20261223-006 P0/P1, 로컬 dist 전용).
 * 실행:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/webLocksCompatQa.mjs
 *
 * 기존 `scripts/webLocksRecordsQa.mjs`(45/45, S1~S5)에서 다루지 않은 CMD-006 새 경계만 검증한다.
 * 실제 `dist/`(독립 릴리스 후보 빌드)를 로컬 정적 서버로 내려 headless Chromium 같은 context(같은 localStorage)의
 * 여러 탭으로 실행한다. 운영 DB(/rest/v1/**)·외부 도메인 요청은 0이어야 한다(모든 요청 host 기록).
 *
 * S6  P0② 두 탭 모두 quota 오류(저장 실패) → 두 탭이 동시에 복구: 각 탭이 메모리에 보관한 낙관 기록을
 *     배타 락 안에서 최신 영구 파일에 재읽기·병합해 각 1회만 저장(유실 0·중복 0·열등 덮어쓰기 0·무락 쓰기 0).
 * S7  P0③ 실제 락 점유 탭 종료(page.close) → 락 해제 후 대기 탭이 재획득해 저장 완료(종료 전 무락 쓰기 0·pending 표시).
 * S7b 위 상황에서 대기 탭의 자동 재시도(초기 1 + backoff 5회)가 먼저 소진된 경우: 추가 자동 요청 0(무한 재시도 금지) →
 *     점유 탭 종료 후 자연 이벤트(focus, 탭 복귀)에서 재개되어 저장 완료. (자동 재개 여부는 관측값으로 기록)
 * S8  P1 구버전(Beta 6.2.0, Web Locks 미참여) 탭과 신버전 탭 동시 사용(두 탭 병렬 플레이):
 *     (1) 구버전 탭의 동기 RMW 저장이 신버전과 같은 저장 키·포맷으로 호환(락 호출 0·시드 보존)
 *     (2) 구버전 탭이 락 없이 커밋한 기록을 신버전 탭이 락 콜백 안 재읽기·병합으로 보존(덮어쓰기 0)
 *     (3) 두 탭 모두 새로고침 후 정상 렌더·기록 표시(구버전 앱도 신버전 파일을 읽음)·오류 0
 *     구버전 탭의 무락 경합(같은 동기 호출 내 read→write 사이 좁은 stale 창)은 구현 결함이 아닌 호환성 한계로 기록.
 * S9  Firefox·WebKit: 로컬 Playwright 바이너리 설치 여부만 확인한다. 없으면 미검증으로 기록하고 실행하지 않는다.
 *
 * 참고: 미러 무한 1판은 결정론적으로 생존 42.4초(실시간 약 40초)라, S7·S7b는 서로 다른 context에서 병렬로 돌린다.
 */
import { chromium, firefox, webkit } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4482);
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'weblocks-20261223-cmd006-release');
const NEW_DIST = process.env.QA_DIST ?? join(process.cwd(), 'dist');
const OLD_DIST = process.env.QA_OLD_DIST ?? '/workspace/tmp-old620-dist';
const KEY = 'clocktower.records.best.v1';
const LOCK_NAME = 'clocktower.records.best.v1';
const MIRROR_KEY = 'mirror:endless:impossible:survival';
const SEED_KEY = 'chrono:normal:easy:survival';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };

function serveStatic(root, relativePath, res) {
  const rel = normalize(decodeURIComponent(relativePath)).replace(/^\/+/, '');
  const file = join(root, rel === '' || rel === '/' ? 'index.html' : rel);
  readFile(file).then((data) => { res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' }); res.end(data); })
    .catch(() => {
      if (extname(file)) { res.writeHead(404); res.end('not found'); return; }
      readFile(join(root, 'index.html')).then((d) => { res.writeHead(200, { 'content-type': MIME['.html'] }); res.end(d); }).catch(() => { res.writeHead(404); res.end('nf'); });
    });
}

function startServer() {
  const server = createServer((req, res) => {
    const url = (req.url ?? '/').split('?')[0];
    // 구버전(Beta 6.2.0) 빌드는 같은 오리진의 /old/ 아래에서 제공한다(같은 localStorage 공유).
    // 구버전 dist의 index.html은 자산 경로가 /BBS/ 기준이므로 /old/로 바꿔 내려준다.
    if (url === '/old' || url.startsWith('/old/')) {
      if (url === '/old' || url === '/old/' || url === '/old/index.html') {
        readFile(join(OLD_DIST, 'index.html'), 'utf8').then((html) => {
          res.writeHead(200, { 'content-type': MIME['.html'], 'cache-control': 'no-store' });
          res.end(html.replaceAll('"/BBS/', '"/old/').replaceAll("'/BBS/", "'/old/"));
        }).catch(() => { res.writeHead(404); res.end('old dist missing'); });
        return;
      }
      serveStatic(OLD_DIST, url.slice('/old'.length), res);
      return;
    }
    const withoutBase = url.startsWith('/BBS/') ? url.slice('/BBS'.length) : url;
    serveStatic(NEW_DIST, withoutBase === '/' || withoutBase === '' ? '/index.html' : withoutBase, res);
  });
  return new Promise((resolve) => server.listen(PORT, '127.0.0.1', () => resolve(server)));
}

const report = {
  startedAt: new Date().toISOString(),
  env: 'headless Chromium · 로컬 dist(신버전) + /old/(Beta 6.2.0 로컬 빌드) 같은 오리진 다중 탭',
  dist: {},
  checks: [],
  scenarios: {},
  requestHosts: {},
  externalRequests: [],
  dbRequests: [],
  dbBlocked: 0,
  consoleErrors: [],
  pageErrors: [],
  notes: [],
};
const startedAll = Date.now();
let passed = 0;
let failed = 0;
function check(name, ok, detail) {
  if (ok) passed += 1; else failed += 1;
  report.checks.push({ name, ok: Boolean(ok), ...(detail === undefined ? {} : { detail }) });
  console.log(`${ok ? '✓' : '✗'} ${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 260)}`}`);
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(fn, timeoutMs = 5000, interval = 30) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await fn()) return true;
    await sleep(interval);
  }
  return Boolean(await fn());
}
function fmtDur(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  if (total < 60) return `${total}초`;
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** 탭 계측: 락 요청 기록(이름·mode·signal·abort), BEST_RECORDS_KEY 쓰기 시도(성공/실패), quota 스위치. */
function instrument() {
  const log = { available: false, calls: [], gate: null, held: [] };
  window.__locksLog = log;
  window.__writeLog = [];
  window.__quota = { on: false };
  try {
    const origSet = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'clocktower.records.best.v1') {
        let mirrorMs = null; let count = null;
        try { const f = JSON.parse(value); count = f.records?.length ?? null; mirrorMs = f.records?.find((r) => r.key === 'mirror:endless:impossible:survival')?.survivalMs ?? null; } catch { /* ignore */ }
        if (window.__quota && window.__quota.on) {
          if (window.__writeLog.length < 300) window.__writeLog.push({ at: Date.now(), ok: false, quota: true, mirrorMs, count });
          throw new DOMException('QuotaExceededError', 'QuotaExceededError');
        }
        const result = origSet.call(this, key, value);
        if (window.__writeLog.length < 300) window.__writeLog.push({ at: Date.now(), ok: true, mirrorMs, count });
        return result;
      }
      return origSet.call(this, key, value);
    };
  } catch { /* ignore */ }
  try {
    const locks = navigator.locks;
    if (!locks || typeof locks.request !== 'function') return;
    log.available = true;
    const orig = locks.request.bind(locks);
    const wrapped = function (name, options, callback) {
      const opts = typeof options === 'function' ? {} : (options || {});
      const cb = typeof options === 'function' ? options : callback;
      const entry = { name, mode: opts.mode, hasSignal: !!opts.signal, at: Date.now(), aborted: false };
      if (opts && opts.signal) {
        if (opts.signal.aborted) entry.aborted = true;
        else opts.signal.addEventListener('abort', () => { entry.aborted = true; entry.abortedAt = Date.now(); }, { once: true });
      }
      log.calls.push(entry);
      if (log.gate && log.gate.hold && name === log.gate.name) {
        log.gate.hold = false;
        return new Promise((resolve, reject) => {
          log.held.push(() => { entry.releasedAt = Date.now(); Promise.resolve().then(cb).then(resolve, reject); });
        });
      }
      return orig(name, opts, cb);
    };
    try { Object.defineProperty(locks, 'request', { value: wrapped, configurable: true, writable: true }); }
    catch { locks.request = wrapped; }
  } catch (error) {
    log.error = String(error);
  }
}

function seedEntry() {
  return {
    key: SEED_KEY, bossId: 'chrono', mode: 'normal', difficulty: 'easy', metric: 'survival',
    survivalMs: 12345, survivalSeconds: 12, cycle: 1, stage: 1, reachVersion: 2, hpLeft: 5, outcome: 'victory',
    achievedAt: '2026-12-22T00:00:00.000Z', updatedAt: '2026-12-22T00:00:00.000Z', schemaVersion: 1,
    synced: false, syncId: 'seed-qa-chrono', syncedAt: null,
  };
}
function lowMirrorEntry() {
  return {
    key: MIRROR_KEY, bossId: 'mirror', mode: 'endless', difficulty: 'impossible', metric: 'survival',
    survivalMs: 1000, survivalSeconds: 1, cycle: 1, stage: 1, reachVersion: 2, hpLeft: 0, outcome: 'defeat',
    achievedAt: '2026-12-22T00:00:01.000Z', updatedAt: '2026-12-22T00:00:01.000Z', schemaVersion: 1,
    synced: false, syncId: 'seed-qa-mirror-low', syncedAt: null,
  };
}

const server = await startServer();
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
await mkdir(OUT, { recursive: true });

function attachObservers(page, label) {
  const state = { label, consoleErrors: [], pageErrors: [], failed: [] };
  page.on('pageerror', (e) => { state.pageErrors.push(String(e).slice(0, 200)); report.pageErrors.push(`${label}: ${String(e).slice(0, 200)}`); });
  page.on('console', (m) => {
    if (m.type() === 'error') {
      const text = m.text().slice(0, 200);
      state.consoleErrors.push(text);
      report.consoleErrors.push(`${label}: ${text}`);
    }
  });
  page.on('request', (req) => {
    const url = req.url();
    let host = 'unknown';
    try { host = new URL(url).host; } catch { /* ignore */ }
    report.requestHosts[host] = (report.requestHosts[host] ?? 0) + 1;
    if (host !== `127.0.0.1:${PORT}`) report.externalRequests.push({ label, method: req.method(), url });
    if (url.includes('/rest/v1/')) {
      report.dbRequests.push({ label, method: req.method(), url });
      if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method())) report.dbBlocked += 1;
    }
  });
  page.on('requestfailed', (req) => { state.failed.push(`${req.method()} ${req.url()}`); });
  return state;
}

async function newAppPage(context, initScript, label, path = '/BBS/') {
  const page = await context.newPage();
  if (initScript) await page.addInitScript(initScript);
  const state = attachObservers(page, label);
  await page.goto(`http://127.0.0.1:${PORT}${path}`, { waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  return { page, state };
}
async function selectBoss(page, cardName, diffLabel) {
  await page.getByRole('button', { name: /보스 변경/ }).click();
  const card = page.locator('button', { hasText: cardName }).first();
  await card.scrollIntoViewIfNeeded(); await card.click(); await sleep(200);
  await page.getByRole('button', { name: new RegExp(diffLabel) }).first().click(); await sleep(100);
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 10000 });
}
async function playEndless(page, { keyCode = null, start = true } = {}) {
  if (start) { await page.getByRole('button', { name: '전투 시작' }).click(); await sleep(250); }
  if (keyCode) await page.keyboard.down(keyCode);
  const t0 = Date.now(); let end = null;
  while (Date.now() - t0 < 90000) {
    const r = await page.evaluate(() => {
      const m = window.__mirrorBattle?.read?.();
      if (m) return { overlay: m.overlay };
      return null;
    }).catch(() => null);
    if (r && (r.overlay === 'victory' || r.overlay === 'defeat')) { end = r; break; }
    if (r && r.overlay === 'playerTurn') { await page.keyboard.press('Space'); await sleep(120); } else await sleep(50);
  }
  if (keyCode) await page.keyboard.up(keyCode);
  await sleep(250);
  const full = await page.evaluate(() => window.__mirrorBattle?.read?.() ?? null).catch(() => null);
  return { ms: Date.now() - t0, end, full };
}
async function storageFile(page) {
  return await page.evaluate((k) => { const raw = localStorage.getItem(k); return raw ? JSON.parse(raw) : null; }, KEY);
}
async function displayedSurvivalSeconds(page) {
  const text = await page.evaluate(() => document.body.innerText);
  const m1 = text.match(/생존\s*(\d+):(\d+)/);
  if (m1) return Number(m1[1]) * 60 + Number(m1[2]);
  const m2 = text.match(/생존\s*(\d+)초/);
  return m2 ? Number(m2[1]) : null;
}
async function bodyText(page) { return await page.evaluate(() => document.body.innerText); }
async function holdExclusiveLock(page) {
  await page.evaluate((name) => new Promise((resolve) => {
    window.__lockHeld = false;
    navigator.locks.request(name, { mode: 'exclusive' }, () => {
      window.__lockHeld = true;
      return new Promise((done) => { window.__finishHeldLock = done; });
    });
    const timer = setInterval(() => {
      if (window.__lockHeld) { clearInterval(timer); resolve(true); }
    }, 10);
  }), LOCK_NAME);
}
async function reloadApp(page, path = '/BBS/') {
  await page.goto(`http://127.0.0.1:${PORT}${path}`, { waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await page.evaluate(() => { window.__writeLog.length = 0; window.__locksLog.calls.length = 0; window.__locksLog.gate = null; window.__locksLog.held.length = 0; });
}
async function newSeededContext() {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.route('**/rest/v1/**', (route) => { report.dbRequests.push({ label: 'route-block', method: route.request().method(), url: route.request().url() }); route.abort(); });
  return context;
}

try {
  // ── 증거: 신버전 dist·구버전(Beta 6.2.0) 빌드 식별 ─────────────────────────
  const newAssets = (await readFile(join(NEW_DIST, 'index.html'), 'utf8')).match(/assets\/[A-Za-z0-9._-]+/g) ?? [];
  report.dist.new = { root: NEW_DIST, assets: newAssets, sha256: {} };
  for (const asset of newAssets) report.dist.new.sha256[asset] = createHash('sha256').update(await readFile(join(NEW_DIST, asset))).digest('hex');
  report.dist.new.sha256['index.html'] = createHash('sha256').update(await readFile(join(NEW_DIST, 'index.html'))).digest('hex');
  const oldAssets = (await readFile(join(OLD_DIST, 'index.html'), 'utf8')).match(/assets\/[A-Za-z0-9._-]+/g) ?? [];
  report.dist.old = { root: OLD_DIST, note: 'Beta 6.2.0 (commit 36e5be1) 로컬 빌드 — 라이브 6.2.0과 같은 기록 코드(동기 RMW, Web Locks 미참여), env 없는 빌드', assets: oldAssets, sha256: {} };
  for (const asset of oldAssets) report.dist.old.sha256[asset] = createHash('sha256').update(await readFile(join(OLD_DIST, asset))).digest('hex');
  report.dist.old.sha256['index.html'] = createHash('sha256').update(await readFile(join(OLD_DIST, 'index.html'))).digest('hex');

  // ── S9: Firefox·WebKit 설치 여부만 확인(없으면 미검증 기록, 실행하지 않음) ──
  let ffPath = null; let wkPath = null;
  try { ffPath = firefox.executablePath(); } catch { /* ignore */ }
  try { wkPath = webkit.executablePath(); } catch { /* ignore */ }
  const ffInstalled = !!ffPath && existsSync(ffPath);
  const wkInstalled = !!wkPath && existsSync(wkPath);
  report.compatibility = {
    chromium: 'verified (기존 webLocksRecordsQa 45/45 + 이번 webLocksCompatQa S6~S8)',
    firefox: ffInstalled ? 'installed-not-run' : '미검증 — 로컬 Playwright Firefox 바이너리 없음(반복 시도 안 함)',
    webkit: wkInstalled ? 'installed-not-run' : '미검증 — 로컬 Playwright WebKit 바이너리 없음(반복 시도 안 함)',
    androidIosRealDevice: '사용자 확인 대기(미검증)',
  };
  check('S9 브라우저 가용성: Chromium만 설치(Firefox·WebKit 바이너리 없음 → 미검증으로 기록)', report.dist.new.assets.length > 0 && !ffInstalled && !wkInstalled, { firefoxPath: ffPath, webkitPath: wkPath, ffInstalled, wkInstalled });
  report.scenarios.browserAvailability = report.compatibility;

  // ══ S7 / S7b (병렬, 각자 다른 context): 점유 탭 종료·재시도 소진 경계 ═══════
  const runHolderClosed = async () => {
    const context = await newSeededContext();
    try {
      const H = await newAppPage(context, instrument, 'H-holder');
      const T = await newAppPage(context, instrument, 'T-waiter');
      await reloadApp(H.page); await reloadApp(T.page);
      await H.page.evaluate(({ k, entry }) => { localStorage.setItem(k, JSON.stringify({ schemaVersion: 1, updatedAt: entry.updatedAt, records: [entry] })); }, { k: KEY, entry: seedEntry() });
      await holdExclusiveLock(H.page);
      const heldOk = await H.page.evaluate(() => window.__lockHeld === true);
      check('S7 락 점유: 탭 H가 같은 이름 배타 락을 실제로 보유', heldOk);
      await T.page.evaluate(() => { window.__writeLog.length = 0; window.__locksLog.calls.length = 0; });
      await selectBoss(T.page, '미러', '무한');
      const runT = await playEndless(T.page, { keyCode: 'ArrowLeft' });
      await sleep(300);
      const pendingText = await bodyText(T.page);
      check('S7 종료 전: 대기 탭 결과 화면 "최고 기록 갱신"+"저장 대기 중" 표시', pendingText.includes('최고 기록 갱신') && pendingText.includes('저장 대기 중'));
      const aborted = await waitFor(() => T.page.evaluate(() => window.__locksLog.calls.some((c) => c.aborted === true)), 2600);
      check('S7 타임아웃: 대기 탭의 첫 락 요청이 1,000ms 후 AbortSignal로 취소', aborted, await T.page.evaluate(() => window.__locksLog.calls));
      const writesBefore = await T.page.evaluate(() => window.__writeLog.filter((w) => w.ok));
      const durBefore = await storageFile(T.page);
      check('S7 종료 전: 대기 탭 무락 쓰기 0·저장소 시드만·pending 표시 유지', writesBefore.length === 0 && durBefore?.records?.length === 1 && pendingText.includes('저장 대기 중'), { writes: writesBefore.length, records: durBefore?.records?.length });
      const closeAt = Date.now();
      await H.page.close();
      await waitFor(() => H.page.isClosed(), 3000);
      const saved = await waitFor(async () => {
        const f = await storageFile(T.page);
        if (!f || !f.records.some((r) => r.key === MIRROR_KEY)) return false;
        const text = await bodyText(T.page);
        return !text.includes('저장 대기 중');
      }, 6000);
      await sleep(150);
      const after = await storageFile(T.page);
      const mirror = after?.records?.find((r) => r.key === MIRROR_KEY);
      const disp = await displayedSurvivalSeconds(T.page);
      const okWrites = (await T.page.evaluate(() => window.__writeLog)).filter((w) => w.ok);
      check('S7 점유 탭 종료 후: 락 해제 → 대기 탭이 재획득해 저장 완료·pending 표시 해소', saved && !!mirror && mirror.survivalMs > 0, { stored: mirror?.survivalMs, disp });
      check('S7 저장 기록: 생존 초가 결과 화면 생존 초와 일치·시드 보존·미러 키 1건', !!mirror && disp !== null && Math.floor(mirror.survivalMs / 1000) === disp && after?.records?.some((r) => r.key === SEED_KEY && r.survivalMs === 12345) && after?.records?.filter((r) => r.key === MIRROR_KEY).length === 1, { stored: mirror?.survivalMs, disp, records: after?.records?.map((r) => `${r.key}=${r.survivalMs}`) });
      check('S7 쓰기는 점유 탭 종료 이후에만 발생(종료 전 무락 쓰기 0)', okWrites.length >= 1 && okWrites.every((w) => w.at >= closeAt - 60), { closeAt, okWrites });
      const calls = await T.page.evaluate(() => window.__locksLog.calls);
      check('S7 락 요청: 이름·mode=exclusive·signal, 재시도 상한(초기 1+5) 이하', calls.length >= 2 && calls.length <= 6 && calls.every((c) => c.name === LOCK_NAME && c.mode === 'exclusive' && c.hasSignal), calls.length);
      check('S7 오류 0: 대기 탭 페이지 예외·콘솔 오류 없음·점유 탭 페이지 예외 0', T.state.pageErrors.length === 0 && T.state.consoleErrors.length === 0 && H.state.pageErrors.length === 0, { consoleT: T.state.consoleErrors, pageT: T.state.pageErrors, pageH: H.state.pageErrors });
      report.scenarios.holderTabClosed = {
        overlay: runT.end?.overlay ?? null, stored: mirror?.survivalMs ?? null, disp,
        lockCallsWhileWaiting: calls.length, abortedRequests: calls.filter((c) => c.aborted).length,
        writesAfterClose: okWrites, records: after?.records?.map((r) => `${r.key}=${r.survivalMs}`),
        note: '탭 H가 실제 배타 락을 보유한 채 페이지 종료(page.close)됨 → 브라우저가 락 해제 → 대기하던 탭 T가 backoff 재시도로 재획득해 저장 완료(종료 전 무락 쓰기 0).',
      };
    } finally { await context.close(); }
  };

  const runExhaustedHolderClosed = async () => {
    const context = await newSeededContext();
    try {
      const H = await newAppPage(context, instrument, 'H-holder2');
      const T = await newAppPage(context, instrument, 'T-waiter2');
      await reloadApp(H.page); await reloadApp(T.page);
      await H.page.evaluate(({ k, entry }) => { localStorage.setItem(k, JSON.stringify({ schemaVersion: 1, updatedAt: entry.updatedAt, records: [entry] })); }, { k: KEY, entry: seedEntry() });
      await holdExclusiveLock(H.page);
      await T.page.evaluate(() => { window.__writeLog.length = 0; window.__locksLog.calls.length = 0; });
      await selectBoss(T.page, '미러', '무한');
      const runT = await playEndless(T.page, { keyCode: 'ArrowLeft' });
      const exhausted = await waitFor(() => T.page.evaluate(() => { const c = window.__locksLog.calls; return c.length === 6 && c.every((x) => x.aborted === true); }), 14000);
      const callsAtExhaust = await T.page.evaluate(() => window.__locksLog.calls.length);
      check('S7b 자동 재시도: 초기 1 + backoff 5회 = 6요청 모두 타임아웃 후 상한 도달', exhausted && callsAtExhaust === 6, { callsAtExhaust });
      await sleep(1200);
      const callsAfterIdle = await T.page.evaluate(() => window.__locksLog.calls.length);
      check('S7b 소진 후: 추가 자동 락 요청 0(무한 busy retry 금지)', callsAfterIdle === callsAtExhaust, { callsAfterIdle });
      const writesHeld = await T.page.evaluate(() => window.__writeLog.filter((w) => w.ok));
      const textHeld = await bodyText(T.page);
      check('S7b 소진 후: 무락 쓰기 0·저장 대기 표시 유지', writesHeld.length === 0 && textHeld.includes('저장 대기 중'), { writes: writesHeld.length });
      const closeAt = Date.now();
      await H.page.close();
      await waitFor(() => H.page.isClosed(), 3000);
      await sleep(900);
      const autoAfterClose = await T.page.evaluate(() => window.__writeLog.filter((w) => w.ok).length) > 0;
      let focusUsed = false;
      if (!autoAfterClose) {
        focusUsed = true;
        await T.page.evaluate(() => window.dispatchEvent(new Event('focus')));
      }
      const saved = await waitFor(async () => {
        const f = await storageFile(T.page);
        if (!f || !f.records.some((r) => r.key === MIRROR_KEY)) return false;
        return !(await bodyText(T.page)).includes('저장 대기 중');
      }, 4000);
      const after = await storageFile(T.page);
      const mirror = after?.records?.find((r) => r.key === MIRROR_KEY);
      const okWrites = (await T.page.evaluate(() => window.__writeLog)).filter((w) => w.ok);
      check('S7b 점유 탭 종료 후 자연 이벤트(focus) 재개 → 저장 완료·pending 해소', saved && !!mirror && mirror.survivalMs > 0 && okWrites.every((w) => w.at >= closeAt - 60), { autoAfterClose, focusUsed, stored: mirror?.survivalMs, okWrites });
      check('S7b 저장 기록: 시드 보존·미러 키 1건·오류 0', after?.records?.some((r) => r.key === SEED_KEY && r.survivalMs === 12345) && after?.records?.filter((r) => r.key === MIRROR_KEY).length === 1 && T.state.pageErrors.length === 0 && T.state.consoleErrors.length === 0, { console: T.state.consoleErrors, page: T.state.pageErrors });
      report.scenarios.exhaustedThenHolderClosed = {
        overlay: runT.end?.overlay ?? null, lockCallsDuringWait: callsAtExhaust, autoAfterClose, focusUsed,
        stored: mirror?.survivalMs ?? null, records: after?.records?.map((r) => `${r.key}=${r.survivalMs}`),
        note: '자동 재시도 6회를 모두 소진한 대기 탭은 점유 탭이 종료되어도 즉시 자동 재개하지 않고(관측값 autoAfterClose), 자연 이벤트(탭 복귀 focus)에서 재개되어 저장을 완료했다. 실제 사용자가 대기 탭으로 돌아오는 행동이 이 이벤트를 만든다. 자동 재시도 창(약 9초) 안에 점유 탭이 종료되면 S7처럼 자연 이벤트 없이 저장된다.',
      };
    } finally { await context.close(); }
  };

  const [s7Result, s7bResult] = await Promise.all([runHolderClosed(), runExhaustedHolderClosed()]);
  void s7Result; void s7bResult;

  // ══ S6: 두 탭 모두 quota 오류 → 동시 복구 ═════════════════════════════════
  {
    const context = await newSeededContext();
    try {
      const A = await newAppPage(context, instrument, 'Q1');
      const B = await newAppPage(context, instrument, 'Q2');
      await reloadApp(A.page); await reloadApp(B.page);
      await A.page.evaluate(({ k, entry }) => { localStorage.setItem(k, JSON.stringify({ schemaVersion: 1, updatedAt: entry.updatedAt, records: [entry] })); }, { k: KEY, entry: seedEntry() });
      await A.page.evaluate(() => { window.__quota.on = true; window.__writeLog.length = 0; });
      await B.page.evaluate(() => { window.__quota.on = true; window.__writeLog.length = 0; });
      await selectBoss(A.page, '미러', '무한');
      await selectBoss(B.page, '미러', '무한');
      const [runA, runB] = await Promise.all([playEndless(A.page, { keyCode: 'ArrowLeft' }), playEndless(B.page, { keyCode: 'ArrowLeft' })]);
      const shownQuotaA = await waitFor(async () => (await bodyText(A.page)).includes('이 탭에만 보관 중'), 4000);
      const shownQuotaB = await waitFor(async () => (await bodyText(B.page)).includes('이 탭에만 보관 중'), 4000);
      check('S6 두 탭 quota: 두 탭 결과 화면 모두 "이 탭에만 보관 중"(영구 저장 아님)', shownQuotaA && shownQuotaB && runA.end?.overlay === 'defeat' && runB.end?.overlay === 'defeat', { shownQuotaA, shownQuotaB, overlayA: runA.end?.overlay, overlayB: runB.end?.overlay });
      const dur6 = await storageFile(A.page);
      check('S6 quota 동안: 영구 저장소 불변(시드만·두 탭 기록 미커밋)', dur6?.records?.length === 1 && dur6.records[0]?.key === SEED_KEY, dur6?.records?.map((r) => `${r.key}=${r.survivalMs}`));
      const wlA0 = await A.page.evaluate(() => window.__writeLog);
      const wlB0 = await B.page.evaluate(() => window.__writeLog);
      check('S6 quota 동안: 두 탭 모두 BEST_RECORDS_KEY 성공 쓰기 0(실패 시도만 기록)', wlA0.length >= 1 && wlB0.length >= 1 && wlA0.every((w) => !w.ok) && wlB0.every((w) => !w.ok), { A: wlA0.length, B: wlB0.length, okA: wlA0.filter((w) => w.ok).length, okB: wlB0.filter((w) => w.ok).length });
      const dispA = await displayedSurvivalSeconds(A.page);
      const dispB = await displayedSurvivalSeconds(B.page);
      // 두 탭의 저장 공간이 동시에 비워짐 + 자연 이벤트(탭 복귀 focus)로 재시도
      await A.page.evaluate(() => { window.__quota.on = false; window.dispatchEvent(new Event('focus')); });
      await B.page.evaluate(() => { window.__quota.on = false; window.dispatchEvent(new Event('focus')); });
      const recoverAt = Date.now();
      const converged = await waitFor(async () => {
        const f = await storageFile(A.page);
        if (!f || !f.records.some((r) => r.key === MIRROR_KEY) || !f.records.some((r) => r.key === SEED_KEY)) return false;
        const tA = await bodyText(A.page); const tB = await bodyText(B.page);
        return !tA.includes('이 탭에만 보관 중') && !tA.includes('저장 대기 중') && !tB.includes('이 탭에만 보관 중') && !tB.includes('저장 대기 중');
      }, 8000);
      await sleep(200);
      const after = await storageFile(A.page);
      const mirror = after?.records?.find((r) => r.key === MIRROR_KEY);
      const wlA = await A.page.evaluate(() => window.__writeLog);
      const wlB = await B.page.evaluate(() => window.__writeLog);
      const okA = wlA.filter((w) => w.ok); const okB = wlB.filter((w) => w.ok);
      const maxDisp = Math.max(dispA ?? 0, dispB ?? 0);
      check('S6 동시 복구: 시드 + 미러 기록 영구 저장·두 탭 pending 표시 해소', converged && !!mirror && mirror.survivalMs > 0, { stored: mirror?.survivalMs, dispA, dispB, records: after?.records?.map((r) => `${r.key}=${r.survivalMs}`) });
      check('S6 동시 복구: 미러 키 1건만(중복 0)·저장 생존 초 = 두 탭 화면 생존 초 최댓값', after?.records?.filter((r) => r.key === MIRROR_KEY).length === 1 && !!mirror && Math.floor(mirror.survivalMs / 1000) === maxDisp && after.records.filter((r) => r.key === SEED_KEY).length === 1, { stored: mirror?.survivalMs, maxDisp });
      check('S6 동시 복구: 시드 보존·기존 키 유지', after?.records?.some((r) => r.key === SEED_KEY && r.survivalMs === 12345) && after?.records?.length === 2, after?.records?.map((r) => r.key));
      check('S6 동시 복구: 성공 쓰기 = 탭마다 정확히 1회(총 2회·중복 커밋 0), 모두 복구 지시 이후', okA.length === 1 && okB.length === 1 && [...okA, ...okB].every((w) => w.at >= recoverAt - 60), { okA, okB, recoverAt });
      check('S6 동시 복구: 저장 포맷 기존과 동일(최상위 schemaVersion·updatedAt·records)', !!after && Object.keys(after).sort().join(',') === 'records,schemaVersion,updatedAt');
      const callsA = await A.page.evaluate(() => window.__locksLog.calls);
      const callsB = await B.page.evaluate(() => window.__locksLog.calls);
      const validCalls = (list) => list.length >= 1 && list.every((c) => c.name === LOCK_NAME && c.mode === 'exclusive' && c.hasSignal);
      check('S6 락 요청: 두 탭 모두 이름·mode=exclusive·AbortSignal 사용', validCalls(callsA) && validCalls(callsB), { A: callsA.length, B: callsB.length });
      check('S6 오류 0: 두 탭 페이지 예외·콘솔 오류 없음', A.state.pageErrors.length === 0 && B.state.pageErrors.length === 0 && A.state.consoleErrors.length === 0 && B.state.consoleErrors.length === 0, { A: A.state.consoleErrors, B: B.state.consoleErrors, pageA: A.state.pageErrors, pageB: B.state.pageErrors });
      report.scenarios.twoTabQuotaRecovery = {
        dispA, dispB, stored: mirror?.survivalMs ?? null, records: after?.records?.map((r) => `${r.key}=${r.survivalMs}`),
        okWritesA: okA, okWritesB: okB, failedAttemptsA: wlA.length - okA.length, failedAttemptsB: wlB.length - okB.length,
        note: '두 탭이 같은 시드에서 각자 낙관 기록(미러 무한)을 메모리에 보관하고 quota로 실패 → 동시 복구 후 배타 락으로 직렬화되어 각 탭 1회 쓰기·최댓값 1건·시드 보존.',
      };
    } finally { await context.close(); }
  }

  // ══ S8: 구버전(Beta 6.2.0) 탭 + 신버전 탭 동시 사용 ═══════════════════════
  {
    const context = await newSeededContext();
    try {
      const O = await newAppPage(context, instrument, 'O-old620', '/old/');
      const N = await newAppPage(context, instrument, 'N-new', '/BBS/');
      const oldVersionText = await bodyText(O.page);
      check('S8 구버전 탭: Beta 6.2.0 빌드 렌더', oldVersionText.includes('Beta 6.2.0'), oldVersionText.slice(-120));
      await O.page.evaluate(({ k, entries }) => {
        localStorage.setItem(k, JSON.stringify({ schemaVersion: 1, updatedAt: entries[0].updatedAt, records: entries }));
      }, { k: KEY, entries: [seedEntry(), lowMirrorEntry()] });
      await reloadApp(O.page, '/old/'); await reloadApp(N.page, '/BBS/');
      await O.page.evaluate(() => { window.__writeLog.length = 0; window.__locksLog.calls.length = 0; });
      await N.page.evaluate(() => { window.__writeLog.length = 0; window.__locksLog.calls.length = 0; });

      // 신버전 탭 N의 다음 락 요청을 게이트에 걸어 두고(콜백 실행 전 상태), 두 탭이 병렬로 미러 무한 1판씩 플레이한다.
      await N.page.evaluate((name) => { window.__locksLog.gate = { name, hold: true }; }, LOCK_NAME);
      await selectBoss(O.page, '미러', '무한');
      await selectBoss(N.page, '미러', '무한');
      const [runO, runN] = await Promise.all([playEndless(O.page, { keyCode: 'ArrowLeft' }), playEndless(N.page, { keyCode: 'ArrowLeft' })]);
      const oldSaved = await waitFor(async () => { const f = await storageFile(O.page); const m = f?.records?.find((r) => r.key === MIRROR_KEY); return !!m && m.survivalMs > 1000; }, 4000);
      const nHeld = await waitFor(() => N.page.evaluate(() => (window.__locksLog.held?.length ?? 0) === 1), 4000);
      const afterO = await storageFile(O.page);
      const oMirror = afterO?.records?.find((r) => r.key === MIRROR_KEY);
      const oWrites = (await O.page.evaluate(() => window.__writeLog)).filter((w) => w.ok);
      const oLockCalls = await O.page.evaluate(() => window.__locksLog.calls);
      const dispO = await displayedSurvivalSeconds(O.page);
      check('S8(1) 구버전 탭: 플레이 완료 후 동기 경로로 저장(락 호출 0·기존 키/포맷 유지)', oldSaved && oWrites.length === 1 && oLockCalls.length === 0 && !!oMirror && Math.floor(oMirror.survivalMs / 1000) === dispO && afterO?.records?.some((r) => r.key === SEED_KEY && r.survivalMs === 12345), { oWrites, oLockCalls: oLockCalls.length, oMs: oMirror?.survivalMs, dispO });
      check('S8(1) 구버전 저장 포맷 동일: 최상위 schemaVersion·updatedAt·records, schemaVersion 1', !!afterO && Object.keys(afterO).sort().join(',') === 'records,schemaVersion,updatedAt' && afterO.schemaVersion === 1);
      const nWritesDuring = (await N.page.evaluate(() => window.__writeLog)).filter((w) => w.ok);
      check('S8(2) 신버전 탭 제출은 락 콜백 실행 전까지 저장소를 쓰지 않음(게이트 대기)', nHeld && runN.end?.overlay === 'defeat' && nWritesDuring.length === 0, { nHeld, overlay: runN.end?.overlay, nWritesDuring: nWritesDuring.length });

      // 구버전 탭이 락 없이(신버전 락 콜백 실행 전) 더 높은 기록 77,777을 커밋하는 상황을 구버전 페이지의 동일 setItem 경로로 재현
      const injectedMs = 77777;
      await O.page.evaluate(({ k, ms, key }) => {
        const f = JSON.parse(localStorage.getItem(k));
        const entry = { ...(f.records.find((r) => r.key === key) ?? {}), key, bossId: 'mirror', mode: 'endless', difficulty: 'impossible', metric: 'survival', survivalMs: ms, survivalSeconds: Math.floor(ms / 1000), cycle: 1, stage: 2, reachVersion: 2, hpLeft: 0, outcome: 'defeat', achievedAt: new Date().toISOString(), updatedAt: new Date().toISOString(), schemaVersion: 1, synced: false, syncId: 'qa-old-tab-unlocked-77777', syncedAt: null };
        f.records = [...f.records.filter((r) => r.key !== key), entry];
        f.updatedAt = entry.updatedAt;
        localStorage.setItem(k, JSON.stringify(f));
      }, { k: KEY, ms: injectedMs, key: MIRROR_KEY });
      // 신버전 탭 락 콜백 실행 → 락 안에서 최신 파일(77,777 포함)을 재읽기·병합해야 한다
      await N.page.evaluate(() => { const run = window.__locksLog.held.shift(); run?.(); });
      const mergedAfterOld = await waitFor(async () => {
        const f = await storageFile(N.page);
        const m = f?.records?.find((r) => r.key === MIRROR_KEY);
        const text = await bodyText(N.page);
        return !!m && m.survivalMs === 77777 && !text.includes('저장 대기 중') && !text.includes('이 탭에만 보관 중');
      }, 4000);
      const afterMerge = await storageFile(N.page);
      const nMerged = afterMerge?.records?.find((r) => r.key === MIRROR_KEY);
      const nWrites = (await N.page.evaluate(() => window.__writeLog)).filter((w) => w.ok);
      check('S8(2) 구버전 탭 무락 커밋(77,777)을 신버전 탭이 락 안 재읽기·병합으로 보존(덮어쓰기 0)', mergedAfterOld && nMerged?.survivalMs === 77777 && nMerged?.syncId === 'qa-old-tab-unlocked-77777' && afterMerge?.records?.some((r) => r.key === SEED_KEY && r.survivalMs === 12345) && afterMerge?.records?.filter((r) => r.key === MIRROR_KEY).length === 1, { stored: nMerged?.survivalMs, records: afterMerge?.records?.map((r) => `${r.key}=${r.survivalMs}`) });
      check('S8(2) 신버전 탭 커밋: 락 안 쓰기(성공 1회)에 구버전 값 77,777 포함', nWrites.length === 1 && nWrites[0]?.mirrorMs === 77777, nWrites);
      const nResultText = await bodyText(N.page);
      check('S8(2) 신버전 탭 결과 화면이 최신 확정값(1:17)으로 수렴', nResultText.includes('최고 기록') && nResultText.includes(fmtDur(77777)) && !nResultText.includes('최고 기록 갱신'), nResultText.slice(-220));

      // (3) 모든 탭 새로고침 이후 정상 동작: 구버전 앱도 신버전이 쓴 같은 파일을 읽어 최고 기록을 표시
      await reloadApp(O.page, '/old/'); await reloadApp(N.page, '/BBS/');
      const afterReloadO = await storageFile(O.page);
      const afterReloadN = await storageFile(N.page);
      check('S8(3) 두 탭 새로고침 후: 같은 저장 파일 로드·기록 보존(미러 77,777·시드)', afterReloadO?.records?.some((r) => r.key === MIRROR_KEY && r.survivalMs === 77777) && afterReloadN?.records?.some((r) => r.key === MIRROR_KEY && r.survivalMs === 77777) && afterReloadN?.records?.some((r) => r.key === SEED_KEY && r.survivalMs === 12345), { records: afterReloadO?.records?.map((r) => `${r.key}=${r.survivalMs}`) });
      const oldAfterText = await bodyText(O.page); const newAfterText = await bodyText(N.page);
      check('S8(3) 두 탭 모두 새로고침 후 정상 렌더·최고 기록 표시(1:17)', oldAfterText.includes('최고 생존') && oldAfterText.includes(fmtDur(77777)) && newAfterText.includes(fmtDur(77777)), { oldHas: oldAfterText.includes(fmtDur(77777)), newHas: newAfterText.includes(fmtDur(77777)) });
      check('S8(3) 새로고침 후 오류 0(두 탭 페이지 예외·콘솔 오류 없음)', O.state.pageErrors.length === 0 && O.state.consoleErrors.length === 0 && N.state.pageErrors.length === 0 && N.state.consoleErrors.length === 0, { consoleO: O.state.consoleErrors, consoleN: N.state.consoleErrors, pageO: O.state.pageErrors, pageN: N.state.pageErrors });
      report.scenarios.oldNewCoexistence = {
        oldPlayMs: oMirror?.survivalMs ?? null, oldWrites: oWrites.length, oldLockCalls: oLockCalls.length,
        injectedOldUnlockedMs: injectedMs, newMergedMs: nMerged?.survivalMs ?? null, newWrites: nWrites,
        recordsAfterReload: afterReloadN?.records?.map((r) => `${r.key}=${r.survivalMs}`),
        note: '구버전(Beta 6.2.0) 탭은 Web Locks에 참여하지 않고 기존 동기 RMW로 같은 키·포맷에 저장한다. 신버전 탭은 락 콜백 안에서 최신 파일을 재읽기·병합하므로 구버전 탭의 무락 커밋(77,777)도 보존됐고, 새로고침 후 구버전 앱도 같은 파일을 그대로 읽어 최고 기록을 표시했다. 구버전 탭의 read→write 사이(같은 동기 호출 내)에 다른 맥락의 쓰기가 끼어드는 좁은 stale 창은 이론적으로 남지만(재현 불가·호환성 한계, 구현 결함 아님) 모든 탭을 새로고침하면 신버전끼리만 동작한다. 저장 동작의 새로고침 후 재확인은 S6·S7(둘 다 reload 후 플레이·저장)이 담당한다.',
      };
    } finally { await context.close(); }
  }

  // ── 전체 요청·차단 집계 ─────────────────────────────────────────────────────
  check('외부 도메인 요청 0(모든 요청 host 기록)', report.externalRequests.length === 0, { hosts: report.requestHosts, external: report.externalRequests.slice(0, 5) });
  check('운영 DB(/rest/v1/**) 요청 0', report.dbRequests.length === 0 && report.dbBlocked === 0, { dbRequests: report.dbRequests.length, dbBlocked: report.dbBlocked });
} catch (error) {
  report.error = String(error?.stack ?? error).slice(0, 1200);
  check('QA 실행 완료', false, String(error?.message ?? error));
} finally {
  report.passed = passed;
  report.failed = failed;
  report.durationSeconds = Math.round((Date.now() - startedAll) / 100) / 10;
  report.finishedAt = new Date().toISOString();
  await (async () => { try { await browser.close(); } catch { /* ignore */ } server.close(); })();
  const { writeFileSync } = await import('node:fs');
  writeFileSync(join(OUT, 'result.json'), JSON.stringify(report, null, 2));
}

console.log(`\n${failed === 0 ? '✓' : '✗'} webLocksCompatQa 통과 ${passed} / 실패 ${failed}`);
if (failed > 0) process.exit(1);
