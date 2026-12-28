/**
 * CMD-20261225-024 P0/P1 — 미러 발사음 타이밍 전후 대조 하네스.
 *
 * `MirrorBattle.tsx` 의 실제 발사음 경로를 프로그램 45개(정규 16 + 폭주 1 + 무한 20 + 연습 8)에
 * 대해 프레임 단위로 재현한다.
 *
 * - `--legacy`: 수정 전(CMD-023 재현) 루프 — `mirrorActivationIndex(unit, clock)` 첫 활성 인덱스 방식.
 * - 기본(수정 후): `MirrorBattle.tsx` 모듈 함수 `mirrorFireEventKey(unit, clock)` 를 **소스에서 추출·평가**해
 *   실제 컴포넌트와 같은 이벤트 계산을 사용하고, 발사음 루프가 이 함수를 호출하는지 소스로 확인한다.
 *
 * 출력:
 *   --out=<path>  결과 JSON 경로
 *
 * 실행 예:
 *   npx esbuild scripts/commonFixesCmd024G1Sfx.ts --bundle --platform=node --format=esm \
 *     --outfile=.tmp-test/commonFixesCmd024G1Sfx.mjs --log-level=error && \
 *   node .tmp-test/commonFixesCmd024G1Sfx.mjs --legacy --out=docs/data/common-fixes-cmd024/p0/g1-sfx-before.json
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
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

const SPAWN = { x: 240, y: 396 };
const ROOT = process.cwd();
const args = process.argv.slice(2);
const LEGACY = args.includes('--legacy');
const outArg = args.find((a) => a.startsWith('--out='));
const OUT = outArg ? outArg.slice('--out='.length) : join(ROOT, 'docs/data/common-fixes-cmd024/p1/g1-sfx-after.json');

const COMPONENT_SRC = readFileSync(join(ROOT, 'src/components/MirrorBattle.tsx'), 'utf8');

/** 컴포넌트 모듈 함수 소스를 중괄호 균형으로 잘라낸다. */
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
let fireEventKey: FireEventKeyFn | null = null;
let sourceCheck: Record<string, unknown> = { mode: LEGACY ? 'legacy' : 'component-source' };

