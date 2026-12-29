/**
 * CMD-20261225-048 — 기존 4보스 연습모드 UX 개선 1차 영구 회귀 테스트.
 * 실행: npm run test:practice-ux-cmd048
 *
 * 검증 계약
 *  A. PC-01: 4보스 × 4패턴 = 16개 회피 안내가 모두 존재·서로 다름·패턴별 실제 소스 사실과 맞음.
 *  B. PC-05/06/02 공용 문구: 강화형 적용 여부가 실제 엔진·프로그램 차이와 일치한다.
 *     - 크로노: hands/radial/hourglass는 normal≠hard, blades는 1단계 연습에서 동일(실측).
 *     - 기어 나이트: throw/slash만 강화 플래그가 작용, rotor/chain은 동일.
 *     - 보이드: 네 패턴 모두 강화 모디파이어가 적용(타이밍 포함).
 *     - 미러: 패턴·단계만 tier 적용, 무한 사이클·최종 폭주는 프로그램 동일, 반격 타이밍은 프로그램 미사용.
 *  C. 미러 선택값 우선순위(반격 > 폭주 > 사이클 > 단계 > 패턴)가 `mirrorPracticeKind`와 960조합 전부 일치하고
 *     화면 라벨·강화형 적용 표시가 실제 실행과 어긋나지 않는다.
 *  D. PC-02/06/08 문구: 실제 적용 기본형/강화형·기록 미저장·미적용 사실 표시, 크로노 연습 시작 문구,
 *     회피 안내가 인트로/전투 상태에 중복 표시되지 않음.
 *  E. 구조 가드: practiceUi는 전투 엔진을 런타임 import하지 않음(타이틀 청크 격리), 연습 선택 UI 44px·스크롤 초기화·
 *     고정 시작 바 포커스 여백·미러 옵션 전수 유지, 4보스 연습 상태 바는 isPractice 분기만 사용.
 */
import { readFileSync } from 'node:fs';
import {
  PRACTICE_PATTERNS,
  mirrorPracticeKindFrom,
  mirrorPracticeModeLabelFrom,
  practiceGuideText,
  practiceHeaderLabel,
  practiceIntroText,
  practicePatternLabel,
  practicePatternOption,
  practicePrimaryLabel,
  practiceTierApplies,
  practiceTierNote,
  practiceTierStatusLabel,
  type PracticeUiConfig,
  type PracticeTier,
} from '../src/game/practiceUi';
import { MIRROR_ATTACK_LABEL } from '../src/game/mirrorTitleMeta';
import { mirrorPracticeKind, mirrorPracticeProgramFor } from '../src/game/mirrorBattleFlow';
import { spawnAttack } from '../src/game/bullets';
import {
  createGearKnightState,
  startGearAttack,
  stepGearKnight,
  spawnThrowWave,
} from '../src/game/gearKnight';
import { createVoidEngine, startVoidPattern, stepVoid } from '../src/game/voidBoss';
import type { BossId } from '../src/game/types';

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

