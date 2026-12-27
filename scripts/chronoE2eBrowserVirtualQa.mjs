/**
 * CMD-20261225-015 — 크로노 전수 QA 브라우저(가상 rAF) 검증.
 *
 * 실행(테스트별 선택 가능):
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/chronoE2eBrowserVirtualQa.mjs t1 t2 t3 t4 t5
 *
 * - 로컬 env-less dist(Beta 6.3.6 빌드)를 정적 서버로 제공한다.
 * - 가상 rAF(60스텝/s) + 가상 900ms 타이머(54프레임)로 실제 컴포넌트(BossBattle)를 그대로 실행한다.
 *   실제 벽시계·실기기 측정이 아니다("가상 rAF").
 * - 입력은 실제 경로(KeyboardEvent keydown/keyup·CDP 터치)로 넣는다.
 * - 운영 DB 금지: **\/rest\/v1\/** 요청을 기록·차단한다(env-less 빌드는 Supabase null).
 * - 봇: .tmp-test/chronoE2eBrowserBot.js (chronoE2eBot.planFromView 번들, 반응 지연 0).
 * 결과: docs/data/chrono-e2e-cmd015/browser/<test>.json
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { readFileSync, existsSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4615);
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'chrono-e2e-cmd015', 'browser');
const ROOT = process.env.QA_DIST ?? join(process.cwd(), 'dist');
const BOT_BUNDLE = join(process.cwd(), '.tmp-test', 'chronoE2eBrowserBot.js');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const tests = process.argv.slice(2).filter((a) => !a.startsWith('-'));
const want = (name) => tests.length === 0 || tests.includes(name);

await mkdir(OUT, { recursive: true });
if (!existsSync(BOT_BUNDLE)) {
  console.error('missing bot bundle', BOT_BUNDLE);
  process.exit(1);
}
const botSource = readFileSync(BOT_BUNDLE, 'utf8');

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

const report = { generatedAt: new Date().toISOString(), mode: 'virtual rAF · local env-less dist Beta 6.3.6 · DB blocked' };

function initScript() {
  // 시드 PRNG(재현용) — 게임·사운드가 Math.random 사용
  let __a = (window.__chronoSeed ?? 0x9e3779b9) >>> 0;
  Math.random = () => { __a = (__a + 0x6d2b79f5) >>> 0; let t = __a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const realSetTimeout = window.setTimeout.bind(window);
  const realClearTimeout = window.clearTimeout.bind(window);
  window.__realSetTimeout = realSetTimeout;
  const vt = { hz: 60, vt: 1000, nextRaf: 1, rafQ: new Map(), timers: [], timerId: 1, errors: [], pressed: new Set(), t900: 0, scene: null };
  window.__vt = vt;
  window.requestAnimationFrame = (cb) => { const id = vt.nextRaf++; vt.rafQ.set(id, cb); return id; };
  window.cancelAnimationFrame = (id) => vt.rafQ.delete(id);
  window.setTimeout = function (cb, delay, ...rest) {
    if (delay === 900) {
      const rec = { cb, left: 54, cleared: false, fired: false, id: vt.timerId++ };
      vt.timers.push(rec);
      vt.t900 += 1;
      return rec.id;
    }
    return realSetTimeout(cb, delay, ...rest);
  };
  window.clearTimeout = function (id) {
    const rec = vt.timers.find((r) => r.id === id);
    if (rec) rec.cleared = true;
    realClearTimeout(id);
    return undefined;
  };
  vt.pump = (n = 1) => {
    for (let i = 0; i < n; i += 1) {
      vt.vt += 1000 / vt.hz;
      for (const rec of vt.timers) {
        if (rec.cleared || rec.fired) continue;
        rec.left -= 1;
        if (rec.left <= 0) { rec.fired = true; try { rec.cb(); } catch (e) { vt.errors.push(String(e)); } }
      }
      const cbs = [...vt.rafQ.values()];
      vt.rafQ.clear();
      for (const cb of cbs) { try { cb(vt.vt); } catch (e) { vt.errors.push(String(e)); } }
    }
  };
  vt.findScene = () => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return null;
    for (const k of Object.keys(canvas).filter((x) => x.startsWith('__reactFiber$'))) {
      let root = canvas[k];
      while (root.return) root = root.return;
      const stack = [root];
      while (stack.length) {
        const f = stack.pop();
        if (!f) continue;
        let hook = f.memoizedState;
        let idx = 0;
        while (hook && idx < 90) {
          const ms = hook.memoizedState;
          if (ms && typeof ms === 'object' && ms.current && typeof ms.current === 'object') {
            const c = ms.current;
            if (typeof c.tick === 'number' && c.keys instanceof Set && Array.isArray(c.bullets) && c.boss && Array.isArray(c.boss.blades)) return c;
          }
          hook = hook.next;
          idx += 1;
        }
        if (f.child) stack.push(f.child);
        if (f.sibling) stack.push(f.sibling);
      }
    }
    return null;
  };
  vt.getScene = () => {
    if (vt.scene && document.querySelector('canvas')) return vt.scene;
    vt.scene = vt.findScene();
    return vt.scene;
  };
  vt.clearScene = () => { vt.scene = null; };
  vt.snap = () => {
    const c = vt.getScene();
    if (!c) return null;
    return {
      tick: c.tick, overlay: c.overlay, reactOverlay: c.overlay, turn: c.turn,
      counterTimer: c.counterTimer, counterConsumed: c.counterConsumed, counterHold: c.counterHold,
      bossHits: c.bossHits, hp: c.player.hp, invuln: c.player.invuln,
      px: +c.player.x.toFixed(2), py: +c.player.y.toFixed(2),
      cycle: c.cycle, stageNo: c.stageNo, reversalArmed: c.reversalArmed, timeReverseTimer: c.timeReverseTimer,
      attackKind: c.boss.attackKind, attackTimer: c.boss.attackTimer, attackDuration: c.attackDuration,
      patternTick: c.boss.patternTick, rampageActive: c.rampageActive, rampageStarted: c.rampageStarted,
      bullets: c.bullets.length, blades: c.boss.blades.length, unfired: c.boss.blades.filter((l) => !l.fired).length,
      keys: c.keys.size, joyX: +c.joystick.x.toFixed(3), joyY: +c.joystick.y.toFixed(3),
      floats: c.floats.map((f) => f.text), gate: null,
    };
  };
  const CODE = { L: 'ArrowLeft', R: 'ArrowRight', U: 'ArrowUp', D: 'ArrowDown' };
  vt.setDir = (dir) => {
    const wantSet = new Set();
    if (dir.x > 0.25) wantSet.add(CODE.R); else if (dir.x < -0.25) wantSet.add(CODE.L);
    if (dir.y > 0.25) wantSet.add(CODE.D); else if (dir.y < -0.25) wantSet.add(CODE.U);
    for (const code of [...vt.pressed]) if (!wantSet.has(code)) { window.dispatchEvent(new KeyboardEvent('keyup', { code })); vt.pressed.delete(code); }
    for (const code of wantSet) if (!vt.pressed.has(code)) { window.dispatchEvent(new KeyboardEvent('keydown', { code })); vt.pressed.add(code); }
  };
  vt.releaseAll = () => { for (const code of [...vt.pressed]) { window.dispatchEvent(new KeyboardEvent('keyup', { code })); } vt.pressed.clear(); };
  vt.keyDown = (code) => { window.dispatchEvent(new KeyboardEvent('keydown', { code })); };
  vt.keyUp = (code) => { window.dispatchEvent(new KeyboardEvent('keyup', { code })); };
  vt.pressSpace = () => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', repeat: false })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })); };
  vt.settle = async (n = 1) => { for (let i = 0; i < n; i += 1) await new Promise((r) => realSetTimeout(r, 0)); };
  // setTimeout(0) 중첩 4ms 클램프를 피하는 빠른 양보(React 커밋·effect가 같은 태스크 큐에서 먼저 처리된다)
  vt.yield = () => new Promise((r) => { const ch = new MessageChannel(); ch.port1.onmessage = () => { try { ch.port1.close(); } catch { /* noop */ } r(); }; ch.port2.postMessage(0); });
  vt.text = () => document.body.innerText;
  vt.ls = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  // 진단: 마지막으로 그린 문구(메시지) DOM
  vt.msg = () => {
    const el = [...document.querySelectorAll('p')].find((p) => p.className && /text-amber-100\/90/.test(p.className));
    return el ? el.textContent : null;
  };
}

