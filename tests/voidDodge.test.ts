/**
 * Void 자동 회피·계측 하네스 테스트 (CMD-20261211-015).
 *
 * 실행: npm run test:void-dodge
 * 검증 범위
 * - 하네스가 실제 `voidBoss.ts` 엔진과 `VoidBattle.tsx` 프레임 순서를 그대로 쓰는지(상수·타임라인).
 * - 피격 판정이 실제로 동작하는지(정지 에이전트는 죽는다)와 탐색 에이전트가 회피하는지.
 * - 0px 여유(이론상 회피 불가) 판정기가 빈 아레나/가득 찬 아레나를 올바르게 가르는지.
 * - 폭주 시간표(예열 120f + 1,374f, 3구간 414f)와 압축 예고 30f가 하네스에서도 그대로인지.
 * - 현재 코드에서 확인된 폭주 1·4·5구간 붕괴 미발동(탄환 0발) 사실을 고정한다.
 *   (수정되면 이 테스트가 실패해 문서·수치를 갱신하게 만든다.)
 */
import { ARENA } from '../src/game/types';
import {
  VOID_RAMPAGE_DURATION,
  VOID_RAMPAGE_PHASES,
  VOID_RAMPAGE_STARTS,
  VOID_RAMPAGE_WARNING,
  createVoidEngine,
  type VoidBullet,
} from '../src/game/voidBoss';
import {
  DEFAULT_AGENT,
  IMPOSSIBLE_WINDOW,
  INVULN_FRAMES,
  PLAYER_MAX_HP,
  PLAYER_RADIUS,
  PLAYER_SPEED,
  analyzeFrameSafety,
  createDodgeSim,
  installSeededRandom,
  runDodge,
  seedRandom,
  stepDodgeSim,
  type AgentConfig,
} from './voidDodgeHarness';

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

const FAST_AGENT: AgentConfig = DEFAULT_AGENT;

// ── 1. 게임 상수 대조 ───────────────────────────────────────────────────────
equal('플레이어 이동 속도 2.6px/f(VoidBattle bossTurn)', PLAYER_SPEED, 2.6);
equal('플레이어 피격 반지름 7px(voidHitTest 인자)', PLAYER_RADIUS, 7);
equal('무적 90f', INVULN_FRAMES, 90);
equal('플레이어 HP 5', PLAYER_MAX_HP, 5);
equal('불가능 공격 창 540f', IMPOSSIBLE_WINDOW, 540);
equal('폭주 예열 120f', VOID_RAMPAGE_WARNING, 120);
equal('폭주 총 길이 1,374f', VOID_RAMPAGE_DURATION, 1374);
equal('폭주 5구간 길이 합 = 총 길이', VOID_RAMPAGE_PHASES.reduce((s, p) => s + p.duration, 0), 1374);
check(
  '폭주 3구간 414f(예고 30 + 수축 192 + 유지 120 + 확장 72)',
  VOID_RAMPAGE_PHASES[2].duration === 414,
  VOID_RAMPAGE_PHASES[2].duration,
);

// ── 2. 프레임 타임라인 ──────────────────────────────────────────────────────
{
  seedRandom(11);
  const restore = installSeededRandom();
  try {
    const sim = createDodgeSim({ scenario: 'impossible', hp: Number.POSITIVE_INFINITY });
    const hits: number[] = [];
    const stageSamples: Array<{ tick: number; stage: number }> = [];
    let sawRampageWarning = false;
    let rampageStartTick = -1;
    while (!sim.finished && sim.tick < 4000) {
      const before = sim.stageNo;
      const { record, hit } = stepDodgeSim(sim, { x: 0, y: 0 });
      if (hit) hits.push(record.tick);
      if (record.stageNo !== before) stageSamples.push({ tick: record.tick, stage: record.stageNo });
      if (record.rampage && record.rampageRun < 0) sawRampageWarning = true;
      if (record.rampageRun === 0) rampageStartTick = record.tick;
    }
    equal('불가능 4단계 + 폭주 전체 = 3,654f(60.9초)', sim.tick, 3654);
    equal('폭주 종료로 판 종료', sim.finishReason, 'rampage-clear');
    check('예열(공격 없음) 구간 기록', sawRampageWarning);
    equal('폭주 공격 시작 = 2,160 + 120f', rampageStartTick, 2280);
    check('단계 전환 3회(1→2→3→4)', stageSamples.length === 3, stageSamples);
    equal('4단계 진입 시점 1,620f', stageSamples[2]?.tick, 1620);
    check('정지 에이전트는 불가능 1단계에서 피격당한다', hits.length > 0, hits);
    check('정지 에이전트는 HP를 모두 잃으면 종료된다', sim.hits >= PLAYER_MAX_HP || hits.length >= PLAYER_MAX_HP, {
      hits: hits.length,
      simHits: sim.hits,
    });
  } finally {
    restore();
  }
}

