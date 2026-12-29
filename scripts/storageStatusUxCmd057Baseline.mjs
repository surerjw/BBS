/**
 * CMD-20261225-057 P0 — 수정 전 결함 재현(기준 db61d1f env-less 빌드, 제품 코드 무수정).
 *
 * 대상: F-01(레거시 메모리 보관 라벨 누락) · F-02(업적 상태·안내 0종 미표시) ·
 *       F-03(손상 원문을 '무한모드 기록 없음'으로 표시) · F-07(서버 오류 내부 env 문자열 노출).
 * 실행:
 *   PATH=/workspace/tools/node20/bin:$PATH PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   QA_DIST=.tmp-test/baseline-dist node scripts/storageStatusUxCmd057Baseline.mjs
 * 결과: docs/data/records-storage-status-ux-cmd057/baseline/browser-baseline.json · shots/
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync, statSync, readdirSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { initScript as qaInitScript, readState } from './practiceUx2Cmd051Lib.mjs';

const PORT = Number(process.env.QA_PORT ?? 4871);
const OUT_DIR = join('docs', 'data', 'records-storage-status-ux-cmd057', 'baseline');
const SHOT_DIR = join(OUT_DIR, 'shots');
const DIST = join(process.cwd(), process.env.QA_DIST ?? '.tmp-test/baseline-dist');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon',
};
mkdirSync(SHOT_DIR, { recursive: true });

const BEST_KEY = 'clocktower.records.best.v1';
const ACH_KEY = 'clocktower.achievements.v1';
const T0 = '2026-12-29T00:00:00.000Z';
const assets = readdirSync(join(DIST, 'assets'));
const indexFile = assets.find((f) => /^index-.*\.js$/.test(f));
const distIndexBytes = statSync(join(DIST, 'assets', indexFile)).size;

function entry(bossId, mode, difficulty, o) {
  return {
    key: `${bossId}:${mode}:${difficulty}:survival`, bossId, mode, difficulty, metric: 'survival',
    survivalMs: o.ms, survivalSeconds: Math.floor(o.ms / 1000), cycle: o.cycle, stage: o.stage,
    reachVersion: o.reachVersion ?? 2, hpLeft: o.hpLeft ?? 0, outcome: o.outcome ?? 'defeat',
    achievedAt: T0, updatedAt: T0, schemaVersion: 1, synced: true, syncId: `seed-${bossId}`, syncedAt: T0,
  };
}
function bestFile(records, extra = {}) { return { schemaVersion: 1, updatedAt: T0, records, ...extra }; }
function achFile(unlocks, extra = {}) { return { schemaVersion: 1, updatedAt: T0, unlocks, ...extra }; }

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
    cmd: 'CMD-20261225-057 P0 baseline (pre-fix)',
    at: new Date().toISOString(),
    base: 'db61d1f (Beta 6.5.0)',
    dist: { file: indexFile, bytes: distIndexBytes },
    note: '수정 전 env-less 빌드 재현 · /rest/v1/** 차단 · 결과 오버레이 강제 패배는 QA fiber 계측(__qaForceDefeat) · 실제 플레이 아님.',
  },
  scenarios: {},
  checks: [],
  dbRequests: 0,
  pageErrors: [],
};
let browser;

const seedScript = ({ seed }) => {
  if (seed.best) localStorage.setItem('clocktower.records.best.v1', JSON.stringify(seed.best));
  if (seed.rawBest) localStorage.setItem('clocktower.records.best.v1', seed.rawBest);
  if (seed.ach) localStorage.setItem('clocktower.achievements.v1', JSON.stringify(seed.ach));
  if (seed.rawAch) localStorage.setItem('clocktower.achievements.v1', seed.rawAch);
};
const lockScript = ({ mode }) => {
  if (!mode) return;
  const def = (value) => { try { Object.defineProperty(navigator, 'locks', { configurable: true, get: () => value }); } catch { /* noop */ } };
  if (mode === 'unsupported') def(undefined);
};
const quotaScript = ({ guardKeys }) => {
  const origSet = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) {
    if (guardKeys.includes(String(k))) throw new DOMException('QuotaExceededError (QA)', 'QuotaExceededError');
    return origSet.call(this, k, v);
  };
};

