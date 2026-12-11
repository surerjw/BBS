/**
 * Void 남은 미검증 항목 — 압박 균형·겹침·패턴별 회피 계측 (CMD-20261212-028).
 *
 * 실행: npm run report:void-qa-028 -- [phases|overlap|patterns|endless|all]
 * 게임 코드(`src/`)·DB·버전은 건드리지 않는다. `src/game/voidBoss.ts`의 실제 함수와
 * `tests/voidDodgeHarness.ts`(VoidBattle.tsx 프레임 순서 재현)만 사용한다.
 *
 * phases   : 폭주 1~5구간을 **같은 잣대**로 비교 — 플레이어 120/80/48px 내 탄환 수,
 *            압박 프레임 비율, 최대·최장 연속, 프레임 여유(analyzeFrameSafety), 자동 피격.
 * overlap  : 궤도 파동(궤도 중 + 방출탄)과 일반 탄환(붕괴 파동·파편)이 **동시에** 플레이어를
 *            압박한 프레임·최대 동시 공격 파동 수. 불가능 2~4단계·무한 9/12사이클·폭주 2·4구간.
 * patterns : 불가능 4단계의 패턴 4종(붕괴·궤도·압축·반전)을 하나씩 격리해 회피 여유·피격 원인.
 * endless  : 무한 9~12사이클 2·4단계를 같은 잣대로 비교(장기 난이도 상승 확인).
 *
 * 시드 1~6 독립 실행. 결과는 docs/data/void-qa-20261212/cmd028/ 에 남긴다.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  VOID_ORBIT_MAX_WAVES,
  VOID_RAMPAGE_DURATION,
  VOID_RAMPAGE_PHASES,
  VOID_RAMPAGE_WARNING,
  createVoidEngine,
  startVoidPattern,
  voidCycleRow,
  type VoidPattern,
} from '../src/game/voidBoss';
import {
  DEFAULT_AGENT,
  PLAYER_MAX_HP,
  PLAYER_RADIUS,
  PLAYER_SPEED,
  analyzeFrameSafety,
  bulletOrigin,
  chooseInput,
  createDodgeSim,
  installSeededRandom,
  resetBulletKindTracking,
  seedRandom,
  stepDodgeSim,
  type DodgeSim,
} from '../tests/voidDodgeHarness';

const MODE = (process.argv[2] ?? 'all') as 'phases' | 'overlap' | 'patterns' | 'endless' | 'all';
const OUT_DIR = path.join('docs', 'data', 'void-qa-20261212', 'cmd028');
fs.mkdirSync(OUT_DIR, { recursive: true });

const SEEDS = [1, 2, 3, 4, 5, 6];
const out: string[] = [];
const say = (line = ''): void => {
  out.push(line);
};
const n1 = (v: number): string => (Number.isFinite(v) ? v.toFixed(1) : '—');
const pct = (a: number, b: number): string => (b === 0 ? '—' : `${((a / b) * 100).toFixed(1)}%`);

// 압박 반경(플레이어 중심). CMD-026·027과 같은 120px을 기준으로, 더 가까운 80·48px도 함께 본다.
const R_NEAR = 120;
const R_CLOSE = 80;
const R_TIGHT = 48;

interface Stat {
  frames: number;
  bulletsSum: number;
  bulletsMax: number;
  nearSum: number;
  nearMax: number;
  nearFrames: number;
  near1: number;
  near3: number;
  near5: number;
  closeFrames: number;
  tightFrames: number;
  orbitNearFrames: number;
  normalNearFrames: number;
  releasedNearFrames: number;
  bothNearFrames: number;
  bothCloseFrames: number; // 두 종류가 모두 80px 안
  bothTightFrames: number; // 두 종류가 모두 48px 안
  longestBothRun: number;
  runBoth: number;
  clearanceSamples: number;
  minClearance: number;
  tightClearanceFrames: number; // 0 < 여유 <= 4px
  zeroClearanceFrames: number; // 여유 <= 0 (격자 존재 증명 실패 = 이론상 회피 불가 후보)
  playerClearMin: number; // 플레이어 현재 위치의 탄환 표면까지 거리 최솟값
  playerClear4: number; // 표면 거리 <= 4px 프레임
  playerClear16: number; // 표면 거리 <= 16px 프레임
  hits: number;
  hitCauses: Record<string, number>;
  maxWaves: number;
  maxReleasedWaves: number;
  maxNearWaves: number;
}

const newStat = (): Stat => ({
  frames: 0,
  bulletsSum: 0,
  bulletsMax: 0,
  nearSum: 0,
  nearMax: 0,
  nearFrames: 0,
  near1: 0,
  near3: 0,
  near5: 0,
  closeFrames: 0,
  tightFrames: 0,
  orbitNearFrames: 0,
  normalNearFrames: 0,
  releasedNearFrames: 0,
  bothNearFrames: 0,
  bothCloseFrames: 0,
  bothTightFrames: 0,
  longestBothRun: 0,
  runBoth: 0,
  clearanceSamples: 0,
  minClearance: Number.POSITIVE_INFINITY,
  tightClearanceFrames: 0,
  zeroClearanceFrames: 0,
  playerClearMin: Number.POSITIVE_INFINITY,
  playerClear4: 0,
  playerClear16: 0,
  hits: 0,
  hitCauses: {},
  maxWaves: 0,
  maxReleasedWaves: 0,
  maxNearWaves: 0,
});

interface RunOptions {
  label: string;
  frames: number;
  make: () => DodgeSim;
  seed: number;
  /** 이 구간에서만 집계한다(폭주 구간 번호, 0-based). undefined면 전 구간. */
  phaseFilter?: number;
  /** 안전 분석 주기(프레임). 0이면 안전 분석을 하지 않는다. */
  analyzeEvery: number;
  /** 프레임마다 구간 키를 바꿔 여러 Stat으로 나눠 담는다(폭주 5구간). */
  statFor?: (sim: DodgeSim) => string;
}

