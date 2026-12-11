/**
 * `src/game/chronoCurve.ts` · `src/game/modes.ts` 표기 단위 테스트.
 *
 * 실행: npm run test:chrono
 * esbuild로 번들한 뒤 node로 실행한다(별도 테스트 프레임워크 의존성 없음).
 *
 * 검증 범위(CMD-20261211-008)
 * - 1~12사이클 표 수치 경계, 13사이클 이후 상한 재사용 + 구성 회전
 * - 상태 전이 1→2, 11→12, 12→13, 역행 중복 증가 방지, 재시작
 * - 구 기록 호환 표기(`N사이클 4단계 · 구 기준` / `1사이클 S단계`)
 */
import {
  CYCLE_12_CLEAR_CYCLE,
  ENDLESS_TABLE_MAX_CYCLE,
  chronoCycleHeadline,
  chronoCycleRow,
  chronoReachLabel,
  chronoStageSpec,
  initialChronoProgress,
  onAttackWindowEnd,
  onCounterResolved,
  onReversalEnd,
  type ChronoProgress,
} from '../src/game/chronoCurve';
import { formatReach } from '../src/game/modes';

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

// ── 사이클 표 ────────────────────────────────────────────────────────────
equal('표는 12사이클까지', ENDLESS_TABLE_MAX_CYCLE, 12);

const DURATIONS = [450, 480, 510, 540, 570, 600, 630];
const INTERVALS = [96, 93, 90, 87, 84, 80, 78];

for (let cycle = 1; cycle <= ENDLESS_TABLE_MAX_CYCLE; cycle += 1) {
  const row = chronoCycleRow(cycle);
  equal(`${cycle}사이클 번호`, row.cycle, cycle);
  check(`${cycle}사이클 이름 있음`, row.label.length > 0);
  for (let stageNo = 1; stageNo <= 4; stageNo += 1) {
    const spec = chronoStageSpec(cycle, stageNo);
    check(`${cycle}-${stageNo} 조합 비어있지 않음`, spec.combo.length >= 1 && spec.combo.length <= 4, spec.combo);
    check(`${cycle}-${stageNo} 창 길이 표 안`, DURATIONS.includes(spec.duration), spec.duration);
    check(`${cycle}-${stageNo} 간격 표 안`, INTERVALS.includes(spec.waveInterval), spec.waveInterval);
    check(`${cycle}-${stageNo} 강도 1~4`, spec.intensity >= 1 && spec.intensity <= 4);
    check(`${cycle}-${stageNo} 조합 중복 없음`, new Set(spec.combo).size === spec.combo.length, spec.combo);
  }
  if (cycle >= 2) check(`${cycle}사이클 4단계는 2조합 이상`, chronoStageSpec(cycle, 4).combo.length >= 2);
}

// 1사이클은 네 패턴을 하나씩 소개한다.
equal('1-1 시곗바늘', chronoStageSpec(1, 1).combo.join(','), 'hands');
equal('1-2 방사형', chronoStageSpec(1, 2).combo.join(','), 'radial');
equal('1-3 모래시계', chronoStageSpec(1, 3).combo.join(','), 'hourglass');
equal('1-4 검격', chronoStageSpec(1, 4).combo.join(','), 'blades');
// 12사이클 4단계만 4조합.
equal('12-4 4조합', chronoStageSpec(12, 4).combo.length, 4);
// 12클리어 기준 사이클.
equal('12클리어 기준', CYCLE_12_CLEAR_CYCLE, 12);

// 11→12 경계: 12사이클 값이 상한이다.
equal('12-1 창 630', chronoStageSpec(12, 1).duration, 630);
equal('12-1 간격 78', chronoStageSpec(12, 1).waveInterval, 78);
equal('12-1 강도 4', chronoStageSpec(12, 1).intensity, 4);

// 13사이클 이후: 수치는 12사이클 고정, 구성만 회전.
for (const cycle of [13, 14, 15, 16, 24]) {
  const row = chronoCycleRow(cycle);
  check(`${cycle}사이클 이름`, row.label.length > 0);
  for (let stageNo = 1; stageNo <= 4; stageNo += 1) {
    const spec = chronoStageSpec(cycle, stageNo);
    equal(`${cycle}-${stageNo} 창 630 고정`, spec.duration, 630);
    equal(`${cycle}-${stageNo} 간격 78 고정`, spec.waveInterval, 78);
    equal(`${cycle}-${stageNo} 강도 4 고정`, spec.intensity, 4);
    if (stageNo === 4) {
      equal(`${cycle}-4 4조합 고정`, spec.combo.length, 4);
    } else {
      check(`${cycle}-${stageNo} 검증 조합만`, spec.combo.join(',') !== '' && spec.combo.length >= 2, spec.combo);
    }
  }
}
check('13사이클 구성 회전', chronoStageSpec(13, 1).combo.join(',') !== chronoStageSpec(14, 1).combo.join(','));

equal('13사이클 헤드라인', chronoCycleHeadline(13), '끝없는 고리');
equal('12사이클 헤드라인', chronoCycleHeadline(12), '마지막 고리');

// ── 상태 전이 ────────────────────────────────────────────────────────────
equal('초기 상태', JSON.stringify(initialChronoProgress()), JSON.stringify({ cycle: 1, stageNo: 1, reversalArmed: false }));

