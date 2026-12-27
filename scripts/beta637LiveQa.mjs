/**
 * Beta 6.3.7 라이브 검증 (GitHub Pages / Vercel, 실제 배포본) — GPT CMD-20261225-017 P3 라이브 스모크 15항목.
 *
 * 실행
 *   QA_SITE=pages  node scripts/beta637LiveQa.mjs   (기본 · https://surerjw.github.io/BBS/)
 *   QA_SITE=vercel node scripts/beta637LiveQa.mjs   (https://bbs-chrono.vercel.app/)
 * 환경: QA_OUT(기본 docs/data/beta-637/live[/vercel]) · QA_URL · QA_RELEASE_TIME(기본 "2026.12.28 02:43 KST") · QA_HEADFUL=1
 *
 * 검증 15항목:
 *  1. 타이틀 `Beta 6.3.7` · index 번들 `Beta 6.3.7` 포함
 *  2. 패치노트 최상단 Beta 6.3.7 「크로노 전투 진행 및 기록 표시 개선」 · 태그 `버그 수정` · KST 시각(`2026.12.28 02:43 KST`) · 승인 4항 원문
 *     · 기존 37개 유지(총 38개) · Beta 6.3.6(`2026.12.25 11:42 KST`)·6.3.5(09:25)·6.3.4(07:49)·6.3.3(06:19) 소급 없음
 *  3. 패치노트 지연 로딩(PatchNotesModal 청크 요청 0 → 최초 열기 1회 → 재열기 누적 1회)
 *  4. 4보스 로스터·초상화 정상 · Glitch 미포함
 *  5. (실시간) 크로노 무한모드 진입 HUD(v2 기록: 도달 1사이클 1단계·최고 2사이클 3단계, 구 기준 없음) + v1 기록 `· 구 기준` 구분
 *     (2사이클+ 정확성은 scripts/beta637ChronoLiveVirtualQa.mjs hud로 상세 검증)
 *  6. 과거 v1·현재 v2 기록 표시 구분 (title/HUD)
 *  7. 일반 난이도 반격 후 전환 중 탄환 0 (실시간 observeTransition)
 *  8. 불가능 난이도 반격 후 전환 중 탄환 0
 *  9. 다음 공격 정상 시작 (~900ms 후 patternTick 1)
 * 10. 중복 반격·일시정지 복원 (virtual modes/pause 상세 · 실시간 반격 1회 소비)
 * 11. 기존 반격 UI(스프라이트 캐시·완벽 전환·게이지) 4보스 정상
 * 12. 크로노·기어 나이트·보이드·미러 전투 진입 · 아레나/렌더링 캐시 · BGM
 * 13. 모바일 390×844 넘침 0 · 터치 반격 · 설정 · 음원 5트랙 · 로컬 기록 복원
 * 14. 콘솔·페이지 오류 0 · 실패 요청 0
 * 15. 운영 DB 쓰기 0 · Glitch 미포함
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SITE = process.env.QA_SITE ?? 'pages';
const SITE_URL = process.env.QA_URL ?? (SITE === 'vercel' ? 'https://bbs-chrono.vercel.app/' : 'https://surerjw.github.io/BBS/');
const OUT = process.env.QA_OUT ?? (SITE === 'vercel' ? join('docs', 'data', 'beta-637', 'live', 'vercel') : join('docs', 'data', 'beta-637', 'live'));
const HEADFUL = process.env.QA_HEADFUL === '1';
const SITE_URL_ORIGIN = new globalThis.URL(SITE_URL).origin;

const EXPECT_RELEASE_TIME = process.env.QA_RELEASE_TIME ?? '2026.12.28 02:43 KST';
const PATCH_DATE_RE = /^2026\.12\.28 \d{2}:\d{2} KST$/;
const EXPECT_PATCH_VERSION = 'Beta 6.3.7';
const EXPECT_PATCH_TITLE = '크로노 전투 진행 및 기록 표시 개선';
const PATCH_ITEMS = [
  '크로노 무한모드에서 현재 도달한 사이클·단계가 잘못 표시되던 문제를 수정했습니다.',
  '반격 성공 후 다음 공격을 준비하는 동안 이전 공격이 의도치 않게 생성되던 문제를 수정했습니다.',
  '기존 공격 패턴 수치와 무한모드 난이도 구조는 변경되지 않았습니다.',
  '기존 음원과 저장된 최고 기록은 그대로 유지됩니다.',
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
  window.__labelCalls = [];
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
  // 반격 라벨 호출 기록 — 스프라이트 캐시 drawImage(비표시 60~140×20~80 캔버스) / fillText 폴백
  const proto = CanvasRenderingContext2D.prototype;
  const origFT = proto.fillText;
  proto.fillText = function (text, x, y, ...rest) {
    if (text === '반격 타이밍' || text === '지금이다!') {
      const m = this.getTransform();
      window.__labelCalls.push({ kind: 'fillText', text, alpha: this.globalAlpha, comp: this.globalCompositeOperation, m: [m.a, m.b, m.c, m.d, m.e, m.f], off: this.canvas?.width === 480 && this.canvas?.height === 480 && !this.canvas?.isConnected, at: Math.round(performance.now()) });
    }
    return origFT.call(this, text, x, y, ...rest);
  };
  const origDI = proto.drawImage;
  proto.drawImage = function (src, ...rest) {
    try {
      if (src && src.tagName === 'CANVAS' && !src.isConnected && src.width >= 60 && src.width <= 140 && src.height >= 20 && src.height <= 80) {
        const m = this.getTransform();
        window.__labelCalls.push({ kind: 'drawImage', sprite: [src.width, src.height], alpha: this.globalAlpha, comp: this.globalCompositeOperation, m: [m.a, m.b, m.c, m.d, m.e, m.f], at: Math.round(performance.now()) });
      }
    } catch { /* noop */ }
    return origDI.call(this, src, ...rest);
  };
  const classify = (c) => {
    if (!c || typeof c !== 'object') return null;
    if (Array.isArray(c.bullets) && c.boss && c.player && typeof c.tick === 'number' && Array.isArray(c.particles) && 'rampageActive' in c && !c.engine && !c.gk) return { boss: 'chrono', tick: c.tick };
    if (c.gk && c.player && Array.isArray(c.particles) && 'enhancedSlash' in c) return { boss: 'gearknight', tick: c.tick };
    if (c.engine && c.player && Array.isArray(c.patterns)) return { boss: 'void', tick: c.tick };
    if (c.program && typeof c.clock === 'number' && Array.isArray(c.particles) && !c.boss && !c.engine && !c.gk) return { boss: 'mirror', tick: c.tick };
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
            const s = ms.current;
            const c = canvas.getBoundingClientRect();
            const rect = { x: Math.round(c.x), y: Math.round(c.y), w: Math.round(c.width), h: Math.round(c.height) };
            const floats = Array.isArray(s.floats) ? s.floats.map((f) => f.text) : [];
            if (st.boss === 'mirror') {
              const r = window.__mirrorBattle?.read?.() ?? {};
              return { ...st, overlay: r.overlay ?? null, counterTimer: s.counterTimer, bossHits: r.hits ?? null, stage: r.stage ?? null, cycle: r.cycle ?? null, playerHp: r.hp ?? null, bossHp: null, floats, transitionFrames: s.transitionFrames ?? null, canvases: [...document.querySelectorAll('canvas')].map((x) => ({ w: x.width, h: x.height })), canvasRect: rect };
            }
            return { ...st, overlay: s.overlay ?? null, counterTimer: s.counterTimer ?? null, bossHits: s.bossHits ?? null, bossHp: s.boss?.hp ?? null, playerHp: s.playerHp ?? null, stage: s.stageNo ?? s.stage ?? null, cycle: s.cycle ?? null, turn: s.turn ?? null, floats, transitionFrames: s.transitionFrames ?? null, bullets: Array.isArray(s.bullets) ? s.bullets.length : null, blades: Array.isArray(s.boss?.blades) ? s.boss.blades.length : null, patternTick: s.boss?.patternTick ?? null, attackKind: s.boss?.attackKind ?? null, attackTimer: s.boss?.attackTimer ?? null, attackDuration: s.boss?.attackDuration ?? s.attackDuration ?? null, canvases: [...document.querySelectorAll('canvas')].map((x) => ({ w: x.width, h: x.height })), canvasRect: rect };
          }
        }
        hook = hook.next;
        hidx += 1;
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
    let ringTotal = 0; let ringGold = 0; let nonTransparent = 0;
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
      center: at(240, 240),
      borderGold: isGold(at(240, 1)) || isGold(at(240, 2)) || isGold(at(240, 478)) || isGold(at(1, 240)) || isGold(at(478, 240)),
      cornerDecoTopLeft: at(3, 12), cornerDecoTopLeft2: at(12, 3), cornerDecoBottomRight: at(477, 468),
      ringGold, ringTotal, dataUrl: c.toDataURL('image/png'),
    };
  };
  window.__qaCounterPixels = () => {
    const c = [...document.querySelectorAll('canvas')].find((x) => x.width === 480 && x.height === 480);
    if (!c) return null;
    const d = c.getContext('2d').getImageData(0, 0, 480, 480).data;
    const px = (x, y) => { const k = (y * 480 + x) * 4; return [d[k], d[k + 1], d[k + 2]]; };
    let labelBright = 0;
    for (let y = 412; y < 444; y += 1) for (let x = 200; x < 282; x += 1) { const p = px(x, y); if (p[0] + p[1] + p[2] > 380) labelBright += 1; }
    const band = px(258, 448); const track = px(115, 448);
    return { labelBright, band, bandSum: band[0] + band[1] + band[2], track, trackSum: track[0] + track[1] + track[2] };
  };
  window.__labelCalls = [];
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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha16 = async (s) => {
  const { createHash } = await import('node:crypto');
  return s ? createHash('sha256').update(s).digest('hex').slice(0, 16) : null;
};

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
  await page.waitForTimeout(600);
}

