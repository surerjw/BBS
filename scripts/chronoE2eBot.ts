/**
 * CMD-20261225-015 — 크로노 자동 회피 에이전트.
 *
 * 모델
 * - `reaction`: 새로 나타난 탄환·경고선을 **인식하기까지의 지연 프레임**(0/6/12/18/24/30f = 0~500ms).
 *   인식 전 탄환은 계획에서 제외하고, 인식 후에는 현재 탄환의 직선 이동만 예측한다(미래 스폰 예지 없음).
 * - `lookahead`: 빔 탐색. 각 후보는 (이동 전 좌표 vs 다음 프레임 탄환) 피격 판정을 먼저 받고 나서 이동한다
 *   (BossBattle.tsx 루프 순서와 동일). 점수는 지평선 전체의 최소 여유(px), 동률은 마지막 위치 여유.
 * - `greedy`: 지평선 1프레임.
 * - `idle`: 입력 없음(정지).
 * - 여유(margin) = 탄환 표면까지 거리 - (r + 7), 경고선은 발사 프레임의 띠(반폭 width/2+6=19px)와의 거리.
 */

import { ARENA, type Bullet, type WarningLine } from '../src/game/types';
import { stepBullets, offscreen } from '../src/game/bullets';
import type { ChronoSim } from './chronoE2eHarness';

export const PLAYER_R = 7;
export const CLAMP = 14;
export const BLADE_HALF = 19; // width 26 / 2 + 6

export interface BotCfg {
  kind: 'idle' | 'greedy' | 'lookahead';
  reaction: number;
  horizon: number;
  beam: number;
  cap: number;
  wallWeight: number;
}

export const BOT_LOOKAHEAD: BotCfg = { kind: 'lookahead', reaction: 0, horizon: 40, beam: 16, cap: 26, wallWeight: 0.6 };
export const BOT_GREEDY: BotCfg = { kind: 'greedy', reaction: 0, horizon: 1, beam: 1, cap: 26, wallWeight: 0.6 };
export const BOT_IDLE: BotCfg = { kind: 'idle', reaction: 0, horizon: 1, beam: 1, cap: 26, wallWeight: 0 };

const S = Math.SQRT1_2;
const DIRS: Array<[number, number]> = [
  [0, 0], [1, 0], [-1, 0], [0, 1], [0, -1],
  [S, S], [S, -S], [-S, S], [-S, -S],
];

const CELL = 40;
const GX = Math.ceil(ARENA.w / CELL);
const GY = Math.ceil(ARENA.h / CELL);

type CellList = (Bullet[] | undefined)[] | null;

function buildIndex(bullets: Bullet[]): CellList {
  let cells: (Bullet[] | undefined)[] | null = null;
  for (const b of bullets) {
    if (b.x < -28 || b.x > ARENA.w + 28 || b.y < -28 || b.y > ARENA.h + 28) continue;
    if (!cells) cells = new Array(GX * GY);
    const cx = Math.min(GX - 1, Math.max(0, Math.floor(b.x / CELL)));
    const cy = Math.min(GY - 1, Math.max(0, Math.floor(b.y / CELL)));
    const k = cy * GX + cx;
    const list = cells[k];
    if (list) list.push(b);
    else cells[k] = [b];
  }
  return cells;
}

function clearanceAt(cells: CellList, x: number, y: number, cap: number): number {
  if (!cells) return cap;
  let best = cap;
  const cx = Math.min(GX - 1, Math.max(0, Math.floor(x / CELL)));
  const cy = Math.min(GY - 1, Math.max(0, Math.floor(y / CELL)));
  for (let gy = cy - 1; gy <= cy + 1; gy += 1) {
    if (gy < 0 || gy >= GY) continue;
    for (let gx = cx - 1; gx <= cx + 1; gx += 1) {
      if (gx < 0 || gx >= GX) continue;
      const list = cells[gy * GX + gx];
      if (!list) continue;
      for (const b of list) {
        const d = Math.hypot(b.x - x, b.y - y) - (b.r + PLAYER_R);
        if (d < best) best = d;
      }
    }
  }
  return best;
}

export function bladeMargin(l: WarningLine, x: number, y: number): number {
  if (l.orientation === 'h') return Math.abs(y - l.pos) - BLADE_HALF;
  if (l.orientation === 'v') return Math.abs(x - l.pos) - BLADE_HALF;
  if (l.orientation === 'd1') return Math.abs(y - x) / Math.SQRT2 - BLADE_HALF;
  return Math.abs(x + y - ARENA.w) / Math.SQRT2 - BLADE_HALF;
}

function wallMargin(x: number, y: number): number {
  return Math.min(x - CLAMP, ARENA.w - CLAMP - x, y - CLAMP, ARENA.h - CLAMP - y);
}

interface BeamNode {
  x: number;
  y: number;
  first: [number, number];
  minM: number;
  pot: number;
  root: boolean;
}

export interface PlannerView {
  bullets: Bullet[];
  blades: WarningLine[];
  px: number;
  py: number;
  speed: number;
}

