/**
 * CMD-20261225-054 — PC-07 크로노·기어 나이트·보이드 반격 타이밍 전용 연습 공통 상태 기계(후보 B).
 *
 * 세 보스의 `isPractice && launch.practice?.counterOnly === true` 진입에서만 쓰는 순수 모듈이다.
 * 전투 엔진·기록·업적·저장과는 무관하며, rAF/setInterval/setTimeout을 직접 만들지 않는다.
 * 각 보스 컴포넌트의 기존 rAF 루프가 활성 게임 틱(일시정지·히트스톱 제외)마다 `stepCounterPractice`를
 * 한 번 호출하고, 입력(Space·캔버스·공격! 버튼)이 들어오면 `pressCounterPractice`를 호출한다.
 *
 * 계약(실전 반격 판정과 동일한 함수만 재사용):
 * - 반격 창은 270틱(`COUNTER_WINDOW`, 세 보스 공통)이다. 창을 만든 프레임에는 감소하지 않고,
 *   다음 활성 게임 틱부터 1씩 감소한다(창 시작 270 → … → 1 → 0에서 시간 초과).
 * - 입력은 창당 정확히 1회만 소비된다. 결과 분류는 `isPerfectTiming(timer, 270)`뿐이다
 *   (완벽 54..121 · 정상 그 밖의 1..270 · 시간 초과 timer 0).
 * - 결과(완벽·정상·시간 초과)가 확정되면 54개의 활성 게임 틱 동안 결과 홀드(`hold`) 뒤 새 창(270)을 연다.
 *   홀드는 호출자가 넘겨준 활성 틱에서만 줄어들므로 일시정지·히트스톱·탭 숨김에서 함께 멈춘다.
 * - 일시정지 중에는 `stepCounterPractice`·`pressCounterPractice` 모두 상태를 바꾸지 않는다.
 */
import { COUNTER_WINDOW, isPerfectTiming } from './counter';

/** 반격 전용 연습 창 길이(틱) — 실전 기본 반격 창과 같은 값(270). */
export const COUNTER_PRACTICE_WINDOW = COUNTER_WINDOW;

/** 결과 피드백 뒤 다음 창까지의 활성 게임 틱 홀드(54). */
export const COUNTER_PRACTICE_HOLD = 54;

export type CounterPracticeResult = 'perfect' | 'normal' | 'miss';
export type CounterPracticePhase = 'window' | 'hold';
export type CounterPracticeStepEvent = 'none' | 'miss' | 'reopen';

export interface CounterPracticeState {
  phase: CounterPracticePhase;
  /** 현재 반격 창에 남은 틱(창 시작 270, 생성 프레임에는 감소하지 않음). 결과 확정 뒤에는 마지막 값 유지. */
  timer: number;
  /** 결과 홀드에 남은 활성 게임 틱 */
  hold: number;
  /** 마지막으로 확정된 결과(창 진행 중에는 null) */
  result: CounterPracticeResult | null;
  /** 열린 반격 창 번호(시작 1, 새 창마다 +1) */
  windowIndex: number;
  /** 일시정지 여부 — 참이면 step·press 모두 무시한다. */
  paused: boolean;
}

/**
 * CMD-20261225-055 P0-A — 반격 전용 연습 키보드 포커스 접근성.
 * 반격 전용 연습에서 Space가 포커스된 버튼(공격!·다시 시작·일시정지/재개·연습 선택으로·타이틀로 등)을
 * 활성화하도록 전역 Space 가로채기를 양보할지 판정한다. 비연습·미러·일반 전투에서는 항상 false다.
 */
export function isCounterPracticeButtonSpace(
  practiceCounterOnly: boolean,
  code: string,
  targetIsButton: boolean,
): boolean {
  return practiceCounterOnly && targetIsButton && code === 'Space';
}

/**
 * CMD-20261225-055 P0-A — 반격 전용 연습에서 `공격!` 버튼의 키보드 활성화(Space·Enter로 발생하는
 * click은 `detail === 0`)만 반격 입력으로 받아들인다. 포인터 클릭(`detail >= 1`)은 기존
 * `onPointerDown` 경로가 처리하므로 여기서는 무시해 중복 소비를 막는다.
 */
export function isCounterPracticeKeyboardClick(practiceCounterOnly: boolean, detail: number): boolean {
  return practiceCounterOnly && detail === 0;
}

