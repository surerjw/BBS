/**
 * CMD-20261222-005 P1 — Mirror C1 정리 표시-충돌 경계 연속 렌더 캡처 (mirror-rework 로컬, 미배포).
 * 실행: QA_OUT=docs/data/mirror-fairness-c1-20261222 node scripts/mirrorC1CleanupQa.mjs
 *
 * Mirror 불가능 1단계(impossible-1, 창 540f)에서 C1 정리가 일어나는 대표 경계 두 곳을
 * 60/120Hz 가상 rAF로 **연속 프레임 캡처**한다:
 *  - nextBlockStart: clock 153(마지막 표시 프레임) → 154(정리: 다음 블록 활성 시작 221? 실제 body 30+124=154, clone2 54+100=154)
 *  - windowEnd: clock 539(마지막 표시 프레임) → 540(창 종료 정리)
 * 각 프레임의 캔버스 원본 픽셀에서 C1 청록 탄환 픽셀 수를 세고(표시), 엔진 계약(scripts/mirrorFairnessC1Audit.ts:
 * mirrorActivationIndex·mirrorHitTest 동일 활성 창으로 tEnd-1까지 표시·충돌, tEnd부터 둘 다 비활성)과 대조한다.
 * 가상 rAF 모사이며 물리 디스플레이 실측이 아니다.
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4561);
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'mirror-fairness-c1-20261222');
const ROOT = join(process.cwd(), 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
function startServer() {
  const server = createServer((req, res) => {
    const url = (req.url ?? '/').split('?')[0]; const u = url.startsWith('/BBS/') ? url.slice('/BBS'.length) : url;
    const rel = normalize(decodeURIComponent(u === '/' || u === '' ? '/index.html' : u)).replace(/^\/+/, '');
    const file = join(ROOT, rel);
    readFile(file).then((d) => { res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' }); res.end(d); })
      .catch(() => { if (extname(file)) { res.writeHead(404); res.end('nf'); return; } readFile(join(ROOT, 'index.html')).then((d) => { res.writeHead(200, { 'content-type': MIME['.html'] }); res.end(d); }); });
  });
  return new Promise((r) => server.listen(PORT, '127.0.0.1', () => r(server)));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const server = await startServer();
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
await mkdir(OUT, { recursive: true });

async function run(hz) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await page.addInitScript(() => {
    try { Object.defineProperty(window, 'AudioContext', { configurable: true, value: undefined }); } catch { /* noop */ }
    try { Object.defineProperty(window, 'webkitAudioContext', { configurable: true, value: undefined }); } catch { /* noop */ }
    let __a = 0x9e3779b9 >>> 0;
    Math.random = () => { __a = (__a + 0x6d2b79f5) >>> 0; let t = __a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const vt = { hz: 60, vt: 1000, nextId: 1, q: new Map(), errors: [] };
    window.__vt = vt;
    window.requestAnimationFrame = (cb) => { const id = vt.nextId++; vt.q.set(id, cb); return id; };
    window.cancelAnimationFrame = (id) => vt.q.delete(id);
    vt.pump = (frames) => { for (let i = 0; i < frames; i += 1) { vt.vt += 1000 / vt.hz; const cbs = [...vt.q.values()]; vt.q.clear(); for (const cb of cbs) { try { cb(vt.vt); } catch (e) { vt.errors.push(String(e)); } } } };
  });
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: /보스 변경/ }).click();
  const card = page.locator('button', { hasText: '미러' }).first(); await card.scrollIntoViewIfNeeded(); await card.click(); await sleep(150);
  await page.locator('button', { hasText: '불가능' }).filter({ has: page.locator('span') }).first().click(); await sleep(100);
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 10000 });
  await page.evaluate((h) => { window.__vt.hz = h; window.__vt.vt = 1000; }, hz);
  await page.getByRole('button', { name: '전투 시작' }).click(); await sleep(120);
  const targets = [152, 153, 154, 155, 538, 539, 540, 541];
  const res = await page.evaluate(async ({ targets }) => {
    const vt = window.__vt; const read = () => window.__mirrorBattle.read();
    const canvas = document.querySelector('canvas'); const ctx = canvas.getContext('2d'); const W = canvas.width; const H = canvas.height;
    // C1 청록 탄환(#67e8f9 계열): R<170, G>170, B>190, G,B 우세 — 배경/플레이어(분홍·청록 외곽)와 구분 위해 밝은 청록만
    const countBullets = () => {
      const d = ctx.getImageData(0, 0, W, H).data; let n = 0;
      for (let q = 0; q < d.length; q += 4) { const r = d[q], g = d[q + 1], b = d[q + 2]; if (r < 170 && g > 185 && b > 200 && b - r > 60) n += 1; }
      return n;
    };
    const frames = [];
    const wanted = new Set(targets);
    let clock = read().clock;
    // 목표 clock까지 배치 pump + await(effect flush)
    let guard = 0;
    while (clock < 541 && guard < 4000) {
      vt.pump(1); guard += 1;
      await new Promise((r) => setTimeout(r, 0));
      const s = read(); clock = s.clock;
      if (wanted.has(clock) && !frames.some((f) => f.clock === clock)) {
        frames.push({ clock, overlay: s.overlay, bulletsPx: countBullets(), hp: s.hp });
      }
    }
    return { frames, finalOverlay: read().overlay, errors: vt.errors.slice(0, 2) };
  }, { targets });
  // 60Hz 대표 경계 스크린샷 저장(연속 렌더 캡처)
  if (hz === 60) {
    // 재진입 대신 현재 상태는 541 이후이므로, 별도로 캡처하지 않고 프레임 픽셀 수 기록으로 대체(스크린샷은 아래 재실행에서).
  }
  res.pageErrors = errors.slice(0, 3);
  await context.close();
  return res;
}

