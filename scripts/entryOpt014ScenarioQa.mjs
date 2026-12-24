/**
 * CMD-20261224-014 P0 — 4보스 × 7시나리오 진입 지연 계측 (모바일 390x844 · CPU 4x · 1.6Mbps/RTT150ms).
 *
 * 시나리오
 *   immediate : 보스 선택 직후 즉시 '보스전 도전'
 *   wait100   : 보스 선택 후 100ms 뒤 클릭
 *   wait200   : 200ms 뒤 클릭 (기존 디바운스 경계)
 *   wait500   : 500ms 뒤 클릭
 *   wait1000  : 1000ms 뒤 클릭 (사전 로딩 완료)
 *   rapid     : 다른 보스 3종을 30ms 간격으로 연속 변경한 뒤 최종 보스 선택 → 즉시 진입
 *   reentry   : 최종 보스 진입 → '타이틀로' → 같은 보스 재입장
 *
 * 측정(페이지 내부 이벤트 타임스탬프 기준, performance.now() 동일 time origin)
 *   - cardClick       : 보스 카드 클릭 이벤트 시각 (보스 선택 시점)
 *   - challengePointerDown / challengeClick : '보스전 도전' 포인터다운·클릭 이벤트 시각
 *   - ready           : '전투 시작' 버튼이 DOM에 나타나 보이는 시점 (CMD-013 진입 지표와 동일 정의)
 *   - pwClickToReady  : CMD-013 스크립트와 동일한 하네스 기준(클릭 호출 직전 performance.now() → waitFor 반환 후)
 *
 * 실행:
 *   node scripts/entryOpt014ScenarioQa.mjs --dir dist --label before --boss mirror \
 *     --scenarios immediate,wait100,wait200,wait500,wait1000,rapid,reentry --runs 5 \
 *     --out docs/data/entry-opt-cmd014/before
 */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const a = {};
  for (let i = 2; i < argv.length; i += 1) {
    const k = argv[i];
    if (!k.startsWith('--')) continue;
    const n = argv[i + 1];
    if (n === undefined || n.startsWith('--')) a[k.slice(2)] = true;
    else { a[k.slice(2)] = n; i += 1; }
  }
  return a;
}
const args = parseArgs(process.argv);
const DIR = path.resolve(args.dir ?? 'dist');
const LABEL = args.label ?? 'before';
const BOSSES = String(args.boss ?? 'chrono,gearknight,void,mirror').split(',').filter(Boolean);
const SCENARIOS = String(args.scenarios ?? 'immediate,wait100,wait200,wait500,wait1000,rapid,reentry').split(',').filter(Boolean);
const RUNS = Number(args.runs ?? 5);
const ENV = args.env === 'desktop' ? 'desktop' : 'mobile';
const OUT_DIR = path.resolve(args.out ?? path.join('docs', 'data', 'entry-opt-cmd014', LABEL));

