/**
 * CMD-20261225-045 P2/P4 — 실제 브라우저 반복 진입·종료·타이틀 복귀 시 하네스 참조 해제·수거 검증.
 *
 * 두 방식 비교(같은 조건·실제 Chromium·실제 React 전투 인스턴스):
 *   legacy  : CMD-037/042 처럼 하네스가 instanceRef(강한 참조: state 훅 {current: state})를 보관 →
 *             타이틀 복귀 후에도 이전 전투 state 를 붙잡는다(WeakRef 로 확인). 하네스 데이터를 비우면 수거된다.
 *   bounded : 후보 A — 하네스는 WeakRef(인스턴스 훅) + WeakMap(id 발급)만 보관, 드라이버가 언마운트를 감지하면
 *             참조를 해제한다. 종료 후 GC 로 수거 확인, 재입장 시 새 인스턴스 id 를 구분한다.
 *
 * 제품 코드 변경 0 · 운영 DB 금지(/rest/v1/** 차단) · 셸 300초 상한 안(모드당 ~35초).
 *
 * 실행:
 *   PATH=/workspace/tools/node20/bin:$PATH PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/longRunQaInstrumentationCmd045Lifecycle.mjs --mode bounded --cycles 6 \
 *        --out docs/data/long-run-qa-instrumentation-cmd045/p4/lifecycle-bounded.json
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';

function parseArgs(argv) {
  const a = {};
  for (let i = 2; i < argv.length; i += 1) {
    const k = argv[i];
    if (!k.startsWith('--')) continue;
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) a[k.slice(2)] = true;
    else { a[k.slice(2)] = next; i += 1; }
  }
  return a;
}
const args = parseArgs(process.argv);
const MODE = String(args.mode ?? 'bounded').toLowerCase();
if (!['legacy', 'bounded'].includes(MODE)) throw new Error(`unknown mode ${MODE}`);
const CYCLES = Number(args.cycles ?? 6);
const BOSS = args.boss ?? 'gearknight';
const PORT = Number(args.port ?? (MODE === 'legacy' ? 5101 : 5102));
const DIST = resolve(process.env.QA_DIST ?? 'dist');
const OUT = resolve(args.out ?? join('docs', 'data', 'long-run-qa-instrumentation-cmd045', 'p4', `lifecycle-${MODE}.json`));
mkdirSync(resolve(OUT, '..'), { recursive: true });
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
const BOSS_CARDS = { chrono: '크로노', gearknight: '기어 나이트', void: '보이드', mirror: '미러' };

const server = await new Promise((res) => {
  const s = createServer((req, resp) => {
    const url = (req.url ?? '/').split('?')[0];
    const u = url.startsWith('/BBS/') ? url.slice('/BBS'.length) : url;
    const rel = normalize(decodeURIComponent(u === '/' || u === '' ? '/index.html' : u)).replace(/^\/+/, '');
    const file = join(DIST, rel);
    try { const d = readFileSync(file); resp.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' }); resp.end(d); }
    catch { if (extname(rel)) { resp.writeHead(404); resp.end('nf'); } else { try { resp.writeHead(200, { 'content-type': MIME['.html'] }); resp.end(readFileSync(join(DIST, 'index.html'))); } catch { resp.writeHead(404); resp.end('nf'); } } }
  });
  s.listen(PORT, '127.0.0.1', () => res(s));
});

const FINDREFS = String.raw`
  const findRefs = () => {
    const canvas = document.querySelector('canvas'); if (!canvas) return null;
    for (const k of Object.keys(canvas).filter((x) => x.startsWith('__reactFiber$'))) {
      let root = canvas[k]; while (root.return) root = root.return;
      const stack = [root]; let stdRef = null; let sceneRef = null; let flowRef = null;
      while (stack.length) {
        const f = stack.pop(); if (!f) continue;
        let hook = f.memoizedState; let idx = 0;
        while (hook && idx < 400) {
          const ms = hook.memoizedState;
          if (ms && typeof ms === 'object' && ms.current && typeof ms.current === 'object') {
            const c = ms.current;
            if (!stdRef && c.player && c.keys instanceof Set && typeof c.tick === 'number' && typeof c.overlay === 'string' && typeof c.counterTimer === 'number' && c.fx) stdRef = ms;
            if (!sceneRef && c.player && c.keys instanceof Set && typeof c.clock === 'number' && c.program && c.fired instanceof Set && c.fx) sceneRef = ms;
            if (!flowRef && typeof c.overlay === 'string' && typeof c.hp === 'number' && typeof c.hits === 'number' && typeof c.stage === 'number' && typeof c.cycle === 'number' && typeof c.pausedFrom === 'string') flowRef = ms;
          }
          hook = hook.next; idx += 1;
        }
        if (f.child) stack.push(f.child); if (f.sibling) stack.push(f.sibling);
      }
      if (stdRef) return { kind: 'std', stateRef: stdRef };
      if (sceneRef) return { kind: 'mirror', sceneRef, flowRef };
    }
    return null;
  };
`;

const INIT = String.raw`
(() => {
  const h = { driverOn: false, timer: 0, errors: [], mode: '${MODE}' };
  window.__life = h;
` + FINDREFS + String.raw`
  const tickCtx = () => {
    const r = findRefs(); if (!r) return null;
    const hook = r.kind === 'std' ? r.stateRef : r.sceneRef;
    const state = hook.current;
    return { r, hook, state };
  };
  const walk = (o, d, seen, targets) => {
    if (!o || typeof o !== 'object' || d < 0 || seen.has(o)) return null;
    seen.add(o);
    if (targets.includes(o)) return true;
    if (o instanceof Set) { for (const v of o) { if (walk(v, d - 1, seen, targets)) return true; } return false; }
    if (o instanceof Map) { for (const [k, v] of o) { if (walk(k, d - 1, seen, targets) || walk(v, d - 1, seen, targets)) return true; } return false; }
    if (ArrayBuffer.isView(o)) return false;
    for (const k of Object.keys(o)) { if (walk(o[k], d - 1, seen, targets)) return true; }
    return false;
  };
  if (h.mode === 'legacy') {
    // CMD-037 방식: instanceRef = state 훅 {current: state} 를 강한 참조로 보관
    h.instanceRef = null;
    h.start = () => {
      h.driverOn = true; h.ticks = 0;
      const drive = () => { if (!h.driverOn) return; const c = tickCtx(); if (c) { if (!h.instanceRef) h.instanceRef = c.hook; if (c.state.player) c.state.player.invuln = 90; h.ticks += 1; } h.timer = window.setTimeout(drive, 20); };
      drive();
    };
    h.stop = () => { h.driverOn = false; if (h.timer) { window.clearTimeout(h.timer); h.timer = 0; } };
    h.probe = () => { const c = tickCtx(); if (!c) return { found: false }; h.probeWR = new WeakRef(c.state); return { found: true, sameAsInstanceRef: h.instanceRef === c.hook, hookWR: new WeakRef(c.hook) }; };
    h.retains = () => { const c = tickCtx(); if (!c) return { checked: false }; return { checked: true, retains: walk(h, 4, new Set(), [c.hook, c.state]) === true }; };
    h.clear = () => { h.instanceRef = null; };
    h.afterExit = () => ({ probeAlive: h.probeWR ? h.probeWR.deref() !== undefined : null, instanceRefPresent: Boolean(h.instanceRef) });
  } else {
    // 후보 A: WeakRef + WeakMap(id) 만 보관, 언마운트 자동 감지로 참조 해제
    h.inst = { wr: null, releasedWR: null, ids: new WeakMap(), seq: 0, id: 0, created: 0, released: 0, reasons: [], miss: 0 };
    h.start = () => {
      h.driverOn = true; h.inst.miss = 0;
      const drive = () => {
        if (!h.driverOn) return;
        const c = tickCtx();
        if (!c) { h.inst.miss += 1; if (h.inst.wr && h.inst.miss > 20) { h.inst.releasedWR = h.inst.wr; h.inst.wr = null; h.inst.released += 1; h.inst.reasons.push('unmounted-auto'); } }
        else {
          h.inst.miss = 0;
          if (!h.inst.wr || h.inst.wr.deref() !== c.hook) { let id = h.inst.ids.get(c.hook); if (!id) { id = ++h.inst.seq; h.inst.ids.set(c.hook, id); } h.inst.wr = new WeakRef(c.hook); h.inst.id = id; h.inst.created += 1; }
          if (c.state.player) c.state.player.invuln = 90;
        }
        h.timer = window.setTimeout(drive, 20);
      };
      drive();
    };
    h.stop = () => { h.driverOn = false; if (h.timer) { window.clearTimeout(h.timer); h.timer = 0; } };
    h.probe = () => { const c = tickCtx(); if (!c) return { found: false }; h.probeWR = new WeakRef(c.state); return { found: true, id: h.inst.id, sameAsWeakRef: h.inst.wr ? h.inst.wr.deref() === c.hook : null }; };
    h.retains = () => { const c = tickCtx(); if (!c) return { checked: false }; return { checked: true, retains: walk(h, 4, new Set(), [c.hook, c.state]) === true }; };
    h.afterExit = () => ({ probeAlive: h.probeWR ? h.probeWR.deref() !== undefined : null, releasedAlive: h.inst.releasedWR ? h.inst.releasedWR.deref() !== undefined : null, id: h.inst.id, released: h.inst.released, created: h.inst.created, seq: h.inst.seq, lastReason: h.inst.reasons[h.inst.reasons.length - 1] ?? null });
  }
})();
`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
await context.addInitScript(INIT);
const page = await context.newPage();
const errors = []; const dbRequests = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
page.on('console', (m) => { if (m.type() === 'error' && !/Supabase environment variables are not configured/.test(m.text())) errors.push(m.text().slice(0, 200)); });
await page.route('**/rest/v1/**', (route) => { dbRequests.push(route.request().method()); return route.abort(); });
const cdp = await context.newCDPSession(page);
await cdp.send('HeapProfiler.enable');
const gc2 = async () => { for (let i = 0; i < 2; i += 1) { try { await cdp.send('HeapProfiler.collectGarbage'); } catch { /* noop */ } await sleep(120); } };

