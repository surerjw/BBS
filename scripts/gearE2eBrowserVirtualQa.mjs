/**
 * CMD-20261225-018 P5 — 기어 나이트 전수 QA 브라우저(가상 rAF) 검증.
 *
 * 실행:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/gearE2eBrowserVirtualQa.mjs t1 t2 t3 t4
 *
 * - 로컬 env-less dist(Beta 6.3.7 빌드 · index-BJK1EeVz.js)를 정적 서버로 제공.
 * - 가상 rAF(60스텝/s 기본) + 가상 타이머(ms)로 실제 컴포넌트(GearKnightBattle)를 실행한다. 실제 벽시계·실기기 측정이 아니다.
 * - 입력은 실제 경로(KeyboardEvent keydown/keyup·CDP 터치)로 넣는다.
 * - 운영 DB 금지: **\/rest\/v1\/** 요청을 기록·차단한다(env-less 빌드는 Supabase null).
 * - 무피격 강제 테스트(invulnForce)는 구조 검증용이며 자연 플레이가 아니다.
 * 결과: docs/data/gearknight-e2e-cmd018/browser/<test>.json
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4630);
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'gearknight-e2e-cmd018', 'browser');
const ROOT = process.env.QA_DIST ?? join(process.cwd(), 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const tests = process.argv.slice(2).filter((a) => !a.startsWith('-'));
const want = (name) => tests.length === 0 || tests.includes(name);

await mkdir(OUT, { recursive: true });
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
  const realSetTimeout = window.setTimeout.bind(window);
  const realClearTimeout = window.clearTimeout.bind(window);
  window.__realSetTimeout = realSetTimeout;
  const vt = { hz: 60, vt: 1000, nextRaf: 1, rafQ: new Map(), timers: new Map(), timerId: 1, errors: [], pressed: new Set(), scene: null, delays: {} };
  window.__vt = vt;
  Date.now = () => Math.floor(vt.vt);
  window.requestAnimationFrame = (cb) => { const id = vt.nextRaf++; vt.rafQ.set(id, cb); return id; };
  window.cancelAnimationFrame = (id) => vt.rafQ.delete(id);
  window.setTimeout = function (cb, delay, ...rest) {
    const ms = Math.max(0, Number(delay) || 0);
    const rec = { cb, due: vt.vt + ms, cleared: false, fired: false, id: vt.timerId++, args: rest, ms };
    vt.timers.set(rec.id, rec);
    vt.delays[ms] = (vt.delays[ms] ?? 0) + 1;
    return rec.id;
  };
  window.clearTimeout = function (id) {
    const rec = vt.timers.get(id);
    if (rec) rec.cleared = true;
    vt.timers.delete(id);
    return undefined;
  };
  vt.pump = (n = 1, dtOverride = null) => {
    for (let i = 0; i < n; i += 1) {
      vt.vt += dtOverride ?? 1000 / vt.hz;
      // due timers (due 순, 같은 시각이면 id 순)
      for (;;) {
        let best = null;
        for (const rec of vt.timers.values()) {
          if (rec.cleared || rec.fired) continue;
          if (rec.due <= vt.vt && (!best || rec.due < best.due || (rec.due === best.due && rec.id < best.id))) best = rec;
        }
        if (!best) break;
        best.fired = true;
        vt.timers.delete(best.id);
        try { best.cb(...best.args); } catch (e) { vt.errors.push(String(e)); }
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
        while (hook && idx < 120) {
          const ms = hook.memoizedState;
          if (ms && typeof ms === 'object' && ms.current && typeof ms.current === 'object') {
            const c = ms.current;
            if (c.gk && c.player && Array.isArray(c.attackSequence) && typeof c.segmentTick === 'number') return c;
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
  vt.getScene = () => { if (vt.scene && document.querySelector('canvas')) return vt.scene; vt.scene = vt.findScene(); return vt.scene; };
  vt.clearScene = () => { vt.scene = null; };
  vt.snap = () => {
    const c = vt.getScene();
    if (!c) return null;
    const g = c.gk;
    const active = g.chainGears ? g.chainGears.filter((x) => x.active && x.engaged).length : 0;
    return {
      tick: c.tick, overlay: c.overlay, turn: c.turn,
      counterTimer: c.counterTimer, bossHits: c.bossHits, hp: c.playerHp, invuln: c.player.invuln,
      px: +c.player.x.toFixed(2), py: +c.player.y.toFixed(2),
      cycle: c.cycle, stageNo: c.stageNo, attackKind: c.currentKind, attackTimer: c.boss.attackTimer, attackDuration: c.attackDuration,
      patternTick: c.boss.patternTick, segmentTick: c.segmentTick, enhancedSlash: !!c.enhancedSlash,
      seq: [...c.attackSequence],
      thrown: g.thrown.length, chainShots: g.thrown.filter((t) => t.r === 9).length,
      rotors: g.rotors.length, slashes: g.slashes.length, chainGearsActive: active, chainGears: g.chainGears.length,
      keys: c.keys.size, joyX: +c.joystick.x.toFixed(3), joyY: +c.joystick.y.toFixed(3),
      floats: c.floats.map((f) => f.text), hurtFlash: c.hurtFlash, rampageActive: !!c.rampageActive,
      transitionTimerArmed: null,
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
  vt.pressKey = (code) => { window.dispatchEvent(new KeyboardEvent('keydown', { code, cancelable: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code })); };
  vt.holdKeyDown = (code, repeat = false) => { window.dispatchEvent(new KeyboardEvent('keydown', { code, repeat, cancelable: true })); };
  vt.keyUp = (code) => { window.dispatchEvent(new KeyboardEvent('keyup', { code })); };
  vt.releaseAll = () => { for (const code of [...vt.pressed]) { window.dispatchEvent(new KeyboardEvent('keyup', { code })); } vt.pressed.clear(); };
  vt.yield = () => new Promise((r) => { const ch = new MessageChannel(); ch.port1.onmessage = () => { try { ch.port1.close(); } catch { /* noop */ } r(); }; ch.port2.postMessage(0); });
  vt.settle = async (n = 2) => { for (let i = 0; i < n; i += 1) await vt.yield(); };
  vt.text = () => document.body.innerText;
  vt.ls = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  vt.hudLines = () => [...document.querySelectorAll('span')].map((s) => s.textContent?.trim() ?? '').filter((t) => /도달|최고|생존|CYCLE|단계|최고 대비/.test(t));
}

