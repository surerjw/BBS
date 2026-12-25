/**
 * CMD-20261225-013 P0 — 실게임 4보스 반격 창에서 drawCounterTiming 라벨 호출자의 Canvas 상태 기록.
 *
 * 목적: ③ "호출자 Canvas 변환·투명도·합성 설정 유지"의 실제 게임 호출 경로 확인
 *   — 실제 release 빌드(dist)에서 라벨이 fillText(폴백 포함) 또는 스프라이트 drawImage로 그려질 때
 *     ctx.globalAlpha · globalCompositeOperation · getTransform() 을 기록한다.
 *   — 4보스 호출부는 `ctx.save(); ctx.translate(shake.x, shake.y)` 뒤 drawCounterTiming을 부른다(화면 흔들림 중엔 비항등 → 폴백).
 *
 * 실행:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers LD_LIBRARY_PATH=... \
 *   node scripts/counterUiCallerStateProbe013.mjs --dist dist --out docs/data/beta-636/release/caller-state-probe.json
 */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const args = {};
for (let i = 2; i < process.argv.length; i += 1) {
  const k = process.argv[i]; if (!k.startsWith('--')) continue;
  const next = process.argv[i + 1];
  if (next === undefined || next.startsWith('--')) args[k.slice(2)] = true; else { args[k.slice(2)] = next; i += 1; }
}
const DIST = path.resolve(args.dist ?? 'dist');
const OUT = path.resolve(args.out ?? 'docs/data/beta-636/release/caller-state-probe.json');
fs.mkdirSync(path.dirname(OUT), { recursive: true });
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
const server = http.createServer((req, res) => {
  let u = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (u.startsWith('/BBS/')) u = u.slice(5); if (!u || u === '/') u = 'index.html';
  const f = path.join(DIST, path.normalize(u));
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] ?? 'application/octet-stream' }); res.end(fs.readFileSync(f));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const URL0 = `http://127.0.0.1:${server.address().port}/BBS/`;

const INIT = () => {
  window.__calls = [];
  const proto = CanvasRenderingContext2D.prototype;
  const origFT = proto.fillText;
  proto.fillText = function (text, x, y, ...rest) {
    if (text === '반격 타이밍' || text === '지금이다!') {
      const m = this.getTransform();
      window.__calls.push({ kind: 'fillText', text, alpha: this.globalAlpha, comp: this.globalCompositeOperation, m: [m.a, m.b, m.c, m.d, m.e, m.f], offscreenBuild: this.canvas?.width === 480 && this.canvas?.height === 480 && !this.canvas?.isConnected });
    }
    return origFT.call(this, text, x, y, ...rest);
  };
  const origDI = proto.drawImage;
  proto.drawImage = function (src, ...rest) {
    try {
      if (src && src.tagName === 'CANVAS' && !src.isConnected && src.width >= 60 && src.width <= 140 && src.height >= 20 && src.height <= 80) {
        const m = this.getTransform();
        window.__calls.push({ kind: 'drawImage', sprite: [src.width, src.height], alpha: this.globalAlpha, comp: this.globalCompositeOperation, m: [m.a, m.b, m.c, m.d, m.e, m.f] });
      }
    } catch { /* noop */ }
    return origDI.call(this, src, ...rest);
  };
  const classify = (c) => {
    if (!c || typeof c !== 'object') return null;
    if (Array.isArray(c.bullets) && c.boss && c.player && typeof c.tick === 'number' && Array.isArray(c.particles) && 'rampageActive' in c && !c.engine && !c.gk) return { boss: 'chrono', tick: c.tick, overlay: c.overlay, ct: c.counterTimer };
    if (c.gk && c.player && Array.isArray(c.particles) && 'enhancedSlash' in c) return { boss: 'gearknight', tick: c.tick, overlay: c.overlay, ct: c.counterTimer };
    if (c.engine && c.player && Array.isArray(c.patterns)) return { boss: 'void', tick: c.tick, overlay: c.overlay, ct: c.counterTimer };
    if (c.program && typeof c.clock === 'number' && Array.isArray(c.particles) && !c.boss && !c.engine && !c.gk) return { boss: 'mirror', tick: c.tick, overlay: c.overlay, ct: c.counterTimer };
    return null;
  };
  window.__state = () => {
    const canvas = [...document.querySelectorAll('canvas')].find((x) => x.width === 480 && x.height === 480);
    if (!canvas) return null;
    const fk = Object.keys(canvas).find((k) => k.startsWith('__reactFiber$')); if (!fk) return null;
    let root = canvas[fk]; while (root.return) root = root.return;
    const stack = [root]; let guard = 0;
    while (stack.length && guard < 4000) {
      guard += 1; const f = stack.pop(); if (!f) continue;
      let hook = f.memoizedState; let hidx = 0;
      while (hook && hidx < 200) {
        const ms = hook.memoizedState;
        if (ms && typeof ms === 'object' && ms.current && typeof ms.current === 'object') {
          const st = classify(ms.current);
          if (st) {
            if (st.boss === 'mirror') { const r = window.__mirrorBattle?.read?.(); if (r) return { ...st, overlay: r.overlay, ct: ms.current.counterTimer }; }
            return st;
          }
        }
        hook = hook.next; hidx += 1;
      }
      if (f.child) stack.push(f.child); if (f.sibling) stack.push(f.sibling);
    }
    return null;
  };
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = { generatedAt: new Date().toISOString(), dist: DIST, bosses: {}, checks: [] };
let passed = 0; let failed = 0;
function check(name, ok, detail) { if (ok) passed += 1; else failed += 1; report.checks.push({ name, ok, ...(detail === undefined ? {} : { detail }) }); console.log(`${ok ? '✓' : '✗'} ${name}${ok ? '' : ` — ${JSON.stringify(detail).slice(0, 240)}`}`); }

const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await context.addInitScript(INIT);
const page = await context.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));

