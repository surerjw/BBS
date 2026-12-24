/**
 * CMD-20261225-008 P3-a — 기어 나이트 렌더러 합성 상태 픽셀 동등성 하네스 (소스 무변경 · 로컬).
 *   기준선(src ceefd94) 과 후보(src 작업 트리) 의 gearKnightRender/bossPortraitRender 모듈을 각각 esbuild 번들로
 *   묶어, 같은 합성 상태(던진 기어·회전기어·검격·연쇄 기어·피격/폭주·검 자세·타이틀 초상·무한 오라/배너)를
 *   480×480 Canvas에 그려 RGBA SHA-256을 비교한다.
 *
 * 실행 예:
 *   node scripts/gearRenderEquivalence.mjs --base-dir /workspace/BBS_chrono_cache_cmd006 --cand-dir /workspace/BBS_gearknight_render_cmd008 \
 *        --label a --out docs/data/gearknight-render-cmd008/equiv-synth/a
 */
import { chromium } from 'playwright';
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import http from 'node:http';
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
const CAND = path.resolve(args['cand-dir'] ?? process.cwd());
const BASE = path.resolve(args['base-dir'] ?? '/workspace/BBS_chrono_cache_cmd006');
const LABEL = args.label ?? 'cand';
const OUT = path.resolve(args.out ?? path.join('docs', 'data', 'gearknight-render-cmd008', 'equiv-synth', LABEL));
const ENTRY = path.join(CAND, 'scripts', 'gearRenderHarnessEntry.js');
fs.mkdirSync(OUT, { recursive: true });

async function bundle(tag, srcDir) {
  const out = path.join(OUT, `${tag}-bundle.js`);
  await build({
    entryPoints: [ENTRY],
    bundle: true,
    format: 'iife',
    outfile: out,
    logLevel: 'silent',
    alias: {
      'gear-render': path.join(srcDir, 'src/game/gearKnightRender.ts'),
      'gear-curve': path.join(srcDir, 'src/game/gearKnightCurve.ts'),
    },
  });
  return out;
}

const baseBundle = await bundle('baseline', BASE);
const candBundle = await bundle('candidate', CAND);

