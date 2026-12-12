/**
 * Mirror S3-B — 불가능 최종 폭주 **설계 계측** (구현 아님).
 *
 * 실행: npm run report:mirror-rampage
 * 결과: 콘솔 표 + `docs/data/mirror-3b/rampage-design.json`
 *
 * 이 스크립트는 게임 코드·번들에 전혀 연결되지 않는다. 목적은 GPT가 요구한
 * 설계 검토 항목(조합·시차·예고·상한·충돌·공정성·F-1)을 **숫자로** 준비하는 것이다.
 *
 * 후보
 * - A안: 설계 §11-3의 "Δ 18f"를 그대로 쓰는 연쇄 (새 예고 간격 18f)
 * - B안: Δ 24f — 현행 공정성 필터(비무한 새 예고 24f)를 그대로 통과하는 연쇄
 *
 * 측정
 * - `validateMirrorProgram`(엔진 규칙) · `mirrorFairnessFilter`(공정성 필터)
 * - `analyzeProgramFull`(F-1 안전 통로·생존 경로) — 단계(구간)별로 따로 잰다
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  MIRROR_B2_CLONE_ANGLE_DEG,
  MIRROR_B3_CENTER,
  MIRROR_B3_CLONE_OFFSET,
  MIRROR_BODY,
  makeB1,
  makeB2,
  makeB3,
  mirrorB1BandPositions,
  resetMirrorUid,
  type MirrorEntityId,
  type MirrorProgram,
  type MirrorUnit,
} from '../src/game/mirrorBoss';
import { mirrorFairnessFilter } from '../src/game/mirrorGenerator';
import { analyzeProgramFull } from '../tests/mirrorDodgeHarness';

const OUT = join('docs', 'data', 'mirror-3b');
mkdirSync(OUT, { recursive: true });

const PLAYER = { x: 240, y: 380 };
const DEG = Math.PI / 180;
/** 폭주 전체 길이(프레임). 설계 §11-3: 예열 120f + 22초(1320f). */
const WARMUP = 120;
const RUNTIME = 1320;
const WINDOW = WARMUP + RUNTIME;
/** 마지막 반격 창을 위해 새 예고를 멈추는 구간. */
const COUNTER_RESERVE = 90;

interface Phase {
  name: string;
  start: number;
  end: number;
  blocks: Array<{ id: 'B1' | 'B2' | 'B3'; entities: MirrorEntityId[]; at: number }>;
}

function buildPhases(delta: number): Phase[] {
  const bodyAim = Math.atan2(PLAYER.y - MIRROR_BODY.y, PLAYER.x - MIRROR_BODY.x);
  void bodyAim;
  return [
    {
      name: '1구간 단일 복제 연쇄',
      start: WARMUP,
      end: WARMUP + 240,
      blocks: [
        { id: 'B1', entities: ['body', 'clone1'], at: WARMUP },
        { id: 'B1', entities: ['body', 'clone1'], at: WARMUP + 120 },
      ],
    },
    {
      name: '2구간 교차 복제(원본 A / 분신 B)',
      start: WARMUP + 240,
      end: WARMUP + 600,
      blocks: [
        { id: 'B2', entities: ['body'], at: WARMUP + 240 },
        { id: 'B3', entities: ['clone1'], at: WARMUP + 360 },
        { id: 'B2', entities: ['body'], at: WARMUP + 480 },
        { id: 'B3', entities: ['clone1'], at: WARMUP + 600 - delta },
      ],
    },
    {
      name: '3구간 3개체 압박(2 공격 + 1 대기)',
      start: WARMUP + 600,
      end: WARMUP + 960,
      blocks: [
        { id: 'B1', entities: ['body', 'clone1', 'clone2'], at: WARMUP + 600 },
        { id: 'B2', entities: ['body', 'clone1'], at: WARMUP + 720 },
        { id: 'B1', entities: ['body', 'clone1', 'clone2'], at: WARMUP + 840 },
      ],
    },
    {
      name: '4구간 전 패턴 겹침 + 마지막 반격 예약',
      start: WARMUP + 960,
      end: WINDOW,
      blocks: [
        { id: 'B2', entities: ['body'], at: WARMUP + 960 },
        { id: 'B3', entities: ['clone1'], at: WARMUP + 960 + delta },
        { id: 'B1', entities: ['body', 'clone1', 'clone2'], at: WINDOW - COUNTER_RESERVE - 60 },
      ],
    },
  ];
}

/** 구간 블록을 유닛으로 만든다. 복제 간격은 `delta`(본체 → 분신1 → 분신2). */
function buildUnits(phases: Phase[], delta: number, cloneCount: 1 | 2): MirrorUnit[] {
  resetMirrorUid();
  const units: MirrorUnit[] = [];
  let b1Index = 0;
  for (const phase of phases) {
    for (const block of phase.blocks) {
      // 한 묶음은 같은 축·같은 띠 위치를 공유한다(복제는 위치만 오프셋).
      const orient: 'h' | 'v' = b1Index % 2 === 0 ? 'h' : 'v';
      const target = orient === 'h' ? PLAYER.y : PLAYER.x;
      const bandPos = mirrorB1BandPositions(orient, target);
      if (block.id === 'B1' && block.entities.includes('body')) b1Index += 1;
      for (const entity of block.entities) {
        const index = entity === 'body' ? 0 : entity === 'clone1' ? 1 : 2;
        const at = block.at + index * delta;
        if (block.id === 'B1') {
          const pos = entity === 'body' ? bandPos.body : entity === 'clone1' ? bandPos.cloneLeft : bandPos.cloneRight;
          units.push(makeB1(entity, at, 'impossible', pos, orient));
        } else if (block.id === 'B2') {
          const angle = Math.atan2(PLAYER.y - MIRROR_BODY.y, PLAYER.x - MIRROR_BODY.x)
            + (entity === 'body' ? 0 : MIRROR_B2_CLONE_ANGLE_DEG * DEG);
          units.push(makeB2(entity, at, 'impossible', cloneCount, PLAYER, angle));
        } else {
          const cx = entity === 'body'
            ? MIRROR_B3_CENTER.x
            : MIRROR_B3_CENTER.x + (entity === 'clone2' ? MIRROR_B3_CLONE_OFFSET : -MIRROR_B3_CLONE_OFFSET);
          units.push(makeB3(entity, at, 'impossible', { x: cx, y: MIRROR_B3_CENTER.y }, 0, delta));
        }
      }
    }
  }
  units.sort((a, b) => a.warnStart - b.warnStart || a.uid - b.uid);
  return units;
}

