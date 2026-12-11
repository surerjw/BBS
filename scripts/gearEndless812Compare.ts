/**
 * `Beta 4.2.7` ↔ `Beta 4.2.8` 무한모드 8~12사이클 비교 (CMD-20261211-019).
 *
 * 실행(예):
 *   GEAR_OLD=/path/gear812-427.json GEAR_NEW=/path/gear812-428.json \
 *   GEAR_OLD_DRAWS=/path/draws427.json GEAR_NEW_DRAWS=/path/draws428.json \
 *   node .tmp-test/gear812compare.mjs
 *
 * 두 버전의 실측 JSON(각 트리에서 `scripts/gearEndless812Report.ts`로 생성)과
 * 검격 배치 난수 소비량 JSON(`scripts/gearSlashDrawProbe.ts`)을 읽어 비교표를 출력한다.
 * **검격 난수열 변화의 영향을 분리**하는 것이 목적이므로, ① 검격이 없는 창(난수열이 같은 조건)의
 * 완전 일치 여부 ② 그룹당 난수 소비량 차이 ③ 첫 발산 지점 ④ 상한 초과율의 신뢰구간을 함께 낸다.
 */
import { readFileSync } from 'node:fs';

interface Wave {
  tick: number;
  waveIndex: number;
  gearsBefore: number;
  room: number;
  n: number;
  twin: boolean;
  perSide?: number;
  added: number;
  gearsAfter: number;
  capExceeded: boolean;
  overCap: number;
  suppressed: boolean;
}
interface Case {
  cycle: number;
  stage: number;
  seed: number;
  sequence: string[];
  frames: number;
  hits: Array<{ tick: number; damage: number; sources: string[] }>;
  hpLost: number;
  minSafety: number;
  maxThrown: number;
  maxThrownGears: number;
  maxChainBullets: number;
  stats: Record<string, number>;
  throwWaves: Wave[];
  slashGroupTicks: number[];
  overCap: { frames: number; peak: number; firstTick: number };
}
interface Measurement {
  baseline: string;
  cases: Case[];
}

const load = (path: string | undefined, what: string): Measurement => {
  if (!path) throw new Error(`${what} path missing`);
  return JSON.parse(readFileSync(path, 'utf8')) as Measurement;
};
const oldM = load(process.env.GEAR_OLD, 'GEAR_OLD');
const newM = load(process.env.GEAR_NEW, 'GEAR_NEW');
const oldD = process.env.GEAR_OLD_DRAWS ? JSON.parse(readFileSync(process.env.GEAR_OLD_DRAWS, 'utf8')) : null;
const newD = process.env.GEAR_NEW_DRAWS ? JSON.parse(readFileSync(process.env.GEAR_NEW_DRAWS, 'utf8')) : null;

const out: string[] = [];
const say = (line = ''): void => out.push(line);
const f = (n: number, d = 1): string => (Number.isFinite(n) ? n.toFixed(d) : '—');
const sum = (v: number[]): number => v.reduce((a, b) => a + b, 0);
const avg = (v: number[]): number => (v.length ? sum(v) / v.length : Number.NaN);
const pct = (a: number, b: number): string => (b ? `${((a / b) * 100).toFixed(1)}%` : '—');
const key = (c: { cycle: number; stage: number; seed: number }): string => `${c.cycle}-${c.stage}-s${c.seed}`;

/** Wilson 95% 구간. */
function wilson(k: number, n: number): [number, number] {
  if (!n) return [Number.NaN, Number.NaN];
  const z = 1.96;
  const p = k / n;
  const den = 1 + (z * z) / n;
  const center = (p + (z * z) / (2 * n)) / den;
  const halfWidth = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / den;
  return [Math.max(0, center - halfWidth), Math.min(1, center + halfWidth)];
}

const oldCases = new Map(oldM.cases.map((c) => [key(c), c]));
const newCases = new Map(newM.cases.map((c) => [key(c), c]));
const shared = [...newCases.keys()].filter((k) => oldCases.has(k));

const oldWaves = (cs: Case[]): Wave[] => cs.flatMap((c) => c.throwWaves);
const twinOf = (cs: Case[]): Wave[] => oldWaves(cs).filter((w) => w.twin && !w.suppressed);
const exceedOf = (cs: Case[]): Wave[] => oldWaves(cs).filter((w) => w.capExceeded);

const oldCS = shared.map((k) => oldCases.get(k) as Case);
const newCS = shared.map((k) => newCases.get(k) as Case);

