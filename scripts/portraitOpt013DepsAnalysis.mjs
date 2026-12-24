/**
 * CMD-20261224-004 P2 — BossPortrait / mirrorBattleFlow 의존성·용량 분석(코드 변경 0, 분석만).
 *
 * 실행
 *   node scripts/perfOpt622bChunkAnalysis.mjs \
 *     --map /workspace/tmp-perf-b/dist-map-b/assets/index-CcQXxFZK.js.map \
 *     --js /workspace/tmp-perf-b/dist-map-b/assets/index-CcQXxFZK.js \
 *     --prod-js dist/assets/index-CcQXxFZK.js \
 *     --out docs/data/portrait-opt-cmd013/analysis/baseline-deps.json
 *
 * - `vite build --sourcemap`의 index 청크 소스맵으로 생성 코드 바이트를 원본 모듈별로 귀속한다.
 * - esbuild metafile(정적 import graph)로 TitleScreen → BossPortrait / mirrorBattleFlow 두 정적 엣지를
 *   끊었다고 가정한 뒤 index 정적 클로저에서 빠지는 모듈을 산정한다.
 * - 절감 gzip은 index 코드에서 해당 모듈 귀속 구간을 잘라낸 문자열을 gzip해 추정한다(실제 리팩터링 아님).
 */
import { build } from 'esbuild';
import { SourceMapConsumer } from 'source-map-js';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i += 1) {
    const k = argv[i];
    if (k.startsWith('--')) { const next = argv[i + 1]; if (next === undefined || next.startsWith('--')) args[k.slice(2)] = true; else { args[k.slice(2)] = next; i += 1; } }
  }
  return args;
}
const args = parseArgs(process.argv);
const MAP_PATH = path.resolve(args.map);
const JS_PATH = path.resolve(args.js);
const PROD_JS = args['prod-js'] ? path.resolve(args['prod-js']) : null;
const OUT = path.resolve(REPO_ROOT, args.out ?? 'docs/data/portrait-opt-cmd013/analysis/baseline-deps.json');

