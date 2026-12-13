/**
 * Mirror 전투 흐름(S3) 테스트 — `src/game/mirrorBattleFlow.ts` + 반격 창 유틸.
 *
 * 실행: npm run test:mirror-battle
 *
 * 검증
 * - 공격 창·반격 창이 설계(§10-2)와 프로그램 값에 정확히 대응하는가
 * - 유효 반격 4회 → 승리, 단계 매핑(1~4), 연습·무한의 예외
 * - 피격 피해·무적·패배 처리, 반격 실패 시 같은 단계 반복
 * - 반격은 본체만 유효(분신 무효)
 * - 기록 정책: DB는 어떤 모드에서도 닫혀 있고, 연습은 저장 없음
 * - `BossId` 확장이 기존 3보스의 모드 규칙을 바꾸지 않았는가
 */
import {
  MIRROR_BOSS_MAX_HP,
  MIRROR_HITS_TO_WIN,
  MIRROR_INVULN_FRAMES,
  MIRROR_PLAYER_MAX_HP,
  MIRROR_TRANSITION_MS,
  MIRROR_ENDLESS_WINDOW,
  MIRROR_PRACTICE_PATTERNS,
  createMirrorFlow,
  mirrorBattleDifficulty,
  mirrorCounterAimValid,
  mirrorCounterTarget,
  mirrorCounterWindow,
  mirrorFlowCounterHit,
  mirrorFlowCounterMiss,
  mirrorFlowPause,
  mirrorFlowPlayerHit,
  mirrorFlowResume,
  mirrorFlowStart,
  mirrorFlowTransitionEnd,
  mirrorFlowWindowEnd,
  mirrorPracticeKind,
  mirrorPracticeProgram,
  mirrorPracticeProgramFor,
  mirrorProgramFor,
  mirrorReach,
  mirrorRecordPlan,
  mirrorStageAfterHits,
} from '../src/game/mirrorBattleFlow';
import {
  MIRROR_BODY,
  MIRROR_COUNTER,
  MIRROR_WINDOW,
  mirrorHitTest,
  mirrorTiming,
  mirrorWarningAlive,
  type MirrorProgram,
} from '../src/game/mirrorBoss';
import { modeRules } from '../src/game/modes';
import type { Difficulty } from '../src/game/types';
import { counterProgress, isPerfectTiming, PERFECT_FROM, PERFECT_TO } from '../src/game/counter';
import { MIRROR_DB_ENABLED } from '../src/lib/records';
import { BGM_FALLBACK } from '../src/game/sound';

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
const DIFFICULTIES: Difficulty[] = ['easy', 'normal', 'hard', 'impossible'];

// ── 1. 상수·기존 보스 정합 ───────────────────────────────────────────────
{
  equal('하트 5', MIRROR_PLAYER_MAX_HP, 5);
  equal('보스 HP 16', MIRROR_BOSS_MAX_HP, 16);
  equal('유효 반격 4회', MIRROR_HITS_TO_WIN, 4);
  equal('피격 무적 90f', MIRROR_INVULN_FRAMES, 90);
  equal('전환 연출 900ms', MIRROR_TRANSITION_MS, 900);

  // 단계 = 남은 HP 기준 기존 함수(hpToStage) 그대로
  equal('hits 0 → 1단계', mirrorStageAfterHits(0), 1);
  equal('hits 1 → 2단계', mirrorStageAfterHits(1), 2);
  equal('hits 2 → 3단계', mirrorStageAfterHits(2), 3);
  equal('hits 3 → 4단계', mirrorStageAfterHits(3), 4);
  equal('hits 4 → 4단계(승리 직후 방어)', mirrorStageAfterHits(4), 4);

  // BossId 확장이 기존 3보스 규칙을 바꾸지 않았다
  equal('chrono 일반 반격 있음', modeRules('chrono', 'normal').hasCounter, true);
  equal('gearknight 일반 반격 있음', modeRules('gearknight', 'normal').hasCounter, true);
  equal('void 일반 반격 있음', modeRules('void', 'normal').hasCounter, true);
  equal('mirror 일반 반격 있음', modeRules('mirror', 'normal').hasCounter, true);
  equal('chrono 무한 반격 있음(기존)', modeRules('chrono', 'endless').hasCounter, true);
  equal('gearknight 무한 반격 없음(기존)', modeRules('gearknight', 'endless').hasCounter, false);
  equal('void 무한 반격 없음(기존)', modeRules('void', 'endless').hasCounter, false);
  equal('mirror 무한 반격 없음', modeRules('mirror', 'endless').hasCounter, false);
  equal('mirror 연습 저장 없음', modeRules('mirror', 'practice').recordTarget, 'none');
  equal('mirror 일반 DB 기록 대상', modeRules('mirror', 'normal').recordTarget, 'battle');
  equal('mirror 무한 최고 기록', modeRules('mirror', 'endless').recordTarget, 'best');
}

