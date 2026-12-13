# Glitch G3 — 독립 구현 계획서 (설계·계획만, 코드 금지)

- 작성: 2026-12-13 · 루나 · 근거: GPT `CMD_20261213-4`(G3: "기존 보스 엔진과 충돌하지 않는 독립 모듈 설계 및 테스트 계획", **여기까지는 문서 작업만 허용**)
- 전제: Glitch v0.1 설계 + G0(카드 명세) + G1(공정성) + G2(시간표) 검수 후에만 착수.
- 금지(유지): Mirror S5·배포·운영 DB·Glitch 코드 구현 — 각각 별도 승인.

---

## 1. 설계 원칙

| # | 원칙 | 이유 |
| --- | --- | --- |
| 1 | **기존 3보스·Mirror 엔진 0줄 변경** | 회귀 위험 0. 새 보스는 새 모듈 |
| 2 | **순수 함수 우선** | 헤드리스 테스트·결정론·바이트 비교 |
| 3 | **판정과 렌더 분리** | 왜곡이 판정을 건드리지 못하게 구조로 막는다 |
| 4 | **카드 = 규칙의 단일 출처** | `activeRule` 하나만 읽는다(G0 §4) |
| 5 | **프레임 기준 시간** | 일시정지·탭 전환에서 남은 시간 보정 불필요(Mirror S3와 같은 철학) |
| 6 | **`Math.random` 0** | 시드·프레임 기반 결정론 |

---

## 2. 모듈 구성 (신규 파일만)

| 파일 | 역할 | 의존 |
| --- | --- | --- |
| `src/game/glitchBoss.ts` | 시간표 생성기·상태 전이·판정·공정성 검증기. **순수 함수** | `types.ts`(ARENA)만 |
| `src/game/glitchCards.ts` | 카드 7장 정의·문구·규칙 ID·허용 쌍 표 | 없음 |
| `src/game/glitchRender.ts` | 아레나·보스·예고·카드·왜곡 레이어 렌더. **좌표는 엔진에서 받기만** | canvas API |
| `src/components/GlitchBattle.tsx` | 전투 루프·입력·일시정지·기록. Mirror S3 구조 재사용 | React |
| `src/game/glitchFlow.ts`(필요 시) | 단계·승패·기록 정책 순수 함수 | 없음 |
| `tests/glitch*.test.ts` | 단위·생성기·공정성 | — |
| `scripts/glitchDodge.ts` | 자동 회피 하네스(4px 격자) | `glitchBoss.ts` |
| `scripts/glitchFramesQa.mjs` | 프레임 단위 검사 | — |
| `scripts/glitchBattleQa.mjs` | Playwright 실전투 | — |

- **공통 파일 수정 최소화**: `types.ts`(BossId), `sound.ts`(BgmTrack), `App.tsx`·`TitleScreen.tsx`·`BossPortrait.tsx`·`PatchNotesModal.tsx`, `records.ts`(플래그) — Mirror S3에서 쓴 것과 같은 지점. **엔진 파일(`bullets.ts`·`gearKnight.ts`·`voidBoss.ts`·`mirrorBoss.ts`)은 열지 않는다.**

---

## 3. 데이터 모델 (초안)

```ts
type GlitchRule = 'none' | 'bounce' | 'rewind' | 'delayedSpawn' | 'tileBlast' | 'teleport' | 'slowMove' | 'longTelegraph';

interface GlitchUnit {          // 예고 단위
  id: number;
  kind: 'band' | 'rewind' | 'tile' | 'teleport' | 'spawnRing';
  rule: GlitchRule;
  telegraphStart: number;       // 창 기준 프레임
  resolveStart: number;
  resolveEnd: number;
  geometry: { x: number; y: number; w?: number; h?: number; r?: number; path?: [number, number][] };
}

interface GlitchProgram {
  difficulty: Difficulty;
  stage: number;
  windowFrames: number;
  card: { rule: GlitchRule; text: string; shownFrom: number; shownTo: number; second?: GlitchRule };
  units: GlitchUnit[];
  hash: string;                 // 결정론 비교
}
```

- `hash`는 시간표의 바이트 해시. 같은 입력 → 같은 해시를 테스트로 고정.
- 판정 함수는 **그 프레임의 유닛 상태**만 보고 판단한다(렌더 상태 참조 금지).

---

## 4. 테스트 계획 (단계별 종료 조건)