// ── 3. 탐색 에이전트 — 불가능 1단계 무피격 ────────────────────────────────
{
  for (const seed of [1, 2, 3]) {
    const result = runDodge({ scenario: 'impossible', seed, agent: FAST_AGENT, maxFrames: 540 });
    equal(`불가능 1단계(seed ${seed}) 피격 0`, result.hits.length, 0);
    check(`불가능 1단계(seed ${seed}) 최소 여유 ≥ 0`, result.minMargin >= 0, result.minMargin);
  }
}

// ── 4. 폭주 전체 — 무피격 완주와 3구간 타임라인 ────────────────────────────
{
  const result = runDodge({ scenario: 'rampage', seed: 5, agent: FAST_AGENT });
  equal('폭주만 실행하면 1,494f', result.frames, 1494);
  equal('폭주 완주', result.finishReason, 'rampage-clear');
  equal('폭주 전체 피격 0', result.hits.length, 0);
  const phase3 = result.phases.find((p) => p.key === '폭주 3구간');
  check('3구간 414f 기록', phase3?.frames === 414, phase3?.frames);
  equal('3구간 최소 halfW 96px', Math.round((phase3?.minHalfW ?? 0) * 100) / 100, 96);
  check('3구간은 탄환이 없다(압축+반전)', (phase3?.maxBullets ?? -1) === 0, phase3?.maxBullets);
  // 예열은 1~119f, 공격은 120f부터 시작해 1374f 진행된다(마지막 1f은 종료 프레임).
  equal('예열 프레임 119', result.phases.find((p) => p.key === '폭주 예열')?.frames, 119);
  equal('폭주 1구간 240f', result.phases.find((p) => p.key === '폭주 1구간')?.frames, 240);
  equal('폭주 2구간 360f', result.phases.find((p) => p.key === '폭주 2구간')?.frames, 360);
  equal('폭주 4구간 180f', result.phases.find((p) => p.key === '폭주 4구간')?.frames, 180);
  equal('폭주 5구간 180f', result.phases.find((p) => p.key === '폭주 5구간')?.frames, 180);
}

// ── 5. 폭주 붕괴 복구(Beta 4.2.6): 1·4·5구간에 실제 폭발 탄환이 생긴다 ──────
// 4.2.5까지는 cadence(0.55/0.55/0.5)로 재발동 간격이 106·106·97f라 차지(120f) 전에 다시 시작돼
// 세 구간 모두 붕괴 폭발이 0회, 구간 탄환이 0발(4구간은 궤도만)이었다.
// 하한 121f 적용 후: 폭주 시작 119f에 각 구간 첫 폭발이 나고, 2번째 차지는 121f에 시작한다.
{
  const result = runDodge({ scenario: 'rampage', seed: 3, agent: FAST_AGENT });
  const p1 = result.phases.find((p) => p.key === '폭주 1구간');
  const p2 = result.phases.find((p) => p.key === '폭주 2구간');
  const p4 = result.phases.find((p) => p.key === '폭주 4구간');
  const p5 = result.phases.find((p) => p.key === '폭주 5구간');
  equal('폭주 1구간 탄환 26발(붕괴 폭발 1회 복구)', p1?.maxBullets, 26);
  equal('폭주 5구간 탄환 32발(마지막 붕괴 복구)', p5?.maxBullets, 32);
  check('폭주 4구간 탄환 = 궤도 + 붕괴(84 이상)', (p4?.maxBullets ?? 0) > 84 && (p4?.maxBullets ?? 0) <= 120, p4?.maxBullets);
  // CMD-20261211-026: 동시 궤도 파동 상한 3 — 폭주 2구간은 5파동이 아니라 3파동(28×3)에서 멈춘다.
  equal('폭주 2구간 최대 탄환 84발(궤도 3파동 상한)', p2?.maxBullets, 84);
  // 복구된 붕괴로도 폭주 단독은 무피격 완주한다(회피 가능성 회귀).
  equal('복구 후에도 폭주 단독 피격 0', result.hits.length, 0);
  equal('복구 후에도 폭주 완주', result.finishReason, 'rampage-clear');
}

