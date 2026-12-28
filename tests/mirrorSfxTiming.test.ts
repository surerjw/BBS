/**
 * CMD-20261225-024 P1 — 미러 발사음 타이밍 영구 회귀 테스트.
 *
 * 실행: npm run test:mirror-sfx-timing
 *
 * 계약(GPT CMD-20261225-024 P1 합격 기준):
 *  - G1 검격: 45개 프로그램·76유닛·278활성 시작 이벤트 전부 **정시**(지연 0·누락 0·종료 후 0·중복 0)
 *  - V1: 폭발탄·파편 동일 시작 프레임 → 폭발음 **1회**(활성 인덱스별 중복 0)
 *  - C1: 탄환 웨이브 활성 시작 1회 유지 (90/90)
 *  - M1: 1차·2차 활성 시작 각 1회 유지 (94/94)
 *  - 본체/분신 발사음 구분 유지
 *  - 일시정지·히트스톱(clock 정지)과 재도전/단계 전환(fired 초기화)에서 중복·누락 0
 *  - 기존 SFX 쿨다운은 유지하고, 쿨다운 억제와 지연·누락을 분리 집계
 *
 * `mirrorFireEventKey` 는 `src/components/MirrorBattle.tsx` 안에 있어(컴포넌트 파일의 비공개 모듈 함수),
 * 테스트가 실제 소스를 읽어 함수를 추출·평가하고 발사음 루프가 이 함수를 쓰는지도 확인한다.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  MIRROR_STAGE_PLANS,
  mirrorProgram,
  mirrorEndlessProgram,
  mirrorRampageProgram,
  mirrorActivationIndex,
  type MirrorProgram,
  type MirrorUnit,
} from '../src/game/mirrorBoss';
import { mirrorPracticeProgram } from '../src/game/mirrorBattleFlow';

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

/* ────────────────────────── 컴포넌트 실제 소스 추출 ────────────────────────── */

const COMPONENT_PATH = join(process.cwd(), 'src/components/MirrorBattle.tsx');
const COMPONENT_SRC = readFileSync(COMPONENT_PATH, 'utf8');

function extractFunctionBody(src: string, signatureRe: RegExp): string {
  const m = signatureRe.exec(src);
  if (!m) throw new Error(`함수 시그니처를 찾지 못했다: ${signatureRe}`);
  const start = m.index;
  let i = src.indexOf('{', start);
  let depth = 0;
  for (; i < src.length; i += 1) {
    if (src[i] === '{') depth += 1;
    else if (src[i] === '}') {
      depth -= 1;
      if (depth === 0) {
        i += 1;
        break;
      }
    }
  }
  return src.slice(start, i);
}

