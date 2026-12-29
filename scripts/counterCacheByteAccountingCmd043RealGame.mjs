/**
 * CMD-20261225-040 P3 — 실제 게임 컴포넌트 동등성(결정론적 가상 rAF · 실제 env-less dist).
 *   비교: 수정 전 Beta 6.4.3 dist(/workspace/BBS_counter_transform_cmd039/dist, 2950c36 빌드)
 *         vs 후보 A dist(현재 worktree).
 *   조건: 4보스 실제 컴포넌트 · 최초 흔들림 1f·5f 및 정상 복귀 · 이동·피격(흔들림)·무적·화면 연출 OFF ·
 *         일반↔완벽 라벨 전환(timer 스윕) · 반격 성공(완벽/일반)·실패 및 공격 전환 · 일시정지·재도전·타이틀 재입장 ·
 *         미러 쉬움 300f 반격 창.
 *   판정: 동일 시드·동일 tick 게임 상태 digest 100% 일치 · 흔들림 중 벡터 폴백 픽셀 == 순수 fillText 경로(고립 harness) ·
 *         정상 복귀 후 캐시 경로 == 기존 정상 캐시(pre 정상 창) · 라벨 영역 외 신규 픽셀 변화 0 · 오류 0.
 *   실행:
 *     PLAYWRIGHT_BROWSERS_PATH=... node docs/data/counter-ui-transform-fix-cmd040/harness/p3RealGame.mjs \
 *       --pre-dist /workspace/BBS_counter_transform_cmd039/dist --cand-dist dist \
 *       --out docs/data/counter-ui-transform-fix-cmd040/p3-equivalence/real-game.json
 */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const args = {};
for (let i = 2; i < process.argv.length; i += 1) {
  const k = process.argv[i]; if (!k.startsWith('--')) continue;
  const next = process.argv[i + 1];
  if (next === undefined || next.startsWith('--')) args[k.slice(2)] = true; else { args[k.slice(2)] = next; i += 1; }
}
const PRE_DIST = path.resolve(args['pre-dist'] ?? '/workspace/BBS_counter_transform_cmd039/dist');
const CAND_DIST = path.resolve(args['cand-dist'] ?? 'dist');
const OUT = path.resolve(args.out ?? 'docs/data/counter-ui-transform-fix-cmd040/p3-equivalence/real-game.json');
const OUT_DIR = path.dirname(OUT);
const PNG_DIR = path.join(OUT_DIR, 'png');
fs.mkdirSync(PNG_DIR, { recursive: true });

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
function serve(distDir) {
  const server = http.createServer((req, res) => {
    let u = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (u.startsWith('/BBS/')) u = u.slice(5); if (!u || u === '/') u = 'index.html';
    const f = path.join(distDir, path.normalize(u));
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] ?? 'application/octet-stream' }); res.end(fs.readFileSync(f));
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r(server)));
}
const preServer = await serve(PRE_DIST);
const candServer = await serve(CAND_DIST);
const URLS = { pre: `http://127.0.0.1:${preServer.address().port}/BBS/`, cand: `http://127.0.0.1:${candServer.address().port}/BBS/` };
const CARD = { chrono: '크로노', gearknight: '기어 나이트', void: '보이드', mirror: '미러' };

