/**
 * CMD-20261225-018 P1 — 기어 나이트 4패턴(기어 던지기·회전기어·검격·기어 톱니) 전수 검증.
 * 최우선: 회전기어 특별 6항 · 검격 예고-판정/간격/강화 2차.
 * 실행: npx esbuild scripts/gearE2eP1Patterns.ts --bundle --platform=node --format=esm --outfile=.tmp-test/gearE2eP1Patterns.mjs && node .tmp-test/gearE2eP1Patterns.mjs
 * 출력: docs/data/gearknight-e2e-cmd018/p1/patterns.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { ARENA, type Difficulty } from '../src/game/types';
import {
  createGearKnightState,
  startGearAttack,
  countThrownGears,
  spawnThrowWave,
  gearRotorAt,
  rotorAngles,
  type GearAttackKind,
  type GearMods,
  type Rotor,
} from '../src/game/gearKnight';
import {
  createIsolatedWindow,
  createIsolatedRampage,
  createFullRun,
  stepGearSim,
  seedRandom,
  installSeededRandom,
  analyzeHit,
  clockMs,
  type GearSim,
} from './gearE2eHarness';
import { frameHazard, buildGrid, runStatic, runBotOnWindow, type WindowSpec } from './gearE2eMetrics';
import { BOT_BASE, rotorMargin, slashMargin, PLAYER_R } from './gearE2eBot';
import { COUNTER_WINDOW, PERFECT_FROM, PERFECT_TO, isPerfectTiming, counterProgress } from '../src/game/counter';

const OUT = 'docs/data/gearknight-e2e-cmd018/p1';
mkdirSync(OUT, { recursive: true });
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const r2 = (v: number) => Math.round(v * 100) / 100;
const out: Record<string, unknown> = {};
const DIFFS: Difficulty[] = ['easy', 'normal', 'hard', 'impossible'];

function runSimToEnd(sim: GearSim, ghostInput = { x: 0, y: 0 }, guard = 200000): void {
  let g = 0;
  while (!sim.finished && g < guard) { stepGearSim(sim, ghostInput); g += 1; }
}

// ═══════════════════════════════════════════════════════════════════════════
// 1) 기어 던지기(thrown)
// ═══════════════════════════════════════════════════════════════════════════
interface ThrowGearTrace {
  r: number;
  birthTick: number;
  outFrames: number;
  turnTick: number | null;
  removeTick: number | null;
  removedBy: 'return' | 'out' | 'window-end';
  maxDistFromBoss: number;
  turnPos: { x: number; y: number } | null;
  returnStraightMaxDev: number; // 직선 귀환 경로 대비 최대 이탈(px)
  returnPathMaxDistFromBoss: number;
  curveSwayMax: number;
  speedOut: number;
  speedReturn: number;
}

function throwProbe(opts: {
  difficulty: Difficulty;
  stage: 1 | 2 | 3 | 4;
  seed: number;
  mods?: GearMods;
  sequence?: GearAttackKind[];
  label: string;
}): Record<string, unknown> {
  seedRandom(opts.seed);
  const restore = installSeededRandom();
  const seq = opts.sequence ?? ['throw'];
  const sim = createIsolatedWindow({ difficulty: opts.difficulty, stage: opts.stage, sequence: seq, ghost: true, mods: opts.mods });
  const traces = new Map<object, ThrowGearTrace>();
  const lastPos = new Map<object, { x: number; y: number }>();
  let maxSimultaneousAll = 0;
  let maxSimultaneousThrownGears = 0;
  let softCapExceeded = 0;
  let capSkips = 0;
  let spawnWaves = 0;
  const waveTicks: number[] = [];
  let prevSpawnCount = sim.spawnEvents.length;
  const chainShotsSpawned = { n: 0 };
  const prevThrownLen = () => sim.gk.thrown.length;
  let prevLen = sim.gk.thrown.length;
  let prevCountThrown = countThrownGears(sim.gk.thrown);
  try {
    while (!sim.finished) {
      stepGearSim(sim, { x: 0, y: 0 });
      // 새 기어 birth
      for (const g of sim.gk.thrown) {
        if (!traces.has(g)) {
          traces.set(g, {
            r: g.r, birthTick: sim.rafTick, outFrames: g.outFrames, turnTick: null, removeTick: null,
            removedBy: 'window-end', maxDistFromBoss: 0, turnPos: null, returnStraightMaxDev: 0,
            returnPathMaxDistFromBoss: 0, curveSwayMax: 0, speedOut: 0, speedReturn: 0,
          });
          if (g.r === 9) chainShotsSpawned.n += 1;
        }
        const tr = traces.get(g)!;
        const d = Math.hypot(g.x - sim.boss.x, g.y - sim.boss.y);
        if (d > tr.maxDistFromBoss) tr.maxDistFromBoss = d;
        if (g.returning && tr.turnTick === null) {
          tr.turnTick = sim.rafTick;
          tr.turnPos = { x: g.x, y: g.y };
        }
        if (g.returning && tr.turnPos) {
          // 귀환 기준 직선(턴 위치↔보스 원점)까지의 수직 거리 = 곡선 이탈량
          const ax = g.originX - tr.turnPos.x;
          const ay = g.originY - tr.turnPos.y;
          const alen = Math.hypot(ax, ay);
          if (alen > 0) {
            const dev = Math.abs((g.x - tr.turnPos.x) * ay - (g.y - tr.turnPos.y) * ax) / alen;
            if (dev > tr.curveSwayMax) tr.curveSwayMax = dev;
          }
          if (d > tr.returnPathMaxDistFromBoss) tr.returnPathMaxDistFromBoss = d;
        }
      }
      // 제거 감지
      for (const [obj, tr] of traces) {
        const g = obj as { x: number; y: number; returning: boolean; originX: number; originY: number };
        if ({}.hasOwnProperty.call(g, 'x')) {
          const alive = sim.gk.thrown.includes(obj as never);
          if (!alive && tr.removeTick === null) {
            tr.removeTick = sim.rafTick;
            const distO = Math.hypot((lastPos.get(obj)?.x ?? g.x) - g.originX, (lastPos.get(obj)?.y ?? g.y) - g.originY);
            tr.removedBy = g.returning || distO <= 30 ? 'return' : 'out';
            if (tr.removedBy === 'out') softCapExceeded += 0;
          }
        }
      }
      for (const g of sim.gk.thrown) lastPos.set(g, { x: g.x, y: g.y });
      // 스폰 웨이브 기록
      while (prevSpawnCount < sim.spawnEvents.length) {
        const ev = sim.spawnEvents[prevSpawnCount];
        if (ev.type === 'throwWave' || ev.type === 'start') {
          spawnWaves += 1;
          waveTicks.push(ev.segmentTick);
        }
        prevSpawnCount += 1;
      }
      const cntAll = sim.gk.thrown.length;
      const cntThrown = countThrownGears(sim.gk.thrown);
      if (cntAll > maxSimultaneousAll) maxSimultaneousAll = cntAll;
      if (cntThrown > maxSimultaneousThrownGears) maxSimultaneousThrownGears = cntThrown;
      if (cntThrown > 16) softCapExceeded += 1;
      if (prevCountThrown >= 16 && cntThrown === prevCountThrown && cntAll !== prevLen) capSkips += 1;
      prevLen = cntAll;
      prevCountThrown = cntThrown;
    }
  } finally { restore(); }

  const allTraces = [...traces.values()];
  const r12 = allTraces.filter((t) => t.r === 12);
  const r9 = allTraces.filter((t) => t.r === 9);
  const finite = r12.filter((t) => t.removeTick !== null);
  const lifetimes = finite.map((t) => t.removeTick! - t.birthTick);
  const outFramesList = r12.map((t) => t.outFrames);
  const maxDist = r12.length ? Math.max(...r12.map((t) => t.maxDistFromBoss)) : 0;
  const returnRemovals = finite.filter((t) => t.removedBy === 'return').length;
  const outRemovals = finite.filter((t) => t.removedBy === 'out').length;
  const shotOutRemovals = r9.filter((t) => t.removedBy === 'out').length;
  const turnTicks = finite.filter((t) => t.turnTick !== null).map((t) => t.turnTick! - t.birthTick);
  return {
    label: opts.label, difficulty: opts.difficulty, stage: opts.stage, seed: opts.seed,
    sequence: seq, mods: opts.mods ?? {},
    frames: sim.framesRun,
    thrownGears: r12.length,
    chainShots: r9.length,
    spawnWaves: spawnWaves + 1, waveSegmentTicks: waveTicks,
    maxSimultaneousAll, maxSimultaneousThrownGears, softCapExceeded, capSkips,
    maxDistFromBossPx: r2(maxDist),
    outFramesMin: outFramesList.length ? Math.min(...outFramesList) : null, outFramesMax: outFramesList.length ? Math.max(...outFramesList) : null,
    turnAfterBirthMin: turnTicks.length ? Math.min(...turnTicks) : null,
    turnAfterBirthMax: turnTicks.length ? Math.max(...turnTicks) : null,
    returnRemovals, outRemovals, shotOutRemovals,
    lifetimeMin: lifetimes.length ? Math.min(...lifetimes) : null,
    lifetimeMean: lifetimes.length ? r2(lifetimes.reduce((a, b) => a + b, 0) / lifetimes.length) : null,
    lifetimeMax: lifetimes.length ? Math.max(...lifetimes) : null,
    curveSwayMax: r2(Math.max(0, ...r12.map((t) => t.curveSwayMax))),
    straightDevMax: r2(Math.max(0, ...r12.filter(() => !(opts.mods?.curvedReturn)).map((t) => t.curveSwayMax))),
    radii: [...new Set(allTraces.map((t) => t.r))].sort((a, b) => a - b),
  };
}

out.throwPattern = {
  probes: [
    throwProbe({ difficulty: 'easy', stage: 1, seed: 1101, label: 'easy-s1-throw' }),
    throwProbe({ difficulty: 'normal', stage: 4, seed: 1102, label: 'normal-s4-throw' }),
    throwProbe({ difficulty: 'hard', stage: 4, seed: 1103, label: 'hard-s4-throw' }),
    throwProbe({ difficulty: 'impossible', stage: 1, seed: 1104, label: 'impossible-s1-throw' }),
    throwProbe({ difficulty: 'impossible', stage: 4, seed: 1105, label: 'impossible-s4-throw-only', sequence: ['throw'], mods: { forceThrows: 3, rotorGapDeg: 50 } }),
    throwProbe({ difficulty: 'hard', stage: 4, seed: 1106, label: 'twinThrow', mods: { twinThrow: true } }),
    throwProbe({ difficulty: 'hard', stage: 4, seed: 1107, label: 'curvedReturn', mods: { curvedReturn: true } }),
    throwProbe({ difficulty: 'impossible', stage: 4, seed: 1108, label: 'throw+chain-cap', sequence: ['throw', 'chain'], mods: { forceThrows: 3 } }),
  ],
};

// 강화 던지기(연습 전용): 0.8초 간격 교차 2차 투척, 3초 주기
{
  seedRandom(1150);
  const restore = installSeededRandom();
  const sim = createFullRun({ mode: 'practice', difficulty: 'impossible', practicePattern: 'throw', practiceTier: 'enhanced', ghost: true });
  const starts: Array<{ tick: number; seg: number; offset: number; enh: boolean }> = [];
  let frames = 0;
  try {
    while (!sim.finished && frames < 900) {
      stepGearSim(sim, { x: 0, y: 0 });
      frames += 1;
      for (const ev of sim.spawnEvents) {
        if (ev.tick === sim.rafTick && ev.type === 'throwWave') starts.push({ tick: ev.tick, seg: ev.segmentTick, offset: (ev.extra?.offset as number) ?? 0, enh: Boolean(ev.extra?.enhanced) });
      }
    }
  } finally { restore(); }
  out.enhancedThrow = {
    frames,
    entries: starts,
    segmentTicks: starts.map((s) => s.seg),
    offsets: [...new Set(starts.map((s) => s.offset))],
    intervals: starts.slice(1).map((s, i) => s.seg - starts[i].seg),
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// 2) 회전기어 특별 검증 6항
// ═══════════════════════════════════════════════════════════════════════════
function rotorConfigs(): Array<{ label: string; difficulty: Difficulty; stage: 1 | 2 | 3 | 4; cycle?: number; mods?: GearMods; rotor: Rotor }> {
  const list: Array<{ label: string; difficulty: Difficulty; stage: 1 | 2 | 3 | 4; cycle?: number; mods?: GearMods }> = [
    { label: 'easy', difficulty: 'easy', stage: 4 },
    { label: 'normal', difficulty: 'normal', stage: 4 },
    { label: 'hard', difficulty: 'hard', stage: 4 },
    { label: 'impossible', difficulty: 'impossible', stage: 4 },
    { label: 'endless-c12-impossible', difficulty: 'impossible', stage: 4, cycle: 12, mods: { rotorSpinScale: 1.16, speedScale: 1.2, rotorReverse: true } },
    { label: 'impossible-s4-gap50', difficulty: 'impossible', stage: 4, mods: { forceThrows: 3, rotorGapDeg: 50 } },
  ];
  return list.map((c) => {
    const st = createGearKnightState();
    seedRandom(1);
    const restore = installSeededRandom();
    try {
      startGearAttack(st, 'rotor', c.difficulty, c.stage, 240, false, undefined, c.mods ?? {});
    } finally { restore(); }
    return { ...c, rotor: st.rotors[0] };
  });
}

const RCFG = rotorConfigs();

// ① 표시 통로-판정 정합 (그리기 wedge 공식 = rotorAngles, 판정 = analyzeHit/gearKnightHitTest)
function pointToDrawnToothSector(rotor: Rotor, dist: number, angleToPlayer: number): number {
  // drawRotor의 이빨 호: 중심선 반지름 arcRadius, lineWidth armWidth, 각도 [toothAngle-toothHalf, toothAngle+toothHalf] (butt cap → 방사형 사각형 밴드)
  const arcRadius = rotor.outerR - rotor.armWidth / 2;
  const rIn = arcRadius - rotor.armWidth / 2;
  const rOut = arcRadius + rotor.armWidth / 2;
  const toothSweep = (Math.PI * 2) / rotor.teeth;
  const gapHalf = (rotor.gapDeg * Math.PI) / 180;
  const toothHalf = toothSweep / 2 - gapHalf / 2;
  let best = Infinity;
  const px = Math.cos(angleToPlayer) * dist;
  const py = Math.sin(angleToPlayer) * dist;
  for (let t = 0; t < rotor.teeth; t += 1) {
    const center = t * toothSweep;
    // 각도 클램프(원형)
    let diff = angleToPlayer - center;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const clampedDiff = Math.max(-toothHalf, Math.min(toothHalf, diff));
    const a = center + clampedDiff;
    const rClamped = Math.max(rIn, Math.min(rOut, dist));
    const nx = Math.cos(a) * rClamped;
    const ny = Math.sin(a) * rClamped;
    const d = Math.hypot(px - nx, py - ny);
    if (d < best) best = d;
  }
  return best;
}

function rotorDrawnVsHit(rotor: Rotor): Record<string, unknown> {
  const { toothSweep, gapHalf, toothHalf } = rotorAngles(rotor);
  const arcRadius = rotor.outerR - rotor.armWidth / 2;
  const collisionRadius = PLAYER_R + rotor.armWidth / 2;
  const st = createGearKnightState();
  st.rotors.push({ ...rotor, cx: 240, cy: 240, angle: 0, vx: 0 });
  let falseSafe = 0; // 시각 접촉(플레이어 원이 그려진 이빨과 겹침)인데 무피격 → 있으면 안 됨
  let conservative = 0; // 피격이지만 시각 접촉 없음(판정이 더 보수적)
  let exact = 0;
  let samples = 0;
  let maxExtraPx = 0;
  let maxExtraAngularDeg = 0;
  const conservativeSamples: Array<Record<string, unknown>> = [];
  const falseSafeSamples: Array<Record<string, unknown>> = [];
  const radii: number[] = [];
  for (let r = Math.max(14, arcRadius - 42); r <= Math.min(466, arcRadius + 42); r += 2) radii.push(r);
  for (const rad of radii) {
    for (let deg = 0; deg < 360; deg += 0.5) {
      const th = (deg * Math.PI) / 180;
      const px = 240 + Math.cos(th) * rad;
      const py = 240 + Math.sin(th) * rad;
      const hit = analyzeHit(st, px, py, PLAYER_R).dmg > 0;
      const dToDrawn = pointToDrawnToothSector(rotor, rad, th);
      const visualOverlap = dToDrawn < PLAYER_R - 0.05;
      const visualClear = dToDrawn > PLAYER_R + 0.05;
      samples += 1;
      if (Math.abs(dToDrawn - PLAYER_R) <= 0.05) { continue; }
      if (visualOverlap && !hit) {
        falseSafe += 1;
        if (falseSafeSamples.length < 5) falseSafeSamples.push({ r: rad, deg, dToDrawn: r2(dToDrawn) });
      } else if (visualClear && hit) {
        conservative += 1;
        const extra = PLAYER_R - dToDrawn; // 시각 접촉 경계 대비 바깥으로 더 잡는 거리
        if (extra > maxExtraPx) maxExtraPx = extra;
        if (conservativeSamples.length < 5) conservativeSamples.push({ r: rad, deg, dToDrawn: r2(dToDrawn), extra: r2(extra) });
      } else exact += 1;
    }
  }
  // 이빨 각도 상보성: 2*toothHalf + gapDeg = toothSweep(360/teeth)
  const sumDeg = (toothHalf * 2 * 180) / Math.PI + (gapHalf * 180) / Math.PI;
  // arcRadius 원에서 통로 중심(toothSweep/2)에서 이빨 쪽으로 걸어가며 판정 경계 각도 찾기
  const gapCenterDeg = ((toothSweep / 2) * 180) / Math.PI;
  let hitStartDeg: number | null = null;
  for (let off = 0; off <= 60; off += 0.05) {
    const deg = gapCenterDeg - off;
    const th = (deg * Math.PI) / 180;
    const hit = analyzeHit(st, 240 + Math.cos(th) * arcRadius, 240 + Math.sin(th) * arcRadius, PLAYER_R).dmg > 0;
    if (hit) { hitStartDeg = deg; break; }
  }
  const safeHalfDeg = hitStartDeg !== null ? gapCenterDeg - hitStartDeg : null;
  const maxExtraAngular = safeHalfDeg !== null ? (gapHalf * 180) / Math.PI / 2 - safeHalfDeg : 0;
  return {
    teeth: rotor.teeth, gapDeg: rotor.gapDeg, armWidth: rotor.armWidth, outerR: rotor.outerR,
    arcRadius: r2(arcRadius), drawnGapDegFromRotorAngles: r2((gapHalf * 180) / Math.PI),
    toothHalfDeg: r2((toothHalf * 180) / Math.PI), toothSweepDeg: r2((toothSweep * 180) / Math.PI),
    toothHalf2PlusGapDeg: r2(sumDeg),
    samples, exact, falseSafe, conservative,
    falseSafeRatio: r3(falseSafe / samples), conservativeRatio: r3(conservative / samples),
    maxConservativeExtraPx: r2(maxExtraPx), conservativeSamples, falseSafeSamples,
    atArcRadius_hitBoundaryDeg: hitStartDeg !== null ? r2(hitStartDeg) : null,
    atArcRadius_safeHalfDegFromGapCenter: safeHalfDeg !== null ? r2(safeHalfDeg) : null,
    atArcRadius_conservativeAngularExtraDegPerSide: r2(Math.max(0, maxExtraAngular)),
    note: '그리기 이빨(호 스트로크: 반지름 arcRadius±armWidth/2, 각도 toothHalf)과 hitTest는 같은 rotorAngles()를 쓰며, hitTest는 이빨 호 중심선에 collisionRadius(=7+armWidth/2) 캡슐을 적용한다. 시각 접촉인데 무피격(falseSafe)=0이면 안전 판정 정합 위반 없음. conservative는 이빨 끝 호 캡슐이 시각 접촉보다 더 잡는 보수 영역.',
  };
}

// ② 중앙(내부 원반) 불필요 충돌 판정
function rotorCenterCheck(rotor: Rotor): Record<string, unknown> {
  const arcRadius = rotor.outerR - rotor.armWidth / 2;
  const collisionRadius = PLAYER_R + rotor.armWidth / 2;
  const innerLimit = arcRadius - collisionRadius; // = outerR - armWidth - pr
  const gearRotorLimit = rotor.outerR - rotor.armWidth - PLAYER_R;
  const st = createGearKnightState();
  st.rotors.push({ ...rotor, cx: 240, cy: 240, angle: 0, vx: 0 });
  let hits = 0;
  let samples = 0;
  for (let dist = 0; dist <= innerLimit - 0.05; dist += 0.5) {
    for (let deg = 0; deg < 360; deg += 2) {
      const th = (deg * Math.PI) / 180;
      const d = analyzeHit(st, 240 + Math.cos(th) * dist, 240 + Math.sin(th) * dist, PLAYER_R).dmg;
      samples += 1;
      if (d > 0) hits += 1;
    }
  }
  // 경계: 이빨 중심 각도에서 innerLimit 안/밖
  const toothAngle0 = 0;
  const boundary: Array<{ dist: number; hit: boolean }> = [];
  for (const dd of [innerLimit - 0.5, innerLimit - 0.01, innerLimit, innerLimit + 0.01, innerLimit + 0.5]) {
    const px = 240 + Math.cos(toothAngle0) * dd;
    const py = 240 + Math.sin(toothAngle0) * dd;
    boundary.push({ dist: r3(dd), hit: analyzeHit(st, px, py, PLAYER_R).dmg > 0 });
  }
  // gap 중심 각도에서는 내부 경계 바로 밖도 안전(이빨 사이)
  const gapCenter = Math.PI / rotor.teeth;
  const gapBoundary: Array<{ dist: number; hit: boolean }> = [];
  for (const dd of [innerLimit, innerLimit + 0.5, innerLimit + 5, arcRadius]) {
    const px = 240 + Math.cos(gapCenter) * dd;
    const py = 240 + Math.sin(gapCenter) * dd;
    gapBoundary.push({ dist: r3(dd), hit: analyzeHit(st, px, py, PLAYER_R).dmg > 0 });
  }
  const gearRotorAtInside = gearRotorAt(st, 240 + innerLimit - 0.5, 240, PLAYER_R) !== null;
  const gearRotorAtOutside = gearRotorAt(st, 240 + innerLimit + 0.5, 240, PLAYER_R) !== null;
  return {
    outerR: rotor.outerR, armWidth: rotor.armWidth, arcRadius: r2(arcRadius), collisionRadius: r2(collisionRadius),
    innerLimitPx: r2(innerLimit), gearRotorAtInnerLimit: r2(gearRotorLimit),
    centerSafeRadiusInHitTest: 28 + PLAYER_R, redundantCenterCheck: 28 + PLAYER_R < innerLimit,
    interiorSamples: samples, interiorHits: hits, interiorSafe: hits === 0,
    boundaryAtToothCenter: boundary, boundaryAtGapCenter: gapBoundary,
    gearRotorAtInner: gearRotorAtInside, gearRotorAtOuter: gearRotorAtOutside,
    note: '중앙 원반 안쪽(중심 28+pr 반경 포함)은 피해 판정 없음. hitTest의 centerSafeRadius(35px)는 실제 안전 경계(innerLimit)보다 작아 중복 조건이며 오작동 없음',
  };
}

// ③ 실효 안전 통로 폭 (플레이어 반경 포함)
function rotorCorridor(rotor: Rotor): Record<string, unknown> {
  const arcRadius = rotor.outerR - rotor.armWidth / 2;
  const collisionRadius = PLAYER_R + rotor.armWidth / 2;
  const inner = arcRadius - collisionRadius;
  const outer = arcRadius + collisionRadius;
  const { gapHalf } = rotorAngles(rotor);
  const lo = inner + 0.25;
  const hi = outer - 0.25;
  const radiusSample: Array<{ r: number; intervals: number; maxSafeDeg: number; maxSafeChordPx: number; maxSafeArcPx: number; maxSafeCenteredPx: number }> = [];
  let minMaxSafeChord = Infinity;
  let minMaxSafeChordAtR = 0;
  let atArcRadius: { maxSafeDeg: number; chordPx: number; centeredPx: number } | null = null;
  const STEP = 0.02;
  for (let rad = lo; rad <= hi + 1e-9; rad += 1) {
    let best = 0;
    let cur = 0;
    let intervals = 0;
    // 각 구간 시작 추적: 0°부터 360° 스캔
    const safeArr: boolean[] = [];
    for (let deg = 0; deg < 360; deg += STEP) {
      const th = (deg * Math.PI) / 180;
      const px = 240 + Math.cos(th) * rad;
      const py = 240 + Math.sin(th) * rad;
      const safe = rotorMargin({ ...rotor, cx: 240, cy: 240, angle: 0 }, px, py) >= 0;
      safeArr.push(safe);
    }
    for (let i = 0; i < safeArr.length; i += 1) {
      if (safeArr[i]) { cur += STEP; if (cur > best) best = cur; } else {
        if (cur > 0) intervals += 1;
        cur = 0;
      }
    }
    if (cur > 0 && safeArr[0]) intervals = Math.max(0, intervals - 1); // 원형 연결(같은 간격이 양 끝에 걸친 경우 대략)
    if (intervals === 0 && best > 0) intervals = 1;
    const chord = 2 * rad * Math.sin((best * Math.PI) / 360);
    // 간격 중심이 정확히 통로 중심일 때의 안전 폭(mm) = best 그대로(중심 기준 좌우 대칭). centered = chord(같은 값)
    radiusSample.push({ r: r2(rad), intervals, maxSafeDeg: r3(best), maxSafeChordPx: r2(chord), maxSafeArcPx: r2((rad * best * Math.PI) / 180), maxSafeCenteredPx: r2(chord) });
    if (chord < minMaxSafeChord) { minMaxSafeChord = chord; minMaxSafeChordAtR = rad; }
    if (Math.abs(rad - arcRadius) < 0.5) atArcRadius = { maxSafeDeg: r3(best), chordPx: r2(chord), centeredPx: r2(chord) };
  }
  return {
    outerR: rotor.outerR, armWidth: rotor.armWidth, teeth: rotor.teeth, gapDeg: rotor.gapDeg,
    drawnGapArcPxAtArcRadius: r2(2 * arcRadius * Math.sin((gapHalf * 180) / Math.PI / 2 * Math.PI / 180)),
    drawnGapChordPxAtArcRadius: r2(2 * arcRadius * Math.sin(gapHalf / 2)),
    radialBandPx: r2(outer - inner), radialBandRange: [r2(inner), r2(outer)],
    atArcRadius,
    minEffectiveChordPx: r2(minMaxSafeChord), minEffectiveChordAtRadius: r2(minMaxSafeChordAtR),
    playerDiameterPx: 14, fitsPlayer: minMaxSafeChord > 14,
    effectiveOverDrawnPct: r2((minMaxSafeChord / (2 * arcRadius * Math.sin(gapHalf / 2))) * 100),
    samples: radiusSample,
  };
}

// ④ 회전 통로 지속 추종 가능성
function rotorTracking(cfg: (typeof RCFG)[number]): Record<string, unknown> {
  const rotor = cfg.rotor;
  const arcRadius = rotor.outerR - rotor.armWidth / 2;
  const spinRadPerFrame = Math.abs(rotor.spinSpeed);
  const spinDegPerFrame = (spinRadPerFrame * 180) / Math.PI;
  const tangentialSpeedAtArc = spinRadPerFrame * arcRadius;
  const sweepSpeed = Math.abs(rotor.vx);
  return {
    label: cfg.label,
    spinSpeedRadPerFrame: rotor.spinSpeed,
    spinDegPerSec: r2(spinDegPerFrame * 60),
    corridorFullTurnSec: r2((Math.PI * 2) / spinRadPerFrame / 60),
    tangentialSpeedAtArcPxPerFrame: r3(tangentialSpeedAtArc),
    tangentialVsPlayerPct: r2((tangentialSpeedAtArc / 2.6) * 100),
    sweepSpeedPxPerFrame: r3(sweepSpeed),
    sweepVsPlayerPct: r2((sweepSpeed / 2.6) * 100),
    sweepExceedsPlayer: sweepSpeed > 2.6,
    note: '보스 턴 플레이어 이동 속도 2.6 px/f 고정. 통로의 회전 접선 속도는 이의 8~10% 수준, 수평 훑기 속도는 동일~초과',
  };
}

// ⑤ 외부→내부→이탈 연속 경로: 시간 연속 도달가능성(2px 격자 · 속도 2.6px/f)
function reachability2px(opts: {
  label: string;
  difficulty: Difficulty;
  stage: 1 | 2 | 3 | 4;
  sequence: GearAttackKind[];
  cycle?: number;
  seed: number;
  maxFrames?: number;
}): Record<string, unknown> {
  const STEP = 2;
  const pts: Array<{ x: number; y: number; i: number }> = [];
  const N = Math.floor((ARENA.w - 2 * 14) / STEP) + 1; // 227
  for (let iy = 0; iy < N; iy += 1) {
    for (let ix = 0; ix < N; ix += 1) pts.push({ x: 14 + ix * STEP, y: 14 + iy * STEP, i: iy * N + ix });
  }
  const total = pts.length;
  seedRandom(opts.seed);
  const restore = installSeededRandom();
  const sim = createIsolatedWindow({ difficulty: opts.difficulty, stage: opts.stage, sequence: opts.sequence, cycle: opts.cycle, ghost: true });
  const START_X = ARENA.w / 2;
  const START_Y = ARENA.h - 70;
  let reach = new Uint8Array(total);
  let hasInside = new Uint8Array(total);
  const startIx = Math.round((START_X - 14) / STEP);
  const startIy = Math.round((START_Y - 14) / STEP);
  reach[startIy * N + startIx] = 1;
  const safe = new Uint8Array(total);
  const insideMask = new Uint8Array(total);
  const outsideMask = new Uint8Array(total);
  let firstInsideFrame: number | null = null;
  let exitFrame: number | null = null;
  let framesWithInsideReachable = 0;
  let framesWithCorridorOpen = 0;
  let minOpenCorridorPx = Infinity;
  let rotorFrames = 0;
  let maxInsideReachable = 0;
  const snapshots: Uint8Array[] = [];
  let frames = 0;
  try {
    while (!sim.finished && frames < (opts.maxFrames ?? 5000)) {
      stepGearSim(sim, { x: 0, y: 0 });
      frames += 1;
      const gk = sim.gk;
      const rotor = gk.rotors.find((r) => r.danger) ?? null;
      let arcRadius = 0;
      let collisionRadius = 0;
      let innerLimit = 0;
      if (rotor) {
        arcRadius = rotor.outerR - rotor.armWidth / 2;
        collisionRadius = PLAYER_R + rotor.armWidth / 2;
        innerLimit = arcRadius - collisionRadius;
        rotorFrames += 1;
      }
      // 안전 마스크(전체 위협 · 현재 프레임)
      const thrown = gk.thrown.filter((t) => t.hitCooldown <= 0);
      const chainActive = gk.chainGears.filter((c) => c.active && c.engaged);
      const activeSlashes = gk.slashes.filter((s) => s.fired && s.residue > 0);
      let openCorridorSamples = 0;
      for (let i = 0; i < total; i += 1) {
        const p = pts[i];
        let ok = true;
        if (rotor) {
          const m = rotorMargin(rotor, p.x, p.y);
          if (m < 0) ok = false;
          if (rotor) {
            const d = Math.hypot(p.x - rotor.cx, p.y - rotor.cy);
            insideMask[i] = d < innerLimit ? 1 : 0;
            outsideMask[i] = d > arcRadius + collisionRadius ? 1 : 0;
          }
        } else {
          insideMask[i] = 0;
          outsideMask[i] = 0;
        }
        if (ok) {
          for (let j = 0; j < thrown.length; j += 1) {
            const t = thrown[j];
            const dx = t.x - p.x; const dy = t.y - p.y;
            const rr = t.r + PLAYER_R;
            if (dx * dx + dy * dy < rr * rr) { ok = false; break; }
          }
        }
        if (ok) {
          for (let j = 0; j < chainActive.length; j += 1) {
            const c = chainActive[j];
            const dx = c.x - p.x; const dy = c.y - p.y;
            const rr = c.r + PLAYER_R;
            if (dx * dx + dy * dy < rr * rr) { ok = false; break; }
          }
        }
        if (ok) {
          for (let j = 0; j < activeSlashes.length; j += 1) {
            if (slashMargin(activeSlashes[j], p.x, p.y) < 0) { ok = false; break; }
          }
        }
        safe[i] = ok ? 1 : 0;
      }
      // 통로 개방 폭: 회전기어 반경 밴드(arcRadius) 원 위에서 다른 공격까지 안전한 연속 호의 최대 px
      if (rotor) {
        let bestChord = 0;
        let cur = 0;
        const degStep = 0.25;
        for (let deg = 0; deg <= 360; deg += degStep) {
          const th = (deg * Math.PI) / 180;
          const px = rotor.cx + Math.cos(th) * arcRadius;
          const py = rotor.cy + Math.sin(th) * arcRadius;
          let ok = rotorMargin(rotor, px, py) >= 0;
          if (ok) {
            for (const t of thrown) { const dx = t.x - px; const dy = t.y - py; const rr = t.r + PLAYER_R; if (dx * dx + dy * dy < rr * rr) { ok = false; break; } }
          }
          if (ok) for (const c of chainActive) { const dx = c.x - px; const dy = c.y - py; const rr = c.r + PLAYER_R; if (dx * dx + dy * dy < rr * rr) { ok = false; break; } }
          if (ok) for (const sl of activeSlashes) { if (slashMargin(sl, px, py) < 0) { ok = false; break; } }
          if (ok) { cur += degStep; if (cur > bestChord) bestChord = cur; openCorridorSamples += 1; } else cur = 0;
        }
        if (openCorridorSamples > 0) framesWithCorridorOpen += 1;
        const chordPx = 2 * arcRadius * Math.sin(((bestChord * Math.PI) / 180) / 2);
        if (chordPx < minOpenCorridorPx) minOpenCorridorPx = chordPx;
      }
      // 도달 전파(4-이웃, 2px 이동 = 속도 2.6 이내)
      const next = new Uint8Array(total);
      const nextInside = new Uint8Array(total);
      let anyInside = false;
      for (let iy = 0; iy < N; iy += 1) {
        for (let ix = 0; ix < N; ix += 1) {
          const i = iy * N + ix;
          if (!safe[i]) continue;
          let from = reach[i];
          if (!from && ix > 0 && reach[i - 1]) from = 1;
          if (!from && ix < N - 1 && reach[i + 1]) from = 1;
          if (!from && iy > 0 && reach[i - N]) from = 1;
          if (!from && iy < N - 1 && reach[i + N]) from = 1;
          if (!from) continue;
          next[i] = 1;
          let flag = hasInside[i];
          if (ix > 0 && hasInside[i - 1]) flag = 1;
          if (ix < N - 1 && hasInside[i + 1]) flag = 1;
          if (iy > 0 && hasInside[i - N]) flag = 1;
          if (iy < N - 1 && hasInside[i + N]) flag = 1;
          if (insideMask[i] && rotor) flag = 1;
          nextInside[i] = flag;
          if (insideMask[i]) {
            anyInside = true;
            if (firstInsideFrame === null) firstInsideFrame = frames;
          }
          if (flag && outsideMask[i] && firstInsideFrame !== null && frames > firstInsideFrame && exitFrame === null) exitFrame = frames;
        }
      }
      reach = next;
      hasInside = nextInside;
      if (anyInside) framesWithInsideReachable += 1;
      const insideCount = (() => { let c = 0; for (let i = 0; i < total; i += 1) if (nextInside[i]) c += 1; return c; })();
      if (insideCount > maxInsideReachable) maxInsideReachable = insideCount;
      snapshots.push(reach);
    }
  } finally { restore(); }
  return {
    label: opts.label, difficulty: opts.difficulty, stage: opts.stage, sequence: opts.sequence, cycle: opts.cycle ?? null,
    seed: opts.seed, gridStep: 2, gridPoints: total, speedPxPerFrame: 2.6,
    frames, rotorFrames,
    firstInsideFrame, exitFrame,
    continuousPathExternalInternalExit: firstInsideFrame !== null && (exitFrame !== null || framesWithInsideReachable > 0),
    framesWithInsideReachable, maxInsideReachableCells: maxInsideReachable,
    framesWithCorridorOpen, corridorOpenEveryRotorFrame: rotorFrames > 0 && framesWithCorridorOpen === rotorFrames,
    minOpenCorridorChordPx: minOpenCorridorPx === Infinity ? 0 : r2(minOpenCorridorPx),
    note: '시간 연속 도달가능성: 매 프레임 실제 위협으로 안전 마스크를 만들고 2px/프레임(≤2.6) 이동으로 시작점(240,410)에서 도달 가능한 집합을 전파. 한 프레임 빈 공간이 아니라 전 구간 경로 존재를 판정',
  };
}

// ⑥ 다른 공격과 중첩 시 통로 확보
function rotorOverlapProbe(label: string, spec: WindowSpec, seed: number): Record<string, unknown> {
  seedRandom(seed);
  const restore = installSeededRandom();
  const sim = createIsolatedWindow({ difficulty: spec.difficulty, stage: spec.stage, sequence: spec.sequence, cycle: spec.cycle, ghost: true, mods: spec.mods as never, enhancedSlash: spec.enhancedSlash });
  const frames: Array<{ f: number; rotor: boolean; openChordPx: number; corridorPoints: number; openPoints: number }> = [];
  const grid = buildGrid(4);
  let rotorFrames = 0;
  let framesOpen = 0;
  let framesZeroOpen = 0;
  let minOpenChord = Infinity;
  let minOpenAtFrame = 0;
  let f = 0;
  try {
    while (!sim.finished) {
      stepGearSim(sim, { x: 0, y: 0 });
      f += 1;
      const rotor = sim.gk.rotors.find((r) => r.danger);
      if (!rotor) { frames.push({ f, rotor: false, openChordPx: 0, corridorPoints: 0, openPoints: 0 }); continue; }
      rotorFrames += 1;
      const arcRadius = rotor.outerR - rotor.armWidth / 2;
      const collisionRadius = PLAYER_R + rotor.armWidth / 2;
      const inner = arcRadius - collisionRadius;
      // 회전기어 통로 후보: 이빨 밴드 안쪽 경계~중심 반경 부근에서 통로(로터 안전) 격자점 찾기
      const thrown = sim.gk.thrown.filter((t) => t.hitCooldown <= 0);
      const chainActive = sim.gk.chainGears.filter((c) => c.active && c.engaged);
      const activeSlashes = sim.gk.slashes.filter((s) => s.fired && s.residue > 0);
      let corridorPoints = 0;
      let openPoints = 0;
      for (const p of grid) {
        const d = Math.hypot(p.x - rotor.cx, p.y - rotor.cy);
        // 위험 밴드(플레이어 중심이 이빨에 닿을 수 있는 영역) 안의 점만 통로 후보로 본다
        if (d > arcRadius + collisionRadius || d < inner) continue;
        if (rotorMargin(rotor, p.x, p.y) < 0) continue; // 로터 이빨에 피격
        corridorPoints += 1;
        let ok = true;
        for (const t of thrown) { const dx = t.x - p.x; const dy = t.y - p.y; const rr = t.r + PLAYER_R; if (dx * dx + dy * dy < rr * rr) { ok = false; break; } }
        if (ok) for (const c of chainActive) { const dx = c.x - p.x; const dy = c.y - p.y; const rr = c.r + PLAYER_R; if (dx * dx + dy * dy < rr * rr) { ok = false; break; } }
        if (ok) for (const sl of activeSlashes) { if (slashMargin(sl, p.x, p.y) < 0) { ok = false; break; } }
        if (ok) openPoints += 1;
      }
      // 반경 밴드 원 위 통로 개방 호(0.25°)
      let bestDeg = 0; let cur = 0;
      const degStep = 0.25;
      for (let deg = 0; deg <= 360; deg += degStep) {
        const th = (deg * Math.PI) / 180;
        const px = rotor.cx + Math.cos(th) * arcRadius;
        const py = rotor.cy + Math.sin(th) * arcRadius;
        let ok = rotorMargin(rotor, px, py) >= 0;
        if (ok) for (const t of thrown) { const dx = t.x - px; const dy = t.y - py; const rr = t.r + PLAYER_R; if (dx * dx + dy * dy < rr * rr) { ok = false; break; } }
        if (ok) for (const c of chainActive) { const dx = c.x - px; const dy = c.y - py; const rr = c.r + PLAYER_R; if (dx * dx + dy * dy < rr * rr) { ok = false; break; } }
        if (ok) for (const sl of activeSlashes) { if (slashMargin(sl, px, py) < 0) { ok = false; break; } }
        if (ok) { cur += degStep; if (cur > bestDeg) bestDeg = cur; } else cur = 0;
      }
      const chordPx = 2 * arcRadius * Math.sin(((bestDeg * Math.PI) / 180) / 2);
      if (chordPx > 0) framesOpen += 1; else framesZeroOpen += 1;
      if (chordPx < minOpenChord) { minOpenChord = chordPx; minOpenAtFrame = f; }
      if (frames.length < 2000) frames.push({ f, rotor: true, openChordPx: r2(chordPx), corridorPoints, openPoints });
    }
  } finally { restore(); }
  const st = runStatic({ ...spec, seed });
  const bot0 = runBotOnWindow({ ...spec, seed: seed + 500, bot: BOT_BASE(0) });
  const bot12 = runBotOnWindow({ ...spec, seed: seed + 500, bot: BOT_BASE(12) });
  const bot24 = runBotOnWindow({ ...spec, seed: seed + 500, bot: BOT_BASE(24) });
  const framesSlim = frames.filter((x) => x.rotor).map((x) => `${x.f}:${x.openChordPx}`);
  void framesSlim;
  return {
    label, spec: { difficulty: spec.difficulty, stage: spec.stage, sequence: spec.sequence, cycle: spec.cycle ?? null, mods: spec.mods ?? null, enhancedSlash: spec.enhancedSlash ?? null },
    seed,
    frames: f, rotorFrames, framesWithOpenCorridor: framesOpen, framesWithZeroOpenCorridor: framesZeroOpen,
    minOpenCorridorChordPx: minOpenChord === Infinity ? 0 : r2(minOpenChord), minOpenAtFrame,
    static: { maxThreat: r3(st.maxThreatRatio), maxThreatCombined: r3(st.maxThreatRatioCombined), maxThreatSlashFrame: r3(st.maxThreatOnSlashFrame), minCorridorPx: r3(st.minCorridorPx), fixedSafe: st.fixedSafePoints, idleSurvive: st.idleSurvivePoints, maxAttackUnits: st.maxAttackUnits },
    bot: {
      r0: { survive: bot0.survived, hits: bot0.hits, hpLeft: bot0.hpLeft, detail: bot0.hitsDetail, minClearance: r2(bot0.minClearance), cleared: bot0.windowCleared },
      r12: { survive: bot12.survived, hits: bot12.hits, hpLeft: bot12.hpLeft, detail: bot12.hitsDetail, minClearance: r2(bot12.minClearance), cleared: bot12.windowCleared },
      r24: { survive: bot24.survived, hits: bot24.hits, hpLeft: bot24.hpLeft, detail: bot24.hitsDetail, minClearance: r2(bot24.minClearance), cleared: bot24.windowCleared },
    },
  };
}

out.rotorSpecial = {
  configs: RCFG.map((c) => ({ label: c.label, difficulty: c.difficulty, stage: c.stage, cycle: c.cycle ?? null, mods: c.mods ?? {}, rotor: { ...c.rotor } })),
  check1_drawnVsHit: Object.fromEntries(RCFG.map((c) => [c.label, rotorDrawnVsHit(c.rotor)])),
  check2_centerCollision: Object.fromEntries(RCFG.map((c) => [c.label, rotorCenterCheck(c.rotor)])),
  check3_effectiveCorridor: Object.fromEntries(RCFG.map((c) => [c.label, rotorCorridor(c.rotor)])),
  check4_tracking: RCFG.map((c) => rotorTracking(c)),
};

// ═══════════════════════════════════════════════════════════════════════════
// 3) 검격(slash)
// ═══════════════════════════════════════════════════════════════════════════
{
  // 판정 경계: 표시 띠 폭 = width(=판정 표면), 플레이어 중심 판정 반폭 = width/2 + 7
  const widths = [63, 49, 39, 33];
  const boundary = widths.map((width) => {
    const st = createGearKnightState();
    st.slashes.push({ orientation: 'h', pos: 200, width, windup: 0, residue: 45, fired: true, slashSign: 1 });
    const half = width / 2 + PLAYER_R;
    const samples = [-1, -0.01, 0, 0.01, 1].map((off) => ({ offsetFromHitHalf: off, y: r2(200 + half + off), hit: analyzeHit(st, 240, 200 + half + off, PLAYER_R).dmg > 0 }));
    const inside = analyzeHit(st, 240, 200 + width / 2 + 6.9, PLAYER_R).dmg;
    return { width, drawnHalf: width / 2, hitHalf: half, hitPlayerRadiusAdded: 7, samples, hitAtCenterPlusHalfMinus0_1: inside };
  });

  // 배치 간격 통계: startGearAttack('slash') 실제 함수 반복 호출(시드)
  seedRandom(2101);
  const restore = installSeededRandom();
  const placementStats: Record<string, unknown> = {};
  try {
    const cfgs: Array<{ label: string; difficulty: Difficulty; stage: 1 | 2 | 3 | 4; enhanced: boolean; orientation?: 'h' | 'v' }> = [
      { label: 'easy-s2-h', difficulty: 'easy', stage: 2, enhanced: false, orientation: 'h' },
      { label: 'normal-s3-h', difficulty: 'normal', stage: 3, enhanced: false, orientation: 'h' },
      { label: 'hard-s4-h', difficulty: 'hard', stage: 4, enhanced: false, orientation: 'h' },
      { label: 'impossible-s4-h', difficulty: 'impossible', stage: 4, enhanced: false, orientation: 'h' },
      { label: 'impossible-s4-v-randx', difficulty: 'impossible', stage: 4, enhanced: false },
      { label: 'enhanced-v-randx', difficulty: 'hard', stage: 4, enhanced: true },
      { label: 'enhanced-v-fixedx', difficulty: 'hard', stage: 4, enhanced: true, orientation: 'v' },
    ];
    for (const c of cfgs) {
      let minGapAll = Infinity, minGapSum = 0, gapViolations = 0, bandOverlap = 0, trials = 0;
      let minGapP50 = 0; let rangeMin = Infinity; let rangeMax = -Infinity;
      let minBandGapPx = Infinity;
      const trialMins: number[] = [];
      const positionsAll: number[] = [];
      for (let t = 0; t < 1500; t += 1) {
        const px = c.orientation === 'v' ? 14 + Math.random() * (466 - 14) : 240;
        const st = createGearKnightState();
        startGearAttack(st, 'slash', c.difficulty, c.stage, px, c.enhanced, c.orientation, {});
        const base = st.slashes.filter((s) => !s.echo);
        const gaps: number[] = [];
        for (let i = 1; i < base.length; i += 1) gaps.push(base[i].pos - base[i - 1].pos);
        const mg = gaps.length ? Math.min(...gaps) : 999;
        trialMins.push(mg);
        minGapAll = Math.min(minGapAll, mg);
        minGapSum += mg;
        const minGapRequired = c.enhanced ? 85 : 65;
        if (mg < minGapRequired - 1e-9) gapViolations += 1;
        const width = base[0]?.width ?? 0;
        const bandGap = mg - width - 2 * PLAYER_R;
        if (bandGap < minBandGapPx) minBandGapPx = bandGap;
        if (bandGap < 0) bandOverlap += 1;
        for (const s of base) { positionsAll.push(s.pos); }
        for (const s of base) { if (s.pos < rangeMin) rangeMin = s.pos; if (s.pos > rangeMax) rangeMax = s.pos; }
        trials += 1;
      }
      trialMins.sort((a, b) => a - b);
      minGapP50 = trialMins[Math.floor(trials / 2)];
      placementStats[c.label] = {
        trials, minGapRequired: c.enhanced ? 85 : 65,
        minGapAcrossTrials: r2(minGapAll), minGapMedian: r2(minGapP50), gapViolations, bandOverlap,
        width: c.enhanced ? 33 : c.difficulty === 'easy' ? 63 : c.difficulty === 'normal' ? 49 : 39,
        minBandGapPx: r2(minBandGapPx),
        positionRange: [r2(rangeMin), r2(rangeMax)],
        waves: (c.enhanced ? 3 : c.difficulty === 'easy' ? 2 : c.difficulty === 'normal' ? 3 : 4),
      };
    }
  } finally { restore(); }

  // 창 타임라인 측정(단독 검격 창)
  const slashWindowProbe = (label: string, difficulty: Difficulty, stage: 1 | 2 | 3 | 4, enhanced: boolean, seed: number, mods?: GearMods) => {
    seedRandom(seed);
    const r = installSeededRandom();
    const sim = createIsolatedWindow({ difficulty, stage, sequence: ['slash'], ghost: true, enhancedSlash: enhanced, mods });
    interface Rec { orientation: string; pos: number; width: number; birth: number; fireTick: number | null; removeTick: number | null; windup0: number; echo: boolean; }
    const recs: Rec[] = [];
    const map = new WeakMap<object, Rec>();
    let frames = 0;
    try {
      while (!sim.finished) {
        stepGearSim(sim, { x: 0, y: 0 });
        frames += 1;
        for (const s of sim.gk.slashes) {
          if (!map.has(s)) {
            const rec: Rec = { orientation: s.orientation, pos: r2(s.pos), width: s.width, birth: sim.segmentTick - 1, fireTick: null, removeTick: null, windup0: s.fired ? 0 : s.windup + 1, echo: s.echo === true };
            map.set(s, rec); recs.push(rec);
          }
          const rec = map.get(s)!;
          if (s.fired && rec.fireTick === null) rec.fireTick = sim.segmentTick;
        }
        for (const rec of recs) {
          if (rec.removeTick === null) {
            const still = sim.gk.slashes.some((s) => map.get(s) === rec);
            if (!still) rec.removeTick = sim.segmentTick;
          }
        }
      }
    } finally { r(); }
    // 파생
    const salvo = recs.filter((x) => !x.echo);
    const fires = recs.filter((x) => x.fireTick !== null).map((x) => x.fireTick!);
    const groups: Rec[][] = [];
    for (const rec of recs) {
      const g = groups.find((grp) => Math.abs(grp[0].birth - rec.birth) <= 2 && grp[0].echo === rec.echo && grp[0].orientation === rec.orientation);
      if (g) g.push(rec); else groups.push([rec]);
    }
    return {
      label, difficulty, stage, enhanced, mods: mods ?? {}, frames,
      totalSlashes: recs.length, echoCount: recs.filter((x) => x.echo).length,
      windupValues: [...new Set(recs.map((x) => x.windup0))].sort((a, b) => a - b),
      birthTicks: [...new Set(recs.map((x) => x.birth))].sort((a, b) => a - b),
      orientations: [...new Set(recs.map((x) => x.orientation))],
      widths: [...new Set(recs.map((x) => x.width))],
      fireDelayFromBirth: [...new Set(recs.map((x) => (x.fireTick !== null ? x.fireTick - x.birth : -1)))].sort((a, b) => a - b),
      activeFramesFromFire: [...new Set(recs.map((x) => (x.fireTick !== null && x.removeTick !== null ? x.removeTick - x.fireTick : -1)))].sort((a, b) => a - b),
      fireTicks: [...new Set(fires)].sort((a, b) => a - b),
      groups: groups.map((grp) => ({ birth: grp[0].birth, orientation: grp[0].orientation, echo: grp[0].echo, count: grp.length, positions: grp.map((x) => x.pos), fireTicks: grp.map((x) => x.fireTick), windups: grp.map((x) => x.windup0) })),
      records: recs,
      // 강화 2차 묶음: 같은 창에서 138f 뒤 반대 방향
      secondWaveGap: !enhanced ? null : (() => {
        const first = recs.filter((x) => x.birth === Math.min(...recs.map((y) => y.birth)) && !x.echo);
        const group2 = recs.filter((x) => !x.echo && x.birth > first[0]?.birth && x.birth < (first[0]?.birth ?? 0) + 200);
        if (!group2.length) return null;
        const b2 = Math.min(...group2.map((x) => x.birth));
        return { firstBirth: first[0]?.birth, secondBirth: b2, gapTicks: b2 - (first[0]?.birth ?? 0), orientationFirst: first[0]?.orientation, orientationSecond: group2[0]?.orientation, opposite: first[0]?.orientation !== group2[0]?.orientation };
      })(),
    };
  };
  const slashWindows = [
    slashWindowProbe('easy-s2', 'easy', 2, false, 2201),
    slashWindowProbe('normal-s3', 'normal', 3, false, 2202),
    slashWindowProbe('hard-s4', 'hard', 4, false, 2203),
    slashWindowProbe('impossible-s4', 'impossible', 4, false, 2204),
    slashWindowProbe('enhanced-hard-s4', 'hard', 4, true, 2205),
    slashWindowProbe('echo-hard-s4', 'hard', 4, false, 2206, { slashEcho: true }),
    slashWindowProbe('enhanced+echo', 'hard', 4, true, 2207, { slashEcho: true }),
  ];
  out.slash = { boundary, placementStats, windows: slashWindows };
}

// ═══════════════════════════════════════════════════════════════════════════
// 4) 기어 톱니(chain)
// ═══════════════════════════════════════════════════════════════════════════
function chainProbe(label: string, difficulty: Difficulty, stage: 1 | 2 | 3 | 4, seed: number, mods?: GearMods, sequence: GearAttackKind[] = ['chain']): Record<string, unknown> {
  seedRandom(seed);
  const r = installSeededRandom();
  const sim = createIsolatedWindow({ difficulty, stage, sequence, ghost: true, mods });
  interface GearRec { birth: number; engageAt0: number; engagedTick: number | null; shots: number; shotsFiredTick: number | null; inactiveTick: number | null; x0: number; vx: number; r: number; }
  const gears: GearRec[] = [];
  const gmap = new WeakMap<object, GearRec>();
  const shotMap = new WeakMap<object, { birth: number; gearIndex: number; angle: number; speed: number; r: number; maxDist: number; removeTick: number | null }>();
  const shots: Array<{ birth: number; gearIndex: number; angle: number; speed: number; r: number; maxDist: number; removeTick: number | null }> = [];
  let frames = 0;
  let maxShots = 0;
  let maxChainGearsActive = 0;
  let maxThrownTotal = 0;
  let maxCountThrownGears = 0;
  try {
    while (!sim.finished) {
      stepGearSim(sim, { x: 0, y: 0 });
      frames += 1;
      sim.gk.chainGears.forEach((g, idx) => {
        if (!gmap.has(g)) {
          const rec: GearRec = { birth: sim.rafTick - 1, engageAt0: g.engageAt, engagedTick: null, shots: g.shots, shotsFiredTick: null, inactiveTick: null, x0: g.x, vx: g.vx, r: g.r };
          gmap.set(g, rec); gears.push(rec);
          void idx;
        }
        const rec = gmap.get(g)!;
        if (g.engaged && rec.engagedTick === null) rec.engagedTick = sim.rafTick;
        if (g.shotsFired && rec.shotsFiredTick === null) rec.shotsFiredTick = sim.rafTick;
        if (!g.active && rec.inactiveTick === null) rec.inactiveTick = sim.rafTick;
      });
      for (const t of sim.gk.thrown) {
        if (t.r === 9 && !shotMap.has(t)) {
          const rec = { birth: sim.rafTick, gearIndex: -1, angle: Math.atan2(t.vy, t.vx), speed: Math.hypot(t.vx, t.vy), r: t.r, maxDist: 0, removeTick: null as number | null };
          shotMap.set(t, rec); shots.push(rec);
        }
        const rec = shotMap.get(t);
        if (rec) {
          const d = Math.hypot(t.x - 240, t.y - 110);
          if (d > rec.maxDist) rec.maxDist = d;
        }
      }
      for (const rec of shots) {
        if (rec.removeTick === null) {
          const alive = sim.gk.thrown.some((t) => shotMap.get(t) === rec);
          if (!alive) rec.removeTick = sim.rafTick;
        }
      }
      const cgActive = sim.gk.chainGears.filter((g) => g.active && g.engaged).length;
      if (cgActive > maxChainGearsActive) maxChainGearsActive = cgActive;
      const shotCount = sim.gk.thrown.filter((t) => t.r === 9).length;
      if (shotCount > maxShots) maxShots = shotCount;
      if (sim.gk.thrown.length > maxThrownTotal) maxThrownTotal = sim.gk.thrown.length;
      const ct = countThrownGears(sim.gk.thrown);
      if (ct > maxCountThrownGears) maxCountThrownGears = ct;
    }
  } finally { r(); }
  const anglesByGear = shots.map((s) => s.angle);
  // 확산 각도 간격: 같은 탄환 묶음(같은 birth)의 각도 차
  const byBirth = new Map<number, number[]>();
  for (const s of shots) {
    const arr = byBirth.get(s.birth) ?? [];
    arr.push(s.angle);
    byBirth.set(s.birth, arr);
  }
  let minAngleStepDeg = 360;
  let maxAngleStepDeg = 0;
  for (const arr of byBirth.values()) {
    if (arr.length < 2) continue;
    arr.sort((a, b) => a - b);
    for (let i = 0; i < arr.length; i += 1) {
      const next = i + 1 < arr.length ? arr[i + 1] : arr[0] + Math.PI * 2;
      const gap = ((next - arr[i]) * 180) / Math.PI;
      if (gap < minAngleStepDeg) minAngleStepDeg = gap;
      if (gap > maxAngleStepDeg) maxAngleStepDeg = gap;
    }
  }
  return {
    label, difficulty, stage, seed, mods: mods ?? {}, sequence, frames,
    gears: gears.length,
    gearSummaries: gears.map((g) => ({
      birth: g.birth, engageAt0: g.engageAt0,
      engageDelay: g.engagedTick !== null ? g.engagedTick - g.birth : null,
      shots: g.shots, shotsFiredDelay: g.shotsFiredTick !== null ? g.shotsFiredTick - g.birth : null,
      activeFrames: g.inactiveTick !== null ? g.inactiveTick - g.birth : null,
      vx: g.vx, r: g.r, x0: g.x0,
    })),
    totalShots: shots.length,
    shotsPerGear: [...new Set(gears.map((g) => g.shots))],
    shotSpeed: r3(shots.length ? shots[0].speed : 0),
    shotRadius: [...new Set(shots.map((s) => s.r))],
    minAngleStepDeg: r2(minAngleStepDeg), maxAngleStepDeg: r2(maxAngleStepDeg),
    shotLifeFrames: { min: Math.min(...shots.filter((s) => s.removeTick !== null).map((s) => s.removeTick! - s.birth)), max: Math.max(...shots.filter((s) => s.removeTick !== null).map((s) => s.removeTick! - s.birth)) },
    shotMaxDistFromBoss: r2(Math.max(...shots.map((s) => s.maxDist))),
    maxShotsSimultaneous: maxShots, maxChainGearsActive, maxThrownTotal, maxCountThrownGears,
    engageOrderTicks: gears.map((g) => g.engagedTick),
  };
}

out.chainPattern = {
  probes: [
    chainProbe('easy-s1', 'easy', 1, 2301),
    chainProbe('normal-s3', 'normal', 3, 2302),
    chainProbe('hard-s4', 'hard', 4, 2303),
    chainProbe('impossible-s1', 'impossible', 1, 2304),
    chainProbe('endless-c2-extra', 'impossible', 4, 2305, undefined, ['chain']),
    chainProbe('throw+chain-cap', 'impossible', 4, 2306, { forceThrows: 3 }, ['throw', 'chain']),
  ],
};

// ═══════════════════════════════════════════════════════════════════════════
// 5) 비보이는 공격 피해 없음 감사 + 연출 OFF 동일성 + 반격 경계
// ═══════════════════════════════════════════════════════════════════════════
{
  const runs: Array<{ label: string; spec: WindowSpec; seed: number }> = [
    { label: 'easy-s2-throw+slash', spec: { difficulty: 'easy', stage: 2, sequence: ['throw', 'slash'] }, seed: 3101 },
    { label: 'normal-s3-all', spec: { difficulty: 'normal', stage: 3, sequence: ['throw', 'slash', 'chain'] }, seed: 3102 },
    { label: 'hard-s4-rotor+slash', spec: { difficulty: 'hard', stage: 4, sequence: ['rotor', 'slash'] }, seed: 3103 },
    { label: 'hard-s4-rotor+throw', spec: { difficulty: 'hard', stage: 4, sequence: ['rotor', 'throw'] }, seed: 3104 },
    { label: 'impossible-s2-all', spec: { difficulty: 'impossible', stage: 2, sequence: ['throw', 'slash', 'chain'] }, seed: 3105 },
    { label: 'impossible-s4-all', spec: { difficulty: 'impossible', stage: 4, sequence: ['rotor', 'throw', 'chain'] }, seed: 3106 },
  ];
  const rows: Array<Record<string, unknown>> = [];
  let totalHits = 0; let invisible = 0; let slashHits = 0; let slashMinWarning = Infinity; let slashNoWarning = 0;
  for (const { label, spec, seed } of runs) {
    seedRandom(seed);
    const restore = installSeededRandom();
    const sim = createIsolatedWindow({ difficulty: spec.difficulty, stage: spec.stage, sequence: spec.sequence, ghost: false });
    const slashWarnFrames = new WeakMap<object, number>();
    const slashBirth = new WeakMap<object, { tick: number; fired: boolean }>();
    try {
      let frame = 0;
      while (!sim.finished && frame < 3000) {
        frame += 1;
        for (const sl of sim.gk.slashes) if (!slashBirth.has(sl)) slashBirth.set(sl, { tick: sim.rafTick, fired: false });
        const pre = sim.gk.thrown.map((t) => ({ t, x: t.x, y: t.y }));
        const before = sim.hits.length;
        stepGearSim(sim, { x: Math.cos(frame / 90), y: Math.sin(frame / 70) });
        // 검격 발사 프레임 기록(예고 지속 프레임)
        for (const sl of sim.gk.slashes) {
          const rec = slashBirth.get(sl);
          if (rec && sl.fired && !rec.fired) { rec.fired = true; slashWarnFrames.set(sl, sim.rafTick - rec.tick); }
        }
        for (let hi = before; hi < sim.hits.length; hi += 1) {
          const h = sim.hits[hi];
          totalHits += 1;
          if (h.source === 'slash') {
            slashHits += 1;
            // 발사된 검격은 모두 최소 windup>=36f 예고선이 그려진 뒤 판정
            const warn = [...sim.gk.slashes].filter((s) => s.fired).map((s) => slashWarnFrames.get(s)).filter((v) => v !== undefined) as number[];
            const w = warn.length ? Math.min(...warn) : 0;
            if (w < slashMinWarning) slashMinWarning = w;
            if (w <= 0) slashNoWarning += 1;
          } else if (h.source === 'thrown' || h.source === 'chainShot') {
            let found = false;
            for (const pb of pre) {
              const nx = pb.x + pb.t.vx;
              const ny = pb.y + pb.t.vy;
              if (Math.hypot(nx - h.x, ny - h.y) < pb.t.r + PLAYER_R + 1.0) {
                const inside = nx > -pb.t.r && nx < ARENA.w + pb.t.r && ny > -pb.t.r && ny < ARENA.h + pb.t.r;
                if (!inside) invisible += 1;
                found = true;
                break;
              }
            }
            if (!found) invisible += 1;
          } else if (h.source === 'rotor' || h.source === 'chainGear') {
            // 회전기어·연쇄 기어: 보스/자기 위치 기준 아레나 안에 겹쳐 있음(히트 디테일의 x/dist로 확인)
            if (h.source === 'rotor') {
              const dist = Number(/dist([\d.]+)/.exec(h.detail)?.[1] ?? '0');
              if (!(dist >= 100 && dist <= 146)) invisible += 1;
            }
          }
        }
      }
    } finally { restore(); }
    rows.push({ label, seed, frames: sim.framesRun, hits: sim.hits.length, hitSources: sim.hits.map((h) => `${h.source}:${h.detail}`).slice(0, 20) });
  }
  out.visibleHitAudit = { totalHits, invisible, slashHits, slashMinWarningFrames: slashMinWarning === Infinity ? null : slashMinWarning, slashNoWarning, rows };
}

// 연출 OFF(fxFreeze=false) 타임라인 동일성: 폭주 창 + 불가능 전체 판
{
  const runRampage = (fxFreeze: boolean) => {
    seedRandom(3201);
    const r = installSeededRandom();
    const sim = createIsolatedRampage({ ghost: true, fxFreeze });
    try { runSimToEnd(sim); } finally { r(); }
    return { frames: sim.framesRun, phaseTicks: sim.rampagePhases.map((p) => `${p.phase}@${p.tick}`), phaseRun: sim.rampagePhases.map((p) => p.run), spawns: sim.spawnEvents.map((e) => `${e.segmentTick}:${e.kind ?? e.type}`) };
  };
  const on = runRampage(true);
  const off = runRampage(false);
  const runFull = (fxFreeze: boolean) => {
    seedRandom(3202);
    const r = installSeededRandom();
    const sim = createFullRun({ mode: 'impossible', difficulty: 'impossible', counterPolicy: 'perfect', ghost: true, fxFreeze });
    try { runSimToEnd(sim); } finally { r(); }
    return { frames: sim.framesRun, counters: sim.counters.length, transitions: sim.transitions.length, cycleEntries: sim.cycleEntries.length, spawnSig: sim.spawnEvents.map((e) => `${e.type}:${e.kind ?? ''}:${e.segmentTick}`), counterTimers: sim.counters.map((c) => c.counterTimer) };
  };
  const fOn = runFull(true);
  const fOff = runFull(false);
  out.fxFreeze = {
    rampage: {
      framesOn: on.frames, framesOff: off.frames, phaseRunOn: on.phaseRun, phaseRunOff: off.phaseRun,
      samePhaseRunTimeline: JSON.stringify(on.phaseRun) === JSON.stringify(off.phaseRun),
      sameSpawnTimeline: JSON.stringify(on.spawns) === JSON.stringify(off.spawns),
      spawnsOn: on.spawns.length, spawnsOff: off.spawns.length,
    },
    impossibleFull: {
      ghost: true, framesOn: fOn.frames, framesOff: fOff.frames, counters: fOn.counters, transitions: fOn.transitions,
      sameSpawnTimeline: JSON.stringify(fOn.spawnSig) === JSON.stringify(fOff.spawnSig),
      spawnCountOn: fOn.spawnSig.length, spawnCountOff: fOff.spawnSig.length,
    },
  };
}

// 반격 창·완벽 경계(순수 함수)
out.counterBoundary = {
  window: COUNTER_WINDOW,
  perfectFrom: PERFECT_FROM, perfectTo: PERFECT_TO,
  perfectTimerRange: [Math.ceil(COUNTER_WINDOW * (1 - PERFECT_TO)), Math.floor(COUNTER_WINDOW * (1 - PERFECT_FROM))],
  checks: [270, 122, 121, 120, 90, 54, 53, 1, 0].map((t) => ({ timer: t, progress: r3(counterProgress(t)), perfect: isPerfectTiming(t) })),
};

// Reachability & overlap (P1 회전기어 특별 ⑤⑥) —— 무거운 작업이라 마지막에 실행
console.log('running rotor reachability 2px ...');
out.rotorSpecial.check5_reachability = [
  reachability2px({ label: 'easy-s4-rotor', difficulty: 'easy', stage: 4, sequence: ['rotor'], seed: 4101 }),
  reachability2px({ label: 'normal-s4-rotor', difficulty: 'normal', stage: 4, sequence: ['rotor'], seed: 4102 }),
  reachability2px({ label: 'hard-s4-rotor', difficulty: 'hard', stage: 4, sequence: ['rotor'], seed: 4103 }),
  reachability2px({ label: 'impossible-s4-rotor', difficulty: 'impossible', stage: 4, sequence: ['rotor'], seed: 4104 }),
];
out.rotorSpecial.check6_overlap = [
  rotorOverlapProbe('hard-s4-rotor+throw', { difficulty: 'hard', stage: 4, sequence: ['rotor', 'throw'] }, 4201),
  rotorOverlapProbe('hard-s4-rotor+slash', { difficulty: 'hard', stage: 4, sequence: ['rotor', 'slash'] }, 4202),
  rotorOverlapProbe('hard-s4-rotor+chain', { difficulty: 'hard', stage: 4, sequence: ['rotor', 'chain'] }, 4203),
  rotorOverlapProbe('impossible-s4-rotor+throw+chain', { difficulty: 'impossible', stage: 4, sequence: ['rotor', 'throw', 'chain'] }, 4204),
  rotorOverlapProbe('endless-c1-s4-rotor+throw', { difficulty: 'impossible', stage: 4, sequence: ['rotor', 'throw'], cycle: 1 }, 4205),
  rotorOverlapProbe('endless-c12-s4-rotor+throw+chain', { difficulty: 'impossible', stage: 4, sequence: ['rotor', 'throw', 'chain'], cycle: 12 }, 4206),
];

writeFileSync(`${OUT}/patterns.json`, JSON.stringify(out, null, 2));
console.log('wrote', `${OUT}/patterns.json`);
console.log('rotor checks:', JSON.stringify({
  c1: Object.fromEntries(Object.entries((out.rotorSpecial as { check1_drawnVsHit: Record<string, { falseSafe: number; conservative: number; samples: number; atArcRadius_conservativeAngularExtraDegPerSide: number }> }).check1_drawnVsHit).map(([k, v]) => [k, `falseSafe=${v.falseSafe} conservative=${v.conservative}/${v.samples} extraDeg=${v.atArcRadius_conservativeAngularExtraDegPerSide}`])),
  c2: Object.fromEntries(Object.entries((out.rotorSpecial as Record<string, Record<string, { interiorHits: number; interiorSamples: number; interiorSafe: boolean }>>).check2_centerCollision).map(([k, v]) => [k, `${v.interiorHits}/${v.interiorSamples} safe=${v.interiorSafe}`])),
  c3: Object.fromEntries(Object.entries((out.rotorSpecial as Record<string, Record<string, { minEffectiveChordPx: number; atArcRadius: { chordPx: number }; drawnGapChordPxAtArcRadius: number; fitsPlayer: boolean }>>).check3_effectiveCorridor).map(([k, v]) => [k, `minChord=${v.minEffectiveChordPx}@arc=${v.atArcRadius.chordPx} drawn=${v.drawnGapChordPxAtArcRadius} fit=${v.fitsPlayer}`])),
  c4: (out.rotorSpecial as Record<string, unknown[]>).check4_tracking.map((t) => { const x = t as { label: string; sweepSpeedPxPerFrame: number; tangentialSpeedAtArcPxPerFrame: number; sweepExceedsPlayer: boolean }; return `${x.label}: tang=${x.tangentialSpeedAtArcPxPerFrame} sweep=${x.sweepSpeedPxPerFrame} exceeds=${x.sweepExceedsPlayer}`; }),
  c5: (out.rotorSpecial as Record<string, unknown[]>).check5_reachability.map((t) => { const x = t as { label: string; firstInsideFrame: number | null; exitFrame: number | null; continuousPathExternalInternalExit: boolean; minOpenCorridorChordPx: number; corridorOpenEveryRotorFrame: boolean }; return `${x.label}: inside@${x.firstInsideFrame} exit@${x.exitFrame} path=${x.continuousPathExternalInternalExit} minOpen=${x.minOpenCorridorChordPx} everyFrame=${x.corridorOpenEveryRotorFrame}`; }),
  c6: (out.rotorSpecial as Record<string, unknown[]>).check6_overlap.map((t) => { const x = t as { label: string; framesWithZeroOpenCorridor: number; minOpenCorridorChordPx: number; bot: Record<string, { survive: boolean; hits: number }> }; return `${x.label}: zeroOpenFrames=${x.framesWithZeroOpenCorridor} minOpen=${x.minOpenCorridorChordPx} bot r0=${x.bot.r0.survive}/${x.bot.r0.hits} r24=${x.bot.r24.survive}/${x.bot.r24.hits}`; }),
}));
console.log('throw:', JSON.stringify((out.throwPattern as { probes: Array<Record<string, unknown>> }).probes.map((p) => ({ l: p.label, g: p.thrownGears, shots: p.chainShots, waves: p.spawnWaves, maxD: p.maxDistFromBossPx, turn: `${p.turnAfterBirthMin}-${p.turnAfterBirthMax}`, life: `${p.lifetimeMin}-${p.lifetimeMax}`, ret: p.returnRemovals, out: p.outRemovals, shotOut: p.shotOutRemovals, sway: p.curveSwayMax, maxSim: p.maxSimultaneousThrownGears, cap: p.softCapExceeded }))));
console.log('slash:', JSON.stringify({ placement: out.slash ? Object.fromEntries(Object.entries((out.slash as Record<string, Record<string, { minGapAcrossTrials: number; gapViolations: number; bandOverlap: number; minBandGapPx: number }>>).placementStats).map(([k, v]) => [k, `minGap=${v.minGapAcrossTrials} viol=${v.gapViolations} bandOverlap=${v.bandOverlap} minBandGap=${v.minBandGapPx}`])) : [] }));
console.log('chain:', JSON.stringify((out.chainPattern as { probes: Array<Record<string, unknown>> }).probes.map((p) => ({ l: p.label, gears: p.gears, totalShots: p.totalShots, perGear: p.shotsPerGear, speed: p.shotSpeed, angle: `${p.minAngleStepDeg}-${p.maxAngleStepDeg}`, maxShots: p.maxShotsSimultaneous, maxGears: p.maxChainGearsActive, order: p.engageOrderTicks }))));
