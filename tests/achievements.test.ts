/**
 * `src/game/achievementTrackers.ts` · `src/lib/achievements.ts` 단위 테스트.
 *
 * 실행: npm run test:achievements
 *
 * 검증 범위(CMD-20261211-007)
 * - 회전기어 내부 누적 · 피해 이후 구간 무효 · 구간 교체 · 일시정지 제외 · 연습/난이도 제외
 * - 거리 밴드 경계(119/121/169/171) · 밴드 이탈 초기화 · 일시정지 정지 · 무피격 복구 불가
 * - 크로노 폭주 진입 HP 캡처
 * - 저장소: 획득·재획득(최초 시각 보존)·새로고침 보존·손상 파일 백업
 */
import {
  ACHIEVEMENT_THRESHOLDS,
  createChronoRampageTracker,
  createRotorTracker,
  createVoidBandTracker,
  evaluateChronoAchievement,
  evaluateGearRotorAchievement,
  evaluateVoidAchievement,
  isVoidBandDistance,
} from '../src/game/achievementTrackers';
import {
  ACHIEVEMENTS_BACKUP_KEY,
  ACHIEVEMENTS_KEY,
  getAchievement,
  grantAchievement,
  resetAchievementCache,
  unlockedAchievements,
} from '../src/lib/achievements';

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

// ── localStorage 가짜 구현 ───────────────────────────────────────────────
class FakeStorage {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.has(key) ? (this.map.get(key) as string) : null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, String(value));
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  clear(): void {
    this.map.clear();
  }
  keys(): string[] {
    return [...this.map.keys()];
  }
  raw(key: string): string | null {
    return this.getItem(key);
  }
}

const fakeStorage = new FakeStorage();
(globalThis as unknown as { localStorage: FakeStorage }).localStorage = fakeStorage;

// ── H-02 회전기어 누적 ──────────────────────────────────────────────────
const rotorA = { id: 'rotorA' };
const rotorB = { id: 'rotorB' };

{
  const tracker = createRotorTracker();
  for (let i = 0; i < 600; i += 1) {
    tracker.step({ inside: true, active: true, segmentKey: rotorA, hpLostThisFrame: false });
  }
  const result = tracker.result();
  equal('내부 600프레임 = 10초', result.insideMs, 10000);
  equal('기준값', ACHIEVEMENT_THRESHOLDS.gearRotorInsideMs, 10000);
  equal(
    '불가능·클리어 → 지급 조건',
    evaluateGearRotorAchievement({ isPractice: false, outcome: 'victory', difficulty: 'impossible' }, result.insideMs),
    true,
  );
  equal(
    '어려움은 제외',
    evaluateGearRotorAchievement({ isPractice: false, outcome: 'victory', difficulty: 'hard' }, result.insideMs),
    false,
  );
  equal(
    '패배는 제외',
    evaluateGearRotorAchievement({ isPractice: false, outcome: 'defeat', difficulty: 'impossible' }, result.insideMs),
    false,
  );
  equal(
    '연습모드 제외',
    evaluateGearRotorAchievement({ isPractice: true, outcome: 'victory', difficulty: 'impossible' }, result.insideMs),
    false,
  );
  equal(
    '임계 직전(9.98초) 미지급',
    evaluateGearRotorAchievement({ isPractice: false, outcome: 'victory', difficulty: 'impossible' }, 9980),
    false,
  );
}

{
  // 피해 프레임부터 그 구간만 무효, 앞선 누적 유지.
  const tracker = createRotorTracker();
  for (let i = 0; i < 120; i += 1) {
    tracker.step({ inside: true, active: true, segmentKey: rotorA, hpLostThisFrame: false });
  }
  tracker.step({ inside: true, active: true, segmentKey: rotorA, hpLostThisFrame: true });
  for (let i = 0; i < 100; i += 1) {
    tracker.step({ inside: true, active: true, segmentKey: rotorA, hpLostThisFrame: false });
  }
  equal('피해 이후 같은 구간 무효', tracker.result().insideFrames, 120);

  // 같은 구간에서 계속 있어도 누적되지 않는다.
  for (let i = 0; i < 300; i += 1) {
    tracker.step({ inside: true, active: true, segmentKey: rotorA, hpLostThisFrame: false });
  }
  equal('무효 구간 유지', tracker.result().insideFrames, 120);

  // 새 회전기어 구간은 다시 유효하다.
  for (let i = 0; i < 300; i += 1) {
    tracker.step({ inside: true, active: true, segmentKey: rotorB, hpLostThisFrame: false });
  }
  equal('다음 구간은 유효', tracker.result().insideFrames, 420);
}

