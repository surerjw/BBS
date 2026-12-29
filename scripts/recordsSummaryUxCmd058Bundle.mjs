/**
 * CMD-20261225-058 P4 — 번들 증가량(라이브 Beta 6.5.0 · RC-03 · RC-01 후보 삼중 비교)·음원 SHA·Glitch/Root 스캔·불변 파일 증거.
 *   .tmp-test/baseline-dist = db61d1f env-less (Beta 6.5.0 Vercel 번들 302,842 B)
 *   .tmp-test/rc03-dist     = RC-03 승인 후보 36edbc9 빌드 (303,647 B)
 *   dist                    = RC-01 후보 (0227dba)
 * 결과: docs/data/records-summary-ux-cmd058/bundle.json · baseline/dist-baselines.json
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, basename } from 'node:path';
import { gzipSync } from 'node:zlib';
import { execFileSync } from 'node:child_process';

const LIVE = '.tmp-test/baseline-dist';
const RC03 = '.tmp-test/rc03-dist';
const CAND = 'dist';
const OUT = 'docs/data/records-summary-ux-cmd058/bundle.json';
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
const liveMap = prefix(LIVE); const rc03Map = prefix(RC03); const candMap = prefix(CAND);
const keys = Array.from(new Set([...Object.keys(candMap), ...Object.keys(rc03Map), ...Object.keys(liveMap)])).sort();
const chunks = {};
for (const key of keys) {
  const l = liveMap[key] ?? null; const r = rc03Map[key] ?? null; const c = candMap[key] ?? null;
  chunks[key] = {
    live: l, rc03: r, cand: c,
    rc01DeltaBytes: (c?.bytes ?? 0) - (r?.bytes ?? 0),
    rc01DeltaGzip: (c?.gzip ?? 0) - (r?.gzip ?? 0),
    cumulativeDeltaBytes: (c?.bytes ?? 0) - (l?.bytes ?? 0),
  };
}
const audio = {};
for (const name of ['chrono', 'gearknight', 'mirror', 'title', 'void']) {
  const b = readFileSync(join('public', 'audio', `${name}.mp3`));
  audio[name] = { sha256: sha(b), bytes: b.length };
}
const audioUnchanged = ['chrono', 'gearknight', 'mirror', 'title', 'void'].every((n) => {
  const base = execFileSync('git', ['show', `db61d1f:public/audio/${n}.mp3`], { maxBuffer: 64 * 1024 * 1024 });
  return sha(base) === audio[n].sha256;
});
const scanDiff = (from, to) => {
  const diff = execFileSync('git', ['diff', `${from}..${to}`, '--', 'src', 'public', 'index.html'], { encoding: 'utf8' });
  return diff.split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++') && /glitch|Glitch|root|Root/.test(l));
};
const rc01Added = scanDiff('b2e7c16', '0227dba');
const cumulativeAdded = scanDiff('db61d1f', '0227dba');
const deps = JSON.parse(readFileSync('package.json', 'utf8'));
const candIndex = candMap['index.js']; const rc03Index = rc03Map['index.js']; const liveIndex = liveMap['index.js'];
const out = {
  cmd: 'CMD-20261225-058',
  at: new Date().toISOString(),
  sources: {
    live: { label: 'Beta 6.5.0 1d2855d / db61d1f env-less', dist: LIVE, index: liveIndex },
    rc03: { label: 'RC-03 36edbc9 (로컬 후보, 채택)', dist: RC03, index: rc03Index },
    candidate: { label: 'RC-01 0227dba (로컬 후보)', dist: CAND, index: candIndex },
  },
  initialJs: {
    liveBytes: liveIndex.bytes, rc03Bytes: rc03Index.bytes, candBytes: candIndex.bytes,
    rc01DeltaBytes: candIndex.bytes - rc03Index.bytes, rc01DeltaPct: Number(((candIndex.bytes - rc03Index.bytes) / rc03Index.bytes * 100).toFixed(3)),
    rc01DeltaGzip: candIndex.gzip - rc03Index.gzip,
    cumulativeDeltaBytes: candIndex.bytes - liveIndex.bytes, cumulativeDeltaPct: Number(((candIndex.bytes - liveIndex.bytes) / liveIndex.bytes * 100).toFixed(3)),
    cumulativeDeltaGzip: candIndex.gzip - liveIndex.gzip,
    rc01BudgetBytes: 1536, rc01WithinBudget: candIndex.bytes - rc03Index.bytes <= 1536,
  },
  chunks: Object.fromEntries(Object.entries(chunks).map(([k, v]) => [k, { live: v.live?.bytes ?? null, rc03: v.rc03?.bytes ?? null, cand: v.cand?.bytes ?? null, rc01DeltaBytes: v.rc01DeltaBytes, cumulativeDeltaBytes: v.cumulativeDeltaBytes }])),
  audio5: { unchanged: audioUnchanged, files: audio },
  glitchRootScan: { rc01AddedLines: rc01Added.length, rc01Added: rc01Added.slice(0, 10), cumulativeAddedLines: cumulativeAdded.length },
  dependencies: { dependencies: Object.keys(deps.dependencies).length, devDependencies: Object.keys(deps.devDependencies).length },
  note: 'gzip 은 node zlib gzipSync level 9 로 세 빌드 동일 방법 측정. 모든 빌드는 env-less(VITE_SUPABASE_* 미설정) dist.',
};
writeFileSync(OUT, JSON.stringify(out, null, 2));
mkdirSync('docs/data/records-summary-ux-cmd058/baseline', { recursive: true });
writeFileSync('docs/data/records-summary-ux-cmd058/baseline/dist-baselines.json', JSON.stringify({
  cmd: 'CMD-20261225-058 P0 baseline',
  note: 'bundle/perf 비교 기준선. live=db61d1f env-less(Beta 6.5.0 Vercel 번들 동일), rc03=RC-03 승인 후보(36edbc9) 빌드.',
  live: { commit: 'db61d1f', index: liveIndex },
  rc03: { commit: '36edbc9', index: rc03Index },
  candidateBranchState: { rc03CherryPick: ['24393d9', 'b2e7c16', '2f0ef97'], rc01Commit: '0227dba' },
}, null, 2));
console.log(JSON.stringify({ initialJs: out.initialJs, audioUnchanged, glitch: out.glitchRootScan, deps: out.dependencies }, null, 2));
console.log(Object.entries(chunks).map(([k, v]) => `${k}: live ${v.live?.bytes ?? '-'} / rc03 ${v.rc03?.bytes ?? '-'} / cand ${v.cand?.bytes ?? '-'} (RC-01 ${v.rc01DeltaBytes >= 0 ? '+' : ''}${v.rc01DeltaBytes})`).join('\n'));
