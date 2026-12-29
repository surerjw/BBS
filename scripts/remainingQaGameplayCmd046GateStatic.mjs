/**
 * CMD-20261225-046 P4 — 정적 게이트 증거 수집(읽기 전용 검사 + env-less build).
 *
 * 실행 항목:
 *   - typecheck (`npm run typecheck`)
 *   - eslint src (`npx eslint src`)
 *   - eslint 전체 (`npx eslint .`) — 기준선 120 problems 대조(참고)
 *   - frame-pacer (`npm run test:frame-pacer`)
 *   - env-less build (`npx vite build` · VITE_* 제거) → dist index 크기·sha256 기준(Beta 6.4.5) 대조
 *   - 음원 5트랙 SHA-256(public vs dist) 기준선 대조
 *   - 제품 diff `git diff 21c7c73 -- src public package.json` 0줄 확인
 *   - 버전 표기(Beta 6.4.5 유지 · Beta 6.4.6 표기 0)·패치노트 항목 수·dist glitch 문자열 0
 *   - CMD-045 채택 하네스 추적(다른 worktree 경로·커밋·파일 sha256 — 참조만)
 *
 * 제품 코드 변경 0 · DB 요청 0 · push/배포 0.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const OUTDIR = resolve('docs/data/remaining-qa-gameplay-cmd046/gate');
mkdirSync(OUTDIR, { recursive: true });
const PATH_ENV = `/workspace/tools/node20/bin:/usr/local/bin:/usr/bin:/bin`;
const env = { ...process.env, PATH: PATH_ENV };
for (const k of Object.keys(env)) if (k.startsWith('VITE_')) delete env[k];

function run(cmd, args, timeout = 280000) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', env, timeout, maxBuffer: 64 * 1024 * 1024 });
  return { rc: r.status === null ? 1 : r.status, out: `${r.stdout ?? ''}${r.stderr ? `\n${r.stderr}` : ''}`, signal: r.signal ?? null };
}
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
const shaOfFile = (p) => sha(p);

// ── typecheck ─────────────────────────────────────────────────────────────
const typecheck = run('npm', ['run', 'typecheck']);
writeFileSync(join(OUTDIR, 'typecheck.txt'), typecheck.out);

// ── eslint src ─────────────────────────────────────────────────────────────
const eslintSrc = run('npx', ['eslint', 'src']);
writeFileSync(join(OUTDIR, 'eslint-src.txt'), eslintSrc.out);
const parseEslint = (txt) => {
  const m = txt.match(/✖\s+(\d+)\s+problems?\s+\((\d+)\s+errors?,\s+(\d+)\s+warnings?\)/);
  if (m) return { problems: Number(m[1]), errors: Number(m[2]), warnings: Number(m[3]) };
  if (/^\s*$/m.test(txt) && !/error|warning/i.test(txt)) return { problems: 0, errors: 0, warnings: 0 };
  return null;
};
const eslintSrcParsed = parseEslint(eslintSrc.out) ?? { problems: 0, errors: 0, warnings: 0 };
// eslint 는 warning 만 있으면 rc=0, error 있으면 rc=1
const eslintSrcRc = eslintSrc.rc;

// ── eslint 전체(참고) ───────────────────────────────────────────────────────
const eslintTotal = run('npx', ['eslint', '.']);
writeFileSync(join(OUTDIR, 'eslint-total.txt'), eslintTotal.out);
const eslintTotalParsed = parseEslint(eslintTotal.out);

// ── frame-pacer ─────────────────────────────────────────────────────────────
const framePacer = run('npm', ['run', 'test:frame-pacer']);
writeFileSync(join(OUTDIR, 'frame-pacer.txt'), framePacer.out);
const fpM = framePacer.out.match(/framePacer 테스트\s+(\d+)건 모두 통과/);

// ── env-less build ──────────────────────────────────────────────────────────
const build = run('npx', ['vite', 'build']);
writeFileSync(join(OUTDIR, 'build.txt'), build.out);

let distChecks = '';
let distIndex = null;
let glitchHits = 0;
let distFiles = [];
function walkDist(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) out.push(...walkDist(p));
    else out.push(p);
  }
  return out;
}
if (existsSync('dist')) {
  distFiles = walkDist('dist').sort();
  const lines = [];
  for (const f of distFiles) {
    const rel = f.replace(/^dist\//, '');
    const st = statSync(f);
    lines.push(`${String(st.size).padStart(8)} ${rel} ${sha(f)}`);
    if (rel.endsWith('.js') && /^assets\/index-.*\.js$/.test(rel)) distIndex = { file: f, rel, bytes: st.size, sha256: sha(f) };
    if (/\.(js|html|css)$/.test(rel)) {
      const text = readFileSync(f, 'utf8');
      if (/glitch|글리치/i.test(text)) glitchHits += 1;
    }
  }
  distChecks = lines.join('\n') + '\n';
  writeFileSync(join(OUTDIR, 'dist-checks.txt'), distChecks);
}

// ── 음원 5트랙 SHA-256 ──────────────────────────────────────────────────────
const BASELINE_AUDIO = {
  title: '280d1dba31dd433e830372094cb8b717633e318423fcb2c26df9b53e5d31fc06',
  chrono: '244c7506dcecbdba246987e489c21ddba729146ab21e52fd2fa3a809e5cb3f0f',
  gearknight: '26bad07eebf03fa167e090926fd44a2a2007cecbb3f8c619eab58ca0d1f99bc7',
  void: '649d59566076ba9baa84ae062b76b8fcef57004b01a2d36b6d47d47c2969334a',
  mirror: 'dac87311560b03761a254b404de26f9a693b3b8f00b171d2614226ecb52d08dd',
};
const audioLines = ['# 음원 5트랙 SHA-256 (public vs dist vs 기준선) — CMD-20261225-046'];
const audioResult = {};
for (const [name, base] of Object.entries(BASELINE_AUDIO)) {
  const pub = `public/audio/${name}.mp3`;
  const dst = `dist/audio/${name}.mp3`;
  const ps = existsSync(pub) ? sha(pub) : null;
  const ds = existsSync(dst) ? sha(dst) : null;
  const ok = ps === base && ds === base;
  audioResult[name] = { public: ps, dist: ds, baseline: base, equal: ok };
  audioLines.push(`${name} public=${ps} dist=${ds} baseline=${base} ${ok ? 'EQUAL' : 'MISMATCH'}`);
}
writeFileSync(join(OUTDIR, 'audio-sha256.txt'), audioLines.join('\n') + '\n');

// ── git / 제품 diff / 버전 ──────────────────────────────────────────────────
const git = (args) => run('git', args, 30000);
const head = git(['rev-parse', 'HEAD']).out.trim();
const branch = git(['rev-parse', '--abbrev-ref', 'HEAD']).out.trim();
const originMain = git(['rev-parse', 'origin/main']).out.trim();
const diff = git(['diff', '21c7c73', '--', 'src', 'public', 'package.json']);
const productDiffLines = diff.out.trim() === '' ? 0 : diff.out.trimEnd().split('\n').length;
writeFileSync(join(OUTDIR, 'product-diff.txt'), diff.out);

const titleSrc = readFileSync('src/components/TitleScreen.tsx', 'utf8');
const patchSrc = readFileSync('src/components/PatchNotesModal.tsx', 'utf8');
const versionCheck = {
  titleHasBeta645: /Beta 6\.4\.5/.test(titleSrc),
  titleHasBeta646: /Beta 6\.4\.6/.test(titleSrc),
  patchHasBeta645: /version:\s*'Beta 6\.4\.5'/.test(patchSrc),
  patchBeta646Count: (patchSrc.match(/6\.4\.6/g) ?? []).length,
  patchVersionEntries: (patchSrc.match(/\bversion:\s*'/g) ?? []).length,
  patchTopVersion: (patchSrc.match(/version:\s*'([^']+)'/) ?? [])[1] ?? null,
  packageJsonVersion: JSON.parse(readFileSync('package.json', 'utf8')).version,
};
writeFileSync(join(OUTDIR, 'version-check.json'), JSON.stringify(versionCheck, null, 2));

// ── CMD-045 채택 하네스 추적(참조 전용) ─────────────────────────────────────
const cmd045Dir = '/workspace/BBS_long_run_qa_instrumentation_cmd045';
const cmd045Scripts = [
  'longRunQaInstrumentationCmd045Stats.mjs',
  'longRunQaInstrumentationCmd045StatsTest.mjs',
  'longRunQaInstrumentationCmd045Session.mjs',
  'longRunQaInstrumentationCmd045Lifecycle.mjs',
  'longRunQaInstrumentationCmd045P4Compare.mjs',
  'longRunQaInstrumentationCmd045Gate.mjs',
];
const cmd045 = { dir: cmd045Dir, available: existsSync(cmd045Dir), scripts: {}, commits: {}, adoptedCommits: ['0031b58', '39f804c', 'ccd012e'], docCommits: ['54418a1', 'f5752b3'], appliedInThisWorktree: false };
if (cmd045.available) {
  for (const s of cmd045Scripts) {
    const p = join(cmd045Dir, 'scripts', s);
    if (existsSync(p)) cmd045.scripts[s] = { sha256: sha(p), bytes: statSync(p).size };
  }
  const log = spawnSync('git', ['-C', cmd045Dir, 'log', '--format=%h %s', '-8'], { encoding: 'utf8' }).stdout ?? '';
  for (const line of log.split('\n')) {
    const m = line.match(/^([0-9a-f]{7})\s+(.*)$/);
    if (m) cmd045.commits[m[1]] = m[2];
  }
  cmd045.branch = spawnSync('git', ['-C', cmd045Dir, 'rev-parse', '--abbrev-ref', 'HEAD'], { encoding: 'utf8' }).stdout.trim();
  cmd045.head = spawnSync('git', ['-C', cmd045Dir, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).stdout.trim();
}
for (const s of cmd045Scripts) {
  if (existsSync(resolve('scripts', s))) cmd045.appliedInThisWorktree = true;
}
writeFileSync(join(OUTDIR, 'cmd045-harness-tracking.json'), JSON.stringify(cmd045, null, 2));

const staticGate = {
  command: 'CMD-20261225-046 P4 static gate',
  generatedAt: new Date().toISOString(),
  git: { head, branch, originMain, baseCommit: '21c7c73' },
  checks: {
    typecheckRc: typecheck.rc,
    eslintSrcRc,
    eslintSrc: eslintSrcParsed,
    eslintTotal: eslintTotalParsed,
    framePacer: fpM ? `${fpM[1]}/${fpM[1]}` : null,
    framePacerRc: framePacer.rc,
    buildRc: build.rc,
    distIndex,
    buildMatchesBeta645Baseline: !!distIndex && distIndex.bytes === 288995
      && distIndex.sha256 === '9f31a1779ae4ebad84612e2a329c283cea5d0e303e24184d1417bd6de61b058c',
    audioUnchanged: Object.values(audioResult).every((a) => a.equal),
    audio: audioResult,
    productDiffLines,
    productDiffZero: productDiffLines === 0,
    versionCheck,
    distGlitchHits: glitchHits,
  },
  cmd045HarnessTracking: cmd045,
};
writeFileSync(join(OUTDIR, 'static-gate.json'), JSON.stringify(staticGate, null, 2));
console.log(JSON.stringify(staticGate.checks, null, 2));
console.log('wrote', join(OUTDIR, 'static-gate.json'));
