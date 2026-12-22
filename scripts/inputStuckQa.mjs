/**
 * CMD-20261222-006 P1-A — 크로노/기어/보이드 입력 고착 수정 격리 QA.
 *
 * 검증(가상 rAF 페이서 60스텝/s):
 * - blur 동안 키를 누른 채 창 밖에서 놓침(keyup 소실) → keys 0·이동 정지, 복귀 후 새 입력부터만 이동
 * - visibilitychange hidden → 일시정지·잔여 입력 0, visible만으로 자동 재개 안 함(계속하기 후 새 입력부터만 이동)
 * - 이동 감도 2.6px/게임스텝 유지(60=120Hz), 복합 키(좌+우/좌+조이스틱) 잔여 0
 * - 가로 잠금·복귀(모바일), 터치 조이스틱 pointercancel/lostpointercapture 후 0·정지
 * - 타이틀↔전투 왕복(dispose) 후 잔여 입력 0·블러/가시성 리스너 누수 0·재시도 후 정상
 * - 재시작(다시 도전) 후 잔여 입력 0(크로노 패배→다시 도전)
 * - 기존 Mirror/Glitch blur clear-input 회귀
 *
 * 실행: QA_OUT=docs/data/input-stuck-20261222 node scripts/inputStuckQa.mjs
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4501);
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'input-stuck-20261222');
const ROOT = process.env.QA_DIST ?? join(process.cwd(), 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
const CARD = { chrono: '크로노', gearknight: '기어 나이트', void: '보이드', mirror: '미러', glitch: '글리치' };
const BOSSES3 = ['chrono', 'gearknight', 'void'];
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

const report = { startedAt: new Date().toISOString(), mode: 'virtual rAF mock · local dist', cases: {}, checks: [] };
let passed = 0; let failed = 0;
function check(name, ok, detail) {
  if (ok) passed += 1; else failed += 1;
  report.checks.push({ name, ok, ...(detail === undefined ? {} : { detail }) });
  console.log(`${ok ? '✓' : '✗'} ${name}${ok || detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 260)}`}`);
}

const server = await startServer();
const browser = await chromium.launch({ headless: true });
await mkdir(OUT, { recursive: true });

const INIT = () => {
  try { Object.defineProperty(window, 'AudioContext', { configurable: true, value: undefined }); } catch { /* noop */ }
  try { Object.defineProperty(window, 'webkitAudioContext', { configurable: true, value: undefined }); } catch { /* noop */ }
  // 리스너 등록/해제 계수(누수 확인용)
  window.__listeners = { added: {}, removed: {} };
  const TRACK = new Set(['blur', 'visibilitychange', 'pointercancel', 'lostpointercapture', 'pagehide', 'keydown', 'keyup']);
  for (const [target, name] of [[window, 'window'], [document, 'document']]) {
    const add = target.addEventListener.bind(target); const rem = target.removeEventListener.bind(target);
    target.addEventListener = function (type, listener, opts) { const key = `${name}:${type}`; if (TRACK.has(type)) window.__listeners.added[key] = (window.__listeners.added[key] ?? 0) + 1; return add(type, listener, opts); };
    target.removeEventListener = function (type, listener, opts) { const key = `${name}:${type}`; if (TRACK.has(type)) window.__listeners.removed[key] = (window.__listeners.removed[key] ?? 0) + 1; return rem(type, listener, opts); };
  }
  let __a = 0x9e3779b9 >>> 0;
  Math.random = () => { __a = (__a + 0x6d2b79f5) >>> 0; let t = __a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const vt = { hz: 60, vt: 1000, nextId: 1, q: new Map(), errors: [] };
  window.__vt = vt;
  window.requestAnimationFrame = (cb) => { const id = vt.nextId++; vt.q.set(id, cb); return id; };
  window.cancelAnimationFrame = (id) => vt.q.delete(id);
  vt.pump = (n = 1) => { for (let i = 0; i < n; i += 1) { vt.vt += 1000 / vt.hz; const cbs = [...vt.q.values()]; vt.q.clear(); for (const cb of cbs) { try { cb(vt.vt); } catch (e) { vt.errors.push(String(e)); } } } };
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
  vt.snap = (boss) => {
    if (boss === 'mirror') { const r = window.__mirrorBattle?.read?.(); return r ? { overlay: r.overlay, px: +r.px.toFixed(2), py: +r.py.toFixed(2), keys: r.keys, joystick: r.joystick ?? null, tick: r.clock } : null; }
    if (boss === 'glitch') { const r = window.__glitchBattle?.read?.(); return r ? { overlay: r.overlay, px: +r.px.toFixed(2), py: +r.py.toFixed(2), keys: r.keys, joystick: r.joystick ?? null, tick: r.clock } : null; }
    const c = vt.findScene(); if (!c) return null;
    return { overlay: c.overlay, tick: c.tick, px: +c.player.x.toFixed(2), py: +c.player.y.toFixed(2), keys: c.keys.size, keyList: [...c.keys], joystick: { x: +c.joystick.x.toFixed(3), y: +c.joystick.y.toFixed(3) } };
  };
  vt.pumpSteps = (boss, steps) => {
    for (let s = 0; s < steps; s += 1) { let prev = vt.snap(boss)?.tick ?? 0; for (let g = 0; g < 20; g += 1) { vt.pump(1); const now = vt.snap(boss)?.tick ?? 0; if (now !== prev) break; } }
  };
  vt.setHidden = (hidden) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') });
    document.dispatchEvent(new Event('visibilitychange'));
  };
};

