/**
 * CMD-20261225-059 P4 — 번들 비용(라이브 Beta 6.5.0 · RC-03+RC-01 · +P4 · +RC-02 4중 비교)·음원 SHA·Glitch/Root 스캔·불변 파일 증거.
 *   .tmp-test/g059/live-dist = db61d1f env-less (302,842 B)
 *   .tmp-test/g059/base-dist = 5270869 (RC-03+RC-01 · 303,661 B)
 *   .tmp-test/g059/p4-dist   = 428853c (P4 보완 · 303,724 B)
 *   .tmp-test/g059/cand-dist = 6502fce (P4+RC-02 후보 · 303,990 B)
 * 결과: docs/data/records-growth-ux-cmd059/bundle.json · baseline/dist-baselines.json
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, basename } from 'node:path';
import { gzipSync } from 'node:zlib';
import { execFileSync } from 'node:child_process';

const dirs = { live: '.tmp-test/g059/live-dist', base: '.tmp-test/g059/base-dist', p4: '.tmp-test/g059/p4-dist', cand: 'dist' };
const OUT = 'docs/data/records-growth-ux-cmd059/bundle.json';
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
const maps = Object.fromEntries(Object.entries(dirs).map(([k, d]) => [k, prefix(d)]));
const keys = Array.from(new Set(Object.values(maps).flatMap((m) => Object.keys(m)))).sort();
const chunks = {};
for (const key of keys) {
  const l = maps.live[key] ?? null; const b = maps.base[key] ?? null; const p = maps.p4[key] ?? null; const c = maps.cand[key] ?? null;
  chunks[key] = {
    live: l?.bytes ?? null, base: b?.bytes ?? null, p4: p?.bytes ?? null, cand: c?.bytes ?? null,
    p4DeltaBytes: (p?.bytes ?? 0) - (b?.bytes ?? 0),
    rc02DeltaBytes: (c?.bytes ?? 0) - (p?.bytes ?? 0),
    cumulativeFromBaseBytes: (c?.bytes ?? 0) - (b?.bytes ?? 0),
    cumulativeFromLiveBytes: (c?.bytes ?? 0) - (l?.bytes ?? 0),
    gzipCand: c?.gzip ?? null, gzipBase: b?.gzip ?? null,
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
const rc02Added = scanDiff('428853c', '6502fce');
const p4Added = scanDiff('5270869', '428853c');
const cumulativeAdded = scanDiff('db61d1f', '6502fce');
const deps = JSON.parse(readFileSync('package.json', 'utf8'));
const light = (m) => ({ file: m['index.js'].file, bytes: m['index.js'].bytes, gzip: m['index.js'].gzip });
const li = maps.live['index.js']; const bi = maps.base['index.js']; const pi = maps.p4['index.js']; const ci = maps.cand['index.js'];
const out = {
  cmd: 'CMD-20261225-059', at: new Date().toISOString(),
  sources: {
    live: { label: 'Beta 6.5.0 1d2855d / db61d1f env-less', ...light(maps.live) },
    base: { label: 'RC-03+RC-01 5270869 (선행 후보 체인)', ...light(maps.base) },
    p4: { label: 'P4 428853c (상위 스키마 빈 기록 문구 보완)', ...light(maps.p4) },
    candidate: { label: 'RC-02+P4 6502fce (로컬 후보)', ...light(maps.cand) },
  },
  initialJs: {
    liveBytes: li.bytes, baseBytes: bi.bytes, p4Bytes: pi.bytes, candBytes: ci.bytes,
    p4DeltaBytes: pi.bytes - bi.bytes, p4DeltaPct: Number(((pi.bytes - bi.bytes) / bi.bytes * 100).toFixed(3)),
    rc02DeltaBytes: ci.bytes - pi.bytes, rc02DeltaPct: Number(((ci.bytes - pi.bytes) / pi.bytes * 100).toFixed(3)),
    rc02WithP4DeltaBytes: ci.bytes - bi.bytes, rc02WithP4DeltaPct: Number(((ci.bytes - bi.bytes) / bi.bytes * 100).toFixed(3)),
    cumulativeDeltaBytes: ci.bytes - li.bytes, cumulativeDeltaPct: Number(((ci.bytes - li.bytes) / li.bytes * 100).toFixed(3)),
    cumulativeDeltaGzip: ci.gzip - li.gzip,
    rc02DeltaGzip: ci.gzip - pi.gzip,
    budgetBytes: 1536, withinBudget: ci.bytes - bi.bytes <= 1536,
  },
  css: { live: maps.live['index.css']?.bytes ?? null, base: maps.base['index.css']?.bytes ?? null, p4: maps.p4['index.css']?.bytes ?? null, cand: maps.cand['index.css']?.bytes ?? null, rc02Delta: (maps.cand['index.css']?.bytes ?? 0) - (maps.p4['index.css']?.bytes ?? 0), cumulativeFromLive: (maps.cand['index.css']?.bytes ?? 0) - (maps.live['index.css']?.bytes ?? 0) },
  chunks,
  sharedLazyCost: {
    note: 'ResultGrowth.tsx·recordsGrowth.ts 공용 코드는 4보스가 함께 쓰는 지연 공유 청크(RotateNotice 청크)에 포함되어 들어간다 — 초기 JS 아님(전투 진입 시 로드).',
    chunk: 'RotateNotice.js', baseBytes: maps.base['RotateNotice.js']?.bytes ?? null, candBytes: maps.cand['RotateNotice.js']?.bytes ?? null,
    deltaBytes: (maps.cand['RotateNotice.js']?.bytes ?? 0) - (maps.base['RotateNotice.js']?.bytes ?? 0),
    deltaGzip: (maps.cand['RotateNotice.js']?.gzip ?? 0) - (maps.base['RotateNotice.js']?.gzip ?? 0),
    battleChunkDeltas: Object.fromEntries(['BossBattle.js', 'GearKnightBattle.js', 'VoidBattle.js', 'MirrorBattle.js'].map((k) => [k, (maps.cand[k]?.bytes ?? 0) - (maps.base[k]?.bytes ?? 0)])),
    battleChunkDeltaSum: ['BossBattle.js', 'GearKnightBattle.js', 'VoidBattle.js', 'MirrorBattle.js'].reduce((s, k) => s + ((maps.cand[k]?.bytes ?? 0) - (maps.base[k]?.bytes ?? 0)), 0),
  },
  audio5: { unchanged: audioUnchanged, files: audio },
  glitchRootScan: { p4AddedLines: p4Added.length, rc02AddedLines: rc02Added.length, rc02Added: rc02Added.slice(0, 10), cumulativeAddedLines: cumulativeAdded.length },
  dependencies: { dependencies: Object.keys(deps.dependencies).length, devDependencies: Object.keys(deps.devDependencies).length },
  note: 'gzip 은 node zlib gzipSync level 9 로 네 빌드 동일 방법 측정. 모든 빌드는 env-less(VITE_SUPABASE_* 미설정) dist.',
};
writeFileSync(OUT, JSON.stringify(out, null, 2));
mkdirSync('docs/data/records-growth-ux-cmd059/baseline', { recursive: true });
writeFileSync('docs/data/records-growth-ux-cmd059/baseline/dist-baselines.json', JSON.stringify({
  cmd: 'CMD-20261225-059 P0 baseline',
  note: 'bundle 비교 기준선. live=db61d1f env-less(Beta 6.5.0), base=RC-03+RC-01 5270869, p4=P4 428853c, cand=P4+RC-02 6502fce.',
  live: { commit: 'db61d1f', index: light(maps.live) },
  base: { commit: '5270869', index: light(maps.base) },
  p4: { commit: '428853c', index: light(maps.p4) },
  candidate: { commit: '6502fce', index: light(maps.cand) },
  chain: ['db61d1f', '24393d9 (RC-03)', '0227dba (RC-01 A1)', '5270869 (docs)', '428853c (P4)', '6502fce (RC-02)'],
}, null, 2));
console.log(JSON.stringify({ initialJs: out.initialJs, css: out.css, shared: out.sharedLazyCost, audioUnchanged, glitch: out.glitchRootScan, deps: out.dependencies }, null, 2));
