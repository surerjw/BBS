/**
 * 모바일 HUD QA — 뷰포트 4종 × 조이스틱 3모드 계측 하네스 (2026-12-11, Beta 4.2.10)
 *
 * 게임 코드를 건드리지 않고, 배포본을 Playwright(Chromium) 뷰포트 에뮬레이션으로 열어
 * HUD 요소의 bounding box·겹침·상자 밖 넘침·글자 크기/대비·탭 영역·가로 안내 화면을 측정하고 스크린숍을 남긴다.
 *
 * 준비(저장소 의존성에는 넣지 않는다 — CI 빌드에 영향 없음):
 *   npm i --no-save playwright && npx playwright install chromium
 *
 * 실행:
 *   node scripts/mobileHudQa.mjs
 *   QA_VIEWPORTS=360x640 node scripts/mobileHudQa.mjs              # 일부 뷰포트만
 *   QA_MODES=auto node scripts/mobileHudQa.mjs                     # 일부 조이스틱 모드만
 *   QA_URL=https://surerjw.github.io/BBS/ QA_OUT=./tmp/qa node scripts/mobileHudQa.mjs
 *
 * 결과: $QA_OUT/results.json, $QA_OUT/*.png
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const URL_ = process.env.QA_URL || 'https://surerjw.github.io/BBS/';
const OUT = process.env.QA_OUT || path.join(process.cwd(), 'tmp', 'mobile-hud-qa');
fs.mkdirSync(OUT, { recursive: true });

const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const UA_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

const now = new Date().toISOString();
const bestEntry = (boss, cycle, stage, ms) => ({
  key: `${boss}:endless:impossible:survival`, bossId: boss, mode: 'endless', difficulty: 'impossible',
  metric: 'survival', survivalMs: ms, survivalSeconds: Math.floor(ms / 1000), cycle, stage, reachVersion: 2,
  hpLeft: 0, outcome: 'defeat', achievedAt: now, updatedAt: now, schemaVersion: 1, synced: false,
  syncId: `qa-${boss}`, syncedAt: null,
});
// '최고 대비' 바와 '도달/최고' 행까지 렌더되는 상태를 재현하려고 최고 기록을 심는다(이 브라우저 프로필에만 저장).
const SEED = {
  schemaVersion: 1, updatedAt: now,
  records: [bestEntry('gearknight', 9, 3, 754000), bestEntry('chrono', 7, 2, 512000), bestEntry('void', 6, 4, 623000)],
};

/* ---------------- 페이지 안에서 실행되는 계측 함수 ---------------- */
function MEASURE() {
  const W = innerWidth, H = innerHeight;
  const R = (el) => {
    if (!el) return null;
    const b = el.getBoundingClientRect();
    return { x: +b.x.toFixed(1), y: +b.y.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1), right: +b.right.toFixed(1), bottom: +b.bottom.toFixed(1) };
  };
  const all = [...document.querySelectorAll('*')];
  const txt = (el) => (el.textContent || '').replace(/\s+/g, ' ').trim();
  const deepest = (pred) => {
    const c = all.filter(pred);
    return c.length ? c.sort((a, b) => a.querySelectorAll('*').length - b.querySelectorAll('*').length)[0] : null;
  };
  const parseColor = (s) => {
    const m = s.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  };
  const lum = (c) => {
    const f = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  const blend = (top, bot) => ({ r: top.r * top.a + bot.r * (1 - top.a), g: top.g * top.a + bot.g * (1 - top.a), b: top.b * top.a + bot.b * (1 - top.a), a: 1 });
  const effBg = (el) => {
    let node = el, acc = null;
    while (node && node !== document.documentElement) {
      const c = parseColor(getComputedStyle(node).backgroundColor);
      if (c && c.a > 0) { acc = acc ? blend(acc, c) : c; if (c.a >= 0.999) return acc; }
      node = node.parentElement;
    }
    return acc || { r: 2, g: 6, b: 23, a: 1 };
  };
  const contrast = (el) => {
    const fg0 = parseColor(getComputedStyle(el).color);
    if (!fg0) return null;
    const bg = effBg(el);
    const fg = fg0.a < 1 ? blend(fg0, bg) : fg0;
    const L1 = lum(fg), L2 = lum(bg);
    return +((Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05)).toFixed(2);
  };
  const style = (el) => {
    if (!el) return null;
    const cs = getComputedStyle(el);
    const r = R(el);
    return {
      text: txt(el).slice(0, 60),
      fontSize: parseFloat(cs.fontSize),
      weight: cs.fontWeight,
      color: cs.color,
      contrast: contrast(el),
      rect: r,
      lineHeight: parseFloat(cs.lineHeight) || null,
      lineCount: Math.round(r.h / (parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) || 1)),
    };
  };

  const canvas = document.querySelector('canvas');
  const h1 = document.querySelector('h1');
  const btn = (re) => deepest((el) => el.tagName === 'BUTTON' && re.test(txt(el)));
  const back = btn(/^(타이틀로|기록 없이 나가기)$/);
  // 전투 화면의 헤더 1행(나가기 / 사운드). 타이틀 화면에는 없다.
  const headerRow = back ? back.parentElement : null;
  const headerRow2 = h1 && h1.parentElement !== headerRow ? h1.parentElement : null;
  const headerLabel = deepest((el) => el.tagName === 'SPAN' && /^(사이클 \d+ · \d+단계|\d+사이클 · \d+단계|\d+단계 · 불가능|\d+단계 패턴|연습모드|최종 폭주)$/.test(txt(el)));
  const soundBtn = headerRow ? [...headerRow.querySelectorAll('button')].find((b) => b !== back) : null;
  const hpOuter = deepest((el) => (el.className || '').toString().includes('h-4 bg-slate-800 rounded-full'));
  const heartsWrap = deepest((el) => (el.className || '').toString().includes('absolute bottom-2'));
  const joystick = deepest((el) => (el.className || '').toString().includes('h-28 w-28'));
  const joystickLabel = deepest((el) => el.tagName === 'SPAN' && txt(el) === '이동 조이스틱');
  const msgP = deepest((el) => el.tagName === 'P' && el.parentElement && /min-h-\[(48|44)px\]/.test((el.parentElement.className || '').toString()));
  const msgBox = msgP ? msgP.parentElement : null;
  const timer = deepest((el) => el.tagName === 'SPAN' && /^생존 \d/.test(txt(el)));
  const turn = deepest((el) => el.tagName === 'SPAN' && /^(회피 중\.\.\.|폭주 \d|폭주 준비|시간 역행 중)/.test(txt(el)));
  const attackBtn = btn(/^공격!$/);
  const cycleRow = deepest((el) => el.tagName === 'SPAN' && /^CYCLE\s*\d+/.test(txt(el)) && (el.className || '').toString().includes('font-black'));
  const cyclePanel = cycleRow ? cycleRow.closest('div.w-full') : null;
  const stageSpan = cycleRow ? deepest((el) => el.tagName === 'SPAN' && cycleRow.contains(el) && /\d+단계$/.test(txt(el)) && !/CYCLE/.test(txt(el))) : null;
  const dots = cycleRow ? [...cycleRow.querySelectorAll('span')].find((s) => s.getAttribute('aria-hidden') === 'true') : null;
  const reachRow = deepest((el) => el.tagName === 'SPAN' && /^도달 /.test(txt(el)));
  const reachWrap = reachRow ? reachRow.parentElement : null;
  const bestBarRow = cyclePanel ? [...cyclePanel.children].find((c) => c !== cycleRow && /최고 대비/.test(txt(c))) : null;
  const patchBtn = btn(/^패치노트$/);
  const settingsBtn = btn(/^설정$/);
  const version = deepest((el) => el.tagName === 'SPAN' && /^Beta \d/.test(txt(el)));
  const notice = document.querySelector('[role="alertdialog"][aria-label="세로 화면 안내"]');
  const noticeText = notice ? deepest((el) => el.tagName === 'P' && notice.contains(el)) : null;
  const arenaWrap = canvas ? canvas.parentElement : null;

  const rects = {
    headerRow: R(headerRow), headerRow2: R(headerRow2), back: R(back), h1: R(h1), headerLabel: R(headerLabel), soundBtn: R(soundBtn),
    hpBar: R(hpOuter), canvas: R(canvas), hearts: R(heartsWrap), joystick: R(joystick), joystickLabel: R(joystickLabel),
    cyclePanel: R(cyclePanel), cycleRow: R(cycleRow), dots: R(dots), stage: R(stageSpan), timer: R(timer),
    bestBarRow: R(bestBarRow), reachWrap: R(reachWrap),
    msgBox: R(msgBox), msgP: R(msgP), turn: R(turn), attack: R(attackBtn), patchBtn: R(patchBtn), settingsBtn: R(settingsBtn), version: R(version),
    notice: R(notice),
  };

  const gap = (a, b) => (a && b ? +(b.x - a.right).toFixed(1) : null);
  const inter = (a, b) => (a && b ? { w: +(Math.min(a.right, b.right) - Math.max(a.x, b.x)).toFixed(1), h: +(Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y)).toFixed(1) } : null);

  // 헤더 행 내부 간격(1행: 나가기↔사운드, 2행: 제목↔라벨)
  const kidGaps = (row) => {
    if (!row) return null;
    const kids = [...row.children].map((el) => ({ text: txt(el).slice(0, 24), rect: R(el) }));
    return kids.length >= 2 ? kids.slice(0, -1).map((k, i) => +(kids[i + 1].rect.x - k.rect.right).toFixed(1)) : [];
  };

  // 부모 패딩 박스 밖으로 넘친 자식만 계산(부모-자식 포함관계 무시)
  const boxOut = (parent, child, name) => {
    if (!parent || !child || !parent.contains(child)) return null;
    const cs = getComputedStyle(parent);
    const pb = parent.getBoundingClientRect(), cb = child.getBoundingClientRect();
    const out = {
      name,
      right: +(cb.right - (pb.right - parseFloat(cs.paddingRight))).toFixed(1),
      left: +((pb.left + parseFloat(cs.paddingLeft)) - cb.left).toFixed(1),
      bottom: +(cb.bottom - (pb.bottom - parseFloat(cs.paddingBottom))).toFixed(1),
      top: +((pb.top + parseFloat(cs.paddingTop)) - cb.top).toFixed(1),
    };
    return Math.max(out.right, out.left, out.bottom, out.top) > 0.5 ? out : null;
  };
  // 서로 다른 HUD 조각 사이의 실제 겹침(부모-자식 쌍은 제외)
  const overlapEls = {
    back, h1, headerLabel, soundBtn, hpBar: hpOuter, canvas, hearts: heartsWrap, joystick,
    cyclePanel, cycleRow, timer, msgBox, msgP, turn, attack: attackBtn, patchBtn, settingsBtn,
  };
  const overlapKeys = ['back', 'h1', 'headerLabel', 'soundBtn', 'hpBar', 'canvas', 'hearts', 'joystick', 'cyclePanel', 'cycleRow', 'timer', 'msgBox', 'msgP', 'turn', 'attack', 'patchBtn', 'settingsBtn'];
  const overlaps = [];
  for (let i = 0; i < overlapKeys.length; i += 1) {
    for (let j = i + 1; j < overlapKeys.length; j += 1) {
      const a = overlapKeys[i], b = overlapKeys[j];
      const ea = overlapEls[a], eb = overlapEls[b];
      // 겹침이 아니라 포함관계인 쌍(부모-자식)은 제외한다.
      if (ea && eb && (ea.contains(eb) || eb.contains(ea))) continue;
      const o = inter(rects[a], rects[b]);
      if (o && o.w > 0.5 && o.h > 0.5) overlaps.push({ a, b, w: o.w, h: o.h });
    }
  }

  // 텍스트 잘림(스크롤 폭 > 표시 폭) 전수 검사
  const clipped = [];
  for (const el of all) {
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none') continue;
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 0);
    if (!own) continue;
    const ox = el.scrollWidth - el.clientWidth, oy = el.scrollHeight - el.clientHeight;
    if (ox > 1 || oy > 1) {
      const r = R(el);
      if (r && r.w > 0 && r.h > 0) clipped.push({ text: txt(el).slice(0, 40), overX: ox, overY: oy, rect: r });
    }
  }

  // 최악 표기(CYCLE 12)에서 CYCLE 행이 필요로 하는 폭 — 실제 텍스트를 복제해 잰다.
  let worstCaseCycle = null;
  if (cycleRow && cycleRow.parentElement) {
    const clone = cycleRow.cloneNode(true);
    const walk = (node) => {
      for (const child of node.childNodes) {
        if (child.nodeType === 3) child.textContent = child.textContent.replace('CYCLE ', 'CYCLE 12 ');
        else walk(child);
      }
    };
    walk(clone);
    clone.style.position = 'absolute';
    clone.style.visibility = 'hidden';
    clone.style.whiteSpace = 'nowrap';
    cycleRow.parentElement.appendChild(clone);
    const w = clone.getBoundingClientRect().width;
    worstCaseCycle = { cycle12RowWidth: +w.toFixed(1), currentRowWidth: rects.cycleRow ? rects.cycleRow.w : null, freeSpacePx: +(((rects.cycleRow ? rects.cycleRow.w : 0) - w)).toFixed(1) };
    clone.remove();
  }

  const tap = ['back', 'soundBtn', 'patchBtn', 'settingsBtn', 'attack'].map((k) => (rects[k] ? { name: k, w: rects[k].w, h: rects[k].h, meets44: rects[k].w >= 44 && rects[k].h >= 44 } : null)).filter(Boolean);
  const tapAll = [...document.querySelectorAll('button')]
    .filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0; })
    .map((b) => { const r = b.getBoundingClientRect(); return { text: txt(b).slice(0, 20), w: +r.width.toFixed(1), h: +r.height.toFixed(1), meets44: r.width >= 44 && r.height >= 44 }; });

  return {
    url: location.href,
    version: version ? txt(version) : null,
    viewport: { W, H, dpr: devicePixelRatio, scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight, scrollY, vScroll: document.documentElement.scrollHeight - H, hScroll: document.documentElement.scrollWidth - W },
    rects,
    headerKids: headerRow ? [...headerRow.children].map((el) => ({ tag: el.tagName, text: txt(el).slice(0, 24), rect: R(el) })) : null,
    headerKids2: headerRow2 ? [...headerRow2.children].map((el) => ({ tag: el.tagName, text: txt(el).slice(0, 24), rect: R(el) })) : null,
    headerGaps: kidGaps(headerRow),
    headerGaps2: kidGaps(headerRow2),
    gaps: {
      headerRowToRow2: headerRow && headerRow2 ? +(rects.headerRow2.y - rects.headerRow.bottom).toFixed(1) : null,
      titleToLabel: rects.h1 && rects.headerLabel ? +(rects.headerLabel.x - rects.h1.right).toFixed(1) : null,
      cycleRowToTimer: gap(rects.cycleRow, rects.timer),
      dotsToStage: gap(rects.dots, rects.stage),
    },
    canvasInfo: canvas ? {
      cssW: rects.canvas.w, cssH: rects.canvas.h, attrW: canvas.width, attrH: canvas.height,
      aspectErrPct: +(((rects.canvas.w / rects.canvas.h) / (canvas.width / canvas.height) - 1) * 100).toFixed(2),
      widthRatioOfViewport: +(rects.canvas.w / W).toFixed(3),
      wrap: arenaWrap ? { w: +(arenaWrap.getBoundingClientRect().width).toFixed(1), h: +(arenaWrap.getBoundingClientRect().height).toFixed(1) } : null,
      visibleH: +Math.max(0, Math.min(rects.canvas.bottom, H) - Math.max(rects.canvas.y, 0)).toFixed(1),
      fullyInViewport: rects.canvas.y >= -0.5 && rects.canvas.bottom <= H + 0.5,
    } : null,
    hpBar: hpOuter ? { h: rects.hpBar.h, gapToCanvas: +(rects.canvas.y - rects.hpBar.bottom).toFixed(1), gapToHeader: +(rects.hpBar.y - rects.headerRow.bottom).toFixed(1), widthRatioToCanvas: +(rects.hpBar.w / rects.canvas.w).toFixed(3) } : null,
    msgBox: msgBox ? {
      height: rects.msgBox.h,
      messageWidth: rects.msgP ? rects.msgP.w : null,
      messageLineCount: msgP ? Math.round(rects.msgP.h / (parseFloat(getComputedStyle(msgP).lineHeight) || 20)) : null,
      children: [...msgBox.children].map((c) => ({ text: txt(c).slice(0, 40), rect: R(c), fontSize: parseFloat(getComputedStyle(c).fontSize) })),
    } : null,
    panelChildren: cyclePanel ? [...cyclePanel.children].map((c) => ({ text: txt(c).slice(0, 30), rect: R(c) })) : null,
    overflows: [
      boxOut(msgBox, msgP, 'msgP'), boxOut(msgBox, timer, 'timer'), boxOut(msgBox, turn, 'turn'), boxOut(msgBox, attackBtn, 'attack'),
      boxOut(cyclePanel, cycleRow, 'cycleRow'), boxOut(cyclePanel, timer, 'timerInPanel'), boxOut(cyclePanel, bestBarRow, 'bestBarRow'), boxOut(cyclePanel, reachWrap, 'reachWrap'),
    ].filter(Boolean),
    styles: { h1: style(h1), headerLabel: style(headerLabel), cycle: style(cycleRow), timer: style(timer), turn: style(turn), message: style(msgP), reach: style(reachRow), back: style(back), joystickLabel: style(joystickLabel), version: style(version), patchBtn: style(patchBtn), notice: style(notice) },
    overlaps,
    clippedText: clipped.slice(0, 12),
    tap,
    tapAll,
    worstCaseCycle,
    notice: notice ? {
      text: txt(notice),
      rect: rects.notice,
      fitsViewport: rects.notice.x >= -0.5 && rects.notice.y >= -0.5 && rects.notice.right <= W + 0.5 && rects.notice.bottom <= H + 0.5,
      noScroll: notice.scrollHeight <= notice.clientHeight && notice.scrollWidth <= notice.clientWidth,
      bodyRect: R(noticeText),
    } : null,
    joystickMode: (() => { try { return JSON.parse(localStorage.getItem('clocktower.settings.v1') || '{}').joystickMode || 'auto'; } catch { return 'auto'; } })(),
    coarsePointer: matchMedia('(pointer: coarse)').matches,
  };
}

