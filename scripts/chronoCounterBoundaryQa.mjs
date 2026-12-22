/**
 * CMD-20261222-006 P0-B — 크로노 반격 기회 동기 단일 소비(중복 적중) 격리 QA.
 *
 * 검증(가상 rAF, 60/120/144Hz 페이서 60스텝/s):
 * - 같은 프레임 Space 2회 / Space+버튼 동시 / 포인터 연속 터치 / 자동 반복(repeat)·held·keyup / 키보드+버튼
 * - 정상·완벽 반격 각각 1회 적중, 피해량(보스 HP -4)·보스Hits 일치, 다음 턴 정상 적중, 시간 초과(miss) 경계
 * - 일시정지·복귀 경계, 승리 경계(중복 승리 SFX·타이머·저장 0), 재시작(Enter) 경계
 * - 잘못된 입력(보스 턴·인트로·이동키·keyup만)은 기회를 소비하지 않음
 * - 나머지 4보스 동일 입력 회귀(1회만 소비)
 * - 과거 기록 소급 수정 없음(로컬 QA는 저장 요청 수만 계수, 운영 DB 요청 0으로 차단)
 *
 * 실행: QA_OUT=docs/data/chrono-counter-20261222 node scripts/chronoCounterConsumeQa.mjs
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4491);
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'chrono-counter-boundary-20261222');
const ROOT = process.env.QA_DIST ?? join(process.cwd(), 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
const CARD = { chrono: '크로노', gearknight: '기어 나이트', void: '보이드', mirror: '미러', glitch: '글리치' };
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

const report = { startedAt: new Date().toISOString(), mode: 'virtual rAF mock · local dist · DB requests blocked/counted', cases: {}, checks: [] };
let passed = 0; let failed = 0;
function check(name, ok, detail) {
  if (ok) passed += 1; else failed += 1;
  report.checks.push({ name, ok, ...(detail === undefined ? {} : { detail }) });
  console.log(`${ok ? '✓' : '✗'} ${name}${ok || detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 280)}`}`);
}

const server = await startServer();
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
await mkdir(OUT, { recursive: true });

async function withBattle(boss, hz, fn, opts = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = []; const dbRequests = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Supabase environment variables are not configured/.test(m.text())) errors.push(m.text().slice(0, 200)); });
  await page.route('**/rest/v1/**', (route) => { dbRequests.push(`${route.request().method()} ${route.request().url()}`); route.abort(); });
  await page.addInitScript(() => {
    if (!window.__keepAudio) { try { /* audio kept for SFX count */ } catch { /* noop */ } }
    // 오디오 노드 생성 횟수 계측(음질 청취 아님) — 중복 SFX 검출용
    const patchAudio = () => {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC || AC.prototype.__patched) return;
      AC.prototype.__patched = true;
      window.__audioCounts = { osc: 0, buf: 0, gain: 0, started: 0 };
      const co = AC.prototype.createOscillator; AC.prototype.createOscillator = function () { window.__audioCounts.osc += 1; return co.apply(this, arguments); };
      const cb = AC.prototype.createBufferSource; AC.prototype.createBufferSource = function () { window.__audioCounts.buf += 1; return cb.apply(this, arguments); };
      const cg = AC.prototype.createGain; AC.prototype.createGain = function () { window.__audioCounts.gain += 1; return cg.apply(this, arguments); };
    };
    patchAudio();
    window.__timers = [];
    const st = window.setTimeout; window.setTimeout = function (cb, delay, ...rest) { if (delay === 900) window.__timers.push({ delay, at: performance.now() }); return st.call(this, cb, delay, ...rest); };
    let __a = 0x9e3779b9 >>> 0;
    Math.random = () => { __a = (__a + 0x6d2b79f5) >>> 0; let t = __a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const vt = { hz: 60, vt: 1000, nextId: 1, q: new Map(), errors: [] };
    window.__vt = vt;
    window.requestAnimationFrame = (cb) => { const id = vt.nextId++; vt.q.set(id, cb); return id; };
    window.cancelAnimationFrame = (id) => vt.q.delete(id);
    vitPump(vt, 0);
    function vitPump(v, frames) { v.pump = (n = 1) => { for (let i = 0; i < n; i += 1) { v.vt += 1000 / v.hz; const cbs = [...v.q.values()]; v.q.clear(); for (const cb of cbs) { try { cb(v.vt); } catch (e) { v.errors.push(String(e)); } } } }; if (frames) v.pump(frames); }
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
      if (boss === 'mirror') { const r = window.__mirrorBattle?.read?.(); return r ? { overlay: r.overlay, counterTimer: r.counterTimer, hits: r.hits, bossHits: r.hits, tick: r.clock } : null; }
      if (boss === 'glitch') { const r = window.__glitchBattle?.read?.(); return r ? { overlay: r.overlay, counterTimer: r.counterTimer, hits: r.hits, bossHits: r.hits, tick: r.clock } : null; }
      const c = vt.findScene(); if (!c) return null;
      if (c.engine) return { overlay: c.overlay, tick: c.tick, turn: c.turn, counterTimer: c.counterTimer, bossHits: c.bossHits, bossHp: c.boss ? c.boss.hp : null, floats: c.floats.map((f) => f.text), playerHp: c.playerHp, keys: c.keys.size };
      if (c.gk) return { overlay: c.overlay, tick: c.tick, turn: c.turn, counterTimer: c.counterTimer, bossHits: c.bossHits, bossHp: c.boss ? c.boss.hp : null, floats: c.floats.map((f) => f.text), playerHp: c.playerHp, keys: c.keys.size };
      return { overlay: c.overlay, tick: c.tick, turn: c.turn, counterTimer: c.counterTimer, bossHits: c.bossHits, bossHp: c.boss ? c.boss.hp : null, floats: c.floats.map((f) => f.text), playerHp: c.playerHp, keys: c.keys.size };
    };
    vt.pumpUntil = (boss, pred, maxPumps = 4000) => {
      let n = 0; let s = vt.snap(boss);
      while (s && !pred(s) && n < maxPumps) { vt.pump(1); s = vt.snap(boss); n += 1; }
      return s;
    };
    // React 렌더/effect(overlay ref 동기화)를 기다리기 위해 배치마다 setTimeout(0)으로 양보한다.
    vt.reachPlayerTurn = async (boss) => {
      const max = Math.ceil(2400 * vt.hz / 60); let n = 0;
      while (n < max) {
        vt.pump(Math.min(6, max - n)); n += 6;
        await new Promise((r) => setTimeout(r, 0));
        const s = vt.snap(boss); if (!s) continue;
        if (s.overlay === 'playerTurn') return { ok: true, snap: s };
        if (s.overlay === 'defeat' || s.overlay === 'victory') return { ok: false, snap: s };
      }
      return { ok: false, snap: vt.snap(boss) };
    };
    window.__audioCounts = window.__audioCounts ?? { osc: 0, buf: 0, gain: 0 };
  });
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: /보스 변경/ }).click();
  const card = page.locator('button', { hasText: CARD[boss] }).first();
  await card.scrollIntoViewIfNeeded(); await card.click(); await sleep(120);
  if (opts.difficultyLabel !== null) {
    await page.locator('button', { hasText: opts.difficultyLabel ?? '보통' }).filter({ has: page.locator('span') }).first().click(); await sleep(80);
  }
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: /연습 시작|전투 시작/ }).waitFor({ timeout: 10000 });
  await page.evaluate((h) => { window.__vt.hz = h; window.__vt.vt = 1000; }, hz);
  await page.getByRole('button', { name: /연습 시작|전투 시작/ }).click();
  await sleep(100);
  let res;
  try { res = await fn(page, { dbRequests, errors }); res.pageErrors = errors.slice(0, 3); res.dbRequests = dbRequests.slice(0, 5); } catch (e) { res = { error: String(e?.stack ?? e).slice(0, 600), pageErrors: errors.slice(0, 3), dbRequests: dbRequests.slice(0, 5) }; }
  await context.close();
  return res;
}

