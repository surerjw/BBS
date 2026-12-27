/**
 * Beta 6.4.0 라이브 가상 rAF 검증 — CMD-20261225-020 P4 기어 나이트 항목(배포된 실제 번들 대상).
 *
 * 실행:
 *   QA_SITE=pages  node scripts/beta640GearLiveVirtualQa.mjs [impossible easyNormal hard endless shots]
 *   QA_SITE=vercel node scripts/beta640GearLiveVirtualQa.mjs ...
 * 환경: QA_SITE(pages|vercel) · QA_URL · QA_OUT(기본 docs/data/beta-640/live[/vercel]/virtual)
 *
 * - 라이브 URL을 열고 init script로 가상 rAF·가상 시계를 주입해 실제 컴포넌트(GearKnightBattle)를 결정론적으로 실행한다.
 * - 무피격 강제(scene.player.invuln=90)는 장면 재현 전용이며 사람 클리어 확률이 아니다.
 * - 운영 DB: /rest/v1/** 차단·기록(쓰기 0). 차단된 GET에 따른 콘솔 오류는 blockedDbConsole로 분리 기록한다.
 * - 검증: impossible(전 판 S3 270f 전환·S4·폭주·승리 4497), easyNormal(S3 회전 단독 1/2대·S4 회전 제외 3종·동시 0),
 *         hard(기존 조합 유지), endless(무한 1~2사이클 시퀀스·HUD 도달 표기), shots(대표 스크린숏).
 */
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const SITE = process.env.QA_SITE ?? 'pages';
const SITE_URL = process.env.QA_URL ?? (SITE === 'vercel' ? 'https://bbs-chrono.vercel.app/' : 'https://surerjw.github.io/BBS/');
const OUT = process.env.QA_OUT ?? (SITE === 'vercel' ? join('docs', 'data', 'beta-640', 'live', 'vercel', 'virtual') : join('docs', 'data', 'beta-640', 'live', 'virtual'));
const tests = process.argv.slice(2).filter((a) => !a.startsWith('-'));
const want = (n) => tests.length === 0 || tests.includes(n);
await mkdir(OUT, { recursive: true });

function initScript() {
  let __a = 0x9e3779b9 >>> 0;
  Math.random = () => { __a = (__a + 0x6d2b79f5) >>> 0; let t = __a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const vt = { hz: 60, vt: 1000, nextRaf: 1, rafQ: new Map(), timers: new Map(), timerId: 1, errors: [], scene: null };
  window.__vt = vt;
  Date.now = () => Math.floor(vt.vt);
  window.requestAnimationFrame = (cb) => { const id = vt.nextRaf++; vt.rafQ.set(id, cb); return id; };
  window.cancelAnimationFrame = (id) => vt.rafQ.delete(id);
  window.setTimeout = function (cb, delay, ...rest) { const ms = Math.max(0, Number(delay) || 0); const rec = { cb, due: vt.vt + ms, cleared: false, fired: false, id: vt.timerId++, args: rest }; vt.timers.set(rec.id, rec); return rec.id; };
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
      for (const cb of cbs) { try { cb(vt.vt); } catch (e) { vt.errors.push(String(e).slice(0, 300)); } }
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
  vt.row = () => {
    const c = vt.getScene(); if (!c) return null;
    const g = c.gk;
    const t12 = g.thrown.filter((t) => t.r !== 9).length;
    return {
      tick: c.tick, overlay: c.overlay, turn: c.turn, ct: c.counterTimer, bh: c.bossHits, hp: c.player.hp, st: c.stageNo, cy: c.cycle,
      d: c.segmentTick, pt: c.boss.patternTick, atk: c.boss.attackTimer, seq: [...c.attackSequence], rot: g.rotors.length, t12, t9: g.thrown.length - t12,
      su: g.slashes.filter((s) => !s.fired).length, sf: g.slashes.filter((s) => s.fired).length, cga: g.chainGears.filter((x) => x.active).length,
      ram: c.rampageActive ? 1 : 0, rph: c.rampagePhase, rt: c.rampageTick,
      wind: g.slashes.filter((s) => !s.fired).map((s) => s.windup).join(','),
    };
  };
  vt.msgDom = () => { const p = [...document.querySelectorAll('p')].find((el) => (el.className || '').includes('min-w-0')); return p ? p.textContent : null; };
  vt.bodyHas = (text) => document.body.innerText.includes(text);
  vt.pressKey = (code) => { window.dispatchEvent(new KeyboardEvent('keydown', { code, cancelable: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code })); };
  vt.settle = async (n = 3) => { for (let i = 0; i < n; i += 1) await new Promise((r) => { const ch = new MessageChannel(); ch.port1.onmessage = () => { try { ch.port1.close(); } catch { /* noop */ } r(); }; ch.port2.postMessage(0); }); };
  vt.swap = new WeakSet();
  vt.markSwitch = (key, tick) => { if (vt._fk && vt._fk !== key) { vt._swaps.push({ tick, key }); } vt._fk = key; };
}

const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const report = { site: SITE, baseUrl: SITE_URL, startedAt: new Date().toISOString(), blockedDb: [], dbWrites: [], consoleErrors: [], blockedDbConsole: [], tests: {}, shots: [] };

async function newPage(viewport = { width: 1280, height: 900 }) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await context.newPage();
  await page.addInitScript(initScript);
  page.on('pageerror', (e) => report.consoleErrors.push(String(e).slice(0, 300)));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const t = m.text().slice(0, 300);
    if (/Failed to load resource|ERR_FAILED|net::ERR_ABORTED/.test(t)) report.blockedDbConsole.push(t);
    else report.consoleErrors.push(t);
  });
  await page.route('**/rest/v1/**', (route) => {
    const req = route.request();
    report.blockedDb.push(`${req.method()} ${req.url()}`);
    if (req.method() !== 'GET' && req.method() !== 'HEAD' && req.method() !== 'OPTIONS') report.dbWrites.push(`${req.method()} ${req.url()}`);
    route.abort();
  });
  return { context, page };
}

