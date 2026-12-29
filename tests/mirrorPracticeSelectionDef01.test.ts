/**
 * CMD-20261225-049 — DEF-01 미러 연습 모드 선택값 경합 수정 영구 회귀 테스트.
 * 실행: npm run test:mirror-selection-cmd049
 *
 * 검증 계약
 *  A. 선택 전이(순수 함수 nextMirrorPracticeSelection) — 12개 정규 상태 × 13개 버튼 동작 156 전이에서
 *     한 번에 하나의 실행 모드만 활성(상호 배타) · 마지막 명시 선택이 실행 모드 · aria-pressed 단일 일치 ·
 *     요약/시작 바/전투 헤더 라벨 = 실제 실행 모드.
 *  B. 버튼 연속 클릭 순서 — 길이 1~3의 모든 시퀀스(13+169+2197=2,379)에서 선택값 경합 0.
 *     DEF-01 재현 시나리오(반격→2단계, 폭주→4사이클 등)에서 이전 모드가 해제되고 새 모드가 실행된다.
 *     '없음'은 무한 사이클만 해제하고, 특수 모드 토글은 다시 누르면 해제된다.
 *  C. 방어적 우선순위(mirrorPracticeKindFrom) 보존 — UI 경로 밖 충돌 값이 와도 반격 > 폭주 > 사이클 > 단계 > 패턴.
 *  D. 구조 가드 — TitleScreen이 단일 선택 상태 + 순수 전이/표시 함수를 쓰고 기존 setMirror* 개별 세터를 쓰지 않는다.
 */
import { readFileSync } from 'node:fs';
import {
  MIRROR_PRACTICE_SELECTION_NONE,
  mirrorPracticeKindFrom,
  mirrorPracticeModeLabelFrom,
  mirrorPracticeOptionPressed,
  nextMirrorPracticeSelection,
  practiceHeaderLabel,
  practicePrimaryLabel,
  practiceTierStatusLabel,
  type MirrorPracticeOption,
  type MirrorPracticeSelection,
  type MirrorPracticeSelectionAction,
  type PracticeTier,
} from '../src/game/practiceUi';
import { MIRROR_ATTACK_LABEL } from '../src/game/mirrorTitleMeta';
import { mirrorPracticeKind } from '../src/game/mirrorBattleFlow';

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

const PATTERNS = ['C1', 'G1', 'V1', 'M1'] as const;
const TIERS: PracticeTier[] = ['basic', 'enhanced'];
const CYCLES = [1, 4, 6, 8, 10] as const;
const STAGES = [1, 2, 3, 4] as const;

// 화면의 미러 추가 연습 옵션 13버튼(단계 5 · 무한 사이클 6 · 반격 · 폭주)
const ALL_OPTIONS: MirrorPracticeOption[] = [
  { group: 'stage', stage: 0 },
  { group: 'stage', stage: 1 },
  { group: 'stage', stage: 2 },
  { group: 'stage', stage: 3 },
  { group: 'stage', stage: 4 },
  { group: 'cycle', cycle: 0 },
  { group: 'cycle', cycle: 1 },
  { group: 'cycle', cycle: 4 },
  { group: 'cycle', cycle: 6 },
  { group: 'cycle', cycle: 8 },
  { group: 'cycle', cycle: 10 },
  { group: 'counter' },
  { group: 'rampage' },
];
// aria-pressed로 선택 상태를 표시하는 12버튼(없음 제외 — 없음은 해제 동작)
const TOGGLE_OPTIONS: MirrorPracticeOption[] = ALL_OPTIONS.filter((option) => !(option.group === 'cycle' && option.cycle === 0));

const ACTIONS: MirrorPracticeSelectionAction[] = [
  { kind: 'stage', stage: 0 },
  { kind: 'stage', stage: 1 },
  { kind: 'stage', stage: 2 },
  { kind: 'stage', stage: 3 },
  { kind: 'stage', stage: 4 },
  { kind: 'cycle', cycle: 0 },
  { kind: 'cycle', cycle: 1 },
  { kind: 'cycle', cycle: 4 },
  { kind: 'cycle', cycle: 6 },
  { kind: 'cycle', cycle: 8 },
  { kind: 'cycle', cycle: 10 },
  { kind: 'counter' },
  { kind: 'rampage' },
];

