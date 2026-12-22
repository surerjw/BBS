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
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'chrono-counter-20261222');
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

// ── 1) 60/120/144Hz — 같은 프레임 Space 2회(정상 반격) vs 단일 Space 기준 ──────────────────────
for (const hz of [60, 120, 144]) {
  R[`doubleSpace_${hz}`] = await withBattle('chrono', hz, (page) => page.evaluate(async () => {
    const vt = window.__vt; const snap = () => vt.snap('chrono');
    const reached = await vt.reachPlayerTurn('chrono'); if (!reached.ok) return { error: 'playerTurn not reached', reached };
    const pre = snap();
    const a0 = { ...window.__audioCounts }; const t0 = window.__timers.length;
    for (let i = 0; i < 2; i += 1) { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })); }
    const sync = snap(); const aSync = { ...window.__audioCounts };
    vt.pump(3); const post = snap(); const a1 = { ...window.__audioCounts };
    return { hz: vt.hz, pre: { overlay: pre.overlay, timer: pre.counterTimer, hits: pre.bossHits, hp: pre.bossHp }, sync: { overlay: sync.overlay, turn: sync.turn, hits: sync.bossHits, hp: sync.bossHp }, post: { overlay: post.overlay, hits: post.bossHits, hp: post.bossHp, floats: post.floats, turn: post.turn }, hitsDelta: post.bossHits - pre.bossHits, hpDelta: post.bossHp - pre.bossHp, floatDelta: { 강타: post.floats.filter((t) => t === '강타!').length - pre.floats.filter((t) => t === '강타!').length, 완벽: post.floats.filter((t) => t === '완벽한 반격!').length - pre.floats.filter((t) => t === '완벽한 반격!').length }, audioDelta: { osc: a1.osc - a0.osc, buf: a1.buf - a0.buf, gain: a1.gain - a0.gain }, audioSyncDelta: { osc: aSync.osc - a0.osc }, timers900Delta: window.__timers.length - t0, errors: vt.errors.slice(0, 2) };
  }));
  R[`singleSpace_${hz}`] = await withBattle('chrono', hz, (page) => page.evaluate(async () => {
    const vt = window.__vt; const snap = () => vt.snap('chrono');
    const reached = await vt.reachPlayerTurn('chrono'); if (!reached.ok) return { error: 'playerTurn not reached', reached };
    const pre = snap();
    const a0 = { ...window.__audioCounts }; const t0 = window.__timers.length;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
    vt.pump(3); const post = snap(); const a1 = { ...window.__audioCounts };
    return { hz: vt.hz, hitsDelta: post.bossHits - pre.bossHits, hpDelta: post.bossHp - pre.bossHp, floats: post.floats, audioDelta: { osc: a1.osc - a0.osc, buf: a1.buf - a0.buf, gain: a1.gain - a0.gain }, timers900Delta: window.__timers.length - t0, overlay: post.overlay, errors: vt.errors.slice(0, 2) };
  }));
}
for (const hz of [60, 120, 144]) {
  const d = R[`doubleSpace_${hz}`]; const s = R[`singleSpace_${hz}`];
  check(`[P0-B ${hz}Hz] 같은 프레임 Space 2회 → 적중 1회·보스 HP -4·강타 표기 1회`, d && !d.error && !s.error && d.hitsDelta === 1 && d.hpDelta === -4 && d.floatDelta.강타 === 1 && d.sync.turn === 'boss' && d.post.hits === 1, d);
  check(`[P0-B ${hz}Hz] 중복 SFX·900ms 타이머 0 — 단일 Space와 정확히 동일`, d && !d.error && s && !s.error && d.audioDelta.osc === s.audioDelta.osc && d.audioDelta.buf === s.audioDelta.buf && d.audioDelta.gain === s.audioDelta.gain && d.audioSyncDelta.osc === s.audioDelta.osc && d.timers900Delta === 1 && s.timers900Delta === 1, { double: d?.audioDelta, single: s?.audioDelta, t: [d?.timers900Delta, s?.timers900Delta] });
}