async function openGearBattle(page, difficultyLabel, modeLabel = null) {
  await page.goto(SITE_URL, { waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 20000 });
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await page.getByText('보스 선택').waitFor({ timeout: 10000 });
  await page.waitForTimeout(120);
  await page.locator('button', { hasText: '기어 나이트' }).first().click();
  await page.waitForTimeout(120);
  await page.locator('button', { hasText: modeLabel ?? difficultyLabel }).first().click();
  await page.waitForTimeout(100);
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 15000 });
  await page.waitForTimeout(60);
  await page.getByRole('button', { name: '전투 시작' }).click();
  await page.waitForTimeout(30);
  await page.evaluate(async () => { const vt = window.__vt; vt.getScene(); vt.pump(2); await vt.settle(3); });
}

async function shot(page, name) {
  const file = join(OUT, `${name}.png`);
  await page.screenshot({ path: file, fullPage: false });
  report.shots.push({ name, file });
}

/* ───────────── impossible: 전체 판(불능) ───────────── */
if (want('impossible')) {
  const { context, page } = await newPage();
  await openGearBattle(page, '불가능');
  const out = await page.evaluate(async () => {
    const vt = window.__vt; const scene = vt.getScene();
    let guard = 0; let lastSeq = ''; let s3Transitions = 0; let s3FirstAt = null;
    let s3D271 = null; let s3D269 = null; let s3D450 = null; let s3D451 = null;
    const slashFires = []; let prevSf = 0; let s4 = null; const ramPhases = []; let prevRamp = null;
    let coexistTotal = 0; let s3Coexist = 0; let victory = null; let s3RotorFrames = 0; let s3RotorFramesPhase2 = 0; let s3Phase2Start = null;
    let s3SeqPhase1Bad = 0; let s3SeqPhase2Bad = 0;
    let ramStart = null; let s4Rows = 0;
    for (; guard < 40000; guard += 1) {
      scene.player.invuln = 90;
      const r = vt.row();
      if (!r) break;
      if (r.overlay === 'bossTurn' && r.st === 3) {
        const key = r.seq.join('+');
        if (lastSeq && key !== lastSeq) { s3Transitions += 1; if (!s3FirstAt) s3FirstAt = { d: r.d, key }; }
        lastSeq = key;
        if (r.d === 269) s3D269 = { seq: r.seq, rot: r.rot, t12: r.t12, su: r.su, atk: r.atk };
        if (r.d === 271 && !s3D271) { s3D271 = { seq: r.seq, rot: r.rot, t12: r.t12, su: r.su, cga: r.cga, wind: r.wind, atk: r.atk }; s3Phase2Start = r.tick; }
        if (r.d === 450) s3D450 = { su: r.su, sf: r.sf, cga: r.cga, rot: r.rot };
        if (r.d === 451 && !s3D451) s3D451 = { su: r.su, cga: r.cga, wind: r.wind, rot: r.rot };
        if (r.d >= 1 && r.d <= 270 && key !== 'rotor+throw') s3SeqPhase1Bad += 1;
        if (r.d >= 271 && key !== 'throw+slash+chain') s3SeqPhase2Bad += 1;
        if (r.rot > 0) s3RotorFrames += 1;
        if (s3D271 && r.rot > 0) s3RotorFramesPhase2 += 1;
        if (r.sf > prevSf) slashFires.push(r.d); prevSf = r.sf;
      }
      if (r.overlay === 'bossTurn' && r.st === 4) {
        if (!s4) { s4 = { seq: r.seq, sawSlash: false, sawRotor: false, sawChain: false, sawThrow: false, nonRamRows: 0 }; }
        if (!r.ram) {
          s4.nonRamRows += 1;
          if (r.seq.includes('slash')) s4.sawSlash = true;
          if (r.rot > 0) s4.sawRotor = true;
          if (r.cga > 0) s4.sawChain = true;
          if (r.t12 > 0) s4.sawThrow = true;
        } else {
          if (ramStart === null) ramStart = { tick: r.tick, rt: r.rt };
          const pk = `${r.rph}`;
          if (prevRamp !== pk) { prevRamp = pk; ramPhases.push({ phase: r.rph, rt: r.rt, seq: r.seq, tick: r.tick }); }
        }
      }
      if (r.overlay === 'playerTurn' && r.ct <= 90 && r.ct > 0) vt.pressKey('Space');
      if (r.overlay === 'victory') { victory = { tick: r.tick, bh: r.bh, st: r.st, hp: r.hp }; break; }
      if (r.overlay === 'defeat') { victory = { defeat: true, tick: r.tick }; break; }
      vt.pump(1);
    }
    await vt.settle(3);
    return { guard, s3Transitions, s3FirstAt, s3D269, s3D271, s3D450, s3D451, slashFires, s4, ramPhases, ramStart, coexistTotal, s3Coexist, victory, s3RotorFrames, s3RotorFramesPhase2, s3SeqPhase1Bad, s3SeqPhase2Bad, finalRow: vt.row() };
  });
  const ph = out.ramPhases.filter((p) => p.phase >= 0);
  const checks = {
    s3TransitionOnce: out.s3Transitions === 1 && out.s3FirstAt && out.s3FirstAt.d === 271,
    s3Phase1AndPhase2Seq: out.s3SeqPhase1Bad === 0 && out.s3SeqPhase2Bad === 0,
    s3D269: out.s3D269 && out.s3D269.seq.join('+') === 'rotor+throw' && out.s3D269.rot === 1 && out.s3D269.su === 0,
    s3D271: out.s3D271 && out.s3D271.seq.join('+') === 'throw+slash+chain' && out.s3D271.rot === 0 && out.s3D271.t12 === 4 && out.s3D271.su === 4 && out.s3D271.wind === '35,47,59,71' && out.s3D271.cga === 4,
    s3NoRotorAfterSwitch: out.s3RotorFramesPhase2 === 0,
    s3Restart451: out.s3D450 && out.s3D450.su === 0 && out.s3D450.cga === 0 && out.s3D451 && out.s3D451.su === 4 && out.s3D451.cga === 4 && out.s3D451.wind === '35,47,59,71',
    s3SlashFires: JSON.stringify(out.slashFires) === JSON.stringify([306, 318, 330, 342, 486, 498, 510, 522]),
    s4Baseline: out.s4 && out.s4.seq.join('+') === 'rotor+throw+chain' && !out.s4.sawSlash && out.s4.sawRotor && out.s4.sawChain && out.s4.sawThrow,
    rampage5: ph.length === 5 && ph.map((p) => p.phase).join(',') === '0,1,2,3,4' && JSON.stringify(ph.map((p) => p.rt)) === JSON.stringify([120, 330, 720, 1050, 1290]) && JSON.stringify(ph.map((p) => p.seq.join('+'))) === JSON.stringify(['throw+chain', 'rotor+throw', 'slash+chain', 'throw+chain', 'slash']),
    victory4497: out.victory && out.victory.bh === 4 && out.victory.tick === 4497,
  };
  const allOk = Object.values(checks).every(Boolean);
  report.tests.impossible = { allOk, checks, summary: { s3Transitions: out.s3Transitions, s3D269: out.s3D269, s3D271: out.s3D271, slashFires: out.slashFires, s4: out.s4, ramPhases: ph, victory: out.victory, s3RotorFrames: out.s3RotorFrames } };
  console.log('impossible', JSON.stringify({ allOk, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k), victory: out.victory, fires: out.slashFires, s3Transitions: out.s3Transitions }));
  await context.close();
}

