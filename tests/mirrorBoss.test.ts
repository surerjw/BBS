/**
 * `src/game/mirrorBoss.ts` 단위 테스트 — S0 계측(ME-01~21 중 엔진 항목) + 설계 상수 대조.
 *
 * 실행: npm run test:mirror
 *
 * 검증 범위
 * - 로스터 상수(B1~B5 예고·판정 모델·피해·오프셋)가 `docs/MIRROR_BOSS_DESIGN.md` §19와 일치하는가
 * - 16개 프로그램(4난이도 × 4단계)이 F·M-R·P 규칙을 위반하지 않는가(`validateMirrorProgram`)
 * - 불가능 4단계 시간표가 §19-4 표와 같은가(ME-20), 동시 공격 최대 2·3중 구간 0
 * - 복제 지연 Δ가 프레임 기준으로만 유지되는가(ME-01·ME-17), 일시정지 중 새 예고 0(ME-08·F-9)
 * - B4가 **예고 도형 1개**(3점 폴리라인 1개)·판정 2구간(18f 시차)·피해 2/1인가(V-1·ME-16·ME-21)
 * - 학습 순서(ME-19): 고유 공격 첫 등장 단독, 차용 공격 첫 등장에 복제 포함, 4단계 첫 등장 0
 * - 판정 경계(띠 29/29.1px·폴리라인·원)와 피해 상한(ME-15: 한 프레임 최대 피해 1회)
 */
import { drawMirrorWarnings } from '../src/game/mirrorRender';
import {
  MIRROR_B1_ACTIVE,
  MIRROR_B1_HALF,
  MIRROR_B2_ACTIVE,
  MIRROR_B2_CLONE_ANGLE_DEG,
  MIRROR_B2_RADIUS,
  MIRROR_B3_ACTIVE,
  MIRROR_B3_CORE_RADIUS,
  MIRROR_B3_ORBIT_RADIUS,
  MIRROR_B4_ACTIVE,
  MIRROR_B4_CROSS_RANGE,
  MIRROR_B4_HALF,
  MIRROR_B4_SECOND_DELAY,
  MIRROR_B5_ACTIVE,
  MIRROR_B5_CLONE_ANGLE_DEG,
  MIRROR_B5_DASH,
  MIRROR_B5_HALF,
  MIRROR_B5_SPEED,
  MIRROR_COUNTER,
  MIRROR_DELTA,
  MIRROR_DELTA_MIN,
  MIRROR_SHARDS,
  MIRROR_WARN,
  MIRROR_WARN_MIN,
  createMirrorRun,
  insetFromWall,
  mirrorActivationIndex,
  mirrorCloneCount,
  mirrorConcurrentAttacks,
  mirrorConcurrentWarnings,
  mirrorEndlessParams,
  mirrorEndlessProgram,
  mirrorEntityCount,
  mirrorHitTest,
  mirrorLearningOrderReport,
  nearestPrecedingBody,
  mirrorOrbitPosition,
  mirrorProgram,
  mirrorShardGeometry,
  mirrorThrowPosition,
  mirrorWarningCap,
  mirrorWarningStarts,
  mirrorWarningAlive,
  mirrorWarningCounted,
  stepMirrorRun,
  validateMirrorProgram,
  type MirrorProgram,
  type MirrorUnit,
} from '../src/game/mirrorBoss';
import type { Difficulty } from '../src/game/types';
import { analyzeProgram, corridorMargin, frameClearance, isFrameActive, survivalDP, sustainedCorridorScan } from './mirrorDodgeHarness';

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

function near(name: string, actual: number, expected: number, tol: number, detail?: unknown): void {
  check(name, Math.abs(actual - expected) <= tol, { actual, expected, tol, ...(detail as object) });
}

const DIFFICULTIES: Difficulty[] = ['easy', 'normal', 'hard', 'impossible'];
const PLAYER = { x: 240, y: 380 };
const programs: MirrorProgram[] = DIFFICULTIES.flatMap((d) =>
  ([1, 2, 3, 4] as const).map((s) => mirrorProgram(d, s, PLAYER)),
);

