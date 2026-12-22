/**
 * 고정 60 업데이트/s 페이싱 (CMD-20261222-004 P0 격리 후보).
 *
 * - rAF timestamp 기반 단조 Δt를 누적해 1/60s(16.666…ms)마다 정확히 1 게임 스텝을 허용한다.
 * - rAF당 **최대 1 스텝**(90/120/144Hz에서 과속 금지, 소수 잔여 보존으로 평균 60 업데이트/s 수렴).
 * - 30Hz처럼 rAF 자체가 60Hz 미만이면 최대 1스텝 정책상 업데이트율도 rAF rate(≈30/s)로 느려진다(기존 정책 유지).
 * - 큰 지연(stall·탭 복귀)에서는 Δt를 한 스텝으로 제한하고 backlog를 쌓지 않는다(몰아서 진행 금지).
 * - 첫 rAF는 즉시 1스텝(기존 60Hz 루프의 첫 프레임 동작과 동일).
 * - pause/hidden/새 전투/게임키 변경 시 reset()으로 시간 기준·잔여 초기화.
 */
export const FIXED_STEP_HZ = 60;
export const FIXED_STEP_MS = 1000 / FIXED_STEP_HZ;

export interface FramePacer {
  /** 시간 기준·누적 잔여 초기화. 다음 shouldStep이 첫 프레임처럼 1스텝을 허용한다. */
  reset(): void;
  /** 이번 rAF에서 게임 스텝 1회를 진행할지. */
  shouldStep(now: number | undefined): boolean;
  /** 디버그·테스트용 누적 잔여(ms) */
  residualMs(): number;
}

export interface FramePacerOptions {
  /** 60Hz 타임스탬프 지터(±0.5ms) 흡수 여유. */
  toleranceMs?: number;
  /** 큰 지연 판정: 이 배수를 넘는 Δt는 한 스텝으로 제한(backlog 폐기). */
  maxDeltaSteps?: number;
}

export function createFramePacer(hz = FIXED_STEP_HZ, options: FramePacerOptions = {}): FramePacer {
  const step = 1000 / hz;
  const tolerance = Math.min(0.25, step * 0.02);
  const maxDelta = step * (options.maxDeltaSteps ?? 4);
  let last: number | null = null;
  let acc = 0;

  return {
    reset() {
      last = null;
      acc = 0;
    },
    shouldStep(now) {
      // timestamp 없는 호출(구형 테스트 하네스)은 1콜=1스텝으로 호환
      if (typeof now !== 'number' || !Number.isFinite(now)) return true;
      if (last === null) {
        last = now;
        acc = 0;
        return true;
      }
      let dt = now - last;
      last = now;
      if (dt <= 0) return false; // 역행/동일 timestamp: 스텝 없음(누적 없음)
      if (dt > maxDelta) dt = step; // 긴 stall/탭 복귀: 몰아서 진행 금지, 한 스텝분만
      acc += dt;
      if (acc + tolerance >= step) {
        acc -= step;
        if (acc < 0) acc = 0;
        // rAF당 최대 1스텝: 남은 잔여가 다시 한 스텝을 넘지 않도록 상한(backlog 방지)
        const cap = Math.max(0, step - tolerance);
        if (acc > cap) acc = cap;
        return true;
      }
      return false;
    },
    residualMs() {
      return acc;
    },
  };
}
