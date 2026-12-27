/**
 * CMD-20261225-016 — 크로노 무한모드 HUD 표기 · 전환 스필 수정 검증 (브라우저 가상 rAF).
 *
 * 실행:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/chronoFixCmd016BrowserQa.mjs hud spill modes pause lifecycle
 *
 * - 로컬 env-less dist를 정적 서버로 제공한다(빌드 산출물 그대로).
 * - 가상 rAF + **가상 시계 기반 900ms 타이머**(vt 시간 900ms 경과 시 발동)로 실제 컴포넌트(BossBattle)를 실행한다.
 *   · vt.hz=60 → 900ms=54프레임, 30Hz → 27프레임, 120/144Hz → 108/130프레임(게임 스텝은 60Hz 페이서로 54스텝).
 *   · 프레임 간격 지터(불규칙)는 evaluate 루프에서 vt.pumpDt(dt)로 직접 공급한다.
 * - 입력은 실제 경로(KeyboardEvent keydown/keyup)로 넣는다. 운영 DB 금지: \/rest\/v1\/ 요청 기록·차단.
 * - 실제 벽시계·실기기 측정이 아니다("가상 rAF").
 * 결과 기본 경로: docs/data/chrono-qa-fixes-cmd016/p0/browser (QA_OUT로 변경).
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4620);
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'chrono-qa-fixes-cmd016', 'p0', 'browser');
const ROOT = process.env.QA_DIST ?? join(process.cwd(), 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
const tests = process.argv.slice(2).filter((a) => !a.startsWith('-'));
const want = (name) => tests.length === 0 || tests.includes(name);

await mkdir(OUT, { recursive: true });
if (!existsSync(join(ROOT, 'index.html'))) {
  console.error('missing dist', ROOT);
  process.exit(1);
}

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
  let __a = (window.__chronoSeed ?? 0x9e3779b9) >>> 0;
  Math.random = () => { __a = (__a + 0x6d2b79f5) >>> 0; let t = __a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const realSetTimeout = window.setTimeout.bind(window);
  window.__realSetTimeout = realSetTimeout;
  const vt = {
    hz: 60, vt: 1000, nextRaf: 1, rafQ: new Map(), timers: [], timerId: 1, errors: [], pressed: new Set(),
    t900: 0, pumpIndex: 0, timerLog: [], fireLog: [], scene: null,
  };
  window.__vt = vt;
  window.requestAnimationFrame = (cb) => { const id = vt.nextRaf++; vt.rafQ.set(id, cb); return id; };
  window.cancelAnimationFrame = (id) => vt.rafQ.delete(id);
  // 900ms 전환 예약(일시정지 재개 시 remaining≈900ms)을 가상 시계 타이머로 가로챈다.
  window.setTimeout = function (cb, delay, ...rest) {
    if (typeof delay === "number" && delay >= 780 && delay <= 1000) {
      const rec = { cb, delay, due: vt.vt + delay, cleared: false, fired: false, id: vt.timerId++, createdPump: vt.pumpIndex, createdAtVt: vt.vt };
      vt.timers.push(rec);
      if (delay >= 750) vt.t900 += 1;
      vt.timerLog.push({ id: rec.id, delay: Math.round(delay * 10) / 10, createdPump: rec.createdPump, createdAtVt: Math.round(rec.createdAtVt) });
      return rec.id;
    }
    return realSetTimeout(cb, delay, ...rest);
  };
  window.clearTimeout = function (id) {
    const rec = vt.timers.find((r) => r.id === id);
    if (rec && !rec.fired) { rec.cleared = true; rec.clearedAtPump = vt.pumpIndex; }
    return undefined;
  };
  vt.pumpDt = (dt) => {
    vt.vt += dt;
    vt.pumpIndex += 1;
    const due = vt.timers.filter((r) => !r.cleared && !r.fired && vt.vt + 1e-6 >= r.due).sort((a, b) => a.due - b.due);
    for (const rec of due) {
      rec.fired = true;
      vt.fireLog.push({ id: rec.id, pump: vt.pumpIndex, atVt: Math.round(vt.vt), delay: Math.round(rec.delay * 10) / 10, createdPump: rec.createdPump, elapsedVtMs: Math.round(vt.vt - rec.createdAtVt) });
      try { rec.cb(); } catch (e) { vt.errors.push(String(e)); }
    }
    const cbs = [...vt.rafQ.values()];
    vt.rafQ.clear();
    for (const cb of cbs) { try { cb(vt.vt); } catch (e) { vt.errors.push(String(e).slice(0, 300)); } }
  };
  vt.pump = (n = 1) => { for (let i = 0; i < n; i += 1) vt.pumpDt(1000 / vt.hz); };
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
    const canvas = document.querySelector('canvas');
    if (!canvas) return null;
    if (vt.scene && vt.sceneCanvas === canvas) return vt.scene;
    vt.sceneCanvas = canvas;
    vt.scene = vt.findScene();
    return vt.scene;
  };
  vt.snap = () => {
    const c = vt.getScene();
    if (!c) return null;
    return {
      tick: c.tick, overlay: c.overlay, turn: c.turn,
      counterTimer: c.counterTimer, counterConsumed: c.counterConsumed, counterHold: c.counterHold,
      bossHits: c.bossHits, hp: c.player.hp, invuln: c.player.invuln,
      px: +c.player.x.toFixed(2), py: +c.player.y.toFixed(2),
      cycle: c.cycle, stageNo: c.stageNo, reversalArmed: c.reversalArmed, timeReverseTimer: c.timeReverseTimer,
      attackKind: c.boss.attackKind, attackTimer: c.boss.attackTimer, attackDuration: (c.boss.attackDuration ?? c.attackDuration),
      patternTick: c.boss.patternTick, rampageActive: c.rampageActive, rampageStarted: c.rampageStarted,
      bullets: c.bullets.length, blades: c.boss.blades.length, unfired: c.boss.blades.filter((l) => !l.fired).length,
      floats: c.floats.map((f) => f.text),
    };
  };
  vt.row = () => {
    const c = vt.getScene();
    if (!c) return null;
    return {
      p: vt.pumpIndex, v: Math.round(vt.vt), t: c.tick, o: c.overlay, tu: c.turn,
      ct: c.counterTimer, cc: c.counterConsumed ? 1 : 0, ch: c.counterHold,
      bh: c.bossHits, ak: c.boss.attackKind, pt: c.boss.patternTick, at: c.boss.attackTimer, ad: (c.boss.attackDuration ?? c.attackDuration),
      b: c.bullets.length, bl: c.boss.blades.length, uf: c.boss.blades.filter((l) => !l.fired).length,
      h: c.player.hp, cy: c.cycle, st: c.stageNo, rm: c.rampageActive ? 1 : 0,
    };
  };
  vt.setDir = () => {};
  vt.releaseAll = () => { for (const code of [...vt.pressed]) window.dispatchEvent(new KeyboardEvent('keyup', { code })); vt.pressed.clear(); };
  vt.pressSpace = () => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', repeat: false })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })); };
  vt.settle = async (n = 1) => { for (let i = 0; i < n; i += 1) await new Promise((r) => realSetTimeout(r, 0)); };
  vt.yield = () => new Promise((r) => { const ch = new MessageChannel(); ch.port1.onmessage = () => { try { ch.port1.close(); } catch { /* noop */ } r(); }; ch.port2.postMessage(0); });
  vt.text = () => document.body.innerText;
  vt.msg = () => { const el = [...document.querySelectorAll('p')].find((p) => p.className && /text-amber-100\/90/.test(p.className)); return el ? el.textContent : null; };
  vt.hud = () => {
    const spans = [...document.querySelectorAll('span')].map((e) => (e.textContent ?? '').trim()).filter(Boolean);
    const reach = spans.find((t) => t.startsWith('도달 ')) ?? null;
    const best = spans.find((t) => t === '첫 기록에 도전 중' || (t.startsWith('최고 ') && /사이클/.test(t))) ?? null;
    const cycle = spans.find((t) => t.startsWith('CYCLE ')) ?? null;
    const survival = spans.find((t) => t.startsWith('생존 ')) ?? null;
    const header = [...document.querySelectorAll('h1')].map((e) => e.textContent?.trim()).find(Boolean) ?? null;
    const stageLabel = spans.find((t) => /^\d+사이클 · \d+단계$/.test(t)) ?? null;
    return { reach, best, cycle, survival, header, stageLabel };
  };
  vt.ls = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  vt.setVisibility = (state) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => state === 'hidden' });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
    document.dispatchEvent(new Event('visibilitychange'));
  };
}

