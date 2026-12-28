/**
 * CMD-20261225-031 — 크로노 검격 위험 범위 시각화(후보 B 채택) 영구 회귀 테스트.
 * 실행: npm run test:chrono-blade-cmd031
 *
 * 검증 계약
 *  A. 충돌 판정(0줄 변경) — BossBattle.tsx의 `half = l.width / 2 + 6` · 엄격 미만(`< half`) 비교 유지.
 *     중심선 거리 12.99/13/13.01/18.99px 피격, 19/19.01px 판정 밖(4방향 h·v·d1·d2).
 *  B. `l.width`(26)는 판정·스폰 값 그대로 — drawBlades가 l.width를 변조하지 않고,
 *     렌더링 전용 여유(BLADE_HIT_MARGIN=6)로만 판정 반폭 19px(전체 38px)를 표시한다.
 *  C. 경고 표시(후보 B): 기존 26px 중심 띠(알파 0.5·#fbbf24) 유지 + 양쪽 6px 저강도 여유 띠(알파 0.18·
 *     폭 6·오프셋 ±16px) + ±19px 경계선(폭 1·알파 0.6·#fde68a). 4방향 좌표·클리핑 없음.
 *  D. 경고 정적 안정성: 알파가 타이머에 따라 변하지 않음(고정) · 경고 분기 shadowBlur/점멸 0 ·
 *     여유 띠/경계선이 중심 띠보다 높은 휘도가 아님.
 *  E. 발사·잔광 표시 0 변경: 발사 분기 연출(폭 18/8/1.4·shadowBlur 26)과 가시 조건(timer > -14, 14프레임) 유지.
 *  F. 타임라인: stepBlades는 timer가 0이 되는 1프레임에만 onStrike 1회, 잔광 14프레임 후 미표시.
 *  G. 스폰 폭: 모든 난이도·단계의 spawnAttack('blades') 결과 width=26(렌더링 전용 상수 분리 확인).
 *  H. 교차 사용: drawBlades는 BossBattle.tsx에서만 호출(다른 3보스 영향 0).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { drawBlades, BLADE_HIT_MARGIN } from '../src/game/render';
import { spawnAttack, stepBlades } from '../src/game/bullets';
import { ARENA } from '../src/game/types';
import type { Difficulty, WarningLine } from '../src/game/types';

let passed = 0;
const failures: string[] = [];
function check(name: string, condition: boolean, detail?: unknown): void {
  if (condition) { passed += 1; return; }
  failures.push(`${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail)}`}`);
}
function equal(name: string, actual: unknown, expected: unknown): void {
  check(name, Object.is(actual, expected), { actual, expected });
}

type StrokeOp = {
  lineWidth: number; globalAlpha: number; strokeStyle: string; shadowBlur: number; shadowColor: string; dash: string;
  segments: Array<[number, number, number, number]>;
};

function recordingCtx() {
  const state = { globalAlpha: 1, strokeStyle: '', lineWidth: 1, shadowBlur: 0, shadowColor: '', dash: [] as number[] };
  const stack: Array<typeof state> = [];
  const strokes: StrokeOp[] = [];
  let segments: Array<[number, number, number, number]> = [];
  let cur: [number, number] | null = null;
  let start: [number, number] | null = null;
  const ctx = {
    get globalAlpha() { return state.globalAlpha; },
    set globalAlpha(v: number) { state.globalAlpha = v; },
    get strokeStyle() { return state.strokeStyle; },
    set strokeStyle(v: string) { state.strokeStyle = v; },
    get lineWidth() { return state.lineWidth; },
    set lineWidth(v: number) { state.lineWidth = v; },
    get shadowBlur() { return state.shadowBlur; },
    set shadowBlur(v: number) { state.shadowBlur = v; },
    get shadowColor() { return state.shadowColor; },
    set shadowColor(v: string) { state.shadowColor = v; },
    save() { stack.push({ ...state, dash: [...state.dash] }); },
    restore() { const s = stack.pop(); if (s) Object.assign(state, s); },
    setLineDash(d: number[]) { state.dash = [...d]; },
    beginPath() { segments = []; cur = null; start = null; },
    moveTo(x: number, y: number) { cur = [x, y]; start = [x, y]; },
    lineTo(x: number, y: number) { if (cur && start) segments.push([cur[0], cur[1], x, y]); cur = [x, y]; },
    stroke() {
      strokes.push({ lineWidth: state.lineWidth, globalAlpha: state.globalAlpha, strokeStyle: state.strokeStyle, shadowBlur: state.shadowBlur, shadowColor: state.shadowColor, dash: state.dash.join(','), segments: segments.map((s) => s.slice() as [number, number, number, number]) });
    },
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, strokes };
}

function drawOne(blade: WarningLine): { strokes: StrokeOp[]; bladeAfter: WarningLine } {
  const { ctx, strokes } = recordingCtx();
  const copy = { ...blade };
  drawBlades(ctx, [copy]);
  return { strokes, bladeAfter: copy };
}

function seeded(seed: number): () => void {
  let a = seed >>> 0;
  const orig = Math.random;
  Math.random = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return () => { Math.random = orig; };
}

function endpoints(l: WarningLine): [number, number, number, number] {
  if (l.orientation === 'h') return [0, l.pos, ARENA.w, l.pos];
  if (l.orientation === 'v') return [l.pos, 0, l.pos, ARENA.h];
  if (l.orientation === 'd1') return [0, 0, ARENA.w, ARENA.h];
  return [ARENA.w, 0, 0, ARENA.h];
}

function collisionHit(l: WarningLine, px: number, py: number): boolean {
  const half = l.width / 2 + 6;
  if (l.orientation === 'h') return Math.abs(py - l.pos) < half;
  if (l.orientation === 'v') return Math.abs(px - l.pos) < half;
  if (l.orientation === 'd1') return Math.abs(py - px) / Math.SQRT2 < half;
  return Math.abs(px + py - ARENA.w) / Math.SQRT2 < half;
}

function pointAt(orientation: string, pos: number, d: number, side = 1): [number, number] {
  const S = Math.SQRT2;
  if (orientation === 'h') return [240, pos + side * d];
  if (orientation === 'v') return [pos + side * d, 240];
  if (orientation === 'd1') return [14, 14 + side * d * S];
  let py = 480 - 14 - side * d * S;
  if (d === 19) {
    // d2는 480 뺄셈 정밀도로 19.0이 정확히 표현되지 않아 19 이상 최소 표현값으로 보정(기준선 P0와 동일).
    let guard = 0;
    while (Math.abs(14 + py - 480) / S < 19 && guard < 16) { py -= side * 4e-14; guard += 1; }
  }
  return [14, py];
}

const ORIENTATIONS = ['h', 'v', 'd1', 'd2'] as const;
const WIDTH = 26;

async function main(): Promise<void> {
  // ── A. 충돌 판정 소스·기하 계약(0줄 변경) ─────────────────────────────────
  const bossSrc = readFileSync(join(process.cwd(), 'src', 'components', 'BossBattle.tsx'), 'utf8');
  const collisionStart = bossSrc.indexOf('stepBlades(s.boss.blades, (l) => {');
  const collisionEndMarker = bossSrc.indexOf('damagePlayerRef.current(2);', collisionStart);
  const collisionBlock = collisionStart >= 0 && collisionEndMarker > collisionStart ? bossSrc.slice(collisionStart, collisionEndMarker + 'damagePlayerRef.current(2);'.length) : '';
  check('A1 BossBattle.tsx 검격 충돌 블록 존재', collisionBlock.length > 0);
  check('A2 충돌 반폭 공식이 l.width / 2 + 6 그대로', collisionBlock.includes('const half = l.width / 2 + 6;'));
  check('A3 충돌 판정은 엄격 미만 비교 4종(h·v·d1·d2)', (collisionBlock.match(/< half;/g) ?? []).length === 4, (collisionBlock.match(/< half;/g) ?? []).length);
  check('A4 피해량 2 유지', collisionBlock.includes('damagePlayerRef.current(2);'));
  check('A5 충돌 블록에 렌더링 상수/함수 호출 없음', !/drawBlades|BLADE_HIT_MARGIN|stroke|lineWidth/.test(collisionBlock));
  equal('A6 BLADE_HIT_MARGIN = 6', BLADE_HIT_MARGIN, 6);

  const expectedHit: Record<string, boolean> = { '0': true, '12.99': true, '13': true, '13.01': true, '18.99': true, '19': false, '19.01': false };
  for (const orientation of ORIENTATIONS) {
    const pos = orientation === 'h' || orientation === 'v' ? 240 : 0;
    const l: WarningLine = { orientation, pos, width: WIDTH, timer: 54, fired: false };
    for (const d of [0, 12.99, 13, 13.01, 18.99, 19, 19.01]) {
      const [px, py] = pointAt(orientation, pos, d, 1);
      const [nx, ny] = pointAt(orientation, pos, d, -1);
      equal(`A7 ${orientation} 거리 ${d} +측`, collisionHit(l, px, py), expectedHit[String(d)]);
      equal(`A8 ${orientation} 거리 ${d} -측`, collisionHit(l, nx, ny), expectedHit[String(d)]);
    }
    check(`A9 ${orientation} 판정 전체 폭 = 38px`, (l.width / 2 + 6) * 2 === 38);
  }

  // ── B/C. drawBlades 경고 표시(후보 B) — 4방향 ───────────────────────────────
  for (const orientation of ORIENTATIONS) {
    const pos = orientation === 'h' || orientation === 'v' ? 240 : 0;
    const blade: WarningLine = { orientation, pos, width: WIDTH, timer: 30, fired: false };
    const { strokes, bladeAfter } = drawOne(blade);
    const [x1, y1, x2, y2] = endpoints(blade);
    const len = Math.hypot(x2 - x1, y2 - y1);
    const ux = (x2 - x1) / len; const uy = (y2 - y1) / len;
    const nx = -uy; const ny = ux;

    // 1) 여유 띠(양쪽 6px·오프셋 16px·알파 0.18) — 첫 번째 stroke
    const marginOp = strokes[0];
    check(`C1 ${orientation} 여유 띠 stroke 존재`, !!marginOp);
    equal(`C2 ${orientation} 여유 띠 폭 6px`, marginOp?.lineWidth, 6);
    equal(`C3 ${orientation} 여유 띠 알파 0.18(저강도)`, marginOp?.globalAlpha, 0.18);
    equal(`C4 ${orientation} 여유 띠 색 #fbbf24`, marginOp?.strokeStyle, '#fbbf24');
    check(`C5 ${orientation} 여유 띠는 두 평행선(양쪽 각 1개)`, marginOp?.segments.length === 2);
    if (marginOp && marginOp.segments.length === 2) {
      const offsets = marginOp.segments.map(([ax, ay, bx, by]) => {
        const tA = (ax - x1) * ux + (ay - y1) * uy;
        const tB = (bx - x1) * ux + (by - y1) * uy;
        const offA = (ax - x1) * nx + (ay - y1) * ny;
        const offB = (bx - x1) * nx + (by - y1) * ny;
        return { along: tA + tB, offA, offB, tA, tB };
      });
      const plus = offsets.find((o) => o.offA > 0);
      const minus = offsets.find((o) => o.offA < 0);
      check(`C6 ${orientation} 여유 띠 오프셋 +16px`, !!plus && Math.abs(plus.offA - 16) < 1e-6 && Math.abs(plus.offB - 16) < 1e-6, plus);
      check(`C7 ${orientation} 여유 띠 오프셋 -16px`, !!minus && Math.abs(minus.offA + 16) < 1e-6 && Math.abs(minus.offB + 16) < 1e-6, minus);
      check(`C8 ${orientation} 여유 띠가 선 전체 길이(양끝)`, marginsFullLength(offsets, len));
    }

    // 2) 경계선(±19px·폭 1·알파 0.6·#fde68a) — 두 번째 stroke
    const edgeOp = strokes[1];
    check(`C9 ${orientation} 경계선 stroke 존재`, !!edgeOp);
    equal(`C10 ${orientation} 경계선 폭 1px`, edgeOp?.lineWidth, 1);
    equal(`C11 ${orientation} 경계선 알파 0.6`, edgeOp?.globalAlpha, 0.6);
    equal(`C12 ${orientation} 경계선 색 #fde68a`, edgeOp?.strokeStyle, '#fde68a');
    check(`C13 ${orientation} 경계선은 ±19px 두 평행선`, edgeOp?.segments.length === 2);
    if (edgeOp && edgeOp.segments.length === 2) {
      const offs = edgeOp.segments.map(([ax, ay, bx, by]) => ({
        offA: (ax - x1) * nx + (ay - y1) * ny,
        offB: (bx - x1) * nx + (by - y1) * ny,
      }));
      const plus = offs.find((o) => o.offA > 0);
      const minus = offs.find((o) => o.offA < 0);
      check(`C14 ${orientation} 경계선 +19px`, !!plus && Math.abs(plus.offA - 19) < 1e-6 && Math.abs(plus.offB - 19) < 1e-6, plus);
      check(`C15 ${orientation} 경계선 -19px`, !!minus && Math.abs(minus.offA + 19) < 1e-6 && Math.abs(minus.offB + 19) < 1e-6, minus);
    }

    // 3) 기존 26px 중심 띠 — 세 번째 stroke(기준선과 동일 값)
    const centerOp = strokes[2];
    check(`C16 ${orientation} 중심 띠 stroke 존재`, !!centerOp);
    equal(`C17 ${orientation} 중심 띠 폭 26px`, centerOp?.lineWidth, WIDTH);
    equal(`C18 ${orientation} 중심 띠 알파 0.5`, centerOp?.globalAlpha, 0.5);
    equal(`C19 ${orientation} 중심 띠 색 #fbbf24`, centerOp?.strokeStyle, '#fbbf24');
    check(`C20 ${orientation} 중심 띠가 선 중심 일치`, !!centerOp && centerOp.segments.length === 1
      && Math.abs(centerOp.segments[0][0] - x1) < 1e-6 && Math.abs(centerOp.segments[0][1] - y1) < 1e-6
      && Math.abs(centerOp.segments[0][2] - x2) < 1e-6 && Math.abs(centerOp.segments[0][3] - y2) < 1e-6);

    // 4) 점선 중심선·눈금(기준선 유지)
    const dashOp = strokes[3];
    check(`C21 ${orientation} 점선 중심선 유지(대시 10,8·폭 2·알파 0.9)`, !!dashOp && dashOp.dash === '10,8' && dashOp.lineWidth === 2 && dashOp.globalAlpha === 0.9);
    check(`C22 ${orientation} 눈금 stroke 존재`, strokes.length > 4);

    // 5) l.width 불변 — 렌더링 전용 분리
    equal(`B1 ${orientation} drawBlades 후 l.width=26 유지`, bladeAfter.width, WIDTH);
    equal(`B2 ${orientation} drawBlades 후 l.orientation 유지`, bladeAfter.orientation, orientation);
    equal(`B3 ${orientation} drawBlades 후 l.timer 유지`, bladeAfter.timer, 30);

    // 6) 경고 분기에서 shadowBlur(고휘도 잔광) 0
    check(`D1 ${orientation} 경고 분기 shadowBlur 0`, strokes.every((s) => s.shadowBlur === 0));
  }

  // ── D. 정적 안정성: 알파·폭이 타이머에 따라 변하지 않음 ──────────────────────
  for (const orientation of ORIENTATIONS) {
    const pos = orientation === 'h' || orientation === 'v' ? 240 : 0;
    const sig = (timer: number): string => {
      const { strokes } = drawOne({ orientation, pos, width: WIDTH, timer, fired: false });
      return JSON.stringify(strokes.slice(0, 3).map((s) => [s.lineWidth, s.globalAlpha, s.strokeStyle, s.shadowBlur, s.dash]));
    };
    equal(`D2 ${orientation} 타이머 40/30/20 경고 띠 정적 동일`, sig(40), sig(30));
    equal(`D3 ${orientation} 타이머 30/10 경고 띠 정적 동일`, sig(30), sig(10));
    const { strokes } = drawOne({ orientation, pos, width: WIDTH, timer: 30, fired: false });
    const marginAlpha = strokes[0]?.globalAlpha ?? 1;
    const edgeAlpha = strokes[1]?.globalAlpha ?? 1;
    const centerAlpha = strokes[2]?.globalAlpha ?? 1;
    check(`D4 ${orientation} 여유 띠 알파(0.18) ≤ 중심 띠(0.5) − 고휘도 아님`, marginAlpha <= centerAlpha);
    check(`D5 ${orientation} 경계선 알파(0.6) ≤ 0.65`, edgeAlpha <= 0.65);
    check(`D6 ${orientation} 경고 분기 고휘도 그림자 0`, strokes.every((s) => s.shadowBlur === 0));
  }

  // ── E. 발사·잔광 표시 0 변경 ────────────────────────────────────────────────
  const firedBlade: WarningLine = { orientation: 'h', pos: 240, width: WIDTH, timer: 0, fired: true };
  const fired0 = drawOne(firedBlade).strokes;
  check('E1 발사 연출 stroke 3개', fired0.length === 3);
  equal('E2 발사 바깥 빛 폭 18', fired0[0]?.lineWidth, 18);
  equal('E3 발사 심 폭 8', fired0[1]?.lineWidth, 8);
  equal('E4 발사 마무리 폭 1.4', fired0[2]?.lineWidth, 1.4);
  equal('E5 발사 shadowBlur 26', fired0[0]?.shadowBlur, 26);
  equal('E6 발사 알파 1(timer 0)', fired0[0]?.globalAlpha, 1);
  const firedM7 = drawOne({ ...firedBlade, timer: -7 }).strokes;
  check('E7 잔광 알파 공식 유지(timer -7 → timer/-14+1 = 1.5)', firedM7.length === 3 && Math.abs(firedM7[0].globalAlpha - 1.5) < 1e-9, firedM7[0]?.globalAlpha);
  check('E8 잔광 마지막 표시 timer -13', drawOne({ ...firedBlade, timer: -13 }).strokes.length === 3);
  check('E9 발사 후 14프레임(timer 0..-13)만 표시', drawOne({ ...firedBlade, timer: 0 }).strokes.length === 3 && drawOne({ ...firedBlade, timer: -14 }).strokes.length === 0 && drawOne({ ...firedBlade, timer: -20 }).strokes.length === 0);

  // ── F. 타임라인: 경고 T프레임 → 발사 1f(onStrike 1회) → 잔광 14f ──────────
  for (const T of [54, 38, 46, 30]) {
    const blade: WarningLine = { orientation: 'v', pos: 240, width: WIDTH, timer: T, fired: false };
    let strikes = 0; let strikeStep = -1; let warningDraw = 0; let firedDraw = 0; let firstNoDraw = -1;
    const total = T + 20;
    for (let step = 1; step <= total; step += 1) {
      stepBlades([blade], () => { strikes += 1; if (strikeStep < 0) strikeStep = step; });
      const { strokes } = drawOne(blade);
      if (strokes.length > 0) { if (blade.fired) firedDraw += 1; else warningDraw += 1; }
      else if (firstNoDraw < 0) firstNoDraw = step;
    }
    equal(`F1 timer=${T} 발사 step=${T}`, strikeStep, T);
    equal(`F2 timer=${T} onStrike 정확히 1회`, strikes, 1);
    equal(`F3 timer=${T} 경고 draw=${T - 1}프레임`, warningDraw, T - 1);
    equal(`F4 timer=${T} 발사 후 잔광 draw=14프레임`, firedDraw, 14);
    equal(`F5 timer=${T} 첫 무표시 step=${T}+14`, firstNoDraw, T + 14);
  }

  // ── G. spawnAttack('blades') 폭 26 불변(모든 난이도·단계) ───────────────────
  const diffs: Difficulty[] = ['easy', 'normal', 'hard', 'impossible'];
  for (const difficulty of diffs) {
    for (const stage of [1, 2, 3, 4]) {
      const restore = seeded(0x9e3779b9 ^ (stage * 0x1000193) ^ difficulty.length);
      try {
        const { blades } = spawnAttack('blades', 1, 240, 110, 240, 380, stage, 0.5, difficulty);
        check(`G1 ${difficulty} S${stage} 검격 폭 전부 26`, blades.length > 0 && blades.every((b) => b.width === 26), blades.map((b) => b.width));
        check(`G2 ${difficulty} S${stage} 방향 유효(h·v·d1·d2)`, blades.every((b) => ORIENTATIONS.includes(b.orientation)));
        check(`G3 ${difficulty} S${stage} 예고 timer 양수`, blades.every((b) => b.timer > 0 && !b.fired));
      } finally { restore(); }
    }
  }
  {
    const restore = seeded(0x51a7e004);
    try {
      const { blades } = spawnAttack('blades', 37, 240, 110, 240, 380, 4, 0.5, 'impossible');
      check('G4 불가능 4단계 검격 웨이브에 대각선 포함', blades.some((b) => b.orientation === 'd1' || b.orientation === 'd2'));
      check('G5 불가능 4단계 검격 수 ≥ 3', blades.length >= 3, blades.length);
    } finally { restore(); }
  }
  {
    const restore = seeded(0x51a7e002);
    try {
      const { blades } = spawnAttack('blades', 1, 240, 110, 240, 380, 4, 0.5, 'normal');
      check('G6 보통 4단계 검격에 대각선 포함', blades.some((b) => b.orientation === 'd1' || b.orientation === 'd2'));
    } finally { restore(); }
  }
  {
    const restore = seeded(0x51a7e403);
    try {
      const hardBlades = spawnAttack('blades', 1, 240, 110, 240, 380, 3, 0.5, 'hard').blades;
      check('G7 어려움 3단계 검격에 대각선 포함', hardBlades.some((b) => b.orientation === 'd1' || b.orientation === 'd2'));
    } finally { restore(); }
  }

  // ── H. 교차 사용: drawBlades 호출처는 BossBattle.tsx 단독 ─────────────────────
  {
    const battleSrc = readFileSync(join(process.cwd(), 'src', 'components', 'BossBattle.tsx'), 'utf8');
    check('H1 BossBattle.tsx가 drawBlades를 import', /drawBlades[\s\S]{0,200}from '\.\.\/game\/render'/.test(battleSrc));
    const renderSrc = readFileSync(join(process.cwd(), 'src', 'game', 'render.ts'), 'utf8');
    check('H2 drawBlades는 l.width에 값을 대입하지 않음', !/l\.width\s*=/.test(renderSrc));
    check('H3 렌더링 전용 판정 반폭 계산이 BLADE_HIT_MARGIN을 사용', /centerWidth \/ 2 \+ margin/.test(renderSrc) && /centerWidth \/ 2 \+ margin \/ 2/.test(renderSrc));
    const others = ['GearKnightBattle.tsx', 'VoidBattle.tsx', 'MirrorBattle.tsx'];
    for (const file of others) {
      const src = readFileSync(join(process.cwd(), 'src', 'components', file), 'utf8');
      check(`H4 ${file} drawBlades 미사용`, !src.includes('drawBlades'));
    }
  }
}

function marginsFullLength(offsets: Array<{ along: number; offA: number; offB: number }>, len: number): boolean {
  // 두 평행선의 시작·끝이 원래 선의 양끝에서 수선 방향으로만 이동해 정확히 len 길이여야 한다.
  return offsets.every((o) => Math.abs(o.along - len) < 1e-6);
}

try {
  await main();
} catch (error) {
  failures.push(`예외: ${String((error as Error)?.stack ?? error).slice(0, 500)}`);
}

if (failures.length > 0) {
  console.error(`✗ chronoBladeVisibilityCmd031 ${failures.length}건 실패 / ${passed}건 통과`);
  for (const failure of failures.slice(0, 40)) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log(`✓ chronoBladeVisibilityCmd031 테스트 ${passed}건 모두 통과`);