function optionId(option: MirrorPracticeOption): string {
  if (option.group === 'stage') return option.stage === 0 ? '패턴만' : `${option.stage}단계`;
  if (option.group === 'cycle') return option.cycle === 0 ? '없음' : `${option.cycle}사이클`;
  if (option.group === 'counter') return '반격 타이밍';
  return '최종 폭주';
}
function optionToAction(option: MirrorPracticeOption): MirrorPracticeSelectionAction {
  if (option.group === 'stage') return { kind: 'stage', stage: option.stage };
  if (option.group === 'cycle') return { kind: 'cycle', cycle: option.cycle };
  if (option.group === 'counter') return { kind: 'counter' };
  return { kind: 'rampage' };
}

function kindOf(state: MirrorPracticeSelection) {
  return mirrorPracticeKindFrom({
    mirrorStage: state.stage !== 0 ? state.stage : undefined,
    mirrorCycle: state.cycle !== 0 ? state.cycle : undefined,
    mirrorCounterOnly: state.counterOnly || undefined,
    mirrorRampage: state.rampage || undefined,
  });
}

const VALID_STATES: MirrorPracticeSelection[] = [
  { ...MIRROR_PRACTICE_SELECTION_NONE }, // 단일 패턴
  ...STAGES.map((stage) => ({ stage, cycle: 0, counterOnly: false, rampage: false })), // 단계
  ...CYCLES.map((cycle) => ({ stage: 0 as const, cycle, counterOnly: false, rampage: false })), // 무한 사이클
  { stage: 0, cycle: 0, counterOnly: true, rampage: false }, // 반격 타이밍
  { stage: 0, cycle: 0, counterOnly: false, rampage: true }, // 최종 폭주
];
const VALID_STATE_IDS = [
  'pattern', 'stage1', 'stage2', 'stage3', 'stage4', 'cycle1', 'cycle4', 'cycle6', 'cycle8', 'cycle10', 'counter', 'rampage',
];

function stateKey(state: MirrorPracticeSelection): string {
  return JSON.stringify([state.stage, state.cycle, state.counterOnly, state.rampage]);
}
function isNormalized(state: MirrorPracticeSelection): boolean {
  const actives = [state.stage > 0, state.cycle > 0, state.counterOnly, state.rampage].filter(Boolean).length;
  return actives <= 1;
}
function expectedKindAfter(current: MirrorPracticeSelection, action: MirrorPracticeSelectionAction) {
  if (action.kind === 'stage') return action.stage === 0 ? 'pattern' : 'stage';
  if (action.kind === 'cycle') {
    if (action.cycle > 0) return 'cycle';
    return current.cycle !== 0 ? 'pattern' : kindOf(current);
  }
  if (action.kind === 'counter') return current.counterOnly ? 'pattern' : 'counter';
  return current.rampage ? 'pattern' : 'rampage';
}
function expectedLabel(kind: string, state: MirrorPracticeSelection, pattern: string): string {
  if (kind === 'counter') return '반격 타이밍';
  if (kind === 'rampage') return '최종 폭주';
  if (kind === 'cycle') return `무한 ${state.cycle}사이클`;
  if (kind === 'stage') return `${state.stage}단계`;
  return MIRROR_ATTACK_LABEL[pattern as 'C1' | 'G1' | 'V1' | 'M1'].name;
}
function pressedIds(state: MirrorPracticeSelection): string[] {
  return TOGGLE_OPTIONS.filter((option) => mirrorPracticeOptionPressed(state, option)).map(optionId);
}
function expectedPressedId(kind: string, state: MirrorPracticeSelection): string {
  if (kind === 'counter') return '반격 타이밍';
  if (kind === 'rampage') return '최종 폭주';
  if (kind === 'cycle') return `${state.cycle}사이클`;
  if (kind === 'stage') return `${state.stage}단계`;
  return '패턴만';
}