const R = report.cases;
const realSleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 공통: page 안에서 900ms 타이머/clearTimeout 계측 래퍼 설치
const installTimerProbe = () => {
  if (window.__timerProbeInstalled) return;
  window.__timerProbeInstalled = true;
  window.__t900 = [];
  const st = window.setTimeout; const ct = window.clearTimeout;
  window.setTimeout = function (cb, delay, ...rest) {
    if (delay === 900) {
      const rec = { fired: false, cleared: false, id: null };
      window.__t900.push(rec);
      const id = st.call(this, () => { rec.fired = true; cb(); }, delay, ...rest);
      rec.id = id; return id;
    }
    return st.call(this, cb, delay, ...rest);
  };
  window.clearTimeout = function (id) { for (const rec of window.__t900) if (rec.id === id) rec.cleared = true; return ct.call(this, id); };
};

// ── ① Space를 계속 누른 상태에서 다음 반격 창이 시작되는 경우 ─────────────────────────────
R.heldAcrossNextTurn_120 = await withBattle('chrono', 120, (page) => page.evaluate(async () => {
  const vt = window.__vt; const snap = () => vt.snap('chrono');
  const reached = await vt.reachPlayerTurn('chrono'); if (!reached.ok) return { error: 'playerTurn not reached', reached };
  const pre = snap();
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', repeat: false }));
  vt.pump(3); const afterHit = snap();
  for (let i = 0; i < 50; i += 1) { await new Promise((r) => setTimeout(r, 20)); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', repeat: true })); vt.pump(1); }
  let s = snap(); let guard = 0; let repeatEvents = 0; let reachedNext = false;
  while (guard < 4000 && s.overlay !== 'playerTurn' && s.overlay !== 'defeat' && s.overlay !== 'victory') {
    vt.pump(2); guard += 1;
    if (guard % 3 === 0) { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', repeat: true })); repeatEvents += 1; }
    if (guard % 6 === 0) await new Promise((r) => setTimeout(r, 0));
    s = snap();
    if (s.overlay === 'playerTurn') { reachedNext = true; break; }
  }
  const atOpen = snap();
  const hitsBeforeRepeat = atOpen.bossHits;
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', repeat: true }));
  vt.pump(1); const afterOpenRepeat = snap();
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
  vt.pump(1);
  const afterKeyup = snap();
  let freshHits = 0;
  if (afterKeyup.overlay === 'playerTurn') {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', repeat: false })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
    vt.pump(2); freshHits = snap().bossHits - afterKeyup.bossHits;
  }
  return { preHits: pre.bossHits, afterHitHits: afterHit.bossHits, afterHitOverlay: afterHit.overlay, reachedNext, guard, repeatEvents, atOpenOverlay: atOpen.overlay, atOpenTimer: atOpen.counterTimer, hitsBeforeRepeat, afterOpenRepeatHits: afterOpenRepeat.bossHits, repeatConsumed: afterOpenRepeat.bossHits - hitsBeforeRepeat, freshHits, errors: vt.errors.slice(0, 2) };
}));

R.heldFromBossTurn_120 = await withBattle('chrono', 120, (page) => page.evaluate(async () => {
  const vt = window.__vt; const snap = () => vt.snap('chrono');
  const start = snap();
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', repeat: false }));
  for (let i = 0; i < 10; i += 1) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', repeat: true }));
  vt.pump(3); const bossTurnAfter = snap();
  let s = bossTurnAfter; let guard = 0; let repeatEvents = 0;
  while (guard < 4000 && s.overlay === 'bossTurn') {
    vt.pump(2); guard += 1;
    if (guard % 3 === 0) { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', repeat: true })); repeatEvents += 1; }
    if (guard % 6 === 0) await new Promise((r) => setTimeout(r, 0));
    s = snap();
  }
  const atOpen = snap(); const hitsBefore = atOpen.bossHits;
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', repeat: true }));
  vt.pump(1); const afterRepeat = snap();
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })); vt.pump(1);
  let freshHits = 0;
  if (snap().overlay === 'playerTurn') { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', repeat: false })); vt.pump(2); freshHits = snap().bossHits - afterRepeat.bossHits; }
  return { startOverlay: start.overlay, bossTurnAfter: { overlay: bossTurnAfter.overlay, hits: bossTurnAfter.bossHits }, guard, repeatEvents, atOpen: { overlay: atOpen.overlay, timer: atOpen.counterTimer, hits: atOpen.bossHits }, repeatConsumed: afterRepeat.bossHits - hitsBefore, freshHits, errors: vt.errors.slice(0, 2) };
}));

// ── ② 반격 직후 재시작 — 이전 900ms 전환 타이머가 남지 않는지 ─────────────────────────────
R.restartAfterCounter_120 = await withBattle('chrono', 120, async (page) => {
  await page.evaluate(installTimerProbe);
  const hit = await page.evaluate(async () => {
    const vt = window.__vt; const snap = () => vt.snap('chrono');
    const reached = await vt.reachPlayerTurn('chrono'); if (!reached.ok) return { error: 'playerTurn not reached', reached };
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', repeat: false }));
    vt.pump(3); const s = snap();
    return { hits: s.bossHits, overlay: s.overlay, timers900: window.__t900.length, timerState: window.__t900.map((t) => ({ fired: t.fired, cleared: t.cleared })) };
  });
  if (hit.error) return { hit };
  await page.locator('button', { hasText: '타이틀로' }).first().click();
  await page.waitForTimeout(150);
  const afterExit = await page.evaluate(() => ({ titleVisible: /Clock Tower/i.test(document.body.innerText), timerState: window.__t900.map((t) => ({ fired: t.fired, cleared: t.cleared })), scene: window.__vt.findScene() ? 'battle' : 'title' }));
  await page.waitForTimeout(1200);
  const afterWait = await page.evaluate(() => ({ timerState: window.__t900.map((t) => ({ fired: t.fired, cleared: t.cleared })), errors: window.__vt.errors.slice(0, 2) }));
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 10000 });
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await page.locator('button', { hasText: '크로노' }).first().click(); await page.waitForTimeout(100);
  await page.locator('button', { hasText: '보통' }).filter({ has: page.locator('span') }).first().click(); await page.waitForTimeout(70);
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 10000 });
  await page.evaluate(() => { window.__vt.hz = 120; window.__vt.vt = 1000; window.__vt.pump(5); });
  const newIntro = await page.evaluate(() => window.__vt.snap('chrono'));
  await page.getByRole('button', { name: '전투 시작' }).click(); await page.waitForTimeout(100);
  const newRun = await page.evaluate(async () => {
    const vt = window.__vt; const snap = () => vt.snap('chrono');
    vt.pump(3); const s0 = snap();
    const reached = await vt.reachPlayerTurn('chrono'); if (!reached.ok) return { error: 'playerTurn not reached after restart', reached };
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', repeat: false })); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', repeat: false }));
    vt.pump(3); const post = snap();
    return { startOverlay: s0.overlay, hits: post.bossHits, overlay: post.overlay, errors: vt.errors.slice(0, 2) };
  });
  return { hit, afterExit, afterWait, newIntro: newIntro ? { overlay: newIntro.overlay, tick: newIntro.tick, hits: newIntro.bossHits } : null, newRun };
});

