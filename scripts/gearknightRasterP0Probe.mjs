/**
 * CMD-20261225-010 P0 — 기어 나이트 '남은 래스터(Paint) 병목' 항목별 분리 계측 (로컬 전용 · QA 생략 실험).
 *
 * 실제 `src/game/gearKnightRender.ts`를 esbuild로 번들하되, QA 전용으로 항목 하나씩만 그리기를 생략한
 * 변형(ablation) 번들을 만들어 480×480 캔버스에 합성 장면(던진 기어 외출/귀환 · 회전기어 · 강화 검격 후속 기어)을
 * 반복 렌더한다. 매 프레임 getImageData(0,0,1,1)로 소프트웨어 래스터 flush를 강제하고 시간을 측정해
 * (full − 생략 변형) = 해당 항목의 대략적 래스터+호출 비용으로 귀속한다.
 * ※ 게임 소스·판정·공격 표시는 바꾸지 않는다(이 스크립트는 로컬 계측 전용, 실제 코드 반영 없음).
 *
 * 실행 예:
 *   PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
 *   LD_LIBRARY_PATH=/workspace/sysroot/lib:/workspace/syslibs/usr/lib/x86_64-linux-gnu \
 *   node scripts/gearknightRasterP0Probe.mjs --cand-dir . --out docs/data/gearknight-raster-cmd010/p0
 */
import { chromium } from 'playwright';
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i += 1) {
    const k = argv[i];
    if (!k.startsWith('--')) continue;
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) args[k.slice(2)] = true;
    else { args[k.slice(2)] = next; i += 1; }
  }
  return args;
}
const args = parseArgs(process.argv);
const CAND = path.resolve(args['cand-dir'] ?? '.');
const OUT = path.resolve(args.out ?? 'docs/data/gearknight-raster-cmd010/p0');
const FRAMES = Number(args.frames ?? 30);
const REPEATS = Number(args.repeats ?? 8);
fs.mkdirSync(OUT, { recursive: true });

function cut(src, a, b) {
  const i = src.indexOf(a);
  if (i < 0) throw new Error(`ablate cut: start not found: ${a.slice(0, 40)}`);
  const j = src.indexOf(b, i + a.length);
  if (j < 0) throw new Error(`ablate cut: end not found: ${b.slice(0, 40)}`);
  return src.slice(0, i) + src.slice(j);
}
function rep(src, a, b) {
  const i = src.indexOf(a);
  if (i < 0) throw new Error(`ablate rep: not found: ${a.slice(0, 50)}`);
  if (src.indexOf(a, i + 1) >= 0) throw new Error(`ablate rep: not unique: ${a.slice(0, 50)}`);
  return src.slice(0, i) + b + src.slice(i + a.length);
}