const server = await startServer();
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });

async function openBattle(opts) {
  const context = await browser.newContext({
    viewport: opts.viewport ?? { width: 1280, height: 900 },
    isMobile: opts.isMobile ?? false,
    hasTouch: opts.hasTouch ?? false,
    deviceScaleFactor: opts.dpr ?? 1,
    userAgent: opts.isMobile ? UA_ANDROID : undefined,
  });
  const page = await context.newPage();
  const errors = [];
  const dbRequests = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Supabase environment variables are not configured/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.route('**/rest/v1/**', (route) => { dbRequests.push(`${route.request().method()} ${route.request().url()}`); route.abort(); });
  await page.addInitScript((seed) => { window.__chronoSeed = seed >>> 0; }, opts.seed ?? 0x9e3779b9);
  await page.addInitScript(initScript);
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await page.locator('button', { hasText: '크로노' }).first().click();
  await page.waitForTimeout(80);
  await page.locator('button', { hasText: opts.difficultyLabel }).filter({ has: page.locator('span') }).first().click();
  await page.waitForTimeout(60);
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: /연습 시작|전투 시작/ }).waitFor({ timeout: 10000 });
  await page.addScriptTag({ content: botSource });
  if (opts.hz) await page.evaluate((h) => { window.__vt.hz = h; }, opts.hz);
  await page.getByRole('button', { name: /연습 시작|전투 시작/ }).click();
  await page.waitForTimeout(60);
  await page.evaluate(async () => { window.__vt.getScene(); window.__vt.pump(2); await window.__vt.settle(2); });
  return { context, page, errors, dbRequests };
}

const BOT_BASE = { kind: 'lookahead', reaction: 0, horizon: 18, beam: 14, cap: 24, wallWeight: 0.5 };
const BOT_STRONG = { kind: 'lookahead', reaction: 0, horizon: 24, beam: 18, cap: 24, wallWeight: 0.5 };

