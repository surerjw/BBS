/**
 * Mirror 시간표 생성기 · 공정성 필터 (S1).
 *
 * S0는 난이도×단계 시간표를 **사람이 쓴 표**(`STAGE_SPECS`)로 두고 검증기만 붙였다.
 * S1은 같은 표를 **규칙 기반 생성 경로**로 다시 산출해,
 *   ① 생성기가 기존 승인 표를 프레임 단위로 재현하는지
 *   ② 생성 결과가 공정성 규칙을 통과하는지
 *   ③ 같은 입력이 항상 같은 출력을 내는지
 * 를 검증한다. **생성 결과는 확정 설계에 자동 반영하지 않는다**(GPT 검수 대기).
 *
 * 생성기 입력은 프레임이 아니라 **설계 수준의 값**이다.
 * - 단계 구성(§19-3): 어떤 공격을 어떤 개체 순서로 몇 블록 쓰는가
 * - 블록 사이 숨 고르기(rest): 직전 블록 마지막 판정 종료 → 다음 블록 예고 시작까지의 프레임
 * - 복제 지연 Δ·예고 길이·판정 모델: `mirrorBoss.ts`의 로스터 상수
 * 프레임은 위 값과 규칙(새 예고 최소 간격·동시 예고 상한·판정 중첩 상한·창/마감)으로만 정해진다.
 *
 * 위반이 나면 **늘리거나 완화하지 않는다**(F-12). 그 블록을 빼고 실패 사유를 남긴다.
 * `Math.random`을 쓰지 않는다(결정론).
 */
import type { Difficulty } from './types';
import {
  MIRROR_B2_CLONE_ANGLE_DEG,
  MIRROR_B3_CENTER,
  MIRROR_B3_CLONE_OFFSET,
  MIRROR_B5_CLONE_ANGLE_DEG,
  MIRROR_BODY,
  MIRROR_COUNTER,
  MIRROR_COUNTER_RESERVE,
  MIRROR_DELTA,
  MIRROR_DELTA_MIN,
  MIRROR_ENDLESS_NEW_WARNING_MIN,
  MIRROR_MAX_CONCURRENT_ATTACKS,
  MIRROR_MAX_ENTITIES,
  MIRROR_NEW_WARNING_MIN,
  MIRROR_WARN_MIN,
  MIRROR_WINDOW,
  makeB1,
  makeB2,
  makeB3,
  makeB4,
  makeB5,
  mirrorActivationIndex,
  mirrorB1BandPositions,
  mirrorCloneCount,
  mirrorConcurrentAttacks,
  mirrorConcurrentWarnings,
  mirrorEndlessParams,
  mirrorEndlessProgram,
  mirrorProgram,
  mirrorWarningCap,
  mirrorWarningCounted,
  mirrorWarningStarts,
  resetMirrorUid,
  validateMirrorProgram,
  type MirrorAttackId,
  type MirrorEntityId,
  type MirrorProgram,
  type MirrorUnit,
  type MirrorViolation,
  type Vec2,
} from './mirrorBoss';

/** 생성기 규칙 버전 — 규칙을 바꾸면 올린다(재현 테스트·차이표의 기준). */
export const MIRROR_GENERATOR_VERSION = 1;

const DEG = Math.PI / 180;
const DEFAULT_PLAYER: Vec2 = { x: 240, y: 380 };

// ─────────────────────────────────────────────────────────────────────────────
// 1. 입력 — 단계 구성과 숨 고르기
// ─────────────────────────────────────────────────────────────────────────────

/**
 * 한 블록 = 같은 공격을 본체·분신이 Δ 간격으로 잇는 묶음.
 * `entities` 순서가 곧 발사 순서다(역상 B6은 분신이 먼저 온다).
 */
