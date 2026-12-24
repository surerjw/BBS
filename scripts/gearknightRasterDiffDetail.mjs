/**
 * CMD-20261225-010 P3 — 실게임 동일 tick 캡처(480×480 PNG) 픽셀 차이 정밀 비교.
 *   baseline equiv-game 캡처와 후보 캡처를 디코드해 premultiplied(보이는) 채널 차이를 집계한다.
 *   · 변경 픽셀 수/비율 · gt2/gt8/gt16/gt32 · 최대 채널 차이 · 평균 차이 · 위치 bbox · 시나리오별 요약
 * 실행 예:
 *   node scripts/gearknightRasterDiffDetail.mjs --base docs/.../equiv-game/baseline --cand docs/.../equiv-game/a --out docs/.../equiv-game/detail-a.json
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const args = {};
for (let i = 2; i < process.argv.length; i += 1) {
  const k = process.argv[i];
  if (!k.startsWith('--')) continue;
  const next = process.argv[i + 1];
  if (next === undefined || next.startsWith('--')) args[k.slice(2)] = true;
  else { args[k.slice(2)] = next; i += 1; }
}
const BASE = args.base; const CAND = args.cand; const OUT = args.out;
const b = JSON.parse(fs.readFileSync(path.join(BASE, 'result.json'), 'utf8'));
const c = JSON.parse(fs.readFileSync(path.join(CAND, 'result.json'), 'utf8'));
const ck = new Map(c.captures.map((x) => [`${x.scenario}|${x.tickWanted}`, x]));

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
await page.setContent('<!doctype html><html><body></body></html>');
const pairs = [];
for (const x of b.captures) {
  const y = ck.get(`${x.scenario}|${x.tickWanted}`);
  if (!y) continue;
  const bf = path.join(BASE, path.basename(x.file));
  const cf = path.join(CAND, path.basename(y.file));
  if (!fs.existsSync(bf) || !fs.existsSync(cf)) continue;
  pairs.push({
    scenario: x.scenario, tickWanted: x.tickWanted,
    shaSame: x.pngSha256 === y.pngSha256, stateSame: JSON.stringify(x.state) === JSON.stringify(y.state),
    frameCalls: [x.frameCalls, y.frameCalls], canvasCreate: [x.canvasCreate, y.canvasCreate],
    baseB64: fs.readFileSync(bf).toString('base64'), candB64: fs.readFileSync(cf).toString('base64'),
  });
}
const rows = [];
try {
  const chunk = 8;
  for (let i = 0; i < pairs.length; i += chunk) {
    const part = pairs.slice(i, i + chunk);
    const res = await page.evaluate(async (items) => {
      const load = async (b64) => {
        const blob = await (await fetch(`data:image/png;base64,${b64}`)).blob();
        const bmp = await createImageBitmap(blob);
        const cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height;
        const cx = cv.getContext('2d'); cx.drawImage(bmp, 0, 0);
        return cx.getImageData(0, 0, bmp.width, bmp.height);
      };
      const out = [];
      for (const it of items) {
        const A = await load(it.baseB64); const B = await load(it.candB64);
        const W = A.width, H = A.height; const a = A.data, bb = B.data;
        let any = 0, gt2 = 0, gt8 = 0, gt16 = 0, gt32 = 0, maxD = 0, sumAbs = 0;
        let minX = W, minY = H, maxX = -1, maxY = -1;
        for (let y = 0; y < H; y += 1) {
          for (let x = 0; x < W; x += 1) {
            const k = (y * W + x) * 4;
            const a0 = a[k + 3], b0 = bb[k + 3];
            const d0 = Math.abs(Math.round((a[k] * a0) / 255) - Math.round((bb[k] * b0) / 255));
            const d1 = Math.abs(Math.round((a[k + 1] * a0) / 255) - Math.round((bb[k + 1] * b0) / 255));
            const d2 = Math.abs(Math.round((a[k + 2] * a0) / 255) - Math.round((bb[k + 2] * b0) / 255));
            const d3 = Math.abs(a0 - b0);
            const d = Math.max(d0, d1, d2, d3);
            if (d > 0) {
              any += 1; sumAbs += d0 + d1 + d2 + d3; if (d > maxD) maxD = d;
              if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
            }
            if (d > 2) gt2 += 1; if (d > 8) gt8 += 1; if (d > 16) gt16 += 1; if (d > 32) gt32 += 1;
          }
        }
        out.push({ diffPixels: any, diffPct: +((any / (W * H)) * 100).toFixed(3), gt2, gt8, gt16, gt32, maxChannelDelta: maxD, meanAbsPerChangedPixel: any ? +(sumAbs / (any * 4)).toFixed(2) : 0, bbox: any ? [minX, minY, maxX, maxY] : null });
      }
      return out;
    }, part.map((p) => ({ baseB64: p.baseB64, candB64: p.candB64 })));
    part.forEach((p, j) => {
      const { baseB64, candB64, ...meta } = p;
      rows.push({ ...meta, ...res[j] });
    });
  }
} finally {
  await browser.close();
}

const byScenario = {};
for (const r of rows) {
  const sc = r.scenario;
  const s = byScenario[sc] || (byScenario[sc] = { captures: 0, exact: 0, diffPixelsSum: 0, diffPctMax: 0, gt16Sum: 0, maxChannelDeltaMax: 0 });
  s.captures += 1; if (r.diffPixels === 0) s.exact += 1;
  s.diffPixelsSum += r.diffPixels; s.diffPctMax = Math.max(s.diffPctMax, r.diffPct); s.gt16Sum += r.gt16;
  s.maxChannelDeltaMax = Math.max(s.maxChannelDeltaMax, r.maxChannelDelta);
}
const changed = rows.filter((r) => r.diffPixels > 0).sort((a, b2) => b2.diffPixels - a.diffPixels);
const pctSorted = rows.map((r) => r.diffPct).sort((a, b2) => a - b2);
const med = pctSorted[Math.floor(pctSorted.length / 2)];
const doc = {
  generatedAt: new Date().toISOString(),
  base: BASE, cand: CAND,
  method: '실게임 동일 tick 480×480 PNG 캡처 · premultiplied(색×alpha/255, alpha) 채널 차이 · 0=완전 일치',
  totals: {
    captures: rows.length, exact: rows.filter((r) => r.diffPixels === 0).length, changed: changed.length,
    stateDiffs: rows.filter((r) => !r.stateSame).length,
    diffPctMedian: med, diffPctMax: Math.max(...rows.map((r) => r.diffPct)),
    maxChannelDeltaOverall: Math.max(...rows.map((r) => r.maxChannelDelta)),
    gt16Total: rows.reduce((a, r) => a + r.gt16, 0), gt32Total: rows.reduce((a, r) => a + r.gt32, 0),
    pixelsTotal: rows.length * 480 * 480,
  },
  byScenario,
  topChanged: changed.slice(0, 12).map((r) => ({ scenario: r.scenario, tickWanted: r.tickWanted, diffPixels: r.diffPixels, diffPct: r.diffPct, gt8: r.gt8, gt16: r.gt16, maxChannelDelta: r.maxChannelDelta })),
  rows,
};
fs.writeFileSync(OUT, `${JSON.stringify(doc, null, 2)}\n`);
console.log(`detail ${path.basename(OUT)}: exact ${doc.totals.exact}/${doc.totals.captures} · changed ${doc.totals.changed} · median diff% ${med} · max diff% ${doc.totals.diffPctMax} · maxΔ ${doc.totals.maxChannelDeltaOverall} · gt16 ${doc.totals.gt16Total} · stateDiffs ${doc.totals.stateDiffs}`);
