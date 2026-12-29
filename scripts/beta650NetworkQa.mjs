/**
 * CMD-20261225-055 P0-B — 초기·연습·전투 진입 실제 네트워크 요청 시점 + 번들/gzip/공유 청크 회계.
 * Beta 6.4.7(기준 dist) vs 최종 후보(dist) 비교.
 *  - 타이틀 초기 실행 경로에 신규 공용 청크(counterPractice) · 보스 청크가 유입되지 않는지 확인
 *  - 공유 청크(구 achievementTrackers → counterPractice) 전송량 증가와 초기 JS 증가를 구분
 * 실행: BASE_DIST=/workspace/BBS_beta_647_release_cmd052/dist node scripts/beta650NetworkQa.mjs
 * 결과: docs/data/beta-650/perf/network-assets.json
 */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const BASE_DIST = path.resolve(process.env.BASE_DIST ?? '/workspace/BBS_beta_647_release_cmd052/dist');
const CAND_DIST = path.resolve('dist');
const OUT = path.resolve('docs/data/beta-650/perf/network-assets.json');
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

const staticAssets = (dir) => {
  const out = {};
  for (const f of fs.readdirSync(path.join(dir, 'assets')).sort()) {
    const buf = fs.readFileSync(path.join(dir, 'assets', f));
    out[f] = { bytes: buf.length, gzip: zlib.gzipSync(buf, { level: 9 }).length };
  }
  return out;
};

const browser = await chromium.launch({ headless: true, args: ['--disable-gpu', '--disable-dev-shm-usage'] });
const bs = await serve(BASE_DIST);
const cs = await serve(CAND_DIST);
const URLS = { base: `http://127.0.0.1:${bs.address().port}/BBS/`, cand: `http://127.0.0.1:${cs.address().port}/BBS/` };

async function trace(url) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.route('**/rest/v1/**', (r) => r.abort());
  const reqs = [];
  page.on('requestfinished', (req) => {
    const u = req.url();
    if (!u.includes('/assets/') && !u.includes('title.mp3')) return;
    reqs.push(u.split('/').slice(-1)[0]);
  });
  await page.goto(url, { waitUntil: 'load', timeout: 30000 });
  await page.waitForTimeout(700);
  const title = [...reqs];
  const titleTiming = await page.evaluate(() => performance.getEntriesByType('resource').map((r) => ({ name: r.name.split('/').slice(-1)[0], startMs: Math.round(r.startTime), durationMs: Math.round(r.duration), transfer: r.transferSize ?? 0, initiator: r.initiatorType })).filter((r) => r.name.includes('.js') || r.name.includes('.css') || r.name.includes('title.mp3')));
  const loadMark = await page.evaluate(() => Math.round(performance.timing.loadEventEnd - performance.timing.navigationStart));
  const beforePractice = reqs.length;
  await page.getByRole('button', { name: '패턴 연습' }).click();
  await page.waitForTimeout(700);
  const practice = reqs.slice(beforePractice);
  const beforeBattle = reqs.length;
  await page.getByRole('button', { name: '기본형' }).first().click();
  await page.waitForTimeout(150);
  await page.getByRole('button', { name: '연습 시작' }).click();
  await page.waitForTimeout(900);
  const battle = reqs.slice(beforeBattle);
  await ctx.close();
  return { title, titleTiming, loadEventEndMs: loadMark, practice, battle };
}

const data = { at: new Date().toISOString(), base: { dist: BASE_DIST, distSize: staticAssets(BASE_DIST) }, cand: { dist: CAND_DIST, distSize: staticAssets(CAND_DIST) }, requests: {} };
for (const b of ['base', 'cand']) {
  const r = await trace(URLS[b]);
  data.requests[b] = r;
  console.log(b, 'title:', r.title.join(', '), '| practice+:', r.practice.join(', '), '| battle+:', r.battle.join(', '));
}
fs.writeFileSync(OUT, JSON.stringify(data, null, 2));
await browser.close();
bs.close(); cs.close();