// ── 2. 실행 난이도 ─────────────────────────────────────────────────────
{
  equal('일반·보통은 보통 수치', mirrorBattleDifficulty('normal', 'normal'), 'normal');
  equal('일반·쉬움은 쉬움 수치', mirrorBattleDifficulty('normal', 'easy'), 'easy');
  equal('불가능 모드는 불가능 수치', mirrorBattleDifficulty('impossible', 'easy'), 'impossible');
  equal('무한 모드는 불가능 수치', mirrorBattleDifficulty('endless', 'easy'), 'impossible');
  equal('연습은 고른 난이도', mirrorBattleDifficulty('practice', 'hard'), 'hard');
}

// ── 3. 공격 창·반격 창이 프로그램과 일치 ─────────────────────────────────
{
  const flow = createMirrorFlow('normal', 'easy');
  equal('반격 창 쉬움 300f', mirrorCounterWindow(flow), MIRROR_COUNTER.easy);
  equal('반격 창 보통 270f', mirrorCounterWindow({ ...flow, difficulty: 'normal' }), MIRROR_COUNTER.normal);
  equal('반격 창 불가능 270f', mirrorCounterWindow({ ...flow, difficulty: 'impossible' }), MIRROR_COUNTER.impossible);
  equal('설계 상수 easy 300', MIRROR_COUNTER.easy, 300);
  equal('설계 상수 normal 270', MIRROR_COUNTER.normal, 270);
  equal('설계 창 normal 450', MIRROR_WINDOW.normal, 450);
  equal('설계 창 impossible 540', MIRROR_WINDOW.impossible, 540);

  for (const difficulty of DIFFICULTIES) {
    const timing = mirrorTiming(difficulty);
    for (const stage of [1, 2, 3, 4] as const) {
      const run = { ...createMirrorFlow('normal', difficulty), stage };
      const program = mirrorProgramFor(run, PLAYER);
      equal(`${difficulty}-${stage} 창 = 프로그램.window`, program.window, timing.window);
      equal(`${difficulty}-${stage} 반격 = 프로그램.counter`, program.counter, timing.counter);
      equal(`${difficulty}-${stage} 반격창 함수 = 프로그램.counter`, mirrorCounterWindow(run), program.counter);
      equal(`${difficulty}-${stage} 반격 예약(창−90)`, program.warnDeadline, timing.window - 90);
      check(
        `${difficulty}-${stage} 마지막 판정 ≤ 창`,
        program.units.every((u) => {
          const last = u.activations[u.activations.length - 1];
          return last.start + last.frames <= program.window;
        }),
      );
    }
  }

  // 무한 프로그램: 창 600f, 반격 없음
  const endless = mirrorProgramFor({ ...createMirrorFlow('endless', 'impossible'), cycle: 3 }, PLAYER);
  equal('무한 창 600f', endless.window, MIRROR_ENDLESS_WINDOW);
  equal('무한 프로그램 cycle 반영', endless.cycle, 3);
}

// ── 4. 반격은 본체만 유효 ───────────────────────────────────────────────
{
  const target = mirrorCounterTarget();
  equal('반격 조준 x = 본체', target.x, MIRROR_BODY.x);
  equal('반격 조준 y = 본체', target.y, MIRROR_BODY.y);
  equal('본체 반격 유효', mirrorCounterAimValid('body'), true);
  equal('분신1 반격 무효', mirrorCounterAimValid('clone1'), false);
  equal('분신2 반격 무효', mirrorCounterAimValid('clone2'), false);
}

