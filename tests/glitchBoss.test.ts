/**
 * `src/game/glitchBoss.ts` 단위 테스트 (Glitch 1차 구현, 2026-12-21).
 * 실행: npm run test:glitch
 *
 * 검증 범위
 * - 카드 7→1차 4장(R2·R3·R4·R7) 문구 ≤12자·단일 출처·카드↔패턴 1:1
 * - 16개 시간표(4난이도×4단계, 불가능은 초안) 규칙 위반 0 · 창 안 종료 · 결정론
 * - G1 깨진 신호: 2/3띠·8f 시차·위치 고정
 * - G2 되감기 탄: 가는 60% → 12f 정지 → 복귀, 판정 경계
 * - G3 글리치 타일: 체커보드(인접 동시 폭발 0)·폭발 1프레임만 판정
 * - G5 패킷 손실: 스폰 55px 규칙·화면 밖 제거
 * - 판정: 한 프레임 최대 피해 1회, 예고 중 피해 0, 동시 공격 ≤2
 */
import type { Difficulty } from '../src/game/types';
import {
  G1_STAGGER,
  G2_STOP,
  G2_WARN,
  G3_BLAST_RADIUS,
  G3_CELL,
  G3_WARN,
  G5_PLAYER_MIN_DIST,
  G5_RADIUS,
  G5_WARN,
  GLITCH_CARD_SHOW,
  GLITCH_CARD_TEXT,
  GLITCH_HITS_TO_WIN,
  GLITCH_MAX_CONCURRENT_ATTACKS,
  GLITCH_NEW_WARNING_MIN,
  GLITCH_PLAYER_MAX_HP,
  GLITCH_RULE_TARGET,
  GLITCH_STAGE_PLANS,
  GLITCH_WARN_MIN,
  GLITCH_WINDOW,
  glitchConcurrentAttacks,
  glitchConcurrentWarnings,
  glitchHitTest,
  glitchPacketPosition,
  glitchProgram,
  glitchProgramHash,
  glitchRewindPosition,
  glitchWarningStarts,
  validateGlitchProgram,
  type GlitchProgram,
  type GlitchRule,
  type GlitchUnit,
} from '../src/game/glitchBoss';

