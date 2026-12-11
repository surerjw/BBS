/**
 * `twinThrow` `room` 수정 전/후 비교표 (CMD-20261211-020, `Beta 4.2.8` → `Beta 4.2.9`).
 *
 * 실행: GEAR_BEFORE=docs/data/twinthrow-visibility-before.json \
 *       GEAR_AFTER=docs/data/twinthrow-visibility-after.json npm run report:twin-compare
 *
 * 두 JSON은 `scripts/twinThrowVisibility.ts`가 같은 84케이스·같은 시드로 만든 실측값이다.
 * 이 스크립트는 숫자만 비교하며 게임 코드를 실행하지 않는다.
 */
import { readFileSync } from 'node:fs';

interface WaveLike { room: number; added: number; twin: boolean }
interface CaseLike {
  key: string;
  thrownGears: number;
  exceedWaves: number;
  gears: number;
  frames: number;
  hpLost: number;
  hits: number;
  hp: number;
  roomHistogram: number[];
  peak: {
    tick: number;
    thrownGears: number;
    onFieldThrown: number;
    metrics: Metrics;
    thrownMetrics: Metrics;
    raster: Raster;
    thrownRaster: Raster;
  } | null;
}
interface Metrics {
  count: number;
  minCenterDist: number;
  pairsUnder24: number;
  overlapPairs: number;
  meanNearest: number;
  silhouetteTouchPairs: number;
}
interface Raster {
  coveragePct: number;
  blobs: number;
  largestBlob: number;
  gearsInLargestBlob: number;
  mergedGears: number;
}
interface Summary {
  waves: number;
  twinWaves: number;
  twinSuppressed: number;
  twinGears: number;
  exceedWaves: number;
  overCapSum: number;
  maxThrownGears: number;
  overCapFrames: number;
  totalFrames: number;
  totalGears: number;
  modelMismatch: number;
  hits: number;
  hpLost: number;
  defeats: number;
  minSafety: number;
  roomHistogram: number[];
  wavesRoomBelow6: number;
}
interface DensitySample {
  frames: number;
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
  framesAtOrAbove17: number;
  pairsUnder24At17: number;
}
interface Measurement {
  label: string;
  cases: CaseLike[];
  summary: Summary;
  density: { sample: DensitySample; thrownSample: DensitySample; cases: CaseLike[] };
}

const load = (path: string | undefined, what: string): Measurement => {
  if (!path) throw new Error(`${what} path missing`);
  const raw = JSON.parse(readFileSync(path, 'utf8')) as Omit<Measurement, 'cases'> & { cases: number; density: Measurement['density'] };
  // JSON의 `cases`는 케이스 수이고, 케이스 배열은 `density.cases`에 있다.
  return { label: raw.label, summary: raw.summary, density: raw.density, cases: raw.density.cases };
};
const before = load(process.env.GEAR_BEFORE, 'GEAR_BEFORE');
const after = load(process.env.GEAR_AFTER, 'GEAR_AFTER');

const f = (n: number, d = 2): string => (Number.isFinite(n) ? n.toFixed(d) : '—');
const diff = (a: number, b: number, d = 0): string => {
  const v = b - a;
  if (!Number.isFinite(v)) return '—';
  if (v === 0) return '0';
  return `${v > 0 ? '+' : ''}${v.toFixed(d)}`;
};
const pctChange = (a: number, b: number): string => (a ? `${(((b - a) / a) * 100).toFixed(1)}%` : '—');

const out: string[] = [];
const say = (line = ''): void => { out.push(line); };

say('# `twinThrow` room 수정 전/후 비교');
say();
say(`- 수정 전: **${before.label}** / 수정 후: **${after.label}**`);
say(`- 케이스: ${before.cases.length}건 동일(8·9·10·11·12사이클 60 + 대조군 1·4사이클 24, 1~4단계 × 시드 1~3)`);
say();

