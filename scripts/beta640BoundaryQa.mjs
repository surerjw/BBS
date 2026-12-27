/**
 * CMD-20261225-020 — Beta 6.4.0 P1: 불가능 3단계 270f 전환 최종 경계 검증 (실제 컴포넌트 · 가상 rAF · 운영 DB 차단).
 *
 * 실행 예:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   QA_PORT=4645 QA_DIST=dist QA_OUT=docs/data/beta-640/release/p1 node scripts/beta640BoundaryQa.mjs [natural ghost multiHz pause hitstop input mobile retry]
 *
 *  - natural : 불가능 전체 판(무적 강제·자동 완벽 반격) — 269/270/271f 전환 정확히 1회, 전환 직전후 상태,
 *              잔존 투척 정리, 후반 검격 예고·발사(36+12i)·잔류 45f, 450f 재가동, S3 종료 반격, S4·폭주·승리 타임라인
 *  - ghost   : 전환 프레임 유령 판정 0 — 270f 회전기어 이빨 위 / 잔존 투척 기어 위에 플레이어를 두고 전환 프레임 피격 0
 *  - multiHz : 30/60/120/144Hz·불규칙 rAF — 같은 게임 프레임(표시 segmentTick 271)에서 전환 1회, 경계 상태 동일
 *  - pause   : 269f·270f·271f 일시정지 재개 — 전환 누락·중복 0
 *  - hitstop : 전환 직전 히트스톱(fx.freeze) · 전환 전후 피격 — 타이머·상태 정상, 전환 1회
 *  - input   : 전환 전후 이동 입력 고착·누락 0
 *  - mobile  : 전환 메시지 모바일(390×844·320×568) 가독성(줄바꿈·넘침 0·폰트·잘림 0)
 *  - retry   : S3 반격 미스 → 같은 3단계 전반부부터 재실행(전환 1회 재현)
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4645);
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'beta-640', 'release', 'p1');
const ROOT = process.env.QA_DIST ?? join(process.cwd(), 'dist');
const WANT = process.argv.slice(2).filter((a) => !a.startsWith('-'));
const want = (n) => WANT.length === 0 || WANT.includes(n);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
await mkdir(OUT, { recursive: true });

const SWITCH_MSG = '기어 나이트가 검격과 톱니로 공세를 바꾼다! 경고선을 읽어라!';
const COUNTER_MSG = '공격 기회! 스페이스바 또는 클릭으로 공격하세요.';
const MISS_MSG = '반격 타이밍을 놓쳤다! 기어 나이트가 다시 움직인다.';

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

function initScript() {
  let __a = (window.__gearSeed ?? 0x9e3779b9) >>> 0;
  Math.random = () => { __a = (__a + 0x6d2b79f5) >>> 0; let t = __a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const vt = { hz: 60, dtFn: null, vt: 1000, nextRaf: 1, rafQ: new Map(), timers: new Map(), timerId: 1, errors: [], scene: null };
  window.__vt = vt;
  Date.now = () => Math.floor(vt.vt);
  window.requestAnimationFrame = (cb) => { const id = vt.nextRaf++; vt.rafQ.set(id, cb); return id; };
  window.cancelAnimationFrame = (id) => vt.rafQ.delete(id);
  window.setTimeout = function (cb, delay, ...rest) { const ms = Math.max(0, Number(delay) || 0); const rec = { cb, due: vt.vt + ms, cleared: false, fired: false, id: vt.timerId++, args: rest, ms }; vt.timers.set(rec.id, rec); return rec.id; };
  window.clearTimeout = function (id) { const rec = vt.timers.get(id); if (rec) rec.cleared = true; vt.timers.delete(id); return undefined; };
  vt.pumpDt = (dt) => {
    vt.vt += dt;
    for (;;) {
      let best = null;
      for (const rec of vt.timers.values()) { if (rec.cleared || rec.fired) continue; if (rec.due <= vt.vt && (!best || rec.due < best.due || (rec.due === best.due && rec.id < best.id))) best = rec; }
      if (!best) break;
      best.fired = true; vt.timers.delete(best.id); try { best.cb(...best.args); } catch (e) { vt.errors.push(String(e)); }
    }
    const cbs = [...vt.rafQ.values()]; vt.rafQ.clear();
    for (const cb of cbs) { try { cb(vt.vt); } catch (e) { vt.errors.push(String(e).slice(0, 300)); } }
  };
  vt.pump = (n = 1) => { for (let i = 0; i < n; i += 1) vt.pumpDt(vt.dtFn ? vt.dtFn() : 1000 / vt.hz); };
  vt.findScene = () => {
    const canvas = document.querySelector('canvas'); if (!canvas) return null;
    for (const k of Object.keys(canvas).filter((x) => x.startsWith('__reactFiber$'))) {
      let root = canvas[k]; while (root.return) root = root.return;
      const stack = [root];
      while (stack.length) {
        const f = stack.pop(); if (!f) continue;
        let hook = f.memoizedState; let idx = 0;
        while (hook && idx < 150) {
          const ms = hook.memoizedState;
          if (ms && typeof ms === 'object' && ms.current && typeof ms.current === 'object') {
            const c = ms.current;
            if (c.gk && c.player && Array.isArray(c.attackSequence) && typeof c.segmentTick === 'number') return c;
          }
          hook = hook.next; idx += 1;
        }
        if (f.child) stack.push(f.child); if (f.sibling) stack.push(f.sibling);
      }
    }
    return null;
  };
  vt.getScene = () => { if (vt.scene && document.querySelector('canvas')) return vt.scene; vt.scene = vt.findScene(); return vt.scene; };
  const R2 = (v) => Math.round(v * 100) / 100;
  vt.msgDom = () => { const p = [...document.querySelectorAll('p')].find((el) => (el.className || '').includes('min-w-0')); return p ? p.textContent : null; };
  vt.row = () => {
    const c = vt.getScene(); if (!c) return null;
    const g = c.gk;
    const t12 = g.thrown.filter((t) => t.r !== 9).length;
    const t9 = g.thrown.length - t12;
    const su = g.slashes.filter((s) => !s.fired).length;
    const sf = g.slashes.filter((s) => s.fired).length;
    const cga = g.chainGears.filter((x) => x.active).length;
    const cge = g.chainGears.filter((x) => x.active && x.engaged).length;
    return {
      tick: c.tick, overlay: c.overlay, turn: c.turn, ct: c.counterTimer, bh: c.bossHits, hp: c.player.hp, inv: c.player.invuln,
      st: c.stageNo, cy: c.cycle, d: c.segmentTick, pt: c.boss.patternTick, atk: c.boss.attackTimer, ad: c.attackDuration,
      seq: [...c.attackSequence], rot: g.rotors.length, t12, t9, su, sf, cga, cge, cgt: g.chainGears.length,
      wind: g.slashes.filter((s) => !s.fired).map((s) => s.windup).join(','),
      res: g.slashes.filter((s) => s.fired).map((s) => s.residue).join(','),
      ram: c.rampageActive ? 1 : 0, rph: c.rampagePhase, rt: c.rampageTick, freeze: c.fx.freeze,
    };
  };
  vt.detail = () => {
    const c = vt.getScene(); if (!c) return null;
    const g = c.gk;
    return {
      tick: c.tick, overlay: c.overlay, turn: c.turn, counterTimer: c.counterTimer, bossHits: c.bossHits, playerHp: c.playerHp, hp: c.player.hp, invuln: c.player.invuln,
      px: R2(c.player.x), py: R2(c.player.y), cycle: c.cycle, stageNo: c.stageNo, attackTimer: c.boss.attackTimer, attackDuration: c.attackDuration,
      segmentTick: c.segmentTick, patternTick: c.boss.patternTick, seq: [...c.attackSequence],
      rotors: g.rotors.map((r) => ({ cx: R2(r.cx), cy: R2(r.cy), outerR: r.outerR, armWidth: r.armWidth, teeth: r.teeth, gapDeg: r.gapDeg, angle: Math.round(r.angle * 10000) / 10000, vx: r.vx, spin: Math.round(r.spinSpeed * 1e6) / 1e6, danger: r.danger })),
      thrown: g.thrown.map((t) => ({ x: R2(t.x), y: R2(t.y), r: t.r, age: t.age, ret: !!t.returning, ox: t.originX, oy: t.originY, cd: t.hitCooldown, vx: Math.round(t.vx * 1000) / 1000, vy: Math.round(t.vy * 1000) / 1000 })),
      slashes: g.slashes.map((s) => ({ o: s.orientation, pos: R2(s.pos), w: s.width, windup: s.windup, fired: s.fired, residue: s.residue })),
      chainGears: g.chainGears.map((x) => ({ x: R2(x.x), y: R2(x.y), active: x.active, engaged: x.engaged, shotsFired: x.shotsFired, engageAt: x.engageAt, shots: x.shots, vx: x.vx, r: x.r })),
      rampage: { active: !!c.rampageActive, started: !!c.rampageStarted, phase: c.rampagePhase, tick: c.rampageTick },
      fx: { freeze: c.fx.freeze, flash: c.fx.flash, shake: c.fx.shake, waves: c.fx.waves ? c.fx.waves.length : 0 },
      floats: c.floats.map((f) => f.text), keysSize: c.keys.size,
    };
  };
  vt.sig = () => {
    const d = vt.detail(); if (!d) return null;
    return JSON.stringify({
      st: d.stageNo, d: d.segmentTick, pt: d.patternTick, atk: d.attackTimer, seq: d.seq,
      rot: d.rotors.map((r) => [r.cx, r.cy, r.angle]), thr: d.thrown.map((t) => [t.x, t.y, t.r, t.age]),
      sl: d.slashes.map((s) => [s.o, s.pos, s.windup, s.fired, s.residue]), cg: d.chainGears.map((x) => [x.x, x.y, x.engaged, x.engageAt]),
    });
  };
  vt.pressKey = (code) => { window.dispatchEvent(new KeyboardEvent('keydown', { code, cancelable: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code })); };
  vt.keyDown = (code) => { window.dispatchEvent(new KeyboardEvent('keydown', { code, cancelable: true })); };
  vt.keyUp = (code) => { window.dispatchEvent(new KeyboardEvent('keyup', { code })); };
  vt.settle = async (n = 3) => { for (let i = 0; i < n; i += 1) await new Promise((r) => { const ch = new MessageChannel(); ch.port1.onmessage = () => { try { ch.port1.close(); } catch { /* noop */ } r(); }; ch.port2.postMessage(0); }); };
  vt.setHidden = (hidden) => { Object.defineProperty(document, 'visibilityState', { value: hidden ? 'hidden' : 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); };
  if (window.__gearMode) {
    const m = window.__gearMode;
    if (m.dts) { let i = 0; vt.dtFn = () => m.dts[i++ % m.dts.length]; } else if (m.hz) { vt.hz = m.hz; }
  }
}

