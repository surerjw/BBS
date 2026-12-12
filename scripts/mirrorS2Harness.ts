/**
 * Mirror S2 렌더 하네스 (테스트 전용 · 게임 진입점 아님).
 *
 * vite dev 서버에서만 열린다:
 *   npx vite --host 127.0.0.1 --port 4191 → /scripts/mirrorS2Harness.html
 *
 * 실제 엔진(`mirrorProgram`)과 실제 렌더러(`drawMirrorScene`)로 캔버스를 그린다.
 * S2 검증: 304px 배율·ME-14 선 두께, R-1~R-5 대비, 색각 시뮬레이션, V-4 흑백 판독용 캡처.
 * Playwright(`npm run qa:mirror-s2`)가 각 캔버스를 PNG로 저장하고 픽셀을 계측한다.
 */
import { drawMirrorScene, simulateColorBlind, type WarningDrawRecord } from '../src/game/mirrorRender';
import { mirrorProgram, type MirrorProgram } from '../src/game/mirrorBoss';

type ColorKind = 'protanopia' | 'deuteranopia' | 'tritanopia';

interface Panel {
  id: string;
  label: string;
  program: MirrorProgram;
  frame: number;
  monochrome?: boolean;
  fx?: boolean;
  size?: 304 | 480;
  /** 색각 변환 패널이면 종류. */
  colorBlind?: ColorKind;
  reflectionAlpha?: number;
  /** 304px에서 선 두께 보정을 끈다(ME-14 비교용). */
  naive?: boolean;
  caption: string;
}

const PLAYER = { x: 240, y: 380 };
const imp1 = mirrorProgram('impossible', 1, PLAYER);
const imp4 = mirrorProgram('impossible', 4, PLAYER);
const hard1 = mirrorProgram('hard', 1, PLAYER);
const hard3 = mirrorProgram('hard', 3, PLAYER);
const normal3 = mirrorProgram('normal', 3, PLAYER);
const b4 = hard3.units.find((u) => u.id === 'B4')!;
const b4Mid = b4.warnStart + Math.floor(b4.warnFrames * 0.7);