const sb = before.summary;
const sa = after.summary;
say('## 1. 게임 규칙·생성량');
say();
say('| 항목 | 수정 전 | 수정 후 | 차이 |');
say('| --- | --- | --- | --- |');
const rows: Array<[string, number, number]> = [];
void rows;
say(`| 투척 웨이브 | ${sb.waves} | ${sa.waves} | ${diff(sb.waves, sa.waves)} |`);
say(`| twinThrow 웨이브 | ${sb.twinWaves} | ${sa.twinWaves} | ${diff(sb.twinWaves, sa.twinWaves)} |`);
say(`| twinThrow 억제 | ${sb.twinSuppressed} | ${sa.twinSuppressed} | ${diff(sb.twinSuppressed, sa.twinSuppressed)} |`);
say(`| twinThrow 생성 기어 | ${sb.twinGears} | ${sa.twinGears} | ${diff(sb.twinGears, sa.twinGears)} (${pctChange(sb.twinGears, sa.twinGears)}) |`);
say(`| 전체 생성 기어 | ${sb.totalGears} | ${sa.totalGears} | ${diff(sb.totalGears, sa.totalGears)} (${pctChange(sb.totalGears, sa.totalGears)}) |`);
say(`| **상한(16) 초과 웨이브** | **${sb.exceedWaves}** | **${sa.exceedWaves}** | ${diff(sb.exceedWaves, sa.exceedWaves)} |`);
say(`| 초과분 합 | ${sb.overCapSum} | ${sa.overCapSum} | ${diff(sb.overCapSum, sa.overCapSum)} |`);
say(`| **최대 동시 투척 기어** | **${sb.maxThrownGears}** | **${sa.maxThrownGears}** | ${diff(sb.maxThrownGears, sa.maxThrownGears)} |`);
say(`| 16 초과 유지 프레임 | ${sb.overCapFrames}f / ${sb.totalFrames}f | ${sa.overCapFrames}f / ${sa.totalFrames}f | ${diff(sb.overCapFrames, sa.overCapFrames)}f |`);
say(`| room < 6 웨이브(목표 미달) | ${sb.wavesRoomBelow6} | ${sa.wavesRoomBelow6} | ${diff(sb.wavesRoomBelow6, sa.wavesRoomBelow6)} |`);
say(`| 하네스 모델-실제 불일치 | ${sb.modelMismatch} | ${sa.modelMismatch} | ${diff(sb.modelMismatch, sa.modelMismatch)} |`);
say();
say('## 2. 자동 회피(엔진 계측) 결과');
say();
say('| 항목 | 수정 전 | 수정 후 | 차이 |');
say('| --- | --- | --- | --- |');
say(`| 피격 횟수 | ${sb.hits} | ${sa.hits} | ${diff(sb.hits, sa.hits)} |`);
say(`| 잃은 HP 합 | ${sb.hpLost} | ${sa.hpLost} | ${diff(sb.hpLost, sa.hpLost)} |`);
say(`| 패배 케이스 | ${sb.defeats} | ${sa.defeats} | ${diff(sb.defeats, sa.defeats)} |`);
say(`| 최소 안전 여유 | ${f(sb.minSafety)}px | ${f(sa.minSafety)}px | ${diff(sb.minSafety, sa.minSafety)} |`);
say();
say('## 3. room 분포 (웨이브 수)');
say();
say('| room | 수정 전 웨이브 | 수정 후 웨이브 | 수정 전 생성 | 수정 후 생성 |');
say('| --- | --- | --- | --- | --- |');
// 생성 합은 하네스 기록에 room별 added가 없으므로 웨이브 수만 비교한다.
for (let r = 0; r <= 16; r += 1) {
  say(`| ${r} | ${sb.roomHistogram[r] ?? 0} | ${sa.roomHistogram[r] ?? 0} | — | — |`);
}
say(`| 합 | ${sb.waves} | ${sa.waves} | ${sb.totalGears} | ${sa.totalGears} |`);
say();

const cycles = [...new Set(before.cases.map((c) => c.key.split('-')[0]))];
say('## 4. 사이클별 생성 기어·상한 초과');
say();
say('| 사이클 | 수정 전 기어 | 수정 후 기어 | 차이 | 수정 전 초과 | 수정 후 초과 |');
say('| --- | --- | --- | --- | --- | --- |');
for (const cyc of cycles) {
  const b = before.cases.filter((c) => c.key.startsWith(`${cyc}-`));
  const a = after.cases.filter((c) => c.key.startsWith(`${cyc}-`));
  const bg = b.reduce((x, c) => x + c.gears, 0);
  const ag = a.reduce((x, c) => x + c.gears, 0);
  const be = b.reduce((x, c) => x + c.exceedWaves, 0);
  const ae = a.reduce((x, c) => x + c.exceedWaves, 0);
  say(`| ${cyc} | ${bg} | ${ag} | ${diff(bg, ag)} | ${be} | ${ae} |`);
}
say();