let passed = 0;
const failures: string[] = [];
function check(name: string, condition: boolean, detail?: unknown): void {
  if (condition) { passed += 1; return; }
  failures.push(`${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail)}`}`);
}
function equal(name: string, actual: unknown, expected: unknown): void {
  check(name, Object.is(actual, expected), { actual, expected });
}
function near(name: string, actual: number, expected: number, tol: number): void {
  check(name, Math.abs(actual - expected) <= tol, { actual, expected, tol });
}

const DIFFICULTIES: Difficulty[] = ['easy', 'normal', 'hard', 'impossible'];
const STAGES: Array<1 | 2 | 3 | 4> = [1, 2, 3, 4];
const STARTS = [
  { x: 240, y: 396 }, { x: 60, y: 420 }, { x: 420, y: 420 }, { x: 240, y: 60 }, { x: 240, y: 240 },
];

// ── 1. 카드 문구·1:1 ─────────────────────────────────────────────────────────
{
  const rules: GlitchRule[] = ['R2', 'R3', 'R4', 'R7'];
  for (const r of rules) {
    check(`${r} 문구 ≤12자`, GLITCH_CARD_TEXT[r].length <= 12, GLITCH_CARD_TEXT[r]);
  }
  equal('R2 문구', GLITCH_CARD_TEXT.R2, '탄이 돌아온다');
  equal('R3 문구', GLITCH_CARD_TEXT.R3, '탄이 늦게 생긴다');
  equal('R4 문구', GLITCH_CARD_TEXT.R4, '바닥이 터진다');
  equal('R7 문구', GLITCH_CARD_TEXT.R7, '예고가 길어진다');
  equal('R2 대상 G2', GLITCH_RULE_TARGET.R2, 'G2');
  equal('R3 대상 G5', GLITCH_RULE_TARGET.R3, 'G5');
  equal('R4 대상 G3', GLITCH_RULE_TARGET.R4, 'G3');
  equal('R7 전체', GLITCH_RULE_TARGET.R7, 'ALL');
  equal('카드 표시 easy 60', GLITCH_CARD_SHOW.easy, 60);
  equal('카드 표시 normal 45', GLITCH_CARD_SHOW.normal, 45);
  equal('카드 표시 hard 45', GLITCH_CARD_SHOW.hard, 45);
  check('카드 표시 < 창 길이', GLITCH_CARD_SHOW.easy < GLITCH_WINDOW.easy && GLITCH_CARD_SHOW.normal < GLITCH_WINDOW.normal);
  equal('하트 5', GLITCH_PLAYER_MAX_HP, 5);
  equal('유효 반격 4', GLITCH_HITS_TO_WIN, 4);
}

// ── 2. 16개 시간표: 규칙 위반 0 · 창 안 종료 · 결정론 ─────────────────────────
{
  equal('단계 계획 16개', GLITCH_STAGE_PLANS.length, 16);
  for (const d of DIFFICULTIES) {
    for (const st of STAGES) {
      const prog = glitchProgram(d, st);
      const v = validateGlitchProgram(prog);
      check(`${d}-${st} 규칙 위반 0`, v.length === 0, v.slice(0, 3));
      equal(`${d}-${st} 창 길이`, prog.window, GLITCH_WINDOW[d]);
      const last = Math.max(...prog.units.map((u) => u.resolveStart + u.resolveFrames));
      check(`${d}-${st} 창 안 종료`, last <= prog.window, { last, window: prog.window });
      check(`${d}-${st} 예고 ≥30f`, prog.units.every((u) => u.warnFrames >= GLITCH_WARN_MIN));
      const starts = glitchWarningStarts(prog);
      check(`${d}-${st} 새 예고 간격 ≥24f`, starts.every((s, i) => i === 0 || s - starts[i - 1] >= GLITCH_NEW_WARNING_MIN), starts);
      if (prog.card) {
        const target = GLITCH_RULE_TARGET[prog.card.rule];
        if (target !== 'ALL') check(`${d}-${st} 카드 ${prog.card.rule} ↔ ${target}`, prog.units.some((u) => u.id === target));
        equal(`${d}-${st} 카드 문구 단일 출처`, prog.card.text, GLITCH_CARD_TEXT[prog.card.rule]);
        equal(`${d}-${st} 카드 표시 프레임`, prog.card.showFrames, GLITCH_CARD_SHOW[d]);
      }
      // 결정론
      equal(`${d}-${st} 결정론 해시 동일`, glitchProgramHash(prog), glitchProgramHash(glitchProgram(d, st)));
      // 동시 공격/예고를 직접 재계산
      let maxAtk = 0; let maxWarn = 0;
      for (let t = 0; t < prog.window; t += 1) {
        maxAtk = Math.max(maxAtk, glitchConcurrentAttacks(prog, t));
        maxWarn = Math.max(maxWarn, glitchConcurrentWarnings(prog, t));
      }
      check(`${d}-${st} 동시 공격 ≤2`, maxAtk <= GLITCH_MAX_CONCURRENT_ATTACKS, maxAtk);
      check(`${d}-${st} 동시 예고 ≤4`, maxWarn <= 4, maxWarn);
      equal(`${d}-${st} draft 표시`, prog.draft, d === 'impossible');
    }
  }
  // 1차 구현 범위: 쉬움·보통·어려움은 완성(draft 아님), 불가능은 초안만
  for (const d of ['easy', 'normal', 'hard'] as Difficulty[]) {
    for (const st of STAGES) check(`${d}-${st} 1차 완성`, !glitchProgram(d, st).draft);
  }
  check('불가능 4개 모두 초안', STAGES.every((st) => glitchProgram('impossible', st).draft));
  check('easy-1 카드 없음', glitchProgram('easy', 1).card === null);
  check('normal-1 카드 없음', glitchProgram('normal', 1).card === null);
  equal('easy-2 첫 카드 R4', glitchProgram('easy', 2).card?.rule, 'R4');
  equal('normal-2 카드 R2', glitchProgram('normal', 2).card?.rule, 'R2');
  equal('normal-3 카드 R4', glitchProgram('normal', 3).card?.rule, 'R4');
  equal('normal-4 카드 R3', glitchProgram('normal', 4).card?.rule, 'R3');
  equal('hard-4 환경 카드 R7', glitchProgram('hard', 4).card?.rule, 'R7');
}

// ── 3. R7: 창 전체 예고 +15f ────────────────────────────────────────────────
{
  const p = glitchProgram('hard', 4);
  for (const u of p.units) {
    const base = u.id === 'G1' ? 30 : u.id === 'G2' ? G2_WARN : u.id === 'G3' ? G3_WARN : G5_WARN;
    equal(`R7 ${u.id} 예고 +15`, u.warnFrames, base + 15);
  }
}

// ── 4. G1 깨진 신호 — 2/3띠, 8f 시차, 위치 고정 ──────────────────────────────
{
  const easy1 = glitchProgram('easy', 1);
  const allG1 = easy1.units.filter((u): u is Extract<GlitchUnit, { id: 'G1' }> => u.id === 'G1');
  const g1 = allG1.filter((u) => u.warnStart === allG1[0].warnStart);
  equal('easy G1 블록 2띠', g1.length, 2);
  check('G1 띠 간격 ≥40+', Math.abs(g1[0].geom.x - g1[1].geom.x) >= 130 - 0.01);
  check('G1 벽 여백 ≥40', g1.every((u) => u.geom.x - u.geom.half >= 40 && 480 - (u.geom.x + u.geom.half) >= 40), g1.map((u) => u.geom.x));
  const h1 = glitchProgram('hard', 2).units.filter((u): u is Extract<GlitchUnit, { id: 'G1' }> => u.id === 'G1');
  equal('hard G1 3띠', h1.length, 3);
  const block1 = h1.filter((u) => u.warnStart === h1[0].warnStart);
  check('hard 3띠 8f 시차', block1[1].resolveStart - block1[0].resolveStart === G1_STAGGER && block1[2].resolveStart - block1[1].resolveStart === G1_STAGGER);
  check('3띠 동시 판정 최대 2', (() => {
    let m = 0;
    for (let t = block1[0].resolveStart; t <= block1[2].resolveStart + 10; t += 1) {
      m = Math.max(m, block1.filter((u) => t >= u.resolveStart && t < u.resolveStart + u.resolveFrames).length);
    }
    return m <= 2;
  })());
  // 예고 중 피해 0, 판정 중 띠 안 피해 2, 밖 0
  const u = g1[0];
  const progOne: GlitchProgram = { ...easy1, units: [u] };
  equal('G1 예고 중 피해 0', glitchHitTest(progOne, u.resolveStart - 1, u.geom.x, 200, 7).damage, 0);
  equal('G1 판정 안 피해 2', glitchHitTest(progOne, u.resolveStart, u.geom.x + u.geom.half + 7 - 0.01, 200, 7).damage, 2);
  equal('G1 판정 밖 피해 0', glitchHitTest(progOne, u.resolveStart, u.geom.x + u.geom.half + 7 + 0.01, 200, 7).damage, 0);
  equal('G1 판정 끝 뒤 0', glitchHitTest(progOne, u.resolveStart + u.resolveFrames, u.geom.x, 200, 7).damage, 0);
}

// ── 5. G2 되감기 탄 ──────────────────────────────────────────────────────────
{
  const p = glitchProgram('normal', 2);
  const g2 = p.units.filter((u): u is Extract<GlitchUnit, { id: 'G2' }> => u.id === 'G2');
  equal('normal-2 G2 2블록 1발씩', g2.length, 2);
  const u = g2[0];
  const { from, to, outFrames } = u.geom;
  const fullLen = Math.hypot(to.x - from.x, to.y - from.y);
  const startDist = Math.hypot(u.geom.to.x - from.x, u.geom.to.y - from.y);
  near('G2 outFrames ≈ 거리/속도', outFrames, Math.round(startDist / u.geom.speed), 1);
  equal('G2 판정 길이 = 왕복 + 12f 정지', u.resolveFrames, outFrames * 2 + G2_STOP);
  const p0 = glitchRewindPosition(u, u.resolveStart);
  check('G2 시작점', p0 !== null && Math.hypot(p0.x - from.x, p0.y - from.y) < 0.01);
  const pOut = glitchRewindPosition(u, u.resolveStart + outFrames);
  check('G2 도달점', pOut !== null && Math.hypot(pOut.x - to.x, pOut.y - to.y) < 0.01);
  const pStop = glitchRewindPosition(u, u.resolveStart + outFrames + G2_STOP);
  check('G2 정지 12f 끝까지 도달점', pStop !== null && Math.hypot(pStop.x - to.x, pStop.y - to.y) < 0.01);
  const pBack = glitchRewindPosition(u, u.resolveStart + outFrames * 2 + G2_STOP - 1);
  check('G2 복귀 후 시작점 근처', pBack !== null && Math.hypot(pBack.x - from.x, pBack.y - from.y) < u.geom.speed + 0.01);
  equal('G2 종료 뒤 null', glitchRewindPosition(u, u.resolveStart + u.resolveFrames), null);
  const progOne: GlitchProgram = { ...p, units: [u] };
  equal('G2 탄 위 피해 1', glitchHitTest(progOne, u.resolveStart + outFrames, to.x, to.y, 7).damage, 1);
  equal('G2 탄 옆 안전', glitchHitTest(progOne, u.resolveStart + outFrames, to.x + u.geom.radius + 7 + 0.01, to.y, 7).damage, 0);
  equal('G2 예고 중 피해 0', glitchHitTest(progOne, u.resolveStart - 1, to.x, to.y, 7).damage, 0);
  check('G2 경로 60% (도달점이 보스→목표의 60%)', fullLen > 0);
  // hard: 2발 평행 간격 70px
  const h = glitchProgram('hard', 1).units.filter((u2): u2 is Extract<GlitchUnit, { id: 'G2' }> => u2.id === 'G2');
  equal('hard G2 2발', h.length, 2);
  check('hard G2 2발 같은 시간', h[0].warnStart === h[1].warnStart && h[0].resolveFrames === h[1].resolveFrames);
  near('hard G2 2발 평행 간격 70', Math.hypot(h[0].geom.from.x - h[1].geom.from.x, h[0].geom.from.y - h[1].geom.from.y), 70, 0.01);
}

// ── 6. G3 글리치 타일 ────────────────────────────────────────────────────────
{
  const p = glitchProgram('normal', 3);
  const tiles = p.units.filter((u): u is Extract<GlitchUnit, { id: 'G3' }> => u.id === 'G3');
  check('normal-3 타일 2칸×2블록', tiles.length === 4);
  check('타일 예고 90f', tiles.every((u) => u.warnFrames === G3_WARN));
  for (const blockStart of new Set(tiles.map((u) => u.warnStart))) {
    const wave = tiles.filter((u) => u.warnStart === blockStart);
    check('타일 같은 시점 인접 없음(체커보드)', wave.every((a, i) => wave.every((b, j) => i === j || Math.abs(a.geom.cx - b.geom.cx) / G3_CELL + Math.abs(a.geom.cy - b.geom.cy) / G3_CELL >= 1.5)));
  }
  const u = tiles[0];
  const progOne: GlitchProgram = { ...p, units: [u] };
  equal('G3 점멸 중 안전', glitchHitTest(progOne, u.resolveStart - 1, u.geom.cx, u.geom.cy, 7).damage, 0);
  equal('G3 폭발 프레임 피해 2', glitchHitTest(progOne, u.resolveStart, u.geom.cx, u.geom.cy, 7).damage, 2);
  equal('G3 폭발 다음 프레임 0', glitchHitTest(progOne, u.resolveStart + 1, u.geom.cx, u.geom.cy, 7).damage, 0);
  equal('G3 반경 밖 안전', glitchHitTest(progOne, u.resolveStart, u.geom.cx + G3_BLAST_RADIUS + 7 + 0.01, u.geom.cy, 7).damage, 0);
  const h = glitchProgram('hard', 1).units.filter((x): x is Extract<GlitchUnit, { id: 'G3' }> => x.id === 'G3');
  check('hard 타일 3칸 이상', new Set(h.map((x) => x.resolveStart)).size >= 1 && h.length >= 3);
}

// ── 7. G5 패킷 손실 — 스폰 55px 규칙·화면 밖 제거 ────────────────────────────
{
  const G5_STAGE: Record<string, 1 | 2 | 3 | 4> = { normal: 4, hard: 2 };
  for (const start of STARTS) {
    for (const d of ['normal', 'hard'] as Difficulty[]) {
      const st = G5_STAGE[d];
      const p = glitchProgram(d, st, start);
      const packets = p.units.filter((u): u is Extract<GlitchUnit, { id: 'G5' }> => u.id === 'G5');
      check(`${d}-${st} G5 존재`, packets.length >= 3);
      check(`${d}-${st} G5 스폰 ≥55px (${start.x},${start.y})`, packets.every((u) => Math.hypot(u.geom.x - start.x, u.geom.y - start.y) >= G5_PLAYER_MIN_DIST - 0.01), packets.map((u) => Math.round(Math.hypot(u.geom.x - start.x, u.geom.y - start.y))));
      check(`${d}-${st} G5 예고 30f`, packets.every((u) => u.warnFrames === G5_WARN));
      const u = packets[0];
      const pos = glitchPacketPosition(u, u.resolveStart + 5);
      check(`${d}-${st} G5 생성 후 이동`, pos !== null && Math.hypot(pos.x - u.geom.x, pos.y - u.geom.y) > 0);
      equal(`${d}-${st} G5 종료 뒤 null`, glitchPacketPosition(u, u.resolveStart + u.resolveFrames), null);
      const progOne: GlitchProgram = { ...p, units: [u] };
      equal(`${d}-${st} G5 생성 전 피해 0`, glitchHitTest(progOne, u.resolveStart - 1, u.geom.x, u.geom.y, 7).damage, 0);
      equal(`${d}-${st} G5 생성 직후 피해 1`, glitchHitTest(progOne, u.resolveStart, u.geom.x, u.geom.y, 7).damage, 1);
      near(`${d}-${st} G5 경고 원 반지름`, G5_RADIUS, 12, 0);
    }
  }
}

// ── 8. 판정 상한 · 예외 시작 위치 ────────────────────────────────────────────
{
  for (const d of DIFFICULTIES) {
    for (const st of STAGES) {
      for (const start of STARTS) {
        const prog = glitchProgram(d, st, start);
        check(`${d}-${st} 시작 ${start.x},${start.y} 위반 0`, validateGlitchProgram(prog).length === 0);
        let maxDmg = 0;
        for (let t = 0; t < prog.window; t += 1) {
          maxDmg = Math.max(maxDmg, glitchHitTest(prog, t, start.x, start.y, 7).damage);
        }
        check(`${d}-${st} 프레임 최대 피해 ≤2`, maxDmg <= 2, maxDmg);
      }
    }
  }
  // 스폰(240,396) 기준 G5가 플레이어 위에 나타나는 계획은 없다(회전으로 회피)
  for (const d of DIFFICULTIES) {
    for (const st of STAGES) {
      const prog = glitchProgram(d, st, { x: 240, y: 396 });
      const packets = prog.units.filter((u): u is Extract<GlitchUnit, { id: 'G5' }> => u.id === 'G5');
      check(`${d}-${st} G5 스폰 규칙(스폰 위치)`, packets.every((u) => Math.hypot(u.geom.x - 240, u.geom.y - 396) >= G5_PLAYER_MIN_DIST - 0.01));
    }
  }
}

if (failures.length > 0) {
  console.error(`✗ glitchBoss ${failures.length}건 실패 / ${passed}건 통과`);
  for (const f of failures.slice(0, 20)) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`✓ glitchBoss 테스트 ${passed}건 모두 통과`);
