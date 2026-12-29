/**
 * CMD-20261225-054 P6 공식 후보 게이트 — 기존 35개 테스트 스위트(15,597건) + 신규 counter-practice-cmd054(301건) + frame-pacer 64.
 * 실행:
 *   PATH=/workspace/tools/node20/bin:$PATH node scripts/counterPracticeCmd054GateTests.mjs --exclude mirror-generator
 *   PATH=/workspace/tools/node20/bin:$PATH node scripts/counterPracticeCmd054GateTests.mjs --only mirror-generator --append
 * 결과: docs/data/counter-practice-impl-cmd054/gate/runlogs/<suite>.txt · tests-summary.json
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const getArg = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const only = getArg('--only');
const exclude = getArg('--exclude');
const append = args.includes('--append');

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const chain = pkg.scripts.test.split('&&').map((s) => s.trim().replace(/^npm run /, ''));
const suites = chain.map((name) => ({ name: name.replace(/^test:/, ''), script: name }));

const OUT = join('docs', 'data', 'counter-practice-impl-cmd054', 'gate');
const RUNLOGS = join(OUT, 'runlogs');
mkdirSync(RUNLOGS, { recursive: true });
const SUMMARY = join(OUT, 'tests-summary.json');
const summary = append && existsSync(SUMMARY) ? JSON.parse(readFileSync(SUMMARY, 'utf8')) : { suites: 0, total: 0, counts: {}, rc: {} };

const EXPECTED = {
  nickname: 76, auth: 67, chrono: 404, achievements: 51, void: 545, 'void-fade': 37, gear: 81, playtest: 91,
  'gear-twin-room': 1398, 'gear-endless': 205, 'gear-endless-812': 485, 'void-dodge': 51, 'void-endless': 104,
  mirror: 984, 'mirror-generator': 255, 'mirror-render': 56, 'mirror-battle': 122, 'mirror-rampage': 31, sound: 139,
  records: 89, 'records-weblocks': 197, 'mirror-edge': 490, 'gear-balance-640': 55, 'mirror-sfx-timing': 37,
  'records-backup-cmd024': 41, 'achievement-integrity-cmd025': 121, 'beta641-backup-boundary': 41,
  'storage-notice-cmd028': 50, 'storage-lock-boundary-cmd029': 40, 'chrono-blade-cmd031': 277,
  'counter-transform-cache-cmd040': 40, 'counter-cache-byte-cmd043': 34, 'practice-ux-cmd048': 534,
  'mirror-selection-cmd049': 8219, 'practice-ux2-cmd051': 150, 'counter-practice-cmd054': 301,
};

let failed = 0;
for (const { name, script } of suites) {
  if (only && !only.split(',').includes(name)) continue;
  if (exclude && exclude.split(',').includes(name)) continue;
  const t0 = Date.now();
  const res = spawnSync('npm', ['run', script], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const out = `${res.stdout ?? ''}${res.stderr ?? ''}`;
  writeFileSync(join(RUNLOGS, `${name}.txt`), `$ npm run ${script}\n# rc=${res.status} elapsed=${((Date.now() - t0) / 1000).toFixed(1)}s at=${new Date().toISOString()}\n\n${out}`);
  const lines = out.trim().split('\n').map((l) => l.trim()).filter(Boolean);
  let count = null;
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const m = lines[i].match(/(?:테스트 통과|모두 통과|통과)\s*([\d,]+)\s*건|([\d,]+)\s*건\s*(?:모두 )?통과/);
    if (m) { count = Number((m[1] ?? m[2]).replace(/,/g, '')); break; }
    const m2 = lines[i].match(/(\d[\d,]*)\s*건/);
    if (m2) { count = Number(m2[1].replace(/,/g, '')); break; }
  }
  const exp = EXPECTED[name];
  const ok = res.status === 0 && count === exp;
  if (!ok) failed += 1;
  summary.counts[name] = count;
  summary.rc[name] = res.status;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: rc=${res.status} count=${count} expected=${exp} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  if (!ok) console.log(out.slice(-1500));
}
if (!only || only.split(',').includes('frame-pacer')) {
  const t0 = Date.now();
  const res = spawnSync('npm', ['run', 'test:frame-pacer'], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  const out = `${res.stdout ?? ''}${res.stderr ?? ''}`;
  writeFileSync(join(RUNLOGS, 'frame-pacer.txt'), `$ npm run test:frame-pacer\n# rc=${res.status} elapsed=${((Date.now() - t0) / 1000).toFixed(1)}s at=${new Date().toISOString()}\n\n${out}`);
  const m = out.match(/(\d[\d,]*)\s*건/);
  const count = m ? Number(m[1].replace(/,/g, '')) : null;
  summary.framePacer = { rc: res.status, count, expected: 64, pass: res.status === 0 && count === 64 };
  console.log(`${summary.framePacer.pass ? 'PASS' : 'FAIL'} frame-pacer: rc=${res.status} count=${count}`);
  if (!summary.framePacer.pass) failed += 1;
}
summary.suites = Object.keys(summary.counts).length;
summary.total = Object.values(summary.counts).reduce((a, b) => a + (b ?? 0), 0);
summary.expectedTotal = Object.values(EXPECTED).reduce((a, b) => a + b, 0);
summary.allPass = failed === 0 && summary.suites === 36 && summary.total === summary.expectedTotal && summary.framePacer?.pass === true;
summary.updatedAt = new Date().toISOString();
writeFileSync(SUMMARY, JSON.stringify(summary, null, 2));
console.log(`gate-tests: suites=${summary.suites} total=${summary.total}/${summary.expectedTotal} failed=${failed}`);
process.exit(failed ? 1 : 0);