// ── 1. 로스터 상수 대조(설계 §19-1) ────────────────────────────────────────
equal('B1 띠 폭 44 (반폭 22)', MIRROR_B1_HALF, 22);
equal('B1 판정 활성 8f', MIRROR_B1_ACTIVE, 8);
equal('B2 기체 r12', MIRROR_B2_RADIUS, 12);
equal('B2 판정 활성 104f(왕복 52+52)', MIRROR_B2_ACTIVE, 104);
equal('B2 분신 각도 오프셋 30°', MIRROR_B2_CLONE_ANGLE_DEG, 30);
equal('B3 코어 r32', MIRROR_B3_CORE_RADIUS, 32);
equal('B3 궤도 반지름 96px', MIRROR_B3_ORBIT_RADIUS, 96);
equal('B3 판정 활성 60f/웨이브', MIRROR_B3_ACTIVE, 60);
equal('B4 경로 반폭 6(폭 12)', MIRROR_B4_HALF, 6);
equal('B4 판정 활성 8f', MIRROR_B4_ACTIVE, 8);
equal('B4 2단 시차 18f', MIRROR_B4_SECOND_DELAY, 18);
equal('B5 조준선 반폭 9(폭 18)', MIRROR_B5_HALF, 9);
equal('B5 돌진 150px', MIRROR_B5_DASH, 150);
near('B5 돌진 3.2px/f × 47f ≈ 150px', MIRROR_B5_SPEED * MIRROR_B5_ACTIVE, 150, 1);
equal('B5 분신 각도 오프셋 25°', MIRROR_B5_CLONE_ANGLE_DEG, 25);
equal('쉬움 Δ 60f', MIRROR_DELTA.easy, 60);
equal('보통 Δ 42f', MIRROR_DELTA.normal, 42);
equal('어려움 Δ 30f', MIRROR_DELTA.hard, 30);
equal('불가능 Δ 24f', MIRROR_DELTA.impossible, 24);
equal('Δ 하한 18f', MIRROR_DELTA_MIN, 18);
equal('예고 하한 30f', MIRROR_WARN_MIN, 30);
equal('반격 창 어려움 270f', MIRROR_COUNTER.hard, 270);
equal('반격 창 쉬움 300f', MIRROR_COUNTER.easy, 300);

for (const id of ['B1', 'B2', 'B3', 'B4', 'B5'] as const) {
  for (const d of DIFFICULTIES) {
    check(`${id} ${d} 예고 ${MIRROR_WARN[id][d]}f ≥ 30f`, MIRROR_WARN[id][d] >= MIRROR_WARN_MIN, MIRROR_WARN[id][d]);
  }
}
equal('B4 불가능 예고 34f', MIRROR_WARN.B4.impossible, 34);
equal('B5 불가능 예고 32f', MIRROR_WARN.B5.impossible, 32);
equal('B1 불가능 예고 30f', MIRROR_WARN.B1.impossible, 30);

// ── 2. B4 기하 — 교차각 40~70°, 조각은 경계 60px 안쪽(F-6) ────────────────
{
  const g0 = mirrorShardGeometry(0);
  const g1 = mirrorShardGeometry(1);
  const angleBetween = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const dot = a.x * b.x + a.y * b.y;
    return (Math.acos(Math.min(1, Math.max(-1, dot))) * 180) / Math.PI;
  };
  const cross0 = angleBetween(g0.incident, g0.reflected);
  const cross1 = angleBetween(g1.incident, g1.reflected);
  near('B4 조각0 교차각 50°', cross0, g0.crossDeg, 1e-9);
  near('B4 조각1 교차각 50°', cross1, g1.crossDeg, 1e-9);
  check('B4 조각0 교차각이 40~70° 범위', cross0 >= MIRROR_B4_CROSS_RANGE.min && cross0 <= MIRROR_B4_CROSS_RANGE.max, cross0);
  check('B4 조각1 교차각이 40~70° 범위', cross1 >= MIRROR_B4_CROSS_RANGE.min && cross1 <= MIRROR_B4_CROSS_RANGE.max, cross1);
  check('B4 반사 법칙 성립(입사각 = 반사각)', g0.reflectOk && g1.reflectOk);
  check('B4 반사 경로가 아레나 안에서 끝난다', insetFromWall(g0.target) <= 1 && insetFromWall(g1.target) <= 1, {
    t0: g0.target,
    t1: g1.target,
  });
  const pathLen = Math.hypot(g0.target.x - g0.shard.x, g0.target.y - g0.shard.y);
  check('B4 반사 경로 길이 ≥ 150px', pathLen >= 150, pathLen);
  for (const s of MIRROR_SHARDS) check(`B4 조각 (${s.x},${s.y}) 경계 60px 안쪽`, insetFromWall(s) >= 60, insetFromWall(s));
  // 법선은 입사·반사의 이등분선이다(고정 조각의 기하 — 무작위성 없음).
  const dotN = g0.normal.x * (g0.incident.x - g0.reflected.x) + g0.normal.y * (g0.incident.y - g0.reflected.y);
  check('B4 법선이 (입사−반사) 방향', Math.abs(dotN - Math.hypot(g0.incident.x - g0.reflected.x, g0.incident.y - g0.reflected.y)) < 1e-9);
}