function buildProgram(delta: number, cycle: number): MirrorProgram {
  const cloneCount: 1 | 2 = 2;
  const phases = buildPhases(delta);
  const units = buildUnits(phases, delta, cloneCount);
  return {
    difficulty: 'impossible',
    stage: 4,
    cycle,
    delta,
    cloneCount,
    window: WINDOW,
    warnDeadline: WINDOW - COUNTER_RESERVE,
    counter: 270,
    reversed: false,
    units,
  };
}

/** 구간 하나만 떼어 F-1을 재기 위한 프로그램(프레임을 0 기준으로 옮긴다). */
function phaseProgram(full: MirrorProgram, phase: Phase): MirrorProgram {
  resetMirrorUid();
  const units = full.units
    .filter((u) => u.warnStart >= phase.start && u.warnStart < phase.end)
    .map((u) => ({
      ...u,
      warnStart: u.warnStart - phase.start,
      activations: u.activations.map((a) => ({ ...a, start: a.start - phase.start })),
    }));
  return {
    ...full,
    window: phase.end - phase.start,
    warnDeadline: phase.end - phase.start - COUNTER_RESERVE,
    units,
  };
}

const report: Record<string, unknown> = {
  generatedAt: new Date().toISOString(),
  warmup: WARMUP,
  runtime: RUNTIME,
  window: WINDOW,
  counterReserve: COUNTER_RESERVE,
  candidates: {},
};

const rows: string[] = [];

for (const [label, delta, cycle] of [
  ['A Δ18 (§11-3 문구 그대로)', 18, 4],
  ['B Δ24 (현행 필터 기준)', 24, 1],
] as Array<[string, number, number]>) {
  const program = buildProgram(delta, cycle);
  const fairness = mirrorFairnessFilter(program);
  const phases = buildPhases(delta);
  const perPhase = phases.map((phase) => {
    const sub = phaseProgram(program, phase);
    const safety = analyzeProgramFull(sub);
    return {
      name: phase.name,
      frames: [phase.start, phase.end],
      units: sub.units.length,
      minCorridorWidth: Number(safety.instantEmptyDisk.width.toFixed(1)),
      minCorridorFrame: safety.instantEmptyDisk.frame + phase.start,
      sustained30Width: Number(safety.sustained30Fine.width.toFixed(1)),
      minPathWidth: Number(safety.minPathWidth.toFixed(1)),
      survivableStarts: safety.starts.filter((s) => s.survivable).length,
      startsTotal: safety.starts.length,
    };
  });
  (report.candidates as Record<string, unknown>)[label] = {
    delta,
    cycle,
    units: program.units.length,
    fairnessPass: fairness.pass,
    metrics: fairness.metrics,
    checks: fairness.checks,
    violations: fairness.violations.slice(0, 12),
    violationsTotal: fairness.violations.length,
    perPhase,
  };
  rows.push(
    `| ${label} | ${program.units.length} | ${fairness.pass ? '통과' : '실패'} | ${fairness.metrics.minNewWarningGap}f | ${fairness.metrics.maxConcurrentWarnings} | ${fairness.metrics.maxConcurrentAttacks} | ${fairness.metrics.lastEnd}f / ${WINDOW}f | ${fairness.violations.length} |`,
  );
  for (const p of perPhase) {
    rows.push(
      `| ↳ ${p.name} | ${p.units} | ${p.minCorridorWidth.toFixed(1)} | ${p.minCorridorFrame}f | ${p.sustained30Width.toFixed(1)} | ${p.minPathWidth.toFixed(1)} | ${p.survivableStarts}/${p.startsTotal} |`,
    );
  }
}

writeFileSync(join(OUT, 'rampage-design.json'), JSON.stringify(report, null, 2));

const a = (report.candidates as Record<string, { checks: Array<{ rule: string; pass: boolean; detail: string }> }>)['A Δ18 (§11-3 문구 그대로)'];
const b = (report.candidates as Record<string, { checks: Array<{ rule: string; pass: boolean; detail: string }> }>)['B Δ24 (현행 필터 기준)'];

console.log('| 후보 | 유닛 | 공정성 필터 | 새 예고 최소 | 동시 예고 | 동시 공격 | 마지막 판정 | 위반 |');
console.log('| --- | --- | --- | --- | --- | --- | --- | --- |');
for (const row of rows) console.log(row);
console.log('\n[A안 실패 규칙]');
for (const c of a.checks.filter((x) => !x.pass)) console.log(` - ${c.rule}: ${c.detail}`);
console.log('\n[B안 실패 규칙]');
for (const c of b.checks.filter((x) => !x.pass)) console.log(` - ${c.rule}: ${c.detail}`);
console.log(`\n결과 파일: ${join(OUT, 'rampage-design.json')}`);