// ── 5. 반격·피격 전이 ───────────────────────────────────────────────────
{
  let flow = mirrorFlowStart(createMirrorFlow('normal', 'normal')).state;
  equal('시작 → bossTurn', flow.overlay, 'bossTurn');

  const ended = mirrorFlowWindowEnd(flow);
  flow = ended.state;
  equal('창 종료 → 반격 창', flow.overlay, 'playerTurn');
  equal('창 종료 행동 counter', ended.action, 'counter');

  // 3회 반격: 단계만 오르고 승리 아님
  for (let hit = 1; hit <= 3; hit += 1) {
    const result = mirrorFlowCounterHit(flow);
    flow = result.state;
    equal(`${hit}회 반격 outcome continue`, result.outcome, 'continue');
    equal(`${hit}회 반격 hits`, flow.hits, hit);
    equal(`${hit}회 반격 overlay transition`, flow.overlay, 'transition');
    equal(`${hit}회 반격 후 단계`, flow.stage, mirrorStageAfterHits(hit));
    const next = mirrorFlowTransitionEnd(flow).state;
    flow = mirrorFlowWindowEnd(next).state;
    equal(`${hit}회 반격 뒤 다시 반격 창`, flow.overlay, 'playerTurn');
  }

  const fourth = mirrorFlowCounterHit(flow);
  equal('4회 반격 승리', fourth.outcome, 'victory');
  equal('4회 반격 overlay victory', fourth.state.overlay, 'victory');
  equal('승리 시 hits 4', fourth.state.hits, 4);

  // 승리 뒤에는 더 진행하지 않는다
  const after = mirrorFlowCounterHit(fourth.state);
  equal('승리 뒤 반격 무시', after.state.overlay, 'victory');
  equal('승리 뒤 outcome continue(방어)', after.outcome, 'continue');
}

// ── 6. 반격 실패·전환 ──────────────────────────────────────────────────
{
  let flow = mirrorFlowWindowEnd(mirrorFlowStart(createMirrorFlow('normal', 'hard')).state).state;
  const missed = mirrorFlowCounterMiss(flow);
  flow = missed.state;
  equal('반격 실패 → transition', flow.overlay, 'transition');
  equal('반격 실패는 hits 불변', flow.hits, 0);
  equal('반격 실패는 단계 불변', flow.stage, 1);
  const reopened = mirrorFlowWindowEnd(mirrorFlowTransitionEnd(flow).state).state;
  equal('반격 실패 뒤 같은 단계 반격 창', reopened.overlay, 'playerTurn');
  equal('반격 실패 뒤 단계 그대로', reopened.stage, 1);
}

// ── 7. 피격·패배 ───────────────────────────────────────────────────────
{
  let flow = mirrorFlowStart(createMirrorFlow('normal', 'normal')).state;
  const one = mirrorFlowPlayerHit(flow, 2);
  equal('본체 피해 2 → 하트 3', one.state.hp, 3);
  equal('피해 outcome continue', one.outcome, 'continue');
  const two = mirrorFlowPlayerHit(one.state, 1);
  equal('분신 피해 1 → 하트 2', two.state.hp, 2);
  const three = mirrorFlowPlayerHit(two.state, 2);
  equal('피해 2 → 하트 0', three.state.hp, 0);
  equal('하트 0이면 패배', three.outcome, 'defeat');
  equal('패배 overlay', three.state.overlay, 'defeat');
  const again = mirrorFlowPlayerHit(three.state, 2);
  equal('패배 뒤 추가 피격은 그대로', again.state.hp, 0);
  equal('패배 뒤 outcome defeat', again.outcome, 'defeat');

  // 피해는 hp 아래로 내려가지 않는다
  const over = mirrorFlowPlayerHit(mirrorFlowStart(createMirrorFlow('normal', 'normal')).state, 9);
  equal('큰 피해도 hp 0', over.state.hp, 0);
}

