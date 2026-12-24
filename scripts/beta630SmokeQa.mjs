/**
 * Beta 6.3.0 CMD-20261224-010 통합 빌드 라이브 모사 스모크 (로컬 dist, 가상 rAF 60Hz, 오디오 활성).
 *
 * 실행:
 *   npx vite build
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/beta630SmokeQa.mjs
 *
 * 검증:
 *  A. 콜드 로딩/사전 로딩 — 타이틀 즉시, 초기 보스 청크 0·mp3 0 → 유휴 후 선택 보스(크로노) 청크 1만
 *  B. 미러 불가능-1 전투 — C1 하단 도달(f223·f320), mirror.mp3 200/950,482B/디코드 59.35s/BGM 재생 1회
 *     → 타이틀 복귀 → 미러 재입장 BGM 재생 1회 추가
 *  C. 연습 되받은 검격 강화형 — G1 복수 띠 동시 활성(f78, 340px)
 *  D. 연습 4단계 강화형(hard-4) — V1 폭발탄 하단 도달(f265·f360)
 *  공통: 콘솔 오류 0 · 페이지 오류 0 · 실패 요청 0 · DB 쓰기 0
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir, stat } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4580);
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'beta-630-cmd010', 'qa');
const ROOT = join(process.cwd(), 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
const EXPECT_MIRROR_BYTES = 950482;
const EXPECT_MIRROR_DURATION = 59.35;

function startServer() {
  const server = createServer((req, res) => {
    const url = (req.url ?? '/').split('?')[0];
    const u = url.startsWith('/BBS/') ? url.slice('/BBS'.length) : url;
    const rel = normalize(decodeURIComponent(u === '/' || u === '' ? '/index.html' : u)).replace(/^\/+/, '');
    const file = join(ROOT, rel);
    stat(file).then(async (st) => {
      if (!st.isFile()) throw new Error('nf');
      const d = await readFile(file);
      res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream', 'content-length': String(d.length), 'cache-control': 'no-store' });
      res.end(d);
    }).catch(async () => {
      if (extname(file)) { res.writeHead(404); res.end('nf'); return; }
      try {
        const d = await readFile(join(ROOT, 'index.html'));
        res.writeHead(200, { 'content-type': MIME['.html'], 'content-length': String(d.length) });
        res.end(d);
      } catch { res.writeHead(404); res.end('nf'); }
    });
  });
  return new Promise((r) => server.listen(PORT, '127.0.0.1', () => r(server)));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const INIT_SCRIPT = () => {
  // 오디오는 살려 두고, BGM 재생 시작(버퍼 길이)을 계측한다.
  window.__qaAudioStarts = [];
  try {
    const orig = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      try {
        window.__qaAudioStarts.push({
          at: Math.round(performance.now()),
          duration: this.buffer ? Math.round(this.buffer.duration * 100) / 100 : null,
          channels: this.buffer ? this.buffer.numberOfChannels : null,
          sampleRate: this.buffer ? this.buffer.sampleRate : null,
        });
      } catch { /* noop */ }
      return orig.apply(this, args);
    };
  } catch { /* noop */ }
  let __a = 0x9e3779b9 >>> 0;
  Math.random = () => { __a = (__a + 0x6d2b79f5) >>> 0; let t = __a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const vt = { hz: 60, vt: 1000, nextId: 1, q: new Map(), errors: [] };
  window.__vt = vt;
  window.requestAnimationFrame = (cb) => { const id = vt.nextId++; vt.q.set(id, cb); return id; };
  window.cancelAnimationFrame = (id) => vt.q.delete(id);
  vt.pump = (n) => { for (let i = 0; i < n; i += 1) { vt.vt += 1000 / vt.hz; const cbs = [...vt.q.values()]; vt.q.clear(); for (const cb of cbs) { try { cb(vt.vt); } catch (e) { vt.errors.push(String(e)); } } } };
};

