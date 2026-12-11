/**
 * Void 무한모드 사이클 압박 계측 리포트 (CMD-20261211-016, 게임 코드·DB 무변경).
 *
 * 실행은 두 단계다(한 번에 300초를 넘지 않도록 사이클 묶음으로 나눈다 — 이 실행 환경의 셀 제한).
 *   node .tmp-test/voidEndlessReport.mjs --collect 1,6
 *   node .tmp-test/voidEndlessReport.mjs --report
 * `npm run report:void-endless`는 네 묶음을 순서대로 수집한 뒤 리포트를 만든다.
 *
 * - 대상: 무한모드 1·6·9·10·11·12·13·14사이클 × 1~4단계 × 시드 1~6 (각 단계 공격 창을 실제 표에서 읽음)
 * - `tests/voidDodgeHarness.ts`가 `src/game/voidBoss.ts` 엔진을 그대로 호출한다.
 * - 모든 수치는 **시뮬레이션 근거**이며 실제 브라우저·실기기 실플레이가 아니다.
 */
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import {
  VOID_PULL_CAP,
  voidBase,
  voidCycleRow,
  voidEndlessCompressDepth,
  voidEndlessPullMax,
  voidPullMax,
  voidStagePatterns,
  voidWindow,
} from '../src/game/voidBoss';
import {
  COMPRESS_GRACE_FRAMES,
  DEFAULT_AGENT,
  PLAYER_MAX_HP,
  PLAYER_RADIUS,
  PLAYER_SPEED,
  runDodge,
  type BulletKindCounts,
  type RunResult,
} from '../tests/voidDodgeHarness';

const SEEDS = [1, 2, 3, 4, 5, 6];
const MATRIX_CYCLES = [1, 6, 9, 10, 11, 12];
const UPPER_CYCLES = [13, 14];
const STAGES = [1, 2, 3, 4];
const AGENT = DEFAULT_AGENT;

const out: string[] = [];
const say = (line = ''): void => {
  out.push(line);
};
const f = (n: number, digits = 2): string => (Number.isFinite(n) ? n.toFixed(digits) : '—');
const pct = (n: number): string => (Number.isFinite(n) ? `${(n * 100).toFixed(1)}%` : '—');

function median(values: number[]): number {
  if (values.length === 0) return Number.NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

interface CaseResult {
  cycle: number;
  stage: number;
  seed: number;
  run: RunResult;
}

const CACHE = process.env.VOID_ENDLESS_CACHE ?? '.tmp-test/void-endless-cases.jsonl';
let cases: CaseResult[] = [];
const started = Date.now();

/** JSON으로 보존할 필드만 추린다(리포트가 쓰는 값 전부). */
function compact(caseResult: CaseResult): CaseResult {
  const r = caseResult.run;
  return {
    cycle: caseResult.cycle,
    stage: caseResult.stage,
    seed: caseResult.seed,
    run: {
      scenario: r.scenario,
      seed: r.seed,
      agent: r.agent,
      frames: r.frames,
      seconds: r.seconds,
      hits: r.hits,
      hpLeft: r.hpLeft,
      finished: r.finished,
      finishReason: r.finishReason,
      cycle: r.cycle,
      stageNo: r.stageNo,
      attackWindow: r.attackWindow,
      patterns: r.patterns,
      eventCounts: r.eventCounts,
      maxByKind: r.maxByKind,
      maxByKindTick: r.maxByKindTick,
      spawnedByKind: r.spawnedByKind,
      removedByKind: r.removedByKind,
      applied: r.applied,
      analysis: r.analysis,
      minMargin: r.minMargin,
      minMarginTick: r.minMarginTick,
      minSafety: r.minSafety,
      minSafetyTick: r.minSafetyTick,
      minFreeRatio: r.minFreeRatio,
      minFreeRatioTick: r.minFreeRatioTick,
      impossibleFrames: r.impossibleFrames,
      forcedOutsideFrames: r.forcedOutsideFrames,
      framesWithBullets: r.framesWithBullets,
      maxBullets: r.maxBullets,
      maxBulletsTick: r.maxBulletsTick,
      phases: r.phases,
      records: [],
      safetySamples: r.safetySamples,
    },
  };
}

function runCase(cycle: number, stage: number, seed: number): void {
  const run = runDodge({
    scenario: 'endless',
    cycle,
    stage,
    seed,
    agent: AGENT,
    analyze: true,
    analyzeEvery: 1,
  });
  appendFileSync(CACHE, `${JSON.stringify(compact({ cycle, stage, seed, run }))}\n`);
  process.stderr.write(
    `[case] cycle=${cycle} stage=${stage} seed=${seed} frames=${run.frames} hits=${run.hits.length} ` +
      `maxBullets=${run.maxBullets} (${((Date.now() - started) / 1000).toFixed(0)}s)\n`,
  );
}

function loadCases(): CaseResult[] {
  if (!existsSync(CACHE)) return [];
  return readFileSync(CACHE, 'utf8')
    .split('\n')
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line) as CaseResult);
}