interface RunResult {
  label: string;
  seed: number;
  stats: Record<string, Stat>;
  finished: boolean;
  finishReason: string;
  frames: number;
}

/** CMD-026·027과 같은 순서: 입력 선택 → stepDodgeSim → 프레임 상태 집계. */
function runCase(opts: RunOptions): RunResult {
  seedRandom(opts.seed);
  resetBulletKindTracking();
  const sim = opts.make();
  const stats: Record<string, Stat> = {};
  const statOf = (key: string): Stat => (stats[key] ??= newStat());
  const waveOf = new WeakMap<object, number>();
  const restore = installSeededRandom();
  try {
    sim.pendingEvents = [];
    for (let f = 0; f < opts.frames && !sim.finished; f++) {
      const input = chooseInput(sim, DEFAULT_AGENT);
      const step = stepDodgeSim(sim, input);
      const key = opts.statFor ? opts.statFor(sim) : 'all';
      const inScope = opts.phaseFilter === undefined || !opts.statFor || sim.rampagePhase === opts.phaseFilter;
      if (opts.phaseFilter !== undefined && opts.statFor && sim.rampagePhase !== opts.phaseFilter) {
        continue;
      }
      void inScope;
      const s = statOf(key);
      s.frames += 1;
      if (step.hit) {
        s.hits += 1;
        // 원인은 피격 프레임에 플레이어와 겹친 탄환의 생성 종류로 분류한다.
        let cause = 'other';
        for (const b of sim.engine.bullets) {
          if (Math.hypot(b.x - sim.player.x, b.y - sim.player.y) > b.r + PLAYER_RADIUS) continue;
          const o = bulletOrigin(b);
          cause = o === 'orbital' ? 'orbit' : o === 'shard' ? 'collapse-shard' : 'collapse-wave';
          break;
        }
        s.hitCauses[cause] = (s.hitCauses[cause] ?? 0) + 1;
      }
      let near = 0;
      let nearOrbit = 0;
      let nearNormal = 0;
      let nearReleased = 0;
      const wavesAll = new Set<number>();
      const wavesReleased = new Set<number>();
      const wavesNear = new Set<number>();
      for (const b of sim.engine.bullets) {
        let wave = waveOf.get(b);
        if (wave === undefined) {
          wave = b.orbit && b.orbit.wave !== undefined ? b.orbit.wave : -1;
          waveOf.set(b, wave);
        }
        if (wave >= 0) {
          wavesAll.add(wave);
          if (!b.orbit) wavesReleased.add(wave);
        }
        const d = Math.hypot(b.x - sim.player.x, b.y - sim.player.y);
        const orbital = !!b.orbit;
        const origin = bulletOrigin(b);
        if (orbital) nearOrbit += 1;
        else if (origin === 'orbital') nearReleased += 1;
        else nearNormal += 1;
        if (d <= R_NEAR) {
          near += 1;
          if (wave >= 0) wavesNear.add(wave);
        }
      }
      s.bulletsSum += sim.engine.bullets.length;
      s.bulletsMax = Math.max(s.bulletsMax, sim.engine.bullets.length);
      s.nearSum += near;
      s.nearMax = Math.max(s.nearMax, near);
      if (near >= 1) s.nearFrames += 1;
      if (near >= 3) s.near3 += 1;
      if (near >= 5) s.near5 += 1;
      if (near > 0) s.near1 += 1;
      if (nearOrbit + nearReleased > 0) s.orbitNearFrames += 1;
      if (nearNormal > 0) s.normalNearFrames += 1;
      if (nearReleased > 0) s.releasedNearFrames += 1;
      const both = (nearOrbit + nearReleased > 0) && nearNormal > 0;
      if (both) {
        s.bothNearFrames += 1;
        s.runBoth += 1;
        s.longestBothRun = Math.max(s.longestBothRun, s.runBoth);
      } else s.runBoth = 0;
      s.maxWaves = Math.max(s.maxWaves, wavesAll.size);
      s.maxReleasedWaves = Math.max(s.maxReleasedWaves, wavesReleased.size);
      s.maxNearWaves = Math.max(s.maxNearWaves, wavesNear.size);
      let close = 0;
      let tight = 0;
      let closeOrbit = 0;
      let closeNormal = 0;
      let tightOrbit = 0;
      let tightNormal = 0;
      for (const b of sim.engine.bullets) {
        const d = Math.hypot(b.x - sim.player.x, b.y - sim.player.y);
        const orbitFamily = !!b.orbit || bulletOrigin(b) === 'orbital';
        if (d <= R_CLOSE) {
          close += 1;
          if (orbitFamily) closeOrbit += 1;
          else closeNormal += 1;
        }
        if (d <= R_TIGHT) {
          tight += 1;
          if (orbitFamily) tightOrbit += 1;
          else tightNormal += 1;
        }
      }
      if (closeOrbit > 0 && closeNormal > 0) s.bothCloseFrames += 1;
      if (tightOrbit > 0 && tightNormal > 0) s.bothTightFrames += 1;
      if (close > 0) s.closeFrames += 1;
      if (tight > 0) s.tightFrames += 1;
      let surface = Number.POSITIVE_INFINITY;
      for (const b of sim.engine.bullets) {
        const d = Math.hypot(b.x - sim.player.x, b.y - sim.player.y) - b.r - PLAYER_RADIUS;
        if (d < surface) surface = d;
      }
      s.playerClearMin = Math.min(s.playerClearMin, surface);
      if (surface <= 4) s.playerClear4 += 1;
      if (surface <= 16) s.playerClear16 += 1;
      if (opts.analyzeEvery > 0 && sim.tick % opts.analyzeEvery === 0) {
        const safety = analyzeFrameSafety(sim.engine, { step: 8, cap: 60 });
        s.clearanceSamples += 1;
        s.minClearance = Math.min(s.minClearance, safety.maxClearance);
        if (safety.maxClearance <= 0) s.zeroClearanceFrames += 1;
        else if (safety.maxClearance <= 4) s.tightClearanceFrames += 1;
      }
    }
  } finally {
    restore();
  }
  return {
    label: opts.label,
    seed: opts.seed,
    stats,
    finished: sim.finished,
    finishReason: sim.finishReason,
    frames: sim.tick,
  };
}

