/**
 * Mirror 기존 모드 엣지 케이스 테스트 (P2-1, CMD-20261222-001).
 * 실행: npm run test:mirror-edge
 *
 * 기존 테스트(mirrorBoss·mirrorGenerator·mirrorRender·mirrorBattle·mirrorRampage)가 이미 본
 * 5형태×변형 0~3 기하·40px 통로·C1 도달/±60 소멸 등은 재실행하지 않고, 다음 미검증 경계만 추가한다.
 * - C1 ±60 경계 포함/제외, 공격 창 종료(t=window) 이후 잔존 판정·예고 0 (16표 + 무한 8/10/12/13/20 + 폭주)
 * - M1 5형태 예고→판정 시작 경계(예고 중 피해 0·판정 첫 프레임 피해 2)·hard+ 2차 판정
 * - 무한 8·10·12·13·20 사이클 파라미터/프로그램 유효성·결정론·동시 공격 규칙(현재≤2·잔존≤2·전체≤3), 흐름 14사이클 연속
 * - 폭주 현재 상수(예열 120·본편 1320·창 1440·마지막 90f) 경계·clock 표시
 * - 단계 전환·실패 반격·연습 전환의 HP carryover·stage·기록 정책·잔존 상태 0
 */
import type { Difficulty } from '../src/game/types';
import {
  MIRROR_ATTACK_IDS,
  MIRROR_C_OFFSCREEN_MARGIN,
  MIRROR_M_ACTIVE,
  MIRROR_M_SECOND_DELAY,
  MIRROR_RAMPAGE_RESERVE,
  MIRROR_RAMPAGE_RUNTIME,
  MIRROR_RAMPAGE_WARMUP,
  MIRROR_RAMPAGE_WINDOW,
  MIRROR_STAGE_PLANS,
  MIRROR_WINDOW,
  mirrorBulletOffscreen,
  mirrorConcurrencyAt,
  mirrorConcurrentAttacks,
  mirrorEndlessParams,
  mirrorEndlessProgram,
  mirrorHitTest,
  mirrorProgram,
  mirrorRampageProgram,
  mirrorWarningAlive,
  validateMirrorProgram,
  type MirrorProgram,
} from '../src/game/mirrorBoss';
import {
  MIRROR_HITS_TO_WIN,
  MIRROR_PLAYER_MAX_HP,
  createMirrorFlow,
  mirrorFlowCounterHit,
  mirrorFlowCounterMiss,
  mirrorFlowPlayerHit,
  mirrorFlowStart,
  mirrorFlowTransitionEnd,
  mirrorFlowWindowEnd,
  mirrorPracticeProgramFor,
  mirrorProgramFor,
  mirrorRampageClock,
  mirrorRecordPlan,
  mirrorStageAfterHits,
  type MirrorFlowState,
} from '../src/game/mirrorBattleFlow';