const server = await startServer();
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });

async function openBattle(opts = {}) {
  const context = await browser.newContext({
    viewport: opts.viewport ?? { width: 1280, height: 900 },
    isMobile: opts.isMobile ?? false,
    hasTouch: opts.hasTouch ?? false,
    deviceScaleFactor: opts.dpr ?? 1,
  });
  const page = await context.newPage();
  const errors = [];
  const dbRequests = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Supabase environment variables are not configured/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.route('**/rest/v1/**', (route) => { dbRequests.push(`${route.request().method()} ${route.request().url()}`); route.abort(); });
  if (opts.seed !== undefined) await page.addInitScript((seed) => { window.__chronoSeed = seed >>> 0; }, opts.seed);
  if (opts.bestRecords) await page.addInitScript((rec) => { localStorage.setItem('clocktower.records.best.v1', JSON.stringify(rec)); localStorage.removeItem('clocktower.records.best.v1.backup'); }, opts.bestRecords);
  await page.addInitScript(initScript);
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await page.locator('button', { hasText: '크로노' }).first().click();
  await page.waitForTimeout(60);
  await page.locator('button', { hasText: opts.difficultyLabel }).filter({ has: page.locator('span') }).first().click();
  await page.waitForTimeout(40);
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: /연습 시작|전투 시작/ }).waitFor({ timeout: 10000 });
  if (opts.hz) await page.evaluate((h) => { window.__vt.hz = h; }, opts.hz);
  await page.getByRole('button', { name: /연습 시작|전투 시작/ }).click();
  await page.waitForTimeout(40);
  await page.evaluate(async () => { window.__vt.getScene(); window.__vt.pump(2); await window.__vt.settle(2); });
  return { context, page, errors, dbRequests };
}

/** 전환 스필 분석: rows(프레임별) + timerLog/fireLog/presses → 대기 구간 스폰 이벤트. */
function analyze(rows, presses, timerLog, fireLog) {
  const out = { transitions: [] };
  const pressPumps = presses.map((p) => p.pump);
  for (let i = 0; i < presses.length; i += 1) {
    const press = presses[i];
    const nextPress = i + 1 < presses.length ? presses[i + 1].pump : Infinity;
    // 대기(900ms 예약) 종료 = startBossTurn이 실행된 행(patternTick 0 · attackTimer === attackDuration).
    // (사운드 보이스 해제 등 다른 setTimeout(380/780ms)과 구분하기 위해 행 상태에서 직접 찾는다.)
    const fireRow0 = rows.find((r) => r.p > press.pump && r.p < nextPress && r.pt === 0 && r.at === r.ad) ?? null;
    const firePump = fireRow0 ? fireRow0.p : null;
    const fire = firePump !== null ? (fireLog.find((f) => f.pump === firePump) ?? null) : null;
    // 대기 구간: press.pump < p < firePump (firePump의 rAF는 이미 새 단계 첫 스텝)
    const waitEnd = firePump ?? nextPress;
    const waitRows = rows.filter((r) => r.p > press.pump && r.p < waitEnd);
    const spillEvents = [];
    let prev = rows.find((r) => r.p === press.pump) ?? null;
    for (const r of rows.filter((x) => x.p > press.pump && x.p <= waitEnd)) {
      if (r.b > prev.b || r.bl > prev.bl) {
        const isWaitFrame = r.p < waitEnd;
        spillEvents.push({
          pump: r.p, duringWait: isWaitFrame, patternTick: r.pt, attackKind: r.ak, stage: r.bh,
          bulletsAdded: r.b - prev.b, bladesAdded: r.bl - prev.bl, bulletsAfter: r.b, bladesAfter: r.bl,
        });
      }
      prev = r;
    }
    const fireRow = fireRow0;
    const firstAttackRow = firePump !== null ? rows.find((r) => r.p > firePump && r.pt === 1) : null;
    out.transitions.push({
      press: { pump: press.pump, tick: press.tick, counterTimer: press.counterTimer, bossHits: press.bossHits, patternTick: press.patternTick, attackKind: press.attackKind },
      timer: fire ? { delay: fire.delay, createdPump: fire.createdPump, firedPump: fire.pump, elapsedVtMs: fire.elapsedVtMs } : null,
      waitPumpCount: waitRows.length,
      spillSpawnsDuringWait: spillEvents.filter((e) => e.duringWait),
      spawnsAtFirePump: spillEvents.filter((e) => !e.duringWait).map((e) => ({ pump: e.pump, patternTick: e.patternTick, attackKind: e.attackKind, bulletsAdded: e.bulletsAdded, bladesAdded: e.bladesAdded, bulletsAfter: e.bulletsAfter, bladesAfter: e.bladesAfter })),
      bulletsAtStageStart: fireRow ? fireRow.b : null,
      bladesAtStageStart: fireRow ? fireRow.bl : null,
      newStageFirstRow: firstAttackRow ? { pump: firstAttackRow.p, patternTick: firstAttackRow.pt, attackKind: firstAttackRow.ak, attackTimer: firstAttackRow.at, attackDuration: firstAttackRow.ad } : null,
    });
  }
  return out;
}

