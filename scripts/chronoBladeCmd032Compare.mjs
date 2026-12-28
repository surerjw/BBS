/**
 * CMD-20261225-032 — 기준선 vs 후보 동일 tick 캡처 비교(상태 digest · 픽셀 차이 · 표시 영역 밖 변화 0).
 *
 * 실행 예:
 *   node scripts/chronoBladeCmd032Compare.mjs \
 *     --base .tmp-test/cap-baseline --cand .tmp-test/cap-b --out .tmp-test/compare-b.json
 *
 * - 같은 scenario+name 캡처를 짝지어 tick·상태 JSON·시나리오 digest를 비교한다.
 * - 480×480 캔버스 PNG는 브라우저에서 디코드해 premultiplied 채널 차이를 계산한다.
 * - 경고 검격(미발사 WarningLine) 표시 영역(반폭 19px + AA 여유 2px) 밖의 변경 픽셀을 위반으로 집계한다.
 *   (발사·잔광 표시는 변경 대상이 아니므로 허용 마스크에 포함하지 않는다 — 변경 0이어야 한다.)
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
const BASE = args.base;
const CAND = args.cand;
const OUT = args.out ?? 'compare.json';
if (!BASE || !CAND) { console.error('--base and --cand required'); process.exit(1); }

const b = JSON.parse(fs.readFileSync(path.join(BASE, 'result.json'), 'utf8'));
const c = JSON.parse(fs.readFileSync(path.join(CAND, 'result.json'), 'utf8'));
const candMap = new Map(c.captures.map((x) => [`${x.scenario}|${x.name}`, x]));
const pairs = [];
const missing = [];
for (const x of b.captures) {
  const y = candMap.get(`${x.scenario}|${x.name}`);
  if (!y) { missing.push(`${x.scenario}|${x.name}`); continue; }
  const baseFile = path.resolve(x.file.replace(/^docs\/data\/beta-643\/release\/p0\/visual\/[^/]+\//, ''));
  const candFile = path.resolve(y.file.replace(/^docs\/data\/beta-643\/release\/p0\/visual\/[^/]+\//, ''));
  // 결과 JSON의 file은 문서 경로이므로 실제 비교는 각 캡처 폴더에서 파일명으로 찾는다.
  const bf = path.join(BASE, path.basename(x.file));
  const cf = path.join(CAND, path.basename(y.file));
  pairs.push({
    scenario: x.scenario, name: x.name, tick: x.tick, view: !!x.view,
    baseFile: bf, candFile: cf,
    stateEqual: JSON.stringify(x.state) === JSON.stringify(y.state),
    tickEqual: x.tick === y.tick,
    blades: x.view ? null : (x.state?.blades ?? []),
    baseState: x.state, candState: y.state,
    baseCalls: x.frameCalls ?? null, candCalls: y.frameCalls ?? null,
    baseOps: x.frameCallsByOp ?? null, candOps: y.frameCallsByOp ?? null,
    hasBase: fs.existsSync(bf), hasCand: fs.existsSync(cf),
  });
}
const scenarioDigest = {};
for (const [id, sb] of Object.entries(b.scenarios)) {
  const sc = c.scenarios[id];
  if (!sc) continue;
  scenarioDigest[id] = {
    digestEqual: sb.digest?.sha256 === sc.digest?.sha256,
    frames: [sb.digest?.frames, sc.digest?.frames],
    baseSha: sb.digest?.sha256 ?? null, candSha: sc.digest?.sha256 ?? null,
    baseError: sb.error ?? null, candError: sc.error ?? null,
  };
}

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
await page.setContent('<!doctype html><html><body></body></html>');

async function diffChunk(items) {
  return page.evaluate(async (items) => {
    const load = async (b64) => {
      const blob = await (await fetch(`data:image/png;base64,${b64}`)).blob();
      const bmp = await createImageBitmap(blob);
      const cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height;
      const cx = cv.getContext('2d'); cx.drawImage(bmp, 0, 0);
      return cx.getImageData(0, 0, bmp.width, bmp.height);
    };
    const SQ2 = Math.SQRT2;
    const out = [];
    for (const it of items) {
      const A = await load(it.baseB64); const B = await load(it.candB64);
      const W = A.width, H = A.height; const a = A.data; const bb = B.data;
      if (W !== B.width || H !== B.height) { out.push({ sizeMismatch: [W, H, B.width, B.height] }); continue; }
      let any = 0, gt2 = 0, gt8 = 0, gt16 = 0, gt32 = 0, maxD = 0, sumAbs = 0;
      let minX = W, minY = H, maxX = -1, maxY = -1;
      let outsideMask = 0;
      const blades = it.blades ?? [];
      const sampleViolations = [];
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
            if (!it.view) {
              const px = x + 0.5; const py = y + 0.5;
              let inMask = false;
              for (const bl of blades) {
                const [orientation, pos, width, timer, fired] = bl;
                if (fired) continue;
                const half = (width / 2 + 6) + 2.0; // 판정 반폭 19 + AA 여유 2px
                let dist = Infinity;
                if (orientation === 'h') dist = Math.abs(py - pos);
                else if (orientation === 'v') dist = Math.abs(px - pos);
                else if (orientation === 'd1') dist = Math.abs(py - px) / SQ2;
                else dist = Math.abs(px + py - 480) / SQ2;
                if (dist <= half + 1.0) { inMask = true; break; }
              }
              if (!inMask) {
                outsideMask += 1;
                if (sampleViolations.length < 8) sampleViolations.push([x, y, d]);
              }
            }
          }
          if (d > 2) gt2 += 1; if (d > 8) gt8 += 1; if (d > 16) gt16 += 1; if (d > 32) gt32 += 1;
        }
      }
      out.push({
        diffPixels: any, diffPct: +((any / (W * H)) * 100).toFixed(3), gt2, gt8, gt16, gt32,
        maxChannelDelta: maxD, meanAbsPerChangedPixel: any ? +(sumAbs / (any * 4)).toFixed(2) : 0,
        bbox: any ? [minX, minY, maxX, maxY] : null, outsideMask, sampleViolations,
        w: W, h: H,
      });
    }
    return out;
  }, items);
}

const rows = [];
const CHUNK = 6;
for (let i = 0; i < pairs.length; i += CHUNK) {
  const part = pairs.slice(i, i + CHUNK).filter((p) => p.hasBase && p.hasCand);
  if (part.length === 0) continue;
  const payload = part.map((p) => ({
    baseB64: fs.readFileSync(p.baseFile).toString('base64'),
    candB64: fs.readFileSync(p.candFile).toString('base64'),
    blades: p.blades, view: p.view,
  }));
  const res = await diffChunk(payload);
  for (let j = 0; j < part.length; j += 1) {
    const p = part[j];
    rows.push({
      scenario: p.scenario, name: p.name, tick: p.tick, view: p.view,
      stateEqual: p.stateEqual, tickEqual: p.tickEqual,
      baseCalls: p.baseCalls, candCalls: p.candCalls,
      ...res[j],
    });
  }
}
await browser.close();

const byScenario = {};
for (const r of rows) {
  if (!byScenario[r.scenario]) byScenario[r.scenario] = { captures: 0, stateEqual: 0, tickEqual: 0, diffPixels: 0, maxChannelDelta: 0, outsideMask: 0, viewCaptures: 0, mismatch: [] };
  const s = byScenario[r.scenario];
  s.captures += 1;
  if (r.stateEqual) s.stateEqual += 1; else s.mismatch.push({ name: r.name, what: 'state' });
  if (r.tickEqual) s.tickEqual += 1;
  if (r.view) s.viewCaptures += 1;
  if (r.diffPixels > s.maxChannelDelta) s.maxChannelDelta = r.maxChannelDelta;
  s.diffPixels += r.diffPixels ?? 0;
  s.outsideMask += r.outsideMask ?? 0;
  if (r.outsideMask > 0) s.mismatch.push({ name: r.name, what: 'outsideMask', count: r.outsideMask });
  if (r.stateEqual === false) s.mismatch.push({ name: r.name, what: 'state' });
}
const summary = {
  base: BASE, cand: CAND, generatedAt: new Date().toISOString(),
  capturesCompared: rows.length, missing: missing.length,
  stateEqualAll: rows.every((r) => r.stateEqual) && rows.length > 0,
  tickEqualAll: rows.every((r) => r.tickEqual),
  outsideMaskTotal: rows.reduce((a, r) => a + (r.outsideMask ?? 0), 0),
  scenarioDigestAllEqual: Object.values(scenarioDigest).every((d) => d.digestEqual),
  maxChannelDelta: rows.reduce((m, r) => Math.max(m, r.maxChannelDelta ?? 0), 0),
  byScenario, scenarioDigest,
};
fs.mkdirSync(path.dirname(path.resolve(OUT)), { recursive: true });
fs.writeFileSync(OUT, `${JSON.stringify({ summary, rows }, null, 2)}\n`);
console.log(`compare ${path.basename(BASE)} -> ${path.basename(CAND)}: captures=${rows.length} stateEqualAll=${summary.stateEqualAll} digestAll=${summary.scenarioDigestAllEqual} outsideMask=${summary.outsideMaskTotal} maxDelta=${summary.maxChannelDelta} missing=${missing.length}`);
for (const [id, s] of Object.entries(byScenario)) console.log(`  ${id}: cap=${s.captures} state=${s.stateEqual}/${s.captures} outsideMask=${s.outsideMask} diffPx=${s.diffPixels} maxΔ=${s.maxChannelDelta}`);
if (missing.length) console.log('missing:', missing.join(', '));