// ───────── 페이지 측 합성 시나리오 ─────────
function PAGE_SCENARIOS() {
  let R;
  const W = 480;
  const H = 480;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const sha = (bytes) => crypto.subtle.digest('SHA-256', bytes).then((b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join(''));

  const results = [];
  const stats = (data) => {
    let non = 0; let sum = 0;
    for (let i = 0; i < data.length; i += 4) { if (data[i + 3] > 0) { non += 1; sum += data[i] + data[i + 1] + data[i + 2]; } }
    return { nonTransparent: non, sumRGB: sum };
  };
  const PNG_NAMES = new Set((window.__pngNames || []));
  async function snap(name, group, meta = {}) {
    const img = ctx.getImageData(0, 0, W, H).data;
    const h = await sha(img);
    const row = { name, group, sha256: h, ...stats(img), ...meta };
    if (PNG_NAMES.has(name)) row.png = canvas.toDataURL('image/png');
    results.push(row);
  }
  const clear = (bg = null) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.setLineDash([]);
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'rgba(0, 0, 0, 0)';
    ctx.clearRect(0, 0, W, H);
    if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H); }
    ctx.save();
  };
  const done = () => ctx.restore();

  async function run() {
    R = window.__gearRender;
    // 1) 보스 본체 — tick·피격·폭주(색상) · 배경 유무
    for (const tick of [1, 17, 37, 120, 599, 1234]) {
      for (const hurt of [0, 8]) {
        for (const rage of [0, 0.34, 0.36, 0.75, 1]) {
          for (const bg of [null, '#0b1220']) {
            clear(bg);
            R.drawGearKnightBoss(ctx, 240, 110, tick, hurt, rage, undefined);
            done();
            await snap(`boss-t${tick}-h${hurt}-r${rage}-${bg ? 'bg' : 'alpha'}`, 'boss');
          }
        }
      }
    }

    // 2) 검 자세(swordSwingPose) — 일반 검격 windup→fired residue, echo(검을 다시 휘두르지 않음)
    {
      const sl = { orientation: 'h', pos: 60, width: 39, windup: 36, residue: 40, fired: false, slashSign: 1 };
      const echo = { orientation: 'h', pos: 180, width: 39, windup: 90, residue: 40, fired: false, slashSign: 1, echo: true };
      const slashes = [sl, echo];
      let t = 1;
      for (let w = 36; w >= 1; w -= 3) {
        sl.windup = w; echo.windup = w + 54;
        clear('#0b1220'); R.drawGearKnightBoss(ctx, 240, 110, t, 0, 0, slashes); done();
        await snap(`sword-windup-${w}`, 'sword-pose');
        t += 1;
      }
      sl.fired = true; sl.windup = 0; sl.residue = 40; echo.fired = true; echo.windup = 0; echo.residue = 40;
      for (let res = 40; res >= 1; res -= 1) {
        sl.residue = res; echo.residue = res;
        clear('#0b1220'); R.drawGearKnightBoss(ctx, 240, 110, t, 0, 0.5, slashes); done();
        if (res === 40 || res === 39 || res === 30 || res === 22 || res === 23 || res === 10 || res === 1) await snap(`sword-fire-res${res}`, 'sword-pose');
        t += 1;
      }
    }

    // 3) 던진 기어 — 일반(r12 heavy) / 톱니 탄환(r9) / 외출·귀환(returnAngle) / 잔상·그림자·리벳
    {
      const mk = (over) => ({ x: 240, y: 110, originX: 240, originY: 110, vx: 3, vy: 1.2, r: 12, spin: 0, spinSpeed: 0.15, outFrames: 60, age: 12, returning: false, hitCooldown: 0, ...over });
      const gears = [
        mk({ x: 300, y: 180, spin: 0.4 }),
        mk({ x: 120, y: 300, vx: -2.4, vy: 2.1, spin: 2.2, age: 40 }),
        mk({ x: 380, y: 90, vx: 1, vy: -3, spin: 5.1, returning: true, returnAngle: 1.1 }),
        mk({ x: 90, y: 120, vx: -3, vy: -1, spin: 0.9, returning: true, returnAngle: -2.3 }),
        mk({ x: 250, y: 250, r: 9, vx: 4, vy: 0.5, spin: 3.3, age: 8 }),
        mk({ x: 330, y: 330, r: 9, vx: -4, vy: -2, spin: 1.7, age: 30 }),
        mk({ x: 60, y: 400, r: 9, vx: 2, vy: -2, spin: 4.4, returning: true, returnAngle: 0.2 }),
      ];
      for (const tick of [1, 25, 60]) {
        for (const bg of [null, '#0b1220']) {
          clear(bg);
          R.drawGearStructures(ctx, { attackKind: 'throw', rotors: [], thrown: gears, slashes: [], chainGears: [], chainIndex: 0 }, tick);
          done();
          await snap(`thrown-t${tick}-${bg ? 'bg' : 'alpha'}`, 'thrown');
        }
      }
    }

    // 4) 회전기어 — 난이도별 outerR/teeth/gapDeg/armWidth(쉬움·보통·어려움·불가능·무한 변형), 여러 각도·tick
    {
      const specs = [
        { outerR: 112, teeth: 4, gapDeg: 60, armWidth: 22 },
        { outerR: 124, teeth: 5, gapDeg: 50, armWidth: 24 },
        { outerR: 136, teeth: 6, gapDeg: 39, armWidth: 26 },
        { outerR: 136, teeth: 6, gapDeg: 45, armWidth: 26 },
      ];
      let idx = 0;
      for (const sp of specs) {
        for (const angle of [0, 0.37, 1.9, 4.4]) {
          for (const tick of [1, 33]) {
            for (const bg of [null, '#0b1220']) {
              const rotor = { cx: 240 + (idx % 3) * 15, cy: 240, vx: 2.2, angle, spinSpeed: 0.0016, danger: true, ...sp };
              clear(bg);
              R.drawGearStructures(ctx, { attackKind: 'rotor', rotors: [rotor], thrown: [], slashes: [], chainGears: [], chainIndex: 0 }, tick);
              done();
              await snap(`rotor-${sp.teeth}t-${sp.gapDeg}g-a${angle}-t${tick}-${bg ? 'bg' : 'alpha'}`, 'rotor');
      }
          }
        }
        idx += 1;
      }
      // 두 대 동시(어려움 3단계·무한 다중)
      for (const bg of [null, '#0b1220']) {
        const rotors = [
          { cx: 200, cy: 153, vx: 2.6, outerR: 136, teeth: 6, gapDeg: 39, armWidth: 26, angle: 0.8, spinSpeed: 0.002, danger: true },
          { cx: 390, cy: 326, vx: -2.6, outerR: 136, teeth: 6, gapDeg: 39, armWidth: 26, angle: 2.4, spinSpeed: -0.002, danger: true },
          { cx: 300, cy: 240, vx: 2.21, outerR: 136, teeth: 6, gapDeg: 45, armWidth: 26, angle: 5.5, spinSpeed: 0.0016, danger: true },
        ];
        clear(bg);
        R.drawGearStructures(ctx, { attackKind: 'rotor', rotors, thrown: [], slashes: [], chainGears: [], chainIndex: 0 }, 77);
        done();
        await snap(`rotor-multi-${bg ? 'bg' : 'alpha'}`, 'rotor');
      }
    }

    // 5) 연쇄 기어 — 비맞물림(카운트다운 링)·맞물림(금빛·그림자·잔상)
    {
      const chainGears = [
        { x: 100, y: 70, vx: 5, r: 24, angle: 0.3, spinSpeed: 0.05, engaged: false, shotsFired: false, engageAt: 18, shots: 5, active: true },
        { x: 260, y: 235, vx: 5, r: 24, angle: 2.1, spinSpeed: 0.05, engaged: false, shotsFired: false, engageAt: 7, shots: 5, active: true },
        { x: 380, y: 400, vx: 5, r: 24, angle: 4.4, spinSpeed: 0.05, engaged: true, shotsFired: true, engageAt: 0, shots: 5, active: true },
        { x: 50, y: 400, vx: 5, r: 24, angle: 5.9, spinSpeed: 0.05, engaged: true, shotsFired: false, engageAt: 0, shots: 5, active: false },
      ];
      for (const tick of [1, 30, 61, 90]) {
        for (const bg of [null, '#0b1220']) {
          clear(bg);
          R.drawGearStructures(ctx, { attackKind: 'chain', rotors: [], thrown: [], slashes: [], chainGears, chainIndex: 0 }, tick);
          done();
          await snap(`chain-t${tick}-${bg ? 'bg' : 'alpha'}`, 'chain');
        }
      }
    }

    // 6) 검격 예고 — progress 전 구간(0·1·6·12·18·24눈금), 일반/강화(폭 33), 수평/수직, echo 강조
    {
      for (const orientation of ['h', 'v']) {
        for (const [width, echo] of [[39, false], [33, false], [33, true]]) {
          const sl = { orientation, pos: 120, width, windup: 36, residue: 40, fired: false, slashSign: 1, ...(echo ? { echo: true } : {}) };
          let t = 1;
          for (const w of [36, 33, 30, 24, 18, 12, 6, 3, 1]) {
            sl.windup = w;
            for (const bg of [null, '#0b1220']) {
              clear(bg);
              R.drawGearStructures(ctx, { attackKind: 'slash', rotors: [], thrown: [], slashes: [sl], chainGears: [], chainIndex: 0 }, t);
              done();
              await snap(`slash-windup-${orientation}-w${width}-${echo ? 'echo' : 'std'}-wu${w}-${bg ? 'bg' : 'alpha'}`, 'slash-windup');
            }
            t += 1;
          }
          // 발사 후 residue 전 구간(섬광 age<3, 팽창/수축, 잔광)
          sl.fired = true; sl.windup = 0;
          for (let res = 40; res >= 1; res -= 1) {
            sl.residue = res;
            if ([40, 39, 38, 37, 36, 34, 30, 24, 16, 8, 3, 1].includes(res)) {
              for (const bg of [null, '#0b1220']) {
                clear(bg);
                R.drawGearStructures(ctx, { attackKind: 'slash', rotors: [], thrown: [], slashes: [sl], chainGears: [], chainIndex: 0 }, t);
                done();
                await snap(`slash-strike-${orientation}-w${width}-${echo ? 'echo' : 'std'}-res${res}-${bg ? 'bg' : 'alpha'}`, 'slash-strike');
              }
            }
            t += 1;
          }
        }
      }
      // 강화 2연(일반 + echo 동시): 같은 자리 겹침 그리기 순서
      {
        const base = { orientation: 'v', pos: 150, width: 33, windup: 24, residue: 40, fired: false, slashSign: 1 };
        const echo = { ...base, windup: 78, echo: true };
        const slashes = [base, echo];
        let t = 1;
        for (let step = 0; step < 90; step += 1) {
          if (base.windup > 0) base.windup -= 1; else { base.fired = true; base.residue = Math.max(1, base.residue - 1); }
          if (echo.windup > 0) echo.windup -= 1; else { echo.fired = true; echo.residue = Math.max(1, echo.residue - 1); }
          if ([1, 12, 23, 25, 30, 37, 45, 55, 62, 63, 70, 80, 89].includes(step + 1)) {
            clear('#0b1220');
            R.drawGearStructures(ctx, { attackKind: 'slash', rotors: [], thrown: [], slashes, chainGears: [], chainIndex: 0 }, t);
            done();
            await snap(`slash-enhanced-pair-step${step + 1}`, 'slash-strike');
          }
          t += 1;
        }
      }
    }

    // 7) 무한모드 오라·사이클 배너
    {
      for (const cycle of [1, 4, 8, 10, 12]) {
        for (const tick of [1, 45]) {
          const accent = R.cycleAccent(cycle);
          for (const bg of [null, '#0b1220']) {
            clear(bg);
            R.drawCycleAura(ctx, cycle, tick, accent, 0.7);
            done();
            await snap(`aura-c${cycle}-t${tick}-${bg ? 'bg' : 'alpha'}`, 'cycle-aura');
          }
        }
      }
      const accent = R.cycleAccent(8);
      for (const [life, maxLife] of [[58, 60], [40, 60], [22, 60], [10, 60], [1, 60]]) {
        clear('#0b1220');
        R.drawCycleBanner(ctx, { text: 'CYCLE 8', sub: '8사이클 · 강화', life, maxLife, accent: accent.main, soft: accent.soft });
        done();
        await snap(`banner-life${life}`, 'cycle-banner');
      }
    }

    // 8) 타이틀 초상(BossPortrait.tsx와 같은 캔버스 크기·스케일·tv준비): 200×160 CSS dpr2 → 400×320, scale 0.6, translate(w/2, h/2+2*scale)
    {
      const pc = document.createElement('canvas');
      pc.width = 400; pc.height = 320;
      const pctx = pc.getContext('2d');
      for (const rage of [0, 0.36, 1]) {
        for (const tick of [1, 2, 30, 120, 300]) {
          pctx.setTransform(2, 0, 0, 2, 0, 0);
          pctx.clearRect(0, 0, 200, 160);
          pctx.save();
          pctx.translate(100, 80 + 2 * 0.6);
          pctx.scale(0.6, 0.6);
          R.drawGearKnightBoss(pctx, 0, 0, tick, 0, rage);
          pctx.restore();
          const img = pctx.getImageData(0, 0, 400, 320).data;
          const h = await sha(img);
          const row = { name: `portrait-rage${rage}-t${tick}`, group: 'title-portrait', sha256: h, ...stats(img) };
          if (PNG_NAMES.has(row.name)) row.png = pc.toDataURL('image/png');
          results.push(row);
        }
      }
    }
    return results;
  }
  window.__runGearRenderScenarios = run;
}

