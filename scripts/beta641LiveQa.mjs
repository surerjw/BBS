/**
 * Beta 6.4.1 라이브 실시간 스모크 (GitHub Pages / Vercel, 실제 배포본) — CMD-20261225-020 P4 16항목 중 실시간 항목.
 *
 * 실행:
 *   QA_SITE=pages  node scripts/beta640LiveQa.mjs   (https://surerjw.github.io/BBS/)
 *   QA_SITE=vercel node scripts/beta640LiveQa.mjs   (https://bbs-chrono.vercel.app/)
 * 환경: QA_OUT(기본 docs/data/beta-641/live[/vercel]) · QA_URL
 *
 * 검증: ① 타이틀 Beta 6.4.1(번들 포함·6.4.0 없음) ② 패치노트 최상단(제목·태그·시각 2026.12.28 12:04 KST·확정 5항·총 40항목·기존 39 소급 0)
 *       ③ 패치노트 지연 로딩(0→1→재열기 1) ④ 4보스 로스터·초상화·Glitch 0 ⑤ 기어 나이트 진입·전투 시작(불가능 S1 throw+chain)
 *       ⑥ 기어 나이트 아레나 캐시·재입장 추가 캔버스 0 ⑦ 패턴 연습(기어 나이트 회전기어) ⑧ 모바일 390×844 넘침 0·캔버스 358²·전투 진입
 *       ⑨ 음원 5트랙 크기·mirror 59.35초·gearknight 87초 재생 ⑩ 로컬 최고 기록 복원
 *       ⑪ 콘솔·페이지 오류 0 · 실패 요청 0 ⑫ 운영 DB 쓰기 0(POST/PATCH/PUT/DELETE 차단·기록·GET 횟수 별도) · Glitch 미포함.
 * (불능 3단계 전환·S4/폭주/승리·무한 HUD 등 전투 상세는 scripts/beta640GearLiveVirtualQa.mjs 가상 rAF가 검증한다.)
 */
import { chromium } from 'playwright';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

const SITE = process.env.QA_SITE ?? 'pages';
const SITE_URL = process.env.QA_URL ?? (SITE === 'vercel' ? 'https://bbs-chrono.vercel.app/' : 'https://surerjw.github.io/BBS/');
const OUT = process.env.QA_OUT ?? (SITE === 'vercel' ? join('docs', 'data', 'beta-641', 'live', 'vercel') : join('docs', 'data', 'beta-641', 'live'));
const ORIGIN = new URL(SITE_URL).origin;

const EXPECT_VERSION = 'Beta 6.4.1';
const EXPECT_PREV = 'Beta 6.4.0';
const EXPECT_DATE = '2026.12.28 12:04 KST';
const EXPECT_TITLE = '전투 효과음 및 기록·업적 저장 안정성 개선';
const EXPECT_TAG = '버그 수정';
const PATCH_ITEMS = [
  '미러 검격 공격의 효과음이 실제 검격 발동 시점보다 늦게 재생되던 문제를 수정했습니다.',
  '알 수 없는 기록과 업적의 원본 데이터를 보존하도록 백업 정책을 개선하고, 이전 백업에 포함된 정보가 보존되는 경우에만 백업을 교체하도록 했습니다.',
  '데이터 백업 또는 저장에 실패했을 때 실제 저장 상태에 맞는 안내가 표시되도록 개선했습니다.',
  'Web Locks를 지원하는 브라우저에서 여러 탭의 업적 획득 및 최고 지표 갱신이 겹칠 때 일부 데이터가 유실되던 문제를 개선했습니다. 업적 저장 대기 및 저장 실패 상태도 확인할 수 있습니다.',
  '기존 보스의 공격 패턴, 난이도, 판정 및 음원은 변경되지 않았습니다.',
];
const EXPECT_AUDIO = { 'chrono.mp3': 1393101, 'gearknight.mp3': 1393101, 'mirror.mp3': 950482, 'title.mp3': 1393101, 'void.mp3': 2148765 };
const PATCH_CHUNK_RE = /\/assets\/PatchNotesModal-[A-Za-z0-9_-]+\.js/;

const report = {
  site: SITE, baseUrl: SITE_URL, startedAt: new Date().toISOString(), httpStatus: null,
  consoleErrors: [], failedRequests: [], dbWrites: [], dbGets: 0, blockedWrites: 0,
  patchChunkRequests: [], audioRequests: [], shots: [], checks: {}, details: {},
};

