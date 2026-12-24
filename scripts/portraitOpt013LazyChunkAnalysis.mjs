/**
 * CMD-20261224-013 분석 — P3 후보 빌드(sourcemap)의 지연 청크별 원본 모듈 귀속.
 * 실행: node scripts/portraitOpt013LazyChunkAnalysis.mjs --map-dir /workspace/cmd013-evidence/p3-map/assets --out docs/data/portrait-opt-cmd013/analysis/p3-lazy-chunks.json
 */
import { SourceMapConsumer } from 'source-map-js';
import fs from 'node:fs';
import path from 'node:path';
function parseArgs(argv) { const a = {}; for (let i = 2; i < argv.length; i += 1) { const k = argv[i]; if (k.startsWith('--')) { const n = argv[i + 1]; if (n === undefined || n.startsWith('--')) a[k.slice(2)] = true; else { a[k.slice(2)] = n; i += 1; } } } return a; }
const args = parseArgs(process.argv);
const MAP_DIR = path.resolve(args['map-dir']);
const OUT = path.resolve(args.out ?? 'docs/data/portrait-opt-cmd013/analysis/p3-lazy-chunks.json');
function normSource(s) { const i = s.indexOf('/src/'); if (i >= 0) return s.slice(i + 1); const j = s.indexOf('/node_modules/'); if (j >= 0) return s.slice(j + 1); return s; }
const report = { generatedAt: new Date().toISOString(), mapDir: MAP_DIR, chunks: [] };
for (const f of fs.readdirSync(MAP_DIR).filter((x) => x.endsWith('.js.map')).sort()) {
  const map = JSON.parse(fs.readFileSync(path.join(MAP_DIR, f), 'utf8'));
  const jsName = f.replace(/\.map$/, '');
  const jsPath = path.join(MAP_DIR, jsName);
  const jsStat = fs.existsSync(jsPath) ? fs.statSync(jsPath).size : null;
  const consumer = new SourceMapConsumer(map);
  const lines = jsStat != null ? fs.readFileSync(jsPath, 'utf8').split('\n').filter((l) => !/^\/\/# sourceMappingURL=/.test(l)) : [];
  const byLine = new Map();
  consumer.eachMapping((m) => { if (m.source == null) return; if (!byLine.has(m.generatedLine)) byLine.set(m.generatedLine, []); byLine.get(m.generatedLine).push({ col: m.generatedColumn, source: m.source }); });
  const attr = new Map();
  const add = (src, text) => { if (!text.length) return; const k = normSource(src); const cur = attr.get(k) ?? { generatedChars: 0, generatedBytes: 0 }; cur.generatedChars += text.length; cur.generatedBytes += Buffer.byteLength(text, 'utf8'); attr.set(k, cur); };
  for (let li = 0; li < lines.length; li += 1) {
    const line = lines[li];
    const segs = (byLine.get(li + 1) ?? []).slice().sort((a, b) => a.col - b.col);
    if (!segs.length) { add('(unmapped)', line); continue; }
    const dedup = []; for (const s of segs) if (!dedup.length || dedup[dedup.length - 1].col !== s.col) dedup.push(s);
    let cursor = 0;
    for (let i = 0; i < dedup.length; i += 1) {
      const start = Math.max(0, Math.min(line.length, dedup[i].col));
      const end = i + 1 < dedup.length ? Math.max(start, Math.min(line.length, dedup[i + 1].col)) : line.length;
      if (start > cursor) add(dedup[i].source, line.slice(cursor, start));
      add(dedup[i].source, line.slice(start, end));
      cursor = end;
    }
    if (cursor < line.length) add(dedup[dedup.length - 1].source, line.slice(cursor));
  }
  const modules = [...attr.entries()].map(([source, v]) => ({ source, generatedBytes: v.generatedBytes })).sort((a, b) => b.generatedBytes - a.generatedBytes);
  report.chunks.push({ chunk: jsName, jsBytesNoMapComment: jsStat, jsBytesDist: null, appModules: modules.filter((m) => m.source.startsWith('src/')) });
}
fs.writeFileSync(OUT, `${JSON.stringify(report, null, 2)}\n`);
for (const c of report.chunks) console.log(c.chunk, '\n  ' + c.appModules.map((m) => `${m.generatedBytes} ${m.source}`).join('\n  '));
console.log('written', OUT);
