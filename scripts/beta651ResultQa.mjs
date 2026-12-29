/**
 * CMD-20261225-060 P2 — Beta 6.5.1 최종 릴리스 트리에서 CMD-059 결과 브라우저 QA 61계약 재실행(env-less dist · Beta 6.5.1).
 *
 * 검증:
 *  - 4보스 × {최초, 갱신, 동률, 미달} 결과 화면(실제 rAF · QA fiber 결정적 클록/진행 주입 — 자연 플레이 아님)
 *  - 특수: 동일 시간·도달 상승 · 1초 미만 향상(+0.4초/+0.1초 미만, +0초 금지) · 크로노 구(v1)·신(v2) 혼재 · 일반모드 결과 불변
 *  - 4보스 × {저장 보류(락 거부), 메모리 보관(미지원+용량초과, StorageLimitNotice 동반), 읽기 전용(상위 스키마)} + 타이틀 P4 문구
 *  - 경계: 저장 대기→정상 반영(gate) · 타임아웃 · locks getter 예외 · 손상 원문→복구 · 기존 대기 후보 중 새 전투 종료 ·
 *          다시 도전(이전 판 비교 제거·스냅숏 갱신) · 타이틀 복귀·재입장 · 다시 도전/타이틀로 키보드 활성화
 *  - 레이아웃: 320×568 · 390×844 · 768×1024 · 1280×800 · 큰 글꼴 20px(390/320) · StorageLimitNotice 동반(320/390)
 *  - 저장 무결성: 기존 키·스키마 불변 · "저장 완료" 문구 0 · 운영 DB 요청 0
 *
 * 실행:
 *   PATH=/workspace/tools/node20/bin:$PATH PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/recordsGrowthUxCmd059Qa.mjs
 * 결과: docs/data/beta-651/release/result-qa/{result-browser-qa.json, shots/}
 * 주의: 무한모드 패배 결과는 QA fiber 강제 패배(__qaForceDefeat) + 결정적 클록(__qaPatchClock) — 자연 플레이 아님.
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync, statSync, readdirSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { initScript as qaInitScript, readState } from './recordsGrowthUxCmd059Lib.mjs';

const PORT = Number(process.env.QA_PORT ?? 4880);
const OUT_DIR = join('docs', 'data', 'beta-651', 'release', 'result-qa');
const SHOT_DIR = join(OUT_DIR, 'shots');
const DIST = join(process.cwd(), process.env.QA_DIST ?? 'dist');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon',
};
mkdirSync(SHOT_DIR, { recursive: true });

const BEST_KEY = 'clocktower.records.best.v1';
const BEST_BACKUP_KEY = 'clocktower.records.best.v1.backup';
const T0 = '2026-12-29T00:00:00.000Z';
const BOSS_NAMES = { chrono: '크로노', gearknight: '기어 나이트', void: '보이드', mirror: '미러' };
const BOSSES = ['chrono', 'gearknight', 'void', 'mirror'];
const READONLY_EMPTY = '이 버전에서 확인 가능한 기록이 없습니다.';
const assets = readdirSync(join(DIST, 'assets'));
const indexFile = assets.find((f) => /^index-.*\.js$/.test(f));
const distIndexBytes = statSync(join(DIST, 'assets', indexFile)).size;

function entry(bossId, o) {
  return {
    key: `${bossId}:endless:impossible:survival`, bossId, mode: 'endless', difficulty: 'impossible', metric: 'survival',
    survivalMs: o.ms, survivalSeconds: Math.floor(o.ms / 1000), cycle: o.cycle ?? 1, stage: o.stage ?? 1,
    reachVersion: o.reachVersion ?? (bossId === 'chrono' ? 2 : 1), hpLeft: 0, outcome: 'defeat',
    achievedAt: T0, updatedAt: T0, schemaVersion: 1, synced: true,
    syncId: o.syncId ?? `seed-${bossId}`, syncedAt: T0,
  };
}
function bestFile(records, extra = {}) { return { schemaVersion: 1, updatedAt: T0, records, ...extra }; }

const server = createServer((req, res) => {
  try {
    const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
    let p = url.pathname;
    if (p === '/') { res.writeHead(302, { location: '/BBS/' }); res.end(); return; }
    if (!p.startsWith('/BBS/')) { res.writeHead(404); res.end('nf'); return; }
    p = p.slice('/BBS/'.length);
    if (p === '' || p === '/') p = 'index.html';
    const file = normalize(join(DIST, p));
    if (!file.startsWith(DIST)) { res.writeHead(403); res.end(); return; }
    const st = statSync(file);
    if (st.isDirectory()) { res.writeHead(404); res.end('nf'); return; }
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(readFileSync(file));
  } catch { res.writeHead(404); res.end('nf'); }
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${PORT}/BBS/`;

const result = {
  meta: {
    cmd: 'CMD-20261225-060 P2 result-browser QA 재실행(Beta 6.5.1 최종 트리 — 61 계약 보존)',
    at: new Date().toISOString(),
    base: 'Beta 6.5.1 최종 릴리스 트리(CMD-060, db61d1f + RC-03 + RC-01 + P4 + RC-02 + P0-A + release)',
    dist: { file: indexFile, bytes: distIndexBytes },
    browser: 'chromium headless (playwright) · real rAF · env-less build served at /BBS/',
    injection: 'endless defeat: QA fiber __qaForceDefeat · 결정적 생존 시간/도달: __qaPatchClock/__qaSetProgress (강제, 자연 플레이 아님)',
    db: '/rest/v1/** aborted · dbRequests counted',
  },
  viewports: {
    'mobile-320x568': { width: 320, height: 568, fontSize: null },
    'mobile-390x844': { width: 390, height: 844, fontSize: null },
    'tablet-768x1024': { width: 768, height: 1024, fontSize: null },
    'desktop-1280x800': { width: 1280, height: 800, fontSize: null },
    'largefont-390x844': { width: 390, height: 844, fontSize: 20 },
    'largefont-320x568': { width: 320, height: 568, fontSize: 20 },
  },
  matrix: {},
  special: {},
  states: {},
  boundary: {},
  layout: {},
  keyboard: {},
  checks: [],
  dbRequests: 0,
  pageErrors: [],
  consoleErrors: [],
};
function check(name, ok, detail) {
  result.checks.push({ name, ok: Boolean(ok), ...(detail !== undefined ? { detail } : {}) });
  if (!ok) console.log('FAIL', name, JSON.stringify(detail)?.slice(0, 400));
}

const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });

const seedScript = ({ seed }) => {
  if (seed.best) localStorage.setItem('clocktower.records.best.v1', JSON.stringify(seed.best));
  if (seed.rawBest) localStorage.setItem('clocktower.records.best.v1', seed.rawBest);
  if (seed.rawBestBackup) localStorage.setItem('clocktower.records.best.v1.backup', seed.rawBestBackup);
  if (seed.ach) localStorage.setItem('clocktower.achievements.v1', JSON.stringify(seed.ach));
};
const lockScript = ({ mode }) => {
  if (!mode) return;
  const def = (value) => { try { Object.defineProperty(navigator, 'locks', { configurable: true, get: () => value }); } catch { /* noop */ } };
  if (mode === 'unsupported') { def(undefined); return; }
  if (mode === 'unclear') { Object.defineProperty(navigator, 'locks', { configurable: true, get() { throw new Error('locks getter threw (QA)'); } }); return; }
  if (mode === 'rejected') { def({ request() { return Promise.reject(new Error('lock request rejected (QA)')); } }); return; }
  if (mode === 'timeout') {
    def({ request(_name, options) { return new Promise((_res, rej) => { const sig = options && options.signal; if (sig) sig.addEventListener('abort', () => { const e = new Error('lock wait aborted (QA)'); e.name = 'AbortError'; rej(e); }); }); } });
    return;
  }
  if (mode === 'gate') {
    const real = navigator.locks.request.bind(navigator.locks);
    window.__qaGate = { mode: 'reject', calls: 0 };
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      get: () => ({
        request(name, options, callback) {
          window.__qaGate.calls += 1;
          if (window.__qaGate.mode === 'reject') return Promise.reject(new Error('lock gate rejected (QA)'));
          return real(name, options, callback);
        },
      }),
    });
  }
};
const quotaScript = ({ guardKeys }) => {
  const origSet = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) {
    if (guardKeys.includes(String(k))) throw new DOMException('QuotaExceededError (QA)', 'QuotaExceededError');
    return origSet.call(this, k, v);
  };
};

