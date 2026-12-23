/**
 * Web Locks 기록 경합 방지 다중 탭 QA (2026-12-23, 로컬 dist 전용).
 * 실행:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/webLocksRecordsQa.mjs
 *
 * 실제 `dist/`(vite build)를 로컬 정적 서버로 내려 headless Chromium 같은 context(같은 localStorage)의
 * 여러 탭으로 검증한다. 운영 DB(/rest/v1/**)·외부 도메인 요청은 0이어야 한다(모든 요청 host 기록).
 *
 * S1  결정론적 stale-write 창: 탭 A가 실제 플레이로 최고 기록을 제출하면 번들의 Web Locks 요청을
 *     init 스크립트가 잠시 붙잡는다. 그 사이 "다른 탭이 이미 커밋한 기록"을 localStorage에 반영한 뒤
 *     락 콜백을 놓아준다 → A는 락 안에서 최신 값을 다시 읽어 병합해야 하며, 두 기록 모두 보존되어야 한다.
 *     (예전 구현은 A가 락 이전에 읽은 스냅숏 전체를 덮어써 다른 탭 기록이 유실됐다 — 구 P2 QA S4 재현.)
 * S2  실제 두 탭 동시 완료: 같은 context 두 탭에서 미러 무한을 거의 동시에 시작·완료시켜
 *     두 제출이 직렬화되고 최종 기록이 두 런의 최댓값인지 확인.
 * S3  navigator.locks 미지원 폴백: navigator.locks를 지운 탭에서 실제 플레이·동기 저장 동작(기존 방식)·
 *     다른 키 보존·오류 0 확인. 폴백에서는 저장소 수준 stale-write 유실 위험이 남음을 함께 기록(한계).
 * S4  P0 타임아웃 fail-closed(실제 Chromium 두 탭): 탭 A가 같은 이름 배타 락을 실제로 점유 → 탭 B가 실제 플레이 제출 후
 *     1,000ms 타임아웃(AbortSignal) → 무락 BEST_RECORDS_KEY 쓰기 0·화면 '저장 대기 중' 표시·저장소 불변 확인 →
 *     A가 더 좋은 같은 키 값(60,000)과 다른 키를 커밋하고 락 해제 → B가 재획득·병합 → 최댓값 보존·화면이 최신값으로 수렴.
 * S5  P0 타임아웃 후 B 우수값 복구: A의 같은 키 값(30,000)이 B(42,383)보다 열등 → 재획득 후 B 값이 최대값으로 저장·
 *     화면 '최고 기록 갱신!' 확정(저장 대기 표시 해소)·다른 키 보존·무락 쓰기 0.
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4481);
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'weblocks-20261223');
const ROOT = process.env.QA_DIST ?? join(process.cwd(), 'dist');
const KEY = 'clocktower.records.best.v1';
const LOCK_NAME = 'clocktower.records.best.v1';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };

function startServer() {
  const server = createServer((req, res) => {
    const url = (req.url ?? '/').split('?')[0];
    const withoutBase = url.startsWith('/BBS/') ? url.slice('/BBS'.length) : url;
    const rel = normalize(decodeURIComponent(withoutBase === '/' || withoutBase === '' ? '/index.html' : withoutBase)).replace(/^\/+/, '');
    const file = join(ROOT, rel);
    readFile(file).then((data) => { res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' }); res.end(data); })
      .catch(() => {
        if (extname(file)) { res.writeHead(404); res.end('not found'); return; }
        readFile(join(ROOT, 'index.html')).then((d) => { res.writeHead(200, { 'content-type': MIME['.html'] }); res.end(d); }).catch(() => { res.writeHead(404); res.end('nf'); });
      });
  });
  return new Promise((resolve) => server.listen(PORT, '127.0.0.1', () => resolve(server)));
}

const report = {
  startedAt: new Date().toISOString(),
  env: 'headless Chromium · 로컬 dist · 한 context(같은 localStorage) 다중 탭',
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

function instrumentLocks() {
  const log = { available: false, calls: [], gate: null, held: [] };
  window.__locksLog = log;
  window.__writeLog = [];
  try {
    const origSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'clocktower.records.best.v1') {
        let mirrorMs = null;
        try { const f = JSON.parse(value); mirrorMs = f.records?.find((r) => r.key === 'mirror:endless:impossible:survival')?.survivalMs ?? null; } catch { /* ignore */ }
        window.__writeLog.push({ at: Date.now(), mirrorMs, count: (() => { try { return JSON.parse(value).records?.length ?? null; } catch { return null; } })() });
      }
      return origSetItem.call(this, key, value);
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

function removeLocks() {
  try { Object.defineProperty(navigator, 'locks', { value: undefined, configurable: true }); }
  catch (error) { window.__locksRemoveError = String(error); }
}