const agg = (runs: RunResult[], key: string, pick: (s: Stat) => number): { min: number; max: number; mean: number } => {
  const values = runs.map((r) => pick(r.stats[key]));
  return {
    min: Math.min(...values),
    max: Math.max(...values),
    mean: values.reduce((a, b) => a + b, 0) / values.length,
  };
};

// ═══════════════════════════════════════════════════════════════════════════
// 1. 폭주 1~5구간 — 같은 잣대의 압박 비교
// ═══════════════════════════════════════════════════════════════════════════
function phases(): Record<string, unknown> {
  say('## 1. 폭주 1~5구간 압박 균형 — 같은 잣대 비교');
  say();
  say(
    `시드 ${SEEDS.join(', ')} 독립 · 플레이어는 자동 회피 에이전트(HP 99, 피해 누적은 세지만 패배 없음) · ` +
      `압박은 플레이어 중심 ${R_NEAR}px(가까움 ${R_CLOSE}px·밀착 ${R_TIGHT}px) 안의 탄환 수 · ` +
      `여유는 ${4}프레임마다 \`analyzeFrameSafety(step 8)\`의 최대 여유다.`,
  );
  say();
  const runs: RunResult[] = [];
  for (const seed of SEEDS) {
    runs.push(
      runCase({
        label: 'rampage',
        frames: VOID_RAMPAGE_WARNING + VOID_RAMPAGE_DURATION,
        make: () => createDodgeSim({ scenario: 'rampage', hp: 99 }),
        seed,
        analyzeEvery: 4,
        statFor: (sim) => (sim.rampagePhase >= 0 ? `P${sim.rampagePhase + 1}` : 'warmup'),
      }),
    );
  }
  say('### 1-1. 구간별 요약 (시드 6개 범위)');
  say();
  say('| 구간 | 길이 | 프레임 | 평균 탄환 | 최대 탄환 | 평균 120px 내 | 최대 120px 내 | 120px 내 1발 이상 | 3발 이상 | 5발 이상 | 80px 내 | 48px 내 | 표면 여유 최소 | 16px 이내 | 아레나 최대 여유 | 0px 여유 프레임 | 자동 피격 |');
  say('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (let i = 0; i < VOID_RAMPAGE_PHASES.length; i++) {
    const key = `P${i + 1}`;
    const phase = VOID_RAMPAGE_PHASES[i];
    const frames = agg(runs, key, (s) => s.frames);
    const avgBullets = agg(runs, key, (s) => (s.frames ? s.bulletsSum / s.frames : 0));
    const maxBullets = agg(runs, key, (s) => s.bulletsMax);
    const avgNear = agg(runs, key, (s) => (s.frames ? s.nearSum / s.frames : 0));
    const maxNear = agg(runs, key, (s) => s.nearMax);
    const nearFrames = agg(runs, key, (s) => s.nearFrames);
    const n3 = agg(runs, key, (s) => s.near3);
    const n5 = agg(runs, key, (s) => s.near5);
    const close = agg(runs, key, (s) => s.closeFrames);
    const tight = agg(runs, key, (s) => s.tightFrames);
    const clear = agg(runs, key, (s) => (s.clearanceSamples ? s.minClearance : Number.NaN));
    const surf = agg(runs, key, (s) => s.playerClearMin);
    const surf16 = agg(runs, key, (s) => s.playerClear16);
    const zero = agg(runs, key, (s) => s.zeroClearanceFrames);
    const hits = agg(runs, key, (s) => s.hits);
    say(
      `| ${i + 1}구간 | ${phase.duration}f | ${frames.min}~${frames.max} | ${n1(avgBullets.mean)} | ${maxBullets.max} | ${n1(avgNear.mean)} | ${maxNear.max} | ` +
        `${n1(nearFrames.mean)}f (${pct(nearFrames.mean, frames.mean)}) | ${n1(n3.mean)}f (${pct(n3.mean, frames.mean)}) | ${n1(n5.mean)}f (${pct(n5.mean, frames.mean)}) | ` +
        `${n1(close.mean)}f (${pct(close.mean, frames.mean)}) | ${n1(tight.mean)}f (${pct(tight.mean, frames.mean)}) | ${n1(surf.min)}px | ${n1(surf16.mean)}f | ${clear.min === clear.min ? n1(clear.min) : '—'}px | ${zero.max} | ${hits.min}~${hits.max} |`,
    );
  }
  say();
  say('### 1-2. 1구간 vs 2구간 (같은 잣대)');
  say();
  const p1 = runs.filter((r) => r.stats.P1);
  const p2 = runs.filter((r) => r.stats.P2);
  const cmp = (label: string, get: (s: Stat) => number): string => {
    const a = agg(p1, 'P1', get);
    const b = agg(p2, 'P2', get);
    return `| ${label} | ${n1(a.mean)} | ${n1(b.mean)} | ${b.mean === 0 ? '—' : `${(a.mean / b.mean).toFixed(2)}×`} |`;
  };
  say('| 지표 | 1구간(240f) 평균 | 2구간(360f) 평균 | 1÷2 |');
  say('| --- | ---: | ---: | ---: |');
  say(cmp('프레임당 평균 탄환', (s) => (s.frames ? s.bulletsSum / s.frames : 0)));
  say(cmp('최대 동시 탄환 (시드 최대)', (s) => s.bulletsMax));
  say(cmp('120px 내 평균 탄환', (s) => (s.frames ? s.nearSum / s.frames : 0)));
  say(cmp('120px 내 최대 탄환 (시드 최대)', (s) => s.nearMax));
  say(cmp('120px 내 1발 이상 프레임', (s) => s.nearFrames));
  say(cmp('120px 내 3발 이상 프레임', (s) => s.near3));
  say(cmp('120px 내 5발 이상 프레임', (s) => s.near5));
  say(cmp('80px 내 탄환 프레임', (s) => s.closeFrames));
  say(cmp('48px 내 탄환 프레임', (s) => s.tightFrames));
  say(cmp('플레이어 표면 여유 최소(px, 낮을수록 위험)', (s) => s.playerClearMin));
  say(cmp('16px 이내 프레임', (s) => s.playerClear16));
  say(cmp('4px 이내(사실상 접촉) 프레임', (s) => s.playerClear4));
  say(cmp('아레나 최대 여유 최소(px)', (s) => (s.clearanceSamples ? s.minClearance : Number.NaN)));
  say(cmp('자동 피격', (s) => s.hits));
  say();
  say(`- 1구간은 ${VOID_RAMPAGE_PHASES[0].patterns.join('+')}, 2구간은 ${VOID_RAMPAGE_PHASES[1].patterns.join('+')}이다. 두 구간의 길이가 달라(240f vs 360f) 비율(%)과 1분당 환산을 함께 본다.`);
  say();
  say('| 구간 | 120px 내 1발 이상 비율 | 5발 이상 비율 | 48px 밀착 비율 | 피격/분 |');
  say('| --- | ---: | ---: | ---: | ---: |');
  for (let i = 0; i < VOID_RAMPAGE_PHASES.length; i++) {
    const key = `P${i + 1}`;
    const frames = agg(runs, key, (s) => s.frames).mean;
    const near = agg(runs, key, (s) => s.nearFrames).mean;
    const n5 = agg(runs, key, (s) => s.near5).mean;
    const tight = agg(runs, key, (s) => s.tightFrames).mean;
    const hits = agg(runs, key, (s) => s.hits).mean;
    say(`| ${i + 1}구간 | ${pct(near, frames)} | ${pct(n5, frames)} | ${pct(tight, frames)} | ${n1((hits / frames) * 3600)} |`);
  }
  say();
  say('### 1-3. 시드별 원자료 (합산 평균으로만 처리하지 않는다)');
  say();
  say('| 구간 | 시드 | 최대 120px 내 | 평균 120px 내 | 5발 이상 프레임 | 48px 밀착 | 표면 여유 최소 | 피격 |');
  say('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (let i = 0; i < VOID_RAMPAGE_PHASES.length; i++) {
    for (const r of runs) {
      const s = r.stats[`P${i + 1}`];
      say(
        `| ${i + 1}구간 | ${r.seed} | ${s.nearMax} | ${n1(s.frames ? s.nearSum / s.frames : 0)} | ${s.near5} | ${s.tightFrames} | ${n1(s.playerClearMin)} | ${s.hits} |`,
      );
    }
  }
  say();

  const json = {
    meta: { seeds: SEEDS, near: R_NEAR, close: R_CLOSE, tight: R_TIGHT, analyzeEvery: 4 },
    phases: VOID_RAMPAGE_PHASES.map((p, i) => ({
      phase: i + 1,
      duration: p.duration,
      patterns: p.patterns,
      perSeed: runs.map((r) => ({ seed: r.seed, ...r.stats[`P${i + 1}`] })),
    })),
  };
  fs.writeFileSync(path.join(OUT_DIR, 'raw-phases.json'), JSON.stringify(json, null, 1));
  return json;
}

