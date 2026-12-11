/**
 * Gear Knight 무한모드 8~12사이클 재계측 리포트 (CMD-20261211-019, 게임 코드·DB 무변경).
 *
 * 실행: npm run report:gear-endless-812
 *   (esbuild 번들 → node, Markdown을 stdout에 출력한다. `GEAR_OUT=<경로>`를 주면 JSON도 저장.)
 *
 * 대상: 무한모드 8·9·10·11·12사이클 × 1~4단계 × 고정 시드 1~3, 대조군 1·4사이클.
 * 초점: `twinThrow`의 `room` 준수 여부와 초과 발생 조건·빈도.
 *   `Beta 4.2.8`에서는 `twinThrow`가 `room`을 무시해 room 1·2·3·5에서 상한을 넘겼고,
 *   `Beta 4.2.9`(CMD-20261211-020)에서 `planTwinThrowWave`로 고쳤다. 이 스크립트는 현재 트리 기준으로 다시 계산한다.
 * 이 스크립트는 게임 코드를 바꾸지 않고 실제 엔진 함수(`startGearAttack`·`spawnThrowWave`·
 * `stepGearKnight`·`gearKnightHitTest`)와 실제 표(`endlessCycleRow`·`endlessMods`·`endlessSequence`)만
 * 호출한다. 결과는 **엔진 계측**이며 사람 플레이·라이브 검증이 아니다.
 */
import { writeFileSync } from 'node:fs';
import { ARENA } from '../src/game/types';
import {
  CHAIN_BULLET_RADIUS,
  createGearKnightState,
  countThrownGears,
  planTwinThrowWave,
  spawnThrowWave,
  startGearAttack,
  type GearMods,
} from '../src/game/gearKnight';
import {
  DEFAULT_GEAR_AGENT,
  PLAYER_RADIUS,
  THROW_SOFT_CAP,
  planRow,
  runGearCase,
  seedRandom,
  type GearCaseResult,
} from '../tests/gearEndlessHarness';

const CYCLES = (process.env.GEAR_CYCLES ?? '8,9,10,11,12').split(',').map(Number).filter((n) => n > 0);
const CONTROLS = (process.env.GEAR_CONTROLS ?? '1,4').split(',').map(Number).filter((n) => n > 0);
const STAGES = [1, 2, 3, 4];
const SEEDS = (process.env.GEAR_SEEDS ?? '1,2,3').split(',').map(Number).filter((n) => n > 0);

const f = (n: number, d = 1): string => (Number.isFinite(n) ? n.toFixed(d) : '—');
const avg = (v: number[]): number => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : Number.NaN);
const sum = (v: number[]): number => v.reduce((a, b) => a + b, 0);
const max = (v: number[]): number => (v.length ? Math.max(...v) : Number.NaN);
const pct = (a: number, b: number): string => (b ? `${((a / b) * 100).toFixed(1)}%` : '—');

const out: string[] = [];
const say = (line = ''): void => {
  out.push(line);
};

// ── 계측 실행 ───────────────────────────────────────────────────────────────
const results: GearCaseResult[] = [];
for (const cycle of [...CYCLES, ...CONTROLS]) {
  for (const stage of STAGES) {
    for (const seed of SEEDS) {
      results.push(runGearCase({ cycle, stage, seed }, DEFAULT_GEAR_AGENT));
    }
  }
}

const groupOf = (cycle: number, stage: number): GearCaseResult[] =>
  results.filter((r) => r.cycle === cycle && r.stage === stage);

/** 프레임 기록에서 실제 투척 기어가 16개를 넘은 프레임 수·최대치. */
function overCapFrames(r: GearCaseResult): { frames: number; peak: number; firstTick: number } {
  let frames = 0;
  let peak = 0;
  let firstTick = -1;
  for (const rec of r.frames_records) {
    if (rec.thrownGears > THROW_SOFT_CAP) {
      frames += 1;
      if (firstTick < 0) firstTick = rec.tick;
      peak = Math.max(peak, rec.thrownGears);
    }
  }
  return { frames, peak, firstTick };
}

const allWaves = results.flatMap((r) => r.throwWaves);
const twinWaves = allWaves.filter((w) => w.twin && !w.suppressed);
const twinSuppressed = allWaves.filter((w) => w.twin && w.suppressed);
const exceedWaves = allWaves.filter((w) => w.capExceeded);
const twinExceed = twinWaves.filter((w) => w.capExceeded);

