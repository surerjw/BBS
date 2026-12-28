#!/usr/bin/env node
// CMD-20261225-030 — 기존 4보스 난이도·게임성 종합 비교용 원자료 추출 스크립트
// - 게임 코드·기존 테스트 0줄 변경. 기존 전수 QA 원자료(다른 worktree, 읽기 전용)에서
//   같은 축(64구간 = 4보스×4난이도×4단계)으로 값을 뽑아 정규화 표를 만든다.
// - 보스별 엔진·격자·계측 정의 차이는 각 값의 basis 필드와 definitions에 엄격히 분리한다.
// - 사용법: node scripts/crossBossBalanceCmd030Extract.mjs [--root /workspace] [--out docs/data/cross-boss-balance-cmd030]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const args = process.argv.slice(2);
function arg(name, def) {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
}
const ROOT = arg('--root', '/workspace');
const OUT = path.resolve(arg('--out', path.join(process.cwd(), 'docs/data/cross-boss-balance-cmd030')));
const SRC = {
  chrono: path.join(ROOT, 'BBS_chrono_e2e_cmd015/docs/data/chrono-e2e-cmd015'),
  gear18: path.join(ROOT, 'BBS_gearknight_e2e_cmd018/docs/data/gearknight-e2e-cmd018'),
  gear19: path.join(ROOT, 'BBS_gearknight_balance_cmd019/docs/data/gearknight-balance-cmd019'),
  void: path.join(ROOT, 'BBS_void_e2e_cmd021/docs/data/void-e2e-cmd021'),
  mirror: path.join(ROOT, 'BBS_mirror_e2e_cmd022/docs/data/mirror-e2e-cmd022'),
};
fs.mkdirSync(OUT, { recursive: true });

const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const r = (v, d = 2) => (v === null || v === undefined || Number.isNaN(v) ? null : Math.round(v * 10 ** d) / 10 ** d);
const pct = (v, d = 1) => (v === null || v === undefined ? null : r(v * 100, d));

const manifest = [];
function src(key, rel) {
  const p = path.join(SRC[key], rel);
  manifest.push({ key, rel, path: p, sha256: sha(p) });
  return read(p);
}

// ──────────────────────────────────────────────────────────────────────────
// 1) 크로노 (CMD-015, CMD-016 수정은 전환 대기·HUD만 — 창 수치 불변)
// ──────────────────────────────────────────────────────────────────────────
const chSeg = src('chrono', 'p2/segments.json');
const chRaw = src('chrono', 'p2/static-raw.json');
const chVerify = src('chrono', 'p2/verify.json');
const chRampage = src('chrono', 'p3/rampage.json');
const chEndless = src('chrono', 'p4/endless.json');

const chronoRows = chSeg.stageSummaries.map((s) => {
  const rows = chSeg.rows.filter((x) => x.difficulty === s.difficulty && x.stage === s.stage);
  const active = rows.map((x) => {
    const raw = chRaw[`${x.difficulty}-s${x.stage}-${x.kind}`] || [];
    if (!raw.length) return null;
    const f = raw[0].frames || 450;
    let best = 0;
    for (const it of raw) best = Math.max(best, it.framesWithBullets || 0, it.bladeStrikeFrames || 0);
    return best / f;
  }).filter((v) => v !== null);
  const activeMean = active.reduce((a, b) => a + b, 0) / (active.length || 1);
  const activeMax = Math.max(...active);
  const fixedRatios = rows.map((x) => x.fixedSafePoints / 3249);
  const slashThreat = rows.reduce((m, x) => Math.max(m, x.threatBladeFrameMax || 0, 0), 0);
  return {
    boss: 'chrono',
    difficulty: s.difficulty,
    stage: s.stage,
    patterns: s.kinds,
    variantsCount: s.kinds.length,
    variantsList: s.kinds,
    activeFramePct: pct(activeMean, 1), // 구간 내 패턴 행(frame-with-bullets/blade strike) 평균
    activeFramePctMax: pct(activeMax, 1),
    activeFrameBasis: '8px 정적 원자료 framesWithBullets·bladeStrikeFrames / 창 450·540f (패턴 행 평균/최대). 검격은 1f 판정',
    maxSimultaneous: s.maxBulletsWorst,
    maxSimultaneousUnit: '탄환 수 max(검격 띠 별도)',
    threatPct: pct(s.threatWorst, 1), // 탄환 위협(8px 격자)
    specialThreatPct: pct(slashThreat, 1), // 검격 발사 프레임 띠 위협
    specialThreatBasis: '검격 발사 프레임 위협 비율(최대, 8px 격자)',
    fixedSafePct: pct(Math.min(...fixedRatios), 1), // 구간 내 패턴 행 최소(8px, 3,249점)
    fixedSafeBasis: '8px 격자 3,249점 · 구간 내 패턴 행 최소(시드 2개)',
    continuousPathOk: (s.zeroCorridorKinds || []).length === 0 && s.corridorMinPx > 0,
    continuousPathBasis: '24px 격자 최대 여유×2 > 0 (zeroCorridor 0) — 시간연속 2px 경로 계측 아님',
    corridorMinPx: r(s.corridorMinPx, 1),
    corridorBasis: '24px 격자 최대 여유×2 (탄환만, 경고선·검격 띠 제외)',
    botR0: r(s.botByReaction['0'].hitsPer60sMean, 2),
    botR12: r(s.botByReaction['12'].hitsPer60sMean, 2),
    botR24: r(s.botByReaction['24'].hitsPer60sMean, 2),
    botR30: r(s.botByReaction['30'].hitsPer60sMean, 2),
    botSurvive: s.botByReaction['0'].survive + '/' + s.botByReaction['0'].runs,
    botBasis: '빔 탐색 봇(h18·beam14) · 반응 지연 0/12/24/30f · 시드 2 × 지연별 = hitsPer60sMean(창 내 피해를 60초로 환산). 사람 클리어 확률 아님',
    zeroCorridor: (s.zeroCorridorKinds || []).length > 0,
    source: 'chrono-e2e-cmd015/p2/segments.json + static-raw.json',
  };
});

// ──────────────────────────────────────────────────────────────────────────
// 2) 기어 나이트 — 현재 라이브(Beta 6.4.2) 기준 = CMD-019 채택 A+C 반영 시간표
//    easy/normal S3·S4 = 후보 A, impossible S3 = 후보 C(phase270). 나머지 12구간 = CMD-018 기준선.
// ──────────────────────────────────────────────────────────────────────────
const g18 = src('gear18', 'p2/segments.json');
const g18v = src('gear18', 'p2/verify.json');
const g19a = src('gear19', 'p1/candidate-a.json');
const g19c = src('gear19', 'p2/impossible-s3.json');
const g19v = src('gear19', 'p3/verify.json');
const gEndless = src('gear18', 'p3/endless.json');
const gWin9 = src('gear18', 'p3/windows-cycles9-13.json');

