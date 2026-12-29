/**
 * CMD-20261225-046 P0 — 잔여 실행 환경 재확인 (읽기 전용 · 브라우저/패키지 설치 0 · 외부 설정 변경 0).
 *
 * 목적: CMD-033·037·042·045 에서 기록한 환경 제한과 현재 환경을 대조해
 *       "새롭게 사용 가능한 승인된 환경"이 있는지 확인한다.
 *       - Firefox/WebKit 실제 엔진 · Android/iOS 실기기 · 하드웨어 가속 GPU · 물리 120/144Hz · 단일 600초 이상 실제 rAF
 *       - 새 환경이 없으면 ENVIRONMENT_UNAVAILABLE / INCOMPLETE_ENVIRONMENT_LIMIT 유지, 235초 계측 재반복 금지.
 *
 * 이 스크립트는 headless Chromium 1회 기동(수 초)으로 현재 실제 엔진 상태만 표본 확인한다(장시간 세션 아님).
 * 운영 DB 요청 0 · 제품 코드 변경 0 · 파일 쓰기는 지정한 JSON 1개뿐.
 *
 * 실행:
 *   PATH=/workspace/tools/node20/bin:$PATH PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/remainingQaGameplayCmd046Env.mjs \
 *        --out docs/data/remaining-qa-gameplay-cmd046/environment/environment.json
 */
import { chromium } from 'playwright';
import os from 'node:os';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';

function parseArgs(argv) {
  const a = {};
  for (let i = 2; i < argv.length; i += 1) {
    const k = argv[i];
    if (!k.startsWith('--')) continue;
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) a[k.slice(2)] = true;
    else { a[k.slice(2)] = next; i += 1; }
  }
  return a;
}
const args = parseArgs(process.argv);
const OUT = resolve(args.out ?? 'docs/data/remaining-qa-gameplay-cmd046/environment/environment.json');
const CMD033_ENV = '/workspace/BBS_cross_platform_qa_cmd033/docs/data/cross-platform-qa-cmd033/environment/environment.json';
const BROWSERS_PATH = process.env.PLAYWRIGHT_BROWSERS_PATH ?? '/workspace/.pw-browsers';

function readCpuModel() {
  try {
    const txt = readFileSync('/proc/cpuinfo', 'utf8');
    const m = txt.match(/model name\s*:\s*(.+)/);
    return m ? m[1].trim() : null;
  } catch { return null; }
}
function readMeminfo() {
  try {
    const txt = readFileSync('/proc/meminfo', 'utf8');
    const out = {};
    for (const line of txt.split('\n')) {
      const m = line.match(/^(\w+):\s+(\d+)\s+kB/);
      if (m && ['MemTotal', 'MemAvailable', 'SwapTotal'].includes(m[1])) out[m[1]] = `${m[2]} kB`;
    }
    return out;
  } catch { return null; }
}
function pkgVersion(p) {
  try { return JSON.parse(readFileSync(p, 'utf8')).version ?? null; } catch { return null; }
}
function which(bin) {
  try { return execFileSync('which', [bin], { encoding: 'utf8' }).trim() || null; } catch { return null; }
}
function dirInfo(p) {
  if (!existsSync(p)) return { exists: false, path: p };
  const stStat = readdirSync(p, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('.'))
    .map((d) => d.name)
    .sort();
  return { exists: true, path: p, entries: stStat };
}

const host = {
  platform: os.platform(),
  release: os.release(),
  arch: os.arch(),
  cpus: os.cpus().length,
  cpuModel: readCpuModel() ?? os.cpus()[0]?.model ?? null,
  memTotalBytes: os.totalmem(),
  memFreeBytes: os.freemem(),
  kernel: os.release(),
  meminfo: readMeminfo(),
};

const browsersDir = dirInfo(BROWSERS_PATH);
let pwBrowsersJson = null;
try {
  pwBrowsersJson = JSON.parse(readFileSync(resolve('node_modules/playwright-core/browsers.json'), 'utf8')).browsers
    .map((b) => ({ name: b.name, revision: b.revision, installByDefault: b.installByDefault ?? true }));
} catch { /* ignore */ }
const browserBinariesFound = [];
for (const d of browsersDir.entries ?? []) {
  const base = resolve(BROWSERS_PATH, d);
  for (const rel of ['chrome-linux/chrome', 'chrome-linux/headless_shell', 'firefox/firefox', 'pw_run.sh']) {
    const p = resolve(base, rel);
    if (existsSync(p)) browserBinariesFound.push(p);
  }
}
const hasDir = (prefix) => (browsersDir.entries ?? []).some((n) => n.startsWith(prefix));