// CMD-039 p2 결정론 가상 rAF INIT (그대로 재사용)
function INIT() {
  let __a = 0x9e3779b9 >>> 0;
  Math.random = () => { __a = (__a + 0x6d2b79f5) >>> 0; let t = __a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const vt = { hz: 60, vt: 1000, nextRaf: 1, rafQ: new Map(), timers: new Map(), timerId: 1, errors: [] };
  window.__vt = vt;
  window.__probeFrame = 0;
  Date.now = () => Math.floor(vt.vt);
  window.requestAnimationFrame = (cb) => { const id = vt.nextRaf++; vt.rafQ.set(id, cb); return id; };
  window.cancelAnimationFrame = (id) => vt.rafQ.delete(id);
  window.setTimeout = function (cb, delay, ...rest) { const ms = Math.max(0, Number(delay) || 0); const rec = { cb, due: vt.vt + ms, cleared: false, id: vt.timerId++, args: rest }; vt.timers.set(rec.id, rec); return rec.id; };
  window.clearTimeout = function (id) { const rec = vt.timers.get(id); if (rec) rec.cleared = true; vt.timers.delete(id); return undefined; };

  window.__probeOn = false;
  window.__sceneTag = null;
  window.__events = [];
  window.__evCap = 60000;
  const LABELS = new Set(['반격 타이밍', '지금이다!']);
  vt.resetProbe = () => { window.__events.length = 0; window.__probeFrame = 0; };
  const mat = (ctx) => { try { const m = ctx.getTransform(); return { a: Math.round(m.a * 1e4) / 1e4, b: Math.round(m.b * 1e4) / 1e4, c: Math.round(m.c * 1e4) / 1e4, d: Math.round(m.d * 1e4) / 1e4, e: Math.round(m.e * 1e4) / 1e4, f: Math.round(m.f * 1e4) / 1e4 }; } catch { return null; } };
  const isId = (m) => !!m && Math.abs(m.a - 1) < 1e-6 && Math.abs(m.b) < 1e-6 && Math.abs(m.c) < 1e-6 && Math.abs(m.d - 1) < 1e-6 && Math.abs(m.e) < 1e-6 && Math.abs(m.f) < 1e-6;
  const proto = CanvasRenderingContext2D.prototype;
  if (!proto.__p2Hooked) {
    proto.__p2Hooked = true;
    const oFill = proto.fillText; const oDraw = proto.drawImage; const oMeasure = proto.measureText;
    proto.fillText = function (text, x, y, ...rest) {
      if (window.__probeOn && LABELS.has(text) && window.__events.length < window.__evCap) {
        const cv = this.canvas; const connected = !!cv && cv.isConnected;
        window.__events.push({ f: window.__probeFrame, tag: window.__sceneTag, kind: connected ? 'label-fillText' : 'build-fillText', text, connected, identity: isId(mat(this)) });
      }
      return oFill.call(this, text, x, y, ...rest);
    };
    proto.drawImage = function (src, ...rest) {
      if (window.__probeOn && rest.length === 2 && src && src.tagName === 'CANVAS' && !src.isConnected && this.canvas && this.canvas.isConnected && src.height === 44 && src.width >= 60 && src.width <= 140 && window.__events.length < window.__evCap) {
        window.__events.push({ f: window.__probeFrame, tag: window.__sceneTag, kind: 'label-sprite', w: src.width, h: src.height, text: (src.width >= 90 && src.width <= 100) ? '반격 타이밍' : (src.width >= 78 && src.width <= 89) ? '지금이다!' : `w${src.width}`, identity: isId(mat(this)) });
      }
      return oDraw.call(this, src, ...rest);
    };
    proto.measureText = function (text, ...rest) {
      if (window.__probeOn && LABELS.has(text) && this.canvas && this.canvas.isConnected && window.__events.length < window.__evCap) {
        window.__events.push({ f: window.__probeFrame, tag: window.__sceneTag, kind: 'build-measure', text });
      }
      return oMeasure.call(this, text, ...rest);
    };
  }

  vt.pumpDt = (dt) => {
    vt.vt += dt;
    for (;;) {
      let best = null;
      for (const rec of vt.timers.values()) { if (rec.cleared) continue; if (rec.due <= vt.vt && (!best || rec.due < best.due || (rec.due === best.due && rec.id < best.id))) best = rec; }
      if (!best) break;
      vt.timers.delete(best.id); try { best.cb(...best.args); } catch (e) { vt.errors.push(String(e).slice(0, 300)); }
    }
    window.__probeFrame += 1;
    const cbs = [...vt.rafQ.values()]; vt.rafQ.clear();
    for (const cb of cbs) { try { cb(vt.vt); } catch (e) { vt.errors.push(String(e).slice(0, 300)); } }
  };
  vt.pump = (n = 1) => { for (let i = 0; i < n; i += 1) vt.pumpDt(1000 / vt.hz); };
  vt.settle = async (n = 2) => { for (let i = 0; i < n; i += 1) await new Promise((r) => { const ch = new MessageChannel(); ch.port1.onmessage = () => { try { ch.port1.close(); } catch { /* noop */ } r(); }; ch.port2.postMessage(0); }); };
  vt.setHidden = (hidden) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => !!hidden }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') }); document.dispatchEvent(new Event('visibilitychange')); };

  vt.findScene = () => {
    for (const canvas of document.querySelectorAll('canvas')) {
      const fk = Object.keys(canvas).find((k) => k.startsWith('__reactFiber$')); if (!fk) continue;
      let root = canvas[fk]; while (root.return) root = root.return;
      const stack = [root]; let guard = 0;
      while (stack.length && guard < 6000) {
        guard += 1; const f = stack.pop(); if (!f) continue;
        let hook = f.memoizedState; let idx = 0;
        while (hook && idx < 200) {
          const ms = hook.memoizedState;
          if (ms && typeof ms === 'object' && ms.current && typeof ms.current === 'object') {
            const c = ms.current;
            if (typeof c.tick === 'number' && c.keys instanceof Set && (Array.isArray(c.bullets) || c.program || c.gk || c.engine)) return c;
          }
          hook = hook.next; idx += 1;
        }
        if (f.child) stack.push(f.child); if (f.sibling) stack.push(f.sibling);
      }
    }
    return null;
  };
  vt.snap = (boss) => {
    if (boss === 'mirror') {
      const r = window.__mirrorBattle?.read?.(); if (!r) return null;
      const c = vt.findScene();
      return { overlay: r.overlay, ct: r.counterTimer, tick: c ? c.tick : r.clock, hp: r.hp, invuln: c?.player?.invuln ?? null, shake: c?.fx?.shake ?? null, stage: r.stage, cycle: r.cycle, win: r.window, hit: r.hits ?? null };
    }
    const c = vt.findScene(); if (!c) return null;
    if (boss === 'chrono' && (c.gk || c.engine || c.program)) return null;
    if (boss === 'gearknight' && !c.gk) return null;
    if (boss === 'void' && !c.engine) return null;
    return { overlay: c.overlay, ct: c.counterTimer, tick: c.tick, hp: c.player?.hp ?? null, invuln: c.player?.invuln ?? 0, shake: c.fx?.shake ?? null, turn: c.turn ?? null, stage: c.stageNo ?? null, cycle: c.cycle ?? null, hit: c.bossHits ?? null };
  };
  vt.capture = (name, boss) => {
    const cv = [...document.querySelectorAll('canvas')].find((c) => c.isConnected && c.width === 480 && c.height === 480);
    if (!cv) return null;
    const s = vt.snap(boss);
    return { name, f: window.__probeFrame, dataUrl: cv.toDataURL('image/png'), tick: s?.tick ?? null, ct: s?.ct ?? null, overlay: s?.overlay ?? null };
  };
  vt.line = (boss) => {
    const s = vt.snap(boss); const c = vt.findScene();
    return { f: window.__probeFrame, tick: s?.tick ?? null, ov: s?.overlay ?? null, ct: s?.ct ?? null, hp: s?.hp ?? null, inv: s?.invuln ?? null,
      px: typeof c?.player?.x === 'number' ? +c.player.x.toFixed(2) : null, py: typeof c?.player?.y === 'number' ? +c.player.y.toFixed(2) : null,
      bx: typeof c?.boss?.x === 'number' ? +c.boss.x.toFixed(2) : null, by: typeof c?.boss?.y === 'number' ? +c.boss.y.toFixed(2) : null,
      bullets: Array.isArray(c?.bullets) ? c.bullets.length : null, hit: s?.hit ?? null };
  };
}

/**
 * 결정론 가상 rAF 로 한 창을 구동하며 프레임별 상태 line·지정 프레임 캡처·라벨 이벤트를 기록한다.
 * replay(정확히 N프레임 흔들림)는 prePump(=창 시작 프레임 인덱스) 직전에 fx.shake=N+1 을 주입한다.
 */
