/**
 * CMD-20261225-046 P2 — BAL-05 크로노 폭주 시간표 타당성 분석 (설계·분석 전용 · 제품 코드 변경 0).
 *
 * 현재 소스(`src/components/BossBattle.tsx` · `src/game/bullets.ts` · `src/game/achievementTrackers.ts`)의
 * 폭주 스케줄 규칙을 그대로 계산해 CMD-015 원자료(`p3/rampage.json`)와 대조하고,
 * "첫 공격 지연 축소" 설계안의 결과를 수치로 비교한다.
 *
 * 주의: 이 스크립트는 게임 코드를 실행·수정하지 않으며, 소스의 상수·조건을 읽어 확인한 뒤
 *       동일한 규칙을 순수 함수로 재현한다.
 *
 * 실행:
 *   node scripts/chronoRampageCmd046Analysis.mjs \
 *        --out docs/data/remaining-qa-gameplay-cmd046/p2/chrono-rampage-timeline.json
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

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
const OUT = resolve(args.out ?? 'docs/data/remaining-qa-gameplay-cmd046/p2/chrono-rampage-timeline.json');
const CMD015 = '/workspace/BBS_chrono_e2e_cmd015/docs/data/chrono-e2e-cmd015/p3/rampage.json';

const sha256 = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');

const BOSS_SRC = 'src/components/BossBattle.tsx';
const BULLETS_SRC = 'src/game/bullets.ts';
const TRACKER_SRC = 'src/game/achievementTrackers.ts';
const bossText = readFileSync(BOSS_SRC, 'utf8');
const bulletsText = readFileSync(BULLETS_SRC, 'utf8');
const trackerText = readFileSync(TRACKER_SRC, 'utf8');
const bossLines = bossText.split('\n');
const bulletsLines = bulletsText.split('\n');
const trackerLines = trackerText.split('\n');

const findLine = (lines, re) => {
  for (let i = 0; i < lines.length; i += 1) if (re.test(lines[i])) return i + 1;
  return null;
};

// ── 소스 확인 ───────────────────────────────────────────────────────────────
const src = {
  bossBattle: { path: BOSS_SRC, sha256: sha256(BOSS_SRC), bytes: Buffer.byteLength(bossText) },
  bullets: { path: BULLETS_SRC, sha256: sha256(BULLETS_SRC), bytes: Buffer.byteLength(bulletsText) },
  achievementTrackers: { path: TRACKER_SRC, sha256: sha256(TRACKER_SRC), bytes: Buffer.byteLength(trackerText) },
};

const WARNING = (() => {
  const m = bossText.match(/const RAMPAGE_WARNING_DURATION\s*=\s*(\d+)\s*;/);
  return m ? Number(m[1]) : null;
})();
const DURATION = (() => {
  const m = bossText.match(/const RAMPAGE_DURATION\s*=\s*(\d+\s*\*\s*\d+)\s*;/);
  if (!m) return null;
  return m[1].split('*').map((x) => Number(x.trim())).reduce((a, b) => a * b, 1);
})();

const checks = {
  warning120: WARNING === 120,
  duration1320: DURATION === 1320,
  total1440: WARNING + DURATION === 1440,
  threshold300: /elapsed < 300/.test(bulletsText),
  threshold600: /elapsed < 600/.test(bulletsText),
  threshold1080: /elapsed < 1080/.test(bulletsText),
  interval105_110: /rampageElapsed >= 1020 \? 110 : 105/.test(bossText),
  modulusSpawn: /s\.boss\.patternTick % interval === 1/.test(bossText),
  shouldSpawnGate: /const shouldSpawn = !isRampage \|\| rampageElapsed >= 0;/.test(bossText),
  collapseMessageAt1080: /rampageElapsed === 18 \* 60/.test(bossText),
  warningRingUntil120: /s\.boss\.patternTick <= RAMPAGE_WARNING_DURATION/.test(bossText),
  hp1Threshold1: /chronoHpAtRampageEntry:\s*1/.test(trackerText),
  hp1Eval: /hpAtRampageEntry === ACHIEVEMENT_THRESHOLDS\.chronoHpAtRampageEntry/.test(trackerText),
};

const codeRefs = {
  warningConst: findLine(bossLines, /const RAMPAGE_WARNING_DURATION = 120;/),
  durationConst: findLine(bossLines, /const RAMPAGE_DURATION = 22 \* 60;/),
  startRampage: findLine(bossLines, /const startRampage = useCallback/),
  rampageEntryCapture: findLine(bossLines, /chronoTrackerRef\.current\.onRampageEntry\(s\.player\.hp\)/),
  elapsedCalc: findLine(bossLines, /const rampageElapsed = s\.boss\.patternTick - RAMPAGE_WARNING_DURATION;/),
  collapseMessage: findLine(bossLines, /if \(isRampage && rampageElapsed === 18 \* 60\)/),
  intervalExpr: findLine(bossLines, /\(rampageElapsed >= 1020 \? 110 : 105\)/),
  shouldSpawn: findLine(bossLines, /const shouldSpawn = !isRampage \|\| rampageElapsed >= 0;/),
  spawnModulus: findLine(bossLines, /if \(shouldSpawn && s\.boss\.patternTick % interval === 1\)/),
  rampageSpawnSfx: findLine(bossLines, /if \(isRampage\) sfx\.chronoRadial\(\);/),
  warningRing: findLine(bossLines, /if \(rampageWarning\) \{/),
  rageLevel: findLine(bossLines, /const rageLevel = s\.rampageActive/),
  rampageCombo: findLine(bulletsLines, /case 'rampage': \{/),
  comboBoundaries: findLine(bulletsLines, /const combo: AttackKind\[\] = elapsed < 0/),
  hp1Threshold: findLine(trackerLines, /chronoHpAtRampageEntry: 1/),
  hp1Evaluator: findLine(trackerLines, /export function evaluateChronoAchievement/),
};

const ALL4 = ['hands', 'radial', 'hourglass', 'blades'];
const comboFor = (elapsed, b = { handsRadial: 300, hourglass: 600, blades: 1080 }) => {
  if (elapsed < 0) return [];
  if (elapsed < b.handsRadial) return ['hands', 'radial'];
  if (elapsed < b.hourglass) return ['hourglass'];
  if (elapsed < b.blades) return ['blades'];
  return ALL4;
};
const comboKey = (c) => (c.length === 0 ? 'none' : c.join('+'));
const sec = (f) => +(f / 60).toFixed(3);

/** 현재 소스 규칙 그대로: patternTick % interval === 1 && elapsed >= 0. */
function simulateBaseline(bounds = { handsRadial: 300, hourglass: 600, blades: 1080 }) {
  const waves = [];
  for (let pt = 1; pt <= WARNING + DURATION; pt += 1) {
    const elapsed = pt - WARNING;
    const interval = elapsed >= 1020 ? 110 : 105;
    if (elapsed >= 0 && pt % interval === 1) {
      const combo = comboFor(elapsed, bounds);
      waves.push({ pt, elapsed, sec: sec(elapsed), interval, combo: comboKey(combo), patterns: combo.length });
    }
  }
  return waves;
}