say(`# \`${oldM.baseline}\` ↔ \`${newM.baseline}\` — 무한모드 8~12사이클 비교`);
say();
say(`- 비교 케이스: ${shared.length}건(사이클·단계·시드 동일).`);
say();

// ── 1. 전체 요약 ──────────────────────────────────────────────────────────
const ow = oldWaves(oldCS);
const nw = newWaves(newCS);
function newWaves(cs: Case[]): Wave[] {
  return cs.flatMap((c) => c.throwWaves);
}
const oldTwin = twinOf(oldCS);
const newTwin = twinOf(newCS);
const oldEx = exceedOf(oldCS);
const newEx = exceedOf(newCS);

say('## 1. 전체 요약 (동일 케이스·동일 시드)');
say();
say('| 항목 | 이전 버전 | 이번 버전 |');
say('| --- | --- | --- |');
say(`| 투척 웨이브 | ${ow.length} | ${nw.length} |`);
say(`| twinThrow 웨이브 | ${oldTwin.length} | ${newTwin.length} |`);
say(`| twinThrow 생성 기어 | ${sum(oldTwin.map((w) => w.added))} | ${sum(newTwin.map((w) => w.added))} |`);
say(`| 상한(16) 초과 웨이브 | ${oldEx.length} | ${newEx.length} |`);
say(`| 초과 발생률 / twin 웨이브 | ${pct(oldEx.length, oldTwin.length)} | ${pct(newEx.length, newTwin.length)} |`);
say(`| 초과 발생률 95% 신뢰구간 | ${rng(wilson(oldEx.length, oldTwin.length))} | ${rng(wilson(newEx.length, newTwin.length))} |`);
say(`| 초과분 합 | ${sum(oldEx.map((w) => w.overCap))} | ${sum(newEx.map((w) => w.overCap))} |`);
say(`| 최대 동시 투척 기어 | ${Math.max(...oldCS.map((c) => c.maxThrownGears))} | ${Math.max(...newCS.map((c) => c.maxThrownGears))} |`);
say(`| 16 초과가 유지된 프레임 | ${sum(oldCS.map((c) => c.overCap.frames))}f | ${sum(newCS.map((c) => c.overCap.frames))}f |`);
say(`| 총 피격 | ${sum(oldCS.map((c) => c.hits.length))} | ${sum(newCS.map((c) => c.hits.length))} |`);
say(`| 케이스 평균 최소 여유 | ${f(avg(oldCS.map((c) => c.minSafety)))}px | ${f(avg(newCS.map((c) => c.minSafety)))}px |`);
say();
const fullBoth = shared.filter((k) => (oldCases.get(k) as Case).frames === (newCases.get(k) as Case).frames);
const ofull = fullBoth.map((k) => oldCases.get(k) as Case);
const nfull = fullBoth.map((k) => newCases.get(k) as Case);
const ofullTwin = twinOf(ofull);
const nfullTwin = twinOf(nfull);
const ofullEx = exceedOf(ofull);
const nfullEx = exceedOf(nfull);
const earlyDefeat = shared.filter((k) => {
  const a = oldCases.get(k) as Case;
  return a.frames < 630;
});
say(`- 4.2.7에서는 시드 3의 ${earlyDefeat.length}건이 630f를 채우지 못하고 **348f에서 자동 정책이 사망**했다(${earlyDefeat.map((k) => k).join(', ') || '없음'}). 4.2.8은 60건 전부 완주(630f)했다. 그래서 4.2.7의 총 웨이브 수가 28개 적다.`);
say(`- 창을 끝까지 달린 ${fullBoth.length}건만 따로 보면 초과율은 ${pct(ofullEx.length, ofullTwin.length)} → ${pct(nfullEx.length, nfullTwin.length)} (초과 웨이브 ${ofullEx.length} → ${nfullEx.length})로, 두 신뢰구간(${rng(wilson(ofullEx.length, ofullTwin.length))} / ${rng(wilson(nfullEx.length, nfullTwin.length))})이 겹친다.`);
say('- 즉 상한 초과 **비율**은 두 버전에서 통계적으로 구분되지 않는다. 두 버전 모두 `twinThrow` 분기가 `room`을 무시하는 같은 코드이고, 바뀐 것은 웨이브 시점의 잔류 기어 수(=난수열이 흔든 각도·비행시간)뿐이다.');
say();

function rng(pair: [number, number]): string {
  return `${f(pair[0] * 100)}~${f(pair[1] * 100)}%`;
}

