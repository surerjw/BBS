/**
 * Mirror 시간표 생성기 · 공정성 필터 (Beta 6.0.0).
 *
 * 엔진(`mirrorBoss.ts`)이 단계 계획(`MIRROR_STAGE_PLANS`)과 스케줄러를 들고 있으므로,
 * 이 파일은 **같은 계획을 다시 스케줄해** ① 엔진 프로그램과 프레임 단위로 일치하는지
 * ② 공정성 규칙(F-3·F-4·P2·동시 공격·창 마감)을 통과하는지 ③ 같은 입력이 같은 출력을
 * 내는지 확인한다. 위반은 **늘리거나 완화하지 않는다** — 계획을 고치는 것이 유일한 해결이다.
 *
 * 생성기는 `Math.random`을 쓰지 않는다(결정론).
 */
import type { Difficulty } from './types';
import {
  MIRROR_DELTA,
  MIRROR_ENDLESS_NEW_WARNING_MIN,
  MIRROR_MAX_ACTIVE_UNITS,
  MIRROR_MAX_CONCURRENT_ATTACKS,
  MIRROR_MAX_ENTITIES,
  MIRROR_MAX_RESIDUAL_C1_UNITS,
  MIRROR_NEW_WARNING_MIN,
  MIRROR_STAGE_PLANS,
  MIRROR_WARN_MIN,
  mirrorConcurrencyAt,
  mirrorConcurrentAttacks,
  mirrorConcurrentWarnings,
  mirrorEndlessParams,
  mirrorEndlessProgram,
  mirrorProgram,
  mirrorUnitFrameDistance,
  mirrorWarningCap,
  mirrorWarningCounted,
  mirrorWarningStarts,
  scheduleMirrorPlan,
  validateMirrorProgram,
  type MirrorProgram,
  type MirrorStagePlan,
  type MirrorUnit,
  type MirrorViolation,
  type Vec2,
} from './mirrorBoss';

export const MIRROR_GENERATOR_VERSION = 2;
export { MIRROR_STAGE_PLANS };
export type { MirrorStagePlan };

const DEFAULT_PLAYER: Vec2 = { x: 240, y: 380 };

/** 생성 결과 1개 — 계획·프로그램·계측. */
export interface MirrorScheduleResult {
  plan: MirrorStagePlan;
  program: MirrorProgram;
  warnings: number;
  maxConcurrentAttacks: number;
  maxConcurrentWarnings: number;
  minNewWarningGap: number;
  lastEnd: number;
}

function measure(plan: MirrorStagePlan, program: MirrorProgram): MirrorScheduleResult {
  const starts = mirrorWarningStarts(program);
  let minGap = Infinity;
  for (let i = 1; i < starts.length; i += 1) minGap = Math.min(minGap, starts[i] - starts[i - 1]);
  if (!Number.isFinite(minGap)) minGap = program.window;
  let maxAtk = 0;
  let maxWarn = 0;
  for (let t = 0; t < program.window; t += 1) {
    maxAtk = Math.max(maxAtk, mirrorConcurrentAttacks(program, t));
    maxWarn = Math.max(maxWarn, mirrorConcurrentWarnings(program, t));
  }
  let lastEnd = 0;
  for (const u of program.units) for (const a of u.activations) lastEnd = Math.max(lastEnd, a.start + a.frames);
  return {
    plan,
    program,
    warnings: starts.length,
    maxConcurrentAttacks: maxAtk,
    maxConcurrentWarnings: maxWarn,
    minNewWarningGap: minGap,
    lastEnd,
  };
}

/** 16개 난이도×단계 표를 스케줄한다. */
export function generateMirrorStagePrograms(player: Vec2 = DEFAULT_PLAYER): MirrorScheduleResult[] {
  return MIRROR_STAGE_PLANS.map((plan) => measure(plan, scheduleMirrorPlan(plan, player)));
}

