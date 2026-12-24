/**
 * CMD-20261225-006 배포 직전 보완 ② — 크로노 아레나 캐시 실패 폴백 실동작 확인
 * (로컬 env-less dist · headless Chromium · 실제 rAF)
 *
 * 시나리오(각 새 page · 모두 크로노 불가능 진입):
 *  1) control              — 정상: 분리 캔버스(비표시) getContext 1회 · 캔버스 생성 2회(전투+캐시)
 *  2) getContext-null      — 분리 캔버스 getContext('2d') → null 주입 → paintArena('full') 폴백
 *  3) getContext-throws    — 분리 캔버스 getContext('2d') → throw 주입 → catch → 폴백
 *  4) createElement-throws — 전투 시작 후 두 번째 canvas createElement(=캐시) throw 주입 → catch → 폴백
 * 검증: 흰 화면 0(배경 픽셀·비투명) · 페이지/콘솔 오류 0 · 전투 tick 진행 · 시곗바늘 이동(프레임 변화)
 *       · 캐시 생성 재시도 반복 없음(실패 주입 후 주입 지점 호출 수 1회 고정) · 480×480 유지
 * 실행: node scripts/chronoCacheFallbackTest.mjs --dir dist --out docs/data/chrono-cache-cmd006/fallback-qa.json
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir, stat, writeFile } from 'node:fs/promises';
import { extname, join, normalize, resolve, dirname } from 'node:path';

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i += 1) {
    const k = argv[i];
    if (!k.startsWith('--')) continue;
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) args[k.slice(2)] = true;
    else { args[k.slice(2)] = next; i += 1; }
  }
  return args;
}
const args = parseArgs(process.argv);
const DIR = resolve(args.dir ?? 'dist');
const OUT = resolve(args.out ?? 'docs/data/chrono-cache-cmd006/fallback-qa.json');
const PORT = Number(process.env.QA_PORT ?? 4597);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };

const server = await new Promise((res) => {
  const s = createServer(async (req, resp) => {
    try {
      let u = (req.url ?? '/').split('?')[0];
      if (u.startsWith('/BBS/')) u = u.slice('/BBS'.length);
      const rel = normalize(decodeURIComponent(u === '/' || u === '' ? '/index.html' : u)).replace(/^\/+/, '');
      const f = join(DIR, rel);
      const st = await stat(f).catch(() => null);
      if (!st || !st.isFile()) { resp.writeHead(404, { 'content-type': 'text/plain' }); resp.end('nf'); return; }
      const d = await readFile(f);
      resp.writeHead(200, { 'content-type': MIME[extname(f)] ?? 'application/octet-stream', 'content-length': String(d.length), 'cache-control': 'no-store' });
      resp.end(d);
    } catch { resp.writeHead(500); resp.end('err'); }
  });
  s.listen(PORT, '127.0.0.1', () => res(s));
});

// 주입 스크립트: window.__fb = { variant } 를 먼저 설정한 init script로 로드된다.
function INIT(variant) {
  const fb = (window.__fb = { variant, canvasCreates: 0, detachedGetCtx: 0, connectedGetCtx: 0, cacheCanvasCreatesAfterArm: 0 });
  const nativeCreate = document.createElement.bind(document);
  document.createElement = function (tag, ...rest) {
    const isCanvas = String(tag).toLowerCase() === 'canvas';
    if (isCanvas) {
      fb.canvasCreates += 1;
      fb.events = fb.events || [];
      if (fb.events.length < 12) fb.events.push({ n: fb.canvasCreates, arm: !!window.__armThrow, has480: [...document.querySelectorAll('canvas')].some((c) => c.width === 480 && c.height === 480), at: Math.round(performance.now()) });
      if (fb.variant === 'createElement-throws' && window.__armThrow && [...document.querySelectorAll('canvas')].some((c) => c.width === 480 && c.height === 480)) {
        fb.cacheCanvasCreatesAfterArm += 1;
        if (fb.cacheCanvasCreatesAfterArm === 1) throw new Error('injected: canvas create failure');
      }
    }
    return nativeCreate(tag, ...rest);
  };
  const nativeGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    if (type === '2d') {
      if (!this.isConnected) {
        fb.detachedGetCtx += 1;
        if (fb.variant === 'getContext-null' && !window.__allowConnected) return null;
        if (fb.variant === 'getContext-throws') throw new Error('injected: getContext failure');
      } else {
        fb.connectedGetCtx += 1;
      }
    }
    return nativeGetContext.call(this, type, ...rest);
  };
  // 전투 상태(React stateRef) 읽기 — chronoCacheRegressionQa.mjs 와 동일 방식
  const classify = (c) => {
    if (!c || typeof c !== 'object') return null;
    if (Array.isArray(c.bullets) && c.boss && c.player && typeof c.tick === 'number' && Array.isArray(c.particles) && 'rampageActive' in c && !c.engine && !c.gk) return { boss: 'chrono', tick: c.tick, overlay: c.overlay, hp: c.player.hp };
    return null;
  };
  window.__fbState = () => {
    const canvas = [...document.querySelectorAll('canvas')].find((c) => c.width === 480 && c.height === 480);
    if (!canvas) return null;
    const fk = Object.keys(canvas).find((k) => k.startsWith('__reactFiber$'));
    if (!fk) return null;
    let root = canvas[fk];
    while (root.return) root = root.return;
    const stack = [root];
    let guard = 0;
    while (stack.length && guard < 4000) {
      guard += 1;
      const f = stack.pop();
      if (!f) continue;
      let hook = f.memoizedState;
      let hidx = 0;
      while (hook && hidx < 200) {
        const ms = hook.memoizedState;
        if (ms && typeof ms === 'object' && ms.current && typeof ms.current === 'object') {
          const st = classify(ms.current);
          if (st) return st;
        }
        hook = hook.next; hidx += 1;
      }
      if (f.child) stack.push(f.child);
      if (f.sibling) stack.push(f.sibling);
    }
    return null;
  };
}

const base = `http://127.0.0.1:${PORT}/BBS/`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const report = { generatedAt: new Date().toISOString(), distDir: DIR, variant: [], checks: {}, ok: false };
const results = [];

async function runVariant(variant) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 300)));
  await page.addInitScript(INIT, variant);
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 30000 });
  await sleep(150);
  await page.getByRole('button', { name: /불가능/ }).first().click();
  await sleep(100);
  // createElement-throws: '보스전 도전' 직전 무장 — 전투 <canvas>(480×480 이 아직 DOM에 없을 때)는 통과하고,
  // 그 뒤 첫 rAF에서 만들어지는 캐시 canvas(비표시 · 480×480 전투 캔버스가 이미 DOM에 있음) 생성에서 throw.
  if (variant === 'createElement-throws') await page.evaluate(() => { window.__armThrow = true; });
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  const start = page.getByRole('button', { name: /전투 시작/ }).first();
  await start.waitFor({ timeout: 20000 });
  await sleep(60);
  await start.click();
  await sleep(900);
  const st1 = await page.evaluate(() => window.__fbState());
  const snap1 = await page.evaluate(() => {
    const c = [...document.querySelectorAll('canvas')].find((x) => x.width === 480 && x.height === 480);
    if (!c) return null;
    const ctx = c.getContext('2d');
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let nonTransparent = 0;
    for (let i = 3; i < d.length; i += 4 * 13) if (d[i] > 0) nonTransparent += 1;
    const px = (x, y) => { const k = (y * c.width + x) * 4; return [d[k], d[k + 1], d[k + 2], d[k + 3]]; };
    return { dataUrl: c.toDataURL('image/png'), nonTransparent, corner: px(20, 20), center: px(240, 240), border: px(2, 2) };
  });
  await sleep(400);
  const st2 = await page.evaluate(() => window.__fbState());
  const snap2 = await page.evaluate(() => {
    const c = [...document.querySelectorAll('canvas')].find((x) => x.width === 480 && x.height === 480);
    return c ? c.toDataURL('image/png') : null;
  });
  // 추가 1.5초(약 90프레임) 후 실패 주입 지점 호출 수가 그대로인지(매 프레임 재시도 없음) 확인
  await sleep(1500);
  const st3 = await page.evaluate(() => window.__fbState());
  const fb = await page.evaluate(() => ({ ...window.__fb }));
  const canvases = await page.evaluate(() => [...document.querySelectorAll('canvas')].map((c) => ({ w: c.width, h: c.height, connected: c.isConnected })));

  const shotFile = join(dirname(OUT), `fallback-${variant}.png`);
  await mkdir(dirname(OUT), { recursive: true });
  if (snap1?.dataUrl?.startsWith('data:image/png;base64,')) {
    await writeFile(shotFile, Buffer.from(snap1.dataUrl.slice('data:image/png;base64,'.length), 'base64'));
  }
  const crypto = await import('node:crypto');
  const sha = (s) => (s ? crypto.createHash('sha256').update(s).digest('hex').slice(0, 16) : null);
  const r = {
    variant,
    state: { st1, st2, st3 },
    tickAdvanced: !!st1 && !!st3 && st3.tick > st1.tick,
    frameChanged: !!snap1 && !!snap2 && snap1.dataUrl !== snap2,
    canvas480: canvases.some((c) => c.w === 480 && c.h === 480),
    notBlank: (snap1?.nonTransparent ?? 0) > 1000,
    cornerPixel: snap1?.corner ?? null,
    centerPixel: snap1?.center ?? null,
    borderPixel: snap1?.border ?? null,
    sha1: sha(snap1?.dataUrl ?? null),
    sha2: sha(snap2 ?? null),
    fb,
    canvases,
    consoleErrors,
    pageErrors,
    shotFile: shotFile.replace(process.cwd() + '/', ''),
  };
  results.push(r);
  await context.close();
  return r;
}

try {
  for (const v of ['control', 'getContext-null', 'getContext-throws', 'createElement-throws']) {
    const r = await runVariant(v);
    console.log(`· ${v}: tick ${r.state.st1?.tick}→${r.state.st3?.tick} advanced=${r.tickAdvanced} frameChanged=${r.frameChanged} notBlank=${r.notBlank} detachedGetCtx=${r.fb.detachedGetCtx} canvasCreates=${r.fb.canvasCreates} cacheAfterArm=${r.fb.cacheCanvasCreatesAfterArm} errs=${r.pageErrors.length}/${r.consoleErrors.length}`);
    report.variant.push(r);
  }
  const by = (v) => report.variant.find((x) => x.variant === v);
  const common = (r) => r && r.tickAdvanced && r.frameChanged && r.canvas480 && r.notBlank && r.pageErrors.length === 0 && r.consoleErrors.length === 0;
  const control = by('control');
  const gnull = by('getContext-null');
  const gthrow = by('getContext-throws');
  const cthrow = by('createElement-throws');
  report.checks = {
    controlOk: common(control) && control.fb.detachedGetCtx === 1 && control.fb.canvasCreates === 3 && control.canvases.length === 1,
    getContextNullFallback: common(gnull) && gnull.fb.detachedGetCtx === 1 && gnull.canvases.length === 1,
    getContextThrowsFallback: common(gthrow) && gthrow.fb.detachedGetCtx === 1 && gthrow.canvases.length === 1,
    createElementThrowsFallback: common(cthrow) && cthrow.fb.cacheCanvasCreatesAfterArm === 1 && cthrow.fb.detachedGetCtx === 0 && cthrow.canvases.length === 1,
    noRetryLoopOnFailure: gnull.fb.detachedGetCtx === 1 && gthrow.fb.detachedGetCtx === 1 && cthrow.fb.cacheCanvasCreatesAfterArm === 1,
    noErrorsAnyVariant: report.variant.every((r) => r.pageErrors.length === 0 && r.consoleErrors.length === 0),
    noWhiteScreenAnyVariant: report.variant.every((r) => r.notBlank && r.tickAdvanced && r.frameChanged),
  };
  report.ok = Object.values(report.checks).every(Boolean);
} catch (e) {
  report.error = String(e?.stack ?? e);
} finally {
  await browser.close();
  server.close();
  report.finishedAt = new Date().toISOString();
  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(OUT, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify({ ok: report.ok, checks: report.checks, error: report.error ?? null }, null, 2));
}