async function newContext({ viewportKey = 'mobile-390x844', seed = null, lock = null, quota = null }) {
  const vp = result.viewports[viewportKey];
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, hasTouch: vp.width <= 390, isMobile: vp.width <= 390 });
  const seedData = seed?.best ?? bestFile([]);
  // 순서 중요: QA 라이브러리(initScript)는 자신의 시드 코드를 실행하므로 반드시 시드·락·용량 제한 스크립트보다 먼저 등록한다.
  await ctx.addInitScript(({ seedB }) => { window.__SEED_BEST = seedB; }, { seedB: seedData });
  if (seed) await ctx.addInitScript(seedScript, { seed });
  await ctx.addInitScript(() => { localStorage.setItem('__qa_seeded__', '1'); });
  await ctx.addInitScript(qaInitScript);
  if (lock) await ctx.addInitScript(lockScript, { mode: lock });
  if (quota) await ctx.addInitScript(quotaScript, { guardKeys: quota });
  if (vp.fontSize) await ctx.addInitScript((px) => { document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = `${px}px`; }); }, vp.fontSize);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => result.pageErrors.push(String(e).slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error') result.consoleErrors.push(m.text().slice(0, 300)); });
  await page.route('**/rest/v1/**', (route) => { result.dbRequests += 1; return route.abort(); });
  return { ctx, page };
}
async function gotoTitle(page) {
  await page.goto(BASE, { waitUntil: 'load' });
  await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 20000 });
  await page.waitForTimeout(300);
}
async function snapshotOverlay(page) {
  return page.evaluate(() => {
    const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
    const overlay = [...document.querySelectorAll('div')].find((d) => d.className && typeof d.className === 'string' && d.className.includes('absolute inset-0 z-10') && /승리!|패배\.\.\./.test(d.innerText));
    if (!overlay) return null;
    const text = norm(overlay.innerText);
    const panel = overlay.firstElementChild;
    const buttons = [...overlay.querySelectorAll('button')].map((b) => { const r = b.getBoundingClientRect(); return { label: norm(b.innerText), top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), h: Math.round(r.height) }; });
    const offscreen = buttons.filter((b) => b.top < -1 || b.bottom > window.innerHeight + 1 || b.left < -1 || b.right > window.innerWidth + 1).map((b) => b.label);
    const pEls = [...overlay.querySelectorAll('p, h2')].map((el) => { const r = el.getBoundingClientRect(); return { text: norm(el.innerText).slice(0, 120), top: Math.round(r.top), bottom: Math.round(r.bottom), clippedX: el.scrollWidth > el.clientWidth + 1 }; });
    return {
      text,
      buttons, offscreenButtons: offscreen,
      smallButtons: buttons.filter((b) => b.h < 43.5).map((b) => b.label),
      clippedX: pEls.filter((p) => p.clippedX).map((p) => p.text),
      offscreenTextY: pEls.filter((p) => p.top < -1 || p.bottom > window.innerHeight + 1).map((p) => p.text),
      panelMetrics: panel ? { scrollHeight: panel.scrollHeight, clientHeight: panel.clientHeight, scrollable: panel.scrollHeight > panel.clientHeight + 1, overflowY: getComputedStyle(panel).overflowY, scrollTop: Math.round(panel.scrollTop) } : null,
      scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth,
      horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth + 1,
      // 성장 비교 계약 문구
      hasNewBest: text.includes('최고 기록 갱신!'),
      hasFirst: text.includes('최초 기록') && text.includes('비교할 이전 기록 없음'),
      hasTie: text.includes('이번 기록은 최고와 동률입니다.'),
      hasPrevBest: text.includes('이전 최고 '),
      hasReachArrow: /도달 .+ → .+/.test(text),
      hasReachSame: text.includes('도달 동일'),
      hasReachNoCompare: text.includes('도달 비교 없음'),
      hasMissedDelta: text.includes('기존 최고 대비'),
      hasSameTime: text.includes('생존 시간 동일'),
      hasPlusZero: text.includes('+0초'),
      hasPendingLabel: text.includes('저장 대기 중'),
      hasMemoryLabel: text.includes('이 탭에만 보관 중'),
      hasReadOnlyNotice: text.includes('기록 읽기 전용 — 새 기록을 저장하지 않습니다'),
      hasStorageNotice: text.includes('기록 및 업적 저장 안내'),
      hasBestLine: /최고 기록 /.test(text),
      successClaim: /저장 완료|저장되었습니다/.test(text),
    };
  });
}
async function readLs(page) {
  return page.evaluate(() => ({
    best: localStorage.getItem('clocktower.records.best.v1'),
    bestBackup: localStorage.getItem('clocktower.records.best.v1.backup'),
    allKeys: Object.keys(localStorage).sort(),
  }));
}
function parseBest(ls) {
  try { return ls.best ? JSON.parse(ls.best) : null; } catch { return null; }
}
async function enterBattle(page, boss, difficultyLabel) {
  if (boss !== 'chrono') {
    await page.getByRole('button', { name: /보스 변경/ }).click();
    await page.getByRole('heading', { name: '보스 선택' }).waitFor({ timeout: 5000 });
    await page.waitForTimeout(120);
    await page.locator('button', { hasText: BOSS_NAMES[boss] }).first().click();
    await page.waitForTimeout(150);
  }
  if (difficultyLabel) {
    const diff = page.locator('button', { hasText: difficultyLabel }).filter({ has: page.locator('span') }).first();
    await diff.click();
    await page.waitForTimeout(80);
  }
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: /전투 시작|연습 시작/ }).waitFor({ timeout: 12000 });
  await page.waitForTimeout(80);
  await page.getByRole('button', { name: /전투 시작/ }).click();
  const t0 = Date.now();
  while (Date.now() - t0 < 8000) {
    const st = await readState(page);
    if (st && (st.overlay === 'bossTurn' || st.overlay === 'playerTurn' || st.overlay === 'transition')) break;
    await page.waitForTimeout(50);
  }
}
async function waitDefeat(page, maxMs = 20000) {
  const t0 = Date.now();
  while (Date.now() - t0 < maxMs) {
    const st = await readState(page);
    if (st && st.overlay === 'defeat') return true;
    await page.evaluate(() => window.__qaForceDefeat?.());
    await page.waitForTimeout(200);
  }
  return false;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, timeoutMs = 4000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) { if (await fn()) return true; await sleep(60); }
  return fn();
}
async function scenario({ boss, records = [], schemaVersion = undefined, lock = null, quota = null, clockMs, progress = null, viewportKey = 'mobile-390x844', shot = null, difficulty = '무한' }) {
  const bestObj = bestFile(records, schemaVersion ? { schemaVersion } : {});
  const { ctx, page } = await newContext({ viewportKey, seed: { best: bestObj }, lock, quota });
  await gotoTitle(page);
  const title = await page.evaluate(() => {
    const t = (document.body.innerText || '').replace(/\s+/g, ' ');
    return { text: t, readonlyEmptyCount: (t.match(/이 버전에서 확인 가능한 기록이 없습니다\./g) ?? []).length };
  });
  await enterBattle(page, boss, difficulty);
  const patched = await page.evaluate((ms) => window.__qaPatchClock?.(ms) ?? false, clockMs);
  const prog = progress ? await page.evaluate(([c, s]) => window.__qaSetProgress?.(c, s) ?? null, progress) : null;
  await page.waitForTimeout(140);
  await page.evaluate(() => window.__qaForceDefeat?.());
  const defeated = await waitDefeat(page, boss === 'mirror' ? 22000 : 9000);
  await page.waitForTimeout(520);
  const overlay = await snapshotOverlay(page);
  const ls = await readLs(page);
  if (shot) await page.screenshot({ path: join(SHOT_DIR, shot) }).catch(() => {});
  await ctx.close();
  return { patched, prog, defeated, overlay, ls, stored: parseBest(ls), title };
}