const db = before.density;
const da = after.density;
say('## 5. 밀집 시인성 (개체 수 ≥ 10 프레임)');
say();
say('> 보스 앞 80px(생성·회수 지점)은 제외. 래스터는 `gearToothPath` 기하를 옮긴 근사 실루엣(2px 격자).');
say();
const cmpRows: Array<[string, DensitySample, DensitySample]> = [
  ['전체 기어', db.sample, da.sample],
  ['투척 기어만', db.thrownSample, da.thrownSample],
];
for (const [name, b, a] of cmpRows) {
  say(`### ${name}`);
  say();
  say('| 항목 | 수정 전 | 수정 후 | 차이 |');
  say('| --- | --- | --- | --- |');
  say(`| 표본 프레임 | ${b.frames} | ${a.frames} | ${diff(b.frames, a.frames)} |`);
  say(`| 24px 이내 쌍이 있는 프레임 | ${b.framesWithPairsUnder24} | ${a.framesWithPairsUnder24} | ${diff(b.framesWithPairsUnder24, a.framesWithPairsUnder24)} |`);
  say(`| 24px 이내 쌍 합 | ${b.pairsUnder24Sum} | ${a.pairsUnder24Sum} | ${diff(b.pairsUnder24Sum, a.pairsUnder24Sum)} |`);
  say(`| 24px 이내 쌍 평균/프레임 | ${f(b.pairsUnder24Mean)} | ${f(a.pairsUnder24Mean)} | ${diff(b.pairsUnder24Mean, a.pairsUnder24Mean, 2)} |`);
  say(`| 24px 이내 쌍 최대 | ${b.pairsUnder24Max} | ${a.pairsUnder24Max} | ${diff(b.pairsUnder24Max, a.pairsUnder24Max)} |`);
  say(`| 실루엣 접촉 쌍 합 / 최대 | ${b.silhouetteTouchPairsSum} / ${b.silhouetteTouchPairsMax} | ${a.silhouetteTouchPairsSum} / ${a.silhouetteTouchPairsMax} | ${diff(b.silhouetteTouchPairsSum, a.silhouetteTouchPairsSum)} / ${diff(b.silhouetteTouchPairsMax, a.silhouetteTouchPairsMax)} |`);
  say(`| 실루엣 겹침 쌍 합 / 최대 | ${b.overlapPairsSum} / ${b.overlapPairsMax} | ${a.overlapPairsSum} / ${a.overlapPairsMax} | ${diff(b.overlapPairsSum, a.overlapPairsSum)} / ${diff(b.overlapPairsMax, a.overlapPairsMax)} |`);
  say(`| 최소 중심 거리(전체/평균) | ${f(b.minCenterDistGlobal)} / ${f(b.minCenterDistMean)}px | ${f(a.minCenterDistGlobal)} / ${f(a.minCenterDistMean)}px | ${diff(b.minCenterDistMean, a.minCenterDistMean, 2)}px |`);
  say(`| 최근접 이웃 거리 평균 | ${f(b.meanNearestMean)}px | ${f(a.meanNearestMean)}px | ${diff(b.meanNearestMean, a.meanNearestMean, 2)}px |`);
  say(`| 개체 17 이상 프레임 | ${b.framesAtOrAbove17} | ${a.framesAtOrAbove17} | ${diff(b.framesAtOrAbove17, a.framesAtOrAbove17)} |`);
  say();
}

// 같은 케이스의 최밀집 프레임을 전/후로 비교한다(개체 수 감소만으로 판정하지 않기 위한 근거).
const peakCases = before.cases
  .filter((c) => c.peak)
  .sort((x, y) => (y.peak?.onFieldThrown ?? 0) - (x.peak?.onFieldThrown ?? 0));
const afterByKey = new Map(after.cases.map((c) => [c.key, c]));
say('## 6. 같은 케이스의 최밀집 프레임 비교 (상위 6건)');
say();
say('| 케이스 | 전 기록/경기장 | 후 기록/경기장 | 전 24px쌍 | 후 24px쌍 | 전 최소거리 | 후 최소거리 | 전 덩어리 | 후 덩어리 |');
say('| --- | --- | --- | --- | --- | --- | --- | --- | --- |');
for (const b of peakCases.slice(0, 6)) {
  const a = afterByKey.get(b.key);
  if (!a?.peak || !b.peak) continue;
  say(`| ${b.key} | ${b.peak.thrownGears}/${b.peak.onFieldThrown} | ${a.peak.thrownGears}/${a.peak.onFieldThrown} | ${b.peak.thrownMetrics.pairsUnder24} | ${a.peak.thrownMetrics.pairsUnder24} | ${f(b.peak.thrownMetrics.minCenterDist, 1)}px | ${f(a.peak.thrownMetrics.minCenterDist, 1)}px | ${b.peak.thrownRaster.blobs} | ${a.peak.thrownRaster.blobs} |`);
}
say();
say('## 7. 대표 최밀집 프레임 래스터');
say();
for (const m of [before, after]) {
  const rep = m.cases.filter((c) => c.peak).sort((x, y) => (y.peak?.onFieldThrown ?? 0) - (x.peak?.onFieldThrown ?? 0))[0];
  if (!rep?.peak) continue;
  say(`- ${m.label} · ${rep.key} t${rep.peak.tick}: 기록 ${rep.peak.thrownGears} / 경기장 ${rep.peak.onFieldThrown}`);
  say(`  - 전체: 덮은 면적 ${f(rep.peak.raster.coveragePct, 1)}% · 덩어리 ${rep.peak.raster.blobs} · 붙어 보임 ${rep.peak.raster.mergedGears} · 최대 덩어리 기어 ${rep.peak.raster.gearsInLargestBlob}`);
  say(`  - 투척만: 덮은 면적 ${f(rep.peak.thrownRaster.coveragePct, 1)}% · 덩어리 ${rep.peak.thrownRaster.blobs} · 붙어 보임 ${rep.peak.thrownRaster.mergedGears} · 최대 덩어리 기어 ${rep.peak.thrownRaster.gearsInLargestBlob}`);
}

process.stdout.write(`${out.join('\n')}\n`);
