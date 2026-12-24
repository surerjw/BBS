/**
 * `src/game/mirrorBoss.ts` 단위 테스트 (Beta 6.0.0 — 전면 개편).
 *
 * 실행: npm run test:mirror
 *
 * 검증 범위
 * - **원본 대조**: 크로노 radial(`spawnAttack`)·기어 나이트 slash(`startGearAttack`)·보이드 collapse
 *   (`voidBase`·`VOID_COLLAPSE_*`)의 실제 출력과 미러 C1/G1/V1 수치가 일치하는가
 * - 16개 프로그램(4난이도 × 4단계)이 시간표 규칙(예고 하한·동시 예고/공격·창·마감·특이점 단일)을 지키는가
 * - 복제 규칙: C1·V1 같은 수치, G1 같은 띠, Δ 간격
 * - M1: 수평 분할·플레이어 반쪽 고정·y'=480−y 반전·균열 3줄·72f 예고·34f 판정·hard+ 양쪽 판정
 * - 판정 경계와 피해 상한(한 프레임 최대 1회), 일시정지 중 시계 정지
 * - 무한·폭주 프로그램이 같은 규칙을 지키는가
 */
import { spawnAttack } from '../src/game/bullets';
import { createGearKnightState, startGearAttack, stepGearKnight } from '../src/game/gearKnight';
import { COLLAPSE_GAP_HALF_DEG, VOID_COLLAPSE_CHARGE_FRAMES, voidBase } from '../src/game/voidBoss';
import {
  MIRROR_ARENA,
  MIRROR_ATTACK_IDS,
  MIRROR_C_WARN,
  MIRROR_DELTA_MIN,
  MIRROR_M_ACTIVE,
  MIRROR_M_LINES,
  MIRROR_M_SECOND_DELAY,
  MIRROR_M_SPACING,
  MIRROR_M_SPLIT,
  MIRROR_M_WARN,
  MIRROR_MAX_ACTIVE_UNITS,
  MIRROR_MAX_CONCURRENT_ATTACKS,
  MIRROR_MAX_RESIDUAL_C1_UNITS,
  MIRROR_NEW_WARNING_MIN,
  MIRROR_RAMPAGE_WINDOW,
  MIRROR_V_BLAST_LIFE,
  MIRROR_V_CHARGE,
  MIRROR_V_SHARD_LIFE,
  MIRROR_WARN_MIN,
  MIRROR_WINDOW,
  chronoRadialCount,
  chronoRadialRings,
  chronoRadialSpeeds,
  createMirrorRun,
  gearSlashBars,
  gearSlashWaves,
  gearSlashWidth,
  gearSlashWindup,
  makeC1,
  makeG1,
  makeM1,
  makeV1,
  MIRROR_CRACK_FORMS,
  MIRROR_CRACK_FORM_LABEL,
  MIRROR_M1_FORM_BY_DIFFICULTY,
  mirrorCrackFormLines,
  mirrorEndlessM1Form,
  mirrorCloneCount,
  mirrorCrackSpines,
  mirrorC1LifeFrames,
  mirrorConcurrencyAt,
  mirrorConcurrentAttacks,
  mirrorConcurrentWarnings,
  mirrorEndlessProgram,
  mirrorHitTest,
  mirrorProgram,
  mirrorRampageProgram,
  mirrorRingBullets,
  mirrorRosterWarn,
  mirrorSingularityBullets,
  mirrorWarningCap,
  mirrorWarningStarts,
  resetMirrorUid,
  stepMirrorRun,
  validateMirrorProgram,
  voidBlastCount,
  voidBlastDamage,
  type Difficulty,
  type MirrorProgram,
} from '../src/game/mirrorBoss';
import { drawMirrorWarnings } from '../src/game/mirrorRender';
import { mirrorPracticeProgram } from '../src/game/mirrorBattleFlow';
import { PERFECT_FROM, PERFECT_TO, isPerfectTiming } from '../src/game/counter';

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

function near(name: string, actual: number, expected: number, tol: number): void {
  check(name, Math.abs(actual - expected) <= tol, { actual, expected, tol });
}

const PLAYER = { x: 240, y: 380 };
const DIFFICULTIES: Difficulty[] = ['easy', 'normal', 'hard', 'impossible'];
const STAGES: Array<1 | 2 | 3 | 4> = [1, 2, 3, 4];

// ── 1. 크로노 원형 탄막 — 원본 출력과 대조 ───────────────────────────────────
for (const difficulty of DIFFICULTIES) {
  for (const stage of STAGES) {
    const original = spawnAttack('radial', 90, 240, 120, 240, 380, stage, 0.5, difficulty);
    resetMirrorUid();
    const unit = makeC1('body', 0, difficulty, stage, 1);
    if (unit.hit.kind !== 'ring') throw new Error('C1 기하가 ring이 아니다');
    const mirrorBullets = mirrorRingBullets(unit.hit, unit.activations[0].start, unit.activations[0].start);
    const tag = `${difficulty}-${stage}`;
    equal(`C1 ${tag} 발수 = 원본`, mirrorBullets.length, original.bullets.length);
    equal(`C1 ${tag} 링 수 = 원본`, unit.hit.waves.length, chronoRadialRings(difficulty, stage));
    const speeds = chronoRadialSpeeds(difficulty, stage);
    check(
      `C1 ${tag} 탄속이 원본 값`,
      original.bullets.every((b) => speeds.some((s) => Math.abs(Math.hypot(b.vx, b.vy) - s) < 1e-9)),
      original.bullets.slice(0, 3).map((b) => Math.hypot(b.vx, b.vy)),
    );
    check(
      `C1 ${tag} 탄 반지름 = 원본`,
      unit.hit.waves.every((w) => w.bulletR === 7 || w.bulletR === 8),
    );
    // 원본 탄환은 링마다 균등 각도(간격 2π/count)로 나간다 — 미러도 같다.
    const spread = mirrorRingBullets(unit.hit, unit.activations[0].start + 30, unit.activations[0].start);
    const angles = spread.slice(0, chronoRadialCount(difficulty, stage)).map((b) => Math.atan2(b.y - 120, b.x - 240));
    const step = (Math.PI * 2) / chronoRadialCount(difficulty, stage);
    let even = true;
    for (let i = 1; i < angles.length; i += 1) {
      let diff = angles[i] - angles[i - 1];
      while (diff < 0) diff += Math.PI * 2;
      if (Math.abs(diff - step) > 1e-6) even = false;
    }
    check(`C1 ${tag} 링 각도 균등`, even);
    equal(`C1 ${tag} 피해 1`, unit.activations[0].damage, 1);
    equal(`C1 ${tag} 예고 30f`, unit.warnFrames, MIRROR_C_WARN);
  }
}

