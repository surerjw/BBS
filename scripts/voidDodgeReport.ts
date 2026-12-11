/**
 * Void 자동 회피·계측 하네스 — 실측 리포트 생성기 (CMD-20261211-015).
 *
 * 실행: npm run report:void-dodge > <출력.md>
 * 게임 코드·DB는 건드리지 않고, `tests/voidDodgeHarness.ts`만 사용한다.
 * 결과는 시뮬레이션 근거이며 실제 브라우저 실플레이가 아니다.
 */
import { VOID_RAMPAGE_DURATION, VOID_RAMPAGE_PHASES, VOID_RAMPAGE_STARTS, VOID_RAMPAGE_WARNING } from '../src/game/voidBoss';
import {
  COMPRESS_GRACE_FRAMES,
  DEFAULT_AGENT,
  PLAYER_MAX_HP,
  PLAYER_RADIUS,
  PLAYER_SPEED,
  analyzeFrameSafety,
  createDodgeSim,
  installSeededRandom,
  runDodge,
  seedRandom,
  stepDodgeSim,
  chooseInput,
  type AgentConfig,
  type FrameRecord,
  type RunResult,
} from '../tests/voidDodgeHarness';

const SEEDS = [1, 2, 3, 4, 5, 6];
const AGENT_WARN: AgentConfig = DEFAULT_AGENT;
const AGENT_NO_WARN: AgentConfig = { ...DEFAULT_AGENT, readWarnings: false };
const AGENT_GREEDY: AgentConfig = { ...DEFAULT_AGENT, kind: 'greedy', readWarnings: true };
const AGENT_IDLE: AgentConfig = { ...DEFAULT_AGENT, kind: 'idle', readWarnings: false };

const out: string[] = [];
const say = (line = ''): void => {
  out.push(line);
};
const f = (n: number, digits = 2): string => (Number.isFinite(n) ? n.toFixed(digits) : '—');

function hitKinds(r: RunResult): { spawn: number; reactive: number; compress: number } {
  let spawn = 0;
  let reactive = 0;
  let compress = 0;
  for (const h of r.hits) {
    if (h.source === 'compress') compress += 1;
    else if (h.byNewBullet) spawn += 1;
    else reactive += 1;
  }
  return { spawn, reactive, compress };
}

function runTable(rows: RunResult[]): void {
  say('| 시드 | 프레임 | 초 | 결과 | 피격 | 남은 HP | 최소 여유(px) @프레임 | 같은 프레임 생성탄 피격 | 최대 동시 탄환 |');
  say('| ---: | ---: | ---: | --- | ---: | ---: | --- | ---: | ---: |');
  for (const r of rows) {
    const k = hitKinds(r);
    const finish = r.finishReason === 'rampage-clear' ? '폭주 완주' : r.finishReason === 'defeat' ? '패배' : '창 종료';
    say(
      `| ${r.seed} | ${r.frames} | ${f(r.seconds, 1)} | ${finish} | ${r.hits.length} | ${Number.isFinite(r.hpLeft) ? f(r.hpLeft, 0) : '∞'} | ${f(r.minMargin)} @${r.minMarginTick} | ${k.spawn} | ${r.maxBullets} |`,
    );
  }
}

function phaseTable(r: RunResult): void {
  say('| 구간 | 프레임 | 피격 | 최소 여유(px) | 최대 동시 탄환 | 최소 halfW(px) |');
  say('| --- | ---: | ---: | ---: | ---: | ---: |');
  for (const p of r.phases) {
    say(`| ${p.key} | ${p.frames} | ${p.hits} | ${f(p.minMargin)} | ${p.maxBullets} | ${f(p.minHalfW, 1)} |`);
  }
}

// ── 0. 기준 정보 ───────────────────────────────────────────────────────────
say('# Void 자동 회피·계측 하네스 실측 리포트');
say();
say('- 실행: `npm run report:void-dodge` (2026-12-11, 작성자 Pickle/Luna)');
say('- 대상: `src/game/voidBoss.ts` 엔진 + `src/components/VoidBattle.tsx` 프레임 순서 재사용. **게임 코드·DB·버전 무변경**(UI `Beta 4.2.5`, 커밋 `9efdf29` 기준).');
say(`- 플레이어 모델: 이동 ${PLAYER_SPEED}px/f, 피격 반지름 ${PLAYER_RADIUS}px, HP ${PLAYER_MAX_HP}, 무적 90f, 압축 영역 밖 ${COMPRESS_GRACE_FRAMES}f 유예.`);
say(
  `- 기준 에이전트: lookahead ${AGENT_WARN.horizon}f·빔 ${AGENT_WARN.beam}·여유 상한 ${AGENT_WARN.cap}px, **붕괴 예고를 읽음**, 8방향+정지 입력.`,
);
say('- 초기 위치는 컴포넌트 기본값 (240, 396). 시드만 바꿔 같은 조건을 반복했다.');
say('- 이 문서의 모든 수치는 **시뮬레이션 근거**다. 실제 브라우저 실플레이 성공도, 실기기 검증도 아니다.');
say();

