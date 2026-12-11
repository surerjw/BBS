/**
 * Gear Knight 무한모드 2~4사이클 QA 리포트 (CMD-20261211-017, 게임 코드·DB 무변경).
 *
 * 실행: npm run report:gear-endless
 *   (esbuild로 번들한 뒤 node로 실행. 표·계측 결과를 Markdown으로 stdout에 출력한다.)
 *
 * 대상: 무한모드 2·3·4사이클 × 1~4단계 × 시드 1~3 (엔진 계측, 실플레이 아님).
 * 회전기어 안전 경로 분석은 2·3·4사이클 4단계와 3사이클 3단계에만 켠다(격자 탐색 비용).
 */
import { createGearKnightState, startGearAttack } from '../src/game/gearKnight';
import {
  DEFAULT_GEAR_AGENT,
  PLAYER_RADIUS,
  PLAYER_SPEED,
  planRow,
  runGearCase,
  type GearCaseResult,
} from '../tests/gearEndlessHarness';

const CYCLES = [2, 3, 4];
const STAGES = [1, 2, 3, 4];
const SEEDS = [1, 2, 3];
const CORRIDOR_CASES: Array<[number, number, number]> = [
  [2, 4, 1], [3, 4, 1], [4, 4, 1], [3, 3, 1], [2, 3, 1], [3, 3, 2],
];

const f = (n: number, d = 1): string => (Number.isFinite(n) ? n.toFixed(d) : '—');
const out: string[] = [];
const say = (line = ''): void => {
  out.push(line);
};

const results: GearCaseResult[] = [];
let corridorTime = 0;

for (const cycle of CYCLES) {
  for (const stage of STAGES) {
    for (const seed of SEEDS) {
      results.push(runGearCase({ cycle, stage, seed }, DEFAULT_GEAR_AGENT));
    }
  }
}

const corridorResults: GearCaseResult[] = [];
for (const [cycle, stage, seed] of CORRIDOR_CASES) {
  const started = Date.now();
  corridorResults.push(runGearCase({ cycle, stage, seed, corridor: true }, DEFAULT_GEAR_AGENT));
  corridorTime += Date.now() - started;
}

const avg = (values: number[]): number => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : Number.NaN);
const sum = (values: number[]): number => values.reduce((a, b) => a + b, 0);

function groupOf(cycle: number, stage: number): GearCaseResult[] {
  return results.filter((r) => r.cycle === cycle && r.stage === stage);
}

/** 발사 시각 기록으로 tick T에 실제로 위험한 검격 대역을 복원한다(잔류 45f). */
function lethalBandsAt(caseResult: GearCaseResult, tick: number): Array<{ pos: number; orientation: 'h' | 'v'; echo: boolean }> {
  return caseResult.slashFires
    .filter((fire) => tick - fire.tick >= 0 && tick - fire.tick < 45)
    .map((fire) => ({ pos: fire.pos, orientation: fire.orientation, echo: fire.echo }));
}

/** 같은 방향 대역들이 만드는 '가장 넓은 빈 구간'(px). 대역 판정 반폭은 width/2 + 7. */
function largestFreeGap(bands: Array<{ pos: number; orientation: 'h' | 'v'; echo: boolean }>, width: number): { count: number; gap: number } {
  if (bands.length === 0) return { count: 0, gap: 480 };
  const half = width / 2 + PLAYER_RADIUS;
  const intervals = bands
    .map((b) => [b.pos - half, b.pos + half] as [number, number])
    .sort((a, b) => a[0] - b[0]);
  let gap = intervals[0][0]; // 위쪽 여백
  let cursor = intervals[0][1];
  for (let i = 1; i < intervals.length; i += 1) {
    if (intervals[i][0] > cursor) gap = Math.max(gap, intervals[i][0] - cursor);
    cursor = Math.max(cursor, intervals[i][1]);
  }
  gap = Math.max(gap, 480 - cursor);
  return { count: bands.length, gap };
}