/* ---------------- 화면 이동 ---------------- */
async function exitToTitle(page) {
  for (let i = 0; i < 3; i += 1) {
    const b = page.getByRole('button', { name: /^(타이틀로|기록 없이 나가기)$/ });
    if (!(await b.count())) break;
    try {
      await b.first().click({ timeout: 1500 });
    } catch {
      // 가로 안내 화면이 클릭을 막는 경우 → 새로고침으로 타이틀 복귀
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForTimeout(400);
      return;
    }
    await page.waitForTimeout(450);
    if (await page.getByRole('button', { name: /보스 변경/ }).count()) return;
  }
}
async function enterBattle(page, bossLabel, difficulty) {
  await page.getByRole('button', { name: /보스 변경/ }).click();
  await page.waitForTimeout(250);
  await page.getByRole('button', { name: bossLabel }).first().click();
  await page.waitForTimeout(250);
  await page.getByRole('button', { name: new RegExp('^' + difficulty) }).first().click();
  await page.waitForTimeout(200);
  await page.getByRole('button', { name: /보스전 도전/ }).click();
  await page.waitForTimeout(900);
  const start = page.getByRole('button', { name: /전투 시작/ });
  if (await start.count()) {
    // 가로·저높이 화면에서는 세로 안내가 클릭을 막는다(설계된 동작). 그때는 시작하지 않는다.
    try { await start.first().click({ timeout: 1200 }); } catch { /* notice blocking */ }
  }
  await page.waitForTimeout(1800);
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(200);
}

