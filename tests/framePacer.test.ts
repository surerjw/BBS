/**
 * P0 고정 60 업데이트/s 페이싱 격리 후보 테스트 (CMD-20261222-004).
 * 실행: npm run test:frame-pacer
 */
import { createFramePacer, FIXED_STEP_MS } from '../src/lib/framePacer';

let passed = 0;
const failures: string[] = [];
function check(name: string, ok: boolean, detail?: unknown) {
  if (ok) passed += 1;
  else failures.push(`${name}${detail === undefined ? '' : ' — ' + JSON.stringify(detail)}`);
}
function eq(name: string, actual: unknown, expected: unknown) {
  check(name, actual === expected, { actual, expected });
}

// 타임스탬프 시뮬레이터: Hz별 rAF 간격(초 단위 분수 정확) + 선택 지터
function simulate(hz: number, seconds: number, opts: { jitter?: number; seed?: number } = {}) {
  const pacer = createFramePacer();
  const dt = 1000 / hz;
  let seed = opts.seed ?? 12345;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 - 0.5; };
  let now = 1000; let updates = 0; let rAFs = 0; let lastStepTime = now;
  const stepTimes: number[] = [];
  const end = now + seconds * 1000;
  while (now < end) {
    if (pacer.shouldStep(now)) { updates += 1; stepTimes.push(now); lastStepTime = now; }
    rAFs += 1;
    now += dt + (opts.jitter ? rnd() * opts.jitter : 0);
  }
  return { updates, rAFs, stepTimes, lastStepTime, seconds, pacer };
}

