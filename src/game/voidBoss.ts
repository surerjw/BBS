/**
 * Void 보스 — 중력·공간 코어 엔진 (V2-03 ~ V2-06).
 *
 * 크로노(시간)·기어 나이트(기계)와 달리 Void는 **아레나의 물리 자체를 바꾼다.**
 * 특이점(블랙홀)이 만드는 중력장이 플레이어 이동과 탄환 궤적에 동시에 작용하고,
 * 네 가지 고유 패턴(특이점 붕괴·중력 반전·궤도 탄막·공간 압축)이 그 장을 서로 다르게 사용한다.
 *
 * 공정성 원칙(승찬 확정 난이도 철학: 쉬움·보통=패턴 익히기, 어려움=연습, 불가능=도전):
 * - 중력의 최대 세기는 **플레이어 이동 속도(2.6px/frame)보다 항상 작다**(최대 1.2px/frame = 약 46%).
 *   그래서 어떤 상황에서도 입력만으로 특이점에서 멀어질 수 있다.
 * - 모든 피해 패턴은 예고 → 판정 순서를 지키고, 예고 도형과 판정 반경을 같게 둔다.
 * - 어려움까지 배운 패턴 구성이 불가능에서 다른 공격으로 바뀌지 않는다. 수치만 오른다.
 */

import { ARENA, type Difficulty } from './types';

export type VoidPattern = 'collapse' | 'flip' | 'orbit' | 'compress';

export type VoidEvent =
  | 'collapseCharge'
  | 'collapseBlast'
  | 'flipWarn'
  | 'flipStart'
  | 'orbitWarn'
  | 'orbitWave'
  | 'compressStart'
  | 'compressEnd'
  | 'pullLoop';

/** 정리된 궤도 파동의 시각 잔상(피해 판정 없음). */
export interface VoidDissolve {
  x: number;
  y: number;
  r: number;
  life: number;
}

export interface VoidOrbitCore {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  radius: number;
}

export interface VoidBullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  kind: 'wave' | 'shard' | 'orbital';
  damage: 1 | 2;
  /** 중력장에 휘는 정도(0이면 영향 없음) */
  gravity: number;
  /** 궤도 탄환: 공유 코어 주위를 돈 뒤 접선으로 풀려난다. */
  orbit?: {
    core: VoidOrbitCore;
    radius: number;
    angle: number;
    spin: number;
    /** 남은 회전 라디안 */
    left: number;
    release: number;
    /** 파동 소속 번호(동시 파동 상한에서 가장 오래된 파동을 정리하는 데 쓴다). */
    wave?: number;
  };
  seed: number;
}

export interface VoidCollapse {
  phase: 'idle' | 'charge' | 'blast';
  x: number;
  y: number;
  charge: number;
  blastTimer: number;
  radius: number;
  gaps: number[];
  /** 예고 링이 줄어들 시작 반경 */
  startRadius: number;
}

export interface VoidFlip {
  phase: 'idle' | 'warn' | 'active';
  /** 단위 벡터: 밀어내는 방향 */
  dirX: number;
  dirY: number;
  timer: number;
}

export interface VoidCompress {
  phase: 'idle' | 'warn' | 'shrink' | 'hold' | 'expand';
  t: number;
  depth: number;
  /** 안전 영역(중앙 기준 반폭/반높이) */
  halfW: number;
  halfH: number;
  baseHalfW: number;
  baseHalfH: number;
  /** 영역 밖에 있던 프레임 */
  outTimer: number;
}

export interface VoidMods {
  /** 흡인 세기 배율(1 = 난이도 기본) */
  pullScale?: number;
  /** 탄환 수 보정 */
  bulletBonus?: number;
  /** 탄환 속도 배율 */
  speedScale?: number;
  /** 압축 깊이(0~0.7) */
  compressDepth?: number;
  /** 패턴 간격 배율(작을수록 자주) */
  cadenceScale?: number;
}

export interface VoidEngine {
  tick: number;
  bullets: VoidBullet[];
  core: { x: number; y: number };
  patterns: VoidPattern[];
  collapse: VoidCollapse;
  flip: VoidFlip;
  orbit: {
    core: VoidOrbitCore | null;
    waveTimer: number;
    /** 파동 생성 예고 남은 프레임(0이면 예고 없음). */
    warnTimer: number;
    /** 예고 중인 파동이 만들 탄환 수. */
    pending: number;
    /** 예고 중인 파동의 회전 속도 크기(부호는 홀짝으로 갈린다). */
    pendingSpin: number;
    /** 예고를 건 프레임의 tick(같은 프레임에 카운터를 깎지 않아 예고가 항상 30f 보인다). */
    warnSetTick: number;
    /** 다음 파동 번호. */
    nextWave: number;
    /** 지금 살아 있는 파동 번호(생성 순서). */
    activeWaves: number[];
    /** 정리된 파동의 잔상. */
    dissolve: VoidDissolve[];
  };
  compress: VoidCompress;
  mods: VoidMods;
  /** 패턴별 다음 발동까지 남은 프레임 */
  timers: Record<VoidPattern, number>;
}

/** 난이도별 기본 수치. 모두 "플레이어가 반드시 피할 수 있는" 상한 안에서 정했다. */
export function voidBase(difficulty: Difficulty): Required<VoidMods> & { pullMax: number } {
  switch (difficulty) {
    case 'easy':
      return { pullScale: 0.62, bulletBonus: 0, speedScale: 0.86, compressDepth: 0.3, cadenceScale: 1.25, pullMax: 0.6 };
    case 'hard':
      return { pullScale: 1.05, bulletBonus: 6, speedScale: 1.1, compressDepth: 0.46, cadenceScale: 0.92, pullMax: 0.9 };
    case 'impossible':
      return { pullScale: 1.2, bulletBonus: 10, speedScale: 1.18, compressDepth: 0.54, cadenceScale: 0.84, pullMax: 1.05 };
    default:
      return { pullScale: 0.85, bulletBonus: 3, speedScale: 1, compressDepth: 0.38, cadenceScale: 1, pullMax: 0.75 };
  }
}

/** 최후의 안전장치: 어떤 배율에서도 중력 최대치는 플레이어 속도의 46%를 넘지 않는다. */
export const VOID_PULL_CAP = 1.2;

