/**
 * Mirror S3 전투 통합 검증 (Playwright + 로컬 정적 서버).
 *
 * 실행
 *   1) npm run build
 *   2) npm run qa:mirror-battle
 *
 * 환경: QA_PORT(기본 4193) · QA_OUT(기본 docs/data/mirror-s3) · QA_HEADFUL(0/1)
 *
 * 계측·검증
 * - 타이틀 → 보스 선택(미러) → 전투 진입이 실제 화면에서 되는가
 * - ME-10: 공격 창 진행 중 requestAnimationFrame 간격 분포(60fps 예산)
 * - 공격 창 → 반격 창 전환이 화면에 반영되는가(버튼 '공격!' 출현)
 * - 유효 반격 4회로 승리 화면이 뜨는가, 하트·HP 바·HUD 문구
 * - 무한모드 진입·사이클 HUD(별도 실행)
 * - 콘솔 오류 0 · 실패 요청 0 · DB(clock_tower_records) 쓰기 요청 0
 * - 스크린숏: 타이틀·보스 선택·인트로·공격 창·반격 창·승리
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4193);
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'mirror-s3');
const ROOT = join(process.cwd(), 'dist');
const HEADFUL = process.env.QA_HEADFUL === '1';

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

/** dist를 그대로 서빙하는 최소 서버(S3는 로컬 검증만 한다). */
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
        // 자산 파일은 404로 돌려준다(BGM 폴백 같은 실제 배포 동작을 재현).
        if (extname(file)) {
          res.writeHead(404);
          res.end('not found');
          return;
        }
        // SPA 폴백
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

