/**
 * CMD-20261225-058 P3 — RC-03 저장 상태 계약 비회귀 브라우저 QA (CMD-057 54검증 재사용 · RC-01 통합 카드 UI 기준).
 *
 * 검증: 상태 11종(명확 지원·미지원·불명확·락 거부·타임아웃·용량 초과·손상 원문·기존 백업 보존·백업 실패·
 *       상위 스키마 읽기 전용·오류 복구 후 정상화) · 4보스 무한모드 패배 결과 · 기존 업적 획득 경로 승리 결과 ·
 *       타이틀 복귀·저장 상태 갱신 · 업적 0/일부/전체 · 연습·반격 전용 연습·플레이테스트 ·
 *       320×568·390×844·768×1024·큰 글꼴 20px · 저장 무결성 계측(probe 키와 기록/업적 저장 키 구분).
 *
 * 실행:
 *   PATH=/workspace/tools/node20/bin:$PATH PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/storageStatusUxCmd057Qa.mjs
 * 결과: docs/data/records-summary-ux-cmd058/{browser-qa.json,storage-state-matrix.json,shots/}
 * 주의: 패배 결과는 QA fiber 계측(__qaForceDefeat), 승리 결과는 트래커·반격을 QA fiber 로 주입한 강제 상태다(자연 플레이 아님).
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync, statSync, readdirSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { initScript as qaInitScript, readState } from './practiceUx2Cmd051Lib.mjs';

const PORT = Number(process.env.QA_PORT ?? 4873);
const OUT_DIR = join('docs', 'data', 'beta-651', 'release', 'storage-qa');
const SHOT_DIR = join(OUT_DIR, 'shots');
const DIST = join(process.cwd(), process.env.QA_DIST ?? 'dist');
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
const ACH_ALL = [
  achUnlock('gear.rotorPerfect', 'gearknight', 'impossible', { key: 'rotorInsideMs', value: 10500, threshold: 10000 }),
  achUnlock('void.eventHorizon', 'void', 'hard', { key: 'voidBandHoldMs', value: 7600, threshold: 7500 }),
  achUnlock('chrono.hp1RampageClear', 'chrono', 'impossible', { key: 'hpAtRampageEntry', value: 1, threshold: 1 }),
  achUnlock('chrono.cycle12.cleared', 'chrono', 'impossible', { key: 'cycle12SurvivalMs', value: 600000, threshold: 12 }),
];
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
    cmd: 'CMD-20261225-059 storage-regression (CMD-057 54 checks re-run on RC-02 UI · P4 읽기 전용 빈 기록 문구 계약 갱신)',
    at: new Date().toISOString(),
    base: 'db61d1f + RC-03 (36edbc9) + RC-01 (0227dba) + P4 (428853c) + RC-02 (64cc480) — Beta 6.5.0 version unchanged',
    dist: { file: indexFile, bytes: distIndexBytes },
    browser: 'chromium headless (playwright) · real rAF · env-less build served at /BBS/',
    injection: 'endless defeat: QA fiber __qaForceDefeat (forced, not natural play) · achievement victory: QA fiber tracker/counter injection + Space keydown (forced, not natural play)',
    db: '/rest/v1/** aborted · dbRequests counted',
  },
  viewports: {
    'mobile-320x568': { width: 320, height: 568, fontSize: null },
    'mobile-390x844': { width: 390, height: 844, fontSize: null },
    'tablet-768x1024': { width: 768, height: 1024, fontSize: null },
    'largefont-390x844': { width: 390, height: 844, fontSize: 20 },
    'desktop-1280x800': { width: 1280, height: 800, fontSize: null },
  },
  states: {},
  bossDefeats: {},
  victoryResults: {},
  titleMatrix: {},
  achievementStates: {},
  practice: {},
  layout: {},
  integrity: {},
  checks: [],
  dbRequests: 0,
  pageErrors: [],
  consoleErrors: [],
  expectedEnvLessConsoleErrors: [],
};
function check(name, ok, detail) {
  result.checks.push({ name, ok: Boolean(ok), ...(detail !== undefined ? { detail } : {}) });
  if (!ok) console.log('FAIL', name, JSON.stringify(detail)?.slice(0, 400));
}

const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });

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
  if (mode === 'unclear') { Object.defineProperty(navigator, 'locks', { configurable: true, get() { throw new Error('locks getter threw (QA)'); } }); return; }
  if (mode === 'rejected') { def({ request() { return Promise.reject(new Error('lock request rejected (QA)')); } }); return; }
  if (mode === 'timeout') {
    def({ request(_name, options) { return new Promise((_res, rej) => { const sig = options && options.signal; if (sig) sig.addEventListener('abort', () => { const e = new Error('lock wait aborted (QA)'); e.name = 'AbortError'; rej(e); }); }); } });
    return;
  }
  if (mode === 'gate') {
    const real = navigator.locks.request.bind(navigator.locks);
    window.__qaGate = { mode: 'reject', calls: 0 };
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      get: () => ({
        request(name, options, callback) {
          window.__qaGate.calls += 1;
          if (window.__qaGate.mode === 'reject') return Promise.reject(new Error('lock gate rejected (QA)'));
          return real(name, options, callback);
        },
      }),
    });
  }
};
const quotaScript = ({ guardKeys }) => {
  const origSet = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) {
    if (guardKeys.includes(String(k))) throw new DOMException('QuotaExceededError (QA)', 'QuotaExceededError');
    return origSet.call(this, k, v);
  };
};
// 쓰기·락 계수: probe 키(__clocktower_*)와 실제 기록·업적 저장 키를 구분한다.
const counterScript = () => {
  window.__qaCounters = { lockRequests: 0, setItemKeys: [], getItemKeys: [], lockNames: [] };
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
  Storage.prototype.setItem = function (k, v) { window.__qaCounters.setItemKeys.push(String(k)); return origSet.call(this, k, v); };
  const origGet = Storage.prototype.getItem;
  Storage.prototype.getItem = function (k) { window.__qaCounters.getItemKeys.push(String(k)); return origGet.call(this, k); };
};
const blockStorageScript = () => { Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new Error('localStorage blocked (QA)'); } }); };

async function newContext({ viewportKey = 'mobile-390x844', seed = null, lock = null, quota = null, counts = false, qa = false, blockStorage = false }) {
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
    // env-less 빌드의 보이드 승리 DB 저장 실패 로그(기존 코드: 보이드만 saveRecord 를 직접 호출)는 이 빌드의 알려진 기대 로그로 분리한다.
    if (/^\[Void DB\] 승리 기록 저장 실패: ServerRecordsUnavailableError: Supabase environment variables are not configured\./.test(t)) {
      result.expectedEnvLessConsoleErrors.push(t.slice(0, 200));
      return;
    }
    result.consoleErrors.push(t.slice(0, 300));
  });
  await page.route('**/rest/v1/**', (route) => { result.dbRequests += 1; return route.abort(); });
  return { ctx, page };
}
async function gotoTitle(page) {
  await page.goto(BASE, { waitUntil: 'load' });
  await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 20000 });
  await page.waitForTimeout(320);
}
async function snapshotTitle(page) {
  return page.evaluate((achNames) => {
    const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
    const h2s = [...document.querySelectorAll('h2')];
    const sectionByHeading = (needle) => {
      const h = h2s.find((x) => norm(x.innerText).includes(needle));
      if (!h) return null;
      const c = h.parentElement;
      return { heading: norm(h.innerText), text: norm(c.innerText).slice(0, 1600) };
    };
    const best = sectionByHeading('나의 전투 기록');
    const hidden = sectionByHeading('히든 업적');
    const recent = sectionByHeading('최근 전투 기록');
    const body = norm(document.body.innerText).slice(0, 3600);
    const noticeEl = document.querySelector('[role="note"]');
    const html = document.documentElement.outerHTML;
    return {
      bodyText: body,
      recentRecords: recent,
      bestRecords: best,
      hiddenAchievements: hidden,
      bestText: best?.text ?? '',
      unreadableCount: (best?.text.match(/기록을 확인할 수 없습니다\./g) ?? []).length,
      emptyCount: (best?.text.match(/아직 무한모드 기록이 없습니다\./g) ?? []).length,
      readonlyEmptyCount: (best?.text.match(/이 버전에서 확인 가능한 기록이 없습니다\./g) ?? []).length,
      oldEmptyCount: (best?.text.match(/무한모드 기록 없음/g) ?? []).length,
      achCorruptNotice: /업적을 읽지 못했습니다\./.test(body),
      achDroppedNotice: /알 수 없는 업적 \d+건을 제외했습니다/.test(body),
      achMemoryShown: body.includes('업적을 이 탭에만 보관 중'),
      achPendingShown: body.includes('업적 저장 대기 중'),
      achLimitMemoryShown: body.includes('이 탭을 닫으면 아직 저장되지 않은 업적은 복원되지 않을 수 있습니다.'),
      achLimitPendingShown: body.includes('탭을 닫기 전에 저장이 완료되어야 합니다. 저장되지 않은 업적은 복원되지 않을 수 있습니다.'),
      storageNotice: noticeEl ? norm(noticeEl.innerText) : null,
      htmlLeak: achNames.filter((n) => html.includes(n)),
      successClaim: /저장 완료|저장되었습니다/.test(body),
      rootFontSize: getComputedStyle(document.documentElement).fontSize,
      horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth + 1,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      docHeight: document.documentElement.scrollHeight,
    };
  }, ACH_NAMES);
}
async function snapshotOverlay(page) {
  return page.evaluate(() => {
    const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
    const overlay = [...document.querySelectorAll('div')].find((d) => d.className && typeof d.className === 'string' && d.className.includes('absolute inset-0 z-10') && /승리!|패배\.\.\./.test(d.innerText));
    if (!overlay) return null;
    const text = norm(overlay.innerText);
    const buttons = [...overlay.querySelectorAll('button')].map((b) => { const r = b.getBoundingClientRect(); return { label: norm(b.innerText), top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), h: Math.round(r.height) }; });
    const offscreen = buttons.filter((b) => b.top < -1 || b.bottom > window.innerHeight + 1 || b.left < -1 || b.right > window.innerWidth + 1).map((b) => b.label);
    const pEls = [...overlay.querySelectorAll('p, h2')].map((el) => { const r = el.getBoundingClientRect(); return { text: norm(el.innerText).slice(0, 100), top: Math.round(r.top), bottom: Math.round(r.bottom), clippedX: el.scrollWidth > el.clientWidth + 1 }; });
    return {
      text,
      buttons, offscreenButtons: offscreen,
      smallButtons: buttons.filter((b) => b.h < 43.5).map((b) => b.label),
      clippedX: pEls.filter((p) => p.clippedX).map((p) => p.text),
      offscreenTextY: pEls.filter((p) => p.top < -1 || p.bottom > window.innerHeight + 1).map((p) => p.text),
      scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth,
      horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth + 1,
      hasBestUpdated: text.includes('최고 기록 갱신!'),
      hasBestLine: /최고 기록 /.test(text),
      hasPendingLabel: text.includes('저장 대기 중'),
      hasMemoryLabel: text.includes('이 탭에만 보관 중'),
      hasReadOnlyNotice: text.includes('기록 읽기 전용 — 새 기록을 저장하지 않습니다'),
      hasHiddenAchievement: text.includes('히든 업적 ·'),
      hasAchPending: text.includes('업적 저장 대기 중'),
      hasAchMemory: text.includes('업적을 이 탭에만 보관 중'),
      hasAchLimitPending: text.includes('탭을 닫기 전에 저장이 완료되어야 합니다'),
      hasPracticeNoSave: text.includes('연습 모드 · 기록 미저장'),
      hasTestNoSave: text.includes('TEST 모드 · 기록 미저장'),
      hasNotice: text.includes('기록 및 업적 저장 안내'),
      successClaim: /저장 완료|저장되었습니다/.test(text),
    };
  });
}
async function readLs(page) {
  return page.evaluate(() => ({
    best: localStorage.getItem('clocktower.records.best.v1'),
    ach: localStorage.getItem('clocktower.achievements.v1'),
    bestBackup: localStorage.getItem('clocktower.records.best.v1.backup'),
    achBackup: localStorage.getItem('clocktower.achievements.v1.backup'),
    allKeys: Object.keys(localStorage).sort(),
  }));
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
/** 크로노/기어/보이드/미러 무한모드 패배 결과 열기. */
async function runEndlessDefeat(page, boss, { shot = null, survivalWaitMs = 1400 } = {}) {
  await enterBattle(page, boss, '무한');
  await page.waitForTimeout(survivalWaitMs);
  await page.evaluate(() => window.__qaForceDefeat?.());
  const defeated = await waitDefeat(page, boss === 'mirror' ? 22000 : 9000);
  await page.waitForTimeout(450);
  const overlay = await snapshotOverlay(page);
  if (shot) await page.screenshot({ path: join(SHOT_DIR, shot) }).catch(() => {});
  return { defeated, overlay };
}
/** 승리 직전 상태를 QA fiber 로 주입하고 Space 반격 1회로 승리 오버레이를 연다(강제 상태 주입). */
async function driveVictory(page, boss) {
  const drive = await page.evaluate((bossId) => {
    function walkRefs() {
      const canvas = document.querySelector('canvas');
      if (!canvas) return [];
      const fk = Object.keys(canvas).find((k) => k.startsWith('__reactFiber$'));
      if (!fk) return [];
      let root = canvas[fk]; while (root.return) root = root.return;
      const refs = []; const stack = [root]; let guard = 0;
      while (stack.length && guard < 8000) {
        guard += 1; const f = stack.pop(); if (!f) continue;
        let hook = f.memoizedState; let idx = 0;
        while (hook && idx < 300) {
          const ms = hook.memoizedState;
          if (ms && typeof ms === 'object' && ms.current && typeof ms.current === 'object') refs.push(ms.current);
          hook = hook.next; idx += 1;
        }
        if (f.child) stack.push(f.child);
        if (f.sibling) stack.push(f.sibling);
      }
      return refs;
    }
    const refs = walkRefs();
    const s = refs.find((c) => c.player && c.keys instanceof Set && typeof c.tick === 'number' && typeof c.overlay === 'string' && typeof c.counterTimer === 'number' && c.fx);
    if (!s) return { ok: false, reason: 'no-state-ref', refs: refs.length };
    let tracker = null;
    if (bossId === 'chrono') {
      const tr = refs.find((c) => typeof c.onRampageEntry === 'function' && typeof c.result === 'function');
      if (!tr) return { ok: false, reason: 'no-chrono-tracker' };
      tr.onRampageEntry(1);
      tracker = tr.result();
    } else if (bossId === 'gearknight') {
      const tr = refs.find((c) => typeof c.step === 'function' && typeof c.result === 'function' && 'insideMs' in c.result());
      if (!tr) return { ok: false, reason: 'no-rotor-tracker' };
      const seg = {};
      for (let i = 0; i < 660; i += 1) tr.step({ inside: true, active: true, segmentKey: seg, hpLostThisFrame: false });
      tracker = tr.result();
    } else if (bossId === 'void') {
      const tr = refs.find((c) => typeof c.step === 'function' && typeof c.result === 'function' && 'bestHoldMs' in c.result());
      if (!tr) return { ok: false, reason: 'no-band-tracker' };
      for (let i = 0; i < 480; i += 1) tr.step({ inBand: true, active: true, damaged: false });
      tracker = tr.result();
    }
    s.bossHits = 3;
    s.player.invuln = 99999;
    s.overlay = 'playerTurn';
    s.turn = 'player';
    s.counterTimer = 30;
    s.counterConsumed = false;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', repeat: false, cancelable: true, bubbles: true }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', key: ' ', cancelable: true, bubbles: true }));
    return { ok: true, tracker };
  }, boss);
  await page.waitForFunction(() => document.body.innerText.includes('승리!'), null, { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(450);
  return drive;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, timeoutMs = 4000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) { if (await fn()) return true; await sleep(60); }
  return fn();
}