function worstBandFrame(caseResult: GearCaseResult): { tick: number; count: number; gap: number } {
  let worst = { tick: -1, count: 0, gap: 480 };
  for (const record of caseResult.frames_records) {
    const bands = lethalBandsAt(caseResult, record.tick);
    if (bands.length === 0) continue;
    const { count, gap } = largestFreeGap(bands, 39);
    if (count > worst.count || (count === worst.count && gap < worst.gap)) {
      worst = { tick: record.tick, count, gap };
    }
  }
  return worst;
}

/**
 * 검격 웨이브 위치 배치 통계(게임 코드의 `startGearAttack`을 그대로 호출).
 * 65px 간격 규칙, 대역 겹침, 가장 넓은 빈 구간을 본다.
 */
function slashPlacementStats(orientation: 'h' | 'v', samples: number): {
  min: number; p1: number; p5: number; p50: number;
  under65: number; under53: number;
  gapMin: number; gapP5: number; gapP50: number; gapUnder40: number;
} {
  const half = 39 / 2 + PLAYER_RADIUS;
  const span: [number, number] = orientation === 'h' ? [90, 480 - 90] : [60, 480 - 60];
  const seps: number[] = [];
  const gaps: number[] = [];
  let under65 = 0;
  let under53 = 0;
  for (let i = 0; i < samples; i += 1) {
    const state = createGearKnightState();
    startGearAttack(state, 'slash', 'impossible', 1, 240, false, orientation, {});
    const pos = state.slashes.map((x) => x.pos).sort((a, b) => a - b);
    let min = Number.POSITIVE_INFINITY;
    for (let k = 1; k < pos.length; k += 1) min = Math.min(min, pos[k] - pos[k - 1]);
    seps.push(min);
    if (min < 65) under65 += 1;
    if (min < half * 2) under53 += 1;
    const intervals = pos.map((x) => [x - half, x + half] as [number, number]);
    let gap = intervals[0][0] - span[0];
    let cursor = intervals[0][1];
    for (let k = 1; k < intervals.length; k += 1) {
      if (intervals[k][0] > cursor) gap = Math.max(gap, intervals[k][0] - cursor);
      cursor = Math.max(cursor, intervals[k][1]);
    }
    gap = Math.max(gap, span[1] - cursor);
    gaps.push(gap);
  }
  const pct = (values: number[], p: number): number => {
    const sorted = [...values].sort((a, b) => a - b);
    return sorted[Math.min(sorted.length - 1, Math.floor(p * (sorted.length - 1)))];
  };
  return {
    min: pct(seps, 0),
    p1: pct(seps, 0.01),
    p5: pct(seps, 0.05),
    p50: pct(seps, 0.5),
    under65: (under65 / samples) * 100,
    under53: (under53 / samples) * 100,
    gapMin: pct(gaps, 0),
    gapP5: pct(gaps, 0.05),
    gapP50: pct(gaps, 0.5),
    gapUnder40: (gaps.filter((g) => g < 40).length / samples) * 100,
  };
}

function echoDeltas(caseResult: GearCaseResult): { matched: number; unmatched: number; deltas: number[] } {
  const fires = caseResult.slashFires;
  const echoes = fires.filter((x) => x.echo);
  const deltas: number[] = [];
  let unmatched = 0;
  for (const e of echoes) {
    const primary = fires.find((p) => !p.echo && p.pos === e.pos && p.orientation === e.orientation && p.tick === e.tick - 54);
    if (primary) deltas.push(e.tick - primary.tick);
    else unmatched += 1;
  }
  return { matched: deltas.length, unmatched, deltas };
}

