/**
 * Gear Knight 무한모드 8~12사이클 재계측 회귀 테스트 (CMD-20261211-019).
 *
 * 실행: npm run test:gear-endless-812
 *
 * 검증 범위 (게임 코드·표·버전 무변경, 계측 도구만 추가)
 * - `twinThrow`가 `room`을 지키는 구조(CMD-20261211-020): room 0~16 전 구간에서 실제 `spawnThrowWave`가
 *   만드는 개수·좌우 배분·상한 초과 여부를 게임 코드 직접 호출로 고정한다. 총량은 `min(room, 6)`, 초과 0.
 * - 8~12사이클 표·구성: 패턴 순서, 회전기어 단계의 `twinThrow` 차단·`forceThrows`, 630f 창.
 * - 하네스 웨이브 기록 정합: `expectedAdded === added`, `overRoom = added - room`, 초과 조건 1:1.
 * - 실측 고정값: 8-1·12-2·9-2 (시드 1·2)의 웨이브 수·초과 횟수·최대 동시 기어.
 * - 시드 결정론: 같은 시드 두 번 실행이 완전히 같은 웨이브 기록을 낸다.
 *
 * 주의: 통과는 "사람이 실제로 피할 수 있다"는 증거가 아니다. 엔진 계측이다.
 */
import { ARENA } from '../src/game/types';
import {
  CHAIN_BULLET_RADIUS,
  countThrownGears,
  createGearKnightState,
  planTwinThrowWave,
  spawnThrowWave,
  type GearMods,
} from '../src/game/gearKnight';
import { endlessCycleRow, endlessMods, endlessSequence } from '../src/game/gearKnightCurve';
import { THROW_SOFT_CAP, planRow, runGearCase, type ThrowWaveRecord } from './gearEndlessHarness';

let passed = 0;
const failures: string[] = [];