function INIT() {
  const qa = (window.__qa = { canvasCreates: 0, ctxCalls: [] });
  const nativeCreate = document.createElement.bind(document);
  document.createElement = function (tag, ...rest) {
    if (String(tag).toLowerCase() === 'canvas') qa.canvasCreates += 1;
    return nativeCreate(tag, ...rest);
  };
  const nativeGetCtx = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    if (type === '2d' && this.width === 480 && this.height === 480) {
      qa.ctxCalls.push({ connected: !!this.isConnected, at: qa.ctxCalls.length });
    }
    return nativeGetCtx.call(this, type, ...rest);
  };
  window.__qaState = () => {
    const canvas = [...document.querySelectorAll('canvas')].find((c) => c.width === 480 && c.height === 480) ?? document.querySelector('canvas');
    if (!canvas) return null;
    const fk = Object.keys(canvas).find((k) => k.startsWith('__reactFiber$'));
    if (!fk) return null;
    let root = canvas[fk];
    while (root.return) root = root.return;
    const stack = [root]; let guard = 0;
    while (stack.length && guard < 4000) {
      guard += 1;
      const f = stack.pop(); if (!f) continue;
      let hook = f.memoizedState; let hidx = 0;
      while (hook && hidx < 200) {
        const ms = hook.memoizedState;
        if (ms && typeof ms === 'object' && ms.current && typeof ms.current === 'object') {
          const c = ms.current;
          if (c.gk && c.player && Array.isArray(c.attackSequence) && typeof c.segmentTick === 'number') {
            const g = c.gk;
            return {
              boss: 'gearknight', tick: c.tick, overlay: c.overlay, turn: c.turn, stageNo: c.stageNo, cycle: c.cycle, bossHits: c.bossHits, hp: c.player.hp,
              seq: [...c.attackSequence], segmentTick: c.segmentTick, patternTick: c.boss.patternTick, attackTimer: c.boss.attackTimer,
              rotors: g.rotors.length, thrown: g.thrown.length, slashes: g.slashes.length, chainGears: g.chainGears.length,
              rampageActive: !!c.rampageActive, counterTimer: c.counterTimer, isPractice: c.isPractice ?? null,
              canvases: [...document.querySelectorAll('canvas')].map((x) => ({ w: x.width, h: x.height })),
            };
          }
        }
        hook = hook.next; hidx += 1;
      }
      if (f.child) stack.push(f.child); if (f.sibling) stack.push(f.sibling);
    }
    return null;
  };
}

const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
mkdirSync(OUT, { recursive: true });

async function newPage(viewport, initLocalStorage = null) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  await context.addInitScript(INIT);
  if (initLocalStorage) await context.addInitScript((obj) => { try { for (const [k, v] of Object.entries(obj)) window.localStorage.setItem(k, v); } catch { /* noop */ } }, initLocalStorage);
  const page = await context.newPage();
  const track = { js: [], patchChunk: [], audio: [] };
  page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith(ORIGIN)) return;
    const path = url.slice(ORIGIN.length);
    if (/\.js(\?|$)/.test(path)) track.js.push(path);
    if (PATCH_CHUNK_RE.test(path)) { track.patchChunk.push(path); report.patchChunkRequests.push(path); }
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
      const entry = { method: res.request().method(), path: url.replace(ORIGIN, ''), status: res.status(), contentLength: headers['content-length'] ? Number(headers['content-length']) : null };
      report.audioRequests.push(entry); track.audio.push(entry);
    }
    if (res.status() >= 400 && !url.endsWith('favicon.svg')) report.failedRequests.push(`${res.request().method()} ${url} → ${res.status()}`);
  });
  // 운영 DB 쓰기 차단(안전망) — 쓰기 요청은 여기서 막고 기록한다(발생하면 실패 항목).
  await page.route('**/rest/v1/**', (route) => {
    const method = route.request().method();
    if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
      report.dbWrites.push(`BLOCKED ${method} ${route.request().url()}`);
      report.blockedWrites += 1;
      return route.abort();
    }
    return route.continue();
  });
  return { context, page, track };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function shot(page, name) {
  const file = join(OUT, `${name}.png`);
  await page.screenshot({ path: file, fullPage: false });
  report.shots.push({ name, file });
  return file;
}

