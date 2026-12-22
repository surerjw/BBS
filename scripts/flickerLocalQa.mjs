/**
 * CMD-20261222-006 P0-A — 기존 3보스(크로노·기어 나이트·보이드) 고주파 점멸 원본 픽셀 QA.
 *
 * - 60/90/120/144Hz 가상 rAF(페이서 적용 후 = 60 게임스텝/s)로 **같은 게임 구간**을 샘플링한다.
 * - 각 보스의 연습 모드 패턴(크로노 검격 레이저 / 기어 검격 / 보이드 궤도·중력 반전·공간 압축·특이점 붕괴)을
 *   실제 UI로 진입해 480×480 캔버스 **원본 픽셀**의 상대휘도(WCAG sRGB 선형화)를 매 게임 스텝 기록한다.
 * - 구분 지표: moving edge(교차 ≤2회) vs fixed repeat(교차 ≥4회), 1초 sliding window 완전 왕복(≥3Hz),
 *   지속 사슬(전이≥6·간격≤400ms·사슬≥1s), 단발/반복 버스트(≤500ms 군집 ≥2개), WCAG 2.2 SC 2.3.1 일반 점멸
 *   (반대 방향 상대휘도 변화 ≥10%, 어두운 쪽 <0.80)과 포화 적색 점멸(R/(R+G+B)≥0.8) 별도 집계, 영역(bbox/면적).
 * - 가상 rAF 모사이며 물리 디스플레이 실측·사람 광과민 안전 보증이 아니다. 사람에게 문제 점멸을 시험하지 않는다.
 *
 * 실행:
 *   QA_OUT=docs/data/flicker-legacy-20261222/after node scripts/flickerLegacyBossQa.mjs
 *   QA_SCENES=chrono-blades QA_HZ=60,120 ... (부분 실행 시 result.json에 병합)
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { existsSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4461);
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'flicker-local-20261222', 'run');
const ROOT = process.env.QA_DIST ?? join(process.cwd(), 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
const HZ_LIST = (process.env.QA_HZ ?? '60,90,120,144').split(',').map(Number);
const FILTER = process.env.QA_SCENES ? process.env.QA_SCENES.split(',') : null;
const TAG = process.env.QA_TAG ?? 'run';
const DUMP_PIXEL = process.env.QA_DUMP_PIXEL ? process.env.QA_DUMP_PIXEL.split(',').map(Number) : null;

// 화면별로 실제로 반복되는 경고 연출 지점을 같은 게임 스텝 수만큼 샘플링한다(가상 실시간 = 60 게임스텝/s).
const SCENES = [
  {
    id: 'chrono-blades', boss: '크로노', pattern: '검격 레이저',
    label: '크로노 검격 레이저 예고(경고선 8f 토글) — 좌상단 안전 위치에서 4·5번째 웨이브', frames: 150,
    holdKeys: ['ArrowLeft', 'ArrowUp'],
  },
  {
    id: 'gearknight-slash', boss: '기어 나이트', pattern: '검격',
    label: '기어 나이트 검격 예고(경고 띠 6f 토글) — 좌상단 안전 위치에서 재발동 웨이브', frames: 150,
    holdKeys: ['ArrowLeft', 'ArrowUp'],
  },
  {
    id: 'void-orbit', boss: '보이드', pattern: '궤도 탄막',
    label: '보이드 궤도 예고(|sin(tick*0.32)| ≈ 6.1Hz)', frames: 150,
  },
  {
    id: 'void-flip', boss: '보이드', pattern: '중력 반전',
    label: '보이드 중력 반전 예고(갈매기 alpha sin(tick*0.4) ≈ 3.8Hz)', frames: 130,
  },
  {
    id: 'void-compress', boss: '보이드', pattern: '공간 압축',
    label: '보이드 공간 압축 예고(테두리 strobe sin(tick*0.9) ≈ 8.6Hz)', frames: 150,
  },
  {
    id: 'void-compress-outside', boss: '보이드', pattern: '공간 압축',
    label: '보이드 공간 압축 영역 밖 경계(6f 토글 = 5Hz) — 첫 피격 무적 90f 구간', frames: 80, holdKeys: ['ArrowLeft', 'ArrowUp'],
  },
  {
    id: 'void-collapse', boss: '보이드', pattern: '특이점 붕괴',
    label: '보이드 특이점 붕괴 차지 링(sin(tick*0.3) ≈ 2.86Hz 경계·차지 구간)', frames: 110,
  },
];

function startServer() {
  const server = createServer((req, res) => {
    const url = (req.url ?? '/').split('?')[0];
    const u = url.startsWith('/BBS/') ? url.slice('/BBS'.length) : url;
    const rel = normalize(decodeURIComponent(u === '/' || u === '' ? '/index.html' : u)).replace(/^\/+/, '');
    const file = join(ROOT, rel);
    readFile(file).then((d) => { res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' }); res.end(d); })
      .catch(() => { if (extname(file)) { res.writeHead(404); res.end('nf'); return; } readFile(join(ROOT, 'index.html')).then((d) => { res.writeHead(200, { 'content-type': MIME['.html'] }); res.end(d); }); });
  });
  return new Promise((r) => server.listen(PORT, '127.0.0.1', () => r(server)));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const outFile = join(OUT, 'result.json');
await mkdir(OUT, { recursive: true });
const report = existsSync(outFile)
  ? JSON.parse(await readFile(outFile, 'utf8'))
  : { tag: TAG, startedAt: new Date().toISOString(), mode: 'virtual rAF mock (physical display not measured)', criterion: 'raw 480x480 canvas pixels · relative luminance (WCAG sRGB linearized) · fixed-repeat <3Hz per sliding 1s window', cases: {}, checks: [] };
report.tag = TAG;
report.updatedAt = new Date().toISOString();
report.cases ??= {};
report.checks ??= [];
let passed = 0; let failed = 0;
function check(name, ok, detail) {
  if (ok) passed += 1; else failed += 1;
  const entry = { tag: TAG, name, ok, ...(detail === undefined ? {} : { detail }) };
  const idx = report.checks.findIndex((c) => c.tag === TAG && c.name === name);
  if (idx >= 0) report.checks[idx] = entry; else report.checks.push(entry);
  console.log(`${ok ? '✓' : '✗'} ${name}${ok || detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 300)}`}`);
}

const server = await startServer();
const browser = await chromium.launch({ headless: true });

async function runScene(scene, hz) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const text = m.text();
    if (/Supabase environment variables are not configured/.test(text)) return;
    errors.push(text.slice(0, 200));
  });
  await page.addInitScript(() => {
    try { Object.defineProperty(window, 'AudioContext', { configurable: true, value: undefined }); } catch { /* noop */ }
    try { Object.defineProperty(window, 'webkitAudioContext', { configurable: true, value: undefined }); } catch { /* noop */ }
    let __a = 0x9e3779b9 >>> 0;
    Math.random = () => { __a = (__a + 0x6d2b79f5) >>> 0; let t = __a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const vt = { hz: 60, vt: 1000, nextId: 1, q: new Map(), errors: [] };
    window.__vt = vt;
    window.requestAnimationFrame = (cb) => { const id = vt.nextId++; vt.q.set(id, cb); return id; };
    window.cancelAnimationFrame = (id) => vt.q.delete(id);
    vt.pump = (frames = 1) => {
      for (let i = 0; i < frames; i += 1) {
        vt.vt += 1000 / vt.hz;
        const cbs = [...vt.q.values()]; vt.q.clear();
        for (const cb of cbs) { try { cb(vt.vt); } catch (e) { vt.errors.push(String(e)); } }
      }
    };
    vt.findScene = () => {
      const canvas = document.querySelector('canvas'); if (!canvas) return null;
      for (const k of Object.keys(canvas).filter((x) => x.startsWith('__reactFiber$'))) {
        let root = canvas[k]; while (root.return) root = root.return; const stack = [root];
        while (stack.length) {
          const f = stack.pop(); if (!f) continue; let hook = f.memoizedState; let idx = 0;
          while (hook && idx < 90) {
            const ms = hook.memoizedState;
            if (ms && typeof ms === 'object' && ms.current && typeof ms.current === 'object') {
              const c = ms.current;
              if (typeof c.tick === 'number' && c.keys instanceof Set && (Array.isArray(c.bullets) || c.program || c.gk || c.engine)) return c;
            }
            hook = hook.next; idx += 1;
          }
          if (f.child) stack.push(f.child); if (f.sibling) stack.push(f.sibling);
        }
      }
      return null;
    };
    // WCAG 상대휘도: sRGB 채널 선형화 테이블
    const lin = new Float32Array(256);
    for (let i = 0; i < 256; i += 1) { const c = i / 255; lin[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
    window.__lin = lin;
  });
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: /패턴 연습/ }).click();
  await sleep(120);
  await page.getByRole('button', { name: scene.boss, exact: true }).first().click();
  await sleep(100);
  await page.getByRole('button', { name: new RegExp(scene.pattern) }).first().click();
  await sleep(100);
  await page.getByRole('button', { name: /기본형/ }).click();
  const startBtn = page.getByRole('button', { name: /연습 시작|전투 시작/ });
  await startBtn.waitFor({ timeout: 10000 });
  await page.evaluate((h) => { window.__vt.hz = h; window.__vt.vt = 1000; }, hz);
  await startBtn.click();
  await sleep(120);

  const res = await page.evaluate(({ id, framesN, dumpPixel }) => {
    const vt = window.__vt; vt.hz = window.__vt.hz;
    const snap = () => {
      const c = vt.findScene(); if (!c) return null;
      const base = { tick: c.tick, overlay: c.overlay };
      if (c.boss && Array.isArray(c.boss.blades)) return { ...base, blades: c.boss.blades.map((b) => ({ fired: b.fired, timer: b.timer })) };
      if (c.gk) return { ...base, slashes: c.gk.slashes.map((b) => ({ fired: b.fired, windup: b.windup })) };
      if (c.engine) return {
        ...base,
        flip: { phase: c.engine.flip.phase },
        orbit: { warnTimer: c.engine.orbit.warnTimer },
        compress: { phase: c.engine.compress.phase, t: c.engine.compress.t, outTimer: c.engine.compress.outTimer },
        collapse: { phase: c.engine.collapse.phase, charge: c.engine.collapse.charge },
        px: c.player.x, py: c.player.y, hp: c.player.hp, invuln: c.player.invuln,
      };
      return base;
    };
    // tick>=1: 첫 rAF 전 빈 캔버스(검은 프레임)를 샘플하지 않는다.
    // 크로노/기어는 좌상단(14,14)으로 이동해 블레이드·검격 띠(위치 60~420) 밖에서 예고만 측정한다(피격 흔들림 배제).
    const startPred = {
      'chrono-blades': (s) => s.tick >= 200 && Array.isArray(s.blades) && s.blades.some((b) => !b.fired && b.timer >= 40),
      'gearknight-slash': (s) => s.tick >= 250 && Array.isArray(s.slashes) && s.slashes.some((b) => !b.fired),
      'void-orbit': (s) => s.tick >= 1 && s.orbit && s.orbit.warnTimer >= 25,
      'void-flip': (s) => s.tick >= 1 && s.flip && s.flip.phase === 'warn',
      'void-compress': (s) => s.tick >= 1 && s.compress && s.compress.phase === 'warn' && s.compress.t <= 2,
      // 첫 피격 직후: outTimer가 0으로 돌아가고 무적 90f가 시작된 구간(피격 흔들림 없음)에서 영역 밖 경계만 측정.
      'void-compress-outside': (s) => s.compress && s.compress.phase === 'shrink' && s.compress.outTimer <= 1 && s.invuln > 80,
      'void-collapse': (s) => s.tick >= 1 && s.collapse && s.collapse.phase === 'charge' && s.collapse.charge >= 115,
    }[id];
    const hold = (id === 'void-compress-outside' || id === 'chrono-blades' || id === 'gearknight-slash') ? ['ArrowLeft', 'ArrowUp'] : [];
    for (const code of hold) window.dispatchEvent(new KeyboardEvent('keydown', { code }));
    const advanceTick = (prev) => {
      for (let g = 0; g < 60; g += 1) { vt.pump(1); const n = snap(); if (!n) return null; if (n.tick !== prev) return n; }
      return null;
    };
    let s = snap(); let guard = 0;
    while (s && !startPred(s) && guard < 1200) {
      if (s.overlay !== 'bossTurn' && s.overlay !== 'playerTurn') break;
      const n = advanceTick(s.tick); if (!n) break; s = n; guard += 1;
    }
    if (!s || !startPred(s)) {
      for (const code of hold) window.dispatchEvent(new KeyboardEvent('keyup', { code }));
      return { error: 'start condition not reached', last: s };
    }
    const canvas = document.querySelector('canvas'); const ctx = canvas.getContext('2d');
    const W = canvas.width; const H = canvas.height; const N = W * H;
    const lin = window.__lin;
    const Lframes = []; const satFrames = []; const times = []; const ticks = [];
    const t0 = vt.vt;
    for (let i = 0; i < framesN; i += 1) {
      s = snap();
      if (!s || (s.overlay !== 'bossTurn' && s.overlay !== 'playerTurn')) break;
      times.push(vt.vt); ticks.push(s.tick);
      const d = ctx.getImageData(0, 0, W, H).data;
      const L = new Uint8Array(N); const sat = new Uint8Array(N);
      for (let p = 0, q = 0; p < N; p += 1, q += 4) {
        const r = d[q]; const g = d[q + 1]; const b = d[q + 2];
        L[p] = Math.round((0.2126 * lin[r] + 0.7152 * lin[g] + 0.0722 * lin[b]) * 255);
        if (r > 50 && r * 5 >= 4 * (r + g + b) && r >= g && r >= b) sat[p] = 1;
      }
      Lframes.push(L); satFrames.push(sat);
      const n = advanceTick(s.tick); if (!n) break; s = n;
    }
    for (const code of hold) window.dispatchEvent(new KeyboardEvent('keyup', { code }));
    const nF = Lframes.length;
    if (nF < 40) return { error: 'too few frames', nF, ticks };
    const durMs = times[nF - 1] - times[0];
    const tRel = times.map((t) => t - times[0]);
    // 패스 1: 픽셀별 진폭(상대휘도 0..255 스케일)
    const minP = new Uint8Array(N).fill(255); const maxP = new Uint8Array(N);
    let maxAmpGlobal = 0;
    for (let f = 0; f < nF; f += 1) {
      const L = Lframes[f];
      for (let p = 0; p < N; p += 1) { const v = L[p]; if (v < minP[p]) minP[p] = v; if (v > maxP[p]) maxP[p] = v; }
    }
    for (let p = 0; p < N; p += 1) { const a = maxP[p] - minP[p]; if (a > maxAmpGlobal) maxAmpGlobal = a; }
    const absThreshold = Math.max(6, maxAmpGlobal * 0.5); // 기존 QA와 같은 고진폭 기준
    const wcagThreshold = 26; // 10% relative luminance (255*0.10 ≈ 25.5)
    const activeList = []; const wcagList = [];
    for (let p = 0; p < N; p += 1) {
      const a = maxP[p] - minP[p];
      if (a >= absThreshold) activeList.push(p);
      if (a >= wcagThreshold) wcagList.push(p);
    }
    let activeCount = 0; let movingEdgePixels = 0; let fixedRepeatPixels = 0;
    let fixedOver3 = 0; let movingOver3 = 0; let sustainedCount = 0; let repeatedBurst = 0; let singleBurst = 0;
    let rawRepeatedOver3 = 0; let rx0 = W; let ry0 = H; let rx1 = 0; let ry1 = 0; const rawSamples = [];
    let maxFreqAll = 0; let maxSlidingAll = 0; let maxSlidingMoving = 0; let fixedRepeatMaxSliding = 0; let maxSustainedHz = 0;
    let wcagFlashOver3 = 0; let wcagFlashAnyOver3 = 0; let wcagFlashMaxPerSec = 0;
    let satRedOver3 = 0; let satRedAnyOver3 = 0; let satRedMaxPerSec = 0;
    let bx0 = W; let by0 = H; let bx1 = 0; let by1 = 0; let vx0 = W; let vy0 = H; let vx1 = 0; let vy1 = 0;
    const violatingSamples = []; const singleBurstSamples = []; const wcagSamples = [];
    const SLIDING = 1000;
    const series = (p, src) => { const out = new Array(nF); for (let f = 0; f < nF; f += 1) out[f] = src[f][p]; return out; };
    // 방향 반전(피크/골) 기반 전이 검출: 창 전체 진폭의 10%(최소 3gray) 이상 되돌아설 때만 전이로 센다.
    // (밝은 단발 섬광이 창 평균을 끌어도 8f 토글 같은 국소 왕복을 놓치지 않고, ±1gray 양자화 잡음·AA 흔들림은 무시한다.)
    const crossingTimes = (vals, amp) => {
      const h = Math.max(3, Math.min(12, amp * 0.10));
      const xs = [];
      let dir = 0; let ext = vals[0]; let extF = 0;
      for (let f = 1; f < nF; f += 1) {
        const v = vals[f];
        if (dir === 0) { if (v > ext + 0.5) { dir = 1; ext = v; extF = f; } else if (v < ext - 0.5) { dir = -1; ext = v; extF = f; } }
        else if (dir > 0) {
          if (v > ext) { ext = v; extF = f; }
          else if (ext - v >= h) { xs.push(extF); dir = -1; ext = v; extF = f; }
        } else {
          if (v < ext) { ext = v; extF = f; }
          else if (v - ext >= h) { xs.push(extF); dir = 1; ext = v; extF = f; }
        }
      }
      return xs;
    };
    const maxWindowTransitions = (xs) => {
      let max = 0; let wi = 0;
      for (let i = 0; i < xs.length; i += 1) { while (tRel[xs[i]] - tRel[xs[wi]] >= SLIDING) wi += 1; if (i - wi + 1 > max) max = i - wi + 1; }
      return max;
    };
    const wcagTransitions = (vals, sat) => {
      // 반대 방향 상대휘도 변화 ≥10% (어두운 쪽 <0.80*255=204) 전이 시각과 포화 적색 여부
      const trans = [];
      let dir = 0; let ext = vals[0]; let extF = 0;
      for (let f = 1; f < nF; f += 1) {
        const v = vals[f];
        if (dir === 0) { if (v > ext + 0.5) { dir = 1; ext = v; extF = f; } else if (v < ext - 0.5) { dir = -1; ext = v; extF = f; } continue; }
        if (dir > 0) {
          if (v > ext) { ext = v; extF = f; } else if (ext - v >= wcagThreshold) {
            const darker = Math.min(ext, v); const brighter = Math.max(ext, v);
            if (darker < 204) trans.push({ f: extF, brighterSat: sat ? satFrames[extF][sat] : 0, delta: brighter - darker });
            dir = -1; ext = v; extF = f;
          }
        } else {
          if (v < ext) { ext = v; extF = f; } else if (v - ext >= wcagThreshold) {
            const darker = Math.min(ext, v); const brighter = Math.max(ext, v);
            if (darker < 204) trans.push({ f: extF, brighterSat: sat ? satFrames[extF][sat] : 0, delta: brighter - darker });
            dir = 1; ext = v; extF = f;
          }
        }
      }
      return trans;
    };
    // 패스 2: 활성 픽셀별 전이 시각·1초 창 최대 왕복
    const pix = [];
    for (const p of activeList) {
      const vals = series(p, Lframes);
      const amp = maxP[p] - minP[p];
      const xs = crossingTimes(vals, amp);
      const freq = (xs.length / 2) / (durMs / 1000);
      const minPx = maxWindowTransitions(xs);
      pix.push({ p, x: p % W, y: Math.floor(p / W), amp, xs, freq, slidingHz: minPx / 2 });
    }
    // 같은 위치 고정 반복(fixed repeat) vs 이동 경계(moving edge)/회전 장식 구분:
    // 전이 프레임 순서가 **완전히 같은** 공간 그룹(in-phase)이 MIN_GROUP 픽셀 이상일 때만
    // "한 영역이 동시에 깜빡이는 반복 점멸"로 센다. 회전하는 시계 눈금·기어·지나가는 탄환은
    // 이웃 픽셀이 서로 다른 프레임에 전이해 그룹이 작으므로 moving edge로 분류된다.
    const MIN_GROUP = 100; // 0.04% of 480x480: 0.04% area 이상 일치 전이 그룹만 영역 점멸로 인정
    const sigCount = new Map();
    for (const d of pix) { const k = d.xs.join(','); sigCount.set(k, (sigCount.get(k) ?? 0) + 1); }
    for (const d of pix) {
      activeCount += 1;
      if (d.x < bx0) bx0 = d.x; if (d.x > bx1) bx1 = d.x; if (d.y < by0) by0 = d.y; if (d.y > by1) by1 = d.y;
      if (d.freq > maxFreqAll) maxFreqAll = d.freq;
      if (d.slidingHz > maxSlidingAll) maxSlidingAll = d.slidingHz;
      const groupSize = sigCount.get(d.xs.join(',')) ?? 1;
      const inPhase = d.xs.length >= 4 && groupSize >= MIN_GROUP;
      if (inPhase) { fixedRepeatPixels += 1; if (d.slidingHz > fixedRepeatMaxSliding) fixedRepeatMaxSliding = d.slidingHz; }
      else { movingEdgePixels += 1; if (d.slidingHz > maxSlidingMoving) maxSlidingMoving = d.slidingHz; }
      if (d.slidingHz >= 3) {
        // 단발/반복 구분: 전이 시각을 500ms 간격으로 군집화한다.
        //  · 0.4초 이상 이어지는 빠른 왕복(longRun) 또는 각각 ≥4전이인 짧은 군집 ≥2회(repeated) = 반복 점멸
        //  · 한 번뿐인 ≤0.5초 임팩트/흔들림 버스트(예: 검격 발사 순간 5f 흔들림) = 단발 버스트로 분리(위반 아님)
        const tms = d.xs.map((f) => tRel[f]);
        const clusters = []; for (const t of tms) { if (!clusters.length || t - clusters[clusters.length - 1][1] > 500) clusters.push([t, t]); else clusters[clusters.length - 1][1] = t; }
        let longRun = false; let shortClusters = 0;
        for (const [a, b] of clusters) {
          const trans = tms.filter((t) => t >= a && t <= b).length;
          if (trans >= 4 && b - a >= 400) longRun = true;
          if (trans >= 4 && b - a <= 500) shortClusters += 1;
        }
        const repeated = longRun || shortClusters >= 2;
        if (repeated) {
          // 그룹 크기와 무관한 원시 반복 지표(이동하는 점멸 미리보기·회전 장식 포함 참고용)
          rawRepeatedOver3 += 1;
          if (d.x < rx0) rx0 = d.x; if (d.x > rx1) rx1 = d.x; if (d.y < ry0) ry0 = d.y; if (d.y > ry1) ry1 = d.y;
          if (rawSamples.length < 6) rawSamples.push({ x: d.x, y: d.y, slidingHz: +d.slidingHz.toFixed(1), crossings: d.xs.length, ampL: d.amp, groupSize, inPhase, xs: d.xs.slice(0, 16) });
        }
        if (inPhase) {
          if (repeated) {
            fixedOver3 += 1;
            if (shortClusters >= 2 && !longRun) repeatedBurst += 1;
            if (d.x < vx0) vx0 = d.x; if (d.x > vx1) vx1 = d.x; if (d.y < vy0) vy0 = d.y; if (d.y > vy1) vy1 = d.y;
            if (violatingSamples.length < 10) violatingSamples.push({ x: d.x, y: d.y, freq: +d.freq.toFixed(2), slidingHz: +d.slidingHz.toFixed(1), crossings: d.xs.length, ampL: d.amp, clusters: clusters.length, groupSize, longRun, xs: d.xs.slice(0, 20) });
          } else {
            singleBurst += 1;
            if (singleBurstSamples.length < 5) singleBurstSamples.push({ x: d.x, y: d.y, singleBurst: true, slidingHz: +d.slidingHz.toFixed(1), crossings: d.xs.length, ampL: d.amp, spanMs: Math.round(clusters[0][1] - clusters[0][0]), groupSize, xs: d.xs.slice(0, 20) });
          }
        } else movingOver3 += 1;
      }
      // 지속 사슬: 전이≥6, 간격≤400ms, 사슬 길이≥1000ms, 연속 두 간격(1주기) 모두 ≤333.4ms(≥3Hz), fastCycles≥3
      if (inPhase && d.xs.length >= 6) {
        const tms = d.xs.map((f) => tRel[f]);
        let i0 = 0;
        for (let i = 1; i <= tms.length; i += 1) {
          const gap = i < tms.length ? tms[i] - tms[i - 1] : Infinity;
          if (gap <= 400) continue;
          const spanMs = tms[i - 1] - tms[i0]; const trans = i - i0;
          if (trans >= 6 && spanMs >= 1000) {
            let fast = 0; let allFast = true;
            for (let k = i0; k + 2 <= i - 1; k += 1) { if (tms[k + 2] - tms[k] <= 333.4) fast += 1; else allFast = false; }
            const rate = ((trans - 1) / 2) / (spanMs / 1000);
            if (rate > maxSustainedHz) maxSustainedHz = rate;
            if (allFast && fast >= 3) sustainedCount += 1;
          }
          i0 = i;
        }
      }
    }
    // WCAG 일반·포화 적색 점멸: 활성(ΔL≥10%) 픽셀별 반대 방향 전이(플래시)를 1초 창에서 집계.
    // in-phase 그룹(같은 전이 프레임 signature ≥ MIN_GROUP)만 "영역이 함께 깜빡임"으로 게이트한다.
    const wList = [];
    for (const p of wcagList) {
      const vals = series(p, Lframes);
      const trans = wcagTransitions(vals, p);
      if (trans.length < 2) continue;
      const timesT = trans.map((t) => tRel[t.f]);
      let maxFlash = 0; let wi = 0;
      for (let i = 0; i < timesT.length; i += 1) {
        while (timesT[i] - timesT[wi] >= SLIDING) wi += 1;
        const flashes = Math.floor((i - wi + 1) / 2);
        if (flashes > maxFlash) maxFlash = flashes;
      }
      if (maxFlash > wcagFlashMaxPerSec) wcagFlashMaxPerSec = maxFlash;
      const redTimes = trans.filter((t) => t.brighterSat).map((t) => tRel[t.f]);
      let maxRed = 0;
      if (redTimes.length >= 2) {
        let ri = 0;
        for (let i = 0; i < redTimes.length; i += 1) {
          while (redTimes[i] - redTimes[ri] >= SLIDING) ri += 1;
          const flashes = Math.floor((i - ri + 1) / 2);
          if (flashes > maxRed) maxRed = flashes;
        }
      }
      if (maxRed > satRedMaxPerSec) satRedMaxPerSec = maxRed;
      wList.push({ p, x: p % W, y: Math.floor(p / W), key: trans.map((t) => t.f).join(','), maxFlash, maxRed, transCount: trans.length });
      if (maxFlash >= 3) wcagFlashAnyOver3 += 1;
      if (maxRed >= 3) satRedAnyOver3 += 1;
    }
    const wSig = new Map();
    for (const d of wList) wSig.set(d.key, (wSig.get(d.key) ?? 0) + 1);
    for (const d of wList) {
      const g = wSig.get(d.key) ?? 1;
      if (g < MIN_GROUP) continue;
      if (d.maxFlash >= 3) {
        wcagFlashOver3 += 1;
        if (wcagSamples.length < 8) wcagSamples.push({ x: d.x, y: d.y, flashesPerSec: d.maxFlash, transitions: d.transCount, groupSize: g });
      }
      if (d.maxRed >= 3) satRedOver3 += 1;
    }

    // ── CMD-20261222-007 P0-A 보완: 국소 명암 변화(100px 미만 포함) 반복 점멸 탐지 ─────────────
    // 기존 지표의 absThreshold(전역 maxAmp의 50%)·MIN_GROUP=100px 게이트를 우회해,
    // 진폭 ≥4gray 인 모든 픽셀에서 같은 위치의 반복 반전(≥3Hz, 장기/반복 클러스터)을 찾는다.
    const LOCAL_AMP = 4;
    const localPix = [];
    for (let p = 0; p < N; p += 1) {
      const a = maxP[p] - minP[p];
      if (a < LOCAL_AMP) continue;
      const vals = series(p, Lframes);
      const xs = crossingTimes(vals, a);
      if (xs.length < 4) continue;
      const sliding = maxWindowTransitions(xs) / 2;
      if (sliding < 3) continue;
      const tms = xs.map((f) => tRel[f]);
      // 지속 반복: 전이 사이 간격 ≤400ms 사슬이 1초 이상, 연속 두 간격(1주기) 모두 ≤333.4ms(≥3Hz), fastCycles≥3
      let sustained = false;
      { let i0 = 0; for (let i = 1; i <= tms.length; i += 1) { const gap = i < tms.length ? tms[i] - tms[i - 1] : Infinity; if (gap <= 400) continue; const span = tms[i - 1] - tms[i0]; const trans = i - i0; if (trans >= 6 && span >= 1000) { let fast = 0; let allFast = true; for (let k = i0; k + 2 <= i - 1; k += 1) { if (tms[k + 2] - tms[k] <= 333.4) fast += 1; else allFast = false; } if (allFast && fast >= 3) sustained = true; } i0 = i; } }
      // 반복 군집: 500ms 이상 떨어진 별개 군집 중 전이 ≥4회인 군집이 2회 이상(단발 버스트 제외)
      const clusters = []; for (const t of tms) { if (!clusters.length || t - clusters[clusters.length - 1][1] > 500) clusters.push([t, t]); else clusters[clusters.length - 1][1] = t; }
      let burstClusters = 0;
      for (const [ca, cb] of clusters) { const tr = tms.filter((t) => t >= ca && t <= cb).length; if (tr >= 4) burstClusters += 1; }
      // 국소 '반복 점멸'은 같은 위치에서 ≥3Hz 왕복이 1초 이상 이어지는 지속 사슬(sustained)만 인정한다.
      // 산발적 반짝임(단발 1프레임 blip)·이동 탄환 통과·단발 임팩트는 제외(기존 flickerLegacyBossQa의 단발 버스트 분리와 동일 기준).
      const repeated = sustained;
      if (!repeated) continue;
      localPix.push({ p, x: p % W, y: Math.floor(p / W), amp: a, key: xs.join(','), xs, sliding, longRun: sustained, clusters: burstClusters });
    }
    const lSig = new Map();
    for (const d of localPix) lSig.set(d.key, (lSig.get(d.key) ?? 0) + 1);
    const lGroups = new Map();
    for (const d of localPix) {
      const g = lGroups.get(d.key) ?? { size: 0, x0: W, y0: H, x1: 0, y1: 0, minAmp: 255, maxAmp: 0, maxSliding: 0, maxCross: 0, longRunAny: false, sample: null };
      g.size += 1; g.x0 = Math.min(g.x0, d.x); g.x1 = Math.max(g.x1, d.x); g.y0 = Math.min(g.y0, d.y); g.y1 = Math.max(g.y1, d.y);
      g.minAmp = Math.min(g.minAmp, d.amp); g.maxAmp = Math.max(g.maxAmp, d.amp); g.maxSliding = Math.max(g.maxSliding, d.sliding); g.maxCross = Math.max(g.maxCross, d.xs.length); g.longRunAny ||= d.longRun;
      if (!g.sample) g.sample = { x: d.x, y: d.y, amp: d.amp, crossings: d.xs.length, slidingHz: +d.sliding.toFixed(1), longRun: d.longRun, clusters: d.clusters, xs: d.xs.slice(0, 20) };
      lGroups.set(d.key, g);
    }
    const lGroupArr = [...lGroups.values()].sort((a, b) => b.size - a.size);
    // 공간적으로 같은 전이 시점을 공유하는 픽셀 그룹(signature 동일)을 '면적 점멸'로 본다.
    // 1px 단일 픽셀의 산발적 변화는 이동 탄환·충돌 이펙트가 겹치는 지점으로 면적 점멸이 아니다(참고값으로만 보고).
    const coherentGroups = lGroupArr.filter((g) => g.size >= 2);
    const smallGroups = coherentGroups.filter((g) => g.size < 100);
    const largeGroups = coherentGroups.filter((g) => g.size >= 100);
    const local = {
      thresholdAmp: LOCAL_AMP,
      repeatedPixels: localPix.length,
      groupCount: lGroupArr.length,
      singlePixelGroupCount: lGroupArr.filter((g) => g.size === 1).length,
      coherentGroupCount: coherentGroups.length,
      coherentPixels: coherentGroups.reduce((n, g) => n + g.size, 0),
      maxGroupSize: lGroupArr[0]?.size ?? 0,
      largeGroupCount: largeGroups.length,
      largeGroupPixels: largeGroups.reduce((n, g) => n + g.size, 0),
      smallGroupCount: smallGroups.length,
      smallGroupPixels: smallGroups.reduce((n, g) => n + g.size, 0),
      smallTop: smallGroups.slice(0, 8).map((g) => ({ size: g.size, bbox: [g.x0, g.y0, g.x1, g.y1], minAmp: g.minAmp, maxAmp: g.maxAmp, maxSlidingHz: +g.maxSliding.toFixed(1), maxCrossings: g.maxCross, longRunAny: g.longRunAny, sample: g.sample })),
      largeTop: largeGroups.slice(0, 4).map((g) => ({ size: g.size, bbox: [g.x0, g.y0, g.x1, g.y1], minAmp: g.minAmp, maxAmp: g.maxAmp, maxSlidingHz: +g.maxSliding.toFixed(1), sample: g.sample })),
    };
    // WCAG 상대휘도(≥10%) 기준도 그룹 크기 100px 미만을 별도 집계(참고)
    const wcagSustained = (key) => {
      const fs = key ? key.split(',').map(Number) : []; const tms = fs.map((f) => tRel[f]); let i0 = 0;
      for (let i = 1; i <= tms.length; i += 1) { const gap = i < tms.length ? tms[i] - tms[i - 1] : Infinity; if (gap <= 400) continue; const span = tms[i - 1] - tms[i0]; const trans = i - i0; if (trans >= 6 && span >= 1000) { let fast = 0; let allFast = true; for (let k = i0; k + 2 <= i - 1; k += 1) { if (tms[k + 2] - tms[k] <= 333.4) fast += 1; else allFast = false; } if (allFast && fast >= 3) return true; } i0 = i; } return false;
    };
    const smallWcagAll = wList.filter((d) => (wSig.get(d.key) ?? 1) < MIN_GROUP && d.maxFlash >= 3);
    const smallWcag = smallWcagAll.filter((d) => wcagSustained(d.key));
    const smallWcagSig = new Map(); for (const d of smallWcag) smallWcagSig.set(d.key, (smallWcagSig.get(d.key) ?? 0) + 1);
    const smallWcagCoherent = smallWcag.filter((d) => (wSig.get(d.key) ?? 1) >= 2);
    const smallWcagGroups = [...smallWcagSig.entries()].map(([k, n]) => ({ size: n, key: k })).sort((a, b) => b.size - a.size);
    local.wcagSmallOver3AnyPixels = smallWcagAll.length;
    local.wcagSmallSustainedPixels = smallWcag.length;
    local.wcagSmallOver3GroupCount = smallWcagGroups.length;
    local.wcagSmallCoherentPixels = smallWcagCoherent.length;
    local.wcagSmallCoherentGroups = smallWcagCoherent.length ? [...new Set(smallWcagCoherent.map((d) => d.key))].length : 0;
    local.wcagSmallTop = smallWcagCoherent.slice(0, 6).map((d) => ({ x: d.x, y: d.y, flashesPerSec: d.maxFlash, groupSize: smallWcagSig.get(d.key), transitions: d.transCount, frames: d.key.split(',').slice(0, 16) }));

    return {
      scene: id, hz: window.__vt.hz, frames: nF, ticks: [ticks[0], ticks[nF - 1]], tickSpan: ticks[nF - 1] - ticks[0],
      durationMs: +durMs.toFixed(1), rafPumps: Math.round(durMs / (1000 / window.__vt.hz)),
      maxAmpL: maxAmpGlobal, thresholdL: +absThreshold.toFixed(1),
      activeCount, activeAreaPct: +(activeCount / N * 100).toFixed(2), wcagActiveCount: wcagList.length, wcagActiveAreaPct: +(wcagList.length / N * 100).toFixed(2),
      region: activeCount ? { x0: bx0, y0: by0, x1: bx1, y1: by1 } : null,
      movingEdgePixels, fixedRepeatPixels,
      fixedRepeatOver3HzPixels: fixedOver3, movingEdgeOver3HzPixels: movingOver3,
      violatingRegion: fixedOver3 ? { x0: vx0, y0: vy0, x1: vx1, y1: vy1, pctOfCanvas: +(fixedOver3 / N * 100).toFixed(3) } : null,
      rawRepeated: { over3HzPixels: rawRepeatedOver3, pctOfCanvas: +(rawRepeatedOver3 / N * 100).toFixed(3), region: rawRepeatedOver3 ? { x0: rx0, y0: ry0, x1: rx1, y1: ry1 } : null, samples: rawSamples, note: '그룹 크기 무관 원시 반복(이동 점멸 미리보기·회전 장식 포함 참고용)' },
      sustainedCount: 0, sustained3HzCount: sustainedCount, sustainedMaxRateHz: +maxSustainedHz.toFixed(2),
      burst1s: { over3HzPixels: fixedOver3 + movingOver3, repeatedBurstPixels: repeatedBurst, singleClusterBurstPixels: singleBurst, note: 'singleClusterBurst = 0.5초 이내 단발 임팩트/흔들림 버스트(예: 발사 순간 shake)로 반복 위반에서 제외' },
      maxFreqAllHz: +maxFreqAll.toFixed(2), maxSliding1sAllHz: +maxSlidingAll.toFixed(2), maxSliding1sMovingEdgeHz: +maxSlidingMoving.toFixed(2),
      fixedRepeatMaxSliding1sHz: +fixedRepeatMaxSliding.toFixed(2),
      wcag: { generalFlashThresholdRL: 0.10, maxFlashesPerSec: wcagFlashMaxPerSec, pixelsOver3FlashesPerSec: wcagFlashOver3, anyPixelsOver3FlashesPerSec: wcagFlashAnyOver3, saturatedRedMaxFlashesPerSec: satRedMaxPerSec, saturatedRedPixelsOver3: satRedOver3, saturatedRedAnyOver3: satRedAnyOver3, minInPhaseGroup: MIN_GROUP, samples: wcagSamples },
      violatingSamples, singleBurstSamples,
      local,
      errors: vt.errors.slice(0, 3),
      ...(dumpPixel ? { dump: { pixel: dumpPixel, L: (() => { const out = []; for (let f = 0; f < nF; f += 1) out.push(Lframes[f][dumpPixel[1] * W + dumpPixel[0]]); return out; })() } } : {}),
    };
  }, { id: scene.id, framesN: scene.frames, dumpPixel: DUMP_PIXEL });
  res.pageErrors = errors.slice(0, 3);
  res.label = scene.label;
  res.boss = scene.boss;
  res.pattern = scene.pattern;
  await context.close();
  return res;
}