// ── ③ 키보드·모바일 버튼 연속 입력이 전환 경계에서 겹치는 경우 ───────────────────────────
R.transitionOverlap_120 = await withBattle('chrono', 120, async (page) => page.evaluate(async () => {
  const vt = window.__vt; const snap = () => vt.snap('chrono');
  const btn = () => [...document.querySelectorAll('button')].find((b) => /공격/.test(b.textContent ?? ''));
  const reached = await vt.reachPlayerTurn('chrono'); if (!reached.ok) return { error: 'playerTurn not reached', reached };
  const pre = snap();
  const b = btn(); if (!b) return { error: 'attack button not found' };
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', repeat: false }));
  b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'touch' }));
  vt.pump(2); const afterFirst = snap();
  let spam = 0; let ignoredDuringBoss = 0;
  const spamOnce = () => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', repeat: false })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })); const bb = btn(); if (bb) bb.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'touch' })); spam += 1; };
  for (let i = 0; i < 50; i += 1) { await new Promise((r) => setTimeout(r, 20)); if (snap().overlay === 'bossTurn') { const before = snap().bossHits; spamOnce(); vt.pump(1); if (snap().bossHits !== before) ignoredDuringBoss += 1; } else vt.pump(1); }
  let s = snap(); let guard = 0;
  while (guard < 4000 && s.overlay === 'bossTurn') {
    vt.pump(2); guard += 1;
    if (guard % 4 === 0) { const before = snap().bossHits; spamOnce(); vt.pump(1); if (snap().bossHits !== before) ignoredDuringBoss += 1; }
    if (guard % 6 === 0) await new Promise((r) => setTimeout(r, 0));
    s = snap();
  }
  const atOpen = snap(); const hitsAtOpen = atOpen.bossHits;
  let boundaryHits = 0;
  if (atOpen.overlay === 'playerTurn') {
    spamOnce(); vt.pump(2); boundaryHits = snap().bossHits - hitsAtOpen;
  }
  const afterBoundary = snap();
  for (let i = 0; i < 3; i += 1) spamOnce();
  vt.pump(2); const afterExtra = snap();
  return { preHits: pre.bossHits, afterFirst: { hits: afterFirst.bossHits, overlay: afterFirst.overlay, turn: afterFirst.turn }, ignoredDuringBoss, guard, spamCount: spam, atOpen: { overlay: atOpen.overlay, timer: atOpen.counterTimer, hits: atOpen.bossHits }, boundaryHits, extraHits: afterExtra.bossHits - afterBoundary.bossHits, afterExtraOverlay: afterExtra.overlay, errors: vt.errors.slice(0, 2) };
}));

