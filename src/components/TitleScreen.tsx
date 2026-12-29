import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Clock, Swords, History, Leaf, Flame, Cog, ChevronRight, Settings as SettingsIcon } from 'lucide-react';
import type { AttackKind, BossId } from '../game/types';
import { fetchRecords, type TowerRecord } from '../lib/records';
import { sfx, sound } from '../game/sound';
import BossPortrait from './BossPortrait';
import SettingsModal from './SettingsModal';
import PatchNotesModalLoader from './PatchNotesModalLoader';
import type { GearAttackKind } from '../game/gearKnight';
import type { VoidPattern } from '../game/voidBoss';
import { MIRROR_ATTACK_LABEL, MIRROR_PRACTICE_PATTERNS, type MirrorAttackId } from '../game/mirrorTitleMeta';
import {
  formatDuration,
  formatReach,
  toLaunch,
  type BattleLaunch,
  type DifficultyOption,
} from '../game/modes';
import { bestSaveStateLabel, getBestRecord, loadBestRecords, subscribeBestRecords, type BestEntry } from '../lib/bestRecords';
import { achievementName, achievementSaveLimitHint, achievementSaveStateLabel, loadAchievements, subscribeAchievements, unlockedAchievements, type AchievementUnlock } from '../lib/achievements';
import StorageLimitNotice from './StorageLimitNotice';

const GEAR_PRACTICE_PATTERNS: { value: GearAttackKind; label: string; desc: string }[] = [
  { value: 'throw', label: '기어 던지기', desc: '던지고 되돌아오는 기어' },
  { value: 'slash', label: '검격', desc: '순서대로 이어지는 검격' },
  { value: 'rotor', label: '회전기어', desc: '회전하며 이동하는 거대 기어' },
  { value: 'chain', label: '기어 톱니', desc: '연쇄적으로 발동하는 기어' },
];

const CHRONO_PRACTICE_PATTERNS: { value: AttackKind; label: string; desc: string }[] = [
  { value: 'hands', label: '시곗바늘', desc: '양쪽에서 날아오는 시계 탄환' },
  { value: 'radial', label: '방사형 탄막', desc: '크로노를 중심으로 퍼지는 탄환' },
  { value: 'hourglass', label: '모래시계', desc: '방향이 바뀌는 모래 탄환' },
  { value: 'blades', label: '검격 레이저', desc: '경고선 이후 이어지는 레이저' },
];

const VOID_PRACTICE_PATTERNS: { value: VoidPattern; label: string; desc: string }[] = [
  { value: 'collapse', label: '특이점 붕괴', desc: '수축하는 링과 4방향 충격파' },
  { value: 'flip', label: '중력 반전', desc: '방향이 뒤집히는 중력장' },
  { value: 'orbit', label: '궤도 탄막', desc: '특이점을 돌다 풀려나는 탄환' },
  { value: 'compress', label: '공간 압축', desc: '좁아지는 안전 영역' },
];

const MIRROR_PRACTICE: { value: MirrorAttackId; label: string; desc: string }[] = MIRROR_PRACTICE_PATTERNS.map((id) => ({
  value: id,
  label: MIRROR_ATTACK_LABEL[id].name,
  desc: MIRROR_ATTACK_LABEL[id].desc,
}));

const DIFFICULTIES: { value: DifficultyOption; label: string; desc: string; icon: typeof Leaf }[] = [
  { value: 'easy', label: '쉬움', desc: '4단계 · 느린 탄막', icon: Leaf },
  { value: 'normal', label: '보통', desc: '4단계 · 기본 패턴', icon: Swords },
  { value: 'hard', label: '어려움', desc: '4단계 · 복합 패턴', icon: Flame },
];

const CHRONO_DIFFICULTIES: { value: DifficultyOption; label: string; desc: string; icon: typeof Leaf }[] = [
  ...DIFFICULTIES,
  { value: 'impossible', label: '불가능', desc: '4단계 후 · 최종 폭주', icon: Flame },
  { value: 'endless', label: '무한', desc: '생존 시간 기록', icon: Clock },
];

const GEAR_DIFFICULTIES: { value: DifficultyOption; label: string; desc: string; icon: typeof Leaf }[] = [
  ...DIFFICULTIES,
  { value: 'impossible', label: '불가능', desc: '4단계 후 · 최종 폭주', icon: Flame },
  { value: 'endless', label: '무한', desc: '생존 시간 기록', icon: Clock },
];

