/**
 * CMD-20261225-060 P2 공식 회귀 스위트 러너(41스위트 = 기존 40 16,261건 + 신규 records-growth-release-cmd060) — package.json `test` 체인을 순서대로 실행하고
 * 스위트별 로그·통과 건수·rc 를 docs/data/records-storage-status-ux-cmd057/regression/ 에 기록한다.
 *
 * 실행(분할):
 *   node scripts/storageStatusUxCmd057Regression.mjs --exclude=mirror-generator
 *   node scripts/storageStatusUxCmd057Regression.mjs --only=mirror-generator
 * 결과: regression/runlogs/<key>.txt · regression/tests-summary.json (병합 누적)
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? true]; }));
const OUT_DIR = join('docs', 'data', 'beta-651', 'release', 'regression');
const LOG_DIR = join(OUT_DIR, 'runlogs');
mkdirSync(LOG_DIR, { recursive: true });
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const chain = pkg.scripts.test.split(' && ').map((c) => c.trim()).filter((c) => c.startsWith('npm run ')).map((c) => c.replace('npm run test:', ''));
const only = args.only ? String(args.only).split(',') : null;
const exclude = args.exclude ? String(args.exclude).split(',') : [];
const keys = chain.filter((k) => (only ? only.includes(k) : true) && !exclude.includes(k));

function parseCount(text) {
  const patterns = [
    /테스트\s*통과\s*(\d+)\s*건/g,
    /(\d+)\s*건\s*모두\s*통과/g,
    /통과:\s*(\d+)\s*건/g,
    /통과\s+(\d+)(?!\d)/g,
    /통과:\s*(\d+)(?!\d)/g,
  ];
  for (const re of patterns) {
    const ms = [...text.matchAll(re)];
    if (ms.length > 0) return Number(ms[ms.length - 1][1]);
  }
  return null;
}

const summaryFile = join(OUT_DIR, 'tests-summary.json');
const summary = existsSync(summaryFile) ? JSON.parse(readFileSync(summaryFile, 'utf8')) : { suites: 0, total: 0, counts: {}, rc: {}, elapsed: {} };
for (const key of keys) {
  const started = Date.now();
  const r = spawnSync('npm', ['run', `test:${key}`], { encoding: 'utf8', env: process.env, maxBuffer: 64 * 1024 * 1024 });
  const elapsed = ((Date.now() - started) / 1000).toFixed(1);
  const output = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  writeFileSync(join(LOG_DIR, `${key}.txt`), `$ npm run test:${key}\n# rc=${r.status} elapsed=${elapsed}s\n\n${output}`);
  const count = parseCount(output);
  summary.counts[key] = count;
  summary.rc[key] = r.status;
  summary.elapsed[key] = Number(elapsed);
  summary.suites = Object.keys(summary.rc).length;
  summary.total = Object.values(summary.counts).reduce((n, c) => n + (c ?? 0), 0);
  console.log(`${r.status === 0 ? 'PASS' : 'FAIL'} ${key} count=${count} rc=${r.status} ${elapsed}s`);
  writeFileSync(summaryFile, JSON.stringify(summary, null, 2));
}
console.log(JSON.stringify({ suites: summary.suites, total: summary.total, failed: Object.entries(summary.rc).filter(([, rc]) => rc !== 0).map(([k]) => k) }));
