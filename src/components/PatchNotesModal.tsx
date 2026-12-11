import { useEffect } from 'react';
import { X, ScrollText, Sparkles, Wrench, ShieldCheck } from 'lucide-react';

type PatchEntry = {
  version: string;
  date: string;
  title: string;
  tag: string;
  icon: typeof Sparkles;
  changes: string[];
};

const PATCHES: PatchEntry[] = [
  {
    version: 'Beta 4.2.8',
    date: '2026.12.11',
    title: '기어 나이트 — 검격 4웨이브 간격 보장',
    tag: '공정성 개선',
    icon: ShieldCheck,
    changes: [
      '검격이 4번 연속으로 나오는 단계에서 위험 띠가 서로 붙어 버리던 문제를 고쳤습니다. 위치를 무작위로 12번 뽑아 65px 간격을 확인하고 실패하면 마지막 후보를 그대로 썼기 때문에, 절반이 넘는 판에서 띠가 겹쳐 피할 틈이 없었습니다. 플레이어가 벽 쪽에 있을 때는 85%까지 겹쳤습니다.',
      '이제 검격이 나올 범위를 미리 나눠 두고 한 웨이브씩 배치합니다. 어떤 판에도 이웃한 검격 중심이 65px 이상 떨어져, 위험 띠 사이에 최소 12px의 빈틈이 생깁니다(강화 2연타 검격은 85px).',
      '세로 검격은 지금처럼 플레이어를 조준하되, 벽에 붙어 있어도 조준 범위가 좁아지지 않습니다. 4개가 한 곳에 몰리지 않고 화면 폭 쪽으로 퍼집니다.',
      '판마다 같은 모양이 나오지 않도록 간격과 위치를 매번 새로 뽑습니다. 검격의 판정 범위·띠 두께·발사 순서(위치 오름차순, 36+12i)·예고 시간은 그대로입니다.',
    ],
  },
  {
    version: 'Beta 4.2.7',
    date: '2026.12.11',
    title: '기어 나이트 — 복합 단계 기어 던지기 복구',
    tag: '버그 수정',
    icon: Wrench,
    changes: [
      '기어 던지기와 톱니가 함께 나오는 단계(무한모드 2사이클 2·3단계, 3사이클 1·3·4단계, 4사이클 3단계)에서 던지는 기어가 거의 나오지 않던 문제를 고쳤습니다. 화면에 남은 개체를 세는 상한(16개)이 같은 배열에 섞여 있는 톱니 탄환까지 세고 있어서, 톱니 한 묶음만으로 상한이 차 던지기가 통째로 막혔습니다.',
      '이제 상한은 실제로 던진 기어만 셉니다. 같은 단계에서 한 창에 2~6개만 나오던 던지기 기어가 12~40개로 늘어 설계대로 나옵니다(억제 6회 → 0회).',
      '톱니의 생성·충돌·피해·수명, 회전기어, 검격의 배치·판정 폭·발사 순서·예고, 난이도 표는 그대로입니다.',
      '그만큼 복합 단계의 압박이 세졌습니다. 특히 2사이클 3단계·3사이클 3단계는 기어와 검격이 같이 오므로 실제 플레이 체감을 확인해 주세요.',
    ],
  },
  {
    version: 'Beta 4.2.6',
    date: '2026.12.11',
    title: '보이드 최종 폭주 — 특이점 붕괴 폭발 복구',
    tag: '버그 수정',
    icon: Wrench,
    changes: [
      '폭주 1·4·5구간에서 특이점 붕괴가 예고만 반복하고 폭발하지 않던 문제를 고쳤습니다. 특히 "마지막 붕괴" 구간(5구간)에 공격이 0발이었습니다.',
      '붕괴 재발동 간격에 하한 121f(약 2초)를 두어, 2초 차지가 끝나 폭발이 나간 뒤에 다음 차지가 시작합니다. 폭주 1·4·5구간 모두 구간 시작 2초 지점에서 붕괴 폭발 1회가 나갑니다.',
      '차지 시간 2초, 폭발 탄환 수·속도·안전 통로, 폭주 구간 길이(4/6/6.9/3/3초), 다른 패턴과 폭주 수치, 불가능 1~4단계 타이밍은 그대로입니다.',
      '붕괴 폭발 탄환은 화면 밖으로 나가면 사라지므로 구간이 바뀔 때 함께 정리됩니다. 폭주 4구간에는 궤도 탄막과 붕괴가 같이 나옵니다.',
    ],
  },
  {
    version: 'Beta 4.2.5',
    date: '2026.12.11',
    title: '보이드 공간 압축 — 0.5초 예고 추가(폭주 22.9초)',
    tag: '공정성 개선',
    icon: ShieldCheck,
    changes: [
      '공간 압축이 시작되기 전 0.5초 동안 호박색 예고 테두리와 안쪽으로 미는 화살표가 표시됩니다. 예고 중에는 안전 영역이 그대로이고 피해도 들어오지 않습니다.',
      '예고가 끝나면 기존과 같이 수축 3.2초 → 유지 2초 → 확장 1.2초가 이어집니다. 압축 한 번은 6.9초, 재발동 주기는 대부분 난이도에서 7초에서 7.5초로 0.5초 늘어납니다.',
      '최종 폭주 3구간은 예고 30f를 포함한 414f가 되어 폭주 전체가 22.4초에서 22.9초로 늘어납니다. 전 패턴 구간과 마지막 붕괴 구간의 시작이 0.5초씩 뒤로 밀립니다.',
      '폭주 HUD는 예고 2초를 "폭주 준비", 실제 공격 시간을 "폭주"로 나눠 표시해 숫자가 무엇을 뜻하는지 헷갈리지 않게 했습니다. 불가능 안내 문구도 22.9초로 맞췄습니다.',
      '압축 깊이(최대 0.6), 판정 기준·0.9초 유예·피해량, 탄환 생성·속도, 단계별 패턴 구성은 모두 그대로입니다.',
    ],
  },
  {
    version: 'Beta 4.2.4',
    date: '2026.12.11',
    title: '보이드 최종 폭주 — 압축 구간 완결(22초 → 22.4초)',
    tag: '버그 수정',
    icon: Wrench,
    changes: [
      '폭주 3구간(공간 압축+중력 반전)을 6초에서 6.4초로 늘려, 수축 3.2초 → 유지 2초 → 확장 1.2초를 구간 안에서 끝까지 마치게 했습니다.',
      '구간이 끝날 때 안전 영역 경계가 반폭 192px에서 끊기고 다음 구간 시작과 함께 240px로 48px 튀던 현상이 사라졌습니다. 이제 경계는 최대 2px/프레임으로만 움직입니다.',
      '폭주 전체 길이는 22초에서 22.4초로 0.4초 늘어납니다. 전 패턴 구간과 마지막 붕괴 구간의 시작이 각각 16.4초·19.4초로 0.4초씩 뒤로 밀립니다.',
      '다른 4개 구간의 길이, 패턴 구성, 압축 깊이, 판정·유예·피해량, 탄환 생성·속도, 단계 구성은 모두 그대로입니다.',
      '불가능 난이도 안내 문구도 "22.4초"로 맞췄습니다.',
    ],
  },
  {
    version: 'Beta 4.2.3',
    date: '2026.12.11',
    title: '보이드 공간 압축 — 재발동 주기 복원(6.4초 → 7초)',
    tag: '버그 수정',
    icon: Wrench,
    changes: [
      '공간 압축이 확장 도중에 다시 시작되던 문제를 고쳤습니다. 이제 수축 3.2초 → 유지 2초 → 확장 1.2초 → 숨 고르기 0.6초, 7초 주기로 돌아갑니다.',
      '난이도가 높을수록 압축이 끝나기 전에 다시 시작되어 안전 영역이 한 프레임에 크게 벌어지던(최대 143px) 현상이 사라졌습니다. 경계는 언제나 부드럽게 움직입니다.',
      '압축이 공격 창 전체를 채우던 "상시 압축"이 "주기 압박"으로 바뀝니다. 어려움·불가능·무한모드에서 압축과 압축 사이에 잠깐 숨 돌릴 틈이 생깁니다.',
      '압축의 최대 깊이, 영역 밖 0.9초 유예와 피해량, 탄환 생성·속도, 단계별 패턴 구성은 모두 그대로입니다.',
      '연습(공간 압축)의 체감과 수치는 변경 전과 같습니다.',
    ],
  },
  {
    version: 'Beta 4.2.2',
    date: '2026.12.11',
    title: '기어 나이트 검격 — 발광·두께로 타격감 강화',
    tag: '연출 개선',
    icon: Sparkles,
    changes: [
      '검격이 나갈 때 검흔이 굵게 팽창했다가 가늘어지며 사그라듭니다. 청백 광륜·은백 몸통·하얀 심이 여러 겹으로 겹쳐 "베고 지나간" 두께가 보입니다.',
      '발사 순간에는 위험 띠 안쪽이 3프레임 동안 하얗게 번쩍이고, 칼날이 쓸고 간 앞단이 흰 절단면과 스파크로 스쳐 지나갑니다.',
      '예고는 얇은 점선 경고선으로 바꿨습니다. 예고와 발사가 한눈에 구분됩니다.',
      '검흔은 아레나 중앙 쪽이 가장 두껍고 양 끝이 날카롭게 빠집니다. 두께는 위험 띠 경계(±폭/2) 안쪽까지만 차서 실제 판정보다 넓어 보이지 않습니다.',
      '강화 검격과 2연타도 같은 언어를 씁니다. 2연타의 두 번째는 첫 검흔이 남은 축 위로 세워진 톱니가 밀려옵니다.',
      '공격 방향·위치·폭·판정·타이밍·공격 수는 모두 그대로입니다(연출만 변경).',
    ],
  },
  {
    version: 'Beta 4.2.1',
    date: '2026.12.11',
    title: '기어 나이트 검격 — 참격 흔적 연출',
    tag: '연출 개선',
    icon: Sparkles,
    changes: [
      '기어 나이트 검격이 칼을 그리는 대신 세워진 검이 화면을 베고 지나간 직선 참격 흔적으로 바뀌었습니다. 은백색 중심선, 얇은 청백 잔광, 발동 순간의 섬광과 짧은 빛 입자가 남습니다.',
      '참격선은 판정 띠의 중심축과 정확히 겹칩니다. 위험 띠의 두께와 경계선은 4.2.0 그대로이고, 판정은 띠 경계에서 몸 반지름(7px)만큼 더 바깥까지 닿습니다.',
      '칼날·손잡이·기어 문장을 그리지 않습니다. 예고 단계에서는 지나갈 참격선과 남은 시간 금지표만 보여 줍니다.',
      '강화 검격과 2연타도 같은 언어를 쓰며, 2연타의 두 번째는 기존처럼 톱니가 따라갑니다. 공격 방향·위치·폭·판정·타이밍·공격 수는 모두 그대로입니다.',
    ],
  },
  {
    version: 'Beta 4.2.0',
    date: '2026.12.11',
    title: '판정 경계 정합 · 회전기어 통로 · 무한모드 곡선',
    tag: '난이도 조정',
    icon: Wrench,
    changes: [
      '기어 나이트 검격 판정에 플레이어 크기를 반영했습니다. 다른 공격(기어·회전기어)과 같은 기준이 되어, 검격 띠에 몸이 닿으면 이제 피격됩니다. 띠 폭을 그만큼 줄여 체감 난이도 상승은 작게 묶었습니다(판정 반폭 쉬움 38.5 / 보통 31.5 / 어려움·불가능 26.5 / 강화·2연타 23.5px).',
      '회전기어의 안전 통로 계산을 바로잡았습니다. 예전에는 이빨 안쪽으로 조금 들어가도 피격되지 않았고, 불가능 4단계처럼 통로를 넓힌 설정에서는 오히려 화면 전체가 피격이었습니다. 이제 화면에 그려진 통로와 실제로 지나갈 수 있는 구간이 같습니다.',
      '안전 통로 폭을 난이도별로 다시 정했습니다(쉬움 60° / 보통 50° / 어려움 39° / 불가능 45° / 불가능 4단계 50°, 전체 폭 기준). 실제 통과 가능 폭은 39.5 / 30.5 / 20.3 / 26.3 / 31.3°입니다.',
      '강화 검격의 두 번째 묶음이 재시작 때 첫 묶음과 같은 프레임에 몰려 나오던 문제를 고쳤습니다. 이제 모든 묶음이 138프레임(약 2.3초) 간격을 지킵니다. 공격 창당 검격 일정은 36개에서 30개로 줄었습니다.',
      '보이드 무한모드의 흡인력과 공간 압축이 1사이클부터 최대치에 붙어 있던 것을 바로잡았습니다. 이제 1사이클은 불가능 난이도와 같은 값에서 시작해 12사이클까지 오르고, 13사이클부터는 12사이클 최대치를 그대로 씁니다. 4단계 압축은 단계 배율 때문에 예전처럼 최대치입니다.',
      '강화 검격 2연타의 톱니를 10% 작게 그려 위험 띠 경계선과 여백을 두었습니다. 판정·이동·회전·발사 타이밍은 그대로입니다.',
    ],
  },
  {
    version: 'Beta 4.1.2',
    date: '2026.12.11',
    title: '전투 전환 일시정지·안전 통로 표시 정합',
    tag: '버그 수정',
    icon: Wrench,
    changes: [
      '단계·사이클 전환 연출 중에 다른 탭에 다녀와도 이제 정지 화면이 뜹니다. 복귀 후 계속하기를 누르면 남은 전환 시간만 기다린 뒤 다음 공격이 시작됩니다(기어 나이트·보이드).',
      '크로노 일반·불가능 모드에서 반격 후 대기 중 탭을 떠나면, 정지 화면이 사라지고 생존 시간이 멈추던 문제를 고쳤습니다. 이제 대기하던 다음 공격은 복귀 후 남은 시간만큼만 기다렸다가 시작합니다.',
      '전투 화면을 떠난 뒤에도 예약된 다음 공격이 실행되던 문제를 크로노에도 적용해 정리했습니다.',
      '보이드 특이점 붕괴의 파란 안전 통로가 실제 탄환 제외 범위보다 1° 넓게 그려지던 것을 바로잡았습니다. 이제 화면에 그려진 통로와 탄환이 생기지 않는 구간이 정확히 같습니다(탄환 수·판정·난이도 불변).',
      '전투 규칙·판정·난이도는 그대로입니다.',
    ],
  },
  {
    version: 'Beta 4.1.1',
    date: '2026.12.11',
    title: '크로노 탄환 · 기어 나이트 검격 연출',
    tag: '연출 개선',
    icon: Sparkles,
    changes: [
      '크로노 탄환 4종(시곗바늘·기어·중탄·모래 결정)의 모양을 서로 확실히 구분되게 다시 그렸습니다. 어두운 테두리를 둘러 밝은 화면에서도 실루엣이 또렷합니다.',
      '기어 나이트 기본 검격은 위험한 띠 안에 칼날을 미리 보여 주고, 발사 순간 칼이 시작 쪽에서 끝 쪽으로 쓸고 지나갑니다. 기사도 검을 들어 올렸다가 내리칩니다.',
      '강화 검격 2연타는 첫 번째가 칼로 베어내고, 두 번째는 세워진 톱니들이 칼자국을 따라 굴러 지나가는 연출로 구분했습니다.',
      '연출만 바꿨습니다. 공격 범위·판정·피해량·공격 타이밍·난이도는 이전과 같습니다.',
    ],
  },
  {
    version: 'Beta 4.1.0',
    date: '2026.12.11',
    title: '크로노 무한모드 사이클 · 히든 업적',
    tag: '신규 콘텐츠',
    icon: Sparkles,
    changes: [
      '크로노 무한모드를 기어 나이트처럼 4단계 사이클 구조로 바꿨습니다. 4단계를 넘기면 시간이 역행해 다음 사이클 1단계로 이어집니다.',
      '사이클당 반격은 한 번(3단계 직후)이며, 반격을 놓쳐도 사이클은 그대로 진행됩니다.',
      '1~12사이클에 사이클별 공격 조합·창 길이·웨이브 간격을 적용했고, 13사이클 이후에도 생존이 이어집니다.',
      '12사이클 4단계를 버티면 12클리어로 기록됩니다(무한모드는 계속 진행됩니다).',
      '히든 업적 3종을 추가했습니다: 크로노 「시간의 틈새」, 기어 나이트 「완벽한 톱니바퀴」, 보이드 「사건의 지평선」.',
      '업적은 이 기기에만 저장되며, 해금된 업적은 결과 화면과 타이틀 화면에 표시됩니다.',
      '기존 최고 생존 기록은 그대로 보존되며, 예전 크로노 기록은 `N사이클 4단계 · 구 기준`으로 표시됩니다.',
    ],
  },
  {
    version: 'Beta 4.0.3',
    date: '2026.12.11',
    title: '전투 전환 중 이탈 처리·타이머 정리',
    tag: '버그 수정',
    icon: Wrench,
    changes: [
      '무한모드 단계·사이클 전환 연출 중에 타이틀 버튼을 누르면 확인 없이 바로 나가던 문제를 고쳤습니다. 이제 전투 중과 똑같이 한 번 더 눌러야 나갑니다(기어 나이트·보이드).',
      '전환 중 타이틀로 나간 뒤에도 예약된 다음 공격이 실행되어 효과음·공격 생성이 남아 있던 문제를 고쳤습니다. 화면을 떠날 때 예약 타이머를 모두 정리합니다(기어 나이트·보이드).',
      '전투 규칙·판정·난이도는 그대로입니다.',
    ],
  },
  {
    version: 'Beta 4.0.2',
    date: '2026.12.11',
    title: '보스 기록 DB 확장성 개선',
    tag: '시스템 개선',
    icon: ShieldCheck,
    changes: [
      '새 보스를 추가할 때마다 DB의 보스 ID 허용 목록을 수정해야 했던 구조를 개선했습니다.',
      'DB는 소문자 영문자로 시작하는 1~32자의 영문 소문자·숫자·밑줄 ID 형식을 검사합니다.',
      '기존 크로노·기어 나이트·보이드 전투 기록 147건을 그대로 보존했습니다.',
      '새 보스 추가 시 게임 코드의 BossId 등록과 보스 구현·기록 연결은 여전히 필요하지만, DB CHECK 제약조건 마이그레이션은 반복하지 않아도 됩니다.',
    ],
  },
  {
    version: 'Beta 4.0.1',
    date: '2026.12.11',
    title: '보이드 궤도 탄막 속도 수정',
    tag: '버그 수정',
    icon: Wrench,
    changes: [
      '궤도 탄막의 중심점이 비정상적으로 빠르게 튕겨 다니던 문제를 고쳤습니다.',
      '중심점 이동 속도와 벽 반사 속도를 정상 수치(초당 약 39px)로 되돌리고, 화면 밖으로 나가지 않게 했습니다.',
      '탄막의 회전 속도와 풀려나는 방식, 피격 판정은 그대로입니다.',
    ],
  },
  {
    version: 'Beta 4.0.0',
    date: '2026.12.11',
    title: '새 보스 「보이드」 등장',
    tag: '신규 보스',
    icon: Sparkles,
    changes: [
      '3번째 보스 「공허의 지배자 보이드」를 추가했습니다. 중력과 공간을 비트는 전투입니다.',
      '특이점 붕괴·중력 반전·궤도 탄막·공간 압축의 네 가지 고유 패턴을 사용합니다.',
      '쉬움·보통·어려움·불가능·무한모드를 지원하며, 불가능은 4단계 후 22초 특이점 폭주가 이어집니다.',
      '보이드 전용 배경음악과 효과음(흡인·붕괴·반전·압축·폭주)을 추가했습니다.',
      '보이드 일반·불가능 전투 기록은 서버 DB에도 저장되며, 개인 최고 기록은 기기에 별도로 저장됩니다.',
    ],
  },
  {
    version: 'Beta 3.13.0',
    date: '2026.12.11',
    title: '기어 나이트 무한모드 개선',
    tag: '전투 개선',
    icon: Sparkles,
    changes: [
      '무한모드에 사이클별 난이도 곡선과 단계별 효과를 적용했습니다.',
      '기존 공격 패턴을 조합·변형해 오래 생존할수록 전투 양상이 달라집니다.',
    ],
  },
  {
    version: 'Beta 3.12.0',
    date: '2026.12.11',
    title: '무한모드 기록 시스템 개선',
    tag: '시스템',
    icon: ShieldCheck,
    changes: [
      '무한모드 최고 생존 기록을 저장하고 타이틀과 전투 화면에서 확인할 수 있습니다.',
      '생존 시간은 실제 벽시계가 아닌 게임 진행 프레임을 기준으로 계산합니다.',
      '무한모드 기록을 일반 전투 기록과 분리했습니다.',
      '연습모드는 기록을 저장하지 않으며, 무한모드 도중 나가면 기록이 저장되지 않는다는 안내를 추가했습니다.',
    ],
  },
  {
    version: 'Beta 3.11.1',
    date: '2026.12.10',
    title: '기어 나이트 전투 연출 개선',
    tag: '전투 개선',
    icon: Wrench,
    changes: [
      '기어 대검의 형태와 가독성을 개선했습니다.',
      '던지는 기어에 금속 질감과 이동 흔적을 추가했습니다.',
      '회전기어의 톱니와 안전 구역 표시를 더 명확하게 다듬었습니다.',
      '검격 경고선과 공격 효과의 시인성을 개선했습니다.',
    ],
  },
];

