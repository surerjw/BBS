/**
 * Mirror 보스 — 분신·복제 엔진 (S0: 상태·복제·B1~B6 패턴·시간표·판정).
 *
 * 설계 기준: `docs/MIRROR_BOSS_DESIGN.md` 개정 3판 §19(로스터 B1~B6·L1~L4·조합표·
 * 불가능 시간표·V-1~V-4·ME-16~21)와 `docs/MIRROR_BOSS_CONCEPT_20261212.md` v2.2(확정).
 *
 * 이 파일은 **순수·결정론** 엔진이다. `Math.random`을 쓰지 않고, 모든 판정 시각은
 * `program`에 프레임으로 적힌 값에서만 나온다. 그래서
 * - ME-01(복제 지연 Δ)과 ME-17(Δ는 프레임 기준으로만 감소)을 "구조적으로" 만족하고,
 * - ME-20(설계 표 ↔ 엔진 실측 대조)을 같은 표를 두 번 읽는 방식이 아니라
 *   표를 엔진에 넣고 엔진에서 다시 뽑아 비교하는 방식으로 검증할 수 있다.
 *
 * 단계 경계(S0): `BossId`·`BgmTrack`·타이틀 카드·전투 컴포넌트 연결은 **하지 않았다**.
 * 이 파일은 아직 어떤 프로덕션 경로에서도 import되지 않으므로 번들·배포에 영향이 없다.
 */

import { ARENA, type Difficulty } from './types';

// ─────────────────────────────────────────────────────────────────────────────
// 1. 상수 — 설계 문서 §19의 확정값. 바꾸면 밸런스 변경이므로 승인 없이 바꾸지 않는다.
// ─────────────────────────────────────────────────────────────────────────────

/** 아레나(480×480) 기준. */
export const MIRROR_ARENA = { w: ARENA.w, h: ARENA.h };

/**
 * 본체(거울 판) 위치.
 * 설계서에 좌표가 없어 S0에서 고정 상수로 정했다. 흔들리지 않는다(복제 오프셋 계산의 기준점).
 */
export const MIRROR_BODY: { x: number; y: number } = { x: 240, y: 120 };

/**
 * 분신 1·2의 화면 위치(개체 식별자). 설계 §19-2: 번호는 표시 위치일 뿐 학습 정보가 아니다.
 * 본체와 **≥ 70px**(§6-5) 떨어져 있고, 분신끼리도 240px 떨어진다.
 */
export const MIRROR_CLONE_ANCHORS: Record<1 | 2, { x: number; y: number }> = {
  1: { x: 120, y: 120 },
  2: { x: 360, y: 120 },
};

/**
 * B4 거울 조각 2개(고정). F-6(경계에서 ≥ 60px 안쪽)을 만족한다.
 * 조각은 **개체가 아니다**(F-11·§7-1): 피격 대상이 아니고 움직이지 않는다.
 */
export const MIRROR_SHARDS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 96, y: 320 },
  { x: 384, y: 320 },
];

/**
 * B4 조각의 **법선 각도**(도, 화면 좌표계 — +x가 0°, +y가 90°). 고정 상수다.
 *
 * 이 값은 "교차각 50°"를 목표로 정한 뒤, 실제 반사 법칙
 * `r = d − 2(d·n)n` 으로 계산해 교차각을 **다시 측정**해 확정했다(임의 각도 확정 금지 — GPT 조건).
 * - 조각 A(96,320) 법선 190.75°: 입사 125.75° → 반사 75.75°(교차 50.0°)
 * - 조각 B(384,320) 법선 349.25°: 입사 54.25° → 반사 104.25°(교차 50.0°)
 * 두 조각 모두 반사 경로가 아레나 안(아래쪽)에서 끝나고 길이 165px다.
 */
export const MIRROR_SHARD_NORMALS_DEG: ReadonlyArray<number> = [190.75, 349.25];
/** 설계가 가정한 두 경로 교차각 범위(§3-1·§6-1의 D=44px 근거). */
export const MIRROR_B4_CROSS_RANGE = { min: 40, max: 70 } as const;

/**
 * 난이도별 복제 지연 Δ(프레임). 하한 18f(F-5)·새 예고 간격 24f(P2) 미만 금지.
 * Beta 5.1.0(2026-12-13): 60/42/30/24 → 52/36/26/24. 불가능 24f는 P2 하한과 같아 더 줄이지 않는다.
 */
export const MIRROR_DELTA: Record<Difficulty, number> = {
  easy: 52,
  normal: 36,
  hard: 26,
  impossible: 24,
};

/**
 * 예고 프레임 — 로스터 (쉬움/보통/어려움/불가능). 전부 ≥ 30f(W-1).
 * Beta 5.1.0: 반응 예산을 4~10f 줄였다(전 패턴, B1 포함). 불가능은 30f 하한에 붙였다.
 */
export const MIRROR_WARN: Record<MirrorAttackId, Record<Difficulty, number>> = {
  B1: { easy: 34, normal: 32, hard: 30, impossible: 30 },
  B2: { easy: 32, normal: 30, hard: 30, impossible: 30 },
  B3: { easy: 34, normal: 32, hard: 30, impossible: 30 },
  B4: { easy: 36, normal: 34, hard: 32, impossible: 30 },
  B5: { easy: 34, normal: 32, hard: 30, impossible: 30 },
};

/** B1 되돌아온 검 — 띠 폭 44(반폭 22), 판정 |축−pos| < 22+7, 판정 활성 8f. */
export const MIRROR_B1_HALF = 22;
export const MIRROR_B1_ACTIVE = 8;
/** B1 분신 위치 오프셋(P 110px)과 F-10 최소 간격(90px). */
export const MIRROR_B1_CLONE_OFFSET = 110;
export const MIRROR_MIN_REPLICA_GAP = 90;

/**
 * B2 되쏜 톱니 — Beta 5.1.0: 사거리 330px(66f × 5.0px/f)·기체 r15·왕복 132f.
 *
 * 5.0.0의 156px는 y=120 본체에서 던지면 y≈294에서 끝나, 아래쪽에 서면 구조적으로 맞을 수 없었다.
 * 330px면 같은 자리에서 y≈450까지 닿아 아레나 세로를 사실상 덮는다.
 */
export const MIRROR_B2_RADIUS = 15;
export const MIRROR_B2_SPEED = 5.0;
export const MIRROR_B2_OUT_FRAMES = 66;
export const MIRROR_B2_ACTIVE = MIRROR_B2_OUT_FRAMES * 2; // 132f
export const MIRROR_B2_RANGE = MIRROR_B2_SPEED * MIRROR_B2_OUT_FRAMES; // 330px

/**
 * B3 되도는 궤도 — Beta 5.1.0: 코어 r38(피격 45px), 반지름 104px, 0.035rad/f, 판정 66f.
 *
 * 중심은 고정값이 아니라 **유도**된다(`mirrorOrbitCenter`): 링이 예고 시점 플레이어 위치를
 * 정확히 지나므로 어느 코너에 서 있어도 궤도가 내 자리를 지나간다.
 */
export const MIRROR_B3_CORE_RADIUS = 38;
export const MIRROR_B3_ORBIT_RADIUS = 104;
export const MIRROR_B3_SPIN = 0.035; // rad/frame
export const MIRROR_B3_ACTIVE = 66;
export const MIRROR_B3_MAX_WAVES = 2;
/** 분신 궤도는 본체 링과 90°(분신1)·180°(분신2) 벌어진 방향부터 고른다(링이 겹쳐 보이지 않게). */
export const MIRROR_B3_CLONE_DIR_STEPS = [0, 4, 8] as const;
/** 코어가 플레이어가 섰던 각도에 도착하는 시점(판정 시작 + 4f) — 예고와 판정 사이의 시차. */
export const MIRROR_B3_LEAD_FRAMES = 4;
/** 궤도 중심은 경계 30px 안쪽에 놓는다(중심이 밖으로 나가면 링의 절반이 화면 밖이 된다). */
export const MIRROR_B3_CENTER_INSET = 30;

/** B4 마주 본 거울 — Beta 5.1.0: 경로 폭 20(반폭 10), 판정 활성 8f, 2단은 1단 + 14f. */
export const MIRROR_B4_HALF = 10;
export const MIRROR_B4_ACTIVE = 8;
export const MIRROR_B4_SECOND_DELAY = 14;

/**
 * B5 그림자 돌진 — Beta 5.1.0: 조준선 폭 26(반폭 13), 320px 돌진 5.6px/f = 57f.
 * 5.0.0의 150px는 y≈282에서 끝나 B2와 같은 사거리 문제가 있었다.
 */
export const MIRROR_B5_HALF = 13;
export const MIRROR_B5_DASH = 320;
export const MIRROR_B5_SPEED = 5.6;
export const MIRROR_B5_ACTIVE = 57;
/**
 * B2·B5 분신은 **자기 위치에서 플레이어를 조준**한다(Beta 5.1.0).
 * 5.0.0은 본체 조준각 + 고정 오프셋을 분신 위치에서 발사해, 분신 공격이 플레이어를 아예 향하지 않았다.
 * F-10(동일 위치 복제 금지)은 "본체 조준선과 20° 이상"으로 지킨다.
 */
export const MIRROR_MIN_ANGLE_GAP_DEG = 20;

/** 공격 창(프레임). 불가능만 540f(§10-2). */
export const MIRROR_WINDOW = { normal: 450, impossible: 540 } as const;
/** 반격 전환 예약 구간 — 이 구간에는 새 예고를 시작하지 않는다(F-8). */
export const MIRROR_COUNTER_RESERVE = 90;
/** 반격 창 길이(쉬움 300f, 그 외 270f — §10-2). */
export const MIRROR_COUNTER = { easy: 300, normal: 270, hard: 270, impossible: 270 } as const;

