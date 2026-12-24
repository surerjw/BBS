/**
 * Beta 6.3.2 라이브 검증 (GitHub Pages / Vercel, 실제 배포본) — GPT CMD-20261225-003 라이브 스모크 필수 11항목.
 *
 * 실행
 *   QA_SITE=pages  node scripts/beta632LiveQa.mjs   (기본 · https://surerjw.github.io/BBS/)
 *   QA_SITE=vercel node scripts/beta632LiveQa.mjs   (https://bbs-chrono.vercel.app/)
 * 환경: QA_OUT(기본 docs/data/beta-632/live[/vercel]) · QA_URL · QA_RELEASE_TIME(예: "2026.12.25 02:05 KST") · QA_HEADFUL=1
 *
 * 검증 11항목:
 *  1. 타이틀 `Beta 6.3.2` · 패치노트 최상단 Beta 6.3.2 「패치노트 로딩 최적화」 5항·태그 성능·날짜+시각 KST(`YYYY.MM.DD HH:MM KST`, #8259) · 기존 Beta 6.3.1 이하 32개 유지(총 33개, 6.3.1 날짜 소급 없음)
 *  2. 패치노트 미열기 상태에서 PatchNotesModal 청크 요청 0건
 *  3. 최초 열기 정상 로드(청크 1회, 로딩→본문) · 4. 닫기·재열기 중복 청크 요청 0건
 *  5. 기존 패치노트 32개 + 신규 1개 = 33개 항목 유지
 *  6. 기존 4보스 로스터 및 전투 진입 정상 · 7. 기존 초상화 정상 · 8. 미러 BGM 재입장 정상
 *  9. 콘솔 오류·실패 요청 0건 · 10. 운영 DB 쓰기 0건 · 11. Glitch 미포함
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SITE = process.env.QA_SITE ?? 'pages';
const SITE_URL = process.env.QA_URL ?? (SITE === 'vercel' ? 'https://bbs-chrono.vercel.app/' : 'https://surerjw.github.io/BBS/');
const OUT = process.env.QA_OUT ?? (SITE === 'vercel' ? join('docs', 'data', 'beta-632', 'live', 'vercel') : join('docs', 'data', 'beta-632', 'live'));
const HEADFUL = process.env.QA_HEADFUL === '1';
const SITE_URL_ORIGIN = new globalThis.URL(SITE_URL).origin;

const EXPECT_MIRROR_BYTES = 950482;
const EXPECT_MIRROR_DURATION = 59.35;

const PATCH_ITEMS = [
  '패치노트 화면을 필요할 때만 불러오도록 로딩 구조를 개선했습니다.',
  '초기 게임 실행에 필요한 데이터 용량을 줄였습니다.',
  '패치노트를 처음 열 때 로딩 표시가 나타나며, 불러오지 못하면 다시 시도하거나 페이지를 새로고침할 수 있습니다.',
  '기존 보스의 공격 패턴, 난이도 및 기록 저장 방식은 변경되지 않았습니다.',
  '기존 음원과 저장된 최고 기록은 그대로 유지됩니다.',
];
const EXPECT_PATCH_VERSION = 'Beta 6.3.2';
const EXPECT_PATCH_TITLE = '패치노트 로딩 최적화';
const EXPECT_RELEASE_TIME = process.env.QA_RELEASE_TIME ?? null;
const PATCH_DATE_RE = /^2026\.12\.25 \d{2}:\d{2} KST$/;
const PATCH_CHUNK_RE = /\/assets\/PatchNotesModal-[A-Za-z0-9_-]+\.js/;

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
  const track = { jsRequests: [], bossChunkRequests: [], lazyChunkRequests: [], patchChunkRequests: [], audioRequests: [] };
  page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith(SITE_URL_ORIGIN)) return;
    const path = url.slice(SITE_URL_ORIGIN.length);
    if (/\.js(\?|$)/.test(path)) track.jsRequests.push(path);
    if (BOSS_CHUNK_RE.test(path)) track.bossChunkRequests.push(path.split('/').pop());
    if (LAZY_CHUNK_RE.test(path)) track.lazyChunkRequests.push(path.split('/').pop());
    if (PATCH_CHUNK_RE.test(path)) track.patchChunkRequests.push(path);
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
    await shot(page, '01-title-beta632');
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(300);
    await shot(page, '01b-title-beta632-version');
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
    // 패치노트 미열기 상태(콜드+유휴 후)에서 PatchNotesModal 청크 요청 0
    run.patchChunkRequestsBeforeOpen = [...track.patchChunkRequests];
    run.patchChunkResourceBeforeOpen = run.afterIdleResources.filter((n) => PATCH_CHUNK_RE.test(n));

    // 라이브 번들 확인 (index: 버전 표기, 패치노트 청크: 신규 항목 본문)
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
        hasBeta632: text.includes('Beta 6.3.2'),
        hasPatchTitleInIndex: text.includes('패치노트 로딩 최적화'),
        hasPatchItemsInIndex: items.map((it) => text.includes(it)),
        hasBestKey: text.includes('clocktower.records.best.v1'),
        hasGlitch: /glitch|글리치/i.test(text),
      };
    }, PATCH_ITEMS);

    await page.getByRole('button', { name: /패치노트/ }).first().click();
    await page.waitForFunction(() => {
      const d = document.querySelector('[role="dialog"]');
      return d && d.querySelector('#patch-notes-title') && (d.innerText || '').includes('업데이트 소식');
    }, null, { timeout: 15000 });
    run.patchChunkRequestsAfterOpen = track.patchChunkRequests.length;
    run.patchChunkPathsAfterOpen = [...track.patchChunkRequests];
    const articles = await page.evaluate(() => [...document.querySelectorAll('[role="dialog"] article')].map((a) => ({
      version: a.querySelector('span')?.textContent?.trim() ?? null,
      title: a.querySelector('h3')?.textContent?.trim() ?? null,
      date: [...a.querySelectorAll('p')].map((p) => (p.textContent ?? '').trim()).find((t) => /^2026\./.test(t)) ?? (a.querySelector('p')?.textContent?.trim() ?? null),
      text: (a.innerText || '').replace(/\s+/g, ' ').trim(),
    })));
    run.patchArticleCount = articles.length;
    run.patchVersion = articles[0]?.version ?? '';
    run.patchTitle = articles[0]?.title ?? '';
    run.patchDateText = articles[0]?.date ?? '';
    run.patchHasKstTime = PATCH_DATE_RE.test(run.patchDateText) && (!EXPECT_RELEASE_TIME || run.patchDateText === EXPECT_RELEASE_TIME);
    run.patchTag = (await page.locator('article').first().locator('span').filter({ hasText: '성능' }).count()) > 0;
    run.patchArticleText = articles[0]?.text ?? '';
    run.patchItems = PATCH_ITEMS.map((it) => run.patchArticleText.includes(it));
    run.patchHasArbitraryNumbers = /30\s*%|단축|배 빨라|배 줄/.test(run.patchArticleText);
    run.patchVersionList = articles.map((a) => a.version);
    run.patchPrevEntry = articles[1] ? { version: articles[1].version, date: articles[1].date, title: articles[1].title } : null;
    run.patchPrevNoRetroactiveTime = run.patchPrevEntry?.version === 'Beta 6.3.1' && run.patchPrevEntry?.date === '2026.12.25';
    run.patchLastEntry = articles[articles.length - 1] ? { version: articles[articles.length - 1].version, date: articles[articles.length - 1].date } : null;
    run.patchVersionSet = articles.some((a) => a.version === 'Beta 6.3.2') && articles.some((a) => a.version === 'Beta 6.3.1') && articles.some((a) => a.version === 'Beta 3.11.1');
    await shot(page, '02-patch-notes-beta632');

    const closeBtn = page.locator('button[aria-label="패치노트 닫기"]').first();
    if ((await closeBtn.count()) && (await closeBtn.isVisible())) await closeBtn.click();
    else await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    run.patchClosed = (await page.locator('[role="dialog"]').count()) === 0;

    // 닫기 후 재열기 — 캐시(청크 추가 요청 0)
    await page.getByRole('button', { name: /패치노트/ }).first().click();
    await page.waitForFunction(() => {
      const d = document.querySelector('[role="dialog"]');
      return d && d.querySelector('#patch-notes-title') && (d.innerText || '').includes('업데이트 소식');
    }, null, { timeout: 15000 });
    run.patchChunkRequestsAfterReopen = track.patchChunkRequests.length;
    run.patchReopened = (await page.locator('[role="dialog"] article').count()) === run.patchArticleCount;
    await shot(page, '02b-patch-notes-reopen-beta632');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    run.patchReopenClosed = (await page.locator('[role="dialog"]').count()) === 0;
    // 청크 본문(항목·타이틀·글리치 0) — 재열기 요청 수 기록 뒤에 fetch해 요청 카운트를 오염시키지 않는다.
    run.patchChunkText = await page.evaluate(async () => {
      const entry = performance.getEntriesByType('resource').find((r) => /\/assets\/PatchNotesModal-[A-Za-z0-9_-]+\.js/.test(r.name));
      if (!entry) return null;
      try {
        const r = await fetch(entry.name);
        const t = await r.text();
        return { url: entry.name.replace(location.origin, ''), bytes: t.length, hasTitle: t.includes('패치노트 로딩 최적화'), hasGlitch: /glitch|글리치/i.test(t) };
      } catch (e) { return { error: String(e) }; }
    });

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
    await shot(page, '03-boss-roster-beta632');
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
    await shot(page, '04-mirror-battle-beta632');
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
    await shot(page, '05-mirror-reentry-beta632');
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
    await shot(page, '06-back-to-title-beta632');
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
    await shot(page, '07-mirror-practice-beta632');
    report.runs.push(run);
    await context.close();
  }
} catch (error) {
  report.error = String(error?.stack ?? error);
} finally {
  await browser.close();
  report.finishedAt = new Date().toISOString();
  const r1 = report.runs[0] ?? {};
  const r2 = report.runs[1] ?? {};
  const r3 = report.runs[2] ?? {};
  const checks = {
    version632: r1.versionText === 'Beta 6.3.2',
    patchTop632: r1.patchVersion === 'Beta 6.3.2' && r1.patchTitle === '패치노트 로딩 최적화' && r1.patchTag === true,
    patchKstTime: r1.patchHasKstTime === true,
    patchItems5: Array.isArray(r1.patchItems) && r1.patchItems.length === 5 && r1.patchItems.every(Boolean),
    patchNoArbitraryNumbers: r1.patchHasArbitraryNumbers === false,
    patch33Entries: r1.patchArticleCount === 33 && r1.patchVersionSet === true,
    prevNoRetroactiveTime: r1.patchPrevNoRetroactiveTime === true,
    chunkBeforeOpen0: (r1.patchChunkRequestsBeforeOpen ?? []).length === 0 && (r1.patchChunkResourceBeforeOpen ?? []).length === 0,
    chunkFirstOpen1: r1.patchChunkRequestsAfterOpen === 1,
    chunkReopenNoDup: r1.patchChunkRequestsAfterReopen === 1,
    closeReopenOk: r1.patchReopened === true && r1.patchClosed === true && r1.patchReopenClosed === true,
    roster4NoGlitch: r1.rosterCount === 4 && r1.rosterHasGlitch === false,
    portraitsOk: Array.isArray(r1.rosterPortraits) && r1.rosterPortraits.length === 4 && r1.rosterPortraits.every((p) => p.visible && p.nonEmptySamples > 0) && Boolean(r1.titlePortrait?.visible) && (r1.titlePortrait?.nonEmptySamples ?? 0) > 0,
    mirrorBgmReentryOk: r2.mirrorReentry?.entered === true && r2.mirrorReentry?.reentryBgmPlayedAgain === true && report.mirrorAudio?.bytesOk === true && report.mirrorAudio?.durationOk === true && report.mirrorAudio?.responseStatusOk === true,
    bossEntriesOk: Array.isArray(r2.entries) && r2.entries.length >= 5 && r2.entries.every((e) => e.entered === true),
    mirrorPracticeOk: r3.practiceEntered === true,
    noConsoleErrors: report.consoleErrors.length === 0,
    noFailedRequests: report.failedRequests.length === 0,
    dbWrites0: report.dbWrites.length === 0,
    glitch0: r1.titleHasGlitchText === false && r1.glitchHook === false && r1.rosterHasGlitch === false && r1.bundle?.hasGlitch === false && r1.bundle?.hasBeta632 === true && r1.patchChunkText?.hasGlitch === false,
  };
  report.checks = checks;
  report.ok = Object.values(checks).every(Boolean) && !report.error;
  writeFileSync(join(OUT, 'result.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify({ ok: report.ok, checks, error: report.error ?? null, site: report.site, httpStatus: report.httpStatus }, null, 2));
}
