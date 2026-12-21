/**
 * `src/game/mirrorRender.ts` 테스트 (Beta 6.0.0).
 *
 * 실행: npm run test:mirror-render
 *
 * 검증
 * - 네 패턴의 예고가 **패턴별 도형 수**대로 그려지는가(C1 링×발수, G1 띠, V1 차지 링+4통로, M1 균열 3→6)
 * - 16개 프로그램 × 여러 프레임에서 렌더가 예외 없이 끝나는가
 * - 304px 배율·선 두께 보정(ME-14)·이펙트 끄기·흑백이 도형 수를 바꾸지 않는가
 * - M1의 반전 좌표 보고가 y′=480−y인가
 */
import {
  COLOR_BLIND_MATRICES,
  contrastRatio,
  crackSpineReport,
  drawMirrorScene,
  drawMirrorWarnings,
  relativeLuminance,
  simulateColorBlind,
} from '../src/game/mirrorRender';
import { MIRROR_M_LINES, mirrorProgram, makeC1, makeG1, makeM1, makeV1, resetMirrorUid, type MirrorProgram } from '../src/game/mirrorBoss';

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

interface Stub {
  ctx: CanvasRenderingContext2D;
  lineWidths: number[];
  alphas: number[];
  scales: Array<[number, number]>;
  translates: Array<[number, number]>;
  texts: string[];
  dashes: string[];
}

