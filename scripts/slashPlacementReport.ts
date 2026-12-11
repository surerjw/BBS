/**
 * Gear Knight 검격 웨이브 배치 비교 리포트 (CMD-20261211-018, `Beta 4.2.8`).
 *
 * 실행: npm run report:slash-placement
 *   (esbuild로 번들한 뒤 node로 실행. 표·계측 결과를 Markdown으로 stdout에 출력한다.)
 *
 * 대상: `startGearAttack`의 `slash` 위치 생성(구간 분할·최소 간격 보장)과
 *       개선 전(`Beta 4.2.7`) 알고리즘의 4,000회 표본 통계.
 *
 * 개선 전 알고리즘은 게임 코드에서 제거됐으므로, 여기 `legacySlashPositions`에
 * **그 시점 코드를 그대로 동결**해 통계 비교에만 쓴다(게임 런타임은 호출하지 않는다).
 * 개선 후 값은 실제 `startGearAttack`을 호출해 잰다.
 */
import { createGearKnightState, gearKnightHitTest, startGearAttack, stepGearKnight } from '../src/game/gearKnight';
import { PLAYER_RADIUS, PLAYER_SPEED, installSeededRandom, safetyAt, seedRandom } from '../tests/gearEndlessHarness';
import { ARENA, type Difficulty } from '../src/game/types';

const SAMPLES = 4000;
/** 판정 반폭: 폭 39 + 플레이어 반지름 7 = 26.5px. 중심 간격 53px 미만이면 위험 대역이 겹친다. */
const HALF = 39 / 2 + PLAYER_RADIUS;
const OVERLAP_SEP = HALF * 2;

interface Config {
  key: string;
  label: string;
  orientation: 'h' | 'v';
  difficulty: Difficulty;
  enhanced: boolean;
  waves: number;
  /** 65(기본) 또는 85(강화) */
  minGap: number;
  /** 플레이어 x: 고정값 또는 'uniform'(실제 전투처럼 매 표본 무작위) */
  playerX: number | 'uniform';
}

const CONFIGS: Config[] = [
  { key: 'h4', label: '수평 4웨이브(불가능)', orientation: 'h', difficulty: 'impossible', enhanced: false, waves: 4, minGap: 65, playerX: 240 },
  { key: 'v4', label: '수직 4웨이브(불가능, x=240)', orientation: 'v', difficulty: 'impossible', enhanced: false, waves: 4, minGap: 65, playerX: 240 },
  { key: 'v4rand', label: '수직 4웨이브(불가능, x 무작위)', orientation: 'v', difficulty: 'impossible', enhanced: false, waves: 4, minGap: 65, playerX: 'uniform' },
  { key: 'h3', label: '수평 3웨이브(보통)', orientation: 'h', difficulty: 'normal', enhanced: false, waves: 3, minGap: 65, playerX: 240 },
  { key: 'v3', label: '수직 3웨이브(보통, x 무작위)', orientation: 'v', difficulty: 'normal', enhanced: false, waves: 3, minGap: 65, playerX: 'uniform' },
  { key: 'h2', label: '수평 2웨이브(쉬움)', orientation: 'h', difficulty: 'easy', enhanced: false, waves: 2, minGap: 65, playerX: 240 },
  { key: 'he3', label: '수평 3웨이브(강화, 간격 85)', orientation: 'h', difficulty: 'hard', enhanced: true, waves: 3, minGap: 85, playerX: 240 },
  { key: 've3', label: '수직 3웨이브(강화, 간격 85, x 무작위)', orientation: 'v', difficulty: 'hard', enhanced: true, waves: 3, minGap: 85, playerX: 'uniform' },
];

/**
 * `Beta 4.2.7`의 위치 생성 코드를 **그대로 동결**한 것.
 * 후보를 12번 뽑아 최소 간격을 확인하고, 모두 실패하면 마지막 후보를 채택한다.
 * 통계 비교 전용(게임 런타임 아님).
 */
function legacySlashPositions(
  waves: number,
  vertical: boolean,
  playerX: number,
  minGap: number,
): number[] {
  const minPos = vertical ? 60 : 90;
  const maxPos = vertical ? ARENA.w - 60 : ARENA.h - 90;
  const rand = (a: number, b: number): number => a + Math.random() * (b - a);
  const usedPositions: number[] = [];
  const out: number[] = [];
  for (let i = 0; i < waves; i++) {
    const target = vertical ? playerX : rand(minPos, maxPos);
    let pos = target;
    for (let attempt = 0; attempt < 12; attempt++) {
      const candidate = vertical
        ? Math.min(maxPos, Math.max(minPos, target + rand(-150, 150)))
        : rand(minPos, maxPos);
      if (usedPositions.every((previous) => Math.abs(previous - candidate) >= minGap)) {
        pos = candidate;
        break;
      }
      pos = candidate;
    }
    usedPositions.push(pos);
    out.push(pos);
  }
  return out.sort((a, b) => a - b);
}

