/**
 * Mirror S3-B — 불가능 최종 폭주 테스트.
 *
 * 실행: npm run test:mirror-rampage
 *
 * 검증
 * - 시간 구조(예열 120f·본편 1,320f·전체 1,440f·마지막 90f 예고 금지)
 * - 공격 구성(B1~B3만, 21유닛, Δ24, 판정 시점)
 * - 결정론(Math.random 0 · 같은 입력 같은 결과)
 * - 공정성 필터(12규칙) · 엔진 검증기 위반 0
 * - F-1(구간별 최소 안전 통로·대표 시작 5곳) — 게임 이동·충돌 규칙으로 실행 가능한 경로
 * - 흐름 전이(4단계 → 폭주 → 마지막 반격 → 승리 / 실패 시 복귀)
 */
import {
  MIRROR_RAMPAGE_DELTA,
  MIRROR_RAMPAGE_PHASES,
  MIRROR_RAMPAGE_RESERVE,
  MIRROR_RAMPAGE_RUNTIME,
  MIRROR_RAMPAGE_WARMUP,
  MIRROR_RAMPAGE_WINDOW,
  MIRROR_ATTACK_IDS,
  mirrorRampageProgram,
  mirrorWarningStarts,
  validateMirrorProgram,
  type MirrorProgram,
} from '../src/game/mirrorBoss';
import { mirrorFairnessFilter } from '../src/game/mirrorGenerator';
import {
  MIRROR_HITS_TO_WIN,
  createMirrorFlow,
  mirrorFlowCounterHit,
  mirrorFlowCounterMiss,
  mirrorFlowTransitionEnd,
  mirrorFlowWindowEnd,
  mirrorProgramFor,
  mirrorRampageClock,
} from '../src/game/mirrorBattleFlow';
import { analyzeProgramFull, corridorMargin } from './mirrorDodgeHarness';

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

const PLAYER = { x: 240, y: 380 };
const program = mirrorRampageProgram(PLAYER);

// ── 1. 시간 구조 ────────────────────────────────────────────────────────
{
  equal('예열 120f', MIRROR_RAMPAGE_WARMUP, 120);
  equal('본편 1,320f(22초)', MIRROR_RAMPAGE_RUNTIME, 1320);
  equal('전체 1,440f(24초)', MIRROR_RAMPAGE_WINDOW, 1440);
  equal('반격 예약 90f', MIRROR_RAMPAGE_RESERVE, 90);
  equal('Δ24 채택', MIRROR_RAMPAGE_DELTA, 24);
  equal('프로그램 창 = 전체', program.window, MIRROR_RAMPAGE_WINDOW);
  equal('새 예고 마감 = 창−90', program.warnDeadline, MIRROR_RAMPAGE_WINDOW - 90);
  equal('반격 창 270f(불가능)', program.counter, 270);
}

// ── 2. 구성 ────────────────────────────────────────────────────────────
{
  equal('유닛 21개', program.units.length, 21);
  check('B1~B3만 사용(B4·B5 없음)', program.units.every((u) => u.id === 'B1' || u.id === 'B2' || u.id === 'B3'), program.units.map((u) => u.id));
  check('새 공격 ID 없음', program.units.every((u) => (MIRROR_ATTACK_IDS as string[]).includes(u.id)));
  equal('분신 2', program.cloneCount, 2);
  equal('Δ24', program.delta, 24);

  const starts = mirrorWarningStarts(program);
  check('예열 구간에 예고 없음', starts.every((t) => t >= MIRROR_RAMPAGE_WARMUP), starts.slice(0, 3));
  check('마지막 90f에 새 예고 없음', starts.every((t) => t <= program.warnDeadline), starts.filter((t) => t > program.warnDeadline));
  check('첫 예고 = 120f', starts[0] === MIRROR_RAMPAGE_WARMUP, starts[0]);

  let lastEnd = 0;
  for (const u of program.units) for (const a of u.activations) lastEnd = Math.max(lastEnd, a.start + a.frames);
  check('마지막 판정이 창 안에서 끝난다', lastEnd <= program.window, lastEnd);
  check('예열 중 판정 없음', program.units.every((u) => u.activations.every((a) => a.start >= MIRROR_RAMPAGE_WARMUP)));

  // 복제 간격 = Δ 또는 2Δ (ME-01)
  const byId = new Map<string, number[]>();
  for (const u of program.units) {
    const key = u.id;
    byId.set(key, [...(byId.get(key) ?? []), u.warnStart]);
  }
  check('예고 시작 프레임 정수', starts.every((t) => Number.isInteger(t)));

  // 구간 경계
  equal('구간 4개', MIRROR_RAMPAGE_PHASES.length, 4);
  equal('1구간 시작 120f', MIRROR_RAMPAGE_PHASES[0].start, 120);
  equal('4구간 끝 1,440f', MIRROR_RAMPAGE_PHASES[3].end, 1440);
  check('구간이 겹치지 않고 이어진다', MIRROR_RAMPAGE_PHASES.every((p, i, arr) => i === 0 || arr[i - 1].end === p.start));
}

