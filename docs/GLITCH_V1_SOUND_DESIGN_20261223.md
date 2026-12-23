# Glitch v1 전용 BGM·효과음 — 설계 방향 및 합격 기준 (문서만, 음원 제작 0)

> **2026-12-23 갱신**: 승찬님 명시 승인("Glitch 전용 BGM/SFX 제작과 로컬 적용을 승인할게요. 진행해 주세요.")으로 전용 BGM·SFX를 실제 제작·로컬 적용했다. 아래 1~3장은 CMD-20261223-001 시점의 설계 방향·합격 기준·계획이고, 제작·적용·검증 기록은 맨 아래 **4장**에 있다.

- 작성: 2026-12-23 (Asia/Seoul) · CMD-20261223-001 P1 대응 · 로컬 후보 C(`tmp/candidate-c-glitch-620-sync-20261223`)
- **이번 승인 범위 밖**: 전용 BGM·효과음 신규 제작, 외부 다운로드/구매, 기존 게임 음원 모방·복제·교체, `glitch.mp3` 추가. 이 문서는 방향과 합격 기준만 정의한다. 실제 제작은 승찬님 별도 승인 후 진행한다.
- 현재 상태(코드 근거): `public/audio/`에는 `chrono.mp3`·`gearknight.mp3`·`mirror.mp3`·`title.mp3`·`void.mp3` 5개만 있다. `src/game/sound.ts`의 `BGM_TEMP_ASSET = { glitch: 'mirror' }`로 논리 트랙 ID `glitch`의 첫 네트워크 요청부터 실제 존재하는 `mirror.mp3`를 고르고(404 없음), 논리 트랙 ID·desired·token·저장 설정(`mute`·`volume`)은 그대로 유지한다. 전용 음원이 추가되면 `BGM_TEMP_ASSET.glitch` 한 줄만 제거하면 된다.

## 1. 제작 방향 (CMD-20261223-001)

| 사운드 요소 | 향후 제작 방향 |
| --- | --- |
| BGM | 불규칙한 디지털 신호와 긴장감 있는 전자음 |
| 규칙 카드 등장 | 시스템 알림을 연상시키는 짧은 효과음 |
| 규칙 적용 | 기존 규칙이 바뀌었음을 알려주는 구분 가능한 효과음 |
| G2 왕복 공격 | 방향 전환을 나타내는 사운드 |
| G3 타일 폭발 | 충전 및 발동을 구분하는 사운드 |
| G5 지연 생성 | 생성 직전의 짧은 신호음 |
| 반격 | 글리치의 오류가 해소되는 느낌의 사운드 |

- **원칙**: Glitch의 정체성은 “화면이 깨지는 보스”가 아니라 “전투 규칙이 바뀌는 보스”다(GPT 검수, 2026-12-21). 사운드도 시각적 왜곡보다 **규칙 변화·예고·판정 순간**을 귀에 분명히 구분해 주는 쪽이 우선이다.
- **시각 신호 우선**: 모든 공격의 예고 ≥30f·40px 통로·규칙 카드/「적용 중」 배지는 지금처럼 시각 신호가 중심이다. **소리를 듣지 않아도**(음소거·무음 오디오·모바일 무음 모드) 공격 예고를 확인하고 회피할 수 있어야 하며, 어떤 소리도 시각 예고보다 먼저 또는 늦게 판정이 바뀌게 만들지 않는다(오디오는 연출 전용).
- **모바일 스피커 기준**: 낮은 주파수만으로 정보를 싣지 않는다(기존 기어 나이트 효과음 450~2,600Hz 금속 배음 재합성 사례 참고). 카드 등장·규칙 적용·G2 방향 전환·G5 신호음처럼 구분이 필요한 소리는 중고역 성분과 리듬 패턴으로 구분한다.

## 2. 합격 기준 (제작 승인 시)

