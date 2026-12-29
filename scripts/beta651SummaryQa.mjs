/**
 * CMD-20261225-058 P3 — RC-01 타이틀 보스별 기록·업적 통합 조회 브라우저 QA (env-less dist · RC-01 후보).
 *
 * 검증:
 *  - 데이터 매트릭스 13종(신규·일부·전체·크로노 구/신 혼재·업적 0/일부/전체·저장 대기·메모리 보관·손상 원문·상위 스키마·다른 탭 갱신·서버 조회 실패)
 *  - CMD-057 보완 경계: readStatus 복구 후 정상화 · 정상→읽기 전용 전이 · 로컬 저장소 불가+서버 미설정 동시 ·
 *    일시 서버 실패 모의 응답(.tmp-test/mock-dist) · 업적 정보 DOM·접근성 속성 비노출 · 상위 스키마 빈 기록 문구 · 저장 JSON·백업 정책 불변
 *  - 레이아웃 6 화면 조건(320×568 · 390×844 · 768×1024 · 1280×800 · 큰 글꼴 20px 390×844 · 큰 글꼴 20px 1280×800)
 *  - 글꼴 rem 확인(20px root 에서 기록·업적 안내 확대)
 *  - 저장 무결성 계측(정상 조회 락 0·저장 키 쓰기 0) · 운영 DB 요청 0
 *
 * 실행:
 *   PATH=/workspace/tools/node20/bin:$PATH PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/recordsSummaryUxCmd058Qa.mjs
 * 결과: docs/data/records-summary-ux-cmd058/{records-summary-qa.json, shots/}
 * 주의: 무한모드 패배 결과는 QA fiber 강제 패배(__qaForceDefeat) — 자연 플레이 아님. 일시 서버 실패는 운영 DB 접근 없는 모의 응답.
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync, statSync, readdirSync, existsSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { initScript as qaInitScript, readState } from './practiceUx2Cmd051Lib.mjs';

const PORT = Number(process.env.QA_PORT ?? 4874);
const MOCK_PORT = Number(process.env.QA_MOCK_PORT ?? 4875);
const OUT_DIR = join('docs', 'data', 'beta-651', 'release', 'summary-qa');
const SHOT_DIR = join(OUT_DIR, 'shots');
const DIST = join(process.cwd(), process.env.QA_DIST ?? 'dist');
const MOCK_DIST = join(process.cwd(), '.tmp-test/mock-dist');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon',
};
mkdirSync(SHOT_DIR, { recursive: true });

const BEST_KEY = 'clocktower.records.best.v1';
const BEST_BACKUP_KEY = 'clocktower.records.best.v1.backup';
const ACH_KEY = 'clocktower.achievements.v1';
const ACH_BACKUP_KEY = 'clocktower.achievements.v1.backup';
const STORE_KEYS = [BEST_KEY, BEST_BACKUP_KEY, ACH_KEY, ACH_BACKUP_KEY];
const T0 = '2026-12-29T00:00:00.000Z';
const ACH_NAMES = ['시간의 틈새', '완벽한 톱니바퀴', '사건의 지평선', '영원의 지배자'];
const ACH_IDS = ['chrono.hp1RampageClear', 'gear.rotorPerfect', 'void.eventHorizon', 'chrono.cycle12.cleared'];
const BOSS_ORDER = ['크로노', '기어 나이트', '보이드', '미러'];
const EMPTY = '아직 무한모드 기록이 없습니다.';
const READONLY_EMPTY = '이 버전에서 확인 가능한 기록이 없습니다.';
const UNREADABLE = '기록을 확인할 수 없습니다.';
const READONLY_NOTICE = '더 새로운 버전에서 저장된 기록입니다. 이 버전에서는 읽기만 합니다.';
const ENV_LESS_SERVER = '이 배포 환경에서는 서버 전투 기록을 이용할 수 없습니다. 이 기기의 기록은 계속 확인할 수 있습니다.';
const ENV_LESS_LOCAL_BLOCKED = '이 배포 환경에서는 서버 전투 기록을 이용할 수 없습니다.';
const TRANSIENT_SERVER = '서버 전투 기록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.';

const assets = readdirSync(join(DIST, 'assets'));
const indexFile = assets.find((f) => /^index-.*\.js$/.test(f));
const distIndexBytes = statSync(join(DIST, 'assets', indexFile)).size;

function entry(bossId, mode, difficulty, o) {
  return {
    key: `${bossId}:${mode}:${difficulty}:survival`, bossId, mode, difficulty, metric: 'survival',
    survivalMs: o.ms, survivalSeconds: Math.floor(o.ms / 1000), cycle: o.cycle, stage: o.stage,
    reachVersion: o.reachVersion ?? 2, hpLeft: o.hpLeft ?? 0, outcome: o.outcome ?? 'defeat',
    achievedAt: o.updatedAt ?? T0, updatedAt: o.updatedAt ?? T0, schemaVersion: 1, synced: true,
    syncId: o.syncId ?? `seed-${bossId}-${mode}-${difficulty}`, syncedAt: T0,
  };
}
function achUnlock(id, bossId, difficulty, metric) {
  return { id, bossId, difficulty, unlockedAt: T0, firstUnlockedAt: T0, metric, run: { survivalMs: 600000, cycle: 12, stage: 4, outcome: 'victory' }, schemaVersion: 1 };
}
const ACH_GEAR = achUnlock('gear.rotorPerfect', 'gearknight', 'impossible', { key: 'rotorInsideMs', value: 10500, threshold: 10000 });
const ACH_VOID = achUnlock('void.eventHorizon', 'void', 'hard', { key: 'voidBandHoldMs', value: 7600, threshold: 7500 });
const ACH_CHRONO_HP1 = achUnlock('chrono.hp1RampageClear', 'chrono', 'impossible', { key: 'hpAtRampageEntry', value: 1, threshold: 1 });
const ACH_CHRONO_C12 = achUnlock('chrono.cycle12.cleared', 'chrono', 'impossible', { key: 'cycle12SurvivalMs', value: 600000, threshold: 12 });
const ACH_ALL = [ACH_GEAR, ACH_VOID, ACH_CHRONO_HP1, ACH_CHRONO_C12];
function bestFile(records, extra = {}) { return { schemaVersion: 1, updatedAt: T0, records, ...extra }; }
function achFile(unlocks, extra = {}) { return { schemaVersion: 1, updatedAt: T0, unlocks, ...extra }; }
const FULL_RECORDS = [
  entry('chrono', 'endless', 'impossible', { ms: 184000, cycle: 5, stage: 3 }),
  entry('gearknight', 'endless', 'impossible', { ms: 201000, cycle: 6, stage: 4 }),
  entry('void', 'endless', 'impossible', { ms: 336000, cycle: 11, stage: 4 }),
  entry('mirror', 'endless', 'impossible', { ms: 300000, cycle: 7, stage: 2 }),
];

function makeServer(distDir) {
  return createServer((req, res) => {
    try {
      const url = new URL(req.url, 'http://127.0.0.1');
      let p = url.pathname;
      if (p === '/') { res.writeHead(302, { location: '/BBS/' }); res.end(); return; }
      if (!p.startsWith('/BBS/')) { res.writeHead(404); res.end('nf'); return; }
      p = p.slice('/BBS/'.length);
      if (p === '' || p === '/') p = 'index.html';
      const file = normalize(join(distDir, p));
      if (!file.startsWith(distDir)) { res.writeHead(403); res.end(); return; }
      const st = statSync(file);
      if (st.isDirectory()) { res.writeHead(404); res.end('nf'); return; }
      res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(readFileSync(file));
    } catch { res.writeHead(404); res.end('nf'); }
  });
}
const server = makeServer(DIST);
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${PORT}/BBS/`;
let mockServer = null;
let MOCK_BASE = null;
if (existsSync(MOCK_DIST)) {
  mockServer = makeServer(MOCK_DIST);
  await new Promise((r) => mockServer.listen(MOCK_PORT, '127.0.0.1', r));
  MOCK_BASE = `http://127.0.0.1:${MOCK_PORT}/BBS/`;
}

const result = {
  meta: {
    cmd: 'CMD-20261225-059 RC-01 회귀 records-summary QA (RC-02 UI · P4 문구 갱신)',
    at: new Date().toISOString(),
    base: 'db61d1f + RC-03 (36edbc9) + RC-01 candidate — Beta 6.5.0 version unchanged',
    dist: { file: indexFile, bytes: distIndexBytes },
    browser: 'chromium headless (playwright) · real rAF · env-less dist served at /BBS/',
    injection: 'endless defeat: QA fiber __qaForceDefeat (forced, not natural play)',
    db: '운영 /rest/v1/** aborted · mock server /rest/v1/** fulfilled 503 at mock.supabase.test (모의 응답 · 운영 DB 아님)',
  },
  viewports: {
    'mobile-320x568': { width: 320, height: 568, fontSize: null },
    'mobile-390x844': { width: 390, height: 844, fontSize: null },
    'tablet-768x1024': { width: 768, height: 1024, fontSize: null },
    'desktop-1280x800': { width: 1280, height: 800, fontSize: null },
    'largefont-390x844': { width: 390, height: 844, fontSize: 20 },
    'largefont-1280x800': { width: 1280, height: 800, fontSize: 20 },
  },
  matrix: {},
  layout: {},
  boundary: {},
  checks: [],
  dbRequests: 0,
  mockRequests: 0,
  mockHosts: [],
  pageErrors: [],
  consoleErrors: [],
  expectedEnvLessConsoleErrors: [],
  expectedMockConsoleErrors: [],
};
function check(name, ok, detail) {
  result.checks.push({ name, ok: Boolean(ok), ...(detail !== undefined ? { detail } : {}) });
  if (!ok) console.log('FAIL', name, JSON.stringify(detail)?.slice(0, 500));
}

const seedScript = ({ seed }) => {
  if (seed.best) localStorage.setItem('clocktower.records.best.v1', JSON.stringify(seed.best));
  if (seed.rawBest) localStorage.setItem('clocktower.records.best.v1', seed.rawBest);
  if (seed.rawBestBackup) localStorage.setItem('clocktower.records.best.v1.backup', seed.rawBestBackup);
  if (seed.ach) localStorage.setItem('clocktower.achievements.v1', JSON.stringify(seed.ach));
  if (seed.rawAch) localStorage.setItem('clocktower.achievements.v1', seed.rawAch);
};
const lockScript = ({ mode }) => {
  if (!mode) return;
  const def = (value) => { try { Object.defineProperty(navigator, 'locks', { configurable: true, get: () => value }); } catch { /* noop */ } };
  if (mode === 'unsupported') { def(undefined); return; }
  if (mode === 'rejected') { def({ request() { return Promise.reject(new Error('lock request rejected (QA)')); } }); return; }
};
const quotaScript = ({ guardKeys }) => {
  const origSet = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) {
    if (guardKeys.includes(String(k))) throw new DOMException('QuotaExceededError (QA)', 'QuotaExceededError');
    return origSet.call(this, k, v);
  };
};
const counterScript = () => {
  window.__qaCounters = { lockRequests: 0, setItemKeys: [], lockNames: [] };
  try {
    const lm = navigator.locks;
    if (lm && typeof lm.request === 'function') {
      const orig = lm.request.bind(lm);
      Object.defineProperty(navigator, 'locks', {
        configurable: true,
        get: () => ({ request: (name, options, cb) => { window.__qaCounters.lockRequests += 1; window.__qaCounters.lockNames.push(String(name)); return orig(name, options, cb); } }),
      });
    }
  } catch { /* noop */ }
  const origSet = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) { if (!window.__qaCounters.paused) window.__qaCounters.setItemKeys.push(String(k)); return origSet.call(this, k, v); };
};
const blockStorageScript = () => { Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new Error('localStorage blocked (QA)'); } }); };