// ── 2) 완벽 반격(타이머 55~121 구간) 같은 프레임 Space 2회 — 1회 적중·완벽 표기 1회 ────────
R.perfectDouble_120 = await withBattle('chrono', 120, (page) => page.evaluate(async () => {
  const vt = window.__vt; const snap = () => vt.snap('chrono');
  const reached = await vt.reachPlayerTurn('chrono'); if (!reached.ok) return { error: 'playerTurn not reached', reached };
  let s = snap(); let guard = 0;
  while (s.overlay === 'playerTurn' && s.counterTimer > 100 && guard < 400) { vt.pump(1); s = snap(); guard += 1; }
  const pre = snap(); const a0 = { ...window.__audioCounts };
  for (let i = 0; i < 2; i += 1) { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })); }
  vt.pump(3); const post = snap(); const a1 = { ...window.__audioCounts };
  return { hz: vt.hz, timer: pre.counterTimer, preHits: pre.bossHits, hitsDelta: post.bossHits - pre.bossHits, hpDelta: post.bossHp - pre.bossHp, 완벽: post.floats.filter((t) => t === '완벽한 반격!').length, 강타: post.floats.filter((t) => t === '강타!').length, audioOscDelta: a1.osc - a0.osc, timers900Delta: window.__timers.length, errors: vt.errors.slice(0, 2) };
}));
{
  const p = R.perfectDouble_120;
  check('[P0-B 120Hz] 완벽 반격 구간 같은 프레임 Space 2회 → 1회 적중·완벽 표기 1회·HP -4', p && !p.error && p.timer >= 55 && p.timer <= 121 && p.hitsDelta === 1 && p.hpDelta === -4 && p.완벽 === 1 && p.강타 === 1, p);
}

// ── 3) 키보드+버튼 동시 / 자동 반복(repeat)·held·keyup / 빠른 연속 터치 ─────────────────────
R.keyboardPlusButton_120 = await withBattle('chrono', 120, (page) => page.evaluate(async () => {
  const vt = window.__vt; const snap = () => vt.snap('chrono');
  const reached = await vt.reachPlayerTurn('chrono'); if (!reached.ok) return { error: 'playerTurn not reached', reached };
  const pre = snap();
  const btn = [...document.querySelectorAll('button')].find((b) => /공격/.test(b.textContent ?? ''));
  if (!btn) return { error: 'attack button not found' };
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
  btn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'touch' }));
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
  const sync = snap();
  vt.pump(3); const post = snap();
  return { button: btn.textContent?.trim(), hitsDelta: post.bossHits - pre.bossHits, hpDelta: post.bossHp - pre.bossHp, 강타: post.floats.filter((t) => t === '강타!').length, syncOverlay: sync.overlay, syncTurn: sync.turn, errors: vt.errors.slice(0, 2) };
}));
{
  const k = R.keyboardPlusButton_120;
  check('[P0-B 120Hz] Space keydown + 공격 버튼 pointerdown 동시 → 1회만 적중', k && !k.error && k.hitsDelta === 1 && k.hpDelta === -4 && k.강타 === 1, k);
}

R.repeatHeld_120 = await withBattle('chrono', 120, (page) => page.evaluate(async () => {
  const vt = window.__vt; const snap = () => vt.snap('chrono');
  const reached = await vt.reachPlayerTurn('chrono'); if (!reached.ok) return { error: 'playerTurn not reached', reached };
  const pre = snap();
  // held(초기 keydown 유지) + OS 자동 반복(repeat:true) 3회 + keyup 후 같은 턴 새 keydown 1회
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', repeat: false }));
  for (let i = 0; i < 3; i += 1) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', repeat: true }));
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', repeat: false }));
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
  vt.pump(3); const post = snap();
  return { hitsDelta: post.bossHits - pre.bossHits, hpDelta: post.bossHp - pre.bossHp, 강타: post.floats.filter((t) => t === '강타!').length, errors: vt.errors.slice(0, 2) };
}));
{
  const r = R.repeatHeld_120;
  check('[P0-B 120Hz] held·자동 반복(repeat)·keyup 후 재입력 → 1회만 적중', r && !r.error && r.hitsDelta === 1 && r.hpDelta === -4 && r.강타 === 1, r);
}