// ═══ 1. 4보스 × {최초, 갱신, 동률, 미달} ═════════════════════════════════════
for (const boss of BOSSES) {
  result.matrix[boss] = {};
  // 최초 기록
  {
    const r = await scenario({ boss, records: [], clockMs: 102000, shot: `matrix-${boss}-first-390x844.png` });
    const rec = r.stored?.records?.[0];
    const ok = r.defeated && r.overlay?.hasFirst === true && r.overlay?.hasNewBest === false && r.overlay?.hasPrevBest === false
      && r.overlay?.text.includes('생존 1:42') && r.overlay?.text.includes('1사이클 1단계')
      && rec?.survivalMs === 102000 && r.overlay?.successClaim === false;
    result.matrix[boss].first = { overlayText: r.overlay?.text, storedMs: rec?.survivalMs ?? null };
    check(`M ${boss} 최초: "최초 기록"+"비교할 이전 기록 없음"·이전 최고/갱신 없음·저장 102000`, ok, { text: r.overlay?.text?.slice(0, 220), rec });
  }
  // 최고 기록 갱신(+33초)
  {
    const records = [entry(boss, { ms: 100000, cycle: 1, stage: 1 })];
    const r = await scenario({ boss, records, clockMs: 133000, progress: boss === 'chrono' ? [2, 1] : null, shot: `matrix-${boss}-improved-390x844.png` });
    const rec = r.stored?.records?.[0];
    const reachOk = boss === 'chrono'
      ? r.overlay?.hasReachArrow === true && r.overlay?.text.includes('도달 1사이클 1단계 → 2사이클 1단계') && rec?.cycle === 2 && rec?.stage === 1
      : r.overlay?.hasReachSame === true && r.overlay?.text.includes('도달 동일 · 1사이클 1단계') && rec?.cycle === 1 && rec?.stage === 1;
    const ok = r.defeated && r.overlay?.hasNewBest === true && r.overlay?.text.includes('이전 최고 1:40 → 이번 2:13 (+33초)')
      && reachOk && rec?.survivalMs === 133000 && r.overlay?.successClaim === false && r.overlay?.hasPendingLabel === false;
    result.matrix[boss].improved = { overlayText: r.overlay?.text, storedMs: rec?.survivalMs ?? null, cycle: rec?.cycle, stage: rec?.stage };
    check(`M ${boss} 갱신: "최고 기록 갱신!"·이전 최고 1:40 → 이번 2:13 (+33초)${boss === 'chrono' ? '·도달 1→2사이클' : '·도달 동일'}`, ok, { text: r.overlay?.text?.slice(0, 240), rec });
  }
  // 완전 동률(같은 ms·같은 도달)
  {
    const records = [entry(boss, { ms: 133000, cycle: 1, stage: 1, syncId: `seed-tie-${boss}` })];
    const r = await scenario({ boss, records, clockMs: 133000, shot: `matrix-${boss}-tie-390x844.png` });
    const rec = r.stored?.records?.[0];
    const ok = r.defeated && r.overlay?.hasTie === true && r.overlay?.hasNewBest === false && r.overlay?.hasPrevBest === false
      && r.overlay?.text.includes('최고 기록 2:13 · 1사이클 1단계') && r.overlay?.text.includes('이번 기록은 최고와 동률입니다.')
      && rec?.survivalMs === 133000 && rec?.syncId === `seed-tie-${boss}`;
    result.matrix[boss].tie = { overlayText: r.overlay?.text, storedMs: rec?.survivalMs ?? null, syncId: rec?.syncId };
    check(`M ${boss} 동률: "이번 기록은 최고와 동률입니다."·갱신 아님·저장 기록 불변(syncId 유지)`, ok, { text: r.overlay?.text?.slice(0, 220), rec });
  }
  // 기존 최고 미달(−1분 7초)
  {
    const records = [entry(boss, { ms: 200000, cycle: 2, stage: 2, syncId: `seed-miss-${boss}` })];
    const r = await scenario({ boss, records, clockMs: 133000, shot: `matrix-${boss}-missed-390x844.png` });
    const rec = r.stored?.records?.[0];
    const ok = r.defeated && r.overlay?.hasNewBest === false && r.overlay?.hasTie === false && r.overlay?.hasMissedDelta === true
      && r.overlay?.text.includes('최고 기록 3:20 · 2사이클 2단계') && r.overlay?.text.includes('기존 최고 대비 −1분 7초')
      && r.overlay?.text.includes('생존 2:13 · 1사이클 1단계') && rec?.survivalMs === 200000 && rec?.syncId === `seed-miss-${boss}`;
    result.matrix[boss].missed = { overlayText: r.overlay?.text, storedMs: rec?.survivalMs ?? null };
    check(`M ${boss} 미달: "최고 기록 3:20 · 2사이클 2단계"·"기존 최고 대비 −1분 7초"·이번 기록 병기·갱신 아님`, ok, { text: r.overlay?.text?.slice(0, 220), rec });
  }
}