async function runVirtual(page, cfg) {
  return page.evaluate(async (cfg) => {
    const vt = window.__vt; const boss = cfg.boss;
    window.__probeOn = true; vt.resetProbe(); window.__sceneTag = cfg.tag ?? 'run';
    const lines = []; const captures = {};
    let win = null; let afterAt = null; let pressed = false;
    const N = cfg.shakeFrames ?? 0; const prePump = cfg.prePump ?? null;
    let shakeArmed = false;
    const cap = (name) => { const c = vt.capture(name, boss); if (c) captures[name] = c; };
    let n = 0; const maxTotal = cfg.maxTotalFrames ?? 4000;
    while (n < maxTotal) {
      const s0 = vt.snap(boss); const c0 = vt.findScene();
      if (!s0) { vt.pump(1); n += 1; if (n % 16 === 0) await vt.settle(1); continue; }
      if (prePump !== null && !shakeArmed && n === prePump - 1 && N > 0 && c0 && c0.fx) {
        c0.fx.shake = N + 1; c0.fx.shakeMax = N + 1; c0.fx.shakeMag = 3; shakeArmed = true;
      }
      if (win && cfg.move && c0 && c0.player) { c0.player.x = Math.max(28, Math.min(452, 240 + 90 * Math.sin(win.frames.length * 0.14))); c0.player.y = 380; }
      if (win && cfg.keepInvuln && c0 && c0.player) c0.player.invuln = 90;
      if (win && cfg.pressCt != null && !pressed && s0.overlay === 'playerTurn' && s0.ct <= cfg.pressCt) {
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', key: ' ' }));
        pressed = true;
      }
      vt.pump(1); n += 1;
      const s1 = vt.snap(boss);
      lines.push(vt.line(boss));
      if (win === null && s1 && s1.overlay === 'playerTurn') win = { startFrame: window.__probeFrame, frames: [], endFrame: null };
      if (win) {
        if (s1 && s1.overlay === 'playerTurn') {
          const wi = win.frames.length; win.frames.push(window.__probeFrame);
          if (cfg.caps && cfg.caps.includes(wi)) cap('f' + wi);
        } else if (win.endFrame === null) {
          win.endFrame = window.__probeFrame - 1; afterAt = n;
        }
      }
      if (win && win.endFrame !== null && n >= afterAt + (cfg.afterFrames ?? 4)) { if (cfg.capAfter) cap('after'); break; }
      if (n % 16 === 0) await vt.settle(1);
      if (s1 && (s1.overlay === 'defeat' || s1.overlay === 'victory')) break;
    }
    const events = window.__events.slice(); window.__probeOn = false;
    return { frames: n, lines, captures, events, win: win ? { startFrame: win.startFrame, endFrame: win.endFrame, frames: win.frames.length } : null, vtErrors: vt.errors.slice(-5) };
  }, cfg);
}

function digest(lines) {
  return crypto.createHash('sha256').update(lines.map((l) => JSON.stringify(l)).join('\n')).digest('hex');
}
function windowEvents(events, win) {
  if (!win) return {};
  const ev = events.filter((e) => e.f >= win.startFrame && e.f <= (win.endFrame ?? win.startFrame + win.frames));
  const label = ev.filter((e) => e.kind === 'label-sprite' || e.kind === 'label-fillText');
  return {
    labelCalls: label.length,
    sprite: label.filter((e) => e.kind === 'label-sprite').length,
    spriteIdentity: label.filter((e) => e.kind === 'label-sprite' && e.identity).length,
    fallbackNonIdentity: label.filter((e) => e.kind === 'label-fillText' && !e.identity).length,
    fallbackIdentity: label.filter((e) => e.kind === 'label-fillText' && e.identity).length,
    buildMeasure: ev.filter((e) => e.kind === 'build-measure').length,
    buildFillText: ev.filter((e) => e.kind === 'build-fillText').length,
    byText: label.reduce((a, e) => { const t = a[e.text] ?? (a[e.text] = { sprite: 0, fillNonId: 0, fillId: 0 }); if (e.kind === 'label-sprite') t.sprite += 1; else if (e.identity) t.fillId += 1; else t.fillNonId += 1; return a; }, {}),
  };
}

