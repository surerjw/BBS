import type { BossId, Difficulty } from '../game/types';
import type { RunMode } from '../game/modes';
import { isLegacySyncAllowed, lockEnvironment } from './storageLockEnvironment';

/**
 * 최고 기록 저장소 (S3, G1-01 설계 4장).
 *
 * 1차는 localStorage만 쓴다. 로그인(N3) 이후 서버로 그대로 올릴 수 있도록
 * `synced` / `syncId` / `schemaVersion`을 지금부터 넣어 둔다.
 * `clock_tower_records`(전투 기록, Supabase)와는 완전히 분리된 저장소다.
 */

export const BEST_RECORDS_KEY = 'clocktower.records.best.v1';
export const BEST_RECORDS_BACKUP_KEY = 'clocktower.records.best.v1.backup';
export const BEST_SCHEMA_VERSION = 1;
/**
 * 저장 항목 상한(48). 정책은 변경하지 않는다(CMD-20261223-005).
 * 라이브 main 로스터 4보스(크로노·기어 나이트·보이드·미러) × 3모드(일반·불가능·무한) × 4난이도 = 48조합이 정확히 상한이다.
 * (통합 후보 C의 글리치 확장은 이 독립 릴리스 후보 범위 밖이며, 라이브 main의 isKnownBossId는 4보스만 허용한다.)
 */
const MAX_RECORDS = 48;

/**
 * 기록 저장 직렬화용 Web Locks 이름.
 * 같은 오리진의 모든 탭이 같은 이름의 배타 락 안에서 읽기→최신값 재파싱→병합→쓰기를 수행한다.
 * 저장 키(`BEST_RECORDS_KEY`)·포맷과는 별개이며 저장 데이터에는 아무 흔적도 남기지 않는다.
 */
export const BEST_RECORDS_LOCK_NAME = 'clocktower.records.best.v1';
/**
 * 잠금 대기 상한(ms). 락 안에서는 localStorage 읽기·병합·쓰기(수 ms)만 하므로 짧게 잡는다.
 * 상한을 넘기면 요청을 취소(AbortSignal)하고 **잠금 없이 쓰지 않는다**. pendingOps를 메모리에 유지한 채
 * 아래 제한적 backoff로 다시 요청하거나, 다음 load/submit/storage/focus/visible 이벤트에서 재시도한다.
 */
export const BEST_RECORDS_LOCK_TIMEOUT_MS = 1000;
/**
 * 락 획득 실패(타임아웃·거부·상태 불명확) 후 자동 재요청 간격(ms).
 * 한 번에 1건만 in-flight로 유지하고, 이 배열 길이만큼(총 5회) 실패하면 자동 재시도를 멈춘다(무한 busy retry 금지).
 * 이후에는 자연 이벤트(loadBestRecords·submitRun·markSynced·storage·focus·visibility)로만 다시 깨운다.
 */
export const BEST_RECORDS_RETRY_DELAYS_MS = [100, 200, 400, 800, 1600] as const;
/** 자동 재시도를 모두 소진한 뒤 loadBestRecords 호출로 다시 깨울 때의 최소 간격(ms) — 렌더/조회로 인한 연속 재요청 방지. */
export const BEST_RECORDS_NATURAL_RETRY_COOLDOWN_MS = 1500;

export type BestMetric = 'survival' | 'clearTime';
export type BestRecordMode = 'normal' | 'impossible' | 'endless';
/** 저장 대기 사유: 'lock' = 락 대기·타임아웃·거부·상태 불명확, 'storage' = 용량 초과·저장소 접근 실패 */
export type BestRecordsPendingReason = 'lock' | 'storage';
/**
 * 읽기 결과 상태(화면 표시용 · 저장 스키마 아님).
 * - 'ok' = 정상 조회(기록 없음 포함) · 'corrupt' = 손상 원문·해석 실패 · 'unavailable' = 저장소를 읽을 수 없음
 * 화면은 이 값으로 정상 빈 기록과 읽기 실패를 구분한다(백업 안내 한글 문구로 판별하지 않는다 — CMD-20261225-057 P2).
 */
export type BestRecordsReadStatus = 'ok' | 'corrupt' | 'unavailable';

export interface BestEntry {
  key: string;
  bossId: BossId;
  mode: BestRecordMode;
  difficulty: Difficulty;
  metric: BestMetric;
  survivalMs: number;
  survivalSeconds: number;
  cycle: number;
  stage: 1 | 2 | 3 | 4;
  /** 도달 표기 규칙. 1(또는 없음) = 크로노 구 `반복 N` 기준, 2 = 사이클/단계 기준 */
  reachVersion: 1 | 2;
  hpLeft: number;
  outcome: 'victory' | 'defeat';
  achievedAt: string;
  updatedAt: string;
  schemaVersion: number;
  synced: boolean;
  syncId: string;
  syncedAt: string | null;
}

export interface BestRecordsFile {
  schemaVersion: number;
  updatedAt: string;
  records: BestEntry[];
  /** 상위 schemaVersion을 만나면 쓰지 않고 읽기 전용으로 둔다. */
  readOnly: boolean;
  /** 'local' = localStorage를 쓸 수 있는 상태(커밋 대기 중이면 pendingSave 참고), 'memory' = 이 탭 메모리에만 보관 */
  storage: 'local' | 'memory';
  /** 아직 영구 저장소에 커밋되지 않은 로컬 변경(pendingOps)이 남아 있으면 true. 화면에는 '저장 대기/이 탭에만 보관'으로 구분한다. */
  pendingSave: boolean;
  /** 저장 대기 사유. pendingSave가 false면 null */
  pendingReason: BestRecordsPendingReason | null;
  /** 화면에 한 줄로 보여 줄 안내(손상 복구 등). 없으면 null */
  notice: string | null;
  /** 읽기 결과 상태(표시용) — 정상 빈 기록과 읽기 실패를 구분한다. 저장 데이터에는 포함되지 않는다. */
  readStatus: BestRecordsReadStatus;
}

/** 전투 결과 화면에서 낙관적 제출 결과와 확정/타 탭 기록을 구분하기 위한 값. */
export interface BestRecordOutcome {
  key: string;
  /** 이번 판이 새 최고로 제출됐을 때의 syncId(낙관 후보 식별자). 새 최고가 아니면 null. */
  submittedSyncId: string | null;
  best: BestEntry | null;
  isNewBest: boolean;
  pendingSave: boolean;
  storage: 'local' | 'memory';
  /** 상위 스키마 등으로 읽기 전용 — 결과 화면에 '새 기록을 저장하지 않는다' 안내를 표시한다. */
  readOnly: boolean;
  /**
   * 제출 직전 해당 탭이 확인한 동일 키 최고 기록 스냅숏(CMD-20261225-059 P1).
   * 제출 뒤 상태 변화(다른 탭 커밋·확정 기록)가 생겨도 이 스냅숏을 최신 최고 기록으로 덮어쓰지 않는다.
   */
  previousBest: BestEntry | null;
  /** 이번 판에서 실제 비교에 사용한 정규화된 결과. 유효하지 않은 제출이나 읽기 전용이면 null. */
  thisRun: BestEntry | null;
  /** 제출 직전 조회가 정상('ok')이었고 읽기 전용이 아니었는지 — 최초 기록과 '이전 최고를 확인할 수 없는 상태'를 구분한다. */
  previousReadable: boolean;
}

export interface RunResult {
  bossId: BossId;
  mode: RunMode;
  difficulty: Difficulty;
  outcome: 'victory' | 'defeat';
  /** 게임 시간(프레임 누적) 기준, 정수 ms */
  survivalMs: number;
  hpLeft: number;
  cycle: number;
  stage: 1 | 2 | 3 | 4;
  /** 크로노 무한모드 사이클 구조(CMD-008)로 저장된 기록은 2. 없으면 1 */
  reachVersion?: 1 | 2;
  achievedAt?: string;
}

export interface SubmitResult {
  file: BestRecordsFile;
  best: BestEntry | null;
  isNewBest: boolean;
  /** 제출 직전 해당 탭이 확인한 동일 키 최고 기록 스냅숏(없으면 null). */
  previousBest: BestEntry | null;
  /** 이번 판에서 실제 비교에 사용한 정규화된 결과(유효하지 않은 제출·읽기 전용이면 null). */
  thisRun: BestEntry | null;
  /**
   * CMD-20261225-060 P0-A — 제출 **이전** 파일 상태(readStatus 'ok' && !readOnly)로 확정한 스냅숏.
   * 제출 과정의 손상 복구·저장 성공·reconcile(제출 후 정상화)로 바꾸지 않는다.
   * 유효하지 않은 제출·읽기 전용은 항상 false.
   */
  previousReadable: boolean;
}

const DIFFICULTIES: Difficulty[] = ['easy', 'normal', 'hard', 'impossible'];
const MODES: BestRecordMode[] = ['normal', 'impossible', 'endless'];