const server = await startServer();
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });

async function openBattle(opts) {
  const context = await browser.newContext({
    viewport: opts.viewport ?? { width: 1280, height: 900 },
    isMobile: opts.isMobile ?? false, hasTouch: opts.hasTouch ?? false,
    deviceScaleFactor: opts.dpr ?? 1, userAgent: opts.isMobile ? UA_ANDROID : undefined,
  });
  const page = await context.newPage();
  const errors = [];
  const dbRequests = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Supabase environment variables are not configured/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.route('**/rest/v1/**', (route) => { dbRequests.push(`${route.request().method()} ${route.request().url()}`); route.abort(); });
  await page.addInitScript((seed) => { window.__gearSeed = seed >>> 0; }, opts.seed ?? 0x9e3779b9);
  await page.addInitScript(initScript);
  if (opts.playtest) {
    await page.goto(`http://127.0.0.1:${PORT}/BBS/?playtest=${opts.playtest}`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: '전투 시작' }).first().waitFor({ timeout: 15000 });
    await page.getByRole('button', { name: '전투 시작' }).first().click();
  } else {
    await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /보스 변경/ }).click();
    await page.locator('button', { hasText: '기어 나이트' }).first().click();
    await page.waitForTimeout(60);
    await page.getByRole('button', { name: new RegExp(opts.difficultyLabel) }).first().click();
    await page.waitForTimeout(50);
    await page.getByRole('button', { name: /보스전 도전/ }).click();
    await page.getByRole('button', { name: /전투 시작/ }).first().waitFor({ timeout: 10000 });
    await page.getByRole('button', { name: /전투 시작/ }).first().click();
  }
  await page.waitForTimeout(40);
  if (opts.hz) await page.evaluate((h) => { window.__vt.hz = h; }, opts.hz);
  await page.evaluate(async () => { window.__vt.getScene(); window.__vt.pump(2); await window.__vt.settle(3); });
  return { context, page, errors, dbRequests };
}

