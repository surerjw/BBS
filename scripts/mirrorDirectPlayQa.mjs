/**
 * Mirror Beta 6.0.0 직접 조작 플레이 QA (2026-12-21).
 *
 * - 로컬 `dist` 빌드를 정적 서버로 띄운다(게임 코드 무변경).
 * - PC(1280×900): 실제 키보드 키다운/키업(방향키 순환 이동) + Space 반격.
 * - 모바일(390×844, isMobile+hasTouch, Android UA): 터치 조이스틱 포인터 드래그 이동 + 공격! 탭.
 * - 기록: 단계·하트·피해 이벤트, 반격 성공/실패, 콘솔 오류, 실패 요청, DB 쓰기 요청, rAF fps, 스크린숏.
 *
 * 실행:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   QA_OUT=docs/data/mirror-6121 node scripts/mirrorDirectPlayQa.mjs
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4194);
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'mirror-6121');
const ROOT = join(process.cwd(), 'dist');
const UA_ANDROID =
  'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.mp3': 'audio/mpeg',
  '.ico': 'image/x-icon',
};

function startServer() {
  const server = createServer((req, res) => {
    const url = (req.url ?? '/').split('?')[0];
    const withoutBase = url.startsWith('/BBS/') ? url.slice('/BBS'.length) : url;
    const rel = normalize(decodeURIComponent(withoutBase === '/' || withoutBase === '' ? '/index.html' : withoutBase)).replace(/^\/+/, '');
    const file = join(ROOT, rel);
    readFile(file)
      .then((data) => {
        res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
        res.end(data);
      })
      .catch(() => {
        if (extname(file)) {
          res.writeHead(404);
          res.end('not found');
          return;
        }
        readFile(join(ROOT, 'index.html'))
          .then((data) => {
            res.writeHead(200, { 'content-type': MIME['.html'] });
            res.end(data);
          })
          .catch(() => {
            res.writeHead(404);
            res.end('not found');
          });
      });
  });
  return new Promise((resolve) => server.listen(PORT, '127.0.0.1', () => resolve(server)));
}

const FPS_SCRIPT = (frames) => new Promise((resolve) => {
  let last = performance.now();
  let count = 0;
  const deltas = [];
  const step = () => {
    const now = performance.now();
    if (count > 0) deltas.push(now - last);
    last = now;
    count += 1;
    if (count < frames) requestAnimationFrame(step);
    else {
      const avg = deltas.reduce((s, d) => s + d, 0) / Math.max(1, deltas.length);
      resolve({
        frames: deltas.length,
        avgMs: Number(avg.toFixed(2)),
        p95Ms: Number([...deltas].sort((a, b) => a - b)[Math.floor(deltas.length * 0.95)]?.toFixed(2) ?? 0),
        maxMs: Number(Math.max(...deltas).toFixed(2)),
        over33ms: deltas.filter((d) => d > 33.4).length,
        fps: Number((1000 / avg).toFixed(1)),
      });
    }
  };
  requestAnimationFrame(step);
});

const report = {
  startedAt: new Date().toISOString(),
  baseUrl: `http://127.0.0.1:${PORT}/BBS/`,
  runs: [],
  shots: [],
  consoleErrors: [],
  failedRequests: [],
  dbWriteRequests: [],
  expectedAudio404: [],
};

const server = await startServer();
const browser = await chromium.launch({ headless: true });

async function newPage(kind) {
  const context = kind === 'mobile'
    ? await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
      userAgent: UA_ANDROID,
    })
    : await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    if (/Failed to load resource: the server responded with a status of 404/.test(m.text())) return;
    report.consoleErrors.push(m.text());
  });
  page.on('pageerror', (e) => report.consoleErrors.push(String(e)));
  page.on('response', (res) => {
    const url = res.url();
    const method = res.request().method();
    if (url.includes('/rest/v1/clock_tower_records') && ['POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) {
      report.dbWriteRequests.push(`${method} ${url} → ${res.status()}`);
    }
    if (url.startsWith(`http://127.0.0.1:${PORT}/BBS/`) && res.status() >= 400) {
      if (url.includes('/audio/')) report.expectedAudio404.push(`${method} ${url} → ${res.status()}`);
      else if (!url.endsWith('favicon.svg')) report.failedRequests.push(`${method} ${url} → ${res.status()}`);
    }
  });
  page.on('requestfailed', (req) => {
    const url = req.url();
    if (url.startsWith(`http://127.0.0.1:${PORT}/BBS/`) && !url.includes('/audio/')) {
      report.failedRequests.push(`${req.method()} ${url} · ${req.failure()?.errorText ?? ''}`);
    }
  });
  return { context, page };
}

async function shot(page, name) {
  const file = join(OUT, `${name}.png`);
  await page.screenshot({ path: file, fullPage: false });
  report.shots.push({ name, file });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function aliveHearts(page) {
  return page.locator('span.text-rose-500', { hasText: '♥' }).count();
}

async function enterMirror(page, difficulty) {
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: /보스 변경/ }).click();
  const card = page.locator('button', { hasText: '미러' }).first();
  await card.scrollIntoViewIfNeeded();
  await card.click();
  await page.getByRole('button', { name: new RegExp(difficulty) }).first().click();
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByText('거울의 수호자', { exact: false }).first().waitFor({ timeout: 10000 });
  await page.getByRole('button', { name: '전투 시작' }).click();
  await page.getByText(/회피 중/).first().waitFor({ timeout: 10000 });
}

const DIRS_PC = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowUp'];
const DIRS_JOY = [
  { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: 1 },
  { x: 1, y: 0 }, { x: 0, y: -1 }, { x: -1, y: 0 }, { x: 0, y: -1 },
];

async function playRun(page, kind, label, difficulty, capMs = 90000) {
  const run = {
    label, kind, difficulty, events: [], stageShots: [], counters: [], samples: 0,
  };
  const shotPrefix = `${kind}-${difficulty}`;
  await enterMirror(page, difficulty);
  await shot(page, `${shotPrefix}-01-start`);

  // 입력 준비
  let dirIdx = -1;
  let pcKey = null;
  let joyBase = null;
  let joyDown = false;
  if (kind === 'pc') {
    const setPcDir = async (i) => {
      if (pcKey) { await page.keyboard.up(pcKey); pcKey = null; }
      if (i >= 0) { pcKey = DIRS_PC[i % DIRS_PC.length]; await page.keyboard.down(pcKey); }
    };
    run.__setDir = setPcDir;
  } else {
    const base = page.locator('div[style*="touch-action"]').first();
    run.joystickVisible = await base.isVisible().catch(() => false);
    if (run.joystickVisible) {
      joyBase = await base.boundingBox();
      run.joystickBox = joyBase;
    }
  }
  const stopMoving = async () => {
    if (kind === 'pc') { if (run.__setDir) await run.__setDir(-1); }
    else if (joyBase && joyDown) { await page.mouse.up(); joyDown = false; }
  };
  const moveDir = async (i) => {
    if (kind === 'pc') { await run.__setDir(i); return; }
    if (!joyBase) return;
    const cx = joyBase.x + joyBase.width / 2;
    const cy = joyBase.y + joyBase.height / 2;
    const d = DIRS_JOY[i % DIRS_JOY.length];
    if (!joyDown) { await page.mouse.move(cx, cy); await page.mouse.down(); joyDown = true; }
    await page.mouse.move(cx + d.x * 42, cy + d.y * 42, { steps: 2 });
  };

  const startedAt = Date.now();
  let lastStage = -1;
  let lastHp = null;
  let lastOverlay = null;
  let counterPending = false;
  let movedAt = 0;
  let stageShotsTaken = new Set();
  let prevClock = 0;
  let fps = null;
  let lastMoveTick = 0;

  while (Date.now() - startedAt < capMs) {
    const st = await page.evaluate(() => window.__mirrorBattle?.read?.() ?? null);
    if (!st) { await sleep(100); continue; }
    run.samples += 1;
    const t = Date.now() - startedAt;

    if (st.stage !== lastStage) {
      lastStage = st.stage;
      run.events.push({ t, type: 'stage', stage: st.stage, clock: st.clock, overlay: st.overlay });
    }
    if (st.hp !== lastHp) {
      if (lastHp !== null) {
        run.events.push({ t, type: 'damage', from: lastHp, to: st.hp, stage: st.stage, clock: st.clock, overlay: st.overlay, hearts: await aliveHearts(page) });
        await shot(page, `${shotPrefix}-hit-${String(run.events.length).padStart(2, '0')}`);
      }
      lastHp = st.hp;
    }
    if (st.overlay !== lastOverlay) {
      run.events.push({ t, type: 'overlay', from: lastOverlay, to: st.overlay, stage: st.stage, clock: st.clock });
      lastOverlay = st.overlay;
    }

    if (st.overlay === 'victory' || st.overlay === 'defeat') {
      await sleep(400);
      await shot(page, `${shotPrefix}-99-${st.overlay}`);
      run.result = st.overlay;
      break;
    }

    // 각 단계 첫 장면과 공격 시점 스크린숏
    if (st.stage >= 1 && st.overlay === 'bossTurn' && st.clock > prevClock) {
      for (const mark of [70, 150, 300]) {
        const key = `${st.stage}-${mark}`;
        if (!stageShotsTaken.has(key) && st.clock >= mark) {
          stageShotsTaken.add(key);
          await shot(page, `${shotPrefix}-s${st.stage}-f${mark}`);
        }
      }
    }
    prevClock = st.clock;

    if (st.overlay === 'playerTurn') {
      await stopMoving();
      if (!counterPending) {
        counterPending = true;
        await sleep(kind === 'pc' ? 250 : 120);
        const before = await page.evaluate(() => window.__mirrorBattle?.read?.() ?? null);
        if (kind === 'pc') await page.keyboard.press('Space');
        else await page.getByRole('button', { name: '공격!' }).tap().catch(() => page.getByRole('button', { name: '공격!' }).click());
        await sleep(350);
        const after = await page.evaluate(() => window.__mirrorBattle?.read?.() ?? null);
        run.counters.push({
          stage: before?.stage, counterTimer: before?.counterTimer, window: before?.window,
          hitsBefore: before?.hits, hitsAfter: after?.hits,
          overlayAfter: after?.overlay,
          success: (after?.hits ?? 0) > (before?.hits ?? 0),
        });
        await shot(page, `${shotPrefix}-counter-s${before?.stage ?? '?'}`);
      }
    } else {
      counterPending = false;
      if (st.overlay === 'bossTurn') {
        const now = Date.now();
        if (now - movedAt > 420) {
          movedAt = now;
          dirIdx += 1;
          await moveDir(dirIdx);
        }
        if (!fps && t > 1500) fps = await page.evaluate(FPS_SCRIPT, 180);
      } else if (lastOverlay === 'transition' || st.overlay === 'transition') {
        await stopMoving();
      }
      lastMoveTick = Date.now();
    }
    await sleep(55);
  }
  await stopMoving();
  if (!run.result) run.result = 'timeout';
  run.durationMs = Date.now() - startedAt;
  run.fps = fps;
  run.final = await page.evaluate(() => window.__mirrorBattle?.read?.() ?? null);
  run.hearts = await aliveHearts(page);
  run.countersOk = run.counters.filter((c) => c.success).length;
  run.countersTotal = run.counters.length;
  run.damageEvents = run.events.filter((e) => e.type === 'damage').length;
  run.stagesSeen = [...new Set(run.events.filter((e) => e.type === 'stage').map((e) => e.stage))];
  run.storedRecords = await page.evaluate(() => {
    const raw = localStorage.getItem('clocktower.records.best.v1');
    if (!raw) return null;
    try {
      return (JSON.parse(raw).records ?? []).filter((r) => r.bossId === 'mirror')
        .map((r) => ({ mode: r.mode, difficulty: r.difficulty, outcome: r.outcome, stage: r.stage, hpLeft: r.hpLeft }));
    } catch { return 'parse-error'; }
  });
  delete run.__setDir;
  return run;
}

try {
  mkdirSync(OUT, { recursive: true });

  // ── PC 키보드: 보통 ──────────────────────────────────────────────
  {
    const { context, page } = await newPage('pc');
    report.runs.push(await playRun(page, 'pc', 'pc-normal', '보통', 90000));
    await context.close();
  }

  // ── PC 키보드: 어려움 ────────────────────────────────────────────
  {
    const { context, page } = await newPage('pc');
    report.runs.push(await playRun(page, 'pc', 'pc-hard', '어려움', 90000));
    await context.close();
  }

  // ── 모바일 조이스틱: 보통 ────────────────────────────────────────
  {
    const { context, page } = await newPage('mobile');
    report.runs.push(await playRun(page, 'mobile', 'mobile-normal', '보통', 90000));
    await context.close();
  }

  // ── 모바일 조이스틱: 어려움 ──────────────────────────────────────
  {
    const { context, page } = await newPage('mobile');
    report.runs.push(await playRun(page, 'mobile', 'mobile-hard', '어려움', 90000));
    await context.close();
  }
} catch (error) {
  report.error = String(error?.stack ?? error);
} finally {
  writeFileSync(join(OUT, 'result.json'), JSON.stringify(report, null, 2));
  await browser.close();
  server.close();
}

console.log(JSON.stringify({
  error: report.error ?? null,
  consoleErrors: report.consoleErrors,
  failedRequests: report.failedRequests,
  dbWriteRequests: report.dbWriteRequests,
  runs: report.runs.map((r) => ({
    label: r.label, result: r.result, durationMs: r.durationMs, stagesSeen: r.stagesSeen,
    damageEvents: r.damageEvents, countersOk: r.countersOk, countersTotal: r.countersTotal,
    finalHp: r.final?.hp, hearts: r.hearts, fps: r.fps, joystickVisible: r.joystickVisible,
    storedRecords: r.storedRecords,
  })),
  shots: report.shots.length,
}, null, 2));