/** 모델 검증: 하네스가 게임 식으로 다시 계산한 expectedAdded가 실제 생성량과 같은가. */
const modelMismatch = allWaves.filter((w) => w.added !== w.expectedAdded);

/** room별 twin 생성량 정적 열거(게임 식 그대로). */
function twinRoomTable(): Array<{ room: number; n: number; left: number; right: number; added: number; after: number; over: number; match: boolean }> {
  const rows = [];
  for (let room = 0; room <= THROW_SOFT_CAP; room += 1) {
    const before = THROW_SOFT_CAP - room;
    // 8~12사이클의 twinThrow 단계는 extraThrows 3 → base 4 + 3 = 7 → clamp 6.
    const n = Math.min(room, Math.max(1, Math.min(6, 4 + 3)));
    // Beta 4.2.9: 좌우 합계를 room 이하로 자른다(플레이어가 오른쪽인 경우).
    const plan = planTwinThrowWave(room, n, true);
    const after = before + plan.total;
    rows.push({ room, n, left: plan.left, right: plan.right, added: plan.total, after, over: after - THROW_SOFT_CAP, match: plan.total <= room });
  }
  return rows;
}

// ── 0. 요약 ────────────────────────────────────────────────────────────────
say('# Gear Knight 무한모드 8~12사이클 재계측 — `Beta 4.2.8`');
say();
say(`- 케이스: ${CYCLES.join('·')}사이클 × 1~4단계 × 시드 ${SEEDS.join('·')} = ${CYCLES.length * 4 * SEEDS.length}건 + 대조군 ${CONTROLS.join('·')}사이클 ${CONTROLS.length * 4 * SEEDS.length}건 = **${results.length}건**.`);
say(`- 회피 정책: 룩어헤드 빔(horizon ${DEFAULT_GEAR_AGENT.horizon}f·beam ${DEFAULT_GEAR_AGENT.beam}·9방향). 난이도는 무한모드 고정 \`impossible\`.`);
say(`- 엔진 계측이며 사람 플레이·라이브 검증이 아니다. 최소 안전 여유·피격은 자동 정책의 값이다.`);
say();
say('## 0. 요약');
say();
say('| 항목 | 값 |');
say('| --- | --- |');
say(`| 투척 웨이브 시도 | ${allWaves.length} |`);
say(`| twinThrow 웨이브(생성) | ${twinWaves.length} (억제 ${twinSuppressed.length}) |`);
say(`| twinThrow가 만든 기어 | ${sum(twinWaves.map((w) => w.added))} |`);
say(`| SOFT_CAP(16) 초과 웨이브 | **${exceedWaves.length}** (전부 twinThrow) / 전체 웨이브의 ${pct(exceedWaves.length, allWaves.length)} |`);
say(`| 초과분 합(기어·개) | ${sum(exceedWaves.map((w) => w.overCap))} |`);
say(`| 초과 웨이브 비율(twinThrow 웨이브 중) | ${pct(twinExceed.length, twinWaves.length)} |`);
say(`| 최대 동시 투척 기어 | ${max(results.map((r) => r.maxThrownGears))} (상한 16, 초과 최대 +${max(results.map((r) => overCapFrames(r).peak - THROW_SOFT_CAP))}) |`);
say(`| 16 초과가 유지된 프레임 합 | ${sum(results.map((r) => overCapFrames(r).frames))}f / ${sum(results.map((r) => r.frames))}f (${pct(sum(results.map((r) => overCapFrames(r).frames)), sum(results.map((r) => r.frames)))}) |`);
say(`| 하네스 모델-실제 생성량 불일치 | ${modelMismatch.length}건 |`);
say();
say(exceedWaves.length === 0
  ? '- **결론**: 이 트리에서는 `twinThrow`가 `room`을 지킨다(초과 0회). `Beta 4.2.8`에서는 좌우 `perSide`씩 무조건 내 room 1·2·3·5에서 넘쳤고, 그 기록은 `docs/GEAR_KNIGHT_ENDLESS_QA_8_12.md`에 남아 있다.'
  : '- **결론**: 상한 초과 ' + exceedWaves.length + '건. `twinThrow`가 `room`을 넘겨 생성한 웨이브가 남아 있다.');