function summarize(waves) {
  const first = waves[0] ?? null;
  const last = waves[waves.length - 1] ?? null;
  const byCombo = {};
  for (const w of waves) byCombo[w.combo] = (byCombo[w.combo] ?? 0) + 1;
  const gaps = [];
  for (let i = 1; i < waves.length; i += 1) gaps.push({ fromElapsed: waves[i - 1].elapsed, toElapsed: waves[i].elapsed, frames: waves[i].pt - waves[i - 1].pt });
  return {
    spawnCount: waves.length,
    firstSpawn: first,
    lastSpawn: last,
    gapAfterWarningFrames: first ? first.elapsed : null,
    gapAfterWarningSec: first ? sec(first.elapsed) : null,
    startToFirstAttackSec: first ? sec(first.pt) : null,
    maxGapFrames: gaps.reduce((m, g) => Math.max(m, g.frames), 0),
    compositionByKind: byCombo,
    waves,
  };
}

const baselineWaves = simulateBaseline();
const baseline = summarize(baselineWaves);

// ── 설계안(가상 · 소스 변경 없음) ───────────────────────────────────────────
// A1: 기존 그리드 유지 + patternTick 121(예고 종료 직후, elapsed 1)에 오프닝 웨이브 1개만 추가.
const a1Waves = [
  { pt: 121, elapsed: 1, sec: sec(1), interval: 105, combo: comboKey(comboFor(1)), patterns: 2 },
  ...baselineWaves,
];
const a1 = {
  label: 'A1 — 오프닝 웨이브 1개 추가(patternTick 121), 기존 그리드·구간 경계·후반 3웨이브 불변',
  changes: ['스폰 조건에 patternTick === 121 (elapsed 1) 1회 추가 — 조건 1곳'],
  ...summarize(a1Waves),
};