const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
async function newContext({ viewportKey = 'mobile-390x844', seed = null, lock = null, quota = null, counts = false, qa = false, blockStorage = false, mock = false } = {}) {
  const vp = result.viewports[viewportKey];
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, hasTouch: vp.width <= 390, isMobile: vp.width <= 390 });
  if (qa) await ctx.addInitScript(({ seedData, achData }) => { window.__SEED_BEST = seedData; window.__SEED_ACH__ = achData; }, { seedData: seed?.best ?? bestFile([]), achData: seed?.ach ?? achFile([]) });
  if (qa) await ctx.addInitScript(qaInitScript);
  if (seed) await ctx.addInitScript(seedScript, { seed });
  if (lock) await ctx.addInitScript(lockScript, { mode: lock });
  if (quota) await ctx.addInitScript(quotaScript, { guardKeys: quota });
  if (counts) await ctx.addInitScript(counterScript);
  if (blockStorage) await ctx.addInitScript(blockStorageScript);
  if (vp.fontSize) await ctx.addInitScript((px) => { document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = `${px}px`; }); }, vp.fontSize);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => result.pageErrors.push(String(e).slice(0, 300)));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const t = m.text();
    if (/^\[Void DB\] 승리 기록 저장 실패: ServerRecordsUnavailableError: Supabase environment variables are not configured\./.test(t)) {
      result.expectedEnvLessConsoleErrors.push(t.slice(0, 200));
      return;
    }
    if (mock && /Failed to load resource: the server responded with a status of 503/.test(t)) {
      result.expectedMockConsoleErrors.push(t.slice(0, 200));
      return;
    }
    result.consoleErrors.push(t.slice(0, 300));
  });
  await page.route('**/rest/v1/**', (route) => {
    const url = route.request().url();
    if (mock && url.startsWith('https://mock.supabase.test/')) {
      result.mockRequests += 1;
      if (!result.mockHosts.includes('mock.supabase.test')) result.mockHosts.push('mock.supabase.test');
      return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ code: '503', details: null, hint: null, message: 'mock outage (QA)' }) });
    }
    result.dbRequests += 1;
    return route.abort();
  });
  return { ctx, page };
}
async function gotoTitle(page, url = BASE) {
  await page.goto(url, { waitUntil: 'load' });
  await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 20000 });
  await page.waitForTimeout(320);
}
async function snapshot(page) {
  return page.evaluate(({ names, ids }) => {
    const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
    const h2s = [...document.querySelectorAll('h2')];
    const recordH2 = h2s.find((x) => norm(x.innerText).includes('나의 전투 기록')) ?? null;
    const section = recordH2?.parentElement ?? null;
    const cards = [...(section?.querySelectorAll(':scope > ul > li') ?? [])].map((li) => {
      const h3 = li.querySelector('h3');
      const ps = [...li.querySelectorAll('p')].map((p) => norm(p.innerText));
      return { boss: norm(h3?.innerText ?? ''), lines: ps, text: norm(li.innerText) };
    });
    const hiddenH2 = h2s.find((x) => norm(x.innerText).includes('히든 업적')) ?? null;
    const body = norm(document.body.innerText).slice(0, 4000);
    const html = document.documentElement.outerHTML;
    const attrValues = [];
    for (const el of document.querySelectorAll('*')) {
      for (const a of el.attributes) attrValues.push(a.value);
    }
    const attrText = attrValues.join(' ');
    const cardClip = [...(section?.querySelectorAll(':scope > ul > li') ?? [])].map((li) => ({
      boss: norm(li.querySelector('h3')?.innerText ?? ''),
      liClip: li.scrollWidth > li.clientWidth + 1,
      pClip: [...li.querySelectorAll('p')].filter((p) => p.scrollWidth > p.clientWidth + 1).map((p) => norm(p.innerText).slice(0, 60)),
    }));
    const fontOf = (el) => (el ? getComputedStyle(el).fontSize : null);
    const noteP = section ? [...section.querySelectorAll(':scope > p')].find((p) => norm(p.innerText).includes('생존 시간은')) : null;
    const achLine = section ? [...section.querySelectorAll(':scope > ul > li p')].find((p) => norm(p.innerText).startsWith('획득 업적')) : null;
    const recentH2 = h2s.find((x) => norm(x.innerText).includes('최근 전투 기록')) ?? null;
    const recentText = recentH2 ? norm(recentH2.parentElement.innerText).slice(0, 800) : '';
    return {
      heading: recordH2 ? norm(recordH2.innerText) : null,
      cards,
      order: cards.map((c) => c.boss),
      cardCount: cards.length,
      hiddenHeading: hiddenH2 ? norm(hiddenH2.innerText) : null,
      hiddenPresent: Boolean(hiddenH2),
      sectionText: section ? norm(section.innerText).slice(0, 2400) : '',
      sectionTopDoc: recordH2 ? Math.round(recordH2.getBoundingClientRect().top + window.scrollY) : null,
      docHeight: document.documentElement.scrollHeight,
      horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth + 1,
      cardClip,
      recentText,
      bodyText: body,
      emptyCount: (section?.innerText.match(/아직 무한모드 기록이 없습니다\./g) ?? []).length,
      readonlyEmptyCount: (section?.innerText.match(/이 버전에서 확인 가능한 기록이 없습니다\./g) ?? []).length,
      unreadableCount: (section?.innerText.match(/기록을 확인할 수 없습니다\./g) ?? []).length,
      oldEmptyCount: (section?.innerText.match(/무한모드 기록 없음/g) ?? []).length,
      achLineCount: (section?.innerText.match(/획득 업적/g) ?? []).length,
      nameLeak: names.filter((n) => html.includes(n)),
      idLeak: ids.filter((id) => html.includes(id)),
      attrNameLeak: names.filter((n) => attrText.includes(n)),
      attrIdLeak: ids.filter((id) => attrText.includes(id)),
      successClaim: /저장 완료|저장되었습니다/.test(body),
      noteFont: fontOf(noteP),
      achLineFont: fontOf(achLine),
      cardFont: fontOf(section?.querySelector(':scope > ul > li p')),
      bossFont: fontOf(section?.querySelector(':scope > ul > li h3')),
      rootFont: getComputedStyle(document.documentElement).fontSize,
    };
  }, { names: ACH_NAMES, ids: ACH_IDS });
}
async function snapshotOverlay(page) {
  return page.evaluate(() => {
    const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
    const overlay = [...document.querySelectorAll('div')].find((d) => d.className && typeof d.className === 'string' && d.className.includes('absolute inset-0 z-10') && /승리!|패배\.\.\./.test(d.innerText));
    if (!overlay) return null;
    const text = norm(overlay.innerText);
    return { text, hasPendingLabel: text.includes('저장 대기 중'), hasMemoryLabel: text.includes('이 탭에만 보관 중'), successClaim: /저장 완료|저장되었습니다/.test(text) };
  });
}
async function clickResultButton(page, label) {
  const overlay = page.locator('div.absolute.inset-0.z-10').filter({ hasText: /승리!|패배\.\.\./ }).last();
  await overlay.getByRole('button', { name: label, exact: true }).click();
}
const BOSS_NAMES = { chrono: '크로노', gearknight: '기어 나이트', void: '보이드', mirror: '미러' };
async function enterBattle(page, boss, difficultyLabel) {
  if (boss !== 'chrono') {
    await page.getByRole('button', { name: /보스 변경/ }).click();
    await page.getByRole('heading', { name: '보스 선택' }).waitFor({ timeout: 5000 });
    await page.waitForTimeout(120);
    await page.locator('button', { hasText: BOSS_NAMES[boss] }).first().click();
    await page.waitForTimeout(150);
  }
  if (difficultyLabel) {
    const diff = page.locator('button', { hasText: difficultyLabel }).filter({ has: page.locator('span') }).first();
    await diff.click();
    await page.waitForTimeout(80);
  }
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: /전투 시작|연습 시작/ }).waitFor({ timeout: 12000 });
  await page.waitForTimeout(80);
  await page.getByRole('button', { name: /전투 시작/ }).click();
  const t0 = Date.now();
  while (Date.now() - t0 < 8000) {
    const st = await readState(page);
    if (st && (st.overlay === 'bossTurn' || st.overlay === 'playerTurn' || st.overlay === 'transition')) break;
    await page.waitForTimeout(50);
  }
}
async function waitDefeat(page, maxMs = 20000) {
  const t0 = Date.now();
  while (Date.now() - t0 < maxMs) {
    const st = await readState(page);
    if (st && st.overlay === 'defeat') return true;
    await page.evaluate(() => window.__qaForceDefeat?.());
    await page.waitForTimeout(200);
  }
  return false;
}
async function runEndlessDefeat(page, boss, { shot = null, survivalWaitMs = 1300 } = {}) {
  await enterBattle(page, boss, '무한');
  await page.waitForTimeout(survivalWaitMs);
  await page.evaluate(() => window.__qaForceDefeat?.());
  const defeated = await waitDefeat(page, 9000);
  await page.waitForTimeout(450);
  const overlay = await snapshotOverlay(page);
  if (shot) await page.screenshot({ path: join(SHOT_DIR, shot) }).catch(() => {});
  return { defeated, overlay };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, timeoutMs = 4000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) { if (await fn()) return true; await sleep(80); }
  return fn();
}
async function otherTabWrite(page, { best = null, ach = null, keyOnly = null }) {
  await page.evaluate(({ best, ach, keyOnly }) => {
    if (window.__qaCounters) window.__qaCounters.paused = true;
    if (best) {
      if (typeof best === 'string') localStorage.setItem('clocktower.records.best.v1', best);
      else localStorage.setItem('clocktower.records.best.v1', JSON.stringify(best));
    }
    if (ach) localStorage.setItem('clocktower.achievements.v1', JSON.stringify(ach));
    if (window.__qaCounters) window.__qaCounters.paused = false;
    if (keyOnly === 'best' || best) window.dispatchEvent(new StorageEvent('storage', { key: 'clocktower.records.best.v1' }));
    if (ach) window.dispatchEvent(new StorageEvent('storage', { key: 'clocktower.achievements.v1' }));
  }, { best, ach, keyOnly });
}