/** 예고 하한 30f(W-1) · 지연 하한 18f(F-5) · 새 예고 최소 간격 24f(P2·설계 표). */
export const MIRROR_WARN_MIN = 30;
export const MIRROR_DELTA_MIN = 18;
export const MIRROR_NEW_WARNING_MIN = 24;
export const MIRROR_ENDLESS_NEW_WARNING_MIN = 18;

/** 플레이어 판정 반지름(기존 보스와 동일 — `mirrorHitTest(..., 7)`). */
export const MIRROR_PLAYER_RADIUS = 7;

/** 개체·공격·예고 상한(§2-5·F-4·M-R6). */
export const MIRROR_MAX_ENTITIES = 3;
export const MIRROR_MAX_CONCURRENT_ATTACKS = 2;

// ─────────────────────────────────────────────────────────────────────────────
// 2. 타입
// ─────────────────────────────────────────────────────────────────────────────

export type MirrorAttackId = 'B1' | 'B2' | 'B3' | 'B4' | 'B5';
export type MirrorEntityId = 'body' | 'clone1' | 'clone2';
export const MIRROR_ATTACK_IDS: MirrorAttackId[] = ['B1', 'B2', 'B3', 'B4', 'B5'];

export interface Vec2 {
  x: number;
  y: number;
}

/** B1·B5 띠: 축 하나에 대한 무한 띠(화면 폭 전체). */
export interface MirrorBand {
  kind: 'band';
  orient: 'h' | 'v';
  pos: number;
  half: number;
}

/** 폴리라인: B4(꺾인 1도형)·B2·B5(조준선) 판정에도 같은 모델을 쓴다. */
export interface MirrorPoly {
  kind: 'poly';
  points: Vec2[];
  half: number;
}

/** B3 궤도: 중심·반지름·시작 각도·각속도로 코어 위치가 결정된다(결정론). */
export interface MirrorOrbit {
  kind: 'orbit';
  cx: number;
  cy: number;
  radius: number;
  angle0: number;
  spin: number;
  coreR: number;
}

/** B2 왕복 기체: 시작점·방향·속도·왕복 거리. */
export interface MirrorThrow {
  kind: 'throw';
  x0: number;
  y0: number;
  angle: number;
  speed: number;
  range: number;
  radius: number;
}

export type MirrorGeom = MirrorBand | MirrorPoly | MirrorOrbit | MirrorThrow;

/** 한 번의 피해 판정 구간. B4는 활성 구간이 2개(1단·2단)다. */
export interface MirrorActivation {
  /** 이 활성 구간이 시작되는 프레임(그 프레임부터 피해). */
  start: number;
  /** 활성 프레임 수(이상 미포함). */
  frames: number;
  damage: number;
  /** `poly` 판정에서 사용할 선분 인덱스(points[i]→points[i+1]). 없으면 전체 폴리라인. */
  segment?: number;
}

/** 공격 유닛 1개 = 예고 도형 1개. */
export interface MirrorUnit {
  uid: number;
  id: MirrorAttackId;
  entity: MirrorEntityId;
  /** 예고 시작(창 기준 프레임). */
  warnStart: number;
  warnFrames: number;
  /** 예고 도형(정확히 1개). B4는 3점 폴리라인 1개다(V-1). */
  warning: MirrorGeom;
  /** 피해 판정 모델. */
  hit: MirrorGeom;
  activations: MirrorActivation[];
}