/** 이 버전이 기록을 저장·복원할 수 있는 보스인지(모르는 id는 저장하지 않고 복원 시 제외). */
function isKnownBossId(value: unknown): value is BossId {
  return value === 'chrono' || value === 'gearknight' || value === 'void' || value === 'mirror';
}

let memoryFile: BestRecordsFile | null = null;
let warned = false;

/**
 * Web Locks 를 쓸 수 있는 환경에서, 아직 저장소에 반영되지 않은 로컬 변경(제출·동기화 표시)의 큐.
 * 각 항목은 자기 완결적 변경(더 좋은 기록 후보 1건 또는 syncId별 동기화 표시)이라
 * 잠금 안에서 최신 저장소 파일에 다시 적용해도 안전하다(멱등).
 */
type PendingEntryOp = { id: number; type: 'entry'; entry: BestEntry };
type PendingSyncOp = { id: number; type: 'markSynced'; marks: { syncId: string; syncedAt: string }[] };
type PendingOp = PendingEntryOp | PendingSyncOp;
type CommitStatus = 'written' | 'memory' | 'skip' | 'error';

let pendingOps: PendingOp[] = [];
let opSeq = 0;
let draining = false;
let pendingReason: BestRecordsPendingReason | null = null;
let retryAttempts = 0;
let retryExhausted = false;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let lastDrainEndedAt = 0;
let notifying = false;
let lastNotifiedSnapshot = '';
const localListeners = new Set<(file: BestRecordsFile) => void>();
let naturalTriggersInstalled = false;

function warnOnce(message: string): void {
  if (warned) return;
  warned = true;
  // 저장 실패를 조용히 넘기지 않는다(개발 콘솔 1회 경고).
  console.warn(`[bestRecords] ${message}`);
}

function pendingFields(): { pendingSave: boolean; pendingReason: BestRecordsPendingReason | null } {
  if (pendingOps.length === 0) return { pendingSave: false, pendingReason: null };
  return { pendingSave: true, pendingReason: pendingReason ?? 'lock' };
}

/** 화면에 보여 줄 저장 상태 한 줄. 커밋 전에 '저장 완료'로 표시하지 않도록 이 함수만 쓴다. */
export function bestSaveStateLabel(file: { storage: 'local' | 'memory'; pendingSave: boolean; readOnly?: boolean }): string | null {
  if (file.readOnly) return null;
  if (file.storage === 'memory') return '이 탭에만 보관 중';
  if (file.pendingSave) return '저장 대기 중';
  return null;
}

/** 정상적으로 조회했지만 무한모드 기록이 없을 때의 표시. */
export const BEST_EMPTY_RECORD_MESSAGE = '아직 무한모드 기록이 없습니다.';
/** 기록을 읽지 못했을 때의 표시 — 손상·저장소 접근 불가를 '기록 없음'으로 오인하지 않게 한다. */
export const BEST_UNREADABLE_RECORD_MESSAGE = '기록을 확인할 수 없습니다.';
/** 결과 화면 읽기 전용 안내 — 새 기록을 저장하지 않는다는 사실만 알린다('저장 완료' 문구 아님). */
export const BEST_RECORD_READ_ONLY_MESSAGE = '기록 읽기 전용 — 새 기록을 저장하지 않습니다';
/**
 * 읽기 전용(상위 스키마) 상태에서 해당 보스의 기록이 확인되지 않을 때의 표시(CMD-20261225-059 P4).
 * 상위 스키마에는 이 버전이 이해하지 못하는 데이터가 있을 수 있으므로 '기록 없음'으로 단정하지 않는다.
 */
export const BEST_READONLY_EMPTY_RECORD_MESSAGE = '이 버전에서 확인 가능한 기록이 없습니다.';

/** 무한모드 기록이 없을 때 카드에 보여 줄 문구를 읽기 상태로 결정한다(손상 원문·저장소 접근 불가 ≠ 기록 없음 · 읽기 전용 ≠ 기록 없음). */
export function bestEmptyRecordMessage(file: { readStatus?: BestRecordsReadStatus; readOnly?: boolean }): string {
  if (file.readOnly) return BEST_READONLY_EMPTY_RECORD_MESSAGE;
  return file.readStatus === 'corrupt' || file.readStatus === 'unavailable' ? BEST_UNREADABLE_RECORD_MESSAGE : BEST_EMPTY_RECORD_MESSAGE;
}

function unrefTimer(timer: ReturnType<typeof setTimeout> | null): void {
  if (timer === null) return;
  const maybe = timer as unknown as { unref?: () => void };
  if (typeof maybe.unref === 'function') maybe.unref();
}

function emptyFile(storage: 'local' | 'memory' = 'local', notice: string | null = null, readStatus: BestRecordsReadStatus = 'ok'): BestRecordsFile {
  return {
    schemaVersion: BEST_SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
    records: [],
    readOnly: false,
    storage,
    pendingSave: false,
    pendingReason: null,
    notice,
    readStatus,
  };
}

function getStorage(): Storage | null {
  try {
    const scoped = globalThis as unknown as { localStorage?: Storage };
    const storage = scoped.localStorage;
    if (!storage) return null;
    // 사생활 모드 등에서 접근 자체가 던지는 경우를 여기서 잡는다.
    const probe = '__clocktower_probe__';
    storage.setItem(probe, '1');
    storage.removeItem(probe);
    return storage;
  } catch {
    return null;
  }
}

export function bestKey(bossId: BossId, mode: BestRecordMode, difficulty: Difficulty, metric: BestMetric = 'survival'): string {
  return `${bossId}:${mode}:${difficulty}:${metric}`;
}

function clampStage(value: unknown): 1 | 2 | 3 | 4 {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n) || n <= 1) return 1;
  if (n === 2) return 2;
  if (n === 3) return 3;
  return 4;
}

function isEntryLike(value: unknown): value is BestEntry {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.bossId === 'string' &&
    isKnownBossId(entry.bossId) &&
    typeof entry.mode === 'string' &&
    MODES.includes(entry.mode as BestRecordMode) &&
    typeof entry.difficulty === 'string' &&
    DIFFICULTIES.includes(entry.difficulty as Difficulty) &&
    typeof entry.survivalMs === 'number' &&
    Number.isFinite(entry.survivalMs) &&
    entry.survivalMs >= 0
  );
}

function normalizeEntry(value: BestEntry): BestEntry {
  const survivalMs = Math.max(0, Math.round(value.survivalMs));
  // 원문에 achievedAt이 없으면 파싱 시각으로 채우지만, 구버전용 안정 syncId에는 원문 값만 쓴다(파싱마다 달라지지 않게).
  const rawAchievedAt = typeof value.achievedAt === 'string' ? value.achievedAt : '';
  const achievedAt = rawAchievedAt || new Date().toISOString();
  const key = bestKey(value.bossId, value.mode, value.difficulty, value.metric === 'clearTime' ? 'clearTime' : 'survival');
  const outcome = value.outcome === 'victory' ? 'victory' : 'defeat';
  const cycle = Math.max(1, Math.round(Number(value.cycle) || 1));
  const stage = clampStage(value.stage);
  return {
    // 키는 항목의 보스·모드·난이도·지표에서 항상 다시 계산한다(손상·위조 키로 다른 기록을 덮지 않는다).
    key,
    bossId: value.bossId,
    mode: value.mode,
    difficulty: value.difficulty,
    metric: value.metric === 'clearTime' ? 'clearTime' : 'survival',
    survivalMs,
    survivalSeconds: Math.floor(survivalMs / 1000),
    cycle,
    stage,
    reachVersion: value.reachVersion === 2 ? 2 : 1,
    hpLeft: Math.min(5, Math.max(0, Math.round(Number(value.hpLeft) || 0))),
    outcome,
    achievedAt,
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : achievedAt,
    schemaVersion: typeof value.schemaVersion === 'number' ? value.schemaVersion : BEST_SCHEMA_VERSION,
    synced: value.synced === true,
    // syncId가 없는 구버전 항목은 파싱할 때마다 새 난수 ID를 만들면 대기 중 ACK(syncId)가 재파싱 후 빗나간다.
    // 원문의 안정적인 필드에서 결정론적으로 만든 ID를 쓴다(첫 성공 저장 때 그 값 그대로 파일에 기록된다).
    syncId: typeof value.syncId === 'string' && value.syncId.length > 0
      ? value.syncId
      : `legacy-${key}-${survivalMs}-${cycle}-${stage}-${outcome}-${rawAchievedAt}`,
    syncedAt: typeof value.syncedAt === 'string' ? value.syncedAt : null,
  };
}

