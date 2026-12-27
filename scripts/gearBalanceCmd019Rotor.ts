/**
 * CMD-20261225-019 — P3 회전기어 특별 검증 6항 재확인 (기준선 vs 후보 A/B/C 새 회전기어 시나리오).
 *
 * ① 표시 통로-판정 정합(falseSafe 0) ② 중앙 피해 0 ③ 실효 통로 폭 ④ 추종 가능성
 * ⑤ 외부→내부→이탈 2px 시간연속 경로(다중 회전기어 대응판) ⑥ 다른 공격 중첩 시 통로 확보(다중 회전기어 대응판)
 *
 * ①~④는 회전기어 기하·판정(gearKnight.ts, 무변경)만의 함수라 CMD-018과 같은 6개 설정을 재계산해 일치를 확인한다.
 * ⑤⑥은 CMD-019 새 시나리오(쉬움·보통 3단계 회전기어 단독, 불가능 3단계 기준선/B/C)에 대해 수행한다.
 *
 * 실행: npx esbuild scripts/gearBalanceCmd019Rotor.ts --bundle --platform=node --format=esm --outfile=.tmp-test/gearBalanceCmd019Rotor.mjs && node .tmp-test/gearBalanceCmd019Rotor.mjs
 * 출력: docs/data/gearknight-balance-cmd019/p3/rotor-special.json
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { ARENA, type Difficulty } from '../src/game/types';
import {
  createGearKnightState,
  startGearAttack,
  gearRotorAt,
  rotorAngles,
  type GearAttackKind,
  type GearMods,
  type Rotor,
} from '../src/game/gearKnight';
import {
  createIsolatedWindow,
  stepGearSim,
  seedRandom,
  installSeededRandom,
  analyzeHit,
  setBalanceExperiment,
  type BalanceExperiment,
} from './gearE2eHarness';
import { runStatic, runBotOnWindow, buildGrid } from './gearE2eMetrics';
import { BOT_BASE, rotorMargin, slashMargin, PLAYER_R } from './gearE2eBot';

const OUT = 'docs/data/gearknight-balance-cmd019/p3';
mkdirSync(OUT, { recursive: true });
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const r2 = (v: number) => Math.round(v * 100) / 100;

// ── ①~④: CMD-018과 동일 함수(회전기어 설정 6종) ─────────────────────────────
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

function pointToDrawnToothSector(rotor: Rotor, dist: number, angleToPlayer: number): number {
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
  const st = createGearKnightState();
  st.rotors.push({ ...rotor, cx: 240, cy: 240, angle: 0, vx: 0 });
  let falseSafe = 0; let conservative = 0; let exact = 0; let samples = 0;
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
      if (Math.abs(dToDrawn - PLAYER_R) <= 0.05) continue;
      if (visualOverlap && !hit) falseSafe += 1;
      else if (visualClear && hit) conservative += 1;
      else exact += 1;
    }
  }
  const sumDeg = (toothHalf * 2 * 180) / Math.PI + (gapHalf * 180) / Math.PI;
  const gapCenterDeg = ((toothSweep / 2) * 180) / Math.PI;
  let hitStartDeg: number | null = null;
  for (let off = 0; off <= 60; off += 0.05) {
    const deg = gapCenterDeg - off;
    const th = (deg * Math.PI) / 180;
    const hit = analyzeHit(st, 240 + Math.cos(th) * arcRadius, 240 + Math.sin(th) * arcRadius, PLAYER_R).dmg > 0;
    if (hit) { hitStartDeg = deg; break; }
  }
  const safeHalfDeg = hitStartDeg !== null ? gapCenterDeg - hitStartDeg : null;
  return {
    teeth: rotor.teeth, gapDeg: rotor.gapDeg, armWidth: rotor.armWidth, outerR: rotor.outerR,
    samples, falseSafe, conservative, exact,
    toothHalf2PlusGapDeg: r2(sumDeg), toothSweepDeg: r2((toothSweep * 180) / Math.PI),
    atArcRadius_safeHalfDegFromGapCenter: safeHalfDeg !== null ? r2(safeHalfDeg) : null,
    atArcRadius_conservativeAngularExtraDegPerSide: safeHalfDeg !== null ? r2(Math.max(0, (gapHalf * 180) / Math.PI / 2 - safeHalfDeg)) : 0,
  };
}

function rotorCenterCheck(rotor: Rotor): Record<string, unknown> {
  const arcRadius = rotor.outerR - rotor.armWidth / 2;
  const collisionRadius = PLAYER_R + rotor.armWidth / 2;
  const innerLimit = arcRadius - collisionRadius;
  const st = createGearKnightState();
  st.rotors.push({ ...rotor, cx: 240, cy: 240, angle: 0, vx: 0 });
  let hits = 0; let samples = 0;
  for (let dist = 0; dist <= innerLimit - 0.05; dist += 0.5) {
    for (let deg = 0; deg < 360; deg += 2) {
      const th = (deg * Math.PI) / 180;
      const d = analyzeHit(st, 240 + Math.cos(th) * dist, 240 + Math.sin(th) * dist, PLAYER_R).dmg;
      samples += 1; if (d > 0) hits += 1;
    }
  }
  const atInner = analyzeHit(st, 240 + innerLimit - 0.01, 240, PLAYER_R).dmg;
  const atInnerOut = analyzeHit(st, 240 + innerLimit + 0.01, 240, PLAYER_R).dmg;
  return {
    outerR: rotor.outerR, armWidth: rotor.armWidth, innerLimitPx: r2(innerLimit), centerSafeRadiusInHitTest: 28 + PLAYER_R,
    interiorSamples: samples, interiorHits: hits, interiorSafe: hits === 0,
    boundaryInnerNoHit: atInner === 0, boundaryInnerPlusHit: atInnerOut > 0,
    gearRotorAtInner: gearRotorAt(st, 240 + innerLimit - 0.5, 240, PLAYER_R) !== null,
    gearRotorAtOuter: gearRotorAt(st, 240 + innerLimit + 0.5, 240, PLAYER_R) !== null,
  };
}

function rotorCorridor(rotor: Rotor): Record<string, unknown> {
  const arcRadius = rotor.outerR - rotor.armWidth / 2;
  const collisionRadius = PLAYER_R + rotor.armWidth / 2;
  const inner = arcRadius - collisionRadius;
  const outer = arcRadius + collisionRadius;
  const { gapHalf } = rotorAngles(rotor);
  const lo = inner + 0.25; const hi = outer - 0.25;
  let minMaxSafeChord = Infinity; let minAtR = 0;
  let atArcRadius: { maxSafeDeg: number; chordPx: number } | null = null;
  const STEP = 0.05;
  for (let rad = lo; rad <= hi + 1e-9; rad += 1) {
    let best = 0; let cur = 0;
    for (let deg = 0; deg < 360; deg += STEP) {
      const th = (deg * Math.PI) / 180;
      const px = 240 + Math.cos(th) * rad;
      const py = 240 + Math.sin(th) * rad;
      const safe = rotorMargin({ ...rotor, cx: 240, cy: 240, angle: 0 }, px, py) >= 0;
      if (safe) { cur += STEP; if (cur > best) best = cur; } else cur = 0;
    }
    const chord = 2 * rad * Math.sin((best * Math.PI) / 360);
    if (chord < minMaxSafeChord) { minMaxSafeChord = chord; minAtR = rad; }
    if (Math.abs(rad - arcRadius) < 0.5) atArcRadius = { maxSafeDeg: r3(best), chordPx: r2(chord) };
  }
  return {
    outerR: rotor.outerR, armWidth: rotor.armWidth, teeth: rotor.teeth, gapDeg: rotor.gapDeg,
    drawnGapChordPxAtArcRadius: r2(2 * arcRadius * Math.sin(gapHalf / 2)),
    atArcRadius,
    minEffectiveChordPx: r2(minMaxSafeChord), minEffectiveChordAtRadius: r2(minAtR),
    playerDiameterPx: 14, fitsPlayer: minMaxSafeChord > 14,
    effectiveOverDrawnPct: r2((minMaxSafeChord / (2 * arcRadius * Math.sin(gapHalf / 2))) * 100),
  };
}

function rotorTracking(cfg: (typeof RCFG)[number]): Record<string, unknown> {
  const rotor = cfg.rotor;
  const arcRadius = rotor.outerR - rotor.armWidth / 2;
  const spinRadPerFrame = Math.abs(rotor.spinSpeed);
  const tangentialSpeedAtArc = spinRadPerFrame * arcRadius;
  const sweepSpeed = Math.abs(rotor.vx);
  return {
    label: cfg.label,
    spinSpeedRadPerFrame: rotor.spinSpeed,
    spinDegPerSec: r2(((spinRadPerFrame * 180) / Math.PI) * 60),
    tangentialSpeedAtArcPxPerFrame: r3(tangentialSpeedAtArc),
    tangentialVsPlayerPct: r2((tangentialSpeedAtArc / 2.6) * 100),
    sweepSpeedPxPerFrame: r3(sweepSpeed),
    sweepVsPlayerPct: r2((sweepSpeed / 2.6) * 100),
    sweepExceedsPlayer: sweepSpeed > 2.6,
  };
}

// ── ⑤ 2px 시간연속 도달가능성(다중 회전기어 대응판) ─────────────────────────
function reachability2pxAll(opts: {
  label: string; difficulty: Difficulty; stage: 1 | 2 | 3 | 4; sequence: GearAttackKind[];
  exp: BalanceExperiment | null; seed: number; maxFrames?: number;
}): Record<string, unknown> {
  setBalanceExperiment(opts.exp);
  const STEP = 2;
  const N = Math.floor((ARENA.w - 2 * 14) / STEP) + 1;
  const total = N * N;
  seedRandom(opts.seed);
  const restore = installSeededRandom();
  const sim = createIsolatedWindow({ difficulty: opts.difficulty, stage: opts.stage, sequence: opts.sequence, ghost: true });
  const startIx = Math.round((ARENA.w / 2 - 14) / STEP);
  const startIy = Math.round((ARENA.h - 70 - 14) / STEP);
  let reach = new Uint8Array(total);
  let hasInside = new Uint8Array(total);
  reach[startIy * N + startIx] = 1;
  const safe = new Uint8Array(total);
  const insideMask = new Uint8Array(total);
  const outsideMask = new Uint8Array(total);
  const safeOutsideAll = new Uint8Array(total);
  let firstInsideFrame: number | null = null;
  let exitFrame: number | null = null;
  let framesWithInsideReachable = 0;
  let framesWithCorridorOpen = 0;
  let rotorFrames = 0;
  let minOpenCorridorChordPerRotor = Infinity;
  let minOpenCorridorChordAny = Infinity;
  let maxRotorsSeen = 0;
  let frames = 0;
  let continuousPath = false;
  try {
    while (!sim.finished && frames < (opts.maxFrames ?? 5000)) {
      stepGearSim(sim, { x: 0, y: 0 });
      frames += 1;
      const gk = sim.gk;
      const rotors = gk.rotors.filter((r) => r.danger);
      if (rotors.length > 0) { rotorFrames += 1; if (rotors.length > maxRotorsSeen) maxRotorsSeen = rotors.length; }
      const thrown = gk.thrown.filter((t) => t.hitCooldown <= 0);
      const chainActive = gk.chainGears.filter((c) => c.active && c.engaged);
      const activeSlashes = gk.slashes.filter((s) => s.fired && s.residue > 0);
      for (let i = 0; i < total; i += 1) {
        const ix = i % N; const iy = (i - ix) / N;
        const px = 14 + ix * STEP; const py = 14 + iy * STEP;
        let ok = true;
        for (const r of rotors) if (rotorMargin(r, px, py) < 0) { ok = false; break; }
        if (ok) for (const t of thrown) { const dx = t.x - px; const dy = t.y - py; const rr = t.r + PLAYER_R; if (dx * dx + dy * dy < rr * rr) { ok = false; break; } }
        if (ok) for (const c of chainActive) { const dx = c.x - px; const dy = c.y - py; const rr = c.r + PLAYER_R; if (dx * dx + dy * dy < rr * rr) { ok = false; break; } }
        if (ok) for (const sl of activeSlashes) if (slashMargin(sl, px, py) < 0) { ok = false; break; }
        safe[i] = ok ? 1 : 0;
        let inside = 0; let outsideAll = 1;
        for (const r of rotors) {
          const d = Math.hypot(px - r.cx, py - r.cy);
          const innerLimit = r.outerR - r.armWidth - PLAYER_R;
          const arcR = r.outerR - r.armWidth / 2;
          const collR = PLAYER_R + r.armWidth / 2;
          if (d < innerLimit) inside = 1;
          if (d <= arcR + collR) outsideAll = 0;
        }
        insideMask[i] = inside;
        safeOutsideAll[i] = rotors.length ? outsideAll : 1;
      }
      // 통로 개방 폭: 각 회전기어의 arcRadius 원 위에서 다른 공격 포함 안전 호(0.5°)
      if (rotors.length > 0) {
        let anyOpen = false;
        let minEach = Infinity;
        for (const rotor of rotors) {
          const arcRadius = rotor.outerR - rotor.armWidth / 2;
          let bestDeg = 0; let cur = 0;
          const degStep = 0.5;
          for (let deg = 0; deg <= 360; deg += degStep) {
            const th = (deg * Math.PI) / 180;
            const px = rotor.cx + Math.cos(th) * arcRadius;
            const py = rotor.cy + Math.sin(th) * arcRadius;
            let ok = true;
            for (const r of rotors) if (rotorMargin(r, px, py) < 0) { ok = false; break; }
            if (ok) for (const t of thrown) { const dx = t.x - px; const dy = t.y - py; const rr = t.r + PLAYER_R; if (dx * dx + dy * dy < rr * rr) { ok = false; break; } }
            if (ok) for (const c of chainActive) { const dx = c.x - px; const dy = c.y - py; const rr = c.r + PLAYER_R; if (dx * dx + dy * dy < rr * rr) { ok = false; break; } }
            if (ok) for (const sl of activeSlashes) if (slashMargin(sl, px, py) < 0) { ok = false; break; }
            if (ok) { cur += degStep; if (cur > bestDeg) bestDeg = cur; } else cur = 0;
          }
          const chord = 2 * arcRadius * Math.sin(((bestDeg * Math.PI) / 180) / 2);
          if (chord > 0) anyOpen = true;
          if (chord < minEach) minEach = chord;
          if (chord < minOpenCorridorChordAny) minOpenCorridorChordAny = chord;
        }
        if (anyOpen) framesWithCorridorOpen += 1;
        if (minEach < minOpenCorridorChordPerRotor) minOpenCorridorChordPerRotor = minEach;
        void minEach;
        void minOpenCorridorChordPerRotor;
      }
      // 도달 전파(4-이웃, 2px/f ≤ 2.6)
      const next = new Uint8Array(total);
      const nextInside = new Uint8Array(total);
      let anyInsideNow = false;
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
          if (insideMask[i] && rotors.length > 0) flag = 1;
          nextInside[i] = flag;
          if (insideMask[i] && rotors.length > 0) {
            anyInsideNow = true;
            if (firstInsideFrame === null) firstInsideFrame = frames;
          }
          if (flag && safeOutsideAll[i] && firstInsideFrame !== null && frames > firstInsideFrame && exitFrame === null) exitFrame = frames;
        }
      }
      reach = next;
      hasInside = nextInside;
      if (anyInsideNow) framesWithInsideReachable += 1;
      if (firstInsideFrame !== null && framesWithInsideReachable > 0) continuousPath = true;
    }
  } finally { restore(); setBalanceExperiment(null); }
  return {
    label: opts.label, difficulty: opts.difficulty, stage: opts.stage, sequence: opts.sequence, seed: opts.seed,
    experiment: opts.exp?.name ?? 'baseline', gridStep: 2, gridPoints: total, speedPxPerFrame: 2.6,
    frames, rotorFrames, maxRotorsSeen,
    firstInsideFrame, exitFrame,
    framesWithInsideReachable,
    continuousPathExternalInternalExit: firstInsideFrame !== null && framesWithInsideReachable > 0,
    exitReachable: exitFrame !== null,
    framesWithCorridorOpen, corridorOpenEveryRotorFrame: rotorFrames > 0 && framesWithCorridorOpen === rotorFrames,
    minOpenCorridorChordPxEachRotor: minOpenCorridorChordPerRotor === Infinity ? 0 : r2(minOpenCorridorChordPerRotor),
    minOpenCorridorChordPxAny: minOpenCorridorChordAny === Infinity ? 0 : r2(minOpenCorridorChordAny),
    note: '다중 회전기어 대응: 안전 마스크에 모든 회전기어 이빨을 포함하고, 내부 도달/이탈은 임의 회전기어 내부→모든 회전기어 밖으로 판정. 통로 개방은 각 회전기어 arcRadius 원 위에서 다른 회전기어·던진 기어·연속 기어·잔류 검격을 모두 제외한 연속 안전 호의 최소 chord. continuousPath 플래그는 내부 도달 후 이탈 또는 내부 체류가 이어진 경우.',
  };
}

// ── ⑥ 다른 공격과 중첩 시 통로 확보(다중 회전기어 대응판) ───────────────────
function overlapProbe(label: string, spec: { difficulty: Difficulty; stage: 1 | 2 | 3 | 4; sequence: GearAttackKind[]; exp: BalanceExperiment | null }, seed: number): Record<string, unknown> {
  setBalanceExperiment(spec.exp);
  seedRandom(seed);
  const restore = installSeededRandom();
  const sim = createIsolatedWindow({ difficulty: spec.difficulty, stage: spec.stage, sequence: spec.sequence, ghost: true });
  const grid = buildGrid(4);
  let rotorFrames = 0;
  let framesOpen = 0;
  let framesZeroOpenAny = 0;
  let framesZeroOpenEach = 0;
  let minOpenChordEach = Infinity;
  let minOpenChordAny = Infinity;
  let minOpenAtFrameEach = 0;
  let maxRotorsSeen = 0;
  let f = 0;
  try {
    while (!sim.finished) {
      stepGearSim(sim, { x: 0, y: 0 });
      f += 1;
      const rotors = sim.gk.rotors.filter((r) => r.danger);
      if (rotors.length === 0) continue;
      rotorFrames += 1;
      if (rotors.length > maxRotorsSeen) maxRotorsSeen = rotors.length;
      const thrown = sim.gk.thrown.filter((t) => t.hitCooldown <= 0);
      const chainActive = sim.gk.chainGears.filter((c) => c.active && c.engaged);
      const activeSlashes = sim.gk.slashes.filter((s) => s.fired && s.residue > 0);
      let anyOpen = false;
      let eachOpen = true;
      let frameMinEach = Infinity;
      let frameBestAny = 0;
      for (const rotor of rotors) {
        const arcRadius = rotor.outerR - rotor.armWidth / 2;
        let corridorPoints = 0; let openPoints = 0;
        const collR = PLAYER_R + rotor.armWidth / 2;
        const inner = arcRadius - collR; const outerR = arcRadius + collR;
        for (const p of grid) {
          const d = Math.hypot(p.x - rotor.cx, p.y - rotor.cy);
          if (d > outerR || d < inner) continue;
          let rotorHit = false;
          for (const r of rotors) if (rotorMargin(r, p.x, p.y) < 0) { rotorHit = true; break; }
          if (rotorHit) continue;
          corridorPoints += 1;
          let ok = true;
          for (const t of thrown) { const dx = t.x - p.x; const dy = t.y - p.y; const rr = t.r + PLAYER_R; if (dx * dx + dy * dy < rr * rr) { ok = false; break; } }
          if (ok) for (const c of chainActive) { const dx = c.x - p.x; const dy = c.y - p.y; const rr = c.r + PLAYER_R; if (dx * dx + dy * dy < rr * rr) { ok = false; break; } }
          if (ok) for (const sl of activeSlashes) if (slashMargin(sl, p.x, p.y) < 0) { ok = false; break; }
          if (ok) openPoints += 1;
        }
        void corridorPoints; void openPoints;
        let bestDeg = 0; let cur = 0;
        const degStep = 0.5;
        for (let deg = 0; deg <= 360; deg += degStep) {
          const th = (deg * Math.PI) / 180;
          const px = rotor.cx + Math.cos(th) * arcRadius;
          const py = rotor.cy + Math.sin(th) * arcRadius;
          let ok = true;
          for (const r of rotors) if (rotorMargin(r, px, py) < 0) { ok = false; break; }
          if (ok) for (const t of thrown) { const dx = t.x - px; const dy = t.y - py; const rr = t.r + PLAYER_R; if (dx * dx + dy * dy < rr * rr) { ok = false; break; } }
          if (ok) for (const c of chainActive) { const dx = c.x - px; const dy = c.y - py; const rr = c.r + PLAYER_R; if (dx * dx + dy * dy < rr * rr) { ok = false; break; } }
          if (ok) for (const sl of activeSlashes) if (slashMargin(sl, px, py) < 0) { ok = false; break; }
          if (ok) { cur += degStep; if (cur > bestDeg) bestDeg = cur; } else cur = 0;
        }
        const chord = 2 * arcRadius * Math.sin(((bestDeg * Math.PI) / 180) / 2);
        if (chord > 0) anyOpen = true; else eachOpen = false;
        if (chord < frameMinEach) frameMinEach = chord;
        if (chord > frameBestAny) frameBestAny = chord;
      }
      if (anyOpen) framesOpen += 1; else framesZeroOpenAny += 1;
      if (!eachOpen) framesZeroOpenEach += 1;
      if (frameMinEach < minOpenChordEach) { minOpenChordEach = frameMinEach; minOpenAtFrameEach = f; }
      if (frameBestAny < minOpenChordAny) minOpenChordAny = frameBestAny;
    }
  } finally { restore(); }
  setBalanceExperiment(spec.exp);
  const st = runStatic({ difficulty: spec.difficulty, stage: spec.stage, sequence: spec.sequence, seed });
  const bot0 = runBotOnWindow({ difficulty: spec.difficulty, stage: spec.stage, sequence: spec.sequence, seed: seed + 500, bot: BOT_BASE(0) });
  const bot12 = runBotOnWindow({ difficulty: spec.difficulty, stage: spec.stage, sequence: spec.sequence, seed: seed + 500, bot: BOT_BASE(12) });
  const bot24 = runBotOnWindow({ difficulty: spec.difficulty, stage: spec.stage, sequence: spec.sequence, seed: seed + 500, bot: BOT_BASE(24) });
  setBalanceExperiment(null);
  return {
    label, experiment: spec.exp?.name ?? 'baseline', spec: { difficulty: spec.difficulty, stage: spec.stage, sequence: spec.sequence }, seed,
    frames: f, rotorFrames, maxRotorsSeen,
    framesWithOpenCorridorAnyRotor: framesOpen,
    framesWithZeroOpenCorridorAnyRotor: framesZeroOpenAny,
    framesWithZeroOpenCorridorEachRotor: framesZeroOpenEach,
    minOpenCorridorChordPxEachRotor: minOpenChordEach === Infinity ? 0 : r2(minOpenChordEach), minOpenAtFrameEach,
    minOpenCorridorChordPxBestRotor: minOpenChordAny === Infinity ? 0 : r2(minOpenChordAny),
    static: { maxThreat: r3(st.maxThreatRatio), maxThreatCombined: r3(st.maxThreatRatioCombined), maxThreatSlashFrame: r3(st.maxThreatOnSlashFrame), minCorridorPx: r3(st.minCorridorPx), fixedSafe: st.fixedSafePoints, idleSurvive: st.idleSurvivePoints, maxAttackUnits: st.maxAttackUnits },
    bot: {
      r0: { survive: bot0.survived, hits: bot0.hits, hpLeft: bot0.hpLeft, detail: bot0.hitsDetail },
      r12: { survive: bot12.survived, hits: bot12.hits, hpLeft: bot12.hpLeft, detail: bot12.hitsDetail },
      r24: { survive: bot24.survived, hits: bot24.hits, hpLeft: bot24.hpLeft, detail: bot24.hitsDetail },
    },
  };
}

const out: Record<string, unknown> = { generatedAt: new Date().toISOString(), baseline: { commit: '1d5b050', src: 'af38d23' } };

// ①~④ 재계산 + CMD-018 저장값과 일치 확인
out.geometryChecks = {
  configs: RCFG.map((c) => ({ label: c.label, difficulty: c.difficulty, stage: c.stage, cycle: c.cycle ?? null, mods: c.mods ?? {}, rotor: { ...c.rotor } })),
  check1_drawnVsHit: Object.fromEntries(RCFG.map((c) => [c.label, rotorDrawnVsHit(c.rotor)])),
  check2_centerCollision: Object.fromEntries(RCFG.map((c) => [c.label, rotorCenterCheck(c.rotor)])),
  check3_effectiveCorridor: Object.fromEntries(RCFG.map((c) => [c.label, rotorCorridor(c.rotor)])),
  check4_tracking: RCFG.map((c) => rotorTracking(c)),
};
try {
  const prev = JSON.parse(readFileSync('docs/data/gearknight-e2e-cmd018/p1/patterns.json', 'utf8')).rotorSpecial;
  const c1 = (out.geometryChecks as { check1_drawnVsHit: Record<string, { falseSafe: number; conservative: number; samples: number }> }).check1_drawnVsHit;
  const c2 = (out.geometryChecks as { check2_centerCollision: Record<string, { interiorHits: number; interiorSamples: number }> }).check2_centerCollision;
  const c3 = (out.geometryChecks as { check3_effectiveCorridor: Record<string, { minEffectiveChordPx: number }> }).check3_effectiveCorridor;
  out.geometryMatchesCmd018 = Object.fromEntries(RCFG.map((c) => [c.label, {
    check1: c1[c.label].falseSafe === prev.check1_drawnVsHit[c.label].falseSafe && c1[c.label].conservative === prev.check1_drawnVsHit[c.label].conservative && c1[c.label].samples === prev.check1_drawnVsHit[c.label].samples,
    check2: c2[c.label].interiorHits === prev.check2_centerCollision[c.label].interiorHits && c2[c.label].interiorSamples === prev.check2_centerCollision[c.label].interiorSamples,
    check3_minChordWithin1px: Math.abs(c3[c.label].minEffectiveChordPx - prev.check3_effectiveCorridor[c.label].minEffectiveChordPx) <= 1.0,
    check3_ours: c3[c.label].minEffectiveChordPx, check3_cmd018: prev.check3_effectiveCorridor[c.label].minEffectiveChordPx,
  }]));
} catch (e) {
  out.geometryMatchesCmd018 = { error: String(e) };
}

const expA: BalanceExperiment = { name: 'candidateA', candidateA: true };
const expB: BalanceExperiment = { name: 'B0', impossibleStage3: 'B' };
const expC: BalanceExperiment = { name: 'C-phase@270', impossibleS3Phases: [{ tick: 270, sequence: ['throw', 'slash', 'chain'] }] };

console.log('running rotor reachability 2px (multi-rotor) ...');
out.check5_reachability = [
  reachability2pxAll({ label: 'easy-A-S3-rotor', difficulty: 'easy', stage: 3, sequence: ['rotor'], exp: expA, seed: 4101 }),
  reachability2pxAll({ label: 'normal-A-S3-rotor(2기어)', difficulty: 'normal', stage: 3, sequence: ['rotor'], exp: expA, seed: 4102 }),
  reachability2pxAll({ label: 'impossible-S3-baseline-rotor+throw', difficulty: 'impossible', stage: 3, sequence: ['rotor', 'throw'], exp: null, seed: 4103 }),
  reachability2pxAll({ label: 'impossible-S3-B0-rotor+throw+chain', difficulty: 'impossible', stage: 3, sequence: ['rotor', 'throw', 'chain'], exp: expB, seed: 4104 }),
  reachability2pxAll({ label: 'impossible-S3-C-phase270', difficulty: 'impossible', stage: 3, sequence: ['rotor', 'throw'], exp: expC, seed: 4105 }),
  reachability2pxAll({ label: 'impossible-S4-ref-rotor+throw+chain', difficulty: 'impossible', stage: 4, sequence: ['rotor', 'throw', 'chain'], exp: null, seed: 4106 }),
];
for (const r of out.check5_reachability as Array<Record<string, unknown>>) {
  console.log('reach', JSON.stringify({ l: r.label, rotorFrames: r.rotorFrames, inside: r.firstInsideFrame, exit: r.exitFrame, path: r.continuousPathExternalInternalExit, exitR: r.exitReachable, every: r.corridorOpenEveryRotorFrame, each: r.minOpenCorridorChordPxEachRotor, any: r.minOpenCorridorChordPxAny }));
}

console.log('running rotor overlap probes ...');
out.check6_overlap = [
  overlapProbe('easy-A-S3-rotor-only', { difficulty: 'easy', stage: 3, sequence: ['rotor'], exp: expA }, 4201),
  overlapProbe('normal-A-S3-rotor-only(2기어)', { difficulty: 'normal', stage: 3, sequence: ['rotor'], exp: expA }, 4202),
  overlapProbe('impossible-S3-baseline-rotor+throw', { difficulty: 'impossible', stage: 3, sequence: ['rotor', 'throw'], exp: null }, 4203),
  overlapProbe('impossible-S3-B0-rotor+throw+chain', { difficulty: 'impossible', stage: 3, sequence: ['rotor', 'throw', 'chain'], exp: expB }, 4204),
  overlapProbe('impossible-S3-C-phase270', { difficulty: 'impossible', stage: 3, sequence: ['rotor', 'throw'], exp: expC }, 4205),
  overlapProbe('impossible-S4-ref-rotor+throw+chain', { difficulty: 'impossible', stage: 4, sequence: ['rotor', 'throw', 'chain'], exp: null }, 4206),
];
for (const r of out.check6_overlap as Array<Record<string, unknown>>) {
  const b = r.bot as Record<string, { survive: boolean; hits: number }>;
  console.log('overlap', JSON.stringify({ l: r.label, rotorFrames: r.rotorFrames, zeroAny: r.framesWithZeroOpenCorridorAnyRotor, zeroEach: r.framesWithZeroOpenCorridorEachRotor, minEach: r.minOpenCorridorChordPxEachRotor, minBest: r.minOpenCorridorChordPxBestRotor, bot: `r0 ${b.r0.survive}/${b.r0.hits} r12 ${b.r12.survive}/${b.r12.hits} r24 ${b.r24.survive}/${b.r24.hits}` }));
}

writeFileSync(`${OUT}/rotor-special.json`, JSON.stringify(out, null, 2));
console.log('wrote', `${OUT}/rotor-special.json`);