// ═══ 1. 데이터 매트릭스 — 390×844 ═════════════════════════════════════════════
{
  const S = result.matrix;
  // M1 신규 사용자 — 정상 기록 없음
  {
    const { ctx, page } = await newContext({});
    await gotoTitle(page);
    S.fresh = await snapshot(page);
    await page.screenshot({ path: join(SHOT_DIR, 'summary-fresh-390x844.png'), fullPage: true }).catch(() => {});
    await ctx.close();
  }
  // M2 일부 보스 기록 보유 — 보유분만 표시
  {
    const seed = { best: bestFile([FULL_RECORDS[0], FULL_RECORDS[1]]), ach: null };
    const { ctx, page } = await newContext({ seed });
    await gotoTitle(page);
    S.partial = await snapshot(page);
    await page.screenshot({ path: join(SHOT_DIR, 'summary-partial-390x844.png'), fullPage: true }).catch(() => {});
    await ctx.close();
  }
  // M3 전체 보스 기록 보유 + 업적 전체
  {
    const seed = { best: bestFile(FULL_RECORDS), ach: achFile(ACH_ALL) };
    const { ctx, page } = await newContext({ seed });
    await gotoTitle(page);
    S.full = await snapshot(page);
    await page.screenshot({ path: join(SHOT_DIR, 'summary-full-390x844.png'), fullPage: true }).catch(() => {});
    await ctx.close();
  }
  // M4 크로노 구·신 기준 혼재
  {
    const seed = {
      best: bestFile([
        entry('chrono', 'endless', 'impossible', { ms: 155000, cycle: 3, stage: 4, reachVersion: 1 }),
        entry('gearknight', 'endless', 'impossible', { ms: 201000, cycle: 6, stage: 4 }),
      ]),
      ach: null,
    };
    const { ctx, page } = await newContext({ seed });
    await gotoTitle(page);
    S.mixedV1V2 = await snapshot(page);
    await ctx.close();
    const seed2 = { best: bestFile([entry('chrono', 'endless', 'impossible', { ms: 41000, cycle: 1, stage: 2, reachVersion: 1 })]), ach: null };
    const c2 = await newContext({ seed: seed2 });
    await gotoTitle(c2.page);
    S.chronoV1Cycle1 = await snapshot(c2.page);
    await c2.ctx.close();
  }
  // M5 히든 업적 0종 — 미획득 정보 비노출 (fresh 재사용)
  // M6 일부 업적 획득 — 획득분만
  {
    const seed = { best: bestFile([FULL_RECORDS[0], FULL_RECORDS[1]]), ach: achFile([ACH_GEAR]) };
    const { ctx, page } = await newContext({ seed });
    await gotoTitle(page);
    S.partialAch = await snapshot(page);
    await page.screenshot({ path: join(SHOT_DIR, 'summary-partial-ach-390x844.png'), fullPage: true }).catch(() => {});
    await ctx.close();
  }
  // M8 저장 대기 — 무한 패배 후 타이틀 복귀 (락 거부)
  {
    const seed = { best: bestFile([entry('chrono', 'endless', 'impossible', { ms: 1000 })]), ach: null };
    const { ctx, page } = await newContext({ seed, lock: 'rejected', qa: true });
    await gotoTitle(page);
    await runEndlessDefeat(page, 'chrono');
    await clickResultButton(page, '타이틀로');
    await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 8000 });
    await page.waitForTimeout(350);
    S.pending = await snapshot(page);
    await page.screenshot({ path: join(SHOT_DIR, 'summary-pending-390x844.png'), fullPage: true }).catch(() => {});
    await ctx.close();
  }
  // M9 메모리 보관 — 미지원+용량초과 (메모리 내 유효 기록 비숨김 포함)
  {
    const seed = { best: bestFile([entry('chrono', 'endless', 'impossible', { ms: 1000 })]), ach: null };
    const { ctx, page } = await newContext({ seed, lock: 'unsupported', quota: [BEST_KEY], qa: true });
    await gotoTitle(page);
    await runEndlessDefeat(page, 'chrono');
    await clickResultButton(page, '타이틀로');
    await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 8000 });
    await page.waitForTimeout(350);
    S.memory = await snapshot(page);
    await page.screenshot({ path: join(SHOT_DIR, 'summary-memory-390x844.png'), fullPage: true }).catch(() => {});
    await ctx.close();
  }
  // M10 손상 원문 — 기록 없음으로 오표기 금지
  {
    const { ctx, page } = await newContext({ seed: { rawBest: '{broken json', ach: null }, counts: true });
    await gotoTitle(page);
    await page.waitForTimeout(1500);
    S.corrupt = await snapshot(page);
    const counters = await page.evaluate(() => window.__qaCounters);
    const ls = await page.evaluate(() => ({ backup: localStorage.getItem('clocktower.records.best.v1.backup'), raw: localStorage.getItem('clocktower.records.best.v1') }));
    S.corruptExtra = { counters, ls };
    await page.screenshot({ path: join(SHOT_DIR, 'summary-corrupt-390x844.png'), fullPage: true }).catch(() => {});
    await ctx.close();
  }
  // M11 상위 스키마 — 읽기 전용 계약 유지
  {
    const seed = { best: bestFile([entry('chrono', 'endless', 'impossible', { ms: 184000, cycle: 5, stage: 3 })], { schemaVersion: 2 }), ach: null };
    const { ctx, page } = await newContext({ seed });
    await gotoTitle(page);
    S.readOnly = await snapshot(page);
    const stored = await page.evaluate(() => localStorage.getItem('clocktower.records.best.v1'));
    S.readOnlyStored = { schemaVersion: JSON.parse(stored).schemaVersion, ms: JSON.parse(stored).records[0].survivalMs };
    await page.screenshot({ path: join(SHOT_DIR, 'summary-readonly-390x844.png'), fullPage: true }).catch(() => {});
    await ctx.close();
  }
  // M11b 상위 스키마 빈 기록(검토 항목) — 문구 관찰
  {
    const seed = { best: bestFile([], { schemaVersion: 2 }), ach: null };
    const { ctx, page } = await newContext({ seed });
    await gotoTitle(page);
    S.readOnlyEmpty = await snapshot(page);
    await page.screenshot({ path: join(SHOT_DIR, 'summary-readonly-empty-390x844.png'), fullPage: true }).catch(() => {});
    await ctx.close();
  }
  // M12 다른 탭 갱신 — 기존 구독으로 최신 표시(기록·업적)
  {
    const seed = { best: bestFile([entry('chrono', 'endless', 'impossible', { ms: 184000, cycle: 5, stage: 3 })]), ach: null };
    const { ctx, page } = await newContext({ seed, counts: true });
    await gotoTitle(page);
    const before = await snapshot(page);
    await otherTabWrite(page, {
      best: bestFile([entry('chrono', 'endless', 'impossible', { ms: 201000, cycle: 6, stage: 4 })]),
      ach: { schemaVersion: 1, updatedAt: T0, unlocks: [ACH_GEAR] },
    });
    const updated = await waitFor(async () => (await snapshot(page)).cards[0]?.text.includes('3:21'), 3000);
    await page.waitForTimeout(250);
    const after = await snapshot(page);
    const counters = await page.evaluate(() => window.__qaCounters);
    S.otherTab = { before, updated, after, counters };
    await page.screenshot({ path: join(SHOT_DIR, 'summary-othertab-390x844.png'), fullPage: true }).catch(() => {});
    await ctx.close();
  }
  // M13 서버 조회 실패(env-less) — 사용자용 안내 표시
  {
    const { ctx, page } = await newContext({});
    await gotoTitle(page);
    S.envless = await snapshot(page);
    await ctx.close();
  }

  // ── M1~M13 단언 ──
  const f = S.fresh;
  check('M1 신규: 통합 섹션 제목 · 카드 4개 · 보스 순서 통일(크로노→기어→보이드→미러)', f.heading === '나의 전투 기록 · 무한모드' && f.cardCount === 4 && JSON.stringify(f.order) === JSON.stringify(BOSS_ORDER), { heading: f.heading, order: f.order });
  check('M1 신규: 4카드 모두 "아직 무한모드 기록이 없습니다." · 업적 줄 0 · "무한모드 기록 없음" 0', f.emptyCount === 4 && f.unreadableCount === 0 && f.achLineCount === 0 && f.oldEmptyCount === 0, { e: f.emptyCount, a: f.achLineCount });
  check('M1 신규: 업적 정보 DOM·접근성 속성 비노출(이름 0 · ID 0)', f.nameLeak.length === 0 && f.idLeak.length === 0 && f.attrNameLeak.length === 0 && f.attrIdLeak.length === 0 && f.hiddenHeading === null, { nl: f.nameLeak, il: f.idLeak });
  check('M1 신규: 저장 완료 문구 0', f.successClaim === false);

  const p = S.partial;
  check('M2 일부: 보유분(크로노 3:04·5사이클 3단계 / 기어 3:21·6사이클 4단계)만 값 표시 · 나머지 2카드는 빈 기록 문구',
    p.cards[0]?.text === '크로노 3:04 · 5사이클 3단계' && p.cards[1]?.text === '기어 나이트 3:21 · 6사이클 4단계' && p.cards[2]?.lines.includes(EMPTY) && p.cards[3]?.lines.includes(EMPTY) && p.emptyCount === 2, { c: p.cards.map((c) => c.text) });
  check('M2 일부: 빈 카드도 순서 유지 · 업적 줄 0 · 이름 비노출', JSON.stringify(p.order) === JSON.stringify(BOSS_ORDER) && p.achLineCount === 0 && p.nameLeak.length === 0);

  const full = S.full;
  check('M3 전체: 4보스 기록·도달 정확(크로노 3:04 · 5사이클 3단계 / 기어 3:21 · 6사이클 4단계 / 보이드 5:36 · 11사이클 4단계 / 미러 5:00 · 7사이클 2단계)',
    full.cards[0]?.text.startsWith('크로노 3:04 · 5사이클 3단계') && full.cards[1]?.text.startsWith('기어 나이트 3:21 · 6사이클 4단계') && full.cards[2]?.text.startsWith('보이드 5:36 · 11사이클 4단계') && full.cards[3]?.text.startsWith('미러 5:00 · 7사이클 2단계')
    && full.emptyCount === 0 && full.unreadableCount === 0, { c: full.cards.map((c) => c.text) });
  check('M7 전체 업적: 실제 보유분 4종 모두 카드에 보스별 표시(누락 0) — 크로노 2종·기어 1종·보이드 1종·미러 없음',
    full.cards[0]?.lines.includes('획득 업적 · 시간의 틈새 · 영원의 지배자') && full.cards[1]?.lines.includes('획득 업적 · 완벽한 톱니바퀴')
    && full.cards[2]?.lines.includes('획득 업적 · 사건의 지평선') && !full.cards[3]?.text.includes('획득 업적') && full.achLineCount === 3, { c: full.cards.map((c) => c.lines) });
  check('M7 전체 업적: 기존 획득 총계 "히든 업적 4/4" 보존 · 이름 4종 노출(획득분) · 업적 ID·접근성 속성 노출 0', full.hiddenHeading === '히든 업적 4/4' && full.nameLeak.length === 4 && full.idLeak.length === 0 && full.attrNameLeak.length === 0 && full.attrIdLeak.length === 0, { h: full.hiddenHeading, nl: full.nameLeak, il: full.idLeak });
  check('M7 전체 업적: 보스별 분모·잠긴 업적 수 표시 0', !/\d+종|\/\d+\s*(개|종)?\s*(남|잠김|미획득)/.test(full.sectionText) && !full.sectionText.includes('잠김'));

  const mx = S.mixedV1V2;
  check('M4 크로노 구·신 기준 혼재: 크로노 v1 "2:35 · 3사이클 4단계 · 구 기준" + 기어 v2 "3:21 · 6사이클 4단계" 각 기준 정확',
    mx.cards[0]?.text === '크로노 2:35 · 3사이클 4단계 · 구 기준' && mx.cards[1]?.text === '기어 나이트 3:21 · 6사이클 4단계', { c: mx.cards.map((c) => c.text) });
  check('M4 크로노 v1 cycle 1: "41초 · 1사이클 2단계" (구 기준 문구 없음)', S.chronoV1Cycle1.cards[0]?.text === '크로노 41초 · 1사이클 2단계', { c: S.chronoV1Cycle1.cards[0]?.text });

  const pa = S.partialAch;
  check('M6 일부 업적(1종): 획득한 기어 나이트 카드에만 "획득 업적 · 완벽한 톱니바퀴" · 다른 카드 업적 줄 0',
    pa.cards[1]?.lines.includes('획득 업적 · 완벽한 톱니바퀴') && pa.achLineCount === 1 && !pa.cards[0]?.text.includes('획득 업적') && !pa.cards[2]?.text.includes('획득 업적') && !pa.cards[3]?.text.includes('획득 업적'), { c: pa.cards.map((c) => c.text) });
  check('M6 일부 업적(1종): 총계 1/4 · 이름은 획득 1종만 노출(나머지 3종 이름·ID 0)', pa.hiddenHeading === '히든 업적 1/4' && pa.nameLeak.length === 1 && pa.nameLeak[0] === '완벽한 톱니바퀴' && pa.idLeak.length === 0 && pa.attrNameLeak.length === 0 && pa.attrIdLeak.length === 0, { h: pa.hiddenHeading, nl: pa.nameLeak, il: pa.idLeak });

  const pend = S.pending;
  check('M8 저장 대기: 통합 카드에 낙관 값 표시 + "저장 대기 중" 안내 유지 · 빈 기록 오표기 0',
    pend.sectionText.includes('저장 대기 중') && pend.emptyCount === 3 && pend.unreadableCount === 0 && pend.cards[0]?.text.startsWith('크로노 ') && !pend.cards[0]?.text.includes('아직'), { t: pend.sectionText.slice(0, 240) });
  check('M8 저장 대기: "저장 완료" 문구 0', pend.successClaim === false);

  const mem = S.memory;
  check('M9 메모리 보관: 통합 카드에 메모리 내 유효 기록 표시(비숨김) + "이 탭에만 보관 중" 안내 유지 · "기록을 확인할 수 없습니다." 0',
    mem.sectionText.includes('이 탭에만 보관 중') && mem.cards[0]?.text.startsWith('크로노 ') && !mem.cards[0]?.text.includes('아직') && mem.unreadableCount === 0 && mem.emptyCount === 3, { c: mem.cards[0]?.text, t: mem.sectionText.slice(0, 240) });

  const cor = S.corrupt;
  check('M10 손상 원문: 4카드 "기록을 확인할 수 없습니다." · 정상 빈 문구 0 · "무한모드 기록 없음" 0 · 손상 안내 유지',
    cor.unreadableCount === 4 && cor.emptyCount === 0 && cor.oldEmptyCount === 0 && /기록을 읽지 못했습니다\. 원본은 백업에 보관했습니다\./.test(cor.sectionText), { u: cor.unreadableCount, e: cor.emptyCount });
  check('M10 손상 원문: 백업 보호 경로 유지(락 1회·원문 보존·raw 불변)', S.corruptExtra.ls.backup === '{broken json' && S.corruptExtra.ls.raw === '{broken json' && S.corruptExtra.counters.lockRequests === 1, S.corruptExtra);

  const ro = S.readOnly;
  check('M11 상위 스키마: 값(3:04 · 5사이클 3단계) 유지 + 읽기 전용 안내 · 다른 3카드 "이 버전에서 확인 가능한 기록이 없습니다."(P4) · 정상 빈 문구 0 · 읽기 불가 0 · 저장 라벨 없음',
    ro.cards[0]?.text === '크로노 3:04 · 5사이클 3단계' && ro.sectionText.includes(READONLY_NOTICE) && ro.readonlyEmptyCount === 3 && ro.emptyCount === 0 && ro.unreadableCount === 0
    && !ro.sectionText.includes('저장 대기 중') && !ro.sectionText.includes('이 탭에만 보관 중'), { t: ro.sectionText.slice(0, 260), re: ro.readonlyEmptyCount, e: ro.emptyCount });
  check('M11 상위 스키마: 원본 불변(schema 2·184000 미수정)', S.readOnlyStored.schemaVersion === 2 && S.readOnlyStored.ms === 184000);

  const roe = S.readOnlyEmpty;
  result.boundary.readOnlyEmpty = { note: 'CMD-20261225-059 P4 확정 문구: 읽기 전용(상위 스키마) 상태에서 확인 가능한 값이 없으면 "이 버전에서 확인 가능한 기록이 없습니다."', cards: roe.cards.map((c) => c.text), notice: roe.sectionText.includes(READONLY_NOTICE) };
  check('M11b 상위 스키마 빈 기록(P4): 읽기 전용 안내 유지 · 카드 4개 "이 버전에서 확인 가능한 기록이 없습니다." · 정상 빈 문구 0',
    roe.sectionText.includes(READONLY_NOTICE) && roe.readonlyEmptyCount === 4 && roe.emptyCount === 0 && roe.unreadableCount === 0 && roe.hiddenHeading === null, { re: roe.readonlyEmptyCount, e: roe.emptyCount });

  const ot = S.otherTab;
  check('M12 다른 탭 갱신: 기록 변경(3:04→3:21) 반영 + 업적 획득(완벽한 톱니바퀴) 카드 반영 — 리로드 없이 기존 구독으로 최신 표시',
    ot.updated === true && ot.after.cards[0]?.text === '크로노 3:21 · 6사이클 4단계' && ot.after.cards[1]?.lines.includes('획득 업적 · 완벽한 톱니바퀴') && ot.after.hiddenHeading === '히든 업적 1/4', { c: ot.after.cards.map((c) => c.text), h: ot.after.hiddenHeading });
  check('M12 다른 탭 갱신: 조회 경로 락 0·기록/업적 저장 키 쓰기 0(probe 외)', ot.counters.lockRequests === 0 && ot.counters.setItemKeys.filter((k) => STORE_KEYS.includes(k)).length === 0, ot.counters);

  check('M13 서버 조회 실패(env-less): 사용자용 안내 표시 · 내부 env 문자열/오류 상세 0', S.envless.recentText.includes(ENV_LESS_SERVER) && !S.envless.bodyText.includes('오류 상세') && !S.envless.bodyText.includes('Supabase environment variables'), S.envless.recentText.slice(0, 200));
}