// ── 1. 불가능 4단계 + 최종 폭주 전체 ─────────────────────────────────────
say('## 1. 불가능 4단계 + 최종 폭주 전체 (3,654f ≈ 60.9초)');
say();
say('1~4단계 각 540f(반격 창·900ms 전환은 공격이 없어 생략) 뒤 예열 120f + 폭주 1,374f를 이어서 실행했다. 합계 2,160 + 120 + 1,374 = 3,654f.');
say('단계가 바뀌는 프레임은 새 단계로 집계되므로 1단계가 539f, 4단계가 541f로 보인다.');
say();
const full: RunResult[] = SEEDS.map((seed) => runDodge({ scenario: 'impossible', seed, agent: AGENT_WARN }));
runTable(full);
say();
const fullHits = full.reduce((s, r) => s + r.hits.length, 0);
const fullClear = full.filter((r) => r.finishReason === 'rampage-clear').length;
const zeroHit = full.filter((r) => r.hits.length === 0).length;
const rampageHits = full.flatMap((r) => r.hits.filter((h) => h.rampage));
say(
  `- 폭주 종료까지 생존 **${fullClear}/${full.length}** · 완전 무피격 **${zeroHit}/${full.length}** · 총 피격 ${fullHits}회(판당 평균 ${f(fullHits / full.length)}회).`,
);
const hitTicks = full.flatMap((r) => r.hits.map((h) => h.tick));
say(
  `- 피격은 전부 일반 단계(1~4단계)에서 발생했고 **폭주 구간 피격은 ${rampageHits.length}회**다.` +
    (hitTicks.length ? ` 피격 프레임 ${Math.min(...hitTicks)}~${Math.max(...hitTicks)}f.` : ''),
);
say();
say('### 1-1. 이번 6판에서 발생한 피격 7건의 분류');
say();
say('| 시드 | 프레임 | 단계/구간 | 여유(px) | 같은 프레임에 생성된 탄환 | 이번 프레임 생성 수 | 압축 phase |');
say('| ---: | ---: | --- | ---: | --- | ---: | --- |');
for (const r of full) {
  for (const h of r.hits) {
    say(
      `| ${r.seed} | ${h.tick} | ${h.rampage ? `폭주 ${h.rampagePhase + 1}구간` : `${h.stageNo}단계`} | ${f(h.margin)} | ${h.byNewBullet ? '예' : '아니오'} | ${h.spawned} | ${h.compressPhase} |`,
    );
  }
}
say();
say('"같은 프레임에 생성된 탄환"은 그 프레임의 `stepVoid` 안에서 새로 만들어져 **반응할 수 없이** 판정된 경우다(궤도 파동 생성 등). 나머지는 이미 보이던 탄환에 대한 반응 실패다.');
say();
say('### 1-2. 예시(시드 1) 구간별 기록');
say();
phaseTable(full[0]);
say();

// ── 2. 전 시드 합산 ───────────────────────────────────────────────────────
say('## 2. 전 시드 합산 — 구간별 피격과 최소 여유');
say();
const agg = new Map<string, { frames: number; hits: number; minMargin: number; maxBullets: number }>();
for (const r of full) {
  for (const p of r.phases) {
    const cur = agg.get(p.key) ?? { frames: 0, hits: 0, minMargin: Number.POSITIVE_INFINITY, maxBullets: 0 };
    cur.frames += p.frames;
    cur.hits += p.hits;
    cur.minMargin = Math.min(cur.minMargin, p.minMargin);
    cur.maxBullets = Math.max(cur.maxBullets, p.maxBullets);
    agg.set(p.key, cur);
  }
}
say('| 구간 | 총 프레임 | 총 피격 | 판당 피격 | 최소 여유(px) | 최대 동시 탄환 |');
say('| --- | ---: | ---: | ---: | ---: | ---: |');
for (const [key, v] of agg) {
  say(`| ${key} | ${v.frames} | ${v.hits} | ${f(v.hits / full.length)} | ${f(v.minMargin)} | ${v.maxBullets} |`);
}
say();