const panels: Panel[] = [
  // ME-14 — B1 띠가 플레이어 높이(380)를 지나며 바닥 반사와 겹치는 장면. 개체 3(분신 2) + 이펙트 켜짐.
  { id: 'me14-480', label: 'ME-14 B1 띠 480px', program: imp1, frame: 20, caption: '480px · B1 띠 · 개체 3 · 반사 켜짐' },
  { id: 'me14-304', label: 'ME-14 B1 띠 304px (두께 보정)', program: imp1, frame: 20, size: 304, caption: '304px · 선 두께 보정' },
  { id: 'me14-304-naive', label: 'ME-14 B1 띠 304px (보정 없음)', program: imp1, frame: 20, size: 304, naive: true, caption: '304px · 보정 없음' },
  // R-1·R-4 — 반사 알파 비교(같은 프레임).
  { id: 'r1-a10', label: 'R-1 반사 α0.10 위 B1 띠', program: imp4, frame: 20, caption: '반사 α0.10 — 예고 대비' },
  { id: 'r1-a12', label: 'R-4 반사 α0.12 위 B1 띠', program: imp4, frame: 20, reflectionAlpha: 0.12, caption: '반사 α0.12 — 예고 대비' },
  { id: 'r1-a05', label: 'R-4 반사 α0.05 위 B1 띠', program: imp4, frame: 20, reflectionAlpha: 0.05, caption: '반사 α0.05 — 예고 대비' },
  // R-5 — 이펙트 끄기.
  { id: 'r5-fx-off', label: 'R-5 이펙트 끄기', program: imp4, frame: 20, fx: false, caption: '이펙트 끄기 — 반사 0' },
  // 색각 — B3 본체+분신 예고가 동시에(290f), B4 확정 경로도 살아 있음.
  { id: 'cb-base', label: '색각 원본 290f', program: imp4, frame: 290, caption: '원본 — 본체 은백 / 분신 자홍' },
  { id: 'cb-protanopia', label: '제1색각(적록)', program: imp4, frame: 290, colorBlind: 'protanopia', caption: 'protanopia 시뮬레이션' },
  { id: 'cb-deuteranopia', label: '제2색각(적록)', program: imp4, frame: 290, colorBlind: 'deuteranopia', caption: 'deuteranopia 시뮬레이션' },
  { id: 'cb-tritanopia', label: '제3색각(청황)', program: imp4, frame: 290, colorBlind: 'tritanopia', caption: 'tritanopia 시뮬레이션' },
  // V-4 — B4 흑백 단일 예고.
  { id: 'v4-mono-480', label: 'V-4 B4 흑백 480px', program: hard3, frame: b4Mid, monochrome: true, caption: 'B4 흑백 — 예고 1개로 읽히는가' },
  { id: 'v4-mono-304', label: 'V-4 B4 흑백 304px', program: hard3, frame: b4Mid, size: 304, monochrome: true, caption: 'B4 흑백 304px' },
  // B4·B3 겹침 판독.
  { id: 'b4b3-480', label: 'B4+B3 겹침 270f', program: imp4, frame: 270, caption: 'B4(1도형) + B3(1도형)' },
  { id: 'b4b3-mono-480', label: 'B4+B3 겹침 흑백', program: imp4, frame: 270, monochrome: true, caption: '겹침 흑백 480px' },
  { id: 'b4b3-mono-304', label: 'B4+B3 겹침 흑백 304px', program: imp4, frame: 270, size: 304, monochrome: true, caption: '겹침 흑백 304px' },
  // B2·B3 형태 단서(S2 보완).
  { id: 'b2-body-480', label: 'B2 본체 예고(실선)', program: mirrorProgram('easy', 2, PLAYER), frame: 20, caption: 'B2 본체 — 실선' },
  { id: 'b2-body-304', label: 'B2 본체 304px', program: mirrorProgram('easy', 2, PLAYER), frame: 20, size: 304, caption: 'B2 본체 304px — 실선' },
  { id: 'b2-clone-480', label: 'B2 분신 예고(점선)', program: mirrorProgram('easy', 2, PLAYER), frame: 70, caption: 'B2 분신 — 점선' },
  { id: 'b2-clone-304', label: 'B2 분신 304px', program: mirrorProgram('easy', 2, PLAYER), frame: 70, size: 304, caption: 'B2 분신 304px — 점선' },
  { id: 'b3-body-480', label: 'B3 본체 예고(실선)', program: normal3, frame: 20, caption: 'B3 본체 — 실선 링·코어' },
  { id: 'b3-body-304', label: 'B3 본체 304px', program: normal3, frame: 20, size: 304, caption: 'B3 본체 304px' },
  { id: 'b3-clone-480', label: 'B3 분신 예고(점선)', program: normal3, frame: 60, caption: 'B3 분신 — 점선 링·코어' },
  { id: 'b3-clone-304', label: 'B3 분신 304px', program: normal3, frame: 60, size: 304, caption: 'B3 분신 304px' },
  // 본체/분신 형태 단서(색 제거).
  { id: 'bodyclone-480', label: '본체 실선 / 분신 점선', program: hard1, frame: 34, caption: '어려움 1단계 34f — 본체 실선 / 분신 점선' },
  { id: 'bodyclone-mono', label: '본체/분신 흑백', program: hard1, frame: 34, monochrome: true, caption: '흑백 — 형태 단서만' },
];

