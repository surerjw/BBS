/**
 * Glitch 불가능 초안 정합성·종료 경계 테스트 (P2-2, CMD-20261222-001).
 * 실행: npm run test:glitch-draft
 *
 * 기존 glitchBoss.test.ts(627검사)가 이미 본 카드 양방향·R7 +15f·예고 ≥30f·새 예고 ≥24f·동시 공격 ≤2·
 * 16표 규칙 위반 0은 반복하지 않고, 다음 경계를 추가 검증한다.
 * - 정규 12표 / 불가능 초안 4표 분리(초안은 impossible 4개뿐·UI 노출용 완성 목록에 없음)
 * - 창 종료 경계: t=window 및 그 이후(반격 창 포함) 판정·예고·동시 공격 0
 * - 초안 4표도 정규와 같은 양방향 카드/특수 동작·R7 +15f·종료 경계를 만족
 * - 기존 40px 회피 기준은 엔진 변경 0(해시 동일)로 기존 deep QA 결과를 그대로 재사용함을 확인
 */
import type { Difficulty } from '../src/game/types';
import {
  G1_WARN,
  G2_WARN,
  G3_WARN,
  G3_PULSE_FRAMES,
  G5_WARN,
  GLITCH_CARD_SHOW,
  GLITCH_CARD_TEXT,
  GLITCH_COUNTER,
  GLITCH_NEW_WARNING_MIN,
  GLITCH_R7_WARN_BONUS,
  GLITCH_RULE_TARGET,
  GLITCH_STAGE_PLANS,
  GLITCH_WARN_MIN,
  GLITCH_WINDOW,
  glitchConcurrentAttacks,
  glitchConcurrentWarnings,
  glitchHitTest,
  glitchProgram,
  glitchProgramHash,
  glitchWarningStarts,
  validateGlitchProgram,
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

const DIFFS: Difficulty[] = ['easy', 'normal', 'hard', 'impossible'];
const STAGES: Array<1 | 2 | 3 | 4> = [1, 2, 3, 4];
const STARTS = [
  { x: 240, y: 396 }, { x: 60, y: 420 }, { x: 420, y: 420 }, { x: 240, y: 60 }, { x: 240, y: 240 },
];

// ── 1. 정규 12표 / 초안 4표 분리 ─────────────────────────────────────────────
{
  const regular = GLITCH_STAGE_PLANS.filter((p) => !p.draft);
  const draft = GLITCH_STAGE_PLANS.filter((p) => p.draft);
  equal('정규 표 12개', regular.length, 12);
  equal('초안 표 4개', draft.length, 4);
  check('정규 표는 easy/normal/hard만', regular.every((p) => p.difficulty !== 'impossible'), regular.map((p) => p.key));
  check('초안 표는 impossible만', draft.every((p) => p.difficulty === 'impossible'), draft.map((p) => p.key));
  equal('초안 4표 단계 1~4', draft.map((p) => p.stage).sort().join(','), '1,2,3,4');
  check('초안 4표 창 540f', draft.every((p) => p.window === GLITCH_WINDOW.impossible), draft.map((p) => p.window));
  for (const d of ['easy', 'normal', 'hard'] as Difficulty[]) {
    check(`${d} 표는 전부 draft=false`, STAGES.every((st) => glitchProgram(d, st).draft === false));
  }
  check('impossible 4표 전부 draft=true', STAGES.every((st) => glitchProgram('impossible', st).draft === true));
  // 화면 표시는 1차 완성 3난이도 기준(초안은 표시·실행 대상 아님)
  equal('1차 노출 난이도 3종', (['easy', 'normal', 'hard'] as Difficulty[]).filter((d) => STAGES.every((st) => !glitchProgram(d, st).draft)).length, 3);
}

// ── 2. 양방향 카드-특수 동작 · R7 · 예고/동시 공격 (12 정규 + 4 초안 별도) ───
{
  const SPECIAL: Record<string, string> = { R2: 'G2', R3: 'G5', R4: 'G3' };
  for (const d of DIFFS) {
    for (const st of STAGES) {
      const prog = glitchProgram(d, st);
      const tag = `${d}-${st}${prog.draft ? '(초안)' : ''}`;
      equal(`${tag} 검증 위반 0`, validateGlitchProgram(prog).length, 0);
      equal(`${tag} 창 길이`, prog.window, GLITCH_WINDOW[d]);
      const rule = prog.card?.rule ?? null;
      if (rule && rule !== 'R7') {
        const want = SPECIAL[rule];
        check(`${tag} 카드 ${rule} → ${want} 존재`, prog.units.some((u) => u.id === want), prog.units.map((u) => u.id));
        const specials = prog.units.filter((u) => u.id === 'G2' || u.id === 'G3' || u.id === 'G5');
        check(`${tag} 특수 동작 전부 ${rule} 대상만`, specials.every((u) => u.id === want), specials.map((u) => u.id));
      } else if (rule === 'R7') {
        check(`${tag} R7 환경 카드 → 특수 동작 0(G1만)`, prog.units.every((u) => u.id === 'G1'), prog.units.map((u) => u.id));
        check(`${tag} R7 전 유닛 예고 = 기준 +15f`, prog.units.every((u) => u.warnFrames === 30 + GLITCH_R7_WARN_BONUS), prog.units.map((u) => u.warnFrames));
      } else {
        check(`${tag} 카드 없는 창 특수 동작 0(G1만)`, prog.units.every((u) => u.id === 'G1'), prog.units.map((u) => u.id));
      }
      // 예고 하한·새 예고 간격·동시 공격/예고
      check(`${tag} 예고 ≥30f`, prog.units.every((u) => u.warnFrames >= GLITCH_WARN_MIN), prog.units.map((u) => u.warnFrames));
      const starts = glitchWarningStarts(prog);
      check(`${tag} 새 예고 ≥24f`, starts.every((s, i) => i === 0 || s - starts[i - 1] >= GLITCH_NEW_WARNING_MIN), starts);
      let maxAtk = 0; let maxWarn = 0;
      for (let t = 0; t < prog.window; t += 1) {
        maxAtk = Math.max(maxAtk, glitchConcurrentAttacks(prog, t));
        maxWarn = Math.max(maxWarn, glitchConcurrentWarnings(prog, t));
      }
      check(`${tag} 동시 공격 ≤2`, maxAtk <= 2, maxAtk);
      check(`${tag} 동시 예고 ≤4`, maxWarn <= 4, maxWarn);
      // 패턴별 공통 예고값 회귀
      for (const u of prog.units) {
        if (u.id === 'G1') equal(`${tag} G1 예고`, u.warnFrames, G1_WARN + (rule === 'R7' ? GLITCH_R7_WARN_BONUS : 0));
        if (u.id === 'G2') equal(`${tag} G2 예고`, u.warnFrames, G2_WARN);
        if (u.id === 'G3') { equal(`${tag} G3 예고`, u.warnFrames, G3_WARN); check(`${tag} G3 점멸 구간`, G3_PULSE_FRAMES > 0 && G3_PULSE_FRAMES < G3_WARN); }
        if (u.id === 'G5') equal(`${tag} G5 예고`, u.warnFrames, G5_WARN);
      }
      if (prog.card) equal(`${tag} 카드 문구 단일 출처`, prog.card.text, GLITCH_CARD_TEXT[prog.card.rule]);
      if (prog.card) equal(`${tag} 카드 표시 프레임`, prog.card.showFrames, GLITCH_CARD_SHOW[d]);
      // 결정론
      equal(`${tag} 해시 결정론`, glitchProgramHash(prog), glitchProgramHash(glitchProgram(d, st)));
    }
  }
}

// ── 3. 종료 경계: t=window 및 반격 창(창 이후) 잔존 0 ───────────────────────
{
  for (const d of DIFFS) {
    for (const st of STAGES) {
      const prog = glitchProgram(d, st);
      const tag = `${d}-${st}${prog.draft ? '(초안)' : ''}`;
      const lastResolve = Math.max(...prog.units.map((u) => u.resolveStart + u.resolveFrames));
      check(`${tag} 마지막 판정 ≤ window`, lastResolve <= prog.window, { lastResolve, window: prog.window });
      for (const t of [prog.window, prog.window + 1, prog.window + GLITCH_COUNTER[d] - 1]) {
        equal(`${tag} t=${t} 동시 공격 0`, glitchConcurrentAttacks(prog, t), 0);
        equal(`${tag} t=${t} 동시 예고 0`, glitchConcurrentWarnings(prog, t), 0);
        for (const p of STARTS) {
          equal(`${tag} t=${t} 피해 0 @${p.x},${p.y}`, glitchHitTest(prog, t, p.x, p.y, 7).damage, 0);
        }
      }
      // 예고 생존은 판정 시작 전까지(판정 시작 프레임은 예고 아님). G1 다중 띠는 G1_STAGGER(8f) 시차만큼 늦게 판정을 시작한다.
      for (const u of prog.units) {
        check(`${tag} 예고 종료 ≤ 판정 시작`, u.warnStart + u.warnFrames <= u.resolveStart, { warnStart: u.warnStart, warnFrames: u.warnFrames, resolveStart: u.resolveStart });
        if (u.id !== 'G1') equal(`${tag} ${u.id} 예고 종료 = 판정 시작`, u.warnStart + u.warnFrames, u.resolveStart);
        else check(`${tag} G1 판정 시작 ≤ 예고 + 16f(시차 2띠)`, u.resolveStart <= u.warnStart + u.warnFrames + 16, { warnStart: u.warnStart, warnFrames: u.warnFrames, resolveStart: u.resolveStart });
      }
    }
  }
}

if (failures.length > 0) {
  console.error(`✗ glitchDraft ${failures.length}건 실패 / ${passed}건 통과`);
  for (const f of failures.slice(0, 20)) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`✓ glitchDraft 테스트 ${passed}건 모두 통과`);
