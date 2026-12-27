/**
 * CMD-20261225-014 P0 — 오디오 생명주기: 시작 지연(첫 제스처→타이틀 BGM · 전투 시작→보스 BGM) ·
 * 동시 다운로드(겹침) · 디코드 · 자원 회수(복귀 후 활성 소스/AudioContext/버퍼 수거) · 로딩 중 다른 보스 전환.
 *   headless Chromium + commonPerfInstrument(오디오 카운트) + 자체 타이밍 훅. 소스 무변경.
 *
 * 실행 예:
 *   node scripts/commonPerfFinalCmd014Audio.mjs --dist /workspace/_cmd014_dist/636 --label v636 \
 *        --envs desktop,mobile,lowend --runs 5 --out docs/data/common-perf-final-cmd014/audio
 */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { commonPerfInstrument } from './lib/commonPerfInstrument.mjs';

function parseArgs(argv) {
  const a = {};
  for (let i = 2; i < argv.length; i += 1) {
    const k = argv[i]; if (!k.startsWith('--')) continue;
    const n = argv[i + 1];
    if (n === undefined || n.startsWith('--')) a[k.slice(2)] = true; else { a[k.slice(2)] = n; i += 1; }
  }
  return a;
}
const args = parseArgs(process.argv);
const DIST = path.resolve(args.dist ?? 'dist');
const LABEL = args.label ?? 'run';
const ENVS_ARG = String(args.envs ?? 'desktop,mobile,lowend').split(',').map((s) => s.trim()).filter(Boolean);
const RUNS = Number(args.runs ?? 5);
const OUT = path.resolve(args.out ?? 'docs/data/common-perf-final-cmd014/audio');
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.json': 'application/json', '.ico': 'image/x-icon' };
const ENVS = {
  desktop: { viewport: { width: 1280, height: 800 }, dpr: 1, mobile: false, touch: false, cpu: 1, net: null },
  mobile: { viewport: { width: 390, height: 844 }, dpr: 2, mobile: true, touch: true, ua: UA_ANDROID, cpu: 4, net: { latency: 150, downloadThroughput: 200000, uploadThroughput: 93750 } },
  lowend: { viewport: { width: 320, height: 568 }, dpr: 2, mobile: true, touch: true, ua: UA_ANDROID, cpu: 6, net: { latency: 150, downloadThroughput: 200000, uploadThroughput: 93750 } },
};
function createServer(rootDir) {
  const server = http.createServer((req, res) => {
    let u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (u.startsWith('/BBS/')) u = u.slice(5);
    if (!u || u === '/') u = 'index.html';
    const f = path.normalize(path.join(rootDir, u));
    if (!f.startsWith(rootDir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
    const ext = path.extname(f);
    const gz = ['.html', '.js', '.css', '.json'].includes(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
    const body = gz ? zlib.gzipSync(fs.readFileSync(f)) : fs.readFileSync(f);
    res.writeHead(200, { 'Content-Type': MIME[ext] ?? 'application/octet-stream', 'Content-Length': String(body.length), 'Cache-Control': 'no-store', ...(gz ? { 'Content-Encoding': 'gzip' } : {}) });
    res.end(body);
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r(server)));
}
function TIMING_HOOK() {
  const T = window.__at = { decode: [], starts: [], stops: [], errors: [] };
  const origDecode = BaseAudioContext.prototype.decodeAudioData;
  BaseAudioContext.prototype.decodeAudioData = function (...a) {
    const st = performance.now();
    const p = origDecode.apply(this, a);
    if (p && p.then) p.then((buf) => T.decode.push({ start: Math.round(st), end: Math.round(performance.now()), dur: Math.round(performance.now() - st), sec: buf ? +buf.duration.toFixed(2) : null })).catch(() => {});
    return p;
  };
  const origStart = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...a) {
    T.starts.push({ t: Math.round(performance.now()), loop: !!this.loop, sec: this.buffer ? +this.buffer.duration.toFixed(2) : null });
    return origStart.apply(this, a);
  };
  const origStop = AudioBufferSourceNode.prototype.stop;
  AudioBufferSourceNode.prototype.stop = function (...a) {
    T.stops.push({ t: Math.round(performance.now()), loop: !!this.loop });
    return origStop.apply(this, a);
  };
  T.collect = () => ({
    now: Math.round(performance.now()),
    decode: [...T.decode], starts: [...T.starts], stops: [...T.stops],
    mp3: performance.getEntriesByType('resource').filter((r) => /\.mp3/.test(r.name)).map((r) => ({ p: r.name.split('/').pop(), start: Math.round(r.startTime), end: Math.round(r.responseEnd), dur: Math.round(r.duration), tr: r.transferSize || r.encodedBodySize, dec: r.decodedBodySize })),
  });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const med = (a) => { const s = [...a].filter((x) => typeof x === 'number' && Number.isFinite(x)).sort((x, y) => x - y); if (!s.length) return null; return s.length % 2 ? s[(s.length - 1) / 2] : Math.round(((s[s.length / 2 - 1] + s[s.length / 2]) / 2) * 10) / 10; };
function overlapMax(intervals) {
  const ev = [];
  for (const [s, e] of intervals) { ev.push([s, 1]); ev.push([e, -1]); }
  ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let cur = 0, max = 0;
  for (const [, d] of ev) { cur += d; if (cur > max) max = cur; }
  return max;
}

const server = await createServer(DIST);
const PORT = server.address().port;
const base = `http://127.0.0.1:${PORT}/BBS/`;
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
fs.mkdirSync(OUT, { recursive: true });

async function one(envName, runIdx, mode) {
  const cfg = ENVS[envName];
  const context = await browser.newContext({ viewport: cfg.viewport, deviceScaleFactor: cfg.dpr, isMobile: cfg.mobile, hasTouch: cfg.touch, ...(cfg.ua ? { userAgent: cfg.ua } : {}), locale: 'ko-KR' });
  await context.addInitScript(commonPerfInstrument, { virtualHz: 0 });
  await context.addInitScript(TIMING_HOOK);
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  if (cfg.cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cfg.cpu });
  if (cfg.net) { await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, ...cfg.net }); }
  const errors = { console: [], page: [], dbWrites: [], failed: [] };
  page.on('console', (m) => { if (m.type() === 'error') errors.console.push(m.text().slice(0, 160)); });
  page.on('pageerror', (e) => errors.page.push(String(e).slice(0, 160)));
  page.on('requestfailed', (r) => errors.failed.push({ url: r.url().split('/').pop(), err: r.failure()?.errorText }));
  page.on('request', (r) => { if (/\/rest\/v1\//.test(r.url()) && ['POST', 'PATCH', 'PUT', 'DELETE'].includes(r.method())) errors.dbWrites.push(r.method()); });
  try {
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /보스 변경/ }).first().waitFor({ state: 'visible', timeout: 60000 });
    await sleep(300);
    const gestureT = await page.evaluate(() => Math.round(performance.now()));
    if (cfg.touch) await page.touchscreen.tap(6, 6); else await page.mouse.click(6, 6);
    await page.waitForFunction(() => (window.__at.starts || []).some((s) => s.loop), null, { timeout: 15000, polling: 40 }).catch(() => {});
    const afterTitle = await page.evaluate(() => ({ t: window.__at.collect(), snap: window.__cp.snapshot() }));
    const titleStarts = afterTitle.t.starts.filter((s) => s.loop && s.t >= gestureT);
    const titleStartMs = titleStarts.length ? titleStarts[0].t - gestureT : null;
    const titleMp3 = afterTitle.t.mp3.find((m) => m.p === 'title.mp3');

    let boss = null; let switchScenario = null;
    if (mode === 'boss') {
      // 타이틀 BGM 재생 중 → 미러 선택 → 전투 시작 → 보스 BGM 시작까지
      await page.getByRole('button', { name: /보스 변경/ }).click();
      await page.locator('button', { hasText: '미러' }).first().scrollIntoViewIfNeeded();
      await page.locator('button', { hasText: '미러' }).first().click();
      await sleep(80);
      await page.getByRole('button', { name: /보스전 도전/ }).click();
      const st = page.getByRole('button', { name: /전투 시작/ }).first();
      await st.waitFor({ timeout: 30000 }); await sleep(60);
      const startT = await page.evaluate(() => Math.round(performance.now()));
      await st.click();
      // 보스 BGM loop 시작(전투 시작 이후) 대기 — 최대 18초
      await page.waitForFunction((stT) => (window.__at.starts || []).some((s) => s.loop && s.t >= stT), startT, { timeout: 18000, polling: 40 }).catch(() => {});
      await sleep(200);
      const afterBoss = await page.evaluate(() => ({ t: window.__at.collect(), snap: window.__cp.snapshot() }));
      const bossStarts = afterBoss.t.starts.filter((s) => s.loop && s.t >= startT);
      const bossStartMs = bossStarts.length ? bossStarts[0].t - startT : null;
      const bossMp3 = afterBoss.t.mp3.find((m) => m.p === 'mirror.mp3');
      const overlaps = overlapMax(afterBoss.t.mp3.map((m) => [m.start, m.end]));
      // 전투 화면에서 타이틀로 복귀 → 타이틀 BGM 재생(새 loop 시작)까지 대기 → 950ms 정착 → 자원 회수
      const loopsBeforeExit = afterBoss.t.starts.filter((s) => s.loop).length;
      await page.getByRole('button', { name: /^타이틀로$/ }).first().click();
      await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 20000 });
      await page.waitForFunction((n0) => (window.__at.starts || []).filter((s) => s.loop).length > n0, loopsBeforeExit, { timeout: 15000, polling: 50 }).catch(() => {});
      await sleep(950);
      await cdp.send('HeapProfiler.collectGarbage').catch(() => {});
      await sleep(200);
      const afterExit = await page.evaluate(() => ({ t: window.__at.collect(), snap: window.__cp.snapshot() }));
      await sleep(300);
      const afterReturnTitle = await page.evaluate(() => ({ t: window.__at.collect(), snap: window.__cp.snapshot() }));
      boss = {
        titleStartMs, titleMp3: titleMp3 || null, titleDecode: afterTitle.t.decode[0] || null,
        startT, bossStartMs, bossMp3: bossMp3 || null,
        bossDecodeAfterStart: afterBoss.t.decode.filter((d) => d.start >= startT),
        maxConcurrentMp3: overlaps, mp3Requests: afterBoss.t.mp3,
        atBossSnap: { ctxCreated: afterBoss.snap.audio.ctxCreated, activeSources: afterBoss.snap.audio.activeSources, activeLoopSources: afterBoss.snap.audio.activeLoopSources, activeOsc: afterBoss.snap.audio.activeOsc, decoded: afterBoss.snap.audio.decoded, buffersCollected: afterBoss.snap.audio.buffersCollected },
        afterExitSnap: { ctxCreated: afterExit.snap.audio.ctxCreated, activeSources: afterExit.snap.audio.activeSources, activeLoopSources: afterExit.snap.audio.activeLoopSources, activeOsc: afterExit.snap.audio.activeOsc, decoded: afterExit.snap.audio.decoded, buffersCollected: afterExit.snap.audio.buffersCollected },
        exitWaitTitleBgmMs: afterExit.t.starts.filter((s) => s.loop && s.t >= startT).slice(-1)[0]?.t - startT || null,
        afterReturnTitleSnap: { ctxCreated: afterReturnTitle.snap.audio.ctxCreated, activeSources: afterReturnTitle.snap.audio.activeSources, activeLoopSources: afterReturnTitle.snap.audio.activeLoopSources, activeOsc: afterReturnTitle.snap.audio.activeOsc, decoded: afterReturnTitle.snap.audio.decoded, buffersCollected: afterReturnTitle.snap.audio.buffersCollected },
        loopStarts: afterReturnTitle.t.starts.filter((s) => s.loop).map((s) => s.t - gestureT),
      };
    } else {
      // 로딩 중 다른 보스 전환: 첫 제스처로 title.mp3 로딩 시작 직후(필요 시) 미러 → 전투 시작 → 200ms 후 타이틀로 → 바로 보이드 → 타이틀로
      await page.getByRole('button', { name: /보스 변경/ }).click();
      await page.locator('button', { hasText: '미러' }).first().scrollIntoViewIfNeeded();
      await page.locator('button', { hasText: '미러' }).first().click();
      await sleep(60);
      await page.getByRole('button', { name: /보스전 도전/ }).click();
      const st = page.getByRole('button', { name: /전투 시작/ }).first();
      await st.waitFor({ timeout: 30000 }); await sleep(60); await st.click();
      await sleep(250);
      // 타이틀로 → 보이드로 전환 → 타이틀로
      const exit1 = page.getByRole('button', { name: /^타이틀로$/ }).first();
      if (await exit1.count()) await exit1.click();
      await page.getByRole('button', { name: /보스 변경/ }).waitFor({ timeout: 15000 });
      await sleep(100);
      await page.getByRole('button', { name: /보스 변경/ }).click();
      await page.locator('button', { hasText: '보이드' }).first().scrollIntoViewIfNeeded();
      await page.locator('button', { hasText: '보이드' }).first().click();
      await sleep(60);
      await page.getByRole('button', { name: /보스전 도전/ }).click();
      const st2 = page.getByRole('button', { name: /전투 시작/ }).first();
      await st2.waitFor({ timeout: 30000 }); await sleep(60); await st2.click();
      await sleep(250);
      const loopsBeforeExit2 = await page.evaluate(() => (window.__at.starts || []).filter((s) => s.loop).length);
      const exit2 = page.getByRole('button', { name: /^타이틀로$/ }).first();
      if (await exit2.count()) await exit2.click();
      await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 15000 });
      await page.waitForFunction((n0) => (window.__at.starts || []).filter((s) => s.loop).length > n0, loopsBeforeExit2, { timeout: 15000, polling: 50 }).catch(() => {});
      await sleep(950);
      await cdp.send('HeapProfiler.collectGarbage').catch(() => {});
      await sleep(200);
      const after = await page.evaluate(() => ({ t: window.__at.collect(), snap: window.__cp.snapshot() }));
      await sleep(1500);
      const after2s = await page.evaluate(() => ({ t: window.__at.collect(), snap: window.__cp.snapshot() }));
      switchScenario = {
        titleStartMs, mp3Requests: after.t.mp3, maxConcurrentMp3: overlapMax(after.t.mp3.map((m) => [m.start, m.end])),
        loopStartCount: after.t.starts.filter((s) => s.loop).length,
        afterSnap: { ctxCreated: after.snap.audio.ctxCreated, activeSources: after.snap.audio.activeSources, activeLoopSources: after.snap.audio.activeLoopSources, activeOsc: after.snap.audio.activeOsc, decoded: after.snap.audio.decoded, buffersCollected: after.snap.audio.buffersCollected },
        after2sSnap: { activeSources: after2s.snap.audio.activeSources, activeLoopSources: after2s.snap.audio.activeLoopSources, activeOsc: after2s.snap.audio.activeOsc, decoded: after2s.snap.audio.decoded, buffersCollected: after2s.snap.audio.buffersCollected },
      };
    }
    return { run: runIdx + 1, env: envName, mode, titleStartMs, titleMp3, titleDecode: afterTitle.t.decode[0] || null, maxConcurrentTitlePhase: overlapMax(afterTitle.t.mp3.map((m) => [m.start, m.end])), atTitleSnap: { ctxCreated: afterTitle.snap.audio.ctxCreated, activeSources: afterTitle.snap.audio.activeSources, activeLoopSources: afterTitle.snap.audio.activeLoopSources, decoded: afterTitle.snap.audio.decoded }, boss, switchScenario, errors };
  } catch (e) {
    return { run: runIdx + 1, env: envName, mode, error: String(e && e.stack ? e.stack : e).slice(0, 600), errors };
  } finally { await context.close().catch(() => {}); }
}