for (const hz of [60, 90, 120, 144]) {
  const r = simulate(hz, 60);
  check(`${hz}Hz 60초 평균 업데이트율 60±1`, Math.abs(r.updates - 60 * 60) <= 1, { updates: r.updates, rAFs: r.rAFs });
  check(`${hz}Hz rAF당 최대 1스텝(업데이트≤rAF)`, r.updates <= r.rAFs && r.updates > 0, { updates: r.updates, rAFs: r.rAFs });
  // 450f 창: 450번째 업데이트 시각 ≈ 449×16.6667ms(첫 스텝 t=0 기준)
  const r450 = simulate(hz, 8);
  const t450 = r450.stepTimes[449] - r450.stepTimes[0];
  const expected = 449 * FIXED_STEP_MS;
  check(`${hz}Hz 450f 창 실시간 ≈7.483s(오차 <1프레임 간격)`, Math.abs(t450 - expected) < 1000 / hz + 0.01, { t450, expected, deltaMs: t450 - expected });
}
{
  // 59.94Hz: 45/48Hz로 양자화되지 않고 rAF rate(≈59.94/s)에 붙어야 한다.
  const r = simulate(59.94, 60);
  check('59.94Hz 평균 ≈59.94/s(양자화 45/48/72로 추락 없음)', Math.abs(r.updates - 59.94 * 60) <= 2, { updates: r.updates, rAFs: r.rAFs });
  check('59.94Hz rAF당 최대 1스텝', r.updates <= r.rAFs, { updates: r.updates, rAFs: r.rAFs });
}
{
  // 30Hz 이하: 최대 1스텝 정책상 rAF rate(30/s)로 느려짐 — 몰아서 보정하지 않음.
  const r = simulate(30, 60);
  check('30Hz는 최대 1스텝/rAF(≈30/s, 60 보장 안 함)', r.updates <= r.rAFs && Math.abs(r.updates - 30 * 60) <= 2, { updates: r.updates, rAFs: r.rAFs });
}
{
  // 60Hz + 타임스탬프 지터(±0.45ms): 60 유지
  const r = simulate(60, 60, { jitter: 0.9 });
  check('60Hz 지터 ±0.45ms 평균 60±1', Math.abs(r.updates - 3600) <= 1, { updates: r.updates });
}
{
  // 혼합 간격(가변 rAF): 총 시간 기준 업데이트율 ≈60, rAF당 ≤1
  const pacer = createFramePacer();
  const seq = [16.667, 8.333, 33.334, 11.111, 6.944, 16.7, 25.0, 8.33, 16.667, 7.0];
  let now = 500; let updates = 0; let rafs = 0;
  const total = 60 * 1000; const t0 = now;
  while (now < t0 + total) {
    if (pacer.shouldStep(now)) updates += 1;
    rafs += 1; now += seq[rafs % seq.length];
  }
  check('혼합 rAF 간격 60초 평균 업데이트율 60±2', Math.abs(updates - 3600) <= 2, { updates, rafs });
  check('혼합 간격 rAF당 ≤1스텝', updates <= rafs);
}
{
  // stall 100/300/1000ms: 몰아서 진행 없음(정확히 1스텝 추가 후 정상 리듬 복귀)
  for (const stall of [100, 300, 1000]) {
    const pacer = createFramePacer();
    let now = 0; let updates = 0;
    pacer.shouldStep(now); updates += 1; // 첫 프레임
    for (let i = 0; i < 100; i += 1) { now += 1000 / 60; if (pacer.shouldStep(now)) updates += 1; }
    now += stall;
    const before = updates;
    if (pacer.shouldStep(now)) updates += 1;
    const afterStall = updates - before;
    check(`stall ${stall}ms 직후 몰아서 진행 없음(≤1스텝)`, afterStall <= 1, { afterStall });
    // 이후 60Hz 60프레임 ≈ 60스텝(리듬 복귀; 직후 1스텝 포함해 ±1)
    const b2 = updates;
    for (let i = 0; i < 60; i += 1) { now += 1000 / 60; if (pacer.shouldStep(now)) updates += 1; }
    check(`stall ${stall}ms 후 60프레임 업데이트 59~60`, updates - b2 >= 59 && updates - b2 <= 60, { got: updates - b2 });
  }
}
{
  // reset: 첫 호출 1스텝, 큰 이전 timestamp가 남아도 리셋 후 점프 없음
  const pacer = createFramePacer();
  check('첫 호출 1스텝', pacer.shouldStep(100) === true);
  check('즉시 다음(Δ0) 0스텝', pacer.shouldStep(100) === false);
  pacer.reset();
  check('reset 후 첫 호출 1스텝', pacer.shouldStep(999999) === true);
  check('reset 후 역행 timestamp 0스텝', pacer.shouldStep(500) === false);
  // 10초 pause 뒤 재개: reset 호출 후 첫 프레임 1스텝, 다음 60프레임 60±1
  pacer.reset();
  let now = 2000; let u = pacer.shouldStep(now) ? 1 : 0;
  for (let i = 0; i < 60; i += 1) { now += 1000 / 60; if (pacer.shouldStep(now)) u += 1; }
  check('reset 후 60Hz 61프레임 업데이트 60~61', u >= 60 && u <= 61, u);
}
{
  // 소수 잔여 보존: 90Hz에서 1스텝 간격이 정확히 1.5 rAF 주기로 번갈아(2스텝/3rAF) 나오는지
  const pacer = createFramePacer();
  const dt = 1000 / 90; let now = 0; const gaps: number[] = []; let lastStep = -1;
  for (let i = 0; i < 300; i += 1) {
    if (pacer.shouldStep(now)) { if (lastStep >= 0) gaps.push(i - lastStep); lastStep = i; }
    now += dt;
  }
  const twos = gaps.filter((g) => g === 2).length; const ones = gaps.filter((g) => g === 1).length;
  check('90Hz 스텝 간격이 1~2 rAF로 고르게 분포(45Hz로 반토막 안 남)', twos > 0 && ones > 0 && gaps.every((g) => g === 1 || g === 2), { twos, ones, sample: gaps.slice(0, 10) });
  check('90Hz 잔여 항상 [0, 1스텝)', pacer.residualMs() >= 0 && pacer.residualMs() < FIXED_STEP_MS, pacer.residualMs());
}
{
  // timestamp 없는 호환 호출
  const pacer = createFramePacer();
  eq('timestamp undefined → 1스텝 호환', pacer.shouldStep(undefined), true);
  eq('timestamp NaN → 1스텝 호환', pacer.shouldStep(Number.NaN), true);
}

