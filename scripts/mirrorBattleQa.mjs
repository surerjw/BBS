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
    // 승리 시나리오는 쉬움(패턴 학습 난이도)에서 정지+반격만으로 4단계를 통과한다.
    // Beta 6.0.1부터 보통은 C1 탄이 끝까지 날아와 정지 플레이어가 4단계에서 패배한다(패배 시나리오는 아래 1b).
    const run = { label: 'easy-mobile-victory', difficulty: 'easy', selected: {}, stages: [], me10: null, victory: false, hearts: [] };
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
    await page.getByRole('button', { name: /쉬움/ }).first().click();
    await page.getByRole('button', { name: /보스전 도전/ }).click();

    await page.getByText('거울의 수호자', { exact: false }).first().waitFor({ timeout: 10000 });
    await shot(page, '03-intro');
    // S4-C: 실제 전투에서 효과음이 몇 번 울리는지 세기 위해 오실레이터 생성 수를 센다.
    await page.evaluate(() => {
      window.__sfxCounter = { osc: 0, buf: 0 };
      const AC = window.AudioContext || window.webkitAudioContext;
      const osc = AC.prototype.createOscillator;
      const buf = AC.prototype.createBufferSource;
      AC.prototype.createOscillator = function patchedOsc(...args) {
        window.__sfxCounter.osc += 1;
        return osc.apply(this, args);
      };
      AC.prototype.createBufferSource = function patchedBuf(...args) {
        window.__sfxCounter.buf += 1;
        return buf.apply(this, args);
      };
    });
    await page.getByRole('button', { name: '전투 시작' }).click();

    // 인트로가 사라지고 공격 창이 시작된다.
    await page.getByText(/회피 중/).first().waitFor({ timeout: 10000 });
    await shot(page, '04-boss-turn-early');

    // ME-10 — 공격 창 진행 중 300프레임(약 5초).
    run.me10 = await page.evaluate(MEASURE_SCRIPT, 300);
    // S4-C: 공격 창 1회 동안 난 효과음(오실레이터/버퍼 생성) 수.
    run.sfx = await page.evaluate(() => window.__sfxCounter ?? null);

    for (let stage = 1; stage <= 4; stage += 1) {
      // Beta 5.1.0(난이도 상향)부터는 **가만히 서 있는 플레이어가 4단계를 버티지 못한다.**
      // 그래서 각 단계에서 반격 창('공격!')과 패배 중 먼저 오는 쪽을 기다린다(패배도 정상 종료).
      const attackButton = page.getByRole('button', { name: '공격!' });
      const defeat = page.getByText('패배...');
      await Promise.race([
        attackButton.waitFor({ timeout: 20000 }).catch(() => {}),
        defeat.first().waitFor({ timeout: 20000 }).catch(() => {}),
      ]);
      const heartsBefore = await aliveHearts(page);
      const countered = (await attackButton.count()) > 0;
      const defeated = (await defeat.count()) > 0;
      await shot(page, `05-counter-${stage}`);
      run.stages.push({ stage, heartsBefore, countered, defeated });
      if (defeated) {
        run.defeat = true;
        break;
      }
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
    // 전투 종료 후 상태 초기화 — '다시 도전'이 첫 단계·풀 하트로 되돌리는가(Beta 6.0.1 QA 보강).
    {
      const retry = page.getByRole('button', { name: '다시 도전' });
      const retryVisible = (await retry.count()) > 0;
      if (retryVisible) {
        const storedBefore = await page.evaluate(() => localStorage.getItem('clocktower.records.best.v1'));
        await retry.click();
        await page.waitForTimeout(500);
        const restartVisible = await page.getByRole('button', { name: '전투 시작' }).isVisible().catch(() => false);
        if (restartVisible) await page.getByRole('button', { name: '전투 시작' }).click();
        await page.getByText(/회피 중/).first().waitFor({ timeout: 10000 });
        const fresh = await page.evaluate(() => window.__mirrorBattle?.read?.() ?? null);
        run.restartReset = {
          introShown: restartVisible,
          hpAfterRestart: fresh?.hp ?? null,
          stageAfterRestart: fresh?.stage ?? null,
          reset: fresh?.hp === 5 && fresh?.stage === 1,
          storedUnchanged: (await page.evaluate(() => localStorage.getItem('clocktower.records.best.v1'))) === storedBefore,
        };
        await shot(page, '06b-restart-reset');
      } else {
        run.restartReset = { reset: false, reason: 'overlay-not-terminal' };
      }
    }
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
    // 프레임 카운터(진단 핸들)로 정지 전/정지 중/재개 후를 직접 비교한다.
    const clockBeforePause = await page.evaluate(() => window.__mirrorBattle?.read?.().clock ?? null);
    await page.waitForTimeout(3000);
    const clockDuringPause = await page.evaluate(() => window.__mirrorBattle?.read?.().clock ?? null);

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
    const clockAfterResume = await page.evaluate(() => window.__mirrorBattle?.read?.().clock ?? null);
    run.pauseFrames = {
      clockBeforePause,
      clockDuringPause,
      clockAfterResume,
      frozen: clockBeforePause !== null && clockBeforePause === clockDuringPause,
      resumedAfter: clockAfterResume !== null && clockAfterResume >= (clockDuringPause ?? 0),
    };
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
  // ── 실행 1b: 패배 시나리오(Beta 6.0.1 QA 보강) ────────────────────────────
  // 보통 1단계에서 반격 1회 성공 → 2단계(G1)부터는 반격하지 않고 방치한다.
  // 2단계 창이 끝나면 반격 기회가 오지만 누르지 않아 '타이밍 놓침' → 같은 단계가 반복되며 피해가 누적되어 패배한다.
  {
    const { context, page } = await newPage({ width: 390, height: 844 });
    const run = { label: 'normal-defeat-and-counter-miss', hearts: [5], stagesSeen: [], misses: 0 };
    await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
    await page.getByRole('button', { name: /보스 변경/ }).click();
    await page.locator('button', { hasText: '미러' }).first().click();
    await page.getByRole('button', { name: /보스전 도전/ }).click();
    await page.getByRole('button', { name: '전투 시작' }).click();
    await page.getByText(/회피 중/).first().waitFor({ timeout: 10000 });
    // 1단계: 공격!이 뜨면 1회 클릭해 2단계로 넘어간다.
    await page.getByRole('button', { name: '공격!' }).waitFor({ timeout: 20000 });
    const stageBefore = await page.evaluate(() => window.__mirrorBattle?.read?.().stage ?? null);
    await page.getByRole('button', { name: '공격!' }).click();
    run.counteredStage1 = stageBefore;
    await page.getByText(/회피 중/).first().waitFor({ timeout: 10000 });
    // 2단계부터는 아무것도 누르지 않는다 — 반격 기회를 놓쳐도 단계가 넘어가지 않고 반복된다.
    let sawPlayerTurnMissed = false;
    for (let i = 0; i < 120; i += 1) {
      const hearts = await aliveHearts(page);
      if (run.hearts[run.hearts.length - 1] !== hearts) run.hearts.push(hearts);
      const st = await page.evaluate(() => window.__mirrorBattle?.read?.() ?? null);
      if (st && !run.stagesSeen.includes(st.stage)) run.stagesSeen.push(st.stage);
      if (st?.overlay === 'playerTurn' && !sawPlayerTurnMissed) {
        sawPlayerTurnMissed = true;
        run.counterWindowAppeared = true;
      }
      if (sawPlayerTurnMissed && st?.overlay === 'bossTurn' && st.clock < 60) run.misses += 1;
      if (await page.getByText('패배...').count()) break;
      await page.waitForTimeout(500);
    }
    run.defeat = (await page.getByText('패배...').count()) > 0;
    await shot(page, '10b-defeat-stage2');
    run.final = await page.evaluate(() => window.__mirrorBattle?.read?.() ?? null);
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

  // ── 실행 1e: 불가능 최종 폭주(S3-B) — 테스트 진입에서 진입·판정·일시정지·마지막 반격 ──
  {
    const { context, page } = await newPage({ width: 390, height: 844 });
    const run = { label: 'rampage-playtest' };
    await page.goto(`http://127.0.0.1:${PORT}/BBS/?playtest=mirror-rampage`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 15000 });
    await shot(page, '21-rampage-intro');
    await page.getByRole('button', { name: '전투 시작' }).click();
    await page.getByText(/폭주 준비/).first().waitFor({ timeout: 10000 });
    run.header = await page.getByText(/최종 폭주/).first().textContent().catch(() => '');
    run.testBadge = await page.getByText('TEST', { exact: true }).count();
    await shot(page, '22-rampage-warmup');
    run.clockAtWarmup = await page.evaluate(() => window.__mirrorBattle?.read?.().clock ?? null);

    // 예열 2초가 지나면 본편 표시로 바뀐다.
    await page.getByText(/^폭주 \d+s$/).first().waitFor({ timeout: 8000 });
    await shot(page, '23-rampage-running');
    run.rampageWindow = await page.evaluate(() => window.__mirrorBattle?.read?.().window ?? null);

    // 폭주 중 일시정지 → 프레임 정지 확인.
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    const before = await page.evaluate(() => window.__mirrorBattle?.read?.().clock ?? null);
    await page.waitForTimeout(1500);
    const during = await page.evaluate(() => window.__mirrorBattle?.read?.().clock ?? null);
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.getByRole('button', { name: '계속하기' }).click();
    run.rampagePause = { before, during, frozen: before !== null && before === during };

    // 폭주가 끝나면 마지막 반격 창이 열린다 → 공격 → 승리.
    // Beta 5.1.0부터는 가만히 서 있으면 폭주 중에 패배한다 — 둘 중 먼저 오는 쪽을 받는다.
    const attack = page.getByRole('button', { name: '공격!' });
    const rampageDefeat = page.getByText('패배...');
    await Promise.race([
      attack.waitFor({ timeout: 60000 }).catch(() => {}),
      rampageDefeat.first().waitFor({ timeout: 60000 }).catch(() => {}),
    ]);
    run.idleDefeated = (await rampageDefeat.count()) > 0;
    if (run.idleDefeated) {
      run.defeat = true;
      await shot(page, '25-rampage-defeat');
    } else {
      await shot(page, '24-rampage-final-counter');
      await attack.click();
      await page.getByText('승리!').first().waitFor({ timeout: 15000 });
      run.victory = true;
      await shot(page, '25-rampage-victory');
      run.records = await page.evaluate(() => {
        const raw = localStorage.getItem('clocktower.records.best.v1');
        if (!raw) return [];
        return (JSON.parse(raw).records ?? []).filter((r) => r.bossId === 'mirror');
      });
    }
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

  // ── 실행 1d: 불가능 난이도 — 기록이 일반과 섞이지 않는지 ────────────────
  {
    const { context, page } = await newPage({ width: 390, height: 844 });
    const run = { label: 'impossible-record' };
    await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
    await page.getByRole('button', { name: /보스 변경/ }).click();
    await page.locator('button', { hasText: '미러' }).first().click();
    await page.getByRole('button', { name: /불가능/ }).first().click();
    await page.getByRole('button', { name: /보스전 도전/ }).click();
    await page.getByRole('button', { name: '전투 시작' }).click();
    await page.getByText(/회피 중/).first().waitFor({ timeout: 10000 });
    // 가만히 서서 패배까지(불가능은 창 540f·반격 270f).
    for (let i = 0; i < 90; i += 1) {
      if (await page.getByText('패배...').count()) break;
      await page.waitForTimeout(1000);
    }
    run.defeat = (await page.getByText('패배...').count()) > 0;
    run.records = await page.evaluate(() => {
      const raw = localStorage.getItem('clocktower.records.best.v1');
      if (!raw) return [];
      const file = JSON.parse(raw);
      return (file.records ?? []).filter((r) => r.bossId === 'mirror').map((r) => ({ mode: r.mode, difficulty: r.difficulty, outcome: r.outcome, stage: r.stage }));
    });
    await shot(page, '20-impossible-defeat');
    report.runs.push(run);
    await context.close();
  }

  // ── 실행 2b: 연습 모드(S4-A) — 패턴·재시작·일시정지·프레임 관찰·기록 없음 ──
  {
    const { context, page } = await newPage({ width: 390, height: 844 });
    const run = { label: 'practice-pattern' };
    await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
    await page.getByRole('button', { name: /패턴 연습/ }).click();
    await page.getByText('패턴 연습', { exact: false }).first().waitFor({ timeout: 5000 });
    await page.locator('button', { hasText: '미러' }).first().click();
    await page.waitForTimeout(400);
    await shot(page, '14-practice-select');
    await page.getByRole('button', { name: /기본형/ }).click();
    await page.getByRole('button', { name: '연습 시작' }).click();
    await page.getByText(/연습 ·/).first().waitFor({ timeout: 10000 });
    run.header = await page.getByText(/연습 ·/).first().textContent();
    await page.waitForTimeout(1500);
    const frameText = async () => (await page.locator('span', { hasText: /^프레임/ }).first().textContent().catch(() => ''));
    const framesOf = (text) => Number((text ?? '').split('/')[0].replace(/[^0-9]/g, '')) || 0;
    const before = await frameText();
    await page.waitForTimeout(800);
    const after = await frameText();
    run.framesAdvance = { before, after, advancing: framesOf(after) > framesOf(before) };

    // 일시정지 → +1f(프레임 관찰)
    await page.getByRole('button', { name: '일시정지' }).click();
    run.paused = await page.getByText('일시정지').first().isVisible().catch(() => false);
    const pausedFrame = await frameText();
    await page.getByRole('button', { name: '+1f' }).last().click();
    await page.waitForTimeout(300);
    const steppedFrame = await frameText();
    run.frameStep = { pausedFrame, steppedFrame, stepped: framesOf(steppedFrame) === framesOf(pausedFrame) + 1 };
    await shot(page, '15-practice-paused-step');
    await page.getByRole('button', { name: '계속하기' }).click();
    await page.getByRole('button', { name: '계속하기' }).waitFor({ state: 'detached', timeout: 3000 }).catch(() => {});

    // 패턴 다시 → 프레임이 0 근처로 돌아간다.
    await page.getByRole('button', { name: '패턴 다시' }).click();
    await page.waitForTimeout(250);
    const restartFrame = await frameText();
    run.restart = { restartFrame, reset: framesOf(restartFrame) < 30 };
    run.storedRecords = await page.evaluate(() => {
      const raw = localStorage.getItem('clocktower.records.best.v1');
      if (!raw) return [];
      const file = JSON.parse(raw);
      return (file.records ?? []).filter((r) => r.bossId === 'mirror');
    });
    await shot(page, '16-practice-pattern');
    report.runs.push(run);
    await context.close();
  }

  // ── 실행 2c: 연습 진입 종류(단계·무한 사이클·반격 타이밍) ────────────────
  {
    const { context, page } = await newPage({ width: 390, height: 844 });
    const run = { label: 'practice-entries', entries: [] };
    const openPractice = async () => {
      await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
      await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
      await page.getByRole('button', { name: /패턴 연습/ }).click();
      await page.locator('button', { hasText: '미러' }).first().click();
    };

    // 단계 연습
    await openPractice();
    await page.getByRole('button', { name: '4단계' }).click();
    await page.getByRole('button', { name: /기본형/ }).click();
    await page.getByRole('button', { name: '연습 시작' }).click();
    await page.getByText(/연습 · 4단계/).first().waitFor({ timeout: 10000 });
    run.entries.push({ kind: 'stage4', header: await page.getByText(/연습 · 4단계/).first().textContent() });
    await shot(page, '17-practice-stage4');

    // 무한 6사이클
    await openPractice();
    await page.getByRole('button', { name: '6사이클' }).click();
    await page.getByRole('button', { name: /기본형/ }).click();
    await page.getByRole('button', { name: '연습 시작' }).click();
    await page.getByText(/연습 · 무한 6사이클/).first().waitFor({ timeout: 10000 });
    run.entries.push({ kind: 'cycle6', header: await page.getByText(/연습 · 무한 6사이클/).first().textContent() });
    await shot(page, '18-practice-cycle6');

    // 반격 타이밍만
    await openPractice();
    await page.getByRole('button', { name: /반격 타이밍만/ }).click();
    await page.getByRole('button', { name: /기본형/ }).click();
    await page.getByRole('button', { name: '연습 시작' }).click();
    await page.getByRole('button', { name: '공격!' }).waitFor({ timeout: 10000 });
    run.entries.push({ kind: 'counter', attackButton: true });
    await shot(page, '19-practice-counter');

    // 최종 폭주 연습(S3-B)
    await openPractice();
    await page.getByRole('button', { name: /최종 폭주 연습/ }).click();
    await page.getByRole('button', { name: /기본형/ }).click();
    await page.getByRole('button', { name: '연습 시작' }).click();
    await page.getByText(/연습 · 최종 폭주/).first().waitFor({ timeout: 10000 });
    run.entries.push({ kind: 'rampage', header: await page.getByText(/연습 · 최종 폭주/).first().textContent() });
    await shot(page, '26-practice-rampage');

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

// Beta 6.0.1 QA 통과 조건 — 낡은 "방치 패배" 판정을 승리·패배·피해·반격·단계·초기화·기록을 각각 재현하는 검사로 교체.
const normalRun = report.runs.find((r) => r.label === 'easy-mobile-victory');
const defeatRun = report.runs.find((r) => r.label === 'normal-defeat-and-counter-miss');
const pauseRun = report.runs.find((r) => r.label === 'pause-landscape');
const practiceRun = report.runs.find((r) => r.label === 'practice-pattern');
const checks = {
  noError: !report.error,
  consoleClean: report.consoleErrors.length === 0,
  noDbWrites: report.dbWriteRequests.length === 0,
  // 승리 시나리오: 4단계 반격 → 승리, 피해·하트 감소 기록, 승리 기록 저장·새로고침 복원.
  victory: Boolean(normalRun?.victory),
  damageObserved: (defeatRun?.hearts?.length ?? 1) > 1,
  victoryStagesAdvanced: (normalRun?.stages ?? []).map((s) => s.stage).join(',') === '1,2,3,4',
  victoryRecordSaved: (normalRun?.storedRecords ?? []).some((r) => r.mode === 'normal' && r.outcome === 'victory' && r.stage === 4),
  victoryRecordReloaded: JSON.stringify(normalRun?.storedAfterReload ?? null) === JSON.stringify(normalRun?.storedRecords ?? null),
  // 초기화: '다시 도전' → hp 5·1단계, 기록 유지.
  restartReset: Boolean(normalRun?.restartReset?.reset && normalRun?.restartReset?.storedUnchanged),
  // 패배 시나리오: 1단계 반격 성공 → 2단계에서 반격 누락 → 방치로 피해 누적 → 패배, 패배 기록 저장.
  defeat: Boolean(defeatRun?.defeat),
  defeatDamageObserved: (defeatRun?.hearts?.length ?? 1) > 1 || (defeatRun?.final?.hp ?? 5) === 0,
  counterMissObserved: Boolean(defeatRun?.counterWindowAppeared) && defeatRun?.final?.overlay === 'defeat',
  defeatRecordSaved: (defeatRun?.storedRecords ?? []).some((r) => r.mode === 'normal' && r.outcome === 'defeat' && r.stage === 2),
  // 반격·단계 전환·일시정지·연습 기록 미저장.
  counterTransition: report.runs.some((r) => (r.stages ?? []).some((s) => s.countered)),
  pauseFrozen: Boolean(pauseRun?.pauseFrames?.frozen),
  practiceUnsaved: Array.isArray(practiceRun?.storedRecords) && practiceRun.storedRecords.length === 0,
};
const failed = Object.values(checks).some((v) => !v);
console.log(JSON.stringify({
  ok: !failed,
  checks,
  error: report.error ?? null,
  consoleErrors: report.consoleErrors,
  dbWriteRequests: report.dbWriteRequests,
  failedRequests: report.failedRequests,
  runs: report.runs,
  shots: report.shots.length,
}, null, 2));
process.exit(failed ? 1 : 0);
