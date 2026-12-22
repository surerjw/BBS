/**
 * CMD-20261222-006 P1-B — 사운드/게임 RNG 분리 격리 QA.
 *
 * 같은 고정 시드의 게임 Math.random(호출 수 계측)을 주입하고, 3보스(크로노·기어 나이트·보이드)를
 * 같은 게임 스텝 구간(틱 1→420, 보통 난이도 첫 공격 창) 동안 가상 rAF로 진행하며
 * 게임 상태(stateRef.current 전체의 정규화 해시) 궤적을 비교한다.
 *
 * 비교 시나리오(보스마다):
 *  · on60/on120       : 오디오 ON(클릭 해금 → 노이즈 버퍼 생성·BGM 로딩·실제 SFX 재생), 60/120Hz 페이서
 *  · off60            : 오디오 설정 OFF(sfx/bgm 비활성)
 *  · noAC120          : AudioContext 없음(오디오 해금 불가/무음)
 *  · delayed120       : 틱 200까지 AudioContext 봉쇄 → 전투 중 해금(노이즈 버퍼·BGM 로딩이 전투 중 발생)
 *  · spam120          : 오디오 ON + 전투 중 __clockTowerAudio.play로 SFX 빈도 대폭 증가
 *
 * 통과 기준: 모든 시나리오에서 게임 Math.random 호출 수(전투 시작 직전 대비)·상태 궤적 해시·최종 탄/HP/보스Hits가 동일.
 * (기준선 96ea913에서는 sound.ts의 노이즈 버퍼/오프셋이 게임 Math.random을 소비해 달라진다.)
 *
 * 실행: QA_OUT=docs/data/audio-rng-isolation-20261222 node scripts/audioRngIsolationQa.mjs
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4511);
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'audio-rng-isolation-20261222');
const ROOT = process.env.QA_DIST ?? join(process.cwd(), 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
const CARD = { chrono: '크로노', gearknight: '기어 나이트', void: '보이드', mirror: '미러', glitch: '글리치' };
const TICKS = Number(process.env.QA_TICKS ?? 420);
const BOSSES = (process.env.QA_BOSSES ?? 'chrono,gearknight,void').split(',');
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

const report = { startedAt: new Date().toISOString(), mode: 'virtual rAF pacer · fixed-seed game Math.random · local dist', ticks: TICKS, scenarios: ['on60', 'on120', 'off60', 'noAC120', 'delayed120', 'spam120'], cases: {}, checks: [] };
let passed = 0; let failed = 0;
function check(name, ok, detail) {
  if (ok) passed += 1; else failed += 1;
  report.checks.push({ name, ok, ...(detail === undefined ? {} : { detail }) });
  console.log(`${ok ? '✓' : '✗'} ${name}${ok || detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 300)}`}`);
}

const server = await startServer();
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
await mkdir(OUT, { recursive: true });

function makeInit(scenario) {
  return (scenario) => {
    // 오디오 설정 preset(off 시나리오)
    if (scenario === 'off60') {
      try { window.localStorage.setItem('clocktower.audio.v2', JSON.stringify({ muted: false, sfxEnabled: false, volume: 0.7, bgmEnabled: false, bgmVolume: 0.45 })); } catch { /* noop */ }
    }
    // 오디오 노드 계측(음질 청취 아님 — 오디오가 실제로 동작했는지 확인)
    window.__audioNodes = { osc: 0, buf: 0, gain: 0 };
    if (scenario === 'noAC120' || scenario === 'delayed120') {
      try {
        window.__realAC = window.AudioContext || window.webkitAudioContext;
        Object.defineProperty(window, 'AudioContext', { configurable: true, writable: true, value: undefined });
        Object.defineProperty(window, 'webkitAudioContext', { configurable: true, writable: true, value: undefined });
      } catch { /* noop */ }
    }
    const patchAC = () => {
      const AC = window.__realAC || window.AudioContext || window.webkitAudioContext; if (!AC || AC.prototype.__patched) return;
      AC.prototype.__patched = true;
      const co = AC.prototype.createOscillator; AC.prototype.createOscillator = function () { window.__audioNodes.osc += 1; return co.apply(this, arguments); };
      const cb = AC.prototype.createBufferSource; AC.prototype.createBufferSource = function () { window.__audioNodes.buf += 1; return cb.apply(this, arguments); };
      const cg = AC.prototype.createGain; AC.prototype.createGain = function () { window.__audioNodes.gain += 1; return cg.apply(this, arguments); };
    };
    patchAC();
    // 고정 시드 게임 Math.random + 호출 수 계측(모든 시나리오 동일 시드)
    let __a = 0x1234abcd >>> 0;
    window.__rngCalls = 0;
    Math.random = () => { window.__rngCalls += 1; __a = (__a + 0x6d2b79f5) >>> 0; let t = __a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const vt = { hz: 60, vt: 1000, nextId: 1, q: new Map(), errors: [] };
    window.__vt = vt;
    window.requestAnimationFrame = (cb) => { const id = vt.nextId++; vt.q.set(id, cb); return id; };
    window.cancelAnimationFrame = (id) => vt.q.delete(id);
    vt.pump = (n = 1) => { for (let i = 0; i < n; i += 1) { vt.vt += 1000 / vt.hz; const cbs = [...vt.q.values()]; vt.q.clear(); for (const cb of cbs) { try { cb(vt.vt); } catch (e) { vt.errors.push(String(e)); } } } };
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
    vt.canon = (v, d = 0, seen = new WeakSet()) => {
      if (v === null || v === undefined) return String(v);
      const t = typeof v;
      if (t === 'number') return Number.isFinite(v) ? String(Math.round(v * 1000) / 1000) : String(v);
      if (t === 'string' || t === 'boolean') return JSON.stringify(v);
      if (t === 'function' || t === 'symbol' || t === 'bigint') return '"~"';
      if (d > 5) return '"~d"';
      if (v instanceof Set) return '[' + [...v].sort().map((x) => vt.canon(x, d + 1, seen)).join(',') + ']';
      if (v instanceof Map) return '{' + [...v.entries()].map(([k, x]) => JSON.stringify(String(k)) + ':' + vt.canon(x, d + 1, seen)).join(',') + '}';
      if (seen.has(v)) return '"~c"'; seen.add(v);
      let out;
      if (Array.isArray(v)) out = '[' + v.slice(0, 260).map((x) => vt.canon(x, d + 1, seen)).join(',') + ']';
      else { const keys = Object.keys(v).sort().filter((k) => typeof v[k] !== 'function').slice(0, 90); out = '{' + keys.map((k) => JSON.stringify(k) + ':' + vt.canon(v[k], d + 1, seen)).join(',') + '}'; }
      seen.delete(v);
      return out;
    };
    vt.hashStr = (str) => { let h = 0x811c9dc5 >>> 0; for (let i = 0; i < str.length; i += 1) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; };
  };
}