// 시드
const seedOne = (boss, ms = 1000) => ({ best: bestFile([entry(boss, 'endless', 'impossible', { ms, cycle: 1, stage: 1 })]), ach: null });

// ═══ 1. 상태 11종 ═════════════════════════════════════════════════════════════
// S1. 명확한 Web Locks 지원 — 정상 조회(락 0·쓰기 0) & 정상 결과(라벨 없음·기록 저장)
{
  const seed = { best: bestFile([entry('chrono', 'endless', 'impossible', { ms: 1000, cycle: 1, stage: 1 }), entry('gearknight', 'endless', 'impossible', { ms: 201000, cycle: 6, stage: 4 })]), ach: achFile([ACH_ALL[0]]) };
  const { ctx, page } = await newContext({ seed, counts: true, qa: true });
  await gotoTitle(page);
  await page.waitForTimeout(1200);
  const counters = await page.evaluate(() => window.__qaCounters);
  const seedRawBefore = await readLs(page);
  const title = await snapshotTitle(page);
  const run = await runEndlessDefeat(page, 'chrono', { shot: 'state-01-available-result-390x844.png' });
  const after = await readLs(page);
  const storedMs = JSON.parse(after.best).records.find((r) => r.bossId === 'chrono')?.survivalMs ?? null;
  const storedTopLevelKeys = Object.keys(JSON.parse(after.best)).sort();
  const recordStoreWrites = counters.setItemKeys.filter((k) => STORE_KEYS.includes(k));
  const probeWrites = counters.setItemKeys.filter((k) => k.startsWith('__clocktower_'));
  result.states['01-available'] = {
    label: '명확한 Web Locks 지원',
    titleLockRequests: counters.lockRequests,
    titleRecordStoreWrites: recordStoreWrites.length,
    titleProbeWrites: probeWrites.length,
    titleBestEmptyCount: title.emptyCount, titleBestUnreadableCount: title.unreadableCount,
    overlayText: run.overlay?.text, storedMs, storedTopLevelKeys,
    titleNoStoreWrites: recordStoreWrites.length === 0 && counters.lockRequests === 0,
    overlayNoPendingOrMemory: run.overlay?.hasPendingLabel === false && run.overlay?.hasMemoryLabel === false,
  };
  check('S01 지원: 타이틀 정상 조회 락 0·기록/업적 저장 키 쓰기 0(probe 키는 별도 계수)', counters.lockRequests === 0 && recordStoreWrites.length === 0 && probeWrites.length > 0, { counters, recordStoreWrites, probeWrites });
  check('S01 지원: 시드된 기록·업적 값 불변(조회 쓰기 0)', seedRawBefore.best === JSON.stringify(seed.best) && seedRawBefore.ach === JSON.stringify(seed.ach));
  check('S01 지원: 무한 패배 결과 정상 갱신·저장 라벨 없음·저장 완료 문구 없음', run.defeated && run.overlay?.hasBestUpdated === true && run.overlay?.hasPendingLabel === false && run.overlay?.hasMemoryLabel === false && run.overlay?.successClaim === false && storedMs > 1000, { overlay: run.overlay?.text?.slice(0, 200), storedMs });
  await ctx.close();
}

