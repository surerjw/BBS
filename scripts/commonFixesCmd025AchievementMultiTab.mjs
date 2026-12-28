/**
 * CMD-20261225-025 P3 — 실제 독립 브라우저 페이지 4개 업적 다중 탭 저장 무결성 검증.
 *
 * 실행:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   QA_PORT=4694 node scripts/commonFixesCmd025AchievementMultiTab.mjs
 *
 * - 같은 브라우저 컨텍스트의 독립 페이지 4개(각자 페이지 번들의 독립 모듈 인스턴스)가 실제
 *   localStorage·navigator.locks·BroadcastChannel을 공유한다. BroadcastChannel 배리어로 동시 출발.
 * - Web Locks 3환경 분리:
 *   A. 지원(정상): ①서로 다른 업적 동시 지급 30라운드 ②동일 업적 최고 지표 경쟁 30라운드
 *      ③복수·반복 지급 혼합 20라운드 ④최초 획득 시각 경쟁 10라운드 ⑤백업 생성 vs 지급 경합 20라운드
 *      ⑥백업·저장 실패 후 복구 10라운드 ⑦기록 저장과 업적 지급 병행 10라운드 ⑧락 대기 중 탭 종료/새로고침 경계
 *   B. 지원하지만 락 요청 실패(거부)·타임아웃: 무락 쓰기 0·보류·복구 병합
 *   C. 미지원(navigator.locks 없음): 기존 동기 폴백 계약(즉시 저장) 확인 + 동시 경합 실측 기록(완전 안전 주장 안 함)
 * - 운영 DB 금지: **\/rest\/v1\/** 요청을 기록·차단한다.
 * - 결과: docs/data/achievement-integrity-cmd025/browser/multitab.json
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4694);
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'achievement-integrity-cmd025', 'browser');
const HARNESS_DIR = join(process.cwd(), '.tmp-test', 'cmd025-multitab');
const ACH_KEY = 'clocktower.achievements.v1';
const ACH_BACKUP = 'clocktower.achievements.v1.backup';
const ACH_LOCK = 'clocktower.achievements.v1';
const REC_KEY = 'clocktower.records.best.v1';
const REC_BACKUP = 'clocktower.records.best.v1.backup';
const REC_LOCK = 'clocktower.records.best.v1';

await mkdir(HARNESS_DIR, { recursive: true });
await rm(HARNESS_DIR, { recursive: true, force: true });
mkdirSync(HARNESS_DIR, { recursive: true });
execFileSync(join(process.cwd(), 'node_modules', '.bin', 'esbuild'), [
  'scripts/commonFixesCmd024RecordsEntry.ts',
  '--bundle', '--platform=browser', '--format=esm',
  `--outfile=${join(HARNESS_DIR, 'bundle.mjs')}`, '--log-level=error',
], { stdio: 'inherit' });
if (!existsSync(join(HARNESS_DIR, 'bundle.mjs'))) throw new Error('탭 번들 생성 실패');
await writeFile(join(HARNESS_DIR, 'page.html'), `<!doctype html><html><head><meta charset="utf-8"><title>cmd025 multitab harness</title></head><body><script type="module">
import * as tab from '/harness/bundle.mjs';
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
      readFile(join(HARNESS_DIR, rel)).then((d) => { res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8' }); res.end(d); }).catch(() => { res.writeHead(404); res.end(); });
      return;
    }
    res.writeHead(404); res.end();
  });
  return new Promise((r) => server.listen(PORT, '127.0.0.1', () => r(server)));
}

function initFn({ pageId, locksMode, disableLocks }) {
  const ACH_KEY = 'clocktower.achievements.v1';
  const ACH_BACKUP = 'clocktower.achievements.v1.backup';
  const REC_KEY = 'clocktower.records.best.v1';
  const REC_BACKUP = 'clocktower.records.best.v1.backup';
  const qa = {
    page: pageId,
    writes: {},
    backupWrites: 0,
    failKey: null,
    lockRequests: 0,
    lockCallbacks: 0,
    lockNames: {},
    nestedRequests: 0,
    barriers: new Map(),
    locksMode: locksMode || 'normal',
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
    if (qa.failKey === k) {
      const e = new Error(`fail:${k}`); e.name = 'QuotaExceededError';
      throw e;
    }
    if (k === REC_KEY || k === ACH_KEY) {
      const held = window.__qaHoldingDepth() > 0;
      const bucket = k === REC_KEY ? 'records' : 'achievements';
      qa.writes[bucket] = qa.writes[bucket] ?? { held: 0, unlocked: 0 };
      qa.writes[bucket][held ? 'held' : 'unlocked'] += 1;
    } else if (k === REC_BACKUP || k === ACH_BACKUP) {
      qa.backupWrites += 1;
    }
    return origSet.call(this, k, v);
  };

  if (!disableLocks && navigator.locks && typeof navigator.locks.request === 'function') {
    const origReq = navigator.locks.request.bind(navigator.locks);
    window.__qaRealLockRequest = origReq;
    navigator.locks.request = function (name, options, callback) {
      let cb = callback; let opts = options;
      if (typeof options === 'function') { cb = options; opts = undefined; }
      qa.lockRequests += 1;
      qa.lockNames[name] = (qa.lockNames[name] ?? 0) + 1;
      if (window.__qaHoldingDepth() > 0) qa.nestedRequests += 1;
      if (qa.locksMode === 'reject') {
        const err = new Error('lock denied'); err.name = 'SecurityError';
        return Promise.reject(err);
      }
      if (qa.locksMode === 'timeout') {
        return new Promise((resolve, reject) => {
          const signal = opts && opts.signal;
          const abort = () => { const err = new Error('aborted'); err.name = 'AbortError'; reject(err); };
          if (signal) {
            if (signal.aborted) { abort(); return; }
            signal.addEventListener('abort', abort, { once: true });
          }
        });
      }
      return origReq(name, opts, (...args) => {
        qa.lockCallbacks += 1;
        window.__qaHoldingDepthValue = (window.__qaHoldingDepthValue || 0) + 1;
        try { return cb(...args); } finally { window.__qaHoldingDepthValue -= 1; }
      });
    };
  }

  // BroadcastChannel 배리어: 4페이지가 모두 준비되면 p0가 go를 보낸다.
  const bc = new BroadcastChannel('cmd025-qa-barrier');
  bc.onmessage = (ev) => {
    const msg = ev.data;
    if (!msg || !msg.barrier) return;
    let b = qa.barriers.get(msg.barrier);
    if (!b) { b = { ready: new Set(), go: false, waiters: [], sentGo: false }; qa.barriers.set(msg.barrier, b); }
    const maybeGo = () => {
      if (b.ready.size >= 4 && qa.page === 'p0' && !b.sentGo) { b.sentGo = true; b.go = true; bc.postMessage({ barrier: msg.barrier, type: 'go' }); }
    };
    if (msg.type === 'ready') { b.ready.add(msg.page); maybeGo(); }
    else if (msg.type === 'go') { b.go = true; }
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
    b.waiters.push(() => { if (b.go) finish(); });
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

async function openTabs({ disableLocks = false, locksMode = 'normal' } = {}) {
  const context = await browser.newContext({ viewport: { width: 800, height: 600 } });
  const errors = [];
  const dbRequests = [];
  const tabs = [];
  for (let i = 0; i < 4; i += 1) {
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(`p${i}: ${String(e).slice(0, 200)}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`p${i}: ${m.text().slice(0, 200)}`); });
    await page.route('**/rest/v1/**', (route) => { dbRequests.push(`${route.request().method()} ${route.request().url()}`); route.abort(); });
    await page.addInitScript(initFn, { pageId: `p${i}`, locksMode, disableLocks });
    await page.goto(`http://127.0.0.1:${PORT}/harness/page.html`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__moduleReady === true && window.__tab && window.__qa);
    tabs.push(page);
  }
  return { context, tabs, errors, dbRequests };
}

async function clearAll(tabs) {
  await tabs[0].evaluate(() => localStorage.clear());
  await Promise.all(tabs.map((p) => p.evaluate(() => {
    if (window.__tab.resetAchievementCache) window.__tab.resetAchievementCache();
    window.__qa.writes = {}; window.__qa.backupWrites = 0; window.__qa.lockRequests = 0; window.__qa.lockCallbacks = 0;
    window.__qa.lockNames = {}; window.__qa.nestedRequests = 0;
  }).catch(() => {})));
}
async function seedAll(tabs, seed) {
  await tabs[0].evaluate((s) => {
    const keep = new Set(['__qa_marker__']);
    window.__qaRawSet('__qa_marker__', '1');
    for (const [k, v] of Object.entries(s)) window.__qaRawSet(k, v);
    for (const k of Object.keys(localStorage)) if (!keep.has(k) && !(k in s)) localStorage.removeItem(k);
    localStorage.removeItem('__qa_marker__');
  }, seed);
  await Promise.all(tabs.map((p) => p.evaluate(() => { if (window.__tab.resetAchievementCache) window.__tab.resetAchievementCache(); }).catch(() => {})));
}
async function collectCounters(tabs) {
  return Promise.all(tabs.map((p) => p.evaluate(() => ({
    page: window.__qa.page,
    writes: window.__qa.writes,
    backupWrites: window.__qa.backupWrites,
    lockRequests: window.__qa.lockRequests,
    lockCallbacks: window.__qa.lockCallbacks,
    lockNames: window.__qa.lockNames,
    nestedRequests: window.__qa.nestedRequests,
    hasLocks: Boolean(navigator.locks && navigator.locks.request),
  }))));
}
async function sumCounters(tabs) {
  const counters = await collectCounters(tabs);
  const sum = { achHeld: 0, achUnlocked: 0, recHeld: 0, recUnlocked: 0, backupWrites: 0, lockRequests: 0, nestedRequests: 0, hasLocks: counters.every((c) => c.hasLocks) };
  for (const c of counters) {
    sum.achHeld += c.writes.achievements?.held ?? 0;
    sum.achUnlocked += c.writes.achievements?.unlocked ?? 0;
    sum.recHeld += c.writes.records?.held ?? 0;
    sum.recUnlocked += c.writes.records?.unlocked ?? 0;
    sum.backupWrites += c.backupWrites;
    sum.lockRequests += c.lockRequests;
    sum.nestedRequests += c.nestedRequests;
  }
  return sum;
}
async function barrierRun(tabs, barrierId, actionName, payloads) {
  return Promise.all(tabs.map(async (page, i) => {
    try {
      return await page.evaluate(({ b, a, p }) => window.__qaBarrierRun(b, a, p), { b: barrierId, a: actionName, p: payloads[i] });
    } catch (e) {
      console.log(`barrierRun error tab${i}`, String(e).slice(0, 200));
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

function grantInput(id, value) {
  const meta = {
    'gear.rotorPerfect': { bossId: 'gearknight', key: 'rotorInsideMs', threshold: 10000 },
    'void.eventHorizon': { bossId: 'void', key: 'voidBandHoldMs', threshold: 7500 },
    'chrono.hp1RampageClear': { bossId: 'chrono', key: 'hpAtRampageEntry', threshold: 1 },
    'chrono.cycle12.cleared': { bossId: 'chrono', key: 'cycle12SurvivalMs', threshold: 12 },
  }[id];
  return {
    id, bossId: meta.bossId, difficulty: 'impossible',
    metric: { key: meta.key, value, threshold: meta.threshold },
    run: { survivalMs: 120000, cycle: 1, stage: 4, outcome: 'victory' },
  };
}
function validUnlock(id, value = 10000, firstAt = '2026-12-27T00:00:00.000Z') {
  const meta = {
    'gear.rotorPerfect': { bossId: 'gearknight', key: 'rotorInsideMs', threshold: 10000 },
    'void.eventHorizon': { bossId: 'void', key: 'voidBandHoldMs', threshold: 7500 },
    'chrono.hp1RampageClear': { bossId: 'chrono', key: 'hpAtRampageEntry', threshold: 1 },
    'chrono.cycle12.cleared': { bossId: 'chrono', key: 'cycle12SurvivalMs', threshold: 12 },
  }[id];
  return {
    id, bossId: meta.bossId, difficulty: 'impossible', unlockedAt: firstAt, firstUnlockedAt: firstAt,
    metric: { key: meta.key, value, threshold: meta.threshold },
    run: { survivalMs: 120000, cycle: 1, stage: 4, outcome: 'victory' }, schemaVersion: 1,
  };
}
function validRecord(bossId, survivalMs) {
  return {
    key: `${bossId}:normal:normal:survival`, bossId, mode: 'normal', difficulty: 'normal', metric: 'survival',
    survivalMs, survivalSeconds: Math.floor(survivalMs / 1000), cycle: 1, stage: 1, reachVersion: 2,
    hpLeft: 3, outcome: 'victory', achievedAt: '2026-12-27T00:00:00.000Z', updatedAt: '2026-12-27T00:00:00.000Z',
    schemaVersion: 1, synced: false, syncId: `seed-${bossId}-${survivalMs}`, syncedAt: null,
  };
}
const rawAchievementsFile = (unlocks) => JSON.stringify({ schemaVersion: 1, updatedAt: '2026-12-27T00:00:00.000Z', unlocks });
const rawRecordsFile = (records) => JSON.stringify({ schemaVersion: 1, updatedAt: '2026-12-27T00:00:00.000Z', records });
const unknownUnlock = { id: 'future.achievement', bossId: 'futureboss', difficulty: 'easy', unlockedAt: '2026-12-27T00:00:00.000Z' };

async function readUnlocks(page) {
  const raw = await page.evaluate((k) => localStorage.getItem(k), ACH_KEY);
  try { return JSON.parse(raw).unlocks ?? []; } catch { return []; }
}
async function pendingAll(tabs) {
  return Promise.all(tabs.map((p) => p.evaluate(() => window.__tab.loadAchievements().pendingSave)));
}

const results = { generatedAt: new Date().toISOString(), method: '4 actual independent browser pages, shared localStorage, BroadcastChannel barrier' };

// ═══ A1. 서로 다른 업적 4개 동시 지급 — 30라운드 ═══════════════════════════
{
  const { context, tabs, errors, dbRequests } = await openTabs();
  const ids = ['gear.rotorPerfect', 'void.eventHorizon', 'chrono.hp1RampageClear', 'chrono.cycle12.cleared'];
  const values = [12000, 8000, 1, 534000];
  await Promise.all(tabs.map((p, i) => p.evaluate((g) => { window.__qaActions.grant = () => window.__tab.grantAchievement(g); }, grantInput(ids[i], values[i]))));
  const rounds = [];
  for (let r = 0; r < (process.env.QA_DEBUG === "1" ? 1 : 30); r += 1) {
    await clearAll(tabs);
    const b = nextBarrier('ach-diff');
    const rets = await barrierRun(tabs, b, 'grant', [null, null, null, null]);
    if (r === 0 && process.env.QA_DEBUG === '1') console.log('[A1 dbg] rets=', JSON.stringify(rets), 'counters=', JSON.stringify(await sumCounters(tabs)), 'raw=', await tabs[0].evaluate((k) => localStorage.getItem(k), ACH_KEY), 'env=', JSON.stringify(await Promise.all(tabs.map((p) => p.evaluate(() => ({ ls: (() => { try { localStorage.setItem('__p', '1'); localStorage.removeItem('__p'); return 'ok'; } catch (e) { return String(e); } })(), view: window.__tab.loadAchievements().storage, failKey: window.__qa.failKey, mode: window.__qa.locksMode, hasTab: Boolean(window.__tab), locks: Boolean(navigator.locks) }))))));
    const settled = await waitUntil(async () => {
      const u = await readUnlocks(tabs[0]);
      const pend = await pendingAll(tabs);
      return u.length === 4 && pend.every((x) => x === false);
    }, 3000);
    const unlocks = await readUnlocks(tabs[0]);
    const sum = await sumCounters(tabs);
    const ok = settled && unlocks.length === 4 && new Set(unlocks.map((u) => u.id)).size === 4
      && rets.every((x) => x.granted === true) && sum.achUnlocked === 0 && sum.nestedRequests === 0;
    rounds.push({ round: r + 1, ok, retained: unlocks.length, achHeld: sum.achHeld, achUnlocked: sum.achUnlocked });
  }
  results.different30 = {
    rounds,
    allRoundsOk: rounds.every((x) => x.ok),
    roundsWithLoss: rounds.filter((x) => x.retained < 4).length,
    totalWritesHeld: rounds.reduce((s, x) => s + x.achHeld, 0),
    totalWritesUnlocked: rounds.reduce((s, x) => s + x.achUnlocked, 0),
    errors: errors.slice(0, 5), dbRequests: dbRequests.length,
  };
  console.log('[A1] different x30:', JSON.stringify({ all: results.different30.allRoundsOk, loss: results.different30.roundsWithLoss, held: results.different30.totalWritesHeld, unlocked: results.different30.totalWritesUnlocked }));
  await context.close();
}

// ═══ A2. 동일 업적 최고 지표 경쟁 — 30라운드 ═══════════════════════════════
{
  const { context, tabs, errors, dbRequests } = await openTabs();
  const values = [11000, 12000, 13000, 14000];
  await Promise.all(tabs.map((p, i) => p.evaluate((g) => { window.__qaActions.grant = () => window.__tab.grantAchievement(g); }, grantInput('gear.rotorPerfect', values[i]))));
  const rounds = [];
  for (let r = 0; r < (process.env.QA_DEBUG === "1" ? 1 : 30); r += 1) {
    await clearAll(tabs);
    await seedAll(tabs, { [ACH_KEY]: rawAchievementsFile([validUnlock('gear.rotorPerfect', 10000)]) });
    const b = nextBarrier('ach-metric');
    await barrierRun(tabs, b, 'grant', [null, null, null, null]);
    const settled = await waitUntil(async () => {
      const u = await readUnlocks(tabs[0]);
      const pend = await pendingAll(tabs);
      return u.length === 1 && u[0].metric.value === 14000 && pend.every((x) => x === false);
    }, 3000);
    const unlocks = await readUnlocks(tabs[0]);
    const sum = await sumCounters(tabs);
    const ok = settled && unlocks.length === 1 && unlocks[0].metric.value === 14000
      && unlocks[0].firstUnlockedAt === '2026-12-27T00:00:00.000Z' && sum.achUnlocked === 0;
    rounds.push({ round: r + 1, ok, storedValue: unlocks[0]?.metric?.value ?? null });
  }
  results.metricRace30 = {
    rounds,
    maxPreservedRounds: rounds.filter((x) => x.ok).length,
    lossRounds: rounds.filter((x) => !x.ok).length,
    values: rounds.map((x) => x.storedValue),
    errors: errors.slice(0, 5), dbRequests: dbRequests.length,
  };
  console.log('[A2] metric x30:', JSON.stringify({ maxPreserved: results.metricRace30.maxPreservedRounds, loss: results.metricRace30.lossRounds }));
  await context.close();
}

// ═══ A3. 복수·반복 지급 혼합 — 20라운드 ════════════════════════════════════
{
  const { context, tabs, errors, dbRequests } = await openTabs();
  // p0: gear 12000 → 같은 페이지에서 gear 15000(개선) → gear 11000(비개선 반복)
  // p1: gear 13000, void 8000
  // p2: void 7000, chrono.hp1RampageClear 1
  // p3: chrono.hp1RampageClear 3 (개선), chrono.cycle12.cleared 534000
  const actions = [
    () => { const out = []; out.push(window.__tab.grantAchievement({ id: 'gear.rotorPerfect', bossId: 'gearknight', difficulty: 'impossible', metric: { key: 'rotorInsideMs', value: 12000, threshold: 10000 }, run: { survivalMs: 100, cycle: 1, stage: 4, outcome: 'victory' } })); out.push(window.__tab.grantAchievement({ id: 'gear.rotorPerfect', bossId: 'gearknight', difficulty: 'impossible', metric: { key: 'rotorInsideMs', value: 15000, threshold: 10000 }, run: { survivalMs: 101, cycle: 1, stage: 4, outcome: 'victory' } })); out.push(window.__tab.grantAchievement({ id: 'gear.rotorPerfect', bossId: 'gearknight', difficulty: 'impossible', metric: { key: 'rotorInsideMs', value: 11000, threshold: 10000 }, run: { survivalMs: 102, cycle: 1, stage: 4, outcome: 'victory' } })); return out.map((x) => ({ granted: x.granted, improved: x.improved, saveState: x.saveState })); },
    () => [ { id: 'gear.rotorPerfect', bossId: 'gearknight', difficulty: 'impossible', metric: { key: 'rotorInsideMs', value: 13000, threshold: 10000 }, run: { survivalMs: 103, cycle: 1, stage: 4, outcome: 'victory' } }, { id: 'void.eventHorizon', bossId: 'void', difficulty: 'impossible', metric: { key: 'voidBandHoldMs', value: 8000, threshold: 7500 }, run: { survivalMs: 104, cycle: 1, stage: 4, outcome: 'victory' } } ].map((g) => { const x = window.__tab.grantAchievement(g); return { granted: x.granted, improved: x.improved, saveState: x.saveState }; }),
    () => [ { id: 'void.eventHorizon', bossId: 'void', difficulty: 'impossible', metric: { key: 'voidBandHoldMs', value: 7000, threshold: 7500 }, run: { survivalMs: 105, cycle: 1, stage: 4, outcome: 'victory' } }, { id: 'chrono.hp1RampageClear', bossId: 'chrono', difficulty: 'impossible', metric: { key: 'hpAtRampageEntry', value: 1, threshold: 1 }, run: { survivalMs: 106, cycle: 1, stage: 4, outcome: 'victory' } } ].map((g) => { const x = window.__tab.grantAchievement(g); return { granted: x.granted, improved: x.improved, saveState: x.saveState }; }),
    () => [ { id: 'chrono.hp1RampageClear', bossId: 'chrono', difficulty: 'impossible', metric: { key: 'hpAtRampageEntry', value: 3, threshold: 1 }, run: { survivalMs: 107, cycle: 1, stage: 4, outcome: 'victory' } }, { id: 'chrono.cycle12.cleared', bossId: 'chrono', difficulty: 'impossible', metric: { key: 'cycle12SurvivalMs', value: 534000, threshold: 12 }, run: { survivalMs: 534000, cycle: 12, stage: 4, outcome: 'victory' } } ].map((g) => { const x = window.__tab.grantAchievement(g); return { granted: x.granted, improved: x.improved, saveState: x.saveState }; }),
  ];
  await Promise.all(tabs.map((p, i) => p.evaluate((src) => { window.__qaActions.mix = () => (0, eval)(`(${src})`)(); }, actions[i].toString())));
  const rounds = [];
  for (let r = 0; r < (process.env.QA_DEBUG === "1" ? 1 : 20); r += 1) {
    await clearAll(tabs);
    const b = nextBarrier('ach-mix');
    const rets = await barrierRun(tabs, b, 'mix', [null, null, null, null]);
    const settled = await waitUntil(async () => {
      const u = await readUnlocks(tabs[0]);
      const pend = await pendingAll(tabs);
      return u.length === 4 && pend.every((x) => x === false);
    }, 3000);
    const unlocks = await readUnlocks(tabs[0]);
    const byId = Object.fromEntries(unlocks.map((u) => [u.id, u]));
    const sum = await sumCounters(tabs);
    const hpBetter = byId['chrono.hp1RampageClear']?.metric?.value === 1; // HP는 작을수록 좋다(3은 비개선)
    const ok = settled && unlocks.length === 4
      && byId['gear.rotorPerfect']?.metric?.value === 15000
      && byId['void.eventHorizon']?.metric?.value === 8000
      && hpBetter
      && byId['chrono.cycle12.cleared']?.metric?.value === 534000
      && rets.every((arr) => arr.every((x) => x.saveState !== 'saved'))
      && sum.achUnlocked === 0;
    rounds.push({ round: r + 1, ok, count: unlocks.length, gear: byId['gear.rotorPerfect']?.metric?.value ?? null, void: byId['void.eventHorizon']?.metric?.value ?? null, hp: byId['chrono.hp1RampageClear']?.metric?.value ?? null });
  }
  results.mixed20 = {
    rounds,
    allRoundsOk: rounds.every((x) => x.ok),
    roundsWithDuplicateOrLoss: rounds.filter((x) => !x.ok).length,
    errors: errors.slice(0, 5), dbRequests: dbRequests.length,
  };
  console.log('[A3] mixed x20:', JSON.stringify({ all: results.mixed20.allRoundsOk, bad: results.mixed20.roundsWithDuplicateOrLoss }));
  await context.close();
}

// ═══ A4. 최초 획득 시각 경쟁 — 10라운드 ════════════════════════════════════
{
  const { context, tabs, errors, dbRequests } = await openTabs();
  const values = [7600, 7800, 8000, 8200];
  await Promise.all(tabs.map((p, i) => p.evaluate((g) => { window.__qaActions.grant = () => window.__tab.grantAchievement(g); }, grantInput('void.eventHorizon', values[i]))));
  const rounds = [];
  for (let r = 0; r < (process.env.QA_DEBUG === "1" ? 1 : 10); r += 1) {
    // (a) 기존 최초 시각 T0 보존 경쟁
    await clearAll(tabs);
    await seedAll(tabs, { [ACH_KEY]: rawAchievementsFile([validUnlock('void.eventHorizon', 7500, '2025-12-01T09:00:00.000Z')]) });
    const b = nextBarrier('ach-first');
    await barrierRun(tabs, b, 'grant', [null, null, null, null]);
    await waitUntil(async () => {
      const u = await readUnlocks(tabs[0]);
      const pend = await pendingAll(tabs);
      return u.length === 1 && u[0].metric.value === 8200 && pend.every((x) => x === false);
    }, 3000);
    const seeded = await readUnlocks(tabs[0]);
    const okSeeded = seeded.length === 1 && seeded[0].firstUnlockedAt === '2025-12-01T09:00:00.000Z' && seeded[0].metric.value === 8200;
    // (b) 최초 지급 경쟁(시드 없음): 항목 1건·최초 시각 확정
    await clearAll(tabs);
    const b2 = nextBarrier('ach-first-fresh');
    await barrierRun(tabs, b2, 'grant', [null, null, null, null]);
    await waitUntil(async () => {
      const u = await readUnlocks(tabs[0]);
      const pend = await pendingAll(tabs);
      return u.length === 1 && pend.every((x) => x === false);
    }, 3000);
    const fresh = await readUnlocks(tabs[0]);
    const okFresh = fresh.length === 1 && typeof fresh[0].firstUnlockedAt === 'string' && !Number.isNaN(Date.parse(fresh[0].firstUnlockedAt));
    rounds.push({ round: r + 1, ok: okSeeded && okFresh, firstPreserved: seeded[0]?.firstUnlockedAt ?? null, freshCount: fresh.length, freshFirstAt: fresh[0]?.firstUnlockedAt ?? null });
  }
  results.firstUnlockedAt10 = {
    rounds,
    allRoundsOk: rounds.every((x) => x.ok),
    contractViolations: rounds.filter((x) => !x.ok).length,
    errors: errors.slice(0, 5), dbRequests: dbRequests.length,
  };
  console.log('[A4] firstUnlockedAt x10:', JSON.stringify({ all: results.firstUnlockedAt10.allRoundsOk, violations: results.firstUnlockedAt10.contractViolations }));
  await context.close();
}

// ═══ A5. 백업 생성과 업적 지급 경합 — 20라운드 ═════════════════════════════
{
  const { context, tabs, errors, dbRequests } = await openTabs();
  const rawOriginal = rawAchievementsFile([validUnlock('gear.rotorPerfect'), unknownUnlock]);
  await Promise.all(tabs.map((p, i) => {
    const grants = [
      null,
      grantInput('void.eventHorizon', 8000),
      grantInput('chrono.hp1RampageClear', 1),
      grantInput('chrono.cycle12.cleared', 534000),
    ];
    return p.evaluate(({ idx, list }) => {
      window.__qaActions.race = () => {
        if (idx === 0) return { kind: 'load', unlocks: window.__tab.loadAchievements().unlocks.length };
        return { kind: 'grant', granted: window.__tab.grantAchievement(list[idx]).granted };
      };
    }, { idx: i, list: grants });
  }));
  const rounds = [];
  for (let r = 0; r < (process.env.QA_DEBUG === "1" ? 1 : 20); r += 1) {
    await clearAll(tabs);
    await seedAll(tabs, { [ACH_KEY]: rawOriginal });
    const b = nextBarrier('ach-backup-race');
    await barrierRun(tabs, b, 'race', [null, null, null, null]);
    const settled = await waitUntil(async () => {
      const u = await readUnlocks(tabs[0]);
      const backup = await tabs[0].evaluate((k) => localStorage.getItem(k), ACH_BACKUP);
      const pend = await pendingAll(tabs);
      return u.length === 4 && backup === rawOriginal && pend.every((x) => x === false);
    }, 3000);
    const u = await readUnlocks(tabs[0]);
    const backup = await tabs[0].evaluate((k) => localStorage.getItem(k), ACH_BACKUP);
    const sum = await sumCounters(tabs);
    const ok = settled && u.length === 4 && backup === rawOriginal && sum.achUnlocked === 0 && sum.achHeld >= 3;
    rounds.push({ round: r + 1, ok, unlocks: u.length, backupEqualsOriginal: backup === rawOriginal, achHeld: sum.achHeld, achUnlocked: sum.achUnlocked, backupWrites: sum.backupWrites });
  }
  results.backupRace20 = {
    rounds,
    allRoundsOk: rounds.every((x) => x.ok),
    originalLostRounds: rounds.filter((x) => !x.ok).length,
    errors: errors.slice(0, 5), dbRequests: dbRequests.length,
  };
  console.log('[A5] backup race x20:', JSON.stringify({ all: results.backupRace20.allRoundsOk, lost: results.backupRace20.originalLostRounds }));
  await context.close();
}

// ═══ A6. 백업·저장 실패 후 복구 — 10라운드 (거짓 성공 안내 0) ═══════════════
{
  const { context, tabs, errors, dbRequests } = await openTabs();
  const rawOriginal = rawAchievementsFile([validUnlock('gear.rotorPerfect'), unknownUnlock]);
  const voidGrant = grantInput('void.eventHorizon', 8000);
  await Promise.all(tabs.map((p) => p.evaluate((g) => {
    window.__qaActions.load = () => {
      const f = window.__tab.loadAchievements();
      return { notice: f.notice, storage: f.storage, pendingSave: f.pendingSave, unlocks: f.unlocks.length };
    };
    window.__qaActions.grant = () => {
      const x = window.__tab.grantAchievement(g);
      return { granted: x.granted, saved: x.saved, saveState: x.saveState };
    };
  }, voidGrant)));
  const rounds = [];
  for (let r = 0; r < (process.env.QA_DEBUG === "1" ? 1 : 10); r += 1) {
    await clearAll(tabs);
    // 백업 쓰기 실패를 모든 탭에 먼저 주입한다(시드 쓰기의 storage 이벤트로 다른 탭이 먼저 백업하는 것을 막는다).
    await Promise.all(tabs.map((p) => p.evaluate((k) => { window.__qa.failKey = k; }, ACH_BACKUP)));
    await seedAll(tabs, { [ACH_KEY]: rawOriginal });
    // p0: 백업 키 쓰기 실패 상태에서 로드 → 거짓 성공 안내 금지
    if (r === 0 && process.env.QA_DEBUG === '1') console.log('[A6 dbg]', JSON.stringify(await tabs[0].evaluate(() => ({ failKey: window.__qa.failKey }))));
    let loadRes = await tabs[0].evaluate(() => window.__qaActions.load());
    // CMD-20261225-026: Web Locks 지원 환경의 읽기 경로 백업은 락 안 비동기 작업으로 보호된다.
    // 즉시 반환된 안내(확인 중)가 성공을 주장하지 않는지 확인하고, 완료 후 최종 안내를 재조회한다(같은 단언 유지).
    const immediateNotice = loadRes.notice ?? '';
    await waitUntil(async () => {
      const v = await tabs[0].evaluate(() => window.__qaActions.load());
      loadRes = v;
      return (v.notice ?? '').includes('실패') || (v.notice ?? '').includes('보존되어');
    }, 1500);
    const falseSuccessNotice = /원본은 백업에 보관(?!하지)/.test(immediateNotice) || /원본은 백업에 보관(?!하지)/.test(loadRes.notice ?? '');
    const loadFailureNotice = (loadRes.notice ?? '').includes('실패') || (loadRes.notice ?? '').includes('보존되어');
    // p1: 같은 실패 상태에서 지급 → 보류(메모리), 원본 유지
    const grantRes = await barrierGrantSingle(tabs[1]);
    await sleep(120);
    const rawWhileFail = await tabs[0].evaluate((k) => localStorage.getItem(k), ACH_KEY);
    const heldView = await tabs[1].evaluate(() => {
      const f = window.__tab.loadAchievements();
      return { storage: f.storage, pendingSave: f.pendingSave, hasVoid: f.unlocks.some((u) => u.id === 'void.eventHorizon'), notice: f.notice };
    });
    const noFalseClaim = grantRes.saved === false && grantRes.saveState === 'pending';
    const heldInMemory = heldView.storage === 'memory' && heldView.pendingSave === true && heldView.hasVoid === true;
    const originalIntact = rawWhileFail === rawOriginal;
    // 복구: 실패 해제 → backoff 재시도로 백업 저장 + 병합 커밋
    await Promise.all(tabs.map((p) => p.evaluate(() => { window.__qa.failKey = null; })));
    const recovered = await waitUntil(async () => {
      const u = await readUnlocks(tabs[0]);
      const backup = await tabs[0].evaluate((k) => localStorage.getItem(k), ACH_BACKUP);
      const pend = await pendingAll(tabs);
      return backup === rawOriginal && u.length === 2 && u.some((x) => x.id === 'void.eventHorizon') && pend.every((x) => x === false);
    }, 5000);
    const ok = loadFailureNotice && !falseSuccessNotice && noFalseClaim && heldInMemory && originalIntact && recovered;
    rounds.push({ round: r + 1, ok, loadNotice: loadRes.notice, falseSuccessNotice, grantRes, heldView: { storage: heldView.storage, pendingSave: heldView.pendingSave, hasVoid: heldView.hasVoid }, originalIntact, recovered });
  }
  results.failureRecovery10 = {
    rounds,
    allRoundsOk: rounds.every((x) => x.ok),
    falseSuccessNotices: rounds.filter((x) => x.falseSuccessNotice).length,
    errors: errors.slice(0, 5), dbRequests: dbRequests.length,
  };
  console.log('[A6] failure recovery x10:', JSON.stringify({ all: results.failureRecovery10.allRoundsOk, falseNotices: results.failureRecovery10.falseSuccessNotices }));
  await context.close();
}

async function barrierGrantSingle(page) {
  return page.evaluate(() => window.__qaActions.grant());
}

// ═══ A7. 기존 기록 저장과 업적 지급 병행 — 10라운드 ════════════════════════
{
  const { context, tabs, errors, dbRequests } = await openTabs();
  const seedRec = rawRecordsFile([validRecord('chrono', 10000), validRecord('gearknight', 20000), validRecord('void', 30000), validRecord('mirror', 40000)]);
  const gearGrant = grantInput('gear.rotorPerfect', 12000);
  const voidGrant = grantInput('void.eventHorizon', 8000);
  await Promise.all(tabs.map((p, i) => p.evaluate(({ idx, gear, voidG }) => {
    window.__qaActions.parallel = () => {
      if (idx === 0) return { kind: 'rec', r: window.__tab.submitRun({ bossId: 'chrono', mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 15000, hpLeft: 3, cycle: 1, stage: 2 }).isNewBest };
      if (idx === 1) return { kind: 'ach', g: window.__tab.grantAchievement(gear).granted };
      if (idx === 2) return { kind: 'rec', r: window.__tab.submitRun({ bossId: 'gearknight', mode: 'normal', difficulty: 'normal', outcome: 'victory', survivalMs: 25000, hpLeft: 3, cycle: 1, stage: 2 }).isNewBest };
      return { kind: 'ach', g: window.__tab.grantAchievement(voidG).granted };
    };
  }, { idx: i, gear: gearGrant, voidG: voidGrant })));
  const rounds = [];
  for (let r = 0; r < (process.env.QA_DEBUG === "1" ? 1 : 10); r += 1) {
    await clearAll(tabs);
    await seedAll(tabs, { [REC_KEY]: seedRec });
    const b = nextBarrier('parallel');
    await barrierRun(tabs, b, 'parallel', [null, null, null, null]);
    const settled = await waitUntil(async () => {
      const rec = await tabs[0].evaluate((k) => { try { return JSON.parse(localStorage.getItem(k) ?? '{}').records ?? []; } catch { return []; } }, REC_KEY);
      const by = Object.fromEntries(rec.map((x) => [x.bossId, x.survivalMs]));
      const u = await readUnlocks(tabs[0]);
      const pendA = await pendingAll(tabs);
      const pendR = await Promise.all(tabs.map((p) => p.evaluate(() => window.__tab.loadBestRecords().pendingSave)));
      return by.chrono === 15000 && by.gearknight === 25000 && u.length === 2 && pendA.every((x) => x === false) && pendR.every((x) => x === false);
    }, 3000);
    const rec = await tabs[0].evaluate((k) => { try { return JSON.parse(localStorage.getItem(k) ?? '{}').records ?? []; } catch { return []; } }, REC_KEY);
    const by = Object.fromEntries(rec.map((x) => [x.bossId, x.survivalMs]));
    const u = await readUnlocks(tabs[0]);
    const sum = await sumCounters(tabs);
    const ok = settled && by.chrono === 15000 && by.gearknight === 25000 && by.void === 30000 && by.mirror === 40000
      && u.length === 2 && sum.recUnlocked === 0 && sum.achUnlocked === 0 && sum.nestedRequests === 0;
    rounds.push({ round: r + 1, ok, recWritesHeld: sum.recHeld, recUnlocked: sum.recUnlocked, achHeld: sum.achHeld, achUnlocked: sum.achUnlocked, nested: sum.nestedRequests });
  }
  results.recordsParallel10 = {
    rounds,
    allRoundsOk: rounds.every((x) => x.ok),
    crossContaminationRounds: rounds.filter((x) => !x.ok).length,
    errors: errors.slice(0, 5), dbRequests: dbRequests.length,
  };
  console.log('[A7] records parallel x10:', JSON.stringify({ all: results.recordsParallel10.allRoundsOk, bad: results.recordsParallel10.crossContaminationRounds }));
  await context.close();
}

// ═══ A8. 락 대기 중 탭 종료/새로고침 대표 경계 ══════════════════════════════
{
  const { context, tabs, errors, dbRequests } = await openTabs();
  const rawSeed = rawAchievementsFile([validUnlock('gear.rotorPerfect', 12050)]);
  const boundary = { closeWhileWaiting: [], reloadWhileWaiting: [] };
  // (a) 다른 탭이 업적 락을 잡은 동안 대기 중 페이지를 닫는다 → 기존 데이터 손실 0
  for (let r = 0; r < (process.env.QA_DEBUG === "1" ? 1 : 5); r += 1) {
    await clearAll(tabs);
    await seedAll(tabs, { [ACH_KEY]: rawSeed });
    // p3이 락을 600ms 점유
    const holdPromise = tabs[3].evaluate(() => new Promise((resolve) => {
      window.__qaRealLockRequest('clocktower.achievements.v1', { mode: 'exclusive' }, () => new Promise((res) => {
        window.__qaHeld = true;
        setTimeout(() => { window.__qaHeld = false; res(); resolve('released'); }, 600);
      }));
    }).catch(() => {}));
    await waitUntil(() => tabs[3].evaluate(() => window.__qaHeld === true), 1000);
    // p1이 지급 → 락 대기 중
    await tabs[1].evaluate((g) => { window.__tab.grantAchievement(g); }, grantInput('void.eventHorizon', 8000));
    await sleep(40);
    await tabs[1].close(); // 대기 중 탭 종료
    await holdPromise;
    await sleep(80);
    const rawAfterClose = await tabs[0].evaluate((k) => localStorage.getItem(k), ACH_KEY);
    const intact = rawAfterClose === rawSeed;
    // 이후 정상 탭 지급은 커밋돼야 한다
    await tabs[2].evaluate((g) => { window.__tab.grantAchievement(g); }, grantInput('gear.rotorPerfect', 13000));
    const committed = await waitUntil(async () => {
      const u = await readUnlocks(tabs[0]);
      return u.find((x) => x.id === 'gear.rotorPerfect')?.metric?.value === 13000;
    }, 3000);
    boundary.closeWhileWaiting.push({ round: r + 1, ok: intact && committed, intact, committed });
    // 종료한 탭 자리는 새 페이지로 교체
    const replacement = await context.newPage();
    replacement.on('pageerror', (e) => errors.push(`repl: ${String(e).slice(0, 200)}`));
    await replacement.addInitScript(initFn, { pageId: 'p1', locksMode: 'normal', disableLocks: false });
    await replacement.goto(`http://127.0.0.1:${PORT}/harness/page.html`, { waitUntil: 'load' });
    await replacement.waitForFunction(() => window.__moduleReady === true && window.__tab && window.__qa);
    tabs[1] = replacement;
  }
  // (b) 대기 중 페이지 새로고침 → 기존 데이터 손실 0 + 새로고침 후 정상 저장 복원
  for (let r = 0; r < 3; r += 1) {
    await clearAll(tabs);
    await seedAll(tabs, { [ACH_KEY]: rawSeed });
    const holdPromise = tabs[3].evaluate(() => new Promise((resolve) => {
      window.__qaRealLockRequest('clocktower.achievements.v1', { mode: 'exclusive' }, () => new Promise((res) => {
        window.__qaHeld = true;
        setTimeout(() => { window.__qaHeld = false; res(); resolve('released'); }, 500);
      }));
    }).catch(() => {}));
    await waitUntil(() => tabs[3].evaluate(() => window.__qaHeld === true), 1000);
    await tabs[1].evaluate((g) => { window.__tab.grantAchievement(g); }, grantInput('void.eventHorizon', 8000));
    await sleep(30);
    await tabs[1].reload({ waitUntil: 'load' });
    await tabs[1].waitForFunction(() => window.__moduleReady === true && window.__tab && window.__qa);
    await holdPromise;
    await sleep(60);
    const rawAfterReload = await tabs[0].evaluate((k) => localStorage.getItem(k), ACH_KEY);
    const intact = rawAfterReload === rawSeed;
    const restored = await tabs[1].evaluate(() => window.__tab.loadAchievements().unlocks.map((u) => u.id).join(','));
    await tabs[1].evaluate((g) => { window.__tab.grantAchievement(g); }, grantInput('gear.rotorPerfect', 14000));
    const committed = await waitUntil(async () => {
      const u = await readUnlocks(tabs[0]);
      return u.find((x) => x.id === 'gear.rotorPerfect')?.metric?.value === 14000;
    }, 3000);
    boundary.reloadWhileWaiting.push({ round: r + 1, ok: intact && committed && restored === 'gear.rotorPerfect', intact, restored, committed });
  }
  results.tabCloseBoundary = {
    ...boundary,
    allOk: [...boundary.closeWhileWaiting, ...boundary.reloadWhileWaiting].every((x) => x.ok),
    existingDataLossCases: [...boundary.closeWhileWaiting, ...boundary.reloadWhileWaiting].filter((x) => !x.intact).length,
    errors: errors.slice(0, 5), dbRequests: dbRequests.length,
  };
  console.log('[A8] tab close/reload boundary:', JSON.stringify({ all: results.tabCloseBoundary.allOk, loss: results.tabCloseBoundary.existingDataLossCases }));
  await context.close();
}

// ═══ B. Web Locks 지원하지만 락 요청 실패·타임아웃 ══════════════════════════
{
  // B1: 거부(reject) — 무락 쓰기 0·보류·복구 병합
  const { context, tabs, errors, dbRequests } = await openTabs({ locksMode: 'reject' });
  const rejectVoid = grantInput('void.eventHorizon', 8000);
  await Promise.all(tabs.map((p) => p.evaluate((g) => {
    window.__qaActions.grant = () => {
      const x = window.__tab.grantAchievement(g);
      return { granted: x.granted, saved: x.saved, saveState: x.saveState, pendingSave: x.pendingSave };
    };
    window.__qaActions.view = () => {
      const f = window.__tab.loadAchievements();
      return { storage: f.storage, pendingSave: f.pendingSave, hasVoid: f.unlocks.some((u) => u.id === 'void.eventHorizon'), label: window.__tab.achievementSaveStateLabel(f) };
    };
  }, rejectVoid)));
  await clearAll(tabs);
  await seedAll(tabs, { [ACH_KEY]: rawAchievementsFile([validUnlock('gear.rotorPerfect')]) });
  const rejected = await tabs[0].evaluate(() => window.__qaActions.grant());
  await sleep(300);
  const rawAfterReject = await tabs[0].evaluate((k) => localStorage.getItem(k), ACH_KEY);
  const viewReject = await tabs[0].evaluate(() => window.__qaActions.view());
  const sumReject = await sumCounters(tabs);
  const rejectNoWrite = rawAfterReject === rawAchievementsFile([validUnlock('gear.rotorPerfect')]) && sumReject.achUnlocked === 0 && sumReject.achHeld === 0;
  // 복구: p0만 정상 모드로 바꾸고 새 지급(재시도 예산 초기화) → 병합 커밋
  await tabs[0].evaluate(() => { window.__qa.locksMode = 'normal'; });
  await tabs[0].evaluate((g) => { window.__tab.grantAchievement(g); }, grantInput('chrono.hp1RampageClear', 1));
  const rejectRecovered = await waitUntil(async () => {
    const u = await readUnlocks(tabs[0]);
    const pend = await tabs[0].evaluate(() => window.__tab.loadAchievements().pendingSave);
    return u.length === 3 && u.some((x) => x.id === 'void.eventHorizon') && pend === false;
  }, 4000);
  results.lockReject = {
    rejectedReturn: rejected,
    viewWhileRejected: viewReject,
    noUnlockedWrite: rejectNoWrite,
    lockRequests: sumReject.lockRequests,
    recoveredMerged: rejectRecovered,
    ok: rejected.saveState === 'pending' && rejected.saved === false && rejectNoWrite && viewReject.pendingSave === true && viewReject.hasVoid === true && rejectRecovered,
    errors: errors.slice(0, 5), dbRequests: dbRequests.length,
  };
  console.log('[B1] lock reject:', JSON.stringify({ ok: results.lockReject.ok, noWrite: rejectNoWrite, recovered: rejectRecovered }));
  await context.close();

  // B2: 타임아웃(부여되지 않음, AbortSignal로만 종료) — 무락 쓰기 0·유한 재시도·복구
  const bt = await openTabs({ locksMode: 'timeout' });
  const timeoutGear = grantInput('gear.rotorPerfect', 12000);
  await Promise.all(bt.tabs.map((p) => p.evaluate((g) => {
    window.__qaActions.grant = () => {
      const x = window.__tab.grantAchievement(g);
      return { granted: x.granted, saved: x.saved, saveState: x.saveState };
    };
  }, timeoutGear)));
  await clearAll(bt.tabs);
  const timedOut = await bt.tabs[0].evaluate(() => window.__qaActions.grant());
  await sleep(1400); // 1000ms 타임아웃 + 첫 backoff
  const rawAfterTimeout = await bt.tabs[0].evaluate((k) => localStorage.getItem(k), ACH_KEY);
  const sumTimeout = await sumCounters(bt.tabs);
  const viewTimeout = await bt.tabs[0].evaluate(() => {
    const f = window.__tab.loadAchievements();
    return { storage: f.storage, pendingSave: f.pendingSave, unlocks: f.unlocks.length, label: window.__tab.achievementSaveStateLabel(f) };
  });
  const timeoutNoWrite = rawAfterTimeout === null && sumTimeout.achUnlocked === 0;
  const boundedRequests = sumTimeout.lockRequests <= 6;
  await bt.tabs[0].evaluate(() => { window.__qa.locksMode = 'normal'; });
  const timeoutRecovered = await waitUntil(async () => {
    const u = await readUnlocks(bt.tabs[0]);
    const pend = await bt.tabs[0].evaluate(() => window.__tab.loadAchievements().pendingSave);
    return u.length === 1 && u[0].metric.value === 12000 && pend === false;
  }, 5000);
  results.lockTimeout = {
    timeoutReturn: timedOut,
    viewWhileTimedOut: viewTimeout,
    noUnlockedWrite: timeoutNoWrite,
    lockRequestsDuringWait: sumTimeout.lockRequests,
    boundedRequests,
    recovered: timeoutRecovered,
    ok: timedOut.saveState === 'pending' && timedOut.saved === false && timeoutNoWrite && boundedRequests && viewTimeout.pendingSave === true && viewTimeout.unlocks === 1 && timeoutRecovered,
    errors: bt.errors.slice(0, 5), dbRequests: bt.dbRequests.length,
  };
  console.log('[B2] lock timeout:', JSON.stringify({ ok: results.lockTimeout.ok, noWrite: timeoutNoWrite, reqs: sumTimeout.lockRequests, recovered: timeoutRecovered }));
  await bt.context.close();
}

// ═══ C. Web Locks 미지원 — 기존 동기 폴백 계약(완전 안전 주장 안 함) ════════
{
  const { context, tabs, errors, dbRequests } = await openTabs({ disableLocks: true });
  await Promise.all(tabs.map((p, i) => p.evaluate((g) => {
    window.__qaActions.grant = () => {
      const x = window.__tab.grantAchievement(g);
      return { granted: x.granted, saved: x.saved, saveState: x.saveState };
    };
  }, grantInput('gear.rotorPerfect', 12000))));
  // C1: 단일 페이지 폴백 계약 — 즉시 동기 저장·saved
  await clearAll(tabs);
  const single = await tabs[0].evaluate(() => window.__qaActions.grant());
  const rawSingle = await readUnlocks(tabs[0]);
  const fallbackImmediate = single.saved === true && single.saveState === 'saved' && rawSingle.length === 1 && rawSingle[0].id === 'gear.rotorPerfect';
  // C2: 4페이지 동시 경합 실측(기존 best-effort 폴백 한계 — 기록만, 완전 안전 주장 금지)
  const ids = ['gear.rotorPerfect', 'void.eventHorizon', 'chrono.hp1RampageClear', 'chrono.cycle12.cleared'];
  await Promise.all(tabs.map((p, i) => p.evaluate((g) => { window.__qaActions.grantDiff = () => window.__tab.grantAchievement(g); }, grantInput(ids[i], 8000))));
  const rounds = [];
  for (let r = 0; r < (process.env.QA_DEBUG === "1" ? 1 : 5); r += 1) {
    await clearAll(tabs);
    const b = nextBarrier('nolocks');
    await barrierRun(tabs, b, 'grantDiff', [null, null, null, null]);
    await sleep(40);
    const u = await readUnlocks(tabs[0]);
    rounds.push({ round: r + 1, retained: u.length, ids: u.map((x) => x.id).sort() });
  }
  results.noWebLocks = {
    hasLocks: (await sumCounters(tabs)).hasLocks,
    fallbackImmediateSave: fallbackImmediate,
    concurrentRounds: rounds,
    concurrentAllFourRetainedRounds: rounds.filter((x) => x.retained === 4).length,
    note: 'Web Locks 미지원 환경은 기존 동기 폴백(best-effort) 계약만 확인했으며 동시 저장 완전 안전성을 주장하지 않는다.',
    ok: fallbackImmediate && (await sumCounters(tabs)).hasLocks === false,
    errors: errors.slice(0, 5), dbRequests: dbRequests.length,
  };
  console.log('[C] no Web Locks:', JSON.stringify({ fallback: fallbackImmediate, concurrentAll4: results.noWebLocks.concurrentAllFourRetainedRounds, rounds: rounds.map((x) => x.retained) }));
  await context.close();
}

results.summary = {
  different30AllOk: results.different30.allRoundsOk === true,
  metricRace30AllOk: results.metricRace30.maxPreservedRounds === 30,
  mixed20AllOk: results.mixed20.allRoundsOk === true,
  firstUnlockedAt10AllOk: results.firstUnlockedAt10.allRoundsOk === true,
  backupRace20AllOk: results.backupRace20.allRoundsOk === true,
  failureRecovery10AllOk: results.failureRecovery10.allRoundsOk === true && results.failureRecovery10.falseSuccessNotices === 0,
  recordsParallel10AllOk: results.recordsParallel10.allRoundsOk === true,
  tabCloseBoundaryAllOk: results.tabCloseBoundary.allOk === true && results.tabCloseBoundary.existingDataLossCases === 0,
  lockRejectOk: results.lockReject.ok === true,
  lockTimeoutOk: results.lockTimeout.ok === true,
  noWebLocksFallbackOk: results.noWebLocks.ok === true,
  allErrorsZero: [results.different30, results.metricRace30, results.mixed20, results.firstUnlockedAt10, results.backupRace20, results.failureRecovery10, results.recordsParallel10, results.tabCloseBoundary, results.lockReject, results.lockTimeout, results.noWebLocks].every((r) => (r.errors ?? []).length === 0),
  dbRequestsZero: [results.different30, results.metricRace30, results.mixed20, results.firstUnlockedAt10, results.backupRace20, results.failureRecovery10, results.recordsParallel10, results.tabCloseBoundary, results.lockReject, results.lockTimeout, results.noWebLocks].every((r) => (r.dbRequests ?? 0) === 0),
};
results.summary.allPass = Object.entries(results.summary).filter(([k]) => k !== 'allPass').every(([, v]) => v === true);

await mkdir(OUT, { recursive: true });
await writeFile(join(OUT, 'multitab.json'), JSON.stringify(results, null, 2));
console.log('wrote', join(OUT, 'multitab.json'), JSON.stringify(results.summary));
await browser.close();
server.close();