/**
 * 특이점 붕괴 안전 통로의 반각(도).
 * 탄환 생성 제외(`blastWave`)와 예고 렌더(`drawVoidCollapse`)가 **반드시 같은 값**을 써야 한다.
 * 두 값이 어긋나면 화면에 안전하다고 그려진 구간에 탄환이 생길 수 있다(CMD-20261211-013).
 * 값을 바꾸는 것은 실제 안전 폭을 바꾸는 밸런스 변경이므로 사용자 승인 없이 바꾸지 않는다.
 */
export const COLLAPSE_GAP_HALF_DEG = 15;
export const COLLAPSE_GAP_HALF_RAD = (COLLAPSE_GAP_HALF_DEG * Math.PI) / 180;

/**
 * 특이점 붕괴의 차지 시간(프레임). 예고 링이 줄어드는 2초이며 게임 시작 시 `charge`에 들어간다.
 * 폭주 구간에서도 이 값은 줄이지 않는다(예고·반응 시간 보존).
 */
export const VOID_COLLAPSE_CHARGE_FRAMES = 120;

/**
 * 붕괴 재발동 간격의 하한(프레임). **차지(120f)보다 반드시 길어야 한다.**
 *
 * 재발동 간격은 `round(230 × cadenceScale)`이다. 폭주 1·4·5구간은 `cadenceScale`이 0.55/0.55/0.5라
 * 106·106·97f로 줄어들어 **차지가 끝나기 전에 같은 패턴이 다시 시작**했고, `collapseBlast`가
 * 한 번도 나지 않았다(폭주 5구간 "마지막 붕괴"에 공격이 0발, Beta 4.2.5 하네스 실측).
 * 실측 프레임 순서(`maintainPatterns` → `stepVoid`)에서 차지는 차지 시작 프레임을 0으로 두고
 * **119프레임째에 폭발**하고, 재발동은 `간격`번째 프레임에 일어난다. 간격 121f면 폭발 뒤
 * 2프레임 뒤에 다음 차지가 시작되므로, 폭발이 리셋되지 않는다(간격 120f는 첫 폭발 직후 재시작).
 * 불가능 1~4단계(178~193f)·무한모드(164~193f)·보통(230f)·어려움(212f)·쉬움(288f)은
 * 모두 하한보다 길어 이 보정의 영향을 받지 않는다.
 */
export const VOID_COLLAPSE_MIN_INTERVAL_FRAMES = VOID_COLLAPSE_CHARGE_FRAMES + 1;

/**
 * 특이점 붕괴 차지 링 페이드 (연출 전용).
 *
 * 폭주 1·5구간은 차지(120f)가 끝나기 전에 구간이 끝나 링이 99%까지 닫힌 채 폭발 없이
 * 사라진다(CMD-027 V-4, CMD-028). 구간 전환·턴 종료로 엔진이 새로 만들어지는 순간,
 * 마지막 차지 링을 `VOID_COLLAPSE_FADE_FRAMES` 동안 알파 감쇠로 지워 시각적 허점을 없앤다.
 *
 * **렌더 전용**이다. 판정·탄환 생성·타이머·안전 통로 각도·수치를 바꾸지 않는다.
 * 이 값은 엔진(`stepVoid`)이 읽지 않고 draw 단계에서만 줄어든다.
 */
export const VOID_COLLAPSE_FADE_FRAMES = 12;

export interface VoidCollapseFade {
  x: number;
  y: number;
  radius: number;
  gaps: number[];
  /** 남은 프레임. 그리기 단계에서만 줄어든다. */
  timer: number;
}

/** 차지 중인 링을 페이드용으로 스냅숏한다. 차지 중이 아니면 `null`(기존과 동일). */
export function snapshotVoidCollapseCharge(engine: VoidEngine): VoidCollapseFade | null {
  const c = engine.collapse;
  if (c.phase !== 'charge') return null;
  const progress = 1 - Math.max(0, c.charge) / VOID_COLLAPSE_CHARGE_FRAMES;
  return {
    x: c.x,
    y: c.y,
    radius: c.startRadius - (c.startRadius - 42) * progress,
    gaps: [...c.gaps],
    timer: VOID_COLLAPSE_FADE_FRAMES,
  };
}

/**
 * 새 전환이 페이드를 덮어쓸지 결정한다.
 * - 새 엔진이 차지 중이면 그 링으로 교체(타이머 12f 새로 시작).
 * - 차지가 아니면 **진행 중인 페이드를 유지**한다(중간에 지워져 하드컷이 되는 것을 막는다).
 * 렌더 전용 상태만 다루며 판정·타이머·탄환과 무관하다.
 */
export function nextCollapseFade(
  current: VoidCollapseFade | null,
  engine: VoidEngine,
): VoidCollapseFade | null {
  return snapshotVoidCollapseCharge(engine) ?? current;
}

/**
 * 공간 압축 한 번의 길이(프레임).
 * **예고 30**(0.5초) + 수축 192(3.2초) + 유지 120(2.0초) + 확장 72(1.2초) = 414f(6.9초).
 *
 * 예고(`warn`)는 Beta 4.2.5에서 추가한 단계다(F-4). 예고 동안 `halfW`는 240px 그대로이고
 * 압축 피해(영역 밖 판정)·벽 이동이 없으며, 예고가 끝난 다음 프레임부터 기존 수축이 시작된다.
 * 재발동 게이트(`voidPatternDue`)는 phase가 idle일 때만 통과하므로 예고 중 재발동은 없다.
 */
export const VOID_COMPRESS_WARN_FRAMES = 30;
export const VOID_COMPRESS_SHRINK_FRAMES = 192;
export const VOID_COMPRESS_HOLD_FRAMES = 120;
export const VOID_COMPRESS_EXPAND_FRAMES = 72;
export const VOID_COMPRESS_PATTERN_FRAMES =
  VOID_COMPRESS_WARN_FRAMES + VOID_COMPRESS_SHRINK_FRAMES + VOID_COMPRESS_HOLD_FRAMES + VOID_COMPRESS_EXPAND_FRAMES;

/**
 * 압축 종료 후 휴지 36f(0.6초).
 * 재발동 쿨다운 `420 × cadence`는 4단계(0.92)·불가능(0.84)·폭주(0.7)에서 247~353f까지 짧아지므로,
 * 쿨다운만으로는 패턴 길이(414f)를 채우지 못한다. 휴지는 게이트와 함께 주기를 만든다.
 * 예고 30f가 늘어난 만큼 재발동 주기는 414 + 36 = **450f(7.5초)**다(Beta 4.2.5).
 */