// ── A. 선택 전이 전수 12 상태 × 13 동작 ─────────────────────────────────────
{
  equal('A 정규 상태 12개', VALID_STATES.length, 12);
  equal('A 옵션 버튼 13개', ALL_OPTIONS.length, 13);
  equal('A aria-pressed 옵션 12개(없음 제외)', TOGGLE_OPTIONS.length, 12);
  equal('A 동작 13개', ACTIONS.length, 13);
  equal('A 초기 상태 = 단일 패턴', stateKey(MIRROR_PRACTICE_SELECTION_NONE), stateKey(VALID_STATES[0]));
  equal('A 초기 kind', kindOf(MIRROR_PRACTICE_SELECTION_NONE), 'pattern');
  equal('A 초기 pressed', pressedIds(MIRROR_PRACTICE_SELECTION_NONE).join(','), '패턴만');
  // 없음 버튼은 어떤 정규 상태에서도 aria-pressed true가 아니다(해제 동작).
  for (const state of VALID_STATES) {
    equal(`A 없음 pressed=false [${stateKey(state)}]`, mirrorPracticeOptionPressed(state, { group: 'cycle', cycle: 0 }), false);
  }

  let transitions = 0;
  for (let si = 0; si < VALID_STATES.length; si += 1) {
    const current = VALID_STATES[si];
    const currentId = VALID_STATE_IDS[si];
    equal(`A 상태 ${currentId} 정규형`, isNormalized(current), true);
    for (const action of ACTIONS) {
      transitions += 1;
      const next = nextMirrorPracticeSelection(current, action);
      const name = `A ${currentId} → ${JSON.stringify(action)}`;
      check(`${name} 정규형(상호 배타)`, isNormalized(next), next);
      check(`${name} 정규 상태`, VALID_STATES.some((state) => stateKey(state) === stateKey(next)), next);
      const kind = kindOf(next);
      equal(`${name} 실행 모드`, kind, expectedKindAfter(current, action));
      // 방어적 우선순위 함수(mirrorPracticeKind)와도 일치(정규 상태이므로 당연히 일치해야 함)
      equal(`${name} flow kind 일치`, mirrorPracticeKind({
        pattern: 'C1', tier: 'basic',
        stage: next.stage !== 0 ? next.stage as 1 | 2 | 3 | 4 : undefined,
        cycle: next.cycle !== 0 ? next.cycle : undefined,
        counterOnly: next.counterOnly || undefined,
        rampage: next.rampage || undefined,
      }), kind);
      const pressed = pressedIds(next);
      equal(`${name} pressed 단일`, pressed.length, 1);
      equal(`${name} pressed = 실행 모드`, pressed[0], expectedPressedId(kind, next));
      // 표시 = 실행: 요약·시작 바·헤더 라벨
      for (const pattern of PATTERNS) {
        for (const tier of TIERS) {
          const config = {
            bossId: 'mirror' as const,
            pattern,
            tier,
            mirrorStage: next.stage !== 0 ? next.stage : undefined,
            mirrorCycle: next.cycle !== 0 ? next.cycle : undefined,
            mirrorCounterOnly: next.counterOnly || undefined,
            mirrorRampage: next.rampage || undefined,
          };
          const label = expectedLabel(kind, next, pattern);
          equal(`${name} ${pattern}/${tier} 기본 라벨`, practicePrimaryLabel(config), label);
          equal(`${name} ${pattern}/${tier} 모드 라벨`, mirrorPracticeModeLabelFrom(config), label);
          equal(`${name} ${pattern}/${tier} 헤더`, practiceHeaderLabel(config), `연습 · ${label}`);
          const tierApplies = kind === 'pattern' || kind === 'stage';
          equal(`${name} ${pattern}/${tier} tier 상태`, practiceTierStatusLabel(config),
            tierApplies ? (tier === 'enhanced' ? '강화형' : '기본형') : (tier === 'enhanced' ? '강화형 미적용(기본형과 동일)' : '기본형(강화형과 동일)'));
        }
      }
    }
  }
  equal('A 전이 수 156', transitions, 156);
}