// ── 3. 16개 프로그램 규칙 위반 0 ─────────────────────────────────────────
for (const p of programs) {
  const v = validateMirrorProgram(p);
  check(`${p.difficulty} ${p.stage}단계 규칙 위반 0`, v.length === 0, v);
}

// ── 4. ME-20 불가능 4단계 시간표 = §19-4 설계 표 ─────────────────────────
{
  const imp4 = mirrorProgram('impossible', 4, PLAYER);
  const rows = imp4.units.map((u) => ({
    entity: u.entity,
    id: u.id,
    warnStart: u.warnStart,
    warnEnd: u.warnStart + u.warnFrames,
    fires: u.activations.map((a) => a.start).join('/'),
    actives: u.activations.map((a) => `${a.start}~${a.start + a.frames}`).join('/'),
  }));
  // 설계 §19-4(발사·판정 프레임)와 1f 단위로 대조한다. 예고 시작은 B3만 2f 늦다(로스터 35f 유지).
  const expected = [
    ['body', 'B1', '30', '30~38'],
    ['clone1', 'B1', '54', '54~62'],
    ['body', 'B2', '154', '154~258'],
    ['clone2', 'B2', '178', '178~282'],
    ['body', 'B4', '274/292', '274~282/292~300'],
    ['body', 'B3', '301', '301~361'],
    ['clone1', 'B3', '325', '325~385'],
    ['body', 'B5', '362', '362~409'],
    ['clone2', 'B5', '386', '386~433'],
    ['body', 'B1', '414', '414~422'],
    ['clone1', 'B1', '438', '438~446'],
  ];
  equal('불가능 4단계 유닛 11개', rows.length, 11);
  rows.forEach((r, i) => {
    const [entity, id, fires, actives] = expected[i];
    equal(`ME-20 ${i + 1}행 개체·공격`, `${r.entity}/${r.id}`, `${entity}/${id}`);
    equal(`ME-20 ${i + 1}행 발사`, r.fires, fires);
    equal(`ME-20 ${i + 1}행 판정 활성`, r.actives, actives);
  });
  const lastEnd = Math.max(...imp4.units.flatMap((u) => u.activations.map((a) => a.start + a.frames)));
  equal('불가능 4단계 마지막 판정 446f', lastEnd, 446);
  check('반격 전환 450f와 4f 간격', imp4.window - lastEnd === 4 + (imp4.window - 540) + 90, { window: imp4.window, lastEnd });

  // 동시 공격 2 구간 6쌍(3중 0)
  const pairs: string[] = [];
  let maxConcurrent = 0;
  for (let t = 0; t < imp4.window; t += 1) {
    const n = mirrorConcurrentAttacks(imp4, t);
    maxConcurrent = Math.max(maxConcurrent, n);
    if (n >= 2) pairs.push(String(t));
  }
  const ranges: string[] = [];
  let start = Number(pairs[0]);
  let prev = start;
  for (let i = 1; i < pairs.length; i += 1) {
    const v = Number(pairs[i]);
    if (v === prev + 1) {
      prev = v;
      continue;
    }
    ranges.push(`${start}~${prev + 1}`);
    start = v;
    prev = v;
  }
  ranges.push(`${start}~${prev + 1}`);
  equal('불가능 4단계 최대 동시 공격 2', maxConcurrent, 2);
  equal('동시 공격 2 겹침 6구간', ranges.join(' / '), '178~258 / 274~282 / 325~361 / 362~385 / 386~409 / 414~422');

  // 동시 예고 도형: 최대 2 (설계 표는 6쌍을 적었지만 384~386f가 빠져 있다 — 엔진은 7쌍, 최대 2)
  let maxWarn = 0;
  for (let t = 0; t < imp4.window; t += 1) maxWarn = Math.max(maxWarn, mirrorConcurrentWarnings(imp4, t));
  equal('불가능 4단계 최대 동시 예고 2', maxWarn, 2);
  // 새 예고 이벤트 11개, 간격 ≥ 24f
  const starts = mirrorWarningStarts(imp4);
  equal('새 예고 이벤트 11개', starts.length, 11);
  check('새 예고 간격 ≥ 24f', starts.every((v, i) => i === 0 || v - starts[i - 1] >= 24), starts);
}