// ═══════════════════════════════════════════════════════════════════════════
// 2. 궤도 파동 + 일반 탄환 겹침
// ═══════════════════════════════════════════════════════════════════════════
interface OverlapCase {
  key: string;
  label: string;
  frames: number;
  make: () => DodgeSim;
  phaseFilter?: number;
}

const OVERLAP_CASES: OverlapCase[] = [
  {
    key: 'IMP-2',
    label: '불가능 2단계(궤도+붕괴)',
    frames: 540,
    make: () => {
      const sim = createDodgeSim({ scenario: 'impossible', hp: 99 });
      sim.engine = createVoidEngine();
      sim.stageNo = 2;
      sim.patterns = ['orbit', 'collapse'];
      for (const p of sim.patterns) startVoidPattern(sim.engine, p, 'impossible', 2, sim.player, {});
      return sim;
    },
  },
  {
    key: 'IMP-3',
    label: '불가능 3단계(압축+궤도+반전)',
    frames: 540,
    make: () => {
      const sim = createDodgeSim({ scenario: 'impossible', hp: 99 });
      sim.engine = createVoidEngine();
      sim.stageNo = 3;
      sim.patterns = ['compress', 'orbit', 'flip'];
      for (const p of sim.patterns) startVoidPattern(sim.engine, p, 'impossible', 3, sim.player, {});
      return sim;
    },
  },
  {
    key: 'IMP-4',
    label: '불가능 4단계(붕괴+궤도+압축+반전)',
    frames: 540,
    make: () => {
      const sim = createDodgeSim({ scenario: 'impossible', hp: 99 });
      sim.engine = createVoidEngine();
      sim.stageNo = 4;
      sim.patterns = ['collapse', 'orbit', 'compress', 'flip'];
      const mods = { bulletBonus: 4, cadenceScale: 0.92 };
      for (const p of sim.patterns) startVoidPattern(sim.engine, p, 'impossible', 4, sim.player, mods);
      sim.mods = mods;
      return sim;
    },
  },
  {
    key: 'END-9-2',
    label: '무한 9사이클 2단계',
    frames: voidCycleRow(9).attackDuration,
    make: () => createDodgeSim({ scenario: 'endless', cycle: 9, stage: 2, singleStage: true, hp: 99 }),
  },
  {
    key: 'END-12-2',
    label: '무한 12사이클 2단계',
    frames: voidCycleRow(12).attackDuration,
    make: () => createDodgeSim({ scenario: 'endless', cycle: 12, stage: 2, singleStage: true, hp: 99 }),
  },
  {
    key: 'END-12-4',
    label: '무한 12사이클 4단계',
    frames: voidCycleRow(12).attackDuration,
    make: () => createDodgeSim({ scenario: 'endless', cycle: 12, stage: 4, singleStage: true, hp: 99 }),
  },
  {
    key: 'RAMPAGE-2',
    label: '폭주 2구간(궤도 폭풍)',
    frames: VOID_RAMPAGE_WARNING + 600,
    make: () => createDodgeSim({ scenario: 'rampage', hp: 99 }),
    phaseFilter: 1,
  },
  {
    key: 'RAMPAGE-4',
    label: '폭주 4구간(붕괴+궤도)',
    frames: VOID_RAMPAGE_WARNING + 1300,
    make: () => createDodgeSim({ scenario: 'rampage', hp: 99 }),
    phaseFilter: 3,
  },
];