const VOID_DIFFICULTIES: { value: DifficultyOption; label: string; desc: string; icon: typeof Leaf }[] = [
  ...DIFFICULTIES,
  { value: 'impossible', label: '불가능', desc: '4단계 후 · 특이점 폭주', icon: Flame },
  { value: 'endless', label: '무한', desc: '생존 시간 기록', icon: Clock },
];

const MIRROR_DIFFICULTIES: { value: DifficultyOption; label: string; desc: string; icon: typeof Leaf }[] = [
  ...DIFFICULTIES,
  { value: 'impossible', label: '불가능', desc: '4단계 · 복제 겹침', icon: Flame },
  { value: 'endless', label: '무한', desc: '생존 시간 기록', icon: Clock },
];

const BOSSES: Record<BossId, { title: string; name: string; en: string; description: string; difficulties: typeof DIFFICULTIES }> = {
  chrono: {
    title: '시계탑의 관리자',
    name: '크로노',
    en: 'Chrono',
    description: '시계탑 꼭대기에서 시간을 지배하는 관리자, 크로노.',
    difficulties: CHRONO_DIFFICULTIES,
  },
  gearknight: {
    title: '기계 탑의 수호자',
    name: '기어 나이트',
    en: 'Gear Knight',
    description: '거대 기어 검을 휘두르는 기계 기사, 기어 나이트.',
    difficulties: GEAR_DIFFICULTIES,
  },
  void: {
    title: '공허의 지배자',
    name: '보이드',
    en: 'Void',
    description: '중력과 공간을 비트는 특이점의 주인, 보이드.',
    difficulties: VOID_DIFFICULTIES,
  },
  mirror: {
    title: '거울의 수호자',
    name: '미러',
    en: 'Mirror',
    description: '앞선 수호자의 문법을 되풀이하는 거울 속의 주인, 미러.',
    difficulties: MIRROR_DIFFICULTIES,
  },
};

