/**
 * CMD-20261225-005 P3 보조 — 단일 보스 반복 왕복에서 GC 후 JS heap 추이(장기 누수 여부).
 * 실행 예:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/commonPerfLeakProbe.mjs --boss=크로노 --trips=24 --out=docs/data/common-perf-cmd005/p3
 *
 * 각 왕복: 타이틀 → 보스전 도전 → 전투 시작 → 약 1.2초 전투 → 타이틀로 → 0.95초 정착(BGM 페이드 소진)
 * → CDP HeapProfiler.collectGarbage ×2 → performance.memory.usedJSHeapSize.
 */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { commonPerfInstrument } from './lib/commonPerfInstrument.mjs';

const argv = process.argv.slice(2);
const arg = (name, dflt) => { const hit = argv.find((a) => a.startsWith(`--${name}=`)); return hit ? hit.slice(name.length + 3) : dflt; };
const BOSS = arg('boss', '크로노');
const COUNT = Number(arg('trips', 24));
const OUT = path.resolve(arg('out', 'docs/data/common-perf-cmd005/p3'));
const ROOT = path.resolve('dist');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.mp3': 'audio/mpeg', '.png': 'image/png' };
const PORT = 4401;
const server = http.createServer((req, res) => {
  let u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (u.startsWith('/BBS/')) u = u.slice(5);
  if (!u || u === '/') u = 'index.html';
  const f = path.join(ROOT, path.normalize(u));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
  const ext = path.extname(f);
  const gz = ['.html', '.js', '.css'].includes(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
  const body = gz ? zlib.gzipSync(fs.readFileSync(f)) : fs.readFileSync(f);
  res.writeHead(200, { 'Content-Type': MIME[ext] ?? 'application/octet-stream', 'Content-Length': String(body.length), ...(gz ? { 'Content-Encoding': 'gzip' } : {}) });
  res.end(body);
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.addInitScript(commonPerfInstrument, { virtualHz: 0 });
const page = await ctx.newPage();
const client = await ctx.newCDPSession(page);
await client.send('HeapProfiler.enable').catch(() => {});
const heap = async () => {
  await client.send('HeapProfiler.collectGarbage').catch(() => {}); await sleep(100);
  await client.send('HeapProfiler.collectGarbage').catch(() => {}); await sleep(100);
  return page.evaluate(() => +(performance.memory.usedJSHeapSize / 1048576).toFixed(2));
};
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'domcontentloaded' });
await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 20000 });
await sleep(500);
const series = [await heap()];
for (let i = 0; i < COUNT; i += 1) {
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await page.locator('button', { hasText: BOSS }).first().click();
  await sleep(100);
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  const st = page.getByRole('button', { name: /전투 시작|연습 시작/ }).first();
  await st.waitFor({ timeout: 20000 }); await sleep(80); await st.click();
  await sleep(1200);
  await page.getByRole('button', { name: /^타이틀로$/ }).first().click();
  await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 20000 });
  await sleep(950);
  series.push(await heap());
  process.stdout.write(`${i + 1}:${series[series.length - 1]} `);
}
console.log('');
fs.mkdirSync(OUT, { recursive: true });
const doc = { boss: BOSS, trips: COUNT, heapSeries: series, errors, note: '타이틀 기준선(series[0]) → n회 왕복 후 GC heap(MB). 0.95초 정착 후 측정.' };
fs.writeFileSync(path.join(OUT, `leak-probe-${BOSS === '크로노' ? 'chrono' : BOSS === '기어 나이트' ? 'gearknight' : BOSS === '보이드' ? 'void' : BOSS === '미러' ? 'mirror' : 'other'}.json`), JSON.stringify(doc, null, 2));
console.log('series', series.join(','));
await browser.close();
server.close();
