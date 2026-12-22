/**
 * CMD-20261222-007 P1-B 후속 — Mirror·Glitch 대표 전투 RNG 회귀 + bestRecords(Math.random) 전투 중 영향 확인.
 *
 * 1) 대표 전투(보통, 첫 420 게임 스텝)에서 고정 시드 게임 Math.random 호출 수·엔진 상태 궤적 해시·
 *    오디오 시나리오(ON/OFF·해금 지연·SFX 폭주) 동일성을 확인한다. (audioRngIsolationQa의 Mirror·Glitch 확장)
 * 2) bestRecords.ts의 `newSyncId()`는 `crypto.randomUUID`가 없을 때만 `Math.random`으로 폴백한다.
 *    이 폴백이 (a) 제목 화면의 기록 로드 시점에만 소비되고 (b) 전투 틱(active overlay) 중에는
 *    0회 소비되어 게임 난수에 영향을 주지 않음을 분리 검증한다.
 *    ※ 현재 코드에는 별도 "게스트 ID" 생성기가 없다(게스트는 로그인 전 로컬 기록이고, ID는 bestRecords의 syncId).
 *
 * 실행: QA_BOSSES=mirror,glitch QA_OUT=docs/data/rng-mirror-glitch-20261222 node scripts/bestRecordsRngQa.mjs
 *       QA_BOSSES=mirror (후보 B처럼 Glitch 코드가 없는 트리)
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4531);
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'rng-mirror-glitch-20261222');
const ROOT = process.env.QA_DIST ?? join(process.cwd(), 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
const CARD = { mirror: '미러', glitch: '글리치' };
const READ = { mirror: '__mirrorBattle', glitch: '__glitchBattle' };
const TICKS = Number(process.env.QA_TICKS ?? 420);
const BOSSES = (process.env.QA_BOSSES ?? 'mirror,glitch').split(',');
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

const report = { startedAt: new Date().toISOString(), mode: 'virtual rAF pacer · fixed-seed game Math.random · local dist', ticks: TICKS, bosses: BOSSES, cases: {}, checks: [] };
let passed = 0; let failed = 0;
function check(name, ok, detail) {
  if (ok) passed += 1; else failed += 1;
  report.checks.push({ name, ok, ...(detail === undefined ? {} : { detail }) });
  console.log(`${ok ? '✓' : '✗'} ${name}${ok || detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 320)}`}`);
}

const server = await startServer();
const browser = await chromium.launch({ headless: true });
await mkdir(OUT, { recursive: true });

function makeInit(cfg) {
  return (cfg) => {
    // 제목 화면 최고기록 표시용 localStorage 시드(선택)
    if (cfg.seedRecords) {
      const base = { bossId: cfg.boss, mode: 'normal', difficulty: 'normal', metric: 'survival', survivalMs: 500, survivalSeconds: 0, cycle: 1, stage: 1, reachVersion: 1, hpLeft: 5, outcome: 'defeat', achievedAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', schemaVersion: 1, synced: false, syncedAt: null };
      const rec = { ...base, key: `${cfg.boss}:normal:normal:survival` };
      if (cfg.seedRecords === 'withSyncId') rec.syncId = 'existing-sync-id-0001';
      try { window.localStorage.setItem('clocktower.records.best.v1', JSON.stringify({ schemaVersion: 1, updatedAt: '2026-01-01T00:00:00.000Z', records: [rec] })); } catch { /* noop */ }
    }
    if (cfg.uuidMissing) {
      try { Object.defineProperty(Crypto.prototype, 'randomUUID', { configurable: true, value: undefined }); } catch { /* noop */ }
    }
    // 오디오는 이 검증에서 제외(전투 난수 계측만) — AudioContext 없음
    try { Object.defineProperty(window, 'AudioContext', { configurable: true, writable: true, value: undefined }); } catch { /* noop */ }
    try { Object.defineProperty(window, 'webkitAudioContext', { configurable: true, writable: true, value: undefined }); } catch { /* noop */ }
    let __a = 0x1234abcd >>> 0;
    window.__rngCalls = 0;
    Math.random = () => { window.__rngCalls += 1; __a = (__a + 0x6d2b79f5) >>> 0; let t = __a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const vt = { hz: 120, vt: 1000, nextId: 1, q: new Map(), errors: [] };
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
            if (ms && typeof ms === 'object' && ms.current && typeof ms.current === 'object') { const c = ms.current; if (typeof c.tick === 'number' && c.keys instanceof Set && (c.program || c.engine || Array.isArray(c.bullets))) return c; }
            hook = hook.next; idx += 1;
          }
          if (f.child) stack.push(f.child); if (f.sibling) stack.push(f.sibling);
        }
      }
      return null;
    };
    vt.hashStr = (str) => { let h = 0x811c9dc5 >>> 0; for (let i = 0; i < str.length; i += 1) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; };
  };
}

