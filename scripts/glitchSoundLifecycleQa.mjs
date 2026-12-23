/**
 * CMD-20261223-003 P1 — Glitch 사운드 일시정지·오디오 생명주기 QA (2026-12-23, 로컬 dist).
 *
 * 실행:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   QA_OUT=docs/data/glitch-sound-20261223/lifecycle node scripts/glitchSoundLifecycleQa.mjs
 *
 * 확인(실제 브라우저 실시간, AudioContext 노드 생성 계측):
 * A. 어려움 1→4단계 자동 진행(공격 버튼/스페이스 반격) 중
 *    ① G3 충전 직전(3단계 clock 65~74) 탭 숨김 일시정지 → clock 고정·일시정지 중 신규 SFX 노드 0
 *    ② 재개 → 충전음(clock 75) 정확히 1회(+2 오실레이터)만 재생(중복 없음)
 *    ③ 충전음 재생 중(clock 78+) '타이틀로' → 이탈 뒤 1.2초간 신규 노드 0(잔존 재트리거 없음)·오류 0
 *    ④ 어려움 재진입 → 전투 시작 시 카드 등장음 다시 정상 발화(새 전투 = +4 오실레이터)
 * B. glitch.mp3 404 → 요청 1건뿐(무한 재시도 0)·게임 진행 정상·예외 0
 * B2. glitch.mp3 200 응답이지만 디코드 실패(손상 응답) → 요청 1건·예외 0·게임 진행 정상
 * C. 전투 중 음소거(저장 설정 muted=true) → 전투 SFX 노드 0(신규 효과음 차단)
 * ※ 30Hz 저FPS: SFX 길이는 WebAudio 벽시계(초) 기준, 게임 프레임은 30Hz에서 2배 벽시계 → 프레임 대비 길이 차이는
 *    기존 4보스와 같은 정책(문서화만, 코드 변경 없음).
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4202);
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'glitch-sound-20261223', 'lifecycle');
const ROOT = join(process.cwd(), 'dist');
const HOST = `127.0.0.1:${PORT}`;
const BASE = `http://${HOST}/BBS/`;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function startServer() {
  const server = createServer((req, res) => {
    const url = (req.url ?? '/').split('?')[0];
    const u = url.startsWith('/BBS/') ? url.slice('/BBS'.length) : url;
    const rel = normalize(decodeURIComponent(u === '/' || u === '' ? '/index.html' : u)).replace(/^\/+/, '');
    const file = join(ROOT, rel);
    readFile(file).then((d) => { res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' }); res.end(d); })
      .catch(() => { if (extname(file)) { res.writeHead(404); res.end('nf'); return; } readFile(join(ROOT, 'index.html')).then((d) => { res.writeHead(200, { 'content-type': MIME['.html'] }); res.end(d); }).catch(() => { res.writeHead(404); res.end('nf'); }); });
  });
  return new Promise((r) => server.listen(PORT, '127.0.0.1', () => r(server)));
}

const report = { startedAt: new Date().toISOString(), checks: [], consoleErrors: [], pageErrors: [], audioRequests: [], requestHosts: {}, externalRequests: [] };
let passed = 0; let failed = 0;
function check(name, ok, detail) {
  if (ok) passed += 1; else failed += 1;
  report.checks.push({ name, ok: Boolean(ok), ...(detail === undefined ? {} : { detail }) });
  console.log(`${ok ? '✓' : '✗'} ${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 260)}`}`);
}

function probeInit() {
  window.__p = { osc: 0, buf: 0 };
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC || AC.prototype.__pp) return;
  AC.prototype.__pp = true;
  const co = AC.prototype.createOscillator;
  AC.prototype.createOscillator = function () { window.__p.osc += 1; return co.apply(this, arguments); };
  const cb = AC.prototype.createBufferSource;
  AC.prototype.createBufferSource = function () { window.__p.buf += 1; return cb.apply(this, arguments); };
}

let phase = '';
const server = await startServer();
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
await mkdir(OUT, { recursive: true });

async function newPage(context, opts = {}) {
  const page = await context.newPage();
  await page.addInitScript(probeInit);
  if (opts.muteOn) await context.addInitScript(() => { try { localStorage.setItem('clocktower.audio.v2', JSON.stringify({ muted: true, sfxEnabled: true, volume: 0.7, bgmEnabled: true, bgmVolume: 0.45 })); } catch { /* noop */ } });
  if (opts.failGlitch) await page.route('**/audio/glitch.mp3', (route) => route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' }));
  if (opts.corruptGlitch) await page.route('**/audio/glitch.mp3', (route) => route.fulfill({ status: 200, contentType: 'audio/mpeg', body: 'not-a-valid-mp3-payload' }));
  await page.route('**/rest/v1/**', (route) => route.abort());
  page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(`[${phase}] ${m.text()}`); });
  page.on('pageerror', (e) => report.pageErrors.push(`[${phase}] ${String(e)}`));
  page.on('request', (req) => {
    const url = req.url();
    let host = '(non-http)';
    try { host = new URL(url).host; } catch { /* noop */ }
    report.requestHosts[host] = (report.requestHosts[host] ?? 0) + 1;
    if (host !== HOST) report.externalRequests.push(`[${phase}] ${url}`);
    if (url.includes('/audio/')) report.audioRequests.push({ phase, url: new URL(url).pathname });
  });
  return page;
}