/** 반격 타이밍 전용 연습 진입 조건(연습 모드이고 `practice.counterOnly === true`일 때만). */
export function isCounterPracticeEntry(
  isPractice: boolean,
  practice: { counterOnly?: boolean } | null | undefined,
): boolean {
  return isPractice && practice?.counterOnly === true;
}

/** 창 하나를 연 새 상태(270틱, 아직 결과 없음). 시작·다시 시작·종료 정리에서 같은 초기 상태를 쓴다. */
export function createCounterPracticeState(): CounterPracticeState {
  return {
    phase: 'window',
    timer: COUNTER_PRACTICE_WINDOW,
    hold: 0,
    result: null,
    windowIndex: 1,
    paused: false,
  };
}

/** 재시작·종료 시 상태 정리 — 항상 첫 창(270)의 새 상태로 돌린다. */
export function resetCounterPracticeState(): CounterPracticeState {
  return createCounterPracticeState();
}

/** 지금 입력을 받을 수 있는 반격 창인가. */
export function isCounterPracticeWindowOpen(state: CounterPracticeState): boolean {
  return !state.paused && state.phase === 'window';
}

/** 기존 판정 함수(`isPerfectTiming`)만 사용한 결과 분류 — 완벽 아니면 정상. */
export function classifyCounterPracticeTimer(timer: number, window = COUNTER_PRACTICE_WINDOW): 'perfect' | 'normal' {
  return isPerfectTiming(timer, window) ? 'perfect' : 'normal';
}

/**
 * 반격 입력 1회. 창이 열려 있지 않거나(홀드·일시정지) 이미 소비한 창이면 null을 돌려주고 상태를 바꾸지 않는다.
 * 유효한 입력은 창당 정확히 1회만 소비되어 결과(완벽/정상)를 확정하고 54틱 홀드로 들어간다.
 */
export function pressCounterPractice(
  state: CounterPracticeState,
): { state: CounterPracticeState; result: 'perfect' | 'normal' } | null {
  if (!isCounterPracticeWindowOpen(state)) return null;
  const result = classifyCounterPracticeTimer(state.timer);
  return {
    state: { ...state, phase: 'hold', hold: COUNTER_PRACTICE_HOLD, result },
    result,
  };
}

/**
 * 활성 게임 틱 1회 진행.
 * - 창: 남은 틱을 1 줄이고 0이 되면 시간 초과(`miss`)로 홀드 진입.
 * - 홀드: 남은 홀드를 1 줄이고 0이 되면 새 창(270)을 연다(`reopen`).
 * - 일시정지: 아무것도 하지 않는다.
 */
export function stepCounterPractice(
  state: CounterPracticeState,
): { state: CounterPracticeState; event: CounterPracticeStepEvent } {
  if (state.paused) return { state, event: 'none' };
  if (state.phase === 'window') {
    const timer = state.timer - 1;
    if (timer > 0) return { state: { ...state, timer }, event: 'none' };
    return {
      state: { ...state, phase: 'hold', timer: 0, hold: COUNTER_PRACTICE_HOLD, result: 'miss' },
      event: 'miss',
    };
  }
  const hold = state.hold - 1;
  if (hold > 0) return { state: { ...state, hold }, event: 'none' };
  return {
    state: {
      ...state,
      phase: 'window',
      timer: COUNTER_PRACTICE_WINDOW,
      hold: 0,
      result: null,
      windowIndex: state.windowIndex + 1,
    },
    event: 'reopen',
  };
}

/** 일시정지 — 타이머·홀드를 그대로 보존한 채 진행만 멈춘다. */
export function pauseCounterPractice(state: CounterPracticeState): CounterPracticeState {
  return state.paused ? state : { ...state, paused: true };
}

/** 재개 — 보존된 타이머·홀드에서 이어 간다. */
export function resumeCounterPractice(state: CounterPracticeState): CounterPracticeState {
  return state.paused ? { ...state, paused: false } : state;
}

/** 화면·QA 표시용 요약(파생 값만 계산, 상태 변경 없음). */
export function counterPracticeSummary(state: CounterPracticeState): {
  phase: CounterPracticePhase;
  timer: number;
  hold: number;
  result: CounterPracticeResult | null;
  windowIndex: number;
  paused: boolean;
  windowOpen: boolean;
} {
  return {
    phase: state.phase,
    timer: state.timer,
    hold: state.hold,
    result: state.result,
    windowIndex: state.windowIndex,
    paused: state.paused,
    windowOpen: isCounterPracticeWindowOpen(state),
  };
}