async function gotoBattle(boss) {
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await page.getByText('보스 선택').waitFor({ timeout: 10000 });
  await sleep(80);
  await page.locator('button', { hasText: BOSS_CARDS[boss] }).first().click(); await sleep(80);
  await page.locator('button', { hasText: '무한' }).filter({ has: page.locator('span') }).first().click(); await sleep(60);
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 20000 });
  await sleep(80);
  await page.getByRole('button', { name: '전투 시작' }).click();
  await sleep(150);
}
async function returnToTitle() {
  await page.evaluate(() => { const btns = [...document.querySelectorAll('button')].filter((b) => /타이틀로/.test(b.textContent || '') && b.offsetParent !== null); for (const b of btns) b.click(); });
  await sleep(250);
  await page.evaluate(() => { const a = [...document.querySelectorAll('button')].find((b) => (b.textContent || '').includes('기록 없이 나가기') && b.offsetParent !== null); if (a) a.click(); });
  await sleep(1400);
}

const t0 = Date.now();
const report = { command: 'CMD-20261225-045 P2/P4 참조 회수 라이프사이클', mode: MODE, boss: BOSS, cycles: [], summary: null, errors, dbRequests, timing: {} };
const save = () => writeFileSync(OUT, JSON.stringify(report, null, 2));
await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'domcontentloaded' });
await page.getByRole('button', { name: /보스 변경/ }).waitFor({ timeout: 20000 });
await sleep(200);

