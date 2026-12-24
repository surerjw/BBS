/**
 * Mirror 불가능 최종 폭주 테스트 (Beta 6.0.0).
 *
 * 실행: npm run test:mirror-rampage
 *
 * 검증
 * - 시간 구조(예열 120f·본편 1,320f·전체 1,440f·마지막 90f 새 예고 금지)
 * - 네 패턴이 모두 등장하고 동시 공격 규칙(현재≤2·잔존≤2·전체≤3)·특이점 단일·예고 30f 하한을 지키는가
 * - 결정론·공정성 필터·엔진 검증기 위반 0
 * - 폭주 구간의 순간 안전 통로(8px 격자 표본) ≥40px
 * - 흐름: 4단계 → 폭주 → 마지막 반격 → 승리 / 실패 시 복귀
 */
import {
  MIRROR_RAMPAGE_DELTA,
  MIRROR_RAMPAGE_PHASES,
  MIRROR_RAMPAGE_RESERVE,
  MIRROR_RAMPAGE_RUNTIME,
  MIRROR_RAMPAGE_WARMUP,
  MIRROR_RAMPAGE_WINDOW,
  mirrorConcurrencyAt,
  mirrorConcurrentAttacks,
  mirrorRampageProgram,
  validateMirrorProgram,
  type MirrorProgram,
} from '../src/game/mirrorBoss';
import { mirrorFairnessFilter, mirrorProgramHash } from '../src/game/mirrorGenerator';
import { frameClearance } from './mirrorDodgeHarness';
import {
  createMirrorFlow,
  mirrorFlowCounterHit,
  mirrorFlowCounterMiss,
  mirrorFlowTransitionEnd,
  mirrorFlowWindowEnd,
  mirrorProgramFor,
  mirrorRampageClock,
} from '../src/game/mirrorBattleFlow';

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
const rampage = mirrorRampageProgram(PLAYER);

// ── 1. 시간 구조 ───────────────────────────────────────────────────────────
equal('예열 120f', MIRROR_RAMPAGE_WARMUP, 120);
equal('본편 1,320f', MIRROR_RAMPAGE_RUNTIME, 1320);
equal('전체 1,440f(24초)', MIRROR_RAMPAGE_WINDOW, 1440);
equal('마지막 예약 90f', MIRROR_RAMPAGE_RESERVE, 90);
equal('폭주 Δ24', MIRROR_RAMPAGE_DELTA, 24);
equal('프로그램 창 1,440f', rampage.window, 1440);
equal('예고 마감 1,350f', rampage.warnDeadline, 1350);
equal('폭주 구간 4개', MIRROR_RAMPAGE_PHASES.length, 4);
check(
  '구간이 창을 빈틈없이 덮는다',
  MIRROR_RAMPAGE_PHASES.every((p, i) => (i === 0 ? p.start === MIRROR_RAMPAGE_WARMUP : p.start === MIRROR_RAMPAGE_PHASES[i - 1].end)) &&
    MIRROR_RAMPAGE_PHASES.at(-1)!.end === MIRROR_RAMPAGE_WINDOW,
  MIRROR_RAMPAGE_PHASES,
);

// ── 2. 공격 구성·규칙 ─────────────────────────────────────────────────────
{
  const v = validateMirrorProgram(rampage);
  check('엔진 검증 위반 0', v.length === 0, v.slice(0, 4));
  const fairness = mirrorFairnessFilter(rampage);
  check('공정성 필터 통과', fairness.pass, fairness.checks.filter((c) => !c.pass));
  equal('네 패턴 전부', new Set(rampage.units.map((u) => u.id)).size, 4);
  check('예열 120f에는 예고 없음', rampage.units.every((u) => u.warnStart >= MIRROR_RAMPAGE_WARMUP));
  check('마지막 90f 새 예고 없음', rampage.units.every((u) => u.warnStart <= MIRROR_RAMPAGE_WINDOW - MIRROR_RAMPAGE_RESERVE));
  let maxAtk = 0;
  let maxCurrent = 0;
  let maxResidual = 0;
  let tableBad = false;
  for (let t = 0; t < rampage.window; t += 1) {
    maxAtk = Math.max(maxAtk, mirrorConcurrentAttacks(rampage, t));
    const cc = mirrorConcurrencyAt(rampage, t);
    maxCurrent = Math.max(maxCurrent, cc.current);
    maxResidual = Math.max(maxResidual, cc.residualC1);
    if (cc.current > 2 || cc.residualC1 > 2 || cc.total > 3 || (cc.current === 2 && cc.residualC1 > 1)) tableBad = true;
  }
  check('폭주 현재 활성 ≤2·잔존 ≤2·전체 ≤3', !tableBad && maxCurrent <= 2 && maxResidual <= 2 && maxAtk <= 3, { maxCurrent, maxResidual, maxAtk });
  check('모든 판정이 창 안에서 끝남', rampage.units.every((u) => u.activations.every((a) => a.start + a.frames <= rampage.window)));
  check('예고 30f 이상', rampage.units.every((u) => u.warnFrames >= 30));
  const v1 = rampage.units.filter((u) => u.id === 'V1');
  check(
    '특이점 단일(창 겹침 0)',
    v1.every((u, i) => i === 0 || u.warnStart >= Math.max(...v1[i - 1].activations.map((a) => a.start + a.frames))),
    v1.map((u) => u.warnStart),
  );
}