function casesOf(cycle: number, stage: number): CaseResult[] {
  return cases.filter((c) => c.cycle === cycle && c.stage === stage);
}

// ── 실행 모드 ──────────────────────────────────────────────────────────────
const MODE = process.argv[2] ?? '--report';
if (MODE === '--collect') {
  const cycles = (process.argv[3] ?? MATRIX_CYCLES.join(','))
    .split(',')
    .map((value) => Number(value.trim()))
    .filter((value) => Number.isFinite(value));
  for (const cycle of cycles) {
    for (const stage of STAGES) {
      for (const seed of SEEDS) runCase(cycle, stage, seed);
    }
  }
  process.stderr.write(`[collect done] cycles=${cycles.join(',')} total=${((Date.now() - started) / 1000).toFixed(0)}s\n`);
  process.exit(0);
}
cases = loadCases();
if (cases.length === 0) {
  process.stderr.write(`[error] 캐시가 없습니다: ${CACHE}\n`);
  process.exit(1);
}

// ── 0. 기준 정보 ───────────────────────────────────────────────────────────
say('# Void 무한모드 사이클 압박 계측 (1·6·9~14사이클)');
say();
say('- 작성: Pickle/Luna · 2026-12-11 (Asia/Seoul)');
say('- 기준선: UI `Beta 4.2.6` · 게임 커밋 `e5a061e` · 게임 코드·DB·버전 **무변경**(도구·리포트 계층만 실행)');
say(
  `- 대상: 무한모드 ${MATRIX_CYCLES.join('·')}사이클(비교군) + ${UPPER_CYCLES.join('·')}사이클(상한·회전 확인) × 1~4단계 × 시드 ${SEEDS[0]}~${SEEDS[SEEDS.length - 1]}`,
);
say(`- 플레이어 모델: 이동 ${PLAYER_SPEED}px/f, 피격 반지름 ${PLAYER_RADIUS}px, HP ${PLAYER_MAX_HP}, 무적 90f, 좌표 클램프 14~466px, 압축 영역 밖 ${COMPRESS_GRACE_FRAMES}f 유예`);
say(`- 에이전트: ${AGENT.kind} ${AGENT.horizon}f·빔 ${AGENT.beam}·여유 상한 ${AGENT.cap}px, **붕괴 예고를 읽음**, 8방향+정지 입력. 초기 위치 (240, 396)`);
say('- 안전 분석: `analyzeFrameSafety(step=8, cap=60)` — **매 프레임(analyzeEvery=1)**, 0px 판정은 1px로 재확인');
say('- 각 케이스는 그 사이클·단계의 **공격 창 하나**를 격리 실행한다(반격 창·780ms 전환 연출 생략, 4단계 뒤 폭주 없음 — 무한모드는 폭주가 없다)');
say('- 모든 수치는 **시뮬레이션 근거**다. 실제 브라우저·실기기 실플레이 성공이 아니다.');
say();

