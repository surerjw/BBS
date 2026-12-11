/**
 * Void 실플레이 QA·밸런스 계측 (CMD-20261211-026) — 검증 도구 전용.
 *
 * 실행: npm run report:void-qa-026 -- [issues|matrix|all]
 * 게임 코드(`src/`)·DB·버전은 건드리지 않는다. `src/game/voidBoss.ts`의 실제 함수와
 * `tests/voidDodgeHarness.ts`(VoidBattle.tsx 프레임 순서 재현)만 사용한다.
 *
 * I-1 공간 압축: 적용 깊이·안전 영역, 예고 30f + 54f 유예 기준 최악 위치에서의
 *     "허용 프레임 vs 필요 이동 프레임", halfW 한 프레임 점프, 재발동.
 * I-2 폭주 붕괴: 구간별 차지/폭발 수, 폭발당 탄환, 붕괴 중심 정위치 무피해 반경.
 * I-3 궤도: 파동 생성 위치가 플레이어 위인 비율, 같은 프레임 생성탄 피격.
 * II  엔진·자동 회피 매트릭스: 불가능 전체 + 무한 1~12사이클 × 4단계, 피격 원인 분류.
 */
import { ARENA } from '../src/game/types';
import {
  COLLAPSE_GAP_HALF_DEG,
  VOID_COLLAPSE_CHARGE_FRAMES,
  VOID_COLLAPSE_MIN_INTERVAL_FRAMES,
  VOID_COMPRESS_HOLD_FRAMES,
  VOID_COMPRESS_PATTERN_FRAMES,
  VOID_COMPRESS_REST_FRAMES,
  VOID_COMPRESS_SHRINK_FRAMES,
  VOID_COMPRESS_WARN_FRAMES,
  VOID_ORBIT_MARGIN,
  VOID_PULL_CAP,
  VOID_RAMPAGE_DURATION,
  VOID_RAMPAGE_PHASES,
  VOID_RAMPAGE_WARNING,
  createVoidEngine,
  startVoidPattern,
  stepVoid,
  voidBase,
  voidCycleRow,
  voidHitTest,
  voidPatternDue,
  voidPlayerGravity,
  type Difficulty,
  type VoidMods,
} from '../src/game/voidBoss';
import {
  COMPRESS_GRACE_FRAMES,
  DEFAULT_AGENT,
  PLAYER_CLAMP,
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

const MODE = (process.argv[2] ?? 'all') as 'issues' | 'matrix' | 'all';
const out: string[] = [];
const say = (line = ''): void => {
  out.push(line);
};
const n1 = (v: number): string => (Number.isFinite(v) ? v.toFixed(1) : '—');
const n2 = (v: number): string => (Number.isFinite(v) ? v.toFixed(2) : '—');
const pct = (a: number, b: number): string => (b === 0 ? '—' : `${((a / b) * 100).toFixed(1)}%`);

/** `VoidBattle.modsFor`와 같은 값. */
function modsFor(difficulty: Difficulty, stage: number, cycle: number, mode: 'normal' | 'impossible' | 'endless'): VoidMods {
  if (mode === 'endless') {
    const row = voidCycleRow(cycle);
    return {
      pullScale: row.pullScale,
      bulletBonus: row.bulletBonus,
      speedScale: row.speedScale,
      compressDepth: row.compressDepth,
      cadenceScale: row.cadenceScale,
    };
  }
  if (mode === 'impossible' && stage === 4) return { bulletBonus: 4, cadenceScale: 0.92 };
  return {};
}

// ═══════════════════════════════════════════════════════════════════════════
// I-1. 공간 압축
// ═══════════════════════════════════════════════════════════════════════════
interface CompressRow {
  label: string;
  stage: number;
  preClamp: number;
  applied: number;
  halfW: number;
  warnFrames: number;
  shrinkFrames: number;
  starts: number;
  damageTicks: number[];
  firstDamageFromStart: number | null;
  needFramesFromCorner: number;
  slackFrames: number | null;
  maxHalfWJump: number;
  restartJumpTicks: number[];
}

function compressRow(label: string, difficulty: Difficulty, stage: number, mods: VoidMods, attackDuration: number): CompressRow {
  const engine = createVoidEngine();
  const anchor = { x: ARENA.w / 2, y: ARENA.h - 84 };
  const corner = { x: PLAYER_CLAMP, y: PLAYER_CLAMP };
  startVoidPattern(engine, 'compress', difficulty, stage, anchor, mods);
  const starts: number[] = [0];
  const damageTicks: number[] = [];
  const restartJumpTicks: number[] = [];
  let prevHalfW = engine.compress.halfW;
  let maxJump = 0;
  let minHalfW = engine.compress.halfW;
  for (let f = 1; f <= attackDuration; f++) {
    if (voidPatternDue(engine, 'compress')) {
      starts.push(f);
      startVoidPattern(engine, 'compress', difficulty, stage, anchor, mods);
      const jumpAtRestart = Math.abs(engine.compress.halfW - prevHalfW);
      if (jumpAtRestart > 0) restartJumpTicks.push(f);
    }
    const result = stepVoid(engine, difficulty, corner, mods);
    const z = engine.compress;
    if (z.phase !== 'idle') {
      const jump = Math.abs(z.halfW - prevHalfW);
      if (jump > maxJump) maxJump = jump;
      minHalfW = Math.min(minHalfW, z.halfW);
    }
    prevHalfW = z.halfW;
    if (result.damage > 0) damageTicks.push(f);
  }
  const applied = Math.min(0.6, (voidBase(difficulty).compressDepth + (mods.compressDepth ?? 0)) * (1 + stage * 0.03));
  const halfW = (ARENA.w / 2) * (1 - applied);
  const dx = Math.max(0, ARENA.w / 2 - halfW - PLAYER_CLAMP);
  const dy = Math.max(0, ARENA.h / 2 - halfW - PLAYER_CLAMP);
  const need = Math.hypot(dx, dy) / PLAYER_SPEED;
  const firstDamage = damageTicks.length ? damageTicks[0] - starts[0] : null;
  return {
    label,
    stage,
    preClamp: (voidBase(difficulty).compressDepth + (mods.compressDepth ?? 0)) * (1 + stage * 0.03),
    applied,
    halfW,
    warnFrames: VOID_COMPRESS_WARN_FRAMES,
    shrinkFrames: VOID_COMPRESS_SHRINK_FRAMES,
    starts: starts.length,
    damageTicks,
    firstDamageFromStart: firstDamage,
    needFramesFromCorner: need,
    slackFrames: firstDamage === null ? null : firstDamage - need,
    maxHalfWJump: maxJump,
    restartJumpTicks,
  };
}

function issue1(): void {
  say('## I-1. 공간 압축 — 회피 공간·예고·여유 실측');
  say();
  say('플레이어를 **좌상단 구석(14,14)** 에 정지시킨 채 압축 창(540/450f)을 실제 루프 순서로 돌렸다.');
  say('`첫 피해`는 압축 패턴 시작(예고 시작)부터 54f 유예가 끝나 피해가 들어오는 프레임,');
  say('`필요 이동`은 구석에서 안전 사각형 모서리까지 직선거리 ÷ 2.6px·f(중력 무시)다.');
  say();
  say('| 조건 | 깊이(계산→적용) | halfW | 안전 영역 | 예고+수축 | 발동 | 첫 피해 | 필요 이동 | 여유 | halfW 최대 점프 | 재발동 점프 |');
  say('| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
  const rows: CompressRow[] = [];
  const combos: Array<{ label: string; difficulty: Difficulty; mode: 'normal' | 'impossible' | 'endless'; cycle: number; stage: number; mods?: VoidMods }> = [
    { label: '불가능 1단계', difficulty: 'impossible', mode: 'impossible', cycle: 1, stage: 1 },
    { label: '불가능 2단계', difficulty: 'impossible', mode: 'impossible', cycle: 1, stage: 2 },
    { label: '불가능 3단계', difficulty: 'impossible', mode: 'impossible', cycle: 1, stage: 3 },
    { label: '불가능 4단계', difficulty: 'impossible', mode: 'impossible', cycle: 1, stage: 4 },
    { label: '무한 1사이클 3단계', difficulty: 'impossible', mode: 'endless', cycle: 1, stage: 3 },
    { label: '무한 6사이클 3단계', difficulty: 'impossible', mode: 'endless', cycle: 6, stage: 3 },
    { label: '무한 12사이클 3단계', difficulty: 'impossible', mode: 'endless', cycle: 12, stage: 3 },
    { label: '폭주 3구간(압축+반전)', difficulty: 'impossible', mode: 'normal', cycle: 1, stage: 4, mods: VOID_RAMPAGE_PHASES[2].mods },
  ];
  for (const combo of combos) {
    const mods = combo.mods ?? modsFor(combo.difficulty, combo.stage, combo.cycle, combo.mode);
    const window = combo.mode === 'endless' ? voidCycleRow(combo.cycle).attackDuration : combo.mode === 'impossible' ? 540 : 450;
    const row = compressRow(combo.label, combo.difficulty, combo.stage, mods, window);
    rows.push(row);
    say(
      `| ${row.label} | ${n1(row.preClamp * 100)}%→${n1(row.applied * 100)}% | ${n1(row.halfW)} | ${n1(row.halfW * 2)}×${n1(row.halfW * 2)} | ${row.warnFrames}+${row.shrinkFrames}f | ${row.starts} | ${row.firstDamageFromStart ?? '없음'}f | ${n1(row.needFramesFromCorner)}f | ${row.slackFrames === null ? '—' : n1(row.slackFrames) + 'f'} | ${n1(row.maxHalfWJump)}px | ${row.restartJumpTicks.length} |`,
    );
  }
  say();
  say('- 여유가 양수면 "구석에서 한 번도 움직이지 않은 플레이어"도 피해 전에 안전 영역에 닿을 수 있다는 뜻이다. 실제로는 예고 30f 동안 이동이 가능하고 중력이 중앙으로 당긴다.');
  say('- `재발동 점프`는 압축 재발동 순간 halfW가 한 프레임에 튄 횟수다. Beta 4.2.3 이전 결함은 재발동마다 halfW가 최대 143px 열렸다(현재 0이어야 한다).');
  say();
  jsonReport.compress = rows;
}

// ═══════════════════════════════════════════════════════════════════════════
// I-2. 폭주 붕괴
// ═══════════════════════════════════════════════════════════════════════════
interface BlastStat {
  phase: number;
  label: string;
  duration: number;
  charges: number;
  blasts: number;
  wavePerBlast: number[];
  shardPerBlast: number[];
  bulletMax: number;
  blastTicks: number[];
  centerSafeRadius: number;
  offsets: Array<{ offset: number; hits: number }>;
  /** 중력 보정 입력으로 폭발 중심을 유지했을 때 받은 피해 횟수와 중심에서의 최대 이탈(px). */
  centerHold: { hits: number; maxDrift: number; finalDist: number };
}

function runRampagePhase(phaseIndex: number): BlastStat {
  const phase = VOID_RAMPAGE_PHASES[phaseIndex];
  const engine = createVoidEngine();
  const player = { x: ARENA.w / 2, y: ARENA.h - 40 };
  const mods = phase.mods;
  for (const pattern of phase.patterns) startVoidPattern(engine, pattern, 'impossible', 4, player, mods);
  let charges = 0;
  let blasts = 0;
  const wavePerBlast: number[] = [];
  const shardPerBlast: number[] = [];
  const blastTicks: number[] = [];
  let bulletMax = 0;
  for (let f = 1; f <= phase.duration; f++) {
    const events: string[] = [];
    for (const pattern of phase.patterns) {
      if (!voidPatternDue(engine, pattern)) continue;
      events.push(...startVoidPattern(engine, pattern, 'impossible', 4, player, mods));
    }
    const beforeSet = new Set<object>(engine.bullets);
    const result = stepVoid(engine, 'impossible', player, mods);
    events.push(...result.events);
    for (const e of events) {
      if (e === 'collapseCharge') charges += 1;
      if (e === 'collapseBlast') {
        blasts += 1;
        blastTicks.push(f);
        let wave = 0;
        let shard = 0;
        for (const b of engine.bullets) {
          if (beforeSet.has(b)) continue; // 이번 폭발에서 새로 생긴 탄환만 센다.
          if (bulletOrigin(b) === 'wave') wave += 1;
          if (bulletOrigin(b) === 'shard') shard += 1;
        }
        wavePerBlast.push(wave);
        shardPerBlast.push(shard);
      }
    }
    bulletMax = Math.max(bulletMax, engine.bullets.length);
  }
  const offsets = [0, 2, 4, 6, 8, 10, 12, 16, 20, 26, 32, 40];
  const offsetRows: Array<{ offset: number; hits: number }> = [];
  for (const offset of offsets) {
    const e2 = createVoidEngine();
    const anchor = { x: ARENA.w / 2, y: ARENA.h / 2 + 60 };
    startVoidPattern(e2, 'collapse', 'impossible', 4, anchor, phase.mods);
    const pinned = { x: e2.collapse.x, y: e2.collapse.y + offset };
    let hits = 0;
    for (let f = 0; f < VOID_COLLAPSE_CHARGE_FRAMES + 80; f++) {
      const r = stepVoid(e2, 'impossible', pinned, phase.mods);
      const hit = voidHitTest(e2, pinned.x, pinned.y, PLAYER_RADIUS);
      if (r.damage > 0 || hit > 0) hits += 1;
    }
    offsetRows.push({ offset, hits });
  }
  let centerSafeRadius = -1;
  for (const row of offsetRows) {
    if (row.hits === 0) centerSafeRadius = row.offset;
    else break;
  }
  // 중심 유지 실험: 플레이어가 차지 120f 동안 중력을 거슬러 폭발 중심으로 이동해 머무른다.
  const e3 = createVoidEngine();
  const anchor3 = { x: ARENA.w / 2, y: ARENA.h / 2 + 60 };
  startVoidPattern(e3, 'collapse', 'impossible', 4, anchor3, phase.mods);
  const cx = e3.collapse.x;
  const cy = e3.collapse.y;
  const mover = { x: anchor3.x, y: anchor3.y };
  let holdHits = 0;
  let maxDrift = 0;
  for (let f = 0; f < VOID_COLLAPSE_CHARGE_FRAMES + 60; f++) {
    const dx = cx - mover.x;
    const dy = cy - mover.y;
    const d = Math.hypot(dx, dy);
    let ix = 0;
    let iy = 0;
    if (d > 1) {
      ix = (dx / d) * PLAYER_SPEED;
      iy = (dy / d) * PLAYER_SPEED;
    }
    const g = voidPlayerGravity(e3, mover, 'impossible', phase.mods);
    // 중력과 반대로 입력해 제자리에 머문다(플레이어가 실제로 할 수 있는 조작).
    mover.x = Math.min(ARENA.w - PLAYER_CLAMP, Math.max(PLAYER_CLAMP, mover.x + ix - g.x));
    mover.y = Math.min(ARENA.h - PLAYER_CLAMP, Math.max(PLAYER_CLAMP, mover.y + iy - g.y));
    const r = stepVoid(e3, 'impossible', mover, phase.mods);
    const hit = voidHitTest(e3, mover.x, mover.y, PLAYER_RADIUS);
    if (r.damage > 0 || hit > 0) holdHits += 1;
    maxDrift = Math.max(maxDrift, Math.hypot(mover.x - cx, mover.y - cy));
  }
  return {
    phase: phaseIndex + 1,
    label: phase.message,
    duration: phase.duration,
    charges,
    blasts,
    wavePerBlast,
    shardPerBlast,
    bulletMax,
    blastTicks,
    centerSafeRadius,
    offsets: offsetRows,
    centerHold: { hits: holdHits, maxDrift, finalDist: Math.hypot(mover.x - cx, mover.y - cy) },
  };
}

function issue2(): void {
  say('## I-2. 폭주 특이점 붕괴 — 탄막 생성과 중심 정위치 무피해');
  say();
  say('각 폭주 구간을 격리 실행(플레이어는 화면 하단 고정, 실제 `startVoidPattern`/`stepVoid` 사용).');
  say();
  say('| 구간 | 길이 | 차지 | 폭발 | 폭발당 파동 탄환 | 폭발당 파편 | 최대 동시 탄환 | 폭발 프레임 |');
  say('| --- | ---: | ---: | ---: | --- | --- | ---: | --- |');
  const stats = VOID_RAMPAGE_PHASES.map((_, i) => runRampagePhase(i));
  for (const s of stats) {
    say(
      `| 폭주 ${s.phase}구간 | ${s.duration}f | ${s.charges} | ${s.blasts} | ${s.wavePerBlast.join(', ') || '—'} | ${s.shardPerBlast.join(', ') || '—'} | ${s.bulletMax} | ${s.blastTicks.join(', ') || '—'} |`,
    );
  }
  say();
  say('### 붕괴 중심 정위치 무피해 반경');
  say();
  say(`불가능 4단계 붕괴를 발동한 뒤 플레이어를 폭발 중심에서 offset px 떨어진 곳에 **고정**하고 차지 ${VOID_COLLAPSE_CHARGE_FRAMES}f + 80f 동안 매 프레임 피해를 셌다.`);
  say('(고정이므로 중력 이동은 적용되지 않는다 — 실제로는 흡인이 중심 쪽으로 당긴다.)');
  say();
  say('| 구간 | 0px | 2 | 4 | 6 | 8 | 10 | 12 | 16 | 20 | 26 | 32 | 40 | 무피해 반경 |');
  say('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | ---: |');
  for (const s of stats) {
    say(`| 폭주 ${s.phase}구간 | ${s.offsets.map((r) => r.hits).join(' | ')} | ${s.centerSafeRadius < 0 ? '없음' : s.centerSafeRadius + 'px'} |`);
  }
  say();
  say('### 중심 유지 실험 (중력 보정 입력)');
  say();
  say('플레이어가 차지 120f 동안 폭발 중심으로 이동해 중력을 거슬러 머무를 때(8방향 입력 2.6px/f) 받는 피해다.');
  say();
  say('| 구간 | 피해 프레임 | 중심 최대 이탈 | 종료 시 중심 거리 |');
  say('| --- | ---: | ---: | ---: |');
  for (const s of stats) {
    say(`| 폭주 ${s.phase}구간 | ${s.centerHold.hits} | ${n1(s.centerHold.maxDrift)}px | ${n1(s.centerHold.finalDist)}px |`);
  }
  say();
  jsonReport.blast = stats;
}

// ═══════════════════════════════════════════════════════════════════════════
// I-3. 궤도 탄막 — 생성 위치·즉시 피격 가능성
// ═══════════════════════════════════════════════════════════════════════════
interface OrbitWaveStat {
  label: string;
  waveIndex: number;
  tick: number;
  warnTick: number;
  bullets: number;
  ring76: number;
  ring98: number;
  /** 링 위 임의 위치(360표본) 중 생성 직후 피격 범위(탄환 r 4.5 + 플레이어 7)에 드는 비율. */
  coverage76: number;
  coverage87: number;
  coverage98: number;
  coreX: number;
  coreY: number;
}

/** 궤도 패턴을 단독으로 돌려 파동마다 생성 위치·링 점유율을 잰다(플레이어는 고정, 피해 무시). */
function orbitWaves(label: string, difficulty: Difficulty, stage: number, mods: VoidMods, frames: number): OrbitWaveStat[] {
  const engine = createVoidEngine();
  const player = { x: ARENA.w / 2, y: ARENA.h - 60 };
  startVoidPattern(engine, 'orbit', difficulty, stage, player, mods);
  const stats: OrbitWaveStat[] = [];
  let warnTick = 0;
  const record = (tick: number): void => {
    const core = engine.orbit.core;
    if (!core) return;
    const fresh = engine.bullets.filter((b) => bulletOrigin(b) === 'orbital');
    const ring76 = fresh.filter((b) => Math.abs(Math.hypot(b.x - core.x, b.y - core.y) - 76) < 2).length;
    const ring98 = fresh.filter((b) => Math.abs(Math.hypot(b.x - core.x, b.y - core.y) - 98) < 2).length;
    const coverage = (radius: number): number => {
      let covered = 0;
      for (let i = 0; i < 360; i++) {
        const a = (i / 360) * Math.PI * 2;
        const x = core.x + Math.cos(a) * radius;
        const y = core.y + Math.sin(a) * radius;
        if (x < PLAYER_CLAMP || x > ARENA.w - PLAYER_CLAMP || y < PLAYER_CLAMP || y > ARENA.h - PLAYER_CLAMP) continue;
        let hit = false;
        for (const b of fresh) {
          if (Math.hypot(b.x - x, b.y - y) <= b.r + PLAYER_RADIUS) {
            hit = true;
            break;
          }
        }
        if (hit) covered += 1;
      }
      return covered / 360;
    };
    stats.push({
      label,
      waveIndex: stats.length + 1,
      tick,
      warnTick,
      bullets: fresh.length,
      ring76,
      ring98,
      coverage76: coverage(76),
      coverage87: coverage(87),
      coverage98: coverage(98),
      coreX: Math.round(core.x),
      coreY: Math.round(core.y),
    });
  };
  record(0);
  for (let f = 1; f <= frames; f++) {
    const events: string[] = [];
    if (voidPatternDue(engine, 'orbit')) events.push(...startVoidPattern(engine, 'orbit', difficulty, stage, player, mods));
    const result = stepVoid(engine, difficulty, player, mods);
    events.push(...result.events);
    if (events.includes('orbitWarn')) warnTick = f;
    if (events.includes('orbitWave')) record(f);
  }
  return stats;
}

function issue3(): void {
  say('## I-3. 궤도 탄막 — 생성 위치 일관성·즉시 피격 가능성');
  say();
  say('궤도 패턴을 단독 실행하고, 파동이 생성되는 프레임마다 링 위 360개 표본 위치 중');
  say('생성 직후 피격 범위(탄환 반지름 4.5 + 플레이어 7 = 11.5px)에 드는 비율을 쟀다.');
  say('파동은 **예고(VOID_ORBIT_WARN_FRAMES) 뒤에 생성**되며, 동시 파동은 `VOID_ORBIT_MAX_WAVES`로 제한된다.');
  say('표의 `예고→생성`은 두 사건의 프레임 차이다(30이면 예고 규칙 준수).');
  say();
  say('| 조건 | 파동 | 예고→생성 | 생성 tick | 생성 탄환 | r76 | r98 | 링76 점유 | 링87 점유 | 링98 점유 | 코어 위치 |');
  say('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |');
  const rows: OrbitWaveStat[] = [];
  const cases: Array<{ label: string; difficulty: Difficulty; stage: number; mods: VoidMods }> = [
    { label: '불가능 2단계', difficulty: 'impossible', stage: 2, mods: {} },
    { label: '불가능 3단계', difficulty: 'impossible', stage: 3, mods: {} },
    { label: '불가능 4단계', difficulty: 'impossible', stage: 4, mods: { bulletBonus: 4, cadenceScale: 0.92 } },
    { label: '무한 12사이클 2단계', difficulty: 'impossible', stage: 2, mods: modsFor('impossible', 2, 12, 'endless') },
    { label: '폭주 2구간(궤도 폭풍)', difficulty: 'impossible', stage: 4, mods: VOID_RAMPAGE_PHASES[1].mods },
  ];
  for (const c of cases) {
    const waves = orbitWaves(c.label, c.difficulty, c.stage, c.mods, 400);
    rows.push(...waves);
    for (const w of waves) {
      say(
        `| ${w.label} | ${w.waveIndex} | ${w.tick - w.warnTick} | ${w.tick} | ${w.bullets} | ${w.ring76} | ${w.ring98} | ${pct(Math.round(w.coverage76 * 360), 360)} | ${pct(Math.round(w.coverage87 * 360), 360)} | ${pct(Math.round(w.coverage98 * 360), 360)} | (${w.coreX}, ${w.coreY}) |`,
      );
    }
  }
  say();
  jsonReport.orbit = rows;
}

// ═══════════════════════════════════════════════════════════════════════════
// II. 자동 회피 실행 + 원인 분류
// ═══════════════════════════════════════════════════════════════════════════
type CauseKind = 'collapse-wave' | 'collapse-shard' | 'orbit-spawn' | 'orbit-release' | 'other-wave' | 'compress';

const CAUSE_KO: Record<string, string> = {
  'collapse-wave': '붕괴 파동',
  'collapse-shard': '붕괴 파편',
  'orbit-spawn': '궤도 생성',
  'orbit-release': '궤도 방출',
  'other-wave': '기타 탄환',
  compress: '압축 영역',
};

interface ClassifiedHit {
  tick: number;
  cycle: number;
  stageNo: number;
  rampage: boolean;
  rampagePhase: number;
  cause: CauseKind;
  byNewBullet: boolean;
  spawned: number;
  hpAfter: number;
  x: number;
  y: number;
  outTimer: number;
  halfW: number;
  coreDist: number | null;
  bullets: number;
}

interface ClassifiedRun {
  seed: number;
  cycle: number;
  stageNo: number;
  frames: number;
  finishReason: string;
  hits: ClassifiedHit[];
  hpLeft: number;
  maxBullets: number;
  minMargin: number;
  orbitWaves: number;
  orbitSpawnInHitRange: number;
  orbitExposureFrames: number;
  orbitFrames: number;
  spawnInHitRange: number;
  analyzedFrames: number;
  minSafety: number;
  forcedOutside: number;
}

function classifyHit(sim: DodgeSim, before: Set<object>, bulletHit: number, px: number, py: number): { cause: CauseKind; byNewBullet: boolean } {
  if (bulletHit <= 0) return { cause: 'compress', byNewBullet: false };
  let best: { origin: 'wave' | 'shard' | 'orbital'; fresh: boolean; dmg: number } | null = null;
  for (const b of sim.engine.bullets) {
    const d = Math.hypot(b.x - px, b.y - py);
    if (d > b.r + PLAYER_RADIUS) continue;
    const origin = bulletOrigin(b);
    const fresh = !before.has(b);
    if (!best || b.damage > best.dmg || (b.damage === best.dmg && fresh && !best.fresh)) {
      best = { origin, fresh, dmg: b.damage };
    }
  }
  if (!best) return { cause: 'other-wave', byNewBullet: false };
  if (best.origin === 'orbital') return { cause: best.fresh ? 'orbit-spawn' : 'orbit-release', byNewBullet: best.fresh };
  if (best.origin === 'shard') return { cause: 'collapse-shard', byNewBullet: best.fresh };
  if (sim.engine.orbit.core && !best.fresh) return { cause: 'orbit-release', byNewBullet: false };
  return { cause: sim.engine.collapse.phase !== 'idle' ? 'collapse-wave' : 'other-wave', byNewBullet: best.fresh };
}

function runClassified(opts: {
  seed: number;
  scenario: 'impossible' | 'endless';
  cycle: number;
  stage: number;
  analyze: boolean;
  analyzeEvery: number;
}): ClassifiedRun {
  seedRandom(opts.seed);
  const restore = installSeededRandom();
  resetBulletKindTracking();
  const sim = createDodgeSim({
    scenario: opts.scenario,
    cycle: opts.cycle,
    stage: opts.stage,
    singleStage: opts.scenario === 'endless',
  });
  const hits: ClassifiedHit[] = [];
  let orbitWaves = 0;
  let orbitSpawnInHitRange = 0;
  let orbitExposureFrames = 0;
  let orbitFrames = 0;
  let spawnInHitRange = 0;
  let analyzedFrames = 0;
  let minSafety = Number.POSITIVE_INFINITY;
  let forcedOutside = 0;
  let maxBullets = 0;
  let minMargin = Number.POSITIVE_INFINITY;
  try {
    for (const e of sim.pendingEvents) if (e === 'orbitWave') orbitWaves += 1;
    sim.pendingEvents = [];
    while (!sim.finished && sim.tick < 40_000) {
      const input = chooseInput(sim, DEFAULT_AGENT);
      const before = new Set<object>(sim.engine.bullets);
      // 피격 판정은 이동 **전** 좌표로 한다(컴포넌트·하네스와 같은 순서).
      const px = sim.player.x;
      const py = sim.player.y;
      const step = stepDodgeSim(sim, input);
      const { record, hit } = step;
      for (const b of sim.engine.bullets) {
        if (before.has(b)) continue;
        const d = Math.hypot(b.x - sim.player.x, b.y - sim.player.y);
        if (d <= b.r + PLAYER_RADIUS) {
          spawnInHitRange += 1;
          if (bulletOrigin(b) === 'orbital') orbitSpawnInHitRange += 1;
        }
      }
      if (step.events.includes('orbitWave')) orbitWaves += 1;
      if (sim.engine.orbit.core) {
        orbitFrames += 1;
        const d = Math.hypot(sim.player.x - sim.engine.orbit.core.x, sim.player.y - sim.engine.orbit.core.y);
        if (Math.abs(d - 76) <= 22 || Math.abs(d - 98) <= 22) orbitExposureFrames += 1;
      }
      if (hit) {
        const bulletHit = voidHitTest(sim.engine, px, py, PLAYER_RADIUS);
        const cause = classifyHit(sim, before, bulletHit, px, py);
        const core = sim.engine.orbit.core;
        hits.push({
          tick: record.tick,
          cycle: sim.cycle,
          stageNo: record.stageNo,
          rampage: record.rampage,
          rampagePhase: record.rampagePhase,
          cause: cause.cause,
          byNewBullet: cause.byNewBullet,
          spawned: record.spawned,
          hpAfter: record.hp,
          x: Math.round(record.playerX),
          y: Math.round(record.playerY),
          outTimer: record.outTimer,
          halfW: Math.round(record.halfW),
          coreDist: core ? Math.round(Math.hypot(record.playerX - core.x, record.playerY - core.y)) : null,
          bullets: record.bullets,
        });
      }
      maxBullets = Math.max(maxBullets, record.bullets);
      minMargin = Math.min(minMargin, record.margin);
      if (opts.analyze && record.tick % opts.analyzeEvery === 0) {
        const s = analyzeFrameSafety(sim.engine, { step: 8, cap: 60 });
        analyzedFrames += 1;
        minSafety = Math.min(minSafety, s.maxClearance);
        if (s.maxClearanceInside !== null && s.maxClearanceInside <= 0) forcedOutside += 1;
      }
    }
  } finally {
    restore();
  }
  return {
    seed: opts.seed,
    cycle: sim.cycle,
    stageNo: sim.stageNo,
    frames: sim.tick,
    finishReason: sim.finishReason,
    hits,
    hpLeft: sim.player.hp,
    maxBullets,
    minMargin,
    orbitWaves,
    orbitSpawnInHitRange,
    orbitExposureFrames,
    orbitFrames,
    spawnInHitRange,
    analyzedFrames,
    minSafety,
    forcedOutside,
  };
}

function countCauses(hits: ClassifiedHit[]): Record<string, number> {
  const acc: Record<string, number> = {};
  for (const h of hits) acc[h.cause] = (acc[h.cause] ?? 0) + 1;
  return acc;
}

function causeText(acc: Record<string, number>): string {
  const parts = Object.entries(acc)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${CAUSE_KO[k] ?? k} ${v}`);
  return parts.length ? parts.join(' · ') : '0';
}

function matrix(seeds: number[], endlessSeeds: number[], analyzeEveryEndless: number, cycles: number[]): void {
  const skipImp = process.env.QA_SKIP_IMP === '1';
  const skipEnd = process.env.QA_SKIP_END === '1';
  say('## II. 엔진·자동 회피 매트릭스');
  say();
  say(`기준 에이전트: lookahead ${DEFAULT_AGENT.horizon}f · 빔 ${DEFAULT_AGENT.beam} · 여유 상한 ${DEFAULT_AGENT.cap}px · 예고 판독 · 8방향+정지.`);
  say('피격 원인은 그 프레임에 플레이어와 겹친 탄환의 **생성 시점 종류**로 분류한다(궤도탄은 방출 뒤 `kind`가 wave로 바뀌므로 별도 추적).');
  say();
  say('### 불가능 전체(1~4단계 + 최종 폭주)');
  say();
  say('| 시드 | 프레임 | 초 | 결과 | 피격 | 남은 HP | 원인 분류 | 같은 프레임 생성탄 피격 | 최대 탄환 | 최소 여유 | 0px 여유 |');
  say('| ---: | ---: | ---: | --- | ---: | ---: | --- | ---: | ---: | ---: | ---: |');
  const impossible: ClassifiedRun[] = [];
  if (!skipImp) {
    for (const seed of seeds) {
      const r = runClassified({ seed, scenario: 'impossible', cycle: 1, stage: 1, analyze: true, analyzeEvery: 1 });
      impossible.push(r);
      say(
        `| ${seed} | ${r.frames} | ${n1(r.frames / 60)} | ${r.finishReason === 'rampage-clear' ? '폭주 완주' : r.finishReason === 'defeat' ? '패배' : r.finishReason} | ${r.hits.length} | ${r.hpLeft} | ${causeText(countCauses(r.hits))} | ${r.hits.filter((h) => h.byNewBullet).length} | ${r.maxBullets} | ${n2(r.minMargin)} | ${r.minSafety <= 0 ? 1 : 0} |`,
      );
    }
    const impFramesLocal = impossible.reduce((a, r) => a + r.frames, 0);
    say();
    say(`- 합계 **${impossible.length}케이스 · ${impFramesLocal.toLocaleString()}f**(분석 ${impossible.reduce((a, r) => a + r.analyzedFrames, 0).toLocaleString()}프레임) · 자동 피격 ${impossible.reduce((a, r) => a + r.hits.length, 0)}회 · 0px 여유 케이스 ${impossible.filter((r) => r.minSafety <= 0).length} · 압축 강제 이탈 ${impossible.reduce((a, r) => a + r.forcedOutside, 0)}f`);
    say();
  }
  const impFrames = impossible.reduce((a, r) => a + r.frames, 0);
  say('### 무한 1~12사이클 × 4단계 (한 단계씩 격리)');
  say();
  say('| 사이클 | 단계 | 케이스 | 프레임 | 피격 | 원인 분류 | 궤도 파동 | 링 위 생성탄 피격 범위 | 같은 프레임 생성탄 전체 | 최대 탄환 | 0px 여유 |');
  say('| ---: | ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: | ---: |');
  const endless: ClassifiedRun[] = [];
  if (!skipEnd) {
    for (const cycle of cycles) {
      for (let stage = 1; stage <= 4; stage++) {
        const runs: ClassifiedRun[] = [];
        for (const seed of endlessSeeds) {
          runs.push(runClassified({ seed, scenario: 'endless', cycle, stage, analyze: true, analyzeEvery: analyzeEveryEndless }));
        }
        endless.push(...runs);
        say(
          `| ${cycle} | ${stage} | ${runs.length} | ${runs.reduce((a, r) => a + r.frames, 0)} | ${runs.reduce((a, r) => a + r.hits.length, 0)} | ${causeText(countCauses(runs.flatMap((r) => r.hits)))} | ${runs.reduce((a, r) => a + r.orbitWaves, 0)} | ${runs.reduce((a, r) => a + r.orbitSpawnInHitRange, 0)} | ${runs.reduce((a, r) => a + r.spawnInHitRange, 0)} | ${runs.reduce((a, r) => Math.max(a, r.maxBullets), 0)} | ${runs.filter((r) => r.minSafety <= 0).length} |`,
        );
      }
    }
    const endFramesLocal = endless.reduce((a, r) => a + r.frames, 0);
    say();
    say(`- 합계 **${endless.length}케이스 · ${endFramesLocal.toLocaleString()}f** · 자동 피격 ${endless.reduce((a, r) => a + r.hits.length, 0)}회 · 패배 ${endless.filter((r) => r.finishReason === 'defeat').length}건`);
    say(`- 피격 원인 합계: ${causeText(countCauses(endless.flatMap((r) => r.hits)))}`);
    say(`- 궤도 탄환이 플레이어 피격 범위(탄환 r + 7px) 안에서 생성된 횟수: **${endless.reduce((a, r) => a + r.orbitSpawnInHitRange, 0)}회** / 모든 탄환 합계 ${endless.reduce((a, r) => a + r.spawnInHitRange, 0)}회`);
    const orbitFramesLocal = endless.reduce((a, r) => a + r.orbitFrames, 0);
    say(`- 궤도 코어 존재 중 플레이어가 링 ±22px에 있던 프레임: ${endless.reduce((a, r) => a + r.orbitExposureFrames, 0)}f / ${orbitFramesLocal}f (${pct(endless.reduce((a, r) => a + r.orbitExposureFrames, 0), orbitFramesLocal)})`);
    say();
  }
  const endFrames = endless.reduce((a, r) => a + r.frames, 0);
  say('### 피격 상세 (모든 피격)');
  say();
  say('| 케이스 | tick | 원인 | 같은 프레임 생성탄 | 위치 | 압축 대기(outTimer) | halfW | 코어까지 | 동시 탄환 | 남은 HP |');
  say('| --- | ---: | --- | --- | --- | ---: | ---: | ---: | ---: | ---: |');
  const allHits = [
    ...impossible.flatMap((r) => r.hits.map((h) => ({ label: `불가능 s${r.seed}`, h }))),
    ...endless.flatMap((r) => r.hits.map((h) => ({ label: `무한 ${r.cycle}-${r.stageNo} s${r.seed}`, h }))),
  ];
  for (const { label, h } of allHits) {
    say(
      `| ${label} | ${h.tick} | ${CAUSE_KO[h.cause] ?? h.cause}${h.rampage ? ` (폭주 ${h.rampagePhase + 1})` : ''} | ${h.byNewBullet ? `O (${h.spawned})` : 'X'} | (${h.x}, ${h.y}) | ${h.outTimer} | ${h.halfW} | ${h.coreDist ?? '—'} | ${h.bullets} | ${h.hpAfter} |`,
    );
  }
  say();
  jsonReport.matrix = {
    impossible,
    endless,
    totals: {
      impossibleCases: impossible.length,
      impossibleFrames: impFrames,
      endlessCases: endless.length,
      endlessFrames: endFrames,
    },
  };
}

const jsonReport: Record<string, unknown> = {};

say('# Void QA 계측 원자료 (CMD-20261211-026)');
say();
say(`- 실행: \`npm run report:void-qa-026\` · ${new Date().toISOString()}`);
say(`- 아레나 ${ARENA.w}×${ARENA.h} · 플레이어 ${PLAYER_SPEED}px/f, 피격 반지름 ${PLAYER_RADIUS}px, HP ${PLAYER_MAX_HP}`);
say(`- 상수: 붕괴 차지 ${VOID_COLLAPSE_CHARGE_FRAMES}f, 재발동 하한 ${VOID_COLLAPSE_MIN_INTERVAL_FRAMES}f, 통로 ±${COLLAPSE_GAP_HALF_DEG}°, 흡인 상한 ${VOID_PULL_CAP}px/f`);
say(`- 압축: 예고 ${VOID_COMPRESS_WARN_FRAMES} + 수축 ${VOID_COMPRESS_SHRINK_FRAMES} + 유지 ${VOID_COMPRESS_HOLD_FRAMES} + 확장 72 + 휴지 ${VOID_COMPRESS_REST_FRAMES} = 주기 450f(패턴 ${VOID_COMPRESS_PATTERN_FRAMES}f), 영역 밖 ${COMPRESS_GRACE_FRAMES}f 유예`);
say(`- 폭주: 예열 ${VOID_RAMPAGE_WARNING}f + 본편 ${VOID_RAMPAGE_DURATION}f (구간 ${VOID_RAMPAGE_PHASES.map((p) => p.duration).join('/')})`);
say(`- 궤도: 코어 반경 링 76/98px, 벽 여백 ${VOID_ORBIT_MARGIN}px, 코어 속도 0.55/0.35px·f`);
say();
if (MODE === 'issues' || MODE === 'all') {
  issue1();
  issue2();
  issue3();
}
if (MODE === 'matrix' || MODE === 'all') {
  const seeds = (process.env.QA_SEEDS ?? '1,2,3,4,5,6').split(',').map(Number);
  const endlessSeeds = (process.env.QA_ENDLESS_SEEDS ?? '1,2').split(',').map(Number);
  const every = Number(process.env.QA_ANALYZE_EVERY ?? 8);
  const cyclesEnv = (process.env.QA_CYCLES ?? '1,2,3,4,5,6,7,8,9,10,11,12').split(',').map(Number);
  matrix(seeds, endlessSeeds, every, cyclesEnv);
}
const text = out.join('\n');
console.log(text);
const fs = await import('node:fs');
const dir = 'docs/data/void-qa-20261212';
fs.mkdirSync(dir, { recursive: true });
const tag = process.env.QA_TAG ? `-${process.env.QA_TAG}` : '';
fs.writeFileSync(`${dir}/raw-${MODE}${tag}.json`, JSON.stringify(jsonReport, null, 1));
fs.writeFileSync(`${dir}/report-${MODE}${tag}.md`, `${text}\n`);