const server = await startServer();
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });

async function newPage(seed = 0x9e3779b9, viewport = { width: 1280, height: 900 }, mode = null) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const errors = []; const dbRequests = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Supabase environment variables are not configured/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.route('**/rest/v1/**', (route) => { dbRequests.push(`${route.request().method()} ${route.request().url()}`); route.abort(); });
  await page.addInitScript((s) => { window.__gearSeed = s >>> 0; }, seed);
  if (mode) await page.addInitScript((m) => { window.__gearMode = m; }, mode);
  await page.addInitScript(initScript);
  return { context, page, errors, dbRequests };
}

async function openGearBattle(page, difficultyLabel = '불가능') {
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await page.locator('button', { hasText: '기어 나이트' }).first().click();
  await page.waitForTimeout(60);
  await page.getByRole('button', { name: new RegExp(difficultyLabel) }).first().click();
  await page.waitForTimeout(50);
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: /전투 시작/ }).first().waitFor({ timeout: 10000 });
  await page.getByRole('button', { name: /전투 시작/ }).first().click();
  await page.waitForTimeout(40);
  await page.evaluate(async () => { window.__vt.getScene(); window.__vt.pump(2); await window.__vt.settle(3); });
}

/** S3(불가능) 진입 전까지 무적 강제로 진행 → S3 bossTurn 첫 프레임 반환. 페이지 evaluate 안에서 호출. */
async function pageRunToS3Start(page, opts = {}) {
  return page.evaluate(async (opts) => {
    const vt = window.__vt; const scene = vt.getScene();
    let guard = 0; let lastStage = 0; const stageSeqLog = [];
    let counterPresses = 0;
    for (; guard < 12000; guard += 1) {
      scene.player.invuln = 90;
      const r = vt.row();
      if (r.stageNo !== lastStage || (r.overlay === 'bossTurn' && r.d === 0 && r.st === 3 && !stageSeqLog.some((x) => x.st === 3 && x.d === 0))) {
        if (!stageSeqLog.some((x) => x.st === r.st && x.seq.join() === r.seq.join())) stageSeqLog.push({ st: r.st, seq: r.seq, d: r.d, overlay: r.overlay });
        lastStage = r.stageNo;
      }
      if (r.overlay === 'playerTurn' && r.ct <= 90 && r.ct > 0) { vt.pressKey('Space'); counterPresses += 1; }
      if (r.overlay === 'bossTurn' && r.st === 3) {
        return { pumps: guard, stageSeqLog, counterPresses, startRow: r, detail: vt.detail() };
      }
      vt.pump(1);
    }
    return { error: 'not reached', pumps: guard, stageSeqLog, row: vt.row() };
  }, opts);
}

const report = { generatedAt: new Date().toISOString(), switchMessage: SWITCH_MSG, tests: {} };