export default function TitleScreen({
  initialBoss = 'chrono',
  initialOption = 'normal',
  onStart,
  onBossSelect,
  onStartIntent,
}: {
  initialBoss?: BossId;
  initialOption?: DifficultyOption;
  onStart: (launch: BattleLaunch) => void;
  /** 현재 선택된 보스가 바뀔 때 알려 준다(선택 보스 사전 로딩용, CMD-20261224-004). */
  onBossSelect?: (boss: BossId) => void;
  /** 도전 버튼에 명확한 진입 입력(포인터다운·터치·Enter/Space·포커스)이 들어온 순간 알려 준다(실험 A, CMD-20261224-014). */
  onStartIntent?: (boss: BossId) => void;
}) {
  const [records, setRecords] = useState<TowerRecord[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [difficulty, setDifficulty] = useState<DifficultyOption>(initialOption);
  const [bestChrono, setBestChrono] = useState<BestEntry | null>(null);
  const [bestGear, setBestGear] = useState<BestEntry | null>(null);
  const [bestVoid, setBestVoid] = useState<BestEntry | null>(null);
  const [bestMirror, setBestMirror] = useState<BestEntry | null>(null);
  const [localVoid, setLocalVoid] = useState<BestEntry[]>([]);
  const [bestNotice, setBestNotice] = useState<string | null>(null);
  // 영구 커밋 전에는 '저장 대기/이 탭에만 보관'을 보여 주고, 커밋이 끝나면 사라진다.
  const [bestSaveHint, setBestSaveHint] = useState<string | null>(null);
  // 해금된 히든 업적(획득 전에는 아무것도 노출하지 않는다)
  const [hiddenUnlocks, setHiddenUnlocks] = useState<AchievementUnlock[]>([]);
  const [achSaveHint, setAchSaveHint] = useState<string | null>(null);
  // 영구 저장 전 한계 안내(업적을 획득한 탭을 닫기 전에 저장이 완료되어야 함 — CMD-20261225-026 조건 2①)
  const [achSaveLimitHint, setAchSaveLimitHint] = useState<string | null>(null);
  const [showBossSelect, setShowBossSelect] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showPatchNotes, setShowPatchNotes] = useState(false);
  // 패치노트 모달은 동적 import 청크로 분리한다(CMD-20261225-002). 재시도 횟수·실패 여부로 lazy 컴포넌트를 새로 만든다.
  const [patchNotesAttempt, setPatchNotesAttempt] = useState(0);
  const [patchNotesFailed, setPatchNotesFailed] = useState(false);
  const patchNotesTriggerRef = useRef<HTMLButtonElement>(null);
  const openPatchNotes = useCallback(() => {
    if (patchNotesFailed) {
      setPatchNotesFailed(false);
      setPatchNotesAttempt((n) => n + 1);
    }
    setShowPatchNotes(true);
  }, [patchNotesFailed]);
  const closePatchNotes = useCallback(() => setShowPatchNotes(false), []);
  const retryPatchNotes = useCallback(() => {
    setPatchNotesFailed(false);
    setPatchNotesAttempt((n) => n + 1);
  }, []);
  const markPatchNotesFailed = useCallback(() => setPatchNotesFailed(true), []);
  const [showPracticeSelect, setShowPracticeSelect] = useState(false);
  const [selectedPracticePattern, setSelectedPracticePattern] = useState<GearAttackKind | AttackKind | VoidPattern | MirrorAttackId>('throw');
  // Mirror 연습 전용 진입 선택(단계·무한 사이클·반격 타이밍).
  const [mirrorStage, setMirrorStage] = useState<0 | 1 | 2 | 3 | 4>(0);
  const [mirrorCycle, setMirrorCycle] = useState(0);
  const [mirrorCounterOnly, setMirrorCounterOnly] = useState(false);
  const [mirrorRampagePractice, setMirrorRampagePractice] = useState(false);
  const [selectedPracticeBoss, setSelectedPracticeBoss] = useState<BossId>('gearknight');
  const practicePatterns = selectedPracticeBoss === 'chrono'
    ? CHRONO_PRACTICE_PATTERNS
    : selectedPracticeBoss === 'void'
      ? VOID_PRACTICE_PATTERNS
      : selectedPracticeBoss === 'mirror' ? MIRROR_PRACTICE : GEAR_PRACTICE_PATTERNS;
  const defaultPracticePattern = (id: BossId): GearAttackKind | AttackKind | VoidPattern | MirrorAttackId =>
    id === 'chrono' ? 'hands' : id === 'void' ? 'collapse' : id === 'mirror' ? 'C1' : 'throw';
  const [selectedBoss, setSelectedBoss] = useState<BossId>(initialBoss);
  const boss = BOSSES[selectedBoss];

  // 선택된 보스 변화를 상위(App)에 알려 선택 보스 사전 로딩을 예약하게 한다. 게임 동작에는 영향 없다.
  useEffect(() => {
    onBossSelect?.(selectedBoss);
  }, [onBossSelect, selectedBoss]);

  useEffect(() => {
    fetchRecords()
      .then(setRecords)
      .catch((error: unknown) => {
        const errorObject = error && typeof error === 'object' ? error as Record<string, unknown> : null;
        const details = errorObject
          ? [errorObject.message, errorObject.code, errorObject.details, errorObject.hint]
              .filter((value): value is string => typeof value === 'string' && value.length > 0)
              .join(' | ')
          : '';
        setLoadError(error instanceof Error ? error.message : details || String(error));
        setLoadFailed(true);
      });
  }, []);

  // 최고 생존 기록은 localStorage에서 읽는다(무한모드 전용, 서버 기록과 분리).
  const refreshBest = useCallback(() => {
    setHiddenUnlocks(unlockedAchievements());
    const achFile = loadAchievements();
    setAchSaveHint(achievementSaveStateLabel(achFile));
    setAchSaveLimitHint(achievementSaveLimitHint(achFile));
    setBestChrono(getBestRecord('chrono', 'endless', 'impossible'));
    setBestGear(getBestRecord('gearknight', 'endless', 'impossible'));
    setBestVoid(getBestRecord('void', 'endless', 'impossible'));
    setBestMirror(getBestRecord('mirror', 'endless', 'impossible'));
    // Void 일반·불가능 기록은 서버 전투 기록과 별개로 이 기기의 개인 최고 기록에도 남긴다.
    const file = loadBestRecords();
    setLocalVoid(
      file.records
        .filter((entry) => entry.bossId === 'void' && (entry.mode === 'normal' || entry.mode === 'impossible'))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, 3),
    );
    setBestNotice(file.notice);
    setBestSaveHint(bestSaveStateLabel(file));
  }, []);

  useEffect(() => {
    refreshBest();
    const unsubscribeBest = subscribeBestRecords(() => refreshBest());
    const unsubscribeAchievements = subscribeAchievements(() => refreshBest());
    return () => {
      unsubscribeBest();
      unsubscribeAchievements();
    };
  }, [refreshBest]);

  const bestFor = (id: BossId) =>
    id === 'chrono' ? bestChrono : id === 'void' ? bestVoid : id === 'mirror' ? bestMirror : bestGear;

  const startPractice = (tier: 'basic' | 'enhanced') => {
    sound.init();
    onStart({
      bossId: selectedPracticeBoss,
      mode: 'practice',
      difficulty: selectedPracticeBoss === 'chrono' && tier === 'enhanced' ? 'hard' : 'normal',
      practice: selectedPracticeBoss === 'mirror'
        ? {
          pattern: selectedPracticePattern as MirrorAttackId,
          tier,
          mirrorStage: mirrorStage === 0 ? undefined : mirrorStage,
          mirrorCycle: mirrorCycle === 0 ? undefined : mirrorCycle,
          mirrorCounterOnly: mirrorCounterOnly || undefined,
          mirrorRampage: mirrorRampagePractice || undefined,
        }
        : { pattern: selectedPracticePattern, tier },
    });
  };

  return (
    <div
      className="min-h-screen bg-slate-950 text-amber-50 flex flex-col items-center justify-center p-6 relative overflow-hidden"
      onPointerDownCapture={(event) => {
        if ((event.target as HTMLElement).closest('button')) sfx.uiClick();
      }}
    >
      <div className="absolute -top-40 -right-40 w-[500px] h-[500px] rounded-full border-[24px] border-amber-500/10 pointer-events-none" />
      <div className="absolute -bottom-52 -left-52 w-[560px] h-[560px] rounded-full border-[20px] border-teal-500/10 pointer-events-none" />

      <div className="relative z-10 flex flex-col items-center gap-6 max-w-2xl w-full text-center">
        {/* MH-06: 화면에 고정해 초상 일부를 가리던 버튼을 본문 첫 줄로 옮겨 겹침을 없앴다(터치 영역 44px). */}
        <div className="flex w-full items-center justify-end gap-2">
          <button
            ref={patchNotesTriggerRef}
            type="button"
            onClick={openPatchNotes}
            aria-label="패치노트 열기"
            title="패치노트"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-amber-500/30 bg-slate-900/85 px-3 text-xs font-bold text-amber-200 shadow-lg shadow-black/30 backdrop-blur transition-colors hover:border-amber-400 hover:text-amber-100"
          >
            <History className="h-4 w-4" />
            패치노트
          </button>
          <button
            type="button"
            onClick={() => { sound.init(); setShowSettings(true); }}
            aria-label="설정 열기"
            title="설정"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-amber-500/30 bg-slate-900/85 px-3 text-xs font-bold text-amber-200 shadow-lg shadow-black/30 backdrop-blur transition-colors hover:border-amber-400 hover:text-amber-100"
          >
            <SettingsIcon className="h-4 w-4" />
            설정
          </button>
        </div>
        {showPracticeSelect ? (
          <>
            <div className="w-full flex items-center justify-between">
              <button onClick={() => setShowPracticeSelect(false)} className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900/80 px-4 py-2 text-sm text-slate-300 hover:border-amber-500/50 hover:text-amber-200 transition-colors">
                <ArrowLeft className="w-4 h-4" /> 타이틀로 돌아가기
              </button>
              <span className="text-xs tracking-[0.2em] text-amber-200/50">PRACTICE MODE</span>
            </div>
            <div className="flex flex-col items-center gap-2">
              <div className="w-14 h-14 rounded-full bg-slate-800 border border-amber-500/40 flex items-center justify-center"><Cog className="w-7 h-7 text-amber-300" /></div>
              <h1 className="text-3xl font-black">패턴 연습</h1>
              <p className="text-sm text-amber-100/60">보스와 패턴을 선택하세요. 선택한 패턴만 반복됩니다.</p>
            </div>
            <div className="grid grid-cols-2 gap-3 w-full">
              {(['chrono', 'gearknight', 'void', 'mirror'] as BossId[]).map((id) => (
                <button key={id} onClick={() => { setSelectedPracticeBoss(id); setSelectedPracticePattern(defaultPracticePattern(id)); }} className={`rounded-xl border p-3 font-bold transition-colors ${selectedPracticeBoss === id ? 'border-amber-400 bg-amber-500/10 text-amber-200' : 'border-slate-700 bg-slate-900/80 text-slate-400'}`}>
                  {BOSSES[id].name}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full text-left">
              {practicePatterns.map(({ value, label, desc }) => (
                <button key={value} onClick={() => setSelectedPracticePattern(value)} className={`rounded-xl border p-4 text-left transition-colors ${selectedPracticePattern === value ? 'border-amber-400 bg-amber-500/10' : 'border-slate-700 bg-slate-900/80 hover:border-amber-400'}`}>
                  <span className="font-bold text-amber-200">{label}</span>
                  <p className="mt-1 text-xs text-slate-400">{desc}</p>
                </button>
              ))}
            </div>
            {selectedPracticeBoss === 'mirror' && (
              <div className="w-full rounded-xl border border-teal-500/30 bg-teal-950/30 p-4 text-left">
                <p className="mb-2 text-sm font-bold text-teal-100">진입 방식 · 미러</p>
                <p className="mb-3 text-[11px] leading-relaxed text-teal-100/60">
                  패턴 하나만 반복하거나, 난이도별 단계·무한 사이클을 그대로 불러 연습합니다. 판정은 실제 전투와 같은 엔진을 씁니다. 기록은 저장되지 않습니다.
                </p>
                <div className="mb-3">
                  <span className="mr-2 text-[11px] font-bold text-teal-200/80">단계</span>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {([0, 1, 2, 3, 4] as const).map((stage) => (
                      <button
                        key={stage}
                        onClick={() => { setMirrorStage(stage); if (stage !== 0) setMirrorCycle(0); }}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-bold ${mirrorStage === stage ? 'border-teal-300 bg-teal-400/20 text-teal-100' : 'border-slate-600 text-slate-400'}`}
                      >
                        {stage === 0 ? '패턴만' : `${stage}단계`}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mb-3">
                  <span className="mr-2 text-[11px] font-bold text-teal-200/80">무한 사이클</span>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {[0, 1, 4, 6, 8, 10].map((cycle) => (
                      <button
                        key={cycle}
                        onClick={() => { setMirrorCycle(cycle); if (cycle !== 0) { setMirrorStage(0); setMirrorCounterOnly(false); } }}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-bold ${mirrorCycle === cycle ? 'border-teal-300 bg-teal-400/20 text-teal-100' : 'border-slate-600 text-slate-400'}`}
                      >
                        {cycle === 0 ? '없음' : `${cycle}사이클`}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    onClick={() => { setMirrorCounterOnly((prev) => !prev); if (!mirrorCounterOnly) { setMirrorStage(0); setMirrorCycle(0); setMirrorRampagePractice(false); } }}
                    className={`rounded-lg border px-3 py-1 text-xs font-bold ${mirrorCounterOnly ? 'border-amber-300 bg-amber-400/20 text-amber-100' : 'border-slate-600 text-slate-400'}`}
                  >
                    반격 타이밍만 연습 {mirrorCounterOnly ? '· 켜짐' : ''}
                  </button>
                  <button
                    onClick={() => { setMirrorRampagePractice((prev) => !prev); if (!mirrorRampagePractice) { setMirrorStage(0); setMirrorCycle(0); setMirrorCounterOnly(false); } }}
                    className={`rounded-lg border px-3 py-1 text-xs font-bold ${mirrorRampagePractice ? 'border-rose-300 bg-rose-400/20 text-rose-100' : 'border-slate-600 text-slate-400'}`}
                  >
                    최종 폭주 연습 {mirrorRampagePractice ? '· 켜짐' : ''}
                  </button>
                </div>
              </div>
            )}
            <div className="w-full rounded-xl border border-slate-700 bg-slate-900/60 p-4 text-left">
              <p className="text-sm font-bold text-amber-100 mb-3">연습 단계 · {practicePatterns.find((p) => p.value === selectedPracticePattern)?.label}</p>
              <div className="grid grid-cols-2 gap-3">
                <button onClick={() => startPractice('basic')} className="rounded-lg border border-slate-600 bg-slate-950/70 p-3 text-left hover:border-cyan-400 transition-colors">
                  <span className="font-bold text-slate-200">기본형</span>
                  <p className="mt-1 text-xs text-slate-400">기본 패턴 연습</p>
                </button>
                <button onClick={() => startPractice('enhanced')} className="rounded-lg border border-amber-500/50 bg-amber-500/10 p-3 text-left hover:border-amber-300 transition-colors">
                  <span className="font-bold text-amber-200">강화형</span>
                  <p className="mt-1 text-xs text-slate-400">패턴 속도와 구성이 강화된 연습</p>
                </button>
              </div>
            </div>
          </>
        ) : showBossSelect ? (
          <>
            <div className="w-full flex items-center justify-between">
              <button
                onClick={() => setShowBossSelect(false)}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900/80 px-4 py-2 text-sm text-slate-300 hover:border-amber-500/50 hover:text-amber-200 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" /> 타이틀로 돌아가기
              </button>
              <span className="text-xs tracking-[0.2em] text-amber-200/50">BOSS SELECT</span>
            </div>

            <div className="flex flex-col items-center gap-2">
              <div className="w-14 h-14 rounded-full bg-gradient-to-b from-amber-300 to-amber-600 flex items-center justify-center shadow-[0_0_35px_rgba(251,191,36,0.25)]">
                <Swords className="w-7 h-7 text-slate-950" />
              </div>
              <h1 className="text-3xl font-black">보스 선택</h1>
              <p className="text-sm text-amber-100/60">도전할 보스를 선택하세요.</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full text-left">
              {([
                { id: 'chrono' as BossId, available: true, tag: '도전 가능', tagClass: 'bg-emerald-500/15 text-emerald-300' },
                { id: 'gearknight' as BossId, available: true, tag: '도전 가능', tagClass: 'bg-emerald-500/15 text-emerald-300' },
                { id: 'void' as BossId, available: true, tag: '도전 가능', tagClass: 'bg-violet-500/15 text-violet-300' },
                { id: 'mirror' as BossId, available: true, tag: '신규', tagClass: 'bg-teal-500/15 text-teal-300' },
              ]).map(({ id, available, tag, tagClass }) => (
                <button
                  key={id}
                  onClick={() => { if (available) { sfx.bossSelect(); setSelectedBoss(id); setShowBossSelect(false); } }}
                  className={`group rounded-2xl border-2 p-4 text-left transition-all ${
                    selectedBoss === id
                      ? 'border-amber-400 bg-amber-500/10 shadow-[0_0_24px_rgba(251,191,36,0.10)] hover:bg-amber-500/15'
                      : 'border-slate-700 bg-slate-900/75 hover:border-amber-500/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className={`-ml-1 -mt-1 rounded-xl px-1 ${selectedBoss === id ? 'bg-amber-500/10' : 'bg-slate-950/50'}`}>
                      <BossPortrait boss={id} width={96} height={88} scale={0.4} />
                    </div>
                    {available && <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${tagClass}`}>{tag}</span>}
                  </div>
                  <h2 className="mt-4 text-xl font-black">
                    {BOSSES[id].name} <span className="text-sm font-medium text-amber-300/70">{BOSSES[id].en}</span>
                  </h2>
                  <p className="mt-1 text-sm text-slate-400">{BOSSES[id].description}</p>
                  <p className="mt-2 text-xs text-cyan-300/80">
                    {bestFor(id)
                      ? `최고 생존 ${formatDuration(bestFor(id)!.survivalMs)} · ${formatReach(id, bestFor(id)!.cycle, bestFor(id)!.stage, bestFor(id)!.reachVersion)}`
                      : '무한모드 기록 없음'}
                  </p>
                  <div className="mt-4 flex items-center justify-between text-xs text-amber-300">
                    <span>{selectedBoss === id ? '선택된 보스' : '플레이 가능'}</span>
                    <ChevronRight className="w-4 h-4" />
                  </div>
                </button>
              ))}

              {[1].map((slot) => (
                <div key={slot} className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/35 p-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-slate-800/80 flex items-center justify-center">
                      <Cog className="w-5 h-5 text-slate-600" />
                    </div>
                    <div>
                      <h2 className="font-bold text-slate-500">추가 보스</h2>
                      <p className="mt-0.5 text-xs text-slate-600">추가 준비 중</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-col items-center gap-3">
              <div className="relative flex w-full justify-center">
                <div className="pointer-events-none absolute inset-x-6 top-4 bottom-0 rounded-full bg-amber-500/5 blur-2xl" />
                <BossPortrait boss={selectedBoss} width={260} height={184} scale={0.8} className="relative drop-shadow-[0_10px_30px_rgba(0,0,0,0.55)]" />
              </div>
              <p className="text-amber-200/70 text-sm tracking-[0.3em] uppercase">Clock Tower</p>
              <h1 className="text-3xl font-black tracking-wide break-keep sm:text-4xl">
                {boss.title} <span className="text-amber-400">{boss.name}</span>
              </h1>
              <p className="text-sm text-amber-100/60 leading-relaxed break-keep">
                {boss.description} 탄막을 피하고 반격으로 탑의 주인을 쓰러뜨리세요.
              </p>
            </div>

            <button
              onClick={() => setShowBossSelect(true)}
              className="group flex items-center justify-center gap-3 w-full max-w-sm rounded-xl border border-amber-500/40 bg-slate-900/80 px-5 py-3 text-amber-200 transition-all hover:border-amber-400 hover:bg-amber-500/10"
            >
              <Swords className="w-5 h-5 text-amber-400" />
              <span className="font-bold">보스 변경</span>
              <ChevronRight className="w-4 h-4 ml-auto text-amber-400/70 transition-transform group-hover:translate-x-1" />
            </button>

            <div className="w-full">
              <p className="text-xs text-amber-200/60 mb-2">난이도 선택 · {boss.name}</p>
              <div className="grid grid-cols-3 gap-2">
                {boss.difficulties.map(({ value, label, desc, icon: Icon }) => (
                  <button
                    key={value}
                    onClick={() => setDifficulty(value)}
                    className={`flex flex-col items-center gap-1 rounded-xl border px-2 py-3 transition-all ${
                      difficulty === value
                        ? 'border-amber-400 bg-amber-500/15 text-amber-200 shadow-[0_0_20px_rgba(251,191,36,0.15)]'
                        : 'border-slate-700 bg-slate-900/70 text-slate-400 hover:border-amber-500/40 hover:text-amber-200/70'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${difficulty === value ? 'text-amber-400' : ''}`} />
                    <span className="text-sm font-bold">{label}</span>
                    <span className="text-[10px] opacity-70">{desc}</span>
                  </button>
                ))}
              </div>
            </div>
            <button onClick={() => { setSelectedPracticeBoss(selectedBoss); setSelectedPracticePattern(defaultPracticePattern(selectedBoss)); setShowPracticeSelect(true); }} className="group flex items-center gap-3 px-8 py-3 rounded-full border border-cyan-400/40 bg-slate-900 text-cyan-200 font-bold hover:bg-cyan-400/10 transition-all">
              <Cog className="w-5 h-5" /> 패턴 연습
            </button>
            <button
              onClick={() => { sound.init(); onStart(toLaunch(difficulty, selectedBoss)); }}
              onPointerDown={(event) => { if (event.button === 0) onStartIntent?.(selectedBoss); }}
              onTouchStart={() => onStartIntent?.(selectedBoss)}
              onFocus={() => onStartIntent?.(selectedBoss)}
              onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') onStartIntent?.(selectedBoss); }}
              className="group flex items-center gap-3 px-10 py-4 rounded-full bg-amber-500 text-slate-950 font-bold text-lg shadow-lg shadow-amber-500/25 hover:bg-amber-400 hover:scale-[1.03] active:scale-95 transition-all disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:scale-100"
            >
              <Swords className="w-5 h-5" />
              보스전 도전
            </button>

            <div className="w-full text-left">
              <h2 className="flex items-center gap-2 text-sm text-amber-200/70 mb-2">
                <History className="w-4 h-4" /> 최근 전투 기록
              </h2>
              {loadFailed ? (
                <div className="text-xs text-rose-300 space-y-1"><p>기록을 불러올 수 없습니다.</p><p className="break-words text-[11px] text-slate-400">오류 상세: {loadError}</p></div>
              ) : records.length === 0 ? (
                <p className="text-xs text-slate-500">아직 기록이 없습니다. 첫 도전의 주인공이 되어보세요!</p>
              ) : (
                <ul className="space-y-1.5">
                  {records.map((r, i) => (
                    <li
                      key={i}
                      className="flex items-center justify-between text-xs bg-slate-900/70 border border-amber-500/10 rounded-lg px-3 py-2"
                    >
                      <span className={r.result === 'victory' ? 'text-amber-300 font-bold' : 'text-rose-400 font-bold'}>
                        {r.result === 'victory' ? '승리' : '패배'} · {r.boss_id === 'gearknight' ? '기어 나이트' : r.boss_id === 'void' ? '보이드' : r.boss_id === 'mirror' ? '미러' : '크로노'}
                      </span>
                      <span className="text-amber-100/60">전투 {r.maze_seconds}초 · 남은 하트 {r.hp_left}</span>
                    </li>
                  ))}
                </ul>
              )}
              {localVoid.length > 0 && (
                <div className="mt-3">
                  <h3 className="flex items-center gap-2 text-xs text-violet-200/80">
                    <History className="w-3.5 h-3.5" /> 보이드 개인 기록 · 이 기기
                  </h3>
                  <p className="mt-0.5 mb-1 text-[11px] text-slate-500">
                    개인 최고 기록은 이 기기에 저장되며, 서버의 최근 전투 기록과 별도로 표시됩니다.
                  </p>
                  <ul className="space-y-1.5">
                    {localVoid.map((r) => (
                      <li
                        key={r.key}
                        className="flex items-center justify-between text-xs bg-slate-900/70 border border-violet-500/20 rounded-lg px-3 py-2"
                      >
                        <span className={r.outcome === 'victory' ? 'text-amber-300 font-bold' : 'text-rose-400 font-bold'}>
                          {r.outcome === 'victory' ? '승리' : '패배'} · 보이드
                          <span className="ml-1.5 text-[10px] font-normal text-slate-500">
                            · {r.mode === 'impossible' ? '불가능' : '일반'}
                          </span>
                        </span>
                        <span className="text-amber-100/60">전투 {formatDuration(r.survivalMs)} · 남은 하트 {r.hpLeft}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="w-full text-left">
              <h2 className="flex items-center gap-2 text-sm text-amber-200/70 mb-2">
                <Clock className="w-4 h-4" /> 최고 생존 기록 · 무한모드
              </h2>
              <p className="mb-2 text-[11px] text-slate-500">생존 시간은 게임 진행 프레임 기준(60fps 환산)입니다.</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(['gearknight', 'chrono', 'void', 'mirror'] as BossId[]).map((id) => {
                  const best = bestFor(id);
                  return (
                    <div key={id} className="rounded-lg border border-cyan-500/20 bg-slate-900/70 px-3 py-2">
                      <p className="text-xs font-bold text-cyan-200">{BOSSES[id].name}</p>
                      {best ? (
                        <p className="text-xs text-amber-100/70">
                          {formatDuration(best.survivalMs)} · {formatReach(id, best.cycle, best.stage, best.reachVersion)}
                        </p>
                      ) : (
                        <p className="text-xs text-slate-500">무한모드 기록 없음</p>
                      )}
                    </div>
                  );
                })}
              </div>
              {bestNotice && <p className="mt-1 text-[11px] text-amber-300/70">{bestNotice}</p>}
              {bestSaveHint && <p className="mt-1 text-[11px] text-amber-200/80">{bestSaveHint}</p>}
              {/* CMD-20261225-028: Web Locks 명확히 미지원 환경에서만 표시(다중 탭 감지 여부 무관, 지원 환경 경고 0) */}
              <StorageLimitNotice className="mt-2" />
            </div>

            {hiddenUnlocks.length > 0 && (
              <div className="w-full text-left">
                <h2 className="flex items-center gap-2 text-sm text-amber-200/70 mb-2">
                  <Cog className="w-4 h-4" /> 히든 업적 {hiddenUnlocks.length}/4
                </h2>
                <ul className="flex flex-wrap gap-2">
                  {hiddenUnlocks.map((unlock) => (
                    <li
                      key={unlock.id}
                      className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-bold text-amber-200"
                    >
                      {achievementName(unlock.id)}
                      <span className="ml-1 font-normal text-amber-200/50">· {BOSSES[unlock.bossId].name}</span>
                    </li>
                  ))}
                </ul>
                {achSaveHint && <p className="mt-1 text-[11px] text-amber-200/80">{achSaveHint}</p>}
                {achSaveLimitHint && <p className="text-[11px] text-amber-200/60">{achSaveLimitHint}</p>}
              </div>
            )}

            <div className="text-[11px] text-slate-500 leading-relaxed">
              방향키 / WASD로 이동 · Space 또는 클릭으로 공격 · 특수 탄환은 피해가 2배다
            </div>
          </>
        )}
      </div>

      <SettingsModal open={showSettings} onRequestClose={() => setShowSettings(false)} />
      <PatchNotesModalLoader
        open={showPatchNotes}
        attempt={patchNotesAttempt}
        onClose={closePatchNotes}
        onRetry={retryPatchNotes}
        onFailure={markPatchNotesFailed}
        returnFocusRef={patchNotesTriggerRef}
      />

      <span className="absolute bottom-3 right-4 z-10 text-[11px] tracking-wider text-slate-400">
        Beta 6.4.4
      </span>
    </div>
  );
}
