/**
 * CMD-20261225-041 P0-A 분석 — F_normal vs A_normal 직접 비교 + A_recovered 첫 복구 프레임 비용.
 * 입력: docs/data/beta-644/release/p0/perf/{desktop,mobile,lowend}.json (p0aPerf.mjs 산출)
 * 출력: docs/data/beta-644/release/p0/perf/analysis.json
 */
import fs from 'node:fs';
import path from 'node:path';

const DIR = path.resolve(process.argv[2] ?? 'docs/data/beta-644/release/p0/perf');
const OUT = path.join(DIR, 'analysis.json');
const ENVS = ['desktop', 'mobile', 'lowend'];
const PATHS = ['F_normal', 'A_normal', 'A_recovered'];

function median(arr) {
  const s = arr.filter((v) => typeof v === 'number' && Number.isFinite(v)).sort((a, b) => a - b);
  if (!s.length) return null;
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : +((s[m - 1] + s[m]) / 2).toFixed(3);
}
const r2 = (v) => (typeof v === 'number' ? +v.toFixed(2) : null);
const r4 = (v) => (typeof v === 'number' ? +v.toFixed(4) : null);

function segStats(recs, segName) {
  const ss = recs.map((r) => r.segs?.[segName]).filter(Boolean);
  const pick = (fn) => median(ss.map(fn));
  const sum = (fn) => ss.reduce((a, s) => a + (fn(s) ?? 0), 0);
  return {
    runs: ss.length,
    fps: pick((s) => s.fps), stepsPerSec: pick((s) => s.stepsPerSec),
    frameP95: pick((s) => s.frameInterval?.p95), frameP99: pick((s) => s.frameInterval?.p99),
    over33: pick((s) => s.over33), over50: pick((s) => s.over50),
    over33Total: sum((s) => s.over33), over50Total: sum((s) => s.over50),
    rafDurP50: pick((s) => s.rafDur?.p50), rafDurP95: pick((s) => s.rafDur?.p95), rafDurP99: pick((s) => s.rafDur?.p99),
    rafDurMaxMedian: pick((s) => s.rafDur?.max),
    counterUiMsPerFrame: pick((s) => s.counterUiMsPerFrame),
    labelFillMsPerFrame: pick((s) => s.labelFillMsPerFrame),
    labelFillIdTotal: pick((s) => s.labelFillIdTotal), labelFillNonIdTotal: pick((s) => s.labelFillNonIdTotal),
    labelDrawNPerFrame: pick((s) => s.labelDrawNPerFrame),
    firstRecoveryDurMedian: pick((s) => s.firstRecoveryFrame?.frameDur),
    firstRecoveryDurs: ss.map((s) => s.firstRecoveryFrame?.frameDur ?? null),
    firstBuildDurMedian: pick((s) => s.firstBuildFrame?.frameDur),
    errors: recs.flatMap((r) => r.errors ?? []).filter(Boolean).length,
    runErrors: recs.filter((r) => r.error).length,
  };
}

const analysis = { cmd: 'CMD-20261225-043 P4 perf (F_normal=pre 96f96d6 dist vs A_normal=post B4a fix dist, A_recovered=post 1f shake recovery)', generatedAt: new Date().toISOString(), envs: {}, criteria: {}, summaries: [] };

