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
 * Mirror 기록의 DB 저장 스위치 — **S5 이전에는 영구히 꺼져 있다.**
 *
 * `clock_tower_records.boss_id` CHECK 제약에 `mirror`를 넣는 것은
 * 운영 DB 변경이라 승찬님 명시 승인(S5)이 필요하다. 그 전까지 미러 기록은
 * 브라우저 localStorage(`bestRecords`)에만 남기고, DB 저장 경로는 호출되지 않는다.
 * `saveRecord()` 내부에도 이중 차단이 있다.
 */
export const MIRROR_DB_ENABLED = false;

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