const BOSSES: BossId[] = ['chrono', 'gearknight', 'void', 'mirror'];
const PATTERN_KEYS: Record<BossId, string[]> = {
  chrono: ['hands', 'radial', 'hourglass', 'blades'],
  gearknight: ['throw', 'slash', 'rotor', 'chain'],
  void: ['collapse', 'flip', 'orbit', 'compress'],
  mirror: ['C1', 'G1', 'V1', 'M1'],
};
const LABELS: Record<BossId, string[]> = {
  chrono: ['시곗바늘', '방사형 탄막', '모래시계', '검격 레이저'],
  gearknight: ['기어 던지기', '검격', '회전기어', '기어 톱니'],
  void: ['특이점 붕괴', '중력 반전', '궤도 탄막', '공간 압축'],
  mirror: ['되감긴 시계', '되받은 검격', '되삼킨 특이점', '깨진 거울'],
};
const GUIDE_KEYWORDS: Record<BossId, string[][]> = {
  chrono: [
    ['양옆', '수평'],
    ['빈 각도', '거리'],
    ['되돌아', '세로'],
    ['경고선', '수직'],
  ],
  gearknight: [
    ['되돌아', '궤적'],
    ['경고선', '빈 공간'],
    ['통로', '안쪽'],
    ['순서', '탄환'],
  ],
  void: [
    ['대각선', '통로'],
    ['화살표', '반대'],
    ['궤도', '접선'],
    ['안전 영역', '중앙'],
  ],
  mirror: [
    ['분신', '시간차'],
    ['분신', '뒤따라'],
    ['분신', '통로'],
    ['반전', '예고'],
  ],
};

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── A. PC-01 회피 안내 16개 ──────────────────────────────────────────────────
{
  const guides = new Set<string>();
  for (const boss of BOSSES) {
    const options = PRACTICE_PATTERNS[boss];
    equal(`A ${boss} 패턴 4개`, options.length, 4);
    options.forEach((option, index) => {
      equal(`A ${boss}[${index}] 값`, option.value, PATTERN_KEYS[boss][index]);
      equal(`A ${boss}[${index}] 라벨`, option.label, LABELS[boss][index]);
      check(`A ${boss}[${index}] 설명 존재`, option.desc.length >= 5, option.desc);
      check(`A ${boss}[${index}] 안내 길이`, option.guide.length >= 25 && option.guide.length <= 110, option.guide.length);
      check(`A ${boss}[${index}] 안내≠설명`, option.guide !== option.desc);
      for (const keyword of GUIDE_KEYWORDS[boss][index]) {
        check(`A ${boss}/${option.value} 안내 키워드 '${keyword}'`, option.guide.includes(keyword), option.guide);
      }
      guides.add(option.guide);
      equal(`A ${boss}/${option.value} 조회 라벨`, practicePatternLabel(boss, option.value), option.label);
      equal(`A ${boss}/${option.value} 조회 안내`, practiceGuideText(boss, option.value), option.guide);
    });
  }
  equal('A 안내 16개 모두 서로 다름', guides.size, 16);
  equal('A 알 수 없는 패턴 라벨', practicePatternLabel('chrono', 'unknown'), '');
  equal('A 알 수 없는 패턴 안내', practiceGuideText('chrono', 'unknown'), '');
  equal('A 빈 패턴 조회', practicePatternOption('void', undefined), undefined);
}