// ── HUD: 무한모드 도달 표기 (1-1, 2-2, 4-3, 12-4, 13-1) ───────────────────────────────
if (want('hud')) {
  const result = { milestones: [], pageErrors: [], dbRequests: [] };
  // (a) 자연 진행(무적 강제) 1-1 → 13-1
  {
    const { context, page, errors, dbRequests } = await openBattle({ difficultyLabel: '무한', seed: 0x51e3779b });
    const targets = [[1, 1], [2, 2], [4, 3], [12, 4], [13, 1]];
    // 1-1 즉시 캡처
    const capture = async (cycle, stage) => {
      const hud = await page.evaluate(() => window.__vt.hud());
      const snap = await page.evaluate(() => { const s = window.__vt.snap(); return { tick: s.tick, cycle: s.cycle, stageNo: s.stageNo, overlay: s.overlay }; });
      const file = join(OUT, `hud-${cycle}-${stage}.png`);
      await page.screenshot({ path: file });
      return { cycle, stage, snap, hud, screenshot: file };
    };
    result.milestones.push(await capture(1, 1));
    for (const [cycle, stage] of targets.slice(1)) {
      let reached = false;
      let lastSnap = null;
      for (let chunk = 0; chunk < 70 && !reached; chunk += 1) {
        const out = await page.evaluate(async ({ cycle, stage, maxPumps }) => {
          const vt = window.__vt;
          const scene = vt.getScene();
          let last = null;
          for (let i = 0; i < maxPumps; i += 1) {
            const s = vt.snap();
            if (!s) return { reached: false, snap: null, last };
            if (s.overlay === 'defeat') return { reached: false, defeat: true, snap: { tick: s.tick, cycle: s.cycle, stageNo: s.stageNo, overlay: s.overlay } };
            if (s.cycle === cycle && s.stageNo === stage && s.tick > 0) return { reached: true, snap: { tick: s.tick, cycle: s.cycle, stageNo: s.stageNo, overlay: s.overlay } };
            scene.player.invuln = 90; // 무피격 강제(장면 재현 전용)
            if (s.overlay === 'playerTurn' && s.turn === 'player' && !s.counterConsumed && s.counterTimer <= 90) vt.pressSpace();
            vt.pump(1);
            await vt.yield();
            last = s;
          }
          return { reached: false, snap: null, last };
        }, { cycle, stage, maxPumps: 900 });
        lastSnap = out.snap ?? out.last ?? lastSnap;
        if (out.reached) reached = true;
        else if (out.defeat) break;
      }
      if (reached) result.milestones.push(await capture(cycle, stage));
      else result.milestones.push({ cycle, stage, reached: false, lastSnap });
    }
    result.pageErrors = errors.slice(0, 3);
    result.dbRequests = dbRequests.slice(0, 5);
    result.vtErrors = await page.evaluate(() => window.__vt.errors.slice(0, 3));
    result.t900 = await page.evaluate(() => window.__vt.t900);
    await context.close();
  }
  // (b) 과거 구 기준(v1) 기록 + 신 기준(v2) 기록 표시 유지
  for (const variant of [
    { name: 'old-v1', reachVersion: 1, cycle: 5, stage: 4 },
    { name: 'old-noversion', reachVersion: undefined, cycle: 3, stage: 4 },
    { name: 'new-v2', reachVersion: 2, cycle: 12, stage: 4 },
  ]) {
    const entry = { bossId: 'chrono', mode: 'endless', difficulty: 'impossible', metric: 'survival', survivalMs: 523800, survivalSeconds: 523, cycle: variant.cycle, stage: variant.stage, hpLeft: 0, outcome: 'defeat', achievedAt: '2026-12-20T00:00:00.000Z', updatedAt: '2026-12-20T00:00:00.000Z', schemaVersion: 1, synced: false, syncId: 'legacy-test', syncedAt: null };
    if (variant.reachVersion !== undefined) entry.reachVersion = variant.reachVersion;
    const bestRecords = { schemaVersion: 1, updatedAt: '2026-12-20T00:00:00.000Z', records: [entry] };
    const { context, page, errors, dbRequests } = await openBattle({ difficultyLabel: '무한', seed: 0x1111, bestRecords });
    const hud = await page.evaluate(() => window.__vt.hud());
    const stored = await page.evaluate(() => window.__vt.ls('clocktower.records.best.v1'));
    result[`record_${variant.name}`] = { hud, stored };
    await context.close();
    void errors; void dbRequests;
  }
  // (c) 실패(패배) 결과 화면 문구와 기록 저장 확인(무한 1사이클: 시작 후 입력 없이 둠)
  {
    const { context, page, errors, dbRequests } = await openBattle({ difficultyLabel: '무한', seed: 0x2222 });
    const out = await page.evaluate(async () => {
      const vt = window.__vt;
      for (let i = 0; i < 6000; i += 1) {
        const s = vt.snap();
        if (s.overlay === 'defeat') break;
        vt.pump(1);
        await vt.yield();
      }
      await vt.settle(3);
      return { snap: vt.snap(), text: vt.text().slice(0, 500), best: vt.ls('clocktower.records.best.v1') };
    });
    result.defeatScreen = { snap: out.snap && { tick: out.snap.tick, cycle: out.snap.cycle, stageNo: out.snap.stageNo, overlay: out.snap.overlay }, text: out.text, bestEntries: out.best?.records?.map((r) => ({ key: r.key, survivalMs: r.survivalMs, cycle: r.cycle, stage: r.stage, reachVersion: r.reachVersion })) ?? null };
    result.defeatErrors = errors.slice(0, 2);
    result.defeatDb = dbRequests.slice(0, 3);
    await context.close();
  }
  await writeFile(join(OUT, 'hud.json'), JSON.stringify(result, null, 2));
  console.log('HUD', JSON.stringify(result.milestones.map((m) => ({ c: m.cycle, s: m.stage, reached: m.reached ?? true, reach: m.hud?.reach, best: m.hud?.best, cycleLabel: m.hud?.cycle }))));
  console.log('HUD records', JSON.stringify({ old: result.record_old_v1?.hud, nov: result.record_old_noversion?.hud, v2: result.record_new_v2?.hud }));
  console.log('HUD defeat', JSON.stringify(result.defeatScreen));
}

