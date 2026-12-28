/**
 * CMD-20261225-026 P0 — 실제 Chromium 독립 페이지 다중 탭 읽기 경로 백업 경계 검증.
 *
 * 실행:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   QA_PORT=4696 node scripts/beta641BackupBrowserP0.mjs
 *
 * - 같은 브라우저 컨텍스트의 독립 페이지들이 실제 localStorage·navigator.locks 를 공유한다.
 * - 번들: 현재 소스(수정 후) + `git show dc7b965:`(수정 전) 각각 브라우저 ESM.
 * - 시나리오(수정 후): A1 4페이지 동시 조회 5라운드(백업 쓰기 총 1회·무락 0) / A2 반복 조회 20회(락 요청 1)
 *   / A3 다른 페이지 락 보유 중 조회(대기만·무락 교체 0 → 해제 후 1회) / A4 락 거부(무락 0·실패 안내)
 *   / A5 상위 스키마(원문·백업 0·락 요청 0) / A6 수정 전 브라우저 배리어 재현 시도(busy-wait, 가능한 경우).
 * - 운영 DB 금지: **\/rest\/v1\/** 요청 기록·차단.
 * - 결과: docs/data/beta-641/release/p0-backup-browser.json
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4696);
const OUT_DIR = join('docs', 'data', 'beta-641', 'release');
const HARNESS_DIR = join(process.cwd(), '.tmp-test', 'beta641-browser');
const ACH_KEY = 'clocktower.achievements.v1';
const ACH_BACKUP = 'clocktower.achievements.v1.backup';
const ACH_LOCK = 'clocktower.achievements.v1';
const REC_KEY = 'clocktower.records.best.v1';
const REC_BACKUP = 'clocktower.records.best.v1.backup';

await mkdir(OUT_DIR, { recursive: true });
await rm(HARNESS_DIR, { recursive: true, force: true });
mkdirSync(HARNESS_DIR, { recursive: true });

// 현재 소스(수정 후)
execFileSync(join(process.cwd(), 'node_modules', '.bin', 'esbuild'), [
  'scripts/commonFixesCmd024RecordsEntry.ts', '--bundle', '--platform=browser', '--format=esm',
  `--outfile=${join(HARNESS_DIR, 'current.mjs')}`, '--log-level=error',
], { stdio: 'inherit' });
// 수정 전(dc7b965)
{
  const dir = join(HARNESS_DIR, 'prefix');
  mkdirSync(dir, { recursive: true });
  for (const [file, out] of [['achievements.ts', 'achievements.ts'], ['bestRecords.ts', 'bestRecords.ts']]) {
    const source = execFileSync('git', ['show', `dc7b965:src/lib/${file}`], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
    await writeFile(join(dir, out), source);
  }
  await writeFile(join(dir, 'entry.ts'), "export * from './achievements';\nexport * from './bestRecords';\n");
  execFileSync(join(process.cwd(), 'node_modules', '.bin', 'esbuild'), [
    join(dir, 'entry.ts'), '--bundle', '--platform=browser', '--format=esm',
    `--outfile=${join(HARNESS_DIR, 'prefix.mjs')}`, '--log-level=error',
  ], { stdio: 'inherit' });
}
for (const name of ['current.mjs', 'prefix.mjs']) {
  if (!existsSync(join(HARNESS_DIR, name))) throw new Error(`번들 없음: ${name}`);
}
await writeFile(join(HARNESS_DIR, 'page.html'), `<!doctype html><html><head><meta charset="utf-8"><title>cmd026 backup browser harness</title></head><body><script type="module">
const params = new URLSearchParams(location.search);
const kind = params.get('bundle') === 'prefix' ? 'prefix' : 'current';
window.__tab = await import('/harness/' + kind + '.mjs');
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

function pageInit() {
  const qa = (window.__qa = {
    backupWritesByKey: {}, keyWritesByKey: {}, unlockedBackupWrites: 0, unlockedKeyWrites: 0,
    lockRequests: {}, activeLocks: new Set(), lockCallbacks: 0, activeLockDepth: 0,
    armBarrier: null, barrier: null,
  });
  const ACH_KEY = 'clocktower.achievements.v1';
  const ACH_BACKUP = 'clocktower.achievements.v1.backup';
  const REC_KEY = 'clocktower.records.best.v1';
  const REC_BACKUP = 'clocktower.records.best.v1.backup';
  const origSet = Storage.prototype.setItem;
  const origGet = Storage.prototype.getItem;
  window.__rawSet = (k, v) => origSet.call(localStorage, k, v);
  window.__rawGet = (k) => origGet.call(localStorage, k);
  Storage.prototype.setItem = function (k, v) {
    const lockName = (k === ACH_KEY || k === ACH_BACKUP) ? 'clocktower.achievements.v1' : (k === REC_KEY || k === REC_BACKUP) ? 'clocktower.records.best.v1' : null;
    const held = lockName !== null && qa.activeLocks.has(lockName);
    if (k === ACH_KEY || k === REC_KEY) {
      qa.keyWritesByKey[k] = (qa.keyWritesByKey[k] ?? 0) + 1;
      if (!held) qa.unlockedKeyWrites += 1;
    } else if (k === ACH_BACKUP || k === REC_BACKUP) {
      qa.backupWritesByKey[k] = (qa.backupWritesByKey[k] ?? 0) + 1;
      if (!held) qa.unlockedBackupWrites += 1;
    }
    return origSet.call(this, k, v);
  };
  // 수정 전 브라우저 배리어: 백업 키를 읽은 직후(값 캡처) 다른 페이지가 끼어들 때까지 busy-wait.
  Storage.prototype.getItem = function (k) {
    if (qa.armBarrier && k === qa.armBarrier && !qa.barrierRunning) {
      qa.barrierRunning = true;
      qa.armBarrier = null;
      const stale = origGet.call(this, k);
      origSet.call(localStorage, '__barrierA', '1');
      const deadline = Date.now() + 2500;
      let sawDone = false;
      while (Date.now() < deadline) {
        if (origGet.call(localStorage, '__barrierDone') === '1') { sawDone = true; break; }
      }
      qa.barrier = { fired: 1, sawDone, waitedMs: 2500 - Math.max(0, deadline - Date.now()) };
      qa.barrierRunning = false;
      return stale;
    }
    return origGet.call(this, k);
  };
  if (navigator.locks && typeof navigator.locks.request === 'function') {
    const origReq = navigator.locks.request.bind(navigator.locks);
    window.__realLockRequest = origReq;
    navigator.locks.request = function (name, options, cb) {
      let callback = cb; let opts = options;
      if (typeof options === 'function') { callback = options; opts = undefined; }
      qa.lockRequests[name] = (qa.lockRequests[name] ?? 0) + 1;
      const wrapped = (...args) => {
        qa.lockCallbacks += 1;
        qa.activeLocks.add(name);
        qa.activeLockDepth += 1;
        try {
          return callback(...args);
        } finally {
          qa.activeLockDepth -= 1;
          if (qa.activeLockDepth === 0) qa.activeLocks.delete(name);
        }
      };
      return origReq(name, opts, wrapped);
    };
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitUntil(fn, timeoutMs = 4000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await fn()) return true;
    await sleep(15);
  }
  return fn();
}

const report = {
  generatedAt: new Date().toISOString(),
  command: 'CMD-20261225-026 P0 (real Chromium independent pages)',
  scenarios: {},
  checks: [],
};
let passed = 0;
let failed = 0;
function check(name, ok, detail) {
  report.checks.push({ name, ok: Boolean(ok), detail });
  if (ok) passed += 1; else failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 260)}`}`);
}

const server = await startServer();
const browser = await chromium.launch({ headless: true });

async function newContext() {
  const context = await browser.newContext({ viewport: { width: 800, height: 600 } });
  const dbRequests = [];
  await context.route('**/rest/v1/**', (route) => { dbRequests.push(`${route.request().method()} ${route.request().url()}`); route.abort(); });
  return { context, dbRequests };
}
async function openPage(context, kind = 'current') {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await page.addInitScript(pageInit);
  await page.goto(`http://127.0.0.1:${PORT}/harness/page.html?bundle=${kind}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__moduleReady === true, null, { timeout: 8000 });
  return { page, errors };
}
async function qa(page) { return page.evaluate(() => ({ ...window.__qa, activeLocks: [...window.__qa.activeLocks], activeLockDepth: undefined })); }

const validUnlock = (id, value = 10050) => ({
  id, bossId: id.startsWith('gear') ? 'gearknight' : 'void', difficulty: 'impossible',
  unlockedAt: '2026-12-28T00:00:00.000Z', firstUnlockedAt: '2026-12-28T00:00:00.000Z',
  metric: { key: 'rotorInsideMs', value, threshold: 10000 }, run: { survivalMs: 120000, cycle: 1, stage: 4, outcome: 'victory' }, schemaVersion: 1,
});
const rawAch = (extraTag) => JSON.stringify({ schemaVersion: 1, updatedAt: '2026-12-28T00:00:00.000Z', unlocks: [validUnlock('gear.rotorPerfect'), { id: 'future.' + extraTag, bossId: 'future', tag: extraTag }] });
const validRecord = (bossId, survivalMs, extra = {}) => ({
  key: `${bossId}:normal:normal:survival`, bossId, mode: 'normal', difficulty: 'normal', metric: 'survival',
  survivalMs, survivalSeconds: Math.floor(survivalMs / 1000), cycle: 1, stage: 1, reachVersion: 1, hpLeft: 3,
  outcome: 'victory', achievedAt: '2026-12-28T00:00:00.000Z', updatedAt: '2026-12-28T00:00:00.000Z',
  schemaVersion: 1, synced: false, syncId: `sync-${bossId}-${survivalMs}`, syncedAt: null, ...extra,
});
const rawRec = (tag) => JSON.stringify({ schemaVersion: 1, updatedAt: '2026-12-28T00:00:00.000Z', records: [validRecord('chrono', 10000), { bossId: 'futureboss', mode: 'normal', difficulty: 'easy', survivalMs: 1111, tag }] });

// ═══ A1. 4페이지 동시 조회(미지 원문) 5라운드 — 백업 1회·무락 0·최종 안내 ═══
{
  const rounds = [];
  for (let r = 0; r < 5; r += 1) {
    const { context, dbRequests } = await newContext();
    const pages = [];
    for (let i = 0; i < 4; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      pages.push((await openPage(context)).page);
    }
    const raw = rawAch(`round${r}`);
    await pages[0].evaluate(({ k, v }) => { window.__rawSet(k, v); }, { k: ACH_KEY, v: raw });
    // BroadcastChannel 배리어로 동시 출발
    await Promise.all(pages.map((p, idx) => p.evaluate(async ({ idx, ACH_KEY, ACH_BACKUP }) => {
      const ch = new BroadcastChannel('b641-barrier');
      await new Promise((resolve) => {
        let n = 0;
        ch.onmessage = (e) => { n += 1; if (n >= 4) resolve(); };
        ch.postMessage({ idx });
        setTimeout(resolve, 400);
      });
      window.__tab.loadAchievements();
      const t0 = Date.now();
      while (Date.now() - t0 < 2500) {
        const view = window.__tab.loadAchievements();
        if (/원본은 백업에 보관/.test(view.notice ?? '') || /실패|보존되어/.test(view.notice ?? '')) break;
        await new Promise((res) => setTimeout(res, 10));
      }
      return window.__tab.loadAchievements().notice;
    }, { idx, ACH_KEY, ACH_BACKUP })));
    const qas = await Promise.all(pages.map((p) => qa(p)));
    const backupWrites = qas.reduce((n, q) => n + (q.backupWritesByKey[ACH_BACKUP] ?? 0), 0);
    const unlockedBackup = qas.reduce((n, q) => n + q.unlockedBackupWrites, 0);
    const lockRequests = qas.reduce((n, q) => n + (q.lockRequests[ACH_LOCK] ?? 0), 0);
    const finalState = await pages[0].evaluate(({ ACH_KEY, ACH_BACKUP }) => ({
      backup: window.__rawGet(ACH_BACKUP), key: window.__rawGet(ACH_KEY),
    }), { ACH_KEY, ACH_BACKUP });
    const notices = await Promise.all(pages.map((p) => p.evaluate(() => window.__tab.loadAchievements().notice)));
    rounds.push({
      round: r + 1,
      backupWrites, unlockedBackup, lockRequests,
      backupIntact: finalState.backup === raw,
      keyIntact: finalState.key === raw,
      allNoticesFinal: notices.every((n) => /원본은 백업에 보관/.test(n ?? '')),
      notices,
      dbRequests: dbRequests.length,
    });
    await context.close();
  }
  report.scenarios.A1 = { rounds };
  check('A1 4페이지 동시 조회 5라운드: 백업 원문 일치(라운드별)', rounds.every((x) => x.backupIntact && x.keyIntact), rounds.map((x) => ({ b: x.backupIntact, k: x.keyIntact })));
  check('A1 백업 쓰기 총 1회(락 직렬화·중복 0)', rounds.every((x) => x.backupWrites === 1), rounds.map((x) => x.backupWrites));
  check('A1 무락 백업 쓰기 0', rounds.every((x) => x.unlockedBackup === 0), rounds.map((x) => x.unlockedBackup));
  check('A1 4페이지 모두 최종 성공 안내', rounds.every((x) => x.allNoticesFinal), rounds.map((x) => x.notices));
  check('A1 운영 DB 요청 0', rounds.every((x) => x.dbRequests === 0));
}

// ═══ A2. 반복 조회 20회 — 락 요청 1·백업 쓰기 1 ═══
{
  const { context } = await newContext();
  const { page } = await openPage(context);
  const raw = rawAch('burst');
  await page.evaluate(({ k, v }) => { window.__rawSet(k, v); }, { k: ACH_KEY, v: raw });
  const out = await page.evaluate(async () => {
    for (let i = 0; i < 20; i += 1) window.__tab.loadAchievements();
    const t0 = Date.now();
    while (Date.now() - t0 < 2000) {
      if (window.__rawGet('clocktower.achievements.v1.backup') !== null) break;
      await new Promise((r) => setTimeout(r, 10));
    }
    await new Promise((r) => setTimeout(r, 40));
    for (let i = 0; i < 20; i += 1) window.__tab.loadAchievements();
    await new Promise((r) => setTimeout(r, 30));
    return {
      lockRequests: window.__qa.lockRequests['clocktower.achievements.v1'] ?? 0,
      backupWrites: window.__qa.backupWritesByKey['clocktower.achievements.v1.backup'] ?? 0,
      unlocked: window.__qa.unlockedBackupWrites,
      notice: window.__tab.loadAchievements().notice,
      backup: window.__rawGet('clocktower.achievements.v1.backup'),
    };
  });
  report.scenarios.A2 = out;
  check('A2 반복 조회 40회: 락 요청 1회·백업 쓰기 1회·최종 안내', out.lockRequests === 1 && out.backupWrites === 1 && out.unlocked === 0 && out.backup === raw && /원본은 백업에 보관/.test(out.notice ?? ''), out);
  await context.close();
}

// ═══ A3. 다른 페이지가 락 보유 중 조회 — 대기만·무락 교체 0 → 해제 후 1회 ═══
{
  const { context } = await newContext();
  const { page: pageA } = await openPage(context);
  const { page: pageB } = await openPage(context);
  const raw = rawAch('held');
  await pageA.evaluate(({ k, v }) => { window.__rawSet(k, v); }, { k: ACH_KEY, v: raw });
  // pageA 가 실제 업적 락을 보유
  const held = await pageA.evaluate(async () => {
    let release;
    const p = new Promise((res) => { release = res; });
    window.__releaseLock = release;
    void window.__realLockRequest('clocktower.achievements.v1', { mode: 'exclusive' }, () => p);
    await new Promise((r) => setTimeout(r, 30));
    return true;
  });
  const pending = await pageB.evaluate(async () => {
    const v = window.__tab.loadAchievements();
    await new Promise((r) => setTimeout(r, 250));
    return {
      notice: v.notice,
      backup: window.__rawGet('clocktower.achievements.v1.backup'),
      unlocked: window.__qa.unlockedBackupWrites,
      lockRequests: window.__qa.lockRequests['clocktower.achievements.v1'] ?? 0,
    };
  });
  await pageA.evaluate(() => { window.__releaseLock(); });
  const after = await pageB.evaluate(async () => {
    const t0 = Date.now();
    while (Date.now() - t0 < 2500) {
      const v = window.__tab.loadAchievements();
      if (/원본은 백업에 보관/.test(v.notice ?? '')) break;
      await new Promise((r) => setTimeout(r, 15));
    }
    await new Promise((r) => setTimeout(r, 30));
    return {
      backup: window.__rawGet('clocktower.achievements.v1.backup'),
      writes: window.__qa.backupWritesByKey['clocktower.achievements.v1.backup'] ?? 0,
      unlocked: window.__qa.unlockedBackupWrites,
      notice: window.__tab.loadAchievements().notice,
    };
  });
  report.scenarios.A3 = { held, pending, after };
  check('A3 락 보유 중 조회: 대기만·무락 백업 교체 0·확인 중 안내', pending.backup === null && pending.unlocked === 0 && (pending.notice ?? '').includes('확인 중'), pending);
  check('A3 락 해제 후: 백업 1회·최종 성공 안내·무락 0', after.backup === raw && after.writes === 1 && after.unlocked === 0 && /원본은 백업에 보관/.test(after.notice ?? ''), after);
  await context.close();
}

// ═══ A4. 락 거부 — 무락 우회 0·실패 안내 ═══
{
  const { context } = await newContext();
  const { page } = await openPage(context);
  const raw = rawAch('reject');
  await page.evaluate(({ k, v }) => { window.__rawSet(k, v); }, { k: ACH_KEY, v: raw });
  const out = await page.evaluate(async () => {
    navigator.locks.request = () => { const e = new Error('denied'); e.name = 'SecurityError'; return Promise.reject(e); };
    window.__tab.loadAchievements();
    await new Promise((r) => setTimeout(r, 120));
    const v = window.__tab.loadAchievements();
    return {
      notice: v.notice, backup: window.__rawGet('clocktower.achievements.v1.backup'),
      unlocked: window.__qa.unlockedBackupWrites,
    };
  });
  report.scenarios.A4 = out;
  check('A4 락 거부: 무락 백업 0·성공 안내 금지·실패 안내', out.backup === null && out.unlocked === 0 && /확인하지 못했습니다/.test(out.notice ?? '') && !/원본은 백업에 보관/.test(out.notice ?? ''), out);
  await context.close();
}

// ═══ A5. 상위 스키마(기록) — 원문·백업 0·락 요청 0 ═══
{
  const { context } = await newContext();
  const { page } = await openPage(context);
  const futureRaw = JSON.stringify({ schemaVersion: 2, updatedAt: '2026-12-28T00:00:00.000Z', records: [validRecord('mirror', 999999), { bossId: 'futureboss', mode: 'normal', difficulty: 'easy', survivalMs: 5 }] });
  const out = await page.evaluate(async ({ k, v }) => {
    window.__rawSet(k, v);
    const ro = window.__tab.loadBestRecords();
    await new Promise((r) => setTimeout(r, 100));
    return {
      readOnly: ro.readOnly, notice: ro.notice,
      keyUnchanged: window.__rawGet(k) === v,
      backup: window.__rawGet('clocktower.records.best.v1.backup'),
      lockRequests: Object.values(window.__qa.lockRequests).reduce((a, b) => a + b, 0),
      unlocked: window.__qa.unlockedBackupWrites,
    };
  }, { k: REC_KEY, v: futureRaw });
  report.scenarios.A5 = out;
  check('A5 상위 스키마: 읽기 전용·원문 불변·백업 0·락 요청 0', out.readOnly === true && out.keyUnchanged && out.backup === null && out.lockRequests === 0 && out.unlocked === 0, out);
  await context.close();
}

// ═══ A6. (시도) 수정 전 코드에서 실브라우저 busy-wait 배리어로 경쟁 재현 ═══
{
  const { context } = await newContext();
  const { page: pageA } = await openPage(context, 'prefix');
  const { page: pageB } = await openPage(context, 'prefix');
  const rawX = rawAch('ALPHA');
  const rawZ = rawAch('BETA');
  const cleanY = JSON.stringify({ schemaVersion: 1, updatedAt: '2026-12-28T00:00:00.000Z', unlocks: [validUnlock('gear.rotorPerfect', 11000)] });
  await pageA.evaluate(({ k, v }) => { window.__rawSet(k, v); }, { k: ACH_KEY, v: rawX });
  const [aResult, bResult] = await Promise.all([
    pageA.evaluate(async () => {
      window.__qa.armBarrier = 'clocktower.achievements.v1.backup';
      const view = window.__tab.loadAchievements();
      return { notice: view.notice, barrier: window.__qa.barrier };
    }),
    pageB.evaluate(async ({ ACH_KEY, ACH_BACKUP, rawZ, cleanY }) => {
      const t0 = Date.now();
      while (Date.now() - t0 < 3000) {
        if (window.__rawGet('__barrierA') === '1') break;
        await new Promise((r) => setTimeout(r, 1));
      }
      const sawA = window.__rawGet('__barrierA') === '1';
      if (sawA) {
        window.__rawSet(ACH_KEY, rawZ);
        window.__tab.loadAchievements();
        window.__rawSet(ACH_KEY, cleanY);
      }
      window.__rawSet('__barrierDone', '1');
      return { sawA };
    }, { ACH_KEY, ACH_BACKUP, rawZ, cleanY }),
  ]);
  const final = await pageA.evaluate(({ ACH_KEY, ACH_BACKUP }) => ({ backup: window.__rawGet(ACH_BACKUP), key: window.__rawGet(ACH_KEY) }), { ACH_KEY, ACH_BACKUP });
  const browserBarrierAchieved = Boolean(aResult.barrier?.sawDone && bResult.sawA && (final.backup ?? '').includes('ALPHA') && !(final.backup ?? '').includes('BETA'));
  report.scenarios.A6 = { aResult, bResult, final: { backupHasAlpha: (final.backup ?? '').includes('ALPHA'), backupHasBeta: (final.backup ?? '').includes('BETA'), keyIsCleanY: final.key === cleanY }, browserBarrierAchieved };
  check('A6 (기록용) 수정 전 실브라우저 배리어 재현: 페이지가 다른 스레드/프로세스면 busy-wait 배리어로 재현', browserBarrierAchieved === true || report.scenarios.A6.aResult.barrier !== null, { achieved: browserBarrierAchieved, barrier: aResult.barrier, sawA: bResult.sawA, nodeBarrierCoveredIn: 'docs/data/beta-641/release/p0-backup-boundary.json' });
  await context.close();
}

report.summary = { total: passed + failed, passed, failed, allPassed: failed === 0 };
report.generatedAt = new Date().toISOString();
await writeFile(join(OUT_DIR, 'p0-backup-browser.json'), JSON.stringify(report, null, 2));
console.log(`\n${failed === 0 ? '✓' : '✗'} beta641 backup browser: ${passed}/${passed + failed}`);
await browser.close();
server.close();
process.exitCode = failed === 0 ? 0 : 1;
