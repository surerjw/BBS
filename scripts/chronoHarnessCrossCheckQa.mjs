/**
 * CMD-20261222-004 P1 — Chrono 비교 하네스(balanceCompareReport 규칙) ↔ 실제 Chrono Battle 루프 교차 확인(브라우저 측).
 * 실행:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/chronoHarnessCrossCheckQa.mjs
 * - 로컬 dist(60Hz 가상 rAF)에서 Chrono 불가능 1단계를 정지(스폰 240,410) 상태로 진행해
 *   실제 웨이브 시작 tick·피해 이벤트(프레임·피해량·간격)·공격/반격 창 스텝을 기록하고
 *   docs/data/mirror-impossible-20261222/chrono-sim.json(시드 200개 시뮬레이션 분포)과 교차 확인한다.
 * - Chrono 상태는 React fiber의 기존 stateRef를 읽기 전용 열람한다(앱 코드 무변경).
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4433);
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'mirror-impossible-20261222');
const ROOT = join(process.cwd(), 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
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
const sim = JSON.parse(readFileSync(join(OUT, 'chrono-sim.json'), 'utf8'));
const report = { startedAt: new Date().toISOString(), mode: 'virtual-rAF 60Hz (물리 기기 실측 아님)', actual: null, checks: [] };
let passed = 0; let failed = 0;
function check(name, ok, detail) { if (ok) passed += 1; else failed += 1; report.checks.push({ name, ok, ...(detail === undefined ? {} : { detail }) }); console.log(`${ok ? '✓' : '✗'} ${name}${ok || detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 240)}`}`); }

const server = await startServer();
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await context.newPage();
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') pageErrors.push(m.text().slice(0, 200)); });
await page.addInitScript(() => {
  const vt = { hz: 60, vt: 1000, nextId: 1, q: new Map(), errors: [] };
  window.__vt = vt;
  window.requestAnimationFrame = (cb) => { const id = vt.nextId++; vt.q.set(id, cb); return id; };
  window.cancelAnimationFrame = (id) => { vt.q.delete(id); };
  vt.pump = () => { vt.vt += 1000 / vt.hz; const cbs = [...vt.q.values()]; vt.q.clear(); for (const cb of cbs) { try { cb(vt.vt); } catch (e) { vt.errors.push(String(e)); } } };
  vt.chronoState = () => {
    const canvas = document.querySelector('canvas'); if (!canvas) return null;
    const keys = Object.keys(canvas).filter((k) => k.startsWith('__reactFiber$'));
    for (const k of keys) {
      let root = canvas[k]; while (root.return) root = root.return;
      const stack = [root];
      while (stack.length) {
        const f = stack.pop(); if (!f) continue;
        let hook = f.memoizedState; let idx = 0;
        while (hook && idx < 90) {
          const ms = hook.memoizedState;
          if (ms && ms.current && typeof ms.current === 'object') {
            const c = ms.current;
            if (Array.isArray(c.bullets) && c.boss && c.player && typeof c.attackDuration === 'number' && !c.engine && !c.gk) {
              return { tick: c.tick, overlay: c.overlay, attackTimer: c.boss.attackTimer, patternTick: c.boss.patternTick, bullets: c.bullets.length, blades: c.boss.blades?.length ?? 0, hp: c.playerHp, px: c.player.x, py: c.player.y, stage: c.stageNo, counterTimer: c.counterTimer, invuln: c.player.invuln };
            }
          }
          hook = hook.next; idx += 1;
        }
        if (f.child) stack.push(f.child);
        if (f.sibling) stack.push(f.sibling);
      }
    }
    return null;
  };
});
try {
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await page.locator('button', { hasText: '크로노' }).first().click();
  await page.waitForTimeout(120);
  await page.locator('button', { hasText: '불가능' }).first().click();
  await page.waitForTimeout(100);
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 8000 });
  await page.getByRole('button', { name: '전투 시작' }).click();
  await page.waitForTimeout(120);
  const actual = await page.evaluate(async () => {
    const vt = window.__vt; const snap = () => vt.chronoState();
    let prev = snap(); let pumps = 0; const spawnTicks = []; const damage = []; let startTick = prev?.tick ?? 0; let endTick = null; let counterSteps = 0; let counterStartVal = null; let counterEndTimer = null;
    if (prev && prev.tick === 0) startTick = 0;
    const maxPumps = 1200;
    while (pumps < maxPumps) {
      vt.pump(); pumps += 1;
      await new Promise((r) => setTimeout(r, 0));
      const s = snap(); if (!s) continue;
      if (prev) {
        if (s.bullets > prev.bullets || s.blades > prev.blades) spawnTicks.push(s.tick);
        if (s.hp < prev.hp) damage.push({ tick: s.tick, dmg: prev.hp - s.hp });
      }
      prev = s;
      if (s.overlay === 'playerTurn') { endTick = s.tick; counterStartVal = s.counterTimer; break; }
    }
    // 반격 창(스페이스 공격 없이) 270f 소진까지
    let guard = 0;
    while (prev && prev.overlay === 'playerTurn' && guard < 600) {
      vt.pump(); guard += 1; await new Promise((r) => setTimeout(r, 0));
      const s = snap(); if (!s) break;
      if (prev.overlay === 'playerTurn' && (s.counterTimer < prev.counterTimer || s.overlay !== 'playerTurn')) counterSteps += prev.counterTimer - s.counterTimer;
      counterEndTimer = s.counterTimer;
      prev = s;
    }
    return { startTick, endTick, spawnTicks, damage, counterStartVal, counterSteps, counterEndTimer, finalOverlay: prev?.overlay, finalCounterTimer: prev?.counterTimer, finalTick: prev?.tick, vtErrors: vt.errors.slice(0, 3) };
  });
  report.actual = { ...actual, pageErrors };
  const simTicks = sim.simWaveTicks;
  check('실제 전투 공격 창 540스텝(불가능 1단계): tick 1→540 종료', actual.startTick === 0 && actual.endTick === 540, { startTick: actual.startTick, endTick: actual.endTick });
  check('실제 웨이브 시작 tick = 하네스 공식 [1,107,213,319,425,531]', JSON.stringify(actual.spawnTicks) === JSON.stringify(simTicks), { actual: actual.spawnTicks, sim: simTicks });
  check('실제 반격 창 초기 270·소진 270스텝', actual.counterStartVal === 270 && actual.counterSteps >= 269 && actual.counterSteps <= 270, { init: actual.counterStartVal, steps: actual.counterSteps, endTimer: actual.counterEndTimer });
  const dmgGaps = actual.damage.map((d, i) => i === 0 ? null : d.tick - actual.damage[i - 1].tick).filter((v) => v !== null);
  check('실제 피해 이벤트 간격 ≥90f(무적 90f)·피해량 1/2', dmgGaps.every((g) => g >= 90) && actual.damage.every((d) => d.dmg === 1 || d.dmg === 2), { damage: actual.damage });
  const st = sim.stopPolicy;
  const realFirst = actual.damage[0]?.tick ?? null;
  const realTotal = actual.damage.reduce((a, d) => a + d.dmg, 0);
  const inRange = realFirst === null ? st.hpLostEnd.min === 0 : (st.firstHit.min !== null && realFirst >= st.firstHit.min && realFirst <= st.firstHit.max);
  check('실제 정지 피해(첫 피격·누적 피해)가 하네스 시드 200개 분포 범위 안', inRange && realTotal >= st.hpLostEnd.min && realTotal <= st.hpLostEnd.max, { actual: { first: realFirst, total: realTotal }, sim: { first: st.firstHit, hpLostEnd: st.hpLostEnd } });
  check('가상 루프·페이지 오류 0', actual.vtErrors.length === 0 && pageErrors.length === 0, { vt: actual.vtErrors, page: pageErrors.slice(0, 3) });
  report.conclusion = '하네스 웨이브 공식·창 길이·무적 규칙이 실제 Chrono Battle 루프와 일치(교차 확인). Random 호출 순서는 실행마다 달라 피해 시점은 분포 범위로 비교.';
} catch (e) {
  report.error = String(e?.stack ?? e).slice(0, 800);
  check('QA 실행 완료', false, String(e?.message ?? e));
} finally {
  report.passed = passed; report.failed = failed;
  writeFileSync(join(OUT, 'chrono-crosscheck-browser.json'), JSON.stringify(report, null, 2));
  await browser.close(); server.close();
}
console.log(`\n${failed === 0 ? '✓' : '✗'} chronoHarnessCrossCheckQa 통과 ${passed} / 실패 ${failed}`);
if (failed > 0) process.exit(1);