// ── T1: 무한모드 HUD 도달 표기 + 12→13 전환 (크로노 결함 ① 대조) ───────────────
if (want('t1')) {
  const r = { generatedAt: new Date().toISOString(), tests: {} };
  // playtest 8/10/12 진입 HUD
  for (const cyc of [8, 10, 12]) {
    const { context, page, errors, dbRequests } = await openBattle({ playtest: cyc, seed: 0x9e3779b9 });
    const hud = await page.evaluate(async () => { await window.__vt.settle(3); return window.__vt.text(); });
    const snap = await page.evaluate(() => window.__vt.snap());
    r.tests[`playtest${cyc}-entry`] = {
      snap, hasReachExact: hud.includes(`도달 ${cyc}사이클 1단계`), hasHeader: hud.includes(`사이클 ${cyc} · 1단계`),
      hasTestBadge: hud.includes('TEST'), wrongReach: hud.includes('구 기준'),
      hudLines: await page.evaluate(() => window.__vt.hudLines()).catch(() => []),
      pageErrors: errors.slice(0, 3), dbRequests: dbRequests.slice(0, 3),
    };
    await context.close();
  }
  // playtest12: 1→4단계 → 13사이클 1단계 전환까지 무피격 강제(구조 검증)
  {
    const { context, page, errors, dbRequests } = await openBattle({ playtest: 12, seed: 0x9e3779b9 });
    const out = await page.evaluate(async () => {
      const vt = window.__vt; const scene = vt.getScene();
      const stages = []; let lastCycle = 12; let lastStage = 1; let lastOverlay = '';
      const stageStarts = []; let transitionFrames = 0; let transitionUnitsMax = 0; let transitionSpawnLike = 0;
      const logs = { headers: {}, reaches: {}, banners: {}, msgs: {} };
      const readHud = () => {
        const txt = document.body.innerText;
        const reach = /도달 ([^\n]+)/.exec(txt)?.[1] ?? null;
        const header = /\[TEST\] 사이클 \d+ · \d+단계|사이클 \d+ · \d+단계/.exec(txt)?.[0] ?? null;
        const best = /최고 (\d+사이클 \d+단계)/.exec(txt)?.[1] ?? null;
        const msgEl = [...document.querySelectorAll('p')].find((p) => p.className && /text-amber-100\/90/.test(p.className));
        return { reach, header, best, msg: msgEl ? msgEl.textContent : null };
      };
      for (let f = 0; f < 6000; f += 1) {
        scene.player.invuln = 90; // 무피격 강제(구조 검증)
        const s = vt.snap();
        if (s.overlay === 'transition') {
          transitionFrames += 1;
          const units = s.thrown + s.rotors + s.slashes + s.chainGears;
          if (units > transitionUnitsMax) transitionUnitsMax = units;
          if (units > 0) transitionSpawnLike += 1;
        }
        if (s.cycle !== lastCycle || s.stageNo !== lastStage) {
          await vt.settle(2);
          const h = readHud();
          stageStarts.push({ tick: s.tick, cycle: s.cycle, stageNo: s.stageNo, overlay: s.overlay, hud: h, seq: s.seq });
          lastCycle = s.cycle; lastStage = s.stageNo;
        }
        if (s.cycle === 13 && s.stageNo === 1 && s.overlay === 'bossTurn' && s.patternTick >= 3) {
          await vt.settle(2);
          logs.c13 = { snap: s, hud: readHud(), banner: document.body.innerText.includes('CYCLE 13'), msg: readHud().msg };
          break;
        }
        vt.pump(1);
      }
      return { stageStarts, transitionFrames, transitionUnitsMax, transitionSpawnLike, logs };
    });
    await page.screenshot({ path: join(OUT, 't1-playtest12-to-13.png') });
    const c13 = out.logs.c13;
    r.tests['playtest12-to-cycle13'] = {
      ...out,
      reachOk: out.stageStarts.every((s) => s.hud.reach === `${s.cycle}사이클 ${s.stageNo}단계`),
      noOldBasis: out.stageStarts.every((s) => !(s.hud.reach ?? '').includes('구 기준')),
      c13ReachExact: c13 ? c13.hud.reach === '13사이클 1단계' : false,
      c13HeaderExact: c13 ? c13.hud.header === '[TEST] 사이클 13 · 1단계' : false,
      c13StageCount: out.stageStarts.length,
      pageErrors: errors.slice(0, 3), dbRequests: dbRequests.slice(0, 5),
    };
    await context.close();
  }
  // 일반 무한모드(타이틀 진입): 투명 강제로 2사이클 진입 → 도달 표기 / 패배 저장
  {
    const { context, page, errors, dbRequests } = await openBattle({ difficultyLabel: '무한', seed: 12345 });
    const out = await page.evaluate(async () => {
      const vt = window.__vt; const scene = vt.getScene();
      const samples = []; let lastCycle = 1; let lastStage = 1;
      for (let f = 0; f < 4000; f += 1) {
        scene.player.invuln = 90;
        const s = vt.snap();
        if (s.cycle !== lastCycle || s.stageNo !== lastStage) {
          await vt.settle(2);
          const txt = document.body.innerText;
          samples.push({ tick: s.tick, cycle: s.cycle, stageNo: s.stageNo, reach: (/도달 ([^\n]+)/.exec(txt)?.[1] ?? null), header: (/사이클 \d+ · \d+단계/.exec(txt)?.[0] ?? null) });
          lastCycle = s.cycle; lastStage = s.stageNo;
        }
        if (s.cycle >= 2 && s.stageNo >= 2 && s.overlay === 'bossTurn' && s.patternTick >= 3) break;
        vt.pump(1);
      }
      // 이제 무적 해제하고 패배 유도
      let hpDied = false;
      for (let f = 0; f < 6000; f += 1) {
        const s = vt.snap();
        if (s.overlay === 'defeat') { hpDied = true; break; }
        vt.pump(1);
      }
      await vt.settle(3);
      return { samples, hpDied, text: document.body.innerText.slice(0, 500), record: vt.ls('clocktower.records.best.v1') };
    });
    r.tests['endless-title-2cycle-defeat'] = {
      ...out,
      samplesAllExact: out.samples.every((s) => s.reach === `${s.cycle}사이클 ${s.stageNo}단계`),
      defeatText: out.text,
      recordEntry: out.record?.records?.find((e) => e.bossId === 'gearknight') ?? null,
      pageErrors: errors.slice(0, 3), dbRequests: dbRequests.slice(0, 5),
    };
    await context.close();
  }
  await writeFile(join(OUT, 't1.json'), JSON.stringify(r, null, 2));
  console.log('t1', JSON.stringify({ p8: r.tests['playtest8-entry']?.hasReachExact, p10: r.tests['playtest10-entry']?.hasReachExact, p12: r.tests['playtest12-entry']?.hasReachExact, c13: r.tests['playtest12-to-cycle13']?.c13ReachExact, stages: r.tests['playtest12-to-cycle13']?.c13StageCount, allOk: r.tests['playtest12-to-cycle13']?.reachOk, noOld: r.tests['playtest12-to-cycle13']?.noOldBasis, transMax: r.tests['playtest12-to-cycle13']?.transitionUnitsMax, titleOk: r.tests['endless-title-2cycle-defeat']?.samplesAllExact, rec: r.tests['endless-title-2cycle-defeat']?.recordEntry && { cycle: r.tests['endless-title-2cycle-defeat'].recordEntry.cycle, stage: r.tests['endless-title-2cycle-defeat'].recordEntry.stage, rv: r.tests['endless-title-2cycle-defeat'].recordEntry.reachVersion, surv: r.tests['endless-title-2cycle-defeat'].recordEntry.survivalMs }, errors: r.tests['playtest12-to-cycle13']?.pageErrors }));
}

