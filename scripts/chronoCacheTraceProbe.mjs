/**
 * CMD-20261225-006 P3 — 모바일 모사(CPU 4×)에서 크로노 불가능 1단계의 프레임 시간을 CDP Trace 로 분해.
 *   FireAnimationFrame(게임 JS) vs Paint(캔버스 소프트웨어 래스터) vs rAF 간격.
 * 실행 예:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/chronoCacheTraceProbe.mjs --dir dist-baseline --label baseline --runs 3 \
 *        --out docs/data/chrono-cache-cmd006/perf/trace-baseline.json
 */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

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
const RUNS = Number(args.runs ?? 3);
const OUT = path.resolve(args.out ?? `docs/data/chrono-cache-cmd006/perf/trace-${LABEL}.json`);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.mp3': 'audio/mpeg', '.png': 'image/png', '.svg': 'image/svg+xml' };
const PORT = Number(process.env.QA_PORT ?? 4403);
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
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
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });

const chrono = async (page) => {
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 30000 });
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await page.locator('button', { hasText: '크로노' }).first().click();
  await page.waitForTimeout(150);
  await page.getByRole('button', { name: /불가능/ }).first().click();
  await page.waitForTimeout(100);
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  const b = page.getByRole('button', { name: /전투 시작/ }).first();
  await b.waitFor({ timeout: 20000 }); await page.waitForTimeout(150); await b.click();
};

async function measure({ label, cpu, viewport = { width: 390, height: 844 }, traceMs = 2000 }) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA_ANDROID });
  const page = await ctx.newPage();
  const client = await ctx.newCDPSession(page);
  if (cpu > 1) await client.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  await chrono(page);
  await page.waitForTimeout(2600);
  const events = [];
  const onData = (d) => events.push(...d.value);
  client.on('Tracing.dataCollected', onData);
  const done = new Promise((r) => client.once('Tracing.tracingComplete', r));
  await client.send('Tracing.start', { categories: 'devtools.timeline,blink,cc', transferMode: 'ReportEvents' });
  await page.waitForTimeout(traceMs);
  await client.send('Tracing.end');
  await done;
  client.off('Tracing.dataCollected', onData);
  const meta = events.filter((e) => e.ph === 'M' && e.name === 'thread_name');
  const mainTids = new Set(meta.filter((m) => m.args && m.args.name === 'CrRendererMain').map((m) => `${m.pid}:${m.tid}`));
  const onMain = events.filter((e) => e.ph === 'X' && typeof e.dur === 'number' && mainTids.has(`${e.pid}:${e.tid}`));
  const agg = {};
  for (const e of onMain) { agg[e.name] = agg[e.name] || { n: 0, dur: 0 }; agg[e.name].n += 1; agg[e.name].dur += e.dur; }
  const pick = (k) => (agg[k] ? { n: agg[k].n, avgMs: +(agg[k].dur / agg[k].n / 1000).toFixed(2), totalMs: +(agg[k].dur / 1000).toFixed(1) } : null);
  const gaps = await page.evaluate(() => new Promise((res) => {
    const ts = [];
    const loop = (t) => {
      ts.push(t);
      if (ts.length < 90) requestAnimationFrame(loop);
      else { const g = ts.slice(1).map((v, i) => v - ts[i]).sort((a, b) => a - b); res({ p50: +g[Math.floor(g.length / 2)].toFixed(1), p95: +g[Math.floor(g.length * 0.95)].toFixed(1), max: +g[g.length - 1].toFixed(1) }); }
    };
    requestAnimationFrame(loop);
  }));
  const top = Object.entries(agg).sort((a, b) => b[1].dur - a[1].dur).slice(0, 10).map(([k, v]) => ({ name: k, n: v.n, avgMs: +(v.dur / v.n / 1000).toFixed(2), totalMs: +(v.dur / 1000).toFixed(1) }));
  await ctx.close();
  const out = { label, cpu, rAFgap: gaps, FireAnimationFrame: pick('FireAnimationFrame'), Paint: pick('Paint'), Layout: pick('Layout'), UpdateLayoutTree: pick('UpdateLayoutTree'), top };
  console.log(`· trace ${LABEL} ${label}: rAF gap ${JSON.stringify(gaps)} | FireAnimationFrame ${JSON.stringify(out.FireAnimationFrame)} | Paint ${JSON.stringify(out.Paint)}`);
  return out;
}

const results = [];
try {
  for (let i = 0; i < RUNS; i += 1) {
    results.push(await measure({ label: `chrono-impossible1 mobile cpu4 #${i + 1}`, cpu: 4 }));
  }
  const med = (pickFn) => {
    const arr = results.map(pickFn).filter((v) => v != null).sort((a, b) => a - b);
    return arr.length ? { median: +arr[Math.floor(arr.length / 2)].toFixed(2), min: +arr[0].toFixed(2), max: +arr[arr.length - 1].toFixed(2) } : null;
  };
  const summary = {
    PaintAvgMs: med((r) => r.Paint && r.Paint.avgMs),
    PaintN: med((r) => r.Paint && r.Paint.n),
    FireAnimationFrameAvgMs: med((r) => r.FireAnimationFrame && r.FireAnimationFrame.avgMs),
    rAFp50: med((r) => r.rAFgap.p50), rAFp95: med((r) => r.rAFgap.p95),
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), distDir: ROOT, env: '390×844 dpr2 isMobile · CDP CPU 4× · headless Chromium(소프트웨어 렌더)', traceMs: 2000, runs: RUNS, summary, results }, null, 2));
  console.log('summary', JSON.stringify(summary));
  console.log('saved', OUT);
} finally {
  await browser.close();
  server.close();
}