// ── B. 강화형 적용 여부 — 실제 엔진·프로그램 차이 실측 ──────────────────────
{
  // 크로노: 1단계 고정 연습에서 normal vs hard (강화형) 450f 스폰 비교
  const chronoEqual: Record<string, boolean> = {};
  for (const kind of ['hands', 'radial', 'hourglass', 'blades'] as const) {
    const run = (difficulty: 'normal' | 'hard') => {
      Math.random = mulberry32(12345);
      const out: unknown[] = [];
      for (let tick = 0; tick < 450; tick += 1) {
        if (tick % 88 === 1) {
          out.push(spawnAttack(kind, tick, 240, 110, 240, 410, 1, tick / 450, difficulty));
        }
      }
      return JSON.stringify(out);
    };
    chronoEqual[kind] = run('normal') === run('hard');
  }
  equal('B 크로노 hands 강화 차이', chronoEqual.hands, false);
  equal('B 크로노 radial 강화 차이', chronoEqual.radial, false);
  equal('B 크로노 hourglass 강화 차이', chronoEqual.hourglass, false);
  equal('B 크로노 blades 1단계 강화 동일(미적용)', chronoEqual.blades, true);
  for (const pattern of PATTERN_KEYS.chrono) {
    const cfg: PracticeUiConfig = { bossId: 'chrono', pattern: pattern as never, tier: 'enhanced' };
    equal(`B 크로노 ${pattern} tier 적용 표시`, practiceTierApplies(cfg), !chronoEqual[pattern]);
  }

  // 기어 나이트: enhanced 플래그 false vs true 비교
  const gearEqual: Record<string, boolean> = {};
  for (const kind of ['throw', 'slash', 'rotor', 'chain'] as const) {
    const run = (enhanced: boolean) => {
      Math.random = mulberry32(999);
      const s = createGearKnightState();
      startGearAttack(s, kind, 'normal', 1, 240, enhanced, undefined, {});
      if (kind === 'throw') spawnThrowWave(s, 'normal', 1, 240, 110, 240, 380, enhanced, enhanced ? -0.22 : 0, {});
      const frames: string[] = [JSON.stringify({ rotors: s.rotors, thrown: s.thrown, slashes: s.slashes, chain: s.chainGears })];
      for (let i = 0; i < 120; i += 1) {
        stepGearKnight(s, 'normal');
        if (i % 10 === 0) frames.push(JSON.stringify({
          r: s.rotors.length, t: s.thrown.length,
          sl: s.slashes.map((x) => ({ w: x.width, o: x.orientation })), c: s.chainGears.length,
        }));
      }
      return frames.join('|');
    };
    gearEqual[kind] = run(false) === run(true);
  }
  equal('B 기어 throw 강화 차이', gearEqual.throw, false);
  equal('B 기어 slash 강화 차이', gearEqual.slash, false);
  equal('B 기어 rotor 강화 동일(미적용)', gearEqual.rotor, true);
  equal('B 기어 chain 강화 동일(미적용)', gearEqual.chain, true);
  for (const pattern of PATTERN_KEYS.gearknight) {
    const cfg: PracticeUiConfig = { bossId: 'gearknight', pattern: pattern as never, tier: 'enhanced' };
    equal(`B 기어 ${pattern} tier 적용 표시`, practiceTierApplies(cfg), !gearEqual[pattern]);
  }

  // 보이드: mods {} vs 강화 mods — 네 패턴 모두 차이
  const voidEqual: Record<string, boolean> = {};
  for (const pattern of ['collapse', 'flip', 'orbit', 'compress'] as const) {
    const run = (mods: Record<string, number>) => {
      Math.random = mulberry32(777);
      const engine = createVoidEngine();
      const ev = startVoidPattern(engine, pattern, 'normal', 1, { x: 240, y: 380 }, mods);
      const frames: string[] = [JSON.stringify({ ev, timers: { ...engine.timers } })];
      for (let i = 0; i < 460; i += 1) {
        stepVoid(engine, 'normal', { x: 240, y: 380 }, mods);
        if (i < 30 || i % 20 === 0) {
          frames.push(JSON.stringify({ timers: { ...engine.timers }, bullets: engine.bullets.length, compress: engine.compress.phase }));
        }
      }
      return frames.join('|');
    };
    voidEqual[pattern] = run({}) === run({ bulletBonus: 4, speedScale: 1.06, cadenceScale: 0.88 });
  }
  for (const pattern of PATTERN_KEYS.void) {
    const cfg: PracticeUiConfig = { bossId: 'void', pattern: pattern as never, tier: 'enhanced' };
    if (pattern === 'compress') {
      // CMD-20261225-051 P3 정정(근거: docs/PRACTICE_MODE_UX_PHASE2_CMD051_20261229.md §P3):
      // 위 460f 비교는 시작 직후 내부 쿨다운 타이머 값(기본 420 / 강화 370)만 다르다.
      // 실제 재발동은 phase=idle 게이트로 450f로 같고 깊이·중력·판정도 동일 — 따라서 tier 미적용이 정답이다.
      equal('B 보이드 compress tier 적용 표시(CMD-051 정정)', practiceTierApplies(cfg), false);
      continue;
    }
    equal(`B 보이드 ${pattern} 강화 차이`, voidEqual[pattern], false);
    equal(`B 보이드 ${pattern} tier 적용 표시`, practiceTierApplies(cfg), true);
  }

  // 미러: 프로그램 JSON 비교
  const mirrorProgramDiff = (cfg: PracticeUiConfig) => {
    const base = { pattern: cfg.pattern as never, stage: cfg.mirrorStage as never, cycle: cfg.mirrorCycle, counterOnly: cfg.mirrorCounterOnly, rampage: cfg.mirrorRampage };
    const a = JSON.stringify(mirrorPracticeProgramFor({ ...base, tier: 'basic' }, { x: 240, y: 380 }));
    const b = JSON.stringify(mirrorPracticeProgramFor({ ...base, tier: 'enhanced' }, { x: 240, y: 380 }));
    return a !== b;
  };
  for (const pattern of PATTERN_KEYS.mirror) {
    const cfg: PracticeUiConfig = { bossId: 'mirror', pattern: pattern as never, tier: 'enhanced' };
    equal(`B 미러 패턴 ${pattern} 강화 차이`, mirrorProgramDiff(cfg), true);
    equal(`B 미러 패턴 ${pattern} tier 적용 표시`, practiceTierApplies(cfg), true);
  }
  for (const stage of [1, 2, 3, 4] as const) {
    const cfg: PracticeUiConfig = { bossId: 'mirror', pattern: 'C1', tier: 'enhanced', mirrorStage: stage };
    equal(`B 미러 ${stage}단계 강화 차이`, mirrorProgramDiff(cfg), true);
    equal(`B 미러 ${stage}단계 tier 적용 표시`, practiceTierApplies(cfg), true);
  }
  for (const cycle of [1, 4, 6, 8, 10]) {
    const cfg: PracticeUiConfig = { bossId: 'mirror', pattern: 'C1', tier: 'enhanced', mirrorCycle: cycle };
    equal(`B 미러 무한 ${cycle}사이클 강화 동일`, mirrorProgramDiff(cfg), false);
    equal(`B 미러 무한 ${cycle}사이클 tier 미적용`, practiceTierApplies(cfg), false);
  }
  {
    const rampageCfg: PracticeUiConfig = { bossId: 'mirror', pattern: 'C1', tier: 'enhanced', mirrorRampage: true };
    equal('B 미러 최종 폭주 강화 동일', mirrorProgramDiff(rampageCfg), false);
    equal('B 미러 최종 폭주 tier 미적용', practiceTierApplies(rampageCfg), false);
    const counterCfg: PracticeUiConfig = { bossId: 'mirror', pattern: 'C1', tier: 'enhanced', mirrorCounterOnly: true };
    equal('B 미러 반격 타이밍 tier 미적용', practiceTierApplies(counterCfg), false);
    check('B 미러 반격 타이밍은 program.window 450 고정', mirrorPracticeProgramFor({ pattern: 'C1', tier: 'enhanced', counterOnly: true }, { x: 240, y: 380 }).window === 450);
  }
}

