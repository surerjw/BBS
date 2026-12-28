/**
 * CMD-20261225-034 P4 — GEARKNIGHT_CACHE_QA_STALE_ASSERTION_PENDING 처리: 신규 권장 캐시 계약 하네스.
 *
 * 기존 `scripts/gearknightCacheFallbackTest.mjs`(CMD-009 · 역사 보존, 무수정)는 절대 Canvas 생성 횟수
 * (canvasCreates === 2 · detachedGetCtx === 1 · cacheCanvasCreatesAfterArm === 1)를 단정한다.
 * 현재 캐시 구조(아레나 캐시 1 + 던지는 기어 래스터 캐시 ≤8 + 반격 라벨 텍스트 캐시 ≤8/1)에서는
 * 그 절대값이 성립하지 않으므로, 이 하네스는 "캐시별 동작 계약"을 직접 검증한다.
 *
 * 검증(전부 실제 env-less 빌드 · headless Chromium · 실제 rAF · ?playtest=12 기어 나이트 무한 12사이클):
 *  A. control — 정상:
 *     A1 게임 진행(tick 증가) · 프레임 변화 · 흰 화면 아님 · 오류 0
 *     A2 캐시 생성이 프레임마다 반복되지 않음(웜업 후 연속 표본에서 생성·getContext 횟수 증가 0)
 *     A3 비표시 캔버스 총수 ≤ 계약 상한(아레나 1 + 래스터 8 + 반격 라벨 8 + 남은 시간 1 = 18)
 *     A4 캐시 종류 구분: 비표시 480×480(아레나 캐시) 존재 · 비표시 정사각 소형(던지는 기어 래스터 스프라이트) 존재
 *     A5 캐시 사용 중 렌더링 정상(480×480 · 비투명 · 프레임 변화)
 *  B. getContext-null — 비표시 캔버스 getContext('2d')가 null: 1회 실패 후 재시도 없음 · 폴백 렌더 정상 · 오류 0
 *  C. getContext-throws — 비표시 캔버스 getContext('2d') throw: 1회 실패 후 재시도 없음 · 폴백 렌더 정상 · 오류 0
 *  D. createElement-throws — 전투 캔버스 마운트 뒤 캐시용 canvas createElement가 계속 throw:
 *     생성 시도 횟수가 웜업 후 증가 0(재시도 루프 없음) · 폴백 렌더 정상 · 오류 0
 *
 * 실행 예:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers LD_LIBRARY_PATH=... \
 *   node scripts/gearknightCacheContractQa.mjs --dir .tmp-test/dist-b \
 *        --out docs/data/gearknight-rotor-visibility-cmd034/p4/cache-contract.json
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
const OUT = resolve(args.out ?? 'docs/data/gearknight-rotor-visibility-cmd034/p4/cache-contract.json');
const PORT = Number(process.env.QA_PORT ?? 4861);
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

const MAX_DETACHED_CONTRACT = 1 + 8 + 8 + 1; // 아레나 1 + 래스터 8 + 반격 라벨 8 + 남은 시간 1

function INIT(variant) {
  const fb = (window.__fb = {
    variant, armed: false,
    created: [],          // { n, battleInDom, throwing, w, h } — 캔버스는 나중에 크기가 정해지므로 ref로 보관
    detachedGetCtx: [],   // { w, h, injected }
    connectedGetCtx: 0,
    injected: { getCtxNull: 0, getCtxThrow: 0, createThrow: 0 },
  });
  const canvasRefs = [];
  const nativeCreate = document.createElement.bind(document);
  document.createElement = function (tag, ...rest) {
    const isCanvas = String(tag).toLowerCase() === 'canvas';
    if (!isCanvas) return nativeCreate(tag, ...rest);
    const battleInDom = [...document.querySelectorAll('canvas')].some((c) => c.width === 480 && c.height === 480 && c.isConnected);
    if (variant === 'createElement-throws' && fb.armed && battleInDom) {
      fb.injected.createThrow += 1;
      fb.created.push({ n: fb.created.length + 1, battleInDom, throwing: true, w: null, h: null });
      throw new Error('injected: cache canvas createElement failure');
    }
    const c = nativeCreate(tag, ...rest);
    const rec = { n: fb.created.length + 1, battleInDom, throwing: false, ref: c, w: null, h: null };
    canvasRefs.push(rec);
    fb.created.push(rec);
    return c;
  };
  const nativeGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    if (type === '2d') {
      if (!this.isConnected) {
        const w = this.width, h = this.height;
        let injected = false;
        if (variant === 'getContext-null') { fb.injected.getCtxNull += 1; injected = true; fb.detachedGetCtx.push({ w, h, injected }); return null; }
        if (variant === 'getContext-throws') { fb.injected.getCtxThrow += 1; injected = true; fb.detachedGetCtx.push({ w, h, injected }); throw new Error('injected: detached getContext failure'); }
        fb.detachedGetCtx.push({ w, h, injected });
      } else {
        fb.connectedGetCtx += 1;
      }
    }
    return nativeGetContext.call(this, type, ...rest);
  };
  const classify = (c) => {
    if (!c || typeof c !== 'object') return null;
    if (c.gk && c.player && Array.isArray(c.particles) && 'enhancedSlash' in c) return { boss: 'gearknight', tick: c.tick, overlay: c.overlay, hp: c.playerHp };
    return null;
  };
  window.__fbState = () => {
    const canvas = [...document.querySelectorAll('canvas')].find((c) => c.width === 480 && c.height === 480);
    if (!canvas) return null;
    const fk = Object.keys(canvas).find((k) => k.startsWith('__reactFiber$'));
    if (!fk) return null;
    let root = canvas[fk];
    while (root.return) root = root.return;
    const stack = [root]; let guard = 0;
    while (stack.length && guard < 4000) {
      guard += 1;
      const f = stack.pop(); if (!f) continue;
      let hook = f.memoizedState; let hidx = 0;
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
  /** 현재까지 만들어진 캔버스를 크기·연결 여부로 분류해 스냅샷. */
  window.__fbSnap = () => {
    const created = canvasRefs.map((r) => ({
      n: r.n, battleInDom: r.battleInDom, throwing: r.throwing,
      w: r.ref.width, h: r.ref.height, connected: r.ref.isConnected,
    }));
    const detached = created.filter((c) => !c.connected);
    const sizeKey = (c) => `${c.w}x${c.h}`;
    const bySize = {};
    for (const c of detached) bySize[sizeKey(c)] = (bySize[sizeKey(c)] ?? 0) + 1;
    return {
      createdCount: created.length,
      detachedCount: detached.length,
      bySize,
      detachedList: detached.map((c) => ({ w: c.w, h: c.h })),
      connected480: created.filter((c) => c.connected && c.w === 480 && c.h === 480).length,
      arenaCache480: detached.filter((c) => c.w === 480 && c.h === 480).length,
      smallSquareDetached: detached.filter((c) => c.w === c.h && c.w < 480 && c.w > 0).length,
      detachedGetCtxCount: fb.detachedGetCtx.length,
      detachedGetCtx: fb.detachedGetCtx.slice(0, 24),
      connectedGetCtx: fb.connectedGetCtx,
      injected: { ...fb.injected },
      throwingCanvasCreates: created.filter((c) => c.throwing).length,
    };
  };
}