async function openBattle(page, boss, { hz = 60, label = '보통', mobile = false } = {}) {
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: /보스 변경/ }).click();
  const card = page.locator('button', { hasText: CARD[boss] }).first();
  await card.scrollIntoViewIfNeeded(); await card.click(); await sleep(120);
  await page.locator('button', { hasText: label }).filter({ has: page.locator('span') }).first().click(); await sleep(80);
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: /연습 시작|전투 시작/ }).waitFor({ timeout: 10000 });
  await page.evaluate((h) => { window.__vt.hz = h; window.__vt.vt = 1000; }, hz);
  await page.getByRole('button', { name: /연습 시작|전투 시작/ }).click();
  await sleep(120);
}
async function startNewBattle(page, boss, { hz = 60 } = {}) {
  await openBattle(page, boss, { hz });
}

async function withBattle(boss, { hz = 60, mobile = false } = {}, fn) {
  const context = mobile
    ? await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
    : await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Supabase environment variables are not configured/.test(m.text())) errors.push(m.text().slice(0, 200)); });
  await page.addInitScript(INIT);
  await openBattle(page, boss, { hz, mobile });
  let res;
  try { res = await fn(page, { boss, hz, mobile, errors }); res.pageErrors = errors.slice(0, 3); } catch (e) { res = { error: String(e?.stack ?? e).slice(0, 500), pageErrors: errors.slice(0, 3) }; }
  await context.close();
  return res;
}

const R = report.cases;