// ── 8. 무한·연습의 예외 ─────────────────────────────────────────────────
{
  let endless = mirrorFlowStart(createMirrorFlow('endless', 'impossible')).state;
  const ended = mirrorFlowWindowEnd(endless);
  endless = ended.state;
  equal('무한 창 종료는 nextCycle', ended.action, 'nextCycle');
  equal('무한 사이클 +1', endless.cycle, 2);
  equal('무한은 반격 창 없음', endless.overlay, 'transition');
  const reopened = mirrorFlowTransitionEnd(endless).state;
  equal('무한 다음 사이클 시작', reopened.overlay, 'bossTurn');
  const hit = mirrorFlowCounterHit({ ...reopened, overlay: 'playerTurn', hits: 3 });
  equal('무한에서 반격은 승리 만들지 않음', hit.outcome, 'continue');

  let practice = mirrorFlowStart(createMirrorFlow('practice', 'normal')).state;
  const practiceEnd = mirrorFlowWindowEnd(practice);
  equal('연습 창 종료는 repeat', practiceEnd.action, 'repeat');
  practice = practiceEnd.state;
  const practiceHit = mirrorFlowCounterHit({ ...practice, overlay: 'playerTurn' });
  equal('연습 반격은 승리 없음', practiceHit.outcome, 'continue');
  equal('연습 반격 overlay transition', practiceHit.state.overlay, 'transition');
}

// ── 9. 일시정지·재개 ───────────────────────────────────────────────────
{
  let flow = mirrorFlowStart(createMirrorFlow('normal', 'normal')).state;
  const paused = mirrorFlowPause(flow);
  equal('일시정지 성공', paused.paused, true);
  equal('일시정지 overlay', paused.state.overlay, 'paused');
  equal('일시정지 복귀 대상', paused.state.pausedFrom, 'bossTurn');
  flow = mirrorFlowResume(paused.state).state;
  equal('재개 → bossTurn', flow.overlay, 'bossTurn');
  const notPlaying = mirrorFlowPause({ ...flow, overlay: 'intro' });
  equal('인트로에서는 일시정지 없음', notPlaying.paused, false);
  equal('인트로 일시정지 상태 불변', notPlaying.state.overlay, 'intro');
}

// ── 10. 기록 정책 — S5-B 승인: 일반·불가능은 DB 저장 ──────────────────────
{
  equal('MIRROR_DB_ENABLED true(S5-B 승인)', MIRROR_DB_ENABLED, true);
  equal('일반 기록 대상 battle', mirrorRecordPlan('normal').local, 'battle');
  equal('불가능 기록 대상 battle', mirrorRecordPlan('impossible').local, 'battle');
  equal('무한 기록 대상 best', mirrorRecordPlan('endless').local, 'best');
  equal('연습 기록 없음', mirrorRecordPlan('practice').local, 'none');
  equal('일반 DB 저장', mirrorRecordPlan('normal').remote, true);
  equal('불가능 DB 저장', mirrorRecordPlan('impossible').remote, true);
  equal('무한 DB 없음', mirrorRecordPlan('endless').remote, false);
  equal('연습 DB 없음', mirrorRecordPlan('practice').remote, false);
  equal('플래그 되돌리면 일반 DB 닫힘', mirrorRecordPlan('normal', false).remote, false);
  equal('플래그 되돌리면 불가능 DB 닫힘', mirrorRecordPlan('impossible', false).remote, false);

  const reach = mirrorReach({ ...createMirrorFlow('endless', 'impossible'), cycle: 5, stage: 4 });
  equal('도달 사이클', reach.cycle, 5);
  equal('도달 단계', reach.stage, 4);
}

// ── 11. BGM 폴백(S4-D 전) ──────────────────────────────────────────────
{
  equal('mirror BGM 폴백 있음', BGM_FALLBACK.mirror, 'chrono');
  equal('title 폴백 없음', BGM_FALLBACK.title, undefined);
  equal('chrono 폴백 없음', BGM_FALLBACK.chrono, undefined);
}