try {
  for (const scene of SCENES) {
    if (FILTER && !FILTER.includes(scene.id)) continue;
    report.cases[scene.id] ??= { label: scene.label, hz: {} };
    report.cases[scene.id].label = scene.label;
    for (const hz of HZ_LIST) {
      process.stdout.write(`… ${scene.id} @${hz}Hz `);
      const r = await runScene(scene, hz);
      report.cases[scene.id].hz[String(hz)] = r;
      if (r.error) { console.log(`FAIL ${r.error}`); continue; }
      console.log(`frames=${r.frames} ticks=${r.ticks[0]}→${r.ticks[1]} active=${r.activeCount} fixedOver3=${r.fixedRepeatOver3HzPixels} localRepeated=${r.local?.repeatedPixels} coherentPx=${r.local?.coherentPixels} smallCoherentPx=${r.local?.smallGroupPixels} maxGroup=${r.local?.maxGroupSize} wcagCoherentSmallPx=${r.local?.wcagSmallCoherentPixels}`);
    }
  }
  // 모든 케이스가 준비된 장면에 대해 합격 판정(같은 게임 구간·국소 반복 점멸 0)
  for (const scene of SCENES) {
    const c = report.cases[scene.id]; if (!c) continue;
    const cases = HZ_LIST.map((hz) => c.hz[String(hz)]).filter(Boolean);
    if (cases.length !== HZ_LIST.length) continue;
    const tag = TAG;
    const failed = cases.filter((r) => r.error);
    check(`[${tag}][${scene.id}] 모든 Hz 실행 성공·페이지 오류 0`, failed.length === 0 && cases.every((r) => r.pageErrors.length === 0 && r.errors.length === 0), failed.length ? failed.map((r) => r.error ?? r.pageErrors) : cases.map((r) => r.pageErrors));
    const t0 = cases[0].ticks[0]; const t1 = cases[0].ticks[cases[0].frames - 1];
    check(`[${tag}][${scene.id}] 같은 게임 스텝 구간·같은 프레임 수`, cases.every((r) => r.ticks[0] === t0 && r.ticks[r.frames - 1] === t1 && r.frames === cases[0].frames && r.durationMs >= 1000), cases.map((r) => ({ hz: r.hz, frames: r.frames, ticks: r.ticks, dur: r.durationMs })));
    check(`[${tag}][${scene.id}] 100px 이상 고정 반복(≥3Hz) 0`, cases.every((r) => r.fixedRepeatOver3HzPixels === 0), cases.map((r) => ({ hz: r.hz, fixedOver3: r.fixedRepeatOver3HzPixels })));
    check(`[${tag}][${scene.id}] 국소(<100px 포함)·저진폭(≥4gray) 동기화 면적 반복 점멸(≥3Hz·지속 1초) 0`, cases.every((r) => (r.local?.smallGroupPixels ?? -1) === 0 && (r.local?.largeGroupPixels ?? -1) === 0), cases.map((r) => ({ hz: r.hz, local: r.local ? { repeatedPixels: r.local.repeatedPixels, coherentPixels: r.local.coherentPixels, maxGroupSize: r.local.maxGroupSize, large: r.local.largeGroupPixels, smallCoherent: r.local.smallGroupPixels, smallGroups: r.local.smallGroupCount, singlePixelGroups: r.local.singlePixelGroupCount, smallTop: r.local.smallTop?.slice(0, 2) } : null })));
    check(`[${tag}][${scene.id}] WCAG 일반/포화 적색(그룹 ≥100px) 1초 ≥3회 0`, cases.every((r) => r.wcag.pixelsOver3FlashesPerSec === 0 && r.wcag.saturatedRedPixelsOver3 === 0), cases.map((r) => ({ hz: r.hz, general: r.wcag.maxFlashesPerSec, over3: r.wcag.pixelsOver3FlashesPerSec, redOver3: r.wcag.saturatedRedPixelsOver3 })));
    check(`[${tag}][${scene.id}] WCAG 국소(<100px 그룹·≥2px 동기화·지속 1초) 1초 ≥3회 0`, cases.every((r) => (r.local?.wcagSmallCoherentPixels ?? -1) === 0), cases.map((r) => ({ hz: r.hz, wcagSmallSustainedPixels: r.local?.wcagSmallSustainedPixels, coherent: r.local?.wcagSmallCoherentPixels, groups: r.local?.wcagSmallCoherentGroups, top: r.local?.wcagSmallTop?.slice(0, 2) })));
  }
} catch (e) {
  report.error = String(e?.stack ?? e);
  check(`[${TAG}] QA 실행 완료`, false, String(e?.message ?? e));
} finally {
  report.passed = passed; report.failed = failed;
  writeFileSync(outFile, JSON.stringify(report, null, 2));
  await browser.close();
  server.close();
}
console.log(`\n${failed === 0 ? '✓' : '✗'} flickerLocalQa(${TAG}) 통과 ${passed} / 실패 ${failed}`);
if (failed > 0) process.exit(1);
