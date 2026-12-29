import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ARENA,
  hpToStage,
  type PlayerState,
  type Particle,
  type FloatText,
  type Difficulty,
} from '../game/types';
import {
  createVoidEngine,
  startVoidPattern,
  stepVoid,
  voidHitTest,
  voidPatternDue,
  voidStagePatterns,
  voidWindow,
  voidCycleRow,
  voidCycleHeadline,
  voidPlayerGravity,
  VOID_RAMPAGE_PHASES,
  VOID_RAMPAGE_STARTS,
  VOID_RAMPAGE_DURATION,
  VOID_RAMPAGE_WARNING,
  nextCollapseFade,
  type VoidCollapseFade,
  type VoidEngine,
  type VoidMods,
  type VoidPattern,
  type VoidEvent,
} from '../game/voidBoss';
import {
  drawVoidArena,
  drawVoidBullets,
  drawVoidChromatic,
  drawVoidCollapse,
  drawVoidCollapseFade,
  drawVoidCore,
  drawVoidField,
  drawVoidStructures,
} from '../game/voidRender';
import { drawCycleAura, drawCycleBanner, type CycleBanner } from '../game/gearKnightRender';
import { drawPlayer, drawParticles, drawFloats } from '../game/render';
import {
  addFlash,
  addFreeze,
  addShake,
  addWave,
  createFx,
  drawFx,
  fxEnabled,
  shakeOffset,
  stepFx,
  type FxState,
} from '../game/effects';
import { useGameSettings } from '../lib/settings';
import { spawnBurst, stepParticles, stepFloats } from '../game/bullets';
import { COUNTER_WINDOW, drawCounterTiming, isPerfectTiming } from '../game/counter';
import {
  createCounterPracticeState,
  isCounterPracticeButtonSpace,
  isCounterPracticeEntry,
  isCounterPracticeKeyboardClick,
  pauseCounterPractice,
  pressCounterPractice,
  resetCounterPracticeState,
  resumeCounterPractice,
  stepCounterPractice,
  type CounterPracticeState,
} from '../game/counterPractice';
import { saveRecord, VOID_DB_ENABLED } from '../lib/records';
import { createGameClock } from '../lib/gameClock';
import { createFramePacer } from '../lib/framePacer';
import { formatDuration, formatReach, type BattleLaunch } from '../game/modes';
import { practiceHeaderLabel, practiceIntroText, practicePrimaryLabel, practiceTierStatusLabel, type PracticeUiConfig } from '../game/practiceUi';
import { ACHIEVEMENT_THRESHOLDS, createVoidBandTracker, evaluateVoidAchievement, isVoidBandDistance } from '../game/achievementTrackers';
import { achievementName, achievementSaveLimitHint, achievementSaveStateLabel, grantAchievement, subscribeAchievements } from '../lib/achievements';
import { bestKey, bestSaveStateLabel, getBestRecord, outcomeFromSubmit, reconcileBestOutcome, submitRun, subscribeBestRecords, BEST_RECORD_READ_ONLY_MESSAGE, type BestEntry, type BestRecordOutcome } from '../lib/bestRecords';
import StorageLimitNotice from './StorageLimitNotice';
import { useTouchControls } from '../lib/useTouchControls';
import { sfx, sound } from '../game/sound';
import TouchJoystick from './TouchJoystick';
import SoundControls from './SoundControls';
import { useLandscapeGate } from '../lib/useLandscapeGate';
import RotateNotice from './RotateNotice';

type Turn = 'boss' | 'player';

const PLAYER_MAX_HP = 5;
const BOSS_MAX_HP = 16;
const BOSS_HITS_TO_WIN = 4;
const ATTACK_DURATION = 450;
const IMPOSSIBLE_ATTACK_DURATION = 540;
const TRANSITION_MS = 900;
/** CMD-20261225-054 반격 타이밍 전용 연습 창 안내 문구(보이드 완벽 구간 색에 맞춘 표현). */
const COUNTER_WINDOW_MESSAGE = '반격 타이밍 연습 — 보랏빛 구간에서 공격하세요.';
const TAU = Math.PI * 2;
const KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
  KeyW: [0, -1],
  KeyS: [0, 1],
};

const PATTERN_LABEL: Record<VoidPattern, string> = {
  collapse: '특이점 붕괴',
  flip: '중력 반전',
  orbit: '궤도 탄막',
  compress: '공간 압축',
};

const PATTERN_MSG: Record<VoidPattern, string> = {
  collapse: '특이점이 수축한다! 파란 통로로 빠져나가라!',
  flip: '중력 방향이 뒤집힌다! 화살표를 보고 버텨라!',
  orbit: '궤도 탄막이 돌기 시작한다! 풀려나기 전에 자리를 잡아라!',
  compress: '공간이 안쪽으로 눌린다! 안전 영역으로 이동하라!',
};

/** Void의 사이클 색: 남색 → 보라 → 자홍 → 암청 → 적동. */
const VOID_ACCENTS = [
  { main: 'rgba(129, 140, 248, 0.95)', soft: 'rgba(199, 210, 254, 0.55)', deep: 'rgba(49, 46, 129, 0.9)' },
  { main: 'rgba(167, 139, 250, 0.95)', soft: 'rgba(221, 214, 254, 0.55)', deep: 'rgba(76, 29, 149, 0.9)' },
  { main: 'rgba(232, 121, 249, 0.95)', soft: 'rgba(240, 171, 252, 0.55)', deep: 'rgba(112, 26, 117, 0.9)' },
  { main: 'rgba(56, 189, 248, 0.95)', soft: 'rgba(186, 230, 253, 0.55)', deep: 'rgba(12, 74, 110, 0.9)' },
  { main: 'rgba(251, 113, 133, 0.95)', soft: 'rgba(254, 205, 211, 0.55)', deep: 'rgba(127, 29, 29, 0.9)' },
];

function voidAccent(cycle: number) {
  return VOID_ACCENTS[(Math.max(1, cycle) - 1) % VOID_ACCENTS.length];
}

/** 단계 전환: 중력파가 퍼지는 짧은 충격. */
function voidPhaseBurst(fx: FxState, x: number, y: number): void {
  addFlash(fx, 8, 'rgba(196, 181, 253, 1)', 0.3);
  addShake(fx, 10, 3.2);
  addFreeze(fx, 4);
  addWave(fx, { x, y, r0: 24, r1: 190, life: 26, color: 'rgba(221, 214, 254, 0.85)', width: 5 });
  addWave(fx, { x, y, r0: 10, r1: 130, life: 34, color: 'rgba(56, 189, 248, 0.5)', width: 2.5 });
}

/** 최종 폭주 시작: 붉은 섬광과 큰 중력파. */
function voidRampageBurst(fx: FxState, x: number, y: number): void {
  addFlash(fx, 13, 'rgba(248, 113, 113, 1)', 0.46);
  addShake(fx, 22, 6.5);
  addFreeze(fx, 7);
  addWave(fx, { x, y, r0: 18, r1: 290, life: 32, color: 'rgba(248, 113, 113, 0.85)', width: 7 });
  addWave(fx, { x, y, r0: 60, r1: 210, life: 40, color: 'rgba(196, 181, 253, 0.6)', width: 3 });
}

/** 사이클 진입: 단계 전환과 구분되는 큰 중력파. */
function voidCycleBurst(fx: FxState, x: number, y: number, cycle: number): void {
  const accent = voidAccent(cycle);
  addFlash(fx, 12, accent.main, 0.34);
  addShake(fx, 16, 5);
  addFreeze(fx, 6);
  addWave(fx, { x, y, r0: 16, r1: 300, life: 34, color: accent.main, width: 6 });
  addWave(fx, { x, y, r0: 70, r1: 240, life: 44, color: 'rgba(226, 232, 240, 0.5)', width: 2.5 });
  addWave(fx, { x, y, r0: 110, r1: 180, life: 52, color: accent.soft, width: 8 });
}

function playEvents(events: VoidEvent[]): void {
  for (const event of events) {
    if (event === 'collapseCharge') sfx.voidCollapseWarn();
    else if (event === 'collapseBlast') sfx.voidCollapseBlast();
    else if (event === 'flipWarn') sfx.voidPull();
    else if (event === 'flipStart') sfx.voidFlip();
    else if (event === 'orbitWave') sfx.voidOrbit();
    else if (event === 'compressStart') sfx.voidCompress();
    else if (event === 'compressEnd') sfx.voidPhase();
  }
}