function overlap(): Record<string, unknown> {
  say('## 2. 궤도 파동과 일반 탄환(붕괴)의 겹침');
  say();
  say(
    `"궤도 계열" = 궤도 중인 탄환 + 방출된 궤도탄(생성 종류가 orbital). "일반" = 붕괴 파동·파편. ` +
      `겹침 = 같은 프레임에 플레이어 ${R_NEAR}px 안에 두 종류가 동시에 있는 상태. ` +
      `공격 파동 수는 방출된 파동까지 포함해 센다(활성 파동 ${VOID_ORBIT_MAX_WAVES} 상한과 별개).`,
  );
  say();
  const runs: RunResult[] = [];
  for (const c of OVERLAP_CASES) {
    for (const seed of SEEDS) {
      runs.push(
        runCase({
          label: c.key,
          frames: c.frames,
          make: c.make,
          seed,
          phaseFilter: c.phaseFilter,
          analyzeEvery: 4,
        }),
      );
    }
  }
  say('| 조건 | 프레임 | 최대 공격 파동 | 최대 방출 파동 | 최대 120px 내 파동 | 120px 내 궤도계 프레임 | 120px 내 일반 프레임 | **겹침 120px** | 겹침 80px | 겹침 48px | 최장 연속(120px) | 최대 120px 내 | 표면 여유 최소 | 0px 여유 | 자동 피격 |');
  say('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (const c of OVERLAP_CASES) {
    const sub = runs.filter((r) => r.label === c.key);
    const frames = agg(sub, 'all', (s) => s.frames);
    const waves = agg(sub, 'all', (s) => s.maxWaves);
    const relWaves = agg(sub, 'all', (s) => s.maxReleasedWaves);
    const nearWaves = agg(sub, 'all', (s) => s.maxNearWaves);
    const orbitFrames = agg(sub, 'all', (s) => s.orbitNearFrames);
    const normalFrames = agg(sub, 'all', (s) => s.normalNearFrames);
    const bothFrames = agg(sub, 'all', (s) => s.bothNearFrames);
    const bothClose = agg(sub, 'all', (s) => s.bothCloseFrames);
    const bothTight = agg(sub, 'all', (s) => s.bothTightFrames);
    const bothRun = agg(sub, 'all', (s) => s.longestBothRun);
    const nearMax = agg(sub, 'all', (s) => s.nearMax);
    const closeMax = agg(sub, 'all', (s) => s.closeFrames);
    const clear = agg(sub, 'all', (s) => (s.clearanceSamples ? s.minClearance : Number.NaN));
    const surf = agg(sub, 'all', (s) => s.playerClearMin);
    const zero = agg(sub, 'all', (s) => s.zeroClearanceFrames);
    const hits = agg(sub, 'all', (s) => s.hits);
    say(
      `| ${c.label} | ${frames.min}~${frames.max} | ${waves.max} | ${relWaves.max} | ${nearWaves.max} | ${orbitFrames.min}~${orbitFrames.max}f | ${normalFrames.min}~${normalFrames.max}f | **${bothFrames.min}~${bothFrames.max}f** (${pct(bothFrames.mean, frames.mean)}) | ${bothClose.min}~${bothClose.max}f (${pct(bothClose.mean, frames.mean)}) | ${bothTight.min}~${bothTight.max}f (${pct(bothTight.mean, frames.mean)}) | ${bothRun.max}f | ${nearMax.max} | ${n1(surf.min)}px | ${zero.max} | ${hits.min}~${hits.max} |`,
    );
  }
  say();
  say('### 2-1. 시드별 겹침 원자료');
  say();
  say('| 조건 | 시드 | 겹침 프레임 | 최장 연속 | 최대 공격 파동 | 최대 방출 파동 | 최대 120px 내 | 표면 여유 최소 | 피격 |');
  say('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (const c of OVERLAP_CASES) {
    for (const r of runs.filter((x) => x.label === c.key)) {
      const s = r.stats.all;
      say(
        `| ${c.key} | ${r.seed} | ${s.bothNearFrames} | ${s.longestBothRun} | ${s.maxWaves} | ${s.maxReleasedWaves} | ${s.nearMax} | ${n1(s.playerClearMin)} | ${s.hits} |`,
      );
    }
  }
  say();
  say(`- CMD-027의 "방출탄이 여러 파동에서 겹쳐 압박하는 프레임"은 방출 파동 기준이었다. 여기서는 **궤도 중인 탄환까지 포함한 궤도 계열 전체**와 일반 탄환의 겹침을 세므로 더 넓은 기준이다.`);
  say();
  const json = {
    cases: OVERLAP_CASES.map((c) => ({
      key: c.key,
      label: c.label,
      perSeed: runs.filter((r) => r.label === c.key).map((r) => ({ seed: r.seed, ...r.stats.all })),
    })),
  };
  fs.writeFileSync(path.join(OUT_DIR, 'raw-overlap.json'), JSON.stringify(json, null, 1));
  return json;
}