1. **독창성·권리**: 독창적인 음악·효과음이거나 사용 권한이 확인된 자산만 쓴다. 다른 게임의 음악이나 효과음 복제는 금지.
2. **루프 seam**: BGM 시작·끝 전환이 자연스러워야 하고, 재생 루프 이음매에서 클릭·끊김·음량 점프가 없어야 한다.
3. **레벨·클리핑**: 여러 효과음이 중첩될 때(카드+규칙 적용+G3 폭발 등) 클리핑·과도한 음량 상승이 없어야 한다. 기존 `DynamicsCompressorNode` 버스와 마스터 게인 범위 안에서 레벨을 맞춘다.
4. **음소거·볼륨**: 기존 `mute`·`volume` 저장 설정과 즉시 반영·복원이 정상 작동해야 한다.
5. **시각 독립성**: 소리를 듣지 않아도 모든 공격 예고를 확인하고 회피할 수 있어야 한다(예고 시간·판정 불변, 오디오가 게임 로직을 바꾸지 않음).
6. **검증**: 실기기 및 **사용자 직접 청취** 검증을 마쳐야 완료로 표기한다. 자동 파형·음량 계측은 청취 검증을 대신하지 못한다.

## 3. 제작 승인 시 관리·검증 계획

- **자산·출처 관리**: 원본 소스/저작(작곡·합성) 정보, 라이선스, 생성 도구와 버전, 결과 파일 경로를 함께 기록한다. 파일 규격은 기존 트랙과 동일하게 `public/audio/glitch.mp3`(오리지널, `BGM_URLS.glitch`와 일치)로 두고, 효과음은 기존 SFX 합성 방식(`sound.ts`의 WebAudio 합성)이나 별도 파일 중 승인 시점에 정한다.
- **코드 반영 순서(승인 후)**: ① 효과음 추가(기존 보스 수치·판정 0줄) ② `public/audio/glitch.mp3` 추가와 `BGM_TEMP_ASSET.glitch` 제거 ③ `tests/soundBgm.test.ts`를 “glitch.mp3 직접 요청 1건·디코딩·loop, 임시 매핑 없음”으로 갱신 ④ `scripts/soundBgmQa.mjs`로 glitch.mp3 200·디코드·loop·기존 5트랙 전환·mute/volume·A→B→A 로딩 회귀 확인.
- **회귀 기준(현재 자료로 확인 완료)**: `tests/soundBgm.test.ts` **70검사**(임시 매핑·404 0·오류 폴백·A→B→A 로딩 경쟁·mute/volume), `scripts/soundBgmQa.mjs` 통과(glitch.mp3 요청 0·mirror.mp3 200·콘솔 오류 0), `scripts/audioRngIsolationQa.mjs` **30/30**(5보스 × 6 오디오 시나리오 해시·호출 수 동일 — 오디오가 게임 난수를 소비하지 않음).
- **미검증 유지**: 사람 청취, 실기기 스피커·무음 모드, 장시간 BGM 반복 청감. 자동 수치는 검증 보조일 뿐이다.

---

## 4. 제작·로컬 적용 기록 (2026-12-23, 승찬님 명시 승인)

- 작업 위치: 로컬 격리 worktree `/workspace/BBS_candidate_c_sound` · 새 브랜치 `tmp/candidate-c-glitch-sound-20261223`, 기준 `d370cdd`(후보 C sync, 보존). 원격(`origin/main`·`origin/glitch-v1`)·기존 Preview·Vercel·Supabase 운영 DB는 변경하지 않았다.

### 4-1. 원본 BGM (`public/audio/glitch.mp3`)

