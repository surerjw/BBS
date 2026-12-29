/**
 * CMD-20261225-060 P0-C — Beta 6.5.0 라이브 vs Beta 6.5.1 최종 후보 누적 성능·전송 비용 매트릭스.
 *
 * 환경: Desktop(1280×800 dpr1 CPU 1×) · Mobile(390×844 dpr2 CPU 4×) · Lowend(320×568 dpr2 CPU 6×)
 * 각 환경 3회 교대(base→cand / cand→base 반전) · 같은 세션.
 * 측정: 타이틀 조작 가능 시각(interactive) · DCL · load · long task ·
 *       4보스 최초 진입(보스전 도전 → 전투 시작 버튼) · 재입장 · 결과 화면 진입 · 패턴 연습 진입 ·
 *       단계별 신규 로드 자산(초기 index/css / load 후 지연 청크 / 보스 최초 진입 / 재입장 / 결과 / 연습)의 실제 파일 크기·gzip 비용 분리.
 *
 * 실행(환경별 1회, 셸 300초 이내):
 *   BASE_DIST=/workspace/BBS_beta_650_release_cmd055/dist node scripts/beta651PerfMatrix.mjs --env=desktop
 * 결과: docs/data/beta-651/release/perf/perf-matrix-<env>.json
 */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { initScript as qaInitScript, readState } from './recordsGrowthUxCmd059Lib.mjs';

const args = {};
for (let i = 2; i < process.argv.length; i += 1) {
  const k = process.argv[i];
  if (!k.startsWith('--')) continue;
  const eq = k.indexOf('=');
  if (eq > 0) { args[k.slice(2, eq)] = k.slice(eq + 1); continue; }
  const next = process.argv[i + 1];
  if (next === undefined || next.startsWith('--')) args[k.slice(2)] = true;
  else { args[k.slice(2)] = next; i += 1; }
}
const ENV = String(args.env ?? 'desktop');
const RUNS = Number(args.runs ?? 3);
const BASE_DIST = path.resolve(process.env.BASE_DIST ?? '/workspace/BBS_beta_650_release_cmd055/dist');
const CAND_DIST = path.resolve(args['cand-dist'] ?? 'dist');
const OUT_DIR = path.resolve(args.out ?? 'docs/data/beta-651/release/perf');
fs.mkdirSync(OUT_DIR, { recursive: true });