// ── T1 · 불가능 자연 자동 플레이: 4단계→폭주→마지막 반격→승리 ────────────────────
async function impossibleRun(page, opts) {
  return page.evaluate(async ({ cfg, forceHp1, maxFrames, invulnForce, counterAt }) => {
    const vt = window.__vt;
    const scene = vt.getScene();
    const log = {
      result: null, rampageEntryTick: null, firstRampageBulletTick: null, rampageEndTick: null, finalCounterTick: null,
      victoryTick: null, defeatTick: null, hpAtRampageEntry: null, counters: [], hits: [], stageStarts: [], stageChanges: [],
      maxBullets: 0, maxBladesArr: 0, unfiredBladesAtRampageEntry: null, bulletsAtRampageEntry: null, frames: 0,
      messages: {},
    };
    let prev = vt.snap();
    let hpBefore = prev.hp;
    let lastStage = prev.stageNo;
    let lastBossHits = prev.bossHits;
    log.stageStarts.push({ tick: prev.tick, stage: prev.stageNo, attackKind: prev.attackKind });
    let lastMsgCheck = -1;
    for (let f = 0; f < maxFrames; f += 1) {
      const s = vt.snap();
      if (!s) break;
      if (s.overlay === 'victory' || s.overlay === 'defeat') {
        log.result = s.overlay;
        log.victoryTick = s.overlay === 'victory' ? s.tick : null;
        log.defeatTick = s.overlay === 'defeat' ? s.tick : null;
        break;
      }
      if (s.hp < hpBefore) {
        log.hits.push({ tick: s.tick, from: hpBefore, to: s.hp, stage: s.stageNo, rampage: s.rampageActive, patternTick: s.patternTick, overlay: s.overlay });
      }
      hpBefore = s.hp;
      if (s.bossHits !== lastBossHits) { log.stageChanges.push({ tick: s.tick, bossHits: s.bossHits, stage: s.stageNo, attackKind: s.attackKind }); lastBossHits = s.bossHits; }
      if (s.stageNo !== lastStage) { log.stageStarts.push({ tick: s.tick, stage: s.stageNo, attackKind: s.attackKind }); lastStage = s.stageNo; }
      if (s.rampageActive && log.rampageEntryTick === null) {
        log.rampageEntryTick = s.tick; log.hpAtRampageEntry = s.hp;
        log.bulletsAtRampageEntry = s.bullets; log.unfiredBladesAtRampageEntry = s.unfired;
      }
      if (s.rampageActive && log.rampageEntryTick !== null && log.firstRampageBulletTick === null && s.bullets > 0) log.firstRampageBulletTick = s.tick;
      if (s.rampageEntryTickProbe && s.rampageActive) { log.unused = s.tick; }
      if (log.rampageEntryTick !== null && log.rampageEndTick === null && s.overlay === 'playerTurn') log.rampageEndTick = s.tick;
      if (forceHp1 && !s.rampageActive && s.bossHits === 3 && s.attackTimer <= 2) { scene.player.hp = 1; hpBefore = 1; }
      if (invulnForce) scene.player.invuln = 90;
      if (s.tick !== lastMsgCheck && (s.overlay !== 'bossTurn' || s.counterTimer > 0)) {
        const msg = vt.msg();
        if (msg && !log.messages[msg]) log.messages[msg] = s.tick;
        lastMsgCheck = s.tick;
      }
      if (s.bullets > log.maxBullets) log.maxBullets = s.bullets;
      if (s.blades > log.maxBladesArr) log.maxBladesArr = s.blades;
      if (s.overlay === 'playerTurn' && s.turn === 'player' && !s.counterConsumed) {
        const th = counterAt ?? 90;
        if (s.counterTimer <= th) {
          vt.pressSpace();
          log.counters.push({ tick: s.tick, counterTimer: s.counterTimer, stage: s.stageNo, cycle: s.cycle });
          if (log.rampageEntryTick !== null && log.rampageEndTick !== null && log.finalCounterTick === null) log.finalCounterTick = s.tick;
        }
      }
      if (s.overlay === 'bossTurn' || s.overlay === 'playerTurn') {
        const dir = window.ChronoE2EBot.chooseForScene(scene, cfg);
        vt.setDir(dir);
      }
      vt.pump(1);
      log.frames += 1;
      // React 커밋/effect가 다음 프레임 전에 반영되도록 매 프레임 양보(실제 브라우저의 프레임 간 여유 모사)
      await vt.yield();
    }
    vt.releaseAll();
    const sEnd = vt.snap();
    log.endSnap = sEnd ? { overlay: sEnd.overlay, hp: sEnd.hp, tick: sEnd.tick, bossHits: sEnd.bossHits, cycle: sEnd.cycle, stageNo: sEnd.stageNo } : null;
    log.achievements = vt.ls('clocktower.achievements.v1');
    log.msgFinal = vt.msg();
    log.overlayText = vt.text().slice(0, 400);
    log.vtErrors = vt.errors.slice(0, 3);
    log.t900 = vt.t900;
    return log;
  }, opts);
}

if (want('t1')) {
  const r = { attempts: [] };
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const { context, page, errors, dbRequests } = await openBattle({ difficultyLabel: '불가능', seed: 0x9e3779b9 + attempt * 7919 });
    const out = await impossibleRun(page, { cfg: BOT_BASE, forceHp1: false, maxFrames: 6000 });
    const res = { attempt, ...out, pageErrors: errors.slice(0, 3), dbRequests: dbRequests.slice(0, 5) };
    await context.close();
    r.attempts.push(res);
    if (out.result === 'victory') break;
  }
  r.summary = (() => {
    const w = r.attempts.find((a) => a.result === 'victory');
    if (!w) return { victory: false };
    return {
      victory: true,
      tick: w.victoryTick,
      counters: w.counters.length,
      rampageEntryTick: w.rampageEntryTick,
      firstRampageBulletTick: w.firstRampageBulletTick,
      warningThenFirstAttackFrames: w.firstRampageBulletTick - w.rampageEntryTick,
      rampageEndTick: w.rampageEndTick,
      rampageSpanFrames: w.rampageEndTick - w.rampageEntryTick,
      finalCounterTick: w.finalCounterTick,
      finalCounterToVictoryFrames: w.victoryTick - w.finalCounterTick,
      hpAtRampageEntry: w.hpAtRampageEntry,
      bulletsAtRampageEntry: w.bulletsAtRampageEntry,
      unfiredBladesAtRampageEntry: w.unfiredBladesAtRampageEntry,
      hits: w.hits,
      messages: w.messages,
      achievements: w.achievements,
      dbRequests: w.dbRequests,
      pageErrors: w.pageErrors,
    };
  })();
  report.t1 = r;
  await writeFile(join(OUT, 't1-impossible-natural.json'), JSON.stringify(r, null, 2));
  console.log('T1', JSON.stringify(r.summary).slice(0, 1500));
}