// ═══════════════════════════════════════════════════════════════════════════
// 3. 불가능 4단계 — 패턴별 격리 회피 여유
// ═══════════════════════════════════════════════════════════════════════════
const PATTERNS: Array<{ key: VoidPattern; label: string }> = [
  { key: 'collapse', label: '특이점 붕괴' },
  { key: 'orbit', label: '궤도 탄막' },
  { key: 'compress', label: '공간 압축' },
  { key: 'flip', label: '중력 반전' },
];

function patterns(): Record<string, unknown> {
  say('## 3. 불가능 4단계 패턴별 격리 — 회피 여유·탄환·피격');
  say();
  say(
    '각 패턴 하나만 540f 창으로 격리 실행한다(4단계와 같은 `bulletBonus 4`·`cadenceScale 0.92`). ' +
      '여유는 4프레임마다 `analyzeFrameSafety(step 8)`의 최대 여유이며, 0px 여유는 그 프레임에 맞지 않는 위치가 없다는 뜻이다.',
  );
  say();
  const runs: RunResult[] = [];
  for (const p of PATTERNS) {
    for (const seed of SEEDS) {
      runs.push(
        runCase({
          label: p.key,
          frames: 540,
          seed,
          analyzeEvery: 4,
          make: () => {
            const sim = createDodgeSim({ scenario: 'impossible', hp: 99 });
            sim.engine = createVoidEngine();
            sim.stageNo = 4;
            sim.patterns = [p.key];
            const mods = { bulletBonus: 4, cadenceScale: 0.92 };
            startVoidPattern(sim.engine, p.key, 'impossible', 4, sim.player, mods);
            sim.mods = mods;
            return sim;
          },
        }),
      );
    }
  }
  say('| 패턴 | 프레임 | 최대 탄환 | 평균 120px 내 | 최대 120px 내 | 5발 이상 프레임 | 표면 여유 최소 | 16px 이내 프레임 | 아레나 최대 여유 최소 | 0px 여유 프레임 | 자동 피격 | 피격 원인 |');
  say('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |');
  for (const p of PATTERNS) {
    const sub = runs.filter((r) => r.label === p.key);
    const frames = agg(sub, 'all', (s) => s.frames);
    const bullets = agg(sub, 'all', (s) => s.bulletsMax);
    const avgNear = agg(sub, 'all', (s) => (s.frames ? s.nearSum / s.frames : 0));
    const maxNear = agg(sub, 'all', (s) => s.nearMax);
    const n5 = agg(sub, 'all', (s) => s.near5);
    const clear = agg(sub, 'all', (s) => (s.clearanceSamples ? s.minClearance : Number.NaN));
    const surf = agg(sub, 'all', (s) => s.playerClearMin);
    const surf16 = agg(sub, 'all', (s) => s.playerClear16);
    const zero = agg(sub, 'all', (s) => s.zeroClearanceFrames);
    const hits = agg(sub, 'all', (s) => s.hits);
    const causes: Record<string, number> = {};
    for (const r of sub) for (const [k, v] of Object.entries(r.stats.all.hitCauses)) causes[k] = (causes[k] ?? 0) + v;
    say(
      `| ${p.label} | ${frames.min}~${frames.max} | ${bullets.max} | ${n1(avgNear.mean)} | ${maxNear.max} | ${n1(n5.mean)}f | ${n1(surf.min)}px | ${n1(surf16.mean)}f | ${n1(clear.min)}px | ${zero.max} | ${hits.min}~${hits.max} | ${Object.entries(causes).map(([k, v]) => `${k} ${v}`).join(' · ') || '0'} |`,
    );
  }
  say();
  say('### 3-1. 시드별 원자료');
  say();
  say('| 패턴 | 시드 | 최대 탄환 | 최대 120px 내 | 최소 여유 | 0px 여유 | 피격 |');
  say('| --- | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (const p of PATTERNS) {
    for (const r of runs.filter((x) => x.label === p.key)) {
      const s = r.stats.all;
      say(`| ${p.key} | ${r.seed} | ${s.bulletsMax} | ${s.nearMax} | ${n1(s.clearanceSamples ? s.minClearance : Number.NaN)} | ${s.zeroClearanceFrames} | ${s.hits} |`);
    }
  }
  say();
  const json = {
    perPattern: PATTERNS.map((p) => ({
      key: p.key,
      label: p.label,
      perSeed: runs.filter((r) => r.label === p.key).map((r) => ({ seed: r.seed, ...r.stats.all })),
    })),
  };
  fs.writeFileSync(path.join(OUT_DIR, 'raw-patterns.json'), JSON.stringify(json, null, 1));
  return json;
}

