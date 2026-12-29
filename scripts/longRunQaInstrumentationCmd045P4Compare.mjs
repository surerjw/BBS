/**
 * CMD-20261225-045 P4 — 실제 브라우저 A/B/C 비교 집계.
 * 입력: docs/data/long-run-qa-instrumentation-cmd045/p4/{legacy037,bounded,minimal042}/rep{1,2,3}.json
 *       docs/data/long-run-qa-instrumentation-cmd045/p4/lifecycle-{bounded,legacy}.json
 * 출력: docs/data/long-run-qa-instrumentation-cmd045/p4/compare.json
 *
 * 실행: PATH=/workspace/tools/node20/bin:$PATH node scripts/longRunQaInstrumentationCmd045P4Compare.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve('docs/data/long-run-qa-instrumentation-cmd045/p4');
const j = (p) => JSON.parse(readFileSync(resolve(ROOT, p), 'utf8'));
const MODES = ['legacy037', 'bounded', 'minimal042'];
const REPS = [1, 2, 3];
const raw = {};
for (const m of MODES) { raw[m] = []; for (const r of REPS) raw[m].push(j(`${m}/rep${r}.json`)); }
const lifeB = j('lifecycle-bounded.json');
const lifeL = j('lifecycle-legacy.json');

const mb = (b) => (b === null || b === undefined ? null : +(b / 1048576).toFixed(3));
const mean = (a) => (a.length ? +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(3) : null);

const checks = [];
function check(name, cond, detail) { checks.push({ name, pass: Boolean(cond), detail: detail === undefined ? null : detail }); }

const perMode = {};
for (const m of MODES) {
  perMode[m] = raw[m].map((rep) => {
    const s = rep.summary;
    const last = rep.samples[rep.samples.length - 1];
    const t60 = rep.samples.find((x) => x.atSec === 60) ?? null;
    const row = {
      rep: rep.rep, seed: rep.seed, boss: rep.boss,
      heapAfterGc: { startMB: s.heapAfterGcMB.start, t60MB: s.heapAfterGcMB.t60, t235MB: s.heapAfterGcMB.end, growth60toEndMB: s.heapAfterGcMB.growth_60_to_end_MB, slopeLateKBps: s.heapAfterGcMB.slopeKBps_late_ge60 },
      cdpUsedAfterGcMB: s.cdpUsedAfterGcMB,
      gameProgress: s.gameProgress,
      actualSessionSeconds: s.actualSessionSeconds,
      totalProcessMs: s.totalProcessMs,
      sameInstanceAll: s.sameInstanceAll,
      pageLoads: s.pageLoads ?? rep.summary.pageLoads,
      navEntriesAllSamples: s.navEntriesAllSamples,
      consolePageErrors: s.consolePageErrors, dbRequestCount: s.dbRequestCount, lrErrors: s.lrErrors,
      resourceLast: last?.resource ?? null,
      stepsPerSecLast: s.stepsPerSecLast,
    };
    if (m === 'legacy037') {
      const ex = s.harnessRetained.exactFull;
      const exR = s.harnessRetained.exactRecent3600;
      row.frames = { battleFramesFirst: s.harnessRetained.battleFramesLenFirst, battleFramesLast: s.harnessRetained.battleFramesLenLast, bytesFirst: s.harnessRetained.battleBytesFirst, bytesLast: s.harnessRetained.battleBytesLast, growthBytes: s.harnessRetained.estGrowthBytes, framesAt60: t60 ? t60.battleFramesLen : null, bytesAt60: t60 ? t60.battleFramesLen * 8 : null, capContract: rep.legacyFrames.capContract };
      row.stats = { source: 'exact from frames timestamps (post-session)', frameCount: ex.n + 1, intervalCount: ex.n, fpsTotal: ex.fps, over33: ex.over33, over50: ex.over50, over100: ex.over100, maxMs: +ex.maxMs.toFixed(2), p50: +ex.p50.toFixed(2), p95: +ex.p95.toFixed(2), p99: +ex.p99.toFixed(2), recent3600: { count: exR.n, p50: exR.p50 === null ? null : +exR.p50.toFixed(2), p95: exR.p95 === null ? null : +exR.p95.toFixed(2), p99: exR.p99 === null ? null : +exR.p99.toFixed(2), maxMs: exR.maxMs === null ? null : +exR.maxMs.toFixed(2), over33: exR.over33, fps: exR.fps } };
      row.windowStatsLast10s = s.harnessRetained.wsLast10s;
      row.harnessRetainsDuringSession = rep.postSession?.retentionDuringSession ?? null;
      row.post = rep.postSession?.steps ?? null;
    } else if (m === 'bounded') {
      const fs = s.harnessRetained.frameStatsLast;
      row.frames = { fixedMemoryBytes: s.harnessRetained.memoryTotalBytes, ringBytes: s.harnessRetained.ringBytes, histBytes: s.harnessRetained.histBytes, ringCount: s.harnessRetained.ringCountLast, bytesGrowth_60_to_end: 0 };
      row.stats = { source: 'online totals + histogram bounds (in-page)', frameCount: fs.frameCount, intervalCount: fs.intervalCount, fpsTotal: fs.fpsTotal, over33: fs.over33, over50: fs.over50, over100: fs.over100, maxMs: fs.maxMs, minMs: fs.minMs, meanMs: fs.meanMs, p50: fs.totalQuantiles.p50, p95: fs.totalQuantiles.p95, p99: fs.totalQuantiles.p99, recent3600: fs.recent, pausedMs: fs.pausedMs, pauseCount: fs.pauseCount, memory: fs.memory };
      row.instance = last?.instanceInfo ?? null;
      row.harnessRetainsDuringSession = rep.postSession?.retentionDuringSession ?? null;
      row.post = rep.postSession?.steps ?? null;
      // 샘플 시점별 ring/메모리 고정성
      row.memoryBySample = rep.samples.map((x) => ({ atSec: x.atSec, memoryBytes: x.frameStats?.memory.totalBytes ?? null, ringCount: x.frameStats?.ring.count ?? null, frameCount: x.frameStats?.frameCount ?? null }));
    } else {
      row.stats = null;
      row.dom = last?.dom ?? null;
      row.post = rep.postSession?.steps ?? null;
    }
    return row;
  });
}

// 집계
const agg = {};
for (const m of MODES) {
  const rows = perMode[m];
  agg[m] = {
    growth60toEndMB: rows.map((r) => r.heapAfterGc.growth60toEndMB),
    growth60toEndMBMean: mean(rows.map((r) => r.heapAfterGc.growth60toEndMB)),
    slopeLateKBps: rows.map((r) => r.heapAfterGc.slopeLateKBps),
    slopeLateKBpsMean: mean(rows.map((r) => r.heapAfterGc.slopeLateKBps)),
    tickEnd: rows.map((r) => r.gameProgress.tickEnd),
    framesLast: rows.map((r) => (m === 'legacy037' ? r.frames.battleFramesLast : m === 'bounded' ? r.stats.frameCount : null)).filter((v) => v !== null),
    fps: rows.map((r) => r.stats?.fpsTotal ?? null).filter((v) => v !== null),
  };
}
agg.delta = {
  boundedMinusLegacy_growth60toEndMB_mean: +(agg.bounded.growth60toEndMBMean - agg.legacy037.growth60toEndMBMean).toFixed(3),
  boundedMinusMinimal_growth60toEndMB_mean: +(agg.bounded.growth60toEndMBMean - agg.minimal042.growth60toEndMBMean).toFixed(3),
  legacyMinusMinimal_growth60toEndMB_mean: +(agg.legacy037.growth60toEndMBMean - agg.minimal042.growth60toEndMBMean).toFixed(3),
  legacyRetainedAt235Bytes: perMode.legacy037.map((r) => r.frames.bytesLast),
  boundedRetainedFixedBytes: perMode.bounded.map((r) => r.frames.fixedMemoryBytes),
  legacyRetainedAt60Bytes: perMode.legacy037.map((r) => r.frames.bytesAt60),
  legacyRetainedGrowth60to235Bytes: perMode.legacy037.map((r) => r.frames.bytesLast - r.frames.bytesAt60),
  boundedRetainedGrowth60to235Bytes: perMode.bounded.map((r) => r.frames.bytesGrowth_60_to_end),
  savedAt235BytesVsLegacy: perMode.legacy037.map((r, i) => r.frames.bytesLast - perMode.bounded[i].frames.fixedMemoryBytes),
};

// ── 합격 판정(P4) ──
for (const m of MODES) {
  for (const r of perMode[m]) {
    check(`${m} r${r.rep}: 페이지 오류 0 · DB 요청 0 · lr 오류 0`, r.consolePageErrors === 0 && r.dbRequestCount === 0 && r.lrErrors === 0, { err: r.consolePageErrors, db: r.dbRequestCount, lr: r.lrErrors });
    check(`${m} r${r.rep}: sameInstance 전 표본 true · pageLoads 1 · navEntries [1]`, r.sameInstanceAll === true && JSON.stringify(r.navEntriesAllSamples) === '[1]', { same: r.sameInstanceAll, nav: r.navEntriesAllSamples });
    check(`${m} r${r.rep}: 세션 실제 235초(±2s)`, r.actualSessionSeconds !== null && Math.abs(r.actualSessionSeconds - 235) <= 2, r.actualSessionSeconds);
    if (m !== 'minimal042') {
      check(`${m} r${r.rep}: 전투 중 마지막 표본 리소스(rAF 1 · 리스너 19 · 연결 Canvas 1 · 활성 오디오 1)`, r.resourceLast && r.resourceLast.activeRaf === 1 && r.resourceLast.windowListeners === 19 && r.resourceLast.connectedCanvases === 1 && r.resourceLast.audioSourcesActive === 1, r.resourceLast ? { raf: r.resourceLast.activeRaf, timers: r.resourceLast.timers, listeners: r.resourceLast.windowListeners, canv: r.resourceLast.connectedCanvases, audio: r.resourceLast.audioSourcesActive } : null);
      const tr = r.post?.final?.resource ?? r.post?.afterTitle?.resource ?? null;
      check(`${m} r${r.rep}: 타이틀 복귀 후 리소스 계약(rAF 1 · 타이머 0 · 리스너 11 · 연결 Canvas 1 · 활성 오디오 1)`, tr && tr.activeRaf === 1 && tr.timers === 0 && tr.windowListeners === 11 && tr.connectedCanvases === 1 && tr.audioSourcesActive === 1 && (r.post?.final?.titleVisible ?? true) === true, tr ? { raf: tr.activeRaf, timers: tr.timers, listeners: tr.windowListeners, canv: tr.connectedCanvases, audio: tr.audioSourcesActive } : null);
    } else {
      check(`${m} r${r.rep}: 타이틀 복귀 확인(최소 계측 — 리소스 카운터 없음)`, r.post?.afterTitle?.titleVisible === true, r.post?.afterTitle ?? null);
    }
  }
}
// bounded 고유
for (const r of perMode.bounded) {
  check(`bounded r${r.rep}: 하네스 보관 메모리 고정 33,204 B (60→235초 증가 0)`, r.frames.fixedMemoryBytes === 33204 && r.memoryBySample.every((x) => x.memoryBytes === 33204), r.memoryBySample.map((x) => x.memoryBytes));
  check(`bounded r${r.rep}: 링 버퍼 3,600 상한 준수 · 60초 이후 포화`, r.memoryBySample.every((x) => x.ringCount <= 3600) && r.frames.ringCount === 3600, r.memoryBySample.map((x) => x.ringCount));
  const q95 = r.stats.p95; const q99 = r.stats.p99;
  check(`bounded r${r.rep}: 전체 p95/p99 구간폭 ≤ 0.25ms`, q95.widthMs <= 0.25 && q99.widthMs <= 0.25, { p95: q95, p99: q99 });
  check(`bounded r${r.rep}: 최근(3,600 간격) p95/p99 유효`, r.stats.recent3600.count === 3600 && r.stats.recent3600.p95 > 0 && r.stats.recent3600.p99 >= r.stats.recent3600.p95, r.stats.recent3600);
  check(`bounded r${r.rep}: 전체 초과 프레임 계약(over33 = over50 = over100 = 0, 60FPS 유지)`, r.stats.over33 === 0 && r.stats.over50 === 0 && r.stats.over100 === 0 && Math.abs(r.stats.fpsTotal - 60) <= 0.1, { fps: r.stats.fpsTotal, o33: r.stats.over33 });
  check(`bounded r${r.rep}: 세션 중 하네스가 전투 상태 보유 0`, r.harnessRetainsDuringSession && r.harnessRetainsDuringSession.checked === true && r.harnessRetainsDuringSession.retains === false, r.harnessRetainsDuringSession);
  const post = r.post ?? {};
  check(`bounded r${r.rep}: 타이틀 복귀 후 자동 참조 해제·수거(releasedAlive false · reason unmounted-auto)`, post.afterTitle && post.afterTitle.instanceInfo.releasedAlive === false && post.afterTitle.instanceInfo.lastReleaseReason === 'unmounted-auto' && post.afterTitle.instanceInfo.released === 1, post.afterTitle?.instanceInfo);
  check(`bounded r${r.rep}: 재입장 시 새 인스턴스 구분(id 2 · sessionId 2)`, post.reentry && post.reentry.instanceInfo.id === 2 && post.reentry.sessionId === 2 && post.reentry.sameInstance === true, { id: post.reentry?.instanceInfo?.id, sessionId: post.reentry?.sessionId });
  check(`bounded r${r.rep}: 재입장 종료 후에도 수거(releasedAlive false)`, post.final && post.final.instanceInfo.releasedAlive === false && post.final.titleVisible === true, post.final?.instanceInfo);
}
// legacy 고유
for (const r of perMode.legacy037) {
  check(`legacy037 r${r.rep}: frames 배열 상한 30,000 이하 · 세션 중 ~${Math.round(r.frames.bytesLast / 1024)}KiB 보관`, r.frames.battleFramesLast <= 30000 && r.frames.bytesLast > 0, { frames: r.frames.battleFramesLast, bytes: r.frames.bytesLast });
  check(`legacy037 r${r.rep}: 60→235초 frames 보관 증가 > 0 (기존 하네스 성장 재현)`, r.frames.bytesLast - r.frames.bytesAt60 > 50000, r.frames.bytesLast - r.frames.bytesAt60);
  check(`legacy037 r${r.rep}: 전체 통계 정확 참조 산출(프레임 ~14,100 · FPS ~60 · over33 ≤ 5)`, Math.abs(r.stats.fpsTotal - 60) <= 0.1 && r.stats.over33 <= 5 && r.stats.intervalCount > 13000, { intervals: r.stats.intervalCount, fps: r.stats.fpsTotal, over33: r.stats.over33, maxMs: r.stats.maxMs });
  const post = r.post ?? {};
  check(`legacy037 r${r.rep}: 하네스 instanceRef 가 타이틀 복귀 후 이전 state 보유(WeakRef 살아 있음 — 개선 대상 재현)`, r.harnessRetainsDuringSession?.retains === true && post.afterTitleBeforeClear?.weakAlive === true && post.afterTitleBeforeClear?.instanceRefPresent === true, { retains: r.harnessRetainsDuringSession, after: post.afterTitleBeforeClear });
  check(`legacy037 r${r.rep}: 하네스 데이터 비운 뒤 수거(weakAlive false)`, post.afterClear?.weakAlive === false, post.afterClear);
}
// A vs B 통계 정합(서로 다른 독립 실행이므로 최근 구간 p95/p99·FPS·초과 횟수 일치 + 전체 분위수 구간 교차 확인)
for (let i = 0; i < REPS; i += 1) {
  const L = perMode.legacy037[i]; const B = perMode.bounded[i];
  const lr95 = L.stats.recent3600.p95; const lr99 = L.stats.recent3600.p99; const jr95 = B.stats.recent3600.p95; const jr99 = B.stats.recent3600.p99;
  check(`rep${i + 1} A/B 최근(3,600 간격) p95·p99 근접(≤0.2ms)`, Math.abs(lr95 - jr95) <= 0.2 && Math.abs(lr99 - jr99) <= 0.2, { legacy: { p95: lr95, p99: lr99 }, bounded: { p95: jr95, p99: jr99 } });
  check(`rep${i + 1} A/B 전체 FPS 근접(≤0.1) · 초과 횟수 근접(독립 실행 지터 ±2 이내, over50/100 0)`, Math.abs(L.stats.fpsTotal - B.stats.fpsTotal) <= 0.1 && Math.abs(L.stats.over33 - B.stats.over33) <= 2 && L.stats.over50 === 0 && B.stats.over50 === 0 && L.stats.over100 === 0 && B.stats.over100 === 0, { legacyFps: L.stats.fpsTotal, boundedFps: B.stats.fpsTotal, o33: [L.stats.over33, B.stats.over33] });
  check(`rep${i + 1} A/B 전체 p95·p99 양립(독립 실행 — legacy 정확값이 bounded 구간[mid±0.3ms] 안)`, Math.abs(L.stats.p95 - B.stats.p95.mid) <= 0.3 && Math.abs(L.stats.p99 - B.stats.p99.mid) <= 0.3, { legacy: { p95: L.stats.p95, p99: L.stats.p99 }, bounded: { p95: B.stats.p95, p99: B.stats.p99 } });
  check(`rep${i + 1} 게임 진행 tick 근접(독립 실행 궤적 재현, 차 ≤ 100 tick)`, L.gameProgress.tickEnd !== null && B.gameProgress.tickEnd !== null && Math.abs(L.gameProgress.tickEnd - B.gameProgress.tickEnd) <= 100, { legacy: L.gameProgress.tickEnd, bounded: B.gameProgress.tickEnd, minimal: perMode.minimal042[i].gameProgress.tickEnd });
}
// 하네스 보관 비용 비교
check('하네스 timestamp 보관량: 235초 시점 bounded 33.2KB < legacy ~111KB (Δ≈78KB 절감)', perMode.bounded.every((b, i) => b.frames.fixedMemoryBytes < perMode.legacy037[i].frames.bytesLast - 50000), { bounded: perMode.bounded.map((b) => b.frames.fixedMemoryBytes), legacy: perMode.legacy037.map((l) => l.frames.bytesLast) });
check('bounded 보관량은 세션 길이에 무관(60→235초 증가 0) vs legacy 계속 증가', perMode.bounded.every((b) => b.frames.bytesGrowth_60_to_end === 0) && agg.delta.legacyRetainedGrowth60to235Bytes.every((g) => g > 50000), agg.delta);
// 전체 heap 증가 방향: bounded 가 legacy 보다 나쁘지 않으며 minimal 대조군 존재
check('GC 후 heap 60→235초 증가량: bounded 평균 ≤ legacy 평균 + 실행 잡음(0.1MB)', agg.bounded.growth60toEndMBMean <= agg.legacy037.growth60toEndMBMean + 0.1, { legacyMean: agg.legacy037.growth60toEndMBMean, boundedMean: agg.bounded.growth60toEndMBMean, minimalMean: agg.minimal042.growth60toEndMBMean });
// 라이프사이클 6회
check('lifecycle bounded 6회: 전투 중 상태 보유 0 · 타이틀 복귀 후 전부 수거 · 인스턴스 id 1..6 구분', lifeB.summary.harnessRetainsAny === false && lifeB.summary.allCollectedAfterTitle === true && lifeB.summary.allDistinctIds === true && JSON.stringify(lifeB.summary.instanceIds) === '[1,2,3,4,5,6]', lifeB.summary);
check('lifecycle legacy 6회: instanceRef 보유 재현(복귀 후에도 살아 있음) · 수동 비움 후 전부 수거', lifeL.summary.allRetainedAfterTitleBeforeClear === true && lifeL.summary.allCollectedAfterManualClear === true, lifeL.summary);

const out = {
  command: 'CMD-20261225-045 P4 A/B/C 비교 집계',
  generatedAt: new Date().toISOString(),
  modes: { legacy037: 'A — CMD-037 기존 전체 계측(frames 배열 30,000 상한, instanceRef 강한 참조)', bounded: 'B — 후보 A 제한 메모리(온라인 누적 통계 + 링 3,600 + 히스토그램 1,101 + WeakRef)', minimal042: 'C — CMD-042 최소 계측(래퍼 없음)' },
  conditions: { boss: 'gearknight', difficulty: 'impossible(무한)', seed: 42, viewport: '1280x800', sessionSeconds: 235, reps: 3, concurrency: 'rep 당 A/B/C 3개 동시 실행(같은 조건)', note: '실제 rAF · headless Chromium(SW 래스터) · 무피격 강제(invuln=90, 하네스만) · 300초 셸 상한 유지(최장 246.6s)' },
  perMode, agg,
  lifecycle: { bounded: lifeB.summary, legacy: lifeL.summary },
  checks, summary: { total: checks.length, passed: checks.filter((c) => c.pass).length, failed: checks.filter((c) => !c.pass).length, allPass: checks.every((c) => c.pass) },
};
writeFileSync(resolve(ROOT, 'compare.json'), JSON.stringify(out, null, 2));
console.log(`P4 compare: ${out.summary.passed}/${out.summary.total} pass, failed=${out.summary.failed}`);
for (const c of checks.filter((x) => !x.pass)) console.log('  FAIL', c.name, JSON.stringify(c.detail));
console.log(JSON.stringify(agg, null, 1).slice(0, 2500));
if (!out.summary.allPass) process.exit(1);