const g18ss = g18.stageSummaries;
const gArows = Object.fromEntries(g19a.rows.map((x) => [x.key, x]));
const gCrow = Object.fromEntries(g19c.rows.map((x) => [x.key, x]));

const gearRows = [];
for (const diff of ['easy', 'normal', 'hard', 'impossible']) {
  for (let st = 1; st <= 4; st++) {
    let row;
    let sourceNote;
    if ((diff === 'easy' || diff === 'normal') && (st === 3 || st === 4)) {
      const key = `${diff}-s${st}-${st === 3 ? 'rotor' : 'throw+slash+chain'}`;
      const a = gArows[key];
      const b = a.bot;
      row = {
        boss: 'gearknight',
        difficulty: diff,
        stage: st,
        patterns: a.sequence,
        variantsCount: 1,
        variantsList: a.sequence,
        activeFramePct: null,
        activeFramePctMax: null,
        activeFrameBasis: '구조물형 공격(회전기어·던지기·톱니)은 창 전 구간 상주·검격은 잔류 45f. CMD-018/019는 활성 프레임 비율을 별도 계량하지 않음(검격 잔류 비율은 specialThreatPct)',
        maxSimultaneous: a.maxAttackUnits,
        maxSimultaneousUnit: '공격 유닛(던진 기어·톱니·회전·연쇄기어·검격)',
        threatPct: pct(a.threatMax, 1),
        specialThreatPct: pct(a.threatSlashFrameMax, 1),
        specialThreatBasis: '검격 잔류 프레임 위협 비율(잔류 30~45f 동안 계속 판정)',
        fixedSafePct: pct(a.fixedSafeRatio, 1),
        fixedSafeBasis: '8px 격자 3,249점 · 시드 2',
        continuousPathOk: !a.zeroCorridor,
        continuousPathBasis: '24px 격자 최대 여유×2 > 0 (zeroCorridor 0) — 시간연속 2px 경로 별도(CMD-019 P3)',
        corridorMinPx: r(a.corridorMinPx, 1),
        corridorBasis: '24px 격자 최대 여유×2 (잔류 검격 포함)',
        botR0: r(b['0'].hitsPer60sMean, 2), botR12: r(b['12'].hitsPer60sMean, 2),
        botR24: r(b['24'].hitsPer60sMean, 2), botR30: r(b['30'].hitsPer60sMean, 2),
        botSurvive: `${b['0'].survive}/${b['0'].runs}`,
        botBasis: '빔 탐색 봇(h18·beam14) · 반응 지연 0/12/24/30f · 시드 2 · hitsPer60sMean. 사람 클리어 확률 아님',
        zeroCorridor: !!a.zeroCorridor,
        source: 'gearknight-balance-cmd019/p1/candidate-a.json (후보 A 채택)',
      };
      sourceNote = 'CMD-019 후보 A (Beta 6.4.0 채택)';
    } else if (diff === 'impossible' && st === 3) {
      const c = gCrow['C-phase270-TSC'];
      const b = c.bot;
      row = {
        boss: 'gearknight',
        difficulty: diff,
        stage: st,
        patterns: ['rotor+throw (0~270f)', 'throw+slash+chain (270~540f)'],
        variantsCount: 1,
        variantsList: ['rotor+throw (0~270f) → throw+slash+chain (270~540f)'],
        activeFramePct: null,
        activeFramePctMax: null,
        activeFrameBasis: '2부 시간표(전반 회전+투척 270f → 후반 투척+검격+톱니 270f). 활성 프레임 비율 별도 계량 없음(검격 잔류 비율은 specialThreatPct)',
        maxSimultaneous: c.maxAttackUnits,
        maxSimultaneousUnit: '공격 유닛(던진 기어·톱니·회전·연쇄기어·검격)',
        threatPct: pct(c.threatMax, 1),
        specialThreatPct: pct(c.threatSlashFrameMax, 1),
        specialThreatBasis: '검격 잔류 프레임 위협 비율(후반 270f)',
        fixedSafePct: pct(c.fixedSafeRatio, 1),
        fixedSafeBasis: '8px 격자 3,249점 · 시드 2 (4px 775/12,996 = 6.0%)',
        continuousPathOk: !c.zeroCorridor,
        continuousPathBasis: '24px 격자 최대 여유×2 > 0 · 회전기어 2px 연속 경로·통로 개방 270/270f (CMD-019 P3)',
        corridorMinPx: r(c.corridorMinPx, 1),
        corridorBasis: '24px 격자 최대 여유×2',
        botR0: r(b['0'].hitsPer60sMean, 2), botR12: r(b['12'].hitsPer60sMean, 2),
        botR24: r(b['24'].hitsPer60sMean, 2), botR30: r(b['30'].hitsPer60sMean, 2),
        botSurvive: `${b['0'].survive}/${b['0'].runs}`,
        botBasis: '빔 탐색 봇(h18·beam14) · 반응 지연 0/12/24/30f · 시드 2 · hitsPer60sMean. 사람 클리어 확률 아님',
        zeroCorridor: !!c.zeroCorridor,
        source: 'gearknight-balance-cmd019/p2/impossible-s3.json C-phase270-TSC (후보 C 채택)',
      };
      sourceNote = 'CMD-019 후보 C (Beta 6.4.0 채택, phase270)';
    } else {
      const s = g18ss.find((x) => x.difficulty === diff && x.stage === st);
      const b = s.botByReaction;
      row = {
        boss: 'gearknight',
        difficulty: diff,
        stage: st,
        patterns: s.kinds,
        variantsCount: s.kinds.length,
        variantsList: s.kinds,
        activeFramePct: null,
        activeFramePctMax: null,
        activeFrameBasis: '구조물형 공격은 창 전 구간 상주·검격은 잔류 30~45f. 활성 프레임 비율 별도 계량 없음(검격 잔류 비율은 specialThreatPct)',
        maxSimultaneous: s.maxAttackUnitsWorst,
        maxSimultaneousUnit: '공격 유닛(던진 기어·톱니·회전·연쇄기어·검격)',
        threatPct: pct(s.threatWorst, 1),
        specialThreatPct: pct(s.threatSlashFrameWorst, 1),
        specialThreatBasis: '검격 잔류 프레임 위협 비율(잔류 30~45f 동안 계속 판정)',
        fixedSafePct: pct(s.fixedSafeRatioWorst, 1),
        fixedSafeBasis: '8px 격자 3,249점 · 구간 내 시퀀스·시드 최악',
        continuousPathOk: (s.zeroCorridorKinds || []).length === 0 && s.corridorMinPx > 0,
        continuousPathBasis: '24px 격자 최대 여유×2 > 0 (zeroCorridor 0) — 시간연속 2px 경로 별도',
        corridorMinPx: r(s.corridorMinPx, 1),
        corridorBasis: '24px 격자 최대 여유×2 (잔류 검격 포함)',
        botR0: r(b['0'].hitsPer60sMean, 2), botR12: r(b['12'].hitsPer60sMean, 2),
        botR24: r(b['24'].hitsPer60sMean, 2), botR30: r(b['30'].hitsPer60sMean, 2),
        botSurvive: `${b['0'].survive}/${b['0'].runs}`,
        botBasis: '빔 탐색 봇(h18·beam14) · 반응 지연 0/12/24/30f · 시드 2 · hitsPer60sMean. 사람 클리어 확률 아님',
        zeroCorridor: (s.zeroCorridorKinds || []).length > 0,
        source: 'gearknight-e2e-cmd018/p2/segments.json (기준선 유지)',
      };
      sourceNote = 'CMD-018 기준선 (Beta 6.4.0 변경 없음)';
    }
    row.changeNote = sourceNote;
    gearRows.push(row);
  }
}