const ABLATIONS = {
  full: (s) => s,
  // ── 던져지는 기어(drawThrownGear) ──
  'thrown-none': (s) => rep(s, 'function drawThrownGear(ctx: CanvasRenderingContext2D, g: ThrownGear, tick: number): void {', 'function drawThrownGear(ctx: CanvasRenderingContext2D, g: ThrownGear, tick: number): void { if (true) return;'),
  'thrown-no-trail': (s) => cut(s, '  // ---- 진행 반대 방향 잔상 ----', '  // ---- 몸통: 강철 그라디언트 ----'),
  'thrown-no-ghost': (s) => cut(s, '  // 뒤따르는 유령 기어', '  ctx.restore();\n\n  // ---- 몸통: 강철 그라디언트 ----'),
  'thrown-no-shadow': (s) => rep(s,
    "\n  if (returning) {\n    ctx.shadowColor = AMBER;\n    ctx.shadowBlur = 14;\n  } else if (heavy) {\n    ctx.shadowColor = 'rgba(148, 163, 184, 0.75)';\n    ctx.shadowBlur = 5;\n  }", ''),
  'thrown-no-body-gradient': (s) => {
    const i = s.indexOf('  const body = ctx.createRadialGradient(');
    if (i < 0) throw new Error('body grad not found');
    const j = s.indexOf('  ctx.fillStyle = body;\n', i);
    return s.slice(0, i) + "  ctx.fillStyle = '#93a3b4';\n" + s.slice(j + '  ctx.fillStyle = body;\n'.length);
  },
  'thrown-no-body': (s) => rep(s, '  gearToothPath(ctx, r, teeth, heavy ? 4 : 3);\n  ctx.fill();\n  ctx.stroke();\n', ''),
  'thrown-no-inner-ring': (s) => cut(s, '  // 판 두께를 읽히게 하는 안쪽 링', '  // 스포크'),
  'thrown-no-spokes': (s) => cut(s, '  // 스포크', '  // 허브'),
  'thrown-no-hub': (s) => cut(s, '  // 허브', '  // 축 구멍'),
  'thrown-no-axle': (s) => cut(s, '  // 축 구멍', '  // 리벳'),
  'thrown-no-rivets': (s) => cut(s, '  // 리벳', '  ctx.restore();\n\n  // ---- 되돌아오는 기어 표식'),
  'thrown-no-return-ring': (s) => cut(s, '  // ---- 되돌아오는 기어 표식: 점선으로 맥동하는 금빛 테 ----', '  ctx.restore();\n}'),
  // ── 회전기어(drawRotor) ──
  'rotor-none': (s) => rep(s, 'function drawRotor(ctx: CanvasRenderingContext2D, rotor: Rotor, tick: number): void {', 'function drawRotor(ctx: CanvasRenderingContext2D, rotor: Rotor, tick: number): void { if (true) return;'),
  'rotor-no-wedge': (s) => cut(s, '  // ---- 안전 통로(이빨 사이) 옅은 냉광 ----', '  // ---- 회전하는 금속 이빨 ----'),
  'rotor-no-band-gradient': (s) => {
    const i = s.indexOf('    const band = ctx.createRadialGradient(');
    if (i < 0) throw new Error('band grad not found');
    const j = s.indexOf('    ctx.strokeStyle = band;\n', i);
    return s.slice(0, i) + '    ctx.strokeStyle = AMBER;\n' + s.slice(j + '    ctx.strokeStyle = band;\n'.length);
  },
  'rotor-no-shimmer': (s) => rep(s,
    "    ctx.lineWidth = 1.3;\n    ctx.strokeStyle = `rgba(254, 243, 199, ${0.45 + 0.2 * shimmer})`;\n    ctx.beginPath();\n    ctx.arc(0, 0, outerEdge - 0.8, from, to);\n    ctx.stroke();\n", ''),
  'rotor-no-grooves': (s) => cut(s, '    // 이빨 안쪽 홈', '    // 안전 통로 경계 마커'),
  'rotor-no-markers': (s) => cut(s, '    // 안전 통로 경계 마커: 이빨 끝단과 정확히 일치', '  }\n\n  // ---- 중심 안전 구멍 ----'),
  'rotor-no-hub': (s) => cut(s, '  // ---- 중심 안전 구멍 ----', '  ctx.restore();\n}\n\n/** 검격 연출과 발사 궤적'),
  // ── 강화 검격 후속 기어(drawEchoGearComet / drawStandingGear) ──
  'comet-none': (s) => rep(s, 'function drawEchoGearComet(\n', 'function drawEchoGearComet(\n'),
  'comet-no-comet': (s) => rep(s, '  if (alpha <= 0.02) return;\n  const ry = Math.max(5, half * 0.76 * 0.9);', '  if (alpha <= 0.02) return;\n  if (true) return;\n  const ry = Math.max(5, half * 0.76 * 0.9);'),
  'comet-no-standing': (s) => rep(s, '    drawStandingGear(ctx, x, 0, rx, rry, 9, spinBase + x / Math.max(4, rry) * 2, a);\n', ''),
  'comet-no-tail': (s) => cut(s, '  // 1) 꼬리 빛줄기: 선두에서 뒤로 길게 사라지는 유성 꼬리(가는 심 + 넓은 잔광).', '  // 2) 꼬리 스파크'),
  'comet-no-sparks': (s) => cut(s, '  // 2) 꼬리 스파크', '  // 3) 세운 톱니'),
};

