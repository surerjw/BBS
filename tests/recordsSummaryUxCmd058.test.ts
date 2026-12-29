/**
 * CMD-20261225-058 — RC-01 타이틀 보스별 기록·업적 통합 조회 및 접근성 개선 영구 회귀 테스트.
 * 실행: npm run test:records-summary-cmd058
 *
 * 검증 계약
 *  A. RC-01 통합 카드 소스 계약 — 보스 순서(chrono→gearknight→void→mirror), 통합 정보(보스명·생존·도달·획득 업적),
 *     기존 데이터 출처(formatDuration·formatReach·bestEmptyRecordMessage·hiddenUnlocks) 재사용, 신규 조회·구독·저장 0.
 *  B. 업적 비노출·중복 제거 — 획득분만(보스별 filter), 이름은 획득 목록 1곳에서만(ACHIEVEMENT_META 미사용),
 *     히든 업적 총계(N/4) 보존, 기존 칩 목록 제거(통합 카드와 중복 표시 0).
 *  C. 접근성·가독성 — 시맨틱 목록(ul/li)·보스명 제목(h3), 기록·업적 영역 rem 글꼴(고정 11px/10px 제거), 상태 안내 유지.
 *  D. RC-03 저장 상태 계약 비회귀 — 정상 빈 기록/손상/읽기 전용/보관·대기 라벨, 서버 미설정+로컬 기록 불가 동시 문구.
 *  E. 런타임 데이터 — 업적 보스 매핑·순서, formatReach 크로노 구/신 기준, formatDuration, bestEmptyRecordMessage.
 *  F. 경계 — 저장 스키마·키·호출 경로 불변(신규 제출·업적 지급 0), "저장 완료" 문구 0, Glitch/Root 0.
 */
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