// ──────────────────────────────────────────────────────────────────────────
// 3) 보이드 (CMD-021)
// ──────────────────────────────────────────────────────────────────────────
const vSeg = src('void', 'p2/segments.json');
const vDesign = src('void', 'p0/design.json');
const vVerify = src('void', 'p2/verify.json');
const vRampage = src('void', 'p3/rampage.json');
const vEndless = src('void', 'p4/endless.json');
const vStatic913 = src('void', 'p4/static-c9-10-11-12-13.json');
const vGhost = src('void', 'p4/ghost.json');
const vNatural = src('void', 'p4/natural.json');

function voidPatterns(diff, stage) {
  if (diff === 'impossible') {
    const s = (vDesign.impossibleStages || []).find((x) => x.stage === stage);
    return s ? s.patterns : null;
  }
  const d = (vDesign.normalStages || []).find((x) => x.difficulty === diff);
  const s = d && d.stages.find((x) => x.stage === stage);
  return s ? s.patterns : null;
}
const voidRows = vSeg.stageSummaries.map((s) => {
  const b = s.botByReaction;
  const patterns = voidPatterns(s.difficulty, s.stage);
  return {
    boss: 'void',
    difficulty: s.difficulty,
    stage: s.stage,
    patterns,
    variantsCount: 1,
    variantsList: patterns,
    activeFramePct: null,
    activeFramePctMax: null,
    activeFrameBasis: '단일 활성 프레임 비율은 원자료에 없음. overlapRatio(2종 이상 피해원 동시 활성) ' + r(s.overlapRatio, 2) + ' → 사실상 창 전 구간 활성',
    overlapRatio: r(s.overlapRatio, 2),
    maxSimultaneous: s.maxBullets,
    maxSimultaneousUnit: '탄환 수 max(궤도 ' + s.maxOrbitBullets + '·파동 ' + s.maxWave + '·파편 ' + s.maxShard + ')',
    threatPct: pct(s.threatBulletsMax, 1), // 탄환만
    specialThreatPct: pct(s.threatMax, 1), // 압축 영역 포함
    specialThreatBasis: '"압축 영역 밖(정지 기준)" 포함 위협 비율. 공간 압축(반폭 최소 ' + s.compressMinHalfW + 'px)',
    fixedSafePct: pct(s.fixedSafeRatio, 1),
    fixedSafeBasis: '8px 격자 3,249점 · 시작 위치 고정·이동 0 정지 기준(중력 미적용 정적)',
    continuousPathOk: !s.zeroCorridor,
    continuousPathBasis: '24px 격자 최대 여유×2 > 0 (zeroCorridor 0) — 압축+중력 포함 실제 엔진 봇·연속 경로 별도(CMD-021 P1-B)',
    corridorMinPx: r(s.corridorMinPx, 1),
    corridorBasis: '24px 격자 최대 여유×2 (압축 중이면 안쪽 여백 반영, 960=위험 없음 포화값)',
    botR0: r(b['0'].hitsPer60sMean, 2), botR12: r(b['12'].hitsPer60sMean, 2),
    botR24: r(b['24'].hitsPer60sMean, 2), botR30: r(b['30'].hitsPer60sMean, 2),
    botSurvive: `${b['0'].survive}/${b['0'].runs}`,
    botBasis: '룩어헤드 24f·빔12·압축 가중 봇 · 반응 지연 0/12/24/30f · 시드 2 · hitsPer60sMean. 사람 클리어 확률 아님',
    zeroCorridor: !!s.zeroCorridor,
    source: 'void-e2e-cmd021/p2/segments.json + p0/design.json',
  };
});

// ──────────────────────────────────────────────────────────────────────────
// 4) 미러 (CMD-022) — 결정론 프로그램, 시작 위치 3곳 봇
// ──────────────────────────────────────────────────────────────────────────
const mSeg = src('mirror', 'p2/segments.json');
const mBots = src('mirror', 'p2/bots.json');
const mRampage = src('mirror', 'p3/rampage.json');
const mEndless = src('mirror', 'p3/endless.json');
const mNatural = src('mirror', 'p3/natural.json');

