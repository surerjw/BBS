import type { AttackKind, BossId, Difficulty } from './types';
import type { GearAttackKind, PracticeTier } from './gearKnight';
import type { VoidPattern } from './voidBoss';
import type { MirrorAttackId } from './mirrorBoss';

export type { BossId };

/**
 * 실행 모드. 난이도(`difficulty`)와 분리한다.
 * - normal: easy/normal/hard — 4단계 + 반격 4회 → 승리
 * - impossible: 불가능 — 4단계 + 최종 폭주 → 반격 4회 → 승리
 * - endless: 무한 — 생존 전용(크로노는 1~3단계 반격 유지), 승리 없음
 * - practice: 연습 — 패턴 1종 반복, 저장 없음
 */
export type RunMode = 'normal' | 'impossible' | 'endless' | 'practice';

export interface PracticeConfig {
  pattern: GearAttackKind | AttackKind | VoidPattern | MirrorAttackId;
  tier: PracticeTier;
  /** Mirror 전용 — 단계(1~4)·무한 사이클·반격 타이밍 연습 진입. */
  mirrorStage?: 1 | 2 | 3 | 4;
  mirrorCycle?: number;
  mirrorCounterOnly?: boolean;
  mirrorRampage?: boolean;
  /** CMD-20261225-054 — 크로노·기어 나이트·보이드 전용 반격 타이밍만 연습(270틱 창 반복). 연습 모드에서만 유효하다. */
  counterOnly?: boolean;
}

/**
 * 테스트 진입(플레이테스트 관찰 전용) 설정.
 *
 * 정식 기록·최고 기록·업적·해금·통계에 **절대 반영하지 않는다.**
 * - `gearknight-cycle`: Gear Knight 8·10·12사이클 관찰(`?playtest=8|10|12`)
 * - `void-rampage`: Void 최종 폭주만 관찰(`?playtest=rampage`)
 * - `mirror-rampage`: Mirror 불가능 최종 폭주만 관찰(`?playtest=mirror-rampage`)
 * URL 파싱은 `src/game/playtest.ts`가 맡고, 허용 목록 밖의 값은 `null`로 버린다.
 */
export type PlaytestConfig =
  | { kind: 'gearknight-cycle'; startCycle: 8 | 10 | 12 }
  | { kind: 'void-rampage' }
  | { kind: 'mirror-rampage' };

/** 타이틀 → 전투로 넘기는 단일 실행 기술서. `'infinite'` 문자열 캐스팅(B-07)을 없앤다. */
export interface BattleLaunch {
  bossId: BossId;
  mode: RunMode;
  difficulty: Difficulty;
  practice?: PracticeConfig;
  playtest?: PlaytestConfig;
}

export interface ModeRules {
  /** 반격(플레이어 공격) 턴이 있는가 */
  hasCounter: boolean;
  /** 승리가 가능한가 */
  canVictory: boolean;
  /** 생존 시간을 측정·표시하는가 */
  measuresSurvival: boolean;
  /** 런 종료 시 기록을 어디에 쓰는가 */
  recordTarget: 'battle' | 'best' | 'none';
}

export function modeRules(bossId: BossId, mode: RunMode): ModeRules {
  if (mode === 'endless') {
    return {
      hasCounter: bossId === 'chrono',
      canVictory: false,
      measuresSurvival: true,
      recordTarget: 'best',
    };
  }
  if (mode === 'practice') {
    return { hasCounter: false, canVictory: false, measuresSurvival: false, recordTarget: 'none' };
  }
  return { hasCounter: true, canVictory: true, measuresSurvival: false, recordTarget: 'battle' };
}

export const RUN_MODE_LABEL: Record<RunMode, string> = {
  normal: '일반',
  impossible: '불가능',
  endless: '무한',
  practice: '연습',
};

/** 타이틀 난이도 카드의 값. 모드 `endless`가 무한모드 카드다. */
export type DifficultyOption = Difficulty | 'impossible' | 'endless';

export function toLaunch(option: DifficultyOption, bossId: BossId): BattleLaunch {
  if (option === 'endless') return { bossId, mode: 'endless', difficulty: 'impossible' };
  if (option === 'impossible') return { bossId, mode: 'impossible', difficulty: 'impossible' };
  return { bossId, mode: 'normal', difficulty: option };
}

export function toOption(launch: BattleLaunch): DifficultyOption {
  if (launch.mode === 'endless') return 'endless';
  if (launch.mode === 'impossible') return 'impossible';
  return launch.difficulty;
}

/**
 * 시간 표기의 유일한 함수. 60초 미만은 `45초`, 이상은 `1:23`.
 * HUD·결과·기록이 모두 이 함수만 쓴다(내림/반올림 불일치 B-06 방지).
 */
export function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  if (totalSeconds < 60) return `${totalSeconds}초`;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/**
 * 도달 지점 표기: `2사이클 3단계`(기어·보이드) / `2사이클 1단계`(크로노 신 기준) / `2사이클 4단계 · 구 기준`(크로노 구 기록).
 *
 * `reachVersion`
 * - 2: CMD-20261211-008 이후 사이클/단계 구조로 저장된 크로노 기록
 * - 1(기본): 그 이전의 `반복 N` 기록. 구 기록의 stage는 N≥2에서 항상 4다.
 */
export function formatReach(bossId: BossId, cycle: number, stage: number, reachVersion: 1 | 2 = 1): string {
  const safeCycle = Math.max(1, cycle);
  const safeStage = Math.max(1, Math.min(4, stage));
  if (bossId !== 'chrono') return `${safeCycle}사이클 ${safeStage}단계`;
  if (reachVersion === 2) return `${safeCycle}사이클 ${safeStage}단계`;
  return safeCycle === 1 ? `1사이클 ${safeStage}단계` : `${safeCycle}사이클 4단계 · 구 기준`;
}