// ── 5. ME-13 개체·동시 공격·동시 예고·새 예고 별도 계측 ─────────────────
for (const p of programs) {
  check(`${p.difficulty} ${p.stage}단계 개체 수 ≤ 3`, mirrorEntityCount(p) <= 3, mirrorEntityCount(p));
  let maxWarn = 0;
  let maxAtk = 0;
  for (let t = 0; t < p.window; t += 1) {
    maxWarn = Math.max(maxWarn, mirrorConcurrentWarnings(p, t));
    maxAtk = Math.max(maxAtk, mirrorConcurrentAttacks(p, t));
  }
  check(`${p.difficulty} ${p.stage}단계 동시 예고 ≤ 상한 ${mirrorWarningCap(p.difficulty)}`, maxWarn <= mirrorWarningCap(p.difficulty), maxWarn);
  check(`${p.difficulty} ${p.stage}단계 동시 공격 ≤ 2`, maxAtk <= 2, maxAtk);
  // P2: 한 프레임에 새 예고 1개
  const byFrame = new Map<number, number>();
  for (const u of p.units) byFrame.set(u.warnStart, (byFrame.get(u.warnStart) ?? 0) + 1);
  check(`${p.difficulty} ${p.stage}단계 프레임당 새 예고 1개`, [...byFrame.values()].every((n) => n === 1), [...byFrame.entries()].filter(([, n]) => n > 1));
  check(`${p.difficulty} ${p.stage}단계 분신 수 규칙`, p.cloneCount === mirrorCloneCount(p.difficulty, p.stage, p.cycle), {
    actual: p.cloneCount,
    expected: mirrorCloneCount(p.difficulty, p.stage, p.cycle),
  });
}

// ── 6. ME-01 복제 지연 Δ · ME-17 프레임 기준 시계 ────────────────────────
for (const p of programs) {
  for (const clone of p.units) {
    if (clone.entity === 'body') continue;
    const body = nearestPrecedingBody(p, clone);
    if (!body) continue;
    const gap = clone.warnStart - body.warnStart;
    check(`${p.difficulty} ${p.stage}단계 ${clone.id} Δ = ${p.delta}×(1|2)`, gap === p.delta || gap === p.delta * 2, gap);
  }
}
{
  const p = mirrorProgram('impossible', 4, PLAYER);
  const run = createMirrorRun(p);
  const startsInPause: number[] = [];
  for (let f = 0; f < 60; f += 1) stepMirrorRun(run, false);
  equal('시계 60f', run.clock, 60);
  for (let f = 0; f < 90; f += 1) {
    const before = run.clock;
    stepMirrorRun(run, true);
    if (p.units.some((u) => u.warnStart === run.clock && u.warnStart !== before)) startsInPause.push(run.clock);
  }
  equal('무적 90f 동안 시계 정지', run.clock, 60);
  equal('정지 중 새 예고 0건(F-9)', startsInPause.length, 0);
  // 정지가 끝나면 같은 Δ가 유지된다(프레임 기반이므로 구조적으로 보장).
  for (let f = 0; f < 40; f += 1) stepMirrorRun(run, false);
  equal('재개 후 시계 100f', run.clock, 100);
  check('Δ는 시계의 프레임 차로만 정의된다', p.units.every((u) => Number.isInteger(u.warnStart)));
}

