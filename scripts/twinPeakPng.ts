/**
 * 저장된 계측 JSON에서 최밀집 프레임 실루엣을 PNG로 다시 그린다(시뮬레이션 없음).
 *
 * 실행 예:
 *   GEAR_BEFORE=docs/data/twinthrow-visibility-before.json \
 *   GEAR_AFTER=docs/data/twinthrow-visibility-after.json \
 *   GEAR_OUT=docs/data/dense-17-vs-16.png npm run report:twin-peak-png
 *
 * 왼쪽 = 수정 전(상한 초과 케이스), 오른쪽 = 수정 후 같은 케이스·시드.
 * 게임 캔버스 렌더가 아니라 `gearToothPath` 기하를 옮긴 **근사 실루엣**이다(색·발광·잔상 없음).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { ARENA } from '../src/game/types';
import type { VisibilityGear } from '../tests/gearVisibility';

interface Peak { tick: number; thrownGears: number; onFieldThrown: number; objects: VisibilityGear[] }
interface CaseLike { key: string; thrownGears: number; peak: Peak | null }
interface Measurement { label: string; density: { cases: CaseLike[] } }

const load = (path: string | undefined): Measurement => {
  if (!path) throw new Error('path missing');
  return JSON.parse(readFileSync(path, 'utf8')) as Measurement;
};
const before = load(process.env.GEAR_BEFORE);
const after = load(process.env.GEAR_AFTER);
const key = process.env.GEAR_KEY
  ?? [...before.density.cases].sort((a, b) => b.thrownGears - a.thrownGears || a.key.localeCompare(b.key))[0].key;
const beforeCase = before.density.cases.find((c) => c.key === key);
const afterCase = after.density.cases.find((c) => c.key === key);
if (!beforeCase?.peak || !afterCase?.peak) throw new Error(`case ${key} 없음`);

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Uint8Array): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, Buffer.from(data), crcBuf]);
}
function encodePng(width: number, height: number, pixels: Uint8Array): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (width * 3 + 1)] = 0;
    Buffer.from(pixels.subarray(y * width * 3, (y + 1) * width * 3)).copy(raw, y * (width * 3 + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', new Uint8Array()),
  ]);
}

function inside(x: number, y: number, g: VisibilityGear): boolean {
  const dx = x - g.x;
  const dy = y - g.y;
  const dist = Math.hypot(dx, dy);
  const outer = g.r + (g.r > 10 ? 4 : 3);
  if (dist > outer) return false;
  if (dist <= g.r) return true;
  const teeth = g.r > 10 ? 8 : 7;
  const step = (Math.PI * 2) / teeth;
  const half = step * 0.13;
  const angle = Math.atan2(dy, dx);
  for (let t = 0; t < teeth; t += 1) {
    let d = angle - t * step;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    const t01 = Math.min(1, Math.max(0, (dist - g.r) / 6));
    if (Math.abs(d) <= half * (1 - 0.45 * t01)) return true;
  }
  return false;
}

/** 두 장면을 좌우로 붙인 960×480 이미지. 기어가 겹친 픽셀은 밝게 표시한다. */
function renderPair(left: Peak, right: Peak): Buffer {
  const W = ARENA.w * 2;
  const H = ARENA.h;
  const px = new Uint8Array(W * H * 3);
  for (let i = 0; i < W * H; i += 1) {
    px[i * 3] = 10;
    px[i * 3 + 1] = 15;
    px[i * 3 + 2] = 26;
  }
  for (const [offset, peak] of [[0, left], [ARENA.w, right]] as const) {
    const objects = (peak as Peak).objects.filter((g) => g.r !== 9);
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < ARENA.w; x += 1) {
        let painted = 0;
        for (const g of objects) if (inside(x + 0.5, y + 0.5, g)) painted += 1;
        if (painted === 0) continue;
        const idx = (y * W + x + offset) * 3;
        const boost = Math.min(3, painted) - 1;
        px[idx] = 150 + boost * 35;
        px[idx + 1] = 168 + boost * 25;
        px[idx + 2] = 190 + boost * 20;
      }
    }
    // 경기장 경계선
    for (let y = 0; y < H; y += 1) {
      for (const bx of [0, ARENA.w - 1]) {
        const idx = (y * W + bx + offset) * 3;
        px[idx] = 40;
        px[idx + 1] = 52;
        px[idx + 2] = 70;
      }
    }
  }
  return encodePng(W, H, px);
}

const outPath = process.env.GEAR_OUT ?? 'docs/data/dense-peak.png';
writeFileSync(outPath, renderPair(beforeCase.peak, afterCase.peak));
process.stdout.write(`${JSON.stringify({
  case: key,
  before: { tick: beforeCase.peak.tick, record: beforeCase.peak.thrownGears, onField: beforeCase.peak.onFieldThrown },
  after: { tick: afterCase.peak.tick, record: afterCase.peak.thrownGears, onField: afterCase.peak.onFieldThrown },
  path: outPath,
}, null, 2)}\n`);