// ───────────────── 1. 소스맵 귀속 ─────────────────
const jsCode = fs.readFileSync(JS_PATH, 'utf8');
const rawLines = jsCode.split('\n');
// 소스맵 주석 줄은 배포 번들(비-sourcemap)에 없다 — 용량 비교에서 제외.
const lines = rawLines.filter((l) => !/^\/\/# sourceMappingURL=/.test(l));
const cleanJs = lines.join('\n');
const map = JSON.parse(fs.readFileSync(MAP_PATH, 'utf8'));
const consumer = new SourceMapConsumer(map);
const byLine = new Map();
consumer.eachMapping((m) => {
  if (m.source == null) return;
  if (!byLine.has(m.generatedLine)) byLine.set(m.generatedLine, []);
  byLine.get(m.generatedLine).push({ col: m.generatedColumn, source: m.source });
});

function normSource(s) {
  const i = s.indexOf('/src/');
  if (i >= 0) return s.slice(i + 1);
  const j = s.indexOf('/node_modules/');
  if (j >= 0) return s.slice(j + 1);
  return s;
}
const attr = new Map(); // source -> { chars, bytes }
const lineRanges = []; // [{lineNo, ranges:[{start,end,source}]}]
function add(source, text) {
  if (!text.length) return;
  const key = normSource(source);
  const cur = attr.get(key) ?? { generatedChars: 0, generatedBytes: 0 };
  cur.generatedChars += text.length;
  cur.generatedBytes += Buffer.byteLength(text, 'utf8');
  attr.set(key, cur);
}
for (let li = 0; li < lines.length; li += 1) {
  const line = lines[li];
  const segs = (byLine.get(li + 1) ?? []).slice().sort((a, b) => a.col - b.col);
  const ranges = [];
  if (!segs.length) {
    add('(unmapped)', line);
    ranges.push({ start: 0, end: line.length, source: '(unmapped)' });
  } else {
    const dedup = [];
    for (const s of segs) if (!dedup.length || dedup[dedup.length - 1].col !== s.col) dedup.push(s);
    let cursor = 0;
    for (let i = 0; i < dedup.length; i += 1) {
      const start = Math.max(0, Math.min(line.length, dedup[i].col));
      const end = i + 1 < dedup.length ? Math.max(start, Math.min(line.length, dedup[i + 1].col)) : line.length;
      const src = normSource(dedup[i].source);
      if (start > cursor) {
        // 줄 첫 매핑 이전 공백/코드 → 첫 매핑 소스에 귀속
        add(dedup[i].source, line.slice(cursor, start));
        ranges.push({ start: cursor, end: start, source: src });
      }
      add(dedup[i].source, line.slice(start, end));
      ranges.push({ start, end, source: src });
      cursor = end;
    }
    if (cursor < line.length) {
      add(dedup[dedup.length - 1].source, line.slice(cursor));
      ranges.push({ start: cursor, end: line.length, source: normSource(dedup[dedup.length - 1].source) });
    }
  }
  lineRanges.push(ranges);
}

const attribution = [...attr.entries()].map(([source, v]) => ({ source, ...v })).sort((a, b) => b.generatedBytes - a.generatedBytes);
const totalGeneratedBytes = attribution.reduce((s, x) => s + x.generatedBytes, 0);

// ───────────────── 2. esbuild metafile 정적 import 그래프 ─────────────────
const esb = await build({
  absWorkingDir: REPO_ROOT,
  entryPoints: ['src/main.tsx'],
  bundle: true,
  write: false,
  metafile: true,
  format: 'esm',
  splitting: true,
  outdir: '/workspace/cmd013-evidence/esbuild-out',
  jsx: 'automatic',
  loader: { '.css': 'css' },
  define: { 'import.meta.env.BASE_URL': '"/BBS/"' },
  logLevel: 'silent',
});
const inputs = esb.metafile.inputs;
function staticImportsOf(mod) {
  return (inputs[mod]?.imports ?? []).filter((i) => i.kind === 'import-statement' || i.kind === 'import-rule').map((i) => i.path);
}
function closureFrom(start, skipEdges = []) {
  const visited = new Set();
  const stack = [start];
  while (stack.length) {
    const cur = stack.pop();
    if (visited.has(cur)) continue;
    visited.add(cur);
    for (const next of staticImportsOf(cur)) {
      if (skipEdges.some((e) => e.from === cur && e.to === next)) continue;
      if (!inputs[next]) continue;
      stack.push(next);
    }
  }
  return visited;
}
const TITLE = 'src/components/TitleScreen.tsx';
const EDGE_PORTRAIT = { from: TITLE, to: 'src/components/BossPortrait.tsx' };
const EDGE_MIRROR_FLOW = { from: TITLE, to: 'src/game/mirrorBattleFlow.ts' };
const currentClosure = closureFrom('src/main.tsx');
const reducedPortrait = closureFrom('src/main.tsx', [EDGE_PORTRAIT]);
const reducedMirrorFlow = closureFrom('src/main.tsx', [EDGE_MIRROR_FLOW]);
const reducedBoth = closureFrom('src/main.tsx', [EDGE_PORTRAIT, EDGE_MIRROR_FLOW]);
const diffSet = (a, b) => [...a].filter((x) => !b.has(x)).sort();

// index 청크에 실제 귀속된 앱(src) 모듈만 보기
const attrBySource = new Map(attr.entries());
function bytesOfModules(mods) {
  let bytes = 0;
  const detail = [];
  for (const m of mods) {
    const a = attrBySource.get(m);
    if (!a) continue;
    bytes += a.generatedBytes;
    detail.push({ module: m, generatedBytes: a.generatedBytes, sourceFileBytes: inputs[m]?.bytes ?? null });
  }
  return { bytes, detail };
}

// ───────────────── 3. 모듈 귀속 구간 제거 후 gzip 추정 ─────────────────
function stripModules(removeSet) {
  const out = [];
  for (let li = 0; li < lines.length; li += 1) {
    const line = lines[li];
    const ranges = lineRanges[li];
    let kept = '';
    let cursor = 0;
    for (const r of ranges) {
      if (r.start > cursor) kept += line.slice(cursor, r.start);
      if (!removeSet.has(r.source)) kept += line.slice(r.start, r.end);
      cursor = Math.max(cursor, r.end);
    }
    if (cursor < line.length) kept += line.slice(cursor);
    out.push(kept);
  }
  return out.join('\n');
}
const baselines = {
  sourcemapJsBytes: Buffer.byteLength(jsCode, 'utf8'),
  prodJsBytes: PROD_JS && fs.existsSync(PROD_JS) ? fs.statSync(PROD_JS).size : null,
  cleanJsBytes: Buffer.byteLength(cleanJs, 'utf8'),
  cleanJsGzipBytes: zlib.gzipSync(Buffer.from(cleanJs, 'utf8')).length,
};
function estimate(removeSet, label) {
  const stripped = stripModules(removeSet);
  const strippedBuf = Buffer.from(stripped, 'utf8');
  const gz = zlib.gzipSync(strippedBuf).length;
  return {
    label,
    removedModules: [...removeSet].sort(),
    removedGeneratedBytes: baselines.cleanJsBytes - strippedBuf.length,
    strippedRawBytes: strippedBuf.length,
    strippedGzipBytes: gz,
    estimatedGzipSavingsBytes: baselines.cleanJsGzipBytes - gz,
    estimatedRawSavingsPct: Math.round(((baselines.cleanJsBytes - strippedBuf.length) / baselines.cleanJsBytes) * 1000) / 10,
    estimatedGzipSavingsPct: Math.round(((baselines.cleanJsGzipBytes - gz) / baselines.cleanJsGzipBytes) * 1000) / 10,
  };
}

const removedPortrait = diffSet(currentClosure, reducedPortrait);
const removedMirrorFlow = diffSet(currentClosure, reducedMirrorFlow);
const removedBoth = diffSet(currentClosure, reducedBoth);

const appModulesInIndex = attribution.filter((a) => a.source.startsWith('src/'));
const report = {
  generatedAt: new Date().toISOString(),
  inputs: { map: MAP_PATH, js: JS_PATH, prodJs: PROD_JS, repoRoot: REPO_ROOT },
  baselines,
  indexChunkModuleCount: attribution.length,
  indexChunkAttributedBytes: totalGeneratedBytes,
  appModulesInIndex,
  engineCoreInIndex: appModulesInIndex.filter((a) => /^src\/game\/(mirrorBoss|gearKnightRender|render|voidBoss|mirrorRender|gearkNight|gearknight|voidRender|mirrorBattleFlow|effects|gearknight?)\.ts$/.test(a.source)),
  graph: {
    currentStaticClosureCount: currentClosure.size,
    bossPortraitDirectImports: staticImportsOf('src/components/BossPortrait.tsx'),
    mirrorBattleFlowDirectImports: staticImportsOf('src/game/mirrorBattleFlow.ts'),
    removedIfTitleScreenToBossPortraitCut: removedPortrait,
    removedIfTitleScreenToMirrorBattleFlowCut: removedMirrorFlow,
    removedIfBothCut: removedBoth,
    bytesIfPortraitCut: bytesOfModules(removedPortrait),
    bytesIfMirrorFlowCut: bytesOfModules(removedMirrorFlow),
    bytesIfBothCut: bytesOfModules(removedBoth),
  },
  estimates: {
    cutPortraitOnly: estimate(new Set(removedPortrait), 'TitleScreen → BossPortrait 정적 import 제거(+초상화 전용 청크로 분리 가정)'),
    cutMirrorFlowOnly: estimate(new Set(removedMirrorFlow), 'TitleScreen → mirrorBattleFlow 정적 import 제거(상수 별도 모듈로 분리 가정)'),
    cutBoth: estimate(new Set(removedBoth), '두 정적 import 모두 제거 가정'),
  },
  caveats: [
    '실제 리팩터링은 하지 않았다 — 정적 그래프 + 소스맵 귀속 + 잘라낸 문자열 gzip 추정치다.',
    'BossPortrait만 동적 청크로 옮기면 전투 엔진 모듈(render·gearKnightRender·voidRender·mirrorRender·mirrorBoss)이 청크 경계를 어떻게 나누든 전투 청크/공유 청크로 이동한다. 초상화가 타이틀에서 즉시 그려지므로 실제로는 타이틀 첫 페인트 후 비동기 로드(지연 파싱)가 되며, 다운로드 총량이 줄지는 않는다.',
    '반대로 초상화 전용 그리기 코드만 별도 모듈로 복제·분리하는 방향은 전투 렌더러를 복제하지 않기 위한 설계 검토가 필요하다(GPT 지침: 초상화 시각 품질 저하·전투 렌더러 복제 금지).',
  ],
};

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, `${JSON.stringify(report, null, 2)}\n`, 'utf8');

console.log('=== baselines ===');
console.log(JSON.stringify(baselines, null, 2));
console.log('=== app modules in index (generated bytes) ===');
for (const a of appModulesInIndex) console.log(`${String(a.generatedBytes).padStart(8)}  ${a.source}`);
console.log('=== top node_modules ===');
for (const a of attribution.filter((x) => x.source.startsWith('node_modules/')).slice(0, 8)) console.log(`${String(a.generatedBytes).padStart(8)}  ${a.source}`);
console.log('=== removed if cut ===');
console.log('portrait only:', JSON.stringify(removedPortrait));
console.log('mirrorFlow only:', JSON.stringify(removedMirrorFlow));
console.log('both:', JSON.stringify(removedBoth));
console.log('=== estimates ===');
console.log(JSON.stringify(report.estimates, null, 2));
console.log(`written: ${OUT}`);