// ── A) blur·hidden·복합 키·감도 (chrono/gearknight/void × 60/120Hz) ─────────────────────────
for (const boss of BOSSES3) {
  for (const hz of [60, 120]) {
    R[`blurHidden_${boss}_${hz}`] = await withBattle(boss, { hz }, (page) => page.evaluate(async ({ boss }) => {
      const vt = window.__vt; const snap = () => vt.snap(boss);
      const kd = (c) => window.dispatchEvent(new KeyboardEvent('keydown', { code: c }));
      const ku = (c) => window.dispatchEvent(new KeyboardEvent('keyup', { code: c }));
      const s0 = snap();
      if (!s0 || s0.overlay !== 'bossTurn') return { error: 'not bossTurn', s0 };
      // 입력 없는 대조군 드리프트(보이드는 중력 변위가 항상 더해진다): 6스텝
      vt.pumpSteps(boss, 6); const driftControl = +(snap().px - s0.px).toFixed(2);
      // 감도: 10스텝 오른쪽 = 26px (2.6px/게임스텝)
      kd('ArrowRight'); vt.pumpSteps(boss, 10); const b = snap(); ku('ArrowRight'); await new Promise((r) => setTimeout(r, 20)); vt.pumpSteps(boss, 1);
      const sensitivity = +(b.px - s0.px).toFixed(2);
      // blur: 키 누른 채 창 밖에서 놓침(keyup 없음)
      kd('ArrowLeft'); kd('ArrowUp'); vt.pumpSteps(boss, 4);
      const c1 = snap();
      window.dispatchEvent(new Event('blur'));
      await new Promise((r) => setTimeout(r, 20));
      const c2 = snap();
      vt.pumpSteps(boss, 6); const c3 = snap();
      // 복귀 후 새 입력부터만 이동
      kd('ArrowLeft'); vt.pumpSteps(boss, 4); const c4 = snap(); ku('ArrowLeft'); await new Promise((r) => setTimeout(r, 20)); vt.pumpSteps(boss, 1); const c5 = snap();
      // hidden: 키 누른 채 탭 숨김 → paused·입력 0, visible만으로 자동 재개 안 함
      kd('ArrowRight'); vt.pumpSteps(boss, 3); const h0 = snap();
      vt.setHidden(true); await new Promise((r) => setTimeout(r, 30));
      const h1 = snap();
      vt.setHidden(false); await new Promise((r) => setTimeout(r, 30)); vt.pumpSteps(boss, 3);
      const h2 = snap();
      return { hz: vt.hz, driftControl, sensitivity, blur: { keysBefore: c1.keys, keysAfter: c1.keys > 0 ? c2.keys : c1.keys, keyList: c2.keyList, joystick: c2.joystick, movedDuringBlur: +(c3.px - c2.px).toFixed(2), keysAfterBlur: c3.keys }, afterNewInput: { dx: +(c4.px - c3.px).toFixed(2), keyList: c3.keyList }, hidden: { beforeOverlay: h0.overlay, pausedOverlay: h1.overlay, keysAtPause: h1.keys, joystickAtPause: h1.joystick, afterVisibleOnlyOverlay: h2.overlay, afterVisibleOnlyDelta: +(h2.px - h1.px).toFixed(2) }, errors: vt.errors.slice(0, 2) };
    }, { boss }));
    const r = R[`blurHidden_${boss}_${hz}`];
    const tol = Math.max(0.05, Math.abs(r?.driftControl ?? 0) + 1.5);
    const blurOk = r && !r.error && r.blur.keysBefore > 0 && r.blur.keysAfter === 0 && r.blur.joystick.x === 0 && r.blur.joystick.y === 0 && Math.abs(r.blur.movedDuringBlur) <= tol && r.afterNewInput.dx < -5;
    if (r && r.driftControl !== undefined) r.blurTolerance = +tol.toFixed(2);
    const hiddenOk = r && !r.error && r.hidden.beforeOverlay === 'bossTurn' && r.hidden.pausedOverlay === 'paused' && r.hidden.keysAtPause === 0 && r.hidden.afterVisibleOnlyOverlay === 'paused' && Math.abs(r.hidden.afterVisibleOnlyDelta) < 0.01;
    check(`[P1-A ${boss} @${hz}Hz] blur 중 잔여 키·조이스틱 0·이동 정지 → 새 입력부터만 이동`, blurOk, r?.blur);
    check(`[P1-A ${boss} @${hz}Hz] hidden → paused·잔여 입력 0·visible만으로 자동 재개 없음`, hiddenOk, r?.hidden);
    check(`[P1-A ${boss} @${hz}Hz] 이동 감도 2.6px/스텝 유지(10스텝 = 26px, 60=120Hz 페이서)`, r && !r.error && Math.abs(r.sensitivity - 26) <= 0.2, { sensitivity: r?.sensitivity });
  }
}

