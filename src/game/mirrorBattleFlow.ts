/**
 * Mirror 전투 흐름(순수 모델) — S3.
 *
 * `MirrorBattle.tsx`가 화면·입력·그리기를 맡고, **단계·반격·승패·기록 정책**은
 * 이 모듈이 결정한다. 전부 순수 함수라(headless 테스트 대상) 엔진 값과
 * 컴포넌트 동작이 갈라지지 않는다.
 *
 * 기준 문서
 * - 설계 `docs/MIRROR_BOSS_DESIGN.md` §10-2(난이도별 수치)·§11-1(기존 구조 정합)·§11-2(무한 사이클)
 * - 구현 `docs/MIRROR_S3_BATTLE_INTEGRATION.md`
 *
 * 지키는 값(설계·기존 보스 공통)
 * - 하트 5 · 보스 HP 16 · 유효 반격 4회 승리 · 피격 무적 90f
 * - 공격 창 450f(불가능·무한 540/600f) · 반격 창 300f(쉬움)·270f
 * - 반격은 **본체만** 유효(분신 반격 경로 자체가 없다)
 */
import { hpToStage, type Difficulty } from './types';
import {
  MIRROR_ATTACK_IDS,
  MIRROR_RAMPAGE_WARMUP,
  MIRROR_RAMPAGE_WINDOW,
  mirrorRampageProgram,
  MIRROR_BODY,
  MIRROR_B2_CLONE_ANGLE_DEG,
  MIRROR_B5_CLONE_ANGLE_DEG,
  MIRROR_COUNTER,
  makeB1,
  makeB2,
  makeB3,
  makeB4,
  makeB5,
  mirrorB1BandPositions,
  mirrorEndlessProgram,
  mirrorProgram,
  resetMirrorUid,
  type MirrorAttackId,
  type MirrorEntityId,
  type MirrorProgram,
  type MirrorUnit,
  type Vec2,
} from './mirrorBoss';
import type { RunMode } from './modes';

// ─────────────────────────────────────────────────────────────────────────────
// 1. 상수 — 기존 보스와 같은 값 (§11-1)
// ─────────────────────────────────────────────────────────────────────────────

/** 플레이어 하트(기존 3보스와 동일). */
export const MIRROR_PLAYER_MAX_HP = 5;
/** 보스 HP — 유효 반격 4회로 0이 된다. */
export const MIRROR_BOSS_MAX_HP = 16;
/** 승리에 필요한 유효 반격 수. */
export const MIRROR_HITS_TO_WIN = 4;
/** 피격 무적 프레임(기존 `damagePlayer`와 동일). */
export const MIRROR_INVULN_FRAMES = 90;
/** 반격 후 다음 단계로 넘어가는 전환 연출 길이(ms). */
export const MIRROR_TRANSITION_MS = 900;
/** 무한모드 한 사이클의 공격 창(엔진 `mirrorEndlessProgram`의 window와 같은 값). */
export const MIRROR_ENDLESS_WINDOW = 600;

export type MirrorOverlay =
  | 'intro'
  | 'bossTurn'
  | 'playerTurn'
  | 'transition'
  | 'paused'
  | 'victory'
  | 'defeat';

/** 일시정지에서 돌아갈 오버레이. */
export type MirrorPlayOverlay = Exclude<MirrorOverlay, 'paused'>;