// A2: elapsed 기준 105 그리드(1,106,...,946) + 기존 110 그리드(1211,1321,1431).
function simulateA2() {
  const waves = [];
  for (let pt = 1; pt <= WARNING + DURATION; pt += 1) {
    const elapsed = pt - WARNING;
    if (elapsed < 0) continue;
    const hitEarly = elapsed < 1020 && elapsed % 105 === 1;
    const hitLate = elapsed >= 1020 && pt % 110 === 1;
    if (hitEarly || hitLate) {
      const combo = comboFor(elapsed);
      waves.push({ pt, elapsed, sec: sec(elapsed), interval: elapsed >= 1020 ? 110 : 105, combo: comboKey(combo), patterns: combo.length });
    }
  }
  return waves;
}
const a2Waves = simulateA2();
const a2 = {
  label: 'A2 — 105 그리드를 elapsed 기준으로 재정렬(elapsed 1부터), 110 그리드는 patternTick 기준 유지',
  changes: ['105 그리드 스폰 조건 patternTick%105 → elapsed%105 (조건 1곳)'],
  ...summarize(a2Waves),
};

// A3: 12웨이브 유지 설계 스케치 — elapsed 기준 9웨이브(elapsed 1..841) + 기존 110 그리드 3웨이브,
//     그리고 2/3/4/3 구성을 맞추기 위해 구간 경계 2개(300→205, 600→500) 조정.
function simulateA3(retuned) {
  const bounds = retuned ? { handsRadial: 205, hourglass: 500, blades: 1080 } : { handsRadial: 300, hourglass: 600, blades: 1080 };
  const waves = [];
  for (let pt = 1; pt <= WARNING + DURATION; pt += 1) {
    const elapsed = pt - WARNING;
    if (elapsed < 0) continue;
    const hitEarly = elapsed <= 841 && elapsed % 105 === 1;
    const hitLate = elapsed >= 1020 && pt % 110 === 1;
    if (hitEarly || hitLate) {
      const combo = comboFor(elapsed, bounds);
      waves.push({ pt, elapsed, sec: sec(elapsed), interval: elapsed >= 1020 ? 110 : 105, combo: comboKey(combo), patterns: combo.length });
    }
  }
  return waves;
}
const a3RetunedWaves = simulateA3(true);
const a3OriginalWaves = simulateA3(false);
const a3 = {
  label: 'A3 — 12웨이브·후반 3웨이브 유지 설계 스케치(공백 1f)',
  changes: [
    '105 그리드: elapsed 기준 + elapsed<=841까지만(9웨이브)',
    '구간 경계 hands+radial 300→205 · hourglass 600→500 (2/3/4/3 구성 유지)',
  ],
  retunedThresholds: summarize(a3RetunedWaves),
  originalThresholds: summarize(a3OriginalWaves),
};

