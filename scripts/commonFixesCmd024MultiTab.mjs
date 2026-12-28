/**
 * CMD-20261225-024 P3 — 실제 독립 브라우저 페이지 4개 다중 탭 경합 경계 검증.
 *
 * 실행:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   QA_PORT=4690 node scripts/commonFixesCmd024MultiTab.mjs
 *
 * - 같은 브라우저 컨텍스트의 **독립 페이지 4개**가 각자 페이지 번들의 독립 모듈 인스턴스를 실행하고
 *   실제 localStorage·navigator.locks·BroadcastChannel을 공유한다(공유 모듈 인스턴스 아님).
 * - 시나리오:
 *   1) Web Locks 지원 — 기록 동시 8제출(4페이지) 3라운드: 유실 0·무락 쓰기 0·락 직렬화
 *   2) Web Locks 미지원 — 기존 동기 폴백 계약(4페이지 동시 8제출 5라운드): 실제 결과 기록
 *   3) 업적 동시 지급(서로 다른 업적 4개, 10라운드) — grantAchievement 직렬화 여부 확인
 *   4) 동일 업적 지표 동시 갱신(같은 id 4페이지, 10라운드) — 최댓값 보존 여부
 *   5) 백업 생성과 일반 기록 저장 경합(4페이지, 5라운드)
 * - 운영 DB 금지: **\/rest\/v1\/** 요청을 기록·차단한다.
 * - 결과: docs/data/common-fixes-cmd024/browser/multitab.json
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { existsSync, mkdirSync, copyFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4690);
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'common-fixes-cmd024', 'browser');
const HARNESS_DIR = join(process.cwd(), '.tmp-test', 'multitab');
const TAB_BASE = join(HARNESS_DIR, 'recordsTabBase.mjs');
const REC_KEY = 'clocktower.records.best.v1';
const REC_BACKUP = 'clocktower.records.best.v1.backup';
const ACH_KEY = 'clocktower.achievements.v1';

// 1) 탭 번들(독립 모듈 인스턴스용) 준비
await mkdir(HARNESS_DIR, { recursive: true });
await rm(HARNESS_DIR, { recursive: true, force: true });
mkdirSync(HARNESS_DIR, { recursive: true });
execFileSync(join(process.cwd(), 'node_modules', '.bin', 'esbuild'), [
  'scripts/commonFixesCmd024RecordsEntry.ts',
  '--bundle', '--platform=browser', '--format=esm',
  `--outfile=${TAB_BASE}`, '--log-level=error',
], { stdio: 'inherit' });
if (!existsSync(TAB_BASE)) throw new Error('탭 번들 생성 실패');
await writeFile(join(HARNESS_DIR, 'page.html'), `<!doctype html><html><head><meta charset="utf-8"><title>cmd024 multitab harness</title></head><body><script type="module">
import * as tab from '/harness/recordsTabBase.mjs';
window.__tab = tab;
window.__moduleReady = true;
</script></body></html>`);

function startServer() {
  const server = createServer((req, res) => {
    const url = (req.url ?? '/').split('?')[0];
    if (url === '/harness/page.html') {
      readFile(join(HARNESS_DIR, 'page.html')).then((d) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(d); }).catch(() => { res.writeHead(404); res.end(); });
      return;
    }
    if (url.startsWith('/harness/')) {
      const rel = url.slice('/harness/'.length).replace(/\.\./g, '');
      const file = join(HARNESS_DIR, rel);
      readFile(file).then((d) => { res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8' }); res.end(d); }).catch(() => { res.writeHead(404); res.end(); });
      return;
    }
    res.writeHead(404); res.end();
  });
  return new Promise((r) => server.listen(PORT, '127.0.0.1', () => r(server)));
}

function initFn({ pageId, disableLocks }) {
  const qa = {
    page: pageId, writes: {}, lockRequests: 0, lockCallbacks: 0, backupWrites: 0,
    barriers: new Map(),
  };
  window.__qa = qa;
  window.__qaHoldingDepthValue = 0;
  window.__qaHoldingDepth = () => window.__qaHoldingDepthValue || 0;
  if (disableLocks) {
    try { Object.defineProperty(Navigator.prototype, 'locks', { get() { return undefined; }, configurable: true }); } catch { /* noop */ }
    try { Object.defineProperty(navigator, 'locks', { get() { return undefined; }, configurable: true }); } catch { /* noop */ }
  }
  const origSet = Storage.prototype.setItem;
  window.__qaRawSet = (k, v) => origSet.call(localStorage, k, v);
  Storage.prototype.setItem = function (k, v) {
    if (k === 'clocktower.records.best.v1') {
      const held = window.__qaHoldingDepth() > 0;
      qa.writes['records'] = qa.writes['records'] ?? { held: 0, unlocked: 0 };
      qa.writes['records'][held ? 'held' : 'unlocked'] += 1;
    } else if (k === 'clocktower.achievements.v1') {
      const held = window.__qaHoldingDepth() > 0;
      qa.writes['achievements'] = qa.writes['achievements'] ?? { held: 0, unlocked: 0 };
      qa.writes['achievements'][held ? 'held' : 'unlocked'] += 1;
    } else if (k === 'clocktower.records.best.v1.backup' || k === 'clocktower.achievements.v1.backup') {
      qa.backupWrites += 1;
    }
    return origSet.call(this, k, v);
  };
  if (!disableLocks && navigator.locks && typeof navigator.locks.request === 'function') {
    const origReq = navigator.locks.request.bind(navigator.locks);
    navigator.locks.request = function (name, options, callback) {
      let cb = callback; let opts = options;
      if (typeof options === 'function') { cb = options; opts = undefined; }
      qa.lockRequests += 1;
      return origReq(name, opts, (...args) => {
        qa.lockCallbacks += 1;
        window.__qaHoldingDepthValue = (window.__qaHoldingDepthValue || 0) + 1;
        try { return cb(...args); } finally { window.__qaHoldingDepthValue -= 1; }
      });
    };
  }
  const bc = new BroadcastChannel('cmd024-qa-barrier');
  bc.onmessage = (ev) => {
    const msg = ev.data;
    if (!msg || !msg.barrier) return;
    let b = qa.barriers.get(msg.barrier);
    if (!b) { b = { ready: new Set(), go: false, waiters: [], sentGo: false }; qa.barriers.set(msg.barrier, b); }
    const maybeGo = () => {
      if (b.ready.size >= 4 && qa.page === 'p0' && !b.sentGo) { b.sentGo = true; b.go = true; bc.postMessage({ barrier: msg.barrier, type: 'go' }); }
    };
    if (msg.type === 'ready') {
      b.ready.add(msg.page);
      maybeGo();
    } else if (msg.type === 'go') {
      b.go = true;
    }
    for (const w of [...b.waiters]) w();
  };
  window.__qaBarrierRun = (barrierId, actionName, payload) => new Promise((resolve, reject) => {
    let b = qa.barriers.get(barrierId);
    if (!b) { b = { ready: new Set(), go: false, waiters: [], sentGo: false }; qa.barriers.set(barrierId, b); }
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      try { resolve(window.__qaActions[actionName](payload)); } catch (e) { reject(e); }
    };
    if (b.go) { finish(); return; }
    const wait = () => { if (b.go) finish(); };
    b.waiters.push(wait);
    b.ready.add(qa.page);
    bc.postMessage({ barrier: barrierId, type: 'ready', page: qa.page });
    if (b.ready.size >= 4 && qa.page === 'p0' && !b.sentGo) { b.sentGo = true; b.go = true; bc.postMessage({ barrier: barrierId, type: 'go' }); }
    for (const w of [...b.waiters]) w();
  });
  window.__qaActions = {};
}