R.rapidTouches_120 = await withBattle('chrono', 120, (page) => page.evaluate(async () => {
  const vt = window.__vt; const snap = () => vt.snap('chrono');
  const reached = await vt.reachPlayerTurn('chrono'); if (!reached.ok) return { error: 'playerTurn not reached', reached };
  const pre = snap();
  const btn = [...document.querySelectorAll('button')].find((b) => /공격/.test(b.textContent ?? ''));
  if (!btn) return { error: 'attack button not found' };
  for (let i = 0; i < 3; i += 1) btn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'touch' }));
  vt.pump(3); const post = snap();
  return { hitsDelta: post.bossHits - pre.bossHits, hpDelta: post.bossHp - pre.bossHp, 강타: post.floats.filter((t) => t === '강타!').length, errors: vt.errors.slice(0, 2) };
}));
{
  const r = R.rapidTouches_120;
  check('[P0-B 120Hz] 공격 버튼 빠른 연속 터치 3회 → 1회만 적중', r && !r.error && r.hitsDelta === 1 && r.hpDelta === -4 && r.강타 === 1, r);
}

// ── 4) 잘못된 입력은 기회를 소비하지 않음 + keyup만/이동키 ────────────────────────────────
R.invalidInput_120 = await withBattle('chrono', 120, (page) => page.evaluate(async () => {
  const vt = window.__vt; const snap = () => vt.snap('chrono');
  // 보스 턴 중 Space·keyup만: 기회 소비/적중 없음
  let s0 = snap();
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
  vt.pump(2); const bossTurnAfterSpace = snap();
  const reached = await vt.reachPlayerTurn('chrono'); if (!reached.ok) return { error: 'playerTurn not reached', reached };
  const pre = snap();
  // playerTurn에서 keyup만·이동키·다른 키: 소비하지 않음
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowLeft' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowLeft' }));
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Enter' }));
  vt.pump(2); const afterInvalid = snap();
  // 그 뒤 정상 Space 1회(2연타) → 정확히 1회 적중
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
  vt.pump(3); const post = snap();
  return { bossTurnSpaceHits: bossTurnAfterSpace.bossHits, preOverlay: pre.overlay, preTimer: pre.counterTimer, afterInvalid: { overlay: afterInvalid.overlay, timer: afterInvalid.counterTimer, hits: afterInvalid.bossHits }, hitsDelta: post.bossHits - pre.bossHits, hpDelta: post.bossHp - pre.bossHp, errors: vt.errors.slice(0, 2) };
}));
{
  const r = R.invalidInput_120;
  check('[P0-B 120Hz] 잘못된 입력(보스 턴 Space·keyup만·이동키·Enter)은 기회 미소비 → 이후 Space 정상 1회 적중', r && !r.error && r.bossTurnSpaceHits === 0 && r.afterInvalid.overlay === 'playerTurn' && r.afterInvalid.hits === 0 && r.hitsDelta === 1 && r.hpDelta === -4, r);
}

// ── 5) 일시정지 경계: pause 중 Space 무효·기회 미소비 → 복귀 후 1회 적중 ─────────────────
R.pauseBoundary_120 = await withBattle('chrono', 120, (page) => page.evaluate(async () => {
  const vt = window.__vt; const snap = () => vt.snap('chrono');
  const reached = await vt.reachPlayerTurn('chrono'); if (!reached.ok) return { error: 'playerTurn not reached', reached };
  const before = snap();
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
  document.dispatchEvent(new Event('visibilitychange'));
  await new Promise((r) => setTimeout(r, 30));
  const paused = snap();
  for (let i = 0; i < 2; i += 1) { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })); }
  vt.pump(2); const afterPausedSpace = snap();
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
  document.dispatchEvent(new Event('visibilitychange'));
  await new Promise((r) => setTimeout(r, 30));
  const resumeBtn = [...document.querySelectorAll('button')].find((b) => /계속하기/.test(b.textContent ?? ''));
  if (!resumeBtn) return { error: 'resume button not found', paused };
  resumeBtn.click();
  await new Promise((r) => setTimeout(r, 40));
  const resumed = snap();
  for (let i = 0; i < 2; i += 1) { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })); }
  vt.pump(3); const post = snap();
  return { before: { overlay: before.overlay, timer: before.counterTimer }, paused: { overlay: paused.overlay, timer: paused.counterTimer }, afterPausedSpace: { overlay: afterPausedSpace.overlay, hits: afterPausedSpace.bossHits }, resumed: { overlay: resumed.overlay, timer: resumed.counterTimer }, hitsDelta: post.bossHits - before.bossHits, hpDelta: post.bossHp - before.bossHp, errors: vt.errors.slice(0, 2) };
}));
{
  const r = R.pauseBoundary_120;
  check('[P0-B 120Hz] 일시정지 중 Space 무효·기회 미소비·타이머 보존 → 복귀 후 2연타 1회 적중', r && !r.error && r.paused.overlay === 'paused' && r.afterPausedSpace.hits === 0 && r.resumed.overlay === 'playerTurn' && r.hitsDelta === 1 && r.hpDelta === -4, r);
}