// ── A2) hidden → 계속하기 복귀 후 새 입력부터만 이동 (chrono@120 대표 + 3보스) ─────────────
for (const boss of BOSSES3) {
  R[`resumeAfterHidden_${boss}_120`] = await withBattle(boss, { hz: 120 }, (page) => page.evaluate(async ({ boss }) => {
    const vt = window.__vt; const snap = () => vt.snap(boss);
    const kd = (c) => window.dispatchEvent(new KeyboardEvent('keydown', { code: c }));
    const ku = (c) => window.dispatchEvent(new KeyboardEvent('keyup', { code: c }));
    vt.pumpSteps(boss, 6); const driftControl = +(snap().px - vt.snap(boss).px).toFixed(2);
    kd('ArrowLeft'); vt.pumpSteps(boss, 4);
    vt.setHidden(true); await new Promise((r) => setTimeout(r, 30));
    const paused = snap();
    vt.setHidden(false); await new Promise((r) => setTimeout(r, 30));
    const btn = [...document.querySelectorAll('button')].find((b) => /계속하기/.test(b.textContent ?? ''));
    if (!btn) return { error: 'resume button not found', paused };
    btn.click(); await new Promise((r) => setTimeout(r, 50));
    const resumed = snap();
    vt.pumpSteps(boss, 5); const still = snap();
    kd('ArrowLeft'); vt.pumpSteps(boss, 4); const moved = snap(); ku('ArrowLeft');
    await new Promise((r) => setTimeout(r, 20)); vt.pumpSteps(boss, 1);
    return { driftControl, paused: { overlay: paused.overlay, keys: paused.keys }, resumed: { overlay: resumed.overlay, keys: resumed.keys }, residualMove: +(still.px - resumed.px).toFixed(2), newInputMove: +(moved.px - still.px).toFixed(2), errors: vt.errors.slice(0, 2) };
  }, { boss }));
  const r = R[`resumeAfterHidden_${boss}_120`];
  const tolR = Math.max(0.05, Math.abs(r?.driftControl ?? 0) + 1.5);
  check(`[P1-A ${boss} @120Hz] 계속하기 복귀: 잔여 입력 0·정지 유지, 새 입력부터 이동`, r && !r.error && r.paused.overlay === 'paused' && r.paused.keys === 0 && r.resumed.keys === 0 && Math.abs(r.residualMove) <= tolR && r.newInputMove < -5, r);
}

