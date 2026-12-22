/**
 * CMD-20261222-005 P1 — Mirror 불가능-1/2 공정성·C1 정합성 재검증 (로컬 mirror-rework, 미배포).
 * 실행: npm run report:mirror-fairness-c1
 * 결과: docs/data/mirror-fairness-c1-20261222/audit.json
 *
 * 1) 1f 고해상도(2.6px 격자) 재검증: 4f/16px 공식 표본이 놓치는 얇은 영역·프레임, 4f 위상(offset 0~3) 민감도,
 *    1f 고정 안전(2.6px) vs 공식 16px/4f 고정 안전 비교.
 * 2) 강제 이탈 여유 1f의 정확한 정의 확인: 이탈 프레임 tt의 이전 셀(tt-1)은 안전, 머물면 tt에 첫 피격.
 * 3) 예고 인지 후 출발 지연 0/6/12/18f·방향 변경 오차 경로 가능/실패:
 *    - 스폰·대표 시작 5곳에서 d프레임 정지 후 출발 가능 여부(오프라인 최적 생존 DP)
 *    - 각 강제 이탈 시점에서 d프레임 지연·첫 이동 방향 오류(1프레임) 후 생존 가능 여부
 *    - 최소 이동 경로의 각 강제 이탈에서 "예고 인지 시점(warnStart) 위치" 기준 지연 d 테스트
 *    - 시작점에서 생존 가능한 첫 이동 방향 수(넓은 선택지)
 * 4) G1 20px 예외가 중첩 전용이 아닌지: 좁은(폭<40px) 프레임의 동시 공격 수·활성 유닛 확인.
 * 5) C1 정리 표시-충돌 계약(전 C1 유닛): tEnd-1 표시/충돌 활성, tEnd 표시 0·충돌 0 (같은 활성 창·같은 mirrorRingBullets 목록).
 *    브라우저 연속 렌더 캡처는 scripts/mirrorC1CleanupQa.mjs.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import {
  MIRROR_STAGE_PLANS,
  mirrorActivationIndex,
  mirrorC1LifeFrames,
  mirrorConcurrentAttacks,
  mirrorHitTest,
  mirrorRingBullets,
  mirrorUnitDistance,
  scheduleMirrorPlan,
  validateMirrorProgram,
  type MirrorProgram,
} from '../src/game/mirrorBoss';
import { frameClearance, START_POINTS } from '../tests/mirrorDodgeHarness';

const OUT = process.env.AUDIT_OUT ?? 'docs/data/mirror-fairness-c1-20261222/audit.json';
const PR = 7;
const CLAMP = 14;
const SPEED = 2.6;
const SPAWN = { x: 240, y: 396 };
const GX = 174; const GY = 174; const GN = GX * GY;
const gx = (i: number) => CLAMP + SPEED * i;
const cellOf = (x: number, y: number): [number, number] => [Math.max(0, Math.min(GX - 1, Math.round((x - CLAMP) / SPEED))), Math.max(0, Math.min(GY - 1, Math.round((y - CLAMP) / SPEED)))];
const DIRS: Array<[number, number, string]> = [[0, 0, 'stay'], [1, 0, 'right'], [-1, 0, 'left'], [0, 1, 'down'], [0, -1, 'up']];

function programFor(key: 'impossible-1' | 'impossible-2'): MirrorProgram {
  const plan = MIRROR_STAGE_PLANS.find((p) => p.key === key)!;
  return scheduleMirrorPlan(plan, SPAWN);
}

function buildSafeAndCan(program: MirrorProgram) {
  const W = program.window;
  const safeAt = (t: number, i: number, j: number) => frameClearance(program, t, gx(i), gx(j)) > 0;
  // 1f 안전 카운트 + 1f 고정 안전(2.6px 격자) — 셀별 전 프레임 안전 여부
  const fixed = new Uint8Array(GN).fill(1);
  const safeCountPerFrame: number[] = new Array(W).fill(0);
  const maxClearPerFrame: number[] = new Array(W).fill(-Infinity);
  const firstHitFrame = new Int32Array(GN).fill(-1);
  for (let t = 0; t < W; t += 1) {
    let cnt = 0; let mx = -Infinity;
    for (let j = 0; j < GY; j += 1) {
      for (let i = 0; i < GX; i += 1) {
        const k = j * GX + i;
        const cl = frameClearance(program, t, gx(i), gx(j)); if (cl > mx) mx = cl;
        const ok = cl > 0;
        if (ok) cnt += 1; else { fixed[k] = 0; if (firstHitFrame[k] < 0) firstHitFrame[k] = t; }
      }
    }
    safeCountPerFrame[t] = cnt; maxClearPerFrame[t] = mx;
  }
  // 생존 가능 can[t][k]: t프레임에 셀 k에 있고 W-1까지 살아남는 경로 존재 (안전 조건: frameClearance>0, 이동 4방향+정지, 벽 클램프 = 경계 셀 밖은 이동 불가)
  const can = new Uint8Array((W + 1) * GN);
  const lastBase = W * GN; void lastBase;
  for (let k = 0; k < GN; k += 1) can[(W - 1) * GN + k] = fixed[k] ? 1 : 0; // 전 프레임 안전 = W-1에도 안전하지만, W-1 단독 안전은 따로
  // W-1 안전은 위에서 fixed만 썼으므로 별도 계산 필요: can[W-1] = safe(W-1)
  for (let j = 0; j < GY; j += 1) for (let i = 0; i < GX; i += 1) can[(W - 1) * GN + j * GX + i] = safeAt(W - 1, i, j) ? 1 : 0;
  for (let t = W - 2; t >= 0; t -= 1) {
    const base = t * GN; const next = (t + 1) * GN;
    for (let j = 0; j < GY; j += 1) {
      for (let i = 0; i < GX; i += 1) {
        const k = j * GX + i;
        if (!safeAt(t, i, j)) continue;
        let ok = can[next + k] === 1;
        if (!ok && i + 1 < GX && can[next + k + 1]) ok = true;
        if (!ok && i - 1 >= 0 && can[next + k - 1]) ok = true;
        if (!ok && j + 1 < GY && can[next + k + GX]) ok = true;
        if (!ok && j - 1 >= 0 && can[next + k - GX]) ok = true;
        if (ok) can[base + k] = 1;
      }
    }
  }
  // W 프레임(종료 직후)은 생존 성공으로 간주: can[W]은 1? 위 계산에서 마지막 프레임 t=W-1에서 can[W] 참조 없음.
  return { W, safeAt, fixed, safeCountPerFrame, maxClearPerFrame, can };
}

function officialFixedSafe16(program: MirrorProgram, phase = 0) {
  const cells: Array<[number, number]> = [];
  for (let gy = 20; gy <= 460; gy += 16) for (let gx2 = 20; gx2 <= 460; gx2 += 16) cells.push([gx2, gy]);
  const safe = new Uint8Array(cells.length).fill(1);
  for (let t = phase; t < program.window; t += 4) {
    if (mirrorConcurrentAttacks(program, t) === 0) continue;
    for (let i = 0; i < cells.length; i += 1) {
      if (!safe[i]) continue;
      if (frameClearance(program, t, cells[i][0], cells[i][1]) < 0) safe[i] = 0;
    }
  }
  let count = 0; for (let i = 0; i < cells.length; i += 1) if (safe[i]) count += 1;
  return { pct: +((count / cells.length) * 100).toFixed(2), cells: count, total: cells.length, safeCells: cells.filter((_, i) => safe[i]) };
}

function minimalPath(program: MirrorProgram, safeAt: (t: number, i: number, j: number) => boolean) {
  const W = program.window; const INF = 32000;
  const parent = new Uint8Array(W * GN).fill(255);
  let prev = new Int16Array(GN).fill(INF); let prevList: number[] = [];
  const [pi, pj] = cellOf(SPAWN.x, SPAWN.y);
  if (safeAt(0, pi, pj)) { prev[pj * GX + pi] = 0; prevList.push(pj * GX + pi); }
  let survived = prevList.length ? 0 : -1;
  for (let t = 1; t < W && prevList.length > 0; t += 1) {
    const next = new Int16Array(GN).fill(INF); const nextList: number[] = [];
    const push = (nk: number, val: number, code: number) => { if (val < next[nk]) { if (next[nk] === INF) nextList.push(nk); next[nk] = val; parent[t * GN + nk] = code; } };
    for (const k of prevList) {
      const base = prev[k]; const i = k % GX; const j = (k / GX) | 0;
      if (safeAt(t, i, j)) push(k, base, 0);
      if (i + 1 < GX && safeAt(t, i + 1, j)) push(k + 1, base + 1, 1);
      if (i - 1 >= 0 && safeAt(t, i - 1, j)) push(k - 1, base + 1, 2);
      if (j + 1 < GY && safeAt(t, i, j + 1)) push(k + GX, base + 1, 3);
      if (j - 1 >= 0 && safeAt(t, i, j - 1)) push(k - GX, base + 1, 4);
    }
    for (const k of prevList) prev[k] = INF;
    prev = next; prevList = nextList; if (prevList.length) survived = t;
  }
  if (survived < W - 1 || !prevList.length) return null;
  let bestK = prevList[0]; for (const k of prevList) if (prev[k] < prev[bestK]) bestK = k;
  const path: Array<[number, number]> = [];
  let k = bestK; let t = W - 1;
  for (;;) {
    path.push([k % GX, (k / GX) | 0]);
    if (t === 0) break;
    const code = parent[t * GN + k]; if (code === 255) break;
    const i = k % GX; const j = (k / GX) | 0; let pi2 = i; let pj2 = j;
    if (code === 1) pi2 = i - 1; else if (code === 2) pi2 = i + 1; else if (code === 3) pj2 = j - 1; else if (code === 4) pj2 = j + 1;
    k = pj2 * GX + pi2; t -= 1;
  }
  path.reverse();
  return path;
}

function analyze(key: 'impossible-1' | 'impossible-2') {
  const program = programFor(key);
  const W = program.window;
  const { safeAt, fixed, safeCountPerFrame, maxClearPerFrame, can } = buildSafeAndCan(program);
  const surviveFrom = (t: number, i: number, j: number) => i >= 0 && j >= 0 && i < GX && j < GY && can[t * GN + j * GX + i] === 1;

  // ── 1) 1f 고해상도 재검증 ───────────────────────────────────────────────
  const officialPhases = [0, 1, 2, 3].map((ph) => ({ phase: ph, fixedSafePct: officialFixedSafe16(program, ph).pct }));
  const official = officialFixedSafe16(program, 0);
  // 1f 고정 안전(2.6px) 셀 수·% (전 프레임 frameClearance>0)
  const fixedCells = [] as Array<[number, number, number]>;
  for (let j = 0; j < GY; j += 1) for (let i = 0; i < GX; i += 1) if (fixed[j * GX + i]) fixedCells.push([i, j, j * GX + i]);
  const officialGrid = new Uint8Array(GN);
  for (const [cx, cy] of official.safeCells) { const [i, j] = cellOf(cx, cy); officialGrid[j * GX + i] = 1; }
  let highResOnly = 0; let highResOnlyNearOfficial = 0;
  for (const [i, j, k] of fixedCells) {
    if (officialGrid[k]) continue;
    highResOnly += 1;
    // 공식 16px 고정 안전 셀 반경 16px 이내?
    let near = false;
    for (let dj = -6; dj <= 6 && !near; dj += 1) for (let di = -6; di <= 6; di += 1) {
      const ii = i + di; const jj = j + dj; if (ii < 0 || jj < 0 || ii >= GX || jj >= GY) continue;
      if (officialGrid[jj * GX + ii]) { near = true; break; }
    }
    if (near) highResOnlyNearOfficial += 1;
  }
  // 4f/16px 표본(phase 0)에서 "그 프레임 안전 셀이 0"으로 보이는 프레임이 1f에서는 안전 셀 존재?
  // 공식 16px 격자(784셀)에서 모든 16px 셀이 phase-표본에서 위험하지만 1f의 어느 프레임엔가 안전한 2.6px 셀이 있는지 확인
  const cells16: Array<[number, number]> = [];
  for (let y = 20; y <= 460; y += 16) for (let x = 20; x <= 460; x += 16) cells16.push([x, y]);
  let framesWithZeroFixed16CellsButHighResSafe = 0;
  let minSafeCells1f = Infinity; let minSafeFrame = -1;
  for (let t = 0; t < W; t += 1) {
    if (safeCountPerFrame[t] < minSafeCells1f) { minSafeCells1f = safeCountPerFrame[t]; minSafeFrame = t; }
    if (mirrorConcurrentAttacks(program, t) > 0) {
      let anyOfficial = false;
      for (const [x, y] of cells16) { if (frameClearance(program, t, x, y) >= 0) { anyOfficial = true; break; } }
      if (!anyOfficial && safeCountPerFrame[t] > 0) framesWithZeroFixed16CellsButHighResSafe += 1;
    }
  }
  // 1f 기준 "고정 안전"이 아닌데 4f/16px는 고정 안전으로 보는 셀(샘플이 놓친 위험 = 거짓 안전)
  let officialFixedSafeButHighResViolated = 0;
  for (const [cx, cy] of official.safeCells) { const [i, j] = cellOf(cx, cy); if (!fixed[j * GX + i]) officialFixedSafeButHighResViolated += 1; }
  // 얇은 영역: 1f 고정 안전 셀(2.6px)의 연결 성분 크기(셀 수) 및 최대 폭
  const seen = new Uint8Array(GN); const comps: Array<{ cells: number; bbox: [number, number, number, number]; widthPx: number; heightPx: number }> = [];
  for (const [, , k0] of fixedCells) {
    if (seen[k0]) continue; const stack = [k0]; seen[k0] = 1; let n = 0; let x0 = 999; let y0 = 999; let x1 = -1; let y1 = -1;
    while (stack.length) { const k = stack.pop()!; n += 1; const i = k % GX; const j = (k / GX) | 0; x0 = Math.min(x0, i); y0 = Math.min(y0, j); x1 = Math.max(x1, i); y1 = Math.max(y1, j); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + dx; const jj = j + dy; if (ii < 0 || jj < 0 || ii >= GX || jj >= GY) continue; const kk = jj * GX + ii; if (fixed[kk] && !seen[kk]) { seen[kk] = 1; stack.push(kk); } } }
    comps.push({ cells: n, bbox: [x0, y0, x1, y1], widthPx: +((x1 - x0 + 1) * SPEED).toFixed(1), heightPx: +((y1 - y0 + 1) * SPEED).toFixed(1) });
  }
  comps.sort((a, b) => b.cells - a.cells);
  const thinComponents = comps.filter((c) => Math.min(c.widthPx, c.heightPx) < 40).length;

  // ── 2) 최소 이동 경로·강제 이탈 정의 ────────────────────────────────────
  const path = minimalPath(program, safeAt);
  const departures: Array<Record<string, unknown>> = [];
  let moveFrames = 0; let dirChanges = 0; let prevDir = ''; let prevMoved = false;
  if (path) {
    for (let tt = 1; tt < path.length && tt < W; tt += 1) {
      const [i, j] = path[tt]; const [pi, pj] = path[tt - 1];
      const dir = i > pi ? 'right' : i < pi ? 'left' : j > pj ? 'down' : j < pj ? 'up' : 'stay';
      if (dir !== 'stay') { moveFrames += 1; if (prevMoved && prevDir && prevDir !== dir) dirChanges += 1; prevDir = dir; prevMoved = true; } else { prevMoved = false; prevDir = ''; }
      if (dir === 'stay') continue;
      // 이전 셀(pi,pj)의 안전 여부: tt-1 안전, tt에 머물면 첫 피격?
      const safePrev = frameClearance(program, tt - 1, gx(pi), gx(pj)) > 0;
      const hitStayAtTt = mirrorHitTest(program, tt, gx(pi), gx(pj), PR);
      if (safePrev && hitStayAtTt.damage > 0) {
        // 머물렀을 경우 첫 피격 프레임(hitT) 계산: tt가 최초인지 확인
        let firstHit = -1; for (let s = tt; s < W; s += 1) { if (mirrorHitTest(program, s, gx(pi), gx(pj), PR).damage > 0) { firstHit = s; break; } }
        let firstHitClear = -1; for (let s = tt; s < W; s += 1) { if (frameClearance(program, s, gx(pi), gx(pj)) <= 0) { firstHitClear = s; break; } }
        const prevClear = frameClearance(program, tt - 1, gx(pi), gx(pj));
        const curClear = frameClearance(program, tt - 1, gx(pi), gx(pj));
        void curClear;
        departures.push({
          timeTt: tt, from: [gx(pi), gx(pj)], to: [gx(i), gx(j)], dir,
          prevFrameClearance: +prevClear.toFixed(2), stayHitAtTt: firstHit === tt, firstHitFrameIfStay: firstHit,
          marginFrames: firstHit - (tt - 1),
          frameClearanceFirstUnsafeFrame: firstHitClear,
          stayDamageAtTt: hitStayAtTt.damage, threateningUidsAtTt: hitStayAtTt.uids,
          definition: 'marginFrames = (머물 경우 첫 피격 프레임) − (마지막 안전 프레임 tt−1). 1f = tt에 바로 피격 = tt가 마지막 출발 기회.',
          fromCellSafeAtTtMinus1: safePrev,
        });
      }
    }
  }

  // ── 3) 출발 지연·방향 오류 ──────────────────────────────────────────────
  const startPts = [{ name: 'spawn', x: SPAWN.x, y: SPAWN.y }, ...START_POINTS.map((s) => ({ name: s.name, x: s.x, y: s.y }))];
  const delayResults: Array<Record<string, unknown>> = [];
  for (const sp of startPts) {
    const [i, j] = cellOf(sp.x, sp.y);
    let maxStay = -1; let stayOk = true;
    for (let d = 0; d < W; d += 1) {
      if (d > 0 && !safeAt(d - 1, i, j)) stayOk = false;
      if (!stayOk) break;
      if (surviveFrom(d, i, j)) maxStay = d; else break;
    }
    const at = (d: number) => {
      let ok = d === 0 || (() => { for (let t = 0; t < d; t += 1) if (!safeAt(t, i, j)) return false; return true; })();
      return ok && surviveFrom(d, i, j);
    };
    // 첫 이동 방향 선택지(0프레임 출발 시): 각 방향으로 tt=1 이동 가능 & 생존 가능
    const firstChoices = DIRS.filter(([di, dj]) => { const ni = i + di; const nj = j + dj; return ni >= 0 && nj >= 0 && ni < GX && nj < GY && surviveFrom(1, ni, nj); }).map(([, , name]) => name);
    delayResults.push({ point: sp.name, at: [+sp.x.toFixed(0), +sp.y.toFixed(0)], safeAtFrame0: safeAt(0, i, j), maxStayFramesBeforeMustMove: maxStay, possibleAtDelay: { 0: at(0), 6: at(6), 12: at(12), 18: at(18) }, firstMoveSurvivingChoices: firstChoices });
  }
  // 각 강제 이탈 시점: 예고 인지 후 지연 d (그 자리에서 d프레임 더 머물 수 있는지 = 실제로는 tt부터 위험) &
  // 직전 예고 시작(warnStart) 시점의 최소 경로 위치에서 지연 d 출발 테스트.
  const forcedProbe: Array<Record<string, unknown>> = [];
  for (const dpt of departures) {
    const tt = dpt.timeTt as number;
    const from = dpt.from as [number, number];
    const [fi, fj] = cellOf(from[0], from[1]);
    // tt에서 1프레임 머물기 가능? (tt 안전 여부)
    const stayOptions = DIRS.map(([di, dj, name]) => {
      const ni = fi + di; const nj = fj + dj;
      if (ni < 0 || nj < 0 || ni >= GX || nj >= GY) return { dir: name, possible: false };
      return { dir: name, possible: surviveFrom(tt, ni, nj) };
    });
    // 위협 유닛의 예고 시작 시점으로 거슬러: 그 프레임 최소 경로 위치에서 지연 출발
    const uid = (dpt.threateningUidsAtTt as number[])[0];
    const unit = program.units.find((u) => u.uid === uid);
    const warnT = unit ? Math.min(W - 1, unit.warnStart) : Math.max(0, tt - 30);
    const posAtWarn = path && path[warnT] ? path[warnT] : [fi, fj];
    const [wi, wj] = posAtWarn;
    const delayedFromWarn: Record<string, boolean> = {};
    for (const d of [0,6,12,18]) {
      let ok = warnT + d < W;
      if (ok) for (let t = warnT; ok && t < warnT + d; t += 1) if (!safeAt(t, wi, wj)) ok = false;
      delayedFromWarn[String(d)] = ok && warnT + d < W && surviveFrom(warnT + d, wi, wj);
    }
    // 방향 오류: tt 첫 이동에서 각 방향(1프레임) 후 최적 생존
    forcedProbe.push({
      timeTt: tt, fromCell: [gx(fi), gx(fj)], threateningUid: uid ?? null, warningStart: unit?.warnStart ?? null,
      stayAtTtPossible: surviveFrom(tt, fi, fj),
      firstMoveOptionsAtTt: stayOptions,
      pathPosAtWarnStart: [gx(wi), gx(wj)], warnStartDelayPossible: delayedFromWarn,
    });
  }

  // ── 4) G1 20px 예외·동시 공격 중첩 확인 ──────────────────────────────────
  // 프레임 최대 여유(maxClearance = max frameClearance, 플레이어 반지름 7 제외한 거리 여유)가 <20px인 프레임이
  // 동시 공격 2개 이상에서만 나오는지(=중첩 전용인지) 확인한다. 폭 40px 통로 = 여유 20px(반지름 기준).
  const narrowFrames: Array<Record<string, unknown>> = [];
  let maxAtk = 0; let framesWith2Atk = 0; let narrowWith2Atk = 0; let minMaxClear = Infinity; let minMaxClearFrame = -1;
  for (let t = 0; t < W; t += 1) {
    const atk = mirrorConcurrentAttacks(program, t); if (atk > maxAtk) maxAtk = atk; if (atk >= 2) framesWith2Atk += 1;
    const mx = maxClearPerFrame[t]; if (mx < minMaxClear) { minMaxClear = mx; minMaxClearFrame = t; }
    if (atk > 0 && mx < 20) {
      const activeIds = program.units.filter((u) => u.activations.some((a) => t >= a.start && t < a.start + a.frames)).map((u) => u.id);
      narrowFrames.push({ t, atk, activeIds: [...new Set(activeIds)], maxClearancePx: +mx.toFixed(2) });
      if (atk >= 2) narrowWith2Atk += 1;
    }
  }
  const narrowByConcurrency: Record<string, number> = {};
  for (const nf of narrowFrames) { const k = `${nf.atk}(${(nf.activeIds as string[]).join('+')})`; narrowByConcurrency[k] = (narrowByConcurrency[k] ?? 0) + 1; }

  // ── 5) C1 표시-충돌 계약(전 유닛) ─────────────────────────────────────────
  // 그리기(drawProjectiles): mirrorActivationIndex(unit,t) >= 0 일 때만 mirrorRingBullets(unit.hit,t,act.start)를 그린다.
  // 충돌(mirrorHitTest): t >= a.start && t < a.start + a.frames (같은 활성 창). 따라서 표시 종료 프레임 == 충돌 종료 프레임.
  const c1: Array<Record<string, unknown>> = [];
  for (const u of program.units) {
    if (u.hit.kind !== 'ring') continue;
    const act = u.activations[0];
    const tEnd = act.start + act.frames;
    const drawnBefore = mirrorActivationIndex(u, tEnd - 1) >= 0;
    const drawnAfter = mirrorActivationIndex(u, tEnd) >= 0;
    const visBefore = drawnBefore ? mirrorRingBullets(u.hit, tEnd - 1, act.start) : [];
    const visAfterWouldBe = mirrorRingBullets(u.hit, tEnd, act.start);
    const ownHitBefore = visBefore.filter((b) => mirrorUnitDistance(u, 0, tEnd - 1, b.x, b.y, 0) <= 0).length;
    const ownHitAfter = visAfterWouldBe.length && tEnd < act.start + act.frames ? mirrorUnitDistance(u, 0, tEnd, visAfterWouldBe[0].x, visAfterWouldBe[0].y, 0) : null;
    const otherUnitHitsAtTEndPositions = visAfterWouldBe.filter((b) => mirrorHitTest(program, tEnd, b.x, b.y, 0).damage > 0).length;
    const boundaryConsistent = drawnBefore && !drawnAfter && visBefore.length > 0 && ownHitBefore === visBefore.length && tEnd >= act.start + act.frames && ownHitAfter === null;
    c1.push({ entity: u.entity, actStart: act.start, assignedFrames: act.frames, rawLife: mirrorC1LifeFrames(u.hit), tEnd, cause: act.frames === mirrorC1LifeFrames(u.hit) ? 'natural' : act.frames === program.window - act.start ? 'windowEnd' : 'nextBlockStart', onScreenBulletsAtLastVisibleFrame: visBefore.length, visibleFrameBefore: drawnBefore, visibleFrameAfter: drawnAfter, ownHitTestHitsAtLastVisibleFrame: ownHitBefore, ownActivationAfter: tEnd < act.start + act.frames, hypotheticalBulletsIfNotClippedAtTEnd: visAfterWouldBe.length, otherUnitHitsAtSamePositionsAtTEnd: otherUnitHitsAtTEndPositions, boundaryConsistent });
  }

  return {
    stage: key, window: W,
    fairness: { validateViolations: validateMirrorProgram(program).length, maxConcurrentAttacks: maxAtk, framesWith2ConcurrentAttacks: framesWith2Atk },
    highRes1f: {
      gridStepPx: SPEED, gridCells: GN, frames: W,
      officialFixedSafe16px4f: { pct: official.pct, cells: official.cells, total: official.total, phaseVariantPct: officialPhases },
      highResFixedSafe1f: { cells: fixedCells.length, pctOfGrid: +((fixedCells.length / GN) * 100).toFixed(2) },
      highResFixedCellsOutsideOfficial16pxTarget: highResOnly, highResFixedCellsWithin16pxOfOfficialTarget: highResOnlyNearOfficial,
      officialFixedSafeCellsViolatedInHighRes1f: officialFixedSafeButHighResViolated,
      framesWhereOfficial16pxHasNoSafeCellBut1fHasSafeCells: framesWithZeroFixed16CellsButHighResSafe,
      minSafeCells1f: { frame: minSafeFrame, cells: minSafeCells1f, pct: +((minSafeCells1f / GN) * 100).toFixed(2) },
      fixedSafeComponents: comps.slice(0, 8).map((c) => ({ ...c, bboxPx: c.bbox.map((v) => Math.round(gx(v))) })),
      thinFixedSafeComponentsUnder40px: thinComponents,
    },
    minimalPath: path ? { moveFrames, distancePx: +(moveFrames * SPEED).toFixed(0), directionChanges: dirChanges } : null,
    forcedDepartures: { count: departures.length, definitionConfirmedAll1f: departures.every((d) => d.marginFrames === 1 && d.fromCellSafeAtTtMinus1 === true && d.stayHitAtTt === true), list: departures },
    delayTests: { starts: delayResults, forcedDepartureProbes: forcedProbe },
    overlapCheck: { maxConcurrentAttacks: maxAtk, framesWith2ConcurrentAttacks: framesWith2Atk, framesMaxClearanceUnder20px: narrowFrames.length, narrowFramesWith2PlusAttacks: narrowWith2Atk, narrowByConcurrency, minMaxClearancePx: +minMaxClear.toFixed(2), minMaxClearanceFrame: minMaxClearFrame, narrowSample: narrowFrames.slice(0, 12) },
    c1Contract: { units: c1.length, allConsistent: c1.every((r) => r.boundaryConsistent === true), totalOnScreenDeleted: c1.reduce((s, r) => s + (r.onScreenBulletsAtLastVisibleFrame as number), 0), rows: c1 },
  };
}

const report: Record<string, unknown> = {
  generatedAt: new Date().toISOString(),
  note: 'Mirror 엔진 동일 함수(mirrorHitTest/frameClearance/mirrorRingBullets) 기반 오프라인 계측. 사람 체감·난이도 판정 대체 아님. 2.6px 격자 축 이동(대각 근사).',
  cases: {},
};
for (const key of ['impossible-1', 'impossible-2'] as const) {
  const t0 = Date.now();
  report.cases[key] = analyze(key);
  const c = report.cases[key] as unknown as { highRes1f: { officialFixedSafe16px4f: { pct: number; phaseVariantPct: Array<{ phase: number; fixedSafePct: number }> }; highResFixedSafe1f: { pctOfGrid: number } }; forcedDepartures: { count: number }; c1Contract: { units: number; allConsistent: boolean; totalOnScreenDeleted: number } };
  console.log(`· ${key}: official16(4f)=${c.highRes1f.officialFixedSafe16px4f.pct}% phases=${JSON.stringify(c.highRes1f.officialFixedSafe16px4f.phaseVariantPct.map((p) => p.fixedSafePct))} highRes1f=${c.highRes1f.highResFixedSafe1f.pctOfGrid}% forced=${c.forcedDepartures.count} c1=${c.c1Contract.units} consistent=${c.c1Contract.allConsistent} (${Date.now() - t0}ms)`);
}
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(report, null, 2));
console.log(`saved ${OUT}`);