// ── T2 · 불가능 HP 1 폭주 진입 히든 업적(강제 HP 조건) ────────────────────────────
if (want('t2')) {
  const t2Path = join(OUT, 't2-impossible-hp1-achievement.json');
  let r = { attempts: [] };
  if (process.env.QA_T2_FRESH !== '1' && existsSync(t2Path)) {
    try { r = JSON.parse(readFileSync(t2Path, 'utf8')); if (!Array.isArray(r.attempts)) r = { attempts: [] }; } catch { r = { attempts: [] }; }
  }
  for (let attempt = r.attempts.length; attempt < 20; attempt += 1) {
    if (r.attempts.some((a) => a.result === 'victory')) break;
    const { context, page, errors, dbRequests } = await openBattle({ difficultyLabel: '불가능', seed: 0x9e3779b9 + 1000 + attempt * 104729 });
    const out = await impossibleRun(page, { cfg: BOT_STRONG, forceHp1: true, maxFrames: 7000 });
    const res = { attempt, result: out.result, tick: out.victoryTick ?? out.defeatTick, hpAtRampageEntry: out.hpAtRampageEntry, hitsInRampage: out.hits.filter((h) => h.rampage).length, counters: out.counters.length, achievements: out.achievements, overlayText: out.overlayText, msgFinal: out.msgFinal, pageErrors: errors.slice(0, 2), dbRequests: dbRequests.slice(0, 3), endSnap: out.endSnap };
    await context.close();
    r.attempts.push(res);
    await writeFile(t2Path, JSON.stringify(r, null, 2));
    console.log('T2 attempt', attempt, res.result, 'hitsInRampage', res.hitsInRampage, 'achievements', JSON.stringify(res.achievements));
    if (out.result === 'victory') break;
  }
  const w = r.attempts.find((a) => a.result === 'victory');
  r.summary = w ? {
    victory: true, attemptsUsed: r.attempts.length, hpAtRampageEntry: w.hpAtRampageEntry,
    achievementUnlocks: (w.achievements?.unlocks ?? []).map((u) => ({ id: u.id, difficulty: u.difficulty, metric: u.metric, run: u.run })),
    hasHp1Unlock: (w.achievements?.unlocks ?? []).some((u) => u.id === 'chrono.hp1RampageClear'),
    overlayShowsHidden: /히든 업적/.test(w.overlayText) && /시간의 틈새/.test(w.overlayText),
    dbRequests: w.dbRequests, pageErrors: w.pageErrors,
  } : { victory: false, attempts: r.attempts.length };
  report.t2 = r;
  await writeFile(join(OUT, 't2-impossible-hp1-achievement.json'), JSON.stringify(r, null, 2));
  console.log('T2', JSON.stringify(r.summary).slice(0, 1500));
}