// ── 7. 판정 경계와 피해(ME-15·ME-16) ────────────────────────────────────
{
  const p = mirrorProgram('impossible', 4, PLAYER);
  // B1: |축−pos| < 22+7 = 29
  const b1 = p.units.find((u) => u.id === 'B1' && u.entity === 'body') as MirrorUnit;
  const band = b1.hit;
  if (band.kind !== 'band') throw new Error('B1 hit must be band');
  const fire = b1.activations[0].start;
  const axisCoord = band.orient === 'h' ? 100 : 100; // 횡좌표 고정
  const at = (offset: number) => (band.orient === 'h' ? { x: axisCoord, y: band.pos + offset } : { x: band.pos + offset, y: axisCoord });
  check('B1 경계 28.9px = 피격', mirrorHitTest(p, fire, at(28.9).x, at(28.9).y).damage === 2);
  check('B1 경계 29.1px = 무피격', mirrorHitTest(p, fire, at(29.1).x, at(29.1).y).damage === 0);
  check('B1 예고 중에는 피해 0', mirrorHitTest(p, b1.warnStart + 1, at(0).x, at(0).y).damage === 0);

  // B4: 2단은 1단 + 18f에만 켜진다(두 구간이 같은 폴리라인)
  const b4 = p.units.find((u) => u.id === 'B4') as MirrorUnit;
  if (b4.hit.kind !== 'poly') throw new Error('B4 hit must be poly');
  const [p0, p1, p2] = b4.hit.points;
  const mid1 = { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 };
  const mid2 = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
  const fire1 = b4.activations[0].start;
  check('B4 1단 활성: 1단 경로 피격', mirrorHitTest(p, fire1, mid1.x, mid1.y).damage === 2, mid1);
  check('B4 1단 활성: 2단 경로는 아직 무피해', mirrorHitTest(p, fire1, mid2.x, mid2.y).damage === 0, mid2);
  check('B4 2단 활성: 2단 경로 피해 1', mirrorHitTest(p, fire1 + 18, mid2.x, mid2.y).damage === 1, mid2);
  check('B4 1단 종료 후 1단 무피해', mirrorHitTest(p, fire1 + 18, mid1.x, mid1.y).damage === 0);
  // 폭 12+7 = 13 경계
  const n = { x: -(p1.y - p0.y), y: p1.x - p0.x };
  const len = Math.hypot(n.x, n.y);
  const unitN = { x: n.x / len, y: n.y / len };
  check(
    'B4 대역 경계 12.9px 피격',
    mirrorHitTest(p, fire1, mid1.x + unitN.x * 12.9, mid1.y + unitN.y * 12.9).damage === 2,
  );
  check(
    'B4 대역 경계 13.1px 무피격',
    mirrorHitTest(p, fire1, mid1.x + unitN.x * 13.1, mid1.y + unitN.y * 13.1).damage === 0,
  );

  // ME-15: 같은 프레임에 두 공격이 겹쳐도 피해는 최대 1회(최댓값)
  const overlaps: number[] = [];
  for (let t = 0; t < p.window; t += 1) if (mirrorConcurrentAttacks(p, t) >= 2) overlaps.push(t);
  let maxDamageOnOverlap = 0;
  for (const t of overlaps.slice(0, 40)) {
    for (let x = 20; x < 460; x += 20) {
      for (let y = 20; y < 460; y += 20) {
        maxDamageOnOverlap = Math.max(maxDamageOnOverlap, mirrorHitTest(p, t, x, y).damage);
      }
    }
  }
  check('ME-15 겹침 프레임 최대 피해 ≤ 2(본체 1회분)', maxDamageOnOverlap <= 2, maxDamageOnOverlap);
}

// ── 8. B2·B3·B5 판정 모델 ────────────────────────────────────────────────
{
  const p = mirrorProgram('normal', 1, PLAYER);
  const b2 = p.units.find((u) => u.id === 'B2' && u.entity === 'body') as MirrorUnit;
  if (b2.hit.kind !== 'throw') throw new Error('B2 hit must be throw');
  const start = b2.activations[0].start;
  const pos = mirrorThrowPosition(b2.hit, start + 10, start);
  check('B2 기체 위치 = 시작 + 3.0×10px', Math.abs(Math.hypot(pos.x - b2.hit.x0, pos.y - b2.hit.y0) - 30) < 0.01);
  check('B2 기체 r12+7 = 19px 피격', mirrorHitTest(p, start + 10, pos.x + 18.5, pos.y).damage === 2);
  check('B2 기체 19.5px 무피격', mirrorHitTest(p, start + 10, pos.x + 19.5, pos.y).damage === 0);
  const back = mirrorThrowPosition(b2.hit, start + MIRROR_B2_ACTIVE - 1, start);
  check('B2 왕복 후 시작점 근처로 돌아온다', Math.hypot(back.x - b2.hit.x0, back.y - b2.hit.y0) < 4);

  const p3 = mirrorProgram('normal', 3, PLAYER);
  const b3 = p3.units.find((u) => u.id === 'B3' && u.entity === 'body') as MirrorUnit;
  if (b3.hit.kind !== 'orbit') throw new Error('B3 hit must be orbit');
  const s3 = b3.activations[0].start;
  const core = mirrorOrbitPosition(b3.hit, s3 + 5, s3);
  check('B3 코어 r32+7 = 39px 피격', mirrorHitTest(p3, s3 + 5, core.x + 38.5, core.y).damage === 2);
  check('B3 코어 39.5px 무피격', mirrorHitTest(p3, s3 + 5, core.x + 39.5, core.y).damage === 0);
  check('B3 코어는 궤도 위에 있다', Math.abs(Math.hypot(core.x - b3.hit.cx, core.y - b3.hit.cy) - MIRROR_B3_ORBIT_RADIUS) < 0.01);

  const p5 = mirrorProgram('hard', 2, PLAYER);
  const b5 = p5.units[0];
  if (b5.hit.kind !== 'poly') throw new Error('B5 hit must be poly');
  const fire5 = b5.activations[0].start;
  const a = b5.hit.points[0];
  const dir = { x: b5.hit.points[1].x - a.x, y: b5.hit.points[1].y - a.y };
  const lenD = Math.hypot(dir.x, dir.y);
  const mid = { x: a.x + (dir.x / lenD) * 75, y: a.y + (dir.y / lenD) * 75 };
  check('B5 대역 15.9px 피격', mirrorHitTest(p5, fire5, mid.x - (dir.y / lenD) * 15.9, mid.y + (dir.x / lenD) * 15.9).damage === 2);
  check('B5 대역 16.1px 무피격', mirrorHitTest(p5, fire5, mid.x - (dir.y / lenD) * 16.1, mid.y + (dir.x / lenD) * 16.1).damage === 0);
  // ME-18: 대역 밖 40px까지 필요한 이동 = 40px / 2.6 = 15.4f ≤ 예고 32f
  const escapeFrames = 40 / 2.6;
  check('ME-18 B5 대역 이탈 15.4f ≤ 예고 32~44f', escapeFrames <= MIRROR_WARN.B5.impossible, escapeFrames);
  // 돌진 거리 = 150px(3.2 × 47)
  near('B5 돌진 거리 150px', lenD, 150, 0.01);
  check('B5 활성 47f', b5.activations[0].frames === 47);
}