// ═══════════════════════════════════════════════════════════════════════════
// 4. 무한 9~12사이클 — 같은 잣대
// ═══════════════════════════════════════════════════════════════════════════
function endless(): Record<string, unknown> {
  say('## 4. 무한 9~12사이클 — 같은 잣대 비교 (2·4단계)');
  say();
  say('사이클별로 공격 창 하나를 격리 실행한다(단계 사이 반격 창·전환 연출 제외). 시드 2개(1·2).');
  say();
  const runs: RunResult[] = [];
  for (const cycle of [9, 10, 11, 12]) {
    for (const stage of [2, 4]) {
      for (const seed of [1, 2]) {
        runs.push(
          runCase({
            label: `${cycle}-${stage}`,
            frames: voidCycleRow(cycle).attackDuration,
            seed,
            analyzeEvery: 8,
            make: () => createDodgeSim({ scenario: 'endless', cycle, stage, singleStage: true, hp: 99 }),
          }),
        );
      }
    }
  }
  say('| 사이클 | 단계 | 공격 창 | 최대 탄환 | 평균 120px 내 | 최대 120px 내 | 5발 이상 프레임 비율 | 48px 밀착 비율 | 표면 여유 최소 | 0px 여유 | 자동 피격 |');
  say('| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (const cycle of [9, 10, 11, 12]) {
    for (const stage of [2, 4]) {
      const sub = runs.filter((r) => r.label === `${cycle}-${stage}`);
      const frames = agg(sub, 'all', (s) => s.frames).mean;
      const bullets = agg(sub, 'all', (s) => s.bulletsMax).max;
      const avgNear = agg(sub, 'all', (s) => (s.frames ? s.nearSum / s.frames : 0)).mean;
      const maxNear = agg(sub, 'all', (s) => s.nearMax).max;
      const n5 = agg(sub, 'all', (s) => s.near5).mean;
      const tight = agg(sub, 'all', (s) => s.tightFrames).mean;
      const clear = agg(sub, 'all', (s) => s.playerClearMin).min;
      const zero = agg(sub, 'all', (s) => s.zeroClearanceFrames).max;
      const hits = agg(sub, 'all', (s) => s.hits);
      say(
        `| ${cycle} | ${stage} | ${frames.toFixed(0)}f | ${bullets} | ${n1(avgNear)} | ${maxNear} | ${pct(n5, frames)} | ${pct(tight, frames)} | ${n1(clear)}px | ${zero} | ${hits.min}~${hits.max} |`,
      );
    }
  }
  say();
  say('| 사이클 | 단계 | 시드 | 최대 탄환 | 최대 120px 내 | 표면 여유 최소 | 피격 |');
  say('| ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (const r of runs) {
    const s = r.stats.all;
    say(`| ${r.label.split('-')[0]} | ${r.label.split('-')[1]} | ${r.seed} | ${s.bulletsMax} | ${s.nearMax} | ${n1(s.playerClearMin)} | ${s.hits} |`);
  }
  say();
  say(`- 무한모드는 폭주가 없다. 사이클 표의 공격 창은 9사이클 ${voidCycleRow(9).attackDuration}f → 12사이클 ${voidCycleRow(12).attackDuration}f로 길어지고, 탄환 보정은 +${voidCycleRow(9).bulletBonus} → +${voidCycleRow(12).bulletBonus}다.`);
  say();
  const json = {
    rows: runs.map((r) => ({ label: r.label, seed: r.seed, ...r.stats.all })),
  };
  fs.writeFileSync(path.join(OUT_DIR, 'raw-endless912.json'), JSON.stringify(json, null, 1));
  return json;
}