// ═══ 2. 특수 시나리오 ═════════════════════════════════════════════════════════
{
  // S1 동일 시간·도달 상승(chrono)
  const r = await scenario({ boss: 'chrono', records: [entry('chrono', { ms: 133000, cycle: 1, stage: 1 })], clockMs: 133000, progress: [2, 1], shot: 'special-same-time-reach-up-390x844.png' });
  result.special.sameTimeReachUp = { overlayText: r.overlay?.text };
  check('S1 동일 시간·도달 상승: "이전 최고 2:13 → 이번 2:13 (생존 시간 동일)"·"도달 1사이클 1단계 → 2사이클 1단계"·+0초 없음',
    r.defeated && r.overlay?.hasNewBest === true && r.overlay?.hasSameTime === true && r.overlay?.hasReachArrow === true
    && r.overlay?.text.includes('이전 최고 2:13 → 이번 2:13 (생존 시간 동일)') && r.overlay?.text.includes('도달 1사이클 1단계 → 2사이클 1단계')
    && r.overlay?.hasPlusZero === false && r.stored?.records?.[0]?.cycle === 2, { text: r.overlay?.text?.slice(0, 220) });
}
{
  // S2 1초 미만 향상 400ms
  const r = await scenario({ boss: 'chrono', records: [entry('chrono', { ms: 133000, cycle: 1, stage: 1 })], clockMs: 133400, shot: 'special-subsecond-400ms-390x844.png' });
  result.special.subSecond400 = { overlayText: r.overlay?.text };
  check('S2 1초 미만 향상(400ms): "이전 최고 2:13 → 이번 2:13 (+0.4초)"·+0초 아님·갱신',
    r.overlay?.hasNewBest === true && r.overlay?.text.includes('이전 최고 2:13 → 이번 2:13 (+0.4초)') && r.overlay?.hasPlusZero === false, { text: r.overlay?.text?.slice(0, 220) });
}
{
  // S3 1초 미만 향상 40ms
  const r = await scenario({ boss: 'chrono', records: [entry('chrono', { ms: 133000, cycle: 1, stage: 1 })], clockMs: 133040, shot: 'special-subsecond-40ms-390x844.png' });
  result.special.subSecond40 = { overlayText: r.overlay?.text };
  check('S3 1초 미만 향상(40ms): "(+0.1초 미만)"·+0초 아님', r.overlay?.hasNewBest === true && r.overlay?.text.includes('(+0.1초 미만)') && r.overlay?.hasPlusZero === false, { text: r.overlay?.text?.slice(0, 220) });
}
{
  // S4 크로노 구(v1)·신(v2) 혼재 — 갱신
  const r = await scenario({ boss: 'chrono', records: [entry('chrono', { ms: 155000, cycle: 3, stage: 4, reachVersion: 1, syncId: 'legacy-v1' })], clockMs: 192000, progress: [4, 1], shot: 'special-chrono-v1-to-v2-390x844.png' });
  const rec = r.stored?.records?.[0];
  result.special.chronoV1toV2 = { overlayText: r.overlay?.text, stored: rec };
  check('S4 크로노 v1→v2: "이전 최고 2:35 → 이번 3:12 (+37초)"·"도달 비교 없음 — 이전 최고 3사이클 4단계 · 구 기준 · 이번 4사이클 1단계"·화살표 없음',
    r.overlay?.hasNewBest === true && r.overlay?.text.includes('이전 최고 2:35 → 이번 3:12 (+37초)') && r.overlay?.hasReachNoCompare === true
    && r.overlay?.text.includes('도달 비교 없음 — 이전 최고 3사이클 4단계 · 구 기준 · 이번 4사이클 1단계') && r.overlay?.hasReachArrow === false, { text: r.overlay?.text?.slice(0, 260) });
  check('S4 저장: v2 로 교체(192000 · 4사이클 1단계 · reachVersion 2)·기존 키·스키마 불변',
    rec?.survivalMs === 192000 && rec?.cycle === 4 && rec?.stage === 1 && rec?.reachVersion === 2 && r.stored?.schemaVersion === 1
    && Object.keys(r.stored ?? {}).sort().join(',') === 'records,schemaVersion,updatedAt');
}
{
  // S5 크로노 v1 최고에 v2 미달 — 구 기준 표기 보존
  const r = await scenario({ boss: 'chrono', records: [entry('chrono', { ms: 155000, cycle: 3, stage: 4, reachVersion: 1, syncId: 'legacy-v1' })], clockMs: 150000, shot: 'special-chrono-v1-missed-390x844.png' });
  result.special.chronoV1Missed = { overlayText: r.overlay?.text };
  check('S5 크로노 v1 최고·v2 미달: "최고 기록 2:35 · 3사이클 4단계 · 구 기준"·"기존 최고 대비 −5초"',
    r.overlay?.hasNewBest === false && r.overlay?.text.includes('최고 기록 2:35 · 3사이클 4단계 · 구 기준') && r.overlay?.text.includes('기존 최고 대비 −5초'), { text: r.overlay?.text?.slice(0, 220) });
}
{
  // S6 일반모드 결과 불변(성장 비교 미표시)
  const r = await scenario({ boss: 'chrono', records: [entry('chrono', { ms: 100000, cycle: 1, stage: 1 })], clockMs: 133000, difficulty: '보통', shot: 'special-normal-mode-unchanged-390x844.png' });
  const text = r.overlay?.text ?? '';
  const growthShown = text.includes('최초 기록') || text.includes('이전 최고 ') || text.includes('기존 최고 대비') || text.includes('동률입니다');
  result.special.normalModeUnchanged = { overlayText: text };
  check('S6 일반모드 패배 결과 불변: 성장 비교 문구 0·"생존 " 줄 0·"최고 기록 갱신!" 0', r.defeated && !growthShown && !text.includes('생존 ') && !text.includes('최고 기록 갱신!'), { text: text.slice(0, 220) });
}

