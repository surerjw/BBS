/**
 * CMD-20261225-024 P0/P2 — 기록·업적 백업 무결성 하네스용 재사용 모듈 번들 엔트리.
 * bestRecords·achievements를 하나의 ESM 파일로 번들해, harness가 시나리오마다 복사·동적 import하여
 * 독립 모듈 상태(새 탭)를 만든다.
 */
export * from '../src/lib/bestRecords';
export * from '../src/lib/achievements';