const VIEWPORTS = [
  { id: '360x640', width: 360, height: 640, dpr: 2, ua: UA_ANDROID },
  { id: '375x667', width: 375, height: 667, dpr: 2, ua: UA_IPHONE },
  { id: '390x844', width: 390, height: 844, dpr: 3, ua: UA_IPHONE },
  { id: '640x360', width: 640, height: 360, dpr: 2, ua: UA_ANDROID },
].filter((v) => !process.env.QA_VIEWPORTS || process.env.QA_VIEWPORTS.split(',').includes(v.id));
const MODES = ['auto', 'always', 'off'].filter((m) => !process.env.QA_MODES || process.env.QA_MODES.split(',').includes(m));

const results = {};
const browser = await chromium.launch({ args: ['--no-sandbox', '--disable-gpu'] });

for (const vp of VIEWPORTS) {
  for (const mode of MODES) {
    const key = (s) => `${vp.id}/${mode}/${s}`;
    const ctx = await browser.newContext({
      viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.dpr,
      isMobile: true, hasTouch: true, userAgent: vp.ua,
    });
    await ctx.addInitScript((seed) => {
      try { if (!localStorage.getItem('clocktower.records.best.v1')) localStorage.setItem('clocktower.records.best.v1', JSON.stringify(seed)); } catch { /* noop */ }
    }, SEED);
    if (mode !== 'auto') {
      await ctx.addInitScript((m) => {
        try { localStorage.setItem('clocktower.settings.v1', JSON.stringify({ joystickMode: m, screenEffects: true })); } catch { /* noop */ }
      }, mode);
    }
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
    page.on('pageerror', (e) => errors.push(`PAGEERROR ${e.message.slice(0, 160)}`));

    await page.goto(URL_, { waitUntil: 'networkidle', timeout: 60000 });
    await page.waitForTimeout(700);
    results[key('title')] = await page.evaluate(MEASURE);
    await page.screenshot({ path: path.join(OUT, `${vp.id}-${mode}-01-title.png`) });
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT, `${vp.id}-${mode}-01b-title-bottom.png`) });
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForTimeout(200);

    for (const [state, label, difficulty, slug] of [
      ['gear-endless', /기어 나이트/, '무한', '02-gear-endless'],
      ['chrono-endless', /크로노/, '무한', '03-chrono-endless'],
      ['void-endless', /보이드/, '무한', '04-void-endless'],
    ]) {
      await enterBattle(page, label, difficulty);
      results[key(state)] = await page.evaluate(MEASURE);
      await page.screenshot({ path: path.join(OUT, `${vp.id}-${mode}-${slug}-top.png`) });
      if (!results[key(state)].notice) {
        await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
        await page.waitForTimeout(250);
        await page.screenshot({ path: path.join(OUT, `${vp.id}-${mode}-${slug}-bottom.png`) });
        await page.evaluate(() => scrollTo(0, 0));
        await page.waitForTimeout(150);
      }
      if (state === 'gear-endless') {
        // 나가기 1단계('기록 없이 나가기' 라벨) 상태의 헤더도 측정
        if (!results[key(state)].notice) {
          try {
            await page.getByRole('button', { name: /^타이틀로$/ }).first().click({ timeout: 1500 });
            await page.waitForTimeout(350);
            results[key('gear-exit-armed')] = await page.evaluate(MEASURE);
            await page.screenshot({ path: path.join(OUT, `${vp.id}-${mode}-02b-gear-exit-armed.png`) });
            await page.getByRole('button', { name: /^기록 없이 나가기$/ }).first().click({ timeout: 3000 });
            await page.waitForTimeout(800);
          } catch { /* noop */ }
        }
      }
      await exitToTitle(page);
    }

    // 일반(보통) 모드 — 보스 체력바와 '공격!' 버튼 포함
    for (const [state, label, slug] of [['gear-normal', /기어 나이트/, '05-gear-normal'], ['chrono-normal', /크로노/, '06-chrono-normal']]) {
      await enterBattle(page, label, '보통');
      results[key(`${state}-boss-turn`)] = await page.evaluate(MEASURE);
      await page.screenshot({ path: path.join(OUT, `${vp.id}-${mode}-${slug}-boss.png`) });
      let playerTurn = false;
      // 가로·저높이 화면은 세로 안내로 전투가 시작되지 않는다(설계). 그때는 공격 턴을 기다리지 않는다.
      const turned = results[key(`${state}-boss-turn`)].notice;
      for (let i = 0; i < (turned ? 0 : 25); i += 1) {
        if (await page.getByRole('button', { name: /^공격!$/ }).count()) { playerTurn = true; break; }
        await page.waitForTimeout(1000);
      }
      if (playerTurn) {
        await page.evaluate(() => scrollTo(0, 0));
        await page.waitForTimeout(200);
        results[key(`${state}-player-turn`)] = await page.evaluate(MEASURE);
        await page.screenshot({ path: path.join(OUT, `${vp.id}-${mode}-${slug}-player.png`) });
      } else {
        results[key(`${state}-player-turn`)] = turned ? { notice: true, skipped: '가로 안내 화면으로 전투 미시작' } : { error: '25초 안에 공격! 버튼이 나타나지 않음' };
      }
      await exitToTitle(page);
    }

    results[key('consoleErrors')] = errors.slice(0, 8);
    await ctx.close();
    console.log(`done ${vp.id} / ${mode}`);
  }
}

await browser.close();
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2));
console.log(`wrote ${path.join(OUT, 'results.json')} (${Object.keys(results).length} states)`);
