/**
 * Mirror 전투 흐름 테스트 (Beta 6.0.0) — `src/game/mirrorBattleFlow.ts`.
 *
 * 실행: npm run test:mirror-battle
 *
 * 검증
 * - 공격 창·반격 창·단계 매핑·승리(유효 반격 4회)·패배·일시정지·무한 사이클·연습 반복
 * - 불가능 4단계 → 폭주 → 마지막 반격 전이
 * - 연습 모드 4패턴(C1/G1/V1/M1)의 프로그램이 실제 엔진 규칙을 지키는가
 * - 기록 정책(DB 저장)·반격은 본체만·기존 3보스 모드 규칙 불변
 */
import {
  MIRROR_BOSS_MAX_HP,
  MIRROR_ENDLESS_WINDOW,
  MIRROR_HITS_TO_WIN,
  MIRROR_INVULN_FRAMES,
  MIRROR_PLAYER_MAX_HP,
  MIRROR_PRACTICE_PATTERNS,
  MIRROR_TRANSITION_MS,
  MIRROR_ATTACK_LABEL,
  createMirrorFlow,
  mirrorCounterAimValid,
  mirrorCounterTarget,
  mirrorCounterWindow,
  mirrorFlowCounterHit,
  mirrorFlowCounterMiss,
  mirrorFlowPause,
  mirrorFlowPlayerHit,
  mirrorFlowReset,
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
  MIRROR_PRACTICE_PATTERNS as PATTERNS,
} from '../src/game/mirrorBattleFlow';
import {
  MIRROR_ATTACK_IDS,
  MIRROR_BODY,
  MIRROR_COUNTER,
  MIRROR_RAMPAGE_WINDOW,
  MIRROR_WINDOW,
  mirrorActivationIndex,
  mirrorHitTest,
  mirrorTiming,
  mirrorWarningAlive,
  validateMirrorProgram,
} from '../src/game/mirrorBoss';
import { modeRules } from '../src/game/modes';
import { MIRROR_DB_ENABLED } from '../src/lib/records';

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

// ── 1. 상수 ────────────────────────────────────────────────────────────────
equal('플레이어 하트 5', MIRROR_PLAYER_MAX_HP, 5);
equal('보스 HP 16', MIRROR_BOSS_MAX_HP, 16);
equal('승리 반격 4회', MIRROR_HITS_TO_WIN, 4);
equal('피격 무적 90f', MIRROR_INVULN_FRAMES, 90);
equal('전환 900ms', MIRROR_TRANSITION_MS, 900);
equal('무한 창 600f', MIRROR_ENDLESS_WINDOW, 600);
equal('공격 창 450f', MIRROR_WINDOW.normal, 450);
equal('불가능 창 540f', MIRROR_WINDOW.impossible, 540);
equal('반격 창 쉬움 300f', MIRROR_COUNTER.easy, 300);
equal('반격 창 그 외 270f', MIRROR_COUNTER.normal, 270);
equal('난이도별 타이밍 창', mirrorTiming('hard').window, 450);
equal('난이도별 타이밍 마감', mirrorTiming('impossible').warnDeadline, 450);