const BOSS_NAMES = { chrono: '크로노', gearknight: '기어 나이트', void: '보이드', mirror: '미러' };
const HEADINGS = {
  chrono: '시계탑의 관리자 크로노',
  gearknight: '기계 탑의 수호자 기어 나이트',
  void: '공허의 지배자 보이드',
  mirror: '거울의 수호자 미러',
};
const CHUNK_RES = { chrono: /\/BossBattle-/, gearknight: /\/GearKnightBattle-/, void: /\/VoidBattle-/, mirror: /\/MirrorBattle-/ };

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg' };
const server = http.createServer((req, res) => {
  let u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (u.startsWith('/BBS/')) u = u.slice(5);
  if (!u || u === '/') u = 'index.html';
  const f = path.join(DIR, u);
  if (!fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); res.end(); return; }
  const ext = path.extname(f);
  const gz = ['.html', '.js', '.css'].includes(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
  const raw = gz ? zlib.gzipSync(fs.readFileSync(f)) : null;
  const st = fs.statSync(f);
  res.writeHead(200, {
    'content-type': MIME[ext] ?? 'application/octet-stream',
    'content-length': String(raw ? raw.length : st.size),
    'cache-control': 'no-store',
    ...(gz ? { 'content-encoding': 'gzip' } : {}),
  });
  res.end(raw ?? fs.readFileSync(f));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const PORT = server.address().port;
const SITE = `http://127.0.0.1:${PORT}/BBS/`;

function instrument() {
  const L = window.__entry = { t: {}, cardClicks: [], ready: null, readyTimes: [] };
  const NAME = { '크로노': 'chrono', '기어 나이트': 'gearknight', '보이드': 'void', '미러': 'mirror' };
  const whichCard = (b) => {
    const h2 = b.querySelector('h2');
    if (!h2) return null;
    const tx = h2.textContent || '';
    for (const k of Object.keys(NAME)) if (tx.includes(k)) return NAME[k];
    return null;
  };
  window.addEventListener('pointerdown', (e) => {
    const b = e.target && e.target.closest ? e.target.closest('button') : null;
    if (!b) return;
    const tx = b.textContent || '';
    if (tx.includes('보스전 도전')) {
      if (L.t.challengePointerDown == null) { L.t.challengePointerDown = e.timeStamp; L.t.challengePointerDownNow = performance.now(); }
    } else {
      const c = whichCard(b);
      if (c && L.t.cardPointerDown == null) { L.t.cardPointerDown = e.timeStamp; L.t.cardPointerDownNow = performance.now(); }
    }
  }, true);
  window.addEventListener('click', (e) => {
    const b = e.target && e.target.closest ? e.target.closest('button') : null;
    if (!b) return;
    const tx = b.textContent || '';
    if (tx.includes('보스전 도전')) {
      if (L.t.challengeClick == null) { L.t.challengeClick = e.timeStamp; L.t.challengeClickNow = performance.now(); }
      L.challengeClicks = L.challengeClicks || [];
      L.challengeClicks.push(Math.round(e.timeStamp));
    } else {
      const c = whichCard(b);
      if (c) {
        L.t.cardClick = e.timeStamp;
        L.t.cardClickNow = performance.now();
        L.cardClicks = L.cardClicks || [];
        L.cardClicks.push([c, Math.round(e.timeStamp)]);
      }
    }
  }, true);
  // 매 프레임 1회 확인(Playwright waitFor('visible') 폴링과 같은 해상도, DOM 변이마다 querySelectorAll하지 않아 부하 최소)
  const check = () => {
    if (L.ready != null) return;
    const btn = Array.from(document.querySelectorAll('button'))
      .find((b) => (b.textContent || '').includes('전투 시작') && b.getClientRects().length > 0);
    if (btn) {
      L.ready = performance.now();
      L.readyTimes = L.readyTimes || [];
      L.readyTimes.push(Math.round(L.ready));
    }
  };
  try {
    new PerformanceObserver((list) => {
      L.longTasks = L.longTasks || [];
      for (const e of list.getEntries()) L.longTasks.push([Math.round(e.startTime), Math.round(e.duration)]);
    }).observe({ type: 'longtask', buffered: true });
  } catch { /* ignore */ }
  const raf = () => {
    const n = performance.now();
    if (L.lastRaf != null) {
      L.rafGaps = L.rafGaps || [];
      L.rafGaps.push([Math.round(n), Math.round(n - L.lastRaf)]);
      if (L.rafGaps.length > 120) L.rafGaps.shift();
    }
    L.lastRaf = n;
    check();
    requestAnimationFrame(raf);
  };
  requestAnimationFrame(raf);
  window.__entryReset = () => {
    L.t = {};
    L.cardClicks = [];
    L.challengeClicks = [];
    L.ready = null;
    L.readyTimes = [];
    L.longTasks = [];
  };
}

const med = (a) => {
  const s = [...a].filter((x) => typeof x === 'number' && Number.isFinite(x)).sort((x, y) => x - y);
  if (!s.length) return null;
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function collect(page) {
  return page.evaluate(() => {
    const E = window.__entry;
    const res = performance.getEntriesByType('resource')
      .filter((r) => /\.js(\?|$)|\.mp3(\?|$)/.test(r.name))
      .map((r) => ({
        p: r.name.replace(location.origin, ''),
        start: Math.round(r.startTime),
        end: Math.round(r.responseEnd),
        dur: Math.round(r.duration),
        tr: r.transferSize,
        dec: r.decodedBodySize,
      }));
    return {
      t: { ...E.t },
      cardClicks: E.cardClicks ? [...E.cardClicks] : [],
      challengeClicks: E.challengeClicks ? [...E.challengeClicks] : [],
      readyTimes: E.readyTimes ? [...E.readyTimes] : [],
      ready: E.ready,
      longTasks: E.longTasks ? [...E.longTasks] : [],
      rafGaps: E.rafGaps ? [...E.rafGaps] : [],
      res,
      now: performance.now(),
    };
  });
}

async function leaveToTitle(page) {
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    const state = await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      const titleBtn = buttons.find((x) => (x.textContent || '').includes('보스전 도전') && x.getClientRects().length > 0);
      if (titleBtn) return 'title';
      const exit = buttons.find((x) => ['타이틀로', '기록 없이 나가기', '기록 없이 타이틀로'].includes((x.textContent || '').trim()));
      if (exit) { exit.click(); return 'clicked'; }
      return 'none';
    });
    if (state === 'title') return;
    await sleep(120);
  }
  throw new Error('leaveToTitle timeout');
}

