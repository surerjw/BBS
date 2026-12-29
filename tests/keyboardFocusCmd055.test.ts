/**
 * CMD-20261225-055 P0-A — 반격 타이밍 전용 연습 키보드 포커스 접근성 영구 회귀 테스트.
 * 실행: npm run test:keyboard-focus-cmd055
 *
 * 검증 계약(GPT CMD-055 P0-A 확정안)
 *  A. 순수 판정 헬퍼 `isCounterPracticeButtonSpace` · `isCounterPracticeKeyboardClick`
 *     - 반격 전용 연습(practiceCounterOnly)에서만 동작한다.
 *     - Space + 포커스된 버튼(targetIsButton)일 때만 전역 Space 가로채기를 양보한다.
 *     - 공격! 버튼의 키보드 활성화 click(detail 0)만 반격 입력으로 받는다(포인터 click detail>=1 무시).
 *  B. 3보스 컴포넌트(크로노·기어 나이트·보이드) 소스 가드
 *     - 전역 keydown Space 분기가 버튼 대상 Space를 양보하도록 `isCounterPracticeButtonSpace(practiceCounterOnly, ...)`를
 *       호출하고, 버튼이 아닌 대상(전투 영역·캔버스·배경)은 기존처럼 preventDefault + 공격 1회다.
 *     - 공격! 버튼은 onPointerDown 경로를 유지하면서 키보드 click만 onClick에서 attackBoss로 연결한다.
 *     - 다시 시작·일시정지/재개·연습 선택으로 버튼은 기존 onClick으로 네이티브 키보드 활성화(Space/Enter → click)를 받는다.
 *     - Enter 분기·repeat 차단·KEYS 이동 처리는 바뀌지 않는다.
 *  C. 비연습·미러·전역 입력 비변경
 *     - App.tsx·MirrorBattle.tsx·mirrorBattleFlow.ts·mirrorBoss.ts·mirrorRender.ts·mirrorGenerator.ts·
 *       counter.ts·sound.ts 해시 불변(기준 32a66ac) · 의존성 4/14 유지.
 *  D. 계약 결정표(전투 영역 Space·버튼 Space 양보·비연습 유지·repeat 0)
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  isCounterPracticeButtonSpace,
  isCounterPracticeKeyboardClick,
} from '../src/game/counterPractice';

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

// ── A. 순수 판정 헬퍼 ──────────────────────────────────────────────────────
{
  equal('A 버튼 Space 양보(반격 전용+버튼+Space)', isCounterPracticeButtonSpace(true, 'Space', true), true);
  equal('A 배경 Space 양보 안 함(반격 전용)', isCounterPracticeButtonSpace(true, 'Space', false), false);
  equal('A Enter는 Space 양보 대상 아님', isCounterPracticeButtonSpace(true, 'Enter', true), false);
  equal('A 이동키는 Space 양보 대상 아님', isCounterPracticeButtonSpace(true, 'ArrowLeft', true), false);
  equal('A 비연습에서는 버튼 Space도 양보 안 함(기존 유지)', isCounterPracticeButtonSpace(false, 'Space', true), false);
  equal('A 비연습 배경 Space 양보 안 함', isCounterPracticeButtonSpace(false, 'Space', false), false);
  equal('A 키보드 click detail 0만 반격', isCounterPracticeKeyboardClick(true, 0), true);
  equal('A 포인터 click detail 1 무시', isCounterPracticeKeyboardClick(true, 1), false);
  equal('A 더블 click detail 2 무시', isCounterPracticeKeyboardClick(true, 2), false);
  equal('A 비연습에서는 키보드 click도 무시', isCounterPracticeKeyboardClick(false, 0), false);
}

// ── B. 3보스 컴포넌트 키보드 포커스 소스 가드 ──────────────────────────────
{
  const components: { name: string; file: string }[] = [
    { name: 'chrono', file: 'src/components/BossBattle.tsx' },
    { name: 'gearknight', file: 'src/components/GearKnightBattle.tsx' },
    { name: 'void', file: 'src/components/VoidBattle.tsx' },
  ];
  for (const { name, file } of components) {
    const src = readFileSync(file, 'utf8');
    check(`B ${name} 헬퍼 import(버튼 Space)`, src.includes('isCounterPracticeButtonSpace,'));
    check(`B ${name} 헬퍼 import(키보드 click)`, src.includes('isCounterPracticeKeyboardClick,'));
    // keydown Space 분기: 버튼 대상 Space를 양보(return, preventDefault 없음)
    check(
      `B ${name} keydown Space 버튼 판정 target instanceof HTMLElement && closest('button')`,
      src.includes("const targetIsButton = target instanceof HTMLElement && target.closest('button') !== null;"),
    );
    check(
      `B ${name} keydown Space 버튼 대상이면 양보(전용 조건 practiceCounterOnly, preventDefault 이전)`,
      /if \(e\.code === 'Space'\) \{[\s\S]{0,700}if \(isCounterPracticeButtonSpace\(practiceCounterOnly, e\.code, targetIsButton\)\) return;[\s\S]{0,200}e\.preventDefault\(\);/.test(src),
    );
    check(
      `B ${name} 버튼 양보 뒤에도 기존 repeat 차단 유지`,
      /if \(isCounterPracticeButtonSpace\(practiceCounterOnly, e\.code, targetIsButton\)\) return;[\s\S]{0,400}e\.code === 'Space'[\s\S]{0,200}if \(e\.repeat\) return;/.test(src) ||
        /if \(isCounterPracticeButtonSpace\(practiceCounterOnly, e\.code, targetIsButton\)\) return;[\s\S]{0,400}if \(e\.repeat\) return;/.test(src),
    );
    equal(`B ${name} 버튼 Space 양보 호출은 1곳`, (src.match(/if \(isCounterPracticeButtonSpace\(/g) ?? []).length, 1);
    check(`B ${name} 양보 조건은 practiceCounterOnly 단일`, !src.includes('isCounterPracticeButtonSpace(true') && !src.includes('isCounterPracticeButtonSpace(false'));
    // 공격! 버튼: onPointerDown 유지 + 키보드 click(detail 0)만 onClick에서 attackBoss
    check(
      `B ${name} 공격! 버튼 onPointerDown attackBoss 유지`,
      src.includes("onPointerDown={(event) => { event.preventDefault(); attackBoss(); }}"),
    );
    check(
      `B ${name} 공격! 버튼 onClick 키보드 click 판정`,
      /onPointerDown=\{\(event\) => \{ event\.preventDefault\(\); attackBoss\(\); \}\}\s*onClick=\{\(event\) => \{[\s\S]{0,300}if \(isCounterPracticeKeyboardClick\(practiceCounterOnly, event\.detail\)\) attackBoss\(\);/.test(src),
    );
    equal(`B ${name} 키보드 click 판정 호출은 1곳`, (src.match(/if \(isCounterPracticeKeyboardClick\(practiceCounterOnly, event\.detail\)\) attackBoss\(\);/g) ?? []).length, 1);
    // 기존 버튼 onClick(네이티브 Space·Enter 활성화) 유지
    check(`B ${name} 다시 시작 버튼 onClick 유지`, src.includes('onClick={restartPractice}'));
    check(`B ${name} 일시정지/재개 버튼 onClick 유지`, src.includes('onClick={togglePracticePause}'));
    check(`B ${name} 연습 선택으로 버튼 onClick 유지`, src.includes('onClick={() => onPracticeSelect?.()}'));
    // Enter 분기·KEYS 처리 불변
    check(`B ${name} Enter 결과 오버레이 분기 불변`, src.includes("if (e.code === 'Enter' && !e.repeat && (stateRef.current.overlay === 'victory' || stateRef.current.overlay === 'defeat')) {"));
    check(`B ${name} Enter는 반격 전용에서 개입하지 않음(기존 그대로)`, !src.includes('isCounterPracticeKeyboardClick(practiceCounterOnly, e.detail)'));
    check(`B ${name} KEYS 이동 처리 불변`, /if \(KEYS\[e\.code\]\) \{\s*\n\s*stateRef\.current\.keys\.add\(e\.code\);\s*\n\s*e\.preventDefault\(\);\s*\n\s*\}/.test(src));
    check(`B ${name} keydown 리스너는 window 그대로`, src.includes("window.addEventListener('keydown', down);"));
    // Canvas 포인터 입력: 반격 전용에서 버튼 포커스를 해제해 다음 Space가 버튼이 아닌 전투 영역 입력이 되게 한다
    check(
      `B ${name} Canvas 포인터 입력 시 반격 전용 버튼 포커스 해제`,
      /onPointerDown=\{\(event\) => \{\s*\n\s*event\.preventDefault\(\);\s*\n\s*\/\/ CMD-20261225-055 P0-A: 반격 전용 연습에서 Canvas를 누르면[\s\S]{0,160}if \(practiceCounterOnly && document\.activeElement instanceof HTMLElement\) document\.activeElement\.blur\(\);/.test(src),
    );
    check(
      `B ${name} Canvas 포커스 해제는 반격 전용 조건부`,
      !src.includes('document.activeElement.blur();\n') || src.includes('if (practiceCounterOnly && document.activeElement instanceof HTMLElement) document.activeElement.blur();'),
    );
  }
}

// ── C. 비연습·미러·전역 입력 비변경 ─────────────────────────────────────────
// CMD-20261225-057 승인 계약 갱신: MirrorBattle.tsx 는 결과 오버레이 저장 상태 표시(readOnly 안내·bestSaveStateLabel 게이트)와
// reconcile readOnly 비교·상수 import 만 변경했다 — 키보드 포커스·입력·전투 계약 변경 0.
  // CMD-20261225-059 승인 계약 갱신: MirrorBattle.tsx 는 RC-02 결과 성장 비교(ResultGrowth 렌더·runOutcome outcome 필드)와
  // 결과 오버레이 포커스 버튼 Enter 양보(타이틀로·다시 도전)만 변경했다 — 반격 입력·전투 계약 변경 0.
{
  const unchanged: [string, string][] = [
    ['src/App.tsx', '6e3f29248be102251195c44e25b2232558b556c541e529de3991730ea95d228b'],
    ['src/components/MirrorBattle.tsx', '79d766b7a806a661f54d039d4d154334b142880230f8fb96f53d5a90d8b40adb'],
    ['src/game/mirrorBattleFlow.ts', '2e0e992728a71edc6d6131cb3a1dbf93550663729d1d669b8e476696caf0525f'],
    ['src/game/mirrorBoss.ts', '72e75fb414b89da1dca0b22e20d796439f41e2ce0c5a1af27206647c32b196a3'],
    ['src/game/mirrorRender.ts', 'f487e61c700a458d40714c988561700626eeb2065268f9786f73e255444b6d4a'],
    ['src/game/mirrorGenerator.ts', '9828cf3f79fdc5c6e830c2145dc646bc27c9aa7638f972a177da8fc30a23080b'],
    ['src/game/counter.ts', '0a150528d97006894dc7f3e3653c5030209d9d7658fc4205786a1491d582d571'],
    ['src/game/sound.ts', 'a29eb873ff77dcfe78138dc5fb80dc5f577d3d190f940a4b3d0a0b6d102afd15'],
  ];
  for (const [file, hash] of unchanged) {
    equal(`C 불변 파일 ${file}`, sha256(readFileSync(file, 'utf8')), hash);
  }
  const cpSrc = readFileSync('src/game/counterPractice.ts', 'utf8');
  check('C counterPractice.ts 헬퍼는 DOM·전역 없음', !/\bwindow\.|\bdocument\.|HTMLElement/.test(cpSrc));
  check('C counterPractice.ts 헬퍼는 저장·업적·DB 없음', !/saveRecord|grantAchievement|submitRun|localStorage|supabase/.test(cpSrc));
  const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { dependencies: Record<string, string>; devDependencies: Record<string, string> };
  equal('C 의존성 수 유지(4)', Object.keys(pkg.dependencies).length, 4);
  equal('C devDependencies 수 유지(14)', Object.keys(pkg.devDependencies).length, 14);
}

// ── D. 계약 결정표(핸들러와 같은 판정 순서를 그대로 재현) ────────────────────
{
  /**
   * keydown Space 분기 재현:
   *   isCounterPracticeButtonSpace(practiceCounterOnly, code, targetIsButton) → 양보(버튼 기본 동작, preventDefault 없음)
   *   아니면 preventDefault 후 repeat 무시, playerTurn에서 attack 1회.
   */
  function simulateSpace(practiceCounterOnly: boolean, targetIsButton: boolean, repeat: boolean, overlay: string) {
    if (isCounterPracticeButtonSpace(practiceCounterOnly, 'Space', targetIsButton)) return { yielded: true, prevented: false, attacks: 0 };
    let attacks = 0;
    if (!repeat && overlay === 'playerTurn') attacks = 1;
    return { yielded: false, prevented: true, attacks };
  }
  const t1 = simulateSpace(true, false, false, 'playerTurn');
  check('D 전투 영역 Space → 반격 1회', !t1.yielded && t1.prevented && t1.attacks === 1, t1);
  const t2 = simulateSpace(true, false, false, 'transition');
  check('D 홀드 중 전투 영역 Space → 소비 0', !t2.yielded && t2.attacks === 0, t2);
  const t3 = simulateSpace(true, false, true, 'playerTurn');
  check('D 전투 영역 repeat Space → 소비 0', t3.attacks === 0, t3);
  const t4 = simulateSpace(true, true, false, 'playerTurn');
  check('D 포커스된 버튼 Space → 양보(버튼이 Space로 활성화)', t4.yielded && !t4.prevented && t4.attacks === 0, t4);
  const t5 = simulateSpace(false, true, false, 'playerTurn');
  check('D 비연습(일반 전투) 버튼 Space → 기존처럼 전역 공격 처리(변경 없음)', !t5.yielded && t5.prevented && t5.attacks === 1, t5);
  const t6 = simulateSpace(false, false, false, 'playerTurn');
  check('D 비연습 전투 영역 Space → 기존처럼 공격 1회', !t6.yielded && t6.prevented && t6.attacks === 1, t6);

  // 공격! 버튼 활성화 click: 키보드(detail 0)만 1회, 포인터(detail>=1)는 onPointerDown 경로 몫
  const keyboardClick = isCounterPracticeKeyboardClick(true, 0);
  const pointerClick = isCounterPracticeKeyboardClick(true, 1);
  check('D 공격! 버튼 키보드 Space/Enter → 반격 1회', keyboardClick === true && pointerClick === false, { keyboardClick, pointerClick });
  check('D 공격! 버튼 포인터 click은 중복 소비 0', !isCounterPracticeKeyboardClick(true, 1) && !isCounterPracticeKeyboardClick(false, 1));
}

if (failures.length > 0) {
  console.error(failures.join('\n'));
  console.error(`✗ keyboardFocusCmd055 테스트 실패 ${failures.length}건 / 통과 ${passed}건`);
  process.exit(1);
}
console.log(`✓ keyboardFocusCmd055 테스트 ${passed}건 모두 통과`);
