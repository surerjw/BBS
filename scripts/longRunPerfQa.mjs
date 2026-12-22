/**
 * P1-B 장시간 실행 성능/자원 QA (2026-12-22, CMD-20261222-002) — 실제 rAF(가속 없음).
 * 실행 예:
 *   QA_TARGET=mirror QA_PLANIES=mirror:3 QA_OUT=docs/data/p1b-longrun-20261222-mirror node scripts/longRunPerfQa.mjs
 *   QA_TARGET=glitch QA_PLANIES=easy:5,normal:5,hard:5 QA_OUT=docs/data/p1b-longrun-20261222-glitch node scripts/longRunPerfQa.mjs
 *   (같은 QA_OUT에 여러 번 실행하면 난이도별 결과를 병합한다.)
 *
 * 측정: rAF 프레임 간격 p50/p95/p99·stall 수(>33/50/100ms), 리스너·타이머·대기 rAF·AudioContext 수의
 * 시작 전/전투 중/종료 후 차이(누수), JS heap(Chromium performance.memory, 지원 시), 세션별 소요.
 * 주의: headless Chromium·단일 프로세스 조건이며 느린 기기 성능 보장이 아니다. 사람 플레이·실기기 미검증.
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const TARGET = process.env.QA_TARGET ?? 'mirror';
const PORT = Number(process.env.QA_PORT ?? (TARGET === 'glitch' ? 4412 : 4411));
const OUT = process.env.QA_OUT ?? join('docs', 'data', `p1b-longrun-20261222-${TARGET}`);
const ROOT = join(process.cwd(), 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
const CARD_NAME = TARGET === 'glitch' ? '글리치' : '미러';
const HOOK = TARGET === 'glitch' ? '__glitchBattle' : '__mirrorBattle';
const PLAN = (process.env.QA_PLANIES ?? (TARGET === 'glitch' ? 'easy:1' : 'mirror:1')).split(',').map((p) => { const [d, n] = p.split(':'); return { diff: d, runs: Number(n) }; });
const DIFF_LABEL = { easy: '쉬움', normal: '보통', hard: '어려움', mirror: '무한' };
const BUDGET_MS = Number(process.env.QA_BUDGET_MS ?? 0); // CMD-20261222-004 P2: 도구 타임아웃 안 단일 연속 세션 상한

function startServer() {
  const server = createServer((req, res) => {
    const url = (req.url ?? '/').split('?')[0];
    const u = url.startsWith('/BBS/') ? url.slice('/BBS'.length) : url;
    const rel = normalize(decodeURIComponent(u === '/' || u === '' ? '/index.html' : u)).replace(/^\/+/, '');
    const file = join(ROOT, rel);
    readFile(file).then((d) => { res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' }); res.end(d); })
      .catch(() => { if (extname(file)) { res.writeHead(404); res.end('nf'); return; } readFile(join(ROOT, 'index.html')).then((d) => { res.writeHead(200, { 'content-type': MIME['.html'] }); res.end(d); }); });
  });
  return new Promise((r) => server.listen(PORT, '127.0.0.1', () => r(server)));
}

const report = existsSync(join(OUT, 'result.json'))
  ? JSON.parse(readFileSync(join(OUT, 'result.json'), 'utf8'))
  : { target: TARGET, startedAt: new Date().toISOString(), env: 'headless Chromium (Playwright), real rAF, single page sequential', sessions: [], diffs: {}, checks: [], note: '자동 계측은 사람 체감·느린 기기 성능을 대신하지 않는다.' };
report.checks = []; // 이번 실행의 판정만 기록(이전 실행 누적 체크는 덮어씀, diffs/sessions는 병합 유지)
report.afterEachDiff = report.afterEachDiff ?? [];
let passed = 0; let failed = 0;
function check(name, ok, detail) {
  if (ok) passed += 1; else failed += 1;
  report.checks.push({ name, ok, ...(detail === undefined ? {} : { detail }) });
  console.log(`${ok ? '✓' : '✗'} ${name}${ok || detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 200)}`}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = await startServer();
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
await mkdir(OUT, { recursive: true });

async function newPage() {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const consoleErrors = []; const pageErrors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text())) consoleErrors.push(m.text().slice(0, 140)); });
  page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 140)));
  await page.addInitScript(() => {
    const p = { listeners: new Set(), timers: new Set(), rafs: new Map(), rafSeq: 1, audioCtx: 0, frames: [], observing: false, lastT: 0 };
    window.__perf = p;
    const add = EventTarget.prototype.addEventListener; const rem = EventTarget.prototype.removeEventListener;
    EventTarget.prototype.addEventListener = function (type, fn, opt) {
      if (this === window || this === document) p.listeners.add(type + '|' + (fn && fn.name ? fn.name : 'anon') + '|' + p.listeners.size);
      return add.call(this, type, fn, opt);
    };
    EventTarget.prototype.removeEventListener = function (type, fn, opt) {
      if (this === window || this === document) {
        for (const k of [...p.listeners]) if (k.startsWith(type + '|')) { p.listeners.delete(k); break; }
      }
      return rem.call(this, type, fn, opt);
    };
    const st = window.setTimeout; const si = window.setInterval; const ct = window.clearTimeout; const ci = window.clearInterval;
    window.setTimeout = function (fn, ms, ...a) { const id = st.call(window, (...x) => { p.timers.delete('t' + id); if (typeof fn === 'function') fn(...x); }, ms, ...a); p.timers.add('t' + id); return id; };
    window.setInterval = function (fn, ms, ...a) { const id = si.call(window, fn, ms, ...a); p.timers.add('i' + id); return id; };
    window.clearTimeout = function (id) { p.timers.delete('t' + id); return ct.call(window, id); };
    window.clearInterval = function (id) { p.timers.delete('i' + id); return ci.call(window, id); };
    const raf = window.requestAnimationFrame.bind(window); const caf = window.cancelAnimationFrame.bind(window);
    window.requestAnimationFrame = function (cb) {
      const id = raf((ts) => {
        p.rafs.delete(id);
        if (p.observing) {
          if (p.lastT > 0) p.frames.push(ts - p.lastT);
          p.lastT = ts;
        }
        cb(ts);
        if (!p.observing) p.lastT = 0;
      });
      p.rafs.set(id, true);
      return id;
    };
    window.cancelAnimationFrame = function (id) { p.rafs.delete(id); return caf(id); };
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      window.AudioContext = class extends AC { constructor(...a) { super(...a); p.audioCtx += 1; } };
    }
    p.observe = (on) => { p.observing = on; p.lastT = 0; if (on) p.frames = []; };
    p.snapshot = () => ({
      listeners: p.listeners.size, listenerList: [...p.listeners], timers: p.timers.size, rafs: p.rafs.size, audioCtx: p.audioCtx,
      heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null,
    });
    p.frameStats = () => {
      const f = [...p.frames].sort((a, b) => a - b);
      const q = (r) => f.length ? +(f[Math.min(f.length - 1, Math.floor(f.length * r))]).toFixed(1) : null;
      return {
        frames: f.length,
        p50: q(0.5), p95: q(0.95), p99: q(0.99), max: f.length ? +f[f.length - 1].toFixed(1) : null,
        stall33: f.filter((v) => v > 33.4).length, stall50: f.filter((v) => v > 50).length, stall100: f.filter((v) => v > 100).length,
      };
    };
  });
  return { context, page, consoleErrors, pageErrors };
}

async function openTitle(page) {
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await sleep(300);
}
async function selectTargetAndDiff(page, diff) {
  await page.getByRole('button', { name: /보스 변경/ }).click();
  const card = page.locator('button', { hasText: CARD_NAME }).first();
  await card.scrollIntoViewIfNeeded(); await card.click(); await sleep(200);
  await page.getByRole('button', { name: new RegExp(DIFF_LABEL[diff] ?? diff) }).first().click(); await sleep(100);
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 10000 });
}
async function autoPlayToEnd(page, timeoutMs = 80000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const r = await page.evaluate((h) => window[h]?.read?.() ?? null, HOOK);
    if (!r) break;
    if (r.overlay === 'victory' || r.overlay === 'defeat') return { overlay: r.overlay, stage: r.stage, cycle: r.cycle, clock: r.clock };
    if (r.overlay === 'playerTurn') { await page.keyboard.press('Space'); await sleep(120); }
    else await sleep(40);
  }
  return null;
}

let totalMs = 0;
try {
  const { context, page, consoleErrors, pageErrors } = await newPage();
  await openTitle(page);
  const baseline = await page.evaluate(() => window.__perf.snapshot());
  report.baseline = baseline;
  for (const { diff, runs } of PLAN) {
    const key = `${TARGET}:${diff}`;
    report.diffs[key] ||= { diff, runs: [] };
    let budgetReached = false;
    for (let i = 0; i < runs; i += 1) {
      if (BUDGET_MS > 0 && totalMs >= BUDGET_MS) { budgetReached = true; report.budgetReached = true; break; }
      // 첫 실행은 타이틀에서 진입, 이후는 결과 화면 '다시 도전' 사용
      if (i === 0) {
        await selectTargetAndDiff(page, diff);
      }
      // intro면 전투 시작 버튼 클릭(첫 실행·다시 도전 뒤 모두 intro)
      const st0 = await page.evaluate((h) => window[h]?.read?.()?.overlay ?? null, HOOK);
      if (st0 === 'intro') { await page.getByRole('button', { name: '전투 시작' }).click(); }
      await sleep(300);
      await page.evaluate(() => window.__perf.observe(true));
      const t0 = Date.now();
      const end = await autoPlayToEnd(page);
      const ms = Date.now() - t0; totalMs += ms;
      const during = await page.evaluate(() => window.__perf.snapshot());
      const fs = await page.evaluate(() => window.__perf.frameStats());
      await page.evaluate(() => window.__perf.observe(false));
      await sleep(300);
      // 결과 화면에서 다시 도전
      const btn = page.getByRole('button', { name: '다시 도전' });
      const hasRetry = (i < runs - 1 && !(BUDGET_MS > 0 && totalMs >= BUDGET_MS)) ? await btn.count() : 0;
      if (hasRetry > 0) { await btn.first().click(); await sleep(150); }
      const rec = { run: i + 1, diff, ms, end, during, fs, overlayAfter: end?.overlay };
      report.diffs[key].runs.push(rec);
      report.totalBattleSec = +(((report.totalBattleSec ?? 0) + ms / 1000)).toFixed(1);
      writeFileSync(join(OUT, 'result.json'), JSON.stringify(report, null, 2));
      console.log(`· ${key} #${i + 1}: ${end?.overlay} ${(ms / 1000).toFixed(1)}s frame p50=${fs.p50} p95=${fs.p95} p99=${fs.p99} stalls(>33/50/100)=${fs.stall33}/${fs.stall50}/${fs.stall100} heap=${during.heapMB}MB`);
    }
    if (budgetReached) {
      const exitNow = page.locator('button:visible').filter({ hasText: /타이틀로|기록 없이 나가기/ });
      if (await exitNow.count() > 0) { await exitNow.last().click().catch(() => {}); await sleep(250); const cf = page.locator('button:visible').filter({ hasText: '기록 없이 나가기' }); if (await cf.count() > 0) { await cf.first().click().catch(() => {}); await sleep(200); } }
    }
    // 다음 난이도로 나가기: 결과 화면 '타이틀로'
    // 결과 오버레이가 헤더를 덮으므로 화면에 보이는 버튼을 클릭한다(오버레이의 '타이틀로' → 무한은 필요 시 2단계 확인).
    const exitBtns = page.locator('button:visible').filter({ hasText: /타이틀로|기록 없이 나가기/ });
    if (await exitBtns.count() > 0) {
      await exitBtns.last().click().catch(() => {});
      await sleep(250);
      const confirmBtn = page.locator('button:visible').filter({ hasText: '기록 없이 나가기' });
      if (await confirmBtn.count() > 0) { await confirmBtn.first().click().catch(() => {}); await sleep(200); }
    }
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 10000 }).catch(() => {});
    await sleep(400);
    report.afterEachDiff.push({ after: key, ...(await page.evaluate(() => window.__perf.snapshot())) });
  }
  // 종료 후 기준선 복귀 확인
  const after = await page.evaluate(() => window.__perf.snapshot());
  report.afterExit = after;

  report.thisRun = { totalMs: Math.round(totalMs), runs: Object.values(report.diffs).flatMap((d) => d.runs).length, budgetMs: BUDGET_MS || null, budgetReached: !!report.budgetReached };
  // 판정
  const allFrames = Object.values(report.diffs).flatMap((d) => d.runs.flatMap((r) => r.fs ? [r.fs] : []));
  check('모든 실행이 승리/패배로 종료', Object.values(report.diffs).flatMap((d) => d.runs).every((r) => r.overlayAfter === 'victory' || r.overlayAfter === 'defeat'), Object.values(report.diffs).flatMap((d) => d.runs.map((r) => r.overlayAfter)));
  // 리스너 계측 상세: Playwright 주입(listener/handleCustomEvent)·첫 입력 오디오 잠금 해제(s)는 제외하고,
  // 전투 세션에서만 붙는 keyup/blur 리스너가 종료 후 남지 않는지 + 난이도 반복 사이 리스너 수가 증가하지 않는지 확인.
  const leftoverBattle = (after.listenerList ?? []).filter((k) => k.startsWith('keyup|') || k.startsWith('blur|'));
  const counts = report.afterEachDiff.map((x) => x.listeners);
  const stable = counts.length >= 2 ? Math.max(...counts) - Math.min(...counts) <= 2 && counts[counts.length - 1] <= counts[0] + 1 : true;
  check('종료 후 전투 루프 rAF·keyup/blur 리스너 잔존 0·타이머 기준선 수준', after.rafs <= baseline.rafs && leftoverBattle.length === 0 && after.timers <= baseline.timers + 2, { baseline, after: { rafs: after.rafs, listeners: after.listeners, timers: after.timers, leftoverBattle } });
  check('반복 재도전 사이 리스너 수 고정(누적 증가 0)', stable, { counts });
  check('AudioContext 중복 생성 0', after.audioCtx <= 1, after.audioCtx);
  check('페이지 오류 0', pageErrors.length === 0, pageErrors.slice(0, 3));
  check('프레임 간격 p99 < 50ms(기준선 환경 headless Chromium)', allFrames.every((f) => f.p99 !== null && f.p99 < 50), allFrames.map((f) => f.p99));
  check('장시간 stall(>100ms) 총합이 실행 수 대비 과다하지 않음(실행당 평균 ≤2)', allFrames.reduce((s, f) => s + f.stall100, 0) <= allFrames.length * 2, { stall100Total: allFrames.reduce((s, f) => s + f.stall100, 0), runs: allFrames.length });
  report.diffs = report.diffs;
  await context.close();
} catch (e) {
  report.error = String(e?.stack ?? e);
  check('QA 실행 완료', false, String(e?.message ?? e));
} finally {
  report.passed = passed; report.failed = failed;
  writeFileSync(join(OUT, 'result.json'), JSON.stringify(report, null, 2));
  await browser.close();
  server.close();
}
console.log(`\n${failed === 0 ? '✓' : '✗'} longRunPerfQa[${TARGET}] 이번 실행 통과 ${passed} / 실패 ${failed} · 총 전투 ${(totalMs / 1000).toFixed(1)}s · 누적 ${(report.totalBattleSec ?? 0)}s`);
if (failed > 0) process.exit(1);