// ── T2: 반격 후 전환(transition) 스필 = 0 검증 — hz/불규칙 ────────────────────
if (want('t2')) {
  const r = { generatedAt: new Date().toISOString(), runs: [] };
  const configs = [
    { name: 'hz30', hz: 30, dt: null }, { name: 'hz60', hz: 60, dt: null },
    { name: 'hz120', hz: 120, dt: null }, { name: 'hz144', hz: 144, dt: null },
    { name: 'irregular', hz: 60, dt: [9, 22, 14, 31, 11, 18, 25, 13] },
  ];
  for (const cfg of configs) {
    const { context, page, errors, dbRequests } = await openBattle({ difficultyLabel: '쉬움', seed: 777, hz: cfg.hz });
    const out = await page.evaluate(async ({ dtPattern }) => {
      const vt = window.__vt; const scene = vt.getScene();
      const runs = [];
      let cur = null; let di = 0; let lastOverlay = '';
      const step = () => { const dt = dtPattern ? dtPattern[di++ % dtPattern.length] : null; vt.pump(1, dt); };
      for (let f = 0; f < 5000 && runs.length < 3; f += 1) {
        scene.player.invuln = 90; // 구조 검증용 무피격 강제
        const s = vt.snap();
        if (s.overlay === 'transition' && !cur) {
          cur = { startTick: s.tick, stageBefore: s.stageNo, seqBefore: s.seq, frames: 0, maxUnits: 0, unitLog: [], endedTick: null, nextStage: null, nextSeq: null, nextStartUnits: null, firstBossFrames: [] };
        }
        if (cur && s.overlay === 'transition') {
          cur.frames += 1;
          const units = s.thrown + s.rotors + s.slashes + s.chainGears;
          if (units > cur.maxUnits) cur.maxUnits = units;
          if (units > 0) cur.unitLog.push({ tick: s.tick, units, thrown: s.thrown, rotors: s.rotors, slashes: s.slashes, cg: s.chainGears });
        }
        if (cur && s.overlay === 'bossTurn') {
          if (cur.endedTick === null) {
            cur.endedTick = s.tick;
            cur.nextStage = s.stageNo; cur.nextSeq = s.seq;
            cur.nextStartUnits = s.thrown + s.rotors + s.slashes + s.chainGears;
            cur.firstBossFrames.push({ tick: s.tick, patternTick: s.patternTick, segmentTick: s.segmentTick, attackTimer: s.attackTimer, attackDuration: s.attackDuration, units: cur.nextStartUnits });
          } else if (cur.firstBossFrames.length < 3) {
            cur.firstBossFrames.push({ tick: s.tick, patternTick: s.patternTick, segmentTick: s.segmentTick, attackTimer: s.attackTimer, units: s.thrown + s.rotors + s.slashes + s.chainGears });
          }
          runs.push(cur); cur = null;
        }
        if (s.overlay === 'playerTurn') {
          if (s.counterTimer <= 90) vt.pressKey('Space');
        }
        lastOverlay = s.overlay;
        step();
      }
      void lastOverlay;
      return runs;
    }, { dtPattern: cfg.dt });
    r.runs.push({ config: cfg.name, waitMs: 900, runs: out, allZeroDuringWait: out.every((x) => x.maxUnits === 0), nextStageFreshStart: out.every((x) => x.nextStartUnits > 0 && x.firstBossFrames[0].patternTick === 1), pageErrors: errors.slice(0, 3), dbRequests: dbRequests.slice(0, 3) });
    console.log('t2', cfg.name, JSON.stringify(out.map((x) => ({ frames: x.frames, maxUnits: x.maxUnits, ended: x.endedTick, nextStage: x.nextStage, nextSeq: x.nextSeq, startUnits: x.nextStartUnits, firstBoss: x.firstBossFrames[0], secondBoss: x.firstBossFrames[1] }))));
    await context.close();
  }
  // 무한모드 전환(advanceEndless): playtest12에서 전환 중 units 0 & 다음 단계 새 시퀀스
  {
    const { context, page, errors, dbRequests } = await openBattle({ playtest: 12, seed: 888 });
    const out = await page.evaluate(async () => {
      const vt = window.__vt; const scene = vt.getScene(); const runs = []; let cur = null;
      for (let f = 0; f < 1500 && runs.length < 3; f += 1) {
        scene.player.invuln = 90;
        const s = vt.snap();
        if (s.overlay === 'transition' && !cur) cur = { startTick: s.tick, stageBefore: s.stageNo, frames: 0, maxUnits: 0, endedTick: null, nextStage: null, nextSeq: null, nextUnits: null, nextPatternTick: null };
        if (cur && s.overlay === 'transition') { cur.frames += 1; cur.maxUnits = Math.max(cur.maxUnits, s.thrown + s.rotors + s.slashes + s.chainGears); }
        if (cur && s.overlay === 'bossTurn') { cur.endedTick = s.tick; cur.nextStage = s.stageNo; cur.nextSeq = s.seq; cur.nextUnits = s.thrown + s.rotors + s.slashes + s.chainGears; cur.nextPatternTick = s.patternTick; runs.push(cur); cur = null; }
        vt.pump(1);
      }
      return runs;
    });
    r.endlessTransition = { runs: out, allZero: out.every((x) => x.maxUnits === 0), errors: errors.slice(0, 2), db: dbRequests.slice(0, 2) };
    console.log('t2 endless', JSON.stringify(out));
    await context.close();
  }
  await writeFile(join(OUT, 't2.json'), JSON.stringify(r, null, 2));
}