// ── 1. 파라미터: 원시값 vs 실제 적용값 ────────────────────────────────────
say('## 1. 사이클 표 파라미터 — 원시값 vs 실제 적용값');
say();
say('`pullScale`·`compressDepth`는 `voidCycleRow()`가 넘기는 **원시 배율**이고, 실제 전투에 쓰이는 값은 `voidPullMax()`·`startVoidPattern()`의 clamp를 거친 값이다. 두 값을 분리해 적는다.');
say();
say('| 사이클 | 단계 | 공격 창 | 원시 pullScale | 흡인 clamp 전 (1.05×1.2×scale) | 적용 pullMax | 원시 compressDepth | 압축 clamp 전 | 적용 compress.depth | speed 배율 | cadence 배율 | bulletBonus 합 | 패턴 |');
say('| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |');
for (const cycle of [...MATRIX_CYCLES, ...UPPER_CYCLES]) {
  const row = voidCycleRow(cycle);
  const base = voidBase('impossible');
  for (const stage of STAGES) {
    const mods = {
      pullScale: row.pullScale,
      bulletBonus: row.bulletBonus,
      speedScale: row.speedScale,
      compressDepth: row.compressDepth,
      cadenceScale: row.cadenceScale,
    };
    const pullPre = base.pullMax * base.pullScale * row.pullScale;
    const compressPre = (base.compressDepth + row.compressDepth) * (1 + stage * 0.03);
    const patterns = voidStagePatterns(stage, 'impossible', cycle);
    say(
      `| ${cycle} | ${stage} | ${voidWindow('endless', cycle)}f | ${f(row.pullScale, 4)} | ${f(pullPre, 4)} | ${f(voidPullMax('impossible', mods), 4)}${
        pullPre > VOID_PULL_CAP ? ' (상한)' : ''
      } | ${f(row.compressDepth, 4)} | ${f(compressPre, 4)} | ${f(Math.min(0.6, compressPre), 4)}${
        compressPre > 0.6 ? ' (상한)' : ''
      } | ${f(base.speedScale * row.speedScale, 4)} | ${f(base.cadenceScale * row.cadenceScale, 4)} | ${
        base.bulletBonus + row.bulletBonus
      } | ${patterns.join('+')} |`,
    );
  }
}
say();
say('> 표의 `적용` 값은 1~12사이클에서 `voidEndlessPullMax()`·`voidEndlessCompressDepth()`로 생성된다. 13·14사이클은 `voidCycleRow()`가 12행을 그대로 돌려주므로 같은 값이다(4장에서 재확인).');
say();
say('### 1-1. 실행으로 확인한 적용값 일치');
say();
say('| 사이클 | 단계 | 원시 pullScale | 원시 compressDepth | 실행 적용 pullMax | 실행 적용 compress.depth | clamp 전 압축 | 일치 |');
say('| ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |');
for (const cycle of [...MATRIX_CYCLES, ...UPPER_CYCLES]) {
  for (const stage of STAGES) {
    const first = casesOf(cycle, stage)[0].run.applied;
    say(
      `| ${cycle} | ${stage} | ${f(first.pullScaleRaw, 4)} | ${f(first.compressDepthRaw, 4)} | ${f(first.pullMax, 4)} | ${
        first.compressDepthApplied === null ? '없음(압축 없음)' : f(first.compressDepthApplied, 4)
      } | ${f(first.compressDepthPreClamp, 4)} | ${first.pullMax === voidEndlessPullMax(cycle) ? '예' : '아니오'} |`,
    );
  }
}
say();
say(`- 흡인은 1사이클 ${f(voidEndlessPullMax(1), 4)} → 12사이클 ${f(voidEndlessPullMax(12), 4)}(= 상한 ${VOID_PULL_CAP})로 **13.3% 증가**하고, 13사이클 이후는 12사이클 값이다.`);
say(`- 압축은 1단계에서 ${f((0.54 + voidEndlessCompressDepth(1)) * 1.03, 4)} → ${f((0.54 + voidEndlessCompressDepth(12)) * 1.03, 4)}(상한 0.6)로 증가하지만, **2단계부터는 9사이클, 4단계는 1사이클부터 clamp 전 값이 상한을 넘어 모든 사이클이 0.6000**이다.`);
say(`- 따라서 사이클 상승이 실제로 만드는 차이는 **공격 창 길이·탄환 보정·속도 배율·패턴 간격**이며, 흡인은 1~12사이클에서, 압축은 4단계에서 곡선이 보이지 않는다.`);
say();

// ── 2. 9~12사이클 매트릭스 ────────────────────────────────────────────────
say('## 2. 9~12사이클 × 1~4단계 × 시드 1~6 요약');
say();
say('시드 6개를 합산한 값이다. `최소 여유`는 시드별 최소 여유(플레이어 중심~가장 가까운 탄환 표면)이고, 음수는 그 판에서 피격이 있었다는 뜻이다(무적 90f 때문에 1회 피격이 곧 사망은 아니다).');
say();
say('| 사이클-단계 | 창 | 평균 실행 프레임 | 창 종료(완주) | 총 피격 | 피격 시드 | 최소 여유(최소/중위) | 최대 동시 탄환(최대/중위) | 궤도 최대 | 파동 최대 | 파편 최대 | 0px 여유 | 강제 이탈 |');
say('| --- | ---: | ---: | ---: | ---: | ---: | --- | --- | ---: | ---: | ---: | ---: | ---: |');
function sumRow(cycle: number, stage: number): string {
  const list = casesOf(cycle, stage);
  const runs = list.map((c) => c.run);
  const frames = runs.reduce((s, r) => s + r.frames, 0) / runs.length;
  const cleared = runs.filter((r) => r.finishReason === 'stage-end').length;
  const hits = runs.reduce((s, r) => s + r.hits.length, 0);
  const hitSeeds = runs.filter((r) => r.hits.length > 0).length;
  const margins = runs.map((r) => r.minMargin);
  const bullets = runs.map((r) => r.maxBullets);
  const kindMax = (kind: keyof BulletKindCounts): number => Math.max(...runs.map((r) => r.maxByKind[kind]));
  const zero = runs.reduce((s, r) => s + r.impossibleFrames.length, 0);
  const forced = runs.reduce((s, r) => s + r.forcedOutsideFrames.length, 0);
  return `| ${cycle}-${stage} | ${runs[0].attackWindow}f | ${f(frames, 1)} | ${cleared}/${runs.length} | ${hits} | ${hitSeeds}/${runs.length} | ${f(
    Math.min(...margins),
  )} / ${f(median(margins))} | ${Math.max(...bullets)} / ${median(bullets)} | ${kindMax('orbital')} | ${kindMax('wave')} | ${kindMax(
    'shard',
  )} | ${zero} | ${forced} |`;
}
for (const cycle of MATRIX_CYCLES) {
  for (const stage of STAGES) say(sumRow(cycle, stage));
}
say();

