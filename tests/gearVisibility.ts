/**
 * Gear Knight 시인성(밀집도) 계측 헬퍼 (CMD-20261211-020).
 *
 * 목적: "기어 개체 수가 줄었다"가 아니라 **화면에서 기어를 구분할 수 있는가**를 수치로 비교한다.
 * 여기서 쓰는 기하·실루은 `gearKnightRender.ts`의 그리기 코드를 그대로 옮긴 근사다.
 * - 투척 기어: `drawThrownGear` → `gearToothPath(r, teeth, depth)`, 반지름 12·이빨 8·깊이 4
 * - 톱니 탄환: 같은 함수, 반지름 9·이빨 7·깊이 3
 * 실제 캔버스 렌더가 아니라 **오프스크린 실루엣 래스터**이므로 색·그라디언트·발광은 반영하지 않는다.
 * 즉 이 값들은 "실루엣이 겹쳐 한 덩어리로 보이는가"만 답한다(사람 체감 시인성의 증거가 아니다).
 */
import { ARENA } from '../src/game/types';

export interface VisibilityGear {
  x: number;
  y: number;
  /** 게임의 기어 반지름(투척 12, 톱니 탄환 9) */
  r: number;
}

/** `drawThrownGear`의 이빨 깊이: heavy(투척) 4, 톱니 3. */
export function toothDepth(r: number): number {
  return r > 10 ? 4 : 3;
}

/** 실루엣 바깥 반지름(중심에서 이빨 끝까지). */
export function silhouetteRadius(r: number): number {
  return r + toothDepth(r);
}

/** `gearToothPath`와 같은 비율의 이빨 폭(호 기준 반각). */
function toothHalfAngle(teeth: number): number {
  return (Math.PI * 2) / teeth * 0.13;
}

/**
 * 점이 기어 실루엣(원판 + 이빨) 안에 있는가.
 * 이빨 폴리곤은 사다리꼴이지만, 여기서는 이빨 중심각 ±tipHalf 안이면 끝 반지름까지 찬 것으로 본다
 * (면적을 아주 조금 크게 잡는 근사 — 밀집도를 과소평가하지 않는 쪽).
 */
export function pointInGear(px: number, py: number, g: VisibilityGear): boolean {
  const dx = px - g.x;
  const dy = py - g.y;
  const dist = Math.hypot(dx, dy);
  const outer = silhouetteRadius(g.r);
  if (dist > outer) return false;
  if (dist <= g.r) return true;
  const teeth = g.r > 10 ? 8 : 7;
  const step = (Math.PI * 2) / teeth;
  const half = toothHalfAngle(teeth);
  const angle = Math.atan2(dy, dx);
  for (let t = 0; t < teeth; t += 1) {
    let diff = angle - t * step;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    // 이빨 사다리꼴의 바깥 폭은 안쪽보다 좁다. 반지름에 따라 허용 각을 선형 보간한다.
    const t01 = Math.min(1, Math.max(0, (dist - g.r) / Math.max(0.001, toothDepth(g.r))));
    const allow = half * (1 - t01) + half * 0.55 * t01;
    if (Math.abs(diff) <= allow) return true;
  }
  return false;
}

export interface DenseMetrics {
  /** 화면에 그려진 기어 개체 수(투척 기어 + 톱니 탄환) */
  count: number;
  /** 가장 가까운 두 기어의 중심 거리(px). 1개 이하면 NaN */
  minCenterDist: number;
  /** 중심 거리 24px 미만 쌍 수(투척 기어 지름과 같은 기준) */
  pairsUnder24: number;
  /** 실루엣이 실제로 겹친 쌍 수(중심 거리 < r1+r2) */
  overlapPairs: number;
  /** 각 기어의 최근접 이웃 거리 평균(px) */
  meanNearest: number;
  /** 실루엣(이빨 끝 기준)이 닿은 쌍 수 — 화면에서 한 덩어리로 붙어 보이는 최소 조건 */
  silhouetteTouchPairs: number;
}