function newSyncId(): string {
  const cryptoRef = (globalThis as unknown as { crypto?: Crypto }).crypto;
  if (cryptoRef && typeof cryptoRef.randomUUID === 'function') return cryptoRef.randomUUID();
  const random = () => Math.floor(Math.random() * 0x10000).toString(16).padStart(4, '0');
  return `${random()}${random()}-${random()}-${random()}-${random()}-${random()}${random()}${random()}`;
}

/** 원본 백업 결과. 안내문과 저장 차단 여부를 이 값으로 분기한다. */
type RecordsBackupStatus = 'saved' | 'present' | 'kept-existing' | 'failed';
/**
 * 읽기 경로 백업의 뷰 상태(CMD-20261225-026 P0 — 업적 저장소와 동일한 보호).
 * - `pending`: Web Locks 지원 환경에서 락 안 백업 작업이 진행 중(아직 백업 확보 전 — 성공 안내 금지).
 * - `lock-failed`: 락 거부·타임아웃·상태 불명확으로 백업을 확보하지 못함(무락 쓰기 0).
 * - `none`: 락 안에서 최신 원문을 다시 확인했더니 백업이 필요 없음(원문이 정상으로 바뀜).
 */
type RecordsReadBackupStatus = RecordsBackupStatus | 'pending' | 'lock-failed' | 'none';

interface ParsedRecordsFile {
  file: BestRecordsFile;
  /** 유효하지 않아 제외한 기록 수(읽기 전용 상위 스키마는 0). */
  dropped: number;
}

/**
 * `existing` 이 `current` 안에 정보 손실 없이 포함되는지 깊이 비교한다(CMD-20261225-025 P4 보수화).
 * - 객체: existing 의 모든 키가 current 에 있고 재귀적으로 포함되어야 한다(current 에 추가 필드가 있는 것은 허용).
 * - 배열: 길이가 같고 같은 위치의 원소가 포함되어야 한다.
 * - 원시값: Object.is 로 같아야 한다(수치가 더 좋다는 사실만으로 과거 정보가 보존됐다고 보지 않는다).
 */
function deepContains(existing: unknown, current: unknown): boolean {
  if (Object.is(existing, current)) return true;
  if (typeof existing !== 'object' || existing === null || typeof current !== 'object' || current === null) return false;
  if (Array.isArray(existing) || Array.isArray(current)) {
    if (!Array.isArray(existing) || !Array.isArray(current)) return false;
    if (existing.length !== current.length) return false;
    return existing.every((item, index) => deepContains(item, current[index]));
  }
  const ex = existing as Record<string, unknown>;
  const cur = current as Record<string, unknown>;
  for (const key of Object.keys(ex)) {
    if (!(key in cur)) return false;
    if (!deepContains(ex[key], cur[key])) return false;
  }
  return true;
}

/**
 * 기존 `.backup` 을 현재 원본으로 교체해도 잃는 정보가 없는지 — **보수적 가치 판정**(CMD-20261225-025 P4).
 * - 최고 기록 수치가 더 좋아졌다는 이유만으로 과거 백업의 정보가 보존됐다고 판단하지 않는다.
 * - 파싱 불가(손상 원문)·형식 불명·최상위 메타데이터 차이(updatedAt 제외)·미지 항목·
 *   동일 키의 다른 내용·인식 항목의 미지원 추가 필드·원문 전용 추가 정보가 하나라도 다르면
 *   **가치 있는 백업으로 유지**한다(교체 거부).
 * - 교체(true)는 이전 항목 전부가 현재 원본에 **내용 그대로**(또는 더 많은 필드와 함께) 일대일로 존재할 때만 허용한다.
 */
function isBackupSubsumedByCurrent(existingRaw: string, currentRaw: string): boolean {
  if (existingRaw === currentRaw) return true;
  let existing: unknown;
  let current: unknown;
  try {
    existing = JSON.parse(existingRaw);
    current = JSON.parse(currentRaw);
  } catch {
    return false;
  }
  if (!existing || typeof existing !== 'object' || Array.isArray(existing)) return false;
  if (!current || typeof current !== 'object' || Array.isArray(current)) return false;
  const ex = existing as Record<string, unknown>;
  const cur = current as Record<string, unknown>;
  // 스키마 버전이 없거나 다르면(미지원 스키마 포함) 정보 보존을 단정할 수 없다.
  if (typeof ex.schemaVersion !== 'number' || ex.schemaVersion !== cur.schemaVersion) return false;
  const exRecords = ex.records;
  const curRecords = cur.records;
  if (!Array.isArray(exRecords) || !Array.isArray(curRecords)) return false;
  // 최상위 메타데이터: updatedAt 은 저장할 때마다 갱신되는 값이라 제외하고, 나머지는 모두 보존돼야 한다.
  for (const key of Object.keys(ex)) {
    if (key === 'updatedAt' || key === 'records') continue;
    if (!(key in cur)) return false;
    if (!deepContains(ex[key], cur[key])) return false;
  }
  // 이전 항목마다 현재 원본의 **서로 다른** 항목 하나가 그 정보를 그대로 포함해야 한다(중복 항목 소실도 교체 거부).
  const used = new Set<number>();
  for (const rawEntry of exRecords) {
    let matched = false;
    for (let index = 0; index < curRecords.length; index += 1) {
      if (used.has(index)) continue;
      if (deepContains(rawEntry, curRecords[index])) {
        used.add(index);
        matched = true;
        break;
      }
    }
    if (!matched) return false;
  }
  return true;
}

/**
 * 원문(필터링·재직렬화 전 그대로)을 `.backup` 키에 보존한다.
 * - 기존 백업이 있으면 무조건 덮어쓰지 않는다: 가치 있는 이전 백업은 유지하고 `kept-existing`.
 * - 같은 원본이 이미 백업되어 있으면 다시 쓰지 않는다(`present`).
 * - 백업 쓰기 실패는 `failed`로 돌려준다(호출자가 성공 안내·덮어쓰기를 막는다).
 */
function ensureRecordsBackup(storage: Storage, raw: string): RecordsBackupStatus {
  try {
    const existing = storage.getItem(BEST_RECORDS_BACKUP_KEY);
    if (existing === raw) return 'present';
    if (existing !== null && existing !== '' && !isBackupSubsumedByCurrent(existing, raw)) return 'kept-existing';
    storage.setItem(BEST_RECORDS_BACKUP_KEY, raw);
    return 'saved';
  } catch {
    return 'failed';
  }
}

function recordsDroppedNotice(dropped: number, status: RecordsReadBackupStatus): string {
  if (status === 'saved' || status === 'present') return `알 수 없는 기록 ${dropped}건을 제외했습니다(원본은 백업에 보관).`;
  if (status === 'kept-existing') return `알 수 없는 기록 ${dropped}건을 제외했습니다. 이전 백업이 보존되어 원본은 백업에 보관하지 못했습니다.`;
  if (status === 'pending') return `알 수 없는 기록 ${dropped}건을 제외했습니다. 원본 백업을 확인 중입니다.`;
  if (status === 'lock-failed') return `알 수 없는 기록 ${dropped}건을 제외했습니다. 원본 백업을 확인하지 못했습니다(저장 잠금 대기 실패).`;
  return `알 수 없는 기록 ${dropped}건을 제외했습니다. 원본 백업에 실패했습니다.`;
}

function recordsCorruptNotice(status: RecordsReadBackupStatus): string {
  if (status === 'saved' || status === 'present') return '기록을 읽지 못했습니다. 원본은 백업에 보관했습니다.';
  if (status === 'kept-existing') return '기록을 읽지 못했습니다. 이전 백업이 보존되어 원본은 백업에 보관하지 못했습니다.';
  if (status === 'pending') return '기록을 읽지 못했습니다. 원본 백업을 확인 중입니다.';
  if (status === 'lock-failed') return '기록을 읽지 못했습니다. 원본 백업을 확인하지 못했습니다(저장 잠금 대기 실패).';
  return '기록을 읽지 못했습니다. 원본 백업에도 실패했습니다.';
}

function backupSecured(status: RecordsReadBackupStatus): boolean {
  return status === 'saved' || status === 'present';
}

// ── 읽기 경로 백업 보호(CMD-20261225-026 P0) ────────────────────────────────
// `loadBestRecords()` 의 동기 반환 API는 유지하되, 읽기 과정의 백업 쓰기는 Web Locks 를 쓸 수 있는
// 환경에서 **기록 전용 배타 락 안에서만** 수행한다(업적 저장소와 대칭).
// - 락 안에서 최신 원문과 기존 백업을 다시 확인한 뒤 안전한 경우에만 백업을 쓴다(오래된 판정으로 덮지 않음).
// - 백업 확보 전에는 성공 안내를 내지 않는다(`pending` → 완료 후 정확한 안내로 갱신).
// - 반복 조회로 백업 요청이 누적되지 않는다(원문별 1회 요청·in-flight 1개·락 요청 폭주 0).
// - 이미 락을 보유한 저장 함수(commitBatchInner)는 같은 락을 다시 요청하지 않고 동기 ensureRecordsBackup 만 쓴다.
let readBackupResultRaw: string | null = null;
let readBackupResultStatus: RecordsReadBackupStatus | null = null;
let readBackupTarget: string | null = null;
let readBackupInFlight = false;