function windowEnd(p: ChronoProgress) {
  return onAttackWindowEnd(p);
}

let p = initialChronoProgress();
let t = windowEnd(p);
equal('1단계 종료 → 2단계', t.kind === 'nextStage' ? t.progress.stageNo : -1, 2);
if (t.kind === 'nextStage') p = t.progress;
t = windowEnd(p);
equal('2단계 종료 → 3단계', t.kind === 'nextStage' ? t.progress.stageNo : -1, 3);
if (t.kind === 'nextStage') p = t.progress;
t = windowEnd(p);
equal('3단계 종료 → 반격', t.kind, 'counter');
equal('반격 중 단계는 3 유지', t.progress.stageNo, 3);
p = onCounterResolved(t.progress);
equal('반격 종료 → 4단계', p.stageNo, 4);
t = windowEnd(p);
equal('4단계 종료 → 사이클 종료', t.kind, 'endCycle');
equal('1사이클은 12클리어 아님', t.kind === 'endCycle' ? t.cycle12Cleared : true, false);
equal('역행 잠금 설정', t.progress.reversalArmed, true);
// 역행 중에는 공격 창 종료가 다시 불리지 않지만, 잠금 상태에서 역행이 끝난다.
p = onReversalEnd(t.progress);
equal('역행 종료 → 2사이클 1단계', `${p.cycle}-${p.stageNo}`, '2-1');
equal('역행 잠금 해제', p.reversalArmed, false);
// 중복 호출(이중 프레임/탭 복귀) 은 사이클을 두 번 올리지 않는다.
const again = onReversalEnd(p);
equal('역행 중복 호출 무시', `${again.cycle}-${again.stageNo}`, '2-1');

// 재시작: 초기 상태로 돌아간다.
equal('재시작 상태', JSON.stringify(initialChronoProgress()), JSON.stringify({ cycle: 1, stageNo: 1, reversalArmed: false }));

// ── 11→12→13 전체 시뮬레이션 ────────────────────────────────────────────
p = initialChronoProgress();
let clearedCount = 0;
let sawCycle12 = false;
const seen: string[] = [];
for (let guard = 0; guard < 200; guard += 1) {
  if (p.cycle === 12 && p.stageNo === 1) sawCycle12 = true;
  const step = onAttackWindowEnd(p);
  if (step.kind === 'nextStage') {
    p = step.progress;
    continue;
  }
  if (step.kind === 'counter') {
    p = onCounterResolved(step.progress);
    continue;
  }
  if (step.cycle12Cleared) clearedCount += 1;
  seen.push(`${step.progress.cycle}사이클 종료`);
  const next = onReversalEnd(step.progress);
  // 역행 도중 실수로 한 번 더 호출되는 상황도 재현한다.
  const duplicate = onReversalEnd(next);
  if (duplicate.cycle !== next.cycle) throw new Error('역행 중복 증가');
  p = next;
  if (p.cycle === 13) break;
}
equal('12클리어 이벤트 1회', clearedCount, 1);
equal('12사이클 도달', sawCycle12, true);
equal('12→13 전환', `${p.cycle}-${p.stageNo}`, '13-1');
equal('사이클 종료 로그 12회', seen.length, 12);
equal('마지막 로그', seen[seen.length - 1], '12사이클 종료');

// 11→12 경계 단독 확인
p = { cycle: 11, stageNo: 4, reversalArmed: false };
t = windowEnd(p);
equal('11사이클 종료는 클리어 아님', t.kind === 'endCycle' ? t.cycle12Cleared : true, false);
p = onReversalEnd(t.progress);
equal('11→12', `${p.cycle}-${p.stageNo}`, '12-1');

// 13사이클 이후도 계속 진행된다.
p = { cycle: 13, stageNo: 4, reversalArmed: false };
t = windowEnd(p);
equal('13사이클 종료도 클리어 아님', t.kind === 'endCycle' ? t.cycle12Cleared : true, false);
p = onReversalEnd(t.progress);
equal('13→14', `${p.cycle}-${p.stageNo}`, '14-1');

// 표기
equal('도달 표기', chronoReachLabel(3, 2), '3사이클 2단계');

// ── 기록 호환 표기 ──────────────────────────────────────────────────────
equal('구 기록 반복1 stage1', formatReach('chrono', 1, 1), '1사이클 1단계');
equal('구 기록 반복1 stage4', formatReach('chrono', 1, 4), '1사이클 4단계');
equal('구 기록 반복2', formatReach('chrono', 2, 4), '2사이클 4단계 · 구 기준');
equal('구 기록 반복7', formatReach('chrono', 7, 4), '7사이클 4단계 · 구 기준');
equal('신 기록 2사이클 1단계', formatReach('chrono', 2, 1, 2), '2사이클 1단계');
equal('신 기록 13사이클 3단계', formatReach('chrono', 13, 3, 2), '13사이클 3단계');
equal('기어 표기 유지', formatReach('gearknight', 2, 3), '2사이클 3단계');
equal('보이드 표기 유지', formatReach('void', 4, 2), '4사이클 2단계');

// ── 결과 ────────────────────────────────────────────────────────────────
if (failures.length > 0) {
  console.error(`\n✗ chronoCurve 테스트 실패 ${failures.length}건 / 통과 ${passed}건`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log(`✓ chronoCurve 테스트 통과 ${passed}건`);