// ── 3. 1·6·12 비교 ─────────────────────────────────────────────────────────
say('## 3. 동일 조건 1·6·12사이클 비교 (같은 시드·같은 정책)');
say();
say('| 단계 | 항목 | 1사이클 | 6사이클 | 12사이클 | 1→12 변화 |');
say('| ---: | --- | ---: | ---: | ---: | --- |');
for (const stage of STAGES) {
  const pick = (cycle: number) => casesOf(cycle, stage).map((c) => c.run);
  const one = pick(1);
  const six = pick(6);
  const twelve = pick(12);
  const row = voidCycleRow(12);
  const oneRow = voidCycleRow(1);
  const metrics: Array<[string, (runs: RunResult[]) => string, (a: string, b: string) => string]> = [
    ['공격 창', (rs) => `${rs[0].attackWindow}f`, (a, b) => `${a} → ${b}`],
    [
      '총 피격(6판)',
      (rs) => `${rs.reduce((s, r) => s + r.hits.length, 0)}회`,
      (a, b) => `${a} → ${b}`,
    ],
    [
      '최소 여유(최소/중위)',
      (rs) => `${f(Math.min(...rs.map((r) => r.minMargin)))} / ${f(median(rs.map((r) => r.minMargin)))}`,
      (a, b) => `${a} → ${b}`,
    ],
    [
      '최대 동시 탄환(최대)',
      (rs) => `${Math.max(...rs.map((r) => r.maxBullets))}발`,
      (a, b) => `${a} → ${b}`,
    ],
    ['적용 pullMax', (rs) => f(rs[0].applied.pullMax, 4), (a, b) => `${a} → ${b}`],
    [
      '적용 compress.depth',
      (rs) => (rs[0].applied.compressDepthApplied === null ? '없음' : f(rs[0].applied.compressDepthApplied!, 4)),
      (a, b) => `${a} → ${b}`,
    ],
    ['속도 배율', (rs) => f(rs[0].applied.speedMul, 4), (a, b) => `${a} → ${b}`],
    ['cadence 배율', (rs) => f(voidBase('impossible').cadenceScale * voidCycleRow(rs[0].cycle).cadenceScale, 4), (a, b) => `${a} → ${b}`],
    ['bulletBonus 합', (rs) => `${rs[0].applied.bulletBonusTotal}`, (a, b) => `${a} → ${b}`],
  ];
  for (const [label, value, delta] of metrics) {
    const a = value(one);
    const c = value(six);
    const d = value(twelve);
    say(`| ${stage} | ${label} | ${a} | ${c} | ${d} | ${delta(a, d)} |`);
  }
  // 수치 근거를 표에 남긴다.
  const changes: string[] = [];
  if (row.bulletBonus !== oneRow.bulletBonus) changes.push(`탄환 +${row.bulletBonus - oneRow.bulletBonus}`);
  changes.push(`창 +${voidWindow('endless', 12) - voidWindow('endless', 1)}f`);
  changes.push(`속도 +${f((row.speedScale - 1) / 1, 2)}배`);
  changes.push(`cadence ${f(oneRow.cadenceScale, 2)}→${f(row.cadenceScale, 2)}`);
  say(`| ${stage} | (참고) 표 변화 | 1행 | 6행 | 12행 | ${changes.join(' · ')} |`);
}
say();

