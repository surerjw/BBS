/**
 * Void 후속 QA — V-4(폭주 1구간 설계 의도) 분석 + 궤도 밀도·공정성 추가 계측 (CMD-20261212-027).
 *
 * 실행: npm run report:void-qa-027 -- [v4|waves|all]
 * 게임 코드(`src/`)·DB·버전은 건드리지 않는다. `src/game/voidBoss.ts`의 실제 함수와
 * `tests/voidDodgeHarness.ts`(VoidBattle.tsx 프레임 순서 재현)만 사용한다.
 *
 * v4   : 폭주 1구간 240f의 차지/폭발 프레임, 2차 폭발이 실제로 몇 프레임에 나는지,
 *        cadence 0.55→0.50 후보의 실효성(재발동 하한 121f), 구간 연장 후보별 폭발 수·경계 잔여 수명,
 *        폭주 5구간 압박 배분(차지/폭발/휴식 프레임).
 * waves: 궤도 활성 파동 수 / 방출탄 포함 공격 파동 수 / 정리 후 남은 탄환 수 /
 *        여러 파동 방출탄이 동시에 플레이어를 압박한 프레임 — 시드 1~6 독립 분포.
 */
import fs from 'node:fs';
import path from 'node:path';
import { ARENA } from '../src/game/types';
import {
  VOID_COLLAPSE_CHARGE_FRAMES,
  VOID_COLLAPSE_MIN_INTERVAL_FRAMES,
  VOID_ORBIT_DISSOLVE_FRAMES,
  VOID_ORBIT_MAX_WAVES,
  VOID_RAMPAGE_DURATION,
  VOID_RAMPAGE_PHASES,
  VOID_RAMPAGE_WARNING,
  createVoidEngine,
  startVoidPattern,
  stepVoid,
  voidBase,
  voidCycleRow,
  voidPatternDue,
  type Difficulty,
  type VoidBullet,
  type VoidEngine,
  type VoidMods,
} from '../src/game/voidBoss';
import {
  DEFAULT_AGENT,
  PLAYER_CLAMP,
  PLAYER_RADIUS,
  PLAYER_SPEED,
  chooseInput,
  createDodgeSim,
  installSeededRandom,
  resetBulletKindTracking,
  seedRandom,
  startStage,
  stepDodgeSim,
  type DodgeSim,
} from '../tests/voidDodgeHarness';

const MODE = (process.argv[2] ?? 'all') as 'v4' | 'waves' | 'all';
const OUT_DIR = path.join('docs', 'data', 'void-qa-20261212', 'cmd027');
fs.mkdirSync(OUT_DIR, { recursive: true });

const out: string[] = [];
const say = (line = ''): void => {
  out.push(line);
};
const n1 = (v: number): string => (Number.isFinite(v) ? v.toFixed(1) : '—');
const sec = (f: number): string => `${(f / 60).toFixed(2)}초`;

// ═══════════════════════════════════════════════════════════════════════════
// 1. V-4 — 폭주 1구간(240f)의 차지·폭발 프레임
// ═══════════════════════════════════════════════════════════════════════════
interface PhaseRun {
  phase: number;
  frames: number;
  chargeStarts: number[];
  blasts: number[];
  blastWaveBullets: number[];
  blastShardBullets: number[];
  chargeFrames: number;
  blastFrames: number;
  idleFrames: number;
  spawnedTotal: number;
  bulletMax: number;
  endCharge: number;
  endPhase: string;
  bulletsAtEnd: number;
}

const ANCHOR = { x: ARENA.w / 2, y: ARENA.h - 84 };

/**
 * 폭주 구간 하나를 `stepRampage`와 같은 순서(패턴 발동 → stepVoid)로 실행한다.
 * 구간 경계는 컴포넌트가 정하므로, 여기서는 넘긴 `frames`만큼 계속 돌린다(경계 연장 분석용).
 */