say('## 1. 표·구성 (사이클 2~4 × 1~4단계)');
say();
say('| 사이클 | 단계 | 실제 패턴 순서 | 적용 변형(mods) | 공격 창 | 투척 간격 | 강화 검격 | slashEcho |');
say('| --- | --- | --- | --- | --- | --- | --- | --- |');
for (const cycle of CYCLES) {
  for (const stage of STAGES) {
    const plan = planRow(cycle, stage);
    const mods = plan.mods;
    const flags: string[] = [];
    if (mods.rotorReverse) flags.push('역방향 회전기어');
    if (mods.twinThrow) flags.push('2방향 교차 투척');
    if (mods.slashEcho) flags.push('검격 2연타');
    if (mods.curvedReturn) flags.push('곡선 귀환');
    if (mods.forceThrows !== undefined) flags.push(`forceThrows ${mods.forceThrows}`);
    if (mods.extraThrows) flags.push(`extraThrows ${mods.extraThrows}`);
    if (mods.extraChain) flags.push(`extraChain ${mods.extraChain}`);
    if (mods.extraChainShots) flags.push(`extraChainShots ${mods.extraChainShots}`);
    if (mods.speedScale) flags.push(`speed ×${mods.speedScale}`);
    if (mods.rotorSpinScale) flags.push(`rotorSpin ×${mods.rotorSpinScale}`);
    say(`| ${cycle} | ${stage} | ${plan.sequence.join(' + ')} | ${flags.join(', ') || '없음'} | ${plan.attackDuration}f | ${plan.throwInterval}f | ${plan.enhancedSlash ? 'O' : '—'} | ${mods.slashEcho ? 'O' : '—'} |`);
  }
}
say();

