/**
 * CMD-20261225-055 P0-B — Lowend 집중 교대 12회 재측정 + 원인 분리(제목 조작 가능·기존 패턴 연습 진입).
 *
 * 측정(320×568 dpr2 CPU 6×, Beta 6.4.7 `/workspace/BBS_beta_647_release_cmd052/dist` vs 최종 후보 `dist`):
 *  - 타이틀 조작 가능 시각 · 기존 패턴 연습 진입 시각(패턴 연습 클릭 → 선택 화면 준비)
 *  - 진입 분해: 클릭 → 첫 rAF(반응 프레임) · 진입 중 프레임 시간 · long task · 진입 중 추가 네트워크 요청(지연 청크 여부)
 *  - 선택 화면 DOM 규모(노드 수·버튼 수) — 선택 UI 렌더링 비용 구분용
 * 12회 교대(짝수 회 base→cand, 홀수 회 cand→base).
 *
 * 실행:
 *   BASE_DIST=/workspace/BBS_beta_647_release_cmd052/dist node scripts/beta650FocusPerf.mjs --runs 12 --out docs/data/beta-650/perf
 * 결과: docs/data/beta-650/perf/lowend-focus.json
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
const BASE_DIST = path.resolve(process.env.BASE_DIST ?? '/workspace/BBS_beta_647_release_cmd052/dist');
const CAND_DIST = path.resolve(args['cand-dist'] ?? 'dist');
const OUT_DIR = path.resolve(args.out ?? 'docs/data/beta-650/perf');
const RUNS = Number(args.runs ?? 12);
fs.mkdirSync(OUT_DIR, { recursive: true });

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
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
const bs = await serve(BASE_DIST);
const cs = await serve(CAND_DIST);
const URLS = { base: `http://127.0.0.1:${bs.address().port}/BBS/`, cand: `http://127.0.0.1:${cs.address().port}/BBS/` };

const SCRIPT = `(() => {
  const norm = (s) => (s || '').replace(/\\s+/g, ' ').trim();
  const usable = (el) => {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    const cx = r.left + r.width / 2; const cy = r.top + r.height / 2;
    if (cy < 0 || cy > innerHeight || cx < 0 || cx > innerWidth) return false;
    const top = document.elementFromPoint(cx, cy);
    return top === el || el.contains(top);
  };
  const t = window.__t = { dcl: null, load: null, interactive: null, practiceStart: null, practiceReady: null, firstRafAfterClick: null, entryFrames: [], longtasks: [], resBefore: 0, lastTick: null };
  try {
    new PerformanceObserver((l) => { for (const e of l.getEntries()) t.longtasks.push(Math.round(e.duration)); }).observe({ type: 'longtask' });
  } catch { /* noop */ }
  const tick = (ts) => {
    const now = performance.now();
    if (t.interactive === null) {
      const btns = [...document.querySelectorAll('button')].filter((b) => !b.disabled);
      if (btns.some(usable)) t.interactive = now;
    }
    if (t.practiceStart !== null && t.practiceReady === null) {
      if (t.firstRafAfterClick === null) t.firstRafAfterClick = now;
      if (t.lastTick !== null) t.entryFrames.push(Math.round((now - t.lastTick) * 10) / 10);
      const h = [...document.querySelectorAll('h1')].find((el) => norm(el.innerText) === '패턴 연습');
      const tier = [...document.querySelectorAll('button')].find((b) => norm(b.innerText).includes('강화형'));
      const tr = tier ? tier.getBoundingClientRect() : null;
      if (h && tr && tr.width > 0 && tr.height > 0) t.practiceReady = now;
    }
    t.lastTick = now;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  document.addEventListener('DOMContentLoaded', () => { t.dcl = performance.now(); });
  window.addEventListener('load', () => { t.load = performance.now(); });
})();`;

const browser = await chromium.launch({ headless: true, args: ['--disable-gpu', '--disable-dev-shm-usage'] });

async function one(build) {
  const ctx = await browser.newContext({ viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA_ANDROID });
  const page = await ctx.newPage();
  await page.route('**/rest/v1/**', (r) => r.abort());
  await page.addInitScript(SCRIPT);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  const reqs = [];
  page.on('request', (r) => { if (r.url().includes('/assets/')) reqs.push(r.url().split('/').pop()); });
  await page.goto(URLS[build], { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForFunction('window.__t.interactive !== null', null, { timeout: 20000 });
  await page.waitForFunction('window.__t.load !== null', null, { timeout: 20000 }).catch(() => {});
  const before = await page.evaluate(() => ({
    interactive: window.__t.interactive, dcl: window.__t.dcl, load: window.__t.load,
    resBefore: performance.getEntriesByType('resource').length, reqCount: 0,
    titleButtons: document.querySelectorAll('button').length,
  }));
  const reqsAtTitle = reqs.length;
  // 연습 화면 진입: 패턴 연습 클릭
  await page.evaluate(() => { window.__t.practiceStart = performance.now(); window.__t.practiceReady = null; window.__t.firstRafAfterClick = null; window.__t.entryFrames = []; window.__t.longtasks = []; window.__t.resBefore = performance.getEntriesByType('resource').length; });
  const btn = page.getByRole('button', { name: '패턴 연습' });
  await btn.scrollIntoViewIfNeeded();
  await btn.tap({ timeout: 8000 }).catch(async () => { await btn.click(); });
  await page.waitForFunction('window.__t.practiceReady !== null', null, { timeout: 15000 });
  const after = await page.evaluate(() => {
    const t = window.__t;
    const res = performance.getEntriesByType('resource').slice(t.resBefore).map((r) => ({ name: r.name.split('/').pop(), transfer: r.transferSize ?? 0, duration: Math.round(r.duration) }));
    return {
      practiceStart: t.practiceStart, practiceReady: t.practiceReady, firstRafAfterClick: t.firstRafAfterClick,
      entryFrames: t.entryFrames, longtasks: t.longtasks, resources: res,
      domNodes: document.querySelectorAll('*').length, practiceButtons: document.querySelectorAll('button').length,
      detailsCount: document.querySelectorAll('details').length,
    };
  });
  const reqsAfterPractice = reqs.slice(reqsAtTitle);
  await ctx.close();
  const r1 = (x) => Math.round(x * 10) / 10;
  return {
    build,
    titleInteractiveMs: r1(before.interactive),
    dclMs: before.dcl === null ? null : r1(before.dcl),
    loadMs: before.load === null ? null : r1(before.load),
    practiceEntryMs: r1(after.practiceReady - after.practiceStart),
    clickToFirstRafMs: r1(after.firstRafAfterClick - after.practiceStart),
    entryFrames: after.entryFrames,
    longtasksDuringEntry: after.longtasks,
    resourcesDuringPracticeEntry: after.resources,
    assetRequestsAfterTitle: reqsAfterPractice,
    domNodesPractice: after.domNodes,
    practiceButtons: after.practiceButtons,
    detailsCountPractice: after.detailsCount,
  };
}

const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const r1 = (x) => Math.round(x * 10) / 10;
const pctl = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))]; };

const runs = [];
// 워밍업 1회씩(측정 제외)
for (const b of ['base', 'cand']) await one(b);
for (let i = 0; i < RUNS; i += 1) {
  const order = i % 2 === 0 ? ['base', 'cand'] : ['cand', 'base'];
  for (const b of order) {
    const r = await one(b);
    runs.push({ round: i + 1, ...r });
    console.log(`focus ${i + 1} ${b}: title=${r.titleInteractiveMs}ms practice=${r.practiceEntryMs}ms clickToRaf=${r.clickToFirstRafMs}ms longtasks=${r.longtasksDuringEntry.length} dom=${r.domNodesPractice} res=${r.resourcesDuringPracticeEntry.length}`);
  }
}
const agg = {};
for (const b of ['base', 'cand']) {
  const rs = runs.filter((r) => r.build === b);
  const title = rs.map((r) => r.titleInteractiveMs);
  const prac = rs.map((r) => r.practiceEntryMs);
  const raf = rs.map((r) => r.clickToFirstRafMs);
  const frames = rs.flatMap((r) => r.entryFrames);
  agg[b] = {
    n: rs.length,
    title: { values: title, median: r1(median(title)), min: Math.min(...title), max: Math.max(...title), mean: r1(title.reduce((a, c) => a + c, 0) / title.length), p95: r1(pctl(title, 0.95)) },
    practiceEntry: { values: prac, median: r1(median(prac)), min: Math.min(...prac), max: Math.max(...prac), mean: r1(prac.reduce((a, c) => a + c, 0) / prac.length), p95: r1(pctl(prac, 0.95)) },
    clickToFirstRaf: { values: raf, median: r1(median(raf)), min: Math.min(...raf), max: Math.max(...raf), p95: r1(pctl(raf, 0.95)) },
    entryFrames: { count: frames.length, median: r1(median(frames)), max: Math.max(...frames), over33: frames.filter((x) => x > 33.4).length, over50: frames.filter((x) => x > 50).length },
    longtasks: { runsWithAny: rs.filter((r) => r.longtasksDuringEntry.length > 0).length, total: rs.reduce((a, r) => a + r.longtasksDuringEntry.length, 0), maxDuration: Math.max(0, ...rs.flatMap((r) => r.longtasksDuringEntry)) },
    resourcesDuringEntry: { runsWithAny: rs.filter((r) => r.resourcesDuringPracticeEntry.length > 0).length, names: [...new Set(rs.flatMap((r) => r.resourcesDuringPracticeEntry.map((x) => x.name)))] },
    assetRequestsAfterTitle: [...new Set(rs.flatMap((r) => r.assetRequestsAfterTitle))],
    domNodesPractice: rs[0].domNodesPractice, practiceButtons: rs[0].practiceButtons, detailsCountPractice: rs[0].detailsCountPractice,
  };
}
const paired = runs.filter((r) => r.build === 'cand').map((c) => {
  const b = runs.find((r) => r.round === c.round && r.build === 'base');
  return { round: c.round, titleDiffMs: r1(c.titleInteractiveMs - b.titleInteractiveMs), practiceDiffMs: r1(c.practiceEntryMs - b.practiceEntryMs), clickToRafDiffMs: r1(c.clickToFirstRafMs - b.clickToFirstRafMs) };
});
const out = {
  env: 'lowend', label: 'Lowend 320×568 dpr2 CPU 6× · touch', runs: RUNS, finishedAt: new Date().toISOString(),
  baseline: { dist: BASE_DIST }, candidate: { dist: CAND_DIST },
  agg, paired,
  pairedMedians: { titleDiffMs: r1(median(paired.map((p) => p.titleDiffMs))), practiceDiffMs: r1(median(paired.map((p) => p.practiceDiffMs))), clickToRafDiffMs: r1(median(paired.map((p) => p.clickToRafDiffMs))) },
  measurements: runs,
};
fs.writeFileSync(path.join(OUT_DIR, 'lowend-focus.json'), JSON.stringify(out, null, 2));
console.log('agg', JSON.stringify({ base: { title: agg.base.title.median, practice: agg.base.practiceEntry.median }, cand: { title: agg.cand.title.median, practice: agg.cand.practiceEntry.median }, pairedMedians: out.pairedMedians }));
await browser.close(); bs.close(); cs.close();
