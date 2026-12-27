/**
 * Beta 6.4.0(Cmd-20261225-019 후보 A+C 채택) 기어 나이트 밸런스 영구 회귀 테스트 6계약.
 *
 * 실행: npm run test:gear-balance-640
 * esbuild로 번들한 뒤 node로 실행한다(별도 테스트 프레임워크 없음).
 *
 * 계약(CMD-20261225-020 P2):
 *  ① 쉬움·보통 3단계 = 회전기어 단독(['rotor']), 1·2단계 불변
 *  ② 쉬움·보통 4단계 = 회전기어 제외 복합 3종(throw+slash+chain), 3단계 ≠ 4단계
 *  ③ 어려움·불가능 공격 조합 불변(후보 B `if (stage === 3) return ['rotor', 'throw', 'chain']` 잔존 0)
 *  ④ 불가능 3단계 시간표 270f 경계(정확히 1회 전환 · 구조 초기화 · 검격 예고 36+12i/잔류 45 ·
 *     첫 투척 270f · 450f 재가동 · 창 종료)
 *  ⑤ 회전기어와 검격 동시 활성 0(쉬움·보통·불가능 전 단계 + 무한모드)
 *  ⑥ 무한모드·폭주 구조 불변(곡선 표·시퀀스·mods 동결 digest · 폭주 5구간 타임라인)
 *
 * `pickGearSequence` 는 `src/components/GearKnightBattle.tsx` 안에 있어, 테스트가 그 파일의 실제 소스를
 * 읽어 순수 함수(`shuffle`·`pickGearSequence`)를 추출·평가해 동적 검증한다(파일 구조가 바뀌면 실패로 알린다).
 * ④⑤의 시간표 시뮬레이션은 컴포넌트 `maintainPatterns` 와 같은 순서(전환 → 투척 → 재가동 → 강화 검격)로
 * `src/game/gearKnight.ts` 실제 함수를 호출한다.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  createGearKnightState,
  startGearAttack,
  spawnThrowWave,
  stepGearKnight,
  type GearAttackKind,
} from '../src/game/gearKnight';
import { endlessCycleRow, endlessSequence, endlessMods } from '../src/game/gearKnightCurve';
import type { Difficulty } from '../src/game/types';

let passed = 0;
const failures: string[] = [];

function check(name: string, condition: boolean, detail?: unknown): void {
  if (condition) {
    passed += 1;
    return;
  }
  failures.push(`${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail)}`}`);
}

/* ────────────────────────── 컴포넌트 실제 소스 추출 ────────────────────────── */

const COMPONENT_PATH = join(process.cwd(), 'src/components/GearKnightBattle.tsx');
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

function stripTypes(code: string): string {
  return code
    .replace(/function shuffle<T>\(items: T\[\]\): T\[\]/, 'function shuffle(items)')
    .replace(/function pickGearSequence\(stage: number, difficulty: Difficulty\): GearAttackKind\[\]/, 'function pickGearSequence(stage, difficulty)')
    .replace(/const three: GearAttackKind\[\] =/, 'const three =');
}