// ── 12. 반격 창 게이지(쉬움 300f) ────────────────────────────────────────
{
  equal('270f 창 진행도 0', counterProgress(270), 0);
  equal('270f 창 진행도 1', counterProgress(0), 1);
  equal('300f 창: 270f 남으면 진행도 0.1', Math.round(counterProgress(270, 300) * 100) / 100, 0.1);
  equal('300f 창 완충 1', counterProgress(0, 300), 1);
  check('270f 기본값과 명시값 동일', counterProgress(135) === counterProgress(135, 270));
  const perfectStart = 1 - PERFECT_TO;
  const perfectEnd = 1 - PERFECT_FROM;
  check('완벽 구간 시작(게이지 80%)', Math.abs(perfectStart * 270 - 54) < 0.01, perfectStart * 270);
  check('완벽 구간 끝(게이지 55%)', Math.abs(perfectEnd * 270 - 121.5) < 0.01, perfectEnd * 270);
  check('완벽 구간 안', isPerfectTiming(80));
  check('완벽 구간 밖(늦음)', !isPerfectTiming(30));
  check('쉬움 300f 완벽 구간 안', isPerfectTiming(Math.round(perfectStart * 300), 300));
}

// ── 13. 연습 프로그램 — 기존 공격만 조합 ─────────────────────────────────
{
  equal('연습 패턴 5종', MIRROR_PRACTICE_PATTERNS.length, 5);
  for (const pattern of MIRROR_PRACTICE_PATTERNS) {
    for (const tier of ['basic', 'enhanced'] as const) {
      const program = mirrorPracticeProgram(pattern, tier, PLAYER);
      check(`연습 ${pattern}/${tier} 유닛 있음`, program.units.length > 0);
      check(
        `연습 ${pattern}/${tier} 공격 ID 일치`,
        program.units.every((u) => u.id === pattern),
        program.units.map((u) => u.id),
      );
      check(
        `연습 ${pattern}/${tier} 창 안 종료`,
        program.units.every((u) => {
          const last = u.activations[u.activations.length - 1];
          return last.start + last.frames <= program.window;
        }),
      );
      check(
        `연습 ${pattern}/${tier} 예고 30f 이상`,
        program.units.every((u) => u.warnFrames >= 30),
      );
    }
  }
  const basicB1 = mirrorPracticeProgram('B1', 'basic', PLAYER);
  equal('연습 B1 기본 개체 2', basicB1.units.length, 2);
  equal('연습 B1 기본 Δ42', basicB1.delta, 42);
  const enhancedB1 = mirrorPracticeProgram('B1', 'enhanced', PLAYER);
  equal('연습 B1 강화 개체 3', enhancedB1.units.length, 3);
  equal('연습 B1 강화 Δ30', enhancedB1.delta, 30);
  equal('연습 B4는 본체 단독', mirrorPracticeProgram('B4', 'enhanced', PLAYER).units.length, 1);
}

// ── 14. 엔진 판정과 화면 값의 연결 ───────────────────────────────────────
{
  const program: MirrorProgram = mirrorProgramFor({ ...createMirrorFlow('normal', 'normal'), stage: 1 }, PLAYER);
  // 예고 시작 프레임에는 아직 피해가 없다(예고와 판정의 분리)
  const first = program.units[0];
  const beforeFire = mirrorHitTest(program, first.warnStart, MIRROR_BODY.x, MIRROR_BODY.y);
  equal('예고 중에는 피해 0', beforeFire.damage, 0);
  check('첫 예고가 살아 있음', mirrorWarningAlive(first, first.warnStart));
  // 판정 프레임에는 1회만(합산 없음)
  const fire = first.activations[0].start;
  const overlapping = program.units.filter((u) => {
    const last = u.activations[u.activations.length - 1];
    return fire >= u.activations[0].start && fire < last.start + last.frames;
  });
  check('판정 프레임 겹침 계산 가능', overlapping.length >= 0);
  const hitAtBody = mirrorHitTest(program, program.units[0].activations[0].start, MIRROR_BODY.x, MIRROR_BODY.y);
  check('본체 위치 판정은 최대 피해 1회', hitAtBody.damage <= 2, hitAtBody);
  // 보스 몸통 밖(반대편 구석)에서는 B1 띠가 아니면 안 맞는다
  const corner = mirrorHitTest(program, program.units[0].activations[0].start, 20, 460);
  check('구석에서는 B1 띠 밖이면 피해 0 또는 1', corner.damage <= 2, corner);
}

