/**
 * Void 차지 링 페이드(A) 브라우저 실측 — 폭주 1구간→2구간 경계.
 *
 * 실행: node scripts/voidFadeQa.mjs (npm run qa:void-fade)
 * 환경: QA_URL(기본 http://127.0.0.1:4180/BBS/) · QA_OUT
 *
 * 배경: 폭주 1구간(240f)은 차지(120f)가 끝나기 전에 끝나, 경계에서 링이 99% 닫힌 채
 * 폭발 없이 사라졌다(CMD-027 V-4). A는 이 순간 링을 12f 동안 알파 감쇠로 지운다.
 *
 * 확인 방법: 캔버스 픽셀에서 '호박색(차지 링)' 화소 수를 매 프레임 세어 경계 전후 변화를 본다.
 * - 페이드가 있으면: 닫힌 링 화소 수가 2~4프레임에 걸쳐 줄어 0에 가까워진다.
 * - 하드컷이면: 한 프레임 만에 0이 된다.
 * 프레임 PNG도 저장해 눈으로 확인할 수 있게 한다.
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const BASE = process.env.QA_URL ?? 'http://127.0.0.1:4180/BBS/';
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'void-fade-qa', 'local-boss-polish');
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const results = [];

function record(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail === undefined ? '' : ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`);
}

try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => consoleErrors.push(String(e)));

  await page.goto(`${BASE}?playtest=rampage`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: '전투 시작' }).click();

  // 예고 120f(2초) + 1구간 240f(4초) = 6.0초에 1→2구간 경계. 5.5초부터 1.2초간 프레임을 모은다.
  await page.waitForTimeout(5500);
  await page.screenshot({ path: join(OUT, '00-before-capture.png') });

  const capture = await page.evaluate(async () => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return { error: 'canvas 없음', series: [], frames: [] };
    const ctx = canvas.getContext('2d');
    if (!ctx) return { error: '2d 컨텍스트 없음', series: [], frames: [] };
    const series = [];
    const frames = [];
    const crops = [];
    const start = performance.now();
    return await new Promise((resolve) => {
      const tick = () => {
        const t = Math.round(performance.now() - start);
        const img = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        // 코어 중심(240,240) 반경 30~90px 고리 안만 본다 — 궤도 예고 링 등 다른 호박색 요소를 배제.
        let amber = 0;
        let cyan = 0;
        let bright = 0;
        const cx = 240;
        const cy = 240;
        for (let y = 150; y < 330; y += 1) {
          for (let x = 150; x < 330; x += 1) {
            const d = Math.hypot(x - cx, y - cy);
            if (d < 30 || d > 90) continue;
            const i = (y * canvas.width + x) * 4;
            const r = img[i];
            const g = img[i + 1];
            const b = img[i + 2];
            if (r > 150 && g > 110 && b < 120 && r - g < 80) amber += 1;
            if (b > 200 && g > 160 && r < 190) cyan += 1;
            if (r + g + b > 420) bright += 1;
          }
        }
        series.push({ t, amber, cyan, bright });
        if (t >= 380 && t <= 760 && frames.length < 24) {
          frames.push({ t, data: canvas.toDataURL('image/png') });
        }
        if (t >= 400 && t <= 760 && crops.length < 12 && t % 2 === 0) {
          // 차지 링은 '발동 순간의 플레이어 위치' 중심(대략 240,178) 근처에 생긴다. 2x 확대해 잘라 둔다.
          const zoom = document.createElement('canvas');
          zoom.width = 520;
          zoom.height = 520;
          const zctx = zoom.getContext('2d');
          if (zctx) {
            zctx.imageSmoothingEnabled = false;
            zctx.drawImage(canvas, 110, 40, 260, 260, 0, 0, 520, 520);
            crops.push({ t, data: zoom.toDataURL('image/png') });
          }
        }
        if (t < 1200) requestAnimationFrame(tick);
        else resolve({ series, frames, crops });
      };
      requestAnimationFrame(tick);
    });
  });

  if (capture.error) record('캔버스 프레임 캡처', false, capture.error);
  const series = capture.series ?? [];
  record('프레임 시계열 수집(40프레임 이상)', series.length >= 40, series.length);

  // 프레임 PNG 저장
  const saved = [];
  const savedCrops = [];
  for (const crop of capture.crops ?? []) {
    const file = join(OUT, `crop-${String(crop.t).padStart(4, '0')}ms.png`);
    writeFileSync(file, Buffer.from(crop.data.split(',')[1], 'base64'));
    savedCrops.push({ t: crop.t, file });
  }
  for (const frame of capture.frames ?? []) {
    const file = join(OUT, `frame-${String(frame.t).padStart(4, '0')}ms.png`);
    writeFileSync(file, Buffer.from(frame.data.split(',')[1], 'base64'));
    saved.push({ t: frame.t, file });
  }

  const ambers = series.map((s) => s.amber);
  const cyans = series.map((s) => s.cyan);
  const maxAmber = Math.max(...ambers);
  const minAmber = Math.min(...ambers);
  record('차지 링 화소가 실제로 검출됨(최대 100px 이상)', maxAmber > 100, { maxAmber, minAmber });
  record('안전 통로(청록) 화소가 검출됨(최대 100px 이상)', Math.max(...cyans) > 100, { maxCyan: Math.max(...cyans) });

  // 경계에서의 감소 폭: 최대값 이후 몇 프레임에 걸쳐 줄어드는지
  const peakIndex = ambers.indexOf(maxAmber);
  const dropFrames = [];
  for (let i = peakIndex + 1; i < ambers.length; i += 1) {
    if (ambers[i] < ambers[i - 1] - 15) dropFrames.push({ t: series[i].t, from: ambers[i - 1], to: ambers[i] });
  }
  record('경계 후 차지 링 화소가 단계적으로 감소(하드컷 아님: 감소 구간 2개 이상)', dropFrames.length >= 2, dropFrames.slice(0, 6));
  const finalAmber = ambers[ambers.length - 1];
  record('수집 구간 끝에서 차지 링 화소가 바닥(잔상 없음)', finalAmber < Math.max(40, maxAmber * 0.15), { finalAmber, maxAmber });

  record('콘솔 오류 0', consoleErrors.length === 0, consoleErrors.slice(0, 3));

  await page.screenshot({ path: join(OUT, '99-after-capture.png') });
  writeFileSync(
    join(OUT, 'result.json'),
    JSON.stringify({ base: BASE, at: new Date().toISOString(), series, dropFrames, frames: saved, crops: savedCrops, consoleErrors, results }, null, 2),
  );
  await context.close();
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${failed.length === 0 ? '✅' : '❌'} 차지 링 페이드 실측: 통과 ${results.length - failed.length} · 실패 ${failed.length} → ${OUT}/result.json`);
if (failed.length > 0) process.exitCode = 1;