/** 개선 후: 실제 `startGearAttack`을 호출해 만들어진 검격 위치를 읽는다. */
function currentSlashPositions(cfg: Config, playerX: number): number[] {
  const state = createGearKnightState();
  startGearAttack(state, 'slash', cfg.difficulty, 1, playerX, cfg.enhanced, cfg.orientation, {});
  return state.slashes.map((sl) => sl.pos).sort((a, b) => a - b);
}

interface Metrics {
  samples: number;
  waves: number;
  minSepMin: number;
  minSepP1: number;
  minSepP5: number;
  minSepP50: number;
  underGapPct: number;
  overlapPct: number;
  gapMin: number;
  gapP1: number;
  gapP5: number;
  gapP50: number;
  gapUnder40Pct: number;
  /** 정렬된 슬롯별 위치 표준편차(px) 평균 */
  slotSigma: number;
  /** 25px 버킷으로 이산화한 배치 서명의 고유 비율(%) */
  signatureRatio: number;
  /** 웨이브 사이 간격 패턴(20px 버킷) 엔트로피(bits)과 최대값 */
  patternEntropy: number;
  patternEntropyMax: number;
  /** 평균 (마지막 위치 − 첫 위치) */
  meanSpread: number;
  /** [minPos, maxPos] 안에서 가장 많이 쓰인 20px 위치 버킷의 점유율(%) — 낮을수록 덜 예측 가능 */
  peakBucketShare: number;
}

function pct(sortedValues: number[], p: number): number {
  if (!sortedValues.length) return Number.NaN;
  const idx = Math.min(sortedValues.length - 1, Math.max(0, Math.floor(p * (sortedValues.length - 1))));
  return sortedValues[idx];
}

function measure(cfg: Config, pick: (playerX: number) => number[]): Metrics {
  const minPos = cfg.orientation === 'h' ? 90 : 60;
  const maxPos = cfg.orientation === 'h' ? ARENA.h - 90 : ARENA.w - 60;
  const seps: number[] = [];
  const gaps: number[] = [];
  const slotValues: number[][] = Array.from({ length: cfg.waves }, () => []);
  const signatures = new Map<string, number>();
  const gapPatterns = new Map<string, number>();
  const positionBuckets = new Map<number, number>();
  let underGap = 0;
  let overlap = 0;
  let gapUnder40 = 0;
  let spreadSum = 0;
  let positionCount = 0;

  for (let i = 0; i < SAMPLES; i += 1) {
    const playerX = cfg.playerX === 'uniform' ? 14 + Math.random() * (ARENA.w - 28) : cfg.playerX;
    const positions = pick(playerX);
    let minSep = Number.POSITIVE_INFINITY;
    for (let k = 0; k < positions.length; k += 1) {
      slotValues[k].push(positions[k]);
      const bucket = Math.floor(positions[k] / 20);
      positionBuckets.set(bucket, (positionBuckets.get(bucket) ?? 0) + 1);
      positionCount += 1;
      if (k > 0) minSep = Math.min(minSep, positions[k] - positions[k - 1]);
    }
    seps.push(minSep);
    if (minSep < cfg.minGap) underGap += 1;
    if (minSep < OVERLAP_SEP) overlap += 1;
    spreadSum += positions[positions.length - 1] - positions[0];

    const signature = positions.map((p) => Math.round(p / 25)).join('/');
    signatures.set(signature, (signatures.get(signature) ?? 0) + 1);
    const gapPattern = positions
      .slice(1)
      .map((p, k) => Math.round((p - positions[k]) / 20))
      .join('/');
    gapPatterns.set(gapPattern, (gapPatterns.get(gapPattern) ?? 0) + 1);

    // 가장 넓은 빈 구간: 대역 [pos-26.5, pos+26.5] 사이(양 끝 여백 포함)의 최대 폭
    const intervals = positions.map((p) => [p - HALF, p + HALF] as [number, number]);
    let gap = intervals[0][0] - minPos;
    let cursor = intervals[0][1];
    for (let k = 1; k < intervals.length; k += 1) {
      if (intervals[k][0] > cursor) gap = Math.max(gap, intervals[k][0] - cursor);
      cursor = Math.max(cursor, intervals[k][1]);
    }
    gap = Math.max(gap, maxPos - cursor);
    gaps.push(gap);
    if (gap < 40) gapUnder40 += 1;
  }

  const sortedSeps = [...seps].sort((a, b) => a - b);
  const sortedGaps = [...gaps].sort((a, b) => a - b);
  const slotSigma = slotValues.map((values) => {
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length;
    return Math.sqrt(variance);
  });
  const entropy = (counts: number[]): number => {
    const total = counts.reduce((a, b) => a + b, 0);
    return counts.reduce((acc, n) => {
      const p = n / total;
      return p > 0 ? acc - p * Math.log2(p) : acc;
    }, 0);
  };
  const peakBucketShare = Math.max(...positionBuckets.values()) / positionCount;

  return {
    samples: SAMPLES,
    waves: cfg.waves,
    minSepMin: sortedSeps[0],
    minSepP1: pct(sortedSeps, 0.01),
    minSepP5: pct(sortedSeps, 0.05),
    minSepP50: pct(sortedSeps, 0.5),
    underGapPct: (underGap / SAMPLES) * 100,
    overlapPct: (overlap / SAMPLES) * 100,
    gapMin: sortedGaps[0],
    gapP1: pct(sortedGaps, 0.01),
    gapP5: pct(sortedGaps, 0.05),
    gapP50: pct(sortedGaps, 0.5),
    gapUnder40Pct: (gapUnder40 / SAMPLES) * 100,
    slotSigma: slotSigma.reduce((a, b) => a + b, 0) / slotSigma.length,
    signatureRatio: (signatures.size / SAMPLES) * 100,
    patternEntropy: entropy([...gapPatterns.values()]),
    patternEntropyMax: Math.log2(SAMPLES),
    meanSpread: spreadSum / SAMPLES,
    peakBucketShare: peakBucketShare * 100,
  };
}