// ═══════════════════════════════════════════════════════════════════════════
say('# Void CMD-20261212-028 계측 원자료');
say();
say(`- 실행: \`npm run report:void-qa-028 -- ${MODE}\` · ${new Date().toISOString()}`);
say(`- 플레이어 ${PLAYER_SPEED}px/f · 피격 반지름 ${PLAYER_RADIUS}px · 기본 HP ${PLAYER_MAX_HP} · 좌표 클램프 14~466px`);
say(`- 압박 반경 ${R_NEAR}/${R_CLOSE}/${R_TIGHT}px · 여유 \`analyzeFrameSafety(step 8, cap 60)\``);
say(`- 폭주 ${VOID_RAMPAGE_WARNING}f 예열 + ${VOID_RAMPAGE_DURATION}f (${VOID_RAMPAGE_PHASES.map((p) => p.duration).join('/')}) · 궤도 활성 파동 상한 ${VOID_ORBIT_MAX_WAVES}`);
say();
if (MODE === 'phases' || MODE === 'all') phases();
if (MODE === 'overlap' || MODE === 'all') overlap();
if (MODE === 'patterns' || MODE === 'all') patterns();
if (MODE === 'endless' || MODE === 'all') endless();

const md = out.join('\n');
fs.writeFileSync(path.join(OUT_DIR, `report-${MODE}.md`), md + '\n');
console.log(md);