const probe = (page) => page.evaluate(() => ({ osc: window.__p.osc, buf: window.__p.buf }));
const read = (page) => page.evaluate(() => window.__glitchBattle?.read?.() ?? null);

async function openTitle(page) {
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await sleep(300);
}
async function enterGlitch(page, diff = '어려움') {
  const btn = page.getByRole('button', { name: /보스 변경/ });
  if (await btn.count() > 0 && await btn.first().isVisible().catch(() => false)) { await btn.first().click(); await sleep(200); }
  const card = page.locator('button', { hasText: '글리치' }).first();
  await card.scrollIntoViewIfNeeded(); await card.click(); await sleep(220);
  await page.getByRole('button', { name: new RegExp(diff) }).first().click();
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 10000 });
}

try {
  // ── A. pause → resume → 타이틀 복귀(충전 중) → 재진입 ────────────────────────
  {
    phase = 'lifecycle-A';
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await newPage(context);
    await openTitle(page);
    await page.getByRole('button', { name: /보스 변경/ }).click();
    await sleep(400);
    await enterGlitch(page, '어려움');
    await page.getByRole('button', { name: '전투 시작' }).click();
    await page.keyboard.down('ArrowLeft'); await sleep(550); await page.keyboard.up('ArrowLeft');
    await sleep(80);
    const A = { pause: null, resume: null, leave: null, reenter: null };
    let paused = false; let resumedAt = null; let left = false; let pressedOnce = false; let stageSeen = 0; let timeline = [];
    const t0 = Date.now();
    while (Date.now() - t0 < 60000) {
      const st = await read(page);
      if (!st) { await sleep(30); continue; }
      if (st.stage !== stageSeen) { stageSeen = st.stage; timeline.push({ t: Date.now() - t0, stage: st.stage }); }
      if (st.overlay === 'victory' || st.overlay === 'defeat') break;
      if (st.stage === 3 && st.overlay === 'bossTurn' && !paused && st.clock >= 64 && st.clock <= 74) {
        const beforePause = await probe(page);
        await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
        await sleep(150);
        const atPause = await read(page);
        const oscAtPause = await probe(page);
        await sleep(900);
        const afterWait = await read(page);
        const oscAfterWait = await probe(page);
        paused = true;
        A.pause = { clockAtPause: atPause?.clock, overlayAtPause: atPause?.overlay, clockAfter900ms: afterWait?.clock, overlayAfter: afterWait?.overlay, oscBefore: beforePause.osc, oscAtPause: oscAtPause.osc, oscAfterWait: oscAfterWait.osc };
        check('① 충전 직전 탭 숨김 → 일시정지 overlay·clock 고정', atPause?.overlay === 'paused' && afterWait?.overlay === 'paused' && atPause?.clock === afterWait?.clock, A.pause);
        check('① 일시정지 900ms 동안 신규 SFX 노드 0', oscAfterWait.osc === oscAtPause.osc, { atPause: oscAtPause.osc, afterWait: oscAfterWait.osc });
        // 재개
        await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });
        await page.getByRole('button', { name: '계속하기' }).click();
        await sleep(120);
        const resumed = await read(page);
        resumedAt = { clock: resumed?.clock, osc: (await probe(page)).osc, overlay: resumed?.overlay };
        check('② 재개 직후 즉시 추가 충전음 없음(clock<75)', resumed?.overlay === 'bossTurn' && resumed.clock < 75 && resumedAt.osc === oscAtPause.osc, resumedAt);
        continue;
      }
      if (paused && !A.resume && st.stage === 3 && st.overlay === 'bossTurn' && st.clock >= 82) {
        const oscNow = (await probe(page)).osc;
        A.resume = { clock: st.clock, oscBefore75: resumedAt.osc, oscAfter75: oscNow, delta: oscNow - resumedAt.osc };
        check('② 재개 후 충전음(clock 75) 정확히 1회(+2 오실레이터)만 재생', oscNow - resumedAt.osc === 2, A.resume);
        continue;
      }
      if (paused && A.resume && !left && st.stage === 3 && st.overlay === 'bossTurn' && st.clock >= 77) {
        // 충전음(0.85초)이 재생 중인 시점에 타이틀로 이탈
        const before = await probe(page);
        await page.getByRole('button', { name: '타이틀로' }).first().click();
        await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 10000 });
        await sleep(200);
        const afterLeave = await probe(page);
        await sleep(1200);
        const afterWait = await probe(page);
        left = true;
        A.leave = { clockAtLeave: st.clock, oscBefore: before.osc, oscAfter200ms: afterLeave.osc, oscAfter1400ms: afterWait.osc };
        check('③ 충전음 재생 중 타이틀 복귀 → 이탈 후 신규 노드 0(잔존 재트리거 없음)', afterWait.osc === afterLeave.osc, A.leave);
        // 재진입(어려움) → 전투 시작 → 카드 등장음 다시 정상 발화
        await page.getByRole('button', { name: /보스 변경/ }).click(); await sleep(200);
        await page.locator('button', { hasText: '글리치' }).first().click(); await sleep(220);
        await page.getByRole('button', { name: /어려움/ }).first().click();
        await page.getByRole('button', { name: /보스전 도전/ }).click();
        await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 10000 });
        await sleep(300);
        const preStart = await probe(page);
        await page.getByRole('button', { name: '전투 시작' }).click();
        await sleep(350);
        const postStart = await probe(page);
        const stNow = await read(page);
        A.reenter = { oscBeforeStart: preStart.osc, oscAfterStart: postStart.osc, delta: postStart.osc - preStart.osc, overlay: stNow?.overlay, card: stNow?.card };
        check('④ 재진입 새 전투: 전투 시작 + 카드 등장음 정상 발화(+4 오실레이터, 전투 시작음 2 + 카드 2)', postStart.osc - preStart.osc === 4, A.reenter);
        break;
      }
      if (st.overlay === 'playerTurn' && !pressedOnce) {
        pressedOnce = true; await sleep(110); await page.keyboard.press('Space');
      } else if (st.overlay !== 'playerTurn') pressedOnce = false;
      await sleep(25);
    }
    report.A = A; report.A.timeline = timeline;
    await context.close();
  }

  // ── B. glitch.mp3 404 → 요청 1건뿐·게임 진행 정상 ────────────────────────────
  {
    phase = 'lifecycle-B';
    report.consoleErrors.length = 0; // 404 리소스 콘솔 오류는 이 시나리오에서 1건 예상
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await newPage(context, { failGlitch: true });
    await openTitle(page);
    await page.getByRole('button', { name: /보스 변경/ }).click();
    await sleep(400);
    await enterGlitch(page, '보통');
    await sleep(2500);
    const reqs = report.audioRequests.filter((r) => r.phase === 'lifecycle-B' && r.url === '/BBS/audio/glitch.mp3').length;
    const stBgm = await page.evaluate(() => ({ bgm: window.__clockTowerAudio?.bgm?.(), state: window.__clockTowerAudio?.state?.() }));
    await page.getByRole('button', { name: '전투 시작' }).click();
    await sleep(300);
    const st = await read(page);
    const errorsB = report.consoleErrors.filter((e) => e.startsWith('[lifecycle-B]'));
    report.B = { glitchRequests: reqs, bgm: stBgm, overlayAfterStart: st?.overlay, clock: st?.clock, consoleErrors: errorsB };
    check('B: glitch.mp3 404에도 요청은 1건뿐(무한 재시도 0)', reqs === 1, reqs);
    check('B: 논리 트랙 desired=glitch 유지·AudioContext running', stBgm.bgm === 'glitch' && stBgm.state === 'running', stBgm);
    check('B: 게임 진행 정상(전투 시작→bossTurn clock>0)', st?.overlay === 'bossTurn' && st?.clock >= 0, { overlay: st?.overlay, clock: st?.clock });
    check('B: 페이지 예외 0·콘솔 오류 ≤1(404 리소스 1건만 예상)', report.pageErrors.filter((e) => e.startsWith('[lifecycle-B]')).length === 0 && errorsB.length <= 1, errorsB);
    await context.close();
  }

  // ── B2. glitch.mp3 디코드 실패(200·손상 응답) → 요청 1건뿐·게임 진행 정상 ──────────
  {
    phase = 'lifecycle-B2';
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await newPage(context, { corruptGlitch: true });
    await openTitle(page);
    await page.getByRole('button', { name: /보스 변경/ }).click();
    await sleep(400);
    await enterGlitch(page, '보통');
    await sleep(2000);
    const reqs = report.audioRequests.filter((r) => r.phase === 'lifecycle-B2' && r.url === '/BBS/audio/glitch.mp3').length;
    const stBgm = await page.evaluate(() => ({ bgm: window.__clockTowerAudio?.bgm?.(), state: window.__clockTowerAudio?.state?.() }));
    await page.getByRole('button', { name: '전투 시작' }).click();
    await sleep(300);
    const st = await read(page);
    const pageErrs = report.pageErrors.filter((e) => e.startsWith('[lifecycle-B2]'));
    report.B2 = { glitchRequests: reqs, bgm: stBgm, overlayAfterStart: st?.overlay, clock: st?.clock, pageErrors: pageErrs };
    check('B2: 디코드 실패에도 요청 1건뿐(재시도 루프 없음)', reqs === 1, reqs);
    check('B2: 디코드 실패에도 desired=glitch·게임 진행 정상(예외 0)', stBgm.bgm === 'glitch' && st?.overlay === 'bossTurn' && pageErrs.length === 0, report.B2);
    await context.close();
  }

  // ── C. 전투 중 음소거(저장 설정 muted=true) → SFX 노드 0 ─────────────────────
  {
    phase = 'lifecycle-C';
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await newPage(context, { muteOn: true });
    await openTitle(page);
    await page.getByRole('button', { name: /보스 변경/ }).click();
    await sleep(400);
    await enterGlitch(page, '어려움');
    const pre = await probe(page);
    await page.getByRole('button', { name: '전투 시작' }).click();
    await sleep(1300); // card(0f) · rule(45f≈0.75s) · 예고음 지남
    const post = await probe(page);
    const st = await read(page);
    const settings = await page.evaluate(() => window.__clockTowerAudio?.settings?.());
    report.C = { oscBefore: pre.osc, oscAfter: post.osc, delta: post.osc - pre.osc, bufDelta: post.buf - pre.buf, clock: st?.clock, overlay: st?.overlay, settings };
    check('C: 음소거 중 전투 SFX(전투 시작·카드·규칙 적용·예고) 노드 0', post.osc - pre.osc === 0, report.C);
    check('C: 음소거 설정 유지·게임 진행 정상', settings?.muted === true && st?.overlay === 'bossTurn' && st?.clock > 30, { muted: settings?.muted, overlay: st?.overlay, clock: st?.clock });
    await context.close();
  }
} catch (e) {
  report.error = String(e?.stack ?? e);
  check('실행 오류 없음', false, String(e));
} finally {
  await browser.close();
  server.close();
}

check('로컬 외 도메인 요청 0', report.externalRequests.length === 0, report.externalRequests.slice(0, 3));
report.passed = passed; report.failed = failed; report.ok = failed === 0 && !report.error;
report.finishedAt = new Date().toISOString();
writeFileSync(join(OUT, 'result.json'), JSON.stringify(report, null, 2));
console.log(`\n${report.ok ? '✓' : '✗'} glitchSoundLifecycleQa 통과 ${passed} / 실패 ${failed}`);
process.exit(report.ok ? 0 : 1);