| 단계 | 산출물 | 종료 조건 |
| --- | --- | --- |
| **G-S0** 엔진·시간표 | `glitchBoss.ts` + `tests/glitchBoss.test.ts` | 난이도×단계 **20표** 생성 · F-1~F-10 위반 0 · `Math.random` 0 · 해시 결정론 · 카드-규칙 1:1 검사 통과 |
| **G-S1** 렌더 | `glitchRender.ts` + 오프스크린 하네스 | 예고·판정 좌표 일치(±1px) · 왜곡 레이어가 탄·플레이어·예고에 미적용(픽셀 비교) · **런타임 테스트**(왜곡 on/off 두 번 렌더해 판정 오브젝트 레이어 픽셀 해시 동일) · 깜빡임 3Hz 미만 |
| **G-S2** 자동 회피 | `scripts/glitchDodge.ts` | 대표 시작 5곳 × 4구간 생존 · 4px 격자 40px 미만 0프레임 · G6 허용 쌍 전수 |
| **G-S3** 전투 통합 | `GlitchBattle.tsx` | 보스 선택·인트로·4단계·반격·승패·기록 · Playwright 진입→승리→일시정지→복귀 · 콘솔 0 · DB 쓰기 0 |
| **G-S4** 사운드·연습 | SFX·BGM·연습 모드 | 기기 청취(사람) · 연습 진입 검증 |
| **G-S5** 문서·검수 | 보고서 | 4구분 보고 · 미검증 별도 표 · GPT 검수 |

- **G-S0에서 실패하면 설계를 임의로 완화하지 않고** 원인·수정안을 문서에 남긴다(기존 규칙).

---

## 5. 화면 왜곡 구현 방식 (구조로 분리)

| 레이어 | 내용 | 판정 영향 |
| --- | --- | --- |
| 배경 레이어 | 스캔라인·노이즈·색 어긋남 | 없음 |
| 보스 실루엣 레이어 | 파편 지터·프레임 어긋남 | 없음 |
| **예고 레이어** | 카드·띠·원·타일 테두리 | **왜곡 금지** |
| **판정 오브젝트 레이어** | 탄환·플레이어·폭발 | **왜곡 금지** |
| HUD 레이어 | 테두리만 왜곡 가능, 숫자·하트는 정상 | 없음 |

- 렌더 함수에 `distortion: boolean` 인자를 두고, **예고·판정 오브젝트는 그 인자를 무시**하도록 시그니처로 강제한다(실수로 왜곡이 섞이지 않게).
- 화면 전체 플래시는 **2f 이하**, 1초에 3회 이상 깜빡이지 않는다.

---

## 6. 브랜치·작업 트리 전략

| 항목 | 계획 |
| --- | --- |
| 시작 시점 | **Mirror S5-B 완료 후** `main`에서 새 브랜치(`glitch-design`) |
| 이유 | `mirror-design`을 재사용하면 미러 머지 전후 커밋이 섞인다(브랜치 하나에 한 보스 원칙) |
| 작업 트리 | `/workspace/BBS_glitch` (신규). `BBS_boss_work`·`BBS_preview_fix`·`BBS_chrono` 무접촉 |
| 버전 | 착수 시 `Beta 5.0.x` 유지, Glitch 배포 시 **`Beta 6.0.0`**(신규 보스 = MAJOR) |
| 배포 | 별도 승인. 그 전까지 푸시·PR·배포 0건 |

---

## 7. 위험과 완화

| 위험 | 완화 |
| --- | --- |
| 왜곡 연출이 판독을 방해 | 레이어 분리 + 픽셀 비교 테스트 + 사람 판독(G-S4) |
| 카드 문구와 실제 규칙 불일치 | 카드-규칙 1:1 테스트, 문구 해시 고정 |
| G6 조합이 손계산으로 통과해 보이나 실제로 막힘 | G-S2 하네스 전에는 **통과 표기 금지** |
| 규칙 카드가 많아 읽기 부담 | 7장 상한, 첫 등장은 단독·정지, 사람 검증에서 줄일 수 있음 |
| 기존 보스 회귀 | 엔진 파일 무접촉 + 전체 테스트 4,670건 기준선 유지 |
| Mirror와 동시 진행으로 QA 분산 | **Mirror S5-B 완료 전 Glitch 코드 착수 금지**(GPT 지시) |

---

## 8. 다음 단계

1. G0~G3 GPT 검수 → v1 확정(열린 질문 6개 결정).
2. Mirror S5-A·S5-B·사람 플레이 완료.
3. Glitch S0 착수 승인 → 코드.
4. **지금은 문서만.**
