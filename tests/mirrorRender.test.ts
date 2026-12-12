/**
 * `src/game/mirrorRender.ts` S2 옵션 테스트 — 배율·선 두께 보정·반사 알파·대비/색각 유틸.
 *
 * 실행: npm run test:mirror-render
 *
 * 검증
 * - 304px 배율(304/480)에서 `lineScale = 1/scale`이면 장치 픽셀 두께가 3px로 유지되는가(ME-14)
 * - `lineScale`을 주지 않으면 두께가 배율만큼 얇아지는가(비교 기준)
 * - `reflectionAlpha`가 반사에 적용되고, `fx:false`면 반사가 그려지지 않는가(R-5)
 * - 대비·상대휘도·색각 변환 유틸이 정의대로 동작하는가
 */
import {
  COLOR_BLIND_MATRICES,
  contrastRatio,
  drawMirrorScene,
  relativeLuminance,
  simulateColorBlind,
} from '../src/game/mirrorRender';
import { mirrorProgram } from '../src/game/mirrorBoss';
import { drawMirrorWarnings } from '../src/game/mirrorRender';

let passed = 0;
const failures: string[] = [];

function check(name: string, condition: boolean, detail?: unknown): void {
  if (condition) {
    passed += 1;
    return;
  }
  failures.push(`${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail)}`}`);
}

function equal(name: string, actual: unknown, expected: unknown): void {
  check(name, Object.is(actual, expected), { actual, expected });
}

const PLAYER = { x: 240, y: 380 };
const imp1 = mirrorProgram('impossible', 1, PLAYER);

interface Stub {
  ctx: CanvasRenderingContext2D;
  lineWidths: number[];
  alphas: number[];
  scales: Array<[number, number]>;
  texts: string[];
  dashes: string[];
}

function stub(): Stub {
  const lineWidths: number[] = [];
  const alphas: number[] = [];
  const scales: Array<[number, number]> = [];
  const texts: string[] = [];
  const dashes: string[] = [];
  const proxy = new Proxy({} as Record<string, unknown>, {
    get(target, key) {
      if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => ({ addColorStop() {} });
      if (key === 'measureText') return () => ({ width: 10 });
      if (key === 'scale') return (x: number, y: number) => scales.push([x, y]);
      if (key === 'fillText') return (text: string) => texts.push(text);
      if (key === 'setLineDash') return (dash: number[]) => dashes.push(dash.join(','));
      if (typeof key === 'string' && ['beginPath', 'moveTo', 'lineTo', 'arc', 'ellipse', 'rect', 'fill', 'stroke', 'fillRect', 'setLineDash', 'save', 'restore', 'translate', 'rotate', 'closePath', 'clip'].includes(key)) {
        return () => {};
      }
      if (key in target) return target[key];
      return () => {};
    },
    set(target, key, value) {
      if (key === 'lineWidth') lineWidths.push(value as number);
      if (key === 'globalAlpha') alphas.push(value as number);
      target[key as string] = value;
      return true;
    },
  });
  return { ctx: proxy as unknown as CanvasRenderingContext2D, lineWidths, alphas, scales, texts, dashes };
}

// ── 1. 대비·휘도 ────────────────────────────────────────────────────────────
check('relativeLuminance 흰색 = 1', Math.abs(relativeLuminance([255, 255, 255]) - 1) < 1e-6, relativeLuminance([255, 255, 255]));
check('relativeLuminance 검정 = 0', relativeLuminance([0, 0, 0]) === 0);
check('contrastRatio 흰/검 = 21', Math.abs(contrastRatio([255, 255, 255], [0, 0, 0]) - 21) < 0.01);
check('contrastRatio 같은 색 = 1', Math.abs(contrastRatio([120, 120, 120], [120, 120, 120]) - 1) < 1e-9);
check('contrastRatio 대칭', Math.abs(contrastRatio([10, 10, 10], [200, 200, 200]) - contrastRatio([200, 200, 200], [10, 10, 10])) < 1e-9);
check('본체 은백 vs 배경 대비 ≥ 3', contrastRatio([226, 232, 240], [11, 18, 32]) >= 3, contrastRatio([226, 232, 240], [11, 18, 32]));

// ── 2. 색각 변환 ────────────────────────────────────────────────────────────
{
  const gray = new Uint8ClampedArray([128, 128, 128, 255]);
  simulateColorBlind(gray, 'deuteranopia');
  equal('회색은 색각 변환 후에도 회색', gray[0] === gray[1] && gray[1] === gray[2], true);
}
{
  const before = Math.hypot(226 - 244, 232 - 114, 240 - 182);
  const red = new Uint8ClampedArray([244, 114, 182, 255]);
  simulateColorBlind(red, 'deuteranopia');
  const after = Math.hypot(226 - red[0], 232 - red[1], 240 - red[2]);
  check('적록 시뮬에서 본체/분신 색 거리가 줄어든다', after < before, { before, after });
}
check('색각 행렬 3종 존재', Object.keys(COLOR_BLIND_MATRICES).length === 3);
check('색각 행렬 각 9개', Object.values(COLOR_BLIND_MATRICES).every((m) => m.length === 9));

// ── 3. ME-14 — 304px 배율과 선 두께 보정 ─────────────────────────────────────
{
  const s = stub();
  drawMirrorScene(s.ctx, imp1, 20, { scale: 304 / 480, lineScale: 480 / 304 });
  check('scale 변환 호출', s.scales.some(([x, y]) => Math.abs(x - 304 / 480) < 1e-9 && Math.abs(y - 304 / 480) < 1e-9), s.scales);
  const device = s.lineWidths.map((w) => w * (304 / 480));
  check('보정 시 예고선 장치 두께 3px', device.some((w) => Math.abs(w - 3) < 1e-6), device.slice(0, 8));
  check('보정 시 예고선(3px 기준) 장치 두께 2px 이상', s.lineWidths.filter((w) => w > 4).every((w) => w * (304 / 480) >= 2 - 1e-9), s.lineWidths);
}
{
  const s = stub();
  drawMirrorScene(s.ctx, imp1, 20, { scale: 304 / 480 });
  const device = s.lineWidths.filter((w) => w === 3).map((w) => w * (304 / 480));
  check('보정 없으면 예고선 장치 두께 1.9px(<2)', device.length > 0 && device.every((w) => w < 2), device);
}
{
  const s = stub();
  drawMirrorScene(s.ctx, imp1, 20, {});
  check('기본 렌더는 배율 변환 없음(반사 뒤집기만)', s.scales.every(([x]) => x === 1), s.scales);
  check('기본 선 두께 3 유지', s.lineWidths.includes(3), s.lineWidths);
}

// ── 4. R-4·R-5 — 반사 알파와 이펙트 끄기 ─────────────────────────────────────
{
  const s = stub();
  drawMirrorScene(s.ctx, imp1, 20, { reflectionAlpha: 0.12 });
  check('reflectionAlpha 0.12 적용', s.alphas.includes(0.12), s.alphas);
}
{
  const s = stub();
  drawMirrorScene(s.ctx, imp1, 20, {});
  check('기본 반사 알파 0.10', s.alphas.includes(0.1), s.alphas);
}
{
  const s = stub();
  drawMirrorScene(s.ctx, imp1, 20, { fx: false });
  check('이펙트 끄기에서 반사 알파 없음', !s.alphas.includes(0.1) && !s.alphas.includes(0.12), s.alphas);
}

// ── 5. 캡션·예고 기록 ───────────────────────────────────────────────────────
{
  const s = stub();
  const r = drawMirrorScene(s.ctx, imp1, 20, { caption: 'S2 검증' });
  check('캡션 그리기', s.texts.includes('S2 검증'), s.texts);
  equal('20f B1 예고 1개', r.warnings.length, 1);
  equal('B1 예고 도형 1개', r.warnings[0].shapes, 1);
}

// ── 6. B2·B3 형태 단서 — 본체 실선 / 분신 점선 (S2 보완) ─────────────────────
{
  const easy2 = mirrorProgram('easy', 2, PLAYER);
  const bodyShot = stub();
  drawMirrorWarnings(bodyShot.ctx, easy2, 20);
  check('B2 본체 예고는 실선', bodyShot.dashes.every((d) => d === ''), bodyShot.dashes);

  const cloneShot = stub();
  drawMirrorWarnings(cloneShot.ctx, easy2, 70);
  check('B2 분신 예고는 점선 12/12', cloneShot.dashes.includes('12,12'), cloneShot.dashes);
  check('B2 분신은 점선으로 시작', cloneShot.dashes[0] === '12,12', cloneShot.dashes);
}
{
  const normal3 = mirrorProgram('normal', 3, PLAYER);
  const bodyShot = stub();
  drawMirrorWarnings(bodyShot.ctx, normal3, 20);
  check('B3 본체 링·코어는 실선', bodyShot.dashes.every((d) => d === ''), bodyShot.dashes);

  const cloneShot = stub();
  drawMirrorWarnings(cloneShot.ctx, normal3, 60);
  check('B3 분신 링은 점선 10/8', cloneShot.dashes.includes('10,8'), cloneShot.dashes);
  check('B3 분신 코어는 점선 6/5', cloneShot.dashes.includes('6,5'), cloneShot.dashes);
}
{
  const hard3 = mirrorProgram('hard', 3, PLAYER);
  const bodyShot = stub();
  drawMirrorWarnings(bodyShot.ctx, hard3, 20);
  check('B4 본체 예고는 실선', bodyShot.dashes.every((d) => d === ''), bodyShot.dashes);
}

// ── 결과 ────────────────────────────────────────────────────────────────
if (failures.length > 0) {
  console.error(`✗ mirrorRender ${failures.length}건 실패 / ${passed}건 통과`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`✓ mirrorRender 테스트 ${passed}건 모두 통과`);
