/**
 * Mirror 타이틀 표시 전용 경량 메타데이터 (CMD-20261224-013 P3).
 *
 * 타이틀 연습 선택·전투 헤더 표기에 필요한 식별자·라벨만 둔다. 공격 시간표·수치·생성기·판정
 * (mirrorBoss · mirrorBattleFlow)에는 의존하지 않아 타이틀 정적 클로저에 전투 모듈이 딸려오지 않는다.
 * 값의 단일출처는 이 파일이며, mirrorBoss · mirrorBattleFlow가 그대로 재-export한다.
 */

export type MirrorAttackId = 'C1' | 'G1' | 'V1' | 'M1';

export const MIRROR_ATTACK_IDS: MirrorAttackId[] = ['C1', 'G1', 'V1', 'M1'];

/** 연습 모드에서 고를 수 있는 패턴(로스터 B1~B5). */
export const MIRROR_PRACTICE_PATTERNS: MirrorAttackId[] = MIRROR_ATTACK_IDS;

/** 패턴 이름 — 화면 표기 단일출처(타이틀 연습·전투 헤더). */
export const MIRROR_ATTACK_LABEL: Record<MirrorAttackId, { name: string; desc: string }> = {
  C1: { name: '되감긴 시계', desc: '크로노의 원형 탄막 — 사방으로 퍼지는 링' },
  G1: { name: '되받은 검격', desc: '기어 나이트의 검격 — 화면을 가로지르는 띠' },
  V1: { name: '되삼킨 특이점', desc: '보이드의 특이점 — 4방향 통로를 남긴 폭발' },
  M1: { name: '깨진 거울', desc: '화면 반 분할 — 반대편 균열이 위아래 반전되어 온다' },
};