interface HarnessApi {
  ready: boolean;
  panels: Array<{ id: string; label: string }>;
  records: Record<string, WarningDrawRecord[]>;
  /** 세로 열에서 예고선 획의 두께(연속 행 수)와 유효 두께(휘도 합/255). */
  thickness: (id: string, x: number, y0: number, y1: number) => { run: number; coverage: number; peak: number };
  /** 영역 평균 휘도(0~255). */
  regionMean: (id: string, y0: number, y1: number) => number;
  /** 영역의 예고 화소 수와 휘도 합. */
  warnStats: (id: string, y0: number, y1: number) => { count: number; mean: number };
  /** 영역 안 예고 화소 대비(상대휘도 비). */
  contrast: (id: string, y0: number, y1: number) => number;
  /** 색각 시뮬레이션 후 본체/분신 예고 색 분리와 대비. */
  colorCheck: (id: string, kind?: ColorKind) => {
    bodyRgb: [number, number, number];
    cloneRgb: [number, number, number];
    distance: number;
    contrast: number;
  };
  /** 예고 화소 지문(이펙트 켜기/끄기 비교 — R-3·R-5). */
  warnHash: (id: string) => string;
  /** 캔버스 점선 동작 진단(두꺼운 선 + 점선). */
  dashProbe: () => { runs: number[]; lums: number[] };
  /** 궤도 링을 따라 점선 조각/간격 길이(장치 px). */
  ringDash: (id: string, cx: number, cy: number, r: number) => { segments: number[]; gaps: number[] };
  /** 직선 예고를 따라 점선 조각/간격 길이(장치 px). */
  lineDash: (id: string, x0: number, y0: number, x1: number, y1: number) => { segments: number[]; gaps: number[]; period?: number; maxGap?: number; onRatio?: number };
  /** 궤도 링 획의 두께(장치 px, 반값 기준). */
  ringStroke: (id: string, cx: number, cy: number, r: number, theta: number) => { coverage: number; peak: number; width?: number };
  /** 임의 지점에서 법선 방향 획 두께(장치 px). */
  strokeAt: (id: string, x: number, y: number, nx: number, ny: number) => { coverage: number; peak: number; width?: number };
  /** 직선 위에서 가장 밝은 지점의 수직 두께(점선 사이를 피한다). */
  lineStrokeBest: (id: string, x0: number, y0: number, x1: number, y1: number) => { coverage: number; peak: number };
  /** 링 둘레에서 가장 밝은 지점의 방사 두께. */
  ringStrokeBest: (id: string, cx: number, cy: number, r: number) => { coverage: number; peak: number };
}

declare global {
  interface Window {
    __mirrorS2: HarnessApi;
  }
}

const wrap = document.getElementById('panels')!;
const records: Record<string, WarningDrawRecord[]> = {};

function getCanvas(id: string): HTMLCanvasElement | null {
  return document.querySelector<HTMLCanvasElement>(`canvas[data-panel="${id}"]`);
}

function getData(id: string): ImageData | null {
  const canvas = getCanvas(id);
  if (!canvas) return null;
  return canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
}