type BackupLockAttempt =
  | { kind: 'done'; status: RecordsBackupStatus | 'none-needed'; latestRaw: string | null }
  | { kind: 'timeout' }
  | { kind: 'rejected' };

/** 락 안에서 최신 원문을 다시 읽어 백업이 필요한지 재확인하고, 필요할 때만 안전하게 백업한다. */
function performLockedReadBackup(): { status: RecordsBackupStatus | 'none-needed'; latestRaw: string | null } {
  const storage = getStorage();
  if (!storage) return { status: 'failed', latestRaw: null };
  let latestRaw: string | null = null;
  try {
    latestRaw = storage.getItem(BEST_RECORDS_KEY);
  } catch {
    return { status: 'failed', latestRaw: null };
  }
  if (latestRaw === null || latestRaw === '') return { status: 'none-needed', latestRaw };
  const parsedResult = parseFile(latestRaw);
  if (!parsedResult) return { status: ensureRecordsBackup(storage, latestRaw), latestRaw };
  if (!parsedResult.file.readOnly && parsedResult.dropped > 0) return { status: ensureRecordsBackup(storage, latestRaw), latestRaw };
  return { status: 'none-needed', latestRaw };
}

/**
 * 읽기 경로 백업 작업용 배타 락 요청(대기 상한 AbortSignal·fail-closed).
 * 락을 얻지 못하면(타임아웃·거부·동기 예외) 어떤 경우에도 잠금 없이 백업을 쓰지 않는다.
 */
function requestBackupLock(locks: LockManager): Promise<BackupLockAttempt> {
  return new Promise<BackupLockAttempt>((resolve) => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let granted = false;
    let done = false;
    let outcome: { status: RecordsBackupStatus | 'none-needed'; latestRaw: string | null } = { status: 'failed', latestRaw: null };

    const settle = (result: BackupLockAttempt): void => {
      if (done) return;
      done = true;
      if (timer !== null) { clearTimeout(timer); timer = null; }
      resolve(result);
    };

    const onGranted = (): undefined => {
      granted = true;
      if (timer !== null) { clearTimeout(timer); timer = null; }
      try {
        outcome = performLockedReadBackup();
      } catch {
        warnOnce('기록 백업 확인 중 예기치 않은 오류가 발생했습니다.');
        outcome = { status: 'failed', latestRaw: null };
      }
      if (done) {
        // 이미 타임아웃으로 반환한 뒤의 늦은 grant: 락 안 백업은 유효하다(무락 쓰기 아님). 갱신만 반영한다.
        applyReadBackupOutcome(outcome);
        scheduleNotify();
      }
      return undefined;
    };

    if (controller) {
      timer = setTimeout(() => {
        timer = null;
        if (!granted) controller.abort();
      }, BEST_RECORDS_LOCK_TIMEOUT_MS);
      unrefTimer(timer);
    }
    const options: LockOptions = controller ? { mode: 'exclusive', signal: controller.signal } : { mode: 'exclusive' };
    let promise: Promise<unknown>;
    try {
      promise = locks.request(BEST_RECORDS_LOCK_NAME, options, () => onGranted()) as Promise<unknown>;
    } catch (error) {
      settle(isAbortLike(error) ? { kind: 'timeout' } : { kind: 'rejected' });
      return;
    }
    Promise.resolve(promise).then(
      () => {
        if (granted) settle({ kind: 'done', ...outcome });
        else settle({ kind: 'rejected' });
      },
      (error) => {
        if (granted) settle({ kind: 'done', ...outcome });
        else settle(isAbortLike(error) ? { kind: 'timeout' } : { kind: 'rejected' });
      },
    );
  });
}

function applyReadBackupOutcome(outcome: { status: RecordsBackupStatus | 'none-needed'; latestRaw: string | null }): void {
  const latestRaw = outcome.latestRaw;
  if (latestRaw === null || latestRaw === '') {
    readBackupResultRaw = latestRaw ?? '';
    readBackupResultStatus = 'none';
  } else if (outcome.status === 'none-needed') {
    readBackupResultRaw = latestRaw;
    readBackupResultStatus = 'none';
  } else {
    readBackupResultRaw = latestRaw;
    readBackupResultStatus = outcome.status;
  }
  if (readBackupTarget === readBackupResultRaw) readBackupTarget = null;
}

function setReadBackupLockFailed(raw: string): void {
  readBackupResultRaw = raw;
  readBackupResultStatus = 'lock-failed';
  if (readBackupTarget === raw) readBackupTarget = null;
}

/** 읽기 경로에서 백업이 필요할 때 호출한다. Web Locks 지원 환경에서는 락 안 비동기 작업을 예약하고 뷰 상태를 돌려준다. */
function handleReadBackup(storage: Storage, raw: string): RecordsReadBackupStatus {
  if (isLegacySyncAllowed()) return ensureRecordsBackup(storage, raw);
  if (readBackupResultRaw === raw && readBackupResultStatus !== null && readBackupResultStatus !== 'none') {
    return readBackupResultStatus;
  }
  if (lockEnvironment().kind !== 'available') {
    // API 상태 불명확: 락 없이 쓰지 않는다.
    if (readBackupResultRaw !== raw) setReadBackupLockFailed(raw);
    return 'lock-failed';
  }
  if (readBackupResultRaw !== raw || readBackupResultStatus !== 'pending') {
    readBackupResultRaw = raw;
    readBackupResultStatus = 'pending';
  }
  readBackupTarget = raw;
  void drainReadBackup();
  return 'pending';
}

/** 예약된 읽기 경로 백업 작업을 한 번에 하나씩(락 안에서) 처리한다. */
async function drainReadBackup(): Promise<void> {
  if (readBackupInFlight) return;
  readBackupInFlight = true;
  try {
    while (readBackupTarget !== null) {
      const target = readBackupTarget;
      readBackupTarget = null;
      const env = lockEnvironment();
      if (env.kind !== 'available') {
        setReadBackupLockFailed(target);
        break;
      }
      const attempt = await requestBackupLock(env.locks);
      if (attempt.kind === 'done') {
        applyReadBackupOutcome(attempt);
      } else {
        setReadBackupLockFailed(target);
        break;
      }
    }
  } catch {
    if (readBackupResultRaw !== null && readBackupResultStatus === 'pending') setReadBackupLockFailed(readBackupResultRaw);
  } finally {
    readBackupInFlight = false;
    notifyLocal(true);
  }
}

function parseFile(raw: string): ParsedRecordsFile | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const envelope = parsed as Record<string, unknown>;
  const schemaVersion = typeof envelope.schemaVersion === 'number' ? envelope.schemaVersion : null;
  if (schemaVersion === null || !Array.isArray(envelope.records)) return null;

  const rawRecords = envelope.records as unknown[];
  const valid = rawRecords.filter(isEntryLike).map((entry) => normalizeEntry(entry as BestEntry));
  const dropped = rawRecords.length - valid.length;
  const updatedAt = typeof envelope.updatedAt === 'string' ? envelope.updatedAt : new Date().toISOString();
  const readOnly = schemaVersion > BEST_SCHEMA_VERSION;

  return {
    file: {
      schemaVersion,
      updatedAt,
      records: valid,
      readOnly,
      storage: 'local',
      pendingSave: false,
      pendingReason: null,
      // 미지 항목 안내는 호출자가 원본 백업 결과를 확인한 뒤 정확한 문구로 채운다.
      notice: readOnly ? '더 새로운 버전에서 저장된 기록입니다. 이 버전에서는 읽기만 합니다.' : null,
      readStatus: 'ok',
    },
    dropped: readOnly ? 0 : dropped,
  };
}

