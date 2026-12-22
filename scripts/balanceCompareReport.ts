/**
 * B0/B2 Chrono ↔ Mirror 동일 조건(60 업데이트/s) 비교 계측 (CMD-20261222-003).
 * 실행: BALANCE_OUT=docs/data/balance-20261222/b0-before.json npm run report:balance-compare
 *
 * - Chrono: BossBattle 루프의 규칙(웨이브 간격·spawnAttack·stepBullets·stepBlades·피해/무적 90f)을 그대로 재현.
 *   Math.random은 시드 PRNG로 고정. 일반/불가능 정규 4단계는 허용 공격 종류별 평균, 불가능은 'mixed'.
 * - Mirror: mirrorProgram(실제 엔진)·mirrorHitTest·mirrorUnitFrameDistance·mirrorConcurrentAttacks·mirrorRingBullets 사용.
 * - 정책: 정지(실제 스폰) / 좌우 왕복 / 반응 제한(12f 근시 회피) / 확장 근시(24f 회피).
 *   자동 봇 결과는 사람 체감·난이도 적절 판정을 대신하지 않는다.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { AttackKind, Bullet, Difficulty, WarningLine } from '../src/game/types';
import { ARENA } from '../src/game/types';
import { hitsPlayer, offscreen, spawnAttack, stepBlades, stepBullets } from '../src/game/bullets';
import { chronoCycleRow } from '../src/game/chronoCurve';
import {
  MIRROR_RAMPAGE_WINDOW,
  MIRROR_STAGE_PLANS,
  mirrorConcurrentAttacks,
  mirrorEndlessProgram,
  mirrorHitTest,
  mirrorProgram,
  mirrorRampageProgram,
  mirrorRingBullets,
  mirrorUnitFrameDistance,
  mirrorWarningAlive,
  type MirrorProgram,
} from '../src/game/mirrorBoss';

const OUT = process.env.BALANCE_OUT ?? 'docs/data/balance-20261222/compare.json';
const PR = 7;
const CLAMP = 14;
const CHRONO_SPAWN = { x: 240, y: 410 };
const MIRROR_SPAWN = { x: 240, y: 396 };

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clampX = (x: number) => Math.min(ARENA.w - CLAMP, Math.max(CLAMP, x));
const clampY = (y: number) => Math.min(ARENA.h - CLAMP, Math.max(CLAMP, y));
const DIRS: Array<[number, number]> = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7071, 0.7071], [0.7071, -0.7071], [-0.7071, 0.7071], [-0.7071, -0.7071]];
const SPEED = 2.6;

type Policy = 'stop' | 'patrol' | 'reactive12' | 'reactive24';

interface PolicyResult { hpLost: number; survived: boolean; firstHitFrame: number | null; dmgSources: number }

interface StageMetrics {
  key: string;
  window: number;
  warnPct: number;
  activePct: number;
  combinedPct: number;
  longestGap: number;
  waveCount: number;
  peakGroups: number;
  peakProjectiles: number;
  totalProjectiles: number;
  fixedSafePct: number;
  minCorridorPx: number;
  policies: Record<Policy, PolicyResult>;
}

// ── Chrono 시뮬레이터 ────────────────────────────────────────────────────────
interface ChronoSpec {
  key: string;
  difficulty: Difficulty;
  stage: number;
  kind: AttackKind | 'rampage';
  duration: number;
  interval: number;
  intensityStage: number;
  seed: number;
  combo?: AttackKind[];
}

function chronoInterval(difficulty: Difficulty, stage: number, isRampage = false, elapsed = 0): number {
  if (isRampage) return elapsed >= 1020 ? 110 : 105;
  return Math.round(Math.max(96 - stage * 8, 64) * (difficulty === 'impossible' ? 540 / 450 : 1));
}

interface ChronoFrameState {
  bullets: Bullet[];
  blades: WarningLine[];
  strikes: Array<{ orientation: WarningLine['orientation']; pos: number; half: number }>;
  waveAlive: boolean;
}

function chronoClearanceAt(st: { bullets: Bullet[]; blades: WarningLine[] }, x: number, y: number): number {
  let c = Math.min(x - CLAMP, y - CLAMP, ARENA.w - CLAMP - x, ARENA.h - CLAMP - y);
  for (const b of st.bullets) c = Math.min(c, Math.hypot(b.x - x, b.y - y) - (b.r + PR));
  for (const l of st.blades) {
    if (l.fired) continue;
    const half = l.width / 2 + 6;
    let d: number;
    if (l.orientation === 'h') d = Math.abs(y - l.pos) - half;
    else if (l.orientation === 'v') d = Math.abs(x - l.pos) - half;
    else if (l.orientation === 'd1') d = Math.abs(y - x) / Math.SQRT2 - half;
    else d = Math.abs(x + y - ARENA.w) / Math.SQRT2 - half;
    c = Math.min(c, d);
  }
  return c;
}

function cloneChronoWorld(bullets: Bullet[], blades: WarningLine[]): { bullets: Bullet[]; blades: WarningLine[] } {
  return {
    bullets: bullets.map((b) => ({ ...b })),
    blades: blades.map((l) => ({ ...l })),
  };
}

function stepChronoWorld(world: { bullets: Bullet[]; blades: WarningLine[] }, px: number, py: number): { struckHalf: number | null } {
  let struckHalf: number | null = null;
  for (const l of world.blades) {
    l.timer -= 1;
    if (l.timer <= 0 && !l.fired) { l.fired = true; struckHalf = l.width / 2 + 6; }
  }
  world.blades = world.blades.filter((l) => !l.fired);
  stepBullets(world.bullets, px, py);
  world.bullets = world.bullets.filter((b) => !offscreen(b));
  return { struckHalf };
}

function simulateChrono(spec: ChronoSpec, policy: Policy): {
  metrics: Pick<StageMetrics, 'warnPct' | 'activePct' | 'combinedPct' | 'longestGap' | 'waveCount' | 'peakGroups' | 'peakProjectiles' | 'totalProjectiles' | 'fixedSafePct' | 'minCorridorPx'>;
  policy: PolicyResult;
} {
  const rand = mulberry32(spec.seed);
  const origRandom = Math.random;
  Math.random = rand;
  try {
    const isRampage = spec.kind === 'rampage';
    const kind: AttackKind = isRampage ? 'rampage' : (spec.kind as AttackKind);
    const bullets: Bullet[] = [];
    const blades: WarningLine[] = [];
    const waves: Array<{ alive: boolean; bullets: Set<Bullet> }> = [];
    let tick = 0;
    let attackTimer = spec.duration;
    let waveCount = 0; let totalProjectiles = 0;
    let warnFrames = 0; let activeFrames = 0; let combinedFrames = 0;
    let gap = 0; let longestGap = 0;
    let peakGroups = 0; let peakProjectiles = 0;
    // 프레임별 위험 스냅샷(정지 스폰 기준 플레이어로 호밍 궤적 계산 — 코리더/고정 안전지대 근사)
    const snapshots: Array<{ bullets: Bullet[]; blades: WarningLine[] }> = [];
    const cleanupWorld = { bullets, blades };
    let hp = 5; let invuln = 0;
    let px = policy === 'stop' ? CHRONO_SPAWN.x : CHRONO_SPAWN.x;
    let py = CHRONO_SPAWN.y;
    let patrolDir = 1;
    let hpLost = 0; let firstHitFrame: number | null = null; let dmgSources = 0;
    const clock = { bullets, blades };
    for (let frame = 1; frame <= spec.duration; frame += 1) {
      tick += 1;
      attackTimer -= 1;
      const rampElapsed = tick - 120;
      let shouldSpawn = true;
      if (isRampage) shouldSpawn = rampElapsed >= 0;
      if (shouldSpawn && tick % spec.interval === 1) {
        const progress = isRampage ? Math.max(0, rampElapsed / 1320) : 1 - attackTimer / Math.max(1, spec.duration);
        const spawned = spawnAttack(kind, tick, 240, 120, px, py, spec.intensityStage, progress, spec.difficulty, spec.combo);
        const rec = { alive: true, bullets: new Set<Bullet>() };
        for (const b of spawned.bullets) rec.bullets.add(b);
        bullets.push(...spawned.bullets);
        blades.push(...spawned.blades);
        waves.push(rec);
        waveCount += 1;
        totalProjectiles += spawned.bullets.length + spawned.blades.length;
      }
      // 이동 정책
      if (policy === 'patrol') {
        px = clampX(px + patrolDir * SPEED);
        if (px >= 420) patrolDir = -1;
        if (px <= 60) patrolDir = 1;
      } else if (policy === 'reactive12' || policy === 'reactive24') {
        const horizon = policy === 'reactive12' ? 12 : 24;
        let bestScore = -Infinity; let bestX = px; let bestY = py;
        for (const [dx, dy] of DIRS) {
          const nx = clampX(px + dx * SPEED); const ny = clampY(py + dy * SPEED);
          const w = cloneChronoWorld(bullets, blades);
          let minC = chronoClearanceAt(w, nx, ny);
          let tx = nx; let ty = ny;
          for (let k = 0; k < horizon && minC > -0.5; k += 1) {
            stepChronoWorld(w, tx, ty);
            // 근시 휴리스틱: 현재 위치 고정으로 위험 전진만 반영
            const c = chronoClearanceAt(w, nx, ny);
            if (c < minC) minC = c;
            if (minC <= -6) break;
          }
          const score = minC;
          if (score > bestScore) { bestScore = score; bestX = nx; bestY = ny; }
        }
        px = bestX; py = bestY;
      }
      // 판정: 블레이드 타격
      let struckThisFrame = false;
      for (const l of blades) {
        l.timer -= 1;
        if (l.timer <= 0 && !l.fired) {
          l.fired = true; struckThisFrame = true;
          const half = l.width / 2 + 6;
          let inBand = false;
          if (l.orientation === 'h') inBand = Math.abs(py - l.pos) < half;
          else if (l.orientation === 'v') inBand = Math.abs(px - l.pos) < half;
          else if (l.orientation === 'd1') inBand = Math.abs(py - px) / Math.SQRT2 < half;
          else inBand = Math.abs(px + py - ARENA.w) / Math.SQRT2 < half;
          if (inBand && invuln <= 0) { hp = Math.max(0, hp - 2); hpLost += 2; dmgSources += 1; invuln = 90; if (firstHitFrame === null) firstHitFrame = frame; }
        }
      }
      blades.splice(0, blades.length, ...blades.filter((l) => !l.fired));
      stepBullets(bullets, px, py);
      for (let i = bullets.length - 1; i >= 0; i -= 1) {
        const b = bullets[i];
        if (offscreen(b)) { bullets.splice(i, 1); continue; }
        if (hitsPlayer(b, px, py, PR)) {
          if (invuln <= 0) {
            const dmg = b.kind === 'heavy' ? 2 : 1;
            hp = Math.max(0, hp - dmg); hpLost += dmg; dmgSources += 1; invuln = 90;
            if (firstHitFrame === null) firstHitFrame = frame;
          }
          bullets.splice(i, 1);
        }
      }
      // 웨이브 생존 갱신
      let groups = 0;
      for (const w of waves) {
        if (!w.alive) continue;
        let any = false;
        for (const b of w.bullets) if (bullets.includes(b)) { any = true; break; }
        if (!any) w.alive = false; else groups += 1;
      }
      const warnNow = blades.length > 0; // 미타격 블레이드 = 예고
      const activeNow = bullets.length > 0 || struckThisFrame;
      if (warnNow) warnFrames += 1;
      if (activeNow) activeFrames += 1;
      if (warnNow || activeNow) { combinedFrames += 1; gap = 0; } else { gap += 1; longestGap = Math.max(longestGap, gap); }
      peakGroups = Math.max(peakGroups, groups + (struckThisFrame ? 1 : 0));
      peakProjectiles = Math.max(peakProjectiles, bullets.length + blades.length);
      snapshots.push({ bullets: bullets.map((b) => ({ ...b })), blades: blades.map((l) => ({ ...l })) });
      if (invuln > 0) invuln -= 1;
      void clock; void cleanupWorld; void hp;
    }
    // 고정 안전지대(16px 격자)·최소 최대 빈 원 (8px 격자, 4f 간격 표본)
    const cellCenters: Array<[number, number]> = [];
    for (let gy = 20; gy <= 460; gy += 16) for (let gx = 20; gx <= 460; gx += 16) cellCenters.push([gx, gy]);
    const safe = new Uint8Array(cellCenters.length).fill(1);
    let minWidest = Infinity;
    for (let t = 0; t < snapshots.length; t += 4) {
      const snap = snapshots[t];
      if (snap.bullets.length === 0 && snap.blades.length === 0) continue;
      let widest = 0;
      for (let i = 0; i < cellCenters.length; i += 1) {
        const [x, y] = cellCenters[i];
        const c = chronoClearanceAt(snap, x, y);
        if (c < 0) safe[i] = 0;
        if (c * 2 > widest) widest = c * 2;
      }
      if (widest < minWidest) minWidest = widest;
    }
    const fixedSafePct = +((safe.reduce((a, b) => a + b, 0) / safe.length) * 100).toFixed(1);
    const window = spec.duration;
    return {
      metrics: {
        warnPct: +((warnFrames / window) * 100).toFixed(1),
        activePct: +((activeFrames / window) * 100).toFixed(1),
        combinedPct: +((combinedFrames / window) * 100).toFixed(1),
        longestGap,
        waveCount,
        peakGroups,
        peakProjectiles,
        totalProjectiles,
        fixedSafePct,
        minCorridorPx: Number.isFinite(minWidest) ? +minWidest.toFixed(0) : 0,
      },
      policy: { hpLost, survived: hpLost < 5, firstHitFrame, dmgSources },
    };
  } finally {
    Math.random = origRandom;
  }
}

// ── Mirror 시뮬레이터 ────────────────────────────────────────────────────────
function mirrorClearanceAt(program: MirrorProgram, t: number, x: number, y: number): number {
  let c = Math.min(x - CLAMP, y - CLAMP, ARENA.w - CLAMP - x, ARENA.h - CLAMP - y);
  for (const u of program.units) {
    // 활성 판정이 없어도 다가올 예고는 위험이 아님 — 실제 판정만 회피 대상
    const dist = mirrorUnitFrameDistance(u, t, x, y, PR);
    if (dist < c) c = dist;
  }
  return c;
}

function simulateMirror(program: MirrorProgram, policy: Policy): {
  metrics: Pick<StageMetrics, 'warnPct' | 'activePct' | 'combinedPct' | 'longestGap' | 'waveCount' | 'peakGroups' | 'peakProjectiles' | 'totalProjectiles' | 'fixedSafePct' | 'minCorridorPx'>;
  policy: PolicyResult;
} {
  let px = MIRROR_SPAWN.x; let py = MIRROR_SPAWN.y;
  let patrolDir = 1;
  let hp = 5; let invuln = 0; let hpLost = 0; let firstHitFrame: number | null = null; let dmgSources = 0;
  let warnFrames = 0; let activeFrames = 0; let combinedFrames = 0; let gap = 0; let longestGap = 0;
  let peakGroups = 0; let peakProjectiles = 0;
  let totalProjectiles = 0;
  const unitWeight = (u: MirrorProgram['units'][number]): number => {
    if (u.hit.kind === 'ring') return u.hit.waves.reduce((s, w) => s + w.count, 0);
    if (u.hit.kind === 'slashes') return u.hit.bars.length;
    return 1;
  };
  for (const u of program.units) totalProjectiles += unitWeight(u);
  const waveCount = program.units.reduce((sum, u) => sum + (u.hit.kind === 'ring' ? u.hit.waves.length : 1), 0);
  for (let frame = 0; frame < program.window; frame += 1) {
    if (policy === 'patrol') {
      px = clampX(px + patrolDir * SPEED);
      if (px >= 420) patrolDir = -1;
      if (px <= 60) patrolDir = 1;
    } else if (policy === 'reactive12' || policy === 'reactive24') {
      const horizon = policy === 'reactive12' ? 12 : 24;
      let bestScore = -Infinity; let bestX = px; let bestY = py;
      for (const [dx, dy] of DIRS) {
        const nx = clampX(px + dx * SPEED); const ny = clampY(py + dy * SPEED);
        let minC = Infinity;
        for (let k = 0; k < horizon; k += 1) {
          const t = frame + k;
          if (t >= program.window) break;
          const c = mirrorClearanceAt(program, t, nx, ny);
          if (c < minC) minC = c;
          if (minC <= -6) break;
        }
        if (minC === Infinity) minC = 0;
        if (minC > bestScore) { bestScore = minC; bestX = nx; bestY = ny; }
      }
      px = bestX; py = bestY;
    }
    const hit = mirrorHitTest(program, frame, px, py, PR);
    if (hit.damage > 0 && invuln <= 0) {
      hpLost += hit.damage; dmgSources += 1; invuln = 90; if (firstHitFrame === null) firstHitFrame = frame;
    }
    let warnNow = false;
    for (const u of program.units) if (mirrorWarningAlive(u, frame)) { warnNow = true; break; }
    const activeNow = mirrorConcurrentAttacks(program, frame) > 0;
    let projectiles = 0;
    for (const u of program.units) {
      if (u.hit.kind === 'ring') {
        for (const a of u.activations) if (frame >= a.start && frame < a.start + a.frames) projectiles += mirrorRingBullets(u.hit, frame, a.start).length;
      } else {
        for (const a of u.activations) if (frame >= a.start && frame < a.start + a.frames) projectiles += unitWeight(u);
      }
    }
    if (warnNow) warnFrames += 1;
    if (activeNow) activeFrames += 1;
    if (warnNow || activeNow) { combinedFrames += 1; gap = 0; } else { gap += 1; longestGap = Math.max(longestGap, gap); }
    peakGroups = Math.max(peakGroups, mirrorConcurrentAttacks(program, frame));
    peakProjectiles = Math.max(peakProjectiles, projectiles);
    if (invuln > 0) invuln -= 1;
  }
  // 고정 안전지대·최소 최대 빈 원
  const cellCenters: Array<[number, number]> = [];
  for (let gy = 20; gy <= 460; gy += 16) for (let gx = 20; gx <= 460; gx += 16) cellCenters.push([gx, gy]);
  const safe = new Uint8Array(cellCenters.length).fill(1);
  let minWidest = Infinity;
  for (let t = 0; t < program.window; t += 4) {
    if (mirrorConcurrentAttacks(program, t) === 0) continue;
    let widest = 0;
    for (let i = 0; i < cellCenters.length; i += 1) {
      const [x, y] = cellCenters[i];
      const c = mirrorClearanceAt(program, t, x, y);
      if (c < 0) safe[i] = 0;
      if (c * 2 > widest) widest = c * 2;
    }
    if (widest < minWidest) minWidest = widest;
  }
  const fixedSafePct = +((safe.reduce((a, b) => a + b, 0) / safe.length) * 100).toFixed(1);
  const window = program.window;
  return {
    metrics: {
      warnPct: +((warnFrames / window) * 100).toFixed(1),
      activePct: +((activeFrames / window) * 100).toFixed(1),
      combinedPct: +((combinedFrames / window) * 100).toFixed(1),
      longestGap,
      waveCount,
      peakGroups,
      peakProjectiles,
      totalProjectiles,
      fixedSafePct,
      minCorridorPx: Number.isFinite(minWidest) ? +minWidest.toFixed(0) : 0,
    },
    policy: { hpLost, survived: hpLost < 5, firstHitFrame, dmgSources },
  };
}

function measureMirrorProgram(key: string, program: MirrorProgram): StageMetrics {
  const base = simulateMirror(program, 'stop').metrics;
  const policies = {} as Record<Policy, PolicyResult>;
  const window = program.window;
  void window;
  for (const pol of ['stop', 'patrol', 'reactive12', 'reactive24'] as Policy[]) {
    policies[pol] = simulateMirror(program, pol).policy;
  }
  return { key, window: program.window, ...base, policies };
}

function measureChronoStage(key: string): void { void key; }
void measureChronoStage;

// ── 실행 ────────────────────────────────────────────────────────────────────
const report: Record<string, unknown> = { generatedAt: new Date().toISOString(), updateRateHz: 60, chrono: {}, mirror: {}, endless: {}, rampage: {} };

function chronoKinds(difficulty: Difficulty, stage: number): AttackKind[] {
  if (difficulty === 'impossible') return ['mixed'];
  const pool: AttackKind[] = stage >= 2 ? ['hands', 'radial', 'hourglass', 'blades'] : ['hands', 'radial', 'hourglass'];
  const canMix = difficulty === 'hard' ? stage >= 3 : difficulty === 'normal' ? stage >= 4 : false;
  if (canMix) pool.push('mixed');
  return pool;
}

const DIFFS: Difficulty[] = ['easy', 'normal', 'hard', 'impossible'];
const STAGES: Array<1 | 2 | 3 | 4> = [1, 2, 3, 4];

function summarizeTail(results: Array<ReturnType<typeof simulateChrono>>, duration: number): Omit<StageMetrics, 'key' | 'policies'> {
  const n = results.length;
  const avg = (f: (m: (typeof results)[number]['metrics']) => number) => +(results.reduce((s, r) => s + f(r.metrics), 0) / n).toFixed(1);
  return {
    window: duration,
    warnPct: avg((m) => m.warnPct), activePct: avg((m) => m.activePct), combinedPct: avg((m) => m.combinedPct),
    longestGap: Math.round(avg((m) => m.longestGap)), waveCount: avg((m) => m.waveCount), peakGroups: Math.round(avg((m) => m.peakGroups)),
    peakProjectiles: Math.round(avg((m) => m.peakProjectiles)), totalProjectiles: Math.round(avg((m) => m.totalProjectiles)),
    fixedSafePct: avg((m) => m.fixedSafePct), minCorridorPx: Math.round(avg((m) => m.minCorridorPx)),
  };
}

for (const difficulty of DIFFS) {
  report.chrono[difficulty] = {};
  report.mirror[difficulty] = {};
  for (const stage of STAGES) {
    const duration = difficulty === 'impossible' ? 540 : 450;
    // Chrono: 허용 공격 종류별 1시드씩 평균
    const kinds = chronoKinds(difficulty, stage);
    const runs = kinds.map((kind, i) => simulateChrono({
      key: `${difficulty}-${stage}-${kind}`, difficulty, stage, kind, duration,
      interval: chronoInterval(difficulty, stage), intensityStage: stage, seed: 1000 + stage * 37 + i * 11,
    }, 'stop'));
    const chronoPol: Record<Policy, { avgHpLost: number; survivedPct: number }> = {} as Record<Policy, { avgHpLost: number; survivedPct: number }>;
    for (const pol of ['stop', 'patrol', 'reactive12', 'reactive24'] as Policy[]) {
      const polRuns = pol === 'stop' ? runs : kinds.map((kind, i) => simulateChrono({
        key: `${difficulty}-${stage}-${kind}`, difficulty, stage, kind, duration,
        interval: chronoInterval(difficulty, stage), intensityStage: stage, seed: 1000 + stage * 37 + i * 11,
      }, pol));
      chronoPol[pol] = {
        avgHpLost: +(polRuns.reduce((s, r) => s + r.policy.hpLost, 0) / polRuns.length).toFixed(1),
        survivedPct: +((polRuns.filter((r) => r.policy.survived).length / polRuns.length) * 100).toFixed(0),
      };
    }
    report.chronoPolicies ||= {};
    (report.chronoPolicies as Record<string, unknown>)[`${difficulty}-${stage}`] = chronoPol;
    (report.chrono[difficulty] as Record<string, unknown>)[String(stage)] = summarizeTail(runs, duration);
    // Mirror: 단일 프로그램, 정책 4종
    const program = mirrorProgram(difficulty, stage, MIRROR_SPAWN, 1);
    (report.mirror[difficulty] as Record<string, unknown>)[String(stage)] = measureMirrorProgram(`${difficulty}-${stage}`, program);
    console.log(`· ${difficulty}-${stage} chrono=${JSON.stringify((report.chrono[difficulty] as Record<string, Record<string, number>>)[String(stage)])}`);
    console.log(`  mirror=${JSON.stringify({ ...(report.mirror[difficulty] as Record<string, StageMetrics>)[String(stage)], policies: undefined })}`);
  }
}

// 폭주 비교(불가능 최종): Chrono 120+1320 / Mirror 120+1320 (동일 1440 창)
{
  const chronoRun = simulateChrono({ key: 'rampage', difficulty: 'impossible', stage: 4, kind: 'rampage', duration: 1440, interval: 105, intensityStage: 4, seed: 77 }, 'stop');
  const chronoAll = (['stop', 'patrol', 'reactive12', 'reactive24'] as Policy[]).map((pol) => ({ pol, ...simulateChrono({ key: 'rampage', difficulty: 'impossible', stage: 4, kind: 'rampage', duration: 1440, interval: 105, intensityStage: 4, seed: 77 }, pol) }));
  const mirrorProgramR = mirrorRampageProgram(MIRROR_SPAWN);
  const mirrorMetrics = measureMirrorProgram('rampage', mirrorProgramR);
  report.rampage = {
    chrono: {
      window: 1440,
      note: '120f 예열 + 1320f 본체(완전 동일 창)',
      ...chronoRun.metrics,
      policies: Object.fromEntries(chronoAll.map((r) => [r.pol, r.policy])),
    },
    mirror: {
      ...mirrorMetrics,
      note: '120f 예열 + 1320f 본체',
    },
  };
  console.log('· rampage', JSON.stringify({ chrono: { activePct: chronoRun.metrics.activePct, waves: chronoRun.metrics.waveCount, peakGroups: chronoRun.metrics.peakGroups, peakProj: chronoRun.metrics.peakProjectiles }, mirror: { activePct: mirrorMetrics.activePct, waves: mirrorMetrics.waveCount, peakGroups: mirrorMetrics.peakGroups, peakProj: mirrorMetrics.peakProjectiles } }));
}

// 무한 대표 구간: 600f당 정규화(시간·공격 창 누적 생존 프레임 기준 병행)
{
  const chronoCycles = [1, 4, 8, 12, 13];
  const mirrorCycles = [1, 3, 5, 8, 10, 12, 13, 20];
  const chronoEndless: Record<string, unknown> = {};
  for (const cycle of chronoCycles) {
    const row = chronoCycleRow(cycle);
    let totalFrames = 0; let activeFrames = 0; let warnFrames = 0; let waves = 0; let peakProj = 0;
    for (let si = 0; si < 4; si += 1) {
      const st = row.stages[si];
      const kindForRun: AttackKind = st.combo.length > 1 ? 'mixed' : st.combo[0];
      const res = simulateChrono({ key: `endless-c${cycle}-s${si + 1}`, difficulty: 'impossible', stage: si + 1, kind: kindForRun, duration: st.duration, interval: st.waveInterval, intensityStage: st.intensity, seed: 5000 + cycle * 101 + si * 13, combo: kindForRun === 'mixed' ? st.combo : undefined }, 'stop');
      totalFrames += st.duration;
      activeFrames += Math.round((res.metrics.activePct / 100) * st.duration);
      warnFrames += Math.round((res.metrics.warnPct / 100) * st.duration);
      waves += res.metrics.waveCount;
      peakProj = Math.max(peakProj, res.metrics.peakProjectiles);
    }
    chronoEndless[String(cycle)] = {
      totalFrames,
      activePct: +((activeFrames / totalFrames) * 100).toFixed(1),
      warnPct: +((warnFrames / totalFrames) * 100).toFixed(1),
      wavesPer600f: +((waves / totalFrames) * 600).toFixed(1),
      peakProjectiles: peakProj,
      comboNote: row.stages.map((s) => s.combo.join('+')).join(' / '),
    };
  }
  const mirrorEndless: Record<string, unknown> = {};
  for (const cycle of mirrorCycles) {
    const program = mirrorEndlessProgram(cycle, MIRROR_SPAWN);
    const m = measureMirrorProgram(`endless-${cycle}`, program);
    mirrorEndless[String(cycle)] = { ...m, wavesPer600f: m.waveCount };
  }
  report.endless = { chrono: chronoEndless, mirror: mirrorEndless };
  console.log('· endless chrono', JSON.stringify(chronoEndless));
  console.log('· endless mirror', JSON.stringify(Object.fromEntries(Object.entries(mirrorEndless).map(([k, v]) => [k, { active: (v as StageMetrics).activePct, waves: (v as StageMetrics).waveCount, peakGroups: (v as StageMetrics).peakGroups, peakProj: (v as StageMetrics).peakProjectiles, stopDmg: (v as StageMetrics).policies.stop.hpLost, reactDmg: (v as StageMetrics).policies.reactive12.hpLost }]))));
}

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(report, null, 2));
console.log(`saved ${OUT}`);
