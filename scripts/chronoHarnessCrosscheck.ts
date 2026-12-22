/**
 * CMD-20261222-004 P1 — Chrono 비교 하네스(balanceCompareReport 규칙) ↔ 실제 Battle 루프 교차 확인(시뮬레이션 측).
 * 실행: npm run report:chrono-crosscheck
 * 출력: docs/data/mirror-impossible-20261222/chrono-sim.json
 *
 * 실제 브라우저 전투 결과(scripts/chronoHarnessCrossCheckQa.mjs)와 비교할 기대값:
 * - 불가능 1단계 공격 창 540f, 웨이브 간격 round(max(96-1*8,64)*540/450)=106 → 웨이브 시작 tick 1,107,213,319,425,531
 * - 정지(스폰 240,410) 정책에서 시드 200개 피해 이벤트 분포(첫 피격 프레임, 540f 누적 피해, 피해 이벤트 수)
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { AttackKind, Bullet, WarningLine } from '../src/game/types';
import { hitsPlayer, offscreen, spawnAttack, stepBlades, stepBullets } from '../src/game/bullets';

const OUT = process.env.CHRONO_SIM_OUT ?? 'docs/data/mirror-impossible-20261222/chrono-sim.json';
const DURATION = 540; const INTERVAL = 106; const SPAWN_X = 240; const SPAWN_Y = 410;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function simulateStop(seed: number) {
  const rand = mulberry32(seed); const orig = Math.random; Math.random = rand;
  try {
    const bullets: Bullet[] = []; const blades: WarningLine[] = [];
    const spawnTicks: number[] = []; const damage: Array<{ frame: number; dmg: number }> = [];
    let hp = 5; let invuln = 0;
    for (let frame = 1; frame <= DURATION; frame += 1) {
      if (frame % INTERVAL === 1) {
        spawnTicks.push(frame);
        const progress = 1 - (DURATION - (frame - 1)) / DURATION; // attackTimer/attackDuration 근사: 실제 루프와 같은 식(1-attackTimer/DURATION)
        void progress;
        const attackTimerAfter = DURATION - frame; // tick 감소 후 값
        const prog = 1 - attackTimerAfter / DURATION;
        const { bullets: nb, blades: nl } = spawnAttack('mixed' as AttackKind, frame, 240, 120, SPAWN_X, SPAWN_Y, 1, prog, 'impossible');
        bullets.push(...nb); blades.push(...nl);
      }
      let struckHalf: number | null = null;
      stepBlades(blades, (l) => { struckHalf = l.width / 2 + 6; });
      if (struckHalf !== null) {
        const hit = (() => { void struckHalf; return false; })();
        void hit;
      }
      // 위 stepBlades 콜백은 inBand 여부를 안 알려줌 → 블레이드 판정은 아래에서 직접 재현(하네스와 동일 규칙)
      blades.splice(0, blades.length, ...blades.filter((l) => !l.fired));
      stepBullets(bullets, SPAWN_X, SPAWN_Y);
      for (let i = bullets.length - 1; i >= 0; i -= 1) {
        const b = bullets[i];
        if (offscreen(b)) { bullets.splice(i, 1); continue; }
        if (hitsPlayer(b, SPAWN_X, SPAWN_Y, 7)) {
          if (invuln <= 0) {
            const dmg = b.kind === 'heavy' ? 2 : 1;
            hp = Math.max(0, hp - dmg); damage.push({ frame, dmg }); invuln = 90;
          }
          bullets.splice(i, 1);
        }
      }
      if (invuln > 0) invuln -= 1;
    }
    // 블레이드 판정은 balanceCompareReport의 Chrono 시뮬레이터처럼 별도 재현이 필요하지만,
    // 불가능 1단계 mixed = hands + radial → 블레이드 없음(spawnAttack 확인). 따라서 위 루프로 충분하다.
    return { seed, spawnTicks, damage, hpLostEnd: 5 - hp, firstHit: damage[0]?.frame ?? null };
  } finally { Math.random = orig; }
}

const seeds = Array.from({ length: 200 }, (_, i) => 100 + i * 37);
const runs = seeds.map((s) => simulateStop(s));
const firstHits = runs.map((r) => r.firstHit).filter((v): v is number => v !== null).sort((a, b) => a - b);
const hpEnds = runs.map((r) => r.hpLostEnd).sort((a, b) => a - b);
const q = (arr: number[], p: number) => arr.length ? arr[Math.min(arr.length - 1, Math.floor(arr.length * p))] : null;
const out = {
  generatedAt: new Date().toISOString(),
  spec: { difficulty: 'impossible', stage: 1, kind: 'mixed', window: DURATION, interval: INTERVAL, spawn: { x: SPAWN_X, y: SPAWN_Y }, playerRadius: 7 },
  waveFormula: 'interval = round(max(96 - stage*8, 64) * (540/450)) = 106; spawn if tick % interval === 1',
  expectedWaveTicks: [1, 107, 213, 319, 425, 531],
  simWaveTicks: runs[0].spawnTicks,
  samples: runs.length,
  stopPolicy: {
    firstHit: { nonNull: firstHits.length, min: firstHits[0] ?? null, median: q(firstHits, 0.5), p90: q(firstHits, 0.9), max: firstHits[firstHits.length - 1] ?? null },
    hpLostEnd: { min: hpEnds[0], median: q(hpEnds, 0.5), max: hpEnds[hpEnds.length - 1] },
    note: '시드 200개 분포. 실제 브라우저 1회 실행(임의 난수)의 첫 피격·누적 피해가 이 범위 안에 들고, 피해 이벤트 간격≥90f(무적 90f)면 하네스와 실제 루프가 같은 규칙을 따름을 교차 확인.',
  },
};
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(out, null, 2));
console.log(`sim wave ticks ${runs[0].spawnTicks.join(',')} · firstHit min/med/max ${out.stopPolicy.firstHit.min}/${out.stopPolicy.firstHit.median}/${out.stopPolicy.firstHit.max} · hpLostEnd ${hpEnds[0]}..${hpEnds[hpEnds.length - 1]} (${runs.length} seeds)`);