const report = {
  startedAt: new Date().toISOString(),
  mode: 'local dist beta-630-release-prep-cmd010 · virtual rAF 60Hz · audio enabled · read-only',
  origin: `http://127.0.0.1:${PORT}`,
  shots: [],
  scenarios: {},
  consoleErrors: [],
  pageErrors: [],
  failedRequests: [],
  dbRequests: [],
  dbWrites: [],
  audioRequests: [],
  allRequests: [],
};
const server = await startServer();
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
await mkdir(OUT, { recursive: true });

async function newPage() {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => report.pageErrors.push(String(e).slice(0, 300)));
  page.on('requestfailed', (req) => report.failedRequests.push(`${req.method()} ${req.url()} · ${req.failure()?.errorText ?? ''}`));
  page.on('request', (req) => {
    const url = req.url(); const method = req.method();
    report.allRequests.push(`${method} ${url.replace(`http://127.0.0.1:${PORT}`, '')}`);
    if (url.includes('/rest/v1/')) {
      report.dbRequests.push(`${method} ${url.split('/rest/v1/')[1]?.slice(0, 80)}`);
      if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) report.dbWrites.push(`${method} ${url}`);
    }
  });
  page.on('response', (res) => {
    const url = res.url();
    if (/\.mp3(\?|$)/.test(url)) {
      const headers = res.headers();
      report.audioRequests.push({
        at: new Date().toISOString(), url: url.replace(`http://127.0.0.1:${PORT}`, ''), status: res.status(),
        contentLength: headers['content-length'] ? Number(headers['content-length']) : null, contentType: headers['content-type'] ?? null,
      });
    }
    if (res.status() >= 400 && !url.endsWith('favicon.svg')) report.failedRequests.push(`${res.request().method()} ${url} → ${res.status()}`);
  });
  await page.addInitScript(INIT_SCRIPT);
  return { context, page };
}

async function shot(page, name) {
  const file = join(OUT, `${name}.png`);
  await page.screenshot({ path: file, fullPage: false });
  const canvasFile = join(OUT, `${name}-canvas.png`);
  const canvas = page.locator('canvas').first();
  if (await canvas.count()) await canvas.screenshot({ path: canvasFile }).catch(() => {});
  report.shots.push({ name, file, canvasFile });
}

async function pumpToMirrorClock(page, target) {
  return page.evaluate(async (target) => {
    const vt = window.__vt; const read = () => window.__mirrorBattle.read();
    let guard = 0;
    while (read().clock < target && guard < 4000) { vt.pump(1); guard += 1; await new Promise((r) => setTimeout(r, 0)); }
    return read();
  }, target);
}

async function openMirrorBattle(page, difficultyLabel) {
  await page.getByRole('button', { name: /보스 변경/ }).click();
  const card = page.locator('button', { hasText: '미러' }).first();
  await card.scrollIntoViewIfNeeded();
  await card.click();
  await sleep(150);
  await page.locator('button', { hasText: difficultyLabel }).filter({ has: page.locator('span') }).first().click();
  await sleep(100);
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 12000 });
  await page.getByRole('button', { name: '전투 시작' }).click();
  await sleep(100);
}
async function openMirrorPractice(page, patternLabel, tierLabel, stageLabel = null) {
  await page.getByRole('button', { name: /패턴 연습/ }).click();
  await page.locator('button', { hasText: '미러' }).first().click();
  await sleep(200);
  if (stageLabel) {
    await page.getByRole('button', { name: stageLabel, exact: true }).first().click();
    await sleep(100);
  } else {
    await page.locator('button', { hasText: patternLabel }).first().click();
    await sleep(100);
  }
  await page.getByRole('button', { name: new RegExp(tierLabel) }).first().click();
  await sleep(150);
  const startBtn = page.getByRole('button', { name: '연습 시작' });
  if (await startBtn.count()) await startBtn.first().click();
  await sleep(100);
  await page.getByText(/연습 ·/).first().waitFor({ timeout: 12000 });
}
async function leaveWithoutRecord(page) {
  await page.getByRole('button', { name: '타이틀로' }).first().click();
  const armed = page.getByRole('button', { name: '기록 없이 나가기' });
  if (await armed.count()) await armed.first().click();
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await sleep(300);
}
const mirrorStartCount = async (page) => page.evaluate((dur) => (window.__qaAudioStarts ?? []).filter((s) => s.duration != null && Math.abs(s.duration - dur) < 0.2).length, EXPECT_MIRROR_DURATION);