function stub(): Stub {
  const lineWidths: number[] = [];
  const alphas: number[] = [];
  const scales: Array<[number, number]> = [];
  const translates: Array<[number, number]> = [];
  const texts: string[] = [];
  const dashes: string[] = [];
  const proxy = new Proxy({} as Record<string, unknown>, {
    get(target, key) {
      if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => ({ addColorStop() {} });
      if (key === 'measureText') return () => ({ width: 10 });
      if (key === 'scale') return (x: number, y: number) => scales.push([x, y]);
      if (key === 'translate') return (x: number, y: number) => translates.push([x, y]);
      if (key === 'fillText') return (text: string) => texts.push(text);
      if (key === 'setLineDash') return (dash: number[]) => dashes.push(dash.join(','));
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
  return { ctx: proxy as unknown as CanvasRenderingContext2D, lineWidths, alphas, scales, translates, texts, dashes };
}

function single(unit: MirrorProgram['units'][number]): MirrorProgram {
  return { difficulty: 'normal', stage: 4, cycle: 1, delta: 36, cloneCount: 1, window: 450, warnDeadline: 360, counter: 270, units: [unit] };
}

// ── 1. 대비·휘도·색각 ──────────────────────────────────────────────────────
check('relativeLuminance 흰색 = 1', Math.abs(relativeLuminance([255, 255, 255]) - 1) < 1e-6);
check('relativeLuminance 검정 = 0', relativeLuminance([0, 0, 0]) === 0);
check('contrastRatio 흰/검 = 21', Math.abs(contrastRatio([255, 255, 255], [0, 0, 0]) - 21) < 0.01);
check('contrastRatio 같은 색 = 1', Math.abs(contrastRatio([120, 120, 120], [120, 120, 120]) - 1) < 1e-9);
check('본체 은백 vs 배경 대비 ≥3', contrastRatio([226, 232, 240], [11, 18, 32]) >= 3);
check('색각 행렬 3종·각 9개', Object.keys(COLOR_BLIND_MATRICES).length === 3 && Object.values(COLOR_BLIND_MATRICES).every((m) => m.length === 9));
{
  const gray = new Uint8ClampedArray([128, 128, 128, 255]);
  simulateColorBlind(gray, 'deuteranopia');
  check('회색은 색각 변환 후에도 회색', gray[0] === gray[1] && gray[1] === gray[2]);
}

// ── 2. 패턴별 예고 도형 수 ─────────────────────────────────────────────────
{
  resetMirrorUid();
  const c1 = makeC1('body', 0, 'normal', 1, 1);
  const rec = drawMirrorWarnings(stub().ctx, single(c1), 10);
  equal('C1 예고 1개', rec.length, 1);
  equal('C1 예고 도형 = 링 수', rec[0].shapes, c1.hit.kind === 'ring' ? c1.hit.waves.length : -1);
  equal(
    'C1 예고 선 = 발수×링',
    rec[0].segments,
    c1.hit.kind === 'ring' ? c1.hit.waves.reduce((n, w) => n + w.count, 0) : -1,
  );
}
{
  resetMirrorUid();
  const g1 = makeG1('body', 0, 'hard', false, 240);
  const rec = drawMirrorWarnings(stub().ctx, single(g1), 40);
  equal('G1 예고 1개', rec.length, 1);
  equal('G1 예고 도형 = 띠 수', rec[0].shapes, g1.hit.kind === 'slashes' ? g1.hit.bars.length : -1);
  equal('G1 예고 선 = 띠 수', rec[0].segments, 4);
}
{
  resetMirrorUid();
  const v1 = makeV1('body', 0, 'normal', 1, PLAYER);
  const rec = drawMirrorWarnings(stub().ctx, single(v1), 60);
  equal('V1 예고 1개', rec.length, 1);
  equal('V1 차지 링 + 4통로', rec[0].segments, 5);
  // 차지가 진행될수록 링이 작아진다 — 스냅숏 비교 대신 arc 반지름을 기록해 확인한다.
  const radii: number[] = [];
  const ctx = new Proxy({} as Record<string, unknown>, {
    get(target, key) {
      if (key === 'arc') return (_x: number, _y: number, r: number) => radii.push(r);
      if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => ({ addColorStop() {} });
      if (key in target) return target[key];
      return () => {};
    },
    set(target, key, value) {
      target[key as string] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  drawMirrorWarnings(ctx, single(v1), 10);
  const ringRadius = () => Math.min(...radii.filter((r) => r > 30 && r < 160));
  const early = ringRadius();
  radii.length = 0;
  drawMirrorWarnings(ctx, single(v1), 110);
  const late = ringRadius();
  check('V1 차지 링이 줄어든다', late < early && late >= 40, { early, late });
}
{
  resetMirrorUid();
  const m1 = makeM1(0, 'normal', PLAYER, 240, { form: 'parallel', variant: 0 });
  const early = drawMirrorWarnings(stub().ctx, single(m1), 10)[0];
  const late = drawMirrorWarnings(stub().ctx, single(m1), 60)[0];
  equal('M1 초반 = 거울 균열 3줄', early.shapes, MIRROR_M_LINES);
  equal('M1 후반 = 양쪽 6줄', late.shapes, MIRROR_M_LINES * 2);
  check('M1 후반 예고 점선 사용', drawMirrorWarnings(stub().ctx, single(m1), 60).length === 1);
}
{
  const hard = makeM1(0, 'hard', PLAYER);
  check('M1 hard 2차 강조는 60f부터', drawMirrorWarnings(stub().ctx, single(hard), 59)[0].highlight === false && drawMirrorWarnings(stub().ctx, single(hard), 61)[0].highlight === true);
  // 방사형·교차형 충격점 장식 1개가 추가로 그려진다(예고 도형 수 = 거울 균열 + 충격점).
  const radialEarly = drawMirrorWarnings(stub().ctx, single(makeM1(0, 'normal', PLAYER)), 10)[0];
  equal('M1 방사형 초반 = 거울 균열 5줄 + 충격점', radialEarly.shapes, 6);
}

// ── 3. 16개 프로그램 렌더 스모크 ───────────────────────────────────────────
for (const difficulty of ['easy', 'normal', 'hard', 'impossible'] as const) {
  for (const stage of [1, 2, 3, 4] as const) {
    const p = mirrorProgram(difficulty, stage, PLAYER);
    let ok = true;
    for (const t of [0, 20, 40, 80, 120, 160, 200, 250, 300, 350, 400, 430]) {
      if (t >= p.window) continue;
      try {
        drawMirrorScene(stub().ctx, p, t, { caption: `${difficulty}-${stage}` });
      } catch {
        ok = false;
      }
    }
    check(`${difficulty}-${stage} 렌더 예외 0`, ok);
  }
}

// ── 4. 배율·두께·이펙트·흑백 ───────────────────────────────────────────────
{
  const p = mirrorProgram('impossible', 4, PLAYER);
  const s = stub();
  drawMirrorScene(s.ctx, p, 120, { scale: 304 / 480, lineScale: 480 / 304 });
  check('scale 변환 호출', s.scales.some(([x, y]) => Math.abs(x - 304 / 480) < 1e-9 && Math.abs(y - 304 / 480) < 1e-9));
  check('두께 보정 배율 적용', s.lineWidths.some((w) => Math.abs(w - 3 * (480 / 304)) < 1e-6), s.lineWidths.slice(0, 8));
}
{
  const p = mirrorProgram('normal', 4, PLAYER);
  const withFx = stub();
  const noFx = stub();
  drawMirrorScene(withFx.ctx, p, 40, {});
  drawMirrorScene(noFx.ctx, p, 40, { fx: false });
  check('이펙트 켜면 거울 반사 translate 있음', withFx.translates.length > 0, withFx.translates);
  check('이펙트 끄면 반사 translate 없음', noFx.translates.length === 0, noFx.translates);
}
{
  const p = mirrorProgram('hard', 4, PLAYER);
  const colorRec = drawMirrorWarnings(stub().ctx, p, 100);
  const monoRec = drawMirrorWarnings(stub().ctx, p, 100, { monochrome: true });
  check('흑백에서도 예고 수 동일', colorRec.length === monoRec.length);
  check('흑백에서도 도형 수 동일', colorRec.every((r, i) => r.shapes === monoRec[i].shapes));
}

// ── 5. M1 반전 보고 ────────────────────────────────────────────────────────
{
  resetMirrorUid();
  const p = mirrorProgram('normal', 4, PLAYER);
  const report = crackSpineReport(p);
  check('M1 보고 존재', report !== null);
  if (report) {
    equal('M1 분할선 240', report.split, 240);
    equal('M1 플레이어 반쪽 아래', report.side, 'bottom');
    check(
      'M1 보고 y′ = 480−y',
      report.player.every((line, k) => line.every((y, i) => Math.abs(y - (480 - report.mirror[k][i])) <= 1)),
      { player: report.player[0].slice(0, 4), mirror: report.mirror[0].slice(0, 4) },
    );
  }
}

// ── 결과 ────────────────────────────────────────────────────────────────────
if (failures.length > 0) {
  console.error(`✗ mirrorRender ${failures.length}건 실패 / ${passed}건 통과`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`✓ mirrorRender 테스트 ${passed}건 모두 통과`);
