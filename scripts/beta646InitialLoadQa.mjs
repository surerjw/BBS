/**
 * CMD-20261225-049 P1 — 초기 로딩·접근성 최종 검증 (Beta 6.4.5 vs Beta 6.4.6 최종 후보, 같은 세션 5회 교대).
 *
 * 실행:
 *   PATH=/workspace/tools/node20/bin:$PATH PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/beta646InitialLoadQa.mjs --env desktop --runs 5 --out docs/data/beta-646/release/p1
 *   (--env all 이면 5환경 순차 — 셸 300초 상한 때문에 환경별 실행 권장)
 *   BASE_DIST=/workspace/BBS_beta_646_baseline645/dist (기본값)
 *
 * 환경: desktop 1280×800 dpr1 CPU1 · mobile 390×844 dpr2 CPU4 · lowend 320×568 dpr2 CPU6 ·
 *       tablet 768×1024 dpr2 CPU1(touch) · largefont 390×844 dpr2 CPU1 + html 20px
 * 측정: 타이틀 조작 가능 시각(첫 usable 버튼) · 연습 화면 진입 · 전투 진입 · 연습 선택/전투 인트로 프레임 안정성(FPS·p95·>33/50ms)
 *       · 후보 레이아웃/터치/큰 글꼴/스크롤/버튼 44px/가로 넘침 0.
 * 결과: <out>/<env>.json (+ 통합은 analyze 단계에서)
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
const BASE_DIST = path.resolve(process.env.BASE_DIST ?? '/workspace/BBS_beta_646_baseline645/dist');
const CAND_DIST = path.resolve(args['cand-dist'] ?? 'dist');
const OUT_DIR = path.resolve(args.out ?? 'docs/data/beta-646/release/p1');
const RUNS = Number(args.runs ?? 5);
const ENV_ARG = args.env ?? 'desktop';
fs.mkdirSync(OUT_DIR, { recursive: true });

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const ENVS = {
  desktop: { label: 'Desktop 1280×800 dpr1 · CPU 1×', viewport: { width: 1280, height: 800 }, dpr: 1, mobile: false, touch: false, cpu: 1 },
  mobile: { label: 'Mobile 390×844 dpr2 · CPU 4×', viewport: { width: 390, height: 844 }, dpr: 2, mobile: true, touch: true, ua: UA_ANDROID, cpu: 4 },
  lowend: { label: 'Lowend 320×568 dpr2 · CPU 6×', viewport: { width: 320, height: 568 }, dpr: 2, mobile: true, touch: true, ua: UA_ANDROID, cpu: 6 },
  tablet: { label: 'Tablet 768×1024 dpr2 · CPU 1× · 터치', viewport: { width: 768, height: 1024 }, dpr: 2, mobile: true, touch: true, ua: UA_ANDROID, cpu: 1 },
  largefont: { label: 'LargeFont 390×844 dpr2 · CPU 1× · html 20px', viewport: { width: 390, height: 844 }, dpr: 2, mobile: true, touch: true, ua: UA_ANDROID, cpu: 1, largeFont: true },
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
const URLS = {
  base: `http://127.0.0.1:${baseServer.address().port}/BBS/`,
  cand: `http://127.0.0.1:${candServer.address().port}/BBS/`,
};
const distInfo = (dir) => {
  const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  const m = html.match(/assets\/index-[A-Za-z0-9_-]+\.js/);
  return m ? { file: m[0], bytes: fs.statSync(path.join(dir, m[0])).size } : null;
};

const MEASURE_SCRIPT = `
(() => {
  const t = { dcl: null, load: null, interactive: null, practiceStart: null, practiceReady: null, battleStart: null, battleReady: null, firstRaf: null };
  window.__t = t;
  window.__trec = null;
  const norm = (s) => (s || '').replace(/\\s+/g, ' ').trim();
  const usable = (el) => {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    const cx = r.left + r.width / 2; const cy = r.top + r.height / 2;
    if (cy < 0 || cy > window.innerHeight || cx < 0 || cx > window.innerWidth) return false;
    const top = document.elementFromPoint(cx, cy);
    return top === el || el.contains(top);
  };
  const findBtn = (label) => [...document.querySelectorAll('button')].find((b) => norm(b.innerText).includes(label));
  const tick = () => {
    const now = performance.now();
    if (t.firstRaf === null) t.firstRaf = now;
    if (t.interactive === null) {
      const bs = [...document.querySelectorAll('button')].filter((b) => !b.disabled);
      if (bs.some(usable)) t.interactive = now;
    }
    if (t.practiceStart !== null && t.practiceReady === null) {
      const h = [...document.querySelectorAll('h1')].find((el) => norm(el.innerText) === '패턴 연습');
      const tier = [...document.querySelectorAll('button')].find((b) => norm(b.innerText).includes('강화형'));
      const tr = tier ? tier.getBoundingClientRect() : null;
      if (h && tr && tr.width > 0 && tr.height > 0) t.practiceReady = now;
    }
    if (t.battleStart !== null && t.battleReady === null) {
      const canvas = document.querySelector('canvas');
      if (canvas && norm(document.body.innerText).includes('연습')) t.battleReady = now;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  document.addEventListener('DOMContentLoaded', () => { t.dcl = performance.now(); });
  window.addEventListener('load', () => { t.load = performance.now(); });
  window.__recStart = (dur) => {
    const rec = { times: [], t0: performance.now(), dur, done: false, last: null };
    window.__trec = rec;
    const loop = (ts) => {
      if (window.__trec !== rec || rec.done) return;
      if (rec.last !== null) rec.times.push(ts - rec.last);
      rec.last = ts;
      if (performance.now() - rec.t0 >= rec.dur) { rec.done = true; return; }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  };
  window.__recGet = () => window.__trec ? { done: window.__trec.done, times: window.__trec.times.slice() } : null;
  window.__setLargeFont = () => { document.documentElement.style.fontSize = '20px'; };
})();
`;

function stats(times) {
  if (!times.length) return { n: 0, fps: 0, p95: 0, max: 0, over33: 0, over50: 0 };
  const sorted = [...times].sort((a, b) => a - b);
  const sum = times.reduce((a, b) => a + b, 0);
  const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
  return {
    n: times.length,
    fps: Math.round((1000 * times.length / sum) * 100) / 100,
    p95: Math.round(p95 * 10) / 10,
    max: Math.round(sorted[sorted.length - 1] * 10) / 10,
    over33: times.filter((x) => x > 33.4).length,
    over50: times.filter((x) => x > 50).length,
  };
}

const browser = await chromium.launch({ headless: true, args: ['--disable-gpu', '--disable-dev-shm-usage'] });

async function measureRun(build, envCfg) {
  const context = await browser.newContext({
    viewport: envCfg.viewport, deviceScaleFactor: envCfg.dpr, isMobile: envCfg.mobile, hasTouch: envCfg.touch,
    ...(envCfg.ua ? { userAgent: envCfg.ua } : {}),
  });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  await page.route('**/rest/v1/**', (r) => r.abort());
  await page.addInitScript(MEASURE_SCRIPT);
  if (envCfg.cpu > 1) {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: envCfg.cpu });
  }
  const run = { build, ok: false, pageErrors };
  try {
    const t0 = Date.now();
    await page.goto(URLS[build], { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction('window.__t.interactive !== null', null, { timeout: 20000 });
    await page.waitForFunction('window.__t.load !== null', null, { timeout: 20000 }).catch(() => {});
    const title = await page.evaluate(() => ({ ...window.__t }));
    run.titleInteractiveMs = Math.round((title.interactive ?? 0) * 10) / 10;
    run.dclMs = title.dcl === null ? null : Math.round(title.dcl * 10) / 10;
    run.loadMs = title.load === null ? null : Math.round(title.load * 10) / 10;
    run.firstRafMs = title.firstRaf === null ? null : Math.round(title.firstRaf * 10) / 10;

    // 연습 화면 진입
    await page.evaluate(() => { window.__t.practiceStart = performance.now(); window.__t.practiceReady = null; });
    if (envCfg.touch) {
      const btn = page.getByRole('button', { name: '패턴 연습' });
      await btn.scrollIntoViewIfNeeded();
      await btn.tap({ timeout: 8000 }).catch(async () => { await btn.click(); });
    } else {
      await page.getByRole('button', { name: '패턴 연습' }).click();
    }
    await page.waitForFunction('window.__t.practiceReady !== null', null, { timeout: 15000 });
    const practice = await page.evaluate(() => window.__t.practiceReady - window.__t.practiceStart);
    run.practiceEntryMs = Math.round(practice * 10) / 10;

    // 연습 선택 화면 프레임 안정성(1.2초)
    await page.evaluate(() => window.__recStart(1200));
    await page.waitForFunction('window.__trec && window.__trec.done', null, { timeout: 10000 });
    run.practiceFrames = stats(await page.evaluate(() => window.__recGet().times));

    // 전투 진입 (연습 시작 · 기본형)
    await page.evaluate(() => { window.__t.battleStart = performance.now(); window.__t.battleReady = null; window.__recStart(1500); });
    const startBtn = page.locator('button').filter({ hasText: '기본형' }).first();
    await startBtn.scrollIntoViewIfNeeded();
    if (envCfg.touch) await startBtn.tap({ timeout: 8000 }).catch(async () => { await startBtn.click(); });
    else await startBtn.click();
    await page.waitForFunction('window.__t.battleReady !== null', null, { timeout: 15000 });
    run.battleEntryMs = Math.round((await page.evaluate(() => window.__t.battleReady - window.__t.battleStart)) * 10) / 10;
    await page.waitForFunction('window.__trec && window.__trec.done', null, { timeout: 10000 });
    run.battleFrames = stats(await page.evaluate(() => window.__recGet().times));
    run.totalWallMs = Date.now() - t0;
    run.ok = true;
  } catch (e) {
    run.error = String(e).slice(0, 300);
  }
  await context.close();
  return run;
}

async function layoutPass(envCfg) {
  const context = await browser.newContext({
    viewport: envCfg.viewport, deviceScaleFactor: envCfg.dpr, isMobile: envCfg.mobile, hasTouch: envCfg.touch,
    ...(envCfg.ua ? { userAgent: envCfg.ua } : {}),
  });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  await page.route('**/rest/v1/**', (r) => r.abort());
  if (envCfg.cpu > 1) {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: envCfg.cpu });
  }
  const L = { checks: [], pageErrors };
  const check = (name, ok, detail) => { L.checks.push({ name, ok: Boolean(ok), ...(detail === undefined ? {} : { detail }) }); };
  await page.goto(URLS.cand, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction('window.__t && window.__t.load !== null', null, { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(200);
  const titleLayout = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth > window.innerWidth,
    docW: document.documentElement.scrollWidth, innerW: window.innerWidth,
    scrollable: document.documentElement.scrollHeight > window.innerHeight,
  }));
  L.title = titleLayout;
  check('title 가로 넘침 0', !titleLayout.overflow, titleLayout);

  const openFn = async () => {
    const b = page.getByRole('button', { name: '패턴 연습' });
    await b.scrollIntoViewIfNeeded();
    if (envCfg.touch) await b.tap({ timeout: 8000 }).catch(async () => { await b.click(); });
    else await b.click();
    await page.waitForTimeout(150);
  };
  await openFn();
  const practiceLayout = async (label) => page.evaluate((labelArg) => {
    const root = document.querySelector('[aria-label="연습할 보스 선택"]')?.parentElement ?? document;
    const buttons = [...root.querySelectorAll('button')].map((b) => {
      const r = b.getBoundingClientRect();
      return { text: (b.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 30), h: Math.round(r.height), w: Math.round(r.width), visible: r.width > 0 && r.height > 0 };
    }).filter((b) => b.visible);
    const bar = document.querySelector('div.sticky.bottom-0');
    const br = bar ? bar.getBoundingClientRect() : null;
    const barBtns = [...document.querySelectorAll('div.sticky.bottom-0 button')].map((b) => {
      const r = b.getBoundingClientRect();
      return { text: (b.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 30), h: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom) };
    });
    return {
      label: labelArg,
      overflow: document.documentElement.scrollWidth > window.innerWidth,
      docW: document.documentElement.scrollWidth, innerW: window.innerWidth,
      smallButtons: buttons.filter((b) => b.h < 44),
      barVisible: br ? br.top >= 0 && br.bottom <= window.innerHeight + 1 : false,
      barBtns,
      maxScroll: (() => { window.scrollTo(0, 99999); const y = window.scrollY; window.scrollTo(0, 0); return y; })(),
      scrollH: document.documentElement.scrollHeight, innerH: window.innerHeight,
    };
  }, label);
  let pl = await practiceLayout('practice');
  L.practice = pl;
  check('practice 가로 넘침 0', !pl.overflow, { docW: pl.docW, innerW: pl.innerW });
  check('practice 모든 버튼 44px 이상', pl.smallButtons.length === 0, pl.smallButtons);
  check('practice 하단 시작 바 화면 안', pl.barVisible && pl.barBtns.length === 2 && pl.barBtns.every((b) => b.h >= 44 && b.top >= 0 && b.bottom <= envCfg.viewport.height + 1), pl.barBtns);
  check('practice 세로 스크롤 가능/화면 안', pl.maxScroll > 0 || pl.scrollH <= pl.innerH, { maxScroll: pl.maxScroll, scrollH: pl.scrollH, innerH: pl.innerH });

  // 터치: 보스(보이드) 탭 → 패턴(특이점 붕괴) 탭 → 선택 반영 확인
  if (envCfg.touch) {
    const voidBtn = page.locator('[role="group"][aria-label="연습할 보스 선택"] button', { hasText: '보이드' });
    await voidBtn.scrollIntoViewIfNeeded();
    await voidBtn.tap({ timeout: 8000 }).catch(async () => { await voidBtn.click(); });
    await page.waitForTimeout(80);
    const patBtn = page.locator('[role="group"][aria-label="연습할 패턴 선택"] button').filter({ hasText: '중력 반전' });
    await patBtn.scrollIntoViewIfNeeded();
    await patBtn.tap({ timeout: 8000 }).catch(async () => { await patBtn.click(); });
    await page.waitForTimeout(80);
    const tapped = await page.evaluate(() => ({
      boss: [...document.querySelectorAll('[aria-label="연습할 보스 선택"] button[aria-pressed="true"]')].map((b) => b.innerText.trim()),
      pattern: [...document.querySelectorAll('[aria-label="연습할 패턴 선택"] button[aria-pressed="true"]')].map((b) => b.innerText.split('\n')[0].trim()),
      heading: document.querySelector('div.sticky.bottom-0 p')?.innerText.replace(/\s+/g, ' ').trim(),
    }));
    L.touchTap = tapped;
    check('터치 탭 선택 반영', tapped.boss[0] === '보이드' && tapped.pattern[0] === '중력 반전', tapped);
  }

  // 미러 옵션 펼침 — 13개 44px · 넘침 0
  await page.locator('[role="group"][aria-label="연습할 보스 선택"] button', { hasText: '미러' }).click();
  await page.waitForTimeout(60);
  await page.locator('details summary').click();
  await page.waitForTimeout(80);
  const mirror = await page.evaluate(() => {
    const bs = [...document.querySelectorAll('details button')].map((b) => { const r = b.getBoundingClientRect(); return { text: b.innerText.replace(/\s+/g, ' ').trim(), h: Math.round(r.height) }; });
    return { count: bs.length, small: bs.filter((b) => b.h < 44), overflow: document.documentElement.scrollWidth > window.innerWidth };
  });
  L.mirror = mirror;
  check('미러 옵션 13개 44px+ 넘침 0', mirror.count === 13 && mirror.small.length === 0 && !mirror.overflow, mirror);
  await page.locator('details summary').click();
  await page.waitForTimeout(40);

  // 큰 글꼴(20px): 가로 넘침 0 · 자연 세로 스크롤 · 시작 바/버튼 접근 · 포커스 가림 0
  await page.evaluate(() => { document.documentElement.style.fontSize = '20px'; window.scrollTo(0, 0); });
  await page.waitForTimeout(100);
  const big = await page.evaluate(() => {
    window.scrollTo(0, 99999); const maxScroll = window.scrollY; window.scrollTo(0, 0);
    const bar = document.querySelector('div.sticky.bottom-0')?.getBoundingClientRect();
    const btns = [...document.querySelectorAll('div.sticky.bottom-0 button')].map((b) => { const r = b.getBoundingClientRect(); return { h: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom) }; });
    return { overflow: document.documentElement.scrollWidth > window.innerWidth, docW: document.documentElement.scrollWidth, innerW: window.innerWidth, maxScroll, scrollH: document.documentElement.scrollHeight, innerH: window.innerHeight, barVisible: bar ? bar.top >= 0 && bar.bottom <= window.innerHeight + 1 : false, btns };
  });
  // 시작 버튼 포커스 → 가려짐 0
  await page.locator('div.sticky.bottom-0 button').first().focus();
  await page.waitForTimeout(60);
  const focusCheck = await page.evaluate(() => {
    const el = document.activeElement; const r = el.getBoundingClientRect();
    return { text: (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 30), visible: r.top >= 0 && r.bottom <= window.innerHeight + 1 };
  });
  L.largeFont = { ...big, focusCheck };
  check('큰 글꼴 20px 가로 넘침 0', !big.overflow, { docW: big.docW, innerW: big.innerW });
  check('큰 글꼴 세로 스크롤 가능', big.maxScroll > 0 || big.scrollH <= big.innerH, { maxScroll: big.maxScroll });
  check('큰 글꼴 시작 바·버튼 화면 안', big.barVisible && big.btns.length === 2 && big.btns.every((b) => b.top >= 0 && b.bottom <= big.innerH + 1), big.btns);
  check('큰 글꼴 시작 버튼 포커스 가시', focusCheck.visible, focusCheck);
  L.pageErrors = pageErrors;
  L.failed = L.checks.filter((c) => !c.ok).map((c) => c.name);
  await context.close();
  return L;
}

// 워밍업(브라우저 콜드 스타트 제거 — 측정 제외): 각 서버를 한 번씩 방문한다.
for (const build of ['base', 'cand']) {
  const ctx = await browser.newContext({ viewport: ENVS.desktop.viewport });
  const pg = await ctx.newPage();
  await pg.route('**/rest/v1/**', (r) => r.abort());
  await pg.goto(URLS[build], { waitUntil: 'domcontentloaded' }).catch(() => {});
  await pg.waitForTimeout(400);
  await ctx.close();
}

const envKeys = ENV_ARG === 'all' ? Object.keys(ENVS) : ENV_ARG.split(',').map((s) => s.trim());
for (const envKey of envKeys) {
  const envCfg = ENVS[envKey];
  if (!envCfg) throw new Error(`unknown env ${envKey}`);
  const runs = [];
  // 5회 교대(회차마다 순서 회전: 짝수회 base→cand, 홀수회 cand→base)
  for (let i = 0; i < RUNS; i += 1) {
    const order = i % 2 === 0 ? ['base', 'cand'] : ['cand', 'base'];
    for (const build of order) {
      const r = await measureRun(build, envCfg);
      runs.push({ round: i + 1, ...r });
      console.log(`${envKey} round ${i + 1} ${build}: title=${r.titleInteractiveMs}ms practice=${r.practiceEntryMs}ms battle=${r.battleEntryMs}ms pFps=${r.practiceFrames?.fps} bFps=${r.battleFrames?.fps} ok=${r.ok}${r.error ? ` err=${r.error}` : ''}`);
    }
  }
  const layout = await layoutPass(envCfg);
  console.log(`${envKey} layout: ${layout.checks.length - layout.failed.length}/${layout.checks.length} pass${layout.failed.length ? ` FAIL ${layout.failed.join(', ')}` : ''}`);
  const out = {
    env: envKey, label: envCfg.label, runs: RUNS, baseline: distInfo(BASE_DIST), candidate: distInfo(CAND_DIST),
    measurements: runs, layout, finishedAt: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(OUT_DIR, `${envKey}.json`), JSON.stringify(out, null, 2));
}
await browser.close();
baseServer.close();
candServer.close();
console.log('done', envKeys.join(','));
