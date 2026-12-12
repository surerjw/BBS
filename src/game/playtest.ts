import type { BattleLaunch } from './modes';

/**
 * 플레이테스트 **관찰 전용** 테스트 진입.
 *
 * 지금 허용하는 값은 셋이다.
 * - `8`·`10`·`12`: Gear Knight 무한모드 해당 사이클 1단계 (H-02~H-04)
 * - `rampage`: Void 최종 폭주만 (H-02·H-06)
 * - `mirror-rampage`: Mirror 불가능 최종 폭주만 (S3-B 검증용)
 * 근거: `docs/GEAR_KNIGHT_ENDLESS_PLAYTEST_DESIGN_8_12.md` §4, `docs/VOID_UNVERIFIED_ITEMS_CMD028.md` §3, GPT 승인(B → C).
 *
 * 계약 (두 종류 모두 같다)
 * 1. `recordTarget: 'none'` — 로컬 최고 기록(localStorage)과 서버 기록 모두 쓰지 않는다.
 * 2. 정식·최고 기록을 비교·갱신하지 않는다(읽기만 해도 결과 표시에 쓰지 않는다).
 * 3. 업적·해금·통계에 반영하지 않는다.
 * 4. 화면에 `TEST` 배지를 상시 표시한다.
 * 5. 허용값은 **문자열 그대로**만. 그 밖의 값과 파라미터 없음은 `null`이며, 그때 앱은 기존 타이틀 경로와 완전히 동일하게 동작한다.
 */
export const GEAR_PLAYTEST_CYCLES = [8, 10, 12] as const;
export type GearPlaytestCycle = (typeof GEAR_PLAYTEST_CYCLES)[number];

/** Void 최종 폭주만 관찰하는 테스트 진입 값. 유일한 허용 문자열이다. */
export const VOID_RAMPAGE_PLAYTEST_VALUE = 'rampage';
/** Mirror 최종 폭주만 관찰하는 테스트 진입 값. */
export const MIRROR_RAMPAGE_PLAYTEST_VALUE = 'mirror-rampage';

/** `?playtest=` 값 하나를 사이클로 해석한다. 허용 목록 밖이면 `null`. */
export function parsePlaytestCycle(raw: string | null): GearPlaytestCycle | null {
  if (raw === null) return null;
  return GEAR_PLAYTEST_CYCLES.find((cycle) => String(cycle) === raw) ?? null;
}

/**
 * 페이지의 쿼리 문자열을 테스트 진입 기술서로 바꾼다.
 * 테스트 진입이 아니면 `null` — 호출부는 이때 기존 타이틀 화면을 그대로 쓴다.
 */
export function parsePlaytestLaunch(search: string): BattleLaunch | null {
  const params = new URLSearchParams(search);
  // 같은 파라미터가 여러 번 온 입력은 해석이 모호하므로 거부한다(어느 쪽이 의도인지 알 수 없다).
  const values = params.getAll('playtest');
  if (values.length !== 1) return null;
  const raw = values[0];

  if (raw === VOID_RAMPAGE_PLAYTEST_VALUE) {
    return {
      bossId: 'void',
      mode: 'impossible',
      difficulty: 'impossible',
      playtest: { kind: 'void-rampage' },
    };
  }

  if (raw === MIRROR_RAMPAGE_PLAYTEST_VALUE) {
    return {
      bossId: 'mirror',
      mode: 'impossible',
      difficulty: 'impossible',
      playtest: { kind: 'mirror-rampage' },
    };
  }

  const cycle = parsePlaytestCycle(raw);
  if (cycle === null) return null;
  return {
    bossId: 'gearknight',
    mode: 'endless',
    difficulty: 'impossible',
    playtest: { kind: 'gearknight-cycle', startCycle: cycle },
  };
}