const server = await startServer();
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let barrierSeq = 0;
function nextBarrier(prefix) { barrierSeq += 1; return `${prefix}-${barrierSeq}`; }

async function openTabs({ disableLocks = false } = {}) {
  const context = await browser.newContext({ viewport: { width: 800, height: 600 } });
  const errors = [];
  const dbRequests = [];
  const tabs = [];
  for (let i = 0; i < 4; i += 1) {
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(`p${i}: ${String(e).slice(0, 200)}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`p${i}: ${m.text().slice(0, 200)}`); });
    await page.route('**/rest/v1/**', (route) => { dbRequests.push(`${route.request().method()} ${route.request().url()}`); route.abort(); });
    await page.addInitScript(initFn, { pageId: `p${i}`, disableLocks });
    await page.goto(`http://127.0.0.1:${PORT}/harness/page.html`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__moduleReady === true && window.__tab && window.__qa);
    tabs.push(page);
  }
  return { context, tabs, errors, dbRequests };
}

async function seedAll(tabs, seed) {
  // 시드 쓰기는 원래 setItem(계측 제외)으로, 모든 페이지의 localStorage는 같은 오리진 저장소를 공유한다.
  await tabs[0].evaluate((s) => {
    localStorage.clear();
    window.__qaRawSet('__cmd024_qa_marker__', '1');
    for (const [k, v] of Object.entries(s)) window.__qaRawSet(k, v);
    for (const k of Object.keys(localStorage)) if (k !== '__cmd024_qa_marker__' && !(k in s)) localStorage.removeItem(k);
    localStorage.removeItem('__cmd024_qa_marker__');
  }, seed);
}
async function clearAll(tabs) {
  await tabs[0].evaluate(() => localStorage.clear());
  await Promise.all(tabs.map((p) => p.evaluate(() => { if (window.__tab.resetAchievementCache) window.__tab.resetAchievementCache(); }).catch(() => {})));
}
async function resetCounters(tabs) {
  await Promise.all(tabs.map((p) => p.evaluate(() => {
    const qa = window.__qa; qa.writes = {}; qa.lockRequests = 0; qa.lockCallbacks = 0; qa.backupWrites = 0;
  })));
}
async function collectCounters(tabs) {
  return Promise.all(tabs.map((p) => p.evaluate(() => ({
    page: window.__qa.page, writes: window.__qa.writes, lockRequests: window.__qa.lockRequests,
    lockCallbacks: window.__qa.lockCallbacks, backupWrites: window.__qa.backupWrites,
    hasLocks: Boolean(navigator.locks && navigator.locks.request),
  }))));
}
async function barrierRun(tabs, barrierId, actionName, payloads) {
  return Promise.all(tabs.map(async (page, i) => {
    try {
      return await page.evaluate(({ b, a, p }) => window.__qaBarrierRun(b, a, p), { b: barrierId, a: actionName, p: payloads[i] });
    } catch (e) {
      console.log(`barrierRun error tab${i} url=${page.url()}`, String(e).slice(0, 200));
      throw e;
    }
  }));
}
async function waitUntil(fn, timeoutMs = 4000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await fn()) return true;
    await sleep(10);
  }
  return fn();
}