// ── B) 모바일: 가로 잠금·복귀 + 터치 조이스틱 pointercancel/lostpointercapture ─────────────
for (const boss of BOSSES3) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await page.addInitScript(INIT);
  await openBattle(page, boss, { hz: 120, mobile: true });
  // 가로 잠금: 실제 뷰포트를 844×390으로 회전(matchMedia orientation:landscape + max-height:540) → paused·입력 0·동결
  await page.evaluate(({ boss }) => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight' }));
    window.__vt.pumpSteps(boss, 4);
  }, { boss });
  await page.setViewportSize({ width: 844, height: 390 });
  await sleep(200);
  const g1 = await page.evaluate(({ boss }) => {
    const vt = window.__vt; const s = vt.snap(boss);
    const gate = [...document.querySelectorAll('*')].some((el) => /세로 화면으로 돌려|세로로 돌려/.test(el.textContent ?? ''));
    const t0 = s.tick; vt.pumpSteps(boss, 4); const s2 = vt.snap(boss);
    return { overlay: s.overlay, keys: s.keys, joystick: s.joystick, gate, frozenTicks: s2.tick - t0, frozenDelta: +(s2.px - s.px).toFixed(2), overlayAfter: s2.overlay };
  }, { boss });
  // 세로 복귀 → 기존 정책대로 자동 재개, 잔여 입력 0·정지 유지, 새 입력부터 이동
  await page.setViewportSize({ width: 390, height: 844 });
  await sleep(220);
  const land2 = await page.evaluate(async ({ boss }) => {
    const vt = window.__vt; const snap = () => vt.snap(boss);
    const g3 = snap(); vt.pumpSteps(boss, 5); const g4 = snap();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowLeft' })); vt.pumpSteps(boss, 4); const g5 = snap();
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowLeft' }));
    vt.pumpSteps(boss, 6); const driftControl = Math.abs(+(vt.snap(boss).px - g5.px).toFixed(2)) - (-5); // 참고용
    return { resumed: { overlay: g3.overlay, keys: g3.keys }, residualMove: +(g4.px - g3.px).toFixed(2), newInputMove: +(g5.px - g4.px).toFixed(2), errors: vt.errors.slice(0, 2) };
  }, { boss });
  const land = { ...g1, ...land2, pageErrors: errors.slice(0, 3) };
  report.cases[`mobileLandscape_${boss}`] = land;
  const tolL = boss === 'void' ? 0.6 : 0.05; // 보이드는 중력 상시 변위(입력 없음)
  check(`[P1-A ${boss} 모바일] 가로 잠금 → paused·잔여 입력 0·플레이어 동결, 세로 복귀 자동 재개 후 새 입력부터 이동`, g1.overlay === 'paused' && g1.overlayAfter === 'paused' && g1.keys === 0 && g1.joystick.x === 0 && g1.joystick.y === 0 && g1.gate && Math.abs(g1.frozenDelta) < 0.01 && land2.resumed.overlay === 'bossTurn' && land2.resumed.keys === 0 && Math.abs(land2.residualMove) <= tolL && land2.newInputMove < -5, land);

  // 터치 조이스틱 pointercancel / lostpointercapture (이동키 잔여 없음 확인 후)
  const joyInfo = await page.evaluate(() => {
    const el = [...document.querySelectorAll('div')].find((d) => d.style && d.style.touchAction === 'none');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    window.__joyEl = el;
    return { left: r.left + r.width / 2, top: r.top + r.height / 2, w: r.width };
  });
  const cdp = await context.newCDPSession(page);
  let joy = null;
  if (joyInfo) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: joyInfo.left, y: joyInfo.top }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: joyInfo.left + joyInfo.w * 0.3, y: joyInfo.top }] });
    await sleep(100);
    await page.evaluate(({ boss }) => window.__vt.pumpSteps(boss, 3), { boss });
    const j1 = await page.evaluate(({ boss }) => window.__vt.snap(boss), { boss });
    await page.evaluate(() => { const el = window.__joyEl; el.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: 1, pointerType: 'touch' })); });
    await sleep(60);
    const j2 = await page.evaluate(({ boss }) => window.__vt.snap(boss), { boss });
    await page.evaluate(({ boss }) => window.__vt.pumpSteps(boss, 4), { boss });
    const j3 = await page.evaluate(({ boss }) => window.__vt.snap(boss), { boss });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    await sleep(60);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: joyInfo.left, y: joyInfo.top }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: joyInfo.left + joyInfo.w * 0.3, y: joyInfo.top }] });
    await sleep(80);
    await page.evaluate(({ boss }) => window.__vt.pumpSteps(boss, 2), { boss });
    const j4 = await page.evaluate(({ boss }) => window.__vt.snap(boss), { boss });
    await page.evaluate(() => { const el = window.__joyEl; el.dispatchEvent(new PointerEvent('lostpointercapture', { bubbles: true, pointerId: 2, pointerType: 'touch' })); });
    await sleep(60);
    const j5 = await page.evaluate(({ boss }) => window.__vt.snap(boss), { boss });
    await page.evaluate(({ boss }) => window.__vt.pumpSteps(boss, 4), { boss });
    const j6 = await page.evaluate(({ boss }) => window.__vt.snap(boss), { boss });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    joy = { j1: j1.joystick, j2: j2.joystick, movedAfterCancel: +(j3.px - j2.px).toFixed(2), j4: j4.joystick, j5: j5.joystick, movedAfterLost: +(j6.px - j5.px).toFixed(2), keys: j6.keys };
  }
  check(`[P1-A ${boss} 모바일] 터치 조이스틱 pointercancel·lostpointercapture → 조이스틱 0·이동 정지`, joyInfo && joy && Math.abs(joy.j1.x) > 0.2 && joy.j2.x === 0 && joy.j2.y === 0 && Math.abs(joy.movedAfterCancel) <= 0.05 && Math.abs(joy.j4.x) > 0.2 && joy.j5.x === 0 && Math.abs(joy.movedAfterLost) <= 0.05 && joy.keys === 0, joy);
  report.cases[`joystickCancel_${boss}`] = joy;
  await context.close();
}