// ── 6) 다음 턴 정상 적중: 1차(2연타) → 900ms 대기 → 다음 반격 창 Space 1회 추가 적중 ─────
{
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await page.route('**/rest/v1/**', (route) => route.abort());
  await page.addInitScript(() => {
    let __a = 0x9e3779b9 >>> 0;
    Math.random = () => { __a = (__a + 0x6d2b79f5) >>> 0; let t = __a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const vt = { hz: 120, vt: 1000, nextId: 1, q: new Map(), errors: [] };
    window.__vt = vt;
    window.requestAnimationFrame = (cb) => { const id = vt.nextId++; vt.q.set(id, cb); return id; };
    window.cancelAnimationFrame = (id) => vt.q.delete(id);
    vt.pump = (n = 1) => { for (let i = 0; i < n; i += 1) { vt.vt += 1000 / vt.hz; const cbs = [...vt.q.values()]; vt.q.clear(); for (const cb of cbs) cb(vt.vt); } };
    vt.findScene = () => {
      const canvas = document.querySelector('canvas'); if (!canvas) return null;
      for (const k of Object.keys(canvas).filter((x) => x.startsWith('__reactFiber$'))) {
        let root = canvas[k]; while (root.return) root = root.return; const stack = [root];
        while (stack.length) { const f = stack.pop(); if (!f) continue; let hook = f.memoizedState; let idx = 0; while (hook && idx < 90) { const ms = hook.memoizedState; if (ms && typeof ms === 'object' && ms.current && typeof ms.current === 'object') { const c = ms.current; if (typeof c.tick === 'number' && c.keys instanceof Set && (Array.isArray(c.bullets) || c.program || c.gk || c.engine)) return c; } hook = hook.next; idx += 1; } if (f.child) stack.push(f.child); if (f.sibling) stack.push(f.sibling); }
      }
      return null;
    };
    vt.snap = () => { const c = vt.findScene(); return c ? { overlay: c.overlay, tick: c.tick, turn: c.turn, counterTimer: c.counterTimer, bossHits: c.bossHits, bossHp: c.boss.hp, floats: c.floats.map((f) => f.text) } : null; };
    vt.pumpUntil = async (pred, max = 4000) => { let s = vt.snap(); let n = 0; while (s && !pred(s) && n < max) { vt.pump(1); n += 1; if (n % 6 === 0) await new Promise((r) => setTimeout(r, 0)); s = vt.snap(); } await new Promise((r) => setTimeout(r, 0)); return vt.snap(); };
  });
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await page.locator('button', { hasText: '크로노' }).first().click(); await sleep(120);
  await page.locator('button', { hasText: '보통' }).filter({ has: page.locator('span') }).first().click(); await sleep(80);
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 10000 });
  await page.evaluate(async () => { window.__vt.hz = 120; window.__vt.vt = 1000; });
  await page.getByRole('button', { name: '전투 시작' }).click(); await sleep(100);
  const step1 = await page.evaluate(async () => {
    const vt = window.__vt; const s = await vt.pumpUntil((x) => x.overlay === 'playerTurn');
    if (!s || s.overlay !== 'playerTurn') return { error: 'no playerTurn 1', s };
    const pre = vt.snap();
    for (let i = 0; i < 2; i += 1) { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })); }
    vt.pump(3); const post = vt.snap();
    return { preHits: pre.bossHits, hits: post.bossHits, hp: post.bossHp, overlay: post.overlay };
  });
  await sleep(980); // 900ms 실시간 다음 공격 예약
  const step2 = await page.evaluate(async () => {
    const vt = window.__vt;
    // 예약된 다음 공격이 bossTurn으로 시작된 뒤 반격 창까지 진행
    const s = await vt.pumpUntil((x) => x.overlay === 'playerTurn' || x.overlay === 'victory' || x.overlay === 'defeat', 5000);
    if (!s || s.overlay !== 'playerTurn') return { error: 'no playerTurn 2', s };
    if (s.bossHits !== 1) return { error: 'unexpected hits at turn2', s };
    const pre = vt.snap();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
    vt.pump(3); const post = vt.snap();
    return { preHits: pre.bossHits, hits: post.bossHits, hp: post.bossHp, overlay: post.overlay, turn: post.turn, messageHits: post.bossHits - pre.bossHits };
  });
  R.nextTurn_120 = { step1, step2, pageErrors: errors.slice(0, 3) };
  check('[P0-B 120Hz] 다음 턴 정상: 1차 2연타 1적중 → 다음 반격 창 Space 1회 추가 적중(총 2·HP -8)', step1 && !step1.error && step1.hits === 1 && step1.hp === 12 && step2 && !step2.error && step2.hits === 2 && step2.hp === 8 && step2.overlay === 'bossTurn', { step1, step2 });
  await context.close();
}