/* ───────────── shots: 대표 스크린숏(불능 S3 회전 구간·전환 프레임·검격 시점) ───────────── */
if (want('shots')) {
  const { context, page } = await newPage();
  await openGearBattle(page, '불가능');
  const runTo = async (cond) => page.evaluate(async (cond) => {
    const vt = window.__vt; const scene = vt.getScene();
    let guard = 0;
    for (; guard < 20000; guard += 1) {
      scene.player.invuln = 90;
      const r = vt.row();
      if (r.overlay === 'playerTurn' && r.ct <= 90 && r.ct > 0) vt.pressKey('Space');
      if (r.overlay === 'bossTurn' && r.st === 3 && r.d >= cond.minD && (cond.maxD === undefined || r.d <= cond.maxD) && (cond.seq === undefined || r.seq.join('+') === cond.seq)) break;
      vt.pump(1);
    }
    await vt.settle(4);
    return { row: vt.row(), msg: vt.msgDom() };
  }, cond);
  const a = await runTo({ minD: 200, maxD: 200, seq: 'rotor+throw' });
  await page.evaluate(() => { const s = window.__vt.getScene(); s.player.invuln = 90; });
  await shot(page, 'virt-gearknight-impossible-s3-phase1-rotor');
  const b = await runTo({ minD: 270, maxD: 270, seq: 'rotor+throw' });
  // 다음 펌프 = 전환 프레임(표시 segmentTick 271)
  const sw = await page.evaluate(async () => { const vt = window.__vt; const s = vt.getScene(); s.player.invuln = 90; vt.pump(1); await vt.settle(4); return { row: vt.row(), msg: vt.msgDom() }; });
  await shot(page, 'virt-gearknight-impossible-s3-transition-271');
  const c = await runTo({ minD: 310, maxD: 310, seq: 'throw+slash+chain' });
  await shot(page, 'virt-gearknight-impossible-s3-slash-fired');
  const ok = a.row.d === 200 && b.row.d === 270 && sw.row.d === 271 && sw.row.seq.join('+') === 'throw+slash+chain' && sw.msg === '기어 나이트가 검격과 톱니로 공세를 바꾼다! 경고선을 읽어라!' && c.row.d === 310 && c.row.sf > 0;
  report.tests.shots = { allOk: ok, states: { a: a.row, b: b.row, sw: sw.row, swMsg: sw.msg, c: c.row } };
  console.log('shots', JSON.stringify({ ok, sw: sw.row, msg: sw.msg, c: { d: c.row.d, sf: c.row.sf } }));
  await context.close();
}