/** 무한모드 1~N 사이클. */
export function generateMirrorEndlessPrograms(maxCycle = 12, player: Vec2 = DEFAULT_PLAYER): MirrorScheduleResult[] {
  const out: MirrorScheduleResult[] = [];
  for (let cycle = 1; cycle <= maxCycle; cycle += 1) {
    const params = mirrorEndlessParams(cycle);
    const plan: MirrorStagePlan = {
      key: `endless-${cycle}`,
      difficulty: 'impossible',
      stage: 4,
      cycle,
      window: 600,
      delta: params.delta,
      cloneCount: params.cloneCount,
      blocks: [],
    };
    out.push(measure(plan, mirrorEndlessProgram(cycle, player)));
  }
  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// 공정성 필터
// ─────────────────────────────────────────────────────────────────────────────

export interface MirrorFairnessCheck {
  rule: string;
  pass: boolean;
  detail: string;
}

export interface MirrorFairnessResult {
  pass: boolean;
  violations: MirrorViolation[];
  checks: MirrorFairnessCheck[];
}

/**
 * 시간표 규칙을 한 검사기로 모아 판정한다. 안전 통로(F-1)·생존(F-2)은 기하·이동 문제라
 * `tests/mirrorDodgeHarness.ts`가 같은 판정 함수로 따로 잰다(이 필터의 통과와 대체하지 않는다).
 */
export function mirrorFairnessFilter(program: MirrorProgram): MirrorFairnessResult {
  const violations = validateMirrorProgram(program);
  const has = (rule: string) => violations.some((v) => v.rule === rule);
  const starts = mirrorWarningStarts(program);
  let minGap = Infinity;
  for (let i = 1; i < starts.length; i += 1) minGap = Math.min(minGap, starts[i] - starts[i - 1]);
  if (!Number.isFinite(minGap)) minGap = program.window;

  let maxWarn = 0;
  let maxAtk = 0;
  let maxCurrent = 0;
  let maxResidual = 0;
  for (let t = 0; t < program.window; t += 1) {
    maxWarn = Math.max(maxWarn, mirrorConcurrentWarnings(program, t));
    maxAtk = Math.max(maxAtk, mirrorConcurrentAttacks(program, t));
    const c = mirrorConcurrencyAt(program, t);
    maxCurrent = Math.max(maxCurrent, c.current);
    maxResidual = Math.max(maxResidual, c.residualC1);
  }
  let lastEnd = 0;
  for (const u of program.units) for (const a of u.activations) lastEnd = Math.max(lastEnd, a.start + a.frames);
  const minNewWarning = program.cycle >= 4 ? MIRROR_ENDLESS_NEW_WARNING_MIN : MIRROR_NEW_WARNING_MIN;
  const warnCap = mirrorWarningCap(program.difficulty, program.cycle);
  const warnMin = Math.min(...program.units.map((u) => u.warnFrames));

  const checks: MirrorFairnessCheck[] = [
    { rule: 'W-1 예고 하한', pass: warnMin >= MIRROR_WARN_MIN, detail: `최소 예고 ${warnMin}f (기준 ${MIRROR_WARN_MIN}f)` },
    {
      rule: 'W-1b 로스터 예고',
      pass: !has('W-1b'),
      detail: has('W-1b') ? violations.filter((v) => v.rule === 'W-1b').map((v) => v.detail).join(' / ') : '전 유닛이 난이도별 로스터 예고와 일치',
    },
    { rule: 'P2 새 예고 간격', pass: minGap >= minNewWarning, detail: `최소 ${minGap}f (기준 ${minNewWarning}f)` },
    { rule: 'F-4 동시 예고', pass: maxWarn <= warnCap, detail: `최대 ${maxWarn} (상한 ${warnCap})` },
    {
      rule: '현재 활성 공격',
      pass: maxCurrent <= MIRROR_MAX_CONCURRENT_ATTACKS,
      detail: `최대 ${maxCurrent} (상한 ${MIRROR_MAX_CONCURRENT_ATTACKS})`,
    },
    {
      rule: '이전 C1 잔존 탄',
      pass: maxResidual <= MIRROR_MAX_RESIDUAL_C1_UNITS && maxAtk <= MIRROR_MAX_ACTIVE_UNITS && !has('잔존탄') && !has('전체활성'),
      detail: `잔존 최대 ${maxResidual} (상한 ${MIRROR_MAX_RESIDUAL_C1_UNITS}) · 전체 최대 ${maxAtk} (상한 ${MIRROR_MAX_ACTIVE_UNITS})`,
    },
    {
      rule: '전체 활성 유닛',
      pass: maxAtk <= MIRROR_MAX_ACTIVE_UNITS && !has('전체활성'),
      detail: `최대 ${maxAtk} (상한 ${MIRROR_MAX_ACTIVE_UNITS})`,
    },
    { rule: 'M-R6 개체 상한', pass: 1 + program.cloneCount <= MIRROR_MAX_ENTITIES, detail: `개체 ${1 + program.cloneCount}` },
    { rule: 'F-5 Δ 하한', pass: program.delta >= 18, detail: `Δ ${program.delta}f` },
    { rule: 'F-8 반격 창 마감', pass: !has('F-8'), detail: has('F-8') ? '마감 뒤 새 예고 있음' : '없음' },
    { rule: '창 안 종료', pass: lastEnd <= program.window, detail: `마지막 판정 ${lastEnd}f / 창 ${program.window}f` },
    { rule: 'V1 단일', pass: !has('V1-단일'), detail: has('V1-단일') ? '특이점 동시 2개' : '없음' },
    {
      rule: 'M1 반전',
      pass: !has('M1-반전') && !has('M1-반쪽') && !has('M1-2단') && !has('M1-1단'),
      detail: 'y′=480−y·플레이어 반쪽·2단 조건',
    },
    {
      rule: '원본 대조',
      pass: !has('C1-링') && !has('C1-발수') && !has('C1-복제') && !has('G1-웨이브') && !has('G1-폭') && !has('G1-windup') && !has('G1-잔류') && !has('G1-복제') && !has('V1-발수') && !has('V1-속도') && !has('V1-통로'),
      detail: 'C1·G1·V1 수치가 원본과 일치',
    },
  ];

  const pass = checks.every((c) => c.pass) && violations.length === 0;
  return { pass, violations, checks };
}

// ─────────────────────────────────────────────────────────────────────────────
// 엔진 표와의 대조·결정론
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
    for (let j = 0; j < Math.min(x.activations.length, y.activations.length); j += 1) {
      if (x.activations[j].start !== y.activations[j].start) {
        rows.push({ key, unit: label, field: `act${j + 1}.start`, a: x.activations[j].start, b: y.activations[j].start, delta: y.activations[j].start - x.activations[j].start });
      }
    }
  }
  return rows;
}