for (const env of ENVS) {
  const f = path.join(DIR, `${env}.json`);
  if (!fs.existsSync(f)) continue;
  const rep = JSON.parse(fs.readFileSync(f, 'utf8'));
  const envOut = { envLabel: rep.envLabel, scenes: {} };
  for (const [scene, byPath] of Object.entries(rep.results ?? {})) {
    const segNames = [...new Set(PATHS.flatMap((p) => (byPath[p] ?? []).flatMap((r) => Object.keys(r.segs ?? {}))))];
    const sceneOut = {};
    for (const seg of segNames) {
      const st = {};
      for (const p of PATHS) st[p] = segStats(byPath[p] ?? [], seg);
      const F = st.F_normal; const A = st.A_normal;
      const delta = {
        fpsPct: F.fps && A.fps ? r2(((A.fps - F.fps) / F.fps) * 100) : null,
        stepsPerSecDelta: A.stepsPerSec != null && F.stepsPerSec != null ? r2(A.stepsPerSec - F.stepsPerSec) : null,
        frameP95Delta: A.frameP95 != null && F.frameP95 != null ? r2(A.frameP95 - F.frameP95) : null,
        frameP99Delta: A.frameP99 != null && F.frameP99 != null ? r2(A.frameP99 - F.frameP99) : null,
        rafDurP95Delta: A.rafDurP95 != null && F.rafDurP95 != null ? r2(A.rafDurP95 - F.rafDurP95) : null,
        counterUiMsDelta: A.counterUiMsPerFrame != null && F.counterUiMsPerFrame != null ? r4(A.counterUiMsPerFrame - F.counterUiMsPerFrame) : null,
        over33Delta: A.over33 != null && F.over33 != null ? A.over33 - F.over33 : null,
        over50Delta: A.over50 != null && F.over50 != null ? A.over50 - F.over50 : null,
      };
      sceneOut[seg] = { paths: st, deltaA_normal_vs_F_normal: delta };
      analysis.summaries.push({ env, scene, seg, ...delta, F_fps: F.fps, A_fps: A.fps, F_ui: F.counterUiMsPerFrame, A_ui: A.counterUiMsPerFrame, F_p95: F.frameP95, A_p95: A.frameP95, A_rec_firstRecoveryDur: st.A_recovered.firstRecoveryDurMedian });
    }
    envOut.scenes[scene] = sceneOut;
  }
  analysis.envs[env] = envOut;
}

// 집계 기준
const all = analysis.summaries;
const fpsDeltas = all.map((s) => s.fpsPct).filter((v) => v != null);
const worstFps = fpsDeltas.length ? fpsDeltas.reduce((a, b) => (b < a ? b : a)) : null;
const recDurs = [];
for (const env of ENVS) {
  const f = path.join(DIR, `${env}.json`);
  if (!fs.existsSync(f)) continue;
  const rep = JSON.parse(fs.readFileSync(f, 'utf8'));
  for (const [scene, byPath] of Object.entries(rep.results ?? {})) {
    for (const seg of ['seg1', 'seg2']) {
      for (const rec of byPath.A_recovered ?? []) {
        const fr = rec.segs?.[seg]?.firstRecoveryFrame;
        if (fr) recDurs.push({ env, scene, seg, round: rec.round, frameDur: fr.frameDur, index: fr.index });
      }
    }
  }
}
analysis.recoveryFrameCosts = {
  n: recDurs.length,
  over33: recDurs.filter((r) => r.frameDur > 33.34).length,
  over50: recDurs.filter((r) => r.frameDur > 50).length,
  max: recDurs.length ? Math.max(...recDurs.map((r) => r.frameDur)) : null,
  samples: recDurs,
};
analysis.criteria = {
  normalPathFpsDropUnder5Pct: worstFps != null ? worstFps > -5 : false,
  worstFpsPct: worstFps,
  normalPathOver50Total: all.reduce((a, s) => a + (s.over50Delta ?? 0), 0),
  normalPathOver33Total: all.reduce((a, s) => a + (s.over33Delta ?? 0), 0),
  firstRecoveryOver50: analysis.recoveryFrameCosts.over50,
  firstRecoveryOver33: analysis.recoveryFrameCosts.over33,
  firstRecoveryMax: analysis.recoveryFrameCosts.max,
};
fs.writeFileSync(OUT, `${JSON.stringify(analysis, null, 1)}\n`);
console.log('wrote', OUT);
console.log(JSON.stringify(analysis.criteria, null, 1));
for (const s of all) {
  console.log(`${s.env}/${s.scene}/${s.seg}: F_fps=${s.F_fps} A_fps=${s.A_fps} Δ=${s.fpsPct}% | p95 ${s.F_p95}→${s.A_p95} | over33Δ=${s.over33Delta} over50Δ=${s.over50Delta} | ui ${s.F_ui}→${s.A_ui}ms | A_rec firstRec=${s.A_rec_firstRecoveryDur}ms`);
}