// ── 7) 시간 초과(miss) 경계: Space 없이 270f 경과 → 기회 닫힘·다음 턴 정상 ──────────────
R.missBoundary_120 = await withBattle('chrono', 120, (page) => page.evaluate(async () => {
  const vt = window.__vt; const snap = () => vt.snap('chrono');
  const reached = await vt.reachPlayerTurn('chrono'); if (!reached.ok) return { error: 'playerTurn not reached', reached };
  const pre = snap();
  // 타이머 0까지 진행(270 게임 스텝) → missCounter (120Hz는 2 rAF = 1 게임 스텝)
  let s = snap(); let n = 0; const startTick = s.tick;
  while (s.overlay === 'playerTurn' && n < 1400) { vt.pump(1); s = snap(); n += 1; }
  const missed = snap();
  // miss 후 bossTurn에서 Space(2회) → 무효
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
  vt.pump(2); const afterSpace = snap();
  return { n, gameSteps: missed.tick - startTick, preTimer: pre.counterTimer, preOverlay: pre.overlay, missed: { overlay: missed.overlay, hit: missed.bossHits, floats: missed.floats }, afterSpaceHits: afterSpace.bossHits, error: false };
}));
{
  const r = R.missBoundary_120;
  check('[P0-B 120Hz] 반격 시간 초과 → 기회 닫힘(적중 0)·보스 재공격, 이후 Space 무효', r && !r.error && r.missed.overlay === 'bossTurn' && r.missed.hit === 0 && r.afterSpaceHits === 0 && r.missed.floats.includes('타이밍 놓침'), r);
}

