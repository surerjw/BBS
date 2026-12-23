import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * 2026-12-23 Glitch 음원 제외·DB 무연결 보호 Preview 게시 전용 브랜치 — **강제 DB 차단**.
 *
 * 이 후보의 게시 조건은 "운영 DB 무연결"이다. 그런데 Vercel Preview 빌드는 프로젝트의
 * Preview scope 환경변수(`VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY`)를 주입할 수 있어,
 * 로컬에서 env 없이 빌드했다는 사실만으로 원격 Preview의 무연결이 보장되지 않는다.
 * 따라서 이 브랜치에서는 환경변수의 존재·유효성과 무관하게 Supabase 클라이언트를
 * **절대 만들지 않는다**(`createClient` 호출 0회, `@supabase/supabase-js` 런타임 import 없음).
 *
 * - 모든 DB 접근 경로(`records.ts`·`auth.ts`·`MirrorBattle.tsx`)는 `supabase === null` 가드로 멈춘다.
 * - 타이틀 최근 기록·기존 4보스 저장·인증/세션 갱신·기록 동기화 요청 0건.
 * - 로컬 기록(localStorage)·Web Locks 저장은 이 모듈과 무관하게 그대로 동작한다.
 * - 이 차단은 이 게시 전용 브랜치의 코드에만 존재한다(`origin/main`·라이브 Beta 6.2.1은 이 파일을 갖지 않음).
 *   환경변수 주입만으로는 해제되지 않고, 이 파일의 코드를 되돌려야만 풀린다.
 */
export const PREVIEW_DB_FORCE_DISABLED = true;
export const PREVIEW_DB_NOTICE = '테스트 Preview · 기록은 이 기기에만 저장됩니다';

export const supabase: SupabaseClient | null = null;
