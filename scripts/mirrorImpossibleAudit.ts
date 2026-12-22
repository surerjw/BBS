/**
 * CMD-20261222-004 P1 — Mirror 불가능-1/2 고정 안전지역 보완 계측 (로컬).
 * 실행: npm run report:mirror-impossible-audit
 * 결과: docs/data/mirror-impossible-20261222/audit.json
 *
 * 1차 Beta 6.2.0 후보(651f7ed)의 impossible-1/2 블록과 보완 후보를 같은 함수로 비교한다.
 * - 공식 고정 안전지역(16px 격자·4f 표본·c<0=위험, balanceCompareReport와 동일 정의) + 영역 구성
 * - 2.6px 이동 격자(174×174, 축 이동 1칸=2.6px/프레임)에서
 *   · 스폰/5개 시작점 → 고정 안전지역 도달 시간(최단) 및 완주 가능 여부
 *   · 시작점별 최장 정지 가능 시간 / 격자 전체 최장 정지 가능 시간 분포(표본 수)
 *   · 최소 이동 프레임 경로: 이동 거리·이동 횟수(연속 이동 묶음)·방향 전환·최소 여유
 *   · 강제 이탈 시 경고/회피 마진(머무를 경우 첫 피격까지 프레임, 위협 유닛 예고 잔여)
 * - C1 정리 원인별 수명(원본 화면밖 수명 vs 배정 수명)과 정리 시 화면 내 삭제 탄 수
 * - 공정성: validateMirrorProgram 위반 0 · 40px 지속 통로(corridorMargin) · 동시공격/예고
 * Chrono 비교 기준값은 docs/data/balance-20261222/b2-after.json에서 읽는다(하네스 동일).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import {
  MIRROR_STAGE_PLANS,
  mirrorC1LifeFrames,
  mirrorConcurrentAttacks,
  mirrorConcurrentWarnings,
  mirrorHitTest,
  mirrorRingBullets,
  mirrorWarningCap,
  scheduleMirrorPlan,
  validateMirrorProgram,
  type MirrorBlock,
  type MirrorProgram,
  type MirrorStagePlan,
} from '../src/game/mirrorBoss';
import { corridorMargin, frameClearance, START_POINTS } from '../tests/mirrorDodgeHarness';

const OUT = process.env.AUDIT_OUT ?? 'docs/data/mirror-impossible-20261222/audit.json';
const PR = 7;
const CLAMP = 14;
const SPEED = 2.6;
const SPAWN = { x: 240, y: 396 };

const block = (id: MirrorBlock['id'], entities: MirrorBlock['entities'], rest: number, extra: Partial<MirrorBlock> = {}): MirrorBlock => ({ id, entities, rest, ...extra });

// 1차 후보(651f7ed)의 impossible-1/2 원본 블록 — 보완 전 비교용
const BEFORE_BLOCKS: Record<'impossible-1' | 'impossible-2', MirrorBlock[]> = {
  'impossible-1': [
    block('C1', ['body'], 0), block('M1', ['body'], -60), block('C1', ['body'], -32),
    block('M1', ['body'], -40), block('G1', ['body'], -52, { vertical: true }), block('C1', ['body'], -77),
  ],
  'impossible-2': [
    block('G1', ['body', 'clone1'], 0, { vertical: false, copyBars: true }), block('C1', ['body'], -1),
    block('G1', ['body'], -50, { vertical: true }), block('M1', ['body'], -47), block('G1', ['body'], -30, { vertical: false }),
  ],
};

function planFor(key: 'impossible-1' | 'impossible-2', useBefore: boolean): MirrorProgram {
  const base = MIRROR_STAGE_PLANS.find((p) => p.key === key)!;
  const plan: MirrorStagePlan = useBefore ? { ...base, blocks: BEFORE_BLOCKS[key] } : base;
  return scheduleMirrorPlan(plan, SPAWN);
}

// ── 공식 고정 안전지역(16px 격자, 4프레임 표본, balanceCompareReport와 동일 정의) ──
function officialFixedSafe(program: MirrorProgram) {
  const cells: Array<[number, number]> = [];
  for (let gy = 20; gy <= 460; gy += 16) for (let gx = 20; gx <= 460; gx += 16) cells.push([gx, gy]);
  const safe = new Uint8Array(cells.length).fill(1);
  for (let t = 0; t < program.window; t += 4) {
    if (mirrorConcurrentAttacks(program, t) === 0) continue;
    for (let i = 0; i < cells.length; i += 1) {
      if (!safe[i]) continue;
      if (frameClearance(program, t, cells[i][0], cells[i][1]) < 0) safe[i] = 0;
    }
  }
  let count = 0; for (let i = 0; i < cells.length; i += 1) if (safe[i]) count += 1;
  // 연결 성분(4-이웃) 영역
  const idx = new Map<string, number>(); cells.forEach(([x, y], i) => idx.set(`${x},${y}`, i));
  const seen = new Uint8Array(cells.length); const regions: Array<{ cells: number; bbox: [number, number, number, number] }> = [];
  for (let i = 0; i < cells.length; i += 1) {
    if (!safe[i] || seen[i]) continue;
    const stack = [i]; seen[i] = 1; let n = 0; let x0 = 999; let y0 = 999; let x1 = -1; let y1 = -1;
    while (stack.length) {
      const k = stack.pop()!; n += 1;
      const [x, y] = cells[k]; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      for (const [dx, dy] of [[16, 0], [-16, 0], [0, 16], [0, -16]]) {
        const j = idx.get(`${x + dx},${y + dy}`);
        if (j !== undefined && safe[j] && !seen[j]) { seen[j] = 1; stack.push(j); }
      }
    }
    regions.push({ cells: n, bbox: [x0, y0, x1, y1] });
  }
  regions.sort((a, b) => b.cells - a.cells);
  return { pct: +((count / cells.length) * 100).toFixed(1), safeCells: count, totalCells: cells.length, timeSamples: Math.ceil(program.window / 4), regions: regions.slice(0, 8) };
}

// ── 2.6px 이동 격자: 공간·시간 DP ────────────────────────────────────────────
const GX = 174; const GY = 174; const GN = GX * GY;       // x = 14 + 2.6*i (14..463.8)
const gx = (i: number) => CLAMP + SPEED * i;
const cellOf = (x: number, y: number): [number, number] => [Math.max(0, Math.min(GX - 1, Math.round((x - CLAMP) / SPEED))), Math.max(0, Math.min(GY - 1, Math.round((y - CLAMP) / SPEED)))];

function auditPaths(program: MirrorProgram) {
  const W = program.window;
  const gridSafe = (t: number, x: number, y: number) => frameClearance(program, t, x, y) > 0;
  // 16px 격자(공식 표본과 동일): 각 셀 최장 정지 가능 시간·첫 피격·고정 안전
  const cells16: Array<[number, number]> = [];
  for (let gy16 = 20; gy16 <= 460; gy16 += 16) for (let gx16 = 20; gx16 <= 460; gx16 += 16) cells16.push([gx16, gy16]);
  const n16 = cells16.length;
  const firstHit16 = new Int32Array(n16).fill(-1);
  const maxRun16 = new Int32Array(n16); const curRun16 = new Int32Array(n16);
  for (let t = 0; t < W; t += 1) {
    for (let k = 0; k < n16; k += 1) {
      const [x, y] = cells16[k];
      if (gridSafe(t, x, y)) { curRun16[k] += 1; if (curRun16[k] > maxRun16[k]) maxRun16[k] = curRun16[k]; }
      else { curRun16[k] = 0; if (firstHit16[k] < 0) firstHit16[k] = t; }
    }
  }
  let maxIdx = 0; for (let k = 0; k < n16; k += 1) if (maxRun16[k] > maxRun16[maxIdx]) maxIdx = k;
  const sorted = Array.from(maxRun16).sort((a, b) => a - b);
  const q = (arr: number[], p: number) => arr.length ? arr[Math.min(arr.length - 1, Math.floor(arr.length * p))] : 0;
  const runAt = (x: number, y: number) => { let r = 0; let b = 0; for (let t = 0; t < W; t += 1) { if (gridSafe(t, x, y)) { r += 1; if (r > b) b = r; } else r = 0; } return b; };
  const stationary = {
    sampleCells16: n16, medianFrames: q(sorted, 0.5), p90Frames: q(sorted, 0.9), maxFrames: sorted[sorted.length - 1],
    maxAt: { x: cells16[maxIdx][0], y: cells16[maxIdx][1] },
    fixedSafeCells: firstHit16.reduce((a, b) => a + (b < 0 ? 1 : 0), 0),
    atSpawn: runAt(SPAWN.x, SPAWN.y), atStarts: Object.fromEntries(START_POINTS.map((sp) => [sp.name, runAt(sp.x, sp.y)])),
  };

  // 고정 안전 목표(16px 공식 고정 안전 셀) → 2.6px 격자 셀로 매핑
  const target = new Uint8Array(GN);
  for (let k = 0; k < n16; k += 1) if (firstHit16[k] < 0) { const [i, j] = cellOf(cells16[k][0], cells16[k][1]); target[j * GX + i] = 1; }
  let targetCount = 0; for (let k = 0; k < GN; k += 1) targetCount += target[k];

  // 프레임별 안전 캐시(지연 계산)
  const safeCache = new Int8Array(GN); let cacheT = -1;
  const isSafe = (t: number, i: number, j: number): boolean => {
    if (i < 0 || j < 0 || i >= GX || j >= GY) return false;
    if (cacheT !== t) { cacheT = t; safeCache.fill(-1); }
    const k = j * GX + i;
    if (safeCache[k] < 0) safeCache[k] = gridSafe(t, gx(i), gx(j)) ? 1 : 0;
    return safeCache[k] === 1;
  };

  // 도달 시간: 스폰+대표 시작 5곳을 비트마스크로 동시 전파(1패스) → 고정 안전 셀 최단 도달 프레임
  const startNames = ['spawn', ...START_POINTS.map((sp) => sp.name)];
  const startPts = [[SPAWN.x, SPAWN.y], ...START_POINTS.map((sp) => [sp.x, sp.y] as [number, number])] as Array<[number, number]>;
  const NBITS = startNames.length;
  const arrival: Array<number | null> = new Array(NBITS).fill(null);
  const aliveTo: number[] = new Array(NBITS).fill(0);
  {
    const mask = new Uint8Array(GN); let active: number[] = [];
    for (let b = 0; b < NBITS; b += 1) {
      const [si, sj] = cellOf(startPts[b][0], startPts[b][1]);
      if (!isSafe(0, si, sj)) continue;
      const k = sj * GX + si; if (!mask[k]) active.push(k); mask[k] |= (1 << b); aliveTo[b] = 1;
      if (target[k]) arrival[b] = 0;
    }
    const next = new Uint8Array(GN);
    for (let t = 1; t < W && active.length > 0; t += 1) {
      const touched: number[] = [];
      for (let q2 = 0; q2 < active.length; q2 += 1) {
        const k = active[q2]; const m = mask[k]; if (!m) continue;
        const i = k % GX; const j = (k / GX) | 0;
        for (let d = 0; d < 5; d += 1) {
          const di = d === 0 ? 0 : d === 1 ? 1 : d === 2 ? -1 : 0;
          const dj = d === 3 ? 1 : d === 4 ? -1 : 0;
          const ni = i + di; const nj = j + dj;
          if (ni < 0 || nj < 0 || ni >= GX || nj >= GY) continue;
          if (!isSafe(t, ni, nj)) continue;
          const nk = nj * GX + ni;
          if (next[nk] === 0) touched.push(nk);
          next[nk] |= m;
        }
      }
      for (let q2 = 0; q2 < active.length; q2 += 1) mask[active[q2]] = 0;
      active = touched;
      for (let q2 = 0; q2 < active.length; q2 += 1) {
        const k = active[q2]; const m = next[k]; mask[k] = m; next[k] = 0;
        if (target[k]) { for (let b = 0; b < NBITS; b += 1) if ((m & (1 << b)) && arrival[b] === null) arrival[b] = t; }
      }
      const anyMask = new Uint8Array(0); void anyMask;
      // 생존 프레임 기록: active 셀들 마스크 OR
      let orMask = 0; for (let q2 = 0; q2 < active.length; q2 += 1) orMask |= mask[active[q2]];
      for (let b = 0; b < NBITS; b += 1) if (orMask & (1 << b)) aliveTo[b] = t + 1;
    }
    for (let q2 = 0; q2 < active.length; q2 += 1) mask[active[q2]] = 0;
  }
  const spawnReach = { reachFixedFrame: arrival[0], survivesToEnd: aliveTo[0] === W, aliveFrames: aliveTo[0] };
  const startResults: Record<string, { reachFixedFrame: number | null; survivesToEnd: boolean; aliveFrames: number }> = {};
  for (let b = 1; b < NBITS; b += 1) startResults[startNames[b]] = { reachFixedFrame: arrival[b], survivesToEnd: aliveTo[b] === W, aliveFrames: aliveTo[b] };

  // 최소 이동 프레임 경로(스폰 → 전 구간 생존): dp[k]=이동 프레임 수, parent[t*GN+k]=방향 코드
  const INF = 32000;
  const parent = new Uint8Array(W * GN).fill(255);
  let prev = new Int16Array(GN).fill(INF); let prevList: number[] = [];
  const [pi, pj] = cellOf(SPAWN.x, SPAWN.y);
  if (isSafe(0, pi, pj)) { prev[pj * GX + pi] = 0; prevList.push(pj * GX + pi); }
  let survivedFrames = prevList.length ? 0 : -1;
  const NOT = 32000;
  for (let t = 1; t < W; t += 1) {
    const next = new Int16Array(GN).fill(INF); const nextList: number[] = [];
    const push = (nk: number, val: number, code: number) => {
      if (val < next[nk]) { if (next[nk] === INF) nextList.push(nk); next[nk] = val; parent[t * GN + nk] = code; }
    };
    for (let q2 = 0; q2 < prevList.length; q2 += 1) {
      const k = prevList[q2]; const base = prev[k]; const i = k % GX; const j = (k / GX) | 0;
      if (isSafe(t, i, j)) push(k, base, 0);
      if (i + 1 < GX && isSafe(t, i + 1, j)) push(k + 1, base + 1, 1);
      if (i - 1 >= 0 && isSafe(t, i - 1, j)) push(k - 1, base + 1, 2);
      if (j + 1 < GY && isSafe(t, i, j + 1)) push(k + GX, base + 1, 3);
      if (j - 1 >= 0 && isSafe(t, i, j - 1)) push(k - GX, base + 1, 4);
    }
    // prev 재사용: 큰 배열 fill INF 대신 next 값만 갱신
    for (const k of prevList) prev[k] = INF;
    prev = next; prevList = nextList;
    if (!prevList.length) break;
    survivedFrames = t;
    void NOT;
  }
  let bestK = -1; let bestCost = INF;
  for (let q2 = 0; q2 < prevList.length; q2 += 1) { const k = prevList[q2]; if (prev[k] < bestCost) { bestCost = prev[k]; bestK = k; } }
  let minimalPath: Record<string, unknown> | null = null;
  if (bestK >= 0 && survivedFrames >= W - 1) {
    const path: Array<[number, number]> = [];
    let k = bestK; let t = W - 1; path.push([k % GX, (k / GX) | 0]);
    while (t > 0) {
      const code = parent[t * GN + k]; if (code === 255) break;
      const i = k % GX; const j = (k / GX) | 0; let pi2 = i; let pj2 = j;
      if (code === 1) pi2 = i - 1; else if (code === 2) pi2 = i + 1; else if (code === 3) pj2 = j - 1; else if (code === 4) pj2 = j + 1;
      k = pj2 * GX + pi2; t -= 1; path.push([pi2, pj2]);
    }
    path.reverse();
    let moveFrames = 0; let bursts = 0; let dirChanges = 0; let prevDir: number | null = null; let prevMoved = false; let minClear = Infinity;
    const depMargins: number[] = []; let forced = 0;
    for (let tt = 0; tt < path.length; tt += 1) {
      const [i, j] = path[tt]; minClear = Math.min(minClear, frameClearance(program, tt, gx(i), gx(j)));
      if (tt === 0) continue;
      const [pi2, pj2] = path[tt - 1];
      const dir = i > pi2 ? 1 : i < pi2 ? 2 : j > pj2 ? 3 : j < pj2 ? 4 : 0;
      if (dir !== 0) {
        moveFrames += 1;
        if (!prevMoved) bursts += 1; else if (prevDir !== null && dir !== prevDir) dirChanges += 1;
        prevDir = dir; prevMoved = true;
      } else { prevMoved = false; prevDir = null; }
      if (dir !== 0) {
        let hitT = -1;
        for (let s2 = tt; s2 < W; s2 += 1) { if (mirrorHitTest(program, s2, gx(pi2), gx(pj2), PR).damage > 0) { hitT = s2; break; } }
        if (hitT >= 0) { depMargins.push(hitT - (tt - 1)); if (hitT <= tt + 30) forced += 1; }
      }
    }
    depMargins.sort((a, b) => a - b);
    minimalPath = { survivedThrough: path.length - 1, moveFrames, distancePx: +(moveFrames * SPEED).toFixed(0), moveBursts: bursts, directionChanges: dirChanges, minClearance: +minClear.toFixed(2), forcedDepartures: forced, departureMarginMin: depMargins[0] ?? null, departureMarginMedian: depMargins.length ? depMargins[Math.floor(depMargins.length / 2)] : null, departureMarginMax: depMargins[depMargins.length - 1] ?? null, departureSamples: depMargins.length };
  }
  return {
    grid: { stepPx: SPEED, cols: GX, rows: GY, cells: GN, note: '축 4방향+정지(1프레임=2.6px). 대각 이동은 축 이동 근사(프레임 2배)로 보수적.' },
    fixedSafeTargetCellsOnGrid: targetCount,
    stationary,
    spawn: spawnReach,
    starts: startResults,
    minimalPath,
    survivedToFrame: survivedFrames,
  };
}

function c1Cleanup(program: MirrorProgram) {
  const rows: Array<Record<string, unknown>> = [];
  for (const u of program.units) {
    if (u.id !== 'C1' || u.hit.kind !== 'ring') continue;
    const ring = u.hit;
    const rawLife = mirrorC1LifeFrames(ring);
    const act = u.activations[0];
    const produced = ring.waves.reduce((s, w) => s + w.count, 0);
    const aliveAtEndMinus1 = mirrorRingBullets(ring, act.start + act.frames - 1, act.start).length;
    let cause: 'natural(offscreen)' | 'nextBlockStart' | 'windowEnd' | 'other';
    if (act.frames === rawLife) cause = 'natural(offscreen)';
    else if (act.frames === program.window - act.start) cause = 'windowEnd';
    else cause = 'nextBlockStart';
    rows.push({
      entity: u.entity, warnStart: u.warnStart, actStart: act.start, assignedFrames: act.frames, rawLifeFrames: rawLife,
      cleanupCause: cause, producedBullets: produced, onScreenBulletsAtCleanup: aliveAtEndMinus1,
      message: cause === 'natural(offscreen)' ? '원본 수명(화면 밖 ±60)까지 생존' : `${cause}로 ${rawLife - act.frames}프레임 조기 정리 · 화면 내 탄 ${aliveAtEndMinus1}발 삭제`,
    });
  }
  return rows;
}

function fairness(program: MirrorProgram) {
  const v = validateMirrorProgram(program);
  let maxAtk = 0; let maxWarn = 0; let minWarnFrames = Infinity; let minGap = Infinity; let prevWarn = -Infinity;
  for (let t = 0; t < program.window; t += 1) { maxAtk = Math.max(maxAtk, mirrorConcurrentAttacks(program, t)); maxWarn = Math.max(maxWarn, mirrorConcurrentWarnings(program, t)); }
  for (const u of program.units) minWarnFrames = Math.min(minWarnFrames, u.warnFrames);
  for (const s of [...new Set(program.units.map((u) => u.warnStart))].sort((a, b) => a - b)) { if (prevWarn !== -Infinity) minGap = Math.min(minGap, s - prevWarn); prevWarn = s; }
  const margin = corridorMargin(program);
  return { violations: v.length, violationList: v.slice(0, 5), maxConcurrentAttacks: maxAtk, maxConcurrentWarnings: maxWarn, warningCap: mirrorWarningCap(program.difficulty, program.cycle), minWarnFrames, minNewWarningGap: minGap, corridor: margin };
}

const report: Record<string, unknown> = {
  generatedAt: new Date().toISOString(),
  method: 'Mirror 엔진 동일 함수(mirrorHitTest/frameClearance). 공식 고정 안전 16px 격자·4f 표본(balanceCompareReport와 동일) + 2.6px 이동 격자 공간·시간 DP.',
  note: '자동 계측은 사람 체감·난이도 적절 판정을 대신하지 않는다. Chrono는 balanceCompareReport(b2-after.json) 기준값.',
  cases: {},
};
const KEY_FILTER = process.env.AUDIT_KEY ? process.env.AUDIT_KEY.split(',') : null;
try { if (existsSync(OUT)) { const prev = JSON.parse(readFileSync(OUT, 'utf8')); if (prev.cases) report.cases = prev.cases; if (prev.c1CleanupAllStages) { report.c1CleanupAllStages = prev.c1CleanupAllStages; report.c1CleanupSummary = prev.c1CleanupSummary; } if (prev.chronoReference) report.chronoReference = prev.chronoReference; } } catch { /* fresh */ }
for (const key of ['impossible-1', 'impossible-2'] as const) {
  if (KEY_FILTER && !KEY_FILTER.includes(key)) continue;
  const entry: Record<string, unknown> = {};
  for (const before of [true, false]) {
    const tag = before ? 'before(651f7ed 1차 후보)' : 'after(CMD-004 보완 후보)';
    const program = planFor(key, before);
    const t0 = Date.now();
    const paths = auditPaths(program);
    entry[tag] = { officialFixedSafe: officialFixedSafe(program), fairness: fairness(program), paths, c1Cleanup: c1Cleanup(program), elapsedMs: Date.now() - t0, units: program.units.map((u) => ({ id: u.id, entity: u.entity, warnStart: u.warnStart, acts: u.activations.map((a) => `${a.start}+${a.frames}`) })) };
    console.log(`· ${key} ${tag}: fixedSafe=${(entry[tag] as { officialFixedSafe: { pct: number } }).officialFixedSafe.pct}% corridor=${(entry[tag] as { fairness: { corridor: { width: number; passedStarts: string[] } } }).fairness.corridor.width}px starts=${(entry[tag] as { fairness: { corridor: { passedStarts: string[] } } }).fairness.corridor.passedStarts.length}/5 (${Date.now() - t0}ms)`);
  }
  report.cases[key] = entry;
}
// 전체 16표 C1 정리 요약(변경 후 코드 기준)
{
  const all: Array<Record<string, unknown>> = [];
  for (const plan of MIRROR_STAGE_PLANS) {
    const program = scheduleMirrorPlan(plan, SPAWN);
    for (const row of c1Cleanup(program)) all.push({ stage: plan.key, ...row });
  }
  report.c1CleanupAllStages = all;
  report.c1CleanupSummary = {
    totalC1Units: all.length,
    natural: all.filter((r) => r.cleanupCause === 'natural(offscreen)').length,
    nextBlockStart: all.filter((r) => r.cleanupCause === 'nextBlockStart').length,
    windowEnd: all.filter((r) => r.cleanupCause === 'windowEnd').length,
    totalDeletedOnScreen: all.reduce((s, r) => s + (r.onScreenBulletsAtCleanup as number), 0),
  };
}
// Chrono 기준값(있으면)
try {
  const b2 = JSON.parse(readFileSync('docs/data/balance-20261222/b2-after.json', 'utf8'));
  report.chronoReference = { source: 'docs/data/balance-20261222/b2-after.json', impossible1: b2.chrono.impossible['1'], impossible2: b2.chrono.impossible['2'], note: 'Chrono 수치는 허용 공격종류 평균·시드 고정(별도 하네스). 상대 비교용.' };
} catch { report.chronoReference = null; }

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(report, null, 2));
console.log(`saved ${OUT}`);