// ── SPILL: 전환 스필 프레임레이트 스윕 (4난이도 × 30/60/120/144Hz/불규칙) ────────────────
async function runSpillScenario({ difficultyLabel, hz, irregular, label, maxTransitions = 1, fullRun = false, counterThreshold = 90 }) {
  const { context, page, errors, dbRequests } = await openBattle({ difficultyLabel, seed: 0x77770000 + (label.length * 131), hz });
  const out = await page.evaluate(async ({ hz, irregular, maxTransitions, fullRun, counterThreshold }) => {
    const vt = window.__vt;
    const scene = vt.getScene();
    const rows = [];
    const presses = [];
    let jitterSeed = 12345;
    const jrand = () => { jitterSeed = (jitterSeed * 1664525 + 1013904223) >>> 0; return jitterSeed / 4294967296; };
    const baseDt = 1000 / hz;
    const maxPumps = fullRun ? 30000 : Math.ceil(Math.max(900, 700 * (hz / 60)) * 1.6);
    rows.push(vt.row());
    for (let i = 0; i < maxPumps; i += 1) {
      const s = vt.snap();
      if (!s) break;
      if (s.overlay === 'victory' || s.overlay === 'defeat') { rows.push(vt.row()); break; }
      scene.player.invuln = 90; // 피격 방지(전환 검증 전용 — 무피격 강제)
      if (s.overlay === 'playerTurn' && s.turn === 'player' && !s.counterConsumed && s.counterTimer <= counterThreshold) {
        const snapBefore = vt.row();
        vt.pressSpace();
        presses.push({ pump: snapBefore.p, tick: snapBefore.t, counterTimer: snapBefore.ct, bossHits: snapBefore.bh, patternTick: snapBefore.pt, attackKind: snapBefore.ak });
        if (!fullRun && presses.length >= maxTransitions) {
          // 전환 1회 완료 후 새 단계 첫 공격+타이머 정착까지 추가 진행
          rows.push(vt.row());
          // 이하 루프에서 fire + 6 스텝까지 기록
          var stopAfter = vt.pumpIndex + Math.ceil(hz * 1.6) + 12;
        }
      }
      let dt = baseDt;
      if (irregular) {
        const r = jrand();
        dt = baseDt * (0.55 + 0.9 * r);
        if (i % 41 === 40) dt = 52; // 간헐 스톨(프레임 드랍)
        if (i % 97 === 96) dt = baseDt * 1.9;
      }
      vt.pumpDt(dt);
      rows.push(vt.row());
      await vt.yield();
      if (typeof stopAfter === 'number' && vt.pumpIndex >= stopAfter) break;
    }
    vt.releaseAll();
    return { rows, presses, timerLog: vt.timerLog, fireLog: vt.fireLog, errors: vt.errors.slice(0, 3), t900: vt.t900, endSnap: vt.snap() };
  }, { hz, irregular, maxTransitions, fullRun, counterThreshold });
  await context.close();
  const analysis = analyze(out.rows, out.presses, out.timerLog, out.fireLog);
  return {
    label, difficultyLabel, hz, irregular,
    transitions: analysis.transitions.map((t) => ({
      press: t.press, timer: t.timer, waitPumpCount: t.waitPumpCount,
      spillCount: t.spillSpawnsDuringWait.length, spillSpawnsDuringWait: t.spillSpawnsDuringWait.slice(0, 6),
      spawnsAtFirePump: t.spawnsAtFirePump, bulletsAtStageStart: t.bulletsAtStageStart, bladesAtStageStart: t.bladesAtStageStart,
      newStageFirstRow: t.newStageFirstRow,
    })),
    presses: out.presses.length,
    timerLog: out.timerLog,
    fireLog: out.fireLog,
    rowsCount: out.rows.length,
    rows: out.rows,
    endSnap: out.endSnap && { tick: out.endSnap.tick, overlay: out.endSnap.overlay, bossHits: out.endSnap.bossHits, stageNo: out.endSnap.stageNo, cycle: out.endSnap.cycle, hp: out.endSnap.hp },
    pageErrors: errors.slice(0, 3), dbRequests: dbRequests.slice(0, 5), vtErrors: out.errors, t900: out.t900,
  };
}

if (want('spill')) {
  const matrix = {};
  const scenarios = [
    { label: '60Hz', hz: 60, irregular: false },
    { label: '30Hz', hz: 30, irregular: false },
    { label: '120Hz', hz: 120, irregular: false },
    { label: '144Hz', hz: 144, irregular: false },
    { label: 'irregular60', hz: 60, irregular: true },
  ];
  for (const diff of [
    { label: '쉬움', key: 'easy' }, { label: '보통', key: 'normal' }, { label: '어려움', key: 'hard' }, { label: '불가능', key: 'impossible' },
  ]) {
    for (const sc of scenarios) {
      const r = await runSpillScenario({ difficultyLabel: diff.label, hz: sc.hz, irregular: sc.irregular, label: `${diff.key}_${sc.label}`, maxTransitions: 1 });
      const t = r.transitions[0];
      matrix[`${diff.key}_${sc.label}`] = {
        press: t?.press ?? null, timer: t?.timer ?? null, waitPumpCount: t?.waitPumpCount ?? null,
        spillCount: t?.spillCount ?? 0, spillSpawnsDuringWait: t?.spillSpawnsDuringWait ?? [],
        bulletsAtStageStart: t?.bulletsAtStageStart ?? null, spawnsAtFirePump: t?.spawnsAtFirePump ?? [],
        newStageFirstRow: t?.newStageFirstRow ?? null,
        pageErrors: r.pageErrors, vtErrors: r.vtErrors, dbRequests: r.dbRequests,
      };
      console.log('SPILL', `${diff.key}_${sc.label}`, JSON.stringify(matrix[`${diff.key}_${sc.label}`]).slice(0, 420));
      await writeFile(join(OUT, `spill-${diff.key}-${sc.label}.json`), JSON.stringify(r, null, 2));
    }
  }
  await writeFile(join(OUT, 'spill-summary.json'), JSON.stringify({ generatedAt: new Date().toISOString(), matrix }, null, 2));
}

