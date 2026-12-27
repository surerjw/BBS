/**
 * CMD-20261225-014 P2 — 캐시·메모리·자원 생명주기 (타이틀 ↔ 4보스 왕복 40회+ · 단일 보스 반복 · 패턴 연습 반복 ·
 *   탭 숨김/복귀 · 모바일 회전 · 설정/패치노트 · 오디오 로딩 중 전환 · 캐시 생성 실패 폴백은 별도 QA 스크립트).
 *   CMD-20261225-005 P3 `commonPerfLifecycle.mjs` 기반 — desktop 40회 + mobile 12회 + lowend 12회, 3환경 CPU/네트워크 통일.
 *
 * CMD-20261225-005 P3 — 반복 플레이·자원 정리 안정성 감사 (타이틀 ↔ 4보스 혼합 20회+ 왕복).
 *
 * 실행 예:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/commonPerfLifecycle.mjs --envs desktop,mobile
 *
 * 측정(각 왕복마다 · GC 후):
 *  - 종료된 전투의 rAF·타이머·인터벌 잔존 · window/document 리스너 수
 *  - AudioContext 생성 수 · 활성 AudioBufferSourceNode/OscillatorNode · 루프 BGM 소스 · decoded AudioBuffer 수 & FinalizationRegistry 로 수거된 수
 *  - JS heap(CDP GC 후) 추이 · DOM 요소/캔버스 수(전투 캔버스 잔존 0)
 *  - 콘솔/페이지 오류 · 운영 DB 요청 · localStorage 키
 *  - 재입장 후 입력 고착(입력 없이 플레이어 좌표 정지)
 *  - 전투 중 탭 숨김(visibilitychange)→일시정지→복귀, 모바일 가로 잠금→세로 복귀→재개
 *  - 모달(설정·패치노트) 열기/닫기 후 전투 재진입, 빠른 보스 변경·BGM 로딩 취소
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
const OUT = path.resolve(args.out ?? 'docs/data/common-perf-final-cmd014/lifecycle');
const ROOT = path.resolve(args.dist ?? 'dist');
const CYCLES = Number(args.cycles ?? 10);
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.json': 'application/json' };
const PORT = 4700 + Math.floor(Math.random() * 100);
const ENV_CFG = {
  desktop: { viewport: { width: 1280, height: 800 }, dpr: 1, mobile: false, touch: false, cpu: 1, net: null },
  mobile: { viewport: { width: 390, height: 844 }, dpr: 2, mobile: true, touch: true, ua: UA_ANDROID, cpu: 4, net: { latency: 150, downloadThroughput: 200000, uploadThroughput: 93750 } },
  lowend: { viewport: { width: 320, height: 568 }, dpr: 2, mobile: true, touch: true, ua: UA_ANDROID, cpu: 6, net: { latency: 150, downloadThroughput: 200000, uploadThroughput: 93750 } },
};
const BOSSES = [
  { id: 'chrono', card: '크로노' },
  { id: 'gearknight', card: '기어 나이트' },
  { id: 'void', card: '보이드' },
  { id: 'mirror', card: '미러' },
];

function createServer() {
  const server = http.createServer((req, res) => {
    let u = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    if (u.startsWith('/BBS/')) u = u.slice('/BBS/'.length);
    if (!u || u === '/') u = 'index.html';
    const f = path.join(ROOT, path.normalize(u));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
    const ext = path.extname(f);
    const gz = ['.html', '.js', '.css', '.json'].includes(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
    const body = gz ? zlib.gzipSync(fs.readFileSync(f)) : fs.readFileSync(f);
    res.writeHead(200, { 'Content-Type': MIME[ext] ?? 'application/octet-stream', 'Content-Length': String(body.length), ...(gz ? { 'Content-Encoding': 'gzip' } : {}) });
    res.end(body);
  });
  return new Promise((r) => server.listen(PORT, '127.0.0.1', () => r(server)));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function newSession(browser, envName) {
  const cfg = ENV_CFG[envName] ?? ENV_CFG.desktop;
  const mobile = cfg.mobile;
  const context = await browser.newContext({
    viewport: cfg.viewport, deviceScaleFactor: cfg.dpr, isMobile: cfg.mobile, hasTouch: cfg.touch,
    ...(cfg.ua ? { userAgent: cfg.ua } : {}), locale: 'ko-KR',
  });
  await context.addInitScript(commonPerfInstrument, { virtualHz: 0 });
  const page = await context.newPage();
  const client = await context.newCDPSession(page);
  await client.send('HeapProfiler.enable').catch(() => {});
  if (cfg.cpu > 1) await client.send('Emulation.setCPUThrottlingRate', { rate: cfg.cpu });
  if (cfg.net) { await client.send('Network.enable'); await client.send('Network.emulateNetworkConditions', { offline: false, ...cfg.net }); }
  const consoleErrors = []; const pageErrors = []; const failedRequests = []; const dbRequests = []; const requests = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push({ t: Date.now(), text: m.text().slice(0, 200) }); });
  page.on('pageerror', (e) => pageErrors.push({ t: Date.now(), text: String(e).slice(0, 300) }));
  page.on('requestfailed', (r) => failedRequests.push({ url: r.url().split('/').pop(), err: r.failure()?.errorText }));
  page.on('request', (r) => {
    requests.push(r.url());
    if (/supabase|clock_tower_records|\/rest\/v1\//.test(r.url())) dbRequests.push(`${r.method()} ${r.url().slice(0, 120)}`);
  });
  const snap = async () => {
    await client.send('HeapProfiler.collectGarbage').catch(() => {});
    await sleep(120);
    await client.send('HeapProfiler.collectGarbage').catch(() => {});
    await sleep(80);
    const s = await page.evaluate(() => {
      const c = window.__cp;
      const base = c.snapshot();
      return {
        ...base,
        heap: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(2) : null,
        storageKeys: Object.keys(localStorage).length,
        storageBytes: Object.keys(localStorage).reduce((a, k) => a + k.length + (localStorage.getItem(k) || '').length, 0),
      };
    });
    return s;
  };
  return { context, page, client, snap, consoleErrors, pageErrors, failedRequests, dbRequests, requests, mobile, viewport: cfg.viewport };
}

async function waitTitle(page) {
  await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 20000 });
  await sleep(200);
}
async function openBattle(page, bossCard, { difficulty = null } = {}) {
  await page.getByRole('button', { name: /보스 변경/ }).click();
  const card = page.locator('button', { hasText: bossCard }).first();
  await card.scrollIntoViewIfNeeded();
  await card.click();
  await sleep(120);
  if (difficulty) {
    await page.getByRole('button', { name: new RegExp(difficulty) }).first().click();
    await sleep(80);
  }
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  const start = page.getByRole('button', { name: /전투 시작|연습 시작/ }).first();
  await start.waitFor({ timeout: 20000 });
  await sleep(100);
  await start.click();
  await page.waitForFunction(() => { const s = window.__cp.readState(); return !!(s && s.tick >= 2); }, null, { timeout: 8000, polling: 40 }).catch(() => {});
}
async function exitToTitle(page) {
  const btn = page.getByRole('button', { name: /^타이틀로$/ }).first();
  if (await btn.count() > 0) await btn.click();
  else {
    const b2 = page.locator('button:visible').filter({ hasText: '타이틀로' }).first();
    await b2.click();
  }
  await waitTitle(page);
}

async function runEnv(browser, envName) {
  const S = await newSession(browser, envName);
  const { page, snap } = S;
  const report = { env: envName, startedAt: new Date().toISOString(), roundTrips: [], special: {}, baseline: null, final: null, checks: [] };
  const base = `http://127.0.0.1:${PORT}/BBS/`;
  let passed = 0; let failed = 0;
  const check = (name, ok, detail) => {
    report.checks.push({ name, ok, ...(detail === undefined ? {} : { detail }) });
    if (ok) passed += 1; else failed += 1;
    console.log(`${ok ? '✓' : '✗'} [${envName}] ${name}${ok || detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 260)}`}`);
  };
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await waitTitle(page);
  await sleep(600);
  report.baseline = await snap();
  console.log(`· [${envName}] baseline heap=${report.baseline.heap}MB listeners=${report.baseline.listeners} rafs=${report.baseline.pendingRaf} timeouts=${report.baseline.timeouts} audioCtx=${report.baseline.audio.ctxCreated}`);

  const cycleCount = CYCLES; // desktop --cycles 10 = 40회 / mobile·lowend --cycles 3 = 각 12회
  let trip = 0;
  for (let c = 0; c < cycleCount; c += 1) {
    for (let b = 0; b < BOSSES.length; b += 1) {
      const boss = BOSSES[b];
      trip += 1;
      const rec = { trip, cycle: c + 1, boss: boss.id };
      // 가끔 설정/패치노트 모달 열고 닫기 (타이틀에서)
      if (!S.mobile && (c === 2 || c === 4) && b === 0) {
        await page.getByRole('button', { name: /설정 열기/ }).click();
        await page.locator('dialog[open]').waitFor({ timeout: 10000 });
        await sleep(120);
        await page.getByRole('button', { name: '설정 닫기' }).click();
        await sleep(150);
        await page.getByRole('button', { name: /패치노트 열기/ }).click();
        await page.locator('[role="dialog"]').waitFor({ timeout: 15000 });
        await page.waitForFunction(() => { const d = document.querySelector('[role="dialog"]'); return d && /Beta 6\.3\./.test(d.innerText || ''); }, null, { timeout: 15000, polling: 100 }).catch(() => {});
        await page.keyboard.press('Escape');
        await sleep(250);
        rec.modals = await page.locator('dialog[open], [role="dialog"]').count();
      }
      const logIdx = S.consoleErrors.length;
      await openBattle(page, boss.card);
      // 재입장 직후 입력 고착 검사: 입력 없이 600ms 동안 플레이어 좌표 변화 0
      await sleep(500);
      const st0 = await page.evaluate(() => window.__cp.readState());
      await sleep(400);
      const st1 = await page.evaluate(() => window.__cp.readState());
      rec.inputStuck = !st0 || !st1 ? null : { px0: st0.px, py0: st0.py, px1: st1.px, py1: st1.py, moved: Math.hypot(st1.px - st0.px, st1.py - st0.py), keys: st1.keys };
      rec.overlayAfterEnter = st1 ? st1.overlay : null;
      rec.midBattle = await page.evaluate(() => { const s = window.__cp.snapshot(); return { listeners: s.listeners, timeouts: s.timeouts, intervals: s.intervals, pendingRaf: s.pendingRaf, audio: { ...s.audio, decodedSec: undefined } }; });

      // 특수 시나리오: 탭 숨김→일시정지→복귀→계속하기 (desktop 1회, mobile 1회)
      if ((!S.mobile && c === 1 && b === 1) || (S.mobile && c === 0 && b === 2)) {
        await page.evaluate(() => {
          Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
          Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
          document.dispatchEvent(new Event('visibilitychange'));
        });
        await sleep(250);
        const stPaused = await page.evaluate(() => window.__cp.readState());
        await page.evaluate(() => {
          Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
          Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
          document.dispatchEvent(new Event('visibilitychange'));
        });
        await sleep(200);
        const resumeBtn = page.getByRole('button', { name: /계속하기/ }).first();
        const hasResume = await resumeBtn.count();
        if (hasResume > 0) { await resumeBtn.click(); await sleep(350); }
        const stResumed = await page.evaluate(() => window.__cp.readState());
        rec.tabHidden = { pausedOverlay: stPaused ? stPaused.overlay : null, hasResume, resumedOverlay: stResumed ? stResumed.overlay : null, tickBefore: stPaused ? stPaused.tick : null, tickAfter: stResumed ? stResumed.tick : null };
      }
      // 모바일: 가로 잠금 → 세로 복귀 → 계속하기
      if (S.mobile && c === 0 && b === 0) {
        await page.setViewportSize({ width: S.viewport.height, height: S.viewport.width });
        await sleep(350);
        const stRot = await page.evaluate(() => window.__cp.readState());
        const rotateNotice = await page.getByText(/세로|가로/).count();
        await page.setViewportSize({ width: S.viewport.width, height: S.viewport.height });
        await sleep(350);
        const resumeBtn = page.getByRole('button', { name: /계속하기/ }).first();
        const hasResume = await resumeBtn.count();
        if (hasResume > 0) { await resumeBtn.click(); await sleep(300); }
        const stBack = await page.evaluate(() => window.__cp.readState());
        rec.rotate = { rotatedOverlay: stRot ? stRot.overlay : null, rotateNotice, hasResume, resumedOverlay: stBack ? stBack.overlay : null };
      }
      // 종료 → 타이틀, 정착(0.95s: BGM 페이드 타이머 소진) 후 스냅샷
      await exitToTitle(page);
      await sleep(950);
      rec.afterExit = await snap();
      rec.errorsDuring = S.consoleErrors.slice(logIdx);
      report.roundTrips.push(rec);
      console.log(`· [${envName}] trip ${trip} (#${c + 1}-${boss.id}) heap ${rec.midBattle ? '' : ''}after ${rec.afterExit.heap}MB listeners ${rec.afterExit.listeners} rafs ${rec.afterExit.pendingRaf} t/o ${rec.afterExit.timeouts} int ${rec.afterExit.intervals} audio actSrc ${rec.afterExit.audio.activeSources} loop ${rec.afterExit.audio.activeLoopSources} osc ${rec.afterExit.audio.activeOsc} decoded ${rec.afterExit.audio.decoded} collected ${rec.afterExit.audio.buffersCollected} canvases ${rec.afterExit.dom.canvases.length}`);
    }
  }

  // 빠른 보스 변경·BGM 로딩 취소 스트레스: 4보스 연속으로 전투 진입 → 250ms 만에 타이틀로 ×2 라운드
  const rapidLog = [];
  for (let round = 0; round < 2; round += 1) {
    for (const boss of BOSSES) {
      await openBattle(page, boss.card);
      await sleep(250);
      await exitToTitle(page);
      await sleep(150);
      rapidLog.push(boss.id);
    }
  }
  await sleep(950);
  report.special.rapidSwitching = { sequence: rapidLog, after: await snap() };

  // 단일 보스 반복 도전 8회 (크로노 — 같은 보스 연속 재진입)
  const singleLog = [];
  for (let i = 0; i < 8; i += 1) {
    await openBattle(page, '크로노');
    await sleep(500);
    await exitToTitle(page);
    await sleep(300);
    const sn = await snap();
    singleLog.push({ trip: i + 1, heap: sn.heap, listeners: sn.listeners, pendingRaf: sn.pendingRaf, timeouts: sn.timeouts, intervals: sn.intervals, audio: { ctx: sn.audio.ctxCreated, act: sn.audio.activeSources, loop: sn.audio.activeLoopSources, osc: sn.audio.activeOsc, decoded: sn.audio.decoded, collected: sn.audio.buffersCollected }, canvases: sn.dom.canvases.length });
  }
  report.special.singleBossRepeat = { boss: 'chrono', entries: singleLog };

  // 패턴 연습 반복 5회 (크로노 방사형 강화형 → 타이틀)
  const practiceLog = [];
  for (let i = 0; i < 5; i += 1) {
    await page.getByRole('button', { name: /패턴 연습/ }).click();
    await page.getByRole('heading', { name: '패턴 연습' }).waitFor({ timeout: 10000 });
    await page.getByRole('button', { name: '크로노', exact: true }).click();
    await sleep(150);
    await page.locator('button', { hasText: '방사형 탄막' }).first().click();
    await sleep(100);
    await page.getByRole('button', { name: /강화형/ }).first().click();
    const st = page.getByRole('button', { name: /연습 시작|전투 시작/ }).first();
    await st.waitFor({ timeout: 15000 }); await sleep(100); await st.click();
    await page.waitForFunction(() => { const s = window.__cp.readState(); return !!(s && s.tick >= 2); }, null, { timeout: 8000, polling: 40 }).catch(() => {});
    await sleep(700);
    await exitToTitle(page);
    await sleep(300);
    const sn = await snap();
    practiceLog.push({ trial: i + 1, heap: sn.heap, listeners: sn.listeners, pendingRaf: sn.pendingRaf, timeouts: sn.timeouts, audio: { ctx: sn.audio.ctxCreated, act: sn.audio.activeSources, loop: sn.audio.activeLoopSources, osc: sn.audio.activeOsc, decoded: sn.audio.decoded, collected: sn.audio.buffersCollected }, canvases: sn.dom.canvases.length });
  }
  report.special.practiceRepeat = { pattern: 'chrono-radial-enhanced', trials: practiceLog };

  // 마지막: 타이틀에서 안정화 후 최종 스냅샷
  await sleep(500);
  report.final = await snap();
  report.errors = { console: S.consoleErrors, page: S.pageErrors };
  report.failedRequests = S.failedRequests;
  report.dbRequests = S.dbRequests;
  report.requestCount = S.requests.length;
  report.requestedFiles = [...new Set(S.requests.map((u) => u.split('/').pop()))];

  // ── 판정 ──
  const baseline = report.baseline;
  const trips = report.roundTrips;
  const rafOk = trips.every((r) => r.afterExit.pendingRaf <= baseline.pendingRaf);
  check('종료된 전투의 rAF 잔존 0 (타이틀 기준선 이하)', rafOk, { baseline: baseline.pendingRaf, values: trips.map((r) => r.afterExit.pendingRaf) });
  const timerOk = trips.every((r) => r.afterExit.timeouts <= baseline.timeouts + 1 && r.afterExit.intervals <= baseline.intervals);
  check('타이머·인터벌 잔존 없음 (타이틀 기준선 수준)', timerOk, { baselineT: baseline.timeouts, after: trips.map((r) => r.afterExit.timeouts), baselineI: baseline.intervals, afterI: trips.map((r) => r.afterExit.intervals) });
  const PW_TYPES = new Set(['mousemove', 'pointerup', 'touchend', 'touchcancel', 'mousedown', 'mouseup', 'click', 'auxclick', 'dblclick', 'contextmenu', '__playwright_global_listeners_check__']);
  const gameListeners = (s) => Object.entries(s.listenerTypes || {}).filter(([k]) => !PW_TYPES.has(k)).reduce((a, [, v]) => a + v, 0);
  const listenerCounts = trips.map((r) => r.afterExit.listeners);
  const gameCounts = trips.map((r) => gameListeners(r.afterExit));
  check('전투 이벤트 리스너 누적 증가 0 (첫 전투 후 고정)', Math.max(...gameCounts) - Math.min(...gameCounts) <= 2 && gameCounts[gameCounts.length - 1] <= gameCounts[0] + 2, { rawBaseline: baseline.listeners, rawValues: listenerCounts, gameOnlyBaseline: gameListeners(baseline), gameOnlyValues: gameCounts, note: 'Playwright 자체 입력 헬퍼 리스너 10종은 제외. 원시 값 기준선→첫 전투 +13 중 대부분은 Playwright 주입, 게임 자체는 첫 전투 진입 시 +2 이후 고정.' });
  check('AudioContext 추가 생성 0 (총 1개)', report.final.audio.ctxCreated === 1, report.final.audio.ctxCreated);
  const afterAct = trips.map((r) => r.afterExit.audio.activeSources);
  check('안정화 이후 비정상 오디오 소스 누적 0 (활성 소스 ≤1=현재 BGM 1곡)', afterAct.every((v) => v <= 1) && report.final.audio.activeSources <= 1, { values: afterAct, final: report.final.audio.activeSources });
  check('초음파 진동(Oscillator) 잔존 0', trips.every((r) => r.afterExit.audio.activeOsc === 0), trips.map((r) => r.afterExit.audio.activeOsc));
  const heaps = [baseline.heap, ...trips.map((r) => r.afterExit.heap), report.final.heap];
  const slope = (() => { const n = heaps.length; const xs = heaps.map((_, i) => i); const mx = (n - 1) / 2; const my = heaps.reduce((a, v) => a + v, 0) / n; let num = 0; let den = 0; for (let i = 0; i < n; i += 1) { num += (xs[i] - mx) * (heaps[i] - my); den += (xs[i] - mx) ** 2; } return +(num / den).toFixed(4); })();
  const half = Math.floor(trips.length / 2);
  const avgFirst = +(trips.slice(0, half).reduce((a, r) => a + r.afterExit.heap, 0) / half).toFixed(2);
  const avgSecond = +(trips.slice(half).reduce((a, r) => a + r.afterExit.heap, 0) / (trips.length - half)).toFixed(2);
  check('GC 후 JS heap 지속적 누적 없음 (후반부 평균 − 전반부 평균 < 1.5MB)', avgSecond - avgFirst < 1.5, { baseline: baseline.heap, avgFirstHalf: avgFirst, avgSecondHalf: avgSecond, slopeMBPerTrip: slope, min: Math.min(...heaps), max: Math.max(...heaps), final: report.final.heap });
  check('전투 Canvas 잔존 0 (타이틀 캔버스 1개 유지)', trips.every((r) => r.afterExit.dom.canvases.length === baseline.dom.canvases.length), { base: baseline.dom.canvases.length, values: trips.map((r) => r.afterExit.dom.canvases.length) });
  const elems = trips.map((r) => r.afterExit.dom.elements);
  check('DOM 요소 수 누적 없음', Math.max(...elems) <= baseline.dom.elements + 12, { base: baseline.dom.elements, values: elems });
  const stuck = trips.filter((r) => r.inputStuck && r.boss !== 'void' && r.inputStuck.moved > 0.5);
  const keysHeld = trips.filter((r) => r.inputStuck && r.inputStuck.keys > 0);
  check('재입장 후 입력 고착 0 (입력 없이 플레이어 이동 0 · 보이드는 중력장 당김으로 소폭 이동)', stuck.length === 0 && keysHeld.length === 0, { nonVoidMoved: stuck.map((r) => ({ b: r.boss, s: r.inputStuck })), voidMoves: trips.filter((r) => r.boss === 'void').map((r) => r.inputStuck && +r.inputStuck.moved.toFixed(1)), keysHeld: keysHeld.length });
  check('콘솔·페이지 오류 0', S.consoleErrors.length === 0 && S.pageErrors.length === 0, { console: S.consoleErrors.slice(0, 4), page: S.pageErrors.slice(0, 4) });
  check('운영 DB 요청·쓰기 0', S.dbRequests.length === 0, S.dbRequests.slice(0, 4));
  const tabRec = trips.find((r) => r.tabHidden);
  if (tabRec) check('탭 숨김 → 일시정지 → 복귀 후 계속하기 동작', tabRec.tabHidden.pausedOverlay === 'paused' && tabRec.tabHidden.hasResume > 0 && ['bossTurn', 'playerTurn', 'transition'].includes(tabRec.tabHidden.resumedOverlay) && tabRec.tabHidden.tickAfter > tabRec.tabHidden.tickBefore, tabRec.tabHidden);
  const rotRec = trips.find((r) => r.rotate);
  if (rotRec) check('모바일 가로 잠금 → 일시정지 → 세로 복귀 자동 재개 동작', rotRec.rotate.rotatedOverlay === 'paused' && rotRec.rotate.rotateNotice > 0 && ['bossTurn', 'playerTurn', 'transition'].includes(rotRec.rotate.resumedOverlay), rotRec.rotate);
  const modalRecs = trips.filter((r) => r.modals !== undefined);
  if (modalRecs.length) check('설정·패치노트 모달 열기/닫기 후 전투 재진입 정상', modalRecs.every((r) => r.modals === 0 && r.overlayAfterEnter), modalRecs.map((r) => ({ trip: r.trip, modals: r.modals, ov: r.overlayAfterEnter })));
  const rapid = report.special.rapidSwitching;
  check('빠른 보스 변경·BGM 로딩 취소 후 잔존 없음', rapid.after.audio.ctxCreated === 1 && rapid.after.audio.activeSources <= 1 && rapid.after.audio.activeOsc === 0 && rapid.after.pendingRaf <= baseline.pendingRaf + 1 && rapid.after.timeouts <= baseline.timeouts + 2, { audio: { ctx: rapid.after.audio.ctxCreated, act: rapid.after.audio.activeSources, loop: rapid.after.audio.activeLoopSources, osc: rapid.after.audio.activeOsc }, rafs: rapid.after.pendingRaf, timeouts: rapid.after.timeouts });
  const aborted = S.failedRequests.filter((f) => /ERR_ABORTED/.test(f.err || ''));
  const otherFailed = S.failedRequests.filter((f) => !/ERR_ABORTED/.test(f.err || ''));
  check('실패 요청 0 (중단된 BGM 선점 요청 ERR_ABORTED 는 별도 기록)', otherFailed.length === 0, { otherFailed: otherFailed.slice(0, 5), abortedCount: aborted.length, abortedSample: [...new Set(aborted.map((a) => a.url))].slice(0, 6) });

  report.summary = {
    passed, failed,
    roundTrips: trips.length,
    heapSeries: heaps,
    listenerSeries: [baseline.listeners, ...listenerCounts, report.final.listeners],
    activeSourceSeries: afterAct,
    decodedTotal: report.final.audio.decoded,
    buffersCollectedFinal: report.final.audio.buffersCollected,
    decodedBytesTotalMB: +(report.final.audio.decodedBytes / 1048576).toFixed(1),
  };
  await S.context.close().catch(() => {});
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, `${envName}.json`), JSON.stringify(report, null, 2));
  console.log(`\n${failed === 0 ? '✓' : '✗'} P3[${envName}] 통과 ${passed} / 실패 ${failed} · 왕복 ${trips.length}회 · heap ${baseline.heap}→${report.final.heap}MB · 리스너 ${baseline.listeners}→${report.final.listeners} · decoded ${report.final.audio.decoded} (collected ${report.final.audio.buffersCollected})`);
  return failed;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const envNames = (args.envs ?? 'desktop,mobile').split(',').map((s) => s.trim()).filter(Boolean);
  const server = await createServer();
  const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
  let failedTotal = 0;
  try {
    for (const envName of envNames) failedTotal += await runEnv(browser, envName);
  } finally {
    await browser.close().catch(() => {});
    server.close();
  }
  if (failedTotal > 0) process.exit(1);
}
main().catch((e) => { console.error(e); process.exit(1); });
