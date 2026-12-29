/**
 * CMD-20261225-048 — 연습모드 UI·문구 공용 모듈(PC-01·02·06).
 *
 * 타이틀 연습 선택 화면과 4보스 전투 화면이 같은 라벨·회피 안내·적용 기본형/강화형 정보를
 * 쓰도록 한 곳에 모은다. 전투 엔진(공격 수치·시간표·판정·기록)에는 의존하지 않는다 —
 * 타이틀 번들에 전투 모듈이 딸려오지 않도록 가벼운 메타데이터(`mirrorTitleMeta`)와 타입만 쓴다.
 *
 * 각 함수가 반환하는 문구는 실제 최신 소스의 동작을 근거로 한다(요약·상세는
 * `docs/PRACTICE_MODE_UX_CMD048_20261229.md`·`scripts/practiceUxCmd048Qa.mjs` 참고).
 */
import type { BossId, AttackKind } from './types';
import type { GearAttackKind } from './gearKnight';
import type { VoidPattern } from './voidBoss';
import { MIRROR_ATTACK_LABEL, MIRROR_PRACTICE_PATTERNS, type MirrorAttackId } from './mirrorTitleMeta';

export type PracticeTier = 'basic' | 'enhanced';
export type PracticePatternId = GearAttackKind | AttackKind | VoidPattern | MirrorAttackId;

export interface PracticePatternOption {
  value: PracticePatternId;
  label: string;
  desc: string;
  /** 선택한 패턴의 짧은 회피 안내(PC-01). 한 화면에서 선택한 패턴 1개만 표시한다. */
  guide: string;
}

const MIRROR_GUIDE: Record<MirrorAttackId, string> = {
  C1: '본체가 먼저 원형 탄막을 퍼뜨리고 분신이 시간차를 두고 같은 공격을 쏘니, 두 링의 빈 각도를 함께 보고 빠지세요.',
  G1: '본체의 가로·세로 검격 띠를 분신이 같은 자리에서 뒤따라 발사하니, 예고선이 사라진 뒤에도 한 번 더 들어오는 띠를 피하세요.',
  V1: '본체 특이점이 대각선 네 통로를 남기고 터진 뒤 분신 특이점이 뒤이어 폭발하니, 두 통로를 함께 확인해 빠져나가세요.',
  M1: '화면이 위아래로 나뉘고 반대편 균열이 위아래 반전되어 내 쪽에 예고되니, 점선 예고를 피해 균열이 없는 곳으로 이동하세요.',
};

/**
 * 연습 선택 화면의 보스별 패턴 목록 — 라벨·설명·회피 안내의 단일 출처.
 * 라벨·설명은 기존 타이틀 문구를 그대로 보존하고, 회피 안내만 이번 CMD에서 추가했다.
 */