// ── 2. 기어 나이트 검격 — 원본 출력과 대조 ────────────────────────────────────
for (const difficulty of DIFFICULTIES) {
  const state = createGearKnightState();
  startGearAttack(state, 'slash', difficulty, 1, 240, false, 'h');
  const orig = state.slashes;
  resetMirrorUid();
  const unit = makeG1('body', 0, difficulty, false, 240);
  const tag = difficulty;
  if (unit.hit.kind !== 'slashes') throw new Error('G1 기하가 slashes가 아니다');
  equal(`G1 ${tag} 웨이브 수 = 원본`, unit.hit.bars.length, orig.length);
  equal(`G1 ${tag} 웨이브 수 = gearSlashWaves`, unit.hit.bars.length, gearSlashWaves(difficulty));
  check(
    `G1 ${tag} 띠 폭 = 원본`,
    unit.hit.bars.every((b, i) => Math.abs(b.half - orig[i].width / 2) < 1e-9 && Math.abs(b.half - gearSlashWidth(difficulty) / 2) < 1e-9),
    { mirror: unit.hit.bars.map((b) => b.half), original: orig.map((s) => s.width / 2) },
  );
  check(
    `G1 ${tag} windup 36+12i = 원본`,
    unit.activations.every((a, i) => a.start - unit.warnStart === gearSlashWindup(i) && orig[i].windup === gearSlashWindup(i)),
    { mirror: unit.activations.map((a) => a.start), original: orig.map((s) => s.windup) },
  );
  equal(`G1 ${tag} 피해 2`, unit.activations[0].damage, 2);
  // 잔류 판정 — 원본을 실제로 발사시킨 뒤 residue 값과 비교한다.
  const orig2 = createGearKnightState();
  startGearAttack(orig2, 'slash', difficulty, 1, 240, false, 'h');
  let firedResidue: number | null = null;
  for (let i = 0; i < 200 && firedResidue === null; i += 1) {
    stepGearKnight(orig2, difficulty);
    const fired = orig2.slashes.find((s) => s.fired);
    if (fired) firedResidue = fired.residue;
  }
  equal(`G1 ${tag} 잔류 = 원본 ${firedResidue}f`, unit.activations[0].frames, firedResidue ?? -1);
  // 분신 복제는 본체 띠를 그대로 쓴다.
  const clone = makeG1('clone1', 36, difficulty, false, 240, gearSlashBars(difficulty, false, 240));
  check(
    `G1 ${tag} 분신 띠 = 본체 띠`,
    clone.hit.kind === 'slashes' && clone.hit.bars.every((b, i) => b.pos === unit.hit.bars[i].pos && b.half === unit.hit.bars[i].half),
  );
  check(`G1 ${tag} 띠 간격 ≥ 원본 최소 65px`, (() => {
    const pos = unit.hit.bars.map((b) => b.pos).sort((a, b) => a - b);
    return pos.every((p, i) => i === 0 || p - pos[i - 1] >= 65);
  })());
}

// ── 3. 보이드 특이점 — 원본 상수 대조 ─────────────────────────────────────────
equal('V1 차지 120f = 원본 VOID_COLLAPSE_CHARGE_FRAMES', MIRROR_V_CHARGE, VOID_COLLAPSE_CHARGE_FRAMES);
equal('V1 통로 반각 15° = 원본 COLLAPSE_GAP_HALF_DEG', 15, COLLAPSE_GAP_HALF_DEG);
for (const difficulty of DIFFICULTIES) {
  resetMirrorUid();
  const unit = makeV1('body', 0, difficulty, 1, PLAYER);
  if (unit.hit.kind !== 'singularity') throw new Error('V1 기하가 singularity가 아니다');
  const base = voidBase(difficulty);
  equal(`V1 ${difficulty} 폭발탄 수 = 18+bonus`, unit.hit.blastCount, 18 + base.bulletBonus);
  equal(`V1 ${difficulty} 발수 헬퍼`, unit.hit.blastCount, voidBlastCount(difficulty));
  near(`V1 ${difficulty} 폭발탄 속도 = 1.9×speedScale`, unit.hit.blastSpeed, 1.9 * base.speedScale, 1e-9);
  equal(`V1 ${difficulty} 피해 = 원본 규칙`, unit.activations[0].damage, voidBlastDamage(difficulty));
  equal(`V1 ${difficulty} 파편 피해 1`, unit.activations[1].damage, 1);
  equal(`V1 ${difficulty} 파편 6개`, unit.hit.shardCount, 6);
  equal(`V1 ${difficulty} 예고 = 원본 차지 120f`, unit.warnFrames, 120);
  // 4방향 통로: 폭발탄 각도에 45/135/225/315° ±15°가 비어 있다.
  const all = mirrorSingularityBullets(unit.hit, 10, 0, 'blast');
  const gaps = [Math.PI / 4, (Math.PI * 3) / 4, (Math.PI * 5) / 4, (Math.PI * 7) / 4];
  check(
    `V1 ${difficulty} 4방향 통로가 비어 있다`,
    all.every((b) => {
      const a = Math.atan2(b.y - unit.hit.cy, b.x - unit.hit.cx);
      return gaps.every((g) => Math.abs(((a - g + Math.PI * 3) % (Math.PI * 2)) - Math.PI) >= (15 * Math.PI) / 180 - 1e-9);
    }),
    all.length,
  );
}
{
  const aimed = makeV1('body', 0, 'hard', 1, { x: 60, y: 440 });
  const plain = makeV1('body', 0, 'easy', 1, { x: 60, y: 440 });
  if (aimed.hit.kind === 'singularity' && plain.hit.kind === 'singularity') {
    check('V1 어려움은 플레이어 머리 위(80px 클램프)', aimed.hit.cy < 440 && aimed.hit.cx >= 80 && aimed.hit.cy >= 80, aimed.hit);
    check('V1 쉬움은 본체 위치', plain.hit.cx === 240 && plain.hit.cy === 120, plain.hit);
  }
}

// ── 4. M1 — 깨진 거울 ────────────────────────────────────────────────────────
{
  const bottom = makeM1(0, 'normal', { x: 240, y: 380 }, 240, { form: 'parallel', variant: 0 });
  if (bottom.hit.kind !== 'cracks') throw new Error('M1 기하가 cracks가 아니다');
  const g = bottom.hit;
  equal('M1 분할선 y=240', g.split, MIRROR_M_SPLIT);
  equal('M1 플레이어 반쪽 = 아래', g.side, 'bottom');
  equal('M1 균열 3줄', g.lines.length, MIRROR_M_LINES);
  check('M1 플레이어 균열은 아래 반쪽', g.lines.every((line) => line.every((p) => p.y > g.split)), g.lines.map((l) => l[0].y));
  check('M1 거울 균열은 위 반쪽', g.sourceLines.every((line) => line.every((p) => p.y < g.split)), g.sourceLines.map((l) => l[0].y));
  check(
    'M1 위아래 반전 y′=480−y',
    g.lines.every((line, k) => line.every((p, i) => Math.abs(p.x - g.sourceLines[k][i].x) < 1e-9 && Math.abs(p.y - (MIRROR_ARENA.h - g.sourceLines[k][i].y)) < 1e-9)),
  );
  const expected = mirrorCrackSpines('bottom').player.slice().sort((a, b) => a - b);
  const tops = g.lines.map((l) => l.reduce((sum, p) => sum + p.y, 0) / l.length).sort((a, b) => a - b);
  check('M1 균열 중심이 설계 중심선 ±5px', tops.every((y, i) => Math.abs(y - expected[i]) <= 5), { tops, expected });
  check('M1 균열 중심 간격 86px', expected.every((y, i) => i === 0 || y - expected[i - 1] === MIRROR_M_SPACING), expected);
  equal('M1 예고 72f', bottom.warnFrames, MIRROR_M_WARN);
  equal('M1 1차 판정 34f', bottom.activations[0].frames, MIRROR_M_ACTIVE);
  equal('M1 피해 2', bottom.activations[0].damage, 2);
  equal('M1 easy/normal은 한쪽만', bottom.activations.length, 1);
  const hard = makeM1(0, 'hard', { x: 240, y: 380 }, 240, { form: 'parallel', variant: 0 });
  equal('M1 hard는 양쪽 판정', hard.activations.length, 2);
  equal('M1 2차 = 1차 + 46f', hard.activations[1].start - hard.activations[0].start, MIRROR_M_ACTIVE + MIRROR_M_SECOND_DELAY);
  equal('M1 2차는 거울 반쪽', hard.activations[1].role, 'mirror');
  // 플레이어가 위쪽이면 거울 반쪽은 아래쪽.
  const top = makeM1(0, 'normal', { x: 240, y: 120 }, 240, { form: 'parallel', variant: 0 });
  if (top.hit.kind === 'cracks') {
    equal('M1 플레이어 위쪽이면 side=top', top.hit.side, 'top');
    check('M1 플레이어 균열은 위 반쪽', top.hit.lines.every((l) => l.every((p) => p.y < 240)));
    check('M1 거울 균열은 아래 반쪽', top.hit.sourceLines.every((l) => l.every((p) => p.y > 240)));
  }
  // 판정: 균열 위 = 피해, 균열 사이 = 안전(판정 반폭 8 + 플레이어 7).
  const y = g.lines[1][4].y;
  equal('M1 균열 위 피해 2', mirrorHitTest({ ...programOf(bottom), units: [bottom] }, bottom.activations[0].start + 2, 240, y, 7).damage, 2);
  const midY = (g.lines[1][4].y + g.lines[2][4].y) / 2;
  equal('M1 균열 사이 안전', mirrorHitTest({ ...programOf(bottom), units: [bottom] }, bottom.activations[0].start + 2, 240, midY, 7).damage, 0);
  // 예고는 균열 → 반전 균열 순서로 그려진다.
  const recEarly = drawMirrorWarnings(stub(), programOf(bottom), 10).at(0);
  const recLate = drawMirrorWarnings(stub(), programOf(bottom), 60).at(0);
  check('M1 초반 예고는 거울 균열만', (recEarly?.shapes ?? 0) === MIRROR_M_LINES, recEarly);
  check('M1 후반 예고는 양쪽 균열', (recLate?.shapes ?? 0) === MIRROR_M_LINES * 2, recLate);
  check('M1 hard 2차 예고 강조 없음(40f)', drawMirrorWarnings(stub(), programOf(makeM1(0, 'hard', PLAYER)), 40).at(0)?.highlight === false);
  check('M1 hard 2차 예고 강조(65f)', drawMirrorWarnings(stub(), programOf(makeM1(0, 'hard', PLAYER)), 65).at(0)?.highlight === true);
}