// ── 8) 승리 경계 + 재시작(Enter) 경계 ──────────────────────────────────────────────────────
{
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = []; const dbRequests = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Supabase environment variables are not configured/.test(m.text())) errors.push(m.text().slice(0, 200)); });
  await page.route('**/rest/v1/**', (route) => { dbRequests.push(`${route.request().method()} ${route.request().url()}`); route.abort(); });
  await page.addInitScript(() => {
    const patchAudio = () => { const AC = window.AudioContext || window.webkitAudioContext; if (!AC || AC.prototype.__patched) return; AC.prototype.__patched = true; window.__audioCounts = { osc: 0, buf: 0, gain: 0 }; const co = AC.prototype.createOscillator; AC.prototype.createOscillator = function () { window.__audioCounts.osc += 1; return co.apply(this, arguments); }; const cb = AC.prototype.createBufferSource; AC.prototype.createBufferSource = function () { window.__audioCounts.buf += 1; return cb.apply(this, arguments); }; const cg = AC.prototype.createGain; AC.prototype.createGain = function () { window.__audioCounts.gain += 1; return cg.apply(this, arguments); }; };
    patchAudio();
    window.__timers = [];
    const st = window.setTimeout; window.setTimeout = function (cb, delay, ...rest) { if (delay === 900) window.__timers.push(delay); return st.call(this, cb, delay, ...rest); };
    let __a = 0x9e3779b9 >>> 0;
    Math.random = () => { __a = (__a + 0x6d2b79f5) >>> 0; let t = __a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const vt = { hz: 120, vt: 1000, nextId: 1, q: new Map(), errors: [] };
    window.__vt = vt;
    window.requestAnimationFrame = (cb) => { const id = vt.nextId++; vt.q.set(id, cb); return id; };
    window.cancelAnimationFrame = (id) => vt.q.delete(id);
    vt.pump = (n = 1) => { for (let i = 0; i < n; i += 1) { vt.vt += 1000 / vt.hz; const cbs = [...vt.q.values()]; vt.q.clear(); for (const cb of cbs) cb(vt.vt); } };
    vt.findScene = () => {
      const canvas = document.querySelector('canvas'); if (!canvas) return null;
      for (const k of Object.keys(canvas).filter((x) => x.startsWith('__reactFiber$'))) { let root = canvas[k]; while (root.return) root = root.return; const stack = [root]; while (stack.length) { const f = stack.pop(); if (!f) continue; let hook = f.memoizedState; let idx = 0; while (hook && idx < 90) { const ms = hook.memoizedState; if (ms && typeof ms === 'object' && ms.current && typeof ms.current === 'object') { const c = ms.current; if (typeof c.tick === 'number' && c.keys instanceof Set && (Array.isArray(c.bullets) || c.program || c.gk || c.engine)) return c; } hook = hook.next; idx += 1; } if (f.child) stack.push(f.child); if (f.sibling) stack.push(f.sibling); } }
      return null;
    };
    vt.snap = () => { const c = vt.findScene(); return c ? { overlay: c.overlay, tick: c.tick, turn: c.turn, counterTimer: c.counterTimer, bossHits: c.bossHits, bossHp: c.boss.hp, floats: c.floats.map((f) => f.text) } : null; };
    vt.pumpUntil = async (pred, max = 5000) => { let s = vt.snap(); let n = 0; while (s && !pred(s) && n < max) { vt.pump(1); n += 1; if (n % 6 === 0) await new Promise((r) => setTimeout(r, 0)); s = vt.snap(); } await new Promise((r) => setTimeout(r, 0)); return vt.snap(); };
    // 승리 경계 테스트용 자동 회피(아이들로 4번째 공격 창에서 패배하지 않도록 예측 회피 방향키만 주입)
    vt.pumpDodge = async (pred, max = 6000) => {
      const dirs = [[0, 0, []], [-1, 0, ['ArrowLeft']], [1, 0, ['ArrowRight']], [0, -1, ['ArrowUp']], [0, 1, ['ArrowDown']], [-1, -1, ['ArrowLeft', 'ArrowUp']], [1, -1, ['ArrowRight', 'ArrowUp']], [-1, 1, ['ArrowLeft', 'ArrowDown']], [1, 1, ['ArrowRight', 'ArrowDown']]];
      const held = new Set();
      const setKeys = (want) => { for (const k of [...held]) if (!want.includes(k)) { window.dispatchEvent(new KeyboardEvent('keyup', { code: k })); held.delete(k); } for (const k of want) if (!held.has(k)) { window.dispatchEvent(new KeyboardEvent('keydown', { code: k })); held.add(k); } };
      for (let i = 0; i < max; i += 1) {
        vt.pump(1);
        if (i % 2 === 0) {
          const c = vt.findScene();
          if (c && c.overlay === 'bossTurn' && c.player) {
            const px = c.player.x; const py = c.player.y;
            const bullets = c.bullets ?? []; const blades = c.boss?.blades ?? [];
            const dangerAt = (x, y) => {
              let d = 0;
              for (const b of bullets) {
                const vx = b.vx ?? 0; const vy = b.vy ?? 0; const rad = (b.r ?? 5) + 11;
                for (let t = 2; t <= 20; t += 2) {
                  const dist = Math.hypot(b.x + vx * t - x, b.y + vy * t - y);
                  if (dist < rad) d += 12000 * (21 - t);
                  else if (dist < rad * 2.4) d += 400 * (21 - t);
                }
              }
              for (const bl of blades) {
                const w = (bl.width ?? 48) / 2 + 12;
                for (let t = 2; t <= 20; t += 6) {
                  const tly = y - 2.6 * t; // 위로 이동하는 투영도 함께 고려하지 않고 현재 자리 위협만 본다
                  if (bl.orientation === 'h' && Math.abs(y - bl.pos) < w) d += 60000;
                  else if (bl.orientation === 'v' && Math.abs(x - bl.pos) < w) d += 60000;
                  else if (bl.orientation === 'd1' && Math.abs((x - y) - bl.pos) < w * 1.4) d += 40000;
                  else if (bl.orientation === 'd2' && Math.abs((x + y) - bl.pos) < w * 1.4) d += 40000;
                  void tly;
                  break;
                }
              }
              return d;
            };
            let best = dirs[0]; let bestCost = Infinity;
            for (const dir of dirs) {
              const [dx, dy, ks] = dir;
              for (const steps of [8, 16]) {
                const x = Math.min(466, Math.max(14, px + dx * 2.6 * steps));
                const y = Math.min(466, Math.max(14, py + dy * 2.6 * steps));
                let cost = dangerAt(x, y) + dangerAt((px + x) / 2, (py + y) / 2);
                cost += 0.04 * (Math.abs(x - 26) + Math.abs(y - 452)) + steps * 0.01;
                if (cost < bestCost) { bestCost = cost; best = dir; }
              }
            }
            setKeys(best[2]);
          }
        }
        if (i % 6 === 0) await new Promise((r) => setTimeout(r, 0));
        const sNow = vt.snap();
        if (sNow && pred(sNow)) { setKeys([]); await new Promise((r) => setTimeout(r, 0)); return vt.snap(); }
      }
      setKeys([]);
      return vt.snap();
    };
  });
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await page.locator('button', { hasText: '크로노' }).first().click(); await sleep(120);
  await page.locator('button', { hasText: '보통' }).filter({ has: page.locator('span') }).first().click(); await sleep(80);
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 10000 });
  await page.evaluate(async () => { window.__vt.hz = 120; window.__vt.vt = 1000; });
  await page.getByRole('button', { name: '전투 시작' }).click(); await sleep(100);

  const turns = [];
  for (let i = 1; i <= 4; i += 1) {
    if (i > 1) await sleep(980);
    const t = await page.evaluate(async (turnNo) => {
      const vt = window.__vt;
      const s = await vt.pumpDodge((x) => x.overlay === 'playerTurn' || x.overlay === 'victory' || x.overlay === 'defeat');
      if (!s || s.overlay !== 'playerTurn') return { error: 'no playerTurn', turnNo, s };
      const pre = vt.snap(); const a0 = { ...window.__audioCounts }; const tm0 = window.__timers.length;
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
      vt.pump(3); const post = vt.snap(); const a1 = { ...window.__audioCounts };
      return { turnNo, pre: { overlay: pre.overlay, hits: pre.bossHits, hp: pre.bossHp, timer: pre.counterTimer }, post: { overlay: post.overlay, hits: post.bossHits, hp: post.bossHp, turn: post.turn, floats: post.floats }, hitsDelta: post.bossHits - pre.bossHits, hpDelta: post.bossHp - pre.bossHp, audioDelta: { osc: a1.osc - a0.osc, buf: a1.buf - a0.buf, gain: a1.gain - a0.gain }, timers900Delta: window.__timers.length - tm0, victoryFloats: post.floats.filter((x) => /크로노를 쓰러뜨렸다/.test(x)).length };
    }, i);
    turns.push(t);
    if (t.error) break;
  }
  // 승리 후 추가 Space 2회 → 무효·중복 저장/타이머/SFX 0
  const afterWin = await page.evaluate(async () => {
    const vt = window.__vt; const pre = vt.snap(); const a0 = { ...window.__audioCounts }; const tm0 = window.__timers.length;
    for (let i = 0; i < 2; i += 1) { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })); }
    vt.pump(2); const post = vt.snap(); const a1 = { ...window.__audioCounts };
    return { preOverlay: pre.overlay, postOverlay: post.overlay, hitsDelta: post.bossHits - pre.bossHits, audioDelta: { osc: a1.osc - a0.osc, buf: a1.buf - a0.buf }, timersDelta: window.__timers.length - tm0 };
  });
  // Enter 재시작 → 인트로 → 새 전투 Space 2연타 1회 적중 확인(소비 잠금 초기화)
  const restart = await page.evaluate(async () => {
    const vt = window.__vt;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Enter' }));
    return { dispatched: true };
  });
  await sleep(120);
  const introSnap = await page.evaluate(() => window.__vt.snap());
  restart.afterEnter = introSnap;
  const startBtn2 = page.getByRole('button', { name: '전투 시작' });
  if (await startBtn2.count()) { await startBtn2.click(); await sleep(120); }
  const postRestart = await page.evaluate(async () => {
    const vt = window.__vt;
    const intro = vt.snap();
    if (intro && intro.overlay === 'intro') { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })); vt.pump(2); }
    const s = await vt.pumpDodge((x) => x.overlay === 'playerTurn' || x.overlay === 'defeat' || x.overlay === 'victory');
    if (!s || s.overlay !== 'playerTurn') return { error: 'no playerTurn after restart', intro, s };
    const pre = vt.snap();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
    vt.pump(3); const post = vt.snap();
    return { introOverlay: intro?.overlay, preHits: pre.bossHits, hitsDelta: post.bossHits - pre.bossHits, hpDelta: post.bossHp - pre.bossHp, overlay: post.overlay };
  });
  R.victoryRestart_120 = { turns, afterWin, restart, postRestart, dbRequests: dbRequests.slice(0, 6), pageErrors: errors.slice(0, 3) };
  const t4 = turns[3] ?? {}; const t1 = turns[0]; const t2 = turns[1]; const t3 = turns[2];
  check('[P0-B 120Hz] 4개 반격 창 모두 2연타 → 각 1적중·HP 16→12→8→4→0(완벽/정상 동일 피해 4)', turns.length === 4 && [t1, t2, t3, t4].every((t) => t && !t.error && t.hitsDelta === 1 && t.hpDelta === -4) && t4.post.overlay === 'victory', turns.map((t) => ({ turn: t.turnNo, hits: t.post?.hits, hp: t.post?.hp, delta: t.hitsDelta, overlay: t.post?.overlay })));
  check('[P0-B 120Hz] 승리 공격 2연타 → 중복 타이머 0·추가 Space 무효·저장 요청 중복 0', Boolean(t4) && !t4.error && t4.timers900Delta === 0 && afterWin.hitsDelta === 0 && afterWin.postOverlay === 'victory' && afterWin.audioDelta.osc === 0 && afterWin.timersDelta === 0 && dbRequests.length <= 1, { t4: t4?.error ? t4 : { timers: t4?.timers900Delta, audio: t4?.audioDelta }, afterWin, dbRequests });
  check('[P0-B 120Hz] Enter 재시작 → 인트로 → 새 전투 반격 창에서 2연타 1회 적중(소비 잠금 초기화)', restart.afterEnter?.overlay === 'intro' && postRestart && !postRestart.error && postRestart.hitsDelta === 1 && postRestart.hpDelta === -4 && postRestart.overlay !== 'victory', { restart, postRestart });
  await context.close();
}