try {
  for (const envName of ENVS_ARG) {
    for (const mode of ['boss', 'switch']) {
      const runs = [];
      for (let i = 0; i < RUNS; i += 1) {
        const r = await one(envName, i, mode);
        runs.push(r);
        if (r.error) console.log(`· audio ${LABEL} ${envName}/${mode} #${i + 1}: ERR ${r.error.split('\n')[0].slice(0, 200)}`);
        else if (mode === 'boss') console.log(`· audio ${LABEL} ${envName}/boss #${i + 1}: title ${r.titleStartMs}ms (mp3 ${r.titleMp3?.dur}ms, dec ${r.titleDecode?.dur}ms) · bossBgm ${r.boss.bossStartMs}ms (mp3 ${r.boss.bossMp3?.dur}ms) · overlap ${r.boss.maxConcurrentMp3} · exit actSrc ${r.boss.afterExitSnap.activeSources} loop ${r.boss.afterExitSnap.activeLoopSources} coll ${r.boss.afterExitSnap.buffersCollected} · return loopStarts ${r.boss.loopStarts.length} actSrc ${r.boss.afterReturnTitleSnap.activeSources} · err ${r.errors.console.length}/${r.errors.page.length}`);
        else console.log(`· audio ${LABEL} ${envName}/switch #${i + 1}: title ${r.titleStartMs}ms · mp3s ${r.switchScenario.mp3Requests.map((m) => m.p).join(',')} · overlap ${r.switchScenario.maxConcurrentMp3} · loopStarts ${r.switchScenario.loopStartCount} · actSrc ${r.switchScenario.afterSnap.activeSources}->2s ${r.switchScenario.after2sSnap.activeSources} loop ${r.switchScenario.after2sSnap.activeLoopSources} osc ${r.switchScenario.after2sSnap.activeOsc} err ${r.errors.console.length}/${r.errors.page.length} · aborted ${r.errors.failed.filter((f) => /ABORT/.test(f.err || '')).length}`);
      }
      const ok = runs.filter((r) => !r.error);
      const summary = { runs: ok.length, errors: runs.reduce((s, r) => s + (r.error ? 1 : 0), 0) };
      if (mode === 'boss') {
        summary.titleStartMs = { median: med(ok.map((r) => r.titleStartMs)), min: Math.min(...ok.map((r) => r.titleStartMs).filter(Number.isFinite)), max: Math.max(...ok.map((r) => r.titleStartMs).filter(Number.isFinite)) };
        summary.bossStartMs = { median: med(ok.map((r) => r.boss.bossStartMs)), min: Math.min(...ok.map((r) => r.boss.bossStartMs).filter(Number.isFinite)), max: Math.max(...ok.map((r) => r.boss.bossStartMs).filter(Number.isFinite)) };
        summary.bossMp3DurationMs = med(ok.map((r) => r.boss.bossMp3?.dur));
        summary.bossDecodeMs = med(ok.map((r) => r.boss.bossDecodeAfterStart[0]?.dur));
        summary.maxConcurrentMp3 = Math.max(...ok.map((r) => r.boss.maxConcurrentMp3));
        summary.maxActiveSourcesAtBoss = Math.max(...ok.map((r) => r.boss.atBossSnap.activeSources));
        summary.maxActiveSourcesAfterExit = Math.max(...ok.map((r) => r.boss.afterExitSnap.activeSources));
        summary.maxActiveLoopAfterExit = Math.max(...ok.map((r) => r.boss.afterExitSnap.activeLoopSources));
        summary.ctxCreatedAfterExit = Math.max(...ok.map((r) => r.boss.afterExitSnap.ctxCreated));
        summary.buffersCollectedAfterExit = med(ok.map((r) => r.boss.afterExitSnap.buffersCollected));
        summary.decodedAfterExit = med(ok.map((r) => r.boss.afterExitSnap.decoded));
        summary.returnLoopStartCount = med(ok.map((r) => r.boss.loopStarts.length));
        summary.returnActiveSources = Math.max(...ok.map((r) => r.boss.afterReturnTitleSnap.activeSources));
      } else {
        summary.titleStartMs = { median: med(ok.map((r) => r.titleStartMs)) };
        summary.maxConcurrentMp3 = Math.max(...ok.map((r) => r.switchScenario.maxConcurrentMp3));
        summary.mp3RequestCount = med(ok.map((r) => r.switchScenario.mp3Requests.length));
        summary.activeSourcesAfter = Math.max(...ok.map((r) => r.switchScenario.afterSnap.activeSources));
        summary.activeSourcesAfter2s = Math.max(...ok.map((r) => r.switchScenario.after2sSnap.activeSources));
        summary.activeLoopAfter = Math.max(...ok.map((r) => r.switchScenario.afterSnap.activeLoopSources));
        summary.activeLoopAfter2s = Math.max(...ok.map((r) => r.switchScenario.after2sSnap.activeLoopSources));
        summary.activeOscAfter = Math.max(...ok.map((r) => r.switchScenario.afterSnap.activeOsc));
        summary.ctxCreatedAfter = Math.max(...ok.map((r) => r.switchScenario.afterSnap.ctxCreated));
        summary.abortedRequests = med(ok.map((r) => r.errors.failed.filter((f) => /ABORT/.test(f.err || '')).length));
      }
      fs.writeFileSync(path.join(OUT, `${LABEL}-${envName}-${mode}.json`), JSON.stringify({ label: LABEL, env: envName, mode, runs, summary }, null, 2));
    }
  }
} finally {
  await browser.close().catch(() => {});
  server.close();
}
