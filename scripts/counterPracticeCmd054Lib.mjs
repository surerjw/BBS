/**
 * CMD-20261225-054 — 3보스 반격 타이밍 전용 연습 브라우저 QA 공용 도우미.
 *
 * - `dist/`(vite build 산출물)를 /BBS/로 정적 제공.
 * - 운영 DB 금지: **\/rest\/v1\/** 요청을 abort + 개수 기록.
 * - React fiber에서 전투 `stateRef.current`를 읽어 내부 상태(cp 포함)를 계측한다(제품 코드 무수정).
 * - 가상 rAF 모드(`virtual: true`)는 window.requestAnimationFrame을 큐로 바꿔 `window.__vtStep(n)`으로
 *   결정론적으로 프레임을 진행한다(실제 rAF 검증과 분리).
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

export const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon',
};

export async function startServer(port) {
  const DIST = join(process.cwd(), 'dist');
  const server = createServer((req, res) => {
    try {
      const url = new URL(req.url, `http://127.0.0.1:${port}`);
      let p = url.pathname;
      if (p === '/') { res.writeHead(302, { location: '/BBS/' }); res.end(); return; }
      if (!p.startsWith('/BBS/')) { res.writeHead(404); res.end('nf'); return; }
      p = p.slice('/BBS/'.length);
      if (p === '' || p === '/') p = 'index.html';
      const file = normalize(join(DIST, p));
      if (!file.startsWith(DIST)) { res.writeHead(403); res.end(); return; }
      const st = statSync(file);
      if (st.isDirectory()) { res.writeHead(404); res.end('nf'); return; }
      res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(readFileSync(file));
    } catch {
      res.writeHead(404); res.end('nf');
    }
  });
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  return server;
}

export const BOSS_NAMES = { chrono: '크로노', gearknight: '기어 나이트', void: '보이드', mirror: '미러' };
export const BOSS_PATTERNS = {
  chrono: '시곗바늘',
  gearknight: '기어 던지기',
  void: '특이점 붕괴',
  mirror: '되감긴 시계',
};
export const COUNTER_WINDOW_MESSAGES = {
  chrono: '반격 타이밍 연습 — 금빛 구간에서 공격하세요.',
  gearknight: '반격 타이밍 연습 — 청록 구간에서 공격하세요.',
  void: '반격 타이밍 연습 — 보랏빛 구간에서 공격하세요.',
};

export const SEED_BEST = {
  schemaVersion: 1, updatedAt: '2026-12-28T00:00:00.000Z',
  records: [{
    key: 'chrono:endless:impossible:survival', bossId: 'chrono', mode: 'endless', difficulty: 'impossible', metric: 'survival',
    survivalMs: 123456, survivalSeconds: 123, cycle: 3, stage: 2, reachVersion: 2, hpLeft: 0, outcome: 'defeat',
    achievedAt: '2026-12-28T00:00:00.000Z', updatedAt: '2026-12-28T00:00:00.000Z', schemaVersion: 1, synced: true,
    syncId: 'seed-best-1', syncedAt: '2026-12-28T00:00:00.000Z',
  }],
  readOnly: false, storage: 'local', pendingSave: false, pendingReason: null, notice: null,
};
export const SEED_ACHIEVEMENTS = {
  schemaVersion: 1, updatedAt: '2026-12-28T00:00:00.000Z',
  unlocks: [{
    id: 'chrono.cycle12.cleared', bossId: 'chrono', difficulty: 'impossible',
    unlockedAt: '2026-12-28T00:00:00.000Z', firstUnlockedAt: '2026-12-28T00:00:00.000Z',
    metric: { key: 'cycle12SurvivalMs', value: 12, threshold: 12 },
    run: { survivalMs: 600000, cycle: 12, stage: 4, outcome: 'victory' }, schemaVersion: 1,
  }],
  storage: 'local', notice: null, pendingSave: false, pendingReason: null,
};

/** QA 전용 페이지 계측 init script — 저장 시드·오디오 생성 카운터·fiber 상태 읽기 + (선택) 가상 rAF. */
export function initScript({ virtual = false, fxOff = false } = {}) {
  if (!localStorage.getItem('__qa_seeded__')) {
    localStorage.setItem('clocktower.records.best.v1', JSON.stringify(window.__SEED_BEST));
    localStorage.setItem('clocktower.achievements.v1', JSON.stringify(window.__SEED_ACH__));
    if (window.__QA_FX_OFF__) localStorage.setItem('clocktower.settings.v1', JSON.stringify({ joystickMode: 'auto', screenEffects: false }));
    localStorage.setItem('__qa_seeded__', '1');
  }
  const qa = (window.__qa = { audioCtx: 0, longAudioStarts: 0, allAudioStarts: 0, storageWrites: 0, storageKeys: {} });
  const origSetItem = Storage.prototype.setItem;
  Storage.prototype.setItem = function (...args) {
    qa.storageWrites += 1;
    qa.storageKeys[String(args[0])] = (qa.storageKeys[String(args[0])] || 0) + 1;
    return origSetItem.apply(this, args);
  };
  const OrigCtx = window.AudioContext || window.webkitAudioContext;
  if (OrigCtx) {
    const Wrapped = function (...args) {
      qa.audioCtx += 1;
      return new OrigCtx(...args);
    };
    Wrapped.prototype = OrigCtx.prototype;
    window.AudioContext = Wrapped;
    if (window.webkitAudioContext) window.webkitAudioContext = Wrapped;
  }
  if (window.AudioBufferSourceNode) {
    const origStart = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      qa.allAudioStarts += 1;
      try { if (this.buffer && this.buffer.duration > 5) qa.longAudioStarts += 1; } catch { /* noop */ }
      return origStart.apply(this, args);
    };
  }

  if (virtual) {
    const vt = { q: new Map(), nextId: 1, now: 1000, frames: 0 };
    window.__vt = vt;
    window.requestAnimationFrame = (cb) => { const id = vt.nextId++; vt.q.set(id, cb); return id; };
    window.cancelAnimationFrame = (id) => { vt.q.delete(id); };
    window.__vtStep = (n = 1, dt = 1000 / 60) => {
      for (let i = 0; i < n; i += 1) {
        const cbs = [...vt.q.values()];
        vt.q.clear();
        vt.now += dt;
        for (const cb of cbs) cb(vt.now);
        vt.frames += 1;
      }
      return vt.frames;
    };
    window.__vtQueued = () => window.__vt.q.size;
  }

  function walkRefs() {
    const canvas = [...document.querySelectorAll('canvas')].find((c) => c.width === 480 && c.height === 480);
    if (!canvas) return [];
    const fk = Object.keys(canvas).find((k) => k.startsWith('__reactFiber$'));
    if (!fk) return [];
    let root = canvas[fk];
    while (root.return) root = root.return;
    const refs = [];
    const stack = [root];
    let guard = 0;
    while (stack.length && guard < 8000) {
      guard += 1;
      const f = stack.pop();
      if (!f) continue;
      let hook = f.memoizedState;
      let hidx = 0;
      while (hook && hidx < 320) {
        const ms = hook.memoizedState;
        if (ms && typeof ms === 'object' && ms.current && typeof ms.current === 'object') refs.push(ms.current);
        hook = hook.next; hidx += 1;
      }
      if (f.child) stack.push(f.child);
      if (f.sibling) stack.push(f.sibling);
    }
    return refs;
  }
  const cpView = (c) => {
    const cp = c.cp;
    return cp ? {
      cpPhase: cp.phase, cpTimer: cp.timer, cpHold: cp.hold, cpResult: cp.result, cpWindow: cp.windowIndex, cpPaused: cp.paused,
    } : null;
  };
  window.__qaReadRaw = () => {
    const refs = walkRefs();
    const chrono = refs.find((c) => Array.isArray(c.bullets) && c.boss && c.player && typeof c.tick === 'number' && Array.isArray(c.particles) && 'rampageActive' in c && !c.engine && !c.gk && 'cp' in c);
    if (chrono) {
      return {
        boss: 'chrono', overlay: chrono.overlay, turn: chrono.turn, tick: chrono.tick, hp: chrono.player.hp, playerHp: chrono.player.hp,
        playerHpState: chrono.playerHp, bossHits: chrono.bossHits, invuln: chrono.player.invuln, px: chrono.player.x, py: chrono.player.y,
        bullets: chrono.bullets.length, blades: chrono.boss.blades.length, attackTimer: chrono.boss.attackTimer, patternTick: chrono.boss.patternTick,
        attackKind: chrono.boss.attackKind, keys: chrono.keys.size, jx: chrono.joystick.x, jy: chrono.joystick.y,
        particles: chrono.particles.length, timeReverseTimer: chrono.timeReverseTimer, counterTimer: chrono.counterTimer,
        counterConsumed: chrono.counterConsumed, counterHold: chrono.counterHold, freeze: chrono.fx.freeze,
        fxShake: chrono.fx.shake, fxFlash: chrono.fx.flash, fxWaves: chrono.fx.waves.length,
        floats: chrono.floats.map((f) => f.text), bossHp: chrono.boss.hp, cycle: chrono.cycle, stageNo: chrono.stageNo,
        ...cpView(chrono),
      };
    }
    const gear = refs.find((c) => c.gk && c.player && Array.isArray(c.particles) && 'enhancedSlash' in c);
    if (gear) {
      return {
        boss: 'gearknight', overlay: gear.overlay, turn: gear.turn, tick: gear.tick, hp: gear.playerHp, playerHp: gear.player.hp,
        playerHpState: gear.playerHp, bossHits: gear.bossHits, invuln: gear.player.invuln, px: gear.player.x, py: gear.player.y,
        thrown: gear.gk.thrown.length, rotors: gear.gk.rotors.length, slashes: gear.gk.slashes.length,
        chains: gear.gk.chainGears.filter((g) => g.active).length, attackTimer: gear.boss.attackTimer ?? null,
        patternTick: gear.boss.patternTick, segmentTick: gear.segmentTick, seq: [...gear.attackSequence].join(','),
        keys: gear.keys.size, jx: gear.joystick.x, jy: gear.joystick.y, particles: gear.particles.length,
        enhancedThrow: gear.enhancedThrow, enhancedSlash: gear.enhancedSlash, counterTimer: gear.counterTimer,
        freeze: gear.fx.freeze, fxShake: gear.fx.shake, fxFlash: gear.fx.flash, fxWaves: gear.fx.waves.length, floats: gear.floats.map((f) => f.text), bossHp: gear.boss.hp, cycle: gear.cycle, stageNo: gear.stageNo,
        ...cpView(gear),
      };
    }
    const vo = refs.find((c) => c.engine && c.player && Array.isArray(c.patterns) && 'cp' in c);
    if (vo) {
      const z = vo.engine.compress;
      return {
        boss: 'void', overlay: vo.overlay, turn: vo.turn, tick: vo.tick, hp: vo.playerHp, playerHp: vo.player.hp,
        playerHpState: vo.playerHp, bossHits: vo.bossHits, invuln: vo.player.invuln, px: vo.player.x, py: vo.player.y,
        bullets: vo.engine.bullets.length, attackTimer: vo.attackTimer, patterns: [...vo.patterns].join(','),
        compressPhase: z.phase, compressT: z.t, compressDepth: z.depth, halfW: z.halfW, halfH: z.halfH,
        collapsePhase: vo.engine.collapse.phase, orbitCore: Boolean(vo.engine.orbit.core), flipPhase: vo.engine.flip.phase,
        engineTick: vo.engine.tick, keys: vo.keys.size, jx: vo.joystick.x, jy: vo.joystick.y, particles: vo.particles.length,
        mods: { ...vo.mods }, counterTimer: vo.counterTimer, freeze: vo.fx.freeze, fxShake: vo.fx.shake, fxFlash: vo.fx.flash, fxWaves: vo.fx.waves.length, floats: vo.floats.map((f) => f.text),
        cycle: vo.cycle, stageNo: vo.stageNo,
        ...cpView(vo),
      };
    }
    const mirrorState = refs.find((c) => c.program && typeof c.clock === 'number' && Array.isArray(c.particles) && !c.boss && !c.engine && !c.gk);
    const mirrorFlow = refs.find((c) => c.mode && typeof c.overlay === 'string' && typeof c.hp === 'number' && typeof c.hits === 'number' && typeof c.cycle === 'number' && 'rampage' in c);
    if (mirrorState && mirrorFlow) {
      return {
        boss: 'mirror', overlay: mirrorFlow.overlay, tick: mirrorState.tick, clock: mirrorState.clock, window: mirrorState.program.window,
        hp: mirrorFlow.hp, playerHp: mirrorState.player.hp, invuln: mirrorState.player.invuln,
        px: mirrorState.player.x, py: mirrorState.player.y, keys: mirrorState.keys.size,
        jx: mirrorState.joystick.x, jy: mirrorState.joystick.y, particles: mirrorState.particles.length,
        hits: mirrorFlow.hits, stage: mirrorFlow.stage, cycle: mirrorFlow.cycle, counterTimer: mirrorState.counterTimer,
      };
    }
    return null;
  };
  window.__qaRead = () => window.__qaReadRaw();
  window.__qaCanvasCount = () => document.querySelectorAll('canvas').length;
  // QA 전용: 현재 반격 전용 연습 상태 요약만
  window.__qaCp = () => {
    const r = window.__qaReadRaw();
    return r && r.cpWindow !== undefined ? { boss: r.boss, overlay: r.overlay, turn: r.turn, tick: r.tick, counterTimer: r.counterTimer, cpPhase: r.cpPhase, cpTimer: r.cpTimer, cpHold: r.cpHold, cpResult: r.cpResult, cpWindow: r.cpWindow, cpPaused: r.cpPaused, freeze: r.freeze } : null;
  };
}