// ── C) 타이틀↔전투 3회 왕복(dispose) 입력 0·리스너 누수 0 ────────────────────────────────
{
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await page.addInitScript(INIT);
  await openBattle(page, 'chrono', { hz: 120 });
  const readL = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__listeners)));
  const snapL = async () => {
    const l = await readL(); const out = {};
    for (const k of new Set([...Object.keys(l.added), ...Object.keys(l.removed)])) out[k] = (l.added[k] ?? 0) - (l.removed[k] ?? 0);
    return out;
  };
  const baseline = await snapL();
  const cycles = [];
  for (let i = 0; i < 3; i += 1) {
    await page.evaluate(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight' })); window.__vt.pumpSteps('chrono', 3); });
    await page.getByRole('button', { name: /타이틀로/ }).first().click();
    await sleep(160);
    const atTitle = await snapL();
    const titleVisible = await page.getByRole('button', { name: /보스전 도전/ }).count();
    await page.getByRole('button', { name: /보스전 도전/ }).click();
    await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 8000 });
    await page.evaluate(() => { window.__vt.hz = 120; window.__vt.vt = 1000; });
    await page.getByRole('button', { name: '전투 시작' }).click();
    await sleep(160);
    const reentered = await snapL();
    cycles.push({ atTitle, titleVisible, reentered });
  }
  const last = cycles[cycles.length - 1];
  const leakKeys = ['window:blur', 'document:visibilitychange', 'window:pagehide', 'window:pointercancel', 'window:lostpointercapture'];
  // 전투 언마운트 시: blur/pagehide/pointer×2는 각 1개, visibilitychange는 기존 onVisibility+신규 release 2개가 제거되어
  // 타이틀에서 baseline-1 / -2, 재진입하며 정확히 baseline으로 복귀한다(= 누수 0).
  const leaksPerMount = { 'document:visibilitychange': 2 };
  const leakOk = cycles.every((c) => leakKeys.every((k) => c.reentered[k] === baseline[k] && c.atTitle[k] === baseline[k] - (leaksPerMount[k] ?? 1)));
  check('[P1-A 3보스 공통] 타이틀↔전투 3회 왕복(dispose) 후 blur/hidden/pagehide/pointer 리스너 누수 0', cycles.every((c) => c.titleVisible > 0) && leakOk, { baseline: Object.fromEntries(leakKeys.map((k) => [k, baseline[k]])), cycle3: last });
  // 왕복 후 전투 입력 정상(잔여 입력 0·새 입력부터 이동)
  const reentry = await page.evaluate(async () => {
    const vt = window.__vt; const snap = () => vt.snap('chrono');
    const s0 = snap(); vt.pumpSteps('chrono', 5); const s1 = snap();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowLeft' })); vt.pumpSteps('chrono', 4); const s2 = snap(); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowLeft' }));
    return { startOverlay: s0.overlay, keysAtStart: s0.keys, residualMove: +(s1.px - s0.px).toFixed(2), newInputMove: +(s2.px - s1.px).toFixed(2) };
  });
  check('[P1-A 3보스 공통] 재진입 전투: 잔여 입력 0·새 입력부터만 이동', reentry.startOverlay === 'bossTurn' && reentry.keysAtStart === 0 && Math.abs(reentry.residualMove) < 0.01 && reentry.newInputMove < -5, reentry);
  report.cases.titleRoundTrip = { baseline, cycles, reentry, pageErrors: errors.slice(0, 3) };
  await context.close();
}

