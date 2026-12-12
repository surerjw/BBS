/**
 * Mirror S2 사람 판독 검증 시트 (테스트 전용 · 게임 진입점 아님).
 *
 * vite dev: npx vite --host 127.0.0.1 --port 4191 → /scripts/mirrorS2Sheet.html
 *
 * 승찬님이 직접 보실 자료:
 *  A. 480px / 304px × 컬러 / 흑백 비교
 *  B. 본체 / 분신 구분(정지 화면)
 *  C. B4 단독 vs B3 단독
 *  D. B4+B3 겹침 **연속 프레임**(240~304f, 4f 간격)
 *  E. 색각 시뮬레이션 3종 비교
 */
import { drawMirrorScene, simulateColorBlind, type WarningDrawRecord } from '../src/game/mirrorRender';
import { mirrorProgram, type MirrorProgram } from '../src/game/mirrorBoss';

type ColorKind = 'protanopia' | 'deuteranopia' | 'tritanopia';

const PLAYER = { x: 240, y: 380 };
const imp4 = mirrorProgram('impossible', 4, PLAYER);
const hard1 = mirrorProgram('hard', 1, PLAYER);
const hard3 = mirrorProgram('hard', 3, PLAYER);
const normal3 = mirrorProgram('normal', 3, PLAYER);
const easy2 = mirrorProgram('easy', 2, PLAYER);
const b4 = hard3.units.find((u) => u.id === 'B4')!;
const b4Mid = b4.warnStart + Math.floor(b4.warnFrames * 0.6);

interface Shot {
  id: string;
  label: string;
  note: string;
  program: MirrorProgram;
  frame: number;
  size: number;
  monochrome?: boolean;
  colorBlind?: ColorKind;
}

const shots: Record<string, Shot[]> = {
  a: [
    { id: 'a1', label: '480px · 컬러', note: '기준 화면', program: imp4, frame: 270, size: 300 },
    { id: 'a2', label: '480px · 흑백', note: '색 제거', program: imp4, frame: 270, size: 300, monochrome: true },
    { id: 'a3', label: '304px · 컬러', note: '휴대폰 아레나', program: imp4, frame: 270, size: 304 },
    { id: 'a4', label: '304px · 흑백', note: '휴대폰·색 제거', program: imp4, frame: 270, size: 304, monochrome: true },
  ],
  b: [
    { id: 'b1', label: '본체 / 분신 · 컬러', note: '어느 쪽이 본체인가? (실선·완전한 판)', program: hard1, frame: 31, size: 360 },
    { id: 'b2', label: '본체 / 분신 · 흑백', note: '형태만으로 구분되는가?', program: hard1, frame: 31, size: 360, monochrome: true },
  ],
  c: [
    { id: 'c1', label: 'B4 단독 · 컬러', note: '꺾인 폴리라인 1개(본체→조각→목표)', program: hard3, frame: b4Mid, size: 360 },
    { id: 'c2', label: 'B4 단독 · 흑백', note: '예고 1개로 읽히는가?', program: hard3, frame: b4Mid, size: 360, monochrome: true },
    { id: 'c3', label: 'B3 단독 · 컬러', note: '점선 링 + 코어 1개', program: normal3, frame: 20, size: 360 },
    { id: 'c4', label: 'B3 단독 · 흑백', note: '링과 코어가 구분되는가?', program: normal3, frame: 20, size: 360, monochrome: true },
  ],
  d: [240, 244, 248, 252, 256, 260, 264, 268, 272, 276, 280, 284, 288, 292, 296, 300, 304].map((frame, i) => ({
    id: `d${i}`,
    label: `${frame}f`,
    note: frame < 266 ? 'B4 먼저' : frame < 292 ? '겹침' : 'B4 2단 이후',
    program: imp4,
    frame,
    size: 240,
    monochrome: true,
  })),
  c2: [
    { id: 'c2a', label: 'B2 본체 · 컬러', note: '실선 띠', program: easy2, frame: 20, size: 360 },
    { id: 'c2b', label: 'B2 분신 · 컬러', note: '점선 띠', program: easy2, frame: 70, size: 360 },
    { id: 'c2c', label: 'B2 본체 · 304 흑백', note: '실선', program: easy2, frame: 20, size: 304, monochrome: true },
    { id: 'c2d', label: 'B2 분신 · 304 흑백', note: '점선', program: easy2, frame: 70, size: 304, monochrome: true },
  ],
  c3: [
    { id: 'c3a', label: 'B3 본체 · 컬러', note: '실선 링·코어', program: normal3, frame: 20, size: 360 },
    { id: 'c3b', label: 'B3 분신 · 컬러', note: '점선 링·코어', program: normal3, frame: 60, size: 360 },
    { id: 'c3c', label: 'B3 본체 · 304 흑백', note: '실선', program: normal3, frame: 20, size: 304, monochrome: true },
    { id: 'c3d', label: 'B3 분신 · 304 흑백', note: '점선', program: normal3, frame: 60, size: 304, monochrome: true },
  ],
  e: [
    { id: 'e1', label: '원본', note: '은백 / 자홍', program: imp4, frame: 290, size: 300 },
    { id: 'e2', label: '제1색각(적록)', note: 'protanopia', program: imp4, frame: 290, size: 300, colorBlind: 'protanopia' },
    { id: 'e3', label: '제2색각(적록)', note: 'deuteranopia', program: imp4, frame: 290, size: 300, colorBlind: 'deuteranopia' },
    { id: 'e4', label: '제3색각(청황)', note: 'tritanopia', program: imp4, frame: 290, size: 300, colorBlind: 'tritanopia' },
  ],
};

