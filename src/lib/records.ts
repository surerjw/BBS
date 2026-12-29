import { supabase } from './supabaseClient';
import type { BossId } from '../game/types';

/**
 * Void 기록의 DB 저장 스위치.
 *
 * clock_tower_records.boss_id CHECK 제약이 chrono/gearknight/void를 허용하도록
 * 확장되었고, 2026-12-11 마이그레이션 및 기존 데이터 보존 검증이 완료되었다.
 * 일반/불가능 난이도의 Void 승리·패배 기록은 DB에 저장한다.
 * 무한 모드 및 연습 모드의 기록 정책은 기존 로컬 기록 흐름을 유지한다.
 */
export const VOID_DB_ENABLED = true;

/**
 * Mirror 기록의 DB 저장 스위치 — **S5-B 승인(2026-12-13)으로 켬.**
 *
 * `clock_tower_records.boss_id` CHECK는 2026-12-11에 공통 ID 형식 정규식
 * (`^[a-z][a-z0-9_]{0,31}$`)으로 바뀌어 `mirror`를 이미 허용한다. S5-A 읽기 전용
 * 확인(2026-12-13)에서 제약 정의와 `convalidated = true`를 확인했고, 이 승인으로
 * 일반·불가능 난이도의 미러 승리·패배 기록을 DB에 저장한다.
 * 되돌리려면 이 값을 `false`로 바꿔 재배포하면 즉시 저장이 멈춘다
 * (이미 저장된 미러 행은 남으며, DB 롤백과는 다르다).
 * 무한 모드·연습 모드 기록 정책은 그대로 로컬 기록 흐름을 유지한다.
 * `saveRecord()` 내부에도 이중 차단이 있다.
 */
export const MIRROR_DB_ENABLED = true;

/**
 * 서버 전투 기록 사용자 안내 문구(CMD-20261225-057 F-07).
 * - UNAVAILABLE: 이 배포 환경에 Supabase 설정이 없어 서버 기록 자체를 쓸 수 없는 상태(예: Vercel env-less 빌드).
 *   일시적 네트워크 장애와 구분하며, 이 기기의 로컬 기록은 계속 확인할 수 있음을 알린다.
 * - TRANSIENT: 설정은 있으나 조회가 실패한 일시 오류.
 * 기술 오류 문자열은 화면에 표시하지 않고 개발자 콘솔에만 남긴다.
 */
export const SERVER_RECORDS_UNAVAILABLE_MESSAGE = '이 배포 환경에서는 서버 전투 기록을 이용할 수 없습니다. 이 기기의 기록은 계속 확인할 수 있습니다.';
/**
 * 서버 기록 미설정 환경이면서 이 기기의 로컬 기록도 읽을 수 없을 때(손상·저장소 접근 불가)의 안내.
 * 로컬 기록을 확인할 수 있다고 주장하지 않는다(CMD-20261225-058 P3 경계).
 */
export const SERVER_RECORDS_UNAVAILABLE_LOCAL_BLOCKED_MESSAGE = '이 배포 환경에서는 서버 전투 기록을 이용할 수 없습니다.';
export const SERVER_RECORDS_TRANSIENT_MESSAGE = '서버 전투 기록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.';

/** 서버 기록 설정이 없는 배포(env-less) — 일시 오류와 구분하기 위한 표식 오류. */
export class ServerRecordsUnavailableError extends Error {
  constructor() {
    super('Supabase environment variables are not configured.');
    this.name = 'ServerRecordsUnavailableError';
  }
}

export function isServerRecordsUnavailable(error: unknown): boolean {
  return error instanceof ServerRecordsUnavailableError;
}

export interface TowerRecord {
  result: 'victory' | 'defeat';
  boss_id: BossId;
  maze_seconds: number;
  hp_left: number;
  created_at: string;
}

export async function saveRecord(record: {
  result: 'victory' | 'defeat';
  boss_id: BossId;
  maze_seconds: number;
  hp_left: number;
}): Promise<void> {
  // 이중 안전장치: Void 저장은 명시적으로 활성화된 경우에만 허용한다.
  if (record.boss_id === 'void' && !VOID_DB_ENABLED) return;
  // Mirror는 DB CHECK 확장(S5) 전까지 어떤 경우에도 저장하지 않는다.
  if (record.boss_id === 'mirror' && !MIRROR_DB_ENABLED) return;
  if (!supabase) throw new ServerRecordsUnavailableError();
  const { error } = await supabase.from('clock_tower_records').insert(record);
  if (error) throw error;
}

export async function fetchRecords(limit = 8): Promise<TowerRecord[]> {
  if (!supabase) throw new ServerRecordsUnavailableError();
  const { data, error } = await supabase
    .from('clock_tower_records')
    .select('result, boss_id, maze_seconds, hp_left, created_at')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as TowerRecord[];
}