// ═══ 2. CMD-057 보완 경계 ══════════════════════════════════════════════════════
{
  const B = result.boundary;
  // B1 readStatus 오류 복구 후 정상화
  {
    const { ctx, page } = await newContext({ seed: { rawBest: '{broken json', ach: null } });
    await gotoTitle(page);
    const before = await snapshot(page);
    await otherTabWrite(page, { best: bestFile([entry('chrono', 'endless', 'impossible', { ms: 184000, cycle: 5, stage: 3 })]), keyOnly: 'best' });
    const recovered = await waitFor(async () => {
      const s = await snapshot(page);
      return s.cards[0]?.text.startsWith('크로노 3:04');
    }, 3000);
    await page.waitForTimeout(250);
    const after = await snapshot(page);
    const ls = await page.evaluate(() => ({ backup: localStorage.getItem('clocktower.records.best.v1.backup') }));
    B.readStatusRecovery = { before: { unreadable: before.unreadableCount }, recovered, after: { cards: after.cards.map((c) => c.text), unreadable: after.unreadableCount, empty: after.emptyCount, noticeCleared: !after.sectionText.includes('기록을 읽지 못했습니다') }, backupPreserved: ls.backup === '{broken json' };
    await page.screenshot({ path: join(SHOT_DIR, 'boundary-readstatus-recovery-390x844.png'), fullPage: true }).catch(() => {});
    check('B1 readStatus 복구: 손상(읽기 불가 ×4) → 다른 탭 정상 파일 + storage 이벤트 후 값 표시·읽기 불가 0·손상 안내 해소·원문 백업 보존',
      before.unreadableCount === 4 && recovered === true && after.unreadableCount === 0 && after.emptyCount === 3 && after.cards[0]?.text === '크로노 3:04 · 5사이클 3단계' && !after.sectionText.includes('기록을 읽지 못했습니다') && ls.backup === '{broken json', B.readStatusRecovery);
    await ctx.close();
  }
  // B2 정상 → 읽기 전용 상태 전이
  {
    const { ctx, page } = await newContext({ seed: { best: bestFile([entry('chrono', 'endless', 'impossible', { ms: 184000, cycle: 5, stage: 3 })]), ach: null } });
    await gotoTitle(page);
    const before = await snapshot(page);
    await otherTabWrite(page, { best: bestFile([entry('chrono', 'endless', 'impossible', { ms: 184000, cycle: 5, stage: 3 })], { schemaVersion: 2 }), keyOnly: 'best' });
    const switched = await waitFor(async () => (await snapshot(page)).sectionText.includes('더 새로운 버전에서 저장된 기록입니다'), 3000);
    await page.waitForTimeout(250);
    const after = await snapshot(page);
    const stored = await page.evaluate(() => localStorage.getItem('clocktower.records.best.v1'));
    B.normalToReadOnly = { before: { cards: before.cards.map((c) => c.text), notice: before.sectionText.includes(READONLY_NOTICE) }, switched, after: { text: after.sectionText.slice(0, 400), cards: after.cards.map((c) => c.text) }, schemaAfter: JSON.parse(stored).schemaVersion };
    await page.screenshot({ path: join(SHOT_DIR, 'boundary-normal-to-readonly-390x844.png'), fullPage: true }).catch(() => {});
    check('B2 정상→읽기 전용 전이: 값 유지 · 읽기 전용 안내 등장 · 저장 라벨 없음 · 원본 schema 2 유지',
      before.sectionText.includes(READONLY_NOTICE) === false && switched === true && after.cards[0]?.text === '크로노 3:04 · 5사이클 3단계' && after.sectionText.includes(READONLY_NOTICE)
      && !after.sectionText.includes('저장 대기 중') && !after.sectionText.includes('이 탭에만 보관 중') && JSON.parse(stored).schemaVersion === 2, B.normalToReadOnly);
    await ctx.close();
  }
  // B3 로컬 저장소 접근 불가 + 서버 미설정(env-less) 동시
  {
    const { ctx, page } = await newContext({ blockStorage: true });
    await gotoTitle(page);
    const s = await snapshot(page);
    B.storageBlockedEnvLess = { recentText: s.recentText, cards: s.cards.map((c) => c.text), sectionText: s.sectionText.slice(0, 400), bodyText: s.bodyText.slice(-500) };
    await page.screenshot({ path: join(SHOT_DIR, 'boundary-storage-blocked-envless-390x844.png'), fullPage: true }).catch(() => {});
    check('B3 저장소 불가+서버 미설정: 서버 안내는 "이 배포 환경에서는 서버 전투 기록을 이용할 수 없습니다." 만(로컬 확인 가능 문장 0)',
      s.recentText.includes(ENV_LESS_LOCAL_BLOCKED) && !s.recentText.includes('이 기기의 기록은 계속 확인할 수 있습니다.'), s.recentText.slice(0, 200));
    check('B3 저장소 불가+서버 미설정: 로컬 기록 오류 안내 각각 정확 — 카드 "기록을 확인할 수 없습니다." ×4 · "이 탭에만 보관 중" · 업적 보관 안내',
      s.unreadableCount === 4 && s.emptyCount === 0 && s.sectionText.includes('이 탭에만 보관 중') && s.bodyText.includes('업적을 이 탭에만 보관 중'), { u: s.unreadableCount, e: s.emptyCount });
    await ctx.close();
  }
  // B4 일시 서버 실패 문구 모의 브라우저 재현 (mock-dist · 운영 DB 접근 0)
  if (MOCK_BASE) {
    const { ctx, page } = await newContext({ mock: true, seed: { best: bestFile([entry('chrono', 'endless', 'impossible', { ms: 184000, cycle: 5, stage: 3 })]), ach: null } });
    await page.goto(MOCK_BASE, { waitUntil: 'load' });
    await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 20000 });
    const shown = await waitFor(async () => (await snapshot(page)).recentText.includes('서버 전투 기록을 불러오지 못했습니다'), 4000);
    await page.waitForTimeout(200);
    const s = await snapshot(page);
    B.transientServerFailure = { shown, mockRequests: result.mockRequests, mockHosts: result.mockHosts, recentText: s.recentText, cards: s.cards.map((c) => c.text), dbRequests: result.dbRequests };
    await page.screenshot({ path: join(SHOT_DIR, 'boundary-transient-server-error-390x844.png'), fullPage: true }).catch(() => {});
    check('B4 일시 서버 실패(모의 503 응답): 사용자 문구 "서버 전투 기록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요." 표시 · 내부 오류/오류 상세 0',
      shown === true && s.recentText.includes(TRANSIENT_SERVER) && !s.bodyText.includes('오류 상세') && !s.bodyText.includes('Supabase') && !s.bodyText.includes('mock outage'), s.recentText.slice(0, 240));
    check('B4 일시 서버 실패: 모의 응답은 mock.supabase.test 로만(운영 DB 요청 0 · /rest/v1/** 운영 호스트 차단 유지 · 로컬 기록 카드 정상 유지)',
      result.mockRequests > 0 && result.mockHosts.every((h) => h === 'mock.supabase.test') && result.dbRequests === 0 && s.cards[0]?.text === '크로노 3:04 · 5사이클 3단계', { mock: result.mockRequests, hosts: result.mockHosts, db: result.dbRequests });
    await ctx.close();
  } else {
    check('B4 일시 서버 실패 모의 브라우저 재현 — mock-dist 없음', false, { mockDist: MOCK_DIST });
  }
  // B5 저장 JSON·백업 정책 불변
  {
    const { ctx, page } = await newContext({ seed: { best: bestFile([entry('chrono', 'endless', 'impossible', { ms: 184000, cycle: 5, stage: 3 })]), ach: null }, qa: true });
    await gotoTitle(page);
    await runEndlessDefeat(page, 'chrono');
    await clickResultButton(page, '타이틀로');
    await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 8000 });
    await page.waitForTimeout(350);
    const raw = await page.evaluate(() => JSON.parse(localStorage.getItem('clocktower.records.best.v1')));
    B.storedSchema = { topLevelKeys: Object.keys(raw).sort(), hasReadStatus: 'readStatus' in raw, hasReadOnly: 'readOnly' in raw, entryKeysReadStatus: Object.keys(raw.records[0] ?? {}).includes('readStatus'), backupAbsent: true };
    check('B5 저장 JSON 스키마 불변: 최상위 키 records,schemaVersion,updatedAt · readStatus/readOnly 미저장',
      B.storedSchema.topLevelKeys.join(',') === 'records,schemaVersion,updatedAt' && !B.storedSchema.hasReadStatus && !B.storedSchema.hasReadOnly && !B.storedSchema.entryKeysReadStatus, B.storedSchema);
    await ctx.close();
  }
}