/** 한 프레임의 기어 배치 밀집도. */
export function denseMetrics(objs: readonly VisibilityGear[]): DenseMetrics {
  const n = objs.length;
  if (n === 0) {
    return { count: 0, minCenterDist: Number.NaN, pairsUnder24: 0, overlapPairs: 0, meanNearest: Number.NaN, silhouetteTouchPairs: 0 };
  }
  let minCenterDist = Number.POSITIVE_INFINITY;
  let pairsUnder24 = 0;
  let overlapPairs = 0;
  let silhouetteTouchPairs = 0;
  const nearest = new Array<number>(n).fill(Number.POSITIVE_INFINITY);
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      const d = Math.hypot(objs[i].x - objs[j].x, objs[i].y - objs[j].y);
      if (d < minCenterDist) minCenterDist = d;
      if (d < 24) pairsUnder24 += 1;
      if (d < objs[i].r + objs[j].r) overlapPairs += 1;
      if (d < silhouetteRadius(objs[i].r) + silhouetteRadius(objs[j].r)) silhouetteTouchPairs += 1;
      if (d < nearest[i]) nearest[i] = d;
      if (d < nearest[j]) nearest[j] = d;
    }
  }
  const meanNearest = n > 1 ? nearest.reduce((a, b) => a + b, 0) / n : Number.NaN;
  return { count: n, minCenterDist, pairsUnder24, overlapPairs, meanNearest, silhouetteTouchPairs };
}

export interface RasterResult {
  /** 실루엣이 덮은 경기장 면적 비율(%) */
  coveragePct: number;
  /** 8방향 연결 성분 수 = 화면에서 따로 보이는 덩어리 수 */
  blobs: number;
  /** 가장 큰 덩어리가 차지한 셀 수 */
  largestBlob: number;
  /** 가장 큰 덩어리에 포함된 기어 수(중심이 그 덩어리 위에 있는 기어) */
  gearsInLargestBlob: number;
  /** 기어 수 − 덩어리 수. 0보다 크면 여러 기어가 한 덩어리로 붙어 보인다 */
  mergedGears: number;
  /** 래스터를 그대로 돌려준다(이미지 출력용, 0=빈칸 1=기어) */
  grid: Uint8Array;
  cols: number;
  rows: number;
  step: number;
}

/**
 * 오프스크린 실루엣 래스터 + 연결 성분 분석.
 * `step`px 격자로 경기장 전체를 훑는다(기본 2px).
 */
export function rasterizeGears(objs: readonly VisibilityGear[], step = 2): RasterResult {
  const cols = Math.floor(ARENA.w / step);
  const rows = Math.floor(ARENA.h / step);
  const grid = new Uint8Array(cols * rows);
  let filled = 0;
  for (let j = 0; j < rows; j += 1) {
    const y = (j + 0.5) * step;
    for (let i = 0; i < cols; i += 1) {
      const x = (i + 0.5) * step;
      for (const g of objs) {
        // 빠른 배제
        const dx = x - g.x;
        const dy = y - g.y;
        if (Math.abs(dx) > silhouetteRadius(g.r) || Math.abs(dy) > silhouetteRadius(g.r)) continue;
        if (pointInGear(x, y, g)) {
          grid[j * cols + i] = 1;
          filled += 1;
          break;
        }
      }
    }
  }
  const seen = new Uint8Array(cols * rows);
  const blobId = new Int32Array(cols * rows).fill(-1);
  let blobs = 0;
  let largestBlob = 0;
  const stack: number[] = [];
  for (let k = 0; k < grid.length; k += 1) {
    if (!grid[k] || seen[k]) continue;
    blobs += 1;
    let size = 0;
    seen[k] = 1;
    blobId[k] = blobs - 1;
    stack.push(k);
    while (stack.length) {
      const cur = stack.pop() as number;
      size += 1;
      const ci = cur % cols;
      const cj = (cur - ci) / cols;
      for (let dj = -1; dj <= 1; dj += 1) {
        for (let di = -1; di <= 1; di += 1) {
          if (di === 0 && dj === 0) continue;
          const ni = ci + di;
          const nj = cj + dj;
          if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue;
          const nk = nj * cols + ni;
          if (grid[nk] && !seen[nk]) {
            seen[nk] = 1;
            blobId[nk] = blobs - 1;
            stack.push(nk);
          }
        }
      }
    }
    if (size > largestBlob) largestBlob = size;
  }
  // 가장 큰 덩어리 id
  let largestId = -1;
  let largestSize = -1;
  for (let b = 0; b < blobs; b += 1) {
    let size = 0;
    for (let k = 0; k < blobId.length; k += 1) if (blobId[k] === b) size += 1;
    if (size > largestSize) {
      largestSize = size;
      largestId = b;
    }
  }
  let gearsInLargestBlob = 0;
  for (const g of objs) {
    const ci = Math.min(cols - 1, Math.max(0, Math.floor(g.x / step)));
    const cj = Math.min(rows - 1, Math.max(0, Math.floor(g.y / step)));
    if (blobId[cj * cols + ci] === largestId && largestId >= 0) gearsInLargestBlob += 1;
  }
  const coveragePct = (filled / (cols * rows)) * 100;
  return {
    coveragePct,
    blobs,
    largestBlob,
    gearsInLargestBlob,
    mergedGears: Math.max(0, objs.length - blobs),
    grid,
    cols,
    rows,
    step,
  };
}