let passed = 0;
const failures: string[] = [];
function check(name: string, condition: boolean, detail?: unknown): void {
  if (condition) { passed += 1; return; }
  failures.push(`${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail)}`}`);
}
function equal(name: string, actual: unknown, expected: unknown): void {
  check(name, Object.is(actual, expected), { actual, expected });
}

class MemoryStorage implements Storage {
  data = new Map<string, string>();
  get length(): number { return this.data.size; }
  clear(): void { this.data.clear(); }
  getItem(key: string): string | null { return this.data.has(key) ? (this.data.get(key) as string) : null; }
  key(i: number): string | null { return Array.from(this.data.keys())[i] ?? null; }
  removeItem(key: string): void { this.data.delete(key); }
  setItem(key: string, value: string): void { this.data.set(key, value); }
}
function installStorage(storage: Storage): void {
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true, writable: true });
}

const T0 = '2026-12-29T00:00:00.000Z';
const ACH_NAMES = ['시간의 틈새', '완벽한 톱니바퀴', '사건의 지평선', '영원의 지배자'];
const ACH_KEY = 'clocktower.achievements.v1';

function achUnlock(id: string, bossId: string, difficulty: string) {
  return {
    id, bossId, difficulty, unlockedAt: T0, firstUnlockedAt: T0,
    metric: { key: 'rotorInsideMs', value: 10500, threshold: 10000 },
    run: { survivalMs: 600000, cycle: 12, stage: 4, outcome: 'victory' }, schemaVersion: 1,
  };
}

async function main(): Promise<void> {
  const read = (path: string): string => readFileSync(join(process.cwd(), path), 'utf8');
  const title = read('src/components/TitleScreen.tsx');
  const records = read('src/lib/records.ts');
  const best = read('src/lib/bestRecords.ts');
  const achievements = read('src/lib/achievements.ts');

  // ── A. RC-01 통합 카드 소스 계약 ─────────────────────────────────────────────
  {
    check('A1 타이틀: 통합 기록 섹션 제목 "나의 전투 기록 · 무한모드"', title.includes('나의 전투 기록 · 무한모드'));
    check('A2 타이틀: 최고 생존 기록 카드 보스 순서 chrono→gearknight→void→mirror 통일',
      title.includes("(['chrono', 'gearknight', 'void', 'mirror'] as BossId[]).map((id) => {") && !title.includes("(['gearknight', 'chrono', 'void', 'mirror'] as BossId[]).map"));
    check('A3 타이틀: 통합 카드가 기존 블록 안에서 보스명·생존·도달·업적을 함께 표시',
      title.includes('const best = bestFor(id);') && title.includes('const unlocks = hiddenUnlocks.filter((unlock) => unlock.bossId === id);')
      && title.includes('{BOSSES[id].name}</h3>') && title.includes('{formatDuration(best.survivalMs)} · {formatReach(id, best.cycle, best.stage, best.reachVersion)}')
      && title.includes("{unlocks.length > 0 && ("));
    check('A4 타이틀: 업적 줄 라벨 "획득 업적" + 획득분만(보스별 filter 후 map)',
      title.includes('획득 업적 · {unlocks.map((unlock) => achievementName(unlock.id)).join(\' · \')}'));
    check('A5 타이틀: 빈 기록은 bestEmptyMessage 재사용(2곳 — 보스 선택·통합 카드)',
      title.includes('{bestEmptyMessage}') && (title.match(/bestEmptyMessage\}/g) ?? []).length === 2
      && title.includes('setBestEmptyMessage(bestEmptyRecordMessage(file))'));
    check('A6 타이틀: 저장 상태 안내(bestNotice·bestSaveHint·StorageLimitNotice) 유지',
      title.includes('{bestNotice && <p') && title.includes('{bestSaveHint && <p') && title.includes('<StorageLimitNotice className="mt-2" />'));
    check('A7 타이틀: 이미 구독 중인 데이터 재사용 — 신규 조회·구독 증가 0',
      (title.match(/\bsubscribeBestRecords\(/g) ?? []).length === 1 && (title.match(/\bsubscribeAchievements\(/g) ?? []).length === 1
      && (title.match(/getBestRecord\(/g) ?? []).length === 4 && title.includes('setHiddenUnlocks(unlockedAchievements())'));
    check('A8 타이틀: 기록·업적 저장 호출 0(조회·표시 전용)',
      !/submitRun\(|grantAchievement\(|saveRecord\(/.test(title) && !/localStorage\s*[.[]/.test(title) && !title.includes('window.localStorage'));
    check('A9 타이틀: localStorage 키 문자열·신규 저장 키 0', !title.includes('clocktower.') && !title.includes('BEST_RECORDS_KEY'));
    check('A10 타이틀: formatDuration·formatReach·bestSaveStateLabel·achievementName 함수만 사용(직접 시간/도달 문자열 조립 0)',
      !/Math\.floor\([^)]*\/\s*60000/.test(title) && title.includes('formatDuration(best.survivalMs)') && title.includes('bestSaveStateLabel(file)'));
  }

  // ── B. 업적 비노출·중복 제거 계약 ────────────────────────────────────────────
  {
    check('B1 타이틀: ACHIEVEMENT_META 등 미획득 업적 메타 접근 0', !title.includes('ACHIEVEMENT_META') && !title.includes('AchievementMeta'));
    check('B2 타이틀: achievementName 은 획득 목록 1곳에서만 사용', (title.match(/achievementName\(/g) ?? []).length === 1);
    check('B3 타이틀: 기존 히든 업적 칩 목록(hiddenUnlocks.map) 제거 — 통합 카드와 중복 표시 0',
      !/hiddenUnlocks\.map\(/.test(title) && !title.includes('· {BOSSES[unlock.bossId].name}'));
    check('B4 타이틀: 기존 획득 총계 "히든 업적 {hiddenUnlocks.length}/4" 보존',
      title.includes('히든 업적 {hiddenUnlocks.length}/4') && (title.match(/히든 업적 \{hiddenUnlocks/g) ?? []).length === 1);
    check('B5 타이틀: 업적 상태·손상 안내는 획득 수와 무관하게 표시(조건식 보존)',
      /\(hiddenUnlocks\.length > 0 \|\| achNotice \|\| achSaveHint \|\| achSaveLimitHint\) && \(/.test(title));
    check('B6 타이틀: achNotice·achSaveHint·achSaveLimitHint 렌더 경로 보존',
      title.includes('{achNotice && <p') && /\{achSaveHint && <p[^>]*>\{achSaveHint\}<\/p>\}/.test(title) && /\{achSaveLimitHint && <p[^>]*>\{achSaveLimitHint\}<\/p>\}/.test(title));
    check('B7 타이틀: 업적 줄은 unlocks.length > 0 일 때만 렌더(획득 0종이면 업적 관련 DOM·텍스트 0)',
      /\{unlocks\.length > 0 && \(/.test(title) && title.includes('setHiddenUnlocks(unlockedAchievements())'));
    check('B8 타이틀: "무한모드 기록 없음" 하드코딩 0·"저장 완료/저장되었습니다" 성공 문구 0',
      !title.includes('무한모드 기록 없음') && !/저장 완료|저장되었습니다/.test(title));
    check('B9 타이틀: 미획득 업적 ID·이름 리터럴 하드코딩 0',
      !title.includes('gear.rotorPerfect') && !title.includes('void.eventHorizon') && !title.includes('chrono.hp1RampageClear') && !title.includes('chrono.cycle12.cleared')
      && !ACH_NAMES.some((n) => title.includes(n)));
    check('B10 achievements.ts: 이름은 획득 후에만 사용하는 계약 유지(ACHIEVEMENT_META 주석·unlockedAchievements 보유분만)',
      achievements.includes('획득 전에는 화면에 노출하지 않는다') && achievements.includes('return ACHIEVEMENT_ORDER') && achievements.includes('.filter((entry): entry is AchievementUnlock => Boolean(entry))'));
  }

  // ── C. 접근성·가독성 ─────────────────────────────────────────────────────────
  {
    check('C1 타이틀: 통합 카드 시맨틱 목록(ul)과 카드 항목(li)·보스명 제목(h3)',
      title.includes('<ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">') && title.includes('<li key={id} className="rounded-lg border border-cyan-500/20 bg-slate-900/70 px-3 py-2">')
      && title.includes('<h3 className="text-xs font-bold text-cyan-200">{BOSSES[id].name}</h3>'));
    check('C2 타이틀: 통합 카드 값 줄은 문단(p)으로 라벨-값 순서(스크린리더가 보스명→기록→업적으로 읽음)',
      /<h3[^>]*>\{BOSSES\[id\]\.name\}<\/h3>\s*\{best \? \(\s*<p/.test(title));
    const recordsAreaStart = title.indexOf('보이드 개인 기록 · 이 기기');
    const recordsAreaEnd = title.indexOf('<div className="text-[11px] text-slate-500 leading-relaxed">', recordsAreaStart);
    const recordsArea = title.slice(recordsAreaStart, recordsAreaEnd);
    check('C3 타이틀: 기록·업적 관련 영역에 고정 px 글꼴(text-[11px]/text-[10px]) 0', recordsAreaStart > 0 && recordsAreaEnd > recordsAreaStart
      && !/text-\[(11|10)px\]/.test(recordsArea));
    check('C4 타이틀: 기록·업적 관련 영역은 rem 기반 글꼴(text-[0.6875rem]·text-[0.625rem]) 사용',
      (recordsArea.match(/text-\[0\.6875rem\]/g) ?? []).length === 7 && (recordsArea.match(/text-\[0\.625rem\]/g) ?? []).length === 1);
    check('C5 타이틀: 고정 11px 잔존은 기록·업적 밖 영역만(전체 20→13, 일괄 수정 금지)',
      (title.match(/text-\[11px\]/g) ?? []).length === 13 && (title.match(/text-\[10px\]/g) ?? []).length === 4);
    check('C6 타이틀: 기록 영역 접근성 — 새 애니메이션·자동 스크롤 추가 없음(scrollIntoView/scroll-behavior/smooth 0)',
      !title.includes('scrollIntoView') && !title.includes('scroll-behavior') && !title.includes('smooth') && !title.includes('scrollTo({'));
    check('C7 타이틀: 전투 시작·연습 버튼·난이도 버튼 등 기존 포커스 요소/문구 불변',
      title.includes('보스전 도전') && title.includes('패턴 연습') && title.includes('min-h-[44px]'));
    check('C8 타이틀: 통합 카드에 포커스 요소(button/a/tabIndex) 추가 0 — 포커스 트랩·탭 순서 변경 없음',
      !/tabIndex|tabindex/.test(title) && !/<a\s/.test(title) && (title.match(/<button/g) ?? []).length === 18);
  }

  // ── D. RC-03 저장 상태 계약 비회귀 ───────────────────────────────────────────
  {
    check('D1 타이틀: readStatus 기반 recordsUnreadable 상태 사용(한글 notice 문자열 판별 0)',
      title.includes('const [recordsUnreadable, setRecordsUnreadable] = useState(false);') && title.includes("setRecordsUnreadable(file.readStatus !== 'ok');")
      && !/notice[^\n]*\.includes\(/.test(title));
    check('D2 타이틀: 서버 미설정 + 로컬 기록 불가 동시 — 로컬 확인 가능 문장을 쓰지 않는 전용 문구로 분기',
      title.includes('recordsUnreadable && loadMessage === SERVER_RECORDS_UNAVAILABLE_MESSAGE ? SERVER_RECORDS_UNAVAILABLE_LOCAL_BLOCKED_MESSAGE : loadMessage'));
    check('D3 records.ts: 세 사용자 문구 계약 유지',
      records.includes("SERVER_RECORDS_UNAVAILABLE_MESSAGE = '이 배포 환경에서는 서버 전투 기록을 이용할 수 없습니다. 이 기기의 기록은 계속 확인할 수 있습니다.';")
      && records.includes("SERVER_RECORDS_UNAVAILABLE_LOCAL_BLOCKED_MESSAGE = '이 배포 환경에서는 서버 전투 기록을 이용할 수 없습니다.';")
      && records.includes("SERVER_RECORDS_TRANSIENT_MESSAGE = '서버 전투 기록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.';"));
    check('D4 records.ts: 로컬 불가 문구는 "이 기기의 기록은 계속 확인할 수 있습니다" 를 포함하지 않는다',
      !/SERVER_RECORDS_UNAVAILABLE_LOCAL_BLOCKED_MESSAGE = '[^']*계속 확인할 수 있습니다/.test(records));
    check('D5 records.ts: env-less 표식 오류·판별 함수 유지', records.includes('export class ServerRecordsUnavailableError extends Error') && records.includes('export function isServerRecordsUnavailable(error: unknown): boolean'));
    check('D6 타이틀: F-07 서버 오류 분기·콘솔 최소 기록 유지',
      title.includes('setLoadMessage(isServerRecordsUnavailable(error) ? SERVER_RECORDS_UNAVAILABLE_MESSAGE : SERVER_RECORDS_TRANSIENT_MESSAGE)')
      && title.includes("console.warn(`[clocktower] 서버 전투 기록 조회 실패") && !title.includes('오류 상세') && !title.includes('environment variables'));
    check('D7 bestRecords.ts: readStatus 비영속 표시 필드·bestEmptyRecordMessage 계약 유지(읽기 전용 빈 기록 문구는 CMD-059 P4 승인 계약)',
      best.includes("export type BestRecordsReadStatus = 'ok' | 'corrupt' | 'unavailable';") && best.includes("if (file.readOnly) return BEST_READONLY_EMPTY_RECORD_MESSAGE;")
      && best.includes("export const BEST_READONLY_EMPTY_RECORD_MESSAGE = '이 버전에서 확인 가능한 기록이 없습니다.';")
      && best.includes("return file.readStatus === 'corrupt' || file.readStatus === 'unavailable' ? BEST_UNREADABLE_RECORD_MESSAGE : BEST_EMPTY_RECORD_MESSAGE;"));
    check('D8 bestRecords.ts: 저장 키·락·스키마 버전 불변',
      best.includes("export const BEST_RECORDS_KEY = 'clocktower.records.best.v1';") && best.includes('export const BEST_SCHEMA_VERSION = 1;') && best.includes("export const BEST_RECORDS_LOCK_NAME = 'clocktower.records.best.v1';"));
  }

  // ── E. 런타임 데이터(업적 보스 매핑·도달 표기·시간 표기) ─────────────────────
  {
    execFileSync(join(process.cwd(), 'node_modules', '.bin', 'esbuild'), [
      'src/lib/achievements.ts', '--bundle', '--platform=node', '--format=esm', '--outfile=.tmp-test/cmd058Ach.mjs', '--log-level=error',
    ], { cwd: process.cwd(), stdio: 'pipe' });
    execFileSync(join(process.cwd(), 'node_modules', '.bin', 'esbuild'), [
      'src/game/modes.ts', '--bundle', '--platform=node', '--format=esm', '--outfile=.tmp-test/cmd058Modes.mjs', '--log-level=error',
    ], { cwd: process.cwd(), stdio: 'pipe' });
    const achUrl = pathToFileURL(join(process.cwd(), '.tmp-test/cmd058Ach.mjs')).href;
    const modesUrl = pathToFileURL(join(process.cwd(), '.tmp-test/cmd058Modes.mjs')).href;

    // 전체 업적 보유 시 보스별 매핑 — 실제 보유분 누락 없음
    installStorage(new MemoryStorage());
    (globalThis.localStorage as Storage).setItem(ACH_KEY, JSON.stringify({
      schemaVersion: 1, updatedAt: T0,
      unlocks: [
        achUnlock('gear.rotorPerfect', 'gearknight', 'impossible'),
        achUnlock('void.eventHorizon', 'void', 'hard'),
        achUnlock('chrono.hp1RampageClear', 'chrono', 'impossible'),
        achUnlock('chrono.cycle12.cleared', 'chrono', 'impossible'),
      ],
    }));
    const ach = await import(`${achUrl}?case=all`);
    const all = ach.unlockedAchievements() as { id: string; bossId: string }[];
    equal('E1 전체 업적 4종 모두 반환(누락 0)', all.length, 4);
    const byBoss = (bossId: string) => all.filter((u) => u.bossId === bossId);
    equal('E2 크로노 보스 업적 2종', byBoss('chrono').length, 2);
    equal('E3 기어 나이트 보스 업적 1종', byBoss('gearknight').length, 1);
    equal('E4 보이드 보스 업적 1종', byBoss('void').length, 1);
    equal('E5 미러 보스 업적 0종(보유 업적 없음 → 칩 생략)', byBoss('mirror').length, 0);
    check('E6 보스별 업적 이름은 실제 획득분만(시간의 틈새·영원의 지배자)',
      byBoss('chrono').map((u) => ach.achievementName(u.id)).join(' · ') === '시간의 틈새 · 영원의 지배자');

    // 0종이면 업적 이름 비노출
    installStorage(new MemoryStorage());
    const ach0 = await import(`${achUrl}?case=zero`);
    equal('E7 업적 0종: unlockedAchievements 빈 배열(보스별 이름 0)', (ach0.unlockedAchievements() as unknown[]).length, 0);

    // 부분 보유(1종) — 획득분만
    (globalThis.localStorage as Storage).setItem(ACH_KEY, JSON.stringify({
      schemaVersion: 1, updatedAt: T0, unlocks: [achUnlock('gear.rotorPerfect', 'gearknight', 'impossible')],
    }));
    // 같은 모듈 인스턴스는 캐시가 있으므로 새 인스턴스로 읽는다
    const ach1 = await import(`${achUrl}?case=one`);
    const one = ach1.unlockedAchievements() as { id: string; bossId: string }[];
    check('E8 일부 업적 1종: 기어 나이트만 1종·다른 보스 0',
      one.length === 1 && one[0].bossId === 'gearknight' && one[0].id === 'gear.rotorPerfect');

    const modes = await import(`${modesUrl}?case=1`);
    equal('E9 formatReach 크로노 구 기준(v1, cycle 3) 유지', modes.formatReach('chrono', 3, 4, 1), '3사이클 4단계 · 구 기준');
    equal('E10 formatReach 크로노 v1 cycle 1', modes.formatReach('chrono', 1, 2, 1), '1사이클 2단계');
    equal('E11 formatReach 크로노 신 기준(v2)', modes.formatReach('chrono', 5, 3, 2), '5사이클 3단계');
    equal('E12 formatReach 기어 나이트', modes.formatReach('gearknight', 6, 4, 2), '6사이클 4단계');
    equal('E13 formatReach 보이드', modes.formatReach('void', 11, 4, 2), '11사이클 4단계');
    equal('E14 formatReach 미러', modes.formatReach('mirror', 7, 2, 2), '7사이클 2단계');
    equal('E15 formatDuration 184000ms = 3:04', modes.formatDuration(184000), '3:04');
    equal('E16 formatDuration 41000ms = 41초', modes.formatDuration(41000), '41초');
  }

  // ── F. 경계 — Glitch/Root·버전 문구 불변 ────────────────────────────────────
  {
    check('F1 타이틀: Glitch/Root 문자열 0', !/glitch|root/i.test(title));
    // CMD-20261225-060 릴리스 편집 승인 계약: Beta 6.5.0 → Beta 6.5.1 (PATCH).
    check('F2 타이틀: 버전 표기 Beta 6.5.1 릴리스(CMD-060 버전 편집)', title.includes('Beta 6.5.1') && !title.includes('Beta 6.5.0'));
    check('F3 타이틀: 업적 섹션 아이콘 Cog·Clock 등 기존 import 유지', title.includes('Cog') && title.includes('Clock'));
  }
}

try {
  await main();
} catch (error) {
  failures.push(`예외: ${String((error as Error)?.stack ?? error).slice(0, 500)}`);
}

if (failures.length > 0) {
  console.error(`✗ recordsSummaryUxCmd058 ${failures.length}건 실패 / ${passed}건 통과`);
  for (const failure of failures.slice(0, 40)) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log(`✓ recordsSummaryUxCmd058 테스트 ${passed}건 모두 통과`);
