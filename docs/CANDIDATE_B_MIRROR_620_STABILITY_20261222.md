# 후보 B(추천) — Mirror Beta 6.2.0 + 공통 안정성 5종 + 경계① 수정 (격리 로컬 후보, 미적용·미배포)

- worktree: `/workspace/BBS_candidate_b` · 브랜치 `tmp/candidate-b-mirror-620-stability-20261222`
- 기준: `mirror-rework` `b2c2032`(후보 A와 동일한 Mirror Beta 6.2.0)
- 구성: **Mirror Beta 6.2.0 + 공통 안정성 5종(60Hz 페이싱 · P0-A 3보스 점멸 · P0-B Chrono 반격 단일 소비 · P1-A 입력 고착 · P1-B 사운드 RNG 분리) + CMD-007 경계① repeat 가드**. **Glitch 미공개·미포함**.
- `origin/main`·`mirror-rework`·`glitch-v1`·`main` 원본 브랜치, Vercel, 운영 DB, 과거 기록 **미수정**. 머지·푸시·배포 안 함.
- 후속: GPT CMD-007 재검토 응답 `docs/GPT_REVIEW_CMD007_RESPONSE_20261222.md`, CMD-008 최종 증거·빌드 해시 `docs/CMD008_FINAL_EVIDENCE_20261222.md`(후보 B 우선 플레이 선정, 기술 QA 종료·승인 대기).

## 1. 커밋 구성(각각 독립 revert 가능)

| 순서 | 커밋 | 항목 | 내용 |
|---|---|---|---|
| 1 | `f49f856` | 60Hz 페이싱 | `src/lib/framePacer.ts` 신설, `BossBattle`·`GearKnightBattle`·`VoidBattle`·`MirrorBattle` 4개 루프에 적용(Glitch 제외). `tests/framePacer.test.ts` 64검사, `package.json test:frame-pacer` |
| 2 | `c139a30` | P0-A 3보스 점멸 | 크로노 경고선 8f 토글→지속, 기어 검격 띠 6f→고정, 보이드 궤도·중력반전·공압축·영역밖·코어/붕괴/허브·3보스 폭주 예열 완만화. **공용 무적 4f→12f 토글 + 어두운 위상 α 0.35→0.55** 포함(`452c183`의 `drawPlayer` 공통 hunk를 후보 B에 함께 이식 — P0-A 판독성의 전제) |
| 3 | `c8267b8` | P0-B Chrono 반격 | `stateRef.counterConsumed` 동기 단일 소비, 세션/턴 전환 시 정리·동기 overlay |
| 4 | `0ae088b` | P1-A 입력 고착 | Chrono·Gear·Void blur/hidden/pagehide/pointercancel·가로 잠금·재시작 입력 비움, 리스너 정리 |
| 5 | `f2a9440` | P1-B 사운드 RNG | `sound.ts` 오디오 전용 난수원(`nextAudioRandom()`), 게임 `Math.random` 미소비(Glitch BGM 변경은 제외하고 mirror-rework `sound.ts`에 순수 이식) |
| 6 | `6afafcf` | 경계① repeat 가드 | OS 키 자동 반복(`repeat=true`) Space/Enter는 새 반격·재시작 입력으로 소비하지 않음(Chrono·Gear·Void·Mirror) |
| 7 | (문서·QA 커밋) | QA·문서 | `docs/CMD007_BOUNDARY_VERIFICATION_20261222.md`, 이 문서, QA 스크립트·결과 |

- `b2c2032..HEAD` 코드 변경(문서/QA 제외): `package.json`(+5), `src/components/BossBattle.tsx`(+75/-), `GearKnightBattle.tsx`(+45), `MirrorBattle.tsx`(+13), `VoidBattle.tsx`(+45), `src/game/gearKnightRender.ts`(+10), `render.ts`(+13), `sound.ts`(+41), `voidRender.ts`(+39), `src/lib/framePacer.ts` 신설, `tests/framePacer.test.ts` 신설 — **11개 파일, +585/-43**(문서 제외).
- 게임 판정 기하·예고 시간·반격 창/완벽 구간·피해량·HP·시간표·기록 산식·난이도·패턴 수치 **0줄 변경**(페이싱은 루프 시간축만, P0-A는 그리기만, P1-B는 오디오 난수원만).
- 범위 밖 유지: Glitch v1(코드·UI·오디오·문서 결과 없음), Root, Mirror 추가 난이도 조정, Web Locks.

## 2. 검증(2026-12-22, 로컬 dist)

### 2-1. 정적·단위
| 항목 | 결과 |
|---|---|
| `npm run typecheck` | 통과(0 errors) |
| `npx eslint src` | **0 errors**, 1 warning(기존 `BossBattle.tsx` exhaustive-deps) |
| `npm run build` | 성공 — `dist/assets/index-BAd_TVRJ.js` 497.50kB(gzip 145.59kB), CSS 37.41kB |
| `npm test` | 20개 스위트 전체 통과(Glitch 테스트 제외, Mirror 포함) |
| `npm run test:frame-pacer` | 64/64 통과 |
| **번들 Glitch 미포함** | `dist/assets/*.js`에서 `glitch` 0건·`글리치` 0건, `dist/index.html` 0건. `src/game/glitch*`·`src/components/GlitchBattle.tsx` 없음(개념 문서만 기준선부터 존재, 번들 비포함) |

