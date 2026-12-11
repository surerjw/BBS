import type { Bullet, WarningLine, Particle, FloatText, AttackKind, Difficulty } from './types';
import { ARENA, stageSpeed, difficultySpeed } from './types';

const TAU = Math.PI * 2;
const rand = (a: number, b: number) => a + Math.random() * (b - a);

export function spawnAttack(
  kind: AttackKind,
  tick: number,
  bossX: number,
  bossY: number,
  playerX: number,
  playerY: number,
  stage: number,
  progress = 0.5,
  difficulty: Difficulty = 'normal',
  /** 크로노 무한모드 사이클 표가 지정한 명시 조합. `mixed`에서만 쓰이며, 없으면 기존 조합을 유지한다. */
  combo?: AttackKind[],
): { bullets: Bullet[]; blades: WarningLine[] } {
  const sp = stageSpeed(stage) * difficultySpeed(difficulty);
  const bullets: Bullet[] = [];
  const blades: WarningLine[] = [];

  switch (kind) {
    case 'hands': {
      // Clock-hand bullets stream in from both sides.
      const n = difficulty === 'hard' ? (stage >= 4 ? 10 : 5 + stage) : (difficulty === 'easy' ? 2 : difficulty === 'normal' ? 3 : 4) + stage;
      for (let i = 0; i < n; i++) {
        const fromLeft = i % 2 === 0;
        const y = rand(40, ARENA.h - 40);
        const speed = rand(1.9, 2.6) * sp;
        bullets.push({
          x: fromLeft ? -20 : ARENA.w + 20,
          y,
          vx: fromLeft ? speed : -speed,
          vy: Math.sin(tick * 0.05 + i) * 1.2 * sp,
          r: 8,
          kind: 'hand',
          hue: '#fbbf24',
        });
      }

      // Impossible difficulty adds a readable crossing pair.
      // The slope alternates on each wave, changing the safe route.
      const addCrossing = difficulty === 'impossible' || (difficulty === 'hard' && stage >= 3) || (difficulty === 'normal' && stage >= 4);
      if (addCrossing) {
        const slope = Math.floor(tick / 80) % 2 === 0 ? 1 : -1;
        const diagonalSpeed = 2.05 * sp;
        const diagonalDrift = 1.15 * sp;
        bullets.push(
          {
            x: -20,
            y: slope > 0 ? 125 : ARENA.h - 125,
            vx: diagonalSpeed,
            vy: slope * diagonalDrift,
            r: 8,
            kind: 'hand',
            hue: '#fbbf24',
          },
          {
            x: ARENA.w + 20,
            y: slope > 0 ? ARENA.h - 125 : 125,
            vx: -diagonalSpeed,
            vy: -slope * diagonalDrift,
            r: 8,
            kind: 'hand',
            hue: '#fbbf24',
          },
        );
      }
      break;
    }
    case 'radial': {
      // Radial attack grows from a single ring into layered patterns.
      // Hard/impossible stages add a rotating multi-ring spiral:
      // the red middle ring rotates opposite to the cyan inner/outer rings.
      const count = difficulty === 'impossible' ? 8 + stage : (difficulty === 'easy' ? 5 + stage : difficulty === 'normal' ? 7 + stage : 6 + stage);
      if (difficulty === 'impossible' || (difficulty === 'hard' && stage >= 3)) {
        const ringCount = stage >= 4 ? 3 : 2;
        const ringSpeeds = [1.55, 1.2, 0.92, 1.32];
        const rotations = [0.035, -0.03, 0.02, -0.045];
        const colors = ['#67e8f9', '#f87171', '#67e8f9', '#fbbf24'];
        for (let ring = 0; ring < ringCount; ring++) {
          const offset = ring * (TAU / (count * ringCount)) + tick * rotations[ring];
          for (let i = 0; i < count; i++) {
            const a = (i / count) * TAU + offset;
            const speed = ringSpeeds[ring] * sp;
            bullets.push({
              x: bossX,
              y: bossY,
              vx: Math.cos(a) * speed,
              vy: Math.sin(a) * speed,
              r: ring === 1 ? 8 : 7,
              kind: 'gear',
              hue: colors[ring],
              // Radial bullets are never homing; they follow their launch vector.
              homing: 0,
            });
          }
        }
      } else {
        const rings = difficulty === 'easy' ? (stage >= 3 ? 2 : 1) : difficulty === 'normal' ? (stage >= 4 ? 3 : stage >= 2 ? 2 : 1) : (stage >= 3 ? 3 : stage >= 2 ? 2 : 1);
        for (let ring = 0; ring < rings; ring++) {
          const offset = ring * (TAU / (count * 2)) + tick * 0.03;
          for (let i = 0; i < count; i++) {
            const a = (i / count) * TAU + offset;
            const speed = (ring === 0 ? 1.7 : 1.25) * sp;
            bullets.push({
              x: bossX,
              y: bossY,
              vx: Math.cos(a) * speed,
              vy: Math.sin(a) * speed,
              r: 7,
              kind: 'gear',
              hue: '#67e8f9',
            });
          }
        }
      }
      break;
    }
    case 'hourglass': {
      // Impossible hourglass waves start at the top and bounce between
      // the arena's upper/lower edges so the return path remains visible.
      const fromTop = difficulty === 'impossible' ? true : progress < 0.5;
      const n = difficulty === 'impossible'
        ? (stage >= 4 ? 5 : stage >= 3 ? 4 : 3 + stage)
        : difficulty === 'easy' ? 1 + stage
        : difficulty === 'normal' ? 2 + stage
        : 3 + stage;
      for (let i = 0; i < n; i++) {
        const x = difficulty === 'impossible' ? rand(70, ARENA.w - 70) : rand(40, ARENA.w - 40);
        const speed = (difficulty === 'impossible' ? 1.85 : 1.8) * sp;
        bullets.push({
          x,
          y: fromTop ? -20 : ARENA.h + 20,
          vx: difficulty === 'impossible' ? rand(-0.15, 0.15) * sp : rand(-1, 1) * sp * 0.6,
          vy: fromTop ? speed : -speed,
          r: 9,
          kind: 'sand',
          hue: '#a78bfa',
          // In impossible stage 3+, grains make a full down-up-down journey.
          // Earlier impossible stages reverse once at the arena boundary.
          bounces: difficulty === 'impossible' ? (stage >= 3 ? 2 : 1) : 1,
          homing: 0,
          reverseAfter: undefined,
        });
      }
      break;
    }
    case 'blades': {
      if (difficulty === 'impossible' && stage >= 3) {
        // Stage 3 keeps regular horizontal/vertical lasers running, with diagonals
        // inserted between waves. Stage 4 tightens the cadence and density.
        const wavePeriod = stage >= 4 ? 36 : 48;
        const wave = Math.floor((tick - 1) / wavePeriod);
        const regularLines: Array<{ orientation: 'h' | 'v'; pos: number }> = [
          { orientation: 'h', pos: rand(70, ARENA.h - 70) },
          { orientation: 'v', pos: rand(70, ARENA.w - 70) },
        ];
        if (stage >= 4 || wave % 2 === 1) {
          regularLines.push({
            orientation: Math.random() < 0.5 ? 'h' : 'v',
            pos: rand(70, ARENA.h - 70),
          });
        }
        regularLines.forEach((line, i) => {
          blades.push({
            orientation: line.orientation,
            pos: line.pos,
            width: 26,
            timer: 38 + i * 7 + Math.floor(rand(0, 8)),
            fired: false,
          });
        });

        // Add diagonal strikes among the regular lasers.
        if (stage >= 4 ? wave % 2 === 1 : wave % 3 === 1) {
          blades.push({
            orientation: Math.random() < 0.5 ? 'd1' : 'd2',
            pos: 0,
            width: 26,
            timer: 46 + Math.floor(rand(0, 10)),
            fired: false,
          });
        }
      } else if (difficulty === 'impossible') {
        // Earlier stages retain the telegraphed horizontal/vertical/diagonal
        // sequence; stage 3 uses the continuous mixed barrage above.
        if (tick % 210 === 1) {
          const sequence: Array<{ orientation: 'h' | 'v' | 'd1' | 'd2'; pos: number }> = [
            { orientation: 'h', pos: rand(100, ARENA.h - 100) },
            { orientation: 'v', pos: rand(100, ARENA.w - 100) },
            { orientation: Math.random() < 0.5 ? 'd1' : 'd2', pos: 0 },
          ];
          sequence.forEach((line, i) => {
            blades.push({
              orientation: line.orientation,
              pos: line.pos,
              width: 26,
              timer: 54 + i * 36,
              fired: false,
            });
          });
        }
      } else {
        // Preserve the original randomized warning-line attack on other difficulties.
        const n = difficulty === 'easy' ? Math.min(stage, 2) : Math.min(1 + stage, 3);
        for (let i = 0; i < n; i++) {
          const orientation: 'h' | 'v' = Math.random() < 0.5 ? 'h' : 'v';
          const pos =
            orientation === 'h' ? rand(80, ARENA.h - 80) : rand(80, ARENA.w - 80);
          blades.push({
            orientation,
            pos,
            width: 26,
            timer: Math.max(60 - stage * 8, 30),
            fired: false,
          });
        }
        const addDiagonal = (difficulty === 'hard' && stage >= 3) || (difficulty === 'normal' && stage >= 4);
        if (addDiagonal) {
          blades.push({
            orientation: Math.random() < 0.5 ? 'd1' : 'd2',
            pos: 0,
            width: 26,
            timer: Math.max(66 - stage * 8, 34),
            fired: false,
          });
        }
      }
      break;
    }
    case 'rampage': {
      // 2s warning, then 22s rampage. Final overlap lasts 4 seconds.
      // Schedule: 0-5s hands+radial, 5-10s hourglass, 10-18s blades,
      // 18-22s all patterns combined.
      const elapsed = tick - 120;
      const combo: AttackKind[] = elapsed < 0
        ? []
        : elapsed < 300
          ? ['hands', 'radial']
          : elapsed < 600
            ? ['hourglass']
            : elapsed < 1080
              ? ['blades']
              : ['hands', 'radial', 'hourglass', 'blades'];
      for (const component of combo) {
        const result = spawnAttack(
          component, tick, bossX, bossY, playerX, playerY,
          stage, progress, difficulty,
        );
        bullets.push(...result.bullets);
        blades.push(...result.blades);
      }
      break;
    }
    case 'mixed': {
      if (combo && combo.length > 0) {
        // 무한모드 사이클 표(CMD-20261211-008)가 지정한 조합을 그대로 동시 발사한다.
        for (const component of combo) {
          const result = spawnAttack(
            component, tick, bossX, bossY, playerX, playerY,
            stage, progress, difficulty,
          );
          bullets.push(...result.bullets);
          blades.push(...result.blades);
        }
        break;
      }
      if (difficulty === 'impossible') {
        // Regular impossible stages stay separate from the final rampage.
        const combo: AttackKind[] = stage <= 1
          ? ['hands', 'radial']
          : stage === 2
            ? ['hands', 'hourglass']
            : stage === 3
              ? ['radial', 'hourglass', 'blades']
              : ['hands', 'hourglass', 'blades'];

        for (const component of combo) {
          const result = spawnAttack(
            component, tick, bossX, bossY, playerX, playerY,
            stage, progress, difficulty,
          );
          bullets.push(...result.bullets);
          blades.push(...result.blades);
        }
      } else {
        // Keep the existing mixed attack behavior for other difficulties.
        const sub: AttackKind[] = ['hands', 'radial', 'hourglass'];
        const pick = sub[tick % sub.length];
        const res = spawnAttack(pick, tick, bossX, bossY, playerX, playerY, stage, progress, difficulty);
        bullets.push(...res.bullets);
        if (stage >= 3 && Math.floor(tick / 64) % 2 === 0) {
          const blade = spawnAttack('blades', tick, bossX, bossY, playerX, playerY, stage, progress, difficulty);
          blades.push(...blade.blades);
        }
        const a = Math.atan2(playerY - bossY, playerX - bossX);
        bullets.push({
          x: bossX,
          y: bossY,
          vx: Math.cos(a) * 2.8 * sp,
          vy: Math.sin(a) * 2.8 * sp,
          r: 10,
          kind: 'heavy',
          hue: '#f87171',
        });
      }
      break;
    }
  }

  return { bullets, blades };
}