/** 인식 지연·시드 정보가 이미 반영된 위협 목록으로 다음 1프레임 입력을 고른다(빔 탐색). */
export function planFromView(view: PlannerView, cfg: BotCfg): { x: number; y: number } {
  if (cfg.kind === 'idle') return { x: 0, y: 0 };
  const horizon = cfg.kind === 'greedy' ? 1 : Math.max(1, cfg.horizon);
  const probe: Bullet[] = view.bullets.map((b) => ({ ...b }));
  const blades: Array<{ l: WarningLine; strikeStep: number }> = [];
  for (const l of view.blades) {
    if (l.fired) continue;
    if (l.timer >= 1 && l.timer <= horizon) blades.push({ l, strikeStep: l.timer });
  }
  const speed = view.speed;
  const px = view.px;
  const py = view.py;

  let beam: BeamNode[] = [{ x: px, y: py, first: [0, 0], minM: cfg.cap, pot: 0, root: true }];

  for (let k = 1; k <= horizon; k += 1) {
    stepBullets(probe, px, py);
    let w = 0;
    for (let i = 0; i < probe.length; i += 1) {
      if (!offscreen(probe[i])) {
        if (w !== i) probe[w] = probe[i];
        w += 1;
      }
    }
    probe.length = w;
    const cells = buildIndex(probe);
    let strikeList: WarningLine[] | null = null;
    for (const bl of blades) {
      if (bl.strikeStep === k) {
        if (!strikeList) strikeList = [bl.l];
        else strikeList.push(bl.l);
      }
    }
    const nextMap = new Map<number, BeamNode>();
    for (const node of beam) {
      let mV = clearanceAt(cells, node.x, node.y, cfg.cap);
      const wmV = wallMargin(node.x, node.y) * cfg.wallWeight;
      if (wmV < mV) mV = wmV;
      if (strikeList) {
        for (const l of strikeList) {
          const bm = bladeMargin(l, node.x, node.y);
          if (bm < mV) mV = bm;
        }
      }
      if (blades.length > 0) {
        for (const bl of blades) {
          if (bl.strikeStep < k) continue;
          const bm = bladeMargin(bl.l, node.x, node.y);
          if (bm < mV) mV = bm;
        }
      }
      const minM = Math.min(node.minM, mV);
      for (const [dx, dy] of DIRS) {
        let nx = node.x + dx * speed;
        let ny = node.y + dy * speed;
        if (nx < CLAMP) nx = CLAMP; else if (nx > ARENA.w - CLAMP) nx = ARENA.w - CLAMP;
        if (ny < CLAMP) ny = CLAMP; else if (ny > ARENA.h - CLAMP) ny = ARENA.h - CLAMP;
        let pred = clearanceAt(cells, nx, ny, cfg.cap);
        const wmN = wallMargin(nx, ny) * cfg.wallWeight;
        if (wmN < pred) pred = wmN;
        if (strikeList) {
          for (const l of strikeList) {
            const bm = bladeMargin(l, nx, ny);
            if (bm < pred) pred = bm;
          }
        }
        if (blades.length > 0) {
          for (const bl of blades) {
            if (bl.strikeStep <= k) continue;
            const bm = bladeMargin(bl.l, nx, ny);
            if (bm < pred) pred = bm;
          }
        }
        const pot = node.pot + Math.min(mV, cfg.cap);
        const child: BeamNode = {
          x: nx,
          y: ny,
          first: node.root ? [dx, dy] : node.first,
          minM,
          pot,
          root: false,
        };
        const score = minM * 10 + (pot / k) * 1.2 + Math.min(pred, minM) * 0.75;
        const key = Math.round(nx * 8) * 100000 + Math.round(ny * 8);
        const prevChild = nextMap.get(key);
        if (!prevChild || score > (prevChild as BeamNode & { score?: number }).score!) {
          (child as BeamNode & { score?: number }).score = score;
          nextMap.set(key, child);
        }
      }
    }
    if (nextMap.size === 0) break;
    const arr = [...nextMap.values()];
    arr.sort((a, b) => ((b as BeamNode & { score?: number }).score ?? 0) - ((a as BeamNode & { score?: number }).score ?? 0));
    beam = arr.slice(0, Math.max(1, cfg.beam));
  }
  const best = beam[0];
  if (!best) return { x: 0, y: 0 };
  return { x: best.first[0], y: best.first[1] };
}

/** 시뮬 상태에서 반응 지연(새 탄환·경고선 인식 지연)을 적용해 위협 목록을 만들고 계획한다. */
export function chooseInput(sim: ChronoSim, cfg: BotCfg): { x: number; y: number } {
  if (cfg.kind === 'idle') return { x: 0, y: 0 };
  const now = sim.rafTick;
  const bullets: Bullet[] = [];
  for (const b of sim.bullets) {
    const birth = sim.bulletBirth.get(b);
    if (birth === undefined || now - birth >= cfg.reaction) bullets.push(b);
  }
  const blades: WarningLine[] = [];
  for (const l of sim.blades) {
    if (l.fired) continue;
    const birth = sim.bladeBirth.get(l);
    if (birth === undefined || now - birth < cfg.reaction) continue;
    blades.push(l);
  }
  return planFromView({ bullets, blades, px: sim.player.x, py: sim.player.y, speed: sim.overlay === 'playerTurn' ? 4.2 : 2.6 }, cfg);
}

/** 현재 프레임의 실제 최소 여유(px) — 관측 지표용(에이전트 비사용). */
export function observedClearance(sim: ChronoSim, cap = 40): number {
  let best = cap;
  for (const b of sim.bullets) {
    const d = Math.hypot(b.x - sim.player.x, b.y - sim.player.y) - (b.r + PLAYER_R);
    if (d < best) best = d;
  }
  for (const l of sim.blades) {
    if (l.fired) continue;
    if (l.timer <= 1) {
      const d = bladeMargin(l, sim.player.x, sim.player.y);
      if (d < best) best = d;
    }
  }
  return best;
}
