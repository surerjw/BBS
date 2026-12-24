/**
 * Mirror 보스 — 앞 보스 3종의 공격을 **원본 그대로** 재현하는 모방 엔진 (Beta 6.0.0).
 *
 * 승찬님 지시(2026-12-14): "미러보스를 갈아 엎자. 앞의 보스들의 공격 방식을 거의 똑같이
 * 가져와야 해. 난이도도 비슷하게. 크로노한테는 원형 탄막, 기어나이트한테는 검격,
 * 보이드한테는 특이점을 가져와. 미러 고유 패턴으로는 화면을 반으로 나누고 플레이어의
 * 반대편 화면에 거울이 깨지고 잠시후 플레이어가 있는 화면에 반대편 거울의 금을 따라
 * 위아래 반전으로 깨지면서 공격."
 *
 * 그래서 이 파일의 로스터는 4종이다.
 * - C1 「되감긴 시계」  = 크로노 원형 탄막(`bullets.ts` 'radial')의 발수·링 수·속도·반지름 그대로
 * - G1 「되받은 검격」  = 기어 나이트 검격(`gearKnight.ts` 'slash')의 웨이브·폭·windup·잔류·피해 그대로
 * - V1 「되삼킨 특이점」= 보이드 특이점 붕괴(`voidBoss.ts` 'collapse')의 차지 120f·4방향 통로·폭발탄 그대로
 * - M1 「깨진 거울」    = 미러 고유. 수평 이등분 → 반대편 균열 예고 → 위아래 반전(y' = 480 − y) 균열 판정
 *
 * 설계 확정: `docs/MIRROR_REWORK_6_0_DESIGN.md` (GPT 새 스레드 2026-12-14 검수 승인).
 * GPT 조건: C1에만 30f 미러 예고 추가 / G1은 원본 windup / V1은 원본 120f 차지를 예고로 사용 /
 * G1 복제는 같은 띠 위치 반복(F-10 각도 벌림 폐기) / C1·V1 복제는 분신 위치에서 같은 패턴 /
 * M1은 y=240 수평 분할·플레이어 반쪽 고정·평행 3줄(간격 86·진폭 ±5·폭 16)·hard+만 양쪽 판정.
 *
 * 이 파일은 **순수·결정론** 엔진이다. `Math.random`을 쓰지 않고 모든 판정 시각은 프로그램의
 * 프레임 값에서만 나온다. 기존 크로노·기어 나이트·보이드 파일은 한 줄도 import하지 않는다
 * (수치는 원본에서 옮겨 적고, 대조는 테스트 `tests/mirrorBoss.test.ts`의 원본 호출 비교가 한다).
 */

import { ARENA, difficultySpeed, stageSpeed, type Difficulty } from './types';

const TAU = Math.PI * 2;

// ─────────────────────────────────────────────────────────────────────────────
// 1. 상수 — 원본 대조표는 docs/MIRROR_REWORK_6_0_DESIGN.md §2
// ─────────────────────────────────────────────────────────────────────────────

export const MIRROR_ARENA = { w: ARENA.w, h: ARENA.h };

/** 본체(거울 판) 위치 — 원본 크로노처럼 아레나 상단 중앙. */
export const MIRROR_BODY: { x: number; y: number } = { x: 240, y: 120 };

/** 분신 1·2의 화면 위치(개체 식별자). 본체와 120px, 분신끼리 240px. */
export const MIRROR_CLONE_ANCHORS: Record<1 | 2, { x: number; y: number }> = {
  1: { x: 120, y: 120 },
  2: { x: 360, y: 120 },
};

/**
 * 복제 지연 Δ(프레임) — 본체 공격 뒤 분신이 같은 공격을 시작하는 간격.
 * Beta 5.1.0의 52/36/26/24를 유지한다(미러 정체성, P2 24f 하한).
 */
export const MIRROR_DELTA: Record<Difficulty, number> = {
  easy: 52,
  normal: 36,
  hard: 26,
  impossible: 24,
};

/** 공격 창(프레임). 불가능만 540f. */
export const MIRROR_WINDOW = { normal: 450, impossible: 540 } as const;
/** 반격 전환 예약 구간 — 이 구간에는 새 예고를 시작하지 않는다(F-8). */
export const MIRROR_COUNTER_RESERVE = 90;
/** 반격 창 길이(쉬움 300f, 그 외 270f). */
export const MIRROR_COUNTER = { easy: 300, normal: 270, hard: 270, impossible: 270 } as const;

/** 예고 하한 30f · 지연 하한 18f · 새 예고 최소 간격 24f. */
export const MIRROR_WARN_MIN = 30;
export const MIRROR_DELTA_MIN = 18;
export const MIRROR_NEW_WARNING_MIN = 24;
export const MIRROR_ENDLESS_NEW_WARNING_MIN = 18;

/** 플레이어 판정 반지름(기존 보스와 동일). */
export const MIRROR_PLAYER_RADIUS = 7;

/** 개체·동시 공격·예고 상한. */
export const MIRROR_MAX_ENTITIES = 3;
/**
 * 동시 활성 상한 — Beta 6.3.0 P2(GPT CMD-20261224-008 확정, 해석 B).
 * - 현재(새로 진행되는) 활성 공격 유닛 ≤ 2
 * - 이전 C1 잔존 탄 유닛 ≤ 2 (발사가 끝나고 탄환이 이동만 하는 유닛)
 * - 전체 판정 활성 유닛 ≤ 3  (현재 2개일 때는 잔존 1개까지만 허용됨: total 3 이하)
 * 본체와 분신은 각각 별도 유닛으로 계산한다.
 */
export const MIRROR_MAX_CONCURRENT_ATTACKS = 2;
export const MIRROR_MAX_RESIDUAL_C1_UNITS = 2;
export const MIRROR_MAX_ACTIVE_UNITS = 3;

/**
 * C1 — 원본에 없는 미러 예고 30f.
 * 탄환 수명은 고정 상수가 아니라 **원본 Chrono와 같은 소멸 조건**(화면 밖 ±60px)까지다.
 * Beta 6.0.0의 고정 110f는 스폰(240,396) 거리 276px에 탄이 닿지 못하는 동작 불일치였다(Beta 6.0.1).
 */
export const MIRROR_C_WARN = 30;
/** 원본 `offscreen()`과 같은 화면 밖 여유(px). */
export const MIRROR_C_OFFSCREEN_MARGIN = 60;
/**
 * C1 블록 **배치 간격 계산용** 명목 길이(프레임).
 * 실제 판정 길이는 원본 소멸 조건(화면 밖 ±60px)까지이며, 다음 블록이 시작하거나 창이 끝날 때 정리된다.
 * 배치 계산에 실제 수명(229~404f)을 쓰면 2번째 블록·다른 패턴이 창 밖으로 밀려나므로 6.0.0 시간표를 그대로 재현한다.
 */
const MIRROR_C_PLACE = 110;
/** C1 탄환 반지름 — 원본 radial은 r7, 다중 링의 가운데 링만 r8. */
export const MIRROR_C_BULLET_R = 7;
export const MIRROR_C_BULLET_R_MID = 8;

/** V1 — 보이드 차지 120f(원본 값이 곧 예고)와 폭발 판정 창. */
export const MIRROR_V_CHARGE = 120;
/**
 * V1 폭발탄·파편 수명 — Beta 6.3.0 P3(CMD-20261224-008): Void 원본 수명 상한
 * (blast 420f · shard 300f)을 각각 분리해 반영했다. 기존에는 100f 공용이었다.
 * 중력 효과는 추가하지 않는다(GPT 지시 — 수명만 복원). 수·속도·피해는 원본 값 그대로다.
 * 실제 수명은 공격 창 종료와 V1-단일 규칙(다음 V1 경고는 앞 V1 판정 종료 뒤)에 맞춰 더 짧아질 수 있다
 * (scheduleMirrorPlan의 V1 수명 정리 참조).
 */
export const MIRROR_V_BLAST_LIFE = 420;
export const MIRROR_V_SHARD_LIFE = 300;
/**
 * V1 블록 **배치 간격 계산용** 명목 길이(프레임).
 * Beta 6.2.x 시간표(rest)가 이 슬롯(차지 120 + 폭발 100) 기준으로 짜여 있어, P3에서 수명을 늘려도
 * 다음 블록의 시작 위치는 이 명목값으로 계산한다(C1의 MIRROR_C_PLACE와 같은 역할).
 */
const MIRROR_V_PLACE = 100;
/** 안전 통로 4방향(45/135/225/315°) 반각 15° — 원본 `COLLAPSE_GAP_HALF_DEG`. */
export const MIRROR_V_GAP_HALF_DEG = 15;
export const MIRROR_V_START_RADIUS = 170;
export const MIRROR_V_END_RADIUS = 42;
export const MIRROR_V_BLAST_DELAY = 18; // 폭발탄 생성 반경(원본과 같은 18px)

/** M1 — 수평 분할·균열·타임라인. */
export const MIRROR_M_SPLIT = 240;
export const MIRROR_M_WARN = 72;
export const MIRROR_M_ACTIVE = 34;
export const MIRROR_M_SECOND_DELAY = 12;
export const MIRROR_M_LINES = 3;
export const MIRROR_M_SPACING = 86;
export const MIRROR_M_JITTER = 5;
export const MIRROR_M_HALF = 8;
/** 균열 x 범위 — 화면 끝에서 갑자기 끊기지 않도록 20px 여백. */
export const MIRROR_M_SIDE_INSET = 20;
/** 위쪽 반쪽 균열 중심선(간격 86, 분할선에서 16px). */
export const MIRROR_M_TOP_SPINES = [54, 140, 226] as const;

// ─────────────────────────────────────────────────────────────────────────────
// 2. 타입
// ─────────────────────────────────────────────────────────────────────────────

export type MirrorAttackId = 'C1' | 'G1' | 'V1' | 'M1';
export const MIRROR_ATTACK_IDS: MirrorAttackId[] = ['C1', 'G1', 'V1', 'M1'];
export type MirrorEntityId = 'body' | 'clone1' | 'clone2';

export interface Vec2 {
  x: number;
  y: number;
}

/** 화면 폭(또는 높이)을 가로지르는 띠 — G1 검격의 한 줄. */
export interface MirrorBand {
  kind: 'band';
  orient: 'h' | 'v';
  pos: number;
  half: number;
}

/** 폴리라인 — M1 균열 한 줄. */
export interface MirrorPoly {
  kind: 'poly';
  points: Vec2[];
  half: number;
}

export interface MirrorSlashBar {
  orient: 'h' | 'v';
  pos: number;
  half: number;
}

/** G1 — 한 번의 검격(2~4줄)을 하나의 예고 도형으로 묶는다. */
export interface MirrorSlashes {
  kind: 'slashes';
  bars: MirrorSlashBar[];
}

export interface MirrorRingWave {
  count: number;
  /** 첫 탄환 각도(라디안). 링마다 오프셋이 다르다. */
  offset: number;
  speed: number;
  bulletR: number;
}

/** C1 — 한 점에서 사방으로 퍼지는 원형 탄막(링 여러 겹). */
export interface MirrorRing {
  kind: 'ring';
  cx: number;
  cy: number;
  waves: MirrorRingWave[];
}

/** V1 — 차지 링 + 4방향 안전 통로 + 폭발탄·파편. */
export interface MirrorSingularity {
  kind: 'singularity';
  cx: number;
  cy: number;
  startRadius: number;
  endRadius: number;
  gaps: number[];
  gapHalf: number;
  blastCount: number;
  blastSpeed: number;
  blastR: number;
  shardCount: number;
  shardSpeed: number;
  shardR: number;
}

/**
 * M1 — 거울 반쪽 균열(`sourceLines`)과 플레이어 반쪽 균열(`lines`).
 * `lines`는 `sourceLines`를 y' = 480 − y로 위아래 반전한 것이다(검증 규칙 M1-반전).
 */