// ── 4b. M1 균열 다양화 (CMD-20261221-001) ───────────────────────────────────
{
  // 형태 목록·라벨·줄 수
  equal('균열 형태 5종', MIRROR_CRACK_FORMS.length, 5);
  check('평행형은 비교 기준으로만 남는다', MIRROR_CRACK_FORMS.includes('parallel') && MIRROR_CRACK_FORMS.filter((f) => f !== 'parallel').length === 4);
  check('형태별 라벨 4종', ['irregular', 'radial', 'branch', 'cross'].every((f) => MIRROR_CRACK_FORM_LABEL[f as keyof typeof MIRROR_CRACK_FORM_LABEL].length > 0));
  equal('평행형 3줄', mirrorCrackFormLines('parallel'), 3);
  equal('불규칙형 3줄', mirrorCrackFormLines('irregular'), 3);
  equal('방사형 5줄', mirrorCrackFormLines('radial'), 5);
  equal('분기형 4줄', mirrorCrackFormLines('branch'), 4);
  equal('교차형 3줄', mirrorCrackFormLines('cross'), 3);
  // 난이도별 대표 형태
  equal('easy 기본 = 불규칙형', MIRROR_M1_FORM_BY_DIFFICULTY.easy, 'irregular');
  equal('normal 기본 = 방사형', MIRROR_M1_FORM_BY_DIFFICULTY.normal, 'radial');
  equal('hard 기본 = 분기형', MIRROR_M1_FORM_BY_DIFFICULTY.hard, 'branch');
  equal('impossible 기본 = 교차형', MIRROR_M1_FORM_BY_DIFFICULTY.impossible, 'cross');
  for (const difficulty of DIFFICULTIES) {
    const u = makeM1(0, difficulty, { x: 240, y: 380 });
    if (u.hit.kind !== 'cracks') throw new Error('M1 기하가 cracks가 아니다');
    equal(`M1 ${difficulty} 기본 형태`, u.hit.form, MIRROR_M1_FORM_BY_DIFFICULTY[difficulty]);
    equal(`M1 ${difficulty} 형태 줄 수`, u.hit.lines.length, mirrorCrackFormLines(MIRROR_M1_FORM_BY_DIFFICULTY[difficulty]));
    equal(`M1 ${difficulty} variant 0`, u.hit.variant, 0);
  }
  // 모든 형태 × 변형 × 반쪽 — 반전·반쪽·여백·줄 수 검증기 위반 0
  for (const form of MIRROR_CRACK_FORMS) {
    for (const variant of [0, 1, 2, 3]) {
      for (const y of [380, 120]) {
        const unit = makeM1(0, 'normal', { x: 240, y }, 240, { form, variant });
        if (unit.hit.kind !== 'cracks') throw new Error('cracks 아님');
        const prog: MirrorProgram = {
          difficulty: 'normal', stage: 4, cycle: 1, delta: 24, cloneCount: 1, window: 450, warnDeadline: 360, counter: 270, units: [unit],
        };
        const v = validateMirrorProgram(prog);
        check(`M1 ${form} v${variant} ${y === 380 ? '아래' : '위'} 위반 0`, v.length === 0, v.slice(0, 2));
        const g = unit.hit;
        equal(`M1 ${form} v${variant} 줄 수`, g.lines.length, mirrorCrackFormLines(form));
        check(`M1 ${form} v${variant} 반전`, g.lines.every((line, k) => line.every((p, i) => Math.abs(p.x - g.sourceLines[k][i].x) < 1e-9 && Math.abs(p.y - (MIRROR_ARENA.h - g.sourceLines[k][i].y)) < 1e-9)));
        const sideOk = g.side === 'top' ? g.lines.every((l) => l.every((p) => p.y < 240)) : g.lines.every((l) => l.every((p) => p.y > 240));
        check(`M1 ${form} v${variant} 플레이어 반쪽 고정`, sideOk);
        check(`M1 ${form} v${variant} 여백(x 10..470)`, g.lines.every((l) => l.every((p) => p.x >= 10 && p.x <= 470)));
        if (form === 'radial' || form === 'cross') check(`M1 ${form} v${variant} 충격점 있음`, Boolean(g.impact));
        else check(`M1 ${form} v${variant} 충격점 없음(장식 남발 방지)`, g.impact === undefined);
      }
    }
  }
  // 결정론 — 같은 입력 같은 기하, 변형 번호가 다르면 기하가 달라진다.
  resetMirrorUid();
  const a = JSON.stringify(makeM1(0, 'normal', PLAYER, 240, { form: 'radial', variant: 1 }));
  resetMirrorUid();
  const b = JSON.stringify(makeM1(0, 'normal', PLAYER, 240, { form: 'radial', variant: 1 }));
  equal('M1 방사형 v1 결정론', a, b);
  for (const form of ['irregular', 'radial', 'branch', 'cross'] as const) {
    const g0 = makeM1(0, 'normal', PLAYER, 240, { form, variant: 0 });
    const g1 = makeM1(0, 'normal', PLAYER, 240, { form, variant: 1 });
    check(`M1 ${form} 변형 v0 ≠ v1`, JSON.stringify(g0.hit) !== JSON.stringify(g1.hit));
  }
  // 방사형 — 모든 줄이 충격점을 지난다(첫 점 = 충격점).
  const rad = makeM1(0, 'normal', PLAYER, 240, { form: 'radial', variant: 0 });
  if (rad.hit.kind === 'cracks' && rad.hit.impact) {
    const ip = rad.hit.impact;
    check('방사형 모든 줄이 충격점에서 시작', rad.hit.lines.every((line) => Math.hypot(line[0].x - ip.x, line[0].y - ip.y) < 1e-6));
    check('방사형 충격점은 플레이어 반쪽', rad.hit.side === 'bottom' ? ip.y > 240 : ip.y < 240);
  }
  // 분기형 — 주 균열(가장 긴 줄)에서 갈라진 짧은 줄 3개.
  const br = makeM1(0, 'normal', PLAYER, 240, { form: 'branch', variant: 0 });
  if (br.hit.kind === 'cracks') {
    const lens = br.hit.lines.map((l) => l.reduce((sum, p, i) => (i === 0 ? 0 : sum + Math.hypot(p.x - l[i - 1].x, p.y - l[i - 1].y)), 0));
    check('분기형 주 균열이 가장 길다', lens[0] > Math.max(...lens.slice(1)), lens);
    for (let k = 1; k < br.hit.lines.length; k += 1) {
      const branch = br.hit.lines[k];
      const start = branch[0];
      const d = Math.min(...br.hit.lines[0].map((p) => Math.hypot(p.x - start.x, p.y - start.y)));
      check(`분기형 가지 ${k} 가 주 균열에서 시작`, d <= 8, d);
    }
  }
  // 교차형 — 두 대각 균열이 실제로 교차한다(양 끝이 반대 순서로 엇갈린다).
  const cr = makeM1(0, 'normal', PLAYER, 240, { form: 'cross', variant: 0 });
  if (cr.hit.kind === 'cracks') {
    const [d1, d2] = cr.hit.lines;
    const diff = d1[0].y - d2[0].y;
    const diffEnd = d1[d1.length - 1].y - d2[d2.length - 1].y;
    check('교차형 두 균열이 교차(부호 반전)', diff * diffEnd < 0, { diff, diffEnd });
  }
  // 무한모드 사이클 사다리
  equal('무한 3사이클 불규칙', mirrorEndlessM1Form(3).form, 'irregular');
  equal('무한 4사이클 방사', mirrorEndlessM1Form(4).form, 'radial');
  equal('무한 5사이클 분기', mirrorEndlessM1Form(5).form, 'branch');
  equal('무한 6사이클 교차', mirrorEndlessM1Form(6).form, 'cross');
  equal('무한 7사이클 불규칙 v1', mirrorEndlessM1Form(7).form, 'irregular');
  equal('무한 7사이클 변형 1', mirrorEndlessM1Form(7).variant, 1);
  equal('무한 10사이클 교차 v1', mirrorEndlessM1Form(10).form, 'cross');
  equal('무한 10사이클 변형 1', mirrorEndlessM1Form(10).variant, 1);
}

