/**
 * CMD-20261224-013 비회귀 — 미러 일반·불가능·무한·연습(C1 기본형) 진입 스모크.
 *
 * 실행: PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/portraitOpt013MirrorModesQa.mjs
 * 출력: docs/data/portrait-opt-cmd013/mirror-modes/result.json (+ 스크린숏)
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir, stat, writeFile } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';

const DIR = resolve('dist');
const OUT = resolve('docs', 'data', 'portrait-opt-cmd013', 'mirror-modes');
const PORT = Number(process.env.QA_PORT ?? 4593);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
const server = createServer(async (req, res) => {
  try {
    let u = (req.url ?? '/').split('?')[0];
    if (u.startsWith('/BBS/')) u = u.slice('/BBS'.length);
    const rel = normalize(decodeURIComponent(u === '/' || u === '' ? '/index.html' : u)).replace(/^\/+/, '');
    const f = join(DIR, rel);
    const st = await stat(f).catch(() => null);
    if (!st || !st.isFile()) { res.writeHead(404); res.end('nf'); return; }
    const d = await readFile(f);
    res.writeHead(200, { 'content-type': MIME[extname(f)] ?? 'application/octet-stream', 'content-length': String(d.length), 'cache-control': 'no-store' });
    res.end(d);
  } catch { res.writeHead(500); res.end('err'); }
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

const INIT = () => {
  let __a = 0x9e3779b9 >>> 0;
  Math.random = () => { __a = (__a + 0x6d2b79f5) >>> 0; let t = __a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const vt = { hz: 60, vt: 1000, nextId: 1, q: new Map(), errors: [] };
  window.__vt = vt;
  window.requestAnimationFrame = (cb) => { const id = vt.nextId++; vt.q.set(id, cb); return id; };
  window.cancelAnimationFrame = (id) => vt.q.delete(id);
  vt.pump = (n) => { for (let i = 0; i < n; i += 1) { vt.vt += 1000 / vt.hz; const cbs = [...vt.q.values()]; vt.q.clear(); for (const cb of cbs) { try { cb(vt.vt); } catch (e) { vt.errors.push(String(e)); } } } };
};
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const report = { generatedAt: new Date().toISOString(), mode: 'local dist /BBS/ · virtual rAF 60Hz · read-only', cases: [], consoleErrors: [], pageErrors: [], failedRequests: [], dbRequests: [], dbWrites: [] };

async function newPage() {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => report.pageErrors.push(String(e).slice(0, 300)));
  page.on('request', (req) => {
    const url = req.url();
    if (url.includes('/rest/v1/')) {
      report.dbRequests.push(`${req.method()} ${url.split('/rest/v1/')[1]?.slice(0, 80)}`);
      if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method())) report.dbWrites.push(`${req.method()} ${url}`);
    }
  });
  page.on('response', (res) => { if (res.status() >= 400 && !res.url().endsWith('favicon.svg')) report.failedRequests.push(`${res.request().method()} ${res.url()} -> ${res.status()}`); });
  await page.addInitScript(INIT);
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'load' });
  await page.getByText('보스 변경').waitFor({ timeout: 20000 });
  return { context, page };
}
async function leaveWithoutRecord(page) {
  await page.getByRole('button', { name: '타이틀로' }).first().click();
  const armed = page.getByRole('button', { name: '기록 없이 나가기' });
  if (await armed.count()) await armed.first().click();
  await page.getByText('보스 변경', { exact: false }).first().waitFor({ timeout: 15000 });
}
async function pumpBattle(page, frames) {
  await page.evaluate(async (n) => { for (let i = 0; i < n; i += 1) { window.__vt.pump(1); await new Promise((r) => setTimeout(r, 0)); } }, frames);
}
async function checkBattleCanvas(page) {
  return page.evaluate(() => {
    const c = [...document.querySelectorAll('canvas')].find((x) => x.width === 480 && x.height === 480);
    if (!c) return { ok: false };
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let nonZero = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 0) nonZero += 1;
    return { ok: nonZero > 0, nonZeroPixels: nonZero };
  });
}

for (const c of [
  { key: 'normal', difficulty: '보통' },
  { key: 'impossible', difficulty: '불가능' },
  { key: 'endless', difficulty: '무한' },
]) {
  const { context, page } = await newPage();
  try {
    await page.getByRole('button', { name: /보스 변경/ }).click();
    await page.getByRole('button', { name: /미러/ }).first().click();
    await page.waitForFunction(() => !document.body.innerText.includes('BOSS SELECT'));
    if (c.key !== 'normal') {
      await page.locator('button', { hasText: c.difficulty }).first().click();
      await page.waitForTimeout(80);
    }
    await page.getByRole('button', { name: /보스전 도전/ }).first().click();
    await page.getByRole('button', { name: '전투 시작' }).first().waitFor({ state: 'visible', timeout: 15000 });
    await page.getByRole('button', { name: '전투 시작' }).first().click();
    await pumpBattle(page, 60);
    const read = await page.evaluate(() => (window.__mirrorBattle ? window.__mirrorBattle.read() : null));
    const canvas = await checkBattleCanvas(page);
    const shot = join(OUT, `mirror-${c.key}-f60.png`);
    await page.screenshot({ path: shot });
    report.cases.push({ mode: c.key, difficulty: c.difficulty, entered: true, clock: read?.clock ?? null, hp: read?.hp ?? null, overlay: read?.overlay ?? null, canvas, shot: shot.replace(resolve('.') + '/', '') });
    await leaveWithoutRecord(page);
  } catch (e) {
    report.cases.push({ mode: c.key, difficulty: c.difficulty, entered: false, error: String(e).slice(0, 300) });
  }
  await context.close();
}

// 연습 — 미러 C1 기본형
{
  const { context, page } = await newPage();
  try {
    await page.getByRole('button', { name: /패턴 연습/ }).click();
    await page.locator('button', { hasText: '미러' }).first().click();
    await page.waitForTimeout(200);
    await page.locator('button', { hasText: '되감긴 시계' }).first().click();
    await page.waitForTimeout(100);
    await page.getByRole('button', { name: /기본형/ }).first().click();
    await page.waitForTimeout(150);
    const startBtn = page.getByRole('button', { name: '연습 시작' });
    if (await startBtn.count()) await startBtn.first().click();
    await page.getByText(/연습 ·/).first().waitFor({ timeout: 12000 });
    // 연습 모드는 인트로 오버레이 없이 바로 시작한다(버튼이 있으면 누른다).
    const introBtn = page.getByRole('button', { name: '전투 시작' });
    if (await introBtn.count()) await introBtn.first().click();
    await pumpBattle(page, 60);
    const read = await page.evaluate(() => (window.__mirrorBattle ? window.__mirrorBattle.read() : null));
    const canvas = await checkBattleCanvas(page);
    const shot = join(OUT, 'mirror-practice-c1-basic-f60.png');
    await page.screenshot({ path: shot });
    report.cases.push({ mode: 'practice-c1-basic', entered: true, clock: read?.clock ?? null, hp: read?.hp ?? null, overlay: read?.overlay ?? null, canvas, shot: shot.replace(resolve('.') + '/', '') });
  } catch (e) {
    report.cases.push({ mode: 'practice-c1-basic', entered: false, error: String(e).slice(0, 300) });
  }
  await context.close();
}

await browser.close();
server.close();
await writeFile(join(OUT, 'result.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify({ cases: report.cases.map((c) => ({ mode: c.mode, entered: c.entered, clock: c.clock, overlay: c.overlay, canvas: c.canvas, error: c.error ?? null })), consoleErrors: report.consoleErrors.length, pageErrors: report.pageErrors.length, failedRequests: report.failedRequests.length, dbRequests: report.dbRequests.length, dbWrites: report.dbWrites.length }, null, 2));
