/**
 * 닉네임 규칙 (목표 3 · N3-01 GPT 확정안 2026-12-11).
 *
 * 이 파일은 DB와 무관하게 동작하는 순수 검증 모듈이다.
 * - 규칙: 2~16자, 한글(완성형)·영문·숫자만, 공백·특수문자 불허, 앞뒤 공백 제거
 * - 대소문자 구분 없음: 비교키는 NFKC 정규화 + 소문자
 * - 금칙어는 여기서도 검사하지만, 최종 판정은 서버(`public.is_reserved_nickname`, UNIQUE)가 한다.
 *   (브라우저 코드는 누구나 고칠 수 있으므로 클라이언트 검사는 안내용이다.)
 *
 * 서버 계약(`docs/DB_MIGRATION_PLAN_AUTH.md`):
 * - `profiles.nickname_key = lower(normalize(nickname, NFKC))` UNIQUE
 * - `profiles_nickname_charset_check`: `^[가-힣A-Za-z0-9]+$`
 * - `profiles_nickname_length_check`: `char_length(nickname) between 2 and 16`
 */

export const NICKNAME_MIN_LENGTH = 2;
export const NICKNAME_MAX_LENGTH = 16;

/** 서버 `profiles_nickname_charset_check`와 같은 문자 집합. */
export const NICKNAME_CHARSET_PATTERN = /^[가-힣A-Za-z0-9]+$/;

/**
 * 금칙어(완전 일치). 서버의 `public.is_reserved_nickname()`과 같은 목록을 유지한다.
 * `피클맛`처럼 금칙어를 포함한 정상 닉네임을 막지 않도록 부분 일치는 쓰지 않는다.
 */
export const NICKNAME_RESERVED_WORDS: readonly string[] = [
  // 영문
  'admin',
  'administrator',
  'system',
  'official',
  'developer',
  'moderator',
  'owner',
  'staff',
  'operator',
  'clocktower',
  'clock_tower',
  'pickle',
  // 한글
  '관리자',
  '운영자',
  '공식',
  '시스템',
  '개발자',
  '제작자',
  '피클',
  '클락타워',
  '시계탑',
];

export type NicknameErrorCode =
  | 'empty'
  | 'tooShort'
  | 'tooLong'
  | 'invalidChars'
  | 'reserved';

export interface NicknameValidation {
  /** 규칙을 모두 통과했는지 */
  ok: boolean;
  /** 정규화된 표시용 닉네임(앞뒤 공백 제거 + NFKC) */
  nickname: string;
  /** 중복 비교용 키(소문자) */
  key: string;
  /** 사용자에게 보여 줄 글자 수(코드 포인트 기준) */
  length: number;
  error: NicknameErrorCode | null;
  /** 사용자에게 보여 줄 안내 문구. 통과하면 null */
  message: string | null;
}

export const NICKNAME_ERROR_MESSAGES: Record<NicknameErrorCode, string> = {
  empty: '닉네임을 입력해 주세요.',
  tooShort: '닉네임은 2자 이상 입력해 주세요.',
  tooLong: '닉네임은 최대 16자까지 설정할 수 있어요.',
  invalidChars: '한글, 영문, 숫자만 사용할 수 있어요.',
  reserved: '사용할 수 없는 닉네임이에요.',
};

/** 앞뒤 공백을 지우고 NFKC로 정규화한다(전각 문자·호환 문자 통일). */
export function normalizeNickname(raw: string): string {
  return raw.normalize('NFKC').trim();
}

/** 중복 비교용 키. 서버 `nickname_key`와 같은 규칙이다. */
export function nicknameKey(nickname: string): string {
  return normalizeNickname(nickname).toLowerCase();
}

export function isReservedNickname(nickname: string): boolean {
  return NICKNAME_RESERVED_WORDS.includes(nicknameKey(nickname));
}

/** 사용자에게 보여 줄 글자 수. 한글 음절 하나를 1자로 센다. */
export function nicknameLength(nickname: string): number {
  return Array.from(normalizeNickname(nickname)).length;
}

/**
 * 닉네임 한 건을 검사한다. 화면에서는 입력할 때마다 호출해 안내 문구를 바꾸고,
 * 저장 직전에 한 번 더 호출해 최종 확인한다.
 */
export function validateNickname(raw: string): NicknameValidation {
  const nickname = normalizeNickname(raw);
  const key = nickname.toLowerCase();
  const length = Array.from(nickname).length;

  const fail = (error: NicknameErrorCode): NicknameValidation => ({
    ok: false,
    nickname,
    key,
    length,
    error,
    message: NICKNAME_ERROR_MESSAGES[error],
  });

  if (length === 0) return fail('empty');
  if (length < NICKNAME_MIN_LENGTH) return fail('tooShort');
  if (length > NICKNAME_MAX_LENGTH) return fail('tooLong');
  if (!NICKNAME_CHARSET_PATTERN.test(nickname)) return fail('invalidChars');
  if (isReservedNickname(nickname)) return fail('reserved');

  return { ok: true, nickname, key, length, error: null, message: null };
}

/** 입력 중 안내용: 아직 다 입력하지 않은 상태(빈 값)는 오류로 보지 않는다. */
export function nicknameHint(raw: string): string | null {
  const result = validateNickname(raw);
  if (result.error === 'empty') return null;
  return result.message;
}
