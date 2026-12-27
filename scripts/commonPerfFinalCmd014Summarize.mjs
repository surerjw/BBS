/**
 * CMD-20261225-014 — 원자료 집계: P0 버전별 전투(중앙값+범위)·진입/로딩·반격·오디오·P1 프로파일·P2 캐시/생명주기·P3 시각·동등성.
 *   docs/data/common-perf-final-cmd014/summary.json + 콘솔 표.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = 'docs/data/common-perf-final-cmd014';
const rd = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const med = (a) => { const s = [...a].filter((x) => typeof x === 'number' && Number.isFinite(x)).sort((x, y) => x - y); if (!s.length) return null; return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
const r2 = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100) / 100 : null);
const stat = (arr) => { const v = arr.filter((x) => typeof x === 'number' && Number.isFinite(x)); if (!v.length) return null; return { median: r2(med(v)), min: r2(Math.min(...v)), max: r2(Math.max(...v)), n: v.length }; };

const summary = { generatedAt: new Date().toISOString(), p0: {}, p1: {}, p2: {}, p3: {}, equiv: {}, static: {} };

// ── P0 combat (v632, v636 full; v633 chrono; v634/v635 gearknight) ──
const versions = ['v632', 'v633', 'v634', 'v635', 'v636'];
for (const v of versions) {
  summary.p0[v] = {};
  for (const env of ['desktop', 'mobile', 'lowend']) {
    const file = path.join(ROOT, v, 'p0', `${env}.json`);
    if (!fs.existsSync(file)) continue;
    const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
    summary.p0[v][env] = { label: doc.label, bosses: {} };
    for (const [boss, b] of Object.entries(doc.bosses)) {
      const runs = b.runs.filter((r) => !r.error);
      if (!runs.length) { summary.p0[v][env].bosses[boss] = { error: true, runs: b.runs.length }; continue; }
      const fps = runs.map((r) => r.frames / r.seconds);
      const stepsPerSec = runs.map((r) => r.steps.tickDelta / r.seconds);
      const tickDelta = runs.map((r) => r.steps.tickDelta);
      summary.p0[v][env].bosses[boss] = {
        scenario: b.scenario, windowMs: b.windowMs, runs: runs.length, errors: b.runs.length - runs.length,
        fps: stat(fps), stepsPerSec: stat(stepsPerSec), tickDelta: stat(tickDelta), seconds: stat(runs.map((r) => r.seconds)),
        frameMsP50: stat(runs.map((r) => r.frameMs.p50)), frameMsP95: stat(runs.map((r) => r.frameMs.p95)), frameMsP99: stat(runs.map((r) => r.frameMs.p99)),
        drops: { gt25: stat(runs.map((r) => r.drops.gt25)), gt33: stat(runs.map((r) => r.drops.gt33)), gt50: stat(runs.map((r) => r.drops.gt50)), gt100: stat(runs.map((r) => r.drops.gt100)) },
        workAvg: stat(runs.map((r) => r.workMs.avg)), workP95: stat(runs.map((r) => r.workMs.p95)), workP99: stat(runs.map((r) => r.workMs.p99)), workMax: stat(runs.map((r) => r.workMs.max)),
        callsAvg: stat(runs.map((r) => r.calls.avg)), callsMax: stat(runs.map((r) => r.calls.max)),
        heapDelta: stat(runs.map((r) => r.heap.delta)), heapAfter: stat(runs.map((r) => r.heap.after)),
        peaks: { bullets: stat(runs.map((r) => r.peaks.bullets)), blades: stat(runs.map((r) => r.peaks.blades)), particles: stat(runs.map((r) => r.peaks.particles)), units: stat(runs.map((r) => r.peaks.units)), rotors: stat(runs.map((r) => r.peaks.rotors)), slashes: stat(runs.map((r) => r.peaks.slashes)), chainGears: stat(runs.map((r) => r.peaks.chainGears)) },
        audio: { decoded: stat(runs.map((r) => r.audioWindow.decoded)), activeSources: stat(runs.map((r) => r.audioWindow.activeSources)), ctxCreated: stat(runs.map((r) => r.audioWindow.ctxCreated)) },
        errors: runs.reduce((s, r) => s + r.errors.console.length + r.errors.page.length + r.errors.failedRequests.length + r.errors.dbRequests.length, 0),
        longTasks: stat(runs.map((r) => r.longTasks.length)),
      };
    }
  }
}

// ── P0 loading/entry ──
for (const v of ['v632', 'v636']) {
  summary.p0[v].entry = {};
  for (const env of ['desktop', 'mobile', 'lowend']) {
    const e = {};
    const init = rd(`entry/${v}/initial.${env}.json`);
    e.initial = {
      runs: init.runs.length,
      titleButtonClickableMs: init.summary.titleButtonClickableMs, dclMs: init.summary.dclMs, fcpMs: init.summary.fcpMs,
      jsFiles: init.summary.jsFiles, jsTransferBytes: init.summary.jsTransferBytes, jsDecodedBytes: init.summary.jsDecodedBytes, cssTransferBytes: init.summary.cssTransferBytes,
      titleBgmStartMs: init.summary.gestureToBgmStartMs, audioRequestToPlayMs: init.summary.audioRequestToPlayStartMs, titleBgmTransferBytes: init.summary.titleBgmTransferBytes,
    };
    for (const sc of ['immediate', 'preload', 'reentry']) {
      const doc = rd(`entry/${v}/mirror.${sc}.${env}.json`);
      e[sc] = { runs: doc.runs.length, clickToReadyMs: doc.summary.clickToReadyMs, pwClickToReadyMs: doc.summary.pwClickToReadyMs, selectToReadyMs: doc.summary.selectToReadyMs, reentryFirstClickToReadyMs: doc.summary.reentryFirstClickToReadyMs, startToFirstTickMs: doc.summary.startToFirstTickMs, newJsTransferBytes: doc.summary.newJsTransferBytes, bossBgmStartMs: doc.summary.bossBgmStartAfterClickMs };
    }
    const allErr = ['initial', 'immediate', 'preload', 'reentry'].reduce((s, sc) => { const f = sc === 'initial' ? `entry/${v}/initial.${env}.json` : `entry/${v}/mirror.${sc}.${env}.json`; const d = rd(f); return s + d.runs.reduce((a, r) => a + r.errors.console.length + r.errors.page.length + r.errors.dbWrites.length, 0); }, 0);
    e.errors = allErr;
    summary.p0[v].entry[env] = e;
  }
}

// ── P0 counter ──
for (const v of ['v632', 'v636']) {
  summary.p0[v].counter = {};
  for (const env of ['desktop', 'mobile', 'lowend']) {
    for (const sc of ['mirror-counter', 'chrono']) {
      const f = path.join(ROOT, 'counter', `${sc}-${env}-${v}.json`);
      if (!fs.existsSync(f)) continue;
      const d = JSON.parse(fs.readFileSync(f, 'utf8'));
      const ok = d.runs.filter((r) => r.summary && r.summary.counter);
      const g = (fn) => stat(ok.map(fn));
      summary.p0[v].counter[`${sc}-${env}`] = {
        runs: ok.length,
        counterFrames: g((r) => r.summary.counter.frames),
        counterEntryMs: g((r) => r.summary.timing.counterEntryMs),
        firstPerfectLabelMs: g((r) => r.summary.timing.firstPerfectLabelMs),
        labelTransitions: g((r) => r.summary.timing.labelTransitions),
        normalLabelFrames: g((r) => r.summary.timing.normalLabelFrames),
        perfectLabelFrames: g((r) => r.summary.timing.perfectLabelFrames),
        frameDurAvgMs: g((r) => r.summary.counter.frameDur.avg),
        frameDurP50Ms: g((r) => r.summary.counter.frameDur.p50),
        frameDurP99Ms: g((r) => r.summary.counter.frameDur.p99),
        drawTAvgMs: g((r) => r.summary.counter.drawT.avg),
        fillTextMsPerFrame: g((r) => r.summary.counter.fillTextMsPerFrame),
        fillTextCallsPerFrame: g((r) => r.summary.counter.fillTextCallsPerFrame),
        drawImageMsPerFrame: g((r) => r.summary.counter.drawImageMsPerFrame),
        drawImageCallsPerFrame: g((r) => r.summary.counter.drawImageCallsPerFrame),
        callsAvg: g((r) => r.summary.counter.callsAvg),
        over33ms: g((r) => r.summary.counter.frameOver33ms),
      };
    }
  }
}

// ── P0 audio ──
for (const v of ['v632', 'v636']) {
  summary.p0[v].audio = {};
  for (const env of ['desktop', 'mobile', 'lowend']) {
    for (const mode of ['boss', 'switch']) {
      const f = path.join(ROOT, 'audio', `${v}-${env}-${mode}.json`);
      if (!fs.existsSync(f)) continue;
      summary.p0[v].audio[`${env}-${mode}`] = JSON.parse(fs.readFileSync(f, 'utf8')).summary;
    }
  }
}

// ── P1 profiles ──
for (const f of fs.readdirSync(path.join(ROOT, 'p1', 'v636', 'p1'))) {
  if (!f.endsWith('.json')) continue;
  const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'p1', 'v636', 'p1', f), 'utf8'));
  const s = d.summary;
  summary.p1[s.scenario] = {
    boss: s.boss, frames: s.frames, seconds: s.seconds, fps: r2(s.frames / s.seconds), steps: s.steps.tickDelta, stepsPerSec: r2(s.steps.tickDelta / s.seconds),
    workAvg: s.workMs.avg, workP95: s.workMs.p95, workP99: s.workMs.p99, workMax: s.workMs.max, drawAvg: s.drawMs.avg, callsAvg: s.calls.avg, callsMax: s.calls.max,
    peaks: s.peaks, overlays: s.overlays, errors: s.errors ? s.errors.console.length + s.errors.page.length + s.errors.dbRequests.length : null,
  };
}

// ── P2 cache / lifecycle ──
const gearQa = JSON.parse(fs.readFileSync(path.join(ROOT, 'cache/gear-raster-cache-qa.json'), 'utf8'));
const counterQa = JSON.parse(fs.readFileSync(path.join(ROOT, 'cache/counter-cache-qa.json'), 'utf8'));
const caller = JSON.parse(fs.readFileSync(path.join(ROOT, 'cache/caller-state-probe.json'), 'utf8'));
const gearChecks = gearQa.summary?.checks ?? {};
summary.p2.cache = {
  gearRasterQa: { passed: Object.values(gearChecks).filter(Boolean).length, total: Object.keys(gearChecks).length, checks: gearChecks, afterFirstFrame: gearQa.normal?.afterFirstFrame, eviction: gearQa.normal?.eviction },
  counterCacheQa: { passed: counterQa.passed, failed: counterQa.failed, label8Bytes: counterQa.checks?.find((c) => /B1/.test(c.name))?.detail?.bytes ?? null, timeCacheBuilds: counterQa.checks?.find((c) => /B2/.test(c.name))?.detail?.builds ?? null },
  callerStateProbe: { passed: caller.passed ?? null, failed: caller.failed ?? null, bosses: caller.bosses ?? null, checks: caller.checks ?? null },
  theoreticalPixelBytes: { arena: 480 * 480 * 4, gearRaster: 163456, counterLabel: 124608, total: 480 * 480 * 4 + 163456 + 124608, mib: r2((480 * 480 * 4 + 163456 + 124608) / 1048576) },
};
summary.p2.lifecycle = {};
for (const env of ['desktop', 'mobile', 'lowend']) {
  const f = path.join(ROOT, 'lifecycle', `${env}.json`);
  if (!fs.existsSync(f)) continue;
  const d = JSON.parse(fs.readFileSync(f, 'utf8'));
  summary.p2.lifecycle[env] = {
    passed: d.summary.passed, failed: d.summary.failed, roundTrips: d.summary.roundTrips,
    heapSeries: d.summary.heapSeries, listenerSeries: d.summary.listenerSeries,
    activeSourceSeries: d.summary.activeSourceSeries, decodedTotal: d.summary.decodedTotal, buffersCollected: d.summary.buffersCollectedFinal,
    singleBossRepeat: d.special?.singleBossRepeat?.entries?.map((e) => e.heap) ?? null,
    practiceRepeat: d.special?.practiceRepeat?.trials?.map((e) => e.heap) ?? null,
    checks: d.checks?.map((c) => ({ name: c.name, ok: c.ok })),
    errors: d.errors, dbRequests: d.dbRequests?.length ?? null,
  };
}

// ── P3 visual ──
const vis = JSON.parse(fs.readFileSync(path.join(ROOT, 'visual/flicker-analysis.json'), 'utf8'));
const spinSum = JSON.parse(fs.readFileSync(path.join(ROOT, 'visual/spin-new-pixel-summary.json'), 'utf8'));
summary.p3 = { scenes: {}, spinNewPixelSummary: spinSum };
for (const [k, v] of Object.entries(vis.scenes)) {
  summary.p3.scenes[k] = {
    frames: v.frames, zonePixels: v.zonePixels,
    baseline: { transitions: v.gearZone.baseline.transitionsAll, motion: v.gearZone.baseline.motionExplained, inPlace: v.gearZone.baseline.inPlaceFixedLocation, share: v.gearZone.baseline.inPlaceShareOfTransitions },
    candidate: { transitions: v.gearZone.candidate.transitionsAll, motion: v.gearZone.candidate.motionExplained, inPlace: v.gearZone.candidate.inPlaceFixedLocation, share: v.gearZone.candidate.inPlaceShareOfTransitions },
    newPersistentPixels: v.newPersistentInPlace.candidateGe12BaselineLt8, lostPersistentPixels: v.newPersistentInPlace.baselineGe12CandidateLt8,
    first70New: v.first70Frames.newPersistentInPlace.candidateGe12BaselineLt8,
    simultaneousArea: v.simultaneousArea, coOccurrenceWithState: v.coOccurrenceWithState ?? null,
    reversalsInPlace: v.reversals.inPlaceOnly,
  };
}

// ── equiv ──
summary.equiv = JSON.parse(fs.readFileSync(path.join(ROOT, 'equiv/compare.json'), 'utf8'));

// ── errors across all p0 runs ──
let p0RunErrors = 0; let dbReq = 0;
for (const v of versions) for (const env of ['desktop', 'mobile', 'lowend']) {
  const file = path.join(ROOT, v, 'p0', `${env}.json`);
  if (!fs.existsSync(file)) continue;
  const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const b of Object.values(doc.bosses)) for (const r of b.runs) { p0RunErrors += (r.errors?.console?.length ?? 0) + (r.errors?.page?.length ?? 0) + (r.errors?.failedRequests?.length ?? 0); dbReq += r.errors?.dbRequests?.length ?? 0; }
}
summary.static = { p0RunErrors, p0DbRequests: dbReq };
fs.writeFileSync(path.join(ROOT, 'summary.json'), JSON.stringify(summary, null, 2));
console.log('summary written; p0 errors', p0RunErrors, 'db', dbReq);

// 콘솔 표
for (const v of versions) {
  console.log('\n###', v);
  for (const env of Object.keys(summary.p0[v]).filter((x) => ['desktop', 'mobile', 'lowend'].includes(x))) {
    for (const [boss, b] of Object.entries(summary.p0[v][env].bosses)) {
      console.log(`${env}/${boss}: fps ${b.fps.median} [${b.fps.min}..${b.fps.max}] · steps/s ${b.stepsPerSec.median} · p95 ${b.frameMsP95.median} p99 ${b.frameMsP99.median} · drops25/33/50 ${b.drops.gt25.median}/${b.drops.gt33.median}/${b.drops.gt50.median} · work ${b.workAvg.median}ms p99 ${b.workP99.median} · calls ${b.callsAvg.median} · heapΔ ${b.heapDelta.median} · err ${b.errors}`);
    }
  }
}