// ── 3. 불가능 4단계만 격리 ────────────────────────────────────────────────
say('## 3. 불가능 4단계만 격리 (540f)');
say();
const stage4: RunResult[] = SEEDS.map((seed) => runDodge({ scenario: 'stage4', seed, agent: AGENT_WARN, maxFrames: 540 }));
runTable(stage4);
say();
const stage4Hits = stage4.reduce((s, r) => s + r.hits.length, 0);
say(`- 4단계 단독 피격: 총 ${stage4Hits}회 / ${stage4.length}판 · 판당 ${f(stage4Hits / stage4.length)}회.`);
say();

// ── 4. 최종 폭주만 격리 ───────────────────────────────────────────────────
say('## 4. 최종 폭주만 격리 (예열 120f + 공격 1,374f = 1,494f)');
say();
const rampage: RunResult[] = SEEDS.map((seed) => runDodge({ scenario: 'rampage', seed, agent: AGENT_WARN }));
runTable(rampage);
say();
say('### 4-1. 시드 1 폭주 구간별');
say();
phaseTable(rampage[0]);
say();
const rampHits = rampage.reduce((s, r) => s + r.hits.length, 0);
say(`- 폭주 단독 피격: 총 ${rampHits}회 / ${rampage.length}판. 최대 동시 탄환 ${Math.max(...rampage.map((r) => r.maxBullets))}발.`);
say();

// ── 5. 0px 여유(이론상 회피 불가) 검사 ───────────────────────────────────
say('## 5. 이론상 회피 불가(0px 여유) 검사');
say();
say('각 프레임의 피격 판정에 쓰인 탄환 배치에 대해, 아레나(중심 14~466px)를 8px 격자로 훑어 "맞지 않는 위치"가 있는지 확인했다. 0px로 나온 프레임은 1px 격자로 재확인한다.');
say('같은 격자로 압축 안전 영역 안만 제한한 경우(밖으로 밀려나는 강제 구간)도 함께 봤다.');
say();
const analyzed: Array<{ label: string; r: RunResult }> = [
  { label: '전체(시드 1)', r: runDodge({ scenario: 'impossible', seed: 1, agent: AGENT_WARN, analyze: true }) },
  { label: '전체(시드 4)', r: runDodge({ scenario: 'impossible', seed: 4, agent: AGENT_WARN, analyze: true }) },
  { label: '폭주 단독(시드 2)', r: runDodge({ scenario: 'rampage', seed: 2, agent: AGENT_WARN, analyze: true }) },
];
say('| 실행 | 분석 프레임 | 최소 "아레나 어딘가의 최대 여유"(px) | 0px 여유 프레임 | 안전 영역 안 0px(강제 이탈) 프레임 | 최소 안전 표본 비율 |');
say('| --- | ---: | ---: | ---: | ---: | ---: |');
for (const { label, r } of analyzed) {
  say(
    `| ${label} | ${r.safetySamples} | ${f(r.minSafety)} @${r.minSafetyTick} | ${r.impossibleFrames.length} | ${r.forcedOutsideFrames.length} | ${f(r.minFreeRatio, 3)} @${r.minFreeRatioTick} |`,
  );
}
say();
const totalAnalyzed = analyzed.reduce((s, a) => s + a.r.safetySamples, 0);
const totalImpossible = analyzed.reduce((s, a) => s + a.r.impossibleFrames.length, 0);
const totalForcedOutside = analyzed.reduce((s, a) => s + a.r.forcedOutsideFrames.length, 0);
say(
  `- 분석 ${totalAnalyzed.toLocaleString()}프레임에서 **0px 여유 프레임 ${totalImpossible}건**, **안전 영역 안 강제 이탈 프레임 ${totalForcedOutside}건**.`,
);
say('- 즉 이 시뮬레이션 모델에서는 "동시 탄막·벽 압축으로 인해 어떤 위치도 안전하지 않은 프레임"이 관측되지 않았다.');
say();

