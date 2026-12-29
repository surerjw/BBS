/**
 * CMD-20261225-049 P1 분석 — 환경별 Beta 6.4.5 vs Beta 6.4.6 5회 교대 측정 중앙값·분포·5% 악화 판정.
 * 실행: node scripts/beta646InitialLoadAnalyze.mjs [--dir docs/data/beta-646/release/p1]
 */
import fs from 'node:fs';
import path from 'node:path';

const argIdx = process.argv.indexOf('--dir');
const DIR = path.resolve(argIdx >= 0 ? process.argv[argIdx + 1] : 'docs/data/beta-646/release/p1');
const ENVS = ['desktop', 'mobile', 'lowend', 'tablet', 'largefont'];

const median = (arr) => {
  const s = [...arr].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const r1 = (x) => Math.round(x * 10) / 10;

const summary = { generatedAt: new Date().toISOString(), envs: {}, flagged: [], thresholds: { degradePct: 5 } };
for (const env of ENVS) {
  const file = path.join(DIR, `${env}.json`);
  if (!fs.existsSync(file)) { summary.envs[env] = { missing: true }; continue; }
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  const byBuild = { base: [], cand: [] };
  for (const m of data.measurements) if (m.ok) byBuild[m.build].push(m);
  const metrics = ['titleInteractiveMs', 'practiceEntryMs', 'battleEntryMs', 'dclMs', 'loadMs'];
  const fpsKeys = ['practiceFrames', 'battleFrames'];
  const envOut = {
    label: data.label, baseline: data.baseline, candidate: data.candidate,
    okRuns: { base: byBuild.base.length, cand: byBuild.cand.length },
    metrics: {}, fps: {}, layout: { pass: data.layout.checks.filter((c) => c.ok).length, total: data.layout.checks.length, failed: data.layout.failed },
    flags: [],
  };
  for (const key of metrics) {
    const b = byBuild.base.map((m) => m[key]).filter((v) => typeof v === 'number');
    const c = byBuild.cand.map((m) => m[key]).filter((v) => typeof v === 'number');
    if (!b.length || !c.length) continue;
    const bm = median(b); const cm = median(c);
    const deltaPct = bm > 0 ? ((cm - bm) / bm) * 100 : 0;
    envOut.metrics[key] = {
      base: { runs: b, median: r1(bm), min: r1(Math.min(...b)), max: r1(Math.max(...b)) },
      cand: { runs: c, median: r1(cm), min: r1(Math.min(...c)), max: r1(Math.max(...c)) },
      deltaPct: r1(deltaPct),
      worse5Pct: deltaPct >= 5,
    };
    if (deltaPct >= 5) envOut.flags.push(`${key} 중앙값 +${r1(deltaPct)}% (${r1(bm)}→${r1(cm)}ms)`);
  }
  for (const key of fpsKeys) {
    const b = byBuild.base.map((m) => m[key]?.fps).filter((v) => typeof v === 'number');
    const c = byBuild.cand.map((m) => m[key]?.fps).filter((v) => typeof v === 'number');
    if (!b.length || !c.length) continue;
    const bm = median(b); const cm = median(c);
    const deltaPct = bm > 0 ? ((cm - bm) / bm) * 100 : 0;
    const p95b = byBuild.base.map((m) => m[key]?.p95); const p95c = byBuild.cand.map((m) => m[key]?.p95);
    const o33b = byBuild.base.reduce((s, m) => s + (m[key]?.over33 ?? 0), 0); const o33c = byBuild.cand.reduce((s, m) => s + (m[key]?.over33 ?? 0), 0);
    const o50b = byBuild.base.reduce((s, m) => s + (m[key]?.over50 ?? 0), 0); const o50c = byBuild.cand.reduce((s, m) => s + (m[key]?.over50 ?? 0), 0);
    envOut.fps[key] = {
      base: { fpsRuns: b, fpsMedian: r1(bm), p95Runs: p95b, over33Total: o33b, over50Total: o50b },
      cand: { fpsRuns: c, fpsMedian: r1(cm), p95Runs: p95c, over33Total: o33c, over50Total: o50c },
      deltaPct: r1(deltaPct),
      worse5Pct: deltaPct <= -5,
    };
    if (deltaPct <= -5) envOut.flags.push(`${key} FPS 중앙값 ${r1(deltaPct)}% (${r1(bm)}→${r1(cm)})`);
  }
  envOut.layoutOk = envOut.layout.failed.length === 0;
  if (!envOut.layoutOk) envOut.flags.push(`layout FAIL: ${envOut.layout.failed.join(', ')}`);
  summary.envs[env] = envOut;
  if (envOut.flags.length) summary.flagged.push({ env, flags: envOut.flags });
}
summary.anyFlagged = summary.flagged.length > 0;
fs.writeFileSync(path.join(DIR, 'summary.json'), JSON.stringify(summary, null, 2));
for (const env of ENVS) {
  const e = summary.envs[env];
  if (!e || e.missing) { console.log(env, 'missing'); continue; }
  const m = e.metrics; const f = e.fps;
  console.log(`${env}: title ${m.titleInteractiveMs?.base.median}→${m.titleInteractiveMs?.cand.median}ms (${m.titleInteractiveMs?.deltaPct}%) · practice ${m.practiceEntryMs?.base.median}→${m.practiceEntryMs?.cand.median}ms (${m.practiceEntryMs?.deltaPct}%) · battle ${m.battleEntryMs?.base.median}→${m.battleEntryMs?.cand.median}ms (${m.battleEntryMs?.deltaPct}%) · pFps ${f.practiceFrames?.base.fpsMedian}→${f.practiceFrames?.cand.fpsMedian} (${f.practiceFrames?.deltaPct}%) · bFps ${f.battleFrames?.base.fpsMedian}→${f.battleFrames?.cand.fpsMedian} (${f.battleFrames?.deltaPct}%) · layout ${e.layout.pass}/${e.layout.total} · flags ${e.flags.length ? e.flags.join(' | ') : 'none'}`);
}
console.log('anyFlagged', summary.anyFlagged);