// ── 6. 0px 여유 판정기 ────────────────────────────────────────────────────
{
  const empty = createVoidEngine();
  const emptySafety = analyzeFrameSafety(empty, { step: 8, cap: 60 });
  check('빈 아레나는 여유 ≥ cap', emptySafety.maxClearance === 60, emptySafety.maxClearance);
  equal('빈 아레나 표본 전부 안전', emptySafety.freeSamples, emptySafety.samples);

  // 6px 간격으로 화면을 덮는 탄환(반지름 4.5) → 어떤 위치도 맞지 않을 수 없다.
  const full = createVoidEngine();
  const bullets: VoidBullet[] = [];
  for (let y = 0; y <= ARENA.h + 12; y += 6) {
    for (let x = 0; x <= ARENA.w + 12; x += 6) {
      bullets.push({
        x,
        y,
        vx: 0,
        vy: 0,
        r: 4.5,
        life: 999,
        kind: 'wave',
        damage: 1,
        gravity: 0,
        seed: 0,
      });
    }
  }
  full.bullets = bullets;
  const fullSafety = analyzeFrameSafety(full, { step: 8, cap: 60 });
  check('탄환이 화면을 덮으면 0px 여유(회피 불가)', fullSafety.maxClearance <= 0, fullSafety.maxClearance);
  equal('덮인 화면의 안전 표본 0', fullSafety.freeSamples, 0);
  check('의심 프레임은 1px로 재확인한다', fullSafety.refined === true, fullSafety.refined);

  // 압축 유지 상태에서 안전 영역 안만 덮는 경우: 아레나는 안전하지만 안전 영역 안은 아니다.
  const ringed = createVoidEngine();
  ringed.compress.phase = 'hold';
  ringed.compress.halfW = 96;
  ringed.compress.halfH = 96;
  const inside: VoidBullet[] = [];
  for (let y = ARENA.h / 2 - 96; y <= ARENA.h / 2 + 96; y += 6) {
    for (let x = ARENA.w / 2 - 96; x <= ARENA.w / 2 + 96; x += 6) {
      inside.push({ x, y, vx: 0, vy: 0, r: 4.5, life: 999, kind: 'wave', damage: 1, gravity: 0, seed: 0 });
    }
  }
  ringed.bullets = inside;
  const ringedSafety = analyzeFrameSafety(ringed, { step: 8, cap: 60 });
  check('아레나 전체로는 0px가 아니다', ringedSafety.maxClearance > 0, ringedSafety.maxClearance);
  check('안전 영역 안은 0px(강제 이탈)로 판정', (ringedSafety.maxClearanceInside ?? 1) <= 0, ringedSafety.maxClearanceInside);
}

// ── 7. 결정론 ─────────────────────────────────────────────────────────────
{
  const a = runDodge({ scenario: 'impossible', seed: 9, agent: FAST_AGENT, maxFrames: 900 });
  const b = runDodge({ scenario: 'impossible', seed: 9, agent: FAST_AGENT, maxFrames: 900 });
  equal('같은 시드 = 같은 프레임 수', a.frames, b.frames);
  equal('같은 시드 = 같은 피격 수', a.hits.length, b.hits.length);
  equal('같은 시드 = 같은 최소 여유', a.minMargin, b.minMargin);
  const c = runDodge({ scenario: 'impossible', seed: 10, agent: FAST_AGENT, maxFrames: 900 });
  check('다른 시드는 다른 실행', c.minMargin !== a.minMargin || c.hits.length !== a.hits.length, {
    a: a.minMargin,
    c: c.minMargin,
  });
}

// ── 결과 ──────────────────────────────────────────────────────────────────
if (failures.length > 0) {
  console.error(`✗ voidDodge ${failures.length}건 실패 / ${passed}건 통과`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`✓ voidDodge 하네스 테스트 ${passed}건 모두 통과`);