// ── B. 버튼 연속 클릭 순서(길이 1~3 전수) + DEF-01 재현 시나리오 ────────────
{
  // 시퀀스 길이 1~3 전수: 매 단계 정규형·경합 0·pressed 단일 확인
  let sequences = 0;
  let steps = 0;
  let conflicts = 0;
  let pressedMismatch = 0;
  function walk(state: MirrorPracticeSelection, depth: number, path: string[]): void {
    if (depth === 0) return;
    for (const action of ACTIONS) {
      const next = nextMirrorPracticeSelection(state, action);
      steps += 1;
      const nextPath = [...path, `${action.kind}:${'stage' in action ? action.stage : 'cycle' in action ? action.cycle : ''}`];
      if (!isNormalized(next)) conflicts += 1;
      const pressed = pressedIds(next);
      if (pressed.length !== 1 || pressed[0] !== expectedPressedId(kindOf(next), next)) pressedMismatch += 1;
      if (depth === 1) {
        sequences += 1;
        check(`B 시퀀스 ${nextPath.join(' → ')}`, isNormalized(next) && pressed.length === 1
          && kindOf(next) === expectedKindAfter(state, action), { next, pressed });
      }
      walk(next, depth - 1, nextPath);
    }
  }
  walk({ ...MIRROR_PRACTICE_SELECTION_NONE }, 3, []);
  equal('B 길이 3 시퀀스 2,197', sequences, 13 * 13 * 13);
  equal('B 길이 1~3 전 시퀀스 스텝 2,379', steps, 13 + 169 + 2197);
  equal('B 전 시퀀스 선택값 경합 0', conflicts, 0);
  equal('B 전 시퀀스 pressed 불일치 0', pressedMismatch, 0);

  // DEF-01 재현 시나리오: 버튼 클릭 전이를 순서대로 적용
  const click = (state: MirrorPracticeSelection, label: string) => {
    const option = ALL_OPTIONS.find((candidate) => optionId(candidate) === label);
    if (!option) throw new Error(`unknown option ${label}`);
    return nextMirrorPracticeSelection(state, optionToAction(option));
  };
  const run = (labels: string[]) => labels.reduce((state, label) => click(state, label), { ...MIRROR_PRACTICE_SELECTION_NONE });

  // 1) 반격 타이밍 → 2단계: 새 선택(2단계)이 실행, 반격 해제
  const s1 = run(['반격 타이밍', '2단계']);
  equal('B DEF-01 반격→2단계 실행', kindOf(s1), 'stage');
  equal('B DEF-01 반격→2단계 stage', s1.stage, 2);
  equal('B DEF-01 반격→2단계 반격 해제', s1.counterOnly, false);
  equal('B DEF-01 반격→2단계 pressed', pressedIds(s1).join(','), '2단계');
  // 2) 최종 폭주 → 4사이클: 4사이클이 실행, 폭주 해제
  const s2 = run(['최종 폭주', '4사이클']);
  equal('B DEF-01 폭주→4사이클 실행', kindOf(s2), 'cycle');
  equal('B DEF-01 폭주→4사이클 cycle', s2.cycle, 4);
  equal('B DEF-01 폭주→4사이클 폭주 해제', s2.rampage, false);
  equal('B DEF-01 폭주→4사이클 pressed', pressedIds(s2).join(','), '4사이클');
  // 3) 반격 → 최종 폭주: 폭주가 실행, 반격 해제
  const s3 = run(['반격 타이밍', '최종 폭주']);
  equal('B 반격→폭주 실행', kindOf(s3), 'rampage');
  equal('B 반격→폭주 반격 해제', s3.counterOnly, false);
  equal('B 반격→폭주 pressed', pressedIds(s3).join(','), '최종 폭주');
  // 4) 반격 → 4사이클 → 1단계: 마지막 선택(1단계) 실행
  const s4 = run(['반격 타이밍', '4사이클', '1단계']);
  equal('B 반격→4사이클→1단계 실행', kindOf(s4), 'stage');
  equal('B 반격→4사이클→1단계 stage', s4.stage, 1);
  equal('B 반격→4사이클→1단계 pressed', pressedIds(s4).join(','), '1단계');
  // 5) 2단계 → 4사이클 → 최종 폭주: 마지막 선택 실행
  const s5 = run(['2단계', '4사이클', '최종 폭주']);
  equal('B 2단계→4사이클→폭주 실행', kindOf(s5), 'rampage');
  equal('B 2단계→4사이클→폭주 pressed', pressedIds(s5).join(','), '최종 폭주');
  // 6) 패턴만 = 단일 패턴 복귀(모든 추가 선택 해제)
  for (const before of ['1단계', '4사이클', '반격 타이밍', '최종 폭주']) {
    const s = run([before, '패턴만']);
    equal(`B ${before}→패턴만 단일 패턴`, stateKey(s), stateKey(MIRROR_PRACTICE_SELECTION_NONE));
    equal(`B ${before}→패턴만 pressed`, pressedIds(s).join(','), '패턴만');
  }
  // 7) 없음 = 무한 사이클 해제 → 단일 패턴
  const s7 = run(['4사이클', '없음']);
  equal('B 4사이클→없음 단일 패턴', stateKey(s7), stateKey(MIRROR_PRACTICE_SELECTION_NONE));
  equal('B 4사이클→없음 pressed', pressedIds(s7).join(','), '패턴만');
  // 8) 없음은 다른 모드를 건드리지 않는다(무한 사이클이 이미 없을 때)
  for (const [before, expectedKind] of [['2단계', 'stage'], ['반격 타이밍', 'counter'], ['최종 폭주', 'rampage']] as const) {
    const s = run([before, '없음']);
    equal(`B ${before}→없음 유지`, kindOf(s), expectedKind);
  }
  // 9) 특수 모드 토글 해제: 다시 누르면 단일 패턴 복귀
  const s9a = run(['반격 타이밍', '반격 타이밍']);
  equal('B 반격 토글 해제', stateKey(s9a), stateKey(MIRROR_PRACTICE_SELECTION_NONE));
  const s9b = run(['최종 폭주', '최종 폭주']);
  equal('B 폭주 토글 해제', stateKey(s9b), stateKey(MIRROR_PRACTICE_SELECTION_NONE));
  // 10) 반격 → 2단계 → 반격: 반격이 다시 실행, 2단계 해제
  const s10 = run(['반격 타이밍', '2단계', '반격 타이밍']);
  equal('B 반격→2단계→반격 실행', kindOf(s10), 'counter');
  equal('B 반격→2단계→반격 stage 해제', s10.stage, 0);
  equal('B 반격→2단계→반격 pressed', pressedIds(s10).join(','), '반격 타이밍');
}

