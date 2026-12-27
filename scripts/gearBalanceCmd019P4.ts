/**
 * CMD-20261225-019 P4 — CMD-018 원자료 품질 보완 4항목 확인·기록.
 *  ① 폭주 정지 피해 1,172 단위·집계 재확인
 *  ② 일반 S1 고정 안전 비율과 정지 피해 0 표기 기준 일치 여부
 *  ③ SOFT_CAP(단일 발사 제한·동시 활성 수·twin 파생 수)와 무한 최대 thrown 70 관계
 *  ④ 6조합 vs 전체 구간 회피 경로 분석 범위 구분
 * (타이머 280/800ms 소유자는 브라우저 실측 `p4/timer-probe.json` 참조)
 *
 * 실행: npx esbuild scripts/gearBalanceCmd019P4.ts --bundle --platform=node --format=esm --outfile=.tmp-test/gearBalanceCmd019P4.mjs && node .tmp-test/gearBalanceCmd019P4.mjs
 * 출력: docs/data/gearknight-balance-cmd019/p4/raw-quality.json
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import {
  createGearKnightState,
  spawnThrowWave,
  countThrownGears,
  planTwinThrowWave,
  CHAIN_BULLET_RADIUS,
} from '../src/game/gearKnight';
import {
  createFullRun,
  stepGearSim,
  seedRandom,
  installSeededRandom,
  createIsolatedWindow,
  type GearSim,
} from './gearE2eHarness';
import { frameHazard, buildGrid } from './gearE2eMetrics';

const OUT = 'docs/data/gearknight-balance-cmd019/p4';
mkdirSync(OUT, { recursive: true });
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const r2 = (v: number) => Math.round(v * 100) / 100;

const seg = JSON.parse(readFileSync('docs/data/gearknight-e2e-cmd018/p2/segments.json', 'utf8'));
const rawRampage = JSON.parse(readFileSync('docs/data/gearknight-e2e-cmd018/p2/static-raw-rampage.json', 'utf8'));
const rawEasy = JSON.parse(readFileSync('docs/data/gearknight-e2e-cmd018/p2/static-raw-easy.json', 'utf8'));
const rawImpossible = JSON.parse(readFileSync('docs/data/gearknight-e2e-cmd018/p2/static-raw-impossible.json', 'utf8'));
const rawEndless = JSON.parse(readFileSync('docs/data/gearknight-e2e-cmd018/p3/endless.json', 'utf8'));

// ① 폭주 정지 지표 단위·집계
const ramRow = seg.rows.find((r: { rampage: boolean }) => r.rampage);
const ramStats = rawRampage['impossible-s4-rampage'];
const rampage = {
  cmd018Row: {
    frames: ramRow.frames, medianIdleHits: ramRow.medianIdleHits, minIdleHits: ramRow.minIdleHits, maxIdleHits: ramRow.maxIdleHits,
    idleSurvivePoints: ramRow.idleSurvivePoints, fixedSafePoints: ramRow.fixedSafePoints, fixedSafeRatio: ramRow.fixedSafeRatio,
    threatMax: ramRow.threatMax, threatCombinedMax: ramRow.threatCombinedMax, threatSlashFrameMax: ramRow.threatSlashFrameMax, corridorMinPx: ramRow.corridorMinPx,
  },
  perSeed: ramStats.map((s: Record<string, number>) => ({
    seed: s.seed, frames: s.frames, medianIdleHits: s.medianIdleHits, minIdleHits: s.minIdleHits, maxIdleHits: s.maxIdleHits,
    idleSurvivePoints: s.idleSurvivePoints, idleSurviveRatio: s.idleSurviveRatio, fixedSafePoints: s.fixedSafePoints, fixedSafeRatio: s.fixedSafeRatio,
    idleHitsPer60sMedian: r2(s.medianIdleHits * (3600 / s.frames)), idleHitsPer60sMaxPoint: r2(s.maxIdleHits * (3600 / s.frames)),
  })),
  finding: {
    value_1172: 'idleSurvivePoints(8px 격자 3,249점 중 정지 플레이어가 HP5·90f 무적 규칙으로 1,447f 폭주 창을 버티는 점 수, seed 9202 · 최대값). 피해량이 아니다.',
    notDamage: true,
    idleHitsPer60s_from_row: r2(ramRow.medianIdleHits * (3600 / ramRow.frames)),
    whyDashInStageSummary: 'rampage는 rows에만 있고 stageSummaries(16구간)에는 없어 §3-1 표의 "정지 피해/60s 최악" 칸이 "–"로 표기됐다. 값이 0이라는 뜻이 아니다.',
    unitNote: '다른 구간의 정지 피해/60s = medianIdleHits × 3600/frames(창 길이 450~540f). 폭주는 1,447f(120 경고+1,320 본공격+7 시작 히트스톱)로 같은 산식 적용 시 5×3600/1,447=12.44회/60s(중앙값), 12×3600/1,447=29.85회/60s(최악 격자점).',
  },
};

// ② easy S1 고정 안전 vs 정지 피해 0 기준
function s1CriterionCheck(seed: number) {
  const grid = buildGrid(8);
  const n = grid.length;
  seedRandom(seed);
  const restore = installSeededRandom();
  const sim = createIsolatedWindow({ difficulty: 'easy', stage: 1, sequence: ['throw'], ghost: true });
  const hazards: Uint8Array[] = [];
  try {
    while (!sim.finished) { stepGearSim(sim, { x: 0, y: 0 }); hazards.push(frameHazard(sim, grid).hazard); }
  } finally { restore(); }
  const frames = hazards.length;
  const idleHits = new Uint16Array(n);
  const survive = new Uint8Array(n);
  const fixed = new Uint8Array(n);
  for (let i = 0; i < n; i += 1) {
    let hp = 5; let inv = 0; let hits = 0; let hitAny = 0;
    for (let f = 0; f < frames; f += 1) {
      const dmg = hazards[f][i];
      if (dmg > 0) hitAny = 1;
      if (dmg > 0 && inv <= 0) { hp -= dmg; inv = 90; hits += 1; }
      if (inv > 0) inv -= 1;
    }
    idleHits[i] = hits; survive[i] = hp > 0 ? 1 : 0; fixed[i] = hitAny ? 0 : 1;
  }
  let fixedCount = 0; let surviveCount = 0; let zeroHitCount = 0;
  const hitArr: number[] = [];
  for (let i = 0; i < n; i += 1) {
    if (fixed[i]) fixedCount += 1;
    if (survive[i]) surviveCount += 1;
    if (idleHits[i] === 0) zeroHitCount += 1;
    hitArr.push(idleHits[i]);
  }
  hitArr.sort((a, b) => a - b);
  const median = hitArr[Math.floor(n / 2)];
  const max = Math.max(...hitArr);
  return {
    seed, frames, gridPoints: n, fixedSafePoints: fixedCount, fixedSafeRatio: r3(fixedCount / n),
    idleHitsZeroPoints: zeroHitCount, idleHitsZeroEqualsFixedSafe: zeroHitCount === fixedCount,
    idleSurvivePoints: surviveCount, idleSurviveRatio: r3(surviveCount / n),
    medianIdleHits: median, maxIdleHits: max, minIdleHits: hitArr[0],
    idleHitsPer60sMedian: r3(median * (3600 / frames)),
  };
}
const s1a = s1CriterionCheck(9101);
const s1b = s1CriterionCheck(9202);
const s1Row = seg.rows.find((r: { difficulty: string; stage: number }) => r.difficulty === 'easy' && r.stage === 1);
const s1Summary = seg.stageSummaries.find((s: { difficulty: string; stage: number }) => s.difficulty === 'easy' && s.stage === 1);
const easyS1 = {
  storedRow: { fixedSafePoints: s1Row.fixedSafePoints, fixedSafeRatio: s1Row.fixedSafeRatio, idleSurvivePoints: s1Row.idleSurvivePoints, minIdleHits: s1Row.minIdleHits, medianIdleHits: s1Row.medianIdleHits, maxIdleHits: s1Row.maxIdleHits, fixedSafeRatioWorst: s1Summary.fixedSafeRatioWorst, idleSurviveRatioWorst: s1Summary.idleSurviveRatioWorst, idleHitsPer60sWorst: s1Summary.idleHitsPer60sWorst },
  perSeed: [s1a, s1b],
  finding: {
    sameCriterionQuestion: '고정 안전(fixedSafe)은 "창 전체에서 피해 판정이 한 번도 닿지 않은 격자점 비율"(seed 최대 86.2%, 2,801/3,249). 정지 피해 0은 "90f 무적 규칙으로 서 있는 플레이어의 피격 수 중앙값 × 3600/frames = 0"이라는 뜻(medianIdleHits=0). 두 값은 서로 다른 지표이며 모순이 아니다.',
    equivalence: 'idleHits==0인 점의 집합 = fixedSafe 집합(직접 재계산 일치: true). fixedSafe ⊂ idleSurvive(94.2%). 최악 격자점은 5회 피격(HP는 90f 무적으로 0까지 안 감).',
    worstLabel: 'stageSummaries.fixedSafeRatioWorst는 그 구간 시퀀스 집합·시드 중 최댓값(가장 안전한 경우)을 기록한다. easy S1은 단일 집합이라 seed 9202 값 86.2%.',
  },
};

// ③ SOFT_CAP: 단일 발사 제한 / 동시 활성 수 / twin 파생 수 / 무한 최대 thrown 70
function twinProbe() {
  let maxTotal = 0; let violations = 0; let maxPerSide = 0; const rows: Array<Record<string, number>> = [];
  for (let room = 0; room <= 16; room += 1) {
    for (let n = 1; n <= 6; n += 1) {
      for (const right of [true, false]) {
        const p = planTwinThrowWave(room, n, right);
        if (p.total > room || p.total > 6 || p.left > 3 || p.right > 3 || p.left + p.right !== p.total) violations += 1;
        if (p.total > maxTotal) maxTotal = p.total;
        if (Math.max(p.left, p.right) > maxPerSide) maxPerSide = Math.max(p.left, p.right);
        if (room <= 6 && n === 6 && right) rows.push({ room, n, left: p.left, right: p.right, total: p.total });
      }
    }
  }
  return { combos: 17 * 6 * 2, violations, maxTotal, maxPerSide, sample_room0to6_n6: rows };
}
function singleWaveProbe() {
  const res: Array<Record<string, unknown>> = [];
  // room별 단일 웨이브: r12 k개를 미리 채운 상태에서 일반/forceThrows/extraThrows/twin 호출
  for (const k of [0, 14, 15, 16]) {
    for (const mods of [{}, { forceThrows: 10 }, { extraThrows: 3 }, { twinThrow: true }, { twinThrow: true, forceThrows: 10 }]) {
      for (const difficulty of ['easy', 'normal', 'hard', 'impossible'] as const) {
        const st = createGearKnightState();
        for (let i = 0; i < k; i += 1) st.thrown.push({ x: 0, y: 0, originX: 0, originY: 0, vx: 0, vy: 0, r: 12, spin: 0, spinSpeed: 0, outFrames: 1, age: 0, returning: false, hitCooldown: 0 });
        // 톱니 탄환 r9 20발 섞음(상한 잠식하지 않아야 함)
        for (let i = 0; i < 20; i += 1) st.thrown.push({ x: 0, y: 0, originX: 0, originY: 0, vx: 0, vy: 0, r: CHAIN_BULLET_RADIUS, spin: 0, spinSpeed: 0, outFrames: 9999, age: 0, returning: false, hitCooldown: 0 });
        const before = countThrownGears(st.thrown);
        seedRandom(1); const restore = installSeededRandom();
        try { spawnThrowWave(st, difficulty, 4, 240, 110, 240, 410, false, 0, mods as never); } finally { restore(); }
        const after = countThrownGears(st.thrown);
        const added = after - before;
        const room = Math.max(0, 16 - before);
        const m = mods as { forceThrows?: number; extraThrows?: number; twinThrow?: boolean };
        const nRaw = Math.max(1, Math.min(6, m.forceThrows ?? ((difficulty === 'easy' ? 2 : difficulty === 'normal' ? 3 : 4) + (m.extraThrows ?? 0))));
        const nCap = Math.min(room, nRaw);
        const wantPerSide = Math.max(2, Math.min(3, Math.ceil(nRaw / 2)));
        const expected = room === 0 ? 0 : (m.twinThrow ? Math.max(0, Math.min(room, wantPerSide * 2)) : nCap);
        const r9 = st.thrown.filter((t) => t.r === CHAIN_BULLET_RADIUS).length;
        const ok = added === expected && added <= room && added <= 6 && r9 === 20;
        if (!ok) res.push({ VIOLATION: true, k, mods, difficulty, added, expected, room, r9 });
      }
    }
  }
  return { combos: 4 * 5 * 4, violations: res.length, violationRows: res.slice(0, 5) };
}
function endlessThrownPeak() {
  seedRandom(6201);
  const restore = installSeededRandom();
  const sim: GearSim = createFullRun({ mode: 'endless', difficulty: 'impossible', counterPolicy: 'perfect', ghost: true, maxFrames: 45000 });
  let maxTotal = 0; let maxR12 = 0; let maxR9 = 0; let peakFrame = 0; let peakR12 = 0; let peakR9 = 0; let framesOverCap = 0; let cycleAtPeak = 0; let stageAtPeak = 0; let frames = 0;
  try {
    while (!sim.finished && frames < 45000) {
      stepGearSim(sim, { x: 0, y: 0 });
      frames += 1;
      const r12 = countThrownGears(sim.gk.thrown);
      const r9 = sim.gk.thrown.filter((t) => t.r === CHAIN_BULLET_RADIUS).length;
      const total = sim.gk.thrown.length;
      if (r12 > 16) framesOverCap += 1;
      if (r12 > maxR12) maxR12 = r12;
      if (r9 > maxR9) maxR9 = r9;
      if (total > maxTotal) { maxTotal = total; peakFrame = frames; peakR12 = r12; peakR9 = r9; cycleAtPeak = sim.cycle; stageAtPeak = sim.stageNo; }
    }
  } finally { restore(); }
  return { frames, lastCycle: sim.cycle, lastStage: sim.stageNo, maxTotalThrown: maxTotal, peakFrame, peakR12, peakR9, cycleAtPeak, stageAtPeak, maxR12CountThrownGears: maxR12, maxR9ChainShots: maxR9, framesOverR12Cap16: framesOverCap };
}

const softCap = {
  source: {
    file: 'src/game/gearKnight.ts',
    constant: 'SOFT_CAP = 16 (spawnThrowWave 내부 지역 상수, export 없음 — 테스트 하네스 tests/gearEndlessHarness.ts의 THROW_SOFT_CAP = 16과 동일. "GEAR_THROW_SOFT_CAP"라는 심볼은 현재 src에 없다)',
    counting: 'countThrownGears(state.thrown) — r === 9(톱니 탄환 CHAIN_BULLET_RADIUS) 제외, 즉 r12 투척 기어만 센다.',
    singleWaveFormula: 'n = min(room, max(1, min(6, mods.forceThrows ?? baseCount + extraThrows))) · room = max(0, 16 - countThrownGears). room==0이면 발사 없음.',
    twinFormula: 'planTwinThrowWave(room, n): wantPerSide = max(2, min(3, ceil(n/2))), total = max(0, min(room, wantPerSide*2)), 좌우 합계 ≤ room & ≤ 6, 한쪽 ≤ 3.',
  },
  twinProbe: twinProbe(),
  singleWaveProbe: singleWaveProbe(),
  endlessPeak: endlessThrownPeak(),
  relation70: {
    cmd018RecordedMaxThrown: 70,
    explanation: '무한 QA의 "최대 thrown 70"은 state.thrown 배열 전체 길이(r12 투척 기어 + r9 톱니 탄환). SOFT_CAP 16은 r12만 세므로 r12 ≤ 16, r9 ≤ 54가 합산되어 70 = 16 + 54가 된다(위 endlessPeak 실측으로 확인).',
  },
};

// ④ 6조합 vs 전체 구간 범위 구분
const p3 = JSON.parse(readFileSync('docs/data/gearknight-e2e-cmd018/p1/patterns.json', 'utf8'));
const scopeNote = {
  cmd018_check6: {
    type: 'rotorOverlapProbe(회전기어 arcRadius 원 위 개방 호 chord · 4px 격자 통로점 · 시드 1개/조합)',
    combos: p3.rotorSpecial.check6_overlap.map((c: { label: string; seed: number; rotorFrames: number; framesWithZeroOpenCorridor: number; minOpenCorridorChordPx: number }) => ({ label: c.label, seed: c.seed, rotorFrames: c.rotorFrames, zeroOpenFrames: c.framesWithZeroOpenCorridor, minOpenChordPx: c.minOpenCorridorChordPx })),
    scope: '대표 6조합(hard S4 3조합·impossible S4·endless c1 S4·endless c12 S4) 각 시드 1개',
  },
  cmd018_fullSegments: {
    staticRows: seg.rows.length, stageSummaries: seg.stageSummaries.length, zeroCorridorKinds: seg.stageSummaries.filter((s: { zeroCorridorKinds: string[] }) => s.zeroCorridorKinds.length > 0).length,
    metric: '24px 격자 최대 여유×2(최소 회피 통로 px) — 회전기어 원호 통로 chord와 다른 지표',
    staticSeeds: [9101, 9202], botSeeds: [7101, 7202], reactions: [0, 6, 12, 18, 24, 30],
    botRuns: 396,
  },
  cmd018_endlessWindows: {
    windows: 52, windowsJson: 'docs/data/gearknight-e2e-cmd018/p3/windows-cycles*.json', botRuns: 312,
    metric: '24px 회피 통로·정적 위협·8px 고정 안전점 — 회전기어 6항은 별도(대표 1조합 c12 S4)',
  },
  distinction: 'CMD-018의 "회전기어 중첩 6조합 통로 차단 0"은 대표 6조합의 원호 개방 chord(rotorOverlapProbe) 결과이고, "전체 구간 회피 불가 0"은 16구간 33집합의 24px 격자 최소 통로(static zeroCorridor=0)와 52창 무한 windows의 별도 지표다. 두 분석은 표본·지표가 다르므로 같은 범위로 합산·혼용하지 않는다. CMD-019 P3에서 새 후보 시나리오 5종(easy/normal S3, impossible S3 기준선/B/C)에 원호 chord·2px 도달성(다중 회전기어 대응판)을 다시 수행했다.',
  cmd019_newScenarios: 'docs/data/gearknight-balance-cmd019/p3/rotor-special.json',
};

writeFileSync(`${OUT}/raw-quality.json`, JSON.stringify({ generatedAt: new Date().toISOString(), rampage, easyS1, softCap, scopeDistinction: scopeNote }, null, 2));
console.log('rampage', JSON.stringify(rampage.finding));
console.log('s1', JSON.stringify({ a: s1a, b: s1b }));
console.log('twin', JSON.stringify(softCap.twinProbe));
console.log('singleWave', JSON.stringify(softCap.singleWaveProbe));
console.log('endlessPeak', JSON.stringify(softCap.endlessPeak));
console.log('wrote', `${OUT}/raw-quality.json`);