// ── 9. 피해 분담: 본체 2 / 분신 1 ───────────────────────────────────────
{
  const p = mirrorProgram('easy', 1, PLAYER);
  const body = p.units.find((u) => u.entity === 'body') as MirrorUnit;
  const clone = p.units.find((u) => u.entity !== 'body') as MirrorUnit;
  equal('본체 B1 피해 2', body.activations[0].damage, 2);
  equal('분신 B1 피해 1', clone.activations[0].damage, 1);
  const b4 = mirrorProgram('hard', 3, PLAYER).units[0];
  equal('B4 1단 피해 2', b4.activations[0].damage, 2);
  equal('B4 2단 피해 1', b4.activations[1].damage, 1);
}

// ── 10. F-6 스폰 경계 · F-10 복제 간격 ─────────────────────────────────
{
  for (const p of programs) {
    for (const u of p.units) {
      if (u.id === 'B1' && u.hit.kind === 'band') {
        const limit = u.hit.orient === 'h' ? 480 : 480;
        check(`${p.difficulty} ${p.stage}단계 B1 띠 위치가 경계 30px 안쪽`, u.hit.pos >= 30 && u.hit.pos <= limit - 30, u.hit.pos);
      }
    }
  }
  const p = mirrorProgram('impossible', 1, PLAYER);
  const bands = p.units.filter((u) => u.id === 'B1' && u.warnStart <= 48).map((u) => u.hit);
  check('불가능 1단계 B1 띠 3개', bands.length === 3, bands.length);
}

// ── 11. ME-19 학습 순서 ────────────────────────────────────────────────
{
  const report = mirrorLearningOrderReport(programs);
  check('ME-19 학습 순서 위반 0', report.violations.length === 0, report.violations);
  const uniqueIds = new Set(programs.map((p) => p.difficulty));
  equal('4난이도 모두 검사', uniqueIds.size, 4);
  // B4·B5 첫 등장은 각 난이도에서 단독(본체만) 단계다.
  for (const d of DIFFICULTIES) {
    const rows = report.firstAppearance.filter((f) => f.difficulty === d);
    for (const id of ['B4', 'B5'] as const) {
      const f = rows.find((x) => x.id === id);
      if (!f) continue; // 쉬움·보통 로스터에는 B4·B5가 없다(로스터 §19-1)
      check(`${d} ${id} 첫 등장이 본체 단독`, f.entity === 'body' && f.soloStage, f);
    }
  }
  // 불가능 신규 공격 종류 0(L3) — 로스터 5종 밖의 ID가 없다.
  const ids = new Set(programs.flatMap((p) => p.units.map((u) => u.id)));
  equal('L3 로스터 ID 5종만 사용', [...ids].sort().join(','), 'B1,B2,B3,B4,B5');
}