// S2. 명확한 미지원 — 안내 표시·동기 폴백 저장
{
  const { ctx, page } = await newContext({ seed: seedOne('chrono'), lock: 'unsupported', qa: true });
  await gotoTitle(page);
  const title = await snapshotTitle(page);
  const run = await runEndlessDefeat(page, 'chrono', { shot: 'state-02-unsupported-result-390x844.png' });
  const after = await readLs(page);
  const storedMs = JSON.parse(after.best).records.find((r) => r.bossId === 'chrono')?.survivalMs ?? null;
  result.states['02-unsupported'] = { label: '명확한 Web Locks 미지원', titleNotice: title.storageNotice, overlayText: run.overlay?.text, storedMs };
  check('S02 미지원: 타이틀·결과 화면에 저장 한계 안내 유지(위험 문구 완화 0)', Boolean(title.storageNotice) && title.storageNotice.includes('여러 탭에서 동시에 실행하면 기록이나 업적이 유실될 수 있습니다') && run.overlay?.hasNotice === true);
  check('S02 미지원: 동기 저장 성공·결과 라벨 없음(정상 저장은 침묵)', storedMs > 1000 && run.overlay?.hasPendingLabel === false && run.overlay?.hasMemoryLabel === false);
  await ctx.close();
}

// S3. 접근 getter 예외(불명확) — 안내 없음 + 저장 대기 중
{
  const { ctx, page } = await newContext({ seed: seedOne('chrono'), lock: 'unclear', qa: true });
  await gotoTitle(page);
  const titleBefore = await snapshotTitle(page);
  const run = await runEndlessDefeat(page, 'chrono', { shot: 'state-03-unclear-result-390x844.png' });
  await clickResultButton(page, '타이틀로');
  await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 8000 });
  await page.waitForTimeout(320);
  const titleAfter = await snapshotTitle(page);
  await page.screenshot({ path: join(SHOT_DIR, 'state-03-unclear-title-390x844.png'), fullPage: true }).catch(() => {});
  const after = await readLs(page);
  const storedMs = JSON.parse(after.best).records.find((r) => r.bossId === 'chrono')?.survivalMs ?? null;
  result.states['03-unclear'] = { label: '접근 getter 예외(불명확)', titleNotice: titleBefore.storageNotice, overlayText: run.overlay?.text, titleAfterBest: titleAfter.bestText, storedMs };
  check('S03 불명확: 안내(role=note) 없음·결과 "저장 대기 중"·무락 쓰기 0(기존 기록 1000 유지)', titleBefore.storageNotice === null && run.overlay?.hasPendingLabel === true && run.overlay?.hasNotice === false && storedMs === 1000, { storedMs });
  check('S03 불명확: 타이틀 복귀 후에도 "저장 대기 중" 유지', /저장 대기 중/.test(titleAfter.bestText));
  await ctx.close();
}

// S4. 락 거부 — 저장 대기 중 + 타이틀 복귀 갱신
{
  const { ctx, page } = await newContext({ seed: seedOne('chrono'), lock: 'rejected', qa: true });
  await gotoTitle(page);
  const run = await runEndlessDefeat(page, 'chrono', { shot: 'state-04-rejected-result-390x844.png' });
  const after = await readLs(page);
  const storedMs = JSON.parse(after.best).records.find((r) => r.bossId === 'chrono')?.survivalMs ?? null;
  await clickResultButton(page, '타이틀로');
  await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 8000 });
  await page.waitForTimeout(320);
  const title = await snapshotTitle(page);
  await page.screenshot({ path: join(SHOT_DIR, 'state-04-rejected-title-390x844.png'), fullPage: true }).catch(() => {});
  result.states['04-rejected'] = { label: '락 거부', overlayText: run.overlay?.text, titleAfterBest: title.bestText, storedMs };
  check('S04 락 거부: 결과 "저장 대기 중"·무락 저장 0·타이틀 복귀 후 유지', run.overlay?.hasPendingLabel === true && run.overlay?.successClaim === false && storedMs === 1000 && /저장 대기 중/.test(title.bestText), { storedMs });
  await ctx.close();
}

// S5. 락 타임아웃 — 1,000ms 타임아웃 후에도 저장 대기 중
{
  const { ctx, page } = await newContext({ seed: seedOne('chrono'), lock: 'timeout', qa: true });
  await gotoTitle(page);
  const run = await runEndlessDefeat(page, 'chrono', { shot: 'state-05-timeout-result-390x844.png' });
  await page.waitForTimeout(1300);
  const overlayAfterWait = await snapshotOverlay(page);
  const after = await readLs(page);
  const storedMs = JSON.parse(after.best).records.find((r) => r.bossId === 'chrono')?.survivalMs ?? null;
  result.states['05-timeout'] = { label: '락 타임아웃', overlayText: overlayAfterWait?.text, storedMs };
  check('S05 타임아웃: 1,300ms 후에도 "저장 대기 중"·무락 저장 0', overlayAfterWait?.hasPendingLabel === true && storedMs === 1000);
  await ctx.close();
}

// S6a. 용량 초과(지원) — 이 탭에만 보관 중(결과·타이틀)
{
  const { ctx, page } = await newContext({ seed: seedOne('chrono'), quota: [BEST_KEY], qa: true });
  await gotoTitle(page);
  const run = await runEndlessDefeat(page, 'chrono', { shot: 'state-06-supported-quota-result-390x844.png' });
  const after = await readLs(page);
  const storedMs = JSON.parse(after.best).records.find((r) => r.bossId === 'chrono')?.survivalMs ?? null;
  await clickResultButton(page, '타이틀로');
  await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 8000 });
  await page.waitForTimeout(320);
  const title = await snapshotTitle(page);
  await page.screenshot({ path: join(SHOT_DIR, 'state-06-supported-quota-title-390x844.png'), fullPage: true }).catch(() => {});
  result.states['06a-supported-quota'] = { label: '저장 용량 초과(Web Locks 지원)', overlayText: run.overlay?.text, titleAfterBest: title.bestText, storedMs };
  check('S06a 지원+용량초과: 결과·타이틀 "이 탭에만 보관 중"·영구 저장 미변경(1000)', run.overlay?.hasMemoryLabel === true && /이 탭에만 보관 중/.test(title.bestText) && storedMs === 1000);
  await ctx.close();
}