export const VOID_COMPRESS_REST_FRAMES = 36;
export const VOID_COMPRESS_CYCLE_FRAMES = VOID_COMPRESS_PATTERN_FRAMES + VOID_COMPRESS_REST_FRAMES;

/**
 * 무한모드 사이클 진행도. 1사이클 0 → 12사이클 1, 13사이클 이후는 1(12사이클 수치 재사용).
 * 표(1~12)와 13+ 상한 재사용 규칙을 한 곳에서 정의한다(CMD-20261211-012).
 */
export function voidCycleProgress(cycle: number): number {
  return Math.min(1, Math.max(0, (cycle - 1) / 11));
}

/**
 * 무한모드에서 실제로 적용되는 흡인 최대치(px/frame).
 * 1사이클 = 불가능 기본값 1.05 → 12사이클 = VOID_PULL_CAP 1.20, 13사이클 이후는 1.20 재사용.
 * 예전 표는 1.0→1.06 배율이라 1사이클부터 1.26(→상한 1.2)에 붙어 곡선이 사라졌다.
 */
export function voidEndlessPullMax(cycle: number): number {
  const s = voidCycleProgress(cycle);
  return Math.min(VOID_PULL_CAP, voidBase('impossible').pullMax * (1 + s / 7));
}

/**
 * 무한모드 압축 깊이 가산값(`VoidMods.compressDepth`).
 * 12사이클 1단계에서 정확히 상한(0.6)에 닿도록 역산한 계수다.
 * k = 0.6 / 1.03 - 0.54 ≈ 0.0425 (1단계 배율 1.03 기준).
 * 4단계는 단계 배율(×1.12) 때문에 모든 사이클에서 이미 0.6 상한이다(문서 참고).
 */
export const VOID_COMPRESS_RAMP = 0.6 / 1.03 - 0.54;
export function voidEndlessCompressDepth(cycle: number): number {
  return VOID_COMPRESS_RAMP * voidCycleProgress(cycle);
}

/** 궤도 코어가 벽에서 반사되는 경계 여백(px). 코어 반경 76px 링이 화면 밖으로 나가지 않는 값. */
export const VOID_ORBIT_MARGIN = 60;

/**
 * 궤도 파동 생성 **예고**(프레임). 공간 압축 F-4·Mirror W-2와 같은 **30f(0.5초)** 기준이다
 * (CMD-20261211-026, GPT 승인). 예전에는 파동이 예고 없이 한 프레임에 생성되어
 * 링 위에 서 있던 플레이어가 반응 프레임 0으로 맞았다(3파동째 링 점유율 100%).
 * 예고 도형은 **실제 생성 위치와 동일**해야 하므로, 렌더는 `predictOrbitWave()`로
 * 예고가 끝나는 프레임의 코어 위치·탄환 좌표를 그대로 미리 그린다.
 */
export const VOID_ORBIT_WARN_FRAMES = 30;

/**
 * 동시에 살아 있는 궤도 파동 상한. 4번째 파동이 생기면 **가장 오래된 파동의 궤도탄**을 정리한다
 * (CMD-20261211-026, GPT 조건부 승인 — "모두 지우는 방식은 채택하지 않는다").
 * 이전에는 파동이 무한히 누적되어 3파동 66발·폭주 2구간 5파동 140발로 링이 100% 막혔다.
 */
export const VOID_ORBIT_MAX_WAVES = 3;

/** 정리된 파동의 잔상 유지 프레임(피해 판정 없음 — 사라지는 순간의 시각적 혼란만 줄인다). */
export const VOID_ORBIT_DISSOLVE_FRAMES = 12;

export function createVoidEngine(): VoidEngine {
  return {
    tick: 0,
    bullets: [],
    core: { x: ARENA.w / 2, y: 128 },
    patterns: [],
    collapse: {
      phase: 'idle',
      x: ARENA.w / 2,
      y: 128,
      charge: 0,
      blastTimer: 0,
      radius: 0,
      gaps: [Math.PI / 4, (Math.PI * 3) / 4, (Math.PI * 5) / 4, (Math.PI * 7) / 4],
      startRadius: 170,
    },
    flip: { phase: 'idle', dirX: 0, dirY: 0, timer: 0 },
    orbit: { core: null, waveTimer: 0, warnTimer: 0, pending: 0, pendingSpin: 0, warnSetTick: -1, nextWave: 0, activeWaves: [], dissolve: [] },
    compress: { phase: 'idle', t: 0, depth: 0, halfW: ARENA.w / 2, halfH: ARENA.h / 2, baseHalfW: ARENA.w / 2, baseHalfH: ARENA.h / 2, outTimer: 0 },
    mods: {},
    timers: { collapse: 0, flip: 0, orbit: 0, compress: 0 },
  };
}

/**
 * 1~4단계 패턴 구성. 단계가 올라도 새 공격 종류가 아니라 조합만 늘어난다.
 * 13사이클 이후(무한모드)에는 수치를 더 올리지 않고 **조합을 회전**시켜 장기 생존에 변화를 준다(GPT 검토 반영).
 */
export function voidStagePatterns(stage: number, difficulty: Difficulty, cycle = 1): VoidPattern[] {
  const rotate = cycle >= 13;
  if (difficulty === 'impossible') {
    if (stage === 1) return ['collapse', 'flip'];
    if (stage === 2) return rotate ? ['orbit', 'collapse', 'flip'] : ['orbit', 'collapse'];
    if (stage === 3) return rotate ? ['compress', 'orbit', 'flip', 'collapse'] : ['compress', 'orbit', 'flip'];
    return ['collapse', 'orbit', 'compress', 'flip'];
  }
  if (stage === 1) return ['collapse', 'flip'];
  if (stage === 2) return rotate ? ['orbit', 'collapse', 'flip'] : ['orbit', 'collapse'];
  if (stage === 3) return difficulty === 'hard'
    ? ['compress', 'orbit', 'flip']
    : rotate ? ['compress', 'orbit', 'flip'] : ['compress', 'orbit'];
  return difficulty === 'hard' ? ['collapse', 'orbit', 'compress', 'flip'] : ['collapse', 'orbit', 'compress'];
}