// ── T3 · 무한모드 1→13사이클 전이(가상 rAF, 무피격 강제) ──────────────────────────
if (want('t3')) {
  const { context, page, errors, dbRequests } = await openBattle({ difficultyLabel: '무한', seed: 0x51e3779b });
  const out = await page.evaluate(async ({ cfg, targetCycle, maxFrames }) => {
    const vt = window.__vt;
    const scene = vt.getScene();
    const log = { cycleEnters: [], reversals: [], stageStarts: [], cycle12Clear: null, cycle13: null, messages: {}, maxBullets: 0, maxBladesArr: 0, unfiredMax: 0, frames: 0, milestones: {} };
    let prevCycle = 1;
    let prevStage = 1;
    let prevRev = 0;
    let prevMsgCheck = -1;
    for (let f = 0; f < maxFrames; f += 1) {
      const s = vt.snap();
      if (!s) break;
      if (s.overlay === 'defeat') { log.defeatTick = s.tick; break; }
      scene.player.invuln = 90; // 무피격 강제(전이·규칙 검증 전용, 자연 진행과 분리)
      if (s.cycle !== prevCycle) {
        log.cycleEnters.push({ tick: s.tick, from: prevCycle, to: s.cycle, hp: s.hp });
        prevCycle = s.cycle;
        if (s.cycle === 13) {
          log.cycle12Clear = {
            tick: s.tick,
            achievements: vt.ls('clocktower.achievements.v1'),
            text: vt.text().slice(0, 500),
            msg: vt.msg(),
          };
        }
        if (s.cycle > targetCycle) { log.reachedTarget = true; break; }
      }
      if (s.stageNo !== prevStage) { log.stageStarts.push({ tick: s.tick, cycle: s.cycle, stage: s.stageNo, attackKind: s.attackKind, attackDuration: s.attackDuration }); prevStage = s.stageNo; }
      if (s.timeReverseTimer > 0 && prevRev === 0) { log.reversals.push({ tick: s.tick, cycle: s.cycle, timer: s.timeReverseTimer }); }
      prevRev = s.timeReverseTimer;
      if (s.bullets > log.maxBullets) log.maxBullets = s.bullets;
      if (s.blades > log.maxBladesArr) log.maxBladesArr = s.blades;
      if (s.unfired > log.unfiredMax) log.unfiredMax = s.unfired;
      if (s.tick !== prevMsgCheck && (s.overlay === 'playerTurn' || s.patternTick === 1)) {
        const msg = vt.msg();
        if (msg && !log.messages[msg]) log.messages[msg] = { tick: s.tick, cycle: s.cycle, stage: s.stageNo };
        prevMsgCheck = s.tick;
      }
      if (s.overlay === 'playerTurn' && s.turn === 'player' && !s.counterConsumed && s.counterTimer <= 90) {
        vt.pressSpace();
        log.counterPresses = (log.counterPresses ?? 0) + 1;
      }
      if (s.overlay === 'bossTurn' || s.overlay === 'playerTurn') {
        const dir = window.ChronoE2EBot.chooseForScene(scene, cfg);
        vt.setDir(dir);
      }
      vt.pump(1);
      log.frames += 1;
      await vt.yield();
    }
    vt.releaseAll();
    const sEnd = vt.snap();
    log.endSnap = sEnd ? { tick: sEnd.tick, cycle: sEnd.cycle, stageNo: sEnd.stageNo, overlay: sEnd.overlay, attackKind: sEnd.attackKind, attackDuration: sEnd.attackDuration, attackTimer: sEnd.attackTimer, patternTick: sEnd.patternTick, counterTimer: sEnd.counterTimer, timeReverseTimer: sEnd.timeReverseTimer } : null;
    log.achievements = vt.ls('clocktower.achievements.v1');
    log.overlayText = vt.text().slice(0, 600);
    log.msg = vt.msg();
    log.vtErrors = vt.errors.slice(0, 3);
    log.t900 = vt.t900;
    return log;
  }, { cfg: BOT_BASE, targetCycle: 13, maxFrames: 34000 });
  out.pageErrors = errors.slice(0, 3);
  out.dbRequests = dbRequests.slice(0, 5);
  report.t3 = out;
  await writeFile(join(OUT, 't3-endless-cycle13.json'), JSON.stringify(out, null, 2));
  console.log('T3', JSON.stringify({ reached13: out.cycleEnters.map((c) => `${c.from}->${c.to}@${c.tick}`), reversals: out.reversals.length, frames: out.frames, cycle12ClearTick: out.cycle12Clear?.tick, unlock: out.cycle12Clear?.achievements?.unlocks?.map((u) => ({ id: u.id, metric: u.metric, run: u.run })), endSnap: out.endSnap, msg: out.msg, maxBullets: out.maxBullets, maxBlades: out.maxBladesArr, unfiredMax: out.unfiredMax, errs: out.pageErrors, db: out.dbRequests, vtErrors: out.vtErrors }).slice(0, 2500));
  await context.close();
}

// ── T4 · 무한모드 기록·재도전·타이틀 표시(자연 봇, 가상 rAF) ────────────────────────
if (want('t4')) {
  const { context, page, errors, dbRequests } = await openBattle({ difficultyLabel: '무한', seed: 0x77aa11 });
  const r = {};
  r.run1 = await page.evaluate(async ({ cfg }) => {
    const vt = window.__vt; const scene = vt.getScene();
    const log = { hits: 0, hpPrev: vt.snap().hp };
    for (let f = 0; f < 12000; f += 1) {
      const s = vt.snap(); if (!s) break;
      if (s.overlay === 'defeat') { log.defeatTick = s.tick; break; }
      if (s.hp < log.hpPrev) { log.hits += 1; } log.hpPrev = s.hp;
      if (s.overlay === 'playerTurn' && s.turn === 'player' && !s.counterConsumed && s.counterTimer <= 90) vt.pressSpace();
      if (s.overlay === 'bossTurn' || s.overlay === 'playerTurn') vt.setDir(window.ChronoE2EBot.chooseForScene(scene, cfg));
      vt.pump(1);
      await vt.yield();
    }
    vt.releaseAll();
    await vt.settle(3);
    return { ...log, best: vt.ls('clocktower.records.best.v1'), achievements: vt.ls('clocktower.achievements.v1'), text: vt.text().slice(0, 400), snap: vt.snap() };
  }, { cfg: BOT_BASE });
  // 다시 도전 → 초기화 확인 → 전투 시작 → 두 번째 판(일부러 빠르게 끝내기: 입력 없이 idle로 두면 더 빨리 질 수 있음)
  await page.locator('button', { hasText: '다시 도전' }).first().click();
  await page.waitForTimeout(80);
  await page.evaluate(async () => { window.__vt.pump(2); await window.__vt.settle(2); });
  r.afterRetry = await page.evaluate(() => { const s = window.__vt.snap(); return { overlay: s.overlay, tick: s.tick, cycle: s.cycle, stageNo: s.stageNo, hp: s.hp, bossHits: s.bossHits, best: window.__vt.ls('clocktower.records.best.v1'), text: window.__vt.text().slice(0, 200) }; });
  await page.locator('button', { hasText: '전투 시작' }).first().click();
  await page.waitForTimeout(80);
  r.run2 = await page.evaluate(async () => {
    const vt = window.__vt;
    for (let f = 0; f < 40000; f += 1) {
      const s = vt.snap(); if (!s) break;
      if (s.overlay === 'defeat') { break; }
      if (s.overlay === 'playerTurn' && s.turn === 'player' && !s.counterConsumed && s.counterTimer <= 90) vt.pressSpace();
      vt.pump(1);
      await vt.yield();
    }
    await vt.settle(3);
    return { best: vt.ls('clocktower.records.best.v1'), snap: vt.snap(), text: vt.text().slice(0, 400) };
  });
  // 타이틀로 → 최고 생존 기록 표시 확인(결과 오버레이의 '타이틀로' = 마지막 버튼, HUD 상단 버튼은 오버레이에 가려짐)
  await page.locator('button', { hasText: '타이틀로' }).last().click();
  await page.waitForTimeout(120);
  r.title = await page.evaluate(() => {
    const t = document.body.innerText;
    const idx = t.indexOf('최고 생존 기록');
    return { titleVisible: /Clock Tower/i.test(t), excerpt: idx >= 0 ? t.slice(idx, idx + 600) : null, best: window.__vt.ls('clocktower.records.best.v1') };
  });
  r.achievements = await page.evaluate(() => window.__vt.ls('clocktower.achievements.v1'));
  r.pageErrors = errors.slice(0, 3);
  r.dbRequests = dbRequests.slice(0, 5);
  report.t4 = r;
  await writeFile(join(OUT, 't4-endless-records.json'), JSON.stringify(r, null, 2));
  console.log('T4', JSON.stringify({ run1: { defeatTick: r.run1.defeatTick, hits: r.run1.hits, best: r.run1.best }, afterRetry: { overlay: r.afterRetry.overlay, tick: r.afterRetry.tick, cycle: r.afterRetry.cycle, hp: r.afterRetry.hp, bossHits: r.afterRetry.bossHits, best: r.afterRetry.best }, run2: { snap: r.run2.snap && { overlay: r.run2.snap.overlay, cycle: r.run2.snap.cycle, stageNo: r.run2.snap.stageNo }, best: r.run2.best }, title: { titleVisible: r.title.titleVisible, excerpt: r.title.excerpt }, db: r.dbRequests, errs: r.pageErrors }).slice(0, 3000));
  await context.close();
}