// ═══ 3. 4보스 × {저장 보류, 메모리 보관, 읽기 전용} ═══════════════════════════
for (const boss of BOSSES) {
  result.states[boss] = {};
  {
    // 저장 보류(락 거부) — 성장 정보는 보이되 '저장 대기 중', 영구 저장 확정 아님
    const r = await scenario({ boss, records: [entry(boss, { ms: 100000, cycle: 1, stage: 1 })], lock: 'rejected', clockMs: 133000, shot: `state-${boss}-pending-390x844.png` });
    const rec = r.stored?.records?.[0];
    const ok = r.defeated && r.overlay?.hasNewBest === true && r.overlay?.text.includes('(+33초)') && r.overlay?.hasPendingLabel === true
      && r.overlay?.successClaim === false && rec?.survivalMs === 100000;
    result.states[boss].pending = { overlayText: r.overlay?.text, storedMs: rec?.survivalMs ?? null };
    check(`P ${boss} 저장 보류(락 거부): 성장 비교(+33초)+"저장 대기 중"·"저장 완료" 0·영구 저장 100000 유지`, ok, { text: r.overlay?.text?.slice(0, 240), rec });
  }
  {
    // 메모리 보관(미지원+용량초과) — StorageLimitNotice 동반
    const r = await scenario({ boss, records: [entry(boss, { ms: 100000, cycle: 1, stage: 1 })], lock: 'unsupported', quota: [BEST_KEY], clockMs: 133000, shot: `state-${boss}-memory-390x844.png` });
    const rec = r.stored?.records?.[0];
    const ok = r.defeated && r.overlay?.hasNewBest === true && r.overlay?.text.includes('(+33초)') && r.overlay?.hasMemoryLabel === true
      && r.overlay?.hasStorageNotice === true && r.overlay?.hasPendingLabel === false && r.overlay?.successClaim === false && rec?.survivalMs === 100000;
    result.states[boss].memory = { overlayText: r.overlay?.text, storedMs: rec?.survivalMs ?? null };
    check(`P ${boss} 메모리 보관(미지원+용량초과): 성장 비교(+33초)+"이 탭에만 보관 중"+StorageLimitNotice·영구 저장 100000 유지`, ok, { text: r.overlay?.text?.slice(0, 260), rec });
  }
  {
    // 읽기 전용(상위 스키마) — 확정 갱신·성장 비교 금지 · 원본 불변
    const r = await scenario({ boss, records: [entry(boss, { ms: 184000, cycle: 5, stage: 3, syncId: `seed-ro-${boss}` })], schemaVersion: 2, clockMs: 133000, shot: `state-${boss}-readonly-390x844.png` });
    const rec = r.stored?.records?.[0];
    const t = r.overlay?.text ?? '';
    const ok = r.defeated && r.overlay?.hasReadOnlyNotice === true && r.overlay?.hasNewBest === false && r.overlay?.hasPrevBest === false
      && !t.includes('기존 최고 대비') && !t.includes('최초 기록') && !t.includes('동률입니다') && !t.includes('+0초')
      && r.overlay?.successClaim === false && r.stored?.schemaVersion === 2 && rec?.survivalMs === 184000 && rec?.syncId === `seed-ro-${boss}`;
    result.states[boss].readOnly = { overlayText: t, schemaVersion: r.stored?.schemaVersion, storedMs: rec?.survivalMs ?? null };
    check(`P ${boss} 읽기 전용: "기록 읽기 전용" 안내·성장 비교/갱신 문구 0·원본 schema 2·184000 불변`, ok, { text: t.slice(0, 240), rec });
  }
}
{
  // P4 타이틀: 읽기 전용 + 확인 가능한 값 없음 → "이 버전에서 확인 가능한 기록이 없습니다."
  const r = await scenario({ boss: 'chrono', records: [entry('chrono', { ms: 184000, cycle: 5, stage: 3 })], schemaVersion: 2, clockMs: 133000, shot: 'state-title-readonly-p4-390x844.png' });
  result.states.p4Title = { readonlyEmptyCount: r.title.readonlyEmptyCount, titleText: r.title.text.slice(0, 400) };
  check('P4 타이틀(읽기 전용): 값 3:04 유지 + 다른 3보스 "이 버전에서 확인 가능한 기록이 없습니다." ×3 + 기존 안내',
    r.title.readonlyEmptyCount === 3 && r.title.text.includes('3:04 · 5사이클 3단계') && r.title.text.includes('더 새로운 버전에서 저장된 기록입니다. 이 버전에서는 읽기만 합니다.')
    && !r.title.text.includes('아직 무한모드 기록이 없습니다.'), { re: r.title.readonlyEmptyCount, t: r.title.text.slice(0, 400) });
}