const mBotByKey = Object.fromEntries(mBots.results.map((x) => [x.key, x]));
const mirrorRows = mSeg.rows.filter((x) => x.kind === 'regular').map((x) => {
  const b = mBotByKey[x.key];
  const dmg = (rx) => {
    const run = b && b.byReaction && b.byReaction[String(rx)];
    if (!run) return null;
    const runs = run.runs || [];
    const mean = runs.reduce((a, it) => a + it.damage, 0) / (runs.length || 1);
    return r(mean, 2);
  };
  const dmg60 = (rx) => {
    const run = b && b.byReaction && b.byReaction[String(rx)];
    if (!run) return null;
    const runs = run.runs || [];
    const mean = runs.reduce((a, it) => a + it.damage, 0) / (runs.length || 1);
    return r((mean * 3600) / x.window, 2);
  };
  const st = x.static;
  return {
    boss: 'mirror',
    difficulty: x.difficulty,
    stage: x.stage,
    patterns: x.attacks,
    variantsCount: 1,
    variantsList: x.attacks,
    activeFramePct: r(x.activePct, 1),
    activeFramePctMax: r(x.activePct, 1),
    activeFrameBasis: '활성 판정이 있는 프레임 / 창 450·540f (실프로그램 계측)',
    maxSimultaneous: x.maxBullets,
    maxSimultaneousUnit: '탄환 수 max(C1·V1 폭발탄·파편만 — G1 검격 띠 제외)',
    threatPct: r(st.threatPct, 1), // 2.6px 셀 기준
    specialThreatPct: null,
    specialThreatBasis: '미러 원자료는 총 위협(fixedSafe 보색)만 기록 — 검격 프레임 분리 없음',
    fixedSafePct: r(st.fixedSafePct, 2),
    fixedSafeBasis: '2.6px 셀 격자 · 창 전체 무피해 셀 비율(beta630Gate) — 타 보스 8px와 격자 상이',
    continuousPathOk: st.startsPassed === 5,
    continuousPathBasis: `2px 격자 40px 지속 통로 ${st.corridor40Width}px (예외 30px 2건) · 1f 생존 시작 ${st.startsPassed}/5 · 30f 지속 최소 ${st.minSustained30f}px`,
    corridorMinPx: r(st.minInstantCorridor, 1),
    corridorBasis: '2px 격자 순간 최소 빈 원(지름 px) — 타 보스 24px 격자와 상이',
    minSustained30f: r(st.minSustained30f, 1),
    corridor40Width: st.corridor40Width,
    botR0: dmg60(0), botR12: dmg60(12), botR24: dmg60(24), botR30: dmg60(30),
    botDamagePerWindowR0: dmg(0),
    botSurvive: `${(b.byReaction['0'].runs || []).filter((it) => !it.died).length}/${(b.byReaction['0'].runs || []).length}`,
    botBasis: '휴리스틱 빔 탐색(horizon10·beam4·5방향) · 시작 위치 3곳 · 반응 지연 0/12/24/30f · 평균 피해를 60초로 환산(창 450f=×8, 540f=×6.67). 사람 클리어 확률 아님',
    zeroCorridor: false,
    source: 'mirror-e2e-cmd022/p2/segments.json + p2/bots.json',
  };
});

const segments = [...chronoRows, ...gearRows, ...voidRows, ...mirrorRows];
segments.sort((a, b) => ['easy', 'normal', 'hard', 'impossible'].indexOf(a.difficulty) - ['easy', 'normal', 'hard', 'impossible'].indexOf(b.difficulty) || a.stage - b.stage || ['chrono', 'gearknight', 'void', 'mirror'].indexOf(a.boss) - ['chrono', 'gearknight', 'void', 'mirror'].indexOf(b.boss));

// ──────────────────────────────────────────────────────────────────────────
// 5) 난이도별 정지 클리어·전체 판 (난이도 단위 지표)
// ──────────────────────────────────────────────────────────────────────────
const mBotsIdle = Object.fromEntries(mSeg.rows.filter((x) => x.kind === 'regular').map((x) => {
  const b = mBotByKey[x.key];
  return [x.key, { hitCount: b.idleSpawn.hitCount, damage: b.idleSpawn.damage, died: b.idleSpawn.died }];
}));
const mirrorIdleByDiff = {};
for (const diff of ['easy', 'normal', 'hard', 'impossible']) {
  const keys = ['1', '2', '3', '4'].map((s) => `${diff}-${s}`);
  const dmgSum = keys.reduce((a, k) => a + mBotsIdle[k].damage, 0);
  mirrorIdleByDiff[diff] = {
    damagePerStage: keys.map((k) => mBotsIdle[k].damage),
    totalDamageAtSpawn: dmgSum,
    // 결정론 프로그램 1회 실행: 스폰 고정 무입력으로 4단계 누적 피해(HP5). 5 이상이면 사망.
    fullRunClear: dmgSum < 5,
    note: '결정론(시드 없음) · 스폰 위치(240,396) 고정 무입력 · 각 단계 450/540f 창 피해 누적(HP5·90f 무적 적용)',
  };
}

const stationary = [];
stationary.push({
  boss: 'chrono',
  source: 'chrono-e2e-cmd015/p2/verify.json idleByDiff',
  method: '이동 0 · 반격 자동 완벽 · 30시드(불가능 20시드) 전체 판(4단계+반격) · HP5·90f 무적',
  byDifficulty: Object.fromEntries(Object.entries(chVerify.idleByDiff).map(([k, v]) => [k, { runs: v.runs, victories: v.victories, winRatePct: pct(v.winRate, 1), hitsMean: r(v.hitsMean, 2) }])),
});
stationary.push({
  boss: 'gearknight',
  source: 'gearknight-e2e-cmd019/p3/verify.json idle + cmd018/p2/verify.json idleByDiff',
  method: '이동 0 · 반격 자동 완벽 · 30시드(불가능 20시드) 전체 판',
  byDifficulty: {
    easy: { baseline: { runs: 30, victories: 2, winRatePct: 6.7 }, current: { runs: 30, victories: 4, winRatePct: 13.3 } }, // current = A 채택
    normal: { baseline: { runs: 30, victories: 0, winRatePct: 0 }, current: { runs: 30, victories: 0, winRatePct: 0 } },
    hard: { current: { runs: 30, victories: 0, winRatePct: 0 } }, // CMD-018 easy/normal/hard/impossible baseline
    impossible: { baseline: { runs: 20, victories: 0, winRatePct: 0 }, current: { runs: 20, victories: 0, winRatePct: 0 } }, // current = C
  },
});
stationary.push({
  boss: 'void',
  source: 'void-e2e-cmd021/p2/verify.json idleFull',
  method: '이동 0 · 자동 완벽 반격 · 30시드 · 실제 보이드 물리 엔진',
  byDifficulty: Object.fromEntries(Object.entries(vVerify.idleFull).map(([k, v]) => [k, { runs: v.seeds, victories: v.wins, winRatePct: pct(v.winRate, 1), hitsMean: r(v.avgHits, 2) }])),
});
stationary.push({
  boss: 'mirror',
  source: 'mirror-e2e-cmd022/p2/bots.json idleSpawn (segments.json 정적)',
  method: '스폰 위치 고정 무입력 · 결정론 1회 · 단계별 피해 누적',
  byDifficulty: mirrorIdleByDiff,
});