export const PRACTICE_PATTERNS: Record<BossId, PracticePatternOption[]> = {
  chrono: [
    {
      value: 'hands',
      label: '시곗바늘',
      desc: '양쪽에서 날아오는 시계 탄환',
      guide: '좌우 양옆에서 수평으로 날아오니, 화면 가장자리보다 안쪽에서 탄환이 비어 보이는 높이를 찾아 위아래로 피하세요.',
    },
    {
      value: 'radial',
      label: '방사형 탄막',
      desc: '크로노를 중심으로 퍼지는 탄환',
      guide: '보스 위쪽에서 사방으로 곧게 퍼지니, 보스와 거리를 두고 탄환 사이의 빈 각도로 빠져나가세요.',
    },
    {
      value: 'hourglass',
      label: '모래시계',
      desc: '방향이 바뀌는 모래 탄환',
      guide: '위·아래에서 날아든 모래 탄환이 반대편 끝에서 한 번 되돌아오니, 반사된 경로까지 보고 빈 세로 줄을 고르세요.',
    },
    {
      value: 'blades',
      label: '검격 레이저',
      desc: '경고선 이후 이어지는 레이저',
      guide: '가로 또는 세로 경고선이 뜬 띠로 레이저가 지나가니, 선과 수직인 방향으로 띠 밖까지 빠져나가세요.',
    },
  ],
  gearknight: [
    {
      value: 'throw',
      label: '기어 던지기',
      desc: '던지고 되돌아오는 기어',
      guide: '보스가 조준해 던진 기어는 화면 끝까지 갔다가 같은 길로 되돌아오니, 나아가고 돌아오는 궤적 모두에서 옆으로 빠지세요.',
    },
    {
      value: 'slash',
      label: '검격',
      desc: '순서대로 이어지는 검격',
      guide: '가로 또는 세로로 경고선이 순서대로 켜지고 그 자리에 검격이 들어오니, 띠 사이의 빈 공간으로 미리 이동하세요.',
    },
    {
      value: 'rotor',
      label: '회전기어',
      desc: '회전하며 이동하는 거대 기어',
      guide: '회전하며 가로질러 오는 기어는 이빨 없는 통로가 지나갈 때를 노려 통과하거나, 기어 안쪽 빈 공간으로 들어가 피하세요.',
    },
    {
      value: 'chain',
      label: '기어 톱니',
      desc: '연쇄적으로 발동하는 기어',
      guide: '톱니 기어가 순서대로 움직이며 그 자리에서 사방으로 탄환을 뿌리니, 다음에 발동할 기어와 탄환 사이 빈 곳으로 피하세요.',
    },
  ],
  void: [
    {
      value: 'collapse',
      label: '특이점 붕괴',
      desc: '수축하는 링과 4방향 충격파',
      guide: '중심이 오므라든 뒤 대각선 네 방향 통로만 남기고 폭발하니, 수축하는 동안 통로 방향으로 빠져나가세요.',
    },
    {
      value: 'flip',
      label: '중력 반전',
      desc: '방향이 뒤집히는 중력장',
      guide: '화살표로 예고된 방향으로 강하게 밀려나니, 반대 방향으로 이동해 자리를 버티세요.',
    },
    {
      value: 'orbit',
      label: '궤도 탄막',
      desc: '특이점을 돌다 풀려나는 탄환',
      guide: '움직이는 특이점 둘레를 돌던 탄환이 접선 방향으로 풀려나가니, 궤도 바깥으로 빠져나가 빈 곳을 찾으세요.',
    },
    {
      value: 'compress',
      label: '공간 압축',
      desc: '좁아지는 안전 영역',
      guide: '화면 중앙의 안전 영역이 좁아지니, 벽이 다가오기 전에 중앙 안쪽으로 모여 머무르세요.',
    },
  ],
  mirror: MIRROR_PRACTICE_PATTERNS.map((id) => ({
    value: id,
    label: MIRROR_ATTACK_LABEL[id].name,
    desc: MIRROR_ATTACK_LABEL[id].desc,
    guide: MIRROR_GUIDE[id],
  })),
};

export function practicePatternOption(
  boss: BossId,
  pattern: PracticePatternId | undefined | null,
): PracticePatternOption | undefined {
  if (!pattern) return undefined;
  return PRACTICE_PATTERNS[boss].find((option) => option.value === pattern);
}

export function practicePatternLabel(boss: BossId, pattern: PracticePatternId | undefined | null): string {
  return practicePatternOption(boss, pattern)?.label ?? '';
}

export function practiceGuideText(boss: BossId, pattern: PracticePatternId | undefined | null): string {
  return practicePatternOption(boss, pattern)?.guide ?? '';
}

/**
 * 연습 선택·전투 화면이 함께 쓰는 설정 요약.
 * `mirror*` 값은 미러 전용이며, 미러가 아니면 비워 둔다.
 */
export interface PracticeUiConfig {
  bossId: BossId;
  pattern: PracticePatternId;
  tier: PracticeTier;
  mirrorStage?: number;
  mirrorCycle?: number;
  mirrorCounterOnly?: boolean;
  mirrorRampage?: boolean;
  /** CMD-20261225-054 — 크로노·기어 나이트·보이드 전용 반격 타이밍만 연습(미러는 `mirrorCounterOnly`를 쓴다). */
  counterOnly?: boolean;
}

/** CMD-20261225-054 — 3보스 반격 타이밍만 연습 선택 토글 문구(선택 화면·QA 단일 출처). */
export const COUNTER_PRACTICE_TOGGLE_LABEL = '반격 타이밍만 연습';

/** 3보스 반격 타이밍 전용 연습인가(미러는 기존 `mirrorCounterOnly` 경로를 그대로 쓴다). */
export function isCounterOnlyPracticeUi(config: PracticeUiConfig): boolean {
  return config.bossId !== 'mirror' && config.counterOnly === true;
}

/** 미러 연습 진입 종류 — `mirrorBattleFlow.mirrorPracticeKind`와 같은 우선순위(반격 > 폭주 > 사이클 > 단계 > 패턴). */
export type MirrorPracticeKind = 'counter' | 'rampage' | 'cycle' | 'stage' | 'pattern';

export function mirrorPracticeKindFrom(
  config: Pick<PracticeUiConfig, 'mirrorStage' | 'mirrorCycle' | 'mirrorCounterOnly' | 'mirrorRampage'>,
): MirrorPracticeKind {
  if (config.mirrorCounterOnly) return 'counter';
  if (config.mirrorRampage) return 'rampage';
  if (config.mirrorCycle) return 'cycle';
  if (config.mirrorStage) return 'stage';
  return 'pattern';
}