let passed = 0;
const failures: string[] = [];
function check(name: string, condition: boolean, detail?: unknown): void {
  if (condition) { passed += 1; return; }
  failures.push(`${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail)}`}`);
}
function equal(name: string, actual: unknown, expected: unknown): void {
  check(name, Object.is(actual, expected), { actual, expected });
}

const PLAYER = { x: 240, y: 380 };
const DIFFICULTIES: Difficulty[] = ['easy', 'normal', 'hard', 'impossible'];

function assertNoResidual(name: string, program: MirrorProgram): void {
  const t = program.window;
  let activeAtEnd = 0;
  let warnAtEnd = 0;
  for (const u of program.units) {
    for (const a of u.activations) if (t >= a.start && t < a.start + a.frames) activeAtEnd += 1;
    if (mirrorWarningAlive(u, t)) warnAtEnd += 1;
  }
  equal(`${name} 창 종료(t=window) 활성 판정 0`, activeAtEnd, 0);
  equal(`${name} 창 종료(t=window) 예고 0`, warnAtEnd, 0);
  equal(`${name} 창 종료 동시 공격 0`, mirrorConcurrentAttacks(program, t), 0);
  for (const p of [{ x: 240, y: 380 }, { x: 14, y: 14 }, { x: 466, y: 466 }, { x: 240, y: 240 }]) {
    equal(`${name} 창 종료 피해 0 @${p.x},${p.y}`, mirrorHitTest(program, t, p.x, p.y).damage, 0);
  }
  check(`${name} 모든 판정이 창 안 종료`, program.units.every((u) => u.activations.every((a) => a.start >= 0 && a.start + a.frames <= program.window)), program.units.flatMap((u) => u.activations.map((a) => a.start + a.frames)).filter((e) => e > program.window).slice(0, 3));
}

// ── 1. C1 ±60 경계 ──────────────────────────────────────────────────────────
{
  equal('C1 화면 밖 여유 60px', MIRROR_C_OFFSCREEN_MARGIN, 60);
  equal('x=-60 경계는 생존(제외 아님)', mirrorBulletOffscreen(-60, 240), false);
  equal('x=-60.01 제거', mirrorBulletOffscreen(-60.01, 240), true);
  equal('x=540 경계는 생존', mirrorBulletOffscreen(540, 240), false);
  equal('x=540.01 제거', mirrorBulletOffscreen(540.01, 240), true);
  equal('y=-60 경계는 생존', mirrorBulletOffscreen(240, -60), false);
  equal('y=-60.01 제거', mirrorBulletOffscreen(240, -60.01), true);
  equal('y=540 경계는 생존', mirrorBulletOffscreen(240, 540), false);
  equal('y=540.01 제거', mirrorBulletOffscreen(240, 540.01), true);
}

// ── 2. 16개 정규 표 + 연습 4패턴: 창 종료 잔존 0·검증 위반 0 ─────────────────
{
  equal('정규 표 16개', MIRROR_STAGE_PLANS.length, 16);
  for (const plan of MIRROR_STAGE_PLANS) {
    const program = mirrorProgram(plan.difficulty, plan.stage, PLAYER, 1);
    const v = validateMirrorProgram(program);
    check(`정규 ${plan.difficulty}-${plan.stage} 규칙 위반 0`, v.length === 0, v.slice(0, 2));
    check(`정규 ${plan.difficulty}-${plan.stage} 창 길이`, program.window === (plan.difficulty === 'impossible' ? MIRROR_WINDOW.impossible : MIRROR_WINDOW.normal), program.window);
    assertNoResidual(`정규 ${plan.difficulty}-${plan.stage}`, program);
  }
  for (const pattern of MIRROR_ATTACK_IDS) {
    for (const tier of ['basic', 'enhanced'] as const) {
      const p = mirrorPracticeProgramFor({ pattern, tier }, PLAYER);
      const v = validateMirrorProgram(p);
      check(`연습 ${pattern} ${tier} 규칙 위반 0`, v.length === 0, v.slice(0, 2));
      assertNoResidual(`연습 ${pattern} ${tier}`, p);
    }
  }
  // 연습 → 다음 패턴 전환 시 프로그램이 새 패턴만 담고 이전 패턴 활성 0 (t=0)
  const c1 = mirrorPracticeProgramFor({ pattern: 'C1', tier: 'basic' }, PLAYER);
  const m1 = mirrorPracticeProgramFor({ pattern: 'M1', tier: 'basic' }, PLAYER);
  equal('연습 C1은 C1만', c1.units.every((u) => u.id === 'C1'), true);
  equal('연습 M1은 M1만', m1.units.every((u) => u.id === 'M1'), true);
  equal('연습 M1 t=0 C1 활성 0', mirrorConcurrentAttacks(m1, 0), 0);
}

// ── 3. M1 5형태 예고→판정 경계 + hard+ 2차 ───────────────────────────────────
{
  for (const [form, difficulty, wantActs] of [
    ['parallel', 'normal', 1], ['irregular', 'easy', 1], ['radial', 'normal', 1], ['branch', 'hard', 2], ['cross', 'impossible', 2],
  ] as const) {
    // 1단계 표에서 M1 유닛을 찾기 위해 4단계 프로그램(높은 난이도 대표)에서 첫 M1을 쓴다.
    const programs = [
      mirrorProgram(difficulty as Difficulty, 4, PLAYER, 1),
    ];
    const unit = programs.flatMap((p) => p.units).find((u) => u.id === 'M1' && u.hit.kind === 'cracks');
    if (!unit || unit.hit.kind !== 'cracks') { check(`M1 ${form} 표본 존재(${difficulty}-4)`, false); continue; }
    const first = unit.activations[0];
    equal(`M1(${difficulty}) ${form} 활성 수`, unit.activations.length, wantActs);
    equal(`M1(${difficulty}) ${form} 판정 길이 34f`, first.frames, MIRROR_M_ACTIVE);
    // 예고 마지막 프레임: 아직 피해 0
    const p0 = unit.hit.lines[0][0];
    const before = mirrorHitTest(programs[0], first.start - 1, p0.x, p0.y, 7);
    equal(`M1(${difficulty}) ${form} 예고 중 피해 0`, before.damage, 0);
    const on = mirrorHitTest(programs[0], first.start, p0.x, p0.y, 7);
    check(`M1(${difficulty}) ${form} 판정 첫 프레임 피해 2`, on.damage === 2, on);
    // 판정 마지막 프레임 다음: 피해 0
    const after = mirrorHitTest(programs[0], first.start + first.frames, p0.x, p0.y, 7);
    equal(`M1(${difficulty}) ${form} 판정 종료 후 피해 0`, after.damage, 0);
    if (wantActs === 2) {
      const second = unit.activations[1];
      equal(`M1(${difficulty}) ${form} 2차 시작 간격 = 34+12f`, second.start, first.start + MIRROR_M_ACTIVE + MIRROR_M_SECOND_DELAY);
      equal(`M1(${difficulty}) ${form} 2차 role=mirror`, second.role, 'mirror');
      const sp = unit.hit.sourceLines[0][0];
      equal(`M1(${difficulty}) ${form} 2차 판정 전(1차 종료 후) 피해 0`, mirrorHitTest(programs[0], second.start - 1, sp.x, sp.y, 7).damage, 0);
      check(`M1(${difficulty}) ${form} 2차 판정 시작 피해 2`, mirrorHitTest(programs[0], second.start, sp.x, sp.y, 7).damage === 2);
    }
  }
}

// ── 4. 무한 8·10·12·13·20 사이클 ───────────────────────────────────────────
{
  for (const cycle of [8, 10, 12, 13, 20]) {
    const params = mirrorEndlessParams(cycle);
    equal(`무한 ${cycle}사이클 delta 18`, params.delta, 18);
    equal(`무한 ${cycle}사이클 cloneCount 2`, params.cloneCount, 2);
    equal(`무한 ${cycle}사이클 warnCap 4`, params.warnCap, 4);
    equal(`무한 ${cycle}사이클 label`, params.label, '네 패턴 교차');
    const p = mirrorEndlessProgram(cycle, PLAYER);
    equal(`무한 ${cycle}사이클 창 600f`, p.window, 600);
    const v = validateMirrorProgram(p);
    check(`무한 ${cycle}사이클 규칙 위반 0`, v.length === 0, v.slice(0, 2));
    // 네 패턴 모두 등장 + 홀수는 C1 먼저 / 짝수는 G1 먼저(CMD-20261222-003 B1: 중후반 반복·중첩 강화)
    const ids = new Set(p.units.map((u) => u.id));
    check(`무한 ${cycle}사이클 V1·M1·C1·G1 모두 포함`, ids.has('V1') && ids.has('M1') && ids.has('C1') && ids.has('G1'), [...ids]);
    const c1First = Math.min(...p.units.filter((u) => u.id === 'C1').map((u) => u.warnStart));
    const g1First = Math.min(...p.units.filter((u) => u.id === 'G1').map((u) => u.warnStart));
    check(`무한 ${cycle}사이클 ${cycle % 2 === 1 ? 'C1(홀수) 먼저' : 'G1(짝수) 먼저'}`, cycle % 2 === 1 ? c1First < g1First : g1First < c1First, { c1First, g1First });
    let maxAtk = 0;
    let maxCurrent = 0;
    let maxResidual = 0;
    let tableBad = false;
    for (let t = 0; t < p.window; t += 1) {
      maxAtk = Math.max(maxAtk, mirrorConcurrentAttacks(p, t));
      const cc = mirrorConcurrencyAt(p, t);
      maxCurrent = Math.max(maxCurrent, cc.current);
      maxResidual = Math.max(maxResidual, cc.residualC1);
      if (cc.current > 2 || cc.residualC1 > 2 || cc.total > 3 || (cc.current === 2 && cc.residualC1 > 1)) tableBad = true;
    }
    check(`무한 ${cycle}사이클 현재 활성 ≤2·잔존 ≤2·전체 ≤3`, !tableBad && maxCurrent <= 2 && maxResidual <= 2 && maxAtk <= 3, { maxCurrent, maxResidual, maxAtk });
    // 결정론
    equal(`무한 ${cycle}사이클 결정론`, JSON.stringify(mirrorEndlessProgram(cycle, PLAYER)), JSON.stringify(p));
    assertNoResidual(`무한 ${cycle}사이클`, p);
  }
  // 흐름: 1→14 사이클 연속(무한은 반격 없음)
  let flow: MirrorFlowState = mirrorFlowStart(createMirrorFlow('endless', 'normal')).state;
  equal('무한 시작 사이클 1', flow.cycle, 1);
  for (let c = 1; c <= 14; c += 1) {
    const end = mirrorFlowWindowEnd({ ...flow, overlay: 'bossTurn' });
    equal(`무한 ${c}사이클 창 끝 action nextCycle`, end.action, 'nextCycle');
    equal(`무한 ${c}→${c + 1} 사이클 증가`, end.state.cycle, c + 1);
    const tr = mirrorFlowTransitionEnd(end.state).state;
    equal(`무한 ${c} 사이클 전환 후 bossTurn`, tr.overlay, 'bossTurn');
    flow = tr;
  }
  equal('무한 14사이클 programFor 창 600', mirrorProgramFor(flow, PLAYER).window, 600);
  check('무한 14사이클 programFor 검증 0', validateMirrorProgram(mirrorProgramFor(flow, PLAYER)).length === 0);
}

// ── 5. 폭주 현재 상수 경계 ─────────────────────────────────────────────────
{
  equal('폭주 예열 120f', MIRROR_RAMPAGE_WARMUP, 120);
  equal('폭주 본편 1320f', MIRROR_RAMPAGE_RUNTIME, 1320);
  equal('폭주 창 1440f', MIRROR_RAMPAGE_WINDOW, 1440);
  equal('마지막 예비 90f', MIRROR_RAMPAGE_RESERVE, 90);
  const rp = mirrorRampageProgram(PLAYER);
  equal('폭주 프로그램 창 1440f', rp.window, MIRROR_RAMPAGE_WINDOW);
  check('폭주 프로그램 규칙 위반 0', validateMirrorProgram(rp).length === 0, validateMirrorProgram(rp).slice(0, 2));
  check('예열 120f 전 예고 없음', rp.units.every((u) => u.warnStart >= MIRROR_RAMPAGE_WARMUP));
  check('마지막 90f 새 예고 없음', rp.units.every((u) => u.warnStart <= MIRROR_RAMPAGE_WINDOW - MIRROR_RAMPAGE_RESERVE));
  equal('t=119 예고 0', rp.units.filter((u) => mirrorWarningAlive(u, 119)).length, 0);
  let atk119 = 0;
  for (const u of rp.units) for (const a of u.activations) if (119 >= a.start && 119 < a.start + a.frames) atk119 += 1;
  equal('t=119 활성 판정 0(예열)', atk119, 0);
  assertNoResidual('폭주', rp);
  // clock 표시 경계
  const base = createMirrorFlow('impossible', 'impossible');
  equal('폭주 전(rampage pending) clock null', mirrorRampageClock(base, 0), null);
  const running: MirrorFlowState = { ...base, rampage: 'running', overlay: 'bossTurn' };
  const c119 = mirrorRampageClock(running, 119);
  const c120 = mirrorRampageClock(running, 120);
  const c1440 = mirrorRampageClock(running, 1440);
  equal('clock=119 예열 중', c119?.warming, true);
  equal('clock=119 남은 1321', c119?.remaining, 1321);
  equal('clock=120 본편 시작', c120?.warming, false);
  equal('clock=120 남은 1320', c120?.remaining, 1320);
  equal('clock=1440 남은 0', c1440?.remaining, 0);
  check('폭주 창 120..1440', c120?.warmup === 120 && c120?.window === 1440, c120);
}

// ── 6. 단계 전환·실패 반격·HP carryover·기록 정책 ───────────────────────────
{
  let flow = mirrorFlowStart(createMirrorFlow('normal', 'normal')).state;
  equal('시작 하트 5', flow.hp, MIRROR_PLAYER_MAX_HP);
  flow = mirrorFlowPlayerHit(flow, 2).state;
  equal('피해 2 → 하트 3', flow.hp, 3);
  // 창 끝 → 반격
  const toCounter = mirrorFlowWindowEnd(flow);
  equal('일반 창 끝 → playerTurn', toCounter.action, 'counter');
  equal('반격 창 transition·hp 유지', toCounter.state.overlay, 'playerTurn');
  equal('반격 창 hp carryover 3', toCounter.state.hp, 3);
  // 실패 반격 → 전환 → 같은 단계
  const missed = mirrorFlowCounterMiss(toCounter.state).state;
  equal('실패 반격 → transition', missed.overlay, 'transition');
  equal('실패 반격 stage 유지 1', missed.stage, 1);
  equal('실패 반격 hits 0 유지', missed.hits, 0);
  equal('실패 반격 hp 유지 3', missed.hp, 3);
  const afterMiss = mirrorFlowTransitionEnd(missed).state;
  equal('실패 반격 후 bossTurn 복귀', afterMiss.overlay, 'bossTurn');
  equal('실패 반격 후 hp 3 유지', afterMiss.hp, 3);
  // 성공 반격 4회: 단계·HP carryover·승리
  flow = afterMiss;
  for (let hit = 1; hit <= MIRROR_HITS_TO_WIN; hit += 1) {
    const turn: MirrorFlowState = { ...flow, overlay: 'playerTurn' };
    const res = mirrorFlowCounterHit(turn);
    equal(`반격 ${hit} hits=${hit}`, res.state.hits, hit);
    equal(`반격 ${hit} hp 유지 3`, res.state.hp, 3);
    if (hit < MIRROR_HITS_TO_WIN) {
      equal(`반격 ${hit} transition`, res.state.overlay, 'transition');
      equal(`반격 ${hit} stage=${mirrorStageAfterHits(hit)}`, res.state.stage, mirrorStageAfterHits(hit));
      const next = mirrorFlowTransitionEnd(res.state).state;
      equal(`반격 ${hit} 후 bossTurn`, next.overlay, 'bossTurn');
      flow = next;
    } else {
      equal('4번째 반격 승리', res.outcome, 'victory');
      equal('승리 오버레이', res.state.overlay, 'victory');
      equal('승리 hp 유지 3', res.state.hp, 3);
    }
  }
  // 패배 경계
  const nearDeath: MirrorFlowState = { ...createMirrorFlow('normal', 'normal'), overlay: 'bossTurn', hp: 2 };
  const dead = mirrorFlowPlayerHit(nearDeath, 2);
  equal('하트 0 → 패배', dead.outcome, 'defeat');
  equal('패배 오버레이', dead.state.overlay, 'defeat');
  equal('패배 hp 0', dead.state.hp, 0);

  // 불가능: 4단계 → 폭주 → 마지막 반격 → (hits 3→4) 승리
  let imp: MirrorFlowState = { ...mirrorFlowStart(createMirrorFlow('impossible', 'impossible')).state, stage: 4, hits: 3, hp: 4 };
  const toRamp = mirrorFlowWindowEnd(imp);
  equal('불가능 4단계 끝 → rampage', toRamp.action, 'rampage');
  equal('폭주 중 hp 유지 4', toRamp.state.hp, 4);
  imp = mirrorFlowTransitionEnd(toRamp.state).state;
  equal('폭주 프로그램 창 1440', mirrorProgramFor(imp, PLAYER).window, MIRROR_RAMPAGE_WINDOW);
  const lastCounter = mirrorFlowWindowEnd(imp);
  equal('폭주 끝 → 마지막 반격', lastCounter.action, 'counter');
  equal('폭주 done·hp 유지', lastCounter.state.rampage, 'done');
  equal('마지막 반격 hp 유지 4', lastCounter.state.hp, 4);
  const winImp = mirrorFlowCounterHit({ ...lastCounter.state, overlay: 'playerTurn' });
  equal('마지막 반격 → 승리', winImp.outcome, 'victory');

  // 연습: 창 끝 반복·반격 승리 없음·hp 유지·기록 없음
  let prac = mirrorFlowStart(createMirrorFlow('practice', 'normal')).state;
  prac = mirrorFlowPlayerHit(prac, 1).state;
  const pEnd = mirrorFlowWindowEnd(prac);
  equal('연습 창 끝 repeat', pEnd.action, 'repeat');
  equal('연습 전환 hp 유지 4', pEnd.state.hp, 4);
  const pTurn = mirrorFlowTransitionEnd(pEnd.state).state;
  equal('연습 반복 bossTurn', pTurn.overlay, 'bossTurn');
  const pCounter = mirrorFlowCounterHit({ ...pTurn, overlay: 'playerTurn' });
  equal('연습 반격은 승리 없음', pCounter.outcome, 'continue');
  equal('연습 반격 뒤 transition', pCounter.state.overlay, 'transition');
  equal('연습 hp 유지 4', pCounter.state.hp, 4);

  // 기록 정책
  equal('기록: 일반 local battle·remote', JSON.stringify(mirrorRecordPlan('normal', true)), JSON.stringify({ local: 'battle', remote: true }));
  equal('기록: 불가능 local battle·remote', JSON.stringify(mirrorRecordPlan('impossible', true)), JSON.stringify({ local: 'battle', remote: true }));
  equal('기록: 무한 local best·remote false', JSON.stringify(mirrorRecordPlan('endless', true)), JSON.stringify({ local: 'best', remote: false }));
  equal('기록: 연습 none·remote false', JSON.stringify(mirrorRecordPlan('practice', true)), JSON.stringify({ local: 'none', remote: false }));
  equal('기록: DB 플래그 off → remote false', JSON.stringify(mirrorRecordPlan('normal', false)), JSON.stringify({ local: 'battle', remote: false }));
}

if (failures.length > 0) {
  console.error(`✗ mirrorEdge ${failures.length}건 실패 / ${passed}건 통과`);
  for (const f of failures.slice(0, 20)) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`✓ mirrorEdge 테스트 ${passed}건 모두 통과`);