function loadBestRecordsBase(): BestRecordsFile {
  const storage = getStorage();
  if (!storage) {
    if (!memoryFile) memoryFile = emptyFile('memory', null, 'unavailable');
    return memoryFile;
  }
  let raw: string | null = null;
  try {
    raw = storage.getItem(BEST_RECORDS_KEY);
  } catch {
    warnOnce('localStorage를 읽지 못해 이번 세션 동안만 기록을 유지합니다.');
    if (!memoryFile) memoryFile = emptyFile('memory', null, 'unavailable');
    return memoryFile;
  }
  if (raw === null || raw === '') {
    // 용량 초과 등으로 방금 메모리에만 보관한 기록이 있거나 아직 커밋 대기 중인 변경이 있으면,
    // 저장 키가 비었다는 이유로 메모리 뷰를 지우지 않는다(pendingOps가 있으면 loadBestRecords가 다시 적용한다).
    if (memoryFile && (memoryFile.storage === 'memory' || pendingOps.length > 0)) return memoryFile;
    memoryFile = emptyFile('local');
    return memoryFile;
  }
  const parsedResult = parseFile(raw);
  if (!parsedResult) {
    // 손상: 덮어쓰기 전에 원문을 백업한다. 백업 실패를 "보관했습니다"로 표시하지 않는다.
    // (Web Locks 지원 환경에서는 락 안 비동기 작업이 최신 원문을 재확인한 뒤 백업한다.)
    const status = handleReadBackup(storage, raw);
    if (status === 'failed') warnOnce('손상된 기록의 백업을 쓰지 못했습니다.');
    memoryFile = emptyFile('local', recordsCorruptNotice(status), 'corrupt');
    return memoryFile;
  }
  const parsed = parsedResult.file;
  if (parsed.readOnly) {
    memoryFile = parsed;
    return parsed;
  }
  if (parsedResult.dropped > 0) {
    // 정상 JSON이어도 미지 항목을 제외했다면 필터링 전 원문을 백업에 보존한다.
    const status = handleReadBackup(storage, raw);
    if (status === 'failed') warnOnce('알 수 없는 기록이 포함된 원본의 백업을 쓰지 못했습니다.');
    parsed.notice = recordsDroppedNotice(parsedResult.dropped, status);
  }
  // 같은 세션에서 quota 등으로 메모리에만 보관한 기록이 있으면, 영구 기록과 키별로 합쳐 더 좋은 쪽을 남긴다.
  // 단 Web Locks 를 쓸 수 있는 환경에서는 미확정 변경을 pendingOps로 병합하므로 여기서 잠금 밖 동기 persist를 하지 않는다.
  if (memoryFile && memoryFile.storage === 'memory') {
    // Web Locks 를 쓸 수 있거나 상태 불명확인 환경에서는 미확정 변경을 pendingOps 로 병합하므로
    // 여기서 잠금 밖 동기 persist(BEST_RECORDS_KEY 쓰기)를 하지 않는다. 미지원 환경만 기존 동기 병합을 유지한다.
    if (!isLegacySyncAllowed() || pendingOps.length > 0) return parsed;
    const map = new Map(parsed.records.map((entry) => [entry.key, entry]));
    let hasMemoryOnly = false;
    for (const entry of memoryFile.records) {
      const current = map.get(entry.key);
      if (!current) {
        map.set(entry.key, entry);
        hasMemoryOnly = true;
      } else if (isBetter(entry, current)) {
        map.set(entry.key, entry);
        hasMemoryOnly = true;
      }
    }
    if (hasMemoryOnly) {
      const merged: BestRecordsFile = {
        ...parsed,
        records: capRecords(Array.from(map.values())),
        storage: 'memory',
        notice: memoryFile.notice ?? parsed.notice,
      };
      // 저장이 다시 가능해졌으면 이 시점에 영구 반영을 시도한다(성공하면 storage local로 복귀).
      return persist(merged);
    }
  }
  memoryFile = parsed;
  return parsed;
}

function computeView(allowNaturalRetry: boolean): BestRecordsFile {
  const base = loadBestRecordsBase();
  if (base.readOnly) {
    if (allowNaturalRetry && pendingOps.length > 0) requestNaturalRetry(false);
    return base;
  }
  if (pendingOps.length === 0) return base;
  const { file: view } = applyOpsToFile(base, pendingOps);
  const stillMemory = base.storage === 'memory' || memoryFile?.storage === 'memory';
  const result: BestRecordsFile = {
    ...view,
    storage: stillMemory ? 'memory' : view.storage,
    notice: view.notice ?? base.notice,
    ...pendingFields(),
  };
  memoryFile = result;
  // 보류된 변경이 있으면 이 기회에 재요청한다(단, 자동 backoff 예정이 있으면 그 복제를 따른다).
  if (allowNaturalRetry) requestNaturalRetry(false);
  return result;
}

export function loadBestRecords(): BestRecordsFile {
  return computeView(true);
}

/** 미지원 환경(동기 폴백) 전용으로만 호출한다. Web Locks 지원/불명확 환경에서는 호출 금지. */
function persist(file: BestRecordsFile): BestRecordsFile {
  const next: BestRecordsFile = { ...file, storage: 'local', pendingSave: false, pendingReason: null };
  if (file.readOnly) return next;
  const storage = getStorage();
  if (!storage) {
    warnOnce('localStorage를 쓸 수 없어 이번 세션 동안만 기록을 유지합니다.');
    memoryFile = { ...next, storage: 'memory' };
    return memoryFile;
  }
  // 원본에 미지 항목이 있거나 손상돼 있고 아직 백업을 확보하지 못했으면 조용히 덮어쓰지 않는다.
  let rawNow: string | null = null;
  try {
    rawNow = storage.getItem(BEST_RECORDS_KEY);
  } catch {
    warnOnce('localStorage를 읽지 못해 이번 세션 동안만 기록을 유지합니다.');
    memoryFile = { ...next, storage: 'memory' };
    return memoryFile;
  }
  if (rawNow !== null && rawNow !== '') {
    const parsedNow = parseFile(rawNow);
    if (!parsedNow) {
      const status = ensureRecordsBackup(storage, rawNow);
      if (!backupSecured(status)) {
        warnOnce('손상된 기록의 백업을 확보할 때까지 새 저장을 보류합니다.');
        memoryFile = { ...next, storage: 'memory', notice: recordsCorruptNotice(status) };
        return memoryFile;
      }
    } else if (!parsedNow.file.readOnly && parsedNow.dropped > 0) {
      const status = ensureRecordsBackup(storage, rawNow);
      if (!backupSecured(status)) {
        warnOnce('알 수 없는 기록이 포함된 원본의 백업을 확보할 때까지 새 저장을 보류합니다.');
        memoryFile = { ...next, storage: 'memory', notice: recordsDroppedNotice(parsedNow.dropped, status) };
        return memoryFile;
      }
    }
  }
  try {
    storage.setItem(BEST_RECORDS_KEY, JSON.stringify({
      schemaVersion: file.schemaVersion,
      updatedAt: file.updatedAt,
      records: file.records,
    }));
    memoryFile = next;
    return next;
  } catch {
    warnOnce('기록을 저장하지 못했습니다(용량 초과 또는 사생활 모드).');
    memoryFile = { ...next, storage: 'memory' };
    return memoryFile;
  }
}

// ── Web Locks 기반 직렬화(읽기→최신값 재파싱→병합→쓰기) ───────────────────────
// 환경 판별(`lockEnvironment`·`isLegacySyncAllowed`)은 CMD-20261225-028부터 `storageLockEnvironment.ts` 공용 모듈 하나를 쓴다.


/** 두 레코드 목록을 키별로 합친다. 같은 키는 더 좋은 기록을 남기고, 같은 기록의 동기화 표시는 OR로 보존한다. */
function mergeRecords(base: BestEntry[], incoming: BestEntry[]): BestEntry[] {
  const map = new Map(base.map((entry) => [entry.key, entry]));
  for (const entry of incoming) {
    const current = map.get(entry.key);
    if (!current || isBetter(entry, current)) {
      map.set(entry.key, entry);
    } else if (current.syncId === entry.syncId && entry.synced && !current.synced) {
      map.set(entry.key, { ...current, synced: true, syncedAt: entry.syncedAt ?? current.syncedAt });
    }
  }
  return capRecords(Array.from(map.values()));
}

/** 미반영 변경(제출 후보·동기화 표시)을 파일에 적용한다. 변경이 없으면 changed=false. */
function applyOpsToFile(file: BestRecordsFile, ops: PendingOp[]): { file: BestRecordsFile; changed: boolean } {
  const map = new Map(file.records.map((entry) => [entry.key, entry]));
  let updatedAt = file.updatedAt;
  let notice = file.notice;
  let changed = false;
  for (const op of ops) {
    if (op.type === 'entry') {
      const current = map.get(op.entry.key) ?? null;
      if (isBetter(op.entry, current)) {
        map.set(op.entry.key, op.entry);
        if (op.entry.updatedAt > updatedAt) updatedAt = op.entry.updatedAt;
        notice = null;
        changed = true;
      }
    } else {
      for (const [key, record] of Array.from(map.entries())) {
        const hit = op.marks.find((mark) => mark.syncId === record.syncId);
        if (hit && (!record.synced || record.syncedAt !== hit.syncedAt)) {
          map.set(key, { ...record, synced: true, syncedAt: hit.syncedAt });
          changed = true;
        }
      }
    }
  }
  return { file: { ...file, updatedAt, records: capRecords(Array.from(map.values())), notice }, changed };
}