// ── 4c. M1 추가 검증 — 교차·분기점 판정 일치·중앙선 고정·양쪽 판정 (CMD-20261221-003) ──
function m1Program(unit: ReturnType<typeof makeM1>): MirrorProgram {
  const two = unit.activations.length === 2;
  return {
    difficulty: two ? 'hard' : 'normal',
    stage: 4,
    cycle: 1,
    delta: 24,
    cloneCount: 1,
    window: 200,
    warnDeadline: 150,
    counter: 120,
    units: [unit],
  };
}
for (const form of MIRROR_CRACK_FORMS) {
  for (const variant of [0, 1, 2, 3]) {
    for (const side of ['bottom', 'top'] as const) {
      const start = { x: 240, y: side === 'bottom' ? 380 : 100 };
      const unit = makeM1(0, 'hard', start, 240, { form, variant });
      if (unit.hit.kind !== 'cracks') throw new Error('M1 기하가 cracks가 아니다');
      const hit = unit.hit;
      const prog = m1Program(unit);
      const t1 = unit.activations[0].start + 2;
      const t2 = unit.activations[1].start + 2;
      // 렌더러가 그리는 균열 폴리라인(꼭짓점·선분 중점)이 그대로 판정에서 피해 2다.
      let allHit = true;
      for (const line of hit.lines) {
        for (let i = 0; i < line.length; i += 1) {
          const p = line[i];
          if (mirrorHitTest(prog, t1, p.x, p.y, 7).damage < 2) allHit = false;
          if (i > 0) {
            const q = line[i - 1];
            const mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
            if (mirrorHitTest(prog, t1, mid.x, mid.y, 7).damage < 2) allHit = false;
          }
        }
      }
      check(`M1 ${form} v${variant} ${side} 플레이어 균열 전 꼭짓점·중점 피해 2`, allHit);
      let allHitMirror = true;
      for (const line of hit.sourceLines) {
        for (const p of line) if (mirrorHitTest(prog, t2, p.x, p.y, 7).damage < 2) allHitMirror = false;
      }
      check(`M1 ${form} v${variant} ${side} 거울 균열 2차 전 꼭짓점 피해 2`, allHitMirror);
      // 예고 도형 수가 실제 균열 줄 수와 같다(장식 제외).
      const rec = drawMirrorWarnings(stub(), prog, 38).find((r) => r.id === 'M1');
      check(
        `M1 ${form} v${variant} ${side} 예고 도형 = 균열 ${hit.lines.length}×2${hit.impact ? '+충격점 1' : ''}`,
        (rec?.shapes ?? 0) === hit.lines.length * 2 + (hit.impact ? 1 : 0),
        rec,
      );
    }
  }
}
{
  // 교차형 교차점·방사형 충격점: 장식 고리 위치가 실제 균열 위이고 그 지점이 피해 2다.
  const cross = makeM1(0, 'impossible', { x: 240, y: 380 }, 240, { form: 'cross', variant: 0 });
  if (cross.hit.kind === 'cracks' && cross.hit.impact) {
    const ip = cross.hit.impact;
    const dToVertex = Math.min(...cross.hit.lines.flatMap((l) => l.map((p) => Math.hypot(p.x - ip.x, p.y - ip.y))));
    check('교차형 교차점이 균열 위(가장 가까운 꼭짓점 ≤ 6px)', dToVertex <= 6, dToVertex);
    check('교차형 교차점 피해 2', mirrorHitTest(m1Program(cross), cross.activations[0].start + 1, ip.x, ip.y, 7).damage === 2);
  }
  const branch = makeM1(0, 'hard', { x: 240, y: 380 }, 240, { form: 'branch', variant: 1 });
  if (branch.hit.kind === 'cracks') {
    const main = branch.hit.lines[0];
    let onMain = true;
    for (let k = 1; k < branch.hit.lines.length; k += 1) {
      const s = branch.hit.lines[k][0];
      const d = Math.min(...main.map((p) => Math.hypot(p.x - s.x, p.y - s.y)));
      if (d > 1e-6) onMain = false;
      if (mirrorHitTest(m1Program(branch), branch.activations[0].start + 1, s.x, s.y, 7).damage < 2) onMain = false;
    }
    check('분기형 모든 분기점이 주 균열 위 + 피해 2', onMain);
  }
  // 중앙선 고정: 같은 반쪽이면 시작 위치가 달라도 균열 기하가 같고, y=240 경계는 아래쪽이다.
  const a = makeM1(0, 'normal', { x: 100, y: 120 }, 240, { form: 'radial', variant: 0 });
  const b = makeM1(0, 'normal', { x: 420, y: 200 }, 240, { form: 'radial', variant: 0 });
  check('M1 같은 반쪽이면 시작 위치와 무관하게 균열 고정', JSON.stringify(a.hit) === JSON.stringify(b.hit));
  const above = makeM1(0, 'normal', { x: 240, y: 239 }, 240, { form: 'radial', variant: 0 });
  const on = makeM1(0, 'normal', { x: 240, y: 240 }, 240, { form: 'radial', variant: 0 });
  check('M1 y=239는 위쪽 반쪽', above.hit.kind === 'cracks' && above.hit.side === 'top');
  check('M1 y=240은 아래쪽 반쪽', on.hit.kind === 'cracks' && on.hit.side === 'bottom');
  if (on.hit.kind === 'cracks' && above.hit.kind === 'cracks') {
    const mirrored = above.hit.lines.every((line, k) => line.every((p, i) => Math.abs(p.x - on.hit.lines![k][i].x) < 1e-9 && Math.abs(p.y - (480 - on.hit.lines![k][i].y)) < 1e-9));
    check('M1 위/아래 반쪽 균열은 서로 y′=480−y', mirrored);
  }
}