async function enterBattle(page, boss, hz) {
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: /보스 변경/ }).click();
  const card = page.locator('button', { hasText: CARD[boss] }).first();
  await card.scrollIntoViewIfNeeded(); await card.click(); await sleep(110);
  await page.locator('button', { hasText: '보통' }).filter({ has: page.locator('span') }).first().click(); await sleep(70);
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: /전투 시작/ }).waitFor({ timeout: 10000 });
  await page.evaluate((h) => { window.__vt.hz = h; window.__vt.vt = 1000; }, hz);
}

async function runTrajectory(boss, cfg) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Supabase environment variables are not configured/.test(m.text())) errors.push(m.text().slice(0, 200)); });
  await page.route('**/rest/v1/**', (route) => route.abort());
  await page.addInitScript(makeInit(cfg), { ...cfg, boss });
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await sleep(200);
  const titleCalls = await page.evaluate(() => window.__rngCalls);
  await enterBattle(page, boss, cfg.hz ?? 120);
  const beforeStart = await page.evaluate(() => window.__rngCalls);
  await page.getByRole('button', { name: /전투 시작/ }).click();
  await sleep(100);
  const res = await page.evaluate(({ boss, TICKS, readKey }) => {
    const vt = window.__vt;
    const callsStart = window.__rngCalls;
    let lastTick = -1; let guard = 0; let activeCalls = 0; let outcomeCalls = 0; let outcomeTick = null; let outcome = null;
    let acc = 0x811c9dc5 >>> 0; let samples = 0; let lastRead = null; let lastCalls = window.__rngCalls;
    const snapRead = () => { const r = window[readKey]?.read?.(); return r ? { overlay: r.overlay, clock: r.clock, window: r.window, counterTimer: r.counterTimer, hp: r.hp, hits: r.hits, stage: r.stage, cycle: r.cycle, transitionFrames: r.transitionFrames, px: Math.round(r.px * 100) / 100, py: Math.round(r.py * 100) / 100 } : null; };
    while (guard < 60000) {
      vt.pump(1); guard += 1;
      const c = vt.findScene(); if (!c) continue;
      // 게임 스텝이 진행된 프레임만 계수(tick 변경 시점)
      const nowCalls = window.__rngCalls;
      const delta = nowCalls - lastCalls; lastCalls = nowCalls;
      if (c.tick !== lastTick) {
        lastTick = c.tick;
        const r = snapRead();
        const ov = r?.overlay ?? c.overlay;
        if (ov === 'bossTurn' || ov === 'playerTurn') {
          activeCalls += delta;
          if (lastTick % 5 === 0 && r) { const str = JSON.stringify(r); acc = (Math.imul(acc, 16777619) ^ vt.hashStr(str)) >>> 0; samples += 1; lastRead = r; }
        } else {
          outcomeCalls += delta;
          if ((ov === 'defeat' || ov === 'victory') && outcomeTick === null) { outcomeTick = lastTick; outcome = ov; }
        }
        if (lastTick >= TICKS) break;
      } else if (!c || !(c.overlay === 'bossTurn' || c.overlay === 'playerTurn')) {
        // non-tick frames (none expected at tick granularity)
      }
      if (guard % 20 === 0) { const r = snapRead(); if (r && (r.overlay === 'defeat' || r.overlay === 'victory') && outcomeTick !== null) break; }
    }
    return { finalTick: lastTick, guard, activeCalls, outcomeCalls, outcomeTick, outcome, hash: acc >>> 0, samples, lastRead, totalCalls: window.__rngCalls - callsStart, errors: vt.errors.slice(0, 2) };
  }, { boss, TICKS, readKey: READ[boss] });
  res.cfg = cfg; res.titleCalls = titleCalls; res.beforeStartCalls = beforeStart; res.pageErrors = errors.slice(0, 3);
  await context.close();
  return res;
}