| 항목 | 내용 |
| --- | --- |
| 원본 출처·저작 | 2026-12-23 이 프로젝트를 위해 새로 생성한 **오리지널 연주곡**(보컬 없음). 외부 음원 다운로드·구매·기존 게임 음악 모방 0 |
| 생성 도구 | Pickle 미디어 생성 CLI `music` (프롬프트 기반 생성, 2026-12-23 1회 실행, 출력 105.216s) → ffmpeg 후처리. **도구가 모델명·버전을 노출하지 않아 미확인으로 기록**. 배포 전 해당 생성 도구 결과물의 게임 배포 이용 조건 확인 필요(미확인 — 승인/게시 전 확인 항목, GPT CMD-20261223-003 지적) |
| 프롬프트 요약 | “긴박한 다크 아케이드 보스전 인스트루멘털, 보컬 없음. 불규칙하게 끊기고 뒤틀리는 디지털 신호음(비트크러시드 아르페지오·글리치 스터터·데이터 패킷 같은 짧은 전자 삑-삑), 묵직한 서브 베이스 펄스, 16분음표 전자 시퀀스, 전자 드럼·스네어, 고역의 차가운 벨/클라비넷 리드, 전투 규칙이 바뀌는 듯한 반음계 전조와 리듬 전환. 약 1분 45초, 처음 펄스 리듬으로 돌아와 루프가 자연스러운 구성.” |
| 후처리 | 원본 `downloads/glitch-bgm-raw-20261223.mp3`(48kHz·192kbps·105.216s·I −14.2 LUFS·TP −0.2 dBFS) → 꼬리 정리(`atrim` 103.400s, 마지막 0.15s 페이드) → −1.3 dB 게인 → 44.1kHz·스테레오·128kbps CBR MP3 |
| 최종 규격 | `public/audio/glitch.mp3` · **103.400s**(1:43.4) · 44.1kHz · 스테레오 · 128kbps CBR · **1,655,579 bytes** · SHA-256 `60f6547b3101a8613612c16b224c4b97d968cecba929d8afd22cf6df96c19087` |
| 음량 | 통합 **−15.9 LUFS** · LRA 3.3 LU · True Peak **−1.6 dBFS** · mean_volume −16.3 dB. 기존 트랙(chrono/gearknight/mirror/title/void): I −16.1/−15.6/−14.8/−16.2/−13.6 LUFS · TP −1.7/−3.1/−1.8/−1.7/−0.5 dBFS · 87/87/16/87/89.2s · 128/128/96/128/192kbps |
| 루프 seam | 끝은 −47→−62 dB 페이드로 0에 수렴(마지막 10샘플 최대 ≈ 5.5e-6), 시작은 무음(≈ −150 dB)에서 첫 박(−9.8 dB)으로 재개 — 이음매 클릭·음량 점프 없음. 꼬리 무음 제거로 루프 사이 정적 ≈ 0.2s |
| 채팅 미리듣기용 복사본 | `/workspace/downloads/glitch.mp3` (동일 파일 SHA-256) |

### 4-2. Glitch 전용 SFX 7종 (`src/game/sound.ts`, WebAudio 합성)

| 설계 표의 요소 | SfxName | 합성 요약(정보음은 450~2,600Hz 중심) | 재생 시점(`GlitchBattle.tsx`, 연출 전용) |
| --- | --- | --- | --- |
| 규칙 카드 등장 | `glitchCard` | square 880Hz + triangle 1318Hz 두 번의 상승 삑 + 고역 틱 노이즈(시스템 알림) | 공격 창이 열려 `program.card`가 있을 때 1회(`openAttackWindow`) |
| 규칙 적용 | `glitchRule` | square 1480→1245→988Hz 3연 하강 계단음 + triangle 하강 스윕 + 대역 노이즈 | `clock === card.showFrames`(카드가 사라지고 「적용 중」 배지로 바뀌는 프레임) |
| G2 왕복 공격 방향 전환 | `glitchRewindFlip` | square 1560→760Hz 하강 + triangle 760→1560Hz 상승(되감기) | `clock === resolveStart + outFrames + stopFrames`(정지 후 되돌아가는 프레임, 블록당 1회) |
| G3 타일 폭발 — 충전 | `glitchTileCharge` | triangle 520→1480Hz 상승(0.85s) + square 1040→1960Hz 대역 | `clock === warnStart + G3_PULSE_FRAMES`(30f 점멸 뒤 충전 링 시작, 블록당 1회) |
| G3 타일 폭발 — 발동 | `glitchTileBlast` | sine 150→55Hz 저역 몸통 + square 1760→620Hz + 대역 노이즈 파편 | `clock === resolveStart` (기존 `voidCollapseBlast` 대체) |
| G5 지연 생성 직전 신호 | `glitchPacketSignal` | square 1480Hz 32ms 두 번 삑(간격 52ms) | `clock === resolveStart − 6f`(약 0.1s 전, 블록당 1회) |
| 반격 (오류 해소) | `glitchCounter` | 노이즈 + square 1318→988Hz 두 토막 뒤 triangle 659Hz·sine 1318Hz로 풀리는 5도 | `landCounter` 진입 시(기존 `counterHit`과 함께) |

