/**
 * P0-1 Vercel 흰 화면 로컬 수정 후보 검증 (2026-12-22, CMD-20261222-001).
 * 실행(빌드 산출물 dist + env 변형 빌드 필요):
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   QA_OUT=docs/data/p01-vercel-20261222 QA_VALID_DIST=/path/valid QA_INVALID_DIST=/path/invalid \
 *   node scripts/vercelRewriteQa.mjs
 *
 * 1) 두 호스팅 모형을 빌드 산출물(dist)로 로컬 재현한다.
 *    - vercel: 루트 정적 서빙 + 루트 vercel.json rewrites(/BBS/(.*) → /$1) 적용
 *    - pages : /BBS/ 하위 경로 정적 서빙(GitHub Pages)
 *    HTML이 참조하는 JS/CSS·이미지·BGM, 쿼리 문자열, 캐시 없는 새로고침, MIME, 실제 게임 진입을 확인한다.
 * 2) Supabase 환경변수 변형(누락·dummy 유효·무효)을 로컬 빌드로 확인한다(네트워크 차단, 실제 키/운영 DB 무접촉).
 * 로컬 모형 결과는 실제 Vercel 배포 검증을 대신하지 않는다.
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const OUT = process.env.QA_OUT ?? join('docs', 'data', 'p01-vercel-20261222');
const DIST = join(process.cwd(), 'dist');
const VALID = process.env.QA_VALID_DIST ?? '';
const INVALID = process.env.QA_INVALID_DIST ?? '';
const PORT = Number(process.env.QA_PORT ?? 4310);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };

// 루트 vercel.json의 rewrites를 그대로 읽어 로컬 모형에 적용한다.
const vercelJson = JSON.parse(readFileSync(join(process.cwd(), 'vercel.json'), 'utf8'));
const rewrites = (vercelJson.rewrites ?? []).map((r) => {
  const m = r.source.match(/^\/(.*)\(\.\*\)$/);
  return m ? { prefix: `/${m[1]}`, destination: r.destination } : null;
}).filter(Boolean);

function rewriteVercel(url) {
  for (const r of rewrites) {
    if (url.startsWith(r.prefix)) {
      const rest = url.slice(r.prefix.length);
      return r.destination.replace('$1', rest);
    }
  }
  return url;
}

function startServer(root, mode) {
  const server = createServer((req, res) => {
    let url = (req.url ?? '/').split('?')[0];
    if (mode === 'vercel') {
      url = rewriteVercel(url);
    } else {
      if (!url.startsWith('/BBS/')) { res.writeHead(404); res.end('not found'); return; }
      url = url.slice('/BBS'.length);
    }
    const rel = normalize(decodeURIComponent(url === '/' || url === '' ? '/index.html' : url)).replace(/^\/+/, '');
    const file = join(root, rel);
    readFile(file).then((data) => {
      res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
      res.end(data);
    }).catch(() => {
      if (extname(file)) { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('not found'); return; }
      readFile(join(root, 'index.html')).then((d) => { res.writeHead(200, { 'content-type': MIME['.html'] }); res.end(d); })
        .catch(() => { res.writeHead(404); res.end('nf'); });
    });
  });
  return new Promise((resolve) => server.listen(PORT, '127.0.0.1', () => resolve(server)));
}

const report = { startedAt: new Date().toISOString(), models: {}, envVariants: [] };
const browser = await chromium.launch({ headless: true });
mkdirSync(OUT, { recursive: true });

function mimeOk(url, ct) {
  if (url.endsWith('.js')) return /javascript/.test(ct);
  if (url.endsWith('.css')) return /text\/css/.test(ct);
  if (url.endsWith('.mp3')) return /audio\/mpeg/.test(ct);
  if (url.endsWith('.png')) return /image\/png/.test(ct);
  if (url.endsWith('.svg')) return /image\/svg\+xml/.test(ct);
  if (url.endsWith('.html') || url.endsWith('/')) return /text\/html/.test(ct);
  return true;
}

async function testModel(mode) {
  const server = await startServer(DIST, mode);
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const responses = [];
  const consoleErrors = [];
  const pageErrors = [];
  page.on('response', (res) => {
    const u = res.url();
    if (u.startsWith(`http://127.0.0.1:${PORT}/`)) responses.push({ url: new URL(u).pathname, status: res.status(), contentType: res.headers()['content-type'] ?? '' });
  });
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => pageErrors.push(String(e)));

  const baseUrl = mode === 'vercel' ? `http://127.0.0.1:${PORT}/` : `http://127.0.0.1:${PORT}/BBS/`;
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  const titleText = await page.locator('body').innerText();
  const html = await (await page.request.get(baseUrl)).text();
  const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]).filter((u) => /\.(js|css|png|svg|mp3)/.test(u));
  const refChecks = [];
  for (const ref of refs) {
    const abs = new URL(ref, baseUrl).toString();
    const res = await page.request.get(abs);
    const ct = res.headers()['content-type'] ?? '';
    refChecks.push({ ref, status: res.status(), contentType: ct, mimeOk: mimeOk(ref, ct) });
  }

  // 쿼리 문자열 포함 자산 요청(rewrite가 쿼리를 유지하는지)
  const assetRef = refs.find((r) => r.endsWith('.js'));
  const cssRef = refs.find((r) => r.endsWith('.css'));
  const qChecks = [];
  for (const ref of [assetRef, cssRef].filter(Boolean)) {
    const abs = new URL(ref, baseUrl).toString();
    const q = await page.evaluate(async (u) => { const r = await fetch(`${u}?v=qa123`, { cache: 'no-store' }); return { status: r.status, ct: r.headers.get('content-type') ?? '', len: (await r.arrayBuffer()).byteLength }; }, abs);
    qChecks.push({ ref, ...q, mimeOk: mimeOk(ref, q.ct) });
  }
  // 이미지·BGM 정적 자산(앱이 실제로 쓰는 /BBS/ 경로)
  const staticChecks = [];
  for (const p of ['/BBS/og-image.png', '/BBS/audio/title.mp3', '/BBS/audio/mirror.mp3', '/BBS/favicon.svg']) {
    const res = await page.request.get(`http://127.0.0.1:${PORT}${p}`);
    const ct = res.headers()['content-type'] ?? '';
    staticChecks.push({ path: p, status: res.status(), contentType: ct, mimeOk: mimeOk(p, ct) });
  }

  // 타이틀 조작(첫 제스처) → title.mp3 요청 확인. 보스 선택 화면에서 현재 보스를 다시 골라 메인으로 돌아온다.
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await page.locator('button', { hasText: '선택된 보스' }).first().click();
  await page.waitForTimeout(700);
  // 보스전 도전 → 전투 시작까지 실제 게임 진입
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 10000 });
  await page.getByRole('button', { name: '전투 시작' }).click();
  await page.waitForTimeout(900);
  const battleText = (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 160);
  await page.screenshot({ path: join(OUT, `${mode}-battle.png`) });

  // 캐시 없는 새로고침
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  const reloadOk = (await page.locator('body').innerText()).includes('CLOCK TOWER') || (await page.locator('body').innerText()).includes('Clock Tower');

  const failed = responses.filter((r) => r.status >= 400);
  const badMime = responses.filter((r) => (r.url.endsWith('.js') || r.url.endsWith('.css')) && !mimeOk(r.url, r.contentType));
  const audioOk = responses.some((r) => r.url.endsWith('/audio/title.mp3') && r.status === 200 && /audio\/mpeg/.test(r.contentType));

  const result = {
    mode,
    baseUrl,
    titleHasBeta610: titleText.includes('Beta 6.1.0'),
    refChecks,
    qChecks,
    staticChecks,
    audioOk,
    audioRequests: responses.filter((r) => r.url.includes('/audio/')),
    battleText,
    reloadOk,
    failedResponses: failed,
    badMime,
    consoleErrors,
    pageErrors,
    responseCount: responses.length,
  };
  await context.close();
  server.close();
  return result;
}

report.models.vercel = await testModel('vercel');
report.models.pages = await testModel('pages');

// ── Supabase env 변형: 로컬 빌드별 (누락=dist, 유효=dummy, 무효=not-a-url) ─────
async function testEnv(label, root, expectRequests) {
  const server = await startServer(root, 'vercel');
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  const supaReqs = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  page.on('request', (r) => { if (r.url().includes('supabase.co')) supaReqs.push(`${r.method()} ${r.url().slice(0, 120)}`); });
  await page.route('**/*supabase.co/**', (route) => route.abort()); // 실제 네트워크 차단(운영 DB 무접촉)
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(500);
  const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
  const res = {
    label,
    appVisible: text.includes('CLOCK TOWER') && text.includes('보스 변경'),
    recordErrorShown: text.includes('기록을 불러올 수 없습니다'),
    recordErrorDetail: (text.match(/오류 상세:[^최]*/) ?? [''])[0].trim().slice(0, 140),
    supabaseRequests: supaReqs,
    consoleErrors,
    pageErrors,
  };
  await context.close();
  server.close();
  return res;
}