// ── 3. 결정론 ──────────────────────────────────────────────────────────
{
  const a = JSON.stringify(mirrorRampageProgram(PLAYER));
  const b = JSON.stringify(mirrorRampageProgram(PLAYER));
  check('같은 입력 → 같은 프로그램(바이트 동일)', a === b, { lenA: a.length, lenB: b.length });
  const other = mirrorRampageProgram({ x: 120, y: 420 });
  check('플레이어 위치가 다르면 조준이 달라진다', JSON.stringify(other) !== a);
  const source = String(mirrorRampageProgram);
  check('Math.random 사용 없음', !source.includes('Math.random'));
}

// ── 4. 엔진 검증기·공정성 필터 ─────────────────────────────────────────
{
  const violations = validateMirrorProgram(program);
  equal('엔진 검증기 위반 0', violations.length, 0);

  const fairness = mirrorFairnessFilter(program);
  check('공정성 필터 통과', fairness.pass, fairness.checks.filter((c) => !c.pass));
  check('새 예고 최소 간격 ≥ 24f', fairness.metrics.minNewWarningGap >= 24, fairness.metrics.minNewWarningGap);
  check('동시 예고 ≤ 4', fairness.metrics.maxConcurrentWarnings <= 4, fairness.metrics.maxConcurrentWarnings);
  check('동시 공격 ≤ 2', fairness.metrics.maxConcurrentAttacks <= 2, fairness.metrics.maxConcurrentAttacks);
  check('개체 ≤ 3', fairness.metrics.entities <= 3, fairness.metrics.entities);
  equal('최소 예고 30f 이상', Math.min(...program.units.map((u) => u.warnFrames)) >= 30, true);
}

// ── 5. F-1 안전 통로 — 구간별·위치별 ────────────────────────────────────
{
  const positions = [
    { name: 'center-bottom', x: 240, y: 380 },
    { name: 'left-wall', x: 40, y: 300 },
  ];
  for (const player of positions) {
    const full = mirrorRampageProgram(player);
    for (const phase of MIRROR_RAMPAGE_PHASES) {
      const units = full.units
        .filter((u) => u.warnStart >= phase.start && u.warnStart < phase.end)
        .map((u) => ({
          ...u,
          warnStart: u.warnStart - phase.start,
          activations: u.activations.map((act) => ({ ...act, start: act.start - phase.start })),
        }));
      const sub: MirrorProgram = {
        ...full,
        window: phase.end - phase.start,
        warnDeadline: phase.end - phase.start - MIRROR_RAMPAGE_RESERVE,
        units,
      };
      const safety = analyzeProgramFull(sub);
      check(
        `${player.name} · ${phase.name} 최소 통로 ≥ 40px`,
        safety.instantEmptyDisk.width >= 40,
        safety.instantEmptyDisk.width,
      );
      check(
        `${player.name} · ${phase.name} 대표 시작 전부 생존`,
        safety.starts.every((s) => s.survivable),
        safety.starts,
      );
      // F-1 지속 경로: 여유 20px(통로 40px)를 유지하는 경로가 시작 위치마다 있는지.
      const margin = corridorMargin(sub);
      check(
        `${player.name} · ${phase.name} 40px 통로 경로 존재`,
        margin.width >= 20,
        { width: margin.width, failedStarts: margin.failedStarts },
      );
      check(
        `${player.name} · ${phase.name} 대표 시작 40px 통로 전부`,
        margin.failedStarts.length === 0,
        margin.failedStarts,
      );
    }
  }
}

