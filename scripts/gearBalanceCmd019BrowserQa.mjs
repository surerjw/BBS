/**
 * CMD-20261225-019 — 실제 컴포넌트(가상 rAF) 후보 동작 확인 + 4보스 진입 스모크.
 *  T-A: 쉬움 후보 A — 1 throw / 2 회전 제외 2종 / 3 ['rotor'] (1대) / 4 ['throw','slash','chain'] (회전 0)
 *  T-B: 보통 후보 A — 3 ['rotor'] (2대) / 4 ['throw','slash','chain']
 *  T-C: 불가능 후보 C — 3단계 segmentTick 270에서 ['rotor','throw'] → ['throw','slash','chain'], 회전기어 제거, 회전+검격 동시 0, 450f 재가동, 4단계는 기준선
 *  T-D: 4보스(크로노·기어 나이트·보이드·미러) 진입 스모크
 *
 * 실행:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   QA_PORT=4642 QA_DIST=dist QA_OUT=docs/data/gearknight-balance-cmd019/browser node scripts/gearBalanceCmd019BrowserQa.mjs
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4642);
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'gearknight-balance-cmd019', 'browser');
const ROOT = process.env.QA_DIST ?? join(process.cwd(), 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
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
  let __a = 0x9e3779b9 >>> 0;
  Math.random = () => { __a = (__a + 0x6d2b79f5) >>> 0; let t = __a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const vt = { hz: 60, vt: 1000, nextRaf: 1, rafQ: new Map(), timers: new Map(), timerId: 1, errors: [] };
  window.__vt = vt;
  Date.now = () => Math.floor(vt.vt);
  window.requestAnimationFrame = (cb) => { const id = vt.nextRaf++; vt.rafQ.set(id, cb); return id; };
  window.cancelAnimationFrame = (id) => vt.rafQ.delete(id);
  window.setTimeout = function (cb, delay, ...rest) { const ms = Math.max(0, Number(delay) || 0); const rec = { cb, due: vt.vt + ms, cleared: false, fired: false, id: vt.timerId++, args: rest, ms }; vt.timers.set(rec.id, rec); return rec.id; };
  window.clearTimeout = function (id) { const rec = vt.timers.get(id); if (rec) rec.cleared = true; vt.timers.delete(id); return undefined; };
  vt.pump = (n = 1) => {
    for (let i = 0; i < n; i += 1) {
      vt.vt += 1000 / vt.hz;
      for (;;) {
        let best = null;
        for (const rec of vt.timers.values()) { if (rec.cleared || rec.fired) continue; if (rec.due <= vt.vt && (!best || rec.due < best.due || (rec.due === best.due && rec.id < best.id))) best = rec; }
        if (!best) break;
        best.fired = true; vt.timers.delete(best.id); try { best.cb(...best.args); } catch (e) { vt.errors.push(String(e)); }
      }
      const cbs = [...vt.rafQ.values()]; vt.rafQ.clear();
      for (const cb of cbs) { try { cb(vt.vt); } catch (e) { vt.errors.push(String(e)); } }
    }
  };
  vt.findScene = () => {
    const canvas = document.querySelector('canvas'); if (!canvas) return null;
    for (const k of Object.keys(canvas).filter((x) => x.startsWith('__reactFiber$'))) {
      let root = canvas[k]; while (root.return) root = root.return;
      const stack = [root];
      while (stack.length) {
        const f = stack.pop(); if (!f) continue;
        let hook = f.memoizedState; let idx = 0;
        while (hook && idx < 120) {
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
  vt.clearScene = () => { vt.scene = null; };
  vt.snap = () => {
    const c = vt.getScene(); if (!c) return null;
    const g = c.gk;
    const active = g.chainGears ? g.chainGears.filter((x) => x.active && x.engaged).length : 0;
    return {
      tick: c.tick, overlay: c.overlay, turn: c.turn, counterTimer: c.counterTimer, bossHits: c.bossHits, hp: c.playerHp,
      cycle: c.cycle, stageNo: c.stageNo, attackTimer: c.boss.attackTimer, attackDuration: c.attackDuration, segmentTick: c.segmentTick, patternTick: c.boss.patternTick,
      seq: [...c.attackSequence], thrown: g.thrown.length, chainShots: g.thrown.filter((t) => t.r === 9).length,
      rotors: g.rotors.length, slashes: g.slashes.length, chainGears: g.chainGears.length, chainGearsActive: active,
      rampageActive: !!c.rampageActive, enhancedSlash: !!c.enhancedSlash,
    };
  };
  vt.pressKey = (code) => { window.dispatchEvent(new KeyboardEvent('keydown', { code, cancelable: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code })); };
  vt.settle = async (n = 2) => { for (let i = 0; i < n; i += 1) await new Promise((r) => { const ch = new MessageChannel(); ch.port1.onmessage = () => { try { ch.port1.close(); } catch { /* noop */ } r(); }; ch.port2.postMessage(0); }); };
}