const ENVS = {
  desktop: { viewport: { width: 1280, height: 800 }, dpr: 1, cpu: 1, mobile: false, ua: null, label: 'Desktop 1280×800 dpr1 CPU 1×' },
  mobile: { viewport: { width: 390, height: 844 }, dpr: 2, cpu: 4, mobile: true, ua: 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36', label: 'Mobile 390×844 dpr2 CPU 4×' },
  lowend: { viewport: { width: 320, height: 568 }, dpr: 2, cpu: 6, mobile: true, ua: 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36', label: 'Lowend 320×568 dpr2 CPU 6×' },
};
const E = ENVS[ENV];
if (!E) throw new Error(`unknown env ${ENV}`);

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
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
const DISTS = { base: BASE_DIST, cand: CAND_DIST };

function assetCost(build, fileName) {
  const dir = DISTS[build];
  const rel = fileName.startsWith('audio/') ? path.join('audio', fileName.slice(6)) : path.join('assets', fileName);
  const f = path.join(dir, rel);
  if (!fs.existsSync(f)) return null;
  const b = fs.readFileSync(f);
  return { file: fileName, bytes: b.length, gzip: path.extname(f) === '.mp3' ? b.length : gzipSync(b, { level: 9 }).length };
}
const summarize = (build, fileNames) => {
  const items = fileNames.map((n) => assetCost(build, n)).filter(Boolean);
  return { files: items, bytes: items.reduce((a, c) => a + c.bytes, 0), gzip: items.reduce((a, c) => a + c.gzip, 0) };
};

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
  const t = window.__t = { dcl: null, load: null, interactive: null, longtasks: [], marks: [] };
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) t.longtasks.push({ start: Math.round(e.startTime), dur: Math.round(e.duration) }); }).observe({ type: 'longtask' }); } catch { /* noop */ }
  const tick = (ts) => {
    const now = performance.now();
    if (t.interactive === null) {
      const btns = [...document.querySelectorAll('button')].filter((b) => !b.disabled);
      if (btns.some(usable)) t.interactive = now;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  document.addEventListener('DOMContentLoaded', () => { t.dcl = performance.now(); });
  window.addEventListener('load', () => { t.load = performance.now(); });
  window.__resNow = () => performance.getEntriesByType('resource').map((r) => r.name.split('/').pop());
})();`;

const browser = await chromium.launch({ headless: true, args: ['--disable-gpu', '--disable-dev-shm-usage'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitState(page, pred, timeout = 9000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const st = await readState(page);
    if (st && pred(st)) return st;
    await page.waitForTimeout(40);
  }
  return null;
}

async function one(build) {
  const ctx = await browser.newContext({
    viewport: E.viewport, deviceScaleFactor: E.dpr, isMobile: E.mobile, hasTouch: E.mobile,
    ...(E.ua ? { userAgent: E.ua } : {}),
  });
  await ctx.addInitScript(() => { window.__SEED_BEST = { schemaVersion: 1, updatedAt: '2026-12-29T00:00:00.000Z', records: [] }; window.__SEED_ACH__ = { schemaVersion: 1, updatedAt: '2026-12-29T00:00:00.000Z', unlocks: [], storage: 'local', notice: null, pendingSave: false, pendingReason: null }; });
  await ctx.addInitScript(qaInitScript);
  const page = await ctx.newPage();
  await page.route('**/rest/v1/**', (r) => r.abort());
  await page.addInitScript(SCRIPT);
  const cdp = await ctx.newCDPSession(page);
  if (E.cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: E.cpu });
  const reqs = [];
  page.on('request', (r) => { const u = r.url(); if (u.includes('/BBS/')) reqs.push(u.split('/BBS/')[1]); });
  const seen = new Set();
  const stageAssets = async () => {
    const now = await page.evaluate(() => window.__resNow());
    const fresh = [];
    for (const n of now) { if (!seen.has(n)) { seen.add(n); fresh.push(n); } }
    return fresh;
  };
  const t = (ms) => Math.round(ms * 10) / 10;

  await page.goto(URLS[build], { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForFunction('window.__t.interactive !== null', null, { timeout: 25000 });
  await page.waitForFunction('window.__t.load !== null', null, { timeout: 25000 }).catch(() => {});
  await page.waitForTimeout(350);
  const titleT = await page.evaluate(() => ({ interactive: window.__t.interactive, dcl: window.__t.dcl, load: window.__t.load }));
  const stages = {};
  const stageTimes = {};
  stages.title = await stageAssets();

  // 4보스 최초 진입 → 결과 화면 → 타이틀로 → 재입장 → 타이틀로(헤더 2회)
  for (const boss of ['chrono', 'gearknight', 'void', 'mirror']) {
    if (boss !== 'chrono') {
      await page.getByRole('button', { name: /보스 변경/ }).click();
      await page.getByRole('heading', { name: '보스 선택' }).waitFor({ timeout: 5000 });
      await page.waitForTimeout(80);
      await page.locator('button', { hasText: { chrono: '크로노', gearknight: '기어 나이트', void: '보이드', mirror: '미러' }[boss] }).first().click();
      await page.waitForTimeout(100);
    }
    const diff = page.locator('button', { hasText: '무한' }).filter({ has: page.locator('span') }).first();
    await diff.click();
    await page.waitForTimeout(60);
    const t0 = Date.now();
    await page.getByRole('button', { name: /보스전 도전/ }).click();
    await page.getByRole('button', { name: /전투 시작/ }).waitFor({ timeout: 15000 });
    const firstEntryMs = Date.now() - t0;
    stages[`firstEntry:${boss}`] = await stageAssets();
    await page.getByRole('button', { name: /전투 시작/ }).click();
    await waitState(page, (s) => s.overlay === 'bossTurn' || s.overlay === 'playerTurn' || s.overlay === 'transition');
    // 결과 화면 진입(강제 패배 · 결정적 클록)
    await page.evaluate(() => window.__qaPatchClock?.(133000));
    await page.waitForTimeout(80);
    const t1 = Date.now();
    await page.evaluate(() => window.__qaForceDefeat?.());
    await waitState(page, (s) => s.overlay === 'defeat', boss === 'mirror' ? 20000 : 9000);
    await page.waitForSelector('text=패배...', { timeout: 5000 }).catch(() => {});
    const resultEntryMs = Date.now() - t1;
    stages[`result:${boss}`] = await stageAssets();
    // 타이틀로(결과 오버레이 버튼)
    await page.locator('div.absolute.inset-0.z-10').filter({ hasText: /패배\.\.\./ }).last().getByRole('button', { name: '타이틀로', exact: true }).click();
    await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 8000 });
    await page.waitForTimeout(80);
    // 재입장
    const t2 = Date.now();
    await page.getByRole('button', { name: /보스전 도전/ }).click();
    await page.getByRole('button', { name: /전투 시작/ }).waitFor({ timeout: 12000 });
    const reentryMs = Date.now() - t2;
    stages[`reentry:${boss}`] = await stageAssets();
    // 타이틀로(헤더: 인트로 오버레이 아래에 있으므로 DOM click 2회 — 1차 무장, 2차 기록 없이 나가기)
    await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((el) => /타이틀로/.test(el.innerText)); b?.click(); });
    await page.waitForTimeout(80);
    await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((el) => /기록 없이 나가기/.test(el.innerText)); b?.click(); });
    await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 8000 });
    await page.waitForTimeout(80);
    stages[`toTitle:${boss}`] = await stageAssets();
    stageTimes[`firstEntry:${boss}`] = firstEntryMs;
    stageTimes[`result:${boss}`] = resultEntryMs;
    stageTimes[`reentry:${boss}`] = reentryMs;
  }
  // 패턴 연습 진입(타이틀 → 패턴 연습 화면 준비)
  const pt0 = Date.now();
  const pbtn = page.getByRole('button', { name: '패턴 연습' });
  await pbtn.scrollIntoViewIfNeeded();
  await pbtn.click();
  await page.waitForFunction(() => [...document.querySelectorAll('h1')].some((el) => (el.innerText || '').trim() === '패턴 연습'), null, { timeout: 12000 });
  await page.waitForTimeout(100);
  const practiceEntryMs = Date.now() - pt0;
  stages.practice = await stageAssets();
  const longtasks = await page.evaluate(() => window.__t.longtasks);
  await ctx.close();

  const costs = {};
  for (const [k, v] of Object.entries(stages)) costs[k] = summarize(build, v);
  return {
    build,
    titleInteractiveMs: t(titleT.interactive), dclMs: titleT.dcl === null ? null : t(titleT.dcl), loadMs: titleT.load === null ? null : t(titleT.load),
    ...stageTimes, practiceEntryMs,
    longtasks: { count: longtasks.length, totalMs: longtasks.reduce((a, c) => a + c.dur, 0), maxMs: Math.max(0, ...longtasks.map((c) => c.dur)) },
    stages, costs,
  };
}

const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const pctl = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))]; };
const r1 = (x) => Math.round(x * 10) / 10;

const runs = [];
for (let i = 0; i < RUNS; i += 1) {
  const order = i % 2 === 0 ? ['base', 'cand'] : ['cand', 'base'];
  for (const b of order) {
    const r = await one(b);
    runs.push({ round: i + 1, ...r });
    console.log(`${ENV} run${i + 1} ${b}: title=${r.titleInteractiveMs}ms practice=${r.practiceEntryMs}ms chronoEntry=${r['firstEntry:chrono']}ms chronoReentry=${r['reentry:chrono']}ms chronoResult=${r['result:chrono']}ms`);
  }
}
const metricKeys = ['titleInteractiveMs', 'dclMs', 'loadMs', 'practiceEntryMs',
  ...['chrono', 'gearknight', 'void', 'mirror'].flatMap((b) => [`firstEntry:${b}`, `reentry:${b}`, `result:${b}`])];
const agg = {};
for (const b of ['base', 'cand']) {
  const rs = runs.filter((r) => r.build === b);
  agg[b] = {};
  for (const k of metricKeys) {
    const vals = rs.map((r) => r[k]).filter((v) => typeof v === 'number');
    if (vals.length === 0) continue;
    agg[b][k] = { median: r1(median(vals)), min: Math.min(...vals), max: Math.max(...vals), p95: r1(pctl(vals, 0.95)), values: vals };
  }
  agg[b].longtasks = { perRun: rs.map((r) => r.longtasks), totalCount: rs.reduce((a, r) => a + r.longtasks.count, 0), maxMs: Math.max(...rs.map((r) => r.longtasks.maxMs)) };
}
const paired = runs.filter((r) => r.build === 'cand').map((c) => {
  const b = runs.find((r) => r.round === c.round && r.build === 'base');
  const out = { round: c.round };
  for (const k of metricKeys) out[k] = r1(c[k] - b[k]);
  return out;
});
const pairedMedians = {};
for (const k of metricKeys) pairedMedians[k] = r1(median(paired.map((p) => p[k])));
const costByStage = {};
for (const k of [...runs[0].stages ? Object.keys(runs.find((r) => r.build === 'cand').stages) : []]) {
  const c = runs.find((r) => r.build === 'cand');
  const b = runs.find((r) => r.build === 'base');
  costByStage[k] = { base: b.costs[k], cand: c.costs[k], deltaBytes: (c.costs[k]?.bytes ?? 0) - (b.costs[k]?.bytes ?? 0), deltaGzip: (c.costs[k]?.gzip ?? 0) - (b.costs[k]?.gzip ?? 0) };
}
const pct = (cand, base) => base === 0 ? null : Number((((cand - base) / base) * 100).toFixed(2));
const changes = {};
for (const k of metricKeys) {
  if (agg.base[k] && agg.cand[k]) changes[k] = { baseMedian: agg.base[k].median, candMedian: agg.cand[k].median, deltaMs: r1(agg.cand[k].median - agg.base[k].median), pct: pct(agg.cand[k].median, agg.base[k].median), pairedMedianMs: pairedMedians[k] };
}
const out = {
  env: ENV, envLabel: E.label, runs: RUNS, at: new Date().toISOString(),
  baseline: { dist: BASE_DIST }, candidate: { dist: CAND_DIST },
  agg, paired, pairedMedians, changes, costByStage, measurements: runs,
};
fs.writeFileSync(path.join(OUT_DIR, `perf-matrix-${ENV}.json`), JSON.stringify(out, null, 2));
console.log('changes', JSON.stringify(Object.fromEntries(Object.entries(changes).map(([k, v]) => [k, `${v.baseMedian}→${v.candMedian} (${v.pct}%)`]))));
await browser.close(); bs.close(); cs.close();