// S6b. F-01 용량 초과 + 미지원(레거시) — 수정 후 결과에 이 탭에만 보관 중 표시
{
  const { ctx, page } = await newContext({ seed: seedOne('chrono'), lock: 'unsupported', quota: [BEST_KEY], qa: true });
  await gotoTitle(page);
  const run = await runEndlessDefeat(page, 'chrono', { shot: 'state-06b-unsupported-quota-result-390x844.png' });
  const after = await readLs(page);
  const storedMs = JSON.parse(after.best).records.find((r) => r.bossId === 'chrono')?.survivalMs ?? null;
  await clickResultButton(page, '타이틀로');
  await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 8000 });
  await page.waitForTimeout(320);
  const title = await snapshotTitle(page);
  await page.screenshot({ path: join(SHOT_DIR, 'state-06b-unsupported-quota-title-390x844.png'), fullPage: true }).catch(() => {});
  result.states['06b-unsupported-quota-legacy'] = { label: '저장 용량 초과(미지원 레거시 · F-01)', overlayText: run.overlay?.text, titleAfterBest: title.bestText, storedMs };
  check('S06b F-01 수정: 미지원+용량초과 결과에 "이 탭에만 보관 중"(pendingSave 단독 아님)·타이틀과 일치·영구 저장 미변경', run.overlay?.hasBestUpdated === true && run.overlay?.hasMemoryLabel === true && run.overlay?.hasPendingLabel === false && /이 탭에만 보관 중/.test(title.bestText) && storedMs === 1000, { storedMs });
  await ctx.close();
}

// S7. 손상 원문 — 카드 기록 확인 불가 ×4 + notice + 백업 보호
{
  const { ctx, page } = await newContext({ seed: { rawBest: '{broken json', ach: null }, counts: true });
  await gotoTitle(page);
  const title = await snapshotTitle(page);
  await page.waitForTimeout(1500);
  const counters = await page.evaluate(() => window.__qaCounters);
  const ls = await readLs(page);
  await page.screenshot({ path: join(SHOT_DIR, 'state-07-corrupt-raw-title-390x844.png'), fullPage: true }).catch(() => {});
  // 보스 선택 화면에서도 기록 없음으로 오인하지 않는다
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await page.getByRole('heading', { name: '보스 선택' }).waitFor({ timeout: 5000 });
  await page.waitForTimeout(220);
  const bossSelectText = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').trim());
  await page.screenshot({ path: join(SHOT_DIR, 'state-07-corrupt-raw-boss-select-390x844.png') }).catch(() => {});
  const backupWrites = counters.setItemKeys.filter((k) => k === BEST_BACKUP_KEY).length;
  result.states['07-corrupt-raw'] = {
    label: '손상 원문(백업 없음)', bestText: title.bestText, unreadableCount: title.unreadableCount, emptyCount: title.emptyCount, oldEmptyCount: title.oldEmptyCount,
    corruptNotice: title.bestText.includes('기록을 읽지 못했습니다. 원본은 백업에 보관했습니다.'),
    backupSaved: ls.bestBackup === '{broken json', lockRequests: counters.lockRequests, lockNames: counters.lockNames, backupWrites,
    bossSelectUnreadable: (bossSelectText.match(/기록을 확인할 수 없습니다\./g) ?? []).length,
    bossSelectEmpty: (bossSelectText.match(/아직 무한모드 기록이 없습니다\./g) ?? []).length,
    bossSelectOldEmpty: (bossSelectText.match(/무한모드 기록 없음/g) ?? []).length,
  };
  check('S07 손상 원문: 카드 "기록을 확인할 수 없습니다." ×4·"아직 무한모드 기록이 없습니다." 0·손상 안내 유지',
    title.unreadableCount === 4 && title.emptyCount === 0 && title.oldEmptyCount === 0 && /기록을 읽지 못했습니다\. 원본은 백업에 보관했습니다\./.test(title.bestText), { u: title.unreadableCount, e: title.emptyCount });
  check('S07 손상 원문: 보스 선택 화면도 "기록을 확인할 수 없습니다." ×4(기록 없음 오인 0)', result.states['07-corrupt-raw'].bossSelectUnreadable === 4 && result.states['07-corrupt-raw'].bossSelectEmpty === 0 && result.states['07-corrupt-raw'].bossSelectOldEmpty === 0);
  check('S07 손상 원문: 원문 백업 보호 경로 유지(읽기 백업 락 1회·.backup 저장)', ls.bestBackup === '{broken json' && counters.lockNames.includes(BEST_KEY) && counters.lockRequests === 1, { locks: counters.lockNames, backupWrites });
  await ctx.close();
}

// S8. 기존 백업 보존 — kept-existing
{
  const backup = JSON.stringify(bestFile([entry('gearknight', 'endless', 'impossible', { ms: 100000, cycle: 2, stage: 1 })], { updatedAt: '2026-12-20T00:00:00.000Z' }));
  const { ctx, page } = await newContext({ seed: { rawBest: '{broken json', rawBestBackup: backup, ach: null } });
  await gotoTitle(page);
  const title = await snapshotTitle(page);
  const ls = await readLs(page);
  await page.screenshot({ path: join(SHOT_DIR, 'state-08-corrupt-backup-title-390x844.png'), fullPage: true }).catch(() => {});
  result.states['08-corrupt-backup'] = { label: '손상 원문 + 가치 있는 기존 백업', bestText: title.bestText, unreadableCount: title.unreadableCount, emptyCount: title.emptyCount, backupUnchanged: ls.bestBackup === backup };
  check('S08 기존 백업: kept-existing 안내·카드 기록 확인 불가 ×4·기존 백업 불변',
    /이전 백업이 보존되어 원본은 백업에 보관하지 못했습니다\./.test(title.bestText) && title.unreadableCount === 4 && title.emptyCount === 0 && ls.bestBackup === backup);
  await ctx.close();
}

// S9. 백업 실패 — 락 안 백업 쓰기 실패 → 실패 안내 + 카드 기록 확인 불가
{
  const { ctx, page } = await newContext({ seed: { rawBest: '{broken json', ach: null }, quota: [BEST_BACKUP_KEY] });
  await gotoTitle(page);
  const settled = await waitFor(async () => (await snapshotTitle(page)).bestText.includes('원본 백업에도 실패했습니다'), 4000);
  const title = await snapshotTitle(page);
  await page.screenshot({ path: join(SHOT_DIR, 'state-09-backup-failed-title-390x844.png'), fullPage: true }).catch(() => {});
  const ls = await readLs(page);
  result.states['09-backup-failed'] = { label: '백업 실패', bestText: title.bestText, settled, unreadableCount: title.unreadableCount, emptyCount: title.emptyCount, backup: ls.bestBackup };
  check('S09 백업 실패: "원본 백업에도 실패했습니다." 안내·카드 기록 확인 불가 ×4·백업 없음',
    settled && /기록을 읽지 못했습니다\. 원본 백업에도 실패했습니다\./.test(title.bestText) && title.unreadableCount === 4 && title.emptyCount === 0 && ls.bestBackup === null, { best: title.bestText.slice(0, 220) });
  await ctx.close();
}

// S10. 상위 스키마 읽기 전용 — 타이틀 값 유지 + 안내, 결과 화면 읽기 전용 안내
{
  const seed = { best: bestFile([entry('chrono', 'endless', 'impossible', { ms: 184000, cycle: 5, stage: 3 })], { schemaVersion: 2 }), ach: null };
  const { ctx, page } = await newContext({ seed, qa: true });
  await gotoTitle(page);
  const title = await snapshotTitle(page);
  await page.screenshot({ path: join(SHOT_DIR, 'state-10-readonly-title-390x844.png'), fullPage: true }).catch(() => {});
  const run = await runEndlessDefeat(page, 'chrono', { shot: 'state-10-readonly-result-390x844.png' });
  const after = await readLs(page);
  const raw = JSON.parse(after.best);
  result.states['10-readonly'] = {
    label: '상위 스키마 읽기 전용', titleBestText: title.bestText, unreadableCount: title.unreadableCount, emptyCount: title.emptyCount, readonlyEmptyCount: title.readonlyEmptyCount,
    overlayText: run.overlay?.text, schemaAfter: raw.schemaVersion, msAfter: raw.records[0]?.survivalMs,
  };
  check('S10 읽기 전용(타이틀): 값(3:04)과 읽기 전용 안내 유지·다른 보스는 "이 버전에서 확인 가능한 기록이 없습니다." ×3(P4)·정상 빈 문구 0·읽기 불가 문구 0',
    title.bestText.includes('3:04 · 5사이클 3단계') && title.bestText.includes('더 새로운 버전에서 저장된 기록입니다. 이 버전에서는 읽기만 합니다.') && title.readonlyEmptyCount === 3 && title.emptyCount === 0 && title.unreadableCount === 0 && title.oldEmptyCount === 0, { re: title.readonlyEmptyCount, e: title.emptyCount, u: title.unreadableCount });
  check('S10 읽기 전용(결과): "기록 읽기 전용 — 새 기록을 저장하지 않습니다" 안내·"최고 기록 갱신!" 아님·성장 비교(이전 최고/대비) 0·저장 라벨 없음·원본 불변(schema 2·184000)',
    run.overlay?.hasReadOnlyNotice === true && run.overlay?.hasBestUpdated === false && !run.overlay?.text?.includes('이전 최고') && !run.overlay?.text?.includes('기존 최고 대비') && run.overlay?.hasPendingLabel === false && run.overlay?.hasMemoryLabel === false && run.overlay?.successClaim === false && raw.schemaVersion === 2 && raw.records[0]?.survivalMs === 184000, { text: run.overlay?.text?.slice(0, 240) });
  await ctx.close();
}