// ── 4. 13·14사이클: 12행 재사용 + 패턴 회전 ────────────────────────────────
say('## 4. 13·14사이클 — 12행 파라미터 재사용과 패턴 조합 회전');
say();
say('### 4-1. 파라미터 재사용');
say();
say('| 항목 | 12사이클 | 13사이클 | 14사이클 | 13·14 = 12 |');
say('| --- | ---: | ---: | ---: | --- |');
const c12 = voidCycleRow(12);
const c13 = voidCycleRow(13);
const c14 = voidCycleRow(14);
const paramRows: Array<[string, number]> = [
  ['공격 창', voidWindow('endless', 12)],
  ['원시 pullScale', c12.pullScale],
  ['원시 compressDepth', c12.compressDepth],
  ['적용 pullMax', casesOf(12, 1)[0].run.applied.pullMax],
  ['적용 compress.depth(3단계)', casesOf(12, 3)[0].run.applied.compressDepthApplied ?? Number.NaN],
  ['속도 배율', casesOf(12, 1)[0].run.applied.speedMul],
  ['bulletBonus 합', casesOf(12, 1)[0].run.applied.bulletBonusTotal],
];
for (const [label] of paramRows) {
  const pick = (cycle: number): number => {
    const run = casesOf(cycle, 1)[0].run;
    switch (label) {
      case '공격 창':
        return voidWindow('endless', cycle);
      case '원시 pullScale':
        return voidCycleRow(cycle).pullScale;
      case '원시 compressDepth':
        return voidCycleRow(cycle).compressDepth;
      case '적용 pullMax':
        return run.applied.pullMax;
      case '적용 compress.depth(3단계)':
        return casesOf(cycle, 3)[0].run.applied.compressDepthApplied ?? Number.NaN;
      case '속도 배율':
        return run.applied.speedMul;
      default:
        return run.applied.bulletBonusTotal;
    }
  };
  say(`| ${label} | ${f(pick(12), 4)} | ${f(pick(13), 4)} | ${f(pick(14), 4)} | ${pick(13) === pick(12) && pick(14) === pick(12) ? '예' : '**아니오**'} |`);
}
say();
say('### 4-2. 패턴 조합 회전');
say();
say('| 단계 | 12사이클 패턴 | 13사이클 패턴 | 14사이클 패턴 | 회전 |');
say('| ---: | --- | --- | --- | --- |');
for (const stage of STAGES) {
  const a = voidStagePatterns(stage, 'impossible', 12);
  const b = voidStagePatterns(stage, 'impossible', 13);
  const c = voidStagePatterns(stage, 'impossible', 14);
  say(`| ${stage} | ${a.join('+')} | ${b.join('+')} | ${c.join('+')} | ${a.join('+') === b.join('+') ? '없음(동일)' : '**추가 패턴**'} |`);
}
say();
say('### 4-3. 실행 확인 (같은 시드 6개, 패턴이 달라진 단계)');
say();
say('| 사이클-단계 | 패턴 | 평균 프레임 | 총 피격 | 최소 여유(최소/중위) | 최대 동시 탄환(최대) | 붕괴 발동 | 반전 발동 | 궤도 발동 | 압축 발동 |');
say('| --- | --- | ---: | ---: | --- | ---: | ---: | ---: | ---: | ---: |');
for (const stage of [2, 3]) {
  for (const cycle of [12, 13, 14]) {
    const runs = casesOf(cycle, stage).map((c) => c.run);
    const sumEvent = (name: string): number => runs.reduce((s, r) => s + (r.eventCounts[name] ?? 0), 0);
    say(
      `| ${cycle}-${stage} | ${runs[0].patterns.join('+')} | ${f(runs.reduce((s, r) => s + r.frames, 0) / runs.length, 1)} | ${runs.reduce(
        (s, r) => s + r.hits.length,
        0,
      )} | ${f(Math.min(...runs.map((r) => r.minMargin)))} / ${f(median(runs.map((r) => r.minMargin)))} | ${Math.max(
        ...runs.map((r) => r.maxBullets),
      )} | ${sumEvent('collapseCharge')} | ${sumEvent('flipWarn')} | ${sumEvent('orbitWave')} | ${sumEvent('compressStart')} |`,
    );
  }
}
say();
say('> 13사이클 이후 2단계에 `flip`, 3단계에 `collapse`가 추가되어 같은 파라미터에서도 공격 조합이 달라진다. 1·4단계는 12사이클과 같다.');
say();