for (let i = 1; i <= CYCLES; i += 1) {
  await gotoBattle(BOSS);
  await page.evaluate(() => window.__life.start());
  await sleep(1600);
  const during = await page.evaluate(() => ({ probe: window.__life.probe(), retains: window.__life.retains() }));
  if (MODE === 'bounded') {
    // 드라이버를 살린 채 타이틀 복귀 → 언마운트 자동 감지로 참조 해제
    await returnToTitle();
    await sleep(900);
    await page.evaluate(() => window.__life.stop());
  } else {
    await page.evaluate(() => window.__life.stop());
    await sleep(120);
    await returnToTitle();
  }
  await gc2();
  const afterTitle = await page.evaluate(() => window.__life.afterExit());
  let afterManualClear = null;
  if (MODE === 'legacy') {
    await page.evaluate(() => window.__life.clear());
    await gc2();
    afterManualClear = await page.evaluate(() => window.__life.afterExit());
  }
  const row = { cycle: i, during, afterTitle, afterManualClear };
  report.cycles.push(row); save();
  console.log(`[lifecycle ${MODE}] c${i} during.retains=${during.retains.retains} probe=${JSON.stringify(during.probe)} afterTitle=${JSON.stringify(afterTitle)}${afterManualClear ? ` afterClear=${JSON.stringify(afterManualClear)}` : ''}`);
}

// 요약
const cycles = report.cycles;
if (MODE === 'legacy') {
  report.summary = {
    mode: MODE, cycles: CYCLES,
    harnessRetainedDuringBattle: cycles.every((c) => c.during.retains.retains === true),
    retainedAfterTitleBeforeClear: cycles.map((c) => c.afterTitle.probeAlive),
    allRetainedAfterTitleBeforeClear: cycles.every((c) => c.afterTitle.probeAlive === true),
    collectedAfterManualClear: cycles.map((c) => c.afterManualClear.probeAlive),
    allCollectedAfterManualClear: cycles.every((c) => c.afterManualClear.probeAlive === false),
  };
} else {
  report.summary = {
    mode: MODE, cycles: CYCLES,
    harnessRetainsDuringBattle: cycles.map((c) => c.during.retains.retains),
    harnessRetainsAny: cycles.some((c) => c.during.retains.retains === true),
    releasedAliveAfterTitle: cycles.map((c) => c.afterTitle.releasedAlive),
    allCollectedAfterTitle: cycles.every((c) => c.afterTitle.releasedAlive === false && c.afterTitle.probeAlive === false),
    instanceIds: cycles.map((c) => c.during.probe.id),
    allDistinctIds: new Set(cycles.map((c) => c.during.probe.id)).size === CYCLES,
    releaseReasons: cycles.map((c) => c.afterTitle.lastReason),
  };
}
report.timing.totalMs = Date.now() - t0;
save();
console.log(`[lifecycle ${MODE}] DONE ${JSON.stringify(report.summary)} total=${(report.timing.totalMs / 1000).toFixed(1)}s errs=${errors.length} db=${dbRequests.length}`);
await browser.close();
server.close();
process.exit(0);
