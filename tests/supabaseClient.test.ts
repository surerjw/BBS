/**
 * `src/lib/supabaseClient.ts` 단위 테스트 (유효한 환경변수 빌드).
 *
 * 실행: npm run test:supabase-client
 *
 * 이 번들은 esbuild `--define:import.meta.env`로 **유효한** 가짜 값을 주입하고,
 * `@supabase/supabase-js`를 `tests/fakeSupabase.ts`로 바꿔 끼운다.
 * 그래서 실제 네트워크 요청 없이 "정규화·검증 로직"과 "환경변수 → 클라이언트 생성" 경로를
 * 함께 확인한다. 잘못된 값에서 흰 화면이 나지 않는 쪽은
 * `tests/supabaseClientInvalidEnv.test.ts`가 확인한다.
 */
import { fakeSupabaseCreated } from './fakeSupabase';
import {
  resolveSupabaseConfig,
  sanitizeEnvValue,
  sanitizeSupabaseUrl,
  supabase,
} from '../src/lib/supabaseClient';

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

// ── 1. 문자열 정규화(trim) ────────────────────────────────────────────────
equal('앞뒤 공백 제거', sanitizeEnvValue('  https://a.supabase.co  '), 'https://a.supabase.co');
equal('끝의 줄바꿈 제거', sanitizeEnvValue('https://a.supabase.co\n'), 'https://a.supabase.co');
equal('공백뿐인 값 → null', sanitizeEnvValue('   '), null);
equal('빈 문자열 → null', sanitizeEnvValue(''), null);
equal('undefined → null', sanitizeEnvValue(undefined), null);
equal('문자열이 아닌 값 → null', sanitizeEnvValue(12345), null);

// ── 2. URL 형식 검증 ──────────────────────────────────────────────────────
equal(
  'https URL 통과(공백 제거 후)',
  sanitizeSupabaseUrl(' https://mzuqlnajrxugutqdvnoi.supabase.co '),
  'https://mzuqlnajrxugutqdvnoi.supabase.co',
);
equal('http URL 통과', sanitizeSupabaseUrl('http://localhost:54321'), 'http://localhost:54321');
equal('스킴 없는 호스트 → null', sanitizeSupabaseUrl('mzuqlnajrxugutqdvnoi.supabase.co'), null);
equal('따옴표가 섞인 값 → null', sanitizeSupabaseUrl('"https://mzuqlnajrxugutqdvnoi.supabase.co"'), null);
equal('ftp 스킴 → null', sanitizeSupabaseUrl('ftp://example.com'), null);
equal('URL이 아닌 문자열 → null', sanitizeSupabaseUrl('supabase'), null);
equal('빈 값 → null', sanitizeSupabaseUrl(''), null);

// ── 3. URL + 키 조합 ──────────────────────────────────────────────────────
const config = resolveSupabaseConfig(' https://mzuqlnajrxugutqdvnoi.supabase.co ', ' public-anon-key ');
check(
  '유효한 조합은 trim된 설정을 돌려준다',
  config?.url === 'https://mzuqlnajrxugutqdvnoi.supabase.co' && config?.anonKey === 'public-anon-key',
  config,
);
equal('키가 비면 null', resolveSupabaseConfig('https://x.supabase.co', '   '), null);
equal('URL이 틀리면 null', resolveSupabaseConfig('x.supabase.co', 'key'), null);
equal('둘 다 없으면 null', resolveSupabaseConfig(undefined, undefined), null);

// ── 4. 모듈 수준: 주입된 유효 환경변수로 클라이언트가 만들어진다 ────────────
equal('가짜 클라이언트 1개 생성', fakeSupabaseCreated().length, 1);
equal('생성에 쓰인 URL', fakeSupabaseCreated()[0]?.url, 'https://fake.local');
check('키도 함께 전달됐다', fakeSupabaseCreated()[0]?.hasKey === true, fakeSupabaseCreated());
check('supabase export는 null이 아니다', supabase !== null);

// ── 결과 ─────────────────────────────────────────────────────────────────
if (failures.length > 0) {
  console.error(`\nsupabaseClient 테스트 실패 ${failures.length}건 / 통과 ${passed}건`);
  for (const failure of failures) console.error(`  ✗ ${failure}`);
  throw new Error('supabaseClient tests failed');
}

console.log(`supabaseClient 테스트 통과: ${passed}건 (실제 네트워크 요청 0회)`);