// ── 2. 흐름 전이 ───────────────────────────────────────────────────────────
{
  let flow = createMirrorFlow('normal', 'normal');
  equal('시작은 intro', flow.overlay, 'intro');
  equal('시작 하트 5', flow.hp, 5);
  flow = mirrorFlowStart(flow).state;
  equal('시작 후 bossTurn', flow.overlay, 'bossTurn');
  const end = mirrorFlowWindowEnd(flow);
  equal('공격 창 끝 → playerTurn', end.state.overlay, 'playerTurn');
  equal('행동 counter', end.action, 'counter');
  equal('반격 창 270f', mirrorCounterWindow(end.state), 270);
  equal('프로그램 창 = 450f', mirrorProgramFor(end.state, PLAYER).window, 450);
  check('프로그램 규칙 위반 0', validateMirrorProgram(mirrorProgramFor(end.state, PLAYER)).length === 0);

  let hits = end.state;
  for (let i = 1; i <= 3; i += 1) {
    const r = mirrorFlowCounterHit(hits);
    equal(`${i}번째 반격은 continue`, r.outcome, 'continue');
    const nextBoss = mirrorFlowTransitionEnd(r.state).state;
    equal(`${i}번째 반격 후 단계`, nextBoss.stage, mirrorStageAfterHits(i));
    hits = mirrorFlowWindowEnd(nextBoss).state;
  }
  equal('1회 후 2단계', mirrorStageAfterHits(1), 2);
  equal('2회 후 3단계', mirrorStageAfterHits(2), 3);
  equal('3회 후 4단계', mirrorStageAfterHits(3), 4);
  const last = mirrorFlowCounterHit(hits);
  equal('4번째 반격 = 승리', last.outcome, 'victory');
  equal('승리 오버레이', last.state.overlay, 'victory');
}
{
  let flow = mirrorFlowStart(createMirrorFlow('normal', 'hard')).state;
  flow = mirrorFlowWindowEnd(flow).state;
  const miss = mirrorFlowCounterMiss(flow);
  equal('반격 실패 → 전환', miss.state.overlay, 'transition');
  equal('반격 실패 뒤 같은 단계', mirrorFlowTransitionEnd(miss.state).state.stage, 1);
  const hit = mirrorFlowPlayerHit(flow, 2);
  equal('피해 2', hit.state.hp, 3);
  equal('피해 outcome continue', hit.outcome, 'continue');
  const dead = mirrorFlowPlayerHit({ ...flow, hp: 1 }, 2);
  equal('하트 0 → 패배', dead.outcome, 'defeat');
  equal('패배 오버레이', dead.state.overlay, 'defeat');
}
{
  let flow = mirrorFlowStart(createMirrorFlow('normal', 'normal')).state;
  const paused = mirrorFlowPause(flow);
  equal('일시정지', paused.paused, true);
  equal('일시정지 오버레이', paused.state.overlay, 'paused');
  flow = mirrorFlowResume(paused.state).state;
  equal('재개 → bossTurn', flow.overlay, 'bossTurn');
  equal('리셋 하트', mirrorFlowReset(flow).hp, 5);
  equal('리셋 오버레이', mirrorFlowReset(flow).overlay, 'intro');
}
{
  let flow = createMirrorFlow('endless', 'normal');
  equal('무한 난이도는 impossible 수치', flow.difficulty, 'impossible');
  equal('무한은 폭주 없음', flow.rampage, 'none');
  flow = mirrorFlowStart(flow).state;
  const end = mirrorFlowWindowEnd(flow);
  equal('무한 창 끝 → nextCycle', end.action, 'nextCycle');
  equal('무한 사이클 증가', end.state.cycle, 2);
  equal('무한 프로그램 창 600f', mirrorProgramFor(end.state, PLAYER).window, 600);
  const reach = mirrorReach(end.state);
  equal('무한 도달 표기 사이클', reach.cycle, 2);
}
{
  let flow = createMirrorFlow('impossible', 'impossible');
  equal('불가능 폭주 pending', flow.rampage, 'pending');
  flow = { ...mirrorFlowStart(flow).state, stage: 4 };
  const toRampage = mirrorFlowWindowEnd(flow);
  equal('4단계 끝 → rampage', toRampage.action, 'rampage');
  equal('폭주 running', toRampage.state.rampage, 'running');
  const rampageProgram = mirrorProgramFor(toRampage.state, PLAYER);
  equal('폭주 창 1440f', rampageProgram.window, MIRROR_RAMPAGE_WINDOW);
  const after = mirrorFlowWindowEnd({ ...toRampage.state, overlay: 'bossTurn' });
  equal('폭주 끝 → 마지막 반격', after.action, 'counter');
  equal('폭주 done', after.state.rampage, 'done');
}
{
  let flow = createMirrorFlow('practice', 'normal');
  flow = mirrorFlowStart(flow).state;
  const end = mirrorFlowWindowEnd(flow);
  equal('연습 창 끝 → repeat', end.action, 'repeat');
  const hit = mirrorFlowCounterHit(mirrorFlowStart(createMirrorFlow('practice', 'normal')).state);
  equal('연습은 승리 없음', hit.state.overlay === 'victory' ? 'victory' : 'continue', 'continue');
}

// ── 3. 연습 모드 4패턴 ─────────────────────────────────────────────────────
equal('연습 패턴 4종', PATTERNS.length, 4);
equal('연습 패턴 = 로스터', PATTERNS.join(','), MIRROR_ATTACK_IDS.join(','));
equal('패턴 라벨 4종', Object.keys(MIRROR_ATTACK_LABEL).length, 4);
check('C1 라벨 = 크로노 원형 탄막', MIRROR_ATTACK_LABEL.C1.desc.includes('원형 탄막'), MIRROR_ATTACK_LABEL.C1);
check('G1 라벨 = 기어 검격', MIRROR_ATTACK_LABEL.G1.desc.includes('검격'), MIRROR_ATTACK_LABEL.G1);
check('V1 라벨 = 보이드 특이점', MIRROR_ATTACK_LABEL.V1.desc.includes('특이점'), MIRROR_ATTACK_LABEL.V1);
check('M1 라벨 = 깨진 거울', MIRROR_ATTACK_LABEL.M1.name.includes('깨진 거울'), MIRROR_ATTACK_LABEL.M1);