try {
  // ── A. 콜드 로딩 / 유휴 사전 로딩 ─────────────────────────────────────────
  {
    const { context, page } = await newPage();
    const run = { label: 'cold-load-and-preload' };
    const t0 = Date.now();
    const resp = await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'domcontentloaded' });
    run.httpStatus = resp?.status() ?? null;
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
    run.titleVisibleMs = Date.now() - t0;
    await sleep(120);
    run.cold = await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name.replace(location.origin, '')).filter((n) => /\.(js|mp3)(\?|$)/.test(n)));
    run.coldBossChunks = (run.cold ?? []).filter((n) => /(BossBattle|GearKnightBattle|VoidBattle|MirrorBattle)-/.test(n));
    run.coldMp3 = (run.cold ?? []).filter((n) => /\\.mp3/.test(n));
    await sleep(2600);
    run.afterIdle = await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name.replace(location.origin, '')).filter((n) => /\.(js|mp3)(\?|$)/.test(n)));
    run.afterIdleBossChunks = (run.afterIdle ?? []).filter((n) => /(BossBattle|GearKnightBattle|VoidBattle|MirrorBattle)-/.test(n));
    run.afterIdleMp3 = (run.afterIdle ?? []).filter((n) => /\\.mp3/.test(n));
    run.audioStartsSoFar = await page.evaluate(() => window.__qaAudioStarts ?? []);
    run.audioRequestsSoFar = report.audioRequests.map((a) => a.url);
    await shot(page, '00-title-cold');
    report.scenarios.coldLoad = run;
    await context.close();
  }

  // ── B. 미러 불가능-1 전투 + BGM + 재입장 ─────────────────────────────────
  {
    const { context, page } = await newPage();
    const run = { label: 'mirror-impossible1-bgm-reentry' };
    await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'domcontentloaded' });
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
    await sleep(300);
    await openMirrorBattle(page, '불가능');
    const entered = await page.locator('h1', { hasText: '거울의 수호자 미러' }).first().waitFor({ timeout: 15000 }).then(() => true).catch(() => false);
    run.mirrorEntered = entered;
    // mirror.mp3 요청/디코드/BGM 시작 대기 (가상 rAF와 별개로 실제 시간 대기)
    const deadline = Date.now() + 10000;
    while (Date.now() < deadline && !(report.audioRequests.some((a) => a.url.includes('mirror.mp3')) && (await mirrorStartCount(page)) >= 1)) {
      await sleep(100);
    }
    const mp3Req = report.audioRequests.find((a) => a.url.includes('mirror.mp3')) ?? null;
    run.mirrorMp3Response = mp3Req;
    run.mirrorMp3Fetch = await page.evaluate(async () => {
      const r = await fetch('/BBS/audio/mirror.mp3', { cache: 'no-store' });
      const buf = await r.arrayBuffer();
      let duration = null; let channels = null; let sampleRate = null;
      try {
        const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        if (OAC) {
          const ctx = new OAC(2, 44100, 44100);
          const dec = await ctx.decodeAudioData(buf.slice(0));
          duration = dec.duration; channels = dec.numberOfChannels; sampleRate = dec.sampleRate;
        }
      } catch (e) { duration = null; }
      return { url: r.url.replace(location.origin, ''), status: r.status, contentLengthHeader: r.headers.get('content-length'), bytes: buf.byteLength, duration, channels, sampleRate };
    });
    run.firstEntryMirrorStarts = await mirrorStartCount(page);
    run.audioStartsFirst = await page.evaluate(() => window.__qaAudioStarts ?? []);
    const r223 = await pumpToMirrorClock(page, 223);
    await sleep(40);
    await shot(page, '01-impossible1-c1-bottom-f223');
    const r320 = await pumpToMirrorClock(page, 320);
    await sleep(40);
    await shot(page, '02-impossible1-c1-residual-f320');
    run.f223 = r223; run.f320 = r320;

    // 타이틀 복귀 → 미러 재입장
    await leaveWithoutRecord(page);
    await sleep(500);
    const startsBeforeReentry = await mirrorStartCount(page);
    await openMirrorBattle(page, '불가능');
    await page.locator('h1', { hasText: '거울의 수호자 미러' }).first().waitFor({ timeout: 15000 });
    const deadline2 = Date.now() + 10000;
    while (Date.now() < deadline2 && (await mirrorStartCount(page)) <= startsBeforeReentry) {
      await sleep(100);
    }
    run.startsBeforeReentry = startsBeforeReentry;
    run.afterReentryMirrorStarts = await mirrorStartCount(page);
    run.reentryBgmPlayedAgain = run.afterReentryMirrorStarts > startsBeforeReentry;
    const reRead = await pumpToMirrorClock(page, 10);
    run.reentryClock = reRead.clock;
    await shot(page, '03-mirror-reentry');
    await leaveWithoutRecord(page);
    run.audioRequestsMirror = report.audioRequests.filter((a) => a.url.includes('mirror.mp3'));
    report.scenarios.mirrorImpossible1 = run;
    await context.close();
  }

  // ── C. G1 복수 띠 동시 활성(연습 되받은 검격 강화형) ─────────────────────
  {
    const { context, page } = await newPage();
    await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'domcontentloaded' });
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
    await sleep(300);
    await openMirrorPractice(page, '되받은 검격', '강화형');
    const r30 = await pumpToMirrorClock(page, 30);
    await sleep(40);
    await shot(page, '04-g1-hard-warn-f30');
    const r78 = await pumpToMirrorClock(page, 78);
    await sleep(40);
    await shot(page, '05-g1-hard-multi-active-f78');
    report.scenarios.g1Hard = { f30: r30, f78: r78 };
    await context.close();
  }

  // ── D. V1 하단 도달(연습 4단계 강화형 = hard-4) ──────────────────────────
  {
    const { context, page } = await newPage();
    await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'domcontentloaded' });
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
    await sleep(300);
    await openMirrorPractice(page, null, '강화형', '4단계');
    const r265 = await pumpToMirrorClock(page, 265);
    await sleep(40);
    await shot(page, '06-hard4-v1-bottom-f265');
    const r360 = await pumpToMirrorClock(page, 360);
    await sleep(40);
    await shot(page, '07-hard4-v1-late-f360');
    report.scenarios.hard4V1 = { f265: r265, f360: r360 };
    await context.close();
  }
} catch (error) {
  report.error = String(error?.stack ?? error);
} finally {
  writeFileSync(join(OUT, 'qa-capture.json'), JSON.stringify(report, null, 2));
  await browser.close();
  server.close();
}
const cold = report.scenarios.coldLoad ?? {};
const mir = report.scenarios.mirrorImpossible1 ?? {};
console.log(JSON.stringify({
  ok: !report.error, error: report.error ?? null,
  shots: report.shots.map((s) => s.name),
  cold: { titleVisibleMs: cold.titleVisibleMs, coldBossChunks: cold.coldBossChunks, coldMp3: cold.coldMp3, afterIdleBossChunks: cold.afterIdleBossChunks, afterIdleMp3: cold.afterIdleMp3 },
  mirror: { entered: mir.mirrorEntered, mp3Response: mir.mirrorMp3Response, mp3Fetch: mir.mirrorMp3Fetch, firstStarts: mir.firstEntryMirrorStarts, firstBgmAgain: mir.reentryBgmPlayedAgain, startsBefore: mir.startsBeforeReentry, after: mir.afterReentryMirrorStarts, f223: mir.f223?.clock, f320: mir.f320?.clock, hp223: mir.f223?.hp, hp320: mir.f320?.hp },
  consoleErrors: report.consoleErrors.slice(0, 5), pageErrors: report.pageErrors.slice(0, 5), failedRequests: report.failedRequests.slice(0, 5),
  dbRequests: report.dbRequests.slice(0, 5), dbWrites: report.dbWrites, audioRequests: report.audioRequests.map((a) => `${a.url} ${a.status} ${a.contentLength}`),
}, null, 2));