/** 락 안에서 실행할 배치: 최신 저장소를 다시 읽어 파싱→병합→저장 포맷 그대로 쓰기. */
function commitBatch(batch: PendingOp[]): CommitStatus {
  try {
    return commitBatchInner(batch);
  } catch {
    // 예기치 않은 예외: 부분 쓰기 없이 실패를 돌려준다(호출자가 큐를 유지하고 재시도).
    warnOnce('기록 저장 중 예기치 않은 오류가 발생했습니다.');
    return 'error';
  }
}

function commitBatchInner(batch: PendingOp[]): CommitStatus {
  const storage = getStorage();
  const fallbackToMemory = (): CommitStatus => {
    const fallback = memoryFile ?? emptyFile('memory');
    const { file: view } = applyOpsToFile({ ...fallback, storage: 'memory' }, batch);
    memoryFile = { ...view, storage: 'memory' };
    return 'memory';
  };
  if (!storage) {
    warnOnce('localStorage를 쓸 수 없어 이번 세션 동안만 기록을 유지합니다.');
    return fallbackToMemory();
  }
  let raw: string | null = null;
  try {
    raw = storage.getItem(BEST_RECORDS_KEY);
  } catch {
    warnOnce('localStorage를 읽지 못해 이번 세션 동안만 기록을 유지합니다.');
    return fallbackToMemory();
  }
  let parsed: BestRecordsFile | null = null;
  if (raw !== null && raw !== '') {
    const parsedResult = parseFile(raw);
    if (!parsedResult) {
      // 손상: 덮어쓰기 전에 원문을 백업한다(loadBestRecords와 같은 규칙).
      const status = ensureRecordsBackup(storage, raw);
      if (status === 'failed') warnOnce('손상된 기록의 백업을 쓰지 못했습니다.');
      if (!backupSecured(status)) {
        // 백업을 확보하지 못한 채 손상 원문을 덮어쓰지 않는다(다음 재시도에서 다시 시도).
        memoryFile = { ...(memoryFile ?? emptyFile('memory')), storage: 'memory', notice: recordsCorruptNotice(status) };
        return 'memory';
      }
      parsed = emptyFile('local', recordsCorruptNotice(status));
    } else {
      parsed = parsedResult.file;
      if (!parsed.readOnly && parsedResult.dropped > 0) {
        // 정상 JSON이라도 미지 항목을 제외했으면 덮어쓰기 전에 필터링 전 원문을 백업한다.
        const status = ensureRecordsBackup(storage, raw);
        if (status === 'failed') warnOnce('알 수 없는 기록이 포함된 원본의 백업을 쓰지 못했습니다.');
        if (!backupSecured(status)) {
          // 백업을 확보하지 못한 채 미지 항목이 포함된 원본을 조용히 덮어쓰지 않는다.
          memoryFile = { ...parsed, storage: 'memory', notice: recordsDroppedNotice(parsedResult.dropped, status) };
          return 'memory';
        }
        parsed = { ...parsed, notice: recordsDroppedNotice(parsedResult.dropped, status) };
      }
    }
  }
  let base: BestRecordsFile;
  if (parsed) {
    base = parsed;
    // quota 등으로 메모리에만 있던 기록이 있으면 최신 영구 기록과 키별로 합친다.
    if (memoryFile && memoryFile.storage === 'memory' && memoryFile.records.length > 0) {
      base = { ...parsed, records: mergeRecords(parsed.records, memoryFile.records) };
    }
  } else {
    base = { ...(memoryFile ?? emptyFile('local')), storage: 'local' };
  }
  if (base.readOnly) {
    memoryFile = base;
    return 'skip';
  }
  const { file: merged } = applyOpsToFile(base, batch);
  const next: BestRecordsFile = { ...merged, storage: 'local' };
  try {
    storage.setItem(BEST_RECORDS_KEY, JSON.stringify({
      schemaVersion: next.schemaVersion,
      updatedAt: next.updatedAt,
      records: next.records,
    }));
    memoryFile = next;
    return 'written';
  } catch {
    warnOnce('기록을 저장하지 못했습니다(용량 초과 또는 사생활 모드).');
    memoryFile = { ...next, storage: 'memory' };
    return 'memory';
  }
}

function isAbortLike(error: unknown): boolean {
  if (!error) return false;
  const name = (error as { name?: unknown }).name;
  return name === 'AbortError' || name === 'TimeoutError';
}

type LockAttempt =
  | { kind: 'granted'; status: CommitStatus }
  | { kind: 'timeout' }
  | { kind: 'rejected' };

/**
 * 배타 락을 요청하고(대기 상한 AbortSignal) **락 안에서만** commitBatch를 실행한다.
 * 락을 얻지 못하면(타임아웃·거부·동기 예외) 어떤 경우에도 잠금 없이 쓰지 않고 실패를 돌려준다(fail-closed).
 * - 콜백은 동기 RMW만 한다(내부 await/DB/타이머 없음, 진입 시 타임아웃 타이머 해지).
 * - abort와 grant가 엇갈리는 경쟁에서도 이중 commit·큐 유실이 없도록, abort로 이미 반환한 뒤 늦게 grant된 콜백은
 *   락 안 커밋이 성공했을 때만 그 op id를 큐에서 제거한다(op 내용은 멱등).
 * - 콜백 예외는 commitBatch가 'error'로 바꿔 반환하므로 큐를 제거하지 않는다.
 */
function requestLockCommit(locks: LockManager, batch: PendingOp[]): Promise<LockAttempt> {
  return new Promise<LockAttempt>((resolve) => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let granted = false;
    let done = false;
    let status: CommitStatus = 'error';

    const settle = (outcome: LockAttempt): void => {
      if (done) return;
      done = true;
      if (timer !== null) { clearTimeout(timer); timer = null; }
      resolve(outcome);
    };

    const onGranted = (): CommitStatus => {
      granted = true;
      if (timer !== null) { clearTimeout(timer); timer = null; }
      try {
        status = commitBatch(batch);
      } catch {
        warnOnce('기록 저장 중 예기치 않은 오류가 발생했습니다.');
        status = 'error';
      }
      if (done) {
        // 이미 타임아웃으로 실패 반환한 뒤의 늦은 grant: 락 안 커밋은 유효하다(무락 쓰기 아님).
        if (status === 'written' || status === 'skip') {
          removePendingByIds(batch);
          if (pendingOps.length === 0) {
            pendingReason = null;
            resetRetryState();
          } else {
            pendingReason = pendingReason ?? 'lock';
          }
          decorateMemory();
          scheduleNotify();
        } else if (status === 'memory') {
          pendingReason = 'storage';
          scheduleNotify();
        }
      }
      return status;
    };

    if (controller) {
      timer = setTimeout(() => {
        timer = null;
        if (!granted) controller.abort();
      }, BEST_RECORDS_LOCK_TIMEOUT_MS);
      unrefTimer(timer);
    }
    const options: LockOptions = controller ? { mode: 'exclusive', signal: controller.signal } : { mode: 'exclusive' };
    let promise: Promise<unknown>;
    try {
      promise = locks.request(BEST_RECORDS_LOCK_NAME, options, () => onGranted()) as Promise<unknown>;
    } catch (error) {
      settle(isAbortLike(error) ? { kind: 'timeout' } : { kind: 'rejected' });
      return;
    }
    Promise.resolve(promise).then(
      () => {
        if (granted) settle({ kind: 'granted', status });
        else settle({ kind: 'rejected' });
      },
      (error) => {
        if (granted) settle({ kind: 'granted', status });
        else settle(isAbortLike(error) ? { kind: 'timeout' } : { kind: 'rejected' });
      },
    );
  });
}

function removePendingByIds(batch: PendingOp[]): void {
  if (batch.length === 0) return;
  const done = new Set(batch.map((op) => op.id));
  pendingOps = pendingOps.filter((op) => !done.has(op.id));
}

function resetRetryState(): void {
  retryAttempts = 0;
  retryExhausted = false;
  if (retryTimer !== null) { clearTimeout(retryTimer); retryTimer = null; }
}

/** memoryFile 캐시에 현재 저장 대기 상태를 반영한다(pendingOps가 남아 있으면 pending 표시). */
function decorateMemory(): void {
  if (!memoryFile) return;
  memoryFile = { ...memoryFile, ...pendingFields() };
}

/** 실패 후 제한적 backoff 재시도를 예약한다(1회 in-flight, 상한·소진 시 정지). */
function scheduleRetry(): void {
  if (pendingOps.length === 0 || draining) return;
  if (retryTimer !== null) return;
  if (retryExhausted) return;
  if (retryAttempts >= BEST_RECORDS_RETRY_DELAYS_MS.length) {
    // 자동 재시도 소진: 다음 자연 이벤트(load/submit/storage/focus/visible)까지 대기한다(무한 busy retry 금지).
    retryExhausted = true;
    return;
  }
  const delay = BEST_RECORDS_RETRY_DELAYS_MS[retryAttempts];
  retryAttempts += 1;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    kickDrain();
  }, delay);
  unrefTimer(retryTimer);
}

