/**
 * Mirror S0 프레임 하네스 (테스트 전용 · 게임 진입점 아님).
 *
 * vite dev 서버에서만 열린다:
 *   npx vite --host 127.0.0.1 --port 4191 → /scripts/mirrorFrames.html
 *
 * 실제 엔진(`mirrorProgram`)과 실제 렌더러(`drawMirrorScene`)로 캔버스를 그린다.
 * Playwright(`npm run qa:mirror-frames`)가 각 캔버스를 PNG로 저장하고 픽셀 통계를 뽑는다.
 */
import { drawMirrorScene, type WarningDrawRecord } from '../src/game/mirrorRender';
import { mirrorProgram, type MirrorProgram } from '../src/game/mirrorBoss';
import type { Difficulty } from '../src/game/types';

interface Panel {
  id: string;
  label: string;
  program: MirrorProgram;
  frame: number;
  monochrome?: boolean;
  fx?: boolean;
  caption: string;
}

const PLAYER = { x: 240, y: 380 };
const hard1 = mirrorProgram('hard', 1, PLAYER);
const hard3 = mirrorProgram('hard', 3, PLAYER);
const imp4 = mirrorProgram('impossible', 4, PLAYER);

function findUnit(program: MirrorProgram, id: string, entity?: string) {
  return program.units.find((u) => u.id === id && (!entity || u.entity === entity));
}

const b4 = findUnit(hard3, 'B4')!;
const b4Fire1 = b4.activations[0].start;

const panels: Panel[] = [
  {
    id: 'b4-warn-start',
    label: 'B4 예고 초반 (폴리라인 1개)',
    program: hard3,
    frame: b4.warnStart + 4,
    caption: `B4 예고 ${b4.warnStart + 4}f / 1도형·2구간`,
  },
  {
    id: 'b4-warn-mid',
    label: 'B4 예고 중간 (2단 화살촉)',
    program: hard3,
    frame: b4.warnStart + Math.floor(b4.warnFrames * 0.7),
    caption: `B4 예고 ${b4.warnStart + Math.floor(b4.warnFrames * 0.7)}f`,
  },
  {
    id: 'b4-fire1',
    label: 'B4 1단 발사 직후 (2단 강조)',
    program: hard3,
    frame: b4Fire1 + 2,
    caption: `B4 1단 발사 ${b4Fire1 + 2}f — 2단 구간 강조`,
  },
  {
    id: 'b4-mono',
    label: 'B4 흑백 (V-4 색 제거)',
    program: hard3,
    frame: b4.warnStart + Math.floor(b4.warnFrames * 0.7),
    monochrome: true,
    caption: 'B4 흑백 — 예고 1개로 읽히는가',
  },
  {
    id: 'b4-b3-266',
    label: 'B4+B3 겹침 266f',
    program: imp4,
    frame: 266,
    caption: '불가능 4단계 266f — B4(240~274) + B3(266~301)',
  },
  {
    id: 'b4-b3-270',
    label: 'B4+B3 겹침 270f',
    program: imp4,
    frame: 270,
    caption: '불가능 4단계 270f — 두 예고 동시',
  },
  {
    id: 'b4-b3-273',
    label: 'B4+B3 겹침 273f',
    program: imp4,
    frame: 273,
    caption: '불가능 4단계 273f — B4 발사 1f 전',
  },
  {
    id: 'b4-b3-mono',
    label: 'B4+B3 겹침 흑백 270f',
    program: imp4,
    frame: 270,
    monochrome: true,
    caption: '불가능 4단계 270f 흑백',
  },
  {
    id: 'imp4-300',
    label: '불가능 4단계 300f (B4 2단+B3)',
    program: imp4,
    frame: 300,
    caption: '불가능 4단계 300f',
  },
  {
    id: 'imp4-380',
    label: '불가능 4단계 380f (B3 clone+B5)',
    program: imp4,
    frame: 380,
    caption: '불가능 4단계 380f — B3 분신 + B5 본체',
  },
  {
    id: 'hard1-34',
    label: '어려움 1단계 34f (본체/분신 구분)',
    program: hard1,
    frame: 34,
    caption: '어려움 1단계 34f — 본체 실선 / 분신 점선',
  },
  {
    id: 'fx-off',
    label: 'B4 예고 중간 (이펙트 끄기 · R-5)',
    program: hard3,
    frame: b4.warnStart + Math.floor(b4.warnFrames * 0.7),
    fx: false,
    caption: 'B4 예고 — 이펙트 끄기(반사 0)',
  },
];