// ── T3: 완벽 반격 경계 · 중복/키 반복 · 미스 · 전환 후 같은 화면 ────────────────
if (want('t3')) {
  const r = { generatedAt: new Date().toISOString(), boundaries: [], duplicates: null, repeat: null, miss: null };
  async function toPlayerTurn(page, forceTimer) {
    return page.evaluate(async ({ ft }) => {
      const vt = window.__vt; const scene = vt.getScene();
      for (let f = 0; f < 2000; f += 1) {
        scene.player.invuln = 90;
        const s = vt.snap();
        if (s.overlay === 'playerTurn' && s.turn === 'player') {
          if (ft === 'auto') { if (s.counterTimer <= 90) { vt.pressKey('Space'); } } else if (s.counterTimer === ft) { vt.pressKey('Space'); return { pressedAt: s.counterTimer, tick: s.tick }; }
          else if (s.counterTimer < ft) { scene.counterTimer = ft; vt.pressKey('Space'); return { pressedAt: ft, tick: s.tick, forced: true }; }
          await vt.settle(1);
        }
        vt.pump(1);
      }
      return null;
    }, { ft: forceTimer });
  }
  for (const timer of [121, 122, 120, 54, 53]) {
    const { context, page, errors } = await openBattle({ difficultyLabel: '쉬움', seed: 999 });
    const pre = await toPlayerTurn(page, timer);
    await page.evaluate(async () => { await window.__vt.settle(3); window.__vt.pump(1); await window.__vt.settle(2); });
    const snap = await page.evaluate(() => window.__vt.snap());
    r.boundaries.push({ timer, pre, bossHits: snap.bossHits, overlay: snap.overlay, floats: snap.floats, perfectFloat: snap.floats.some((t) => t.includes('완벽한 반격')), hitFloat: snap.floats.some((t) => t.includes('강타')), pageErrors: errors.slice(0, 2) });
    console.log('t3 boundary', timer, JSON.stringify({ bossHits: snap.bossHits, floats: snap.floats, overlay: snap.overlay }));
    await context.close();
  }
  // 중복 입력: 같은 playerTurn에서 Space 연타(2회)·repeat 이벤트
  {
    const { context, page, errors } = await openBattle({ difficultyLabel: '쉬움', seed: 1001 });
    const out = await page.evaluate(async () => {
      const vt = window.__vt; const scene = vt.getScene();
      // playerTurn 진입까지
      for (let f = 0; f < 2000; f += 1) { scene.player.invuln = 90; const s = vt.snap(); if (s.overlay === 'playerTurn') break; vt.pump(1); }
      // repeat 이벤트(키 반복) — 반격 소비 0이어야 함
      for (let i = 0; i < 5; i += 1) { vt.holdKeyDown('Space', true); vt.pump(1); }
      await vt.settle(2);
      const afterRepeat = vt.snap();
      // 같은 프레임 2연타
      vt.pressKey('Space'); vt.pressKey('Space');
      vt.pump(1); await vt.settle(2);
      const afterDouble = vt.snap();
      return { afterRepeat: { bossHits: afterRepeat.bossHits, overlay: afterRepeat.overlay, counterTimer: afterRepeat.counterTimer }, afterDouble: { bossHits: afterDouble.bossHits, overlay: afterDouble.overlay, floats: afterDouble.floats } };
    });
    r.repeat = out.afterRepeat; r.duplicates = out.afterDouble;
    r.duplicatesOk = out.afterRepeat.bossHits === 0 && out.afterRepeat.overlay === 'playerTurn' && out.afterDouble.bossHits === 1;
    console.log('t3 dup/repeat', JSON.stringify(out));
    await context.close();
  }
  // 미스: playerTurn 무입력 → 타이밍 놓침 → 같은 단계 재공격
  {
    const { context, page, errors } = await openBattle({ difficultyLabel: '쉬움', seed: 1002 });
    const out = await page.evaluate(async () => {
      const vt = window.__vt; const scene = vt.getScene();
      for (let f = 0; f < 2000; f += 1) { scene.player.invuln = 90; const s = vt.snap(); if (s.overlay === 'playerTurn') break; vt.pump(1); }
      let missedAt = null; let after = null;
      for (let f = 0; f < 400; f += 1) {
        scene.player.invuln = 90;
        vt.pump(1); await vt.settle(1);
        const s = vt.snap();
        if (missedAt === null && s.overlay === 'bossTurn' && s.turn === 'boss') { missedAt = s.tick; after = { stageNo: s.stageNo, bossHits: s.bossHits, attackTimer: s.attackTimer, attackDuration: s.attackDuration, seq: s.seq, patternTick: s.patternTick, floats: s.floats }; break; }
      }
      const txt = document.body.innerText;
      return { missedAt, after, msgHasMiss: txt.includes('타이밍을 놓쳤다') || txt.includes('타이밍 놓침') };
    });
    r.miss = out;
    console.log('t3 miss', JSON.stringify(out));
    await context.close();
  }
  await writeFile(join(OUT, 't3.json'), JSON.stringify(r, null, 2));
}

