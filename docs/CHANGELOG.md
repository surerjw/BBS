# CLOCK TOWER 변경 기록 (CHANGELOG)

형식: 날짜 · 수정한 기능 · 변경한 파일 · 수정 이유 · 테스트 결과 · 배포 여부 · 발생한 문제
원칙: 실제로 확인한 사실만 적는다. 검증하지 못한 항목은 "미확인"으로 남긴다.

---

## [2026-12-11] 저장소 이름 변경(BBS) 및 G1-01 설계 확정

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **기준선**: 브랜치 `main`, 게임 커밋 `fc32351`, 문서 커밋 `a7e4d88`, UI 표기 `Beta 3.11.1`
- **수정한 기능**: 게임 기능 변경 없음. 저장소 이름 변경에 따른 배포 경로(`base`)·링크 메타 태그 수정과 문서 갱신만 수행
- **변경한 파일**:
  - `vite.config.ts` — `base: '/BBS_chrono/'` → `'/BBS/'`
  - `index.html` — `og:url`, `og:image`, `twitter:image`를 `https://surerjw.github.io/BBS/…` 기준으로 수정
  - `docs/DEVELOPMENT_ROADMAP.md` — 저장소 정보·1-8 이름 변경 이력 추가, 버그 B-12~B-15 추가, G1-01 확정 내용·설계 요약 기재, G1-01~04 상태 정정(G1-02·03·04 `🔄` → `⬜`), 7·8장을 확정·구현 순서로 교체
  - `docs/CHANGELOG.md` — 이 항목
- **수정 이유**: 사용자가 `surerjw/BBS_chrono` → `surerjw/BBS` 이름 변경을 승인·요청(“너가 바로 바꿔줘”). GitHub Pages 경로가 저장소 이름을 따르므로 `base`를 바꾸지 않으면 새 주소에서 스크립트·이미지가 404가 된다
- **저장소 이름 변경**: `gh repo rename`·`PATCH repos/surerjw/BBS_chrono` 모두 `403 Resource not accessible by integration`(GitHub App 토큰에 저장소 설정 변경 권한 없음) → 브라우저의 사용자 GitHub 세션(Settings → General → Rename)으로 `BBS` 변경. `gh repo view surerjw/BBS` → name `BBS`, `gh api repos/surerjw/BBS_chrono` → `surerjw/BBS`(옛 주소 리다이렉트), Pages `html_url` = `https://surerjw.github.io/BBS/`
- **로컬 반영**: `git remote set-url origin https://github.com/surerjw/BBS.git`, `git fetch`·`git pull --ff-only` → Already up to date, 작업 트리 깨끗함
- **테스트 결과**: 푸시 후 자동 배포와 라이브 확인 결과를 이 항목에 이어서 기록한다(아래 ‘배포 확인’)
- **배포 여부**: 아래 ‘배포 확인’ 참조
- **발생한 문제·남은 것**:
  - GitHub App 토큰으로는 저장소 설정(이름) 변경이 불가능해 브라우저 사용자 세션이 필요했다(권한 사실 기록)
  - 저장소 About의 Website 링크는 아직 `bbs-chrono.vercel.app`(Vercel). 이번 요청 범위가 아니어서 바꾸지 않았다
  - G1-02·G1-03·G1-04는 코드 확인 결과 G1 작업으로 추진한 부분이 없어 상태를 `⬜`로 정정했다(기존 동작은 G1 이전 구현)

### 배포 확인

