/**
 * P1-3 시인성·점멸 합성 QA (2026-12-22, 로컬 dist, CMD-20261222-001).
 * 실행:
 *   QA_TARGET=glitch|mirror QA_OUT=docs/data/p13-visibility-20261222-<target> \
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/visibilityFlashQa.mjs
 *
 * 실제 전투 캔버스를 rAF로 프레임 샘플링해 8×8 셀별 휘도 시계열로 점멸 주기·프레임 변화량을 잰다
 * (카드 테두리+배경 왜곡/스윕+스캔라인+G1/G3 점멸+피격 플래시 합성 상태 그대로).
 * 카드·배지·경고 도형의 실제 합성 배경 픽셀에서 WCAG 대비를 계산하고,
 * 흑백·색각 모사(적색/녹색/청색) 이미지를 저장한다. 자동 검증은 사람 판독·의학적 안전 보증이 아니다.
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const TARGET = process.env.QA_TARGET ?? 'glitch';
const PORT = Number(process.env.QA_PORT ?? (TARGET === 'glitch' ? 4341 : 4342));
const OUT = process.env.QA_OUT ?? join('docs', 'data', `p13-visibility-20261222-${TARGET}`);
const ROOT = join(process.cwd(), 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
const CARD_NAME = TARGET === 'glitch' ? '글리치' : '미러';

function startServer() {
  const server = createServer((req, res) => {
    const url = (req.url ?? '/').split('?')[0];
    const withoutBase = url.startsWith('/BBS/') ? url.slice('/BBS'.length) : url;
    const rel = normalize(decodeURIComponent(withoutBase === '/' || withoutBase === '' ? '/index.html' : withoutBase)).replace(/^\/+/, '');
    const file = join(ROOT, rel);
    readFile(file).then((data) => { res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' }); res.end(data); })
      .catch(() => {
        if (extname(file)) { res.writeHead(404); res.end('not found'); return; }
        readFile(join(ROOT, 'index.html')).then((d) => { res.writeHead(200, { 'content-type': MIME['.html'] }); res.end(d); }).catch(() => { res.writeHead(404); res.end('nf'); });
      });
  });
  return new Promise((resolve) => server.listen(PORT, '127.0.0.1', () => resolve(server)));
}

const report = { target: TARGET, startedAt: new Date().toISOString(), stages: [], captures: [], contrast: {}, checks: [] };
let passed = 0; let failed = 0;
function check(name, ok, detail) {
  if (ok) passed += 1; else failed += 1;
  report.checks.push({ name, ok, ...(detail === undefined ? {} : { detail }) });
  console.log(`${ok ? '✓' : '✗'} ${name}${ok || detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 240)}`}`);
}

// ── WCAG 대비 도우미 ─────────────────────────────────────────────────────────
const lin = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const contrast = (a, b) => { const la = lum(a); const lb = lum(b); const hi = Math.max(la, lb); const lo = Math.min(la, lb); return +((hi + 0.05) / (lo + 0.05)).toFixed(2); };
const blend = (fg, a, bg) => fg.map((v, i) => Math.round(v * a + bg[i] * (1 - a)));
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

const server = await startServer();
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(OUT, { recursive: true });

const read = (page) => page.evaluate((t) => (t === 'glitch' ? window.__glitchBattle?.read?.() : window.__mirrorBattle?.read?.()) ?? null, TARGET);
async function waitFor(page, pred, timeout = 12000, step = 40) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const r = await read(page);
    if (r && pred(r)) return r;
    await sleep(step);
  }
  return await read(page);
}

// 실제 캔버스 프레임을 N프레임 샘플링 — 8×8 셀 평균 RGB + read() 스냅샷
function SAMPLE(N) {
  return new Promise((resolve) => {
    const canvas = document.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    const W = canvas.width; const H = canvas.height;
    const grid = 8; const cw = W / grid; const ch = H / grid;
    const frames = []; let n = 0;
    const sample = () => {
      const d = ctx.getImageData(0, 0, W, H).data;
      const cells = new Float64Array(grid * grid * 3);
      for (let gy = 0; gy < grid; gy += 1) {
        for (let gx = 0; gx < grid; gx += 1) {
          let r = 0; let g = 0; let b = 0; let c = 0;
          const y0 = Math.floor(gy * ch); const y1 = Math.floor((gy + 1) * ch);
          const x0 = Math.floor(gx * cw); const x1 = Math.floor((gx + 1) * cw);
          for (let y = y0; y < y1; y += 2) {
            for (let x = x0; x < x1; x += 2) {
              const i = (y * W + x) * 4; r += d[i]; g += d[i + 1]; b += d[i + 2]; c += 1;
            }
          }
          const idx = (gy * grid + gx) * 3;
          cells[idx] = r / c; cells[idx + 1] = g / c; cells[idx + 2] = b / c;
        }
      }
      const rd = (window.__glitchBattle ?? window.__mirrorBattle)?.read?.() ?? null;
      frames.push({ t: performance.now(), clock: rd?.clock ?? null, overlay: rd?.overlay ?? null, card: rd?.card ?? null, stage: rd?.stage ?? null, cells: Array.from(cells) });
      n += 1;
      if (n < N) requestAnimationFrame(sample); else resolve(frames);
    };
    requestAnimationFrame(sample);
  });
}

// 캔버스 프레임 캡처 + 색각 모사 변환
async function capture(page, name, variants) {
  const url = await page.evaluate(() => document.querySelector('canvas').toDataURL('image/png'));
  const base64 = url.split(',')[1];
  writeFileSync(join(OUT, `${name}.png`), Buffer.from(base64, 'base64'));
  const rd = await read(page);
  report.captures.push({ name, clock: rd?.clock ?? null, stage: rd?.stage ?? null, overlay: rd?.overlay ?? null, card: rd?.card ?? null });
  if (variants) {
    const sims = await page.evaluate(async (dataUrl) => {
      const img = new Image(); img.src = dataUrl; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const x = c.getContext('2d');
      const run = (name, fn) => {
        x.drawImage(img, 0, 0);
        const id = x.getImageData(0, 0, c.width, c.height); const d = id.data;
        for (let i = 0; i < d.length; i += 4) {
          const [r, g, b] = fn(d[i], d[i + 1], d[i + 2]);
          d[i] = Math.max(0, Math.min(255, r)); d[i + 1] = Math.max(0, Math.min(255, g)); d[i + 2] = Math.max(0, Math.min(255, b));
        }
        x.putImageData(id, 0, 0);
        return c.toDataURL('image/png');
      };
      const matrices = {
        gray: (r, g, b) => { const y = 0.2126 * r + 0.7152 * g + 0.0722 * b; return [y, y, y]; },
        protanopia: (r, g, b) => [0.567 * r + 0.433 * g, 0.558 * r + 0.442 * g, 0.242 * g + 0.758 * b],
        deuteranopia: (r, g, b) => [0.625 * r + 0.375 * g, 0.7 * r + 0.3 * g, 0.3 * g + 0.7 * b],
        tritanopia: (r, g, b) => [0.95 * r + 0.05 * g, 0.433 * g + 0.567 * b, 0.475 * g + 0.525 * b],
      };
      const out = {};
      for (const [k, fn] of Object.entries(matrices)) out[k] = run(k, fn);
      return out;
    }, url);
    for (const [k, v] of Object.entries(sims)) writeFileSync(join(OUT, `${name}-${k}.png`), Buffer.from(v.split(',')[1], 'base64'));
  }
}

// 셀 휘도 시계열 점멸 분석
function analyzeFlicker(frames, label) {
  const use = frames.filter((f) => f.overlay === 'bossTurn' && f.clock !== null);
  if (use.length < 40) return { label, frames: 0, error: 'not enough bossTurn frames' };
  const cells = use[0].cells.length / 3;
  const L = use.map((f) => { const arr = new Float64Array(cells); for (let c = 0; c < cells; c += 1) arr[c] = lum([f.cells[c * 3], f.cells[c * 3 + 1], f.cells[c * 3 + 2]]); return arr; });
  const dt = (use[use.length - 1].t - use[0].t) / 1000;
  const freqOf = (series) => {
    // 이동평균(25f) 디트렌드 후 영교차로 주기 추정
    const w = 25; let crossings = 0; let prev = 0; let amp = 0;
    const det = [];
    for (let i = 0; i < series.length; i += 1) {
      const a = Math.max(0, i - w); const b = Math.min(series.length, i + w + 1);
      let m = 0; for (let j = a; j < b; j += 1) m += series[j]; m /= (b - a);
      det.push(series[i] - m);
    }
    let mn = Infinity; let mx = -Infinity;
    for (const v of det) { if (v < mn) mn = v; if (v > mx) mx = v; }
    amp = mx - mn;
    for (let i = 1; i < det.length; i += 1) {
      const s = Math.sign(det[i]);
      if (s !== 0 && prev !== 0 && s !== prev) crossings += 1;
      if (s !== 0) prev = s;
    }
    const cycles = crossings / 2;
    // 주기적 점멸 판정은 3주기 이상 확인된 경우만 인정한다(단발 피격 플래시·흔들림 노이즈와 구분).
    const hz = cycles >= 3 ? +((cycles / dt).toFixed(2)) : 0;
    return { hz, amp: +amp.toFixed(4), cycles: +cycles.toFixed(1) };
  };
  let maxHz = 0; let maxAmp = 0; let worstCell = -1; let activeCells = 0;
  const cellStats = [];
  for (let c = 0; c < cells; c += 1) {
    const st = freqOf(L.map((a) => a[c]));
    cellStats.push(st);
    if (st.amp >= 0.008) {
      activeCells += 1;
      if (st.hz > maxHz) { maxHz = st.hz; worstCell = c; }
      if (st.amp > maxAmp) maxAmp = st.amp;
    }
  }
  // 전체 평균 휘도·큰 면적 변화
  const globalSeries = L.map((a) => { let s = 0; for (const v of a) s += v; return s / cells; });
  const gStat = freqOf(globalSeries);
  let maxGlobalStep = 0; let maxCellStep = 0; let maxAreaCells = 0; let bigGlobalSteps = 0;
  for (let i = 1; i < L.length; i += 1) {
    const gs = Math.abs(globalSeries[i] - globalSeries[i - 1]);
    if (gs > maxGlobalStep) maxGlobalStep = gs;
    if (gs > 0.02) bigGlobalSteps += 1;
    let big = 0;
    for (let c = 0; c < cells; c += 1) {
      const d = Math.abs(L[i][c] - L[i - 1][c]);
      if (d > maxCellStep) maxCellStep = d;
      if (d > 0.05) big += 1;
    }
    if (big > maxAreaCells) maxAreaCells = big;
  }
  return {
    label, frames: use.length, durationSec: +dt.toFixed(2), cells,
    activeCells, maxCellHz: maxHz, worstCell, maxCellAmp: maxAmp,
    globalHz: gStat.hz, globalCycles: gStat.cycles, globalAmp: gStat.amp,
    maxGlobalStep: +maxGlobalStep.toFixed(4), maxCellStep: +maxCellStep.toFixed(4), maxAreaFrac: +(maxAreaCells / cells).toFixed(2),
    bigGlobalStepsPerSec: +(bigGlobalSteps / dt).toFixed(2),
    topCells: cellStats.map((s, i) => ({ i, ...s })).filter((s) => s.amp >= 0.008).sort((a, b) => b.amp - a.amp).slice(0, 6),
  };
}

async function openBattle(page, difficultyLabel) {
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: /보스 변경/ }).click();
  const card = page.locator('button', { hasText: CARD_NAME }).first();
  await card.scrollIntoViewIfNeeded(); await card.click(); await sleep(250);
  if (difficultyLabel) { await page.getByRole('button', { name: new RegExp(difficultyLabel) }).first().click(); await sleep(150); }
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 10000 });
}

try {
  if (TARGET === 'glitch') {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(String(e)));
    await openBattle(page, '보통');
    await page.getByRole('button', { name: '전투 시작' }).click();

    for (let stage = 1; stage <= 4; stage += 1) {
      await waitFor(page, (r) => r.overlay === 'bossTurn' && r.stage === stage, 8000);
      // 특정 clock 프레임 캡처(카드·배지·경고)
      for (const target of [12, 70, 150, 280]) {
        const r = await waitFor(page, (x) => x.overlay !== 'bossTurn' || x.clock >= target, 8000, 20);
        if (r?.overlay === 'bossTurn' && r.stage === stage) {
          await capture(page, `stage${stage}-clock${target}`, target === 12 || target === 150);
        }
      }
      // 공격 창 끝까지 200프레임 샘플링(보스 턴 구간을 필터해 점멸 측정)
      const frames = await page.evaluate(SAMPLE, 200);
      report.stages.push(analyzeFlicker(frames, `stage${stage}-tail`));
      await waitFor(page, (r) => r.overlay === 'playerTurn' || r.overlay === 'victory' || r.overlay === 'defeat', 9000);
      const r = await read(page);
      if (r?.overlay === 'playerTurn') {
        await sleep(180); await page.keyboard.press('Space'); await sleep(350);
        const after = await read(page);
        if (after?.overlay === 'victory' || after?.overlay === 'defeat') break;
      } else break;
    }
    // 각 단계는 시작 직후 200프레임도 별도로 못 잡았으므로(위 tail 샘플) 카드 표시 구간은 캡처로 보완
    // 대표 합성 샘플: 2단계 시작(카드+테두리+배경)에서 260프레임
    await waitFor(page, (r) => r.overlay === 'victory' || r.overlay === 'defeat' || r.overlay === 'intro', 3000);
    // 카드 표시 구간 합성 측정: hard 난이도 1단계(R2 카드)로 새 판
    await openBattle(page, '어려움');
    await page.getByRole('button', { name: '전투 시작' }).click();
    await waitFor(page, (r) => r.overlay === 'bossTurn' && r.clock >= 2, 6000);
    const cardFrames = await page.evaluate(SAMPLE, 200);
    report.stages.push(analyzeFlicker(cardFrames, 'hard-stage1-card200'));

    // 카드·배지 실측 대비 (실제 합성 픽셀: 카드/배지 영역 모달 배경 vs 최고 휘도 텍스트)
    await openBattle(page, '보통');
    await page.getByRole('button', { name: '전투 시작' }).click();
    // 1단계 창 끝(반격 대기) 후 2단계(R2 카드) 시작 대기
    await waitFor(page, (r) => r.overlay === 'playerTurn', 12000); await sleep(180); await page.keyboard.press('Space');
    await waitFor(page, (r) => r.overlay === 'bossTurn' && r.stage === 2 && r.clock >= 8 && r.clock < 36, 6000, 20);
    const stats = await page.evaluate(() => {
      const cv = document.querySelector('canvas'); const ctx = cv.getContext('2d');
      const region = (x, y, w, h) => {
        const d = ctx.getImageData(x, y, w, h).data;
        const m = new Map();
        let best = [0, 0, 0]; let bestL = -1;
        for (let i = 0; i < d.length; i += 4) {
          const key = `${d[i]},${d[i + 1]},${d[i + 2]}`;
          m.set(key, (m.get(key) || 0) + 1);
          const L = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
          if (L > bestL) { bestL = L; best = [d[i], d[i + 1], d[i + 2]]; }
        }
        let modeKey = ''; let modeCount = -1;
        for (const [k, c] of m) if (c > modeCount) { modeCount = c; modeKey = k; }
        return { bg: modeKey.split(',').map(Number), fg: best, pixels: d.length / 4 };
      };
      return { card: region(120, 8, 240, 40) };
    });
    report.contrast.card = { bg: stats.card.bg, fg: stats.card.fg, ratio: contrast(stats.card.fg, stats.card.bg) };
    // 배지(R2, hard 2단계? 보통 2단계 showFrames=45 → clock 55~70)
    await sleep(1500); // clock ~55+ 도달
    const badge = await page.evaluate(() => {
      const cv = document.querySelector('canvas'); const ctx = cv.getContext('2d');
      const d = ctx.getImageData(8, 8, 150, 22).data; const m = new Map(); let best = [0, 0, 0]; let bestL = -1;
      for (let i = 0; i < d.length; i += 4) {
        const key = `${d[i]},${d[i + 1]},${d[i + 2]}`; m.set(key, (m.get(key) || 0) + 1);
        const L = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
        if (L > bestL) { bestL = L; best = [d[i], d[i + 1], d[i + 2]]; }
      }
      let modeKey = ''; let modeCount = -1; for (const [k, c] of m) if (c > modeCount) { modeCount = c; modeKey = k; }
      return { bg: modeKey.split(',').map(Number), fg: best };
    });
    report.contrast.badge = { bg: badge.bg, fg: badge.fg, ratio: contrast(badge.fg, badge.bg) };

    // 경고 도형 대비(배경 그라디언트 중간 #080f19 가정, RGBA 알파 합성)
    const bg = [8, 15, 25];
    const shapePairs = {
      'G1 경계 점선(0.55)': blend([125, 249, 255], 0.55, bg),
      'G1 경계 점선(0.90)': blend([125, 249, 255], 0.90, bg),
      'G1 띠 채움(0.20)': blend([46, 230, 214], 0.20, bg),
      'G1 띠 채움(0.09)': blend([46, 230, 214], 0.09, bg),
      'G1 화살촉(0.95)': blend([190, 250, 255], 0.95, bg),
      'G2 실선(0.85)': blend([226, 232, 240], 0.85, bg),
      'G2 점선(0.70)': blend([255, 62, 165], 0.70, bg),
      'G2 도달점 링(0.90)': blend([251, 191, 36], 0.90, bg),
      'G3 점선 원(0.95)': blend([255, 170, 90], 0.95, bg),
      'G3 충전 링(0.90)': blend([251, 146, 60], 0.90, bg),
      'G3 타일 채움(0.30)': blend([255, 62, 165], 0.30, bg),
      'G3 타일 채움(0.14)': blend([255, 62, 165], 0.14, bg),
      'G5 사각(0.95)': blend([46, 230, 214], 0.95, bg),
      'G5 결함 사각(0.55)': blend([255, 62, 165], 0.55, bg),
    };
    report.contrast.shapes = Object.fromEntries(Object.entries(shapePairs).map(([k, c]) => [k, { rgb: c, ratio: contrast(c, bg) }]));
    const cardTextRatio = report.contrast.card.ratio;
    const badgeRatio = report.contrast.badge.ratio;
    check('카드 본문 텍스트 대비 ≥ 4.5:1 (실측 픽셀)', cardTextRatio >= 4.5, report.contrast.card);
    check('적용 중 배지 텍스트 대비 ≥ 4.5:1 (실측 픽셀)', badgeRatio >= 4.5, report.contrast.badge);
    check('G1 경계 점선(채움 밝은 위상) 대비 ≥ 3:1', report.contrast.shapes['G1 경계 점선(0.90)'].ratio >= 3, report.contrast.shapes['G1 경계 점선(0.90)']);
    check('G2 실선 대비 ≥ 3:1', report.contrast.shapes['G2 실선(0.85)'].ratio >= 3, report.contrast.shapes['G2 실선(0.85)']);
    check('G3 점선 원 대비 ≥ 3:1', report.contrast.shapes['G3 점선 원(0.95)'].ratio >= 3, report.contrast.shapes['G3 점선 원(0.95)']);
    check('G5 사각 대비 ≥ 3:1', report.contrast.shapes['G5 사각(0.95)'].ratio >= 3, report.contrast.shapes['G5 사각(0.95)']);
    check('Glitch 콘솔·페이지 오류 0', errors.length === 0, errors.slice(0, 3));
    await context.close();
  } else {
    // Mirror: M1(깨진 거울) 원본·반전 예고 렌더 캡처 + 점멸 샘플
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
    await page.getByRole('button', { name: /패턴 연습/ }).click();
    await page.getByText('패턴 연습', { exact: false }).first().waitFor({ timeout: 5000 });
    await page.locator('button', { hasText: '미러' }).first().click(); await sleep(250);
    await page.locator('button', { hasText: '깨진 거울' }).first().click(); await sleep(200);
    await page.getByRole('button', { name: /기본형/ }).click();
    await page.getByRole('button', { name: '연습 시작' }).click();
    await waitFor(page, (r) => r.overlay === 'bossTurn' && r.clock >= 0, 8000);
    for (const target of [10, 24, 40, 56, 70]) {
      const r = await waitFor(page, (x) => x.overlay !== 'bossTurn' || x.clock >= target, 8000, 20);
      if (r?.overlay === 'bossTurn') await capture(page, `M1-clock${target}`, target === 40);
      else break;
    }
    const frames = await page.evaluate(SAMPLE, 300);
    report.stages.push(analyzeFlicker(frames, 'M1-practice-tail'));
    // 대비: M1 균열선(실제 픽셀 최고 휘도) vs 배경(모달)
    const m1 = await page.evaluate(() => {
      const cv = document.querySelector('canvas'); const ctx = cv.getContext('2d');
      const d = ctx.getImageData(0, 0, cv.width, cv.height).data; const m = new Map(); let best = [0, 0, 0]; let bestL = -1;
      for (let i = 0; i < d.length; i += 4) {
        const key = `${d[i]},${d[i + 1]},${d[i + 2]}`; m.set(key, (m.get(key) || 0) + 1);
        const L = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
        if (L > bestL) { bestL = L; best = [d[i], d[i + 1], d[i + 2]]; }
      }
      let modeKey = ''; let modeCount = -1; for (const [k, c] of m) if (c > modeCount) { modeCount = c; modeKey = k; }
      return { bg: modeKey.split(',').map(Number), fg: best };
    });
    report.contrast.m1 = { ...m1, ratio: contrast(m1.fg, m1.bg) };
    check('M1 균열 예고선 대비 ≥ 3:1 (실측 픽셀)', report.contrast.m1.ratio >= 3, report.contrast.m1);
    check('Mirror 콘솔·페이지 오류 0', errors.length === 0, errors.slice(0, 3));
    await context.close();
  }
} catch (error) {
  report.error = String(error?.stack ?? error);
  check('QA 실행 완료', false, String(error?.message ?? error));
} finally {
  // 점멸 판정
  for (const s of report.stages) {
    if (!s || s.error) continue;
    check(`[${s.label}] 셀 최대 주기적 점멸 < 3Hz (실측 ${s.maxCellHz}Hz, 진폭≥0.008 셀 ${s.activeCells}개)`, s.maxCellHz < 3, { maxCellHz: s.maxCellHz, worstCell: s.worstCell, maxCellAmp: s.maxCellAmp });
    check(`[${s.label}] 전체 화면 강한 전환 없음(평균 1프레임 ΔL ${s.maxGlobalStep}, 큰 변화 ${s.bigGlobalStepsPerSec}회/s, 최대 면적 ${Math.round(s.maxAreaFrac * 100)}%)`, s.maxGlobalStep < 0.05 && s.bigGlobalStepsPerSec < 3 && s.maxAreaFrac <= 0.25, { maxGlobalStep: s.maxGlobalStep, bigGlobalStepsPerSec: s.bigGlobalStepsPerSec, maxAreaFrac: s.maxAreaFrac, maxCellStep: s.maxCellStep });
  }
  report.passed = passed; report.failed = failed;
  writeFileSync(join(OUT, 'result.json'), JSON.stringify(report, null, 2));
  await browser.close();
  server.close();
}
console.log(`\n${failed === 0 ? '✓' : '✗'} visibilityFlashQa[${TARGET}] 통과 ${passed} / 실패 ${failed}`);
if (failed > 0) process.exit(1);
