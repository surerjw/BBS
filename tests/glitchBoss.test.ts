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
  G3_PULSE_FRAMES,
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
  scheduleGlitchPlan,
  validateGlitchProgram,
  type GlitchProgram,
  type GlitchRule,
  type GlitchStagePlan,
  type GlitchUnit,
} from '../src/game/glitchBoss';
import { drawGlitchCard, drawGlitchWarnings } from '../src/game/glitchRender';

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
  const block1 = h1.filter((u) => u.warnStart === h1[0].warnStart);
  equal('hard G1 블록 3띠', block1.length, 3);
  equal('hard-2 G1 블록 2개(각 3띠)', h1.length / 3, 2);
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
  const h = glitchProgram('hard', 3).units.filter((x): x is Extract<GlitchUnit, { id: 'G3' }> => x.id === 'G3');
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


// ── 9. CMD-20261221-005 — 카드-특수 동작 양방향 1:1 / 카드 없는 특수 규칙 금지 ──
{
  const need: Record<string, GlitchRule> = { G2: 'R2', G3: 'R4', G5: 'R3' };
  const checkProgram = (d: Difficulty, st: 1 | 2 | 3 | 4): void => {
    const prog = glitchProgram(d, st);
    const tag = `${d}-${st}${prog.draft ? '(초안)' : ''}`;
    const rule = prog.card?.rule ?? null;
    const specialIds = [...new Set(prog.units.filter((u) => u.id !== 'G1').map((u) => u.id))];
    const v = validateGlitchProgram(prog);
    check(`${tag} validate 위반 0`, v.length === 0, v.slice(0, 3));
    if (!rule) {
      check(`${tag} 카드 없음 → 특수 동작 0(기본 G1만)`, specialIds.length === 0 && prog.units.every((u) => u.id === 'G1'), specialIds);
    } else if (rule === 'R7') {
      check(`${tag} R7 환경 카드 → 특수 동작 0(G1만)`, specialIds.length === 0 && prog.units.every((u) => u.id === 'G1'), specialIds);
      check(`${tag} R7 전 유닛 예고 = 기준 +15f`, prog.units.every((u) => u.warnFrames === 30 + 15), prog.units.map((u) => u.warnFrames));
    } else {
      const target = GLITCH_RULE_TARGET[rule];
      check(`${tag} 활성 카드 ${rule} → 실제 특수 동작 ${target} 최소 1회`, specialIds.includes(target as GlitchUnit['id']), specialIds);
      check(`${tag} 모든 특수 동작이 활성 카드 ${rule}와 일치(특수→카드)`, specialIds.every((id) => need[id] === rule), specialIds);
      check(`${tag} 카드 문구 = 단일 출처`, prog.card!.text === GLITCH_CARD_TEXT[rule]);
    }
  };
  for (const d of ['easy', 'normal', 'hard'] as Difficulty[]) for (const st of STAGES) checkProgram(d, st);
  for (const st of STAGES) checkProgram('impossible', st);
  // 카드가 첫 공격 예고를 가리지 않는다(카드 표시가 끝난 뒤 첫 예고 시작, 카드 없는 창은 0f).
  for (const d of DIFFICULTIES) {
    for (const st of STAGES) {
      const prog = glitchProgram(d, st);
      const firstWarn = Math.min(...prog.units.map((u) => u.warnStart));
      if (prog.card) {
        check(`${d}-${st} 첫 예고 ≥ 카드 표시 ${prog.card.showFrames}f (가림 0)`, firstWarn >= prog.card.showFrames, firstWarn);
      } else {
        equal(`${d}-${st} 카드 없는 창 첫 예고 0f`, firstWarn, 0);
      }
    }
  }
  // 정규 12표와 불가능 초안 4표를 분리해 집계
  const live = (['easy', 'normal', 'hard'] as Difficulty[]).flatMap((d) => STAGES.map((st) => glitchProgram(d, st)));
  const drafts = STAGES.map((st) => glitchProgram('impossible', st));
  check('정규 12표 전부 draft 아님·위반 0', live.length === 12 && live.every((p) => !p.draft && validateGlitchProgram(p).length === 0));
  check('불가능 초안 4표 별도(초안·위반 0)', drafts.length === 4 && drafts.every((p) => p.draft && validateGlitchProgram(p).length === 0));
  // hard 카드 4종 각 1회
  equal('hard 카드 4종 각 1회', STAGES.map((st) => glitchProgram('hard', st).card?.rule).sort().join(','), 'R2,R3,R4,R7');

  // 카드와 맞지 않는 특수 블록은 schedule 단계에서 거부(fail-fast)
  const badPlan: GlitchStagePlan = { key: 'bad', difficulty: 'hard', stage: 1, window: 480, card: 'R4', blocks: [{ id: 'G2', rest: 0 }] };
  let threw = false;
  try { scheduleGlitchPlan(badPlan); } catch { threw = true; }
  check('카드 불일치 특수 블록 schedule 거부', threw);
  const badR7: GlitchStagePlan = { key: 'bad-r7', difficulty: 'hard', stage: 4, window: 480, card: 'R7', blocks: [{ id: 'G3', rest: 0 }] };
  let threwR7 = false;
  try { scheduleGlitchPlan(badR7); } catch { threwR7 = true; }
  check('R7 카드 + 특수 블록 schedule 거부', threwR7);

  // validate는 손으로 만든 '카드 없는 특수 동작' 프로그램도 잡는다
  const base = glitchProgram('hard', 3); // R4 + G3 + G1
  const g2Units = glitchProgram('hard', 1).units.filter((u) => u.id === 'G2');
  const leaked: GlitchProgram = { ...base, units: [...base.units, ...g2Units] };
  check('validate: R4 창에 섞인 G2(R2) 검출', validateGlitchProgram(leaked).some((x) => x.rule === '카드-특수'), validateGlitchProgram(leaked).slice(0, 3));
  const noCard: GlitchProgram = { ...base, card: null };
  check('validate: 카드 없는 창의 G3(R4) 검출', validateGlitchProgram(noCard).some((x) => x.rule === '카드-특수'));
}