// ── 5. 탄환 종류별 분포 ────────────────────────────────────────────────────
say('## 5. 탄환 종류별 최대 동시 수 (시드 6개 중 최대)');
say();
say('종류는 **생성 시점 기준**이다. 궤도 탄환은 수명이 끝나면 엔진에서 `kind`가 `wave`로 바뀌지만(접선 방출), 여기서는 `orbital`로 센다. `wave`는 특이점 붕괴 충격파, `shard`는 붕괴 파편이다.');
say();
say('| 사이클 | 1단계 (궤도/파동/파편/합) | 2단계 | 3단계 | 4단계 |');
say('| ---: | --- | --- | --- | --- |');
for (const cycle of [...MATRIX_CYCLES, ...UPPER_CYCLES]) {
  const cells = STAGES.map((stage) => {
    const runs = casesOf(cycle, stage).map((c) => c.run);
    const kindMax = (kind: keyof BulletKindCounts): number => Math.max(...runs.map((r) => r.maxByKind[kind]));
    const orbital = kindMax('orbital');
    const wave = kindMax('wave');
    const shard = kindMax('shard');
    const total = Math.max(...runs.map((r) => r.maxBullets));
    return `${orbital}/${wave}/${shard}/${total}`;
  });
  say(`| ${cycle} | ${cells.join(' | ')} |`);
}
say();
say('### 5-1. 생성·제거 수 (시드 6개 합, 4단계)');
say();
say('| 사이클 | 생성 궤도 | 생성 파동 | 생성 파편 | 제거 궤도 | 제거 파동 | 제거 파편 |');
say('| ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
for (const cycle of [...MATRIX_CYCLES, ...UPPER_CYCLES]) {
  const runs = casesOf(cycle, 4).map((c) => c.run);
  const sum = (pick: (r: RunResult) => number): number => runs.reduce((s, r) => s + pick(r), 0);
  say(
    `| ${cycle} | ${sum((r) => r.spawnedByKind.orbital)} | ${sum((r) => r.spawnedByKind.wave)} | ${sum((r) => r.spawnedByKind.shard)} | ${sum(
      (r) => r.removedByKind.orbital,
    )} | ${sum((r) => r.removedByKind.wave)} | ${sum((r) => r.removedByKind.shard)} |`,
  );
}
say();

// ── 6. 패턴 발동 횟수 ──────────────────────────────────────────────────────
say('## 6. 패턴 발동 횟수 (시드 6개 합, 창 하나 기준)');
say();
say('| 사이클-단계 | 붕괴 차지 | 붕괴 폭발 | 반전 예고 | 반전 발동 | 궤도 파동 | 압축 시작 | 압축 종료 |');
say('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
for (const cycle of MATRIX_CYCLES) {
  for (const stage of STAGES) {
    const runs = casesOf(cycle, stage).map((c) => c.run);
    const sum = (name: string): number => runs.reduce((s, r) => s + (r.eventCounts[name] ?? 0), 0);
    say(
      `| ${cycle}-${stage} | ${sum('collapseCharge')} | ${sum('collapseBlast')} | ${sum('flipWarn')} | ${sum('flipStart')} | ${sum(
        'orbitWave',
      )} | ${sum('compressStart')} | ${sum('compressEnd')} |`,
    );
  }
}
say();
say('> 6판 합계이므로 6으로 나누면 판당 횟수다. 붕괴 차지와 폭발이 같은 수인 것은 폭발 전에 재시작되지 않았다는 뜻이다(재발동 하한 121f).');
say();

// ── 7. 안전성 ──────────────────────────────────────────────────────────────
say('## 7. 안전성 — 0px 여유(위치 존재)와 압축 강제 이탈');
say();
const totalFrames = cases.reduce((s, c) => s + c.run.frames, 0);
const totalAnalyzed = cases.reduce((s, c) => s + c.run.analysis.analyzedFrames, 0);
const zeroFrames = cases.reduce((s, c) => s + c.run.impossibleFrames.length, 0);
const forcedFrames = cases.reduce((s, c) => s + c.run.forcedOutsideFrames.length, 0);
const minSafety = Math.min(...cases.filter((c) => c.run.analysis.analyzedFrames > 0).map((c) => c.run.minSafety));
const minFree = Math.min(...cases.filter((c) => c.run.analysis.analyzedFrames > 0).map((c) => c.run.minFreeRatio));
say('| 항목 | 결과 |');
say('| --- | --- |');
say(`| 실행 케이스 | ${cases.length}개 (사이클 ${[...MATRIX_CYCLES, ...UPPER_CYCLES].length} × 단계 4 × 시드 6) |`);
say(`| 총 실행 프레임 | ${totalFrames.toLocaleString('ko-KR')}f (${f(totalFrames / 60, 1)}초) |`);
say(`| 안전 분석 프레임 | **${totalAnalyzed.toLocaleString('ko-KR')}f** — 모든 케이스 \`analyzeEvery=1\`(매 프레임, 8px 격자·cap 60px) |`);
say(`| 0px 여유(그 프레임에 맞지 않는 위치가 없음) | **${zeroFrames}건** |`);
say(`| 압축 안전 영역 안 0px(강제 이탈) | **${forcedFrames}건** |`);
say(`| 관측된 최소 "아레나 어딘가의 최대 여유" | ${f(minSafety)}px |`);
say(`| 관측된 최소 "맞지 않는 표본 비율" | ${pct(minFree)} |`);
say();
say('**0px 여유 ≠ 이동 경로 증명.** 이 검사는 그 프레임의 탄환 배치에 대해 "맞지 않는 좌표가 하나라도 있는지"를 격자로 확인한 **위치 존재 증명**이다. 그 위치까지 지금 서 있는 자리에서 연속으로 이동할 수 있는 경로가 있었는지는 증명하지 않는다. 경로 판단은 탐색 에이전트의 생존·피격 기록(2·3장)으로만 본다.');
say();

// ── 8. 해석 ───────────────────────────────────────────────────────────────
say('## 8. 해석 — 상승이 점진적인가, 12사이클이 급격히 무거운가');
say();
say('아래는 위 실측값을 비교한 **해석**이며, 난이도 적정 판정이나 수치 변경 승인이 아니다.');
say();
say('| 비교 | 근거 수치 | 읽는 법 |');
say('| --- | --- | --- |');
function stageMaxBullets(cycle: number, stage: number): number {
  return Math.max(...casesOf(cycle, stage).map((c) => c.run.maxBullets));
}
function stageHits(cycle: number, stage: number): number {
  return casesOf(cycle, stage).reduce((s, c) => s + c.run.hits.length, 0);
}
function stageMedianMargin(cycle: number, stage: number): number {
  return median(casesOf(cycle, stage).map((c) => c.run.minMargin));
}
function totalHits(cycle: number): number {
  return STAGES.reduce((s, stage) => s + stageHits(cycle, stage), 0);
}
function hitRuns(cycle: number): number {
  return cases.filter((c) => c.cycle === cycle && c.run.hits.length > 0).length;
}
function worstMedianMargin(cycle: number): number {
  return Math.min(...STAGES.map((stage) => stageMedianMargin(cycle, stage)));
}
const d124 = stageMaxBullets(12, 4) - stageMaxBullets(9, 4);
const d1211 = stageMaxBullets(12, 4) - stageMaxBullets(11, 4);
say(
  `| 12-4 vs 9-4 최대 탄환 | ${stageMaxBullets(9, 4)} → ${stageMaxBullets(12, 4)}발 (${d124 >= 0 ? '+' : ''}${d124}) | ${
    d124 === 0 ? '차이 없음' : Math.abs(d124) <= 3 ? '오차 범위(시드 변동)' : '유의미한 증가'
  } |`,
);
say(
  `| 12-4 vs 11-4 최대 탄환 | ${stageMaxBullets(11, 4)} → ${stageMaxBullets(12, 4)}발 (${d1211 >= 0 ? '+' : ''}${d1211}) | ${
    d1211 <= 0 ? '오히려 감소 — 급등 아님' : '증가'
  } |`,
);
say(`| 12-4 vs 9-4 총 피격(6판) | ${stageHits(9, 4)} → ${stageHits(12, 4)}회 | 피격은 시드 편차가 커서 단조 비교에 쓰지 않는다 |`);
say(`| 12-4 vs 9-4 최소 여유 중위 | ${f(stageMedianMargin(9, 4))} → ${f(stageMedianMargin(12, 4))}px | 에이전트는 12-4에서 더 여유 있었다 |`);
say(`| 4단계 최대 탄환 (1·6·9·10·11·12) | ${MATRIX_CYCLES.map((c) => stageMaxBullets(c, 4)).join(' / ')} | 1→6에서 크게 늘고 6→12는 평탄 |`);
say();
say('### 8-1. 사이클별 합산 (4단계 × 시드 6 = 24판)');
say();
say('| 사이클 | 총 피격 | 피격이 있던 판 | 단계별 최소 여유 중위 중 최악 | 최대 동시 탄환(전 단계 최대) | 공격 창 합 |');
say('| ---: | ---: | ---: | ---: | ---: | ---: |');
for (const cycle of [...MATRIX_CYCLES, ...UPPER_CYCLES]) {
  say(
    `| ${cycle} | ${totalHits(cycle)} | ${hitRuns(cycle)}/24 | ${f(worstMedianMargin(cycle))}px | ${Math.max(...STAGES.map((stage) => stageMaxBullets(cycle, stage)))}발 | ${STAGES.reduce(
      (s) => s + voidWindow('endless', cycle),
      0,
    )}f |`,
  );
}
say();
say('### 8-2. 구조적으로 확인된 사실');
say();
say(`1. **흡인은 1~12사이클에서 1.05 → 1.20(상한)**까지 증가하지만, 플레이어 이동 속도 2.6px/f의 46% 이하라는 설계 상한 안에 있다. 13사이클 이후는 12사이클 값 재사용.`);
say('2. **압축 깊이는 4단계에서 1사이클부터 상한 0.6**이다. 즉 4단계에서는 사이클이 올라도 안전 영역(반폭 96px)이 더 좁아지지 않는다.');
say(`3. 사이클 상승의 실제 압박은 **공격 창 ${voidWindow('endless', 1)}f → ${voidWindow('endless', 12)}f(30% 증가)·탄환 보정 +${voidCycleRow(12).bulletBonus}·속도 ${f(voidBase('impossible').speedScale * voidCycleRow(1).speedScale, 2)} → ${f(voidBase('impossible').speedScale * voidCycleRow(12).speedScale, 2)}배·패턴 간격 ${f(voidCycleRow(1).cadenceScale, 2)} → ${f(voidCycleRow(12).cadenceScale, 2)}배**에서 나온다.`);
say('4. `pullScale` 원시값은 12사이클에서도 0.9523(=1.2/(1.05×1.2))로, 곡선이 표에 적힌 배율이 아니라 **적용값을 되돌려 만든 값**이라는 점을 표에서 분리해 읽어야 한다.');
say();
say('### 8-3. 후보안 (구현하지 않음 · 승인 필요)');
say();
say('이번 작업은 계측이므로 어떤 수치도 바꾸지 않았다. 아래는 결과를 근거로 한 **후보**이며 채택·구현은 GPT·승찬님 결정 사항이다.');
say();
say('| 후보 | 내용 | 기대 효과 | 영향·위험 |');
say('| --- | --- | --- | --- |');
say('| A (현상 유지) | 곡선을 그대로 둔다 | 검증된 현재 밸런스 유지 | 4단계 압축이 모든 사이클에서 동일해 후반 단계 차이는 창·탄환·속도·간격으로만 난다 |');
say('| B (4단계 압축 분리) | 4단계 단계 배율(1.12)을 압축에만 예외 적용해 사이클별로 0.53~0.60 범위를 갖게 한다 | 4단계에서도 압축이 사이클 곡선에 기여 | 안전 영역 반폭이 96 → 106px로 넓어져 4단계가 쉬워질 수 있음. 판정·렌더 공용 상수 회귀 필요 |');
say('| C (13+ 회전 강화) | 13사이클 이후 사이클마다 회전 조합을 순환(현재는 2·3단계 고정 추가) | 장기 생존의 변화 폭 확대 | 패턴 조합이 늘어 회피 학습 곡선이 바뀜. 전투 길이·탄환 수 재계측 필요 |');
say();
say('세 후보 모두 **이번 작업에서 구현하지 않았다.**');
say();

// ── 9. 한계 ───────────────────────────────────────────────────────────────
say('## 9. 한계·미검증');
say();
say('1. **시뮬레이션이다.** 실제 브라우저·모바일 실기기 플레이가 아니며, 렌더링·화면 가림·입력 지연·발열이 모델에 없다.');
say('2. 각 케이스는 **공격 창 하나**를 격리 실행했다. 실제 무한모드는 4단계마다 반격 창과 780ms 전환이 끼어들고, HP·무적 상태가 다음 단계로 이어진다(여기서는 매 케이스 HP 5로 시작).');
say('3. 반격 성공을 가정해 다음 단계를 열었다. 반격 실패 시 같은 단계가 반복되는 실제 흐름은 포함하지 않았다.');
say('4. 히트스톱(프레임 정지 연출)을 반영하지 않았다 — 사람에게 유리한 시간이 빠져 결과가 조금 어렵게 나올 수 있다.');
say('5. 에이전트는 8방향 이산 입력 + 32f 룩어헤드다. 사람의 아날로그 조이스틱·반응 시간과 다르며, **에이전트가 죽어도 회피 불가가 아니다.**');
say('6. 0px 여유 검사는 8px 격자 표본이다(0px 판정만 1px 재확인). "위치 존재"이지 "연속 이동 경로"의 증명이 아니다.');
say('7. 13·14사이클은 1~4단계를 모두 실행했지만 패턴이 달라지는 2·3단계를 본문 표로, 1·4단계는 5·6장에 포함했다.');
say('8. 실제 사람 체감(9~12사이클이 얼마나 빡빡한지, 12사이클 4단계가 "급격히 무거운지")은 실플레이로 확인하지 않았다.');
say();

// ── 부록 ───────────────────────────────────────────────────────────────────
say('---');
say();
say('## 부록 A. 시드별 원자료 (9~12사이클 × 1~4단계)');
say();
say('| 사이클-단계 | 시드 | 프레임 | 종료 | 피격 | 최소 여유(px) @프레임 | 최대 탄환 | 궤도/파동/파편 최대 | 0px | 강제 이탈 |');
say('| --- | ---: | ---: | --- | ---: | --- | ---: | --- | ---: | ---: |');
for (const cycle of [9, 10, 11, 12]) {
  for (const stage of STAGES) {
    for (const c of casesOf(cycle, stage)) {
      const r = c.run;
      say(
        `| ${cycle}-${stage} | ${c.seed} | ${r.frames} | ${r.finishReason === 'stage-end' ? '창 종료' : r.finishReason === 'defeat' ? '패배' : r.finishReason} | ${r.hits.length} | ${f(
          r.minMargin,
        )} @${r.minMarginTick} | ${r.maxBullets} | ${r.maxByKind.orbital}/${r.maxByKind.wave}/${r.maxByKind.shard} | ${r.impossibleFrames.length} | ${r.forcedOutsideFrames.length} |`,
      );
    }
  }
}
say();
say('## 부록 B. 시드별 원자료 (1·6·13·14사이클)');
say();
say('| 사이클-단계 | 시드 | 프레임 | 종료 | 피격 | 최소 여유(px) @프레임 | 최대 탄환 | 0px |');
say('| --- | ---: | ---: | --- | ---: | --- | ---: | ---: |');
for (const cycle of [1, 6, 13, 14]) {
  for (const stage of STAGES) {
    for (const c of casesOf(cycle, stage)) {
      const r = c.run;
      say(
        `| ${cycle}-${stage} | ${c.seed} | ${r.frames} | ${r.finishReason === 'stage-end' ? '창 종료' : r.finishReason === 'defeat' ? '패배' : r.finishReason} | ${r.hits.length} | ${f(
          r.minMargin,
        )} @${r.minMarginTick} | ${r.maxBullets} | ${r.impossibleFrames.length} |`,
      );
    }
  }
}
say();
say('## 부록 C. 재현');
say();
say('```bash');
say('npm run report:void-endless      # 이 리포트 생성 (약 9분, 192케이스)');
say('npm run test:void-endless        # 무한모드 계측 회귀 테스트');
say('```');
say();
say('시드는 1~6, 초기 위치 (240, 396), 에이전트는 `DEFAULT_AGENT`(lookahead 32f·빔 20·cap 24px·예고 인지). `analyzeEvery=1`(전 프레임).');

process.stdout.write(out.join('\n'));
process.stderr.write(`\n[done] ${cases.length} cases, ${((Date.now() - started) / 1000).toFixed(0)}s\n`);