const records: Record<string, WarningDrawRecord[]> = {};

function section(id: string, title: string, subtitle: string, list: Shot[], columns: number): HTMLElement {
  const box = document.createElement('section');
  box.className = 'section';
  box.id = id;
  const h = document.createElement('h2');
  h.textContent = title;
  const p = document.createElement('p');
  p.className = 'sub';
  p.textContent = subtitle;
  const grid = document.createElement('div');
  grid.className = 'grid';
  grid.style.gridTemplateColumns = `repeat(${columns}, 1fr)`;
  for (const shot of list) {
    const figure = document.createElement('figure');
    const canvas = document.createElement('canvas');
    canvas.width = shot.size;
    canvas.height = shot.size;
    canvas.dataset.shot = shot.id;
    const ctx = canvas.getContext('2d')!;
    const result = drawMirrorScene(ctx, shot.program, shot.frame, {
      monochrome: shot.monochrome,
      scale: shot.size === 304 ? 304 / 480 : shot.size / 480,
      lineScale: 480 / shot.size,
    });
    records[shot.id] = result.warnings;
    if (shot.colorBlind) {
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      simulateColorBlind(img.data, shot.colorBlind);
      ctx.putImageData(img, 0, 0);
    }
    const cap = document.createElement('figcaption');
    cap.innerHTML = `<b>${shot.label}</b><span>${shot.note}</span>`;
    figure.appendChild(canvas);
    figure.appendChild(cap);
    grid.appendChild(figure);
  }
  box.appendChild(h);
  box.appendChild(p);
  box.appendChild(grid);
  return box;
}

const sheet = document.getElementById('sheet')!;
sheet.appendChild(
  section(
    'sec-a',
    'A. 480px / 304px · 컬러 / 흑백',
    '불가능 4단계 270f — B4(굵은 꺾인 선)와 B3(점선 링+코어)가 겹치는 순간. 304px는 휴대폰 아레나 크기다.',
    shots.a,
    4,
  ),
);
sheet.appendChild(section('sec-b', 'B. 본체 / 분신 구분', '어려움 1단계 31f — 본체·분신 예고가 동시에 살아 있는 순간. 본체는 완전한 판·실선, 분신은 오른쪽이 깨진 판·점선.', shots.b, 2));
sheet.appendChild(section('sec-c', 'C. B4 단독 vs B3 단독', 'B4는 본체→거울 조각→목표로 꺾이는 1개. B3는 궤도 링과 코어 1개.', shots.c, 4));
sheet.appendChild(
  section('sec-c2', 'C-2. B2 — 본체 실선 / 분신 점선', 'B2 왕복선. 304px 흑백에서도 점선 간격이 남는지 본다.', shots.c2, 4),
);
sheet.appendChild(
  section('sec-c3', 'C-3. B3 — 본체 실선 / 분신 점선', 'B3 궤도 링과 코어. 본체는 실선, 분신은 점선.', shots.c3, 4),
);
sheet.appendChild(
  section(
    'sec-d',
    'D. B4 + B3 겹침 — 연속 프레임 (240~304f, 4f 간격, 흑백)',
    'B4 예고 240~274f · B3 본체 예고 266~301f · B4 2단 292f. 266~274f가 예고 겹침, 292f까지 B4 확정 경로가 남는다.',
    shots.d,
    4,
  ),
);
sheet.appendChild(section('sec-e', 'E. 색각 시뮬레이션', '같은 290f 장면. 색이 아니라 형태(실선/점선·완전/깨진 판)로 구분되는지 본다.', shots.e, 4));

window.__mirrorS2Sheet = { ready: true, records };
declare global {
  interface Window {
    __mirrorS2Sheet: { ready: boolean; records: Record<string, WarningDrawRecord[]> };
  }
}
document.getElementById('info')!.textContent = 'S2 사람 판독 시트 준비 완료';
