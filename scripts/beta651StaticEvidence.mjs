/**
 * CMD-20261225-060 P5 — Beta 6.5.1 정적 증거: 번들 비용(라이브 Beta 6.5.0 vs 최종 후보)·음원 5트랙 SHA·Glitch/Root 스캔·불변 파일 확인.
 * 결과: docs/data/beta-651/release/{static.json, bundle.json}
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { join, basename } from 'node:path';
import { gzipSync } from 'node:zlib';
import { execFileSync } from 'node:child_process';

const LIVE_DIST = process.env.BASE_DIST ?? '/workspace/BBS_beta_650_release_cmd055/dist';
const CAND_DIST = 'dist';
const OUT_DIR = 'docs/data/beta-651/release';
mkdirSync(OUT_DIR, { recursive: true });
const sha = (b) => createHash('sha256').update(b).digest('hex');
const info = (file) => { const b = readFileSync(file); return { file: basename(file), bytes: b.length, gzip: gzipSync(b, { level: 9 }).length, sha256: sha(b) }; };
const prefixMap = (dir) => {
  const map = {};
  for (const f of readdirSync(join(dir, 'assets'))) {
    const key = f.replace(/-[A-Za-z0-9_-]{8}\.(js|css)$/, '.$1');
    map[key] = info(join(dir, 'assets', f));
  }
  return map;
};
const live = prefixMap(LIVE_DIST);
const cand = prefixMap(CAND_DIST);
const keys = Array.from(new Set([...Object.keys(live), ...Object.keys(cand)])).sort();
const chunks = {};
for (const k of keys) {
  const l = live[k] ?? null; const c = cand[k] ?? null;
  chunks[k] = {
    live: l ? { file: l.file, bytes: l.bytes, gzip: l.gzip } : null,
    cand: c ? { file: c.file, bytes: c.bytes, gzip: c.gzip } : null,
    deltaBytes: (c?.bytes ?? 0) - (l?.bytes ?? 0),
    deltaGzip: (c?.gzip ?? 0) - (l?.gzip ?? 0),
  };
}
const li = live['index.js']; const ci = cand['index.js'];
const audio = {};
for (const name of ['chrono', 'gearknight', 'mirror', 'title', 'void']) {
  const b = readFileSync(join('public', 'audio', `${name}.mp3`));
  audio[name] = { sha256: sha(b), bytes: b.length };
}
const audioUnchanged = ['chrono', 'gearknight', 'mirror', 'title', 'void'].every((n) => {
  const base = execFileSync('git', ['show', `db61d1f:public/audio/${n}.mp3`], { maxBuffer: 64 * 1024 * 1024 });
  return sha(base) === audio[n].sha256;
});
const diffAdded = (from, to) => {
  const diff = execFileSync('git', ['diff', `${from}..${to}`, '--', 'src', 'public', 'index.html'], { encoding: 'utf8' });
  return diff.split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++') && /glitch|Glitch|root|Root/.test(l));
};
const cumulativeAdded = diffAdded('db61d1f', 'HEAD');
const distScan = [];
for (const dir of [CAND_DIST]) {
  for (const f of readdirSync(join(dir, 'assets'))) {
    const b = readFileSync(join(dir, 'assets', f));
    const text = b.toString('utf8');
    const hits = (text.match(/glitch|Glitch/g) ?? []).length;
    if (hits > 0) distScan.push({ file: f, glitchHits: hits, rootHits: (text.match(/root|Root/g) ?? []).length });
  }
}
const depPkg = JSON.parse(readFileSync('package.json', 'utf8'));
const HEAD = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
const FULL = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const lastSubject = execFileSync('git', ['log', '-1', '--format=%s'], { encoding: 'utf8' }).trim();
const staticOut = {
  cmd: 'CMD-20261225-060', at: new Date().toISOString(), releaseCommit: HEAD, releaseCommitFull: FULL, releaseSubject: lastSubject,
  baseCommit: 'db61d1f (Beta 6.5.0 1d2855d)', liveDist: LIVE_DIST,
  dist: { live: li, cand: ci, initialJsDelta: ci.bytes - li.bytes, initialJsDeltaPct: Number(((ci.bytes - li.bytes) / li.bytes * 100).toFixed(3)), initialJsDeltaGzip: ci.gzip - li.gzip, targetPlus1536: ci.bytes - li.bytes <= 1536 },
  css: { live: live['index.css'], cand: cand['index.css'], delta: cand['index.css'].bytes - live['index.css'].bytes },
  chunks,
  sharedLazy: {
    chunk: cand['RotateNotice.js']?.file ?? null,
    liveBytes: live['RotateNotice.js']?.bytes ?? null, candBytes: cand['RotateNotice.js']?.bytes ?? null,
    deltaBytes: chunks['RotateNotice.js']?.deltaBytes ?? null, deltaGzip: chunks['RotateNotice.js']?.deltaGzip ?? null,
    note: 'ResultGrowth·recordsGrowth 공용 코드는 4보스가 함께 쓰는 지연 공유 청크(RotateNotice 청크)에 포함 — 초기 JS 아님(전투 진입 시 로드). RC-02 대비 CMD-060 P0-A 보완 +237 B.',
  },
  bossChunks: Object.fromEntries(['BossBattle.js', 'GearKnightBattle.js', 'VoidBattle.js', 'MirrorBattle.js'].map((k) => [k, { deltaBytes: chunks[k]?.deltaBytes ?? null, live: chunks[k]?.live?.bytes ?? null, cand: chunks[k]?.cand?.bytes ?? null }])),
  audio5: { unchanged: audioUnchanged, files: audio },
  glitchRootScan: { cumulativeAddedLines: cumulativeAdded.length, cumulativeAdded: cumulativeAdded.slice(0, 10), distScan, distGlitchHits: distScan.reduce((a, c) => a + c.glitchHits, 0) },
  dependencies: { total: Object.keys(depPkg.dependencies ?? {}).length, list: Object.keys(depPkg.dependencies ?? {}), devTotal: Object.keys(depPkg.devDependencies ?? {}).length },
};
writeFileSync(join(OUT_DIR, 'static.json'), JSON.stringify(staticOut, null, 2));
writeFileSync(join(OUT_DIR, 'bundle.json'), JSON.stringify({ cmd: 'CMD-20261225-060', at: staticOut.at, initialJs: staticOut.dist, css: staticOut.css, chunks, sharedLazy: staticOut.sharedLazy }, null, 2));
console.log(JSON.stringify({ initialJs: { live: li.bytes, cand: ci.bytes, delta: ci.bytes - li.bytes, gzipDelta: ci.gzip - li.gzip }, css: staticOut.css.delta, shared: staticOut.sharedLazy.deltaBytes, bossChunks: Object.fromEntries(Object.entries(staticOut.bossChunks).map(([k, v]) => [k, v.deltaBytes])), audioUnchanged, glitchAdded: cumulativeAdded.length, distGlitch: staticOut.glitchRootScan.distGlitchHits, deps: staticOut.dependencies.total }, null, 2));
