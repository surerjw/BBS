/**
 * Beta 6.2.2 라이브 검증 (GitHub Pages / Vercel, 실제 배포본).
 *
 * 실행
 *   QA_SITE=pages  node scripts/beta622LiveQa.mjs   (기본 · https://surerjw.github.io/BBS/)
 *   QA_SITE=vercel node scripts/beta622LiveQa.mjs   (https://bbs-chrono.vercel.app/)
 * 환경: QA_OUT(기본 docs/data/beta-622/live[/vercel]) · QA_URL · QA_HEADFUL=1
 *
 * 검증 (brief: Beta 6.2.2 미러 BGM 59.4초 풀버전 교체·배포)
 * - HTTP 200 · 타이틀 **Beta 6.2.2** 표기 · 패치노트 최상단 **Beta 6.2.2**(미러 보스 BGM 확장) 문구
 * - 4보스 로스터만 존재(글리치/Glitch 텍스트·버튼 0, __glitchBattle 없음)
 * - 미러 진입 → `mirror.mp3` HTTP 200 · 응답 크기 950,482B · 디코드 길이 ≈59.35s
 * - 미러·기존 3보스(크로노·기어 나이트·보이드) 전투 진입 → 기록 없이 나가기(DB 쓰기 0)
 * - 콘솔 오류 0 · 실패 요청 0 · 운영 DB 쓰기 0 (읽기 GET만)
 * - 라이브 번들에 `Beta 6.2.2`·`미러 보스 BGM 확장` 포함 · glitch 0
 * - (참고) 무게/성능 계측: 초기 로딩 자원·오디오 요청 시점(온디맨드 여부)·미러 전투 중 rAF 프레임 간격·heap 추이
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SITE = process.env.QA_SITE ?? 'pages';
const SITE_URL = process.env.QA_URL ?? (SITE === 'vercel' ? 'https://bbs-chrono.vercel.app/' : 'https://surerjw.github.io/BBS/');
const OUT = process.env.QA_OUT ?? (SITE === 'vercel' ? join('docs', 'data', 'beta-622', 'live', 'vercel') : join('docs', 'data', 'beta-622', 'live'));
const HEADFUL = process.env.QA_HEADFUL === '1';
const SITE_URL_ORIGIN = new globalThis.URL(SITE_URL).origin;

const EXPECT_MIRROR_BYTES = 950482;
const EXPECT_MIRROR_DURATION = 59.35;

const report = {
  site: SITE,
  startedAt: new Date().toISOString(),
  baseUrl: SITE_URL,
  httpStatus: null,
  runs: [],
  shots: [],
  consoleErrors: [],
  failedRequests: [],
  dbWrites: [],
  dbGets: 0,
  audioRequests: [],
  mirrorAudio: null,
  weightPerf: null,
  notes: [],
};

const browser = await chromium.launch({ headless: !HEADFUL });

async function newPage(viewport) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const text = m.text();
    if (/Failed to load resource: the server responded with a status of 404/.test(text)) return;
    report.consoleErrors.push(text);
  });
  page.on('pageerror', (e) => report.consoleErrors.push(String(e)));
  page.on('requestfailed', (req) => {
    report.failedRequests.push(`${req.method()} ${req.url()} · ${req.failure()?.errorText ?? ''}`);
  });
  page.on('response', (res) => {
    const url = res.url();
    if (url.includes('/rest/v1/')) {
      const method = res.request().method();
      if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) {
        report.dbWrites.push(`${method} ${url} → ${res.status()}`);
      } else if (method === 'GET') {
        report.dbGets += 1;
      }
    }
    if (/\.mp3(\?|$)/.test(url)) {
      const headers = res.headers();
      report.audioRequests.push({
        at: new Date().toISOString(),
        method: res.request().method(),
        url,
        status: res.status(),
        contentLength: headers['content-length'] ? Number(headers['content-length']) : null,
        contentRange: headers['content-range'] ?? null,
        contentType: headers['content-type'] ?? null,
      });
    }
    if (res.status() >= 400 && !url.endsWith('favicon.svg')) {
      report.failedRequests.push(`${res.request().method()} ${url} → ${res.status()}`);
    }
  });
  return { context, page };
}

async function shot(page, name) {
  const file = join(OUT, `${name}.png`);
  await page.screenshot({ path: file, fullPage: false });
  report.shots.push({ name, file });
}

async function openBoss(page, name) {
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await page.getByText('보스 선택').waitFor({ timeout: 10000 });
  const card = page.locator('button', { hasText: name }).first();
  await card.scrollIntoViewIfNeeded();
  await card.click();
  await page.getByRole('button', { name: /보스전 도전/ }).click();
}

/** 전투 중 나가기(기록 없이) — HUD '타이틀로' → '기록 없이 나가기'. */
async function leaveWithoutRecord(page) {
  await page.getByRole('button', { name: '타이틀로' }).first().click();
  const armed = page.getByRole('button', { name: '기록 없이 나가기' });
  if (await armed.count()) await armed.first().click();
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(400);
}