export type MirrorCrackForm = 'parallel' | 'irregular' | 'radial' | 'branch' | 'cross';
export const MIRROR_CRACK_FORMS: MirrorCrackForm[] = ['parallel', 'irregular', 'radial', 'branch', 'cross'];
export const MIRROR_CRACK_FORM_LABEL: Record<MirrorCrackForm, string> = {
  parallel: '평행형',
  irregular: '불규칙형',
  radial: '방사형',
  branch: '분기형',
  cross: '교차형',
};

export interface MirrorCracks {
  kind: 'cracks';
  lines: Vec2[][];
  sourceLines: Vec2[][];
  split: number;
  half: number;
  /** 플레이어(판정 대상) 반쪽. */
  side: 'top' | 'bottom';
  /** 균열 형태(CMD-20261221-001). 예고·판정·렌더가 같은 기하를 공유한다. */
  form: MirrorCrackForm;
  /** 결정론적 변형 번호. */
  variant: number;
  /** 충격점(방사형·교차형) — 플레이어 반쪽 좌표. 장식 전용(판정은 균열 폴리라인). */
  impact?: Vec2;
}

export type MirrorGeom =
  | MirrorBand
  | MirrorPoly
  | MirrorSlashes
  | MirrorRing
  | MirrorSingularity
  | MirrorCracks;

/**
 * 한 번의 피해 판정 구간.
 * `role`은 복합 도형에서 어느 부분이 피해를 주는지 고른다.
 * - V1: `blast`(폭발탄) / `shard`(파편)
 * - M1: `player`(플레이어 반쪽, 기본) / `mirror`(거울 반쪽 2차)
 */
export interface MirrorActivation {
  start: number;
  frames: number;
  damage: number;
  /** poly 선분 인덱스 · slashes의 띠 인덱스. */
  segment?: number;
  role?: 'blast' | 'shard' | 'player' | 'mirror';
}

export interface MirrorUnit {
  uid: number;
  id: MirrorAttackId;
  entity: MirrorEntityId;
  warnStart: number;
  warnFrames: number;
  warning: MirrorGeom;
  hit: MirrorGeom;
  activations: MirrorActivation[];
  /**
   * 블록(웨이브) 순번 — scheduleMirrorPlan이 계획 순서로 채운다(Beta 6.3.0 P2).
   * 이전 블록의 발사가 끝난 C1 유닛만 '잔존 탄 유닛'으로 분류하는 데 쓴다.
   */
  wave?: number;
}

