/**
 * Mirror S2 렌더 계측 (Playwright).
 *
 * 실행: npm run qa:mirror-s2  (먼저 `npx vite --host 127.0.0.1 --port 4191` 필요)
 * 환경: QA_URL(기본 http://127.0.0.1:4191/scripts/mirrorS2Harness.html) · QA_OUT
 *
 * 계측
 * - ME-14: 304px에서 예고선 두께(장치 픽셀). 보정 없음과 보정 있음 비교.
 * - R-1·R-4: 바닥 반사 위 예고 대비(α0.10/0.12/0.05).
 * - R-5: 이펙트 끄기에서 반사 0, 예고 화소 동일.
 * - 색각 3종: 예고 대비·본체/분신 색 분리.
 * - 304px 안전 여유: 게임 좌표는 불변, 장치 픽셀 환산값을 별도 기록.
 * - V-4·B4/B3 겹침: 캡처만(사람 판독은 미실시).
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const URL = process.env.QA_URL ?? 'http://127.0.0.1:4191/scripts/mirrorS2Harness.html';
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'mirror-s2', 'shots');
mkdirSync(OUT, { recursive: true });

const SCALE_304 = 304 / 480;

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1600, height: 1200 } });
const page = await context.newPage();
const consoleErrors = [];
page.on('console', (m) => {
  if (m.type() === 'error') consoleErrors.push(m.text());
});
page.on('pageerror', (e) => consoleErrors.push(String(e)));

const report = { url: URL, shots: [], me14: {}, r1: {}, r4: {}, r5: {}, colorBlind: {}, safety304: {}, consoleErrors };

try {
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__mirrorS2?.ready === true, null, { timeout: 20000 });
  const panels = await page.evaluate(() => window.__mirrorS2.panels);

  for (const panel of panels) {
    const canvas = page.locator(`canvas[data-panel="${panel.id}"]`);
    await canvas.scrollIntoViewIfNeeded();
    const file = join(OUT, `${panel.id}.png`);
    await canvas.screenshot({ path: file });
    report.shots.push({ id: panel.id, label: panel.label, file });
  }

  const ev = (fn, ...args) => page.evaluate(fn, ...args);

  // ME-14 — B1 띠 획 두께. x=150(개체·조각 없음), 띠 주변 y 330~430.
  report.me14 = {
    at480: await ev(() => window.__mirrorS2.thickness('me14-480', 150, 330, 430)),
    at304Compensated: await ev(() => window.__mirrorS2.thickness('me14-304', 150, 330, 430)),
    at304Naive: await ev(() => window.__mirrorS2.thickness('me14-304-naive', 150, 330, 430)),
    scale: SCALE_304,
    expectedNaiveDevicePx: 3 * SCALE_304,
    expectedCompensatedDevicePx: 3,
  };

  // R-1·R-4 — 반사 위 예고 대비(띠가 반사 영역 y≈365~395를 지난다).
  const region = [340, 420];
  report.r1 = {
    alpha010: await ev(([id, r]) => ({ contrast: window.__mirrorS2.contrast(id, r[0], r[1]), warn: window.__mirrorS2.warnStats(id, r[0], r[1]), bg: window.__mirrorS2.regionMean(id, r[0], r[1]) }), ['r1-a10', region]),
    target: 3.0,
  };
  report.r4 = {
    alpha012: await ev(([id, r]) => ({ contrast: window.__mirrorS2.contrast(id, r[0], r[1]), bg: window.__mirrorS2.regionMean(id, r[0], r[1]) }), ['r1-a12', region]),
    alpha005: await ev(([id, r]) => ({ contrast: window.__mirrorS2.contrast(id, r[0], r[1]), bg: window.__mirrorS2.regionMean(id, r[0], r[1]) }), ['r1-a05', region]),
    alpha010: await ev(([id, r]) => ({ contrast: window.__mirrorS2.contrast(id, r[0], r[1]), bg: window.__mirrorS2.regionMean(id, r[0], r[1]) }), ['r1-a10', region]),
  };

  // R-3·R-5 — 이펙트 켜기/끄기에서 예고 화소가 같은가(예고는 최상위 레이어 → 가림 0).
  report.r5 = {
    warnHashOn: await ev(() => window.__mirrorS2.warnHash('r1-a10')),
    warnHashOff: await ev(() => window.__mirrorS2.warnHash('r5-fx-off')),
    warnOn: await ev(([id, r]) => window.__mirrorS2.warnStats(id, r[0], r[1]), ['r1-a10', [300, 470]]),
    warnOff: await ev(([id, r]) => window.__mirrorS2.warnStats(id, r[0], r[1]), ['r5-fx-off', [300, 470]]),
    reflectMeanOn: await ev(([id, r]) => window.__mirrorS2.regionMean(id, r[0], r[1]), ['r1-a10', [322, 362]]),
    reflectMeanOff: await ev(([id, r]) => window.__mirrorS2.regionMean(id, r[0], r[1]), ['r5-fx-off', [322, 362]]),
    backgroundMean: await ev(([id, r]) => window.__mirrorS2.regionMean(id, r[0], r[1]), ['r5-fx-off', [322, 362]]),
  };

  // 색각 — 변환 패널(픽셀 변환)에서 본체/분신 분리와 대비.
  // 분류는 원본 패널에서 하고, 색만 시뮬레이션한다(변환 후 재분류하면 색이 바뀌어 분류가 무너진다).
  report.colorBlind.base = await ev(() => window.__mirrorS2.colorCheck('cb-base'));
  for (const kind of ['protanopia', 'deuteranopia', 'tritanopia']) {
    report.colorBlind[kind] = await ev((k) => window.__mirrorS2.colorCheck('cb-base', k), kind);
  }
  report.colorBlind.baseTarget = 3.0;

  const probe = await ev(() => window.__mirrorS2.dashProbe());
  report.dashProbe = probe;
  console.log('점선 진단(12/12, 폭24+3):', probe.runs.join(','));

  // B2·B3 형태 단서 — 본체 실선 / 분신 점선 (480·304)
  const D2 = Math.PI / 6;
  const b2Angle = Math.atan2(380 - 120, 0);
  const b2CloneAngle = b2Angle + D2;
  const b2BodyPoint = [240, 170];
  const b2ClonePoint = [120 + Math.cos(b2CloneAngle) * 40, 120 + Math.sin(b2CloneAngle) * 40];
  const b2Normal = [-Math.sin(b2Angle), Math.cos(b2Angle)];
  const b2CloneNormal = [-Math.sin(b2CloneAngle), Math.cos(b2CloneAngle)];
  report.shape = {
    b2Body480: await ev(() => window.__mirrorS2.lineDash('b2-body-480', 240, 140, 240, 250)),
    b2Clone480: await ev(() => window.__mirrorS2.lineDash('b2-clone-480', 120 + Math.cos(2.0944) * 20, 120 + Math.sin(2.0944) * 20, 120 + Math.cos(2.0944) * 140, 120 + Math.sin(2.0944) * 140)),
    b2Body304: await ev(() => window.__mirrorS2.lineDash('b2-body-304', 240, 140, 240, 250)),
    b2Clone304: await ev(() => window.__mirrorS2.lineDash('b2-clone-304', 120 + Math.cos(2.0944) * 20, 120 + Math.sin(2.0944) * 20, 120 + Math.cos(2.0944) * 140, 120 + Math.sin(2.0944) * 140)),
    b2BodyStroke304: await ev(() => window.__mirrorS2.lineStrokeBest('b2-body-304', 240, 140, 240, 250)),
    b2CloneStroke304: await ev(() => window.__mirrorS2.lineStrokeBest('b2-clone-304', 120 + Math.cos(2.0944) * 20, 120 + Math.sin(2.0944) * 20, 120 + Math.cos(2.0944) * 140, 120 + Math.sin(2.0944) * 140)),
    b3Body480: await ev(() => window.__mirrorS2.ringDash('b3-body-480', 240, 260, 96)),
    b3Clone480: await ev(() => window.__mirrorS2.ringDash('b3-clone-480', 110, 260, 96)),
    b3Body304: await ev(() => window.__mirrorS2.ringDash('b3-body-304', 240, 260, 96)),
    b3Clone304: await ev(() => window.__mirrorS2.ringDash('b3-clone-304', 110, 260, 96)),
    b3BodyStroke304: await ev(() => window.__mirrorS2.ringStrokeBest('b3-body-304', 240, 260, 96)),
    b3CloneStroke304: await ev(() => window.__mirrorS2.ringStrokeBest('b3-clone-304', 110, 260, 96)),
  };
  const mean = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);
  console.log('B2 304: 본체 조각', report.shape.b2Body304.segments.length, '/ 분신 조각', report.shape.b2Clone304.segments.length, '주기', report.shape.b2Clone304.period, 'px · 최대 간격', report.shape.b2Clone304.maxGap, 'px · on', report.shape.b2Clone304.onRatio);
  console.log('B3 304: 본체 조각', report.shape.b3Body304.segments.length, '/ 분신 조각', report.shape.b3Clone304.segments.length, '평균 간격', mean(report.shape.b3Clone304.gaps).toFixed(2), 'px');
  console.log('획 FWHM 304: B2 본체', report.shape.b2BodyStroke304.width, 'B2 분신', report.shape.b2CloneStroke304.width, 'B3 본체', report.shape.b3BodyStroke304.width, 'B3 분신', report.shape.b3CloneStroke304.width);
  report.pass = report.pass ?? {};
  report.pass.shape_solid_body = report.shape.b2Body304.segments.length <= 1 && report.shape.b3Body304.segments.length <= 1;
  report.pass.shape_dashed_clone = report.shape.b2Clone304.segments.length >= 4 && report.shape.b3Clone304.segments.length >= 4;
  report.pass.shape_stroke_ge2 = [report.shape.b2BodyStroke304, report.shape.b2CloneStroke304, report.shape.b3BodyStroke304, report.shape.b3CloneStroke304].every((s) => (s.width ?? 0) >= 2);

  // 304px 안전 여유 — 게임 좌표는 그대로(기계 판정 불변), 장치 픽셀 환산만 기록.
  report.safety304 = {
    gameCorridorPx: 40,
    gamePlayerDiameterPx: 14,
    deviceCorridorPx: Number((40 * SCALE_304).toFixed(2)),
    devicePlayerDiameterPx: Number((14 * SCALE_304).toFixed(2)),
    note: '스케일은 그리기 배율만 바꾼다. 판정 반지름·충돌·이동은 게임 좌표(480 기준) 그대로다.',
  };

  // V-4·겹침 — 구조 계측(사람 판독 아님).
  report.structure = {
    v4Mono480: await ev(() => ({ warn: window.__mirrorS2.warnStats('v4-mono-480', 0, 480), counts: window.__mirrorS2.records['v4-mono-480'] })),
    v4Mono304: await ev(() => ({ warn: window.__mirrorS2.warnStats('v4-mono-304', 0, 480), counts: window.__mirrorS2.records['v4-mono-304'] })),
    b4b3Mono: await ev(() => ({ counts: window.__mirrorS2.records['b4b3-mono-480'] })),
    bodyCloneMono: await ev(() => ({ counts: window.__mirrorS2.records['bodyclone-mono'] })),
  };

  console.log(
    `ME-14 두께: 480=${report.me14.at480.coverage.toFixed(2)}px · 304 보정=${report.me14.at304Compensated.coverage.toFixed(2)}px · 304 보정없음=${report.me14.at304Naive.coverage.toFixed(2)}px`,
  );
  console.log(`R-1 α0.10 대비: ${report.r1.alpha010.contrast.toFixed(2)}:1 (목표 3.0)`);
  console.log(`R-4 α0.12/0.05: ${report.r4.alpha012.contrast.toFixed(2)} / ${report.r4.alpha005.contrast.toFixed(2)}`);
  console.log(`R-5 예고 해시 동일: ${report.r5.warnHashOn === report.r5.warnHashOff} · 반사 평균 on/off ${report.r5.reflectMeanOn.toFixed(2)}/${report.r5.reflectMeanOff.toFixed(2)}`);
  for (const kind of ['protanopia', 'deuteranopia', 'tritanopia']) {
    const c = report.colorBlind[kind];
    console.log(`색각 ${kind}: 대비 ${c.contrast.toFixed(2)}:1 · 본체/분신 색거리 ${c.distance.toFixed(1)}`);
  }
  report.pass = {
    me14_304_ge2px: report.me14.at304Compensated.coverage >= 2,
    r1_contrast_ge3: report.r1.alpha010.contrast >= 3,
    r5_warning_unchanged: Math.abs(report.r5.warnOn.count - report.r5.warnOff.count) <= Math.max(2, report.r5.warnOn.count * 0.01),
    colorBlind_contrast_ge3: ['protanopia', 'deuteranopia', 'tritanopia'].every((k) => report.colorBlind[k].contrast >= 3),
  };
  console.log('판정:', JSON.stringify(report.pass));
} catch (error) {
  report.error = String(error);
  console.log('FAIL', String(error));
} finally {
  writeFileSync(join(OUT, '..', 'measurements.json'), JSON.stringify(report, null, 2));
  console.log(`저장: ${join(OUT, '..', 'measurements.json')} · 콘솔 오류 ${consoleErrors.length}건`);
  await browser.close();
}
process.exit(report.error ? 1 : 0);