R.timeoutBoundaryOverlap_120 = await withBattle('chrono', 120, (page) => page.evaluate(async () => {
  const vt = window.__vt; const snap = () => vt.snap('chrono');
  const reached = await vt.reachPlayerTurn('chrono'); if (!reached.ok) return { error: 'playerTurn not reached', reached };
  let s = snap(); let n = 0;
  while (s.overlay === 'playerTurn' && s.counterTimer > 1 && n < 800) { vt.pump(1); s = snap(); n += 1; }
  const before = snap();
  const btn = [...document.querySelectorAll('button')].find((b) => /공격/.test(b.textContent ?? ''));
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', repeat: false }));
  if (btn) btn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'touch' }));
  vt.pump(3); const after = snap();
  return { beforeTimer: before.counterTimer, beforeHits: before.bossHits, hitsDelta: after.bossHits - before.bossHits, overlay: after.overlay, turn: after.turn, missed: after.floats.includes('타이밍 놓침'), errors: vt.errors.slice(0, 2) };
}));

// 판정
{
  const a = R.heldAcrossNextTurn_120; const b = R.heldFromBossTurn_120;
  check('[P0-B 경계 ①-a 120Hz] Space held + 자동 반복이 다음 반격 창 시작 시 자동 소비하지 않음',
    a && !a.error && a.afterHitHits === 1 && a.reachedNext && a.atOpenOverlay === 'playerTurn' && a.repeatConsumed === 0 && a.freshHits === 1 && (a.errors?.length ?? 0) === 0,
    a);
  check('[P0-B 경계 ①-b 120Hz] 보스 턴부터 Space held여도 새 반격 창은 새 입력(repeat 아님)으로만 1회 소비',
    b && !b.error && b.bossTurnAfter.overlay === 'bossTurn' && b.bossTurnAfter.hits === 0 && b.atOpen.overlay === 'playerTurn' && b.repeatConsumed === 0 && b.freshHits === 1 && (b.errors?.length ?? 0) === 0,
    b);
  const r = R.restartAfterCounter_120;
  const t = r && !r.error ? r : null;
  check('[P0-B 경계 ② 120Hz] 반격 직후 타이틀로 이탈 시 900ms 전환 타이머 정리(clear) → 새 전투 인트로 유지·새 전투 2연타 1적중',
    t && t.hit.hits === 1 && t.hit.timers900 === 1 && t.afterExit && t.afterExit.timerState.every((x) => x.cleared) && t.afterWait && t.afterWait.timerState.every((x) => x.cleared) && t.newIntro && t.newIntro.overlay === 'intro' && t.newRun && !t.newRun.error && t.newRun.hits === 1 && t.newRun.overlay === 'bossTurn' && (r.pageErrors?.length ?? 0) === 0,
    t ? { hit: t.hit, afterExit: t.afterExit, afterWait: t.afterWait, newIntro: t.newIntro, newRun: t.newRun } : r);
  const c = R.transitionOverlap_120; const d = R.timeoutBoundaryOverlap_120;
  check('[P0-B 경계 ③ 120Hz] 전환 경계에서 Space+버튼 연속 입력 겹침 → 턴당 1회만 소비·보스 턴 중 적중 0·추가 적중 0',
    c && !c.error && c.afterFirst.hits === 1 && c.ignoredDuringBoss === 0 && c.atOpen.overlay === 'playerTurn' && c.atOpen.hits === 1 && c.boundaryHits === 1 && c.extraHits === 0 && (c.errors?.length ?? 0) === 0,
    c);
  check('[P0-B 경계 ③-b 120Hz] 타임아웃 직전 같은 프레임 Space+버튼 → 1적중·타이밍 놓침과 충돌 없음',
    d && !d.error && d.beforeTimer === 1 && d.hitsDelta === 1 && d.overlay === 'bossTurn' && !d.missed && (d.errors?.length ?? 0) === 0,
    d);
}

report.updatedAt = new Date().toISOString();
report.passed = passed; report.failed = failed;
writeFileSync(join(OUT, 'result.json'), JSON.stringify(report, null, 2));
await browser.close();
server.close();
console.log(`\n${failed === 0 ? '✓' : '✗'} chronoCounterBoundaryQa 통과 ${passed} / 실패 ${failed}`);
if (failed > 0) process.exit(1);