async function leaveWithoutRecord(page) {
  await page.getByRole('button', { name: '타이틀로' }).first().click();
  const armed = page.getByRole('button', { name: '기록 없이 나가기' });
  if (await armed.count()) await armed.first().click();
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(400);
}

async function openMirrorCounterPractice(page) {
  await page.getByRole('button', { name: /패턴 연습/ }).click();
  await page.getByRole('heading', { name: '패턴 연습' }).waitFor({ timeout: 10000 });
  await page.getByRole('button', { name: '미러', exact: true }).click();
  await page.waitForTimeout(80);
  await page.getByRole('button', { name: /반격 타이밍만 연습/ }).click();
  await page.waitForTimeout(60);
  await page.getByRole('button', { name: /기본형/ }).first().click();
  const start = page.getByRole('button', { name: /연습 시작|전투 시작/ }).first();
  await start.waitFor({ timeout: 15000 });
  await page.waitForTimeout(60);
  await start.click();
  await page.waitForTimeout(60);
}

const qa = (page) => page.evaluate(() => ({ ...window.__qa }));
const resetCalls = (page) => page.evaluate(() => { window.__labelCalls = []; });
const getCalls = (page) => page.evaluate(() => window.__labelCalls.slice());
const state = (page) => page.evaluate(() => window.__qaState());