function lum(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function relLum(v: number): number {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** 서브픽셀 이중선형 샘플 — 대각선 획의 계단 현상을 줄인다. */
function sampleLum(img: ImageData, fx: number, fy: number): number {
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(img.width - 1, x0 + 1);
  const y1 = Math.min(img.height - 1, y0 + 1);
  const tx = fx - x0;
  const ty = fy - y0;
  const at = (x: number, y: number) => {
    const i = (y * img.width + x) * 4;
    return lum(img.data[i], img.data[i + 1], img.data[i + 2]);
  };
  const top = at(Math.max(0, x0), Math.max(0, y0)) * (1 - tx) + at(x1, Math.max(0, y0)) * tx;
  const bot = at(Math.max(0, x0), y1) * (1 - tx) + at(x1, y1) * tx;
  return top * (1 - ty) + bot * ty;
}

function ratio(a: number, b: number): number {
  const la = relLum(a);
  const lb = relLum(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function isBodyWarn(r: number, g: number, b: number): boolean {
  return r > 180 && g > 190 && b > 190;
}
function isCloneWarn(r: number, g: number, b: number): boolean {
  return r > 180 && g > 60 && g < 175 && b > 120 && b < 220;
}

const api: HarnessApi = {
  ready: false,
  panels: panels.map((p) => ({ id: p.id, label: p.label })),
  records,
  thickness(id, x, y0, y1) {
    const img = getData(id);
    if (!img) return { run: 0, coverage: 0, peak: 0 };
    const canvas = getCanvas(id)!;
    const sx = Math.round((x / 480) * canvas.width);
    const sy = canvas.height / 480;
    const start = Math.round(y0 * sy);
    const end = Math.round(y1 * sy);
    const rows: number[] = [];
    for (let y = start; y < end; y += 1) {
      const i = (y * img.width + sx) * 4;
      rows.push(lum(img.data[i], img.data[i + 1], img.data[i + 2]));
    }
    let peak = 0;
    let peakAt = -1;
    rows.forEach((l, idx) => {
      if (l > peak) {
        peak = l;
        peakAt = idx;
      }
    });
    if (peakAt < 0 || peak < 40) return { run: 0, coverage: 0, peak };
    // 획 하나만 본다: 피크를 포함한 연속 구간을 반값(또는 48) 위로 확장.
    const threshold = Math.max(48, peak * 0.55);
    let lo = peakAt;
    let hi = peakAt;
    while (lo - 1 >= 0 && rows[lo - 1] >= threshold) lo -= 1;
    while (hi + 1 < rows.length && rows[hi + 1] >= threshold) hi += 1;
    let coverage = 0;
    for (let idx = lo; idx <= hi; idx += 1) coverage += Math.min(1, rows[idx] / 255);
    return { run: hi - lo + 1, coverage, peak };
  },
  regionMean(id, y0, y1) {
    const img = getData(id);
    if (!img) return 0;
    let sum = 0;
    let n = 0;
    const sy = img.height / 480;
    for (let y = Math.max(0, Math.round(y0 * sy)); y < Math.min(img.height, Math.round(y1 * sy)); y += 1) {
      for (let x = 0; x < img.width; x += 1) {
        const i = (y * img.width + x) * 4;
        sum += lum(img.data[i], img.data[i + 1], img.data[i + 2]);
        n += 1;
      }
    }
    return n ? sum / n : 0;
  },
  warnStats(id, y0, y1) {
    const img = getData(id);
    if (!img) return { count: 0, mean: 0 };
    const mono = panels.find((p) => p.id === id)?.monochrome ?? false;
    let count = 0;
    let sum = 0;
    const sy = img.height / 480;
    for (let y = Math.max(0, Math.round(y0 * sy)); y < Math.min(img.height, Math.round(y1 * sy)); y += 1) {
      for (let x = 0; x < img.width; x += 1) {
        const i = (y * img.width + x) * 4;
        const r = img.data[i];
        const g = img.data[i + 1];
        const b = img.data[i + 2];
        const hit = mono ? lum(r, g, b) > 175 : isBodyWarn(r, g, b) || isCloneWarn(r, g, b);
        if (hit) {
          count += 1;
          sum += lum(r, g, b);
        }
      }
    }
    return { count, mean: count ? sum / count : 0 };
  },
  contrast(id, y0, y1) {
    const img = getData(id);
    if (!img) return 0;
    const mono = panels.find((p) => p.id === id)?.monochrome ?? false;
    let warnSum = 0;
    let warnN = 0;
    let bgSum = 0;
    let bgN = 0;
    const sy = img.height / 480;
    for (let y = Math.max(0, Math.round(y0 * sy)); y < Math.min(img.height, Math.round(y1 * sy)); y += 1) {
      for (let x = 0; x < img.width; x += 1) {
        const i = (y * img.width + x) * 4;
        const r = img.data[i];
        const g = img.data[i + 1];
        const b = img.data[i + 2];
        const l = lum(r, g, b);
        const hit = mono ? l > 175 : isBodyWarn(r, g, b) || isCloneWarn(r, g, b);
        if (hit) {
          warnSum += l;
          warnN += 1;
        } else {
          bgSum += l;
          bgN += 1;
        }
      }
    }
    if (!warnN || !bgN) return 0;
    return ratio(warnSum / warnN, bgSum / bgN);
  },
  colorCheck(id, kind) {
    const img = getData(id);
    if (!img) return { bodyRgb: [0, 0, 0], cloneRgb: [0, 0, 0], distance: 0, contrast: 0 };
    let br = 0, bg = 0, bb = 0, bn = 0;
    let cr = 0, cg = 0, cb = 0, cn = 0;
    let bgLumSum = 0;
    let bgLumN = 0;
    for (let i = 0; i < img.data.length; i += 4) {
      const r = img.data[i];
      const g = img.data[i + 1];
      const b = img.data[i + 2];
      if (isBodyWarn(r, g, b)) {
        br += r; bg += g; bb += b; bn += 1;
      } else if (isCloneWarn(r, g, b)) {
        cr += r; cg += g; cb += b; cn += 1;
      } else {
        bgLumSum += lum(r, g, b);
        bgLumN += 1;
      }
    }
    const body: [number, number, number] = bn ? [br / bn, bg / bn, bb / bn] : [0, 0, 0];
    const clone: [number, number, number] = cn ? [cr / cn, cg / cn, cb / cn] : [0, 0, 0];
    let b2 = body;
    let c2 = clone;
    if (kind) {
      const m = {
        protanopia: [0.567, 0.433, 0, 0.558, 0.442, 0, 0, 0.242, 0.758],
        deuteranopia: [0.625, 0.375, 0, 0.7, 0.3, 0, 0, 0.3, 0.7],
        tritanopia: [0.95, 0.05, 0, 0, 0.433, 0.567, 0, 0.475, 0.525],
      }[kind];
      const tx = (c: [number, number, number]): [number, number, number] => [
        m[0] * c[0] + m[1] * c[1] + m[2] * c[2],
        m[3] * c[0] + m[4] * c[1] + m[5] * c[2],
        m[6] * c[0] + m[7] * c[1] + m[8] * c[2],
      ];
      b2 = tx(body);
      c2 = tx(clone);
    }
    const distance = bn && cn ? Math.hypot(b2[0] - c2[0], b2[1] - c2[1], b2[2] - c2[2]) : 0;
    const bgMean = bgLumN ? bgLumSum / bgLumN : 0;
    return { bodyRgb: b2.map(Math.round) as [number, number, number], cloneRgb: c2.map(Math.round) as [number, number, number], distance, contrast: ratio(lum(b2[0], b2[1], b2[2]), bgMean) };
  },
  ringDash(id, cx, cy, r) {
    const canvas = getCanvas(id);
    const img = canvas ? getData(id) : null;
    if (!canvas || !img) return { segments: [], gaps: [] };
    const sx = canvas.width / 480;
    const n = 1440;
    const on: boolean[] = [];
    for (let i = 0; i < n; i += 1) {
      const th = (i / n) * Math.PI * 2;
      on.push(sampleLum(img, (cx + Math.cos(th) * r) * sx, (cy + Math.sin(th) * r) * sx) >= 70);
    }
    // 원형 배열의 run-length. 첫/끝이 이어지면 합친다.
    const runs: Array<{ on: boolean; len: number }> = [];
    for (const v of on) {
      if (runs.length && runs[runs.length - 1].on === v) runs[runs.length - 1].len += 1;
      else runs.push({ on: v, len: 1 });
    }
    if (runs.length > 1 && runs[0].on === runs[runs.length - 1].on) {
      runs[0].len += runs[runs.length - 1].len;
      runs.pop();
    }
    const arc = ((Math.PI * 2 * r) / n) * sx;
    return {
      segments: runs.filter((v) => v.on).map((v) => Number((v.len * arc).toFixed(2))),
      gaps: runs.filter((v) => !v.on).map((v) => Number((v.len * arc).toFixed(2))),
    };
  },
  lineDash(id, x0, y0, x1, y1) {
    const canvas = getCanvas(id);
    const img = canvas ? getData(id) : null;
    if (!canvas || !img) return { segments: [], gaps: [] };
    const sx = canvas.width / 480;
    const len = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(60, Math.round(len * 4));
    const on: boolean[] = [];
    for (let i = 0; i <= n; i += 1) {
      const p = i / n;
      on.push(sampleLum(img, (x0 + (x1 - x0) * p) * sx, (y0 + (y1 - y0) * p) * sx) >= 70);
    }
    const runs: Array<{ on: boolean; len: number }> = [];
    for (const v of on) {
      if (runs.length && runs[runs.length - 1].on === v) runs[runs.length - 1].len += 1;
      else runs.push({ on: v, len: 1 });
    }
    const step = (len / n) * sx;
    let lo = 0;
    let hi = runs.length - 1;
    while (lo <= hi && !runs[lo].on) lo += 1;
    while (hi >= lo && !runs[hi].on) hi -= 1;
    const core = runs.slice(lo, hi + 1);
    const segments = core.filter((v) => v.on).map((v) => Number((v.len * step).toFixed(2)));
    const gaps = core.filter((v) => !v.on).map((v) => Number((v.len * step).toFixed(2)));
    const total = segments.reduce((a, b) => a + b, 0) + gaps.reduce((a, b) => a + b, 0);
    return {
      segments,
      gaps,
      period: segments.length ? Number((total / segments.length).toFixed(2)) : 0,
      maxGap: gaps.length ? Math.max(...gaps) : 0,
      onRatio: total ? Number((segments.reduce((a, b) => a + b, 0) / total).toFixed(2)) : 0,
    };
  },
  ringStroke(id, cx, cy, r, theta) {
    const canvas = getCanvas(id);
    const img = canvas ? getData(id) : null;
    if (!canvas || !img) return { coverage: 0, peak: 0 };
    const sx = canvas.width / 480;
    const rows: number[] = [];
    for (let rad = r - 10; rad <= r + 10; rad += 0.25) {
      rows.push(sampleLum(img, (cx + Math.cos(theta) * rad) * sx, (cy + Math.sin(theta) * rad) * sx));
    }
    let peak = 0;
    let peakAt = 0;
    rows.forEach((l, i) => {
      if (l > peak) {
        peak = l;
        peakAt = i;
      }
    });
    const threshold = Math.max(48, peak * 0.55);
    let lo = peakAt;
    let hi = peakAt;
    while (lo - 1 >= 0 && rows[lo - 1] >= threshold) lo -= 1;
    while (hi + 1 < rows.length && rows[hi + 1] >= threshold) hi += 1;
    let coverage = 0;
    for (let i = lo; i <= hi; i += 1) coverage += Math.min(1, rows[i] / 255);
    return { coverage: Number((coverage * 0.25 * sx).toFixed(2)), peak, width: Number(((hi - lo + 1) * 0.25 * sx).toFixed(2)) };
  },
  strokeAt(id, x, y, nx, ny) {
    const canvas = getCanvas(id);
    const img = canvas ? getData(id) : null;
    if (!canvas || !img) return { coverage: 0, peak: 0 };
    const sx = canvas.width / 480;
    const rows: number[] = [];
    for (let t = -10; t <= 10; t += 0.25) {
      rows.push(sampleLum(img, (x + nx * t) * sx, (y + ny * t) * sx));
    }
    let peak = 0;
    let peakAt = 0;
    rows.forEach((l, i) => {
      if (l > peak) {
        peak = l;
        peakAt = i;
      }
    });
    const threshold = Math.max(48, peak * 0.55);
    let lo = peakAt;
    let hi = peakAt;
    while (lo - 1 >= 0 && rows[lo - 1] >= threshold) lo -= 1;
    while (hi + 1 < rows.length && rows[hi + 1] >= threshold) hi += 1;
    let coverage = 0;
    for (let i = lo; i <= hi; i += 1) coverage += Math.min(1, rows[i] / 255);
    return { coverage: Number((coverage * 0.25 * sx).toFixed(2)), peak, width: Number(((hi - lo + 1) * 0.25 * sx).toFixed(2)) };
  },
  lineStrokeBest(id, x0, y0, x1, y1) {
    const canvas = getCanvas(id);
    const img = canvas ? getData(id) : null;
    if (!canvas || !img) return { coverage: 0, peak: 0 };
    const sx = canvas.width / 480;
    const len = Math.hypot(x1 - x0, y1 - y0);
    let best = { coverage: 0, peak: 0 };
    for (let p = 0.1; p <= 0.9; p += 0.02) {
      const x = x0 + (x1 - x0) * p;
      const y = y0 + (y1 - y0) * p;
      const idx = (Math.round(y * sx) * img.width + Math.round(x * sx)) * 4;
      const l = lum(img.data[idx], img.data[idx + 1], img.data[idx + 2]);
      if (l <= best.peak) continue;
      const nx = -(y1 - y0) / len;
      const ny = (x1 - x0) / len;
      const s = api.strokeAt(id, x, y, nx, ny);
      if (s.peak > best.peak) best = s;
    }
    return best;
  },
  ringStrokeBest(id, cx, cy, r) {
    const canvas = getCanvas(id);
    const img = canvas ? getData(id) : null;
    if (!canvas || !img) return { coverage: 0, peak: 0 };
    const sx = canvas.width / 480;
    let best = { coverage: 0, peak: 0 };
    for (let i = 0; i < 720; i += 1) {
      const th = (i / 720) * Math.PI * 2;
      const idx = (Math.round((cy + Math.sin(th) * r) * sx) * img.width + Math.round((cx + Math.cos(th) * r) * sx)) * 4;
      const l = lum(img.data[idx], img.data[idx + 1], img.data[idx + 2]);
      if (l <= best.peak) continue;
      const s = api.ringStroke(id, cx, cy, r, th);
      if (s.peak > best.peak) best = s;
    }
    return best;
  },
  dashProbe() {
    const cv = document.createElement('canvas');
    cv.width = 200;
    cv.height = 40;
    const c = cv.getContext('2d')!;
    c.beginPath();
    c.moveTo(10, 20);
    c.lineTo(190, 20);
    c.setLineDash([12, 12]);
    c.lineWidth = 24;
    c.lineCap = 'butt';
    c.strokeStyle = 'rgba(255,255,255,1)';
    c.stroke();
    c.lineWidth = 3;
    c.strokeStyle = 'rgba(244,114,182,0.95)';
    c.stroke();
    c.setLineDash([]);
    const img = c.getImageData(0, 0, 200, 40);
    const lums: number[] = [];
    const runs: number[] = [];
    let cur = false;
    let len = 0;
    for (let x = 0; x < 200; x += 1) {
      const i = (20 * 200 + x) * 4;
      const l = lum(img.data[i], img.data[i + 1], img.data[i + 2]);
      lums.push(Math.round(l));
      const on = l > 70;
      if (on === cur) len += 1;
      else {
        if (len) runs.push(cur ? len : -len);
        cur = on;
        len = 1;
      }
    }
    if (len) runs.push(cur ? len : -len);
    return { runs, lums };
  },
  warnHash(id) {
    const canvas = getCanvas(id);
    if (!canvas) return '';
    const img = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
    let h = 2166136261;
    for (let i = 0; i < img.length; i += 4) {
      const mono = panels.find((p) => p.id === id)?.monochrome ?? false;
      const r = img[i], g = img[i + 1], b = img[i + 2];
      const hit = mono ? lum(r, g, b) > 175 : isBodyWarn(r, g, b) || isCloneWarn(r, g, b);
      if (!hit) continue;
      h ^= (r << 16) ^ (g << 8) ^ b;
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16);
  },
};

for (const panel of panels) {
  const size = panel.size ?? 480;
  const figure = document.createElement('figure');
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  canvas.dataset.panel = panel.id;
  const caption = document.createElement('figcaption');
  caption.textContent = `${panel.id} · ${panel.label}`;
  const ctx = canvas.getContext('2d')!;
  const result = drawMirrorScene(ctx, panel.program, panel.frame, {
    monochrome: panel.monochrome,
    fx: panel.fx,
    caption: panel.caption,
    scale: size === 304 ? 304 / 480 : 1,
    lineScale: size === 304 && !panel.naive ? 480 / 304 : 1,
    reflectionAlpha: panel.reflectionAlpha,
  });
  records[panel.id] = result.warnings;
  if (panel.colorBlind) {
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    simulateColorBlind(img.data, panel.colorBlind);
    ctx.putImageData(img, 0, 0);
  }
  figure.appendChild(canvas);
  figure.appendChild(caption);
  wrap.appendChild(figure);
}

api.ready = true;
window.__mirrorS2 = api;
document.getElementById('info')!.textContent = `${panels.length}개 패널 렌더 완료`;
