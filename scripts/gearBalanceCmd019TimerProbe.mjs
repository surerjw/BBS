/**
 * CMD-20261225-019 P4 — CMD-018 T4에서 남은 가상 타이머 280ms·800ms의 실제 생성 주체·정리 확인.
 * 가상 rAF/타이머로 기어 나이트 무한모드 패배(2판)→타이틀 복귀 후 남은 타이머의 `ms`와 생성 스택을 기록한다.
 * 실행:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   QA_PORT=4641 QA_DIST=dist QA_OUT=docs/data/gearknight-balance-cmd019/p4 node scripts/gearBalanceCmd019TimerProbe.mjs
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4641);
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'gearknight-balance-cmd019', 'p4');
const ROOT = process.env.QA_DIST ?? join(process.cwd(), 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
await mkdir(OUT, { recursive: true });

function startServer() {
  const server = createServer((req, res) => {
    const url = (req.url ?? '/').split('?')[0];
    const u = url.startsWith('/BBS/') ? url.slice('/BBS'.length) : url;
    const rel = normalize(decodeURIComponent(u === '/' || u === '' ? '/index.html' : u)).replace(/^\/+/, '');
    const file = join(ROOT, rel);
    readFile(file).then((d) => { res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' }); res.end(d); })
      .catch(() => { if (extname(file)) { res.writeHead(404); res.end('nf'); return; } readFile(join(ROOT, 'index.html')).then((d) => { res.writeHead(200, { 'content-type': MIME['.html'] }); res.end(d); }); });
  });
  return new Promise((r) => server.listen(PORT, '127.0.0.1', () => r(server)));
}

function initScript() {
  let __a = 0x9e3779b9 >>> 0;
  Math.random = () => { __a = (__a + 0x6d2b79f5) >>> 0; let t = __a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const realSetTimeout = window.setTimeout.bind(window);
  window.__realSetTimeout = realSetTimeout;
  const vt = { hz: 60, vt: 1000, nextRaf: 1, rafQ: new Map(), timers: new Map(), timerId: 1, errors: [], created: [], cleared: [] };
  window.__vt = vt;
  Date.now = () => Math.floor(vt.vt);
  window.requestAnimationFrame = (cb) => { const id = vt.nextRaf++; vt.rafQ.set(id, cb); return id; };
  window.cancelAnimationFrame = (id) => vt.rafQ.delete(id);
  window.setTimeout = function (cb, delay, ...rest) {
    const ms = Math.max(0, Number(delay) || 0);
    const stack = (new Error().stack || '').split('\n').slice(2, 6).map((x) => x.trim().replace(/http:\/\/127\.0\.0\.1:\d+\//, ''));
    const rec = { cb, due: vt.vt + ms, cleared: false, fired: false, id: vt.timerId++, args: rest, ms, stack, createdVt: vt.vt };
    vt.timers.set(rec.id, rec);
    vt.created.push({ id: rec.id, ms, createdVt: vt.vt, stack, cb: String(cb).slice(0, 160) });
    return rec.id;
  };
  window.clearTimeout = function (id) { const rec = vt.timers.get(id); if (rec) { rec.cleared = true; vt.cleared.push({ id, ms: rec.ms, clearedVt: vt.vt }); } vt.timers.delete(id); return undefined; };
  vt.pump = (n = 1) => {
    for (let i = 0; i < n; i += 1) {
      vt.vt += 1000 / vt.hz;
      for (;;) {
        let best = null;
        for (const rec of vt.timers.values()) {
          if (rec.cleared || rec.fired) continue;
          if (rec.due <= vt.vt && (!best || rec.due < best.due || (rec.due === best.due && rec.id < best.id))) best = rec;
        }
        if (!best) break;
        best.fired = true; vt.timers.delete(best.id);
        try { best.cb(...best.args); } catch (e) { vt.errors.push(String(e)); }
      }
      const cbs = [...vt.rafQ.values()]; vt.rafQ.clear();
      for (const cb of cbs) { try { cb(vt.vt); } catch (e) { vt.errors.push(String(e)); } }
    }
  };
  vt.findScene = () => {
    const canvas = document.querySelector('canvas'); if (!canvas) return null;
    for (const k of Object.keys(canvas).filter((x) => x.startsWith('__reactFiber$'))) {
      let root = canvas[k]; while (root.return) root = root.return;
      const stack = [root];
      while (stack.length) {
        const f = stack.pop(); if (!f) continue;
        let hook = f.memoizedState; let idx = 0;
        while (hook && idx < 120) {
          const ms = hook.memoizedState;
          if (ms && typeof ms === 'object' && ms.current && typeof ms.current === 'object') {
            const c = ms.current;
            if (c.gk && c.player && Array.isArray(c.attackSequence) && typeof c.segmentTick === 'number') return c;
          }
          hook = hook.next; idx += 1;
        }
        if (f.child) stack.push(f.child); if (f.sibling) stack.push(f.sibling);
      }
    }
    return null;
  };
  vt.getScene = () => vt.findScene();
  vt.snap = () => { const c = vt.getScene(); return c ? { tick: c.tick, overlay: c.overlay, cycle: c.cycle, stageNo: c.stageNo, hp: c.playerHp } : null; };
  vt.settle = async (n = 2) => { for (let i = 0; i < n; i += 1) await new Promise((r) => { const ch = new MessageChannel(); ch.port1.onmessage = () => { try { ch.port1.close(); } catch { /* noop */ } r(); }; ch.port2.postMessage(0); }); };
}