// 수정: comet-none 은 drawEchoGearComet 의 꼬리/톱니 전체를 생략(호출부 그대로, 내부 early return)
ABLATIONS['comet-none'] = (s) => rep(s, '  if (alpha <= 0.02) return;\n  const ry = Math.max(5, half * 0.76 * 0.9);', '  if (alpha <= 0.02) return;\n  if (true) return;\n  const ry = Math.max(5, half * 0.76 * 0.9);');

const SRC_FILE = path.join(CAND, 'src/game/gearKnightRender.ts');
const srcText = fs.readFileSync(SRC_FILE, 'utf8');
const variants = Object.keys(ABLATIONS);

async function makeBundle(variant) {
  const outfile = path.join(OUT, `bundle-${variant}.js`);
  const ablated = ABLATIONS[variant](srcText);
  await build({
    stdin: { contents: "export { drawGearStructures } from './src/game/gearKnightRender.ts';", resolveDir: CAND, loader: 'ts' },
    bundle: true, format: 'iife', globalName: 'GKR', outfile, logLevel: 'silent',
    plugins: [{
      name: 'ablate',
      setup(b) {
        b.onLoad({ filter: /gearKnightRender\.ts$/ }, () => ({ contents: ablated, loader: 'ts' }));
      },
    }],
  });
  return outfile;
}