// ── 5. 16개 프로그램 — 규칙 준수 ────────────────────────────────────────────
for (const difficulty of DIFFICULTIES) {
  for (const stage of STAGES) {
    const program = mirrorProgram(difficulty, stage, PLAYER);
    const v = validateMirrorProgram(program);
    check(`${difficulty}-${stage} 규칙 위반 0`, v.length === 0, v.slice(0, 3));
    check(`${difficulty}-${stage} 예고 ≥30f`, program.units.every((u) => u.warnFrames >= MIRROR_WARN_MIN));
    check(`${difficulty}-${stage} 새 예고 간격 ≥24f`, mirrorWarningStarts(program).every((s, i, arr) => i === 0 || s - arr[i - 1] >= MIRROR_NEW_WARNING_MIN), mirrorWarningStarts(program));
    let maxAtk = 0;
    let maxWarn = 0;
    let maxCurrent = 0;
    let maxResidual = 0;
    let tableViolation = false;
    for (let t = 0; t < program.window; t += 1) {
      maxAtk = Math.max(maxAtk, mirrorConcurrentAttacks(program, t));
      maxWarn = Math.max(maxWarn, mirrorConcurrentWarnings(program, t));
      const cc = mirrorConcurrencyAt(program, t);
      maxCurrent = Math.max(maxCurrent, cc.current);
      maxResidual = Math.max(maxResidual, cc.residualC1);
      // 확정 동시 공격 규칙(Beta 6.3.0 P2 — GPT CMD-20261224-008, 해석 B):
      // 현재 활성 공격 ≤2 · 이전 C1 잔존 ≤2 · 전체 ≤3 (현재 2개일 때는 잔존 1개까지만).
      if (cc.current > 2 || cc.residualC1 > 2 || cc.total > 3 || (cc.current === 2 && cc.residualC1 > 1)) tableViolation = true;
    }
    check(`${difficulty}-${stage} 현재 활성 공격 ≤2`, maxCurrent <= MIRROR_MAX_CONCURRENT_ATTACKS, maxCurrent);
    check(`${difficulty}-${stage} 이전 C1 잔존 탄 ≤2`, maxResidual <= MIRROR_MAX_RESIDUAL_C1_UNITS, maxResidual);
    check(`${difficulty}-${stage} 전체 활성 유닛 ≤3`, maxAtk <= MIRROR_MAX_ACTIVE_UNITS, maxAtk);
    equal(`${difficulty}-${stage} 동시 공격 규칙(표) 위반 0`, tableViolation, false);
    check(`${difficulty}-${stage} 동시 예고 상한`, maxWarn <= mirrorWarningCap(difficulty), { maxWarn, cap: mirrorWarningCap(difficulty) });
    check(`${difficulty}-${stage} 창 안 종료`, program.units.every((u) => u.activations.every((a) => a.start + a.frames <= program.window)));
    check(`${difficulty}-${stage} 마감 전 새 예고`, program.units.every((u) => u.warnStart <= program.warnDeadline));
    equal(`${difficulty}-${stage} 예고 로스터`, program.units.every((u) => u.warnFrames === mirrorRosterWarn(u.id, difficulty)), true);
    equal(`${difficulty}-${stage} Δ 하한`, program.delta >= MIRROR_DELTA_MIN, true);
    equal(`${difficulty}-${stage} 창`, program.window, difficulty === 'impossible' ? MIRROR_WINDOW.impossible : MIRROR_WINDOW.normal);
  }
}

// ── 6. 단계 구성 — 앞 보스 순서 (CMD-20261222-003 B1: 쉬움·보통은 학습 주 패턴 + 빈 구간 보조, 어려움·불가능은 조합 강화) ──
for (const difficulty of DIFFICULTIES) {
  const ids = (stage: 1 | 2 | 3 | 4) => new Set(mirrorProgram(difficulty, stage, PLAYER).units.map((u) => u.id));
  check(`${difficulty} 1단계에 C1 포함`, ids(1).has('C1'), [...ids(1)]);
  check(`${difficulty} 2단계에 G1 포함`, ids(2).has('G1'), [...ids(2)]);
  check(`${difficulty} 3단계에 V1 포함`, ids(3).has('V1'), [...ids(3)]);
  check(`${difficulty} 4단계에 M1 포함`, ids(4).has('M1'));
  check(`${difficulty} 4단계 3종 이상`, ids(4).size >= 3, [...ids(4)]);
  check(`${difficulty} 4단계 새 패턴 없음`, [...ids(4)].every((id) => MIRROR_ATTACK_IDS.includes(id)));
  if (difficulty === 'easy' || difficulty === 'normal') {
    check(`${difficulty} 1~3단계에 M1 없음(4단계에서 소개)`, !ids(1).has('M1') && !ids(2).has('M1') && !ids(3).has('M1'));
  }
  if (difficulty === 'impossible') {
    check('impossible 1~3단계는 기존 패턴 조합(중첩 강화)', ids(1).size >= 2 && ids(2).size >= 2 && ids(3).size >= 2, [[...ids(1)], [...ids(2)], [...ids(3)]]);
  }
}
check('hard 4단계 4종 전부', new Set(mirrorProgram('hard', 4, PLAYER).units.map((u) => u.id)).size === 4);
check('impossible 4단계 4종 전부', new Set(mirrorProgram('impossible', 4, PLAYER).units.map((u) => u.id)).size === 4);

// ── 7. 복제 규칙 ────────────────────────────────────────────────────────────
{
  const p = mirrorProgram('normal', 1, PLAYER);
  const bodies = p.units.filter((u) => u.entity === 'body');
  const clones = p.units.filter((u) => u.entity !== 'body');
  check('C1 본체·분신 웨이브 반복(본체 ≥1·분신 ≥1)', bodies.length >= 1 && clones.length >= 1, { bodies: bodies.length, clones: clones.length });
  check('C1 복제 간격 = Δ', clones.every((c) => bodies.some((b) => c.warnStart - b.warnStart === p.delta)));
  const p2 = mirrorProgram('normal', 2, PLAYER);
  const gbody = p2.units.find((u) => u.id === 'G1' && u.entity === 'body')!;
  const gclone = p2.units.find((u) => u.id === 'G1' && u.entity === 'clone1')!;
  check(
    'G1 복제 = 같은 띠 위치',
    gbody.hit.kind === 'slashes' && gclone.hit.kind === 'slashes' && gbody.hit.bars.every((b, i) => b.pos === gclone.hit.bars[i].pos),
  );
  check('G1 복제 간격 = Δ', gclone.warnStart - gbody.warnStart === p2.delta);
  const p3 = mirrorProgram('normal', 3, PLAYER);
  const v1 = p3.units.filter((u) => u.id === 'V1');
  check('V1 2회·동시 1개', v1.length === 2 && v1[1].warnStart >= v1[0].activations[0].start + v1[0].activations[0].frames, v1.map((u) => u.warnStart));
}