async function runScenario(boss, scenario) {
  const hz = scenario.endsWith('60') ? 60 : scenario.endsWith('120') ? 120 : scenario.endsWith('144') ? 144 : 60;
  const kind = scenario.replace(/\d+$/, '');
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Supabase environment variables are not configured/.test(m.text())) errors.push(m.text().slice(0, 200)); });
  await page.addInitScript(makeInit(scenario), scenario);
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: /보스 변경/ }).click();
  const card = page.locator('button', { hasText: CARD[boss] }).first();
  await card.scrollIntoViewIfNeeded(); await card.click(); await sleep(110);
  await page.locator('button', { hasText: '보통' }).filter({ has: page.locator('span') }).first().click(); await sleep(70);
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 10000 });
  await page.evaluate((h) => { window.__vt.hz = h; window.__vt.vt = 1000; }, hz);
  const before = await page.evaluate(() => ({ calls: window.__rngCalls, audioState: window.__clockTowerAudio?.state?.() ?? 'hook-none', nodes: { ...window.__audioNodes } }));
  await page.getByRole('button', { name: '전투 시작' }).click();
  await sleep(90);
  const res = await page.evaluate(({ boss, kind, TICKS }) => {
    const vt = window.__vt;
    const names = ['chronoRadial', 'chronoBladeWarn', 'chronoHourglass', 'playerHit', 'slashWarn', 'voidOrbit', 'voidCompress', 'gearThrow', 'uiClick', 'miss', 'chronoHand', 'voidPull'];
    let acc = 0x811c9dc5 >>> 0; let samples = 0; let lastTick = 0; let guard = 0; let lastSpamTick = -1; let restored = false;
    let firstRestoreTick = null;
    let lastSnap = null;
    const callsStart = window.__rngCalls;
    while (lastTick < TICKS && guard < 5000) {
      vt.pump(1); guard += 1;
      const c = vt.findScene(); if (!c) continue;
      if (c.tick !== lastTick) {
        lastTick = c.tick;
        if (kind === 'delayed' && !restored && c.tick >= 200) {
          restored = true; firstRestoreTick = c.tick;
          try { window.AudioContext = window.__realAC; window.webkitAudioContext = window.__realAC; } catch { /* noop */ }
          window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowLeft' }));
          window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowLeft' }));
        }
        if (kind === 'spam' && c.tick % 20 === 0 && c.tick !== lastSpamTick) {
          lastSpamTick = c.tick;
          for (let i = 0; i < 3; i += 1) { try { window.__clockTowerAudio?.play?.(names[(c.tick / 20 + i) % names.length]); } catch { /* noop */ } }
        }
        if (c.tick % 5 === 0) {
          const str = vt.canon(c);
          acc = (Math.imul(acc, 16777619) ^ vt.hashStr(str)) >>> 0;
          samples += 1;
          lastSnap = { tick: c.tick, overlay: c.overlay, bossHits: c.bossHits, playerHp: c.playerHp, bossHp: c.boss?.hp ?? null, bullets: Array.isArray(c.bullets) ? c.bullets.length : (c.gk ? (c.gk.gears?.length ?? 0) + (c.gk.slashes?.length ?? 0) : c.engine ? (c.engine.bullets?.length ?? 0) : null), canonLen: str.length };
        }
      }
    }
    return { hash: acc >>> 0, samples, guard, finalTick: lastTick, callsDelta: window.__rngCalls - callsStart, lastSnap, firstRestoreTick, audioStateEnd: window.__clockTowerAudio?.state?.() ?? 'hook-none', bgm: window.__clockTowerAudio?.bgm?.() ?? null, nodes: { ...window.__audioNodes }, errors: vt.errors.slice(0, 2) };
  }, { boss, kind, TICKS });
  res.scenario = scenario; res.boss = boss; res.hz = hz; res.callsBeforeStart = before.calls - (before.calls); // placeholder
  res.totalCallsBeforeStart = before.calls; res.audioStateStart = before.audioState;
  res.pageErrors = errors.slice(0, 3);
  await context.close();
  return res;
}