export function mirrorPracticeModeLabelFrom(config: PracticeUiConfig): string {
  const kind = mirrorPracticeKindFrom(config);
  if (kind === 'counter') return '반격 타이밍';
  if (kind === 'rampage') return '최종 폭주';
  if (kind === 'cycle') return `무한 ${config.mirrorCycle}사이클`;
  if (kind === 'stage') return `${config.mirrorStage}단계`;
  return MIRROR_ATTACK_LABEL[config.pattern as MirrorAttackId]?.name ?? '';
}

/** 화면에서 실행 중인 연습을 한눈에 나타내는 짧은 이름(패턴 이름 또는 미러 단계·사이클·특수 모드·반격 타이밍). */
export function practicePrimaryLabel(config: PracticeUiConfig): string {
  if (config.bossId === 'mirror') return mirrorPracticeModeLabelFrom(config);
  if (isCounterOnlyPracticeUi(config)) return '반격 타이밍';
  return practicePatternLabel(config.bossId, config.pattern);
}

/**
 * 선택한 기본형/강화형이 실제 실행에 영향을 주는지(소스·엔진 실측 근거).
 * - 크로노: 강화형 = hard 수치. 단 검격 레이저(blades)는 현재 연습 난이도(1단계 고정)에서
 *   normal·hard 산출이 동일하다(실측: `practiceUxCmd048Engine.mjs` digest).
 * - 기어 나이트: 강화 플래그가 throw·slash에만 적용된다(rotor·chain은 차이 없음).
 * - 보이드: 강화형 수치(bulletBonus 4·speedScale 1.06·cadenceScale 0.88)가 붕괴·반전·궤도에 적용된다.
 *   단 공간 압축(compress)은 탄환을 쓰지 않고, 재발동 게이트가 phase=idle일 때만 통과해 실제
 *   재발동 간격이 쿨다운(cadenceScale)과 무관하게 450f로 같다(수축 깊이·판정·중력도 동일 ·
 *   CMD-20261225-051 P3 동일 시드 전 주기 실측).
 * - 미러: 패턴·단계 연습에만 적용된다(무한 사이클·반격 타이밍·최종 폭주는 미적용).
 */
export function practiceTierApplies(config: PracticeUiConfig): boolean {
  if (config.bossId === 'mirror') {
    const kind = mirrorPracticeKindFrom(config);
    return kind === 'pattern' || kind === 'stage';
  }
  // CMD-20261225-054: 반격 타이밍 전용 연습은 공격 패턴을 쓰지 않으므로 기본형/강화형이 적용되지 않는다.
  if (config.counterOnly) return false;
  if (config.bossId === 'chrono') return config.pattern !== 'blades';
  if (config.bossId === 'gearknight') return config.pattern === 'throw' || config.pattern === 'slash';
  return config.pattern !== 'compress';
}

/** 전투 HUD·선택 화면에 표시할 실제 적용 기본형/강화형 문구. 미적용 경로는 적용되지 않는다고 적는다. */
export function practiceTierStatusLabel(config: PracticeUiConfig): string {
  if (practiceTierApplies(config)) return config.tier === 'enhanced' ? '강화형' : '기본형';
  return config.tier === 'enhanced' ? '강화형 미적용(기본형과 동일)' : '기본형(강화형과 동일)';
}

