/**
 * Beta 6.2.2 무게/성능 계측 (라이브 GitHub Pages, Playwright Chromium headless).
 *
 * 실행: node scripts/beta622WeightPerf.mjs
 * 출력: docs/data/beta-622/weight/result.json
 *
 * 측정 (승찬님 #7701 추가 지시 — "게임이 너무 무겁다 느껴지면 최적화도 해봐"):
 * 1. 콜드 로딩: 요청별 전송 크기·시각, 초기 JS/CSS gzip 크기, 오디오 자동 요청 여부
 * 2. 타이틀 BGM / 미러 BGM: 요청 소요시간, 디코드 소요시간(ms), 디코드 PCM 메모리 추정
 * 3. 미러 전투 30초: rAF 프레임 간격(p50/p95/p99/max, 25ms·50ms 초과 횟수), CDP JSHeapUsedSize·Nodes 추이
 * 주의: headless Chromium 서버 환경의 참고값이며 실제 기기·모바일 GPU·물리 120Hz를 대표하지 않는다.
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SITE_URL = process.env.QA_URL ?? 'https://surerjw.github.io/BBS/';
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'beta-622', 'weight');
const SITE_ORIGIN = new URL(SITE_URL).origin;

const report = {
  url: SITE_URL,
  startedAt: new Date().toISOString(),
  coldLoad: null,
  titleDecode: null,
  mirror: null,
  frames: null,
  heap: null,
  notes: [
    'headless Chromium(서버) 참고값 — 실제 기기/모바일 GPU/물리 120Hz를 대표하지 않음',
    '디코드 소요시간은 브라우저 decodeAudioData 실측, PCM 메모리는 duration×sampleRate×channels×4byte 이론값',
  ],
};

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
const page = await context.newPage();

const timeline = [];
let t0 = 0;
page.on('request', (req) => {
  if (/\.mp3(\?|$)/.test(req.url())) {
    timeline.push({ type: 'mp3-request', t: Math.round(performance.now() - t0), url: req.url().replace(SITE_ORIGIN, '') });
  }
});
page.on('requestfinished', async (req) => {
  if (!/\.mp3(\?|$)/.test(req.url())) return;
  const timing = req.timing();
  timeline.push({
    type: 'mp3-finished',
    t: Math.round(performance.now() - t0),
    path: new URL(req.url()).pathname.split('/').pop(),
    responseEndMs: Math.round(timing.responseEnd),
    status: (await req.response())?.status() ?? null,
  });
});

function parseResourceNames(resources) {
  return resources.map((r) => ({
    name: r.name,
    initiatorType: r.initiatorType,
    transferSize: r.transferSize,
    encodedBodySize: r.encodedBodySize,
    decodedBodySize: r.decodedBodySize,
    durationMs: Math.round(r.duration),
  }));
}

try {
  mkdirSync(OUT, { recursive: true });

  // ── 1. 콜드 로딩 ──
  t0 = performance.now();
  const navStart = Date.now();
  const response = await page.goto(SITE_URL, { waitUntil: 'load' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 30000 });
  await page.waitForTimeout(2500); // 오디오 자동 요청(visibilitychange init) 포함 대기
  const titleReadyMs = Date.now() - navStart;
  const resources = parseResourceNames(await page.evaluate(() => performance.getEntriesByType('resource')));
  const navTiming = await page.evaluate(() => {
    const n = performance.getEntriesByType('navigation')[0];
    return n ? {
      domContentLoadedMs: Math.round(n.domContentLoadedEventEnd),
      loadEventMs: Math.round(n.loadEventEnd),
      transferSize: n.transferSize,
      encodedBodySize: n.encodedBodySize,
    } : null;
  });
  report.coldLoad = {
    httpStatus: response?.status() ?? null,
    titleReadyMs,
    navigation: navTiming,
    resources,
    jsGzipBytes: resources.filter((r) => r.name.endsWith('.js')).reduce((s, r) => s + r.transferSize, 0),
    cssGzipBytes: resources.filter((r) => r.name.endsWith('.css')).reduce((s, r) => s + r.transferSize, 0),
    audioRequestedOnTitleLoad: timeline.filter((x) => x.type === 'mp3-request').map((x) => x.url),
    timeline: [...timeline],
  };

  // ── 2. 타이틀 BGM 요청·디코드 실측(같은 파일을 새로 받아 OfflineAudioContext로 디코드: 첫 디코드 비용을 대신 측정) ──
  report.titleDecode = await page.evaluate(async () => {
    const url = location.pathname.startsWith('/BBS') ? '/BBS/audio/title.mp3' : '/audio/title.mp3';
    const f0 = performance.now();
    const r = await fetch(url, { cache: 'no-store' });
    const buf = await r.arrayBuffer();
    const f1 = performance.now();
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    let duration = null;
    let decodeMs = null;
    if (OAC) {
      const ctx = new OAC(2, 44100, 44100);
      const d0 = performance.now();
      const decoded = await ctx.decodeAudioData(buf.slice(0));
      decodeMs = Math.round(performance.now() - d0);
      duration = decoded.duration;
    }
    return {
      bytes: buf.byteLength,
      fetchMs: Math.round(f1 - f0),
      duration,
      decodeMs,
      pcmBytesEstimate: duration ? Math.round(duration * 44100 * 2 * 4) : null,
    };
  });

  // ── 3. 미러 진입 + 30초 전투 계측 ──
  const cdp = await context.newCDPSession(page);
  await cdp.send('Performance.enable');
  const metrics = async (label) => {
    const { metrics: m } = await cdp.send('Performance.getMetrics');
    const get = (k) => m.find((x) => x.name === k)?.value ?? null;
    return {
      label,
      JSHeapUsedSize: get('JSHeapUsedSize'),
      JSHeapTotalSize: get('JSHeapTotalSize'),
      Nodes: get('Nodes'),
      Documents: get('Documents'),
      LayoutCount: get('LayoutCount'),
      RecalcStyleCount: get('RecalcStyleCount'),
      TaskDuration: get('TaskDuration'),
      ScriptDuration: get('ScriptDuration'),
    };
  };

  const heapSamples = [];
  heapSamples.push(await metrics('title'));

  await page.getByRole('button', { name: /보스 변경/ }).click();
  await page.getByText('보스 선택').waitFor({ timeout: 10000 });
  const card = page.locator('button', { hasText: '미러' }).first();
  await card.scrollIntoViewIfNeeded();
  await card.click();
  await page.getByRole('button', { name: /보스전 도전/ }).click();

  const mirrorStartT = performance.now();
  const heapBeforeBattle = await metrics('before-mirror-enter');
  await page.getByRole('button', { name: '전투 시작' }).click();
  await page.locator('h1', { hasText: '거울의 수호자 미러' }).first().waitFor({ timeout: 15000 });
  const enteredMs = Math.round(performance.now() - mirrorStartT);
  await page.waitForTimeout(1200); // mirror.mp3 요청·디코드 완료 여유
  const heapAfterEnter = await metrics('after-mirror-enter');
  const timelineAfterMirror = timeline.filter((x) => x.type === 'mp3-request' && /mirror\.mp3/.test(x.url));

  // mirror.mp3 디코드 실측
  const mirrorDecode = await page.evaluate(async () => {
    const url = location.pathname.startsWith('/BBS') ? '/BBS/audio/mirror.mp3' : '/audio/mirror.mp3';
    const f0 = performance.now();
    const r = await fetch(url, { cache: 'no-store' });
    const buf = await r.arrayBuffer();
    const f1 = performance.now();
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const ctx = new OAC(2, 44100, 44100);
    const d0 = performance.now();
    const decoded = await ctx.decodeAudioData(buf.slice(0));
    const decodeMs = Math.round(performance.now() - d0);
    return {
      bytes: buf.byteLength,
      fetchMs: Math.round(f1 - f0),
      duration: decoded.duration,
      decodeMs,
      pcmBytesEstimate: Math.round(decoded.duration * decoded.sampleRate * decoded.numberOfChannels * 4),
    };
  });

  // 30초 rAF 프레임 간격 + 5초 간격 heap
  const framePromise = page.evaluate(async () => {
    const frames = [];
    let last = performance.now();
    const start = last;
    await new Promise((resolve) => {
      const tick = (now) => {
        frames.push(now - last);
        last = now;
        if (now - start < 30000) requestAnimationFrame(tick);
        else resolve();
      };
      requestAnimationFrame(tick);
    });
    const sorted = [...frames].sort((a, b) => a - b);
    const avg = frames.reduce((s, v) => s + v, 0) / frames.length;
    const q = (p) => Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] * 10) / 10;
    return {
      frameCount: frames.length,
      durationMs: Math.round(performance.now() - start),
      avgFps: Math.round((1000 / avg) * 10) / 10,
      p50: q(0.5),
      p95: q(0.95),
      p99: q(0.99),
      max: Math.round(sorted[sorted.length - 1] * 10) / 10,
      over25ms: frames.filter((f) => f > 25).length,
      over50ms: frames.filter((f) => f > 50).length,
      over100ms: frames.filter((f) => f > 100).length,
      // 앞 3초(진입 직후)와 나머지 구간 분리
      first3s: (() => {
        const first = [];
        let t = 0;
        for (const f of frames) { if (t > 3000) break; first.push(f); t += f; }
        const s = [...first].sort((a, b) => a - b);
        return {
          frames: first.length,
          avgFps: Math.round((1000 / (first.reduce((a, b) => a + b, 0) / first.length)) * 10) / 10,
          p95: Math.round(s[Math.floor(s.length * 0.95)] * 10) / 10,
          max: Math.round(s[s.length - 1] * 10) / 10,
          over25ms: first.filter((f) => f > 25).length,
          over50ms: first.filter((f) => f > 50).length,
        };
      })(),
    };
  });

  for (let i = 0; i < 6; i += 1) {
    await page.waitForTimeout(5000);
    heapSamples.push(await metrics(`battle+${5 * (i + 1)}s`));
  }
  const frames = await framePromise;
  const heapAfter = await metrics('battle+30s');

  report.mirror = {
    enteredMs,
    mirrorMp3Requests: timelineAfterMirror,
    decode: mirrorDecode,
    mirrorClock: await page.evaluate(() => window.__mirrorBattle?.read?.().clock ?? null),
  };
  report.frames = frames;
  report.heap = {
    samples: heapSamples,
    after: heapAfter,
    deltaDuringBattleBytes:
      heapSamples[heapSamples.length - 1] && heapAfter
        ? heapAfter.JSHeapUsedSize - heapSamples[0].JSHeapUsedSize
        : null,
  };
} finally {
  await browser.close();
  report.finishedAt = new Date().toISOString();
  writeFileSync(join(OUT, 'result.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify(report, null, 2));
}
