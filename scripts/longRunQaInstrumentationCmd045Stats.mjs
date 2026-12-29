/**
 * CMD-20261225-045 P1/P2 — 장시간 QA 프레임 계측(후보 A): 온라인 누적 통계 + 고정 크기 링 버퍼.
 *
 * 이 파일은 두 곳에서 같은 코드로 쓰인다.
 *  1) 브라우저 하네스: installFrameStats.toString() 으로 페이지에 주입(addInitScript 문자열).
 *  2) 결정론적 통계 시험(scripts/longRunQaInstrumentationCmd045StatsTest.mjs): Node 에서 직접 호출.
 * 그래서 installFrameStats 는 바깥 스코프를 전혀 참조하지 않는 자기완결 함수여야 한다.
 *
 * 계약 요약 (CMD-037/042 기존 계약 유지):
 *  - 프레임 간격 = 연속된 실제 rAF 콜백 타임스탬프의 차이(ms). 첫 프레임은 간격 없음(frameCount 에는 포함).
 *  - 초과 임계 계약 `>`: over33 = dt > 33.4 · over50 = dt > 50 · over100 = dt > 100 (CMD-037 windowStats 와 동일).
 *  - 분위수 지수 계약: 정렬 오름차순 arr 에 대해 q(p) = arr[min(n-1, floor(n*p))] (CMD-037 windowStats 와 동일).
 *  - 전체 세션 누적 통계(프레임 수·경과 시간·초과 횟수·최대·히스토그램 분위수)는 링 버퍼가 덮어써도 초기화되지 않는다.
 *  - 최근 구간은 고정 크기 링 버퍼(3,600 간격 = 명목 60FPS 약 60초 분량, 실제 시간 기준 60초와 항상 같지는 않음).
 *  - 전체 세션 분위수는 고정 히스토그램 근사이며, 각 분위수마다 정확값이 반드시 들어 있는 [lo, hi] 구간을 함께 돌려준다.
 *      구간 폭: [0,100)ms 는 0.25ms · [100,500)ms 는 1ms · [500,2000)ms 는 5ms · [2000ms,∞) 는 hi = 관측 최대값(정확).
 *      즉 0.25ms 폭 구간에서 절대 오차 ≤ 0.25ms (16.67ms 기준 상대 ≤ 1.5%).
 *  - 일시정지·탭 숨김은 pauseEvents 로 따로 분리한다. 정지 중 프레임은 pausedFrames 로만 세고 간격 통계에서 제외,
 *    재개 직후 첫 프레임은 새 세그먼트의 시작으로 보아 경계 간격을 만들지 않는다.
 */

/** 후보 A 고정 메모리 사양(문서·검증 공용). installFrameStats 내부 상수와 같아야 한다(시험에서 대조). */
export const RQ_BOUNDED_SPEC = Object.freeze({
  ringSize: 3600,
  ringNominalFps: 60,
  ringNominalSeconds: 60,
  ringBytes: 3600 * 8,
  histBins: 1101,
  histBytes: 1101 * 4,
  histRegions: [
    { from: 0, to: 100, width: 0.25, bins: 400 },
    { from: 100, to: 500, width: 1, bins: 400 },
    { from: 500, to: 2000, width: 5, bins: 300 },
    { from: 2000, to: null, width: null, bins: 1 },
  ],
  thresholds: { over33: 33.4, over50: 50, over100: 100 },
  quantileIndexRule: 'arr[min(n-1, floor(n*p))]',
  maxQuantileAbsErrorMs: 0.25,
  maxEvents: 64,
});

/**
 * CMD-037 windowStats 와 같은 분위수 지수 계약을 그대로 옮긴 참조 구현(정렬된 배열).
 * @param {ArrayLike<number>} sortedAsc
 * @param {number} p
 */
export function legacyQuantile(sortedAsc, p) {
  const n = sortedAsc.length;
  if (!n) return null;
  return sortedAsc[Math.min(n - 1, Math.floor(n * p))];
}

