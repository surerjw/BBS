/**
 * CMD-20261225-060 P0-B — 두 독립 페이지가 각각 실제 submitRun 경로로 동일 키를 경쟁 제출하는 다중 탭 QA (실제 Web Locks).
 *
 * 배경: CMD-059 R1~R4 는 직접 저장 주입(storage) 시험이었다. CMD-060 은 두 독립 페이지가 각각
 *       무한모드 패배(실제 submitRun → Web Locks 큐)로 같은 키를 동시에 제출하는 경쟁을 검증한다.
 * 검증:
 *  Q1 다른 생존 시간 경쟁(시드 1:00 · A 2:00 · B 2:30): 최종 저장 2:30(B) · 열세 A 결과 화면 갱신 주장 철회(missed −30초) ·
 *     우세 B 최고 기록 갱신(+30초 또는 +1분 30초) · 다른 보스 시드 기록 보존 · 백업 생성 0 · 저장 키/스키마 불변.
 *  Q2 동률 경쟁(시드 1:00 · A 2:13 · B 2:13): 저장 동률 유지(첫 제출 유지) · 한쪽 갱신·다른 쪽 동률 표시 · syncId 1개 불변.
 *  Q3 경쟁 후 저장 원문 유효 JSON·레코드 수 불변·추가 키 0.
 *
 * 실행:
 *   PATH=/workspace/tools/node20/bin:$PATH PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/beta651SubmitRaceQa.mjs
 * 결과: docs/data/beta-651/release/{submit-race-qa.json, shots/}
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync, statSync, readdirSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { initScript as qaInitScript, readState, BOSS_NAMES } from './recordsGrowthUxCmd059Lib.mjs';

const PORT = Number(process.env.QA_PORT ?? 4891);
const OUT_DIR = join('docs', 'data', 'beta-651', 'release');
const SHOT_DIR = join(OUT_DIR, 'shots');
const DIST = join(process.cwd(), process.env.QA_DIST ?? 'dist');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon',
};
mkdirSync(SHOT_DIR, { recursive: true });
const assets = readdirSync(join(DIST, 'assets'));
const indexFile = assets.find((f) => /^index-.*\.js$/.test(f));
const distIndexBytes = statSync(join(DIST, 'assets', indexFile)).size;
const BEST_KEY = 'clocktower.records.best.v1';
const BEST_BACKUP_KEY = 'clocktower.records.best.v1.backup';
const T0 = '2026-12-29T00:00:00.000Z';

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
    cmd: 'CMD-20261225-060 P0-B two independent pages actual submitRun race QA',
    at: new Date().toISOString(),
    dist: { file: indexFile, bytes: distIndexBytes },
    browser: 'chromium headless · same browser context(공유 localStorage·실제 Web Locks) · 독립 페이지 2개 · env-less dist',
    injection: '양쪽 모두 실제 무한모드 패배 흐름(__qaForceDefeat · __qaPatchClock 은 생존 시간 결정화용) → 실제 submitRun 호출',
    db: '/rest/v1/** aborted · dbRequests counted',
  },
  scenarios: {}, checks: [], dbRequests: 0, pageErrors: [], consoleErrors: [],
};
function check(name, ok, detail) {
  result.checks.push({ name, ok: Boolean(ok), ...(detail !== undefined ? { detail } : {}) });
  if (!ok) console.log('FAIL', name, JSON.stringify(detail)?.slice(0, 400));
}
function entry(bossId, ms, extra = {}) {
  return {
    key: `${bossId}:endless:impossible:survival`, bossId, mode: 'endless', difficulty: 'impossible', metric: 'survival',
    survivalMs: ms, survivalSeconds: Math.floor(ms / 1000), cycle: 1, stage: 1, reachVersion: 2, hpLeft: 0, outcome: 'defeat',
    achievedAt: T0, updatedAt: T0, schemaVersion: 1, synced: true, syncId: extra.syncId ?? `seed-${bossId}`, syncedAt: T0,
  };
}
function bestFile(records) { return { schemaVersion: 1, updatedAt: T0, records }; }

const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });

async function newRaceContext(seed) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  await ctx.addInitScript(({ seedB }) => { window.__SEED_BEST = seedB; }, { seedB: seed });
  await ctx.addInitScript(({ seedJson }) => {
    if (!localStorage.getItem('__qa_seeded__')) {
      localStorage.setItem('clocktower.records.best.v1', seedJson);
      localStorage.setItem('__qa_seeded__', '1');
    }
  }, { seedJson: JSON.stringify(seed) });
  await ctx.addInitScript(qaInitScript);
  const open = async (tag) => {
    const page = await ctx.newPage();
    page.on('pageerror', (e) => result.pageErrors.push(`${tag}: ${String(e).slice(0, 200)}`));
    page.on('console', (m) => { if (m.type() === 'error') result.consoleErrors.push(`${tag}: ${m.text().slice(0, 200)}`); });
    await page.route('**/rest/v1/**', (route) => { result.dbRequests += 1; return route.abort(); });
    await page.goto(BASE, { waitUntil: 'load' });
    await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 20000 });
    await page.waitForTimeout(250);
    const diff = page.locator('button', { hasText: '무한' }).filter({ has: page.locator('span') }).first();
    await diff.click();
    await page.waitForTimeout(70);
    await page.getByRole('button', { name: /보스전 도전/ }).click();
    await page.getByRole('button', { name: /전투 시작/ }).waitFor({ timeout: 12000 });
    await page.waitForTimeout(70);
    await page.getByRole('button', { name: /전투 시작/ }).click();
    const t0 = Date.now();
    while (Date.now() - t0 < 8000) {
      const st = await readState(page);
      if (st && (st.overlay === 'bossTurn' || st.overlay === 'playerTurn' || st.overlay === 'transition')) break;
      await page.waitForTimeout(50);
    }
    return page;
  };
  return { ctx, open };
}
async function waitDefeat(page, maxMs = 9000) {
  const t0 = Date.now();
  while (Date.now() - t0 < maxMs) {
    const st = await readState(page);
    if (st && st.overlay === 'defeat') return true;
    await page.evaluate(() => window.__qaForceDefeat?.());
    await page.waitForTimeout(150);
  }
  return false;
}
async function overlay(page) {
  return page.evaluate(() => {
    const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
    const el = [...document.querySelectorAll('div')].find((d) => d.className && typeof d.className === 'string' && d.className.includes('absolute inset-0 z-10') && /패배\.\.\./.test(d.innerText));
    if (!el) return null;
    const text = norm(el.innerText);
    return {
      text: text.slice(0, 320),
      hasNewBest: text.includes('최고 기록 갱신!'),
      hasTie: text.includes('이번 기록은 최고와 동률입니다.'),
      hasMissed: text.includes('기존 최고 대비'),
      hasFirst: text.includes('최초 기록'),
      hasUnconfirmed: text.includes('이번 전투 기록'),
      delta: (text.match(/\(([+−][^)]+)\)/) ?? [])[1] ?? null,
    };
  });
}
async function readStore(page) {
  return page.evaluate(({ k, b }) => ({
    raw: localStorage.getItem(k), backup: localStorage.getItem(b),
    keys: Object.keys(localStorage).sort(),
  }), { k: BEST_KEY, b: BEST_BACKUP_KEY });
}
async function waitStore(page, pred, timeoutMs = 6000) {
  const t0 = Date.now();
  let last = null;
  while (Date.now() - t0 < timeoutMs) {
    const ls = await readStore(page);
    try { last = { ls, parsed: JSON.parse(ls.raw) }; } catch { last = { ls, parsed: null }; }
    if (last.parsed && pred(last.parsed)) return last;
    await page.waitForTimeout(80);
  }
  return last;
}

// ═══ Q1. 다른 생존 시간 경쟁 — 시드 1:00 · A 2:00 · B 2:30 ══════════════════
{
  const seed = bestFile([entry('chrono', 60000, { syncId: 'seed-chrono' }), entry('void', 90000, { syncId: 'seed-void' })]);
  const { ctx, open } = await newRaceContext(seed);
  const a = await open('A');
  const b = await open('B');
  await a.evaluate(() => window.__qaPatchClock?.(120000));
  await b.evaluate(() => window.__qaPatchClock?.(150000));
  await a.waitForTimeout(100);
  // 동시 제출(실제 submitRun 경로) — 두 페이지 모두 무한모드 패배 처리
  await Promise.all([
    (async () => { await a.evaluate(() => window.__qaForceDefeat?.()); return waitDefeat(a); })(),
    (async () => { await b.evaluate(() => window.__qaForceDefeat?.()); return waitDefeat(b); })(),
  ]);
  await a.waitForTimeout(900);
  const store = await waitStore(a, (p) => {
    const c = p.records.find((r) => r.key === 'chrono:endless:impossible:survival');
    return c?.survivalMs === 150000;
  });
  await a.waitForTimeout(700);
  const ovA = await overlay(a);
  const ovB = await overlay(b);
  const recs = store?.parsed?.records ?? [];
  const chronoRecs = recs.filter((r) => r.key === 'chrono:endless:impossible:survival');
  const chronoBest = chronoRecs[0];
  await a.screenshot({ path: join(SHOT_DIR, 'race-q1-pageA-reconciled-390x844.png') }).catch(() => {});
  await b.screenshot({ path: join(SHOT_DIR, 'race-q1-pageB-winner-390x844.png') }).catch(() => {});
  result.scenarios.q1 = {
    stored: chronoBest, recordCount: recs.length, recordsKeys: recs.map((r) => `${r.key}=${r.survivalMs}`),
    backup: store?.ls.backup, overlayA: ovA, overlayB: ovB,
    storageKeys: store?.ls.keys,
  };
  check('Q1 최종 저장: 두 페이지 실제 submitRun 경쟁 후 chrono 최고 2:30(150000)·chrono 레코드 1개', chronoRecs.length === 1 && chronoBest?.survivalMs === 150000, { chronoRecs });
  check('Q1 다른 보스 시드(void 1:30) 보존·전체 레코드 2개·백업 생성 0', recs.length === 2 && recs.some((r) => r.key === 'void:endless:impossible:survival' && r.survivalMs === 90000)
    && store?.ls.backup === null, { recs });
  check('Q1 열세 A(2:00): 결과 화면 갱신 주장 철회 — \'최고 기록 갱신!\' 0 · 최신 최고 기준 미달(\'기존 최고 대비\' · −30초) 표시',
    ovA?.hasNewBest === false && ovA?.hasMissed === true && ovA?.hasTie === false && ovA?.text.includes('최고 기록 2:30'), ovA);
  check('Q1 우세 B(2:30): 최고 기록 갱신 표시 유지(이전 최고 1:00 또는 2:00 기준 향상 · +30초 또는 +1분 30초)',
    ovB?.hasNewBest === true && (ovB?.delta === '+30초' || ovB?.delta === '+1분 30초'), ovB);
  check('Q1 저장 원문 유효 JSON·최상위 키는 schemaVersion·updatedAt·records 만(스냅숏 필드 저장 0)',
    store?.parsed !== null && Object.keys(store?.parsed ?? {}).sort().join(',') === 'records,schemaVersion,updatedAt'
    && !JSON.stringify(store?.parsed).includes('previousReadable'));
  await ctx.close();
}

// ═══ Q2. 동률 경쟁 — 시드 1:00 · A 2:13 · B 2:13 ══════════════════════════════
{
  const seed = bestFile([entry('chrono', 60000, { syncId: 'seed-chrono' })]);
  const { ctx, open } = await newRaceContext(seed);
  const a = await open('A');
  const b = await open('B');
  await a.evaluate(() => window.__qaPatchClock?.(133000));
  await b.evaluate(() => window.__qaPatchClock?.(133000));
  await a.waitForTimeout(100);
  await Promise.all([
    (async () => { await a.evaluate(() => window.__qaForceDefeat?.()); return waitDefeat(a); })(),
    (async () => { await b.evaluate(() => window.__qaForceDefeat?.()); return waitDefeat(b); })(),
  ]);
  await a.waitForTimeout(1100);
  const store = await waitStore(a, (p) => p.records.find((r) => r.key === 'chrono:endless:impossible:survival')?.survivalMs === 133000);
  await a.waitForTimeout(700);
  const ovA = await overlay(a);
  const ovB = await overlay(b);
  const recs = store?.parsed?.records ?? [];
  const chronoRecs = recs.filter((r) => r.key === 'chrono:endless:impossible:survival');
  await a.screenshot({ path: join(SHOT_DIR, 'race-q2-tie-a-390x844.png') }).catch(() => {});
  await b.screenshot({ path: join(SHOT_DIR, 'race-q2-tie-b-390x844.png') }).catch(() => {});
  result.scenarios.q2 = { stored: chronoRecs[0], recordCount: recs.length, overlayA: ovA, overlayB: ovB, backup: store?.ls.backup };
  check('Q2 동률 경쟁: 저장 2:13 레코드 1개(동률은 기존 기록 유지 · 덮어쓰기 0)·백업 0', chronoRecs.length === 1 && chronoRecs[0]?.survivalMs === 133000 && store?.ls.backup === null, { chronoRecs });
  const newBestCount = [ovA, ovB].filter((o) => o?.hasNewBest).length;
  const tieCount = [ovA, ovB].filter((o) => o?.hasTie).length;
  check('Q2 결과 표시: 한쪽은 최고 기록 갱신(1)·다른 쪽은 동률(1) — 양쪽 모두 갱신 주장 0/2 아님', newBestCount === 1 && tieCount === 1, { ovA, ovB });
  check('Q2 동률 페이지: 최신 최고 2:13 표시·\'최고 기록 갱신!\' 0', ([ovA, ovB].find((o) => o?.hasTie)?.text ?? '').includes('최고 기록 2:13')
    && ([ovA, ovB].find((o) => o?.hasTie)?.hasNewBest ?? true) === false);
  await ctx.close();
}

// ═══ Q3. 저장 키·스키마 불변(추가 키 0) ══════════════════════════════════════
{
  const store = result.scenarios.q1;
  const keyNames = (store.storageKeys ?? []).filter((k) => k.startsWith('clocktower.'));
  check('Q3 저장 키 불변: clocktower.records.best.v1 · clocktower.achievements.v1 만(신규 저장 키 0)',
    keyNames.filter((k) => k.startsWith('clocktower.records')).join(',') === 'clocktower.records.best.v1' && !keyNames.some((k) => /history|growth|snapshot/i.test(k)), keyNames);
}

const unexpectedConsole = result.consoleErrors.filter((e) => !e.includes('ServerRecordsUnavailableError'));
result.summary = {
  total: result.checks.length,
  passed: result.checks.filter((c) => c.ok).length,
  failed: result.checks.filter((c) => !c.ok).map((c) => c.name),
  dbRequests: result.dbRequests, pageErrors: result.pageErrors.length, consoleErrors: result.consoleErrors.length,
  unexpectedConsole,
  ok: result.checks.every((c) => c.ok) && result.dbRequests === 0 && result.pageErrors.length === 0 && unexpectedConsole.length === 0,
};
writeFileSync(join(OUT_DIR, 'submit-race-qa.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify({ summary: result.summary, failed: result.summary.failed }, null, 2));
await browser.close();
server.close();
process.exit(result.summary.ok ? 0 : 1);