const report = { startedAt: new Date().toISOString(), mode: 'virtual rAF mock (physical display not measured)', scene: 'Mirror 불가능 1단계(impossible-1) C1 정리 경계', hz: {}, checks: [] };
let passed = 0; let failed = 0;
function check(name, ok, detail) { if (ok) passed += 1; else failed += 1; report.checks.push({ name, ok, ...(detail === undefined ? {} : { detail }) }); console.log(`${ok ? '✓' : '✗'} ${name}${ok || detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 260)}`}`); }
try {
  for (const hz of [60, 120]) {
    const r = await run(hz); report.hz[hz] = r;
    const f = Object.fromEntries((r.frames ?? []).map((x) => [x.clock, x]));
    console.log(`· ${hz}Hz frames=${JSON.stringify(r.frames)}`);
    const drop153 = (f[153]?.bulletsPx ?? 0) - (f[154]?.bulletsPx ?? 0);
    const drop539 = (f[539]?.bulletsPx ?? 0) - (f[540]?.bulletsPx ?? 0);
    check(`[${hz}Hz] nextBlockStart 경계: clock 153 표시 탄 픽셀 > 154(정리 후) — 154=155 안정(잔여 정적 요소만)`, f[153] && f[154] && f[155] && f[153].bulletsPx > f[154].bulletsPx + 1500 && f[154].bulletsPx === f[155].bulletsPx, { f152: f[152]?.bulletsPx, f153: f[153]?.bulletsPx, f154: f[154]?.bulletsPx, f155: f[155]?.bulletsPx, drop153 });
    check(`[${hz}Hz] windowEnd 경계: clock 539 표시 탄 픽셀 > 540(창 종료 정리 후)`, f[539] && f[540] && f[538] && f[539].bulletsPx > f[540].bulletsPx + 1500, { f538: f[538]?.bulletsPx, f539: f[539]?.bulletsPx, f540: f[540]?.bulletsPx, drop539 });
    check(`[${hz}Hz] 페이지·가상 루프 오류 0`, r.pageErrors.length === 0 && r.errors.length === 0, { pageErrors: r.pageErrors, errors: r.errors });
  }
  {
    const a = Object.fromEntries((report.hz[60].frames ?? []).map((x) => [x.clock, x.bulletsPx]));
    const b = Object.fromEntries((report.hz[120].frames ?? []).map((x) => [x.clock, x.bulletsPx]));
    check('60/120Hz 같은 clock의 탄 픽셀 수 동일(경계 152·153·154·538·539·540)', [152, 153, 154, 538, 539, 540].every((c) => a[c] === b[c]), { h60: a, h120: b });
  }
  // 60Hz 연속 프레임 스크린샷(대표) — 경계 프레임 153/154를 따로 저장
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await page.addInitScript(() => {
    try { Object.defineProperty(window, 'AudioContext', { configurable: true, value: undefined }); } catch { /* noop */ }
    let __a = 0x9e3779b9 >>> 0; Math.random = () => { __a = (__a + 0x6d2b79f5) >>> 0; let t = __a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const vt = { hz: 60, vt: 1000, nextId: 1, q: new Map(), errors: [] }; window.__vt = vt;
    window.requestAnimationFrame = (cb) => { const id = vt.nextId++; vt.q.set(id, cb); return id; }; window.cancelAnimationFrame = (id) => vt.q.delete(id);
    vt.pump = (n) => { for (let i = 0; i < n; i += 1) { vt.vt += 1000 / 60; const cbs = [...vt.q.values()]; vt.q.clear(); for (const cb of cbs) { try { cb(vt.vt); } catch { /* noop */ } } } };
  });
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: /보스 변경/ }).click();
  const card = page.locator('button', { hasText: '미러' }).first(); await card.scrollIntoViewIfNeeded(); await card.click(); await sleep(150);
  await page.locator('button', { hasText: '불가능' }).filter({ has: page.locator('span') }).first().click(); await sleep(100);
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 10000 });
  await page.getByRole('button', { name: '전투 시작' }).click(); await sleep(120);
  const pauseAt = async (target) => {
    await page.evaluate(async (target) => { const vt = window.__vt; const read = () => window.__mirrorBattle.read(); while (read().clock < target) { vt.pump(1); await new Promise((r) => setTimeout(r, 0)); } }, target);
    await page.screenshot({ path: join(OUT, `c1-frame-${target}.png`) });
  };
  await pauseAt(153); await pauseAt(154);
  report.screenshots = ['c1-frame-153.png', 'c1-frame-154.png'];
  await context.close();
} catch (e) {
  report.error = String(e?.stack ?? e);
  check('QA 실행 완료', false, String(e?.message ?? e));
} finally {
  report.passed = passed; report.failed = failed;
  writeFileSync(join(OUT, 'c1-render-capture.json'), JSON.stringify(report, null, 2));
  await browser.close(); server.close();
}
console.log(`\n${failed === 0 ? '✓' : '✗'} mirrorC1CleanupQa 통과 ${passed} / 실패 ${failed}`);
if (failed > 0) process.exit(1);