async function waitPlayerTurn(page, timeoutMs = 60000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const st = await state(page);
    if (st && st.overlay === 'playerTurn') return { ms: Date.now() - t0, state: st };
    await sleep(15);
  }
  return { ms: Date.now() - t0, state: null };
}
async function waitCounterAtMost(page, maxTimer, timeoutMs = 8000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const st = await state(page);
    if (st && st.overlay === 'playerTurn' && typeof st.counterTimer === 'number' && st.counterTimer <= maxTimer) return st;
    if (st && st.overlay !== 'playerTurn') return st;
    await sleep(8);
  }
  return await state(page);
}
async function observeTransition(page, maxMs = 2200) {
  // 반격 성공 직후(전환 대기 900ms)부터 다음 공격 첫 스폰까지의 실제 rAF 상태 표본.
  const t0 = Date.now();
  const samples = [];
  let nextAttack = null;
  while (Date.now() - t0 < maxMs) {
    const st = await state(page);
    if (!st) break;
    const rec = { t: Date.now() - t0, overlay: st.overlay, bullets: st.bullets ?? null, blades: st.blades ?? null, patternTick: st.patternTick ?? null, attackKind: st.attackKind ?? null, attackTimer: st.attackTimer ?? null, attackDuration: st.attackDuration ?? null, bossHits: st.bossHits ?? null, floats: st.floats ?? null };
    samples.push(rec);
    if (!nextAttack && rec.patternTick != null && rec.patternTick <= 3) nextAttack = rec;
    if (nextAttack && rec.t - nextAttack.t > 300) break;
    await sleep(8);
  }
  const waitSamples = nextAttack ? samples.filter((s) => s.t < nextAttack.t) : samples;
  return {
    waitSampleCount: waitSamples.length,
    maxBulletsDuringWait: waitSamples.reduce((m, s) => Math.max(m, s.bullets ?? 0), 0),
    maxBladesDuringWait: waitSamples.reduce((m, s) => Math.max(m, s.blades ?? 0), 0),
    waitPatternTickValues: [...new Set(waitSamples.map((s) => s.patternTick))].slice(0, 20),
    waitBulletsValues: [...new Set(waitSamples.map((s) => s.bullets))].slice(0, 20),
    waitOverlayValues: [...new Set(waitSamples.map((s) => s.overlay))].slice(0, 10),
    nextAttack,
    nextAttackMs: nextAttack?.t ?? null,
    bulletsAtStageStart: nextAttack?.bullets ?? null,
    bladesAtStageStart: nextAttack?.blades ?? null,
    samples: samples.slice(0, 140),
  };
}
async function pressSpace(page) {
  await page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', cancelable: true }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
  });
}
function summarizeCalls(calls) {
  const main = calls.filter((c) => !c.off);
  const sprites = {}; const alt = {};
  for (const c of main) {
    if (c.kind === 'drawImage') sprites[c.sprite.join('x')] = (sprites[c.sprite.join('x')] ?? 0) + 1;
    else alt[c.text] = (alt[c.text] ?? 0) + 1;
  }
  return {
    mainCalls: main.length, sprites, alt,
    allStateOk: main.length > 0 && main.every((c) => c.alpha === 1 && c.comp === 'source-over' && c.m.join(',') === '1,0,0,1,0,0'),
    offscreenBuilds: calls.filter((c) => c.off).length,
  };
}

async function runBossCounter(page, boss, opts = {}) {
  await resetCalls(page);
  const reached = await waitPlayerTurn(page, opts.timeout ?? 45000);
  if (!reached.state) return { boss, reached: null };
  // 일반 구간 (timer > 140): 라벨 '반격 타이밍' + 게이지 샘플
  const normal = await waitCounterAtMost(page, 240, 2000); // 창 시작 근처
  const normalPix = await page.evaluate(() => window.__qaCounterPixels());
  await sleep(250);
  const normalCalls = summarizeCalls(await getCalls(page));
  if (opts.shotNormal) await shot(page, opts.shotNormal);
  // 완벽 구간 (timer ≤ 121): '지금이다!' 전환 + 게이지 완벽 밴드 밝아짐
  const atPerfect = await waitCounterAtMost(page, 118, 6000);
  await sleep(40);
  const perfectPix = await page.evaluate(() => window.__qaCounterPixels());
  const perfectCalls = summarizeCalls(await getCalls(page));
  const before = await state(page);
  let after = before; let pressInfo = null;
  let transition = null;
  if (opts.press === 'perfect') {
    if (before && before.overlay === 'playerTurn') {
      await pressSpace(page);
      if (opts.observeTransition) transition = await observeTransition(page);
      else await sleep(220);
      after = await state(page);
    }
    pressInfo = { pressedAtTimer: before?.counterTimer ?? null, before: { overlay: before?.overlay, bossHits: before?.bossHits, bossHp: before?.bossHp, stage: before?.stage }, after: { overlay: after?.overlay, bossHits: after?.bossHits, bossHp: after?.bossHp, stage: after?.stage, floats: after?.floats, transitionFrames: after?.transitionFrames } };
    if (opts.shotHit) await shot(page, opts.shotHit);
  } else if (opts.press === 'miss') {
    const t0 = Date.now(); let st = before;
    while (Date.now() - t0 < 6000) { st = await state(page); if (st && st.overlay !== 'playerTurn') break; await sleep(40); }
    after = st;
    pressInfo = { pressed: false, before: { overlay: before?.overlay, counterTimer: before?.counterTimer }, after: { overlay: after?.overlay, counterTimer: after?.counterTimer }, waitMs: Date.now() - t0 };
    if (opts.shotMiss) await shot(page, opts.shotMiss);
  }
  const allCalls = summarizeCalls(await getCalls(page));
  return {
    boss, reached: { ms: reached.ms, state: reached.state },
    normalTimer: normal?.counterTimer ?? null, atPerfectTimer: atPerfect?.counterTimer ?? null,
    normalPix, perfectPix, normalCalls, perfectCalls, allCalls, pressInfo, transition,
  };
}

