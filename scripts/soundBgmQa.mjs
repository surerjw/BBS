/**
 * Glitch 전용 BGM 브라우저 QA (2026-12-23, 로컬 dist, 로컬 후보 C `tmp/candidate-c-glitch-sound-20261223`).
 * 실행:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   QA_OUT=docs/data/glitch-sound-20261223/sound-bgm node scripts/soundBgmQa.mjs
 *
 * 검증(로컬 dist · /rest/v1/** 차단 · 전체 요청 host 기록):
 * - glitch.mp3 직접 요청 200 1건 · 실제 AudioContext.decodeAudioData 디코드(103.4s·44.1kHz·2ch·비무음) · loop 재생
 * - 임시 매핑 없음: glitch 진입 시 mirror.mp3 요청 0
 * - 기존 5트랙(타이틀·크로노·기어 나이트·보이드·미러) 전환 회귀: 각 트랙 200 · loop 재생 · desired 유지
 * - mute/volume: 설정 모달에서 즉시 반영 + localStorage 저장, 저장 설정 복원 후에도 glitch.mp3 로드
 * - A→B→A 로딩 경쟁: glitch 응답을 지연시켜도 중복 요청 없이 최종 glitch가 재생
 * - 콘솔 오류 0 · 실패 요청 0 · 운영 DB(/rest/v1) 요청 0 · 로컬 외 도메인 요청 0
 * 실제 사람 청취·실기기 스피커는 미검증이다.
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.QA_PORT ?? 4198);
const OUT = process.env.QA_OUT ?? join('docs', 'data', 'glitch-sound-20261223', 'sound-bgm');
const ROOT = join(process.cwd(), 'dist');
const HOST = `127.0.0.1:${PORT}`;
const BASE = `http://${HOST}/BBS/`;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };

// 기존 트랙 + glitch.mp3 규격(초) — 다른 파일이 디코드되지 않았는지 교차 확인용
const TRACK_DUR = { title: 87.0, chrono: 87.0, gearknight: 87.0, void: 89.208, mirror: 16.0, glitch: 103.4 };
const TRACK_NAMES = { chrono: '크로노', gearknight: '기어 나이트', void: '보이드', mirror: '미러', glitch: '글리치' };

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
  });
  return new Promise((resolve) => server.listen(PORT, '127.0.0.1', () => resolve(server)));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const report = {
  startedAt: new Date().toISOString(),
  checks: [], runs: {}, screenshots: [],
  consoleErrors: [], pageErrors: [], failedRequests: [], dbRequests: [], restBlocked: 0,
  requestHosts: {}, externalRequests: [], audioRequests: [], audioResponses: [],
};
let passed = 0; let failed = 0;
function check(name, ok, detail) {
  if (ok) passed += 1; else failed += 1;
  report.checks.push({ name, ok: Boolean(ok), ...(detail === undefined ? {} : { detail }) });
  console.log(`${ok ? '✓' : '✗'} ${name}${detail === undefined ? '' : ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail).slice(0, 240)}`}`);
}

// 페이지 스크립트가 AudioContext를 만들기 전에 프로토타입을 계측한다(AudioBufferSourceNode.start 시점의 버퍼·loop).
function probeInit() {
  window.__audioProbe = { starts: [], osc: 0, buf: 0 };
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC || AC.prototype.__probePatched) return;
  AC.prototype.__probePatched = true;
  const co = AC.prototype.createOscillator;
  AC.prototype.createOscillator = function () { window.__audioProbe.osc += 1; return co.apply(this, arguments); };
  const cb = AC.prototype.createBufferSource;
  AC.prototype.createBufferSource = function () {
    window.__audioProbe.buf += 1;
    const src = cb.apply(this, arguments);
    const origStart = src.start.bind(src);
    src.start = function (...args) {
      const b = src.buffer;
      window.__audioProbe.starts.push({
        at: Math.round(performance.now()),
        dur: b ? Math.round(b.duration * 1000) / 1000 : null,
        sr: b ? b.sampleRate : null,
        ch: b ? b.numberOfChannels : null,
        loop: src.loop,
        hasBuffer: Boolean(b),
      });
      return origStart(...args);
    };
    return src;
  };
}

const server = await startServer();
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
await mkdir(OUT, { recursive: true });

let stepLabel = '';
let glitchDelayMs = 0;

async function makePage(context) {
  const page = await context.newPage();
  await page.addInitScript(probeInit);
  await page.route('**/rest/v1/**', (route) => { report.restBlocked += 1; return route.abort(); });
  await page.route('**/audio/glitch.mp3', async (route) => {
    if (glitchDelayMs > 0) await sleep(glitchDelayMs);
    try { await route.continue(); } catch { /* 페이지가 닫힌 뒤 완료된 지연 응답 */ }
  });
  page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(`[${stepLabel}] ${m.text()}`); });
  page.on('pageerror', (e) => report.pageErrors.push(`[${stepLabel}] ${String(e)}`));
  page.on('request', (req) => {
    const url = req.url();
    let host = '(non-http)';
    try { host = new URL(url).host; } catch { /* data:, blob: 등 */ }
    report.requestHosts[host] = (report.requestHosts[host] ?? 0) + 1;
    if (host !== HOST) report.externalRequests.push(`[${stepLabel}] ${req.method()} ${url}`);
    if (url.includes('/rest/v1/')) report.dbRequests.push(`${req.method()} ${url}`);
    if (url.includes('/audio/')) report.audioRequests.push({ step: stepLabel, url: new URL(url).pathname });
  });
  page.on('response', (res) => {
    const url = res.url();
    if (url.includes('/audio/')) report.audioResponses.push({ step: stepLabel, url: new URL(url).pathname, status: res.status() });
    if (url.startsWith(BASE) && res.status() >= 400 && !url.endsWith('favicon.svg') && !url.includes('/rest/v1/')) {
      report.failedRequests.push(`${res.request().method()} ${url} → ${res.status()}`);
    }
  });
  page.on('requestfailed', (req) => {
    const url = req.url();
    if (url.startsWith(BASE) && !url.includes('/rest/v1/') && !url.endsWith('favicon.svg')) {
      report.failedRequests.push(`${req.method()} ${url} · ${req.failure()?.errorText ?? ''}`);
    }
  });
  return page;
}