// S11. 오류 복구 후 정상화 — gate 거부 → 대기/타이틀 유지 → 락 허용 후 커밋·라벨 해소
{
  const { ctx, page } = await newContext({ seed: seedOne('chrono'), lock: 'gate', qa: true });
  await gotoTitle(page);
  const run = await runEndlessDefeat(page, 'chrono', { shot: 'state-11-gate-rejected-result-390x844.png' });
  const during = await readLs(page);
  const storedDuring = JSON.parse(during.best).records.find((r) => r.bossId === 'chrono')?.survivalMs ?? null;
  await clickResultButton(page, '타이틀로');
  await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 8000 });
  await page.waitForTimeout(400);
  const titlePending = await snapshotTitle(page);
  await page.evaluate(() => { window.__qaGate.mode = 'pass'; });
  await page.evaluate(() => { window.dispatchEvent(new Event('focus')); window.dispatchEvent(new Event('online')); });
  const committed = await waitFor(async () => {
    const ls = await readLs(page);
    const ms = JSON.parse(ls.best ?? '{"records":[]}').records.find((r) => r.bossId === 'chrono')?.survivalMs ?? 0;
    const t = await snapshotTitle(page);
    return ms > 1000 && !/저장 대기 중/.test(t.bestText);
  }, 6000);
  await page.waitForTimeout(300);
  const title = await snapshotTitle(page);
  const after = await readLs(page);
  const storedMs = JSON.parse(after.best).records.find((r) => r.bossId === 'chrono')?.survivalMs ?? null;
  await page.screenshot({ path: join(SHOT_DIR, 'state-11-recovered-title-390x844.png'), fullPage: true }).catch(() => {});
  result.states['11-recovery'] = { label: '오류 복구 후 정상화', overlayText: run.overlay?.text, storedDuring, titlePendingBest: titlePending.bestText, committed, titleAfterBest: title.bestText, storedMs, successClaim: title.successClaim };
  check('S11 복구: 거부 중 결과·타이틀 "저장 대기 중"·영구 저장 1000 유지', run.overlay?.hasPendingLabel === true && storedDuring === 1000 && /저장 대기 중/.test(titlePending.bestText));
  check('S11 복구: 락 허용 후 커밋 완료(영구 저장 >1000)·타이틀 라벨 해소·"저장 완료" 문구 0', committed && storedMs > 1000 && !/저장 대기 중|이 탭에만 보관 중/.test(title.bestText) && title.successClaim === false, { storedMs, text: title.bestText.slice(0, 200) });
  await ctx.close();
}

// ═══ 2. 4보스 무한모드 패배 결과 (정상 + 메모리 보관 라벨) ═════════════════════
for (const boss of ['chrono', 'gearknight', 'void', 'mirror']) {
  // 2a. 정상 지원: 갱신·라벨 없음·저장
  {
    const { ctx, page } = await newContext({ seed: seedOne(boss), qa: true });
    await gotoTitle(page);
    const run = await runEndlessDefeat(page, boss, { shot: `boss-${boss}-available-result-390x844.png` });
    const after = await readLs(page);
    const storedMs = JSON.parse(after.best).records.find((r) => r.bossId === boss)?.survivalMs ?? null;
    result.bossDefeats[`${boss}-available`] = { forcedDefeat: true, overlayText: run.overlay?.text, storedMs };
    check(`B ${boss} 정상: 무한 패배 결과 갱신·저장 라벨 없음·영구 저장·"저장 완료" 0`,
      run.defeated && run.overlay?.hasBestUpdated === true && run.overlay?.hasPendingLabel === false && run.overlay?.hasMemoryLabel === false && run.overlay?.hasReadOnlyNotice === false && run.overlay?.successClaim === false && (storedMs ?? 0) > 1000, { storedMs, text: run.overlay?.text?.slice(0, 180) });
    await ctx.close();
  }
  // 2b. 미지원+용량초과: F-01 수정 후 모든 보스 결과에 이 탭에만 보관 중
  {
    const { ctx, page } = await newContext({ seed: seedOne(boss), lock: 'unsupported', quota: [BEST_KEY], qa: true });
    await gotoTitle(page);
    const run = await runEndlessDefeat(page, boss, { shot: `boss-${boss}-memory-result-390x844.png` });
    const after = await readLs(page);
    const storedMs = JSON.parse(after.best).records.find((r) => r.bossId === boss)?.survivalMs ?? null;
    result.bossDefeats[`${boss}-memory`] = { forcedDefeat: true, overlayText: run.overlay?.text, storedMs };
    check(`B ${boss} F-01: 미지원+용량초과 결과에 "이 탭에만 보관 중" 표시·영구 저장 미변경(1000)`,
      run.defeated && run.overlay?.hasMemoryLabel === true && run.overlay?.hasPendingLabel === false && run.overlay?.successClaim === false && storedMs === 1000, { storedMs, text: run.overlay?.text?.slice(0, 220) });
    await ctx.close();
  }
}

// ═══ 3. 기존 업적 획득 경로의 승리 결과 (강제 상태 주입) ═════════════════════
// 3a. 크로노 불가능 승리 + 「시간의 틈새」 + 락 거부 → 업적 저장 대기 상태 표시 + 타이틀 복귀 시 업적 상태 표시
{
  const { ctx, page } = await newContext({ lock: 'rejected', qa: true });
  await gotoTitle(page);
  await enterBattle(page, 'chrono', '불가능');
  const drive = await driveVictory(page, 'chrono');
  const overlay = await snapshotOverlay(page);
  await page.screenshot({ path: join(SHOT_DIR, 'victory-chrono-impossible-pending-390x844.png') }).catch(() => {});
  await clickResultButton(page, '타이틀로');
  await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 8000 });
  await page.waitForTimeout(350);
  const title = await snapshotTitle(page);
  await page.screenshot({ path: join(SHOT_DIR, 'victory-chrono-impossible-pending-title-390x844.png'), fullPage: true }).catch(() => {});
  result.victoryResults['chrono-impossible'] = { forcedStateInjection: true, drive, overlayText: overlay?.text, titleHidden: title.hiddenAchievements?.text, titleAchPending: title.achPendingShown, titleAchLimitPending: title.achLimitPendingShown };
  check('V1 크로노 불가능 승리(락 거부): 히든 업적 「시간의 틈새」·"업적 저장 대기 중"·한계 안내·"저장 완료" 0',
    overlay?.hasHiddenAchievement === true && overlay?.text.includes('시간의 틈새') && overlay?.hasAchPending === true && overlay?.hasAchLimitPending === true && overlay?.successClaim === false, { text: overlay?.text?.slice(0, 260) });
  check('V1 타이틀 복귀: 획득 1/4 업적 + "업적 저장 대기 중"·한계 안내 표시(획득 수와 무관한 상태 안내)', (title.hiddenAchievements?.heading ?? '').includes('1/4') && title.achPendingShown && title.achLimitPendingShown && title.htmlLeak.length === 1);
  await ctx.close();
}

// 3b. 기어 나이트 불가능 승리 + 「완벽한 톱니바퀴」 + 정상 지원 → 커밋 후 저장 상태 라벨 해소·영구 저장
{
  const { ctx, page } = await newContext({ qa: true });
  await gotoTitle(page);
  await enterBattle(page, 'gearknight', '불가능');
  const drive = await driveVictory(page, 'gearknight');
  await page.waitForFunction(() => document.body.innerText.includes('히든 업적 · 완벽한 톱니바퀴'), null, { timeout: 4000 }).catch(() => {});
  const cleared = await waitFor(async () => {
    const o = await snapshotOverlay(page);
    return o && o.hasHiddenAchievement && !o.hasAchPending && !o.hasAchMemory;
  }, 3000);
  await page.waitForTimeout(250);
  const overlay = await snapshotOverlay(page);
  await page.screenshot({ path: join(SHOT_DIR, 'victory-gearknight-impossible-saved-390x844.png') }).catch(() => {});
  const ls = await readLs(page);
  const storedAch = JSON.parse(ls.ach ?? '{"unlocks":[]}').unlocks.map((u) => u.id);
  result.victoryResults['gearknight-impossible'] = { forcedStateInjection: true, drive, overlayText: overlay?.text, cleared, storedAch, successClaim: overlay?.successClaim };
  check('V2 기어 나이트 불가능 승리(정상 지원): 히든 업적 표시·커밋 후 업적 저장 라벨 해소·영구 저장·"저장 완료" 0',
    cleared && overlay?.hasHiddenAchievement === true && overlay?.hasAchPending === false && overlay?.hasAchMemory === false && overlay?.successClaim === false && storedAch.includes('gear.rotorPerfect'), { cleared, storedAch, text: overlay?.text?.slice(0, 260) });
  await ctx.close();
}

