/**
 * CMD-20261225-051 — 연습모드 UX 개선 2차 영구 회귀 테스트.
 * 실행: npm run test:practice-ux2-cmd051
 *
 * 검증 계약
 *  A. P3 보이드 공간 압축(compress) 티어 표시 정합성
 *     - 기본형 mods {} vs 강화형 mods {bulletBonus:4, speedScale:1.06, cadenceScale:0.88}를
 *       동일 시드로 전 주기(3사이클, 1,400f) 비교: 깊이·예고·수축·유지·확장·재발동 간격·중력·판정·피해가 완전히 동일.
 *     - 재발동 간격은 쿨다운(cadenceScale)과 무관하게 450f다(phase=idle 게이트).
 *     - 따라서 practiceTierApplies(void/compress)는 false — 상태 라벨·인트로·강화 안내가 '미적용(기본형과 동일)'으로 통일된다.
 *     - 공간 압축 수치(깊이 0.38×1.03, 판정 유예 54f, 피해 1)는 바뀌지 않았다.
 *     - 나머지 보이드 3패턴(collapse/flip/orbit)은 강화형이 실제 적용된다.
 *  B. PC-03 반복 연습·일시정지(크로노·기어 나이트·보이드) 구조 계약
 *     - 연습 제어 행에 '패턴 다시'와 '일시정지/재개'가 있다.
 *     - '패턴 다시'(restartPractice)는 같은 패턴을 유지하고 HP·위치·무적·탄환/구조·예약 타이머를 초기화하며
 *       인트로 없이 즉시 시작한다. rAF(gameKey) 재생성 0, 기록·업적 저장 경로 0.
 *     - 수동 일시정지는 clock 정지·입력 초기화·overlay paused를 쓰고 rotatedPauseRef를 건드리지 않는다
 *       (탭 가시성 회복·회전 복귀로 자동 재개되지 않음). 가로 회전 자동 재개는 hidden이면 하지 않는다.
 *     - +1f(프레임 관찰)는 미러 전용으로만 유지하고 다른 보스로 확대하지 않는다.
 *  C. PC-04 패배 후 연습 동선(4보스)
 *     - 연습 결과 화면은 '같은 패턴 다시'·'패턴 선택으로'·'타이틀로' 3버튼.
 *     - '같은 패턴 다시'는 인트로 없이 즉시 재시작(restartPractice/restartPattern), Enter 키도 연습에서는 같은 동작.
 *     - '패턴 선택으로'는 App의 returnToPracticeSelect → TitleScreen initialPractice로 보스·패턴·티어·미러 옵션 복원.
 *     - 일반·불가능·무한 결과 화면의 '다시 도전'·'타이틀로'는 그대로 유지.
 */