const probe = (page) => page.evaluate(() => ({ starts: window.__audioProbe.starts.slice(), osc: window.__audioProbe.osc, buf: window.__audioProbe.buf }));
const audioState = (page) => page.evaluate(() => ({
  bgm: window.__clockTowerAudio?.bgm?.() ?? null,
  state: window.__clockTowerAudio?.state?.() ?? null,
  settings: window.__clockTowerAudio?.settings?.() ?? null,
}));

async function waitForNewStart(page, prevCount, timeoutMs = 5000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const p = await probe(page);
    if (p.starts.length > prevCount) return p;
    await sleep(80);
  }
  return probe(page);
}

async function openTitle(page) {
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 15000 });
  await sleep(350);
}

async function openRoster(page) {
  const btn = page.getByRole('button', { name: /보스 변경/ });
  if (await btn.count() > 0 && await btn.first().isVisible().catch(() => false)) {
    await btn.first().click();
    await sleep(220);
  }
}

async function enterBoss(page, id) {
  await openRoster(page);
  const card = page.locator('button', { hasText: TRACK_NAMES[id] }).first();
  await card.scrollIntoViewIfNeeded();
  await card.click();
  await sleep(260);
  await page.getByRole('button', { name: /보통/ }).first().click();
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 10000 });
}

async function backToTitle(page) {
  await page.getByRole('button', { name: '타이틀로' }).first().click();
  await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 10000 });
  await sleep(260);
}