export function stepBullets(bullets: Bullet[], playerX: number, playerY: number): void {
  for (const b of bullets) {
    if (typeof b.reverseAfter === 'number' && !b.reversed) {
      b.reverseAge = (b.reverseAge ?? 0) + 1;
      if (b.reverseAge >= b.reverseAfter) {
        b.vy *= -1;
        b.reversed = true;
        // Stop homing after the reversal so it doesn't cancel the pattern.
        b.homing = 0;
      }
    }
    if (b.homing) {
      // hourglass bullets curve toward the player at a limited turn rate
      const speed = Math.hypot(b.vx, b.vy);
      const cur = Math.atan2(b.vy, b.vx);
      const target = Math.atan2(playerY - b.y, playerX - b.x);
      let diff = target - cur;
      while (diff > Math.PI) diff -= TAU;
      while (diff < -Math.PI) diff += TAU;
      const turn = Math.max(Math.min(diff, b.homing), -b.homing);
      b.vx = Math.cos(cur + turn) * speed;
      b.vy = Math.sin(cur + turn) * speed;
    }
    if (typeof b.bounces === 'number') {
      // only flip when moving further offscreen, so bullets can enter the arena
      if ((b.x < b.r && b.vx < 0) || (b.x > ARENA.w - b.r && b.vx > 0)) {
        b.vx *= -1;
        b.bounces -= 1;
      }
      if ((b.y < b.r && b.vy < 0) || (b.y > ARENA.h - b.r && b.vy > 0)) {
        b.vy *= -1;
        b.bounces -= 1;
      }
    }
    b.x += b.vx;
    b.y += b.vy;
    if (b.life !== undefined) b.life -= 1;
  }
}

