/**
 * Glitch 입력 경로 실측(2026-12-21) — PC 키보드·모바일 조이스틱이 플레이어를 실제로 움직이는지
 * 캔버스 픽셀(플레이어 하트 #f43f5e) 중심 좌표로 확인한다.
 * 실행: PLAYWRIGHT_BROWSERS_PATH=... LD_LIBRARY_PATH=... QA_OUT=... node scripts/glitchInputProbe.mjs
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4198);
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'glitch-v1-20261221');
const ROOT = join(process.cwd(), 'dist');
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
function startServer() {
  const server = createServer((req, res) => {
    const url = (req.url ?? '/').split('?')[0];
    const withoutBase = url.startsWith('/BBS/') ? url.slice('/BBS'.length) : url;
    const rel = normalize(decodeURIComponent(withoutBase === '/' || withoutBase === '' ? '/index.html' : withoutBase)).replace(/^\/+/, '');
    const file = join(ROOT, rel);
    readFile(file).then((data) => { res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' }); res.end(data); })
      .catch(() => { if (extname(file)) { res.writeHead(404); res.end('not found'); } else { readFile(join(ROOT, 'index.html')).then((d) => { res.writeHead(200, { 'content-type': MIME['.html'] }); res.end(d); }).catch(() => { res.writeHead(404); res.end('nf'); }); } });
  });
  return new Promise((resolve) => server.listen(PORT, '127.0.0.1', () => resolve(server)));
}
async function playerPos(page) {
  return page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return null;
    const ctx = canvas.getContext('2d');
    const w = canvas.width; const h = canvas.height;
    const data = ctx.getImageData(0, 0, w, h).data;
    let sx = 0; let sy = 0; let n = 0;
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      if (data[i] > 215 && data[i + 1] > 35 && data[i + 1] < 95 && data[i + 2] > 65 && data[i + 2] < 125) { sx += x; sy += y; n += 1; }
    }
    return n === 0 ? null : { x: Number((sx / n).toFixed(1)), y: Number((sy / n).toFixed(1)), px: n };
  });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = { startedAt: new Date().toISOString(), probes: [], consoleErrors: [] };
const server = await startServer();
const browser = await chromium.launch({ headless: true });
async function openGlitch(page) {
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await page.locator('button', { hasText: '글리치' }).first().click();
  await page.getByRole('button', { name: /어려움/ }).first().click();
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: '전투 시작' }).click();
  await page.getByText(/회피 중/).first().waitFor({ timeout: 10000 });
  await sleep(250);
}
try {
  mkdirSync(OUT, { recursive: true });
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    page.on('console', (m) => { if (m.type() === 'error' && !/status of 404/.test(m.text())) report.consoleErrors.push(m.text()); });
    await openGlitch(page);
    const p0 = await playerPos(page);
    await page.keyboard.down('ArrowRight'); await sleep(400); await page.keyboard.up('ArrowRight');
    const p1 = await playerPos(page);
    await page.keyboard.down('KeyA'); await sleep(400); await page.keyboard.up('KeyA');
    const p2 = await playerPos(page);
    await page.keyboard.down('ArrowUp'); await sleep(400); await page.keyboard.up('ArrowUp');
    const p3 = await playerPos(page);
    report.probes.push({ kind: 'pc-keyboard', p0, p1, p2, p3, movedRight: p0 && p1 ? Number((p1.x - p0.x).toFixed(1)) : null, movedLeft: p1 && p2 ? Number((p2.x - p1.x).toFixed(1)) : null, movedUp: p2 && p3 ? Number((p3.y - p2.y).toFixed(1)) : null });
    await context.close();
  }
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: UA_ANDROID });
    const page = await context.newPage();
    page.on('console', (m) => { if (m.type() === 'error' && !/status of 404/.test(m.text())) report.consoleErrors.push(m.text()); });
    await openGlitch(page);
    const base = page.locator('div[style*="touch-action"]').first();
    const box = await base.boundingBox();
    const cx = box.x + box.width / 2; const cy = box.y + box.height / 2;
    const p0 = await playerPos(page);
    await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + 42, cy, { steps: 2 }); await sleep(400);
    const p1 = await playerPos(page);
    await page.mouse.move(cx - 42, cy, { steps: 2 }); await sleep(400);
    const p2 = await playerPos(page);
    await page.mouse.move(cx, cy - 42, { steps: 2 }); await sleep(400);
    const p3 = await playerPos(page);
    await page.mouse.up(); await sleep(250);
    const p4 = await playerPos(page);
    await sleep(250);
    const p5 = await playerPos(page);
    report.probes.push({ kind: 'mobile-joystick', joystickBox: box, p0, p1, p2, p3, p4, p5, movedRight: p0 && p1 ? Number((p1.x - p0.x).toFixed(1)) : null, movedLeft: p1 && p2 ? Number((p2.x - p1.x).toFixed(1)) : null, movedUp: p2 && p3 ? Number((p3.y - p2.y).toFixed(1)) : null, stoppedAfterRelease: p4 && p5 ? Math.abs(p5.x - p4.x) <= 1.5 && Math.abs(p5.y - p4.y) <= 1.5 : null });
    await context.close();
  }
} catch (error) { report.error = String(error?.stack ?? error); }
finally { writeFileSync(join(OUT, 'input-probe.json'), JSON.stringify(report, null, 2)); await browser.close(); server.close(); }
console.log(JSON.stringify({ error: report.error ?? null, consoleErrors: report.consoleErrors, probes: report.probes.map((p) => ({ kind: p.kind, movedRight: p.movedRight, movedLeft: p.movedLeft, movedUp: p.movedUp, stoppedAfterRelease: p.stoppedAfterRelease })) }, null, 2));