// ── C. 미러 선택값 우선순위 — 화면 표시 = 실제 실행 ─────────────────────────
{
  const stages = [0, 1, 2, 3, 4] as const;
  const cycles = [0, 1, 4, 6, 8, 10] as const;
  let mismatches = 0;
  for (const pattern of PATTERN_KEYS.mirror as ('C1' | 'G1' | 'V1' | 'M1')[]) {
    for (const tier of ['basic', 'enhanced'] as PracticeTier[]) {
      for (const stage of stages) {
        for (const cycle of cycles) {
          for (const counterOnly of [false, true]) {
            for (const rampage of [false, true]) {
              const cfg: PracticeUiConfig = {
                bossId: 'mirror',
                pattern,
                tier,
                mirrorStage: stage !== 0 ? stage : undefined,
                mirrorCycle: cycle !== 0 ? cycle : undefined,
                mirrorCounterOnly: counterOnly || undefined,
                mirrorRampage: rampage || undefined,
              };
              const flowKind = mirrorPracticeKind({
                pattern, tier,
                stage: stage !== 0 ? stage as 1 | 2 | 3 | 4 : undefined,
                cycle: cycle !== 0 ? cycle : undefined,
                counterOnly: counterOnly || undefined,
                rampage: rampage || undefined,
              });
              const uiKind = mirrorPracticeKindFrom(cfg);
              if (uiKind !== flowKind) mismatches += 1;
              const expectedLabel = flowKind === 'counter' ? '반격 타이밍'
                : flowKind === 'rampage' ? '최종 폭주'
                  : flowKind === 'cycle' ? `무한 ${cycle}사이클`
                    : flowKind === 'stage' ? `${stage}단계`
                      : MIRROR_ATTACK_LABEL[pattern].name;
              const labelOk = practicePrimaryLabel(cfg) === expectedLabel && mirrorPracticeModeLabelFrom(cfg) === expectedLabel;
              const tierApplies = flowKind === 'pattern' || flowKind === 'stage';
              const statusExpected = tierApplies
                ? (tier === 'enhanced' ? '강화형' : '기본형')
                : (tier === 'enhanced' ? '강화형 미적용(기본형과 동일)' : '기본형(강화형과 동일)');
              const statusOk = practiceTierStatusLabel(cfg) === statusExpected;
              if (!labelOk || !statusOk) mismatches += 1;
            }
          }
        }
      }
    }
  }
  equal('C 미러 960조합 화면 표시 = 실행 우선순위', mismatches, 0);
  // 대표 충돌 조합(기존 선택값 경합 — 별도 결함 보고 대상, 동작은 바꾸지 않음):
  // 반격 타이밍을 켠 뒤 2단계를 누르면 값은 둘 다 남지만 실행/표시는 반격 타이밍이 우선한다.
  const conflict: PracticeUiConfig = { bossId: 'mirror', pattern: 'C1', tier: 'basic', mirrorStage: 2, mirrorCounterOnly: true };
  equal('C 경합 조합 실행 우선순위(반격)', mirrorPracticeKindFrom(conflict), 'counter');
  equal('C 경합 조합 화면 라벨(반격)', practicePrimaryLabel(conflict), '반격 타이밍');
  const conflict2: PracticeUiConfig = { bossId: 'mirror', pattern: 'C1', tier: 'basic', mirrorCycle: 4, mirrorRampage: true };
  equal('C 경합 조합 실행 우선순위(폭주)', mirrorPracticeKindFrom(conflict2), 'rampage');
  equal('C 경합 조합 화면 라벨(폭주)', practicePrimaryLabel(conflict2), '최종 폭주');
}