// ── 8. 학습 순서 ────────────────────────────────────────────────────────────
{
  const programs = DIFFICULTIES.flatMap((d) => STAGES.map((s) => mirrorProgram(d, s, PLAYER)));
  for (const difficulty of DIFFICULTIES) {
    const first = (id: string) => programs.filter((p) => p.difficulty === difficulty).sort((a, b) => a.stage - b.stage).find((p) => p.units.some((u) => u.id === id))?.stage;
    if (difficulty === 'impossible') {
      // 불가능은 중첩 강화로 1단계부터 M1·G1이 섞일 수 있다 — 네 패턴 모두 등장하고 4단계에 전부 포함.
      check('impossible 전 난이도 단계에 네 패턴 모두 등장', MIRROR_ATTACK_IDS.every((id) => programs.some((p) => p.difficulty === 'impossible' && p.units.some((u) => u.id === id))));
      equal('impossible 4단계 네 패턴 전부', new Set(mirrorProgram('impossible', 4, PLAYER).units.map((u) => u.id)).size, 4);
    } else {
      equal(`${difficulty} C1 첫 등장 1단계`, first('C1'), 1);
      equal(`${difficulty} G1 첫 등장 2단계`, first('G1'), 2);
      equal(`${difficulty} V1 첫 등장 3단계`, first('V1'), 3);
      equal(`${difficulty} M1 첫 등장 4단계`, first('M1'), 4);
    }
  }
}

// ── 9. 결정론·시계 ──────────────────────────────────────────────────────────
{
  const a = mirrorProgram('impossible', 4, PLAYER);
  const b = mirrorProgram('impossible', 4, PLAYER);
  equal('결정론 — 유닛 수', a.units.length, b.units.length);
  check(
    '결정론 — 시간표 동일',
    a.units.every((u, i) => u.warnStart === b.units[i].warnStart && u.warnFrames === b.units[i].warnFrames),
  );
  const run = createMirrorRun(a);
  for (let i = 0; i < 10; i += 1) stepMirrorRun(run);
  equal('시계 10f', run.clock, 10);
  for (let i = 0; i < 5; i += 1) stepMirrorRun(run, true);
  equal('일시정지 중 시계 정지', run.clock, 10);
  equal('일시정지 프레임 누적', run.pausedFrames, 5);
}

// ── 10. 판정 경계·피해 상한 ─────────────────────────────────────────────────
{
  const p = mirrorProgram('normal', 2, PLAYER);
  const g = p.units.find((u) => u.id === 'G1')!;
  const solo = programOfUnit(g);
  if (g.hit.kind === 'slashes') {
    const bar = g.hit.bars[0];
    const fire = g.activations[0].start;
    const half = bar.half + 7;
    equal('G1 판정 안쪽', mirrorHitTest(solo, fire, 240, bar.pos + half - 0.01, 7).damage, 2);
    equal('G1 판정 바깥', mirrorHitTest(solo, fire, 240, bar.pos + half + 0.01, 7).damage, 0);
    equal('G1 판정 전(예고 중)', mirrorHitTest(solo, fire - 1, 240, bar.pos, 7).damage, 0);
    equal('G1 잔류 종료 뒤', mirrorHitTest(solo, fire + g.activations[0].frames, 240, bar.pos, 7).damage, 0);
  }
  const c = mirrorProgram('normal', 1, PLAYER);
  const ring = c.units[0];
  if (ring.hit.kind === 'ring') {
    const fire = ring.activations[0].start;
    const bullets = mirrorRingBullets(ring.hit, fire + 30, fire);
    const b = bullets[0];
    equal('C1 탄 중심 피해 1', mirrorHitTest(c, fire + 30, b.x, b.y, 7).damage, 1);
    equal('C1 탄 바깥 안전', mirrorHitTest(c, fire + 30, b.x + b.r + 7 + 0.01, b.y, 7).damage, 0);
  }
  // Beta 6.3.0 P2 — C1 수명 정책: `min(원본 ±60 소멸, 공격 창 종료)`.
  // 다음 블록 판정 시작(nextBlockStart) 컷을 제거해 모든 C1 탄환이 원본 수명(또는 창 끝)까지 날아간다.
  for (const difficulty of DIFFICULTIES) {
    const prog = mirrorProgram(difficulty, 1, { x: 240, y: 380 });
    const c1 = prog.units.filter((u) => u.id === 'C1');
    check(`C1(6.0.1) ${difficulty}-1 최대 수명 > 110f`, c1.some((u) => u.activations[0].frames > 110), c1.map((u) => u.activations[0].frames));
    // 수명 정책 정합성: 모든 C1 활성은 min(원본 수명, 창 끝)과 정확히 같다(다음 블록 컷 0).
    let cleanupOk = true;
    let nextBlockCut = 0;
    const activationStarts = new Set<number>();
    for (const u of prog.units) for (const a of u.activations) activationStarts.add(a.start);
    for (const u of c1) {
      if (u.hit.kind !== 'ring') continue;
      const raw = mirrorC1LifeFrames(u.hit);
      for (const a of u.activations) {
        const want = Math.max(1, Math.min(raw, prog.window - a.start));
        if (a.frames !== want) cleanupOk = false;
        const cap = a.start + a.frames;
        if (cap < a.start + raw && cap < prog.window && activationStarts.has(cap)) nextBlockCut += 1;
      }
    }
    check(`C1(P2) ${difficulty}-1 수명 = min(원본, 창 끝)`, cleanupOk);
    equal(`C1(P2) ${difficulty}-1 다음 블록 시작 컷 0건`, nextBlockCut, 0);
    check(`C1(6.0.1) ${difficulty}-1 판정이 창 안 종료`, c1.every((u) => {
      const a = u.activations[0];
      return a.start + a.frames <= prog.window;
    }));
    // 탄환이 스폰 아래쪽(y=380)까지 실제로 도달하는지 — Beta 6.0.0의 110f 수명에서는 172px 한계로 불가능했다.
    let reachedAny = false; let maxDistSeen = 0;
    for (const u of c1) {
      if (u.hit.kind !== 'ring') continue;
      const a = u.activations[0];
      let reachedBottom = false;
      let maxDist = 0;
      for (let t = a.start; t < a.start + a.frames; t += 1) {
        for (const b of mirrorRingBullets(u.hit, t, a.start)) {
          const dist = Math.hypot(b.x - u.hit.cx, b.y - u.hit.cy);
          if (dist > maxDist) maxDist = dist;
          if (b.y >= 380) reachedBottom = true;
        }
      }
      if (reachedBottom) reachedAny = true;
      maxDistSeen = Math.max(maxDistSeen, maxDist);
    }
    check(`C1(6.0.1) ${difficulty}-1 한 웨이브 이상 탄환이 y=380까지 도달`, reachedAny, maxDistSeen);
    // 화면 밖 ±60px 탄환은 그리기·판정 목록에서 제거된다(원본 offscreen과 동일).
    for (const u of c1) {
      if (u.hit.kind !== 'ring') continue;
      const a = u.activations[0];
      let offscreenSeen = false;
      for (let t = a.start; t < a.start + a.frames; t += 7) {
        for (const b of mirrorRingBullets(u.hit, t, a.start)) {
          if (b.x < -60 || b.x > 540 || b.y < -60 || b.y > 540) offscreenSeen = true;
        }
      }
      check(`C1(6.0.1) ${difficulty} ${u.entity} 화면 밖 탄환 미포함`, !offscreenSeen);
    }
  }
  // 한 프레임 최대 피해 1회 — 같은 프레임에 두 판정이 겹쳐도 최대값만.
  const overlapProgram = mirrorProgram('hard', 2, PLAYER);
  const firstBar = overlapProgram.units.find((u) => u.id === 'G1' && u.hit.kind === 'slashes')!;
  const t = firstBar.activations[0].start + 1;
  const yAt = firstBar.hit.kind === 'slashes' ? firstBar.hit.bars[0].pos : 240;
  const res = mirrorHitTest(overlapProgram, t, 240, yAt, 7);
  check('피해는 프레임당 최대 1회 값', res.damage <= 2 && res.damage >= 1, res);
}