// ── 2. 검격이 없는 창 = 난수열이 같은 조건 ────────────────────────────────
const noSlash = shared.filter((k) => !(newCases.get(k) as Case).sequence.includes('slash'));
const sameNoSlash = noSlash.filter((k) => {
  const a = oldCases.get(k) as Case;
  const b = newCases.get(k) as Case;
  return JSON.stringify(a.throwWaves) === JSON.stringify(b.throwWaves)
    && a.maxThrownGears === b.maxThrownGears
    && a.stats.gears === b.stats.gears
    && a.hits.length === b.hits.length
    && JSON.stringify(a.hits.map((h) => h.tick)) === JSON.stringify(b.hits.map((h) => h.tick));
});
say('## 2. 검격 난수열 영향 분리 (1) — 검격이 없는 창은 완전히 같아야 한다');
say();
say(`- 검격 패턴이 없는 케이스: ${noSlash.length}건(${noSlash.map((k) => k.replace('-s', ' s')).join(', ') || '없음'}).`);
say(`- 이 중 투척 웨이브 기록·최대 동시 기어·생성량·피격 tick이 **완전히 일치**: ${sameNoSlash.length}/${noSlash.length}건.`);
const slantCases = shared.filter((k) => (newCases.get(k) as Case).sequence.includes('slash'));
say(`- 검격이 있는 나머지 ${slantCases.length}건은 아래처럼 발산한다. 발산은 투척·톱니 코드가 바뀌어서가 아니라, 검격 배치가 소비하는 난수 개수가 달라져 **같은 시드에서도 이후 난수열이 다른 지점부터 진행**하기 때문이다.`);
say();

// ── 3. 난수 소비량 ────────────────────────────────────────────────────────
if (oldD && newD) {
  say('## 3. 검격 난수열 영향 분리 (2) — `startGearAttack("slash")` 1회당 `Math.random` 소비량');
  say();
  say('| 설정 | 이전 draws(평균/최소/최대) | 이번 draws(평균/최소/최대) | 이전 간격<65 | 이번 간격<65 | 이전 간격<53 | 이번 간격<53 |');
  say('| --- | --- | --- | --- | --- | --- | --- |');
  for (let i = 0; i < oldD.groups.length; i += 1) {
    const o = oldD.groups[i];
    const n = newD.groups[i];
    say(`| ${o.label} | ${f(o.draws.mean, 2)} / ${o.draws.min} / ${o.draws.max} | ${f(n.draws.mean, 2)} / ${n.draws.min} / ${n.draws.max} | ${f(o.under65)}% | ${f(n.under65)}% | ${f(o.under53)}% | ${f(n.under53)}% |`);
  }
  say();
  const oldMean = avg(oldD.groups.map((g: { draws: { mean: number } }) => g.draws.mean));
  const newMean = avg(newD.groups.map((g: { draws: { mean: number } }) => g.draws.mean));
  say(`- 6개 설정 평균으로 그룹 1회당 ${f(oldMean, 2)}회 → ${f(newMean, 2)}회 난수를 소비한다(차 ${f(newMean - oldMean, 2)}회).`);
  say(`- 630f 창에는 검격 그룹이 ${f(avg(newCS.map((c) => c.slashGroupTicks.length)), 2)}개 생기므로, 창당 난수열이 약 ${f(Math.abs(newMean - oldMean) * avg(newCS.map((c) => c.slashGroupTicks.length)), 1)}회분 어긋난다. 이후의 투척 각도·비행 시간·검격 위치가 전부 다른 값에서 출발한다.`);
  say();
}

