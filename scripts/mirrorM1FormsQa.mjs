/**
 * Mirror M1 균열 형태 다양화 QA (CMD-20261221-001, 2026-12-21).
 * 실행:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   QA_OUT=docs/data/mirror-m1-forms-20261221 node scripts/mirrorM1FormsQa.mjs
 *
 * 1) 렌더 미리보기: 형태 5종 × 단계 [18f 원본 균열 / 38f 반전 예고 / 60f 최종 회피 / 80f 파괴] 스크린숏
 * 2) 실제 전투(연습 모드 M1): PC 기본형(보통→방사형)·모바일 강화형(어려움→분기형) 직접 조작·스크린숏·FPS·콘솔·DB
 */
import { chromium } from 'playwright';
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { mkdirSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4199);
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'mirror-m1-forms-20261221');
const ROOT = join(process.cwd(), 'dist');
const PREVIEW_DIR = join(process.cwd(), '.tmp-test');
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };

mkdirSync(PREVIEW_DIR, { recursive: true });
await build({ entryPoints: ['scripts/mirrorM1PreviewEntry.ts'], bundle: true, format: 'iife', outfile: join(PREVIEW_DIR, 'm1preview.js'), logLevel: 'silent' });
await writeFile(join(PREVIEW_DIR, 'm1preview.html'), `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;background:#050810}canvas{display:block}</style></head><body><canvas id="c" width="480" height="480"></canvas><script src="/preview/m1preview.js"></script></body></html>`);

