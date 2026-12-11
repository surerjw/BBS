/**
 * `twinThrow` `room` 수정 전/후 계측 + 17개 밀집 시인성 비교 (CMD-20261211-020).
 *
 * 실행
 *   GEAR_LABEL=4.2.8-before GEAR_OUT=docs/data/twinthrow-visibility-before.json \
 *   GEAR_PNG=docs/data/dense-before.png npm run report:twin-visibility
 *
 * 하는 일
 *  1) 8~12사이클 60건 + 대조군 1·4사이클 24건 = 84건(1~4단계 × 시드 1~3)을 실제 엔진 함수로 실행한다.
 *  2) 상한 초과·최대 동시 투척 기어·총 생성량을 집계한다(수정 전후 동일 조건).
 *  3) 밀집 프레임의 **기하 지표**(24px 이내 쌍·최소 중심 거리·실루엣 접촉 쌍·최근접 평균)와
 *     최밀집 프레임의 **오프스크린 실루엣 래스터**(덮은 면적·덩어리 수·한 덩어리로 붙은 기어 수)를 낸다.
 *  4) 최밀집 케이스의 그 프레임 배치를 PNG 실루엣 이미지로 저장한다(게임 렌더가 아닌 근사 실루엣).
 *
 * 이 스크립트는 게임 코드를 바꾸지 않는다. 결과는 엔진 계측이며 사람 플레이·라이브 검증이 아니다.
 */
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { ARENA } from '../src/game/types';
import { CHAIN_BULLET_RADIUS } from '../src/game/gearKnight';
import {
  DEFAULT_GEAR_AGENT,
  THROW_SOFT_CAP,
  runGearCase,
  type CaseDensity,
  type GearCaseResult,
} from '../tests/gearEndlessHarness';
import type { VisibilityGear } from '../tests/gearVisibility';

const CYCLES = (process.env.GEAR_CYCLES ?? '8,9,10,11,12').split(',').map(Number).filter((n) => n > 0);
const CONTROLS = (process.env.GEAR_CONTROLS ?? '1,4').split(',').map(Number).filter((n) => n > 0);
const STAGES = [1, 2, 3, 4];
const SEEDS = (process.env.GEAR_SEEDS ?? '1,2,3').split(',').map(Number).filter((n) => n > 0);
const LABEL = process.env.GEAR_LABEL ?? 'unknown';

const num = (n: number, d = 2): string => (Number.isFinite(n) ? n.toFixed(d) : '—');
const avg = (v: number[]): number => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : Number.NaN);
const sum = (v: number[]): number => v.reduce((a, b) => a + b, 0);
const pct = (a: number, b: number): string => (b ? `${((a / b) * 100).toFixed(1)}%` : '—');

// ── 계측 실행 ───────────────────────────────────────────────────────────────
const results: GearCaseResult[] = [];
for (const cycle of [...CYCLES, ...CONTROLS]) {
  for (const stage of STAGES) {
    for (const seed of SEEDS) {
      results.push(runGearCase({ cycle, stage, seed, visibility: true }, DEFAULT_GEAR_AGENT));
    }
  }
}

const allWaves = results.flatMap((r) => r.throwWaves);
const twinWaves = allWaves.filter((w) => w.twin && !w.suppressed);
const twinSuppressed = allWaves.filter((w) => w.twin && w.suppressed);
const exceedWaves = allWaves.filter((w) => w.capExceeded);
const overCapFramesFor = (r: GearCaseResult): number => r.frames_records.filter((f) => f.thrownGears > THROW_SOFT_CAP).length;

/** 웨이브 room 분포(0~16). */
function roomHistogram(waves: ThrowWaveRecordLike[]): number[] {
  const hist = new Array<number>(THROW_SOFT_CAP + 1).fill(0);
  for (const w of waves) hist[Math.min(THROW_SOFT_CAP, Math.max(0, w.room))] += 1;
  return hist;
}
interface ThrowWaveRecordLike { room: number; added: number; twin: boolean }

/** 밀집 프레임 지표 집계 */
interface DensityAgg {
  frames: number;
  /** 24px 이내 쌍이 하나라도 있는 프레임 수 */
  framesWithPairsUnder24: number;
  pairsUnder24Sum: number;
  pairsUnder24Mean: number;
  pairsUnder24Max: number;
  silhouetteTouchPairsSum: number;
  silhouetteTouchPairsMax: number;
  overlapPairsSum: number;
  overlapPairsMax: number;
  minCenterDistGlobal: number;
  minCenterDistMean: number;
  meanNearestMean: number;
  /** 개체 수 17 이상(수정 전 최대) 프레임 통계 */
  framesAtOrAbove17: number;
  pairsUnder24At17: number;
}