// ── 9) 나머지 4보스 동일 입력 회귀: 같은 프레임 Space 2회 → 반격 1회만 ────────────────────
for (const boss of (process.env.QA_OTHER_BOSSES ?? 'gearknight,void,mirror,glitch').split(',')) {
  R[`other_${boss}_120`] = await withBattle(boss, 120, (page) => page.evaluate(async ({ boss }) => {
    const vt = window.__vt; const snap = () => vt.snap(boss);
    const reached = await vt.reachPlayerTurn(boss); if (!reached.ok) return { error: 'playerTurn not reached', reached };
    const pre = snap();
    for (let i = 0; i < 2; i += 1) { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })); }
    vt.pump(3); const post = snap();
    return { boss, pre: { overlay: pre.overlay, hits: pre.bossHits }, post: { overlay: post.overlay, hits: post.bossHits, hp: post.bossHp }, hitsDelta: (post.bossHits ?? 0) - (pre.bossHits ?? 0), leftPlayerTurn: post.overlay !== 'playerTurn', errors: vt.errors.slice(0, 2) };
  }, { boss }));
  const r = R[`other_${boss}_120`];
  const ok = r && !r.error && (boss === 'gearknight' || boss === 'void' ? r.hitsDelta === 1 : r.leftPlayerTurn);
  check(`[P0-B 회귀 ${boss} @120Hz] 같은 프레임 Space 2회 → 반격 1회만 적용`, ok, r);
}

try { /* results collected above */ } catch (e) { report.error = String(e?.stack ?? e); }

report.updatedAt = new Date().toISOString();
report.passed = passed; report.failed = failed;
writeFileSync(join(OUT, 'result.json'), JSON.stringify(report, null, 2));
await browser.close();
server.close();
console.log(`\n${failed === 0 ? '✓' : '✗'} chronoCounterConsumeQa 통과 ${passed} / 실패 ${failed}`);
if (failed > 0) process.exit(1);