function validRecord(bossId, survivalMs) {
  return {
    key: `${bossId}:normal:normal:survival`, bossId, mode: 'normal', difficulty: 'normal', metric: 'survival',
    survivalMs, survivalSeconds: Math.floor(survivalMs / 1000), cycle: 1, stage: 1, reachVersion: 2,
    hpLeft: 3, outcome: 'victory', achievedAt: '2026-12-27T00:00:00.000Z', updatedAt: '2026-12-27T00:00:00.000Z',
    schemaVersion: 1, synced: false, syncId: `seed-${bossId}-${survivalMs}`, syncedAt: null,
  };
}
function validUnlock(id, value = 10500) {
  return {
    id, bossId: id.startsWith('gear') ? 'gearknight' : id.startsWith('void') ? 'void' : 'chrono',
    difficulty: 'impossible', unlockedAt: '2026-12-27T00:00:00.000Z', firstUnlockedAt: '2026-12-27T00:00:00.000Z',
    metric: { key: 'rotorInsideMs', value, threshold: 10000 },
    run: { survivalMs: 120000, cycle: 1, stage: 4, outcome: 'victory' }, schemaVersion: 1,
  };
}
const rawRecordsFile = (records) => JSON.stringify({ schemaVersion: 1, updatedAt: '2026-12-27T00:00:00.000Z', records });
const rawAchievementsFile = (unlocks) => JSON.stringify({ schemaVersion: 1, updatedAt: '2026-12-27T00:00:00.000Z', unlocks });

const results = { generatedAt: new Date().toISOString() };

