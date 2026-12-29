/**
 * CMD-20261225-013 P0 — A 단독(Beta 6.3.6) 반격 라벨 스프라이트 캐시 추가 경계 QA.
 *
 * GPT 조건부 경계 4항:
 *  ① 글꼴 생성 전후 일치 — 최초 캐시 생성(오프스크린 fillText)과 메인 fillText의 글꼴·정렬·그림자·색 동일,
 *     document.fonts.ready 전후 동일, 생성 프레임(build)과 재사용 프레임(hit) 픽셀 동일, 호출자 ctx.font가 달라도 canonical로 정렬.
 *  ② 페이지 확대·축소(DPR 1/1.25/1.5/2/3) · 세션 중 DPR 변경(CDP) · 화면 크기 변화(뷰포트/CSS 표시 크기)에서 캐시 유효성.
 *  ③ 호출자 Canvas transform · globalAlpha · globalCompositeOperation 유지(비항등 변환은 fillText 폴백).
 *  ④ 글꼴 불일치: 다른 글꼴 옵션은 새 키로 재생성, 호출자 글꼴이 달라도 canonical로 맞춰 그린다.
 *     + 범위 외 한계 확인: 같은 글꼴 문자열의 실제 래스터가 늦게 로드된 커스텀 웹폰트로 바뀌는 경우(앱은 @font-face 미사용).
 *  + B(남은 시간 캐시) 미사용 확인: 4보스 스윕 후 counterTimeTextCache builds/hits/misses 0.
 *
 * 실행:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers LD_LIBRARY_PATH=... \
 *   node scripts/counterUiBoundaryQa013.mjs --cand-dir . --base-dir /workspace/_cmd012_base \
 *        --font /workspace/syslibs/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf \
 *        --out docs/data/beta-636/release/boundary-qa.json
 *
 * ── CMD-20261225-037 P4: QA 기준선 보호 가드 (QA 스크립트 전용 · 제품 코드 아님) ──
 * CMD-20261225-036에서 채택된 QA 계약 정비 4건을 이 스크립트에 구현한다.
 *  ① 기준선 사전 검증: 비교 계측(번들·브라우저 실행) 전에 기준선 디렉터리의 실제 내용을 검사한다.
 *     - 기준선은 CMD-012 이전 순수 벡터 fillText 기준선(PURE_FILLTEXT_PRE_CMD012)만 허용한다.
 *       (`src/game/counterTextSpriteCache.ts` 부재 · `src/game/counter.ts`에 스프라이트 캐시 참조 없음)
 *     - 후보 A+B 스프라이트 캐시 트리(예: /workspace/BBS_counter_ui_cmd012)나 현재 Beta 6.4.3 트리를
 *       기준선으로 지정하면 비교 실행 전에 명시적으로 거부한다(exit 3).
 *     - 존재하지 않는 경로는 명시적 오류로 종료한다(exit 2).
 *  ② 기준선 종류·해시 기록: 경로 이름이 아니라 실제 파일 내용(SHA-256)과 커밋을 검증·기록한다.
 *     - 순수 기준선 `src/game/counter.ts`의 고정 SHA-256과 다르면 해시 불일치로 거부한다(exit 4).
 *     - 결과 JSON에 candidateDir·candidateCommit·candidateFileHashes·baselineDir·baselineCommit·
 *       baselineKind·baselineFileHashes·baselineValidation·effectiveArguments를 기록한다.
 *  ③ 합성 E 검사 계약(기존 조건 그대로 유지 — 약화 없음):
 *     - 실사용 경로 및 lighter 등 일반 검사: 허용 오차 8(Δ>8 0쌍).
 *     - alpha0.5 · multiply · alpha0.6+lighter(경로 밖 비기본 합성): 호출자 Canvas 상태 보존 +
 *       최대 채널 차 ≤64 별도 조건(E 섹션 기존 check 그대로).
 *     - 비항등 변환: 벡터 fillText 폴백(빌드 0)·기준선과 픽셀 diff 0·호출자 상태 보존(기존 check 그대로).
 *  ④ 실제 실행 인자 기록: argv·해석된 경로·글꼴·cwd·node/스크립트 해시·시각을 effectiveArguments에 남긴다.
 *  - 정상 기준선 확인 전에는 번들 생성·브라우저 비교 계측을 시작하지 않는다.
 *  - 과거 오지정 재현은 별도 진단 하네스(예: cmd034MisbaseLocalize.mjs)로만 보존하며 공식 합격 결과로 쓰지 않는다.
 */
import { chromium } from 'playwright';
import { build } from 'esbuild';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const args = {};
for (let i = 2; i < process.argv.length; i += 1) {
  const k = process.argv[i]; if (!k.startsWith('--')) continue;
  const next = process.argv[i + 1];
  if (next === undefined || next.startsWith('--')) args[k.slice(2)] = true; else { args[k.slice(2)] = next; i += 1; }
}
const CAND = path.resolve(args['cand-dir'] ?? '.');
const BASE = path.resolve(args['base-dir'] ?? '/workspace/_cmd012_base');
const OUT = path.resolve(args.out ?? 'docs/data/beta-636/release/boundary-qa.json');
const FONT_FILE = path.resolve(args.font ?? '/workspace/syslibs/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf');
const OUT_DIR = path.dirname(OUT);
fs.mkdirSync(OUT_DIR, { recursive: true });

