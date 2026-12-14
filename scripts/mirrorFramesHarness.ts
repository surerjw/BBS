/**
 * Mirror Beta 6.0.0 프레임 하네스 (테스트 전용 · 게임 진입점 아님).
 *
 * vite dev 서버에서만 열린다:
 *   npx vite --host 127.0.0.1 --port 4191 → /scripts/mirrorFrames.html
 *
 * 실제 엔진(`mirrorPracticeProgram`/`mirrorProgram`)과 실제 렌더러(`drawMirrorScene`)로 캔버스를 그린다.
 * Playwright(`npm run qa:mirror-frames`)가 각 캔버스를 PNG로 저장하고 픽셀 통계를 뽑는다.
 *
 * 패널은 **승찬님이 구상과 대조할 장면**을 우선한다.
 * - C1 크로노 원형 탄막(예고·발사·3중 링)
 * - G1 기어 검격(예고·판정 띠)
 * - V1 보이드 특이점(차지 링·4통로·폭발)
 * - M1 깨진 거울(거울 균열 → 반전 예고 → 내 쪽 균열 → 깨짐 → hard 양쪽)
 */
import { drawMirrorScene, type WarningDrawRecord } from '../src/game/mirrorRender';
import { mirrorPracticeProgram } from '../src/game/mirrorBattleFlow';
import {
  MIRROR_M_ACTIVE,
  MIRROR_M_WARN,
  mirrorProgram,
  mirrorRampageProgram,
  type MirrorProgram as Program,
} from '../src/game/mirrorBoss';

interface Panel {
  id: string;
  label: string;
  program: Program;
  frame: number;
  monochrome?: boolean;
  fx?: boolean;
  caption: string;
}

const PLAYER = { x: 240, y: 380 };
const c1 = mirrorPracticeProgram('C1', 'basic', PLAYER);
const g1 = mirrorPracticeProgram('G1', 'basic', PLAYER);
const v1 = mirrorPracticeProgram('V1', 'basic', PLAYER);
const m1 = mirrorPracticeProgram('M1', 'basic', PLAYER);
const m1hard = mirrorPracticeProgram('M1', 'enhanced', PLAYER);
const imp4 = mirrorProgram('impossible', 4, PLAYER);
const rampage = mirrorRampageProgram(PLAYER);

function unitOf(program: Program, id: string) {
  return program.units.find((u) => u.id === id)!;
}

const c1u = unitOf(c1, 'C1');
const g1u = unitOf(g1, 'G1');
const v1u = unitOf(v1, 'V1');
const m1u = unitOf(m1, 'M1');
const m1h = unitOf(m1hard, 'M1');