export function voidWindow(mode: 'normal' | 'impossible' | 'endless' | 'practice', cycle: number): number {
  if (mode === 'endless') return voidCycleRow(cycle).attackDuration;
  if (mode === 'impossible') return 540;
  return 450;
}

/**
 * 무한모드 사이클 곡선(1~12 표, 13+는 12행 재사용 — 기어 나이트 G1-03 방식).
 *
 * `pullScale`·`compressDepth`는 표에 직접 적지 않고 `voidEndlessPullMax`·`voidEndlessCompressDepth`
 * 에서 계산해 채운다(CMD-20261211-012, 2026-12-11 사용자 위임 반영).
 * - 흡인: 1사이클 1.05 → 12사이클 1.20(상한), 13+ 상한 재사용. 예전에는 1사이클부터 1.26이라 잘렸다.
 * - 압축: 1단계 1사이클 0.5562 → 12사이클 0.6000(상한). 4단계는 단계 배율 때문에 1~12사이클 모두 0.6이다.
 * - 나머지 항목(공격 시간·탄환 보정·속도 배율·패턴 간격)은 기존 표 값을 그대로 쓴다.
 *
 * 탄환 수에 관한 과거 서술: 예전에는 "화면당 90발"을 상한 근거로 적었지만,
 * 코드에 전체 탄환 수 상한은 없고 실측 최대 동시 탄환은 168발(7-2), 12-4 155~160발이었다.
 * 90발은 강제 상한이 아니라 과거 설계 목표치다(상한 구현·제거 정책은 승인 대기).
 *
 * 압축은 안전 영역 반폭 96px(가로 192px)에서 멈춘다. 더 조이면 회피 공간이 사라진다.
 */
export interface VoidCycleRow {
  attackDuration: number;
  pullScale: number;
  bulletBonus: number;
  speedScale: number;
  compressDepth: number;
  cadenceScale: number;
  label: string;
}

/** 표에 직접 적는 값. 흡인·압축은 아래에서 공식으로 채운다. */
type VoidCycleSpec = Omit<VoidCycleRow, 'pullScale' | 'compressDepth'> & { cycle: number };

const VOID_CYCLE_SPEC: VoidCycleSpec[] = [
  { cycle: 1, attackDuration: 450, bulletBonus: 0, speedScale: 1.0, cadenceScale: 1.0, label: '균열' },
  { cycle: 2, attackDuration: 456, bulletBonus: 1, speedScale: 1.01, cadenceScale: 0.99, label: '수축' },
  { cycle: 3, attackDuration: 462, bulletBonus: 2, speedScale: 1.02, cadenceScale: 0.98, label: '진공' },
  { cycle: 4, attackDuration: 470, bulletBonus: 2, speedScale: 1.03, cadenceScale: 0.96, label: '압착' },
  { cycle: 5, attackDuration: 480, bulletBonus: 3, speedScale: 1.04, cadenceScale: 0.95, label: '특이점' },
  { cycle: 6, attackDuration: 492, bulletBonus: 3, speedScale: 1.05, cadenceScale: 0.93, label: '왜곡' },
  { cycle: 7, attackDuration: 506, bulletBonus: 4, speedScale: 1.06, cadenceScale: 0.91, label: '역류' },
  { cycle: 8, attackDuration: 522, bulletBonus: 4, speedScale: 1.06, cadenceScale: 0.9, label: '붕괴' },
  { cycle: 9, attackDuration: 538, bulletBonus: 4, speedScale: 1.07, cadenceScale: 0.88, label: '용해' },
  { cycle: 10, attackDuration: 556, bulletBonus: 4, speedScale: 1.08, cadenceScale: 0.87, label: '무중력' },
  { cycle: 11, attackDuration: 574, bulletBonus: 4, speedScale: 1.09, cadenceScale: 0.86, label: '공동' },
  { cycle: 12, attackDuration: 594, bulletBonus: 4, speedScale: 1.1, cadenceScale: 0.85, label: '소멸' },
];

const VOID_CYCLE_TABLE: VoidCycleRow[] = VOID_CYCLE_SPEC.map(({ cycle, ...spec }) => ({
  ...spec,
  // 모드의 pullScale은 `voidPullMax`가 기본값(1.05 × 1.2)에 다시 곱하는 배율이다.
  // 그래야 1사이클 흡인이 1.05, 12사이클이 정확히 상한 1.20이 된다.
  pullScale: voidEndlessPullMax(cycle) / (voidBase('impossible').pullMax * voidBase('impossible').pullScale),
  compressDepth: voidEndlessCompressDepth(cycle),
}));

export function voidCycleRow(cycle: number): VoidCycleRow {
  const index = Math.min(Math.max(cycle, 1), VOID_CYCLE_TABLE.length) - 1;
  return VOID_CYCLE_TABLE[index];
}

export function voidCycleHeadline(cycle: number): string {
  return voidCycleRow(cycle).label;
}

/** 실제 적용되는 흡인 최대치(px/frame). */
export function voidPullMax(difficulty: Difficulty, mods: VoidMods): number {
  const base = voidBase(difficulty);
  const scale = (mods.pullScale ?? 1) * base.pullScale;
  return Math.min(VOID_PULL_CAP, base.pullMax * scale);
}

function speedMul(difficulty: Difficulty, mods: VoidMods): number {
  return voidBase(difficulty).speedScale * (mods.speedScale ?? 1);
}

function cadenceMul(difficulty: Difficulty, mods: VoidMods): number {
  return voidBase(difficulty).cadenceScale * (mods.cadenceScale ?? 1);
}

/**
 * 특이점이 (x,y)에 작용하는 중력 변위(px/frame).
 * 1/d² 형태를 d=200px에서 100%로 정규화하고, d<48px는 포화시켜 플레이어가 코어에 끼지 않게 한다.
 */
export function voidPull(engine: VoidEngine, x: number, y: number, pullMax: number): { x: number; y: number } {
  const cx = engine.core.x;
  const cy = engine.core.y;
  const dx = cx - x;
  const dy = cy - y;
  const d = Math.hypot(dx, dy) || 1;
  const ratio = Math.min(1, (200 / Math.max(d, 48)) ** 2);
  const mag = pullMax * ratio;
  if (mag < 0.01) return { x: 0, y: 0 };
  return { x: (dx / d) * mag, y: (dy / d) * mag };
}

