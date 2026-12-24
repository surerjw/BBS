/**
 * Beta 6.3.0 라이브 검증 (GitHub Pages / Vercel, 실제 배포본).
 *
 * 실행
 *   QA_SITE=pages  node scripts/beta630LiveQa.mjs   (기본 · https://surerjw.github.io/BBS/)
 *   QA_SITE=vercel node scripts/beta630LiveQa.mjs   (https://bbs-chrono.vercel.app/)
 * 환경: QA_OUT(기본 docs/data/beta-630/live[/vercel]) · QA_URL · QA_HEADFUL=1
 *
 * 검증 (brief: Beta 6.3.0 — 거울의 수호자 미러 공격 개선)
 * - HTTP 200 · 타이틀 **Beta 6.3.0** 표기 · 패치노트 최상단 **Beta 6.3.0**(거울의 수호자 미러 공격 개선) 문구 6항
 * - 4보스 로스터만 존재(글리치/Glitch 텍스트·버튼 0, __glitchBattle 없음)
 * - 미러 불가능 전투 진입 · 미러 진입 → `mirror.mp3` HTTP 200 · 응답 크기 950,482B · 디코드 길이 ≈59.35s
 * - **미러 진입 → 타이틀 → 미러 재입장 정상**: 재입장 후 미러 BGM(mirror.mp3 버퍼) 재생 1회 · bgm()=mirror · AudioContext running · 재입장 `mirror.mp3` 200·950,482B
 * - 미러·기존 3보스(크로노·기어 나이트·보이드) 전투 진입 → 기록 없이 나가기(DB 쓰기 0)
 * - 콘솔 오류 0 · 실패 요청 0 · 운영 DB 쓰기 0 (읽기 GET만)
 * - 라이브 번들에 `Beta 6.3.0`·`거울의 수호자 미러 공격 개선` 포함 · glitch 0
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SITE = process.env.QA_SITE ?? 'pages';
const SITE_URL = process.env.QA_URL ?? (SITE === 'vercel' ? 'https://bbs-chrono.vercel.app/' : 'https://surerjw.github.io/BBS/');
const OUT = process.env.QA_OUT ?? (SITE === 'vercel' ? join('docs', 'data', 'beta-630', 'live', 'vercel') : join('docs', 'data', 'beta-630', 'live'));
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

/** BGM 재생 실측용: AudioBufferSourceNode.start를 감싸 시작된 버퍼의 길이를 기록한다. */
async function instrumentAudioStarts(context) {
  await context.addInitScript(() => {
    window.__qaAudioStarts = [];
    const orig = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      try {
        window.__qaAudioStarts.push({
          at: Math.round(performance.now()),
          duration: this.buffer ? Math.round(this.buffer.duration * 100) / 100 : null,
          channels: this.buffer ? this.buffer.numberOfChannels : null,
          sampleRate: this.buffer ? this.buffer.sampleRate : null,
        });
      } catch { /* noop */ }
      return orig.apply(this, args);
    };
  });
}

async function newPage(viewport) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  await instrumentAudioStarts(context);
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