export interface MirrorBlockPlan {
  id: MirrorAttackId;
  entities: MirrorEntityId[];
  /** B3 분신의 위상 오프셋 사용(설계 §19-3 보통 3단계=위치만, 4단계=위상 포함). */
  phase?: boolean;
  /** B3 모든 개체에 위상 오프셋(무한모드가 쓴다). */
  phaseAll?: boolean;
  /**
   * 직전 블록의 **마지막 판정 종료** 뒤 몇 프레임 쉬고 이 블록의 예고를 시작하는가.
   * 음수는 앞 블록 판정이 끝나기 전에 시작한다는 뜻(설계가 의도한 겹침).
   * 첫 블록은 항상 0에서 시작하므로 무시된다.
   */
  rest: number;
  /** B6 역상: 분신이 먼저 시작하는 블록임을 표시(밴드 위치 사전 계산용). */
  reversed?: boolean;
}

export interface MirrorPlan {
  key: string;
  difficulty: Difficulty;
  stage: 1 | 2 | 3 | 4;
  cycle: number;
  window: number;
  /** 복제 지연 Δ — 무한 사다리는 난이도 기본값과 다르다(21·20·18). 없으면 난이도 기본값. */
  delta?: number;
  /** 분신 수 — 무한 1~3사이클은 1이다(난이도 기본값과 다르다). 없으면 `mirrorCloneCount`. */
  cloneCount?: 1 | 2;
  blocks: MirrorBlockPlan[];
}

const B = {
  b1pair: (rest: number): MirrorBlockPlan => ({ id: 'B1', entities: ['body', 'clone1'], rest }),
  b1trio: (rest: number): MirrorBlockPlan => ({ id: 'B1', entities: ['body', 'clone1', 'clone2'], rest }),
  b2pairLeft: (rest: number): MirrorBlockPlan => ({ id: 'B2', entities: ['body', 'clone1'], rest }),
  b2pairRight: (rest: number): MirrorBlockPlan => ({ id: 'B2', entities: ['body', 'clone2'], rest }),
  b3pairLeft: (rest: number, phase = false): MirrorBlockPlan => ({ id: 'B3', entities: ['body', 'clone1'], rest, phase }),
  b5solo: (rest: number): MirrorBlockPlan => ({ id: 'B5', entities: ['body'], rest }),
  b5pair: (rest: number): MirrorBlockPlan => ({ id: 'B5', entities: ['body', 'clone2'], rest }),
  b4solo: (rest: number): MirrorBlockPlan => ({ id: 'B4', entities: ['body'], rest }),
};

/**
 * 난이도×단계 16개 표의 **설계 입력**(§19-3 조합표).
 * `rest`는 S0 승인 표의 블록 사이 간격을 설계 값으로 옮긴 것이다(프레임 숫자를 저장하지 않는다).
 */