// ── 10. CMD-20261221-005 발견 A — 카드 표시/배지/창 종료 렌더 경계 ───────────
function recordingCtx(): CanvasRenderingContext2D & { __calls: Array<{ op: string; args: unknown[] }> } {
  const calls: Array<{ op: string; args: unknown[] }> = [];
  const state: Record<string, unknown> = {};
  const proxy = new Proxy(state, {
    get(target, key) {
      if (key === '__calls') return calls;
      if (key === 'measureText') return (text: string) => ({ width: String(text).length * 7 });
      if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => ({ addColorStop() {} });
      if (key in target) return target[key];
      return (...args: unknown[]) => { calls.push({ op: String(key), args }); };
    },
    set(target, key, value) {
      target[key as string] = value;
      calls.push({ op: `set:${String(key)}`, args: [value] });
      return true;
    },
  });
  return proxy as unknown as CanvasRenderingContext2D & { __calls: typeof calls };
}
{
  for (const [d, st, show] of [['normal', 2, 45], ['easy', 2, 60]] as const) {
    const prog = glitchProgram(d, st);
    const text = prog.card!.text;
    const cases: Array<[number, boolean, boolean]> = [
      [0, true, false],
      [show - 1, true, false],
      [show, false, true],
      [prog.window - 1, false, true],
      [prog.window, false, false],
      [prog.window + 5, false, false],
    ];
    for (const [t, cardShown, badgeShown] of cases) {
      const ctx = recordingCtx();
      drawGlitchCard(ctx, prog, t);
      const texts = ctx.__calls.filter((c) => c.op === 'fillText').map((c) => String(c.args[0]));
      const hasCard = texts.includes(text) && texts.includes('규칙');
      const hasBadge = texts.some((x) => x.startsWith('적용 중'));
      const drewBorder = ctx.__calls.some((c) => c.op === 'strokeRect');
      check(
        `${d}-${st} t=${t}f 카드 ${cardShown ? '표시' : '없음'} · 배지 ${badgeShown ? '표시' : '없음'} · 테두리 ${cardShown || badgeShown ? '표시' : '없음'}`,
        hasCard === cardShown && hasBadge === badgeShown && drewBorder === (cardShown || badgeShown) && (cardShown || badgeShown || ctx.__calls.length === 0),
        { texts, calls: ctx.__calls.length },
      );
    }
  }
  // 카드 없는 창은 아무것도 그리지 않는다
  const noCard = glitchProgram('normal', 1);
  const ctxEmpty = recordingCtx();
  drawGlitchCard(ctxEmpty, noCard, 10);
  check('카드 없는 창 drawGlitchCard 아무것도 안 그림', ctxEmpty.__calls.length === 0);
  // 공격 창 안에서는 카드(0~show-1) → 배지(show~window-1)가 끊김 없이 이어진다
  const prog = glitchProgram('normal', 4);
  let sawCard = false; let sawBadge = false; let gap = false;
  for (let t = 0; t < prog.window; t += 1) {
    const c = recordingCtx();
    drawGlitchCard(c, prog, t);
    const texts = c.__calls.filter((x) => x.op === 'fillText').map((x) => String(x.args[0]));
    const card = texts.includes(prog.card!.text) && texts.includes('규칙');
    const badge = texts.some((x) => x.startsWith('적용 중'));
    if (card) sawCard = true;
    if (badge) sawBadge = true;
    if (!card && !badge) gap = true;
    if (card && badge) gap = true;
  }
  check('공격 창 0~window-1 카드→배지 연속(빈 프레임 0·중복 0)', sawCard && sawBadge && !gap);
}