// ═══ 3. 레이아웃·글꼴 — 6 화면 조건 × 대표 데이터 ═══════════════════════════════
{
  const seeds = {
    full: { best: bestFile(FULL_RECORDS), ach: achFile(ACH_ALL) },
    fresh: { best: null, ach: null },
    corrupt: { rawBest: '{broken json', ach: null },
  };
  for (const vpKey of Object.keys(result.viewports)) {
    result.layout[vpKey] = {};
    for (const [seedId, seed] of Object.entries(seeds)) {
      if (seedId === 'corrupt' && vpKey !== 'mobile-390x844') continue;
      const { ctx, page } = await newContext({ viewportKey: vpKey, seed });
      await gotoTitle(page);
      const s = await snapshot(page);
      const buttons = await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => !b.disabled).map((b) => { const r = b.getBoundingClientRect(); return { t: (b.innerText || b.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 20), h: Math.round(r.height), w: Math.round(r.width) }; }));
      result.layout[vpKey][seedId] = {
        horizontalOverflow: s.horizontalOverflow, docHeight: s.docHeight, sectionTopDoc: s.sectionTopDoc,
        cardClip: s.cardClip.filter((c) => c.liClip || c.pClip.length > 0),
        rootFont: s.rootFont, noteFont: s.noteFont, achLineFont: s.achLineFont, cardFont: s.cardFont, bossFont: s.bossFont,
        smallButtons: buttons.filter((b) => b.h > 0 && b.h < 43.5).map((b) => b.t),
        cards: s.cards.map((c) => c.text),
      };
      if (vpKey === 'mobile-390x844' || vpKey === 'largefont-390x844') {
        await page.screenshot({ path: join(SHOT_DIR, `summary-${seedId}-${vpKey}.png`), fullPage: true }).catch(() => {});
      }
      await ctx.close();
    }
  }
  for (const vpKey of Object.keys(result.viewports)) {
    const l = result.layout[vpKey];
    const entries = Object.values(l);
    check(`L ${vpKey}: 가로 넘침 0 · 카드 텍스트 가로 잘림 0 · 44px 미만 버튼 0`, entries.every((e) => e.horizontalOverflow === false && e.cardClip.length === 0 && e.smallButtons.length === 0), l);
  }
  check('L root 16px: 기록 안내 11px(0.6875rem) · 업적 줄 12px(0.75rem) 유지', result.layout['mobile-390x844'].full.noteFont === '11px' && result.layout['mobile-390x844'].full.achLineFont === '12px', { note: result.layout['mobile-390x844'].full.noteFont, ach: result.layout['mobile-390x844'].full.achLineFont });
  check('L 큰 글꼴 20px: 고정 11px 대신 확대 — 안내 13.75px · 업적 줄 15px · 카드 값 15px · 보스명 15px',
    result.layout['largefont-390x844'].full.noteFont === '13.75px' && result.layout['largefont-390x844'].full.achLineFont === '15px' && result.layout['largefont-390x844'].full.cardFont === '15px' && result.layout['largefont-390x844'].full.bossFont === '15px',
    { note: result.layout['largefont-390x844'].full.noteFont, ach: result.layout['largefont-390x844'].full.achLineFont, card: result.layout['largefont-390x844'].full.cardFont, boss: result.layout['largefont-390x844'].full.bossFont });
  check('L 데스크톱 큰 글꼴 20px: 안내 13.75px · 업적 줄 15px', result.layout['largefont-1280x800'].full.noteFont === '13.75px' && result.layout['largefont-1280x800'].full.achLineFont === '15px', result.layout['largefont-1280x800'].full);
}