// ── MODES: 반격 정책(완벽/일반/미스) · 중복 입력 · 무한 홀드 ─────────────────────────
if (want('modes')) {
  const out = {};

  // (a) 일반 반격(normal counter) + 중복 입력(같은 프레임 2연타·repeat·대기 중 Space)
  {
    const { context, page, errors, dbRequests } = await openBattle({ difficultyLabel: '보통', seed: 0x3333, hz: 60 });
    out.normalCounter = await page.evaluate(async () => {
      const vt = window.__vt; const scene = vt.getScene();
      const rows = []; const presses = [];
      // 첫 반격 창까지
      for (let i = 0; i < 1200; i += 1) {
        const s = vt.snap();
        scene.player.invuln = 90;
        if (s.overlay === 'playerTurn' && s.turn === 'player') break;
        vt.pump(1); await vt.yield();
      }
      // timer 210 도달까지(정상 구간 122~270)
      for (let i = 0; i < 200; i += 1) { if (vt.snap().counterTimer <= 210) break; vt.pump(1); await vt.yield(); }
      const at = vt.snap();
      // 같은 프레임 중복 입력: Space + repeat + Space
      vt.pressSpace();
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', repeat: true }));
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', repeat: false }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
      const afterPress = vt.snap();
      rows.push(vt.row());
      presses.push({ pump: vt.pumpIndex, tick: afterPress.tick, counterTimer: at.counterTimer, bossHits: at.bossHits, patternTick: at.patternTick, attackKind: at.attackKind });
      // 대기 중 Space 여러 번
      const t900Before = vt.timerLog.length;
      for (let i = 0; i < 60; i += 1) {
        scene.player.invuln = 90;
        if (i === 5 || i === 20 || i === 40) vt.pressSpace();
        vt.pump(1); rows.push(vt.row()); await vt.yield();
      }
      return { pressAt: at.counterTimer, bossHitsAfterPress: afterPress.bossHits, floatsAfterPress: afterPress.floats, msgAfterPress: vt.msg(), rows, presses, timerLog: vt.timerLog, fireLog: vt.fireLog, t900Before, snapEnd: vt.snap(), vtErrors: vt.errors.slice(0, 3) };
    });
    out.normalCounter.analysis = analyze(out.normalCounter.rows, out.normalCounter.presses, out.normalCounter.timerLog, out.normalCounter.fireLog);
    out.normalCounter.pageErrors = errors.slice(0, 3); out.normalCounter.dbRequests = dbRequests.slice(0, 5);
    console.log('MODES normalCounter', JSON.stringify({ pressAt: out.normalCounter.pressAt, bossHitsAfterPress: out.normalCounter.bossHitsAfterPress, floats: out.normalCounter.floatsAfterPress, msg: out.normalCounter.msgAfterPress, timerLog: out.normalCounter.timerLog, fireLog: out.normalCounter.fireLog, trans: out.normalCounter.analysis.transitions.map((t) => ({ press: t.press, timer: t.timer, spill: t.spillSpawnsDuringWait.length, first: t.newStageFirstRow, bStart: t.bulletsAtStageStart })) }).slice(0, 900));
    await context.close();
  }

  // (b) 미스(타임아웃) → 같은 단계 즉시 재공격(900ms 예약 없음) + 이후 정상 전환
  {
    const { context, page, errors, dbRequests } = await openBattle({ difficultyLabel: '보통', seed: 0x4444, hz: 60 });
    out.missResume = await page.evaluate(async () => {
      const vt = window.__vt; const scene = vt.getScene();
      // 첫 반격 창까지 (입력 없음)
      for (let i = 0; i < 1200; i += 1) {
        const s = vt.snap();
        scene.player.invuln = 90;
        if (s.overlay === 'playerTurn' && s.turn === 'player') break;
        vt.pump(1); await vt.yield();
      }
      const opened = vt.row();
      const timersBefore = vt.timerLog.length;
      // 타임아웃까지
      let missRow = null;
      for (let i = 0; i < 400; i += 1) {
        scene.player.invuln = 90;
        vt.pump(1); await vt.yield();
        const r = vt.row();
        if (r.o === 'bossTurn' && r.tu === 'boss' && vt.snap().counterTimer <= 0 && vt.snap().attackTimer >= 430 && r.bh === 0) { missRow = r; break; }
      }
      const afterMiss = vt.snap();
      const timersAfterMiss = vt.timerLog.length;
      // 이후 반격(완벽) → 전환 관찰
      const rows = []; const presses = [];
      for (let i = 0; i < 1200; i += 1) {
        const s = vt.snap();
        scene.player.invuln = 90;
        if (s.overlay === 'playerTurn' && s.turn === 'player' && !s.counterConsumed && s.counterTimer <= 90) {
          const b = vt.row(); vt.pressSpace(); rows.push(b);
          presses.push({ pump: b.p, tick: b.t, counterTimer: b.ct, bossHits: b.bh, patternTick: b.pt, attackKind: b.ak });
        }
        vt.pump(1); rows.push(vt.row()); await vt.yield();
        if (presses.length > 0) { const ff = vt.fireLog.find((f) => f.pump > presses[0].pump); if (ff && vt.pumpIndex > ff.pump + 8) break; }
      }
      return { opened, missRow, afterMiss: { overlay: afterMiss.overlay, turn: afterMiss.turn, counterTimer: afterMiss.counterTimer, attackKind: afterMiss.attackKind, attackTimer: afterMiss.attackTimer, attackDuration: afterMiss.attackDuration, patternTick: afterMiss.patternTick, bossHits: afterMiss.bossHits, floats: afterMiss.floats }, msgAfterMiss: vt.msg(), timersBefore, timersAfterMiss, rows, presses, timerLog: vt.timerLog, fireLog: vt.fireLog, vtErrors: vt.errors.slice(0, 3) };
    });
    out.missResume.analysis = analyze(out.missResume.rows, out.missResume.presses, out.missResume.timerLog, out.missResume.fireLog);
    out.missResume.pageErrors = errors.slice(0, 3); out.missResume.dbRequests = dbRequests.slice(0, 5);
    console.log('MODES missResume', JSON.stringify({ opened: out.missResume.opened, missRow: out.missResume.missRow, afterMiss: out.missResume.afterMiss, msg: out.missResume.msgAfterMiss, timersBefore: out.missResume.timersBefore, timersAfterMiss: out.missResume.timersAfterMiss, trans: out.missResume.analysis.transitions.map((t) => ({ press: t.press, timer: t.timer, spill: t.spillSpawnsDuringWait.length, first: t.newStageFirstRow })) }).slice(0, 1200));
    await context.close();
  }

  // (c) 무한모드 반격 성공 홀드(54f) — nextAttackRef 미사용 확인, 4단계 시작만 지연
  {
    const { context, page, errors, dbRequests } = await openBattle({ difficultyLabel: '무한', seed: 0x5555, hz: 60 });
    out.endlessHold = await page.evaluate(async () => {
      const vt = window.__vt; const scene = vt.getScene();
      // 사이클 1: 1→2→3단계 즉시 전이 후 3단계 끝 반격 창
      let opened = null;
      for (let i = 0; i < 3000; i += 1) {
        const s = vt.snap();
        scene.player.invuln = 90;
        if (s.overlay === 'playerTurn' && s.turn === 'player' && !s.counterConsumed && s.counterTimer <= 90) { opened = vt.row(); break; }
        vt.pump(1); await vt.yield();
      }
      vt.pressSpace();
      const afterPress = vt.snap();
      const rows = [];
      for (let i = 0; i < 75; i += 1) { scene.player.invuln = 90; vt.pump(1); rows.push(vt.row()); await vt.yield(); }
      return { opened, pressTimer: opened?.ct ?? null, afterPress: { overlay: afterPress.overlay, turn: afterPress.turn, stageNo: afterPress.stageNo, counterHold: afterPress.counterHold, counterTimer: afterPress.counterTimer, bossHits: afterPress.bossHits, patternTick: afterPress.patternTick }, rows, timerLog: vt.timerLog, fireLog: vt.fireLog, vtErrors: vt.errors.slice(0, 3) };
    });
    out.endlessHold.firstStage4Attack = (() => { const r = out.endlessHold.rows.find((x) => x.o === 'bossTurn' && x.pt === 1 && x.ak === 'mixed'); return r ? { pump: r.p, tick: r.t, attackKind: r.ak, attackTimer: r.at, attackDuration: r.ad, patternTick: r.pt, pumpsAfterPress: r.p - (out.endlessHold.opened?.p ?? 0) } : null; })();
    out.endlessHold.holdRows = out.endlessHold.rows.filter((x) => x.ch > 0).length;
    out.endlessHold.pageErrors = errors.slice(0, 3); out.endlessHold.dbRequests = dbRequests.slice(0, 5);
    console.log('MODES endlessHold', JSON.stringify({ opened: out.endlessHold.opened, afterPress: out.endlessHold.afterPress, firstStage4Attack: out.endlessHold.firstStage4Attack, holdRows: out.endlessHold.holdRows, timerLog: out.endlessHold.timerLog, fires: out.endlessHold.fireLog, vtErrors: out.endlessHold.vtErrors }).slice(0, 900));
    await context.close();
  }
  // (d) 무한모드 반격 미스 홀드(42f) — 타임아웃 → 4단계
  {
    const { context, page, errors, dbRequests } = await openBattle({ difficultyLabel: '무한', seed: 0x6666, hz: 60 });
    out.endlessMissHold = await page.evaluate(async () => {
      const vt = window.__vt; const scene = vt.getScene();
      // 반격 창 진입(입력 없음) → 타임아웃
      let opened = null;
      for (let i = 0; i < 3000; i += 1) {
        const s = vt.snap();
        scene.player.invuln = 90;
        if (s.overlay === 'playerTurn' && s.turn === 'player' && !s.counterConsumed) { opened = vt.row(); break; }
        vt.pump(1); await vt.yield();
      }
      let missSnap = null;
      for (let i = 0; i < 300; i += 1) {
        scene.player.invuln = 90;
        vt.pump(1); await vt.yield();
        const s = vt.snap();
        if (s.turn === 'boss' && s.counterHold > 0) { missSnap = vt.row(); break; }
      }
      const rows = [];
      for (let i = 0; i < 75; i += 1) { scene.player.invuln = 90; vt.pump(1); rows.push(vt.row()); await vt.yield(); }
      return { opened, missSnap, rows, timerLog: vt.timerLog, fireLog: vt.fireLog, vtErrors: vt.errors.slice(0, 3) };
    });
    out.endlessMissHold.firstStage4Attack = (() => { const r = out.endlessMissHold.rows.find((x) => x.o === 'bossTurn' && x.pt === 1 && x.ak === 'mixed'); return r ? { pump: r.p, tick: r.t, attackKind: r.ak, attackTimer: r.at, attackDuration: r.ad, patternTick: r.pt } : null; })();
    out.endlessMissHold.holdRows = out.endlessMissHold.rows.filter((x) => x.ch > 0).length;
    out.endlessMissHold.pageErrors = errors.slice(0, 3); out.endlessMissHold.dbRequests = dbRequests.slice(0, 5);
    console.log('MODES endlessMissHold', JSON.stringify({ opened: out.endlessMissHold.opened, missSnap: out.endlessMissHold.missSnap, firstStage4Attack: out.endlessMissHold.firstStage4Attack, holdRows: out.endlessMissHold.holdRows, timerLog: out.endlessMissHold.timerLog, fires: out.endlessMissHold.fireLog, vtErrors: out.endlessMissHold.vtErrors }).slice(0, 900));
    await context.close();
  }
  await writeFile(join(OUT, 'modes.json'), JSON.stringify(out, null, 2));
}

