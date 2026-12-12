/**
 * 테스트 전용 가짜 Supabase 모듈.
 *
 * `npm run test:auth`가 esbuild로 번들할 때
 * `--alias:@supabase/supabase-js=./tests/fakeSupabase.ts` 로 실제 패키지를 대체한다.
 *
 * 목적은 두 가지다.
 *  1. 실제 서버로 나가는 경로가 없다는 사실을 테스트가 **증명**할 수 있게 한다
 *     (`createClient`가 돌려주는 객체는 어떤 속성에 접근해도 기록하고 즉시 던진다).
 *  2. 이 모듈을 불러오는 순간 `fetch`를 차단해, 테스트가 실수로 실제 네트워크에
 *     접근하면 조용히 성공하지 않고 즉시 실패하게 만든다.
 *
 * 이 파일은 앱 번들(`src/`)에 포함되지 않는다. 게임 동작에 영향이 없다.
 */

export interface CreatedClient {
  url: string;
  hasKey: boolean;
}

const created: CreatedClient[] = [];
const touches: string[] = [];
const networkAttempts: string[] = [];

/** 테스트 환경의 실제 네트워크 접근을 차단한다(기록 후 거부). */
function blockNetwork(): void {
  const scope = globalThis as unknown as { fetch: typeof fetch };
  scope.fetch = ((input: unknown) => {
    networkAttempts.push(String(input));
    return Promise.reject(new Error('[auth-test] 테스트 환경에서는 실제 네트워크 요청을 보내지 않습니다.'));
  }) as unknown as typeof fetch;
}

blockNetwork();

function makeClientProxy(): unknown {
  return new Proxy(function fakeClient() {}, {
    get(_target, property) {
      const path = `supabase.${String(property)}`;
      touches.push(path);
      throw new Error(`[auth-test] 가짜 Supabase 클라이언트 접근: ${path}`);
    },
    apply() {
      touches.push('supabase()');
      throw new Error('[auth-test] 가짜 Supabase 클라이언트 호출');
    },
  });
}

/** 실제 `@supabase/supabase-js`의 `createClient` 대체. */
export function createClient(url: string, key?: string): unknown {
  created.push({ url, hasKey: Boolean(key) });
  return makeClientProxy();
}

/** 만들어진 가짜 클라이언트 목록(생성 파라미터 확인용). */
export function fakeSupabaseCreated(): CreatedClient[] {
  return [...created];
}

/** 가짜 클라이언트에 접근한 기록. 0건이면 인증 코드가 서버를 건드리지 않았다는 뜻이다. */
export function fakeSupabaseTouches(): string[] {
  return [...touches];
}

/** 차단된 실제 네트워크 요청 기록. 0건이면 네트워크로 나간 요청이 없다. */
export function networkAttemptsMade(): string[] {
  return [...networkAttempts];
}