// ═══ 4. 정상 조회 무결성 계측 ═══════════════════════════════════════════════════
{
  const seed = { best: bestFile(FULL_RECORDS), ach: achFile(ACH_ALL) };
  const { ctx, page } = await newContext({ seed, counts: true });
  await gotoTitle(page);
  await page.waitForTimeout(1200);
  const counters = await page.evaluate(() => window.__qaCounters);
  const recordStoreWrites = counters.setItemKeys.filter((k) => STORE_KEYS.includes(k));
  const probeWrites = counters.setItemKeys.filter((k) => k.startsWith('__clocktower_'));
  result.integrity = { titleWithFullRecords: { lockRequests: counters.lockRequests, recordStoreWrites: recordStoreWrites.length, probeWrites: probeWrites.length, lockNames: counters.lockNames } };
  check('I 타이틀 정상 조회(전체 기록+전체 업적): 락 0 · 기록/업적 저장 키 쓰기 0 · 카드 4개 표시', counters.lockRequests === 0 && recordStoreWrites.length === 0 && (await snapshot(page)).cardCount === 4, result.integrity.titleWithFullRecords);
  await ctx.close();
}

result.summary = {
  checks: result.checks.length,
  passed: result.checks.filter((c) => c.ok).length,
  failed: result.checks.filter((c) => !c.ok).map((c) => c.name),
  dbRequests: result.dbRequests,
  mockRequests: result.mockRequests,
  pageErrors: result.pageErrors.length,
  consoleErrors: result.consoleErrors.length,
  expectedEnvLessConsoleErrors: result.expectedEnvLessConsoleErrors.length,
  expectedMockConsoleErrors: result.expectedMockConsoleErrors.length,
  matrixCases: Object.keys(result.matrix).length,
  layoutViewports: Object.keys(result.layout).length,
};
writeFileSync(join(OUT_DIR, 'summary-regression.json'), JSON.stringify(result, null, 2));
await browser.close();
server.close();
if (mockServer) mockServer.close();
console.log(JSON.stringify(result.summary, null, 2));
if (result.checks.some((c) => !c.ok)) {
  console.log('FAILED CHECKS:');
  for (const c of result.checks.filter((x) => !x.ok)) console.log(' -', c.name, JSON.stringify(c.detail)?.slice(0, 400));
}