try {
  // ── Run 1: default — 5+1 트랙 전환 · glitch.mp3 디코드/loop · mute/volume 즉시 반영 ─────────
  {
    stepLabel = 'default';
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await makePage(context);
    const run = { tracks: {}, decode: null, settingsFlow: null };

    await openTitle(page);
    // 첫 제스처(보스 변경 클릭) → 오디오 잠금 해제 + title BGM 로딩. 로스터가 열린 상태가 된다.
    await page.getByRole('button', { name: /보스 변경/ }).click();
    await sleep(500);
    let p = await waitForNewStart(page, 0, 3000);
    const titleState = await audioState(page);
    run.tracks.title = { state: titleState, starts: p.starts.slice(), responses: report.audioResponses.filter((r) => r.step === 'default').map((r) => r.url) };
    check('타이틀 BGM: title.mp3 요청·200', report.audioResponses.some((r) => r.step === 'default' && r.url === '/BBS/audio/title.mp3' && r.status === 200), run.tracks.title.responses);
    check('타이틀 BGM: loop 재생 시작(87s)', p.starts.some((s) => s.loop === true && s.hasBuffer && Math.abs((s.dur ?? 0) - TRACK_DUR.title) < 0.3), p.starts);
    check('타이틀 BGM: desired=title·AudioContext running', titleState.bgm === 'title' && titleState.state === 'running', titleState);

    for (const id of ['chrono', 'gearknight', 'void', 'mirror', 'glitch']) {
      stepLabel = id;
      const beforeProbe = await probe(page);
      const respFrom = report.audioResponses.length;
      const reqFrom = report.audioRequests.length;
      await enterBoss(page, id);
      const afterProbe = await waitForNewStart(page, beforeProbe.starts.length, 5000);
      await sleep(250);
      const state = await audioState(page);
      const newStarts = afterProbe.starts.slice(beforeProbe.starts.length);
      const responses = report.audioResponses.slice(respFrom);
      const requests = report.audioRequests.slice(reqFrom);
      const trackUrl = `/BBS/audio/${id}.mp3`;
      run.tracks[id] = { state, newStarts, responses, requests };
      check(`${id}: ${id}.mp3 200 응답`, responses.some((r) => r.url === trackUrl && r.status === 200), responses);
      check(`${id}: 새 loop 소스 재생(디코드 ${TRACK_DUR[id]}s·44.1kHz)`, newStarts.some((s) => s.loop === true && s.hasBuffer && s.sr === 44100 && s.ch === 2 && Math.abs((s.dur ?? 0) - TRACK_DUR[id]) < 0.3), newStarts);
      check(`${id}: desired=${id}·AudioContext running`, state.bgm === id && state.state === 'running', state);
      if (id === 'glitch') {
        check('glitch: glitch.mp3 요청 정확히 1건(직접 로드)', requests.filter((r) => r.url === '/BBS/audio/glitch.mp3').length === 1, requests);
        check('glitch: mirror.mp3 요청 0건(임시 매핑 제거)', !requests.some((r) => r.url === '/BBS/audio/mirror.mp3'), requests);
      }
      if (id === 'mirror') {
        // 회귀: mirror.mp3 폴백이 아니라 실제 mirror.mp3를 로드한다.
        check('mirror: mirror.mp3 직접 로드(chrono 폴백 아님)', responses.some((r) => r.url === '/BBS/audio/mirror.mp3' && r.status === 200) && !responses.some((r) => r.url === '/BBS/audio/chrono.mp3'), responses);
      }
      if (id === 'glitch') {
        await page.screenshot({ path: join(OUT, 'glitch-intro.png') });
        report.screenshots.push('glitch-intro.png');
        // GlitchBattle은 캔버스 컨테이너 안에만 인트로 오버레이가 있어 상단 '타이틀로' 버튼으로 나갈 수 있다.
        stepLabel = 'glitch-back';
        const backProbe = await probe(page);
        await backToTitle(page);
        await waitForNewStart(page, backProbe.starts.length, 3000); // 타이틀 복귀 시 title 재생
      } else {
        // 다른 보스는 인트로 오버레이가 전체 화면을 덮어 '타이틀로' 클릭이 막히므로, 페이지를 새로 열어 타이틀로 돌아간다.
        stepLabel = `${id}-reload`;
        await openTitle(page);
        // 첫 제스처로 오디오 잠금 해제 + title BGM 시작을 먼저 끝내 둔다(다음 보스 시작과 섞이지 않게).
        await page.getByRole('button', { name: /보스 변경/ }).click();
        await sleep(400);
        await waitForNewStart(page, 0, 3000);
      }
    }

    // glitch.mp3 디코드 직접 확인(실제 파일 → AudioContext.decodeAudioData)
    stepLabel = 'default-decode';
    const decode = await page.evaluate(async () => {
      const res = await fetch('/BBS/audio/glitch.mp3');
      const buf = await res.arrayBuffer();
      const AC = window.AudioContext || window.webkitAudioContext;
      const ctx = new AC();
      try {
        const audio = await ctx.decodeAudioData(buf.slice(0));
        let peak = 0; let sumSq = 0; let n = 0;
        const d = audio.getChannelData(0);
        for (let i = 0; i < d.length; i += 41) { const v = Math.abs(d[i]); if (v > peak) peak = v; sumSq += v * v; n += 1; }
        return { status: res.status, bytes: buf.byteLength, duration: Number(audio.duration.toFixed(3)), sampleRate: audio.sampleRate, channels: audio.numberOfChannels, peak: Number(peak.toFixed(3)), rms: Number(Math.sqrt(sumSq / Math.max(1, n)).toFixed(4)) };
      } finally { try { await ctx.close(); } catch { /* noop */ } }
    });
    run.decode = decode;
    check('glitch.mp3 디코드: 200·2ch·44.1kHz', decode.status === 200 && decode.channels === 2 && decode.sampleRate === 44100, decode);
    check('glitch.mp3 디코드: 길이 103.4s(±0.1)', Math.abs(decode.duration - TRACK_DUR.glitch) <= 0.1, decode.duration);
    check('glitch.mp3 디코드: 비무음(peak>0.5)', decode.peak > 0.5, { peak: decode.peak, rms: decode.rms });

    // mute/volume: 설정 모달에서 즉시 반영 + 저장, 새로고침 없이 settings() 반영
    stepLabel = 'settings-flow';
    await page.getByRole('button', { name: '설정 열기' }).click();
    await sleep(300);
    await page.getByRole('button', { name: '전체 소리 끄기' }).click();
    await sleep(150);
    const mutedNow = await page.evaluate(() => ({ settings: window.__clockTowerAudio.settings(), saved: JSON.parse(localStorage.getItem('clocktower.audio.v2') || '{}') }));
    check('mute: 끄기 클릭 즉시 settings().muted=true', mutedNow.settings?.muted === true, mutedNow.settings);
    check('mute: localStorage 저장(muted=true)', mutedNow.saved.muted === true, mutedNow.saved);
    await page.getByRole('button', { name: '전체 소리 켜기' }).click();
    await sleep(150);
    const unmutedNow = await page.evaluate(() => ({ settings: window.__clockTowerAudio.settings(), saved: JSON.parse(localStorage.getItem('clocktower.audio.v2') || '{}') }));
    check('mute: 켜기 클릭 즉시 settings().muted=false', unmutedNow.settings?.muted === false && unmutedNow.saved.muted === false, unmutedNow.settings);
    const slider = page.locator('input[type="range"][aria-labelledby="settings-bgm-volume"]');
    await slider.focus();
    const volBefore = (await audioState(page)).settings?.bgmVolume;
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await sleep(150);
    const volAfterDown = await page.evaluate(() => ({ settings: window.__clockTowerAudio.settings(), saved: JSON.parse(localStorage.getItem('clocktower.audio.v2') || '{}') }));
    check('volume: BGM 음량 슬라이더 조작 즉시 반영·저장', volAfterDown.settings?.bgmVolume < volBefore && Math.abs(volAfterDown.saved.bgmVolume - volAfterDown.settings.bgmVolume) < 0.001, { volBefore, after: volAfterDown.settings?.bgmVolume, saved: volAfterDown.saved.bgmVolume });
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await sleep(120);
    const volRestored = (await audioState(page)).settings?.bgmVolume;
    check('volume: 슬라이더 원복(45%)', Math.abs(volRestored - volBefore) < 0.001, { volBefore, volRestored });
    await page.getByRole('button', { name: '설정 닫기' }).click();
    await sleep(200);
    run.settingsFlow = { mutedNow: mutedNow.settings, unmutedNow: unmutedNow.settings, volBefore, volAfter: volAfterDown.settings, volRestored };
    report.runs.default = run;
    await context.close();
  }

  // ── Run 2: saved-settings — 저장 설정 복원 + 음소거 상태에서도 glitch.mp3 로드 ─────────────
  {
    stepLabel = 'saved-settings';
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const prefs = { muted: true, sfxEnabled: true, volume: 0.5, bgmEnabled: true, bgmVolume: 0.25 };
    await context.addInitScript((p) => { window.localStorage.setItem('clocktower.audio.v2', JSON.stringify(p)); }, prefs);
    const page = await makePage(context);
    await openTitle(page);
    await page.getByRole('button', { name: /보스 변경/ }).click();
    await sleep(400);
    const pTitle = await waitForNewStart(page, 0, 3000);
    const before = await audioState(page);
    check('저장 설정 복원: muted=true·volume=0.5·bgmVolume=0.25', before.settings?.muted === true && before.settings?.volume === 0.5 && before.settings?.bgmVolume === 0.25, before.settings);
    await enterBoss(page, 'glitch');
    const p = await waitForNewStart(page, pTitle.starts.length, 5000);
    await sleep(250);
    const after = await audioState(page);
    const responses = report.audioResponses.filter((r) => r.step === 'saved-settings').map((r) => `${r.url}:${r.status}`);
    const requests = report.audioRequests.filter((r) => r.step === 'saved-settings').map((r) => r.url);
    check('저장 설정: glitch.mp3 200 로드(음소거 중에도 로딩 유지)', responses.includes('/BBS/audio/glitch.mp3:200'), responses);
    check('저장 설정: mirror.mp3 요청 0', !requests.includes('/BBS/audio/mirror.mp3'), requests);
    check('저장 설정: glitch loop 소스 생성·desired=glitch', p.starts.some((s) => s.loop === true && Math.abs((s.dur ?? 0) - TRACK_DUR.glitch) < 0.3) && after.bgm === 'glitch', { bgm: after.bgm, starts: p.starts.length });
    check('저장 설정: 음소거·음량 값 유지', after.settings?.muted === true && after.settings?.volume === 0.5 && after.settings?.bgmVolume === 0.25, after.settings);
    await page.screenshot({ path: join(OUT, 'saved-settings-glitch-intro.png') }).then(() => report.screenshots.push('saved-settings-glitch-intro.png'));
    report.runs.savedSettings = { prefs, before, after, starts: p.starts };
    await context.close();
  }

  // ── Run 3: A→B→A — glitch 응답 지연 중 title 복귀 후 재진입(요청 공유·최종 glitch 재생) ─────
  {
    stepLabel = 'aba-title';
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await makePage(context);
    await openTitle(page);
    await page.getByRole('button', { name: /보스 변경/ }).click();
    await sleep(500);
    await waitForNewStart(page, 0, 3000); // title 재생
    const run = {};

    glitchDelayMs = 700; // glitch.mp3 응답을 700ms 지연(진행 중 요청 상태를 만든다)
    const reqFrom = report.audioRequests.length;
    const respFrom = report.audioResponses.length;
    const probeBefore = await probe(page);

    // A(title) → B(glitch): glitch.mp3 요청이 아직 진행 중인 상태에서
    stepLabel = 'aba-enter1';
    await page.locator('button', { hasText: '글리치' }).first().click();
    await sleep(200);
    await page.getByRole('button', { name: /보통/ }).first().click();
    await page.getByRole('button', { name: /보스전 도전/ }).click();
    await page.getByRole('button', { name: '전투 시작' }).waitFor({ timeout: 10000 });
    await sleep(120); // 응답·디코드 전에 바로 이탈
    const midState = await audioState(page);

    // → A(title) 복귀 → 곧바로 B(glitch) 재진입
    stepLabel = 'aba-title2';
    await page.getByRole('button', { name: '타이틀로' }).first().click();
    await page.getByText('Clock Tower', { exact: false }).first().waitFor({ timeout: 10000 });
    await sleep(120);
    const titleBackState = await audioState(page);

    stepLabel = 'aba-enter2';
    await enterBoss(page, 'glitch');
    const p = await waitForNewStart(page, probeBefore.starts.length, 6000);
    await sleep(400);
    const finalState = await audioState(page);

    const reqs = report.audioRequests.slice(reqFrom);
    const resps = report.audioResponses.slice(respFrom);
    const glitchReqs = reqs.filter((r) => r.url === '/BBS/audio/glitch.mp3').length;
    const newStarts = p.starts.slice(probeBefore.starts.length);
    check('A→B→A: 지연 중 glitch.mp3 요청은 전체 1건(진행 중 요청 공유)', glitchReqs === 1, reqs.map((r) => `${r.step}:${r.url}`));
    check('A→B→A: 지연 중 title 복귀 시 desired=title', titleBackState.bgm === 'title', { mid: midState, titleBack: titleBackState });
    check('A→B→A: 최종 desired=glitch', finalState.bgm === 'glitch' && finalState.state === 'running', finalState);
    check('A→B→A: 최종 glitch loop 소스 재생(누락 없음)', newStarts.filter((s) => s.loop === true && Math.abs((s.dur ?? 0) - TRACK_DUR.glitch) < 0.3).length >= 1, newStarts);
    run.glitchRequests = glitchReqs; run.mid = midState; run.titleBack = titleBackState; run.final = finalState; run.newStarts = newStarts;
    run.responses = resps.map((r) => `${r.step}:${r.url}:${r.status}`);
    glitchDelayMs = 0;
    report.runs.aba = run;
    await context.close();
  }
} catch (e) {
  report.error = String(e?.stack ?? e);
  check('실행 오류 없음', false, String(e));
} finally {
  await browser.close();
  server.close();
}

