/**
 * `src/lib/supabaseClient.ts` 방어 동작 테스트 (잘못된 환경변수 빌드).
 *
 * 실행: npm run test:supabase-client-invalid-env
 *
 * Vercel Preview 흰 화면 사고(`Error: Invalid supabaseUrl: Must be a valid HTTP or HTTPS URL.`)의
 * 재현 조건을 그대로 넣는다: `VITE_SUPABASE_URL`에 `https://`로 시작하지 않는 값.
 * 이 빌드에서 모듈이 예외 없이 로드되고 `supabase`가 `null`이면, 설정이 틀려도
 * 앱이 죽지 않고 게임이 그대로 시작된다는 뜻이다. 모듈 로드 중 예외가 나면
 * 이 파일이 실행되기 전에 프로세스가 실패하므로, 통과 자체가 "예외 없음"의 증거다.
 */
import { fakeSupabaseCreated } from './fakeSupabase';
import { supabase } from '../src/lib/supabaseClient';

let passed = 0;
const failures: string[] = [];

function check(name: string, condition: boolean, detail?: unknown): void {
  if (condition) {
    passed += 1;
    return;
  }
  failures.push(`${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail)}`}`);
}

function equal(name: string, actual: unknown, expected: unknown): void {
  check(name, Object.is(actual, expected), { actual, expected });
}

equal('잘못된 URL이면 supabase는 null', supabase, null);
equal('클라이언트를 만들지 않았다(createClient 미호출)', fakeSupabaseCreated().length, 0);

// ── 결과 ─────────────────────────────────────────────────────────────────
if (failures.length > 0) {
  console.error(`\nsupabaseClient 잘못된 환경변수 테스트 실패 ${failures.length}건 / 통과 ${passed}건`);
  for (const failure of failures) console.error(`  ✗ ${failure}`);
  throw new Error('supabaseClient invalid-env tests failed');
}

console.log(`supabaseClient 잘못된 환경변수 테스트 통과: ${passed}건 (예외 없이 null 폴백)`);