/* ───────────── easyNormal: 쉬움·보통 S3 회전 단독(1/2대)·S4 복합 3종 ───────────── */
if (want('easyNormal')) {
  const res = {};
  for (const [key, label] of [['easy', '쉬움'], ['normal', '보통']]) {
    const { context, page } = await newPage();
    await openGearBattle(page, label);
    const out = await page.evaluate(async () => {
      const vt = window.__vt; const scene = vt.getScene();
      let guard = 0; let s3 = null; let s4 = null; let s3RotorsMax = 0; let s4RotorsMax = 0; let seqBad = 0; let coexist = 0; let s3First = null; let s4First = null;
      for (; guard < 20000; guard += 1) {
        scene.player.invuln = 90;
        const r = vt.row();
        if (r.overlay === 'bossTurn' && r.st === 3) {
          if (!s3First) s3First = r.seq.join('+');
          s3RotorsMax = Math.max(s3RotorsMax, r.rot);
          if (r.seq.length !== 1 || r.seq[0] !== 'rotor') seqBad += 1;
          if (r.rot > 0 && r.sf > 0) coexist += 1;
          if (r.d === 60) s3 = { seq: r.seq, rot: r.rot, t12: r.t12, su: r.su };
        }
        if (r.overlay === 'bossTurn' && r.st === 4) {
          if (!s4First) s4First = r.seq.join('+');
          s4RotorsMax = Math.max(s4RotorsMax, r.rot);
          if ([...r.seq].sort().join('+') !== 'chain+slash+throw') seqBad += 1;
          if (r.d === 60) { s4 = { seq: r.seq, rot: r.rot, t12: r.t12, su: r.su, sf: r.sf }; break; }
        }
        if (r.overlay === 'playerTurn' && r.ct <= 90 && r.ct > 0) vt.pressKey('Space');
        vt.pump(1);
      }
      return { guard, s3First, s4First, s3, s4, s3RotorsMax, s4RotorsMax, seqBad, coexist };
    });
    const expectRotors = key === 'easy' ? 1 : 2;
    const checks = {
      s3RotorOnly: out.s3First === 'rotor' && out.s3 && out.s3.seq.join('+') === 'rotor' && out.s3RotorsMax === expectRotors && out.s3.su === 0 && out.s3.t12 === 0,
      s4ThreeCombo: out.s4First && [...out.s4First.split('+')].sort().join('+') === 'chain+slash+throw' && out.s4RotorsMax === 0 && (out.s4.su + out.s4.sf) > 0 && out.s4.t12 > 0,
      noSeqViolation: out.seqBad === 0,
      noRotorSlashCoexist: out.coexist === 0,
    };
    const allOk = Object.values(checks).every(Boolean);
    res[key] = { allOk, checks, ...out };
    console.log(`easyNormal-${key}`, JSON.stringify({ allOk, checks, s3: out.s3, s4: out.s4, s3RotorsMax: out.s3RotorsMax, s4RotorsMax: out.s4RotorsMax }));
    await context.close();
  }
  report.tests.easyNormal = res;
}