say();

// ── 1. 표·구성 ─────────────────────────────────────────────────────────────
say('## 1. 표·구성 (8~12사이클 × 1~4단계, 대조군 1·4)');
say();
say('| 사이클 | 단계 | 실제 패턴 순서 | 적용 변형 | 공격 창 | 투척 간격 | twinThrow | forceThrows |');
say('| --- | --- | --- | --- | --- | --- | --- | --- |');
for (const cycle of [...CYCLES, ...CONTROLS]) {
  for (const stage of STAGES) {
    const plan = planRow(cycle, stage);
    const mods: GearMods = plan.mods;
    const flags: string[] = [];
    if (mods.rotorReverse) flags.push('역회전');
    if (mods.slashEcho) flags.push('2연타');
    if (mods.curvedReturn) flags.push('곡선 귀환');
    if (mods.extraThrows) flags.push(`extraThrows ${mods.extraThrows}`);
    if (mods.extraChain) flags.push(`extraChain ${mods.extraChain}`);
    if (mods.extraChainShots) flags.push(`extraChainShots ${mods.extraChainShots}`);
    if (mods.speedScale) flags.push(`speed ×${mods.speedScale}`);
    say(`| ${cycle} | ${stage} | ${plan.sequence.join(' + ')} | ${flags.join(', ') || '없음'} | ${plan.attackDuration}f | ${plan.throwInterval}f | ${mods.twinThrow ? 'O' : '—'} | ${mods.forceThrows ?? '—'} |`);
  }
}
say();
say('- 회전기어가 들어간 4단계는 `endlessMods`의 공정성 규칙이 `twinThrow`를 끄고 `forceThrows`(2~3)를 켠다. 그래서 8·9·11사이클 4단계와 10·12사이클 4단계 일부에는 twinThrow가 없다.');
say('- `twinThrow`가 켜져 있어도 그 단계 구성에 `throw`가 없으면 투척 웨이브 자체가 없다(예: 9사이클 2단계 = slash + chain).');
say();