report.envVariants.push(await testEnv('missing(누락)', DIST));
if (VALID) report.envVariants.push(await testEnv('valid(dummy)', VALID));
if (INVALID) report.envVariants.push(await testEnv('invalid(not-a-url)', INVALID));

writeFileSync(join(OUT, 'result.json'), JSON.stringify(report, null, 2));
await browser.close();

// ── 합격 판정 ────────────────────────────────────────────────────────────────
let failed = 0;
for (const [mode, r] of Object.entries(report.models)) {
  const checks = [
    ['타이틀 Beta 6.1.0', r.titleHasBeta610],
    ['HTML 참조 자산 전부 200·MIME 정상', r.refChecks.length > 0 && r.refChecks.every((c) => c.status === 200 && c.mimeOk)],
    ['쿼리 문자열 자산 200·MIME 정상', r.qChecks.length > 0 && r.qChecks.every((c) => c.status === 200 && c.mimeOk)],
    ['이미지·BGM 정적 자산 200·MIME 정상', r.staticChecks.length === 4 && r.staticChecks.every((c) => c.status === 200 && c.mimeOk)],
    ['title.mp3 200·audio/mpeg', r.audioOk],
    ['실제 게임 진입', r.battleText.length > 0],
    ['캐시 없는 새로고침 정상', r.reloadOk],
    ['예상 외 404·오류 응답 0', r.failedResponses.length === 0],
    ['JS/CSS MIME 오류 0(HTML 응답 아님)', r.badMime.length === 0],
    ['콘솔 오류 0', r.consoleErrors.length === 0],
    ['페이지 오류 0', r.pageErrors.length === 0],
  ];
  for (const [name, ok] of checks) { if (!ok) { failed += 1; console.error(`✗ [${mode}] ${name}`, JSON.stringify(r).slice(0, 400)); } }
  console.log(`${failed === 0 ? '✓' : '·'} [${mode}] refs=${r.refChecks.length} q=${r.qChecks.length} audio=${r.audioOk} reload=${r.reloadOk} failed=${r.failedResponses.length} console=${r.consoleErrors.length}`);
}
for (const e of report.envVariants) {
  const checks = [['앱 표시(흰 화면 아님)', e.appVisible], ['기록 오류 안내 표시', e.recordErrorShown], ['페이지 오류 0', e.pageErrors.length === 0]];
  if (e.label === 'invalid(not-a-url)') checks.push(['무효 env에서도 콘솔 오류 0', e.consoleErrors.length === 0]);
  if (e.label === 'missing(누락)') checks.push(['누락 시 Supabase 요청 0', e.supabaseRequests.length === 0]);
  for (const [name, ok] of checks) { if (!ok) { failed += 1; console.error(`✗ [env ${e.label}] ${name}`, JSON.stringify(e).slice(0, 300)); } }
  console.log(`${e.appVisible && e.recordErrorShown && e.pageErrors.length === 0 ? '✓' : '·'} [env ${e.label}] app=${e.appVisible} errorShown=${e.recordErrorShown} supaReq=${e.supabaseRequests.length} console=${e.consoleErrors.length} pageerr=${e.pageErrors.length}`);
}
if (failed > 0) process.exit(1);
console.log('✓ vercelRewriteQa 통과');