import { readFileSync } from 'node:fs';
import {
  createVoidEngine,
  startVoidPattern,
  stepVoid,
  voidPatternDue,
  voidPlayerGravity,
  VOID_COMPRESS_CYCLE_FRAMES,
  VOID_COMPRESS_PATTERN_FRAMES,
  VOID_COMPRESS_REST_FRAMES,
} from '../src/game/voidBoss';
import {
  MIRROR_PRACTICE_SELECTION_NONE,
  mirrorPracticeSelectionFrom,
  nextMirrorPracticeSelection,
  practiceHeaderLabel,
  practiceIntroText,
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
  failures.push(`${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail)}`}`);
}
function equal(name: string, actual: unknown, expected: unknown): void {
  check(name, Object.is(actual, expected), { actual, expected });
}

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BASIC_VOID_MODS = {};
const ENHANCED_VOID_MODS = { bulletBonus: 4, speedScale: 1.06, cadenceScale: 0.88 };

/** 연습 1단계 normal · 공간 압축 단일 패턴을 실제 루프 순서(maintainPatterns → stepVoid)로 실행한다. */
function runVoidCompressCycle(mods: Record<string, number>, frames: number) {
  Math.random = mulberry32(4242);
  const engine = createVoidEngine();
  const player = { x: 240, y: 380 };
  const probe = { x: 200, y: 300 };
  const starts: number[] = [];
  const framesOut: string[] = [];
  const events: string[] = [];
  let totalDamage = 0;
  for (let f = 0; f < frames; f += 1) {
    if (voidPatternDue(engine, 'compress')) {
      const ev = startVoidPattern(engine, 'compress', 'normal', 1, player, mods);
      if (ev.includes('compressStart')) starts.push(f);
      for (const e of ev) events.push(`${f}:${e}`);
    }
    const res = stepVoid(engine, 'normal', player, mods);
    for (const e of res.events) events.push(`${f}:${e}`);
    totalDamage += res.damage;
    const z = engine.compress;
    const g = voidPlayerGravity(engine, probe.x, probe.y, 'normal', mods);
    framesOut.push(JSON.stringify({
      phase: z.phase,
      t: z.t,
      depth: Math.round(z.depth * 1e9) / 1e9,
      halfW: Math.round(z.halfW * 1e4) / 1e4,
      halfH: Math.round(z.halfH * 1e4) / 1e4,
      outTimer: z.outTimer,
      bullets: engine.bullets.length,
      gravity: [Math.round(g.x * 1e6) / 1e6, Math.round(g.y * 1e6) / 1e6],
      damage: res.damage,
    }));
  }
  return { starts, framesOut: framesOut.join('|'), events: events.join('|'), totalDamage, engine };
}

// ── A. P3 보이드 공간 압축 전 주기 동일성 ──────────────────────────────────
{
  const frames = 1400; // 3사이클(450f 간격) 이상
  const basic = runVoidCompressCycle(BASIC_VOID_MODS, frames);
  const enhanced = runVoidCompressCycle(ENHANCED_VOID_MODS, frames);

  equal('A compress 기본형 재발동 프레임', basic.starts.join(','), '0,450,900,1350');
  equal('A compress 강화형 재발동 프레임', enhanced.starts.join(','), '0,450,900,1350');
  equal('A compress 재발동 간격 450f (패턴 414 + 휴지 36)', VOID_COMPRESS_PATTERN_FRAMES + VOID_COMPRESS_REST_FRAMES, VOID_COMPRESS_CYCLE_FRAMES);
  equal('A compress 사이클 상수 450', VOID_COMPRESS_CYCLE_FRAMES, 450);
  equal('A compress 기본형 vs 강화형 전 프레임 관측 상태 완전 동일', basic.framesOut === enhanced.framesOut, true);
  equal('A compress 기본형 vs 강화형 이벤트 시퀀스 동일', basic.events === enhanced.events, true);
  equal('A compress 기본형 vs 강화형 피해 합계 동일', basic.totalDamage, enhanced.totalDamage);
  check('A compress는 탄환을 만들지 않는다', basic.engine.bullets.length === 0, basic.engine.bullets.length);
  equal('A compress 기본형 깊이(0.38×1.03)', Math.round(0.38 * 1.03 * 1e6) / 1e6, Math.round(basic.engine.compress.depth * 1e6) / 1e6);
  equal('A compress 강화형 깊이(0.38×1.03)', basic.engine.compress.depth, enhanced.engine.compress.depth);

  // 표시 계약: 강화형 미적용(기본형과 동일)
  for (const tier of ['basic', 'enhanced'] as const) {
    const cfg: PracticeUiConfig = { bossId: 'void', pattern: 'compress', tier };
    equal(`A 공간 압축 ${tier} tier 적용=false`, practiceTierApplies(cfg), false);
    equal(`A 공간 압축 ${tier} 상태 라벨`, practiceTierStatusLabel(cfg), tier === 'enhanced' ? '강화형 미적용(기본형과 동일)' : '기본형(강화형과 동일)');
    check(`A 공간 압축 ${tier} 인트로 차이 없음 문구`, practiceIntroText(cfg).includes('차이가 없습니다'), practiceIntroText(cfg));
    check(`A 공간 압축 ${tier} 강화 안내 차이 없음 문구`, practiceTierNote(cfg).includes('차이가 없습니다'), practiceTierNote(cfg));
    equal(`A 공간 압축 ${tier} 헤더`, practiceHeaderLabel(cfg), '연습 · 공간 압축');
  }
  check('A 공간 압축 강화 안내 실제 근거 포함', practiceTierNote({ bossId: 'void', pattern: 'compress', tier: 'enhanced' }).includes('450f'));
  for (const pattern of ['collapse', 'flip', 'orbit'] as const) {
    equal(`A 보이드 ${pattern} tier 적용 유지`, practiceTierApplies({ bossId: 'void', pattern, tier: 'enhanced' }), true);
  }
}

// ── B. PC-03 구조 계약 ─────────────────────────────────────────────────────
{
  const sources = {
    chrono: readFileSync('src/components/BossBattle.tsx', 'utf8'),
    gear: readFileSync('src/components/GearKnightBattle.tsx', 'utf8'),
    void: readFileSync('src/components/VoidBattle.tsx', 'utf8'),
    mirror: readFileSync('src/components/MirrorBattle.tsx', 'utf8'),
  };
  for (const [name, src] of [['chrono', sources.chrono], ['gear', sources.gear], ['void', sources.void]] as const) {
    check(`B ${name} 패턴 다시 버튼`, src.includes('패턴 다시'));
    check(`B ${name} 일시정지/재개 버튼`, src.includes("{overlay === 'paused' ? '재개' : '일시정지'}"));
    check(`B ${name} 연습 제어 행 overlay!=intro`, src.includes("isPractice && overlay !== 'intro' && ("));
    check(`B ${name} restartPractice 정의`, src.includes('const restartPractice = useCallback(() => {'));
    check(`B ${name} togglePracticePause 정의`, src.includes('const togglePracticePause = useCallback(() => {'));

    const restartStart = src.indexOf('const restartPractice = useCallback(() => {');
    const restartEnd = src.indexOf('}, [', restartStart);
    const restartBody = src.slice(restartStart, restartEnd);
    check(`B ${name} 재시작 선택 가드`, restartBody.includes('if (!isPractice || !practicePattern) return;'));
    check(`B ${name} 재시작 HP 복구`, restartBody.includes('hp: PLAYER_MAX_HP') && restartBody.includes('setPlayerHp(PLAYER_MAX_HP)'));
    check(`B ${name} 재시작 입력 초기화`, restartBody.includes('s.keys.clear()') && restartBody.includes('s.joystick = { x: 0, y: 0 }'));
    check(`B ${name} 재시작 예약 타이머 정리`, restartBody.includes('pendingTimersRef') && restartBody.includes('clearTimeout'));
    check(`B ${name} 재시작 연출/입자 초기화`, restartBody.includes('s.particles = []') && restartBody.includes('s.floats = []') && restartBody.includes('s.fx = createFx()'));
    check(`B ${name} 재시작 즉시 패턴 시작(인트로 생략)`, /startBossTurnRef\.current\(/.test(restartBody));
    check(`B ${name} 재시작 rAF(gameKey) 재생성 0`, !restartBody.includes('setGameKey'));
    check(`B ${name} 재시작 기록·업적 저장 0`, !/saveRecord|submitRun|grantAchievement|setRunOutcome\(\{/.test(restartBody));
    check(`B ${name} 재시작 game clock 재시작`, restartBody.includes('clockRef.current.reset()') && restartBody.includes('clockRef.current.start()'));

    const pauseStart = src.indexOf('const togglePracticePause = useCallback(() => {');
    const pauseEnd = src.indexOf('}, [', pauseStart);
    const pauseBody = src.slice(pauseStart, pauseEnd);
    check(`B ${name} 수동 일시정지 clock.pause`, pauseBody.includes('clockRef.current.pause()'));
    check(`B ${name} 수동 일시정지 입력 초기화`, pauseBody.includes('s.keys.clear()') && pauseBody.includes('s.joystick = { x: 0, y: 0 }'));
    check(`B ${name} 수동 일시정지 overlay paused`, pauseBody.includes("s.overlay = 'paused'") && pauseBody.includes("setOverlay('paused')"));
    check(`B ${name} 수동 일시정지 rotatedPauseRef 미사용`, !pauseBody.includes('rotatedPauseRef'));
    check(`B ${name} 수동 일시정지 재개는 resumeRun`, pauseBody.includes('resumeRun();'));

    check(`B ${name} hidden 중 회전 복귀 자동 재개 금지`, /if \(document\.visibilityState === 'hidden'\) \{[\s\S]{0,220}계속하려면/.test(src));
    check(`B ${name} Enter 연습 재시작 분기`, src.includes('if (isPractice) restartPracticeRef.current();'));
    check(`B ${name} +1f 미확대`, !src.includes('+1f') && !src.includes('stepFrame'));
  }

  // 미러 기존 연습 조작 유지(변경 최소) + Enter 연습 분기 + hidden 회전 가드
  for (const token of ['패턴 다시', '일시정지', '+1f', 'stepFrame']) {
    check(`B mirror 기존 조작 유지 '${token}'`, sources.mirror.includes(token));
  }
  check('B mirror Enter 결과 처리 단일 ref', sources.mirror.includes('resultEnterRef.current = isPractice ? restartPattern : resetGame;'));
  check('B mirror hidden 중 회전 복귀 자동 재개 금지', /if \(document\.visibilityState === 'hidden'\) \{[\s\S]{0,220}계속하려면/.test(sources.mirror));

  // 일시정지·탭 숨김 자동 재개 없음(기존 계약) — visibilitychange는 hidden일 때 pause만 호출
  for (const [name, src] of Object.entries(sources)) {
    check(`B ${name} visibilitychange hidden 처리만`, /const onVisibility = \(\) => \{\s*if \(document\.visibilityState === 'hidden'\) pauseIfPlayingRef\.current\(\);/.test(src));
    check(`B ${name} visible 자동 재개 없음`, !src.includes("visibilityState === 'visible'"));
  }
}

// ── C. PC-04 패배 후 연습 동선 ─────────────────────────────────────────────
{
  const sources = {
    chrono: readFileSync('src/components/BossBattle.tsx', 'utf8'),
    gear: readFileSync('src/components/GearKnightBattle.tsx', 'utf8'),
    void: readFileSync('src/components/VoidBattle.tsx', 'utf8'),
    mirror: readFileSync('src/components/MirrorBattle.tsx', 'utf8'),
  };
  for (const [name, src] of Object.entries(sources)) {
    check(`C ${name} 같은 패턴 다시 버튼`, src.includes('같은 패턴 다시'));
    check(`C ${name} 패턴 선택으로 버튼`, src.includes('패턴 선택으로'));
    check(`C ${name} onPracticeSelect 콜백`, src.includes('onPracticeSelect?: () => void'));
    check(`C ${name} 패턴 선택으로 핸들러`, src.includes('onClick={() => onPracticeSelect?.()}'));
    check(`C ${name} 연습/비연습 결과 버튼 분기`, /\{isPractice \? \([\s\S]{0,700}같은 패턴 다시[\s\S]{0,900}\) : \([\s\S]{0,500}다시 도전/.test(src));
    check(`C ${name} 비연습 다시 도전 유지`, src.includes('다시 도전'));
    check(`C ${name} 같은 패턴 다시 즉시 재시작 연결`, name === 'mirror' ? src.includes('onClick={restartPattern}') : src.includes('onClick={restartPractice}'));
  }

  const app = readFileSync('src/App.tsx', 'utf8');
  check('C App practiceReturn 상태', app.includes('const [practiceReturn, setPracticeReturn]'));
  check('C App returnToPracticeSelect', app.includes('const returnToPracticeSelect = useCallback'));
  check('C App 복귀 시 launch 설정 보존', app.includes('setPracticeReturn({ bossId: launch.bossId, practice: { ...launch.practice } })'));
  check('C App TitleScreen initialPractice 전달', app.includes('initialPractice={practiceReturn}'));
  check('C App 전투 onPracticeSelect 전달', app.includes('onPracticeSelect={returnToPracticeSelect}'));
  check('C App 일반 타이틀 복귀 시 복귀 상태 해제', /const goTitle = useCallback\(\(\) => \{[\s\S]{0,220}setPracticeReturn\(null\)/.test(app));
  check('C App 시작 시 복귀 상태 해제', /const start = useCallback\(\(next: BattleLaunch\) => \{[\s\S]{0,320}setPracticeReturn\(null\)/.test(app));

  const title = readFileSync('src/components/TitleScreen.tsx', 'utf8');
  check('C Title initialPractice prop', title.includes('initialPractice?: { bossId: BossId; practice: PracticeConfig } | null;'));
  check('C Title 연습 선택 초기 열림', title.includes('useState(Boolean(initialPractice))'));
  check('C Title 초기 보스 복원', title.includes("useState<BossId>(initialPracticeBoss ?? 'gearknight')"));
  check('C Title 초기 패턴 검증 복원', title.includes('PRACTICE_PATTERNS[initialPractice.bossId].some((option) => option.value === initialPractice.practice.pattern)'));
  check('C Title 미러 옵션 복원(단일 전이 restore)', title.includes("kind: 'restore'") && title.includes('mirrorPracticeSelectionFrom(initialPractice.practice)'));
  check('C Title DEF-01 단일 선택 상태 리터럴 유지', title.includes('useState<MirrorPracticeSelection>(MIRROR_PRACTICE_SELECTION_NONE)'));
  check('C Title 직전 티어 표시', title.includes('returnedPracticeTier') && title.includes('최근 선택'));
  check('C Title 뒤로가기 시 최근 티어 해제', title.includes('setShowPracticeSelect(false); setReturnedPracticeTier(null);'));

  // 미러 선택 복원 순수 함수(단일 전이 경로 restore)
  const restored = nextMirrorPracticeSelection(MIRROR_PRACTICE_SELECTION_NONE, {
    kind: 'restore',
    selection: mirrorPracticeSelectionFrom({ mirrorStage: 2 }),
  });
  equal('C 미러 복원 2단계', JSON.stringify(restored), JSON.stringify({ stage: 2, cycle: 0, counterOnly: false, rampage: false }));
  const restoredCycle = mirrorPracticeSelectionFrom({ mirrorCycle: 4, mirrorRampage: true });
  equal('C 미러 복원 무한 4사이클·폭주', JSON.stringify(restoredCycle), JSON.stringify({ stage: 0, cycle: 4, counterOnly: false, rampage: true }));
  check('C 미러 복원 기본값 고정', JSON.stringify(mirrorPracticeSelectionFrom({})) === JSON.stringify(MIRROR_PRACTICE_SELECTION_NONE));
}

if (failures.length > 0) {
  console.error(failures.join('\n'));
  console.error(`✗ practiceUx2Cmd051 테스트 실패 ${failures.length}건 / 통과 ${passed}건`);
  process.exit(1);
}
console.log(`✓ practiceUx2Cmd051 테스트 ${passed}건 모두 통과`);