// ── 11. 무한·폭주 ───────────────────────────────────────────────────────────
for (let cycle = 1; cycle <= 8; cycle += 1) {
  const p = mirrorEndlessProgram(cycle, PLAYER);
  const v = validateMirrorProgram(p);
  check(`무한 ${cycle}사이클 규칙 위반 0`, v.length === 0, v.slice(0, 3));
  const kinds = new Set(p.units.map((u) => u.id)).size;
  check(`무한 ${cycle}사이클 패턴 ${cycle >= 3 ? '3' : '2'}종 이상`, kinds >= (cycle >= 3 ? 3 : 2), [...new Set(p.units.map((u) => u.id))]);
}
{
  const r = mirrorRampageProgram(PLAYER);
  const v = validateMirrorProgram(r);
  check('폭주 규칙 위반 0', v.length === 0, v.slice(0, 4));
  equal('폭주 창 24초', r.window, MIRROR_RAMPAGE_WINDOW);
  equal('폭주 4패턴 전부', new Set(r.units.map((u) => u.id)).size, 4);
  check('폭주 예열 120f 무공격', r.units.every((u) => u.warnStart >= 120));
  check('폭주 마지막 90f 새 예고 없음', r.units.every((u) => u.warnStart <= MIRROR_RAMPAGE_WINDOW - 90));
}

// ── 12. 분신 수 규칙 ────────────────────────────────────────────────────────
equal('쉬움 분신 1', mirrorCloneCount('easy', 4), 1);
equal('어려움 1~2단계 분신 1', mirrorCloneCount('hard', 2), 1);
equal('어려움 3단계부터 분신 2', mirrorCloneCount('hard', 3), 2);
equal('불가능 분신 2', mirrorCloneCount('impossible', 1), 2);

// ── 13. P2 — C1 잔존 탄 예외 규칙 (Beta 6.3.0 CMD-20261224-008 확정, 해석 B) ─────
// 현재 활성 공격 ≤2 · 이전 C1 잔존 탄 유닛 ≤2 · 전체 활성 유닛 ≤3.
// 잔존 유닛 = 이전 블록에서 발사된 C1이 이동만 하고, 해당 웨이브의 발사(분신 지연 포함)가 끝난 경우만.
{
  const p = mirrorProgram('easy', 1, PLAYER);
  const keys = ['current', 'residualC1', 'total'] as const;
  const triple = (t: number) => keys.map((k) => mirrorConcurrencyAt(p, t)[k]);
  equal('P2 easy-1 60f 현재 1·잔존 0 (본체만 발사)', JSON.stringify(triple(60)), JSON.stringify([1, 0, 1]));
  equal('P2 easy-1 100f 현재 2·잔존 0 (현재 웨이브 복제 포함)', JSON.stringify(triple(100)), JSON.stringify([2, 0, 2]));
  equal('P2 easy-1 340f 현재 1·잔존 2 (이전 웨이브 2유닛 잔존)', JSON.stringify(triple(340)), JSON.stringify([1, 2, 3]));
  equal('P2 easy-1 390f 현재 2·잔존 1 (현재 2개일 때 잔존 1)', JSON.stringify(triple(390)), JSON.stringify([2, 1, 3]));
  equal('P2 easy-1 440f 현재 2·잔존 0 (이전 웨이브 소멸)', JSON.stringify(triple(440)), JSON.stringify([2, 0, 2]));
  // 2웨이브 이동으로 총 4유닛 프레임 0.
  let maxTotalEasy1 = 0;
  for (let t = 0; t < p.window; t += 1) maxTotalEasy1 = Math.max(maxTotalEasy1, mirrorConcurrencyAt(p, t).total);
  check('P2 easy-1 전체 활성 최대 3 (4유닛 프레임 0)', maxTotalEasy1 <= MIRROR_MAX_ACTIVE_UNITS, maxTotalEasy1);

  // 위반 검출: 현재 2 + 잔존 2 = 4 → 전체활성 위반.
  const mk = (entity: 'body' | 'clone1', warn: number, wave: number) => {
    const u = makeC1(entity, warn, 'normal', 1, 1);
    u.wave = wave;
    return u;
  };
  const bad4: MirrorProgram = {
    difficulty: 'normal', stage: 1, cycle: 1, delta: 36, cloneCount: 1, window: 450, warnDeadline: 360, counter: 270,
    units: [mk('body', 0, 0), mk('clone1', 36, 0), mk('body', 100, 1), mk('clone1', 136, 1)],
  };
  const bad4v = validateMirrorProgram(bad4);
  check('P2 위반 검출 — 전체활성 4 (현재2+잔존2)', bad4v.some((v) => v.rule === '전체활성'), bad4v);
  equal('P2 합성 170f 현재 2·잔존 2', JSON.stringify(keys.map((k) => mirrorConcurrencyAt(bad4, 170)[k])), JSON.stringify([2, 2, 4]));

  // 분신 지연 발사가 남아 있는 웨이브는 잔존으로 분류하지 않는다(현재 웨이브로 계산).
  const pending: MirrorProgram = {
    ...bad4,
    units: [mk('body', 0, 0), mk('clone1', 150, 0), mk('body', 100, 1)],
  };
  const pend140 = mirrorConcurrencyAt(pending, 140);
  equal('P2 클론 발사 전 웨이브는 잔존 0(현재로 계산)', JSON.stringify([pend140.current, pend140.residualC1]), JSON.stringify([2, 0]));
  const pend190 = mirrorConcurrencyAt(pending, 190);
  check('P2 발사 완료 뒤에는 잔존으로 전환', pend190.residualC1 >= 1 && pend190.current >= 1, pend190);
}