/* ───────────── hard: 기존 조합 유지(S3 3종·회전 없음 / S4 회전+1종) ───────────── */
if (want('hard')) {
  const { context, page } = await newPage();
  await openGearBattle(page, '어려움');
  const out = await page.evaluate(async () => {
    const vt = window.__vt; const scene = vt.getScene();
    let guard = 0; let s3Seqs = new Set(); let s4Seqs = new Set(); let s3Done = false; let s3 = null; let s4 = null;
    for (; guard < 12000; guard += 1) {
      scene.player.invuln = 90;
      const r = vt.row();
      if (r.overlay === 'bossTurn' && r.st === 3) { s3Seqs.add([...r.seq].sort().join('+')); if (r.d === 60) { s3 = { seq: r.seq, rot: r.rot, sf: r.sf }; s3Done = true; } }
      if (r.overlay === 'bossTurn' && r.st === 4) { s4Seqs.add([...r.seq].sort().join('+')); if (r.d === 60) { s4 = { seq: r.seq, rot: r.rot, t12: r.t12, cga: r.cga }; break; } }
      if (r.overlay === 'playerTurn' && r.ct <= 90 && r.ct > 0) vt.pressKey('Space');
      vt.pump(1);
    }
    return { guard, s3Seqs: [...s3Seqs], s4Seqs: [...s4Seqs], s3, s4, s3Done };
  });
  const s3Ok = out.s3Seqs.length === 1 && out.s3Seqs[0] === 'chain+slash+throw' && out.s3 && out.s3.rot === 0 && out.s3.sf > 0;
  const s4Ok = out.s4Seqs.every((k) => { const parts = k.split('+'); return parts.includes('rotor') && parts.length === 2; }) && out.s4 && out.s4.rot >= 1;
  const checks = { hardS3Unchanged: !!s3Ok, hardS4RotorPlusOne: !!s4Ok };
  const allOk = Object.values(checks).every(Boolean);
  report.tests.hard = { allOk, checks, ...out };
  console.log('hard', JSON.stringify({ allOk, checks, s3Seqs: out.s3Seqs, s4Seqs: out.s4Seqs, s3: out.s3, s4: out.s4 }));
  await context.close();
}