function aggregateDensity(densities: CaseDensity[], key: 'frames' | 'thrownFrames'): DensityAgg {
  const frames = densities.flatMap((d) => d[key]);
  const dense17 = frames.filter((f) => f.count >= 17);
  return {
    frames: frames.length,
    framesWithPairsUnder24: frames.filter((f) => f.pairsUnder24 > 0).length,
    pairsUnder24Sum: sum(frames.map((f) => f.pairsUnder24)),
    pairsUnder24Mean: avg(frames.map((f) => f.pairsUnder24)),
    pairsUnder24Max: frames.length ? Math.max(...frames.map((f) => f.pairsUnder24)) : 0,
    silhouetteTouchPairsSum: sum(frames.map((f) => f.silhouetteTouchPairs)),
    silhouetteTouchPairsMax: frames.length ? Math.max(...frames.map((f) => f.silhouetteTouchPairs)) : 0,
    overlapPairsSum: sum(frames.map((f) => f.overlapPairs)),
    overlapPairsMax: frames.length ? Math.max(...frames.map((f) => f.overlapPairs)) : 0,
    minCenterDistGlobal: frames.length ? Math.min(...frames.map((f) => f.minCenterDist)) : Number.NaN,
    minCenterDistMean: avg(frames.map((f) => f.minCenterDist)),
    meanNearestMean: avg(frames.map((f) => f.meanNearest)),
    framesAtOrAbove17: dense17.length,
    pairsUnder24At17: sum(dense17.map((f) => f.pairsUnder24)),
  };
}

const densities = results.map((r) => r.density).filter((d): d is CaseDensity => d !== null);
const densityAgg = aggregateDensity(densities, 'frames');
const thrownAgg = aggregateDensity(densities, 'thrownFrames');

// 대표 케이스: 투척 기어 최대 → 24px 이내 쌍 최대 → 낮은 사이클/단계/시드
const forced = process.env.GEAR_PICK;
const peakOf = (r: GearCaseResult): number => r.density?.peak?.onFieldThrown ?? -1;
const pairsOf = (r: GearCaseResult): number => r.density?.peak?.metrics.pairsUnder24 ?? -1;
const rep = forced
  ? results.find((r) => `${r.cycle}-${r.stage}-${r.seed}` === forced) ?? results[0]
  : [...results].sort((a, b) => peakOf(b) - peakOf(a) || pairsOf(b) - pairsOf(a) || a.cycle - b.cycle || a.stage - b.stage || a.seed - b.seed)[0];
const repThrown = rep.density?.peak ? rep.density.peak.objects.filter((g) => g.r !== CHAIN_BULLET_RADIUS) : [];

// ── PNG 실루엣 출력 ─────────────────────────────────────────────────────────
function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, Buffer.from(data), crcBuf]);
}

/** 480×480 RGB PNG. `pixels`는 row-major, 3바이트/픽셀. */
function encodePng(width: number, height: number, pixels: Uint8Array): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (width * 3 + 1)] = 0;
    Buffer.from(pixels.subarray(y * width * 3, (y + 1) * width * 3)).copy(raw, y * (width * 3 + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', new Uint8Array()),
  ]);
}

function writePeakPng(path: string, objects: VisibilityGear[], tick: number): void {
  const W = ARENA.w;
  const H = ARENA.h;
  const px = new Uint8Array(W * H * 3);
  for (let i = 0; i < W * H; i += 1) {
    px[i * 3] = 10;
    px[i * 3 + 1] = 15;
    px[i * 3 + 2] = 26;
  }
  const silhouette = (x: number, y: number, g: VisibilityGear): boolean => {
    const dx = x - g.x;
    const dy = y - g.y;
    const dist = Math.hypot(dx, dy);
    const outer = g.r + (g.r > 10 ? 4 : 3);
    if (dist > outer) return false;
    if (dist <= g.r) return true;
    const teeth = g.r > 10 ? 8 : 7;
    const step = (Math.PI * 2) / teeth;
    const half = step * 0.13;
    const angle = Math.atan2(dy, dx);
    for (let t = 0; t < teeth; t += 1) {
      let diff = angle - t * step;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const t01 = Math.min(1, Math.max(0, (dist - g.r) / 6));
      if (Math.abs(diff) <= half * (1 - 0.45 * t01)) return true;
    }
    return false;
  };
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      // 뒤에서부터 그려 앞쪽 기어가 덮게 한다(겹친 부분은 한 색으로 붙어 보인다).
      let painted = 0;
      for (const g of objects) {
        if (silhouette(x + 0.5, y + 0.5, g)) painted += 1;
      }
      if (painted > 0) {
        const heavy = objects.some((g) => g.r > 10 && silhouette(x + 0.5, y + 0.5, g));
        const idx = (y * W + x) * 3;
        // 겹친 픽셀은 더 밝게: 여러 기어가 겹쳐 보이는 영역을 눈으로 확인할 수 있게 한다.
        const boost = Math.min(3, painted) - 1;
        px[idx] = heavy ? 150 + boost * 35 : 220 + boost * 10;
        px[idx + 1] = heavy ? 168 + boost * 25 : 150 + boost * 20;
        px[idx + 2] = heavy ? 190 + boost * 20 : 70 + boost * 20;
      }
    }
  }
  writeFileSync(path, encodePng(W, H, px));
  // 재현용 각주는 JSON에 남긴다(이미지에는 글자를 그리지 않는다).
  return void tick;
}