/** 공격 창 진행 중 rAF 간격을 모은다(ME-10). */
const MEASURE_SCRIPT = (frames) => new Promise((resolve) => {
  const deltas = [];
  let last = performance.now();
  let count = 0;
  const step = () => {
    const now = performance.now();
    if (count > 0) deltas.push(now - last);
    last = now;
    count += 1;
    if (count < frames) requestAnimationFrame(step);
    else {
      const sorted = [...deltas].sort((a, b) => a - b);
      const avg = deltas.reduce((sum, d) => sum + d, 0) / Math.max(1, deltas.length);
      resolve({
        frames: deltas.length,
        avgMs: Number(avg.toFixed(2)),
        p50Ms: Number(sorted[Math.floor(sorted.length * 0.5)]?.toFixed(2) ?? 0),
        p95Ms: Number(sorted[Math.floor(sorted.length * 0.95)]?.toFixed(2) ?? 0),
        maxMs: Number(sorted[sorted.length - 1]?.toFixed(2) ?? 0),
        over33ms: deltas.filter((d) => d > 33.4).length,
        over50ms: deltas.filter((d) => d > 50).length,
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
  expectedAudio404: [],
  failedRequests: [],
  dbWriteRequests: [],
  notes: [],
};

/** S4-D 전에는 `mirror.mp3`가 없다 — 그 404는 정상(샘플) 상태다. */
function isExpectedAudioMiss(url, method) {
  return url.includes('/audio/mirror.mp3') || (method === 'HEAD' && url.includes('/audio/'));
}

const server = await startServer();
const browser = await chromium.launch({ headless: !HEADFUL });

async function newPage(viewport) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const text = m.text();
    // 자산 404는 아래 response 핸들러에서 URL과 함께 분류한다(기대된 음원 부재 포함).
    if (/Failed to load resource: the server responded with a status of 404/.test(text)) return;
    report.consoleErrors.push(text);
  });
  page.on('pageerror', (e) => report.consoleErrors.push(String(e)));
  page.on('requestfailed', (req) => {
    // 폰트·이미지 등 외부 CDN 부재는 제외하고 앱 자산만 기록한다.
    const url = req.url();
    if (isExpectedAudioMiss(url, req.method())) {
      report.expectedAudio404.push(`${req.method()} ${url}`);
      return;
    }
    if (url.startsWith(`http://127.0.0.1:${PORT}/BBS/`)) report.failedRequests.push(`${req.method()} ${url} · ${req.failure()?.errorText ?? ''}`);
  });
  page.on('response', (res) => {
    const url = res.url();
    if (url.includes('/rest/v1/clock_tower_records') && ['POST', 'PATCH', 'PUT', 'DELETE'].includes(res.request().method())) {
      report.dbWriteRequests.push(`${res.request().method()} ${url} → ${res.status()}`);
    }
    if (isExpectedAudioMiss(url, res.request().method())) {
      report.expectedAudio404.push(`${res.request().method()} ${url} → ${res.status()}`);
      return;
    }
    if (url.startsWith(`http://127.0.0.1:${PORT}/BBS/`) && res.status() >= 400 && !url.endsWith('favicon.svg')) {
      report.failedRequests.push(`${res.request().method()} ${url} → ${res.status()}`);
    }
  });
  return { context, page };
}

async function shot(page, name) {
  await page.screenshot({ path: join(OUT, `${name}.png`), fullPage: false });
  report.shots.push({ name, file: join(OUT, `${name}.png`) });
}

/** 살아 있는 하트 수(빨강) — 회색은 잃은 하트다. */
async function aliveHearts(page) {
  return page.locator('span.text-rose-500', { hasText: '♥' }).count();
}

try {
  mkdirSync(OUT, { recursive: true });
  mkdirSync(join(OUT, 'shots'), { recursive: true });

  // ── 실행 1: 일반(보통) 4단계 → 승리까지 ────────────────────────────────
  {
    const { context, page } = await newPage({ width: 390, height: 844 });
    const run = { label: 'normal-mobile', selected: {}, stages: [], me10: null, victory: false, hearts: [] };
    await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
    await shot(page, '01-title');

    await page.getByRole('button', { name: /보스 변경/ }).click();
    await page.getByText('보스 선택').waitFor({ timeout: 5000 });
    await shot(page, '02-boss-select');
    const mirrorCard = page.locator('button', { hasText: '미러' }).first();
    await mirrorCard.scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await shot(page, '02b-boss-select-mirror');
    await mirrorCard.click();
    await page.getByRole('button', { name: /보스전 도전/ }).click();

    await page.getByText('거울의 수호자', { exact: false }).first().waitFor({ timeout: 10000 });
    await shot(page, '03-intro');
    await page.getByRole('button', { name: '전투 시작' }).click();

    // 인트로가 사라지고 공격 창이 시작된다.
    await page.getByText(/회피 중/).first().waitFor({ timeout: 10000 });
    await shot(page, '04-boss-turn-early');

    // ME-10 — 공격 창 진행 중 300프레임(약 5초).
    run.me10 = await page.evaluate(MEASURE_SCRIPT, 300);

    for (let stage = 1; stage <= 4; stage += 1) {
      const attackButton = page.getByRole('button', { name: '공격!' });
      await attackButton.waitFor({ timeout: 20000 });
      const heartsBefore = await aliveHearts(page);
      await shot(page, `05-counter-${stage}`);
      run.stages.push({ stage, heartsBefore });
      await attackButton.click();
      // 공격 직후 전환 → 다음 공격 창 또는 승리
      const victory = page.getByText('승리!');
      const nextWindow = page.getByText(/회피 중/);
      await Promise.race([
        victory.waitFor({ timeout: 20000 }).catch(() => {}),
        nextWindow.first().waitFor({ timeout: 20000 }).catch(() => {}),
      ]);
      if (await victory.count()) {
        run.victory = true;
        break;
      }
    }

    if (run.victory) {
      await page.getByText('승리!').first().waitFor({ timeout: 5000 });
      await shot(page, '06-victory');
      run.victoryText = await page.locator('div', { hasText: /승리!/ }).first().innerText().catch(() => '');
    } else {
      await shot(page, '06-no-victory');
    }
    run.bgm = await page.evaluate(() => window.__clockTowerAudio?.bgm?.() ?? null);
    run.audioState = await page.evaluate(() => window.__clockTowerAudio?.state?.() ?? null);
    run.bgmFiles = await page.evaluate(async () => {
      const status = async (name) => (await fetch(`/BBS/audio/${name}.mp3`, { method: 'HEAD' })).status;
      return { mirror: await status('mirror'), chrono: await status('chrono') };
    });
    run.storedRecords = await page.evaluate(() => {
      const raw = localStorage.getItem('clocktower.records.best.v1');
      if (!raw) return null;
      try {
        const file = JSON.parse(raw);
        return (file.records ?? []).filter((r) => r.bossId === 'mirror').map((r) => ({ mode: r.mode, outcome: r.outcome, stage: r.stage, hpLeft: r.hpLeft }));
      } catch {
        return 'parse-error';
      }
    });
    // 기록 복원: 새로고침 뒤에도 같은 기록이 남아 있는가.
    await page.reload({ waitUntil: 'networkidle' });
    run.storedAfterReload = await page.evaluate(() => {
      const raw = localStorage.getItem('clocktower.records.best.v1');
      if (!raw) return null;
      try {
        const file = JSON.parse(raw);
        return (file.records ?? []).filter((r) => r.bossId === 'mirror').map((r) => ({ mode: r.mode, outcome: r.outcome, stage: r.stage, hpLeft: r.hpLeft }));
      } catch {
        return 'parse-error';
      }
    });
    report.runs.push(run);
    await context.close();
  }

  // ── 실행 1c: 일시정지(탭 전환)·가로 화면 게이트 ────────────────────────
  {
    const { context, page } = await newPage({ width: 390, height: 844 });
    const run = { label: 'pause-landscape' };
    await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
    await page.getByRole('button', { name: /보스 변경/ }).click();
    await page.locator('button', { hasText: '미러' }).first().click();
    await page.getByRole('button', { name: /보스전 도전/ }).click();
    await page.getByRole('button', { name: '전투 시작' }).click();
    await page.getByText(/회피 중/).first().waitFor({ timeout: 10000 });
    // 일시정지 전 남은 시간(공격 창)을 기록한다.
    const beforePause = await page.getByText(/회피 중/).first().textContent().catch(() => '');

    // 탭 전환 재현: visibilityState를 hidden으로 덮고 visibilitychange를 발생시킨다.
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    run.pauseOverlay = await page.getByText('일시정지').first().isVisible().catch(() => false);
    await shot(page, '11-paused');
    // 정지 중 3초를 보낸다 — 이 시간이 공격 창에서 깎이면 안 된다.
    await page.waitForTimeout(3000);

    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.getByRole('button', { name: '계속하기' }).click();
    run.resumed = await page.getByText(/회피 중/).first().isVisible().catch(() => false);
    // 재개 직후 1.4초는 무적(90f) 구간이다 — 이 사이에 추가 피해가 들어가면 안 된다.
    const heartsBeforeResume = await aliveHearts(page);
    await page.waitForTimeout(1400);
    const heartsAfterGuard = await aliveHearts(page);
    run.resumeGuard = {
      heartsBeforeResume,
      heartsAfterGuard,
      noExtraDamage: heartsAfterGuard >= heartsBeforeResume,
    };
    const afterResume = await page.getByText(/회피 중/).first().textContent().catch(() => '');
    const toSeconds = (text) => Number((text ?? '').replace(/[^0-9]/g, '')) || 0;
    run.attackTimer = {
      beforePause,
      afterResume,
      // 3초를 멈춰 있었으므로 남은 시간은 같거나 1초만 줄어야 정상이다.
      frozen: Math.abs(toSeconds(beforePause) - toSeconds(afterResume)) <= 1,
    };

    // 가로 화면: 세로 안내가 뜨고 전투가 멈추는가.
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(600);
    run.landscapeGate = await page.getByText('세로 화면으로 돌려 주세요').isVisible().catch(() => false);
    await shot(page, '12-landscape-gate');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(600);
    run.landscapeCleared = await page.getByText('세로 화면으로 돌려 주세요').isVisible().catch(() => false);
    run.backToBattle = await page.getByText(/회피 중/).first().isVisible().catch(() => false);
    await shot(page, '13-resumed-after-landscape');
    report.runs.push(run);
    await context.close();
  }
  {
    const { context, page } = await newPage({ width: 390, height: 844 });
    const run = { label: 'normal-mobile-idle-defeat', hearts: [] };
    await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
    await page.getByRole('button', { name: /보스 변경/ }).click();
    await page.locator('button', { hasText: '미러' }).first().click();
    await page.getByRole('button', { name: /보스전 도전/ }).click();
    await page.getByRole('button', { name: '전투 시작' }).click();
    await page.getByText(/회피 중/).first().waitFor({ timeout: 10000 });
    // 하트가 줄어드는 것을 1초 간격으로 기록한다.
    for (let i = 0; i < 40; i += 1) {
      const hearts = await aliveHearts(page);
      if (run.hearts[run.hearts.length - 1] !== hearts) run.hearts.push(hearts);
      if (await page.getByText('패배...').count()) break;
      await page.waitForTimeout(1000);
    }
    run.defeat = (await page.getByText('패배...').count()) > 0;
    await shot(page, '10-defeat-idle');
    run.storedRecords = await page.evaluate(() => {
      const raw = localStorage.getItem('clocktower.records.best.v1');
      if (!raw) return null;
      try {
        const file = JSON.parse(raw);
        return (file.records ?? []).filter((r) => r.bossId === 'mirror').map((r) => ({ mode: r.mode, outcome: r.outcome, stage: r.stage, hpLeft: r.hpLeft }));
      } catch {
        return 'parse-error';
      }
    });
    report.runs.push(run);
    await context.close();
  }

  // ── 실행 2: 무한모드 진입·사이클 HUD ──────────────────────────────────
  {
    const { context, page } = await newPage({ width: 390, height: 844 });
    const run = { label: 'endless-mobile', selected: {}, me10: null };
    await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
    await page.getByRole('button', { name: /보스 변경/ }).click();
    await page.locator('button', { hasText: '미러' }).first().click();
    await page.getByRole('button', { name: /무한/ }).first().click();
    await page.getByRole('button', { name: /보스전 도전/ }).click();
    await page.getByRole('button', { name: '전투 시작' }).click();
    await page.getByText(/CYCLE/).first().waitFor({ timeout: 10000 });
    await page.waitForTimeout(2500);
    await shot(page, '07-endless-hud');
    run.me10 = await page.evaluate(MEASURE_SCRIPT, 180);
    run.hudText = await page.locator('div', { hasText: /CYCLE/ }).first().innerText().catch(() => '');
    report.runs.push(run);
    await context.close();
  }

  // ── 실행 3: 데스크톱 뷰포트(레이아웃 확인) ─────────────────────────────
  {
    const { context, page } = await newPage({ width: 1280, height: 900 });
    await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
    await page.getByRole('button', { name: /보스 변경/ }).click();
    await page.locator('button', { hasText: '미러' }).first().click();
    await page.getByRole('button', { name: /보스전 도전/ }).click();
    await shot(page, '08-desktop-intro');
    await page.getByRole('button', { name: '전투 시작' }).click();
    await page.getByText(/회피 중/).first().waitFor({ timeout: 10000 });
    await page.waitForTimeout(1200);
    await shot(page, '09-desktop-battle');
    report.runs.push({ label: 'desktop-1280' });
    await context.close();
  }
} catch (error) {
  report.error = String(error);
} finally {
  writeFileSync(join(OUT, 'result.json'), JSON.stringify(report, null, 2));
  await browser.close();
  server.close();
}

const failed = report.error
  || report.consoleErrors.length > 0
  || report.dbWriteRequests.length > 0
  || !report.runs.some((r) => r.victory)
  || !report.runs.some((r) => r.defeat);
console.log(JSON.stringify({
  ok: !failed,
  error: report.error ?? null,
  consoleErrors: report.consoleErrors,
  dbWriteRequests: report.dbWriteRequests,
  failedRequests: report.failedRequests,
  runs: report.runs,
  shots: report.shots.length,
}, null, 2));
process.exit(failed ? 1 : 0);