const f = (n: number, d = 1): string => (Number.isFinite(n) ? n.toFixed(d) : '—');

const restoreRandom = installSeededRandom();
seedRandom(20261211);
const legacy = new Map<string, Metrics>();
const current = new Map<string, Metrics>();
for (const cfg of CONFIGS) {
  legacy.set(cfg.key, measure(cfg, (playerX) => legacySlashPositions(cfg.waves, cfg.orientation === 'v', playerX, cfg.minGap)));
}
seedRandom(20261211);
for (const cfg of CONFIGS) {
  current.set(cfg.key, measure(cfg, (playerX) => currentSlashPositions(cfg, playerX)));
}

const out: string[] = [];
const say = (line = ''): void => {
  out.push(line);
};

say('# Gear Knight 검격 웨이브 배치 4,000회 표본 비교');
say();
say(`- 기준선(개선 전): \`Beta 4.2.7\`의 \`startGearAttack\` 후보 12회 시도 + 마지막 후보 채택 코드를 동결해 재현.`);
say('- 개선 후: 실제 `startGearAttack`(구간 분할 + 최소 간격 보장) 호출 결과.');
say(`- 표본: 설정마다 ${SAMPLES.toLocaleString()}회, 시드 20261211(수직 설정은 플레이어 x도 매 표본 무작위).`);
say(`- 판정 반폭 ${HALF}px. 중심 간격 ${OVERLAP_SEP}px 미만이면 두 위험 대역이 겹친다.`);
say();

say('## 1. 간격·겹침·빈 구간');
say();
say('| 설정 | 최소 간격 min / p1 / p5 / p50 (전 → 후) | 간격 < 65(강화 85) | 대역 겹침(<53px) | 가장 넓은 빈 구간 min / p5 / p50 | 빈 구간 < 40px |');
say('| --- | --- | --- | --- | --- | --- |');
for (const cfg of CONFIGS) {
  const a = legacy.get(cfg.key)!;
  const b = current.get(cfg.key)!;
  say(`| ${cfg.label} | ${f(a.minSepMin)} / ${f(a.minSepP1)} / ${f(a.minSepP5)} / ${f(a.minSepP50)} → **${f(b.minSepMin)} / ${f(b.minSepP1)} / ${f(b.minSepP5)} / ${f(b.minSepP50)}** | ${f(a.underGapPct)}% → **${f(b.underGapPct)}%** | ${f(a.overlapPct)}% → **${f(b.overlapPct)}%** | ${f(a.gapMin)} / ${f(a.gapP5)} / ${f(a.gapP50)} → **${f(b.gapMin)} / ${f(b.gapP5)} / ${f(b.gapP50)}** | ${f(a.gapUnder40Pct)}% → **${f(b.gapUnder40Pct)}%** |`);
}
say();

