/**
 * P0-A 프레임레이트/주사율 공정성 계측 (2026-12-22, CMD-20261222-002) — 계측 전용·게임 코드 변경 0.
 * 실행:
 *   QA_TARGET=mirror|glitch QA_OUT=docs/data/p0a-refresh-20261222-<target> \
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/refreshRateQa.mjs
 *
 * 실제 로컬 브라우저(dist)에서 requestAnimationFrame을 가상 스케줄러로 교체해 Hz별 rAF 콜백 간격
 * (30/60/90/120/144Hz)을 모사하고, 게임 루프가 프레임당 1스텝 진행하는지·가상 실시간이 Hz에 비례해
 * 빨라지는지·기록(게임 프레임×16.667ms)은 Hz와 무관한지 계측한다.
 * 주의: 물리 120Hz 디스플레이 실측이 아니라 rAF 주파수 모사다(실기기 미검증).
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const TARGET = process.env.QA_TARGET ?? 'mirror';
const PORT = Number(process.env.QA_PORT ?? (TARGET === 'glitch' ? 4393 : 4392));
const OUT = process.env.QA_OUT ?? join('docs', 'data', `p0a-refresh-20261222-${TARGET}`);
const ROOT = join(process.cwd(), 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
const CARD_NAME = TARGET === 'glitch' ? '글리치' : '미러';
const HOOK = TARGET === 'glitch' ? '__glitchBattle' : '__mirrorBattle';
const HZ_LIST = [30, 60, 90, 120, 144];
const EXPECT_WINDOW = 450; // 보통 난이도 공격 창 (Mirror 450 · Glitch 450)
const EXPECT_COUNTER = 270; // 보통 반격 창
const EXPECT_TRANSITION = 54; // 900ms × 60Hz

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

const report = { target: TARGET, startedAt: new Date().toISOString(), mode: 'virtual-rAF-mock(physical display not measured)', hz: [], checks: [] };
let passed = 0; let failed = 0;
function check(name, ok, detail) {
  if (ok) passed += 1; else failed += 1;
  report.checks.push({ name, ok, ...(detail === undefined ? {} : { detail }) });
  console.log(`${ok ? '✓' : '✗'} ${name}${ok || detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 220)}`}`);
}

const server = await startServer();
const browser = await chromium.launch({ headless: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(OUT, { recursive: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });

async function newPage() {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => {
    const vt = { hz: 60, vt: 0, nextId: 1, q: new Map(), errors: [] };
    window.__vt = vt;
    window.requestAnimationFrame = (cb) => { const id = vt.nextId++; vt.q.set(id, cb); return id; };
    window.cancelAnimationFrame = (id) => { vt.q.delete(id); };
    vt.pump = (frames, stallMs = 0) => {
      for (let i = 0; i < frames; i += 1) {
        if (stallMs > 0 && i === 0) vt.vt += stallMs;
        vt.vt += 1000 / vt.hz;
        const cbs = [...vt.q.values()]; vt.q.clear();
        for (const cb of cbs) { try { cb(vt.vt); } catch (e) { vt.errors.push(String(e)); } }
      }
    };
  });
  return { page, errors };
}

async function openBattle(page, hz, difficultyLabel = '보통') {
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: /보스 변경/ }).click();
  const card = page.locator('button', { hasText: CARD_NAME }).first();
  await card.scrollIntoViewIfNeeded(); await card.click(); await sleep(200);
  await page.getByRole('button', { name: new RegExp(difficultyLabel) }).first().click(); await sleep(100);
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 10000 });
  await page.evaluate((h) => { window.__vt.hz = h; window.__vt.vt = 0; }, hz);
  await page.getByRole('button', { name: '전투 시작' }).click();
  await page.waitForTimeout(60);
}

async function sweep(page, hz) {
  return await page.evaluate(({ h, hookName }) => {
    const vt = window.__vt; vt.hz = h;
    const getRead = () => window[hookName]?.read?.() ?? null;
    const dt = 1000 / h;
    let r = getRead();
    if (!r) return { error: 'read hook missing' };
    const out = { hz: h, errors: [...vt.errors] };
    // 1) 공격 창 (bossTurn) — 프레임별로 피해/무적 간격 기록
    let framesWindow = 0; let prevHp = r.hp; let prevHitFrame = -1e9; const hits = [];
    const vtStart = vt.vt;
    while (r.overlay === 'bossTurn' && framesWindow < 1200) {
      vt.pump(1); framesWindow += 1; r = getRead();
      if (r.hp < prevHp) { hits.push({ frame: framesWindow, clock: r.clock, gap: framesWindow - prevHitFrame }); prevHitFrame = framesWindow; prevHp = r.hp; }
    }
    out.window = { frames: framesWindow, clockAtEnd: r.clock, virtualMs: +(framesWindow * dt).toFixed(1), recordUnitMs: Math.round(framesWindow * 1000 / 60), overlayAfter: r.overlay, hits };
    // 2) 반격 창 (playerTurn) — 타이머 0까지
    const ct0 = r.counterTimer;
    let framesCounter = 0;
    while (r.overlay === 'playerTurn' && framesCounter < 600) { vt.pump(1); framesCounter += 1; r = getRead(); }
    out.counter = { initial: ct0, frames: framesCounter, virtualMs: +(framesCounter * dt).toFixed(1), overlayAfter: r.overlay, transitionFramesSet: r.transitionFrames };
    // 3) 전환 (transition) — bossTurn 복귀까지
    const tf0 = r.transitionFrames; let framesTransition = 0;
    while (r.overlay === 'transition' && framesTransition < 300) { vt.pump(1); framesTransition += 1; r = getRead(); }
    out.transition = { initial: tf0, frames: framesTransition, virtualMs: +(framesTransition * dt).toFixed(1), overlayAfter: r.overlay, clockAfter: r.clock };
    // 4) 이동 2.6px/f (bossTurn) — ArrowRight 30프레임
    const px0 = r.px;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight' }));
    vt.pump(30);
    const rMove = getRead();
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowRight' }));
    out.move = { frames: 30, pxDelta: +(rMove.px - px0).toFixed(2), perFrame: +((rMove.px - px0) / 30).toFixed(3), pxPerVirtualSec: +(((rMove.px - px0) / 30) * h).toFixed(1), clockAfter: rMove.clock };
    // 5) 300ms stall: 한 프레임 지연 후 몰아서 진행하지 않고 1스텝만 진행
    const c0 = getRead().clock; vt.vt += 300; vt.pump(1); const c1 = getRead().clock; vt.pump(1); const c2 = getRead().clock;
    out.stall = { gapMs: 300, clockBefore: c0, clockAfterOnePump: c1, clockAfterSecondPump: c2 };
    out.vtAtEnd = vt.vt;
    return out;
  }, { h: hz, hookName: HOOK });
}

try {
  for (const hz of HZ_LIST) {
    const { page, errors } = await newPage();
    await openBattle(page, hz, '보통');
    const sw = await sweep(page, hz);
    // 6) 탭 숨김/복귀 + 일시정지(프레임 동결) — 현재 bossTurn(clock ~35)
    const beforePause = await page.evaluate((hookName) => window[hookName].read(), HOOK);
    const hiddenRes = await page.evaluate((hookName) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
      return window[hookName].read();
    }, HOOK);
    const frozen = await page.evaluate(({ hookName, h }) => {
      window.__vt.hz = h;
      const c0 = window[hookName].read().clock;
      window.__vt.pump(120);
      return { clockBeforePump: c0, clockAfterPump: window[hookName].read().clock, overlay: window[hookName].read().overlay };
    }, { hookName: HOOK, h: hz });
    const afterVisible = await page.evaluate((hookName) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
      document.dispatchEvent(new Event('visibilitychange'));
      return window[hookName].read();
    }, HOOK);
    let afterResume = null;
    if (afterVisible.overlay === 'paused') {
      await page.getByRole('button', { name: '계속하기' }).click();
      await sleep(60);
      afterResume = await page.evaluate(({ hookName, h }) => {
        window.__vt.hz = h;
        const c0 = window[hookName].read().clock;
        window.__vt.pump(10);
        const r = window[hookName].read();
        return { clockBefore: c0, clockAfter10: r.clock, overlay: r.overlay };
      }, { hookName: HOOK, h: hz });
    }
    sw.pause = { beforeClock: beforePause.clock, hiddenOverlay: hiddenRes.overlay, frozen, visibleOverlay: afterVisible.overlay, afterResume };
    sw.pageErrors = errors.slice(0, 3);
    report.hz.push(sw);
    console.log(`· ${hz}Hz window=${sw.window?.frames}f/${sw.window?.virtualMs}ms counter=${sw.counter?.frames}f transition=${sw.transition?.frames}f move=${sw.move?.perFrame}px/f pause=${hiddenRes.overlay} resume=${afterResume?.clockAfter10 ?? '-'}`);
    await page.close();
  }

  // ── 판정 ──────────────────────────────────────────────────────────────────
  const base = report.hz.find((x) => x.hz === 60);
  for (const x of report.hz) {
    check(`[${x.hz}Hz] 공격 창 ${EXPECT_WINDOW}f 고정(프레임 기준 기하 불변)`, x.window.frames === EXPECT_WINDOW, x.window);
    check(`[${x.hz}Hz] 공격 창 기록 단위 ${Math.round(EXPECT_WINDOW * 1000 / 60)}ms = 60Hz 기준 유지`, x.window.recordUnitMs === Math.round(EXPECT_WINDOW * 1000 / 60), x.window.recordUnitMs);
    check(`[${x.hz}Hz] 반격 창 ${EXPECT_COUNTER}f 소진(초기 ${x.counter.initial})`, x.counter.initial === EXPECT_COUNTER && x.counter.frames === EXPECT_COUNTER, x.counter);
    check(`[${x.hz}Hz] 전환 ${EXPECT_TRANSITION}f 후 bossTurn 복귀`, x.transition.initial === EXPECT_TRANSITION && x.transition.frames === EXPECT_TRANSITION && x.transition.overlayAfter === 'bossTurn', x.transition);
    check(`[${x.hz}Hz] bossTurn 이동 2.6px/f`, Math.abs(x.move.perFrame - 2.6) < 0.02, x.move);
    check(`[${x.hz}Hz] 300ms stall 후 1스텝만 진행(몰아서 진행 없음)`, x.stall.clockAfterOnePump - x.stall.clockBefore === 1 && x.stall.clockAfterSecondPump - x.stall.clockAfterOnePump === 1, x.stall);
    check(`[${x.hz}Hz] 탭 숨김 → 일시정지·120프레임 동결`, x.pause.hiddenOverlay === 'paused' && x.pause.frozen.clockAfterPump === x.pause.beforeClock && x.pause.frozen.overlay === 'paused', x.pause);
    check(`[${x.hz}Hz] visible 복귀만으로 자동 재개 없음`, x.pause.visibleOverlay === 'paused', x.pause.visibleOverlay);
    check(`[${x.hz}Hz] 계속하기 후 10프레임 진행(일시정지 시간 기록 제외)`, x.pause.afterResume && x.pause.afterResume.clockAfter10 === x.pause.afterResume.clockBefore + 10 && x.pause.afterResume.overlay === 'bossTurn', x.pause.afterResume);
    check(`[${x.hz}Hz] 페이지 오류 0`, x.pageErrors.length === 0, x.pageErrors);
  }
  // Hz에 비례한 실시간 가속/감속(가상 실시간)
  for (const x of report.hz) {
    const expected = EXPECT_WINDOW * 1000 / x.hz;
    check(`[${x.hz}Hz] 공격 창 가상 실시간 ${expected}ms (60Hz 7500ms의 ${(7500 / expected).toFixed(2)}배 속도)`, Math.abs(x.window.virtualMs - expected) < 1, { actual: x.window.virtualMs, expected });
  }
  // 이동 px/가상초도 Hz에 비례
  check('이동 px/가상초 = 2.6 × Hz (60Hz 156.0 → 120Hz 312.0)', Math.abs(base.move.pxPerVirtualSec - 156) < 1 && Math.abs(report.hz.find((x) => x.hz === 120).move.pxPerVirtualSec - 312) < 1, report.hz.map((x) => [x.hz, x.move.pxPerVirtualSec]));
  // 연속 피격 간격(무적 90f)이 관측되면 Hz 무관 동일·≥90f인지
  const gaps = report.hz.map((x) => x.window.hits.filter((hh) => hh.gap > 0 && hh.gap < 1e8).map((hh) => hh.gap)).filter((a) => a.length > 0);
  report.invulnGaps = gaps;
  if (gaps.length > 0) {
    const flat = gaps.flat();
    check('연속 피격 간격 ≥ 90f·관측 Hz 간 동일(무적 90f 프레임 기준)', flat.every((g) => g >= 90) && new Set(flat).size === 1, gaps);
  } else {
    report.invulnGapsNote = '보통 1단계 정지 상태에서 450f 안에 연속 피격이 관측되지 않아 간격 미측정(무적 90f는 코드 상수·기존 테스트 근거)';
  }

  // ── Mirror 전용: 무한 기록(게임 프레임 단위) Hz 무관성 ───────────────────────
  if (TARGET === 'mirror') {
    report.endless = [];
    for (const hz of [60, 120]) {
      const { page, errors } = await newPage();
      await openBattle(page, hz, '무한');
      let total = 0; let inPlay = 0; let overlay = 'bossTurn'; let lastClock = 0; let totalVt = 0;
      for (let chunk = 0; chunk < 20 && overlay !== 'defeat' && overlay !== 'victory'; chunk += 1) {
        const res = await page.evaluate(({ hookName, h }) => {
          const vt = window.__vt; vt.hz = h;
          const read = () => window[hookName].read();
          const startVt = vt.vt; let addedInPlay = 0; let added = 0; let r = read();
          for (let i = 0; i < 350; i += 1) {
            const before = r;
            if (before.overlay === 'defeat' || before.overlay === 'victory') break;
            vt.pump(1); added += 1;
            if (before.overlay === 'bossTurn' || before.overlay === 'playerTurn') addedInPlay += 1;
            r = read();
            if (r.overlay === 'defeat' || r.overlay === 'victory') break;
          }
          return { added, addedInPlay, overlay: r.overlay, clock: r.clock, cycle: r.cycle, vtDelta: vt.vt - startVt };
        }, { hookName: HOOK, h: hz });
        total += res.added; inPlay += res.addedInPlay; overlay = res.overlay; lastClock = res.clock; totalVt += res.vtDelta;
        if (res.added === 0) break;
      }
      await sleep(250);
      const store = await page.evaluate(() => JSON.parse(localStorage.getItem('clocktower.records.best.v1') ?? 'null'));
      const entry = store?.records?.find((r) => r.key === 'mirror:endless:impossible:survival') ?? null;
      const item = { hz, totalFrames: total, inPlayFrames: inPlay, overlay, lastClock, virtualRealMs: Math.round(total * 1000 / hz), recordedSurvivalMs: entry?.survivalMs ?? null, expectedRecordMs: Math.round(inPlay * (1000 / 60)), cycle: entry?.cycle ?? null, pageErrors: errors.slice(0, 2) };
      report.endless.push(item);
      console.log(`· endless ${hz}Hz total=${item.totalFrames}f inPlay=${item.inPlayFrames}f virtual=${(item.virtualRealMs / 1000).toFixed(1)}s record=${item.recordedSurvivalMs}ms expected=${item.expectedRecordMs}ms overlay=${overlay}`);
      await page.close();
    }
    const e60 = report.endless[0]; const e120 = report.endless[1];
    check('무한 기록 존재(정지 상태 패배)', e60.recordedSurvivalMs !== null && e120.recordedSurvivalMs !== null, report.endless.map((e) => e.recordedSurvivalMs));
    check('무한 기록 = 게임 프레임×16.667ms (inPlay 프레임과 일치)', e60.recordedSurvivalMs !== null && Math.abs(e60.recordedSurvivalMs - e60.expectedRecordMs) <= 2, e60);
    check('무한 기록값·진행 프레임 수가 60Hz·120Hz 동일(프레임 기준 기록 공정)', e60.recordedSurvivalMs === e120.recordedSurvivalMs && e60.inPlayFrames === e120.inPlayFrames && e60.totalFrames === e120.totalFrames, { e60: { f: e60.totalFrames, ms: e60.recordedSurvivalMs }, e120: { f: e120.totalFrames, ms: e120.recordedSurvivalMs } });
    check('같은 기록의 가상 실시간은 120Hz에서 절반(진행 속도 2배)', e120.totalFrames > 0 && Math.abs(e60.virtualRealMs / e120.virtualRealMs - 2) < 0.01, { v60: e60.virtualRealMs, v120: e120.virtualRealMs });
  }

  report.summary = {
    verifiedScaling: true,
    windowFrames: EXPECT_WINDOW,
    recordUnitAt60HzMs: report.hz.find((x) => x.hz === 60)?.window.recordUnitMs,
    virtualMsByHz: Object.fromEntries(report.hz.map((x) => [x.hz, x.window.virtualMs])),
    speedFactorVs60: Object.fromEntries(report.hz.map((x) => [x.hz, +(60 / x.hz).toFixed(2)])),
    note: '모든 보스 루프는 rAF 콜백당 정확히 1게임 프레임을 진행하며 타임스탬프/델타/60Hz 상한이 없다 → 120Hz에서 공격·예고·반격·이동·전환·무적이 실시간 2배 속도. 기록(elapsedMs)은 게임 프레임×16.667ms라 Hz 무관하게 동일.',
  };
} catch (e) {
  report.error = String(e?.stack ?? e);
  check('QA 실행 완료', false, String(e?.message ?? e));
} finally {
  report.passed = passed; report.failed = failed;
  writeFileSync(join(OUT, 'result.json'), JSON.stringify(report, null, 2));
  await browser.close();
  server.close();
}
console.log(`\n${failed === 0 ? '✓' : '✗'} refreshRateQa[${TARGET}] 통과 ${passed} / 실패 ${failed}`);
if (failed > 0) process.exit(1);