// ── 3. 결정론 ─────────────────────────────────────────────────────────────
equal('같은 입력 → 같은 해시', mirrorProgramHash(rampage), mirrorProgramHash(mirrorRampageProgram(PLAYER)));

// ── 4. 구간별 순간 안전 통로(8px 격자 표본) ────────────────────────────────
{
  const samples: Array<{ frame: number; clearance: number }> = [];
  for (let t = 0; t < MIRROR_RAMPAGE_WINDOW; t += 10) {
    let best = -Infinity;
    for (let y = 14; y <= 466; y += 8) {
      for (let x = 14; x <= 466; x += 8) best = Math.max(best, frameClearance(rampage, t, x, y));
    }
    samples.push({ frame: t, clearance: best });
  }
  const worst = samples.reduce((a, b) => (b.clearance < a.clearance ? b : a), samples[0]);
  check('폭주 순간 통로 ≥40px', worst.clearance * 2 >= 40, { worst, width: worst.clearance * 2 });
}

// ── 5. 흐름 전이 ───────────────────────────────────────────────────────────
{
  const flow = { ...createMirrorFlow('impossible', 'impossible'), overlay: 'bossTurn' as const, stage: 4 as const, hits: 3 };
  const toRampage = mirrorFlowWindowEnd(flow);
  equal('4단계 → 폭주', toRampage.action, 'rampage');
  equal('폭주 running', toRampage.state.rampage, 'running');
  const program = mirrorProgramFor(toRampage.state, PLAYER);
  equal('폭주 프로그램 창', program.window, MIRROR_RAMPAGE_WINDOW);

  const clockEarly = mirrorRampageClock({ ...toRampage.state, overlay: 'bossTurn' }, 60);
  check('예열 중 표시', clockEarly?.warming === true, clockEarly);
  equal('예열 남은 시간', clockEarly?.remaining, MIRROR_RAMPAGE_WINDOW - 60);
  const clockLate = mirrorRampageClock({ ...toRampage.state, overlay: 'bossTurn' }, 800);
  check('본편 중 표시', clockLate?.warming === false);
  equal('폭주 종료 후 clock null', mirrorRampageClock({ ...toRampage.state, rampage: 'done', overlay: 'playerTurn' }, 1500), null);

  const after = mirrorFlowWindowEnd({ ...toRampage.state, overlay: 'bossTurn' });
  equal('폭주 끝 → 마지막 반격', after.action, 'counter');
  const win = mirrorFlowCounterHit(after.state);
  equal('마지막 반격 성공 = 승리', win.outcome, 'victory');
  const miss = mirrorFlowCounterMiss(after.state);
  equal('마지막 반격 실패 → 전환', miss.state.overlay, 'transition');
  equal('실패 뒤 4단계 복귀', mirrorFlowTransitionEnd(miss.state).state.stage, 4);
  void flow;
}
void (null as unknown as MirrorProgram);

// ── 결과 ────────────────────────────────────────────────────────────────────
if (failures.length > 0) {
  console.error(`✗ mirrorRampage ${failures.length}건 실패 / ${passed}건 통과`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`✓ mirrorRampage 테스트 ${passed}건 모두 통과`);