/* ───────────────────────────── natural ───────────────────────────── */
if (want('natural')) {
  const { context, page, errors, dbRequests } = await newPage(0x9e3779b9);
  await openGearBattle(page, '불가능');
  const out = await page.evaluate(async () => {
    const vt = window.__vt; const scene = vt.getScene();
    const stageLog = []; const seenStage = new Set();
    const s3Frames = []; const s3Detail = {};
    const detailAt = new Set([1, 269, 270, 271, 272, 300, 306, 318, 330, 342, 360, 387, 388, 450, 451, 452, 540]);
    let lastD = -1; let transitionChanges = 0; let lastSeqKey = '';
    const slashFireEvents = []; const chainEngageEvents = []; const throwWaveEvents = [];
    let prev = { su: 0, sf: 0, cge: 0, t12: 0 };
    let s3EndRow = null; let counterFirst = null; let counterPresses = 0; const counterLog = [];
    const s4 = { startTick: null, seq: null, frames: 0, sawSlash: false, sawRotor: false, sawChain: false, sawThrow: false, rampageStartTick: null, rampagePhases: [], rampageEndTick: null, rampageFrames: 0 };
    let victory = null; let lastOverlay = 'bossTurn'; const overlayLog = [];
    let fxAt270 = null; let fxAt271 = null; let msgAt271 = null;
    let pumps = 0;
    for (let f = 0; f < 40000; f += 1) {
      pumps = f;
      scene.player.invuln = 90;
      const r = vt.row();
      if (r.overlay !== lastOverlay) { overlayLog.push({ tick: r.tick, from: lastOverlay, to: r.overlay, st: r.st, d: r.d, ct: r.ct }); lastOverlay = r.overlay; }
      if (r.overlay === 'bossTurn' && !seenStage.has(`start-${r.st}-${r.d}-${r.seq.join()}`) && r.d <= 1) {
        seenStage.add(`start-${r.st}-${r.d}-${r.seq.join()}`);
        stageLog.push({ tick: r.tick, st: r.st, d: r.d, seq: r.seq, rot: r.rot, t12: r.t12, hp: r.hp });
      }
      if (r.overlay === 'bossTurn' && r.st === 3) {
        const seqKey = r.seq.join('+');
        if (lastSeqKey && seqKey !== lastSeqKey) transitionChanges += 1;
        lastSeqKey = seqKey;
        if (r.d !== lastD) {
          lastD = r.d;
          s3Frames.push({ d: r.d, seq: seqKey, rot: r.rot, t12: r.t12, t9: r.t9, su: r.su, sf: r.sf, cga: r.cga, cge: r.cge, cgt: r.cgt, wind: r.wind, res: r.res, atk: r.atk, pt: r.pt, tick: r.tick, hp: r.hp, inv: r.inv });
          if (r.sf > prev.sf) slashFireEvents.push({ d: r.d, fired: r.sf - prev.sf, residues: r.res, windLeft: r.wind });
          if (r.cge > prev.cge) chainEngageEvents.push({ d: r.d, engaged: r.cge - prev.cge });
          if (r.t12 > prev.t12) throwWaveEvents.push({ d: r.d, n: r.t12 - prev.t12, t12: r.t12 });
          if (r.cga > prev.cga && r.d > 1) throwWaveEvents.push({ d: r.d, chainGearsActive: r.cga, total: r.cgt });
          prev = { su: r.su, sf: r.sf, cge: r.cge, t12: r.t12 };
          if (detailAt.has(r.d)) s3Detail[r.d] = vt.detail();
          if (r.d === 270) fxAt270 = vt.detail().fx;
          if (r.d === 271) { fxAt271 = vt.detail().fx; s3Detail[271] = vt.detail(); await vt.settle(4); msgAt271 = vt.msgDom(); }
          if (r.d === 540) s3EndRow = { row: r, next: null };
        }
      }
      if (r.overlay === 'playerTurn' && r.st === 3 && counterFirst === null) {
        counterFirst = { tick: r.tick, ct: r.ct, bh: r.bh, hp: r.hp, d: r.d };
      }
      if (r.overlay === 'bossTurn' && r.st === 4) {
        if (s4.startTick === null) { s4.startTick = r.tick; s4.seq = r.seq; }
        if (!r.ram) {
          s4.frames += 1;
          if (r.seq.includes('slash')) s4.sawSlash = true;
          if (r.rot > 0) s4.sawRotor = true;
          if (r.cga > 0) s4.sawChain = true;
          if (r.t12 > 0) s4.sawThrow = true;
        }
        if (r.ram) {
          if (s4.rampageStartTick === null) s4.rampageStartTick = { tick: r.tick, d: r.d, pt: r.pt, rt: r.rt };
          s4.rampageFrames += 1;
          if (s4.rampagePhases.length === 0 || s4.rampagePhases[s4.rampagePhases.length - 1].phase !== r.rph) {
            s4.rampagePhases.push({ phase: r.rph, tick: r.tick, rt: r.rt, d: r.d, seq: r.seq, t12: r.t12, rot: r.rot, cga: r.cga, su: r.su });
          }
          if (r.rph >= 0 && r.rt >= 120 + 1320 - 2 && s4.rampageEndTick === null) s4.rampageEndTick = r.tick;
        }
      }
      if (r.overlay === 'playerTurn' && r.ct <= 90 && r.ct > 0 && counterPresses < 12) { vt.pressKey('Space'); counterPresses += 1; if (counterLog.length < 6) counterLog.push({ tick: r.tick, ct: r.ct, st: r.st }); }
      if (r.overlay === 'victory') { victory = { tick: r.tick, bh: r.bh, st: r.st, d: r.d, hp: r.hp }; break; }
      if (r.overlay === 'defeat') { victory = { defeat: true, tick: r.tick, hp: r.hp }; break; }
      vt.pump(1);
    }
    await vt.settle(3);
    return { pumps, stageLog, s3Frames, s3Detail, transitionChanges, slashFireEvents, chainEngageEvents, throwWaveEvents, s3EndRow, counterFirst, counterPresses, counterLog, s4, victory, overlayLog, fxAt270, fxAt271, msgAt271, finalRow: vt.row(), msgDomFinal: vt.msgDom() };
  });
  // 검사 요약
  const frames = out.s3Frames;
  const d270 = out.s3Detail[270]; const d271 = out.s3Detail[271]; const d269 = out.s3Detail[269];
  // 표시 segmentTick: d=0은 3단계 시작 직후 히트스톱(4f, 전투 미진행), d=1..539는 bossTurn 진행 프레임,
  // d=540은 공격 창 종료→반격 전환 프레임(overlay playerTurn).
  const phase1 = frames.filter((x) => x.d >= 1 && x.d <= 270);
  const phase2 = frames.filter((x) => x.d >= 271 && x.d <= 539);
  const sfAt = (d) => (frames.find((x) => x.d === d)?.sf ?? null);
  const resAt = (d) => (frames.find((x) => x.d === d)?.res ?? null);
  const maxResAtFire = out.slashFireEvents.slice(0, 4).map((e) => Math.max(...e.residues.split(',').filter(Boolean).map(Number)));
  const ramPhases = out.s4.rampagePhases.filter((p) => p.phase >= 0);
  const checks = {
    s3BossTurnFrameRows: frames.filter((x) => x.d >= 1).length === 539 && frames.filter((x) => x.d === 0).length >= 1,
    phase1_270: phase1.length === 270 && phase1.every((x) => x.seq === 'rotor+throw'),
    phase2_269plusEnd: phase2.length === 269 && phase2.every((x) => x.seq === 'throw+slash+chain'),
    transitionExactlyOnce: out.transitionChanges === 1,
    d269State: d269 && d269.seq.join('+') === 'rotor+throw' && d269.rotors.length === 1 && d269.slashes.length === 0 && d269.chainGears.length === 0 && d269.segmentTick === 269 && d269.attackTimer === 271,
    d270StateBeforeSwitch: d270 && d270.seq.join('+') === 'rotor+throw' && d270.rotors.length === 1 && d270.slashes.length === 0 && d270.chainGears.length === 0 && d270.segmentTick === 270 && d270.attackTimer === 270 && d270.thrown.filter((t) => t.r !== 9).length > 0,
    d271StateAfterSwitch: d271 && d271.seq.join('+') === 'throw+slash+chain' && d271.segmentTick === 271 && d271.attackTimer === 269 && d271.rotors.length === 0,
    d271FreshThrown: d271 && d271.thrown.length === 4 && d271.thrown.every((t) => t.r === 12 && t.age === 1 && !t.ret && t.ox === 240 && t.oy === 110 && t.cd === 0),
    d271SlashWindup: d271 && d271.slashes.length === 4 && d271.slashes.every((s) => !s.fired && s.w === 39) && JSON.stringify(d271.slashes.map((s) => s.windup).sort((a, b) => a - b)) === JSON.stringify([35, 47, 59, 71]),
    d271ChainGears: d271 && d271.chainGears.length === 4 && d271.chainGears.every((x) => x.active && !x.engaged && !x.shotsFired && x.shots === 5) && JSON.stringify(d271.chainGears.map((x) => x.engageAt).sort((a, b) => a - b)) === JSON.stringify([17, 35, 53, 71]),
    d271NoChainBulletsYet: d271 && d271.thrown.filter((t) => t.r === 9).length === 0,
    noRotorAfterSwitch: phase2.every((x) => x.rot === 0),
    phase2NoChainBulletBeforeEngage: phase2.filter((x) => x.d < 288).every((x) => x.t9 === 0),
    firstSlashFireDs: JSON.stringify(out.slashFireEvents.slice(0, 4).map((e) => e.d)) === JSON.stringify([306, 318, 330, 342]),
    firstSlashFiresOneEach: out.slashFireEvents.slice(0, 4).every((e) => e.fired === 1),
    slashResidue45AtFire: JSON.stringify(maxResAtFire) === JSON.stringify([45, 45, 45, 45]),
    slashLifetime45: sfAt(305) === 0 && sfAt(306) === 1 && sfAt(317) === 1 && sfAt(318) === 2 && sfAt(350) === 4 && sfAt(351) === 3 && sfAt(362) === 3 && sfAt(363) === 2 && sfAt(374) === 2 && sfAt(375) === 1 && sfAt(386) === 1 && sfAt(387) === 0 && resAt(350) === '1,13,25,37',
    restartAt451: d271 && out.s3Detail[451] && out.s3Detail[451].slashes.length === 4 && out.s3Detail[451].slashes.every((s) => !s.fired) && JSON.stringify(out.s3Detail[451].slashes.map((s) => s.windup).sort((a, b) => a - b)) === JSON.stringify([35, 47, 59, 71]) && out.s3Detail[451].chainGears.filter((x) => x.active).every((x) => !x.engaged && !x.shotsFired),
    secondSlashFireDs: JSON.stringify(out.slashFireEvents.slice(4, 8).map((e) => e.d)) === JSON.stringify([486, 498, 510, 522]),
    d450BeforeRestart: out.s3Detail[450] && out.s3Detail[450].slashes.length === 0 && out.s3Detail[450].chainGears.every((x) => !x.active),
    switchMessageDom: out.msgAt271 === SWITCH_MSG,
    fxNoNewEffectsAtSwitch: out.fxAt271 && out.fxAt271.freeze === 0 && out.fxAt271.flash === 0 && out.fxAt271.shake === 0 && out.fxAt271.waves === 0 && out.fxAt270 && out.fxAt270.freeze === 0 && out.fxAt270.flash === 0 && out.fxAt270.shake === 0,
    counterEntersPlayerTurn: out.counterFirst && out.counterFirst.ct === 269 && out.counterFirst.bh === 2 && out.counterFirst.d === 540,
    s4StartsAfterCounter: (() => { const tr = out.overlayLog.find((o) => o.to === 'transition' && o.st === 4); return !!tr && out.s4.startTick !== null; })(),
    s4BaselineSeq: out.s4.seq && out.s4.seq.join('+') === 'rotor+throw+chain' && !out.s4.sawSlash && out.s4.sawRotor && out.s4.sawChain && out.s4.sawThrow,
    s4WindowFrames: out.s4.frames === 543 && (out.s4.rampageStartTick.tick - out.s4.startTick) === 543,
    s4AttackWindow540: (out.s4.rampageStartTick.tick - out.s4.startTick - 4) === 539,
    rampageStartedAfterS4: out.s4.rampageStartTick !== null && out.s4.rampageStartTick.rt === 0,
    rampageWarn120: ramPhases.length > 0 && ramPhases[0].rt === 120 && (ramPhases[0].tick - out.s4.rampageStartTick.tick) === 127,
    rampageFivePhases: ramPhases.length === 5 && ramPhases.map((p) => p.phase).join(',') === '0,1,2,3,4' && JSON.stringify(ramPhases.map((p) => p.rt)) === JSON.stringify([120, 330, 720, 1050, 1290]) && JSON.stringify(ramPhases.map((p) => p.seq.join('+'))) === JSON.stringify(['throw+chain', 'rotor+throw', 'slash+chain', 'throw+chain', 'slash']),
    victory: out.victory && out.victory.bh === 4 && out.victory.st === 4 && out.victory.tick === 4497,
  };
  const allOk = Object.values(checks).every(Boolean);
  report.tests.natural = { allOk, checks, summary: {
    s3Frames: frames.length, transitionChanges: out.transitionChanges,
    d269: d269 && { seq: d269.seq, rotors: d269.rotors.length, thrown: d269.thrown.length, slashes: d269.slashes.length, chainGears: d269.chainGears.length, tick: d269.tick },
    d270: d270 && { seq: d270.seq, rotors: d270.rotors.length, thrown: d270.thrown.length, t12: d270.thrown.filter((t) => t.r !== 9).length, tick: d270.tick },
    d271: d271 && { seq: d271.seq, rotors: d271.rotors.length, thrown: d271.thrown.length, slashes: d271.slashes, chainGears: d271.chainGears, tick: d271.tick },
    slashFireEvents: out.slashFireEvents, chainEngageEvents: out.chainEngageEvents, throwWaveEvents: out.throwWaveEvents.slice(0, 12),
    s3EndCounter: out.counterFirst, counterPresses: out.counterPresses, s4: { startTick: out.s4.startTick, seq: out.s4.seq, frames: out.s4.frames, rampageStartTick: out.s4.rampageStartTick, rampagePhases: ramPhases.map((p) => ({ p: p.phase, tick: p.tick, rt: p.rt, d: p.d, seq: p.seq.join('+') })) },
    victory: out.victory, fxAt270: out.fxAt270, fxAt271: out.fxAt271, msgAt271: out.msgAt271, overlayLog: out.overlayLog,
  }, s3Frames: out.s3Frames, s3Detail: out.s3Detail, pageErrors: errors.slice(0, 3), dbRequests: dbRequests.slice(0, 5) };
  console.log('natural', JSON.stringify({ allOk, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k), votes: out.victory, slashFires: out.slashFireEvents.map((e) => e.d), transitions: out.transitionChanges, errors: errors.length }));
  await context.close();
}