// ── Markdown ───────────────────────────────────────────────────────────────
const out: string[] = [];
const say = (line = ''): void => { out.push(line); };
say(`# twinThrow room 준수 — 시인성·계측 (${LABEL})`);
say();
say(`- 케이스: ${[...CYCLES, ...CONTROLS].join('·')}사이클 × 1~4단계 × 시드 ${SEEDS.join('·')} = **${results.length}건**.`);
say(`- 엔진 계측(룩어헤드 빔 회피 정책). 사람 플레이·라이브 검증이 아니다.`);
say();
say('| 항목 | 값 |');
say('| --- | --- |');
say(`| 투척 웨이브 | ${allWaves.length} |`);
say(`| twinThrow 웨이브(생성/억제) | ${twinWaves.length} / ${twinSuppressed.length} |`);
say(`| twinThrow 생성 기어 | ${sum(twinWaves.map((w) => w.added))} |`);
say(`| 상한 초과 웨이브 | **${exceedWaves.length}** |`);
say(`| 초과분 합 | ${sum(exceedWaves.map((w) => w.overCap))} |`);
say(`| 최대 동시 투척 기어 | ${Math.max(...results.map((r) => r.maxThrownGears))} |`);
say(`| 16 초과 유지 프레임 | ${sum(results.map(overCapFramesFor))}f / ${sum(results.map((r) => r.frames))}f |`);
say(`| 전체 생성 기어(모든 웨이브) | ${sum(results.map((r) => r.stats.gears))} |`);
say();
say('## 밀집 시인성 (개체 수 ≥ 10 프레임)');
say();
say(`> 보스 앞 80px 안에서 태어나거나 회수되는 기어는 정상적으로 겹치므로 제외했다(하네스 기존 규칙).`);
say();
say('| 항목 | 전체 기어(투척+톱니) | 투척 기어만 |');
say('| --- | --- | --- |');
say(`| 표본 프레임 | ${densityAgg.frames} | ${thrownAgg.frames} |`);
say(`| 24px 이내 겹침 쌍이 있는 프레임 | ${densityAgg.framesWithPairsUnder24} (${pct(densityAgg.framesWithPairsUnder24, densityAgg.frames)}) | ${thrownAgg.framesWithPairsUnder24} (${pct(thrownAgg.framesWithPairsUnder24, thrownAgg.frames)}) |`);
say(`| 24px 이내 쌍 합 / 평균 / 최대 | ${densityAgg.pairsUnder24Sum} / ${num(densityAgg.pairsUnder24Mean)} / ${densityAgg.pairsUnder24Max} | ${thrownAgg.pairsUnder24Sum} / ${num(thrownAgg.pairsUnder24Mean)} / ${thrownAgg.pairsUnder24Max} |`);
say(`| 실루엣 접촉 쌍 합 / 최대 | ${densityAgg.silhouetteTouchPairsSum} / ${densityAgg.silhouetteTouchPairsMax} | ${thrownAgg.silhouetteTouchPairsSum} / ${thrownAgg.silhouetteTouchPairsMax} |`);
say(`| 실루엣 겹침 쌍 합 / 최대 | ${densityAgg.overlapPairsSum} / ${densityAgg.overlapPairsMax} | ${thrownAgg.overlapPairsSum} / ${thrownAgg.overlapPairsMax} |`);
say(`| 최소 중심 거리(전체 최소 / 프레임 평균) | ${num(densityAgg.minCenterDistGlobal)}px / ${num(densityAgg.minCenterDistMean)}px | ${num(thrownAgg.minCenterDistGlobal)}px / ${num(thrownAgg.minCenterDistMean)}px |`);
say(`| 최근접 이웃 거리 평균 | ${num(densityAgg.meanNearestMean)}px | ${num(thrownAgg.meanNearestMean)}px |`);
say(`| 개체 17 이상 프레임 / 그 프레임들의 24px 이내 쌍 | ${densityAgg.framesAtOrAbove17} / ${densityAgg.pairsUnder24At17} | ${thrownAgg.framesAtOrAbove17} / ${thrownAgg.pairsUnder24At17} |`);
say();
if (rep.density?.peak) {
  const p = rep.density.peak;
  say(`## 대표 최밀집 프레임 ${rep.cycle}-${rep.stage}-s${rep.seed} t${p.tick}`);
  say();
  say(`- 투척 기어 기록 **${p.thrownGears}** / 경기장 위 투척 ${p.onFieldThrown} / 전체 개체 ${p.metrics.count} (투척 ${p.thrownMetrics.count})`);
  say(`- 전체: 최소 중심 거리 ${num(p.metrics.minCenterDist)}px · 24px 이내 쌍 ${p.metrics.pairsUnder24} · 실루엣 접촉 ${p.metrics.silhouetteTouchPairs} · 겹침 ${p.metrics.overlapPairs}`);
  say(`- 투척만: 최소 중심 거리 ${num(p.thrownMetrics.minCenterDist)}px · 24px 이내 쌍 ${p.thrownMetrics.pairsUnder24} · 실루엣 접촉 ${p.thrownMetrics.silhouetteTouchPairs} · 겹침 ${p.thrownMetrics.overlapPairs}`);
  say(`- 래스터(전체): 덮은 면적 ${num(p.raster.coveragePct, 1)}% · 덩어리 ${p.raster.blobs} · 붙어 보임 ${p.raster.mergedGears} · 최대 덩어리 기어 ${p.raster.gearsInLargestBlob}`);
  say(`- 래스터(투척만): 덮은 면적 ${num(p.thrownRaster.coveragePct, 1)}% · 덩어리 ${p.thrownRaster.blobs} · 붙어 보임 ${p.thrownRaster.mergedGears} · 최대 덩어리 기어 ${p.thrownRaster.gearsInLargestBlob}`);
}