if (!LEGACY) {
  const fnSrc = extractFunctionBody(COMPONENT_SRC, /function mirrorFireEventKey\(unit: MirrorUnit, clock: number\): number \{/);
  const stripped = fnSrc
    .replace(/function mirrorFireEventKey\(unit: MirrorUnit, clock: number\): number \{/, 'function mirrorFireEventKey(unit, clock) {')
    .replace(/:\s*number\[\]/g, '')
    .replace(/:\s*number/g, '');
  if (/:\s*(number|MirrorUnit)\b|as\s+number|interface\s|type\s/.test(stripped)) {
    throw new Error(`mirrorFireEventKey 소스에 TS 타입 표기가 남았다: ${stripped.slice(0, 160)}`);
  }
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  fireEventKey = new Function(`${stripped}\nreturn mirrorFireEventKey;`)() as FireEventKeyFn;
  const loopMatch = /const key = mirrorFireEventKey\(unit, s\.clock\);/.test(COMPONENT_SRC);
  const loopForMatch = /for \(const unit of s\.program\.units\) \{\s*\n\s*const key = mirrorFireEventKey\(unit, s\.clock\);/.test(COMPONENT_SRC);
  const legacyLoopGone = !/const index = mirrorActivationIndex\(unit, s\.clock\);/.test(COMPONENT_SRC);
  const activationImportGone = !/mirrorActivationIndex,/.test(COMPONENT_SRC);
  sourceCheck = {
    mode: 'component-source',
    helperExtracted: true,
    loopUsesMirrorFireEventKey: loopMatch,
    loopPatternExact: loopForMatch,
    legacyLoopGone,
    activationIndexImportGone: activationImportGone,
  };
  if (!loopMatch || !loopForMatch || !legacyLoopGone || !activationImportGone) {
    throw new Error(`MirrorBattle.tsx 발사음 루프 소스 확인 실패: ${JSON.stringify(sourceCheck)}`);
  }
}

interface Prog {
  key: string;
  kind: string;
  program: MirrorProgram;
}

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

interface RawCall {
  unit: MirrorUnit;
  clock: number;
  index: number;
  key: number;
}

/** MirrorBattle 루프와 같은 조건(bossTurn, !frozen, clock 1..window)에서 발사음 호출을 기록한다. */
function simulateCalls(program: MirrorProgram): RawCall[] {
  const fired = new Set<number>();
  const calls: RawCall[] = [];
  for (let clock = 1; clock <= program.window; clock += 1) {
    for (const unit of program.units) {
      if (LEGACY) {
        const index = mirrorActivationIndex(unit, clock);
        if (index < 0) continue;
        const key = unit.uid * 10 + index;
        if (fired.has(key)) continue;
        fired.add(key);
        calls.push({ unit, clock, index, key });
      } else {
        const key = fireEventKey ? fireEventKey(unit, clock) : -1;
        if (key < 0) continue;
        if (fired.has(key)) continue;
        fired.add(key);
        calls.push({ unit, clock, index: key - unit.uid * 10, key });
      }
    }
  }
  return calls;
}

interface EventReport {
  unitUid: number;
  unitId: string;
  entity: string;
  program: string;
  start: number;
  activationIndexes: number[];
  primaryIndex: number;
  fireFrame: number | null;
  lag: number | null;
  missed: boolean;
  firedAfterEnd: boolean;
  duplicateCallsAtStart: number;
}

interface UnitReport {
  program: string;
  kind: string;
  uid: number;
  id: string;
  entity: string;
  warnStart: number;
  activations: number;
  events: number;
  onTime: number;
  delayed: number;
  missed: number;
  firedAfterEnd: number;
  duplicates: number;
  maxLag: number;
  eventDetails: EventReport[];
}

const programs = allPrograms();
const unitReports: UnitReport[] = [];
const programSummaries: Array<Record<string, unknown>> = [];
const programDigests: Record<string, string> = {};

for (const { key, kind, program } of programs) {
  // 판정·프로그램 불변 대조용 digest (uid 제외 — 프로그램 내용만).
  const digestBody = {
    difficulty: program.difficulty,
    stage: program.stage,
    cycle: program.cycle,
    delta: program.delta,
    cloneCount: program.cloneCount,
    window: program.window,
    warnDeadline: program.warnDeadline,
    counter: program.counter,
    units: program.units.map((u) => ({
      id: u.id,
      entity: u.entity,
      warnStart: u.warnStart,
      warnFrames: u.warnFrames,
      wave: u.wave,
      activations: u.activations.map((a) => ({ start: a.start, frames: a.frames, damage: a.damage, segment: a.segment, role: a.role })),
    })),
  };
  programDigests[key] = createHash('sha256').update(JSON.stringify(digestBody)).digest('hex').slice(0, 16);

  const calls = simulateCalls(program);
  const callsByUnit = new Map<number, RawCall[]>();
  for (const c of calls) {
    const arr = callsByUnit.get(c.unit.uid) ?? [];
    arr.push(c);
    callsByUnit.set(c.unit.uid, arr);
  }

  let totalOnTime = 0;
  let totalDelayed = 0;
  let totalMissed = 0;
  let totalAfterEnd = 0;
  let totalDuplicates = 0;

  for (const unit of program.units) {
    if (unit.activations.length === 0) continue;
    const unitCalls = callsByUnit.get(unit.uid) ?? [];
    // 같은 시작 프레임의 활성(예: V1 폭발탄·파편)은 하나의 사건으로 묶는다.
    const starts: number[] = [];
    const byStart = new Map<number, number[]>();
    unit.activations.forEach((a, i) => {
      if (!byStart.has(a.start)) {
        byStart.set(a.start, []);
        starts.push(a.start);
      }
      byStart.get(a.start)!.push(i);
    });
    starts.sort((a, b) => a - b);

    const events: EventReport[] = starts.map((start) => {
      const idxs = byStart.get(start)!;
      const primary = idxs[0];
      const eventCalls = unitCalls.filter((c) => c.index === primary || idxs.includes(c.index));
      // 이 사건 시작 프레임에 호출된 횟수(중복 판정)
      const atStart = eventCalls.filter((c) => c.clock === start).length;
      const firstCall = eventCalls.length > 0 ? eventCalls[0] : null;
      const fireFrame = firstCall ? firstCall.clock : null;
      const lag = fireFrame === null ? null : fireFrame - start;
      const lastFrames = Math.max(...idxs.map((i) => unit.activations[i].frames));
      const afterEnd = fireFrame !== null && fireFrame >= start + lastFrames;
      const missed = fireFrame === null;
      return {
        unitUid: unit.uid,
        unitId: unit.id,
        entity: unit.entity,
        program: key,
        start,
        activationIndexes: idxs,
        primaryIndex: primary,
        fireFrame,
        lag,
        missed,
        firedAfterEnd: afterEnd,
        duplicateCallsAtStart: Math.max(0, atStart - 1),
      };
    });

    const onTime = events.filter((e) => e.lag === 0).length;
    const delayed = events.filter((e) => e.lag !== null && e.lag !== 0).length;
    const missed = events.filter((e) => e.missed).length;
    const afterEnd = events.filter((e) => e.firedAfterEnd).length;
    const duplicates = events.reduce((s, e) => s + e.duplicateCallsAtStart, 0);
    const maxLag = Math.max(0, ...events.map((e) => e.lag ?? 0));
    totalOnTime += onTime;
    totalDelayed += delayed;
    totalMissed += missed;
    totalAfterEnd += afterEnd;
    totalDuplicates += duplicates;
    unitReports.push({
      program: key,
      kind,
      uid: unit.uid,
      id: unit.id,
      entity: unit.entity,
      warnStart: unit.warnStart,
      activations: unit.activations.length,
      events: events.length,
      onTime,
      delayed,
      missed,
      firedAfterEnd: afterEnd,
      duplicates,
      maxLag,
      eventDetails: events,
    });
  }

  programSummaries.push({
    key,
    kind,
    window: program.window,
    units: program.units.length,
    activations: program.units.reduce((s, u) => s + u.activations.length, 0),
    events: unitReports.filter((u) => u.program === key).reduce((s, u) => s + u.events, 0),
    onTime: totalOnTime,
    delayed: totalDelayed,
    missed: totalMissed,
    firedAfterEnd: totalAfterEnd,
    duplicates: totalDuplicates,
    calls: calls.length,
    digest: programDigests[key],
  });
}

// 패턴별 계약 집계(활성 시작 "사건" 단위 + 활성 인덱스 단위 둘 다 기록).
interface PatternSummary {
  units: number;
  activations: number;
  events: number;
  onTime: number;
  delayed: number;
  missed: number;
  firedAfterEnd: number;
  duplicatesAtStart: number;
  sameStartGroupedActivations: number;
  maxLag: number;
  exampleEvents: Array<{ program: string; entity: string; start: number; activationIndexes: number[]; fireFrame: number | null; lag: number | null }>;
}

function summarizePattern(id: string): PatternSummary {
  const us = unitReports.filter((u) => u.id === id);
  const evs = us.flatMap((u) => u.eventDetails);
  const sameStartGrouped = us.reduce((s, u) => s + (u.activations - u.events), 0);
  return {
    units: us.length,
    activations: us.reduce((s, u) => s + u.activations, 0),
    events: evs.length,
    onTime: evs.filter((e) => e.lag === 0).length,
    delayed: evs.filter((e) => e.lag !== null && e.lag !== 0).length,
    missed: evs.filter((e) => e.missed).length,
    firedAfterEnd: evs.filter((e) => e.firedAfterEnd).length,
    duplicatesAtStart: evs.reduce((s, e) => s + e.duplicateCallsAtStart, 0),
    sameStartGroupedActivations: sameStartGrouped,
    maxLag: Math.max(0, ...evs.map((e) => e.lag ?? 0)),
    exampleEvents: evs.slice(0, 4).map((e) => ({
      program: e.program,
      entity: e.entity,
      start: e.start,
      activationIndexes: e.activationIndexes,
      fireFrame: e.fireFrame,
      lag: e.lag,
    })),
  };
}

const patterns = {
  C1: summarizePattern('C1'),
  G1: summarizePattern('G1'),
  V1: summarizePattern('V1'),
  M1: summarizePattern('M1'),
};

// 기존 SFX 쿨다운(60fps 환산 1f=16.6667ms)으로 의도적으로 억제되는 호출을 별도 집계한다.
// sound.ts: mirrorFire cooldown 90ms·voices 3 / mirrorFireClone cooldown 120ms·voices 2
function simulateCooldown(program: MirrorProgram): {
  rawCalls: number;
  audible: number;
  suppressed: number;
  suppressedSamples: Array<{ uid: number; id: string; entity: string; clock: number }>;
} {
  const fired = new Set<number>();
  const lastBySfx: Record<string, number> = {};
  let rawCalls = 0;
  let audible = 0;
  let suppressed = 0;
  const suppressedSamples: Array<{ uid: number; id: string; entity: string; clock: number }> = [];
  const events: Array<{ clock: number; unit: MirrorUnit }> = [];
  for (let clock = 1; clock <= program.window; clock += 1) {
    for (const unit of program.units) {
      if (LEGACY) {
        const index = mirrorActivationIndex(unit, clock);
        if (index < 0) continue;
        const key = unit.uid * 10 + index;
        if (fired.has(key)) continue;
        fired.add(key);
        events.push({ clock, unit });
      } else {
        const key = fireEventKey ? fireEventKey(unit, clock) : -1;
        if (key < 0) continue;
        if (fired.has(key)) continue;
        fired.add(key);
        events.push({ clock, unit });
      }
    }
  }
  for (const { clock, unit } of events) {
    rawCalls += 1;
    const name = unit.entity === 'body' ? 'mirrorFire' : 'mirrorFireClone';
    const cooldownF = (name === 'mirrorFire' ? 90 : 120) / (1000 / 60);
    const last = lastBySfx[name];
    if (last !== undefined && clock - last < cooldownF) {
      suppressed += 1;
      if (suppressedSamples.length < 20) suppressedSamples.push({ uid: unit.uid, id: unit.id, entity: unit.entity, clock });
      continue;
    }
    lastBySfx[name] = clock;
    audible += 1;
  }
  return { rawCalls, audible, suppressed, suppressedSamples };
}

const cooldownSummary = programs.map(({ key, program }) => ({ key, ...simulateCooldown(program) }));
const cooldownTotals = cooldownSummary.reduce((acc, c) => ({
  rawCalls: acc.rawCalls + c.rawCalls,
  audible: acc.audible + c.audible,
  suppressed: acc.suppressed + c.suppressed,
  programsWithSuppression: acc.programsWithSuppression + (c.suppressed > 0 ? 1 : 0),
}), { rawCalls: 0, audible: 0, suppressed: 0, programsWithSuppression: 0 });

// ── 계약 판정 ────────────────────────────────────────────────────────────────
const g1 = patterns.G1;
const v1 = patterns.V1;
const c1 = patterns.C1;
const m1 = patterns.M1;

const entitySoundMismatch = unitReports
  .filter((u) => u.id === 'G1' || u.id === 'C1' || u.id === 'V1' || u.id === 'M1')
  .flatMap((u) => u.eventDetails.map((e) => ({ entity: e.entity, unitEntity: u.entity, program: e.program })))
  .filter((e) => (e.entity === 'body') !== (e.unitEntity === 'body')).length;

const contracts = {
  // 합격 기준 8항 (GPT CMD-024)
  g1AllOnTime_278: g1.activations === 278 && g1.events === 278 && g1.onTime === 278 && g1.delayed === 0,
  g1DelayedZero: g1.delayed === 0,
  duplicatesZero: g1.duplicatesAtStart + v1.duplicatesAtStart + c1.duplicatesAtStart + m1.duplicatesAtStart === 0
    && unitReports.every((u) => u.duplicates === 0),
  afterEndZero: g1.firedAfterEnd + v1.firedAfterEnd + c1.firedAfterEnd + m1.firedAfterEnd === 0
    && unitReports.every((u) => u.firedAfterEnd === 0),
  v1SameStartDuplicateZero: v1.duplicatesAtStart === 0 && v1.sameStartGroupedActivations === v1.units && v1.events === v1.units,
  c1ContractMaintained: c1.events === c1.units && c1.activations === c1.units && c1.onTime === c1.units && c1.delayed === 0 && c1.missed === 0,
  m1ContractMaintained: m1.events === m1.activations && m1.onTime === m1.activations && m1.delayed === 0 && m1.missed === 0,
  g1EachBarOneEvent: g1.events === g1.activations && g1.units === 76,
  entitySoundDistinct: entitySoundMismatch === 0,
  missedZero: unitReports.every((u) => u.missed === 0),
  programCount: programs.length === 45,
};

const allPass = Object.values(contracts).every(Boolean);

const out = {
  generatedAt: new Date().toISOString(),
  mode: LEGACY ? 'legacy-before-fix' : 'after-fix',
  issue: 'MIRROR_G1_SFX_TIMING_CHECK_PENDING / CMD-20261225-024 P1',
  codeRefs: {
    sfxLoop: 'src/components/MirrorBattle.tsx 발사음 루프',
    helper: LEGACY ? 'legacy: mirrorActivationIndex(unit, s.clock) 첫 활성 인덱스' : 'mirrorFireEventKey(unit, s.clock) — 활성 시작 프레임 이벤트 키',
    cooldown: 'src/game/sound.ts mirrorFire 90ms·voices 3 / mirrorFireClone 120ms·voices 2 (60fps 환산)',
  },
  sourceCheck,
  contracts,
  allPass,
  patterns,
  cooldown: {
    totals: cooldownTotals,
    byProgram: cooldownSummary.filter((c) => c.suppressed > 0),
    note: '기존 쿨다운에 의한 의도적 억제(별도 집계). 지연·누락과 분리했다. 60fps 환산 가정(1f=16.667ms).',
  },
  programDigests,
  programSummaries,
  unitReports,
};

mkdirSync(dirname(join(ROOT, OUT)), { recursive: true });
writeFileSync(join(ROOT, OUT), JSON.stringify(out, null, 2));

console.log(`[${out.mode}] allPass=${allPass}`);
console.log('contracts', JSON.stringify(contracts));
console.log('patterns', JSON.stringify({ G1: patterns.G1, V1: patterns.V1, C1: patterns.C1, M1: patterns.M1 }, (k, v) => (k === 'exampleEvents' ? undefined : v)));
console.log('cooldown totals', JSON.stringify(cooldownTotals));
console.log('wrote', OUT);
if (!allPass) process.exitCode = 2;