- 그룹 쿨다운·동시 발음 한도 `SFX_LIMITS`에 추가(카드·규칙 300ms/1, 방향 전환 120ms/2, 충전 250ms/2, 발동 120ms/3, 신호 80ms/3, 반격 100ms/2). 기존 `DynamicsCompressorNode` 버스(−12 dB·knee 12·ratio 8)·마스터 게인 범위와 기존 SFX 피크(0.028~0.19) 안에서 합성했다.
- 반복 재생 방지 표시 `SceneState.preFired: Set<number>` 추가(연출 전용 — `openAttackWindow`/`resetGame`에서 초기화). 창 안의 판정·타이밍·렌더 데이터는 바꾸지 않았다.
- BGM: `BGM_TEMP_ASSET`에서 `glitch: 'mirror'` 임시 매핑을 제거(`{}`) — `glitch.mp3`를 직접 요청한다. 논리 트랙 ID·desired·token·저장 설정·오류 폴백(`mirror→chrono`만) 유지.
- **불변**: 시각 예고·판정·히트박스·타이밍·난이도·기존 4보스 로직 0줄 변경. 새 SFX는 `clock`·`program`의 예정 시각 비교로만 발화하며 오디오는 전용 난수원(`createAudioRandom`)만 쓴다 — 게임 `Math.random()` 미소비. 음소거·효과음 OFF에서는 `play()`가 즉시 반환(노드 미생성).

### 4-3. 검증 결과 (2026-12-23, 로컬 후보 C · 증거 `docs/data/glitch-sound-20261223/`)

| 검증 | 결과 |
| --- | --- |
| `npm run typecheck` | 통과(0 errors) |
| `npx eslint src` | 0 errors, 1 warning(기존 `BossBattle.tsx` exhaustive-deps) |
| `npm test` | 23스위트 **7,067검사** 통과 — `soundBgm` **129**(기존 70 + Glitch SFX 59: 7종 노드 생성·음향 지문 상이·450~2,600Hz 정보음·Math.random 0·쿨다운·음소거·헬퍼 노출), 나머지 22스위트 6,938 |
| `npm run test:frame-pacer` | 64/64 |
| `npm run build` | `dist/assets/index-DYm-9CFx.js` 533.81kB(gzip 155.29kB) · css `index-FYW27JFp.css` 38.25kB(불변) · `index.html` 1.75kB · `dist/audio/glitch.mp3` = `public/audio/glitch.mp3` |
| `scripts/soundBgmQa.mjs` | **44/44** — glitch.mp3 200·1건 직접 요청·mirror.mp3 0 · `decodeAudioData` 103.4s/44.1kHz/2ch/peak 0.741 · loop 소스 재생 · 기존 5트랙 전환(타이틀·크로노·기어 나이트·보이드·미러) · mute/volume 즉시 반영·저장·복원 · A→B→A(지연 중 요청 1건 공유·최종 glitch 재생) · 콘솔 0·실패 0·DB 0·외부 도메인 0 |
| `scripts/audioRngIsolationQa.mjs` (5보스 × 6 시나리오, 420틱) | **30/30** — 5보스 해시·호출 수·최종 틱 동일 |
| ↳ glitch 확장(1300틱 — 2단계 R2 카드·G2 왕복 포함) | **6/6** — 6시나리오 해시 동일 |
| `scripts/glitchBattleQa.mjs` | ok — PC 보통/어려움·모바일 보통 모두 4단계·승리, 카드 R2·R3·R4·R7, 일시정지, 콘솔 0·실패 요청 0·DB 쓰기 0, 60fps |
| `scripts/candidateCSyncIdQa.mjs` | **31/31** — 식별 문구·패치노트(전용 BGM·SFX 적용, 실기기·사람 청취 검증 대기, 옛 임시 BGM 문구 제거) · 5보스 로스터 · 요청 host `127.0.0.1:4791`만 |
| 실시간 SFX 발화 진단(임시 프로브, 하드 1~4단계 완주·피격 0) | 카드 등장 0f(+2톤+노이즈), 규칙 적용 45f(+5톤+2노이즈 = 규칙 적용음+예고음), G2 방향 전환 ~134f(+2톤), G5 생성 직전 신호 69f(+2톤), G3 충전 75f(+2톤), G3 발동 135f(+2톤+노이즈), 반격(+5톤+2노이즈) 확인 — `docs/data/glitch-sound-20261223/sfx-runtime-probe.log` |

