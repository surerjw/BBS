/**
 * CMD-20261225-054 P5 — 반격 타이밍 전용 연습 후보 전용 성능 측정(후보만, 비교는 초기 로딩 스크립트 결과 사용).
 *
 * 측정:
 *  - 반격 전용 연습 진입 지연: 패턴 연습 화면에서 '기본형' 클릭 → 인트로 '연습 시작' 클릭 → 첫 반격 창(playerTurn)까지(ms)
 *  - 반격 전용 연습 창 6초 프레임: rAF FPS · p95 프레임 · 50ms 초과 프레임 · 게임 틱/초(60 목표)
 *  - 비교 참고용 같은 세션 기존 패턴 연습(첫 공격 창) 6초 프레임
 * 환경: desktop 1280×800 CPU1 · mobile 390×844 dpr2 CPU4 · lowend 320×568 dpr2 CPU6
 *
 * 실행:
 *   PATH=/workspace/tools/node20/bin:$PATH PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/counterPracticeCmd054Perf.mjs --env lowend --runs 3 --out docs/data/counter-practice-impl-cmd054/perf
 */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {
  gotoTitle, openPractice, chooseBoss, toggleCounterOnly, clickTier, launchQa, writeResult,
} from './counterPracticeCmd054Lib.mjs';

const args = {};
for (let i = 2; i < process.argv.length; i += 1) {
  const k = process.argv[i];
  if (!k.startsWith('--')) continue;
  const next = process.argv[i + 1];
  if (next === undefined || next.startsWith('--')) args[k.slice(2)] = true;
  else { args[k.slice(2)] = next; i += 2; }
}
const ENV_ARG = args.env ?? 'lowend';
const RUNS = Number(args.runs ?? 3);
const OUT_DIR = path.resolve(args.out ?? 'docs/data/counter-practice-impl-cmd054/perf');
fs.mkdirSync(OUT_DIR, { recursive: true });
const CAND_DIST = path.resolve('dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const ENVS = {
  desktop: { label: 'Desktop 1280×800 dpr1 · CPU 1×', viewport: { width: 1280, height: 800 }, dpr: 1, mobile: false, touch: false, cpu: 1 },
  mobile: { label: 'Mobile 390×844 dpr2 · CPU 4×', viewport: { width: 390, height: 844 }, dpr: 2, mobile: true, touch: true, ua: UA_ANDROID, cpu: 4 },
  lowend: { label: 'Lowend 320×568 dpr2 · CPU 6×', viewport: { width: 320, height: 568 }, dpr: 2, mobile: true, touch: true, ua: UA_ANDROID, cpu: 6 },
};
const envCfg = ENVS[ENV_ARG];
const server = await new Promise((resolve) => {
  const s = http.createServer((req, res) => {
    let u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (u.startsWith('/BBS/')) u = u.slice(5);
    if (!u || u === '/') u = 'index.html';
    const f = path.join(CAND_DIST, path.normalize(u));
    if (!f.startsWith(CAND_DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(fs.readFileSync(f));
  });
  s.listen(0, '127.0.0.1', () => resolve(s));
});
const URL_BASE = `http://127.0.0.1:${server.address().port}/BBS/`;

const FRAME_RECORDER = `(() => {
  window.__frames = [];
  const orig = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => orig((ts) => { window.__frames.push(ts); cb(ts); });
})();`;

const browser = await chromium.launch({ headless: true, args: ['--disable-gpu', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'] });
const cleanups = [];
const { initScript } = await import('./counterPracticeCmd054Lib.mjs');
const runs = [];
for (let round = 1; round <= RUNS; round += 1) {
  const context = await browser.newContext({ viewport: envCfg.viewport, deviceScaleFactor: envCfg.dpr, isMobile: envCfg.mobile, hasTouch: envCfg.touch, ...(envCfg.ua ? { userAgent: envCfg.ua } : {}) });
  await context.addInitScript(initScript, { virtual: false, fxOff: false });
  await context.addInitScript(FRAME_RECORDER);
  const page = await context.newPage();
  await page.route('**/rest/v1/**', (r) => r.abort());
  if (envCfg.cpu > 1) { const cdp = await context.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: envCfg.cpu }); }
  await gotoTitle(page, URL_BASE);
  await openPractice(page);
  await chooseBoss(page, 'chrono');
  await toggleCounterOnly(page, 'chrono');
  // 진입 지연: 기본형 클릭 → 연습 시작 표시 → 클릭 → playerTurn
  const introReadyMs = await page.evaluate(() => new Promise((resolve) => {
    const b = [...document.querySelectorAll('[data-practice-start-bar] button')].find((x) => x.innerText.trim().startsWith('기본형'));
    const t0 = performance.now(); b.click();
    const loop = () => {
      const sb = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === '연습 시작');
      if (sb && sb.getBoundingClientRect().width > 0) resolve(Math.round((performance.now() - t0) * 10) / 10);
      else if (performance.now() - t0 > 4000) resolve(-1);
      else requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }));
  await page.waitForFunction(() => window.__qaCp?.()?.overlay === 'playerTurn' || [...document.querySelectorAll('button')].some((b) => b.innerText.trim() === '연습 시작'), null, { timeout: 8000 }).catch(() => {});
  const startMs = await page.evaluate(() => new Promise((resolve) => {
    const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === '연습 시작');
    const t0 = performance.now(); b.click();
    const loop = () => {
      const c = window.__qaCp?.();
      if (c && c.overlay === 'playerTurn') resolve(Math.round((performance.now() - t0) * 10) / 10);
      else if (performance.now() - t0 > 5000) resolve(-1);
      else requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }));
  // 6초 프레임 수집 (입력 없이 창 반복)
  await page.evaluate(() => { window.__frames.length = 0; });
  await page.waitForTimeout(6000);
  const sample = await page.evaluate(() => {
    const f = window.__frames.slice();
    const deltas = [];
    for (let i = 1; i < f.length; i += 1) deltas.push(f[i] - f[i - 1]);
    const dur = f.length > 1 ? (f[f.length - 1] - f[0]) / 1000 : 0;
    const sorted = [...deltas].sort((a, b) => a - b);
    const p95 = sorted.length ? sorted[Math.floor(0.95 * (sorted.length - 1))] : 0;
    const c = window.__qaCp?.();
    return { frames: f.length, durationSec: Math.round(dur * 100) / 100, fps: dur > 0 ? Math.round((f.length / dur) * 100) / 100 : 0, p95Ms: Math.round(p95 * 10) / 10, over50: deltas.filter((d) => d > 50).length, maxFrameMs: deltas.length ? Math.round(Math.max(...deltas) * 10) / 10 : 0, tick: c?.tick, cpWindow: c?.cpWindow, cpPhase: c?.cpPhase };
  });
  // 기존 패턴 연습(같은 보스·기본형, 토글 해제) 진입 → 6초 프레임
  await page.getByRole('button', { name: '타이틀로', exact: true }).click();
  await page.waitForTimeout(120);
  await openPractice(page);
  await chooseBoss(page, 'chrono');
  await clickTier(page, 'basic');
  await page.getByRole('button', { name: '연습 시작' }).waitFor({ timeout: 8000 });
  await page.getByRole('button', { name: '연습 시작' }).click();
  await page.waitForFunction(() => window.__qaRead?.()?.overlay === 'bossTurn', null, { timeout: 8000 });
  await page.evaluate(() => { window.__frames.length = 0; });
  await page.waitForTimeout(6000);
  const patternSample = await page.evaluate(() => {
    const f = window.__frames.slice();
    const deltas = [];
    for (let i = 1; i < f.length; i += 1) deltas.push(f[i] - f[i - 1]);
    const dur = f.length > 1 ? (f[f.length - 1] - f[0]) / 1000 : 0;
    const sorted = [...deltas].sort((a, b) => a - b);
    const p95 = sorted.length ? sorted[Math.floor(0.95 * (sorted.length - 1))] : 0;
    const s = window.__qaRead?.();
    return { frames: f.length, durationSec: Math.round(dur * 100) / 100, fps: dur > 0 ? Math.round((f.length / dur) * 100) / 100 : 0, p95Ms: Math.round(p95 * 10) / 10, over50: deltas.filter((d) => d > 50).length, maxFrameMs: deltas.length ? Math.round(Math.max(...deltas) * 10) / 10 : 0, tick: s?.tick, bullets: s?.bullets };
  });
  runs.push({ round, env: ENV_ARG, introReadyMs, startMs, totalEntryMs: introReadyMs > 0 && startMs > 0 ? Math.round((introReadyMs + startMs) * 10) / 10 : -1, counterPractice: sample, patternPractice: patternSample });
  console.log(`${ENV_ARG} round ${round}: entry intro=${introReadyMs}ms start=${startMs}ms total=${introReadyMs + startMs}ms · counter fps=${sample.fps} p95=${sample.p95Ms}ms >50=${sample.over50} · pattern fps=${patternSample.fps} p95=${patternSample.p95Ms}ms >50=${patternSample.over50}`);
  await context.close();
}
const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const r1 = (x) => Math.round(x * 10) / 10;
const agg = {
  entryTotalMs: { median: r1(median(runs.map((r) => r.totalEntryMs).filter((x) => x > 0))), values: runs.map((r) => r.totalEntryMs) },
  introReadyMs: { median: r1(median(runs.map((r) => r.introReadyMs).filter((x) => x > 0))), values: runs.map((r) => r.introReadyMs) },
  startMs: { median: r1(median(runs.map((r) => r.startMs).filter((x) => x > 0))), values: runs.map((r) => r.startMs) },
  counterFps: { median: r1(median(runs.map((r) => r.counterPractice.fps))), values: runs.map((r) => r.counterPractice.fps) },
  counterP95: { median: r1(median(runs.map((r) => r.counterPractice.p95Ms))), values: runs.map((r) => r.counterPractice.p95Ms) },
  counterOver50: runs.map((r) => r.counterPractice.over50),
  patternFps: { median: r1(median(runs.map((r) => r.patternPractice.fps))), values: runs.map((r) => r.patternPractice.fps) },
  patternP95: { median: r1(median(runs.map((r) => r.patternPractice.p95Ms))), values: runs.map((r) => r.patternPractice.p95Ms) },
  patternOver50: runs.map((r) => r.patternPractice.over50),
};
writeResult(path.join(OUT_DIR, `counter-practice-${ENV_ARG}.json`), { env: ENV_ARG, label: envCfg.label, runs: RUNS, finishedAt: new Date().toISOString(), agg, measurements: runs });
console.log('agg', JSON.stringify(agg));
await browser.close();
server.close();
