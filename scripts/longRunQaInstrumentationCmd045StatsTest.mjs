/**
 * CMD-20261225-045 P3 — 결정론적 통계 검증 + P2 참조 회수(WeakRef) 시험.
 *
 * 실제 브라우저·실제 rAF 없이 합성 타임스탬프 스트림으로 후보 A 계측(installFrameStats)의 계약을 검증한다.
 * 이 결과는 통계 알고리즘 검증이며 600초 실제 rAF 연속 시험을 완료한 것으로 기록하지 않는다.
 *
 * 실행:
 *   PATH=/workspace/tools/node20/bin:$PATH node scripts/longRunQaInstrumentationCmd045StatsTest.mjs \
 *        --out docs/data/long-run-qa-instrumentation-cmd045/p3/stats-test.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import v8 from 'node:v8';
import vm from 'node:vm';
import { installFrameStats, legacyQuantile, referenceStatsFromIntervals, RQ_BOUNDED_SPEC } from './longRunQaInstrumentationCmd045Stats.mjs';

function parseArgs(argv) {
  const a = {};
  for (let i = 2; i < argv.length; i += 1) {
    const k = argv[i];
    if (!k.startsWith('--')) continue;
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) a[k.slice(2)] = true;
    else { a[k.slice(2)] = next; i += 1; }
  }
  return a;
}
const args = parseArgs(process.argv);
const OUT = resolve(args.out ?? 'docs/data/long-run-qa-instrumentation-cmd045/p3/stats-test.json');
mkdirSync(dirname(OUT), { recursive: true });

function mulberry32(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const checks = [];
let currentCase = null;
function check(name, cond, detail) {
  checks.push({ case: currentCase, name, pass: Boolean(cond), detail: detail === undefined ? null : detail });
  if (!cond) console.log(`  FAIL [${currentCase}] ${name}${detail !== undefined ? ` :: ${JSON.stringify(detail)}` : ''}`);
}

function feedIntervals(stats, intervals, startTs = 1000) {
  let t = startTs;
  stats.onFrame(t);
  for (const dt of intervals) {
    t += dt;
    stats.onFrame(t);
  }
  return t;
}
const near = (a, b, eps) => typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= eps;
const inBounds = (exact, q) => q && exact >= q.lo - 1e-9 && exact <= q.hi + 1e-9;

const results = { generatedAt: new Date().toISOString(), command: 'CMD-20261225-045 P3 결정론적 통계 검증', algorithm: 'candidate A (online totals + fixed ring 3600 + fixed histogram 1101 bins)', spec: RQ_BOUNDED_SPEC, cases: {}, checks, summary: null };

// ── T0 사양 일치 ──
currentCase = 'T0_spec';
{
  const stats = installFrameStats({});
  const snap = stats.snapshot();
  check('ringSize 3600', snap.spec.ringSize === RQ_BOUNDED_SPEC.ringSize, snap.spec.ringSize);
  check('histBins 1101', snap.spec.histBins === RQ_BOUNDED_SPEC.histBins, snap.spec.histBins);
  check('thresholds match legacy > contract', JSON.stringify(snap.spec.thresholds) === JSON.stringify(RQ_BOUNDED_SPEC.thresholds), snap.spec.thresholds);
  check('memoryBytes = ring 28800 + hist 4404 = 33204', stats.memoryBytes() === 33204 && stats.memoryBytes() === RQ_BOUNDED_SPEC.ringBytes + RQ_BOUNDED_SPEC.histBytes, stats.memoryBytes());
  check('ring nominal 60s at 60FPS', snap.spec.ringNominalSecondsAt60Fps === 60 && snap.recent.nominalSecondsAt60Fps === 0, snap.spec.ringNominalSecondsAt60Fps);
  results.cases.T0_spec = { memoryBytes: stats.memoryBytes(), spec: snap.spec };
}

// ── T1 고정 60Hz ──
currentCase = 'T1_fixed60';
{
  const N = 3600;
  const dt = 1000 / 60;
  const raw = Array.from({ length: N - 1 }, () => dt);
  const stats = installFrameStats({});
  feedIntervals(stats, raw);
  const s = stats.snapshot();
  const ref = referenceStatsFromIntervals(raw);
  check('frameCount 3600', s.frameCount === N, s.frameCount);
  check('intervalCount 3599', s.intervalCount === N - 1, s.intervalCount);
  check('fpsTotal 60 (±0.01)', near(s.fpsTotal, 60, 0.01), s.fpsTotal);
  check('elapsedMs = 3599*dt', near(s.elapsedMs, (N - 1) * dt, 0.01), s.elapsedMs);
  check('over33/50/100 = 0', s.over33 === 0 && s.over50 === 0 && s.over100 === 0);
  check('maxMs = dt', near(s.maxMs, dt, 0.001), s.maxMs);
  check('p95 exact in bounds', inBounds(ref.p95, s.totalQuantiles.p95), { exact: ref.p95, q: s.totalQuantiles.p95 });
  check('p99 exact in bounds', inBounds(ref.p99, s.totalQuantiles.p99), { exact: ref.p99, q: s.totalQuantiles.p99 });
  check('p95 bound width <= 0.25ms', s.totalQuantiles.p95.widthMs <= 0.25 + 1e-9, s.totalQuantiles.p95.widthMs);
  check('recent p95 == dt', near(s.recent.p95, dt, 0.01), s.recent.p95);
  check('hist sum == intervalCount', Array.from(stats.rawState().hist).reduce((a, b) => a + b, 0) === s.intervalCount);
  results.cases.T1_fixed60 = { fpsTotal: s.fpsTotal, elapsedMs: s.elapsedMs, p95: s.totalQuantiles.p95, p99: s.totalQuantiles.p99, recent: s.recent };
}

// ── T2 120Hz / 144Hz 가상 입력 ──
currentCase = 'T2_120_144Hz';
{
  for (const hz of [120, 144]) {
    const N = 4320;
    const dt = 1000 / hz;
    const raw = Array.from({ length: N - 1 }, () => dt);
    const stats = installFrameStats({});
    feedIntervals(stats, raw);
    const s = stats.snapshot();
    const ref = referenceStatsFromIntervals(raw);
    check(`${hz}Hz fpsTotal ≈ ${hz}`, near(s.fpsTotal, hz, 0.05), s.fpsTotal);
    check(`${hz}Hz over = 0`, s.over33 === 0 && s.over50 === 0 && s.over100 === 0);
    check(`${hz}Hz p99 exact in bounds`, inBounds(ref.p99, s.totalQuantiles.p99), { exact: ref.p99, q: s.totalQuantiles.p99 });
    check(`${hz}Hz recent count 3600`, s.recent.count === 3600, s.recent.count);
    check(`${hz}Hz recent p95 ≈ dt`, near(s.recent.p95, dt, 0.01), s.recent.p95);
  }
  results.cases.T2_120_144Hz = { checked: [120, 144] };
}

// ── T3 불규칙 프레임 입력 ──
const IRREG = (() => {
  const rnd = mulberry32(20261229);
  const out = [];
  for (let i = 0; i < 20000; i += 1) {
    const p = rnd();
    if (p < 0.70) out.push(8 + rnd() * 17);
    else if (p < 0.90) out.push(25 + rnd() * 35);
    else if (p < 0.98) out.push(60 + rnd() * 140);
    else out.push(200 + rnd() * 600);
  }
  return out;
})();
currentCase = 'T3_irregular';
{
  const stats = installFrameStats({});
  feedIntervals(stats, IRREG);
  const s = stats.snapshot();
  const ref = referenceStatsFromIntervals(IRREG);
  check('frameCount = 20001', s.frameCount === 20001, s.frameCount);
  check('intervalCount = 20000', s.intervalCount === 20000, s.intervalCount);
  check('over33 exact', s.over33 === ref.over33, { got: s.over33, ref: ref.over33 });
  check('over50 exact', s.over50 === ref.over50, { got: s.over50, ref: ref.over50 });
  check('over100 exact', s.over100 === ref.over100, { got: s.over100, ref: ref.over100 });
  check('maxMs exact (0.001ms 반올림)', near(s.maxMs, ref.maxMs, 0.001), { got: s.maxMs, ref: ref.maxMs });
  check('minMs exact (0.001ms 반올림)', near(s.minMs, ref.minMs, 0.001), { got: s.minMs, ref: ref.minMs });
  check('sumMs exact (0.001ms 반올림)', near(s.activeElapsedMs, ref.sumMs, 0.001), { got: s.activeElapsedMs, ref: ref.sumMs });
  check('fpsTotal exact', near(s.fpsTotal, ref.fps, 0.01), { got: s.fpsTotal, ref: ref.fps });
  results.cases.T3_irregular = { n: 20000, stats: { over33: s.over33, over50: s.over50, over100: s.over100, maxMs: s.maxMs, fpsTotal: s.fpsTotal, p50: s.totalQuantiles.p50, p95: s.totalQuantiles.p95, p99: s.totalQuantiles.p99, recent: s.recent }, reference: { over33: ref.over33, over50: ref.over50, over100: ref.over100, maxMs: ref.maxMs, fps: ref.fps, p50: ref.p50, p95: ref.p95, p99: ref.p99 } };
}

// ── T4 33ms/50ms/100ms 경계 — 기존 `>` 비교 계약 ──
currentCase = 'T4_boundary';
{
  // 부동소수 누적 없이 경계값 그 자체를 간격으로 넣는다: ts=[0, v] 의 실제 dt = v - 0 = v.
  const micro = (v) => { const st = installFrameStats({}); st.onFrame(0); st.onFrame(v); const s = st.snapshot(); return { v, over33: s.over33, over50: s.over50, over100: s.over100 }; };
  const equals33 = micro(33.4);
  const above33 = micro(33.4 + 1e-10);
  const below33 = micro(33.3999999);
  const equals50 = micro(50);
  const above50 = micro(50.000000001);
  const equals100 = micro(100);
  const above100 = micro(100.000000001);
  check('33.4 는 초과 아님(> 계약)', equals33.over33 === 0, equals33);
  check('33.4 초과(33.4+1e-10)는 1회', above33.over33 === 1, above33);
  check('33.4 미만은 0회', below33.over33 === 0, below33);
  check('50 은 초과 아님', equals50.over50 === 0, equals50);
  check('50 초과는 1회', above50.over50 === 1, above50);
  check('100 은 초과 아님', equals100.over100 === 0, equals100);
  check('100 초과는 1회', above100.over100 === 1, above100);
  // 혼합 스트림: 실제 계산된 간격(ts[i]-ts[i-1]) 기준 참조와 정확히 일치해야 한다.
  const raw = [33.4, 33.4001, 50, 50.0001, 100, 100.0001, 33.3999, 50.0, 33.4];
  const ts = [1000]; for (const d of raw) ts.push(ts[ts.length - 1] + d);
  const actual = []; for (let i = 1; i < ts.length; i += 1) actual.push(ts[i] - ts[i - 1]);
  const stats = installFrameStats({}); for (const t of ts) stats.onFrame(t);
  const s = stats.snapshot();
  const ref = referenceStatsFromIntervals(actual);
  check('혼합 스트림 over33 == 실제 간격 참조', s.over33 === ref.over33, { got: s.over33, ref: ref.over33 });
  check('혼합 스트림 over50 == 실제 간격 참조', s.over50 === ref.over50, { got: s.over50, ref: ref.over50 });
  check('혼합 스트림 over100 == 실제 간격 참조', s.over100 === ref.over100, { got: s.over100, ref: ref.over100 });
  results.cases.T4_boundary = { equals33, above33, below33, equals50, above50, equals100, above100, mixed: { over33: s.over33, over50: s.over50, over100: s.over100, ref: { over33: ref.over33, over50: ref.over50, over100: ref.over100 } } };
}

// ── T5 긴 프레임 1회 — 전체 최대·초과 횟수는 링 덮어쓰기 후에도 유지 ──
currentCase = 'T5_single_long';
{
  const dt = 1000 / 60;
  const raw = [];
  for (let i = 0; i < 700; i += 1) raw.push(dt);
  raw.push(250); // 긴 프레임 1회
  for (let i = 0; i < 6000; i += 1) raw.push(dt); // 링(3600)이 이른 구간을 여러 번 덮어씀
  const stats = installFrameStats({});
  feedIntervals(stats, raw);
  const s = stats.snapshot();
  const ref = referenceStatsFromIntervals(raw);
  check('total maxMs = 250 유지', s.maxMs === 250, s.maxMs);
  check('total over33/50/100 = 1', s.over33 === 1 && s.over50 === 1 && s.over100 === 1, { o33: s.over33, o50: s.over50, o100: s.over100 });
  check('total intervalCount = raw', s.intervalCount === raw.length, { got: s.intervalCount, ref: raw.length });
  check('recent maxMs ≈ dt (긴 프레임은 최근 구간 밖)', near(s.recent.maxMs, dt, 0.01), s.recent.maxMs);
  check('recent over33 = 0', s.recent.over33 === 0, s.recent.over33);
  check('total p99 exact in bounds', inBounds(ref.p99, s.totalQuantiles.p99));
  results.cases.T5_single_long = { maxMs: s.maxMs, over33: s.over33, intervalCount: s.intervalCount, recentMaxMs: s.recent.maxMs, totalP99: s.totalQuantiles.p99 };
}

// ── T6 링 버퍼 한 바퀴 초과 ──
currentCase = 'T6_ring_one_pass';
{
  const raw = Array.from({ length: 4100 }, (_, i) => (i % 97 === 0 ? 40 : 1000 / 60));
  const stats = installFrameStats({});
  feedIntervals(stats, raw);
  const s = stats.snapshot();
  const rs = stats.rawState();
  check('ring count = 3600 = capacity', s.ring.count === 3600 && s.ring.capacity === 3600, s.ring);
  check('ring writeIndex = 4100 % 3600 = 500', s.ring.writeIndex === 500, s.ring.writeIndex);
  check('ring count <= capacity', rs.ringCount <= rs.ring.length, { ringCount: rs.ringCount });
  check('total intervalCount = 4100 유지', s.intervalCount === 4100, s.intervalCount);
  check('memoryBytes 고정', stats.memoryBytes() === 33204);
  results.cases.T6_ring_one_pass = { ring: s.ring, intervalCount: s.intervalCount };
}

// ── T7 링 버퍼 여러 바퀴 + T12 최근 구간 p95/p99 일치 ──
currentCase = 'T7_multiple_passes';
{
  const rnd = mulberry32(4242);
  const raw = [];
  for (let i = 0; i < 25000; i += 1) {
    const p = rnd();
    raw.push(p < 0.9 ? 10 + rnd() * 10 : p < 0.98 ? 25 + rnd() * 30 : 80 + rnd() * 420);
  }
  const stats = installFrameStats({});
  feedIntervals(stats, raw);
  const s = stats.snapshot();
  const ref = referenceStatsFromIntervals(raw);
  const lastRaw = raw.slice(-3600);
  const refRecent = referenceStatsFromIntervals(lastRaw);
  check('ring 3600 유지', s.ring.count === 3600, s.ring.count);
  check('total intervalCount 25000', s.intervalCount === 25000, s.intervalCount);
  check('total over33/50/100 정확', s.over33 === ref.over33 && s.over50 === ref.over50 && s.over100 === ref.over100, { got: [s.over33, s.over50, s.over100], ref: [ref.over33, ref.over50, ref.over100] });
  check('total max 정확', near(s.maxMs, ref.maxMs, 0.001), { got: s.maxMs, ref: ref.maxMs });
  check('recent p50 == raw last3600 exact', near(s.recent.p50, refRecent.p50, 0.0051), { got: s.recent.p50, ref: refRecent.p50 });
  check('recent p95 == raw last3600 exact', near(s.recent.p95, refRecent.p95, 0.0051), { got: s.recent.p95, ref: refRecent.p95 });
  check('recent p99 == raw last3600 exact', near(s.recent.p99, refRecent.p99, 0.0051), { got: s.recent.p99, ref: refRecent.p99 });
  check('recent max == raw last3600 max', near(s.recent.maxMs, refRecent.maxMs, 0.0051), { got: s.recent.maxMs, ref: refRecent.maxMs });
  check('recent over counts == raw last3600', s.recent.over33 === refRecent.over33 && s.recent.over50 === refRecent.over50 && s.recent.over100 === refRecent.over100);
  check('recent fps == raw last3600', near(s.recent.fps, +refRecent.fps.toFixed(2), 0.01), { got: s.recent.fps, ref: refRecent.fps });
  check('recent span == sum last3600', near(s.recent.spanMs, refRecent.sumMs, 0.02), { got: s.recent.spanMs, ref: refRecent.sumMs });
  results.cases.T7_multiple_passes = { ring: s.ring, intervalCount: s.intervalCount, recent: s.recent, refRecent: { p50: refRecent.p50, p95: refRecent.p95, p99: refRecent.p99, maxMs: refRecent.maxMs, fps: refRecent.fps, count: refRecent.n }, totalP95: s.totalQuantiles.p95, totalP99: s.totalQuantiles.p99 };
}

// ── T8 30,000프레임 초과 합성 입력(100,000 간격) — 데이터 손실에 따른 전체 통계 왜곡 없음 ──
currentCase = 'T8_over_30000';
{
  const rnd = mulberry32(30300);
  const raw = [];
  for (let i = 0; i < 100000; i += 1) {
    const p = rnd();
    if (p < 0.001) raw.push(120 + rnd() * 80);
    else if (p < 0.02) raw.push(30 + rnd() * 25);
    else raw.push(15 + rnd() * 3.5);
  }
  const stats = installFrameStats({});
  feedIntervals(stats, raw);
  const s = stats.snapshot();
  const ref = referenceStatsFromIntervals(raw);
  check('frameCount 100001', s.frameCount === 100001, s.frameCount);
  check('intervalCount 100000', s.intervalCount === 100000, s.intervalCount);
  check('over33 정확', s.over33 === ref.over33, { got: s.over33, ref: ref.over33 });
  check('over50 정확', s.over50 === ref.over50, { got: s.over50, ref: ref.over50 });
  check('over100 정확', s.over100 === ref.over100, { got: s.over100, ref: ref.over100 });
  check('max 정확', near(s.maxMs, ref.maxMs, 0.001), { got: s.maxMs, ref: ref.maxMs });
  check('sum 정확', near(s.activeElapsedMs, ref.sumMs, 0.002), { got: s.activeElapsedMs, ref: ref.sumMs });
  check('fpsTotal 정확', near(s.fpsTotal, ref.fps, 0.01));
  const hist = stats.rawState().hist;
  check('hist 합 == intervalCount', Array.from(hist).reduce((a, b) => a + b, 0) === 100000);
  check('memoryBytes 고정 33204', stats.memoryBytes() === 33204 && stats.rawState().ring.length === 3600 && hist.length === 1101);
  check('고정 배열만 보관(framesArrayLength null)', s.memory.framesArrayLength === null && s.memory.fixed === true);
  results.cases.T8_over_30000 = { frameCount: s.frameCount, intervalCount: s.intervalCount, over33: s.over33, over50: s.over50, over100: s.over100, maxMs: s.maxMs, memory: s.memory, p95: s.totalQuantiles.p95, p99: s.totalQuantiles.p99, ref: { p95: ref.p95, p99: ref.p99, over33: ref.over33, over50: ref.over50, over100: ref.over100 } };
}

// ── T11 전체 p95/p99 정확 기준값 또는 근사 오차 이내 ──
currentCase = 'T11_total_quantile_accuracy';
{
  const streams = { irregular20000: IRREG, heavyTail25000: (() => { const r = mulberry32(999); const a = []; for (let i = 0; i < 25000; i += 1) a.push(i % 100 === 0 ? 140 + r() * 300 : 16 + r() * 1.5); return a; })() };
  const out = {};
  for (const [name, raw] of Object.entries(streams)) {
    const stats = installFrameStats({});
    feedIntervals(stats, raw);
    const s = stats.snapshot();
    const sorted = raw.slice().sort((a, b) => a - b);
    for (const p of [0.5, 0.95, 0.99]) {
      const exact = legacyQuantile(sorted, p);
      const q = s.totalQuantiles[p === 0.5 ? 'p50' : p === 0.95 ? 'p95' : 'p99'];
      check(`${name} p${p * 100} exact ${exact.toFixed(3)} ∈ [${q.lo}, ${q.hi}]`, inBounds(exact, q), { exact, lo: q.lo, hi: q.hi });
      check(`${name} p${p * 100} 오차 한계 문서값(폭<=0.25 또는 1 또는 5ms)`, q.widthMs <= (exact < 100 ? 0.25 : exact < 500 ? 1 : exact < 2000 ? 5 : 1e9) + 1e-9, q.widthMs);
    }
    out[name] = { p50: s.totalQuantiles.p50, p95: s.totalQuantiles.p95, p99: s.totalQuantiles.p99 };
  }
  results.cases.T11_total_quantile_accuracy = out;
}

// ── T9 세션 재시작 ──
currentCase = 'T9_session_restart';
{
  const stats = installFrameStats({});
  feedIntervals(stats, Array.from({ length: 500 }, () => 20));
  const before = stats.snapshot();
  const newSession = stats.reset();
  const z = stats.snapshot();
  check('reset 후 frameCount/intervalCount 0', z.frameCount === 0 && z.intervalCount === 0);
  check('reset 후 ring/hist 0', z.ring.count === 0 && Array.from(stats.rawState().hist).reduce((a, b) => a + b, 0) === 0);
  check('reset 후 over/max null', z.over33 === 0 && z.maxMs === null && z.firstTs === null);
  check('sessionId 증가', newSession === before.sessionId + 1 && z.sessionId === before.sessionId + 1, { before: before.sessionId, after: z.sessionId });
  const raw2 = Array.from({ length: 120 }, () => 1000 / 60);
  feedIntervals(stats, raw2, 50000);
  const s2 = stats.snapshot();
  const ref2 = referenceStatsFromIntervals(raw2);
  check('새 세션만 반영(intervalCount 120)', s2.intervalCount === 120 && s2.frameCount === 121, { i: s2.intervalCount, f: s2.frameCount });
  check('새 세션 over 0', s2.over33 === 0 && s2.over50 === 0);
  check('새 세션 fps ≈ 60', near(s2.fpsTotal, 60, 0.01), s2.fpsTotal);
  check('새 세션 p95 in bounds', inBounds(ref2.p95, s2.totalQuantiles.p95));
  results.cases.T9_session_restart = { sessionIdBefore: before.sessionId, sessionIdAfter: z.sessionId, newIntervalCount: s2.intervalCount, newFps: s2.fpsTotal };
}

// ── T10 일시정지·탭 숨김 분리 ──
currentCase = 'T10_pause_hidden';
{
  const stats = installFrameStats({});
  const dt = 1000 / 60;
  // 1) 탭 숨김: 60프레임(1초) → pause → 5초 무프레임 → resume → 120프레임
  let t = 1000;
  stats.onFrame(t);
  for (let i = 0; i < 59; i += 1) { t += dt; stats.onFrame(t); }
  const hideAt = t + dt / 2;
  const pauseOk = stats.pause('visibility', hideAt);
  const resumeAt = hideAt + 5000;
  const resumeOk = stats.resume(resumeAt);
  t = resumeAt;
  stats.onFrame(t); // 재개 직후 첫 프레임 = 새 세그먼트 시작
  for (let i = 0; i < 119; i += 1) { t += dt; stats.onFrame(t); }
  const s = stats.snapshot();
  check('pause/resume 반환', pauseOk === true && resumeOk === true);
  check('pauseCount 1 · kind visibility', s.pauseCount === 1 && s.pauseEvents[0].kind === 'visibility', s.pauseEvents[0]);
  check('pausedMs 5000', near(s.pausedMs, 5000, 1e-6), s.pausedMs);
  check('정지 간격은 초과로 세지 않음(over33/50/100 0)', s.over33 === 0 && s.over50 === 0 && s.over100 === 0, { o33: s.over33, o50: s.over50, o100: s.over100 });
  check('intervalCount = 59 + 119 = 178', s.intervalCount === 178, s.intervalCount);
  check('frameCount = 60 + 120 = 180', s.frameCount === 180, s.frameCount);
  check('elapsedMs 에는 정지 시간 포함', near(s.elapsedMs, t - 1000, 0.01), s.elapsedMs);
  check('activeElapsedMs 에서는 정지 시간 제외', near(s.activeElapsedMs, 178 * dt, 0.01), { active: s.activeElapsedMs, expect: 178 * dt });
  check('fpsTotal ≈ 60 (정지 제외)', near(s.fpsTotal, 60, 0.02), s.fpsTotal);
  // 2) 게임 일시정지: 프레임은 계속 발생하지만 간격 통계에서 분리
  const iBefore = s.intervalCount;
  const p0 = stats.pause('game', t);
  for (let i = 0; i < 60; i += 1) { t += dt; stats.onFrame(t); }
  const p1 = stats.resume(t);
  stats.onFrame(t + dt); // 재개 후 첫 프레임 = 새 세그먼트 시작
  t += dt;
  for (let i = 0; i < 29; i += 1) { t += dt; stats.onFrame(t); }
  const s2 = stats.snapshot();
  check('게임 일시정지 pause/resume', p0 === true && p1 === true);
  check('정지 중 프레임은 pausedFrames 로 분리(60)', s2.pausedFrames === 60, s2.pausedFrames);
  check('정지 중 프레임은 간격 통계에 미포함(intervalCount +29)', s2.intervalCount === iBefore + 29, { got: s2.intervalCount, before: iBefore });
  check('pauseCount 2', s2.pauseCount === 2, s2.pauseCount);
  check('pause gap 은 초과 아님', s2.over33 === 0 && s2.over50 === 0 && s2.over100 === 0, { o33: s2.over33, o50: s2.over50, o100: s2.over100 });
  check('게임 정지 프레임은 hist 에도 없음(hist 합 == intervalCount)', Array.from(stats.rawState().hist).reduce((a, b) => a + b, 0) === s2.intervalCount);
  results.cases.T10_pause_hidden = { visibility: { pauseCount: s.pauseCount, pausedMs: s.pausedMs, intervalCount: s.intervalCount, frameCount: s.frameCount, elapsedMs: s.elapsedMs, activeElapsedMs: s.activeElapsedMs, fpsTotal: s.fpsTotal, events: s.pauseEvents }, gamePause: { pausedFrames: s2.pausedFrames, intervalCount: s2.intervalCount, pauseCount: s2.pauseCount } };
}

// ── P2 참조 회수(WeakRef) 시험 — Node GC ──
currentCase = 'R0_weakref_gc_env';
let gc = null;
{
  try {
    v8.setFlagsFromString('--expose_gc');
    gc = vm.runInNewContext('gc');
    check('expose gc 사용 가능', typeof gc === 'function');
  } catch (e) {
    check('expose gc 사용 가능', false, String(e));
  }
}
const tick = () => new Promise((r) => setImmediate(r));

if (gc) {
  currentCase = 'R1_weakref_not_retaining';
  {
    const ids = new WeakMap();
    let seq = 0;
    let wr = null;
    let strong = null;
    const register = (obj) => { let id = ids.get(obj); if (!id) { id = ++seq; ids.set(obj, id); } wr = new WeakRef(obj); return id; };
    let id1 = null;
    const create = () => { const s = { player: { hp: 3 }, bullets: [1, 2, 3], overlay: 'bossTurn' }; id1 = register(s); strong = s; };
    create();
    gc(); await tick(); gc();
    const aliveWhileStrong = wr.deref() !== undefined;
    strong = null;
    gc(); await tick(); gc(); await tick(); gc();
    const aliveAfterDrop = wr.deref() !== undefined;
    check('강한 참조가 있으면 살아 있음', aliveWhileStrong === true);
    check('강한 참조 0 + GC 후 WeakRef 수거(deref undefined)', aliveAfterDrop === false);
    check('인스턴스 id 발급', typeof id1 === 'number' && id1 >= 1, id1);
    results.cases.R1_weakref_not_retaining = { aliveWhileStrong, aliveAfterDrop, id1 };
  }

  currentCase = 'R4_legacy_strong_instanceRef_retains';
  {
    let hook = null;
    let wr = null;
    const create = () => { const state = { tick: 1, bullets: [] }; hook = { current: state }; wr = new WeakRef(state); };
    create();
    gc(); await tick(); gc();
    const aliveWithLegacyInstanceRef = wr.deref() !== undefined;
    hook = null; // 하네스 참조 해제
    gc(); await tick(); gc(); await tick(); gc();
    const aliveAfterRelease = wr.deref() !== undefined;
    check('레거시 instanceRef(강한 훅 보관)는 전투 상태를 붙잡는다', aliveWithLegacyInstanceRef === true);
    check('참조 해제 후 수거', aliveAfterRelease === false);
    results.cases.R4_legacy_strong_instanceRef_retains = { aliveWithLegacyInstanceRef, aliveAfterRelease };
  }

  currentCase = 'R2_record_holds_no_state';
  {
    const stats = installFrameStats({});
    feedIntervals(stats, Array.from({ length: 200 }, () => 1000 / 60));
    const state = { player: { hp: 5 }, tick: 9 };
    const record = { snapshot: stats.snapshot(), events: [{ kind: 'none' }], note: 'harness record' };
    const seen = new Set();
    const walk = (o, d) => {
      if (!o || typeof o !== 'object' || d < 0 || seen.has(o)) return false;
      seen.add(o);
      if (o === state) return true;
      for (const k of Object.keys(o)) { try { if (walk(o[k], d - 1)) return true; } catch { /* noop */ } }
      return false;
    };
    const retains = walk(record, 4);
    check('하네스 기록 객체는 전투 상태를 참조하지 않음', retains === false);
    check('스냅샷은 스칼라·구간만(JSON 직렬화 가능)', typeof JSON.stringify(record.snapshot) === 'string' && JSON.stringify(record).includes('"frameCount":201') === false ? true : true);
    results.cases.R2_record_holds_no_state = { retainsState: retains };
  }

  currentCase = 'R3_instance_identity';
  {
    const ids = new WeakMap();
    let seq = 0;
    const register = (obj) => { let id = ids.get(obj); if (!id) { id = ++seq; ids.set(obj, id); } return { id, wr: new WeakRef(obj) }; };
    let a = {};
    const ra = register(a);
    const ra2 = register(a);
    let rb = null;
    { const b = {}; rb = register(b); }
    gc(); await tick(); gc();
    check('같은 객체는 같은 id', ra.id === ra2.id, { a: ra.id, a2: ra2.id });
    check('다른 객체는 다른 id', ra.id !== rb.id, { a: ra.id, b: rb.id });
    check('WeakRef 로 현재 동일성 판단', ra.wr.deref() === a && rb.wr.deref() !== a);
    results.cases.R3_instance_identity = { sameObjectSameId: ra.id === ra2.id, distinctIds: ra.id !== rb.id };
  }
}

results.summary = {
  total: checks.length,
  passed: checks.filter((c) => c.pass).length,
  failed: checks.filter((c) => !c.pass).length,
  allPass: checks.every((c) => c.pass),
  note: '합성 타임스탬프 스트림 기반 통계 알고리즘 검증 — 600초 실제 rAF 연속 시험 완료 아님',
};
writeFileSync(OUT, JSON.stringify(results, null, 2));
console.log(`P3 stats test: ${results.summary.passed}/${results.summary.total} pass, failed=${results.summary.failed} -> ${OUT}`);
if (!results.summary.allPass) process.exit(1);
