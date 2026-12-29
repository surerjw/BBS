/**
 * CMD-20261225-052 P1 보완 — 일반 전투 진입 시간(베타 6.4.6 vs 후보 교대) · 연습 반복 재시작 지연(후보).
 * beta646InitialLoadQa.mjs(타이틀 조작 가능·연습 화면 진입·연습 전투 진입·FPS·레이아웃)와 함께 사용.
 *
 * 실행:
 *   PATH=/workspace/tools/node20/bin:$PATH PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   BASE_DIST=/workspace/BBS_beta_646_release_cmd049/dist node scripts/beta647PerfExtra.mjs --env lowend --runs 6 --out docs/data/beta-647/perf
 */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const args = {};
for (let i = 2; i < process.argv.length; i += 1) {
  const k = process.argv[i];
  if (!k.startsWith('--')) continue;
  const next = process.argv[i + 1];
  if (next === undefined || next.startsWith('--')) args[k.slice(2)] = true;
  else { args[k.slice(2)] = next; i += 1; }
}
const BASE_DIST = path.resolve(process.env.BASE_DIST ?? '/workspace/BBS_beta_646_release_cmd049/dist');
const CAND_DIST = path.resolve(args['cand-dist'] ?? 'dist');
const OUT_DIR = path.resolve(args.out ?? 'docs/data/beta-647/perf');
const RUNS = Number(args.runs ?? 6);
const ENV_ARG = args.env ?? 'lowend';
fs.mkdirSync(OUT_DIR, { recursive: true });

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const ENVS = {
  lowend: { label: 'Lowend 320×568 dpr2 · CPU 6×', viewport: { width: 320, height: 568 }, dpr: 2, mobile: true, touch: true, ua: UA_ANDROID, cpu: 6 },
  tablet: { label: 'Tablet 768×1024 dpr2 · CPU 1× · 터치', viewport: { width: 768, height: 1024 }, dpr: 2, mobile: true, touch: true, ua: UA_ANDROID, cpu: 1 },
};
function serve(distDir) {
  const server = http.createServer((req, res) => {
    let u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (u.startsWith('/BBS/')) u = u.slice(5);
    if (!u || u === '/') u = 'index.html';
    const f = path.join(distDir, path.normalize(u));
    if (!f.startsWith(distDir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(fs.readFileSync(f));
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r(server)));
}
const baseServer = await serve(BASE_DIST);
const candServer = await serve(CAND_DIST);
const URLS = { base: `http://127.0.0.1:${baseServer.address().port}/BBS/`, cand: `http://127.0.0.1:${candServer.address().port}/BBS/` };

const QA_TICK = `(() => {
  window.__qaTick = () => {
    const canvas = [...document.querySelectorAll('canvas')].find((c) => c.width === 480 && c.height === 480);
    if (!canvas) return null;
    const fk = Object.keys(canvas).find((k) => k.startsWith('__reactFiber$'));
    if (!fk) return null;
    let root = canvas[fk];
    while (root.return) root = root.return;
    const stack = [root]; let g = 0;
    while (stack.length && g < 6000) {
      g += 1; const f = stack.pop(); if (!f) continue;
      let hook = f.memoizedState; let hi = 0;
      while (hook && hi < 260) {
        const ms = hook.memoizedState;
        if (ms && typeof ms === 'object') {
          if (ms.current && typeof ms.current === 'object' && typeof ms.current.tick === 'number' && 'overlay' in ms.current) return { tick: ms.current.tick, overlay: ms.current.overlay };
          if (typeof ms.tick === 'number' && 'overlay' in ms && typeof ms.overlay === 'string') return { tick: ms.tick, overlay: ms.overlay };
        }
        hook = hook.next; hi += 1;
      }
      if (f.child) stack.push(f.child); if (f.sibling) stack.push(f.sibling);
    }
    return null;
  };
})();`;

const browser = await chromium.launch({ headless: true, args: ['--disable-gpu', '--disable-dev-shm-usage'] });
const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const r1 = (x) => Math.round(x * 10) / 10;

async function measure(build, envCfg) {
  const context = await browser.newContext({ viewport: envCfg.viewport, deviceScaleFactor: envCfg.dpr, isMobile: envCfg.mobile, hasTouch: envCfg.touch, ...(envCfg.ua ? { userAgent: envCfg.ua } : {}) });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  await page.route('**/rest/v1/**', (r) => r.abort());
  await page.addInitScript(QA_TICK);
  if (envCfg.cpu > 1) { const cdp = await context.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: envCfg.cpu }); }
  const out = { build, ok: false, pageErrors };
  try {
    await page.goto(URLS[build], { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.innerText.includes('보스전 도전')), null, { timeout: 20000 });
    await page.waitForTimeout(250);

    // 1) 일반 전투(기본 보스·기본 난이도) 진입: 보스전 도전 클릭 → 전투 시작 버튼 표시 → 클릭 → bossTurn
    const introMs = await page.evaluate(() => new Promise((resolve) => {
      const b = [...document.querySelectorAll('button')].find((x) => x.innerText.replace(/\s+/g, ' ').includes('보스전 도전'));
      const t0 = performance.now(); b.click();
      const loop = () => {
        const sb = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === '전투 시작');
        if (sb && sb.getBoundingClientRect().width > 0) resolve(Math.round((performance.now() - t0) * 10) / 10);
        else if (performance.now() - t0 > 4000) resolve(-1);
        else requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    }));
    out.normalIntroMs = introMs;
    const startMs = await page.evaluate(() => new Promise((resolve) => {
      const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === '전투 시작');
      const t0 = performance.now(); b.click();
      const loop = () => {
        const s = window.__qaTick();
        if (s && s.overlay === 'bossTurn') resolve(Math.round((performance.now() - t0) * 10) / 10);
        else if (performance.now() - t0 > 6000) resolve(-1);
        else requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    }));
    out.normalStartMs = startMs;
    out.normalTotalMs = introMs > 0 && startMs > 0 ? Math.round((introMs + startMs) * 10) / 10 : -1;

    // 2) 연습(후보 전용 기능) 반복 재시작 지연 — chrono 시곗바늘 기본형
    if (build === 'cand') {
      await page.goto(URLS[build], { waitUntil: 'domcontentloaded', timeout: 30000 });
      await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.innerText.includes('패턴 연습')), null, { timeout: 20000 });
      await page.waitForTimeout(200);
      await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.innerText.includes('패턴 연습')); b.scrollIntoView(); b.click(); });
      await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.innerText.trim().startsWith('기본형')), null, { timeout: 8000 });
      await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim().startsWith('기본형')); b.click(); });
      await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.innerText.trim() === '연습 시작'), null, { timeout: 8000 });
      const pStartMs = await page.evaluate(() => new Promise((resolve) => {
        const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === '연습 시작');
        const t0 = performance.now(); b.click();
        const loop = () => {
          const s = window.__qaTick();
          if (s && s.overlay === 'bossTurn') resolve(Math.round((performance.now() - t0) * 10) / 10);
          else if (performance.now() - t0 > 6000) resolve(-1);
          else requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
      }));
      out.practiceStartMs = pStartMs;
      const restartLat = [];
      for (let i = 0; i < 7; i += 1) {
        await page.waitForTimeout(180);
        const ms = await page.evaluate(() => new Promise((resolve) => {
          const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === '패턴 다시');
          const t0 = performance.now(); b.click();
          let frames = 0;
          const loop = () => {
            const s = window.__qaTick();
            if (s && s.overlay === 'bossTurn' && s.tick <= 6 && s.tick >= 1) resolve(Math.round((performance.now() - t0) * 10) / 10);
            else if (performance.now() - t0 > 3000) resolve(-1);
            else requestAnimationFrame(loop);
          };
          requestAnimationFrame(loop);
          void frames;
        }));
        restartLat.push(ms);
      }
      out.restartLatencyMs = restartLat;
    }
    out.ok = true;
  } catch (e) {
    out.error = String(e).slice(0, 300);
  }
  await context.close();
  return out;
}

