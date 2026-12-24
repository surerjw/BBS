/**
 * CMD-20261225-006 P4 회귀 QA (로컬 env-less dist · 실제 rAF · headless Chromium):
 *  ① 4보스 진입(크로노·기어 나이트·보이드·미러) ② 크로노 4난이도+무한 진입
 *  ③ 크로노 패턴 연습 4패턴+강화형 진입 ④ 보스별 BGM 요청·재입장 재요청
 *  ⑤ 캐시 캔버스 생성 수(크로노 첫 진입 +1, 재진입 추가 0, 기어 나이트 +0) ⑥ 기록 localStorage 복원
 *  ⑦ Glitch 미포함(4보스 로스터) ⑧ 콘솔/페이지 오류 0·실패 요청 0·운영 DB 요청 0
 * 실행 예:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/chronoCacheRegressionQa.mjs --dir dist --label final --out docs/data/chrono-cache-cmd006/regression-final.json
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir, stat, writeFile } from 'node:fs/promises';
import { extname, join, normalize, resolve, dirname } from 'node:path';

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
const DIR = resolve(args.dir ?? 'dist');
const LABEL = args.label ?? 'final';
const OUT = resolve(args.out ?? `docs/data/chrono-cache-cmd006/regression-${LABEL}.json`);
const PORT = Number(process.env.QA_PORT ?? 4593);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };

const server = await new Promise((res) => {
  const s = createServer(async (req, resp) => {
    try {
      let u = (req.url ?? '/').split('?')[0];
      if (u.startsWith('/BBS/')) u = u.slice('/BBS'.length);
      const rel = normalize(decodeURIComponent(u === '/' || u === '' ? '/index.html' : u)).replace(/^\/+/, '');
      const f = join(DIR, rel);
      const st = await stat(f).catch(() => null);
      if (!st || !st.isFile()) { resp.writeHead(404, { 'content-type': 'text/plain' }); resp.end('nf'); return; }
      const d = await readFile(f);
      resp.writeHead(200, { 'content-type': MIME[extname(f)] ?? 'application/octet-stream', 'content-length': String(d.length), 'cache-control': 'no-store' });
      resp.end(d);
    } catch { resp.writeHead(500); resp.end('err'); }
  });
  s.listen(PORT, '127.0.0.1', () => res(s));
});

function INIT() {
  const vt = { canvasCreate: 0 };
  window.__rq = vt;
  const nativeCreate = document.createElement.bind(document);
  document.createElement = function (tag, ...rest) {
    if (String(tag).toLowerCase() === 'canvas') vt.canvasCreate += 1;
    return nativeCreate(tag, ...rest);
  };
  const classify = (c) => {
    if (!c || typeof c !== 'object') return null;
    if (Array.isArray(c.bullets) && c.boss && c.player && typeof c.tick === 'number' && Array.isArray(c.particles) && 'rampageActive' in c && !c.engine && !c.gk) return { boss: 'chrono', tick: c.tick, overlay: c.overlay };
    if (c.gk && c.player && Array.isArray(c.particles) && 'enhancedSlash' in c) return { boss: 'gearknight', tick: c.tick, overlay: c.overlay };
    if (c.engine && c.player && Array.isArray(c.patterns)) return { boss: 'void', tick: c.tick, overlay: c.overlay };
    if (c.program && typeof c.clock === 'number' && Array.isArray(c.particles) && !c.boss && !c.engine && !c.gk) return { boss: 'mirror', tick: c.tick, overlay: c.overlay };
    return null;
  };
  window.__rqState = () => {
    const canvas = [...document.querySelectorAll('canvas')].find((c) => c.width === 480 && c.height === 480);
    if (!canvas) return null;
    const fk = Object.keys(canvas).find((k) => k.startsWith('__reactFiber$'));
    if (!fk) return null;
    let root = canvas[fk];
    while (root.return) root = root.return;
    const stack = [root];
    let guard = 0;
    while (stack.length && guard < 4000) {
      guard += 1;
      const f = stack.pop();
      if (!f) continue;
      let hook = f.memoizedState;
      let hidx = 0;
      while (hook && hidx < 200) {
        const ms = hook.memoizedState;
        if (ms && typeof ms === 'object' && ms.current && typeof ms.current === 'object') {
          const st = classify(ms.current);
          if (st) return { ...st, canvases: [...document.querySelectorAll('canvas')].map((c) => ({ w: c.width, h: c.height })) };
        }
        hook = hook.next; hidx += 1;
      }
      if (f.child) stack.push(f.child);
      if (f.sibling) stack.push(f.sibling);
    }
    return null;
  };
}

const base = `http://127.0.0.1:${PORT}/BBS/`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const report = { label: LABEL, distDir: DIR, generatedAt: new Date().toISOString(), checks: [], consoleErrors: [], pageErrors: [], failedRequests: [], dbRequests: [], dbWrites: [], mp3Requests: [], canvasCreate: {} };
const check = (name, ok, evidence) => { report.checks.push({ name, ok: !!ok, evidence }); console.log(`${ok ? '✓' : '✗'} ${name}${evidence !== undefined ? ' :: ' + (typeof evidence === 'string' ? evidence : JSON.stringify(evidence)).slice(0, 160) : ''}`); };

const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
const page = await context.newPage();
page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(m.text().slice(0, 300)); });
page.on('pageerror', (e) => report.pageErrors.push(String(e).slice(0, 300)));
page.on('request', (req) => {
  const url = req.url();
  const m = url.match(/\/([A-Za-z0-9_-]+\.mp3)(\?|$)/);
  if (m) report.mp3Requests.push(m[1]);
  if (/supabase|clock_tower_records|\/rest\/v1\//.test(url)) {
    report.dbRequests.push(`${req.method()} ${url.slice(0, 100)}`);
    if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method())) report.dbWrites.push(`${req.method()} ${url}`);
  }
});
page.on('response', (res) => { if (res.status() >= 400 && !res.url().endsWith('favicon.svg')) report.failedRequests.push(`${res.request().method()} ${res.url()} -> ${res.status()}`); });
await page.addInitScript(INIT);

async function gotoTitle() {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 30000 });
  await sleep(120);
}
async function selectBoss(name) {
  await page.getByRole('button', { name: /보스 변경/ }).click();
  const card = page.locator('button', { hasText: name }).first();
  await card.scrollIntoViewIfNeeded();
  await card.click();
  await sleep(120);
}
async function enterBattle(diffLabel) {
  if (diffLabel) { await page.getByRole('button', { name: new RegExp(diffLabel) }).first().click(); await sleep(80); }
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  const start = page.getByRole('button', { name: /전투 시작/ }).first();
  await start.waitFor({ timeout: 20000 });
  await sleep(60);
  await start.click();
  await sleep(700);
}
async function exitBattle() {
  await page.getByRole('button', { name: /^타이틀로$/ }).first().click({ timeout: 5000 }).catch(() => {});
  await sleep(180);
  // 무한모드처럼 기록 확인이 필요한 경우: 같은 버튼이 '기록 없이 나가기'로 바뀐다 → 한 번 더 누른다.
  if (await page.getByRole('button', { name: /기록 없이 나가기/ }).count() > 0) {
    await page.getByRole('button', { name: /기록 없이 나가기/ }).first().click();
  }
  await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 15000 });
  await sleep(200);
}

try {
  // ── ① 4보스 진입 ──
  await gotoTitle();
  // Glitch 미포함 로스터 확인
  await page.getByRole('button', { name: /보스 변경/ }).click();
  const rosterText = await page.locator('body').innerText();
  await page.getByRole('button', { name: /크로노/ }).first().click().catch(() => {});
  await sleep(120);
  check('Glitch 미포함·4보스 로스터', /기어 나이트/.test(rosterText) && /보이드/.test(rosterText) && /미러/.test(rosterText) && !/글리치|Glitch/i.test(rosterText), { glitchText: /글리치|Glitch/i.test(rosterText) });

  const bossOrder = [['크로노', '불가능', 'chrono'], ['기어 나이트', null, 'gearknight'], ['보이드', null, 'void'], ['미러', null, 'mirror']];
  for (const [name, diff, id] of bossOrder) {
    await gotoTitle();
    if (name !== '크로노') await selectBoss(name);
    if (diff) await page.getByRole('button', { name: new RegExp(diff) }).first().click();
    await sleep(250);
    const c0 = await page.evaluate(() => window.__rq.canvasCreate);
    const mp3Before = report.mp3Requests.length;
    await enterBattle();
    const st = await page.evaluate(() => window.__rqState());
    // 700ms 뒤 tick이 증가했는지 한 번 더 확인
    const t1 = st ? st.tick : -1;
    await sleep(300);
    const st2 = await page.evaluate(() => window.__rqState());
    const c1 = await page.evaluate(() => window.__rq.canvasCreate);
    report.canvasCreate[id] = c1 - c0;
    // 미러는 stateRef 에 overlay 필드가 없다(window.__mirrorBattle.read). boss·tick만 확인.
    const overlayOk = id === 'mirror' ? true : st2?.overlay === 'bossTurn';
    const ok = !!st2 && st2.boss === id && st2.tick > t1 && overlayOk && st2.canvases.some((c) => c.w === 480 && c.h === 480);
    const newMp3 = report.mp3Requests.slice(mp3Before);
    check(`보스 진입: ${name}`, ok, { boss: st2?.boss, tick: st2?.tick, overlay: st2?.overlay, canvas: st2?.canvases?.[0], mp3: newMp3, canvasCreateDelta: c1 - c0 });
    await exitBattle();
  }
  // 전투 화면 마운트 시 전투 <canvas>(480×480) 1개가 React로 생성된다.
  // 크로노 첫 진입만 그 외에 캐시 캔버스가 1개 더 생기고(2), 나머지 3보스는 전투 캔버스 1개뿐이다(1).
  check('캐시 캔버스 생성 수(전투 캔버스 외: 크로노 첫 진입 +1 · 3보스 +0)', report.canvasCreate.chrono === 2 && report.canvasCreate.gearknight === 1 && report.canvasCreate.void === 1 && report.canvasCreate.mirror === 1, report.canvasCreate);

  // ── ② 크로노 4난이도 + 무한 ──
  const diffs = ['쉬움', '보통', '어려움', '불가능', '무한'];
  for (const d of diffs) {
    await gotoTitle();
    await page.getByRole('button', { name: new RegExp(d) }).first().click();
    await sleep(60);
    await enterBattle();
    const st = await page.evaluate(() => window.__rqState());
    await sleep(200);
    const st2 = await page.evaluate(() => window.__rqState());
    check(`크로노 난이도 진입: ${d}`, !!st2 && st2.boss === 'chrono' && st2.overlay === 'bossTurn' && st2.tick > (st?.tick ?? -1), { tick: st2?.tick, overlay: st2?.overlay });
    await exitBattle();
  }

  // ── ③ 패턴 연습 4패턴(강화형) ──
  for (const label of ['시곗바늘', '방사형 탄막', '모래시계', '검격 레이저']) {
    await gotoTitle();
    await page.getByRole('button', { name: /패턴 연습/ }).click();
    await page.getByRole('heading', { name: '패턴 연습' }).waitFor({ timeout: 10000 });
    await page.getByRole('button', { name: '크로노', exact: true }).click();
    await sleep(100);
    await page.locator('button', { hasText: label }).first().click();
    await sleep(80);
    await page.getByRole('button', { name: /강화형/ }).first().click();
    const start = page.getByRole('button', { name: /전투 시작|연습 시작/ }).first();
    await start.waitFor({ timeout: 20000 });
    await sleep(60);
    await start.click();
    await sleep(600);
    const st = await page.evaluate(() => window.__rqState());
    check(`크로노 연습 진입: ${label} 강화형`, !!st && st.boss === 'chrono' && st.overlay === 'bossTurn', { tick: st?.tick, overlay: st?.overlay });
    await exitBattle();
  }

  // ── ④ BGM: 크로노 재입장 시 재요청 + 캐시 캔버스 추가 생성 0 (SPA 타이틀 복귀 → 재입장, 새로고침 없음) ──
  await gotoTitle();
  await page.getByRole('button', { name: /불가능/ }).first().click();
  await sleep(200);
  await enterBattle();
  await sleep(500);
  const firstState = await page.evaluate(() => window.__rqState());
  const mp3First = report.mp3Requests.filter((m) => m === 'chrono.mp3').length;
  await exitBattle();
  await page.getByRole('button', { name: /불가능/ }).first().click();
  await sleep(250);
  const cBeforeRe = await page.evaluate(() => window.__rq.canvasCreate);
  await enterBattle();
  await sleep(600);
  const reState = await page.evaluate(() => window.__rqState());
  const reMp3 = report.mp3Requests.filter((m) => m === 'chrono.mp3').length;
  const cAfterRe = await page.evaluate(() => window.__rq.canvasCreate);
  check('크로노 1차 진입 → 타이틀 복귀 → 재입장 정상', !!firstState && firstState.boss === 'chrono' && !!reState && reState.boss === 'chrono' && reState.tick > 0, { firstTick: firstState?.tick, reTick: reState?.tick });
  check('크로노 재입장: BGM chrono.mp3 재요청', reMp3 > mp3First, { first: mp3First, reentry: reMp3 });
  check('크로노 재입장: 캐시 캔버스 추가 생성 0(전투 캔버스 1개만)', cAfterRe - cBeforeRe === 1, { before: cBeforeRe, after: cAfterRe });
  await exitBattle();

  // ── ⑤ 기록 localStorage 복원(무한모드 최고 기록 표시) ──
  await page.evaluate(() => {
    const now = new Date().toISOString();
    localStorage.setItem('clocktower.records.best.v1', JSON.stringify({
      schemaVersion: 1, updatedAt: now,
      records: [{
        key: 'chrono:endless:impossible:survival', bossId: 'chrono', mode: 'endless', difficulty: 'impossible', metric: 'survival',
        survivalMs: 42000, survivalSeconds: 42, cycle: 2, stage: 3, reachVersion: 2, hpLeft: 0, outcome: 'defeat',
        achievedAt: now, updatedAt: now, schemaVersion: 1, synced: false, syncId: 'legacy-test-1', syncedAt: null,
      }],
    }));
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 30000 });
  await sleep(250);
  const titleText = await page.locator('body').innerText();
  check('타이틀 최고 기록 표시(무한모드)', /0:42|42초|00:42/.test(titleText), { found: titleText.match(/[0-9]+:[0-9]{2}|[0-9]+초/g)?.slice(0, 4) });

  // ── ⑥ 오류·요청 ──
  check('콘솔 오류 0', report.consoleErrors.length === 0, report.consoleErrors.slice(0, 3));
  check('페이지 오류 0', report.pageErrors.length === 0, report.pageErrors.slice(0, 3));
  check('실패 요청 0', report.failedRequests.length === 0, report.failedRequests.slice(0, 3));
  check('운영 DB 요청 0', report.dbRequests.length === 0 && report.dbWrites.length === 0, { db: report.dbRequests.length, writes: report.dbWrites.length });
  check('BGM 요청 기록(보스별)', ['chrono.mp3', 'gearknight.mp3', 'void.mp3', 'mirror.mp3'].every((f) => report.mp3Requests.includes(f)), { tracks: [...new Set(report.mp3Requests)] });
} catch (e) {
  report.error = String(e && e.stack ? e.stack : e).slice(0, 1200);
  console.log('ERROR', report.error);
} finally {
  await context.close();
  await browser.close();
  server.close();
}
report.summary = { checks: report.checks.length, pass: report.checks.filter((c) => c.ok).length, fail: report.checks.filter((c) => !c.ok).length };
await mkdir(dirname(OUT), { recursive: true });
await writeFile(OUT, JSON.stringify(report, null, 2));
console.log(`regression QA ${LABEL}: ${report.summary.pass}/${report.summary.checks} pass · console=${report.consoleErrors.length} page=${report.pageErrors.length} failed=${report.failedRequests.length} db=${report.dbRequests.length}`);
console.log('written', OUT);