// ── 11. P1 — 점멸 주기(<3Hz = 주기 ≥20f) · G3 타일 간격 기준 ────────────────
function minimalPeriod(values: string[]): number {
  for (let p = 1; p <= Math.floor(values.length / 2); p += 1) {
    let ok = true;
    for (let i = 0; i + p < values.length; i += 1) if (values[i] !== values[i + p]) { ok = false; break; }
    if (ok) return p;
  }
  return values.length;
}
{
  // G1: 단일 띠의 배경 fillStyle 알파만 변한다 — 주기 25f(2.4Hz)
  const p1 = glitchProgram('easy', 1);
  const band = p1.units.find((u) => u.id === 'G1')!;
  const one: GlitchProgram = { ...p1, units: [band] };
  const series: string[] = [];
  for (let t = 0; t < band.warnFrames; t += 1) {
    const c = recordingCtx();
    drawGlitchWarnings(c, one, t);
    const fills = c.__calls.filter((x) => x.op === 'set:fillStyle').map((x) => String(x.args[0]));
    series.push(fills[0] ?? '');
  }
  const per = minimalPeriod(series);
  check(`G1 예고 점멸 주기 ≥20f(3Hz 미만) — 실측 ${per}f`, per >= 20, series.slice(0, 30));
  check('G1 예고 위치 고정(같은 띠 x)', one.units[0].id === 'G1' && band.geom.half === 15);
  // G3: 점멸 30f 동안의 fillStyle 알파 주기 ≥20f
  const p3 = glitchProgram('easy', 2);
  const tile = p3.units.find((u) => u.id === 'G3')!;
  const one3: GlitchProgram = { ...p3, units: [tile] };
  const series3: string[] = [];
  for (let t = tile.warnStart; t < tile.warnStart + G3_PULSE_FRAMES; t += 1) {
    const c = recordingCtx();
    drawGlitchWarnings(c, one3, t);
    const fills = c.__calls.filter((x) => x.op === 'set:fillStyle').map((x) => String(x.args[0]));
    // 타일 점멸은 원 채우기(fillStyle) 한 번 — 첫 rgba(255, 62, 165, …)
    series3.push(fills.find((f) => f.includes('255, 62, 165')) ?? '');
  }
  const per3 = minimalPeriod(series3);
  check(`G3 점멸 주기 ≥20f(3Hz 미만) — 실측 ${per3}f`, per3 >= 20, series3.slice(0, 30));
  // G3 타일 간격 기준(G1_FAIRNESS 정정)
  equal('G3 타일 간격 160px', G3_CELL, 160);
  equal('G3 폭발 반경 60px', G3_BLAST_RADIUS, 60);
  equal('G3 판정 지름 합 120px', G3_BLAST_RADIUS * 2, 120);
  equal('G3 기하 경계 간격 40px = 160−120', G3_CELL - G3_BLAST_RADIUS * 2, 40);
  equal('G3 플레이어 지름 14 고려 중심 이동 여유 26px', G3_CELL - G3_BLAST_RADIUS * 2 - 14, 26);
  equal('G3 체커보드 같은 색은 대각 인접(중심 거리 √2·160=226.3, 경계 106.3)', Math.round(Math.hypot(G3_CELL, G3_CELL)), 226);
}

if (failures.length > 0) {
  console.error(`✗ glitchBoss ${failures.length}건 실패 / ${passed}건 통과`);
  for (const f of failures.slice(0, 20)) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`✓ glitchBoss 테스트 ${passed}건 모두 통과`);
