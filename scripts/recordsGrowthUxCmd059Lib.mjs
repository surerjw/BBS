/**
 * CMD-20261225-059 — RC-02·LC-04 성장 비교 브라우저 QA 공용 도우미 (CMD-051 Lib 복사 + 결정적 시나리오용 QA 계측 2개 추가).
 *
 * - `dist/`(vite build 산출물)를 /BBS/로 정적 제공.
 * - 운영 DB 금지: **\/rest\/v1\/** 요청을 abort + 개수 기록.
 * - React fiber에서 전투 `stateRef.current`를 읽어 내부 상태를 계측한다(제품 코드 무수정 — 기존 beta635 Live QA 방식).
 * - `forceDefeat()`는 QA 전용으로 HP를 1로 두고 위협을 직접 주입해 패배 오버레이까지 빠르게 도달시킨다(제품 로직 변경 아님).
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
export const BOSS_IDS = ['chrono', 'gearknight', 'void', 'mirror'];
export const PATTERNS = {
  chrono: ['시곗바늘', '방사형 탄막', '모래시계', '검격 레이저'],
  gearknight: ['기어 던지기', '검격', '회전기어', '기어 톱니'],
  void: ['특이점 붕괴', '중력 반전', '궤도 탄막', '공간 압축'],
  mirror: ['되감긴 시계', '되받은 검격', '되삼킨 특이점', '깨진 거울'],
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

/** QA 전용 페이지 계측 init script — 저장 시드·오디오 생성 카운터·fiber 상태 읽기. */
export function initScript() {
  if (!localStorage.getItem('__qa_seeded__')) {
    localStorage.setItem('clocktower.records.best.v1', JSON.stringify(window.__SEED_BEST));
    localStorage.setItem('clocktower.achievements.v1', JSON.stringify(window.__SEED_ACH__));
    localStorage.setItem('__qa_seeded__', '1');
  }
  const qa = (window.__qa = { audioCtx: 0, longAudioStarts: 0, allAudioStarts: 0 });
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
    while (stack.length && guard < 6000) {
      guard += 1;
      const f = stack.pop();
      if (!f) continue;
      let hook = f.memoizedState;
      let hidx = 0;
      while (hook && hidx < 260) {
        const ms = hook.memoizedState;
        if (ms && typeof ms === 'object' && ms.current && typeof ms.current === 'object') refs.push(ms.current);
        hook = hook.next; hidx += 1;
      }
      if (f.child) stack.push(f.child);
      if (f.sibling) stack.push(f.sibling);
    }
    return refs;
  }

  window.__qaReadRaw = () => {
    const refs = walkRefs();
    const chrono = refs.find((c) => Array.isArray(c.bullets) && c.boss && c.player && typeof c.tick === 'number' && Array.isArray(c.particles) && 'rampageActive' in c && !c.engine && !c.gk);
    if (chrono) {
      return {
        boss: 'chrono', overlay: chrono.overlay, tick: chrono.tick, hp: chrono.player.hp, playerHp: chrono.player.hp,
        invuln: chrono.player.invuln, px: chrono.player.x, py: chrono.player.y,
        bullets: chrono.bullets.length, bulletX: chrono.bullets.slice(0, 8).map((b) => Math.round(b.x)),
        blades: chrono.boss.blades.length, attackTimer: chrono.boss.attackTimer, patternTick: chrono.boss.patternTick,
        attackKind: chrono.boss.attackKind, keys: chrono.keys.size, jx: chrono.joystick.x, jy: chrono.joystick.y,
        particles: chrono.particles.length, timeReverseTimer: chrono.timeReverseTimer, counterTimer: chrono.counterTimer,
      };
    }
    const gear = refs.find((c) => c.gk && c.player && Array.isArray(c.particles) && 'enhancedSlash' in c);
    if (gear) {
      return {
        boss: 'gearknight', overlay: gear.overlay, tick: gear.tick, hp: gear.playerHp, playerHp: gear.player.hp,
        invuln: gear.player.invuln, px: gear.player.x, py: gear.player.y,
        thrown: gear.gk.thrown.length, rotors: gear.gk.rotors.length, slashes: gear.gk.slashes.length,
        chains: gear.gk.chainGears.filter((g) => g.active).length, attackTimer: gear.boss.attackTimer ?? null,
        patternTick: gear.boss.patternTick, segmentTick: gear.segmentTick, seq: [...gear.attackSequence].join(','),
        keys: gear.keys.size, jx: gear.joystick.x, jy: gear.joystick.y, particles: gear.particles.length,
        enhancedThrow: gear.enhancedThrow, enhancedSlash: gear.enhancedSlash,
      };
    }
    const vo = refs.find((c) => c.engine && c.player && Array.isArray(c.patterns));
    if (vo) {
      const z = vo.engine.compress;
      return {
        boss: 'void', overlay: vo.overlay, tick: vo.tick, hp: vo.playerHp, playerHp: vo.player.hp,
        invuln: vo.player.invuln, px: vo.player.x, py: vo.player.y,
        bullets: vo.engine.bullets.length, attackTimer: vo.attackTimer, patterns: [...vo.patterns].join(','),
        compressPhase: z.phase, compressT: z.t, compressDepth: z.depth, halfW: z.halfW, halfH: z.halfH,
        collapsePhase: vo.engine.collapse.phase, orbitCore: Boolean(vo.engine.orbit.core),
        keys: vo.keys.size, jx: vo.joystick.x, jy: vo.joystick.y, particles: vo.particles.length,
        mods: { ...vo.mods },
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
        hits: mirrorFlow.hits, stage: mirrorFlow.stage, cycle: mirrorFlow.cycle,
      };
    }
    return null;
  };
  window.__qaRead = () => window.__qaReadRaw();
  /** QA 전용 강제 패배 — HP 1·무적 0으로 두고 현재 패턴에 맞는 위협을 플레이어 위치에 주입한다. */
  window.__qaHitOnce = () => {
    // QA 전용: HP는 그대로 두고 무적만 끈 뒤 현재 위치에 위협을 주입해 피해를 1회 발생시킨다.
    const refs = walkRefs();
    const chrono = refs.find((c) => Array.isArray(c.bullets) && c.boss && c.player && 'rampageActive' in c && !c.engine && !c.gk);
    if (chrono) {
      chrono.player.invuln = 0;
      chrono.bullets.push({ x: chrono.player.x, y: chrono.player.y, vx: 0, vy: 0, r: 8, kind: 'hand', hue: '#fbbf24' });
      return 'chrono';
    }
    const gear = refs.find((c) => c.gk && c.player && 'enhancedSlash' in c);
    if (gear) {
      gear.player.invuln = 0;
      gear.gk.thrown.push({
        x: gear.player.x, y: gear.player.y, originX: gear.player.x, originY: gear.player.y,
        vx: 0, vy: 0, r: 26, spin: 0, spinSpeed: 0, outFrames: 999999, age: 0, returning: false, hitCooldown: 0,
      });
      return 'gearknight';
    }
    const vo = refs.find((c) => c.engine && c.player && Array.isArray(c.patterns));
    if (vo) {
      vo.player.invuln = 0;
      vo.engine.bullets.push({ x: vo.player.x, y: vo.player.y, vx: 0, vy: 0, r: 6, life: 120, kind: 'wave', damage: 1, gravity: 0, seed: 0 });
      return 'void';
    }
    return null;
  };
  window.__qaForceDefeat = () => {
    const refs = walkRefs();
    const chrono = refs.find((c) => Array.isArray(c.bullets) && c.boss && c.player && 'rampageActive' in c && !c.engine && !c.gk);
    if (chrono) {
      chrono.player.hp = 1; chrono.playerHp = 1; chrono.player.invuln = 0;
      chrono.bullets.push({ x: chrono.player.x, y: chrono.player.y, vx: 0, vy: 0, r: 8, kind: 'hand', hue: '#fbbf24' });
      return 'chrono';
    }
    const gear = refs.find((c) => c.gk && c.player && 'enhancedSlash' in c);
    if (gear) {
      gear.player.hp = 1; gear.playerHp = 1; gear.player.invuln = 0;
      gear.gk.thrown.push({
        x: gear.player.x, y: gear.player.y, originX: gear.player.x, originY: gear.player.y,
        vx: 0, vy: 0, r: 26, spin: 0, spinSpeed: 0, outFrames: 999999, age: 0, returning: false, hitCooldown: 0,
      });
      return 'gearknight';
    }
    const vo = refs.find((c) => c.engine && c.player && Array.isArray(c.patterns));
    if (vo) {
      vo.player.hp = 1; vo.playerHp = 1; vo.player.invuln = 0;
      vo.engine.bullets.push({ x: vo.player.x, y: vo.player.y, vx: 0, vy: 0, r: 6, life: 120, kind: 'wave', damage: 1, gravity: 0, seed: 0 });
      return 'void';
    }
    const mirrorFlow = refs.find((c) => c.mode && typeof c.overlay === 'string' && typeof c.hp === 'number' && typeof c.hits === 'number' && 'rampage' in c);
    const mirrorState = refs.find((c) => c.program && typeof c.clock === 'number' && Array.isArray(c.particles) && !c.boss && !c.engine && !c.gk);
    if (mirrorFlow && mirrorState) {
      mirrorFlow.hp = 1;
      mirrorState.player.hp = 1;
      mirrorState.player.invuln = 0;
      return 'mirror';
    }
    return null;
  };
  /** QA 전용: 전투 게임 클록(elapsedMs)을 고정값으로 치환 — 결과 비교 수치를 결정적으로 만든다(제품 코드 무수정). */
  window.__qaPatchClock = (ms) => {
    const refs = walkRefs();
    const clock = refs.find((c) => typeof c.elapsedMs === 'function' && typeof c.advance === 'function' && typeof c.frames === 'function');
    if (!clock) return false;
    clock.elapsedMs = () => ms;
    return true;
  };
  /** QA 전용: 무한모드 진행(cycle/stage)을 지정값으로 — 동일 시간·도달 상승 시나리오용(제품 코드 무수정). */
  window.__qaSetProgress = (cycle, stage) => {
    const refs = walkRefs();
    const chrono = refs.find((c) => Array.isArray(c.bullets) && c.boss && c.player && 'rampageActive' in c && !c.engine && !c.gk);
    if (chrono) { chrono.cycle = cycle; chrono.stageNo = stage; return 'chrono'; }
    const gear = refs.find((c) => c.gk && c.player && 'enhancedSlash' in c);
    if (gear) { gear.cycle = cycle; gear.stageNo = stage; return 'gearknight'; }
    const vo = refs.find((c) => c.engine && c.player && Array.isArray(c.patterns));
    if (vo) { vo.cycle = cycle; vo.stageNo = stage; return 'void'; }
    const mirrorFlow = refs.find((c) => c.mode && typeof c.overlay === 'string' && typeof c.hp === 'number' && typeof c.hits === 'number' && 'rampage' in c);
    if (mirrorFlow) { mirrorFlow.cycle = cycle; mirrorFlow.stage = stage; return 'mirror'; }
    return null;
  };
  window.__qaMirrorHit = () => {
    // 미러는 프로그램 판정을 직접 계산하므로, 자연 충돌이 오지 않을 때 반격 창을 기다리지 않고
    // hp만 1로 두고 패턴 C1의 하향 탄환을 기다린다. 별도 주입 없음.
    return true;
  };
}