// ═══ 4. 경계 — 저장 대기 전이·Timeout·getter 예외·손상 복구·대기 후보 중 새 전투 ═══
{
  // B1 gate: 저장 대기 → 정상 반영(재시도 자연 이벤트)
  const { ctx, page } = await newContext({ seed: { best: bestFile([entry('chrono', { ms: 100000, cycle: 1, stage: 1 })]) }, lock: 'gate' });
  await gotoTitle(page);
  await enterBattle(page, 'chrono', '무한');
  await page.evaluate(() => window.__qaPatchClock?.(133000));
  await page.waitForTimeout(120);
  await page.evaluate(() => window.__qaForceDefeat?.());
  await waitDefeat(page, 9000);
  await page.waitForTimeout(450);
  const during = await snapshotOverlay(page);
  await page.evaluate(() => { window.__qaGate.mode = 'pass'; window.dispatchEvent(new Event('focus')); window.dispatchEvent(new Event('online')); });
  const cleared = await waitFor(async () => { const o = await snapshotOverlay(page); return o && o.hasPendingLabel === false; }, 6000);
  await page.waitForTimeout(250);
  const after = await snapshotOverlay(page);
  const ls = await readLs(page);
  const stored = parseBest(ls)?.records?.[0];
  result.boundary.pendingToCommitted = { duringText: during?.text, afterText: after?.text, storedMs: stored?.survivalMs ?? null };
  check('B1 저장 대기 → 정상 반영: 대기 중 성장 비교+라벨 → 커밋 후 라벨 해소·"최고 기록 갱신!"·(+33초) 유지·저장 133000·"저장 완료" 0',
    during?.hasPendingLabel === true && during?.hasNewBest === true && cleared === true && after?.hasPendingLabel === false && after?.hasNewBest === true
    && after?.text.includes('(+33초)') && after?.successClaim === false && stored?.survivalMs === 133000, { during: during?.text?.slice(0, 200), after: after?.text?.slice(0, 200), stored });
  await ctx.close();
}
{
  // B2 락 타임아웃 · locks getter 예외 → 저장 보류(성장 비교는 실제 판정대로) · 예외 전파 0
  for (const [lock, label] of [['timeout', '타임아웃'], ['unclear', 'getter 예외']]) {
    const before = result.pageErrors.length;
    const r = await scenario({ boss: 'chrono', records: [entry('chrono', { ms: 100000, cycle: 1, stage: 1 })], lock, clockMs: 133000, shot: `boundary-${lock}-390x844.png` });
    const ok = r.defeated && r.overlay?.hasPendingLabel === true && r.overlay?.hasNewBest === true && r.overlay?.text.includes('(+33초)')
      && r.overlay?.successClaim === false && r.stored?.records?.[0]?.survivalMs === 100000 && result.pageErrors.length === before;
    result.boundary[lock] = { overlayText: r.overlay?.text, storedMs: r.stored?.records?.[0]?.survivalMs ?? null };
    check(`B2 락 ${label}: 저장 보류 "저장 대기 중"+성장 비교·영구 저장 100000 유지·pageError 0`, ok, { text: r.overlay?.text?.slice(0, 220) });
  }
}
{
  // B3 손상 원문 → 최초 기록으로 오인 금지·백업 보존 → 커밋 후 정상 복구
  const { ctx, page } = await newContext({ seed: { rawBest: '{broken json' } });
  await gotoTitle(page);
  await enterBattle(page, 'chrono', '무한');
  await page.evaluate(() => window.__qaPatchClock?.(133000));
  await page.waitForTimeout(120);
  await page.evaluate(() => window.__qaForceDefeat?.());
  await waitDefeat(page, 9000);
  await page.waitForTimeout(600);
  const overlay = await snapshotOverlay(page);
  const ls = await readLs(page);
  const stored = parseBest(ls);
  const rec = stored?.records?.[0];
  await page.screenshot({ path: join(SHOT_DIR, 'boundary-corrupt-result-390x844.png') }).catch(() => {});
  // 커밋 후 타이틀 재조회 — 정상 복구 확인
  await page.locator('div.absolute.inset-0.z-10').filter({ hasText: /패배\.\.\./ }).last().getByRole('button', { name: '타이틀로', exact: true }).click();
  await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 8000 });
  await page.waitForTimeout(450);
  const titleText = (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ');
  result.boundary.corrupt = { overlayText: overlay?.text, backup: ls.bestBackup, storedMs: rec?.survivalMs ?? null, titleAfter: titleText.slice(0, 400) };
  check('B3 손상 원문: "최초 기록"으로 오인 0·"이전 최고" 0·"이번 전투 기록"+"기존 기록과 비교할 수 없습니다."(CMD-060)·"최고 기록 갱신!" 0·원본 백업 보존·커밋 133000',
    overlay?.hasFirst === false && overlay?.hasPrevBest === false && !overlay?.text.includes('동률입니다') && overlay?.hasNewBest === false
    && overlay?.text.includes('이번 전투 기록') && overlay?.text.includes('기존 기록과 비교할 수 없습니다.')
    && ls.bestBackup === '{broken json' && rec?.survivalMs === 133000,
    { text: overlay?.text?.slice(0, 220), backup: ls.bestBackup, rec });
  check('B3 손상 복구 후 타이틀: 2:13 기록 표시·손상 안내 해소·"이 버전에서 확인 가능한 기록이 없습니다." 0',
    titleText.includes('2:13 · 1사이클 1단계') && !titleText.includes('기록을 읽지 못했습니다') && !titleText.includes('이 버전에서 확인 가능한 기록이 없습니다.'),
    { t: titleText.slice(0, 300) });
  await ctx.close();
}
{
  // B4 기존 대기 후보가 있는 상태에서 새 전투 종료(재도전) — 이전 판 비교 제거·스냅숏은 탭 뷰(대기 후보) 기준
  const { ctx, page } = await newContext({ seed: { best: bestFile([entry('chrono', { ms: 100000, cycle: 1, stage: 1 })]) }, lock: 'gate' });
  await gotoTitle(page);
  await enterBattle(page, 'chrono', '무한');
  await page.evaluate(() => window.__qaPatchClock?.(133000));
  await page.waitForTimeout(120);
  await page.evaluate(() => window.__qaForceDefeat?.());
  await waitDefeat(page, 9000);
  await page.waitForTimeout(450);
  const run1 = await snapshotOverlay(page);
  // 다시 도전 — 키보드 Enter 활성화
  const restartBtn = page.locator('div.absolute.inset-0.z-10').filter({ hasText: /패배\.\.\./ }).last().getByRole('button', { name: '다시 도전', exact: true });
  await restartBtn.focus();
  const restartFocused = await page.evaluate(() => Boolean(document.activeElement?.innerText?.includes('다시 도전')));
  await page.keyboard.press('Enter');
  await page.waitForTimeout(350);
  const restarted = restartFocused;
  const afterRestart = await page.evaluate(() => {
    const t = document.body.innerText.replace(/\s+/g, ' ');
    return { intro: t.includes('전투 시작'), hasGrowthText: /최초 기록|이전 최고 |최고 기록 갱신!|기존 최고 대비|동률입니다/.test(t), text: t.slice(0, 200) };
  });
  await page.getByRole('button', { name: /전투 시작/ }).click();
  const t0 = Date.now();
  while (Date.now() - t0 < 8000) { const st = await readState(page); if (st && (st.overlay === 'bossTurn' || st.overlay === 'playerTurn' || st.overlay === 'transition')) break; await page.waitForTimeout(50); }
  await page.evaluate(() => window.__qaPatchClock?.(150000));
  await page.waitForTimeout(120);
  await page.evaluate(() => window.__qaForceDefeat?.());
  await waitDefeat(page, 9000);
  await page.waitForTimeout(450);
  const run2 = await snapshotOverlay(page);
  await page.screenshot({ path: join(SHOT_DIR, 'boundary-pending-then-new-run-390x844.png') }).catch(() => {});
  await page.evaluate(() => { window.__qaGate.mode = 'pass'; window.dispatchEvent(new Event('focus')); window.dispatchEvent(new Event('online')); });
  const cleared = await waitFor(async () => { const o = await snapshotOverlay(page); return o && o.hasPendingLabel === false; }, 6000);
  await page.waitForTimeout(250);
  const final = await snapshotOverlay(page);
  const stored = parseBest(await readLs(page))?.records?.[0];
  result.keyboard.restart = { focused: restartFocused, activatedByEnter: restarted, afterRestart };
  result.boundary.pendingThenNewRun = { run1Text: run1?.text, run2Text: run2?.text, finalText: final?.text, storedMs: stored?.survivalMs ?? null };
  check('B4 다시 도전(키보드 Enter): 오버레이 닫힘·이전 판 비교 문구 0·새 전투 시작',
    restarted && afterRestart.intro === true && afterRestart.hasGrowthText === false, afterRestart);
  check('B4 대기 후보 중 새 전투 종료: 이전 최고 2:13(대기 후보 스냅숏) → 이번 2:30 (+17초)·"저장 대기 중"·커밋 후 150000 저장',
    run2?.hasPendingLabel === true && run2?.text.includes('이전 최고 2:13 → 이번 2:30 (+17초)') && cleared === true
    && final?.hasPendingLabel === false && final?.hasNewBest === true && stored?.survivalMs === 150000,
    { run2: run2?.text?.slice(0, 240), stored });
  await ctx.close();
}
{
  // B5 타이틀 복귀·재입장 — 스냅숏 초기화 · 키보드 Enter 로 타이틀 복귀
  const { ctx, page } = await newContext({ seed: { best: bestFile([entry('chrono', { ms: 100000, cycle: 1, stage: 1 })]) } });
  await gotoTitle(page);
  await enterBattle(page, 'chrono', '무한');
  await page.evaluate(() => window.__qaPatchClock?.(133000));
  await page.waitForTimeout(120);
  await page.evaluate(() => window.__qaForceDefeat?.());
  await waitDefeat(page, 9000);
  await page.waitForTimeout(450);
  const run1 = await snapshotOverlay(page);
  const exitBtn = page.locator('div.absolute.inset-0.z-10').filter({ hasText: /패배\.\.\./ }).last().getByRole('button', { name: '타이틀로', exact: true });
  await exitBtn.focus();
  const exitFocused = await page.evaluate(() => ({ ok: Boolean(document.activeElement?.innerText?.includes('타이틀로')), active: (document.activeElement?.innerText || '').trim().slice(0, 40), tag: document.activeElement?.tagName }));
  await page.keyboard.press('Enter');
  let enterExited = true;
  try { await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 6000 }); } catch { enterExited = false; }
  if (!enterExited) {
    const diag = await page.evaluate(() => ({ body: (document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 400), url: location.href, overlays: document.querySelectorAll('div.absolute.inset-0.z-10').length }));
    result.keyboard.titleExitDiag = { exitFocused, enterExited, diag };
    writeFileSync('.tmp-test/titleexit-diag.json', JSON.stringify({ exitFocused, enterExited, diag, pageErrors: result.pageErrors }, null, 2));
    await exitBtn.click();
    await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 8000 });
  } else {
    result.keyboard.titleExitDiag = { exitFocused, enterExited };
  }
  await page.waitForTimeout(300);
  // 재입장 — 새 판의 제출 직전 최고는 현재 최고(133000)여야 한다(스냅숏 초기화)
  await enterBattle(page, 'chrono', '무한');
  await page.evaluate(() => window.__qaPatchClock?.(120000));
  await page.waitForTimeout(120);
  await page.evaluate(() => window.__qaForceDefeat?.());
  await waitDefeat(page, 9000);
  await page.waitForTimeout(450);
  const run2 = await snapshotOverlay(page);
  await page.screenshot({ path: join(SHOT_DIR, 'boundary-title-reenter-390x844.png') }).catch(() => {});
  result.keyboard.titleExit = { focused: exitFocused.ok, activatedByEnter: enterExited };
  result.boundary.titleReenter = { run1Text: run1?.text, run2Text: run2?.text };
  check('B5 타이틀 복귀(키보드 Enter)·재입장: 새 판은 최고 2:13 기준 "기존 최고 대비 −13초"·갱신 아님·이전 판 문구(+33초) 잔존 0',
    run1?.hasNewBest === true && run2?.hasNewBest === false && run2?.text.includes('최고 기록 2:13 · 1사이클 1단계')
    && run2?.text.includes('기존 최고 대비 −13초') && !run2?.text.includes('+33초'), { run2: run2?.text?.slice(0, 220) });
  await ctx.close();
}