const browser = await chromium.launch({ headless: true });
const server = http.createServer((req, res) => {
  const u = (req.url ?? '/').split('?')[0];
  if (u === '/' || u === '/index.html') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end('<!doctype html><html><body></body></html>'); return; }
  const f = path.join(OUT, path.basename(decodeURIComponent(u)));
  if (!fs.existsSync(f)) { res.writeHead(404); res.end('nf'); return; }
  res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
  res.end(fs.readFileSync(f));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
async function runBundle(file, tag) {
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'domcontentloaded' });
  await page.evaluate((names) => { window.__pngNames = names; }, (args.pngs ? String(args.pngs).split(',') : []));
  await page.evaluate(PAGE_SCENARIOS);
  await page.addScriptTag({ url: `http://127.0.0.1:${port}/${tag}-bundle.js` });
  return page.evaluate(() => window.__runGearRenderScenarios());
}

let baseRes; let candRes;
try {
  baseRes = await runBundle(baseBundle, 'baseline');
  candRes = await runBundle(candBundle, 'candidate');
} finally {
  await browser.close();
  server.close();
}

const byName = new Map(candRes.map((r) => [r.name, r]));
if (args.pngs) {
  for (const b of baseRes) {
    if (!b.png) continue;
    const c = byName.get(b.name);
    fs.writeFileSync(path.join(OUT, `base-${b.name}.png`), Buffer.from(b.png.split(',')[1], 'base64'));
    if (c && c.png) fs.writeFileSync(path.join(OUT, `cand-${b.name}.png`), Buffer.from(c.png.split(',')[1], 'base64'));
  }
}
for (const r of baseRes) delete r.png;
for (const r of candRes) delete r.png;
const compared = [];
let exact = 0;
const mismatches = [];
for (const b of baseRes) {
  const c = byName.get(b.name);
  if (!c) { mismatches.push({ name: b.name, reason: 'missing-in-candidate' }); continue; }
  const same = b.sha256 === c.sha256;
  if (same) exact += 1; else mismatches.push({ name: b.name, group: b.group, base: b, cand: c });
  compared.push({ name: b.name, group: b.group, same });
}
const groups = {};
for (const c of compared) {
  const g = groups[c.group] || (groups[c.group] = { total: 0, exact: 0 });
  g.total += 1; if (c.same) g.exact += 1;
}
const report = {
  label: LABEL, baseSrc: BASE, candSrc: CAND, generatedAt: new Date().toISOString(),
  method: '합성 상태 렌더러 픽셀 비교 · 480×480 RGBA SHA-256(타이틀 초상은 400×320) · 배경 투명/어두운 단색 2종',
  total: baseRes.length, exact, mismatchCount: mismatches.length, groups,
  mismatches: mismatches.slice(0, 40), candidateOnly: candRes.filter((r) => !baseRes.some((b) => b.name === r.name)).map((r) => r.name),
  results: candRes,
};
fs.writeFileSync(path.join(OUT, 'result.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log(`synth equiv ${LABEL}: ${exact}/${baseRes.length} exact · mismatches ${mismatches.length} · groups ${JSON.stringify(groups)}`);
if (mismatches.length) console.log('first mismatches:', mismatches.slice(0, 5).map((m) => m.name).join(', '));