- **푸시**: `a7e4d88..1f23adf` → `main`
- **자동 배포**: `Deploy to GitHub Pages` 러닝 [48662440362](https://github.com/surerjw/BBS/actions/runs/48662440362) **success** (2026-12-11 07:26:52~07:27:25 KST, build 단계 16초). Pages deployment id `8456013871`, sha `1f23adf`, environment `github-pages`
- **라이브 확인** (`https://surerjw.github.io/BBS/`, 2026-12-11 07:28 KST):
  - 응답 200. `index.html`이 `/BBS/assets/index-Dj8gqU62.js`·`/BBS/assets/index-DFZQcDo7.css`를 참조하고 둘 다 200, `favicon.svg`·`og-image.png`·`audio/title.mp3` 모두 200, `link[rel=icon]` = `https://surerjw.github.io/BBS/favicon.svg`
  - OG 메타: `og:url` = `https://surerjw.github.io/BBS/`, `og:image`·`twitter:image` = `https://surerjw.github.io/BBS/og-image.png?v=2`
  - 화면: 타이틀·`Beta 3.11.1`, 보스 변경(크로노·기어 나이트 카드 + 추가 보스 2슬롯), 난이도 5종·패턴 연습, 최근 전투 기록 8건(Supabase) 정상 표시
  - 기어 나이트 무한 진입: 인트로 문구·`사이클 1 · 1단계`·`생존 Ns`·`회피 중... Ns` 정상, 캔버스 렌더(보스·던진 기어·하트) 확인
  - 크로노 보통 진입: 1단계 탄막 → 반격 턴(`공격!`) → 공격 후 `2단계 패턴` 전환까지 정상
  - 런타임 오류: `error`·`unhandledrejection` 리스너 기준 0건(위 플레이 구간), 페이지가 띄운 자원 4건 모두 200
- **깨진 링크**: 옛 Pages 주소 `https://surerjw.github.io/BBS_chrono/`는 404(저장소 주소 `github.com/surerjw/BBS_chrono`는 301로 새 이름 리다이렉트). 이전에 공유한 링크·미리보기 카드는 새 주소로 바꿔야 한다
- **미확인**: 모바일 실기기(이 환경 불가), 실제 소리 재생(자동재생 정책), 옛 주소 리다이렉트 제공(Pages는 불가 — 필요하면 별도 저장소 필요)

---

## [2026-12-11] 1단계 현황 조사 및 개발 문서 신설

- **수정 날짜**: 2026-12-11 (Asia/Seoul)
- **기준선**: 브랜치 `main`, 배포 커밋 `fc32351`("Make CLOCK TOWER link preview art and copy boss-agnostic"), UI 표기 `Beta 3.11.1`, OG 이미지 커밋 `df1e907`
- **수정한 기능**: 게임 기능 변경 없음. 개발·QA 관리 문서 신설만 수행(코드·DB 변경 없음)
- **변경한 파일**:
  - `docs/DEVELOPMENT_ROADMAP.md` (신규) — 목표 1·2·3 세부 작업 29개(G1-01~11, V2-01~10, N3-01~08), 선행 관계, 테스트 항목, 현재 상태, 진행 순서
  - `docs/CHANGELOG.md` (신규) — 이 문서
- **수정 이유**: 통합 개발·운영 지침 4항 "진행표 작성은 개발을 시작하기 전에 가장 먼저 해야 할 일" 및 11항 첫 번째 작업 지시(현황 조사 후 진행표·변경 기록 작성) 이행
- **테스트 결과**:
  - 코드·DB 변경이 없어 빌드 산출물 변화 없음. 이 환경에는 node/npm이 없어 `npm run build`·`typecheck`·`lint`를 로컬 실행하지 못했고, CI(Actions) 성공 기록(`fc32351`, 러닝 48572141855)으로 기준선 빌드를 확인했다.
  - 배포본 직접 확인: `https://surerjw.github.io/BBS_chrono/` 접속 정상, 타이틀 `Beta 3.11.1`, 최근 전투 기록 8건 로드, 보스 선택·무한모드 진입 정상
  - 실플레이 테스트(기어 나이트 무한모드, PC 키보드): 3회 시도 모두 45초/30초/24초에 사망(사이클 1). 사이클 2 이상 및 장시간 생존은 미검증
  - 조이스틱 표시를 "항상"으로 두고 포인터 입력으로 이동 반영 확인(플레이어 x 240→216). 실제 모바일 뷰포트·실기기 검증은 미수행
- **배포 여부**: 이번 커밋(docs 2개 파일)만 푸시 → GitHub Actions `Deploy to GitHub Pages` 자동 실행. 게임 산출물에는 영향 없음
- **발생한 문제(이번 단계에서 확인된 기존 결함)**:
  - B-01: 생존 시간이 벽시계(`Date.now`) 기준이라 프레임레이트·백그라운드 전환에 따라 기록이 왜곡됨. 실측 환경 31fps, 탭 백그라운드 13초 동안 생존 0→16초 · 공격 타이머 8→7초
  - B-02: 무한모드 생존 초가 일반 전투 시간과 같은 `전투 N초` 라벨로 같은 목록에 표시됨
  - B-03: 최고 기록 저장·표시 기능 없음
  - B-04: 무한모드에서 타이틀 복귀 시 난이도가 '보통'으로 초기화됨
  - B-05: 헤더 단계 표시가 전환 연출(0.9초) 동안 이전 단계로 남음
  - B-06: 생존 시간 표시(내림)와 패배 메시지(반올림) 불일치
  - B-07: `Difficulty` 타입에 `infinite` 미포함, `as Difficulty` 캐스팅으로 우회
  - B-08: 기록 insert RLS가 결과 값만 검사해 익명 임의 기록 삽입 가능
  - B-09: `boss_id` CHECK 제약이 2보스로 고정되어 Void 추가 시 마이그레이션 필요
  - B-10: 로컬 빌드/타입체크 불가 환경, CI는 `vite build`만 수행
  - B-11: 무한모드에 승리 개념 없음(크로노 무한모드와 규칙 불일치)
  - 참고: 위 조사 과정의 플레이 테스트로 `clock_tower_records`에 기어 나이트 패배 기록 4행(45초·30초·24초·30초)이 생성되었다. 데이터 보호 지침에 따라 삭제하지 않았다.

---

## 기준선 이력 (참고, 저장소 커밋 기준)

| 커밋 | 내용 |
| --- | --- |
| `1f23adf` | 저장소 `BBS` 전환 반영(`base` `/BBS/`, OG URL)·로드맵 상태 정정 |
| `a7e4d88` | 1단계 현황 조사·로드맵·체인지로그 문서 신설 (게임 코드 변경 없음) |
| `fc32351` | CLOCK TOWER 링크 미리보기 아트·문구를 보스 비종속으로 정리 (현재 배포 기준) |
| `df1e907` | 링크 미리보기 아트, 시계 태엽 파비콘, OG 메타 태그 추가 |
| `edb5802` | 기어 나이트 탄환·회전자·검격 다듬기 |
| `128c9c7` | 기어 나이트 대검 가독성 개선 |
| `d3bc62a` | 짧은 화면에서 설정 버튼 유지 |
| `4e16dd6` | QA 폭주 훅 제거 |
| `f1f6655` | 크로노 폭주 경고 링 제거(화면 내 유지) |
| `2c1612e`, `3d544e7`, `984410b` | 보스 실루엣·크로노 망토·무기 다듬기 |
| `f65edc7` | 설정 모달, BGM, 크로노 연출, 보스 아트 갱신 |