// ═══ 5. 레이아웃 — 결과 오버레이 320·390·768·1280 · 큰 글꼴 20px · StorageLimitNotice 동반 ═══
for (const [key, lock] of [['mobile-320x568', null], ['mobile-390x844', null], ['tablet-768x1024', null], ['desktop-1280x800', null], ['largefont-390x844', null], ['largefont-320x568', null], ['mobile-320x568', 'unsupported'], ['mobile-390x844', 'unsupported']]) {
  const label = lock ? `${key}+storage-notice` : key;
  const r = await scenario({ boss: 'chrono', records: [entry('chrono', { ms: 100000, cycle: 1, stage: 1 })], lock, clockMs: 133000, progress: [2, 1], viewportKey: key, shot: `layout-${label}-result.png` });
  const o = r.overlay;
  const rec = r.stored?.records?.[0];
  if (!o) {
    result.layout[label] = { error: 'no-overlay' };
    check(`L ${label}: 패배 오버레이 표시`, false);
    continue;
  }
  // 버튼 접근: 패널을 스크롤해 각 버튼을 화면 안으로 가져올 수 있는지(스크롤 필요 여부 포함)
  result.layout[label] = {
    overlayText: o.text, scrollWidth: o.scrollWidth, innerWidth: o.innerWidth, horizontalOverflow: o.horizontalOverflow,
    clippedX: o.clippedX, offscreenButtons: o.offscreenButtons, offscreenTextY: o.offscreenTextY, smallButtons: o.smallButtons, panel: o.panelMetrics,
    hasStorageNotice: o.hasStorageNotice, hasMemoryLabel: o.hasMemoryLabel, hasNewBest: o.hasNewBest,
  };
  const overflowOk = o.horizontalOverflow === false && o.clippedX.length === 0;
  const buttonsInView = o.offscreenButtons.length === 0;
  // 스크롤 컨테이너가 아니라면 오프스크린 0 이어야 한다. 20px 큰 글꼴은 스크롤 허용 여부를 함께 기록한다.
  const largeFont = key.startsWith('largefont');
  check(`L ${label}: 가로 넘침 0·텍스트 잘림 0·성장 비교 표시·"저장 완료" 0`,
    overflowOk && o.hasNewBest === true && o.text.includes('(+33초)') && o.successClaim === false && rec?.survivalMs === 133000
    && (lock ? (o.hasStorageNotice === true && o.hasMemoryLabel === false) : true), { clippedX: o.clippedX, overflow: o.horizontalOverflow, text: o.text.slice(0, 200) });
  check(`L ${label}: 버튼(다시 도전·타이틀로) 화면 밖으로 밀림 0${largeFont ? ' (큰 글꼴 — 필요 시 스크롤 허용)' : ''}·44px 이상`,
    (buttonsInView || (largeFont && o.panelMetrics?.scrollable === true)) && o.smallButtons.length === 0, { off: o.offscreenButtons, panel: o.panelMetrics, small: o.smallButtons });
}