interface HarnessApi {
  ready: boolean;
  panels: Array<{ id: string; label: string }>;
  records: Record<string, WarningDrawRecord[]>;
  analyze: (id: string) => {
    warnPixels: number;
    backgroundMean: number;
    warnMean: number;
    contrast: number;
  };
  counts: (id: string) => { shapes: number; units: number; points: number[]; segments: number[] };
}

declare global {
  interface Window {
    __mirrorHarness: HarnessApi;
  }
}

const wrap = document.getElementById('panels')!;
const records: Record<string, WarningDrawRecord[]> = {};

function isWarnPixel(r: number, g: number, b: number, monochrome: boolean): boolean {
  // 본체 은백(226,232,240) 또는 분신 자홍(244,114,182) 계열을 넓게 잡는다.
  if (monochrome) return r > 170 && g > 170 && b > 170;
  const body = Math.abs(r - 226) < 60 && Math.abs(g - 232) < 60 && Math.abs(b - 240) < 60;
  const clone = Math.abs(r - 244) < 60 && Math.abs(g - 114) < 70 && Math.abs(b - 182) < 70;
  return body || clone;
}

const api: HarnessApi = {
  ready: false,
  panels: panels.map((p) => ({ id: p.id, label: p.label })),
  records,
  analyze(id: string) {
    const canvas = document.querySelector<HTMLCanvasElement>(`canvas[data-panel="${id}"]`);
    if (!canvas) return { warnPixels: 0, backgroundMean: 0, warnMean: 0, contrast: 0 };
    const ctx = canvas.getContext('2d')!;
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const monochrome = panels.find((p) => p.id === id)?.monochrome ?? false;
    let warnPixels = 0;
    let warnSum = 0;
    let bgSum = 0;
    let bgCount = 0;
    for (let i = 0; i < img.length; i += 4) {
      const r = img[i];
      const g = img[i + 1];
      const b = img[i + 2];
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      if (isWarnPixel(r, g, b, monochrome)) {
        warnPixels += 1;
        warnSum += lum;
      } else {
        bgSum += lum;
        bgCount += 1;
      }
    }
    const warnMean = warnPixels ? warnSum / warnPixels : 0;
    const backgroundMean = bgCount ? bgSum / bgCount : 0;
    const contrast = (props: number) => {
      const c = props / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    const l1 = contrast(warnMean);
    const l2 = contrast(backgroundMean);
    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    return { warnPixels, backgroundMean, warnMean, contrast: ratio };
  },
  counts(id: string) {
    const list = records[id] ?? [];
    return {
      shapes: list.reduce((s, r) => s + r.shapes, 0),
      units: list.length,
      points: list.map((r) => r.points),
      segments: list.map((r) => r.segments),
    };
  },
};

for (const panel of panels) {
  const figure = document.createElement('figure');
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 480;
  canvas.dataset.panel = panel.id;
  const caption = document.createElement('figcaption');
  caption.textContent = `${panel.id} · ${panel.label}`;
  const ctx = canvas.getContext('2d')!;
  const result = drawMirrorScene(ctx, panel.program, panel.frame, {
    monochrome: panel.monochrome,
    fx: panel.fx,
    caption: `${panel.caption} | program ${panel.program.difficulty}-${panel.program.stage}`,
  });
  records[panel.id] = result.warnings;
  figure.appendChild(canvas);
  figure.appendChild(caption);
  wrap.appendChild(figure);
}

api.ready = true;
window.__mirrorHarness = api;

const info = document.getElementById('info')!;
info.textContent = `${panels.length}개 패널 렌더 완료 · 엔진: mirrorProgram(${panels[0].program.difficulty}, ${panels[0].program.stage})`;
void (null as unknown as Difficulty);