async function openBoss(page, name, difficultyLabel = null) {
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await page.getByText('보스 선택').waitFor({ timeout: 10000 });
  const card = page.locator('button', { hasText: name }).first();
  await card.scrollIntoViewIfNeeded();
  await card.click();
  if (difficultyLabel) {
    await page.waitForTimeout(150);
    await page.locator('button', { hasText: difficultyLabel }).filter({ has: page.locator('span') }).first().click();
    await page.waitForTimeout(100);
  }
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
    await shot(page, '01-title-beta630');
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(300);
    await shot(page, '01b-title-beta630-version');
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
        hasBeta630: text.includes('Beta 6.3.0'),
        hasPatchTitle: text.includes('거울의 수호자 미러 공격 개선'),
        hasPatchItem1: text.includes('되감긴 시계(원형 탄막)가 화면 안에서 일찍 사라지던 문제를 개선했습니다.'),
        hasPatchItem2: text.includes('원형 탄막이 더 오래 이어지고 도달 범위가 넓어졌습니다.'),
        hasPatchItem3: text.includes('검격이 걸쳐지는 분할 창을 300px에서 340px로 넓혀'),
        hasPatchItem4: text.includes('표시되지 않던 검격 띠를 수정했습니다.'),
        hasPatchItem5: text.includes('되삼킨 특이점(보이드 특이점)의 최대 수명을 늘렸으며 실제 공격 시간은 시간표에 따라 결정됩니다.'),
        hasPatchItem6: text.includes('다른 보스, 기존 음원, 기록 저장 방식은 변경되지 않았습니다.'),
        hasBestKey: text.includes('clocktower.records.best.v1'),
        hasGlitch: /glitch|글리치/i.test(text),
      };
    });

    await page.getByRole('button', { name: /패치노트/ }).first().click();
    await page.getByText('패치노트').first().waitFor({ timeout: 5000 });
    run.patchVersion = (await page.locator('span', { hasText: /Beta \d+\.\d+\.\d+/ }).first().textContent().catch(() => ''))?.trim() ?? '';
    run.patchTitle = (await page.locator('article h3').first().textContent().catch(() => ''))?.trim() ?? '';
    run.patchTag = (await page.locator('article').first().locator('span').filter({ hasText: '밸런스·수정' }).count()) > 0;
    run.patchHasDate = await page.evaluate(() => /2026\.12\.24/.test(document.body.innerText));
    run.patchHasItem1 = await page.evaluate(() => /되감긴 시계\(원형 탄막\)가 화면 안에서 일찍 사라지던 문제를 개선했습니다\./.test(document.body.innerText) && /다음 공격이 시작될 때 탄환이 강제로 지워지지 않고 원래 수명대로 날아가, 아래쪽까지 도달하는 경우가 늘었습니다\./.test(document.body.innerText));
    run.patchHasItem2 = await page.evaluate(() => /원형 탄막이 더 오래 이어지고 도달 범위가 넓어졌습니다\./.test(document.body.innerText) && /탄환 수나 속도는 늘리지 않고 수명과 시간표를 정리했으며, 일부 단계에서는 아래쪽까지 이어지는 압박이 강해졌습니다\./.test(document.body.innerText));
    run.patchHasItem3 = await page.evaluate(() => /되받은 검격\(기어 나이트 검격\)의 띠 간격을 조금 넓혔습니다\./.test(document.body.innerText) && /검격이 걸쳐지는 분할 창을 300px에서 340px로 넓혀, 어려움·불가능 기준 띠 사이 통과 폭이 22px에서 32px로 넓어졌습니다\./.test(document.body.innerText));
    run.patchHasItem4 = await page.evaluate(() => /표시되지 않던 검격 띠를 수정했습니다\./.test(document.body.innerText) && /여러 검격 띠가 동시에 켜질 때 일부 띠만 보이던 문제를 고쳐, 실제로 피해를 주는 모든 띠가 화면에 표시됩니다\./.test(document.body.innerText));
    run.patchHasItem5 = await page.evaluate(() => /되삼킨 특이점\(보이드 특이점\)의 최대 수명을 늘렸으며 실제 공격 시간은 시간표에 따라 결정됩니다\./.test(document.body.innerText) && /폭발탄·파편이 원래의 최대 수명\(폭발탄 420프레임·파편 300프레임\)까지 날아갈 수 있게 했고, 각 단계에서는 공격 창과 시간표에 맞춰 실제 지속 시간이 정해집니다\./.test(document.body.innerText));
    run.patchHasItem6 = await page.evaluate(() => /다른 보스, 기존 음원, 기록 저장 방식은 변경되지 않았습니다\./.test(document.body.innerText) && /크로노·기어 나이트·보이드의 공격과 난이도, 배경 음악 파일, 최고 기록 저장·잠금 방식은 Beta 6\.2\.3과 동일합니다\./.test(document.body.innerText));
    run.patchTopVersion = (await page.locator('article').first().textContent().catch(() => ''))?.replace(/\s+/g, ' ').trim().slice(0, 320) ?? '';
    await shot(page, '02-patch-notes-beta630');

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
    await shot(page, '03-boss-roster-beta630');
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
    await openBoss(page, '미러', '불가능');
    const mirrorStartReqIdx = report.audioRequests.length;
    await page.getByRole('button', { name: '전투 시작' }).click();
    const entered = await page
      .locator('h1', { hasText: '거울의 수호자 미러' })
      .first()
      .waitFor({ timeout: 15000 })
      .then(() => true)
      .catch(() => false);
    run.mirrorEntered = entered;

    // mirror.mp3 요청 확인(선택·진입 시점에 이미 요청됐거나 곧 요청됨, 최대 10s 대기)
    const deadline = Date.now() + 10000;
    while (Date.now() < deadline && !report.audioRequests.some((a) => a.url.includes('mirror.mp3'))) {
      await page.waitForTimeout(150);
    }
    const mirrorReq = report.audioRequests.find((a) => a.url.includes('mirror.mp3')) ?? null;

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
    await shot(page, '04-mirror-impossible-beta630');

    // 미러 전투 중 추가로 요청된 음원(있으면) 기록
    run.audioRequestsDuringMirror = report.audioRequests.slice(mirrorStartReqIdx).map((a) => ({
      path: a.url.replace(SITE_URL_ORIGIN, ''),
      status: a.status,
      contentLength: a.contentLength,
    }));

    // 시작된 BGM 버퍼(길이 ≈59.35s = mirror.mp3) 개수 — 첫 진입
    const startsAfterFirst = await page.evaluate(() => window.__qaAudioStarts ?? []);
    const mirrorStartsFirst = startsAfterFirst.filter((s) => s.duration != null && Math.abs(s.duration - EXPECT_MIRROR_DURATION) < 0.15).length;

    run.entries.push({ boss: '미러', entered, dbWrites: report.dbWrites.length - before });
    await leaveWithoutRecord(page);

    // ── 미러 진입 → 타이틀 → 미러 재입장 정상(Beta 6.2.3 BGM 무음 수정 회귀) ──
    const onTitle = await page.evaluate(() => ({
      bgm: window.__clockTowerAudio?.bgm?.() ?? null,
      state: window.__clockTowerAudio?.state?.() ?? null,
    }));
    const mirrorReqBeforeReentry = report.audioRequests.filter((a) => a.url.includes('mirror.mp3')).length;
    const reentryDbBefore = report.dbWrites.length;
    await openBoss(page, '미러', '불가능');
    await page.getByRole('button', { name: '전투 시작' }).click();
    const reentered = await page
      .locator('h1', { hasText: '거울의 수호자 미러' })
      .first()
      .waitFor({ timeout: 15000 })
      .then(() => true)
      .catch(() => false);
    await page.waitForTimeout(4500);
    const reentry = await page.evaluate(() => ({
      bgm: window.__clockTowerAudio?.bgm?.() ?? null,
      state: window.__clockTowerAudio?.state?.() ?? null,
      starts: (window.__qaAudioStarts ?? []).map((s) => s.duration),
      clock: window.__mirrorBattle?.read?.().clock ?? null,
    }));
    const mirrorStartsTotal = (reentry.starts ?? []).filter((d) => d != null && Math.abs(d - EXPECT_MIRROR_DURATION) < 0.15).length;
    const reentryMirrorReqs = report.audioRequests.filter((a) => a.url.includes('mirror.mp3')).slice(mirrorReqBeforeReentry);
    run.mirrorReentry = {
      entered: reentered,
      bgmOnTitleBeforeReentry: onTitle.bgm,
      audioStateOnTitleBeforeReentry: onTitle.state,
      mirrorStartsFirstEntry: mirrorStartsFirst,
      mirrorStartsAddedOnReentry: mirrorStartsTotal - mirrorStartsFirst,
      mirrorStartsTotal,
      bgmAfterReentry: reentry.bgm,
      audioStateAfterReentry: reentry.state,
      startedBufferDurations: reentry.starts,
      mirrorClock: reentry.clock,
      mirrorMp3RequestsOnReentry: reentryMirrorReqs.map((a) => ({ status: a.status, contentLength: a.contentLength, contentRange: a.contentRange })),
      dbWrites: report.dbWrites.length - reentryDbBefore,
    };
    await shot(page, '05-mirror-reentry-beta630');
    run.entries.push({ boss: '미러(재입장)', entered: reentered, dbWrites: report.dbWrites.length - reentryDbBefore });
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
    await shot(page, '06-back-to-title-beta630');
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