export default function VoidBattle({ onExit, launch, onPracticeSelect }: { onExit: () => void; launch: BattleLaunch; onPracticeSelect?: () => void }) {
  const { mode, difficulty } = launch;
  const isPractice = mode === 'practice';
  // 테스트 진입(?playtest=rampage): 불가능 4단계를 통과한 것으로 처리하지 않고 폭주만 바로 관찰한다.
  const isPlaytestVoid = launch.playtest?.kind === 'void-rampage';
  // CMD-20261225-054 — 3보스 반격 타이밍 전용 연습(연습 모드이고 practice.counterOnly === true일 때만 진입).
  const practiceCounterOnly = isCounterPracticeEntry(isPractice, launch.practice);
  const practicePattern = isPractice ? (launch.practice?.pattern as VoidPattern | undefined) : undefined;
  const practiceTier = launch.practice?.tier ?? 'basic';
  const practiceUi: PracticeUiConfig | null = isPractice
    ? { bossId: 'void', pattern: practicePattern ?? 'collapse', tier: practiceTier, counterOnly: practiceCounterOnly }
    : null;
  const practiceHeader = practiceUi ? practiceHeaderLabel(practiceUi) : '';
  const practicePrimary = practiceUi ? practicePrimaryLabel(practiceUi) : '';
  const practiceTierStatus = practiceUi ? practiceTierStatusLabel(practiceUi) : '';
  const practiceIntro = practiceUi ? practiceIntroText(practiceUi) : '';
  // 무한·불가능은 불가능 기본 수치에서 시작한다(넓은 안전 영역·느린 중력).
  const voidDifficulty: Difficulty = mode === 'normal' || mode === 'practice' ? difficulty : 'impossible';

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [gameKey, setGameKey] = useState(0);
  const [overlay, setOverlay] = useState<'intro' | 'bossTurn' | 'playerTurn' | 'transition' | 'paused' | 'victory' | 'defeat'>('intro');
  const [playerHp, setPlayerHp] = useState(PLAYER_MAX_HP);
  const [bossHits, setBossHits] = useState(0);
  const [stageNo, setStageNo] = useState(1);
  const [cycle, setCycle] = useState(1);
  const [rampageOn, setRampageOn] = useState(false);
  const [survivalMs, setSurvivalMs] = useState(0);
  const [bestRecord, setBestRecord] = useState<BestEntry | null>(null);
  const [surpassFlash, setSurpassFlash] = useState(false);
  const [runOutcome, setRunOutcome] = useState<(BestRecordOutcome & { survivalMs: number; cycle: number; stage: number }) | null>(null);
  const runOutcomeKey = runOutcome?.key ?? null;
  // 락 대기 중 다른 탭의 더 좋은 기록/커밋 결과에 맞춰 결과 화면을 수렴시킨다(낙관 후보 → 확정 기록 구분).
  useEffect(() => {
    if (!runOutcomeKey) return undefined;
    return subscribeBestRecords((file) => {
      setRunOutcome((prev) => {
        if (!prev || prev.key !== runOutcomeKey) return prev;
        const next = reconcileBestOutcome(prev, file);
        if (next.isNewBest === prev.isNewBest && next.pendingSave === prev.pendingSave && next.storage === prev.storage && next.readOnly === prev.readOnly
          && next.best?.syncId === prev.best?.syncId && next.best?.survivalMs === prev.best?.survivalMs
          && next.best?.cycle === prev.best?.cycle && next.best?.stage === prev.best?.stage && next.best?.synced === prev.best?.synced) return prev;
        return { ...prev, ...next };
      });
    });
  }, [runOutcomeKey]);
  // 이번 판에서 해금한 히든 업적 이름(결과 화면 한 줄 표시용)
  const [unlockedHidden, setUnlockedHidden] = useState<string[]>([]);
  // 업적 저장(획득 조건과 별개)의 대기/완료/실패 상태 — 영구 저장 전에는 완료로 표시하지 않는다.
  const [hiddenSaveHint, setHiddenSaveHint] = useState<string | null>(null);
  // 영구 저장 전 한계 안내(탭을 닫기 전에 저장이 완료되어야 함 — CMD-20261225-026 조건 2①)
  const [hiddenSaveLimitHint, setHiddenSaveLimitHint] = useState<string | null>(null);
  const hiddenGrantedRef = useRef(false);
  useEffect(() => subscribeAchievements((file) => {
    if (!hiddenGrantedRef.current) return;
    setHiddenSaveHint((prev) => {
      const next = achievementSaveStateLabel(file);
      return next === prev ? prev : next;
    });
    setHiddenSaveLimitHint((prev) => {
      const next = achievementSaveLimitHint(file);
      return next === prev ? prev : next;
    });
  }), []);
  const [exitArmed, setExitArmed] = useState(false);
  const [turn, setTurn] = useState<Turn>('boss');
  const [message, setMessage] = useState('공허의 지배자 보이드가 모습을 드러냈다!');
  const savedRef = useRef(false);
  const bestRecordRef = useRef<BestEntry | null>(null);
  const surpassShownRef = useRef(false);
  const clockRef = useRef(createGameClock());
  const pacerRef = useRef(createFramePacer());
  const bandTrackerRef = useRef(createVoidBandTracker());
  const pausedFromRef = useRef<'bossTurn' | 'playerTurn' | 'transition'>('bossTurn');
  const announcedStageRef = useRef(1);
  const { joystickMode } = useGameSettings();
  const showTouchControls = useTouchControls(joystickMode);

  const stateRef = useRef<{
    player: PlayerState;
    engine: VoidEngine;
    particles: Particle[];
    floats: FloatText[];
    keys: Set<string>;
    joystick: { x: number; y: number };
    tick: number;
    turn: Turn;
    playerHp: number;
    bossHits: number;
    hurtFlash: number;
    overlay: string;
    counterTimer: number;
    counterFlash: number;
    /** CMD-20261225-054 반격 타이밍 전용 연습 상태 기계(연습 + counterOnly일 때만 진행) */
    cp: CounterPracticeState;
    patterns: VoidPattern[];
    attackDuration: number;
    attackTimer: number;
    mods: VoidMods;
    stageNo: number;
    cycle: number;
    rampageActive: boolean;
    rampageStarted: boolean;
    rampagePhase: number;
    rampageTick: number;
    cycleBanner: CycleBanner | null;
    /** 차지 링 페이드(연출 전용). 엔진이 새로 만들어질 때 직전 링을 12f 동안 지운다. */
    collapseFade: VoidCollapseFade | null;
    fx: FxState;
  }>({
    player: { x: ARENA.w / 2, y: ARENA.h - 84, hp: PLAYER_MAX_HP, invuln: 0 },
    engine: createVoidEngine(),
    particles: [],
    floats: [],
    keys: new Set<string>(),
    joystick: { x: 0, y: 0 },
    tick: 0,
    turn: 'boss',
    playerHp: PLAYER_MAX_HP,
    bossHits: 0,
    hurtFlash: 0,
    overlay: 'intro',
    counterTimer: 0,
    counterFlash: 0,
    cp: createCounterPracticeState(),
    patterns: ['collapse'],
    attackDuration: ATTACK_DURATION,
    attackTimer: ATTACK_DURATION,
    mods: {},
    stageNo: 1,
    cycle: 1,
    rampageActive: false,
    rampageStarted: false,
    rampagePhase: -1,
    rampageTick: 0,
    cycleBanner: null,
    collapseFade: null,
    fx: createFx(),
  });

  useEffect(() => {
    stateRef.current.overlay = overlay;
  }, [overlay]);

  /**
   * 엔진을 새로 만들기 직전에 차지 링을 페이드로 남긴다(연출 전용).
   * 폭주 1·5구간처럼 차지가 폭발 전에 끊기는 경우 링이 갑자기 사라지지 않게 한다.
   * 판정·탄환·타이머는 건드리지 않는다.
   */
  const fadeCollapseCharge = (engine: VoidEngine) => {
    // 새 차지가 없으면 진행 중인 페이드를 유지한다(중첩 시 하드컷 방지).
    stateRef.current.collapseFade = nextCollapseFade(stateRef.current.collapseFade, engine);
  };

  useEffect(() => {
    if (mode === 'endless') setBestRecord(getBestRecord('void', 'endless', 'impossible'));
  }, [mode]);

  useEffect(() => {
    bestRecordRef.current = bestRecord;
  }, [bestRecord]);

  // 화면 전환·알림 예약 타이머. 타이틀로 나간 뒤에도 콜백이 실행되지 않게 모아서 정리한다(CMD-20261211-002).
  const pendingTimersRef = useRef<number[]>([]);
  const scheduleTimer = useCallback((callback: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      pendingTimersRef.current = pendingTimersRef.current.filter((timerId) => timerId !== id);
      callback();
    }, ms);
    pendingTimersRef.current.push(id);
  }, []);
  useEffect(() => () => {
    for (const id of pendingTimersRef.current) window.clearTimeout(id);
    pendingTimersRef.current = [];
  }, []);

  // 전환(단계·사이클) 예약. 일시정지 중에는 발동하지 않고, 재개 시 남은 시간으로 다시 예약한다(CMD-20261211-011).
  const transitionRef = useRef<{ run: () => void; remaining: number; dueAt: number; id: number | null } | null>(null);
  useEffect(() => () => { transitionRef.current = null; }, []);
  const scheduleTransition = useCallback((run: () => void, ms: number) => {
    const prev = transitionRef.current;
    if (prev?.id != null) {
      window.clearTimeout(prev.id);
      pendingTimersRef.current = pendingTimersRef.current.filter((timerId) => timerId !== prev.id);
    }
    type TransitionEntry = { run: () => void; remaining: number; dueAt: number; id: number | null };
    const entry: TransitionEntry = { run, remaining: ms, dueAt: Date.now() + ms, id: null };
    const id = window.setTimeout(() => {
      pendingTimersRef.current = pendingTimersRef.current.filter((timerId) => timerId !== id);
      if (transitionRef.current !== entry) return;
      transitionRef.current = null;
      run();
    }, ms);
    entry.id = id;
    transitionRef.current = entry;
    pendingTimersRef.current.push(id);
  }, []);
  const holdTransition = useCallback(() => {
    const entry = transitionRef.current;
    if (!entry) return;
    if (entry.id != null) {
      window.clearTimeout(entry.id);
      pendingTimersRef.current = pendingTimersRef.current.filter((timerId) => timerId !== entry.id);
    }
    entry.remaining = Math.max(0, entry.dueAt - Date.now());
    entry.id = null;
  }, []);
  const resumeTransition = useCallback(() => {
    const entry = transitionRef.current;
    if (!entry || entry.id != null) return;
    scheduleTransition(entry.run, entry.remaining);
  }, [scheduleTransition]);

  const pauseIfPlaying = useCallback((reason: 'tab' | 'rotate' = 'tab') => {
    const s = stateRef.current;
    if (s.overlay !== 'bossTurn' && s.overlay !== 'playerTurn' && s.overlay !== 'transition') return false;
    pausedFromRef.current = s.overlay;
    s.cp = pauseCounterPractice(s.cp);
    // CMD-20261222-006 P1-A: 일시정지(탭 전환·가로 잠금) 시 잔여 이동 입력을 비운다(복귀 후 새 입력부터만 이동).
    s.keys.clear();
    s.joystick = { x: 0, y: 0 };
    // 전환 대기 중이면 예약을 보류한다(재개 시 남은 시간만 기다린다).
    if (s.overlay === 'transition') holdTransition();
    clockRef.current.pause();
    s.overlay = 'paused';
    setOverlay('paused');
    setMessage(reason === 'rotate'
      ? '가로 화면 — 세로로 돌리면 멈춘 자리에서 이어집니다.'
      : '일시정지 — 다른 탭에 다녀왔습니다. 계속하려면 아래 버튼을 누르세요.');
    return true;
  }, [holdTransition]);
  const pauseIfPlayingRef = useRef(pauseIfPlaying);
  pauseIfPlayingRef.current = pauseIfPlaying;

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') pauseIfPlayingRef.current();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // CMD-20261222-006 P1-A: 탭 전환·창 blur·탭 숨김·포인터 취소 중 놓친 keyup/포인터 해제로
  // 이동 입력이 고착되지 않게 비운다(Mirror/Glitch 기존 clear-input 방식 재사용).
  // 리스너는 1회만 등록하며, 언마운트(타이틀 복귀)·dispose에서 정리하고 잔여 입력도 비운다.
  useEffect(() => {
    const releaseInput = () => {
      stateRef.current.keys.clear();
      stateRef.current.joystick = { x: 0, y: 0 };
    };
    const releaseStick = () => { stateRef.current.joystick = { x: 0, y: 0 }; };
    const onHidden = () => { if (document.visibilityState === 'hidden') releaseInput(); };
    window.addEventListener('blur', releaseInput);
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('pagehide', releaseInput);
    window.addEventListener('pointercancel', releaseStick);
    window.addEventListener('lostpointercapture', releaseStick);
    return () => {
      window.removeEventListener('blur', releaseInput);
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('pagehide', releaseInput);
      window.removeEventListener('pointercancel', releaseStick);
      window.removeEventListener('lostpointercapture', releaseStick);
      releaseInput();
    };
  }, []);

  const resumeRun = useCallback(() => {
    const s = stateRef.current;
    if (s.overlay !== 'paused') return;
    clockRef.current.resume();
    s.player.invuln = Math.max(s.player.invuln, 90);
    s.cp = resumeCounterPractice(s.cp);
    s.overlay = pausedFromRef.current;
    setOverlay(pausedFromRef.current);
    setMessage('전투를 재개한다!');
    // 전환 대기 중이던 예약을 남은 시간으로 다시 건다.
    if (pausedFromRef.current === 'transition') resumeTransition();
  }, [resumeTransition]);

  /**
   * CMD-20261225-051 PC-03 — 연습 전용 수동 일시정지/재개.
   * 수동 일시정지는 rotatedPauseRef를 세우지 않는다 — 탭 가시성 회복·회전 복귀로 자동 재개되지 않는다.
   */
  const togglePracticePause = useCallback(() => {
    const s = stateRef.current;
    if (s.overlay === 'paused') {
      resumeRun();
      return;
    }
    if (s.overlay !== 'bossTurn' && s.overlay !== 'playerTurn' && s.overlay !== 'transition') return;
    pausedFromRef.current = s.overlay;
    s.keys.clear();
    s.joystick = { x: 0, y: 0 };
    if (s.overlay === 'transition') holdTransition();
    clockRef.current.pause();
    s.cp = pauseCounterPractice(s.cp);
    s.overlay = 'paused';
    setOverlay('paused');
    setMessage('일시정지 — 패턴을 멈췄습니다. 재개를 누르면 이어집니다.');
  }, [holdTransition, resumeRun]);

  // MH-01: 가로·저높이 화면에서는 전투를 멈추고 세로 전환 안내만 보여 준다.
  // 세로로 돌아오면 같은 판을 그대로 이어 간다(재개 시 무적 90f).
  const landscapeGate = useLandscapeGate();
  const rotatedPauseRef = useRef(false);
  useEffect(() => {
    if (landscapeGate) {
      if (pauseIfPlaying('rotate')) rotatedPauseRef.current = true;
      return;
    }
    if (!rotatedPauseRef.current) return;
    rotatedPauseRef.current = false;
    if (document.visibilityState === 'hidden') {
      // CMD-20261225-051: 탭이 숨겨진 채 회전이 풀렸다 — 보이지 않는 동안 자동 재개하지 않는다.
      setMessage('세로 화면으로 돌아왔습니다. 계속하려면 아래 버튼을 누르세요.');
      return;
    }
    resumeRun();
    setMessage('세로 화면으로 돌아왔습니다. 전투를 이어갑니다.');
  }, [landscapeGate, pauseIfPlaying, resumeRun]);

  // 전환 연출 중도 무한모드 진행 중이다. 여기서 빠지면 전환 중 첫 클릭이 확인 없이 바로 나간다(CMD-20261211-002).
  const requestExit = useCallback(() => {
    const s = stateRef.current;
    const inProgress = mode === 'endless' && (s.overlay === 'bossTurn' || s.overlay === 'playerTurn' || s.overlay === 'transition' || s.overlay === 'paused');
    if (!inProgress || exitArmed) {
      onExit();
      return;
    }
    setExitArmed(true);
    setMessage('이번 판 기록은 저장되지 않습니다. 한 번 더 누르면 기록 없이 나갑니다.');
  }, [exitArmed, mode, onExit]);

  const beginPlayerTurn = useCallback(() => {
    const s = stateRef.current;
    s.turn = 'player';
    s.overlay = 'playerTurn';
    fadeCollapseCharge(s.engine);
    s.engine = createVoidEngine();
    s.counterTimer = COUNTER_WINDOW;
    s.counterFlash = 0;
    s.rampageActive = false;
    setTurn('player');
    setOverlay('playerTurn');
    setRampageOn(false);
    setMessage('공격 기회! 스페이스바 또는 클릭으로 공격하세요.');
    sfx.counterReady();
  }, []);
  const beginPlayerTurnRef = useRef(beginPlayerTurn);
  beginPlayerTurnRef.current = beginPlayerTurn;

  const modsFor = useCallback((stage: number, currentCycle: number): VoidMods => {
    if (mode === 'endless') {
      const row = voidCycleRow(currentCycle);
      return {
        pullScale: row.pullScale,
        bulletBonus: row.bulletBonus,
        speedScale: row.speedScale,
        compressDepth: row.compressDepth,
        cadenceScale: row.cadenceScale,
      };
    }
    if (isPractice) {
      return practiceTier === 'enhanced' ? { bulletBonus: 4, speedScale: 1.06, cadenceScale: 0.88 } : {};
    }
    if (mode === 'impossible' && stage === 4) return { bulletBonus: 4, cadenceScale: 0.92 };
    return {};
  }, [isPractice, mode, practiceTier]);

  const startBossTurn = useCallback((patterns: VoidPattern[], stageOverride?: number, cycleOverride?: number) => {
    const s = stateRef.current;
    const stage = stageOverride ?? hpToStage(Math.max(BOSS_MAX_HP - s.bossHits * 4, 1));
    const currentCycle = cycleOverride ?? s.cycle;
    s.turn = 'boss';
    s.overlay = 'bossTurn';
    fadeCollapseCharge(s.engine);
    s.engine = createVoidEngine();
    s.patterns = patterns;
    s.stageNo = stage;
    s.cycle = currentCycle;
    s.mods = modsFor(stage, currentCycle);
    s.attackDuration = mode === 'endless'
      ? voidWindow('endless', currentCycle)
      : mode === 'impossible'
        ? IMPOSSIBLE_ATTACK_DURATION
        : ATTACK_DURATION;
    s.attackTimer = s.attackDuration;
    s.rampageActive = false;
    if (stage !== announcedStageRef.current) {
      announcedStageRef.current = stage;
      sfx.voidPhase();
      voidPhaseBurst(s.fx, s.engine.core.x, s.engine.core.y);
    }
    const events: VoidEvent[] = [];
    for (const pattern of patterns) {
      events.push(...startVoidPattern(s.engine, pattern, voidDifficulty, stage, s.player, s.mods));
    }
    playEvents(events);
    sfx.voidPull();
    setTurn('boss');
    setOverlay('bossTurn');
    setStageNo(stage);
    setCycle(currentCycle);
    if (patterns.length > 1) {
      setMessage(`${patterns.map((p) => PATTERN_LABEL[p]).join(' · ')} — 동시에 몰아친다!`);
    } else {
      setMessage(PATTERN_MSG[patterns[0]]);
    }
  }, [modsFor, mode, voidDifficulty]);
  const startBossTurnRef = useRef<(patterns: VoidPattern[], stageOverride?: number, cycleOverride?: number) => void>(() => {});
  startBossTurnRef.current = startBossTurn;

  const startBattle = useCallback(() => {
    sound.init();
    sfx.battleStart();
    clockRef.current.start();
    setSurvivalMs(0);
    setRunOutcome(null);
    setUnlockedHidden([]);
    hiddenGrantedRef.current = false;
    setHiddenSaveHint(null);
    setHiddenSaveLimitHint(null);
    bandTrackerRef.current = createVoidBandTracker();
    surpassShownRef.current = false;
    setSurpassFlash(false);
    if (practiceCounterOnly) {
      // CMD-20261225-054 반격 타이밍 전용: 공격 창 없이 첫 반격 창(270)을 연다(엔진은 빈 상태 유지).
      const s = stateRef.current;
      s.cp = createCounterPracticeState();
      s.counterTimer = s.cp.timer;
      s.counterFlash = 0;
      s.collapseFade = null;
      s.engine = createVoidEngine();
      s.patterns = [];
      s.overlay = 'playerTurn';
      s.turn = 'player';
      setOverlay('playerTurn');
      setTurn('player');
      setMessage(COUNTER_WINDOW_MESSAGE);
      sfx.counterReady();
      return;
    }
    const first = isPractice
      ? [practicePattern ?? 'collapse']
      : voidStagePatterns(1, voidDifficulty);
    startBossTurnRef.current(first, 1, 1);
    if (mode === 'endless') {
      const accent = voidAccent(1);
      stateRef.current.cycleBanner = {
        text: 'CYCLE 1',
        sub: `1사이클 · ${voidCycleHeadline(1)}`,
        life: 60,
        maxLife: 60,
        accent: accent.main,
        soft: accent.soft,
      };
    }
  }, [isPractice, mode, practiceCounterOnly, practicePattern, voidDifficulty]);
  const startBattleRef = useRef(startBattle);
  startBattleRef.current = startBattle;

  const startRampage = useCallback(() => {
    const s = stateRef.current;
    s.turn = 'boss';
    s.overlay = 'bossTurn';
    fadeCollapseCharge(s.engine);
    s.engine = createVoidEngine();
    s.patterns = [];
    s.rampageActive = true;
    s.rampageStarted = true;
    s.rampagePhase = -1;
    s.rampageTick = 0;
    s.attackTimer = VOID_RAMPAGE_WARNING + VOID_RAMPAGE_DURATION;
    setTurn('boss');
    setOverlay('bossTurn');
    setRampageOn(true);
    setMessage('특이점이 임계를 넘었다… 공허의 폭주를 견뎌라!');
    voidRampageBurst(s.fx, s.engine.core.x, s.engine.core.y);
    sfx.voidRampage();
  }, []);
  const startRampageRef = useRef(startRampage);
  startRampageRef.current = startRampage;

  /**
   * 전투 시작 단추 하나로 일반 시작과 테스트 진입을 가름한다.
   * 테스트 진입은 4단계를 클리어한 것으로 치지 않는다 — `bossHits`는 0으로 두고
   * `startRampage`만 직접 호출해 흐름·타임표를 일반 폭주와 동일하게 쓴다.
   */
  const beginRun = useCallback(() => {
    if (!isPlaytestVoid) {
      startBattleRef.current();
      return;
    }
    sound.init();
    clockRef.current.start();
    setSurvivalMs(0);
    setRunOutcome(null);
    setUnlockedHidden([]);
    hiddenGrantedRef.current = false;
    setHiddenSaveHint(null);
    setHiddenSaveLimitHint(null);
    bandTrackerRef.current = createVoidBandTracker();
    surpassShownRef.current = false;
    setSurpassFlash(false);
    stateRef.current.bossHits = 0;
    stateRef.current.stageNo = 4;
    setBossHits(0);
    setStageNo(4);
    startRampageRef.current();
  }, [isPlaytestVoid]);
  const beginRunRef = useRef(beginRun);
  beginRunRef.current = beginRun;

  const advanceEndless = useCallback(() => {
    const s = stateRef.current;
    const nextStage = s.stageNo >= 4 ? 1 : s.stageNo + 1;
    const nextCycle = s.stageNo >= 4 ? s.cycle + 1 : s.cycle;
    s.overlay = 'transition';
    s.turn = 'boss';
    fadeCollapseCharge(s.engine);
    s.engine = createVoidEngine();
    s.stageNo = nextStage;
    s.cycle = nextCycle;
    announcedStageRef.current = nextStage;
    setOverlay('transition');
    setTurn('boss');
    setStageNo(nextStage);
    setCycle(nextCycle);
    if (nextStage === 1) {
      s.bossHits = 0;
      setBossHits(0);
      const accent = voidAccent(nextCycle);
      s.cycleBanner = {
        text: `CYCLE ${nextCycle}`,
        sub: `${nextCycle}사이클 · ${voidCycleHeadline(nextCycle)}`,
        life: 78,
        maxLife: 78,
        accent: accent.main,
        soft: accent.soft,
      };
      voidCycleBurst(s.fx, s.engine.core.x, s.engine.core.y, nextCycle);
      sfx.voidCycle();
      setMessage(`사이클 ${nextCycle} — 공간이 다시 접힌다! ${voidCycleHeadline(nextCycle)} 구간이다.`);
    } else {
      voidPhaseBurst(s.fx, s.engine.core.x, s.engine.core.y);
      sfx.voidPhase();
      setMessage(`${nextStage}단계 — 보이드의 공격이 이어진다!`);
    }
    scheduleTransition(() => {
      if (stateRef.current.overlay !== 'transition') return;
      startBossTurnRef.current(voidStagePatterns(nextStage, voidDifficulty, nextCycle), nextStage, nextCycle);
    }, 780);
  }, [voidDifficulty, scheduleTransition]);
  const advanceEndlessRef = useRef(advanceEndless);
  advanceEndlessRef.current = advanceEndless;

  const dealDamageToBoss = useCallback((perfect: boolean) => {
    const s = stateRef.current;
    s.bossHits += 1;
    s.hurtFlash = perfect ? 34 : 24;
    if (perfect) {
      s.counterFlash = 16;
      addFreeze(s.fx, 7);
      addFlash(s.fx, 7, 'rgba(196, 181, 253, 1)', 0.3);
      addShake(s.fx, 10, 3.6);
      addWave(s.fx, { x: s.engine.core.x, y: s.engine.core.y, r0: 16, r1: 170, life: 22, color: 'rgba(196, 181, 253, 0.95)', width: 5 });
      spawnBurst(s.engine.core.x, s.engine.core.y, '#c4b5fd', 46, s.particles);
      s.floats.push({ x: s.engine.core.x, y: s.engine.core.y - 88, text: '완벽한 반격!', life: 60, color: '#c4b5fd' });
    } else {
      addShake(s.fx, 6, 2);
      addWave(s.fx, { x: s.engine.core.x, y: s.engine.core.y, r0: 12, r1: 96, life: 18, color: 'rgba(226, 232, 240, 0.7)', width: 3 });
      spawnBurst(s.engine.core.x, s.engine.core.y, '#fbbf24', 30, s.particles);
    }
    s.floats.push({ x: s.engine.core.x, y: s.engine.core.y - 60, text: '강타!', life: 50, color: '#fbbf24' });
    setBossHits(s.bossHits);
    if (perfect) sfx.perfectCounter();
    else sfx.counterHit();

    if (s.bossHits >= BOSS_HITS_TO_WIN) {
      s.overlay = 'victory';
      setOverlay('victory');
      sfx.victory();
      setMessage(mode === 'impossible'
        ? '폭주까지 견디고 공허의 지배자 보이드를 쓰러뜨렸다!'
        : '공허의 지배자 보이드를 쓰러뜨렸다!');
      // 히든 업적 「사건의 지평선」: 어려움 전용 · 밴드 7.5초 연속 · 무피격 클리어
      const bandResult = bandTrackerRef.current.result();
      if (!isPlaytestVoid && evaluateVoidAchievement({ isPractice, outcome: 'victory', difficulty }, bandResult.bestHoldMs, bandResult.everDamaged)) {
        const granted = grantAchievement({
          id: 'void.eventHorizon',
          bossId: 'void',
          difficulty,
          metric: {
            key: 'voidBandHoldMs',
            value: bandResult.bestHoldMs,
            threshold: ACHIEVEMENT_THRESHOLDS.voidBandHoldMs,
          },
          run: { survivalMs: clockRef.current.elapsedMs(), cycle: 1, stage: Math.min(4, Math.max(1, s.stageNo)) as 1 | 2 | 3 | 4, outcome: 'victory' },
        });
        if (granted.granted) {
          hiddenGrantedRef.current = true;
          setHiddenSaveHint(achievementSaveStateLabel(granted));
          setHiddenSaveLimitHint(achievementSaveLimitHint(granted));
          setUnlockedHidden((prev) => [...prev, achievementName('void.eventHorizon')]);
        }
      }
      if ((mode === 'normal' || mode === 'impossible') && !isPlaytestVoid && !savedRef.current) {
        savedRef.current = true;
        const survivalMs = clockRef.current.elapsedMs();
        // 개인 최고 기록은 로컬에 먼저 반영하고, DB 저장은 별도 호출로 시도한다.
        submitRun({
          bossId: 'void',
          mode,
          difficulty,
          outcome: 'victory',
          survivalMs,
          hpLeft: s.playerHp,
          cycle: 1,
          stage: Math.min(4, Math.max(1, s.stageNo)) as 1 | 2 | 3 | 4,
        });
        if (VOID_DB_ENABLED) {
          saveRecord({ result: 'victory', boss_id: 'void', maze_seconds: Math.floor(survivalMs / 1000), hp_left: s.playerHp })
            .catch((error: unknown) => console.error('[Void DB] 승리 기록 저장 실패:', error));
        }
      }
      return;
    }

    const nextStage = hpToStage(BOSS_MAX_HP - s.bossHits * 4);
    s.overlay = 'transition';
    s.turn = 'boss';
    s.stageNo = nextStage;
    fadeCollapseCharge(s.engine);
    s.engine = createVoidEngine();
    setOverlay('transition');
    setTurn('boss');
    setStageNo(nextStage);
    setMessage(`${perfect ? '완벽한 반격!' : '유효타!'} 보이드의 공허가 흔들린다. (${s.bossHits}/${BOSS_HITS_TO_WIN})`);
    scheduleTransition(() => {
      if (stateRef.current.overlay !== 'transition') return;
      startBossTurnRef.current(voidStagePatterns(nextStage, voidDifficulty, s.cycle), nextStage);
    }, TRANSITION_MS);
  }, [difficulty, isPractice, mode, isPlaytestVoid, voidDifficulty, scheduleTransition]);

  const damagePlayer = useCallback((amount: number) => {
    const s = stateRef.current;
    if (s.player.hp <= 0 || s.overlay === 'defeat' || s.player.invuln > 0) return;
    s.player.hp = Math.max(0, s.player.hp - amount);
    s.playerHp = s.player.hp;
    s.player.invuln = 90;
    setPlayerHp(s.player.hp);
    addShake(s.fx, 8, 3);
    addFlash(s.fx, 5, 'rgba(244, 63, 94, 1)', 0.2);
    spawnBurst(s.player.x, s.player.y, '#f43f5e', 16, s.particles);
    s.floats.push({ x: s.player.x, y: s.player.y - 20, text: amount > 1 ? '큰 피해!' : '피해!', life: 40, color: '#f43f5e' });
    sfx.playerHit();
    if (s.player.hp <= 0) {
      s.overlay = 'defeat';
      setOverlay('defeat');
      sfx.defeat();
      const survivalMs = clockRef.current.elapsedMs();
      setSurvivalMs(survivalMs);
      if (mode === 'endless') {
        const cycle = s.cycle;
        const stage = Math.min(4, Math.max(1, s.stageNo)) as 1 | 2 | 3 | 4;
        const submitted = submitRun({ bossId: 'void', mode, difficulty, outcome: 'defeat', survivalMs, hpLeft: 0, cycle, stage });
        setBestRecord(submitted.best);
        setRunOutcome({ ...outcomeFromSubmit(submitted, bestKey('void', 'endless', difficulty)), survivalMs, cycle, stage });
        setMessage(`공허에 삼켜졌다... 생존 ${formatDuration(survivalMs)} · ${formatReach('void', cycle, stage)}`);
      } else {
        setMessage(isPlaytestVoid
          ? `[TEST] 폭주 견디기 종료 · 생존 ${formatDuration(survivalMs)}`
          : '공허에 삼켜졌다... 다시 도전하자.');
        if (!isPractice && !isPlaytestVoid && !savedRef.current) {
          savedRef.current = true;
          submitRun({
            bossId: 'void',
            mode,
            difficulty,
            outcome: 'defeat',
            survivalMs,
            hpLeft: 0,
            cycle: 1,
            stage: Math.min(4, Math.max(1, s.stageNo)) as 1 | 2 | 3 | 4,
          });
          if (VOID_DB_ENABLED) {
            saveRecord({ result: 'defeat', boss_id: 'void', maze_seconds: Math.floor(survivalMs / 1000), hp_left: 0 })
              .catch((error: unknown) => console.error('[Void DB] 패배 기록 저장 실패:', error));
          }
        }
      }
    }
  }, [difficulty, isPractice, mode, isPlaytestVoid]);
  const damagePlayerRef = useRef(damagePlayer);
  damagePlayerRef.current = damagePlayer;

  /**
   * CMD-20261225-054 — 반격 전용 연습 결과 연출(완벽·정상).
   * 실전 `dealDamageToBoss`의 연출·효과음만 그대로 쓰고, 보스 피해·단계·승리·업적·기록 제출 경로는 타지 않는다.
   */
  const playCounterPracticeHit = useCallback((perfect: boolean) => {
    const s = stateRef.current;
    const core = s.engine.core;
    s.hurtFlash = perfect ? 34 : 24;
    if (perfect) {
      s.counterFlash = 16;
      addFreeze(s.fx, 7);
      addFlash(s.fx, 7, 'rgba(196, 181, 253, 1)', 0.3);
      addShake(s.fx, 10, 3.6);
      addWave(s.fx, { x: core.x, y: core.y, r0: 16, r1: 170, life: 22, color: 'rgba(196, 181, 253, 0.95)', width: 5 });
      spawnBurst(core.x, core.y, '#c4b5fd', 46, s.particles);
      s.floats.push({ x: core.x, y: core.y - 88, text: '완벽한 반격!', life: 60, color: '#c4b5fd' });
    } else {
      addShake(s.fx, 6, 2);
      addWave(s.fx, { x: core.x, y: core.y, r0: 12, r1: 96, life: 18, color: 'rgba(226, 232, 240, 0.7)', width: 3 });
      spawnBurst(core.x, core.y, '#fbbf24', 30, s.particles);
    }
    s.floats.push({ x: core.x, y: core.y - 60, text: '강타!', life: 50, color: '#fbbf24' });
    if (perfect) sfx.perfectCounter();
    else sfx.counterHit();
    s.overlay = 'transition';
    s.turn = 'boss';
    setOverlay('transition');
    setTurn('boss');
    setMessage(perfect ? '완벽한 반격! 다음 반격 창이 열립니다.' : '유효타! 다음 반격 창이 열립니다.');
  }, []);

  const attackBoss = useCallback(() => {
    const s = stateRef.current;
    if (s.overlay !== 'playerTurn' || s.turn !== 'player') return;
    if (practiceCounterOnly) {
      // CMD-20261225-054: 창당 입력 1회 소비는 공통 모듈이 관리한다(중복 입력·repeat·홀드 입력은 null).
      const pressed = pressCounterPractice(s.cp);
      if (!pressed) return;
      s.cp = pressed.state;
      s.counterTimer = s.cp.timer;
      sound.init();
      playCounterPracticeHit(pressed.result === 'perfect');
      return;
    }
    sound.init();
    dealDamageToBoss(isPerfectTiming(s.counterTimer));
    if (s.bossHits >= BOSS_HITS_TO_WIN) return;
    s.overlay = 'transition';
    s.turn = 'boss';
    setOverlay('transition');
    setTurn('boss');
  }, [dealDamageToBoss, playCounterPracticeHit, practiceCounterOnly]);

  const missCounter = useCallback(() => {
    const s = stateRef.current;
    if (s.overlay !== 'playerTurn' || s.turn !== 'player') return;
    const stage = hpToStage(Math.max(BOSS_MAX_HP - s.bossHits * 4, 1));
    s.floats.push({ x: s.engine.core.x, y: s.engine.core.y - 60, text: '타이밍 놓침', life: 45, color: '#94a3b8' });
    startBossTurn(isPractice && practicePattern ? [practicePattern] : voidStagePatterns(stage, voidDifficulty, s.cycle), stage);
    setMessage('반격 타이밍을 놓쳤다! 보이드가 다시 움직인다.');
    sfx.miss();
  }, [isPractice, practicePattern, startBossTurn, voidDifficulty]);
  const missCounterRef = useRef(missCounter);
  missCounterRef.current = missCounter;

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (KEYS[e.code]) {
        stateRef.current.keys.add(e.code);
        e.preventDefault();
      }
      if (e.code === 'Space') {
        // CMD-20261225-055 P0-A: 반격 전용 연습에서 포커스된 버튼의 Space는 버튼을 활성화한다(접근성).
        // 전투 영역·캔버스·배경(버튼 아님)의 Space만 기존처럼 반격으로 처리하고, 비연습·미러·일반 전투는 그대로다.
        const target = e.target;
        const targetIsButton = target instanceof HTMLElement && target.closest('button') !== null;
        if (isCounterPracticeButtonSpace(practiceCounterOnly, e.code, targetIsButton)) return;
        e.preventDefault();
        // CMD-20261222-007 P0-B 경계 ①: OS 키 자동 반복(repeat)은 새 반격 입력이 아니다 —
        // Space를 누른 채 다음 반격 창을 맞아도 자동 소비되지 않고, 새로 누른 입력만 1회 소비한다.
        if (e.repeat) return;
        const s = stateRef.current;
        if (s.overlay === 'intro') startBattleRef.current();
        else if (s.overlay === 'playerTurn') attackBoss();
      }
      if (e.code === 'Enter' && !e.repeat && (stateRef.current.overlay === 'victory' || stateRef.current.overlay === 'defeat')) {
        // 연습은 인트로 없이 같은 패턴을 곧바로 다시 시작한다(PC-04).
        if (isPractice) restartPracticeRef.current();
        else resetGameRef.current();
      }
    };
    const up = (e: KeyboardEvent) => stateRef.current.keys.delete(e.code);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resetGameRef = useRef<() => void>(() => {});
  const restartPracticeRef = useRef<() => void>(() => {});

  const resetGame = () => {
    sound.init();
    savedRef.current = false;
    announcedStageRef.current = 1;
    bandTrackerRef.current = createVoidBandTracker();
    setUnlockedHidden([]);
    hiddenGrantedRef.current = false;
    setHiddenSaveHint(null);
    setHiddenSaveLimitHint(null);
    setPlayerHp(PLAYER_MAX_HP);
    setBossHits(0);
    setStageNo(1);
    setCycle(1);
    setRampageOn(false);
    setSurvivalMs(0);
    setRunOutcome(null);
    surpassShownRef.current = false;
    setSurpassFlash(false);
    setTurn('boss');
    setOverlay('intro');
    setMessage('공허의 지배자 보이드가 모습을 드러냈다!');
    clockRef.current.reset();
    const s = stateRef.current;
    s.player = { x: ARENA.w / 2, y: ARENA.h - 84, hp: PLAYER_MAX_HP, invuln: 0 };
    s.engine = createVoidEngine();
    s.collapseFade = null;
    s.patterns = ['collapse'];
    s.playerHp = PLAYER_MAX_HP;
    s.bossHits = 0;
    s.overlay = 'intro';
    s.turn = 'boss';
    s.particles = [];
    s.floats = [];
    s.keys.clear();
    s.joystick = { x: 0, y: 0 };
    s.stageNo = 1;
    s.cycle = 1;
    s.mods = {};
    s.attackTimer = ATTACK_DURATION;
    s.rampageActive = false;
    s.rampageStarted = false;
    s.rampagePhase = -1;
    s.rampageTick = 0;
    s.cycleBanner = null;
    s.hurtFlash = 0;
    s.counterTimer = 0;
    s.counterFlash = 0;
    s.fx = createFx();
    s.tick = 0;
    setGameKey((k) => k + 1);
  };
  resetGameRef.current = resetGame;

  /**
   * CMD-20261225-051 PC-03 — 연습 전용 '패턴 다시'.
   * 같은 보스·패턴·티어 유지 · HP/위치/무적 복구 · 엔진(탄환·압축·중력·예고)·예약 타이머 초기화 ·
   * 인트로 생략 즉시 시작 · gameKey 유지(rAF 재생성 0) · 기록·업적 경로 없음(미러 restartPattern 계약).
   */
  const restartPractice = useCallback(() => {
    if (!isPractice || !practicePattern) return;
    const s = stateRef.current;
    for (const id of pendingTimersRef.current) window.clearTimeout(id);
    pendingTimersRef.current = [];
    transitionRef.current = null;
    sound.init();
    savedRef.current = false;
    announcedStageRef.current = 1;
    bandTrackerRef.current = createVoidBandTracker();
    setUnlockedHidden([]);
    hiddenGrantedRef.current = false;
    setHiddenSaveHint(null);
    setHiddenSaveLimitHint(null);
    setPlayerHp(PLAYER_MAX_HP);
    setBossHits(0);
    setStageNo(1);
    setCycle(1);
    setRampageOn(false);
    setSurvivalMs(0);
    setRunOutcome(null);
    surpassShownRef.current = false;
    setSurpassFlash(false);
    clockRef.current.reset();
    clockRef.current.start();
    s.player = { x: ARENA.w / 2, y: ARENA.h - 84, hp: PLAYER_MAX_HP, invuln: 0 };
    s.engine = createVoidEngine();
    s.collapseFade = null;
    s.patterns = [practicePattern];
    s.playerHp = PLAYER_MAX_HP;
    s.bossHits = 0;
    s.turn = 'boss';
    s.particles = [];
    s.floats = [];
    s.keys.clear();
    s.joystick = { x: 0, y: 0 };
    s.stageNo = 1;
    s.cycle = 1;
    s.mods = {};
    s.attackDuration = ATTACK_DURATION;
    s.attackTimer = ATTACK_DURATION;
    s.rampageActive = false;
    s.rampageStarted = false;
    s.rampagePhase = -1;
    s.rampageTick = 0;
    s.cycleBanner = null;
    s.hurtFlash = 0;
    s.counterTimer = 0;
    s.counterFlash = 0;
    s.fx = createFx();
    s.tick = 0;
    if (practiceCounterOnly) {
      // CMD-20261225-054: 반격 전용 다시 시작 — 상태 기계를 새 첫 창(270)으로 초기화하고 바로 연다.
      s.cp = resetCounterPracticeState();
      s.counterTimer = s.cp.timer;
      s.engine = createVoidEngine();
      s.collapseFade = null;
      s.patterns = [];
      s.overlay = 'playerTurn';
      s.turn = 'player';
      setOverlay('playerTurn');
      setTurn('player');
      sfx.battleStart();
      sfx.counterReady();
      setMessage(COUNTER_WINDOW_MESSAGE);
      return;
    }
    sfx.battleStart();
    startBossTurnRef.current([practicePattern], 1, 1);
    setMessage(`${practicePrimary} — 패턴을 처음부터 다시 시작합니다.`);
  }, [isPractice, practiceCounterOnly, practicePattern, practicePrimary]);
  restartPracticeRef.current = restartPractice;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const s = stateRef.current;

    /** 패턴 유지: 각 패턴의 타이머가 끝나면 같은 패턴을 다시 발동한다(새 공격 종류는 추가하지 않는다). */
    const maintainPatterns = () => {
      const events: VoidEvent[] = [];
      for (const pattern of s.patterns) {
        if (!voidPatternDue(s.engine, pattern)) continue;
        events.push(...startVoidPattern(s.engine, pattern, voidDifficulty, s.stageNo, s.player, s.mods));
      }
      playEvents(events);
    };

    const endAttackWindow = () => {
      if (isPractice && practicePattern) {
        startBossTurnRef.current([practicePattern]);
        return;
      }
      if (mode === 'endless') {
        advanceEndlessRef.current();
        return;
      }
      if (mode === 'impossible' && s.stageNo === 4 && !s.rampageStarted) {
        startRampageRef.current();
        return;
      }
      beginPlayerTurnRef.current();
    };

    /** 최종 폭주: 시간표 구간마다 패턴 조합을 바꾼다(모든 패턴을 동시에 최대로 겹치지 않는다). */
    const stepRampage = () => {
      s.rampageTick += 1;
      const total = VOID_RAMPAGE_WARNING + VOID_RAMPAGE_DURATION;
      s.attackTimer = Math.max(0, total - s.rampageTick);
      if (s.rampageTick < VOID_RAMPAGE_WARNING) return; // 예열: 공격 없음
      const run = s.rampageTick - VOID_RAMPAGE_WARNING;
      if (run >= VOID_RAMPAGE_DURATION) {
        s.rampageActive = false;
    fadeCollapseCharge(s.engine);
        s.engine = createVoidEngine();
        s.patterns = [];
        // 마지막 반격 전에 명확한 예고를 준다.
        addFlash(s.fx, 10, 'rgba(196, 181, 253, 1)', 0.28);
        sfx.voidPhase();
        beginPlayerTurnRef.current();
        return;
      }
      const phaseIndex = VOID_RAMPAGE_PHASES.findIndex((phase, index) =>
        run >= VOID_RAMPAGE_STARTS[index] && run < VOID_RAMPAGE_STARTS[index] + phase.duration,
      );
      if (phaseIndex >= 0 && phaseIndex !== s.rampagePhase) {
        s.rampagePhase = phaseIndex;
    fadeCollapseCharge(s.engine);
        s.engine = createVoidEngine();
        const phase = VOID_RAMPAGE_PHASES[phaseIndex];
        s.patterns = phase.patterns;
        s.mods = phase.mods;
        const events: VoidEvent[] = [];
        for (const pattern of phase.patterns) {
          events.push(...startVoidPattern(s.engine, pattern, 'impossible', 4, s.player, phase.mods));
        }
        playEvents(events);
        setMessage(phase.message);
      }
      maintainPatterns();
    };

    const loop = (now: number) => {
      if (!pacerRef.current.shouldStep(now)) {
        raf = requestAnimationFrame(loop);
        return;
      }
      s.tick += 1;
      // 프레임 시작 시점 HP. 히든 업적의 무피격 판정 기준이다.
      const hpBefore = s.playerHp;
      const fx = s.fx;
      stepFx(fx);
      const frozen = fx.freeze > 0;
      if (frozen) fx.freeze -= 1;
      const inPlay = s.overlay === 'bossTurn' || s.overlay === 'playerTurn';
      clockRef.current.advance(inPlay && !frozen);

      // CMD-20261225-054 — 반격 타이밍 전용 연습: 활성 게임 틱(히트스톱·일시정지 제외)에서만 공통 상태 기계를 진행한다.
      if (practiceCounterOnly && !frozen && (s.overlay === 'playerTurn' || s.overlay === 'transition')) {
        const step = stepCounterPractice(s.cp);
        s.cp = step.state;
        s.counterTimer = step.state.timer;
        if (step.event === 'miss') {
          s.floats.push({ x: s.engine.core.x, y: s.engine.core.y - 60, text: '타이밍 놓침', life: 45, color: '#94a3b8' });
          s.overlay = 'transition';
          s.turn = 'boss';
          setOverlay('transition');
          setTurn('boss');
          setMessage('타이밍을 놓쳤다 — 다시 시도합니다.');
          sfx.miss();
        } else if (step.event === 'reopen') {
          s.overlay = 'playerTurn';
          s.turn = 'player';
          setOverlay('playerTurn');
          setTurn('player');
          setMessage(COUNTER_WINDOW_MESSAGE);
          sfx.counterReady();
        }
      }

      if (!practiceCounterOnly && s.overlay === 'bossTurn' && !frozen) {
        if (s.rampageActive) {
          stepRampage();
        } else {
          maintainPatterns();
          s.attackTimer -= 1;
          if (s.attackTimer <= 0 && s.player.hp > 0) endAttackWindow();
        }
        // 중력장·탄환·압축 판정은 공격 창에서만 진행한다(반격 창은 안전).
        const result = stepVoid(s.engine, voidDifficulty, s.player, s.mods);
        playEvents(result.events);
        const hit = voidHitTest(s.engine, s.player.x, s.player.y, 7);
        if (result.damage > 0 || hit > 0) damagePlayerRef.current(Math.max(result.damage, hit));
        if (s.tick % 60 === 0) sfx.voidPull();
      }

      if (inPlay && !frozen) {
        if (!practiceCounterOnly && s.overlay === 'playerTurn') {
          s.counterTimer -= 1;
          if (s.counterTimer <= 0) missCounterRef.current();
        }
        // 중력은 프레임당 변위로 직접 더한다(속도 누적 없음). 최대치는 항상 플레이어 속도의 46% 이하.
        // CMD-20261225-054: 반격 전용 연습에서는 중력·압축 등 실제 공격 진행 0 — 중력을 적용하지 않는다.
        const gravity = practiceCounterOnly ? { x: 0, y: 0 } : voidPlayerGravity(s.engine, s.player, voidDifficulty, s.mods);
        const speed = s.overlay === 'playerTurn' ? 4.2 : 2.6;
        let dx = s.joystick.x;
        let dy = s.joystick.y;
        for (const k of s.keys) {
          const v = KEYS[k];
          if (v) {
            dx += v[0];
            dy += v[1];
          }
        }
        const len = Math.hypot(dx, dy);
        if (len > 0) {
          const strength = Math.min(1, len);
          dx = (dx / len) * speed * strength;
          dy = (dy / len) * speed * strength;
        } else {
          dx = 0;
          dy = 0;
        }
        s.player.x = Math.min(ARENA.w - 14, Math.max(14, s.player.x + dx + gravity.x));
        s.player.y = Math.min(ARENA.h - 14, Math.max(14, s.player.y + dy + gravity.y));
        if (s.player.invuln > 0) s.player.invuln -= 1;
        if (s.hurtFlash > 0) s.hurtFlash -= 1;
      }

      // 히든 업적 「사건의 지평선」: 플레이어 이동이 끝난 좌표와 이번 프레임 코어로 거리를 잰다.
      // 반격 창(엔진 정지)·일시정지·히트스톱은 누적하지 않는다.
      {
        const dx = s.player.x - s.engine.core.x;
        const dy = s.player.y - s.engine.core.y;
        bandTrackerRef.current.step({
          inBand: isVoidBandDistance(Math.hypot(dx, dy)),
          active: s.overlay === 'bossTurn' && !frozen,
          damaged: s.playerHp < hpBefore,
        });
      }

      if (s.counterFlash > 0) s.counterFlash -= 1;
      stepParticles(s.particles);
      s.particles = s.particles.filter((p) => p.life > 0);
      stepFloats(s.floats);
      s.floats = s.floats.filter((f) => f.life > 0);

      // ---- draw ----
      const core = s.engine.core;
      drawVoidArena(ctx, s.tick, core);

      if (mode === 'endless' && s.overlay !== 'intro' && fxEnabled()) {
        drawCycleAura(ctx, s.cycle, s.tick, voidAccent(s.cycle), s.cycleBanner ? 1 : 0.7);
      }

      if (s.rampageActive && fxEnabled()) {
        const pulse = 0.18 + 0.12 * Math.sin(s.tick * 0.16);
        const gradient = ctx.createRadialGradient(ARENA.w / 2, ARENA.h / 2, 120, ARENA.w / 2, ARENA.h / 2, 360);
        gradient.addColorStop(0, 'rgba(127, 29, 29, 0)');
        gradient.addColorStop(1, `rgba(190, 18, 60, ${pulse})`);
        ctx.save();
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, ARENA.w, ARENA.h);
        ctx.restore();
      }

      if (s.rampageActive && s.rampageTick < VOID_RAMPAGE_WARNING) {
        const warningProgress = s.rampageTick / VOID_RAMPAGE_WARNING;
        // CMD-20261222-006 P0-A: sin(tick*0.35) ≈ 3.34Hz → 0.2(≈1.91Hz) 완만한 예열 링
        const glow = 0.45 + 0.4 * (0.5 + 0.5 * Math.sin(s.tick * 0.2));
        ctx.save();
        ctx.strokeStyle = `rgba(248, 113, 113, ${glow})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(core.x, core.y, 104 - 36 * warningProgress, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }

      const shake = shakeOffset(fx, s.tick);
      ctx.save();
      ctx.translate(shake.x, shake.y);

      drawVoidField(ctx, s.engine, s.tick, 0.8);
      drawVoidCollapse(ctx, s.engine, s.tick);
      // 차지 링 페이드(연출 전용): 그리기 단계에서만 12f 동안 알파를 줄인다.
      if (s.collapseFade) {
        drawVoidCollapseFade(ctx, s.collapseFade, s.tick);
        s.collapseFade.timer -= 1;
        if (s.collapseFade.timer <= 0) s.collapseFade = null;
      }
      drawVoidCore(
        ctx,
        core.x,
        core.y,
        s.tick,
        s.hurtFlash,
        s.rampageActive ? 1 : 0,
        s.engine.collapse.phase === 'charge' ? s.engine.collapse.charge : 0,
      );
      drawVoidChromatic(ctx, core.x, core.y, s.tick);
      drawVoidStructures(ctx, s.engine, s.tick);
      drawVoidBullets(ctx, s.engine, s.tick, s.rampageActive ? 1 : 0);
      drawPlayer(ctx, s.player.x, s.player.y, s.player.invuln);
      if (s.overlay === 'playerTurn' && s.turn === 'player') {
        drawCounterTiming(ctx, {
          timer: s.counterTimer,
          tick: s.tick,
          target: { x: core.x, y: core.y, radius: 64 },
          accent: { line: 'rgba(148, 163, 184, 0.95)', perfect: '#c4b5fd', label: '#ddd6fe' },
        });
      }
      if (s.counterFlash > 0 && fxEnabled()) {
        const alpha = Math.min(1, s.counterFlash / 16);
        const flash = ctx.createRadialGradient(core.x, core.y, 10, core.x, core.y, 150);
        flash.addColorStop(0, `rgba(196, 181, 253, ${0.5 * alpha})`);
        flash.addColorStop(1, 'rgba(196, 181, 253, 0)');
        ctx.save();
        ctx.fillStyle = flash;
        ctx.fillRect(core.x - 150, core.y - 150, 300, 300);
        ctx.restore();
      }
      drawParticles(ctx, s.particles);
      drawFloats(ctx, s.floats);
      drawFx(ctx, fx);
      ctx.restore();

      if (s.cycleBanner) {
        drawCycleBanner(ctx, s.cycleBanner);
        s.cycleBanner.life -= 1;
        if (s.cycleBanner.life <= 0) s.cycleBanner = null;
      }

      if (mode === 'endless' && s.overlay !== 'intro' && s.overlay !== 'defeat' && s.tick % 30 === 0) {
        const ms = clockRef.current.elapsedMs();
        setSurvivalMs(ms);
        const best = bestRecordRef.current;
        if (best && !surpassShownRef.current && ms > best.survivalMs) {
          surpassShownRef.current = true;
          setSurpassFlash(true);
          scheduleTimer(() => setSurpassFlash(false), 3200);
        }
      }

      raf = requestAnimationFrame(loop);
    };

    pacerRef.current.reset();
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [gameKey, isPractice, mode, practiceCounterOnly, practicePattern, voidDifficulty, scheduleTimer]);

  const bossHpPercent = Math.max(0, 100 - (bossHits / BOSS_HITS_TO_WIN) * 100);
  const bestProgress = bestRecord && bestRecord.survivalMs > 0
    ? Math.max(0, Math.min(100, (survivalMs / bestRecord.survivalMs) * 100))
    : 0;
  const headerLabel = isPlaytestVoid
    ? '[TEST] 최종 폭주'
    : isPractice
      ? practiceHeader
      : mode === 'endless'
        ? `사이클 ${cycle} · ${stageNo}단계`
        : mode === 'impossible'
          ? (rampageOn ? '최종 폭주' : `${stageNo}단계 · 불가능`)
          : `${stageNo}단계 패턴`;
  const introText = isPlaytestVoid
    ? `[TEST] 불가능 4단계를 통과한 것으로 처리하지 않고 최종 폭주만 바로 시작합니다. 예고 ${(VOID_RAMPAGE_WARNING / 60).toFixed(1)}초 뒤 ${(VOID_RAMPAGE_DURATION / 60).toFixed(1)}초 폭주가 시작되며, 기록·업적·통계에 반영되지 않습니다.`
    : isPractice
    ? practiceIntro
    : mode === 'endless'
      ? '반격 없이 이어지는 중력·공간 공격을 버티며 생존 시간을 기록합니다. 4단계를 마치면 사이클이 오르며 공허가 거세집니다.'
      : mode === 'impossible'
        ? `4단계를 모두 넘기면 특이점이 폭주합니다. 2초 예고 뒤 ${(VOID_RAMPAGE_DURATION / 60).toFixed(1)}초 공격을 버티면 마지막 반격 기회가 열립니다.`
        : '방향키로 하트를 움직여 중력과 탄막을 피하세요. 반격 기회에 금빛 구간을 노려 보이드를 4번 맞히면 승리!';
  // 폭주 HUD: 예열 120f(2초, 공격 없음)와 공격 1,374f(22.9초)를 라벨로 구분한다.
  const rampageWarmupLeft = VOID_RAMPAGE_WARNING - Math.min(stateRef.current.rampageTick, VOID_RAMPAGE_WARNING);
  const rampageRun = Math.max(0, stateRef.current.rampageTick - VOID_RAMPAGE_WARNING);
  const rampageAttackLeft = Math.max(0, VOID_RAMPAGE_DURATION - rampageRun);

  // MH-02: 세로 여백이 모자란 화면에서도 하단 HUD가 화면 밖으로 나가지 않도록 아레나를 남는 높이에 맞춘다.
  const arenaWrapRef = useRef<HTMLDivElement | null>(null);
  const [arenaPx, setArenaPx] = useState(ARENA.w);
  useEffect(() => {
    const el = arenaWrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const fit = () => {
      const rect = el.getBoundingClientRect();
      setArenaPx(Math.max(160, Math.min(ARENA.w, Math.floor(Math.min(rect.width, rect.height)))));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      className="flex min-h-[100dvh] flex-col items-center justify-center gap-1.5 bg-[#05030f] px-4 py-2 text-violet-50 [@media(max-height:760px)]:h-[100dvh]"
      onPointerDownCapture={(event) => {
        sound.init();
        if ((event.target as HTMLElement).closest('button')) sfx.uiClick();
      }}
    >
      {/* MH-03: 1행은 나가기·사운드, 2행은 제목·사이클 라벨로 분리해 좁은 화면에서도 서로 붙지 않는다. */}
      <div className="w-full max-w-[520px] flex flex-col gap-0.5">
        <div className="flex items-center justify-between gap-2">
          <button
            onClick={requestExit}
            className="inline-flex min-h-[44px] items-center whitespace-nowrap text-sm text-violet-200/80 underline underline-offset-4 hover:text-violet-100"
          >
            {exitArmed ? '기록 없이 나가기' : '타이틀로'}
          </button>
          <SoundControls compact />
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <h1 className="min-w-0 flex-1 truncate font-bold tracking-wide text-violet-200">공허의 지배자 보이드</h1>
          <span className="shrink-0 whitespace-nowrap text-xs text-violet-200/60">{headerLabel}</span>
          {isPlaytestVoid && (
            <span className="shrink-0 rounded-sm border border-amber-400/70 bg-amber-400/15 px-1 py-0.5 text-[10px] font-black tracking-widest text-amber-300">
              TEST
            </span>
          )}
        </div>
      </div>

      {isPractice && practiceUi && (
        <div
          role="status"
          aria-label="연습 상태"
          className="flex w-full max-w-[520px] flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg border border-violet-400/30 bg-slate-950/80 px-3 py-1 text-[11px] leading-snug text-violet-100/75"
        >
          <span className="font-bold text-violet-200">{practicePrimary}</span>
          <span>{practiceTierStatus}</span>
          <span className="ml-auto shrink-0 font-bold text-amber-300">기록 미저장</span>
        </div>
      )}

      {!isPractice && mode !== 'endless' && (
        <div className="w-full max-w-[520px]">
          <div className="h-4 bg-slate-900 rounded-full overflow-hidden border border-violet-500/30">
            <div
              className="h-full bg-gradient-to-r from-violet-500 via-fuchsia-400 to-sky-300 transition-all duration-500"
              style={{ width: `${bossHpPercent}%` }}
            />
          </div>
        </div>
      )}

      <div ref={arenaWrapRef} className="flex min-h-0 w-full max-w-[520px] flex-1 items-center justify-center" style={{ maxHeight: ARENA.w }}>
        <div className="relative shrink-0" style={{ width: arenaPx, height: arenaPx }}>
          <canvas
            ref={canvasRef}
            width={ARENA.w}
            height={ARENA.h}
            style={{ width: arenaPx, height: arenaPx }}
            className="rounded-lg shadow-[0_0_40px_rgba(139,92,246,0.25)]"
          onPointerDown={(event) => {
            event.preventDefault();
            // CMD-20261225-055 P0-A: 반격 전용 연습에서 Canvas를 누르면 버튼 포커스를 해제해 다음 Space가 버튼이 아닌 전투 영역 입력이 되게 한다.
            if (practiceCounterOnly && document.activeElement instanceof HTMLElement) document.activeElement.blur();
            sound.init();
            const s = stateRef.current;
            if (s.overlay === 'intro') beginRunRef.current();
            else if (s.overlay === 'playerTurn') attackBoss();
          }}
        />

          <div className="absolute bottom-2 left-2 flex gap-1">
            {Array.from({ length: PLAYER_MAX_HP }).map((_, i) => (
              <span key={i} className={i < playerHp ? 'text-rose-500' : 'text-slate-600'}>
                ♥
              </span>
            ))}
          </div>
        </div>
      </div>

      {showTouchControls && (
        <div className="w-full max-w-[520px] flex justify-start px-2">
          <TouchJoystick onMove={(x, y) => { stateRef.current.joystick = { x, y }; }} />
        </div>
      )}

      {mode === 'endless' && (
        <div className="w-full max-w-[520px] space-y-1 rounded-lg border border-violet-400/25 bg-slate-950/80 px-3 py-1">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-black tracking-wide text-violet-200">
              CYCLE {cycle}
              <span className="flex gap-0.5" aria-hidden>
                {[1, 2, 3, 4].map((n) => (
                  <span
                    key={n}
                    className={`inline-block h-1.5 w-3 rounded-sm ${n <= stageNo ? 'bg-violet-300' : 'bg-slate-700'}`}
                  />
                ))}
              </span>
              <span className="font-semibold text-violet-100/70">{stageNo}단계</span>
            </span>
            <span className="shrink-0 text-xs text-violet-300" title="게임 진행 프레임 기준(60fps 환산)">
              생존 {formatDuration(survivalMs)} <span className="text-violet-100/30">/</span> 최고 {bestRecord ? formatDuration(bestRecord.survivalMs) : '—'}
            </span>
          </div>
          {bestRecord && (
            <div className="flex items-center gap-2">
              <span className="shrink-0 text-[10px] text-violet-100/40">최고 대비</span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-violet-500 via-fuchsia-400 to-amber-200"
                  style={{ width: `${bestProgress}%` }}
                />
              </div>
            </div>
          )}
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="text-violet-100/60">도달 {formatReach('void', cycle, stageNo)}</span>
            <span className={surpassFlash ? 'font-bold text-amber-300' : bestRecord ? 'text-violet-100/60' : 'text-violet-100/40'}>
              {surpassFlash
                ? '최고 기록 돌파!'
                : bestRecord
                  ? `최고 ${formatReach('void', bestRecord.cycle, bestRecord.stage)}`
                  : '첫 기록에 도전 중'}
            </span>
          </div>
        </div>
      )}

      <div className="w-full max-w-[520px] min-h-[44px] flex items-center justify-between gap-3 bg-slate-950/80 border border-violet-500/20 rounded-lg px-3 py-1">
        <p className="min-w-0 flex-1 text-sm text-violet-100/90 break-keep leading-snug">{message}</p>
        {mode === 'impossible' && rampageOn && overlay === 'bossTurn' && (
          rampageWarmupLeft > 0 ? (
            <span
              className="text-xs shrink-0 text-amber-300"
              title="폭주 예고 2초 — 아직 공격이 시작되지 않았습니다"
            >
              폭주 준비 {Math.ceil(rampageWarmupLeft / 60)}s
            </span>
          ) : (
            <span
              className="text-xs shrink-0 text-rose-300"
              title={`공격 ${(VOID_RAMPAGE_DURATION / 60).toFixed(1)}초 중 남은 시간`}
            >
              폭주 {Math.ceil(rampageAttackLeft / 60)}s
            </span>
          )
        )}
        {turn === 'boss' && overlay === 'bossTurn' && !(mode === 'impossible' && rampageOn) && (
          <span className="text-xs shrink-0 text-violet-300">회피 중... {Math.ceil(Math.max(0, stateRef.current.attackTimer) / 60)}s</span>
        )}
        {overlay === 'playerTurn' && (
          <button
            type="button"
            onPointerDown={(event) => { event.preventDefault(); attackBoss(); }}
            onClick={(event) => {
              // CMD-20261225-055 P0-A: 반격 전용 연습에서 공격! 버튼의 키보드 활성화(Space·Enter → click detail 0)만 반격 1회.
              if (isCounterPracticeKeyboardClick(practiceCounterOnly, event.detail)) attackBoss();
            }}
            className="inline-flex min-h-[44px] shrink-0 items-center rounded-full bg-violet-200 px-4 text-sm font-black text-slate-950 shadow-[0_0_18px_rgba(139,92,246,0.35)] transition-transform hover:bg-white active:scale-95"
          >
            공격!
          </button>
        )}
      </div>

      {isPractice && overlay !== 'intro' && (
        <div className="flex w-full max-w-[520px] flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={restartPractice}
            className="inline-flex min-h-[44px] shrink-0 items-center rounded-lg border border-violet-400/40 px-3 text-xs font-bold text-violet-100 hover:bg-violet-400/10"
          >
            {practiceCounterOnly ? '다시 시작' : '패턴 다시'}
          </button>
          <button
            type="button"
            onClick={togglePracticePause}
            className="inline-flex min-h-[44px] shrink-0 items-center rounded-lg border border-violet-400/40 px-3 text-xs font-bold text-violet-100 hover:bg-violet-400/10"
          >
            {overlay === 'paused' ? '재개' : '일시정지'}
          </button>
          {practiceCounterOnly && (
            <button
              type="button"
              onClick={() => onPracticeSelect?.()}
              className="inline-flex min-h-[44px] shrink-0 items-center rounded-lg border border-violet-400/40 px-3 text-xs font-bold text-violet-100 hover:bg-violet-400/10"
            >
              연습 선택으로
            </button>
          )}
          <span className="ml-auto shrink-0 text-[11px] text-amber-300">연습 · 기록 미저장</span>
        </div>
      )}

      {overlay === 'intro' && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#05030f]/70 backdrop-blur-sm">
          <div className="text-center space-y-4 p-6">
            <p className="text-3xl font-bold text-violet-200">공허의 지배자</p>
            <h2 className="text-5xl font-black text-violet-300 tracking-widest">보이드</h2>
            <p className="text-sm text-violet-100/70 max-w-xs mx-auto leading-relaxed">{introText}</p>
            <button
              onClick={() => beginRunRef.current()}
              className="px-8 py-3 rounded-full bg-violet-300 text-slate-950 font-bold hover:bg-white transition-colors"
            >
              {isPractice ? '연습 시작' : '전투 시작'}
            </button>
          </div>
        </div>
      )}

      {overlay === 'paused' && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#05030f]/70 backdrop-blur-sm">
          <div className="text-center space-y-4 p-6">
            <h2 className="text-3xl font-black text-violet-200">일시정지</h2>
            <p className="text-xs text-violet-100/70 max-w-xs mx-auto leading-relaxed">게임 시간과 공격 타이머가 멈췄습니다. 계속하면 잠깐의 무적이 주어집니다.</p>
            <div className="flex gap-3 justify-center">
              <button
                onClick={resumeRun}
                className="px-6 py-2.5 rounded-full bg-violet-400 text-slate-950 font-bold hover:bg-violet-300 transition-colors"
              >
                계속하기
              </button>
              <button
                onClick={onExit}
                className="px-6 py-2.5 rounded-full border border-violet-500/40 text-violet-200 hover:bg-violet-500/10 transition-colors"
              >
                기록 없이 타이틀로
              </button>
            </div>
          </div>
        </div>
      )}

      {(overlay === 'victory' || overlay === 'defeat') && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#05030f]/75 backdrop-blur-sm">
          <div className="text-center space-y-4 p-6">
            <h2 className={`text-4xl font-black ${overlay === 'victory' ? 'text-amber-300' : 'text-rose-400'}`}>
              {overlay === 'victory' ? '승리!' : '패배...'}
            </h2>
            <p className="text-violet-100/80 text-sm">{message}</p>
            {isPlaytestVoid && (
              <p className="text-sm font-bold text-amber-300">TEST 모드 · 기록 미저장</p>
            )}
            {runOutcome && (
              <div className="text-sm text-violet-200 space-y-1">
                <p>생존 {formatDuration(runOutcome.survivalMs)} · {formatReach('void', runOutcome.cycle, runOutcome.stage)}</p>
                <p className={runOutcome.isNewBest ? 'font-bold text-amber-300' : 'text-violet-100/70'}>
                  {runOutcome.isNewBest ? '최고 기록 갱신!' : `최고 기록 ${runOutcome.best ? formatDuration(runOutcome.best.survivalMs) : '—'}`}
                </p>
                {runOutcome.readOnly && (
                  <p className="text-xs font-normal text-amber-200/70">{BEST_RECORD_READ_ONLY_MESSAGE}</p>
                )}
                {bestSaveStateLabel(runOutcome) && (
                  <p className="text-xs font-normal text-amber-200/70">{bestSaveStateLabel(runOutcome)}</p>
                )}
                {runOutcome.best && (
                  <p className="text-xs text-violet-200/70">
                    최고 도달 {formatReach('void', runOutcome.best.cycle, runOutcome.best.stage)}
                    {runOutcome.isNewBest ? ' · 이번 판이 최고!' : ''}
                  </p>
                )}
              </div>
            )}
            {unlockedHidden.length > 0 && (
              <>
                <p className="text-sm font-bold text-amber-300 break-keep">
                  히든 업적 · {unlockedHidden.join(' · ')}
                </p>
                {hiddenSaveHint && (
                  <p className="text-xs font-normal text-amber-200/70">{hiddenSaveHint}</p>
                )}
                {hiddenSaveLimitHint && (
                  <p className="text-xs font-normal text-amber-200/60">{hiddenSaveLimitHint}</p>
                )}
              </>
            )}
            {isPractice && <p className="text-sm font-bold text-amber-300">연습 모드 · 기록 미저장</p>}
            {/* CMD-20261225-028: Web Locks 명확히 미지원 환경에서만 결과 화면에 저장 한계 안내 */}
            {!isPractice && !isPlaytestVoid && <StorageLimitNotice className="mx-auto max-w-sm" />}
            {isPractice ? (
              <div className="flex flex-wrap justify-center gap-2 sm:gap-3">
                <button
                  onClick={restartPractice}
                  className="min-h-[44px] rounded-full bg-violet-300 px-5 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-white"
                >
                  같은 패턴 다시
                </button>
                <button
                  onClick={() => onPracticeSelect?.()}
                  className="min-h-[44px] rounded-full border border-violet-400/60 bg-violet-400/10 px-5 py-2.5 text-sm font-bold text-violet-100 transition-colors hover:bg-violet-400/20"
                >
                  패턴 선택으로
                </button>
                <button
                  onClick={onExit}
                  className="min-h-[44px] rounded-full border border-amber-500/40 px-5 py-2.5 text-sm text-amber-200 transition-colors hover:bg-amber-500/10"
                >
                  타이틀로
                </button>
              </div>
            ) : (
              <div className="flex gap-3 justify-center">
                <button
                  onClick={resetGame}
                  className="px-6 py-2.5 rounded-full bg-violet-300 text-slate-950 font-bold hover:bg-white transition-colors"
                >
                  다시 도전
                </button>
                <button
                  onClick={onExit}
                  className="px-6 py-2.5 rounded-full border border-violet-500/40 text-violet-200 hover:bg-violet-500/10 transition-colors"
                >
                  타이틀로
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MH-01: 가로·저높이 화면에서는 잘린 아레나 대신 세로 전환 안내만 보여 준다. */}
      {landscapeGate && <RotateNotice tone="violet" />}
    </div>
  );
}