/* ───────────── endless: 무한모드 HUD·1→2사이클 규칙 ───────────── */
if (want('endless')) {
  const { context, page } = await newPage();
  await openGearBattle(page, '무한');
  const out = await page.evaluate(async () => {
    const vt = window.__vt; const scene = vt.getScene();
    const hudStart = vt.row();
    const has1_1 = vt.bodyHas('도달 1사이클 1단계');
    const entries = []; let lastKey = ''; let guard = 0; let coexist = 0; let has2_1 = false; let reached = null;
    for (; guard < 20000; guard += 1) {
      scene.player.invuln = 90;
      const r = vt.row();
      if (r.overlay === 'bossTurn' && r.d === 2) {
        const k = `${r.cy}-${r.st}-${[...r.seq].sort().join('+')}`;
        if (k !== lastKey && !entries.some((e) => e.k === k)) { entries.push({ k, cy: r.cy, st: r.st, seq: r.seq }); lastKey = k; }
      }
      if (r.overlay === 'bossTurn' && r.cy === 2 && r.st === 1 && r.d >= 3) { reached = { cy: r.cy, st: r.st, seq: r.seq }; break; }
      if (r.rot > 0 && r.sf > 0) coexist += 1;
      if (r.overlay === 'playerTurn' && r.ct <= 90 && r.ct > 0) vt.pressKey('Space');
      vt.pump(1);
    }
    await vt.settle(4);
    has2_1 = vt.bodyHas('도달 2사이클 1단계');
    return { hudStart: { cy: hudStart.cy, st: hudStart.st, seq: hudStart.seq }, has1_1, entries, has2_1, reached, coexist, bodySnippet: document.body.innerText.slice(0, 300) };
  });
  const seqOf = (cy, st) => out.entries.find((e) => e.cy === cy && e.st === st)?.seq ?? null;
  const c1s1 = seqOf(1, 1); const c1s2 = seqOf(1, 2); const c1s3 = seqOf(1, 3); const c1s4 = seqOf(1, 4); const c2s1 = seqOf(2, 1);
  const checks = {
    hud1_1: out.hudStart.cy === 1 && out.hudStart.st === 1 && out.has1_1,
    cycle1Rules: !!c1s1 && c1s1.join('+') === 'throw' && !!c1s2 && c1s2.length === 2 && !c1s2.includes('rotor') && !!c1s3 && [...c1s3].sort().join('+') === 'chain+slash+throw' && !!c1s4 && [...c1s4].sort().join('+') === 'rotor+throw',
    reachedCycle2Stage1: out.reached && out.reached.cy === 2 && out.reached.st === 1 && out.has2_1 && !!c2s1 && c2s1.join('+') === 'throw',
    noRotorSlashCoexist: out.coexist === 0,
  };
  const allOk = Object.values(checks).every(Boolean);
  report.tests.endless = { allOk, checks, ...out };
  console.log('endless', JSON.stringify({ allOk, checks, entries: out.entries, has2_1: out.has2_1 }));
  await context.close();
}

report.finishedAt = new Date().toISOString();
report.dbWritesZero = report.dbWrites.length === 0;
await writeFile(join(OUT, 'virtual-qa.json'), JSON.stringify(report, null, 2));
console.log('wrote', join(OUT, 'virtual-qa.json'));
await browser.close();