const software = {
  node: process.version,
  npm: (() => { try { return execFileSync('npm', ['--version'], { encoding: 'utf8' }).trim(); } catch { return null; } })(),
  playwrightPackage: pkgVersion('node_modules/playwright/package.json'),
  playwrightPackageCore: pkgVersion('node_modules/playwright-core/package.json'),
  browsersPath: BROWSERS_PATH,
  browsersDir,
  playwrightBrowsersJson: pwBrowsersJson,
  browserBinariesFound,
  distIndex: (() => {
    try { return readdirSync('dist/assets').filter((n) => /^index-.*\.js$/.test(n)); } catch { return null; }
  })(),
};

// ── 실제 엔진 상태 표본(Chromium 1회 기동) ────────────────────────────────
let chromiumProbe = null;
try {
  const browser = await chromium.launch({ headless: true });
  const version = browser.version();
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const probe = await page.evaluate(async () => {
    const c = document.createElement('canvas');
    let webgl = null;
    try {
      const gl = c.getContext('webgl');
      if (gl) {
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        webgl = {
          vendor: gl.getParameter(gl.VENDOR),
          renderer: gl.getParameter(gl.RENDERER),
          unmaskedVendor: ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : null,
          unmaskedRenderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null,
        };
      }
    } catch (e) { webgl = { error: String(e) }; }
    const raf = await new Promise((res) => {
      const ts = [];
      const step = (t) => {
        ts.push(t);
        if (ts.length >= 121) {
          const d = [];
          for (let i = 1; i < ts.length; i += 1) d.push(ts[i] - ts[i - 1]);
          d.sort((a, b) => a - b);
          res({
            samples: d.length,
            medianMs: +d[Math.floor(d.length / 2)].toFixed(2),
            minMs: +d[0].toFixed(2),
            maxMs: +d[d.length - 1].toFixed(2),
            approxHz: +(1000 / d[Math.floor(d.length / 2)]).toFixed(1),
          });
        } else requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    return {
      userAgent: navigator.userAgent,
      hardwareConcurrency: navigator.hardwareConcurrency,
      maxTouchPoints: navigator.maxTouchPoints,
      webLocks: typeof navigator.locks?.request === 'function',
      screen: { width: screen.width, height: screen.height, colorDepth: screen.colorDepth },
      devicePixelRatio: window.devicePixelRatio,
      raf,
      webgl,
    };
  });
  await context.close();
  await browser.close();
  chromiumProbe = { version, probe };
} catch (e) {
  chromiumProbe = { error: String(e).slice(0, 500) };
}

const engines = {
  chromium: chromiumProbe?.error
    ? { status: 'ENVIRONMENT_UNAVAILABLE', reason: chromiumProbe.error }
    : {
        status: 'AVAILABLE',
        version: chromiumProbe.version,
        probe: chromiumProbe.probe,
      },
  firefox: {
    status: hasDir('firefox') ? 'AVAILABLE' : 'ENVIRONMENT_UNAVAILABLE',
    executableExists: hasDir('firefox'),
    reason: hasDir('firefox')
      ? 'firefox 디렉터리 존재(실제 엔진 시험 가능 여부는 별도 확인 필요)'
      : 'Playwright 브라우저 바이너리 미설치(.pw-browsers 에 chromium 전용만 존재). 외부 다운로드·시스템 패키지 설치는 경계상 수행하지 않음. UA 변경 대체 금지.',
  },
  webkit: {
    status: hasDir('webkit') ? 'AVAILABLE' : 'ENVIRONMENT_UNAVAILABLE',
    executableExists: hasDir('webkit'),
    reason: hasDir('webkit')
      ? 'webkit 디렉터리 존재(실제 엔진 시험 가능 여부는 별도 확인 필요)'
      : 'Playwright 브라우저 바이너리 미설치(.pw-browsers 에 chromium 전용만 존재). 외부 다운로드·시스템 패키지 설치는 경계상 수행하지 않음. UA 변경 대체 금지.',
  },
};

const adbPath = which('adb');
const usbDevices = existsSync('/dev/bus/usb') ? readdirSync('/dev/bus/usb').length : 0;
const driExists = existsSync('/dev/dri');
const rendererStr = chromiumProbe?.probe?.webgl?.unmaskedRenderer ?? chromiumProbe?.probe?.webgl?.renderer ?? '';
const swiftShader = /SwiftShader|llvmpipe|Software/i.test(rendererStr);

const devices = {
  androidChrome: {
    status: 'ENVIRONMENT_UNAVAILABLE',
    adb: adbPath,
    usbBusEntries: usbDevices,
    reason: adbPath ? 'adb 존재하나 연결 기기 확인 필요' : '연결된 Android 실기기·adb 없음. Playwright 모바일 에뮬레이션은 모사이며 실기기 검증이 아니다.',
  },
  iosSafari: {
    status: 'ENVIRONMENT_UNAVAILABLE',
    reason: 'iOS 실기기·시뮬레이터 없음(Linux 호스트·WebKit 바이너리 미설치).',
  },
  hardwareGpu: {
    status: driExists && !swiftShader ? 'AVAILABLE' : 'ENVIRONMENT_UNAVAILABLE',
    dri: driExists,
    renderer: rendererStr,
    reason: swiftShader
      ? 'headless Chromium 소프트웨어 래스터(SwiftShader) — 실제 하드웨어 GPU 가속 아님.'
      : (driExists ? '/dev/dri 존재(하드웨어 가속 실제 사용 여부 별도 확인 필요)' : 'DRI 장치 없음 · 소프트웨어 래스터.'),
  },
};

const display = {
  displayEnv: process.env.DISPLAY ?? null,
  headless: true,
  nominalRaf: chromiumProbe?.probe?.raf ?? null,
  physical120Hz: {
    status: 'ENVIRONMENT_UNAVAILABLE',
    reason: '물리 120Hz 디스플레이 없음(headless 가상 디스플레이).',
  },
  physical144Hz: {
    status: 'ENVIRONMENT_UNAVAILABLE',
    reason: '물리 144Hz 디스플레이 없음(headless 가상 디스플레이).',
  },
  virtualPacing: '가상 120/144Hz 페이서는 단위 테스트(frame-pacer 64/64)와 프레임 페이서 계약으로 별도 검증하며, 물리 디스플레이 프레임률 검증으로 표기하지 않는다.',
};

const longRun = {
  shellPerCallCapSec: 300,
  single600sActualRaf: {
    status: 'INCOMPLETE_ENVIRONMENT_LIMIT',
    reason: '셸 1회 호출 상한 300초 → 단일 연속 실제 rAF 실행은 최대 약 240~285초. 600초 단일 연속 불가(우회·detach 금지).',
    priorEvidence: 'CMD-037 P0 · CMD-042 · CMD-045 P4(최장 235초)',
  },
  repeated235sMeasurement: 'PROHIBITED_BY_CMD046 (동일 300초 상한으로 이미 완료한 235초 계측 재반복 금지)',
  naturalSurvival10min: { status: 'PENDING_UNMEASURED', note: '10분 단일 자연 생존 4보스 미달(봇 최장 183.9/201.5/336.3/92.0초) — 이번 CMD 재측정 0' },
};

// ── CMD-033 환경 기록과 대조 ─────────────────────────────────────────────
let cmp033 = { available: false };
if (existsSync(CMD033_ENV)) {
  try {
    const prev = JSON.parse(readFileSync(CMD033_ENV, 'utf8'));
    const diffs = [];
    const cmp = (label, a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) diffs.push({ label, cmd033: a, now: b }); };
    cmp('host.cpus', prev.host?.cpus, host.cpus);
    cmp('host.memTotalBytes', prev.host?.memTotalBytes, host.memTotalBytes);
    cmp('software.browserDirs', prev.software?.browserDirs, browsersDir.entries);
    cmp('engines.chromium.status', prev.engines?.chromium?.status, engines.chromium.status);
    cmp('engines.chromium.version', prev.engines?.chromium?.version, engines.chromium.version);
    cmp('engines.firefox.status', prev.engines?.firefox?.status, engines.firefox.status);
    cmp('engines.webkit.status', prev.engines?.webkit?.status, engines.webkit.status);
    cmp('devices.androidChrome.status', prev.devices?.androidChrome?.status, devices.androidChrome.status);
    cmp('devices.iosSafari.status', prev.devices?.iosSafari?.status, devices.iosSafari.status);
    cmp('devices.hardwareGpu.status', prev.devices?.hardwareGpu?.status, devices.hardwareGpu.status);
    cmp('display.physical120Hz.status', prev.display?.physical120Hz?.status, display.physical120Hz.status);
    cmp('display.physical144Hz.status', prev.display?.physical144Hz?.status, display.physical144Hz.status);
    cmp033 = {
      available: true,
      source: CMD033_ENV,
      previousGeneratedAt: prev.generatedAt ?? null,
      diffCount: diffs.length,
      diffs,
      identicalOnAvailabilityFields: diffs.length === 0,
    };
  } catch (e) {
    cmp033 = { available: false, error: String(e) };
  }
}

const newAvailable = [
  engines.firefox.status === 'AVAILABLE' ? 'firefox' : null,
  engines.webkit.status === 'AVAILABLE' ? 'webkit' : null,
  devices.androidChrome.status === 'AVAILABLE' ? 'androidChrome' : null,
  devices.iosSafari.status === 'AVAILABLE' ? 'iosSafari' : null,
  devices.hardwareGpu.status === 'AVAILABLE' ? 'hardwareGpu' : null,
  display.physical120Hz.status === 'AVAILABLE' ? 'physical120Hz' : null,
  display.physical144Hz.status === 'AVAILABLE' ? 'physical144Hz' : null,
  longRun.single600sActualRaf.status === 'AVAILABLE' ? 'single600sActualRaf' : null,
].filter(Boolean);

const doc = {
  command: 'CMD-20261225-046 P0',
  title: '잔여 실행 환경 확인 (읽기 전용)',
  generatedAt: new Date().toISOString(),
  baseline: {
    live: 'Beta 6.4.5 44132bb',
    originMain: '21c7c73',
    worktree: '/workspace/BBS_remaining_qa_gameplay_cmd046',
    branch: 'tmp/remaining-qa-gameplay-cmd046',
  },
  host,
  software,
  engines,
  devices,
  display,
  longRun,
  priorRecords: {
    cmd033: '/workspace/BBS_cross_platform_qa_cmd033/docs/data/cross-platform-qa-cmd033/environment/environment.json',
    cmd037: 'docs/LONG_RUN_CONTINUOUS_QA_CMD037_20261229.md (P0 INCOMPLETE_ENVIRONMENT_LIMIT — 300초 상한)',
    cmd042: 'docs/data/long-run-heap-growth-cmd042 (235초 세션 · BOUNDED_WARMUP)',
    cmd045: 'docs/LONG_RUN_QA_INSTRUMENTATION_CMD045_20261229.md (P4 235초 · 300초 상한 유지)',
  },
  comparisonWithCmd033: cmp033,
  newAvailable,
  summary: {
    executableEngines: engines.chromium.status === 'AVAILABLE' ? ['chromium'] : [],
    unavailableEngines: ['firefox', 'webkit'].filter((k) => engines[k].status !== 'AVAILABLE'),
    unavailableEnvironments: Object.entries(devices).filter(([, v]) => v.status !== 'AVAILABLE').map(([k]) => k)
      .concat(['physical120Hz', 'physical144Hz']),
    longRun600s: longRun.single600sActualRaf.status,
    changedSinceCmd033: cmp033.available ? !cmp033.identicalOnAvailabilityFields : null,
    newApprovedEnvironmentFound: newAvailable.length > 0,
    decision: newAvailable.length > 0
      ? 'NEW_ENVIRONMENT_FOUND — P1 검토 필요'
      : 'NO_NEW_ENVIRONMENT — P1 보류(P0 유지: ENVIRONMENT_UNAVAILABLE / INCOMPLETE_ENVIRONMENT_LIMIT), P2 진행',
  },
};

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(doc, null, 2));
console.log(JSON.stringify(doc.summary, null, 2));
console.log('wrote', OUT);
