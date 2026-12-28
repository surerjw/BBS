/**
 * CMD-20261225-025 P0 — Beta 6.4.0(`f8c1fd3`) 및 CMD-024 후보(`6a70804`) 양쪽에서 업적 다중 탭 경합 재현 고정.
 *
 * 실행:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   QA_PORT=4692 node scripts/commonFixesCmd025P0Repro.mjs
 *
 * - `git show <commit>:src/lib/achievements.ts` 로 두 시점의 원본을 그대로 꺼내 각각 브라우저용으로 번들한다.
 * - 같은 브라우저 컨텍스트의 실제 독립 페이지 4개가 실제 localStorage 를 공유하고 BroadcastChannel 배리어로 동시 출발한다.
 * - 시나리오: (A) 서로 다른 업적 4개 동시 지급 10라운드 / (B) 동일 업적 최고 지표 경쟁 10라운드.
 * - 결과: docs/data/achievement-integrity-cmd025/p0/ach-repro-before.json
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4692);
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'achievement-integrity-cmd025', 'p0');
const HARNESS_DIR = join(process.cwd(), '.tmp-test', 'cmd025-p0');
const ACH_KEY = 'clocktower.achievements.v1';

const TARGETS = [
  { id: 'beta640', commit: 'f8c1fd3', label: 'Beta 6.4.0 (f8c1fd3)' },
  { id: 'cmd024', commit: '6a70804', label: 'CMD-024 후보 (6a70804)' },
];

await rm(HARNESS_DIR, { recursive: true, force: true });
mkdirSync(HARNESS_DIR, { recursive: true });

for (const target of TARGETS) {
  const dir = join(HARNESS_DIR, target.id);
  mkdirSync(dir, { recursive: true });
  const source = execFileSync('git', ['show', `${target.commit}:src/lib/achievements.ts`], { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 });
  await writeFile(join(dir, 'achievements.ts'), source);
  await writeFile(join(dir, 'entry.ts'), `export * from './achievements';\n`);
  execFileSync(join(process.cwd(), 'node_modules', '.bin', 'esbuild'), [
    join(dir, 'entry.ts'), '--bundle', '--platform=browser', '--format=esm',
    `--outfile=${join(dir, 'bundle.mjs')}`, '--log-level=error',
  ], { stdio: 'inherit' });
  if (!existsSync(join(dir, 'bundle.mjs'))) throw new Error(`번들 실패: ${target.id}`);
  await writeFile(join(dir, 'page.html'), `<!doctype html><html><head><meta charset="utf-8"><title>cmd025 p0 ${target.id}</title></head><body><script type="module">
import * as tab from '/harness/${target.id}/bundle.mjs';
window.__tab = tab;
window.__moduleReady = true;
</script></body></html>`);
}

function startServer() {
  const server = createServer((req, res) => {
    const url = (req.url ?? '/').split('?')[0];
    if (url.startsWith('/harness/')) {
      const rel = url.slice('/harness/'.length).replace(/\.\./g, '');
      const file = join(HARNESS_DIR, rel);
      readFile(file).then((d) => {
        const type = url.endsWith('.html') ? 'text/html; charset=utf-8' : 'text/javascript; charset=utf-8';
        res.writeHead(200, { 'content-type': type });
        res.end(d);
      }).catch(() => { res.writeHead(404); res.end(); });
      return;
    }
    res.writeHead(404); res.end();
  });
  return new Promise((r) => server.listen(PORT, '127.0.0.1', () => r(server)));
}

function initFn({ pageId }) {
  const qa = { page: pageId, writes: 0, barriers: new Map() };
  window.__qa = qa;
  const origSet = Storage.prototype.setItem;
  window.__qaRawSet = (k, v) => origSet.call(localStorage, k, v);
  Storage.prototype.setItem = function (k, v) {
    if (k === 'clocktower.achievements.v1') qa.writes += 1;
    return origSet.call(this, k, v);
  };
  const bc = new BroadcastChannel('cmd025-p0-barrier');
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

async function openTabs(targetId) {
  const context = await browser.newContext({ viewport: { width: 800, height: 600 } });
  const errors = [];
  const tabs = [];
  for (let i = 0; i < 4; i += 1) {
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(`p${i}: ${String(e).slice(0, 200)}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`p${i}: ${m.text().slice(0, 200)}`); });
    await page.addInitScript(initFn, { pageId: `p${i}` });
    await page.goto(`http://127.0.0.1:${PORT}/harness/${targetId}/page.html`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__moduleReady === true && window.__tab && window.__qa);
    tabs.push(page);
  }
  return { context, tabs, errors };
}

async function clearAll(tabs) {
  await tabs[0].evaluate(() => localStorage.clear());
  await Promise.all(tabs.map((p) => p.evaluate(() => { if (window.__tab.resetAchievementCache) window.__tab.resetAchievementCache(); }).catch(() => {})));
}

function validUnlock(id, value = 10000) {
  return {
    id, bossId: id.startsWith('gear') ? 'gearknight' : id.startsWith('void') ? 'void' : 'chrono',
    difficulty: 'impossible', unlockedAt: '2026-12-27T00:00:00.000Z', firstUnlockedAt: '2026-12-27T00:00:00.000Z',
    metric: { key: id === 'gear.rotorPerfect' ? 'rotorInsideMs' : id === 'void.eventHorizon' ? 'voidBandHoldMs' : id === 'chrono.hp1RampageClear' ? 'hpAtRampageEntry' : 'cycle12SurvivalMs', value, threshold: 10000 },
    run: { survivalMs: 120000, cycle: 1, stage: 4, outcome: 'victory' }, schemaVersion: 1,
  };
}
const rawAchievementsFile = (unlocks) => JSON.stringify({ schemaVersion: 1, updatedAt: '2026-12-27T00:00:00.000Z', unlocks });

const GRANTS = [
  { id: 'gear.rotorPerfect', bossId: 'gearknight', difficulty: 'impossible', metric: { key: 'rotorInsideMs', value: 12000, threshold: 10000 }, run: { survivalMs: 120000, cycle: 1, stage: 4, outcome: 'victory' } },
  { id: 'void.eventHorizon', bossId: 'void', difficulty: 'impossible', metric: { key: 'voidBandHoldMs', value: 8000, threshold: 7500 }, run: { survivalMs: 130000, cycle: 1, stage: 4, outcome: 'victory' } },
  { id: 'chrono.hp1RampageClear', bossId: 'chrono', difficulty: 'impossible', metric: { key: 'hpAtRampageEntry', value: 1, threshold: 1 }, run: { survivalMs: 200000, cycle: 1, stage: 4, outcome: 'victory' } },
  { id: 'chrono.cycle12.cleared', bossId: 'chrono', difficulty: 'impossible', metric: { key: 'cycle12SurvivalMs', value: 534000, threshold: 12 }, run: { survivalMs: 534000, cycle: 12, stage: 4, outcome: 'victory' } },
];

const results = { generatedAt: new Date().toISOString(), method: 'actual independent 4 browser pages, shared localStorage, BroadcastChannel barrier' };

for (const target of TARGETS) {
  // (A) 서로 다른 업적 4개 동시 지급 10라운드
  {
    const { context, tabs, errors } = await openTabs(target.id);
    await Promise.all(tabs.map((p, i) => p.evaluate((g) => {
      window.__qaActions.grant = () => window.__tab.grantAchievement(g);
    }, GRANTS[i])));
    const rounds = [];
    for (let r = 0; r < 10; r += 1) {
      await clearAll(tabs);
      const b = nextBarrier('ach-diff');
      await Promise.all(tabs.map((p) => p.evaluate(({ id }) => window.__qaBarrierRun(id, 'grant', null), { id: b })));
      await sleep(60);
      const raw = await tabs[0].evaluate((k) => localStorage.getItem(k), ACH_KEY);
      let ids = [];
      try { ids = (JSON.parse(raw).unlocks ?? []).map((u) => u.id); } catch { /* noop */ }
      const writes = await Promise.all(tabs.map((p) => p.evaluate(() => window.__qa.writes)));
      rounds.push({ round: r + 1, retained: ids.length, ids: ids.sort(), writes });
    }
    results[target.id] = {
      label: target.label,
      commit: target.commit,
      differentAchievements: {
        rounds,
        allFourRetainedRounds: rounds.filter((x) => x.retained === 4).length,
        roundsWithLoss: rounds.filter((x) => x.retained < 4).length,
        minRetained: Math.min(...rounds.map((x) => x.retained)),
        maxRetained: Math.max(...rounds.map((x) => x.retained)),
      },
      errors: errors.slice(0, 5),
    };
    console.log(`[${target.id}] different achievements: all4=${results[target.id].differentAchievements.allFourRetainedRounds}/10 lossRounds=${results[target.id].differentAchievements.roundsWithLoss}`);
    await context.close();
  }
  // (B) 동일 업적 최고 지표 경쟁 10라운드
  {
    const { context, tabs, errors } = await openTabs(target.id);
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
      await tabs[0].evaluate(({ key, val }) => window.__qaRawSet(key, val), { key: ACH_KEY, val: rawAchievementsFile([validUnlock('gear.rotorPerfect', 10000)]) });
      await Promise.all(tabs.map((p) => p.evaluate(() => { if (window.__tab.resetAchievementCache) window.__tab.resetAchievementCache(); })));
      const b = nextBarrier('ach-metric');
      await Promise.all(tabs.map((p) => p.evaluate(({ id }) => window.__qaBarrierRun(id, 'improve', null), { id: b })));
      await sleep(60);
      const raw = await tabs[0].evaluate((k) => localStorage.getItem(k), ACH_KEY);
      let storedValue = null;
      try { storedValue = (JSON.parse(raw).unlocks ?? []).find((u) => u.id === 'gear.rotorPerfect')?.metric?.value ?? null; } catch { /* noop */ }
      rounds.push({ round: r + 1, storedValue, maxPreserved: storedValue === 14000 });
    }
    results[target.id].metricRace = {
      rounds,
      maxPreservedRounds: rounds.filter((x) => x.maxPreserved).length,
      lossRounds: rounds.filter((x) => !x.maxPreserved).length,
      values: rounds.map((x) => x.storedValue),
    };
    results[target.id].errors = [...results[target.id].errors, ...errors.slice(0, 5)];
    console.log(`[${target.id}] metric race: maxPreserved=${results[target.id].metricRace.maxPreservedRounds}/10 values=${results[target.id].metricRace.values.join(',')}`);
    await context.close();
  }
}

results.summary = {
  beta640LossRoundsDifferent: results.beta640.differentAchievements.roundsWithLoss,
  beta640LossRoundsMetric: results.beta640.metricRace.lossRounds,
  cmd024LossRoundsDifferent: results.cmd024.differentAchievements.roundsWithLoss,
  cmd024LossRoundsMetric: results.cmd024.metricRace.lossRounds,
  reproducedOnBoth: results.beta640.differentAchievements.roundsWithLoss > 0
    && results.beta640.metricRace.lossRounds > 0
    && results.cmd024.differentAchievements.roundsWithLoss > 0
    && results.cmd024.metricRace.lossRounds > 0,
};

await mkdir(OUT, { recursive: true });
await writeFile(join(OUT, 'ach-repro-before.json'), JSON.stringify(results, null, 2));
console.log('wrote', join(OUT, 'ach-repro-before.json'), JSON.stringify(results.summary));
await browser.close();
server.close();
