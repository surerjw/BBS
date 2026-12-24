/**
 * CMD-20261225-009 P1 — Beta 6.3.4 B 단독 릴리스: 아레나 캐시 공유·재사용·순서 검증 (로컬 env-less dist · headless Chromium · 실제 rAF)
 *  - Page A: 기어 나이트 → 크로노 → 기어 나이트 → 크로노 (SPA, 새로고침 없음)
 *  - Page B: 크로노 → 기어 나이트 → 크로노 → 기어 나이트 (반대 순서)
 *  각 전투 진입의 document.createElement('canvas') 증가: 페이지 첫 전투 +2(전투 캔버스 + 아레나 캐시 1개) · 이후 전투 +1(전투 캔버스만)
 *  → 같은 아레나 캐시를 두 보스가 공유, 반복 재입장에 캐시 페이지당 최대 1개.
 * 실행: node scripts/gearknightCacheReleaseQa.mjs --dir dist --out docs/data/beta-634/release/cache-share-qa.json
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir, stat, writeFile } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';

const args = {};
for (let i = 2; i < process.argv.length; i += 1) {
  const k = process.argv[i];
  if (!k.startsWith('--')) continue;
  const next = process.argv[i + 1];
  if (next === undefined || next.startsWith('--')) args[k.slice(2)] = true;
  else { args[k.slice(2)] = next; i += 1; }
}
const DIR = resolve(args.dir ?? 'dist');
const OUT = resolve(args.out ?? 'docs/data/beta-634/release/cache-share-qa.json');
const PORT = Number(process.env.QA_PORT ?? 4599);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };

const server = await new Promise((res) => {
  const s = createServer(async (req, resp) => {
    try {
      let u = (req.url ?? '/').split('?')[0];
      if (u.startsWith('/BBS/')) u = u.slice('/BBS'.length);
      const rel = normalize(decodeURIComponent(u === '/' || u === '' ? '/index.html' : u)).replace(/^\/+/, '');
      const f = join(DIR, rel);
      const st = await stat(f).catch(() => null);
      if (!st || !st.isFile()) { resp.writeHead(404, { 'content-type': 'text/plain' }); resp.end('nf'); return; }
      const d = await readFile(f);
      resp.writeHead(200, { 'content-type': MIME[extname(f)] ?? 'application/octet-stream', 'content-length': String(d.length), 'cache-control': 'no-store' });
      resp.end(d);
    } catch { resp.writeHead(500); resp.end('err'); }
  });
  s.listen(PORT, '127.0.0.1', () => res(s));
});

function INIT() {
  const rq = (window.__rq = { canvasCreate: 0 });
  const nativeCreate = document.createElement.bind(document);
  document.createElement = function (tag, ...rest) {
    if (String(tag).toLowerCase() === 'canvas') rq.canvasCreate += 1;
    return nativeCreate(tag, ...rest);
  };
  const classify = (c) => {
    if (!c || typeof c !== 'object') return null;
    if (c.gk && c.player && Array.isArray(c.particles) && 'enhancedSlash' in c) return { boss: 'gearknight', tick: c.tick, overlay: c.overlay };
    if (Array.isArray(c.bullets) && c.boss && c.player && typeof c.tick === 'number' && Array.isArray(c.particles) && 'rampageActive' in c && !c.engine && !c.gk) return { boss: 'chrono', tick: c.tick, overlay: c.overlay };
    return null;
  };
  window.__rqState = () => {
    const canvas = [...document.querySelectorAll('canvas')].find((c) => c.width === 480 && c.height === 480);
    if (!canvas) return null;
    const fk = Object.keys(canvas).find((k) => k.startsWith('__reactFiber$'));
    if (!fk) return null;
    let root = canvas[fk];
    while (root.return) root = root.return;
    const stack = [root];
    let guard = 0;
    while (stack.length && guard < 4000) {
      guard += 1;
      const f = stack.pop();
      if (!f) continue;
      let hook = f.memoizedState; let hidx = 0;
      while (hook && hidx < 200) {
        const ms = hook.memoizedState;
        if (ms && typeof ms === 'object' && ms.current && typeof ms.current === 'object') {
          const st = classify(ms.current);
          if (st) return { ...st, canvases: [...document.querySelectorAll('canvas')].map((c) => ({ w: c.width, h: c.height })) };
        }
        hook = hook.next; hidx += 1;
      }
      if (f.child) stack.push(f.child);
      if (f.sibling) stack.push(f.sibling);
    }
    return null;
  };
}

const base = `http://127.0.0.1:${PORT}/BBS/`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const report = { generatedAt: new Date().toISOString(), distDir: DIR, orderRuns: [], checks: {}, consoleErrors: [], pageErrors: [], failedRequests: [], dbRequests: [] };
const crypto = await import('node:crypto');
const sha = (s) => (s ? crypto.createHash('sha256').update(s).digest('hex').slice(0, 16) : null);

async function runOrder(order) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(m.text().slice(0, 200)); });
  page.on('pageerror', (e) => report.pageErrors.push(String(e).slice(0, 200)));
  page.on('response', (res) => { if (res.status() >= 400 && !res.url().endsWith('favicon.svg')) report.failedRequests.push(`${res.status()} ${res.url()}`); });
  page.on('request', (req) => { if (/supabase|clock_tower_records|\/rest\/v1\//.test(req.url())) report.dbRequests.push(`${req.method()} ${req.url().slice(0, 100)}`); });
  await page.addInitScript(INIT);
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 30000 });
  await sleep(200);
  const entries = [];
  for (const boss of order) {
    const label = boss === 'gearknight' ? '기어 나이트' : '크로노';
    await page.getByRole('button', { name: /보스 변경/ }).click();
    const card = page.locator('button', { hasText: label }).first();
    await card.scrollIntoViewIfNeeded(); await card.click(); await sleep(120);
    if (boss === 'chrono') { await page.getByRole('button', { name: /불가능/ }).first().click(); await sleep(80); }
    await sleep(250);
    const c0 = await page.evaluate(() => window.__rq.canvasCreate);
    const mp3Before = report.mp3 || (report.mp3 = []);
    await page.getByRole('button', { name: /보스전 도전/ }).click();
    const start = page.getByRole('button', { name: /전투 시작/ }).first();
    await start.waitFor({ timeout: 20000 });
    await sleep(80);
    await start.click();
    await sleep(700);
    const st1 = await page.evaluate(() => window.__rqState());
    const snap = await page.evaluate(() => {
      const c = [...document.querySelectorAll('canvas')].find((x) => x.width === 480 && x.height === 480);
      if (!c) return null;
      const d = c.getContext('2d').getImageData(0, 0, 480, 480).data;
      let non = 0;
      for (let i = 3; i < d.length; i += 4 * 17) if (d[i] > 0) non += 1;
      return { dataUrl: c.toDataURL('image/png'), nonTransparentSample: non };
    });
    await sleep(300);
    const st2 = await page.evaluate(() => window.__rqState());
    const c1 = await page.evaluate(() => window.__rq.canvasCreate);
    entries.push({
      boss, tick1: st1?.tick ?? null, tick2: st2?.tick ?? null, overlay: st2?.overlay ?? null,
      delta: c1 - c0, connectedCanvases: st2?.canvases ?? [], nonTransparentSample: snap?.nonTransparentSample ?? 0,
      frameSha: sha(snap?.dataUrl ?? null),
    });
    // 타이틀로 복귀(SPA). 무한모드 아니므로 바로 복귀 가능.
    await page.getByRole('button', { name: /^타이틀로$/ }).first().click({ timeout: 5000 }).catch(() => {});
    await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 15000 });
    await sleep(200);
  }
  const total = entries.reduce((a, e) => a + e.delta, 0);
  const result = { order, entries, totalCanvasCreatesDuringBattleEntries: total };
  report.orderRuns.push(result);
  await context.close();
  return result;
}

try {
  const a = await runOrder(['gearknight', 'chrono', 'gearknight', 'chrono']);
  const b = await runOrder(['chrono', 'gearknight', 'chrono', 'gearknight']);
  const expect = [2, 1, 1, 1];
  const checkRun = (r) => r.entries.length === 4 && r.entries.every((e, i) => e.delta === expect[i] && e.tick2 > e.tick1 && e.overlay === 'bossTurn' && e.connectedCanvases.length === 1 && e.connectedCanvases[0].w === 480 && e.connectedCanvases[0].h === 480 && e.nonTransparentSample > 200);
  report.checks = {
    gearFirstOrder: checkRun(a),
    chronoFirstOrder: checkRun(b),
    cacheOncePerPageBothOrders: a.totalCanvasCreatesDuringBattleEntries === 5 && b.totalCanvasCreatesDuringBattleEntries === 5,
    noConsoleErrors: report.consoleErrors.length === 0,
    noPageErrors: report.pageErrors.length === 0,
    noFailedRequests: report.failedRequests.length === 0,
    noDbRequests: report.dbRequests.length === 0,
  };
  report.ok = Object.values(report.checks).every(Boolean);
} catch (e) {
  report.error = String(e?.stack ?? e);
} finally {
  await browser.close();
  server.close();
  report.finishedAt = new Date().toISOString();
  await mkdir(resolve(OUT, '..'), { recursive: true });
  await writeFile(OUT, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify({ ok: report.ok, checks: report.checks, runs: report.orderRuns.map((r) => ({ order: r.order, deltas: r.entries.map((e) => e.delta), ticks: r.entries.map((e) => [e.tick1, e.tick2]) })), error: report.error ?? null }));
}