// 3c. 보이드 어려움 승리 + 「사건의 지평선」 + 락 거부 → 업적 저장 대기 표시
{
  const { ctx, page } = await newContext({ lock: 'rejected', qa: true });
  await gotoTitle(page);
  await enterBattle(page, 'void', '어려움');
  const drive = await driveVictory(page, 'void');
  const overlay = await snapshotOverlay(page);
  await page.screenshot({ path: join(SHOT_DIR, 'victory-void-hard-pending-390x844.png') }).catch(() => {});
  result.victoryResults['void-hard'] = { forcedStateInjection: true, drive, overlayText: overlay?.text };
  check('V3 보이드 어려움 승리(락 거부): 히든 업적 「사건의 지평선」·"업적 저장 대기 중"·한계 안내·"저장 완료" 0',
    overlay?.hasHiddenAchievement === true && overlay?.text.includes('사건의 지평선') && overlay?.hasAchPending === true && overlay?.hasAchLimitPending === true && overlay?.successClaim === false, { text: overlay?.text?.slice(0, 260) });
  await ctx.close();
}

// ═══ 4. 타이틀 매트릭스: 업적 0/일부/전체·손상·저장소 차단 · 화면 조건 4종 ════════
const TITLE_SEEDS = {
  fresh: { label: '신규(기록·업적 없음)', best: null, ach: null },
  partial: {
    label: '일부 기록 + 업적 1종',
    best: bestFile([entry('chrono', 'endless', 'impossible', { ms: 184000, cycle: 5, stage: 3 }), entry('gearknight', 'endless', 'impossible', { ms: 201000, cycle: 6, stage: 4 })]),
    ach: achFile([ACH_ALL[0]]),
  },
  full: {
    label: '4보스 전체 기록 + 업적 전체',
    best: bestFile([
      entry('chrono', 'endless', 'impossible', { ms: 184000, cycle: 5, stage: 3 }),
      entry('gearknight', 'endless', 'impossible', { ms: 201000, cycle: 6, stage: 4 }),
      entry('void', 'endless', 'impossible', { ms: 336000, cycle: 11, stage: 4 }),
      entry('mirror', 'endless', 'impossible', { ms: 300000, cycle: 7, stage: 2 }),
    ]),
    ach: achFile(ACH_ALL),
  },
  'corrupt-raw': { label: '손상 원문(기록)', rawBest: '{broken json', ach: null },
  'ach-corrupt': { label: '업적 손상 원문 + 정상 기록', best: bestFile([entry('chrono', 'endless', 'impossible', { ms: 184000, cycle: 5, stage: 3 })]), rawAch: '{oops' },
  'readonly-v2': { label: '상위 스키마 읽기 전용', best: bestFile([entry('chrono', 'endless', 'impossible', { ms: 184000, cycle: 5, stage: 3 })], { schemaVersion: 2 }), ach: null },
  'storage-blocked': { label: 'localStorage 접근 불가(업적 0종)', blockStorage: true, best: null, ach: null },
};
const TITLE_VIEWPORTS = ['mobile-320x568', 'mobile-390x844', 'tablet-768x1024', 'largefont-390x844', 'desktop-1280x800'];
const SHOT_SEEDS = new Set(['fresh', 'partial', 'full', 'corrupt-raw', 'ach-corrupt', 'readonly-v2', 'storage-blocked']);
for (const vpKey of TITLE_VIEWPORTS) {
  result.titleMatrix[vpKey] = {};
  for (const [seedId, seed] of Object.entries(TITLE_SEEDS)) {
    const { ctx, page } = await newContext({ viewportKey: vpKey, seed: seed.blockStorage ? null : seed, blockStorage: Boolean(seed.blockStorage) });
    await gotoTitle(page);
    const snap = await snapshotTitle(page);
    result.titleMatrix[vpKey][seedId] = snap;
    if (SHOT_SEEDS.has(seedId) && (vpKey === 'mobile-390x844' || vpKey === 'largefont-390x844' || vpKey === 'mobile-320x568')) {
      await page.screenshot({ path: join(SHOT_DIR, `title-${vpKey}-${seedId}.png`), fullPage: true }).catch(() => {});
    }
    await ctx.close();
  }
}
{
  const m = result.titleMatrix['mobile-390x844'];
  result.achievementStates = {
    zero: { hidden: m.fresh.hiddenAchievements, leak: m.fresh.htmlLeak, achNotice: m.fresh.achCorruptNotice, achMemory: m.fresh.achMemoryShown },
    partial: { hidden: m.partial.hiddenAchievements, leak: m.partial.htmlLeak },
    full: { hidden: m.full.hiddenAchievements, leak: m.full.htmlLeak },
    achCorruptZero: { hidden: m['ach-corrupt'].hiddenAchievements, leak: m['ach-corrupt'].htmlLeak, notice: m['ach-corrupt'].achCorruptNotice, bodyHasNotice: m['ach-corrupt'].bodyText.includes('업적을 읽지 못했습니다. 원본은 백업에 보관했습니다.') },
    storageBlockedZero: { hidden: m['storage-blocked'].hiddenAchievements, leak: m['storage-blocked'].htmlLeak, achMemoryShown: m['storage-blocked'].achMemoryShown, achLimitMemoryShown: m['storage-blocked'].achLimitMemoryShown },
  };
  check('T1 업적 0종(fresh): 히든 업적 섹션 없음·이름 4종 DOM 0·상태 안내 없음', m.fresh.hiddenAchievements === null && m.fresh.htmlLeak.length === 0 && !m.fresh.achMemoryShown && !m.fresh.achPendingShown && !m.fresh.achCorruptNotice);
  check('T2 업적 일부(1종): 1/4·획득 1종 이름만 노출·획득 안 된 3종 DOM 0', (m.partial.hiddenAchievements?.heading ?? '').includes('1/4') && m.partial.htmlLeak.length === 1 && m.partial.htmlLeak[0] === '완벽한 톱니바퀴');
  check('T3 업적 전체(4종): 4/4·이름 4종 노출', (m.full.hiddenAchievements?.heading ?? '').includes('4/4') && m.full.htmlLeak.length === 4);
  check('T4 F-02 업적 손상 원문(0종): 업적 안내 표시·히든 업적 섹션 없음·이름 4종 DOM 0',
    m['ach-corrupt'].achCorruptNotice === true && m['ach-corrupt'].bodyText.includes('업적을 읽지 못했습니다. 원본은 백업에 보관했습니다.') && m['ach-corrupt'].hiddenAchievements === null && m['ach-corrupt'].htmlLeak.length === 0, { ach: m['ach-corrupt'].bodyText.slice(-500) });
  check('T5 F-02 저장소 차단(업적 0종): "업적을 이 탭에만 보관 중"·한계 안내 표시·이름 4종 DOM 0·기록 라벨도 표시',
    m['storage-blocked'].achMemoryShown === true && m['storage-blocked'].achLimitMemoryShown === true && m['storage-blocked'].htmlLeak.length === 0 && /이 탭에만 보관 중/.test(m['storage-blocked'].bestText) && m['storage-blocked'].unreadableCount === 4, { achMemory: m['storage-blocked'].achMemoryShown, u: m['storage-blocked'].unreadableCount });
  check('T6 신규(fresh): 카드 "아직 무한모드 기록이 없습니다." ×4·"무한모드 기록 없음" 0', m.fresh.emptyCount === 4 && m.fresh.oldEmptyCount === 0 && m.fresh.unreadableCount === 0);
  check('T7 손상 원문: 카드 "기록을 확인할 수 없습니다." ×4·정상 빈 문구 0·손상 안내', m['corrupt-raw'].unreadableCount === 4 && m['corrupt-raw'].emptyCount === 0 && /기록을 읽지 못했습니다\./.test(m['corrupt-raw'].bestText));
  check('T8 타이틀 전체 화면 조건: 가로 넘침 0·"저장 완료" 문구 0',
    TITLE_VIEWPORTS.every((vp) => Object.values(result.titleMatrix[vp]).every((s) => s.horizontalOverflow === false && s.successClaim === false)));
}