async function runOne(browser, boss, scenario, runIdx) {
  const ctx = await browser.newContext(ENV === 'desktop'
    ? { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 }
    : { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  const dbWrites = [];
  const jsReqs = [];
  const mp3Reqs = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 200)); });
  page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 200)));
  page.on('request', (req) => {
    const u = req.url();
    if (/\.js(\?|$)/.test(u)) jsReqs.push(u.replace(/^https?:\/\/[^/]+/, ''));
    if (/\.mp3(\?|$)/.test(u)) mp3Reqs.push(u.replace(/^https?:\/\/[^/]+/, ''));
    if (/\/rest\/v1\//.test(u) && ['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method())) dbWrites.push(`${req.method()} ${u}`);
  });
  await page.addInitScript(instrument);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Performance.enable');
  if (ENV !== 'desktop') {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 93_750 });
  }

  const out = { run: runIdx + 1, scenario, boss };
  try {
    await page.goto(SITE, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /보스 변경/ }).first().waitFor({ state: 'visible', timeout: 60000 });
    await sleep(3000); // CMD-013 스크립트와 동일: 타이틀 최초 진입 후 3초 대기(기본 보스 크로노 사전 로딩 완료)

    const openBossSelect = async () => {
      await page.getByRole('button', { name: /보스 변경/ }).click();
      await page.getByText('BOSS SELECT').first().waitFor({ state: 'visible', timeout: 15000 });
    };
    const selectBoss = async (id) => {
      const card = page.locator('button', { hasText: BOSS_NAMES[id] }).first();
      await card.scrollIntoViewIfNeeded();
      await card.click();
      await page.locator('h1', { hasText: HEADINGS[id] }).first().waitFor({ state: 'visible', timeout: 15000 });
    };
    const clickChallenge = async (holdMs = 0) => {
      const t0 = await page.evaluate(() => performance.now());
      const loc = page.getByRole('button', { name: /보스전 도전/ }).first();
      if (holdMs > 0) await loc.click({ delay: holdMs }); // mousedown → holdMs → mouseup (사람 탭 지속시간 모사)
      else await loc.click();
      await page.getByRole('button', { name: '전투 시작' }).first().waitFor({ state: 'visible', timeout: 60000 });
      const t1 = await page.evaluate(() => performance.now());
      return { t0, t1 };
    };

    if (scenario === 'rapid') {
      const order = ['mirror', 'void', 'gearknight', 'chrono'];
      const seq = order.filter((x) => x !== boss).concat(boss);
      out.rapidSequence = seq;
      await page.evaluate(async (names) => {
        const sleepLocal = (ms) => new Promise((r) => setTimeout(r, ms));
        const waitFor = async (pred, timeout = 8000) => { const t0 = performance.now(); while (performance.now() - t0 < timeout) { const v = pred(); if (v) return v; await sleepLocal(4); } return null; };
        for (const name of names) {
          const openBtn = await waitFor(() => Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').includes('보스 변경') && b.getClientRects().length));
          openBtn.click();
          const card = await waitFor(() => Array.from(document.querySelectorAll('button')).find((b) => { const h2 = b.querySelector('h2'); return h2 && (h2.textContent || '').includes(name) && b.getClientRects().length; }));
          card.click();
          await waitFor(() => Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').includes('보스전 도전') && b.getClientRects().length));
          await sleepLocal(30);
        }
      }, seq.map((id) => BOSS_NAMES[id]));
      const pw = await clickChallenge();
      const snap = await collect(page);
      out.phases = { pw };
      out.snap = snap;
    } else if (scenario === 'reentry') {
      await openBossSelect();
      await selectBoss(boss);
      await sleep(1000);
      const first = await clickChallenge();
      out.firstEntryClickToReady = Math.round(first.t1 - first.t0);
      await leaveToTitle(page);
      await sleep(150);
      await page.evaluate(() => window.__entryReset());
      await sleep(50);
      const pw = await clickChallenge();
      const snap = await collect(page);
      out.phases = { pw };
      out.snap = snap;
    } else {
      const WAIT_MAP = { immediate: 0, immediateHold80: 0, wait100: 100, wait200: 200, wait500: 500, wait1000: 1000 };
      const wait = WAIT_MAP[scenario] ?? 0;
      const hold = scenario === 'immediateHold80' ? 80 : 0;
      await openBossSelect();
      await selectBoss(boss);
      if (wait > 0) await sleep(wait);
      const pw = await clickChallenge(hold);
      const snap = await collect(page);
      out.phases = { pw };
      out.snap = snap;
    }

    // ── 파생 지표 ──
    const snap = out.snap;
    const t = snap.t;
    const ready = snap.ready;
    let refCardClick = t.cardClick;
    if (scenario === 'rapid' || scenario === 'reentry') {
      // 마지막 카드 클릭 = 최종 보스 선택 시점
      if (snap.cardClicks.length) refCardClick = snap.cardClicks[snap.cardClicks.length - 1][1];
    }
    const cardClick = refCardClick;
    const challengeClick = t.challengeClick;
    const pointerDown = t.challengePointerDown;
    out.metrics = {
      cardClick: cardClick != null ? Math.round(cardClick) : null,
      challengePointerDown: pointerDown != null ? Math.round(pointerDown) : null,
      challengeClick: challengeClick != null ? Math.round(challengeClick) : null,
      pointerToClickGapMs: pointerDown != null && challengeClick != null ? Math.round(challengeClick - pointerDown) : null,
      ready: ready != null ? Math.round(ready) : null,
      clockSkewMs: {
        cardClick: t.cardClick != null && t.cardClickNow != null ? Math.round((t.cardClickNow - t.cardClick) * 10) / 10 : null,
        challengeClick: t.challengeClick != null && t.challengeClickNow != null ? Math.round((t.challengeClickNow - t.challengeClick) * 10) / 10 : null,
      },
      // 클릭(이벤트) → 전투 조작 가능
      clickToReadyMs: challengeClick != null && ready != null ? Math.round(ready - challengeClick) : null,
      // 포인터다운 → 전투 조작 가능
      pointerDownToReadyMs: pointerDown != null && ready != null ? Math.round(ready - pointerDown) : null,
      // 보스 선택(카드 클릭) → 전투 조작 가능 전체
      selectToReadyMs: cardClick != null && ready != null ? Math.round(ready - cardClick) : null,
      // CMD-013 하네스와 동일한 기준(클릭 호출 직전 → waitFor 반환 후)
      pwClickToReadyMs: Math.round(out.phases.pw.t1 - out.phases.pw.t0),
      // ready 이후 600ms 창의 long task 합(메인스레드 점유 — waitFor 반환 지연·체감 조작 가능 시간 해석용)
      busyMsAfterReady: (() => {
        if (ready == null) return null;
        return Math.round((snap.longTasks || []).filter(([s, d]) => s + d > ready && s < ready + 600)
          .reduce((sum, [s, d]) => sum + Math.max(0, Math.min(s + d, ready + 600) - Math.max(s, ready)), 0));
      })(),
      longTasksDuringEntry: (snap.longTasks || []).filter(([s, d]) => (challengeClick == null || s + d >= challengeClick) && (ready == null || s <= ready + 600)),
    };

    // 요청 분석: 선택 시점 이후 새로 요청된 리소스
    const sinceCard = snap.res.filter((r) => r.start >= (cardClick ?? 0) - 5);
    const bossChunksSinceCard = { chrono: 0, gearknight: 0, void: 0, mirror: 0 };
    for (const r of sinceCard) {
      for (const [id, re] of Object.entries(CHUNK_RES)) if (re.test(r.p)) bossChunksSinceCard[id] += 1;
    }
    const allBossChunksTotal = { chrono: 0, gearknight: 0, void: 0, mirror: 0 };
    for (const r of snap.res) for (const [id, re] of Object.entries(CHUNK_RES)) if (re.test(r.p)) allBossChunksTotal[id] += 1;
    const urlCounts = {};
    for (const r of snap.res) urlCounts[r.p.split('?')[0]] = (urlCounts[r.p.split('?')[0]] || 0) + 1;
    const duplicates = Object.entries(urlCounts).filter(([, n]) => n > 1).map(([p, n]) => ({ p, n }));
    const mp3BeforeClick = snap.res.filter((r) => /\.mp3/.test(r.p) && r.start >= (cardClick ?? 0) - 5 && r.start <= (challengeClick ?? 0));
    const mp3DuringEntry = snap.res.filter((r) => /\.mp3/.test(r.p) && r.start > (challengeClick ?? 0));
    out.requests = {
      jsSinceCard: sinceCard.filter((r) => /\.js/.test(r.p)).map((r) => ({ p: r.p, start: r.start, end: r.end, tr: r.tr, dec: r.dec })),
      bossChunksSinceCard,
      bossChunksRunTotal: allBossChunksTotal,
      duplicatesSinceCard: duplicates.filter((d) => d.p.includes('/assets/')),
      mp3BeforeChallengeClick: mp3BeforeClick.map((r) => r.p),
      mp3AfterChallengeClick: mp3DuringEntry.map((r) => ({ p: r.p, start: r.start, end: r.end, tr: r.tr })),
      jsRequestsSeenByNetwork: jsReqs.length,
      mp3RequestsSeenByNetwork: mp3Reqs.length,
      newJsTransferSinceCard: sinceCard.filter((r) => /\.js/.test(r.p)).reduce((s, r) => s + (r.tr || 0), 0),
      newJsDecodedSinceCard: sinceCard.filter((r) => /\.js/.test(r.p)).reduce((s, r) => s + (r.dec || 0), 0),
    };
  } catch (err) {
    out.error = String(err && err.stack ? err.stack : err);
  } finally {
    out.consoleErrors = consoleErrors;
    out.pageErrors = pageErrors;
    out.dbWrites = dbWrites;
    await ctx.close().catch(() => {});
  }
  return out;
}