/* ───────────────────────────── ghost ───────────────────────────── */
if (want('ghost')) {
  for (const kind of ['rotor', 'thrown']) {
    const { context, page, errors, dbRequests } = await newPage(0x9e3779b9);
    await openGearBattle(page, '불가능');
    const out = await page.evaluate(async (kind) => {
      const vt = window.__vt; const scene = vt.getScene();
      // 270f(전환 직전)까지 무적 강제 진행
      let guard = 0; let at270 = null;
      for (; guard < 12000; guard += 1) {
        scene.player.invuln = 90;
        const r = vt.row();
        if (r.overlay === 'playerTurn' && r.ct <= 90 && r.ct > 0) vt.pressKey('Space');
        if (r.overlay === 'bossTurn' && r.st === 3 && r.d === 270 && r.seq.includes('rotor')) { at270 = vt.detail(); break; }
        vt.pump(1);
      }
      if (!at270) return { error: 'no 270' };
      let ghostPoint = null; let target = null; let wouldHit = false; let geometry = null;
      if (kind === 'rotor') {
        const r = at270.rotors[0];
        const arcR = r.outerR - r.armWidth / 2;
        const toothSweep = (Math.PI * 2) / r.teeth;
        const teethPts = [];
        for (let t = 0; t < r.teeth; t += 1) {
          const a = r.angle + t * toothSweep;
          const x = r.cx + arcR * Math.cos(a); const y = r.cy + arcR * Math.sin(a);
          if (x >= 14 && x <= 466 && y >= 14 && y <= 466) teethPts.push({ t, a, x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100, dFromBoss: Math.round(Math.hypot(x - 240, y - 110) * 100) / 100 });
        }
        teethPts.sort((a, b) => b.dFromBoss - a.dFromBoss);
        target = teethPts[0];
        ghostPoint = { x: target.x, y: target.y };
        // 옛 판정식(같은 식)으로 이 점이 이빨 호 위 → distanceToArc 0 ≤ collisionRadius(7 + armWidth/2)
        const collisionRadius = 7 + r.armWidth / 2;
        wouldHit = 0 <= collisionRadius;
        geometry = { rotor: r, arcRadius: arcR, collisionRadius, toothHalfDeg: Math.round(((toothSweep / 2) - ((r.gapDeg * Math.PI) / 180) / 2) * 180 / Math.PI * 100) / 100, chosenTooth: target };
      } else {
        const cands = at270.thrown.filter((t) => t.r === 12 && t.cd === 0 && t.x >= 14 && t.x <= 466 && t.y >= 14 && t.y <= 466 && Math.hypot(t.x - 240, t.y - 110) > 120);
        target = cands.sort((a, b) => Math.hypot(b.x - 240, b.y - 110) - Math.hypot(a.x - 240, a.y - 110))[0] ?? null;
        if (!target) return { error: 'no thrown candidate', thrown: at270.thrown };
        ghostPoint = { x: target.x, y: target.y };
        wouldHit = true; // 같은 좌표 = 중심거리 0 < 12 + 7
        geometry = { target, collisionRadius: 12 + 7, distFromBoss: Math.round(Math.hypot(target.x - 240, target.y - 110) * 100) / 100 };
      }
      // 플레이어를 그 지점에 두고 전환 프레임 진행
      scene.player.x = ghostPoint.x; scene.player.y = ghostPoint.y;
      scene.playerHp = 5; scene.player.hp = 5; scene.player.invuln = 0; scene.hurtFlash = 0;
      const hpBefore = scene.player.hp;
      vt.pump(1);
      const after1 = vt.detail();
      const hitAtTransition = after1.hp < hpBefore;
      // 새 투척(보스→플레이어) 도달 예상 프레임: 거리/3.8 이전 구간에서 피격이 나오면 유령 판정
      const distBoss = Math.hypot(ghostPoint.x - 240, ghostPoint.y - 110);
      const expectedArrival = Math.max(1, Math.ceil((distBoss - 12 - 7 - 3.8) / 3.8));
      const watch = Math.min(10, Math.max(1, expectedArrival - 2));
      const hps = [after1.hp];
      let firstHitIdx = -1;
      for (let i = 0; i < watch; i += 1) { vt.pump(1); const hp = scene.player.hp; hps.push(hp); if (hp < 5 && firstHitIdx < 0) firstHitIdx = i + 1; }
      return {
        kind, guard, ghostPoint, geometry, wouldHitOldState: wouldHit, expectedArrival, watchFrames: watch,
        after1: { tick: after1.tick, d: after1.segmentTick, seq: after1.seq, rotors: after1.rotors.length, thrown: after1.thrown.length, hp: after1.hp, inv: after1.invuln, px: after1.px, py: after1.py },
        hitAtTransition, hps, firstHitIdx, anyHitInWatch: hps.some((h) => h < 5),
      };
    }, kind);
    const checks = {
      found270: !out.error,
      oldStateWouldHit: out.wouldHitOldState === true,
      noHitAtTransition: out.hitAtTransition === false,
      noGhostHitInWatch: out.anyHitInWatch === false && out.watchFrames >= 5,
      rotorCleared: kind !== 'rotor' || (out.after1 && out.after1.rotors === 0),
      oldThrownCleared: kind !== 'thrown' || (out.after1 && out.after1.thrown === 4),
      switchedOnce: out.after1 && out.after1.d === 271 && out.after1.seq.join('+') === 'throw+slash+chain',
    };
    const allOk = Object.values(checks).every(Boolean);
    report.tests[`ghost-${kind}`] = { allOk, checks, ...out, pageErrors: errors.slice(0, 3), dbRequests: dbRequests.slice(0, 5) };
    console.log(`ghost-${kind}`, JSON.stringify({ allOk, checks, ghostPoint: out.ghostPoint, after1: out.after1, hitAtTransition: out.hitAtTransition, hps11: out.hps11, errors: errors.length }));
    await context.close();
  }
}

