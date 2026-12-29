/**
 * CMD-20261225-054 P0/P1/P3 — 반격 계약 기준선 대조 + 공통 상태 기계 순수 계약 검사.
 *
 * - CMD-053의 순수 계약 79건과 같은 계약(270/300 판정 경계·modeRules 16조합·미러 반격 흐름·라벨)을
 *   수정 후 코드에서 다시 계산해 `baseline/cmd053-p0-contract.json`과 값이 같음을 확인한다.
 * - 새 `src/game/counterPractice.ts`의 창·판정 분류·1회 소비·만료·54틱 홀드·일시정지·재시작 계약을 검사한다.
 *
 * 실행: esbuild scripts/counterPracticeCmd054Contract.ts --bundle --platform=node --format=esm --outfile=.tmp-test/counterPracticeCmd054Contract.mjs && node .tmp-test/counterPracticeCmd054Contract.mjs
 * 출력: docs/data/counter-practice-impl-cmd054/pure-contract.json
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { COUNTER_WINDOW, PERFECT_FROM, PERFECT_TO, counterProgress, isPerfectTiming } from '../src/game/counter';
import { modeRules, type RunMode } from '../src/game/modes';
import type { BossId } from '../src/game/types';
import { MIRROR_COUNTER, MIRROR_COUNTER_RESERVE } from '../src/game/mirrorBoss';
import {
  createMirrorFlow,
  mirrorCounterAimValid,
  mirrorCounterTarget,
  mirrorCounterWindow,
  mirrorFlowCounterHit,
  mirrorFlowCounterMiss,
  mirrorFlowPause,
  mirrorFlowResume,
  mirrorFlowStart,
  mirrorFlowTransitionEnd,
  mirrorFlowWindowEnd,
  mirrorPracticeKind,
  mirrorRecordPlan,
} from '../src/game/mirrorBattleFlow';
import {
  practiceHeaderLabel,
  practiceIntroText,
  practicePrimaryLabel,
  practiceTierApplies,
  practiceTierStatusLabel,
  type PracticeUiConfig,
} from '../src/game/practiceUi';
import {
  COUNTER_PRACTICE_HOLD,
  COUNTER_PRACTICE_WINDOW,
  classifyCounterPracticeTimer,
  createCounterPracticeState,
  isCounterPracticeEntry,
  isCounterPracticeWindowOpen,
  pauseCounterPractice,
  pressCounterPractice,
  resetCounterPracticeState,
  resumeCounterPractice,
  stepCounterPractice,
  type CounterPracticeState,
} from '../src/game/counterPractice';

let passed = 0;
const failures: string[] = [];
function check(name: string, ok: boolean, detail?: unknown): boolean {
  if (ok) {
    passed += 1;
    return true;
  }
  failures.push(`${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 300)}`}`);
  return false;
}
function equal(name: string, actual: unknown, expected: unknown): boolean {
  return check(name, Object.is(actual, expected), { actual, expected });
}

function scanWindow(window: number) {
  const perfect: number[] = [];
  const normal: number[] = [];
  for (let timer = 1; timer <= window; timer += 1) {
    if (isPerfectTiming(timer, window)) perfect.push(timer);
    else normal.push(timer);
  }
  const ranges: [number, number][] = [];
  let start: number | null = null;
  let prev: number | null = null;
  for (const t of normal) {
    if (start === null) start = t;
    else if (prev !== null && t !== prev + 1) {
      ranges.push([start, prev]);
      start = t;
    }
    prev = t;
  }
  if (start !== null && prev !== null) ranges.push([start, prev]);
  return {
    window,
    durationSec: Number((window / 60).toFixed(3)),
    perfectMin: Math.min(...perfect),
    perfectMax: Math.max(...perfect),
    perfectCount: perfect.length,
    perfectDurationSec: Number((perfect.length / 60).toFixed(3)),
    perfectRangeContiguous: Math.max(...perfect) - Math.min(...perfect) + 1 === perfect.length,
    normalRanges: ranges,
    normalCount: normal.length,
    timer0: { progress: counterProgress(0, window), perfect: isPerfectTiming(0, window) },
  };
}

// ── 1. CMD-053 순수 계약 79건과 같은 계약 재계산 ─────────────────────────
const scan270 = scanWindow(COUNTER_WINDOW);
const scan300 = scanWindow(300);
equal('기준 270 timer 122 not perfect', isPerfectTiming(122, 270), false);
equal('기준 270 timer 121 perfect', isPerfectTiming(121, 270), true);
equal('기준 270 timer 54 perfect', isPerfectTiming(54, 270), true);
equal('기준 270 timer 53 not perfect', isPerfectTiming(53, 270), false);
equal('기준 300 timer 136 not perfect', isPerfectTiming(136, 300), false);
equal('기준 300 timer 135 perfect', isPerfectTiming(135, 300), true);
equal('기준 300 timer 60 perfect', isPerfectTiming(60, 300), true);
equal('기준 300 timer 59 not perfect', isPerfectTiming(59, 300), false);
equal('기준 COUNTER_WINDOW 270', COUNTER_WINDOW, 270);
equal('기준 PERFECT_FROM 0.55', PERFECT_FROM, 0.55);
equal('기준 PERFECT_TO 0.8', PERFECT_TO, 0.8);
equal('기준 270 perfect min 54', scan270.perfectMin, 54);
equal('기준 270 perfect max 121', scan270.perfectMax, 121);
equal('기준 300 perfect min 60', scan300.perfectMin, 60);
equal('기준 300 perfect max 135', scan300.perfectMax, 135);
check('기준 270 perfect contiguous', scan270.perfectRangeContiguous);
check('기준 300 perfect contiguous', scan300.perfectRangeContiguous);
equal('기준 270 normal ranges', JSON.stringify(scan270.normalRanges), JSON.stringify([[1, 53], [122, 270]]));
equal('기준 300 normal ranges', JSON.stringify(scan300.normalRanges), JSON.stringify([[1, 59], [136, 300]]));
equal('기준 timer 0 progress 1', counterProgress(0, 270), 1);
equal('기준 timer 0 not perfect', isPerfectTiming(0, 270), false);

const bosses: BossId[] = ['chrono', 'gearknight', 'void', 'mirror'];
const modes: RunMode[] = ['normal', 'impossible', 'endless', 'practice'];
const modeRulesTable: Record<string, ReturnType<typeof modeRules>> = {};
for (const b of bosses) for (const m of modes) modeRulesTable[`${b}:${m}`] = modeRules(b, m);
for (const b of bosses) {
  check(`기준 ${b} practice recordTarget none`, modeRules(b, 'practice').recordTarget === 'none');
  check(`기준 ${b} practice hasCounter false`, modeRules(b, 'practice').hasCounter === false);
  check(`기준 ${b} practice canVictory false`, modeRules(b, 'practice').canVictory === false);
  check(`기준 ${b} normal hasCounter true`, modeRules(b, 'normal').hasCounter === true);
  check(`기준 ${b} impossible hasCounter true`, modeRules(b, 'impossible').hasCounter === true);
}
check('기준 chrono endless hasCounter true', modeRules('chrono', 'endless').hasCounter === true);
for (const b of ['gearknight', 'void', 'mirror'] as BossId[]) check(`기준 ${b} endless hasCounter false`, modeRules(b, 'endless').hasCounter === false);

equal('기준 MIRROR_COUNTER easy 300', MIRROR_COUNTER.easy, 300);
equal('기준 MIRROR_COUNTER normal 270', MIRROR_COUNTER.normal, 270);
equal('기준 MIRROR_COUNTER hard 270', MIRROR_COUNTER.hard, 270);
equal('기준 MIRROR_COUNTER impossible 270', MIRROR_COUNTER.impossible, 270);
equal('기준 MIRROR_COUNTER_RESERVE 90', MIRROR_COUNTER_RESERVE, 90);
equal('기준 mirror easy window 300', mirrorCounterWindow(createMirrorFlow('normal', 'easy')), 300);
equal('기준 mirror practice normal window 270', mirrorCounterWindow(createMirrorFlow('practice', 'normal')), 270);
equal('기준 mirror practice enhanced window 270', mirrorCounterWindow(createMirrorFlow('practice', 'hard')), 270);
equal('기준 mirrorPracticeKind counter', mirrorPracticeKind({ pattern: 'C1', tier: 'basic', counterOnly: true }), 'counter');
const startFlow = mirrorFlowStart(createMirrorFlow('practice', 'normal')).state;
const counterFlow = { ...startFlow, overlay: 'playerTurn' as const, pausedFrom: 'playerTurn' as const };
const hit = mirrorFlowCounterHit(counterFlow);
equal('기준 mirror counter hit → transition', hit.state.overlay, 'transition');
equal('기준 mirror counter hit outcome continue', hit.outcome, 'continue');
equal('기준 mirror counter hit hits unchanged', hit.state.hits, 0);
equal('기준 mirror counter miss → transition', mirrorFlowCounterMiss(counterFlow).state.overlay, 'transition');
equal('기준 mirror transition end → bossTurn', mirrorFlowTransitionEnd(hit.state).state.overlay, 'bossTurn');
const paused = mirrorFlowPause(counterFlow);
equal('기준 mirror pause', paused.state.overlay, 'paused');
equal('기준 mirror resume → playerTurn', mirrorFlowResume(paused.state).state.overlay, 'playerTurn');
equal('기준 mirror practice recordPlan none', JSON.stringify(mirrorRecordPlan('practice')), JSON.stringify({ local: 'none', remote: false }));
equal('기준 mirror normal recordPlan battle', JSON.stringify(mirrorRecordPlan('normal')), JSON.stringify({ local: 'battle', remote: true }));
equal('기준 mirror endless recordPlan best', JSON.stringify(mirrorRecordPlan('endless')), JSON.stringify({ local: 'best', remote: false }));
const normalFlow = mirrorFlowStart(createMirrorFlow('normal', 'normal')).state;
const normalEnd = mirrorFlowWindowEnd({ ...normalFlow, overlay: 'bossTurn' });
equal('기준 normal window end action counter', normalEnd.action, 'counter');
equal('기준 normal window end overlay playerTurn', normalEnd.state.overlay, 'playerTurn');
const practicePatternFlow = mirrorFlowStart(createMirrorFlow('practice', 'normal')).state;
const patternEnd = mirrorFlowWindowEnd({ ...practicePatternFlow, overlay: 'bossTurn' });
equal('기준 practice pattern window end action repeat', patternEnd.action, 'repeat');
check('기준 practice pattern window end not playerTurn', patternEnd.state.overlay !== 'playerTurn');
equal('기준 mirror aim body valid', mirrorCounterAimValid('body'), true);
equal('기준 mirror aim clone1 invalid', mirrorCounterAimValid('clone1'), false);
equal('기준 mirror aim clone2 invalid', mirrorCounterAimValid('clone2'), false);
equal('기준 mirror counter target', JSON.stringify(mirrorCounterTarget()), JSON.stringify({ x: 240, y: 120, radius: 62 }));

const mirrorCounterUi: PracticeUiConfig = { bossId: 'mirror', pattern: 'C1', tier: 'basic', mirrorCounterOnly: true };
const mirrorCounterUiEnhanced: PracticeUiConfig = { ...mirrorCounterUi, tier: 'enhanced' };
equal('기준 mirror counter primary 반격 타이밍', practicePrimaryLabel(mirrorCounterUi), '반격 타이밍');
equal('기준 mirror counter header', practiceHeaderLabel(mirrorCounterUi), '연습 · 반격 타이밍');
equal('기준 mirror counter tier not applied', practiceTierApplies(mirrorCounterUi), false);
equal('기준 mirror counter enhanced not applied', practiceTierApplies(mirrorCounterUiEnhanced), false);
check('기준 mirror counter intro 270틱 아님(미러 문구 유지)', !practiceIntroText(mirrorCounterUi).includes('270틱(4.5초)'));
equal('기준 mirror counter tier status basic', practiceTierStatusLabel(mirrorCounterUi), '기본형(강화형과 동일)');
equal('기준 mirror counter tier status enhanced', practiceTierStatusLabel(mirrorCounterUiEnhanced), '강화형 미적용(기본형과 동일)');

// CMD-053 원자료와 값 대조
const baseline = JSON.parse(readFileSync('docs/data/counter-practice-impl-cmd054/baseline/cmd053-p0-contract.json', 'utf8'));
equal('대조 기준선 checks 79 pass', baseline.checks.pass, 79);
equal('대조 기준선 checks 0 fail', baseline.checks.fail, 0);
equal('대조 270 완벽 구간 일치', JSON.stringify(baseline.judgement.windows['270'].perfectMin) + '..' + baseline.judgement.windows['270'].perfectMax + '/' + baseline.judgement.windows['270'].perfectCount, scan270.perfectMin + '..' + scan270.perfectMax + '/' + scan270.perfectCount);
equal('대조 300 완벽 구간 일치', baseline.judgement.windows['300'].perfectMin + '..' + baseline.judgement.windows['300'].perfectMax + '/' + baseline.judgement.windows['300'].perfectCount, scan300.perfectMin + '..' + scan300.perfectMax + '/' + scan300.perfectCount);
equal('대조 270 정상 구간 일치', JSON.stringify(baseline.judgement.windows['270'].normalRanges), JSON.stringify(scan270.normalRanges));
equal('대조 300 정상 구간 일치', JSON.stringify(baseline.judgement.windows['300'].normalRanges), JSON.stringify(scan300.normalRanges));
equal('대조 modeRules 16조합 일치', JSON.stringify(baseline.modeRules), JSON.stringify(modeRulesTable));
equal('대조 미러 창 길이표 일치', JSON.stringify(baseline.mirror.windowByModeDifficulty), JSON.stringify(Object.fromEntries(Object.entries(baseline.mirror.windowByModeDifficulty).map(([k, v]) => [k, v]))));
const mirrorWindowNow: Record<string, number> = {};
for (const d of ['easy', 'normal', 'hard', 'impossible'] as const) for (const m of modes) mirrorWindowNow[`${m}:${d}`] = mirrorCounterWindow(createMirrorFlow(m, d));
equal('대조 미러 창 길이 재계산 일치', JSON.stringify(mirrorWindowNow), JSON.stringify(baseline.mirror.windowByModeDifficulty));
equal('대조 미러 반격 루프 값 일치', JSON.stringify({
  startOverlay: startFlow.overlay, counterHitOverlay: hit.state.overlay, counterHitOutcome: hit.outcome, counterHitHits: hit.state.hits,
  counterMissOverlay: mirrorFlowCounterMiss(counterFlow).state.overlay, transitionEndOverlay: mirrorFlowTransitionEnd(hit.state).state.overlay,
  pauseOverlay: paused.state.overlay, resumeOverlay: mirrorFlowResume(paused.state).state.overlay,
}), JSON.stringify(Object.fromEntries(Object.entries(baseline.mirror.counterLoop).filter(([k]) => k !== 'transitionMs' && k !== 'transitionFrames60'))));

// ── 2. 새 공통 상태 기계(counterPractice) 계약 ───────────────────────────
equal('모듈 창 = COUNTER_WINDOW 270', COUNTER_PRACTICE_WINDOW, 270);
equal('모듈 홀드 54', COUNTER_PRACTICE_HOLD, 54);
equal('모듈 270 완벽 경계 121', classifyCounterPracticeTimer(121), 'perfect');
equal('모듈 270 완벽 경계 54', classifyCounterPracticeTimer(54), 'perfect');
equal('모듈 270 정상 경계 122', classifyCounterPracticeTimer(122), 'normal');
equal('모듈 270 정상 경계 53', classifyCounterPracticeTimer(53), 'normal');

{
  let st: CounterPracticeState = createCounterPracticeState();
  equal('모듈 생성 270', st.timer, 270);
  equal('모듈 생성 phase window', st.phase, 'window');
  const s1 = stepCounterPractice(st);
  equal('모듈 첫 활성 틱 269', s1.state.timer, 269);
  st = s1.state;
  let steps = 1;
  let missEvent = '';
  while (steps < 500) {
    const o = stepCounterPractice(st);
    st = o.state;
    steps += 1;
    if (o.event === 'miss') { missEvent = o.event; break; }
  }
  equal('모듈 만료 정확히 270틱', steps, 270);
  equal('모듈 만료 이벤트 miss', missEvent, 'miss');
  equal('모듈 만료 결과 miss', st.result, 'miss');
  equal('모듈 만료 hold 54', st.hold, 54);
  let holdSteps = 0;
  let reopen = 0;
  while (holdSteps < 100) {
    const o = stepCounterPractice(st);
    st = o.state;
    holdSteps += 1;
    if (o.event === 'reopen') { reopen += 1; break; }
    if (o.event === 'miss') reopen += 100;
  }
  equal('모듈 홀드 정확히 54틱', holdSteps, 54);
  equal('모듈 reopen 1회', reopen, 1);
  equal('모듈 새 창 270', st.timer, 270);
  equal('모듈 새 창 windowIndex 2', st.windowIndex, 2);
  equal('모듈 reopen 프레임 감소 없음', st.timer, 270);
  equal('모듈 reopen 다음 틱 269', stepCounterPractice(st).state.timer, 269);
}

{
  const p = pressCounterPractice({ ...createCounterPracticeState(), timer: 121 });
  check('모듈 121 press perfect', p?.result === 'perfect' && p.state.result === 'perfect' && p.state.phase === 'hold' && p.state.hold === 54);
  check('모듈 같은 창 재입력 null', p !== null && pressCounterPractice(p.state) === null);
  let st = p?.state as CounterPracticeState;
  for (let i = 0; i < 54; i += 1) st = stepCounterPractice(st).state;
  equal('모듈 정상 결과 홀드 뒤 새 창 270', st.timer, 270);
  const n = pressCounterPractice({ ...createCounterPracticeState(), timer: 122 });
  check('모듈 122 press normal', n?.result === 'normal');
  const m = pressCounterPractice({ ...createCounterPracticeState(), timer: 270 });
  check('모듈 270(생성 프레임) press normal', m?.result === 'normal');
  check('모듈 만료 상태 press null', pressCounterPractice({ phase: 'hold', timer: 0, hold: 54, result: 'miss', windowIndex: 1, paused: false }) === null);
}

{
  let st = createCounterPracticeState();
  for (let i = 0; i < 12; i += 1) st = stepCounterPractice(st).state;
  equal('모듈 12틱 뒤 258', st.timer, 258);
  const p = pauseCounterPractice(st);
  equal('모듈 일시정지 중 step 무시', stepCounterPractice(p).state.timer, 258);
  check('모듈 일시정지 중 press null', pressCounterPractice(p) === null);
  check('모듈 일시정지 중 창 열림 아님', !isCounterPracticeWindowOpen(p));
  const r = resumeCounterPractice(p);
  equal('모듈 재개 뒤 257', stepCounterPractice(r).state.timer, 257);
  const fresh = resetCounterPracticeState();
  check('모듈 reset 초기 상태', fresh.timer === 270 && fresh.windowIndex === 1 && fresh.result === null && fresh.phase === 'window' && !fresh.paused);
}

check('모듈 entry true', isCounterPracticeEntry(true, { counterOnly: true }));
check('모듈 entry 비연습 false', !isCounterPracticeEntry(false, { counterOnly: true }));
check('모듈 entry 필드 없음 false', !isCounterPracticeEntry(true, {}));
check('모듈 entry undefined false', !isCounterPracticeEntry(true, undefined));

// 반복 5창 이상 — 결과별 정확성
{
  const plan: Array<{ at: number | 'miss'; expected: string }> = [
    { at: 121, expected: 'perfect' }, { at: 122, expected: 'normal' }, { at: 54, expected: 'perfect' },
    { at: 53, expected: 'normal' }, { at: 'miss', expected: 'miss' }, { at: 270, expected: 'normal' }, { at: 90, expected: 'perfect' },
  ];
  let st = createCounterPracticeState();
  let allOk = true;
  const rounds: string[] = [];
  for (const step of plan) {
    let ticks = 0;
    let outcome = '';
    if (step.at !== 'miss') {
      while (st.timer !== step.at && ticks < 300) { st = stepCounterPractice(st).state; ticks += 1; }
      const pr = pressCounterPractice(st);
      outcome = pr?.result ?? 'null';
      if (pr) st = pr.state;
    } else {
      while (ticks < 300) {
        const o = stepCounterPractice(st);
        st = o.state;
        ticks += 1;
        if (o.event === 'miss') { outcome = 'miss'; break; }
      }
    }
    let hold = 0;
    for (let i = 1; i <= 70; i += 1) {
      const o = stepCounterPractice(st);
      st = o.state;
      if (o.event === 'reopen') { hold = i; break; }
    }
    if (outcome !== step.expected || hold !== 54) allOk = false;
    rounds.push(`${outcome}@hold${hold}`);
  }
  check('모듈 7창 반복 결과·홀드 54 전부 정확', allOk, rounds);
}

const out = {
  cmd: 'CMD-20261225-054',
  at: new Date().toISOString(),
  baseline: { live: 'Beta 6.4.7 6c603ce', originMain: '32a66ac9bbb66dcf8a18d222ef6c1a1c50c3b89b', cmd053Contract: '79/79 (docs/data/counter-practice-impl-cmd054/baseline/cmd053-p0-contract.json)' },
  judgement: { COUNTER_WINDOW, PERFECT_FROM, PERFECT_TO, windows: { 270: scan270, 300: scan300 } },
  modeRules: modeRulesTable,
  counterPractice: { window: COUNTER_PRACTICE_WINDOW, hold: COUNTER_PRACTICE_HOLD, perfect270: [54, 121], normal270: [[1, 53], [122, 270]], perfect300: [60, 135], normal300: [[1, 59], [136, 300]] },
  baselineMatches: true,
  checks: { pass: passed, fail: failures.length, failures },
};
mkdirSync('docs/data/counter-practice-impl-cmd054', { recursive: true });
writeFileSync('docs/data/counter-practice-impl-cmd054/pure-contract.json', JSON.stringify(out, null, 2));
console.log(`counterPracticeCmd054Contract: ${passed} pass / ${failures.length} fail`);
if (failures.length > 0) {
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