// 서버 오류 사용자 문구(F-07) — 환경 없는 빌드는 env-less 안내, 일시 실패는 별도 문구
{
  const { ctx, page } = await newContext({ seq: 0, seed: { best: null, ach: null } });
  await gotoTitle(page);
  const title = await snapshotTitle(page);
  const recent = title.recentRecords?.text ?? '';
  await page.screenshot({ path: join(SHOT_DIR, 'title-390x844-server-error.png'), fullPage: true }).catch(() => {});
  result.states['07-server-error'] = { label: '서버 기록 오류(env-less 빌드)', recentRecordsText: recent };
  check('F07 env-less: 사용자용 문구 "이 배포 환경에서는 서버 전투 기록을 이용할 수 없습니다. 이 기기의 기록은 계속 확인할 수 있습니다."·내부 env 문자열·"오류 상세" 0',
    recent.includes('이 배포 환경에서는 서버 전투 기록을 이용할 수 없습니다. 이 기기의 기록은 계속 확인할 수 있습니다.') && !recent.includes('오류 상세') && !recent.includes('Supabase environment variables') && !title.bodyText.includes('오류 상세'), recent.slice(0, 200));
  await ctx.close();
}
// 일시 실패 문구 경로: fetchRecords 가 일반 오류로 거부하도록 응답을 흉내 낸다?
// env-less 빌드에서는 supabase 가 null 이라 실제 서버 오류를 만들 수 없으므로, 영구 테스트·소스 계약으로 일시 실패 분기를 검증한다(아래 integrity.note).

// ═══ 5. 연습 · 반격 전용 연습 · 플레이테스트 ═══════════════════════════════════
// 5a. 패턴 연습: 결과 "연습 모드 · 기록 미저장"·저장 라벨 0·localStorage 불변
{
  const seed = { best: bestFile([entry('chrono', 'endless', 'impossible', { ms: 184000, cycle: 5, stage: 3 })]), ach: achFile([ACH_ALL[0]]) };
  const { ctx, page } = await newContext({ seed, qa: true });
  await gotoTitle(page);
  const before = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)])));
  await page.getByRole('button', { name: /패턴 연습/ }).first().click();
  await page.getByRole('heading', { name: '패턴 연습' }).waitFor({ timeout: 5000 });
  await page.locator('[data-practice-start-bar] button').filter({ hasText: /^기본형/ }).click();
  await page.getByRole('button', { name: /연습 시작/ }).waitFor({ timeout: 8000 });
  await page.getByRole('button', { name: /연습 시작/ }).click();
  await page.waitForTimeout(700);
  await page.evaluate(() => window.__qaForceDefeat?.());
  await waitDefeat(page, 6000);
  await page.waitForTimeout(350);
  const overlay = await snapshotOverlay(page);
  await page.screenshot({ path: join(SHOT_DIR, 'practice-result-390x844.png') }).catch(() => {});
  const after = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)])));
  result.practice.pattern = { overlayText: overlay?.text, storageSame: JSON.stringify(before) === JSON.stringify(after) };
  check('P1 패턴 연습: "연습 모드 · 기록 미저장" 표시·최고 기록/저장 라벨 없음·localStorage 불변',
    overlay?.hasPracticeNoSave === true && overlay?.hasBestLine === false && overlay?.hasBestUpdated === false && overlay?.hasPendingLabel === false && overlay?.hasMemoryLabel === false && JSON.stringify(before) === JSON.stringify(after), { text: overlay?.text?.slice(0, 220) });
  await ctx.close();
}
// 5b. 반격 전용 연습(크로노): 상태 바·헤더 "기록 미저장", 저장 호출·라벨 0, localStorage 불변, 270/54 창 진행 확인
{
  const { ctx, page } = await newContext({ qa: true });
  await gotoTitle(page);
  const before = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)])));
  await page.getByRole('button', { name: /패턴 연습/ }).first().click();
  await page.getByRole('heading', { name: '패턴 연습' }).waitFor({ timeout: 5000 });
  await page.locator('summary', { hasText: '추가 연습 옵션 · 크로노' }).click();
  await page.waitForTimeout(100);
  await page.getByRole('button', { name: /반격 타이밍만 연습/ }).click();
  await page.locator('[data-practice-start-bar] button').filter({ hasText: /^기본형/ }).click();
  await page.getByRole('button', { name: /연습 시작/ }).waitFor({ timeout: 8000 });
  await page.getByRole('button', { name: /연습 시작/ }).click();
  await page.waitForTimeout(500);
  const liveText = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').trim());
  const st1 = await readState(page);
  await page.waitForTimeout(700);
  const st2 = await readState(page);
  const after = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)])));
  await page.screenshot({ path: join(SHOT_DIR, 'counter-practice-390x844.png') }).catch(() => {});
  result.practice.counter = { liveText: liveText.slice(0, 400), overlay1: st1?.overlay, overlay2: st2?.overlay, storageSame: JSON.stringify(before) === JSON.stringify(after) };
  check('P2 반격 전용 연습: 헤더 "연습 · 기록 미저장"·상태 바 "기록 미저장"·결과/저장 라벨 0·localStorage 불변',
    liveText.includes('연습 · 기록 미저장') && liveText.includes('기록 미저장') && !liveText.includes('저장 대기 중') && !liveText.includes('이 탭에만 보관 중') && JSON.stringify(before) === JSON.stringify(after) && Boolean(st1?.overlay), { text: liveText.slice(0, 300) });
  // 연습 선택으로 복귀 → 타이틀로
  await page.getByRole('button', { name: '연습 선택으로' }).click();
  await page.getByRole('heading', { name: '패턴 연습' }).waitFor({ timeout: 5000 });
  await page.getByRole('button', { name: /타이틀로 돌아가기/ }).click();
  await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 8000 });
  await ctx.close();
}
// 5c. 플레이테스트(?playtest=8): "TEST 모드 · 기록 미저장"·저장 라벨·제출 0·localStorage 불변
{
  const { ctx, page } = await newContext({ qa: true });
  await page.goto(`${BASE}?playtest=8`, { waitUntil: 'load' });
  await page.getByRole('button', { name: /전투 시작/ }).waitFor({ timeout: 20000 });
  await page.waitForTimeout(100);
  await page.getByRole('button', { name: /전투 시작/ }).click();
  await page.waitForTimeout(900);
  const before = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)])));
  await page.evaluate(() => window.__qaForceDefeat?.());
  const defeated = await waitDefeat(page, 8000);
  await page.waitForTimeout(400);
  const overlay = await snapshotOverlay(page);
  await page.screenshot({ path: join(SHOT_DIR, 'playtest-result-390x844.png') }).catch(() => {});
  const after = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)])));
  result.practice.playtest = { defeated, overlayText: overlay?.text, storageSame: JSON.stringify(before) === JSON.stringify(after), keysBefore: Object.keys(before), keysAfter: Object.keys(after) };
  check('P3 플레이테스트: "TEST 모드 · 기록 미저장" 표시·최고 기록/저장 라벨 0·localStorage 불변(기록 키 0)',
    overlay?.hasTestNoSave === true && overlay?.hasBestUpdated === false && overlay?.hasPendingLabel === false && overlay?.hasMemoryLabel === false && JSON.stringify(before) === JSON.stringify(after), { text: overlay?.text?.slice(0, 220) });
  await ctx.close();
}