try {
  // HTTP status
  const res = await fetch(SITE_URL, { redirect: 'follow' });
  report.httpStatus = res.status;
  report.checks.http200 = res.status === 200;

  // ── 실행 1: 데스크톱 — 타이틀·패치노트·로스터·기어 나이트 전투·캐시·연습 ──
  {
    const { context, page, track } = await newPage({ width: 1280, height: 900 });
    await page.goto(SITE_URL, { waitUntil: 'networkidle' });
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 20000 });
    await sleep(400);

    const titleText = await page.locator('body').innerText();
    report.details.titleExcerpt = titleText.slice(0, 400);
    report.checks.titleHas641 = titleText.includes(EXPECT_VERSION);
    report.checks.titleNo640 = !titleText.includes(EXPECT_PREV);
    report.checks.titleNoGlitch = !/glitch|글리치/i.test(titleText);
    // index 번들 확인
    const indexReq = track.js.find((p) => /\/assets\/index-[A-Za-z0-9_-]+\.js$/.test(p));
    report.details.indexChunk = indexReq ?? null;
    if (indexReq) {
      const idxTxt = await (await fetch(ORIGIN + indexReq)).text();
      const sha = createHash('sha256').update(idxTxt).digest('hex');
      report.details.index = { path: indexReq, bytes: Buffer.byteLength(idxTxt), sha256: sha, has641: idxTxt.includes(EXPECT_VERSION), has640: idxTxt.includes(EXPECT_PREV) };
      report.checks.bundleHas641 = idxTxt.includes(EXPECT_VERSION) && !idxTxt.includes(EXPECT_PREV);
    } else {
      report.checks.bundleHas640 = false;
    }
    await shot(page, '01-title-beta641');

    // ③ 패치노트 지연 로딩: 열기 전 청크 요청 0
    report.details.patchChunkBeforeOpen = track.patchChunk.length;
    await page.getByRole('button', { name: '패치노트 열기' }).click();
    await page.getByRole('dialog').waitFor({ timeout: 10000 });
    await page.getByRole('dialog').getByText('Beta 6.4.1', { exact: true }).first().waitFor({ timeout: 15000 });
    await sleep(150);
    const modalText = await page.getByRole('dialog').innerText();
    report.details.patchChunkAfterOpen = track.patchChunk.length;
    report.details.patchChunkName = track.patchChunk[0] ?? null;
    const versionsAll = modalText.match(/Beta \d+\.\d+\.\d+/g) ?? [];
    const versions = modalText.split('\n').map((l) => l.trim()).filter((l) => /^Beta \d+\.\d+\.\d+$/.test(l));
    const idx641 = modalText.indexOf('Beta 6.4.1');
    const idx640 = modalText.indexOf('Beta 6.4.0');
    const topSlice = idx641 >= 0 ? modalText.slice(idx641, idx640 > idx641 ? idx640 : idx641 + 1200) : '';
    report.details.patchTop = topSlice.slice(0, 700);
    report.checks.patchTopVersion = idx641 >= 0 && idx640 > idx641;
    report.checks.patchTitle = topSlice.includes(EXPECT_TITLE);
    report.checks.patchTag = topSlice.includes(EXPECT_TAG);
    report.checks.patchDate = topSlice.includes(EXPECT_DATE) && /2026\.12\.28 \d{2}:\d{2} KST/.test(topSlice);
    report.checks.patchItems = PATCH_ITEMS.every((t) => topSlice.includes(t));
    report.checks.patchItemCount40 = versions.length === 40 && versions[0] === 'Beta 6.4.1' && versions[1] === 'Beta 6.4.0' && versionsAll.length === 41;
    report.details.patchVersionCount = versions.length;
    report.details.patchBetaMentions = versionsAll.length;
    report.details.patchVersionsTop5 = versions.slice(0, 5);
    report.checks.patchPrevDateKept = modalText.includes('2026.12.28 06:22 KST') && modalText.includes('2026.12.28 02:43 KST');
    await shot(page, '02-patch-notes-beta641');
    await page.getByRole('button', { name: '패치노트 닫기' }).click();
    await sleep(200);
    await page.getByRole('button', { name: '패치노트 열기' }).click();
    await page.getByRole('dialog').waitFor({ timeout: 10000 });
    await sleep(150);
    report.checks.patchLazySingle = track.patchChunk.length === 1;
    await page.getByRole('button', { name: '패치노트 닫기' }).click();
    await sleep(200);

    // ④ 4보스 로스터·초상화·Glitch 0
    await page.getByRole('button', { name: /보스 변경/ }).click();
    await page.getByText('보스 선택').waitFor({ timeout: 10000 });
    await sleep(200);
    const rosterText = await page.locator('body').innerText();
    const rosterNames = ['크로노', '기어 나이트', '보이드', '미러'].map((n) => rosterText.includes(n));
    report.checks.roster4 = rosterNames.every(Boolean);
    report.checks.rosterNoGlitch = !/glitch|글리치/i.test(rosterText) && (await page.evaluate(() => typeof window.__glitchBattle === 'undefined'));
    // 초상화 캔버스/이미지 확인(보스 선택 카드의 img 또는 canvas)
    report.details.rosterMedia = await page.evaluate(() => ({ imgs: document.querySelectorAll('img').length, canvases: document.querySelectorAll('canvas').length, canvasCreates: window.__qa.canvasCreates }));
    await shot(page, '03-boss-roster-beta641');

    // ⑤ 기어 나이트(불가능) 진입 — S1 = throw+chain
    const c0 = await page.evaluate(() => window.__qa.ctxCalls.length);
    await page.locator('button', { hasText: '기어 나이트' }).first().click();
    await sleep(120);
    await page.locator('button', { hasText: '불가능' }).first().click();
    await sleep(100);
    await page.getByRole('button', { name: /보스전 도전/ }).click();
    await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 15000 });
    await sleep(80);
    await page.getByRole('button', { name: '전투 시작' }).click();
    await sleep(700);
    const st1 = await page.evaluate(() => window.__qaState());
    const ctx1 = await page.evaluate(() => window.__qa.ctxCalls.slice());
    report.details.gearImpossibleStart = st1;
    report.checks.gearEnter = !!st1 && st1.boss === 'gearknight' && st1.overlay === 'bossTurn' && st1.stageNo === 1;
    report.checks.gearImpossibleS1Seq = !!st1 && [...st1.seq].sort().join('+') === 'chain+throw' && st1.rotors === 0 && st1.slashes === 0;
    report.checks.gearCanvas480 = !!st1 && st1.canvases.some((c) => c.w === 480 && c.h === 480);
    await shot(page, '04-gearknight-impossible-battle');
    // 나가기(기록 없이)
    await page.getByRole('button', { name: '타이틀로' }).first().click();
    const armed = page.getByRole('button', { name: '기록 없이 나가기' });
    await sleep(200);
    if (await armed.count()) await armed.first().click();
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
    await sleep(300);

    // ⑥ 아레나 캐시·재입장: 같은 세션에서 다시 기어 나이트(보통) 진입 → 480×480 비표시(offscreen) 캐시 추가 생성 0
    const ctxBeforeReenter = await page.evaluate(() => window.__qa.ctxCalls.slice());
    await page.getByRole('button', { name: /보스 변경/ }).click();
    await page.getByText('보스 선택').waitFor({ timeout: 10000 });
    await sleep(150);
    await page.locator('button', { hasText: '기어 나이트' }).first().click();
    await sleep(120);
    await page.locator('button', { hasText: '보통' }).first().click();
    await sleep(100);
    await page.getByRole('button', { name: /보스전 도전/ }).click();
    await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 15000 });
    await sleep(80);
    await page.getByRole('button', { name: '전투 시작' }).click();
    await sleep(500);
    const st2 = await page.evaluate(() => window.__qaState());
    const ctxAfterReenter = await page.evaluate(() => window.__qa.ctxCalls.slice());
    const firstEntryCtx = ctx1.slice(c0);
    const reenterCtx = ctxAfterReenter.slice(ctxBeforeReenter.length);
    report.details.cache = { firstEntryCtx, reenterCtx };
    report.checks.gearNormalEnter = !!st2 && st2.overlay === 'bossTurn' && st2.stageNo === 1;
    report.checks.reenterNoExtraCanvas = firstEntryCtx.some((x) => !x.connected) && reenterCtx.filter((x) => !x.connected).length === 0 && reenterCtx.filter((x) => x.connected).length >= 1;
    await page.getByRole('button', { name: '타이틀로' }).first().click();
    await sleep(200);
    if (await armed.count()) await armed.first().click();
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
    await sleep(300);

    // ⑦ 패턴 연습(기어 나이트 → 회전기어)
    await page.getByRole('button', { name: /패턴 연습/ }).click();
    await page.getByRole('heading', { name: '패턴 연습' }).waitFor({ timeout: 10000 });
    await sleep(150);
    await page.getByRole('button', { name: '기어 나이트', exact: true }).click();
    await sleep(150);
    const patBtn = page.locator('button', { hasText: '회전기어' }).first();
    if (await patBtn.count()) await patBtn.click();
    await sleep(100);
    await page.getByRole('button', { name: /기본형/ }).first().click();
    const startBtn = page.getByRole('button', { name: /연습 시작|전투 시작/ }).first();
    await startBtn.waitFor({ timeout: 15000 });
    await sleep(80);
    await startBtn.click();
    await sleep(600);
    const stP = await page.evaluate(() => window.__qaState());
    report.details.practice = stP;
    report.checks.practiceGearRotor = !!stP && stP.overlay === 'bossTurn' && stP.seq.join('+') === 'rotor' && stP.rotors >= 1;
    await shot(page, '05-gearknight-practice-rotor');
    await page.getByRole('button', { name: '타이틀로' }).first().click();
    await sleep(300);

    // ⑨ 음원 5트랙 크기·디코드 길이
    const audio = await page.evaluate(async () => {
      const out = {};
      const ctx = new AudioContext();
      for (const name of ['chrono.mp3', 'gearknight.mp3', 'mirror.mp3', 'title.mp3', 'void.mp3']) {
        try {
          const r = await fetch(new URL(`audio/${name}`, location.href).href);
          const buf = await r.arrayBuffer();
          let duration = null;
          try { duration = Math.round((await ctx.decodeAudioData(buf.slice(0))).duration * 100) / 100; } catch { duration = null; }
          out[name] = { status: r.status, bytes: buf.byteLength, duration };
        } catch (e) { out[name] = { error: String(e) }; }
      }
      await ctx.close().catch(() => {});
      return out;
    });
    report.details.audio = audio;
    report.checks.audioSizes = Object.entries(EXPECT_AUDIO).every(([k, v]) => audio[k]?.bytes === v);
    report.checks.mirrorDuration5935 = Math.abs((audio['mirror.mp3']?.duration ?? 0) - 59.35) <= 0.05;
    report.checks.gearDuration87 = Math.abs((audio['gearknight.mp3']?.duration ?? 0) - 87) <= 0.1;
    report.details.audioNetwork = track.audio.slice(0, 10);

    report.checks.noConsoleErrorsDesktop = report.consoleErrors.length === 0;
    report.checks.noFailedRequestsDesktop = report.failedRequests.length === 0;
    await context.close();
  }

  // ── 실행 2: 모바일 390×844 — 넘침 0·캔버스 358²·전투 진입 스크린숏 ──
  {
    const { context, page } = await newPage({ width: 390, height: 844 });
    await page.goto(SITE_URL, { waitUntil: 'networkidle' });
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 20000 });
    await sleep(300);
    const m0 = await page.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth, has641: document.body.innerText.includes('Beta 6.4.1') }));
    await shot(page, '06-mobile-390-title-beta641');
    await page.getByRole('button', { name: /보스 변경/ }).click();
    await page.getByText('보스 선택').waitFor({ timeout: 10000 });
    await sleep(150);
    const mRoster = await page.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth }));
    await page.locator('button', { hasText: '기어 나이트' }).first().click();
    await sleep(120);
    await page.locator('button', { hasText: '불가능' }).first().click();
    await sleep(100);
    await page.getByRole('button', { name: /보스전 도전/ }).click();
    await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 15000 });
    await sleep(80);
    await page.getByRole('button', { name: '전투 시작' }).click();
    await sleep(650);
    const mSt = await page.evaluate(() => {
      const s = window.__qaState();
      const c = [...document.querySelectorAll('canvas')].find((x) => x.width === 480 && x.height === 480);
      const r = c ? c.getBoundingClientRect() : null;
      return { state: s && { overlay: s.overlay, stageNo: s.stageNo, seq: s.seq, rotors: s.rotors }, scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth, canvasCss: r ? { w: Math.round(r.width), h: Math.round(r.height) } : null, hasJoystick: !!document.querySelector('[data-joystick], .touch-none') };
    });
    report.details.mobile = { title: m0, roster: mRoster, battle: mSt };
    report.checks.mobileNoOverflowTitle = m0.scrollW <= m0.innerW + 1;
    report.checks.mobileNoOverflowRoster = mRoster.scrollW <= mRoster.innerW + 1;
    report.checks.mobileNoOverflowBattle = mSt.scrollW <= mSt.innerW + 1;
    report.checks.mobileCanvas358 = mSt.canvasCss && Math.abs(mSt.canvasCss.w - 358) <= 2;
    report.checks.mobileBattleEnter = !!mSt.state && mSt.state.overlay === 'bossTurn' && mSt.state.stageNo === 1;
    await shot(page, '07-mobile-390-gearknight-impossible');
    await context.close();
  }

  // ── 실행 3: 로컬 최고 기록 복원 (시드) ──
  {
    const seeded = {
      'clocktower.records.best.v1': JSON.stringify({
        schemaVersion: 1, updatedAt: '2026-12-28T00:00:00.000Z',
        records: [{
          key: 'gearknight:endless:impossible:survival', bossId: 'gearknight', mode: 'endless', difficulty: 'impossible', metric: 'survival',
          survivalMs: 42000, survivalSeconds: 42, cycle: 2, stage: 3, reachVersion: 2, hpLeft: 0, outcome: 'defeat',
          achievedAt: '2026-12-28T00:00:00.000Z', updatedAt: '2026-12-28T00:00:00.000Z', schemaVersion: 1, synced: false,
        }],
      }),
    };
    const { context, page } = await newPage({ width: 1280, height: 900 }, seeded);
    await page.goto(SITE_URL, { waitUntil: 'networkidle' });
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 20000 });
    await sleep(400);
    const txt = await page.locator('body').innerText();
    const line = (txt.match(/기어 나이트[^\n]*/) ?? [''])[0];
    report.details.recordsRestore = { gearLine: line, has2cycle3stage: txt.includes('2사이클 3단계') };
    report.checks.localRecordRestore = txt.includes('2사이클 3단계');
    await context.close();
  }


  // ── 실행 4: 미러 전투 진입 화면·라이브 청크 일치 + 업적/기록 보존·읽기 경로 백업·다중 탭 ──
  {
    const ACH_KEY = 'clocktower.achievements.v1';
    const ACH_BACKUP = 'clocktower.achievements.v1.backup';
    const REC_KEY = 'clocktower.records.best.v1';
    const REC_BACKUP = 'clocktower.records.best.v1.backup';
    const validUnlock = { id: 'gear.rotorPerfect', bossId: 'gearknight', difficulty: 'impossible', unlockedAt: '2026-12-28T00:00:00.000Z', firstUnlockedAt: '2026-12-28T00:00:00.000Z', metric: { key: 'rotorInsideMs', value: 11000, threshold: 10000 }, run: { survivalMs: 120000, cycle: 1, stage: 4, outcome: 'victory' }, schemaVersion: 1 };
    const recordEndless = { key: 'gearknight:endless:impossible:survival', bossId: 'gearknight', mode: 'endless', difficulty: 'impossible', metric: 'survival', survivalMs: 42000, survivalSeconds: 42, cycle: 2, stage: 3, reachVersion: 2, hpLeft: 0, outcome: 'defeat', achievedAt: '2026-12-28T00:00:00.000Z', updatedAt: '2026-12-28T00:00:00.000Z', schemaVersion: 1, synced: false };
    const rawRecordsWithUnknown = JSON.stringify({ schemaVersion: 1, updatedAt: '2026-12-28T00:00:00.000Z', records: [{ key: 'chrono:normal:normal:survival', bossId: 'chrono', mode: 'normal', difficulty: 'normal', metric: 'survival', survivalMs: 10000, survivalSeconds: 10, cycle: 1, stage: 1, reachVersion: 1, hpLeft: 3, outcome: 'victory', achievedAt: '2026-12-28T00:00:00.000Z', updatedAt: '2026-12-28T00:00:00.000Z', schemaVersion: 1, synced: false, syncId: 'sync-chrono-10000', syncedAt: null }, { bossId: 'futureboss', mode: 'normal', difficulty: 'easy', survivalMs: 2222 }] });
    const rawAchWithUnknown = JSON.stringify({ schemaVersion: 1, updatedAt: '2026-12-28T00:00:00.000Z', unlocks: [validUnlock, { id: 'future.live', bossId: 'future', unlockedAt: '2026-12-28T00:00:00.000Z' }] });
    // (a) 기존 최고 기록·히든 업적 복원
    {
      const seeded = {
        [ACH_KEY]: JSON.stringify({ schemaVersion: 1, updatedAt: '2026-12-28T00:00:00.000Z', unlocks: [validUnlock] }),
        [REC_KEY]: JSON.stringify({ schemaVersion: 1, updatedAt: '2026-12-28T00:00:00.000Z', records: [recordEndless] }),
      };
      const { context, page } = await newPage({ width: 1280, height: 900 }, seeded);
      await page.goto(SITE_URL, { waitUntil: 'networkidle' });
      await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 20000 });
      await sleep(350);
      const txt = await page.locator('body').innerText();
      report.details.liveSeedRestore = { hasHidden: txt.includes('히든 업적 1/4') && txt.includes('완벽한 톱니바퀴'), hasRecord: txt.includes('2사이클 3단계') };
      report.checks.liveHiddenAchievementRestore = txt.includes('히든 업적 1/4') && txt.includes('완벽한 톱니바퀴');
      report.checks.liveRecordRestore = txt.includes('2사이클 3단계');
      await context.close();
    }
    // (b) 미지 기록 원문: 라이브 읽기 경로 백업(Web Locks) — 백업 생성·정확 안내·원문 불변
    {
      const { context, page } = await newPage({ width: 1280, height: 900 }, { [REC_KEY]: rawRecordsWithUnknown });
      await page.goto(SITE_URL, { waitUntil: 'domcontentloaded' });
      await page.getByRole('button', { name: /보스 변경/ }).waitFor({ timeout: 15000 });
      let noticeText = '';
      {
        const t0 = Date.now();
        while (Date.now() - t0 < 4000) {
          noticeText = await page.locator('body').innerText();
          if (noticeText.includes('원본은 백업에 보관')) break;
          await sleep(30);
        }
      }
      const state = await page.evaluate(({ REC_KEY, REC_BACKUP }) => ({ key: localStorage.getItem(REC_KEY), backup: localStorage.getItem(REC_BACKUP) }), { REC_KEY, REC_BACKUP });
      report.details.liveRecordBackup = { noticeShown: /알 수 없는 기록 1건을 제외했습니다\(원본은 백업에 보관\)/.test(noticeText), backupEqualsRaw: state.backup === rawRecordsWithUnknown, keyUnchanged: state.key === rawRecordsWithUnknown };
      report.checks.liveBackupCreatedNotice = /알 수 없는 기록 1건을 제외했습니다\(원본은 백업에 보관\)/.test(noticeText) && state.backup === rawRecordsWithUnknown;
      report.checks.liveBackupKeyUntouched = state.key === rawRecordsWithUnknown;
      await context.close();
    }
    // (c) 백업 실패 안내(거짓 성공 금지)
    {
      const { context, page } = await newPage({ width: 1280, height: 900 }, { [REC_KEY]: rawRecordsWithUnknown });
      await page.addInitScript((backupKey) => {
        const orig = Storage.prototype.setItem;
        Storage.prototype.setItem = function (k, v) { if (k === backupKey) { const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; } return orig.call(this, k, v); };
      }, REC_BACKUP);
      await page.goto(SITE_URL, { waitUntil: 'domcontentloaded' });
      await page.getByRole('button', { name: /보스 변경/ }).waitFor({ timeout: 15000 });
      let txt = '';
      {
        const t0 = Date.now();
        while (Date.now() - t0 < 4000) {
          txt = await page.locator('body').innerText();
          if (txt.includes('원본 백업에 실패했습니다')) break;
          await sleep(30);
        }
      }
      const backup = await page.evaluate((k) => localStorage.getItem(k), REC_BACKUP);
      report.details.liveBackupFailure = { excerpt: (txt.match(/알 수 없는 기록[^\n]*/) ?? [''])[0], backup };
      report.checks.liveBackupFailureNotice = txt.includes('원본 백업에 실패했습니다') && !/원본은 백업에 보관(?!하지)/.test(txt) && backup === null;
      await context.close();
    }
    // (d) 실제 독립 다중 탭(라이브 번들 2페이지 동시) — 미지 업적 원문 백업 경합: 백업 완료·원문 불변·DB 쓰기 0
    {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
      await context.addInitScript(INIT);
      await context.addInitScript((obj) => { for (const [k, v] of Object.entries(obj)) window.localStorage.setItem(k, v); }, { [ACH_KEY]: rawAchWithUnknown });
      const dbWritesBefore = report.dbWrites.length; const errBefore = report.consoleErrors.length;
      const pageA = await context.newPage(); const pageB = await context.newPage();
      for (const p of [pageA, pageB]) {
        p.on('console', (m) => { if (m.type() === 'error' && !/Supabase/.test(m.text())) report.consoleErrors.push(m.text().slice(0, 300)); });
        p.on('pageerror', (e) => report.consoleErrors.push(String(e).slice(0, 300)));
        // eslint-disable-next-line no-await-in-loop
        await p.route('**/rest/v1/**', (route) => { const m = route.request().method(); if (!['GET', 'HEAD', 'OPTIONS'].includes(m)) { report.dbWrites.push('BLOCKED ' + m); report.blockedWrites += 1; return route.abort(); } return route.continue(); });
      }
      await Promise.all([pageA.goto(SITE_URL, { waitUntil: 'domcontentloaded' }), pageB.goto(SITE_URL, { waitUntil: 'domcontentloaded' })]);
      await Promise.all([pageA.getByRole('button', { name: /보스 변경/ }).waitFor({ timeout: 15000 }), pageB.getByRole('button', { name: /보스 변경/ }).waitFor({ timeout: 15000 })]);
      await sleep(600);
      const both = await Promise.all([pageA, pageB].map((p) => p.evaluate(({ ACH_KEY, ACH_BACKUP }) => ({ key: localStorage.getItem(ACH_KEY), backup: localStorage.getItem(ACH_BACKUP) }), { ACH_KEY, ACH_BACKUP })));
      report.details.liveMultiTab = { backupEqualsRaw: both.every((x) => x.backup === rawAchWithUnknown), keyUnchanged: both.every((x) => x.key === rawAchWithUnknown), dbWrites: report.dbWrites.length - dbWritesBefore, newErrors: report.consoleErrors.length - errBefore };
      report.checks.liveMultiTabBackupRace = both.every((x) => x.backup === rawAchWithUnknown) && both.every((x) => x.key === rawAchWithUnknown) && report.dbWrites.length === dbWritesBefore && report.consoleErrors.length === errBefore;
      await context.close();
    }
    // (e) 미러 전투 화면 스크린숏 + 라이브 MirrorBattle 청크 SHA-256(로컬 릴리스 빌드와 비교)
    {
      const { context, page, track } = await newPage({ width: 1280, height: 900 });
      await page.goto(SITE_URL, { waitUntil: 'networkidle' });
      await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 20000 });
      await page.getByRole('button', { name: /보스 변경/ }).click();
      await page.getByText('보스 선택').waitFor({ timeout: 10000 });
      await page.locator('button', { hasText: '미러' }).first().click();
      await sleep(120);
      await page.getByRole('button', { name: /보스전 도전/ }).click();
      await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 15000 });
      await sleep(80);
      await page.getByRole('button', { name: '전투 시작' }).click();
      await sleep(700);
      const mirrorText = await page.locator('body').innerText();
      report.checks.liveMirrorEnter = mirrorText.includes('거울의 수호자 미러') && !/glitch|글리치/i.test(mirrorText);
      await shot(page, '08-mirror-battle-beta641');
      const mirrorChunk = track.js.find((p) => /\/assets\/MirrorBattle-[A-Za-z0-9_-]+\.js$/.test(p));
      if (mirrorChunk) {
        const txt = await (await fetch(ORIGIN + mirrorChunk)).text();
        const sha = createHash('sha256').update(txt).digest('hex');
        const localFile = readdirSync(join(process.cwd(), 'dist', 'assets')).find((f) => f.startsWith('MirrorBattle-') && f.endsWith('.js'));
        const localTxt = localFile ? readFileSync(join(process.cwd(), 'dist', 'assets', localFile), 'utf8') : null;
        const localSha = localTxt !== null ? createHash('sha256').update(localTxt).digest('hex') : null;
        // 사이트별 index 청크 해시 참조(./index-XXXXXXXX.js)만 다르므로 해시 참조를 정규화해 바이트 동일성 비교
        const norm = (t) => t.replace(/[A-Za-z0-9_-]{8}\.js/g, 'HASH.js');
        const normalizedEqual = localTxt !== null && norm(txt) === norm(localTxt);
        report.details.liveMirrorChunk = { live: mirrorChunk, bytes: Buffer.byteLength(txt), sha256: sha, localFile, localSha256: localSha, equalsLocal: sha === localSha, normalizedEqual };
        report.checks.liveMirrorChunkVerified = normalizedEqual;
      } else {
        report.checks.liveMirrorChunkVerified = false;
      }
      await context.close();
    }
  }

  // 종합
  report.checks.dbWritesZero = report.dbWrites.length === 0 && report.blockedWrites === 0;
  const required = [
    'http200', 'titleHas641', 'titleNo640', 'titleNoGlitch', 'bundleHas641', 'patchTopVersion', 'patchTitle', 'patchTag', 'patchDate', 'patchItems',
    'patchItemCount40', 'patchPrevDateKept', 'patchLazySingle', 'roster4', 'rosterNoGlitch', 'gearEnter', 'gearImpossibleS1Seq', 'gearCanvas480',
    'gearNormalEnter', 'reenterNoExtraCanvas', 'practiceGearRotor', 'audioSizes', 'mirrorDuration5935', 'gearDuration87',
    'noConsoleErrorsDesktop', 'noFailedRequestsDesktop', 'mobileNoOverflowTitle', 'mobileNoOverflowRoster', 'mobileNoOverflowBattle',
    'mobileCanvas358', 'mobileBattleEnter', 'localRecordRestore', 'liveHiddenAchievementRestore', 'liveRecordRestore',
    'liveBackupCreatedNotice', 'liveBackupKeyUntouched', 'liveBackupFailureNotice', 'liveMultiTabBackupRace', 'liveMirrorEnter', 'liveMirrorChunkVerified', 'dbWritesZero',
  ];
  report.required = required;
  report.failed = required.filter((k) => !report.checks[k]);
  report.ok = report.failed.length === 0;
  report.finishedAt = new Date().toISOString();
  writeFileSync(join(OUT, 'live-qa.json'), JSON.stringify(report, null, 2));
  console.log(SITE, JSON.stringify({ ok: report.ok, failed: report.failed, checksPass: required.filter((k) => report.checks[k]).length + '/' + required.length, dbWrites: report.dbWrites.length, dbGets: report.dbGets, consoleErrors: report.consoleErrors.slice(0, 3), failedRequests: report.failedRequests.slice(0, 3), shots: report.shots.length }));
} catch (e) {
  report.error = String(e).slice(0, 500);
  report.ok = false;
  writeFileSync(join(OUT, 'live-qa.json'), JSON.stringify(report, null, 2));
  console.error(SITE, 'ERROR', String(e).slice(0, 600));
  process.exitCode = 1;
}
await browser.close();