const report = {
  label: LABEL,
  envKind: ENV,
  distDir: DIR,
  env: ENV === 'desktop'
    ? 'desktop 1280x800 dpr1 · 스로틀 없음 · headless Chromium'
    : 'mobile 390x844 dpr2 isMobile · CDP CPU 4x · 1.6Mbps/upload 93.75kbps/RTT150ms · headless Chromium',
  startedAt: new Date().toISOString(),
  notes: [
    '로컬 정적 서버(/BBS/)로 env-less vite build dist를 서빙 — 운영 DB·외부 요청 없음(DB 쓰기 0 확인)',
    'headless Chromium(서버) 모사 측정이며 실제 실기기 값이 아님',
    'clickToReadyMs: 페이지 내 click 이벤트 타임스탬프 → 전투 시작 버튼 표시 시점(MutationObserver)',
    'pwClickToReadyMs: CMD-013 계측 스크립트와 동일한 하네스 기준(클릭 호출 직전 performance.now() → waitFor 반환 후)',
    'selectToReadyMs: 마지막 보스 카드 click 이벤트 → 전투 시작 버튼 표시',
  ],
  configs: [],
};
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
fs.mkdirSync(OUT_DIR, { recursive: true });
try {
  for (const boss of BOSSES) {
    for (const scenario of SCENARIOS) {
      const runs = [];
      for (let i = 0; i < RUNS; i += 1) {
        const r = await runOne(browser, boss, scenario, i);
        runs.push(r);
        process.stderr.write(`[${LABEL}] ${boss}/${scenario} ${i + 1}/${RUNS} ${r.error ? 'ERR ' + r.error.split('\n')[0] : `clickToReady=${r.metrics?.clickToReadyMs} selToReady=${r.metrics?.selectToReadyMs} pw=${r.metrics?.pwClickToReadyMs}`}\n`);
      }
      const ok = runs.filter((r) => !r.error);
      const cfg = {
        boss,
        scenario,
        runs: RUNS,
        okRuns: ok.length,
        medians: {
          clickToReadyMs: med(ok.map((r) => r.metrics.clickToReadyMs)),
          pointerDownToReadyMs: med(ok.map((r) => r.metrics.pointerDownToReadyMs)),
          selectToReadyMs: med(ok.map((r) => r.metrics.selectToReadyMs)),
          pwClickToReadyMs: med(ok.map((r) => r.metrics.pwClickToReadyMs)),
          pointerToClickGapMs: med(ok.map((r) => r.metrics.pointerToClickGapMs)),
        },
        bossChunksSinceCard: {
          chrono: med(ok.map((r) => r.requests.bossChunksSinceCard.chrono)),
          gearknight: med(ok.map((r) => r.requests.bossChunksSinceCard.gearknight)),
          void: med(ok.map((r) => r.requests.bossChunksSinceCard.void)),
          mirror: med(ok.map((r) => r.requests.bossChunksSinceCard.mirror)),
        },
        duplicateAssetRequests: med(ok.map((r) => r.requests.duplicatesSinceCard.length)),
        mp3BeforeChallengeClick: med(ok.map((r) => r.requests.mp3BeforeChallengeClick.length)),
        newJsTransferSinceCardBytes: med(ok.map((r) => r.requests.newJsTransferSinceCard)),
        errors: { console: runs.reduce((s, r) => s + r.consoleErrors.length, 0), page: runs.reduce((s, r) => s + r.pageErrors.length, 0), dbWrites: runs.reduce((s, r) => s + r.dbWrites.length, 0) },
      };
      report.configs.push(cfg);
      const file = path.join(OUT_DIR, `${boss}.${scenario}.json`);
      fs.writeFileSync(file, `${JSON.stringify({ ...cfg, env: report.env, distDir: DIR, notes: report.notes, detail: runs }, null, 2)}\n`);
      process.stderr.write(`[${LABEL}] ${boss}/${scenario} MEDIAN click=${cfg.medians.clickToReadyMs} pw=${cfg.medians.pwClickToReadyMs} sel=${cfg.medians.selectToReadyMs} chunks=${JSON.stringify(cfg.bossChunksSinceCard)} dup=${cfg.duplicateAssetRequests} mp3=${cfg.mp3BeforeChallengeClick}\n`);
    }
  }
} finally {
  await browser.close();
  server.close();
}
report.finishedAt = new Date().toISOString();
fs.writeFileSync(path.join(OUT_DIR, `summary-${BOSSES.join('_')}-${SCENARIOS.length}sc.json`), `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify(report.configs.map((c) => ({ boss: c.boss, scenario: c.scenario, ...c.medians })), null, 1));