const report = { generatedAt: new Date().toISOString(), cmd: 'CMD-20261225-043 P3 real-game regression (pre=96f96d6 Beta 6.4.4 vs cand=B4a fix)', preDist: PRE_DIST, candDist: CAND_DIST, scenarios: {}, checks: [], notes: [] };
let passed = 0; let failed = 0;
function check(name, ok, detail) {
  if (ok) passed += 1; else failed += 1;
  report.checks.push({ name, ok, ...(detail === undefined ? {} : { detail }) });
  if (!ok) console.log(`✗ ${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 320)}`}`);
}

const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });

async function newPage(distKey, opts = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = []; const dbRequests = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Supabase environment variables are not configured/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.route('**/rest/v1/**', (route) => { dbRequests.push(`${route.request().method()} ${route.request().url()}`); route.abort(); });
  await page.addInitScript(INIT);
  if (opts.fxOff) await context.addInitScript(() => { try { localStorage.setItem('clocktower.settings.v1', JSON.stringify({ joystickMode: 'auto', screenEffects: false })); } catch { /* noop */ } });
  return { context, page, errors, dbRequests };
}

async function openBattle(page, url, boss, difficultyLabel = '보통') {
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /보스 변경/ }).click();
  const card = page.locator('button', { hasText: CARD[boss] }).first();
  await card.scrollIntoViewIfNeeded(); await card.click();
  await page.waitForTimeout(70);
  if (difficultyLabel) {
    const d = page.locator('button', { hasText: difficultyLabel }).filter({ has: page.locator('span') }).first();
    if (await d.count()) { await d.click(); await page.waitForTimeout(60); }
  }
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  const start = page.getByRole('button', { name: /전투 시작|연습 시작/ }).first();
  await start.waitFor({ timeout: 10000 }); await start.click();
  await page.waitForTimeout(40);
  await page.evaluate(async () => { window.__vt.pump(2); await window.__vt.settle(2); });
}

const PNG_BY_SCENARIO = [];
function saveCaptures(scenario, distKey, r) {
  const dir = path.join(PNG_DIR, scenario);
  fs.mkdirSync(dir, { recursive: true });
  const out = {};
  for (const [name, cap] of Object.entries(r.captures ?? {})) {
    if (!cap || !cap.dataUrl) continue;
    const file = path.join(dir, `${distKey}-${name}.png`);
    fs.writeFileSync(file, Buffer.from(cap.dataUrl.split(',')[1], 'base64'));
    out[name] = { file, f: cap.f, tick: cap.tick, ct: cap.ct, overlay: cap.overlay };
  }
  PNG_BY_SCENARIO.push({ scenario, distKey, files: out });
  return out;
}

async function runVirtualScenario(distKey, sc) {
  const url = URLS[distKey];
  // pilot (흔들림 정확 주입용) — shake 시나리오만
  let prePump = null;
  if (sc.shakeFrames) {
    const p = await newPage(distKey, { fxOff: sc.fxOff });
    await openBattle(p.page, url, sc.boss, sc.difficulty ?? '보통');
    const pilot = await runVirtual(p.page, { boss: sc.boss, tag: 'pilot', caps: [], capAfter: false });
    await p.context.close();
    prePump = pilot.win?.startFrame ?? null;
    if (prePump === null) throw new Error(`pilot no window ${sc.name} ${distKey}`);
  }
  const { context, page, errors, dbRequests } = await newPage(distKey, { fxOff: sc.fxOff });
  await openBattle(page, url, sc.boss, sc.difficulty ?? '보통');
  const cfg = {
    boss: sc.boss, tag: sc.name, caps: sc.caps, capAfter: true,
    ...(sc.shakeFrames ? { shakeFrames: sc.shakeFrames, prePump } : {}),
    ...(sc.move ? { move: true } : {}), ...(sc.keepInvuln ? { keepInvuln: true } : {}),
    ...(sc.pressCt != null ? { pressCt: sc.pressCt } : {}),
    maxTotalFrames: sc.maxTotalFrames ?? 4000, afterFrames: sc.afterFrames ?? 4,
  };
  const r = await runVirtual(page, cfg);
  await context.close();
  const ev = windowEvents(r.events, r.win);
  const files = saveCaptures(sc.name, distKey, r);
  return { frames: r.frames, win: r.win, digest: digest(r.lines), lines: r.lines.length, events: ev, captures: files, errors, dbRequests: dbRequests.length, vtErrors: r.vtErrors };
}

// ── 시나리오 정의 ─────────────────────────────────────────────────────────────
const BOSSES = ['chrono', 'gearknight', 'void', 'mirror'];
const SCENARIOS = [];
for (const boss of BOSSES) {
  SCENARIOS.push({ name: `normal-${boss}`, kind: 'virtual', boss, caps: [0, 60, 100, 200], shakeFrames: 0 });
  SCENARIOS.push({ name: `shake1f-${boss}`, kind: 'virtual', boss, caps: [0, 1, 60, 200], shakeFrames: 1 });
  SCENARIOS.push({ name: `shake5f-${boss}`, kind: 'virtual', boss, caps: [0, 4, 5, 60, 200], shakeFrames: 5 });
}
SCENARIOS.push({ name: 'move-invuln-chrono', kind: 'virtual', boss: 'chrono', caps: [0, 4, 5, 60, 200], shakeFrames: 5, move: true, keepInvuln: true });
SCENARIOS.push({ name: 'fxoff-chrono', kind: 'virtual', boss: 'chrono', caps: [0, 5, 60, 200], shakeFrames: 5, fxOff: true });
SCENARIOS.push({ name: 'success-perfect-chrono', kind: 'virtual', boss: 'chrono', caps: [0, 60, 100, 115], pressCt: 110, maxTotalFrames: 3000 });
SCENARIOS.push({ name: 'success-normal-chrono', kind: 'virtual', boss: 'chrono', caps: [0, 60, 150, 205], pressCt: 200, maxTotalFrames: 3000 });
SCENARIOS.push({ name: 'mirror-easy-300', kind: 'virtual', boss: 'mirror', difficulty: '쉬움', caps: [0, 150, 299], shakeFrames: 0, maxTotalFrames: 3000 });

for (const sc of SCENARIOS.filter((s) => s.kind === 'virtual')) {
  const pre = await runVirtualScenario('pre', sc);
  const cand = await runVirtualScenario('cand', sc);
  report.scenarios[sc.name] = { pre: { ...pre, lines: undefined }, cand: { ...cand, lines: undefined } };
  const c = (name, ok, detail) => check(`${sc.name} ${name}`, ok, detail);
  c('상태 digest 100% 일치', pre.digest === cand.digest, { pre: pre.digest.slice(0, 16), cand: cand.digest.slice(0, 16), frames: [pre.frames, cand.frames], win: [pre.win, cand.win] });
  c('오류 0 · DB 요청 0 · vtErrors 0', pre.errors.length === 0 && cand.errors.length === 0 && pre.dbRequests === 0 && cand.dbRequests === 0 && pre.vtErrors.length === 0 && cand.vtErrors.length === 0, { preErr: pre.errors, candErr: cand.errors, vt: [pre.vtErrors, cand.vtErrors] });
  if (sc.shakeFrames) {
    c(`후보 A: 흔들림 ${sc.shakeFrames}f 일시 폴백 → 정상 복귀 스프라이트 · 지속 폴백 0 · 빌드 1`, cand.events.fallbackNonIdentity === (sc.fxOff ? 0 : sc.shakeFrames) && cand.events.fallbackIdentity === 0 && cand.events.sprite > 0 && cand.events.buildFillText >= 1, cand.events);
    c(`pre(96f96d6): 동일하게 흔들림 ${sc.shakeFrames}f 일시 폴백 → 정상 복귀 스프라이트 · 지속 폴백 0 · 빌드 1`, pre.events.fallbackNonIdentity === (sc.fxOff ? 0 : sc.shakeFrames) && pre.events.fallbackIdentity === 0 && pre.events.sprite > 0 && pre.events.buildFillText >= 1, pre.events);
  } else {
    const expBuilds = sc.name === 'success-normal-chrono' ? 1 : 2;
    c(`정상 창: 양쪽 모두 전부 스프라이트 · 폴백 0 · 빌드 ${expBuilds}`, pre.events.fallbackNonIdentity === 0 && pre.events.fallbackIdentity === 0 && cand.events.fallbackNonIdentity === 0 && cand.events.fallbackIdentity === 0 && cand.events.sprite > 0 && cand.events.buildFillText === expBuilds && pre.events.buildFillText === expBuilds, { pre: pre.events, cand: cand.events });
  }
  if (sc.name === 'mirror-easy-300') {
    c('미러 쉬움 반격 창 300f(프레임 수 300~301)', (cand.win?.frames ?? 0) >= 299 && (cand.win?.frames ?? 0) <= 302, cand.win);
  }
  if (sc.pressCt != null) {
    c('반격 성공 후 공격 전환(overlay 변화 후 캡처) · 이벤트 정상', !!cand.captures.after && cand.captures.after.overlay === 'bossTurn', cand.captures.after);
  }
}

// ── 일시정지·재개 (크로노) ─────────────────────────────────────────────────────
async function runPauseFlow(distKey) {
  const { context, page, errors } = await newPage(distKey);
  await openBattle(page, URLS[distKey], 'chrono', '보통');
  const pre = await page.evaluate(async () => {
    const vt = window.__vt; window.__probeOn = true; vt.resetProbe(); window.__sceneTag = 'pause';
    const lines = []; let n = 0;
    while (n < 4000) {
      const s = vt.snap('chrono');
      if (s && s.overlay === 'playerTurn') break;
      vt.pump(1); n += 1; lines.push(vt.line('chrono'));
      if (n % 16 === 0) await vt.settle(1);
    }
    const winStart = window.__probeFrame;
    for (let i = 0; i < 30; i += 1) { vt.pump(1); lines.push(vt.line('chrono')); }
    const before = vt.capture('before', 'chrono');
    vt.setHidden(true); await vt.settle(2); vt.pump(8); await vt.settle(2);
    const pausedSnap = vt.snap('chrono');
    return { lines, winStart, before, pausedSnap };
  });
  const contBtn = page.getByRole('button', { name: '계속하기' });
  const hasBtn = (await contBtn.count()) > 0;
  if (hasBtn) { await contBtn.click(); await page.waitForTimeout(40); }
  const post = await page.evaluate(async () => {
    const vt = window.__vt; const lines = []; let n = 0; const caps = {}; let resumed = false; let after = false;
    while (n < 600) {
      const s0 = vt.snap('chrono');
      if (s0 && s0.overlay === 'playerTurn' && !resumed) { resumed = true; caps.resume = vt.capture('resume', 'chrono'); }
      vt.pump(1); n += 1; lines.push(vt.line('chrono'));
      const s1 = vt.snap('chrono');
      if (s1 && s1.overlay !== 'playerTurn' && resumed) { for (let i = 0; i < 4; i += 1) { vt.pump(1); lines.push(vt.line('chrono')); } caps.after = vt.capture('after', 'chrono'); after = true; break; }
      if (n % 16 === 0) await vt.settle(1);
    }
    const events = window.__events.slice(); window.__probeOn = false; vt.setHidden(false);
    return { lines, caps, resumed, after, events };
  });
  await context.close();
  const allLines = [...pre.lines, ...post.lines];
  const winEvents = post.events.filter((e) => (e.kind === 'label-sprite' || e.kind === 'label-fillText'));
  return {
    digest: digest(allLines), resumed: post.resumed, hasBtn, pausedOverlay: pre.pausedSnap?.overlay ?? null,
    pausedEvents: post.events.filter((e) => e.f <= pre.winStart + 30).length,
    sprite: winEvents.filter((e) => e.kind === 'label-sprite').length, fallback: winEvents.filter((e) => e.kind === 'label-fillText').length,
    captures: { before: pre.before, ...post.caps }, errors,
  };
}
{
  const pre = await runPauseFlow('pre'); const cand = await runPauseFlow('cand');
  const filesPre = {}; const filesCand = {};
  for (const [k, v] of Object.entries(pre.captures)) if (v?.dataUrl) { const f = path.join(PNG_DIR, 'pause', `pre-${k}.png`); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(v.dataUrl.split(',')[1], 'base64')); filesPre[k] = f; }
  for (const [k, v] of Object.entries(cand.captures)) if (v?.dataUrl) { const f = path.join(PNG_DIR, 'pause', `cand-${k}.png`); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(v.dataUrl.split(',')[1], 'base64')); filesCand[k] = f; }
  report.scenarios['pause-chrono'] = { pre: { ...pre, captures: filesPre }, cand: { ...cand, captures: filesCand } };
  check('pause-chrono 상태 digest 100% 일치', pre.digest === cand.digest, { pre: pre.digest.slice(0, 16), cand: cand.digest.slice(0, 16) });
  check('pause-chrono 일시정지→계속하기 후 정상 재개(overlay playerTurn·스프라이트 지속·오류 0)', cand.resumed && cand.pausedOverlay === 'paused' && cand.sprite > 0 && cand.fallback === 0 && cand.errors.length === 0, { resumed: cand.resumed, pausedOverlay: cand.pausedOverlay, sprite: cand.sprite, fallback: cand.fallback });
}

// ── 재도전·타이틀 재입장 (크로노) ─────────────────────────────────────────────
async function poisonWindow(page) {
  // bossTurn 동안 shake 를 유지해 창 첫 프레임이 비항등이 되게 하고 창에 진입 — CMD-039 p2 방식
  return page.evaluate(async () => {
    const vt = window.__vt; window.__probeOn = true; vt.resetProbe(); window.__sceneTag = 'poison';
    let n = 0; let reached = null;
    while (n < 9000) {
      const s0 = vt.snap('chrono'); const c = vt.findScene();
      if (s0 && s0.overlay === 'playerTurn') { reached = s0; break; }
      if (s0 && s0.overlay === 'bossTurn' && c && c.fx) { c.fx.shake = Math.max(c.fx.shake, 8); c.fx.shakeMax = Math.max(c.fx.shakeMax, 8); c.fx.shakeMag = Math.max(c.fx.shakeMag, 3); }
      if (c && c.player) c.player.invuln = Math.max(c.player.invuln ?? 0, 90);
      vt.pump(1); n += 1; if (n % 16 === 0) await vt.settle(1);
    }
    vt.pump(25); await vt.settle(2);
    const events = window.__events.slice();
    return { reached: !!reached, events };
  });
}
async function runRetryFlow(distKey) {
  const { context, page, errors } = await newPage(distKey);
  await openBattle(page, URLS[distKey], 'chrono', '보통');
  const p1 = await poisonWindow(page);
  const defeat = await page.evaluate(async () => {
    const vt = window.__vt;
    // 첫 창을 끝까지(놓침) 보낸 뒤 패배 유도
    let n = 0;
    while (n < 600) { const s = vt.snap('chrono'); if (s && s.overlay === 'bossTurn') break; vt.pump(1); n += 1; if (n % 16 === 0) await vt.settle(1); }
    let c = vt.findScene(); let m = 0;
    while (m < 900) {
      const s = vt.snap('chrono');
      if (s && s.overlay === 'defeat') break;
      c = vt.findScene();
      if (c && c.player) {
        c.player.invuln = 0;
        c.player.hp = Math.min(c.player.hp ?? 1, 1);
        if (Array.isArray(c.bullets) && c.bullets.length) { c.bullets[0].x = c.player.x; c.bullets[0].y = c.player.y; c.bullets[0].life = Math.max(c.bullets[0].life ?? 1, 2); }
      }
      vt.pump(1); m += 1; if (m % 16 === 0) await vt.settle(1);
    }
    return { overlay: vt.snap('chrono')?.overlay ?? null, pumped: m };
  });
  let retry = null;
  if (defeat.overlay === 'defeat') {
    await page.getByRole('button', { name: /다시 도전/ }).click();
    await page.waitForTimeout(50);
    const sb = page.getByRole('button', { name: /전투 시작|연습 시작/ }).first();
    await sb.waitFor({ timeout: 5000 }); await sb.click(); await page.waitForTimeout(30);
    await page.evaluate(async () => { window.__vt.pump(2); await window.__vt.settle(2); });
    retry = await page.evaluate(async () => {
      const vt = window.__vt; window.__probeOn = true; vt.resetProbe(); window.__sceneTag = 'retry';
      const lines = []; let n = 0; let win = null;
      while (n < 9000) {
        const s = vt.snap('chrono'); const c = vt.findScene();
        if (s && s.overlay === 'defeat') break;
        vt.pump(1); n += 1; lines.push(vt.line('chrono'));
        const s1 = vt.snap('chrono');
        if (win === null && s1 && s1.overlay === 'playerTurn') win = { startFrame: window.__probeFrame, frames: 0 };
        if (win && s1) { if (s1.overlay === 'playerTurn') win.frames += 1; else break; }
        if (n % 16 === 0) await vt.settle(1);
        if (win && win.frames >= 20) break;
      }
      for (let i = 0; i < 15; i += 1) { vt.pump(1); lines.push(vt.line('chrono')); if (vt.snap('chrono')?.overlay !== 'playerTurn') break; }
      const cap = vt.capture('window', 'chrono'); const events = window.__events.slice(); window.__probeOn = false;
      return { lines, win, cap, events };
    });
  }
  const titleFlow = await page.evaluate(async () => {
    const b = [...document.querySelectorAll('button')].find((x) => /기록 없이 나가기|타이틀로/.test(x.textContent ?? ''));
    if (b) b.click(); return !!b;
  });
  await page.waitForTimeout(120);
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  const sb = page.getByRole('button', { name: /전투 시작|연습 시작/ }).first(); await sb.waitFor({ timeout: 8000 }); await sb.click(); await page.waitForTimeout(30);
  await page.evaluate(async () => { window.__vt.pump(2); await window.__vt.settle(2); });
  const reenter = await page.evaluate(async () => {
    const vt = window.__vt; window.__probeOn = true; vt.resetProbe(); window.__sceneTag = 'reenter';
    const lines = []; let n = 0; let win = null;
    while (n < 9000) {
      const s = vt.snap('chrono'); if (s && s.overlay === 'defeat') break;
      vt.pump(1); n += 1; lines.push(vt.line('chrono'));
      const s1 = vt.snap('chrono');
      if (win === null && s1 && s1.overlay === 'playerTurn') win = { startFrame: window.__probeFrame, frames: 0 };
      if (win && s1) { if (s1.overlay === 'playerTurn') win.frames += 1; else break; }
      if (n % 16 === 0) await vt.settle(1);
      if (win && win.frames >= 20) break;
    }
    const cap = vt.capture('window', 'chrono'); const events = window.__events.slice(); window.__probeOn = false;
    return { lines, win, cap, events };
  });
  await context.close();
  return { p1Events: windowEvents(p1.events, null), defeat, retry, titleFlow, reenter, errors };
}
for (const distKey of ['pre', 'cand']) {
  const r = await runRetryFlow(distKey);
  // capture files
  for (const key of ['retry', 'reenter']) {
    const cap = r[key]?.cap;
    if (cap?.dataUrl) { const f = path.join(PNG_DIR, 'retry-reenter', `${distKey}-${key}.png`); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(cap.dataUrl.split(',')[1], 'base64')); r[key].cap = { ...cap, dataUrl: undefined, file: f }; }
  }
  r.retryDigest = r.retry ? digest(r.retry.lines) : null; r.reenterDigest = digest(r.reenter.lines);
  r.retryLabel = r.retry ? r.retry.events.filter((e) => e.kind === 'label-sprite' || e.kind === 'label-fillText') : [];
  r.reenterLabel = r.reenter.events.filter((e) => e.kind === 'label-sprite' || e.kind === 'label-fillText');
  report.scenarios['retry-reenter'] = report.scenarios['retry-reenter'] ?? {};
  report.scenarios['retry-reenter'][distKey] = { ...r, retry: r.retry ? { win: r.retry.win, cap: r.retry.cap, label: r.retryLabel.map((e) => ({ kind: e.kind, identity: e.identity, text: e.text })) } : null, reenter: { win: r.reenter.win, cap: r.reenter.cap, label: r.reenterLabel.map((e) => ({ kind: e.kind, identity: e.identity, text: e.text })) }, retryDigest: r.retryDigest?.slice(0, 16), reenterDigest: r.reenterDigest?.slice(0, 16) };
}

// ── PNG 픽셀 비교 (같은 시나리오 pre vs cand, 라벨 영역 외 0 확인) ─────────────
const LABEL_BOX = { x0: 180, x1: 300, y0: 395, y1: 465 };
const cmpHtmlServer = http.createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end('<!doctype html><html><body></body></html>'); });
await new Promise((r) => cmpHtmlServer.listen(0, '127.0.0.1', r));
const cmpPage = await (await browser.newContext()).newPage();
await cmpPage.goto(`http://127.0.0.1:${cmpHtmlServer.address().port}/`, { waitUntil: 'domcontentloaded' });
async function diffPngPair(fileA, fileB) {
  const a = fs.readFileSync(fileA).toString('base64'); const b = fs.readFileSync(fileB).toString('base64');
  return cmpPage.evaluate(async ({ a, b, box }) => {
    const load = async (b64) => { const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode(); const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height; const ctx = cv.getContext('2d'); ctx.drawImage(img, 0, 0); return ctx.getImageData(0, 0, img.width, img.height); };
    const A = await load(a); const B = await load(b);
    if (A.width !== B.width || A.height !== B.height) return { error: 'size', A: [A.width, A.height], B: [B.width, B.height] };
    let diffPx = 0, max = 0, gt8 = 0, outside = 0; let x0 = A.width, x1 = -1, y0 = A.height, y1 = -1;
    for (let y = 0; y < A.height; y += 1) for (let x = 0; x < A.width; x += 1) {
      const i = (y * A.width + x) * 4; let d = 0;
      for (let k = 0; k < 4; k += 1) d = Math.max(d, Math.abs(A.data[i + k] - B.data[i + k]));
      if (d > 0) { diffPx += 1; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (x < box.x0 || x > box.x1 || y < box.y0 || y > box.y1) outside += 1; }
      if (d > max) max = d; if (d > 8) gt8 += 1;
    }
    return { w: A.width, h: A.height, diffPx, max, gt8, outside, bbox: diffPx ? [x0, y0, x1, y1] : null };
  }, { a, b, box: LABEL_BOX });
}
const comparisons = [];
for (const sc of SCENARIOS) {
  const entry = PNG_BY_SCENARIO.find((e) => e.scenario === sc.name && e.distKey === 'pre');
  const entryC = PNG_BY_SCENARIO.find((e) => e.scenario === sc.name && e.distKey === 'cand');
  if (!entry || !entryC) continue;
  for (const name of Object.keys(entry.files)) {
    if (!entryC.files[name]) continue;
    const d = await diffPngPair(entry.files[name].file, entryC.files[name].file);
    comparisons.push({ scenario: sc.name, capture: name, ...d });
    const isShakeRecovery = sc.shakeFrames > 0 && Number(name.replace('f', '')) >= sc.shakeFrames;
    if (name === 'after' || isShakeRecovery || !sc.shakeFrames) {
      check(`${sc.name}/${name} cand vs pre: 라벨 영역 외 픽셀 변화 0`, d.outside === 0, d);
    }
    if (!sc.shakeFrames || name === 'after') {
      check(`${sc.name}/${name} cand vs pre: 정상 캐시 경로 완전 동일(diff 0)`, d.diffPx === 0, d);
    }
  }
}
// 정상 복귀 후 캐시 vs 기존 정상 캐시(pre normal 창 같은 인덱스) 동등
for (const boss of BOSSES) {
  for (const [scName, capName] of [[`shake1f-${boss}`, 'f60'], [`shake5f-${boss}`, 'f60']]) {
    const ref = PNG_BY_SCENARIO.find((e) => e.scenario === `normal-${boss}` && e.distKey === 'pre')?.files?.[capName];
    const rec = PNG_BY_SCENARIO.find((e) => e.scenario === scName && e.distKey === 'cand')?.files?.[capName];
    const preShaken = PNG_BY_SCENARIO.find((e) => e.scenario === scName && e.distKey === 'pre')?.files?.[capName];
    if (!ref || !rec) continue;
    const dRec = await diffPngPair(ref.file, rec.file);
    const dPre = preShaken ? await diffPngPair(ref.file, preShaken.file) : null;
    comparisons.push({ scenario: scName, capture: `${capName}-vs-normalRef`, candVsNormalRef: dRec, preShakenVsNormalRef: dPre });
    check(`${scName}/${capName} 정상 복귀 캐시 == 기존 정상 캐시(pre normal) diff 0`, dRec.diffPx === 0, dRec);
    check(`${scName}/${capName} pre(96f96d6) 복구 캐시도 기존 정상 캐시와 diff 0`, !!dPre && dPre.diffPx === 0 && dPre.outside === 0, dPre);
  }
}
// shake 중 프레임은 양쪽 다 벡터 폴백(동일)
for (const boss of BOSSES) {
  for (const [scName, capName] of [[`shake1f-${boss}`, 'f0'], [`shake5f-${boss}`, 'f0'], [`shake5f-${boss}`, 'f4']]) {
    const a = PNG_BY_SCENARIO.find((e) => e.scenario === scName && e.distKey === 'pre')?.files?.[capName];
    const b = PNG_BY_SCENARIO.find((e) => e.scenario === scName && e.distKey === 'cand')?.files?.[capName];
    if (!a || !b) continue;
    const d = await diffPngPair(a.file, b.file);
    check(`${scName}/${capName} 흔들림 프레임 벡터 폴백 픽셀 동일(0px)`, d.diffPx === 0, d);
  }
}
// move-invuln / fxoff / success / mirror-easy pixel checks
for (const scName of ['move-invuln-chrono', 'fxoff-chrono', 'success-perfect-chrono', 'success-normal-chrono', 'mirror-easy-300']) {
  const eP = PNG_BY_SCENARIO.find((e) => e.scenario === scName && e.distKey === 'pre');
  const eC = PNG_BY_SCENARIO.find((e) => e.scenario === scName && e.distKey === 'cand');
  if (!eP || !eC) continue;
  for (const name of Object.keys(eP.files)) {
    if (!eC.files[name]) continue;
    const d = await diffPngPair(eP.files[name].file, eC.files[name].file);
    comparisons.push({ scenario: scName, capture: name, ...d });
  }
}
// pause / retry-reenter pixel checks
for (const scName of ['pause', 'retry-reenter']) {
  for (const [a, b] of scName === 'pause' ? [['before', 'before'], ['resume', 'resume'], ['after', 'after']] : [['retry', 'retry'], ['reenter', 'reenter']]) {
    const fA = path.join(PNG_DIR, scName === 'pause' ? 'pause' : 'retry-reenter', `pre-${a}.png`);
    const fB = path.join(PNG_DIR, scName === 'pause' ? 'pause' : 'retry-reenter', `cand-${b}.png`);
    if (!fs.existsSync(fA) || !fs.existsSync(fB)) continue;
    const d = await diffPngPair(fA, fB);
    comparisons.push({ scenario: scName, capture: a, ...d });
    check(`${scName}/${a} cand vs pre 라벨 영역 외 변화 0`, d.outside === 0, d);
  }
}

// retry / reenter 라벨 이벤트 판정
{
  const c = report.scenarios['retry-reenter']?.cand; const p = report.scenarios['retry-reenter']?.pre;
  if (c && p) {
    const candRetrySprite = (c.retry?.label ?? []).filter((e) => e.kind === 'label-sprite').length;
    const candRetryFill = (c.retry?.label ?? []).filter((e) => e.kind === 'label-fillText').length;
    const preRetryFill = (p.retry?.label ?? []).filter((e) => e.kind === 'label-fillText').length;
    const preRetrySprite = (p.retry?.label ?? []).filter((e) => e.kind === 'label-sprite').length;
    const preReSprite = (p.reenter?.label ?? []).filter((e) => e.kind === 'label-sprite').length;
    const preReFill = (p.reenter?.label ?? []).filter((e) => e.kind === 'label-fillText').length;
    const candReSprite = (c.retry?.label ?? []).length >= 0 ? (c.reenter?.label ?? []).filter((e) => e.kind === 'label-sprite').length : 0;
    const candReFill = (c.reenter?.label ?? []).filter((e) => e.kind === 'label-fillText').length;
    check('retry-chrono 후보 A·pre 모두 재도전 창 스프라이트 사용·지속 폴백 0', candRetrySprite > 0 && candRetryFill === 0 && preRetrySprite > 0 && preRetryFill === 0, { candRetrySprite, candRetryFill, preRetrySprite, preRetryFill });
    check('title-reentry-chrono 후보 A·pre 모두 타이틀 재입장 창 스프라이트 사용·지속 폴백 0', candReSprite > 0 && candReFill === 0 && preReSprite > 0 && preReFill === 0, { candReSprite, candReFill, preReSprite, preReFill });
    check('retry-chrono 상태 digest 100% 일치', c.retryDigest === p.retryDigest && !!c.retryDigest, { cand: c.retryDigest, pre: p.retryDigest });
    check('title-reentry-chrono 상태 digest 100% 일치', c.reenterDigest === p.reenterDigest && !!c.reenterDigest, { cand: c.reenterDigest, pre: p.reenterDigest });
    check('retry/title 오류 0', c.errors.length === 0 && p.errors.length === 0, { c: c.errors, p: p.errors });
  }
}

report.comparisons = comparisons;
{
  const withDiff = comparisons.filter((c) => typeof c.diffPx === 'number');
  check('전체 PNG 비교 cand vs pre diff 0 (모든 시나리오)', withDiff.length > 0 && withDiff.every((c) => c.diffPx === 0), { count: withDiff.length, bad: withDiff.filter((c) => c.diffPx !== 0).slice(0, 5) });
}
await cmpPage.context().close();
await browser.close(); preServer.close(); candServer.close(); cmpHtmlServer.close();
report.passed = passed; report.failed = failed;
report.notes.push('가상 rAF(결정론) · headless Chromium 소프트웨어 래스터 · env-less dist(pre=Beta 6.4.4 96f96d6 빌드, cand=CMD-043 B4a 수정 빌드) · 운영 DB 요청 0(라우트 차단).');
report.notes.push('라벨 영역 = x 180..300, y 395..465 (480×480 백킹). 흔들림 프레임: 양쪽 다 벡터 fillText 경로(고립 harness 에서 순수 기준선과 diff 0 확인).');
report.notes.push('CMD-043은 예외 계수 경로만 변경하므로 정상·흔들림 복귀·전환·재도전·재입장 전 경로에서 pre(96f96d6)와 cand가 완전 동일(픽셀 diff 0·digest 19/19)이어야 한다.');
fs.writeFileSync(OUT, `${JSON.stringify(report, null, 2)}\n`);
console.log(`\n${failed === 0 ? '✓' : '✗'} P3 real-game equivalence ${passed} / ${failed}`);
process.exit(failed === 0 ? 0 : 1);