try {
  mkdirSync(OUT, { recursive: true });

  // ── 실행 1: HTTP 상태 · 타이틀 버전 · 패치노트 최상단 · 4보스 로스터 ──
  {
    const { context, page } = await newPage({ width: 390, height: 844 });
    const run = { label: 'title-patch-roster' };
    const response = await page.goto(SITE_URL, { waitUntil: 'networkidle' });
    report.httpStatus = response?.status() ?? null;
    run.httpStatus = report.httpStatus;
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 30000 });
    await page.waitForTimeout(800);

    run.versionText = (await page.locator('span', { hasText: /Beta \d+\.\d+\.\d+/ }).last().textContent().catch(() => ''))?.trim() ?? '';
    run.titleHasGlitchText = await page.evaluate(() => /글리치|glitch/i.test(document.body.innerText));
    run.glitchHook = await page.evaluate(() => typeof window.__glitchBattle !== 'undefined');
    run.envNotice = await page.evaluate(() => {
      const m = document.body.innerText.match(/기록을 불러올 수 없습니다[^\n]*/);
      return m ? m[0] : null;
    });
    await shot(page, '01-title-beta622');
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(300);
    await shot(page, '01b-title-beta622-version');
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(200);

    // 라이브 번들 확인
    run.bundle = await page.evaluate(async () => {
      const scripts = Array.from(document.querySelectorAll('script[src]')).map((s) => s.getAttribute('src'));
      let text = '';
      for (const src of scripts) {
        try {
          const r = await fetch(src);
          if (r.ok) text += await r.text();
        } catch { /* ignore */ }
      }
      return {
        scripts,
        bytes: text.length,
        hasBeta622: text.includes('Beta 6.2.2'),
        hasMirrorBgmTitle: text.includes('미러 보스 BGM 확장'),
        hasMirrorBgmNote: text.includes('기존 16초 루프를 59.4초 원본 풀버전으로 교체'),
        hasBestKey: text.includes('clocktower.records.best.v1'),
        hasGlitch: /glitch|글리치/i.test(text),
      };
    });

    await page.getByRole('button', { name: /패치노트/ }).first().click();
    await page.getByText('패치노트').first().waitFor({ timeout: 5000 });
    run.patchVersion = (await page.locator('span', { hasText: /Beta \d+\.\d+\.\d+/ }).first().textContent().catch(() => ''))?.trim() ?? '';
    run.patchTitle = (await page.locator('article h3').first().textContent().catch(() => ''))?.trim() ?? '';
    run.patchHasMirrorBgm = await page.evaluate(() => /기존 16초 루프를 59\.4초 원본 풀버전으로 교체/.test(document.body.innerText));
    run.patchHasOtherBossUnchanged = await page.evaluate(() => /다른 보스\(크로노·기어 나이트·보이드\)의 BGM과 전투·판정·난이도는 바뀌지 않았습니다/.test(document.body.innerText));
    run.patchHasRecordUnchanged = await page.evaluate(() => /기록 저장 구조와 기존 최고 기록은 그대로 유지됩니다/.test(document.body.innerText));
    run.patchTopVersion = (await page.locator('article').first().textContent().catch(() => ''))?.replace(/\s+/g, ' ').trim().slice(0, 220) ?? '';
    await shot(page, '02-patch-notes-beta622');

    const closeBtn = page.locator('button[aria-label="패치노트 닫기"]').first();
    if ((await closeBtn.count()) && (await closeBtn.isVisible())) await closeBtn.click();
    else await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    run.patchClosed = (await page.locator('[role="dialog"]').count()) === 0;

    await page.getByRole('button', { name: /보스 변경/ }).click();
    await page.getByText('보스 선택').waitFor({ timeout: 10000 });
    run.rosterTexts = await page.evaluate(() =>
      Array.from(document.querySelectorAll('button'))
        .map((b) => (b.textContent ?? '').replace(/\s+/g, ' ').trim())
        .filter((t) => ['크로노', '기어 나이트', '보이드', '미러', '글리치', 'Glitch'].some((n) => t.includes(n))),
    );
    run.rosterHasGlitch = await page.evaluate(() => /글리치|glitch/i.test(document.body.innerText));
    run.rosterBossNames = ['크로노', '기어 나이트', '보이드', '미러'].filter((n) => (run.rosterTexts ?? []).some((t) => t.includes(n)));
    run.rosterCount = (run.rosterBossNames ?? []).length;
    await shot(page, '03-boss-roster-beta622');
    report.runs.push(run);
    await context.close();
  }

  // ── 실행 2: 미러 진입 → mirror.mp3 200·950,482B·디코드 59.35s · 무게/성능 계측 ──
  {
    const { context, page } = await newPage({ width: 390, height: 844 });
    const run = { label: 'mirror-audio-and-perf', entries: [] };
    await page.goto(SITE_URL, { waitUntil: 'networkidle' });
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 30000 });
    await page.waitForTimeout(600);

    // 초기(타이틀) 로딩 자원 — 오디오가 미리 받아지지(프리로드) 않는지 확인
    const initialResources = await page.evaluate(() =>
      performance.getEntriesByType('resource').map((r) => ({
        name: r.name.replace(location.origin, ''),
        initiatorType: r.initiatorType,
        transferSize: r.transferSize,
        encodedBodySize: r.encodedBodySize,
        decodedBodySize: r.decodedBodySize,
        durationMs: Math.round(r.duration),
      })),
    );
    run.initialResources = initialResources;
    run.initialAudioRequests = report.audioRequests.map((a) => a.url.replace(SITE_URL_ORIGIN, ''));

    const before = report.dbWrites.length;
    await openBoss(page, '미러');
    const mirrorStartReqIdx = report.audioRequests.length;
    await page.getByRole('button', { name: '전투 시작' }).click();
    const entered = await page
      .locator('h1', { hasText: '거울의 수호자 미러' })
      .first()
      .waitFor({ timeout: 15000 })
      .then(() => true)
      .catch(() => false);
    run.mirrorEntered = entered;

    // mirror.mp3 요청 발생 대기(최대 10s) 후 응답 크기 확인
    const deadline = Date.now() + 10000;
    while (Date.now() < deadline && !report.audioRequests.slice(mirrorStartReqIdx).some((a) => a.url.includes('mirror.mp3'))) {
      await page.waitForTimeout(150);
    }
    const mirrorReq = report.audioRequests.slice(mirrorStartReqIdx).find((a) => a.url.includes('mirror.mp3')) ?? null;

    // 페이지에서 직접 받아 본문 바이트·디코드 길이 확인 (AudioContext 없이도 decode 가능한 OfflineAudioContext 사용)
    const audioCheck = await page.evaluate(async () => {
      const origin = location.origin;
      const base = location.pathname.startsWith('/BBS') ? '/BBS/audio/mirror.mp3' : '/audio/mirror.mp3';
      const url = origin + base;
      try {
        const r = await fetch(url, { cache: 'no-store' });
        const buf = await r.arrayBuffer();
        const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        let duration = null;
        let channels = null;
        let sampleRate = null;
        if (OAC) {
          try {
            const ctx = new OAC(2, 44100, 44100);
            const decoded = await ctx.decodeAudioData(buf.slice(0));
            duration = decoded.duration;
            channels = decoded.numberOfChannels;
            sampleRate = decoded.sampleRate;
          } catch (e) {
            duration = null;
          }
        }
        return {
          url,
          status: r.status,
          contentLengthHeader: r.headers.get('content-length'),
          bytes: buf.byteLength,
          duration,
          channels,
          sampleRate,
        };
      } catch (e) {
        return { url, error: String(e) };
      }
    });
    run.mirrorMp3 = audioCheck;
    report.mirrorAudio = {
      response: mirrorReq,
      expectedBytes: EXPECT_MIRROR_BYTES,
      expectedDuration: EXPECT_MIRROR_DURATION,
      bytesOk: audioCheck?.bytes === EXPECT_MIRROR_BYTES,
      durationOk: typeof audioCheck?.duration === 'number' && Math.abs(audioCheck.duration - EXPECT_MIRROR_DURATION) < 0.1,
      responseStatusOk: mirrorReq?.status === 200,
      contentLengthOk: mirrorReq?.contentLength === EXPECT_MIRROR_BYTES,
    };

    // 미러 전투 중 12초 프레임 간격·heap 추이 계측 (headless Chromium 참고값)
    const perf = await page.evaluate(async () => {
      const frames = [];
      let last = performance.now();
      const start = last;
      const heaps = [];
      const heapNow = () => (performance.memory ? performance.memory.usedJSHeapSize : null);
      heaps.push({ t: 0, heap: heapNow() });
      await new Promise((resolve) => {
        const tick = (now) => {
          frames.push(now - last);
          last = now;
          if (now - start < 12000) requestAnimationFrame(tick);
          else resolve();
        };
        requestAnimationFrame(tick);
      });
      for (let i = 0; i < 3; i += 1) {
        await new Promise((r) => setTimeout(r, 400));
        heaps.push({ t: Math.round(performance.now() - start), heap: heapNow() });
      }
      const sorted = [...frames].sort((a, b) => a - b);
      const avg = frames.reduce((s, v) => s + v, 0) / frames.length;
      return {
        frameCount: frames.length,
        durationMs: Math.round(performance.now() - start),
        avgFps: Math.round((1000 / avg) * 10) / 10,
        p50: Math.round(sorted[Math.floor(sorted.length * 0.5)] * 10) / 10,
        p95: Math.round(sorted[Math.floor(sorted.length * 0.95)] * 10) / 10,
        p99: Math.round(sorted[Math.floor(sorted.length * 0.99)] * 10) / 10,
        over25ms: frames.filter((f) => f > 25).length,
        over50ms: frames.filter((f) => f > 50).length,
        heaps,
      };
    });
    run.mirrorClock = await page.evaluate(() => window.__mirrorBattle?.read?.().clock ?? null);
    run.perf = perf;
    await shot(page, '04-mirror-beta622');

    // 미러 전투 중 추가로 요청된 음원(있으면) 기록
    run.audioRequestsDuringMirror = report.audioRequests.slice(mirrorStartReqIdx).map((a) => ({
      path: a.url.replace(SITE_URL_ORIGIN, ''),
      status: a.status,
      contentLength: a.contentLength,
    }));

    run.entries.push({ boss: '미러', entered, dbWrites: report.dbWrites.length - before });
    await leaveWithoutRecord(page);

    // 나머지 기존 3보스 진입 → 기록 없이 나가기 (회귀)
    for (const [name, title] of [
      ['크로노', '시계탑의 관리자 크로노'],
      ['기어 나이트', '기계 탑의 수호자 기어 나이트'],
      ['보이드', '공허의 지배자 보이드'],
    ]) {
      const b = report.dbWrites.length;
      await openBoss(page, name);
      await page.getByRole('button', { name: '전투 시작' }).click();
      const ok = await page
        .locator('h1', { hasText: title })
        .first()
        .waitFor({ timeout: 15000 })
        .then(() => true)
        .catch(() => false);
      await page.waitForTimeout(500);
      run.entries.push({ boss: name, entered: ok, dbWrites: report.dbWrites.length - b });
      await leaveWithoutRecord(page);
    }
    await shot(page, '05-back-to-title-beta622');
    report.runs.push(run);
    await context.close();
  }

  // 무게 요약 — 오디오 자원 크기, 번들 크기
  const audioSizes = {};
  for (const a of report.audioRequests) {
    const p = new URL(a.url).pathname.split('/').pop();
    if (!(p in audioSizes)) audioSizes[p] = { bytes: a.contentLength, status: a.status };
  }
  report.weightPerf = {
    audioSizesObserved: audioSizes,
    audioRequests: report.audioRequests.length,
    totalAudioBytesObserved: Object.values(audioSizes).reduce((s, v) => s + (v.bytes ?? 0), 0),
    mirrorBytes: audioSizes['mirror.mp3']?.bytes ?? null,
    bundle: report.runs[0]?.bundle ?? null,
    initialResourceCount: report.runs[1]?.initialResources?.length ?? null,
    initialTransferBytes: (report.runs[1]?.initialResources ?? []).reduce((s, r) => s + (r.transferSize ?? 0), 0),
  };
} finally {
  await browser.close();
  report.finishedAt = new Date().toISOString();
  writeFileSync(join(OUT, 'result.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify({
    site: report.site,
    httpStatus: report.httpStatus,
    ok: report.consoleErrors.length === 0 && report.failedRequests.length === 0 && report.dbWrites.length === 0,
    dbWrites: report.dbWrites,
    dbGets: report.dbGets,
    consoleErrors: report.consoleErrors,
    failedRequests: report.failedRequests,
    mirrorAudio: report.mirrorAudio,
    weightPerf: report.weightPerf,
    runs: report.runs,
    shots: report.shots,
  }, null, 2));
}