{
  const tracker = createRotorTracker();
  for (let i = 0; i < 300; i += 1) {
    tracker.step({ inside: false, active: true, segmentKey: rotorA, hpLostThisFrame: false });
  }
  equal('위험 고리(내부 아님) 누적 0', tracker.result().insideFrames, 0);

  const noRotor = createRotorTracker();
  for (let i = 0; i < 600; i += 1) {
    noRotor.step({ inside: true, active: true, segmentKey: null, hpLostThisFrame: false });
  }
  equal('회전기어 없는 단계 누적 0', noRotor.result().insideFrames, 0);

  // 패턴 취소: 회전기어가 화면을 떠난 뒤 다음 회전기어가 와도 누적은 유지된다.
  const canceled = createRotorTracker();
  for (let i = 0; i < 300; i += 1) {
    canceled.step({ inside: true, active: true, segmentKey: rotorA, hpLostThisFrame: false });
  }
  for (let i = 0; i < 60; i += 1) {
    canceled.step({ inside: false, active: true, segmentKey: null, hpLostThisFrame: false });
  }
  for (let i = 0; i < 300; i += 1) {
    canceled.step({ inside: true, active: true, segmentKey: rotorB, hpLostThisFrame: false });
  }
  equal('패턴 취소 후 새 구간 합산', canceled.result().insideFrames, 600);

  const paused = createRotorTracker();
  for (let i = 0; i < 600; i += 1) {
    paused.step({ inside: true, active: false, segmentKey: rotorA, hpLostThisFrame: false });
  }
  equal('일시정지·탭 비활성 누적 0', paused.result().insideFrames, 0);
}

// ── H-03 보이드 거리 밴드 ───────────────────────────────────────────────
equal('밴드 하한 120 포함', isVoidBandDistance(120), true);
equal('밴드 하한 119 제외', isVoidBandDistance(119), false);
equal('밴드 상한 170 포함', isVoidBandDistance(170), true);
equal('밴드 상한 171 제외', isVoidBandDistance(171), false);
equal('밴드 내부 121', isVoidBandDistance(121), true);
equal('밴드 내부 169', isVoidBandDistance(169), true);

{
  const tracker = createVoidBandTracker();
  for (let i = 0; i < 450; i += 1) {
    tracker.step({ inBand: true, active: true, damaged: false });
  }
  const result = tracker.result();
  equal('450프레임 = 7.5초', result.holdMs, 7500);
  equal('무피격 클리어 → 지급', evaluateVoidAchievement(
    { isPractice: false, outcome: 'victory', difficulty: 'hard' },
    result.bestHoldMs,
    result.everDamaged,
  ), true);
  equal('불가능 미적용', evaluateVoidAchievement(
    { isPractice: false, outcome: 'victory', difficulty: 'impossible' },
    result.bestHoldMs,
    result.everDamaged,
  ), false);
}

{
  const tracker = createVoidBandTracker();
  for (let i = 0; i < 300; i += 1) tracker.step({ inBand: true, active: true, damaged: false });
  tracker.step({ inBand: false, active: true, damaged: false });
  for (let i = 0; i < 200; i += 1) tracker.step({ inBand: true, active: true, damaged: false });
  const result = tracker.result();
  equal('이탈 시 연속 타이머 초기화(최고 300)', result.bestHoldMs, 5000);
  equal('이탈 복귀만으로는 미지급', evaluateVoidAchievement(
    { isPractice: false, outcome: 'victory', difficulty: 'hard' },
    result.bestHoldMs,
    result.everDamaged,
  ), false);
}

{
  const tracker = createVoidBandTracker();
  for (let i = 0; i < 450; i += 1) tracker.step({ inBand: true, active: true, damaged: false });
  tracker.step({ inBand: true, active: true, damaged: true });
  for (let i = 0; i < 450; i += 1) tracker.step({ inBand: true, active: true, damaged: false });
  const result = tracker.result();
  equal('피격 후 무피격 실패 확정', result.everDamaged, true);
  equal('피격 후 클리어 미지급', evaluateVoidAchievement(
    { isPractice: false, outcome: 'victory', difficulty: 'hard' },
    result.bestHoldMs,
    result.everDamaged,
  ), false);
  equal('연습모드 미지급', evaluateVoidAchievement(
    { isPractice: true, outcome: 'victory', difficulty: 'hard' },
    7500,
    false,
  ), false);
}

{
  const tracker = createVoidBandTracker();
  for (let i = 0; i < 200; i += 1) tracker.step({ inBand: true, active: true, damaged: false });
  // 일시정지 5초: 프레임이 진행되지 않으므로 타이머가 끊기지도, 늘지도 않는다.
  for (let i = 0; i < 300; i += 1) tracker.step({ inBand: false, active: false, damaged: false });
  for (let i = 0; i < 250; i += 1) tracker.step({ inBand: true, active: true, damaged: false });
  equal('일시정지 중 정지', tracker.result().holdMs, 7500);
}

// ── H-01 크로노 폭주 진입 ───────────────────────────────────────────────
{
  const tracker = createChronoRampageTracker();
  tracker.onRampageEntry(1);
  tracker.onRampageEntry(3); // 두 번째 호출은 무시(진입 시점 1회 캡처)
  equal('폭주 진입 HP 1 캡처', tracker.result().hpAtRampageEntry, 1);
  equal('HP 1 + 불가능 + 클리어 → 지급', evaluateChronoAchievement(
    { isPractice: false, outcome: 'victory', difficulty: 'impossible' },
    1,
  ), true);
  equal('HP 2는 미지급', evaluateChronoAchievement(
    { isPractice: false, outcome: 'victory', difficulty: 'impossible' },
    2,
  ), false);
  equal('폭주 미진입(null) 미지급', evaluateChronoAchievement(
    { isPractice: false, outcome: 'victory', difficulty: 'impossible' },
    null,
  ), false);
  equal('연습모드 미지급', evaluateChronoAchievement(
    { isPractice: true, outcome: 'victory', difficulty: 'impossible' },
    1,
  ), false);
  equal('패배 미지급', evaluateChronoAchievement(
    { isPractice: false, outcome: 'defeat', difficulty: 'impossible' },
    1,
  ), false);
}