/** 즉시 drain을 시작한다(이미 진행 중이면 아무것도 하지 않는다 — 동시 1회 in-flight). */
function kickDrain(): void {
  if (draining || pendingOps.length === 0) return;
  if (retryTimer !== null) { clearTimeout(retryTimer); retryTimer = null; }
  void drainLoop();
}

/** submitRun·markSynced 같은 새 로컬 변경이 큐에 들어올 때: 재시도 예산을 초기화하고 지금 시도한다. */
function startDrainForWrite(): void {
  retryExhausted = false;
  retryAttempts = 0;
  if (retryTimer !== null) { clearTimeout(retryTimer); retryTimer = null; }
  kickDrain();
}

/**
 * 자연 이벤트(storage·focus·visibility·online 또는 loadBestRecords)에서 재시도한다.
 * - 이미 backoff 타이머가 예약돼 있으면 그 시각을 따른다(이벤트 폭주로 인한 연속 재요청 방지).
 * - 자동 재시도를 소진한 뒤에는, 실제 사용자 이벤트(force)만 즉시 깨우고
 *   loadBestRecords 호출은 쿨다운 간격을 둔다(렌더/조회로 인한 무한 재시도 방지).
 */
function requestNaturalRetry(force: boolean): void {
  if (pendingOps.length === 0 || draining || retryTimer !== null) return;
  if (!retryExhausted) {
    // 자동 재시도 예산은 남았는데 타이머가 없는 경우(드물다) — 지금 한 번 시도한다.
    kickDrain();
    return;
  }
  if (!force && Date.now() - lastDrainEndedAt < BEST_RECORDS_NATURAL_RETRY_COOLDOWN_MS) return;
  retryExhausted = false;
  retryAttempts = 0;
  kickDrain();
}

/**
 * 보류된 변경을 순서대로 락 안에서 커밋한다.
 * - navigator.locks 지원(또는 상태 불명확): 락을 얻었을 때만 쓴다. 타임아웃·거부·불명확 → 무락 쓰기 금지, pending 유지+backoff.
 * - 미지원(navigator.locks 없음)만: 기존 동기 RMW 폴백(best-effort, 동시 탭 경합 범위 밖).
 * - quota로 저장하지 못하면 메모리 기록을 유지한 채 큐를 남겨 재시도한다.
 * 어떤 경우에도 예외를 밖으로 던져 앱을 멈추지 않는다.
 */
async function drainLoop(): Promise<void> {
  draining = true;
  let blocked: 'lock' | 'storage' | null = null;
  try {
    while (pendingOps.length > 0) {
      const batch = pendingOps.slice();
      const env = lockEnvironment();
      if (env.kind === 'unsupported') {
        // 미지원 환경(구형 브라우저·Node): 기존 동기 read-merge-write 그대로.
        const status = commitBatch(batch);
        if (status === 'written' || status === 'skip') { removePendingByIds(batch); continue; }
        blocked = status === 'memory' ? 'storage' : 'storage';
        break;
      }
      if (env.kind === 'unclear') {
        // API 상태 불명확: 락 없이 영구 쓰기 금지.
        warnOnce('기록 저장 잠금 상태를 확인할 수 없어 저장을 보류합니다(다음에 다시 시도).');
        blocked = 'lock';
        break;
      }
      const attempt = await requestLockCommit(env.locks, batch);
      if (attempt.kind === 'granted') {
        if (attempt.status === 'written' || attempt.status === 'skip') { removePendingByIds(batch); continue; }
        if (attempt.status === 'memory') { blocked = 'storage'; break; }
        // 'error': 콜백 예외 — 큐 유지, 재시도.
        blocked = 'lock';
        break;
      }
      // timeout/rejected: 무락 영구 쓰기 금지. pending 유지.
      warnOnce(attempt.kind === 'timeout'
        ? '기록 저장 잠금 대기 시간이 초과되어 저장을 보류합니다(다음에 다시 시도).'
        : '기록 저장 잠금을 얻지 못해 저장을 보류합니다(다음에 다시 시도).');
      blocked = 'lock';
      break;
    }
  } catch {
    warnOnce('기록 저장 중 예기치 않은 오류가 발생했습니다.');
    if (pendingOps.length > 0) blocked = pendingReason ?? 'lock';
  } finally {
    draining = false;
    lastDrainEndedAt = Date.now();
    if (pendingOps.length > 0) {
      if (blocked !== null) pendingReason = blocked;
      decorateMemory();
      scheduleRetry();
    } else {
      pendingReason = null;
      resetRetryState();
      decorateMemory();
    }
    notifyLocal();
  }
}

function stateSnapshot(): string {
  const pf = pendingFields();
  const file = memoryFile;
  return [pf.pendingSave, pf.pendingReason, pendingOps.length, file?.storage ?? '', file?.updatedAt ?? '', file?.records.length ?? 0, file?.records.map((r) => `${r.key}:${r.survivalMs}:${r.synced ? 1 : 0}:${r.syncedAt ?? ''}`).join('|')].join('~');
}

/**
 * 이 탭의 구독자에게 최신 뷰를 알린다(기본 storage 이벤트는 다른 탭에만 발화하므로 성공한 로컬 쓰기도 이 경로로 알린다).
 * 같은 상태를 반복 알리지 않고(스냅샷 비교), 알림 중 리스너가 다시 조회해도 재진입하지 않는다(반복 이벤트 루프 0).
 */
function notifyLocal(force = false): void {
  if (localListeners.size === 0 || notifying) return;
  const snapshot = stateSnapshot();
  if (!force && snapshot === lastNotifiedSnapshot) return;
  lastNotifiedSnapshot = snapshot;
  notifying = true;
  try {
    // 보류 중인 변경이 없으면 백업 안내 등 최신 상태를 반영하기 위해 다시 계산한다(반복 조회 폭주 방지: handleReadBackup 는 원문별 1회만 요청).
    const view = pendingOps.length === 0 ? computeView(false) : (memoryFile ?? computeView(false));
    for (const listener of Array.from(localListeners)) {
      try {
        listener(view);
      } catch {
        // 리스너 예외가 저장 흐름을 막지 않는다.
      }
    }
  } finally {
    notifying = false;
  }
}

function scheduleNotify(): void {
  // 이미 알림 중이거나 콜백 바로 안에서 부른 경우를 대비해 마이크로태스크로 미룬다(락 보유 중 외부 작업 금지).
  queueMicrotask(() => {
    decorateMemory();
    notifyLocal();
  });
}

function installNaturalTriggers(): void {
  if (naturalTriggersInstalled) return;
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
  naturalTriggersInstalled = true;
  const wake = () => requestNaturalRetry(true);
  window.addEventListener('storage', (event: StorageEvent) => {
    if (event.key !== null && event.key !== BEST_RECORDS_KEY) return;
    // 다른 탭의 커밋을 이 탭 뷰에 반영한다.
    computeView(false);
    wake();
    notifyLocal(true);
  });
  window.addEventListener('focus', wake);
  window.addEventListener('pageshow', wake);
  window.addEventListener('online', wake);
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) wake();
    });
  }
}

installNaturalTriggers();

export function getBestRecord(
  bossId: BossId,
  mode: BestRecordMode,
  difficulty: Difficulty,
  metric: BestMetric = 'survival',
): BestEntry | null {
  const key = bestKey(bossId, mode, difficulty, metric);
  const file = memoryFile && memoryFile.storage === 'memory' ? memoryFile : loadBestRecords();
  return file.records.find((entry) => entry.key === key) ?? null;
}

/** 최고 기록 갱신 판정. survival은 길수록, clearTime은 짧을수록 좋다. */
export function isBetter(candidate: BestEntry, current?: BestEntry | null): boolean {
  if (!current) return true;
  if (candidate.metric !== 'clearTime') {
    if (candidate.survivalMs !== current.survivalMs) return candidate.survivalMs > current.survivalMs;
    if (candidate.cycle !== current.cycle) return candidate.cycle > current.cycle;
    if (candidate.stage !== current.stage) return candidate.stage > current.stage;
    return false; // 동률이면 기존 기록 유지(updatedAt 보존)
  }
  if (candidate.survivalMs !== current.survivalMs) return candidate.survivalMs < current.survivalMs;
  return candidate.hpLeft > current.hpLeft;
}

function capRecords(records: BestEntry[]): BestEntry[] {
  if (records.length <= MAX_RECORDS) return records;
  const sorted = [...records].sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
  const drop = sorted.slice(0, records.length - MAX_RECORDS).map((entry) => entry.key);
  return records.filter((entry) => !drop.includes(entry.key));
}

/**
 * 런 결과를 제출한다. 최고 기록일 때만 엔트리를 교체하고 새 `syncId`를 발급한다
 * (서버에 패배 런이 무한히 쌓이지 않도록).
 */