/** CMD-037 windowStats 와 같은 계약으로 원자료 배열에서 참조 통계를 계산한다(시험용 정확값). */
export function referenceStatsFromIntervals(rawIntervals) {
  const arr = rawIntervals.slice().sort((a, b) => a - b);
  const n = arr.length;
  if (!n) {
    return { n: 0, fps: null, p50: null, p95: null, p99: null, maxMs: null, minMs: null, sumMs: 0, over33: 0, over50: 0, over100: 0 };
  }
  let sum = 0;
  let o33 = 0;
  let o50 = 0;
  let o100 = 0;
  for (let i = 0; i < n; i += 1) {
    const v = rawIntervals[i];
    sum += v;
    if (v > 33.4) o33 += 1;
    if (v > 50) o50 += 1;
    if (v > 100) o100 += 1;
  }
  return {
    n,
    fps: +(n / (sum / 1000)).toFixed(4),
    p50: legacyQuantile(arr, 0.5),
    p95: legacyQuantile(arr, 0.95),
    p99: legacyQuantile(arr, 0.99),
    maxMs: arr[n - 1],
    minMs: arr[0],
    sumMs: sum,
    over33: o33,
    over50: o50,
    over100: o100,
  };
}

/**
 * 자기완결 — 페이지에 toString() 으로 주입해도 그대로 동작해야 한다.
 * @param {any} scope window 또는 Node 시험용 가짜 scope(선택: performance.now)
 */