/* ───────────────────────────── multiHz ───────────────────────────── */
if (want('multiHz')) {
  const modes = [
    { name: '30Hz', hz: 30 }, { name: '60Hz', hz: 60 }, { name: '120Hz', hz: 120 }, { name: '144Hz', hz: 144 },
    { name: 'irregular', dts: [9, 16.6, 31, 8.4, 22, 12.5, 17, 16.7, 14, 19.3, 25, 7.8, 16.7] },
  ];
  const results = {};
  for (const m of modes) {
    const { context, page, errors, dbRequests } = await newPage(0x9e3779b9, { width: 1280, height: 900 }, m);
    await openGearBattle(page, '불가능');
    const out = await page.evaluate(async () => {
      const vt = window.__vt; const scene = vt.getScene();
      let pumps = 0; let guard = 0; let transitions = 0; let lastSeq = '';
      const states = {}; let at270Seen = false; let dSeq = [];
      for (; guard < 40000; guard += 1) {
        scene.player.invuln = 90;
        const r = vt.row();
        if (r.overlay === 'playerTurn' && r.ct <= 90 && r.ct > 0) vt.pressKey('Space');
        if (r.overlay === 'bossTurn' && r.st === 3) {
          const key = r.seq.join('+');
          if (lastSeq && key !== lastSeq) transitions += 1;
          lastSeq = key;
          if (r.d === 1 && !states[1]) states[1] = vt.sig();
          if (r.d === 269 && !states[269]) states[269] = vt.sig();
          if (r.d === 270 && !states[270]) { states[270] = vt.sig(); at270Seen = true; }
          if (r.d === 271 && !states[271]) {
            states[271] = vt.sig();
            states['detail271'] = { tick: r.tick, pt: r.pt, atk: r.atk, seq: r.seq, rot: r.rot, t12: r.t12, su: r.su, sf: r.sf, cga: r.cga, wind: r.wind, tickVt: Math.round(vt.vt) };
            // 280까지 진행해 검격 fire 전 초기 상태 확인
            let p2 = 0;
            while (p2 < 400) { scene.player.invuln = 90; vt.pump(1); p2 += 1; const r2 = vt.row(); if (r2.overlay === 'bossTurn' && r2.st === 3 && r2.d >= 272) break; }
            states['d272'] = vt.sig();
            return { guard, pumpsUsed: guard, transitions, states, vtAt271: Math.round(vt.vt), at270Seen };
          }
        }
        vt.pump(1);
      }
      return { error: 'not reached', guard, transitions, states };
    });
    results[m.name] = { ...out, pageErrors: errors.slice(0, 2), dbRequests: dbRequests.slice(0, 3) };
    console.log('multiHz', m.name, JSON.stringify({ pumps: out.pumpsUsed, transitions: out.transitions, vtAt271: out.vtAt271, err: out.error ?? null, errs: errors.length }));
    await context.close();
  }
  const ref = results['60Hz'];
  const core271 = (x) => x && JSON.stringify({ pt: x.pt, atk: x.atk, seq: x.seq, rot: x.rot, t12: x.t12, su: x.su, sf: x.sf, cga: x.cga, wind: x.wind });
  const checks = {
    allReached271: modes.every((m) => results[m.name].states && results[m.name].states['271']),
    allTransitionOnce: modes.every((m) => results[m.name].transitions === 1),
    sameStateD1: modes.every((m) => results[m.name].states['1'] === ref.states['1']),
    sameStateD269: modes.every((m) => results[m.name].states['269'] === ref.states['269']),
    sameStateD270: modes.every((m) => results[m.name].states['270'] === ref.states['270']),
    sameStateD271: modes.every((m) => results[m.name].states['271'] === ref.states['271']),
    sameStateD272: modes.every((m) => results[m.name].states['d272'] === ref.states['d272']),
    allAt271Details: modes.every((m) => results[m.name].states['detail271'] && results[m.name].states['detail271'].seq.join('+') === 'throw+slash+chain' && results[m.name].states['detail271'].rot === 0 && results[m.name].states['detail271'].wind === '35,47,59,71' && core271(results[m.name].states['detail271']) === core271(ref.states['detail271'])),
  };
  const allOk = Object.values(checks).every(Boolean);
  report.tests.multiHz = { allOk, checks, modes: Object.fromEntries(modes.map((m) => [m.name, { pumpsUsed: results[m.name].pumpsUsed, transitions: results[m.name].transitions, detail271: results[m.name].states?.['detail271'], pageErrors: results[m.name].pageErrors, dbRequests: results[m.name].dbRequests }])) };
  console.log('multiHz-all', JSON.stringify({ allOk, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) }));
}