function pushBullet(engine: VoidEngine, bullet: Omit<VoidBullet, 'seed'> & { seed?: number }): void {
  engine.bullets.push({ ...bullet, seed: bullet.seed ?? Math.random() * Math.PI * 2 });
}

/** 방사형 충격파: 4방향에 안전 통로(gap)를 남긴다. 예고 링에 같은 위치를 표시한다. */
function blastWave(engine: VoidEngine, count: number, speed: number, damage: 1 | 2): void {
  const c = engine.collapse;
  const gapHalf = COLLAPSE_GAP_HALF_RAD;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const inGap = c.gaps.some((gap) => Math.abs(((angle - gap + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < gapHalf);
    if (inGap) continue;
    pushBullet(engine, {
      x: c.x + Math.cos(angle) * 18,
      y: c.y + Math.sin(angle) * 18,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      r: 5,
      life: 420,
      kind: 'wave',
      damage,
      gravity: 0.45,
    });
  }
  // 잔해: 느리게 흩어지는 파편. 통로를 막지 않도록 개수를 적게 둔다.
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2 + 0.3;
    pushBullet(engine, {
      x: c.x + Math.cos(angle) * 30,
      y: c.y + Math.sin(angle) * 30,
      vx: Math.cos(angle) * 0.5,
      vy: Math.sin(angle) * 0.5,
      r: 4,
      life: 300,
      kind: 'shard',
      damage: 1,
      gravity: 0.7,
    });
  }
}

function startOrbitWave(engine: VoidEngine, difficulty: Difficulty, mods: VoidMods, count: number): void {
  const base = voidBase(difficulty);
  const core = engine.orbit.core;
  if (!core || count <= 0) return;
  const waves = 1 + Math.floor((base.bulletBonus + (mods.bulletBonus ?? 0)) / 6);
  const total = Math.min(28, count);
  // 살아 있는 파동 번호를 정리한다(궤도탄이 하나도 남지 않은 파동은 빠진다).
  const liveWaves = new Set<number>();
  for (const b of engine.bullets) if (b.orbit && b.orbit.wave !== undefined) liveWaves.add(b.orbit.wave);
  engine.orbit.activeWaves = engine.orbit.activeWaves.filter((id) => liveWaves.has(id));
  // 상한을 넘으면 **가장 오래된 파동**의 궤도탄만 정리한다(방출된 탄환은 그대로 둔다).
  while (engine.orbit.activeWaves.length >= VOID_ORBIT_MAX_WAVES) {
    const oldest = engine.orbit.activeWaves.shift();
    if (oldest === undefined) break;
    const keep: typeof engine.bullets = [];
    for (const b of engine.bullets) {
      if (b.orbit && b.orbit.wave === oldest) {
        engine.orbit.dissolve.push({ x: b.x, y: b.y, r: b.r, life: VOID_ORBIT_DISSOLVE_FRAMES });
        continue;
      }
      keep.push(b);
    }
    engine.bullets = keep;
  }
  const waveId = engine.orbit.nextWave++;
  engine.orbit.activeWaves.push(waveId);
  for (let i = 0; i < total; i++) {
    const angle = (i / total) * Math.PI * 2 + engine.tick * 0.01;
    const radius = core.radius + (i % 2 === 0 ? 0 : 22);
    pushBullet(engine, {
      x: core.x + Math.cos(angle) * radius,
      y: core.y + Math.sin(angle) * radius,
      vx: 0,
      vy: 0,
      r: 4.5,
      life: 520,
      kind: 'orbital',
      damage: 1,
      gravity: 0,
      orbit: {
        core,
        radius,
        angle,
        spin: (0.028 + 0.004 * waves) * (i % 2 === 0 ? 1 : -1) * (difficulty === 'easy' ? 0.8 : 1),
        left: Math.PI * 2 * waves,
        release: 1.6 * speedMul(difficulty, mods),
        wave: waveId,
      },
    });
  }
}

/**
 * 패턴을 지금 다시 시작해도 되는지. `maintainPatterns()`가 매 프레임 이 판정만 보고 발동한다.
 *
 * 압축(`compress`)은 **phase가 idle일 때만** 재발동한다. 예전에는 남은 타이머만 봤기 때문에
 * 쿨다운(420 × cadence = 247~353f)이 패턴 길이(192+120+72 = 384f)보다 짧은 난이도에서는
 * **expand 도중에** 다시 시작했고, 그 프레임에 halfW가 96 → 239로 되돌아가 안전 영역이
 * 한 프레임에 최대 143px 열렸다. 깊이·판정·피해·탄환은 그대로 두고 이 규칙만 고친다.
 */
export function voidPatternDue(engine: VoidEngine, pattern: VoidPattern): boolean {
  if (engine.timers[pattern] > 0) return false;
  if (pattern === 'compress' && engine.compress.phase !== 'idle') return false;
  return true;
}

export function startVoidPattern(
  engine: VoidEngine,
  pattern: VoidPattern,
  difficulty: Difficulty,
  stage: number,
  player: { x: number; y: number },
  mods: VoidMods,
): VoidEvent[] {
  const events: VoidEvent[] = [];
  const base = voidBase(difficulty);
  const cadence = cadenceMul(difficulty, mods);
  const bullets = base.bulletBonus + (mods.bulletBonus ?? 0);
  engine.mods = mods;

  switch (pattern) {
    case 'collapse': {
      const c = engine.collapse;
      c.phase = 'charge';
      c.charge = VOID_COLLAPSE_CHARGE_FRAMES;
      c.startRadius = 170;
      // 쉬움·보통은 보스 위치, 어려움·불가능은 플레이어 머리 위(예고로 위치를 먼저 알린다).
      const aimed = difficulty === 'hard' || difficulty === 'impossible';
      c.x = aimed ? Math.min(ARENA.w - 80, Math.max(80, player.x)) : engine.core.x;
      c.y = aimed ? Math.min(ARENA.h - 80, Math.max(80, player.y - 40)) : engine.core.y;
      events.push('collapseCharge');
      // 차지가 끝나 폭발이 나기 전에 다시 시작하지 않도록 하한을 둔다(폭주 1·4·5구간).
      engine.timers.collapse = Math.max(Math.round(230 * cadence), VOID_COLLAPSE_MIN_INTERVAL_FRAMES);
      break;
    }
    case 'flip': {
      const dirs: [number, number][] = [[0, -1], [0, 1], [-1, 0], [1, 0]];
      const [dx, dy] = dirs[Math.floor(Math.random() * dirs.length)];
      engine.flip.phase = 'warn';
      engine.flip.dirX = dx;
      engine.flip.dirY = dy;
      engine.flip.timer = 72;
      events.push('flipWarn');
      engine.timers.flip = Math.round(300 * cadence);
      break;
    }
    case 'orbit': {
      if (!engine.orbit.core) {
        const fromLeft = Math.random() < 0.5;
        engine.orbit.core = {
          x: fromLeft ? 110 : ARENA.w - 110,
          y: ARENA.h / 2 + (Math.random() * 120 - 60),
          vx: fromLeft ? 0.55 : -0.55,
          vy: (Math.random() < 0.5 ? -1 : 1) * 0.35,
          life: 900,
          radius: 76,
        };
      }
      // 파동은 30f 예고 뒤에 생성된다(예고 없이 생성되던 결함 수정, CMD-20261211-026).
      // 재발동 타이머는 예고를 포함한 간격이라 파동 간 실제 간격은 이전과 같다.
      engine.orbit.pending = 12 + bullets;
      engine.orbit.pendingSpin = (0.028 + 0.004 * (1 + Math.floor(bullets / 6))) * (difficulty === 'easy' ? 0.8 : 1);
      engine.orbit.warnTimer = VOID_ORBIT_WARN_FRAMES;
      // 이번 프레임에 stepVoid가 tick을 +1 하므로, 그 tick에서는 카운터를 깎지 않는다.
      // 그래야 패턴 재발동 프레임에도 예고가 정확히 30프레임 보인 뒤 생성된다.
      engine.orbit.warnSetTick = engine.tick + 1;
      engine.orbit.waveTimer = Math.round(150 * cadence);
      events.push('orbitWarn');
      engine.timers.orbit = Math.round(190 * cadence);
      break;
    }
    case 'compress': {
      const c = engine.compress;
      // 예고 먼저. 이 단계에서는 halfW/halfH가 240px 그대로이고 피해 판정도 없다.
      c.phase = 'warn';
      c.t = 0;
      c.depth = Math.min(0.6, (base.compressDepth + (mods.compressDepth ?? 0)) * (1 + stage * 0.03));
      c.baseHalfW = ARENA.w / 2;
      c.baseHalfH = ARENA.h / 2;
      c.halfW = c.baseHalfW;
      c.halfH = c.baseHalfH;
      c.outTimer = 0;
      events.push('compressStart');
      // 쿨다운 상한(420 × cadence). 실제 재발동 간격은 패턴 414f + 휴지 36f = 450f가 하한이 된다.
      engine.timers.compress = Math.round(420 * cadence);
      break;
    }
    default:
      break;
  }
  return events;
}

/**
 * 궤도 코어 이동은 **프레임당 정확히 한 번**만 한다(Beta 4.0.1 수정).
 * 이전에는 탄환 루프 안에서 코어를 움직여, 궤도 탄환 수(최대 25발)만큼 코어가
 * 한 프레임에 이동했다 — 0.65px/frame이어야 할 코어가 최대 16.3px/frame(약 759px/s)로
 * 튀고, 벽에서 프레임마다 여러 번 반사되며 방향까지 흔들렸다.
 * 반사할 때는 위치를 경계 안으로 되돌려 넣어(클램프) 한 프레임에 두 번 반사되지 않게 하고,
 * 속력은 |vx|·|vy|로만 뒤집어 크기가 누적되지 않게 한다.
 */
function stepOrbitCore(core: VoidOrbitCore): void {
  core.x += core.vx;
  core.y += core.vy;
  const maxX = ARENA.w - VOID_ORBIT_MARGIN;
  const maxY = ARENA.h - VOID_ORBIT_MARGIN;
  if (core.x < VOID_ORBIT_MARGIN) {
    core.x = VOID_ORBIT_MARGIN;
    core.vx = Math.abs(core.vx);
  } else if (core.x > maxX) {
    core.x = maxX;
    core.vx = -Math.abs(core.vx);
  }
  if (core.y < VOID_ORBIT_MARGIN) {
    core.y = VOID_ORBIT_MARGIN;
    core.vy = Math.abs(core.vy);
  } else if (core.y > maxY) {
    core.y = maxY;
    core.vy = -Math.abs(core.vy);
  }
}

function stepBullets(engine: VoidEngine, difficulty: Difficulty, mods: VoidMods): void {
  const pullMax = voidPullMax(difficulty, mods);
  const next: VoidBullet[] = [];
  for (const b of engine.bullets) {
    b.life -= 1;
    if (b.life <= 0) continue;

    if (b.orbit) {
      const o = b.orbit;
      // 코어 이동·반사는 stepVoid에서 프레임당 한 번만 처리한다(여기서 하지 않는다).
      o.angle += o.spin;
      o.left -= Math.abs(o.spin);
      b.x = o.core.x + Math.cos(o.angle) * o.radius;
      b.y = o.core.y + Math.sin(o.angle) * o.radius;
      if (o.left <= 0) {
        // 접선 방향으로 풀려나간다(시계/반시계 부호 유지).
        const dir = Math.sign(o.spin) || 1;
        b.vx = Math.cos(o.angle + (Math.PI / 2) * dir) * o.release;
        b.vy = Math.sin(o.angle + (Math.PI / 2) * dir) * o.release;
        b.orbit = undefined;
        b.gravity = 0.5;
        b.kind = 'wave';
      }
      next.push(b);
      continue;
    }

    if (b.gravity > 0) {
      const g = voidPull(engine, b.x, b.y, pullMax);
      b.vx += g.x * 0.045 * b.gravity;
      b.vy += g.y * 0.045 * b.gravity;
    }
    b.x += b.vx;
    b.y += b.vy;
    // 벽 반사는 없다. 화면 밖으로 나가면 제거한다(무한정 남지 않게).
    if (b.x < -30 || b.x > ARENA.w + 30 || b.y < -30 || b.y > ARENA.h + 30) continue;
    next.push(b);
  }
  engine.bullets = next;
}

export function stepVoid(
  engine: VoidEngine,
  difficulty: Difficulty,
  player: { x: number; y: number },
  mods: VoidMods,
): { events: VoidEvent[]; damage: number } {
  const events: VoidEvent[] = [];
  let damage = 0;
  engine.tick += 1;
  engine.mods = mods;

  // 보스 코어는 아레나 상단을 천천히 흔든다(그리기·중력의 중심).
  engine.core.x = ARENA.w / 2 + Math.sin(engine.tick * 0.006) * 56;
  engine.core.y = 128 + Math.cos(engine.tick * 0.008) * 22;

  // ---- 특이점 붕괴 ----
  const c = engine.collapse;
  if (c.phase === 'charge') {
    c.charge -= 1;
    if (c.charge <= 0) {
      c.phase = 'blast';
      c.blastTimer = 24;
      const base = voidBase(difficulty);
      const count = 18 + base.bulletBonus + (mods.bulletBonus ?? 0);
      blastWave(engine, count, 1.9 * speedMul(difficulty, mods), (mods.pullScale ?? 1) > 1.05 ? 2 : 1);
      events.push('collapseBlast');
    }
  } else if (c.phase === 'blast') {
    c.blastTimer -= 1;
    if (c.blastTimer <= 0) c.phase = 'idle';
  }

  // ---- 중력 반전 ----
  const f = engine.flip;
  if (f.phase === 'warn') {
    f.timer -= 1;
    if (f.timer <= 0) {
      f.phase = 'active';
      f.timer = 150;
      events.push('flipStart');
    }
  } else if (f.phase === 'active') {
    f.timer -= 1;
    if (f.timer <= 0) f.phase = 'idle';
  }

  // ---- 궤도 ----
  const o = engine.orbit;
  if (o.core) {
    o.core.life -= 1;
    if (o.core.life <= 0) {
      o.core = null;
      o.waveTimer = 0;
      o.warnTimer = 0;
      o.activeWaves = [];
    } else {
      stepOrbitCore(o.core);
      if (o.waveTimer > 0) o.waveTimer -= 1;
      // 예고가 끝나는 프레임에 파동을 생성한다(예고 30f ↓ 생성).
      if (o.warnTimer > 0 && engine.tick !== o.warnSetTick) {
        o.warnTimer -= 1;
        if (o.warnTimer <= 0) {
          startOrbitWave(engine, difficulty, mods, o.pending);
          events.push('orbitWave');
        }
      }
    }
  }
  for (const d of o.dissolve) d.life -= 1;
  if (o.dissolve.length > 0) o.dissolve = o.dissolve.filter((d) => d.life > 0);

  // ---- 공간 압축 ----
  const z = engine.compress;
  if (z.phase === 'warn') {
    // 예고: 벽·안전 영역·피해가 모두 그대로다. 시각 예고만 진행한다(렌더는 voidRender.ts).
    z.t += 1;
    if (z.t >= VOID_COMPRESS_WARN_FRAMES) {
      z.phase = 'shrink';
      z.t = 0;
      z.halfW = z.baseHalfW;
      z.halfH = z.baseHalfH;
    }
  } else if (z.phase === 'shrink') {
    z.t += 1;
    const p = Math.min(1, z.t / VOID_COMPRESS_SHRINK_FRAMES);
    z.halfW = z.baseHalfW * (1 - z.depth * p);
    z.halfH = z.baseHalfH * (1 - z.depth * p);
    if (p >= 1) {
      z.phase = 'hold';
      z.t = 0;
    }
  } else if (z.phase === 'hold') {
    z.t += 1;
    if (z.t >= VOID_COMPRESS_HOLD_FRAMES) {
      z.phase = 'expand';
      z.t = 0;
    }
  } else if (z.phase === 'expand') {
    z.t += 1;
    const p = Math.min(1, z.t / VOID_COMPRESS_EXPAND_FRAMES);
    z.halfW = z.baseHalfW * (1 - z.depth * (1 - p));
    z.halfH = z.baseHalfH * (1 - z.depth * (1 - p));
    if (p >= 1) {
      z.phase = 'idle';
      events.push('compressEnd');
      // 휴지 보정: expand가 끝나는 이 프레임의 끝에서도 아래 타이머 감소가 한 번 돌기 때문에
      // +1을 더해 두면 다음 프레임 기준 정확히 36f가 남아 재발동 간격이 420f가 된다.
      engine.timers.compress = Math.max(engine.timers.compress, VOID_COMPRESS_REST_FRAMES + 1);
    }
  }

  // 안전 영역 밖 피해: 0.9초 유예 후 1피해(무적 90프레임이 연속 피해를 막는다).
  // 판정 기준은 **플레이어 중심점** 하나로 통일한다(그리기·판정 동일 기준).
  if (z.phase === 'shrink' || z.phase === 'hold') {
    const outside =
      Math.abs(player.x - ARENA.w / 2) > z.halfW || Math.abs(player.y - ARENA.h / 2) > z.halfH;
    if (outside) {
      z.outTimer += 1;
      if (z.outTimer >= 54) {
        damage += 1;
        z.outTimer = 0;
      }
    } else {
      z.outTimer = 0;
    }
  } else if (z.outTimer > 0) {
    z.outTimer = 0;
  }

  stepBullets(engine, difficulty, mods);

  for (const key of Object.keys(engine.timers) as VoidPattern[]) {
    if (engine.timers[key] > 0) engine.timers[key] -= 1;
  }

  return { events, damage };
}

/** 플레이어에게 작용하는 중력 변위(px/frame). 입력에 더해진다. */
export function voidPlayerGravity(
  engine: VoidEngine,
  player: { x: number; y: number },
  difficulty: Difficulty,
  mods: VoidMods,
): { x: number; y: number } {
  const pullMax = voidPullMax(difficulty, mods);
  const g = voidPull(engine, player.x, player.y, pullMax);
  const f = engine.flip;
  if (f.phase === 'active') {
    // 반전 중에는 방향성 척력이 더해진다. 합성 벡터도 상한을 넘지 않는다.
    const x = g.x + f.dirX * pullMax * 2.2;
    const y = g.y + f.dirY * pullMax * 2.2;
    const mag = Math.hypot(x, y);
    const scale = mag > VOID_PULL_CAP ? VOID_PULL_CAP / mag : 1;
    return { x: x * scale, y: y * scale };
  }
  // 붕괴 예고 중에는 흡인이 강해진다(벡터 크기 기준으로 상한 유지).
  if (engine.collapse.phase === 'charge') {
    const boost = 1 + 0.35 * (1 - Math.max(0, engine.collapse.charge) / VOID_COLLAPSE_CHARGE_FRAMES);
    const mag = Math.hypot(g.x, g.y) * boost;
    const scale = mag > VOID_PULL_CAP ? VOID_PULL_CAP / mag : boost;
    return { x: g.x * scale, y: g.y * scale };
  }
  return g;
}

/** 충돌 판정: 탄환 반지름 + 플레이어 반지름(7px). 표시와 같은 값만 쓴다. */
export function voidHitTest(engine: VoidEngine, px: number, py: number, pr: number): number {
  let damage = 0;
  for (const b of engine.bullets) {
    const dr = b.r + pr;
    const dx = b.x - px;
    const dy = b.y - py;
    if (dx * dx + dy * dy <= dr * dr) damage = Math.max(damage, b.damage);
  }
  return damage;
}

/** 안전 영역(그리기·판정 공용) */
export function voidSafeRect(engine: VoidEngine): { x: number; y: number; w: number; h: number } {
  const z = engine.compress;
  return {
    x: ARENA.w / 2 - z.halfW,
    y: ARENA.h / 2 - z.halfH,
    w: z.halfW * 2,
    h: z.halfH * 2,
  };
}

/** 코어를 `frames`프레임 뒤까지 전개한 위치(코어 이동은 결정적이다 — 난수를 쓰지 않는다). */
export function predictOrbitCore(core: VoidOrbitCore, frames: number): { x: number; y: number } {
  const copy: VoidOrbitCore = { ...core };
  for (let i = 0; i < frames; i++) stepOrbitCore(copy);
  return { x: copy.x, y: copy.y };
}

/**
 * 예고 중인 궤도 파동이 **실제로 생성될 위치**를 그대로 계산한다(렌더 전용).
 * 예고 도형을 이 좌표로 그리면 예고가 끝나는 프레임의 탄환 위치와 정확히 일치한다.
 * 코어 수명이 예고보다 짧거나 예고 중이 아니면 null(그리지 않는다).
 */
export function predictOrbitWave(
  engine: VoidEngine,
): { core: { x: number; y: number }; bullets: Array<{ x: number; y: number; r: number }> } | null {
  const o = engine.orbit;
  if (!o.core || o.warnTimer <= 0) return null;
  if (o.core.life <= o.warnTimer) return null;
  const core = predictOrbitCore(o.core, o.warnTimer);
  const total = Math.min(28, o.pending);
  if (total <= 0) return null;
  const spawnTick = engine.tick + o.warnTimer;
  const bullets: Array<{ x: number; y: number; r: number }> = [];
  for (let i = 0; i < total; i++) {
    // 생성 프레임에 stepBullets가 회전을 한 번 더한 뒤 화면에 그려지므로, 그 좌표를 예고로 보여 준다.
    const spin = o.pendingSpin * (i % 2 === 0 ? 1 : -1);
    const angle = (i / total) * Math.PI * 2 + spawnTick * 0.01 + spin;
    const radius = o.core.radius + (i % 2 === 0 ? 0 : 22);
    bullets.push({ x: core.x + Math.cos(angle) * radius, y: core.y + Math.sin(angle) * radius, r: 4.5 });
  }
  return { core, bullets };
}

// ------------------------------------------------------------------ 최종 폭주(V2-05)

export const VOID_RAMPAGE_WARNING = 120;

export interface VoidRampagePhase {
  duration: number;
  patterns: VoidPattern[];
  mods: VoidMods;
  message: string;
}

/**
 * 22.9초 폭주 시간표.
 * 0~4초 붕괴 연쇄 → 4~10초 궤도 폭풍 → 10~16.9초 압축+반전 →
 * 16.9~19.9초 전 패턴 → 19.9~22.9초 마지막 붕괴. 각 구간은 예고 시간을 줄이지 않고 개수만 늘린다.
 *
 * 3구간(압축+반전)은 414f로, 압축 한 주기(예고 30 + 수축 192 + 유지 120 + 확장 72)를 구간 안에서
 * 온전히 마치고 240px로 돌아간 채 끝난다(Beta 4.2.5, F-4). 384f였던 Beta 4.2.4에서는 예고 단계가
 * 아예 없어 창 시작과 동시에 벽이 다가왔다.
 */
export const VOID_RAMPAGE_PHASES: VoidRampagePhase[] = [
  {
    duration: 240,
    patterns: ['collapse', 'flip'],
    mods: { cadenceScale: 0.55, bulletBonus: 8, pullScale: 1.1 },
    message: '특이점이 연속으로 붕괴하고 중력이 뒤집힌다!',
  },
  {
    duration: 360,
    patterns: ['orbit'],
    mods: { bulletBonus: 10, speedScale: 1.08, cadenceScale: 0.6 },
    message: '궤도 탄막이 사방으로 풀려난다!',
  },
  {
    duration: 414,
    patterns: ['compress', 'flip'],
    mods: { compressDepth: 0.56, pullScale: 1.05, cadenceScale: 0.7 },
    message: '공간이 짓눌린다! 안전 영역을 사수하라!',
  },
  {
    duration: 180,
    patterns: ['collapse', 'orbit'],
    mods: { bulletBonus: 12, pullScale: 1.05, cadenceScale: 0.55 },
    message: '공허가 모든 것을 끌어당긴다!',
  },
  {
    duration: 180,
    patterns: ['collapse'],
    mods: { bulletBonus: 14, pullScale: 1.05, cadenceScale: 0.5 },
    message: '마지막 붕괴다! 전부 피해라!',
  },
];

/** 폭주 총 길이(프레임). 구간 duration의 합에서 산출한다(1,374f = 22.9초). */
export const VOID_RAMPAGE_DURATION = VOID_RAMPAGE_PHASES.reduce(
  (sum, phase) => sum + phase.duration,
  0,
);

export const VOID_RAMPAGE_STARTS: number[] = VOID_RAMPAGE_PHASES.map((_, index) =>
  VOID_RAMPAGE_PHASES.slice(0, index).reduce((sum, phase) => sum + phase.duration, 0),
);