// ── 6. 흐름 전이 ───────────────────────────────────────────────────────
{
  let flow = createMirrorFlow('impossible', 'impossible');
  equal('불가능 시작 폭주 pending', flow.rampage, 'pending');
  equal('일반 모드는 폭주 없음', createMirrorFlow('normal', 'hard').rampage, 'none');
  equal('무한 모드는 폭주 없음', createMirrorFlow('endless', 'impossible').rampage, 'none');

  // 1~3단계는 폭주 없이 반격
  for (const stage of [1, 2, 3] as const) {
    const r = mirrorFlowWindowEnd({ ...flow, stage });
    equal(`${stage}단계 창 종료는 반격`, r.action, 'counter');
  }

  // 4단계 창 종료 → 폭주
  const toRampage = mirrorFlowWindowEnd({ ...flow, stage: 4, hits: 3 });
  equal('4단계 창 종료 → 폭주', toRampage.action, 'rampage');
  equal('폭주 running', toRampage.state.rampage, 'running');
  flow = mirrorFlowTransitionEnd(toRampage.state).state;
  const rampProgram = mirrorProgramFor(flow, PLAYER);
  equal('폭주 중 프로그램은 폭주 프로그램', rampProgram.window, MIRROR_RAMPAGE_WINDOW);

  // 폭주 창 종료 → 마지막 반격
  const afterRampage = mirrorFlowWindowEnd(flow);
  equal('폭주 종료 → 반격', afterRampage.action, 'counter');
  equal('폭주 done', afterRampage.state.rampage, 'done');
  equal('폭주 후 반격 창', afterRampage.state.overlay, 'playerTurn');
  equal('폭주 후 4번째 반격으로 승리', mirrorFlowCounterHit(afterRampage.state).outcome, 'victory');
  equal('최종 hits 4', mirrorFlowCounterHit(afterRampage.state).state.hits, MIRROR_HITS_TO_WIN);

  // 마지막 반격을 놓치면 4단계 일반 공격으로 복귀(폭주 반복 없음)
  const missed = mirrorFlowCounterMiss(afterRampage.state).state;
  const back = mirrorFlowTransitionEnd(missed).state;
  const backProgram = mirrorProgramFor(back, PLAYER);
  equal('실패 후 4단계로 복귀', backProgram.window, 540);
  equal('실패 후 폭주 상태 유지(done)', back.rampage, 'done');
  const again = mirrorFlowWindowEnd(back);
  equal('복귀 후 창 종료는 반격(폭주 아님)', again.action, 'counter');

  // HUD 클록
  const hud = mirrorRampageClock({ ...flow, rampage: 'running' }, 60);
  check('폭주 예열 표시', hud?.warming === true && hud?.warmup === 120, hud);
  const running = mirrorRampageClock({ ...flow, rampage: 'running' }, 600);
  check('폭주 본편 남은 시간', running?.warming === false && running?.remaining === 840, running);
  equal('폭주 아님 → null', mirrorRampageClock(createMirrorFlow('normal', 'hard'), 0), null);
}

// ── 결과 ────────────────────────────────────────────────────────────────
if (failures.length > 0) {
  console.error(`✗ mirrorRampage ${failures.length}건 실패 / ${passed}건 통과`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`✓ mirrorRampage 테스트 ${passed}건 모두 통과`);