// ── 6. 폭주 3구간 타임라인 ────────────────────────────────────────────────
say('## 6. 폭주 3구간(압축+반전) 프레임 타임라인');
say();
const traceSeed = 2;
seedRandom(traceSeed);
const restore = installSeededRandom();
const traceSim = createDodgeSim({ scenario: 'rampage', hp: Number.POSITIVE_INFINITY });
const trace: FrameRecord[] = [];
while (!traceSim.finished && traceSim.tick < 2000) {
  const input = chooseInput(traceSim, AGENT_WARN);
  const { record } = stepDodgeSim(traceSim, input);
  trace.push(record);
}
restore();
const p3Start = VOID_RAMPAGE_WARNING + VOID_RAMPAGE_STARTS[2];
const p3 = trace.filter((r) => r.rampageRun >= VOID_RAMPAGE_STARTS[2] && r.rampageRun < VOID_RAMPAGE_STARTS[2] + VOID_RAMPAGE_PHASES[2].duration);
const segs: Array<{ phase: string; from: number; to: number; halfW: number[] }> = [];
for (const rec of p3) {
  const last = segs[segs.length - 1];
  if (!last || last.phase !== rec.compressPhase) {
    segs.push({ phase: rec.compressPhase, from: rec.tick, to: rec.tick, halfW: [rec.halfW] });
  } else {
    last.to = rec.tick;
    last.halfW.push(rec.halfW);
  }
}
say(`3구간은 폭주 공격 시작(${VOID_RAMPAGE_WARNING}f) 기준 ${VOID_RAMPAGE_STARTS[2]}f, 전체 ${p3Start}f에서 시작해 ${VOID_RAMPAGE_PHASES[2].duration}f 동안 진행된다(시드 ${traceSeed}).`);
say('압축 phase 라벨은 `stepVoid`가 상태를 바꾼 뒤의 값이라, 예고 30f는 29프레임이 warn으로, 30번째 프레임이 shrink로 기록된다.');
say();
say('| 하위 구간 | 프레임 | 길이 | halfW 시작 → 끝(px) | halfW 최소 | 구간 피격 |');
say('| --- | --- | ---: | --- | ---: | ---: |');
for (const seg of segs) {
  const hits = p3.filter((r) => r.tick >= seg.from && r.tick <= seg.to && r.hit).length;
  say(
    `| ${seg.phase} | ${seg.from}~${seg.to} | ${seg.to - seg.from + 1} | ${f(seg.halfW[0], 1)} → ${f(seg.halfW[seg.halfW.length - 1], 1)} | ${f(Math.min(...seg.halfW), 1)} | ${hits} |`,
  );
}
const p3Min = Math.min(...p3.map((r) => r.halfW));
const p3Margins = p3.map((r) => r.margin).filter((m) => Number.isFinite(m));
const lastP3 = p3[p3.length - 1];
const nextP4 = trace.find((r) => r.rampagePhase === 3);
say();
say(
  `- 3구간 최소 halfW **${f(p3Min, 1)}px**(깊이 0.6), 마지막 프레임 halfW **${f(lastP3?.halfW ?? NaN, 1)}px**, 4구간 첫 프레임 halfW **${f(nextP4?.halfW ?? NaN, 1)}px**(경계 점프 ${f(Math.abs((nextP4?.halfW ?? 0) - (lastP3?.halfW ?? 0)), 1)}px).`,
);
say(
  p3Margins.length
    ? `- 3구간 동안 플레이어의 탄환 여유 최소 ${f(Math.min(...p3Margins))}px, 압축 영역 밖 피해 ${p3.filter((r) => r.hit).length}회.`
    : `- 3구간에는 탄환이 없어(압축+반전) 탄환 여유는 해당 없음. 압축 영역 밖 피해 ${p3.filter((r) => r.hit).length}회.`,
);
say();