/* ───────────────────────────── pause ───────────────────────────── */
if (want('pause')) {
  const out = {};
  for (const targetD of [269, 270, 271]) {
    const { context, page, errors, dbRequests } = await newPage(0x9e3779b9);
    await openGearBattle(page, '불가능');
    const r = await page.evaluate(async (targetD) => {
      const vt = window.__vt; const scene = vt.getScene();
      let guard = 0; let before = null;
      for (; guard < 20000; guard += 1) {
        scene.player.invuln = 90;
        const row = vt.row();
        if (row.overlay === 'playerTurn' && row.ct <= 90 && row.ct > 0) vt.pressKey('Space');
        if (row.overlay === 'bossTurn' && row.st === 3 && row.d === targetD) { before = vt.detail(); break; }
        vt.pump(1);
      }
      if (!before) return { error: 'not found' };
      vt.setHidden(true);
      await vt.settle(4);
      const pausedRow0 = vt.row();
      const msgPaused = vt.msgDom();
      const btnExists = !!([...document.querySelectorAll('button')].find((b) => b.textContent?.includes('계속하기')));
      for (let i = 0; i < 40; i += 1) vt.pump(1);
      const pausedRow40 = vt.row();
      const frozenOk = pausedRow40.d === pausedRow0.d && pausedRow40.atk === pausedRow0.atk && pausedRow40.pt === pausedRow0.pt && pausedRow40.overlay === 'paused' && pausedRow40.t12 === pausedRow0.t12;
      vt.setHidden(false);
      const btn = [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('계속하기'));
      btn?.click();
      await vt.settle(4);
      const afterResume = vt.row();
      // 재개 후 전환 경계까지 추적
      let transitions = 0; let lastSeq = afterResume.seq.join('+'); let at271 = null; let phase1Frames = 0; let guard2 = 0; let tickAtResume = afterResume.tick;
      let dSeen = new Set(); let prevD = afterResume.d;
      for (; guard2 < 2000; guard2 += 1) {
        scene.player.invuln = 90;
        const row = vt.row();
        if (row.overlay === 'bossTurn' && row.st === 3) {
          const key = row.seq.join('+');
          if (key !== lastSeq) { transitions += 1; lastSeq = key; }
          if (row.d !== prevD) { if (row.d <= 270) phase1Frames += 1; prevD = row.d; }
          if (row.d === 271 && !at271) { at271 = { ...vt.detail(), tickAtResume }; break; }
          if (row.d === 540 || row.overlay === 'playerTurn') break;
        }
        vt.pump(1);
      }
      return {
        targetD, before: { d: before.segmentTick, seq: before.seq, tick: before.tick, atk: before.attackTimer, pt: before.patternTick, rot: before.rotors.length, t12: before.thrown.length, sl: before.slashes.length, cg: before.chainGears.length },
        pausedRow0: { d: pausedRow0.d, atk: pausedRow0.atk, pt: pausedRow0.pt, tick: pausedRow0.tick, overlay: pausedRow0.overlay }, msgPaused, btnExists, pausedRow40: { d: pausedRow40.d, atk: pausedRow40.atk, pt: pausedRow40.pt, tick: pausedRow40.tick, t12: pausedRow40.t12, overlay: pausedRow40.overlay },
        frozenOk, afterResume: { d: afterResume.d, overlay: afterResume.overlay, inv: afterResume.inv, tick: afterResume.tick },
        transitions, phase1Frames, at271: at271 && { tick: at271.tick, d: at271.segmentTick, atk: at271.attackTimer, pt: at271.patternTick, seq: at271.seq, rot: at271.rotors.length, t12: at271.thrown.length, wind: at271.slashes.map((s) => s.windup).sort((a, b) => a - b), cg: at271.chainGears.map((x) => x.engageAt).sort((a, b) => a - b), slCount: at271.slashes.length },
      };
    }, targetD);
    const expSeqBefore = targetD <= 270 ? 'rotor+throw' : 'throw+slash+chain';
    const checks = {
      found: !r.error,
      pausedOverlay: r.pausedRow0 && r.pausedRow0.overlay === 'paused' && r.btnExists === true,
      frozenWhilePaused: r.frozenOk === true,
      resumedOverlayBossTurn: r.afterResume && r.afterResume.overlay === 'bossTurn',
      transitionsAfterResume: targetD === 271 ? r.transitions === 0 : r.transitions === 1,
      at271State: r.at271 && r.at271.seq.join('+') === 'throw+slash+chain' && r.at271.rot === 0 && r.at271.t12 === 4 && JSON.stringify(r.at271.wind) === JSON.stringify([35, 47, 59, 71]) && JSON.stringify(r.at271.cg) === JSON.stringify([17, 35, 53, 71]),
      beforeSeqMatches: targetD <= 270 ? (r.before && r.before.seq.join('+') === 'rotor+throw') : (r.before && r.before.seq.join('+') === 'throw+slash+chain'),
    };
    const allOk = Object.values(checks).every(Boolean);
    out[`pauseAt${targetD}`] = { allOk, checks, ...r, pageErrors: errors.slice(0, 2), dbRequests: dbRequests.slice(0, 3) };
    console.log(`pause@${targetD}`, JSON.stringify({ allOk, checks, transitions: r.transitions, at271: r.at271 && { d: r.at271.d, atk: r.at271.atk, t12: r.at271.t12, wind: r.at271.wind }, errors: errors.length }));
    await context.close();
  }
  report.tests.pause = out;
}

/* ───────────────────────────── hitstop / hit ───────────────────────────── */
if (want('hitstop')) {
  // A) 전환 직전(270f) 3프레임 히트스톱 주입 → 전환은 1회, 경계 상태 보존
  {
    const { context, page, errors, dbRequests } = await newPage(0x9e3779b9);
    await openGearBattle(page, '불가능');
    const out = await page.evaluate(async () => {
      const vt = window.__vt; const scene = vt.getScene();
      let guard = 0;
      for (; guard < 20000; guard += 1) {
        scene.player.invuln = 90;
        const row = vt.row();
        if (row.overlay === 'playerTurn' && row.ct <= 90 && row.ct > 0) vt.pressKey('Space');
        if (row.overlay === 'bossTurn' && row.st === 3 && row.d === 270) break;
        vt.pump(1);
      }
      const before = vt.detail();
      scene.fx.freeze = 3;
      const trace = [];
      for (let i = 0; i < 8; i += 1) { scene.player.invuln = 90; vt.pump(1); const d = vt.detail(); trace.push({ i, d: d.segmentTick, atk: d.attackTimer, pt: d.patternTick, frz: d.fx.freeze, seq: d.seq.join('+'), rot: d.rotors.length, sl: d.slashes.length, cg: d.chainGears.length }); }
      return { before: { d: before.segmentTick, atk: before.attackTimer, pt: before.patternTick, tick: before.tick, seq: before.seq }, trace };
    });
    const frozenFrames = out.trace.filter((t) => t.frz > 0);
    const seqChanges = out.trace.filter((t, i) => i > 0 && t.seq !== out.trace[i - 1].seq);
    const checks = {
      threeFrozenFrames: frozenFrames.length === 2 && out.trace[0].frz === 2 && out.trace[1].frz === 1 && out.trace[2].frz === 0,
      stateFrozenDuringHitstop: out.trace.slice(0, 3).every((t) => t.d === 270 && t.atk === 270 && t.pt === out.before.pt && t.seq === 'rotor+throw'),
      switchedRightAfterFreeze: out.trace[3].d === 271 && out.trace[3].seq === 'throw+slash+chain' && out.trace[3].atk === 269 && out.trace[3].rot === 0 && out.trace[3].sl === 4 && out.trace[3].cg === 4 && out.trace[3].pt === out.before.pt + 1,
      switchedOnce: seqChanges.length === 1 && seqChanges[0].i === 3,
      continuesAfter: out.trace.some((t) => t.d === 272 && t.seq === 'throw+slash+chain' && t.atk === 268),
    };
    const allOk = Object.values(checks).every(Boolean);
    report.tests.hitstopAt270 = { allOk, checks, ...out, pageErrors: errors.slice(0, 2), dbRequests: dbRequests.slice(0, 3) };
    console.log('hitstopAt270', JSON.stringify({ allOk, checks, trace: out.trace, errors: errors.length }));
    await context.close();
  }
  // B) 전환 전 피격(프레임 270 = 269f 표시 상태에서 잔존 투척 기어 위) → 피해 1회 후 전환 1회 정상
  {
    const { context, page, errors, dbRequests } = await newPage(0x9e3779b9);
    await openGearBattle(page, '불가능');
    const out = await page.evaluate(async () => {
      const vt = window.__vt; const scene = vt.getScene();
      let guard = 0;
      for (; guard < 20000; guard += 1) {
        scene.player.invuln = 90;
        const row = vt.row();
        if (row.overlay === 'playerTurn' && row.ct <= 90 && row.ct > 0) vt.pressKey('Space');
        const det = vt.detail();
        const t = det.thrown.find((x) => x.r === 12 && x.cd === 0 && x.x >= 14 && x.x <= 466 && x.y >= 14 && x.y <= 466 && Math.hypot(x.x - 240, x.y - 110) > 60);
        if (det.stageNo === 3 && det.overlay === 'bossTurn' && det.segmentTick === 269 && t) {
          scene.player.x = t.x; scene.player.y = t.y; scene.playerHp = 5; scene.player.hp = 5; scene.player.invuln = 0; scene.hurtFlash = 0;
          const before = { d: det.segmentTick, hp: scene.player.hp, pt: det.patternTick, atk: det.attackTimer };
          scene.player.invuln = 0;
          vt.pump(1); // 전환 직전 프레임(270) — 피격 기대
          const afterHit = vt.detail();
          scene.player.invuln = 90;
          vt.pump(1); // 전환 프레임
          const afterSwitch = vt.detail();
          return { before, afterHit: { d: afterHit.segmentTick, hp: afterHit.hp, inv: afterHit.invuln, pt: afterHit.patternTick, atk: afterHit.attackTimer, seq: afterHit.seq, rot: afterHit.rotors.length }, afterSwitch: { d: afterSwitch.segmentTick, hp: afterSwitch.hp, inv: afterSwitch.invuln, pt: afterSwitch.patternTick, atk: afterSwitch.attackTimer, seq: afterSwitch.seq, rot: afterSwitch.rotors.length, sl: afterSwitch.slashes.length, cg: afterSwitch.chainGears.length, t12: afterSwitch.thrown.length } };
        }
        vt.pump(1);
      }
      return { error: 'no candidate frame' };
    });
    const checks = {
      hitBeforeSwitch: !out.error && out.afterHit && out.afterHit.hp === 4 && out.afterHit.inv >= 89,
      hitFrameStillPhase1: out.afterHit && out.afterHit.seq.join('+') === 'rotor+throw' && out.afterHit.d === 270 && out.afterHit.atk === 270 && out.afterHit.pt === out.before.pt + 1,
      switchNextFrameOnceNormal: out.afterSwitch && out.afterSwitch.d === 271 && out.afterSwitch.seq.join('+') === 'throw+slash+chain' && out.afterSwitch.rot === 0 && out.afterSwitch.sl === 4 && out.afterSwitch.cg === 4 && out.afterSwitch.t12 === 4 && out.afterSwitch.atk === 269,
      hpUnchangedAtSwitch: out.afterSwitch && out.afterSwitch.hp === 4,
    };
    const allOk = Object.values(checks).every(Boolean);
    report.tests.hitBeforeSwitch = { allOk, checks, ...out, pageErrors: errors.slice(0, 2), dbRequests: dbRequests.slice(0, 3) };
    console.log('hitBeforeSwitch', JSON.stringify({ allOk, checks, afterHit: out.afterHit, afterSwitch: out.afterSwitch, errors: errors.length }));
    await context.close();
  }
}