// ── T5 · 반격·이동·모바일 조작성(P5) ─────────────────────────────────────────────
if (want('t5')) {
  const r = {};
  // (a) 데스크톱 이동 속도·대각선·WASD·반대키·반격 턴 속도·반격 경계·미스 후 재개
  {
    const { context, page, errors, dbRequests } = await openBattle({ difficultyLabel: '보통', seed: 0x1234abcd });
    r.desktopMove = await page.evaluate(async () => {
      const vt = window.__vt;
      const move = async (codes, frames) => {
        for (const c of codes) window.dispatchEvent(new KeyboardEvent('keydown', { code: c }));
        const a = vt.snap();
        for (let i = 0; i < frames; i += 1) { vt.pump(1); }
        const b = vt.snap();
        for (const c of codes) window.dispatchEvent(new KeyboardEvent('keyup', { code: c }));
        vt.pump(1);
        return { dx: +(b.px - a.px).toFixed(2), dy: +(b.py - a.py).toFixed(2) };
      };
      // 보스 턴(첫 창): 아레나 아래 중앙에서 이동
      const right = await move(['ArrowRight'], 10);
      const left = await move(['ArrowLeft'], 10);
      const upDiag = await move(['ArrowUp', 'ArrowRight'], 10);
      const downDiag = await move(['ArrowDown', 'ArrowLeft'], 10);
      const wasd = await move(['KeyD'], 10);
      const wasdDiag = await move(['KeyA', 'KeyS'], 10);
      const dupSame = await move(['ArrowRight', 'KeyD'], 10);
      const opposite = await move(['ArrowRight', 'KeyA'], 10);
      const arrowWasdMix = await move(['ArrowUp', 'KeyS'], 10);
      return { right, left, upDiag, downDiag, wasd, wasdDiag, dupSame, opposite, arrowWasdMix, snap: vt.snap() };
    });
    // 반격 턴 4.2px/f 속도 + 경계 타이머 121/122/54/53 + 노멀·퍼펙트 + 미스 후 재개
    r.counterBoundary = await page.evaluate(async () => {
      const vt = window.__vt;
      const res = [];
      // 도달할 때까지 pump(플레이어 턴까지)
      const tick = async () => { vt.pump(1); await vt.yield(); };
      const reachPlayerTurn = async () => {
        for (let i = 0; i < 1400; i += 1) {
          const s = vt.snap();
          if (s.overlay === 'playerTurn') return s;
          await tick();
        }
        return vt.snap();
      };
      // 1차: timer 121에서 Space(완벽 경계)
      let s = await reachPlayerTurn();
      res.push({ order: 1, openedOverlay: s.overlay, openedTimer: s.counterTimer });
      // 반격 턴 이동 속도 측정(4.2px/f)
      for (let i = 0; i < 20; i += 1) { vt.pump(1); }
      const a = vt.snap();
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight' }));
      for (let i = 0; i < 10; i += 1) { vt.pump(1); }
      const b = vt.snap();
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowRight' }));
      res.push({ playerTurnMove10: +(b.px - a.px).toFixed(2), timerAt: a.counterTimer });
      // timer 121이 될 때까지 pump(현재 timer에서 감소)
      let guard = 0;
      while (vt.snap().counterTimer > 121 && guard < 400) { vt.pump(1); guard += 1; }
      const at121 = vt.snap();
      vt.pressSpace();
      vt.pump(2);
      const after121 = vt.snap();
      res.push({ pressAt: at121.counterTimer, bossHits: after121.bossHits, floats: after121.floats, msg: vt.msg(), overlay: after121.overlay });
      // 2차 반격: timer 122에서 Space → 일반
      s = await reachPlayerTurn();
      guard = 0; while (vt.snap().counterTimer > 122 && guard < 400) { vt.pump(1); guard += 1; }
      const at122 = vt.snap();
      vt.pressSpace(); vt.pump(2);
      const after122 = vt.snap();
      res.push({ pressAt: at122.counterTimer, bossHits: after122.bossHits, floats: after122.floats, msg: vt.msg(), overlay: after122.overlay });
      // 3차 반격: timer 54 → 완벽
      s = await reachPlayerTurn();
      guard = 0; while (vt.snap().counterTimer > 54 && guard < 400) { vt.pump(1); guard += 1; }
      const at54 = vt.snap();
      vt.pressSpace(); vt.pump(2);
      const after54 = vt.snap();
      res.push({ pressAt: at54.counterTimer, bossHits: after54.bossHits, floats: after54.floats, msg: vt.msg(), overlay: after54.overlay });
      // 4차: 반격 없이 타임아웃(미스) 시험은 별도 판에서: 여기선 53 경계를 위해 새 판 필요 → 계속 진행해 승리까지 가지 않고 1개 판만 확인
      return res;
    });
    // 미스 후 공격 재개(새 판)
    await context.close();
  }
  {
    const { context, page, errors, dbRequests } = await openBattle({ difficultyLabel: '보통', seed: 0x2233ccdd });
    r.missResume = await page.evaluate(async () => {
      const vt = window.__vt;
      // 첫 반격 창까지 (입력 없음)
      let s = null;
      for (let i = 0; i < 1400; i += 1) { s = vt.snap(); if (s.overlay === 'playerTurn') break; vt.pump(1); await vt.yield(); }
      const opened = { tick: s.tick, timer: s.counterTimer };
      // 타임아웃까지(미스)
      let guard = 0;
      while (vt.snap().overlay === 'playerTurn' && guard < 400) { vt.pump(1); guard += 1; }
      const after = vt.snap();
      await vt.settle(2);
      return { opened, afterMiss: { overlay: after.overlay, turn: after.turn, counterTimer: after.counterTimer, attackKind: after.attackKind, attackTimer: after.attackTimer, bossHits: after.bossHits, floats: after.floats }, msg: vt.msg() };
    });
    r.missPageErrors = errors.slice(0, 2);
    r.dbRequests = dbRequests.slice(0, 3);
    await context.close();
  }
  // (b) 모바일: 조이스틱 드래그·해제·방향키 겹침 + 320·390 HUD
  for (const vp of [{ width: 390, height: 844, label: '390x844' }, { width: 320, height: 568, label: '320x568' }]) {
    const { context, page, errors, dbRequests } = await openBattle({ difficultyLabel: '보통', viewport: { width: vp.width, height: vp.height }, isMobile: true, hasTouch: true, dpr: 2, seed: 0x4455eeff });
    const hud = await page.evaluate(() => {
      const out = { width: window.innerWidth, height: window.innerHeight, docScrollW: document.documentElement.scrollWidth };
      const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), fs: parseFloat(getComputedStyle(el).fontSize) }; };
      const btn = [...document.querySelectorAll('button')].map((b) => ({ t: (b.textContent ?? '').trim().slice(0, 12), r: rect(b) })).filter((b) => b.r);
      const canvas = document.querySelector('canvas');
      const p = [...document.querySelectorAll('p')].map((e) => ({ t: (e.textContent ?? '').trim().slice(0, 20), r: rect(e), fs: parseFloat(getComputedStyle(e).fontSize) })).filter((e) => e.r);
      const spans = [...document.querySelectorAll('span')].map((e) => ({ t: (e.textContent ?? '').trim().slice(0, 16), r: rect(e), fs: parseFloat(getComputedStyle(e).fontSize) })).filter((e) => e.r && e.t);
      out.canvas = rect(canvas);
      out.buttons = btn;
      out.paragraphs = p;
      out.spans = spans.slice(0, 25);
      out.overflowX = document.documentElement.scrollWidth > window.innerWidth + 1;
      out.touch = 'ontouchstart' in window;
      return out;
    });
    // 조이스틱 정보
    const joyInfo = await page.evaluate(() => {
      const el = [...document.querySelectorAll('div')].find((d) => d.style && d.style.touchAction === 'none');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      window.__joyEl = el;
      return { left: r.left + r.width / 2, top: r.top + r.height / 2, w: r.width, h: r.height };
    });
    let joy = null;
    if (joyInfo) {
      const cdp = await context.newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: joyInfo.left, y: joyInfo.top }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: joyInfo.left + joyInfo.w * 0.4, y: joyInfo.top }] });
      await page.waitForTimeout(80);
      const j1 = await page.evaluate(async () => { const vt = window.__vt; const a = vt.snap(); for (let i = 0; i < 10; i += 1) { vt.pump(1); } const b = vt.snap(); return { joy: { x: a.joyX, y: a.joyY }, dx: +(b.px - a.px).toFixed(2), dy: +(b.py - a.py).toFixed(2) }; });
      // 방향키 + 조이스틱 겹침(오른쪽 터치 + ArrowLeft)
      const j2 = await page.evaluate(async () => {
        const vt = window.__vt; window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowLeft' }));
        const a = vt.snap(); for (let i = 0; i < 10; i += 1) vt.pump(1); const b = vt.snap();
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowLeft' }));
        return { a: { joyX: a.joyX }, dx: +(b.px - a.px).toFixed(2), dy: +(b.py - a.py).toFixed(2) };
      });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.waitForTimeout(80);
      const j3 = await page.evaluate(async () => { const vt = window.__vt; const a = vt.snap(); for (let i = 0; i < 10; i += 1) vt.pump(1); const b = vt.snap(); return { joy: { x: a.joyX, y: a.joyY }, dx: +(b.px - a.px).toFixed(2), dy: +(b.py - a.py).toFixed(2) }; });
      joy = { joyInfo, j1, j2, j3 };
    }
    // 가로 전환 → RotateNotice 표시 + pause 확인
    await page.setViewportSize({ width: vp.height, height: vp.width });
    await page.waitForTimeout(120);
    const land = await page.evaluate(async () => {
      const vt = window.__vt; await vt.settle(1); vt.pump(1); await vt.settle(1);
      const s = vt.snap();
      return { overlay: s?.overlay ?? null, text: document.body.innerText.slice(0, 160), hasGate: /가로 화면|세로로 돌리면/.test(document.body.innerText), innerW: window.innerWidth, innerH: window.innerHeight };
    });
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.waitForTimeout(120);
    const portraitBack = await page.evaluate(async () => { const vt = window.__vt; await vt.settle(1); vt.pump(1); await vt.settle(2); const s = vt.snap(); return { overlay: s?.overlay ?? null, invuln: s?.invuln ?? null }; });
    r[`mobile_${vp.label}`] = { hud, joy, land, portraitBack, pageErrors: errors.slice(0, 2), dbRequests: dbRequests.slice(0, 3) };
    await context.close();
  }
  report.t5 = r;
  await writeFile(join(OUT, 't5-input-mobile.json'), JSON.stringify(r, null, 2));
  console.log('T5 desktopMove', JSON.stringify(r.desktopMove && { right: r.desktopMove.right, left: r.desktopMove.left, upDiag: r.desktopMove.upDiag, downDiag: r.desktopMove.downDiag, wasd: r.desktopMove.wasd, wasdDiag: r.desktopMove.wasdDiag, dupSame: r.desktopMove.dupSame, opposite: r.desktopMove.opposite, arrowWasdMix: r.desktopMove.arrowWasdMix }));
  console.log('T5 counterBoundary', JSON.stringify(r.counterBoundary));
  console.log('T5 missResume', JSON.stringify(r.missResume));
  console.log('T5 mobile390', JSON.stringify(r['mobile_390x844'] && { joy: r['mobile_390x844'].joy && { j1: r['mobile_390x844'].joy.j1, j2: r['mobile_390x844'].joy.j2, j3: r['mobile_390x844'].joy.j3 }, land: r['mobile_390x844'].land, back: r['mobile_390x844'].portraitBack, overflowX: r['mobile_390x844'].hud.overflowX, canvas: r['mobile_390x844'].hud.canvas }));
  console.log('T5 mobile320', JSON.stringify(r['mobile_320x568'] && { joy: r['mobile_320x568'].joy && { j1: r['mobile_320x568'].joy.j1, j3: r['mobile_320x568'].joy.j3 }, land: r['mobile_320x568'].land, back: r['mobile_320x568'].portraitBack, overflowX: r['mobile_320x568'].hud.overflowX, canvas: r['mobile_320x568'].hud.canvas }));
}