// 전체 판 자동 회피(봇) 요약
const fullRun = {
  chrono: {
    source: 'chrono-e2e-cmd015/p3/rampage.json fullNatural + p2/verify.json botByReaction + p1',
    impossibleNatural: { seeds: 6, victories: 5, defeats: 1, note: 'HP5·반응 0f·완벽 반격 전제. 패배 1판은 폭주 진입 HP1에서 피격' },
    perStageBot: '16구간 봇 2/2 생존(피해 0이 아닌 구간은 threat/피해 표 참조)',
    wholeRunEasyNormalHard: '개별 30시드 정지 클리어만 계측 · 일반 난이도 전체 판 자동 회피 봇 기록 없음',
  },
  gearknight: {
    source: 'gearknight-balance-cmd019/p3/verify.json botFull + cmd018/p2/verify.json botFull',
    baseline: { easy: '4/4 승리(피격 1)', normal: '4/4(2~3)', hard: '1/4(승리 41.9s · 패배 27.0/37.1/32.8s)', impossible: '3/6 승리' },
    current: { easy: '4/4 승리(피격 1)', normal: '4/4(피격 1~2)', hard: '기준선과 동일(변경 없음 · 1/4)', impossible: '5/6 승리 (C 후보)' },
  },
  void: {
    source: 'void-e2e-cmd021/p2/verify.json fullBot',
    summary: Object.fromEntries(Object.entries(vVerify.fullBot).map(([d, arr]) => [d, {
      runs: arr.length,
      victories: arr.filter((x) => x.victory).length,
      detail: arr.map((x) => `r${x.reaction}/s${x.seed}:${x.victory ? '승리' : '패배'} HP${x.hpLeft} 피격${x.hits}`),
    }])),
  },
  mirror: {
    source: 'mirror-e2e-cmd022/p2/bots.json (단계별) · p3/natural.json (무한)',
    regularStages: '16단계 × 6지연 × 3출발점 = 288런 전부 생존(사망 0). hard-1만 평균 피해 0.67(2/3 출발점 1피격) = 5.33/60s · 나머지 15단계 평균 피해 0 · 폭주 평균 피해 2(HP3)',
    note: '일반 모드 4단계 연속 전체 판 자동 회피 기록은 없음(단계별 288런으로 대체)',
  },
};

// ──────────────────────────────────────────────────────────────────────────
// 6) 불가능 폭주 4종 비교
// ──────────────────────────────────────────────────────────────────────────
const chPhases = chRampage.timeline[0].phaseStats;
const g18ramp = g18.rows.find((x) => x.rampage === true) || g18.rows.find((x) => x.difficulty === 'impossible' && x.stage === 4 && x.rampage);
const vRampRow = vSeg.rows.find((x) => x.rampage === true);
const vRampPhases = vRampage.rampageTimeline.phases;
const rampage = [
  {
    boss: 'chrono',
    windowFrames: 1440,
    withHitstopFrames: 1447,
    warmupOrWarningFrames: 120,
    bodyFrames: 1320,
    firstAttackTick: 'patternTick 211 (elapsed 91 = 예고 종료 91f 뒤)' ,
    firstAttackDelayAfterWarningPct: pct(91 / 120, 1),
    segments: 'elapsed<300 hands+radial 2 → <600 hourglass 3 → <1080 blades 4 → 이후 4종 3 (총 12스폰)',
    maxSimultaneous: chPhases['late(18-22s)'].maxBullets,
    maxThreatPct: pct(chPhases['late(18-22s)'].threatMax, 1),
    maxThreatBasis: 'late(18~22s) 구간 · 8px 격자 · 탄환만',
    corridorMinPx: r(chPhases['late(18-22s)'].corridorMin, 1),
    fixedSafePct: pct(chPhases['late(18-22s)'].fixedSafe / 3249, 2),
    fixedSafeLatePoints: chPhases['late(18-22s)'].fixedSafe,
    botDamage: { hp5: '생존 16/16 · 평균 피격 1.5(최대 2) · 반응 0~30f 각 4시드', hp1: '생존 0/18 (반응 0/12/24 × 6시드) → HP1 폭주 통과는 사실상 무피격 요구' },
    notes: '예고 120f 스폰 0 → 첫 스폰까지 91f 공백(총 3.52초). early 17.7% / mid1 9.9% / mid2 19.4% / late 30.6% 편중. 종료 시 탄환·경고선 0.',
    source: 'chrono-e2e-cmd015/p3/rampage.json',
  },
  {
    boss: 'gearknight',
    windowFrames: 1440,
    withHitstopFrames: 1447,
    warmupOrWarningFrames: 120,
    bodyFrames: 1320,
    firstAttackTick: '예고 120f 후 0f 즉시 1구간 시작(throw+chain·forceThrows2)',
    firstAttackDelayAfterWarningPct: 0,
    segments: '5구간 [210 throw+chain] → [390 rotor+throw] → [330 slash+chain 강화] → [240 throw+chain] → [150 slash] (누적 0/210/600/930/1170)',
    maxSimultaneous: g18ramp ? g18ramp.maxAttackUnits : null,
    maxThreatPct: g18ramp ? pct(g18ramp.threatMax, 1) : null,
    maxThreatBasis: '비검격(구조물·탄환) · 8px 격자 · 검격 프레임 위협 별도 45.6%',
    slashFrameThreatPct: g18ramp ? pct(g18ramp.threatSlashFrameMax, 1) : null,
    corridorMinPx: g18ramp ? r(g18ramp.corridorMinPx, 1) : null,
    fixedSafePct: g18ramp ? pct(g18ramp.fixedSafeRatio, 2) : null,
    fixedSafePoints: g18ramp ? g18ramp.fixedSafePoints : null,
    botDamage: { hp5: '2/2 생존 · 평균 피격 2 · hpLeft 3 · 4.98/60s(전 지연 동일)' },
    notes: '1구간 즉시 공격 시작(공백 없음). 4구간·5구간 완화 구간. idle 정지 생존점 1,172(8px 3,249점 중) · 정지 피해 중앙값 12.44/60s(최악 29.85).',
    source: 'gearknight-e2e-cmd018/p2/segments.json (rampage row) + cmd019 P4',
  },
  {
    boss: 'void',
    windowFrames: 1494,
    withHitstopFrames: 1501,
    warmupOrWarningFrames: 119,
    bodyFrames: 1374,
    firstAttackTick: '예열 119f(+7 히트스톱) → 1구간 시작 120f에 collapse charge·flip warn 동시 시작, 첫 탄환 tick 239',
    firstAttackDelayAfterWarningPct: 0,
    segments: '5구간 240 [collapse+flip] → 360 [orbit] → 414 [compress+flip] → 180 [collapse+orbit] → 180 [collapse] (240/360/414/180/180)',
    maxSimultaneous: vRampRow.maxBullets,
    maxThreatPct: pct(vRampRow.threatMax, 1),
    maxThreatBasis: '압축 영역 포함 ' + pct(vRampRow.threatMax, 1) + '% · 탄환만 ' + pct(vRampRow.threatBulletsMax, 1) + '% (정적 2시드 최대)',
    corridorMinPx: r(vRampRow.corridorMinPx, 1),
    fixedSafePct: pct(vRampRow.fixedSafeRatio, 2),
    fixedSafePoints: vRampRow.fixedSafePoints,
    botDamage: { hp5: 'r0 0피해(2/2 HP5) · r12 1피해(2/2 HP4) · 2.41/60s(r12)' },
    notes: '구간 시작마다 이전 공격 정리(첫 프레임 탄환 0). 3구간 압축 반폭 96(192×192). 1·4·5구간 붕괴 폭발 각 1회. 전체 흐름 봇 r0 2/4 승리(HP2·3) · r12 0/2.',
    source: 'void-e2e-cmd021/p3/rampage.json + p2/segments.json (rampage)',
    phases: vRampPhases.map((p) => ({ phase: p.phase, duration: p.duration, patterns: p.patterns, startTick: p.startTick })),
  },
  {
    boss: 'mirror',
    windowFrames: 1440,
    withHitstopFrames: 1440,
    warmupOrWarningFrames: 120,
    bodyFrames: 1320,
    firstAttackTick: '예열 120f(활성 0·예고 0) → 첫 유닛 C1 body 예고 120f, 활성 150f',
    firstAttackDelayAfterWarningPct: 0,
    segments: '4구간 120–480 / 480–760 / 760–1100 / 1100–1440 · Δ24 · 분신 2 · 유닛 16',
    maxSimultaneous: 98,
    maxThreatPct: 99.96,
    maxThreatBasis: '총 위협(2.6px 셀 · fixedSafe 보색). 순간 최소 빈 원 72px · 40px 지속 통로 5/5',
    corridorMinPx: 72,
    fixedSafePct: 0.04,
    botDamage: { hp5: 'r0~r30 공통 평균 피해 2(1회 피격 · HP3) — 3출발점 모두 t=1394 M1/body' },
    notes: 'V1 복제 1300 예고→1420~1439 blast 20f·shard 20f(창 종료 1440 활성 0·예고 0·30,276표본 피해 0). 본체 V1 748→420f 최대 수명 도달 1건. 활성 1,278f(88.8%).',
    source: 'mirror-e2e-cmd022/p3/rampage.json',
  },
];