const server = await startServer();
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });

async function newContextPage(seed = 0x9e3779b9) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = []; const dbRequests = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Supabase environment variables are not configured/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.route('**/rest/v1/**', (route) => { dbRequests.push(`${route.request().method()} ${route.request().url()}`); route.abort(); });
  await page.addInitScript((s) => { window.__gearSeed = s >>> 0; }, seed);
  await page.addInitScript(initScript);
  return { context, page, errors, dbRequests };
}

async function openGearBattle(page, difficultyLabel) {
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

const report = { generatedAt: new Date().toISOString(), tests: {} };

// T-A/T-B: 쉬움·보통 후보 A — 전체 4단계 진행(무적 강제 + 자동 완벽 반격, 구조 확인)
for (const [key, diff] of [['candidateA-easy', '쉬움'], ['candidateA-normal', '보통']]) {
  const { context, page, errors, dbRequests } = await newContextPage(0x9e3779b9);
  await openGearBattle(page, diff);
  const out = await page.evaluate(async () => {
    const vt = window.__vt; const scene = vt.getScene();
    const stageLog = []; let lastStage = 0; let lastSeq = '';
    const stage3 = { startTick: null, rotorCountAtStart: null, rotorFrames: 0, maxRotors: 0 };
    let victory = null; let counterPresses = 0; let playerTurnSamples = 0;
    const checkpoints = {};
    for (let f = 0; f < 20000; f += 1) {
      scene.player.invuln = 90; // 구조 확인용 무피격 강제
      const s = vt.snap();
      if (s.stageNo !== lastStage || JSON.stringify(s.seq) !== lastSeq) {
        stageLog.push({ tick: s.tick, stageNo: s.stageNo, seq: s.seq, overlay: s.overlay, bossHits: s.bossHits });
        lastStage = s.stageNo; lastSeq = JSON.stringify(s.seq);
      }
      if (s.stageNo === 3 && s.overlay === 'bossTurn') {
        if (stage3.startTick === null) { stage3.startTick = s.tick; }
        if (s.segmentTick >= 2 && stage3.rotorCountAtStart === null) stage3.rotorCountAtStart = s.rotors;
        stage3.rotorFrames += 1; stage3.maxRotors = Math.max(stage3.maxRotors, s.rotors);
      }
      if (s.stageNo === 4 && s.overlay === 'bossTurn' && s.segmentTick >= 2 && !checkpoints.s4) {
        checkpoints.s4 = { tick: s.tick, seq: s.seq, rotors: s.rotors, thrown: s.thrown };
      }
      if (s.overlay === 'playerTurn') {
        playerTurnSamples += 1;
        if (s.counterTimer <= 90 && s.counterTimer > 0) { vt.pressKey('Space'); counterPresses += 1; }
      }
      if (s.overlay === 'victory') { victory = { tick: s.tick, bossHits: s.bossHits }; break; }
      vt.pump(1);
    }
    return { stageLog, stage3, checkpoints, victory, counterPresses, playerTurnSamples, finalSnap: vt.snap() };
  });
  report.tests[key] = { ...out, pageErrors: errors.slice(0, 3), dbRequests: dbRequests.slice(0, 5) };
  console.log(key, JSON.stringify({ stages: out.stageLog.map((x) => `${x.stageNo}:${x.seq.join('+')}`), rotorCountS3: out.stage3.rotorCountAtStart, maxRotorsS3: out.stage3.maxRotors, s4: out.checkpoints.s4, victory: out.victory, counterPresses: out.counterPresses, errors: errors.length }));
  await context.close();
}

// T-C: 불가능 후보 C — 3단계 270f 전환 + 회전기어 제거 + 회전·검격 동시 0 + 450f 재가동 + 4단계 기준선 + 폭주→승리
{
  const { context, page, errors, dbRequests } = await newContextPage(0x9e3779b9);
  await openGearBattle(page, '불가능');
  const out = await page.evaluate(async () => {
    const vt = window.__vt; const scene = vt.getScene();
    const stageLog = []; let lastStage = 0; let lastSeq = '';
    const s3 = {
      startTick: null, switchTick: null, switchSegmentTick: null, beforeSeq: null, afterSeq: null, rotorAtSwitchBefore: null, rotorAtSwitchAfter: null,
      rotorFramesTotal: 0, rotorFramesAfterSwitch: 0, coexistRotorSlashFrames: 0, coexistRotorChainGearFrames: 0,
      slashLaunchTicks: [], chainGearLaunchTicks: [], lastSlashes: 0, lastChainGears: 0, maxSlashes: 0, maxChainGears: 0, maxChainShots: 0, maxThrown: 0, maxUnits: 0,
    };
    const s4 = { startTick: null, seq: null, sawRampage: false, rampageStart: null };
    let victory = null; let counterPresses = 0;
    for (let f = 0; f < 30000; f += 1) {
      scene.player.invuln = 90;
      const s = vt.snap();
      if (s.stageNo !== lastStage || JSON.stringify(s.seq) !== lastSeq) {
        stageLog.push({ tick: s.tick, stageNo: s.stageNo, seq: s.seq, overlay: s.overlay, segmentTick: s.segmentTick });
        lastStage = s.stageNo; lastSeq = JSON.stringify(s.seq);
      }
      if (s.stageNo === 3 && s.overlay === 'bossTurn') {
        if (s3.startTick === null) s3.startTick = s.tick;
        s3.rotorFramesTotal += s.rotors > 0 ? 1 : 0;
        if (s.seq.includes('slash')) {
          if (s3.switchTick === null) { s3.switchTick = s.tick; s3.switchSegmentTick = s.segmentTick; s3.afterSeq = s.seq; }
          if (s3.rotorAtSwitchBefore === null) s3.rotorAtSwitchBefore = null;
        } else if (s.seq.includes('rotor')) {
          if (s3.beforeSeq === null) s3.beforeSeq = s.seq;
          if (s3.rotorAtSwitchBefore === null && s.segmentTick >= 2) s3.rotorAtSwitchBefore = s.rotors;
        }
        if (s.rotors > 0) s3.rotorFramesAfterSwitch += 0;
        if (s.rotors > 0 && s.slashes > 0) s3.coexistRotorSlashFrames += 1;
        if (s.rotors > 0 && s.chainGears > 0) s3.coexistRotorChainGearFrames += 1;
        if (s.seq.includes('slash')) {
          if (s.slashes > 0 && s3.lastSlashes === 0) s3.slashLaunchTicks.push({ tick: s.tick, segmentTick: s.segmentTick });
          if (s.chainGears > 0 && s3.lastChainGears === 0) s3.chainGearLaunchTicks.push({ tick: s.tick, segmentTick: s.segmentTick });
        }
        if (s.rotors > 0 && s.seq.includes('slash')) s3.rotorFramesAfterSwitch += 1;
        s3.lastSlashes = s.slashes; s3.lastChainGears = s.chainGears;
        s3.maxSlashes = Math.max(s3.maxSlashes, s.slashes); s3.maxChainGears = Math.max(s3.maxChainGears, s.chainGears);
        s3.maxChainShots = Math.max(s3.maxChainShots, s.chainShots); s3.maxThrown = Math.max(s3.maxThrown, s.thrown);
        s3.maxUnits = Math.max(s3.maxUnits, s.thrown + s.rotors + s.slashes + s.chainGears);
      }
      if (s.stageNo === 4 && s.overlay === 'bossTurn') {
        if (s4.startTick === null) { s4.startTick = s.tick; s4.seq = s.seq; }
        if (s.rampageActive) { s4.sawRampage = true; if (s4.rampageStart === null) s4.rampageStart = s.tick; }
      }
      if (s.overlay === 'playerTurn') { if (s.counterTimer <= 90 && s.counterTimer > 0) { vt.pressKey('Space'); counterPresses += 1; } }
      if (s.overlay === 'victory') { victory = { tick: s.tick, bossHits: s.bossHits }; break; }
      vt.pump(1);
    }
    return { stageLog, s3, s4, victory, counterPresses, finalSnap: vt.snap() };
  });
  report.tests['candidateC-impossible'] = { ...out, pageErrors: errors.slice(0, 3), dbRequests: dbRequests.slice(0, 5) };
  console.log('candidateC-impossible', JSON.stringify({ stages: out.stageLog.map((x) => `${x.stageNo}:${x.seq.join('+')}@${x.tick}`), s3: out.s3, s4: out.s4, victory: out.victory, errors: errors.length }));
  await context.close();
}

// T-D: 4보스 진입 스모크
for (const boss of ['크로노', '기어 나이트', '보이드', '미러']) {
  const { context, page, errors, dbRequests } = await newContextPage(0x9e3779b9);
  let rec = { boss, ok: false };
  try {
    await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /보스 변경/ }).click();
    await page.locator('button', { hasText: boss }).first().click();
    await page.waitForTimeout(60);
    await page.getByRole('button', { name: /보통/ }).first().click();
    await page.waitForTimeout(50);
    await page.getByRole('button', { name: /보스전 도전/ }).click();
    await page.getByRole('button', { name: /전투 시작/ }).first().waitFor({ timeout: 10000 });
    await page.getByRole('button', { name: /전투 시작/ }).first().click();
    await page.waitForTimeout(40);
    const snap = await page.evaluate(async () => {
      const vt = window.__vt;
      vt.pump(2); await vt.settle(2);
      const canvas = [...document.querySelectorAll('canvas')].find((x) => x.width === 480) ?? document.querySelector('canvas');
      let generic = null;
      if (canvas) {
        for (const k of Object.keys(canvas).filter((x) => x.startsWith('__reactFiber$'))) {
          let root = canvas[k]; while (root.return) root = root.return;
          const stack = [root];
          while (stack.length) {
            const f = stack.pop(); if (!f) continue;
            let hook = f.memoizedState; let idx = 0;
            while (hook && idx < 120) {
              const ms = hook.memoizedState;
              if (ms && typeof ms === 'object' && ms.current && typeof ms.current === 'object' && typeof ms.current.overlay === 'string' && ms.current.player) { generic = ms.current; break; }
              hook = hook.next; idx += 1;
            }
            if (generic) break;
            if (f.child) stack.push(f.child); if (f.sibling) stack.push(f.sibling);
          }
          if (generic) break;
        }
      }
      vt.pump(60);
      return {
        mounted: !!generic || !!canvas, canvas: document.querySelectorAll('canvas').length, canvasWidth: canvas ? canvas.width : null,
        overlay: generic ? generic.overlay : null, tick: generic ? generic.tick : null,
        startButtonGone: ![...document.querySelectorAll('button')].some((b) => b.textContent?.includes('전투 시작')),
        bodyTextSample: document.body.innerText.slice(0, 160).replace(/\n+/g, ' / '),
      };
    });
    rec = { boss, ok: snap.canvas >= 1 && snap.startButtonGone && errors.length === 0, ...snap, pageErrors: errors.slice(0, 2), dbRequests: dbRequests.slice(0, 2) };
  } catch (e) {
    rec = { boss, ok: false, error: String(e).slice(0, 200), pageErrors: errors.slice(0, 2), dbRequests: dbRequests.slice(0, 2) };
  }
  report.tests[`entry-${boss}`] = rec;
  console.log('entry', JSON.stringify({ boss, ok: rec.ok, overlay: rec.overlay, canvasW: rec.canvasWidth, startGone: rec.startButtonGone, err: rec.error ?? null }));
  await context.close();
}

await writeFile(join(OUT, 'candidate-component-qa.json'), JSON.stringify(report, null, 2));
console.log('wrote', join(OUT, 'candidate-component-qa.json'));
await browser.close();
server.close();