// ═══════════════════════════════════════════════════════════════════════════
// 1) Web Locks 지원 — 기록 동시 8제출 (3라운드)
// ═══════════════════════════════════════════════════════════════════════════
{
  const { context, tabs, errors, dbRequests } = await openTabs();
  const rounds = [];
  const payloads = [
    [
      { bossId: 'chrono', mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 15000, hpLeft: 3, cycle: 1, stage: 2 },
      { bossId: 'gearknight', mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 25000, hpLeft: 3, cycle: 1, stage: 2 },
    ],
    [
      { bossId: 'chrono', mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 12000, hpLeft: 3, cycle: 1, stage: 2 },
      { bossId: 'gearknight', mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 22000, hpLeft: 3, cycle: 1, stage: 2 },
    ],
    [
      { bossId: 'void', mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 35000, hpLeft: 3, cycle: 1, stage: 2 },
      { bossId: 'mirror', mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 60000, hpLeft: 3, cycle: 1, stage: 2 },
    ],
    [
      { bossId: 'void', mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 55000, hpLeft: 3, cycle: 1, stage: 2 },
      { bossId: 'mirror', mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 45000, hpLeft: 3, cycle: 1, stage: 2 },
    ],
  ];
  for (let r = 0; r < 3; r += 1) {
    await clearAll(tabs);
    await seedAll(tabs, { [REC_KEY]: rawRecordsFile([validRecord('chrono', 10000), validRecord('gearknight', 20000), validRecord('void', 30000), validRecord('mirror', 40000)]) });
    await resetCounters(tabs);
    const b = nextBarrier('rec-locks');
    await Promise.all(tabs.map((p) => p.evaluate(() => {
      window.__qaActions.run = (list) => list.map((x) => window.__tab.submitRun(x));
    })));
    await barrierRun(tabs, b, 'run', payloads);
    const settled = await waitUntil(async () => {
      const raw = await tabs[0].evaluate((k) => localStorage.getItem(k), REC_KEY);
      try {
        const saved = JSON.parse(raw).records ?? [];
        const by = Object.fromEntries(saved.map((x) => [x.bossId, x.survivalMs]));
        const pend = await Promise.all(tabs.map((p) => p.evaluate(() => window.__tab.loadBestRecords().pendingSave)));
        return by.chrono === 15000 && by.gearknight === 25000 && by.void === 55000 && by.mirror === 60000
          && saved.length === 4 && pend.every((x) => x === false);
      } catch { return false; }
    }, 4000);
    const finalRaw = await tabs[0].evaluate((k) => localStorage.getItem(k), REC_KEY);
    const counters = await collectCounters(tabs);
    const primaryWrites = { held: 0, unlocked: 0 };
    let lockRequests = 0; let lockCallbacks = 0; let backupWrites = 0;
    for (const c of counters) {
      primaryWrites.held += c.writes.records?.held ?? 0;
      primaryWrites.unlocked += c.writes.records?.unlocked ?? 0;
      lockRequests += c.lockRequests; lockCallbacks += c.lockCallbacks; backupWrites += c.backupWrites;
    }
    rounds.push({ round: r + 1, settled, final: JSON.parse(finalRaw).records.map((x) => `${x.bossId}:${x.survivalMs}`), primaryWrites, lockRequests, lockCallbacks, backupWrites, hasLocks: counters.every((c) => c.hasLocks) });
  }
  const summary = {
    rounds,
    allSettled: rounds.every((r) => r.settled),
    totalUnlockedPrimaryWrites: rounds.reduce((s, r) => s + r.primaryWrites.unlocked, 0),
    totalHeldPrimaryWrites: rounds.reduce((s, r) => s + r.primaryWrites.held, 0),
    errors: errors.slice(0, 5), dbRequests: dbRequests.length,
  };
  results.recordsWebLocks = summary;
  console.log('[1] records Web Locks:', JSON.stringify({ allSettled: summary.allSettled, unlocked: summary.totalUnlockedPrimaryWrites, held: summary.totalHeldPrimaryWrites }));
  await context.close();
}