for (const pattern of MIRROR_ATTACK_IDS) {
  for (const tier of ['basic', 'enhanced'] as const) {
    const p = mirrorPracticeProgram(pattern, tier, PLAYER);
    check(`${pattern} ${tier} 규칙 위반 0`, validateMirrorProgram(p).length === 0, validateMirrorProgram(p).slice(0, 3));
    check(`${pattern} ${tier} 해당 패턴 포함`, p.units.some((u) => u.id === pattern));
    check(`${pattern} ${tier} 다른 패턴 없음`, p.units.every((u) => u.id === pattern));
    check(`${pattern} ${tier} 창 안 종료`, p.units.every((u) => u.activations.every((a) => a.start + a.frames <= p.window)));
  }
}
check('M1 연습은 본체 단독', mirrorPracticeProgram('M1', 'basic', PLAYER).units.every((u) => u.entity === 'body'), mirrorPracticeProgram('M1', 'basic', PLAYER).units.map((u) => u.entity));

// ── 4. 연습 진입 종류 ─────────────────────────────────────────────────────
equal('패턴 연습', mirrorPracticeKind({ pattern: 'C1', tier: 'basic' }), 'pattern');
equal('단계 연습', mirrorPracticeKind({ pattern: 'C1', tier: 'basic', stage: 3 }), 'stage');
equal('사이클 연습', mirrorPracticeKind({ pattern: 'C1', tier: 'basic', cycle: 5 }), 'cycle');
equal('반격 연습', mirrorPracticeKind({ pattern: 'C1', tier: 'basic', counterOnly: true }), 'counter');
equal('폭주 연습', mirrorPracticeKind({ pattern: 'C1', tier: 'basic', rampage: true }), 'rampage');
{
  const stage3 = mirrorPracticeProgramFor({ pattern: 'C1', tier: 'basic', stage: 3 }, PLAYER);
  check('단계 연습 = 3단계 프로그램', stage3.units.some((u) => u.id === 'V1'));
  const cycle5 = mirrorPracticeProgramFor({ pattern: 'C1', tier: 'basic', cycle: 5 }, PLAYER);
  equal('사이클 연습 창 600f', cycle5.window, 600);
  const rampage = mirrorPracticeProgramFor({ pattern: 'C1', tier: 'basic', rampage: true }, PLAYER);
  equal('폭주 연습 창 1440f', rampage.window, MIRROR_RAMPAGE_WINDOW);
}

// ── 5. 반격 대상 ───────────────────────────────────────────────────────────
const target = mirrorCounterTarget();
equal('반격 대상 본체 위치', target.x === MIRROR_BODY.x && target.y === MIRROR_BODY.y, true);
equal('반격 대상 반경 62', target.radius, 62);
equal('본체 반격 유효', mirrorCounterAimValid('body'), true);
equal('분신1 반격 무효', mirrorCounterAimValid('clone1'), false);
equal('분신2 반격 무효', mirrorCounterAimValid('clone2'), false);

// ── 6. 기록 정책 ───────────────────────────────────────────────────────────
equal('일반은 DB 저장', mirrorRecordPlan('normal').remote, true);
equal('불가능은 DB 저장', mirrorRecordPlan('impossible').remote, true);
equal('무한은 저장 안 함', JSON.stringify(mirrorRecordPlan('endless')), JSON.stringify({ local: 'best', remote: false }));
equal('연습은 저장 안 함', JSON.stringify(mirrorRecordPlan('practice')), JSON.stringify({ local: 'none', remote: false }));
equal('DB 플래그 승인 상태', MIRROR_DB_ENABLED, true);
equal('DB 끄면 전부 미저장', mirrorRecordPlan('normal', false).remote, false);

// ── 7. 기존 3보스 모드 규칙 불변 ───────────────────────────────────────────
equal('크로노 일반 규칙', modeRules('chrono', 'normal').hasCounter, true);
equal('기어 무한 규칙', modeRules('gearknight', 'endless').canVictory, false);
equal('보이드 불가능 규칙', modeRules('void', 'impossible').recordTarget, 'battle');
equal('미러 일반 규칙', modeRules('mirror', 'normal').hasCounter, true);

// ── 8. 프로그램 판정이 흐름 창과 맞는가 ────────────────────────────────────
{
  const flow = mirrorFlowStart(createMirrorFlow('normal', 'normal')).state;
  const program = mirrorProgramFor(flow, PLAYER);
  let hitFrame = -1;
  for (let t = 0; t < program.window; t += 1) {
    if (program.units.some((u) => mirrorActivationIndex(u, t) >= 0)) {
      hitFrame = t;
      break;
    }
  }
  check('첫 판정 프레임이 창 안', hitFrame >= 0 && hitFrame < program.window, hitFrame);
  const alive = program.units.filter((u) => mirrorWarningAlive(u, program.units[0].warnStart));
  check('예고가 실제로 살아 있다', alive.length > 0);
  const dmg = mirrorHitTest(program, hitFrame, 0, 0, 7);
  check('빈 곳 피해 0', dmg.damage === 0);
}

// ── 결과 ────────────────────────────────────────────────────────────────────
if (failures.length > 0) {
  console.error(`✗ mirrorBattle ${failures.length}건 실패 / ${passed}건 통과`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`✓ mirrorBattle 테스트 ${passed}건 모두 통과`);
void MIRROR_PRACTICE_PATTERNS;
