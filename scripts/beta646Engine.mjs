/**
 * CMD-20261225-048 — 엔진 비회귀 증거(동일 시드·동일 tick digest)·음원 SHA·버전·변경 범위 수집.
 *
 * 실행: PATH=/workspace/tools/node20/bin:$PATH node scripts/practiceUxCmd048Engine.mjs
 *
 * - 기준 커밋 21c7c73(Beta 6.4.5)의 src를 임시 추출해 후보와 **같은 하네스**로
 *   4보스×4패턴×기본형/강화형(32) + 미러 단계·사이클·특수 모드(22) = 54개 결정론 digest를 계산해 비교한다.
 * - 엔진 파일(src/game 기존 파일·src/lib·public) 무변경, 음원 5트랙 SHA-256 불변, 버전/패치노트 0,
 *   Glitch/Root 변경 0을 git 기준으로 함께 기록한다.
 * - 결과: docs/data/practice-ux-cmd048/engine.json
 */
import { build } from 'esbuild';
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE = '21c7c73';
const OUT_DIR = join('docs', 'data', 'beta-646', 'release');
mkdirSync(OUT_DIR, { recursive: true });
mkdirSync('.tmp-test', { recursive: true });

const harness = String.raw`
import { createHash } from 'node:crypto';
import { spawnAttack } from './src/game/bullets';
import { createGearKnightState, startGearAttack, stepGearKnight, spawnThrowWave } from './src/game/gearKnight';
import { createVoidEngine, startVoidPattern, stepVoid } from './src/game/voidBoss';
import { mirrorPracticeProgramFor } from './src/game/mirrorBattleFlow';

function mulberry32(seed) {
  let a = seed;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function sha(v) {
  return createHash('sha256').update(typeof v === 'string' ? v : JSON.stringify(v)).digest('hex');
}
const out = {};

// 크로노: 1단계 고정 연습, 강화형은 hard 수치(TitleScreen.startPractice와 같음)
for (const pattern of ['hands', 'radial', 'hourglass', 'blades']) {
  for (const tier of ['basic', 'enhanced']) {
    const difficulty = tier === 'enhanced' ? 'hard' : 'normal';
    Math.random = mulberry32(1000);
    const waves = [];
    for (let tick = 1; tick < 450; tick += 88) {
      waves.push(spawnAttack(pattern, tick, 240, 110, 240, 410, 1, tick / 450, difficulty));
    }
    out['chrono/' + pattern + '/' + tier] = sha(waves);
  }
}

// 기어 나이트: 연습 난이도는 normal 고정, 강화 플래그는 throw·slash에만 전달(컴포넌트와 같은 값)
for (const pattern of ['throw', 'slash', 'rotor', 'chain']) {
  for (const tier of ['basic', 'enhanced']) {
    Math.random = mulberry32(2000);
    const s = createGearKnightState();
    const enhanced = tier === 'enhanced' && (pattern === 'throw' || pattern === 'slash');
    startGearAttack(s, pattern, 'normal', 1, 240, enhanced, undefined, {});
    if (pattern === 'throw') {
      spawnThrowWave(s, 'normal', 1, 240, 110, 240, 380, enhanced, enhanced ? -0.22 : 0, {});
    }
    const frames = [JSON.stringify({ rotors: s.rotors, thrown: s.thrown, slashes: s.slashes, chain: s.chainGears })];
    for (let i = 0; i < 160; i += 1) {
      if (pattern === 'throw' && enhanced) {
        if (i > 0 && (i - 48) % 180 === 0) spawnThrowWave(s, 'normal', 1, 240, 110, 240, 380, true, 0.22, {});
        else if (i > 0 && i % 180 === 0) spawnThrowWave(s, 'normal', 1, 240, 110, 240, 380, true, -0.22, {});
      } else if (pattern === 'throw' && i > 0 && i % 100 === 0) {
        spawnThrowWave(s, 'normal', 1, 240, 110, 240, 380, false, 0, {});
      }
      if (pattern === 'slash' && i > 0 && i % 150 === 0 && s.slashes.length === 0) {
        startGearAttack(s, 'slash', 'normal', 1, 240, enhanced, undefined, {});
      }
      stepGearKnight(s, 'normal');
      if (i % 8 === 0) frames.push(JSON.stringify({ r: s.rotors, t: s.thrown, sl: s.slashes, c: s.chainGears }));
    }
    out['gearknight/' + pattern + '/' + tier] = sha(frames.join('|'));
  }
}

// 보이드: 연습 난이도 normal 고정, 강화형 mods = {bulletBonus:4, speedScale:1.06, cadenceScale:0.88}
for (const pattern of ['collapse', 'flip', 'orbit', 'compress']) {
  for (const tier of ['basic', 'enhanced']) {
    Math.random = mulberry32(3000);
    const mods = tier === 'enhanced' ? { bulletBonus: 4, speedScale: 1.06, cadenceScale: 0.88 } : {};
    const engine = createVoidEngine();
    const ev = startVoidPattern(engine, pattern, 'normal', 1, { x: 240, y: 380 }, mods);
    const frames = [JSON.stringify({ ev, timers: { ...engine.timers } })];
    for (let i = 0; i < 460; i += 1) {
      stepVoid(engine, 'normal', { x: 240, y: 380 }, mods);
      if (i < 30 || i % 15 === 0) {
        frames.push(JSON.stringify({
          timers: { ...engine.timers }, bullets: engine.bullets.length,
          collapse: engine.collapse.phase, flip: engine.flip.phase,
          orbit: engine.orbit.core ? { ...engine.orbit.core } : null,
          compress: { phase: engine.compress.phase, halfW: engine.compress.halfW, halfH: engine.compress.halfH },
        }));
      }
    }
    out['void/' + pattern + '/' + tier] = sha(frames.join('|'));
  }
}

// 미러: 패턴 8 + 단계 8 + 사이클 10 + 반격/폭주 4
for (const pattern of ['C1', 'G1', 'V1', 'M1']) {
  for (const tier of ['basic', 'enhanced']) {
    out['mirror/pattern/' + pattern + '/' + tier] = sha(mirrorPracticeProgramFor({ pattern, tier }, { x: 240, y: 380 }));
  }
}
for (const stage of [1, 2, 3, 4]) {
  for (const tier of ['basic', 'enhanced']) {
    out['mirror/stage/' + stage + '/' + tier] = sha(mirrorPracticeProgramFor({ pattern: 'C1', tier, stage }, { x: 240, y: 380 }));
  }
}
for (const cycle of [1, 4, 6, 8, 10]) {
  for (const tier of ['basic', 'enhanced']) {
    out['mirror/cycle/' + cycle + '/' + tier] = sha(mirrorPracticeProgramFor({ pattern: 'C1', tier, cycle }, { x: 240, y: 380 }));
  }
}
for (const counterOnly of [true]) {
  for (const tier of ['basic', 'enhanced']) {
    out['mirror/counterOnly/' + tier] = sha(mirrorPracticeProgramFor({ pattern: 'C1', tier, counterOnly }, { x: 240, y: 380 }));
    out['mirror/rampage/' + tier] = sha(mirrorPracticeProgramFor({ pattern: 'C1', tier, rampage: true }, { x: 240, y: 380 }));
  }
}
console.log(JSON.stringify(out));
`;

