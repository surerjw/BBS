/**
 * Void 무한모드 사이클 계측 회귀 테스트 (CMD-20261211-016).
 *
 * 실행: npm run test:void-endless
 * 검증 범위
 * - 무한모드 mods가 사이클 표·적용 공식을 그대로 따르는지(1·6·9·12·13·14사이클).
 * - 13·14사이클이 12사이클 파라미터를 재사용하고 2·3단계만 패턴이 회전하는지.
 * - 하네스가 무한모드 공격 창(450~594f)을 실제 표에서 읽어 그 길이만큼 실행하는지.
 * - 탄환 생성 시점 종류별 집계(궤도/파동/파편)가 합계와 일치하는지.
 * - 같은 시드 = 같은 실행(결정론).
 *
 * 계측 결과의 수치(최대 탄환 등)는 `npm run report:void-endless`가 원자료이며, 이 테스트는
 * 회귀(공식·창·분류·결정론)만 고정한다.
 */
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
  BULLET_KINDS,
  DEFAULT_AGENT,
  endlessMods,
  runDodge,
} from './voidDodgeHarness';

let passed = 0;
const failures: string[] = [];

function check(name: string, condition: boolean, detail?: unknown): void {
  if (condition) {
    passed += 1;
    return;
  }
  failures.push(`${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail)}`}`);
}

function equal(name: string, actual: unknown, expected: unknown): void {
  check(name, Object.is(actual, expected), { actual, expected });
}

const near = (a: number, b: number, eps = 1e-9): boolean => Math.abs(a - b) <= eps;

// ── 1. 사이클 표 → mods → 적용값 ────────────────────────────────────────────
{
  const base = voidBase('impossible');
  for (const cycle of [1, 6, 9, 10, 11, 12]) {
    const row = voidCycleRow(cycle);
    const mods = endlessMods(cycle);
    equal(`endless ${cycle}사이클 pullScale = 표 값`, mods.pullScale, row.pullScale);
    equal(`endless ${cycle}사이클 compressDepth = 표 값`, mods.compressDepth, row.compressDepth);
    equal(`endless ${cycle}사이클 speedScale = 표 값`, mods.speedScale, row.speedScale);
    equal(`endless ${cycle}사이클 cadenceScale = 표 값`, mods.cadenceScale, row.cadenceScale);
    equal(`endless ${cycle}사이클 공격 창 = 표 값`, voidWindow('endless', cycle), row.attackDuration);
    const appliedPull = voidPullMax('impossible', mods);
    check(
      `endless ${cycle}사이클 적용 pullMax = voidEndlessPullMax`,
      near(appliedPull, voidEndlessPullMax(cycle), 1e-12),
      { appliedPull, expected: voidEndlessPullMax(cycle) },
    );
    check(`endless ${cycle}사이클 pullMax ≤ 상한`, appliedPull <= VOID_PULL_CAP + 1e-12, appliedPull);
    // 표의 compressDepth는 clamp 전 가산값이다.
    check(
      `endless ${cycle}사이클 compressDepth = voidEndlessCompressDepth`,
      near(row.compressDepth, voidEndlessCompressDepth(cycle), 1e-12),
      { row: row.compressDepth, expected: voidEndlessCompressDepth(cycle) },
    );
    check(
      `endless ${cycle}사이클 1단계 압축 clamp 전 = (0.54 + raw) × 1.03`,
      near((base.compressDepth + row.compressDepth) * 1.03, (0.54 + row.compressDepth) * 1.03, 1e-12),
    );
    // 4단계는 1사이클부터 clamp 전 값이 상한을 넘는다(문서화된 사실).
    check(
      `endless ${cycle}사이클 4단계는 압축 상한 도달`,
      (base.compressDepth + row.compressDepth) * 1.12 >= 0.6,
      (base.compressDepth + row.compressDepth) * 1.12,
    );
  }
  check(
    '흡인 곡선 단조 증가(1→12)',
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].every((c) => voidEndlessPullMax(c) <= voidEndlessPullMax(c + 1) + 1e-12),
    [1, 6, 12].map((c) => voidEndlessPullMax(c)),
  );
  check('1사이클 흡인 = 불가능 기본 1.05', near(voidEndlessPullMax(1), 1.05, 1e-12), voidEndlessPullMax(1));
  check('12사이클 흡인 = 상한 1.20', near(voidEndlessPullMax(12), 1.2, 1e-12), voidEndlessPullMax(12));
}

// ── 2. 13·14사이클: 12행 재사용 + 패턴 회전 ────────────────────────────────
{
  const rows = [12, 13, 14, 20].map((c) => voidCycleRow(c));
  for (const key of ['attackDuration', 'pullScale', 'compressDepth', 'bulletBonus', 'speedScale', 'cadenceScale'] as const) {
    check(
      `13·14사이클 ${key} = 12행`,
      rows.every((row) => Object.is(row[key], rows[0][key])),
      rows.map((row) => row[key]),
    );
  }
  equal('13사이클 흡인 = 12사이클', voidEndlessPullMax(13), voidEndlessPullMax(12));
  equal('14사이클 흡인 = 12사이클', voidEndlessPullMax(14), voidEndlessPullMax(12));

  equal('무한 1단계 패턴(1~12사이클)', voidStagePatterns(1, 'impossible', 12).join('+'), 'collapse+flip');
  equal('무한 1단계 패턴(13사이클, 회전 없음)', voidStagePatterns(1, 'impossible', 13).join('+'), 'collapse+flip');
  equal('무한 2단계 패턴(12사이클)', voidStagePatterns(2, 'impossible', 12).join('+'), 'orbit+collapse');
  equal('무한 2단계 패턴(13사이클, +flip)', voidStagePatterns(2, 'impossible', 13).join('+'), 'orbit+collapse+flip');
  equal('무한 3단계 패턴(12사이클)', voidStagePatterns(3, 'impossible', 12).join('+'), 'compress+orbit+flip');
  equal(
    '무한 3단계 패턴(13사이클, +collapse)',
    voidStagePatterns(3, 'impossible', 13).join('+'),
    'compress+orbit+flip+collapse',
  );
  equal(
    '무한 4단계 패턴(13사이클, 회전 없음)',
    voidStagePatterns(4, 'impossible', 13).join('+'),
    'collapse+orbit+compress+flip',
  );
}

// ── 3. 무한모드 창 길이·종료·분류 ──────────────────────────────────────────
{
  const r = runDodge({ scenario: 'endless', cycle: 12, stage: 1, seed: 1 });
  equal('12-1 창 594f를 그대로 실행', r.frames, 594);
  equal('12-1 창 종료', r.finishReason, 'stage-end');
  equal('12-1 공격 창 = 표 값', r.attackWindow, voidWindow('endless', 12));
  equal('12-1 적용 pullMax 기록', r.applied.pullMax, voidEndlessPullMax(12));

  const r9 = runDodge({ scenario: 'endless', cycle: 9, stage: 4, seed: 2 });
  equal('9-4 창 538f를 그대로 실행', r9.frames, 538);
  equal('9-4 창 종료', r9.finishReason, 'stage-end');
  equal('9-4 적용 pullMax = voidEndlessPullMax(9)', r9.applied.pullMax, voidEndlessPullMax(9));
  check(
    '9-4 압축 적용값 = 상한 0.6',
    r9.applied.compressDepthApplied !== null && near(r9.applied.compressDepthApplied, 0.6, 1e-12),
    r9.applied.compressDepthApplied,
  );
  check('9-4 붕괴 폭발이 실제로 발생', (r9.eventCounts.collapseBlast ?? 0) > 0, r9.eventCounts.collapseBlast);
  check('9-4 궤도 파동이 실제로 발생', (r9.eventCounts.orbitWave ?? 0) > 0, r9.eventCounts.orbitWave);
}

// ── 4. 탄환 종류별 집계 ────────────────────────────────────────────────────
{
  const r = runDodge({ scenario: 'endless', cycle: 12, stage: 4, seed: 3, keepRecords: true });
  let mismatch = 0;
  for (const rec of r.records) {
    const sum = BULLET_KINDS.reduce((s, kind) => s + rec.byKind[kind], 0);
    if (sum !== rec.bullets) mismatch += 1;
  }
  equal('모든 프레임에서 종류별 합 = 전체 탄환 수', mismatch, 0);
  check('12-4 궤도 탄환이 실제로 존재', r.maxByKind.orbital > 0, r.maxByKind.orbital);
  check('12-4 파편이 실제로 존재', r.maxByKind.shard > 0, r.maxByKind.shard);
  check(
    '종류별 최대는 전체 최대보다 작거나 같다',
    BULLET_KINDS.every((kind) => r.maxByKind[kind] <= r.maxBullets),
    { maxByKind: r.maxByKind, maxBullets: r.maxBullets },
  );
  const spawned = BULLET_KINDS.reduce((s, kind) => s + r.spawnedByKind[kind], 0);
  const removed = BULLET_KINDS.reduce((s, kind) => s + r.removedByKind[kind], 0);
  check('생성 수 ≥ 제거 수(잔여 탄환이 남는다)', spawned >= removed, { spawned, removed });
  check('생성 수 = 제거 수 + 마지막 잔여', spawned - removed === r.records[r.records.length - 1].bullets, {
    spawned,
    removed,
    left: r.records[r.records.length - 1].bullets,
  });
}

// ── 4-1. 단계 시작 발동도 센다(계수 누락 회귀) ──────────────────────────
{
  const r = runDodge({ scenario: 'endless', cycle: 12, stage: 1, seed: 1, maxFrames: 40 });
  equal('창 첫 40f만 실행', r.frames, 40);
  equal('시작 패턴 발동이 붕괴 차지로 계수된다', r.eventCounts.collapseCharge, 1);
  equal('시작 패턴 발동이 반전 예고로 계수된다', r.eventCounts.flipWarn, 1);
  check(
    '폭발 횟수는 차지 횟수를 넘지 않는다',
    (r.eventCounts.collapseBlast ?? 0) <= (r.eventCounts.collapseCharge ?? 0),
    r.eventCounts,
  );
  const full = runDodge({ scenario: 'endless', cycle: 12, stage: 4, seed: 1 });
  check(
    '12-4 전창: 폭발 ≤ 차지',
    (full.eventCounts.collapseBlast ?? 0) <= (full.eventCounts.collapseCharge ?? 0),
    full.eventCounts,
  );
  check('12-4 전창: 붕괴가 최소 3회 차지', (full.eventCounts.collapseCharge ?? 0) >= 3, full.eventCounts.collapseCharge);
}

// ── 5. 결정론 ─────────────────────────────────────────────────────────────
{
  const a = runDodge({ scenario: 'endless', cycle: 11, stage: 3, seed: 4, maxFrames: 300 });
  const b = runDodge({ scenario: 'endless', cycle: 11, stage: 3, seed: 4, maxFrames: 300 });
  equal('같은 시드 = 같은 프레임', a.frames, b.frames);
  equal('같은 시드 = 같은 피격', a.hits.length, b.hits.length);
  equal('같은 시드 = 같은 최소 여유', a.minMargin, b.minMargin);
  equal('같은 시드 = 같은 최대 탄환', a.maxBullets, b.maxBullets);
}

// ── 결과 ──────────────────────────────────────────────────────────────────
if (failures.length > 0) {
  console.error(`✗ voidEndless ${failures.length}건 실패 / ${passed}건 통과`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`✓ voidEndless 무한모드 계측 테스트 ${passed}건 모두 통과`);