/* ───────────────────────────── input ───────────────────────────── */
if (want('input')) {
  const { context, page, errors, dbRequests } = await newPage(0x9e3779b9);
  await openGearBattle(page, '불가능');
  const out = await page.evaluate(async () => {
    const vt = window.__vt; const scene = vt.getScene();
    let guard = 0;
    for (; guard < 20000; guard += 1) {
      scene.player.invuln = 90;
      const row = vt.row();
      if (row.overlay === 'playerTurn' && row.ct <= 90 && row.ct > 0) vt.pressKey('Space');
      if (row.overlay === 'bossTurn' && row.st === 3 && row.d === 260) break;
      vt.pump(1);
    }
    const res = {};
    // 전환 전(260→268: 9게임프레임) ArrowRight
    vt.keyDown('ArrowRight');
    const x0 = scene.player.x; let gframes = 0; let prevD = vt.row().d;
    while (gframes < 9) { vt.pump(1); const d = vt.row().d; if (d !== prevD) { gframes += 1; prevD = d; } }
    res.before = { dx: Math.round((scene.player.x - x0) * 100) / 100, gframes: vt.row().d - 260, keys: scene.keys.size };
    vt.keyUp('ArrowRight');
    const xRel = scene.player.x; vt.pump(3); res.afterReleaseDrift = Math.round((scene.player.x - xRel) * 100) / 100;
    // 전환 직전(270 표시)에서 다시 누른 상태로 전환 프레임 통과
    while (!(vt.row().d === 270 && vt.row().seq.includes('rotor'))) vt.pump(1);
    vt.keyDown('ArrowRight');
    const x1 = scene.player.x; let f = 0; let ticks0 = scene.tick;
    while (f < 10) { vt.pump(1); f += 1; }
    res.aroundSwitch = { dx: Math.round((scene.player.x - x1) * 100) / 100, ticks: scene.tick - ticks0, d: vt.row().d, seq: vt.row().seq.join('+'), keys: scene.keys.size };
    vt.keyUp('ArrowRight');
    res.afterSwitchKeys = scene.keys.size;
    // 반대 방향
    const x2 = scene.player.x; vt.keyDown('ArrowLeft'); let f2 = 0;
    while (f2 < 10) { vt.pump(1); f2 += 1; }
    vt.keyUp('ArrowLeft');
    res.left = { dx: Math.round((scene.player.x - x2) * 100) / 100 };
    // 일시정지 중 키 입력 → 재개 후 자동 이동 0 (입력 고착 0)
    vt.keyDown('ArrowRight');
    vt.setHidden(true); await vt.settle(4);
    const x3 = scene.player.x; const keysPaused = scene.keys.size;
    vt.setHidden(false);
    const btn = [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('계속하기')); btn?.click();
    await vt.settle(4);
    for (let i = 0; i < 12; i += 1) { scene.player.invuln = 90; vt.pump(1); }
    res.pauseClear = { keysPaused, keysAfterResume: scene.keys.size, driftAfterResume: Math.round((scene.player.x - x3) * 100) / 100 };
    vt.keyUp('ArrowRight');
    return res;
  });
  const checks = {
    moveBefore: Math.abs(out.before.dx - 9 * 2.6) < 0.6,
    noDriftAfterRelease: Math.abs(out.afterReleaseDrift) < 0.01,
    moveAroundSwitch: out.aroundSwitch.seq === 'throw+slash+chain' && out.aroundSwitch.ticks === 10 && Math.abs(out.aroundSwitch.dx - 10 * 2.6) < 0.65,
    keyHeldAcrossSwitch: out.aroundSwitch.keys === 1,
    noStuckAfterKeyUp: out.afterSwitchKeys === 0,
    moveLeftNormal: Math.abs(out.left.dx + 10 * 2.6) < 0.65,
    pausedClearsKeys: out.pauseClear.keysPaused === 0 && out.pauseClear.keysAfterResume === 0 && Math.abs(out.pauseClear.driftAfterResume) < 0.01,
  };
  const allOk = Object.values(checks).every(Boolean);
  report.tests.input = { allOk, checks, ...out, pageErrors: errors.slice(0, 2), dbRequests: dbRequests.slice(0, 3) };
  console.log('input', JSON.stringify({ allOk, checks, out, errors: errors.length }));
  await context.close();
}