export function offscreen(b: Bullet): boolean {
  if (typeof b.bounces === 'number' && b.bounces > 0) return false;
  return (
    b.x < -60 || b.x > ARENA.w + 60 || b.y < -60 || b.y > ARENA.h + 60
  );
}

export function hitsPlayer(b: Bullet, px: number, py: number, pr: number): boolean {
  const dx = b.x - px;
  const dy = b.y - py;
  return dx * dx + dy * dy < (b.r + pr) * (b.r + pr);
}

export function stepBlades(blades: WarningLine[], onStrike: (l: WarningLine) => void): void {
  for (const l of blades) {
    l.timer -= 1;
    if (l.timer <= 0 && !l.fired) {
      l.fired = true;
      onStrike(l);
    }
  }
}

export function spawnBurst(
  x: number,
  y: number,
  color: string,
  count: number,
  out: Particle[],
): void {
  for (let i = 0; i < count; i++) {
    const a = rand(0, TAU);
    const s = rand(1, 4);
    out.push({
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      life: rand(20, 40),
      maxLife: 40,
      color,
      size: rand(2, 5),
    });
  }
}

export function stepParticles(particles: Particle[]): void {
  for (const p of particles) {
    p.x += p.vx;
    p.y += p.vy;
    p.vx *= 0.96;
    p.vy *= 0.96;
    p.life -= 1;
  }
}

export function stepFloats(floats: FloatText[]): void {
  for (const f of floats) {
    f.y -= 0.6;
    f.life -= 1;
  }
}