// ═══════════════════════════════════════════════════════════════════════════
// 2) Web Locks 미지원 — 기존 동기 폴백 계약 (5라운드)
// ═══════════════════════════════════════════════════════════════════════════
{
  const { context, tabs, errors, dbRequests } = await openTabs({ disableLocks: true });
  await Promise.all(tabs.map((p) => p.evaluate(() => {
    window.__qaActions.run = (list) => list.map((x) => window.__tab.submitRun(x));
  })));
  const payloads = [
    [
      { bossId: 'chrono', mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 15000, hpLeft: 3, cycle: 1, stage: 2 },
      { bossId: 'gearknight', mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 25000, hpLeft: 3, cycle: 1, stage: 2 },
    ],
    [
      { bossId: 'chrono', mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 12000, hpLeft: 3, cycle: 1, stage: 2 },
      { bossId: 'gearknight', mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 22000, hpLeft: 3, cycle: 1, stage: 2 },
    ],
    [
      { bossId: 'void', mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 35000, hpLeft: 3, cycle: 1, stage: 2 },
      { bossId: 'mirror', mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 60000, hpLeft: 3, cycle: 1, stage: 2 },
    ],
    [
      { bossId: 'void', mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 55000, hpLeft: 3, cycle: 1, stage: 2 },
      { bossId: 'mirror', mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 45000, hpLeft: 3, cycle: 1, stage: 2 },
    ],
  ];
  const rounds = [];
  for (let r = 0; r < 5; r += 1) {
    await clearAll(tabs);
    await seedAll(tabs, { [REC_KEY]: rawRecordsFile([validRecord('chrono', 10000), validRecord('gearknight', 20000), validRecord('void', 30000), validRecord('mirror', 40000)]) });
    await resetCounters(tabs);
    const b = nextBarrier('rec-nolocks');
    await barrierRun(tabs, b, 'run', payloads);
    await sleep(60);
    const finalRaw = await tabs[0].evaluate((k) => localStorage.getItem(k), REC_KEY);
    const saved = JSON.parse(finalRaw).records ?? [];
    const by = Object.fromEntries(saved.map((x) => [x.bossId, x.survivalMs]));
    const expected = { chrono: 15000, gearknight: 25000, void: 55000, mirror: 60000 };
    const lostKeys = Object.keys(expected).filter((k) => by[k] !== expected[k]);
    const counters = await collectCounters(tabs);
    rounds.push({ round: r + 1, final: saved.map((x) => `${x.bossId}:${x.survivalMs}`), lostKeys, hasLocks: counters.every((c) => c.hasLocks), writes: counters.map((c) => c.writes.records ?? { held: 0, unlocked: 0 }) });
  }
  results.recordsNoLocksFallback = {
    rounds,
    allMaxRetained: rounds.every((r) => r.lostKeys.length === 0),
    roundsWithLoss: rounds.filter((r) => r.lostKeys.length > 0).length,
    errors: errors.slice(0, 5), dbRequests: dbRequests.length,
  };
  console.log('[2] records no-locks fallback:', JSON.stringify({ allMaxRetained: results.recordsNoLocksFallback.allMaxRetained, roundsWithLoss: results.recordsNoLocksFallback.roundsWithLoss }));
  await context.close();
}

