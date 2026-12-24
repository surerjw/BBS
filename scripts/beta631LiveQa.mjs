/**
 * Beta 6.3.1 라이브 검증 (GitHub Pages / Vercel, 실제 배포본) — GPT CMD-20261224-016 필수 9항목.
 *
 * 실행
 *   QA_SITE=pages  node scripts/beta631LiveQa.mjs   (기본 · https://surerjw.github.io/BBS/)
 *   QA_SITE=vercel node scripts/beta631LiveQa.mjs   (https://bbs-chrono.vercel.app/)
 * 환경: QA_OUT(기본 docs/data/beta-631/live[/vercel]) · QA_URL · QA_HEADFUL=1
 *
 * 검증 9항목:
 *  1. 타이틀 `Beta 6.3.1` 표기 · 패치노트 최상단 5항(제목 `타이틀 화면 및 전투 로딩 최적화`, 날짜 2026.12.25, 태그 `성능`, "30% 단축" 등 임의 수치 없음)
 *  2. 4보스 초상화 정상 렌더링(로스터 카드 캔버스 4장 + 타이틀 초상화, 비어 있지 않은 픽셀 확인)
 *  3. 초기 JS 청크 분리 로딩 — 콜드 보스 청크 0 · 초기 JS는 index-*.js 1개(~303 kB 로컬 빌드 / 라이브 decoded 크기 기록) → 유휴 후 기본 선택 보스 1종만 로드
 *  4. 빠른 보스 변경(기어 나이트→보이드→미러) 후 최종 선택 보스 청크 1회만 · 중복 0 · 진입 정상
 *  5. 미러 전투(불가능) 진입·동작(clock 전진) + 패턴 연습(되받은 검격 강화형) 진입·동작
 *  6. 미러 BGM mirror.mp3 200 · 950,482B · 디코드 ≈59.3502s · 첫 진입 1회 + 재입장 1회 재생
 *  7. 콘솔 오류 0 · 페이지 오류 0 · 실패 요청 0
 *  8. 운영 DB 쓰기 0 (읽기 GET만)
 *  9. Glitch 미포함 (4보스 로스터뿐 · 글리치/Glitch 텍스트 0 · __glitchBattle 없음 · 번들 glitch 0)
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SITE = process.env.QA_SITE ?? 'pages';
const SITE_URL = process.env.QA_URL ?? (SITE === 'vercel' ? 'https://bbs-chrono.vercel.app/' : 'https://surerjw.github.io/BBS/');
const OUT = process.env.QA_OUT ?? (SITE === 'vercel' ? join('docs', 'data', 'beta-631', 'live', 'vercel') : join('docs', 'data', 'beta-631', 'live'));
const HEADFUL = process.env.QA_HEADFUL === '1';
const SITE_URL_ORIGIN = new globalThis.URL(SITE_URL).origin;

const EXPECT_MIRROR_BYTES = 950482;
const EXPECT_MIRROR_DURATION = 59.35;

const PATCH_ITEMS = [
  '보스 초상화 렌더링을 경량화하여 초기 게임 로딩에 필요한 데이터 용량을 줄였습니다.',
  '전투에 필요한 코드를 추가로 분리하여 필요한 시점에 불러오도록 개선했습니다.',
  '도전 버튼 입력 시 전투 준비를 앞당기는 방식으로 로딩을 개선했습니다.',
  '기존 보스의 외형, 애니메이션, 공격 패턴 및 난이도는 변경되지 않았습니다.',
  '기존 음원과 저장된 최고 기록은 그대로 유지됩니다.',
];

const BOSS_CHUNK_RE = /\/assets\/(BossBattle|GearKnightBattle|VoidBattle|MirrorBattle)-[A-Za-z0-9_-]+\.js/;
const LAZY_CHUNK_RE = /\/assets\/(BossBattle|GearKnightBattle|VoidBattle|MirrorBattle|RotateNotice|achievementTrackers|gearKnightCurve)-[A-Za-z0-9_-]+\.js/;
const INDEX_CHUNK_RE = /\/assets\/index-[A-Za-z0-9_-]+\.js/;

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
};

const browser = await chromium.launch({ headless: !HEADFUL });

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
  const track = { jsRequests: [], bossChunkRequests: [], lazyChunkRequests: [], audioRequests: [] };
  page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith(SITE_URL_ORIGIN)) return;
    const path = url.slice(SITE_URL_ORIGIN.length);
    if (/\.js(\?|$)/.test(path)) track.jsRequests.push(path);
    if (BOSS_CHUNK_RE.test(path)) track.bossChunkRequests.push(path.split('/').pop());
    if (LAZY_CHUNK_RE.test(path)) track.lazyChunkRequests.push(path.split('/').pop());
  });
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    report.consoleErrors.push(m.text());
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
      const entry = {
        at: new Date().toISOString(),
        method: res.request().method(),
        url,
        path: url.replace(SITE_URL_ORIGIN, ''),
        status: res.status(),
        contentLength: headers['content-length'] ? Number(headers['content-length']) : null,
        contentRange: headers['content-range'] ?? null,
        contentType: headers['content-type'] ?? null,
      };
      report.audioRequests.push(entry);
      track.audioRequests.push(entry);
    }
    if (res.status() >= 400 && !url.endsWith('favicon.svg')) {
      report.failedRequests.push(`${res.request().method()} ${url} → ${res.status()}`);
    }
  });
  return { context, page, track };
}

async function shot(page, name) {
  const file = join(OUT, `${name}.png`);
  await page.screenshot({ path: file, fullPage: false });
  report.shots.push({ name, file });
}

async function selectBoss(page, name, difficultyLabel = null) {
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
}

async function leaveWithoutRecord(page) {
  await page.getByRole('button', { name: '타이틀로' }).first().click();
  const armed = page.getByRole('button', { name: '기록 없이 나가기' });
  if (await armed.count()) await armed.first().click();
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(400);
}

const mirrorStartCount = async (page) =>
  page.evaluate((dur) => (window.__qaAudioStarts ?? []).filter((s) => s.duration != null && Math.abs(s.duration - dur) < 0.2).length, EXPECT_MIRROR_DURATION);

function countChunks(list) {
  const counts = {};
  for (const name of list) counts[name] = (counts[name] ?? 0) + 1;
  return counts;
}

try {
  mkdirSync(OUT, { recursive: true });

  // ── 실행 1: 콜드 로딩·버전·패치노트·로스터·초상화 ─────────────────────────
  {
    const { context, page, track } = await newPage({ width: 390, height: 844 });
    const run = { label: 'title-patch-roster-portraits-coldload' };
    const t0 = Date.now();
    const response = await page.goto(SITE_URL, { waitUntil: 'domcontentloaded' });
    report.httpStatus = response?.status() ?? null;
    run.httpStatus = report.httpStatus;
    run.responseHeaders = {
      lastModified: response?.headers()['last-modified'] ?? null,
      contentLength: response?.headers()['content-length'] ?? null,
    };
    await page.locator('span', { hasText: /Beta \d+\.\d+\.\d+/ }).first().waitFor({ state: 'attached', timeout: 30000 });
    const coldMs = Date.now() - t0;
    run.coldCapturedAtMs = coldMs;
    run.coldResources = await page.evaluate(() =>
      performance.getEntriesByType('resource')
        .map((r) => ({
          name: r.name.replace(location.origin, ''),
          initiatorType: r.initiatorType,
          encodedBodySize: r.encodedBodySize,
          decodedBodySize: r.decodedBodySize,
          transferSize: r.transferSize,
          durationMs: Math.round(r.duration),
        }))
        .filter((r) => /\.(js|mp3)(\?|$)/.test(r.name)),
    );
    run.coldBossChunks = run.coldResources.filter((r) => BOSS_CHUNK_RE.test(r.name)).map((r) => r.name);
    run.coldLazyChunks = run.coldResources.filter((r) => LAZY_CHUNK_RE.test(r.name)).map((r) => r.name);
    run.coldMp3 = run.coldResources.filter((r) => /\.mp3/.test(r.name)).map((r) => r.name);
    run.coldIndex = run.coldResources.find((r) => INDEX_CHUNK_RE.test(r.name)) ?? null;

    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 30000 });
    await page.waitForTimeout(700);

    run.versionText = (await page.locator('span', { hasText: /Beta \d+\.\d+\.\d+/ }).last().textContent().catch(() => ''))?.trim() ?? '';
    run.titleHasGlitchText = await page.evaluate(() => /글리치|glitch/i.test(document.body.innerText));
    run.glitchHook = await page.evaluate(() => typeof window.__glitchBattle !== 'undefined');
    run.envNotice = await page.evaluate(() => {
      const m = document.body.innerText.match(/기록을 불러올 수 없습니다[^\n]*/);
      return m ? m[0] : null;
    });
    run.titlePortrait = await page.evaluate(() => {
      const c = document.querySelector('canvas');
      if (!c) return null;
      let nonEmpty = 0;
      try {
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        for (let i = 3; i < d.length; i += 4 * 17) if (d[i] > 0) nonEmpty += 1;
      } catch { /* noop */ }
      const r = c.getBoundingClientRect();
      return { width: c.width, height: c.height, visible: r.width > 0 && r.height > 0, nonEmptySamples: nonEmpty };
    });
    await shot(page, '01-title-beta631');
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(300);
    await shot(page, '01b-title-beta631-version');
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(200);

    // 유휴 사전 로딩(타이틀 조작 가능 후 유휴 → 200ms 디바운스) — 기본 선택 보스 1종만
    await page.waitForTimeout(2600);
    run.afterIdleResources = await page.evaluate(() =>
      performance.getEntriesByType('resource')
        .map((r) => r.name.replace(location.origin, ''))
        .filter((n) => /\.(js|mp3)(\?|$)/.test(n)),
    );
    run.afterIdleBossChunks = run.afterIdleResources.filter((n) => BOSS_CHUNK_RE.test(n));
    run.afterIdleLazyChunks = run.afterIdleResources.filter((n) => LAZY_CHUNK_RE.test(n));
    run.afterIdleMp3 = run.afterIdleResources.filter((n) => /\.mp3/.test(n));
    run.chunkRequestsSoFar = countChunks(track.lazyChunkRequests);
    run.jsRequests = [...track.jsRequests];

    // 라이브 번들 확인
    run.bundle = await page.evaluate(async (items) => {
      const scripts = Array.from(document.querySelectorAll('script[src]')).map((s) => s.getAttribute('src'));
      let text = '';
      for (const src of scripts) {
        try {
          const r = await fetch(src);
          if (r.ok) text += await r.text();
        } catch { /* ignore */ }
      }
      const res = performance.getEntriesByType('resource').map((r) => ({
        name: r.name.replace(location.origin, ''),
        decodedBodySize: r.decodedBodySize,
        encodedBodySize: r.encodedBodySize,
        transferSize: r.transferSize,
      }));
      const idx = res.find((r) => /\/assets\/index-[A-Za-z0-9_-]+\.js$/.test(r.name)) ?? null;
      return {
        scripts,
        indexResource: idx,
        textLength: text.length,
        hasBeta631: text.includes('Beta 6.3.1'),
        hasPatchTitle: text.includes('타이틀 화면 및 전투 로딩 최적화'),
        hasPatchDate: text.includes('2026.12.25'),
        patchItems: items.map((it) => text.includes(it)),
        has30PercentShorten: /30\s*%|30%|단축/.test(text) && /30\s*%/.test(text) && text.includes('단축'),
        hasBestKey: text.includes('clocktower.records.best.v1'),
        hasGlitch: /glitch|글리치/i.test(text),
      };
    }, PATCH_ITEMS);

    await page.getByRole('button', { name: /패치노트/ }).first().click();
    await page.getByText('패치노트').first().waitFor({ timeout: 5000 });
    run.patchVersion = (await page.locator('article span', { hasText: /Beta \d+\.\d+\.\d+/ }).first().textContent().catch(() => ''))?.trim() ?? '';
    run.patchTitle = (await page.locator('article h3').first().textContent().catch(() => ''))?.trim() ?? '';
    run.patchTag = (await page.locator('article').first().locator('span').filter({ hasText: '성능' }).count()) > 0;
    run.patchArticleText = (await page.locator('article').first().innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
    run.patchHasDate = run.patchArticleText.includes('2026.12.25');
    run.patchItems = PATCH_ITEMS.map((it) => run.patchArticleText.includes(it));
    run.patchHasArbitraryNumbers = /30\s*%|단축|배 빨라|배 줄/.test(run.patchArticleText);
    await shot(page, '02-patch-notes-beta631');

    const closeBtn = page.locator('button[aria-label="패치노트 닫기"]').first();
    if ((await closeBtn.count()) && (await closeBtn.isVisible())) await closeBtn.click();
    else await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    run.patchClosed = (await page.locator('[role="dialog"]').count()) === 0;

    await page.getByRole('button', { name: /보스 변경/ }).click();
    await page.getByText('보스 선택').waitFor({ timeout: 10000 });
    await page.waitForTimeout(300);
    run.rosterTexts = await page.evaluate(() =>
      Array.from(document.querySelectorAll('button'))
        .map((b) => (b.textContent ?? '').replace(/\s+/g, ' ').trim())
        .filter((t) => ['크로노', '기어 나이트', '보이드', '미러', '글리치', 'Glitch'].some((n) => t.includes(n))),
    );
    run.rosterHasGlitch = await page.evaluate(() => /글리치|glitch/i.test(document.body.innerText));
    run.rosterBossNames = ['크로노', '기어 나이트', '보이드', '미러'].filter((n) => (run.rosterTexts ?? []).some((t) => t.includes(n)));
    run.rosterCount = (run.rosterBossNames ?? []).length;
    run.rosterPortraits = await page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll('button')).filter((b) => b.querySelector('canvas') && /크로노|기어 나이트|보이드|미러/.test(b.textContent ?? ''));
      return cards.map((b) => {
        const c = b.querySelector('canvas');
        let nonEmpty = 0;
        try {
          const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
          for (let i = 3; i < d.length; i += 4 * 17) if (d[i] > 0) nonEmpty += 1;
        } catch { /* noop */ }
        const r = c.getBoundingClientRect();
        return {
          name: (b.querySelector('h2')?.textContent ?? '').replace(/\s+/g, ' ').trim(),
          width: c.width,
          height: c.height,
          visible: r.width > 0 && r.height > 0,
          nonEmptySamples: nonEmpty,
        };
      });
    });
    await shot(page, '03-boss-roster-beta631');
    report.runs.push(run);
    await context.close();
  }

  // ── 실행 2: 빠른 보스 변경 → 미러 전투·BGM·재입장 → 기존 3보스 진입 ──────
  {
    const { context, page, track } = await newPage({ width: 390, height: 844 });
    const run = { label: 'rapid-switch-mirror-battle-bgm-reentry', entries: [] };
    await page.goto(SITE_URL, { waitUntil: 'domcontentloaded' });
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 30000 });

    // 빠른 보스 변경: 기어 나이트 → 보이드 → 미러 (200ms 디바운스 안에 연속 선택)
    run.rapid = await page.evaluate(async () => {
      const findBtn = (re) => Array.from(document.querySelectorAll('button')).find((b) => re.test(b.textContent ?? ''));
      const t0 = performance.now();
      const steps = [];
      for (const name of ['기어 나이트', '보이드', '미러']) {
        findBtn(/보스 변경/).click();
        await new Promise((r) => setTimeout(r, 0));
        const card = Array.from(document.querySelectorAll('button')).find((b) => (b.textContent ?? '').includes(name));
        card.click();
        await new Promise((r) => setTimeout(r, 0));
        steps.push({ name, atMs: Math.round(performance.now() - t0) });
      }
      return { steps, totalMs: Math.round(performance.now() - t0) };
    });
    run.rapidChunksRightAfter = countChunks(track.bossChunkRequests);
    await page.waitForTimeout(800);
    run.rapidChunksAfterDebounce = countChunks(track.bossChunkRequests);
    run.rapidLazyChunksAfterDebounce = countChunks(track.lazyChunkRequests);

    // 미러 불가능 진입
    await page.locator('button', { hasText: '불가능' }).filter({ has: page.locator('span') }).first().click();
    await page.waitForTimeout(100);
    await page.getByRole('button', { name: /보스전 도전/ }).click();
    await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 12000 });
    await page.getByRole('button', { name: '전투 시작' }).click();
    const entered = await page
      .locator('h1', { hasText: '거울의 수호자 미러' })
      .first()
      .waitFor({ timeout: 15000 })
      .then(() => true)
      .catch(() => false);
    run.mirrorEntered = entered;

    const deadline = Date.now() + 10000;
    while (Date.now() < deadline && !(report.audioRequests.some((a) => a.url.includes('mirror.mp3')) && (await mirrorStartCount(page)) >= 1)) {
      await page.waitForTimeout(100);
    }
    const mirrorReq = report.audioRequests.find((a) => a.url.includes('mirror.mp3')) ?? null;
    const audioCheck = await page.evaluate(async () => {
      const base = location.pathname.startsWith('/BBS') ? '/BBS/audio/mirror.mp3' : '/audio/mirror.mp3';
      const url = location.origin + base;
      try {
        const r = await fetch(url, { cache: 'no-store' });
        const buf = await r.arrayBuffer();
        let duration = null;
        let channels = null;
        let sampleRate = null;
        const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        if (OAC) {
          try {
            const ctx = new OAC(2, 44100, 44100);
            const decoded = await ctx.decodeAudioData(buf.slice(0));
            duration = decoded.duration;
            channels = decoded.numberOfChannels;
            sampleRate = decoded.sampleRate;
          } catch { duration = null; }
        }
        return { url: r.url.replace(location.origin, ''), status: r.status, contentLengthHeader: r.headers.get('content-length'), bytes: buf.byteLength, duration, channels, sampleRate };
      } catch (e) {
        return { url, error: String(e) };
      }
    });
    run.mirrorMp3 = audioCheck;
    const mirrorStartsFirst = await mirrorStartCount(page);
    run.mirrorStartsFirstEntry = mirrorStartsFirst;
    run.audioStartsFirst = await page.evaluate(() => window.__qaAudioStarts ?? []);
    report.mirrorAudio = {
      response: mirrorReq,
      expectedBytes: EXPECT_MIRROR_BYTES,
      expectedDuration: EXPECT_MIRROR_DURATION,
      bytesOk: audioCheck?.bytes === EXPECT_MIRROR_BYTES,
      durationOk: typeof audioCheck?.duration === 'number' && Math.abs(audioCheck.duration - EXPECT_MIRROR_DURATION) < 0.1,
      responseStatusOk: mirrorReq?.status === 200,
      contentLengthOk: mirrorReq?.contentLength === EXPECT_MIRROR_BYTES,
    };

    await page.waitForTimeout(1600);
    run.mirrorClock = await page.evaluate(() => window.__mirrorBattle?.read?.() ?? null);
    run.mirrorCanvas = await page.evaluate(() => {
      const c = document.querySelector('canvas');
      if (!c) return null;
      const r = c.getBoundingClientRect();
      return { width: c.width, height: c.height, visible: r.width > 0 && r.height > 0 };
    });
    await shot(page, '04-mirror-battle-beta631');
    run.entries.push({ boss: '미러(불가능)', entered, dbWrites: report.dbWrites.length });
    run.chunksAfterMirrorEntry = countChunks(track.bossChunkRequests);

    await leaveWithoutRecord(page);
    const onTitle = await page.evaluate(() => ({
      bgm: window.__clockTowerAudio?.bgm?.() ?? null,
      state: window.__clockTowerAudio?.state?.() ?? null,
    }));

    // 재입장
    const startsBeforeReentry = await mirrorStartCount(page);
    const mirrorReqBeforeReentry = report.audioRequests.filter((a) => a.url.includes('mirror.mp3')).length;
    await selectBoss(page, '미러', '불가능');
    await page.getByRole('button', { name: /보스전 도전/ }).click();
    await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 12000 });
    await page.getByRole('button', { name: '전투 시작' }).click();
    const reentered = await page
      .locator('h1', { hasText: '거울의 수호자 미러' })
      .first()
      .waitFor({ timeout: 15000 })
      .then(() => true)
      .catch(() => false);
    const deadline2 = Date.now() + 10000;
    while (Date.now() < deadline2 && (await mirrorStartCount(page)) <= startsBeforeReentry) {
      await page.waitForTimeout(100);
    }
    await page.waitForTimeout(800);
    const reentry = await page.evaluate(() => ({
      bgm: window.__clockTowerAudio?.bgm?.() ?? null,
      state: window.__clockTowerAudio?.state?.() ?? null,
      starts: (window.__qaAudioStarts ?? []).map((s) => s.duration),
      clock: window.__mirrorBattle?.read?.()?.clock ?? null,
    }));
    const mirrorStartsTotal = (reentry.starts ?? []).filter((d) => d != null && Math.abs(d - EXPECT_MIRROR_DURATION) < 0.2).length;
    const reentryMirrorReqs = report.audioRequests.filter((a) => a.url.includes('mirror.mp3')).slice(mirrorReqBeforeReentry);
    run.mirrorReentry = {
      entered: reentered,
      bgmOnTitleBeforeReentry: onTitle.bgm,
      audioStateOnTitleBeforeReentry: onTitle.state,
      startsBeforeReentry,
      startsAfterReentry: mirrorStartsTotal,
      reentryBgmPlayedAgain: mirrorStartsTotal > startsBeforeReentry,
      bgmAfterReentry: reentry.bgm,
      audioStateAfterReentry: reentry.state,
      startedBufferDurations: reentry.starts,
      mirrorClock: reentry.clock,
      mirrorMp3RequestsOnReentry: reentryMirrorReqs.map((a) => ({ status: a.status, contentLength: a.contentLength, contentRange: a.contentRange })),
    };
    await shot(page, '05-mirror-reentry-beta631');
    run.entries.push({ boss: '미러(재입장)', entered: reentered });
    await leaveWithoutRecord(page);

    // 기존 3보스 진입(회귀)
    for (const [name, title] of [
      ['크로노', '시계탑의 관리자 크로노'],
      ['기어 나이트', '기계 탑의 수호자 기어 나이트'],
      ['보이드', '공허의 지배자 보이드'],
    ]) {
      await selectBoss(page, name);
      await page.getByRole('button', { name: /보스전 도전/ }).click();
      await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 12000 });
      await page.getByRole('button', { name: '전투 시작' }).click();
      const ok = await page
        .locator('h1', { hasText: title })
        .first()
        .waitFor({ timeout: 15000 })
        .then(() => true)
        .catch(() => false);
      await page.waitForTimeout(500);
      run.entries.push({ boss: name, entered: ok });
      await leaveWithoutRecord(page);
    }
    await shot(page, '06-back-to-title-beta631');
    run.bossChunkCountsTotal = countChunks(track.bossChunkRequests);
    run.lazyChunkCountsTotal = countChunks(track.lazyChunkRequests);
    run.bossChunkDuplicates = Object.entries(run.bossChunkCountsTotal).filter(([, n]) => n > 1);
    run.audioRequestsAll = track.audioRequests.map((a) => ({ path: a.path, status: a.status, contentLength: a.contentLength }));
    report.runs.push(run);
    await context.close();
  }

  // ── 실행 3: 미러 패턴 연습(되받은 검격 강화형) ────────────────────────────
  {
    const { context, page, track } = await newPage({ width: 390, height: 844 });
    const run = { label: 'mirror-practice' };
    await page.goto(SITE_URL, { waitUntil: 'domcontentloaded' });
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 30000 });
    await page.waitForTimeout(300);

    await page.getByRole('button', { name: /패턴 연습/ }).click();
    await page.locator('button', { hasText: '미러' }).first().click();
    await page.waitForTimeout(200);
    await page.locator('button', { hasText: '되받은 검격' }).first().click();
    await page.waitForTimeout(100);
    await page.getByRole('button', { name: /강화형/ }).first().click();
    await page.waitForTimeout(150);
    const startBtn = page.getByRole('button', { name: '연습 시작' });
    if (await startBtn.count()) await startBtn.first().click();
    await page.getByText(/연습 ·/).first().waitFor({ timeout: 12000 });
    run.practiceEntered = true;
    await page.waitForTimeout(1500);
    run.practiceClock = await page.evaluate(() => window.__mirrorBattle?.read?.() ?? null);
    run.practiceHeader = await page.evaluate(() => (document.body.innerText.match(/연습 ·[^\n]*/) ?? [null])[0]);
    run.bossChunkCounts = countChunks(track.bossChunkRequests);
    await shot(page, '07-mirror-practice-beta631');
    report.runs.push(run);
    await context.close();
  }
} catch (error) {
  report.error = String(error?.stack ?? error);
} finally {
  await browser.close();
  report.finishedAt = new Date().toISOString();
  report.ok = report.consoleErrors.length === 0 && report.failedRequests.length === 0 && report.dbWrites.length === 0 && !report.error;
  writeFileSync(join(OUT, 'result.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify(report, null, 2));
}