export function installFrameStats(scope) {
  const RING_SIZE = 3600;
  const H1_END = 100;
  const H1_W = 0.25;
  const H1_N = 400;
  const H2_END = 500;
  const H2_W = 1;
  const H2_N = 400;
  const H3_END = 2000;
  const H3_W = 5;
  const H3_N = 300;
  const HIST_N = H1_N + H2_N + H3_N + 1;
  const OVER_IDX = HIST_N - 1;
  const TH_OVER33 = 33.4;
  const TH_OVER50 = 50;
  const TH_OVER100 = 100;
  const MAX_EVENTS = 64;

  const ring = new Float64Array(RING_SIZE);
  const hist = new Uint32Array(HIST_N);

  const st = {
    sessionId: 0,
    startedAt: null,
    firstTs: null,
    lastTs: null,
    frameCount: 0,
    intervalCount: 0,
    pausedFrames: 0,
    invalidDeltas: 0,
    sumMs: 0,
    minMs: null,
    maxMs: null,
    over33: 0,
    over50: 0,
    over100: 0,
    ringWrite: 0,
    ringCount: 0,
    paused: false,
    pauseKind: null,
    pauseStartTs: null,
    pausedMs: 0,
    pauseCount: 0,
    pauseEvents: [],
  };

  function nowTs() {
    if (scope && scope.performance && typeof scope.performance.now === 'function') return scope.performance.now();
    return Date.now();
  }

  function binIndex(dt) {
    if (dt < H1_END) {
      let i = Math.floor(dt / H1_W);
      if (i < 0) i = 0;
      if (i >= H1_N) i = H1_N - 1;
      return i;
    }
    if (dt < H2_END) {
      let i = Math.floor((dt - H1_END) / H2_W);
      if (i < 0) i = 0;
      if (i >= H2_N) i = H2_N - 1;
      return H1_N + i;
    }
    if (dt < H3_END) {
      let i = Math.floor((dt - H2_END) / H3_W);
      if (i < 0) i = 0;
      if (i >= H3_N) i = H3_N - 1;
      return H1_N + H2_N + i;
    }
    return OVER_IDX;
  }

  function binRange(i) {
    if (i < H1_N) return [i * H1_W, (i + 1) * H1_W];
    if (i < H1_N + H2_N) {
      const j = i - H1_N;
      return [H1_END + j * H2_W, H1_END + (j + 1) * H2_W];
    }
    if (i < OVER_IDX) {
      const j = i - H1_N - H2_N;
      return [H2_END + j * H3_W, H2_END + (j + 1) * H3_W];
    }
    return [H3_END, null];
  }

  function reset(nextSessionId) {
    hist.fill(0);
    ring.fill(0);
    st.sessionId = nextSessionId === undefined ? st.sessionId + 1 : nextSessionId;
    st.startedAt = null;
    st.firstTs = null;
    st.lastTs = null;
    st.frameCount = 0;
    st.intervalCount = 0;
    st.pausedFrames = 0;
    st.invalidDeltas = 0;
    st.sumMs = 0;
    st.minMs = null;
    st.maxMs = null;
    st.over33 = 0;
    st.over50 = 0;
    st.over100 = 0;
    st.ringWrite = 0;
    st.ringCount = 0;
    st.paused = false;
    st.pauseKind = null;
    st.pauseStartTs = null;
    st.pausedMs = 0;
    st.pauseCount = 0;
    st.pauseEvents = [];
    return st.sessionId;
  }

  function onFrame(ts) {
    if (typeof ts !== 'number' || !Number.isFinite(ts)) return;
    if (st.startedAt === null) st.startedAt = ts;
    if (st.firstTs === null) {
      st.firstTs = ts;
      st.lastTs = ts;
      st.frameCount = 1;
      return;
    }
    if (st.lastTs === null) {
      // 재개 직후 첫 프레임 — 새 세그먼트의 시작(경계 간격 없음).
      st.lastTs = ts;
      st.frameCount += 1;
      return;
    }
    const dt = ts - st.lastTs;
    st.frameCount += 1;
    st.lastTs = ts;
    if (st.paused) {
      // 일시정지·숨김 중 프레임: 간격 통계에서 분리(별도 계수). 재개 후 경계도 pause 로 끊는다.
      st.pausedFrames += 1;
      return;
    }
    if (!(dt >= 0)) {
      st.invalidDeltas += 1;
      return;
    }
    st.intervalCount += 1;
    st.sumMs += dt;
    if (st.minMs === null || dt < st.minMs) st.minMs = dt;
    if (st.maxMs === null || dt > st.maxMs) st.maxMs = dt;
    if (dt > TH_OVER33) st.over33 += 1;
    if (dt > TH_OVER50) st.over50 += 1;
    if (dt > TH_OVER100) st.over100 += 1;
    hist[binIndex(dt)] += 1;
    ring[st.ringWrite] = dt;
    st.ringWrite = (st.ringWrite + 1) % RING_SIZE;
    if (st.ringCount < RING_SIZE) st.ringCount += 1;
  }

  function pause(kind, atTs) {
    if (st.paused) return false;
    st.paused = true;
    st.pauseKind = typeof kind === 'string' ? kind : 'manual';
    st.pauseStartTs = typeof atTs === 'number' && Number.isFinite(atTs) ? atTs : nowTs();
    return true;
  }

  function resume(atTs) {
    if (!st.paused) return false;
    const t = typeof atTs === 'number' && Number.isFinite(atTs) ? atTs : nowTs();
    const dur = Math.max(0, t - st.pauseStartTs);
    st.pausedMs += dur;
    st.pauseCount += 1;
    st.pauseEvents.push({ kind: st.pauseKind || 'manual', startMs: +st.pauseStartTs.toFixed(3), endMs: +t.toFixed(3), durationMs: +dur.toFixed(3) });
    if (st.pauseEvents.length > MAX_EVENTS) st.pauseEvents.shift();
    st.paused = false;
    st.pauseKind = null;
    st.pauseStartTs = null;
    // 재개 직후 첫 프레임은 새 세그먼트의 시작(경계 간격을 만들지 않는다).
    st.lastTs = null;
    return true;
  }

  function histQuantile(q, n) {
    if (!n || n <= 0) return null;
    const idx = Math.min(n - 1, Math.floor(n * q));
    let cum = 0;
    for (let i = 0; i < HIST_N; i += 1) {
      const c = hist[i];
      if (!c) continue;
      cum += c;
      if (cum > idx) {
        const r = binRange(i);
        const lo = r[0];
        const hi = r[1] === null ? st.maxMs : r[1];
        return {
          p: q,
          index: idx,
          bin: i,
          lo: +lo.toFixed(3),
          hi: +hi.toFixed(3),
          mid: +(((lo + hi) / 2)).toFixed(3),
          widthMs: +(hi - lo).toFixed(3),
        };
      }
    }
    return null;
  }

  function recentStats() {
    const n = st.ringCount;
    if (!n) return { count: 0, capacity: RING_SIZE, spanMs: 0, fps: null, p50: null, p95: null, p99: null, maxMs: null, minMs: null, over33: 0, over50: 0, over100: 0, longestRunOver33: 0, nominalSecondsAt60Fps: 0 };
    const start = (st.ringWrite - n + RING_SIZE) % RING_SIZE;
    const chrono = new Array(n);
    const sorted = new Array(n);
    let sum = 0;
    let mx = -Infinity;
    let mn = Infinity;
    let o33 = 0;
    let o50 = 0;
    let o100 = 0;
    let run = 0;
    let longestRun = 0;
    for (let i = 0; i < n; i += 1) {
      const v = ring[(start + i) % RING_SIZE];
      chrono[i] = v;
      sorted[i] = v;
      sum += v;
      if (v > mx) mx = v;
      if (v < mn) mn = v;
      if (v > TH_OVER33) { o33 += 1; run += 1; if (run > longestRun) longestRun = run; } else run = 0;
      if (v > TH_OVER50) o50 += 1;
      if (v > TH_OVER100) o100 += 1;
    }
    sorted.sort((a, b) => a - b);
    const q = (p) => sorted[Math.min(n - 1, Math.floor(n * p))];
    return {
      count: n,
      capacity: RING_SIZE,
      spanMs: +sum.toFixed(3),
      fps: +(n / (sum / 1000)).toFixed(2),
      p50: +q(0.5).toFixed(2),
      p95: +q(0.95).toFixed(2),
      p99: +q(0.99).toFixed(2),
      maxMs: +mx.toFixed(2),
      minMs: +mn.toFixed(2),
      over33: o33,
      over50: o50,
      over100: o100,
      longestRunOver33: longestRun,
      nominalSecondsAt60Fps: +(n / 60).toFixed(2),
    };
  }

  function snapshot() {
    const elapsedMs = st.firstTs !== null && st.lastTs !== null ? st.lastTs - st.firstTs : null;
    const activeElapsedMs = st.sumMs;
    const fpsTotal = st.intervalCount > 0 && st.sumMs > 0 ? st.intervalCount / (st.sumMs / 1000) : null;
    const fpsByFrames = elapsedMs !== null && elapsedMs > 0 ? st.frameCount / (elapsedMs / 1000) : null;
    return {
      sessionId: st.sessionId,
      frameCount: st.frameCount,
      intervalCount: st.intervalCount,
      pausedFrames: st.pausedFrames,
      invalidDeltas: st.invalidDeltas,
      firstTs: st.firstTs,
      lastTs: st.lastTs,
      elapsedMs: elapsedMs === null ? null : +elapsedMs.toFixed(3),
      activeElapsedMs: +activeElapsedMs.toFixed(3),
      pausedMs: +st.pausedMs.toFixed(3),
      pauseCount: st.pauseCount,
      pausedNow: st.paused,
      pauseEvents: st.pauseEvents.slice(),
      fpsTotal: fpsTotal === null ? null : +fpsTotal.toFixed(2),
      fpsTotalByFrameCount: fpsByFrames === null ? null : +fpsByFrames.toFixed(2),
      over33: st.over33,
      over50: st.over50,
      over100: st.over100,
      maxMs: st.maxMs === null ? null : +st.maxMs.toFixed(3),
      minMs: st.minMs === null ? null : +st.minMs.toFixed(3),
      meanMs: st.intervalCount ? +(st.sumMs / st.intervalCount).toFixed(3) : null,
      totalQuantiles: {
        p50: histQuantile(0.5, st.intervalCount),
        p95: histQuantile(0.95, st.intervalCount),
        p99: histQuantile(0.99, st.intervalCount),
      },
      ring: { capacity: RING_SIZE, count: st.ringCount, writeIndex: st.ringWrite },
      recent: recentStats(),
      memory: {
        ringBytes: ring.byteLength,
        histBytes: hist.byteLength,
        totalBytes: ring.byteLength + hist.byteLength,
        fixed: true,
        framesArrayLength: null,
      },
      spec: {
        ringSize: RING_SIZE,
        ringNominalSecondsAt60Fps: RING_SIZE / 60,
        histBins: HIST_N,
        thresholds: { over33: TH_OVER33, over50: TH_OVER50, over100: TH_OVER100 },
        histRegions: [
          { from: 0, to: H1_END, width: H1_W, bins: H1_N },
          { from: H1_END, to: H2_END, width: H2_W, bins: H2_N },
          { from: H2_END, to: H3_END, width: H3_W, bins: H3_N },
          { from: H3_END, to: null, width: null, bins: 1 },
        ],
        quantileIndexRule: 'arr[min(n-1, floor(n*p))]',
        maxQuantileAbsErrorMs: 0.25,
      },
      pauseEventsTotal: st.pauseCount,
    };
  }

  return {
    onFrame,
    feed: onFrame,
    pause,
    resume,
    reset,
    snapshot,
    recentStats,
    histQuantile: () => ({
      p50: histQuantile(0.5, st.intervalCount),
      p95: histQuantile(0.95, st.intervalCount),
      p99: histQuantile(0.99, st.intervalCount),
    }),
    /** 고정 메모리 계약 확인용(눈금: 바이트). */
    memoryBytes: () => ring.byteLength + hist.byteLength,
    rawState: () => ({ ring, hist, ringCount: st.ringCount, ringWrite: st.ringWrite, intervalCount: st.intervalCount }),
    _state: st,
  };
}