export default function PatchNotesModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="patch-notes-title"
        className="flex max-h-[min(82vh,760px)] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-amber-400/30 bg-slate-900 shadow-[0_24px_80px_rgba(0,0,0,0.65)]"
      >
        <header className="flex items-center justify-between border-b border-amber-500/15 bg-slate-900/95 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/30 bg-amber-500/10">
              <ScrollText className="h-5 w-5 text-amber-300" />
            </div>
            <div className="text-left">
              <h2 id="patch-notes-title" className="text-lg font-black tracking-wide text-amber-100">패치노트</h2>
              <p className="text-[11px] tracking-[0.16em] text-slate-500">CLOCK TOWER · UPDATE HISTORY</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="패치노트 닫기"
            className="rounded-lg border border-slate-700 p-2 text-slate-400 transition-colors hover:border-amber-400/50 hover:text-amber-200"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="overflow-y-auto px-4 py-4 sm:px-5">
          <div className="mb-4 rounded-xl border border-amber-400/20 bg-amber-500/[0.06] px-4 py-3 text-left">
            <p className="text-xs font-bold text-amber-300">업데이트 소식</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">CLOCK TOWER의 최근 변경 사항을 확인하세요. 최신 업데이트가 위에 표시됩니다.</p>
          </div>

          <div className="space-y-4">
            {PATCHES.map((patch, index) => {
              const Icon = patch.icon;
              return (
                <article key={patch.version} className="relative rounded-xl border border-slate-700/80 bg-slate-950/55 p-4 text-left">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-500/20 bg-amber-500/[0.08]">
                      <Icon className="h-4 w-4 text-amber-300" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-black text-amber-200">{patch.version}</span>
                        {index === 0 && <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">{patch.tag}</span>}
                        {index !== 0 && <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] text-slate-400">{patch.tag}</span>}
                      </div>
                      <h3 className="mt-1 text-sm font-bold text-slate-100">{patch.title}</h3>
                      <p className="mt-1 text-[11px] text-slate-500">{patch.date}</p>
                    </div>
                  </div>
                  <ul className="mt-3 space-y-2 border-t border-slate-800 pt-3">
                    {patch.changes.map((change) => (
                      <li key={change} className="flex gap-2 text-xs leading-relaxed text-slate-300">
                        <span className="mt-0.5 text-amber-400">•</span>
                        <span>{change}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              );
            })}
          </div>
          <p className="pb-1 pt-4 text-center text-[10px] text-slate-600">이전 업데이트 내역은 새 패치가 추가될 때마다 계속 누적됩니다.</p>
        </div>
      </section>
    </div>
  );
}