function runPhase(phaseIndex: number, frames: number, modsOverride?: VoidMods): PhaseRun {
  const phase = VOID_RAMPAGE_PHASES[phaseIndex];
  const mods = modsOverride ?? phase.mods;
  const engine = createVoidEngine();
  const player = { ...ANCHOR };
  for (const pattern of phase.patterns) startVoidPattern(engine, pattern, 'impossible', 4, player, mods);
  const run: PhaseRun = {
    phase: phaseIndex + 1,
    frames,
    chargeStarts: [0],
    blasts: [],
    blastWaveBullets: [],
    blastShardBullets: [],
    chargeFrames: 0,
    blastFrames: 0,
    idleFrames: 0,
    spawnedTotal: 0,
    bulletMax: 0,
    endCharge: 0,
    endPhase: 'idle',
    bulletsAtEnd: 0,
  };
  for (let f = 1; f <= frames; f++) {
    const events: string[] = [];
    for (const pattern of phase.patterns) {
      if (!voidPatternDue(engine, pattern)) continue;
      events.push(...startVoidPattern(engine, pattern, 'impossible', 4, player, mods));
      if (pattern === 'collapse') run.chargeStarts.push(f);
    }
    const before = new Set<VoidBullet>(engine.bullets);
    const result = stepVoid(engine, 'impossible', player, mods);
    events.push(...result.events);
    const spawned = engine.bullets.filter((b) => !before.has(b));
    run.spawnedTotal += spawned.length;
    for (const e of events) {
      if (e !== 'collapseBlast') continue;
      run.blasts.push(f);
      run.blastWaveBullets.push(spawned.filter((b) => b.kind === 'wave').length);
      run.blastShardBullets.push(spawned.filter((b) => b.kind === 'shard').length);
    }
    if (engine.collapse.phase === 'charge') run.chargeFrames += 1;
    else if (engine.collapse.phase === 'blast') run.blastFrames += 1;
    else run.idleFrames += 1;
    run.bulletMax = Math.max(run.bulletMax, engine.bullets.length);
  }
  run.endCharge = engine.collapse.charge;
  run.endPhase = engine.collapse.phase;
  run.bulletsAtEnd = engine.bullets.length;
  return run;
}

/** 폭주 1구간 재발동 간격(엔진이 실제로 쓰는 값). */
function collapseInterval(phaseIndex: number, modsOverride?: VoidMods): number {
  const phase = VOID_RAMPAGE_PHASES[phaseIndex];
  const mods = modsOverride ?? phase.mods;
  const engine = createVoidEngine();
  startVoidPattern(engine, 'collapse', 'impossible', 4, { ...ANCHOR }, mods);
  return engine.timers.collapse;
}

