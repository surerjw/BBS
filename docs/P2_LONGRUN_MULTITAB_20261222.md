# CMD-20261222-004 P2 — Mirror 무한 장시간(단일 연속 세션) 성능 · 다중 탭 기록 경쟁 QA

- 로컬 `mirror-rework`(de4341a 기준) · 실제 rAF headless Chromium · **운영 DB 접근 0** · 새 동기화 기능 구현 0(계측·문서화만).
- 결과 파일: `docs/data/p2-longrun-20261222-mirror/result.json`, `docs/data/p2-multitab-20261222/result.json`.

## 1. Mirror 무한 장시간 — 한 페이지에서 연속 재도전 10회 (실측 237.0초 = 3분 57초)

명령: `QA_TARGET=mirror QA_PLANIES=mirror:20 QA_BUDGET_MS=228000 QA_OUT=docs/data/p2-longrun-20261222-mirror node scripts/longRunPerfQa.mjs`
(`QA_BUDGET_MS` 예산 안에서 같은 페이지·같은 컴포넌트로 '다시 도전'을 반복하는 단일 연속 세션. 자동 입력은 반격 Space·다시 도전 클릭뿐이며 이동 입력 없음 = 자연 진행. 도구 호출 제한 300초 때문에 예산 228초에서 새 실행을 멈추고 정리 단계를 마쳤다.)

| 항목 | 결과 |
|---|---|
| 단일 페이지 연속 세션 | **10회 연속 재도전**, 총 전투 **237.0초**(3분 57초) + 페이지 로딩/정리 오버헤드. 각 회 23.7초 패배(자연 진행) |
| 프레임 간격 | 매회 p50 **16.7ms** · p95 16.7~16.8ms · p99 **16.8ms** |
| stall (>33 / >50 / >100ms) | **0 / 0 / 0** (10회 전부) |
| JS heap | 전 회 **9.5MB 고정** (증가 추세 0) |
| 리스너 | 반복 사이 수 고정(누적 증가 0), 종료 후 전투 루프 rAF 0 · keyup/blur 잔존 0 · 타이머 기준선 수준 |
| AudioContext | 중복 생성 0 (최대 1) |
| 페이지 오류 | 0 |

판정(스크립트 7/7): 전 실행 승/패 종료 · 종료 후 rAF·keyup/blur 잔존 0 · 반복 사이 리스너 고정 · AudioContext 중복 0 · 페이지 오류 0 · p99<50ms · stall 과다 0.
- **정직한 한계**: 도구 제한(300초) 안에서 단일 연속 페이지 세션 237초가 최대였다. **10분 단일 생존(한 판 10분)은 미검증**이며, 이 237초는 "한 페이지에서 무한 모드를 10회 연속 재도전"한 실측이다(기존 71초×3는 재도전 3회). 자동 입력은 UI의 기존 버튼/Space만 사용한 자연 진행이다. 사람 플레이·실기기·Firefox/WebKit(미설치)·물리 120Hz는 미검증.

## 2. 다중 탭 최고기록 경쟁 QA — 같은 프로필 두 탭 A·B, 실제 플레이 + storage 수준 경합 재현

명령: `node scripts/multiTabRecordsQa.mjs` → **8/8 통과** (격리 프로필, 한 브라우저 context 공유 localStorage, 운영 DB 요청 0).

| 시나리오 | 결과 |
|---|---|
| 1. 탭 A quota 실패(저장 1회 차단) | 저장 시도 1회·차단 1회, 영구 저장소에 새 Mirror 기록 없음(메모리만) — 기존 다른 키(시드 chrono normal easy 12,345ms) 보존 |
| 2. 탭 B 정상 저장 | Mirror 기록 22,167ms 저장, 탭 A가 `storage` 이벤트 수신(33건 중 best 키 포함) |
| 3. 탭 A quota 해제 후 같은 세션 '다시 도전'→저장 | 최종 Mirror 기록 **42,383ms**(max(A 메모리, B 22,167, A2) 이상, 유실 0) · 다른 키 `chrono:normal:easy:survival` 보존 |
| 4. 같은 키 두 탭 순차 완료(다시 도전·다른 이동) | 최종 기록 = max(기존, 새 탭 기록) **42,383ms** — 열등 기록이 덮지 않음 |
| 5. 다른 키 보존 | Mirror 저장 후에도 시드한 다른 키 보존 |
| 6. stale-write 경합 재현(storage 수준) | **유실 재현됨**: 탭 A가 자신의 새 키를 저장한 뒤, 탭 B가 A 쓰기 전에 읽어 둔 전체 파일에 자기 키만 더해 `setItem` → A의 키 사라짐 |
| 페이지·DB 쓰기 오류 | 0 |

### 위험 분석·문서화 (새 동기화 기능은 구현하지 않음)
- 순차 완료(같은 키/다른 키)는 `submitRun`이 매번 `loadBestRecords()`로 **최신 localStorage를 다시 읽고** `isBetter` 비교 후 저장하므로 우수 기록이 덮이지 않는다(`storage` 이벤트로 다른 탭도 인지). quota 실패→복귀는 P1-A 메모리-영구 병합으로 기록 유지.
- 남은 위험은 **동시 완료**: `submitRun` = 전체 파일 읽기(`loadBestRecords`) → 비교 → 전체 JSON `setItem`(read-modify-write, 잠금·버전 확인 없음). 두 탭이 같은 순간에 완료하면 서로의 read와 write 사이에 끼어들어 **나중 쓰기가 앞선 탭의 변경을 덮어쓸 수 있다**(위 6, storage 수준으로 재현·창은 마이크로초~수 ms, 실제 UI로 자연 재현은 안 됨). 실패 모드는 "직전 완료 기록 1건 유실", 다른 키 전체 파일 유실 가능성.
- 작은 해결안 제시(미구현, 별도 승인 필요): (a) `setItem` 후 재읽어 `updatedAt/version` 불일치면 재시도(merge-then-retry CAS), (b) 키별 저장으로 분할, (c) `BroadcastChannel`/Web Locks로 submitRun 직렬화. 어느 것도 이번 작업에서 구현하지 않았다(기존 정책: 새 저장·동기화 설계 임의 변경 금지).
- Firefox/WebKit은 설치되어 있지 않아 미검증 유지.