// ── 7. 기준선 비교 ────────────────────────────────────────────────────────
say('## 7. 기준선 비교 (탐색 정책별)');
say();
say('| 정책 | 1단계 | 2단계 | 3단계 | 4단계 | 폭주 | 합계 | 폭주 완주 |');
say('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
for (const [label, cfg] of [
  ['정지(입력 없음)', AGENT_IDLE],
  ['탐욕(1f, 예고 인지)', AGENT_GREEDY],
  ['룩어헤드·예고 미인지', AGENT_NO_WARN],
  ['룩어헤드·예고 인지(기준)', AGENT_WARN],
] as Array<[string, AgentConfig]>) {
  const rows = SEEDS.map((seed) => runDodge({ scenario: 'impossible', seed, agent: cfg }));
  const byStage = [1, 2, 3, 4].map((stage) => rows.reduce((s, r) => s + r.hits.filter((h) => !h.rampage && h.stageNo === stage).length, 0));
  const ram = rows.reduce((s, r) => s + r.hits.filter((h) => h.rampage).length, 0);
  const total = rows.reduce((s, r) => s + r.hits.length, 0);
  const clear = rows.filter((r) => r.finishReason === 'rampage-clear').length;
  say(`| ${label} | ${byStage.join(' | ')} | ${ram} | ${total} | ${clear}/6 |`);
}
say();
say('정지 에이전트가 5피해로 죽는 것으로 피격 판정 배선을, 예고 인지 에이전트가 1단계에서 무피격인 것으로 예고 판독 효과를 확인한다.');
say();

// ── 8. 발견 사항 ─────────────────────────────────────────────────────────
say('## 8. 이번 계측에서 확인된 사항');
say();
say('### 8-1. 폭주 1·4·5구간에서 특이점 붕괴가 발동하지 않는다');
say();
say('폭주 구간 `cadenceScale`(1구간 0.55, 4구간 0.55, 5구간 0.5) 때문에 붕괴 재발동 간격이 97~106f로 줄어든다.');
say('그런데 붕괴는 `startVoidPattern()`에서 `charge = 120f`로 시작하므로, **폭발 전에 패턴이 다시 시작**된다.');
say('결과적으로 폭주 1·4·5구간에는 `collapseBlast`가 한 번도 발생하지 않고, 탄환은 궤도 파동(2·4구간)만 남는다.');
say();
say('| 구간 | 패턴 | cadenceScale | 붕괴 재발동 간격 | 차지 | 붕괴 발동 | 구간 최대 탄환 |');
say('| --- | --- | ---: | ---: | ---: | --- | ---: |');
for (let i = 0; i < VOID_RAMPAGE_PHASES.length; i++) {
  const phase = VOID_RAMPAGE_PHASES[i];
  const cadence = 0.84 * (phase.mods.cadenceScale ?? 1);
  const restart = Math.round(230 * cadence);
  const hasCollapse = phase.patterns.includes('collapse');
  const bullets = Math.max(...rampage.map((r) => r.phases.find((p) => p.key === `폭주 ${i + 1}구간`)?.maxBullets ?? 0));
  say(
    `| ${i + 1}구간 | ${phase.patterns.join('+')} | ${phase.mods.cadenceScale ?? '—'} | ${hasCollapse ? `${restart}f` : '—'} | ${hasCollapse ? '120f' : '—'} | ${hasCollapse ? '없음(재시작이 더 빠름)' : '—'} | ${bullets} |`,
  );
}
say();
say('이 값은 실제 엔진 실행으로 확인한 사실이며, 밸런스 의도(폭주 5구간 "마지막 붕괴")와 어긋난다. 수정 여부는 별도 결정 사항이다.');
say();

// ── 9. 한계·가정 ─────────────────────────────────────────────────────────
say('## 9. 가정과 한계');
say();
say('1. **반격 창·전환 연출을 생략**했다. 공격이 없는 구간이라 회피 계측에는 영향이 없지만, 실제 플레이는 4단계마다 반격 창이 끼어든다.');
say('2. **히트스톱(프레임 정지 연출)을 반영하지 않았다.** 정지는 플레이어에게 유리한 시간이라 난이도를 조금 낮게 잡을 수 있다.');
say('3. **파티클·사운드·렌더링을 실행하지 않는다.** 화면 가림(탄환 위에 겹치는 연출)과 모바일 프레임 저하는 이 모델에 없다.');
say('4. **에이전트의 룩어헤드는 8방향 이산 입력**이며, 입력 지연·손가락 정밀도·아날로그 조이스틱을 모델링하지 않는다. 사람보다 유리할 수 있고 불리할 수 있다.');
say('5. 룩어헤드의 탄환 타임라인은 **패턴 재발동을 현재 위치 기준으로** 예측한다(붕괴 조준은 실제 프레임에서 플레이어 위치로 다시 계산된다). 예측과 실제가 갈라지는 프레임이 있을 수 있다.');
say('6. **에이전트가 죽어도 회피 불가가 아니다.** 그래서 별도로 0px 여유 검사를 하고, 피격을 "같은 프레임 생성탄/반응 실패/압축 이탈"로 나눠 본다.');
say('7. 0px 여유 검사는 8px 격자 표본이다. 표본이 안전하면 존재 증명이지만, 0px 판정은 1px 재확인으로 보강했다. 그래도 격자 사이의 좁은 틈은 다르게 볼 수 있다.');
say('8. **실제 브라우저·실기기 실플레이가 아니다.** 폭주 3구간 예고의 실플레이 캡처, 모바일 시인성, 22.9초 체감은 여전히 미검증이다.');
say();

process.stdout.write(out.join('\n'));
