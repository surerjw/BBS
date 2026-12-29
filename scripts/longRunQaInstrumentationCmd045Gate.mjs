/**
 * CMD-20261225-045 P6/P5 — 공식 자동 테스트 실행·집계 러너(게이트 증거용).
 * package.json "test" 체인의 32개 스위트를 개별 실행하고 rc·통과 건수를 기록한다.
 * (mirror-generator 는 이 환경에서 ~203초라 --skip 으로 분리 실행한다.)
 *
 * 실행 예:
 *   node scripts/longRunQaInstrumentationCmd045Gate.mjs --skip mirror-generator --part 1
 *   node scripts/longRunQaInstrumentationCmd045Gate.mjs --only mirror-generator --part 2
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

function parseArgs(argv) {
  const a = {};
  for (let i = 2; i < argv.length; i += 1) {
    const k = argv[i];
    if (!k.startsWith('--')) continue;
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) a[k.slice(2)] = true;
    else { a[k.slice(2)] = next; i += 1; }
  }
  return a;
}
const args = parseArgs(process.argv);
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const chain = pkg.scripts.test.split('&&').map((x) => x.trim());
const names = chain.filter((x) => x.startsWith('npm run test:')).map((x) => x.replace('npm run test:', '').trim());
const only = args.only ? String(args.only).split(',') : null;
const skip = args.skip ? String(args.skip).split(',') : [];
const part = args.part ? String(args.part) : 'part';
const OUTDIR = resolve('docs/data/long-run-qa-instrumentation-cmd045/gate/runlogs');
mkdirSync(OUTDIR, { recursive: true });

const summaryPath = resolve('docs/data/long-run-qa-instrumentation-cmd045/gate/tests-summary.json');
const prev = existsSync(summaryPath) ? JSON.parse(readFileSync(summaryPath, 'utf8')) : { suites: [] };
const rows = prev.suites.filter((r) => r.part !== part);

for (const name of names) {
  if (only && !only.includes(name)) continue;
  if (!only && skip.includes(name)) continue;
  const t0 = Date.now();
  let out = '';
  let rc = 0;
  try {
    out = execFileSync('npm', ['run', `test:${name}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 280000, env: process.env });
  } catch (e) {
    rc = typeof e.status === 'number' ? e.status : 1;
    out = `${e.stdout ?? ''}\n${e.stderr ?? ''}\n${String(e)}`;
  }
  const secs = +((Date.now() - t0) / 1000).toFixed(1);
  writeFileSync(resolve(OUTDIR, `${name}.log`), out);
  const matches = [...out.matchAll(/(\d+)\s*건/g)].map((m) => Number(m[1]));
  const count = matches.length ? matches[matches.length - 1] : null;
  const row = { name, rc, count, seconds: secs, part, script: pkg.scripts[`test:${name}`] };
  rows.push(row);
  console.log(`${rc === 0 ? 'PASS' : 'FAIL'} ${name} (${count ?? '?'}건, ${secs}s) rc=${rc}`);
}

const all = [...rows].sort((a, b) => names.indexOf(a.name) - names.indexOf(b.name));
const total = all.reduce((a, r) => a + (r.count ?? 0), 0);
const summary = { generatedAt: new Date().toISOString(), expectedSuites: names.length, executedSuites: all.length, allRcZero: all.length === 0 ? false : all.every((r) => r.rc === 0), totalCount: total, suites: all };
writeFileSync(summaryPath, JSON.stringify(summary, null, 2));
console.log(`part=${part}: suites=${all.length}/${names.length} allRcZero=${summary.allRcZero} totalCount=${total}`);
if (!summary.allRcZero) process.exit(1);