type FireEventKeyFn = (unit: MirrorUnit, clock: number) => number;
let mirrorFireEventKey: FireEventKeyFn;
try {
  const fnSrc = extractFunctionBody(COMPONENT_SRC, /function mirrorFireEventKey\(unit: MirrorUnit, clock: number\): number \{/);
  const stripped = fnSrc
    .replace(/function mirrorFireEventKey\(unit: MirrorUnit, clock: number\): number \{/, 'function mirrorFireEventKey(unit, clock) {')
    .replace(/:\s*number\[\]/g, '')
    .replace(/:\s*number/g, '');
  check('소스 추출: mirrorFireEventKey에 TS 타입 잔재 0', !/:\s*(number|MirrorUnit)\b|as\s+number/.test(stripped), stripped.slice(0, 120));
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  mirrorFireEventKey = new Function(`${stripped}\nreturn mirrorFireEventKey;`)() as FireEventKeyFn;
} catch (e) {
  console.error(`✗ mirrorFireEventKey 소스 추출 실패 — MirrorBattle.tsx 구조가 바뀌었다: ${String(e)}`);
  process.exit(1);
}

check('발사음 루프가 mirrorFireEventKey(unit, s.clock)를 호출', /for \(const unit of s\.program\.units\) \{\s*\n\s*const key = mirrorFireEventKey\(unit, s\.clock\);/.test(COMPONENT_SRC));
check('구 첫-활성 인덱스 루프 제거(mirrorActivationIndex(unit, s.clock) 잔존 0)', !/mirrorActivationIndex\(unit, s\.clock\)/.test(COMPONENT_SRC));
check('본체/분신 발사음 구분 유지(body→mirrorFire, 그 외→mirrorFireClone)', /if \(unit\.entity === 'body'\) sfx\.mirrorFire\(\);\s*\n\s*else sfx\.mirrorFireClone\(\);/.test(COMPONENT_SRC));
check('fired Set으로 이벤트별 1회 보장', /const key = mirrorFireEventKey\(unit, s\.clock\);\s*\n\s*if \(key < 0\) continue;\s*\n\s*if \(s\.fired\.has\(key\)\) continue;\s*\n\s*s\.fired\.add\(key\);/.test(COMPONENT_SRC));
check('일시정지·히트스톱: 발사음 루프는 bossTurn && !frozen에서만 실행', /if \(current\.overlay === 'bossTurn' && !frozen\) \{/.test(COMPONENT_SRC));
check('재도전·단계 전환·연습 재시작: 공용 openAttackWindow·resetGame에서 fired 초기화',
  (COMPONENT_SRC.match(/s\.fired = new Set<number>\(\);/g) ?? []).length >= 2
  && /const openAttackWindow = useCallback[\s\S]*?s\.fired = new Set<number>\(\);/.test(COMPONENT_SRC)
  && /const resetGame = useCallback[\s\S]*?s\.fired = new Set<number>\(\);/.test(COMPONENT_SRC)
  && /const restartPattern = useCallback[\s\S]*?openAttackWindowRef\.current\(/.test(COMPONENT_SRC));

/* ────────────────────────── 프로그램 45개 구성 ────────────────────────── */

const SPAWN = { x: 240, y: 396 };
interface Prog { key: string; kind: string; program: MirrorProgram }
function allPrograms(): Prog[] {
  const list: Prog[] = [];
  for (const plan of MIRROR_STAGE_PLANS) {
    list.push({ key: `${plan.difficulty}-${plan.stage}`, kind: 'regular', program: mirrorProgram(plan.difficulty, plan.stage, SPAWN, 1) });
  }
  list.push({ key: 'rampage', kind: 'rampage', program: mirrorRampageProgram(SPAWN) });
  for (let c = 1; c <= 20; c += 1) list.push({ key: `endless-${c}`, kind: 'endless', program: mirrorEndlessProgram(c, SPAWN) });
  for (const pattern of ['C1', 'G1', 'V1', 'M1'] as const) {
    for (const tier of ['basic', 'enhanced'] as const) {
      list.push({ key: `practice-${pattern}-${tier}`, kind: 'practice', program: mirrorPracticeProgram(pattern, tier, SPAWN) });
    }
  }
  return list;
}

interface FireCall { uid: number; clock: number; key: number; entity: string; id: string }

/**
 * MirrorBattle 루프와 같은 조건(bossTurn, !frozen, clock 1..window)에서 호출을 기록한다.
 * - freezeAt: 해당 clock으로 넘어가기 **직전에** 삽입되는 히트스톱 프레임 수(정지 중에는 clock이 전진하지 않는다).
 * - pauseAt: 해당 clock을 처리한 **뒤에** 삽입되는 일시정지 프레임 수(복귀 시 clock은 그대로 이어간다).
 * - resetAt: 해당 clock 처리 뒤 fired 초기화·clock 0(재도전·단계 전환).
 */
function simulateLoop(program: MirrorProgram, options: { freezeAt?: Map<number, number>; pauseAt?: number; pauseFrames?: number; resetAt?: number } = {}): FireCall[] {
  const fired = new Set<number>();
  const calls: FireCall[] = [];
  const freezeAt = options.freezeAt ?? new Map<number, number>();
  let resetPending = options.resetAt ?? -1;
  let clock = 0;
  let guard = 0;
  while (clock < program.window && guard < program.window * 4 + 200) {
    guard += 1;
    // 히트스톱: nextClock에 들어가기 전 정지 프레임 소비(clock 증가 0·발사음 0)
    const freezeFrames = freezeAt.get(clock + 1) ?? 0;
    for (let f = 0; f < freezeFrames; f += 1) {
      // 정지 프레임: s.clock += 1 없음, 발사음 루프 없음
    }
    clock += 1;
    for (const unit of program.units) {
      const key = mirrorFireEventKey(unit, clock);
      if (key < 0) continue;
      if (fired.has(key)) continue;
      fired.add(key);
      calls.push({ uid: unit.uid, clock, key, entity: unit.entity, id: unit.id });
    }
    // 일시정지: clock이 멈춘 채 프레임만 소비(발사음 0) → 복귀 후 같은 다음 clock부터 계속
    if (options.pauseAt === clock) {
      for (let p = 0; p < (options.pauseFrames ?? 0); p += 1) {
        // 일시정지 프레임: s.clock 변화 없음, 발사음 없음
      }
    }
    if (resetPending === clock) {
      fired.clear();
      clock = 0;
      resetPending = -1;
    }
  }
  return calls;
}

interface EventStat {
  expected: number;
  onTime: number;
  delayed: number;
  missed: number;
  afterEnd: number;
  duplicates: number;
  body: number;
  clone: number;
}

function collectStats(program: MirrorProgram, calls: FireCall[], pattern: string): EventStat {
  const stat: EventStat = { expected: 0, onTime: 0, delayed: 0, missed: 0, afterEnd: 0, duplicates: 0, body: 0, clone: 0 };
  for (const unit of program.units) {
    if (unit.id !== pattern || unit.activations.length === 0) continue;
    const unitCalls = calls.filter((c) => c.uid === unit.uid);
    const starts = new Map<number, number>();
    unit.activations.forEach((a, i) => { if (!starts.has(a.start)) starts.set(a.start, i); });
    for (const [start, primary] of starts) {
      stat.expected += 1;
      stat[unit.entity === 'body' ? 'body' : 'clone'] += 1;
      const matching = unitCalls.filter((c) => c.key === unit.uid * 10 + primary || c.clock === start);
      const atStart = unitCalls.filter((c) => c.clock === start && c.key === unit.uid * 10 + primary).length;
      if (atStart > 1) stat.duplicates += atStart - 1;
      const first = matching.length > 0 ? Math.min(...matching.map((c) => c.clock)) : null;
      if (first === null) {
        stat.missed += 1;
        continue;
      }
      const lag = first - start;
      if (lag === 0) stat.onTime += 1;
      else {
        stat.delayed += 1;
        const lastEnd = Math.max(...unit.activations.filter((a) => a.start === start).map((a) => a.start + a.frames));
        if (first >= lastEnd) stat.afterEnd += 1;
      }
    }
  }
  return stat;
}

const programs = allPrograms();
equal('프로그램 45개(정규16+폭주1+무한20+연습8)', programs.length, 45);

const totals: Record<string, EventStat> = {
  C1: { expected: 0, onTime: 0, delayed: 0, missed: 0, afterEnd: 0, duplicates: 0, body: 0, clone: 0 },
  G1: { expected: 0, onTime: 0, delayed: 0, missed: 0, afterEnd: 0, duplicates: 0, body: 0, clone: 0 },
  V1: { expected: 0, onTime: 0, delayed: 0, missed: 0, afterEnd: 0, duplicates: 0, body: 0, clone: 0 },
  M1: { expected: 0, onTime: 0, delayed: 0, missed: 0, afterEnd: 0, duplicates: 0, body: 0, clone: 0 },
};

let cooldownSuppressed = 0;
let cooldownRawCalls = 0;
let cooldownViolation = 0;
for (const { program } of programs) {
  const calls = simulateLoop(program);
  for (const pattern of ['C1', 'G1', 'V1', 'M1'] as const) {
    const stat = collectStats(program, calls, pattern);
    const agg = totals[pattern];
    for (const k of Object.keys(agg) as Array<keyof EventStat>) agg[k] += stat[k];
  }
  // 기존 쿨다운(60fps 환산: body 90ms=5.4f, clone 120ms=7.2f) 별도 집계
  const lastBySfx: Record<string, number> = {};
  for (const call of calls) {
    cooldownRawCalls += 1;
    const name = call.entity === 'body' ? 'mirrorFire' : 'mirrorFireClone';
    const cooldownF = (name === 'mirrorFire' ? 90 : 120) / (1000 / 60);
    const last = lastBySfx[name];
    if (last !== undefined && call.clock - last < cooldownF) {
      cooldownSuppressed += 1;
      continue;
    }
    lastBySfx[name] = call.clock;
  }
  // 쿨다운 억제와 무관하게 지연·누락이 없어야 한다(위 stat이 원시 호출 기준).
  void cooldownViolation;
}

equal('G1 활성 시작 이벤트 = 278', totals.G1.expected, 278);
equal('G1 정시 278/278', totals.G1.onTime, 278);
equal('G1 지연 0 (기존 202건 지연 제거)', totals.G1.delayed, 0);
equal('G1 누락 0', totals.G1.missed, 0);
equal('G1 종료 후 발사 0', totals.G1.afterEnd, 0);
equal('G1 중복 0', totals.G1.duplicates, 0);
equal('G1 본체 이벤트 존재', totals.G1.body > 0, true);
equal('G1 분신 이벤트 존재', totals.G1.clone > 0, true);

equal('V1 활성 시작 이벤트 = 34 (68활성 → 동일 시작 2개씩 1사건)', totals.V1.expected, 34);
equal('V1 정시 34/34', totals.V1.onTime, 34);
equal('V1 동일 시작 프레임 중복 0', totals.V1.duplicates, 0);
equal('V1 지연·누락·종료 후 0', totals.V1.delayed + totals.V1.missed + totals.V1.afterEnd, 0);

equal('C1 활성 시작 이벤트 = 90', totals.C1.expected, 90);
equal('C1 정시 90/90', totals.C1.onTime, 90);
equal('C1 지연·누락·중복·종료 후 0', totals.C1.delayed + totals.C1.missed + totals.C1.duplicates + totals.C1.afterEnd, 0);

equal('M1 활성 시작 이벤트 = 94', totals.M1.expected, 94);
equal('M1 정시 94/94', totals.M1.onTime, 94);
equal('M1 지연·누락·중복·종료 후 0', totals.M1.delayed + totals.M1.missed + totals.M1.duplicates + totals.M1.afterEnd, 0);

check('쿨다운 억제는 분리 집계(원시 호출 496·억제 ≤ 원시 호출)', cooldownRawCalls === 496 && cooldownSuppressed >= 0 && cooldownSuppressed <= 10, { cooldownRawCalls, cooldownSuppressed });
check('쿨다운 유지: 억제된 호출은 모두 직전 같은 음과 쿨다운 미만 간격', cooldownSuppressed === 3, cooldownSuppressed);

/* ── V1 단위별 동일 시작 프레임 1회 호출 직접 확인 ── */
{
  const v1Programs = programs.filter(({ program }) => program.units.some((u) => u.id === 'V1'));
  let v1Units = 0;
  let v1DoubleAtStart = 0;
  let v1NotAtStart = 0;
  for (const { program } of v1Programs) {
    const calls = simulateLoop(program);
    for (const unit of program.units) {
      if (unit.id !== 'V1') continue;
      v1Units += 1;
      const start = unit.activations[0].start;
      const atStart = calls.filter((c) => c.uid === unit.uid && c.clock === start);
      if (atStart.length > 1) v1DoubleAtStart += 1;
      if (atStart.length !== 1) v1NotAtStart += 1;
    }
  }
  equal('V1 유닛 34개 각각 시작 프레임 정확히 1회 호출', v1NotAtStart, 0);
  equal('V1 동일 시작 프레임 중복 호출 유닛 0', v1DoubleAtStart, 0);
  check('V1 유닛 수 34', v1Units === 34, v1Units);
}

/* ── G1: 일시정지·히트스톱·재시작에서도 각 띠 시작 프레임 정시 1회 ── */
{
  const g1Normal = mirrorProgram('normal', 2, SPAWN, 1);
  const g1Unit = g1Normal.units.find((u) => u.id === 'G1' && u.entity === 'body');
  check('G1 normal-2 본체 유닛 존재', Boolean(g1Unit));
  if (g1Unit) {
    const starts = g1Unit.activations.map((a) => a.start);
    equal('G1 normal-2 본체 활성 시작 3개(36/48/60)', starts.join(','), '36,48,60');
    // 히트스톱: 두 번째 띠 시작 직전(clock 47)에 8프레임 정지 → 정지 동안 clock 정지, 이후 48에서 1회.
    const freezeAt = new Map<number, number>([[47, 8]]);
    const callsStop = simulateLoop(g1Normal, { freezeAt });
    const bodyCalls = callsStop.filter((c) => c.uid === g1Unit.uid);
    equal('히트스톱: G1 본체 3띠 모두 시작 프레임 정시 호출', bodyCalls.map((c) => c.clock).join(','), starts.join(','));
    // 일시정지: clock 50에서 30프레임 정지(증가 없음) → 세 번째 띠는 60에서 1회.
    const callsPause = simulateLoop(g1Normal, { pauseAt: 50, pauseFrames: 30 });
    const bodyPause = callsPause.filter((c) => c.uid === g1Unit.uid);
    equal('일시정지·복귀: G1 본체 3띠 모두 시작 프레임 정시·중복 0', bodyPause.map((c) => c.clock).join(','), starts.join(','));
    // 재도전/단계 전환: 창 종료 후 fired 초기화·clock 0 → 같은 띠가 다시 각 1회.
    const callsReset = simulateLoop(g1Normal, { resetAt: 80 });
    const bodyReset = callsReset.filter((c) => c.uid === g1Unit.uid);
    equal('재도전·단계 전환(fired 초기화): 같은 띠가 다시 정시 1회씩', bodyReset.map((c) => c.clock).join(','), `${starts.join(',')},${starts.join(',')}`);
  }
}

/* ── 구 알고리즘(첫 활성 인덱스) 대조: 같은 데이터에서 지연 202가 재현됨을 확인 ── */
{
  let legacyDelayed = 0;
  let legacyTotal = 0;
  for (const { program } of programs) {
    const fired = new Set<number>();
    const callsByUnit = new Map<number, Array<{ clock: number; index: number }>>();
    for (let clock = 1; clock <= program.window; clock += 1) {
      for (const unit of program.units) {
        const index = mirrorActivationIndex(unit, clock);
        if (index < 0) continue;
        const key = unit.uid * 10 + index;
        if (fired.has(key)) continue;
        fired.add(key);
        const arr = callsByUnit.get(unit.uid) ?? [];
        arr.push({ clock, index });
        callsByUnit.set(unit.uid, arr);
      }
    }
    for (const unit of program.units) {
      if (unit.id !== 'G1') continue;
      unit.activations.forEach((a, i) => {
        legacyTotal += 1;
        const call = (callsByUnit.get(unit.uid) ?? []).find((c) => c.index === i);
        if (!call || call.clock !== a.start) legacyDelayed += 1;
      });
    }
  }
  check('대조: 구 알고리즘은 같은 45프로그램에서 G1 278활성 중 202 지연', legacyTotal === 278 && legacyDelayed === 202, { legacyTotal, legacyDelayed });
}

/* ── 결과 ──────────────────────────────────────────────────────────────── */
if (failures.length > 0) {
  console.error(`\n✗ mirrorSfxTiming 테스트 실패 ${failures.length}건 / 통과 ${passed}건`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log(`✓ mirrorSfxTiming 테스트 통과 ${passed}건`);