export const MIRROR_STAGE_PLANS: MirrorPlan[] = [
  // 쉬움 — 같은 공격을 두 번 반복해 몸으로 익힌다.
  { key: 'easy-1', difficulty: 'easy', stage: 1, cycle: 1, window: MIRROR_WINDOW.normal, blocks: [B.b1pair(0), B.b1pair(82)] },
  { key: 'easy-2', difficulty: 'easy', stage: 2, cycle: 1, window: MIRROR_WINDOW.normal, blocks: [B.b2pairLeft(0), B.b2pairLeft(-2)] },
  { key: 'easy-3', difficulty: 'easy', stage: 3, cycle: 1, window: MIRROR_WINDOW.normal, blocks: [B.b1pair(0), B.b2pairLeft(22)] },
  {
    key: 'easy-4',
    difficulty: 'easy',
    stage: 4,
    cycle: 1,
    window: MIRROR_WINDOW.normal,
    blocks: [B.b1pair(0), B.b2pairLeft(12), B.b1pair(-52)],
  },
  // 보통 — B1→B2→B3 소개 뒤 조합.
  {
    key: 'normal-1',
    difficulty: 'normal',
    stage: 1,
    cycle: 1,
    window: MIRROR_WINDOW.normal,
    blocks: [B.b1pair(0), B.b2pairLeft(24), B.b1pair(-42)],
  },
  {
    key: 'normal-2',
    difficulty: 'normal',
    stage: 2,
    cycle: 1,
    window: MIRROR_WINDOW.normal,
    blocks: [B.b1pair(0), B.b2pairLeft(-2), B.b1pair(-36), { id: 'B1', entities: ['body'], rest: 4 }],
  },
  {
    key: 'normal-3',
    difficulty: 'normal',
    stage: 3,
    cycle: 1,
    window: MIRROR_WINDOW.normal,
    blocks: [B.b3pairLeft(0), B.b3pairLeft(60)],
  },
  {
    key: 'normal-4',
    difficulty: 'normal',
    stage: 4,
    cycle: 1,
    window: MIRROR_WINDOW.normal,
    blocks: [B.b2pairLeft(0), B.b3pairLeft(-32, true), { id: 'B2', entities: ['body'], rest: 10 }],
  },
  // 어려움 — B1→B2→B3 순차, B5·B4 단독, 복합.
  {
    key: 'hard-1',
    difficulty: 'hard',
    stage: 1,
    cycle: 1,
    window: MIRROR_WINDOW.normal,
    blocks: [B.b1pair(0), B.b2pairRight(20), B.b3pairLeft(22)],
  },
  {
    key: 'hard-2',
    difficulty: 'hard',
    stage: 2,
    cycle: 1,
    window: MIRROR_WINDOW.normal,
    blocks: [B.b5solo(0), B.b5solo(57), B.b5solo(57)],
  },
  {
    key: 'hard-3',
    difficulty: 'hard',
    stage: 3,
    cycle: 1,
    window: MIRROR_WINDOW.normal,
    blocks: [B.b4solo(0), B.b4solo(88), B.b4solo(88)],
  },
  {
    key: 'hard-4',
    difficulty: 'hard',
    stage: 4,
    cycle: 1,
    window: MIRROR_WINDOW.normal,
    blocks: [B.b1pair(0), B.b2pairRight(10), B.b3pairLeft(-18), B.b5pair(-66)],
  },
  // 불가능 — 분신 2, 4단계는 §19-4 시간표.
  {
    key: 'impossible-1',
    difficulty: 'impossible',
    stage: 1,
    cycle: 1,
    window: MIRROR_WINDOW.impossible,
    blocks: [B.b1trio(0), B.b1trio(64), B.b1trio(64)],
  },
  {
    key: 'impossible-2',
    difficulty: 'impossible',
    stage: 2,
    cycle: 1,
    window: MIRROR_WINDOW.impossible,
    blocks: [B.b5solo(0), B.b5solo(61), B.b5solo(61), B.b5solo(41)],
  },
  {
    key: 'impossible-3',
    difficulty: 'impossible',
    stage: 3,
    cycle: 1,
    window: MIRROR_WINDOW.impossible,
    blocks: [B.b4solo(0), B.b4solo(120), B.b4solo(100)],
  },
  {
    key: 'impossible-4',
    difficulty: 'impossible',
    stage: 4,
    cycle: 1,
    window: MIRROR_WINDOW.impossible,
    blocks: [
      B.b1pair(0),
      B.b2pairRight(58),
      B.b4solo(-42),
      B.b3pairLeft(-34),
      B.b5pair(-55),
      B.b1pair(-49),
    ],
  },
];