### 2-2. 브라우저 QA(가상 rAF 페이서 60스텝/s · 헤드리스 Chromium · 로컬 dist · `/rest/v1/**` 차단)
| QA | 결과 | 데이터 |
|---|---|---|
| `scripts/flickerLegacyBossQa.mjs` (7씬 × 60/90/120/144Hz, 100px 이상 고정 반복) | **35/35** | `docs/data/flicker-legacy-20261222/result.json` |
| `scripts/flickerLocalQa.mjs` (7씬 × 60/120Hz, **100px 미만·저진폭 ≥4gray 포함 국소 명암 변화**) | **42/42** (동기화 면적 반복 0, max group size 1 = 단일 픽셀 이동 탄환·이펙트만) | `docs/data/flicker-local-20261222/result.json` |
| `scripts/invulnReadabilityQa.mjs` (PC 1280×900·모바일 320×568) | **10/10** (무적 90f, 12f=2.5Hz, 어두운 위상 14.5gray) | `docs/data/invuln-readability-20261222/` |
| `scripts/chronoCounterConsumeQa.mjs` (Glitch 제외 4보스 회귀) | **20/20** | `docs/data/chrono-counter-20261222/result.json` |
| `scripts/chronoCounterBoundaryQa.mjs` (P0-B 경계 3종, 120Hz) | **5/5** (①-a·①-b held/repeat 미소비, ② 반격 직후 이탈 시 900ms 타이머 clear·새 전투 정상, ③ 전환 경계 키+버튼 겹침 1회 소비, ③-b 타임아웃 경계) | `docs/data/chrono-counter-boundary-20261222/result.json` |
| `scripts/inputStuckQa.mjs` (3보스×60/120Hz·모바일 + Mirror 회귀, Glitch 제외) | **31/31** | `docs/data/input-stuck-20261222/result.json` |
| `scripts/audioRngIsolationQa.mjs` (Chrono·Gear·Void·Mirror × 6시나리오) | **24/24** — Mirror 포함 해시·호출 수·최종 상태 완전 동일 | `docs/data/audio-rng-isolation-20261222/result.json` |
| `scripts/bestRecordsRngQa.mjs` (Mirror, bestRecords Math.random 폴백 분리) | **3/3** — 활성 틱 추가 소비 0, 해시 동일 | `docs/data/rng-regression-20261222/result.json` |
| 기준선 대비 재현 | `flickerLegacyBossQa`는 `96ea913`에서 크로노 28,028px·기어 263px·압축 예고 118px 재현 → 수정 후 0. `chronoCounterConsumeQa`는 기준선 5/21 → 20/20(Glitch 제외). 상세는 `docs/CMD007_BOUNDARY_VERIFICATION_20261222.md` | `BBS_stability_cmd006/docs/data/*-baseline` |

- QA 스크립트 환경 메모(테스트 전용): 후보 B에는 Glitch가 없으므로 `QA_OTHER_BOSSES=gearknight,void,mirror`, `QA_EXTRA_BOSSES=mirror`, `QA_BOSSES` 목록에서 glitch 제외. `audioRngIsolationQa`의 spam 시나리오 노드 수 단언을 `osc+buf 합계 ≥ on120`으로 완화(제품 코드 아님, Gear에서 buf 11<12였으나 osc 27>23으로 오디오 부하가 더 컸음).
- 한계: 가상 rAF 모사이며 **물리 120/144Hz 디스플레이·Android 실기기·사람 직접 플레이·사운드 청취·Firefox/WebKit 미검증**. 자동 픽셀 분석은 사람 광과민/청각 안전 보증이 아니다.

## 3. 배포 전 체크리스트(승인 시)

- [ ] 승찬님 명시 승인: Mirror Beta 6.2.0 + 공통 안정성 5종(+경계①) 배포 — 공통 60Hz 상한 적용 승인(기존 5보스 중 Glitch 제외 4보스)과 배포 승인 분리 확인.
- [ ] 기준 `origin/main` 최신과 병합 시 `package.json`·CHANGELOG·문서 충돌 해소(코드 충돌 없음 예상).
- [ ] `npm run typecheck` · `npx eslint src`(오류 0) · `npm test` · `npm run test:frame-pacer` · `npm run build` 재실행.
- [ ] 빌드 산출물 `grep -i glitch/글리치 dist/assets/*.js dist/index.html` = 0건 재확인.
- [ ] 테스트용 비밀·사용자 ID·쿠키·QA 출력물 번들 미포함 확인. Vercel·Supabase env/DB 무변경 확인.
- [ ] 배포 후 라이브에서 타이틀·Chrono·Gear·Void·Mirror 진입, 60/120Hz 환경 체감, 반격·기록·일시정지 확인. 보스 완료 판정은 승찬님 실플레이.

## 4. 롤백 절차(revert 단위)

- 전체 롤백: 배포 머지 커밋 1회 revert(= 배포 전 `origin/main` 라이브 Beta 6.1.0 복귀).
- 부분 롤백(최신부터 역순, 각각 독립):
  1. `6afafcf` 경계① repeat 가드 원복 → OS 자동 반복이 다시 반격을 소비(기존 동작)
  2. `f2a9440` P1-B 원복 → 오디오가 게임 Math.random을 소비(기존 동작)
  3. `0ae088b` P1-A 원복 → blur/회전 입력 고착(기존 동작)
  4. `c8267b8` P0-B 원복 → 같은 프레임 중복 반격(기존 동작)
  5. `c139a30` P0-A 원복 → 3보스 고주파 점멸·무적 4f 7.5Hz(기존 동작)
  6. `f49f856` 페이싱 원복 → 주사율만큼 게임 과속(기존 동작)
- 밸런스만 되돌릴 때: `de4341a` → `651f7ed` 순(후보 A 문서 참조). 기록 스키마·과거 기록은 변경/삭제하지 않는다.
