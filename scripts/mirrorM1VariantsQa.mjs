/**
 * Mirror M1 변형(0~3) × 형태(5종) 미리보기 스크린숏 QA (CMD-20261221-005 사용자 판독 자료).
 * 실행:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   QA_OUT=docs/data/mirror-m1-forms-20261221/variants node scripts/mirrorM1VariantsQa.mjs
 *
 * 실제 엔진(makeM1, hard 2단) + 실제 렌더러로 480×480 캔버스에 직접 그린다(실제 전투 UI 없음).
 * 각 형태 × 변형 0~3: 38f(반전 예고) · 80f(파괴) 2장 = 40장 + 위쪽 반쪽 변형 1(38f) 5장 = 45장.
 */
import { chromium } from 'playwright';
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4196);
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'mirror-m1-forms-20261221', 'variants');
const PREVIEW_DIR = join(process.cwd(), '.tmp-test');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };
mkdirSync(OUT, { recursive: true });
mkdirSync(PREVIEW_DIR, { recursive: true });

await build({ entryPoints: ['scripts/mirrorM1PreviewEntry.ts'], bundle: true, format: 'iife', outfile: join(PREVIEW_DIR, 'm1preview.js'), logLevel: 'silent' });
await (await import('node:fs/promises')).writeFile(join(PREVIEW_DIR, 'm1preview.html'), `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;background:#050810}canvas{display:block}</style></head><body><canvas id="c" width="480" height="480"></canvas><script src="/preview/m1preview.js"></script></body></html>`);

function startServer() {
  const server = createServer((req, res) => {
    const url = (req.url ?? '/').split('?')[0];
    const file = join(PREVIEW_DIR, normalize(url.replace(/^\/preview\//, '')));
    readFile(file).then((data) => { res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' }); res.end(data); }).catch(() => { res.writeHead(404); res.end('nf'); });
  });
  return new Promise((resolve) => server.listen(PORT, '127.0.0.1', () => resolve(server)));
}

const report = { startedAt: new Date().toISOString(), previews: [], consoleErrors: [] };
const server = await startServer();
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 480, height: 480 }, deviceScaleFactor: 1 });
page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(m.text()); });
page.on('pageerror', (e) => report.consoleErrors.push(String(e)));
await page.goto(`http://127.0.0.1:${PORT}/preview/m1preview.html`, { waitUntil: 'networkidle' });
await page.getByRole('img', { name: 'M1' }).waitFor({ timeout: 500 }).catch(() => {});
await page.evaluate(() => window.renderM1 && window.renderM1(document.getElementById('c'), 'parallel', 0, 380, 38));
await page.waitForFunction(() => typeof window.renderM1 === 'function', null, { timeout: 10000 });

const forms = ['parallel', 'irregular', 'radial', 'branch', 'cross'];
for (const form of forms) {
  for (const variant of [0, 1, 2, 3]) {
    for (const [t, label] of [[38, '38f-반전예고'], [80, '80f-파괴']]) {
      await page.evaluate(([f, v, tt]) => window.renderM1(document.getElementById('c'), f, v, 380, tt), [form, variant, t]);
      const name = `m1-${form}-v${variant}-${label}.png`;
      const file = join(OUT, name);
      await page.screenshot({ path: file, clip: { x: 0, y: 0, width: 480, height: 480 } });
      report.previews.push({ form, variant, t, file });
    }
  }
  await page.evaluate(([f]) => window.renderM1(document.getElementById('c'), f, 1, 120, 38), [form]);
  const name = `m1-${form}-v1-top-38f.png`;
  const file = join(OUT, name);
  await page.screenshot({ path: file, clip: { x: 0, y: 0, width: 480, height: 480 } });
  report.previews.push({ form, variant: 1, side: 'top', t: 38, file });
}

writeFileSync(join(OUT, 'result.json'), JSON.stringify(report, null, 2));
await browser.close();
server.close();
console.log(JSON.stringify({ ok: report.consoleErrors.length === 0 && report.previews.length === 45, previews: report.previews.length, consoleErrors: report.consoleErrors }, null, 2));
process.exit(report.consoleErrors.length === 0 && report.previews.length === 45 ? 0 : 1);