// ═══════════════════════════════════════════════════════════════════════════
// 3) 업적 동시 지급 — 서로 다른 업적 4개 (10라운드)
// ═══════════════════════════════════════════════════════════════════════════
{
  const { context, tabs, errors, dbRequests } = await openTabs();
  const grants = [
    { id: 'gear.rotorPerfect', bossId: 'gearknight', difficulty: 'impossible', metric: { key: 'rotorInsideMs', value: 12000, threshold: 10000 }, run: { survivalMs: 120000, cycle: 1, stage: 4, outcome: 'victory' } },
    { id: 'void.eventHorizon', bossId: 'void', difficulty: 'impossible', metric: { key: 'voidBandHoldMs', value: 8000, threshold: 7500 }, run: { survivalMs: 130000, cycle: 1, stage: 4, outcome: 'victory' } },
    { id: 'chrono.hp1RampageClear', bossId: 'chrono', difficulty: 'impossible', metric: { key: 'hpAtRampageEntry', value: 1, threshold: 1 }, run: { survivalMs: 200000, cycle: 1, stage: 4, outcome: 'victory' } },
    { id: 'chrono.cycle12.cleared', bossId: 'chrono', difficulty: 'impossible', metric: { key: 'cycle12SurvivalMs', value: 534000, threshold: 12 }, run: { survivalMs: 534000, cycle: 12, stage: 4, outcome: 'victory' } },
  ];
  await Promise.all(tabs.map((p, i) => p.evaluate((g) => {
    window.__qaActions.grant = () => window.__tab.grantAchievement(g);
  }, grants[i])));
  const rounds = [];
  for (let r = 0; r < 10; r += 1) {
    await clearAll(tabs);
    await resetCounters(tabs);
    const b = nextBarrier('ach-diff');
    await barrierRun(tabs, b, 'grant', [null, null, null, null]);
    await sleep(80);
    const raw = await tabs[0].evaluate((k) => localStorage.getItem(k), ACH_KEY);
    let ids = [];
    try { ids = (JSON.parse(raw).unlocks ?? []).map((u) => u.id); } catch { /* noop */ }
    const counters = await collectCounters(tabs);
    rounds.push({ round: r + 1, retained: ids.length, ids: ids.sort(), writes: counters.map((c) => c.writes.achievements ?? { held: 0, unlocked: 0 }) });
  }
  results.achievementsDifferentSimultaneous = {
    rounds,
    allFourRetainedRounds: rounds.filter((r) => r.retained === 4).length,
    roundsWithLoss: rounds.filter((r) => r.retained < 4).length,
    maxRetained: Math.max(...rounds.map((r) => r.retained)),
    minRetained: Math.min(...rounds.map((r) => r.retained)),
    totalUnlocksWritten: rounds.reduce((s, r) => s + r.retained, 0),
    errors: errors.slice(0, 5), dbRequests: dbRequests.length,
  };
  console.log('[3] achievements different simultaneous:', JSON.stringify({ allFour: results.achievementsDifferentSimultaneous.allFourRetainedRounds, lossRounds: results.achievementsDifferentSimultaneous.roundsWithLoss, min: results.achievementsDifferentSimultaneous.minRetained, max: results.achievementsDifferentSimultaneous.maxRetained }));
  await context.close();
}

// ═══════════════════════════════════════════════════════════════════════════
// 4) 동일 업적 지표 동시 갱신 — 같은 id, 4페이지 (10라운드)
// ═══════════════════════════════════════════════════════════════════════════
{
  const { context, tabs, errors, dbRequests } = await openTabs();
  const values = [11000, 12000, 13000, 14000];
  await Promise.all(tabs.map((p, i) => p.evaluate((v) => {
    window.__qaActions.improve = () => window.__tab.grantAchievement({
      id: 'gear.rotorPerfect', bossId: 'gearknight', difficulty: 'impossible',
      metric: { key: 'rotorInsideMs', value: v, threshold: 10000 },
      run: { survivalMs: 120000, cycle: 1, stage: 4, outcome: 'victory' },
    });
  }, values[i])));
  const rounds = [];
  for (let r = 0; r < 10; r += 1) {
    await clearAll(tabs);
    await seedAll(tabs, { [ACH_KEY]: rawAchievementsFile([validUnlock('gear.rotorPerfect', 10000)]) });
    await resetCounters(tabs);
    const b = nextBarrier('ach-metric');
    await barrierRun(tabs, b, 'improve', [null, null, null, null]);
    await sleep(80);
    const raw = await tabs[0].evaluate((k) => localStorage.getItem(k), ACH_KEY);
    let storedValue = null;
    try { storedValue = (JSON.parse(raw).unlocks ?? []).find((u) => u.id === 'gear.rotorPerfect')?.metric?.value ?? null; } catch { /* noop */ }
    rounds.push({ round: r + 1, storedValue, maxPreserved: storedValue === 14000 });
  }
  results.achievementMetricSimultaneous = {
    rounds,
    maxPreservedRounds: rounds.filter((r) => r.maxPreserved).length,
    lossRounds: rounds.filter((r) => !r.maxPreserved).length,
    values: rounds.map((r) => r.storedValue),
    errors: errors.slice(0, 5), dbRequests: dbRequests.length,
  };
  console.log('[4] achievement metric simultaneous:', JSON.stringify({ maxPreserved: results.achievementMetricSimultaneous.maxPreservedRounds, loss: results.achievementMetricSimultaneous.lossRounds, values: results.achievementMetricSimultaneous.values }));
  await context.close();
}