export interface MirrorFlowState {
  mode: RunMode;
  /** 실행 난이도(무한·불가능은 'impossible' 기본 수치를 쓴다). */
  difficulty: Difficulty;
  overlay: MirrorOverlay;
  /** 일시정지 직전 오버레이(재개용). */
  pausedFrom: MirrorPlayOverlay;
  hp: number;
  /** 유효 반격 누적. */
  hits: number;
  stage: 1 | 2 | 3 | 4;
  cycle: number;
  /**
   * 불가능 최종 폭주 상태.
   * - `pending`: 4단계 공격 창까지만 하고 폭주를 아직 안 했다
   * - `running`: 지금 폭주 프로그램이 돌고 있다
   * - `done`: 폭주를 마쳤다(마지막 반격에서 실패하면 4단계 일반 공격으로 돌아간다)
   * - `none`: 폭주가 없는 모드
   */
  rampage: 'none' | 'pending' | 'running' | 'done';
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. 초기 상태·기본 규칙
// ─────────────────────────────────────────────────────────────────────────────

/**
 * 실행 난이도.
 * - 무한·불가능: `impossible` 기본 수치(Δ24·분신 2·예고 30f 하한)에서 시작한다.
 * - 일반·연습: 타이틀에서 고른 난이도 그대로.
 */
export function mirrorBattleDifficulty(mode: RunMode, difficulty: Difficulty): Difficulty {
  return mode === 'normal' || mode === 'practice' ? difficulty : 'impossible';
}

export function createMirrorFlow(mode: RunMode, difficulty: Difficulty): MirrorFlowState {
  return {
    mode,
    difficulty: mirrorBattleDifficulty(mode, difficulty),
    overlay: 'intro',
    pausedFrom: 'bossTurn',
    hp: MIRROR_PLAYER_MAX_HP,
    hits: 0,
    stage: 1,
    cycle: 1,
    rampage: mode === 'impossible' ? 'pending' : 'none',
  };
}

/**
 * 남은 HP로 단계를 정한다 — 기존 보스와 **같은 함수**(`hpToStage`)를 쓴다.
 * hits 0→1단계, 1→2단계, 2→3단계, 3→4단계.
 */
export function mirrorStageAfterHits(hits: number): 1 | 2 | 3 | 4 {
  const remaining = Math.max(1, MIRROR_BOSS_MAX_HP - Math.max(0, hits) * 4);
  return hpToStage(remaining);
}

/** 이번 공격 창의 프로그램. 모드별로 다른 생성 경로를 쓴다. */
export function mirrorProgramFor(flow: MirrorFlowState, player: Vec2): MirrorProgram {
  if (flow.rampage === 'running') return mirrorRampageProgram(player);
  if (flow.mode === 'endless') return mirrorEndlessProgram(flow.cycle, player);
  return mirrorProgram(flow.difficulty, flow.stage, player, flow.cycle);
}

/** 공격 창 길이(프레임). 프로그램이 들고 있는 값이 유일한 기준이다. */
export function mirrorWindowOf(program: MirrorProgram): number {
  return program.window;
}

/** 반격 창 길이(프레임) — 쉬움 300, 그 외 270. */
export function mirrorCounterWindow(flow: MirrorFlowState): number {
  return MIRROR_COUNTER[flow.difficulty];
}

/**
 * 반격 조준 대상 — **본체만**이다(§6-2·§11-1).
 * 분신 좌표를 조준 대상으로 넘기면 유효하지 않다(`mirrorCounterAimValid`).
 */
export function mirrorCounterTarget(): { x: number; y: number; radius: number } {
  return { x: MIRROR_BODY.x, y: MIRROR_BODY.y, radius: 62 };
}

/** 반격이 유효한 개체인지. 분신(`clone1`·`clone2`) 반격은 무효다. */
export function mirrorCounterAimValid(entity: MirrorEntityId): boolean {
  return entity === 'body';
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. 상태 전이 — 화면이 부르는 유일한 경로
// ─────────────────────────────────────────────────────────────────────────────

export type MirrorWindowEndAction = 'counter' | 'nextCycle' | 'repeat' | 'rampage';

/**
 * 공격 창이 끝났을 때(창 마지막 프레임 다음).
 * - 일반·불가능: 반격 창으로(행동 `counter`)
 * - 무한: 반격 없이 다음 사이클(행동 `nextCycle`)
 * - 연습: 같은 패턴 반복(행동 `repeat`)
 */
export function mirrorFlowWindowEnd(flow: MirrorFlowState): {
  state: MirrorFlowState;
  action: MirrorWindowEndAction;
} {
  if (flow.overlay === 'defeat' || flow.overlay === 'victory') return { state: flow, action: 'repeat' };
  if (flow.mode === 'practice') {
    return { state: { ...flow, overlay: 'transition', pausedFrom: 'transition' }, action: 'repeat' };
  }
  // 폭주가 방금 끝났다 → 마지막 반격 창.
  if (flow.rampage === 'running') {
    return {
      state: { ...flow, rampage: 'done', overlay: 'playerTurn', pausedFrom: 'playerTurn' },
      action: 'counter',
    };
  }
  // 불가능 4단계 공격이 끝났고 아직 폭주를 안 했다 → 폭주로.
  if (flow.mode === 'impossible' && flow.stage === 4 && flow.rampage === 'pending') {
    return {
      state: { ...flow, rampage: 'running', overlay: 'transition', pausedFrom: 'transition' },
      action: 'rampage',
    };
  }
  if (flow.mode === 'endless') {
    return {
      state: { ...flow, overlay: 'transition', pausedFrom: 'transition', cycle: flow.cycle + 1 },
      action: 'nextCycle',
    };
  }
  return { state: { ...flow, overlay: 'playerTurn', pausedFrom: 'playerTurn' }, action: 'counter' };
}

export type MirrorRunOutcome = 'continue' | 'victory' | 'defeat';

/**
 * 반격 성공 1회. 4회째에서 승리한다.
 *
 * 완벽/일반 반격은 **연출·피해 없음의 차이만** 있고 흐름(단계 진행)은 같다 —
 * 그래서 이 함수는 완벽 여부를 받지 않는다.
 * - 연습: 승리 판정 없음(같은 패턴 반복).
 * - 무한: 반격 자체가 없으므로 호출되지 않는다(방어적으로 continue).
 */
export function mirrorFlowCounterHit(
  flow: MirrorFlowState,
): { state: MirrorFlowState; outcome: MirrorRunOutcome } {
  if (flow.mode === 'practice') {
    return { state: { ...flow, overlay: 'transition', pausedFrom: 'transition' }, outcome: 'continue' };
  }
  if (flow.mode === 'endless') return { state: flow, outcome: 'continue' };
  if (flow.overlay !== 'playerTurn') return { state: flow, outcome: 'continue' };

  const hits = flow.hits + 1;
  if (hits >= MIRROR_HITS_TO_WIN) {
    return {
      state: { ...flow, hits, overlay: 'victory', pausedFrom: 'victory', stage: 4 },
      outcome: 'victory',
    };
  }
  const stage = mirrorStageAfterHits(hits);
  return {
    state: { ...flow, hits, stage, overlay: 'transition', pausedFrom: 'transition' },
    outcome: 'continue',
  };
}

/** 반격 타이밍을 놓쳤을 때 — 같은 단계의 공격을 다시 받는다. */
export function mirrorFlowCounterMiss(flow: MirrorFlowState): { state: MirrorFlowState } {
  if (flow.overlay !== 'playerTurn') return { state: flow };
  return { state: { ...flow, overlay: 'transition', pausedFrom: 'transition' } };
}

/** 피격 1회 — 하트를 잃고 무적 90f는 컴포넌트가 건다. */
export function mirrorFlowPlayerHit(
  flow: MirrorFlowState,
  damage: number,
): { state: MirrorFlowState; outcome: MirrorRunOutcome } {
  if (flow.overlay === 'defeat' || flow.overlay === 'victory') {
    return { state: flow, outcome: flow.overlay === 'defeat' ? 'defeat' : 'victory' };
  }
  const hp = Math.max(0, flow.hp - Math.max(0, damage));
  if (hp <= 0) {
    return { state: { ...flow, hp: 0, overlay: 'defeat', pausedFrom: 'defeat' }, outcome: 'defeat' };
  }
  return { state: { ...flow, hp }, outcome: 'continue' };
}

/** 전환 연출이 끝나 다음 공격 창을 연다. */
export function mirrorFlowTransitionEnd(flow: MirrorFlowState): { state: MirrorFlowState } {
  if (flow.overlay !== 'transition') return { state: flow };
  return { state: { ...flow, overlay: 'bossTurn', pausedFrom: 'bossTurn' } };
}

export function mirrorFlowStart(flow: MirrorFlowState): { state: MirrorFlowState } {
  return { state: { ...flow, overlay: 'bossTurn', pausedFrom: 'bossTurn' } };
}

export function mirrorFlowPause(flow: MirrorFlowState): { state: MirrorFlowState; paused: boolean } {
  if (flow.overlay !== 'bossTurn' && flow.overlay !== 'playerTurn' && flow.overlay !== 'transition') {
    return { state: flow, paused: false };
  }
  return { state: { ...flow, overlay: 'paused', pausedFrom: flow.overlay }, paused: true };
}

export function mirrorFlowResume(flow: MirrorFlowState): { state: MirrorFlowState } {
  if (flow.overlay !== 'paused') return { state: flow };
  return { state: { ...flow, overlay: flow.pausedFrom } };
}

export function mirrorFlowReset(flow: MirrorFlowState): MirrorFlowState {
  return createMirrorFlow(flow.mode, flow.difficulty);
}

/** 도달 표기용 값 — 무한은 사이클 진행, 일반은 단계 진행. */
/** 폭주 남은 프레임 계산용 값(연출·HUD). 폭주가 아니면 null. */
export function mirrorRampageClock(flow: MirrorFlowState, clock: number): { warming: boolean; remaining: number; warmup: number; window: number } | null {
  if (flow.rampage !== 'running') return null;
  const warming = clock < MIRROR_RAMPAGE_WARMUP;
  return {
    warming,
    remaining: Math.max(0, MIRROR_RAMPAGE_WINDOW - clock),
    warmup: MIRROR_RAMPAGE_WARMUP,
    window: MIRROR_RAMPAGE_WINDOW,
  };
}

export function mirrorReach(flow: MirrorFlowState): { cycle: number; stage: 1 | 2 | 3 | 4 } {
  return { cycle: Math.max(1, flow.cycle), stage: flow.stage };
}

/**
 * 기록 정책 — 기존 `modeRules`를 그대로 쓰고, DB 저장은 S5-B 승인(2026-12-13) 정책을 따른다.
 * 일반·불가능은 localStorage + DB(`clock_tower_records`, `boss_id='mirror'`),
 * 무한은 생존 최고 기록(localStorage), 연습은 저장 없음.
 * `dbEnabled`는 `src/lib/records.ts`의 `MIRROR_DB_ENABLED`를 그대로 넘길 수 있게 두었다 —
 * 플래그를 `false`로 되돌려 재배포하면 `remote`가 전부 false가 된다(DB 롤백과는 다르다).
 */
export function mirrorRecordPlan(
  mode: RunMode,
  dbEnabled = true,
): {
  local: 'battle' | 'best' | 'none';
  remote: boolean;
} {
  if (mode === 'endless') return { local: 'best', remote: false };
  if (mode === 'practice') return { local: 'none', remote: false };
  return { local: 'battle', remote: dbEnabled };
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. 연습 모드 프로그램 (S4-A에서 화면 연결, 생성은 여기서)
// ─────────────────────────────────────────────────────────────────────────────

export interface MirrorPracticeConfig {
  pattern: MirrorAttackId;
  tier: 'basic' | 'enhanced';
}

export interface MirrorPracticeConfig {
  pattern: MirrorAttackId;
  tier: 'basic' | 'enhanced';
  /** 시작 단계(1~4). 주어지면 그 단계의 공식 프로그램으로 시작한다. */
  stage?: 1 | 2 | 3 | 4;
  /** 무한모드 사이클 진입(1~20). 주어지면 무한 프로그램으로 시작한다. */
  cycle?: number;
  /** 반격 타이밍만 연습 — 공격 창 없이 반격 창만 반복한다. */
  counterOnly?: boolean;
  /** 불가능 최종 폭주 연습(S3-B). */
  rampage?: boolean;
}

/** 연습 모드 진입 종류 — 확장(추후 폭주 연습)을 위해 한 곳에서 정의한다. */
export type MirrorPracticeKind = 'pattern' | 'stage' | 'cycle' | 'counter' | 'rampage';

export function mirrorPracticeKind(config: MirrorPracticeConfig): MirrorPracticeKind {
  if (config.counterOnly) return 'counter';
  if (config.rampage) return 'rampage';
  if (config.cycle) return 'cycle';
  if (config.stage) return 'stage';
  return 'pattern';
}

/** 연습용 프로그램 — 종류에 따라 같은 엔진 생성 경로를 고른다(별도 판정 로직 없음). */
export function mirrorPracticeProgramFor(
  config: MirrorPracticeConfig,
  player: Vec2,
): MirrorProgram {
  if (config.rampage) return mirrorRampageProgram(player);
  if (config.cycle) return mirrorEndlessProgram(config.cycle, player);
  if (config.stage) {
    const difficulty: Difficulty = config.tier === 'enhanced' ? 'hard' : 'normal';
    return mirrorProgram(difficulty, config.stage, player, 1);
  }
  return mirrorPracticeProgram(config.pattern, config.tier, player);
}

/** 연습 모드에서 고를 수 있는 패턴(로스터 B1~B5). */
export const MIRROR_PRACTICE_PATTERNS: MirrorAttackId[] = MIRROR_ATTACK_IDS;

/** 패턴 이름 — 화면 표기 단일출처(타이틀 연습·전투 헤더). */
export const MIRROR_ATTACK_LABEL: Record<MirrorAttackId, { name: string; desc: string }> = {
  B1: { name: '되돌아온 검', desc: '화면 폭을 가로지르는 띠 — 본체 실선 / 분신 점선' },
  B2: { name: '되쏜 톱니', desc: '조준 방향으로 나갔다 돌아오는 기체' },
  B3: { name: '되도는 궤도', desc: '링 위 코어가 돌며 피해를 준다' },
  B4: { name: '마주 본 거울', desc: '꾾인 선 1도형 — 1단 뒤 18f 후 2단' },
  B5: { name: '그림자 돌진', desc: '조준선을 따라 150px 돌진' },
};

/**
 * 연습용 단일 패턴 프로그램.
 *
 * - 기본형: 해당 난이도(보통) 로스터 예고·Δ42로 **본체 1 + 분신 1**만 반복
 * - 강화형: 어려움 로스터·Δ30, 분신 2
 * - 새 공격을 만들지 않는다(P1) — 기존 `makeB1~B5`만 조합한다.
 * - B4는 본체 단독 공격(복제 없음)이라 분신을 붙이지 않는다.
 */
export function mirrorPracticeProgram(
  pattern: MirrorAttackId,
  tier: 'basic' | 'enhanced',
  player: Vec2 = { x: 240, y: 380 },
): MirrorProgram {
  resetMirrorUid();
  const difficulty: Difficulty = tier === 'enhanced' ? 'hard' : 'normal';
  const delta = tier === 'enhanced' ? 30 : 42;
  const cloneCount: 1 | 2 = tier === 'enhanced' ? 2 : 1;
  const window = 450;
  const units: MirrorUnit[] = [];
  const bodyAngle = Math.atan2(player.y - MIRROR_BODY.y, player.x - MIRROR_BODY.x);

  if (pattern === 'B4') {
    // B4는 본체 1회 공격이다(복제 없음). 2구간 시차는 makeB4가 갖는다.
    units.push(makeB4(0, difficulty, 0));
  } else if (pattern === 'B1') {
    // 띠 위치는 엔진과 같은 함수로 계산한다(벽에서 클램프된다).
    const pos = mirrorB1BandPositions('h', player.y);
    units.push(makeB1('body', 0, difficulty, pos.body, 'h'));
    if (tier === 'enhanced') {
      units.push(makeB1('clone1', delta, difficulty, pos.cloneLeft, 'h'));
      units.push(makeB1('clone2', delta * 2, difficulty, pos.cloneRight, 'h'));
    } else {
      units.push(makeB1('clone1', delta, difficulty, pos.cloneLeft, 'h'));
    }
  } else if (pattern === 'B2') {
    units.push(makeB2('body', 0, difficulty, cloneCount, player, bodyAngle));
    units.push(makeB2('clone1', delta, difficulty, cloneCount, player, bodyAngle + MIRROR_B2_CLONE_ANGLE_DEG * (Math.PI / 180)));
    if (tier === 'enhanced') {
      units.push(makeB2('clone2', delta * 2, difficulty, cloneCount, player, bodyAngle - MIRROR_B2_CLONE_ANGLE_DEG * (Math.PI / 180)));
    }
  } else if (pattern === 'B3') {
    units.push(makeB3('body', 0, difficulty, { x: 240, y: 260 }, 0, delta));
    units.push(makeB3('clone1', delta, difficulty, { x: 110, y: 260 }, 0, delta));
    if (tier === 'enhanced') units.push(makeB3('clone2', delta * 2, difficulty, { x: 370, y: 260 }, 0, delta));
  } else {
    units.push(makeB5('body', 0, difficulty, cloneCount, bodyAngle));
    units.push(makeB5('clone1', delta, difficulty, cloneCount, bodyAngle + MIRROR_B5_CLONE_ANGLE_DEG * (Math.PI / 180)));
    if (tier === 'enhanced') {
      units.push(makeB5('clone2', delta * 2, difficulty, cloneCount, bodyAngle - MIRROR_B5_CLONE_ANGLE_DEG * (Math.PI / 180)));
    }
  }

  units.sort((a, b) => a.warnStart - b.warnStart || a.uid - b.uid);
  return {
    difficulty,
    stage: 1,
    cycle: 1,
    delta,
    cloneCount,
    window,
    warnDeadline: window - 90,
    counter: MIRROR_COUNTER[difficulty],
    reversed: false,
    units,
  };
}