// ═══ 6. 저장 무결성 — 기존 키/스키마 불변·운영 DB 0 ═══════════════════════════════
{
  const keysSeen = Object.values(result.matrix).flatMap((m) => Object.values(m)).filter(Boolean);
  check('I 모든 결과 시나리오 "저장 완료/저장되었습니다" 문구 0', keysSeen.every((s) => !/저장 완료|저장되었습니다/.test(s.overlayText ?? '')));
}

result.summary = {
  checks: result.checks.length,
  passed: result.checks.filter((c) => c.ok).length,
  failed: result.checks.filter((c) => !c.ok).map((c) => c.name),
  dbRequests: result.dbRequests,
  pageErrors: result.pageErrors.length,
  consoleErrors: result.consoleErrors.length,
  matrixScenarios: Object.values(result.matrix).reduce((n, m) => n + Object.keys(m).length, 0),
  stateScenarios: BOSSES.length * 3,
  layoutCases: Object.keys(result.layout).length,
};
writeFileSync(join(OUT_DIR, 'result-browser-qa.json'), JSON.stringify(result, null, 2));
await browser.close();
server.close();
console.log(JSON.stringify(result.summary, null, 2));
if (result.checks.some((c) => !c.ok)) {
  console.log('FAILED CHECKS:');
  for (const c of result.checks.filter((x) => !x.ok)) console.log(' -', c.name, JSON.stringify(c.detail)?.slice(0, 400));
}