function PAGE() {
  const W = 480; const H = 480;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  // Canvas 호출 카운터
  const OPS = { on: false, n: 0 };
  const FN = ['save', 'restore', 'translate', 'rotate', 'beginPath', 'closePath', 'moveTo', 'lineTo', 'quadraticCurveTo', 'arc', 'ellipse', 'fill', 'stroke', 'fillRect', 'setLineDash', 'createLinearGradient', 'createRadialGradient', 'drawImage'];
  const PROP = ['fillStyle', 'strokeStyle', 'globalAlpha', 'lineWidth', 'shadowBlur', 'shadowColor'];
  const proto = CanvasRenderingContext2D.prototype;
  for (const name of FN) {
    const orig = proto[name];
    proto[name] = function (...a) { if (OPS.on) OPS.n += 1; return orig.apply(this, a); };
  }
  for (const prop of PROP) {
    const d = Object.getOwnPropertyDescriptor(proto, prop);
    if (!d || !d.set) continue;
    Object.defineProperty(proto, prop, { configurable: true, enumerable: d.enumerable, get: d.get, set(v) { if (OPS.on) OPS.n += 1; return d.set.call(this, v); } });
  }

  const gear = (over) => ({ x: 240, y: 110, originX: 240, originY: 110, vx: 3, vy: 1.2, r: 12, spin: 0, spinSpeed: 0.15, outFrames: 60, age: 12, returning: false, hitCooldown: 0, ...over });
  const OUT_SCENE = {
    attackKind: 'throw', rotors: [], slashes: [], chainGears: [], chainIndex: 0,
    thrown: [
      gear({ x: 120, y: 130, vx: 2.6, vy: 1.1, spin: 0.3 }),
      gear({ x: 180, y: 210, vx: -1.6, vy: 2.9, spin: 1.7 }),
      gear({ x: 250, y: 320, vx: 1.1, vy: -3.2, spin: 2.9 }),
      gear({ x: 320, y: 100, vx: 3.1, vy: 0.6, spin: 4.2 }),
      gear({ x: 90, y: 300, vx: 2.2, vy: 2.4, spin: 5.1 }),
      gear({ x: 360, y: 260, vx: -2.8, vy: -1.4, spin: 0.9 }),
      gear({ x: 300, y: 400, vx: 0.7, vy: 3.4, spin: 3.3 }),
      gear({ x: 150, y: 420, vx: -2.1, vy: -2.7, spin: 5.8 }),
      gear({ x: 400, y: 180, vx: 2.9, vy: -1.9, spin: 2.1 }),
      gear({ x: 60, y: 220, vx: 2.4, vy: 2.0, spin: 3.9 }),
      ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => gear({ x: 70 + i * 31, y: 70 + ((i * 53) % 330), r: 9, vx: Math.cos(i * 1.7) * 4, vy: Math.sin(i * 1.7) * 4, spin: i * 0.7, age: 8 + i, outFrames: 9999 })),
    ],
  };
  const RETURN_SCENE = {
    attackKind: 'throw', rotors: [], slashes: [], chainGears: [], chainIndex: 0,
    thrown: [
      gear({ x: 150, y: 150, vx: -2.4, vy: 2.1, spin: 0.6, returning: true, returnAngle: 1.1, age: 70 }),
      gear({ x: 330, y: 120, vx: 2.2, vy: 2.3, spin: 1.9, returning: true, returnAngle: -2.3, age: 74 }),
      gear({ x: 110, y: 350, vx: 2.8, vy: -2.0, spin: 3.4, returning: true, returnAngle: 0.4, age: 81 }),
      gear({ x: 380, y: 340, vx: -2.6, vy: -2.2, spin: 4.7, returning: true, returnAngle: -0.9, age: 88 }),
      gear({ x: 250, y: 400, vx: 0.5, vy: -3.4, spin: 2.7, returning: true, returnAngle: -1.6, age: 92 }),
      gear({ x: 240, y: 90, vx: -0.9, vy: 3.3, spin: 5.5, returning: true, returnAngle: 1.8, age: 67 }),
    ],
  };
  const ROTOR_SCENE = {
    attackKind: 'rotor', thrown: [], slashes: [], chainGears: [], chainIndex: 0,
    rotors: [
      { cx: 210, cy: 240, vx: 2.2, outerR: 136, teeth: 6, gapDeg: 39, armWidth: 26, angle: 0.4, spinSpeed: 0.0016, danger: true },
      { cx: 330, cy: 230, vx: -1.8, outerR: 124, teeth: 5, gapDeg: 50, armWidth: 24, angle: 2.2, spinSpeed: -0.002, danger: true },
    ],
  };
  // 단일 echo 검격 객체: 첫 호출(residue=40)에서 총 시간이 40으로 고정되고, 이후 residue=40−frame → age=frame(0..33)
  const echoSl = { orientation: 'v', pos: 150, width: 33, windup: 0, residue: 40, fired: true, echo: true, slashSign: 1 };
  const ECHO_SCENE = { attackKind: 'slash', rotors: [], thrown: [], chainGears: [], chainIndex: 0, slashes: [echoSl] };

  const drawScene = (name, frame) => {
    const R = window.GKR;
    if (name === 'thrown-out') R.drawGearStructures(ctx, OUT_SCENE, frame);
    else if (name === 'thrown-return') R.drawGearStructures(ctx, RETURN_SCENE, frame);
    else if (name === 'rotor') R.drawGearStructures(ctx, ROTOR_SCENE, frame);
    else if (name === 'echo') {
      // age=frame(0..33) 구간의 강화 검격 후속 기어 혜성을 그린다.
      echoSl.residue = 40 - frame;
      R.drawGearStructures(ctx, ECHO_SCENE, frame);
    }
  };

  window.__rasterRun = async (variant, scenes, frames, repeats) => {
    const res = { variant, scenes: {} };
    for (const scene of scenes) {
      // 워밍업(3프레임) — 번들/그라디언트/캐시 초기화 포함
      for (let f = 0; f < 3; f += 1) {
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H);
        OPS.on = false; drawScene(scene, 0); ctx.getImageData(0, 0, 1, 1);
      }
      const dts = [];
      let ops = 0;
      for (let f = 0; f < frames; f += 1) {
        // 한 프레임 값을 repeats회 그려 평균 → 0.1ms 타이머 분해능 보완
        let sum = 0;
        for (let r = 0; r < repeats; r += 1) {
          ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H);
          OPS.n = 0; OPS.on = true;
          const t0 = performance.now();
          drawScene(scene, f);
          ctx.getImageData(0, 0, 1, 1);
          const dt = performance.now() - t0;
          OPS.on = false;
          if (r === 0) ops += OPS.n;
          sum += dt;
        }
        if (f >= 4) dts.push(sum / repeats);
      }
      dts.sort((a, b) => a - b);
      const med = dts[Math.floor(dts.length / 2)];
      const mean = dts.reduce((a, v) => a + v, 0) / dts.length;
      res.scenes[scene] = { medianMs: +med.toFixed(3), meanMs: +mean.toFixed(3), minMs: +dts[0].toFixed(3), maxMs: +dts[dts.length - 1].toFixed(3), callsPerFrame: +(ops / dts.length).toFixed(1) };
    }
    return res;
  };
}

