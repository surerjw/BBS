/**
 * CMD-20261223-003 P0 — Glitch BGM + SFX 혼합 출력(실제 합성·컴프레서·마스터 게인) 측정 (2026-12-23, 로컬).
 *
 * 실행:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   QA_OUT=docs/data/glitch-sound-20261223/mix node scripts/glitchSoundMixQa.mjs
 *
 * 방법: `src/game/sound.ts`의 SoundEngine을 그대로 esbuild로 브라우저 번들해, window.AudioContext를
 * OfflineAudioContext로 바꿔 끼워 **실제 합성 체인**(ToneSpec/NoiseSpec → master gain(volume 0.7) →
 * DynamicsCompressor(−12dB·knee 12·ratio 8·attack 3ms·release 150ms) → destination, bgmBus gain 0.45)을
 * 오프라인 렌더해 혼합 파형을 계측한다. 실제 사람 청취를 대신하지 않는다.
 *
 * Render A (8s): glitch.mp3 BGM(페이드인 0.9s) + 4.0s에 Glitch SFX 7종 + counterHit 동시 발동(음소거 아님)
 *   → 클리핑(|x|≥1.0) 0, 내부 품질 목표 트루 피크 −1dBFS(≈0.891) 이하 여부.
 * Render B (6s): BGM glitch → 2.5s에 title로 크로스페이드(나가는 곡 0.8s 아웃·새 곡 0.9s 인)
 *   → 전환 구간에서 정상 구간 대비 급격한 음량 증가가 없는지.
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4201);
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'glitch-sound-20261223', 'mix');
const ROOT = join(process.cwd(), 'dist');
const TMP = join(process.cwd(), '.tmp-qa');
const HARNESS_TS = join(TMP, 'glitchSoundMixHarness.ts');
const HARNESS_JS = join(TMP, 'glitchSoundMixHarness.mjs');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };

const HARNESS_SRC = `
import { SoundEngine } from '../src/game/sound';

const SR = 44100;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function stats(buf, from, to) {
  const L = buf.getChannelData(0); const R = buf.getChannelData(1);
  const a = Math.max(0, Math.floor(from * buf.sampleRate)); const b = Math.min(buf.length, Math.floor(to * buf.sampleRate));
  let peak = 0; let sum = 0; let clip = 0; let near = 0;
  for (let i = a; i < b; i += 1) {
    for (const d of [L, R]) { const v = Math.abs(d[i]); if (v > peak) peak = v; if (v >= 1) clip += 1; if (v >= 0.98) near += 1; sum += v * v; }
  }
  return { from, to, peak: Number(peak.toFixed(4)), peakDb: Number((20 * Math.log10(Math.max(peak, 1e-9))).toFixed(2)), rms: Number(Math.sqrt(sum / Math.max(1, (b - a) * 2)).toFixed(4)), clipSamples: clip, nearClipSamples: near };
}
function makeOffline(dur) {
  const ctx = new OfflineAudioContext(2, SR * dur, SR);
  Object.defineProperty(ctx, 'state', { configurable: true, get: () => 'running' });
  return ctx;
}
let current = null;
const RealAC = window.AudioContext;
Object.defineProperty(window, 'AudioContext', { configurable: true, writable: true, value: function () { return current; } });

async function renderBurst() {
  const ctx = makeOffline(8);
  current = ctx;
  const engine = new SoundEngine();
  engine.setVolume(0.7);
  engine.setBgmVolume(0.45);
  engine.init();
  engine.setBgm('glitch');
  await sleep(700);
  ctx.suspend(4.0).then(async () => {
    // 클러스터 1: 카드 등장·규칙 적용·G5 신호·G3 발동 (동시 발음 13 ≤ 전역 14)
    engine.play('glitchCard'); engine.play('glitchRule'); engine.play('glitchPacketSignal'); engine.play('glitchTileBlast');
    await sleep(450); // 실시간 대기: 이전 보이스 토큰 해제(오프라인 시간은 4.0에 멈춰 있음)
    // 클러스터 2: G3 충전·G2 방향 전환·반격(+기존 counterHit)
    engine.play('glitchTileCharge'); engine.play('glitchRewindFlip'); engine.play('glitchCounter'); engine.play('counterHit');
    ctx.resume();
  });
  const buf = await ctx.startRendering();
  return { bgmSteady: stats(buf, 1.0, 4.0), burstAll: stats(buf, 4.0, 7.5), burstFirst100ms: stats(buf, 4.0, 4.1), bgmTailAfterBursts: stats(buf, 6.5, 8.0) };
}

async function renderTransition() {
  const ctx = makeOffline(6);
  current = ctx;
  const engine = new SoundEngine();
  engine.setVolume(0.7);
  engine.setBgmVolume(0.45);
  engine.init();
  engine.setBgm('glitch');
  await sleep(700);
  ctx.suspend(2.5).then(async () => {
    engine.setBgm('title');
    await sleep(600); // title.mp3 로드·디코드·새 소스 시작(오프라인 시간 2.5 유지)
    ctx.resume();
  });
  const buf = await ctx.startRendering();
  return { steadyGlitch: stats(buf, 1.0, 2.5), transition: stats(buf, 2.5, 4.0), steadyTitle: stats(buf, 4.0, 6.0) };
}

async function renderSfxOnly() {
  const ctx = makeOffline(8);
  current = ctx;
  const engine = new SoundEngine();
  engine.setVolume(0.7);
  engine.init(); // BGM 없음(bgmBus gain 0)
  await sleep(200);
  ctx.suspend(4.0).then(async () => {
    engine.play('glitchCard'); engine.play('glitchRule'); engine.play('glitchPacketSignal'); engine.play('glitchTileBlast');
    await sleep(450);
    engine.play('glitchTileCharge'); engine.play('glitchRewindFlip'); engine.play('glitchCounter'); engine.play('counterHit');
    ctx.resume();
  });
  const buf = await ctx.startRendering();
  return { sfxOnlyBurst: stats(buf, 4.0, 7.5), preBurstSilence: stats(buf, 0, 3.9) };
}

try {
  const A = await renderBurst();
  const B = await renderTransition();
  const C = await renderSfxOnly();
  window.__mixResult = { ok: true, renderA: A, renderB: B, renderC: C };
} catch (e) {
  window.__mixResult = { ok: false, error: String(e && e.stack ? e.stack : e) };
}
`;

// 1) harness esbuild 번들(src/game/sound.ts 실제 코드)
mkdirSync(TMP, { recursive: true });
await writeFile(HARNESS_TS, HARNESS_SRC, 'utf8');
const esbuild = join(process.cwd(), 'node_modules', '.bin', 'esbuild');
execFileSync(esbuild, [HARNESS_TS, '--bundle', '--format=esm', '--platform=browser', '--define:import.meta.env={"BASE_URL":"/BBS/"}', `--outfile=${HARNESS_JS}`], { stdio: 'inherit' });
const HARNESS_CODE = await readFile(HARNESS_JS, 'utf8');

const HTML = '<!doctype html><html><head><meta charset="utf-8"><title>mix</title></head><body><script type="module" src="/BBS/__mix-harness.mjs"></script></body></html>';

function startServer() {
  const server = createServer((req, res) => {
    const url = (req.url ?? '/').split('?')[0];
    if (url === '/BBS/__mix') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(HTML); return; }
    if (url === '/BBS/__mix-harness.mjs') { res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8' }); res.end(HARNESS_CODE); return; }
    const withoutBase = url.startsWith('/BBS/') ? url.slice('/BBS'.length) : url;
    const rel = normalize(decodeURIComponent(withoutBase === '/' || withoutBase === '' ? '/index.html' : withoutBase)).replace(/^\/+/, '');
    const file = join(ROOT, rel);
    readFile(file).then((data) => { res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' }); res.end(data); })
      .catch(() => { res.writeHead(404); res.end('nf'); });
  });
  return new Promise((resolve) => server.listen(PORT, '127.0.0.1', () => resolve(server)));
}

const report = { startedAt: new Date().toISOString(), checks: [], consoleErrors: [], audioRequests: [] };
let passed = 0; let failed = 0;
function check(name, ok, detail) {
  if (ok) passed += 1; else failed += 1;
  report.checks.push({ name, ok: Boolean(ok), ...(detail === undefined ? {} : { detail }) });
  console.log(`${ok ? '✓' : '✗'} ${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 300)}`}`);
}

await mkdir(OUT, { recursive: true });
const server = await startServer();
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await browser.newPage();
  page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => report.consoleErrors.push(String(e)));
  page.on('response', (res) => { const u = res.url(); if (u.includes('/audio/')) report.audioRequests.push(`${new URL(u).pathname}:${res.status()}`); });
  await page.goto(`http://127.0.0.1:${PORT}/BBS/__mix`, { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.__mixResult), null, { timeout: 45000 });
  const result = await page.evaluate(() => window.__mixResult);
  report.result = result;
  if (!result?.ok) throw new Error(`harness 실패: ${result?.error}`);
  const A = result.renderA; const B = result.renderB; const C = result.renderC;
  const TP_LIMIT = 10 ** (-1 / 20); // −1 dBFS ≈ 0.891
  check('Render A: glitch.mp3 200 로드', report.audioRequests.includes('/BBS/audio/glitch.mp3:200'), report.audioRequests);
  check('Render A: 혼합 출력 클리핑(|x|≥1.0) 0', A.burstAll.clipSamples === 0 && A.bgmSteady.clipSamples === 0, { burst: A.burstAll.clipSamples, bgm: A.bgmSteady.clipSamples });
  check('Render A: 혼합 출력 피크 ≤ −1 dBFS 내부 품질 목표(≈0.891)', A.burstAll.peak <= TP_LIMIT, { peak: A.burstAll.peak, peakDb: A.burstAll.peakDb, limit: Number(TP_LIMIT.toFixed(3)) });
  check('Render A: 근접 클리핑(|x|≥0.98) 0', A.burstAll.nearClipSamples === 0, A.burstAll.nearClipSamples);
  check('Render A: BGM 단독 구간 정상(무음 아님·클리핑 없음)', A.bgmSteady.rms > 0.02 && A.bgmSteady.clipSamples === 0, A.bgmSteady);
  check('Render A: 버스트 첫 100ms 에너지 > BGM 단독 평균(SFX가 실제로 더해짐)', A.burstFirst100ms.rms > A.bgmSteady.rms, { burst100msRms: A.burstFirst100ms.rms, bgmSteadyRms: A.bgmSteady.rms });
  check('Render C: SFX만(무BGM) 실제 발음 확인(피크>0.1·버스트 전 무음)', C.sfxOnlyBurst.peak > 0.1 && C.preBurstSilence.peak < 0.001, { sfxOnlyPeak: C.sfxOnlyBurst.peak, preBurstPeak: C.preBurstSilence.peak });
  check('Render C: SFX만 버스트도 클리핑 0·−1 dBFS 이하', C.sfxOnlyBurst.clipSamples === 0 && C.sfxOnlyBurst.peak <= TP_LIMIT, C.sfxOnlyBurst);
  check('Render A: SFX 버스트 뒤 BGM 복귀 정상', A.bgmTailAfterBursts.rms > 0.02, A.bgmTailAfterBursts);
  check('Render B: BGM 전환 중 클리핑 0', B.transition.clipSamples === 0 && B.steadyGlitch.clipSamples === 0 && B.steadyTitle.clipSamples === 0, { transition: B.transition.clipSamples });
  const maxSteady = Math.max(B.steadyGlitch.peak, B.steadyTitle.peak);
  check('Render B: 전환 구간 피크가 정상 구간 최대 피크의 1.2배 이하(급격한 음량 증가 없음)', B.transition.peak <= maxSteady * 1.2, { transitionPeak: B.transition.peak, steadyGlitchPeak: B.steadyGlitch.peak, steadyTitlePeak: B.steadyTitle.peak });
  check('Render B: 전환 중 피크도 −1 dBFS 이하', B.transition.peak <= TP_LIMIT, { peak: B.transition.peak, peakDb: B.transition.peakDb });
  check('콘솔·페이지 오류 0', report.consoleErrors.length === 0, report.consoleErrors.slice(0, 3));
} catch (e) {
  report.error = String(e?.stack ?? e);
  check('실행 오류 없음', false, String(e));
} finally {
  await browser.close();
  server.close();
}
report.passed = passed; report.failed = failed; report.ok = failed === 0 && !report.error;
report.finishedAt = new Date().toISOString();
writeFileSync(join(OUT, 'result.json'), JSON.stringify(report, null, 2));
console.log(`\n${report.ok ? '✓' : '✗'} glitchSoundMixQa 통과 ${passed} / 실패 ${failed}`);
process.exit(report.ok ? 0 : 1);
