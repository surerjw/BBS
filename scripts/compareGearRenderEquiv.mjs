/**
 * CMD-20261225-008 P3 — 게임 동등성 캡처 비교(기준선 vs 후보).
 * 실행 예: node scripts/compareGearRenderEquiv.mjs --base .../equiv-game/baseline --cand .../equiv-game/ab --out .../compare-ab.json
 */
import fs from 'node:fs';
import path from 'node:path';

const args = {};
for (let i = 2; i < process.argv.length; i += 1) {
  const k = process.argv[i];
  if (!k.startsWith('--')) continue;
  const next = process.argv[i + 1];
  if (next === undefined || next.startsWith('--')) args[k.slice(2)] = true;
  else { args[k.slice(2)] = next; i += 1; }
}
const b = JSON.parse(fs.readFileSync(path.join(args.base, 'result.json'), 'utf8'));
const c = JSON.parse(fs.readFileSync(path.join(args.cand, 'result.json'), 'utf8'));

const ck = new Map(c.captures.map((x) => [`${x.scenario}|${x.tickWanted}`, x]));
let exact = 0; const pixelDiffs = []; const stateDiffs = [];
const callAgg = {};
for (const x of b.captures) {
  const key = `${x.scenario}|${x.tickWanted}`;
  const y = ck.get(key);
  if (!y) { pixelDiffs.push({ scenario: x.scenario, tickWanted: x.tickWanted, reason: 'missing' }); continue; }
  if (x.pngSha256 === y.pngSha256) exact += 1;
  else pixelDiffs.push({ scenario: x.scenario, tickWanted: x.tickWanted, reason: 'sha256', base: x.pngSha256, cand: y.pngSha256, baseBytes: x.pngBytes, candBytes: y.pngBytes, nonTransparent: [x.nonTransparent, y.nonTransparent], sumRGB: [x.sumRGB, y.sumRGB] });
  if (JSON.stringify(x.state) !== JSON.stringify(y.state)) stateDiffs.push({ scenario: x.scenario, tickWanted: x.tickWanted });
  const sc = x.scenario.replace(/-first$|-second$/, '');
  const a = callAgg[sc] || (callAgg[sc] = { base: 0, cand: 0, n: 0 });
  if (x.frameCalls != null && y.frameCalls != null) { a.base += x.frameCalls; a.cand += y.frameCalls; a.n += 1; }
}
const scenarioKeys = Object.keys(b.scenarios);
const digestDiffs = scenarioKeys.filter((k) => {
  const bd = b.scenarios[k]?.digest; const cd = c.scenarios[k]?.digest;
  return !bd || !cd || bd.sha256 !== cd.sha256 || bd.ticks !== cd.ticks;
});
const titleKey = (t) => `${t.scenario}|${t.frames}`;
const cTitle = new Map(c.titlePortrait.map((t) => [titleKey(t), t]));
let titleExact = 0; const titleDiffs = [];
for (const t of b.titlePortrait) {
  const y = cTitle.get(titleKey(t));
  if (y && y.rgbaSha256 === t.rgbaSha256 && y.pngSha256 === t.pngSha256) titleExact += 1;
  else titleDiffs.push({ scenario: t.scenario, frames: t.frames });
}
const calls = Object.fromEntries(Object.entries(callAgg).map(([k, v]) => [k, { baseAvg: +(v.base / Math.max(1, v.n)).toFixed(1), candAvg: +(v.cand / Math.max(1, v.n)).toFixed(1), delta: +(v.cand / Math.max(1, v.n) - v.base / Math.max(1, v.n)).toFixed(1), n: v.n }]));
const doc = {
  generatedAt: new Date().toISOString(),
  baseLabel: b.label, candLabel: c.label,
  capturesTotal: b.captures.length, capturesExact: exact, pixelDiffs, stateDiffsCount: stateDiffs.length, stateDiffs: stateDiffs.slice(0, 20),
  scenariosTotal: scenarioKeys.length, digestDiffs,
  titleTotal: b.titlePortrait.length, titleExact, titleDiffs,
  calls,
  errors: { base: b.consoleErrors.length + b.pageErrors.length + b.failedRequests.length + b.dbWrites.length, cand: c.consoleErrors.length + c.pageErrors.length + c.failedRequests.length + c.dbWrites.length },
};
fs.writeFileSync(args.out, `${JSON.stringify(doc, null, 2)}\n`);
console.log(`${b.label}->${c.label}: captures ${exact}/${b.captures.length} exact · stateDiffs ${stateDiffs.length} · digest ${scenarioKeys.length - digestDiffs.length}/${scenarioKeys.length} · title ${titleExact}/${b.titlePortrait.length}`);
const pick = ['practice-rotor-enhanced', 'practice-throw-enhanced', 'practice-slash-enhanced', 'practice-chain-enhanced', 'playtest-12', 'diff-impossible', 'endless-mode'];
for (const k of pick) if (calls[k]) console.log(`  ${k}: calls ${calls[k].baseAvg} -> ${calls[k].candAvg} (${calls[k].delta})`);