// B: 공백 완화 + 후반 편중 완화 결합 스케치 — 오프닝 웨이브 1개 추가 + 마지막 4종 웨이브 1개(1431) 제거(총 12 유지).
const bWaves = [
  { pt: 121, elapsed: 1, sec: sec(1), interval: 105, combo: comboKey(comboFor(1)), patterns: 2 },
  ...baselineWaves.filter((w) => w.pt !== 1431),
];
const b = {
  label: 'B — 오프닝 1개 추가 + 마지막 4종 웨이브(1431) 1개 제거(총 12 유지 · 후반 3→2)',
  changes: ['스폰 조건 2곳(121 추가, 1431 제외)'],
  ...summarize(bWaves),
};

// ── CMD-015 원자료 대조 ────────────────────────────────────────────────────
let cmd015 = { available: false };
if (existsSync(CMD015)) {
  const raw = JSON.parse(readFileSync(CMD015, 'utf8'));
  const tl = raw.timeline[0];
  const rawSpawns = tl.spawns.map((s) => ({ pt: s.pt, elapsed: s.elapsed, interval: s.interval }));
  const simSpawns = baselineWaves.map((s) => ({ pt: s.pt, elapsed: s.elapsed, interval: s.interval }));
  const allSeedsSame = raw.timeline.every((t) => JSON.stringify(t.spawns.map((s) => s.pt)) === JSON.stringify(tl.spawns.map((s) => s.pt)));
  cmd015 = {
    available: true,
    source: CMD015,
    seedShown: tl.seed,
    seedCount: raw.timeline.length,
    spawnTicksAllSeedsIdentical: allSeedsSame,
    spawnCount: tl.spawnCount,
    firstSpawnPatternTick: tl.firstSpawnPatternTick,
    firstSpawnElapsed: tl.firstSpawnElapsed,
    lastSpawnPatternTick: tl.lastSpawnPatternTick,
    lastSpawnElapsed: tl.lastSpawnElapsed,
    spawnsBeforeWarningEnd: tl.spawnsBeforeWarningEnd,
    matchesSimulatedBaseline:
      JSON.stringify(rawSpawns) === JSON.stringify(simSpawns)
      && tl.spawnCount === baseline.spawnCount
      && tl.firstSpawnPatternTick === baseline.firstSpawn.pt
      && tl.firstSpawnElapsed === baseline.firstSpawn.elapsed,
    phaseStats: tl.phaseStats,
    botRampageSummary: {
      hp5: Object.fromEntries(Object.entries(raw.botRampage).filter(([k]) => k.startsWith('hp5_')).map(([k, v]) => [k, { runs: v.runs, survived: v.survived, hitsMean: v.hitsMean, hitsMax: v.hitsMax }])),
      hp1: Object.fromEntries(Object.entries(raw.botRampage).filter(([k]) => k.startsWith('hp1')).map(([k, v]) => [k, { runs: v.runs, survived: v.survived, hitsMean: v.hitsMean }])),
    },
    fullNatural: (raw.fullNatural ?? []).map((r) => ({ seed: r.seed, outcome: r.outcome, hpLeft: r.hpLeft, hitsInRampage: r.hitsInRampage, rampageEntryHp: r.rampageEntryHp, rampageSpawnCount: r.rampageSpawnCount })),
    fullForcedHp1Summary: raw.fullForcedHp1Summary,
  };
}

// ── 후반(18~22s) 세부 ──────────────────────────────────────────────────────
const last = baseline.waves;
const lateWaves = last.filter((w) => w.elapsed >= 1080);
const messageTick = WARNING + 18 * 60; // 1200
const firstAll4 = baseline.waves.find((w) => w.combo === 'hands+radial+hourglass+blades');