// ── D) 재시작(크로노 패배→다시 도전) 후 잔여 입력 0 ──────────────────────────────────────
{
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Supabase environment variables are not configured/.test(m.text())) errors.push(m.text().slice(0, 200)); });
  await page.route('**/rest/v1/**', (route) => route.abort());
  await page.addInitScript(INIT);
  await openBattle(page, 'chrono', { hz: 120, label: '불가능' });
  const defeat = await page.evaluate(async () => {
    const vt = window.__vt; const snap = () => vt.snap('chrono');
    let s = snap(); let g = 0;
    // 패배까지 아이들 진행(최대 6000 게임스텝; 120Hz=2 rAF/스텝)
    while (s.overlay !== 'defeat' && g < 12000) { vt.pump(6); g += 1; if (g % 10 === 0) await new Promise((r) => setTimeout(r, 0)); s = snap(); }
    if (s.overlay !== 'defeat') return { error: 'defeat not reached', overlay: s.overlay, tick: s.tick };
    // 패배 순간 이동키를 누른 상태로 다시 도전
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight' })); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowLeft' }));
    const atDefeat = snap();
    const retry = [...document.querySelectorAll('button')].find((b) => /다시 도전/.test(b.textContent ?? ''));
    if (!retry) return { error: 'retry button not found' };
    retry.click();
    await new Promise((r) => setTimeout(r, 120));
    const afterReset = snap();
    // 인트로에서 Space로 시작(기존 키 없음 확인) → 잔여 입력 없이 정지
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
    await new Promise((r) => setTimeout(r, 80));
    const started = snap();
    vt.pumpSteps('chrono', 6); const still = snap();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowLeft' })); vt.pumpSteps('chrono', 4); const moved = snap(); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowLeft' }));
    return { atDefeat: { overlay: atDefeat.overlay, keys: atDefeat.keys }, afterReset: { overlay: afterReset.overlay, keys: afterReset.keys, px: afterReset.px }, started: { overlay: started.overlay, keys: started.keys }, residualMove: +(still.px - started.px).toFixed(2), newInputMove: +(moved.px - still.px).toFixed(2) };
  });
  check('[P1-A chrono] 패배→다시 도전(재시작): 잔여 입력 0·정지, 새 입력부터 이동', defeat && !defeat.error && defeat.afterReset.overlay === 'intro' && defeat.afterReset.keys === 0 && defeat.started.keys === 0 && Math.abs(defeat.residualMove) < 0.01 && defeat.newInputMove < -5, defeat);
  report.cases.restartChrono = { ...defeat, pageErrors: errors.slice(0, 3) };
  await context.close();
}

// ── E) 기존 Mirror/Glitch blur clear-input 회귀 ──────────────────────────────────────────
for (const boss of (process.env.QA_EXTRA_BOSSES ?? 'mirror,glitch').split(',')) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await page.addInitScript(INIT);
  await openBattle(page, boss, { hz: 120 });
  const reg = await page.evaluate(async ({ boss }) => {
    const vt = window.__vt; const snap = () => vt.snap(boss);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight' })); vt.pumpSteps(boss, 4);
    const pre = snap();
    window.dispatchEvent(new Event('blur')); await new Promise((r) => setTimeout(r, 20));
    const post = snap();
    vt.pumpSteps(boss, 4); const still = snap();
    return { pre: { keys: pre.keys, px: pre.px }, postKeys: post.keys, movedAfterBlur: +(still.px - post.px).toFixed(2), errors: vt.errors.slice(0, 2) };
  }, { boss });
  check(`[P1-A 회귀 ${boss}] 기존 blur clear-input 유지(잔여 키 0·이동 정지)`, reg && !reg.error && reg.pre.keys > 0 && reg.postKeys === 0 && Math.abs(reg.movedAfterBlur) < 0.01, reg);
  report.cases[`regression_${boss}`] = { ...reg, pageErrors: errors.slice(0, 3) };
  await context.close();
}

report.updatedAt = new Date().toISOString();
report.passed = passed; report.failed = failed;
writeFileSync(join(OUT, 'result.json'), JSON.stringify(report, null, 2));
await browser.close();
server.close();
console.log(`\n${failed === 0 ? '✓' : '✗'} inputStuckQa 통과 ${passed} / 실패 ${failed}`);
if (failed > 0) process.exit(1);
