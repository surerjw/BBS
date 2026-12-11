/**
 * `src/lib/nickname.ts` 단위 테스트 (DB 비의존).
 *
 * 실행: npm run test:nickname
 * esbuild로 번들한 뒤 node로 실행한다(별도 테스트 프레임워크 의존성 없음).
 */
import {
  NICKNAME_MAX_LENGTH,
  NICKNAME_MIN_LENGTH,
  NICKNAME_RESERVED_WORDS,
  isReservedNickname,
  nicknameHint,
  nicknameKey,
  nicknameLength,
  normalizeNickname,
  validateNickname,
} from '../src/lib/nickname';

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

// ── 정규화 ────────────────────────────────────────────────────────────────
equal('앞뒤 공백 제거', normalizeNickname('  크로노기사  '), '크로노기사');
equal('전각 문자 NFKC', normalizeNickname('ＡＢＣ'), 'ABC');
equal('호환 문자 NFKC(ﬁ)', normalizeNickname('ﬁre'), 'fire');
equal('한글 자모 합성', normalizeNickname('ㄱㅏ'), '가');
equal('내부 공백은 유지(검증에서 거부)', normalizeNickname('Player 123'), 'Player 123');
equal('빈 문자열', normalizeNickname('   '), '');

// ── 비교키 ────────────────────────────────────────────────────────────────
equal('대소문자 무시 키', nicknameKey('Player'), 'player');
equal('같은 키(대문자)', nicknameKey('PLAYER'), 'player');
equal('같은 키(앞뒤 공백)', nicknameKey('  player  '), 'player');
equal('한글 키는 그대로', nicknameKey('크로노기사'), '크로노기사');
check('한글은 영문 변환 영향 없음', nicknameKey('크로노기사') === nicknameKey('크로노기사'));

// ── 길이 ──────────────────────────────────────────────────────────────────
equal('한글 4자', nicknameLength('가나다라'), 4);
equal('영문 4자', nicknameLength('abcd'), 4);
equal('공백 제외 길이', nicknameLength('  ab  '), 2);

// ── 허용 ──────────────────────────────────────────────────────────────────
// 'Pickle'/'피클'은 제작진 사칭 방지를 위해 금칙어다(아래 금칙어 절 참고).
const valid = ['크로노기사', 'PickleFan', 'Player123', '시계탑2026', '피클맛', '1234', '가나'];
for (const name of valid) {
  const result = validateNickname(name);
  check(`허용: ${name}`, result.ok && result.error === null, result);
  check(`허용 시 안내 없음: ${name}`, result.message === null);
}
equal('허용 시 정규화 값', validateNickname('  PickleFan  ').nickname, 'PickleFan');
equal('허용 시 키', validateNickname('  PickleFan  ').key, 'picklefan');

// ── 길이 경계 ─────────────────────────────────────────────────────────────
equal('최소 길이 상수', NICKNAME_MIN_LENGTH, 2);
equal('최대 길이 상수', NICKNAME_MAX_LENGTH, 16);

const one = validateNickname('A');
check('1자 거부', !one.ok && one.error === 'tooShort', one);
equal('1자 안내', one.message, '닉네임은 2자 이상 입력해 주세요.');

const two = validateNickname('가나');
check('2자 허용', two.ok, two);

const sixteen = validateNickname('a'.repeat(16));
check('16자 허용', sixteen.ok, sixteen);

const seventeen = validateNickname('a'.repeat(17));
check('17자 거부', !seventeen.ok && seventeen.error === 'tooLong', seventeen);
equal('17자 안내', seventeen.message, '닉네임은 최대 16자까지 설정할 수 있어요.');

const sixteenKorean = validateNickname('가'.repeat(16));
check('한글 16자 허용', sixteenKorean.ok, sixteenKorean);
check('한글 17자 거부', validateNickname('가'.repeat(17)).error === 'tooLong');

// ── 문자 집합 ─────────────────────────────────────────────────────────────
// 밑줄은 문자 집합에서 먼저 거부되므로 `clock_tower` 같은 금칙어 표기는 애초에 입력될 수 없다.
const invalidChars = ['Player 123', 'Pickle!', 'a-b', 'a_b', 'a.b', '😀😀', '가 나', 'a\tb', 'a\nb', 'ＡＢＣ!', 'clock_tower'];
for (const name of invalidChars) {
  const result = validateNickname(name);
  check(`문자 거부: ${JSON.stringify(name)}`, !result.ok && result.error === 'invalidChars', result);
}
equal('문자 안내', validateNickname('Pickle!').message, '한글, 영문, 숫자만 사용할 수 있어요.');

// ── 빈 값 ─────────────────────────────────────────────────────────────────
for (const name of ['', '   ', '\t']) {
  const result = validateNickname(name);
  check(`빈 값 거부: ${JSON.stringify(name)}`, !result.ok && result.error === 'empty', result);
}
equal('빈 값 안내', validateNickname('').message, '닉네임을 입력해 주세요.');

// ── 금칙어(완전 일치) ─────────────────────────────────────────────────────
for (const name of ['피클', 'pickle', '  PICKLE ', '관리자', 'admin', 'CLOCKTOWER', '시계탑']) {
  const result = validateNickname(name);
  check(`금칙어 거부: ${JSON.stringify(name)}`, !result.ok && result.error === 'reserved', result);
}
equal('금칙어 안내', validateNickname('피클').message, '사용할 수 없는 닉네임이에요.');

for (const name of ['피클맛', '관리자님', 'admin2', '시계탑지기']) {
  check(`금칙어 부분 포함은 허용: ${name}`, validateNickname(name).ok, validateNickname(name));
}

check('금칙어 목록은 소문자로만 보관', NICKNAME_RESERVED_WORDS.every((word) => word === word.toLowerCase()));
check('금칙어 목록 중복 없음', new Set(NICKNAME_RESERVED_WORDS).size === NICKNAME_RESERVED_WORDS.length);
check('isReservedNickname 대소문자 무시', isReservedNickname('AdMiN'));
check('isReservedNickname 일반 이름', !isReservedNickname('크로노'));

// ── 입력 중 안내 ──────────────────────────────────────────────────────────
equal('빈 값에는 안내 없음', nicknameHint(''), null);
equal('공백만 있어도 안내 없음', nicknameHint('   '), null);
equal('짧은 값 안내', nicknameHint('A'), '닉네임은 2자 이상 입력해 주세요.');
equal('정상 값 안내 없음', nicknameHint('크로노기사'), null);

// ── 결과 ─────────────────────────────────────────────────────────────────
if (failures.length > 0) {
  console.error(`\n닉네임 테스트 실패 ${failures.length}건 / 통과 ${passed}건`);
  for (const failure of failures) console.error(`  ✗ ${failure}`);
  throw new Error('nickname tests failed');
}

console.log(`닉네임 테스트 통과: ${passed}건`);