say('## 2. 케이스별 계측 (시드 1~3 평균/최소/최대)');
say();
say('| 사이클-단계 | 생성 묶음 | SlashAttack | echo | 투척 시도/실제/억제 | chain 기어/탄환 | 회전기어 | 최대 동시 thrown | 최대 chain 탄환 | 최대 활성 검격 | 피격(평균) | 최소 여유(평균) | 겹침 쌍 최대 |');
say('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
for (const cycle of CYCLES) {
  for (const stage of STAGES) {
    const group = groupOf(cycle, stage);
    const attempts = avg(group.map((r) => r.stats.throwAttempts));
    const gears = avg(group.map((r) => r.stats.gears));
    const suppressed = avg(group.map((r) => r.stats.throwSuppressed));
    say(`| ${cycle}-${stage} | ${avg(group.map((r) => r.stats.groups))} | ${avg(group.map((r) => r.stats.slashes))} | ${avg(group.map((r) => r.stats.echoSlashes))} | ${f(attempts, 1)} / ${f(gears, 1)} / ${f(suppressed, 1)} | ${avg(group.map((r) => r.stats.chainGears))} / ${avg(group.map((r) => r.stats.chainShots))} | ${avg(group.map((r) => r.stats.rotors))} | ${Math.max(...group.map((r) => r.maxThrown))} | ${Math.max(...group.map((r) => r.maxChainBullets))} | ${Math.max(...group.map((r) => r.maxLiveSlashes))} | ${f(avg(group.map((r) => r.hits.length)), 2)} | ${f(avg(group.map((r) => r.minSafety)), 1)} | ${Math.max(...group.map((r) => r.maxOverlapPairs))} |`);
  }
}
say();
say(`- 하네스는 컴포넌트의 무한모드 보스 턴 루프(순서·간격·SOFT_CAP)를 재현하고 실제 엔진 함수 4개와 실제 표 3개를 호출한다. 난이도는 무한모드 고정값 \`impossible\`. 회피 정책은 룩어헤드 빔(horizon ${DEFAULT_GEAR_AGENT.horizon}f·beam ${DEFAULT_GEAR_AGENT.beam}·9방향).`);
say(`- 피격 0인 케이스가 많다는 것은 "사람도 안전"의 증거가 아니다. 같은 조건에서 자동 정책이 맞은 케이스는 그대로 기록했다.`);
say();

say('## 3. slashEcho 발생 조건·빈도');
say();
say('| 사이클 | 단계 | 표 변형 | 회전기어 동시 사용 | 실제 echo 적용 | 창당 생성 echo | 발사 간격 |');
say('| --- | --- | --- | --- | --- | --- | --- |');
for (const cycle of CYCLES) {
  for (const stage of STAGES) {
    const plan = planRow(cycle, stage);
    const group = groupOf(cycle, stage);
    const patched = plan.mods.slashEcho === true;
    const delta = group.map((r) => echoDeltas(r));
    const matched = sum(delta.map((d) => d.matched));
    const unmatched = sum(delta.map((d) => d.unmatched));
    say(`| ${cycle} | ${stage} | ${patched ? '검격 2연타' : (cycle === 3 ? '역회전(2연타 포함)' : '없음')} | ${plan.sequence.includes('rotor') ? 'O' : '—'} | ${patched ? (plan.sequence.includes('slash') ? 'O' : 'O(검격 없음)') : '—'} | ${avg(group.map((r) => r.stats.echoSlashes))} | ${matched ? `${matched}건 54f 일치${unmatched ? ` / 미일치 ${unmatched}` : ''}` : '—'} |`);
  }
}
say();
const echoCases = results.filter((r) => r.stats.echoSlashes > 0);
const allDeltas = echoCases.flatMap((r) => echoDeltas(r).deltas);
const unmatchedEcho = echoCases.reduce((acc, r) => acc + echoDeltas(r).unmatched, 0);
say(`- echo가 실제로 생성된 케이스: ${echoCases.length}건 / 전체 ${results.length}건. 1차 발사 → 2차 발사 간격: ${[...new Set(allDeltas)].sort((a, b) => a - b).join(', ')}f (조건대로 54f 일치 ${sum(echoCases.map((r) => echoDeltas(r).matched))}건, 대응 1차 발사를 찾지 못한 echo ${unmatchedEcho}건)`);
say(`- 1차 검격 잔류는 45f(불가능 기준), echo는 54f 뒤 발사이므로 판정 공백 9f가 있다. 그동안 화면에는 echo의 빨간 예고 띠가 깔려 "띠는 연속, 판정은 분리" 상태다.`);
const dupPositions = results.map((r) => {
  const byPos = new Map<string, number>();
  for (const fire of r.slashFires) {
    if (fire.echo) continue;
    const key = `${fire.orientation}:${fire.pos.toFixed(2)}`;
    byPos.set(key, (byPos.get(key) ?? 0) + 1);
  }
  return [...byPos.values()].filter((n) => n > 1).length;
});
say(`- 한 판 안에서 같은 위치·방향으로 다시 발사된 검격: ${sum(dupPositions)}건(시드 3개 합). 위치 간격 65px 규칙이 12회 시도 후 포기되면 같은 자리가 나올 수 있다.`);
say(`- echo는 3사이클의 표 변형에만 있고, 4사이클 표에는 없다(2사이클도 없음). 3사이클에서도 회전기어가 함께 쓰이는 4단계에서는 공정성 규칙(\`endlessMods\`)이 \`slashEcho\`를 끄고, 검격 자체가 \`fairSequence\`에서 빠진다.`);
const echoCaseTicks = echoCases.map((r) => `${r.cycle}-${r.stage}s${r.seed}:${r.stats.echoSlashes}`).slice(0, 12);
say(`- 케이스별 생성 수(앞 12건): ${echoCaseTicks.join(', ')}`);
say();

say('## 4. 검격 — 위치 간격 규칙과 위험 대역');
say();
say('`startGearAttack`은 웨이브 위치를 무작위로 12번 뽑아 65px 간격을 확인하고, 모두 실패하면 마지막 후보를 그대로 쓴다. 그 결과를 4,000회 표본으로 쟀다.');
say();
say('| 방향 | 최소 간격 min / p1 / p5 / p50 | 간격 < 65px | 대역 겹침(<53px) | 가장 넓은 빈 구간 p5 / p50 / min | 빈 구간 < 40px |');
say('| --- | --- | --- | --- | --- | --- |');
for (const orientation of ['h', 'v'] as const) {
  const stats = slashPlacementStats(orientation, 4000);
  say(`| ${orientation === 'h' ? '수평(무작위 위치)' : '수직(플레이어 조준)'} | ${stats.min.toFixed(1)} / ${stats.p1.toFixed(1)} / ${stats.p5.toFixed(1)} / ${stats.p50.toFixed(1)} | ${stats.under65.toFixed(1)}% | ${stats.under53.toFixed(1)}% | ${stats.gapP5.toFixed(1)} / ${stats.gapP50.toFixed(1)} / ${stats.gapMin.toFixed(1)} | ${stats.gapUnder40.toFixed(1)}% |`);
}
say();
say(`- 판정 반폭 ${39 / 2 + PLAYER_RADIUS}px(폭 39 + 플레이어 반지름 7)이라 중심 간격 53px 미만이면 두 대역의 위험 구역이 겹친다.`);
say('- 즉 "4웨이브를 65px씩 띄운다"는 의도는 절반 이상의 판에서 지켜지지 않고, 반대로 아주 넓게 비는 판도 생겨 판마다 난이도 편차가 커진다.');
say();
say('| 사이클-단계 | 최악 tick | 동시 위험 대역 | 가장 넓은 빈 구간(px) |');
say('| --- | --- | --- | --- |');
for (const cycle of CYCLES) {
  for (const stage of STAGES) {
    const plans = groupOf(cycle, stage);
    if (!plans[0].slashFires.length) {
      say(`| ${cycle}-${stage} | — | 검격 없음 | — |`);
      continue;
    }
    const worsts = plans.map((r) => worstBandFrame(r));
    const target = worsts.reduce((a, b) => (b.count > a.count || (b.count === a.count && b.gap < a.gap) ? b : a));
    say(`| ${cycle}-${stage} | ${target.tick} | ${target.count}개 | ${f(target.gap, 1)} |`);
  }
}
say();
say('- 빈 구간은 같은 방향 대역 사이의 여유 폭이며, 플레이어 **중심**이 들어갈 수 있는 폭이다. 위 표는 실제 시뮬레이션에서 가장 빡빡했던 프레임이다.');
say();

say('## 5. 회전기어 — 수명·안전 경로');
say();
const rotorCases = results.filter((r) => r.stats.rotors > 0);
const lifetimes = rotorCases.flatMap((r) => r.rotorLifetimes.map((l) => (l.died === null ? r.frames - l.born : l.died - l.born)));
say(`- 회전기어가 등장한 케이스: ${rotorCases.length}건 (2·3·4사이클 4단계). 창당 생성 ${avg(rotorCases.map((r) => r.stats.rotors)).toFixed(1)}개, 관측 수명 ${Math.min(...lifetimes)}~${Math.max(...lifetimes)}f(평균 ${avg(lifetimes).toFixed(0)}f), 최대 동시 1개.`);
say(`- 무한모드 회전기어 파라미터(불가능): outerR 136 · armWidth 26 · teeth 6 · gapDeg 45° · 이동 2.21×speedScale · 회전 0.0016rad/f×rotorSpinScale.`);
say(`- 안전 통로 폭(호 반경 ${136 - 13}px 기준): 45° = ${(45 * Math.PI / 180 * (136 - 13)).toFixed(1)}px. 이빨 15°, 이빨 주기 60°.`);
say();
say('| 케이스 | 프레임 | 안전 셀 최소 | 도달 가능 셀(tick≥60 최소 / 마지막) | 최대 안전 영역 최소 | 도달 불가 프레임 | 플레이어 위험 프레임 |');
say('| --- | --- | --- | --- | --- | --- | --- |');
for (const c of corridorResults) {
  const frames = c.corridor ?? [];
  const warm = frames.filter((x) => x.tick >= 60);
  const minReach = warm.length ? Math.min(...warm.map((x) => x.reachableCells)) : Number.NaN;
  const last = frames[frames.length - 1];
  say(`| ${c.cycle}-${c.stage} s${c.seed} | ${frames.length} | ${Math.min(...frames.map((x) => x.safeCells))} | ${minReach} / ${last ? last.reachableCells : '—'} | ${Math.min(...frames.map((x) => x.largestRegion))} | ${frames.filter((x) => x.reachableCells === 0).length} | ${frames.filter((x) => !x.playerSafe).length} |`);
}
say();
say(`- 격자 8px, 셀 판정은 실제 \`gearKnightHitTest\`(플레이어 반지름 7). 도달 시각은 8방향 이동 비용(거리/${PLAYER_SPEED}px/f)을 누적하므로 순간이동 경로는 표현되지 않는다.`);
say(`- 플레이어 위험 프레임은 피격 직후 90f 무적 구간과 겹친다(맞은 뒤에도 위험 지역에 남아 있음).`);
say(`- 이 표는 **격자 표본**이며 연속 공간에서의 경로 존재 증명이 아니다. 회전기어 안전 경로 분석 ${corridorResults.length}건에 ${(corridorTime / 1000).toFixed(1)}초가 걸렸다.`);
say();

say('## 6. 기어 투척·회수·겹침');
say();
say('| 사이클-단계 | 투척 시도/실제/억제(회) | 최대 동시 기어(전체/톱니 제외) | 회수 건수 | 회수 소요(평균 f) | 곡선 귀환 | 겹침 쌍 최대 |');
say('| --- | --- | --- | --- | --- | --- | --- |');
for (const cycle of CYCLES) {
  for (const stage of STAGES) {
    const plans = groupOf(cycle, stage);
    const returns = plans.flatMap((r) => r.gearReturns);
    const curved = plans[0].mods.curvedReturn === true;
    say(`| ${cycle}-${stage} | ${avg(plans.map((r) => r.stats.throwAttempts)).toFixed(1)} / ${avg(plans.map((r) => r.stats.gears)).toFixed(1)} / ${avg(plans.map((r) => r.stats.throwSuppressed)).toFixed(1)} | ${Math.max(...plans.map((r) => r.maxThrown))} / ${Math.max(...plans.map((r) => r.maxThrownGears))} | ${returns.length} | ${returns.length ? avg(returns.map((x) => x.endTick - x.turnTick)).toFixed(1) : '—'} | ${curved ? 'O' : '—'} | ${Math.max(...plans.map((r) => r.maxOverlapPairs))} |`);
  }
}
say();
say(`- 억제 = \`spawnThrowWave\`의 SOFT_CAP(16) 때문에 웨이브는 호출됐지만 기어가 하나도 안 나온 경우. 상한은 **Beta 4.2.7부터 실제 투척 기어만** 센다(그 이전에는 같은 \`state.thrown\`에 쌓이는 톱니 탄환까지 세어 복합 단계 투척이 굶었다).`);
const capExceeded = sum(results.map((r) => r.stats.capExceeded));
say(`- SOFT_CAP(16) 초과: 관측 ${capExceeded}건. 정적으로는 \`twinThrow\` 분기가 \`room\`을 무시하고 \`perSide\`(2~3) × 2개를 내므로 room이 1~3일 때 최대 21개까지 넘길 수 있다(이번 사이클 2~4에서는 발생하지 않음).`);
const returnsAll = results.flatMap((r) => r.gearReturns);
const curvedReturns = returnsAll.filter((x) => x.curved);
const straightReturns = returnsAll.filter((x) => !x.curved);
say(`- 회수 판정: 전체 ${returnsAll.length}건 중 origin 24px 이내 복귀 ${returnsAll.filter((x) => x.reached).length}건, 나머지 ${returnsAll.length - returnsAll.filter((x) => x.reached).length}건은 화면 경계 밖으로 나가 제거.`);
say(`- 곡선 귀환(cycle 4 등장): ${curvedReturns.length}건, 평균 소요 ${curvedReturns.length ? avg(curvedReturns.map((x) => x.endTick - x.turnTick)).toFixed(1) : '—'}f, 직선 대비 최대 측면 이탈 평균 ${curvedReturns.length ? avg(curvedReturns.map((x) => x.maxDev)).toFixed(1) : '—'}px(최대 ${curvedReturns.length ? Math.max(...curvedReturns.map((x) => x.maxDev)).toFixed(1) : '—'}px).`);
say(`- 직선 귀환: ${straightReturns.length}건, 평균 ${straightReturns.length ? avg(straightReturns.map((x) => x.endTick - x.turnTick)).toFixed(1) : '—'}f, 이탈 평균 ${straightReturns.length ? avg(straightReturns.map((x) => x.maxDev)).toFixed(1) : '—'}px.`);
say();

say('## 7. chain(톱니) 패턴');
say();
say('| 사이클-단계 | chain 기어 생성 | 발사 탄환 | 최대 동시 chain 탄환 | 첫 맞물림 tick(케이스 s1) |');
say('| --- | --- | --- | --- | --- |');
for (const cycle of CYCLES) {
  for (const stage of STAGES) {
    const plans = groupOf(cycle, stage);
    if (!plans[0].stats.chainGears) {
      say(`| ${cycle}-${stage} | — | — | — | chain 없음 |`);
      continue;
    }
    const engages = plans[0].chainEngages.map((e) => e.tick).slice(0, 6);
    say(`| ${cycle}-${stage} | ${avg(plans.map((r) => r.stats.chainGears))} | ${avg(plans.map((r) => r.stats.chainShots))} | ${Math.max(...plans.map((r) => r.maxChainBullets))} | ${engages.join(', ')} |`);
  }
}
say();

say('## 8. 피격 기록 (자동 회피 정책)');
say();
const hits = results.flatMap((r) => r.hits);
if (hits.length === 0) {
  say('- 피격 0건.');
} else {
  say('| 사이클-단계-시드 | tick | 피해 | HP | 원인 | 여유(px) |');
  say('| --- | --- | --- | --- | --- | --- |');
  for (const r of results) {
    for (const h of r.hits) {
      say(`| ${r.cycle}-${r.stage}-s${r.seed} | ${h.tick} | ${h.damage} | ${h.hpBefore}→${h.hpAfter} | ${h.sources.join('/')} | ${f(h.safety, 1)} |`);
    }
  }
}
say();
const bySource = new Map<string, number>();
for (const h of hits) {
  const key = h.sources.join('/') || 'unknown';
  bySource.set(key, (bySource.get(key) ?? 0) + 1);
}
say(`- 원인별: ${[...bySource.entries()].map(([k, v]) => `${k} ${v}`).join(' · ') || '없음'} — 총 ${hits.length}회, ${results.length}케이스(각 ${Math.round(avg(results.map((r) => r.frames)))}프레임 창).`);
say(`- 케이스 평균 피해량: ${avg(results.map((r) => r.hpLost)).toFixed(2)} HP / 5. 최종 HP 평균 ${avg(results.map((r) => r.hp)).toFixed(2)}.`);
say();

say('## 9. 재현 조건');
say();
say('- 기준선: Beta 4.2.6 / 게임 커밋 `e5a061e` 위의 `ed41711` 상태. 게임 코드·표·버전은 이번 작업에서 변경하지 않았다.');
say('- 실행: `npm run report:gear-endless` (esbuild 번들 → node). 난수는 시드로 고정(mulberry32 계열, `tests/gearEndlessHarness.ts`).');
say(`- 케이스: ${CYCLES.join('·')}사이클 × ${STAGES.join('·')}단계 × 시드 ${SEEDS.join('·')} = ${results.length}건 + 안전 경로 분석 ${corridorResults.length}건.`);
say('- 회피 정책: 룩어헤드 빔, horizon 20f, beam 14, 9방향(정지 포함), 여유 상한 40px.');
say('- 계측의 한계: 엔진 함수를 직접 호출하는 재현 루프이므로 React 컴포넌트의 렌더·입력·타이머(전환 900/880/860ms, 일시정지)는 포함하지 않는다. 실제 브라우저·실기기 검증과 구분한다.');
say();

process.stdout.write(`${out.join('\n')}\n`);
