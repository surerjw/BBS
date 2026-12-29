/**
 * CMD-20261225-054 — PC-07 크로노·기어 나이트·보이드 반격 타이밍 전용 연습 영구 회귀 테스트.
 * 실행: npm run test:counter-practice-cmd054
 *
 * 검증 계약
 *  A. 공통 상태 기계 `src/game/counterPractice.ts` (순수 모듈)
 *     - 창 270틱(생성 프레임 감소 없음) · 완벽 54..121 · 정상 그 밖 1..270 · 시간 초과 timer 0.
 *     - 창당 입력 1회 소비 · 결과는 완벽/정상/미스 중 하나만 · 미스·시간초과 1회만.
 *     - 결과 확정 뒤 54개의 활성 게임 틱 홀드 → 새 창(270) 반복 · 5회 이상 반복 정확.
 *     - 일시정지 중 step·press 무시, 재개 시 보존된 값에서 계속.
 *     - 재시작/종료 정리(`resetCounterPracticeState`) · 진입 조건 `isCounterPracticeEntry`.
 *     - rAF/setInterval/setTimeout/저장·업적·DB 호출 없음(소스 가드).
 *  B. 연습 표시 순수 함수(`practiceUi.ts`)
 *     - 반격 전용 3보스: primary '반격 타이밍' · 헤더 '연습 · 반격 타이밍' · 티어 미적용/미적용 라벨.
 *     - 기존 패턴 연습·미러 옵션 표시는 그대로.
 *  C. 3보스 컴포넌트 연결 소스 가드
 *     - 진입 조건 `isCounterPracticeEntry(isPractice, launch.practice)` (연습 + counterOnly === true).
 *     - 공통 모듈 step·press·pause·resume·reset 사용 · 연출/SFX 재사용.
 *     - 전용 결과 연출은 보스 피해·단계·승리·기록·업적 경로를 타지 않는다.
 *     - 일반/불가능/무한 판정·공격 경로 유지 · 카운터 전용 루프에서 공격 생성 차단.
 *  D. 선택 화면(TitleScreen)·설정·경계
 *     - 토글 aria-pressed 단일 상태 · 복원(initialPractice.practice.counterOnly) · launch.counterOnly 전달.
 *     - `modeRules(practice)` 의미 불변(4보스 hasCounter false·recordTarget none).
 *     - 기존 판정 함수(counter.ts)·미러 파일 해시 불변 · 의존성 추가 0.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  COUNTER_WINDOW,
  PERFECT_FROM,
  PERFECT_TO,
  isPerfectTiming,
} from '../src/game/counter';
import {
  COUNTER_PRACTICE_HOLD,
  COUNTER_PRACTICE_WINDOW,
  classifyCounterPracticeTimer,
  counterPracticeSummary,
  createCounterPracticeState,
  isCounterPracticeEntry,
  isCounterPracticeWindowOpen,
  pauseCounterPractice,
  pressCounterPractice,
  resetCounterPracticeState,
  resumeCounterPractice,
  stepCounterPractice,
  type CounterPracticeState,
} from '../src/game/counterPractice';
import { modeRules } from '../src/game/modes';
import {
  COUNTER_PRACTICE_TOGGLE_LABEL,
  isCounterOnlyPracticeUi,
  practiceHeaderLabel,
  practiceIntroText,
  practicePrimaryLabel,
  practiceTierApplies,
  practiceTierNote,
  practiceTierStatusLabel,
  type PracticeUiConfig,
} from '../src/game/practiceUi';

let passed = 0;
const failures: string[] = [];
function check(name: string, condition: boolean, detail?: unknown): void {
  if (condition) {
    passed += 1;
    return;
  }
  failures.push(`${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 400)}`}`);
}
function equal(name: string, actual: unknown, expected: unknown): void {
  check(name, Object.is(actual, expected), { actual, expected });
}
function sha256(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

// ── A. 공통 상태 기계 ──────────────────────────────────────────────────────
{
  equal('A 창 상수 = 기존 COUNTER_WINDOW 270', COUNTER_PRACTICE_WINDOW, 270);
  equal('A COUNTER_WINDOW 그대로 270', COUNTER_WINDOW, 270);
  equal('A 홀드 상수 54', COUNTER_PRACTICE_HOLD, 54);
  equal('A PERFECT_FROM 0.55 유지', PERFECT_FROM, 0.55);
  equal('A PERFECT_TO 0.8 유지', PERFECT_TO, 0.8);

  const fresh = createCounterPracticeState();
  equal('A 초기 phase window', fresh.phase, 'window');
  equal('A 초기 timer 270', fresh.timer, 270);
  equal('A 초기 hold 0', fresh.hold, 0);
  equal('A 초기 result null', fresh.result, null);
  equal('A 초기 windowIndex 1', fresh.windowIndex, 1);
  equal('A 초기 paused false', fresh.paused, false);
  check('A 초기 창 열림', isCounterPracticeWindowOpen(fresh));

  // 270 완벽 경계: 122 ✗ · 121 ✓ · 54 ✓ · 53 ✗
  equal('A 270 경계 122 정상', classifyCounterPracticeTimer(122), 'normal');
  equal('A 270 경계 121 완벽', classifyCounterPracticeTimer(121), 'perfect');
  equal('A 270 경계 54 완벽', classifyCounterPracticeTimer(54), 'perfect');
  equal('A 270 경계 53 정상', classifyCounterPracticeTimer(53), 'normal');
  equal('A 270 경계 timer 0 정상 아님(만료는 미스)', classifyCounterPracticeTimer(0), 'normal');
  check('A 270 timer 0 완벽 아님', !isPerfectTiming(0));
  equal('A 270 timer 270 정상(첫 프레임 입력)', classifyCounterPracticeTimer(270), 'normal');
  equal('A 270 timer 1 정상(마지막 입력 가능)', classifyCounterPracticeTimer(1), 'normal');

  // 300 경계(기존 판정 함수 그대로): 136 ✗ · 135 ✓ · 60 ✓ · 59 ✗
  equal('A 300 경계 136 정상', classifyCounterPracticeTimer(136, 300), 'normal');
  equal('A 300 경계 135 완벽', classifyCounterPracticeTimer(135, 300), 'perfect');
  equal('A 300 경계 60 완벽', classifyCounterPracticeTimer(60, 300), 'perfect');
  equal('A 300 경계 59 정상', classifyCounterPracticeTimer(59, 300), 'normal');

  // 전수 스캔 — 270
  let p270 = 0;
  let n270 = 0;
  let firstP = -1;
  let lastP = -1;
  for (let t = 1; t <= 270; t += 1) {
    if (classifyCounterPracticeTimer(t) === 'perfect') {
      p270 += 1;
      if (firstP < 0) firstP = t;
      lastP = t;
    } else n270 += 1;
  }
  equal('A 270 완벽 전수 68', p270, 68);
  equal('A 270 정상 전수 202', n270, 202);
  equal('A 270 완벽 구간 시작 54', firstP, 54);
  equal('A 270 완벽 구간 끝 121', lastP, 121);
  let p300 = 0;
  let n300 = 0;
  for (let t = 1; t <= 300; t += 1) {
    if (classifyCounterPracticeTimer(t, 300) === 'perfect') p300 += 1;
    else n300 += 1;
  }
  equal('A 300 완벽 전수 76', p300, 76);
  equal('A 300 정상 전수 224', n300, 224);

  // 창 생성 프레임 감소 없음 + 270틱 만료 + 54틱 홀드 + 새 창
  let st: CounterPracticeState = createCounterPracticeState();
  equal('A 생성 직후 timer 270', st.timer, 270);
  let r = stepCounterPractice(st);
  equal('A 첫 활성 틱 269', r.state.timer, 269);
  equal('A 첫 틱 event none', r.event, 'none');
  st = r.state;
  // 269틱 더 진행 → timer 1
  for (let i = 0; i < 268; i += 1) {
    r = stepCounterPractice(st);
    st = r.state;
    if (r.event !== 'none') break;
  }
  equal('A 269틱 뒤 timer 1', st.timer, 1);
  equal('A 269틱 동안 이벤트 없음', r.event, 'none');
  check('A timer 1에서 입력 가능(정상)', pressCounterPractice(st)?.result === 'normal');

  const atOne = stepCounterPractice(st);
  equal('A timer 1 → 0 미스 이벤트', atOne.event, 'miss');
  equal('A 미스 확정 결과', atOne.state.result, 'miss');
  equal('A 미스 확정 phase hold', atOne.state.phase, 'hold');
  equal('A 미스 확정 hold 54', atOne.state.hold, 54);
  equal('A 미스 확정 timer 0', atOne.state.timer, 0);
  check('A 미스 상태에서 입력 불가', pressCounterPractice(atOne.state) === null);
  equal('A 미스 상태에서 창 닫힘', isCounterPracticeWindowOpen(atOne.state), false);

  // 미스는 한 번만 — 홀드 동안 미스 재발생 0
  st = atOne.state;
  let missAgain = 0;
  let reopenCount = 0;
  let stepToReopen = 0;
  for (let i = 1; i <= 54; i += 1) {
    r = stepCounterPractice(st);
    st = r.state;
    if (r.event === 'miss') missAgain += 1;
    if (r.event === 'reopen') {
      reopenCount += 1;
      stepToReopen = i;
    }
  }
  equal('A 홀드 54틱 동안 미스 재발생 0', missAgain, 0);
  equal('A 홀드 54번째 틱에 reopen 정확히 1회', reopenCount, 1);
  equal('A reopen까지 정확히 54틱', stepToReopen, 54);
  equal('A 새 창 phase window', st.phase, 'window');
  equal('A 새 창 timer 270', st.timer, 270);
  equal('A 새 창 result null', st.result, null);
  equal('A 새 창 hold 0', st.hold, 0);
  equal('A 새 창 windowIndex 2', st.windowIndex, 2);
  equal('A reopen 반환 프레임엔 감소 없음(270)', r.state.timer, 270);
  equal('A reopen 다음 틱 269', stepCounterPractice(st).state.timer, 269);

  // fresh 상태에서 미스까지 정확히 270틱
  {
    let s2 = createCounterPracticeState();
    let steps = 0;
    let ev = 'none';
    while (steps < 400) {
      const o = stepCounterPractice(s2);
      s2 = o.state;
      steps += 1;
      if (o.event !== 'none') {
        ev = o.event;
        break;
      }
    }
    equal('A fresh → 미스 정확히 270틱', steps, 270);
    equal('A fresh → 첫 이벤트 miss', ev, 'miss');
  }

  // press — 완벽 경계·1회 소비
  {
    const at121 = { ...createCounterPracticeState(), timer: 121 };
    const pr = pressCounterPractice(at121);
    check('A 121 입력 perfect', pr !== null && pr.result === 'perfect');
    equal('A 121 입력 phase hold', pr?.state.phase, 'hold');
    equal('A 121 입력 hold 54', pr?.state.hold, 54);
    equal('A 121 입력 result perfect', pr?.state.result, 'perfect');
    check('A 같은 상태를 다시 읽어도 원본 불변', at121.phase === 'window' && at121.timer === 121);
    check('A 같은 창 두 번째 입력 null(1회 소비)', pr !== null && pressCounterPractice(pr.state) === null);
    equal('A 같은 창 두 번째 입력 뒤 hold 불변', pr?.state.hold, 54);
  }
  {
    const at54 = { ...createCounterPracticeState(), timer: 54 };
    equal('A 54 입력 perfect', pressCounterPractice(at54)?.result, 'perfect');
    const at53 = { ...createCounterPracticeState(), timer: 53 };
    equal('A 53 입력 normal', pressCounterPractice(at53)?.result, 'normal');
    const at122 = { ...createCounterPracticeState(), timer: 122 };
    equal('A 122 입력 normal', pressCounterPractice(at122)?.result, 'normal');
    const at270 = createCounterPracticeState();
    equal('A 270(생성 프레임) 입력 normal', pressCounterPractice(at270)?.result, 'normal');
  }

  // press → 정확히 54틱 홀드 → 새 창
  {
    let s2 = pressCounterPractice({ ...createCounterPracticeState(), timer: 100 })?.state as CounterPracticeState;
    const events: string[] = [];
    for (let i = 0; i < 54; i += 1) {
      const o = stepCounterPractice(s2);
      s2 = o.state;
      if (o.event !== 'none') events.push(`${i + 1}:${o.event}`);
    }
    equal('A 입력 결과 홀드 54틱 뒤 reopen 1회', events.join(','), '54:reopen');
    equal('A 입력 결과 뒤 새 창 270', s2.timer, 270);
    equal('A 입력 결과 뒤 windowIndex 2', s2.windowIndex, 2);
  }

  // 5회 이상 반복(완벽·정상·미스·정상·완벽) — 창마다 270틱·홀드 54틱
  {
    const plan: { at: number | 'miss'; expect: string }[] = [
      { at: 54, expect: 'perfect' },
      { at: 270, expect: 'normal' },
      { at: 'miss', expect: 'miss' },
      { at: 121, expect: 'perfect' },
      { at: 53, expect: 'normal' },
      { at: 100, expect: 'perfect' },
    ];
    let s2 = createCounterPracticeState();
    const log: string[] = [];
    for (const step of plan) {
      equal(`A 반복 창 ${s2.windowIndex} 시작 timer 270`, s2.timer, 270);
      let ticks = 0;
      let resolved = false;
      while (!resolved) {
        if (step.at !== 'miss' && s2.timer === step.at) {
          const pr = pressCounterPractice(s2);
          check(`A 반복 창 ${s2.windowIndex} 입력 결과 ${step.expect}`, pr?.result === step.expect, pr?.result);
          s2 = pr?.state as CounterPracticeState;
          resolved = true;
          break;
        }
        const o = stepCounterPractice(s2);
        s2 = o.state;
        ticks += 1;
        if (o.event === 'miss') {
          check(`A 반복 창 ${s2.windowIndex} 미스 결과`, step.expect === 'miss');
          log.push(`miss@${ticks}`);
          resolved = true;
        }
        if (ticks > 400) break;
      }
      if (step.at === 'miss') equal('A 미스 창은 270틱', ticks, 270);
      else equal(`A 창 ${s2.windowIndex} 입력까지 ${step.at === 270 ? 0 : 270 - step.at}틱`, ticks, step.at === 270 ? 0 : 270 - step.at);
      // 54틱 홀드
      let holdTicks = 0;
      for (let i = 1; i <= 60; i += 1) {
        const o = stepCounterPractice(s2);
        s2 = o.state;
        if (o.event === 'reopen') {
          holdTicks = i;
          break;
        }
      }
      equal(`A 창 ${s2.windowIndex - 1} 결과 홀드 54틱`, holdTicks, 54);
    }
  }

  // 일시정지·재개
  {
    let s2 = createCounterPracticeState();
    for (let i = 0; i < 10; i += 1) s2 = stepCounterPractice(s2).state;
    equal('A 일시정지 전 timer 260', s2.timer, 260);
    const p = pauseCounterPractice(s2);
    equal('A pause paused true', p.paused, true);
    equal('A pause timer 보존', p.timer, 260);
    const frozenStep = stepCounterPractice(p);
    check('A 일시정지 중 step 무시(같은 상태)', frozenStep.state === p && frozenStep.event === 'none');
    check('A 일시정지 중 press null', pressCounterPractice(p) === null);
    equal('A pause 두 번 idempotent', pauseCounterPractice(p) === p, true);
    const r2 = resumeCounterPractice(p);
    equal('A resume paused false', r2.paused, false);
    equal('A resume timer 보존', r2.timer, 260);
    check('A resume 두 번 idempotent', resumeCounterPractice(r2) === r2);
    equal('A 재개 후 다음 틱 259', stepCounterPractice(r2).state.timer, 259);
    // 홀드 중 일시정지 → 재개해도 남은 홀드 유지
    let h = pressCounterPractice({ ...createCounterPracticeState(), timer: 90 })?.state as CounterPracticeState;
    for (let i = 0; i < 10; i += 1) h = stepCounterPractice(h).state;
    equal('A 홀드 10틱 뒤 hold 44', h.hold, 44);
    const hp = pauseCounterPractice(h);
    for (let i = 0; i < 5; i += 1) h = stepCounterPractice(hp).state;
    equal('A 홀드 일시정지 중 hold 44 유지', h.hold, 44);
    equal('A 홀드 재개 후 43', stepCounterPractice(resumeCounterPractice(h)).state.hold, 43);
  }

  // 재시작·종료 정리
  {
    let s2 = resetCounterPracticeState();
    equal('A reset phase window', s2.phase, 'window');
    equal('A reset timer 270', s2.timer, 270);
    equal('A reset hold 0', s2.hold, 0);
    equal('A reset result null', s2.result, null);
    equal('A reset windowIndex 1', s2.windowIndex, 1);
    equal('A reset paused false', s2.paused, false);
    for (let i = 0; i < 5; i += 1) s2 = stepCounterPractice(s2).state;
    const again = resetCounterPracticeState();
    equal('A 진행 뒤 reset도 항상 270', again.timer, 270);
    check('A reset은 새 객체', again !== s2);
  }

  // 진입 조건
  check('A entry 연습+counterOnly true', isCounterPracticeEntry(true, { counterOnly: true }) === true);
  check('A entry 비연습+counterOnly true = false', isCounterPracticeEntry(false, { counterOnly: true }) === false);
  check('A entry 연습+counterOnly false = false', isCounterPracticeEntry(true, { counterOnly: false }) === false);
  check('A entry 연습+undefined = false', isCounterPracticeEntry(true, undefined) === false);
  check('A entry 연습+null = false', isCounterPracticeEntry(true, null) === false);
  check('A entry 연습+빈 설정 = false', isCounterPracticeEntry(true, {}) === false);
  check('A entry 연습+mirrorCounterOnly만 = false', isCounterPracticeEntry(true, { mirrorCounterOnly: true } as { counterOnly?: boolean }) === false);

  // 요약 파생값
  const sum = counterPracticeSummary({ ...createCounterPracticeState(), timer: 55, windowIndex: 3 });
  equal('A summary timer', sum.timer, 55);
  equal('A summary windowIndex', sum.windowIndex, 3);
  check('A summary windowOpen', sum.windowOpen === true);
}

// ── B. practiceUi 표시 순수 함수 ────────────────────────────────────────────
{
  const chrono: PracticeUiConfig = { bossId: 'chrono', pattern: 'hands', tier: 'basic', counterOnly: true };
  const gear: PracticeUiConfig = { bossId: 'gearknight', pattern: 'throw', tier: 'basic', counterOnly: true };
  const voidUi: PracticeUiConfig = { bossId: 'void', pattern: 'collapse', tier: 'enhanced', counterOnly: true };
  check('B isCounterOnlyPracticeUi chrono', isCounterOnlyPracticeUi(chrono));
  check('B isCounterOnlyPracticeUi gear', isCounterOnlyPracticeUi(gear));
  check('B isCounterOnlyPracticeUi void', isCounterOnlyPracticeUi(voidUi));
  check('B isCounterOnlyPracticeUi mirror는 거짓(counterOnly)', !isCounterOnlyPracticeUi({ bossId: 'mirror', pattern: 'C1', tier: 'basic', counterOnly: true, mirrorCounterOnly: true }));
  check('B isCounterOnlyPracticeUi 미지정 거짓', !isCounterOnlyPracticeUi({ bossId: 'chrono', pattern: 'hands', tier: 'basic' }));
  equal('B chrono primary 반격 타이밍', practicePrimaryLabel(chrono), '반격 타이밍');
  equal('B gear primary 반격 타이밍', practicePrimaryLabel(gear), '반격 타이밍');
  equal('B void primary 반격 타이밍', practicePrimaryLabel(voidUi), '반격 타이밍');
  equal('B chrono header 연습 · 반격 타이밍', practiceHeaderLabel(chrono), '연습 · 반격 타이밍');
  equal('B gear header 연습 · 반격 타이밍', practiceHeaderLabel(gear), '연습 · 반격 타이밍');
  equal('B void header 연습 · 반격 타이밍', practiceHeaderLabel(voidUi), '연습 · 반격 타이밍');
  equal('B chrono tier 미적용', practiceTierApplies(chrono), false);
  equal('B gear tier 미적용', practiceTierApplies(gear), false);
  equal('B void tier 미적용', practiceTierApplies(voidUi), false);
  equal('B basic 상태 라벨', practiceTierStatusLabel(chrono), '기본형(강화형과 동일)');
  equal('B enhanced 상태 라벨', practiceTierStatusLabel(voidUi), '강화형 미적용(기본형과 동일)');
  check('B tier note 기본형/강화형 미적용 안내', practiceTierNote(chrono).includes('기본형/강화형 미적용'));
  check('B intro 270틱 안내', practiceIntroText(chrono).includes('270틱(4.5초)'));
  check('B intro 완벽 구간 안내', practiceIntroText(chrono).includes('완벽 구간'));
  check('B intro 반격 타이밍 연습 시작', practiceIntroText(gear).startsWith('반격 타이밍 연습'));
  check('B intro void enhanced도 동일 문구', practiceIntroText(voidUi) === practiceIntroText(chrono));
  equal('B 토글 라벨', COUNTER_PRACTICE_TOGGLE_LABEL, '반격 타이밍만 연습');

  // 기존 패턴 연습 표시 불변
  const chronoHands: PracticeUiConfig = { bossId: 'chrono', pattern: 'hands', tier: 'enhanced' };
  equal('B 기존 chrono 시곗바늘 primary', practicePrimaryLabel(chronoHands), '시곗바늘');
  equal('B 기존 chrono 시곗바늘 tier 적용', practiceTierApplies(chronoHands), true);
  equal('B 기존 chrono enhanced 라벨', practiceTierStatusLabel(chronoHands), '강화형');
  equal('B 기존 chrono header', practiceHeaderLabel(chronoHands), '연습 · 시곗바늘');
  check('B 기존 chrono intro 그대로', practiceIntroText(chronoHands).includes('시곗바늘 강화형만 반복합니다'));
  equal('B 기존 chrono blades 미적용', practiceTierApplies({ bossId: 'chrono', pattern: 'blades', tier: 'basic' }), false);
  equal('B 기존 gear throw tier 적용', practiceTierApplies({ bossId: 'gearknight', pattern: 'throw', tier: 'basic' }), true);
  equal('B 기존 void compress 미적용', practiceTierApplies({ bossId: 'void', pattern: 'compress', tier: 'basic' }), false);
  // 미러 기존 표시 불변
  const mirrorCounter: PracticeUiConfig = { bossId: 'mirror', pattern: 'C1', tier: 'basic', mirrorCounterOnly: true };
  equal('B 미러 반격 타이밍 primary', practicePrimaryLabel(mirrorCounter), '반격 타이밍');
  equal('B 미러 반격 타이밍 tier 미적용', practiceTierApplies(mirrorCounter), false);
  equal('B 미러 반격 타이밍 header', practiceHeaderLabel(mirrorCounter), '연습 · 반격 타이밍');
  const mirrorPattern: PracticeUiConfig = { bossId: 'mirror', pattern: 'C1', tier: 'basic' };
  equal('B 미러 패턴 primary', practicePrimaryLabel(mirrorPattern), '되감긴 시계');
  equal('B 미러 패턴 tier 적용', practiceTierApplies(mirrorPattern), true);
  // modeRules(practice) 불변
  for (const boss of ['chrono', 'gearknight', 'void', 'mirror'] as const) {
    const rules = modeRules(boss, 'practice');
    check(`B modeRules(${boss}, practice) hasCounter false`, rules.hasCounter === false);
    check(`B modeRules(${boss}, practice) recordTarget none`, rules.recordTarget === 'none');
    check(`B modeRules(${boss}, practice) canVictory false`, rules.canVictory === false);
  }
  check('B modeRules(chrono, normal) hasCounter 유지', modeRules('chrono', 'normal').hasCounter === true);
  check('B modeRules(chrono, endless) hasCounter 유지', modeRules('chrono', 'endless').hasCounter === true);
  check('B modeRules(gearknight, endless) hasCounter false 유지', modeRules('gearknight', 'endless').hasCounter === false);
}

// ── C. 3보스 컴포넌트 연결 소스 가드 ────────────────────────────────────────
{
  const cpSrc = readFileSync('src/game/counterPractice.ts', 'utf8');
  check('C counterPractice.ts rAF 호출 없음', !/requestAnimationFrame\s*\(/.test(cpSrc));
  check('C counterPractice.ts setInterval 호출 없음', !/\bsetInterval\s*\(/.test(cpSrc));
  check('C counterPractice.ts setTimeout 호출 없음', !/\bsetTimeout\s*\(/.test(cpSrc));
  check('C counterPractice.ts window/document 없음', !/\bwindow\.|\bdocument\./.test(cpSrc));
  check('C counterPractice.ts 저장·업적·DB 호출 없음', !/saveRecord|grantAchievement|submitRun|localStorage|supabase|evaluateChrono|evaluateGear|evaluateVoid/.test(cpSrc));
  check('C counterPractice.ts 기존 판정 함수 재사용', cpSrc.includes("from './counter'") && cpSrc.includes('isPerfectTiming(timer, window)'));
  check('C counterPractice.ts COUNTER_WINDOW 재사용', cpSrc.includes('export const COUNTER_PRACTICE_WINDOW = COUNTER_WINDOW'));
  check('C counterPractice.ts 홀드 54', cpSrc.includes('export const COUNTER_PRACTICE_HOLD = 54'));

  const components: { name: string; file: string; boss: string }[] = [
    { name: 'chrono', file: 'src/components/BossBattle.tsx', boss: 'chrono' },
    { name: 'gearknight', file: 'src/components/GearKnightBattle.tsx', boss: 'gearknight' },
    { name: 'void', file: 'src/components/VoidBattle.tsx', boss: 'void' },
  ];
  for (const { name, file, boss } of components) {
    const src = readFileSync(file, 'utf8');
    check(`C ${name} 진입 조건 isCounterPracticeEntry(isPractice, launch.practice)`, src.includes("isCounterPracticeEntry(isPractice, launch.practice)"));
    check(`C ${name} 카운터 전용 분기 상수`, src.includes('const practiceCounterOnly = isCounterPracticeEntry(isPractice, launch.practice);'));
    check(`C ${name} practiceUi counterOnly 전달`, new RegExp(`bossId: '${boss}'[^}]*counterOnly: practiceCounterOnly`).test(src));
    check(`C ${name} 공통 모듈 step 사용`, src.includes('stepCounterPractice(s.cp)'));
    check(`C ${name} 공통 모듈 press 사용`, src.includes('pressCounterPractice(s.cp)'));
    check(`C ${name} 공통 모듈 pause 사용`, src.includes('pauseCounterPractice(s.cp)'));
    check(`C ${name} 공통 모듈 resume 사용`, src.includes('resumeCounterPractice(s.cp)'));
    check(`C ${name} 공통 모듈 reset 사용`, src.includes('resetCounterPracticeState()'));
    check(`C ${name} 활성 틱 가드(playerTurn|transition && !frozen)`, src.includes("practiceCounterOnly && !frozen && (s.overlay === 'playerTurn' || s.overlay === 'transition')"));
    check(`C ${name} 루프 타이머 감소 차단`, src.includes("!practiceCounterOnly && s.overlay === 'playerTurn'") && src.includes('s.counterTimer -= 1'));
    check(`C ${name} 공격 창 진행 차단`, src.includes("!practiceCounterOnly && s.overlay === 'bossTurn' && !frozen"));
    check(`C ${name} 상태 기계 cp 필드`, src.includes('cp: CounterPracticeState;') && src.includes('cp: createCounterPracticeState()'));
    check(`C ${name} 다시 시작 버튼 라벨`, src.includes("practiceCounterOnly ? '다시 시작' : '패턴 다시'"));
    check(`C ${name} 연습 선택으로 버튼(전용)',`, src.includes('onClick={() => onPracticeSelect?.()}') && src.includes('연습 선택으로'));
    check(`C ${name} 카운터 창 값 mirror 표시`, src.includes('s.counterTimer = s.cp.timer') || src.includes('s.counterTimer = step.state.timer'));
    // 전용 결과 연출 함수는 보스 피해·단계·승리·기록·업적 경로를 타지 않는다
    const start = src.indexOf('const playCounterPracticeHit = useCallback');
    const end = src.indexOf('const attackBoss = useCallback', start);
    check(`C ${name} 전용 연출 함수 존재`, start > 0 && end > start);
    const body = start > 0 && end > start ? src.slice(start, end) : '';
    check(`C ${name} 전용 연출 dealDamageToBoss 없음`, !body.includes('dealDamageToBoss'));
    check(`C ${name} 전용 연출 bossHits 없음`, !/bossHits|setBossHits/.test(body));
    check(`C ${name} 전용 연출 승리·패배 오버레이 없음`, !/'victory'|'defeat'|setOverlay\('victory'\)|setOverlay\('defeat'\)/.test(body));
    check(`C ${name} 전용 연출 기록·업적 없음`, !/saveRecord|submitRun|grantAchievement|evaluate/.test(body));
    check(`C ${name} 전용 연출 기존 SFX 재사용`, body.includes('sfx.perfectCounter()') && body.includes('sfx.counterHit()'));
    check(`C ${name} 전용 연출 완벽 히트스톱 7f`, body.includes('addFreeze(s.fx, 7)'));
    // attackBoss 전용 분기는 press null 시 반환
    check(`C ${name} press null 반환`, /const pressed = pressCounterPractice\(s\.cp\);\s*\n\s*if \(!pressed\) return;/.test(src));
    // 기존 실전 반격 경로 유지
    check(`C ${name} 실전 isPerfectTiming 유지`, src.includes('isPerfectTiming(s.counterTimer)'));
    check(`C ${name} 실전 270/300 판정 함수 그대로`, src.includes('drawCounterTiming'));
    check(`C ${name} 시각·판정 수치 임의 변경 없음`, !src.includes('allowance') && !src.includes('PERFECT_FROM ='));
  }

  // 반격 전용 미진입 조건 소스 — 비연습에서 counterOnly가 와도 isPractice false로 차단
  check('C entry 조건 isPractice && counterOnly === true', /return isPractice && practice\?\.counterOnly === true;/.test(cpSrc));
  check('C BossBattle 미스 일반 경로 카운터 전용 차단', readFileSync('src/components/BossBattle.tsx', 'utf8').includes('!practiceCounterOnly && s.counterHold > 0'));
  // 보이드 전용: 중력 미적용 가드
  const voidSrc = readFileSync('src/components/VoidBattle.tsx', 'utf8');
  check('C void 카운터 전용 중력 0', voidSrc.includes('const gravity = practiceCounterOnly ? { x: 0, y: 0 } : voidPlayerGravity'));
  check('C void 카운터 전용 stepVoid 미진입(보스턴 블록 가드 안)', /if \(!practiceCounterOnly && s\.overlay === 'bossTurn' && !frozen\) \{[\s\S]{0,400}stepVoid\(/.test(voidSrc));
  // 기어 나이트 전용: 공격 구조 진행 차단(보스턴 블록 가드 안)
  const gearSrc = readFileSync('src/components/GearKnightBattle.tsx', 'utf8');
  check('C gear 카운터 전용 maintainPatterns 미진입', /if \(!practiceCounterOnly && s\.overlay === 'bossTurn' && !frozen\) \{[\s\S]{0,300}maintainPatterns\(stage\)/.test(gearSrc));
  // 크로노 전용: 탄환/검격 생성 블록 차단
  const chronoSrc = readFileSync('src/components/BossBattle.tsx', 'utf8');
  check('C chrono 카운터 전용 attackTimer 감소 미진입', /if \(!practiceCounterOnly && s\.overlay === 'bossTurn' && !frozen\) \{[\s\S]{0,1200}s\.boss\.attackTimer -= 1/.test(chronoSrc));
}

// ── D. 선택 화면·경계·불변 파일 ─────────────────────────────────────────────
{
  const title = readFileSync('src/components/TitleScreen.tsx', 'utf8');
  check('D Title counterOnlyPractice 상태', title.includes('const [counterOnlyPractice, setCounterOnlyPractice] = useState(() =>'));
  check('D Title initialPractice.practice.counterOnly 복원', title.includes('initialPractice.practice.counterOnly'));
  check('D Title 복원은 미러 제외', title.includes("initialPractice.bossId !== 'mirror' && initialPractice.practice.counterOnly"));
  check('D Title practiceUiConfig counterOnly', title.includes("counterOnly: selectedPracticeBoss !== 'mirror' && counterOnlyPractice ? true : undefined"));
  check('D Title 토글 aria-pressed', title.includes('aria-pressed={counterOnlyPractice}'));
  check('D Title 토글 라벨 상수 사용', title.includes('{COUNTER_PRACTICE_TOGGLE_LABEL}'));
  check('D Title 토글 토글 동작', title.includes('onClick={() => setCounterOnlyPractice((v) => !v)}'));
  check('D Title launch practice counterOnly 전달', title.includes('pattern: selectedPracticePattern, tier, counterOnly: counterOnlyPractice || undefined'));
  check('D Title 보스 변경 시 초기화', title.includes('if (id !== selectedPracticeBoss) setCounterOnlyPractice(false);'));
  check('D Title 패턴 연습 진입 시 초기화', title.includes('setReturnedPracticeTier(null); setCounterOnlyPractice(false); setShowPracticeSelect(true)'));
  check('D Title 추가 연습 옵션 details(3보스)', title.includes("selectedPracticeBoss !== 'mirror' && (") && title.includes('추가 연습 옵션 · {BOSSES[selectedPracticeBoss].name}'));
  check('D Title 반격 전용은 패턴 안내 숨김', title.includes('const showPatternGuide = selectedPracticeBoss === \'mirror\''));
  check('D Title counterOnlyActive 계산', title.includes("const counterOnlyActive = selectedPracticeBoss !== 'mirror' && counterOnlyPractice;"));
  check('D Title 반격 전용 시작 난이도 normal', title.includes("selectedPracticeBoss === 'chrono' && tier === 'enhanced' && !counterOnlyActive ? 'hard' : 'normal'"));
  check('D Title 미러 옵션 구조 유지(13버튼 details)', title.includes('추가 연습 옵션 · 미러') && title.includes('mirrorPracticeOptionPressed(mirrorSelection, { group: \'counter\' })'));
  check('D Title 미러 단일 선택 상태 유지', title.includes('useState<MirrorPracticeSelection>(MIRROR_PRACTICE_SELECTION_NONE)'));

  const app = readFileSync('src/App.tsx', 'utf8');
  check('D App practiceReturn spread counterOnly 보존', app.includes('practice: { ...launch.practice }'));
  check('D App initialPractice 전달', app.includes('initialPractice={practiceReturn}'));
  check('D App onPracticeSelect 전달', app.includes('onPracticeSelect={returnToPracticeSelect}'));

  const modes = readFileSync('src/game/modes.ts', 'utf8');
  check('D modes PracticeConfig counterOnly 필드', /counterOnly\?: boolean;/.test(modes));
  check('D modes practice modeRules 의미 불변', modes.includes("if (mode === 'practice') {\n    return { hasCounter: false, canVictory: false, measuresSurvival: false, recordTarget: 'none' };"));
  check('D modes mirrorCounterOnly 유지', modes.includes('mirrorCounterOnly?: boolean;'));

  // 불변 파일 해시(기준 32a66ac)
  // CMD-20261225-057 승인 계약 갱신: MirrorBattle.tsx 는 결과 오버레이 저장 상태 표시(readOnly 안내·bestSaveStateLabel 게이트)와
  // reconcile readOnly 비교·상수 import 만 변경했다 — 반경 전용 연습(270틱·54활성 틱·입력) 계약 변경 0.
  // CMD-20261225-059 승인 계약 갱신: MirrorBattle.tsx 는 RC-02 결과 성장 비교(ResultGrowth 렌더·runOutcome outcome 필드)와
  // 결과 오버레이 포커스 버튼 Enter 양보만 변경했다 — 반격 전용 연습(270틱·54활성 틱·입력) 계약 변경 0.
  const unchanged: [string, string][] = [
    ['src/game/counter.ts', '0a150528d97006894dc7f3e3653c5030209d9d7658fc4205786a1491d582d571'],
    ['src/components/MirrorBattle.tsx', '79d766b7a806a661f54d039d4d154334b142880230f8fb96f53d5a90d8b40adb'],
    ['src/game/mirrorBoss.ts', '72e75fb414b89da1dca0b22e20d796439f41e2ce0c5a1af27206647c32b196a3'],
    ['src/game/mirrorBattleFlow.ts', '2e0e992728a71edc6d6131cb3a1dbf93550663729d1d669b8e476696caf0525f'],
    ['src/game/mirrorRender.ts', 'f487e61c700a458d40714c988561700626eeb2065268f9786f73e255444b6d4a'],
    ['src/game/mirrorGenerator.ts', '9828cf3f79fdc5c6e830c2145dc646bc27c9aa7638f972a177da8fc30a23080b'],
    ['src/game/mirrorTitleMeta.ts', '753084b2fa1cfefdd66ac79fc7fcdc43cdd86c7113bd2a846d7e0ff8086cf873'],
    ['src/game/counterTextSpriteCache.ts', '0c02f97af558e1af84762fbf889497c2147c351cc2df3ed493cd3ab875c7e2d9'],
  ];
  for (const [file, hash] of unchanged) {
    equal(`D 불변 파일 ${file}`, sha256(readFileSync(file, 'utf8')), hash);
  }
  // 의존성 추가 0
  const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { dependencies: Record<string, string>; devDependencies: Record<string, string> };
  equal('D 의존성 수 유지(4)', Object.keys(pkg.dependencies).length, 4);
  check('D 의존성 목록 유지', JSON.stringify(Object.keys(pkg.dependencies).sort()) === JSON.stringify(['@supabase/supabase-js', 'lucide-react', 'react', 'react-dom']));
  equal('D devDependencies 수 유지(14)', Object.keys(pkg.devDependencies).length, 14);
  check('D TitleScreen 전투 모듈(counter/counterPractice) 정적 import 없음', !/from '\.\.\/game\/(counter|counterPractice)'/.test(title));
  const uiSrc = readFileSync('src/game/practiceUi.ts', 'utf8');
  check('D practiceUi 전투 모듈(counterPractice·counter) import 없음', !uiSrc.includes("from './counterPractice'") && !uiSrc.includes("from './counter'"));
}

if (failures.length > 0) {
  console.error(failures.join('\n'));
  console.error(`✗ counterPracticeCmd054 테스트 실패 ${failures.length}건 / 통과 ${passed}건`);
  process.exit(1);
}
console.log(`✓ counterPracticeCmd054 테스트 ${passed}건 모두 통과`);