async function newContext({ viewport = { width: 390, height: 844 }, seed = null, lock = null, quota = null, qa = false, blockStorage = false }) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch: viewport.width <= 390, isMobile: viewport.width <= 390 });
  if (qa) await ctx.addInitScript(({ seedData, achData }) => { window.__SEED_BEST = seedData; window.__SEED_ACH__ = achData; }, { seedData: seed?.best ?? bestFile([]), achData: seed?.ach ?? achFile([]) });
  if (qa) await ctx.addInitScript(qaInitScript);
  if (seed) await ctx.addInitScript(seedScript, { seed });
  if (lock) await ctx.addInitScript(lockScript, { mode: lock });
  if (quota) await ctx.addInitScript(quotaScript, { guardKeys: quota });
  if (blockStorage) await ctx.addInitScript(() => { Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new Error('localStorage blocked (QA)'); } }); });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => result.pageErrors.push(String(e)));
  await page.route('**/rest/v1/**', (route) => { result.dbRequests += 1; return route.abort(); });
  return { ctx, page };
}
async function gotoTitle(page) {
  await page.goto(BASE, { waitUntil: 'load' });
  await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 20000 });
  await page.waitForTimeout(300);
}
async function snapshotTitle(page) {
  return page.evaluate(() => {
    const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
    const h2s = [...document.querySelectorAll('h2')];
    const sectionByHeading = (needle) => {
      const h = h2s.find((x) => norm(x.innerText).includes(needle));
      if (!h) return null;
      const container = h.parentElement;
      return { heading: norm(h.innerText), text: norm(container.innerText).slice(0, 1500) };
    };
    return {
      bodyText: norm(document.body.innerText).slice(0, 3000),
      recentRecords: sectionByHeading('최근 전투 기록'),
      bestRecords: sectionByHeading('최고 생존 기록'),
      hiddenAchievements: sectionByHeading('히든 업적'),
    };
  });
}

async function runChronoEndlessDefeat(page) {
  await page.getByRole('button', { name: /무한/ }).first().click();
  await page.waitForTimeout(60);
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: '전투 시작' }).click();
  const t0 = Date.now();
  while (Date.now() - t0 < 8000) {
    const st = await readState(page);
    if (st && st.overlay === 'bossTurn' && st.tick > 4) break;
    await page.waitForTimeout(50);
  }
  await page.waitForTimeout(2400);
  await page.evaluate(() => window.__qaForceDefeat?.());
  const t1 = Date.now();
  while (Date.now() - t1 < 8000) {
    const s = await readState(page);
    if (s && s.overlay === 'defeat') break;
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(350);
  return page.evaluate(() => {
    const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
    const overlay = [...document.querySelectorAll('div')].find((d) => d.className && typeof d.className === 'string' && d.className.includes('absolute inset-0 z-10') && /승리!|패배\.\.\./.test(d.innerText));
    return overlay ? norm(overlay.innerText) : null;
  });
}

browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });

// F-01: Web Locks 미지원 + 용량 초과 → storage='memory'·pendingSave=false (레거시 경로)
{
  const seed = { best: bestFile([entry('chrono', 'endless', 'impossible', { ms: 1000, cycle: 1, stage: 1 })]), ach: null };
  const { ctx, page } = await newContext({ seed, lock: 'unsupported', quota: [BEST_KEY], qa: true });
  await gotoTitle(page);
  const overlayText = await runChronoEndlessDefeat(page);
  await page.screenshot({ path: join(SHOT_DIR, 'F01-result-390x844-memory-missing-label.png') });
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('clocktower.records.best.v1')).records.find((r) => r.bossId === 'chrono')?.survivalMs ?? null);
  await page.getByRole('button', { name: '타이틀로', exact: true }).last().click();
  await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 8000 });
  await page.waitForTimeout(300);
  const title = await snapshotTitle(page);
  await page.screenshot({ path: join(SHOT_DIR, 'F01-title-after-390x844.png') });
  result.scenarios['F-01'] = {
    label: '결과 화면 메모리 보관 라벨 누락(레거시: Web Locks 미지원 + 용량 초과)',
    overlayText,
    overlayHasBestUpdated: /최고 기록 갱신!/.test(overlayText ?? ''),
    overlayHasMemoryLabel: /이 탭에만 보관 중/.test(overlayText ?? ''),
    overlayHasPendingLabel: /저장 대기 중/.test(overlayText ?? ''),
    storedBestMsBeforeTitleReturn: stored,
    titleBestText: title.bestRecords?.text ?? null,
    titleShowsMemoryLabel: /이 탭에만 보관 중/.test(title.bestRecords?.text ?? ''),
  };
  result.checks.push({ name: 'F-01 재현: 결과는 갱신 표시·메모리 보관 라벨 없음, 타이틀은 이 탭에만 보관 중', ok: result.scenarios['F-01'].overlayHasBestUpdated && !result.scenarios['F-01'].overlayHasMemoryLabel && !result.scenarios['F-01'].overlayHasPendingLabel && result.scenarios['F-01'].titleShowsMemoryLabel });
  await ctx.close();
}

// F-02a: 업적 손상 원문 + 0종 → 안내 미표시
{
  const seed = { best: bestFile([entry('chrono', 'endless', 'impossible', { ms: 184000, cycle: 5, stage: 3 })]), rawAch: '{oops' };
  const { ctx, page } = await newContext({ seed });
  await gotoTitle(page);
  const title = await snapshotTitle(page);
  await page.screenshot({ path: join(SHOT_DIR, 'F02-title-390x844-ach-corrupt.png') });
  result.scenarios['F-02a'] = {
    label: '업적 손상 원문 + 획득 0종 — 업적 안내 미표시',
    bodyHasAchCorruptNotice: /업적을 읽지 못했습니다/.test(title.bodyText),
    hiddenAchievements: title.hiddenAchievements,
    bodyTextSnippet: title.bodyText.slice(0, 600),
  };
  result.checks.push({ name: 'F-02a 재현: 업적 손상 원문인데 타이틀에 "업적을 읽지 못했습니다" 안내 없음', ok: !result.scenarios['F-02a'].bodyHasAchCorruptNotice });
  await ctx.close();
}