const browser = await chromium.launch({ headless: true });
const SCENES = ['thrown-out', 'thrown-return', 'rotor', 'echo'];
// 장면별로 의미 있는 변형만 실행한다.
const PLAN = {
  'thrown-out': ['full', 'thrown-none', 'thrown-no-trail', 'thrown-no-ghost', 'thrown-no-shadow', 'thrown-no-body-gradient', 'thrown-no-body', 'thrown-no-inner-ring', 'thrown-no-spokes', 'thrown-no-hub', 'thrown-no-axle', 'thrown-no-rivets'],
  'thrown-return': ['full', 'thrown-none', 'thrown-no-trail', 'thrown-no-ghost', 'thrown-no-shadow', 'thrown-no-body-gradient', 'thrown-no-body', 'thrown-no-inner-ring', 'thrown-no-spokes', 'thrown-no-hub', 'thrown-no-axle', 'thrown-no-rivets', 'thrown-no-return-ring'],
  rotor: ['full', 'rotor-none', 'rotor-no-wedge', 'rotor-no-band-gradient', 'rotor-no-shimmer', 'rotor-no-grooves', 'rotor-no-markers', 'rotor-no-hub'],
  echo: ['full', 'comet-none', 'comet-no-standing', 'comet-no-tail', 'comet-no-sparks'],
};
const bundles = {};
for (const v of variants) bundles[v] = await makeBundle(v);

const results = [];
try {
  for (const scene of SCENES) {
    for (const v of PLAN[scene]) {
      const page = await browser.newPage({ viewport: { width: 600, height: 600 }, deviceScaleFactor: 1 });
      await page.setContent('<!doctype html><html><body style="margin:0;background:#0b1220"></body></html>');
      await page.evaluate(PAGE);
      await page.addScriptTag({ path: bundles[v] });
      const r = await page.evaluate(([variant, sc, frames, repeats]) => window.__rasterRun(variant, [sc], frames, repeats), [v, scene, FRAMES, REPEATS]);
      await page.close();
      const row = { scene, variant: v, ...r.scenes[scene] };
      results.push(row);
      console.log(`${scene.padEnd(14)} ${v.padEnd(24)} median=${row.medianMs}ms mean=${row.meanMs}ms calls=${row.callsPerFrame}`);
    }
  }
} finally {
  await browser.close();
}

// 요약: 각 장면 full 대비 생략 변형의 delta(절감 추정)
const summary = {};
for (const scene of SCENES) {
  const rows = results.filter((r) => r.scene === scene);
  const full = rows.find((r) => r.variant === 'full');
  const noneKey = scene === 'thrown-out' || scene === 'thrown-return' ? 'thrown-none' : scene === 'rotor' ? 'rotor-none' : 'comet-none';
  summary[scene] = {
    fullMedianMs: full.medianMs, fullCallsPerFrame: full.callsPerFrame,
    items: rows.filter((r) => r.variant !== 'full').map((r) => ({
      variant: r.variant, medianMs: r.medianMs,
      deltaMs: +(full.medianMs - r.medianMs).toFixed(3),
      deltaPct: +(((full.medianMs - r.medianMs) / full.medianMs) * 100).toFixed(1),
      callsPerFrame: r.callsPerFrame,
      savedCalls: +(full.callsPerFrame - r.callsPerFrame).toFixed(1),
    })),
  };
}
const doc = {
  generatedAt: new Date().toISOString(), candDir: CAND, frames: FRAMES,
  method: 'esbuild ablation 번들(항목별 그리기 생략) · 480×480 · 프레임마다 getImageData(0,0,1,1) flush로 소프트웨어 래스터 강제 · 워밍업 3 + 측정 30프레임 중앙값 · headless Chromium 데스크톱 무스로틀(1×)',
  note: 'deltaMs = full − 생략변형(양수일수록 해당 항목 비용 큼). 소음 ±몇 % 있음. QA 전용 계측이며 게임 코드에는 반영하지 않음.',
  summary, results,
};
fs.writeFileSync(path.join(OUT, 'result.json'), `${JSON.stringify(doc, null, 2)}\n`);
console.log('saved', path.join(OUT, 'result.json'));
