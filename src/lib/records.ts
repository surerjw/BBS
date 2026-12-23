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

/** Glitch 기록 DB 스위치 — 1차 구현은 로컬 기록만(DB 저장 없음). 별도 승인 전까지 false 유지. */
export const GLITCH_DB_ENABLED = false;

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
  if (record.boss_id === 'glitch' && !GLITCH_DB_ENABLED) return;
  if (!supabase) throw new Error('Supabase environment variables are not configured.');
  const { error } = await supabase.from('clock_tower_records').insert(record);
  if (error) throw error;
}

export async function fetchRecords(limit = 8): Promise<TowerRecord[]> {
  if (!supabase) throw new Error('Supabase environment variables are not configured.');
  const { data, error } = await supabase
    .from('clock_tower_records')
    .select('result, boss_id, maze_seconds, hp_left, created_at')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as TowerRecord[];
}