// ── 전역 위생 ────────────────────────────────────────────────────────────────
check('콘솔 오류 0', report.consoleErrors.length === 0, report.consoleErrors.slice(0, 3));
check('페이지 오류 0', report.pageErrors.length === 0, report.pageErrors.slice(0, 3));
check('실패 요청 0', report.failedRequests.length === 0, report.failedRequests.slice(0, 3));
check('운영 DB(/rest/v1) 요청 0', report.dbRequests.length === 0 && report.restBlocked === 0, { dbRequests: report.dbRequests, restBlocked: report.restBlocked });
check('로컬 외 모든 도메인 요청 0(전체 request host 기록)', report.externalRequests.length === 0, { requestHosts: report.requestHosts, externalRequests: report.externalRequests.slice(0, 5) });
check('모든 오디오 응답 200', report.audioResponses.length > 0 && report.audioResponses.every((r) => r.status === 200), report.audioResponses.filter((r) => r.status !== 200));

report.finishedAt = new Date().toISOString();
report.passed = passed; report.failed = failed;
report.ok = !report.error && failed === 0;
writeFileSync(join(OUT, 'result.json'), JSON.stringify(report, null, 2));
console.log(`\n${report.ok ? '✓' : '✗'} soundBgmQa 통과 ${passed} / 실패 ${failed}`);
process.exit(report.ok ? 0 : 1);
