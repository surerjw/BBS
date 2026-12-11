/**
 * `twinThrow` `room` 준수 단위·회귀 테스트 (CMD-20261211-020, `Beta 4.2.9`).
 *
 * 실행: npm run test:gear-twin-room
 *
 * 검증
 *  A. `planTwinThrowWave` 순수 함수: room 0~16 × n 1~6 × 플레이어 좌/우.
 *     - 좌우 합계 <= min(room, 6), 차이 1 이하, room 1이면 플레이어 쪽 한 방향만, room>=4면 양쪽 2~3개.
 *  B. 실제 `spawnThrowWave` 호출: room 0~16마다 생성 수가 계획과 같고, 화면 투척 기어가 16을 넘지 않는다.
 *     - 생성된 기어의 각도 부호로 좌/우 배분을 직접 확인한다(부채는 baseAngle ± 0.52).
 *  C. twinThrow가 아닌 웨이브는 기존과 똑같이 `min(room, 6)`개를 낸다(회귀).
 *  D. 무한모드 8~12사이클 실제 케이스에서 상한 초과 0회·최대 16 이하(회귀).
 *
 * 주의: 이 파일은 엔진 계측이다. 사람이 실제로 피할 수 있는지의 증거가 아니다.
 */
import { ARENA } from '../src/game/types';
import {
  countThrownGears,
  createGearKnightState,
  planTwinThrowWave,
  spawnThrowWave,
  type GearKnightState,
  type GearMods,
} from '../src/game/gearKnight';
import { THROW_SOFT_CAP, runGearCase } from './gearEndlessHarness';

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

/* ─────────── A. planTwinThrowWave 단위 ─────────── */

for (let room = 0; room <= THROW_SOFT_CAP; room += 1) {
  for (let n = 1; n <= 6; n += 1) {
    for (const playerOnRight of [true, false]) {
      const plan = planTwinThrowWave(room, n, playerOnRight);
      const label = `plan room ${room} n ${n} ${playerOnRight ? 'R' : 'L'}`;
      eq(`${label}: total = left+right`, plan.total, plan.left + plan.right);
      check(`${label}: room 준수`, plan.total <= room, plan);
      check(`${label}: 총량 6 이하`, plan.total <= 6, plan);
      check(`${label}: 좌우 차 1 이하`, Math.abs(plan.left - plan.right) <= 1, plan);
      if (room === 0) eq(`${label}: 빈 화면이면 생성 0`, plan.total, 0);
      else check(`${label}: room이 있으면 최소 1개`, plan.total >= 1, plan);
      if (room === 1) {
        check(`${label}: room 1은 플레이어 쪽 한 방향`, playerOnRight
          ? plan.right === 1 && plan.left === 0
          : plan.left === 1 && plan.right === 0, plan);
      }
      if (room >= 2) check(`${label}: 양방향 생성`, plan.left > 0 && plan.right > 0, plan);
    }
  }
}

/* ─────────── B. 실제 spawnThrowWave: room 0~16 ─────────── */

const BOSS_X = ARENA.w / 2;
const BOSS_Y = 110;
const TWIN_MODS: GearMods = { twinThrow: true, extraThrows: 3 };

function fillGears(state: GearKnightState, count: number): void {
  for (let i = 0; i < count; i += 1) {
    state.thrown.push({
      x: -100 - i,
      y: -100,
      originX: BOSS_X,
      originY: BOSS_Y,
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

for (const playerX of [BOSS_X + 80, BOSS_X - 80]) {
  const playerY = 420;
  for (let room = 0; room <= THROW_SOFT_CAP; room += 1) {
    const before = THROW_SOFT_CAP - room;
    const state = createGearKnightState();
    fillGears(state, before);
    const count = state.thrown.length;
    spawnThrowWave(state, 'impossible', 8, BOSS_X, BOSS_Y, playerX, playerY, false, 0, TWIN_MODS);
    const added = state.thrown.length - count;
    const n = Math.min(room, 6);
    const plan = planTwinThrowWave(room, n, playerX >= BOSS_X);
    const label = `spawn room ${room} 플레이어 ${playerX >= BOSS_X ? '오른쪽' : '왼쪽'}`;
    eq(`${label}: 생성 수 = 계획`, added, plan.total);
    check(`${label}: 16 이하 유지`, countThrownGears(state.thrown) <= THROW_SOFT_CAP);
    // 좌우 배분을 각도로 확인: baseAngle 기준 부호가 side와 같다.
    const baseAngle = Math.atan2(playerY - BOSS_Y, playerX - BOSS_X);
    let left = 0;
    let right = 0;
    for (const g of state.thrown.slice(count)) {
      const a = Math.atan2(g.vy, g.vx) - baseAngle;
      if (a < 0) left += 1;
      else right += 1;
    }
    eq(`${label}: 왼쪽 부채 수`, left, plan.left);
    eq(`${label}: 오른쪽 부채 수`, right, plan.right);
  }
}

/* ─────────── C. twinThrow가 아닌 웨이브 회귀 ─────────── */

for (let room = 0; room <= THROW_SOFT_CAP; room += 1) {
  const before = THROW_SOFT_CAP - room;
  const state = createGearKnightState();
  fillGears(state, before);
  const count = state.thrown.length;
  spawnThrowWave(state, 'impossible', 8, BOSS_X, BOSS_Y, 240, 300, false, 0, { extraThrows: 3 });
  eq(`일반 웨이브 room ${room}: min(room, 6)개`, state.thrown.length - count, Math.min(room, 6));
  check(`일반 웨이브 room ${room}: 상한 유지`, countThrownGears(state.thrown) <= THROW_SOFT_CAP);
}

/* ─────────── D. 무한모드 실제 케이스 회귀 ─────────── */

const REGRESSION: Array<[number, number, number]> = [[8, 1, 1], [8, 3, 3], [12, 2, 2], [4, 3, 1]];
for (const [cycle, stage, seed] of REGRESSION) {
  const r = runGearCase({ cycle, stage, seed });
  const label = `${cycle}-${stage}-s${seed}`;
  eq(`${label}: 상한 초과 웨이브 0회`, r.throwWaves.filter((w) => w.capExceeded).length, 0);
  check(`${label}: 최대 동시 투척 기어 16 이하`, r.maxThrownGears <= THROW_SOFT_CAP, { max: r.maxThrownGears });
  check(`${label}: 모든 웨이브가 room 준수`, r.throwWaves.every((w) => w.added <= w.room), r.throwWaves.map((w) => [w.room, w.added]));
  check(`${label}: 웨이브 기록의 좌우 합 = 생성 수`, r.throwWaves.every((w) => !w.twin || w.added === (w.twinLeft ?? 0) + (w.twinRight ?? 0)));
}

if (failures.length > 0) {
  console.log(`\n❌ twinThrow room 준수 실패 ${failures.length}건 / 통과 ${passed}건`);
  for (const failure of failures) console.log(`  - ${failure}`);
  process.exit(1);
}
console.log(`✅ twinThrow room 준수 통과 ${passed}건`);