export function submitRun(result: RunResult): SubmitResult {
  const file = loadBestRecords();
  // CMD-20261225-060 P0-A: '이전 기록을 확인할 수 있었는가'는 제출 전 상태로만 확정한다.
  // (제출 과정에서 손상 원문이 복구되어 반환 파일이 정상이 되어도, 제출 이전에 확인한 것이 아니므로 불변)
  const preSubmitReadable = file.readStatus === 'ok' && !file.readOnly;
  const mode: BestRecordMode = result.mode === 'endless' ? 'endless' : result.mode === 'impossible' ? 'impossible' : result.mode === 'normal' ? 'normal' : (null as unknown as BestRecordMode);
  const valid = isKnownBossId(result.bossId)
    && mode !== null
    && DIFFICULTIES.includes(result.difficulty)
    && (result.outcome === 'victory' || result.outcome === 'defeat');
  // 잘못된 보스/모드/난이도/결과는 저장하지 않는다(기존 기록은 그대로). 비교에 쓸 수 있는 결과가 아니므로 thisRun=null(성장 비교 미표시).
  if (!valid) {
    const best = file.records.find((entry) => entry.bossId === result.bossId && entry.mode === result.mode && entry.difficulty === result.difficulty) ?? null;
    return { file, best, isNewBest: false, previousBest: null, thisRun: null, previousReadable: false };
  }
  const key = bestKey(result.bossId, mode, result.difficulty, 'survival');
  // 제출 직전 해당 탭이 확인한 동일 키 최고 기록 스냅숏(아래 isBetter 판정에 쓰는 값 그대로).
  const current = file.records.find((entry) => entry.key === key) ?? null;

  if (file.readOnly) return { file, best: current, isNewBest: false, previousBest: current, thisRun: null, previousReadable: false };

  const achievedAt = result.achievedAt ?? new Date().toISOString();
  const survivalMs = Number.isFinite(result.survivalMs) ? Math.max(0, Math.round(result.survivalMs)) : 0;
  const cycle = Number.isFinite(result.cycle) ? Math.max(1, Math.round(result.cycle)) : 1;
  const hpLeft = Number.isFinite(result.hpLeft) ? Math.min(5, Math.max(0, Math.round(result.hpLeft))) : 0;
  const candidate: BestEntry = {
    key,
    bossId: result.bossId,
    mode,
    difficulty: result.difficulty,
    metric: 'survival',
    survivalMs,
    survivalSeconds: Math.floor(survivalMs / 1000),
    cycle,
    stage: clampStage(result.stage),
    reachVersion: result.reachVersion === 2 ? 2 : 1,
    hpLeft,
    outcome: result.outcome,
    achievedAt,
    updatedAt: achievedAt,
    schemaVersion: BEST_SCHEMA_VERSION,
    synced: false,
    syncId: newSyncId(),
    syncedAt: null,
  };

  if (!isBetter(candidate, current)) {
    return { file, best: current, isNewBest: false, previousBest: current, thisRun: candidate, previousReadable: preSubmitReadable };
  }

  // Web Locks 지원(또는 상태 불명확) 환경: 변경을 큐에 넣어 락 안에서 최신 저장소에 병합·저장한다.
  // 지원 환경에서 락을 못 얻으면 잠금 없이 쓰지 않고 기다린다(fail-closed).
  // 반환값은 기다리지 않고 즉시 보여 줄 로컬 낙관 뷰다(최종 반영은 잠금 안 재병합 결과).
  if (!isLegacySyncAllowed()) {
    // 같은 키의 아직 커밋되지 않은 이전 후보는 더 좋은 새 후보로 대체한다(같은 키 op 1개 유지 — 큐 무한 증식 방지).
    pendingOps = pendingOps.filter((op) => !(op.type === 'entry' && op.entry.key === key));
    const op: PendingEntryOp = { id: ++opSeq, type: 'entry', entry: candidate };
    pendingOps.push(op);
    pendingReason = pendingReason ?? 'lock';
    const { file: optimistic } = applyOpsToFile(file, [op]);
    memoryFile = { ...optimistic, ...pendingFields() };
    startDrainForWrite();
    return { file: memoryFile, best: candidate, isNewBest: true, previousBest: current, thisRun: candidate, previousReadable: preSubmitReadable };
  }

  // 미지원 환경(구형 브라우저·Node 등): 기존 동기 read-merge-write 동작을 그대로 유지한다.
  const records = capRecords([...file.records.filter((entry) => entry.key !== key), candidate]);
  const next = persist({ ...file, updatedAt: candidate.updatedAt, records, notice: null });
  return { file: next, best: candidate, isNewBest: true, previousBest: current, thisRun: candidate, previousReadable: preSubmitReadable };
}

/** 서버 업로드 완료 표시(로그인 이후 N3에서 사용). */
export function markSynced(entries: { syncId: string; syncedAt: string }[]): BestRecordsFile {
  const file = loadBestRecords();
  if (file.readOnly) return file;
  if (!isLegacySyncAllowed()) {
    const marks = entries.map((entry) => ({ syncId: entry.syncId, syncedAt: entry.syncedAt }));
    // 완전히 같은 표시(같은 syncId·같은 시각)가 이미 대기 중이면 중복으로 쌓지 않는다.
    const alreadyPending = marks.length > 0 && marks.every((mark) => pendingOps.some((op) => op.type === 'markSynced'
      && op.marks.some((m) => m.syncId === mark.syncId && m.syncedAt === mark.syncedAt)));
    let optimistic = file;
    if (marks.length > 0 && !alreadyPending) {
      const op: PendingSyncOp = { id: ++opSeq, type: 'markSynced', marks };
      pendingOps.push(op);
      pendingReason = pendingReason ?? 'lock';
      optimistic = applyOpsToFile(file, [op]).file;
      memoryFile = { ...optimistic, ...pendingFields() };
      startDrainForWrite();
    }
    return memoryFile && pendingOps.length > 0 ? memoryFile : { ...optimistic, ...pendingFields() };
  }
  const byId = new Map(entries.map((entry) => [entry.syncId, entry.syncedAt]));
  const records = file.records.map((entry) => {
    const syncedAt = byId.get(entry.syncId);
    return syncedAt ? { ...entry, synced: true, syncedAt } : entry;
  });
  return persist({ ...file, records });
}

export function pendingSyncEntries(): BestEntry[] {
  return loadBestRecords().records.filter((entry) => !entry.synced);
}

/** 테스트·진단용: 현재 등록된 기록 구독자 수(구독 중복 등록 검증용). */
export function getBestRecordsSubscriberCount(): number {
  return localListeners.size;
}

/**
 * 다른 탭이 기록을 바꾸면(storage 이벤트)과 이 탭의 로컬 쓰기/상태 변경 시 구독자에게 알린다.
 * window storage 이벤트는 같은 탭 쓰기에는 발화하지 않으므로, 이 탭 커밋 성공도 notifyLocal로 전달된다.
 */
export function subscribeBestRecords(listener: (file: BestRecordsFile) => void): () => void {
  installNaturalTriggers();
  localListeners.add(listener);
  return () => {
    localListeners.delete(listener);
  };
}

/** 제출 결과를 화면 상태로 바꿀 때 쓴다(낙관 후보와 확정 기록을 구분). */
export function outcomeFromSubmit(result: SubmitResult, key: string): BestRecordOutcome {
  return {
    key: result.best?.key ?? key,
    submittedSyncId: result.isNewBest ? (result.best?.syncId ?? null) : null,
    best: result.best,
    isNewBest: result.isNewBest,
    pendingSave: result.file.pendingSave,
    storage: result.file.storage,
    readOnly: result.file.readOnly,
    previousBest: result.previousBest,
    thisRun: result.thisRun,
    // CMD-20261225-060 P0-A: submitRun 이 제출 전 상태로 확정한 스냅숏을 그대로 쓴다(제출 후 파일 상태로 재계산하지 않는다).
    previousReadable: result.previousReadable,
  };
}

/**
 * 최신 파일 뷰(낙관 뷰 포함)로 결과 화면을 다시 맞춘다.
 * - 락 대기 중 다른 탭의 더 좋은 기록이 커밋되면 이번 판 후보가 최고가 아니게 되어 isNewBest=false, best=최신 기록으로 수렴한다.
 * - 아직 커밋 전이면 pendingSave=true로 남고, 커밋이 끝나면 false가 된다.
 */
export function reconcileBestOutcome(outcome: BestRecordOutcome, file: BestRecordsFile): BestRecordOutcome {
  const best = file.records.find((entry) => entry.key === outcome.key) ?? null;
  const isNewBest = outcome.submittedSyncId !== null && best !== null && best.syncId === outcome.submittedSyncId;
  return {
    ...outcome,
    best,
    isNewBest,
    pendingSave: file.pendingSave,
    storage: file.storage,
    readOnly: file.readOnly,
  };
}
