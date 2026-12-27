/**
 * CMD-20261225-015 P4 — 크로노 무한모드 "실제 시간" 자동 플레이(실 rAF, 가상 rAF 아님).
 *
 * shell 호출 상한(300초) 때문에 호출 1회당 최대 ~285초 구간을 실행하고, 결과를 파일로 남긴다.
 * 같은 모드로 여러 구간을 실행해 합산(연속 세션)으로 10분+ 를 기록한다.
 *
 * 실행:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/chronoE2eEndlessRealtime.mjs --mode natural --seconds 280 --out docs/data/chrono-e2e-cmd015/p4/realtime-natural-1.json
 *
 * - 인페이지 봇(반응 지연 0, h18b14)이 실 rAF마다 장면 상태를 읽어 방향키 keydown/keyup을 실제 입력 경로로 보낸다.
 * - 반격은 playerTurn에서 counterTimer<=90일 때 Space(완벽 구간).
 * - natural: 패배 시 '다시 도전'→'전투 시작'으로 자동 재도전(기록 저장·초기화 확인).
 * - forced: player.invuln=90 매 프레임 강제(무피격; 12→13 전이·장시간 자원 추적 전용, 자연 진행과 분리).
 * - 운영 DB: **\/rest\/v1\/** 차단·계수.
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { readFileSync, existsSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).map((a, i, arr) => (a.startsWith('--') ? [a.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : 'true'] : null)).filter(Boolean));
const MODE = args.mode ?? 'natural';
const SECONDS = Number(args.seconds ?? 280);
const OUT = args.out ?? join('docs', 'data', 'chrono-e2e-cmd015', 'p4', `realtime-${MODE}.json`);
const PORT = Number(args.port ?? (MODE === 'forced' ? 4621 : 4620));
const ROOT = process.env.QA_DIST ?? join(process.cwd(), 'dist');
const BOT_BUNDLE = join(process.cwd(), '.tmp-test', 'chronoE2eBrowserBot.js');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

await mkdir(join(OUT, '..'), { recursive: true });
if (!existsSync(BOT_BUNDLE)) { console.error('missing', BOT_BUNDLE); process.exit(1); }
const botSource = readFileSync(BOT_BUNDLE, 'utf8');

const server = await new Promise((r) => {
  const s = createServer((req, res) => {
    const url = (req.url ?? '/').split('?')[0];
    const u = url.startsWith('/BBS/') ? url.slice('/BBS'.length) : url;
    const rel = normalize(decodeURIComponent(u === '/' || u === '' ? '/index.html' : u)).replace(/^\/+/, '');
    const file = join(ROOT, rel);
    readFile(file).then((d) => { res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' }); res.end(d); })
      .catch(() => { if (extname(file)) { res.writeHead(404); res.end('nf'); return; } readFile(join(ROOT, 'index.html')).then((d) => { res.writeHead(200, { 'content-type': MIME['.html'] }); res.end(d); }); });
  });
  s.listen(PORT, '127.0.0.1', () => r(s));
});

const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await context.newPage();
const errors = [];
const dbRequests = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
page.on('console', (m) => { if (m.type() === 'error' && !/Supabase environment variables are not configured/.test(m.text())) errors.push(m.text().slice(0, 300)); });
await page.route('**/rest/v1/**', (route) => { dbRequests.push(`${route.request().method()} ${route.request().url()}`); route.abort(); });
await page.addInitScript(() => {
  // 실제 시간 실행: rAF·setTimeout을 건드리지 않는다. 봇/샘플링용 헬퍼만 설치.
  window.__rt = { pressed: new Set(), samples: [], runs: [], cur: null, errors: [], startedAt: null, frames: 0 };
  const findScene = () => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return null;
    for (const k of Object.keys(canvas).filter((x) => x.startsWith('__reactFiber$'))) {
      let root = canvas[k];
      while (root.return) root = root.return;
      const stack = [root];
      while (stack.length) {
        const f = stack.pop();
        if (!f) continue;
        let hook = f.memoizedState; let idx = 0;
        while (hook && idx < 90) {
          const ms = hook.memoizedState;
          if (ms && typeof ms === 'object' && ms.current && typeof ms.current === 'object') {
            const c = ms.current;
            if (typeof c.tick === 'number' && c.keys instanceof Set && Array.isArray(c.bullets) && c.boss && Array.isArray(c.boss.blades)) return c;
          }
          hook = hook.next; idx += 1;
        }
        if (f.child) stack.push(f.child);
        if (f.sibling) stack.push(f.sibling);
      }
    }
    return null;
  };
  window.__rt.findScene = findScene;
  window.__rt.setDir = (dir) => {
    const want = new Set();
    if (dir.x > 0.25) want.add('ArrowRight'); else if (dir.x < -0.25) want.add('ArrowLeft');
    if (dir.y > 0.25) want.add('ArrowDown'); else if (dir.y < -0.25) want.add('ArrowUp');
    for (const code of [...window.__rt.pressed]) if (!want.has(code)) { window.dispatchEvent(new KeyboardEvent('keyup', { code })); window.__rt.pressed.delete(code); }
    for (const code of want) if (!window.__rt.pressed.has(code)) { window.dispatchEvent(new KeyboardEvent('keydown', { code })); window.__rt.pressed.add(code); }
  };
  window.__rt.releaseAll = () => { for (const code of [...window.__rt.pressed]) window.dispatchEvent(new KeyboardEvent('keyup', { code })); window.__rt.pressed.clear(); };
  window.__rt.pressSpace = () => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', repeat: false })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })); };
  window.__rt.ls = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  window.__rt.msg = () => { const el = [...document.querySelectorAll('p')].find((p) => p.className && /text-amber-100\/90/.test(p.className)); return el ? el.textContent : null; };
  window.__rt.startDriver = (cfg, opts) => {
    const rt = window.__rt;
    rt.startedAt = performance.now();
    rt.cfg = cfg; rt.opts = opts;
    let scene = null;
    let lastSample = 0;
    let hpPrev = null;
    let runStartTick = null;
    let lastCycle = 1;
    rt.cur = { startedAt: Date.now(), hits: 0, maxBullets: 0, maxBladesArr: 0, maxUnfired: 0, maxParticles: 0, maxFloats: 0, maxFxWaves: 0, cycleEnters: [], defeat: null };
    const driver = () => {
      try {
        if (!scene || !document.querySelector('canvas')) scene = findScene();
        if (scene) {
          rt.frames += 1;
          const c = scene;
          if (opts.invulnForce) c.player.invuln = 90;
          const now = performance.now();
          if (opts.stopFlag && opts.stopFlag()) { rt.releaseAll(); return; }
          const overlay = c.overlay;
          if (overlay === 'bossTurn' || overlay === 'playerTurn') {
            if (c.player.hp <= 0) {
              // defeat handled below
            }
            if (overlay === 'playerTurn' && c.turn === 'player' && !c.counterConsumed && c.counterTimer <= 90) rt.pressSpace();
            const dir = window.ChronoE2EBot.chooseForScene(c, cfg);
            rt.setDir(dir);
            // stats
            if (c.bullets.length > rt.cur.maxBullets) rt.cur.maxBullets = c.bullets.length;
            if (c.boss.blades.length > rt.cur.maxBladesArr) rt.cur.maxBladesArr = c.boss.blades.length;
            const unf = c.boss.blades.filter((l) => !l.fired).length;
            if (unf > rt.cur.maxUnfired) rt.cur.maxUnfired = unf;
            if (c.particles.length > rt.cur.maxParticles) rt.cur.maxParticles = c.particles.length;
            if (c.floats.length > rt.cur.maxFloats) rt.cur.maxFloats = c.floats.length;
            if (c.fx.waves.length > rt.cur.maxFxWaves) rt.cur.maxFxWaves = c.fx.waves.length;
            if (hpPrev !== null && c.player.hp < hpPrev) rt.cur.hits += 1;
            hpPrev = c.player.hp;
            if (c.cycle !== lastCycle) { rt.cur.cycleEnters.push({ t: Date.now(), cycle: c.cycle }); lastCycle = c.cycle; }
            if (rt.cur.cycle === undefined || c.cycle > rt.cur.cycle) { rt.cur.cycle = c.cycle; }
            rt.cur.stageNo = c.stageNo;
            rt.cur.hp = c.player.hp;
            if (runStartTick === null) runStartTick = c.tick;
            if (now - lastSample >= 2000) {
              lastSample = now;
              const mem = performance.memory ? { used: performance.memory.usedJSHeapSize, total: performance.memory.totalJSHeapSize } : null;
              const t = Math.round(now - rt.startedAt);
              rt.samples.push({ t, tick: c.tick, cycle: c.cycle, stageNo: c.stageNo, hp: c.player.hp, overlay: c.overlay, bullets: c.bullets.length, bladesArr: c.boss.blades.length, unfired: unf, particles: c.particles.length, floats: c.floats.length, fxWaves: c.fx.waves.length, keys: c.keys.size, mem, dom: document.querySelectorAll('*').length });
            }
          } else if (overlay === 'defeat') {
            if (!rt.cur.defeat) {
              rt.cur.defeat = { at: Date.now(), tick: c.tick, cycle: c.cycle, stageNo: c.stageNo };
              rt.cur.bestAfter = rt.ls('clocktower.records.best.v1');
              rt.cur.overlayText = document.body.innerText.slice(0, 500);
              rt.runs.push(rt.cur);
              rt.releaseAll();
              if (opts.autoRestart) {
                const again = [...document.querySelectorAll('button')].find((b) => /다시 도전/.test(b.textContent ?? ''));
                if (again) {
                  again.click();
                  setTimeout(() => {
                    const startBtn = [...document.querySelectorAll('button')].find((b) => /전투 시작/.test(b.textContent ?? ''));
                    if (startBtn) startBtn.click();
                    scene = null; hpPrev = 5; runStartTick = null; lastCycle = 1;
                    rt.cur = { startedAt: Date.now(), hits: 0, maxBullets: 0, maxBladesArr: 0, maxUnfired: 0, maxParticles: 0, maxFloats: 0, maxFxWaves: 0, cycleEnters: [], defeat: null };
                    rt.cur.restartedAt = Date.now();
                    requestAnimationFrame(driver);
                  }, 250);
                  return;
                }
              }
              return; // stop driving
            }
          } else if (overlay === 'intro') {
            const startBtn = [...document.querySelectorAll('button')].find((b) => /전투 시작/.test(b.textContent ?? ''));
            if (startBtn) startBtn.click();
          }
        }
      } catch (e) {
        rt.errors.push(String(e).slice(0, 200));
      }
      requestAnimationFrame(driver);
    };
    requestAnimationFrame(driver);
  };
});

await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
await page.getByRole('button', { name: /보스 변경/ }).click();
await page.locator('button', { hasText: '크로노' }).first().click();
await page.waitForTimeout(80);
await page.locator('button', { hasText: '무한' }).filter({ has: page.locator('span') }).first().click();
await page.waitForTimeout(60);
await page.getByRole('button', { name: /보스전 도전/ }).click();
await page.getByRole('button', { name: /전투 시작/ }).waitFor({ timeout: 10000 });
await page.addScriptTag({ content: botSource });
await page.getByRole('button', { name: /전투 시작/ }).click();
await page.waitForTimeout(100);
await page.addScriptTag({ content: `window.__rt.startDriver(${JSON.stringify({ kind: 'lookahead', reaction: 0, horizon: 18, beam: 14, cap: 24, wallWeight: 0.5 })}, ${JSON.stringify({ invulnForce: MODE === 'forced', autoRestart: MODE === 'natural' })})` });
console.log(`[${MODE}] started, real-time ${SECONDS}s...`);

const started = Date.now();
const checkpoints = [];
while ((Date.now() - started) / 1000 < SECONDS) {
  await page.waitForTimeout(5000);
  const st = await page.evaluate(() => { const rt = window.__rt; const c = rt.findScene(); return { elapsed: Math.round((performance.now() - rt.startedAt) / 1000), frames: rt.frames, runs: rt.runs.length, cur: rt.cur ? { hits: rt.cur.hits, cycle: rt.cur.cycle, stageNo: rt.cur.stageNo, hp: rt.cur.hp } : null, scene: c ? { tick: c.tick, cycle: c.cycle, stageNo: c.stageNo, overlay: c.overlay, hp: c.player.hp, bullets: c.bullets.length } : null, fps: rt.frames / Math.max(1, (performance.now() - rt.startedAt) / 1000) }; });
  checkpoints.push(st);
  process.stdout.write(`t=${st.elapsed}s frames=${st.frames} fps~${st.fps.toFixed(1)} runs=${st.runs} cur=${JSON.stringify(st.cur)} scene=${JSON.stringify(st.scene)}\n`);
}

const dump = await page.evaluate(() => {
  const rt = window.__rt;
  rt.releaseAll();
  const c = rt.findScene();
  return {
    elapsedMs: Math.round(performance.now() - rt.startedAt),
    frames: rt.frames,
    runs: rt.runs,
    cur: rt.cur,
    samples: rt.samples,
    errors: rt.errors.slice(0, 5),
    achievements: rt.ls('clocktower.achievements.v1'),
    best: rt.ls('clocktower.records.best.v1'),
    finalSnap: c ? { tick: c.tick, cycle: c.cycle, stageNo: c.stageNo, overlay: c.overlay, hp: c.player.hp, bullets: c.bullets.length, bladesArr: c.boss.blades.length } : null,
    overlayText: document.body.innerText.slice(0, 400),
  };
});
const samples = dump.samples;
const maxOf = (k) => samples.reduce((m, s) => Math.max(m, s[k] ?? 0), 0);
const minOf = (k) => samples.reduce((m, s) => Math.min(m, s[k] ?? Infinity), Infinity);
const heap = samples.map((s) => s.mem?.used).filter((v) => typeof v === 'number');
const out = {
  mode: MODE, secondsRequested: SECONDS, startedAt: new Date(started).toISOString(),
  realElapsedSec: Math.round(dump.elapsedMs / 1000),
  frames: dump.frames,
  avgFps: +(dump.frames / (dump.elapsedMs / 1000)).toFixed(1),
  runs: dump.runs,
  cur: dump.cur,
  sampleCount: samples.length,
  resource: {
    maxBullets: maxOf('bullets'), maxBladesArr: maxOf('bladesArr'), maxUnfired: maxOf('unfired'), maxParticles: maxOf('particles'), maxFloats: maxOf('floats'), maxFxWaves: maxOf('fxWaves'), maxDom: maxOf('dom'), minDom: minOf('dom'),
    heapStart: heap[0] ?? null, heapEnd: heap[heap.length - 1] ?? null, heapMax: heap.length ? Math.max(...heap) : null,
    samples: samples.filter((_, i) => i % Math.max(1, Math.floor(samples.length / 60)) === 0),
  },
  best: dump.best,
  achievements: dump.achievements,
  finalSnap: dump.finalSnap,
  overlayText: dump.overlayText,
  checkpoints,
  pageErrors: errors.slice(0, 5),
  driverErrors: dump.errors,
  dbRequests: dbRequests.slice(0, 10),
};
await writeFile(OUT, JSON.stringify(out, null, 2));
console.log(`[${MODE}] done realElapsed=${out.realElapsedSec}s frames=${out.frames} avgFps=${out.avgFps} runs=${out.runs.length} best=${JSON.stringify(out.best?.records?.map((r) => ({ ms: r.survivalMs, c: r.cycle, s: r.stage })))} maxBullets=${out.resource.maxBullets} maxBladesArr=${out.resource.maxBladesArr} heap=${out.resource.heapStart}->${out.resource.heapEnd} db=${out.dbRequests.length} errs=${out.pageErrors.length}/${out.driverErrors.length}`);
await browser.close();
server.close();