export interface MirrorProgram {
  difficulty: Difficulty;
  stage: 1 | 2 | 3 | 4;
  /** 무한모드 사이클(일반 난이도는 1). */
  cycle: number;
  delta: number;
  cloneCount: 1 | 2;
  /** 공격 창 길이(프레임). */
  window: number;
  /** 이 프레임 이후에는 새 예고를 시작하지 않는다(반격 전환). */
  warnDeadline: number;
  counter: number;
  /** 무한 6~7사이클의 역상(B6) 적용 여부 — 새 공격이 아니라 순서 반전이다. */
  reversed: boolean;
  units: MirrorUnit[];
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. 기하 유틸
// ─────────────────────────────────────────────────────────────────────────────

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

function normalize(v: Vec2): Vec2 {
  const len = Math.hypot(v.x, v.y) || 1;
  return { x: v.x / len, y: v.y / len };
}

/** 점–선분 최단 거리. */
export function distanceToSegment(px: number, py: number, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : clamp(((px - a.x) * dx + (py - a.y) * dy) / len2, 0, 1);
  return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
}

/** 폴리라인 전체(여러 선분) 최단 거리. B4의 두 구간을 같은 함수로 잰다. */
export function distanceToPolyline(px: number, py: number, points: Vec2[]): number {
  let best = Infinity;
  for (let i = 0; i < points.length - 1; i += 1) {
    best = Math.min(best, distanceToSegment(px, py, points[i], points[i + 1]));
  }
  return best;
}

/** 아레나 경계까지의 거리(가장 가까운 벽). */
export function insetFromWall(p: Vec2): number {
  return Math.min(p.x, p.y, MIRROR_ARENA.w - p.x, MIRROR_ARENA.h - p.y);
}

/**
 * 조각 하나의 반사 기하 — **반사 법칙**으로 계산한다.
 *
 * `d` = 입사 방향(본체→조각), `n` = 조각 법선(고정 상수). 반사 방향은 `r = d − 2(d·n)n`이고,
 * 교차각(두 경로가 이루는 각)은 계산 뒤 **측정**한다(가정값을 그대로 쓰지 않는다).
 * 반사 경로는 아레나 경계에서 끝나며, 그 점이 B4 2단의 목표점이다.
 */
export function mirrorShardGeometry(index: 0 | 1): {
  shard: Vec2;
  incident: Vec2;
  reflected: Vec2;
  normal: Vec2;
  target: Vec2;
  crossDeg: number;
  reflectOk: boolean;
} {
  const shard = MIRROR_SHARDS[index];
  const incident = normalize({ x: shard.x - MIRROR_BODY.x, y: shard.y - MIRROR_BODY.y });
  const normalAngle = (MIRROR_SHARD_NORMALS_DEG[index] * Math.PI) / 180;
  const normal = { x: Math.cos(normalAngle), y: Math.sin(normalAngle) };
  const dot = incident.x * normal.x + incident.y * normal.y;
  const reflected = { x: incident.x - 2 * dot * normal.x, y: incident.y - 2 * dot * normal.y };
  // 반사 법칙 확인: 입사광과 법선이 이루는 각 = 법선과 반사광이 이루는 각(법선은 직선이므로 절댓값)
  const angleIn = Math.acos(Math.min(1, Math.abs(dot)));
  const angleOut = Math.acos(Math.min(1, Math.abs(reflected.x * normal.x + reflected.y * normal.y)));
  const reflectOk = Math.abs(angleIn - angleOut) < 1e-9;
  const crossDeg = (Math.acos(Math.min(1, Math.max(-1, incident.x * reflected.x + incident.y * reflected.y))) * 180) / Math.PI;
  let t = Infinity;
  if (reflected.x > 1e-9) t = Math.min(t, (MIRROR_ARENA.w - shard.x) / reflected.x);
  if (reflected.x < -1e-9) t = Math.min(t, (0 - shard.x) / reflected.x);
  if (reflected.y > 1e-9) t = Math.min(t, (MIRROR_ARENA.h - shard.y) / reflected.y);
  if (reflected.y < -1e-9) t = Math.min(t, (0 - shard.y) / reflected.y);
  const target = { x: shard.x + reflected.x * t, y: shard.y + reflected.y * t };
  return { shard, incident, reflected, normal, target, crossDeg, reflectOk };
}

/** 각도 차(라디안)를 −π..π로 정규화. */
function wrapAngle(a: number): number {
  let v = a;
  while (v > Math.PI) v -= Math.PI * 2;
  while (v < -Math.PI) v += Math.PI * 2;
  return v;
}

/**
 * B4 **유도** 반사 기하 (Beta 5.1.0).
 *
 * 고정 법선(`mirrorShardGeometry`)은 경로가 보스→조각→벽으로 고정되어
 * 플레이어가 13px만 옆으로 가면 피할 수 있었다. 유도형은 **반사 경로가 예고 시점의
 * 플레이어 위치를 지나도록** 법선을 정한다:
 * - 입사 `d`(본체→조각), 목표 방향 `r`(조각→플레이어)
 * - 법선 `n = normalize(d − r)` 은 `d`와 `r`의 이등분선이고, 반사 법칙
 *   `r' = d − 2(d·n)n` 에 넣으면 `r' = r` 이 된다(수치 검증은 테스트가 한다).
 * - 퇴화(플레이어가 입사선 위 → `d ∥ r`)면 고정 법선을 그대로 쓴다(고정 대체 규칙).
 *
 * 예고 폴리라인과 판정 폴리라인은 이 함수가 돌려주는 **같은 3점**을 쓴다(V-1·ME-16).
 */
export function mirrorAimedShardGeometry(index: 0 | 1, player: Vec2): {
  shard: Vec2;
  incident: Vec2;
  reflected: Vec2;
  normal: Vec2;
  target: Vec2;
  crossDeg: number;
  reflectOk: boolean;
  guided: boolean;
} {
  const shard = MIRROR_SHARDS[index];
  const incident = normalize({ x: shard.x - MIRROR_BODY.x, y: shard.y - MIRROR_BODY.y });
  const toPlayer = { x: player.x - shard.x, y: player.y - shard.y };
  const dist = Math.hypot(toPlayer.x, toPlayer.y);
  const fixedAngle = (MIRROR_SHARD_NORMALS_DEG[index] * Math.PI) / 180;
  const fixedNormal = { x: Math.cos(fixedAngle), y: Math.sin(fixedAngle) };
  let normal = fixedNormal;
  let guided = false;
  if (dist > 1e-6) {
    const want = { x: toPlayer.x / dist, y: toPlayer.y / dist };
    const bisector = { x: incident.x - want.x, y: incident.y - want.y };
    const len = Math.hypot(bisector.x, bisector.y);
    // 퇴화(입사선 위에 플레이어)면 이등분선이 없다 → 고정 법선으로 대체한다.
    if (len > 1e-6) {
      normal = { x: bisector.x / len, y: bisector.y / len };
      guided = true;
    }
  }
  const dot = incident.x * normal.x + incident.y * normal.y;
  const reflected = { x: incident.x - 2 * dot * normal.x, y: incident.y - 2 * dot * normal.y };
  const angleIn = Math.acos(Math.min(1, Math.abs(dot)));
  const angleOut = Math.acos(Math.min(1, Math.abs(reflected.x * normal.x + reflected.y * normal.y)));
  const reflectOk = Math.abs(angleIn - angleOut) < 1e-9;
  const crossDeg = (Math.acos(Math.min(1, Math.max(-1, incident.x * reflected.x + incident.y * reflected.y))) * 180) / Math.PI;
  let t = Infinity;
  if (reflected.x > 1e-9) t = Math.min(t, (MIRROR_ARENA.w - shard.x) / reflected.x);
  if (reflected.x < -1e-9) t = Math.min(t, (0 - shard.x) / reflected.x);
  if (reflected.y > 1e-9) t = Math.min(t, (MIRROR_ARENA.h - shard.y) / reflected.y);
  if (reflected.y < -1e-9) t = Math.min(t, (0 - shard.y) / reflected.y);
  const target = { x: shard.x + reflected.x * t, y: shard.y + reflected.y * t };
  return { shard, incident, reflected, normal, target, crossDeg, reflectOk, guided };
}

/**
 * B2·B5 **분신 조준** (Beta 5.1.0).
 *
 * 본체는 플레이어를 정확히 조준하고, 분신은 **자기 위치에서** 플레이어를 조준한다.
 * 다만 본체 조준선과의 차가 20° 미만이면(F-10·M-R3) 고정된 방향으로 20° 벌린다.
 * 분신1은 −20°(시계), 분신2는 +20°(반시계) 쪽으로 벌려 두 분신이 같은 선이 되지 않게 한다.
 * 조준은 **예고 시작 시점의 플레이어 위치**만 쓰고, 그 뒤로는 프로그램이 고정된다.
 */
export function mirrorAimFrom(entity: MirrorEntityId, player: Vec2, cloneCount: 1 | 2 = 2): number {
  const anchor = entityAnchor(entity, cloneCount);
  const own = Math.atan2(player.y - anchor.y, player.x - anchor.x);
  if (entity === 'body') return own;
  const base = Math.atan2(player.y - MIRROR_BODY.y, player.x - MIRROR_BODY.x);
  const diffDeg = (wrapAngle(own - base) * 180) / Math.PI;
  if (Math.abs(diffDeg) >= MIRROR_MIN_ANGLE_GAP_DEG) return own;
  const sign = entity === 'clone1' ? -1 : 1;
  return base + (sign * MIRROR_MIN_ANGLE_GAP_DEG * Math.PI) / 180;
}

/** 궤도 방향 후보 순서(16방향) — 아레나 중심 쪽부터 시계·반시계를 번갈아 본다. */
const ORBIT_DIR_ORDER = [0, 1, 15, 2, 14, 3, 13, 4, 12, 5, 11, 6, 10, 7, 9, 8] as const;

/**
 * B3 **유도 궤도 중심** (Beta 5.1.0).
 *
 * `C = P + R·u` 로 두면 `|C−P| = R` 이므로 **링이 플레이어가 섰던 자리를 정확히 지난다**.
 * `u`는 아레나 중심 방향을 기준으로 16방향을 결정론적으로 탐색해, 중심이 경계 30px 안쪽에
 * 들어오는 첫 방향을 쓴다. 클램프로 끝내면 `|C−P| = R` 이 깨져 링이 플레이어를 지나지 않으므로,
 * 유효한 방향이 하나도 없을 때도 클램프하지 않고 중심 방향을 그대로 쓴다(대체 규칙).
 *
 * 코어 시작 각도는 플레이어 각도보다 `MIRROR_B3_LEAD_FRAMES` 만큼 앞선다 — 판정이 시작되고
 * 4f 뒤에 코어가 플레이어가 섰던 점을 지난다. 예고 링과 판정 링은 같은 중심·반지름을 쓴다.
 */
export function mirrorOrbitCenter(player: Vec2, index: 0 | 1 | 2 = 0): { cx: number; cy: number; angle0: number } {
  const toCenter = Math.atan2(MIRROR_ARENA.h / 2 - player.y, MIRROR_ARENA.w / 2 - player.x);
  const step = (Math.PI * 2) / 16;
  const offset = MIRROR_B3_CLONE_DIR_STEPS[index];
  let chosen = toCenter;
  for (const k of ORBIT_DIR_ORDER) {
    const a = toCenter + (k + offset) * step;
    const cx = player.x + Math.cos(a) * MIRROR_B3_ORBIT_RADIUS;
    const cy = player.y + Math.sin(a) * MIRROR_B3_ORBIT_RADIUS;
    if (
      cx >= MIRROR_B3_CENTER_INSET &&
      cx <= MIRROR_ARENA.w - MIRROR_B3_CENTER_INSET &&
      cy >= MIRROR_B3_CENTER_INSET &&
      cy <= MIRROR_ARENA.h - MIRROR_B3_CENTER_INSET
    ) {
      chosen = a;
      break;
    }
  }
  const cx = player.x + Math.cos(chosen) * MIRROR_B3_ORBIT_RADIUS;
  const cy = player.y + Math.sin(chosen) * MIRROR_B3_ORBIT_RADIUS;
  const angleP = Math.atan2(player.y - cy, player.x - cx);
  return { cx, cy, angle0: angleP - MIRROR_B3_SPIN * MIRROR_B3_LEAD_FRAMES };
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. 공격 유닛 생성기
// ─────────────────────────────────────────────────────────────────────────────

let uidSeed = 0;
function nextUid(): number {
  uidSeed += 1;
  return uidSeed;
}

export function resetMirrorUid(n = 0): void {
  uidSeed = n;
}

function entityAnchor(entity: MirrorEntityId, cloneCount: 1 | 2): Vec2 {
  if (entity === 'body') return { ...MIRROR_BODY };
  // 분신이 1개뿐인 단계(쉬움·보통·어려움 1~2단계)에서는 두 슬롯 라벨이 모두 그 1개를 가리킨다.
  if (cloneCount === 1) return { ...MIRROR_CLONE_ANCHORS[1] };
  return { ...MIRROR_CLONE_ANCHORS[entity === 'clone1' ? 1 : 2] };
}

export function mirrorEntityAnchor(entity: MirrorEntityId, cloneCount: 1 | 2): Vec2 {
  return entityAnchor(entity, cloneCount);
}

function damageFor(entity: MirrorEntityId): number {
  // 일반 공격: 본체 2 / 분신 1 (설계 §19-1).
  return entity === 'body' ? 2 : 1;
}

/**
 * B1 띠 위치(본체·분신1·분신2). 위치 오프셋 P 110px이며, 벽에 붙어 클램프되어도
 * F-10(원본과 복제 ≥ 90px)과 분신끼리의 간격을 유지한다.
 */
export function mirrorB1BandPositions(
  axis: 'h' | 'v',
  target: number,
): { body: number; cloneLeft: number; cloneRight: number } {
  const lo = 30;
  const hi = (axis === 'h' ? MIRROR_ARENA.h : MIRROR_ARENA.w) - 30;
  const body = clamp(target, lo + MIRROR_B1_CLONE_OFFSET, hi - MIRROR_B1_CLONE_OFFSET);
  return {
    body,
    cloneLeft: clamp(body - MIRROR_B1_CLONE_OFFSET, lo, hi),
    cloneRight: clamp(body + MIRROR_B1_CLONE_OFFSET, lo, hi),
  };
}

export function makeB1(
  entity: MirrorEntityId,
  warnStart: number,
  difficulty: Difficulty,
  bandPos: number,
  orientation: 'h' | 'v',
): MirrorUnit {
  const warnFrames = MIRROR_WARN.B1[difficulty];
  const band: MirrorBand = { kind: 'band', orient: orientation, pos: bandPos, half: MIRROR_B1_HALF };
  return {
    uid: nextUid(),
    id: 'B1',
    entity,
    warnStart,
    warnFrames,
    warning: band,
    hit: band,
    activations: [{ start: warnStart + warnFrames, frames: MIRROR_B1_ACTIVE, damage: damageFor(entity) }],
  };
}

export function makeB2(
  entity: MirrorEntityId,
  warnStart: number,
  difficulty: Difficulty,
  cloneCount: 1 | 2,
  player: Vec2,
): MirrorUnit {
  const warnFrames = MIRROR_WARN.B2[difficulty];
  const anchor = entityAnchor(entity, cloneCount);
  const start = warnStart + warnFrames;
  const angle = mirrorAimFrom(entity, player, cloneCount);
  const throwGeom: MirrorThrow = {
    kind: 'throw',
    x0: anchor.x,
    y0: anchor.y,
    angle,
    speed: MIRROR_B2_SPEED,
    range: MIRROR_B2_RANGE,
    radius: MIRROR_B2_RADIUS,
  };
  // 예고 도형: 발사 방향으로 왕복하는 왕복선(폭 24 = 기체 지름).
  const line: MirrorPoly = {
    kind: 'poly',
    points: [
      { x: anchor.x, y: anchor.y },
      { x: anchor.x + Math.cos(angle) * MIRROR_B2_RANGE, y: anchor.y + Math.sin(angle) * MIRROR_B2_RANGE },
    ],
    half: MIRROR_B2_RADIUS,
  };
  return {
    uid: nextUid(),
    id: 'B2',
    entity,
    warnStart,
    warnFrames,
    warning: line,
    hit: throwGeom,
    activations: [{ start, frames: MIRROR_B2_ACTIVE, damage: damageFor(entity) }],
  };
}

export function makeB3(
  entity: MirrorEntityId,
  warnStart: number,
  difficulty: Difficulty,
  player: Vec2,
  phaseFrames: number,
): MirrorUnit {
  const warnFrames = MIRROR_WARN.B3[difficulty];
  const index: 0 | 1 | 2 = entity === 'body' ? 0 : entity === 'clone1' ? 1 : 2;
  const center = mirrorOrbitCenter(player, index);
  const orbit: MirrorOrbit = {
    kind: 'orbit',
    cx: center.cx,
    cy: center.cy,
    radius: MIRROR_B3_ORBIT_RADIUS,
    angle0: center.angle0 + MIRROR_B3_SPIN * phaseFrames,
    spin: MIRROR_B3_SPIN,
    coreR: MIRROR_B3_CORE_RADIUS,
  };
  return {
    uid: nextUid(),
    id: 'B3',
    entity,
    warnStart,
    warnFrames,
    warning: orbit,
    hit: orbit,
    activations: [{ start: warnStart + warnFrames, frames: MIRROR_B3_ACTIVE, damage: damageFor(entity) }],
  };
}

export function makeB4(warnStart: number, difficulty: Difficulty, shardIndex: 0 | 1, player: Vec2): MirrorUnit {
  const warnFrames = MIRROR_WARN.B4[difficulty];
  const geo = mirrorAimedShardGeometry(shardIndex, player);
  const points: Vec2[] = [{ ...MIRROR_BODY }, { ...geo.shard }, { ...geo.target }];
  const poly: MirrorPoly = { kind: 'poly', points, half: MIRROR_B4_HALF };
  const fire1 = warnStart + warnFrames;
  return {
    uid: nextUid(),
    id: 'B4',
    entity: 'body',
    warnStart,
    warnFrames,
    // V-1: 본체→조각→목표를 잇는 **연결된 폴리라인 1개**. 두 도형으로 쪼개지 않는다.
    warning: poly,
    // 판정은 같은 폴리라인의 2구간을 18f 시차로 쓴다(그리기·판정 단일 모델).
    hit: poly,
    activations: [
      { start: fire1, frames: MIRROR_B4_ACTIVE, damage: 2, segment: 0 },
      { start: fire1 + MIRROR_B4_SECOND_DELAY, frames: MIRROR_B4_ACTIVE, damage: 1, segment: 1 },
    ],
  };
}

export function makeB5(
  entity: MirrorEntityId,
  warnStart: number,
  difficulty: Difficulty,
  cloneCount: 1 | 2,
  player: Vec2,
): MirrorUnit {
  const warnFrames = MIRROR_WARN.B5[difficulty];
  const anchor = entityAnchor(entity, cloneCount);
  const aim = mirrorAimFrom(entity, player, cloneCount);
  const start = warnStart + warnFrames;
  const end = { x: anchor.x + Math.cos(aim) * MIRROR_B5_DASH, y: anchor.y + Math.sin(aim) * MIRROR_B5_DASH };
  const line: MirrorPoly = { kind: 'poly', points: [{ ...anchor }, end], half: MIRROR_B5_HALF };
  return {
    uid: nextUid(),
    id: 'B5',
    entity,
    warnStart,
    warnFrames,
    warning: line,
    hit: line,
    activations: [{ start, frames: MIRROR_B5_ACTIVE, damage: damageFor(entity) }],
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. 난이도 × 단계 조합표 (§19-3)
// ─────────────────────────────────────────────────────────────────────────────

interface UnitSpec {
  id: MirrorAttackId;
  entity: MirrorEntityId;
  at: number;
  /** B3 두 번째 웨이브 등 같은 공격의 추가 발동. */
  waves?: number;
  /** B3 위상 오프셋 사용 여부(보통 3단계는 위치만). */
  phase?: boolean;
}

const STAGE_SPECS: Record<Difficulty, UnitSpec[][]> = {
  easy: [
    // 1단계: B1 첫 등장 = 본체 + 분신 1개(L1). 세 번 반복해 몸으로 익힌다.
    [
      { id: 'B1', entity: 'body', at: 0 },
      { id: 'B1', entity: 'clone1', at: 52 },
      { id: 'B1', entity: 'body', at: 150 },
      { id: 'B1', entity: 'clone1', at: 202 },
      { id: 'B1', entity: 'body', at: 300 },
      { id: 'B1', entity: 'clone1', at: 352 },
    ],
    // 2단계: B2 첫 등장(사거리 330 — 아래쪽에 서 있어도 닿는다).
    [
      { id: 'B2', entity: 'body', at: 0 },
      { id: 'B2', entity: 'clone1', at: 52 },
      { id: 'B2', entity: 'body', at: 132 },
      { id: 'B2', entity: 'clone1', at: 184 },
    ],
    // 3단계: B1·B2 교대.
    [
      { id: 'B1', entity: 'body', at: 0 },
      { id: 'B1', entity: 'clone1', at: 52 },
      { id: 'B2', entity: 'body', at: 90 },
      { id: 'B2', entity: 'clone1', at: 142 },
      { id: 'B1', entity: 'body', at: 300 },
      { id: 'B1', entity: 'clone1', at: 352 },
    ],
    // 4단계: B2로 시작해 B1 두 묶음으로 닫는다.
    [
      { id: 'B2', entity: 'body', at: 0 },
      { id: 'B2', entity: 'clone1', at: 52 },
      { id: 'B1', entity: 'body', at: 150 },
      { id: 'B1', entity: 'body', at: 200 },
      { id: 'B1', entity: 'clone1', at: 252 },
      { id: 'B1', entity: 'body', at: 300 },
      { id: 'B1', entity: 'clone1', at: 352 },
    ],
  ],
  normal: [
    // 1단계: B1→B2 교대.
    [
      { id: 'B1', entity: 'body', at: 0 },
      { id: 'B1', entity: 'clone1', at: 36 },
      { id: 'B2', entity: 'body', at: 90 },
      { id: 'B2', entity: 'clone1', at: 126 },
      { id: 'B1', entity: 'body', at: 60 },
      { id: 'B1', entity: 'body', at: 290 },
      { id: 'B1', entity: 'clone1', at: 326 },
    ],
    // 2단계: B2로 시작해 B1 두 번.
    [
      { id: 'B2', entity: 'body', at: 0 },
      { id: 'B2', entity: 'clone1', at: 36 },
      { id: 'B1', entity: 'body', at: 150 },
      { id: 'B1', entity: 'body', at: 200 },
      { id: 'B1', entity: 'clone1', at: 236 },
      { id: 'B1', entity: 'body', at: 320 },
      { id: 'B1', entity: 'clone1', at: 356 },
    ],
    // 3단계: B3 단독(첫 등장, **위치 오프셋만** — 위상 없음. L1-b). 세 웨이브.
    [
      { id: 'B3', entity: 'body', at: 0 },
      { id: 'B3', entity: 'clone1', at: 36, phase: false },
      { id: 'B3', entity: 'body', at: 150 },
      { id: 'B3', entity: 'clone1', at: 186, phase: false },
      { id: 'B3', entity: 'body', at: 300 },
      { id: 'B3', entity: 'clone1', at: 336, phase: false },
    ],
    // 4단계: B2·B3 조합(위상 오프셋 포함) + B1 마무리.
    [
      { id: 'B2', entity: 'body', at: 0 },
      { id: 'B2', entity: 'clone1', at: 36 },
      { id: 'B3', entity: 'body', at: 210 },
      { id: 'B3', entity: 'clone1', at: 246, phase: true },
      { id: 'B1', entity: 'body', at: 320 },
      { id: 'B1', entity: 'clone1', at: 356 },
    ],
  ],
  hard: [
    // 1단계: B1→B2→B3 순차(차용 3종 소개).
    [
      { id: 'B1', entity: 'body', at: 0 },
      { id: 'B1', entity: 'clone1', at: 26 },
      { id: 'B2', entity: 'body', at: 90 },
      { id: 'B2', entity: 'clone1', at: 116 },
      { id: 'B3', entity: 'body', at: 290 },
      { id: 'B3', entity: 'clone1', at: 316 },
    ],
    // 2단계: B5 단독(본체만, 첫 등장 — L2). 70f 간격 6회.
    [
      { id: 'B5', entity: 'body', at: 0 },
      { id: 'B5', entity: 'body', at: 70 },
      { id: 'B5', entity: 'body', at: 140 },
      { id: 'B5', entity: 'body', at: 210 },
      { id: 'B5', entity: 'body', at: 280 },
      { id: 'B5', entity: 'body', at: 350 },
    ],
    // 3단계: B4 단독(본체만, 첫 등장 — L2). 70f 간격 6회.
    [
      { id: 'B4', entity: 'body', at: 0 },
      { id: 'B4', entity: 'body', at: 70 },
      { id: 'B4', entity: 'body', at: 140 },
      { id: 'B4', entity: 'body', at: 210 },
      { id: 'B4', entity: 'body', at: 280 },
      { id: 'B4', entity: 'body', at: 350 },
    ],
    // 4단계: B1(3개체)→B2→B5→B4. 분신 2(L1-c 뒤 조합 시험). 네 패턴.
    [
      { id: 'B1', entity: 'body', at: 0 },
      { id: 'B1', entity: 'clone1', at: 26 },
      { id: 'B1', entity: 'clone2', at: 52 },
      { id: 'B2', entity: 'body', at: 90 },
      { id: 'B2', entity: 'clone2', at: 116 },
      { id: 'B5', entity: 'body', at: 290 },
      { id: 'B4', entity: 'body', at: 340 },
    ],
  ],
  impossible: [
    // 1단계: B1 + 분신 2체(개체 3) ×3.
    [
      { id: 'B1', entity: 'body', at: 0 },
      { id: 'B1', entity: 'clone1', at: 24 },
      { id: 'B1', entity: 'clone2', at: 48 },
      { id: 'B1', entity: 'body', at: 150 },
      { id: 'B1', entity: 'clone1', at: 174 },
      { id: 'B1', entity: 'clone2', at: 198 },
      { id: 'B1', entity: 'body', at: 300 },
      { id: 'B1', entity: 'clone1', at: 324 },
      { id: 'B1', entity: 'clone2', at: 348 },
    ],
    // 2단계: B5 단독(본체만) — 70f 간격 6회.
    [
      { id: 'B5', entity: 'body', at: 0 },
      { id: 'B5', entity: 'body', at: 70 },
      { id: 'B5', entity: 'body', at: 140 },
      { id: 'B5', entity: 'body', at: 210 },
      { id: 'B5', entity: 'body', at: 280 },
      { id: 'B5', entity: 'body', at: 350 },
    ],
    // 3단계: B4 단독(본체만) — 70f 간격 6회.
    [
      { id: 'B4', entity: 'body', at: 0 },
      { id: 'B4', entity: 'body', at: 70 },
      { id: 'B4', entity: 'body', at: 140 },
      { id: 'B4', entity: 'body', at: 210 },
      { id: 'B4', entity: 'body', at: 280 },
      { id: 'B4', entity: 'body', at: 350 },
    ],
    // 4단계: 다섯 패턴 전부 — B1→B2→B4→B3→B5(동시 공격 2 이하 유지).
    [
      { id: 'B1', entity: 'body', at: 0 },
      { id: 'B1', entity: 'clone1', at: 24 },
      { id: 'B2', entity: 'body', at: 48 },
      { id: 'B2', entity: 'clone2', at: 72 },
      { id: 'B4', entity: 'body', at: 210 },
      { id: 'B3', entity: 'body', at: 280 },
      { id: 'B3', entity: 'clone1', at: 304 },
      { id: 'B1', entity: 'body', at: 350 },
      { id: 'B5', entity: 'body', at: 380 },
      { id: 'B5', entity: 'clone2', at: 404 },
    ],
  ],
};

/** 분신 수 — §10-2. 어려움은 3단계부터 2, 불가능은 항상 2. */
export function mirrorCloneCount(difficulty: Difficulty, stage: number, cycle = 1): 1 | 2 {
  if (cycle >= 4) return 2;
  if (difficulty === 'impossible') return 2;
  if (difficulty === 'hard' && stage >= 3) return 2;
  return 1;
}

/**
 * 공격 창·반격 전환 예약·반격 길이.
 * 4단계는 조합이 끝난 뒤 반격으로 넘어가는 90f를 미리 비워 둔다(F-8).
 */
export function mirrorTiming(difficulty: Difficulty): { window: number; warnDeadline: number; counter: number } {
  const window = difficulty === 'impossible' ? MIRROR_WINDOW.impossible : MIRROR_WINDOW.normal;
  return { window, warnDeadline: window - MIRROR_COUNTER_RESERVE, counter: MIRROR_COUNTER[difficulty] };
}

/**
 * 한 단계의 프로그램을 만든다. 플레이어 위치는 **예고 시작 시점의 조준**에만 쓰이고,
 * 그 뒤로는 프로그램이 고정된다(예고 도형과 판정이 같은 값을 쓰기 위한 조건 W-4).
 */
export function mirrorProgram(
  difficulty: Difficulty,
  stage: 1 | 2 | 3 | 4,
  player: Vec2 = { x: 240, y: 380 },
  cycle = 1,
): MirrorProgram {
  resetMirrorUid();
  const specs = STAGE_SPECS[difficulty][stage - 1];
  const delta = MIRROR_DELTA[difficulty];
  const cloneCount = mirrorCloneCount(difficulty, stage, cycle);
  const { window, warnDeadline, counter } = mirrorTiming(difficulty);

  // B1 띠는 축을 번갈아 쓴다(h/v) — 같은 축만 나오면 횡이동만으로 전부 피할 수 있다.
  let b1Band: { body: number; cloneLeft: number; cloneRight: number; orient: 'h' | 'v' } = {
    body: 0,
    cloneLeft: 0,
    cloneRight: 0,
    orient: 'h',
  };
  const units: MirrorUnit[] = [];
  let b1Index = 0;
  let b4Index = 0;

  for (const spec of specs) {
    if (spec.id === 'B1') {
      // 같은 '묶음'의 B1들은 하나의 띠 위치를 공유한다(복제는 같은 축·같은 폭, 위치만 오프셋).
      if (spec.entity === 'body') {
        const orient: 'h' | 'v' = b1Index % 2 === 0 ? 'h' : 'v';
        const target = orient === 'h' ? player.y : player.x;
        const pos = mirrorB1BandPositions(orient, target);
        b1Band = { ...pos, orient };
        b1Index += 1;
      }
      const pos = spec.entity === 'body' ? b1Band.body : spec.entity === 'clone1' ? b1Band.cloneLeft : b1Band.cloneRight;
      units.push(makeB1(spec.entity, spec.at, difficulty, pos, b1Band.orient));
    } else if (spec.id === 'B2') {
      units.push(makeB2(spec.entity, spec.at, difficulty, cloneCount, player));
    } else if (spec.id === 'B3') {
      const phase = spec.phase ? delta : 0;
      units.push(makeB3(spec.entity, spec.at, difficulty, player, phase));
    } else if (spec.id === 'B4') {
      units.push(makeB4(spec.at, difficulty, (b4Index % 2) as 0 | 1, player));
      b4Index += 1;
    } else {
      units.push(makeB5(spec.entity, spec.at, difficulty, cloneCount, player));
    }
  }

  units.sort((a, b) => a.warnStart - b.warnStart || a.uid - b.uid);
  return {
    difficulty,
    stage,
    cycle,
    delta,
    cloneCount,
    window,
    warnDeadline,
    counter,
    reversed: false,
    units,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. 무한모드 사다리 (§5 · §11-2)
// ─────────────────────────────────────────────────────────────────────────────

export interface MirrorEndlessParams {
  cycle: number;
  delta: number;
  cloneCount: 1 | 2;
  warnCap: number;
  reversed: boolean;
  label: string;
}

export function mirrorEndlessParams(cycle: number): MirrorEndlessParams {
  if (cycle <= 3) return { cycle, delta: 24, cloneCount: 1, warnCap: 2, reversed: false, label: '기본 복제' };
  if (cycle <= 5) return { cycle, delta: 21, cloneCount: 2, warnCap: 3, reversed: false, label: '위치·각도 혼용' };
  if (cycle <= 7) return { cycle, delta: 20, cloneCount: 2, warnCap: 3, reversed: true, label: '역상(B6)' };
  if (cycle <= 9) return { cycle, delta: 18, cloneCount: 2, warnCap: 4, reversed: false, label: '예고선+투사체 교차' };
  return { cycle, delta: 18, cloneCount: 2, warnCap: 4, reversed: false, label: '동시 공격 2 + 1개체 대기' };
}

/**
 * 무한모드 한 사이클의 프로그램(S0 골격).
 * 구성은 불가능 4단계와 같은 **이미 배운 패턴의 재배열**이고, 지연·개체·예고 상한만
 * 사다리에서 내려온다. 6~7사이클은 B6(역상)으로 **첫 복제 쌍의 순서만** 뒤집는다(새 공격 0).
 */
export function mirrorEndlessProgram(cycle: number, player: Vec2 = { x: 240, y: 380 }): MirrorProgram {
  resetMirrorUid();
  const params = mirrorEndlessParams(cycle);
  const difficulty: Difficulty = 'impossible';
  const window = 600;
  const units: MirrorUnit[] = [];
  const cloneEntities: MirrorEntityId[] = params.cloneCount === 2 ? ['clone1', 'clone2'] : ['clone1'];

  const blocks: Array<'B1' | 'B2' | 'B3' | 'B5'> =
    cycle >= 4 ? ['B1', 'B2', 'B3', 'B5'] : ['B1', 'B2', 'B3'];
  let t = 0;
  for (const id of blocks) {
    const first = params.reversed && id === 'B1' ? cloneEntities[0] : 'body';
    // B1은 판정 활성 8f라 분신 2체가 모두 이어서 쏠 수 있지만, 지속이 긴 B2·B3·B5는
    // 한 번에 한 분신만 공격한다(동시 공격 2 상한 — 나머지 개체는 대기).
    const attackers = id === 'B1' ? cloneEntities : cloneEntities.slice(0, 1);
    const order: MirrorEntityId[] = [first, ...(first === 'body' ? attackers : ['body' as MirrorEntityId])];
    // 원본/복제를 순서대로 Δ 간격으로 배치한다(역상이면 분신이 먼저).
    order.forEach((entity, index) => {
      const at = t + index * params.delta;
      if (entity === 'body') {
        if (id === 'B1') {
          const pos = mirrorB1BandPositions('h', player.y);
          units.push(makeB1('body', at, difficulty, pos.body, 'h'));
        } else if (id === 'B2') {
          units.push(makeB2('body', at, difficulty, params.cloneCount, player));
        } else if (id === 'B3') {
          units.push(makeB3('body', at, difficulty, player, params.delta));
        } else {
          units.push(makeB5('body', at, difficulty, params.cloneCount, player));
        }
      } else {
        if (id === 'B1') {
          const pos = mirrorB1BandPositions('h', player.y);
          units.push(makeB1(entity, at, difficulty, entity === 'clone2' ? pos.cloneRight : pos.cloneLeft, 'h'));
        } else if (id === 'B2') {
          units.push(makeB2(entity, at, difficulty, params.cloneCount, player));
        } else if (id === 'B3') {
          units.push(makeB3(entity, at, difficulty, player, params.delta));
        } else {
          units.push(makeB5(entity, at, difficulty, params.cloneCount, player));
        }
      }
    });
    // 다음 블록: 이번 블록의 마지막 판정이 끝난 뒤 새 예고를 시작한다.
    const blockEnd = units.reduce((max, u) => {
      const last = u.activations[u.activations.length - 1];
      return Math.max(max, last.start + last.frames);
    }, 0);
    t = blockEnd + MIRROR_ENDLESS_NEW_WARNING_MIN;
  }

  units.sort((a, b) => a.warnStart - b.warnStart || a.uid - b.uid);
  return {
    difficulty,
    stage: 4,
    cycle,
    delta: params.delta,
    cloneCount: params.cloneCount,
    window,
    warnDeadline: window - MIRROR_COUNTER_RESERVE,
    counter: MIRROR_COUNTER.impossible,
    reversed: params.reversed,
    units,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 6-1. 불가능 최종 폭주 (S3-B, 설계 §11-3 — B안 Δ24)
// ─────────────────────────────────────────────────────────────────────────────

/** 예열 — 공격·예고 없음(2초). */
export const MIRROR_RAMPAGE_WARMUP = 120;
/** 폭주 본편(22초). */
export const MIRROR_RAMPAGE_RUNTIME = 1320;
/** 폭주 전체 창 = 예열 + 본편(24초). */
export const MIRROR_RAMPAGE_WINDOW = MIRROR_RAMPAGE_WARMUP + MIRROR_RAMPAGE_RUNTIME;
/** 폭주 복제 지연 — 24f(B안. Δ18은 비무한 P2 24f와 충돌해 채택하지 않았다). */
export const MIRROR_RAMPAGE_DELTA = 24;
/** 마지막 반격 창을 위해 새 예고를 멈추는 구간(기존 반격 예약과 같은 90f). */
export const MIRROR_RAMPAGE_RESERVE = 90;

interface RampageBlock {
  id: 'B1' | 'B2' | 'B3';
  entities: MirrorEntityId[];
  at: number;
}

/** 폭주 4구간 — 새 공격 없이 B1~B3만 재배열한다(B4·B5 제외, §19-1). */
function rampagePhases(): Array<{ name: string; start: number; end: number; blocks: RampageBlock[] }> {
  const w = MIRROR_RAMPAGE_WARMUP;
  return [
    {
      name: '1구간 단일 복제 연쇄',
      start: w,
      end: w + 240,
      blocks: [
        { id: 'B1', entities: ['body', 'clone1'], at: w },
        { id: 'B1', entities: ['body', 'clone1'], at: w + 120 },
        { id: 'B1', entities: ['body', 'clone1'], at: w + 180 },
      ],
    },
    {
      name: '2구간 교차 복제',
      start: w + 240,
      end: w + 660,
      blocks: [
        { id: 'B2', entities: ['body'], at: w + 240 },
        { id: 'B3', entities: ['clone1'], at: w + 360 },
        { id: 'B2', entities: ['body'], at: w + 480 },
        { id: 'B3', entities: ['clone1'], at: w + 528 },
        { id: 'B3', entities: ['clone1'], at: w + 600 },
      ],
    },
    {
      name: '3구간 3개체 압박',
      start: w + 660,
      end: w + 1020,
      blocks: [
        { id: 'B1', entities: ['body', 'clone1', 'clone2'], at: w + 720 },
        { id: 'B2', entities: ['body', 'clone1'], at: w + 840 },
      ],
    },
    {
      name: '4구간 전 패턴 겹침',
      start: w + 1020,
      end: MIRROR_RAMPAGE_WINDOW,
      blocks: [
        { id: 'B2', entities: ['body'], at: w + 1020 },
        { id: 'B3', entities: ['clone1'], at: w + 1040 },
        { id: 'B1', entities: ['body', 'clone1', 'clone2'], at: MIRROR_RAMPAGE_WINDOW - MIRROR_RAMPAGE_RESERVE - 60 },
      ],
    },
  ];
}

/** 폭주 구간 이름(연출·문서용). */
export const MIRROR_RAMPAGE_PHASES = rampagePhases().map((phase) => ({ name: phase.name, start: phase.start, end: phase.end }));

/**
 * 불가능 최종 폭주 프로그램.
 *
 * - 4단계 공격 창이 끝난 뒤 반격 창 대신 들어온다(폭주 중 반격 없음).
 * - 예열 120f + 본편 1,320f = 1,440f. 마지막 90f에는 새 예고를 시작하지 않는다.
 * - 종료 후 **마지막 반격 1회**(성공하면 네 번째 반격으로 격파).
 * - 공격은 B1~B3만. 결정론(`Math.random` 0) — 플레이어 위치는 조준각에만 쓰인다.
 */
export function mirrorRampageProgram(player: Vec2 = { x: 240, y: 380 }): MirrorProgram {
  resetMirrorUid();
  const delta = MIRROR_RAMPAGE_DELTA;
  // 벽에 붙은 플레이어를 그대로 조준하면 조준선이 벽을 스쳐 통로가 26px까지 좁아진다.
  // 조준점만 벽에서 60px 안쪽으로 당겨 **벽 코너에서도 40px 통로**를 지킨다(판정·기하는 그대로).
  const aimAt = { x: clamp(player.x, 80, MIRROR_ARENA.w - 80), y: clamp(player.y, 80, MIRROR_ARENA.h - 80) };
  const cloneCount: 1 | 2 = 2;
  const units: MirrorUnit[] = [];
  let b1Index = 0;

  for (const phase of rampagePhases()) {
    for (const block of phase.blocks) {
      // 한 묶음은 같은 축·같은 띠 위치를 공유한다(B1).
      const orient: 'h' | 'v' = b1Index % 2 === 0 ? 'h' : 'v';
      const bandPos = mirrorB1BandPositions(orient, orient === 'h' ? aimAt.y : aimAt.x);
      if (block.id === 'B1' && block.entities.includes('body')) b1Index += 1;
      for (const entity of block.entities) {
        const index = entity === 'body' ? 0 : entity === 'clone1' ? 1 : 2;
        const at = block.at + index * delta;
        if (block.id === 'B1') {
          const pos = entity === 'body' ? bandPos.body : entity === 'clone1' ? bandPos.cloneLeft : bandPos.cloneRight;
          units.push(makeB1(entity, at, 'impossible', pos, orient));
        } else if (block.id === 'B2') {
          units.push(makeB2(entity, at, 'impossible', cloneCount, aimAt));
        } else {
          units.push(makeB3(entity, at, 'impossible', aimAt, delta));
        }
      }
    }
  }

  units.sort((a, b) => a.warnStart - b.warnStart || a.uid - b.uid);
  return {
    difficulty: 'impossible',
    stage: 4,
    cycle: 1,
    delta,
    cloneCount,
    window: MIRROR_RAMPAGE_WINDOW,
    warnDeadline: MIRROR_RAMPAGE_WINDOW - MIRROR_RAMPAGE_RESERVE,
    counter: MIRROR_COUNTER.impossible,
    reversed: false,
    units,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 7. 판정·계측
// ─────────────────────────────────────────────────────────────────────────────

/** 코어·기체 위치(프레임 t). 순수 함수 — 같은 t면 항상 같은 좌표. */
export function mirrorThrowPosition(geom: MirrorThrow, t: number, fireStart: number): Vec2 {
  const d = t - fireStart;
  const outFrames = geom.range / geom.speed;
  let dist: number;
  if (d <= outFrames) dist = geom.speed * d;
  else dist = geom.range - geom.speed * (d - outFrames);
  return { x: geom.x0 + Math.cos(geom.angle) * dist, y: geom.y0 + Math.sin(geom.angle) * dist };
}

export function mirrorOrbitPosition(geom: MirrorOrbit, t: number, fireStart: number): Vec2 {
  const angle = geom.angle0 + geom.spin * (t - fireStart);
  return { x: geom.cx + Math.cos(angle) * geom.radius, y: geom.cy + Math.sin(angle) * geom.radius };
}

/** 활성 인덱스(없으면 -1). */
export function mirrorActivationIndex(unit: MirrorUnit, t: number): number {
  for (let i = 0; i < unit.activations.length; i += 1) {
    const a = unit.activations[i];
    if (t >= a.start && t < a.start + a.frames) return i;
  }
  return -1;
}

/**
 * **계수용** 예고 도형 생존 구간 = [warnStart, warnStart + warnFrames).
 * F-4(동시 예고 상한)와 §19-4 표의 값이 이 정의를 쓴다. B4도 1도형이다.
 */
export function mirrorWarningCounted(unit: MirrorUnit, t: number): boolean {
  return t >= unit.warnStart && t < unit.warnStart + unit.warnFrames;
}

/**
 * **그리기용** 예고 생존 구간.
 *
 * - 일반 공격: 계수 구간과 같다(발사와 함께 사라진다).
 * - B4: 2단 경로가 1단 발사 뒤 18f에 실행되므로, 그때까지 확정 경로로 남겨 둔다(V-2 "1단 종료 후 2단 강조").
 *   그래서 B4의 그리기 구간은 [warnStart, 2단 발사)이고, 계수 구간(1단 발사까지)보다 18f 길다.
 *   두 값을 섞지 않는다: 동시 예고 상한은 계수 구간으로, 화면 판독은 그리기 구간으로 판단한다.
 */
export function mirrorWarningAlive(unit: MirrorUnit, t: number): boolean {
  if (t < unit.warnStart) return false;
  if (t < unit.warnStart + unit.warnFrames) return true;
  if (unit.id !== 'B4' || unit.activations.length < 2) return false;
  return t < unit.activations[unit.activations.length - 1].start;
}

/** 이 프레임에 피해 판정을 내는 공격 유닛 수(동시 공격). */
export function mirrorConcurrentAttacks(program: MirrorProgram, t: number): number {
  return program.units.filter((u) => mirrorActivationIndex(u, t) >= 0).length;
}

/** 이 프레임에 살아 있는 예고 도형 수(동시 예고). */
export function mirrorConcurrentWarnings(program: MirrorProgram, t: number): number {
  return program.units.filter((u) => mirrorWarningCounted(u, t)).length;
}

/** 화면에 그려지는 보스 개체 수(본체 1 + 분신 수). */
export function mirrorEntityCount(program: MirrorProgram): number {
  return 1 + program.cloneCount;
}

function unitDamageAt(unit: MirrorUnit, t: number, px: number, py: number, pr: number): number {
  const index = mirrorActivationIndex(unit, t);
  if (index < 0) return 0;
  const act = unit.activations[index];
  const hit = unit.hit;
  if (hit.kind === 'band') {
    const d = hit.orient === 'h' ? Math.abs(py - hit.pos) : Math.abs(px - hit.pos);
    return d < hit.half + pr ? act.damage : 0;
  }
  if (hit.kind === 'poly') {
    let points = hit.points;
    if (act.segment !== undefined) points = [hit.points[act.segment], hit.points[act.segment + 1]];
    return distanceToPolyline(px, py, points) < hit.half + pr ? act.damage : 0;
  }
  if (hit.kind === 'orbit') {
    const p = mirrorOrbitPosition(hit, t, act.start);
    return Math.hypot(p.x - px, p.y - py) < hit.coreR + pr ? act.damage : 0;
  }
  const p = mirrorThrowPosition(hit, t, act.start);
  return Math.hypot(p.x - px, p.y - py) < hit.radius + pr ? act.damage : 0;
}

export interface MirrorHitResult {
  damage: number;
  uids: number[];
}

/**
 * 플레이어 중심 (px,py)·반지름 pr에 대한 피해.
 * 같은 프레임에 여러 판정이 겹쳐도 **최대 피해 1회**만 돌려준다(ME-15: 한 피해 구간에서 하트 1개 초과 금지).
 */
export function mirrorHitTest(program: MirrorProgram, t: number, px: number, py: number, pr = MIRROR_PLAYER_RADIUS): MirrorHitResult {
  let damage = 0;
  const uids: number[] = [];
  for (const unit of program.units) {
    const d = unitDamageAt(unit, t, px, py, pr);
    if (d > 0) {
      uids.push(unit.uid);
      damage = Math.max(damage, d);
    }
  }
  return { damage, uids };
}

/** 프레임 t에 위험한(피해 판정 반경에 들어오는) 중심 좌표인지 — 하네스·렌더가 같은 함수를 쓴다. */
export function mirrorDangerousAt(program: MirrorProgram, t: number, px: number, py: number, pr = MIRROR_PLAYER_RADIUS): boolean {
  return mirrorHitTest(program, t, px, py, pr).damage > 0;
}

// ─────────────────────────────────────────────────────────────────────────────
// 8. 프레임 기준 시계(ME-17)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * 전투 시계. `paused`면 프레임이 **멈춘다**(무적 90f·일시정지·탭 전환).
 * 지연 Δ는 이 시계의 프레임 차이로만 정의되므로, 벽시계나 누적 dt로 줄어들 수 없다.
 */
export interface MirrorRunState {
  program: MirrorProgram;
  clock: number;
  pausedFrames: number;
}

export function createMirrorRun(program: MirrorProgram): MirrorRunState {
  return { program, clock: 0, pausedFrames: 0 };
}

/** 한 프레임 진행. paused면 clock이 그대로다(ME-17·F-9). */
export function stepMirrorRun(run: MirrorRunState, paused = false): number {
  if (paused) run.pausedFrames += 1;
  else run.clock += 1;
  return run.clock;
}

/** 새로 예고가 시작되는 프레임 목록(오름차순). */
export function mirrorWarningStarts(program: MirrorProgram): number[] {
  return [...new Set(program.units.map((u) => u.warnStart))].sort((a, b) => a - b);
}

// ─────────────────────────────────────────────────────────────────────────────
// 9. 공정성 검증기 (F-1~F-12 중 엔진으로 판정 가능한 항목)
// ─────────────────────────────────────────────────────────────────────────────

export interface MirrorViolation {
  rule: string;
  detail: string;
}

/**
 * 프로그램 자체의 규칙 위반을 찾는다(안전 통로 F-1은 기하·이동 문제라 별도 하네스 대상).
 * 테스트와 보고서가 **같은 검사기**를 쓴다.
 */
export function validateMirrorProgram(program: MirrorProgram): MirrorViolation[] {
  const out: MirrorViolation[] = [];
  const minNewWarning = program.cycle >= 4 ? MIRROR_ENDLESS_NEW_WARNING_MIN : MIRROR_NEW_WARNING_MIN;

  // W-1 예고 하한 30f
  for (const u of program.units) {
    if (u.warnFrames < MIRROR_WARN_MIN) {
      out.push({ rule: 'W-1', detail: `${u.id}/${u.entity} 예고 ${u.warnFrames}f < 30f` });
    }
    // F-3과 같은 값. 설계 로스터 값과의 일치도 함께 본다.
    if (u.warnFrames !== MIRROR_WARN[u.id][program.difficulty]) {
      out.push({ rule: 'W-1b', detail: `${u.id} 예고 ${u.warnFrames}f ≠ 로스터 ${MIRROR_WARN[u.id][program.difficulty]}f` });
    }
    // 활성 구간이 창 안에서 끝나야 한다(반격 창에 피해가 남지 않는다).
    for (const a of u.activations) {
      if (a.start + a.frames > program.window) {
        out.push({ rule: 'W-window', detail: `${u.id}/${u.entity} 판정 종료 ${a.start + a.frames}f > 창 ${program.window}f` });
      }
    }
    // 반격 전환 예약 구간에는 새 예고를 시작하지 않는다(F-8).
    if (u.warnStart > program.warnDeadline) {
      out.push({ rule: 'F-8', detail: `${u.id}/${u.entity} 예고 시작 ${u.warnStart}f > 마감 ${program.warnDeadline}f` });
    }
  }

  // P2 / 새 예고 최소 간격
  const starts = mirrorWarningStarts(program);
  for (let i = 1; i < starts.length; i += 1) {
    if (starts[i] - starts[i - 1] < minNewWarning) {
      out.push({ rule: 'P2', detail: `새 예고 간격 ${starts[i] - starts[i - 1]}f < ${minNewWarning}f (${starts[i - 1]}→${starts[i]}f)` });
    }
  }

  // F-4 동시 예고 상한
  const warnCap = mirrorWarningCap(program.difficulty, program.cycle);
  let maxWarn = 0;
  let maxAtk = 0;
  for (let t = 0; t < program.window; t += 1) {
    maxWarn = Math.max(maxWarn, mirrorConcurrentWarnings(program, t));
    maxAtk = Math.max(maxAtk, mirrorConcurrentAttacks(program, t));
  }
  if (maxWarn > warnCap) out.push({ rule: 'F-4', detail: `동시 예고 ${maxWarn} > 상한 ${warnCap}` });
  if (maxAtk > MIRROR_MAX_CONCURRENT_ATTACKS) {
    out.push({ rule: '동시공격', detail: `동시 공격 ${maxAtk} > ${MIRROR_MAX_CONCURRENT_ATTACKS}` });
  }

  // M-R6 개체 상한
  if (mirrorEntityCount(program) > MIRROR_MAX_ENTITIES) {
    out.push({ rule: 'M-R6', detail: `개체 ${mirrorEntityCount(program)} > 3` });
  }

  // F-5 지연 하한
  if (program.delta < MIRROR_DELTA_MIN) out.push({ rule: 'F-5', detail: `Δ ${program.delta}f < 18f` });

  // ME-01 복제 지연: 같은 공격·같은 축의 원본→복제 간격이 정확히 Δ인지
  for (const clone of program.units) {
    if (clone.entity === 'body') continue;
    if (clone.id === 'B4') continue;
    const body = nearestPrecedingBody(program, clone);
    if (!body) continue;
    const gap = clone.warnStart - body.warnStart;
    // 복제 지연은 Δ의 정수배만 허용한다(분신이 2체인 단계에서 두 번째 분신은 2Δ 뒤에 시작).
    // 그 외 값은 M-R4 위반이다.
    if (gap < program.delta || gap % program.delta !== 0 || gap > program.delta * 2) {
      out.push({ rule: 'ME-01', detail: `${clone.id} 복제 Δ ${gap}f ∉ {${program.delta}, ${program.delta * 2}}(원본 ${body.warnStart}f)` });
    }
  }

  // F-10 / M-R8 동일 위치·각도 복제 금지
  for (const clone of program.units) {
    if (clone.entity === 'body') continue;
    const body = nearestPrecedingBody(program, clone);
    if (!body) continue;
    if (clone.id === 'B1' && body.hit.kind === 'band' && 'pos' in clone.hit && typeof clone.hit.pos === 'number') {
      const gap = Math.abs((clone.hit as MirrorBand).pos - (body.hit as MirrorBand).pos);
      if ((clone.hit as MirrorBand).orient !== (body.hit as MirrorBand).orient) {
        out.push({ rule: 'M-R8', detail: `B1 복제가 다른 축을 쓴다` });
      }
      if (gap < MIRROR_MIN_REPLICA_GAP) out.push({ rule: 'F-10', detail: `B1 복제 간격 ${gap.toFixed(1)}px < 90px` });
    }
    if ((clone.id === 'B2' || clone.id === 'B5') && clone.hit.kind === 'poly' && body.hit.kind === 'poly') {
      const a1 = Math.atan2(body.hit.points[1].y - body.hit.points[0].y, body.hit.points[1].x - body.hit.points[0].x);
      const a2 = Math.atan2(clone.hit.points[1].y - clone.hit.points[0].y, clone.hit.points[1].x - clone.hit.points[0].x);
      let diff = Math.abs(((a1 - a2) * 180) / Math.PI);
      diff = diff > 180 ? 360 - diff : diff;
      if (diff < MIRROR_MIN_ANGLE_GAP_DEG) {
        out.push({ rule: 'M-R3', detail: `${clone.id} 각도 차 ${diff.toFixed(1)}° < 20°` });
      }
    }
    if (clone.id === 'B3' && clone.hit.kind === 'orbit' && body.hit.kind === 'orbit') {
      const gap = Math.hypot(clone.hit.cx - body.hit.cx, clone.hit.cy - body.hit.cy);
      if (gap < MIRROR_MIN_REPLICA_GAP && Math.abs(clone.hit.angle0 - body.hit.angle0) < 0.001) {
        out.push({ rule: 'F-10', detail: `B3 복제 위치 ${gap.toFixed(1)}px·위상 0` });
      }
    }
  }

  // B4 V-1: 연결된 폴리라인 1개, 3점, 두 활성 구간이 같은 폴리라인의 서로 다른 선분
  for (const u of program.units) {
    if (u.id !== 'B4') continue;
    if (u.warning.kind !== 'poly' || u.warning.points.length !== 3) {
      out.push({ rule: 'V-1', detail: 'B4 예고가 3점 폴리라인이 아니다' });
    }
    if (u.hit.kind === 'poly' && u.warning.kind === 'poly') {
      const hitPoints = u.hit.points;
      const warnPoints = u.warning.points;
      const same =
        hitPoints.length === warnPoints.length &&
        hitPoints.every((p, i) => Math.abs(p.x - warnPoints[i].x) < 1e-9 && Math.abs(p.y - warnPoints[i].y) < 1e-9);
      if (!same) out.push({ rule: 'ME-16', detail: 'B4 판정 폴리라인과 예고 폴리라인이 다르다' });
    }
    if (u.activations.length !== 2) out.push({ rule: 'B4-2단', detail: `B4 활성 ${u.activations.length}개` });
    else {
      const [a, b] = u.activations;
      if (b.start - a.start !== MIRROR_B4_SECOND_DELAY) {
        out.push({ rule: 'B4-2단', detail: `B4 실행 시차 ${b.start - a.start}f ≠ 18f` });
      }
      if (a.segment !== 0 || b.segment !== 1) out.push({ rule: 'B4-2단', detail: 'B4 활성 구간이 1단/2단 선분을 쓰지 않는다' });
      if (a.damage !== 2 || b.damage !== 1) out.push({ rule: 'B4-피해', detail: `B4 피해 ${a.damage}/${b.damage} ≠ 2/1` });
    }
  }

  // B3 유도 궤도 — 코어 시작 좌표는 **별도 유효성 검사**를 한다(F-6의 고정 스폰 30px 규칙과 구분).
  // 코어 시작점은 플레이어 위치에서 유도된 값이라 경계 30px 규칙을 적용하지 않지만,
  // 아레나 밖에서 시작하면 화면에 보이지 않는 판정이 되므로 반드시 안쪽이어야 한다.
  for (const u of program.units) {
    if (u.id !== 'B3' || u.hit.kind !== 'orbit') continue;
    const act = u.activations[0];
    const spawn = mirrorOrbitPosition(u.hit, act.start, act.start);
    const inset = insetFromWall(spawn);
    if (inset < 0) out.push({ rule: 'B3-스폰', detail: `코어 시작 (${spawn.x.toFixed(1)},${spawn.y.toFixed(1)}) 가 아레나 밖(${inset.toFixed(1)}px)` });
    // 예고 링과 판정 링은 같은 중심·반지름을 쓴다.
    if (u.warning.kind !== 'orbit' || u.warning.cx !== u.hit.cx || u.warning.cy !== u.hit.cy || u.warning.radius !== u.hit.radius) {
      out.push({ rule: 'B3-예고일치', detail: 'B3 예고 링과 판정 링이 다르다' });
    }
  }

  // F-6 B4 조각이 경계에서 60px 안쪽
  for (const s of MIRROR_SHARDS) {
    if (insetFromWall(s) < 60) out.push({ rule: 'F-6', detail: `거울 조각이 경계에서 ${insetFromWall(s)}px` });
  }

  return out;
}

/** 같은 공격 ID의 복제에 대응하는 원본(가장 가까운 앞선 본체) — ME-01·F-10 검사의 기준. */
export function nearestPrecedingBody(program: MirrorProgram, unit: MirrorUnit): MirrorUnit | null {
  let best: MirrorUnit | null = null;
  for (const u of program.units) {
    if (u.id !== unit.id || u.entity !== 'body') continue;
    if (u.warnStart > unit.warnStart) continue;
    if (!best || u.warnStart > best.warnStart) best = u;
  }
  return best;
}

export function mirrorWarningCap(difficulty: Difficulty, cycle = 1): number {
  if (cycle >= 4) return mirrorEndlessParams(cycle).warnCap;
  if (difficulty === 'easy') return 1;
  if (difficulty === 'normal') return 2;
  if (difficulty === 'hard') return 3;
  return 4;
}

/**
 * 학습 순서(ME-19). 난이도별 **최초 등장**이 단독인지, 단독 소개 전에 조합되지 않았는지 본다.
 * - L1: 차용 3종(B1~B3)의 첫 등장은 본체 + 분신 1개(개체 2)
 * - L2: 고유 2종(B4·B5)의 첫 등장은 본체만
 * - L3: 불가능에 신규 공격 종류 0
 * - L4: 직접 선택 경로에서도 위 규칙이 성립(난이도별로 따로 검사)
 */
export function mirrorLearningOrderReport(programs: MirrorProgram[]): {
  violations: MirrorViolation[];
  firstAppearance: Array<{ difficulty: Difficulty; id: MirrorAttackId; stage: number; entity: MirrorEntityId; soloStage: boolean }>;
} {
  const violations: MirrorViolation[] = [];
  const firstAppearance: Array<{ difficulty: Difficulty; id: MirrorAttackId; stage: number; entity: MirrorEntityId; soloStage: boolean }> = [];
  const byDifficulty = new Map<Difficulty, MirrorProgram[]>();
  for (const p of programs) {
    const list = byDifficulty.get(p.difficulty) ?? [];
    list.push(p);
    byDifficulty.set(p.difficulty, list);
  }
  for (const [difficulty, list] of byDifficulty) {
    for (const id of MIRROR_ATTACK_IDS) {
      let first: { program: MirrorProgram; unit: MirrorUnit } | null = null;
      for (const program of [...list].sort((a, b) => a.stage - b.stage)) {
        const unit = program.units.find((u) => u.id === id);
        if (unit) {
          first = { program, unit };
          break;
        }
      }
      if (!first) continue;
      const { program, unit } = first;
      const firstStageUnits = program.units.filter((u) => u.warnStart < unit.warnStart + 1);
      const othersBefore = program.units.filter((u) => u.id !== id && u.warnStart <= unit.warnStart + program.delta);
      const uniqueIds = new Set(program.units.map((u) => u.id));
      const soloStage = uniqueIds.size === 1;
      firstAppearance.push({ difficulty, id, stage: program.stage, entity: unit.entity, soloStage });
      if (id === 'B4' || id === 'B5') {
        if (unit.entity !== 'body') {
          violations.push({ rule: 'L2', detail: `${difficulty} ${program.stage}단계 ${id} 첫 등장이 본체 단독이 아니다(${unit.entity})` });
        }
        if (!soloStage) {
          violations.push({ rule: 'L2', detail: `${difficulty} ${program.stage}단계 ${id} 첫 등장 단계에 다른 패턴이 있다` });
        }
      } else {
        // L1: 첫 등장은 본체 + 분신 1개 이상(복제를 함께 보여 준다)
        if (unit.entity !== 'body') {
          violations.push({ rule: 'L1', detail: `${difficulty} ${id} 첫 등장이 본체가 아니다` });
        }
        if (!program.units.some((u) => u.id === id && u.entity !== 'body')) {
          violations.push({ rule: 'L1', detail: `${difficulty} ${id} 첫 등장에 복제가 없다` });
        }
      }
      void firstStageUnits;
      void othersBefore;
      // P6: 4단계 첫 등장 금지 — 새 패턴은 3단계까지 한 번 이상 등장해야 한다.
      if (program.stage === 4 && (id === 'B4' || id === 'B5')) {
        const earlier = [...list].filter((p) => p.stage < 4).some((p) => p.units.some((u) => u.id === id));
        if (!earlier) violations.push({ rule: 'P6', detail: `${difficulty} 4단계 첫 등장 ${id}` });
      }
    }
  }
  return { violations, firstAppearance };
}
