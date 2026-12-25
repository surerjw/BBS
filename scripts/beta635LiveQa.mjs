/**
 * Beta 6.3.5 라이브 검증 (GitHub Pages / Vercel, 실제 배포본) — GPT CMD-20261225-011 P2 라이브 스모크 12항목(+기어 패턴 연습).
 *
 * 실행
 *   QA_SITE=pages  node scripts/beta635LiveQa.mjs   (기본 · https://surerjw.github.io/BBS/)
 *   QA_SITE=vercel node scripts/beta635LiveQa.mjs   (https://bbs-chrono.vercel.app/)
 * 환경: QA_OUT(기본 docs/data/beta-635/live[/vercel]) · QA_URL · QA_RELEASE_TIME(기본 "2026.12.25 09:25 KST") · QA_HEADFUL=1
 *
 * 검증 항목:
 *  1. 타이틀 `Beta 6.3.5` · 패치노트 최상단 Beta 6.3.5 「기어 나이트 렌더링 최적화 2차」 승인 5항·태그 성능·KST 시각(`YYYY.MM.DD HH:MM KST`)
 *     · 기존 35개 유지(총 36개) · Beta 6.3.4(07:49 KST)·Beta 6.3.3(06:19 KST) 소급 없음
 *  2. 패치노트 미열기 상태에서 PatchNotesModal 청크 요청 0건 → 최초 열기 1회 · 닫기·재열기 중복 0 (동적 로딩 유지)
 *  3. 4보스 로스터·초상화 정상 · Glitch 미포함
 *  4. 기어 나이트 전투(불가능) 진입·진행(tick 증가) · 아레나 배경 눈금·테두리·모서리 장식·프레임 변화
 *  5. 기어 나이트 재입장: 캐시 canvas(비표시 getContext) 추가 생성 0 · 첫 진입 +1 · 전투 캔버스 480×480
 *  6. 모바일 390×844: 가로 넘침 0(scrollWidth ≤ innerWidth) · 전투 캔버스 온전히 표시(배경 잘림 없음)
 *  7. 기존 3보스(크로노·보이드·미러) 진입·진행 · 아레나 캐시 공유(추가 생성 0)
 *  8. 설정 모달 열기·닫기 정상 · 최고 기록 localStorage 복원 표시(0:42) · 기록 키 읽기 오류 0
 *  9. BGM 5트랙(chrono·gearknight·mirror·title·void) 크기 유지 · 미러 950,482 B · 길이 59.35초 · 보스별 BGM 요청
 * 10. 콘솔 오류·페이지 오류 0 · 실패 요청 0 · 운영 DB 쓰기 0(읽기 GET만) · Glitch 0
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SITE = process.env.QA_SITE ?? 'pages';
const SITE_URL = process.env.QA_URL ?? (SITE === 'vercel' ? 'https://bbs-chrono.vercel.app/' : 'https://surerjw.github.io/BBS/');
const OUT = process.env.QA_OUT ?? (SITE === 'vercel' ? join('docs', 'data', 'beta-635', 'live', 'vercel') : join('docs', 'data', 'beta-635', 'live'));
const HEADFUL = process.env.QA_HEADFUL === '1';
const SITE_URL_ORIGIN = new globalThis.URL(SITE_URL).origin;

const EXPECT_RELEASE_TIME = process.env.QA_RELEASE_TIME ?? '2026.12.25 09:25 KST';
const PATCH_DATE_RE = /^2026\.12\.25 \d{2}:\d{2} KST$/;
const EXPECT_PATCH_VERSION = 'Beta 6.3.5';
const EXPECT_PATCH_TITLE = '기어 나이트 렌더링 최적화 2차';
const PATCH_ITEMS = [
  '던져지는 기어의 톱니와 금속 몸통, 내부 장식 등을 미리 그려 둔 이미지로 재사용하여, 기어가 많아질 때의 캔버스 렌더링 부담을 줄였습니다.',
  '회전기어를 그릴 때 동일한 그라디언트를 반복 생성하지 않고 재사용하도록 개선했습니다.',
  '저사양 및 모바일 환경에서의 기어 나이트 전투 프레임 안정성을 높이기 위해 렌더링 부담을 줄였습니다.',
  '기어 나이트의 공격 패턴, 난이도, 판정, 안전 통로, 검격 예고선 및 기록 저장 방식은 변경되지 않았습니다.',
  '기존 기어의 회전·잔상·복귀 신호와 보스 연출을 유지했습니다. 이미지 렌더링 방식 변경에 따라 일부 기어 윤곽에 미세한 표현 차이가 있을 수 있으며, 기존 타이틀 초상과 음원, 저장된 최고 기록은 그대로 유지됩니다.',
];
const EXPECT_AUDIO = {
  'chrono.mp3': 1393101,
  'gearknight.mp3': 1393101,
  'mirror.mp3': 950482,
  'title.mp3': 1393101,
  'void.mp3': 2148765,
};
const EXPECT_MIRROR_DURATION = 59.35;
const PATCH_CHUNK_RE = /\/assets\/PatchNotesModal-[A-Za-z0-9_-]+\.js/;
const BOSS_CHUNK_RE = /\/assets\/(BossBattle|GearKnightBattle|VoidBattle|MirrorBattle)-[A-Za-z0-9_-]+\.js/;
const LAZY_CHUNK_RE = /\/assets\/(BossBattle|GearKnightBattle|VoidBattle|MirrorBattle|RotateNotice|achievementTrackers|gearKnightCurve)-[A-Za-z0-9_-]+\.js/;
const INDEX_CHUNK_RE = /\/assets\/index-[A-Za-z0-9_-]+\.js/;

const report = {
  site: SITE,
  releaseTimeExpected: EXPECT_RELEASE_TIME,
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

function INIT() {
  const qa = (window.__qa = { canvasCreates: 0, detachedGetCtx: 0, connectedGetCtx: 0 });
  const nativeCreate = document.createElement.bind(document);
  document.createElement = function (tag, ...rest) {
    if (String(tag).toLowerCase() === 'canvas') qa.canvasCreates += 1;
    return nativeCreate(tag, ...rest);
  };
  const nativeGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    if (type === '2d') {
      if (this.isConnected) qa.connectedGetCtx += 1;
      else qa.detachedGetCtx += 1;
    }
    return nativeGetContext.call(this, type, ...rest);
  };
  const classify = (c) => {
    if (!c || typeof c !== 'object') return null;
    if (Array.isArray(c.bullets) && c.boss && c.player && typeof c.tick === 'number' && Array.isArray(c.particles) && 'rampageActive' in c && !c.engine && !c.gk) return { boss: 'chrono', tick: c.tick, overlay: c.overlay };
    if (c.gk && c.player && Array.isArray(c.particles) && 'enhancedSlash' in c) return { boss: 'gearknight', tick: c.tick, overlay: c.overlay };
    if (c.engine && c.player && Array.isArray(c.patterns)) return { boss: 'void', tick: c.tick, overlay: c.overlay };
    if (c.program && typeof c.clock === 'number' && Array.isArray(c.particles) && !c.boss && !c.engine && !c.gk) return { boss: 'mirror', tick: c.tick, overlay: c.overlay };
    return null;
  };
  window.__qaState = () => {
    const canvas = [...document.querySelectorAll('canvas')].find((c) => c.width === 480 && c.height === 480);
    if (!canvas) return null;
    const fk = Object.keys(canvas).find((k) => k.startsWith('__reactFiber$'));
    if (!fk) return null;
    let root = canvas[fk];
    while (root.return) root = root.return;
    const stack = [root];
    let guard = 0;
    while (stack.length && guard < 4000) {
      guard += 1;
      const f = stack.pop();
      if (!f) continue;
      let hook = f.memoizedState;
      let hidx = 0;
      while (hook && hidx < 200) {
        const ms = hook.memoizedState;
        if (ms && typeof ms === 'object' && ms.current && typeof ms.current === 'object') {
          const st = classify(ms.current);
          if (st) {
            const c = canvas.getBoundingClientRect();
            return { ...st, canvases: [...document.querySelectorAll('canvas')].map((x) => ({ w: x.width, h: x.height })), canvasRect: { x: Math.round(c.x), y: Math.round(c.y), w: Math.round(c.width), h: Math.round(c.height) } };
          }
        }
        hook = hook.next; hidx += 1;
      }
      if (f.child) stack.push(f.child);
      if (f.sibling) stack.push(f.sibling);
    }
    return null;
  };
  window.__qaArena = () => {
    const c = [...document.querySelectorAll('canvas')].find((x) => x.width === 480 && x.height === 480);
    if (!c) return null;
    const ctx = c.getContext('2d');
    const d = ctx.getImageData(0, 0, 480, 480).data;
    const at = (x, y) => { const k = (y * 480 + x) * 4; return [d[k], d[k + 1], d[k + 2], d[k + 3]]; };
    let ringTotal = 0; let ringGold = 0; let goldBright = 0; let nonTransparent = 0;
    for (let y = 60; y < 420; y += 1) for (let x = 60; x < 420; x += 1) {
      const r = Math.hypot(x - 240, y - 240);
      if (r >= 158 && r <= 176) {
        ringTotal += 1;
        const k = (y * 480 + x) * 4;
        if (d[k] > 55 && d[k + 1] > 35 && d[k + 2] < 120) ringGold += 1;
      }
    }
    for (let i = 0; i < d.length; i += 4 * 11) if (d[i + 3] > 0) nonTransparent += 1;
    const isGold = (p) => p[0] > 70 && p[1] > 50 && p[0] > p[2];
    return {
      nonTransparent,
      bgCorner: at(20, 20),
      borderTop: at(240, 1), borderTop2: at(240, 2), borderLeft: at(1, 240), borderBottom: at(240, 478), borderRight: at(478, 240),
      borderInner: at(240, 8),
      cornerDecoTopLeft: at(3, 12), cornerDecoTopLeft2: at(12, 3), cornerDecoBottomRight: at(477, 468),
      borderGold: isGold(at(240, 1)) || isGold(at(240, 2)) || isGold(at(240, 478)) || isGold(at(1, 240)) || isGold(at(478, 240)),
      ringGold, ringTotal, ringRatio: Math.round((ringGold / ringTotal) * 1000) / 1000,
      center: at(240, 240),
      dataUrl: c.toDataURL('image/png'),
    };
  };
}

const browser = await chromium.launch({ headless: !HEADFUL, args: ['--autoplay-policy=no-user-gesture-required'] });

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
  await context.addInitScript(INIT);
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
  page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => report.consoleErrors.push(String(e).slice(0, 300)));
  page.on('requestfailed', (req) => { report.failedRequests.push(`${req.method()} ${req.url()} · ${req.failure()?.errorText ?? ''}`); });
  page.on('response', (res) => {
    const url = res.url();
    if (url.includes('/rest/v1/')) {
      const method = res.request().method();
      if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) report.dbWrites.push(`${method} ${url} → ${res.status()}`);
      else if (method === 'GET') report.dbGets += 1;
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
      };
      report.audioRequests.push(entry);
      track.audioRequests.push(entry);
    }
    if (res.status() >= 400 && !url.endsWith('favicon.svg')) report.failedRequests.push(`${res.request().method()} ${url} → ${res.status()}`);
  });
  return { context, page, track };
}

async function shot(page, name) {
  const file = join(OUT, `${name}.png`);
  await page.screenshot({ path: file, fullPage: false });
  report.shots.push({ name, file });
  return file;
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

async function enterBattle(page) {
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 15000 });
  await page.waitForTimeout(80);
  await page.getByRole('button', { name: '전투 시작' }).click();
  await page.waitForTimeout(900);
}

async function leaveWithoutRecord(page) {
  await page.getByRole('button', { name: '타이틀로' }).first().click();
  const armed = page.getByRole('button', { name: '기록 없이 나가기' });
  if (await armed.count()) await armed.first().click();
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(400);
}

const qa = (page) => page.evaluate(() => ({ ...window.__qa }));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha16 = async (s) => {
  const { createHash } = await import('node:crypto');
  return s ? createHash('sha256').update(s).digest('hex').slice(0, 16) : null;
};

async function patchDialogReady(page) {
  await page.waitForFunction(() => {
    const d = document.querySelector('[role="dialog"]');
    return d && d.querySelector('#patch-notes-title') && (d.innerText || '').includes('업데이트 소식');
  }, null, { timeout: 15000 });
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
    run.coldCapturedAtMs = Date.now() - t0;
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
    await sleep(700);

    run.versionText = (await page.locator('span', { hasText: /Beta \d+\.\d+\.\d+/ }).last().textContent().catch(() => ''))?.trim() ?? '';
    run.titleHasGlitchText = await page.evaluate(() => /글리치|glitch/i.test(document.body.innerText));
    run.glitchHook = await page.evaluate(() => typeof window.__glitchBattle !== 'undefined');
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
    const titleShotFile = await shot(page, '01-title-beta635');
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await sleep(300);
    await shot(page, '01b-title-beta635-version');
    await page.evaluate(() => window.scrollTo(0, 0));
    await sleep(200);
    const { createHash } = await import('node:crypto');
    run.titleShotSha = undefined;
    void titleShotFile; void createHash;

    await sleep(2600);
    run.afterIdleResources = await page.evaluate(() =>
      performance.getEntriesByType('resource').map((r) => r.name.replace(location.origin, '')).filter((n) => /\.(js|mp3)(\?|$)/.test(n)),
    );
    run.patchChunkRequestsBeforeOpen = [...track.patchChunkRequests];
    run.patchChunkResourceBeforeOpen = run.afterIdleResources.filter((n) => PATCH_CHUNK_RE.test(n));

    run.bundle = await page.evaluate(async (items) => {
      const scripts = Array.from(document.querySelectorAll('script[src]')).map((s) => s.getAttribute('src'));
      let text = '';
      for (const src of scripts) {
        try {
          const r = await fetch(src);
          if (r.ok) text += await r.text();
        } catch { /* ignore */ }
      }
      const res = performance.getEntriesByType('resource').map((r) => ({ name: r.name.replace(location.origin, ''), decodedBodySize: r.decodedBodySize, transferSize: r.transferSize }));
      const idx = res.find((r) => /\/assets\/index-[A-Za-z0-9_-]+\.js$/.test(r.name)) ?? null;
      return {
        scripts,
        indexResource: idx,
        textLength: text.length,
        hasBeta635: text.includes('Beta 6.3.5'),
        hasBestKey: text.includes('clocktower.records.best.v1'),
        hasGlitch: /glitch|글리치/i.test(text),
      };
    }, PATCH_ITEMS);

    await page.getByRole('button', { name: /패치노트/ }).first().click();
    await patchDialogReady(page);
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
    run.patchHasKstTime = PATCH_DATE_RE.test(run.patchDateText) && run.patchDateText === EXPECT_RELEASE_TIME;
    run.patchTag = (await page.locator('article').first().locator('span').filter({ hasText: '성능' }).count()) > 0;
    run.patchArticleText = articles[0]?.text ?? '';
    run.patchItems = PATCH_ITEMS.map((it) => run.patchArticleText.includes(it));
    run.patchHasArbitraryNumbers = /\d+\s*%|단축|배 빨라|배 줄/.test(run.patchArticleText);
    run.patchVersionList = articles.map((a) => a.version);
    run.patchPrevEntry = articles[1] ? { version: articles[1].version, date: articles[1].date, title: articles[1].title } : null;
    run.patchPrevNoRetroactive = articles[1]?.version === 'Beta 6.3.4' && articles[1]?.date === '2026.12.25 07:49 KST' && articles[1]?.title === '기어 나이트 전투 배경 렌더링 최적화' && articles[2]?.version === 'Beta 6.3.3' && articles[2]?.date === '2026.12.25 06:19 KST';
    run.patchLastEntry = articles[articles.length - 1] ? { version: articles[articles.length - 1].version, date: articles[articles.length - 1].date } : null;
    run.patchPrevCount = articles.length - 1;
    await shot(page, '02-patch-notes-beta635');

    const closeBtn = page.locator('button[aria-label="패치노트 닫기"]').first();
    if ((await closeBtn.count()) && (await closeBtn.isVisible())) await closeBtn.click();
    else await page.keyboard.press('Escape');
    await sleep(300);
    run.patchClosed = (await page.locator('[role="dialog"]').count()) === 0;

    await page.getByRole('button', { name: /패치노트/ }).first().click();
    await patchDialogReady(page);
    run.patchChunkRequestsAfterReopen = track.patchChunkRequests.length;
    run.patchReopened = (await page.locator('[role="dialog"] article').count()) === run.patchArticleCount;
    await shot(page, '02b-patch-notes-reopen-beta635');
    await page.keyboard.press('Escape');
    await sleep(300);
    run.patchReopenClosed = (await page.locator('[role="dialog"]').count()) === 0;
    run.patchChunkText = await page.evaluate(async () => {
      const entry = performance.getEntriesByType('resource').find((r) => /\/assets\/PatchNotesModal-[A-Za-z0-9_-]+\.js/.test(r.name));
      if (!entry) return null;
      try {
        const r = await fetch(entry.name);
        const t = await r.text();
        return { url: entry.name.replace(location.origin, ''), bytes: t.length, hasVersion: t.includes('Beta 6.3.5'), hasTitle: t.includes('기어 나이트 렌더링 최적화 2차'), hasDate: t.includes('2026.12.25 09:25 KST'), hasGlitch: /glitch|글리치/i.test(t) };
      } catch (e) { return { error: String(e) }; }
    });

    await page.getByRole('button', { name: /보스 변경/ }).click();
    await page.getByText('보스 선택').waitFor({ timeout: 10000 });
    await sleep(300);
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
        return { name: (b.querySelector('h2')?.textContent ?? '').replace(/\s+/g, ' ').trim(), width: c.width, height: c.height, visible: r.width > 0 && r.height > 0, nonEmptySamples: nonEmpty };
      });
    });
    await shot(page, '03-boss-roster-beta635');
    report.runs.push(run);
    await context.close();
  }

  // ── 실행 2: 크로노 전투·배경·재입장 캐시·모바일 화면·기존 3보스 ─────────
  {
    const { context, page, track } = await newPage({ width: 390, height: 844 });
    const run = { label: 'gearknight-battle-arena-reentry-mobile-bosses', entries: [] };
    await page.goto(SITE_URL, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 30000 });
    await sleep(200);

    // 기어 나이트 불가능 1차 진입(아레나 캐시 생성)
    await selectBoss(page, '기어 나이트', '불가능');
    const q0 = await qa(page);
    await enterBattle(page);
    const stA = await page.evaluate(() => window.__qaState());
    const arenaA = await page.evaluate(() => window.__qaArena());
    const shaA = await sha16(arenaA?.dataUrl ?? null);
    await sleep(500);
    const stB = await page.evaluate(() => window.__qaState());
    const arenaB = await page.evaluate(() => window.__qaArena());
    const shaB = await sha16(arenaB?.dataUrl ?? null);
    const q1 = await qa(page);
    const mobile = await page.evaluate(() => ({ innerWidth: window.innerWidth, innerHeight: window.innerHeight, scrollWidth: document.documentElement.scrollWidth, scrollHeight: document.documentElement.scrollHeight }));
    run.gearknight = {
      stateA: stA, stateB: stB,
      tickAdvanced: !!stA && !!stB && stB.tick > stA.tick,
      canvas480: !!stA && stA.canvases?.some((c) => c.w === 480 && c.h === 480),
      canvasRect: stA?.canvasRect ?? null,
      arenaA: arenaA ? { ...arenaA, dataUrl: undefined } : null,
      frameChanged: shaA !== shaB,
      shaA, shaB,
      canvasCreateDeltaFirst: q1.canvasCreates - q0.canvasCreates,
      detachedGetCtxDeltaFirst: q1.detachedGetCtx - q0.detachedGetCtx,
      mobile,
      mobileNoOverflow: mobile.scrollWidth <= mobile.innerWidth,
      canvasInViewport: !!stA?.canvasRect && stA.canvasRect.x >= 0 && stA.canvasRect.y >= 0 && stA.canvasRect.x + stA.canvasRect.w <= mobile.innerWidth && stA.canvasRect.y + stA.canvasRect.h <= mobile.innerHeight,
      canvasSquare: !!stA?.canvasRect && Math.abs(stA.canvasRect.w - stA.canvasRect.h) <= 1,
    };
    await shot(page, '04-gearknight-battle-beta635');
    run.entries.push({ boss: '기어 나이트(불가능)', tick: stB?.tick ?? null });
    await leaveWithoutRecord(page);

    // 기어 나이트 재입장 — 캐시 추가 생성 0
    const q2 = await qa(page);
    await selectBoss(page, '기어 나이트', '불가능');
    await enterBattle(page);
    const stC = await page.evaluate(() => window.__qaState());
    const arenaC = await page.evaluate(() => window.__qaArena());
    const q3 = await qa(page);
    const reentryMobile = await page.evaluate(() => ({ innerWidth: window.innerWidth, scrollWidth: document.documentElement.scrollWidth }));
    run.gearknightReentry = {
      tick: stC?.tick ?? null,
      canvasCreateDelta: q3.canvasCreates - q2.canvasCreates,
      detachedGetCtxDelta: q3.detachedGetCtx - q2.detachedGetCtx,
      arena: arenaC ? { borderGold: arenaC.borderGold, ringGold: arenaC.ringGold, ringTotal: arenaC.ringTotal, nonTransparent: arenaC.nonTransparent } : null,
      mobileNoOverflow: reentryMobile.scrollWidth <= reentryMobile.innerWidth,
    };
    await shot(page, '05-gearknight-reentry-beta635');
    run.entries.push({ boss: '기어 나이트(재입장)', tick: stC?.tick ?? null });
    await leaveWithoutRecord(page);

    // 기존 3보스 진입·진행(아레나 캐시는 기어 나이트가 만든 1개를 그대로 공유 → 크로노 포함 캐시 추가 생성 0)
    const three = [
      ['크로노', '크로노', 'chrono', '06-chrono-beta635'],
      ['보이드', '공허의 지배자 보이드', 'void', '07-void-beta635'],
      ['미러', '거울의 수호자 미러', 'mirror', '08-mirror-beta635'],
    ];
    for (const [name, title, id, shotName] of three) {
      await selectBoss(page, name);
      const qa0 = await qa(page);
      await enterBattle(page);
      const sA = await page.evaluate(() => window.__qaState());
      const mirrorClockA = await page.evaluate(() => window.__mirrorBattle?.read?.()?.clock ?? null);
      await sleep(400);
      const sB = await page.evaluate(() => window.__qaState());
      const mirrorClockB = await page.evaluate(() => window.__mirrorBattle?.read?.()?.clock ?? null);
      const qa1 = await qa(page);
      const progressed = id === 'mirror' ? (mirrorClockB != null && mirrorClockA != null && mirrorClockB > mirrorClockA) : (!!sA && !!sB && sB.tick > sA.tick);
      run.entries.push({ boss: name, id, tick: sB?.tick ?? null, mirrorClock: mirrorClockB, progressed, canvasCreateDelta: qa1.canvasCreates - qa0.canvasCreates, detachedGetCtxDelta: qa1.detachedGetCtx - qa0.detachedGetCtx, canvas480: sB?.canvases?.some((c) => c.w === 480 && c.h === 480) ?? false });
      await shot(page, shotName);
      await leaveWithoutRecord(page);
    }
    await shot(page, '09-back-to-title-beta635');
    run.bossChunkCountsTotal = track.bossChunkRequests.reduce((acc, n) => { acc[n] = (acc[n] ?? 0) + 1; return acc; }, {});
    run.audioPathsAll = track.audioRequests.map((a) => ({ path: a.path, status: a.status, contentLength: a.contentLength }));
    report.runs.push(run);
    await context.close();
  }

  // ── 실행 3: 설정·기록 복원·미러 BGM·5트랙 크기 ───────────────────────────
  {
    const { context, page, track } = await newPage({ width: 390, height: 844 });
    const run = { label: 'settings-records-mirror-bgm-tracks' };
    await page.goto(SITE_URL, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 30000 });
    await sleep(250);

    // 설정 모달
    await page.getByRole('button', { name: '설정 열기' }).first().click();
    await page.waitForFunction(() => {
      const d = document.querySelector('dialog[open]');
      return d && d.querySelector('#settings-title') && (d.innerText || '').includes('SETTINGS');
    }, null, { timeout: 10000 });
    run.settingsOpened = true;
    run.settingsText = (await page.locator('dialog[open]').first().innerText()).replace(/\s+/g, ' ').slice(0, 160);
    await shot(page, '10-settings-beta635');
    await page.keyboard.press('Escape');
    await sleep(300);
    run.settingsClosed = (await page.locator('dialog[open]').count()) === 0;

    // 최고 기록 localStorage 복원 표시
    await page.evaluate(() => {
      const now = new Date().toISOString();
      localStorage.setItem('clocktower.records.best.v1', JSON.stringify({
        schemaVersion: 1, updatedAt: now,
        records: [{
          key: 'chrono:endless:impossible:survival', bossId: 'chrono', mode: 'endless', difficulty: 'impossible', metric: 'survival',
          survivalMs: 42000, survivalSeconds: 42, cycle: 2, stage: 3, reachVersion: 2, hpLeft: 0, outcome: 'defeat',
          achievedAt: now, updatedAt: now, schemaVersion: 1, synced: false, syncId: 'live-qa-beta633', syncedAt: null,
        }],
      }));
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 30000 });
    await sleep(300);
    const titleText = await page.locator('body').innerText();
    run.recordShownOnTitle = /0:42|42초|00:42/.test(titleText);
    run.recordShownSample = (titleText.match(/[0-9]+:[0-9]{2}|[0-9]+초/g) ?? []).slice(0, 4);
    run.recordsReadOk = await page.evaluate(() => { try { return JSON.parse(localStorage.getItem('clocktower.records.best.v1') ?? 'null')?.records?.length ?? 0; } catch { return -1; } });
    await shot(page, '11-records-restored-beta635');

    // 미러 BGM (재생 시작 길이 59.35초)
    await selectBoss(page, '미러', '불가능');
    await enterBattle(page);
    const deadline = Date.now() + 10000;
    const mirrorStartCount = () => page.evaluate((dur) => (window.__qaAudioStarts ?? []).filter((s) => s.duration != null && Math.abs(s.duration - dur) < 0.2).length, EXPECT_MIRROR_DURATION);
    while (Date.now() < deadline && !(report.audioRequests.some((a) => a.url.includes('mirror.mp3')) && (await mirrorStartCount()) >= 1)) await sleep(100);
    const mirrorReq = report.audioRequests.find((a) => a.url.includes('mirror.mp3')) ?? null;
    const mirrorFetch = await page.evaluate(async () => {
      const base = location.pathname.startsWith('/BBS') ? '/BBS/audio/mirror.mp3' : '/audio/mirror.mp3';
      const url = location.origin + base;
      try {
        const r = await fetch(url, { cache: 'no-store' });
        const buf = await r.arrayBuffer();
        let duration = null;
        const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        if (OAC) {
          try { const ctx = new OAC(2, 44100, 44100); const decoded = await ctx.decodeAudioData(buf.slice(0)); duration = decoded.duration; } catch { duration = null; }
        }
        return { url: r.url.replace(location.origin, ''), status: r.status, bytes: buf.byteLength, duration };
      } catch (e) { return { url, error: String(e) }; }
    });
    run.mirrorMp3 = mirrorFetch;
    run.mirrorStarts = await mirrorStartCount();
    report.mirrorAudio = {
      response: mirrorReq,
      expectedBytes: EXPECT_AUDIO['mirror.mp3'],
      expectedDuration: EXPECT_MIRROR_DURATION,
      bytesOk: mirrorFetch?.bytes === EXPECT_AUDIO['mirror.mp3'],
      durationOk: typeof mirrorFetch?.duration === 'number' && Math.abs(mirrorFetch.duration - EXPECT_MIRROR_DURATION) < 0.1,
      responseStatusOk: mirrorReq?.status === 200,
      contentLengthOk: mirrorReq?.contentLength === EXPECT_AUDIO['mirror.mp3'],
      startedDurationOk: (await mirrorStartCount()) >= 1,
    };
    await shot(page, '12-mirror-battle-beta635');
    await leaveWithoutRecord(page);

    // 5트랙 크기 확인(Range 0-0 · 본문 미전송)
    run.trackSizes = await page.evaluate(async (expect) => {
      const base = location.pathname.startsWith('/BBS') ? '/BBS/audio/' : '/audio/';
      const out = {};
      for (const name of Object.keys(expect)) {
        try {
          const r = await fetch(location.origin + base + name, { headers: { Range: 'bytes=0-0' } });
          const cr = r.headers.get('content-range');
          const total = cr ? Number(cr.split('/')[1]) : Number(r.headers.get('content-length'));
          out[name] = { status: r.status, total, expected: expect[name], ok: total === expect[name] };
        } catch (e) { out[name] = { error: String(e) }; }
      }
      return out;
    }, EXPECT_AUDIO);
    report.runs.push(run);
    await context.close();
  }
  // ── 실행 4: 기어 나이트 패턴 연습 — 던진 기어·복귀 기어(금빛)·회전기어 표시 확인 ──
  {
    const { context, page } = await newPage({ width: 390, height: 844 });
    const run = { label: 'gearknight-pattern-practice-gears' };
    await page.goto(SITE_URL, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 30000 });
    await sleep(200);
    const sample = () => page.evaluate(() => {
      const c = [...document.querySelectorAll('canvas')].find((x) => x.width === 480 && x.height === 480);
      if (!c) return null;
      const d = c.getContext('2d').getImageData(0, 0, 480, 480).data;
      let steelBright = 0, gold = 0, nonDark = 0;
      for (let y = 240; y < 480; y += 1) for (let x = 0; x < 480; x += 2) {
        const i = (y * 480 + x) * 4; const r = d[i], g = d[i + 1], b = d[i + 2];
        const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        if (lum > 90) nonDark += 1;
        if (lum > 120 && Math.abs(r - g) < 26 && b >= r - 6) steelBright += 1;
        if (r > 180 && g > 120 && b < 120) gold += 1;
      }
      return { w: c.width, h: c.height, steelBright, gold, nonDark, dataUrl: c.toDataURL('image/png') };
    });
    const openPractice = async (patternLabel, tierLabel) => {
      await page.getByRole('button', { name: /패턴 연습/ }).click();
      await page.getByRole('heading', { name: '패턴 연습' }).waitFor({ timeout: 10000 });
      await page.getByRole('button', { name: '기어 나이트', exact: true }).click(); await sleep(80);
      await page.locator('button', { hasText: patternLabel }).first().click(); await sleep(60);
      await page.getByRole('button', { name: new RegExp(tierLabel) }).first().click(); await sleep(60);
      const start = page.getByRole('button', { name: /전투 시작|연습 시작/ }).first();
      await start.waitFor({ timeout: 15000 }); await sleep(60); await start.click(); await sleep(900);
    };
    await openPractice('기어 던지기', '강화형');
    const throwSamples = [];
    let prevUrl = null; let changedCount = 0;
    for (let i = 0; i < 5; i += 1) {
      const smp = await sample();
      if (smp) {
        if (prevUrl !== null && smp.dataUrl !== prevUrl) changedCount += 1;
        prevUrl = smp.dataUrl;
        throwSamples.push({ steelBright: smp.steelBright, gold: smp.gold, nonDark: smp.nonDark });
      }
      if (i < 4) await sleep(450);
    }
    run.throwPractice = {
      samples: throwSamples,
      maxSteelBright: Math.max(0, ...throwSamples.map((v) => v.steelBright)),
      maxGold: Math.max(0, ...throwSamples.map((v) => v.gold)),
      frameChanged: changedCount >= 3,
    };
    await shot(page, '13-gearknight-throw-practice-beta635');
    await leaveWithoutRecord(page);

    await openPractice('회전기어', '강화형');
    const rotorA = await sample();
    await sleep(500);
    const rotorB = await sample();
    run.rotorPractice = {
      goldA: rotorA?.gold ?? 0, goldB: rotorB?.gold ?? 0,
      nonDarkA: rotorA?.nonDark ?? 0,
      frameChanged: !!rotorA && !!rotorB && rotorA.dataUrl !== rotorB.dataUrl,
    };
    await shot(page, '14-gearknight-rotor-practice-beta635');
    await leaveWithoutRecord(page);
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
  const ch = r2.gearknight ?? {};
  const re = r2.gearknightReentry ?? {};
  const entries = r2.entries ?? [];
  const mainEntry = entries.find((e) => e.boss === '기어 나이트(불가능)');
  const threeEntries = entries.filter((e) => e.id);
  const checks = {
    // ① 버전·패치노트
    version635: r1.versionText === 'Beta 6.3.5',
    patchTop635: r1.patchVersion === EXPECT_PATCH_VERSION && r1.patchTitle === EXPECT_PATCH_TITLE && r1.patchTag === true,
    patchKstTime: r1.patchHasKstTime === true,
    patchItems5: Array.isArray(r1.patchItems) && r1.patchItems.length === 5 && r1.patchItems.every(Boolean),
    patchNoArbitraryNumbers: r1.patchHasArbitraryNumbers === false,
    patch36Entries: r1.patchArticleCount === 36 && r1.patchPrevCount === 35,
    patchPrevNoRetroactiveTime: r1.patchPrevNoRetroactive === true,
    // ② 패치노트 동적 로딩
    chunkBeforeOpen0: (r1.patchChunkRequestsBeforeOpen ?? []).length === 0 && (r1.patchChunkResourceBeforeOpen ?? []).length === 0,
    chunkFirstOpen1: r1.patchChunkRequestsAfterOpen === 1,
    chunkReopenNoDup: r1.patchChunkRequestsAfterReopen === 1,
    closeReopenOk: r1.patchReopened === true && r1.patchClosed === true && r1.patchReopenClosed === true,
    patchChunkHasVersionTitleDate: r1.patchChunkText?.hasVersion === true && r1.patchChunkText?.hasTitle === true && r1.patchChunkText?.hasDate === true,
    // ③ 로스터·초상화·Glitch 0
    roster4NoGlitch: r1.rosterCount === 4 && r1.rosterHasGlitch === false,
    portraitsOk: Array.isArray(r1.rosterPortraits) && r1.rosterPortraits.length === 4 && r1.rosterPortraits.every((p) => p.visible && p.nonEmptySamples > 0) && Boolean(r1.titlePortrait?.visible) && (r1.titlePortrait?.nonEmptySamples ?? 0) > 0,
    // ④ 크로노 전투·배경
    gearknightEnteredProgressed: !!mainEntry && ch.tickAdvanced === true && ch.canvas480 === true,
    arenaNotBlank: (ch.arenaA?.nonTransparent ?? 0) > 3000 && (ch.arenaA?.center?.[3] ?? 0) === 255,
    arenaTicks: (ch.arenaA?.ringGold ?? 0) > 60,
    arenaBorder: ch.arenaA?.borderGold === true,
    arenaCornerDeco: (ch.arenaA?.cornerDecoTopLeft?.[0] ?? 0) > 60 && (ch.arenaA?.cornerDecoTopLeft2?.[0] ?? 0) > 60 && (ch.arenaA?.cornerDecoBottomRight?.[0] ?? 0) > 60,
    arenaNeedlesMoving: ch.frameChanged === true,
    // ⑤ 재입장 캐시
    // Beta 6.3.5: 전투 캔버스 + 아레나 캐시 1개 + 던지는 기어 스프라이트(1~3종, 첫 등장 시 1회) → 생성 3~5 · 비표시 getContext는 그보다 1 적음
    firstEntryCacheCreated: ch.canvasCreateDeltaFirst >= 3 && ch.canvasCreateDeltaFirst <= 5 && ch.detachedGetCtxDeltaFirst === ch.canvasCreateDeltaFirst - 1,
    reentryNoNewCache: re.detachedGetCtxDelta === 0 && re.tick != null,
    reentryArenaOk: re.arena?.borderGold === true && (re.arena?.ringGold ?? 0) > 60,
    // ⑥ 모바일 화면
    mobileNoOverflow: ch.mobileNoOverflow === true && re.mobileNoOverflow === true && (ch.mobile?.innerWidth ?? 0) === 390,
    mobileCanvasFits: ch.canvasInViewport === true && ch.canvasSquare === true,
    // ⑦ 기존 3보스
    otherBossesShareCache: threeEntries.length === 3 && threeEntries.every((e) => e.progressed === true && e.canvas480 === true && e.canvasCreateDelta === 1 && e.detachedGetCtxDelta === 0),
    // ⑧ 설정·기록
    settingsOk: r3.settingsOpened === true && r3.settingsClosed === true,
    recordsOk: r3.recordShownOnTitle === true && r3.recordsReadOk === 1,
    // ⑨ BGM
    mirrorBgmOk: report.mirrorAudio?.bytesOk === true && report.mirrorAudio?.durationOk === true && report.mirrorAudio?.responseStatusOk === true && report.mirrorAudio?.contentLengthOk === true && report.mirrorAudio?.startedDurationOk === true,
    fiveTracksOk: r3.trackSizes && Object.keys(EXPECT_AUDIO).every((n) => r3.trackSizes[n]?.ok === true),
    // ⑩ 오류·DB·Glitch
    noConsoleErrors: report.consoleErrors.length === 0,
    noFailedRequests: report.failedRequests.length === 0,
    dbWrites0: report.dbWrites.length === 0,
    glitch0: r1.titleHasGlitchText === false && r1.glitchHook === false && r1.rosterHasGlitch === false && r1.bundle?.hasGlitch === false && r1.bundle?.hasBeta635 === true && r1.patchChunkText?.hasGlitch === false,
    // ⑪ 기어 나이트 패턴 연습 — 던진 기어(은빛 톱니)·복귀 기어(금빛)·회전기어 표시
    gearThrowShown: (report.runs[3]?.throwPractice?.maxSteelBright ?? 0) >= 100 && report.runs[3]?.throwPractice?.frameChanged === true,
    gearReturningShown: (report.runs[3]?.throwPractice?.maxGold ?? 0) >= 60,
    gearRotorShown: Math.max(report.runs[3]?.rotorPractice?.goldA ?? 0, report.runs[3]?.rotorPractice?.goldB ?? 0) >= 60 && report.runs[3]?.rotorPractice?.frameChanged === true,
  };
  report.checks = checks;
  report.ok = Object.values(checks).every(Boolean) && !report.error;
  writeFileSync(join(OUT, 'result.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify({ ok: report.ok, checks, error: report.error ?? null, site: report.site, httpStatus: report.httpStatus }, null, 2));
}
