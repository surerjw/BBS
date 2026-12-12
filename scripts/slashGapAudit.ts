/**
 * 기어 나이트 검격 웨이브 간격·위험 대역 감사 (조사 전용, 코드 변경 없음).
 *
 * 질문(GPT 지시): 65px 최소 간격 규칙이 모든 난이도에서 "안전한 빈 구간"을 보장하는가?
 * - 판정 반폭 = width/2 + 플레이어 반지름(7)
 * - easy 폭 63 → 반폭 38.5, normal 49 → 31.5, hard·impossible 39 → 26.5
 *
 * 실행: npm run report:slash-gap-audit
 */
import { ARENA } from '../src/game/types';
import { SLASH_WAVE_MIN_GAP, planSlashPositions } from '../src/game/gearKnight';

const PLAYER_RADIUS = 7;
const TRIALS = 20000;

const cases = [
  { label: 'easy', waves: 2, width: 63 },
  { label: 'normal', waves: 3, width: 49 },
  { label: 'hard', waves: 4, width: 39 },
  { label: 'impossible', waves: 4, width: 39 },
];

type Row = {
  label: string;
  waves: number;
  bandHalf: number;
  bandWidth: number;
  minGapSeen: number;
  maxGapSeen: number;
  meanGap: number;
  gapBelowBand: number; // 중심 간격 < 두 위험 대역 폭 합(= 대역 겹침)
  overlapTrials: number; // 대역이 겹친 판 수
  worstOverlap: number;
  minFreeAcrossWindow: number; // 조준 창 안에서 비어 있는 가장 좁은 틈(있으면)
  freeGapMedian: number;
  windowCoverageMean: number;
};

const rows: Row[] = [];

for (const item of cases) {
  const bandHalf = item.width / 2 + PLAYER_RADIUS;
  const bandWidth = bandHalf * 2;
  let minGapSeen = Infinity;
  let maxGapSeen = 0;
  let gapSum = 0;
  let gapCount = 0;
  let overlapTrials = 0;
  let worstOverlap = 0;
  const freeGaps: number[] = [];
  let coverageSum = 0;

  for (const playerX of [240, 100, 380]) {
    for (let trial = 0; trial < TRIALS / 3; trial += 1) {
      const positions = planSlashPositions(item.waves, true, playerX, SLASH_WAVE_MIN_GAP);
      const sorted = [...positions].sort((a, b) => a - b);
      for (let i = 1; i < sorted.length; i += 1) {
        const gap = sorted[i] - sorted[i - 1];
        minGapSeen = Math.min(minGapSeen, gap);
        maxGapSeen = Math.max(maxGapSeen, gap);
        gapSum += gap;
        gapCount += 1;
      }
      // 대역 겹침: 이웃 중심 간격이 두 반폭의 합보다 작은가
      for (let i = 1; i < sorted.length; i += 1) {
        const gap = sorted[i] - sorted[i - 1];
        if (gap < bandWidth) {
          overlapTrials += 1;
          worstOverlap = Math.max(worstOverlap, bandWidth - gap);
        }
      }
      // 조준 창(플레이어 ±150, 0~480 클램프) 안의 빈 구간
      const windowLo = Math.max(0, Math.min(ARENA.w, playerX - 150));
      const windowHi = Math.max(0, Math.min(ARENA.w, playerX + 150));
      const intervals = sorted.map((pos) => [pos - bandHalf, pos + bandHalf]);
      // 창 안에서 위험하지 않은 x 구간을 훑는다(1px 격자).
      let freeStart: number | null = null;
      let narrowest = Infinity;
      let covered = 0;
      for (let x = windowLo; x <= windowHi; x += 1) {
        const danger = intervals.some(([lo, hi]) => x >= lo && x <= hi);
        if (danger) {
          covered += 1;
          if (freeStart !== null) {
            narrowest = Math.min(narrowest, x - freeStart);
            freeStart = null;
          }
        } else if (freeStart === null) {
          freeStart = x;
        }
      }
      if (freeStart !== null) narrowest = Math.min(narrowest, windowHi - freeStart + 1);
      freeGaps.push(narrowest === Infinity ? 0 : narrowest);
      coverageSum += covered / Math.max(1, windowHi - windowLo + 1);
    }
  }

  freeGaps.sort((a, b) => a - b);
  rows.push({
    label: item.label,
    waves: item.waves,
    bandHalf,
    bandWidth,
    minGapSeen,
    maxGapSeen,
    meanGap: gapSum / Math.max(1, gapCount),
    gapBelowBand: bandWidth,
    overlapTrials,
    worstOverlap,
    minFreeAcrossWindow: freeGaps[0],
    freeGapMedian: freeGaps[Math.floor(freeGaps.length / 2)],
    windowCoverageMean: coverageSum / (TRIALS * 1),
  });
}

console.log('기어 나이트 검격 감사 — planSlashPositions 직접 호출, 수직(조준) 검격, 플레이어 x 240/100/380');
console.log(`시도 ${TRIALS}회(난이도별), 플레이어 피격 반지름 ${PLAYER_RADIUS}px, 최소 간격 규칙 ${SLASH_WAVE_MIN_GAP}px\n`);
for (const row of rows) {
  console.log(`[${row.label}] 웨이브 ${row.waves} · 판정 대역 폭 ${row.bandWidth}px (반폭 ${row.bandHalf})`);
  console.log(`  실제 중심 간격: 최소 ${row.minGapSeen.toFixed(1)} · 평균 ${row.meanGap.toFixed(1)} · 최대 ${row.maxGapSeen.toFixed(1)}`);
  console.log(`  대역 겹침 판: ${row.overlapTrials}회 / ${TRIALS} (${((row.overlapTrials / TRIALS) * 100).toFixed(2)}%) · 최대 겹침 ${row.worstOverlap.toFixed(1)}px`);
  console.log(`  조준 창 안 가장 좁은 빈 틈: 최소 ${row.minFreeAcrossWindow}px · 중앙값 ${row.freeGapMedian}px`);
  console.log(`  조준 창 위험 점유율 평균 ${(row.windowCoverageMean * 100).toFixed(1)}%\n`);
}

// 최소 간격이 정확히 65px일 때의 대역 관계(이론값)
console.log('이론값(중심 간격 = 65px일 때): easy ' +
  `${(63 / 2 + PLAYER_RADIUS) * 2 - 65}px 겹침 / normal ${(49 / 2 + PLAYER_RADIUS) * 2 - 65}px 여유 / hard ${(39 / 2 + PLAYER_RADIUS) * 2 - 65}px 여유`);