export async function launchQa({ port, outDir, viewport = { width: 320, height: 568 }, virtual = false, fxOff = false, deviceScaleFactor = 1, mobile = false, hasTouch = false, userAgent = null }) {
  mkdirSync(outDir, { recursive: true });
  const server = await startServer(port);
  const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ viewport, deviceScaleFactor, isMobile: mobile, hasTouch, ...(userAgent ? { userAgent } : {}) });
  await context.addInitScript(({ best, ach, fxOffFlag }) => {
    window.__SEED_BEST = best;
    window.__SEED_ACH__ = ach;
    window.__QA_FX_OFF__ = fxOffFlag;
  }, { best: SEED_BEST, ach: SEED_ACHIEVEMENTS, fxOffFlag: fxOff });
  await context.addInitScript(initScript, { virtual, fxOff });
  const page = await context.newPage();
  const errors = [];
  const consoleErrors = [];
  const failedRequests = [];
  let dbRequests = 0;
  page.on('pageerror', (err) => errors.push(String(err).slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 300)); });
  page.on('requestfailed', (req) => failedRequests.push(`${req.method()} ${req.url()} · ${req.failure()?.errorText ?? ''}`));
  await page.route('**/rest/v1/**', (route) => { dbRequests += 1; route.abort(); });
  const baseUrl = `http://127.0.0.1:${port}/BBS/`;
  return {
    server, browser, context, page, errors, consoleErrors, failedRequests, baseUrl,
    getDbRequests: () => dbRequests,
  };
}