try {
  mkdirSync(OUT, { recursive: true });

  // ── 실행 1: 콜드 로딩·버전·패치노트·동적 로딩·로스터·초상화 ────────────────
  {
    const { context, page, track } = await newPage({ width: 390, height: 844 });
    const run = { label: 'title-patch-roster-portraits-coldload' };
    const response = await page.goto(SITE_URL, { waitUntil: 'domcontentloaded' });
    report.httpStatus = response?.status() ?? null;
    run.httpStatus = report.httpStatus;
    await page.locator('span', { hasText: /Beta \d+\.\d+\.\d+/ }).first().waitFor({ state: 'attached', timeout: 30000 });
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 30000 });
    await sleep(700);
    run.versionText = (await page.locator('span', { hasText: /Beta \d+\.\d+\.\d+/ }).last().textContent().catch(() => ''))?.trim() ?? '';
    run.titleHasGlitchText = await page.evaluate(() => /글리치|glitch/i.test(document.body.innerText));
    run.glitchHook = await page.evaluate(() => typeof window.__glitchBattle !== 'undefined');
    run.titlePortrait = await page.evaluate(() => {
      const c = document.querySelector('canvas');
      if (!c) return null;
      let nonEmpty = 0;
      try { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4 * 17) if (d[i] > 0) nonEmpty += 1; } catch { /* noop */ }
      const r = c.getBoundingClientRect();
      return { width: c.width, height: c.height, visible: r.width > 0 && r.height > 0, nonEmptySamples: nonEmpty };
    });
    await shot(page, '01-title-beta637');
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await sleep(300);
    await shot(page, '01b-title-beta637-version');
    await page.evaluate(() => window.scrollTo(0, 0));
    await sleep(200);
    await sleep(2200);
    run.patchChunkRequestsBeforeOpen = [...track.patchChunkRequests];
    run.patchChunkResourceBeforeOpen = await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name.replace(location.origin, '')).filter((n) => /PatchNotesModal-[A-Za-z0-9_-]+\.js/.test(n)));
    run.bundle = await page.evaluate(async () => {
      const scripts = Array.from(document.querySelectorAll('script[src]')).map((s) => s.getAttribute('src'));
      let text = '';
      for (const src of scripts) { try { const r = await fetch(src); if (r.ok) text += await r.text(); } catch { /* ignore */ } }
      const res = performance.getEntriesByType('resource').map((r) => ({ name: r.name.replace(location.origin, ''), decodedBodySize: r.decodedBodySize, transferSize: r.transferSize }));
      const idx = res.find((r) => /\/assets\/index-[A-Za-z0-9_-]+\.js$/.test(r.name)) ?? null;
      return { scripts, indexResource: idx, textLength: text.length, hasBeta637: text.includes('Beta 6.3.7'), hasBestKey: text.includes('clocktower.records.best.v1'), hasGlitch: /glitch|글리치/i.test(text) };
    });
    await page.getByRole('button', { name: /패치노트/ }).first().click();
    await page.waitForFunction(() => { const d = document.querySelector('[role="dialog"]'); return d && d.querySelector('#patch-notes-title') && (d.innerText || '').includes('업데이트 소식'); }, null, { timeout: 15000 });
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
    run.patchTag = (await page.locator('article').first().locator('span').filter({ hasText: '버그 수정' }).count()) > 0;
    run.patchArticleText = articles[0]?.text ?? '';
    run.patchItems = PATCH_ITEMS.map((it) => run.patchArticleText.includes(it));
    run.patchHasArbitraryNumbers = /\d+\s*%|단축|배 빨라|배 줄/.test(run.patchArticleText);
    run.patchVersionList = articles.map((a) => a.version);
    run.patchPrevEntry = articles[1] ? { version: articles[1].version, date: articles[1].date, title: articles[1].title } : null;
    run.patchPrevNoRetroactive = articles[1]?.version === 'Beta 6.3.6' && articles[1]?.date === '2026.12.25 11:42 KST' && articles[1]?.title === '반격 타이밍 UI 렌더링 최적화' && articles[2]?.version === 'Beta 6.3.5' && articles[2]?.date === '2026.12.25 09:25 KST' && articles[3]?.version === 'Beta 6.3.4' && articles[3]?.date === '2026.12.25 07:49 KST' && articles[4]?.version === 'Beta 6.3.3' && articles[4]?.date === '2026.12.25 06:19 KST';
    run.patchPrevCount = articles.length - 1;
    await shot(page, '02-patch-notes-beta637');
    const closeBtn = page.locator('button[aria-label="패치노트 닫기"]').first();
    if ((await closeBtn.count()) && (await closeBtn.isVisible())) await closeBtn.click(); else await page.keyboard.press('Escape');
    await sleep(300);
    run.patchClosed = (await page.locator('[role="dialog"]').count()) === 0;
    await page.getByRole('button', { name: /패치노트/ }).first().click();
    await page.waitForFunction(() => { const d = document.querySelector('[role="dialog"]'); return d && d.querySelector('#patch-notes-title'); }, null, { timeout: 15000 });
    run.patchChunkRequestsAfterReopen = track.patchChunkRequests.length;
    run.patchReopened = (await page.locator('[role="dialog"] article').count()) === run.patchArticleCount;
    await shot(page, '02b-patch-notes-reopen-beta637');
    await page.keyboard.press('Escape');
    await sleep(300);
    run.patchReopenClosed = (await page.locator('[role="dialog"]').count()) === 0;
    run.patchChunkText = await page.evaluate(async () => {
      const entry = performance.getEntriesByType('resource').find((r) => /\/assets\/PatchNotesModal-[A-Za-z0-9_-]+\.js/.test(r.name));
      if (!entry) return null;
      try {
        const r = await fetch(entry.name); const t = await r.text();
        return { url: entry.name.replace(location.origin, ''), bytes: t.length, hasVersion: t.includes('Beta 6.3.7'), hasTitle: t.includes('크로노 전투 진행 및 기록 표시 개선'), hasDate: t.includes('2026.12.28 02:43 KST'), hasGlitch: /glitch|글리치/i.test(t) };
      } catch (e) { return { error: String(e) }; }
    });
    await page.getByRole('button', { name: /보스 변경/ }).click();
    await page.getByText('보스 선택').waitFor({ timeout: 10000 });
    await sleep(300);
    run.rosterTexts = await page.evaluate(() => Array.from(document.querySelectorAll('button')).map((b) => (b.textContent ?? '').replace(/\s+/g, ' ').trim()).filter((t) => ['크로노', '기어 나이트', '보이드', '미러', '글리치', 'Glitch'].some((n) => t.includes(n))));
    run.rosterHasGlitch = await page.evaluate(() => /글리치|glitch/i.test(document.body.innerText));
    run.rosterBossNames = ['크로노', '기어 나이트', '보이드', '미러'].filter((n) => (run.rosterTexts ?? []).some((t) => t.includes(n)));
    run.rosterCount = (run.rosterBossNames ?? []).length;
    run.rosterPortraits = await page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll('button')).filter((b) => b.querySelector('canvas') && /크로노|기어 나이트|보이드|미러/.test(b.textContent ?? ''));
      return cards.map((b) => {
        const c = b.querySelector('canvas');
        let nonEmpty = 0;
        try { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4 * 17) if (d[i] > 0) nonEmpty += 1; } catch { /* noop */ }
        const r = c.getBoundingClientRect();
        return { name: (b.querySelector('h2')?.textContent ?? '').replace(/\s+/g, ' ').trim(), width: c.width, height: c.height, visible: r.width > 0 && r.height > 0, nonEmptySamples: nonEmpty };
      });
    });
    await shot(page, '03-boss-roster-beta637');
    report.runs.push(run);
    await context.close();
  }

  // ── 실행 2: 4보스 반격 UI — 라벨 스프라이트 캐시 · 완벽 전환 · 성공/실패 ─────
  {
    const { context, page } = await newPage({ width: 1280, height: 800 });
    const run = { label: 'counter-ui-4bosses', bosses: {} };
    await page.goto(SITE_URL, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 30000 });
    await sleep(200);

    // 미러(반격 타이밍만 연습) — 완벽 반격 성공
    await openMirrorCounterPractice(page);
    run.bosses.mirror = await runBossCounter(page, 'mirror', { press: 'perfect', shotNormal: '04-mirror-counter-beta637', shotHit: '05-mirror-counter-perfect-hit-beta637' });
    await leaveWithoutRecord(page);

    // 크로노 — 완벽 반격 성공
    await selectBoss(page, '크로노');
    await enterBattle(page);
    run.bosses.chrono = await runBossCounter(page, 'chrono', { press: 'perfect', observeTransition: true, shotNormal: '06-chrono-counter-beta637', shotHit: '07-chrono-counter-perfect-hit-beta637' });
    await leaveWithoutRecord(page);

    // 기어 나이트 — 완벽 반격 성공
    await selectBoss(page, '기어 나이트');
    await enterBattle(page);
    run.bosses.gearknight = await runBossCounter(page, 'gearknight', { press: 'perfect', shotNormal: '08-gearknight-counter-beta637', shotHit: '09-gearknight-counter-perfect-hit-beta637' });
    await leaveWithoutRecord(page);

    // 보이드 — 무입력 실패(miss)
    await selectBoss(page, '보이드');
    await enterBattle(page);
    run.bosses.void = await runBossCounter(page, 'void', { press: 'miss', shotNormal: '10-void-counter-beta637' });
    await leaveWithoutRecord(page);

    // 크로노 불가능 — 첫 반격(완벽) 후 전환 관찰(대기 중 탄환·검격 0 · 다음 공격 정상 시작)
    await selectBoss(page, '크로노', '불가능');
    await enterBattle(page);
    run.bosses.chronoImpossible = await runBossCounter(page, 'chrono', { press: 'perfect', observeTransition: true, timeout: 60000, shotHit: '19-chrono-impossible-transition-beta637' });
    await leaveWithoutRecord(page);

    report.runs.push(run);
    await context.close();
  }

  // ── 실행 3: 모바일 반격 버튼·터치 + 기어 나이트/크로노 렌더링 캐시·재입장 ────
  {
    const { context, page } = await newPage({ width: 390, height: 844 });
    const run = { label: 'mobile-counter-touch-and-render-caches' };
    await page.goto(SITE_URL, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 30000 });
    await sleep(200);

    // 모바일 미러 반격 연습 — 반격 창 터치(pointerdown) 성공
    await openMirrorCounterPractice(page);
    await resetCalls(page);
    const reachedM = await waitPlayerTurn(page, 20000);
    await sleep(300);
    const mPix = await page.evaluate(() => window.__qaCounterPixels());
    const mView = await page.evaluate(() => ({ innerWidth: window.innerWidth, scrollWidth: document.documentElement.scrollWidth, scrollHeight: document.documentElement.scrollHeight, innerHeight: window.innerHeight }));
    await shot(page, '11-mobile-mirror-counter-beta637');
    const beforeTap = await state(page);
    await waitCounterAtMost(page, 112, 6000);
    const tapAt = await state(page);
    if (tapAt && tapAt.overlay === 'playerTurn') {
      await page.evaluate(() => {
        const canvas = [...document.querySelectorAll('canvas')].find((x) => x.width === 480 && x.height === 480);
        canvas.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 9, isPrimary: true }));
      });
      await sleep(220);
    }
    const afterTap = await state(page);
    await shot(page, '12-mobile-counter-tap-beta637');
    run.mobileMirror = { reached: reachedM, pixels: mPix, view: mView, beforeTap: { overlay: beforeTap?.overlay, hits: beforeTap?.bossHits }, tapAt: { overlay: tapAt?.overlay, timer: tapAt?.counterTimer }, afterTap: { overlay: afterTap?.overlay, hits: afterTap?.bossHits, floats: afterTap?.floats, transitionFrames: afterTap?.transitionFrames }, calls: summarizeCalls(await getCalls(page)), canvasRect: afterTap?.canvasRect };
    await leaveWithoutRecord(page);

    // 기어 나이트(불가능) 첫 진입 → 아레나 캐시·전투 진행 → 재입장 추가 캔버스 0
    await selectBoss(page, '기어 나이트', '불가능');
    const q0 = await qa(page);
    await enterBattle(page);
    const stA = await state(page);
    const arenaA = await page.evaluate(() => window.__qaArena());
    const shaA = await sha16(arenaA?.dataUrl ?? null);
    await sleep(500);
    const stB = await state(page);
    const arenaB = await page.evaluate(() => window.__qaArena());
    const shaB = await sha16(arenaB?.dataUrl ?? null);
    const q1 = await qa(page);
    run.gearknight = {
      stateA: stA ? { tick: stA.tick, overlay: stA.overlay } : null, stateB: stB ? { tick: stB.tick, overlay: stB.overlay } : null,
      tickAdvanced: !!stA && !!stB && stB.tick > stA.tick,
      canvas480: !!stA && stA.canvases?.some((c) => c.w === 480 && c.h === 480),
      canvasRect: stA?.canvasRect ?? null,
      arenaA: arenaA ? { ...arenaA, dataUrl: undefined } : null,
      frameChanged: shaA !== shaB,
      canvasCreateDeltaFirst: q1.canvasCreates - q0.canvasCreates,
      detachedGetCtxDeltaFirst: q1.detachedGetCtx - q0.detachedGetCtx,
    };
    await shot(page, '13-gearknight-battle-beta637');
    await leaveWithoutRecord(page);

    const q2 = await qa(page);
    await selectBoss(page, '기어 나이트', '불가능');
    await enterBattle(page);
    const stC = await state(page);
    const arenaC = await page.evaluate(() => window.__qaArena());
    const q3 = await qa(page);
    run.gearknightReentry = {
      tick: stC?.tick ?? null,
      canvasCreateDelta: q3.canvasCreates - q2.canvasCreates,
      detachedGetCtxDelta: q3.detachedGetCtx - q2.detachedGetCtx,
      arena: arenaC ? { borderGold: arenaC.borderGold, ringGold: arenaC.ringGold, ringTotal: arenaC.ringTotal, nonTransparent: arenaC.nonTransparent, center: arenaC.center } : null,
    };
    await shot(page, '14-gearknight-reentry-beta637');
    await leaveWithoutRecord(page);

    // 크로노 진입 — 아레나 캐시 공유(추가 생성 0) + 전투 진행
    await selectBoss(page, '크로노');
    const q4 = await qa(page);
    await enterBattle(page);
    const stD = await state(page);
    await sleep(400);
    const stE = await state(page);
    const q5 = await qa(page);
    run.chrono = {
      tick: stE?.tick ?? null,
      progressed: !!stD && !!stE && stE.tick > stD.tick,
      canvas480: !!stE && stE.canvases?.some((c) => c.w === 480 && c.h === 480),
      canvasCreateDelta: q5.canvasCreates - q4.canvasCreates,
      detachedGetCtxDelta: q5.detachedGetCtx - q4.detachedGetCtx,
    };
    await leaveWithoutRecord(page);
    report.runs.push(run);
    await context.close();
  }

  // ── 실행 4: 설정·기록 복원·미러/기어 나이트 BGM·5트랙 크기 ─────────────────
  {
    const { context, page, track } = await newPage({ width: 390, height: 844 });
    const run = { label: 'settings-records-bgm-tracks' };
    await page.goto(SITE_URL, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 30000 });
    await sleep(250);

    await page.getByRole('button', { name: '설정 열기' }).first().click();
    await page.waitForFunction(() => { const d = document.querySelector('dialog[open]'); return d && d.querySelector('#settings-title') && (d.innerText || '').includes('SETTINGS'); }, null, { timeout: 10000 });
    run.settingsOpened = true;
    run.settingsText = (await page.locator('dialog[open]').first().innerText()).replace(/\s+/g, ' ').slice(0, 160);
    await shot(page, '15-settings-beta637');
    await page.keyboard.press('Escape');
    await sleep(300);
    run.settingsClosed = (await page.locator('dialog[open]').count()) === 0;

    await page.evaluate(() => {
      const now = new Date().toISOString();
      localStorage.setItem('clocktower.records.best.v1', JSON.stringify({
        schemaVersion: 1, updatedAt: now,
        records: [{
          key: 'chrono:endless:impossible:survival', bossId: 'chrono', mode: 'endless', difficulty: 'impossible', metric: 'survival',
          survivalMs: 42000, survivalSeconds: 42, cycle: 2, stage: 3, reachVersion: 2, hpLeft: 0, outcome: 'defeat',
          achievedAt: now, updatedAt: now, schemaVersion: 1, synced: false, syncId: 'live-qa-beta637', syncedAt: null,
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
    await shot(page, '16-records-restored-beta637');

    // (실시간 HUD) 크로노 무한모드 진입: 도달 1사이클 1단계 · 최고 2사이클 3단계(v2, 구 기준 없음)
    await selectBoss(page, '크로노', '무한');
    await enterBattle(page);
    await sleep(200);
    run.chronoEndlessHudV2 = await page.evaluate(() => {
      const spans = [...document.querySelectorAll('span')].map((e) => (e.textContent ?? '').trim()).filter(Boolean);
      return {
        reach: spans.find((t) => t.startsWith('도달 ')) ?? null,
        best: spans.find((t) => t === '첫 기록에 도전 중' || /^최고 \d+사이클/.test(t)) ?? null,
        cycle: spans.find((t) => t.startsWith('CYCLE ')) ?? null,
        stageLabel: spans.find((t) => /^\d+사이클 · \d+단계$/.test(t)) ?? null,
      };
    });
    await shot(page, '19b-chrono-endless-hud-v2-beta637');
    await leaveWithoutRecord(page);

    // (실시간 기록 구분) 과거 v1 기록(구 기준)을 심고 타이틀 표시 확인
    await page.evaluate(() => {
      const now = new Date().toISOString();
      localStorage.setItem('clocktower.records.best.v1', JSON.stringify({
        schemaVersion: 1, updatedAt: now,
        records: [{
          key: 'chrono:endless:impossible:survival', bossId: 'chrono', mode: 'endless', difficulty: 'impossible', metric: 'survival',
          survivalMs: 523800, survivalSeconds: 523, cycle: 5, stage: 4, reachVersion: 1, hpLeft: 0, outcome: 'defeat',
          achievedAt: '2026-12-20T00:00:00.000Z', updatedAt: '2026-12-20T00:00:00.000Z', schemaVersion: 1, synced: false, syncId: 'live-qa-beta637-v1', syncedAt: null,
        }],
      }));
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /보스전 도전/ }).waitFor({ timeout: 30000 });
    await sleep(300);
    const titleV1 = await page.locator('body').innerText();
    run.recordV1OnTitle = { shown: /구 기준/.test(titleV1), sample: (titleV1.match(/[^\n]*(구 기준|8:43|523)[^\n]*/g) ?? []).slice(0, 3) };
    await shot(page, '16b-records-v1-old-format-beta637');

    // 미러 BGM (재생 시작 길이 59.35초) + 기어 나이트 BGM 재생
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
        const r = await fetch(url, { cache: 'no-store' }); const buf = await r.arrayBuffer();
        let duration = null; const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        if (OAC) { try { const ctx = new OAC(2, 44100, 44100); const decoded = await ctx.decodeAudioData(buf.slice(0)); duration = decoded.duration; } catch { duration = null; } }
        return { url: r.url.replace(location.origin, ''), status: r.status, bytes: buf.byteLength, duration };
      } catch (e) { return { url, error: String(e) }; }
    });
    run.mirrorMp3 = mirrorFetch;
    run.mirrorStarts = await mirrorStartCount();
    report.mirrorAudio = {
      response: mirrorReq, expectedBytes: EXPECT_AUDIO['mirror.mp3'], expectedDuration: EXPECT_MIRROR_DURATION,
      bytesOk: mirrorFetch?.bytes === EXPECT_AUDIO['mirror.mp3'],
      durationOk: typeof mirrorFetch?.duration === 'number' && Math.abs(mirrorFetch.duration - EXPECT_MIRROR_DURATION) < 0.1,
      responseStatusOk: mirrorReq?.status === 200,
      contentLengthOk: mirrorReq?.contentLength === EXPECT_AUDIO['mirror.mp3'],
      startedDurationOk: (await mirrorStartCount()) >= 1,
    };
    await shot(page, '17-mirror-battle-beta637');
    await leaveWithoutRecord(page);

    // 기어 나이트 BGM — 트랙 응답·재생 시작 확인
    const gkStartsBefore = await page.evaluate(() => (window.__qaAudioStarts ?? []).length);
    await selectBoss(page, '기어 나이트', '불가능');
    await enterBattle(page);
    await sleep(1400);
    const gkStartCount = await page.evaluate((n) => (window.__qaAudioStarts ?? []).slice(n), gkStartsBefore);
    const gkReq = report.audioRequests.find((a) => a.url.includes('gearknight.mp3')) ?? null;
    run.gearknightBgm = {
      request: gkReq ? { path: gkReq.path, status: gkReq.status, contentLength: gkReq.contentLength } : null,
      startsAfterEnter: gkStartCount,
      started: gkStartCount.some((s) => s.duration != null),
      contentLengthOk: gkReq?.contentLength === EXPECT_AUDIO['gearknight.mp3'],
      responseStatusOk: gkReq?.status === 200,
    };
    await shot(page, '18-gearknight-battle-beta637');
    await leaveWithoutRecord(page);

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
} catch (error) {
  report.error = String(error?.stack ?? error);
} finally {
  await browser.close();
  report.finishedAt = new Date().toISOString();
  const r1 = report.runs[0] ?? {};
  const r2 = report.runs[1] ?? {};
  const r3 = report.runs[2] ?? {};
  const r4 = report.runs[3] ?? {};
  const b = r2.bosses ?? {};
  const counterOk = (x) => !!x && !!x.reached && x.allCalls?.sprites['94x44'] >= 30 && x.allCalls?.sprites['83x44'] >= 1 && x.allCalls?.allStateOk === true && (x.normalPix?.labelBright ?? 0) >= 30 && (x.perfectPix?.labelBright ?? 0) >= 30;
  const perfectGaugeOk = (x) => !!x && x.perfectPix?.bandSum > x.normalPix?.bandSum;
  const hitOk = (x) => !!x && x.pressInfo?.before?.overlay === 'playerTurn' && x.pressInfo?.after?.overlay === 'transition' && Array.isArray(x.pressInfo?.after?.floats) && x.pressInfo.after.floats.includes('유효타!') && x.pressInfo.after.floats.includes('완벽한 반격!');
  const hitBossHpOk = (x) => !!x && x.pressInfo?.before?.overlay === 'playerTurn' && (x.pressInfo?.after?.bossHits ?? 0) === (x.pressInfo?.before?.bossHits ?? 0) + 1 && (x.pressInfo?.after?.bossHp ?? 0) < (x.pressInfo?.before?.bossHp ?? 0) && x.pressInfo?.after?.overlay !== 'playerTurn';
  const missOk = (x) => !!x && x.pressInfo?.pressed === false && x.pressInfo?.before?.overlay === 'playerTurn' && x.pressInfo?.after?.overlay !== 'playerTurn';
  const mm = r3.mobileMirror ?? {};
  const gk = r3.gearknight ?? {}; const gkRe = r3.gearknightReentry ?? {}; const ch = r3.chrono ?? {};
  const checks = {
    // ① 버전
    version637: r1.versionText === 'Beta 6.3.7',
    // ② 패치노트 문구·KST 시각
    patchTop637: r1.patchVersion === EXPECT_PATCH_VERSION && r1.patchTitle === EXPECT_PATCH_TITLE && r1.patchTag === true && r1.patchHasKstTime === true,
    patchItems4: Array.isArray(r1.patchItems) && r1.patchItems.length === 4 && r1.patchItems.every(Boolean),
    patchNoArbitraryNumbers: r1.patchHasArbitraryNumbers === false,
    patch38Entries: r1.patchArticleCount === 38 && r1.patchPrevCount === 37,
    patchPrevNoRetroactiveTime: r1.patchPrevNoRetroactive === true,
    // ③ 패치노트 지연 로딩·재열기
    patchLazyLoad: (r1.patchChunkRequestsBeforeOpen ?? []).length === 0 && (r1.patchChunkResourceBeforeOpen ?? []).length === 0 && r1.patchChunkRequestsAfterOpen === 1 && r1.patchChunkRequestsAfterReopen === 1 && r1.patchReopened === true && r1.patchClosed === true && r1.patchReopenClosed === true && r1.patchChunkText?.hasVersion === true && r1.patchChunkText?.hasTitle === true && r1.patchChunkText?.hasDate === true,
    // ④ 4보스 로스터·초상화
    rosterPortraits: r1.rosterCount === 4 && r1.rosterHasGlitch === false && Array.isArray(r1.rosterPortraits) && r1.rosterPortraits.length === 4 && r1.rosterPortraits.every((p) => p.visible && p.nonEmptySamples > 0) && Boolean(r1.titlePortrait?.visible) && (r1.titlePortrait?.nonEmptySamples ?? 0) > 0,
    // ⑤ 크로노 반격 UI
    chronoCounterUi: counterOk(b.chrono),
    // ⑥ 기어 나이트 반격 UI
    gearknightCounterUi: counterOk(b.gearknight),
    // ⑦ 보이드 반격 UI
    voidCounterUi: counterOk(b.void),
    // ⑧ 미러 반격 UI
    mirrorCounterUi: counterOk(b.mirror),
    // ⑨ 완벽 반격 안내 전환·게이지
    perfectTransitionAll4: ['chrono', 'gearknight', 'void', 'mirror'].every((k) => (b[k]?.allCalls?.sprites['83x44'] ?? 0) >= 1 && (b[k]?.perfectCalls?.sprites['83x44'] ?? 0) >= 1),
    gaugePerfectBandAll4: ['chrono', 'gearknight', 'void', 'mirror'].every((k) => perfectGaugeOk(b[k])),
    // ⑩ 반격 성공·단계 전환
    mirrorPerfectHit: hitOk(b.mirror),
    chronoPerfectHit: hitBossHpOk(b.chrono),
    gearknightPerfectHit: hitBossHpOk(b.gearknight),
    voidMissTransition: missOk(b.void),
    // ⑤⑥ 실시간 HUD·기록 구분
    chronoEndlessHudRealtime: r4.chronoEndlessHudV2?.reach === '도달 1사이클 1단계' && r4.chronoEndlessHudV2?.best === '최고 2사이클 3단계' && !String(r4.chronoEndlessHudV2?.reach ?? '').includes('구 기준') && !String(r4.chronoEndlessHudV2?.best ?? '').includes('구 기준'),
    recordV1Distinction: r4.recordV1OnTitle?.shown === true,
    // ⑦⑧⑨ 실시간 반격 후 전환: 보통·불가능 모두 대기 중 신규 공격 0 · 새 단계 시작 탄환 0 · 다음 공격 정상 시작
    chronoNormalTransitionClean: !!b.chrono?.transition && b.chrono.transition.maxBulletsDuringWait === 0 && b.chrono.transition.maxBladesDuringWait === 0 && b.chrono.transition.nextAttack != null && b.chrono.transition.bulletsAtStageStart === 0 && b.chrono.transition.nextAttackMs >= 800 && b.chrono.transition.nextAttackMs <= 1800 && (b.chrono.transition.nextAttack?.patternTick ?? 99) <= 3 && Math.abs((b.chrono.transition.nextAttack?.attackTimer ?? -1) - (b.chrono.transition.nextAttack?.attackDuration ?? -2)) <= 1,
    chronoImpossibleTransitionClean: !!b.chronoImpossible?.transition && b.chronoImpossible.transition.maxBulletsDuringWait === 0 && b.chronoImpossible.transition.maxBladesDuringWait === 0 && b.chronoImpossible.transition.nextAttack != null && b.chronoImpossible.transition.bulletsAtStageStart === 0 && b.chronoImpossible.transition.nextAttackMs >= 800 && b.chronoImpossible.transition.nextAttackMs <= 1800 && (b.chronoImpossible.transition.nextAttack?.patternTick ?? 99) <= 3 && Math.abs((b.chronoImpossible.transition.nextAttack?.attackTimer ?? -1) - (b.chronoImpossible.transition.nextAttack?.attackDuration ?? -2)) <= 1 && b.chronoImpossible.transition.nextAttack?.attackKind === 'mixed',
    // ⑪ 크로노·기어 나이트 렌더링 캐시 유지
    gearknightArenaCache: gk.tickAdvanced === true && gk.canvas480 === true && (gk.arenaA?.nonTransparent ?? 0) > 3000 && (gk.arenaA?.center?.[3] ?? 0) === 255 && (gk.arenaA?.ringGold ?? 0) > 60 && gk.arenaA?.borderGold === true && gk.frameChanged === true && (gk.arenaA?.cornerDecoTopLeft?.[0] ?? 0) > 60,
    gearknightReentryNoNewCache: gkRe.detachedGetCtxDelta === 0 && gkRe.tick != null && gkRe.arena?.borderGold === true && (gkRe.arena?.ringGold ?? 60) > 60,
    chronoCacheShared: ch.progressed === true && ch.canvas480 === true && ch.detachedGetCtxDelta === 0,
    // ⑫ 모바일 화면·반격 버튼 정합성
    mobileLayout: (mm.view?.innerWidth ?? 0) === 390 && mm.view?.scrollWidth <= mm.view?.innerWidth && !!mm.canvasRect && Math.abs(mm.canvasRect.w - mm.canvasRect.h) <= 1 && mm.canvasRect.x >= 0 && mm.canvasRect.y >= 0 && mm.canvasRect.x + mm.canvasRect.w <= 390,
    mobileCounterTouch: !!mm.reached?.state && (mm.pixels?.labelBright ?? 0) >= 30 && mm.afterTap?.overlay === 'transition' && Array.isArray(mm.afterTap?.floats) && mm.afterTap.floats.includes('유효타!') && mm.calls?.sprites['94x44'] >= 5 && mm.calls?.allStateOk === true,
    // ⑬ BGM·설정·로컬 기록 복원
    settingsOk: r4.settingsOpened === true && r4.settingsClosed === true,
    recordsOk: r4.recordShownOnTitle === true && r4.recordsReadOk === 1,
    mirrorBgmOk: report.mirrorAudio?.bytesOk === true && report.mirrorAudio?.durationOk === true && report.mirrorAudio?.responseStatusOk === true && report.mirrorAudio?.contentLengthOk === true && report.mirrorAudio?.startedDurationOk === true,
    gearknightBgmOk: r4.gearknightBgm?.started === true && r4.gearknightBgm?.contentLengthOk === true && r4.gearknightBgm?.responseStatusOk === true,
    fiveTracksOk: r4.trackSizes && Object.keys(EXPECT_AUDIO).every((n) => r4.trackSizes[n]?.ok === true),
    // ⑭ 오류·실패 요청 0
    noConsoleErrors: report.consoleErrors.length === 0,
    noFailedRequests: report.failedRequests.length === 0,
    // ⑮ 운영 DB 쓰기 0·Glitch 0
    dbWrites0: report.dbWrites.length === 0,
    glitch0: r1.titleHasGlitchText === false && r1.glitchHook === false && r1.rosterHasGlitch === false && r1.bundle?.hasGlitch === false && r1.bundle?.hasBeta637 === true && r1.patchChunkText?.hasGlitch === false,
  };
  report.checks = checks;
  report.ok = Object.values(checks).every(Boolean) && !report.error;
  writeFileSync(join(OUT, 'result.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify({ ok: report.ok, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k), checks, error: report.error ?? null, site: report.site, httpStatus: report.httpStatus }, null, 2));
}