// ── 14. P3 — V1 특이점 수명 상한 복원 (V1-A, Beta 6.3.0 CMD-20261224-008) ───────
// 폭발탄 420f · 파편 300f(Void 원본 상한)을 분리 적용하되, 공격 창 종료와 V1-단일 규칙(다음 V1 경고는 앞 V1 판정 종료 뒤)
// 에 맞춰 자른다. V1 2회 구성(3단계)은 유지(V1-A), 중력은 추가하지 않는다.
{
  equal('P3 V1 폭발탄 수명 상한 420', MIRROR_V_BLAST_LIFE, 420);
  equal('P3 V1 파편 수명 상한 300', MIRROR_V_SHARD_LIFE, 300);

  const programs: Array<{ key: string; program: MirrorProgram }> = [];
  for (const difficulty of DIFFICULTIES) for (const stage of STAGES) programs.push({ key: `${difficulty}-${stage}`, program: mirrorProgram(difficulty, stage, PLAYER) });
  programs.push({ key: 'rampage', program: mirrorRampageProgram(PLAYER) });
  for (let cycle = 1; cycle <= 8; cycle += 1) programs.push({ key: `endless-${cycle}`, program: mirrorEndlessProgram(cycle, PLAYER) });
  for (const pattern of ['C1', 'G1', 'V1', 'M1'] as const) for (const tier of ['basic', 'enhanced'] as const) programs.push({ key: `practice-${pattern}-${tier}`, program: mirrorPracticeProgram(pattern, tier, PLAYER) });

  let lifeRuleOk = true;
  let singleOk = true;
  let windowOk = true;
  let shardOk = true;
  let anyLong = false;
  let maxBlast = 0;
  let linearOk = true;
  for (const { program } of programs) {
    const v1s = program.units.filter((u) => u.id === 'V1').sort((a, b) => a.warnStart - b.warnStart);
    for (let i = 0; i < v1s.length; i += 1) {
      const u = v1s[i];
      const nextWarn = i + 1 < v1s.length ? v1s[i + 1].warnStart : program.window;
      const cap = Math.min(program.window, nextWarn);
      const blast = u.activations.find((a) => a.role === 'blast')!;
      const shard = u.activations.find((a) => a.role === 'shard')!;
      const wantBlast = Math.max(1, Math.min(MIRROR_V_BLAST_LIFE, cap - blast.start));
      const wantShard = Math.max(1, Math.min(MIRROR_V_SHARD_LIFE, cap - shard.start));
      if (blast.frames !== wantBlast || shard.frames !== wantShard) lifeRuleOk = false;
      if (blast.frames > MIRROR_V_BLAST_LIFE || shard.frames > MIRROR_V_SHARD_LIFE) lifeRuleOk = false;
      if (blast.start + blast.frames > program.window || shard.start + shard.frames > program.window) windowOk = false;
      if (shard.frames > blast.frames) shardOk = false;
      if (blast.frames > 100) anyLong = true;
      maxBlast = Math.max(maxBlast, blast.frames);
      // 중력 미추가 — 폭발 초기 3프레임 변위가 일정(등속 직선)해야 한다.
      if (u.hit.kind === 'singularity') {
        const b1 = mirrorSingularityBullets(u.hit, blast.start + 1, blast.start, 'blast');
        const b2 = mirrorSingularityBullets(u.hit, blast.start + 2, blast.start, 'blast');
        const b3 = mirrorSingularityBullets(u.hit, blast.start + 3, blast.start, 'blast');
        if (b1.length !== b2.length || b2.length !== b3.length) linearOk = false;
        else {
          for (let k = 0; k < b1.length; k += 1) {
            const d1x = b2[k].x - b1[k].x; const d1y = b2[k].y - b1[k].y;
            const d2x = b3[k].x - b2[k].x; const d2y = b3[k].y - b2[k].y;
            if (Math.abs(d1x - d2x) > 1e-6 || Math.abs(d1y - d2y) > 1e-6) linearOk = false;
          }
        }
      }
    }
    for (let i = 1; i < v1s.length; i += 1) {
      const prevEnd = Math.max(...v1s[i - 1].activations.map((a) => a.start + a.frames));
      if (v1s[i].warnStart < prevEnd) singleOk = false;
    }
  }
  check('P3 전 프로그램 V1 수명 = min(상한 420/300, 창·다음 V1 경고 컷)', lifeRuleOk);
  check('P3 전 프로그램 V1 판정 창 안 종료', windowOk);
  check('P3 파편 수명 ≤ 폭발탄 수명', shardOk);
  check('P3 V1-단일 규칙 유지(다음 V1 경고 ≥ 앞 V1 판정 종료)', singleOk);
  check('P3 V1 수명이 100f보다 늘어난 프로그램 존재', anyLong, maxBlast);
  check('P3 중력 미추가 — 특이점 탄환 등속 직선', linearOk);

  const v1BlastLives = (difficulty: Difficulty, stage: 1 | 2 | 3 | 4) =>
    mirrorProgram(difficulty, stage, PLAYER).units.filter((u) => u.id === 'V1').sort((a, b) => a.warnStart - b.warnStart).map((u) => u.activations.find((a) => a.role === 'blast')!.frames);
  equal('P3 easy-3 V1 2회 유지', v1BlastLives('easy', 3).length, 2);
  equal('P3 impossible-3 V1 2회 유지', v1BlastLives('impossible', 3).length, 2);
  equal('P3 easy-4 V1 폭발탄 330f', v1BlastLives('easy', 4)[0], 330);
  equal('P3 normal-4 V1 폭발탄 270f', v1BlastLives('normal', 4)[0], 270);
  equal('P3 hard-4 V1 폭발탄 190f', v1BlastLives('hard', 4)[0], 190);
  check('P3 impossible-3 복제 V1 폭발탄 200f', v1BlastLives('impossible', 3)[1] === 200, v1BlastLives('impossible', 3));
  const endless5V1 = mirrorEndlessProgram(5, PLAYER).units.find((u) => u.id === 'V1')!.activations.find((a) => a.role === 'blast')!.frames;
  equal('P3 endless-5 V1 폭발탄 414f', endless5V1, 414);
  const rampV1 = mirrorRampageProgram(PLAYER).units.filter((u) => u.id === 'V1').sort((a, b) => a.warnStart - b.warnStart);
  equal('P3 rampage V1 본체 폭발탄 420f', rampV1[0].activations.find((a) => a.role === 'blast')!.frames, 420);
}

// ── 결과 ────────────────────────────────────────────────────────────────────
// ── 14. 반격 타이밍(정상/완벽) 경계 — Mirror 창 270/300f (CMD-20261221-005 체크리스트 보완) ──
{
  equal('PERFECT_FROM 0.55', PERFECT_FROM, 0.55);
  equal('PERFECT_TO 0.8', PERFECT_TO, 0.8);
  // 일반 창 270f: progress = 1 - timer/270
  check('270f 완벽 아님(타이머 122 → progress 0.548)', isPerfectTiming(122, 270) === false);
  check('270f 완벽 구간 시작(타이머 121 → 0.552)', isPerfectTiming(121, 270) === true);
  check('270f 완벽 구간 끝(타이머 54 → 0.800)', isPerfectTiming(54, 270) === true);
  check('270f 완벽 구간 밖(타이머 53 → 0.804)', isPerfectTiming(53, 270) === false);
  check('270f 시작 직후(타이머 270 → 0) 완벽 아님', isPerfectTiming(270, 270) === false);
  // 쉬움 창 300f
  check('300f 완벽 구간 시작(타이머 135 → 0.55)', isPerfectTiming(135, 300) === true);
  check('300f 완벽 구간 끝(타이머 60 → 0.8)', isPerfectTiming(60, 300) === true);
  check('300f 완벽 아님(타이머 136 → 0.547)', isPerfectTiming(136, 300) === false);
  check('300f 완벽 아님(타이머 59 → 0.803)', isPerfectTiming(59, 300) === false);
}

if (failures.length > 0) {
  console.error(`✗ mirrorBoss ${failures.length}건 실패 / ${passed}건 통과`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`✓ mirrorBoss 테스트 ${passed}건 모두 통과`);

// ── 보조 ────────────────────────────────────────────────────────────────────
function programOfUnit(unit: MirrorProgram['units'][number]): MirrorProgram {
  return { ...programOf(unit as ReturnType<typeof makeM1>), units: [unit] };
}

function programOf(unit: ReturnType<typeof makeM1>): MirrorProgram {
  return {
    difficulty: 'normal',
    stage: 4,
    cycle: 1,
    delta: 36,
    cloneCount: 1,
    window: 450,
    warnDeadline: 360,
    counter: 270,
    units: [unit],
  };
}

function stub(): CanvasRenderingContext2D {
  const proxy = new Proxy({} as Record<string, unknown>, {
    get(target, key) {
      if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => ({ addColorStop() {} });
      if (key === 'measureText') return () => ({ width: 10 });
      if (key in target) return target[key];
      return () => {};
    },
    set(target, key, value) {
      target[key as string] = value;
      return true;
    },
  });
  return proxy as unknown as CanvasRenderingContext2D;
}
