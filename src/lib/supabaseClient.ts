import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// The game can still start without optional Supabase deployment settings.
// 잘못된 URL(예: 'not-a-url')이 들어오면 createClient가 모듈 평가 중 예외를 던져 화면 전체가
// 비어 버리므로, 설정이 없을 때와 같은(null) 상태로 내려 기록 연동만 조용히 끈다.
function createSupabaseClient() {
  if (!supabaseUrl || !supabaseAnonKey) return null;
  try {
    return createClient(supabaseUrl, supabaseAnonKey);
  } catch {
    return null;
  }
}

export const supabase = createSupabaseClient();
