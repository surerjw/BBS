/**
 * CMD-20261225-059 P3 — 실제 독립 페이지 다중 탭 경합 · reconcile 브라우저 QA.
 *  같은 브라우저 컨텍스트의 **독립 페이지 2개**(같은 오리진 localStorage·storage 이벤트·실제 Web Locks)로 검증한다.
 *
 *  R1 대기 중 → 다른 탭 더 높은 기록 → 갱신 주장 철회(저장 대기 중) → 락 해제 후 커밋(다른 탭 기록 유지)
 *  R2 커밋된 결과 화면 → 다른 탭 더 높은 기록 → 문구 즉시 갱신(갱신 아님·최신 최고·차이 −17초·이전 스냅숏 문구 제거)
 *  R3 다른 탭 동률 기록 제출 → 동률 표시·저장 기록 불변·원래 탭 갱신 유지
 *  R4 정상 → 읽기 전용 전이 → 성장 비교·"최고 기록 갱신!" 제거·읽기 전용 안내·원본 불변(schema 2)
 *
 * 실행:
 *   PATH=/workspace/tools/node20/bin:$PATH PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/recordsGrowthUxCmd059MultiTab.mjs
 * 결과: docs/data/records-growth-ux-cmd059/multitab-reconcile-qa.json · shots/
 * 주의: 패배는 QA fiber 강제(__qaForceDefeat) + 결정적 클록(__qaPatchClock) — 자연 플레이 아님.
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync, statSync, readdirSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { initScript as qaInitScript, readState } from './recordsGrowthUxCmd059Lib.mjs';

const PORT = Number(process.env.QA_PORT ?? 4881);
const OUT_DIR = join('docs', 'data', 'beta-651', 'release', 'multitab-qa');
const SHOT_DIR = join(OUT_DIR, 'shots');
const DIST = join(process.cwd(), process.env.QA_DIST ?? 'dist');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon',
};
mkdirSync(SHOT_DIR, { recursive: true });
const BEST_KEY = 'clocktower.records.best.v1';
const T0 = '2026-12-29T00:00:00.000Z';
const assets = readdirSync(join(DIST, 'assets'));
const indexFile = assets.find((f) => /^index-.*\.js$/.test(f));
const distIndexBytes = statSync(join(DIST, 'assets', indexFile)).size;

function entry(bossId, o) {
  return {
    key: `${bossId}:endless:impossible:survival`, bossId, mode: 'endless', difficulty: 'impossible', metric: 'survival',
    survivalMs: o.ms, survivalSeconds: Math.floor(o.ms / 1000), cycle: o.cycle ?? 1, stage: o.stage ?? 1,
    reachVersion: o.reachVersion ?? (bossId === 'chrono' ? 2 : 1), hpLeft: 0, outcome: 'defeat',
    achievedAt: T0, updatedAt: T0, schemaVersion: 1, synced: true, syncId: o.syncId ?? `seed-${bossId}`, syncedAt: T0,
  };
}
function bestFile(records, extra = {}) { return { schemaVersion: 1, updatedAt: T0, records, ...extra }; }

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
    cmd: 'CMD-20261225-059 P3 multitab-reconcile QA',
    at: new Date().toISOString(),
    dist: { file: indexFile, bytes: distIndexBytes },
    mode: '같은 브라우저 컨텍스트의 독립 페이지 2개(실제 localStorage·storage 이벤트·실제 Web Locks)',
    injection: 'QA fiber __qaForceDefeat + __qaPatchClock (강제, 자연 플레이 아님)',
  },
  scenarios: {},
  checks: [],
  dbRequests: 0,
  pageErrors: [],
  consoleErrors: [],
};
function check(name, ok, detail) {
  result.checks.push({ name, ok: Boolean(ok), ...(detail !== undefined ? { detail } : {}) });
  if (!ok) console.log('FAIL', name, JSON.stringify(detail)?.slice(0, 400));
}
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });

async function newContext(seedRecords) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  await ctx.addInitScript(({ seedB }) => {
    window.__SEED_BEST = seedB;
    if (!localStorage.getItem('__qa_seeded__')) {
      localStorage.setItem('clocktower.records.best.v1', JSON.stringify(seedB));
      localStorage.setItem('__qa_seeded__', '1');
    }
  }, { seedB: bestFile(seedRecords) });
  await ctx.addInitScript(qaInitScript);
  const openPage = async (label) => {
    const page = await ctx.newPage();
    page.on('pageerror', (e) => result.pageErrors.push(`${label}: ${String(e).slice(0, 240)}`));
    page.on('console', (m) => { if (m.type() === 'error') result.consoleErrors.push(`${label}: ${m.text().slice(0, 240)}`); });
    await page.route('**/rest/v1/**', (route) => { result.dbRequests += 1; return route.abort(); });
    await page.goto(BASE, { waitUntil: 'load' });
    await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 20000 });
    await page.waitForTimeout(280);
    return page;
  };
  return { ctx, openPage };
}
async function enterChronoEndless(page) {
  await page.locator('button', { hasText: '무한' }).filter({ has: page.locator('span') }).first().click();
  await page.waitForTimeout(80);
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: /전투 시작/ }).waitFor({ timeout: 12000 });
  await page.waitForTimeout(80);
  await page.getByRole('button', { name: /전투 시작/ }).click();
  const t0 = Date.now();
  while (Date.now() - t0 < 8000) {
    const st = await readState(page);
    if (st && (st.overlay === 'bossTurn' || st.overlay === 'playerTurn' || st.overlay === 'transition')) break;
    await page.waitForTimeout(50);
  }
}
async function forceDefeat(page, clockMs, progress = null) {
  await page.evaluate((ms) => window.__qaPatchClock?.(ms), clockMs);
  if (progress) await page.evaluate(([c, s]) => window.__qaSetProgress?.(c, s), progress);
  await page.waitForTimeout(120);
  const t0 = Date.now();
  while (Date.now() - t0 < 9000) {
    const st = await readState(page);
    if (st && st.overlay === 'defeat') return true;
    await page.evaluate(() => window.__qaForceDefeat?.());
    await page.waitForTimeout(180);
  }
  return false;
}
async function snap(page) {
  return page.evaluate(() => {
    const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
    const overlay = [...document.querySelectorAll('div.absolute.inset-0.z-10')].find((d) => /승리!|패배\.\.\./.test(d.innerText));
    if (!overlay) return null;
    const text = norm(overlay.innerText);
    return {
      text,
      hasNewBest: text.includes('최고 기록 갱신!'),
      hasPrevBest: text.includes('이전 최고 '),
      hasTie: text.includes('이번 기록은 최고와 동률입니다.'),
      hasMissedDelta: text.includes('기존 최고 대비'),
      hasPendingLabel: text.includes('저장 대기 중'),
      hasReadOnlyNotice: text.includes('기록 읽기 전용 — 새 기록을 저장하지 않습니다'),
      successClaim: /저장 완료|저장되었습니다/.test(text),
    };
  });
}
async function readBest(page) {
  const raw = await page.evaluate(() => localStorage.getItem('clocktower.records.best.v1'));
  try { return raw ? JSON.parse(raw) : null; } catch { return null; }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, timeoutMs = 6000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) { if (await fn()) return true; await sleep(80); }
  return fn();
}

// ═══ R1. 대기 중 → 다른 탭 더 높은 기록 → 철회 → 락 해제 후 커밋 ═════════════════
{
  const { ctx, openPage } = await newContext([entry('chrono', { ms: 100000, cycle: 1, stage: 1 })]);
  const pageA = await openPage('A');
  const pageB = await openPage('B');
  await enterChronoEndless(pageA);
  // B 가 실제 Web Locks 를 점유한다(기록 저장 락 이름 그대로 · A 의 커밋을 실제로 막는다).
  await pageB.evaluate(() => {
    window.__qaLockHeld = false;
    navigator.locks.request('clocktower.records.best.v1', () => { window.__qaLockHeld = true; return new Promise((res) => { window.__qaRelease = res; }); });
  });
  const held = await waitFor(() => pageB.evaluate(() => window.__qaLockHeld === true), 3000);
  await forceDefeat(pageA, 133000);
  const pendingSeen = await waitFor(async () => { const s = await snap(pageA); return s && s.hasPendingLabel === true; }, 5000);
  await sleep(150);
  const during = await snap(pageA);
  await pageA.screenshot({ path: join(SHOT_DIR, 'multitab-r1-pending-390x844.png') }).catch(() => {});
  // B 가 더 높은 기록을 자기 탭 저장소에 반영(다른 탭 커밋을 대신 흉내 — 실제 저장소 쓰기 + storage 이벤트)
  await pageB.evaluate((raw) => localStorage.setItem('clocktower.records.best.v1', raw), JSON.stringify(bestFile([entry('chrono', { ms: 200000, cycle: 6, stage: 1, syncId: 'tab-b-higher' })])));
  const withdrew = await waitFor(async () => { const s = await snap(pageA); return s && s.hasNewBest === false && s.hasMissedDelta === true; }, 5000);
  await sleep(120);
  const afterOther = await snap(pageA);
  await pageA.screenshot({ path: join(SHOT_DIR, 'multitab-r1-withdrawn-pending-390x844.png') }).catch(() => {});
  // 락 해제 → A 의 대기 후보 커밋 재시도(자연 이벤트 focus)
  await pageB.evaluate(() => { window.__qaRelease?.(); });
  await pageA.evaluate(() => { window.dispatchEvent(new Event('focus')); });
  const cleared = await waitFor(async () => { const s = await snap(pageA); return s && s.hasPendingLabel === false; }, 8000);
  await sleep(250);
  const final = await snap(pageA);
  const storedA = await readBest(pageA);
  const storedB = await readBest(pageB);
  await pageA.screenshot({ path: join(SHOT_DIR, 'multitab-r1-after-commit-390x844.png') }).catch(() => {});
  result.scenarios.R1 = { held, pendingSeen, duringText: during?.text, withdrew, afterOtherText: afterOther?.text, cleared, finalText: final?.text, storedA: storedA?.records?.map((r) => ({ ms: r.survivalMs, syncId: r.syncId })), storedB: storedB?.records?.map((r) => ({ ms: r.survivalMs, syncId: r.syncId })) };
  check('R1a 락 점유 중 제출: 낙관 갱신+성장 비교(+33초)+"저장 대기 중"·"저장 완료" 0',
    held === true && pendingSeen === true && during?.hasNewBest === true && during?.text.includes('이전 최고 1:40 → 이번 2:13 (+33초)') && during?.successClaim === false,
    { during: during?.text?.slice(0, 220) });
  check('R1b 다른 탭 더 높은 기록(200000) 수신: 갱신 주장 철회·"최고 기록 3:20 · 6사이클 1단계"·"기존 최고 대비 −1분 7초"·이전 스냅숏(+33초) 문구 제거',
    withdrew === true && afterOther?.hasNewBest === false && afterOther?.hasPrevBest === false && afterOther?.text.includes('최고 기록 3:20 · 6사이클 1단계')
    && afterOther?.text.includes('기존 최고 대비 −1분 7초') && !afterOther?.text.includes('+33초'), { text: afterOther?.text?.slice(0, 240) });
  check('R1c 락 해제 후 커밋: "저장 대기 중" 해소·갱신 아님 유지·저장 기록은 다른 탭 200000 유지(A 후보로 덮지 않음)',
    cleared === true && final?.hasPendingLabel === false && final?.hasNewBest === false && final?.text.includes('기존 최고 대비 −1분 7초')
    && storedA?.records?.length === 1 && storedA?.records?.[0]?.survivalMs === 200000 && storedA?.records?.[0]?.syncId === 'tab-b-higher'
    && storedB?.records?.[0]?.survivalMs === 200000, { final: final?.text?.slice(0, 200), storedA: storedA?.records });
  await ctx.close();
}

// ═══ R2. 커밋된 결과 화면 → 다른 탭 더 높은 기록 실시간 반영 ═════════════════
{
  const { ctx, openPage } = await newContext([entry('chrono', { ms: 100000, cycle: 1, stage: 1 })]);
  const pageA = await openPage('A');
  const pageB = await openPage('B');
  await enterChronoEndless(pageA);
  await forceDefeat(pageA, 133000);
  const committed = await waitFor(async () => { const s = await snap(pageA); return s && s.hasNewBest === true && s.hasPendingLabel === false && s.text.includes('(+33초)'); }, 6000);
  await sleep(200);
  const before = await snap(pageA);
  await pageB.evaluate((raw) => localStorage.setItem('clocktower.records.best.v1', raw), JSON.stringify(bestFile([entry('chrono', { ms: 150000, cycle: 3, stage: 2, syncId: 'tab-b-live' })])));
  const updated = await waitFor(async () => { const s = await snap(pageA); return s && s.hasNewBest === false && s.hasMissedDelta === true; }, 5000);
  await sleep(200);
  const after = await snap(pageA);
  await pageA.screenshot({ path: join(SHOT_DIR, 'multitab-r2-live-reconcile-390x844.png') }).catch(() => {});
  result.scenarios.R2 = { committed, beforeText: before?.text, updated, afterText: after?.text };
  check('R2a A 커밋 결과: 갱신·+33초·라벨 없음', committed === true && before?.hasNewBest === true && before?.text.includes('이전 최고 1:40 → 이번 2:13 (+33초)'));
  check('R2b B 더 높은 기록(150000) 수신 즉시: 갱신 아님·"최고 기록 2:30 · 3사이클 2단계"·"기존 최고 대비 −17초"·이전 최고/동률 문구 0·저장 완료 0',
    updated === true && after?.hasNewBest === false && after?.hasPrevBest === false && after?.hasTie === false
    && after?.text.includes('최고 기록 2:30 · 3사이클 2단계') && after?.text.includes('기존 최고 대비 −17초') && after?.successClaim === false, { text: after?.text?.slice(0, 240) });
  await ctx.close();
}

// ═══ R3. 다른 탭에서 동률 기록 제출 ════════════════════════════════════════════
{
  const { ctx, openPage } = await newContext([entry('chrono', { ms: 100000, cycle: 1, stage: 1 })]);
  const pageA = await openPage('A');
  const pageB = await openPage('B');
  await enterChronoEndless(pageA);
  await forceDefeat(pageA, 133000, [2, 1]);
  const committed = await waitFor(async () => { const s = await snap(pageA); return s && s.hasNewBest === true && s.hasPendingLabel === false; }, 6000);
  await sleep(200);
  const storedAfterA = await readBest(pageB);
  const syncA = storedAfterA?.records?.[0]?.syncId;
  await enterChronoEndless(pageB);
  await forceDefeat(pageB, 133000, [2, 1]);
  await sleep(500);
  const bResult = await snap(pageB);
  await pageB.screenshot({ path: join(SHOT_DIR, 'multitab-r3-other-tab-tie-390x844.png') }).catch(() => {});
  await sleep(250);
  const aStill = await snap(pageA);
  const storedFinal = await readBest(pageA);
  result.scenarios.R3 = { committed, syncA, bText: bResult?.text, aText: aStill?.text, storedFinal: storedFinal?.records?.map((r) => ({ ms: r.survivalMs, cycle: r.cycle, stage: r.stage, syncId: r.syncId })) };
  check('R3a A 커밋(133000·2사이클 1단계) 후 B 가 같은 기록 제출: 동률 표시·갱신 아님·"최고 기록 2:13 · 2사이클 1단계"',
    committed === true && bResult?.hasTie === true && bResult?.hasNewBest === false && bResult?.text.includes('최고 기록 2:13 · 2사이클 1단계')
    && bResult?.text.includes('이번 기록은 최고와 동률입니다.'), { b: bResult?.text?.slice(0, 220) });
  check('R3b 저장 기록 불변(A syncId 유지·133000·1건) · A 결과 화면 갱신 유지(동률 제출로 뺏기지 않음)',
    storedFinal?.records?.length === 1 && storedFinal?.records?.[0]?.survivalMs === 133000 && storedFinal?.records?.[0]?.syncId === syncA
    && aStill?.hasNewBest === true, { storedFinal: storedFinal?.records, syncA, a: aStill?.text?.slice(0, 160) });
  await ctx.close();
}

// ═══ R4. 정상 → 읽기 전용 전이(다른 탭이 상위 스키마 파일 기록) ═════════════════
{
  const { ctx, openPage } = await newContext([entry('chrono', { ms: 100000, cycle: 1, stage: 1 })]);
  const pageA = await openPage('A');
  const pageB = await openPage('B');
  await enterChronoEndless(pageA);
  await forceDefeat(pageA, 133000, [2, 1]);
  const committed = await waitFor(async () => { const s = await snap(pageA); return s && s.hasNewBest === true && s.hasPendingLabel === false; }, 6000);
  await sleep(200);
  const before = await snap(pageA);
  const current = await readBest(pageA);
  const futureFile = { schemaVersion: 2, updatedAt: T0, records: current.records };
  await pageB.evaluate((raw) => localStorage.setItem('clocktower.records.best.v1', raw), JSON.stringify(futureFile));
  const switched = await waitFor(async () => { const s = await snap(pageA); return s && s.hasReadOnlyNotice === true; }, 5000);
  await sleep(250);
  const after = await snap(pageA);
  const storedAfter = await readBest(pageA);
  await pageA.screenshot({ path: join(SHOT_DIR, 'multitab-r4-normal-to-readonly-390x844.png') }).catch(() => {});
  result.scenarios.R4 = { committed, beforeText: before?.text, switched, afterText: after?.text, schemaAfter: storedAfter?.schemaVersion, msAfter: storedAfter?.records?.[0]?.survivalMs };
  check('R4 정상→읽기 전용 전이: "기록 읽기 전용" 안내 등장·"최고 기록 갱신!" 0·성장 비교(이전 최고/대비) 0·확인 가능한 최고 기록만·원본 schema 2·133000 불변',
    committed === true && before?.hasNewBest === true && switched === true && after?.hasReadOnlyNotice === true && after?.hasNewBest === false
    && after?.hasPrevBest === false && after?.hasMissedDelta === false && /최고 기록 2:13 · 2사이클 1단계/.test(after?.text ?? '')
    && storedAfter?.schemaVersion === 2 && storedAfter?.records?.[0]?.survivalMs === 133000, { after: after?.text?.slice(0, 240), stored: storedAfter });
  await ctx.close();
}

result.summary = {
  checks: result.checks.length,
  passed: result.checks.filter((c) => c.ok).length,
  failed: result.checks.filter((c) => !c.ok).map((c) => c.name),
  dbRequests: result.dbRequests,
  pageErrors: result.pageErrors.length,
  consoleErrors: result.consoleErrors.length,
};
writeFileSync(join(OUT_DIR, 'multitab-reconcile-qa.json'), JSON.stringify(result, null, 2));
await browser.close();
server.close();
console.log(JSON.stringify(result.summary, null, 2));
if (result.checks.some((c) => !c.ok)) {
  console.log('FAILED CHECKS:');
  for (const c of result.checks.filter((x) => !x.ok)) console.log(' -', c.name, JSON.stringify(c.detail)?.slice(0, 400));
}