// ── D. PC-02·PC-06·PC-08 문구 계약 ───────────────────────────────────────────
{
  for (const boss of BOSSES) {
    for (const pattern of PATTERN_KEYS[boss]) {
      for (const tier of ['basic', 'enhanced'] as PracticeTier[]) {
        const cfg: PracticeUiConfig = { bossId: boss, pattern: pattern as never, tier };
        const label = practicePatternLabel(boss, pattern);
        const applies = practiceTierApplies(cfg);
        equal(`D ${boss}/${pattern}/${tier} 헤더`, practiceHeaderLabel(cfg), `연습 · ${label}`);
        const status = practiceTierStatusLabel(cfg);
        if (applies) {
          equal(`D ${boss}/${pattern}/${tier} 상태 라벨`, status, tier === 'enhanced' ? '강화형' : '기본형');
        } else {
          check(`D ${boss}/${pattern}/${tier} 상태 미적용 표기`, status.includes('동일') && (tier === 'enhanced' ? status.includes('미적용') : true), status);
        }
        const intro = practiceIntroText(cfg);
        check(`D ${boss}/${pattern}/${tier} 인트로 라벨 포함`, intro.includes(label), intro);
        check(`D ${boss}/${pattern}/${tier} 인트로 기록 미저장 문구(미러/비미러)`, boss === 'mirror' ? intro.includes('기록·업적·통계에 반영되지 않습니다') : intro.includes('반복합니다'), intro);
        if (applies) {
          check(`D ${boss}/${pattern}/${tier} 인트로 실제 tier 표기`, intro.includes(tier === 'enhanced' ? '강화형' : '기본형'), intro);
          if (tier === 'enhanced') check(`D ${boss}/${pattern} 인트로 오표기 없음`, !intro.includes('차이가 없습니다'), intro);
        } else {
          check(`D ${boss}/${pattern}/${tier} 인트로 미적용 사실`, intro.includes('차이가 없습니다') || intro.includes('미적용(기본형과 동일)'), intro);
          if (tier === 'enhanced') check(`D ${boss}/${pattern} 미적용 강화형 강조 없음`, !intro.includes(`${label} 강화형`), intro);
        }
        const note = practiceTierNote(cfg);
        check(`D ${boss}/${pattern} 강화 안내 존재`, note.length >= 15, note);
        if (!applies) check(`D ${boss}/${pattern} 강화 안내 차이 없음`, note.includes('차이가 없습니다'), note);
        // 회피 안내는 인트로·상태 문구에 중복 표시하지 않는다.
        const guide = practiceGuideText(boss, pattern);
        check(`D ${boss}/${pattern} 회피 안내 인트로 중복 0`, !intro.includes(guide) && intro !== guide);
      }
    }
  }
  check('D 기어 throw 강화 안내', practiceTierNote({ bossId: 'gearknight', pattern: 'throw', tier: 'basic' }).includes('0.8초'));
  check('D 기어 slash 강화 안내', practiceTierNote({ bossId: 'gearknight', pattern: 'slash', tier: 'basic' }).includes('3연격'));
  check('D 보이드 강화 수치 안내', (() => {
    const n = practiceTierNote({ bossId: 'void', pattern: 'collapse', tier: 'basic' });
    return n.includes('+4') && n.includes('1.06') && n.includes('0.88');
  })());
  check('D 크로노 blades 강화 안내', practiceTierNote({ bossId: 'chrono', pattern: 'blades', tier: 'basic' }).includes('차이가 없습니다'));
  check('D 미러 패턴 강화 안내', (() => {
    const n = practiceTierNote({ bossId: 'mirror', pattern: 'C1', tier: 'basic' });
    return n.includes('분신 2') && n.includes('30f') && n.includes('적용되지 않습니다');
  })());
  check('D 미러 단계 강화 안내', practiceTierNote({ bossId: 'mirror', pattern: 'C1', tier: 'basic', mirrorStage: 2 }).includes('어려움 난이도 수치'));
  for (const extra of [{ mirrorCycle: 4 }, { mirrorCounterOnly: true }, { mirrorRampage: true }]) {
    const n = practiceTierNote({ bossId: 'mirror', pattern: 'C1', tier: 'basic', ...extra });
    check(`D 미러 ${Object.keys(extra)[0]} 강화 미적용 안내`, n.includes('적용되지 않습니다'), n);
  }
  // 미러 인트로는 공용 문구 계약(기록 미저장·조작 안내)을 유지한다.
  const mirrorIntro = practiceIntroText({ bossId: 'mirror', pattern: 'C1', tier: 'basic' });
  check('D 미러 인트로 조작 안내', mirrorIntro.includes('패턴 다시·일시정지·+1f(프레임 관찰)'));
}