// ── C. 방어적 우선순위(mirrorPracticeKindFrom) 보존 ─────────────────────────
{
  const conflict1 = { bossId: 'mirror' as const, pattern: 'C1' as const, tier: 'basic' as const, mirrorStage: 2 as const, mirrorCounterOnly: true };
  equal('C 충돌 값 우선순위 반격', mirrorPracticeKindFrom(conflict1), 'counter');
  const conflict2 = { bossId: 'mirror' as const, pattern: 'C1' as const, tier: 'basic' as const, mirrorCycle: 4, mirrorRampage: true };
  equal('C 충돌 값 우선순위 폭주', mirrorPracticeKindFrom(conflict2), 'rampage');
  const conflict3 = { bossId: 'mirror' as const, pattern: 'C1' as const, tier: 'basic' as const, mirrorStage: 3 as const, mirrorCycle: 4 };
  equal('C 충돌 값 우선순위 사이클', mirrorPracticeKindFrom(conflict3), 'cycle');
  const conflict4 = { bossId: 'mirror' as const, pattern: 'C1' as const, tier: 'basic' as const, mirrorStage: 3 as const };
  equal('C 충돌 값 우선순위 단계', mirrorPracticeKindFrom(conflict4), 'stage');
  equal('C 값 없음 우선순위 패턴', mirrorPracticeKindFrom({ bossId: 'mirror', pattern: 'C1', tier: 'basic' }), 'pattern');
}