function startServer() {
  const server = createServer((req, res) => {
    const url = (req.url ?? '/').split('?')[0];
    let file;
    if (url.startsWith('/preview/')) file = join(PREVIEW_DIR, normalize(url.slice('/preview/'.length)));
    else {
      const withoutBase = url.startsWith('/BBS/') ? url.slice('/BBS'.length) : url;
      const rel = normalize(decodeURIComponent(withoutBase === '/' || withoutBase === '' ? '/index.html' : withoutBase)).replace(/^\/+/, '');
      file = join(ROOT, rel);
    }
    readFile(file).then((data) => { res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' }); res.end(data); })
      .catch(() => {
        if (url.startsWith('/preview/') || extname(file)) { res.writeHead(404); res.end('not found'); return; }
        readFile(join(ROOT, 'index.html')).then((d) => { res.writeHead(200, { 'content-type': MIME['.html'] }); res.end(d); }).catch(() => { res.writeHead(404); res.end('nf'); });
      });
  });
  return new Promise((resolve) => server.listen(PORT, '127.0.0.1', () => resolve(server)));
}

const report = { startedAt: new Date().toISOString(), previews: [], runs: [], shots: [], consoleErrors: [], dbWriteRequests: [], failedRequests: [] };
const server = await startServer();
const browser = await chromium.launch({ headless: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function newPage(kind) {
  const context = kind === 'mobile'
    ? await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA_ANDROID })
    : await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !/status of 404/.test(m.text())) report.consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => report.consoleErrors.push(String(e)));
  page.on('response', (res) => {
    const url = res.url(); const method = res.request().method();
    if (url.includes('/rest/v1/clock_tower_records') && ['POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) report.dbWriteRequests.push(`${method} ${url} → ${res.status()}`);
    if (url.startsWith(`http://127.0.0.1:${PORT}/BBS/`) && res.status() >= 400 && !url.includes('/audio/') && !url.endsWith('favicon.svg')) report.failedRequests.push(`${method} ${url} → ${res.status()}`);
  });
  return { context, page };
}
async function shot(page, name) {
  const file = join(OUT, `${name}.png`);
  await page.screenshot({ path: file, fullPage: false });
  report.shots.push({ name, file });
}

try {
  mkdirSync(OUT, { recursive: true });
  // ── 1. 렌더 미리보기 (형태 5종 × 4단계) ────────────────────────────────
  {
    const { context, page } = await newPage('pc');
    await page.goto(`http://127.0.0.1:${PORT}/preview/m1preview.html`, { waitUntil: 'load' });
    const forms = [
      { form: 'parallel', label: '평행형(기존·비교)' },
      { form: 'irregular', label: '불규칙형' },
      { form: 'radial', label: '방사형' },
      { form: 'branch', label: '분기형' },
      { form: 'cross', label: '교차형' },
    ];
    const phases = [{ t: 18, phase: '1-원본 균열' }, { t: 38, phase: '2-반전 예고' }, { t: 60, phase: '3-최종 회피' }, { t: 80, phase: '4-파괴' }];
    for (const f of forms) {
      const canvas = page.locator('#c');
      const perForm = { form: f.form, label: f.label, phases: [] };
      for (const ph of phases) {
        await page.evaluate(([form, t]) => window.renderM1(document.getElementById('c'), form, 0, 380, t), [f.form, ph.t]);
        const file = join(OUT, `preview-${f.form}-${ph.phase}.png`);
        await canvas.screenshot({ path: file });
        report.previews.push({ form: f.form, phase: ph.phase, t: ph.t, file });
        perForm.phases.push(file);
      }
      // 위쪽 반쪽(플레이어가 위) — 방사형·교차형만 반전 확인용
      if (f.form === 'radial' || f.form === 'cross') {
        await page.evaluate(([form]) => window.renderM1(document.getElementById('c'), form, 0, 120, 38), [f.form]);
        const file = join(OUT, `preview-${f.form}-top-반전예고.png`);
        await canvas.screenshot({ path: file });
        report.previews.push({ form: f.form, phase: 'top-반전예고', t: 38, file });
        perForm.phases.push(file);
      }
      report.runs.push(perForm);
    }
    await context.close();
  }

  // ── 2. 실제 전투 — PC 연습 M1 기본형(보통 → 방사형) ─────────────────────
  const openPracticeM1 = async (page, tier) => {
    await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
    await page.getByRole('button', { name: /패턴 연습/ }).click();
    await page.locator('button', { hasText: '미러' }).first().click();
    await page.waitForTimeout(300);
    const m1Button = page.locator('button', { hasText: '깨진 거울' }).first();
    await m1Button.click();
    await page.getByRole('button', { name: new RegExp(tier) }).click();
    await page.getByRole('button', { name: '연습 시작' }).click();
    await page.getByText(/연습 ·/).first().waitFor({ timeout: 10000 });
  };
  const frameOf = async (page) => {
    const txt = await page.evaluate(() => [...document.querySelectorAll('span')].map((s) => s.textContent ?? '').find((t) => /^프레임/.test(t)) ?? '');
    return Number(txt.replace(/[^0-9]/g, '').split('/')[0] && txt.replace(/[^0-9/]/g, '').split('/')[0]) || 0;
  };
  const playPracticeM1 = async (page, kind, label, tier) => {
    const run = { label, kind, tier, shots: [], phases: {}, errors: [] };
    await openPracticeM1(page, tier);
    // 처음부터 프레임 0에서 관찰하기 위해 '패턴 다시'.
    await page.getByRole('button', { name: '패턴 다시' }).click().catch(() => {});
    await sleep(120);
    const start = Date.now();
    const seen = new Set();
    let frame = 0;
    while (Date.now() - start < 25000) {
      if (kind === 'pc') await page.keyboard.down('ArrowLeft');
      frame = await frameOf(page);
      for (const [name, at] of [['1-원본균열', 6], ['2-반전예고', 34], ['3-최종회피', 56]]) {
        if (frame >= at && frame < at + 20 && !seen.has(name)) {
          seen.add(name);
          const file = join(OUT, `${label}-${name}.png`);
          await page.screenshot({ path: file, fullPage: false });
          run.shots.push(file);
          run.phases[name] = frame;
        }
      }
      if (seen.has('3-최종회피')) break;
      await sleep(20);
    }
    if (kind === 'pc') await page.keyboard.up('ArrowLeft').catch(() => {});
    // 4단계(파괴)는 일시정지 + '+1f' 프레임 관찰로 정확히 80f에 맞춰 캡처한다.
    await page.getByRole('button', { name: '일시정지' }).click().catch(() => {});
    await sleep(150);
    for (let i = 0; i < 60; i += 1) {
      frame = await frameOf(page);
      if (frame >= 80) break;
      await page.getByRole('button', { name: '+1f' }).last().click().catch(() => {});
      await sleep(25);
    }
    const file = join(OUT, `${label}-4-파괴.png`);
    await page.screenshot({ path: file, fullPage: false });
    run.shots.push(file);
    run.phases['4-파괴'] = await frameOf(page);
    await page.getByRole('button', { name: '계속하기' }).click().catch(() => {});
    run.canvasBox = await page.evaluate(() => { const c = document.querySelector('canvas'); if (!c) return null; const r = c.getBoundingClientRect(); return { x: Math.round(r.x), w: Math.round(r.width), h: Math.round(r.height), vw: window.innerWidth }; });
    run.layout = await page.evaluate(() => { const d = document.documentElement; return { overflowX: d.scrollWidth > d.clientWidth, sw: d.scrollWidth, cw: d.clientWidth }; });
    report.runs.push(run);
  };
  {
    const { context, page } = await newPage('pc');
    await playPracticeM1(page, 'pc', 'battle-pc-m1-basic-radial', '기본형');
    await context.close();
  }
  {
    const { context, page } = await newPage('mobile');
    await playPracticeM1(page, 'mobile', 'battle-mobile-m1-enhanced-branch', '강화형');
    await context.close();
  }
} catch (error) {
  report.error = String(error?.stack ?? error);
} finally {
  writeFileSync(join(OUT, 'result.json'), JSON.stringify(report, null, 2));
  await browser.close();
  server.close();
}
const live = report.runs.filter((r) => r.shots);
const ok = !report.error && report.consoleErrors.length === 0 && report.dbWriteRequests.length === 0
  && report.previews.length >= 20 && live.length === 2 && live.every((r) => r.shots.length >= 3 && r.phases['4-파괴'] >= 80);
console.log(JSON.stringify({
  ok, error: report.error ?? null, consoleErrors: report.consoleErrors, dbWriteRequests: report.dbWriteRequests, failedRequests: report.failedRequests,
  previewCount: report.previews.length,
  forms: report.runs.filter((r) => r.phases && !r.shots).map((r) => r.form),
  live: live.map((r) => ({ label: r.label, phases: r.phases, shots: r.shots.length, layout: r.layout })),
  shots: report.shots.length,
}, null, 2));
process.exit(ok ? 0 : 1);