// ── T6 · 정지(이동 없음) + 자동 완벽 반격으로 전체 판 통과 확인(쉬움) — 실제 컴포넌트 교차 확인 ──
if (want('t6')) {
  const r = { attempts: [] };
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const { context, page, errors, dbRequests } = await openBattle({ difficultyLabel: '쉬움', seed: 0x9e3779b9 + 500 + attempt * 104729 });
    const out = await page.evaluate(async () => {
      const vt = window.__vt;
      const log = { hits: 0, hpPrev: vt.snap().hp, counters: 0 };
      for (let f = 0; f < 6000; f += 1) {
        const s = vt.snap();
        if (!s) break;
        if (s.overlay === 'victory' || s.overlay === 'defeat') { log.result = s.overlay; log.tick = s.tick; break; }
        if (s.hp < log.hpPrev) log.hits += 1;
        log.hpPrev = s.hp;
        if (s.overlay === 'playerTurn' && s.turn === 'player' && !s.counterConsumed && s.counterTimer <= 90) { vt.pressSpace(); log.counters += 1; }
        // 이동 입력 없음(idle)
        vt.pump(1);
        await vt.yield();
      }
      await vt.settle(2);
      log.hpLeft = vt.snap()?.hp;
      log.text = vt.text().slice(0, 260);
      log.best = vt.ls('clocktower.records.best.v1');
      return log;
    });
    const res = { attempt, result: out.result, tick: out.tick, hpLeft: out.hpLeft, hits: out.hits, counters: out.counters, text: out.text, db: dbRequests.slice(0, 3), pageErrors: errors.slice(0, 2) };
    await context.close();
    r.attempts.push(res);
    console.log('T6 attempt', attempt, res.result, 'tick', res.tick, 'hpLeft', res.hpLeft, 'hits', res.hits, 'counters', res.counters);
    if (out.result === 'victory') break;
  }
  r.victories = r.attempts.filter((a) => a.result === 'victory').length;
  r.runs = r.attempts.length;
  await writeFile(join(OUT, 't6-easy-idle-fullrun.json'), JSON.stringify(r, null, 2));
  console.log('T6 summary', JSON.stringify({ victories: r.victories, runs: r.runs }));
}

await browser.close();
server.close();
console.log('done');