// ── T4: 조작·일시정지·가로/세로·기록·재도전·타이틀·정리 ─────────────────────────
if (want('t4')) {
  const r = { generatedAt: new Date().toISOString() };
  // 방향키·WASD·대각선·반격 턴 속도
  {
    const { context, page, errors, dbRequests } = await openBattle({ difficultyLabel: '쉬움', seed: 2001 });
    const out = await page.evaluate(async () => {
      const vt = window.__vt; const scene = vt.getScene();
      const sample = async (keys, frames) => {
        const p0 = { x: scene.player.x, y: scene.player.y };
        for (const k of keys) vt.holdKeyDown(k, false);
        for (let i = 0; i < frames; i += 1) { scene.player.invuln = 90; vt.pump(1); }
        for (const k of keys) vt.keyUp(k);
        await vt.settle(1);
        return { dx: +(scene.player.x - p0.x).toFixed(2), dy: +(scene.player.y - p0.y).toFixed(2) };
      };
      const res = {};
      res.right10 = await sample(['ArrowRight'], 10);
      res.left10 = await sample(['ArrowLeft'], 10);
      res.down10 = await sample(['KeyS'], 10);
      res.up10 = await sample(['KeyW'], 10);
      res.diagUR10 = await sample(['ArrowUp', 'ArrowRight'], 10);
      res.diagAS10 = await sample(['KeyA', 'KeyS'], 10);
      res.rightPlusD10 = await sample(['ArrowRight', 'KeyD'], 10);
      res.rightPlusA10 = await sample(['ArrowRight', 'KeyA'], 10);
      // 반격 턴 속도: playerTurn까지
      for (let f = 0; f < 2000; f += 1) { scene.player.invuln = 90; const s = vt.snap(); if (s.overlay === 'playerTurn') break; vt.pump(1); }
      scene.counterTimer = 250;
      const p0 = { x: scene.player.x, y: scene.player.y };
      vt.holdKeyDown('ArrowRight', false);
      for (let i = 0; i < 10; i += 1) vt.pump(1);
      vt.keyUp('ArrowRight');
      res.playerTurnRight10 = { dx: +(scene.player.x - p0.x).toFixed(2), dy: +(scene.player.y - p0.y).toFixed(2), counterTimer: scene.counterTimer };
      return res;
    });
    r.input = { ...out, pageErrors: errors.slice(0, 2), dbRequests: dbRequests.slice(0, 2) };
    console.log('t4 input', JSON.stringify(out));
    await context.close();
  }
  // 탭 숨김 → 일시정지 → 계속하기(무적 90f) · 가로 전환 → RotateNotice·복귀
  {
    const { context, page, errors, dbRequests } = await openBattle({ difficultyLabel: '쉬움', seed: 2002 });
    const pause = await page.evaluate(async () => {
      const vt = window.__vt; const scene = vt.getScene();
      vt.pump(30); await vt.settle(2);
      const before = vt.snap();
      // 탭 숨김
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
      vt.pump(1); await vt.settle(2);
      const paused = vt.snap();
      const msg = document.body.innerText.includes('일시정지');
      // 숨김 중 10프레임 → 게임 시계/공격 타이머 정지 확인
      const tickBefore = scene.tick;
      const atkBefore = scene.boss.attackTimer;
      const ptBefore = scene.boss.patternTick;
      vt.pump(10); await vt.settle(2);
      const tickAfterPaused = scene.tick;
      const atkAfter = scene.boss.attackTimer;
      const ptAfter = scene.boss.patternTick;
      // 계속하기 버튼 클릭
      const btn = [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('계속하기'));
      btn?.click(); vt.pump(1); await vt.settle(2);
      const resumed = vt.snap();
      const atkResumed = scene.boss.attackTimer;
      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
      return { before: { overlay: before.overlay, tick: before.tick }, paused: { overlay: paused.overlay, msg }, tickBefore, tickAfterPaused, atkBefore, atkAfter, ptBefore, ptAfter, atkFrozen: atkBefore === atkAfter && ptBefore === ptAfter, atkResumed, resumed: { overlay: resumed.overlay, invuln: resumed.invuln } };
    });
    r.pause = { ...pause, pageErrors: errors.slice(0, 2), dbRequests: dbRequests.slice(0, 2) };
    console.log('t4 pause', JSON.stringify(pause));
    await context.close();
  }
  // 모바일 390·320: 레이아웃·터치 조이스틱 이동·캔버스 크기·HUD 넘침 0
  for (const [vp, w, h] of [['mobile390', 390, 844], ['mobile320', 320, 568]]) {
    const { context, page, errors, dbRequests } = await openBattle({ difficultyLabel: '무한', seed: 2003, viewport: { width: w, height: h }, isMobile: true, hasTouch: true, dpr: 2 });
    const cdp = await context.newCDPSession(page);
    const dead = await page.evaluate(() => {
      const c = [...document.querySelectorAll('canvas')].find((x) => x.width === 480);
      const rect = c?.getBoundingClientRect();
      return { canvasCss: rect ? { w: Math.round(rect.width), h: Math.round(rect.height) } : null, scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth };
    });
    // 조이스틱 영역 찾기: 터치 컨트롤 컨테이너(원형 조이스틱) 중심 근처에서 드래그
    const joy = await page.evaluate(() => {
      const all = [...document.querySelectorAll('div')];
      const el = all.find((d) => d.className && typeof d.className === 'string' && /\bh-28\b/.test(d.className) && /\bw-28\b/.test(d.className));
      if (!el) return null;
      el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect();
      return { cx: r.x + r.width / 2, cy: r.y + r.height / 2, w: r.width, top: Math.round(r.top), innerH: window.innerHeight };
    });
    let joyMove = null;
    if (joy) {
      const p0 = await page.evaluate(() => { const c = window.__vt.getScene(); return { x: c.player.x, y: c.player.y }; });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: joy.cx, y: joy.cy }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: joy.cx + joy.w * 0.45, y: joy.cy }] });
      await page.evaluate(() => { const vt = window.__vt; vt.getScene().player.invuln = 90; vt.pump(10); });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.evaluate(() => { window.__vt.pump(1); });
      joyMove = await page.evaluate((p0) => { const c = window.__vt.getScene(); return { dx: +(c.player.x - p0.x).toFixed(2), dy: +(c.player.y - p0.y).toFixed(2), joyX: +c.joystick.x.toFixed(2), joyY: +c.joystick.y.toFixed(2) }; }, p0);
    }
    await page.screenshot({ path: join(OUT, `t4-${vp}-endless.png`) });
    r[vp] = { ...dead, joyFound: !!joy, joyMove, pageErrors: errors.slice(0, 2), dbRequests: dbRequests.slice(0, 2) };
    console.log('t4', vp, JSON.stringify(r[vp]));
    await context.close();
  }
  // 가로 전환(데스크톱 뷰포트 844×390) → RotateNotice & pause, 세로 복귀 → 재개
  {
    const { context, page, errors } = await openBattle({ difficultyLabel: '쉬움', seed: 2004, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, dpr: 2 });
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(150);
    const land = await page.evaluate(async () => { window.__vt.pump(1); await window.__vt.settle(2); return { overlay: window.__vt.snap()?.overlay, notice: document.body.innerText.includes('가로 화면') || document.body.innerText.includes('세로로') }; });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(150);
    const back = await page.evaluate(async () => { window.__vt.pump(1); await window.__vt.settle(2); const s = window.__vt.snap(); return { overlay: s?.overlay, invuln: s?.invuln }; });
    r.landscape = { land, back, pageErrors: errors.slice(0, 2) };
    console.log('t4 landscape', JSON.stringify({ land, back }));
    await context.close();
  }
  // 패배 → 다시 도전 → 타이틀, 최고 기록 갱신·복원(무한모드)
  {
    const { context, page, errors, dbRequests } = await openBattle({ difficultyLabel: '무한', seed: 2005 });
    const out = await page.evaluate(async () => {
      const vt = window.__vt; const scene = vt.getScene();
      let defeatTick = null;
      for (let f = 0; f < 6000; f += 1) { const s = vt.snap(); if (s.overlay === 'defeat') { defeatTick = s.tick; break; } vt.pump(1); }
      await vt.settle(3);
      await new Promise((r) => window.__realSetTimeout(r, 120)); await vt.settle(3);
      const txt1 = document.body.innerText;
      const rec1 = vt.ls('clocktower.records.best.v1');
      // 다시 도전
      const retry = [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('다시 도전'));
      retry?.click(); await vt.settle(3);
      const afterRetry = vt.snap();
      // 전투 시작 후 짧게 패배(무입력)
      const start = [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('전투 시작'));
      start?.click(); await vt.settle(2);
      let defeat2 = null;
      for (let f = 0; f < 6000; f += 1) { const s = vt.snap(); if (s.overlay === 'defeat') { defeat2 = s.tick; break; } vt.pump(1); }
      await vt.settle(3);
      const txt2 = document.body.innerText;
      const rec2 = vt.ls('clocktower.records.best.v1');
      const toTitle = [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === '타이틀로');
      toTitle?.click(); await vt.settle(3); vt.pump(2); await vt.settle(2);
      const txt3 = document.body.innerText;
      return {
        defeatTick, resultText: txt1.slice(0, 420), rec1: rec1?.records ?? [],
        afterRetry: afterRetry ? { overlay: afterRetry.overlay, cycle: afterRetry.cycle, stageNo: afterRetry.stageNo, hp: afterRetry.hp, bossHits: afterRetry.bossHits } : null,
        defeat2, resultText2: txt2.slice(0, 420), rec2: rec2?.records ?? [],
        titleText: txt3.slice(0, 600),
        timersLeft: vt.timers.size, timerMsLeft: [...vt.timers.values()].map((r) => r.ms), canvases: [...document.querySelectorAll('canvas')].length,
      };
    });
    r.records = { ...out, pageErrors: errors.slice(0, 3), dbRequests: dbRequests.slice(0, 5) };
    console.log('t4 records', JSON.stringify({ defeatTick: out.defeatTick, rec1: out.rec1.map((e) => ({ k: e.key, c: e.cycle, s: e.stage, rv: e.reachVersion, ms: e.survivalMs, o: e.outcome })), retry: out.afterRetry, defeat2: out.defeat2, rec2Count: out.rec2.length, titleHas: /최고 생존 기록/.test(out.titleText), titleLine: (out.titleText.match(/기어 나이트[^\n]*/) || [])[0] }));
    await context.close();
  }
  await writeFile(join(OUT, 't4.json'), JSON.stringify(r, null, 2));
}

await browser.close();
server.close();
console.log('done');