const base = `http://127.0.0.1:${PORT}/BBS/`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const report = { generatedAt: new Date().toISOString(), cmd: 'CMD-20261225-034 P4', distDir: DIR, method: '실제 env-less 빌드 · headless Chromium · 실제 rAF · ?playtest=12 (기어 나이트 무한 12사이클) · 절대 생성 횟수 단정 없음(계약 기반)', variants: [], checks: {}, ok: false };
const results = [];

async function runVariant(variant) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const consoleErrors = []; const pageErrors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !/Supabase/.test(m.text())) consoleErrors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 300)));
  await page.addInitScript(INIT, variant);
  await page.goto(`${base}?playtest=12`, { waitUntil: 'domcontentloaded' });
  const start = page.getByRole('button', { name: '전투 시작' }).first();
  await start.waitFor({ timeout: 30000 });
  await sleep(150);
  if (variant === 'createElement-throws') await page.evaluate(() => { window.__fb.armed = true; });
  await start.click();
  await sleep(900);
  const st1 = await page.evaluate(() => window.__fbState());
  const snap1 = await page.evaluate(() => window.__fbSnap());
  const px1 = await page.evaluate(() => {
    const c = [...document.querySelectorAll('canvas')].find((x) => x.width === 480 && x.height === 480 && x.isConnected);
    if (!c) return null;
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let non = 0; for (let i = 3; i < d.length; i += 4 * 13) if (d[i] > 0) non += 1;
    return { dataUrl: c.toDataURL('image/png'), nonTransparent: non };
  });
  await sleep(500);
  const st2 = await page.evaluate(() => window.__fbState());
  const snap2 = await page.evaluate(() => window.__fbSnap());
  const px2 = await page.evaluate(() => {
    const c = [...document.querySelectorAll('canvas')].find((x) => x.width === 480 && x.height === 480 && x.isConnected);
    return c ? c.toDataURL('image/png') : null;
  });
  await sleep(500);
  const snap3 = await page.evaluate(() => window.__fbSnap());
  await sleep(1000);
  const st4 = await page.evaluate(() => window.__fbState());
  const snap4 = await page.evaluate(() => window.__fbSnap());

  const crypto = await import('node:crypto');
  const sha = (s) => (s ? crypto.createHash('sha256').update(s).digest('hex').slice(0, 16) : null);
  const r = {
    variant,
    state: { st1, st2, st4 },
    tickAdvanced: !!st1 && !!st4 && st4.tick > st1.tick,
    frameChanged: !!px1 && !!px2 && px1.dataUrl !== px2,
    canvas480: snap4.connected480 === 1,
    notBlank: (px1?.nonTransparent ?? 0) > 1000,
    sha1: sha(px1?.dataUrl ?? null), sha2: sha(px2),
    snap1: { ...snap1, detachedList: undefined, detachedGetCtx: undefined },
    snap2: { ...snap2, detachedList: undefined, detachedGetCtx: undefined },
    snap3: { ...snap3, detachedList: undefined, detachedGetCtx: undefined },
    snap4: { ...snap4, detachedGetCtx: undefined },
    growthAfterWarmup: {
      created: [snap4.createdCount - snap1.createdCount, snap4.createdCount - snap3.createdCount],
      detachedGetCtx: [snap4.detachedGetCtxCount - snap1.detachedGetCtxCount, snap4.detachedGetCtxCount - snap3.detachedGetCtxCount],
      injected: {
        getCtxNull: [snap4.injected.getCtxNull - snap1.injected.getCtxNull, snap4.injected.getCtxNull - snap3.injected.getCtxNull],
        getCtxThrow: [snap4.injected.getCtxThrow - snap1.injected.getCtxThrow, snap4.injected.getCtxThrow - snap3.injected.getCtxThrow],
        createThrow: [snap4.injected.createThrow - snap1.injected.createThrow, snap4.injected.createThrow - snap3.injected.createThrow],
      },
      throwingCreates: [snap4.throwingCanvasCreates - snap1.throwingCanvasCreates, snap4.throwingCanvasCreates - snap3.throwingCanvasCreates],
    },
    consoleErrors, pageErrors,
  };
  results.push(r);
  await context.close();
  return r;
}