function seedEntry() {
  return {
    key: 'chrono:normal:easy:survival', bossId: 'chrono', mode: 'normal', difficulty: 'easy', metric: 'survival',
    survivalMs: 12345, survivalSeconds: 12, cycle: 1, stage: 1, reachVersion: 2, hpLeft: 5, outcome: 'victory',
    achievedAt: '2026-12-22T00:00:00.000Z', updatedAt: '2026-12-22T00:00:00.000Z', schemaVersion: 1,
    synced: false, syncId: 'seed-qa-chrono', syncedAt: null,
  };
}
function injectedEntry() {
  return {
    key: 'void:endless:impossible:survival', bossId: 'void', mode: 'endless', difficulty: 'impossible', metric: 'survival',
    survivalMs: 55555, survivalSeconds: 55, cycle: 1, stage: 2, reachVersion: 2, hpLeft: 0, outcome: 'defeat',
    achievedAt: '2026-12-23T00:00:00.500Z', updatedAt: '2026-12-23T00:00:00.500Z', schemaVersion: 1,
    synced: false, syncId: 'injected-other-tab-void', syncedAt: null,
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

async function newAppPage(context, initScript, label) {
  const page = await context.newPage();
  if (initScript) await page.addInitScript(initScript);
  const state = attachObservers(page, label);
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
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
async function storageEntry(page, key) {
  return await page.evaluate(({ k, key }) => { const raw = localStorage.getItem(k); if (!raw) return null; try { const f = JSON.parse(raw); return f.records?.find((r) => r.key === key) ?? null; } catch { return null; } }, { k: KEY, key });
}
async function storageFile(page) {
  return await page.evaluate((k) => { const raw = localStorage.getItem(k); return raw ? JSON.parse(raw) : null; }, KEY);
}
/** 화면 결과 문구의 '생존 42초' / '생존 1:23'에서 생존 초(floor)를 읽는다(첫 번째 = 이번 런). */
async function displayedSurvivalSeconds(page) {
  const text = await page.evaluate(() => document.body.innerText);
  const patterns = [/생존\s*(\d+):(\d+)/, /생존\s*(\d+)초/];
  const m1 = text.match(patterns[0]);
  if (m1) return Number(m1[1]) * 60 + Number(m1[2]);
  const m2 = text.match(patterns[1]);
  return m2 ? Number(m2[1]) : null;
}

try {
  // dist 식별 정보(증거)
  const assets = (await readFile(join(ROOT, 'index.html'), 'utf8')).match(/assets\/[A-Za-z0-9._-]+/g) ?? [];
  report.dist.assets = assets;
  report.dist.sha256 = {};
  for (const asset of assets) {
    const data = await readFile(join(ROOT, asset));
    report.dist.sha256[asset] = createHash('sha256').update(data).digest('hex');
  }
  const htmlHash = createHash('sha256').update(await readFile(join(ROOT, 'index.html'))).digest('hex');
  report.dist.sha256['index.html'] = htmlHash;

  // ── context 1: Web Locks 지원 탭들(같은 저장소) ─────────────────────────────
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.route('**/rest/v1/**', (route) => { report.dbRequests.push({ label: 'route-block', method: route.request().method(), url: route.request().url() }); route.abort(); });

  const A = await newAppPage(context, instrumentLocks, 'A');
  const B = await newAppPage(context, instrumentLocks, 'B');
  const locksInfoA = await A.page.evaluate(() => ({ available: window.__locksLog?.available, hasLocks: !!navigator.locks && typeof navigator.locks.request === 'function' }));
  check('S0 브라우저: navigator.locks.request 지원·계측 래퍼 설치', locksInfoA.available === true && locksInfoA.hasLocks === true, locksInfoA);

  // 시드: 다른 키(chrono normal easy 12,345) 1건
  await A.page.evaluate(({ k, entry }) => {
    localStorage.setItem(k, JSON.stringify({ schemaVersion: 1, updatedAt: entry.updatedAt, records: [entry] }));
  }, { k: KEY, entry: seedEntry() });

  // ── S1: 결정론적 stale-write 창 — 락 콜백 직전에 다른 탭 커밋이 들어와도 양쪽 보존 ──
  await A.page.evaluate((name) => { window.__locksLog.gate = { name, hold: true }; }, LOCK_NAME);
  await selectBoss(A.page, '미러', '무한');
  const runA1 = await playEndless(A.page, { keyCode: 'ArrowLeft' });
  const held = await waitFor(() => A.page.evaluate(() => (window.__locksLog?.held?.length ?? 0) === 1), 4000);
  check('S1 실제 플레이 제출이 Web Locks 요청으로 이어져 게이트에 걸림', held && !!runA1.end, { held, overlay: runA1.end?.overlay, approxMs: Math.round((runA1.full?.clock ?? 0) * 1000 / 60) });
  const a1Calls = await A.page.evaluate(() => window.__locksLog.calls);
  check('S1 락 요청 이름·mode=exclusive·AbortSignal', a1Calls.length >= 1 && a1Calls.every((c) => c.name === LOCK_NAME && c.mode === 'exclusive' && c.hasSignal), a1Calls);
  const beforeInject = await storageFile(A.page);
  check('S1 락 콜백 실행 전: A 기록은 아직 저장되지 않음(쓰기가 락 안으로 미뤄짐)', !!beforeInject && !beforeInject.records.some((r) => r.key === 'mirror:endless:impossible:survival'), beforeInject?.records?.map((r) => r.key));
  // "다른 탭 B가 락 안에서 커밋한 기록"을 B 탭에서 저장소에 반영
  await B.page.evaluate(({ k, entry }) => {
    const f = JSON.parse(localStorage.getItem(k));
    f.records = [...f.records.filter((r) => r.key !== entry.key), entry];
    f.updatedAt = entry.updatedAt;
    localStorage.setItem(k, JSON.stringify(f));
  }, { k: KEY, entry: injectedEntry() });
  const injected = await storageEntry(B.page, 'void:endless:impossible:survival');
  check('S1 다른 탭(시뮬레이션) 기록이 A의 락 콜백 직전 저장소에 커밋됨', injected?.survivalMs === 55555, injected?.survivalMs);
  // 락 콜백 놓아줌 → 번들이 락 안에서 최신 값을 다시 읽어 병합 저장해야 한다
  await A.page.evaluate(() => { const run = window.__locksLog.held.shift(); run?.(); });
  const merged1 = await waitFor(async () => {
    const f = await storageFile(A.page);
    return !!f && f.records.some((r) => r.key === 'mirror:endless:impossible:survival')
      && f.records.some((r) => r.key === 'void:endless:impossible:survival' && r.survivalMs === 55555)
      && f.records.some((r) => r.key === 'chrono:normal:easy:survival' && r.survivalMs === 12345);
  }, 4000);
  const after1 = await storageFile(A.page);
  const aMirror = after1?.records?.find((r) => r.key === 'mirror:endless:impossible:survival');
  check('S1 락 안 최신값 재읽기·병합: A 신기록 + 다른 탭 기록 + 시드 모두 보존(유실 0)', merged1 && !!aMirror && aMirror.survivalMs > 0, { records: after1?.records?.map((r) => `${r.key}=${r.survivalMs}`) });
  check('S1 저장 포맷 기존과 동일(최상위 schemaVersion·updatedAt·records)', !!after1 && Object.keys(after1).sort().join(',') === 'records,schemaVersion,updatedAt', after1 && Object.keys(after1));
  const shownA1 = await displayedSurvivalSeconds(A.page);
  const writeLogA1 = await A.page.evaluate(() => window.__writeLog);
  const maxWrittenA1 = Math.max(0, ...writeLogA1.map((w) => w.mirrorMs ?? 0));
  check('S1 저장된 A 기록의 초(floor)가 화면 결과 문구의 생존 시간과 일치', !!aMirror && shownA1 !== null && Math.floor(aMirror.survivalMs / 1000) === shownA1, { stored: aMirror?.survivalMs, shownA1 });
  check('S1 저장된 A 기록 = 이 탭이 실제로 쓴 최댓값', !!aMirror && aMirror.survivalMs === maxWrittenA1, { stored: aMirror?.survivalMs, maxWrittenA1, writeLogA1 });
  report.scenarios.gateMerge = {
    shownSurvivalSeconds: shownA1, storedMirrorMs: aMirror?.survivalMs ?? null,
    writeLogA: writeLogA1,
    injectedVoidMs: injected?.survivalMs ?? null,
    recordsAfter: after1?.records?.map((r) => ({ key: r.key, survivalMs: r.survivalMs })),
    locksCallsInA: a1Calls,
    note: 'A가 스냅숏을 읽은 뒤 다른 탭 기록이 저장소에 커밋되었고, A의 락 콜백은 그 이후에 실행됐다. 락 안 재읽기·병합으로 두 기록 모두 보존됨. 수정 전에는 이 창에서 A의 전체 파일 덮어쓰기로 다른 탭 기록이 유실됐다(구 P2 QA S4).',
  };

  // ── S2: 실제 두 탭 동시 완료(같은 키) — 직렬화·최댓값 보존 ─────────────────────
  // 같은 키(mirror:endless:impossible)만 남기고 시드 키 유지한 채 초기화
  await A.page.evaluate(({ k, entry }) => {
    localStorage.setItem(k, JSON.stringify({ schemaVersion: 1, updatedAt: entry.updatedAt, records: [entry] }));
  }, { k: KEY, entry: seedEntry() });
  await A.page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
  await A.page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await B.page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
  await B.page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await A.page.evaluate(() => { window.__locksLog.gate = null; window.__writeLog.length = 0; });
  await B.page.evaluate(() => { window.__locksLog.gate = null; window.__writeLog.length = 0; });
  await selectBoss(A.page, '미러', '무한');
  await selectBoss(B.page, '미러', '무한');
  const [runA2, runB2] = await Promise.all([playEndless(A.page, { keyCode: 'ArrowLeft' }), playEndless(B.page, { keyCode: 'ArrowLeft' })]);
  const bothSaved = await waitFor(async () => !!(await storageEntry(A.page, 'mirror:endless:impossible:survival')), 4000);
  await sleep(200);
  const after2 = await storageFile(A.page);
  const mirrorFinal = after2?.records?.find((r) => r.key === 'mirror:endless:impossible:survival');
  const displayA2 = await displayedSurvivalSeconds(A.page);
  const displayB2 = await displayedSurvivalSeconds(B.page);
  const writeLogA2 = await A.page.evaluate(() => window.__writeLog);
  const writeLogB2 = await B.page.evaluate(() => window.__writeLog);
  const mergedWriteLog = [...writeLogA2, ...writeLogB2].filter((w) => w.mirrorMs !== null).sort((a, b) => a.at - b.at);
  const maxWritten2 = Math.max(0, ...mergedWriteLog.map((w) => w.mirrorMs));
  const monotonic = mergedWriteLog.every((w, i) => i === 0 || w.mirrorMs >= mergedWriteLog[i - 1].mirrorMs);
  check('S2 두 탭 동시 완료: 최종 기록 = 두 탭이 실제로 쓴 최댓값(열등 기록이 덮지 않음)', bothSaved && !!mirrorFinal && mirrorFinal.survivalMs === maxWritten2 && maxWritten2 > 0, { stored: mirrorFinal?.survivalMs, maxWritten2, mergedWriteLog });
  check('S2 두 탭의 저장 시퀀스 단조 비감소(최고 기록 유지)', mergedWriteLog.length >= 1 && monotonic, mergedWriteLog.map((w) => w.mirrorMs));
  check('S2 저장된 최종 기록의 초(floor)가 두 탭 화면 생존 시간의 최댓값과 일치', !!mirrorFinal && displayA2 !== null && displayB2 !== null && Math.floor(mirrorFinal.survivalMs / 1000) === Math.max(displayA2, displayB2), { stored: mirrorFinal?.survivalMs, displayA2, displayB2 });
  check('S2 시드 키 보존', after2?.records?.some((r) => r.key === 'chrono:normal:easy:survival' && r.survivalMs === 12345));
  const locksA2 = await A.page.evaluate(() => window.__locksLog.calls);
  const locksB2 = await B.page.evaluate(() => window.__locksLog.calls);
  const lockCallsValid = (list) => list.every((c) => c.name === LOCK_NAME && c.mode === 'exclusive' && c.hasSignal);
  const newBestShownA2 = (await A.page.evaluate(() => document.body.innerText)).includes('최고 기록 갱신');
  const newBestShownB2 = (await B.page.evaluate(() => document.body.innerText)).includes('최고 기록 갱신');
  // 두 런의 생존 시간이 같으면(isBetter 동률=기존 유지) 먼저 커밋한 탭만 락을 쓰고 나머지 탭은 덮어쓰지 않는다.
  check('S2 두 탭 중 저장을 시도한 탭은 배타 락 요청(이름·mode·signal), 동률이면 기존 기록 유지', (locksA2.length >= 1 || locksB2.length >= 1) && lockCallsValid(locksA2) && lockCallsValid(locksB2), { A: locksA2.length, B: locksB2.length, newBestShownA2, newBestShownB2 });
  const sameKeyCount = after2?.records?.filter((r) => r.key === 'mirror:endless:impossible:survival').length ?? 0;
  check('S2 같은 키 항목은 1건만 유지', sameKeyCount === 1, sameKeyCount);
  report.scenarios.twoTabConcurrent = { displayA2, displayB2, maxWritten2, stored: mirrorFinal?.survivalMs ?? null, mergedWriteLog, locksCallsA: locksA2.length, locksCallsB: locksB2.length, newBestShownA2, newBestShownB2, records: after2?.records?.map((r) => `${r.key}=${r.survivalMs}`), note: '두 탭의 자연 패배 생존 시간이 같아 동률 규칙(기존 유지)으로 한 탭만 락 저장을 수행했다. 서로 다른 키/다른 값의 병합 보존은 S1(결정론적 stale-write 창)과 단위 테스트에서 검증.' }; 

  check('오류 0(락 지원 탭 A·B): 페이지 예외·콘솔 오류 없음', A.state.pageErrors.length === 0 && B.state.pageErrors.length === 0 && A.state.consoleErrors.length === 0 && B.state.consoleErrors.length === 0, { A: A.state.consoleErrors, B: B.state.consoleErrors, pageA: A.state.pageErrors, pageB: B.state.pageErrors });
  await context.close();

  // ── S3: navigator.locks 미지원 폴백(context 2) ─────────────────────────────
  const context2 = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context2.route('**/rest/v1/**', (route) => { report.dbRequests.push({ label: 'route-block', method: route.request().method(), url: route.request().url() }); route.abort(); });
  const F = await newAppPage(context2, removeLocks, 'F-fallback');
  const fallbackEnv = await F.page.evaluate(() => ({ hasLocks: !!navigator.locks, removeError: window.__locksRemoveError ?? null }));
  check('S3 미지원 환경 구성: navigator.locks 없음', fallbackEnv.hasLocks === false && !fallbackEnv.removeError, fallbackEnv);
  await F.page.evaluate(({ k, entry }) => {
    localStorage.setItem(k, JSON.stringify({ schemaVersion: 1, updatedAt: entry.updatedAt, records: [entry] }));
  }, { k: KEY, entry: seedEntry() });
  await selectBoss(F.page, '미러', '무한');
  const runF = await playEndless(F.page, { keyCode: 'ArrowLeft' });
  const fallbackSaved = await waitFor(async () => !!(await storageEntry(F.page, 'mirror:endless:impossible:survival')), 3000);
  const afterF = await storageFile(F.page);
  const fallbackMirror = afterF?.records?.find((r) => r.key === 'mirror:endless:impossible:survival');
  const shownF = await displayedSurvivalSeconds(F.page);
  check('S3 폴백: 플레이 완료 후 기존 동기 경로로 기록 저장(화면 생존 초와 일치)', fallbackSaved && !!fallbackMirror && shownF !== null && Math.floor(fallbackMirror.survivalMs / 1000) === shownF && fallbackMirror.survivalMs > 0, { shownF, stored: fallbackMirror?.survivalMs });
  check('S3 폴백: 다른 키(chrono 시드) 보존', afterF?.records?.some((r) => r.key === 'chrono:normal:easy:survival' && r.survivalMs === 12345));
  check('S3 폴백: 오류 0(페이지 예외·콘솔 오류 없음)', F.state.pageErrors.length === 0 && F.state.consoleErrors.length === 0, { console: F.state.consoleErrors, page: F.state.pageErrors });
  // 폴백(미지원)에서는 저장소 수준 stale-write 유실 위험이 남음 — 한계로 기록(실패 아님)
  const raceRes = await F.page.evaluate((k) => {
    const snapshot = localStorage.getItem(k);
    const f = JSON.parse(snapshot);
    const mk = (key, ms) => ({ ...f.records[0], key, survivalMs: ms, survivalSeconds: Math.floor(ms / 1000), updatedAt: new Date().toISOString(), achievedAt: new Date().toISOString() });
    const fileA = { ...f, updatedAt: new Date().toISOString(), records: [...f.records.filter((r) => r.key !== 'mirror:race:a:survival'), mk('mirror:race:a:survival', 99999)] };
    localStorage.setItem(k, JSON.stringify(fileA));
    const fileB = { ...f, updatedAt: new Date().toISOString(), records: [...f.records.filter((r) => r.key !== 'mirror:race:b:survival'), mk('mirror:race:b:survival', 88888)] };
    localStorage.setItem(k, JSON.stringify(fileB));
    const after = JSON.parse(localStorage.getItem(k));
    const lostA = !after.records.some((r) => r.key === 'mirror:race:a:survival');
    localStorage.setItem(k, snapshot);
    return { lostA };
  }, KEY);
  report.notes.push(`폴백(navigator.locks 미지원)은 기존 동기 read-modify-write를 유지하므로 저장소 수준 stale-write 유실 창이 남는다(lostA=${raceRes.lostA}, 한계로 문서화).`);
  report.scenarios.fallback = { shownF, stored: fallbackMirror?.survivalMs ?? null, records: afterF?.records?.map((r) => `${r.key}=${r.survivalMs}`), fallbackStaleWindowStillPossible: raceRes.lostA };
  await context2.close();

  // ── S4/S5: P0 — 한 탭이 락 보유, 다른 탭 타임아웃(무락 쓰기 0·pending 표시) → 해제 후 재획득·병합 ──
  const context3 = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context3.route('**/rest/v1/**', (route) => { report.dbRequests.push({ label: 'route-block', method: route.request().method(), url: route.request().url() }); route.abort(); });
  const H = await newAppPage(context3, instrumentLocks, 'H-holder');
  const T = await newAppPage(context3, instrumentLocks, 'T-timeout');

  async function holdExclusiveLock(page) {
    await page.evaluate((name) => new Promise((resolve) => {
      window.__lockHeld = false;
      window.__releaseHeldLock = null;
      navigator.locks.request(name, { mode: 'exclusive' }, () => {
        window.__lockHeld = true;
        return new Promise((done) => { window.__finishHeldLock = done; });
      });
      const timer = setInterval(() => {
        if (window.__lockHeld) { clearInterval(timer); resolve(true); }
      }, 10);
    }), LOCK_NAME);
  }
  async function releaseExclusiveLock(page) {
    await page.evaluate(() => { window.__finishHeldLock?.(); window.__lockHeld = false; });
  }
  async function bodyText(page) { return await page.evaluate(() => document.body.innerText); }
  async function seedOnlyChrono(page) {
    await page.evaluate(({ k, entry }) => {
      localStorage.setItem(k, JSON.stringify({ schemaVersion: 1, updatedAt: entry.updatedAt, records: [entry] }));
    }, { k: KEY, entry: seedEntry() });
  }
  async function reloadApp(page) {
    await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
    await page.evaluate(() => { window.__writeLog.length = 0; window.__locksLog.calls.length = 0; window.__locksLog.gate = null; });
  }

  // ── S4: A가 락 보유 + A의 같은 키 값이 B보다 우수(60,000 > B 42,383) ──
  await seedOnlyChrono(H.page);
  await holdExclusiveLock(H.page);
  const heldS4 = await H.page.evaluate(() => window.__lockHeld === true);
  check('S4 락 점유: 탭 A가 같은 이름 배타 락을 실제로 보유', heldS4);
  await T.page.evaluate(() => { window.__writeLog.length = 0; window.__locksLog.calls.length = 0; });
  await selectBoss(T.page, '미러', '무한');
  const runT4 = await playEndless(T.page, { keyCode: 'ArrowLeft' });
  await sleep(300);
  const pendingText4 = await bodyText(T.page);
  check('S4 B 제출 직후: 결과 화면에 최고 기록 갱신+저장 대기 표시(영구 저장 완료 표기 아님)', pendingText4.includes('최고 기록 갱신') && pendingText4.includes('저장 대기 중'), pendingText4.slice(-260));
  const aborted4 = await waitFor(() => T.page.evaluate(() => window.__locksLog.calls.some((c) => c.aborted === true && c.name === 'clocktower.records.best.v1' && c.mode === 'exclusive' && c.hasSignal)), 2600);
  check('S4 타임아웃: B의 락 요청이 1,000ms 후 AbortSignal로 취소(aborted=true)', aborted4, await T.page.evaluate(() => window.__locksLog.calls));
  const bWritesWhileHeld4 = await T.page.evaluate((w) => window.__writeLog.filter((x) => x.at < w), Date.now());
  check('S4 B 무락 BEST_RECORDS_KEY 쓰기 0(락 점유 중)', bWritesWhileHeld4.length === 0, bWritesWhileHeld4);
  const storageDuringHold4 = await storageFile(T.page);
  check('S4 락 점유 중 저장소 불변: 시드만 있고 B 기록은 아직 없음', storageDuringHold4?.records?.length === 1 && !storageDuringHold4.records.some((r) => r.key === 'mirror:endless:impossible:survival'), storageDuringHold4?.records?.map((r) => `${r.key}=${r.survivalMs}`));
  const pendingText4b = await bodyText(T.page);
  check('S4 타임아웃 뒤에도 B 화면은 저장 대기 표시 유지', pendingText4b.includes('저장 대기 중'));
  // A가 락을 쥔 채 자기 기록(같은 키 더 좋은 60,000 + 다른 키 void 55,555)을 저장소에 커밋
  await H.page.evaluate(({ k, seed, voidEntry, mirrorEntry }) => {
    localStorage.setItem(k, JSON.stringify({ schemaVersion: 1, updatedAt: mirrorEntry.updatedAt, records: [seed, voidEntry, mirrorEntry] }));
  }, {
    k: KEY,
    seed: seedEntry(),
    voidEntry: injectedEntry(),
    mirrorEntry: { ...injectedEntry(), key: 'mirror:endless:impossible:survival', bossId: 'mirror', survivalMs: 60000, survivalSeconds: 60, syncId: 'qa-holder-mirror-60k', achievedAt: '2026-12-23T00:00:02.000Z', updatedAt: '2026-12-23T00:00:02.000Z' },
  });
  const releaseAt4 = Date.now();
  await releaseExclusiveLock(H.page);
  const converged4 = await waitFor(async () => {
    const text = await bodyText(T.page);
    return !text.includes('저장 대기 중') && text.includes('최고 기록') && !text.includes('최고 기록 갱신');
  }, 4000);
  const finalText4 = await bodyText(T.page);
  check('S4 해제 후 재획득: B가 저장을 마치고 화면이 타 탭 우수값으로 수렴(최고 기록 갱신 사라짐·저장 대기 해소)', converged4, finalText4.slice(-260));
  const after4 = await storageFile(T.page);
  const mirror4 = after4?.records?.find((r) => r.key === 'mirror:endless:impossible:survival');
  check('S4 병합 결과: 같은 키 최댓값 60,000 보존(B의 42,383이 덮지 않음)', mirror4?.survivalMs === 60000, { mirror: mirror4?.survivalMs, records: after4?.records?.map((r) => `${r.key}=${r.survivalMs}`) });
  check('S4 병합 결과: 다른 키 void 55,555·시드 chrono 12,345 모두 보존', after4?.records?.some((r) => r.key === 'void:endless:impossible:survival' && r.survivalMs === 55555) && after4?.records?.some((r) => r.key === 'chrono:normal:easy:survival' && r.survivalMs === 12345));
  const writeLogT4 = await T.page.evaluate(() => window.__writeLog);
  check('S4 B 쓰기: 락 해제 전 무락 쓰기 0·해제 후 락 안 커밋 쓰기 1회 이상', writeLogT4.every((w) => w.at >= releaseAt4) && writeLogT4.length >= 1, { releaseAt4, writeLogT4 });
  const locksT4 = await T.page.evaluate(() => window.__locksLog.calls);
  check('S4 B 락 요청: 모두 이름·mode=exclusive·signal, 재시도 상한 이하', locksT4.length >= 2 && locksT4.every((c) => c.name === LOCK_NAME && c.mode === 'exclusive' && c.hasSignal) && locksT4.length <= 1 + 5, locksT4.length);
  report.scenarios.timeoutRecoveryAWin = {
    abortedRequests: locksT4.filter((c) => c.aborted).length, lockCallsB: locksT4.length,
    writesBWhileHeld: bWritesWhileHeld4.length, writesBTotal: writeLogT4.length,
    storedMirror: mirror4?.survivalMs ?? null,
    records: after4?.records?.map((r) => `${r.key}=${r.survivalMs}`),
    finalTextTail: finalText4.slice(-200),
    note: 'A가 락 보유 중 B는 타임아웃 후에도 저장소를 건드리지 않고 저장 대기만 표시했다. A 해제 후 B가 재획득해 병합했고 더 좋은 A 값(60,000)이 보존되며 B 화면이 최신값으로 수렴했다.',
  };

  // ── S5: A가 락 보유 + A의 같은 키 값이 B보다 열등(30,000 < B 42,383) → B 우수값이 최종 ──
  await seedOnlyChrono(H.page);
  await reloadApp(H.page);
  await reloadApp(T.page);
  await holdExclusiveLock(H.page);
  const heldS5 = await H.page.evaluate(() => window.__lockHeld === true);
  check('S5 락 점유: 탭 A가 배타 락을 다시 보유', heldS5);
  await selectBoss(T.page, '미러', '무한');
  const runT5 = await playEndless(T.page, { keyCode: 'ArrowLeft' });
  await sleep(300);
  const aborted5 = await waitFor(() => T.page.evaluate(() => window.__locksLog.calls.some((c) => c.aborted === true)), 2600);
  check('S5 타임아웃: B 락 요청 취소(aborted=true)', aborted5);
  const writesHeld5 = await T.page.evaluate(() => window.__writeLog.filter((x) => x.at < Date.now()));
  // 위 필터는 호출 시점까지의 모든 B 쓰기 — 아직 해제 전이므로 0이어야 한다.
  check('S5 B 무락 BEST_RECORDS_KEY 쓰기 0(락 점유 중)', writesHeld5.length === 0, writesHeld5);
  const heldText5 = await bodyText(T.page);
  check('S5 타임아웃 중 결과 화면: 최고 기록 갱신+저장 대기 표시', heldText5.includes('최고 기록 갱신') && heldText5.includes('저장 대기 중'));
  // 타이틀로 복귀: pending 상태가 타이틀 화면에서도 '저장 대기 중'으로 보이고, 커밋 후 사라져야 한다.
  await T.page.getByRole('button', { name: '타이틀로' }).last().click();
  await T.page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 10000 });
  await sleep(250);
  const titlePending5 = await bodyText(T.page);
  check('S5 타이틀 복귀(커밋 전): 최고 기록 영역에 저장 대기 표시·낙관 기록 42초 표시', titlePending5.includes('저장 대기 중') && titlePending5.includes('42초'), titlePending5.slice(-500));
  await H.page.evaluate(({ k, seed, gearEntry, mirrorEntry }) => {
    localStorage.setItem(k, JSON.stringify({ schemaVersion: 1, updatedAt: mirrorEntry.updatedAt, records: [seed, gearEntry, mirrorEntry] }));
  }, {
    k: KEY,
    seed: seedEntry(),
    gearEntry: { ...injectedEntry(), key: 'gearknight:endless:impossible:survival', bossId: 'gearknight', survivalMs: 66000, survivalSeconds: 66, syncId: 'qa-holder-gear-66k', achievedAt: '2026-12-23T00:00:03.000Z', updatedAt: '2026-12-23T00:00:03.000Z' },
    mirrorEntry: { ...injectedEntry(), key: 'mirror:endless:impossible:survival', bossId: 'mirror', survivalMs: 30000, survivalSeconds: 30, syncId: 'qa-holder-mirror-30k', achievedAt: '2026-12-23T00:00:03.000Z', updatedAt: '2026-12-23T00:00:03.000Z' },
  });
  const releaseAt5 = Date.now();
  await releaseExclusiveLock(H.page);
  const converged5 = await waitFor(async () => {
    const text = await bodyText(T.page);
    return !text.includes('저장 대기 중') && text.includes('42초');
  }, 4000);
  const finalText5 = await bodyText(T.page);
  check('S5 해제 후 재획득: 타이틀 화면의 저장 대기 표시가 사라지고 B 우수값 42초가 확정 표시', converged5, finalText5.slice(-500));
  const after5 = await storageFile(T.page);
  const mirror5 = after5?.records?.find((r) => r.key === 'mirror:endless:impossible:survival');
  check('S5 병합 결과: 같은 키 최댓값 = B의 실제 기록 42,383(>30,000, A의 30,000을 이김)', !!mirror5 && mirror5.survivalMs === 42383 && mirror5.syncId !== 'qa-holder-mirror-30k' && mirror5.syncId !== undefined, { stored: mirror5?.survivalMs, syncId: mirror5?.syncId });
  check('S5 저장값 초(floor)가 결과 화면 생존 초(42)와 일치', !!mirror5 && Math.floor(mirror5.survivalMs / 1000) === 42 && runT5.end?.overlay === 'defeat', { stored: mirror5?.survivalMs, overlay: runT5.end?.overlay });
  check('S5 병합 결과: 다른 키 gearknight 66,000·시드 chrono 12,345 보존', after5?.records?.some((r) => r.key === 'gearknight:endless:impossible:survival' && r.survivalMs === 66000) && after5?.records?.some((r) => r.key === 'chrono:normal:easy:survival' && r.survivalMs === 12345));
  const writeLogT5 = await T.page.evaluate(() => window.__writeLog);
  check('S5 B 쓰기: 락 해제 전 0·해제 후 락 안 커밋 쓰기 1회 이상', writeLogT5.length >= 1 && writeLogT5.every((w) => w.at >= releaseAt5), { releaseAt5, writeLogT5 });
  const locksT5 = await T.page.evaluate(() => window.__locksLog.calls);
  check('S5 B 락 요청: 모두 이름·mode=exclusive·signal, 재시도 상한 이하', locksT5.length >= 2 && locksT5.every((c) => c.name === LOCK_NAME && c.mode === 'exclusive' && c.hasSignal) && locksT5.length <= 1 + 5, locksT5.length);
  check('S5 오류 0(H·T): 페이지 예외·콘솔 오류 없음', H.state.pageErrors.length === 0 && T.state.pageErrors.length === 0 && H.state.consoleErrors.length === 0 && T.state.consoleErrors.length === 0, { consoleH: H.state.consoleErrors, consoleT: T.state.consoleErrors, pageH: H.state.pageErrors, pageT: T.state.pageErrors });
  report.scenarios.timeoutRecoveryBWin = {
    runT5overlay: runT5.end?.overlay ?? null, storedMirror: mirror5?.survivalMs ?? null,
    titlePendingText: titlePending5.slice(-260), writesBTotal: writeLogT5.length,
    records: after5?.records?.map((r) => `${r.key}=${r.survivalMs}`),
    finalTextTail: finalText5.slice(-260),
    note: 'A의 열등 값(30,000)을 B의 타임아웃 대기 기록(42,383)이 재획득 병합에서 이겨 최댓값으로 저장됐다. 타이틀로 복귀한 pending 상태에서도 저장 대기 표시가 보이고 커밋 후 해소됐다.',
  };
  await context3.close();

  // ── 전체 요청·차단 집계 ─────────────────────────────────────────────────────
  const externalCount = report.externalRequests.length;
  check('외부 도메인 요청 0(모든 요청 host 기록)', externalCount === 0, { hosts: report.requestHosts, external: report.externalRequests.slice(0, 5) });
  check('운영 DB(/rest/v1/**) 요청 0', report.dbRequests.length === 0 && report.dbBlocked === 0, { dbRequests: report.dbRequests.length, dbBlocked: report.dbBlocked });
} catch (error) {
  report.error = String(error?.stack ?? error).slice(0, 1200);
  check('QA 실행 완료', false, String(error?.message ?? error));
} finally {
  report.passed = passed;
  report.failed = failed;
  report.finishedAt = new Date().toISOString();
  await (async () => { try { await browser.close(); } catch { /* ignore */ } server.close(); })();
  const { writeFileSync } = await import('node:fs');
  writeFileSync(join(OUT, 'result.json'), JSON.stringify(report, null, 2));
}

console.log(`\n${failed === 0 ? '✓' : '✗'} webLocksRecordsQa 통과 ${passed} / 실패 ${failed}`);
if (failed > 0) process.exit(1);