### 4-4. 미검증 (완료 표기 금지 — 합격 기준 6)

- **사람 직접 청취**(BGM·SFX 음색·음량 체감), **실기기(Android) 스피커 가청성**, **무음 모드·이어폰·블루투스 지연**, **장시간 루프 청감**(103.4s 반복 이음매의 실제 귀 느낌).
- 자동 파형·음량(LUFS/피크)·디코드·루프 소스 검증은 청취를 대신하지 못한다. 위 결과는 “기술적으로 적용·동작함”까지이며, 최종 완료는 승찬님 직접 청취·플레이로만 판정한다.
- 원격 미변경: `origin/main`·`origin/glitch-v1`·기존 Preview·Vercel·Supabase 운영 DB·과거 기록 0. 라이브 배포·main 머지·Glitch 정식 출시는 별도 승인.

### 4-5. GPT 기술 검수(CMD-20261223-003)와 후속 검증 (2026-12-23)

- GPT 스레드(`6b1fcada-…`)에 보고 → **CMD-20261223-003**(GitHub 문서 커밋 `8fb278f`) 회신: “**로컬 사운드 구현은 1차 기술 검수 통과**”. 합격 기준 6개 판정: ① 조건부 통과(도구 모델·부모프롬프트·후처리 기록 + 배포 이용 조건 확인) ② 자동 검사 통과·청취 대기 ③ 혼합 출력 추가 확인 ④ 통과 ⑤ 기존 판정 유지 ⑥ 미검증.
- GPT 보완 지시와 처리:
  - **P0 혼합 출력 검증** — `scripts/glitchSoundMixQa.mjs` 신규 **13/13** (`docs/data/glitch-sound-20261223/mix/`): `SoundEngine`을 OfflineAudioContext로 실제 합성 체인(마스터 gain 0.7 → 컴포레서 −12dB·knee12·ratio8 → destination, bgmBus 0.45) 오프라인 렌더. Render A(BGM glitch + SFX 7종+counterHit 동시 발음): 피크 **0.5112(−5.83 dBFS)** · 클리핑 0 · 근접 클리핑 0 · BGM 단독 피크 0.5246 · SFX 버스트 첫 100ms RMS 0.1203 > BGM 0.1007. Render C(SFX만): 피크 0.4162(−7.61 dBFS)·버스트 전 무음 확인. Render B(BGM glitch→title 크로스페이드): 전환 피크 0.177 ≤ 정상 구간 최대 0.5246×1.2 · 클리핑 0. −1 dBFS 내부 품질 목표(0.891) 통과. (Chromium 컴포레서 체인의 실측 출력이며 사람 청취가 아님)
  - **P1 일시정지·오디오 생명주기** — `scripts/glitchSoundLifecycleQa.mjs` 신규 **13/13** (`docs/data/glitch-sound-20261223/lifecycle/`): 어려움 3단계 G3 충전 직전(clock 64) 탭 숨김 → `paused`·clock 64 고정·900ms 동안 신규 노드 0; 재개(clock 71) 즉시 추가 충전음 없음 → clock 75 충전음 **정확히 1회(+2 오실레이터)**; 충전음 재생 중(clock 82) `타이틀로` → 이탈 후 1.4s간 신규 노드 0; 어려움 재진입 → 전투 시작+카드 등장음 정상(+4). `glitch.mp3` 404 → 요청 **1건뿐**·desired glitch 유지·전투 진행 정상·콘솔 404 1건 예상 내; 저장 설정 muted=true 전투 → SFX 노드 0·설정 유지. ① 소리없이 플레이: 새 SFX는 시각 예고·판정을 바꾸지 않음(0줄 변경) — 기존 판정 유지.
  - **P2 루프 이음매** — 약 0.2s 정적이 실제 청취에서 단절감으로느낄 수 있음 → 현재 곡 유지, 승찬님 청취 후 필요 시 페이드·루프 구간만 조정(전체 재생성 불필요).
  - **추가 문서화** — 30Hz 저FPS에서는 SFX 길이가 벽시계(초) 기준이라 게임 프레임과 2배 차이(기존 4보스와 같은 정책, 코드 변경 없음); 도구 모델명·배포 이용 조건은 미확인 항목으로 기록.