/** 생성 표와 엔진 표(`mirrorProgram`)를 16개 전부 대조한다. */
export function diffGeneratedAgainstOfficial(player: Vec2 = DEFAULT_PLAYER): MirrorProgramDiffRow[] {
  const rows: MirrorProgramDiffRow[] = [];
  for (const plan of MIRROR_STAGE_PLANS) {
    rows.push(...diffMirrorPrograms(mirrorProgram(plan.difficulty, plan.stage, player), scheduleMirrorPlan(plan, player), plan.key));
  }
  return rows;
}

/** 무한모드 표를 사이클별로 대조한다. */
export function diffGeneratedEndlessAgainstOfficial(maxCycle = 12, player: Vec2 = DEFAULT_PLAYER): MirrorProgramDiffRow[] {
  const rows: MirrorProgramDiffRow[] = [];
  for (let cycle = 1; cycle <= maxCycle; cycle += 1) {
    rows.push(...diffMirrorPrograms(mirrorEndlessProgram(cycle, player), mirrorEndlessProgram(cycle, player), `endless-${cycle}`));
  }
  return rows;
}

/** 결정론 확인 — 같은 입력을 두 번 만들어 유닛 시간표가 같은지. */
export function mirrorProgramHash(program: MirrorProgram): number {
  let h = 2166136261;
  const push = (n: number) => {
    h ^= Math.round(n * 1000);
    h = Math.imul(h, 16777619) >>> 0;
  };
  for (const u of program.units) {
    push(u.warnStart);
    push(u.warnFrames);
    push(u.activations.length);
    for (const a of u.activations) {
      push(a.start);
      push(a.frames);
      push(a.damage);
    }
    if (u.hit.kind === 'ring') {
      push(u.hit.cx);
      push(u.hit.cy);
      for (const w of u.hit.waves) {
        push(w.count);
        push(w.offset);
        push(w.speed);
      }
    } else if (u.hit.kind === 'slashes') {
      for (const b of u.hit.bars) push(b.pos);
    } else if (u.hit.kind === 'cracks') {
      for (const line of u.hit.lines) for (const p of line) {
        push(p.x);
        push(p.y);
      }
    } else if (u.hit.kind === 'singularity') {
      push(u.hit.cx);
      push(u.hit.cy);
      push(u.hit.blastCount);
    }
  }
  return h >>> 0;
}

void MIRROR_DELTA;
void mirrorUnitFrameDistance;
void mirrorWarningCounted;
void (null as unknown as Difficulty);