const payload = {
  label: LABEL,
  cycles: [...CYCLES, ...CONTROLS],
  seeds: SEEDS,
  cases: results.length,
  summary: {
    waves: allWaves.length,
    twinWaves: twinWaves.length,
    twinSuppressed: twinSuppressed.length,
    twinGears: sum(twinWaves.map((w) => w.added)),
    exceedWaves: exceedWaves.length,
    overCapSum: sum(exceedWaves.map((w) => w.overCap)),
    maxThrownGears: Math.max(...results.map((r) => r.maxThrownGears)),
    overCapFrames: sum(results.map(overCapFramesFor)),
    totalFrames: sum(results.map((r) => r.frames)),
    totalGears: sum(results.map((r) => r.stats.gears)),
    modelMismatch: allWaves.filter((w) => w.added !== w.expectedAdded).length,
    hits: sum(results.map((r) => r.hits.length)),
    hpLost: sum(results.map((r) => r.hpLost)),
    defeats: results.filter((r) => r.hp <= 0).length,
    minSafety: Math.min(...results.map((r) => r.minSafety)),
    roomHistogram: roomHistogram(allWaves),
    /** room이 6 미만이라 목표(6)를 채우지 못한 웨이브 수 */
    wavesRoomBelow6: allWaves.filter((w) => w.room < 6).length,
  },
  density: {
    sample: densityAgg,
    thrownSample: thrownAgg,
    cases: results.map((r) => ({
      key: `${r.cycle}-${r.stage}-s${r.seed}`,
      thrownGears: r.maxThrownGears,
      exceedWaves: r.throwWaves.filter((w) => w.capExceeded).length,
      gears: r.stats.gears,
      frames: r.frames,
      hpLost: r.hpLost,
      hits: r.hits.length,
      hp: r.hp,
      roomHistogram: roomHistogram(r.throwWaves),
      peak: r.density?.peak ?? null,
    })),
  },
  representative: rep.density?.peak ? { key: `${rep.cycle}-${rep.stage}-s${rep.seed}`, ...rep.density.peak } : null,
};

process.stdout.write(`${out.join('\n')}\n`);
const jsonPath = process.env.GEAR_OUT;
if (jsonPath) writeFileSync(jsonPath, JSON.stringify(payload));
const pngPath = process.env.GEAR_PNG;
if (pngPath && rep.density?.peak) writePeakPng(pngPath, repThrown, rep.density.peak.tick);