- 미완료·미검증 유지: 사람 직접 청취·실기기 스피커·무음 모드·장시간 루프 청감(승찬님 8문항 체크리스트는 GPT 회신 §5), 생성 도구 배포 이용 조건 확인, 최신 보호 Preview 게시·main 머지(별도 승인).

### 4-6. 최종 검수 — CMD-20261223-004 (2026-12-23, 문서 커밋 `1a2a6dd`)

- GPT 판정: “현재 글리치의 BGM과 효과음은 기술적으로 충분한 완성도에 도달했다. **남은 소수의 확인 사항만 정리하고 사운드 기술 QA를 종료해도 된다. 음원을 다시 제작하거나 게인을 추가 조정할 필요는 없다.**” (혼합 출력 13/13·생명주기 항목 전부 통과·저FPS 문서화 완료)
- 남은 확인 4항목 — 기존 코드·로그 근거:
  1. **G3 충전음 재생 중 타이틀로 나갔을 때 기존 효과음 종료 처리**: `SoundEngine.tone()`의 amp gain이 스케줄된 끝(`end`)에서 0.0001로 exponential ramp되고 `osc.stop(end + 0.02)` 뒤 `osc.onended`에서 osc·filter·amp를 disconnect한다. 이미 시작된 노드는 엔진 밖에서 취소하지 않고 스스로 끝까지 재생 후 정리한다(기존 4보스 SFX와 같은 정책). `glitchSoundLifecycleQa` ③에서 타이틀 복귀 후 1.4s간 신규 노드 0 실측.
  2. **음소거 전 이미 재생 중이던 효과음**: `setMuted()` → `applyMasterGain()`이 `master.gain.setTargetAtTime(0, now, 0.015)`를 걸고 모든 SFX가 master를 거치므로 이미 울리던 소리도 약 50ms 시정수로 0에 수렴한다(기존 출력 정책 유지).
  3. **이전 전투에서 생성된 노드 해제**: 모든 tone/noise는 `onended`에서 osc/source·filter·amp를 disconnect하고 BufferSource는 `stop(end + 0.02)`, 보이스 토큰은 `scheduleRelease`가 tail+80ms 후 반환한다. 루프 소스는 BGM 1개뿐이며 `fadeOutBgm()`이 duration+0.25s 후 stop·disconnect. `glitchSoundLifecycleQa` ③④(이탈 후 노드 0·재진입 정상)로 확인.
  4. **BGM 디코드 실패 시 게임 진행**: `fetchBgmBuffer()`의 `try/catch`가 null을 반환하고 재생·재시도 없이 넘어간다. `glitchSoundLifecycleQa` **B2**(glitch.mp3 200·손상 응답)에서 요청 1건·desired `glitch` 유지·전투 진행 정상·페이지 예외 0 확인(전체 **15/15**). 단위 테스트 `soundBgm`도 디코드 실패 1요청·0소스·재시도 0 검사.
- **피크 표기 정정(GPT 지적)**: `glitchSoundMixQa`의 −5.83 dBFS는 **최대 샘플 진폭(sample peak)** 기준 값이다. 별도 트루 피크(오버샘플) 계측은 하지 않았다. 샘플 피크 0.5112가 −1 dBFS(0.891)보다 충분히 낮아 혼합 출력 피크 목표는 샘플 피크 기준 여유로 판단했다(GPT도 문서에서 구분 표기 요청).
- **미확인·승인 대기**: `music` 도구 모델명·버전(도구 미노출, 미확인 기록). **음악 생성 도구 결과물의 게임 배포 이용 조건 확인은 Preview 게시 전 필수 조건** → 승찬님/게시 전 확인 항목으로 유지. 사람 직접 청취(§5 GPT 8문항)·실기기 스피커·무음 모드·장시간 루프 청감은 미검증 그대로.
- GPT 추천 다음 단계: 음원·효과음은 그대로 유지하고 **Glitch 전용 BGM·SFX가 포함된 최신 보호 Preview 배포**(승찬님 별도 승인) → 직접 플레이·청취 평가. 정식 출시·main 머지는 별도 승인.