say('## 2. 패턴 암기·단조로움 점검');
say();
say('| 설정 | 슬롯별 위치 σ 평균(px) 전 → 후 | 25px 서명 고유율 전 → 후 | 간격 패턴 엔트로피(bits) 전 → 후 | 평균 퍼짐(px) 전 → 후 | 최빈 위치 버킷 점유율 전 → 후 |');
say('| --- | --- | --- | --- | --- | --- |');
for (const cfg of CONFIGS) {
  const a = legacy.get(cfg.key)!;
  const b = current.get(cfg.key)!;
  say(`| ${cfg.label} | ${f(a.slotSigma)} → **${f(b.slotSigma)}** | ${f(a.signatureRatio, 1)}% → **${f(b.signatureRatio, 1)}%** | ${f(a.patternEntropy, 2)} / ${f(a.patternEntropyMax, 2)} → **${f(b.patternEntropy, 2)} / ${f(b.patternEntropyMax, 2)}** | ${f(a.meanSpread)} → **${f(b.meanSpread)}** | ${f(a.peakBucketShare, 1)}% → **${f(b.peakBucketShare, 1)}%** |`);
}
say();
say('- 25px 서명 고유율: 4,000개 표본 중 25px 버킷으로 이산화한 배치가 얼마나 다양한지(100%면 전부 다름).');
say('- 간격 패턴 엔트로피: 웨이브 사이 간격을 20px 버킷으로 묶었을 때의 엔트로피. 최대값은 표본 수의 log2.');
say('- 최빈 위치 버킷 점유율: 한 20px 구간에 위치가 몰리는 정도. 낮을수록 예측하기 어렵다.');
say();

/* ────────── 3. 배치만의 난이도 — 1차원 회피 시뮬 ────────── */
/**
 * 배치만 바꿨을 때의 난이도 차이를 보기 위한 1차원 회피 시뮬.
 *
 * 실제 엔진(`stepGearKnight`·`gearKnightHitTest`)으로 발사·잔류·판정을 돌리고,
 * 플레이어는 가로 검격이면 y축, 세로 검격이면 x축으로만 움직이는 탐진 그리디로 피한다.
 * 발사 순서·예고·잔류 시간은 양쪽 동일하게 고정(불변 조건)이므로, 차이는 오직 위치 배치에서 온다.
 * 모델이므로 실제 플레이 난이도의 증거가 아니라 **배치 간 상대 비교**로만 읽어야 한다.
 */
const DODGE_TRIALS = 1000;

function dodgeTrial(positions: number[], orientation: 'h' | 'v', width: number, difficulty: Difficulty): { dangerFrames: number; maxStreak: number; travel: number } {
  const state = createGearKnightState();
  const sorted = [...positions].sort((a, b) => a - b);
  sorted.forEach((pos, index) => {
    state.slashes.push({
      orientation,
      pos,
      width,
      windup: 36 + index * 12,
      residue: 40,
      fired: false,
      slashSign: 1,
    });
  });
  const fixed = 240;
  let along = orientation === 'h' ? 380 : 240;
  let direction = 0;
  let dangerFrames = 0;
  let streak = 0;
  let maxStreak = 0;
  let travel = 0;
  const clamp = (v: number): number => Math.min(ARENA.h - 14, Math.max(14, v));
  for (let frame = 0; frame < 140; frame += 1) {
    stepGearKnight(state, difficulty);
    const x = orientation === 'h' ? fixed : along;
    const y = orientation === 'h' ? along : fixed;
    if (gearKnightHitTest(state, x, y, PLAYER_RADIUS) > 0) {
      dangerFrames += 1;
      streak += 1;
      maxStreak = Math.max(maxStreak, streak);
    } else {
      streak = 0;
    }
    // 다음 위치 선택: 3방향 후보 중 여유가 가장 큰 쪽(관성·정지 선호를 약하게 더한다)
    let best = along;
    let bestScore = -Infinity;
    for (const step of [-1, 0, 1]) {
      const candidate = clamp(along + step * PLAYER_SPEED);
      const safety = safetyAt(state, orientation === 'h' ? fixed : candidate, orientation === 'h' ? candidate : fixed, 60, true);
      const score = safety + (step === direction ? 0.05 : 0) - (step === 0 ? 0.01 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = candidate;
        if (candidate !== along) direction = step;
      }
    }
    const moved = Math.abs(best - along);
    travel += moved;
    along = best;
  }
  return { dangerFrames, maxStreak, travel };
}