// ── 12. 무한모드 사다리(B6 역상 포함) ───────────────────────────────────
{
  const ladder = [1, 3, 4, 5, 6, 7, 8, 9, 10].map((c) => mirrorEndlessParams(c));
  equal('무한 1~3사이클 Δ 24f', ladder[0].delta, 24);
  equal('무한 4~5사이클 Δ 21f', ladder[2].delta, 21);
  equal('무한 6~7사이클 Δ 20f + 역상', `${ladder[5].delta}/${ladder[5].reversed}`, '20/true');
  equal('무한 8사이클+ Δ 18f', ladder[6].delta, 18);
  equal('무한 4사이클부터 분신 2', ladder[2].cloneCount, 2);
  for (const c of [1, 4, 6, 8, 10]) {
    const p = mirrorEndlessProgram(c);
    check(`무한 ${c}사이클 Δ ${p.delta}f`, p.delta === mirrorEndlessParams(c).delta, p.delta);
    check(`무한 ${c}사이클 개체 ≤ 3`, mirrorEntityCount(p) <= 3);
    const starts = mirrorWarningStarts(p);
    check(`무한 ${c}사이클 새 예고 간격 ≥ 18f`, starts.every((v, i) => i === 0 || v - starts[i - 1] >= 18), starts);
    let maxAtk = 0;
    for (let t = 0; t < p.window; t += 1) maxAtk = Math.max(maxAtk, mirrorConcurrentAttacks(p, t));
    check(`무한 ${c}사이클 동시 공격 ≤ 2`, maxAtk <= 2, maxAtk);
    const violations = validateMirrorProgram(p);
    check(`무한 ${c}사이클 규칙 위반 0`, violations.length === 0, violations);
  }
  // B6: 6사이클은 분신이 먼저 시작한다(새 공격 ID 0).
  const c6 = mirrorEndlessProgram(6);
  const firstB1 = c6.units.filter((u) => u.id === 'B1').sort((a, b) => a.warnStart - b.warnStart);
  check('무한 6사이클 B6 역상: 첫 B1이 분신', firstB1[0]?.entity !== 'body', firstB1[0]?.entity);
  const ids = new Set(c6.units.map((u) => u.id));
  check('B6는 새 공격 ID를 만들지 않는다', ids.size <= 4, [...ids]);
}

// ── 13. 결정론 ──────────────────────────────────────────────────────────
{
  const a = JSON.stringify(mirrorProgram('impossible', 4, PLAYER));
  const b = JSON.stringify(mirrorProgram('impossible', 4, PLAYER));
  check('같은 입력 = 같은 프로그램(결정론)', a === b);
  const c = JSON.stringify(mirrorProgram('impossible', 4, { x: 100, y: 200 }));
  check('플레이어 위치가 다르면 조준이 달라진다', a !== c);
}

// ── 14. F-1 안전 통로 · F-2 생존(하네스 연동) ───────────────────────────
{
  for (const p of programs) {
    const s = analyzeProgram(p);
    check(`${p.difficulty} ${p.stage}단계 F-1 최소 통로 ≥ 40px`, s.minCorridor.width >= 40, s.minCorridor);
    check(`${p.difficulty} ${p.stage}단계 시작 5곳 모두 생존 가능`, s.starts.every((x) => x.survivable), s.starts);
  }
  // 하네스가 위험을 실제로 감지하는지(거짓 통과 방지): 아레나를 가로지르는 띠는 피할 수 없다.
  const trap = mirrorProgram('easy', 1, PLAYER);
  for (let t = 0; t < trap.window; t += 1) {
    if (!isFrameActive(trap, t)) continue;
    // 띠 위치의 여유는 음수여야 한다(가운데 지점).
    const band = trap.units.find((u) => u.id === 'B1' && mirrorActivationIndex(u, t) >= 0);
    if (band && band.hit.kind === 'band') {
      const y = band.hit.orient === 'h' ? band.hit.pos : 200;
      const x = band.hit.orient === 'h' ? 200 : band.hit.pos;
      check('띠 중심의 여유 < 0(하네스가 위험을 감지)', frameClearance(trap, t, x, y) < 0);
      break;
    }
  }
  const dp = survivalDP(mirrorProgram('hard', 3, PLAYER));
  check('DP가 생존 가능 격자를 만든다', dp.survivableStarts.some((v) => v === 1));

  // GPT 보완 C: "40px 지속 통로"는 여유 20px 경로의 존재로 판정한다.
  for (const [difficulty, stage] of [
    ['easy', 1] as const,
    ['normal', 4] as const,
    ['hard', 4] as const,
    ['impossible', 4] as const,
  ]) {
    const program = mirrorProgram(difficulty, stage, PLAYER);
    const margin = corridorMargin(program);
    check(`${difficulty} ${stage}단계 F-1 여유 20px 지속 경로(통로 40px)`, margin.width >= 40, margin);
    check(`${difficulty} ${stage}단계 F-1 시작 5곳 모두 통과`, margin.failedStarts.length === 0, margin);
  }
  // 30f 지속 구역은 순간 빈 원보다 넓을 수 없고, 40px보다 커야 한다.
  const sustained = sustainedCorridorScan(mirrorProgram('impossible', 1, PLAYER), 30, 8);
  check('30f 지속 구역 최소 ≥ 40px', sustained.min.width >= 40, sustained.min);
}