// F-02b: localStorage 접근 불가 → 업적 0종 메모리 보관 상태 미표시
{
  const { ctx, page } = await newContext({ blockStorage: true });
  await gotoTitle(page);
  const title = await snapshotTitle(page);
  await page.screenshot({ path: join(SHOT_DIR, 'F02-title-390x844-storage-blocked.png') });
  result.scenarios['F-02b'] = {
    label: '저장소 접근 불가 + 업적 0종 — 업적 메모리 보관 상태 누락',
    bodyHasAchMemoryLabel: /업적을 이 탭에만 보관 중/.test(title.bodyText),
    bodyHasAchLimitHint: /아직 저장되지 않은 업적은 복원되지 않을 수 있습니다/.test(title.bodyText),
    bodyHasRecordMemoryLabel: /이 탭에만 보관 중/.test(title.bestRecords?.text ?? ''),
    hiddenAchievements: title.hiddenAchievements,
  };
  result.checks.push({ name: 'F-02b 재현: 업적 0종이면 업적 저장 상태·한계 안내 미표시(기록 라벨만 표시)', ok: !result.scenarios['F-02b'].bodyHasAchMemoryLabel && !result.scenarios['F-02b'].bodyHasAchLimitHint && result.scenarios['F-02b'].bodyHasRecordMemoryLabel });
  await ctx.close();
}

// F-03: 손상 원문 → 카드 '무한모드 기록 없음' ×4 + notice
{
  const seed = { rawBest: '{broken json', ach: null };
  const { ctx, page } = await newContext({ seed });
  await gotoTitle(page);
  const title = await snapshotTitle(page);
  await page.screenshot({ path: join(SHOT_DIR, 'F03-title-390x844-corrupt-raw.png'), fullPage: true });
  const countNone = (title.bestRecords?.text.match(/무한모드 기록 없음/g) ?? []).length;
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await page.getByRole('heading', { name: '보스 선택' }).waitFor({ timeout: 5000 });
  await page.waitForTimeout(200);
  const bossSelectText = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').trim());
  await page.screenshot({ path: join(SHOT_DIR, 'F03-boss-select-390x844-corrupt-raw.png') });
  result.scenarios['F-03'] = {
    label: '손상 원문에서 카드가 기록 없음으로 표시',
    titleBestText: title.bestRecords?.text ?? null,
    noneCountOnTitle: countNone,
    hasCorruptNotice: /기록을 읽지 못했습니다/.test(title.bestRecords?.text ?? ''),
    bossSelectNoneCount: (bossSelectText.match(/무한모드 기록 없음/g) ?? []).length,
  };
  result.checks.push({ name: 'F-03 재현: 손상 원문에서 카드 "무한모드 기록 없음" ×4(타이틀·보스 선택) + 손상 notice', ok: countNone === 4 && result.scenarios['F-03'].hasCorruptNotice && result.scenarios['F-03'].bossSelectNoneCount === 4 });
  await ctx.close();
}

// F-07: env-less 빌드 서버 기록 오류 내부 문자열 노출
{
  const { ctx, page } = await newContext({ seed: { best: null, ach: null } });
  await gotoTitle(page);
  const title = await snapshotTitle(page);
  await page.screenshot({ path: join(SHOT_DIR, 'F07-title-390x844-server-error.png'), fullPage: true });
  result.scenarios['F-07'] = {
    label: 'env-less 빌드(서버 기록 설정 없음) — 내부 오류 문자열 노출',
    recentRecordsText: title.recentRecords?.text ?? null,
    showsInternalError: /오류 상세: Supabase environment variables are not configured\./.test(title.bodyText),
    bodySnippet: title.bodyText.slice(0, 900),
  };
  result.checks.push({ name: 'F-07 재현: 최근 전투 기록에 "오류 상세: Supabase environment variables are not configured." 노출', ok: result.scenarios['F-07'].showsInternalError === true });
  await ctx.close();
}

result.summary = {
  checks: result.checks.length,
  passed: result.checks.filter((c) => c.ok).length,
  failed: result.checks.filter((c) => !c.ok).map((c) => c.name),
  dbRequests: result.dbRequests,
  pageErrors: result.pageErrors.length,
};
writeFileSync(join(OUT_DIR, 'browser-baseline.json'), JSON.stringify(result, null, 2));
await browser.close();
server.close();
console.log(JSON.stringify(result.summary, null, 2));