/** 선택 화면의 강화형 실제 차이 안내(PC-06) — 새로운 강화 공격 없이 현재 소스 기준 사실만 적는다. */
export function practiceTierNote(config: PracticeUiConfig): string {
  if (isCounterOnlyPracticeUi(config)) return '기본형/강화형 미적용';
  if (config.bossId === 'chrono') {
    if (config.pattern === 'blades') return '검격 레이저는 기본형과 강화형의 실제 차이가 없습니다.';
    return '강화형은 어려움 난이도 수치(속도·탄 구성)로 연습합니다.';
  }
  if (config.bossId === 'gearknight') {
    // CMD-20261225-049 보완: 강화형 투척은 48f(0.8초) 뒤 교차 방향 1회 추가 후 180f(3초) 주기로 반복한다.
    if (config.pattern === 'throw') return '강화형은 첫 투척 0.8초 후 교차 방향으로 기어를 한 번 더 던지며, 이 공격을 3초 주기로 반복합니다.';
    if (config.pattern === 'slash') return '강화형은 3연격 뒤 방향을 바꿔 3연격을 한 번 더 발사합니다.';
    if (config.pattern === 'rotor') return '회전기어는 기본형과 강화형의 실제 차이가 없습니다.';
    return '기어 톱니는 기본형과 강화형의 실제 차이가 없습니다.';
  }
  if (config.bossId === 'void') {
    // CMD-20261225-049 보완: 공통 강화 설정(modsFor: 탄환 +4·속도 ×1.06·주기 ×0.88)과
    // 패턴별 실제 효과를 구분한다. voidBoss.ts 실측 기준.
    if (config.pattern === 'collapse') {
      return '공통 강화 설정은 탄환 수 +4 · 속도 ×1.06 · 주기 ×0.88이며, 특이점 붕괴에는 폭발 탄환 +4 · 폭발 속도 ×1.06 · 재발동 주기 ×0.88이 적용됩니다.';
    }
    if (config.pattern === 'flip') {
      return '공통 강화 설정은 탄환 수 +4 · 속도 ×1.06 · 주기 ×0.88이며, 중력 반전에는 재발동 주기 ×0.88만 적용됩니다(중력 세기·지속 시간은 그대로).';
    }
    if (config.pattern === 'orbit') {
      return '공통 강화 설정은 탄환 수 +4 · 속도 ×1.06 · 주기 ×0.88이며, 궤도 탄막에는 궤도탄 +4 · 궤도 2바퀴 회전 뒤 방출(기본형 1바퀴) · 방출 속도 ×1.06 · 재발동 주기 ×0.88이 적용됩니다.';
    }
    return '공간 압축은 기본형과 강화형의 실제 차이가 없습니다. 공통 강화 설정(탄환 +4·속도 ×1.06·주기 ×0.88) 중 이 패턴에 쓰이는 값이 없고, 수축 깊이·예고·수축·유지·확장·재발동 간격(450f)·중력·판정이 모두 같습니다.';
  }
  const kind = mirrorPracticeKindFrom(config);
  if (kind === 'pattern') {
    return '강화형은 어려움 수치 · 분신 2 · 복제 간격 30f로 연습합니다. 무한 사이클·반격 타이밍·최종 폭주 연습에는 적용되지 않습니다.';
  }
  if (kind === 'stage') {
    return '강화형은 어려움 난이도 수치로 해당 단계를 연습합니다. 무한 사이클·반격 타이밍·최종 폭주 연습에는 적용되지 않습니다.';
  }
  return '무한 사이클·반격 타이밍·최종 폭주 연습에는 기본형/강화형 선택이 적용되지 않습니다.';
}

/**
 * 미러 연습 선택 상태 — 화면의 13개 버튼(단계 5 · 무한 사이클 6 · 반격 타이밍 · 최종 폭주)과
 * 실제 실행 모드의 단일 출처. CMD-20261225-049 DEF-01: 한 번에 하나의 실행 모드만 활성화한다.
 */
export interface MirrorPracticeSelection {
  stage: 0 | 1 | 2 | 3 | 4;
  cycle: number;
  counterOnly: boolean;
  rampage: boolean;
}

/** 아무 추가 모드도 고르지 않은 단일 패턴 모드. */
export const MIRROR_PRACTICE_SELECTION_NONE: MirrorPracticeSelection = Object.freeze({
  stage: 0,
  cycle: 0,
  counterOnly: false,
  rampage: false,
});

export type MirrorPracticeSelectionAction =
  | { kind: 'stage'; stage: 0 | 1 | 2 | 3 | 4 }
  | { kind: 'cycle'; cycle: number }
  | { kind: 'counter' }
  | { kind: 'rampage' }
  /** CMD-20261225-051 PC-04 — '패턴 선택으로' 복귀 시 직전 미러 선택값 복원(단일 전이 경로 유지). */
  | { kind: 'restore'; selection: MirrorPracticeSelection };

/** 미러 연습 설정값(진입 launch·복귀 상태)을 단일 선택 상태로 변환한다(순수 함수). */
export function mirrorPracticeSelectionFrom(
  config: Pick<PracticeUiConfig, 'mirrorStage' | 'mirrorCycle' | 'mirrorCounterOnly' | 'mirrorRampage'>,
): MirrorPracticeSelection {
  const stage = Math.min(4, Math.max(0, Math.floor(config.mirrorStage ?? 0)));
  return {
    stage: stage as 0 | 1 | 2 | 3 | 4,
    cycle: Math.max(0, Math.floor(config.mirrorCycle ?? 0)),
    counterOnly: Boolean(config.mirrorCounterOnly),
    rampage: Boolean(config.mirrorRampage),
  };
}

