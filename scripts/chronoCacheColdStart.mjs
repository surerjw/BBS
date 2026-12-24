/**
 * CMD-20261225-006 P3 — 콜드 캐시 생성 비용: 첫 전투 프레임(캐시 최초 생성 프레임)의 작업 시간·Canvas 콜 수.
 *   전투 시작 클릭 직전부터 관측해 첫 rAF(게임 tick 1)부터 프레임별 dur·calls를 기록한다.
 * 실행 예:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/chronoCacheColdStart.mjs --dir dist-baseline --label baseline --runs 5 \
 *        --out docs/data/chrono-cache-cmd006/perf/cold-baseline.json
 */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { commonPerfInstrument } from './lib/commonPerfInstrument.mjs';

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i += 1) {
    const k = argv[i];
    if (!k.startsWith('--')) continue;
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) args[k.slice(2)] = true;
    else { args[k.slice(2)] = next; i += 1; }
  }
  return args;
}
const args = parseArgs(process.argv);
const ROOT = path.resolve(args.dir ?? 'dist');
const LABEL = args.label ?? 'baseline';
const RUNS = Number(args.runs ?? 5);
const ENVS = (args.envs ?? 'desktop,mobile').split(',').map((s) => s.trim());
const OUT = path.resolve(args.out ?? `docs/data/chrono-cache-cmd006/perf/cold-${LABEL}.json`);
const PORT = Number(process.env.QA_PORT ?? 4404);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.mp3': 'audio/mpeg', '.png': 'image/png', '.svg': 'image/svg+xml' };
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const CFG = {
  desktop: { viewport: { width: 1280, height: 800 }, dpr: 1, mobile: false, touch: false, cpu: 1 },
  mobile: { viewport: { width: 390, height: 844 }, dpr: 2, mobile: true, touch: true, ua: UA_ANDROID, cpu: 4 },
};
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

async function one(envName, run) {
  const cfg = CFG[envName];
  const context = await browser.newContext({ viewport: cfg.viewport, deviceScaleFactor: cfg.dpr, isMobile: cfg.mobile, hasTouch: cfg.touch, userAgent: cfg.ua, locale: 'ko-KR' });
  await context.addInitScript(commonPerfInstrument, {});
  const page = await context.newPage();
  const client = await context.newCDPSession(page);
  if (cfg.cpu > 1) await client.send('Emulation.setCPUThrottlingRate', { rate: cfg.cpu });
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 30000 });
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await page.locator('button', { hasText: '크로노' }).first().click();
  await page.waitForTimeout(120);
  await page.getByRole('button', { name: /불가능/ }).first().click();
  await page.waitForTimeout(80);
  // 관측 시작 → 보스전 도전(전투 화면 마운트) → 첫 rAF(인트로 첫 프레임, 캐시 최초 생성 프레임)부터 기록
  await page.evaluate(() => window.__cp.observe(true, 4000));
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  const start = page.getByRole('button', { name: /전투 시작/ }).first();
  await start.waitFor({ timeout: 20000 });
  await page.waitForTimeout(120);
  await start.click();
  await page.waitForTimeout(500);
  const raw = await page.evaluate(() => { window.__cp.observe(false); return window.__cp.takeFrames(); });
  await context.close();
  // 전투 화면 마운트 직후 게임 rAF만(calls>0) 남긴다.
  const gameFrames = raw.frames.filter((f) => f.calls > 0);
  const first = gameFrames.slice(0, 24).map((f) => ({ dur: f.dur, calls: f.calls }));
  const coldIdx = first.findIndex((f) => f.calls >= 1500); // 인트로 첫 프레임 = 아레나 전체 드로우 프레임
  return {
    env: envName, run,
    coldFrame: coldIdx >= 0 ? first[coldIdx] : null,
    coldFrameIndex: coldIdx,
    first12: first.slice(Math.max(0, coldIdx), Math.max(0, coldIdx) + 12),
    steadyAvgDur: +(gameFrames.slice(Math.max(0, coldIdx) + 12).reduce((a, f) => a + f.dur, 0) / Math.max(1, gameFrames.length - Math.max(0, coldIdx) - 12)).toFixed(3),
    errors: raw.errors.slice(0, 3),
  };
}

const results = [];
try {
  for (const envName of ENVS) {
    for (let i = 0; i < RUNS; i += 1) {
      const r = await one(envName, i + 1);
      results.push(r);
      console.log(`· cold ${LABEL} ${envName} #${i + 1}: frame1 dur ${r.coldFrame?.dur}ms calls ${r.coldFrame?.calls} | frame2 ${r.first12[1]?.dur}ms calls ${r.first12[1]?.calls} | frame3 ${r.first12[2]?.dur}ms | steadyAvg ${r.steadyAvgDur}ms`);
    }
  }
  const med = (arr) => { const s = [...arr].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };
  const summary = {};
  for (const envName of ENVS) {
    const rs = results.filter((r) => r.env === envName && r.coldFrame);
    summary[envName] = {
      runs: rs.length,
      coldFrameDurMedian: med(rs.map((r) => r.coldFrame.dur)),
      coldFrameDurAll: rs.map((r) => r.coldFrame.dur),
      coldFrameCallsAll: rs.map((r) => r.coldFrame.calls),
      frame2DurMedian: med(rs.map((r) => r.first12[1]?.dur ?? null).filter((v) => v != null)),
      steadyAvgDurMedian: med(rs.map((r) => r.steadyAvgDur)),
    };
  }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), distDir: ROOT, label: LABEL, summary, results }, null, 2));
  console.log('summary', JSON.stringify(summary));
  console.log('saved', OUT);
} finally {
  await browser.close();
  server.close();
}
