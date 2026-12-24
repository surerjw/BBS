/**
 * CMD-20261224-014 — 계측 원자료(docs/data/entry-opt-cmd014/{before,afterA,baseline630}/*.json)를
 * 한 요약 JSON·Markdown 표로 합친다.
 * 실행: node scripts/entryOpt014Summarize.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DATA = path.join(ROOT, 'docs', 'data', 'entry-opt-cmd014');
const LABELS = ['baseline630', 'before', 'afterA'];
const BOSSES = ['chrono', 'gearknight', 'void', 'mirror'];
const SCENARIOS = ['immediate', 'immediateHold80', 'wait100', 'wait200', 'wait500', 'wait1000', 'rapid', 'reentry'];
const CHUNK_RE = { chrono: /\/BossBattle-/, gearknight: /\/GearKnightBattle-/, void: /\/VoidBattle-/, mirror: /\/MirrorBattle-/ };

const med = (a) => {
  const s = [...a].filter((x) => typeof x === 'number' && Number.isFinite(x)).sort((x, y) => x - y);
  if (!s.length) return null;
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};

function bossChunksInWindow(res, from, to) {
  const out = { chrono: 0, gearknight: 0, void: 0, mirror: 0 };
  for (const r of res) {
    if (r.start < from - 5) continue;
    if (to != null && r.start > to) continue;
    for (const [id, re] of Object.entries(CHUNK_RE)) if (re.test(r.p)) out[id] += 1;
  }
  return out;
}

const summary = { generatedAt: new Date().toISOString(), env: 'mobile 390x844 dpr2 isMobile · CDP CPU 4x · 1.6Mbps/up93.75kbps/RTT150ms · headless Chromium', labels: {} };

for (const label of LABELS) {
  const dir = path.join(DATA, label);
  if (!fs.existsSync(dir)) continue;
  const table = {};
  for (const boss of BOSSES) {
    table[boss] = {};
    for (const scenario of SCENARIOS) {
      const file = path.join(dir, `${boss}.${scenario}.json`);
      if (!fs.existsSync(file)) continue;
      const j = JSON.parse(fs.readFileSync(file, 'utf8'));
      const ok = j.detail.filter((d) => !d.error);
      const rows = ok.map((d) => {
        const m = d.metrics;
        const snap = d.snap;
        let reqStartOffsetMs = null;
        let chunkDownloadMs = null;
        const bossRe = CHUNK_RE[boss];
        const chunksSinceCard = snap.res.filter((r) => r.start >= (m.cardClick ?? 0) - 5 && /\.js/.test(r.p));
        const own = chunksSinceCard.find((r) => bossRe.test(r.p));
        const ref = m.challengePointerDown ?? m.challengeClick;
        if (own && scenario !== 'reentry') {
          reqStartOffsetMs = ref != null ? own.start - ref : null;
          chunkDownloadMs = own.end - own.start;
        }
        // rapid: 연속 변경 구간(첫 카드 클릭 ~ ready) 보스 청크 요청 수
        let rapidWindowChunks = null;
        if (scenario === 'rapid') {
          const first = snap.cardClicks.length ? snap.cardClicks[0][1] : null;
          if (first != null) rapidWindowChunks = bossChunksInWindow(snap.res, first, null);
        }
        return {
          run: d.run,
          clickToReadyMs: m.clickToReadyMs,
          pointerDownToReadyMs: m.pointerDownToReadyMs,
          selectToReadyMs: m.selectToReadyMs,
          pwClickToReadyMs: m.pwClickToReadyMs,
          pointerToClickGapMs: m.pointerToClickGapMs,
          reqStartOffsetMs,
          chunkDownloadMs,
          bossChunksSinceCard: d.requests.bossChunksSinceCard,
          duplicatesSinceCard: d.requests.duplicatesSinceCard.length,
          bossChunksRunTotal: d.requests.bossChunksRunTotal,
          mp3BeforeChallengeClick: d.requests.mp3BeforeChallengeClick.length,
          mp3AfterChallengeClick: d.requests.mp3AfterChallengeClick.length,
          newJsTransferSinceCard: scenario === 'reentry' ? null : d.requests.newJsTransferSinceCard,
          rapidWindowChunks,
          consoleErrors: d.consoleErrors.length,
          pageErrors: d.pageErrors.length,
          dbWrites: d.dbWrites.length,
        };
      });
      const cfg = {
        runs: rows.length,
        medians: {
          clickToReadyMs: med(rows.map((r) => r.clickToReadyMs)),
          pointerDownToReadyMs: med(rows.map((r) => r.pointerDownToReadyMs)),
          selectToReadyMs: med(rows.map((r) => r.selectToReadyMs)),
          pwClickToReadyMs: med(rows.map((r) => r.pwClickToReadyMs)),
          pointerToClickGapMs: med(rows.map((r) => r.pointerToClickGapMs)),
          reqStartOffsetMs: med(rows.map((r) => r.reqStartOffsetMs)),
          chunkDownloadMs: med(rows.map((r) => r.chunkDownloadMs)),
          newJsTransferSinceCard: med(rows.map((r) => r.newJsTransferSinceCard)),
        },
        bossChunksSinceCardUnion: rows.reduce((acc, r) => {
          for (const k of BOSSES) acc[k] = Math.max(acc[k], r.bossChunksSinceCard[k] ?? 0);
          return acc;
        }, { chrono: 0, gearknight: 0, void: 0, mirror: 0 }),
        duplicatesMax: rows.reduce((s, r) => Math.max(s, r.duplicatesSinceCard), 0),
        mp3BeforeChallengeClickMax: rows.reduce((s, r) => Math.max(s, r.mp3BeforeChallengeClick), 0),
        rapidWindowChunksUnion: scenario === 'rapid' ? rows.reduce((acc, r) => {
          for (const k of BOSSES) acc[k] = Math.max(acc[k], r.rapidWindowChunks?.[k] ?? 0);
          return acc;
        }, { chrono: 0, gearknight: 0, void: 0, mirror: 0 }) : undefined,
        errors: {
          console: rows.reduce((s, r) => s + r.consoleErrors, 0),
          page: rows.reduce((s, r) => s + r.pageErrors, 0),
          dbWrites: rows.reduce((s, r) => s + r.dbWrites, 0),
        },
        rawRuns: rows,
      };
      table[boss][scenario] = cfg;
    }
  }
  summary.labels[label] = table;
}

fs.writeFileSync(path.join(DATA, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`);

// Markdown 표 생성
const lines = [];
lines.push('# CMD-20261224-014 계측 요약 (자동 생성: scripts/entryOpt014Summarize.mjs)');
lines.push('');
for (const label of LABELS) {
  if (!summary.labels[label]) continue;
  lines.push(`## ${label}`);
  lines.push('');
  lines.push('| 보스 | 시나리오 | n | click→ready | pointerdown→ready | 선택→ready | (참고)Playwright waitFor | pd→click 간격 | 요청시작 오프셋 | 청크 다운로드 | 신규 JS 전송 | 보스청크(선택후) | 중복 | mp3(선택~클릭) |');
  lines.push('|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|---:|---:|');
  for (const boss of BOSSES) {
    for (const scenario of SCENARIOS) {
      const c = summary.labels[label][boss]?.[scenario];
      if (!c) continue;
      const m = c.medians;
      const bc = c.bossChunksSinceCardUnion;
      const bcStr = Object.entries(bc).filter(([, v]) => v > 0).map(([k, v]) => `${k}:${v}`).join(' ') || '0';
      lines.push(`| ${boss} | ${scenario} | ${c.runs} | ${m.clickToReadyMs} | ${m.pointerDownToReadyMs} | ${m.selectToReadyMs ?? '—'} | ${m.pwClickToReadyMs} | ${m.pointerToClickGapMs} | ${m.reqStartOffsetMs ?? '—'} | ${m.chunkDownloadMs ?? '—'} | ${m.newJsTransferSinceCard ?? '—'} | ${bcStr} | ${c.duplicatesMax} | ${c.mp3BeforeChallengeClickMax} |`);
    }
  }
  lines.push('');
  lines.push(`- rapid 구간(첫 카드 클릭~ready) 보스 청크: ` + BOSSES.map((b) => {
    const c = summary.labels[label][b]?.rapid;
    return c ? `${b}=${JSON.stringify(c.rapidWindowChunksUnion)}` : null;
  }).filter(Boolean).join(' · '));
  lines.push('');
}
fs.writeFileSync(path.join(DATA, 'SUMMARY_TABLE.md'), `${lines.join('\n')}\n`);
console.log('wrote summary.json + SUMMARY_TABLE.md');
