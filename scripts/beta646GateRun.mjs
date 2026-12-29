/**
 * CMD-20261225-049 P2 게이트 러너 — 공식 테스트 스위트를 하나씩 실행해 로그·요약을 남긴다.
 * 실행 예:
 *   node scripts/beta646GateRun.mjs --out docs/data/beta-646/release/gate/runlogs --tag pre --skip test:mirror-generator
 *   node scripts/beta646GateRun.mjs --out docs/data/beta-646/release/gate/runlogs --tag pre --only test:mirror-generator
 *   node scripts/beta646GateRun.mjs --out ... --tag post --skip test:mirror-generator (릴리스 커밋 재검증)
 * 체인 순서는 package.json scripts.test 기준(34스위트).
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const args = {};
for (let i = 2; i < process.argv.length; i += 1) {
  const k = process.argv[i];
  if (!k.startsWith('--')) continue;
  const next = process.argv[i + 1];
  if (next === undefined || next.startsWith('--')) args[k.slice(2)] = true;
  else { args[k.slice(2)] = next; i += 1; }
}
const OUT = args.out ?? 'docs/data/beta-646/release/gate/runlogs';
const TAG = args.tag ?? 'pre';
mkdirSync(OUT, { recursive: true });
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const chain = pkg.scripts.test.split('&&').map((s) => s.trim().replace('npm run ', ''));
let suites = chain;
if (args.only) suites = String(args.only).split(',').map((s) => s.trim());
if (args.skip) suites = suites.filter((s) => !String(args.skip).split(',').map((x) => x.trim()).includes(s));

const summaryPath = join(OUT, `_summary_${TAG}.json`);
let summary = existsSync(summaryPath) ? JSON.parse(readFileSync(summaryPath, 'utf8')) : { tag: TAG, suites: [] };
const byName = new Map(summary.suites.map((s) => [s.name, s]));

for (const name of suites) {
  const started = Date.now();
  const r = spawnSync('npm', ['run', name], { encoding: 'utf8', timeout: 290000, maxBuffer: 1024 * 1024 * 64 });
  const elapsedMs = Date.now() - started;
  const log = `$ npm run ${name}\n\n[stdout]\n${r.stdout ?? ''}\n[stderr]\n${r.stderr ?? ''}\n`;
  const safe = name.replace(/^test:/, '');
  writeFileSync(join(OUT, `${safe}.log`), log);
  const out = `${r.stdout ?? ''}\n${r.stderr ?? ''}`;
  const m = out.match(/(\d[\d,]*)\s*건\s*모두\s*통과/) || out.match(/통과\s*(\d[\d,]*)\s*건/) || out.match(/(\d[\d,]*)\s*건\s*통과/);
  const count = m ? Number(m[1].replace(/,/g, '')) : null;
  const entry = { name, rc: r.status, signal: r.signal ?? null, elapsedMs, count };
  byName.set(name, entry);
  console.log(`${name} rc=${r.status} count=${count} ${elapsedMs}ms`);
}
summary.suites = chain.map((n) => byName.get(n)).filter(Boolean);
summary.totalPass = summary.suites.reduce((s, x) => s + (x.count ?? 0), 0);
summary.allRcZero = summary.suites.every((s) => s.rc === 0);
summary.updatedAt = new Date().toISOString();
writeFileSync(summaryPath, JSON.stringify(summary, null, 2));
console.log(`summary ${TAG}: suites=${summary.suites.length} rcZero=${summary.allRcZero} totalPass=${summary.totalPass}`);
process.exit(summary.allRcZero ? 0 : 1);
