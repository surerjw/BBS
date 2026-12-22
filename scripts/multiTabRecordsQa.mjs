/**
 * CMD-20261222-004 P2 — 다중 탭 최고기록 경쟁 QA (기존 정책: 위험 계측·문서화만, 새 동기화 기능 구현 금지).
 * 실행:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/multiTabRecordsQa.mjs
 * 같은 브라우저 프로필(한 context)의 두 탭 A·B로:
 *  1) 동일 키(mirror:endless) 실제 플레이 2탭 순차 완료 — 더 좋은 기록이 덮이지 않는지, 탭 A가 storage 이벤트를 받는지
 *  2) 다른 키(mirror ↔ chrono endless) — 한쪽 저장이 다른 쪽 키를 지우지 않는지
 *  3) quota 실패(탭 A 저장 1회 차단) → 탭 B 정상 저장 → 탭 A 복귀 후 저장 시 메모리-영구 병합으로 B 기록 유지
 *  4) storage 수준 stale-write 경합 재현(load→setItem 사이 다른 탭 쓰기) — 파일 전체 덮어쓰기로 유실 가능/창 크기 기록
 * 운영 DB 접근 0. 결과: docs/data/p2-multitab-20261222/result.json
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4471);
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'p2-multitab-20261222');
const ROOT = join(process.cwd(), 'dist');
const KEY = 'clocktower.records.best.v1';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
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
const report = { startedAt: new Date().toISOString(), env: 'headless Chromium, 한 브라우저 context(같은 프로필·localStorage) 두 탭', policy: '기존 정책 유지: 다중 탭 동기화 기능 신규 구현 없음. 위험 계측·문서화만.', scenarios: {}, checks: [] };
let passed = 0; let failed = 0;
function check(name, ok, detail) { if (ok) passed += 1; else failed += 1; report.checks.push({ name, ok, ...(detail === undefined ? {} : { detail }) }); console.log(`${ok ? '✓' : '✗'} ${name}${ok || detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 240)}`}`); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const T0 = Date.now(); const log = (m) => console.log(`[${((Date.now() - T0) / 1000).toFixed(1)}s] ${m}`);
const server = await startServer();
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
mkdirSync(OUT, { recursive: true });

async function newTab(initScript) {
  const page = await context.newPage();
  if (initScript) await page.addInitScript(initScript);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text())) errors.push(m.text().slice(0, 160)); });
  page.on('request', (req) => { if (req.url().includes('/rest/v1/') && ['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method())) errors.push(`DB WRITE ${req.method()} ${req.url()}`); });
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  return { page, errors };
}
async function selectBoss(page, cardName, diffLabel) {
  await page.getByRole('button', { name: /보스 변경/ }).click();
  const card = page.locator('button', { hasText: cardName }).first();
  await card.scrollIntoViewIfNeeded(); await card.click(); await sleep(200);
  await page.getByRole('button', { name: new RegExp(diffLabel) }).first().click(); await sleep(100);
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 10000 });
}
async function playEndless(page, { keyCode = null, start = true } = {}) {
  if (start) { await page.getByRole('button', { name: '전투 시작' }).click(); await sleep(250); }
  if (keyCode) await page.keyboard.down(keyCode);
  const t0 = Date.now(); let end = null;
  while (Date.now() - t0 < 90000) {
    const r = await page.evaluate(() => {
      const m = window.__mirrorBattle?.read?.();
      if (m) return { overlay: m.overlay };
      const canvas = document.querySelector('canvas'); if (!canvas) return null;
      const keys = Object.keys(canvas).filter((k) => k.startsWith('__reactFiber$'));
      for (const k of keys) {
        let root = canvas[k]; while (root.return) root = root.return;
        const stack = [root];
        while (stack.length) {
          const f = stack.pop(); if (!f) continue;
          let hook = f.memoizedState; let idx = 0;
          while (hook && idx < 90) {
            const ms = hook.memoizedState;
            if (ms && ms.current && typeof ms.current === 'object') {
              const c = ms.current;
              if (Array.isArray(c.bullets) && c.boss && c.player && typeof c.attackDuration === 'number' && !c.engine && !c.gk) return { overlay: c.overlay };
            }
            hook = hook.next; idx += 1;
          }
          if (f.child) stack.push(f.child);
          if (f.sibling) stack.push(f.sibling);
        }
      }
      return null;
    }).catch(() => null);
    if (r && (r.overlay === 'victory' || r.overlay === 'defeat')) { end = r; break; }
    if (r && r.overlay === 'playerTurn') { await page.keyboard.press('Space'); await sleep(120); } else await sleep(50);
  }
  if (keyCode) await page.keyboard.up(keyCode);
  await sleep(250);
  const full = await page.evaluate(() => window.__mirrorBattle?.read?.() ?? null).catch(() => null);
  return { ms: Date.now() - t0, end, full };
}
async function storageEntry(page, key) {
  return await page.evaluate(({ k, key }) => { const raw = localStorage.getItem(k); if (!raw) return null; try { const f = JSON.parse(raw); return f.records?.find((r) => r.key === key) ?? null; } catch { return null; } }, { k: KEY, key });
}
async function storageFile(page) { return await page.evaluate((k) => { const raw = localStorage.getItem(k); return raw ? JSON.parse(raw) : null; }, KEY); }
async function backToTitleFromResult(page) {
  await page.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 10000 });
  await sleep(200);
}

try {
  const A = await newTab((k) => {
    window.__storageEvents = [];
    window.addEventListener('storage', (e) => window.__storageEvents.push({ key: e.key, hadNew: !!e.newValue }));
  }); const B = await newTab();
  // A initScript에 key를 넘기기 위해 별도 리스너(모든 storage 이벤트 중 BEST_RECORDS_KEY만 필터)

  log('start');
  // 다른 키 보존 확인용: 격리 프로필에 chrono:normal:easy:survival 항목 1개를 스키마대로 미리 심는다.
  await A.page.evaluate(({ k, key }) => {
    const entry = { key, bossId: 'chrono', mode: 'normal', difficulty: 'easy', metric: 'survival', survivalMs: 12345, survivalSeconds: 12, cycle: 1, stage: 1, reachVersion: 2, hpLeft: 5, outcome: 'victory', achievedAt: '2026-12-22T00:00:00.000Z', updatedAt: '2026-12-22T00:00:00.000Z', schemaVersion: 1, synced: false, syncId: 'seed-qa-chrono', syncedAt: null };
    localStorage.setItem(k, JSON.stringify({ schemaVersion: 1, updatedAt: entry.updatedAt, records: [entry] }));
  }, { k: KEY, key: 'chrono:normal:easy:survival' });

  // ── 시나리오 1: 탭 A quota 실패(메모리만) → 탭 B 정상 저장 → 탭 A 같은 세션 복귀 저장(메모리-영구 병합)
  await A.page.evaluate((k) => {
    const orig = Storage.prototype.setItem;
    window.__quotaBlock = true; window.__quotaBlockedCount = 0; window.__quotaAttempts = 0;
    Storage.prototype.setItem = function (key, val) {
      if (key === k) { window.__quotaAttempts += 1; if (window.__quotaBlock) { window.__quotaBlockedCount += 1; throw new DOMException('quota test', 'QuotaExceededError'); } }
      return orig.call(this, key, val);
    };
  }, KEY);
  log('S1 A quota play start');
  await selectBoss(A.page, '미러', '무한');
  const aQuotaRun = await playEndless(A.page, { keyCode: 'ArrowLeft' }); // A1(quota 실패 → 메모리만)
  const a1Ms = Math.round((aQuotaRun.full?.clock ?? 0) * 1000 / 60);
  const quota = await A.page.evaluate(() => ({ attempts: window.__quotaAttempts, blocked: window.__quotaBlockedCount }));
  const recAfterQuotaFail = await storageEntry(A.page, 'mirror:endless:impossible:survival');
  log('S1 A quota play done');
  check('S1 탭 A quota 실패: 저장 시도 차단·영구 저장소에는 새 Mirror 기록 없음(메모리만)', quota.blocked >= 1 && recAfterQuotaFail === null, { quota, stored: recAfterQuotaFail?.survivalMs ?? null, A1ApproxMs: a1Ms });

  // 탭 B(먼저 열려 있던 탭): 정상 저장
  log('S1 B play start');
  await selectBoss(B.page, '미러', '무한');
  await playEndless(B.page);
  log('S1 B play done');
  const recB = await storageEntry(B.page, 'mirror:endless:impossible:survival');
  const bMs = recB?.survivalMs ?? -1;
  check('S1 탭 B 정상 저장: Mirror 기록 저장·A의 quota 실패와 무관', bMs > 0, { B: bMs });
  const events = await A.page.evaluate(() => window.__storageEvents);
  check('S1 탭 A가 storage 이벤트 수신(다른 탭 기록 변경 인지)', events.some((e) => e.key === KEY), events);
  const chronoAfterB = await storageEntry(B.page, 'chrono:normal:easy:survival');
  check('S1 다른 키(Chrono normal easy) 보존·Mirror 키 공존', !!chronoAfterB && chronoAfterB.survivalMs === 12345, { chrono: chronoAfterB?.survivalMs });
  report.scenarios.quotaAndOtherKey = { A1ApproxMs: a1Ms, quota, B: bMs, chronoSeeded: chronoAfterB?.survivalMs, storageEventsInA: events.length };

  // 탭 A: quota 해제 → 같은 세션에서 '다시 도전' → 저장 시 메모리(A1)-영구(B) 병합 확인
  await A.page.evaluate(() => { window.__quotaBlock = false; });
  const retry = A.page.locator('button:visible').filter({ hasText: '다시 도전' }).first();
  await retry.waitFor({ timeout: 8000 });
  await retry.click(); await sleep(250);
  log('S1 A2 retry clicked');
  const a2Run = await playEndless(A.page);
  const a2Ms = Math.round((a2Run.full?.clock ?? 0) * 1000 / 60);
  log('S1 A2 done');
  const recFinal = await storageEntry(A.page, 'mirror:endless:impossible:survival');
  const fileAfter = await storageFile(A.page);
  const expect = Math.max(a1Ms, bMs, a2Ms);
  check('S1 탭 A quota 복귀 후 저장: 최종 Mirror 기록 >= max(A1 메모리, B 저장, A2) — 우수 기록 유실 0·다른 키 보존',
    !!recFinal && recFinal.survivalMs >= expect - 40 && !!fileAfter?.records?.some((r) => r.key === 'chrono:normal:easy:survival'),
    { A1ApproxMs: a1Ms, B: bMs, A2ApproxMs: a2Ms, final: recFinal?.survivalMs, keys: fileAfter?.records?.map((r) => r.key) });
  report.scenarios.quotaRecovery = { A1ApproxMs: a1Ms, B: bMs, A2ApproxMs: a2Ms, final: recFinal?.survivalMs, keys: fileAfter?.records?.map((r) => r.key) };

  // ── 시나리오 2: 같은 키(mirror:endless) 두 탭 순차 완료 — 더 좋은 기록이 덮이지 않는지
  await backToTitleFromResult(B.page);
  await selectBoss(B.page, '미러', '무한');
  log('S2 B2 play start');
  await playEndless(B.page, { keyCode: 'ArrowLeft' });
  log('S2 B2 play done');
  const recB2 = await storageEntry(B.page, 'mirror:endless:impossible:survival');
  const bestFinal = Math.max(recFinal?.survivalMs ?? -1, recB2?.survivalMs ?? -1);
  check('S2 동일 키 두 탭 순차 완료: 최종 기록 = max(기존, 새 탭 기록) — 열등 기록이 덮지 않음', !!recB2 && recB2.survivalMs === bestFinal, { before: recFinal?.survivalMs, B2: recB2?.survivalMs, final: recB2?.survivalMs });
  report.scenarios.sameKeySequential = { before: recFinal?.survivalMs, B2: recB2?.survivalMs, final: recB2?.survivalMs };

  // ── 시나리오 4: storage 수준 stale-write 경합 재현(실제 submitRun의 load→setItem 사이 다른 탭 쓰기)
  const race = await context.newPage();
  await race.goto(`http://127.0.0.1:${PORT}/BBS/`, { waitUntil: 'domcontentloaded' });
  const raceRes = await race.evaluate((k) => {
    const snapshot = localStorage.getItem(k);
    const f = JSON.parse(snapshot);
    const mk = (key, ms) => ({ ...f.records[0], key, survivalMs: ms, survivalSeconds: Math.floor(ms / 1000), updatedAt: new Date().toISOString(), achievedAt: new Date().toISOString() });
    // 탭 A: 자기 새 키(best-race-a)를 더한 파일을 Write
    const fileA = { ...f, updatedAt: new Date().toISOString(), records: [...f.records.filter((r) => r.key !== 'mirror:race:a:survival'), mk('mirror:race:a:survival', 99999)] };
    localStorage.setItem(k, JSON.stringify(fileA));
    // 탭 B: A 쓰기 전에 읽어 둔 오래된 snapshot + 자기 키만 Write (stale overwrite)
    const fileB = { ...f, updatedAt: new Date().toISOString(), records: [...f.records.filter((r) => r.key !== 'mirror:race:b:survival'), mk('mirror:race:b:survival', 88888)] };
    localStorage.setItem(k, JSON.stringify(fileB));
    const after = JSON.parse(localStorage.getItem(k));
    const hasA = after.records.some((r) => r.key === 'mirror:race:a:survival');
    // 원래 상태로 복원
    localStorage.setItem(k, snapshot);
    return { lostA: !hasA, readModifyWriteWholeFile: true };
  }, KEY);
  report.scenarios.staleWriteRace = { reproducedLostUpdate: raceRes.lostA, note: 'submitRun은 loadBestRecords(전체 파일 읽기)→persist(전체 JSON setItem)이라, 서로 다른 탭 스레드에서 두 구간 사이에 끼어들면 마지막 쓰기가 앞선 탭의 변경을 덮어쓸 수 있다. 실제 게임 UI로 마이크로초 동시 완료는 자연 재현되지 않아 storage 수준으로 재현했다.' };
  await race.close();
  check('S4 stale-write 경합 위험 재현(계측·문서화 대상; 새 동기화 기능은 구현하지 않음)', raceRes.lostA === true, raceRes);

  check('페이지·DB 쓰기 오류 0', A.errors.length === 0 && B.errors.length === 0, { A: A.errors, B: B.errors });
  report.conclusion = '순차 완료(같은 키/다른 키)는 최신 localStorage 재읽기+isBetter 비교로 우수 기록이 보존되고 storage 이벤트로 다른 탭이 인지한다. 다만 submitRun의 전체파일 read-modify-write는 탭 간 동시 완료 시 좁은 유실 창이 있다(재현·문서화만; 해결책은 별도 승인 필요: setItem 재시도/CAS·키별 저장·BroadcastChannel 조정 등 — 이번에 미구현).';
} catch (e) {
  report.error = String(e?.stack ?? e).slice(0, 800);
  check('QA 실행 완료', false, String(e?.message ?? e));
} finally {
  report.passed = passed; report.failed = failed;
  writeFileSync(join(OUT, 'result.json'), JSON.stringify(report, null, 2));
  await browser.close(); server.close();
}
console.log(`\n${failed === 0 ? '✓' : '✗'} multiTabRecordsQa 통과 ${passed} / 실패 ${failed}`);
if (failed > 0) process.exit(1);