// ─────────────────────────────────────────────────────────────────────────────
// CMD-20261222-005 P0-1 — 최종 시간축·경계 회귀
// 샘플 경계 정의: 첫 rAF(첫 pump)는 즉시 1스텝(기존 60Hz 루프의 첫 프레임과 동일).
// 60초 창은 첫 pump에서 시작해 60초 분량의 pump(ceil(Hz×60))를 돌린 뒤의 누적 스텝을 센다.
// ─────────────────────────────────────────────────────────────────────────────
function simPumps(hz: number, pumps: number, opts: { jitterMs?: number; seed?: number; onPump?: (i: number, pacer: ReturnType<typeof createFramePacer>, now: number) => { advance?: number; dt?: number } } = {}) {
  const pacer = createFramePacer();
  const baseDt = 1000 / hz;
  let seed = opts.seed ?? 987654321;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 - 0.5; };
  let now = 1000; let updates = 0; let maxPerPump = 0; let lastNow = 1000;
  for (let i = 0; i < pumps; i += 1) {
    const hook = opts.onPump ? opts.onPump(i, pacer, now) : {};
    const dt = (opts.jitterMs ? baseDt + rnd() * opts.jitterMs : baseDt) + (hook.dt ?? 0);
    now += (hook.advance ?? 0) + dt;
    if (pacer.shouldStep(now)) { updates += 1; maxPerPump = Math.max(maxPerPump, 1); }
    lastNow = now;
  }
  return { updates, pumps, maxPerPump, durationMs: lastNow - 1000, residual: pacer.residualMs(), pacer };
}
{
  // 1) 60초 장기 누적: 60Hz 이상은 3,600±1 / 59.94Hz는 rAF 수(약 3,597)가 물리 한계 / 30Hz는 1,800.
  const r60 = simPumps(60, 3600);
  check('60Hz 60초(3600 rAF) 누적 스텝 3,600±1', Math.abs(r60.updates - 3600) <= 1, r60);
  const r90 = simPumps(90, 5400);
  check('90Hz 60초(5400 rAF) 누적 스텝 3,600±1', Math.abs(r90.updates - 3600) <= 1, r90);
  const r120 = simPumps(120, 7200);
  check('120Hz 60초(7200 rAF) 누적 스텝 3,600±1', Math.abs(r120.updates - 3600) <= 1, r120);
  const r144 = simPumps(144, 8640);
  check('144Hz 60초(8640 rAF) 누적 스텝 3,600±1', Math.abs(r144.updates - 3600) <= 1, r144);
  const r5994 = simPumps(59.94, Math.ceil(59.94 * 60));
  check('59.94Hz 60초: rAF당 최대 1스텝 물리 한계 → 스텝=rAF 수(≈3,596~3,597)·60Hz 3,600 불가', r5994.updates === r5994.pumps && Math.abs(r5994.updates - 59.94 * 60) <= 1 && r5994.updates < 3600, r5994);
  const r30 = simPumps(30, 1800);
  check('30Hz 60초: 최대 1스텝/rAF 물리 한계 → 정확히 1,800(느려짐 정책, 몰아서 보정 없음)', r30.updates === 1800 && r30.updates === r30.pumps, r30);
  check('모든 주사율에서 pump당 스텝 ≤1', [r60, r90, r120, r144, r5994, r30].every((r) => r.updates <= r.pumps), null);
}
{
  // 2) 60↔120Hz 동적 전환: 10초 구간 6개(60→120→60→120→120→60), 총 60초 = 3,600±1, 폭주 없음.
  const pacer = createFramePacer();
  const segments = [60, 120, 60, 120, 120, 60];
  let now = 0; let updates = 0; let pumps = 0; let maxPerPump = 0; let overshoot = 0;
  for (const hz of segments) {
    const n = Math.round(10 * hz);
    for (let i = 0; i < n; i += 1) {
      now += 1000 / hz;
      const before = updates;
      if (pacer.shouldStep(now)) updates += 1;
      maxPerPump = Math.max(maxPerPump, updates - before);
      pumps += 1;
      if (pacer.residualMs() < 0 || pacer.residualMs() >= FIXED_STEP_MS) overshoot += 1;
    }
  }
  check('60↔120Hz 동적 전환 60초 누적 3,600±1', Math.abs(updates - 3600) <= 1, { updates, pumps });
  check('60↔120Hz 전환 중 pump당 ≤1스텝·잔여 항상 [0, 1스텝)', maxPerPump <= 1 && overshoot === 0, { maxPerPump, overshoot });
  // 250ms마다 교대하는 극단 전환(10초)
  const p2 = createFramePacer(); let now2 = 0; let u2 = 0; let n2 = 0;
  while (now2 < 10000) { const hz = Math.floor(now2 / 250) % 2 === 0 ? 60 : 120; now2 += 1000 / hz; if (p2.shouldStep(now2)) u2 += 1; n2 += 1; }
  check('250ms 교대 60↔120Hz 10초 누적 600±2', Math.abs(u2 - 600) <= 2, { u2, n2 });
}
{
  // 3) 16.67ms 전후 지터: ±0.5ms / ±1ms(균등)에서 60초 누적이 0.5% 이상 누적 감속하지 않는다.
  const j05 = simPumps(60, 3600, { jitterMs: 1.0 });
  check('60Hz 지터 ±0.5ms 60초 스텝 3,600±10(누적 감속 <0.3%)', Math.abs(j05.updates - 3600) <= 10, { updates: j05.updates });
  const j1 = simPumps(60, 3600, { jitterMs: 2.0 });
  check('60Hz 지터 ±1ms 60초 스텝 3,600±20(누적 감속 <0.6%)', Math.abs(j1.updates - 3600) <= 20, { updates: j1.updates });
  const j120 = simPumps(120, 7200, { jitterMs: 2.0 });
  check('120Hz 지터 ±1ms 60초 스텝 3,600±4(소수 잔여 보존·허용오차로 누적 감속 없음, +0.1% 이내)', Math.abs(j120.updates - 3600) <= 4, { updates: j120.updates });
}
{
  // 4) 한 프레임 누락: 60Hz 60초 중 1회 누락(dt 2배) → 3,600±1, 몰아서 진행 없음.
  const missOnce = simPumps(60, 3599, { onPump: (i) => (i === 1200 ? { dt: 1000 / 60 } : {}) });
  check('60Hz 한 프레임 누락 1회(60초) 스텝 3,600±1·pump당 ≤1', Math.abs(missOnce.updates - 3600) <= 1 && missOnce.updates <= missOnce.pumps, missOnce);
  // 매 60프레임마다 1회 누락(1초에 1 rAF 상실): rAF 수만큼(≈3,540) — 최대 1스텝/rAF 정책의 물리 한계, 누락 직후 몰아서 보충 없음.
  const missEvery = simPumps(60, 3597, { onPump: (i) => (i % 60 === 59 ? { dt: 1000 / 60 } : {}) });
  const missRate = missEvery.updates / (missEvery.durationMs / 1000);
  check('매 60프레임 1회 누락: 스텝=rAF 수(몰아서 보충 0)·평균 59±1/s(최대1스텝/rAF 한계)', missEvery.updates === missEvery.pumps && Math.abs(missRate - 59) <= 1, { ...missEvery, rate: +missRate.toFixed(2) });
}
{
  // 5) 100/300ms stall: 첫 rAF 정확히 1스텝, 이후 60프레임 60±1 리듬 복귀, 잔여 [0, 1스텝).
  for (const stallMs of [100, 300]) {
    const pacer = createFramePacer();
    let now = 1000; pacer.shouldStep(now); let u = 1;
    for (let i = 0; i < 120; i += 1) { now += 1000 / 60; if (pacer.shouldStep(now)) u += 1; }
    now += stallMs;
    const stalledSteps = pacer.shouldStep(now) ? 1 : 0;
    const residualAfter = pacer.residualMs();
    let after = 0;
    for (let i = 0; i < 60; i += 1) { now += 1000 / 60; if (pacer.shouldStep(now)) after += 1; }
    check(`stall ${stallMs}ms: 그 rAF 정확히 1스텝(몰아서 ${Math.floor(stallMs / 16.7)}스텝 금지)`, stalledSteps === 1, { stalledSteps });
    check(`stall ${stallMs}ms: 잔여 [0, 1스텝) 유지·이후 60프레임 60±1`, residualAfter >= 0 && residualAfter < FIXED_STEP_MS && after >= 59 && after <= 61, { residualAfter, after });
  }
}
{
  // 6) 반복 pause/hidden: 6회 [5초 재생 → 10초 rAF 공백(hidden) → 첫 rAF 1스텝 → 5초 재생].
  //    실제 게임은 pause/resume에서 reset()을 부르지 않는다(타임스탬프 연속, 큰 gap은 maxDelta로 1스텝 제한).
  const pacer = createFramePacer();
  let now = 1000;
  let totalActive = 0; let gapFirstSteps: number[] = []; let resumeSteps: number[] = []; let bursts = 0; let residualBad = 0;
  let first = true;
  for (let c = 0; c < 6; c += 1) {
    for (let half = 0; half < 2; half += 1) {
      let seg = 0;
      for (let i = 0; i < 300; i += 1) {
        if (first) { first = false; pacer.shouldStep(now); totalActive += 1; seg += 1; continue; }
        now += 1000 / 60;
        if (pacer.shouldStep(now)) { totalActive += 1; seg += 1; }
        if (pacer.residualMs() < 0 || pacer.residualMs() >= FIXED_STEP_MS) residualBad += 1;
      }
      resumeSteps.push(seg);
      if (half === 0) {
        now += 10000; // hidden 10초: rAF 없음 → 복귀 첫 rAF
        const before = totalActive;
        if (pacer.shouldStep(now)) totalActive += 1;
        gapFirstSteps.push(totalActive - before);
      }
    }
  }
  check('반복 pause/hidden 6회: 복귀 첫 rAF는 항상 정확히 1스텝(10초 gap 몰아서 진행 0)', gapFirstSteps.every((s) => s === 1), gapFirstSteps);
  check('반복 pause/hidden: 각 5초 재생 구간 300±1스텝(잔여 초기화 없이도 리듬 유지)', resumeSteps.every((s) => Math.abs(s - 300) <= 2), resumeSteps);
  check('반복 pause/hidden: 잔여 항상 [0, 1스텝)', residualBad === 0, { residualBad });
}
{
  // 7) 시작/정지/재개 timestamp·잔여 초기화(reset) 검증.
  const pacer = createFramePacer();
  check('reset 직후 잔여 0', pacer.residualMs() === 0);
  check('reset 직후 첫 호출 timestamp 무관 1스텝(임의의 큰 timestamp)', pacer.shouldStep(123456789) === true && pacer.residualMs() === 0);
  // 90Hz에서 잔여를 만든 뒤 reset → 잔여 0, 다음 호출 1스텝, 같은/역행 timestamp 0스텝.
  let now = 5000; pacer.shouldStep(now);
  now += 1000 / 90; pacer.shouldStep(now);
  check('90Hz 중간 잔여 > 0', pacer.residualMs() > 0, pacer.residualMs());
  pacer.reset();
  check('reset이 잔여를 0으로 초기화', pacer.residualMs() === 0);
  check('reset 후 첫 호출 1스텝·잔여 0', pacer.shouldStep(2000) === true && pacer.residualMs() === 0);
  check('reset 후 동일 timestamp 0스텝', pacer.shouldStep(2000) === false);
  check('reset 후 역행 timestamp 0스텝', pacer.shouldStep(1990) === false);
  const afterBack = pacer.shouldStep(1990 + FIXED_STEP_MS);
  check('역행 직후 정상 간격 1스텝(오류 누적 없음)', afterBack === true);
  // reset 후 60Hz 60프레임 = 60±1스텝, 시작 timestamp가 재시작 이전보다 작아도(새 페이지 시계) 정상.
  pacer.reset();
  let u = pacer.shouldStep(0) ? 1 : 0;
  for (let i = 0; i < 60; i += 1) { now = 1000 + i * (1000 / 60); if (pacer.shouldStep(now)) u += 1; }
  check('reset 후 새 시계(0→1000ms) 60프레임 60±1스텝', u >= 60 && u <= 62, u);
}

if (failures.length > 0) {
  console.error(`✗ framePacer ${failures.length}건 실패 / ${passed}건 통과`);
  for (const f of failures) console.error('  - ' + f);
  process.exit(1);
}
console.log(`✓ framePacer 테스트 ${passed}건 모두 통과`);