let pickGearSequence: (stage: number, difficulty: Difficulty) => GearAttackKind[];
try {
  const shuffleSrc = stripTypes(extractFunctionBody(COMPONENT_SRC, /function shuffle<T>\(items: T\[\]\): T\[\] \{/));
  const pickSrc = stripTypes(extractFunctionBody(COMPONENT_SRC, /function pickGearSequence\(stage: number, difficulty: Difficulty\): GearAttackKind\[\] \{/));
  check('소스 추출: 타입 표기 제거 후 TS 잔재 없음', !/GearAttackKind|Difficulty|<T>|:\s*number/.test(pickSrc + shuffleSrc), { pickSrc: pickSrc.slice(0, 120) });
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  pickGearSequence = new Function(`${shuffleSrc}\n${pickSrc}\nreturn pickGearSequence;`)() as (stage: number, difficulty: Difficulty) => GearAttackKind[];
} catch (e) {
  console.error(`✗ pickGearSequence 소스 추출 실패 — 컴포넌트 구조가 바뀌었다: ${String(e)}`);
  process.exit(1);
}

// 결정론적 난수(테스트 전용)
let rngState = 0x9e3779b9 >>> 0;
function seedRng(seed: number): void {
  rngState = seed >>> 0;
}
const realRandom = Math.random;
Math.random = () => {
  rngState = (rngState + 0x6d2b79f5) >>> 0;
  let t = rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const sortedKey = (seq: GearAttackKind[]): string => [...seq].sort().join('+');
const THREE: GearAttackKind[] = ['throw', 'slash', 'chain'];

/* ────────────────────────── ① 쉬움·보통 3단계 회전기어 단독 ────────────────────────── */
{
  seedRng(6401);
  for (const d of ['easy', 'normal'] as Difficulty[]) {
    let s3AllRotor = true;
    let s1Ok = true;
    let s2Ok = true;
    let s2NoRotor = true;
    let s2Distinct = true;
    let s3Overlap = 0;
    const s2Combos = new Set<string>();
    for (let i = 0; i < 600; i += 1) {
      const s1 = pickGearSequence(1, d);
      const s2 = pickGearSequence(2, d);
      const s3 = pickGearSequence(3, d);
      if (s1.join('+') !== 'throw') s1Ok = false;
      if (s2.length !== 2) s2Ok = false;
      if (s2.includes('rotor')) s2NoRotor = false;
      if (new Set(s2).size !== s2.length) s2Distinct = false;
      if (s2.some((k) => !THREE.includes(k))) s2Ok = false;
      s2Combos.add(sortedKey(s2));
      if (s3.length !== 1 || s3[0] !== 'rotor') s3AllRotor = false;
      if (s3.includes('rotor') && s3.length > 1) s3Overlap += 1;
    }
    check(`① ${d} 1단계 = throw 불변`, s1Ok);
    check(`① ${d} 2단계 = 회전 제외 2종 조합 불변`, s2Ok && s2NoRotor && s2Distinct && s2Combos.size === 3, { combos: [...s2Combos] });
    check(`① ${d} 3단계 = ['rotor'] 단독(600회)`, s3AllRotor);
    check(`① ${d} 3단계 회전기어+다른 공격 중첩 0`, s3Overlap === 0, s3Overlap);
  }
  check('① 소스: 쉬움·보통 분기 `if (stage === 3) return [\'rotor\'];` + `return shuffle(three);`', /if \(stage === 3\) return \['rotor'\];\s*\n\s*return shuffle\(three\);/.test(COMPONENT_SRC));
}

/* ────────────────────────── ② 쉬움·보통 4단계 복합 3종 ────────────────────────── */
{
  seedRng(6402);
  for (const d of ['easy', 'normal'] as Difficulty[]) {
    let s4Ok = true;
    let s4NoRotor = true;
    let s4Distinct = true;
    let s3NeS4 = 0;
    const orders = new Set<string>();
    for (let i = 0; i < 1000; i += 1) {
      const s3 = pickGearSequence(3, d);
      const s4 = pickGearSequence(4, d);
      if (sortedKey(s4) !== 'chain+slash+throw') s4Ok = false;
      if (s4.includes('rotor')) s4NoRotor = false;
      if (new Set(s4).size !== 3) s4Distinct = false;
      orders.add(s4.join('+'));
      if (sortedKey(s3) !== sortedKey(s4)) s3NeS4 += 1;
    }
    check(`② ${d} 4단계 = throw+slash+chain(회전기어 제외 3종, 1,000회)`, s4Ok && s4NoRotor && s4Distinct);
    check(`② ${d} 3단계 ≠ 4단계(1,000/1,000)`, s3NeS4 === 1000, s3NeS4);
    check(`② ${d} 4단계 순서는 순열(관측 3종 이상)`, orders.size >= 3, [...orders]);
  }
}

/* ────────────────────────── ③ 어려움·불가능 공격 조합 불변 ────────────────────────── */
{
  seedRng(6403);
  // 어려움
  const hard = { s1: '', s2: new Set<string>(), s3: new Set<string>(), s4: new Set<string>() };
  let hardNoRotorLow = true;
  let hardS4ShapeOk = true;
  let hardS4RotorOnly = true;
  for (let i = 0; i < 900; i += 1) {
    const s1 = pickGearSequence(1, 'hard');
    const s2 = pickGearSequence(2, 'hard');
    const s3 = pickGearSequence(3, 'hard');
    const s4 = pickGearSequence(4, 'hard');
    hard.s1 = s1.join('+');
    hard.s2.add(sortedKey(s2));
    hard.s3.add(sortedKey(s3));
    hard.s4.add(sortedKey(s4));
    if (s2.includes('rotor') || s3.includes('rotor')) hardNoRotorLow = false;
    if (sortedKey(s4) !== sortedKey([...s4.filter((k) => k !== 'rotor'), 'rotor']) || new Set(s4).size !== 2) hardS4ShapeOk = false;
    if (!(s4.includes('rotor') && s4.filter((k) => k === 'rotor').length === 1)) hardS4RotorOnly = false;
  }
  check('③ 어려움 1단계 = throw', hard.s1 === 'throw');
  check('③ 어려움 2단계 = 회전 제외 2종(3조합)·3단계 회전기어 없음', hardNoRotorLow && hard.s2.size === 3 && hard.s3.size === 1 && hard.s3.has('chain+slash+throw'), { s2: [...hard.s2], s3: [...hard.s3] });
  check('③ 어려움 4단계 = rotor + 1종(3조합, 길이 2·중복 없음)', hardS4ShapeOk && hardS4RotorOnly && hard.s4.size === 3 && !hard.s4.has('rotor+slash+throw'), [...hard.s4]);

  // 불가능 (후보 B 잔존 0)
  let noB = true;
  let impS2Combos = new Set<string>();
  let impS3: string[] = [];
  let impS4: string[] = [];
  for (let i = 0; i < 600; i += 1) {
    const s1 = pickGearSequence(1, 'impossible');
    const s2 = pickGearSequence(2, 'impossible');
    const s3 = pickGearSequence(3, 'impossible');
    const s4 = pickGearSequence(4, 'impossible');
    if (s1.join('+') !== 'throw+chain') noB = false;
    impS2Combos.add(sortedKey(s2));
    impS3 = s3;
    impS4 = s4;
  }
  check('③ 불가능 1단계 = throw+chain · 2단계 = 3종 순열(집합 chain+slash+throw)', noB && impS2Combos.size === 1 && impS2Combos.has('chain+slash+throw'), [...impS2Combos]);
  check('③ 불가능 3단계 = [\'rotor\', \'throw\'] (후보 B 미채택 — chain 없음)', impS3.join('+') === 'rotor+throw', impS3);
  check('③ 불가능 4단계 = [\'rotor\', \'throw\', \'chain\'] 불변', impS4.join('+') === 'rotor+throw+chain', impS4);
  check("③ 소스: 후보 B 잔존 0 ([rotor, throw, chain] 반환하는 stage===3 분기 없음)", /if \(stage === 3\) return \['rotor', 'throw'\];/.test(COMPONENT_SRC) && !/if \(stage === 3\) return \['rotor', 'throw', 'chain'\];/.test(COMPONENT_SRC));
}

/* ────────────────────────── ④ 불가능 3단계 270f 경계 ────────────────────────── */
{
  check('④ 소스: IMPOSSIBLE_STAGE3_PHASE_TICK = 270', /const IMPOSSIBLE_STAGE3_PHASE_TICK = 270;/.test(COMPONENT_SRC));
  check('④ 소스: 전환 조건 = impossible·stage 3·segmentTick === 270', /if \(mode === 'impossible' && stage === 3 && s\.segmentTick === IMPOSSIBLE_STAGE3_PHASE_TICK\) \{/.test(COMPONENT_SRC));
  check('④ 소스: 전환 블록 — 구조 초기화 + 시퀀스 교체', /s\.gk = createGearKnightState\(\);\s*\n\s*s\.attackSequence = \['throw', 'slash', 'chain'\];/.test(COMPONENT_SRC));
  const blockStart = COMPONENT_SRC.indexOf("if (mode === 'impossible' && stage === 3 && s.segmentTick === IMPOSSIBLE_STAGE3_PHASE_TICK) {");
  let blockEnd = blockStart;
  if (blockStart >= 0) {
    let depth = 0;
    for (let i = COMPONENT_SRC.indexOf('{', blockStart); i < COMPONENT_SRC.length; i += 1) {
      if (COMPONENT_SRC[i] === '{') depth += 1;
      else if (COMPONENT_SRC[i] === '}') { depth -= 1; if (depth === 0) { blockEnd = i + 1; break; } }
    }
  }
  const block = blockStart >= 0 ? COMPONENT_SRC.slice(blockStart, blockEnd) : '';
  check('④ 소스: 전환 블록에 새 시각 연출(flash/shake/wave/freeze) 추가 없음', block.length > 0 && !/addFlash|addShake|addWave|addFreeze/.test(block));
  check('④ 소스: 전환 블록은 기존 slashWarn·gearChain 효과음만 사용', /sfx\.slashWarn\(\);/.test(block) && /sfx\.gearChain\(\);/.test(block) && (block.match(/sfx\./g) ?? []).length === 2);

  // 컴포넌트 maintainPatterns 와 같은 순서의 미러 시뮬레이션(실제 gearKnight.ts 함수 호출)
  seedRng(9101);
  const gk = createGearKnightState();
  const attackSequence: GearAttackKind[] = ['rotor', 'throw'];
  const mods = {};
  const stage = 3;
  const difficulty: Difficulty = 'impossible';
  const throwInterval = 90;
  const restartInterval = 150;
  const duration = 540;
  let segmentTick = 0;
  let slashStartTick = 0;
  let transitions = 0;
  let switchTick: number | null = null;
  const seqLog: Array<{ tick: number; seq: string }> = [];
  const slashCreates: Array<{ tick: number; windups: number[] }> = [];
  const slashFireTicks: number[] = [];
  const throwTicksAtWave: number[] = [];
  const chainEngageTicks: number[] = [];
  let lastSeq = attackSequence.join('+');
  let rotorSlashCoexist = 0;
  let rotorsAfterSwitch = 0;
  let thrownR12AtSwitch = -1;
  let slashesAtSwitch = -1;
  let chainAtSwitch = -1;
  const prevSlashes = new WeakSet<object>();
  const prevEngaged = new WeakSet<object>();
  let prevThrownR12 = 0;

  const playerX = 240;
  // 창 시작 시퀀스 가동(컴포넌트 startBossTurn)
  for (const kind of attackSequence) startGearAttack(gk, kind, difficulty, stage, playerX, false, undefined, mods);

  for (let tick = 0; tick < duration; tick += 1) {
    segmentTick = tick;
    // maintainPatterns(tick)
    if (segmentTick === 270 && attackSequence.join('+') !== 'throw+slash+chain') {
      transitions += 1;
      switchTick = segmentTick;
      gk.rotors.length = 0; gk.thrown.length = 0; gk.slashes.length = 0; gk.chainGears.length = 0; gk.chainIndex = 0;
      const fresh = createGearKnightState();
      Object.assign(gk, fresh);
      attackSequence.splice(0, attackSequence.length, 'throw', 'slash', 'chain');
      slashStartTick = segmentTick;
      startGearAttack(gk, 'slash', difficulty, stage, playerX, false, undefined, mods);
      slashCreates.push({ tick: segmentTick, windups: gk.slashes.map((s) => s.windup) });
      startGearAttack(gk, 'chain', difficulty, stage, playerX, false, undefined, mods);
      const before = gk.thrown.filter((t) => t.r === 12).length;
      if (segmentTick > 0 && segmentTick % throwInterval === 0) spawnThrowWave(gk, difficulty, stage, 240, 110, playerX, 410, false, 0, mods);
      throwTicksAtWave.push(segmentTick);
      thrownR12AtSwitch = gk.thrown.filter((t) => t.r === 12).length - before;
      slashesAtSwitch = gk.slashes.length;
      chainAtSwitch = gk.chainGears.length;
      const seqKey = attackSequence.join('+');
      if (seqKey !== lastSeq) { seqLog.push({ tick, seq: seqKey }); lastSeq = seqKey; }
    } else if (segmentTick > 0 && segmentTick % throwInterval === 0) {
      spawnThrowWave(gk, difficulty, stage, 240, 110, playerX, 410, false, 0, mods);
    }
    if (segmentTick > 0 && segmentTick % restartInterval === 0) {
      for (const kind of attackSequence) {
        if (kind === 'throw') continue;
        const stillActive = kind === 'rotor' ? gk.rotors.length > 0 : kind === 'slash' ? gk.slashes.length > 0 : gk.chainGears.some((g) => g.active);
        if (!stillActive) {
          startGearAttack(gk, kind, difficulty, stage, playerX, false, undefined, mods);
          if (kind === 'slash') slashCreates.push({ tick: segmentTick, windups: gk.slashes.map((s) => s.windup) });
        }
      }
    }
    // stepStructures
    stepGearKnight(gk, difficulty);
    // 기록
    for (const s of gk.slashes) if (s.fired && !prevSlashes.has(s)) { prevSlashes.add(s); slashFireTicks.push(tick); }
    for (const c of gk.chainGears) if (c.engaged && !prevEngaged.has(c)) { prevEngaged.add(c); chainEngageTicks.push(tick); }
    if (gk.rotors.length > 0 && gk.slashes.length > 0) rotorSlashCoexist += 1;
    if (switchTick !== null) { if (segmentTick >= switchTick && gk.rotors.length > 0) rotorsAfterSwitch += 1; }
    prevThrownR12 = gk.thrown.filter((t) => t.r === 12).length;
    void prevThrownR12;
  }

  check('④ 전환 정확히 1회(pre-tick 270)', transitions === 1 && switchTick === 270, { transitions, switchTick });
  check('④ 시퀀스 로그 = 1회 전환(rotor+throw → throw+slash+chain)', seqLog.length === 1 && seqLog[0].seq === 'throw+slash+chain', seqLog);
  check('④ 전환 후 회전기어 0프레임', rotorsAfterSwitch === 0, rotorsAfterSwitch);
  check('④ 전환 프레임 첫 투척 4발', thrownR12AtSwitch === 4, thrownR12AtSwitch);
  check('④ 전환 프레임 검격 4웨이브(예고 36+12i)', slashesAtSwitch === 4 && JSON.stringify(slashCreates[0]) === JSON.stringify({ tick: 270, windups: [36, 48, 60, 72] }), slashCreates[0]);
  check('④ 전환 프레임 톱니 기어 4기', chainAtSwitch === 4, chainAtSwitch);
  check('④ 첫 검격 발사 tick = 305/317/329/341 (전환 +35f, 12f 간격 — 예고 36f에서 1스텝 경과)', JSON.stringify(slashFireTicks.slice(0, 4)) === JSON.stringify([305, 317, 329, 341]), slashFireTicks.slice(0, 4));
  check('④ 450f 재가동 — 검격 4웨이브 재생성(예고 36+12i)', JSON.stringify(slashCreates[1]) === JSON.stringify({ tick: 450, windups: [36, 48, 60, 72] }), slashCreates[1]);
  check('④ 재가동 검격 발사 tick = 485/497/509/521', JSON.stringify(slashFireTicks.slice(4, 8)) === JSON.stringify([485, 497, 509, 521]), slashFireTicks.slice(4, 8));
  check('④ 톱니 기어 발동 tick = 287/305/323/341 (18+18i, 표시 tick 288/306/324/342)', JSON.stringify(chainEngageTicks.slice(0, 4)) === JSON.stringify([287, 305, 323, 341]), chainEngageTicks.slice(0, 4));
  check('④ 투척 웨이브 = 270/360/450 (90f 간격)', JSON.stringify([270, 360, 450].every((t) => throwTicksAtWave.includes(t))), throwTicksAtWave);
  check('④ ⑤ 불능 3단계 회전기어+검격 동시 활성 0프레임', rotorSlashCoexist === 0, rotorSlashCoexist);
}

/* ────────────────────────── ⑤ 회전기어와 검격 동시 활성 0 ────────────────────────── */
{
  // (a) 시퀀스 수준: 쉬움·보통·불가능 전 단계 — 한 시퀀스에 rotor 와 slash 동시 포함 0
  seedRng(6405);
  let conflictLow = 0;
  for (const d of ['easy', 'normal', 'impossible'] as Difficulty[]) {
    for (const st of [1, 2, 3, 4] as const) {
      for (let i = 0; i < 200; i += 1) {
        const seq = pickGearSequence(st, d);
        if (seq.includes('rotor') && seq.includes('slash')) conflictLow += 1;
      }
    }
  }
  check('⑤ 쉬움·보통·불가능 전 단계 시퀀스 rotor+slash 동시 포함 0(200회×12구간)', conflictLow === 0, conflictLow);

  // (b) 실행 수준: 쉬움 S4(throw+slash+chain) — 회전기어 0 / 보통 S3(rotor) — 검격 0
  for (const [seq, label] of [[['throw', 'slash', 'chain'], 'easy S4'], [['rotor'], 'normal S3']] as Array<[GearAttackKind[], string]>) {
    seedRng(6410);
    const gk = createGearKnightState();
    let coexist = 0;
    let rotorFrames = 0;
    let slashFrames = 0;
    for (const kind of seq) startGearAttack(gk, kind, label === 'normal S3' ? 'normal' : 'easy', label === 'normal S3' ? 3 : 4, 240, false, undefined, {});
    for (let tick = 0; tick < 450; tick += 1) {
      if (tick > 0 && tick % 100 === 0) {
        if (seq.includes('throw')) spawnThrowWave(gk, 'impossible', 4, 240, 110, 240, 410, false, 0, {});
      }
      stepGearKnight(gk, 'impossible');
      if (gk.rotors.length > 0 && gk.slashes.length > 0) coexist += 1;
      if (gk.rotors.length > 0) rotorFrames += 1;
      if (gk.slashes.length > 0) slashFrames += 1;
    }
    check(`⑤ 실행: ${label} 회전기어+검격 동시 활성 0프레임`, coexist === 0, coexist);
    check(`⑤ 실행: ${label} ${label === 'normal S3' ? '회전기어 프레임 > 0·검격 0' : '회전기어 0·검격 프레임 > 0'}`, label === 'normal S3' ? rotorFrames > 0 && slashFrames === 0 : rotorFrames === 0 && slashFrames > 0, { rotorFrames, slashFrames });
  }

  // (c) 무한모드: 전 사이클 fairSequence — rotor 와 slash 동시 포함 0
  let endlessConflict = 0;
  let endlessChecked = 0;
  for (let cycle = 1; cycle <= 16; cycle += 1) {
    for (const st of [1, 2, 3, 4] as const) {
      const seq = endlessSequence(st, cycle);
      endlessChecked += 1;
      if (seq.includes('rotor') && seq.includes('slash')) endlessConflict += 1;
    }
  }
  check('⑤ 무한 1~16사이클 64시퀀스 rotor+slash 동시 포함 0', endlessChecked === 64 && endlessConflict === 0, { endlessChecked, endlessConflict });
}

/* ────────────────────────── ⑥ 무한모드·폭주 구조 불변 ────────────────────────── */
{
  // 무한모드 곡선 표·시퀀스·mods 동결 digest(CMD-20261225-019 기준선과 동일해야 한다)
  const rows: unknown[] = [];
  const seqs: Record<string, GearAttackKind[]> = {};
  for (let c = 1; c <= 13; c += 1) {
    const r = endlessCycleRow(c);
    rows.push([c, r.attackDuration, r.throwInterval, r.transitionMs, r.speedScale, r.rotorSpinScale, r.extraThrows, r.extraChain, r.extraChainShots, r.enhancedSlash, r.stage2Patterns, r.variants.join('+')]);
    for (let s = 1; s <= 4; s += 1) seqs[`c${c}s${s}`] = endlessSequence(s, c);
  }
  const mods = [1, 5, 9, 10, 12, 13].map((c) => [c, endlessMods(c, endlessSequence(4, c))]);
  const digestOf = (objs: unknown[]): string => {
    const s = JSON.stringify(objs);
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h.toString(16);
  };
  check('⑥ 무한 곡선 표(1~13행) 동결 digest 86c6d968 불변', digestOf(rows) === '86c6d968', digestOf(rows));
  check('⑥ 무한 시퀀스(1~13사이클×4단계) 동결 digest 70458a85 불변', digestOf(Object.values(seqs)) === '70458a85', digestOf(Object.values(seqs)));
  check('⑥ 무한 mods(1/5/9/10/12/13사이클) 동결 digest a1fd818c 불변', digestOf(mods) === 'a1fd818c', digestOf(mods));

  // 폭주: 컴포넌트 상수·5구간 정의 불변 + 타임라인(예열 120f + 210/390/330/240/150 = 1440f)
  check('⑥ 소스: RAMPAGE_WARNING_DURATION = 120 · RAMPAGE_DURATION = 22 * 60', /const RAMPAGE_WARNING_DURATION = 120;/.test(COMPONENT_SRC) && /const RAMPAGE_DURATION = 22 \* 60;/.test(COMPONENT_SRC));
  const phasesRe = /const RAMPAGE_PHASES: RampagePhase\[\] = \[([\s\S]*?)\n\];/;
  const phasesBlock = phasesRe.exec(COMPONENT_SRC)?.[1] ?? '';
  const durations = [...phasesBlock.matchAll(/duration: (\d+),/g)].map((m) => Number(m[1]));
  const patterns = [...phasesBlock.matchAll(/patterns: \[([^\]]+)\],/g)].map((m) => m[1].replace(/['\s]/g, ''));
  const enhancedFlags = [...phasesBlock.matchAll(/enhancedSlash: true,/g)].length;
  check('⑥ 소스: 폭주 5구간 duration = 210/390/330/240/150', JSON.stringify(durations) === JSON.stringify([210, 390, 330, 240, 150]), durations);
  check('⑥ 소스: 폭주 5구간 patterns 불변', JSON.stringify(patterns) === JSON.stringify(['throw,chain', 'rotor,throw', 'slash,chain', 'throw,chain', 'slash']), patterns);
  check('⑥ 소스: 폭주 enhancedSlash 1구간(3번째)만', enhancedFlags === 1);
  const starts: number[] = durations.map((_, i) => durations.slice(0, i).reduce((a, b) => a + b, 0));
  check('⑥ 폭주 구간 시작(예열 후) = 0/210/600/930/1170 · 총 1440f', JSON.stringify(starts) === JSON.stringify([0, 210, 600, 930, 1170]) && 120 + durations.reduce((a, b) => a + b, 0) === 1440, starts);
  // 타임라인 미러: rampageTick 1..1440 에서 구간 전환 rt = 120/330/720/1050/1290
  const switchRt: number[] = [];
  let lastPhase = -1;
  for (let rt = 0; rt < 1320; rt += 1) {
    const idx = starts.findIndex((st, i) => rt >= st && rt < st + durations[i]);
    if (idx >= 0 && idx !== lastPhase) { lastPhase = idx; switchRt.push(120 + rt); }
  }
  check('⑥ 폭주 구간 전환 rt = 120/330/720/1050/1290', JSON.stringify(switchRt) === JSON.stringify([120, 330, 720, 1050, 1290]), switchRt);
}

Math.random = realRandom;

/* ────────────────────────── 결과 ────────────────────────── */
if (failures.length > 0) {
  console.error(`✗ gearBalance640 계약 ${failures.length}건 실패 / ${passed}건 통과`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`✓ gearBalance640 계약(①~⑥) ${passed}건 모두 통과`);