export function makeChecks(result) {
  result.checks = { pass: 0, fail: 0, failures: [] };
  return (name, condition, detail) => {
    if (condition) { result.checks.pass += 1; return true; }
    result.checks.fail += 1;
    if (result.checks.failures.length < 160) {
      result.checks.failures.push(`${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 400)}`}`);
    }
    return false;
  };
}

export function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

export async function gotoTitle(page, baseUrl) {
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: '패턴 연습' }).waitFor({ timeout: 15000 });
  await page.waitForTimeout(120);
}

export async function openPractice(page) {
  const btn = page.getByRole('button', { name: '패턴 연습' });
  await btn.scrollIntoViewIfNeeded();
  await btn.click();
  await page.waitForTimeout(60);
}

export async function chooseBoss(page, boss) {
  await page.locator('[aria-label="연습할 보스 선택"] button').filter({ hasText: new RegExp(`^${escapeRe(BOSS_NAMES[boss])}$`) }).click();
  await page.waitForTimeout(30);
}

/** 3보스(비미러) '추가 연습 옵션 · {보스}' details를 열고 토글 버튼을 누른다. */
export async function toggleCounterOnly(page, boss, expectedPressed = true) {
  const summary = page.locator('summary', { hasText: `추가 연습 옵션 · ${BOSS_NAMES[boss]}` });
  await summary.scrollIntoViewIfNeeded();
  const details = page.locator('details').filter({ has: page.locator('summary', { hasText: `추가 연습 옵션 · ${BOSS_NAMES[boss]}` }) });
  const isOpen = await details.evaluate((el) => el.hasAttribute('open'));
  if (!isOpen) await summary.click();
  await page.waitForTimeout(40);
  const toggle = details.getByRole('button', { name: '반격 타이밍만 연습' });
  if (expectedPressed) await toggle.click();
  await page.waitForTimeout(40);
  return toggle;
}

export async function clickTier(page, tier) {
  const label = tier === 'enhanced' ? '강화형' : '기본형';
  await page.locator('[data-practice-start-bar] button').filter({ hasText: new RegExp(`^${escapeRe(label)}`) }).click();
  await page.waitForTimeout(60);
}

export async function bodyText(page) {
  return page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').trim());
}

export async function storageSnapshot(page) {
  return page.evaluate(() => Object.fromEntries(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)])));
}

export async function readState(page) {
  return page.evaluate(() => window.__qaRead?.() ?? null);
}

export async function waitOverlay(page, overlay, timeout = 8000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const st = await readState(page);
    if (st && st.overlay === overlay) return st;
    await page.waitForTimeout(40);
  }
  return null;
}

/** 선택 화면에서 반격 전용 연습으로 진입한다(연습 시작 버튼 클릭까지 — 인트로 화면). */
export async function enterCounterPracticeSelection(page, baseUrl, boss, tier = 'basic') {
  await gotoTitle(page, baseUrl);
  await openPractice(page);
  await chooseBoss(page, boss);
  await toggleCounterOnly(page, boss);
  await page.getByRole('button', { name: '연습 시작' }).waitFor({ timeout: 8000 });
  await clickTier(page, tier);
  await page.getByRole('button', { name: '연습 시작' }).waitFor({ timeout: 8000 });
}

/** 실제 rAF: 연습 시작 클릭 → 첫 반격 창이 열릴 때까지 */
export async function startCounterPractice(page) {
  await page.getByRole('button', { name: '연습 시작' }).click();
  await page.waitForTimeout(60);
}

export function writeResult(outFile, data) {
  writeFileSync(outFile, JSON.stringify(data, null, 2));
}