// ── CMD-037 P4 기준선 보호 가드 (비교 계측 전 사전 검증) ─────────────────────
const SCRIPT_PATH = fileURLToPath(import.meta.url);
const sha256File = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const gitHead = (dir) => { try { return execFileSync('git', ['-C', dir, 'rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return null; } };
// CMD-012 이전 순수 벡터 fillText 기준선(/workspace/_cmd012_base · commit ef05f05)의 실제 내용 해시.
const EXPECTED_PURE_BASELINE = {
  kind: 'PURE_FILLTEXT_PRE_CMD012',
  commit: 'ef05f05bd649095f5d24f8ad70eb7a08be2a510b',
  counterTsSha256: 'b81b38589fff75892630d3e768b73c2f8542d61f7fe05b0ab8f8a2672dce14dd',
  counterTsBytes: 160,
};
const GUARD_PATHS = ['src/game/counter.ts', 'src/game/counterTextSpriteCache.ts'];
const hashSet = (dir) => Object.fromEntries(GUARD_PATHS.map((rel) => { const p = path.join(dir, rel); return [rel, fs.existsSync(p) ? sha256File(p) : null]; }));
const effectiveArguments = {
  argv: process.argv.slice(2),
  candDir: CAND, baseDir: BASE, out: OUT, font: FONT_FILE, cwd: process.cwd(),
  node: process.version, script: SCRIPT_PATH, scriptSha256: fs.existsSync(SCRIPT_PATH) ? sha256File(SCRIPT_PATH) : null,
  invokedAt: new Date().toISOString(),
};
function guardFail(exitCode, reason, baselineKind, extra = {}) {
  const validation = { ok: false, reason, exitCode, expectedPureBaseline: EXPECTED_PURE_BASELINE, ...extra };
  const out = {
    generatedAt: new Date().toISOString(), cmd: 'CMD-20261225-013/037 boundary QA (guarded)',
    candidateDir: CAND, candidateCommit: gitHead(CAND), candidateFileHashes: fs.existsSync(CAND) ? hashSet(CAND) : null,
    baselineDir: BASE, baselineCommit: fs.existsSync(BASE) ? gitHead(BASE) : null, baselineKind, baselineFileHashes: fs.existsSync(BASE) ? hashSet(BASE) : null,
    baselineValidation: validation, effectiveArguments: effectiveArguments,
    officialResult: false, passed: 0, failed: 0, checks: [], notes: ['기준선 사전 검증 실패 — 비교 계측을 시작하지 않았다. 이 JSON은 공식 합격 결과로 사용할 수 없다.'], sections: {},
  };
  fs.writeFileSync(OUT, `${JSON.stringify(out, null, 2)}\n`);
  console.error(`✗ [baseline-guard] 기준선 거부 (exit ${exitCode}): ${reason}`);
  console.error(`  baselineDir=${BASE} kind=${baselineKind} commit=${out.baselineCommit} files=${JSON.stringify(out.baselineFileHashes)}`);
  process.exit(exitCode);
}
function validateBaseline() {
  const checks = [];
  const candC = path.join(CAND, 'src/game/counter.ts');
  const candCache = path.join(CAND, 'src/game/counterTextSpriteCache.ts');
  if (!fs.existsSync(candC) || !fs.existsSync(candCache)) guardFail(3, `후보 트리에 반격 라벨 스프라이트 캐시가 없다(후보 A 이상 스프라이트 캐시 트리여야 함): ${CAND}`, 'CANDIDATE_INVALID');
  if (!fs.existsSync(BASE)) guardFail(2, `기준선 경로가 존재하지 않는다: ${BASE}`, 'MISSING_PATH');
  if (!fs.statSync(BASE).isDirectory()) guardFail(2, `기준선 경로가 디렉터리가 아니다: ${BASE}`, 'INVALID_PATH');
  const baseCounter = path.join(BASE, 'src/game/counter.ts');
  const baseCache = path.join(BASE, 'src/game/counterTextSpriteCache.ts');
  if (!fs.existsSync(baseCounter)) guardFail(2, `기준선에 src/game/counter.ts가 없다: ${BASE}`, 'INVALID_BASELINE');
  if (path.resolve(CAND) === path.resolve(BASE)) guardFail(3, `후보 트리 자체를 기준선으로 지정했다(현재 Beta 6.4.3 트리 오지정 해당): ${BASE}`, 'CANDIDATE_TREE_AS_BASELINE');
  const baseSrc = fs.readFileSync(baseCounter, 'utf8');
  const hasCacheFile = fs.existsSync(baseCache);
  const refsSprite = /counterTextSpriteCache|counterLabelTextCache|counterTimeTextCache/.test(baseSrc);
  if (hasCacheFile || refsSprite) guardFail(3, `기준선이 순수 fillText가 아니라 스프라이트 캐시 후보(A+B) 트리다(counterTextSpriteCache.ts 존재=${hasCacheFile} · counter.ts 참조=${refsSprite}): ${BASE}`, 'CANDIDATE_SPRITE_CACHE_BASELINE');
  const baseHash = sha256File(baseCounter);
  if (baseHash !== EXPECTED_PURE_BASELINE.counterTsSha256) guardFail(4, `기준선 해시 불일치 — 같은 경로라도 src/game/counter.ts 내용이 순수 fillText 기준선과 다르다: got ${baseHash} expected ${EXPECTED_PURE_BASELINE.counterTsSha256}`, 'PURE_FILLTEXT_HASH_MISMATCH', { actualSha256: baseHash });
  const candHash = sha256File(candC);
  if (candHash === baseHash) guardFail(3, `후보가 기준선과 동일한 순수 fillText counter.ts다(스프라이트 캐시 후보가 아님): ${CAND}`, 'CANDIDATE_SAME_AS_BASELINE');
  checks.push('baseline_dir_exists', 'counter_ts_exists', 'not_sprite_cache_candidate', 'not_candidate_tree', 'counter_ts_sha256_matches_pinned_pure_baseline', 'candidate_is_sprite_cache_tree');
  const baseCommit = gitHead(BASE);
  return {
    ok: true,
    checks,
    baselineKind: EXPECTED_PURE_BASELINE.kind,
    baselineCommit: baseCommit,
    baselineCommitMatchesPinned: baseCommit === EXPECTED_PURE_BASELINE.commit,
    baselineCounterTsSha256: baseHash,
    expectedPureBaseline: EXPECTED_PURE_BASELINE,
    validatedAt: new Date().toISOString(),
  };
}
const BASELINE_GUARD = validateBaseline();

async function bundle(srcDir, globalName, tag, includeCaches) {
  const outfile = path.join(OUT_DIR, `.boundary-qa-${tag}.js`);
  const srcs = [
    `export { drawCounterTiming, isPerfectTiming, counterProgress, PERFECT_FROM, PERFECT_TO, COUNTER_WINDOW } from './src/game/counter.ts';`,
    ...(includeCaches ? [`export { counterLabelTextCache, counterTimeTextCache } from './src/game/counterTextSpriteCache.ts';`] : []),
  ];
  await build({ stdin: { contents: srcs.join('\n'), resolveDir: srcDir, loader: 'ts' }, bundle: true, format: 'iife', globalName, outfile, logLevel: 'silent' });
  return outfile;
}
const candBundle = await bundle(CAND, 'Cand', 'cand', true);
const baseBundle = await bundle(BASE, 'Base', 'base', false);

const fontBytes = fs.readFileSync(FONT_FILE);
const qaServer = http.createServer((req, res) => {
  const u = (req.url ?? '/').split('?')[0];
  if (u === '/' || u === '/index.html') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end('<!doctype html><html><body></body></html>'); return; }
  if (u === '/QaLateFont.ttf') { res.writeHead(200, { 'Content-Type': 'font/ttf', 'Access-Control-Allow-Origin': '*' }); res.end(fontBytes); return; }
  const f = path.join(OUT_DIR, path.basename(decodeURIComponent(u)));
  if (!fs.existsSync(f)) { res.writeHead(404); res.end('nf'); return; }
  res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
  res.end(fs.readFileSync(f));
});
await new Promise((r) => qaServer.listen(0, '127.0.0.1', r));
const qaUrl = `http://127.0.0.1:${qaServer.address().port}/`;

const report = {
  generatedAt: new Date().toISOString(),
  cmd: 'CMD-20261225-013/037 boundary QA (guarded)',
  officialResult: true,
  candidateDir: CAND,
  candidateCommit: gitHead(CAND),
  candidateFileHashes: hashSet(CAND),
  baselineDir: BASE,
  baselineCommit: BASELINE_GUARD.baselineCommit,
  baselineKind: BASELINE_GUARD.baselineKind,
  baselineFileHashes: hashSet(BASE),
  baselineValidation: BASELINE_GUARD,
  effectiveArguments,
  candDir: CAND, baseDir: BASE, checks: [], notes: [], sections: {},
};
let passed = 0; let failed = 0;
function check(name, ok, detail) {
  if (ok) passed += 1; else failed += 1;
  report.checks.push({ name, ok, ...(detail === undefined ? {} : { detail }) });
  console.log(`${ok ? '✓' : '✗'} ${name}${ok || detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 300)}`}`);
}

const FONT_CANON = 'bold 12px ui-sans-serif, system-ui, sans-serif';
const PRELUDE = () => {
  const W = 480;
  const ACCENTS = [
    { name: 'chrono', line: 'rgba(251, 191, 36, 0.9)', perfect: '#fef08a', label: '#fde68a', target: { x: 240, y: 108, radius: 52 } },
    { name: 'gearknight', line: 'rgba(148, 163, 184, 0.95)', perfect: '#67e8f9', label: '#a5f3fc', target: { x: 240, y: 120, radius: 64 } },
    { name: 'void', line: 'rgba(148, 163, 184, 0.95)', perfect: '#c4b5fd', label: '#ddd6fe', target: { x: 240, y: 130, radius: 64 } },
    { name: 'mirror', line: 'rgba(148, 163, 184, 0.95)', perfect: '#5eead4', label: '#ccfbf1', target: { x: 240, y: 120, radius: 62 } },
  ];
  window.__qa = {
    W, ACCENTS,
    make(extra) { const cv = document.createElement('canvas'); cv.width = W; cv.height = W; const ctx = cv.getContext('2d', { willReadFrequently: true, ...(extra ?? {}) }); return { cv, ctx }; },
    bg(ctx) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.shadowBlur = 0; ctx.shadowColor = 'rgba(0,0,0,0)'; ctx.setLineDash([]); ctx.fillStyle = '#0b1220'; ctx.fillRect(0, 0, W, W); ctx.fillStyle = 'rgba(148,163,184,0.35)'; ctx.fillRect(100, 420, 280, 40); ctx.fillStyle = 'rgba(254,240,138,0.6)'; ctx.fillRect(200, 424, 80, 8); },
    async diff(ctxA, ctxB) { const a = ctxA.getImageData(0, 0, W, W).data; const b = ctxB.getImageData(0, 0, W, W).data; let diffPx = 0, max = 0, gt8 = 0, gt16 = 0; for (let i = 0; i < a.length; i += 4) { let d = 0; for (let k = 0; k < 4; k++) d = Math.max(d, Math.abs(a[i + k] - b[i + k])); if (d > 0) diffPx++; if (d > max) max = d; if (d > 8) gt8++; if (d > 16) gt16++; } return { diffPx, max, gt8, gt16 }; },
    state(ctx) { return { font: ctx.font, textAlign: ctx.textAlign, textBaseline: ctx.textBaseline, fillStyle: String(ctx.fillStyle), strokeStyle: String(ctx.strokeStyle), shadowBlur: ctx.shadowBlur, shadowColor: ctx.shadowColor, globalAlpha: ctx.globalAlpha, globalCompositeOperation: ctx.globalCompositeOperation, lineWidth: ctx.lineWidth, lineCap: ctx.lineCap, lineJoin: ctx.lineJoin, dash: JSON.stringify(ctx.getLineDash()), m: (() => { const m = ctx.getTransform(); return [m.a, m.b, m.c, m.d, m.e, m.f]; })() }; },
    stats() { return { label: window.Cand.counterLabelTextCache.stats(), time: window.Cand.counterTimeTextCache.stats() }; },
    reset() { window.Cand.counterLabelTextCache.reset(); window.Cand.counterTimeTextCache.reset(); },
  };
};

const browser = await chromium.launch({ headless: true });
async function newPage(opts = {}) {
  const ctx = await browser.newContext(opts.context ?? { viewport: { width: 520, height: 520 } });
  const page = await ctx.newPage();
  await page.goto(qaUrl, { waitUntil: 'domcontentloaded' });
  await page.evaluate(PRELUDE);
  if (opts.beforeBundle) await page.evaluate(opts.beforeBundle);
  await page.addScriptTag({ path: baseBundle });
  await page.addScriptTag({ path: candBundle });
  return { ctx, page };
}
const CANON = FONT_CANON;

// ── A. B 인스턴스 미사용 + 기본 4보스×10 tick 픽셀 (fresh DPR1) ───────────────
{
  const { ctx, page } = await newPage();
  const r = await page.evaluate(async () => {
    const qa = window.__qa; qa.reset();
    const b = qa.make(), c = qa.make(); let max = 0, gt8 = 0, gt16 = 0, pairs = 0;
    for (const a of qa.ACCENTS) for (const t of [270, 200, 122, 121, 100, 54, 53, 30, 1, 0]) {
      qa.bg(b.ctx); qa.bg(c.ctx);
      window.Base.drawCounterTiming(b.ctx, { timer: t, tick: 7, target: a.target, accent: a });
      window.Cand.drawCounterTiming(c.ctx, { timer: t, tick: 7, target: a.target, accent: a });
      const d = await qa.diff(b.ctx, c.ctx); pairs += 1; if (d.max > max) max = d.max; if (d.gt8) gt8 += 1; if (d.gt16) gt16 += 1;
    }
    return { pairs, max, gt8, gt16, stats: qa.stats() };
  });
  report.sections.A = r;
  check('A1 4보스×10 tick 기준선 대비 최대 채널 차 ≤8 · Δ>8 0쌍 · Δ>16 0쌍', r.max <= 8 && r.gt8 === 0 && r.gt16 === 0, r);
  check('A2 B 인스턴스(counterTimeTextCache) 미사용: builds 0 · hits 0 · misses 0', r.stats.time.builds === 0 && r.stats.time.hits === 0 && r.stats.time.misses === 0, r.stats.time);
  check('A3 A 라벨 캐시: 4보스 8조합 빌드(entries 8) · hits > 0', r.stats.label.builds === 8 && r.stats.label.entries === 8 && r.stats.label.hits > 0, r.stats.label);
  await ctx.close();
}

// ── B. ① 글꼴 생성 전후 일치 ────────────────────────────────────────────────
{
  const { ctx, page } = await newPage();
  const r = await page.evaluate(async () => {
    const qa = window.__qa; qa.reset();
    const fontsBefore = { status: document.fonts.status, size: document.fonts.size, check: document.fonts.check('bold 12px ui-sans-serif, system-ui, sans-serif') };
    // fillText · drawImage 호출 인자 기록(오프스크린 첫 생성 vs 메인 스프라이트 그리기)
    const calls = [];
    const proto = CanvasRenderingContext2D.prototype; const origFT = proto.fillText; const origDI = proto.drawImage;
    proto.fillText = function (text, x, y, ...rest) {
      calls.push({ kind: 'fillText', text: String(text), x, y, font: this.font, align: this.textAlign, blur: this.shadowBlur, shadowColor: this.shadowColor, fill: String(this.fillStyle), w: this.canvas?.width, h: this.canvas?.height, connected: !!this.canvas?.isConnected });
      return origFT.call(this, text, x, y, ...rest);
    };
    proto.drawImage = function (src, ...rest) {
      if (src && src.tagName === 'CANVAS' && !src.isConnected && src.width <= 200) calls.push({ kind: 'spriteDrawImage', font: this.font, align: this.textAlign, blur: this.shadowBlur, fill: String(this.fillStyle), w: src.width, h: src.height });
      return origDI.call(this, src, ...rest);
    };
    const b = qa.make(), c = qa.make(); const a = qa.ACCENTS[0];
    qa.bg(b.ctx); qa.bg(c.ctx);
    window.Base.drawCounterTiming(b.ctx, { timer: 200, tick: 5, target: a.target, accent: a });
    const afterBase = { font: b.ctx.font, state: qa.state(b.ctx) };
    calls.length = 0;
    window.Cand.drawCounterTiming(c.ctx, { timer: 200, tick: 5, target: a.target, accent: a });
    const firstCandCalls = calls.slice();
    const afterCand = { font: c.ctx.font, state: qa.state(c.ctx) };
    const firstDiff = await qa.diff(b.ctx, c.ctx);
    const statsAfterFirst = qa.stats();
    // build 프레임 vs hit 프레임 동일성 (같은 timer 재호출)
    const c0 = qa.make(), c1 = qa.make(); qa.bg(c0.ctx); qa.bg(c1.ctx);
    window.Cand.drawCounterTiming(c0.ctx, { timer: 150, tick: 5, target: a.target, accent: a });
    const buildFrameStats = qa.stats();
    qa.bg(c1.ctx);
    window.Cand.drawCounterTiming(c1.ctx, { timer: 150, tick: 5, target: a.target, accent: a });
    const hitFrameStats = qa.stats();
    const buildVsHit = await qa.diff(c0.ctx, c1.ctx);
    // document.fonts.ready 이후: 같은 보스 재그리기는 캐시 히트만(재빌드 0), 나머지 보스 조합은 최초 빌드 1회씩
    await document.fonts.ready;
    const fontsAfter = { status: document.fonts.status, size: document.fonts.size, check: document.fonts.check('bold 12px ui-sans-serif, system-ui, sans-serif') };
    const buildsBeforeReady = qa.stats().label.builds;
    qa.bg(c.ctx); window.Cand.drawCounterTiming(c.ctx, { timer: 200, tick: 5, target: a.target, accent: a });
    const afterReadyChrono = qa.stats();
    const b2 = qa.make(), c2 = qa.make(); let max = 0, gt8 = 0, pairs = 0;
    for (const acc of qa.ACCENTS) for (const t of [270, 200, 122, 121, 100, 54, 53, 30, 1, 0]) {
      qa.bg(b2.ctx); qa.bg(c2.ctx);
      window.Base.drawCounterTiming(b2.ctx, { timer: t, tick: 7, target: acc.target, accent: acc });
      window.Cand.drawCounterTiming(c2.ctx, { timer: t, tick: 7, target: acc.target, accent: acc });
      const d = await qa.diff(b2.ctx, c2.ctx); pairs += 1; if (d.max > max) max = d.max; if (d.gt8) gt8 += 1;
    }
    const afterReadyStats = qa.stats();
    proto.fillText = origFT; proto.drawImage = origDI;
    return { fontsBefore, fontsAfter, afterBase, afterCand, firstCandCalls, firstDiff, statsAfterFirst, buildFrameStats, hitFrameStats, buildVsHit, buildsBeforeReady, afterReadyChrono, readySweep: { pairs, max, gt8 }, afterReadyStats, canonicalFont: 'bold 12px ui-sans-serif, system-ui, sans-serif' };
  });
  report.sections.B = r;
  const offscreenCall = r.firstCandCalls.find((c) => c.kind === 'fillText' && c.connected === false);
  const spriteCall = r.firstCandCalls.find((c) => c.kind === 'spriteDrawImage');
  check('B1 최초 캐시 생성 오프스크린 fillText가 기준선 라벨과 같은 글꼴·정렬·그림자·색·좌표·480×480', !!offscreenCall && offscreenCall.font === r.canonicalFont && offscreenCall.align === 'center' && offscreenCall.blur === 6 && offscreenCall.shadowColor === 'rgba(2, 6, 23, 0.9)' && offscreenCall.fill === '#fde68a' && offscreenCall.x === 240 && offscreenCall.y === 432 && offscreenCall.w === 480 && offscreenCall.h === 480, { offscreenCall, calls: r.firstCandCalls });
  check('B1b 스프라이트 drawImage 시 ctx.font가 canonical 글꼴·center·라벨 색과 일치(그림자 0으로 이미지 그림자만 사용)', !!spriteCall && spriteCall.font === r.canonicalFont && spriteCall.align === 'center' && spriteCall.blur === 0 && spriteCall.fill === '#fde68a', spriteCall);
  check('B2 그리기 후 상태 14종(글꼴 포함) 기준선과 동일 — save/restore가 호출자 ctx.font(10px sans-serif)를 그대로 복원', JSON.stringify(r.afterBase.state) === JSON.stringify(r.afterCand.state) && r.afterBase.font === r.afterCand.font, { afterBase: r.afterBase, afterCand: r.afterCand });
  check('B3 최초 생성 프레임 기준선 대비 ≤8/255 · Δ>8 0', r.firstDiff.max <= 8 && r.firstDiff.gt8 === 0, r.firstDiff);
  check('B4 생성 프레임(build)과 재사용 프레임(hit) 픽셀 완전 동일', r.buildVsHit.diffPx === 0 && r.hitFrameStats.label.hits === r.buildFrameStats.label.hits + 1 && r.hitFrameStats.label.builds === r.buildFrameStats.label.builds, { buildVsHit: r.buildVsHit, build: r.buildFrameStats.label.builds, hitBuilds: r.hitFrameStats.label.builds, hitHits: r.hitFrameStats.label.hits });
  check('B5 document.fonts.ready 전후 상태 동일(loaded·size 0·check true) · ready 후 같은 보스 재그리기 재빌드 0 · 4보스 40쌍 ≤8/Δ>8 0', JSON.stringify(r.fontsBefore) === JSON.stringify(r.fontsAfter) && r.fontsAfter.size === 0 && r.fontsAfter.status === 'loaded' && r.afterReadyChrono.label.builds === r.buildsBeforeReady && r.afterReadyStats.label.builds === 8 && r.readySweep.pairs === 40 && r.readySweep.max <= 8 && r.readySweep.gt8 === 0, { fontsBefore: r.fontsBefore, fontsAfter: r.fontsAfter, builds: [r.buildsBeforeReady, r.afterReadyChrono.label.builds, r.afterReadyStats.label.builds], sweep: r.readySweep });
  await ctx.close();
}

// ── C. ② DPR 1 / 1.25 / 1.5 / 2 / 3 (fresh context) ─────────────────────────
report.sections.C = {};
for (const dpr of [1, 1.25, 1.5, 2, 3]) {
  const tag = `dpr${dpr}`;
  const { ctx, page } = await newPage({ context: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: dpr } });
  const r = await page.evaluate(async () => {
    const qa = window.__qa; qa.reset();
    const b = qa.make(), c = qa.make(); let max = 0, gt8 = 0, gt16 = 0, pairs = 0;
    for (const a of qa.ACCENTS) for (const t of [270, 200, 122, 121, 100, 54, 53, 30, 1, 0]) {
      qa.bg(b.ctx); qa.bg(c.ctx);
      window.Base.drawCounterTiming(b.ctx, { timer: t, tick: 7, target: a.target, accent: a });
      window.Cand.drawCounterTiming(c.ctx, { timer: t, tick: 7, target: a.target, accent: a });
      const d = await qa.diff(b.ctx, c.ctx); pairs += 1; if (d.max > max) max = d.max; if (d.gt8) gt8 += 1; if (d.gt16) gt16 += 1;
    }
    return { dpr: window.devicePixelRatio, pairs, max, gt8, gt16, stats: qa.stats() };
  });
  report.sections.C[tag] = r;
  check(`C-${tag} fresh context DPR ${dpr}: 40쌍 최대 ≤8/255 · Δ>8 0`, r.pairs === 40 && r.max <= 8 && r.gt8 === 0 && r.gt16 === 0, r);
  await ctx.close();
}

// ── D. ② 세션 중 DPR 변경 (CDP Emulation.setDeviceMetricsOverride) — 캐시 워밍 후 재사용 ──
{
  const { ctx, page } = await newPage({ context: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 } });
  const cdp = await ctx.newCDPSession(page);
  const r = await page.evaluate(async () => {
    const qa = window.__qa; qa.reset();
    const c = qa.make();
    // DPR1에서 4보스 라벨 스프라이트 미리 생성(cache warm)
    for (const a of qa.ACCENTS) for (const t of [270, 121]) { qa.bg(c.ctx); window.Cand.drawCounterTiming(c.ctx, { timer: t, tick: 7, target: a.target, accent: a }); }
    return { warmStats: qa.stats() };
  });
  r.steps = [];
  for (const dpr of [1.25, 1.5, 2, 3, 1]) {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: dpr, mobile: false });
    await page.waitForTimeout(60);
    const step = await page.evaluate(async (dpr) => {
      const qa = window.__qa;
      const runtimeDpr = window.devicePixelRatio;
      // 캐시 그대로(워밍 유지) vs 기준선 fresh fillText
      const b = qa.make(), c = qa.make(); let maxStale = 0, gt8Stale = 0, pairs = 0;
      for (const a of qa.ACCENTS) for (const t of [270, 200, 122, 121, 100, 54, 53, 30, 1, 0]) {
        qa.bg(b.ctx); qa.bg(c.ctx);
        window.Base.drawCounterTiming(b.ctx, { timer: t, tick: 7, target: a.target, accent: a });
        window.Cand.drawCounterTiming(c.ctx, { timer: t, tick: 7, target: a.target, accent: a });
        const d = await qa.diff(b.ctx, c.ctx); pairs += 1; if (d.max > maxStale) maxStale = d.max; if (d.gt8) gt8Stale += 1;
      }
      const statsWarm = qa.stats();
      // 같은 DPR에서 캐시를 비우고 새로 빌드한 경우(fresh-vs-fresh)
      window.Cand.counterLabelTextCache.reset();
      const b2 = qa.make(), c2 = qa.make(); let maxFresh = 0, gt8Fresh = 0;
      for (const a of qa.ACCENTS) for (const t of [270, 200, 122, 121, 100, 54, 53, 30, 1, 0]) {
        qa.bg(b2.ctx); qa.bg(c2.ctx);
        window.Base.drawCounterTiming(b2.ctx, { timer: t, tick: 7, target: a.target, accent: a });
        window.Cand.drawCounterTiming(c2.ctx, { timer: t, tick: 7, target: a.target, accent: a });
        const d = await qa.diff(b2.ctx, c2.ctx); if (d.max > maxFresh) maxFresh = d.max; if (d.gt8) gt8Fresh += 1;
      }
      const statsFresh = qa.stats();
      // 다음 스텝을 위해 DPR1 라벨 캐시를 다시 워밍해 두지 않고 현재 DPR 빌드 상태를 유지한다(실브라우저: 캐시는 그대로 남음)
      return { dprRequested: dpr, runtimeDpr, pairs, maxStale, gt8Stale, statsWarm, maxFresh, gt8Fresh, statsFresh };
    }, dpr);
    r.steps.push(step);
  }
  report.sections.D = r;
  for (const s of r.steps) {
    check(`D-DPR${s.dprRequested} 세션 중 DPR 변경 → runtime DPR ${s.runtimeDpr} · 워밍 캐시 재사용 ${s.pairs}쌍 max ${s.maxStale}/Δ>8 ${s.gt8Stale} · 같은 DPR 재빌드 max ${s.maxFresh}/Δ>8 ${s.gt8Fresh}`, s.maxStale <= 8 && s.gt8Stale === 0 && s.maxFresh <= 8 && s.gt8Fresh === 0, s);
  }
  await ctx.close();
}

// ── E. ③ transform · globalAlpha · globalCompositeOperation ─────────────────
report.sections.E = {};
{
  const { ctx, page } = await newPage();
  const PRES = [
    { name: 'alpha0.5', apply: 'c.globalAlpha = 0.5' },
    { name: 'composite-lighter', apply: "c.globalCompositeOperation = 'lighter'" },
    { name: 'composite-multiply', apply: "c.globalCompositeOperation = 'multiply'" },
    { name: 'composite-destination-over', apply: "c.globalCompositeOperation = 'destination-over'" },
    { name: 'alpha0.6+lighter', apply: "c.globalAlpha = 0.6; c.globalCompositeOperation = 'lighter'" },
    { name: 'translate7-3', apply: 'c.translate(7, -3)' },
    { name: 'scale1.5', apply: 'c.scale(1.5, 1.5)' },
    { name: 'rotate-around-center', apply: 'c.translate(240, 240); c.rotate(0.2); c.translate(-240, -240)' },
    { name: 'alpha0.5+translate', apply: 'c.globalAlpha = 0.5; c.translate(4, 2)' },
  ];
  for (const pre of PRES) {
    const r = await page.evaluate(async (pre) => {
      const qa = window.__qa; qa.reset();
      const b = qa.make(), c = qa.make(); let max = 0, gt8 = 0, gt16 = 0, stateDiff = 0, pairs = 0;
      let firstStateCand = null, firstStateBase = null;
      for (const a of qa.ACCENTS) for (const t of [270, 121, 100, 1]) {
        qa.bg(b.ctx); qa.bg(c.ctx);
        // eslint-disable-next-line no-new-func
        new Function('c', pre.apply)(b.ctx); new Function('c', pre.apply)(c.ctx);
        window.Base.drawCounterTiming(b.ctx, { timer: t, tick: 9, target: a.target, accent: a });
        window.Cand.drawCounterTiming(c.ctx, { timer: t, tick: 9, target: a.target, accent: a });
        const sb = qa.state(b.ctx), sc = qa.state(c.ctx);
        if (JSON.stringify(sb) !== JSON.stringify(sc)) stateDiff += 1;
        if (!firstStateCand) { firstStateCand = sc; firstStateBase = sb; }
        const d = await qa.diff(b.ctx, c.ctx); pairs += 1; if (d.max > max) max = d.max; if (d.gt8) gt8 += 1; if (d.gt16) gt16 += 1;
      }
      return { pairs, max, gt8, gt16, stateDiff, stats: qa.stats(), firstStateCand, firstStateBase };
    }, pre);
    report.sections.E[pre.name] = r;
    const isTransform = /translate|scale|rotate|setTransform/.test(pre.apply);
    const stateKept = r.stateDiff === 0 && (pre.name !== 'alpha0.5' || r.firstStateCand.globalAlpha === 0.5) && (pre.name !== 'composite-lighter' || r.firstStateCand.globalCompositeOperation === 'lighter') && (!isTransform || Math.abs(r.firstStateCand.m[0] - 1) > 0.01 || Math.abs(r.firstStateCand.m[4]) > 0.01);
    if (isTransform) {
      check(`E-${pre.name} 비항등 변환: 상태 유지 · fillText 폴백(빌드 0) · 기준선과 diff 0px`, stateKept && r.stats.label.builds === 0 && r.max === 0, r);
    } else if (pre.name === 'alpha0.5' || pre.name === 'alpha0.6+lighter' || pre.name === 'composite-multiply') {
      // 현재 4보스 호출 경로는 alpha=1 · source-over · 항등 변환(실게임 호출 프로브로 확인) — 경로 외 상태도 설정은 그대로 유지·적용된다.
      const inPathOk = r.gt8 === 0 && r.gt16 === 0;
      if (!inPathOk) report.notes.push(`E-${pre.name}: 호출자 alpha/composite 비기본 상태에서 설정은 보존·적용되지만 fillText+그림자 합성과 미세 차이(최대 ${r.max}/255, 텍스트 영역만, ${r.pairs}쌍) — 게임 4보스 호출 경로(alpha=1·source-over)에서는 도달 불가.`);
      check(`E-${pre.name} 호출자 alpha/composite 설정 유지(상태 14종 기준선 동일) · 적용됨 — ${r.pairs}쌍 max ${r.max}/255 (경로 외: 기록)`, stateKept && (inPathOk || r.max <= 64), r);
    } else {
      check(`E-${pre.name} 호출자 alpha/composite 유지 · 상태 14종 기준선 동일 · ${r.pairs}쌍 max ≤8/Δ>8 0`, stateKept && r.max <= 8 && r.gt8 === 0 && r.gt16 === 0, r);
    }
  }
  await ctx.close();
}

// ── F. ④ 글꼴 불일치 — 다른 글꼴 옵션은 재생성, 호출자 ctx.font 오염 무시 ─────
{
  const { ctx, page } = await newPage();
  const r = await page.evaluate(async () => {
    const qa = window.__qa; qa.reset();
    const proto = CanvasRenderingContext2D.prototype;
    const OPT_A = { text: '반격 타이밍', color: '#fde68a', x: 240, y: 432, font: 'bold 12px ui-sans-serif, system-ui, sans-serif', align: 'center', shadowColor: 'rgba(2, 6, 23, 0.9)', shadowBlur: 6 };
    const OPT_B = { ...OPT_A, font: 'bold 18px serif', color: '#5eead4' };
    const c = qa.make(); qa.bg(c.ctx);
    c.ctx.font = 'italic 30px monospace'; // 호출자 글꼴이 캐시 키와 다른 상태
    window.Cand.counterLabelTextCache.draw(c.ctx, OPT_A);
    const afterA = { builds: window.Cand.counterLabelTextCache.stats().builds, font: c.ctx.font, state: qa.state(c.ctx) };
    const refA = qa.make(); qa.bg(refA.ctx); refA.ctx.font = OPT_A.font; refA.ctx.textAlign = OPT_A.align; refA.ctx.fillStyle = OPT_A.color; refA.ctx.shadowColor = OPT_A.shadowColor; refA.ctx.shadowBlur = OPT_A.shadowBlur; refA.ctx.fillText(OPT_A.text, OPT_A.x, OPT_A.y);
    const diffA = await qa.diff(c.ctx, refA.ctx);
    // 다른 글꼴 옵션 → 새 키로 재생성
    const c2 = qa.make(); qa.bg(c2.ctx);
    c2.ctx.font = OPT_A.font; c2.ctx.textAlign = 'left'; // 호출자 상태가 달라도 옵션 기준으로 맞춰야 함
    window.Cand.counterLabelTextCache.draw(c2.ctx, OPT_B);
    const afterB = { builds: window.Cand.counterLabelTextCache.stats().builds, font: c2.ctx.font, state: qa.state(c2.ctx) };
    const refB = qa.make(); qa.bg(refB.ctx); refB.ctx.font = OPT_B.font; refB.ctx.textAlign = OPT_B.align; refB.ctx.fillStyle = OPT_B.color; refB.ctx.shadowColor = OPT_B.shadowColor; refB.ctx.shadowBlur = OPT_B.shadowBlur; refB.ctx.fillText(OPT_B.text, OPT_B.x, OPT_B.y);
    const diffB = await qa.diff(c2.ctx, refB.ctx);
    const aVsB = await qa.diff(c.ctx, c2.ctx);
    // 같은 옵션 A 다시 호출(호출자 글꼴을 다시 오염시킨 상태) → 캐시 히트·글꼴 canonical 복원
    const c3 = qa.make(); qa.bg(c3.ctx); c3.ctx.font = 'bold 11px serif'; c3.ctx.textAlign = 'left';
    window.Cand.counterLabelTextCache.draw(c3.ctx, OPT_A);
    const afterA2 = { stats: window.Cand.counterLabelTextCache.stats(), font: c3.ctx.font, state: qa.state(c3.ctx) };
    const diffA2 = await qa.diff(c3.ctx, c.ctx); // 같은 옵션 캐시 히트 결과 = 첫 빌드 결과
    return { OPT_A, OPT_B, afterA, diffA, afterB, diffB, aVsB, afterA2, diffA2 };
  });
  report.sections.F = r;
  check('F1 다른 글꼴 옵션은 새 키로 재생성(빌드 2)·옵션 글꼴로 ctx.font 복원·기준 fillText와 ≤8/Δ>8 0', r.afterA.builds === 1 && r.afterA.font === r.OPT_A.font && r.diffA.max <= 8 && r.diffA.gt8 === 0 && r.afterB.builds === 2 && r.afterB.font === r.OPT_B.font && r.diffB.max <= 8 && r.diffB.gt8 === 0, { afterA: r.afterA.builds, afterB: r.afterB.builds, diffA: r.diffA, diffB: r.diffB });
  check('F2 서로 다른 글꼴 스프라이트를 섞어 쓰지 않음(렌더 차이 존재)·호출자 ctx.font 오염 무시하고 재사용', r.aVsB.diffPx > 0 && r.afterA2.stats.hits === 1 && r.afterA2.stats.builds === 2 && r.afterA2.font === r.OPT_A.font && r.diffA2.diffPx === 0, { aVsB: r.aVsB.diffPx, afterA2: r.afterA2 });
  await ctx.close();
}

// ── G. ④ 범위 외 한계 — 같은 글꼴 문자열의 실제 래스터가 늦은 웹폰트로 바뀌는 경우 ──
{
  const { ctx, page } = await newPage();
  const r = await page.evaluate(async () => {
    const qa = window.__qa; qa.reset();
    const OPT = { text: '반격 타이밍', color: '#ffffff', x: 240, y: 432, font: 'bold 28px QaLateFont, serif', align: 'center', shadowColor: 'rgba(2, 6, 23, 0.9)', shadowBlur: 6 };
    const ref = (opts) => { const r = qa.make(); qa.bg(r.ctx); r.ctx.font = opts.font; r.ctx.textAlign = opts.align; r.ctx.fillStyle = opts.color; r.ctx.shadowColor = opts.shadowColor; r.ctx.shadowBlur = opts.shadowBlur; r.ctx.fillText(opts.text, opts.x, opts.y); return r; };
    const c1 = qa.make(); qa.bg(c1.ctx); window.Cand.counterLabelTextCache.draw(c1.ctx, OPT);
    const preLoad = { builds: window.Cand.counterLabelTextCache.stats().builds, diff: await qa.diff(c1.ctx, ref(OPT).ctx) };
    const ff = new FontFace('QaLateFont', 'url(/QaLateFont.ttf)');
    await ff.load(); document.fonts.add(ff); await document.fonts.ready;
    const fontsNow = { status: document.fonts.status, size: document.fonts.size, check: document.fonts.check(OPT.font) };
    const refLoaded = ref(OPT);
    const c2 = qa.make(); qa.bg(c2.ctx); window.Cand.counterLabelTextCache.draw(c2.ctx, OPT);
    const staleVsLoaded = await qa.diff(c2.ctx, refLoaded.ctx);
    const statsStale = window.Cand.counterLabelTextCache.stats();
    // 캐시를 비우면 새 글꼴로 재생성
    window.Cand.counterLabelTextCache.reset();
    const c3 = qa.make(); qa.bg(c3.ctx); window.Cand.counterLabelTextCache.draw(c3.ctx, OPT);
    const freshVsLoaded = await qa.diff(c3.ctx, refLoaded.ctx);
    return { preLoad, fontsNow, staleVsLoaded, statsStale, freshVsLoaded, buildsAfterReset: window.Cand.counterLabelTextCache.stats().builds };
  });
  report.sections.G = r;
  report.notes.push('G는 앱 범위 외(커스텀 @font-face/웹폰트 미사용 · 글꼴 문자열 고정) 한계 확인용: 같은 글꼴 문자열의 실제 래스터가 늦게 로드된 웹폰트로 바뀌면 캐시는 이를 감지하지 못한다(키는 글꼴 문자열). 현재 앱은 system-ui/sans-serif 시스템 글꼴만 사용하고 document.fonts가 비어 있어 도달 불가.');
  check('G1 범위 외 한계 기록: 캐시 워밍 후 늦은 웹폰트 로드 시 재사용 스프라이트는 이전 래스터 유지(빌드 불변) · reset 후 새 글꼴로 재생성 일치', r.preLoad.diff.max <= 8 && r.statsStale.builds === 1 && r.buildsAfterReset === 1 && r.freshVsLoaded.max <= 8, { preLoad: r.preLoad, staleVsLoaded: r.staleVsLoaded, freshVsLoaded: r.freshVsLoaded, builds: [r.statsStale.builds, r.buildsAfterReset] });
  await ctx.close();
}

// ── H. ② 화면 크기 변화 — 뷰포트 리사이즈 · CSS 표시 크기(캔버스 백킹 480 고정) ──
{
  const { ctx, page } = await newPage({ context: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 } });
  await page.evaluate(() => {
    const qa = window.__qa; qa.reset();
    for (const id of ['qac', 'qab']) {
      const holder = document.createElement('div'); holder.id = id + 'holder';
      holder.style.cssText = 'width:min(100vw,480px);height:min(100vw,480px);';
      const cv = document.createElement('canvas'); cv.id = id; cv.width = 480; cv.height = 480; cv.style.cssText = 'width:100%;height:100%;display:block;';
      holder.appendChild(cv); document.body.style.margin = '0'; document.body.appendChild(holder);
    }
    window.__hs = { cand: document.getElementById('qac').getContext('2d', { willReadFrequently: true }), base: document.getElementById('qab').getContext('2d', { willReadFrequently: true }) };
  });
  const steps = [];
  for (const vp of [{ width: 1280, height: 800 }, { width: 800, height: 600 }, { width: 390, height: 844 }, { width: 320, height: 568 }, { width: 1280, height: 800 }]) {
    await page.setViewportSize(vp); await page.waitForTimeout(50);
    const s = await page.evaluate(async () => {
      const qa = window.__qa; const { cand, base } = window.__hs; let max = 0, gt8 = 0, pairs = 0;
      for (const a of qa.ACCENTS) for (const t of [270, 200, 122, 121, 100, 54, 53, 30, 1, 0]) {
        qa.bg(base); qa.bg(cand);
        window.Base.drawCounterTiming(base, { timer: t, tick: 5, target: a.target, accent: a });
        window.Cand.drawCounterTiming(cand, { timer: t, tick: 5, target: a.target, accent: a });
        const d = await qa.diff(base, cand); pairs += 1; if (d.max > max) max = d.max; if (d.gt8) gt8 += 1;
      }
      const cv = document.getElementById('qac'); const rc = cv.getBoundingClientRect();
      return { inner: [window.innerWidth, window.innerHeight], canvasBacking: [cv.width, cv.height], cssBox: [Math.round(rc.width), Math.round(rc.height)], pairs, max, gt8, stats: qa.stats() };
    });
    steps.push({ vp, ...s });
  }
  report.sections.H = { steps };
  for (const s of steps) {
    check(`H-${s.vp.width}x${s.vp.height} 뷰포트/CSS 표시 ${s.cssBox.join('×')} · 백킹 ${s.canvasBacking.join('×')} · 40쌍 max ${s.max}/Δ>8 ${s.gt8} · 빌드 ${s.stats.label.builds}`, s.canvasBacking[0] === 480 && s.canvasBacking[1] === 480 && s.max <= 8 && s.gt8 === 0 && s.stats.label.builds === 8, s);
  }
  await ctx.close();
}

await browser.close(); qaServer.close();
report.passed = passed; report.failed = failed;
fs.writeFileSync(OUT, `${JSON.stringify(report, null, 2)}\n`);
console.log(`\n${failed === 0 ? '✓' : '✗'} boundary QA 013 ${passed} / ${failed}`);
process.exit(0);