const envCfg = ENVS[ENV_ARG];
const runs = [];
for (let i = 0; i < RUNS; i += 1) {
  const order = i % 2 === 0 ? ['base', 'cand'] : ['cand', 'base'];
  for (const build of order) {
    const r = await measure(build, envCfg);
    runs.push({ round: i + 1, ...r });
    console.log(`${ENV_ARG} extra round ${i + 1} ${build}: normalIntro=${r.normalIntroMs}ms normalStart=${r.normalStartMs}ms total=${r.normalTotalMs}ms${build === 'cand' ? ` practiceStart=${r.practiceStartMs}ms restart=${JSON.stringify(r.restartLatencyMs)}` : ''} ok=${r.ok}${r.error ? ` err=${r.error}` : ''}`);
  }
}
const summary = { env: ENV_ARG, label: envCfg.label, runs: RUNS, finishedAt: new Date().toISOString(), builds: {} };
for (const build of ['base', 'cand']) {
  const ok = runs.filter((r) => r.build === build && r.ok);
  const agg = (key) => { const v = ok.map((r) => r[key]).filter((x) => typeof x === 'number' && x > 0); return v.length ? { n: v.length, median: r1(median(v)), min: r1(Math.min(...v)), max: r1(Math.max(...v)), values: v.map(r1) } : null; };
  const restart = ok.flatMap((r) => r.restartLatencyMs ?? []).filter((x) => x > 0);
  summary.builds[build] = {
    okRuns: ok.length,
    normalIntroMs: agg('normalIntroMs'), normalStartMs: agg('normalStartMs'), normalTotalMs: agg('normalTotalMs'),
    practiceStartMs: agg('practiceStartMs'),
    restartLatencyMs: restart.length ? { n: restart.length, median: r1(median(restart)), min: r1(Math.min(...restart)), max: r1(Math.max(...restart)), values: restart.map(r1) } : null,
  };
}
fs.writeFileSync(path.join(OUT_DIR, `${ENV_ARG}-extra.json`), JSON.stringify({ ...summary, measurements: runs }, null, 2));
console.log('summary', JSON.stringify(summary.builds));
await browser.close(); baseServer.close(); candServer.close();