// ──────────────────────────────────────────────────────────────────────────
// 7) 무한모드 대표 구간
// ──────────────────────────────────────────────────────────────────────────
const chW = chEndless.windows;
const chWinSum = {
  windows: chW.length,
  corridorMinPx: r(Math.min(...chW.map((w) => w.corridorMinPx)), 1),
  corridorMinWindow: chW.reduce((a, b) => (a.corridorMinPx <= b.corridorMinPx ? a : b)).cycle + '-' + chW.reduce((a, b) => (a.corridorMinPx <= b.corridorMinPx ? a : b)).stage,
  threatMaxPct: pct(Math.max(...chW.map((w) => w.threatMax || 0)), 1),
  threatMaxWindow: (() => { const w = chW.reduce((a, b) => ((a.threatMax || 0) >= (b.threatMax || 0) ? a : b)); return w.cycle + '-' + w.stage; })(),
  fixedSafeZeroWindows: chW.filter((w) => w.fixedSafePoints === 0).map((w) => w.cycle + '-' + w.stage),
  botSurvive: (() => { let s = 0, n = 0; for (const w of chW) for (const k of Object.keys(w.bot || {})) { s += w.bot[k].survive || 0; n += w.bot[k].runs || 0; } return s + '/' + n + ' (52창×2시드×3지연)'; })(),
};
const gWinAll = gEndless.windows;
const gWinAgg = gEndless.windowAggregate;
const gWinNonSlash = gWinAll.reduce((a, b) => ((a.threatMax || 0) >= (b.threatMax || 0) ? a : b));
const gWinSlash = gWinAll.reduce((a, b) => ((a.threatSlashFrame || 0) >= (b.threatSlashFrame || 0) ? a : b));
const gWinCorr = gWinAll.reduce((a, b) => (a.corridorMinPx <= b.corridorMinPx ? a : b));
const mEndRows = mEndless.rows;
const vNat = vNatural.runs || [];
const gNat = gEndless.natural;
const mNat = mNatural.results;