/**
 * 미러 연습 선택 전이(순수 함수).
 * - 단계 N(1~4): 단계 연습만 활성화(다른 선택 해제).
 * - 패턴만(0): 단일 패턴 모드로 복귀(모든 추가 선택 해제).
 * - N사이클(N>0): 무한 사이클 연습만 활성화(다른 선택 해제).
 * - 없음(0): 무한 사이클 해제 — 사이클이 켜져 있으면 단일 패턴으로 복귀, 아니면 다른 선택을 건드리지 않는다.
 * - 반격 타이밍/최종 폭주: 토글 — 켜면 다른 선택 해제, 다시 누르면 단일 패턴으로 복귀.
 */
export function nextMirrorPracticeSelection(
  current: MirrorPracticeSelection,
  action: MirrorPracticeSelectionAction,
): MirrorPracticeSelection {
  if (action.kind === 'restore') return { ...action.selection };
  if (action.kind === 'stage') {
    if (action.stage === 0) return { ...MIRROR_PRACTICE_SELECTION_NONE };
    return { stage: action.stage, cycle: 0, counterOnly: false, rampage: false };
  }
  if (action.kind === 'cycle') {
    if (action.cycle === 0) return current.cycle !== 0 ? { ...MIRROR_PRACTICE_SELECTION_NONE } : current;
    return { stage: 0, cycle: action.cycle, counterOnly: false, rampage: false };
  }
  if (action.kind === 'counter') {
    return current.counterOnly
      ? { ...MIRROR_PRACTICE_SELECTION_NONE }
      : { stage: 0, cycle: 0, counterOnly: true, rampage: false };
  }
  return current.rampage
    ? { ...MIRROR_PRACTICE_SELECTION_NONE }
    : { stage: 0, cycle: 0, counterOnly: false, rampage: true };
}

export type MirrorPracticeOption =
  | { group: 'stage'; stage: 0 | 1 | 2 | 3 | 4 }
  | { group: 'cycle'; cycle: number }
  | { group: 'counter' }
  | { group: 'rampage' };

function mirrorSelectionKind(state: MirrorPracticeSelection): MirrorPracticeKind {
  return mirrorPracticeKindFrom({
    mirrorStage: state.stage !== 0 ? state.stage : undefined,
    mirrorCycle: state.cycle !== 0 ? state.cycle : undefined,
    mirrorCounterOnly: state.counterOnly || undefined,
    mirrorRampage: state.rampage || undefined,
  });
}

/**
 * 미러 연습 옵션 버튼의 aria-pressed 값(단일 출처).
 * 현재 실행 모드를 나타내는 버튼 정확히 하나만 true 가 된다(없음 버튼은 해제 동작이라 항상 false).
 */
export function mirrorPracticeOptionPressed(state: MirrorPracticeSelection, option: MirrorPracticeOption): boolean {
  const kind = mirrorSelectionKind(state);
  if (option.group === 'stage') {
    if (option.stage === 0) return kind === 'pattern';
    return kind === 'stage' && state.stage === option.stage;
  }
  if (option.group === 'cycle') {
    return option.cycle > 0 && kind === 'cycle' && state.cycle === option.cycle;
  }
  if (option.group === 'counter') return kind === 'counter';
  return kind === 'rampage';
}

/** 전투 헤더 우측 표기(연습 전용). 일반·불가능·무한 헤더는 각 컴포넌트의 기존 분기를 그대로 쓴다. */
export function practiceHeaderLabel(config: PracticeUiConfig): string {
  const primary = practicePrimaryLabel(config);
  return primary ? `연습 · ${primary}` : '연습';
}

/** 인트로 문구(연습 전용) — 실제 적용되지 않는 강화형을 적용된 것처럼 적지 않는다. */
export function practiceIntroText(config: PracticeUiConfig): string {
  const primary = practicePrimaryLabel(config);
  const tierStatus = practiceTierStatusLabel(config);
  if (isCounterOnlyPracticeUi(config)) {
    return '반격 타이밍 연습 — 270틱(4.5초) 창이 반복됩니다. 완벽 구간에서 공격하면 완벽한 반격!';
  }
  if (config.bossId === 'mirror') {
    return `${primary} 연습 — ${tierStatus} · 기록·업적·통계에 반영되지 않습니다. 패턴 다시·일시정지·+1f(프레임 관찰)를 쓸 수 있습니다.`;
  }
  if (practiceTierApplies(config)) {
    const tierWord = config.tier === 'enhanced' ? '강화형' : '기본형';
    return `연습모드 · ${primary} ${tierWord}만 반복합니다.`;
  }
  return `연습모드 · ${primary}만 반복합니다. 기본형과 강화형의 차이가 없습니다.`;
}