// ── PAUSE: 900ms 대기 중 탭 숨김 → 일시정지 → 재개(남은 시간 복원) ──────────────────────
if (want('pause')) {
  const { context, page, errors, dbRequests } = await openBattle({ difficultyLabel: '보통', seed: 0x8888, hz: 60 });
  const out = await page.evaluate(async () => {
    const vt = window.__vt; const scene = vt.getScene();
    const rows = []; const presses = [];
    for (let i = 0; i < 1200; i += 1) {
      const s = vt.snap();
      scene.player.invuln = 90;
      if (s.overlay === 'playerTurn' && s.turn === 'player' && !s.counterConsumed && s.counterTimer <= 90) break;
      vt.pump(1); await vt.yield();
    }
    const pre = vt.row(); vt.pressSpace(); rows.push(pre);
    presses.push({ pump: pre.p, tick: pre.t, counterTimer: pre.ct, bossHits: pre.bh, patternTick: pre.pt, attackKind: pre.ak });
    // 대기 10프레임
    for (let i = 0; i < 10; i += 1) { scene.player.invuln = 90; vt.pump(1); rows.push(vt.row()); await vt.yield(); }
    const beforeHide = vt.snap();
    // 탭 숨김 → 자동 일시정지
    vt.setVisibility('hidden');
    await vt.settle(3);
    const afterHide = vt.snap();
    const timersAtHide = vt.timerLog.slice();
    const clearedAtHide = vt.timers.filter((t) => t.cleared).length;
    // 일시정지 중 5프레임 (진행 없어야 함)
    const pausedRows = [];
    for (let i = 0; i < 5; i += 1) { vt.pump(1); pausedRows.push(vt.row()); await vt.yield(); }
    const stillPaused = vt.snap();
    // 재개: visibility visible + '계속하기' 버튼 클릭
    vt.setVisibility('visible');
    await vt.settle(2);
    const btn = [...document.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes('계속하기'));
    btn.click();
    await vt.settle(3);
    const afterResume = vt.snap();
    // 재개 후 새 단계 시작까지 관찰
    const resumePump = vt.pumpIndex;
    for (let i = 0; i < 120; i += 1) {
      scene.player.invuln = 90;
      vt.pump(1); rows.push(vt.row()); await vt.yield();
      const fire = vt.fireLog.find((f) => f.pump > resumePump);
      if (fire && vt.pumpIndex > fire.pump + 6) break;
    }
    return {
      beforeHide: { overlay: beforeHide.overlay, patternTick: beforeHide.patternTick, attackTimer: beforeHide.attackTimer, bullets: beforeHide.bullets, tick: beforeHide.tick },
      afterHide: { overlay: afterHide.overlay, patternTick: afterHide.patternTick, attackTimer: afterHide.attackTimer, tick: afterHide.tick, msg: vt.msg() },
      timersAtHide, clearedAtHide,
      pausedRows: pausedRows.map((r) => ({ p: r.p, o: r.o, pt: r.pt, at: r.at, t: r.t })),
      stillPaused: { overlay: stillPaused.overlay, tick: stillPaused.tick, patternTick: stillPaused.patternTick, attackTimer: stillPaused.attackTimer },
      afterResume: { overlay: afterResume.overlay, tick: afterResume.tick, patternTick: afterResume.patternTick, attackTimer: afterResume.attackTimer, msg: vt.msg() },
      resumePump, rows, presses, timerLog: vt.timerLog, fireLog: vt.fireLog, vtErrors: vt.errors.slice(0, 3),
    };
  });
  out.analysis = analyze(out.rows, out.presses, out.timerLog, out.fireLog);
  out.pageErrors = errors.slice(0, 3); out.dbRequests = dbRequests.slice(0, 5);
  await writeFile(join(OUT, 'pause.json'), JSON.stringify(out, null, 2));
  console.log('PAUSE', JSON.stringify({ beforeHide: out.beforeHide, afterHide: out.afterHide, timersAtHide: out.timersAtHide, clearedAtHide: out.clearedAtHide, stillPaused: out.stillPaused, afterResume: out.afterResume, timerLog: out.timerLog, fireLog: out.fireLog, trans: out.analysis.transitions.map((t) => ({ press: t.press, timer: t.timer, waitPumpCount: t.waitPumpCount, spill: t.spillSpawnsDuringWait.length, spillDetail: t.spillSpawnsDuringWait.slice(0, 2), first: t.newStageFirstRow, bulletsAtStageStart: t.bulletsAtStageStart })) }).slice(0, 1600));
  await context.close();
}