export async function launchQa({ port, outDir, viewport = { width: 320, height: 568 } }) {
  mkdirSync(outDir, { recursive: true });
  const server = await startServer(port);
  const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  await context.addInitScript(({ best, ach }) => {
    window.__SEED_BEST = best;
    window.__SEED_ACH__ = ach;
  }, { best: SEED_BEST, ach: SEED_ACHIEVEMENTS });
  await context.addInitScript(initScript);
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
    if (result.checks.failures.length < 120) {
      result.checks.failures.push(`${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 500)}`}`);
    }
    return false;
  };
}

export function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

export async function gotoTitle(page, baseUrl) {
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.waitForTimeout(150);
}
export async function openPractice(page) {
  const btn = page.getByRole('button', { name: '패턴 연습' });
  await btn.scrollIntoViewIfNeeded();
  await btn.click();
  await page.waitForTimeout(80);
}
export async function chooseBossAndPattern(page, boss, patternLabel) {
  await page.locator('[aria-label="연습할 보스 선택"] button').filter({ hasText: new RegExp(`^${escapeRe(BOSS_NAMES[boss])}$`) }).click();
  await page.waitForTimeout(30);
  await page.locator('[aria-label="연습할 패턴 선택"] button').filter({ hasText: new RegExp(`^${escapeRe(patternLabel)}`) }).click();
  await page.waitForTimeout(30);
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
    await page.waitForTimeout(60);
  }
  return null;
}
export async function forceDefeatAndWait(page, timeout = 8000) {
  const boss = await page.evaluate(() => window.__qaForceDefeat?.() ?? null);
  if (!boss) return { boss: null, st: null };
  if (boss === 'mirror') {
    // 미러는 자연 충돌을 기다린다(반경 탄환이 기본 위치로 내려온다).
  }
  const st = await waitOverlay(page, 'defeat', timeout);
  return { boss, st };
}
export function writeResult(outFile, data) {
  writeFileSync(outFile, JSON.stringify(data, null, 2));
}