async function runHarness(root, outfile) {
  await build({
    stdin: { contents: harness, resolveDir: root, loader: 'ts', sourcefile: 'cmd048Digest.ts' },
    bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'error',
  });
  const stdout = execSync(`node "${outfile}"`, { encoding: 'utf8', maxBuffer: 1024 * 1024 * 32 });
  return JSON.parse(stdout.trim());
}

const tmpBase = mkdtempSync(join(tmpdir(), 'cmd049-base-'));
try {
  execSync(`git archive ${BASE} src | tar -x -C "${tmpBase}"`, { stdio: ['ignore', 'ignore', 'pipe'] });
  const baseDigest = await runHarness(tmpBase, '.tmp-test/cmd048-digest-base.mjs');
  const candDigest = await runHarness(process.cwd(), '.tmp-test/cmd048-digest-cand.mjs');
  const keys = Object.keys(candDigest).sort();
  const baseKeys = Object.keys(baseDigest).sort();
  const mismatches = [];
  const digestTable = {};
  for (const key of keys) {
    const same = baseDigest[key] === candDigest[key];
    digestTable[key] = { base: baseDigest[key], candidate: candDigest[key], equal: same };
    if (!same) mismatches.push(key);
  }
  const keySetEqual = JSON.stringify(keys) === JSON.stringify(baseKeys);

  // 변경 파일 범위
  const changedFiles = execSync(`git diff --name-status ${BASE} -- src public package.json`, { encoding: 'utf8' })
    .trim().split('\n').filter(Boolean).map((line) => {
      const [status, ...rest] = line.split('\t');
      return { status, path: rest.join('\t') };
    });
  const changedExistingEngine = changedFiles.filter((f) =>
    (f.path.startsWith('src/game/') && f.path !== 'src/game/practiceUi.ts')
    || f.path.startsWith('src/lib/')
    || f.path.startsWith('public/'));
  const changedComponents = changedFiles.filter((f) => f.path.startsWith('src/components/')).map((f) => f.path);
  const changedOther = changedFiles.filter((f) =>
    !f.path.startsWith('src/components/')
    && !(f.path.startsWith('src/game/') && f.path !== 'src/game/practiceUi.ts')
    && !f.path.startsWith('src/lib/') && !f.path.startsWith('public/'));

  // 음원 5트랙 SHA-256 (기준 vs 현재)
  const audioFiles = ['chrono.mp3', 'gearknight.mp3', 'mirror.mp3', 'title.mp3', 'void.mp3'];
  const audio = audioFiles.map((name) => {
    const cur = createHash('sha256').update(readFileSync(join('public', 'audio', name))).digest('hex');
    const baseBuf = execSync(`git show ${BASE}:public/audio/${name}`, { maxBuffer: 1024 * 1024 * 32 });
    const base = createHash('sha256').update(baseBuf).digest('hex');
    return { file: `public/audio/${name}`, base, candidate: cur, equal: base === cur, bytes: readFileSync(join('public', 'audio', name)).length };
  });

  // 버전·패치노트·Glitch/Root
  const title = readFileSync('src/components/TitleScreen.tsx', 'utf8');
  const changelogDiff = execSync(`git diff --stat ${BASE} -- docs/CHANGELOG.md`, { encoding: 'utf8' }).trim();
  const patchNotes = readFileSync('src/components/PatchNotesModal.tsx', 'utf8');
  const version = {
    titleHasBeta646: title.includes('Beta 6.4.6'),
    titleHasBeta645: title.includes('Beta 6.4.5'),
    patchNotesHasBeta646: patchNotes.includes("version: 'Beta 6.4.6'"),
    patchNotesHasBeta645: patchNotes.includes("version: 'Beta 6.4.5'"),
    patchNotesEntries: (patchNotes.match(/version: 'Beta /g) ?? []).length,
    srcOtherBeta645: execSync('grep -rlI "6\\.4\\.5" src || true', { encoding: 'utf8' }).trim().split('\n').filter((p) => p && p !== 'src/components/PatchNotesModal.tsx').join(','),
    changelogInfo: changelogDiff,
  };
  const glitchRoot = execSync(`git diff --name-only ${BASE} -- src public | grep -iE 'glitch|root' || true`, { encoding: 'utf8' }).trim();
  const glitchAudio = existsSync(join('public', 'audio', 'glitch.mp3'));

  const result = {
    meta: {
      cmd: 'CMD-20261225-049', base: BASE, kind: 'engine-nonregression-digest',
      note: '기준 21c7c73 src를 임시 추출해 후보와 같은 하네스로 결정론 digest 비교. 구조물·탄환·미러 프로그램·모디파이어 실제 함수 사용.',
    },
    digest: { total: keys.length, equal: keys.length - mismatches.length, mismatches, keySetEqual, table: digestTable },
    changes: { totalChanged: changedFiles.length, changedExistingEngine, changedComponents, changedOther, changedFiles },
    audio: { allEqual: audio.every((a) => a.equal), tracks: audio },
    version,
    glitchRoot: { diffFiles: glitchRoot, glitchAudioPresent: glitchAudio },
    pass: {
      digestEqual: mismatches.length === 0 && keySetEqual,
      engineFilesUnchanged: changedExistingEngine.length === 0,
      audioUnchanged: audio.every((a) => a.equal),
      versionFinal: version.titleHasBeta646 && !version.titleHasBeta645 && version.patchNotesHasBeta646 && version.patchNotesHasBeta645 && version.patchNotesEntries === 45 && version.srcOtherBeta645 === '',
      glitchRootZero: glitchRoot === '' && !glitchAudio,
    },
  };
  writeFileSync(join(OUT_DIR, 'engine.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify({
    digestTotal: keys.length, digestEqual: keys.length - mismatches.length, mismatches,
    engineFilesUnchanged: changedExistingEngine.length === 0,
    changedComponents, changedOther,
    audioEqual: audio.every((a) => a.equal), versionUnchanged: result.pass.versionUnchanged, glitchRootZero: result.pass.glitchRootZero,
  }));
  const allPass = Object.values(result.pass).every(Boolean);
  if (!allPass) process.exit(1);
} finally {
  rmSync(tmpBase, { recursive: true, force: true });
}