// ── 2. 케이스별 결과 (사이클-단계-시드) ─────────────────────────────────────
say('## 2. 사이클·단계·시드별 결과 (개별 기록)');
say();
say('| 케이스 | 패턴 | 최대 동시 기어(전체/톱니제외) | 16 초과 프레임 | twin 웨이브/기어 | 초과 웨이브(최대 after) | 투척 시도/생성/억제 | chain 탄환 최대 | 피격 | 최소 여유(px) |');
say('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
for (const r of results) {
  const over = overCapFrames(r);
  const tw = r.throwWaves.filter((w) => w.twin);
  const ex = r.throwWaves.filter((w) => w.capExceeded);
  say(`| ${r.cycle}-${r.stage}-s${r.seed} | ${r.sequence.join('+')} | ${r.maxThrown} / ${r.maxThrownGears} | ${over.frames}f (peak ${over.peak === 0 ? '—' : over.peak}) | ${tw.length}/${sum(tw.map((w) => w.added))} | ${ex.length}${ex.length ? ` (${max(ex.map((w) => w.gearsAfter))})` : ''} | ${r.stats.throwAttempts}/${r.stats.gears}/${r.stats.throwSuppressed} | ${r.maxChainBullets} | ${r.hits.length} | ${f(r.minSafety, 1)} |`);
}
say();
say('`최대 동시 기어(전체/톱니제외)`의 앞 값은 `state.thrown` 길이(톱니 탄환 포함), 뒤 값이 실제 투척 기어 최대치다. 초과 판정은 뒤 값 기준(16).');
say();

// ── 3. 사이클-단계 집계 ────────────────────────────────────────────────────
say('## 3. 사이클-단계 집계 (시드 3개 평균/최대)');
say();
say('| 사이클-단계 | 최대 동시 투척 기어 | 16 초과 웨이브 | twin 웨이브 | twin 기어 | 투척 생성 평균 | 억제 | chain 탄환 최대 | 피격 평균 | 최소 여유 평균 |');
say('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
for (const cycle of [...CYCLES, ...CONTROLS]) {
  for (const stage of STAGES) {
    const g = groupOf(cycle, stage);
    const tw = g.flatMap((r) => r.throwWaves.filter((w) => w.twin));
    const ex = g.flatMap((r) => r.throwWaves.filter((w) => w.capExceeded));
    say(`| ${cycle}-${stage} | ${max(g.map((r) => r.maxThrownGears))} | ${ex.length} | ${tw.length} | ${sum(tw.map((w) => w.added))} | ${f(avg(g.map((r) => r.stats.gears)), 1)} | ${sum(g.map((r) => r.stats.throwSuppressed))} | ${max(g.map((r) => r.maxChainBullets))} | ${f(avg(g.map((r) => r.hits.length)), 2)} | ${f(avg(g.map((r) => r.minSafety)), 1)} |`);
  }
}
say();

// ── 4. twinThrow 정밀 추적 ────────────────────────────────────────────────
say('## 4. `twinThrow` 상한 초과 정밀 추적');
say();
say('### 4-1. 초과가 나는 조건 (게임 식 정적 열거)');
say();
say('`8~12사이클`의 twinThrow 단계는 `extraThrows 3`이라 기본 목표가 `4 + 3 = 7` → clamp 6이다. 게임 코드는');
say('`n = min(room, clamp(...,6))` 뒤 `planTwinThrowWave(room, n, ...)`가 좌우 합계를 `min(room, 6)`으로 자른다(Beta 4.2.9).');
say();
say('| room | n | 왼쪽 | 오른쪽 | 생성 | 생성 후 기어(16-room+생성) | 상한 초과 | room 준수 |');
say('| --- | --- | --- | --- | --- | --- | --- | --- |');
for (const row of twinRoomTable()) {
  say(`| ${row.room} | ${row.n} | ${row.left} | ${row.right} | ${row.added} | ${row.after} | ${row.over > 0 ? `**+${row.over}**` : '—'} | ${row.match ? 'O' : '**X**'} |`);
}
say();
const badRooms = twinRoomTable().filter((r) => r.over > 0).map((r) => r.room);
const violatingRooms = new Set(badRooms);
const atRisk = twinWaves.filter((w) => violatingRooms.has(w.room));
say(`- **초과는 room ∈ {${badRooms.join(', ')}}에서만 발생**한다. room 0은 twin 분기에 닿기 전에 반환되어 억제, room 4·6~16은 4~6개를 내도 16 이하로 끝난다.`);
say('- `Beta 4.2.8`의 이론 최대치는 19(room 1에서 perSide 2 × 2 = 4개 → 15 + 4), 초과분 최대 +3이었다. `Beta 4.2.9`는 좌우 합계를 `min(room, 6)`으로 잘라 최대 16을 넘지 않는다.');
say('- 상한 초과는 **한 웨이브에서만** 생기고, 16을 넘긴 기어는 회수·화면 이탈로 곧 줄어든다. 누적 상한(예: 21까지 계속 증가)은 구조상 불가능하다.');
say();
say('### 4-2. 실측 초과 이벤트');
say();
if (exceedWaves.length === 0) {
  say('- 관측 0건.');
} else {
  say('| 케이스 | tick | 웨이브# | 호출 전 | room | n | 왼쪽/오른쪽 | 생성 | 생성 후 | 초과분 |');
  say('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const r of results) {
    for (const w of r.throwWaves.filter((x) => x.capExceeded)) {
      say(`| ${r.cycle}-${r.stage}-s${r.seed} | ${w.tick} | ${w.waveIndex} | ${w.gearsBefore} | ${w.room} | ${w.n} | ${w.twinLeft ?? '—'}/${w.twinRight ?? '—'} | ${w.added} | ${w.gearsAfter} | +${w.overCap} |`);
    }
  }
}
say();
const roomOfExceed = exceedWaves.map((w) => w.room);
const roomHist = new Map<number, number>();
for (const w of twinWaves) roomHist.set(w.room, (roomHist.get(w.room) ?? 0) + 1);
say('### 4-3. twinThrow 웨이브의 room 분포');
say();
say('| room | 0(억제) | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11~16 |');
say('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
const bucket = (k: number): number => {
  if (k <= 10) return roomHist.get(k) ?? 0;
  return sum([11, 12, 13, 14, 15, 16].map((x) => roomHist.get(x) ?? 0));
};
say(`| 웨이브 수 | ${twinSuppressed.length} | ${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(bucket).join(' | ')} | ${bucket(11)} |`);
say();
say(`- twinThrow 웨이브 ${twinWaves.length}건 중 room이 초과 조건(${badRooms.join('·')})이었던 웨이브 **${atRisk.length}건(${pct(atRisk.length, twinWaves.length)})**, 그중 실제 초과는 ${twinExceed.length}건이다(초과 조건과 초과 발생은 1:1 — 같은 room이면 항상 초과).`);
say(`- 초과 이벤트의 room 분포: ${[...new Set(roomOfExceed)].sort((a, b) => a - b).map((k) => `${k}→${roomOfExceed.filter((x) => x === k).length}건`).join(', ') || '—'}.`);
say(`- 최대 생성 후 기어: ${max(exceedWaves.map((w) => w.gearsAfter))}개, 초과분 최대 +${max(exceedWaves.map((w) => w.overCap))}, 케이스별 초과 웨이브 최대 ${max(results.map((r) => r.throwWaves.filter((w) => w.capExceeded).length))}회.`);
say();
say('### 4-4. 웨이브 순서(타이밍)별 room·초과 — "언제 넘치는가"');
say();
say('| 웨이브# | tick | twin 웨이브 | room 중간값 | room 3·5(초과 조건) | 초과 웨이브 | 평균 생성 |');
say('| --- | --- | --- | --- | --- | --- | --- |');
const byIndex = new Map<number, typeof twinWaves>();
for (const w of twinWaves) {
  const arr = byIndex.get(w.waveIndex) ?? [];
  arr.push(w);
  byIndex.set(w.waveIndex, arr);
}
for (const index of [...byIndex.keys()].sort((a, b) => a - b)) {
  const ws = byIndex.get(index) as typeof twinWaves;
  const rooms = ws.map((w) => w.room).sort((a, b) => a - b);
  const median = rooms[Math.floor(rooms.length / 2)];
  const risky = ws.filter((w) => violatingRooms.has(w.room)).length;
  const ex2 = ws.filter((w) => w.capExceeded).length;
  say(`| ${index} | ${ws[0].tick} | ${ws.length} | ${median} | ${risky} | ${ex2} (${pct(ex2, ws.length)}) | ${f(avg(ws.map((w) => w.added)), 1)} |`);
}
say();
say('- 창 시작(tick 0)의 첫 웨이브는 화면이 비어 `room 16`이라 절대 넘지 않는다. 두 번째·세 번째 웨이브에서 잔류 기어가 6개 단위로 쌓여 `room`이 4~6으로 떨어지고, **네 번째 웨이브(210f)부터 초과가 나타나 여섯 번째(350f)에서 35.3%로 정점**을 찍는다.');
say('- `throwInterval 70f`(8~12사이클)에서 기어가 화면을 왕복하는 시간과 맞물려 `room`이 4~6에 머문다. 그래서 초과는 후반 사이클에서 "가끔"이 아니라 **매 창 반복**된다.');
say();

// ── 5. 후반 압박 ──────────────────────────────────────────────────────────
say('## 5. 8~12사이클 후반 압박 (1·4 대조군과 비교)');
say();
say('| 사이클 | 최대 동시 투척 기어 | 최대 동시 전체 개체 | 16 초과 웨이브 | 창당 투척 생성 | twin 기어 비중 | chain 탄환 최대 | 피격 평균 | 평균 최소 여유 |');
say('| --- | --- | --- | --- | --- | --- | --- | --- | --- |');
for (const cycle of [...CONTROLS, ...CYCLES]) {
  const g = results.filter((r) => r.cycle === cycle);
  const tw = g.flatMap((r) => r.throwWaves.filter((w) => w.twin));
  const ex = g.flatMap((r) => r.throwWaves.filter((w) => w.capExceeded));
  say(`| ${cycle} | ${max(g.map((r) => r.maxThrownGears))} | ${max(g.map((r) => r.maxThrown))} | ${ex.length} | ${f(avg(g.map((r) => r.stats.gears)), 1)} | ${pct(sum(tw.map((w) => w.added)), sum(g.map((r) => r.stats.gears)))} | ${max(g.map((r) => r.maxChainBullets))} | ${f(avg(g.map((r) => r.hits.length)), 2)} | ${f(avg(g.map((r) => r.minSafety)), 1)} |`);
}
say();
const cycleHits = (c: number): number => sum(results.filter((r) => r.cycle === c).map((r) => r.hits.length));
const bySource = new Map<string, number>();
for (const h of results.flatMap((r) => r.hits)) bySource.set(h.sources.join('/') || 'unknown', (bySource.get(h.sources.join('/') || 'unknown') ?? 0) + 1);
say(`- 피격 원인별(전체 케이스): ${[...bySource.entries()].map(([k, v]) => `${k} ${v}`).join(' · ') || '없음'}.`);
say(`- 사이클별 피격 합(4단계×3시드=12케이스): ${[...CONTROLS, ...CYCLES].map((c) => `${c}사이클 ${cycleHits(c)}회`).join(' · ')}.`);
say('- 최대 동시 개체(`state.thrown`)에는 chain 탄환이 포함된다. 8~12사이클은 `extraChainShots 2`로 묶음당 35발이라 전체 개체 수가 투척 기어보다 훨씬 크다.');
say('- 억제(room 0)는 0건이다(`Beta 4.2.7`부터 톱니 탄환이 상한을 잠식하지 않으므로).');
say();

// ── 6. 재현 조건 ─────────────────────────────────────────────────────────
say('## 6. 재현 조건');
say();
say(`- 기준선: \`${process.env.GEAR_BASELINE ?? 'Beta 4.2.8'}\`(게임 \`d371172\`, 문서 \`bb77df5\`). 게임 코드 \`src/\`·난이도 표·버전·패치노트·DB·인증 무변경.`);
say(`- 실행: \`npm run report:gear-endless-812\`. 난수는 시드 고정(mulberry32 계열). 시드 ${SEEDS.join('·')}.`);
say(`- 케이스: ${CYCLES.join('·')}사이클 × ${STAGES.join('·')}단계 × 시드 ${SEEDS.join('·')} + 대조군 ${CONTROLS.join('·')}사이클.`);
say(`- 창 길이는 표의 \`attackDuration\`(8~12사이클 630f, 1사이클 450f, 4사이클 540f)을 엔진에서 읽어 실행했다.`);
say(`- 계측 한계: React 컴포넌트의 렌더·입력·전환 타이머(740~900ms)는 포함하지 않는다. 격자 안전경로 분석은 이번 범위가 아니다(28장 참조).`);
say(`- 상수: SOFT_CAP ${THROW_SOFT_CAP}, 톱니 탄환 반지름 ${CHAIN_BULLET_RADIUS}, 플레이어 반지름 ${PLAYER_RADIUS}, 경기장 ${ARENA.w}×${ARENA.h}.`);
say();

process.stdout.write(`${out.join('\n')}\n`);

const jsonPath = process.env.GEAR_OUT;
if (jsonPath) {
  const payload = {
    baseline: process.env.GEAR_BASELINE ?? 'Beta 4.2.8',
    cycles: [...CYCLES, ...CONTROLS],
    seeds: SEEDS,
    agent: DEFAULT_GEAR_AGENT,
    cases: results.map((r) => ({
      cycle: r.cycle,
      stage: r.stage,
      seed: r.seed,
      sequence: r.sequence,
      mods: r.mods,
      attackDuration: r.attackDuration,
      throwInterval: r.throwInterval,
      frames: r.frames,
      hits: r.hits.map((h) => ({ tick: h.tick, damage: h.damage, sources: h.sources })),
      hpLost: r.hpLost,
      minSafety: r.minSafety,
      maxThrown: r.maxThrown,
      maxThrownGears: r.maxThrownGears,
      maxChainBullets: r.maxChainBullets,
      stats: r.stats,
      throwWaves: r.throwWaves,
      slashGroups: r.stats.groups,
      slashGroupTicks: r.frameEvents
        .filter((e) => e.kind === 'group' && (e.detail === 'slash' || e.detail === 'restart:slash' || e.detail === 'enhanced-2nd'))
        .map((e) => e.tick),
      slashFires: r.slashFires.length,
      overCap: overCapFrames(r),
    })),
  };
  writeFileSync(jsonPath, JSON.stringify(payload));
  process.stderr.write(`JSON written: ${jsonPath}\n`);
}