const endless = {
  chrono: {
    source: 'chrono-e2e-cmd015/p4/endless.json',
    ghost: { cycles: '1→15 완료 (16 진입 아님)', totalFrames: chEndless.ghostCycles.totalFrames, totalSec: chEndless.ghostCycles.totalSec === undefined ? chEndless.checks.totalSec15 : chEndless.checks.totalSec15, cycle12ClearTick: chEndless.checks.cycle12ClearTick },
    representative: {
      '12-2': '위협 최대 33.6%(hands+radial+hourglass) · 최대 탄환 162',
      '13+': '수치 고정 630f/78f/강도 4 · 조합 AB/BCD/ACD/ABCD 회전 · 탄속 배율 1.00 고정',
      '13-4': '위협 32.7% · 최소 통로 112.5px',
    },
    windows52: chWinSum,
    natural: { runs: 6, maxCycle: '4~5사이클', bestSec: 183.9, note: '봇 h18b14 · 실제 피격 적용 · 실시간 840초 세션 3구간 평균 59.8FPS' },
    achievements: '12사이클 완료 업적 chrono.cycle12.cleared 있음 · 13+ 전용 연출 없음(공용 사이클 배너·5색 아우라)',
    botSurvive: '52창×2시드×3지연 = 312/312 창 종료 · 최고 피해/60s 12-1·13-2 8.6(r24 11.4)',
    tenMinNatural: '미달(최고 183.9s)',
  },
  gearknight: {
    source: 'gearknight-e2e-cmd018/p3/endless.json + windows-cycles9-13.json',
    ghost: { cycles: '1→16 진입(15사이클 완료)', totalFrames: gEndless.ghostCycles.totalFrames, totalSec: gEndless.ghostCycles.totalSec, cycle12To13Tick: 30011 },
    curve: '1~12 명시 행(450→630f·간격 100→70·속도 1→1.2·회전 1→1.16·extra 0→3/+1/+2) · 13+ 12행 재사용 · 10사이클 stage2Patterns 3 · 10·12 라벨만 다름',
    windows52: {
      windows: gWinAgg.windowCount,
      corridorMinPx: gWinCorr.corridorMinPx,
      corridorMinWindow: gWinCorr.cycle + '-' + gWinCorr.stage,
      threatNonSlashMaxPct: pct(gWinNonSlash.threatMax, 1),
      threatNonSlashWindow: gWinNonSlash.cycle + '-' + gWinNonSlash.stage,
      slashFrameMaxPct: pct(gWinSlash.threatSlashFrame, 1),
      slashFrameWindow: gWinSlash.cycle + '-' + gWinSlash.stage,
      fixedSafeZeroWindows: gWinAgg.fixedSafeZero, maxThrown: gWinAgg.maxThrown, maxChainShots: gWinAgg.maxChainShots,
      maxAttackUnits: Math.max(...gWinAll.map((w) => w.maxAttackUnits || 0)),
      botSurvive: '52창×2시드×3지연 = 312/312 통과',
    },
    representative: {
      '8-4': 'rotor+chain · 유닛 56 · 위협 22.1% · 통로 160.3px · 고정 23점 · 봇 11.43/60s',
      '10-4': 'rotor+throw · 유닛 10 · 위협 12.3% · 통로 441.4px · 봇 5.71/60s',
      '12-4': 'rotor+throw+chain · 유닛 66 · 위협 24.4% · 통로 137.7px · 봇 11.43/60s',
      '13-4': 'rotor+throw(구성 회전) · 유닛 10 · 위협 12.2% · 통로 441.4px · 봇 5.71/60s',
    },
    natural: { runs: gNat.length, allDefeat: gNat.every((x) => x.outcome === 'defeat'), bestSec: Math.max(...gNat.map((x) => x.sec)), bestReach: '6사이클 4단계' },
    achievements: 'gear.rotorPerfect(불가능·회전기어 내부 10초)만 · 12사이클 완료 업적 없음 · 9+ 전용 연출 없음',
    tenMinNatural: '미달(최고 201.5s)',
  },
  void: {
    source: 'void-e2e-cmd021/p4/endless.json + ghost.json + static-c9-10-11-12-13.json + natural.json',
    ghost: { cycles: '1→14 진입(13사이클 52창 완료)', totalFrames: vGhost.totalFrames, totalSec: vGhost.seconds, cycle13StartTick: vGhost.cycle13StartTick, windowMismatch: vGhost.windowMismatch, patternMismatch: vGhost.patternMismatch, maxBullets: vGhost.maxBullets },
    curve: '1~12 표(450→594f·흡인 1.05→1.20·압축 깊이 0.6 캡) · 13+ 12행 재사용 + 패턴 회전(S2 flip·S3 flip+불능 collapse) → 불능 13 S3=S4 동일',
    static913Summary: (() => {
      const outByCycle = [];
      for (const c of [9, 10, 11, 12, 13]) {
        const rws = vStatic913.rows.filter((x) => x.cycle === c);
        if (!rws.length) continue;
        const s4 = rws.find((x) => x.stage === 4) || rws[rws.length - 1];
        outByCycle.push({
          cycle: c, window: rws[0].frames, maxBullets: Math.max(...rws.map((x) => x.maxBullets)),
          s4MaxBullets: s4.maxBullets, s4ThreatPct: pct(s4.threatMax, 1), s4BulletThreatPct: pct(s4.threatBulletsMax, 1), s4CorridorMinPx: r(s4.corridorMinPx, 1),
          fixedSafeS1: (rws.find((x) => x.stage === 1) || {}).fixedSafePoints, fixedSafeS3: (rws.find((x) => x.stage === 3) || {}).fixedSafePoints, fixedSafeS4: s4.fixedSafePoints,
          patternsS3: (rws.find((x) => x.stage === 3) || {}).patterns, patternsS4: s4.patterns,
        });
      }
      return outByCycle;
    })(),
    natural: { runs: vNat.length, allDefeat: vNat.every((x) => x.finishReason === 'defeat'), bestSec: Math.max(...vNat.map((x) => x.seconds)), bestReach: '11사이클 4단계', maxBullets: Math.max(...vNat.map((x) => x.maxBullets)) },
    achievements: 'void.eventHorizon(어려움 무피격 밴드 7.5초)만 · 12사이클 완료 업적 없음 · 9~12 전용 연출 없음',
    tenMinNatural: '미달(최고 336.3s)',
  },
  mirror: {
    source: 'mirror-e2e-cmd022/p3/endless.json + natural.json',
    program: '600f/사이클 · 1~3 Δ24/분신1/cap2 → 4~5 Δ21/2/3 → 6~7 Δ20/2/3 → 8+ Δ18/2/4 상한 · 20사이클 위반 0',
    rows: mEndRows.map((x) => ({ cycle: x.cycle, delta: x.delta, cloneCount: x.cloneCount, warnCap: x.warnCap, units: x.units, maxBullets: x.maxBullets, activePct: x.activePct })),
    natural: { runs: mNat.length, allDied: mNat.every((x) => x.died), bestSec: Math.max(...mNat.map((x) => x.survivalSec)), bestReach: '9사이클 완료 → 10사이클' },
    achievements: '미러 전용 히든 업적 없음 · 12사이클 완료 업적 없음 · 13+ 추가 상승 없음(상한 고정)',
    tenMinNatural: '미달(최고 92.0s)',
  },
};

// ──────────────────────────────────────────────────────────────────────────
// 8) 곡선·역전 탐색 (64구간 표에서 계산)
// ──────────────────────────────────────────────────────────────────────────
const curveFlags = [];
for (const boss of ['chrono', 'gearknight', 'void', 'mirror']) {
  for (const diff of ['easy', 'normal', 'hard', 'impossible']) {
    const arr = [1, 2, 3, 4].map((st) => segments.find((x) => x.boss === boss && x.difficulty === diff && x.stage === st));
    const bots = arr.map((x) => x.botR0);
    const threats = arr.map((x) => x.threatPct);
    const corridors = arr.map((x) => x.corridorMinPx);
    const flags = [];
    for (let i = 1; i < 4; i++) {
      if (bots[i] !== null && bots[i - 1] !== null && bots[i] < bots[i - 1] - 1e-9) flags.push({ type: 'bot-drop', from: `${i}→${i + 1}`, fromVal: bots[i - 1], toVal: bots[i] });
      if (threats[i] !== null && threats[i - 1] !== null && threats[i] < threats[i - 1] - 1e-9) flags.push({ type: 'threat-drop', from: `${i}→${i + 1}`, fromVal: threats[i - 1], toVal: threats[i] });
      if (corridors[i] !== null && corridors[i - 1] !== null && corridors[i] > corridors[i - 1] + 1e-9) flags.push({ type: 'corridor-widen', from: `${i}→${i + 1}`, fromVal: corridors[i - 1], toVal: corridors[i] });
    }
    // 같은 단계에서 impossible이 hard보다 낮은지(봇 r0 / 위협)
    const hi = segments.find((x) => x.boss === boss && x.difficulty === 'hard' && x.stage === 4);
    const ii = segments.find((x) => x.boss === boss && x.difficulty === 'impossible' && x.stage === 4);
    curveFlags.push({ boss, difficulty: diff, botR0: bots, threatPct: threats, corridorMinPx: corridors, flags });
  }
}

