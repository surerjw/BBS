/**
 * Mirror 입력 경로 실측(2026-12-21) — PC 키보드/모바일 조이스틱이 실제로 플레이어를 움직이는지
 * 캔버스 픽셀(플레이어 하트 #f43f5e) 중심 좌표로 확인한다.
 * 반격 타이밍만 연습(playerTurn, 공격 없음)에서 측정해 탄환 간섭을 없앤다.
 *
 * 실행: PLAYWRIGHT_BROWSERS_PATH=... LD_LIBRARY_PATH=... QA_OUT=... node scripts/mirrorInputProbe.mjs
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4195);
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'mirror-6121');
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

/** 캔버스에서 플레이어 하트(#f43f5e) 픽셀의 무게중심을 찾는다(480×480 내부 좌표). */
async function playerPos(page) {
  return page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return null;
    const ctx = canvas.getContext('2d');
    const w = canvas.width; const h = canvas.height;
    const data = ctx.getImageData(0, 0, w, h).data;
    let sx = 0; let sy = 0; let n = 0;
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const i = (y * w + x) * 4;
        const r = data[i]; const g = data[i + 1]; const b = data[i + 2];
        // 하트 본체 #f43f5e (r244 g63 b94) — 베이지 테두리(#fecdd3) 제외, 붉은 픽셀만
        if (r > 215 && g > 35 && g < 95 && b > 65 && b < 125) { sx += x; sy += y; n += 1; }
      }
    }
    if (n === 0) return null;
    return { x: Number((sx / n).toFixed(1)), y: Number((sy / n).toFixed(1)), px: n, w, h };
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = { startedAt: new Date().toISOString(), probes: [], consoleErrors: [] };
const server = await startServer();
const browser = await chromium.launch({ headless: true });

async function openCounterPractice(page) {
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: /패턴 연습/ }).click();
  await page.locator('button', { hasText: '미러' }).first().click();
  await page.getByRole('button', { name: /반격 타이밍만/ }).click();
  await page.getByRole('button', { name: /기본형/ }).click();
  await page.getByRole('button', { name: '연습 시작' }).click();
  await page.getByRole('button', { name: '공격!' }).waitFor({ timeout: 10000 });
  await sleep(300);
}

try {
  mkdirSync(OUT, { recursive: true });

  // PC 키보드
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(m.text()); });
    page.on('pageerror', (e) => report.consoleErrors.push(String(e)));
    await openCounterPractice(page);
    const p0 = await playerPos(page);
    await page.keyboard.down('ArrowRight'); await sleep(500); await page.keyboard.up('ArrowRight');
    const p1 = await playerPos(page);
    await page.keyboard.down('KeyA'); await sleep(500); await page.keyboard.up('KeyA');
    const p2 = await playerPos(page);
    await page.keyboard.down('ArrowUp'); await sleep(500); await page.keyboard.up('ArrowUp');
    const p3 = await playerPos(page);
    report.probes.push({
      kind: 'pc-keyboard', p0, p1, p2, p3,
      movedRight: p0 && p1 ? Number((p1.x - p0.x).toFixed(1)) : null,
      movedLeft: p1 && p2 ? Number((p2.x - p1.x).toFixed(1)) : null,
      movedUp: p2 && p3 ? Number((p3.y - p2.y).toFixed(1)) : null,
    });
    await context.close();
  }

  // 모바일 조이스틱
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: UA_ANDROID });
    const page = await context.newPage();
    page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(m.text()); });
    page.on('pageerror', (e) => report.consoleErrors.push(String(e)));
    await openCounterPractice(page);
    const base = page.locator('div[style*="touch-action"]').first();
    const box = await base.boundingBox();
    const cx = box.x + box.width / 2; const cy = box.y + box.height / 2;
    const p0 = await playerPos(page);
    await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + 42, cy, { steps: 2 });
    await sleep(500);
    const p1 = await playerPos(page);
    await page.mouse.move(cx - 42, cy, { steps: 2 }); await sleep(500);
    const p2 = await playerPos(page);
    await page.mouse.move(cx, cy - 42, { steps: 2 }); await sleep(500);
    const p3 = await playerPos(page);
    await page.mouse.up(); await sleep(300);
    const p4 = await playerPos(page);
    await sleep(300);
    const p5 = await playerPos(page);
    report.probes.push({
      kind: 'mobile-joystick', joystickBox: box, p0, p1, p2, p3, p4, p5,
      movedRight: p0 && p1 ? Number((p1.x - p0.x).toFixed(1)) : null,
      movedLeft: p1 && p2 ? Number((p2.x - p1.x).toFixed(1)) : null,
      movedUp: p2 && p3 ? Number((p3.y - p2.y).toFixed(1)) : null,
      stoppedAfterRelease: p4 && p5 ? Math.abs(p5.x - p4.x) <= 1.5 && Math.abs(p5.y - p4.y) <= 1.5 : null,
    });
    await context.close();
  }
} catch (error) {
  report.error = String(error?.stack ?? error);
} finally {
  writeFileSync(join(OUT, 'input-probe.json'), JSON.stringify(report, null, 2));
  await browser.close();
  server.close();
}
console.log(JSON.stringify(report, null, 2));