const doc = {
  command: 'CMD-20261225-046 P2',
  title: 'BAL-05 크로노 불가능 최종 폭주 시간표 — 구조 분석 및 설계안 비교(분석 전용)',
  generatedAt: new Date().toISOString(),
  basis: {
    live: 'Beta 6.4.5 44132bb',
    originMain: '21c7c73',
    sourceUnchanged: true,
    note: '게임 코드 0줄 변경 · 설계·타당성 분석만 수행. 수치는 소스 규칙 재현 + CMD-015 원자료 대조.',
  },
  source: src,
  sourceChecks: checks,
  sourceChecksAllPass: Object.values(checks).every(Boolean),
  codeRefs,
  model: {
    window: 'RAMPAGE_WARNING_DURATION 120f(2.0s) + RAMPAGE_DURATION 1320f(22.0s) = 1440f(+시작 히트스톱 7f = 1447f)',
    spawnRule: 'elapsed = patternTick - 120; interval = elapsed >= 1020 ? 110 : 105; elapsed >= 0 && patternTick % interval === 1 일 때 발사',
    comboRule: 'elapsed<300 hands+radial / <600 hourglass / <1080 blades / 이후 4종 전부',
    rootCauseOfGap:
      '스폰 모듈러스가 patternTick(1부터) 기준이라 유효 스폰 지점은 patternTick 106,211,316… 이다. 106은 예고 중(elapsed -14)이라 제외되고, 예고 종료(elapsed 0, patternTick 120) 뒤 첫 그리드 지점은 211 → 91f 공백. 의도된 준비 시간 상수·주석은 코드에 없음(주석은 "2s warning, then 22s rampage").',
  },
  baseline,
  baselineTimelineFacts: {
    warningEndTick: WARNING,
    firstSpawnTick: baseline.firstSpawn.pt,
    gapFrames: baseline.firstSpawn.elapsed,
    gapSec: baseline.gapAfterWarningSec,
    startToFirstAttackSec: baseline.startToFirstAttackSec,
    lastSpawnTick: baseline.lastSpawn.pt,
    windowEndTick: WARNING + DURATION,
    lateWaves: lateWaves.map((w) => ({ pt: w.pt, elapsed: w.elapsed, sec: w.sec })),
    lateWaveCount: lateWaves.length,
    collapseMessageTick: messageTick,
    collapseMessageToFirstAll4Frames: firstAll4 ? firstAll4.pt - messageTick : null,
    firstAll4,
    gapBetweenWarningEndAndFirstSpawnIsWithinLateGrid: false,
    note: '마지막 복합 구간(18~22s)은 elapsed 1091·1201·1311(간격 110f) 3웨이브. "시간 붕괴!" 메시지는 elapsed 1080(patternTick 1200)에 표시되고 첫 4종 웨이브는 11f 뒤(1211)에 나온다.',
  },
  cmd015Verification: cmd015,
  designOptions: {
    maintain: {
      id: 'C',
      label: 'C — 현행 유지',
      summary: baseline,
      pros: [
        '변경 0줄 — 시간표·공격 수·구간 구성·기존 QA 원자료(CMD-015)·HP1 업적 난이도 그대로',
        '예고 2초 + 공백 1.52초가 심리적 준비 시간으로 기능할 가능성(체감 확인 필요)',
        '후반 3웨이브(4종) 압박과 22초 총 시간 완전 보존',
      ],
      cons: [
        '예고 링이 끝난 뒤 1.52초 동안 공격·예고·스폰음이 없어 "예고 → 공격" 연결이 끊겨 보일 수 있음',
        '폭주 시작 후 첫 위협까지 총 3.52초 — 폭주 진입의 긴장감이 늦게 시작',
        'early(0–5s) 위협 17.7% 중 실제 첫 위협은 elapsed 91부터 — 구간 초반 1.5초는 위협 0',
      ],
      risks: '없음(변경 없음)',
      recommendation: '체감 피드백 전까지 유지 가능. 다만 공백이 구조적 부산물이라는 점은 기록.',
    },
    A1: {
      id: 'A1',
      ...a1,
      pros: [
        '첫 위협까지 2.02초로 단축(공백 91f→1f) — 예고 직후 바로 공격이 이어짐',
        '기존 그리드·구간 경계·후반 3웨이브(1091/1201/1311) 완전 불변 → 후반 압박 보존',
        '22초 총 시간(1440f) 불변 · 변경 범위 최소(스폰 조건 1곳)',
      ],
      cons: [
        '총 스폰 12→13 (+1 hands+radial 웨이브, elapsed 1) — "공격 수 유지" 조건과 충돌',
        '초반 hands+radial 웨이브 2→3 — early 난이도·탄 수 소폭 상승, HP1 업적(무피격 요구) 난이도 소폭 상승',
        '기존 CMD-015 원자료·폭주 봇/HP1 시험·브라우저 타임라인(첫 폭주 탄 tick) 재계측 필요',
      ],
      risks: '낮음~중간(스폰 1회 추가로 초반 탄막·봇 피해·HP1 난이도 변화)',
    },
    A2: {
      id: 'A2',
      ...a2,
      pros: [
        '첫 위협까지 2.02초 · 공백 1f',
        '105 그리드를 elapsed 기준으로 정렬해 논리 일관성(예고 종료=공격 시작)',
        '후반 3웨이브(4종, 1091/1201/1311) 불변',
      ],
      cons: [
        '총 스폰 12→13 — blades 구간 4→5 웨이브(elapsed 526~946), mid2 난이도 상승',
        '22초 총 시간 불변, 그러나 구간별 웨이브 수·탄 수 변화 → CMD-015 계측 재실행 필요',
      ],
      risks: '중간(blades 구간 +1 웨이브)',
    },
    A3: {
      id: 'A3',
      ...a3,
      pros: [
        '총 스폰 12 유지 · 구성 2/3/4/3 유지 · 후반 3웨이브 불변 · 22초 총 시간 불변',
        '첫 위협 2.02초(공백 1f)',
      ],
      cons: [
        '구현 변경이 1~2 상수가 아니라 3~4곳(그리드 기준·상한 + 구간 경계 2개)',
        '구간 경계 변경으로 각 웨이브 시각이 전반적으로 이동 → 봇·HP1·브라우저 타임라인 전면 재계측',
      ],
      risks: '중간(시간표 재배치)',
    },
    B: {
      id: 'B',
      ...b,
      pros: [
        '공백 91f→1f + 후반 4종 웨이브 3→2로 late 편중 완화, 총 스폰 12 유지',
        '22초 총 시간 불변',
      ],
      cons: [
        '"마지막 복합 공격 구간의 압박 보존" 조건과 상충(후반 1웨이브 감소)',
        '초반 3웨이브 + 후반 2웨이브로 난이도 분포가 바뀜 — 체감 확인 필요',
      ],
      risks: '중간~높음(late 압박 감소)',
    },
  },
  impacts: {
    totalRampageDurationPreserved: [ 'maintain', 'A1', 'A2', 'A3', 'B' ].every(() => WARNING + DURATION === 1440),
    attackCount12Preserved: { maintain: true, A1: a1.spawnCount === 12, A2: a2.spawnCount === 12, A3retuned: a3.retunedThresholds.spawnCount === 12, B: b.spawnCount === 12 },
    lateComplexPressurePreserved: { maintain: true, A1: true, A2: true, A3retuned: true, B: false },
    hp1HiddenAchievement: {
      id: 'chrono.hp1RampageClear',
      name: '시간의 틈새',
      condition: "불가능 · 연습 아님 · 승리 · 폭주 진입 시점 HP === 1 (threshold 1)",
      conditionChangedByOptions: false,
      baselineEvidence: {
        natural: 'CMD-015 자연 자동 6판 중 5승 1패(패배 1판은 폭주 진입 HP1 상태에서 late 피격)',
        forcedHp1: 'CMD-015 강제 HP1 8시드: 승리 2/8 (2판 모두 hp1Eligible) · 봇 HP1 0/18(반응 0/12/24×6시드)',
      },
      effectOfOptions:
        'A1/A2는 초반(약 2.0~2.1초) hands+radial 웨이브 1개가 늘어 무피격 요구 난이도가 소폭 상승. A3는 구성·총 웨이브 수 유지로 영향 최소. B는 후반 1웨이브 감소로 후반 부담이 줄어 HP1 클리어는 오히려 약간 쉬워질 수 있음. 어느 안도 업적 조건 코드는 변경 없음.',
    },
    timingMessageConnection: {
      start: 'startRampage(): 메시지 "시계탑이 한계에 도달했다… 폭주를 견뎌라!" · chronoRampageBurst 파티클 · sfx.chronoRampage() (patternTick 0)',
      warning: 'patternTick 1~120: 붉은 테두리 맥동 + 수축 시계 링 + 눈금 24개 순차 점등(rampageWarning)',
      afterWarning: 'patternTick 121~210: 경고 링 사라짐 · 스폰 0 · 스폰음 0 · 붉은 테두리 맥동만 계속(rageLevel은 patternTick 60에서 이미 포화)',
      firstWave: 'patternTick 211: sfx.chronoRadial()과 함께 46발(불능 기준) hands+radial 웨이브',
      lateMessage: 'patternTick 1200(elapsed 1080): "시간 붕괴! 모든 패턴이 동시에 몰아친다!" → 첫 4종 웨이브는 1211(elapsed 1091), 11f 뒤',
      finding: '예고 2초(링·눈금) 종료 → 91f(1.52초)의 공백 → 첫 공격. 공백 구간에는 스폰·예고·소리 변화가 없어 연출 연결이 끊겨 보일 수 있음. 코드 주석·상수에 "준비 시간" 의도 표기는 없고, 모듈러스 그리드의 부산물이다.',
    },
  },
  conclusion: {
    isBugConfirmed: false,
    classification: 'DESIGN_REVIEW_CANDIDATE — 리듬·연출 연결성 개선 후보 (결함 확정 아님)',
    analysisResult:
      '91f 공백은 오류로 확정되지 않았지만 코드상 의도된 준비 시간 상수가 아니라 patternTick 모듈러스 그리드(105/110f)와 예고 120f의 정렬 부산물이다. 첫 공격만 앞당기는 최소 변경(A1)은 총 공격 수 12→13이 되어 "공격 수 유지" 조건과 충돌하며, 12웨이브·2/3/4/3 구성을 유지하려면 A3처럼 그리드 기준·구간 경계를 함께 조정해야 한다. 모든 안에서 22초 총 시간과 후반 4종 3웨이브(1091/1201/1311) 압박은 보존 가능하다.',
    recommendedTreatment:
      '이번 CMD에서는 변경 0(제품 코드 금지). 승찬님 직접 플레이에서 "폭주 초반 1.52초 공백이 답답한지 / 오히려 준비 시간으로 괜찮은지"를 체크리스트로 확인한 뒤, 필요하면 A1(최소 변경·총 13웨이브 수용) 또는 A3(12웨이브 유지·경계 2개 조정)를 독립 후보 CMD로 검증 제안.',
    independentCandidateProposal:
      '조건부 독립 후보: "CMD-xxx BAL-05 폭주 초반 공백 개선 후보 검증" — A1 vs A3 비교 계측(첫 스폰 시각·구간 위협·봇 HP5/HP1·브라우저 타임라인·업적 영향) + 기존 QA 회귀. 채택 전 제품 변경·배포 금지.',
  },
};

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(doc, null, 2));
console.log(JSON.stringify({
  sourceChecksAllPass: doc.sourceChecksAllPass,
  baselineSpawnCount: baseline.spawnCount,
  baselineFirst: baseline.firstSpawn,
  baselineComposition: baseline.compositionByKind,
  matchesCmd015: cmd015.matchesSimulatedBaseline,
  A1: { count: a1.spawnCount, first: a1.firstSpawn, comp: a1.compositionByKind },
  A2: { count: a2.spawnCount, first: a2.firstSpawn, comp: a2.compositionByKind },
  A3retuned: { count: a3.retunedThresholds.spawnCount, first: a3.retunedThresholds.firstSpawn, comp: a3.retunedThresholds.compositionByKind },
  A3orig: { count: a3.originalThresholds.spawnCount, comp: a3.originalThresholds.compositionByKind },
  B: { count: b.spawnCount, first: b.firstSpawn, comp: b.compositionByKind },
}, null, 2));
console.log('wrote', OUT);