// ──────────────────────────────────────────────────────────────────────────
// 9) 정적 기준선(현재 worktree) — 문서 작성 시 별도 실행 기록으로 채움(파일 있으면 읽음)
// ──────────────────────────────────────────────────────────────────────────
const baselinePath = path.join(OUT, 'baseline-gate.json');
const baselineGate = fs.existsSync(baselinePath) ? JSON.parse(fs.readFileSync(baselinePath, 'utf8')) : null;

// ──────────────────────────────────────────────────────────────────────────
// 10) 기록
// ──────────────────────────────────────────────────────────────────────────
const definitions = {
  units: {
    segment: '정규 난이도 16구간 = 4난이도(easy/normal/hard/impossible) × 4단계. 4보스 × 16 = 64구간.',
    grid: '정적 위협·고정 안전: 크로노·기어·보이드는 8px 격자 3,249점(+필요 시 4px 12,996점), 미러는 2.6px 셀(beta630Gate) — 격자·분모가 다르므로 값 비교 시 이 차이를 전제로 읽는다.',
    corridor: '크로노·기어·보이드 최소 통로 = 24px 격자 최대 여유×2 px. 미러 = 2px 격자 순간 최소 빈 원(지름 px)·30f 지속 최소·40px 지속 통로. 서로 다른 격자·정의이며 직접 순위 매김에 쓰지 않는다.',
    threat: '크로노=탄환만(8px) + 검격 발사 프레임 별도. 기어=비검격 구조물·탄환 + 검격 잔류 프레임 별도(잔류 30~45f 계속 판정). 보이드=탄환만(괄호 b) + 압축 영역 밖 포함 별도(정지 기준). 미러=총 위협(fixedSafe 보색·2.6px 셀).',
    botDamage: '봇 피해/60s = hitsPer60sMean(크로노·기어·보이드) · 미러는 단계별 평균 피해를 60초로 환산. 봇 구현·파라미터·시드가 보스별로 다르므로 보스 간 난이도 서열로 단정하지 않는다. 사람 클리어 확률 아님.',
    fixedSafe: '고정 안전지대 = 창 전체에서 피해 판정이 한 번도 닿지 않은 격자점 비율(정적·시작 위치 고정·플레이어 위치 이동 없음 가정). 정적 안전점 존재만으로 전체 회피 가능을 단정하지 않는다(연속 경로·봇 별도 지표 참조). 보이드 압축 중 "위협%"는 압축 영역 밖 정지 기준이며 탄환 위협과 분리한다.',
    stationary: '정지 클리어 = 이동 입력 0 · 반격 자동 완벽 · 전체 판(4단계+반격/폭주). 크로노·기어·보이드는 30시드(불능 20시드), 미러는 결정론 1회(스폰 고정 무입력).',
    windowVs60s: '"창당 피해"와 "60초 환산 피해"를 혼용하지 않는다 — 원자료에 창 길이(450/540/630f 등)가 있으므로 환산 배수를 함께 본다.',
    ghostExclusion: '무피격 강제·ghost 실행은 자연 생존에 합산하지 않는다(구조 검증 전용).',
  },
  cautions7: [
    '정적 격자 8px(3,249점) · 고정 안전점 4px(12,996점) · 시간연속 경로 2px/2.6px를 구분한다.',
    '정적 안전점(고정 안전지대)만으로 전체 회피 가능을 단정하지 않는다(시간연속 경로·자동 회피 봇·실제 엔진 결과를 함께 본다).',
    '조준형 공격(보이드 collapse: 불능은 플레이어 머리 위 / 기어 slash 수직 조준 / 미러 M1 반쪽·V1 머리 위)은 시작 위치 고정 정적 계측이 실제 플레이와 다를 수 있어 구분한다.',
    '보이드 압축 위협 비율은 "압축 영역 밖(정지 기준)"이 포함된 값이므로 탄환만의 위협(b)과 분리해 읽는다.',
    '창당 피해와 60초 환산 피해를 구분한다(창 길이 450/540f, 무한 630f 등).',
    '봇 생존율·자동 회피 성공률을 사람 클리어 확률로 표현하지 않는다.',
    '무피격 강제·ghost 실행은 자연 생존에 합산하지 않는다.',
  ],
};

const out = {
  generatedAt: new Date().toISOString(),
  cmd: 'CMD-20261225-030',
  basis: { live: 'Beta 6.4.2 7198bc0', originMain: '152c6c6', note: '분석·설계 전용 — 게임 코드 0줄' },
  sourceManifest: manifest,
  definitions,
  segments64: segments,
  rampage4: rampage,
  endless,
  stationary,
  fullRun,
  curveFlags,
  baselineGate,
};
fs.writeFileSync(path.join(OUT, 'segments-64.json'), JSON.stringify(segments, null, 1));
fs.writeFileSync(path.join(OUT, 'rampage-4.json'), JSON.stringify(rampage, null, 1));
fs.writeFileSync(path.join(OUT, 'endless-representative.json'), JSON.stringify(endless, null, 1));
fs.writeFileSync(path.join(OUT, 'curve-flags.json'), JSON.stringify(curveFlags, null, 1));
fs.writeFileSync(path.join(OUT, 'stationary-clear.json'), JSON.stringify(stationary, null, 1));
fs.writeFileSync(path.join(OUT, 'full-run-bot.json'), JSON.stringify(fullRun, null, 1));
fs.writeFileSync(path.join(OUT, 'source-manifest.json'), JSON.stringify({ generatedAt: out.generatedAt, manifest }, null, 1));
fs.writeFileSync(path.join(OUT, 'definitions.json'), JSON.stringify(definitions, null, 1));
fs.writeFileSync(path.join(OUT, 'cross-boss-balance-cmd030.json'), JSON.stringify(out, null, 1));

console.log('written to', OUT);
console.log('segments:', segments.length, 'rampage:', rampage.length);
console.log('chrono rows', chronoRows.length, 'gear rows', gearRows.length, 'void rows', voidRows.length, 'mirror rows', mirrorRows.length);