function v4(): void {
  say('## V-4. 폭주 1구간(240f) — 설계 의도 대조');
  say();
  const p1 = VOID_RAMPAGE_PHASES[0];
  const interval = collapseInterval(0);
  say('### 1) 현재 값의 프레임 구조');
  say();
  say(`- 구간 길이 **${p1.duration}f = ${sec(p1.duration)}** (구간 메시지: "${p1.message}")`);
  say(`- 붕괴 재발동 간격 **${interval}f** (계산 ${Math.round(230 * 0.84 * (p1.mods.cadenceScale ?? 1))}f → 하한 ${VOID_COLLAPSE_MIN_INTERVAL_FRAMES}f 적용)`);
  say(`- 차지 ${VOID_COLLAPSE_CHARGE_FRAMES}f, 동시 활성 파동 상한 ${VOID_ORBIT_MAX_WAVES}, 잔상 ${VOID_ORBIT_DISSOLVE_FRAMES}f`);
  say();
  const cur = runPhase(0, p1.duration);
  say('| 구간 | 길이 | 차지 발동 프레임 | 폭발 프레임 | 폭발당 파동/파편 | 차지 유지 | 폭발 유지 | 휴지 | 생성 탄환 | 최대 동시 | 종료 시 차지 | 종료 시 탄환 |');
  say('| --- | ---: | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
  const row = (label: string, r: PhaseRun): string =>
    `| ${label} | ${r.frames}f | ${r.chargeStarts.join(', ') || '—'} | ${r.blasts.join(', ') || '없음'} | ${r.blasts.map((_, i) => `${r.blastWaveBullets[i]}/${r.blastShardBullets[i]}`).join(', ') || '—'} | ${r.chargeFrames}f | ${r.blastFrames}f | ${r.idleFrames}f | ${r.spawnedTotal} | ${r.bulletMax} | ${r.endCharge} (${r.endPhase}) | ${r.bulletsAtEnd} |`;
  say(row('폭주 1구간(현재)', cur));
  say();
  say('### 2) 구간을 계속 돌렸을 때 두 번째 폭발이 나는 프레임');
  say();
  const cont = runPhase(0, 400);
  say(`- 400f까지 연장 실행: 차지 발동 **${cont.chargeStarts.join(', ')}** · 폭발 **${cont.blasts.join(', ')}**`);
  say(`- 즉 두 번째 폭발은 **${cont.blasts[1] ?? '없음'}f**에 발생한다. 현재 구간 끝(${p1.duration}f)보다 **${(cont.blasts[1] ?? 0) - p1.duration}f 뒤**다.`);
  say(`- 240f 시점의 차지 잔량은 **${cur.endCharge}f** — 두 번째 예고 링이 ${VOID_COLLAPSE_CHARGE_FRAMES - cur.endCharge}/${VOID_COLLAPSE_CHARGE_FRAMES} 프레임(` +
    `${(((VOID_COLLAPSE_CHARGE_FRAMES - cur.endCharge) / VOID_COLLAPSE_CHARGE_FRAMES) * 100).toFixed(1)}%) 진행된 상태로 구간이 끝난다.`);
  say();
  say('### 3) cadence 0.55 → 0.50 후보의 실효성');
  say();
  const cad50 = collapseInterval(0, { ...p1.mods, cadenceScale: 0.5 });
  const run50 = runPhase(0, p1.duration, { ...p1.mods, cadenceScale: 0.5 });
  say(`- cadence 0.50이면 계산 간격은 ${Math.round(230 * 0.84 * 0.5)}f이지만 **하한 ${VOID_COLLAPSE_MIN_INTERVAL_FRAMES}f**에 걸려 실제 간격은 **${cad50}f**다.`);
  say(`- 실측 폭발 프레임 ${run50.blasts.join(', ') || '없음'} → **현재 값과 완전히 동일**하다. 이 후보는 폭발 횟수를 바꾸지 못한다.`);
  say();
  say('### 4) 구간 연장 후보별 비교 (경계에서 엔진이 새로 만들어져 탄환이 사라진다)');
  say();
  say('| 구간 길이 | 폭발 수 | 폭발 프레임 | 마지막 폭발→경계 | 경계에서 사라지는 탄환 | 생성 탄환 | 최대 동시 | 폭주 총 길이 |');
  say('| ---: | ---: | --- | ---: | ---: | ---: | ---: | --- |');
  const options = [p1.duration, 242, 243, 250, 262, 280, 300];
  const optionRows: Array<Record<string, number>> = [];
  for (const duration of options) {
    const r = duration === p1.duration ? cur : runPhase(0, duration);
    const lastBlast = r.blasts[r.blasts.length - 1] ?? 0;
    const total = VOID_RAMPAGE_DURATION - p1.duration + duration;
    say(
      `| ${duration}f (${sec(duration)}) | ${r.blasts.length} | ${r.blasts.join(', ') || '없음'} | ${lastBlast ? `${duration - lastBlast}f` : '—'} | ${r.bulletsAtEnd} | ${r.spawnedTotal} | ${r.bulletMax} | ${total}f (${sec(total)}) |`,
    );
    optionRows.push({ duration, blasts: r.blasts.length, lastBlast, bulletsAtEnd: r.bulletsAtEnd, spawned: r.spawnedTotal, bulletMax: r.bulletMax, total });
  }
  say();
  say('### 5) 폭주 5구간 압박 배분 (현재 값)');
  say();
  say('| 구간 | 길이 | 폭발 수 | 폭발 프레임 | 차지 프레임 | 폭발 프레임 | 휴지 프레임 | 생성 탄환 | 최대 동시 탄환 |');
  say('| --- | ---: | ---: | --- | ---: | ---: | ---: | ---: | ---: |');
  const phaseRuns = VOID_RAMPAGE_PHASES.map((phase, i) => runPhase(i, phase.duration));
  for (const r of phaseRuns) {
    say(
      `| ${r.phase}구간 | ${r.frames}f | ${r.blasts.length} | ${r.blasts.join(', ') || '없음'} | ${r.chargeFrames}f (${n1((r.chargeFrames / r.frames) * 100)}%) | ${r.blastFrames}f | ${r.idleFrames}f (${n1((r.idleFrames / r.frames) * 100)}%) | ${r.spawnedTotal} | ${r.bulletMax} |`,
    );
  }
  say();
  say(`- 폭주 총 길이 **${VOID_RAMPAGE_DURATION}f = ${sec(VOID_RAMPAGE_DURATION)}** (예열 ${VOID_RAMPAGE_WARNING}f 별도).`);
  say();

  const json = { interval, current: cur, continued: cont, cadence050: { interval: cad50, run: run50 }, options: optionRows, phases: phaseRuns };
  fs.writeFileSync(path.join(OUT_DIR, 'raw-v4.json'), JSON.stringify(json, null, 1));
}

// ═══════════════════════════════════════════════════════════════════════════
// 2. 궤도 밀도·공정성 추가 계측
// ═══════════════════════════════════════════════════════════════════════════
interface CleanupEvent {
  tick: number;
  dissolvedWave: number;
  orbitalRemoved: number;
  remainingTotal: number;
  remainingOrbital: number;
  remainingReleased: number;
  remainingFromDissolved: number;
}

interface WaveRun {
  caseKey: string;
  seed: number;
  frames: number;
  maxActiveWaves: number;
  maxAttackWaves: number;
  maxReleasedWaves: number;
  maxNearWaves: number;
  maxNearReleasedWaves: number;
  framesAttack4: number;
  framesReleasedWaves2Anywhere: number;
  longestReleasedWaves2Anywhere: number;
  framesReleasedPressure: number;
  longestReleasedPressureRun: number;
  framesAnyPressure: number;
  longestAnyPressureRun: number;
  cleanups: CleanupEvent[];
  maxBullets: number;
  maxOrbital: number;
  maxReleased: number;
  maxOtherBullets: number;
  maxDissolve: number;
  dissolveFrames: number;
  hits: number;
  releaseFirstTick: number | null;
}

/** 방출탄은 `orbit`이 사라지므로, 하네스 계층에서 탄환 객체 → 파동 번호를 따로 기억한다. */
const PRESSURE_RADIUS = 120;

function runWaveCase(caseKey: string, seed: number, frames: number, makeSim: () => DodgeSim, phaseFilter?: number): WaveRun {
  seedRandom(seed);
  resetBulletKindTracking();
  const waveOf = new WeakMap<object, number>();
  const sim = makeSim();
  const run: WaveRun = {
    caseKey,
    seed,
    frames: 0,
    maxActiveWaves: 0,
    maxAttackWaves: 0,
    maxReleasedWaves: 0,
    maxNearWaves: 0,
    maxNearReleasedWaves: 0,
    framesAttack4: 0,
    framesReleasedWaves2Anywhere: 0,
    longestReleasedWaves2Anywhere: 0,
    framesReleasedPressure: 0,
    longestReleasedPressureRun: 0,
    framesAnyPressure: 0,
    longestAnyPressureRun: 0,
    cleanups: [],
    maxBullets: 0,
    maxOrbital: 0,
    maxReleased: 0,
    maxOtherBullets: 0,
    maxDissolve: 0,
    dissolveFrames: 0,
    hits: 0,
    releaseFirstTick: null,
  };
  let prevActive: number[] = [];
  let prevOrbitalWaves: number[] = [];
  let prevOrbitalByWave = new Map<number, number>();
  let prevDissolve = 0;
  let runReleased = 0;
  let runAny = 0;
  let runRelAnywhere = 0;
  sim.pendingEvents = [];
  const restoreRandom = installSeededRandom();
  try {
    for (let f = 0; f < frames && !sim.finished; f++) {
      const input = chooseInput(sim, DEFAULT_AGENT);
      const step = stepDodgeSim(sim, input);
      if (step.hit) run.hits += 1;
      const inScope = phaseFilter === undefined || sim.rampagePhase === phaseFilter;
      const engine = sim.engine;
      const active = [...engine.orbit.activeWaves];
      const orbitalByWave = new Map<number, number>();
      const wavesAll = new Set<number>();
      const wavesReleased = new Set<number>();
      const near = new Set<number>();
      const nearReleased = new Set<number>();
      let orbital = 0;
      let released = 0;
      let other = 0;
      for (const b of engine.bullets) {
        let wave = waveOf.get(b);
        if (wave === undefined) {
          wave = b.orbit && b.orbit.wave !== undefined ? b.orbit.wave : -1;
          waveOf.set(b, wave);
        }
        if (b.orbit) {
          orbital += 1;
          if (wave >= 0) orbitalByWave.set(wave, (orbitalByWave.get(wave) ?? 0) + 1);
        } else if (wave >= 0) {
          released += 1;
        } else {
          other += 1;
        }
        if (wave < 0) continue;
        wavesAll.add(wave);
        if (!b.orbit) wavesReleased.add(wave);
        if (inScope && Math.hypot(b.x - sim.player.x, b.y - sim.player.y) <= PRESSURE_RADIUS) {
          near.add(wave);
          if (!b.orbit) nearReleased.add(wave);
        }
      }
      // 정리 이벤트: 잔상 목록이 늘어난 프레임이 곧 "가장 오래된 파동을 정리한" 프레임이다.
      // (파동이 자연히 방출되면 `activeWaves`에서도 빠지지만 잔상은 생기지 않는다 — 둘을 구분한다.)
      if (engine.orbit.dissolve.length > prevDissolve) {
        const dissolved = prevOrbitalWaves[0];
        let remainingFromDissolved = 0;
        if (dissolved !== undefined) {
          for (const b of engine.bullets) if (waveOf.get(b) === dissolved) remainingFromDissolved += 1;
        }
        run.cleanups.push({
          tick: sim.tick,
          dissolvedWave: dissolved ?? -1,
          orbitalRemoved: dissolved === undefined ? 0 : (prevOrbitalByWave.get(dissolved) ?? 0),
          remainingTotal: engine.bullets.length,
          remainingOrbital: orbital,
          remainingReleased: released,
          remainingFromDissolved,
        });
      }
      prevDissolve = engine.orbit.dissolve.length;
      if (inScope) {
        run.frames += 1;
        run.maxActiveWaves = Math.max(run.maxActiveWaves, active.length);
        run.maxAttackWaves = Math.max(run.maxAttackWaves, wavesAll.size);
        run.maxReleasedWaves = Math.max(run.maxReleasedWaves, wavesReleased.size);
        run.maxNearWaves = Math.max(run.maxNearWaves, near.size);
        run.maxNearReleasedWaves = Math.max(run.maxNearReleasedWaves, nearReleased.size);
        if (wavesAll.size >= 4) run.framesAttack4 += 1;
        if (wavesReleased.size >= 2) {
          run.framesReleasedWaves2Anywhere += 1;
          runRelAnywhere += 1;
          run.longestReleasedWaves2Anywhere = Math.max(run.longestReleasedWaves2Anywhere, runRelAnywhere);
        } else runRelAnywhere = 0;
        if (released > 0 && run.releaseFirstTick === null) run.releaseFirstTick = sim.tick;
        if (nearReleased.size >= 2) {
          run.framesReleasedPressure += 1;
          runReleased += 1;
          run.longestReleasedPressureRun = Math.max(run.longestReleasedPressureRun, runReleased);
        } else runReleased = 0;
        if (near.size >= 2) {
          run.framesAnyPressure += 1;
          runAny += 1;
          run.longestAnyPressureRun = Math.max(run.longestAnyPressureRun, runAny);
        } else runAny = 0;
        run.maxBullets = Math.max(run.maxBullets, engine.bullets.length);
        run.maxOrbital = Math.max(run.maxOrbital, orbital);
        run.maxReleased = Math.max(run.maxReleased, released);
        run.maxOtherBullets = Math.max(run.maxOtherBullets, other);
        run.maxDissolve = Math.max(run.maxDissolve, engine.orbit.dissolve.length);
        if (engine.orbit.dissolve.length > 0) run.dissolveFrames += 1;
      }
      prevActive = active;
      prevOrbitalWaves = [...orbitalByWave.keys()].sort((a, b) => a - b);
      prevOrbitalByWave = orbitalByWave;
    }
  } finally {
    restoreRandom();
  }
  return run;
}

interface WaveCase {
  key: string;
  label: string;
  frames: number;
  make: () => DodgeSim;
  phaseFilter?: number;
}

const WAVE_CASES: WaveCase[] = [
  {
    key: 'IMP-2',
    label: '불가능 2단계',
    frames: 540,
    make: () => {
      const sim = createDodgeSim({ scenario: 'impossible', hp: 99 });
      startStage(sim, 2);
      return sim;
    },
  },
  {
    key: 'IMP-3',
    label: '불가능 3단계',
    frames: 540,
    make: () => {
      const sim = createDodgeSim({ scenario: 'impossible', hp: 99 });
      startStage(sim, 3);
      return sim;
    },
  },
  {
    key: 'IMP-4',
    label: '불가능 4단계',
    frames: 540,
    make: () => createDodgeSim({ scenario: 'stage4', hp: 99 }),
  },
  {
    key: 'END-2-2',
    label: '무한 2사이클 2단계',
    frames: voidCycleRow(2).attackDuration,
    make: () => createDodgeSim({ scenario: 'endless', cycle: 2, stage: 2, singleStage: true, hp: 99 }),
  },
  {
    key: 'END-6-2',
    label: '무한 6사이클 2단계',
    frames: voidCycleRow(6).attackDuration,
    make: () => createDodgeSim({ scenario: 'endless', cycle: 6, stage: 2, singleStage: true, hp: 99 }),
  },
  {
    key: 'END-12-2',
    label: '무한 12사이클 2단계',
    frames: voidCycleRow(12).attackDuration,
    make: () => createDodgeSim({ scenario: 'endless', cycle: 12, stage: 2, singleStage: true, hp: 99 }),
  },
  {
    key: 'RAMPAGE-2',
    label: '폭주 2구간(궤도 폭풍)',
    frames: VOID_RAMPAGE_WARNING + 600,
    make: () => createDodgeSim({ scenario: 'rampage', hp: 99 }),
    phaseFilter: 1,
  },
];

const SEEDS = [1, 2, 3, 4, 5, 6];

function waves(): void {
  say('## 추가 계측 — 궤도 밀도·공정성');
  say();
  say(`시드 **${SEEDS.join(', ')}** 독립 실행(하네스 시드 RNG). 플레이어는 자동 회피 에이전트(하드코딩 아님, 회피 목적),`);
  say(`HP는 측정 지속용으로 99로 두었다(난이도 판정 아님). "압박"은 플레이어 중심 **${PRESSURE_RADIUS}px** 안에 같은 파동 탄환이 있는 상태다.`);
  say();
  const all: WaveRun[] = [];
  for (const c of WAVE_CASES) {
    for (const seed of SEEDS) {
      all.push(runWaveCase(c.key, seed, c.frames, c.make, c.phaseFilter));
    }
  }
  const agg = (key: string, pick: (r: WaveRun) => number): { min: number; max: number; mean: number } => {
    const values = all.filter((r) => r.caseKey === key).map(pick);
    return {
      min: Math.min(...values),
      max: Math.max(...values),
      mean: values.reduce((a, b) => a + b, 0) / values.length,
    };
  };
  say('| 조건 | 측정 프레임 | 활성 궤도 파동 수 (최대) | 방출탄 포함 공격 파동 수 (최대) | 방출탄만 남은 파동 수 (최대) | 120px 내 파동 수 (최대) | 120px 내 방출 파동 수 (최대) |');
  say('| --- | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (const c of WAVE_CASES) {
    const frames = agg(c.key, (r) => r.frames);
    const a = agg(c.key, (r) => r.maxActiveWaves);
    const b = agg(c.key, (r) => r.maxAttackWaves);
    const rel = agg(c.key, (r) => r.maxReleasedWaves);
    const near = agg(c.key, (r) => r.maxNearWaves);
    const nearRel = agg(c.key, (r) => r.maxNearReleasedWaves);
    say(
      `| ${c.label} | ${frames.min}~${frames.max} | ${a.max} (시드별 ${a.min}~${a.max}) | ${b.max} (${b.min}~${b.max}) | ${rel.max} (${rel.min}~${rel.max}) | ${near.max} (${near.min}~${near.max}) | ${nearRel.max} (${nearRel.min}~${nearRel.max}) |`,
    );
  }
  say();
  say('| 조건 | 120px 내 방출 2파동 이상 프레임 (합/최장 연속) | 120px 내 아무 파동 2개 이상 프레임 (합/최장) | 공격 파동 4개 프레임 | 방출탄 2파동 이상 동시 존재 (합/최장) | 최대 동시 탄환 | 최대 궤도탄 | 최대 방출탄(궤도) | 최대 그 외 탄환 | 잔상 최대 개체 | 잔상 유지 프레임 | 자동 피격 |');
  say('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (const c of WAVE_CASES) {
    const relFrames = agg(c.key, (r) => r.framesReleasedPressure);
    const relRun = agg(c.key, (r) => r.longestReleasedPressureRun);
    const anyFrames = agg(c.key, (r) => r.framesAnyPressure);
    const anyRun = agg(c.key, (r) => r.longestAnyPressureRun);
    const attack4 = agg(c.key, (r) => r.framesAttack4);
    const relAny = agg(c.key, (r) => r.framesReleasedWaves2Anywhere);
    const relAnyRun = agg(c.key, (r) => r.longestReleasedWaves2Anywhere);
    const bullets = agg(c.key, (r) => r.maxBullets);
    const orbital = agg(c.key, (r) => r.maxOrbital);
    const released = agg(c.key, (r) => r.maxReleased);
    const other = agg(c.key, (r) => r.maxOtherBullets);
    const dissolve = agg(c.key, (r) => r.maxDissolve);
    const dissolveFrames = agg(c.key, (r) => r.dissolveFrames);
    const hits = agg(c.key, (r) => r.hits);
    say(
      `| ${c.label} | ${relFrames.min}~${relFrames.max}f / 최장 ${relRun.max}f | ${anyFrames.min}~${anyFrames.max}f / 최장 ${anyRun.max}f | ${attack4.min}~${attack4.max}f | ${relAny.min}~${relAny.max}f / 최장 ${relAnyRun.max}f | ${bullets.max} | ${orbital.max} | ${released.max} | ${other.max} | ${dissolve.max} | ${dissolveFrames.max} | ${hits.min}~${hits.max} |`,
    );
  }
  say();
  say('### 궤도 파동이 방출되기까지 걸리는 시간(엔진 값)');
  say();
  for (const c of WAVE_CASES) {
    const first = all.filter((r) => r.caseKey === c.key).map((r) => r.releaseFirstTick ?? -1);
    say(`- ${c.label}: 첫 궤도 방출탄 관측 틱 ${first.every((v) => v < 0) ? '없음' : `${Math.min(...first.filter((v) => v >= 0))}f`}`);
  }
  say();
  say('### 파동 정리 이벤트 (가장 오래된 파동이 정리된 프레임과 남은 탄환)');
  say();
  say('| 조건 | 시드 | 정리 프레임 | 정리된 파동 | 제거된 궤도탄 | 정리 후 총 탄환 | 그중 궤도탄 | 그중 방출탄 | 정리된 파동의 방출탄 잔존 |');
  say('| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (const r of all) {
    for (const ev of r.cleanups) {
      say(
        `| ${r.caseKey} | ${r.seed} | ${ev.tick}f | #${ev.dissolvedWave} | ${ev.orbitalRemoved} | ${ev.remainingTotal} | ${ev.remainingOrbital} | ${ev.remainingReleased} | ${ev.remainingFromDissolved} |`,
      );
    }
  }
  const noCleanup = WAVE_CASES.filter((c) => all.every((r) => r.caseKey !== c.key || r.cleanups.length === 0));
  say();
  say(`- 정리 이벤트가 **한 번도 없던 조건**: ${noCleanup.map((c) => c.label).join(', ') || '없음'}`);
  say();

  fs.writeFileSync(path.join(OUT_DIR, 'raw-waves.json'), JSON.stringify(all, null, 1));
}

// ═══════════════════════════════════════════════════════════════════════════
if (MODE === 'v4' || MODE === 'all') v4();
if (MODE === 'waves' || MODE === 'all') waves();

const md = out.join('\n');
fs.writeFileSync(path.join(OUT_DIR, `report-${MODE}.md`), md + '\n');
console.log(md);