// ── D. 구조 가드 — TitleScreen 단일 상태·순수 함수 사용 ─────────────────────
{
  const title = readFileSync('src/components/TitleScreen.tsx', 'utf8');
  const practiceUi = readFileSync('src/game/practiceUi.ts', 'utf8');
  check('D 개별 세터(setMirrorStage/Cycle/CounterOnly/RampagePractice) 잔존 0',
    !/setMirror(Stage|Cycle|CounterOnly|RampagePractice)\b/.test(title));
  check('D 단일 선택 상태 useState', title.includes('useState<MirrorPracticeSelection>(MIRROR_PRACTICE_SELECTION_NONE)'));
  check('D 순수 전이 함수 사용', title.includes('nextMirrorPracticeSelection(prev, action)'));
  check('D 선택 상태에서 4값 파생', title.includes('const mirrorStage = mirrorSelection.stage;')
    && title.includes('const mirrorCycle = mirrorSelection.cycle;')
    && title.includes('const mirrorCounterOnly = mirrorSelection.counterOnly;')
    && title.includes('const mirrorRampagePractice = mirrorSelection.rampage;'));
  equal('D aria-pressed 전부 mirrorPracticeOptionPressed 경유', (title.match(/aria-pressed=\{mirrorPracticeOptionPressed\(mirrorSelection, \{/g) ?? []).length, 4);
  check('D 단계 버튼 전이', title.includes("onClick={() => updateMirrorSelection({ kind: 'stage', stage })}"));
  check('D 사이클 버튼 전이', title.includes("onClick={() => updateMirrorSelection({ kind: 'cycle', cycle })}"));
  check('D 반격 토글 전이', title.includes("onClick={() => updateMirrorSelection({ kind: 'counter' })}"));
  check('D 폭주 토글 전이', title.includes("onClick={() => updateMirrorSelection({ kind: 'rampage' })}"));
  // 미러 옵션 13개 유지
  for (const token of ['[0, 1, 2, 3, 4]', '[0, 1, 4, 6, 8, 10]', "'패턴만'", "'없음'", '반격 타이밍만 연습', '최종 폭주 연습']) {
    check(`D 미러 옵션 유지 '${token}'`, title.includes(token));
  }
  // practiceUi 순수 전이 함수 내보내기
  check('D nextMirrorPracticeSelection export', practiceUi.includes('export function nextMirrorPracticeSelection('));
  check('D mirrorPracticeOptionPressed export', practiceUi.includes('export function mirrorPracticeOptionPressed('));
  check('D MIRROR_PRACTICE_SELECTION_NONE export', practiceUi.includes('export const MIRROR_PRACTICE_SELECTION_NONE'));
  // 공격·판정·난이도 파일 변경 0(이 테스트는 UI 모듈만 참조) — mirrorBattleFlow 우선순위 함수 유지
  check('D mirrorPracticeKind 방어적 우선순위 보존(소스)', /if \(config\.counterOnly\) return 'counter';/.test(
    readFileSync('src/game/mirrorBattleFlow.ts', 'utf8')));
}

if (failures.length > 0) {
  console.error(failures.slice(0, 30).join('\n'));
  console.error(`✗ mirrorPracticeSelectionDef01 테스트 실패 ${failures.length}건 / 통과 ${passed}건`);
  process.exit(1);
}
console.log(`✓ mirrorPracticeSelectionDef01 테스트 ${passed}건 모두 통과`);