const panels: Panel[] = [
  {
    id: 'c1-warn',
    label: 'C1 예고 — 크로노 원형 탄막 발사선',
    program: c1,
    frame: c1u.warnStart + 20,
    caption: 'C1 예고 — 사방으로 뻗는 발사선·유령 탄환',
  },
  {
    id: 'c1-fire',
    label: 'C1 발사 — 링이 퍼진다',
    program: c1,
    frame: c1u.activations[0].start + 38,
    caption: 'C1 발사 38f — 본체·분신 링',
  },
  {
    id: 'c1-triple-ring',
    label: 'C1 불가능 — 3중 링',
    program: imp4,
    frame: (() => {
      const u = unitOf(imp4, 'C1');
      return u.activations[0].start + 34;
    })(),
    caption: 'C1 불가능 4단계 — 링 3겹(속도·색 다름)',
  },
  {
    id: 'g1-warn',
    label: 'G1 예고 — 기어 검격 띠',
    program: g1,
    frame: g1u.warnStart + 30,
    caption: 'G1 예고 — 화면을 가로지르는 띠 + 칼날',
  },
  {
    id: 'g1-fire',
    label: 'G1 판정 — 띠가 지나간 뒤 잔류',
    program: g1,
    frame: g1u.activations[0].start + 10,
    caption: 'G1 판정 10f — 잔류 판정 45f',
  },
  {
    id: 'v1-charge',
    label: 'V1 차지 — 2초 링과 4방향 통로',
    program: v1,
    frame: v1u.warnStart + 60,
    caption: 'V1 차지 60f — 링 170→42, 대각선 4통로',
  },
  {
    id: 'v1-blast',
    label: 'V1 폭발 — 4방향으로 갈라지는 탄막',
    program: v1,
    frame: v1u.activations[0].start + 32,
    caption: 'V1 폭발 32f — 통로 4방향이 비어 있다',
  },
  {
    id: 'm1-crack',
    label: 'M1 — 반대편 거울에 균열이 생긴다',
    program: m1,
    frame: m1u.warnStart + 20,
    caption: 'M1 20f — 위쪽 거울 반쪽에 균열 3줄',
  },
  {
    id: 'm1-flip',
    label: 'M1 — 내 쪽에 위아래 반전 균열(점선)',
    program: m1,
    frame: m1u.warnStart + 44,
    caption: 'M1 44f — 아래쪽 내 화면에 반전된 점선 균열',
  },
  {
    id: 'm1-final',
    label: 'M1 — 최종 회피 구간',
    program: m1,
    frame: m1u.warnStart + 66,
    caption: 'M1 66f — 곧 내 쪽이 깨진다',
  },
  {
    id: 'm1-break',
    label: 'M1 — 내 쪽 유리가 금을 따라 깨진다',
    program: m1,
    frame: m1u.activations[0].start + 6,
    caption: 'M1 깨짐 6f — 판정 34f',
  },
  {
    id: 'm1-hard-second',
    label: 'M1 어려움 — 반대편 거울도 깨진다',
    program: m1hard,
    frame: m1h.activations[1].start + 6,
    caption: 'M1 어려움 2차 — 거울 반쪽 판정',
  },
  {
    id: 'imp4-300',
    label: '불가능 4단계 — 네 패턴이 겹치는 장면',
    program: imp4,
    frame: 300,
    caption: '불가능 4단계 300f — C1·G1·M1·V1 혼합',
  },
  {
    id: 'rampage-900',
    label: '폭주 900f — 네 패턴 재배열',
    program: rampage,
    frame: 900,
    caption: '폭주 900f',
  },
  {
    id: 'm1-mono',
    label: 'M1 흑백 — 반전이 색 없이 읽히는가',
    program: m1,
    frame: m1u.warnStart + 44,
    monochrome: true,
    caption: 'M1 흑백 44f',
  },
];

interface HarnessApi {
  ready: boolean;
  panels: Array<{ id: string; label: string }>;
  records: Record<string, WarningDrawRecord[]>;
  analyze: (id: string) => { warnPixels: number; backgroundMean: number; warnMean: number; contrast: number };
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
  if (monochrome) return r > 170 && g > 170 && b > 170;
  const body = Math.abs(r - 226) < 60 && Math.abs(g - 232) < 60 && Math.abs(b - 240) < 60;
  const clone = Math.abs(r - 244) < 60 && Math.abs(g - 114) < 70 && Math.abs(b - 182) < 70;
  const crack = Math.abs(r - 224) < 50 && Math.abs(g - 242) < 50 && Math.abs(b - 254) < 50;
  return body || clone || crack;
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
    const lin = (props: number) => {
      const c = props / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    const l1 = lin(warnMean);
    const l2 = lin(backgroundMean);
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
    caption: panel.caption,
  });
  records[panel.id] = result.warnings;
  figure.appendChild(canvas);
  figure.appendChild(caption);
  wrap.appendChild(figure);
}

api.ready = true;
window.__mirrorHarness = api;

const info = document.getElementById('info')!;
info.textContent = `${panels.length}개 패널 렌더 완료 · M1 예고 ${MIRROR_M_WARN}f · 판정 ${MIRROR_M_ACTIVE}f`;
