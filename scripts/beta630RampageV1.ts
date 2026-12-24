import { writeFileSync } from 'node:fs';
import { mirrorRampageProgram, mirrorSingularityBullets, mirrorHitTest, MIRROR_RAMPAGE_WINDOW, MIRROR_RAMPAGE_WARMUP, MIRROR_V_CHARGE } from '../src/game/mirrorBoss';
const p = mirrorRampageProgram({ x: 240, y: 396 });
const v1s = p.units.filter((u) => u.id === 'V1').sort((a, b) => a.warnStart - b.warnStart);
const out: Record<string, unknown> = { generatedAt: new Date().toISOString(), window: p.window, warmup: MIRROR_RAMPAGE_WARMUP, reserve: MIRROR_RAMPAGE_WINDOW - p.warnDeadline, v1s: [] as unknown[] };
const rows: unknown[] = [];
for (const u of v1s) {
  if (u.hit.kind !== 'singularity') continue;
  const g = u.hit;
  const blast = u.activations.find((a) => a.role === 'blast')!;
  const shard = u.activations.find((a) => a.role === 'shard')!;
  const warnRange = [u.warnStart, u.warnStart + u.warnFrames - 1];
  const blastRange = [blast.start, blast.start + blast.frames - 1];
  const shardRange = [shard.start, shard.start + shard.frames - 1];
  const lastFrame = blastRange[1];
  const bs = mirrorSingularityBullets(g, lastFrame, blast.start, 'blast');
  const ss = mirrorSingularityBullets(g, lastFrame, shard.start, 'shard');
  const dist = (b: { x: number; y: number }) => Math.hypot(b.x - g.cx, b.y - g.cy);
  // cleanup frame checks
  const cleanup = p.window;
  let cleanupMaxDamage = 0;
  for (let j = 14; j <= 466; j += 8) for (let i = 14; i <= 466; i += 8) cleanupMaxDamage = Math.max(cleanupMaxDamage, mirrorHitTest(p, cleanup, i, j).damage);
  (out.v1s as unknown[]).push({
    entity: u.entity, uid: u.uid, center: { x: g.cx, y: g.cy },
    warnStart: u.warnStart, warnFrames: u.warnFrames, warnRange,
    blast: { start: blast.start, frames: blast.frames, range: blastRange, damage: blast.damage, bulletsPerFrame: bs.length, count: g.blastCount, speed: g.blastSpeed, radius: g.blastR },
    shard: { start: shard.start, frames: shard.frames, range: shardRange, damage: shard.damage, bulletsPerFrame: ss.length, count: g.shardCount, speed: g.shardSpeed, radius: g.shardR },
    lastActiveFrameReach: u.entity === 'clone1' ? {
      blastDistAtStart: +dist(mirrorSingularityBullets(g, blast.start, blast.start, 'blast')[0]).toFixed(1),
      blastDistAtLast: +Math.max(...bs.map(dist)).toFixed(1),
      blastHitEdgeAtLast: +(Math.max(...bs.map(dist)) + g.blastR + 7).toFixed(1),
      shardDistAtLast: +Math.max(...ss.map(dist)).toFixed(1),
      shardHitEdgeAtLast: +(Math.max(...ss.map(dist)) + g.shardR + 7).toFixed(1),
    } : null,
    gapsDeg: g.gaps.map((a) => +(a * 180 / Math.PI).toFixed(0)), gapHalfDeg: +(g.gapHalf * 180 / Math.PI).toFixed(1),
    cleanupAtWindow: { frame: cleanup, active: cleanup >= blast.start && cleanup < blast.start + blast.frames, maxGridDamage: cleanupMaxDamage },
  });
}
// frame-by-frame boundary table for clone
const clone = v1s[v1s.length - 1];
if (clone.hit.kind === 'singularity') {
  const frames = [1299, 1300, 1359, 1360, 1419, 1420, 1430, 1439, 1440];
  const table = frames.map((t) => {
    const warnAlive = t >= clone.warnStart && t < clone.warnStart + clone.warnFrames;
    const blast = clone.activations.find((a) => a.role === 'blast')!;
    const shard = clone.activations.find((a) => a.role === 'shard')!;
    const blastActive = t >= blast.start && t < blast.start + blast.frames;
    const shardActive = t >= shard.start && t < shard.start + shard.frames;
    return {
      t, warnAlive, blastActive, shardActive,
      blastBullets: blastActive ? mirrorSingularityBullets(clone.hit as never, t, blast.start, 'blast').length : 0,
      shardBullets: shardActive ? mirrorSingularityBullets(clone.hit as never, t, shard.start, 'shard').length : 0,
      v1OwnDamageAtCenter: (() => { const h = mirrorHitTest({ ...p, units: [clone] }, t, (clone.hit as { cx: number }).cx, (clone.hit as { cy: number }).cy); return h.damage; })(),
    };
  });
  out.cloneFrameTable = table;
}
out.alternatives = {
  note: '분석·비교안만 기록(엔진 미반영). scheduleMirrorPlan에 rest 후보를 넣어 validateMirrorProgram·동시성·예열/마감 제약을 검사.',
  current: { cloneWarn: 1300, cloneBlastFrames: 20, bodyWarn: 748, bodyBlastFrames: 420, rules: 0, constraints: ['직전 M1 예고 1276 + 새 예고 간격 24f = 1300', 'V1-단일: 본체 판정 종료 1288 ≤ 클론 예고 1300', '폭주 창 1440 - 클론 폭발 시작 1420 = 20f'] },
  altA_shift_blocks8to10_minus12: { cloneWarn: 1288, cloneBlastFrames: 32, bodyBlastFrames: 420, rules: 2, ruleNames: ['동시공격', '전체활성'], violationFrames: 24, detail: '1125–1136 V1+C1×2 잔존+M1 = 4유닛, 1276–1287 V1+G1×2 = 현재 3유닛 → 불가' },
  altB_cloneRestOnly_minus140: { cloneWarn: 1300, cloneBlastFrames: 20, rules: 0, detail: '직전 M1 예고+24f(예고 간격)가 병목이라 rest만 낮춰도 변화 0' },
  altC_global_reorder: { detail: '폭발 32f 이상을 얻으려면 4구간 블록 순서/예고 간격을 전면 재설계해야 하며 동시 활성 규칙과 충돌 검증 필요. 이번 출시 후보에는 미반영(임의 수정 금지).' },
};
// save rest alternatives output text if exists
writeFileSync('docs/data/beta-630-cmd010/gate/rampage-v1.json', JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1).slice(0, 1800));
