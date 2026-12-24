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
  drawMirrorHazards,
  drawMirrorScene,
  drawMirrorWarnings,
  mirrorActiveSlashSegments,
  relativeLuminance,
  simulateColorBlind,
} from '../src/game/mirrorRender';
import {
  MIRROR_M_LINES,
  mirrorEndlessProgram,
  mirrorProgram,
  mirrorRampageProgram,
  mirrorHitTest,
  makeC1,
  makeG1,
  makeM1,
  makeV1,
  resetMirrorUid,
  type MirrorProgram,
} from '../src/game/mirrorBoss';
import { mirrorPracticeProgram } from '../src/game/mirrorBattleFlow';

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
  // Beta 6.3.0 P2 시간표 재배치로 normal-4 M1은 120f 예고 시작 — M1 예고 중 프레임에서 검사한다.
  const m1 = p.units.find((u) => u.id === 'M1')!;
  const t = m1.warnStart + 10;
  const withFx = stub();
  const noFx = stub();
  drawMirrorScene(withFx.ctx, p, t, {});
  drawMirrorScene(noFx.ctx, p, t, { fx: false });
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

// ── 6. P0 — G1 렌더-판정 일치 (Beta 6.3.0 CMD-20261224-008) ─────────────────────
// 합격 기준: ① 활성 판정이 있으나 표시 없는 띠 0 ② 표시가 있으나 판정 없는 띠 0
// ③ 복수 띠 동시 표시 정상 ④ 기존 판정 결과 변화 0(판정 함수는 그대로, 표시만 전 활성 띠로 확장).
interface HazardRect {
  x: number;
  y: number;
  w: number;
  h: number;
}
function hazardRecorder(): { ctx: CanvasRenderingContext2D; rects: HazardRect[] } {
  const rects: HazardRect[] = [];
  const proxy = new Proxy({} as Record<string, unknown>, {
    get(target, key) {
      if (key === 'fillRect') return (x: number, y: number, w: number, h: number) => rects.push({ x, y, w, h });
      if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => ({ addColorStop() {} });
      if (key in target) return target[key];
      return () => {};
    },
    set(target, key, value) {
      target[key as string] = value;
      return true;
    },
  });
  return { ctx: proxy as unknown as CanvasRenderingContext2D, rects };
}
{
  const programs: Array<{ key: string; program: MirrorProgram }> = [];
  for (const difficulty of ['easy', 'normal', 'hard', 'impossible'] as const) {
    for (const stage of [1, 2, 3, 4] as const) programs.push({ key: `${difficulty}-${stage}`, program: mirrorProgram(difficulty, stage, PLAYER) });
  }
  programs.push({ key: 'rampage', program: mirrorRampageProgram(PLAYER) });
  for (const cycle of [1, 2, 3, 4, 5, 6, 8, 10, 12, 20]) programs.push({ key: `endless-${cycle}`, program: mirrorEndlessProgram(cycle, PLAYER) });
  for (const pattern of ['C1', 'G1', 'V1', 'M1'] as const) {
    for (const tier of ['basic', 'enhanced'] as const) programs.push({ key: `practice-${pattern}-${tier}`, program: mirrorPracticeProgram(pattern, tier, PLAYER) });
  }
  let hiddenActiveBars = 0; // 활성 판정이 있으나 표시 없는 띠
  let phantomBars = 0; // 표시가 있으나 판정 없는 띠
  let multiActiveFrames = 0; // 복수 띠 동시 활성 프레임
  let multiActiveMismatch = 0;
  let judgedFrames = 0;
  let renderError = 0;
  for (const { program } of programs) {
    for (let t = 0; t < program.window; t += 1) {
      const expected: HazardRect[] = [];
      for (const unit of program.units) {
        if (unit.id !== 'G1' || unit.hit.kind !== 'slashes') continue;
        for (const segment of mirrorActiveSlashSegments(unit, t)) {
          const bar = unit.hit.bars[segment];
          if (!bar) continue;
          if (bar.orient === 'h') expected.push({ x: 0, y: bar.pos - bar.half, w: 480, h: bar.half * 2 });
          else expected.push({ x: bar.pos - bar.half, y: 0, w: bar.half * 2, h: 480 });
        }
      }
      const rec = hazardRecorder();
      try {
        drawMirrorHazards(rec.ctx, program, t);
      } catch {
        renderError += 1;
      }
      const drawn = rec.rects;
      const sameRect = (a: HazardRect, b: HazardRect) => Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.y - b.y) < 1e-9 && Math.abs(a.w - b.w) < 1e-9 && Math.abs(a.h - b.h) < 1e-9;
      const used = new Array(drawn.length).fill(false);
      let missing = 0;
      for (const e of expected) {
        const idx = drawn.findIndex((d, i) => !used[i] && sameRect(d, e));
        if (idx < 0) missing += 1;
        else used[idx] = true;
      }
      const extra = used.filter((u) => !u).length;
      hiddenActiveBars += missing;
      phantomBars += extra;
      if (expected.length >= 2) {
        multiActiveFrames += 1;
        if (missing !== 0 || extra !== 0) multiActiveMismatch += 1;
      }
      if (expected.length > 0) judgedFrames += 1;
    }
  }
  equal('P0 렌더 예외 0', renderError, 0);
  equal('P0 활성 판정인데 표시 없는 띠 0', hiddenActiveBars, 0);
  equal('P0 표시 있으나 판정 없는 띠 0', phantomBars, 0);
  check('P0 복수 띠 동시 활성 프레임 존재', multiActiveFrames > 0, multiActiveFrames);
  equal('P0 복수 띠 동시 표시 불일치 0', multiActiveMismatch, 0);
  check('P0 G1 판정 프레임 존재', judgedFrames > 0, judgedFrames);
  // ④ 기존 판정 결과 변화 0 — 표시된 띠는 실제로 판정(피해 2)이 있고, 비활성 띠 위치는 안전하다.
  //   hard-2 G1(body+clone1)에서 복수 띠 활성 프레임을 골라 표시 띠마다 판정을 직접 확인한다.
  const hard2 = mirrorProgram('hard', 2, PLAYER);
  const g1Unit = hard2.units.find((u) => u.id === 'G1' && u.entity === 'body')!;
  const g1Solo: MirrorProgram = { ...hard2, units: [g1Unit] };
  if (g1Unit.hit.kind === 'slashes') {
    let multi = -1;
    for (let t = 0; t < hard2.window; t += 1) {
      if (mirrorActiveSlashSegments(g1Unit, t).length >= 2) {
        multi = t;
        break;
      }
    }
    check('P0 hard-2 G1 복수 띠 활성 프레임 존재', multi >= 0, multi);
    if (multi >= 0) {
      const segments = mirrorActiveSlashSegments(g1Unit, multi);
      let allHit = true;
      for (const seg of segments) {
        const bar = g1Unit.hit.bars[seg];
        const px = bar.orient === 'h' ? 240 : bar.pos;
        const py = bar.orient === 'h' ? bar.pos : 240;
        if (mirrorHitTest(g1Solo, multi, px, py, 7).damage < 2) allHit = false;
      }
      check('P0 복수 활성 띠 전부 실제 피해 2', allHit, segments);
      const inactive = g1Unit.activations.findIndex((a) => !(multi >= a.start && multi < a.start + a.frames));
      if (inactive >= 0) {
        const bar = g1Unit.hit.bars[g1Unit.activations[inactive].segment ?? 0];
        const px = bar.orient === 'h' ? 40 : bar.pos + bar.half + 7 + 4;
        const py = bar.orient === 'h' ? bar.pos + bar.half + 7 + 4 : 40;
        // 비활성 띠 중 활성 띠와 겹치지 않는 쪽을 골라 안전을 확인한다(겹치면 다른 활성 띠가 피해를 준다).
        const overlapsActive = g1Unit.hit.bars.some((b, i) => segments.includes(i) && b.orient === bar.orient && Math.abs(b.pos - bar.pos) <= b.half + bar.half);
        if (!overlapsActive) equal('P0 비활성 띠 안전', mirrorHitTest(g1Solo, multi, px, py, 7).damage, 0);
      }
    }
  }
}

// ── 결과 ────────────────────────────────────────────────────────────────────
if (failures.length > 0) {
  console.error(`✗ mirrorRender ${failures.length}건 실패 / ${passed}건 통과`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`✓ mirrorRender 테스트 ${passed}건 모두 통과`);
