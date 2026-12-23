/**
 * CMD-20261223-011 — Glitch 기록 표시 정합성 QA (로컬 dist).
 * 실행:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   QA_PHASE=prefix|verify node scripts/glitchRecordDisplayQa.mjs
 *
 * prefix: 수정 전 재현 — 기어 나이트 무한 기록만 시드한 프로필에서 글리치 보스 카드에 기어 나이트 최고 기록이 표시되는지 확인.
 * verify: 수정 후 검증 —
 *   P0 타이틀: 기록 없음/기어만/글리치만/둘 다/4보스 각자 — 글리치 카드는 무한 기록 영역을 숨기고 다른 보스 기록을 참조하지 않음.
 *   P1 결과 화면: 첫 최고 기록 갱신·생존 시간 표시 / 기존 기록 미달 시 '최고 기록 X' 유지 / 다른 난이도 혼동 0 /
 *      저장 지연(pending) 중 '저장 대기 중' 표시와 다른 탭 우수 기록 수렴 / quota 오류 '이 탭에만 보관 중' / 320px 모바일 배치.
 *   공통: 운영 DB(Supabase) 요청 0 · 콘솔/페이지 오류 0 · 실패 요청 0 · 로컬 외 도메인 0.
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const PHASE = process.env.QA_PHASE ?? 'verify';
const PORT = Number(process.env.QA_PORT ?? (PHASE === 'prefix' ? 4411 : 4412));
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'candidate-c-621-sync-20261223', PHASE === 'prefix' ? 'cmd011-prefix' : 'cmd011-verify');
const ROOT = join(process.cwd(), 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
const KEY = 'clocktower.records.best.v1';
const LOCK_NAME = 'clocktower.records.best.v1';
const BASE = `http://127.0.0.1:${PORT}/BBS/`;
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

function startServer() {
  const server = createServer((req, res) => {
    const url = (req.url ?? '/').split('?')[0];
    const withoutBase = url.startsWith('/BBS/') ? url.slice('/BBS'.length) : url;
    const rel = normalize(decodeURIComponent(withoutBase === '/' || withoutBase === '' ? '/index.html' : withoutBase)).replace(/^\/+/, '');
    const file = join(ROOT, rel);
    readFile(file).then((data) => { res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' }); res.end(data); })
      .catch(() => {
        if (extname(file)) { res.writeHead(404); res.end('not found'); return; }
        readFile(join(ROOT, 'index.html')).then((d) => { res.writeHead(200, { 'content-type': MIME['.html'] }); res.end(d); }).catch(() => { res.writeHead(404); res.end('nf'); });
      });
    void req;
  });
  return new Promise((resolve) => server.listen(PORT, '127.0.0.1', () => resolve(server)));
}

const report = {
  phase: PHASE, startedAt: new Date().toISOString(), checks: [], shots: [],
  consoleErrors: [], failedRequests: [], dbRequests: [], requestHosts: {}, externalRequests: [],
};
let passed = 0; let failed = 0;
function check(name, ok, detail) {
  if (ok) passed += 1; else failed += 1;
  report.checks.push({ name, ok: Boolean(ok), ...(detail === undefined ? {} : { detail }) });
  console.log(`${ok ? '✓' : '✗'} ${name}${detail === undefined ? '' : ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fmtDuration = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return s < 60 ? `${s}초` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
function entry(key, bossId, mode, difficulty, survivalMs, extra = {}) {
  return {
    key, bossId, mode, difficulty, metric: 'survival', survivalMs, survivalSeconds: Math.floor(survivalMs / 1000),
    cycle: 1, stage: 4, reachVersion: 1, hpLeft: 5, outcome: 'victory',
    achievedAt: '2026-12-20T00:00:00.000Z', updatedAt: '2026-12-20T00:00:00.000Z', schemaVersion: 1,
    synced: false, syncId: `seed-${key}`, syncedAt: null, ...extra,
  };
}
const seedFile = (records) => JSON.stringify({ schemaVersion: 1, updatedAt: '2026-12-20T00:00:00.000Z', records });

const server = await startServer();
const browser = await chromium.launch({ headless: true });

async function newCtx(opts = {}) {
  const context = await browser.newContext(opts.mobile
    ? { viewport: { width: 320, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA_ANDROID }
    : { viewport: { width: opts.width ?? 1280, height: opts.height ?? 900 }, deviceScaleFactor: 1 });
  if (opts.initScript) await context.addInitScript(opts.initScript);
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|Failed to load resource|status of 404/.test(m.text())) report.consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => report.consoleErrors.push(String(e)));
  page.on('request', (req) => {
    const url = req.url();
    let host = '(non-http)';
    try { host = new URL(url).host; } catch { /* data:, blob: etc. */ }
    report.requestHosts[host] = (report.requestHosts[host] ?? 0) + 1;
    if (host !== `127.0.0.1:${PORT}`) report.externalRequests.push(`${req.method()} ${url}`);
    if (url.includes('/rest/v1/') || host.includes('supabase.co')) report.dbRequests.push(`${req.method()} ${url.slice(0, 120)}`);
  });
  page.on('response', (res) => {
    const url = res.url();
    if (url.startsWith(`http://127.0.0.1:${PORT}/BBS/`) && res.status() >= 400 && !url.endsWith('favicon.svg') && !url.includes('/audio/')) report.failedRequests.push(`${res.request().method()} ${url} → ${res.status()}`);
  });
  page.on('requestfailed', (req) => { const url = req.url(); if (url.startsWith(`http://127.0.0.1:${PORT}/BBS/`) && !url.includes('/audio/')) report.failedRequests.push(`${req.method()} ${url} · ${req.failure()?.errorText ?? ''}`); });
  await page.route('**/rest/v1/**', (route) => { report.dbRequests.push(`${route.request().method()} ${route.request().url().slice(0, 120)}`); return route.abort(); });
  await page.route('**/*supabase.co/**', (route) => { report.dbRequests.push(`${route.request().method()} ${route.request().url().slice(0, 120)}`); return route.abort(); });
  return { context, page };
}
async function shot(page, name) { await page.screenshot({ path: join(OUT, `${name}.png`), fullPage: false }); report.shots.push(`${name}.png`); }
async function openTitle(page) {
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await sleep(400);
}
async function seedAndReload(page, records) {
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, seedFile(records)]);
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await sleep(400);
}
async function bossCards(page) {
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await sleep(350);
  const text = async (name) => (await page.locator('button', { hasText: name }).first().innerText()).replace(/\s+/g, ' ').trim();
  const cards = {
    chrono: await text('크로노'), gearknight: await text('기어 나이트'), void: await text('보이드'), mirror: await text('미러'), glitch: await text('글리치'),
  };
  return cards;
}
const read = (page) => page.evaluate(() => window.__glitchBattle?.read?.() ?? null);
async function selectGlitchNormal(page) {
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await sleep(300);
  const card = page.locator('button', { hasText: '글리치' }).first();
  await card.scrollIntoViewIfNeeded(); await card.click(); await sleep(300);
  await page.getByRole('button', { name: /^보통/ }).first().click(); await sleep(120);
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 10000 });
}
async function autoPlayGlitch(page, mobile, capMs = 80000) {
  await page.getByRole('button', { name: '전투 시작' }).click();
  await page.getByText(/회피 중/).first().waitFor({ timeout: 10000 });
  const t0 = Date.now();
  while (Date.now() - t0 < capMs) {
    const r = await read(page);
    if (r && (r.overlay === 'victory' || r.overlay === 'defeat')) return r;
    if (r && r.overlay === 'playerTurn') {
      await sleep(180);
      if (mobile) await page.getByRole('button', { name: /공격!/ }).tap().catch(() => page.getByRole('button', { name: /공격!/ }).click());
      else await page.keyboard.press('Space');
      await sleep(160);
    } else await sleep(60);
  }
  return await read(page);
}
const readStore = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), KEY);