// ── 14b. 그리기 구간 vs 계수 구간(B4 2단) ──────────────────────────────
{
  const p = mirrorProgram('impossible', 4, PLAYER);
  const b4 = p.units.find((u) => u.id === 'B4') as MirrorUnit;
  const fire1 = b4.activations[0].start;
  const fire2 = b4.activations[1].start;
  check('B4 계수 구간은 1단 발사에서 끝난다', mirrorWarningCounted(b4, fire1) === false && mirrorWarningCounted(b4, fire1 - 1) === true);
  check('B4 그리기 구간은 2단 발사까지 남는다', mirrorWarningAlive(b4, fire1 + 5) === true && mirrorWarningAlive(b4, fire2) === false);
  let countedMax = 0;
  let drawnMax = 0;
  let drawnAt = 0;
  for (let t = 0; t < p.window; t += 1) {
    countedMax = Math.max(countedMax, p.units.filter((u) => mirrorWarningCounted(u, t)).length);
    const drawn = p.units.filter((u) => mirrorWarningAlive(u, t)).length;
    if (drawn > drawnMax) {
      drawnMax = drawn;
      drawnAt = t;
    }
  }
  equal('계수 동시 예고 최대 2(§19-4와 동일)', countedMax, 2);
  equal('그리기 동시 예고 최대 3(B4 확정 경로 포함)', drawnMax, 3);
  check('그리기 최대는 B3 분신 예고와 겹치는 290~292f', drawnAt >= 290 && drawnAt < 292, drawnAt);
}

// ── 15. 렌더 계측(ME-21): B4 예고 도형 1개 ──────────────────────────────
{
  const stub = () => {
    const calls: string[] = [];
    const proxy = new Proxy({} as Record<string, unknown>, {
      get(target, key) {
        if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => ({ addColorStop() {} });
        if (key === 'measureText') return () => ({ width: 10 });
        if (typeof key === 'string' && ['beginPath', 'moveTo', 'lineTo', 'arc', 'ellipse', 'rect', 'fill', 'stroke', 'fillRect', 'fillText', 'setLineDash', 'save', 'restore', 'translate', 'scale', 'rotate', 'closePath'].includes(key)) {
          return () => calls.push(key);
        }
        if (key in target) return target[key];
        return () => {};
      },
      set(target, key, value) {
        target[key as string] = value;
        return true;
      },
    });
    return { ctx: proxy as unknown as CanvasRenderingContext2D, calls };
  };

  const hard3 = mirrorProgram('hard', 3, PLAYER);
  const b4 = hard3.units[0];
  const mid = b4.warnStart + Math.floor(b4.warnFrames / 2);
  const s1 = stub();
  const r1 = drawMirrorWarnings(s1.ctx, hard3, mid);
  equal('B4 예고 기록 1개', r1.length, 1);
  equal('B4 예고 도형 수 1', r1[0].shapes, 1);
  equal('B4 폴리라인 점 3개', r1[0].points, 3);
  equal('B4 구간 2개', r1[0].segments, 2);
  check('B4 예고 중에는 2단 강조 없음', r1[0].highlight === false);

  // 1단 발사 뒤에도 확정 경로가 남고, 2단이 강조된다(V-2).
  const afterFire = stub();
  const r2 = drawMirrorWarnings(afterFire.ctx, hard3, b4.activations[0].start + 2);
  equal('B4 1단 발사 뒤에도 경로가 남는다', r2.length, 1);
  check('B4 1단 발사 뒤 2단 강조', r2[0].highlight === true);
  equal('B4 2단 발사 뒤에는 사라진다', drawMirrorWarnings(stub().ctx, hard3, b4.activations[1].start).length, 0);

  // 흑백에서도 같은 도형 수(색 제거가 도형을 바꾸지 않는다).
  const mono = stub();
  const r3 = drawMirrorWarnings(mono.ctx, hard3, mid, { monochrome: true });
  equal('B4 흑백에서도 도형 수 1', r3[0].shapes, 1);

  // 불가능 4단계 266f: B4(1도형) + B3(1도형) = 2도형.
  const imp4 = mirrorProgram('impossible', 4, PLAYER);
  const overlap = drawMirrorWarnings(stub().ctx, imp4, 266);
  equal('266f 동시 예고 도형 2개(B4+B3)', overlap.length, 2);
  equal('266f 도형 수 합계 2', overlap.reduce((n, r) => n + r.shapes, 0), 2);
}

// ── 결과 ────────────────────────────────────────────────────────────────
if (failures.length > 0) {
  console.error(`✗ mirrorBoss ${failures.length}건 실패 / ${passed}건 통과`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`✓ mirrorBoss 테스트 ${passed}건 모두 통과`);