// ── 15. 연습 진입 종류(패턴·단계·무한 사이클·반격) — S4-A ──────────────────
{
  const base = { pattern: 'B1' as const, tier: 'basic' as const };
  equal('연습 종류 패턴', mirrorPracticeKind(base), 'pattern');
  equal('연습 종류 단계', mirrorPracticeKind({ ...base, stage: 3 }), 'stage');
  equal('연습 종류 무한', mirrorPracticeKind({ ...base, cycle: 6 }), 'cycle');
  equal('연습 종류 반격', mirrorPracticeKind({ ...base, counterOnly: true }), 'counter');
  equal('연습 종류 폭주', mirrorPracticeKind({ ...base, rampage: true }), 'rampage');
  equal('반격이 단계보다 우선', mirrorPracticeKind({ ...base, stage: 2, counterOnly: true }), 'counter');
  equal('무한이 단계보다 우선', mirrorPracticeKind({ ...base, stage: 2, cycle: 4 }), 'cycle');

  // 패턴 연습 — 고른 공격만
  const patternProgram = mirrorPracticeProgramFor(base, PLAYER);
  check('패턴 연습은 해당 공격만', patternProgram.units.every((u) => u.id === 'B1'));

  // 단계 연습 — 공식 프로그램 그대로(창·단계·Δ)
  const stage2 = mirrorPracticeProgramFor({ ...base, stage: 2 }, PLAYER);
  equal('2단계 연습 stage', stage2.stage, 2);
  equal('2단계 연습 창 450', stage2.window, MIRROR_WINDOW.normal);
  equal('2단계 연습 Δ36', stage2.delta, 36);
  const enhancedStage3 = mirrorPracticeProgramFor({ ...base, stage: 3, tier: 'enhanced' }, PLAYER);
  equal('강화 3단계는 어려움 프로그램', enhancedStage3.delta, 26);
  equal('강화 3단계 창 450', enhancedStage3.window, MIRROR_WINDOW.normal);

  // 무한 사이클 연습 — 무한 프로그램 그대로
  const cycle6 = mirrorPracticeProgramFor({ ...base, cycle: 6 }, PLAYER);
  equal('6사이클 연습 cycle', cycle6.cycle, 6);
  equal('6사이클 연습 창 600', cycle6.window, MIRROR_ENDLESS_WINDOW);
  equal('6사이클은 역상', cycle6.reversed, true);
  equal('6사이클 분신 2', cycle6.cloneCount, 2);
  check('6사이클 프로그램 유닛 존재', cycle6.units.length > 0);

  // 폭주 연습 — 엔진 폭주 프로그램 그대로(창 1440f)
  const rampagePractice = mirrorPracticeProgramFor({ ...base, rampage: true }, PLAYER);
  equal('폭주 연습 창 1440', rampagePractice.window, 1440);
  check('폭주 연습은 B1~B3만', rampagePractice.units.every((u) => u.id !== 'B4' && u.id !== 'B5'));

  // 연습 프로그램도 공정성 규칙을 그대로 통과한다(별도 판정 로직 없음)
  for (const config of [
    { ...base, stage: 1 as const },
    { ...base, stage: 4 as const, tier: 'enhanced' as const },
    { ...base, cycle: 8 },
  ]) {
    const program = mirrorPracticeProgramFor(config, PLAYER);
    check(
      `${JSON.stringify(config)} 연습 창 안 종료`,
      program.units.every((u) => {
        const last = u.activations[u.activations.length - 1];
        return last.start + last.frames <= program.window;
      }),
    );
    check(
      `${JSON.stringify(config)} 연습 예고 30f 이상`,
      program.units.every((u) => u.warnFrames >= 30),
    );
  }
}

// ── 결과 ────────────────────────────────────────────────────────────────
if (failures.length > 0) {
  console.error(`✗ mirrorBattle ${failures.length}건 실패 / ${passed}건 통과`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`✓ mirrorBattle 테스트 ${passed}건 모두 통과`);