// ═══════════════════════════════════════════════════════════════════════════
// 5) 백업 생성과 일반 기록 저장 경합 (4페이지, 5라운드)
// ═══════════════════════════════════════════════════════════════════════════
{
  const { context, tabs, errors, dbRequests } = await openTabs();
  const unknownRaw = rawRecordsFile([validRecord('chrono', 10000), { bossId: 'futureboss', mode: 'normal', difficulty: 'easy', survivalMs: 2222 }]);
  await Promise.all(tabs.map((p, i) => p.evaluate((idx) => {
    window.__qaActions.raceBackup = () => {
      if (idx === 0) return { loader: window.__tab.loadBestRecords().records.length };
      return window.__tab.submitRun({
        bossId: ['gearknight', 'void', 'mirror'][idx - 1], mode: 'normal', difficulty: 'normal', outcome: 'victory',
        survivalMs: [33000, 44000, 55000][idx - 1], hpLeft: 3, cycle: 1, stage: 2,
      });
    };
  }, i)));
  const rounds = [];
  for (let r = 0; r < 5; r += 1) {
    await clearAll(tabs);
    await resetCounters(tabs);
    await seedAll(tabs, { [REC_KEY]: unknownRaw });
    const b = nextBarrier('race-backup');
    await barrierRun(tabs, b, 'raceBackup', [null, null, null, null]);
    const afterBarrier = await collectCounters(tabs);
    const settled = await waitUntil(async () => {
      const raw = await tabs[0].evaluate((k) => localStorage.getItem(k), REC_KEY);
      const backup = await tabs[0].evaluate((k) => localStorage.getItem(k), REC_BACKUP);
      try {
        const saved = JSON.parse(raw).records ?? [];
        const by = Object.fromEntries(saved.map((x) => [x.bossId, x.survivalMs]));
        const pend = await Promise.all(tabs.map((p) => p.evaluate(() => window.__tab.loadBestRecords().pendingSave)));
        return backup === unknownRaw && by.gearknight === 33000 && by.void === 44000 && by.mirror === 55000 && pend.every((x) => x === false);
      } catch { return false; }
    }, 4000);
    const finalRaw = await tabs[0].evaluate((k) => localStorage.getItem(k), REC_KEY);
    const backupRaw = await tabs[0].evaluate((k) => localStorage.getItem(k), REC_BACKUP);
    const counters = await collectCounters(tabs);
    const primaryWrites = { held: 0, unlocked: 0 };
    let backupWrites = 0;
    for (const c of counters) {
      primaryWrites.held += c.writes.records?.held ?? 0;
      primaryWrites.unlocked += c.writes.records?.unlocked ?? 0;
      backupWrites += c.backupWrites;
    }
    rounds.push({
      round: r + 1, settled,
      finalKeys: JSON.parse(finalRaw).records.map((x) => `${x.bossId}:${x.survivalMs}`).sort(),
      backupEqualsOriginal: backupRaw === unknownRaw,
      primaryWrites, backupWrites,
      afterBarrierBackupWrites: afterBarrier.map((c) => c.backupWrites),
    });
  }
  results.backupVsSaveRace = {
    rounds,
    allSettled: rounds.every((r) => r.settled),
    allBackupsEqualOriginal: rounds.every((r) => r.backupEqualsOriginal),
    unlockedPrimaryWrites: rounds.reduce((s, r) => s + r.primaryWrites.unlocked, 0),
    errors: errors.slice(0, 5), dbRequests: dbRequests.length,
  };
  console.log('[5] backup vs save race:', JSON.stringify({ allSettled: results.backupVsSaveRace.allSettled, backupOk: results.backupVsSaveRace.allBackupsEqualOriginal, unlocked: results.backupVsSaveRace.unlockedPrimaryWrites }));
  await context.close();
}

await mkdir(OUT, { recursive: true });
await writeFile(join(OUT, 'multitab.json'), JSON.stringify(results, null, 2));
console.log('wrote', join(OUT, 'multitab.json'));
await browser.close();
server.close();