try {
  for (const v of ['control', 'getContext-null', 'getContext-throws', 'createElement-throws']) {
    const r = await runVariant(v);
    console.log(`· ${v}: tick ${r.state.st1?.tick}→${r.state.st4?.tick} adv=${r.tickAdvanced} frameChanged=${r.frameChanged} notBlank=${r.notBlank} created=${r.snap4.createdCount} detached=${r.snap4.detachedCount} bySize=${JSON.stringify(r.snap4.bySize)} detGetCtx=${r.snap4.detachedGetCtxCount} inj=${JSON.stringify(r.snap4.injected)} growth=${JSON.stringify(r.growthAfterWarmup)} errs=${r.pageErrors.length}/${r.consoleErrors.length}`);
    report.variants.push(r);
  }
  const by = (v) => report.variants.find((x) => x.variant === v);
  const c = by('control'); const gn = by('getContext-null'); const gt = by('getContext-throws'); const ct = by('createElement-throws');
  const renderOk = (r) => !!r && r.tickAdvanced && r.frameChanged && r.canvas480 && r.notBlank && r.pageErrors.length === 0 && r.consoleErrors.length === 0;
  report.checks = {
    A1_controlRenderOk: renderOk(c),
    A2_controlNoRepeatedCacheCreation: c.growthAfterWarmup.created[1] === 0 && c.growthAfterWarmup.detachedGetCtx[1] === 0,
    A3_detachedCanvasWithinContractBound: c.snap4.detachedCount <= MAX_DETACHED_CONTRACT,
    A4_cacheKindsSeparated: c.snap4.arenaCache480 >= 1 && c.snap4.smallSquareDetached >= 1,
    A5_controlStats: { createdCount: c.snap4.createdCount, detachedCount: c.snap4.detachedCount, bySize: c.snap4.bySize, bound: MAX_DETACHED_CONTRACT },
    B1_getContextNullFallbackRender: renderOk(gn),
    B2_getContextNullNoRetry: gn.growthAfterWarmup.injected.getCtxNull[1] === 0 && gn.growthAfterWarmup.created[1] === 0,
    C1_getContextThrowsFallbackRender: renderOk(gt),
    C2_getContextThrowsNoRetry: gt.growthAfterWarmup.injected.getCtxThrow[1] === 0 && gt.growthAfterWarmup.created[1] === 0,
    D1_createElementThrowsFallbackRender: renderOk(ct),
    D2_createElementThrowsNoRetry: ct.growthAfterWarmup.throwingCreates[1] === 0 && ct.growthAfterWarmup.injected.createThrow[1] === 0,
    noErrorsAnyVariant: report.variants.every((r) => r.pageErrors.length === 0 && r.consoleErrors.length === 0),
    noWhiteScreenAnyVariant: report.variants.every((r) => r.notBlank && r.tickAdvanced && r.frameChanged && r.canvas480),
  };
  const boolChecks = ['A1_controlRenderOk', 'A2_controlNoRepeatedCacheCreation', 'A3_detachedCanvasWithinContractBound', 'A4_cacheKindsSeparated', 'B1_getContextNullFallbackRender', 'B2_getContextNullNoRetry', 'C1_getContextThrowsFallbackRender', 'C2_getContextThrowsNoRetry', 'D1_createElementThrowsFallbackRender', 'D2_createElementThrowsNoRetry', 'noErrorsAnyVariant', 'noWhiteScreenAnyVariant'];
  report.ok = boolChecks.every((k) => report.checks[k] === true);
} catch (e) {
  report.error = String(e?.stack ?? e);
} finally {
  await browser.close();
  server.close();
  report.finishedAt = new Date().toISOString();
  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(OUT, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify({ ok: report.ok, checks: Object.fromEntries(Object.entries(report.checks).map(([k, v]) => [k, typeof v === 'boolean' ? v : 'stats'])) , error: report.error ?? null }));
}