function check(name: string, condition: boolean, detail?: unknown): void {
  if (condition) {
    passed += 1;
    return;
  }
  failures.push(`${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail)}`}`);
}

function eq(name: string, actual: number, expected: number): void {
  check(name, actual === expected, { actual, expected });
}

/* ─────────── 1. 게임 코드 직접 호출: twinThrow의 room 준수 ─────────── */

/** `state.thrown`에 일반 투척 기어를 `count`개 채운다(r=12, 화면 밖). */
function fillGears(state: ReturnType<typeof createGearKnightState>, count: number): void {
  for (let i = 0; i < count; i += 1) {
    state.thrown.push({
      x: -100 - i,
      y: -100,
      originX: ARENA.w / 2,
      originY: 110,
      vx: 0,
      vy: 0,
      r: 12,
      spin: 0,
      spinSpeed: 0.15,
      outFrames: 9999,
      age: 0,
      returning: false,
      hitCooldown: 0,
    });
  }
}

const TWIN_MODS: GearMods = { twinThrow: true, extraThrows: 3 };
const SIDE_SUM: number[] = [];

for (let room = 0; room <= THROW_SOFT_CAP; room += 1) {
  const before = THROW_SOFT_CAP - room;
  const state = createGearKnightState();
  fillGears(state, before);
  const added = (() => {
    const count = state.thrown.length;
    spawnThrowWave(state, 'impossible', 8, ARENA.w / 2, 110, 240, 300, false, 0, TWIN_MODS);
    return state.thrown.length - count;
  })();
  const n = Math.min(room, 6);
  const expected = room === 0 ? 0 : Math.min(room, Math.max(2, Math.min(3, Math.ceil(n / 2))) * 2);
  eq(`twinThrow room ${room}: 생성 ${expected}개`, added, expected);
  eq(`twinThrow room ${room}: 생성 후 기어`, countThrownGears(state.thrown), before + added);
  check(`twinThrow room ${room}: room을 넘지 않는다`, added <= room, { room, added });
  check(`twinThrow room ${room}: 상한 16을 넘지 않는다`, countThrownGears(state.thrown) <= THROW_SOFT_CAP, { room, after: countThrownGears(state.thrown) });
  if (room > 0) SIDE_SUM.push(added);
}
eq('twinThrow 이론 최대 생성 후 기어는 16(room 16)', THROW_SOFT_CAP + 0, 16);
eq('twinThrow 총량 상한은 6', Math.max(...SIDE_SUM), 6);

// 좌우 배분: room 1은 플레이어 쪽 한 방향만, room 2~는 양방향, 남는 1개는 플레이어 쪽에 준다.
for (const room of [1, 2, 3, 4, 5, 6, 16]) {
  for (const playerOnRight of [true, false]) {
    const n = Math.min(room, 6);
    const plan = planTwinThrowWave(room, n, playerOnRight);
    check(`좌우배분 room ${room}(${playerOnRight ? '오른쪽' : '왼쪽'}): 합계 room 준수`, plan.total <= room, plan);
    eq(`좌우배분 room ${room}(${playerOnRight ? '오른쪽' : '왼쪽'}): left+right=total`, plan.left + plan.right, plan.total);
    if (room === 1) check(`좌우배분 room 1: 플레이어 쪽 한 방향만`, playerOnRight ? plan.right === 1 && plan.left === 0 : plan.left === 1 && plan.right === 0, plan);
    if (room >= 2 && room <= 6) check(`좌우배분 room ${room}: 최대-최소 차 1 이하`, Math.abs(plan.left - plan.right) <= 1, plan);
    if (room >= 2) check(`좌우배분 room ${room}: 양방향 모두 생성`, plan.left > 0 && plan.right > 0, plan);
    if (room >= 4) check(`좌우배분 room ${room}: 한쪽당 2~3개`, Math.min(plan.left, plan.right) >= 2 && Math.max(plan.left, plan.right) <= 3, plan);
  }
}

// 대조: twinThrow가 아닌 웨이브는 room을 넘지 않는다(extraThrows 3 → 목표 6).
for (let room = 0; room <= THROW_SOFT_CAP; room += 1) {
  const before = THROW_SOFT_CAP - room;
  const state = createGearKnightState();
  fillGears(state, before);
  const count = state.thrown.length;
  spawnThrowWave(state, 'impossible', 8, ARENA.w / 2, 110, 240, 300, false, 0, { extraThrows: 3 });
  const added = state.thrown.length - count;
  eq(`일반 웨이브 room ${room}: 생성 ${Math.min(room, 6)}개`, added, Math.min(room, 6));
  check(`일반 웨이브 room ${room}: 상한을 넘지 않는다`, countThrownGears(state.thrown) <= THROW_SOFT_CAP);
}

// 톱니 탄환은 room 계산에 들어가지 않는다(Beta 4.2.7).
{
  const state = createGearKnightState();
  fillGears(state, 4);
  for (let i = 0; i < 40; i += 1) {
    state.thrown.push({
      x: 480 + i, y: 480 + i, originX: 0, originY: 0, vx: 0, vy: 0, r: CHAIN_BULLET_RADIUS,
      spin: 0, spinSpeed: 0, outFrames: 9999, age: 0, returning: false, hitCooldown: 0,
    });
  }
  const count = countThrownGears(state.thrown);
  eq('톱니 탄환 40발은 투척 기어 수에 들어가지 않는다', count, 4);
  spawnThrowWave(state, 'impossible', 8, ARENA.w / 2, 110, 240, 300, false, 0, { extraThrows: 3 });
  eq('톱니가 가득해도 일반 웨이브 room은 12 → 6개 생성', state.thrown.length - 44, 6);
}

/* ───────────────────────── 2. 8~12사이클 표·구성 ───────────────────────── */

const EXPECTED_812: Record<string, { window: number; interval: number; seq: string; twin: boolean; force?: number }> = {
  '8-1': { window: 630, interval: 70, seq: 'throw+slash', twin: true },
  '8-2': { window: 630, interval: 70, seq: 'throw+chain', twin: true },
  '8-3': { window: 630, interval: 70, seq: 'throw+slash+chain', twin: true },
  '8-4': { window: 630, interval: 70, seq: 'rotor+chain', twin: false, force: 3 },
  '9-1': { window: 630, interval: 70, seq: 'throw+chain', twin: true },
  '9-2': { window: 630, interval: 70, seq: 'slash+chain', twin: true },
  '9-3': { window: 630, interval: 70, seq: 'throw+slash+chain', twin: true },
  '9-4': { window: 630, interval: 70, seq: 'rotor+throw+chain', twin: false, force: 3 },
  '10-1': { window: 630, interval: 70, seq: 'throw+slash', twin: true },
  '10-2': { window: 630, interval: 70, seq: 'throw+slash+chain', twin: true },
  '10-3': { window: 630, interval: 70, seq: 'throw+slash+chain', twin: true },
  '10-4': { window: 630, interval: 70, seq: 'rotor+throw', twin: false, force: 3 },
  '11-1': { window: 630, interval: 70, seq: 'throw+chain', twin: true },
  '11-2': { window: 630, interval: 70, seq: 'throw+slash+chain', twin: true },
  '11-3': { window: 630, interval: 70, seq: 'throw+slash+chain', twin: true },
  '11-4': { window: 630, interval: 70, seq: 'rotor+chain', twin: false, force: 3 },
  '12-1': { window: 630, interval: 70, seq: 'throw+slash', twin: true },
  '12-2': { window: 630, interval: 70, seq: 'throw+slash+chain', twin: true },
  '12-3': { window: 630, interval: 70, seq: 'throw+slash+chain', twin: true },
  '12-4': { window: 630, interval: 70, seq: 'rotor+throw+chain', twin: false, force: 3 },
};

for (const cycle of [8, 9, 10, 11, 12]) {
  const row = endlessCycleRow(cycle);
  eq(`${cycle}사이클 공격 창 630f`, row.attackDuration, 630);
  eq(`${cycle}사이클 투척 간격 70f`, row.throwInterval, 70);
  eq(`${cycle}사이클 extraThrows 3`, row.extraThrows, 3);
  eq(`${cycle}사이클 extraChainShots 2`, row.extraChainShots, 2);
  check(`${cycle}사이클 enhancedSlash`, row.enhancedSlash === true);
  for (const stage of [1, 2, 3, 4]) {
    const key = `${cycle}-${stage}`;
    const expected = EXPECTED_812[key];
    const plan = planRow(cycle, stage);
    check(`${key} 패턴 순서 ${expected.seq}`, plan.sequence.join('+') === expected.seq, plan.sequence);
    eq(`${key} 공격 창`, plan.attackDuration, expected.window);
    eq(`${key} 투척 간격`, plan.throwInterval, expected.interval);
    check(`${key} twinThrow ${expected.twin ? '적용' : '차단'}`, (plan.mods.twinThrow === true) === expected.twin, plan.mods);
    if (expected.force !== undefined) eq(`${key} forceThrows ${expected.force}`, plan.mods.forceThrows ?? -1, expected.force);
    check(`${key} 회전기어 단계는 검격을 쓰지 않는다`, plan.sequence.includes('rotor') ? !plan.sequence.includes('slash') : true);
  }
}

eq('13사이클은 12사이클 행을 재사용한다', endlessCycleRow(13).transitionMs, endlessCycleRow(12).transitionMs);
eq('14사이클도 12사이클 행을 재사용한다', endlessCycleRow(14).attackDuration, 630);
check('13사이클 4단계는 구성이 회전한다', endlessSequence(4, 13).join('+') !== endlessSequence(4, 12).join('+'));

/* ─────────────── 3. 하네스 웨이브 기록 정합 + 실측 고정값 ─────────────── */

function waveChecks(label: string, waves: ThrowWaveRecord[]): void {
  for (const w of waves) {
    eq(`${label} t${w.tick} 웨이브 expectedAdded == added`, w.expectedAdded, w.added);
    eq(`${label} t${w.tick} overRoom = added - room`, w.overRoom, w.added - w.room);
    check(`${label} t${w.tick} 웨이브는 room을 넘지 않는다`, w.added <= w.room, { room: w.room, added: w.added });
    check(`${label} t${w.tick} 상한 16 초과 없음`, !w.capExceeded, { room: w.room, after: w.gearsAfter });
    check(`${label} t${w.tick} 초과분 0`, w.overCap <= 0, w.overCap);
    if (w.twin) eq(`${label} t${w.tick} twin은 좌+우 합계`, w.added, w.suppressed ? 0 : (w.twinLeft as number) + (w.twinRight as number));
    else check(`${label} t${w.tick} 일반 웨이브는 room 준수`, w.added <= w.room);
  }
}

{
  const r = runGearCase({ cycle: 8, stage: 1, seed: 1 });
  eq('8-1-s1 웨이브 9회(70f 간격)', r.throwWaves.length, 9);
  eq('8-1-s1 첫 웨이브는 화면이 비어 room 16', r.throwWaves[0].room, 16);
  eq('8-1-s1 첫 웨이브 6개', r.throwWaves[0].added, 6);
  check('8-1-s1 모든 웨이브가 twinThrow', r.throwWaves.every((w) => w.twin));
  eq('8-1-s1 상한 초과 웨이브 0회', r.throwWaves.filter((w) => w.capExceeded).length, 0);
  eq('8-1-s1 최대 동시 투척 기어 16', r.maxThrownGears, 16);
  eq('8-1-s1 창당 투척 기어 47', r.stats.gears, 47);
  eq('8-1-s1 억제 0', r.stats.throwSuppressed, 0);
  waveChecks('8-1-s1', r.throwWaves);
}

{
  const r = runGearCase({ cycle: 12, stage: 2, seed: 2 });
  eq('12-2-s2 웨이브 9회', r.throwWaves.length, 9);
  eq('12-2-s2 상한 초과 웨이브 0회', r.throwWaves.filter((w) => w.capExceeded).length, 0);
  eq('12-2-s2 최대 동시 투척 기어 16', r.maxThrownGears, 16);
  eq('12-2-s2 16 초과 프레임 0', r.frames_records.filter((f) => f.thrownGears > THROW_SOFT_CAP).length, 0);
  waveChecks('12-2-s2', r.throwWaves);
}

{
  const r = runGearCase({ cycle: 9, stage: 2, seed: 1 });
  eq('9-2는 구성에 throw가 없어 웨이브 0회', r.throwWaves.length, 0);
  eq('9-2 최대 동시 투척 기어 0', r.maxThrownGears, 0);
  check('9-2 표에는 twinThrow가 켜져 있다', planRow(9, 2).mods.twinThrow === true);
}

{
  const r = runGearCase({ cycle: 9, stage: 4, seed: 1 });
  check('회전기어 단계(9-4)는 twinThrow가 꺼져 있다', r.throwWaves.every((w) => !w.twin));
  eq('9-4 forceThrows 3 → 웨이브당 3개', r.throwWaves[1].added, 3);
  eq('9-4 웨이브 9회 × 3개 = 창당 27개', r.stats.gears, 27);
  waveChecks('9-4-s1', r.throwWaves);
}

/* ───────────────────────── 4. 시드 결정론 ───────────────────────── */

{
  const a = runGearCase({ cycle: 8, stage: 3, seed: 3 });
  const b = runGearCase({ cycle: 8, stage: 3, seed: 3 });
  check('같은 시드는 같은 웨이브 기록을 낸다', JSON.stringify(a.throwWaves) === JSON.stringify(b.throwWaves));
  check('같은 시드는 같은 피격 기록을 낸다', JSON.stringify(a.hits) === JSON.stringify(b.hits));
  eq('8-3-s3 최대 동시 투척 기어 16', a.maxThrownGears, 16);
  eq('8-3-s3 상한 초과 웨이브 0회', a.throwWaves.filter((w) => w.capExceeded).length, 0);
}

{
  // 사이클·단계 조합이 같으면 다른 사이클에서도 결과가 같아야 한다(표 기반 결정론).
  const strip = (waves: ThrowWaveRecord[]): string => JSON.stringify(waves.map(({ cycle, stage, ...rest }) => rest));
  const a1 = runGearCase({ cycle: 9, stage: 1, seed: 2 });
  const b1 = runGearCase({ cycle: 11, stage: 1, seed: 2 });
  check('9-1과 11-1은 같은 조건이라 같은 웨이브 기록', strip(a1.throwWaves) === strip(b1.throwWaves));
  const a2 = runGearCase({ cycle: 9, stage: 3, seed: 2 });
  const b2 = runGearCase({ cycle: 11, stage: 3, seed: 2 });
  check('9-3과 11-3은 같은 조건이라 같은 웨이브 기록', strip(a2.throwWaves) === strip(b2.throwWaves));
}

/* ───────────────────────── 결과 ───────────────────────── */

if (failures.length > 0) {
  console.log(`\n❌ Gear Knight 8~12사이클 재계측 실패 ${failures.length}건 / 통과 ${passed}건`);
  for (const failure of failures) console.log(`  - ${failure}`);
  process.exit(1);
}
console.log(`✅ Gear Knight 8~12사이클 재계측 통과 ${passed}건`);