/* ───────────────────────────── mobile ───────────────────────────── */
if (want('mobile')) {
  const out = {};
  for (const [vp, w, h] of [['390x844', 390, 844], ['320x568', 320, 568]]) {
    const { context, page, errors, dbRequests } = await newPage(0x9e3779b9, { width: w, height: h });
    await openGearBattle(page, '불가능');
    const r = await page.evaluate(async () => {
      const vt = window.__vt; const scene = vt.getScene();
      let guard = 0; let msgBefore = null;
      for (; guard < 20000; guard += 1) {
        scene.player.invuln = 90;
        const row = vt.row();
        if (row.overlay === 'playerTurn' && row.ct <= 90 && row.ct > 0) vt.pressKey('Space');
        if (row.overlay === 'bossTurn' && row.st === 3 && row.d === 270 && row.seq.includes('rotor')) { msgBefore = vt.msgDom(); break; }
        vt.pump(1);
      }
      scene.player.invuln = 90; vt.pump(1);
      await vt.settle(4);
      const p = [...document.querySelectorAll('p')].find((el) => (el.className || '').includes('min-w-0'));
      const cs = p ? getComputedStyle(p) : null;
      const rect = p ? p.getBoundingClientRect() : null;
      const bar = p ? p.parentElement : null; const barRect = bar ? bar.getBoundingClientRect() : null;
      const lh = cs ? parseFloat(cs.lineHeight) : 0;
      const out = {
        d: vt.row().d, seq: vt.row().seq.join('+'),
        msgBefore, msgAfter: p ? p.textContent : null,
        fontSize: cs?.fontSize ?? null, lineHeight: cs?.lineHeight ?? null, wordBreak: cs?.wordBreak ?? null,
        clientWidth: p?.clientWidth ?? null, scrollWidth: p?.scrollWidth ?? null, clientHeight: p?.clientHeight ?? null, scrollHeight: p?.scrollHeight ?? null,
        lines: rect && lh ? Math.round(rect.height / lh) : null,
        rect: rect && { x: Math.round(rect.x), y: Math.round(rect.y), w: Math.round(rect.width), h: Math.round(rect.height) },
        barRect: barRect && { x: Math.round(barRect.x), y: Math.round(barRect.y), w: Math.round(barRect.width), h: Math.round(barRect.height) },
        overflowX: p ? p.scrollWidth > p.clientWidth + 1 : null,
        overflowY: p ? p.scrollHeight > p.clientHeight + 1 : null,
        barOverflowX: bar ? bar.scrollWidth > bar.clientWidth + 1 : null,
        docScrollW: document.documentElement.scrollWidth, innerW: window.innerWidth,
        rectInViewport: rect ? (rect.x >= 0 && rect.right <= window.innerWidth + 0.5 && rect.y >= 0 && rect.bottom <= window.innerHeight + 0.5) : null,
        visible: p ? !!(p.offsetWidth || p.offsetHeight || p.getClientRects().length) : null,
      };
      return out;
    });
    await page.screenshot({ path: join(OUT, `mobile-${vp}-switch-message.png`) });
    const checks = {
      msgAfterCorrect: r.msgAfter === SWITCH_MSG,
      msgBeforeDifferent: r.msgBefore && r.msgBefore !== SWITCH_MSG,
      noOverflowX: r.overflowX === false && r.barOverflowX === false && r.docScrollW <= r.innerW + 1,
      noOverflowY: r.overflowY === false,
      inViewport: r.rectInViewport === true && r.visible === true,
      fontOk: r.fontSize === '14px',
      wrappedToMultipleLinesOrFits: r.lines !== null && r.lines >= 1 && r.rect.h < 120,
    };
    const allOk = Object.values(checks).every(Boolean);
    out[vp] = { allOk, checks, ...r, pageErrors: errors.slice(0, 2), dbRequests: dbRequests.slice(0, 3) };
    console.log('mobile', vp, JSON.stringify({ allOk, checks, msgAfter: r.msgAfter, lines: r.lines, fontSize: r.fontSize, rect: r.rect, barRect: r.barRect, overflowX: r.overflowX, overflowY: r.overflowY, errs: errors.length }));
    await context.close();
  }
  report.tests.mobile = out;
}

/* ───────────────────────────── retry (S3 미스 반격) ───────────────────────────── */
if (want('retry')) {
  const { context, page, errors, dbRequests } = await newPage(0x9e3779b9);
  await openGearBattle(page, '불가능');
  const out = await page.evaluate(async () => {
    const vt = window.__vt; const scene = vt.getScene();
    // 1차: S1·S2는 정상 반격 → S3 진입→전환(1회) → 540f 반격 창에서 입력 없이 미스 유도 → 같은 3단계 재시작
    let guard = 0; let phase = 'preS3'; let transition1 = 0; let transition2 = 0; let lastSeq = '';
    let missDetected = null; let run2StartSeq = null; let run2StartTick = null; let dSeen = new Set(); let at271Second = null; let run1EndTick = null;
    for (; guard < 40000; guard += 1) {
      scene.player.invuln = 90;
      const row = vt.row();
      if (row.overlay === 'playerTurn' && row.st !== 3 && row.ct <= 90 && row.ct > 0) vt.pressKey('Space');
      if (row.overlay === 'bossTurn' && row.st === 3) {
        const key = row.seq.join('+');
        if (row.d === 0 && phase === 'preS3') { phase = 's3run1'; lastSeq = key; run2StartSeq = run2StartSeq; }
        else if (phase === 's3run1') {
          if (key !== lastSeq) { transition1 += 1; lastSeq = key; }
        } else if (phase === 's3run2') {
          if (key !== lastSeq) { transition2 += 1; lastSeq = key; }
          if (row.d >= 1) dSeen.add(row.d);
          if (row.d === 271 && !at271Second) {
            const det = vt.detail();
            at271Second = { d: row.d, seq: key, rot: row.rot, t12: row.t12, wind: row.wind, cge: row.cge, windups: det.slashes.map((s) => s.windup).sort((a, b) => a - b), engageAts: det.chainGears.map((x) => x.engageAt).sort((a, b) => a - b), tick: row.tick };
            break;
          }
        }
      }
      if (row.overlay === 'playerTurn' && row.st === 3) {
        if (phase === 's3run1') {
          run1EndTick = row.tick;
          phase = 's3playerTurn';
          await vt.settle(4);
          const m = vt.msgDom();
          if (m !== '공격 기회! 스페이스바 또는 클릭으로 공격하세요.') return { error: 'unexpected counter msg', m };
        }
      }
      if (phase === 's3playerTurn' && row.overlay === 'bossTurn' && row.st === 3 && row.d === 0) {
        await vt.settle(4);
        missDetected = { tick: row.tick, msg: vt.msgDom() };
        run2StartSeq = row.seq.join('+'); run2StartTick = row.tick; lastSeq = run2StartSeq; phase = 's3run2';
      }
      vt.pump(1);
    }
    return { guard, transition1, transition2, missDetected, run2StartSeq, run2StartTick, run1EndTick, run2Phase1Frames: [...dSeen].filter((d) => d <= 270).length, dMin: Math.min(...dSeen), dMax: Math.max(...dSeen), at271Second, finalRow: vt.row() };
  });
  const checks = {
    firstRunTransitionOnce: out.transition1 === 1,
    missCycled: out.missDetected !== null && out.missDetected.msg === MISS_MSG,
    restartedStage3FromPhase1: out.run2StartSeq === 'rotor+throw' && out.run2Phase1Frames === 270 && out.dMin === 1,
    secondTransitionOnce: out.transition2 === 1,
    secondAt271: out.at271Second && out.at271Second.seq === 'throw+slash+chain' && out.at271Second.rot === 0 && out.at271Second.t12 === 4 && JSON.stringify(out.at271Second.windups) === JSON.stringify([35, 47, 59, 71]) && JSON.stringify(out.at271Second.engageAts) === JSON.stringify([17, 35, 53, 71]),
  };
  const allOk = Object.values(checks).every(Boolean);
  report.tests.retry = { allOk, checks, ...out, pageErrors: errors.slice(0, 2), dbRequests: dbRequests.slice(0, 3) };
  console.log('retry', JSON.stringify({ allOk, checks, transition1: out.transition1, transition2: out.transition2, missDetected: out.missDetected, run2StartSeq: out.run2StartSeq, run2Phase1Frames: out.run2Phase1Frames, at271Second: out.at271Second, err: out.error ?? null, errs: errors.length }));
  await context.close();
}

{
  let prev = null;
  try { prev = JSON.parse(await readFile(join(OUT, 'boundary-qa.json'), 'utf8')); } catch { /* noop */ }
  const merged = { ...(prev ?? {}), ...report, tests: { ...(prev?.tests ?? {}), ...report.tests } };
  await writeFile(join(OUT, 'boundary-qa.json'), JSON.stringify(merged, null, 2));
  console.log('wrote', join(OUT, 'boundary-qa.json'), 'tests:', Object.keys(merged.tests).join(','));
}
await browser.close();
server.close();