interface DodgeResult { cleanPct: number; dangerPct: number; meanDanger: number; meanStreak: number; meanTravel: number }

function dodgeStats(cfg: Config, pick: (playerX: number) => number[]): DodgeResult {
  const width = cfg.enhanced ? 33 : cfg.difficulty === 'easy' ? 63 : cfg.difficulty === 'normal' ? 49 : 39;
  let clean = 0;
  let dangers = 0;
  let totalDanger = 0;
  let totalStreak = 0;
  let totalTravel = 0;
  for (let i = 0; i < DODGE_TRIALS; i += 1) {
    const playerX = cfg.playerX === 'uniform' ? 14 + Math.random() * (ARENA.w - 28) : cfg.playerX;
    const result = dodgeTrial(pick(playerX), cfg.orientation, width, cfg.difficulty);
    if (result.dangerFrames === 0) clean += 1;
    else dangers += 1;
    totalDanger += result.dangerFrames;
    totalStreak += result.maxStreak;
    totalTravel += result.travel;
  }
  return {
    cleanPct: (clean / DODGE_TRIALS) * 100,
    dangerPct: (dangers / DODGE_TRIALS) * 100,
    meanDanger: totalDanger / DODGE_TRIALS,
    meanStreak: totalStreak / DODGE_TRIALS,
    meanTravel: totalTravel / DODGE_TRIALS,
  };
}

const DODGE_CONFIGS = CONFIGS.filter((cfg) => cfg.key !== 'h2' && cfg.key !== 'h3' && cfg.key !== 'v3');
const dodgeLegacy = new Map<string, DodgeResult>();
const dodgeCurrent = new Map<string, DodgeResult>();
seedRandom(20261211);
for (const cfg of DODGE_CONFIGS) {
  dodgeLegacy.set(cfg.key, dodgeStats(cfg, (playerX) => legacySlashPositions(cfg.waves, cfg.orientation === 'v', playerX, cfg.minGap)));
}
seedRandom(20261211);
for (const cfg of DODGE_CONFIGS) {
  dodgeCurrent.set(cfg.key, dodgeStats(cfg, (playerX) => currentSlashPositions(cfg, playerX)));
}

say('## 3. 배치만의 난이도 — 1차원 회피 시뮬 (모델)');
say();
say(`- 표본 ${DODGE_TRIALS}회/설정, 140프레임(발사 4웨이브 + 잔류), 플레이어 속도 ${PLAYER_SPEED}px/f, 가로 검격은 y축·세로 검격은 x축 이동.`);
say('- 피격 = 판정 중인 검격 대역 안에 플레이어 중심이 들어간 프레임. 발사 순서·예고·잔류·폭은 양쪽 동일.');
say();
say('| 설정 | 무피격 비율 | 위험 프레임 평균 | 최장 연속 위험 프레임 | 총 이동 거리 평균(px) |');
say('| --- | --- | --- | --- | --- |');
for (const cfg of DODGE_CONFIGS) {
  const a = dodgeLegacy.get(cfg.key)!;
  const b = dodgeCurrent.get(cfg.key)!;
  say(`| ${cfg.label} | ${f(a.cleanPct)}% → **${f(b.cleanPct)}%** | ${f(a.meanDanger, 2)} → **${f(b.meanDanger, 2)}** | ${f(a.meanStreak, 2)} → **${f(b.meanStreak, 2)}** | ${f(a.meanTravel, 1)} → **${f(b.meanTravel, 1)}** |`);
}
say();
say('- 이 모델은 1차원 이동·고정 시작 위치·단순 그리디라 실제 조작·반응 시간을 재현하지 않는다. 전후 차이의 방향과 크기만 본다.');
say();

restoreRandom();

const json = JSON.stringify({
  samples: SAMPLES,
  configs: CONFIGS.map((cfg) => ({ ...cfg, legacy: legacy.get(cfg.key), current: current.get(cfg.key) })),
  dodge: DODGE_CONFIGS.map((cfg) => ({ key: cfg.key, trials: DODGE_TRIALS, legacy: dodgeLegacy.get(cfg.key), current: dodgeCurrent.get(cfg.key) })),
}, null, 2);
process.stdout.write(`${out.join('\n')}\n`);
if (process.argv.includes('--json')) {
  const target = process.argv[process.argv.indexOf('--json') + 1];
  if (target) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = await import('node:fs');
    fs.writeFileSync(target, `${json}\n`);
    process.stdout.write(`\nJSON: ${target}\n`);
  }
}