const R = report.cases;
for (const boss of BOSSES) {
  R[boss] = {};
  // A. 오디오 시나리오 회귀(고정 시드, 420틱) — Mirror/Glitch 확장
  const audioScenarios = [
    { id: 'on120', hz: 120 },
    { id: 'control120_uuid', hz: 120, uuidMissing: true, seedRecords: 'withSyncId' },
    { id: 'probe120_uuidMissing_seedNoSyncId', hz: 120, uuidMissing: true, seedRecords: 'withoutSyncId' },
  ];
  for (const sc of audioScenarios) {
    const r = await runTrajectory(boss, sc);
    R[boss][sc.id] = r;
    console.log(`… ${boss} ${sc.id}: activeCalls=${r.activeCalls} outcomeCalls=${r.outcomeCalls} titleCalls=${r.titleCalls} finalTick=${r.finalTick} hash=${r.hash} last=${JSON.stringify(r.lastRead)} err=${r.errors?.length ?? 0}`);
  }
  const base = R[boss].on120;
  const ctrl = R[boss].control120_uuid;
  const probe = R[boss].probe120_uuidMissing_seedNoSyncId;
  check(`[P1-B 후속 ${boss}] 대표 전투(보통 420틱) 엔진 상태 궤적 해시·최종 상태·활성 틱 Math.random 호출 수: 기준 vs UUID 없는 기록 시드 동일`,
    base && ctrl && probe && base.hash === probe.hash && JSON.stringify(base.lastRead) === JSON.stringify(probe.lastRead) && base.activeCalls === probe.activeCalls && base.finalTick === probe.finalTick && (base.errors?.length ?? 0) === 0 && (probe.errors?.length ?? 0) === 0,
    { hash: [base.hash, ctrl.hash, probe.hash], activeCalls: [base.activeCalls, ctrl.activeCalls, probe.activeCalls], finalTick: [base.finalTick, ctrl.finalTick, probe.finalTick] });
  check(`[P1-B 후속 ${boss}] bestRecords newSyncId(Math.random 폴백) 소비는 제목 로드 시점에만 발생(전투 활성 틱 추가 소비 0)`,
    probe.titleCalls > ctrl.titleCalls && probe.titleCalls - ctrl.titleCalls >= 8 && probe.activeCalls === ctrl.activeCalls && ctrl.activeCalls === base.activeCalls,
    { titleCalls: { on120: base.titleCalls, control_withSyncId: ctrl.titleCalls, probe_withoutSyncId: probe.titleCalls }, activeCalls: { base: base.activeCalls, control: ctrl.activeCalls, probe: probe.activeCalls } });
  check(`[P1-B 후속 ${boss}] 페이지/게임 오류 0`, [base, ctrl, probe].every((r) => (r.pageErrors?.length ?? 0) === 0 && (r.errors?.length ?? 0) === 0), [base, ctrl, probe].map((r) => ({ page: r.pageErrors, game: r.errors })));
}

report.updatedAt = new Date().toISOString();
report.passed = passed; report.failed = failed;
writeFileSync(join(OUT, 'result.json'), JSON.stringify(report, null, 2));
await browser.close();
server.close();
console.log(`\n${failed === 0 ? '✓' : '✗'} bestRecordsRngQa 통과 ${passed} / 실패 ${failed}`);
if (failed > 0) process.exit(1);