const server = await startServer();
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await context.newPage();
const errors = [];
const dbRequests = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
page.on('console', (m) => { if (m.type() === 'error' && !/Supabase environment variables are not configured/.test(m.text())) errors.push(m.text().slice(0, 300)); });
await page.route('**/rest/v1/**', (route) => { dbRequests.push(`${route.request().method()} ${route.request().url()}`); route.abort(); });
await page.addInitScript(initScript);
await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });

const realWait = (ms) => page.waitForTimeout(ms);
await page.getByRole('button', { name: /보스 변경/ }).click();
await page.locator('button', { hasText: '기어 나이트' }).first().click();
await page.waitForTimeout(60);
await page.getByRole('button', { name: /무한/ }).first().click();
await page.waitForTimeout(50);
await page.getByRole('button', { name: /보스전 도전/ }).click();
await page.getByRole('button', { name: /전투 시작/ }).first().waitFor({ timeout: 10000 });
await page.getByRole('button', { name: /전투 시작/ }).first().click();
await page.waitForTimeout(40);

const out = await page.evaluate(async () => {
  const vt = window.__vt;
  const waitReal = (ms) => new Promise((r) => window.__realSetTimeout(r, ms));
  const events = [];
  // 1판: 무입력 패배
  let defeat1 = null;
  for (let f = 0; f < 6000; f += 1) { const s = vt.snap(); if (s.overlay === 'defeat') { defeat1 = s.tick; break; } vt.pump(1); }
  await vt.settle(3); await waitReal(150); await vt.settle(3);
  events.push({ at: 'after-defeat1', timersLeft: [...vt.timers.values()].map((r) => ({ ms: r.ms, stack: r.stack })) });
  // 다시 도전 → 전투 시작 → 2판 패배
  const retry = [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('다시 도전')); retry?.click(); await vt.settle(3);
  const start = [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('전투 시작')); start?.click(); await vt.settle(2);
  let defeat2 = null;
  for (let f = 0; f < 6000; f += 1) { const s = vt.snap(); if (s.overlay === 'defeat') { defeat2 = s.tick; break; } vt.pump(1); }
  await vt.settle(3);
  events.push({ at: 'after-defeat2', timersLeft: [...vt.timers.values()].map((r) => ({ ms: r.ms, stack: r.stack })) });
  const toTitle = [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === '타이틀로'); toTitle?.click(); await vt.settle(3); vt.pump(2); await vt.settle(2);
  const afterTitleTimers = [...vt.timers.values()].map((r) => ({ id: r.id, ms: r.ms, createdVt: r.createdVt, stack: r.stack, cb: String(r.cb).slice(0, 200) }));
  // left after extra pumps (does it drain/fire?)
  vt.pump(60); await vt.settle(2);
  const after60f = [...vt.timers.values()].map((r) => ({ id: r.id, ms: r.ms, stack: r.stack }));
  vt.pump(120); await vt.settle(2);
  const after180f = [...vt.timers.values()].map((r) => ({ id: r.id, ms: r.ms }));
  const timers280_800 = vt.created.filter((c) => c.ms === 280 || c.ms === 800);
  return {
    defeat1, defeat2, afterTitleTimers, after60f, after180f,
    createdCount: vt.created.length,
    timers280_800_created: timers280_800,
    cleared280_800: vt.cleared.filter((c) => c.ms === 280 || c.ms === 800),
    canvasCount: document.querySelectorAll('canvas').length,
    titleTextSample: document.body.innerText.slice(0, 240),
    events,
  };
});
out.pageErrors = errors.slice(0, 3);
out.dbRequests = dbRequests.slice(0, 5);
await writeFile(join(OUT, 'timer-probe.json'), JSON.stringify(out, null, 2));
console.log(JSON.stringify({
  defeat1: out.defeat1, defeat2: out.defeat2,
  afterTitle: out.afterTitleTimers.map((t) => ({ ms: t.ms, stack0: t.stack[0], stack1: t.stack[1], stack2: t.stack[2], cb: t.cb })),
  after60f: out.after60f.map((t) => t.ms), after180f: out.after180f.map((t) => t.ms),
  created280_800: out.timers280_800_created.map((c) => ({ ms: c.ms, stack: c.stack.slice(0, 2), cb: c.cb })),
  cleared280_800: out.cleared280_800.length, pageErrors: out.pageErrors, dbRequests: out.dbRequests,
}, null, 2));
await browser.close();
server.close();
