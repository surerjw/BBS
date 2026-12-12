/**
 * Supabase 클라이언트 (환경변수 방어 포함).
 *
 * `VITE_SUPABASE_URL` · `VITE_SUPABASE_ANON_KEY`는 Vercel·GitHub Actions 환경변수에서 온다.
 * 값이 비었거나, 앞뒤 공백·줄바꿈이 섞였거나, `http(s)://` 형식이 아니면
 * `createClient()`가 `Invalid supabaseUrl` 예외를 던지고, 그 예외가 앱이 그려지기 전에
 * 터져서 화면 전체가 흰색으로 멈춘다(2026-12-12 Vercel Preview 사고).
 *
 * 그래서 여기서 값을 정규화(`trim`)하고 형식을 검증한 뒤, 통과할 때만 클라이언트를 만든다.
 * 통과하지 못하면 `supabase`는 `null`이고, 게임은 클라우드 기능만 꺼진 채로 그대로 시작한다
 * (로그인은 게임 시작의 필수 조건이 아니라는 확정 설계와 같은 방향).
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

/**
 * 문자열이 아니면 `null`. 앞뒤 공백(줄바꿈 포함)을 제거하고 빈 값은 `null`로 본다.
 * Vercel 입력창에 복사·붙여넣기할 때 딸려온 공백이나 줄바꿈을 여기서 흡수한다.
 */
export function sanitizeEnvValue(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** `http:`/`https:` 스킴과 호스트를 가진 URL만 통과시킨다. 그 밖의 값은 `null`. */
export function sanitizeSupabaseUrl(value: unknown): string | null {
  const raw = sanitizeEnvValue(value);
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (!parsed.hostname) return null;
    return raw;
  } catch {
    return null;
  }
}

/** URL·키가 둘 다 유효할 때만 설정을 돌려준다. 하나라도 어긋나면 `null`. */
export function resolveSupabaseConfig(url: unknown, anonKey: unknown): SupabaseConfig | null {
  const safeUrl = sanitizeSupabaseUrl(url);
  const safeAnonKey = sanitizeEnvValue(anonKey);
  if (!safeUrl || !safeAnonKey) return null;
  return { url: safeUrl, anonKey: safeAnonKey };
}

const config = resolveSupabaseConfig(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY,
);

// 값이 아예 없는 빌드(일반 개발·Pages 기본값)는 정상 동작이므로 조용히 넘어간다.
// 값은 있는데 형식이 틀린 경우만 남겨서, 다음에 같은 사고가 나면 콘솔에서 바로 보이게 한다.
if (
  !config &&
  (sanitizeEnvValue(import.meta.env.VITE_SUPABASE_URL) !== null ||
    sanitizeEnvValue(import.meta.env.VITE_SUPABASE_ANON_KEY) !== null)
) {
  console.warn(
    '[supabase] VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY 가 비었거나 올바른 http(s) URL이 아닙니다. ' +
      '클라우드 기능(로그인·기록 동기화)만 비활성으로 두고 게임은 계속 실행합니다.',
  );
}

/** 설정이 유효할 때만 실제 클라이언트. 그렇지 않으면 `null`(게임은 그대로 시작). */
export const supabase: SupabaseClient | null = config
  ? createClient(config.url, config.anonKey)
  : null;