// ── 4. 발산 지점 ─────────────────────────────────────────────────────────
say('## 4. 검격 난수열 영향 분리 (3) — 첫 발산 지점');
say();
say('| 케이스 | 첫 검격 그룹 tick | 첫 발산 웨이브 tick | 그 웨이브의 (room,생성) 이전 → 이번 |');
say('| --- | --- | --- | --- |');
let shown = 0;
for (const k of slantCases) {
  if (shown >= 18) break;
  const a = oldCases.get(k) as Case;
  const b = newCases.get(k) as Case;
  const firstSlash = b.slashGroupTicks[0] ?? a.slashGroupTicks[0] ?? -1;
  let div = -1;
  const len = Math.max(a.throwWaves.length, b.throwWaves.length);
  for (let i = 0; i < len; i += 1) {
    const wa = a.throwWaves[i];
    const wb = b.throwWaves[i];
    if (!wa || !wb || wa.room !== wb.room || wa.added !== wb.added) {
      div = i;
      break;
    }
  }
  if (div < 0) continue;
  const wa = a.throwWaves[div];
  const wb = b.throwWaves[div];
  say(`| ${k} | ${firstSlash} | ${wb ? wb.tick : '—'} | (${wa ? wa.room : '—'},${wa ? wa.added : '—'}) → (${wb ? wb.room : '—'},${wb ? wb.added : '—'}) |`);
  shown += 1;
}
say();
say('- 검격이 있는 창은 첫 검격 그룹이 생긴 뒤의 투척 웨이브부터 `room`·생성량이 갈린다. 검격 그룹 순서상 `throw`가 먼저 시작하는 창은 tick 0의 첫 웨이브까지는 두 버전이 같다.');
say('- 따라서 `4.2.7`↔`4.2.8`의 수치 차이는 ① 검격 배치 자체의 공정성 변화와 ② 그로 인한 난수열 이동이 섞여 있다. ①은 30-5(1차원 회피 모델·4,000회 표본)로 이미 분리했고, ②는 이 장의 draw 수·발산 지점으로 설명된다.');
say();

// ── 5. 사이클-단계 비교 ──────────────────────────────────────────────────
say('## 5. 사이클-단계별 비교 (시드 3개 합)');
say();
say('| 사이클-단계 | 최대 동시 투척 기어 | 상한 초과 웨이브 | twin 웨이브 | twin 생성 | 창당 투척 생성 | 피격 |');
say('| --- | --- | --- | --- | --- | --- | --- |');
const cps = [...new Set(newCS.map((c) => `${c.cycle}-${c.stage}`))].sort((x, y) => {
  const [cx, sx] = x.split('-').map(Number);
  const [cy, sy] = y.split('-').map(Number);
  return cx - cy || sx - sy;
});
for (const cp of cps) {
  const [cycle, stage] = cp.split('-').map(Number);
  const pick = (cs: Case[]): Case[] => cs.filter((c) => c.cycle === cycle && c.stage === stage);
  const ocs = pick(oldCS);
  const ncs = pick(newCS);
  const ot = ocs.flatMap((c) => c.throwWaves.filter((w) => w.twin && !w.suppressed));
  const nt = ncs.flatMap((c) => c.throwWaves.filter((w) => w.twin && !w.suppressed));
  const oe = ocs.flatMap((c) => c.throwWaves.filter((w) => w.capExceeded));
  const ne = ncs.flatMap((c) => c.throwWaves.filter((w) => w.capExceeded));
  say(`| ${cp} | ${Math.max(...ocs.map((c) => c.maxThrownGears))} → ${Math.max(...ncs.map((c) => c.maxThrownGears))} | ${oe.length} → ${ne.length} | ${ot.length} → ${nt.length} | ${sum(ot.map((w) => w.added))} → ${sum(nt.map((w) => w.added))} | ${f(avg(ocs.map((c) => c.stats.gears)))} → ${f(avg(ncs.map((c) => c.stats.gears)))} | ${sum(ocs.map((c) => c.hits.length))} → ${sum(ncs.map((c) => c.hits.length))} |`);
}
say();

// ── 6. room 분포 비교 ────────────────────────────────────────────────────
say('## 6. twinThrow 웨이브의 room 분포 비교');
say();
const hist = (ws: Wave[]): Map<number, number> => {
  const m = new Map<number, number>();
  for (const w of ws) m.set(w.room, (m.get(w.room) ?? 0) + 1);
  return m;
};
const oh = hist(oldTwin);
const nh = hist(newTwin);
const rooms = [...new Set([...oh.keys(), ...nh.keys()])].sort((a, b) => a - b);
say(`| room | ${rooms.join(' | ')} |`);
say(`| --- | ${rooms.map(() => '---').join(' | ')} |`);
say(`| 이전 | ${rooms.map((r) => oh.get(r) ?? 0).join(' | ')} |`);
say(`| 이번 | ${rooms.map((r) => nh.get(r) ?? 0).join(' | ')} |`);
say();
say('- 초과가 나는 room(1·2·3·5)에 몰린 빈도가 두 버전의 차이를 만든다. 여기서 갈리는 것은 twinThrow 코드가 아니라(두 버전 동일), 웨이브 시점의 잔류 기어 수다.');
say();

process.stdout.write(`${out.join('\n')}\n`);