// ── E. 구조 가드 ────────────────────────────────────────────────────────────
{
  const title = readFileSync('src/components/TitleScreen.tsx', 'utf8');
  const bossBattle = readFileSync('src/components/BossBattle.tsx', 'utf8');
  const gearBattle = readFileSync('src/components/GearKnightBattle.tsx', 'utf8');
  const voidBattle = readFileSync('src/components/VoidBattle.tsx', 'utf8');
  const mirrorBattle = readFileSync('src/components/MirrorBattle.tsx', 'utf8');
  const practiceUiSource = readFileSync('src/game/practiceUi.ts', 'utf8');

  // 타이틀 번들 격리 — practiceUi는 타입만 전투 모듈에서 가져오고 런타임 의존은 mirrorTitleMeta뿐.
  check('E practiceUi 전투 엔진 런타임 import 0',
    !/^import\s+(?!type\b)[^\n]*from\s+['"]\.\/(?:mirrorBoss|mirrorBattleFlow|gearKnight|voidBoss|bullets)['"]/m.test(practiceUiSource),
    practiceUiSource.slice(0, 600));
  check('E practiceUi 가벼운 메타 import', practiceUiSource.includes("from './mirrorTitleMeta'"));

  // PC-05 레이아웃 가드
  check('E 스크롤 초기화 effect', /if \(showPracticeSelect \|\| showBossSelect\) window\.scrollTo\(0, 0\)/.test(title));
  check('E 하단 시작 바 sticky', title.includes('sticky bottom-0'));
  check('E 포커스 가림 방지 scroll-margin', title.includes('[&_button]:scroll-mb-[13rem]') && title.includes('[&_summary]:scroll-mb-[13rem]'));
  check('E 포커스 시 시작 바 위로 보정', title.includes('keepFocusAboveStartBar') && title.includes('data-practice-start-bar'));
  check('E 뒤로가기 줄바꿈 방지', title.includes('whitespace-nowrap rounded-lg border border-slate-700'));
  check('E 보스 선택 aria-pressed', title.includes('aria-pressed={selectedPracticeBoss === id}'));
  check('E 패턴 선택 aria-pressed', title.includes('aria-pressed={selectedPracticePattern === value}'));
  check('E 미러 옵션 aria-pressed', (title.match(/aria-pressed=\{mirror/g) ?? []).length >= 4);
  check('E 미러 옵션 details', title.includes('추가 연습 옵션 · 미러') && title.includes('<details'));
  for (const option of ['패턴만', '${stage}단계', '없음', '${cycle}사이클', '반격 타이밍만 연습', '최종 폭주 연습', '[0, 1, 2, 3, 4]', '[0, 1, 4, 6, 8, 10]']) {
    check(`E 미러 옵션 유지 '${option}'`, title.includes(option));
  }
  // 미러 옵션 버튼 min-h 44px (기존 26px py-1 제거) — details 블록 안에만 한정해 확인
  const mirrorDetails = title.slice(title.indexOf('<details'), title.indexOf('</details>'));
  check('E 미러 details 존재', mirrorDetails.length > 0 && mirrorDetails.includes('반격 타이밍만 연습'));
  check('E 미러 26px 버튼 제거', !mirrorDetails.includes('px-2.5 py-1') && (mirrorDetails.match(/min-h-\[44px\]/g) ?? []).length >= 5);
  check('E 연습 선택 모든 버튼 44px 이상', (title.match(/min-h-\[(44|48|56)px\]/g) ?? []).length >= 10);
  check('E 선택한 패턴 안내 1회만 표시', (title.match(/practiceGuideText\(/g) ?? []).length === 1 && (title.match(/aria-live="polite"/g) ?? []).length === 1);
  check('E 강화 안내 1회만 표시', (title.match(/practiceTierNote\(/g) ?? []).length === 1);

  // PC-02 연습 상태 바 — 4보스 모두 연습 분기에서만 렌더
  for (const [name, src] of [['BossBattle', bossBattle], ['GearKnightBattle', gearBattle], ['VoidBattle', voidBattle], ['MirrorBattle', mirrorBattle]] as const) {
    equal(`E ${name} 연습 상태 바 1개`, (src.match(/aria-label="연습 상태"/g) ?? []).length, 1);
    check(`E ${name} 상태 바 isPractice 분기`, src.includes('isPractice && practiceUi && ('));
    check(`E ${name} 상태 바 기록 미저장`, /기록 미저장<\/span>/.test(src));
    check(`E ${name} 공용 tier 상태 사용`, src.includes('practiceTierStatusLabel(practiceUi)'));
    check(`E ${name} 공용 인트로 사용`, src.includes('practiceIntroText(practiceUi)'));
  }
  check('E 크로노 연습 시작 버튼 분기', bossBattle.includes("{isPractice ? '연습 시작' : '전투 시작'}"));
  // 일반·불가능·무한 HUD 문구 보존
  for (const token of ['infiniteStageLabel', "mode === 'endless' && (", 'CYCLE {progress.cycle}', '최고 대비']) {
    check(`E 크로노 비연습 HUD 보존 '${token}'`, bossBattle.includes(token));
  }
  for (const token of ["isPlaytest\n    ? `[TEST] 사이클 ${cycle} · ${stageNo}단계`", "mode === 'impossible'\n          ? (rampageOn ? '최종 폭주' : `${stageNo}단계 · 불가능`)", 'CYCLE {cycle}', '최고 대비']) {
    check(`E 기어 비연습 HUD 보존`, gearBattle.includes(token));
  }
  for (const token of ["isPlaytestVoid\n    ? '[TEST] 최종 폭주'", "mode === 'impossible'\n          ? (rampageOn ? '최종 폭주' : `${stageNo}단계 · 불가능`)", 'CYCLE {cycle}', '최고 대비']) {
    check(`E 보이드 비연습 HUD 보존`, voidBattle.includes(token));
  }
  for (const token of ["? `연습 · ${practiceLabel}`\n    : isEndless\n      ? `사이클 ${flow.cycle} · ${flow.stage}단계`", "'최종 폭주 · 불가능'", 'CYCLE {flow.cycle}', '최고 대비']) {
    check(`E 미러 비연습 HUD 보존`, mirrorBattle.includes(token));
  }
  // 미러 기존 연습 조작 유지(PC-03 범위 아님 — 변경 0)
  for (const token of ['패턴 다시', '일시정지', '+1f', '프레임 {stateRef.current.clock}/{stateRef.current.program.window}', '연습 · 기록 미저장']) {
    check(`E 미러 기존 연습 조작 보존 '${token}'`, mirrorBattle.includes(token));
  }
}

if (failures.length > 0) {
  console.error(failures.join('\n'));
  console.error(`✗ practiceUxCmd048 테스트 실패 ${failures.length}건 / 통과 ${passed}건`);
  process.exit(1);
}
console.log(`✓ practiceUxCmd048 테스트 ${passed}건 모두 통과`);
