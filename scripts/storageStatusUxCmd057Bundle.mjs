/**
 * CMD-20261225-057 — 번들 증가량·음원 SHA·Glitch/Root 스캔·불변 파일 증거.
 * BASE_DIST=.tmp-test/baseline-dist (db61d1f env-less) vs dist (수정 후 env-less).
 * 결과: docs/data/records-storage-status-ux-cmd057/bundle.json
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, basename } from 'node:path';
import { gzipSync } from 'node:zlib';
import { execFileSync } from 'node:child_process';

const BASE = '.tmp-test/baseline-dist';
const CAND = 'dist';
const OUT = 'docs/data/records-storage-status-ux-cmd057/bundle.json';
const sha = (b) => createHash('sha256').update(b).digest('hex');
const info = (file) => { const b = readFileSync(file); return { file: basename(file), bytes: b.length, gzip: gzipSync(b, { level: 9 }).length, sha256: sha(b) }; };
const prefix = (dir) => {
  const map = {};
  for (const f of readdirSync(join(dir, 'assets'))) {
    const key = f.replace(/-[A-Za-z0-9_-]{8}\.(js|css)$/, '.$1');
    map[key] = info(join(dir, 'assets', f));
  }
  return map;
};
const baseMap = prefix(BASE);
const candMap = prefix(CAND);
const bundle = {};
for (const key of Array.from(new Set([...Object.keys(baseMap), ...Object.keys(candMap)])).sort()) {
  const b = baseMap[key] ?? null; const c = candMap[key] ?? null;
  bundle[key] = { base: b, cand: c, deltaBytes: (c?.bytes ?? 0) - (b?.bytes ?? 0), deltaGzip: (c?.gzip ?? 0) - (b?.gzip ?? 0) };
}
const baseIndex = baseMap['index.js'].bytes; const candIndex = candMap['index.js'].bytes;
const audio = {};
for (const name of ['chrono', 'gearknight', 'mirror', 'title', 'void']) {
  const b = readFileSync(join('public', 'audio', `${name}.mp3`));
  audio[name] = { sha256: sha(b), bytes: b.length };
}
const audioUnchanged = ['chrono', 'gearknight', 'mirror', 'title', 'void'].every((n) => {
  const base = execFileSync('git', ['show', `db61d1f:public/audio/${n}.mp3`], { maxBuffer: 64 * 1024 * 1024 });
  return sha(base) === audio[n].sha256;
});
// Glitch/Root 신규 노출 0 — 소스·dist 에서 미출시 보스 UI/자산 추가 없음(기존 주석·타입 참조는 제외하고 신규 라인 diff 로 확인)
const diff = execFileSync('git', ['diff', 'db61d1f..HEAD', '--', 'src', 'public', 'index.html'], { encoding: 'utf8' });
const glitchRootAddedLines = diff.split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++') && /glitch|Glitch|root|Root/.test(l));
const deps = JSON.parse(readFileSync('package.json', 'utf8'));
const out = {
  cmd: 'CMD-20261225-057',
  at: new Date().toISOString(),
  base: { dist: BASE, index: baseMap['index.js'] },
  cand: { dist: CAND, index: candMap['index.js'] },
  initialJs: { baseBytes: baseIndex, candBytes: candIndex, deltaBytes: candIndex - baseIndex, deltaPct: Number(((candIndex - baseIndex) / baseIndex * 100).toFixed(3)), deltaGzip: candMap['index.js'].gzip - baseMap['index.js'].gzip, budgetBytes: 1536, withinBudget: candIndex - baseIndex <= 1536 },
  bundle,
  audio5: { unchanged: audioUnchanged, files: audio },
  glitchRootScan: { addedLinesInDiff: glitchRootAddedLines.length, addedLines: glitchRootAddedLines.slice(0, 10) },
  dependencies: { dependencies: Object.keys(deps.dependencies).length, devDependencies: Object.keys(deps.devDependencies).length },
  note: 'gzip 은 node zlib gzipSync level 9 로 baseline·수정 후 동일 방법 측정.',
};
writeFileSync(OUT, JSON.stringify(out, null, 2));
console.log(JSON.stringify({ initialJs: out.initialJs, audioUnchanged, glitchRootAddedLines: glitchRootAddedLines.length, deps: out.dependencies }, null, 2));
console.log(Object.entries(bundle).map(([k, v]) => `${k}: ${v.base?.bytes ?? '-'} -> ${v.cand?.bytes ?? '-'} (${v.deltaBytes >= 0 ? '+' : ''}${v.deltaBytes})`).join('\n'));