// ── LIFECYCLE: 대기 중 타이틀 복귀/재입장, 승리·폭주 진입, 승리 후 다시 도전 ──────────────
if (want('lifecycle')) {
  const out = {};

  // (a) 60Hz 불가능 전체: 4단계(3전환) → 폭주 → 마지막 반격 → 승리 → 다시 도전 → 재입장
  {
    const { context, page, errors, dbRequests } = await openBattle({ difficultyLabel: '불가능', seed: 0x9999, hz: 60 });
    out.impossibleFull = await page.evaluate(async () => {
      const vt = window.__vt; const scene = vt.getScene();
      const rows = []; const presses = [];
      const log = { counters: [], rampageEntry: null, rampageEnd: null, victory: null, stageStarts: [] };
      let lastStage = 1; let lastKind = vt.snap().attackKind; let lastOverlay = vt.snap().overlay;
      for (let i = 0; i < 30000; i += 1) {
        const s = vt.snap();
        if (!s) break;
        scene.player.invuln = 90;
        if (s.overlay === 'victory' || s.overlay === 'defeat') { log[s.overlay] = { tick: s.tick, pump: vt.pumpIndex, text: vt.text().slice(0, 300), msg: vt.msg() }; vt.pump(1); rows.push(vt.row()); break; }
        if (s.stageNo !== lastStage) { log.stageStarts.push({ pump: vt.pumpIndex, tick: s.tick, stageNo: s.stageNo, attackKind: s.attackKind, attackTimer: s.attackTimer, patternTick: s.patternTick }); lastStage = s.stageNo; }
        if (s.rampageActive && !log.rampageEntry) { log.rampageEntry = { pump: vt.pumpIndex, tick: s.tick, bullets: s.bullets, blades: s.blades, hp: s.hp }; }
        if (!s.rampageActive && log.rampageEntry && !log.rampageEnd && s.overlay === 'playerTurn') { log.rampageEnd = { pump: vt.pumpIndex, tick: s.tick, patternTick: s.patternTick, bullets: s.bullets }; }
        if (s.overlay === 'playerTurn' && s.turn === 'player' && !s.counterConsumed && s.counterTimer <= 90) {
          const b = vt.row(); vt.pressSpace(); rows.push(b);
          presses.push({ pump: b.p, tick: b.t, counterTimer: b.ct, bossHits: b.bh, patternTick: b.pt, attackKind: b.ak });
          log.counters.push({ pump: b.p, tick: b.t, stage: b.st, attackKind: b.ak, patternTick: b.pt });
        }
        vt.pump(1); rows.push(vt.row()); await vt.yield();
        lastKind = s.attackKind; lastOverlay = s.overlay;
      }
      void lastKind; void lastOverlay;
      return { ...log, rowsCount: rows.length, rows, presses, timerLog: vt.timerLog, fireLog: vt.fireLog, vtErrors: vt.errors.slice(0, 3), t900: vt.t900 };
    });
    out.impossibleFull.analysis = analyze(out.impossibleFull.rows, out.impossibleFull.presses, out.impossibleFull.timerLog, out.impossibleFull.fireLog);
    // 승리 후 '다시 도전' → '전투 시작' → 첫 반격까지 정상 동작(이전 타이머 잔존 없음)
    await page.locator('button', { hasText: '다시 도전' }).first().click();
    await page.waitForTimeout(60);
    await page.evaluate(async () => { window.__vt.pump(2); await window.__vt.settle(2); });
    out.afterRetry = await page.evaluate(() => { const s = window.__vt.snap(); return { overlay: s.overlay, tick: s.tick, bossHits: s.bossHits, hp: s.hp, stageNo: s.stageNo, attackKind: s.attackKind, timers: window.__vt.timerLog.length }; });
    await page.locator('button', { hasText: '전투 시작' }).first().click();
    await page.waitForTimeout(60);
    out.reentryPlay = await page.evaluate(async () => {
      const vt = window.__vt; const scene = vt.getScene();
      let pressed = false; let pressRow = null; let stageBreak = null; let pressPump = null;
      const rows = []; const presses = [];
      for (let i = 0; i < 1500; i += 1) {
        const s = vt.snap();
        scene.player.invuln = 90;
        if (s.overlay === 'playerTurn' && s.turn === 'player' && !s.counterConsumed && s.counterTimer <= 90) {
          pressRow = vt.row(); pressPump = vt.pumpIndex; vt.pressSpace(); pressed = true; rows.push(pressRow);
          presses.push({ pump: pressRow.p, tick: pressRow.t, counterTimer: pressRow.ct, bossHits: pressRow.bh, patternTick: pressRow.pt, attackKind: pressRow.ak });
        }
        vt.pump(1); rows.push(vt.row()); await vt.yield();
        const fire = pressed ? vt.fireLog.find((f) => f.pump > pressPump) : null;
        if (fire && vt.pumpIndex > fire.pump + 8) { stageBreak = vt.row(); break; }
      }
      return { pressed, pressRow, stageBreak, rows, presses, timerLog: vt.timerLog, fireLog: vt.fireLog, snap: vt.snap() && { tick: vt.snap().tick, bossHits: vt.snap().bossHits, patternTick: vt.snap().patternTick, attackKind: vt.snap().attackKind }, vtErrors: vt.errors.slice(0, 3) };
    });
    out.reentryPlay.analysis = analyze(out.reentryPlay.rows, out.reentryPlay.presses, out.reentryPlay.timerLog, out.reentryPlay.fireLog);
    out.impossibleFull.pageErrors = errors.slice(0, 3); out.impossibleFull.dbRequests = dbRequests.slice(0, 5);
    out.reentryErrors = errors.slice(0, 3);
    console.log('LIFECYCLE impossible', JSON.stringify({
      counters: out.impossibleFull.counters, rampageEntry: out.impossibleFull.rampageEntry, rampageEnd: out.impossibleFull.rampageEnd,
      victory: out.impossibleFull.victory && { tick: out.impossibleFull.victory.tick, pump: out.impossibleFull.victory.pump, text: out.impossibleFull.victory.text.slice(0, 80) },
      stageStarts: out.impossibleFull.stageStarts,
      spills: out.impossibleFull.analysis.transitions.map((t) => ({ press: t.press.stage, pressPump: t.press.pump, timer: t.timer, spill: t.spillSpawnsDuringWait.length, bulletsAtStageStart: t.bulletsAtStageStart, first: t.newStageFirstRow })),
      afterRetry: out.afterRetry, reentryPlay: out.reentryPlay,
    }).slice(0, 1800));
    await context.close();
  }

  // (b) 900ms 대기 중 '타이틀로' → 타이틀 → 같은 배틀 재입장
  {
    const { context, page, errors, dbRequests } = await openBattle({ difficultyLabel: '쉬움', seed: 0xaaaa, hz: 60 });
    out.titleDuringWait = await page.evaluate(async () => {
      const vt = window.__vt; const scene = vt.getScene();
      for (let i = 0; i < 1200; i += 1) {
        const s = vt.snap();
        scene.player.invuln = 90;
        if (s.overlay === 'playerTurn' && s.turn === 'player' && !s.counterConsumed && s.counterTimer <= 90) break;
        vt.pump(1); await vt.yield();
      }
      const pre = vt.row(); vt.pressSpace();
      const press = { pump: pre.p, tick: pre.t, bossHits: pre.bh, patternTick: pre.pt, attackKind: pre.ak };
      for (let i = 0; i < 12; i += 1) { scene.player.invuln = 90; vt.pump(1); await vt.yield(); }
      const beforeExit = vt.snap();
      const timerState = vt.timers.map((t) => ({ id: t.id, cleared: t.cleared, fired: t.fired, delay: Math.round(t.delay) }));
      return { press, beforeExit: { overlay: beforeExit.overlay, bossHits: beforeExit.bossHits, patternTick: beforeExit.patternTick, bullets: beforeExit.bullets }, timerState };
    });
    // 대기 중 '타이틀로'(HUD 상단 버튼; 일반 모드는 즉시 나감)
    await page.locator('button', { hasText: '타이틀로' }).first().click();
    await page.waitForTimeout(150);
    out.titleAfterExit = await page.evaluate(() => ({ hasTitle: /Clock Tower/i.test(document.body.innerText), hasBattleHud: /CYCLE|회피 중/.test(document.body.innerText), timers: window.__vt.timers.map((t) => ({ id: t.id, delay: Math.round(t.delay), cleared: t.cleared, fired: t.fired })), text: document.body.innerText.slice(0, 160) }));
    // 재입장: 같은 난이도(쉬움) 다시 도전
    await page.getByRole('button', { name: /보스전 도전/ }).click();
    await page.getByRole('button', { name: /전투 시작/ }).waitFor({ timeout: 8000 });
    await page.getByRole('button', { name: /전투 시작/ }).click();
    await page.waitForTimeout(60);
    out.reenter = await page.evaluate(async () => {
      const vt = window.__vt; vt.getScene(); vt.pump(2); await vt.settle(2);
      const scene = vt.getScene();
      const log = { rows: [], presses: [] };
      for (let i = 0; i < 1400; i += 1) {
        const s = vt.snap();
        scene.player.invuln = 90;
        if (s.overlay === 'playerTurn' && s.turn === 'player' && !s.counterConsumed && s.counterTimer <= 90) { const b = vt.row(); vt.pressSpace(); log.rows.push(b); log.presses.push({ pump: b.p, tick: b.t, counterTimer: b.ct, bossHits: b.bh, patternTick: b.pt, attackKind: b.ak }); }
        vt.pump(1); log.rows.push(vt.row()); await vt.yield();
        if (log.presses.length >= 1 && vt.fireLog.some((f) => f.pump > log.presses[0].pump) && vt.pumpIndex > vt.fireLog[vt.fireLog.length - 1].pump + 8) break;
      }
      return { ...log, timerLog: vt.timerLog, fireLog: vt.fireLog, vtErrors: vt.errors.slice(0, 3) };
    });
    out.reenter.analysis = analyze(out.reenter.rows, out.reenter.presses, out.reenter.timerLog, out.reenter.fireLog);
    out.titleErrors = errors.slice(0, 3); out.titleDb = dbRequests.slice(0, 5);
    console.log('LIFECYCLE titleDuringWait', JSON.stringify({ during: out.titleDuringWait, title: out.titleAfterExit, reenter: { presses: out.reenter.presses, timerLog: out.reenter.timerLog, fireLog: out.reenter.fireLog, trans: out.reenter.analysis.transitions.map((t) => ({ press: t.press, timer: t.timer, spill: t.spillSpawnsDuringWait.length, first: t.newStageFirstRow, bulletsAtStageStart: t.bulletsAtStageStart })) } }).slice(0, 1400));
    await context.close();
  }

  await writeFile(join(OUT, 'lifecycle.json'), JSON.stringify(out, null, 2));
  void existsSync;
}

await browser.close();
server.close();
console.log('done');