async function gotoTitle() { await page.goto(URL0, { waitUntil: 'domcontentloaded' }); await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 30000 }); await sleep(150); }
async function startBattle(name) {
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await page.getByText('보스 선택').waitFor({ timeout: 10000 });
  const card = page.locator('button', { hasText: name }).first(); await card.scrollIntoViewIfNeeded(); await card.click(); await sleep(80);
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  const start = page.getByRole('button', { name: /전투 시작/ }).first(); await start.waitFor({ timeout: 15000 }); await sleep(60); await start.click(); await sleep(50);
}
async function startMirrorPractice() {
  await page.getByRole('button', { name: /패턴 연습/ }).click();
  await page.getByRole('heading', { name: '패턴 연습' }).waitFor({ timeout: 10000 });
  await page.getByRole('button', { name: '미러', exact: true }).click(); await sleep(80);
  await page.getByRole('button', { name: /반격 타이밍만 연습/ }).click(); await sleep(60);
  await page.getByRole('button', { name: /기본형/ }).first().click();
  const start = page.getByRole('button', { name: /연습 시작|전투 시작/ }).first(); await start.waitFor({ timeout: 15000 }); await sleep(60); await start.click(); await sleep(50);
}

for (const boss of ['chrono', 'gearknight', 'void', 'mirror']) {
  await gotoTitle();
  const t0 = Date.now();
  if (boss === 'mirror') await startMirrorPractice(); else await startBattle({ chrono: '크로노', gearknight: '기어 나이트', void: '보이드' }[boss]);
  let reached = null;
  while (Date.now() - t0 < 90000) {
    const st = await page.evaluate(() => window.__state());
    if (st && st.overlay === 'playerTurn') { reached = { ms: Date.now() - t0, state: st }; break; }
    await sleep(30);
  }
  let calls = [];
  if (reached) {
    await page.evaluate(() => { window.__calls.length = 0; });
    // 반격 창 전체(약 4.5초) 동안 라벨 호출 기록 — normal('반격 타이밍') + perfect('지금이다!')
    const end = Date.now() + 5200;
    while (Date.now() < end) {
      const st = await page.evaluate(() => window.__state());
      if (st && st.overlay !== 'playerTurn') break;
      await sleep(50);
    }
    calls = await page.evaluate(() => window.__calls);
  }
  const mainCalls = calls.filter((c) => !c.offscreenBuild);
  const uniq = {};
  for (const c of mainCalls) { const k = c.kind === 'drawImage' ? `drawImage:${c.sprite.join('x')}:a${c.alpha}:${c.comp}:${c.m.join(',')}` : `fillText:${c.text}:a${c.alpha}:${c.comp}:${c.m.join(',')}`; uniq[k] = (uniq[k] ?? 0) + 1; }
  report.bosses[boss] = { reached, totalCalls: calls.length, mainCalls: mainCalls.length, offscreenBuildCalls: calls.length - mainCalls.length, unique: uniq };
  check(`${boss}: 반격 창 도달(${reached ? reached.ms + 'ms' : '실패'}) · 메인 라벨 호출 ${mainCalls.length}회 · 전부 alpha 1·source-over·항등 변환`, !!reached && mainCalls.length > 0 && mainCalls.every((c) => c.alpha === 1 && c.comp === 'source-over' && c.m.join(',') === '1,0,0,1,0,0'), { mainCalls: mainCalls.length, unique: uniq });
  await page.goto('about:blank');
}
report.errors = errors;
check('콘솔·페이지 오류 0', errors.length === 0, errors.slice(0, 5));
report.passed = passed; report.failed = failed;
fs.writeFileSync(OUT, `${JSON.stringify(report, null, 2)}\n`);
await browser.close(); server.close();
console.log(`\n${failed === 0 ? '✓' : '✗'} caller-state probe ${passed} / ${failed}`);