// ═══ 6. 레이아웃: 결과 오버레이 (320·390·768·20px) ═══════════════════════════
for (const [tag, vpKey] of [['320', 'mobile-320x568'], ['390', 'mobile-390x844'], ['768', 'tablet-768x1024'], ['20px', 'largefont-390x844']]) {
  // 메모리 보관 라벨(F-01 수정 후 표시) + 저장 한계 안내가 함께 있는 가장 빽빽한 결과
  {
    const { ctx, page } = await newContext({ viewportKey: vpKey, seed: seedOne('chrono'), lock: 'unsupported', quota: [BEST_KEY], qa: true });
    await gotoTitle(page);
    const run = await runEndlessDefeat(page, 'chrono', { shot: `layout-${tag}-memory-result.png`, survivalWaitMs: 1200 });
    result.layout[`${tag}-memory`] = { overlayText: run.overlay?.text, overflow: run.overlay?.horizontalOverflow, clippedX: run.overlay?.clippedX, offscreenButtons: run.overlay?.offscreenButtons, offscreenTextY: run.overlay?.offscreenTextY, rootFontSize: await page.evaluate(() => getComputedStyle(document.documentElement).fontSize) };
    check(`L ${tag} 메모리 보관 결과: 가로 넘침 0·텍스트 가로 잘림 0·버튼 화면 밖 0·라벨 표시`,
      run.overlay?.horizontalOverflow === false && run.overlay?.clippedX?.length === 0 && run.overlay?.offscreenButtons?.length === 0 && run.overlay?.hasMemoryLabel === true, { clipped: run.overlay?.clippedX, offB: run.overlay?.offscreenButtons, offT: run.overlay?.offscreenTextY });
    await ctx.close();
  }
  // 읽기 전용 안내 포함 결과
  {
    const seed = { best: bestFile([entry('chrono', 'endless', 'impossible', { ms: 184000, cycle: 5, stage: 3 })], { schemaVersion: 2 }), ach: null };
    const { ctx, page } = await newContext({ viewportKey: vpKey, seed, qa: true });
    await gotoTitle(page);
    const run = await runEndlessDefeat(page, 'chrono', { shot: `layout-${tag}-readonly-result.png`, survivalWaitMs: 1200 });
    result.layout[`${tag}-readonly`] = { overlayText: run.overlay?.text, overflow: run.overlay?.horizontalOverflow, clippedX: run.overlay?.clippedX, offscreenButtons: run.overlay?.offscreenButtons, offscreenTextY: run.overlay?.offscreenTextY };
    check(`L ${tag} 읽기 전용 결과: 가로 넘침 0·텍스트 가로 잘림 0·버튼 화면 밖 0·읽기 전용 안내 표시`,
      run.overlay?.horizontalOverflow === false && run.overlay?.clippedX?.length === 0 && run.overlay?.offscreenButtons?.length === 0 && run.overlay?.hasReadOnlyNotice === true, { clipped: run.overlay?.clippedX, offB: run.overlay?.offscreenButtons, offT: run.overlay?.offscreenTextY });
    await ctx.close();
  }
}

// ═══ 7. 저장 무결성 요약 ════════════════════════════════════════════════════
result.integrity = {
  dbRequests: result.dbRequests,
  pageErrors: result.pageErrors.length,
  consoleErrors: result.consoleErrors.length,
  expectedEnvLessConsoleErrors: result.expectedEnvLessConsoleErrors.length,
  titleReadAvailable: { lockRequests: result.states['01-available']?.titleLockRequests, recordStoreWrites: result.states['01-available']?.titleRecordStoreWrites, probeWrites: result.states['01-available']?.titleProbeWrites },
  corruptBackup: { lockRequests: result.states['07-corrupt-raw']?.lockRequests, lockNames: result.states['07-corrupt-raw']?.lockNames, backupWrites: result.states['07-corrupt-raw']?.backupWrites, backupSaved: result.states['07-corrupt-raw']?.backupSaved },
  schema: { bestKey: BEST_KEY, bestBackupKey: BEST_BACKUP_KEY, achKey: ACH_KEY, achBackupKey: ACH_BACKUP_KEY, storedTopLevelKeys: result.states['01-available']?.storedTopLevelKeys ?? [] },
  transientServerErrorNote: 'env-less 빌드에서는 Supabase 가 null 이라 일시 네트워크 오류 분기를 브라우저로 만들 수 없다 — 일시 실패 문구·분기는 영구 회귀 테스트(E1~E6·S22~S25)에서 검증.',
  subscriberIncrease: 0,
  newSubmitOrGrantPaths: 0,
};
check('I1 운영 DB 요청 0(전체 시나리오 route abort)·pageErrors 0·consoleErrors 0', result.dbRequests === 0 && result.pageErrors.length === 0 && result.consoleErrors.length === 0, { db: result.dbRequests, pe: result.pageErrors.slice(0, 3), ce: result.consoleErrors.slice(0, 3) });
check('I2 저장 파일 최상위 키 불변(schemaVersion·updatedAt·records) — readStatus 미저장', result.integrity.schema.storedTopLevelKeys.sort().join(',') === 'records,schemaVersion,updatedAt', result.integrity.schema.storedTopLevelKeys);

// 상태 매트릭스
const stateRows = [
  { id: '01-available', state: '명확한 Web Locks 지원', title: '정상(라벨 없음) · 락 0·쓰기 0', result: result.states['01-available']?.overlayText?.includes('저장 대기 중') ? '저장 대기 중' : '정상(라벨 없음)', achievement: '정상(라벨 없음)', observed: result.states['01-available'] },
  { id: '02-unsupported', state: '명확한 Web Locks 미지원', title: 'StorageLimitNotice 유지', result: result.states['02-unsupported']?.overlayText?.includes('기록 및 업적 저장 안내') ? '동기 저장 + 한계 안내' : '?', achievement: '공용 한계 안내', observed: result.states['02-unsupported'] },
  { id: '03-unclear', state: '접근 getter 예외(불명확)', title: '안내 없음·저장 대기 중', result: result.states['03-unclear']?.overlayText?.includes('저장 대기 중') ? '저장 대기 중' : '?', achievement: '저장 대기 중(업적)', observed: result.states['03-unclear'] },
  { id: '04-rejected', state: '락 거부', title: '저장 대기 중', result: result.states['04-rejected']?.overlayText?.includes('저장 대기 중') ? '저장 대기 중' : '?', achievement: '업적 저장 대기 중', observed: result.states['04-rejected'] },
  { id: '05-timeout', state: '락 타임아웃', title: '저장 대기 중', result: result.states['05-timeout']?.overlayText?.includes('저장 대기 중') ? '저장 대기 중' : '?', achievement: '업적 저장 대기 중', observed: result.states['05-timeout'] },
  { id: '06-supported-quota', state: '저장 용량 초과(지원)', title: '이 탭에만 보관 중', result: result.states['06a-supported-quota']?.overlayText?.includes('이 탭에만 보관 중') ? '이 탭에만 보관 중' : '?', achievement: '업적을 이 탭에만 보관 중', observed: result.states['06a-supported-quota'] },
  { id: '06b-unsupported-quota-legacy', state: '저장 용량 초과(미지원 레거시 · F-01)', title: '이 탭에만 보관 중', result: result.states['06b-unsupported-quota-legacy']?.overlayText?.includes('이 탭에만 보관 중') ? '이 탭에만 보관 중(수정)' : '?', achievement: '업적을 이 탭에만 보관 중', observed: result.states['06b-unsupported-quota-legacy'] },
  { id: '07-corrupt-raw', state: '손상 원문', title: '기록을 확인할 수 없습니다. ×4 + 손상 notice + 백업 보관', result: '—', achievement: '업적을 읽지 못했습니다. + 백업 보관', observed: result.states['07-corrupt-raw'] },
  { id: '08-corrupt-backup', state: '기존 백업 보존', title: '기록을 확인할 수 없습니다. ×4 + kept-existing 안내', result: '—', achievement: '—', observed: result.states['08-corrupt-backup'] },
  { id: '09-backup-failed', state: '백업 실패', title: '기록을 확인할 수 없습니다. ×4 + 원본 백업에도 실패 안내', result: '—', achievement: '—', observed: result.states['09-backup-failed'] },
  { id: '10-readonly', state: '상위 스키마 읽기 전용', title: '기록 값 유지 + 읽기 전용 안내', result: '기록 읽기 전용 — 새 기록을 저장하지 않습니다', achievement: '—', observed: result.states['10-readonly'] },
  { id: '11-recovery', state: '오류 복구 후 정상화', title: '저장 대기 중 → 커밋 후 라벨 해소', result: '저장 대기 중 → 영구 저장', achievement: '—', observed: result.states['11-recovery'] },
];
writeFileSync(join(OUT_DIR, 'storage-regression-state-matrix.json'), JSON.stringify({ cmd: 'CMD-20261225-059(storage-regression)', at: new Date().toISOString(), states: stateRows }, null, 2));

result.summary = {
  checks: result.checks.length,
  passed: result.checks.filter((c) => c.ok).length,
  failed: result.checks.filter((c) => !c.ok).map((c) => c.name),
  dbRequests: result.dbRequests,
  pageErrors: result.pageErrors.length,
  consoleErrors: result.consoleErrors.length,
  bossDefeats: Object.keys(result.bossDefeats).length,
  victoryResults: Object.keys(result.victoryResults).length,
  titleSnapshots: Object.values(result.titleMatrix).reduce((n, s) => n + Object.keys(s).length, 0),
  layoutCases: Object.keys(result.layout).length,
  expectedEnvLessConsoleErrors: result.expectedEnvLessConsoleErrors.length,
};
writeFileSync(join(OUT_DIR, 'storage-regression.json'), JSON.stringify(result, null, 2));
await browser.close();
server.close();
console.log(JSON.stringify(result.summary, null, 2));
if (result.checks.some((c) => !c.ok)) {
  console.log('FAILED CHECKS:');
  for (const c of result.checks.filter((x) => !x.ok)) console.log(' -', c.name, JSON.stringify(c.detail)?.slice(0, 400));
}