try {
  mkdirSync(OUT, { recursive: true });

  if (PHASE === 'prefix') {
    // ── 수정 전 재현: 기어 나이트 무한 기록만 존재 → 글리치 카드에 표시되는지 ──
    const { context, page } = await newCtx();
    await openTitle(page);
    await seedAndReload(page, [
      entry('chrono:normal:easy:survival', 'chrono', 'normal', 'easy', 4321),
      entry('gearknight:endless:impossible:survival', 'gearknight', 'endless', 'impossible', 71_000, { survivalSeconds: 71, cycle: 3, stage: 2, outcome: 'defeat', hpLeft: 0 }),
    ]);
    const cards = await bossCards(page);
    report.prefixCards = cards;
    await shot(page, '01-prefix-boss-select');
    await page.locator('button', { hasText: '글리치' }).first().scrollIntoViewIfNeeded();
    await sleep(150);
    await shot(page, '02-prefix-glitch-card');
    check('재현(수정 전): 기어 나이트 무한 기록이 글리치 카드에 표시됨', cards.glitch.includes('최고 생존') && cards.glitch.includes('1:11'), cards.glitch);
    check('재현(수정 전): 기어 나이트 카드에도 같은 기록 표시', cards.gearknight.includes('최고 생존') && cards.gearknight.includes('1:11'), cards.gearknight);
    check('재현(수정 전): 콘솔/DB 요청 0', report.consoleErrors.length === 0 && report.dbRequests.length === 0, { ce: report.consoleErrors.slice(0, 2), db: report.dbRequests.slice(0, 2) });
    await context.close();
  } else {
    // ── A. 타이틀 보스 카드(무한 기록 표시) 정합성 ────────────────────────────
    {
      const { context, page } = await newCtx();
      await openTitle(page);
      const scenarios = [
        { name: '기록 없음', seed: [] },
        { name: '기어 나이트 기록만', seed: [entry('gearknight:endless:impossible:survival', 'gearknight', 'endless', 'impossible', 71_000, { survivalSeconds: 71, cycle: 3, stage: 2, outcome: 'defeat', hpLeft: 0 })] },
        { name: '글리치 일반 기록만', seed: [entry('glitch:normal:normal:survival', 'glitch', 'normal', 'normal', 30_833)] },
        { name: '기어 나이트+글리치 기록', seed: [
          entry('gearknight:endless:impossible:survival', 'gearknight', 'endless', 'impossible', 71_000, { survivalSeconds: 71, cycle: 3, stage: 2, outcome: 'defeat', hpLeft: 0 }),
          entry('glitch:normal:normal:survival', 'glitch', 'normal', 'normal', 30_833),
        ] },
        { name: '기존 4보스 각자 무한 기록', seed: [
          entry('chrono:endless:impossible:survival', 'chrono', 'endless', 'impossible', 65_000, { survivalSeconds: 65, cycle: 2, stage: 1 }),
          entry('gearknight:endless:impossible:survival', 'gearknight', 'endless', 'impossible', 71_000, { survivalSeconds: 71, cycle: 3, stage: 2, outcome: 'defeat', hpLeft: 0 }),
          entry('void:endless:impossible:survival', 'void', 'endless', 'impossible', 80_000, { survivalSeconds: 80, cycle: 1, stage: 1 }),
          entry('mirror:endless:impossible:survival', 'mirror', 'endless', 'impossible', 90_000, { survivalSeconds: 90, cycle: 6, stage: 2 }),
        ] },
      ];
      report.titleScenarios = [];
      for (let i = 0; i < scenarios.length; i += 1) {
        const sc = scenarios[i];
        await page.getByRole('button', { name: /타이틀로 돌아가기/ }).click().catch(() => {});
        await sleep(150);
        await seedAndReload(page, sc.seed);
        const cards = await bossCards(page);
        report.titleScenarios.push({ name: sc.name, cards });
        // 글리치 카드는 무한 기록 영역 자체를 숨긴다(다른 보스 기록 참조 0, '무한모드 기록 없음' 표시 없음).
        check(`[타이틀·${sc.name}] 글리치 카드에 최고 생존 기록 표시 없음`, !cards.glitch.includes('최고 생존'), cards.glitch);
        check(`[타이틀·${sc.name}] 글리치 카드에 무한모드 기록 영역 숨김`, !cards.glitch.includes('무한모드 기록 없음'));
        if (i === 0) {
          for (const [id, label] of [['chrono', '크로노'], ['gearknight', '기어 나이트'], ['void', '보이드'], ['mirror', '미러']]) {
            check(`[타이틀·기록 없음] ${label} 카드 무한모드 기록 없음`, cards[id].includes('무한모드 기록 없음'), cards[id]);
          }
        }
        if (i === 1) {
          check('[타이틀·기어만] 기어 나이트 카드에 최고 생존 1:11 표시', cards.gearknight.includes('최고 생존') && cards.gearknight.includes('1:11'), cards.gearknight);
          check('[타이틀·기어만] 글리치 카드에 기어 1:11 없음', !cards.glitch.includes('1:11'));
          check('[타이틀·기어만] 크로노·보이드·미러는 무한모드 기록 없음', ['chrono', 'void', 'mirror'].every((id) => cards[id].includes('무한모드 기록 없음')));
        }
        if (i === 2) {
          check('[타이틀·글리치만] 기존 4보스 카드는 무한모드 기록 없음', ['chrono', 'gearknight', 'void', 'mirror'].every((id) => cards[id].includes('무한모드 기록 없음')));
        }
        if (i === 3) {
          check('[타이틀·둘 다] 기어 나이트 카드 1:11 유지·글리치 카드에는 없음', cards.gearknight.includes('1:11') && !cards.glitch.includes('1:11') && !cards.glitch.includes('최고 생존'));
        }
        if (i === 4) {
          check('[타이틀·4보스] 크로노 1:05 표시(구 기준 표기)', cards.chrono.includes('최고 생존') && cards.chrono.includes('1:05'), cards.chrono);
          check('[타이틀·4보스] 기어 나이트 1:11 표시', cards.gearknight.includes('1:11'));
          check('[타이틀·4보스] 보이드 1:20 표시', cards.void.includes('1:20'));
          check('[타이틀·4보스] 미러 1:30 표시', cards.mirror.includes('1:30'));
          check('[타이틀·4보스] 글리치 카드에는 어떤 기록도 없음', !cards.glitch.includes('최고 생존') && !cards.glitch.includes('1:0') && !cards.glitch.includes('1:1') && !cards.glitch.includes('1:2') && !cards.glitch.includes('1:3'));
        }
        if (i === 1) await shot(page, '01-title-gear-only');
        if (i === 4) await shot(page, '02-title-four-bosses');
      }
      await context.close();
    }

    // ── B. Glitch 결과 화면 최고 기록 표시 ──────────────────────────────────
    // B1. 첫 승리(기록 없음) → '최고 기록 갱신!' + 생존 시간, 커밋 후 pending 라벨 없음
    {
      const { context, page } = await newCtx();
      await openTitle(page);
      await selectGlitchNormal(page);
      const end = await autoPlayGlitch(page, false);
      await sleep(700);
      const body = await page.locator('body').innerText();
      const store = await readStore(page);
      const mine = store?.records?.find((r) => r.key === 'glitch:normal:normal:survival');
      report.b1 = { end, resultText: body.slice(0, 500), mine };
      check('B1 Glitch 보통 완주(victory)', end?.overlay === 'victory', end?.overlay);
      check('B1 결과 화면 생존 시간 표시', /생존 시간 \d+(초|:\d\d)/.test(body), (body.match(/생존 시간[^\n]*/) ?? [])[0]);
      check('B1 결과 화면 최고 기록 갱신! 표시', body.includes('최고 기록 갱신!'));
      check('B1 커밋 후 pending 라벨 없음', !body.includes('저장 대기 중') && !body.includes('이 탭에만 보관 중'));
      check('B1 로컬 기록 저장(glitch:normal:normal:survival)', Boolean(mine) && mine.outcome === 'victory' && mine.survivalMs > 0, mine?.survivalMs);
      check('B1 저장 시간과 화면 생존 시간 일치', Boolean(mine) && body.includes(`생존 시간 ${fmtDuration(mine.survivalMs)}`), { shown: fmtDuration(mine?.survivalMs ?? 0) });
      await shot(page, '03-result-new-best');
      await context.close();
    }

    // B2. 기존 같은 키 최고 기록(10:00)보다 낮은 결과 → '최고 기록 10:00' 유지, 갱신 문구 없음
    {
      const { context, page } = await newCtx();
      await openTitle(page);
      await seedAndReload(page, [entry('glitch:normal:normal:survival', 'glitch', 'normal', 'normal', 600_000, { survivalMs: 600_000, survivalSeconds: 600, syncId: 'seed-glitch-high' })]);
      await selectGlitchNormal(page);
      const end = await autoPlayGlitch(page, false);
      await sleep(700);
      const body = await page.locator('body').innerText();
      const store = await readStore(page);
      const mine = store?.records?.find((r) => r.key === 'glitch:normal:normal:survival');
      report.b2 = { end, resultText: body.slice(0, 500), mine };
      check('B2 기존 최고보다 낮은 결과 완주', end?.overlay === 'victory' || end?.overlay === 'defeat', end?.overlay);
      check('B2 결과 화면 최고 기록 10:00 표시', body.includes('최고 기록 10:00'), (body.match(/최고 기록[^\n]*/) ?? []).slice(0, 2));
      check('B2 갱신 문구(최고 기록 갱신!) 없음', !body.includes('최고 기록 갱신!'));
      check('B2 기존 최고 기록 10:00 유지(덮어쓰기 0)', mine?.survivalMs === 600_000 && mine?.syncId === 'seed-glitch-high', mine?.survivalMs);
      await shot(page, '04-result-existing-best');
      await context.close();
    }

    // B3. 다른 난이도(쉬움 10:00) 기록만 있어도 보통은 별도 키 → '최고 기록 갱신!', 혼동 0
    {
      const { context, page } = await newCtx();
      await openTitle(page);
      await seedAndReload(page, [entry('glitch:normal:easy:survival', 'glitch', 'normal', 'easy', 600_000, { survivalSeconds: 600, syncId: 'seed-glitch-easy' })]);
      await selectGlitchNormal(page);
      const end = await autoPlayGlitch(page, false);
      await sleep(700);
      const body = await page.locator('body').innerText();
      const store = await readStore(page);
      const normal = store?.records?.find((r) => r.key === 'glitch:normal:normal:survival');
      const easy = store?.records?.find((r) => r.key === 'glitch:normal:easy:survival');
      report.b3 = { end, resultText: body.slice(0, 500), normal, easy };
      check('B3 다른 난이도(쉬움) 기록과 혼동 없음 — 보통 결과는 최고 기록 갱신!', end?.overlay === 'victory' && body.includes('최고 기록 갱신!') && !body.includes('최고 기록 10:00'));
      check('B3 쉬움 기록 보존·보통 키 별도 저장', easy?.survivalMs === 600_000 && easy?.syncId === 'seed-glitch-easy' && Boolean(normal) && normal?.key === 'glitch:normal:normal:survival');
      await context.close();
    }

    // B4. 저장 지연(pending) → '저장 대기 중' 표시, 다른 탭 우수 기록 커밋(storage 이벤트) → 결과 화면 최신값 수렴
    {
      const delayFirstLock = () => {
        const locks = navigator.locks;
        if (!locks || !locks.request) return;
        const orig = locks.request.bind(locks);
        let calls = 0;
        navigator.locks.request = (name, options, callback) => {
          calls += 1;
          const call = calls;
          const opts = (typeof options === 'function') ? undefined : options;
          const cb = (typeof options === 'function') ? options : callback;
          if (call === 1) {
            return new Promise((resolve, reject) => {
              const signal = opts?.signal;
              const onAbort = () => { reject(new DOMException('aborted', 'AbortError')); };
              if (signal) {
                if (signal.aborted) { onAbort(); return; }
                signal.addEventListener('abort', onAbort, { once: true });
              }
            });
          }
          return cb ? orig(name, opts ?? { mode: 'exclusive' }, cb) : orig(name, opts);
        };
      };
      const { context, page } = await newCtx({ initScript: delayFirstLock });
      await openTitle(page);
      await selectGlitchNormal(page);
      const end = await autoPlayGlitch(page, false);
      await sleep(500);
      const pendingText = await page.locator('body').innerText();
      report.b4pending = pendingText.slice(0, 500);
      check('B4 저장 지연 중 결과 화면: 최고 기록 갱신! + 저장 대기 중 표시', end?.overlay === 'victory' && pendingText.includes('최고 기록 갱신!') && pendingText.includes('저장 대기 중'), (pendingText.match(/(최고 기록[^\n]*|저장 대기 중)/g) ?? []).slice(0, 3));
      await shot(page, '05-result-pending');
      // 다른 탭에서 더 좋은 기록(15:00) 커밋 → storage 이벤트 → 결과 화면 수렴
      const page2 = await context.newPage();
      await page2.goto(BASE, { waitUntil: 'networkidle' });
      await page2.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
      await page2.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, seedFile([
        entry('glitch:normal:normal:survival', 'glitch', 'normal', 'normal', 900_000, { survivalSeconds: 900, syncId: 'other-tab-better', updatedAt: '2026-12-23T14:40:00.000Z' }),
      ])]);
      await sleep(900);
      const converged = await page.locator('body').innerText();
      report.b4converged = converged.slice(0, 500);
      check('B4 다른 탭 우수 기록(15:00)으로 결과 화면 수렴', converged.includes('최고 기록 15:00') && !converged.includes('최고 기록 갱신!'), (converged.match(/최고 기록[^\n]*/g) ?? []).slice(0, 2));
      await shot(page, '06-result-converged');
      // 자동 재시도가 정착하면 pending 라벨 해소·기록 15:00 유지
      let settled = false;
      for (let t = 0; t < 30; t += 1) {
        await sleep(300);
        const body = await page.locator('body').innerText();
        const store = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), KEY);
        const mine = store?.records?.find((r) => r.key === 'glitch:normal:normal:survival');
        if (!body.includes('저장 대기 중') && mine?.survivalMs === 900_000) { settled = true; break; }
      }
      check('B4 정착 후 pending 해소·최고 기록 15:00 유지', settled);
      await page2.close();
      await context.close();
    }

    // B5. quota 오류 → '이 탭에만 보관 중' 표시
    {
      const quotaScript = () => {
        const origSet = Storage.prototype.setItem;
        Storage.prototype.setItem = function patched(key, value) {
          if (key === 'clocktower.records.best.v1') throw new DOMException('quota', 'QuotaExceededError');
          return origSet.call(this, key, value);
        };
      };
      const { context, page } = await newCtx({ initScript: quotaScript });
      await openTitle(page);
      await selectGlitchNormal(page);
      const end = await autoPlayGlitch(page, false);
      await sleep(600);
      const body = await page.locator('body').innerText();
      report.b5 = body.slice(0, 500);
      check('B5 quota 오류: 결과 화면 최고 기록 갱신! + 이 탭에만 보관 중 표시', end?.overlay === 'victory' && body.includes('최고 기록 갱신!') && body.includes('이 탭에만 보관 중'), (body.match(/(최고 기록[^\n]*|이 탭에만 보관 중)/g) ?? []).slice(0, 3));
      check('B5 저장 완료 표현 없음(영구 저장 실패 상태)', !body.includes('저장 완료'));
      await shot(page, '07-result-quota-memory');
      await context.close();
    }

    // B6. 320px 모바일: 결과 화면 잘림·겹침·버튼 밀림 없음
    {
      const { context, page } = await newCtx({ mobile: true });
      await openTitle(page);
      await selectGlitchNormal(page);
      const end = await autoPlayGlitch(page, true);
      await sleep(600);
      const layout = await page.evaluate(() => {
        const doc = document.documentElement;
        const buttons = [...document.querySelectorAll('button')].filter((b) => /다시 도전|타이틀로/.test(b.textContent ?? '')).map((b) => {
          const r = b.getBoundingClientRect();
          return { text: (b.textContent ?? '').trim(), left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom) };
        });
        return { scrollWidth: doc.scrollWidth, clientWidth: doc.clientWidth, overflowX: doc.scrollWidth > doc.clientWidth, buttons };
      });
      report.b6 = layout;
      check('B6 320px: 가로 넘침 없음', !layout.overflowX, layout);
      check('B6 320px: 다시 도전·타이틀로 버튼이 화면 안에 있음', layout.buttons.length >= 2 && layout.buttons.every((b) => b.left >= 0 && b.right <= 320 && b.top >= 0 && b.bottom <= 640), layout.buttons);
      await shot(page, '08-result-320-mobile');
      await context.close();
    }
  }

  check('콘솔·페이지 오류 0', report.consoleErrors.length === 0, report.consoleErrors.slice(0, 3));
  check('실패 요청 0', report.failedRequests.length === 0, report.failedRequests.slice(0, 3));
  check('운영 DB(Supabase) 요청·쓰기 0', report.dbRequests.length === 0, report.dbRequests.slice(0, 3));
  check('로컬 외 모든 도메인 요청 0', report.externalRequests.length === 0, { hosts: report.requestHosts, external: report.externalRequests.slice(0, 3) });
} catch (error) {
  report.error = String(error?.stack ?? error);
  check('QA 실행 완료', false, String(error?.message ?? error));
} finally {
  report.passed = passed; report.failed = failed;
  report.ok = !report.error && failed === 0 && report.consoleErrors.length === 0 && report.dbRequests.length === 0 && report.externalRequests.length === 0 && report.failedRequests.length === 0;
  report.finishedAt = new Date().toISOString();
  writeFileSync(join(OUT, 'result.json'), JSON.stringify(report, null, 2));
  await browser.close();
  server.close();
}
console.log(`\n${report.ok ? '✓' : '✗'} glitchRecordDisplayQa[${PHASE}] 통과 ${passed} / 실패 ${failed}`);
process.exit(report.ok ? 0 : 1);