export interface MirrorProgram {
  difficulty: Difficulty;
  stage: 1 | 2 | 3 | 4;
  cycle: number;
  delta: number;
  cloneCount: 1 | 2;
  window: number;
  warnDeadline: number;
  counter: number;
  units: MirrorUnit[];
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. 원본 수치 이식 — 크로노·기어 나이트·보이드
// ─────────────────────────────────────────────────────────────────────────────

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/** 크로노 radial: 발수 = easy 5+stage / normal 7+stage / hard 6+stage / impossible 8+stage. */
export function chronoRadialCount(difficulty: Difficulty, stage: number): number {
  if (difficulty === 'impossible') return 8 + stage;
  if (difficulty === 'easy') return 5 + stage;
  if (difficulty === 'normal') return 7 + stage;
  return 6 + stage;
}

/** 크로노 radial: 링 수(단계별 1~3). */
export function chronoRadialRings(difficulty: Difficulty, stage: number): number {
  if (difficulty === 'impossible') return stage >= 4 ? 3 : 2;
  if (difficulty === 'easy') return stage >= 3 ? 2 : 1;
  // normal·hard: 단계 1→1, 2~3→2, 4→3 (원본의 rings/ringCount 식과 같다)
  return stage >= 4 ? 3 : stage >= 2 ? 2 : 1;
}

/** 크로노 radial 속도(px/f) — 어려움·불가능 다중 링은 [1.55, 1.2, 0.92]. */
export function chronoRadialSpeeds(difficulty: Difficulty, stage: number): number[] {
  const sp = stageSpeed(stage) * difficultySpeed(difficulty);
  if (difficulty === 'impossible' || (difficulty === 'hard' && stage >= 3)) {
    return [1.55 * sp, 1.2 * sp, 0.92 * sp];
  }
  return [1.7 * sp, 1.25 * sp, 1.25 * sp];
}

/** 기어 나이트 slash: 웨이브 수. */
export function gearSlashWaves(difficulty: Difficulty): number {
  if (difficulty === 'easy') return 2;
  if (difficulty === 'normal') return 3;
  return 4;
}

/** 기어 나이트 slash: 띠 폭(px). */
export function gearSlashWidth(difficulty: Difficulty): number {
  if (difficulty === 'easy') return 63;
  if (difficulty === 'normal') return 49;
  return 39;
}

/** 기어 나이트 slash: 발사 뒤 잔류 판정(프레임). */
export function gearSlashResidue(difficulty: Difficulty): number {
  return difficulty === 'easy' ? 30 : 45;
}

/** 기어 나이트 slash: windup 36 + 12i(위치 오름차순). */
export function gearSlashWindup(index: number): number {
  return 36 + index * 12;
}

/** 보이드 collapse: 폭발탄 수 18 + bonus(0/3/6/10). */
export function voidBlastCount(difficulty: Difficulty): number {
  const bonus = difficulty === 'easy' ? 0 : difficulty === 'normal' ? 3 : difficulty === 'hard' ? 6 : 10;
  return 18 + bonus;
}

/** 보이드 collapse: 폭발탄 속도 1.9 × speedMul(0.86/1/1.1/1.18). */
export function voidBlastSpeed(difficulty: Difficulty): number {
  const mul = difficulty === 'easy' ? 0.86 : difficulty === 'normal' ? 1 : difficulty === 'hard' ? 1.1 : 1.18;
  return 1.9 * mul;
}

/** 보이드 collapse: 피해(어려움·불가능 2, 그 외 1). */
export function voidBlastDamage(difficulty: Difficulty): 1 | 2 {
  return difficulty === 'hard' || difficulty === 'impossible' ? 2 : 1;
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. 기하 유틸
// ─────────────────────────────────────────────────────────────────────────────

export function distanceToSegment(px: number, py: number, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : clamp(((px - a.x) * dx + (py - a.y) * dy) / len2, 0, 1);
  return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
}

export function distanceToPolyline(px: number, py: number, points: Vec2[]): number {
  let best = Infinity;
  for (let i = 0; i < points.length - 1; i += 1) {
    best = Math.min(best, distanceToSegment(px, py, points[i], points[i + 1]));
  }
  return best;
}

export function insetFromWall(p: Vec2): number {
  return Math.min(p.x, p.y, MIRROR_ARENA.w - p.x, MIRROR_ARENA.h - p.y);
}

let uidSeed = 0;
function nextUid(): number {
  uidSeed += 1;
  return uidSeed;
}

export function resetMirrorUid(n = 0): void {
  uidSeed = n;
}

export function entityAnchor(entity: MirrorEntityId, cloneCount: 1 | 2): Vec2 {
  if (entity === 'body') return { ...MIRROR_BODY };
  if (cloneCount === 1) return { ...MIRROR_CLONE_ANCHORS[1] };
  return { ...MIRROR_CLONE_ANCHORS[entity === 'clone1' ? 1 : 2] };
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. C1 — 크로노 원형 탄막
// ─────────────────────────────────────────────────────────────────────────────

/**
 * C1 공격 1회.
 *
 * 원본 `spawnAttack('radial')`은 본체 위치에서 링을 발사하고, 링마다
 * `offset = ring × (2π/(count×2)) + tick × 0.03`으로 각도를 비튼다. 미러는 결정론을 위해
 * `tick` 대신 **예고 시작 프레임**을 같은 식에 넣는다(같은 시간표면 항상 같은 탄막).
 * 탄환은 유도하지 않고 발사 벡터로만 나아간다(원본 `homing: 0`).
 */
export function makeC1(
  entity: MirrorEntityId,
  warnStart: number,
  difficulty: Difficulty,
  stage: number,
  cloneCount: 1 | 2,
): MirrorUnit {
  const anchor = entityAnchor(entity, cloneCount);
  const count = chronoRadialCount(difficulty, stage);
  const rings = chronoRadialRings(difficulty, stage);
  const speeds = chronoRadialSpeeds(difficulty, stage);
  const waves: MirrorRingWave[] = [];
  for (let ring = 0; ring < rings; ring += 1) {
    waves.push({
      count,
      offset: ring * (TAU / (count * 2)) + warnStart * 0.03,
      speed: speeds[Math.min(ring, speeds.length - 1)],
      bulletR: ring === 1 ? MIRROR_C_BULLET_R_MID : MIRROR_C_BULLET_R,
    });
  }
  const ring: MirrorRing = { kind: 'ring', cx: anchor.x, cy: anchor.y, waves };
  // 수명은 원본처럼 "모든 탄환이 화면 밖으로 나갈 때까지" — 수·각도·속도·반지름·피해는 원본 그대로다.
  const life = mirrorC1LifeFrames(ring);
  return {
    uid: nextUid(),
    id: 'C1',
    entity,
    warnStart,
    warnFrames: MIRROR_C_WARN,
    warning: ring,
    hit: ring,
    activations: [{ start: warnStart + MIRROR_C_WARN, frames: life, damage: 1 }],
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. G1 — 기어 나이트 검격
// ─────────────────────────────────────────────────────────────────────────────

/**
 * 검격 띠 위치 — 원본 `planSlashPositions`의 **의도를 결정론으로 옮긴 것**.
 *
 * 원본은 조준 창을 `waves + 1`조각으로 나눠 무작위로 고른다(최소 간격 65px 보장).
 * 미러는 같은 창을 균등 분할해 각 띠를 조각 중앙에 놓는다 — 최소 간격은
 * `창 폭 / waves`(수평 340/4 = 85px, 수직 340/4 = 85px)로 항상 65px 이상이다.
 *
 * Beta 6.3.0 P1(CMD-20261224-008, 승찬님 #7905 "레이저패턴에서 각 레이저 사이 간격을 조금 넓히는게 좋겠어"):
 * 미러 전용 분할 창을 300→340px로 넓혔다. 띠 폭·웨이브 수·windup·잔류·피해는 원본 그대로다.
 * - 쉬움: 중심 170 · 빈 간격 107 · 통과 폭(지름 14 제외) 93px
 * - 보통: 중심 113.3 · 빈 간격 64.3 · 통과 폭 50.3px
 * - 어려움·불가능: 중심 85 · 빈 간격 46 · 통과 폭 32px (330·360 대신 340 채택)
 * 바깥 여백은 108→93px로 다소 줄어(가장자리 압박 보완) 벽·모서리 겹침은 별도 시나리오로 검증한다.
 */
export const MIRROR_G1_SPAN = 340;

export function gearSlashPositions(waves: number, vertical: boolean, playerX: number): number[] {
  const horizontalMin = (ARENA.w - MIRROR_G1_SPAN) / 2; // 70
  const horizontalMax = horizontalMin + MIRROR_G1_SPAN; // 410
  const minPos = vertical ? 60 : horizontalMin;
  const maxPos = vertical ? ARENA.w - 60 : horizontalMax;
  let lo = minPos;
  let hi = maxPos;
  if (vertical) {
    const span = Math.min(maxPos - minPos, Math.max(MIRROR_G1_SPAN, (waves - 1) * 65));
    const center = clamp(playerX, minPos + span / 2, maxPos - span / 2);
    lo = center - span / 2;
    hi = center + span / 2;
  }
  const step = (hi - lo) / waves;
  const out: number[] = [];
  for (let i = 0; i < waves; i += 1) out.push(lo + step * (i + 0.5));
  return out.sort((a, b) => a - b);
}

/** 미러 검격의 방향 — 같은 판에서 수평/수직을 번갈아 쓴다(결정론). */
export function gearSlashOrientation(index: number): 'h' | 'v' {
  return index % 2 === 0 ? 'h' : 'v';
}

/** G1 공격 1회의 띠 목록을 만든다(분신 복제는 이 목록을 그대로 재사용한다). */
export function gearSlashBars(
  difficulty: Difficulty,
  vertical: boolean,
  playerX: number,
): MirrorSlashBar[] {
  const waves = gearSlashWaves(difficulty);
  const half = gearSlashWidth(difficulty) / 2;
  const orient: 'h' | 'v' = vertical ? 'v' : 'h';
  return gearSlashPositions(waves, vertical, playerX).map((pos) => ({ orient, pos, half }));
}

/**
 * G1 공격 1회.
 *
 * 원본 수치: 웨이브 easy 2·normal 3·hard/impossible 4, 폭 63/49/39, windup 36+12i,
 * 잔류 30f(easy)·45f(그 외), 피해 2. `bars`를 주면 그 띠를 그대로 쓴다(분신 복제).
 */
export function makeG1(
  entity: MirrorEntityId,
  warnStart: number,
  difficulty: Difficulty,
  vertical: boolean,
  playerX: number,
  barsOverride?: MirrorSlashBar[],
): MirrorUnit {
  const bars = (barsOverride ?? gearSlashBars(difficulty, vertical, playerX)).map((b) => ({ ...b }));
  const residue = gearSlashResidue(difficulty);
  const activations: MirrorActivation[] = bars.map((_, index) => ({
    start: warnStart + gearSlashWindup(index),
    frames: residue,
    damage: 2,
    segment: index,
  }));
  const geom: MirrorSlashes = { kind: 'slashes', bars };
  return {
    uid: nextUid(),
    id: 'G1',
    entity,
    warnStart,
    warnFrames: gearSlashWindup(bars.length - 1),
    warning: geom,
    hit: geom,
    activations,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 7. V1 — 보이드 특이점
// ─────────────────────────────────────────────────────────────────────────────

/** V1 생성 위치 — 쉬움·보통은 제 개체 위치, 어려움·불가능은 플레이어 머리 위(80px 클램프). */
export function singularityCenter(
  entity: MirrorEntityId,
  difficulty: Difficulty,
  cloneCount: 1 | 2,
  player: Vec2,
): Vec2 {
  const aimed = difficulty === 'hard' || difficulty === 'impossible';
  if (!aimed || entity !== 'body') return entityAnchor(entity, cloneCount);
  return {
    x: clamp(player.x, 80, MIRROR_ARENA.w - 80),
    y: clamp(player.y - 40, 80, MIRROR_ARENA.h - 80),
  };
}

/**
 * V1 공격 1회 — 원본 `collapse`의 차지 120f를 **예고로 그대로** 쓴다(GPT 조건 ④).
 * 폭발탄 18+bonus발이 4방향(45/135/225/315°) ±15° 통로를 비우고 퍼진다. 파편 6개 피해 1.
 */
export function makeV1(
  entity: MirrorEntityId,
  warnStart: number,
  difficulty: Difficulty,
  cloneCount: 1 | 2,
  player: Vec2,
): MirrorUnit {
  const c = singularityCenter(entity, difficulty, cloneCount, player);
  const geom: MirrorSingularity = {
    kind: 'singularity',
    cx: c.x,
    cy: c.y,
    startRadius: MIRROR_V_START_RADIUS,
    endRadius: MIRROR_V_END_RADIUS,
    gaps: [Math.PI / 4, (Math.PI * 3) / 4, (Math.PI * 5) / 4, (Math.PI * 7) / 4],
    gapHalf: (MIRROR_V_GAP_HALF_DEG * Math.PI) / 180,
    blastCount: voidBlastCount(difficulty),
    blastSpeed: voidBlastSpeed(difficulty),
    blastR: 5,
    shardCount: 6,
    shardSpeed: 0.5,
    shardR: 4,
  };
  const blastStart = warnStart + MIRROR_V_CHARGE;
  return {
    uid: nextUid(),
    id: 'V1',
    entity,
    warnStart,
    warnFrames: MIRROR_V_CHARGE,
    warning: geom,
    hit: geom,
    activations: [
      { start: blastStart, frames: MIRROR_V_BLAST_LIFE, damage: voidBlastDamage(difficulty), role: 'blast' },
      { start: blastStart, frames: MIRROR_V_SHARD_LIFE, damage: 1, role: 'shard' },
    ],
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 8. M1 — 깨진 거울 (미러 고유)
// ─────────────────────────────────────────────────────────────────────────────

/** 한 줄 균열 — x 20..460을 22px 간격으로 끊고 y를 ±5px 흔든다(기존 평행형). */
function crackLine(spine: number, phase: number): Vec2[] {
  const points: Vec2[] = [];
  for (let x = MIRROR_M_SIDE_INSET; x <= ARENA.w - MIRROR_M_SIDE_INSET; x += 22) {
    const i = (x - MIRROR_M_SIDE_INSET) / 22;
    // 유리 금은 매듭이 진다 — 사인 곡선이 아니라 **번갈아 꺾이는 톱니**로 그린다.
    const sign = i % 2 === 0 ? 1 : -1;
    const y = spine + MIRROR_M_JITTER * sign * (0.6 + 0.4 * Math.sin(i * 2.3 + phase));
    points.push({ x, y });
  }
  return points;
}

/** 플레이어 반쪽·거울 반쪽의 균열 중심선(위→아래 순서는 화면 기준, 평행형 비교 기준). */
export function mirrorCrackSpines(playerSide: 'top' | 'bottom'): { player: number[]; mirror: number[] } {
  const top = [...MIRROR_M_TOP_SPINES];
  const bottom = top.map((y) => ARENA.h - y).reverse();
  return playerSide === 'top' ? { player: top, mirror: bottom } : { player: bottom, mirror: top };
}

// ── 균열 템플릿 (정규 좌표 = 위쪽 반쪽, x 20..460 · y 26..230) ──────────────
// 모든 템플릿은 결정론적(변형 번호만 사용)이며, 인접 균열 간격과 통로는 하네스로 검증한다.
// 플레이어가 아래쪽이면 y → 480 − y로 통째로 뒤집어 사용한다.

const CRACK_Y_MIN = 26;
const CRACK_Y_MAX = 230;
const CRACK_X_MIN = 20;
const CRACK_X_MAX = 460;

interface CrackTemplate {
  lines: Vec2[][];
  impact?: Vec2;
}

function clampCrackPoint(x: number, y: number): Vec2 {
  return { x: Math.min(CRACK_X_MAX, Math.max(CRACK_X_MIN, x)), y: Math.min(CRACK_Y_MAX, Math.max(CRACK_Y_MIN, y)) };
}

/** 두 점을 잇는 톱니 균열(가로·대각通用). steps개의 점, 수직 방향으로 ±amp 톱니. */
function jaggedLine(from: Vec2, to: Vec2, steps: number, amp: number, phase: number, kinkAt = -1, kinkOffset = 0): Vec2[] {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const points: Vec2[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const sign = i % 2 === 0 ? 1 : -1;
    // 시작점·끝점은 정확히 앵커(충격점·분기 시작점)에 둔다 — 가지가 주 균열에서 떠 보이지 않게.
    const wobble = i === 0 || i === steps ? 0 : amp * sign * (0.55 + 0.45 * Math.sin(i * 1.9 + phase));
    let kink = 0;
    if (kinkAt >= 0 && t >= kinkAt) {
      // 꺾임 — kinkAt 이후 오프셋이 한쪽으로 꺾여 유지된다(불규칙형).
      const fade = Math.min(1, (t - kinkAt) / 0.06);
      kink = kinkOffset * fade;
    }
    const off = wobble + kink;
    points.push(clampCrackPoint(from.x + dx * t + nx * off, from.y + dy * t + ny * off));
  }
  return points;
}

/** 레이: 충격점에서 목표 방향으로 나가는 톱니 균열. */
function rayLine(impact: Vec2, angle: number, length: number, steps: number, amp: number, phase: number): Vec2[] {
  const to = { x: impact.x + Math.cos(angle) * length, y: impact.y + Math.sin(angle) * length };
  return jaggedLine(impact, to, steps, amp, phase);
}

function crackTemplate(form: MirrorCrackForm, variant: number): CrackTemplate {
  const v = Math.abs(Math.floor(variant)) % 4;
  if (form === 'parallel') {
    return { lines: [...MIRROR_M_TOP_SPINES].map((spine, i) => crackLine(spine, 0.6 + i * 1.7 + v * 0.9)) };
  }
  if (form === 'irregular') {
    // 불규칙형 — 길이·각도·꺾임이 서로 다른 비대칭 균열 3줄. 간격은 ~78px 이상 유지.
    const s = (v - 1) * 2;
    return {
      lines: [
        jaggedLine({ x: 20, y: 56 + s }, { x: 446, y: 68 + s }, 20, 4, 0.7 + v),
        jaggedLine({ x: 20, y: 146 - s }, { x: 460, y: 134 - s }, 21, 5, 1.9 + v, 0.52, 6),
        jaggedLine({ x: 38, y: 222 + s }, { x: 460, y: 226 + s }, 20, 3.5, 3.1 + v, 0.36, -5),
      ],
    };
  }
  if (form === 'radial') {
    // 방사형 — 충격점 하나에서 위쪽 반원으로 뻗는 5줄. 충격점은 분할선 근처(아래쪽).
    const ix = 240 + (v - 1) * 18;
    const impact = { x: ix, y: 214 };
    const tilt = (v - 1) * 0.035;
    const angles = [Math.PI + 0.18, Math.PI + 0.66, -Math.PI / 2, -0.66, -0.18].map((a) => a + tilt);
    const lines = angles.map((a, i) => {
      // 충격점에서 화면 경계까지 충분히 길게(최대 260px) 뻗되 clamp로 반쪽 안에 머문다.
      return rayLine(impact, a, 260, 12, 3, 0.5 + i * 1.3 + v);
    });
    return { lines, impact };
  }
  if (form === 'branch') {
    // 분기형 — 주 균열(완만한 대각)에서 작은 균열 3개가 갈라진다.
    const s = (v - 1) * 6;
    const main = jaggedLine({ x: 20, y: 168 + s }, { x: 460, y: 114 + s }, 22, 4, 0.9 + v);
    const mid = (t: number): Vec2 => {
      const i = Math.min(main.length - 1, Math.round(t * (main.length - 1)));
      return main[i];
    };
    const a = mid(0.28);
    const b = mid(0.62);
    const c = mid(0.8);
    const branchA = jaggedLine(a, { x: a.x - 48 - s, y: 76 }, 6, 2.5, 1.3 + v);
    const branchB = jaggedLine(b, { x: b.x + 54 + s, y: 58 }, 6, 2.5, 2.7 + v);
    const branchC = jaggedLine(c, { x: c.x + 56, y: 192 + s }, 5, 2.5, 4.1 + v);
    return { lines: [main, branchA, branchB, branchC] };
  }
  // cross — 서로 다른 두 대각 균열이 교차하고, 교차점에서 분할선 쪽으로 줄기 균열이 뻗는다.
  const s = (v - 1) * 5;
  const d1 = jaggedLine({ x: 20, y: 56 + s }, { x: 460, y: 200 + s }, 22, 4, 0.6 + v);
  const d2 = jaggedLine({ x: 20, y: 200 + s }, { x: 460, y: 56 + s }, 22, 4, 2.4 + v);
  const cross = { x: 240, y: 128 + s };
  const stem = jaggedLine(cross, { x: 240, y: 228 }, 5, 2.5, 3.3 + v);
  return { lines: [d1, d2, stem], impact: cross };
}

/** 형태별 균열 줄 수(검증기·테스트 공용). */
export function mirrorCrackFormLines(form: MirrorCrackForm): number {
  return crackTemplate(form, 0).lines.length;
}

/** M1 형태 기본값(난이도별 대표 형태). easy 불규칙 → normal 방사 → hard 분기 → impossible 교차. */
export const MIRROR_M1_FORM_BY_DIFFICULTY: Record<Difficulty, MirrorCrackForm> = {
  easy: 'irregular',
  normal: 'radial',
  hard: 'branch',
  impossible: 'cross',
};

/** 무한모드 사이클별 M1 형태 — 검증된 형태를 점진적으로 순환하고 변형 번호를 올린다. */
export function mirrorEndlessM1Form(cycle: number): { form: MirrorCrackForm; variant: number } {
  if (cycle <= 3) return { form: 'irregular', variant: 0 };
  const ladder: MirrorCrackForm[] = ['radial', 'branch', 'cross'];
  if (cycle <= 6) return { form: ladder[cycle - 4], variant: 0 };
  const idx = (cycle - 3) % 4;
  return { form: MIRROR_CRACK_FORMS.filter((f) => f !== 'parallel')[idx], variant: Math.floor((cycle - 3) / 4) };
}

/**
 * M1 공격 1회.
 *
 * - 수평 분할 y=240, 예고 시작 시점 플레이어가 있던 반쪽을 `side`로 **고정**한다(GPT 조건 ①).
 * - 거울 반쪽에 균열(형태별 템플릿)이 생기고(예고 0~24f), 플레이어 반쪽에는 y' = 480 − y로 반전한
 *   점선 예고가 24~48f에 나타난다. 48~72f는 최종 회피 구간.
 * - 72f 뒤 플레이어 반쪽 균열이 34f 판정(피해 2). 어려움·불가능은 12f 뒤 거울 반쪽도 34f 판정.
 * - 균열 형태는 `form`(기본: 난이도별 대표 형태)·`variant`로 결정론적으로 정해진다.
 */
export function makeM1(
  warnStart: number,
  difficulty: Difficulty,
  player: Vec2,
  split = MIRROR_M_SPLIT,
  opts: { form?: MirrorCrackForm; variant?: number } = {},
): MirrorUnit {
  const playerSide: 'top' | 'bottom' = player.y >= split ? 'bottom' : 'top';
  const form = opts.form ?? MIRROR_M1_FORM_BY_DIFFICULTY[difficulty];
  const variant = opts.variant ?? 0;
  const tpl = crackTemplate(form, variant);
  const flip = (p: Vec2): Vec2 => ({ x: p.x, y: playerSide === 'top' ? p.y : ARENA.h - p.y });
  const lines = tpl.lines.map((line) => line.map(flip));
  // 거울 반쪽 균열은 플레이어 반쪽 균열을 y' = 480 − y로 뒤집은 **같은 점**이다.
  // (따로 흔들면 "반전해서 따라온다"가 수치로 성립하지 않는다 — 검증 규칙 M1-반전)
  const sourceLines = lines.map((line) => line.map((p) => ({ x: p.x, y: ARENA.h - p.y })));
  const impact = tpl.impact ? flip(tpl.impact) : undefined;
  const geom: MirrorCracks = {
    kind: 'cracks',
    lines,
    sourceLines,
    split,
    half: MIRROR_M_HALF,
    side: playerSide,
    form,
    variant,
    impact,
  };
  const first = warnStart + MIRROR_M_WARN;
  const activations: MirrorActivation[] = [
    { start: first, frames: MIRROR_M_ACTIVE, damage: 2, role: 'player' },
  ];
  if (difficulty === 'hard' || difficulty === 'impossible') {
    activations.push({
      start: first + MIRROR_M_ACTIVE + MIRROR_M_SECOND_DELAY,
      frames: MIRROR_M_ACTIVE,
      damage: 2,
      role: 'mirror',
    });
  }
  return {
    uid: nextUid(),
    id: 'M1',
    entity: 'body',
    warnStart,
    warnFrames: MIRROR_M_WARN,
    warning: geom,
    hit: geom,
    activations,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 9. 판정 — 예고 도형과 판정 도형이 같은 데이터를 쓴다
// ─────────────────────────────────────────────────────────────────────────────

/** 활성 인덱스(없으면 -1). */
export function mirrorActivationIndex(unit: MirrorUnit, t: number): number {
  for (let i = 0; i < unit.activations.length; i += 1) {
    const a = unit.activations[i];
    if (t >= a.start && t < a.start + a.frames) return i;
  }
  return -1;
}

function withinGap(angle: number, gaps: number[], gapHalf: number): boolean {
  for (const gap of gaps) {
    const diff = Math.abs(((angle - gap + Math.PI * 3) % TAU) - Math.PI);
    if (diff < gapHalf) return true;
  }
  return false;
}

export interface MirrorBullet {
  x: number;
  y: number;
  r: number;
}

/**
 * 원본 Chrono `offscreen()`과 같은 조건 — 화면 밖 ±60px를 벗어나면 제거한다.
 * 판정·그리기 모두 이 함수를 거치므로 화면 밖 탄환은 그려지지도, 맞지도 않는다.
 */
export function mirrorBulletOffscreen(x: number, y: number): boolean {
  const m = MIRROR_C_OFFSCREEN_MARGIN;
  return x < -m || x > ARENA.w + m || y < -m || y > ARENA.h + m;
}

/** 이 프레임에 살아 있는 C1 탄환(그리기·판정·계측 공용). */
export function mirrorRingBullets(geom: MirrorRing, t: number, start: number): MirrorBullet[] {
  const dt = t - start;
  if (dt < 0) return [];
  const out: MirrorBullet[] = [];
  for (const wave of geom.waves) {
    for (let i = 0; i < wave.count; i += 1) {
      const a = wave.offset + (i / wave.count) * TAU;
      const x = geom.cx + Math.cos(a) * wave.speed * dt;
      const y = geom.cy + Math.sin(a) * wave.speed * dt;
      if (mirrorBulletOffscreen(x, y)) continue;
      out.push({ x, y, r: wave.bulletR });
    }
  }
  return out;
}

/**
 * C1 탄환이 모두 화면 밖으로 나가기까지 걸리는 프레임(원본의 매 프레임 이동·제거 순서를 그대로 센다).
 * 모든 파동의 모든 탄환 중 가장 늦게 나가는 탄환 기준이며, 1 이상이다.
 */
export function mirrorC1LifeFrames(geom: MirrorRing): number {
  let worst = 1;
  for (const wave of geom.waves) {
    for (let i = 0; i < wave.count; i += 1) {
      const a = wave.offset + (i / wave.count) * TAU;
      const vx = Math.cos(a) * wave.speed;
      const vy = Math.sin(a) * wave.speed;
      let x = geom.cx;
      let y = geom.cy;
      let steps = 0;
      while (!mirrorBulletOffscreen(x, y) && steps < 4000) {
        x += vx;
        y += vy;
        steps += 1;
      }
      worst = Math.max(worst, steps);
    }
  }
  return worst;
}

/** 이 프레임에 살아 있는 V1 탄환(폭발탄 또는 파편). */
export function mirrorSingularityBullets(
  geom: MirrorSingularity,
  t: number,
  start: number,
  role: 'blast' | 'shard',
): MirrorBullet[] {
  const dt = t - start;
  if (dt < 0) return [];
  const out: MirrorBullet[] = [];
  if (role === 'blast') {
    for (let i = 0; i < geom.blastCount; i += 1) {
      const a = (i / geom.blastCount) * TAU;
      if (withinGap(a, geom.gaps, geom.gapHalf)) continue;
      const d = geom.blastSpeed * dt + MIRROR_V_BLAST_DELAY;
      out.push({ x: geom.cx + Math.cos(a) * d, y: geom.cy + Math.sin(a) * d, r: geom.blastR });
    }
  } else {
    for (let i = 0; i < geom.shardCount; i += 1) {
      const a = (i / geom.shardCount) * TAU + 0.3;
      const d = geom.shardSpeed * dt + 30;
      out.push({ x: geom.cx + Math.cos(a) * d, y: geom.cy + Math.sin(a) * d, r: geom.shardR });
    }
  }
  return out;
}

/**
 * 활성 판정까지의 **부호 있는 거리**(px). 0 이하면 피격, 양수면 그만큼 여유.
 * 비활성이면 `Infinity`. 하네스의 통로 계측과 실제 피격 판정이 이 함수 하나를 같이 쓴다.
 */
export function mirrorUnitDistance(
  unit: MirrorUnit,
  index: number,
  t: number,
  px: number,
  py: number,
  pr = MIRROR_PLAYER_RADIUS,
): number {
  const act = unit.activations[index];
  if (!act) return Infinity;
  const hit = unit.hit;

  if (hit.kind === 'band') {
    const d = hit.orient === 'h' ? Math.abs(py - hit.pos) : Math.abs(px - hit.pos);
    return d - (hit.half + pr);
  }

  if (hit.kind === 'poly') {
    const points = act.segment === undefined ? hit.points : [hit.points[act.segment], hit.points[act.segment + 1]];
    return distanceToPolyline(px, py, points) - (hit.half + pr);
  }

  if (hit.kind === 'slashes') {
    const bar = hit.bars[act.segment ?? 0];
    if (!bar) return Infinity;
    const d = bar.orient === 'h' ? Math.abs(py - bar.pos) : Math.abs(px - bar.pos);
    return d - (bar.half + pr);
  }

  if (hit.kind === 'cracks') {
    const lines = act.role === 'mirror' ? hit.sourceLines : hit.lines;
    let best = Infinity;
    for (const line of lines) best = Math.min(best, distanceToPolyline(px, py, line));
    return best - (hit.half + pr);
  }

  if (hit.kind === 'ring') {
    let best = Infinity;
    for (const b of mirrorRingBullets(hit, t, act.start)) {
      best = Math.min(best, Math.hypot(b.x - px, b.y - py) - (b.r + pr));
    }
    return best;
  }

  // singularity
  const role = act.role === 'shard' ? 'shard' : 'blast';
  let best = Infinity;
  for (const b of mirrorSingularityBullets(hit, t, act.start, role)) {
    best = Math.min(best, Math.hypot(b.x - px, b.y - py) - (b.r + pr));
  }
  return best;
}

/** 이 프레임에 이 유닛의 가장 가까운 위험까지의 거리(활성 구간 중 최솟값). */
export function mirrorUnitFrameDistance(
  unit: MirrorUnit,
  t: number,
  px: number,
  py: number,
  pr = MIRROR_PLAYER_RADIUS,
): number {
  let best = Infinity;
  for (let i = 0; i < unit.activations.length; i += 1) {
    const a = unit.activations[i];
    if (t < a.start || t >= a.start + a.frames) continue;
    best = Math.min(best, mirrorUnitDistance(unit, i, t, px, py, pr));
  }
  return best;
}

export interface MirrorHitResult {
  damage: number;
  uids: number[];
}

/** 플레이어 중심·반지름에 대한 피해. 같은 프레임 여러 판정이 겹쳐도 최대 피해 1회. */
export function mirrorHitTest(
  program: MirrorProgram,
  t: number,
  px: number,
  py: number,
  pr = MIRROR_PLAYER_RADIUS,
): MirrorHitResult {
  let damage = 0;
  const uids: number[] = [];
  for (const unit of program.units) {
    for (let i = 0; i < unit.activations.length; i += 1) {
      const a = unit.activations[i];
      if (t < a.start || t >= a.start + a.frames) continue;
      if (mirrorUnitDistance(unit, i, t, px, py, pr) <= 0) {
        uids.push(unit.uid);
        damage = Math.max(damage, a.damage);
        break;
      }
    }
  }
  return { damage, uids };
}

export function mirrorDangerousAt(
  program: MirrorProgram,
  t: number,
  px: number,
  py: number,
  pr = MIRROR_PLAYER_RADIUS,
): boolean {
  return mirrorHitTest(program, t, px, py, pr).damage > 0;
}

// ─────────────────────────────────────────────────────────────────────────────
// 10. 예고 생존 구간·계측
// ─────────────────────────────────────────────────────────────────────────────

/** 계수용 예고 구간 [warnStart, warnStart + warnFrames). */
export function mirrorWarningCounted(unit: MirrorUnit, t: number): boolean {
  return t >= unit.warnStart && t < unit.warnStart + unit.warnFrames;
}

/**
 * 그리기용 예고 생존 구간.
 * M1은 2단(거울 반쪽) 판정이 시작될 때까지 균열을 남겨 "양쪽이 깨진다"를 보여 준다.
 */
export function mirrorWarningAlive(unit: MirrorUnit, t: number): boolean {
  if (t < unit.warnStart) return false;
  if (t < unit.warnStart + unit.warnFrames) return true;
  if (unit.id !== 'M1') return false;
  // 예고가 끝난 뒤에도 거울 반쪽 균열은 **마지막 판정이 끝날 때까지** 남긴다.
  // "반대편 거울의 금을 따라 내 쪽이 깨진다"를 판정 순간에도 볼 수 있게 한다.
  const last = unit.activations[unit.activations.length - 1];
  return t < last.start + last.frames;
}

export function mirrorConcurrentAttacks(program: MirrorProgram, t: number): number {
  return program.units.filter((u) => mirrorActivationIndex(u, t) >= 0).length;
}

export interface MirrorWaveTiming {
  wave: number;
  /** 블록에서 가장 먼저 발사(판정 시작)하는 유닛의 발사 시각. */
  fireStart: number;
  /** 블록에서 마지막으로 발사하는 유닛의 발사 시각 — 이 시각 전까지는 분신 지연 발사가 남아 있다. */
  fireEnd: number;
}

/** 블록(웨이브)별 발사 시작·완료 시각(그리기·검증 공용). */
export function mirrorWaveTimings(program: MirrorProgram): MirrorWaveTiming[] {
  const map = new Map<number, { fireStart: number; fireEnd: number }>();
  for (const u of program.units) {
    if (u.activations.length === 0) continue;
    const wave = u.wave ?? 0;
    const starts = u.activations.map((a) => a.start);
    const lo = Math.min(...starts);
    const hi = Math.max(...starts);
    const cur = map.get(wave);
    if (!cur) map.set(wave, { fireStart: lo, fireEnd: hi });
    else {
      cur.fireStart = Math.min(cur.fireStart, lo);
      cur.fireEnd = Math.max(cur.fireEnd, hi);
    }
  }
  return [...map.entries()].map(([wave, v]) => ({ wave, ...v })).sort((a, b) => a.wave - b.wave);
}

export interface MirrorConcurrencyBreakdown {
  /** 현재(새로 진행되는) 판정 활성 유닛 수. */
  current: number;
  /** 이전 블록에서 발사된 뒤 이동만 하는 C1 잔존 탄 유닛 수. */
  residualC1: number;
  /** 전체 판정 활성 유닛 수(current + residualC1). */
  total: number;
  /** 이 프레임까지 발사를 시작한 가장 최근 웨이브(없으면 -1). */
  latestWave: number;
}

/**
 * 프레임 t의 동시 공격 분해(Beta 6.3.0 P2 — 잔존 탄 예외 규칙).
 *
 * 잔존 C1 유닛의 정의(GPT CMD-20261224-008 확정):
 * - **이전 블록에서 발사된** C1 탄환이 이동만 하고 있고,
 * - 그 유닛(웨이브)에서 앞으로 추가 탄환이 발사되지 않는(분신 지연 발사를 포함해 발사가 끝난) 경우.
 * 현재 웨이브의 판정 활성 유닛이나 분신 발사가 남아 있는 웨이브는 잔존으로 분류하지 않는다.
 * wave가 없는 직접 생성 프로그램은 모두 wave 0으로 보고 잔존 0으로 계산한다.
 */
export function mirrorConcurrencyAt(program: MirrorProgram, t: number): MirrorConcurrencyBreakdown {
  const timings = mirrorWaveTimings(program);
  let latestWave = -1;
  let latestFireStart = -Infinity;
  for (const w of timings) {
    if (w.fireStart > t) continue;
    if (w.fireStart > latestFireStart || (w.fireStart === latestFireStart && w.wave > latestWave)) {
      latestFireStart = w.fireStart;
      latestWave = w.wave;
    }
  }
  const byWave = new Map(timings.map((w) => [w.wave, w] as const));
  let current = 0;
  let residualC1 = 0;
  for (const u of program.units) {
    if (mirrorActivationIndex(u, t) < 0) continue;
    if (u.id === 'C1') {
      const wave = u.wave ?? 0;
      const wt = byWave.get(wave);
      const superseded = latestWave >= 0 && wave !== latestWave && wt !== undefined && wt.fireStart <= t;
      const firingComplete = wt !== undefined && t >= wt.fireEnd;
      if (superseded && firingComplete) {
        residualC1 += 1;
        continue;
      }
    }
    current += 1;
  }
  return { current, residualC1, total: current + residualC1, latestWave };
}

export function mirrorConcurrentWarnings(program: MirrorProgram, t: number): number {
  return program.units.filter((u) => mirrorWarningCounted(u, t)).length;
}

export function mirrorEntityCount(program: MirrorProgram): number {
  return 1 + program.cloneCount;
}

export function mirrorWarningStarts(program: MirrorProgram): number[] {
  return [...new Set(program.units.map((u) => u.warnStart))].sort((a, b) => a - b);
}

export function mirrorWarningCap(difficulty: Difficulty, cycle = 1): number {
  if (cycle >= 4) return 4;
  if (difficulty === 'easy') return 1;
  if (difficulty === 'normal') return 2;
  if (difficulty === 'hard') return 3;
  return 4;
}

export interface MirrorRunState {
  program: MirrorProgram;
  clock: number;
  pausedFrames: number;
}

export function createMirrorRun(program: MirrorProgram): MirrorRunState {
  return { program, clock: 0, pausedFrames: 0 };
}

export function stepMirrorRun(run: MirrorRunState, paused = false): number {
  if (paused) run.pausedFrames += 1;
  else run.clock += 1;
  return run.clock;
}

// ─────────────────────────────────────────────────────────────────────────────
// 11. 단계 구성 — 1단계 C1 → 2단계 G1 → 3단계 V1 → 4단계 M1 + 혼합
// ─────────────────────────────────────────────────────────────────────────────

export interface MirrorBlock {
  id: MirrorAttackId;
  entities: MirrorEntityId[];
  /** 직전 블록 마지막 판정 종료 뒤 쉬는 프레임. 음수면 의도적으로 겹친다. */
  rest: number;
  /** G1 방향(수평/수직). 블록마다 번갈아 쓴다. */
  vertical?: boolean;
  /** G1 띠를 분신들이 그대로 복사한다(본체 띠 재사용). */
  copyBars?: boolean;
}

export interface MirrorStagePlan {
  key: string;
  difficulty: Difficulty;
  stage: 1 | 2 | 3 | 4;
  cycle: number;
  window: number;
  delta?: number;
  cloneCount?: 1 | 2;
  blocks: MirrorBlock[];
}

const block = (id: MirrorAttackId, entities: MirrorEntityId[], rest: number, extra: Partial<MirrorBlock> = {}): MirrorBlock => ({
  id,
  entities,
  rest,
  ...extra,
});

/**
 * 16개 난이도×단계 표.
 * 구성 원칙: 1단계 C1 단독 소개 / 2단계 G1 / 3단계 V1(동시 1개) / 4단계 M1 + 혼합.
 * 수치는 `tests/mirrorDodgeHarness.ts`의 40px 통로·생존 계측으로 확인한다.
 */
export const MIRROR_STAGE_PLANS: MirrorStagePlan[] = [
  // ── 쉬움: 같은 공격을 반복해 몸으로 익힌다. Δ52, 분신 1. (CMD-20261222-003 B1: 같은 패턴 반복·단순 대기 감소)
  {
    key: 'easy-1',
    difficulty: 'easy',
    stage: 1,
    cycle: 1,
    window: MIRROR_WINDOW.normal,
    blocks: [
      block('C1', ['body', 'clone1'], 0),
      block('C1', ['body', 'clone1'], 113),
    ],
  },
  {
    key: 'easy-2',
    difficulty: 'easy',
    stage: 2,
    cycle: 1,
    window: MIRROR_WINDOW.normal,
    blocks: [
      block('G1', ['body', 'clone1'], 0, { vertical: false, copyBars: true }),
      block('G1', ['body', 'clone1'], 10, { vertical: true, copyBars: true }),
      block('G1', ['body'], 8, { vertical: false }),
      block('G1', ['body'], 4, { vertical: true }),
    ],
  },
  {
    key: 'easy-3',
    difficulty: 'easy',
    stage: 3,
    cycle: 1,
    window: MIRROR_WINDOW.normal,
    blocks: [
      block('V1', ['body'], 0),
      block('C1', ['body'], -100),
      block('V1', ['clone1'], -40),
    ],
  },
  {
    key: 'easy-4',
    difficulty: 'easy',
    stage: 4,
    cycle: 1,
    window: MIRROR_WINDOW.normal,
    blocks: [
      block('V1', ['body'], 0),
      block('C1', ['body'], -100),
      block('G1', ['body'], -110, { vertical: true }),
      block('M1', ['body'], -62),
    ],
  },
  // ── 보통: C1→G1→V1 소개 뒤 4종 혼합. Δ36. (학습 패턴 반복으로 빈 구간 축소)
  {
    key: 'normal-1',
    difficulty: 'normal',
    stage: 1,
    cycle: 1,
    window: MIRROR_WINDOW.normal,
    blocks: [
      block('C1', ['body', 'clone1'], 0),
      block('C1', ['body'], -116),
      block('C1', ['body', 'clone1'], 81),
    ],
  },
  {
    key: 'normal-2',
    difficulty: 'normal',
    stage: 2,
    cycle: 1,
    window: MIRROR_WINDOW.normal,
    blocks: [
      block('G1', ['body', 'clone1'], 0, { vertical: false, copyBars: true }),
      block('G1', ['body', 'clone1'], 20, { vertical: true, copyBars: true }),
      block('G1', ['body', 'clone1'], 7, { vertical: false, copyBars: true }),
    ],
  },
  {
    key: 'normal-3',
    difficulty: 'normal',
    stage: 3,
    cycle: 1,
    window: MIRROR_WINDOW.normal,
    blocks: [
      block('V1', ['body'], 0),
      block('C1', ['body'], -196),
      block('V1', ['clone1'], 0),
    ],
  },
  {
    key: 'normal-4',
    difficulty: 'normal',
    stage: 4,
    cycle: 1,
    window: MIRROR_WINDOW.normal,
    blocks: [
      block('G1', ['body'], 0, { vertical: true }),
      block('G1', ['body'], -81, { vertical: false }),
      block('V1', ['body'], -69),
      block('C1', ['body', 'clone1'], -196),
      block('M1', ['body'], 49),
    ],
  },
  // ── 어려움: 3단계부터 분신 2. 4단계는 4종 전부. Δ26. (학습 패턴 조합·반복 압박 강화)
  {
    key: 'hard-1',
    difficulty: 'hard',
    stage: 1,
    cycle: 1,
    window: MIRROR_WINDOW.normal,
    cloneCount: 1,
    blocks: [
      block('C1', ['body', 'clone1'], 0),
      block('C1', ['body'], -116),
      block('C1', ['body', 'clone1'], 46),
    ],
  },
  {
    key: 'hard-2',
    difficulty: 'hard',
    stage: 2,
    cycle: 1,
    window: MIRROR_WINDOW.normal,
    cloneCount: 1,
    blocks: [
      block('G1', ['body', 'clone1'], 0, { vertical: false, copyBars: true }),
      block('G1', ['body', 'clone1'], 15, { vertical: true, copyBars: true }),
      block('G1', ['body', 'clone1'], 6, { vertical: false, copyBars: true }),
    ],
  },
  {
    key: 'hard-3',
    difficulty: 'hard',
    stage: 3,
    cycle: 1,
    window: MIRROR_WINDOW.normal,
    cloneCount: 2,
    blocks: [
      block('V1', ['body'], 0),
      block('G1', ['body'], -196, { vertical: false }),
      block('C1', ['body'], -172),
      block('V1', ['clone1'], 0),
    ],
  },
  {
    key: 'hard-4',
    difficulty: 'hard',
    stage: 4,
    cycle: 1,
    window: MIRROR_WINDOW.normal,
    cloneCount: 2,
    blocks: [
      block('M1', ['body'], 0),
      block('G1', ['body', 'clone1'], -62, { vertical: true, copyBars: true }),
      block('V1', ['body'], -93),
      block('C1', ['body', 'clone1'], -183),
    ],
  },
  // ── 불가능: 창 540f. 4단계는 4종 + 분신 복제. Δ24. (반복·중첩 압박 강화)
  // CMD-20261222-004 P1: 고정 안전지역 절반 이하 보완 — impossible-1/2 C1 블록에 분신 발사체(1·2) 배치 추가·
  // 블록 배치(rest)만 조정. 원본 C1 수치·M1 교차형·G1 기하·Δ24·동시공격≤2·예고≥30f·완전 동일.
  {
    key: 'impossible-1',
    difficulty: 'impossible',
    stage: 1,
    cycle: 1,
    window: MIRROR_WINDOW.impossible,
    cloneCount: 2,
    blocks: [
      block('C1', ['body', 'clone1'], 0),
      block('G1', ['body'], -116, { vertical: true }),
      block('M1', ['body'], -72),
      block('C1', ['body'], -30),
      block('M1', ['body'], -73),
      block('C1', ['body', 'clone2'], -54),
    ],
  },
  {
    key: 'impossible-2',
    difficulty: 'impossible',
    stage: 2,
    cycle: 1,
    window: MIRROR_WINDOW.impossible,
    cloneCount: 2,
    blocks: [
      block('C1', ['body', 'clone1'], 0),
      block('M1', ['body'], -116),
      block('G1', ['body', 'clone1'], 74, { vertical: false, copyBars: true }),
      block('G1', ['body'], -60, { vertical: true }),
      block('G1', ['body'], -93, { vertical: false }),
    ],
  },
  {
    key: 'impossible-3',
    difficulty: 'impossible',
    stage: 3,
    cycle: 1,
    window: MIRROR_WINDOW.impossible,
    cloneCount: 2,
    blocks: [
      block('V1', ['body'], 0),
      block('G1', ['body'], -196, { vertical: false }),
      block('C1', ['body'], -172),
      block('V1', ['clone1'], 0),
      block('C1', ['body', 'clone1'], -196),
    ],
  },
  {
    key: 'impossible-4',
    difficulty: 'impossible',
    stage: 4,
    cycle: 1,
    window: MIRROR_WINDOW.impossible,
    cloneCount: 2,
    blocks: [
      block('C1', ['body', 'clone1'], 0),
      block('M1', ['body'], -116),
      block('G1', ['body', 'clone1'], 81, { vertical: true, copyBars: true }),
      block('V1', ['body'], -93),
      block('C1', ['body', 'clone1'], -172),
    ],
  },
];

/** 분신 수 — 3단계부터 2(어려움·불가능), 그 전에는 1. */
export function mirrorCloneCount(difficulty: Difficulty, stage: number, cycle = 1): 1 | 2 {
  if (cycle >= 4) return 2;
  if (difficulty === 'impossible') return 2;
  if (difficulty === 'hard' && stage >= 3) return 2;
  return 1;
}

export function mirrorTiming(difficulty: Difficulty): { window: number; warnDeadline: number; counter: number } {
  const window = difficulty === 'impossible' ? MIRROR_WINDOW.impossible : MIRROR_WINDOW.normal;
  return { window, warnDeadline: window - MIRROR_COUNTER_RESERVE, counter: MIRROR_COUNTER[difficulty] };
}

interface BlockUnits {
  units: MirrorUnit[];
  end: number;
}

function buildBlockUnits(
  b: MirrorBlock,
  start: number,
  difficulty: Difficulty,
  stage: number,
  delta: number,
  cloneCount: 1 | 2,
  player: Vec2,
  g1Index: number,
  m1: { form: MirrorCrackForm; variant: number },
): BlockUnits {
  const units: MirrorUnit[] = [];
  const vertical = b.vertical ?? gearSlashOrientation(g1Index) === 'v';
  // G1 복제는 본체 띠를 그대로 쓴다(F-10 각도 벌림 폐기 — GPT 조건 ⑤).
  const sharedBars = b.id === 'G1' && b.copyBars ? gearSlashBars(difficulty, vertical, player.x) : undefined;
  b.entities.forEach((entity, index) => {
    const at = start + index * delta;
    if (b.id === 'C1') units.push(makeC1(entity, at, difficulty, stage, cloneCount));
    else if (b.id === 'G1') units.push(makeG1(entity, at, difficulty, vertical, player.x, sharedBars));
    else if (b.id === 'V1') units.push(makeV1(entity, at, difficulty, cloneCount, player));
    else units.push(makeM1(at, difficulty, player, MIRROR_M_SPLIT, m1));
  });
  let end = 0;
  for (const u of units) {
    for (const a of u.activations) {
      const frames = u.id === 'C1' ? Math.min(a.frames, MIRROR_C_PLACE) : u.id === 'V1' ? Math.min(a.frames, MIRROR_V_PLACE) : a.frames;
      end = Math.max(end, a.start + frames);
    }
  }
  return { units, end };
}

/** 계획 → 프로그램. 블록 시작은 `직전 종료 + rest`와 `직전 새 예고 + 24f` 중 늦은 쪽. */
export function scheduleMirrorPlan(plan: MirrorStagePlan, player: Vec2 = { x: 240, y: 380 }): MirrorProgram {
  resetMirrorUid();
  const difficulty = plan.difficulty;
  const delta = plan.delta ?? MIRROR_DELTA[difficulty];
  const cloneCount = plan.cloneCount ?? mirrorCloneCount(difficulty, plan.stage, plan.cycle);
  const { window, warnDeadline, counter } = difficulty === 'impossible' && plan.window === MIRROR_WINDOW.impossible
    ? mirrorTiming(difficulty)
    : { window: plan.window, warnDeadline: plan.window - MIRROR_COUNTER_RESERVE, counter: MIRROR_COUNTER[difficulty] };

  const units: MirrorUnit[] = [];
  const blockUnits: MirrorUnit[][] = [];
  let prevEnd = 0;
  let lastWarn = Number.NEGATIVE_INFINITY;
  let g1Index = 0;
  let m1Ordinal = 0;

  const minWarnGap = plan.cycle >= 4 ? MIRROR_ENDLESS_NEW_WARNING_MIN : MIRROR_NEW_WARNING_MIN;
  for (let blockIndex = 0; blockIndex < plan.blocks.length; blockIndex += 1) {
    const b = plan.blocks[blockIndex];
    const start = Math.max(prevEnd + b.rest, lastWarn + minWarnGap, 0);
    const m1Choice = plan.key.startsWith('endless-')
      ? mirrorEndlessM1Form(plan.cycle)
      : plan.key === 'rampage'
        ? (m1Ordinal === 0 ? { form: 'cross' as MirrorCrackForm, variant: 1 } : { form: 'radial' as MirrorCrackForm, variant: 1 })
        : plan.key.startsWith('practice-')
          ? { form: MIRROR_M1_FORM_BY_DIFFICULTY[difficulty], variant: m1Ordinal % 4 }
          : { form: MIRROR_M1_FORM_BY_DIFFICULTY[difficulty], variant: 0 };
    const built = buildBlockUnits(b, start, difficulty, plan.stage, delta, cloneCount, player, g1Index, m1Choice);
    // Beta 6.3.0 P2 — 블록 순번을 유닛에 기록한다(잔존 C1 판정: 이전 블록의 발사가 끝난 탄만 잔존).
    for (const u of built.units) u.wave = blockIndex;
    if (b.id === 'G1') g1Index += 1;
    if (b.id === 'M1') m1Ordinal += 1;
    units.push(...built.units);
    blockUnits.push(built.units);
    prevEnd = Math.max(prevEnd, built.end);
    lastWarn = Math.max(lastWarn, ...built.units.map((u) => u.warnStart));
  }

  // C1 탄환 수명(Beta 6.3.0 P2 — 승찬님 #7905 / GPT CMD-20261224-008):
  // `min(원본 ±60 소멸, 공격 창 종료)` — 기존의 '다음 블록 판정 시작(nextBlockStart) 컷'을 제거했다.
  // 동시 공격 제한은 탄환을 강제 삭제하지 않고 시간표(블록 순서·rest) 재배치로 지킨다(validateMirrorProgram 참조).
  for (const u of units) {
    if (u.id !== 'C1' || u.hit.kind !== 'ring') continue;
    const raw = mirrorC1LifeFrames(u.hit);
    for (const a of u.activations) {
      a.frames = Math.max(1, Math.min(raw, window - a.start));
    }
  }

  // V1 특이점 수명(Beta 6.3.0 P3 — V1-A: V1 2회 구성 유지 + 원본 수명 상한 적용).
  // 폭발탄 420f·파편 300f 상한을 공격 창 종료와 V1-단일 규칙(다음 V1 경고는 앞 V1 판정 종료 뒤에만 시작)에
  // 맞춰 자른다: 첫 V1의 판정은 다음 V1 경고 시작 시점에 끝너고, 마지막 V1은 창 끝에 맞춤다.
  // 이렇게 하면 V1-단일 규칙을 자동으로 지키면서 V1을 2회 유지한다(V1-B는 1회+상한 전체, 별도 비교 후보).
  const v1Units = units.filter((u) => u.id === 'V1' && u.hit.kind === 'singularity').sort((a, b) => a.warnStart - b.warnStart);
  for (let i = 0; i < v1Units.length; i += 1) {
    const u = v1Units[i];
    const nextWarn = i + 1 < v1Units.length ? v1Units[i + 1].warnStart : window;
    const cap = Math.min(window, nextWarn);
    for (const a of u.activations) {
      const life = a.role === 'shard' ? MIRROR_V_SHARD_LIFE : MIRROR_V_BLAST_LIFE;
      a.frames = Math.max(1, Math.min(life, cap - a.start));
    }
  }
  void blockUnits;

  units.sort((a, b) => a.warnStart - b.warnStart || a.uid - b.uid);
  return { difficulty, stage: plan.stage, cycle: plan.cycle, delta, cloneCount, window, warnDeadline, counter, units };
}

/** 한 단계의 프로그램. */
export function mirrorProgram(
  difficulty: Difficulty,
  stage: 1 | 2 | 3 | 4,
  player: Vec2 = { x: 240, y: 380 },
  cycle = 1,
): MirrorProgram {
  const plan = MIRROR_STAGE_PLANS.find((p) => p.difficulty === difficulty && p.stage === stage);
  if (!plan) throw new Error(`mirror plan 없음: ${difficulty}-${stage}`);
  return scheduleMirrorPlan({ ...plan, cycle }, player);
}

// ─────────────────────────────────────────────────────────────────────────────
// 12. 무한모드 사다리
// ─────────────────────────────────────────────────────────────────────────────

export interface MirrorEndlessParams {
  cycle: number;
  delta: number;
  cloneCount: 1 | 2;
  warnCap: number;
  label: string;
}

export function mirrorEndlessParams(cycle: number): MirrorEndlessParams {
  if (cycle <= 3) return { cycle, delta: 24, cloneCount: 1, warnCap: 2, label: '기본 복제' };
  if (cycle <= 5) return { cycle, delta: 21, cloneCount: 2, warnCap: 3, label: '위치·각도 혼용' };
  if (cycle <= 7) return { cycle, delta: 20, cloneCount: 2, warnCap: 3, label: '예고선+폭발 교차' };
  return { cycle, delta: 18, cloneCount: 2, warnCap: 4, label: '네 패턴 교차' };
}

/** 무한모드 한 사이클 — 이미 배운 네 패턴의 재배열(새 공격 0). */
export function mirrorEndlessProgram(cycle: number, player: Vec2 = { x: 240, y: 380 }): MirrorProgram {
  const params = mirrorEndlessParams(cycle);
  // Beta 6.3.0 P2 — C1 수명 복원(다음 블록 컷 제거)에 맞춰 블록 순서·rest를 재배치했다.
  // Beta 6.3.0 P3 — V1-A(V1 수명 상한 420/300, V1-단일 유지)에 맞춰 V1 포함 사이클(5+) 시간표를 다시 짰다.
  //   V1 수명이 길어져 V1이 활성인 동안 2유닛 블록(C1/G1 복제)이 동시에 '현재'로 잡히지 않도록,
  //   2유닛 블록을 V1의 이전 블록으로 옮겼다(홀수: G1→C1→V1→M1·M1, 짝수: M1·M1→G1→V1→C1).
  // 델타(24/21/20/18)·분신 수·새 예고 간격이 사이클마다 달라 같은 블록 목록이라도 성립하는 rest가 다르므로,
  // 파라미터 구간별로 검증된 시간표를 둔다(1~20 사이클 validateMirrorProgram 위반 0, 동시 활성 ≤3).
  const blocks: MirrorBlock[] = [];
  if (cycle >= 8) {
    // 무한 후반(8+): Δ18 · 분신 2. 홀수는 C1 먼저 / 짝수는 G1 먼저(CMD-20261222-003 B1).
    if (cycle % 2 === 1) {
      blocks.push(block('C1', ['body', 'clone1'], 0));
      blocks.push(block('G1', ['body'], -110, { vertical: true }));
      blocks.push(block('V1', ['body'], -99));
      blocks.push(block('M1', ['body'], 50));
      blocks.push(block('M1', ['body'], -72));
    } else {
      blocks.push(block('M1', ['body'], 0));
      blocks.push(block('M1', ['body'], -134));
      blocks.push(block('G1', ['body', 'clone1'], -54, { vertical: false, copyBars: true }));
      blocks.push(block('V1', ['body'], -99));
      blocks.push(block('C1', ['body'], -169));
    }
  } else if (cycle === 7) {
    blocks.push(block('C1', ['body', 'clone1'], 0));
    blocks.push(block('G1', ['body'], -112, { vertical: true }));
    blocks.push(block('V1', ['body'], -98));
    blocks.push(block('M1', ['body'], 49));
    blocks.push(block('M1', ['body'], -72));
  } else if (cycle === 6) {
    blocks.push(block('M1', ['body'], 0));
    blocks.push(block('M1', ['body'], -134));
    blocks.push(block('G1', ['body', 'clone1'], -54, { vertical: false, copyBars: true }));
    blocks.push(block('V1', ['body'], -99));
    blocks.push(block('C1', ['body'], -171));
  } else if (cycle === 5) {
    blocks.push(block('C1', ['body', 'clone1'], 0));
    blocks.push(block('G1', ['body'], -113, { vertical: true }));
    blocks.push(block('V1', ['body'], -99));
    blocks.push(block('M1', ['body'], 50));
    blocks.push(block('M1', ['body'], -72));
  } else if (cycle === 4) {
    blocks.push(block('C1', ['body', 'clone1'], 0));
    blocks.push(block('M1', ['body'], -122));
    blocks.push(block('G1', ['body', 'clone1'], 93, { vertical: false, copyBars: true }));
    blocks.push(block('C1', ['body', 'clone1'], -51));
  } else if (cycle === 3) {
    blocks.push(block('C1', ['body', 'clone1'], 0));
    blocks.push(block('M1', ['body'], -116));
    blocks.push(block('G1', ['body', 'clone1'], 81, { vertical: false, copyBars: true }));
    blocks.push(block('C1', ['body', 'clone1'], -54));
  } else {
    // 1~2사이클 — Δ24 · 분신 1.
    blocks.push(block('C1', ['body', 'clone1'], 0));
    blocks.push(block('G1', ['body', 'clone1'], 117, { vertical: false, copyBars: true }));
    blocks.push(block('C1', ['body', 'clone1'], -54));
  }
  return scheduleMirrorPlan(
    {
      key: `endless-${cycle}`,
      difficulty: 'impossible',
      stage: 4,
      cycle,
      window: 600,
      delta: params.delta,
      cloneCount: params.cloneCount,
      blocks,
    },
    player,
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 13. 불가능 최종 폭주
// ─────────────────────────────────────────────────────────────────────────────

export const MIRROR_RAMPAGE_WARMUP = 120;
export const MIRROR_RAMPAGE_RUNTIME = 1320;
export const MIRROR_RAMPAGE_WINDOW = MIRROR_RAMPAGE_WARMUP + MIRROR_RAMPAGE_RUNTIME;
export const MIRROR_RAMPAGE_DELTA = 24;
export const MIRROR_RAMPAGE_RESERVE = 90;

/** 폭주 4구간 — HUD·문서 표기용(공격은 아래 블록 시간표가 정본). */
export const MIRROR_RAMPAGE_PHASES = [
  { name: '1구간 원형 탄막 복제', start: 120, end: 480 },
  { name: '2구간 검격 + 깨진 거울', start: 480, end: 760 },
  { name: '3구간 특이점 + 원형 탄막', start: 760, end: 1100 },
  { name: '4구간 네 패턴 겹침', start: 1100, end: MIRROR_RAMPAGE_WINDOW },
] as const;

/**
 * 폭주 24초 — 네 패턴을 네 구간으로 재배열한다(예열 120f에는 공격·예고 없음).
 * 마지막 90f에는 새 예고를 시작하지 않는다.
 */
export function mirrorRampageProgram(player: Vec2 = { x: 240, y: 380 }): MirrorProgram {
  const w = MIRROR_RAMPAGE_WARMUP;
  // Beta 6.3.0 P2 — C1 수명 복원(다음 블록 컷 제거)에 맞춰 rest·블록 순서를 재배치했다.
  // Beta 6.3.0 P3 — V1-A(V1 수명 상한 420/300, V1-단일 유지)에 맞춰 재배치:
  //   V1 본체는 748f 예고(폭발 868~1288 = 420f), V1 복제는 창 끝 1300f 예고(폭발 1420~1440 = 20f).
  //   4구간(예열 120 · 1구간 원형 탄막 · 2구간 검격+거울 · 3구간 특이점+원형 · 4구간 네 패턴)은 유지한다.
  const blocks: MirrorBlock[] = [
    // 1구간 — 크로노 원형 탄막 복제 연쇄
    block('C1', ['body', 'clone1'], w),
    block('C1', ['body', 'clone1'], 135),
    // 2구간 — 깨진 거울 2연속
    block('M1', ['body'], -116),
    block('M1', ['body'], -72),
    // 3구간 — 기어 검격 + 보이드 특이점(본체) + 원형 탄막
    block('G1', ['body', 'clone1'], 1, { vertical: false, copyBars: true }),
    block('V1', ['body'], -93),
    block('C1', ['body', 'clone1'], -181),
    // 4구간 — 네 패턴 겹침(거울 · 검격 · 특이점 복제 · 거울)
    block('M1', ['body'], 97),
    block('G1', ['body', 'clone1'], 11, { vertical: true, copyBars: true }),
    block('M1', ['body'], -93),
    block('V1', ['clone1'], -128),
  ];
  const program = scheduleMirrorPlan(
    {
      key: 'rampage',
      difficulty: 'impossible',
      stage: 4,
      cycle: 1,
      window: MIRROR_RAMPAGE_WINDOW,
      delta: MIRROR_RAMPAGE_DELTA,
      cloneCount: 2,
      blocks,
    },
    player,
  );
  return { ...program, warnDeadline: MIRROR_RAMPAGE_WINDOW - MIRROR_RAMPAGE_RESERVE };
}

// ─────────────────────────────────────────────────────────────────────────────
// 14. 공정성 검증기
// ─────────────────────────────────────────────────────────────────────────────

export interface MirrorViolation {
  rule: string;
  detail: string;
}

/** 패턴별 기대 예고 프레임(로스터). */
export function mirrorRosterWarn(id: MirrorAttackId, difficulty: Difficulty): number {
  if (id === 'C1') return MIRROR_C_WARN;
  if (id === 'V1') return MIRROR_V_CHARGE;
  if (id === 'M1') return MIRROR_M_WARN;
  return gearSlashWindup(gearSlashWaves(difficulty) - 1);
}

/**
 * 프로그램 규칙 위반을 찾는다. 안전 통로(F-1)는 기하·이동 문제라 `tests/mirrorDodgeHarness.ts`가
 * 같은 판정 함수로 따로 잰다. 이 검사기는 시간표·상한·복제 규칙·M1 반전을 본다.
 */
export function validateMirrorProgram(program: MirrorProgram): MirrorViolation[] {
  const out: MirrorViolation[] = [];

  for (const u of program.units) {
    if (u.warnFrames < MIRROR_WARN_MIN) {
      out.push({ rule: 'W-1', detail: `${u.id}/${u.entity} 예고 ${u.warnFrames}f < 30f` });
    }
    if (u.warnFrames !== mirrorRosterWarn(u.id, program.difficulty)) {
      out.push({
        rule: 'W-1b',
        detail: `${u.id} 예고 ${u.warnFrames}f ≠ 로스터 ${mirrorRosterWarn(u.id, program.difficulty)}f`,
      });
    }
    for (const a of u.activations) {
      if (a.start + a.frames > program.window) {
        out.push({ rule: 'W-window', detail: `${u.id}/${u.entity} 판정 종료 ${a.start + a.frames}f > 창 ${program.window}f` });
      }
    }
    if (u.warnStart > program.warnDeadline) {
      out.push({ rule: 'F-8', detail: `${u.id}/${u.entity} 예고 시작 ${u.warnStart}f > 마감 ${program.warnDeadline}f` });
    }
  }

  const minNewWarning = program.cycle >= 4 ? MIRROR_ENDLESS_NEW_WARNING_MIN : MIRROR_NEW_WARNING_MIN;
  const starts = mirrorWarningStarts(program);
  for (let i = 1; i < starts.length; i += 1) {
    if (starts[i] - starts[i - 1] < minNewWarning) {
      out.push({ rule: 'P2', detail: `새 예고 간격 ${starts[i] - starts[i - 1]}f < ${minNewWarning}f (${starts[i - 1]}→${starts[i]}f)` });
    }
  }

  const cap = mirrorWarningCap(program.difficulty, program.cycle);
  // Beta 6.3.0 P2 — 동시 공격 규칙(GPT CMD-20261224-008 확정, 해석 B):
  // 현재 활성 공격 ≤2 · 이전 C1 잔존 탄 유닛 ≤2 · 전체 활성 유닛 ≤3.
  // (현재 2개일 때는 전체 ≤3에 의해 잔존 ≤1이 자동으로 강제된다. 별도 규칙은 해석 (A)의 엄격 잔존≤1.)
  let maxCurrent = 0;
  let maxCurrentAt = -1;
  let maxResidual = 0;
  let maxResidualAt = -1;
  let maxTotal = 0;
  let maxTotalAt = -1;
  for (let t = 0; t < program.window; t += 1) {
    const warn = mirrorConcurrentWarnings(program, t);
    if (warn > cap) out.push({ rule: 'F-4', detail: `${t}f 동시 예고 ${warn} > 상한 ${cap}` });
    const c = mirrorConcurrencyAt(program, t);
    if (c.current > maxCurrent) { maxCurrent = c.current; maxCurrentAt = t; }
    if (c.residualC1 > maxResidual) { maxResidual = c.residualC1; maxResidualAt = t; }
    if (c.total > maxTotal) { maxTotal = c.total; maxTotalAt = t; }
  }
  if (maxCurrent > MIRROR_MAX_CONCURRENT_ATTACKS) {
    out.push({ rule: '동시공격', detail: `현재 활성 공격 ${maxCurrent} > ${MIRROR_MAX_CONCURRENT_ATTACKS} @${maxCurrentAt}f` });
  }
  if (maxResidual > MIRROR_MAX_RESIDUAL_C1_UNITS) {
    out.push({ rule: '잔존탄', detail: `이전 C1 잔존 유닛 ${maxResidual} > ${MIRROR_MAX_RESIDUAL_C1_UNITS} @${maxResidualAt}f` });
  }
  if (maxTotal > MIRROR_MAX_ACTIVE_UNITS) {
    out.push({ rule: '전체활성', detail: `전체 활성 유닛 ${maxTotal} > ${MIRROR_MAX_ACTIVE_UNITS} @${maxTotalAt}f` });
  }

  if (mirrorEntityCount(program) > MIRROR_MAX_ENTITIES) {
    out.push({ rule: 'M-R6', detail: `개체 ${mirrorEntityCount(program)} > 3` });
  }
  if (program.delta < MIRROR_DELTA_MIN) out.push({ rule: 'F-5', detail: `Δ ${program.delta}f < 18f` });

  // V1 단일 규칙 — 특이점은 한 번에 하나만 존재한다(경고~폭발 창이 겹치지 않는다).
  const v1 = program.units.filter((u) => u.id === 'V1');
  for (let i = 1; i < v1.length; i += 1) {
    const prev = v1[i - 1];
    const prevEnd = Math.max(...prev.activations.map((a) => a.start + a.frames));
    if (v1[i].warnStart < prevEnd) {
      out.push({ rule: 'V1-단일', detail: `${v1[i].warnStart}f 시작 특이점이 앞 특이점 종료 ${prevEnd}f 전에 시작` });
    }
  }

  // 복제 규칙 — C1·V1은 같은 수치, G1은 같은 띠 위치.
  for (const clone of program.units) {
    if (clone.entity === 'body') continue;
    const body = nearestPrecedingBody(program, clone);
    if (!body) {
      out.push({ rule: 'ME-01', detail: `${clone.id}/${clone.entity} 앞선 본체 공격이 없다` });
      continue;
    }
    const gap = clone.warnStart - body.warnStart;
    if (clone.id === 'V1') {
      const bodyEnd = Math.max(...body.activations.map((a) => a.start + a.frames));
      if (gap < bodyEnd - body.warnStart) {
        out.push({ rule: 'V1-단일', detail: `V1 복제 ${gap}f < 본체 종료 ${bodyEnd - body.warnStart}f` });
      }
    } else if (gap !== program.delta && gap !== program.delta * 2) {
      out.push({ rule: 'ME-01', detail: `${clone.id} 복제 Δ ${gap}f ∉ {${program.delta}, ${program.delta * 2}}` });
    }
    if (clone.id === 'C1' && clone.hit.kind === 'ring' && body.hit.kind === 'ring') {
      const cw = clone.hit.waves;
      const bw = body.hit.waves;
      const same = cw.length === bw.length && cw.every((w, i) => w.count === bw[i].count && Math.abs(w.speed - bw[i].speed) < 1e-9);
      if (!same) out.push({ rule: 'C1-복제', detail: 'C1 복제의 링·발수·속도가 본체와 다르다' });
    }
    if (clone.id === 'G1' && clone.hit.kind === 'slashes' && body.hit.kind === 'slashes') {
      const cb = clone.hit.bars;
      const bb = body.hit.bars;
      const same = cb.length === bb.length && cb.every((b, i) => b.orient === bb[i].orient && b.pos === bb[i].pos && b.half === bb[i].half);
      if (!same) out.push({ rule: 'G1-복제', detail: 'G1 복제의 띠 위치·폭이 본체와 다르다' });
    }
  }

  // M1 — 위아래 반전·플레이어 반쪽·2단 조건.
  for (const u of program.units) {
    if (u.id !== 'M1' || u.hit.kind !== 'cracks') continue;
    const g = u.hit;
    const formValid = MIRROR_CRACK_FORMS.includes(g.form);
    if (!formValid) out.push({ rule: 'M1-형태', detail: `균열 형태 ${String(g.form)} 미지원` });
    else if (g.lines.length !== mirrorCrackFormLines(g.form)) {
      out.push({ rule: 'M1-균열', detail: `${g.form} 균열 ${g.lines.length}줄 ≠ ${mirrorCrackFormLines(g.form)}` });
    }
    if (!Number.isInteger(g.variant) || g.variant < 0) out.push({ rule: 'M1-형태', detail: `변형 번호 ${String(g.variant)}` });
    if (g.impact) {
      const ok = g.side === 'top' ? g.impact.y < g.split : g.impact.y > g.split;
      if (!ok) out.push({ rule: 'M1-반쪽', detail: '충격점이 플레이어 반쪽 밖' });
    }
    g.lines.forEach((line, k) => {
      const src = g.sourceLines[k];
      if (!src || src.length !== line.length) {
        out.push({ rule: 'M1-반전', detail: `균열 ${k}점 수 불일치` });
        return;
      }
      line.forEach((p, i) => {
        if (Math.abs(p.x - src[i].x) > 1e-9 || Math.abs(p.y - (MIRROR_ARENA.h - src[i].y)) > 1e-9) {
          out.push({ rule: 'M1-반전', detail: `균열 ${k}점 ${i} 가 y'=480−y 반전이 아니다` });
        }
        const inSide = g.side === 'top' ? p.y < g.split : p.y > g.split;
        if (!inSide) out.push({ rule: 'M1-반쪽', detail: `균열 ${k}점 ${i}(${p.y.toFixed(1)}) 가 플레이어 반쪽 밖` });
        // 템플릿 여백 — 화면 끝·분할선에 닿지 않는다(x 10..470, 분할선에서 8px 이상 안쪽).
        if (p.x < 10 || p.x > MIRROR_ARENA.w - 10 || Math.abs(p.y - g.split) < 8) {
          out.push({ rule: 'M1-여백', detail: `균열 ${k}점 ${i}(${p.x.toFixed(1)},${p.y.toFixed(1)}) 가 여백 밖` });
        }
      });
    });
    const twoSided = program.difficulty === 'hard' || program.difficulty === 'impossible';
    if (twoSided && u.activations.length !== 2) out.push({ rule: 'M1-2단', detail: `hard+ M1 활성 ${u.activations.length}개` });
    if (!twoSided && u.activations.length !== 1) out.push({ rule: 'M1-1단', detail: `easy/normal M1 활성 ${u.activations.length}개` });
    if (twoSided) {
      const [a, b] = u.activations;
      if (b.start - a.start !== MIRROR_M_ACTIVE + MIRROR_M_SECOND_DELAY) {
        out.push({ rule: 'M1-2단', detail: `M1 2차 시차 ${b.start - a.start}f ≠ 46f` });
      }
      if (b.role !== 'mirror') out.push({ rule: 'M1-2단', detail: 'M1 2차가 거울 반쪽 판정이 아니다' });
    }
    if (u.warnFrames !== MIRROR_M_WARN) out.push({ rule: 'M1-예고', detail: `M1 예고 ${u.warnFrames}f ≠ 72f` });
  }

  // V1 — 안전 통로 4방향과 폭발탄 수·속도·피해가 원본 값인지.
  for (const u of program.units) {
    if (u.id !== 'V1' || u.hit.kind !== 'singularity') continue;
    const g = u.hit;
    if (Math.abs(g.gapHalf - (MIRROR_V_GAP_HALF_DEG * Math.PI) / 180) > 1e-9) {
      out.push({ rule: 'V1-통로', detail: `통로 반각 ${g.gapHalf} ≠ 15°` });
    }
    if (Math.abs(g.blastSpeed - voidBlastSpeed(program.difficulty)) > 1e-9) {
      out.push({ rule: 'V1-속도', detail: `폭발탄 속도 ${g.blastSpeed.toFixed(3)} ≠ 원본` });
    }
    if (g.blastCount !== voidBlastCount(program.difficulty)) {
      out.push({ rule: 'V1-발수', detail: `폭발탄 ${g.blastCount}발 ≠ 원본 ${voidBlastCount(program.difficulty)}` });
    }
  }

  // C1 — 원본 발수·링 수.
  for (const u of program.units) {
    if (u.id !== 'C1' || u.hit.kind !== 'ring') continue;
    const expectedCount = chronoRadialCount(program.difficulty, program.stage);
    const expectedRings = chronoRadialRings(program.difficulty, program.stage);
    if (u.hit.waves.length !== expectedRings) {
      out.push({ rule: 'C1-링', detail: `링 ${u.hit.waves.length} ≠ 원본 ${expectedRings}` });
    }
    if (u.hit.waves.some((w) => w.count !== expectedCount)) {
      out.push({ rule: 'C1-발수', detail: `발수 ≠ 원본 ${expectedCount}` });
    }
  }

  // G1 — 원본 웨이브·폭·windup·잔류.
  for (const u of program.units) {
    if (u.id !== 'G1' || u.hit.kind !== 'slashes') continue;
    const waves = gearSlashWaves(program.difficulty);
    const half = gearSlashWidth(program.difficulty) / 2;
    if (u.hit.bars.length !== waves) out.push({ rule: 'G1-웨이브', detail: `${u.hit.bars.length}줄 ≠ 원본 ${waves}줄` });
    if (u.hit.bars.some((b) => Math.abs(b.half - half) > 1e-9)) {
      out.push({ rule: 'G1-폭', detail: `띠 반폭 ≠ 원본 ${half}` });
    }
    if (u.warnFrames !== gearSlashWindup(waves - 1)) {
      out.push({ rule: 'G1-windup', detail: `예고 ${u.warnFrames}f ≠ 원본 ${gearSlashWindup(waves - 1)}f` });
    }
    if (u.activations.some((a, i) => a.start - u.warnStart !== gearSlashWindup(i))) {
      out.push({ rule: 'G1-windup', detail: '띠 발사 시각이 36+12i가 아니다' });
    }
    if (u.activations.some((a) => a.frames !== gearSlashResidue(program.difficulty))) {
      out.push({ rule: 'G1-잔류', detail: `잔류 ≠ 원본 ${gearSlashResidue(program.difficulty)}f` });
    }
  }

  return out;
}

/** 같은 공격 ID의 복제에 대응하는 원본(가장 가까운 앞선 본체). */
export function nearestPrecedingBody(program: MirrorProgram, unit: MirrorUnit): MirrorUnit | null {
  let best: MirrorUnit | null = null;
  for (const u of program.units) {
    if (u.id !== unit.id || u.entity !== 'body') continue;
    if (u.warnStart > unit.warnStart) continue;
    if (!best || u.warnStart > best.warnStart) best = u;
  }
  return best;
}

/**
 * 학습 순서 검사(ME-19).
 * - L1: 1단계는 C1만, 2단계는 C1·G1, 3단계는 V1까지 — 새 패턴은 단독으로 먼저 나온다.
 * - L2: 4단계에서 처음 나오는 패턴이 없어야 한다(1~3단계에서 한 번 이상).
 * - L3: 불가능에도 신규 공격 종류 0.
 */
export function mirrorLearningOrderReport(programs: MirrorProgram[]): {
  violations: MirrorViolation[];
  firstAppearance: Array<{ difficulty: Difficulty; id: MirrorAttackId; stage: number; entity: MirrorEntityId }>;
} {
  const violations: MirrorViolation[] = [];
  const firstAppearance: Array<{ difficulty: Difficulty; id: MirrorAttackId; stage: number; entity: MirrorEntityId }> = [];
  const byDifficulty = new Map<Difficulty, MirrorProgram[]>();
  for (const p of programs) {
    const list = byDifficulty.get(p.difficulty) ?? [];
    list.push(p);
    byDifficulty.set(p.difficulty, list);
  }
  for (const [difficulty, list] of byDifficulty) {
    for (const id of MIRROR_ATTACK_IDS) {
      const sorted = [...list].sort((a, b) => a.stage - b.stage);
      const first = sorted.find((p) => p.units.some((u) => u.id === id));
      if (!first) continue;
      const unit = first.units.find((u) => u.id === id)!;
      firstAppearance.push({ difficulty, id, stage: first.stage, entity: unit.entity });
      if (first.stage === 4) {
        violations.push({ rule: 'P6', detail: `${difficulty} 4단계 첫 등장 ${id}` });
      }
      if (id === 'M1' && unit.entity !== 'body') {
        violations.push({ rule: 'L2', detail: `${difficulty} M1 첫 등장이 본체가 아니다` });
      }
      if (id !== 'M1' && !first.units.some((u) => u.id === id && u.entity !== 'body')) {
        violations.push({ rule: 'L1', detail: `${difficulty} ${id} 첫 등장에 분신 복제가 없다` });
      }
    }
  }
  return { violations, firstAppearance };
}