/** 무한모드 한 사이클의 블록 구성(§5·§11-2 사다리). */
export function mirrorPlanForCycle(cycle: number): MirrorPlan {
  const params = mirrorEndlessParams(cycle);
  const blocks: MirrorBlockPlan[] = [];
  const b1Entities: MirrorEntityId[] =
    params.cloneCount === 2 ? ['body', 'clone1', 'clone2'] : ['body', 'clone1'];
  // B6 역상은 첫 복제 쌍의 **순서만** 뒤집는다(새 공격 0). 역상이면 분신1 → 본체 순서다.
  const b1Order: MirrorEntityId[] = params.reversed ? ['clone1', 'body'] : b1Entities;
  blocks.push({ id: 'B1', entities: b1Order, rest: 0, reversed: params.reversed });
  blocks.push({ id: 'B2', entities: ['body', 'clone1'], rest: MIRROR_ENDLESS_NEW_WARNING_MIN });
  blocks.push({ id: 'B3', entities: ['body', 'clone1'], rest: MIRROR_ENDLESS_NEW_WARNING_MIN, phaseAll: true });
  if (cycle >= 4) {
    blocks.push({ id: 'B5', entities: ['body', 'clone1'], rest: MIRROR_ENDLESS_NEW_WARNING_MIN });
  }
  return {
    key: `endless-${cycle}`,
    difficulty: 'impossible',
    stage: 4,
    cycle,
    window: 600,
    delta: params.delta,
    cloneCount: params.cloneCount,
    blocks,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. 스케줄러 — 프레임을 규칙으로만 계산한다
// ─────────────────────────────────────────────────────────────────────────────

export interface MirrorBlockPlacement {
  blockIndex: number;
  id: MirrorAttackId;
  entities: MirrorEntityId[];
  start: number;
  end: number;
  rest: number;
}

export interface MirrorScheduleFailure {
  blockIndex: number;
  id: MirrorAttackId;
  rule: string;
  detail: string;
}

export interface MirrorScheduleResult {
  plan: MirrorPlan;
  program: MirrorProgram | null;
  placements: MirrorBlockPlacement[];
  failures: MirrorScheduleFailure[];
  specs: Array<{ id: MirrorAttackId; entity: MirrorEntityId; at: number }>;
}

function blockEnd(units: MirrorUnit[]): number {
  let end = 0;
  for (const u of units) for (const a of u.activations) end = Math.max(end, a.start + a.frames);
  return end;
}

function unitEnd(unit: MirrorUnit): number {
  let end = 0;
  for (const a of unit.activations) end = Math.max(end, a.start + a.frames);
  return end;
}

/** 프레임 t에 이 유닛이 피해 판정을 내는가(`mirrorActivationIndex`와 같은 정의). */
function activeAt(unit: MirrorUnit, t: number): boolean {
  return mirrorActivationIndex(unit, t) >= 0;
}

function buildBlockUnits(
  block: MirrorBlockPlan,
  start: number,
  plan: MirrorPlan,
  player: Vec2,
  cloneCount: 1 | 2,
  b1Band: { body: number; cloneLeft: number; cloneRight: number; orient: 'h' | 'v' },
  b4Index: number,
): MirrorUnit[] {
  const delta = plan.delta ?? MIRROR_DELTA[plan.difficulty];
  const difficulty = plan.difficulty;
  const units: MirrorUnit[] = [];
  // B4 조각 인덱스는 프로그램 전체에서 번갈아 쓴다(블록마다 초기화하지 않는다).
  let localB4 = b4Index;

  block.entities.forEach((entity, index) => {
    const at = start + index * delta;
    if (block.id === 'B1') {
      const pos = entity === 'body' ? b1Band.body : entity === 'clone1' ? b1Band.cloneLeft : b1Band.cloneRight;
      units.push(makeB1(entity, at, difficulty, pos, b1Band.orient));
    } else if (block.id === 'B2') {
        const base = Math.atan2(player.y - MIRROR_BODY.y, player.x - MIRROR_BODY.x);
      const angle = entity === 'body' ? base : base + MIRROR_B2_CLONE_ANGLE_DEG * DEG;
      units.push(makeB2(entity, at, difficulty, cloneCount, player, angle));
    } else if (block.id === 'B3') {
      const sign = entity === 'clone2' ? 1 : -1;
      const center = entity === 'body' ? { ...MIRROR_B3_CENTER } : { x: MIRROR_B3_CENTER.x + sign * MIRROR_B3_CLONE_OFFSET, y: MIRROR_B3_CENTER.y };
      const phase = block.phaseAll ? delta : entity === 'body' ? 0 : block.phase ? delta : 0;
      units.push(makeB3(entity, at, difficulty, center, 0, phase));
    } else if (block.id === 'B4') {
      units.push(makeB4(at, difficulty, (localB4 % 2) as 0 | 1));
      localB4 += 1;
    } else {
      const base = Math.atan2(player.y - MIRROR_BODY.y, player.x - MIRROR_BODY.x);
      const angle = entity === 'body' ? base : base + MIRROR_B5_CLONE_ANGLE_DEG * DEG;
      units.push(makeB5(entity, at, difficulty, cloneCount, angle));
    }
  });
  return units;
}

/**
 * 계획을 스케줄한다. 프레임은 다음으로만 정해진다.
 * - 블록 시작 = max(직전 블록 마지막 판정 종료 + rest, 직전 새 예고 + 새 예고 최소 간격)
 * - 블록 안 개체 i의 예고 시작 = 블록 시작 + i × Δ
 * - 위반이면 **그 블록을 넣지 않고** 실패를 기록한다(예고를 늘리거나 시작을 미루지 않는다).
 */
export function scheduleMirrorPlan(plan: MirrorPlan, player: Vec2 = DEFAULT_PLAYER): MirrorScheduleResult {
  resetMirrorUid();
  const difficulty = plan.difficulty;
  const delta = plan.delta ?? MIRROR_DELTA[plan.difficulty];
  const cloneCount = plan.cloneCount ?? mirrorCloneCount(difficulty, plan.stage, plan.cycle);
  const warnDeadline = plan.window - MIRROR_COUNTER_RESERVE;
  const counter = MIRROR_COUNTER[difficulty];
  const warnCap = mirrorWarningCap(difficulty, plan.cycle);
  const newWarningMin = plan.cycle >= 4 ? MIRROR_ENDLESS_NEW_WARNING_MIN : MIRROR_NEW_WARNING_MIN;

  const units: MirrorUnit[] = [];
  const placements: MirrorBlockPlacement[] = [];
  const failures: MirrorScheduleFailure[] = [];
  const specs: Array<{ id: MirrorAttackId; entity: MirrorEntityId; at: number }> = [];

  let prevEnd = 0;
  let lastWarn = Number.NEGATIVE_INFINITY;
  let b1Index = 0;
  let b4Index = 0;
  let b1Band = { body: 0, cloneLeft: 0, cloneRight: 0, orient: 'h' as 'h' | 'v' };

  plan.blocks.forEach((block, blockIndex) => {
    const start = blockIndex === 0 ? 0 : Math.max(prevEnd + block.rest, lastWarn + newWarningMin, 0);

    if (block.id === 'B1') {
      // 밴드는 블록마다 한 번 정한다. 본체가 뒤에 오는 역상에서도 먼저 계산해 둔다.
      const orient: 'h' | 'v' = block.reversed ? 'h' : b1Index % 2 === 0 ? 'h' : 'v';
      const target = orient === 'h' ? player.y : player.x;
      b1Band = { ...mirrorB1BandPositions(orient, target), orient };
      if (!block.reversed) b1Index += 1;
    }

    const blockUnits = buildBlockUnits(block, start, plan, player, cloneCount, b1Band, b4Index);
    if (block.id === 'B4') b4Index += block.entities.length;

    // 규칙 검사: 창·마감·동시 예고·동시 공격.
    let failure: MirrorScheduleFailure | null = null;
    for (const u of blockUnits) {
      if (u.warnStart > warnDeadline) {
        failure = { blockIndex, id: block.id, rule: 'F-8', detail: `${u.id}/${u.entity} 예고 시작 ${u.warnStart}f > 마감 ${warnDeadline}f` };
        break;
      }
      for (const a of u.activations) {
        if (a.start + a.frames > plan.window) {
          failure = { blockIndex, id: block.id, rule: 'W-window', detail: `${u.id}/${u.entity} 판정 종료 ${a.start + a.frames}f > 창 ${plan.window}f` };
          break;
        }
      }
      if (failure) break;
    }

    if (!failure) {
      const trial = [...units, ...blockUnits];
      const from = Math.max(0, start);
      const to = Math.max(...blockUnits.map(unitEnd));
      for (let t = from; t < to; t += 1) {
        const warn = trial.filter((u) => mirrorWarningCounted(u, t)).length;
        if (warn > warnCap) {
          failure = { blockIndex, id: block.id, rule: 'F-4', detail: `${t}f 동시 예고 ${warn} > 상한 ${warnCap}` };
          break;
        }
        const atk = trial.filter((u) => activeAt(u, t)).length;
        if (atk > MIRROR_MAX_CONCURRENT_ATTACKS) {
          failure = { blockIndex, id: block.id, rule: '동시공격', detail: `${t}f 동시 공격 ${atk} > ${MIRROR_MAX_CONCURRENT_ATTACKS}` };
          break;
        }
      }
    }

    if (failure) {
      failures.push(failure);
      return; // F-12: 완화하지 않고 이 블록을 제거한다.
    }

    units.push(...blockUnits);
    for (const u of blockUnits) specs.push({ id: u.id, entity: u.entity, at: u.warnStart });
    placements.push({ blockIndex, id: block.id, entities: block.entities, start, end: blockEnd(blockUnits), rest: block.rest });
    prevEnd = Math.max(prevEnd, blockEnd(blockUnits));
    lastWarn = Math.max(lastWarn, ...blockUnits.map((u) => u.warnStart));
  });

  units.sort((a, b) => a.warnStart - b.warnStart || a.uid - b.uid);
  const program: MirrorProgram = {
    difficulty,
    stage: plan.stage,
    cycle: plan.cycle,
    delta,
    cloneCount,
    window: plan.window,
    warnDeadline,
    counter,
    reversed: plan.blocks.some((b) => b.reversed === true),
    units,
  };
  return { plan, program, placements, failures, specs };
}

/** 16개 난이도×단계 표를 생성한다. */
export function generateMirrorStagePrograms(player: Vec2 = DEFAULT_PLAYER): MirrorScheduleResult[] {
  return MIRROR_STAGE_PLANS.map((plan) => scheduleMirrorPlan(plan, player));
}

/** 무한모드 1~N 사이클 표를 생성한다. */
export function generateMirrorEndlessPrograms(maxCycle = 12, player: Vec2 = DEFAULT_PLAYER): MirrorScheduleResult[] {
  const out: MirrorScheduleResult[] = [];
  for (let cycle = 1; cycle <= maxCycle; cycle += 1) out.push(scheduleMirrorPlan(mirrorPlanForCycle(cycle), player));
  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. 공정성 필터
// ─────────────────────────────────────────────────────────────────────────────

export interface MirrorFairnessCheck {
  rule: string;
  pass: boolean;
  detail: string;
}

export interface MirrorFairnessMetrics {
  maxConcurrentWarnings: number;
  maxConcurrentAttacks: number;
  minNewWarningGap: number;
  entities: number;
  lastEnd: number;
  units: number;
}

export interface MirrorFairnessResult {
  pass: boolean;
  violations: MirrorViolation[];
  checks: MirrorFairnessCheck[];
  metrics: MirrorFairnessMetrics;
}

/**
 * 공정성 필터 — 엔진으로 판정 가능한 F 규칙을 **같은 검사기**로 모아 판정한다.
 * F-1(안전 통로)·F-7(코너 압박)·F-9(피격 무적)는 기하·상태 의존이라 여기서 판정하지 않는다.
 * F-1은 `tests/mirrorDodgeHarness.ts`의 자동 회피 계측이 담당하고, 이 필터의 통과와 대체하지 않는다.
 */
export function mirrorFairnessFilter(program: MirrorProgram): MirrorFairnessResult {
  const violations = validateMirrorProgram(program);
  const has = (rule: string) => violations.some((v) => v.rule === rule);
  const checks: MirrorFairnessCheck[] = [];

  const starts = mirrorWarningStarts(program);
  let minGap = Number.POSITIVE_INFINITY;
  for (let i = 1; i < starts.length; i += 1) minGap = Math.min(minGap, starts[i] - starts[i - 1]);
  if (!Number.isFinite(minGap)) minGap = program.window;

  let maxWarn = 0;
  let maxAtk = 0;
  for (let t = 0; t < program.window; t += 1) {
    maxWarn = Math.max(maxWarn, mirrorConcurrentWarnings(program, t));
    maxAtk = Math.max(maxAtk, mirrorConcurrentAttacks(program, t));
  }
  let lastEnd = 0;
  for (const u of program.units) for (const a of u.activations) lastEnd = Math.max(lastEnd, a.start + a.frames);

  const minNewWarning = program.cycle >= 4 ? MIRROR_ENDLESS_NEW_WARNING_MIN : MIRROR_NEW_WARNING_MIN;
  const warnCap = mirrorWarningCap(program.difficulty, program.cycle);
  const warnMin = Math.min(...program.units.map((u) => u.warnFrames));

  checks.push({ rule: 'F-3 예고 하한', pass: warnMin >= MIRROR_WARN_MIN, detail: `최소 예고 ${warnMin}f (기준 ${MIRROR_WARN_MIN}f)` });
  checks.push({
    rule: 'W-1b 로스터 예고',
    pass: !has('W-1b'),
    detail: has('W-1b') ? violations.filter((v) => v.rule === 'W-1b').map((v) => v.detail).join(' / ') : '전 유닛이 난이도별 로스터 예고와 일치',
  });
  checks.push({
    rule: 'P2 새 예고 간격',
    pass: minGap >= minNewWarning,
    detail: `최소 ${minGap}f (기준 ${minNewWarning}f)`,
  });
  checks.push({
    rule: 'F-4 동시 예고',
    pass: maxWarn <= warnCap,
    detail: `최대 ${maxWarn} (상한 ${warnCap})`,
  });
  checks.push({
    rule: '동시 공격 중첩',
    pass: maxAtk <= MIRROR_MAX_CONCURRENT_ATTACKS,
    detail: `최대 ${maxAtk} (상한 ${MIRROR_MAX_CONCURRENT_ATTACKS})`,
  });
  checks.push({ rule: 'M-R6 개체 상한', pass: 1 + program.cloneCount <= MIRROR_MAX_ENTITIES, detail: `개체 ${1 + program.cloneCount}` });
  checks.push({ rule: 'F-5 Δ 하한', pass: program.delta >= MIRROR_DELTA_MIN, detail: `Δ ${program.delta}f` });
  checks.push({ rule: 'ME-01 복제 지연', pass: !has('ME-01'), detail: has('ME-01') ? '복제 간격이 Δ의 정수배가 아닌 행 있음' : '모든 복제가 Δ 또는 2Δ' });
  checks.push({ rule: 'F-10 동일 위치 복제', pass: !has('F-10') && !has('M-R3') && !has('M-R8'), detail: has('F-10') || has('M-R3') || has('M-R8') ? '동일 위치·각도 복제 있음' : '없음' });
  checks.push({ rule: 'F-8 반격 창 마감', pass: !has('F-8'), detail: has('F-8') ? '마감 뒤 새 예고 있음' : '없음' });
  checks.push({ rule: '창 안 종료', pass: lastEnd <= program.window, detail: `마지막 판정 ${lastEnd}f / 창 ${program.window}f` });
  checks.push({ rule: 'B4 단일 예고(V-1)', pass: !has('V-1') && !has('B4-2단') && !has('B4-피해'), detail: '3점 폴리라인 1개·2구간 18f·피해 2/1' });

  const pass = checks.every((c) => c.pass) && violations.length === 0;
  return {
    pass,
    violations,
    checks,
    metrics: {
      maxConcurrentWarnings: maxWarn,
      maxConcurrentAttacks: maxAtk,
      minNewWarningGap: minGap,
      entities: 1 + program.cloneCount,
      lastEnd,
      units: program.units.length,
    },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. 기존 표와의 대조
// ─────────────────────────────────────────────────────────────────────────────

export interface MirrorProgramDiffRow {
  key: string;
  unit: string;
  field: string;
  a: number;
  b: number;
  delta: number;
}

function unitKey(u: MirrorUnit, index: number): string {
  return `${u.id}/${u.entity}#${index}`;
}

/**
 * 두 프로그램의 유닛 시간표를 프레임 단위로 비교한다.
 * 유닛은 (id, entity, warnStart) 순으로 짝지어 비교한다 — 같은 구성이면 순서만 다를 수 있다.
 */
export function diffMirrorPrograms(a: MirrorProgram, b: MirrorProgram, key = ''): MirrorProgramDiffRow[] {
  const rows: MirrorProgramDiffRow[] = [];
  if (a.units.length !== b.units.length) {
    rows.push({ key, unit: '*', field: 'unitCount', a: a.units.length, b: b.units.length, delta: b.units.length - a.units.length });
  }
  const au = [...a.units].sort((x, y) => x.warnStart - y.warnStart || x.id.localeCompare(y.id) || x.entity.localeCompare(y.entity));
  const bu = [...b.units].sort((x, y) => x.warnStart - y.warnStart || x.id.localeCompare(y.id) || x.entity.localeCompare(y.entity));
  const n = Math.min(au.length, bu.length);
  for (let i = 0; i < n; i += 1) {
    const x = au[i];
    const y = bu[i];
    const label = unitKey(x, i);
    if (x.id !== y.id || x.entity !== y.entity) {
      rows.push({ key, unit: label, field: 'id/entity', a: 0, b: 0, delta: 0 });
      continue;
    }
    if (x.warnStart !== y.warnStart) rows.push({ key, unit: label, field: 'warnStart', a: x.warnStart, b: y.warnStart, delta: y.warnStart - x.warnStart });
    if (x.warnFrames !== y.warnFrames) rows.push({ key, unit: label, field: 'warnFrames', a: x.warnFrames, b: y.warnFrames, delta: y.warnFrames - x.warnFrames });
    const ax = x.activations.map((v) => v.start);
    const ay = y.activations.map((v) => v.start);
    if (ax.length !== ay.length) rows.push({ key, unit: label, field: 'activationCount', a: ax.length, b: ay.length, delta: ay.length - ax.length });
    for (let j = 0; j < Math.min(ax.length, ay.length); j += 1) {
      if (ax[j] !== ay[j]) rows.push({ key, unit: label, field: `act${j + 1}.start`, a: ax[j], b: ay[j], delta: ay[j] - ax[j] });
    }
    const fx = x.activations.map((v) => v.start + v.frames);
    const fy = y.activations.map((v) => v.start + v.frames);
    for (let j = 0; j < Math.min(fx.length, fy.length); j += 1) {
      if (fx[j] !== fy[j]) rows.push({ key, unit: label, field: `act${j + 1}.end`, a: fx[j], b: fy[j], delta: fy[j] - fx[j] });
    }
  }
  return rows;
}

/** 생성 표와 S0 공식 표(현재 런타임 경로)를 16개 전부 대조한다. */
export function diffGeneratedAgainstOfficial(player: Vec2 = DEFAULT_PLAYER): MirrorProgramDiffRow[] {
  const rows: MirrorProgramDiffRow[] = [];
  for (const plan of MIRROR_STAGE_PLANS) {
    const generated = scheduleMirrorPlan(plan, player);
    if (!generated.program) {
      rows.push({ key: plan.key, unit: '*', field: 'generation', a: 0, b: 0, delta: 0 });
      continue;
    }
    const official = mirrorProgram(plan.difficulty, plan.stage, player);
    rows.push(...diffMirrorPrograms(official, generated.program, plan.key));
  }
  return rows;
}

/** 생성 무한모드 표와 S0 공식 무한모드 표를 사이클별로 대조한다. */
export function diffGeneratedEndlessAgainstOfficial(maxCycle = 12, player: Vec2 = DEFAULT_PLAYER): MirrorProgramDiffRow[] {
  const rows: MirrorProgramDiffRow[] = [];
  for (let cycle = 1; cycle <= maxCycle; cycle += 1) {
    const generated = scheduleMirrorPlan(mirrorPlanForCycle(cycle), player);
    if (!generated.program) {
      rows.push({ key: `endless-${cycle}`, unit: '*', field: 'generation', a: 0, b: 0, delta: 0 });
      continue;
    }
    const official = mirrorEndlessProgram(cycle, player);
    rows.push(...diffMirrorPrograms(official, generated.program, `endless-${cycle}`));
  }
  return rows;
}