// ── 저장소 ──────────────────────────────────────────────────────────────
fakeStorage.clear();
resetAchievementCache();
equal('처음에는 획득 없음', getAchievement('gear.rotorPerfect'), null);

const first = grantAchievement({
  id: 'gear.rotorPerfect',
  bossId: 'gearknight',
  difficulty: 'impossible',
  metric: { key: 'rotorInsideMs', value: 10050, threshold: 10000 },
  run: { survivalMs: 123000, cycle: 1, stage: 4, outcome: 'victory' },
});
equal('최초 획득', first.granted, true);
check('localStorage에 저장', fakeStorage.raw(ACHIEVEMENTS_KEY) !== null);

// 새로고침: 모듈 캐시를 비우고 디스크에서 다시 읽는다.
resetAchievementCache();
const reloaded = getAchievement('gear.rotorPerfect');
equal('새로고침 후 보존', reloaded?.metric.value, 10050);
const firstUnlockedAt = reloaded?.firstUnlockedAt;

const again = grantAchievement({
  id: 'gear.rotorPerfect',
  bossId: 'gearknight',
  difficulty: 'impossible',
  metric: { key: 'rotorInsideMs', value: 10020, threshold: 10000 },
  run: { survivalMs: 130000, cycle: 1, stage: 4, outcome: 'victory' },
});
equal('재획득은 신규 아님', again.granted, false);
equal('더 낮은 지표는 갱신 안 함', again.unlock.metric.value, 10050);
equal('최초 획득 시각 보존', again.unlock.firstUnlockedAt, firstUnlockedAt);

const better = grantAchievement({
  id: 'gear.rotorPerfect',
  bossId: 'gearknight',
  difficulty: 'impossible',
  metric: { key: 'rotorInsideMs', value: 15000, threshold: 10000 },
  run: { survivalMs: 140000, cycle: 1, stage: 4, outcome: 'victory' },
});
equal('더 좋은 지표는 갱신', better.unlock.metric.value, 15000);
equal('갱신해도 최초 시각 유지', better.unlock.firstUnlockedAt, firstUnlockedAt);

// 다른 업적과 정렬
grantAchievement({
  id: 'chrono.cycle12.cleared',
  bossId: 'chrono',
  difficulty: 'impossible',
  metric: { key: 'cycle12SurvivalMs', value: 534000, threshold: 12 },
  run: { survivalMs: 534000, cycle: 12, stage: 4, outcome: 'victory' },
});
resetAchievementCache();
const list = unlockedAchievements();
equal('획득 목록 개수', list.length, 2);
equal('표시 순서(기어 → 크로노 12클리어)', list.map((entry) => entry.id).join(','), 'gear.rotorPerfect,chrono.cycle12.cleared');

// 손상 파일: 덮어쓰기 전에 원문을 백업한다.
fakeStorage.setItem(ACHIEVEMENTS_KEY, '{broken json');
resetAchievementCache();
equal('손상 파일은 빈 목록', getAchievement('gear.rotorPerfect'), null);
equal('손상 원문 백업', fakeStorage.raw(ACHIEVEMENTS_BACKUP_KEY), '{broken json');
grantAchievement({
  id: 'void.eventHorizon',
  bossId: 'void',
  difficulty: 'hard',
  metric: { key: 'voidBandHoldMs', value: 7600, threshold: 7500 },
  run: { survivalMs: 90000, cycle: 1, stage: 4, outcome: 'victory' },
});
check('손상 후에도 새 업적 저장', fakeStorage.raw(ACHIEVEMENTS_KEY)?.includes('void.eventHorizon') === true);

// localStorage가 없는 환경(사생활 모드)에서도 획득은 동작한다.
delete (globalThis as unknown as { localStorage?: FakeStorage }).localStorage;
resetAchievementCache();
const memoryGrant = grantAchievement({
  id: 'chrono.hp1RampageClear',
  bossId: 'chrono',
  difficulty: 'impossible',
  metric: { key: 'hpAtRampageEntry', value: 1, threshold: 1 },
  run: { survivalMs: 210000, cycle: 1, stage: 4, outcome: 'victory' },
});
equal('localStorage 없이도 획득', memoryGrant.granted, true);
equal('메모리에서 조회', getAchievement('chrono.hp1RampageClear')?.metric.value, 1);

// ── 결과 ────────────────────────────────────────────────────────────────
if (failures.length > 0) {
  console.error(`\n✗ achievements 테스트 실패 ${failures.length}건 / 통과 ${passed}건`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log(`✓ achievements 테스트 통과 ${passed}건`);