const R = report.cases;
const allScenarios = report.scenarios;
for (const boss of BOSSES) {
  R[boss] = {};
  for (const scenario of allScenarios) {
    R[boss][scenario] = await runScenario(boss, scenario);
    const r = R[boss][scenario];
    console.log(`… ${boss} ${scenario}: hash=${r.hash} callsDelta=${r.callsDelta} tick=${r.finalTick} bullets=${r.lastSnap?.bullets} audioNodes=${JSON.stringify(r.nodes)} audioEnd=${r.audioStateEnd} bgm=${r.bgm} err=${r.errors?.length ?? 0}`);
  }
  const base = R[boss].on60;
  const list = allScenarios.map((s) => ({ s, r: R[boss][s] }));
  const same = (xs) => xs.every((x) => x === xs[0]);
  for (const key of ['hash', 'callsDelta', 'finalTick']) {
    check(`[P1-B ${boss}] 6개 시나리오(오디오 ON/OFF·해금 지연·SFX 폭주·60/120Hz) 게임 ${key} 동일`, same(list.map(({ r }) => r[key])) && list.every(({ r }) => !r.error && r.finalTick === Math.floor(base.finalTick / 5) * 5 && r.errors?.length === 0), Object.fromEntries(list.map(({ s, r }) => [s, r[key]])));
  }
  check(`[P1-B ${boss}] 최종 상태 동일(오버레이·보스Hits·HP·탄 수)`, list.every(({ r }) => JSON.stringify(r.lastSnap) === JSON.stringify(base.lastSnap)), Object.fromEntries(list.map(({ s, r }) => [s, { tick: r.lastSnap?.tick, hits: r.lastSnap?.bossHits, hp: r.lastSnap?.playerHp, bossHp: r.lastSnap?.bossHp, bullets: r.lastSnap?.bullets }])));
  check(`[P1-B ${boss}] 페이지/게임 오류 0`, list.every(({ r }) => (r.pageErrors?.length ?? 0) === 0 && (r.errors?.length ?? 0) === 0), Object.fromEntries(list.map(({ s, r }) => [s, { page: r.pageErrors, game: r.errors }])));
  // 오디오 실제 동작 여부(음질 아님): ON 계열은 노드 생성 > 0, noAC는 오디오 상태 none/노드 0
  check(`[P1-B ${boss}] 오디오 시나리오가 실제로 서로 다른 오디오 상태를 만들었음(ON 노드>0 · noAC 무음)`,
    (R[boss].on60.nodes.osc + R[boss].on60.nodes.buf) > 0 && (R[boss].spam120.nodes.osc + R[boss].spam120.nodes.buf) >= (R[boss].on120.nodes.osc + R[boss].on120.nodes.buf) && R[boss].noAC120.nodes.osc === 0 && R[boss].noAC120.nodes.buf === 0,
    Object.fromEntries(list.map(({ s, r }) => [s, { nodes: r.nodes, audioEnd: r.audioStateEnd, bgm: r.bgm, restoreAt: r.firstRestoreTick }])));
}

report.updatedAt = new Date().toISOString();
report.passed = passed; report.failed = failed;
writeFileSync(join(OUT, 'result.json'), JSON.stringify(report, null, 2));
await browser.close();
server.close();
console.log(`\n${failed === 0 ? '✓' : '✗'} audioRngIsolationQa 통과 ${passed} / 실패 ${failed}`);
if (failed > 0) process.exit(1);
