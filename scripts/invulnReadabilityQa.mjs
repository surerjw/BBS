/**
 * CMD-20261222-006 P0-A — 공용 무적 12f 토글(24f 주기 = 2.5Hz) 90f 판독성 QA.
 *
 * - 크로노 연습(방사형 탄막)에서 실제로 피격되어 무적 90f가 시작된 직후 90게임프레임을 가상 rAF 60Hz로 샘플링.
 * - PC(1280×900)와 320px 모바일(320×568, DPR 2) 두 화면에서:
 *   ① 무적 점멸 주기(12f 토글 = 2.5Hz < 3Hz, 1초 sliding window 최대 왕복 ≤3),
 *   ② 밝은 위상·어두운(alpha 0.35) 위상 모두에서 플레이어 위치의 대비가 배경 대비 판독 가능(Δ≥12gray),
 *   ③ 90f 동안 위치 고정·무적 시간 90f 불변, 종료 후 상시 표시,
 *   ④ 밝은/어두운 위상 스크린샷 저장.
 * - 가상 rAF 모사이며 물리 디스플레이·사람 광과민 안전 보증이 아니다.
 *
 * 실행: QA_OUT=docs/data/invuln-readability-20261222 node scripts/invulnReadabilityQa.mjs
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4481);
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'invuln-readability-20261222');
const ROOT = process.env.QA_DIST ?? join(process.cwd(), 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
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

const report = { startedAt: new Date().toISOString(), mode: 'virtual rAF 60Hz mock (physical display not measured)', checks: [] };
let passed = 0; let failed = 0;
function check(name, ok, detail) {
  if (ok) passed += 1; else failed += 1;
  report.checks.push({ name, ok, ...(detail === undefined ? {} : { detail }) });
  console.log(`${ok ? '✓' : '✗'} ${name}${ok || detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 260)}`}`);
}

const server = await startServer();
const browser = await chromium.launch({ headless: true });
await mkdir(OUT, { recursive: true });

async function runCase(name, contextOpts) {
  const context = await browser.newContext(contextOpts);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Supabase environment variables are not configured/.test(m.text())) errors.push(m.text().slice(0, 200)); });
  await page.addInitScript(() => {
    try { Object.defineProperty(window, 'AudioContext', { configurable: true, value: undefined }); } catch { /* noop */ }
    try { Object.defineProperty(window, 'webkitAudioContext', { configurable: true, value: undefined }); } catch { /* noop */ }
    let __a = 0x9e3779b9 >>> 0;
    Math.random = () => { __a = (__a + 0x6d2b79f5) >>> 0; let t = __a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const vt = { hz: 60, vt: 1000, nextId: 1, q: new Map() };
    window.__vt = vt;
    window.requestAnimationFrame = (cb) => { const id = vt.nextId++; vt.q.set(id, cb); return id; };
    window.cancelAnimationFrame = (id) => vt.q.delete(id);
    vt.pump = (frames = 1) => { for (let i = 0; i < frames; i += 1) { vt.vt += 1000 / vt.hz; const cbs = [...vt.q.values()]; vt.q.clear(); for (const cb of cbs) cb(vt.vt); } };
    vt.findScene = () => {
      const canvas = document.querySelector('canvas'); if (!canvas) return null;
      for (const k of Object.keys(canvas).filter((x) => x.startsWith('__reactFiber$'))) {
        let root = canvas[k]; while (root.return) root = root.return; const stack = [root];
        while (stack.length) {
          const f = stack.pop(); if (!f) continue; let hook = f.memoizedState; let idx = 0;
          while (hook && idx < 90) {
            const ms = hook.memoizedState;
            if (ms && typeof ms === 'object' && ms.current && typeof ms.current === 'object') { const c = ms.current; if (typeof c.tick === 'number' && c.keys instanceof Set && (Array.isArray(c.bullets) || c.program || c.gk || c.engine)) return c; }
            hook = hook.next; idx += 1;
          }
          if (f.child) stack.push(f.child); if (f.sibling) stack.push(f.sibling);
        }
      }
      return null;
    };
    const lin = new Float32Array(256); for (let i = 0; i < 256; i += 1) { const c = i / 255; lin[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); } window.__lin = lin;
  });
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: /패턴 연습/ }).click(); await sleep(120);
  await page.getByRole('button', { name: '크로노', exact: true }).first().click(); await sleep(100);
  await page.getByRole('button', { name: /방사형 탄막/ }).first().click(); await sleep(100);
  await page.getByRole('button', { name: /기본형/ }).click();
  const startBtn = page.getByRole('button', { name: /연습 시작|전투 시작/ });
  await startBtn.waitFor({ timeout: 10000 });
  await page.evaluate(() => { window.__vt.hz = 60; window.__vt.vt = 1000; });
  await startBtn.click(); await sleep(120);
  const res = await page.evaluate(() => {
    const vt = window.__vt; const lin = window.__lin;
    const snap = () => { const c = vt.findScene(); if (!c) return null; return { tick: c.tick, overlay: c.overlay, hp: c.player.hp, invuln: c.player.invuln, x: c.player.x, y: c.player.y }; };
    let s = snap(); let guard = 0;
    // 실제로 피격되어 무적이 막 시작된(>=88) 첫 프레임까지
    while (s && !(s.invuln >= 88 && s.hp < 5) && guard < 2400) { vt.pump(1); s = snap(); guard += 1; }
    if (!s || !(s.invuln >= 88 && s.hp < 5)) return { error: 'hit not observed', last: s };
    const canvas = document.querySelector('canvas'); const ctx = canvas.getContext('2d'); const W = canvas.width; const H = canvas.height;
    const frames = [];
    const snaps = { dim: null, bright: null };
    for (let i = 0; i < 95; i += 1) {
      s = snap(); if (!s) break;
      const d = ctx.getImageData(0, 0, W, H).data;
      const px = Math.round(s.x); const py = Math.round(s.y);
      let body = 0; let nBody = 0; let ring = 0; let nRing = 0; let bodyMax = 0; let brightPx = 0;
      for (let y = Math.max(0, py - 28); y <= Math.min(H - 1, py + 28); y += 1) {
        for (let x = Math.max(0, px - 28); x <= Math.min(W - 1, px + 28); x += 1) {
          const p = (y * W + x) * 4;
          const L = Math.round((0.2126 * lin[d[p]] + 0.7152 * lin[d[p + 1]] + 0.0722 * lin[d[p + 2]]) * 255);
          const dist = Math.hypot(x - s.x, y - s.y);
          if (dist <= 16) { body += L; nBody += 1; if (L > bodyMax) bodyMax = L; if (L >= 70) brightPx += 1; }
          else if (dist >= 24 && dist <= 30) { ring += L; nRing += 1; }
        }
      }
      const dim = s.invuln > 0 && Math.floor(s.invuln / 12) % 2 === 0;
      if (s.invuln > 0 && s.invuln <= 70) {
        if (dim && !snaps.dim) snaps.dim = canvas.toDataURL('image/png');
        if (!dim && !snaps.bright) snaps.bright = canvas.toDataURL('image/png');
      }
      frames.push({ i, tick: s.tick, invuln: s.invuln, x: +s.x.toFixed(2), y: +s.y.toFixed(2), hp: s.hp, dim, bodyMean: +(body / Math.max(1, nBody)).toFixed(1), bodyMax, bodyPx: nBody, brightPx, bgMean: +(ring / Math.max(1, nRing)).toFixed(1), overlay: s.overlay });
      const prev = s.tick; let h = 0; while (h < 20) { vt.pump(1); const n = snap(); if (n.tick !== prev) break; h += 1; }
    }
    return { frames, canvas: [W, H], snaps };
  });
  if (res.error) { check(`[${name}] 피격 후 무적 90f 관측`, false, res); await context.close(); return { name, res, errors }; }
  const fr = res.frames;
  const invStart = fr[0].invuln; const invEnd = fr[fr.length - 1].invuln;
  // 피격 직후 5f 플래시·파티클(초기 19f)을 제외한 무적 후반부(invuln<=70)에서 안정 점멸 판독성을 잰다.
  const dimFrames = fr.filter((f) => f.dim && f.invuln > 0 && f.invuln <= 70); const brightFrames = fr.filter((f) => !f.dim && f.invuln > 0 && f.invuln <= 70);
  const dimContrast = dimFrames.reduce((a, f) => a + (f.bodyMean - f.bgMean), 0) / Math.max(1, dimFrames.length);
  const brightContrast = brightFrames.reduce((a, f) => a + (f.bodyMean - f.bgMean), 0) / Math.max(1, brightFrames.length);
  const dimMinContrast = Math.min(...dimFrames.map((f) => f.bodyMean - f.bgMean));
  // 점멸 전환: dim 플래그 변화 프레임 간격
  const toggles = []; for (let i = 1; i < fr.length; i += 1) if (fr[i].invuln > 0 && fr[i - 1].invuln > 0 && fr[i].dim !== fr[i - 1].dim) toggles.push(i);
  const periods = []; for (let i = 1; i < toggles.length; i += 1) periods.push(toggles[i] - toggles[i - 1]);
  const maxCyclesIn1s = (() => { let mx = 0; for (let i = 0; i < toggles.length; i += 1) { let j = i; while (j + 1 < toggles.length && toggles[j + 1] - toggles[i] < 60) j += 1; mx = Math.max(mx, Math.floor((j - i + 1) / 2)); } return mx; })();
  const posStable = fr.every((f) => Math.abs(f.x - fr[0].x) < 0.01 && Math.abs(f.y - fr[0].y) < 0.01);
  const afterInvuln = fr.slice(fr.findIndex((f) => f.invuln === 0)).slice(0, 5);
  const data = { name, viewport: contextOpts.viewport, dpr: contextOpts.deviceScaleFactor ?? 1, canvas: res.canvas, frames: fr.length, invulnFrom: invStart, invulnTo: invEnd, toggles, periods, maxCyclesIn1s, dimCount: dimFrames.length, brightCount: brightFrames.length, dimContrast: +dimContrast.toFixed(1), dimMinContrast: +dimMinContrast.toFixed(1), brightContrast: +brightContrast.toFixed(1), dimBodyMaxAvg: +(dimFrames.reduce((a, f) => a + f.bodyMax, 0) / Math.max(1, dimFrames.length)).toFixed(1), brightBodyMaxAvg: +(brightFrames.reduce((a, f) => a + f.bodyMax, 0) / Math.max(1, brightFrames.length)).toFixed(1), dimBrightPxAvg: +(dimFrames.reduce((a, f) => a + f.brightPx, 0) / Math.max(1, dimFrames.length)).toFixed(1), brightBrightPxAvg: +(brightFrames.reduce((a, f) => a + f.brightPx, 0) / Math.max(1, brightFrames.length)).toFixed(1), posStable, afterInvulnFirst5: afterInvuln, pageErrors: errors.slice(0, 3) };
  check(`[${name}] 피격 직후 무적 90f 시작·90f 내 소진(무적 시간 불변)`, invStart >= 88 && invStart <= 90 && invEnd === 0, { invStart, invEnd, frames: fr.length });
  check(`[${name}] 무적 토글 12f = 24f 주기(2.5Hz <3Hz), 1초 창 최대 왕복 ≤3`, periods.length > 0 && periods.every((p) => p === 12) && maxCyclesIn1s <= 3, { toggles, periods, maxCyclesIn1s });
  check(`[${name}] 어두운 위상(alpha 0.55)도 배경 대비 판독 가능(평균 Δ≥12gray·최소 Δ≥8gray·밝은 픽셀 유지)`, dimContrast >= 12 && dimMinContrast >= 8 && data.dimBrightPxAvg > 0, { dimContrast: data.dimContrast, dimMinContrast: data.dimMinContrast, dimBodyMaxAvg: data.dimBodyMaxAvg, dimBrightPxAvg: data.dimBrightPxAvg });
  check(`[${name}] 밝은 위상 대비 > 어두운 위상 대비·위치 고정·무적 종료 후 상시 표시`, brightContrast > dimContrast && posStable && afterInvuln.every((f) => !f.dim && f.invuln === 0), { brightContrast: data.brightContrast, dimContrast: data.dimContrast, posStable, afterInvuln: afterInvuln.map((f) => ({ invuln: f.invuln, dim: f.dim, bodyMean: f.bodyMean })) });
  check(`[${name}] 콘솔·페이지 오류 0`, errors.length === 0, errors.slice(0, 3));
  // 위상별 캔버스 스크린샷(밝은/어두운 위상) 저장
  for (const phase of ['dim', 'bright']) {
    const url = res.snaps?.[phase];
    if (typeof url === 'string' && url.startsWith('data:image/png;base64,')) writeFileSync(join(OUT, `${name}-${phase}.png`), Buffer.from(url.slice('data:image/png;base64,'.length), 'base64'));
  }
  try { await page.screenshot({ path: join(OUT, `${name}-page.png`) }); } catch { /* noop */ }
  report[name] = data;
  await context.close();
  return { name, res, errors };
}

try {
  await runCase('pc-1280', { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
  await runCase('mobile-320', { viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
} catch (e) {
  report.error = String(e?.stack ?? e);
  check('QA 실행 완료', false, String(e?.message ?? e));
} finally {
  report.updatedAt = new Date().toISOString();
  report.passed = passed; report.failed = failed;
  writeFileSync(join(OUT, 'result.json'), JSON.stringify(report, null, 2));
  await browser.close();
  server.close();
}
console.log(`\n${failed === 0 ? '✓' : '✗'} invulnReadabilityQa 통과 ${passed} / 실패 ${failed}`);
if (failed > 0) process.exit(1);
