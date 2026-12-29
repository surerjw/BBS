import { useEffect, useRef, useState, useCallback } from 'react';
import {
  ARENA,
  hpToStage,
  type PlayerState,
  type Particle,
  type FloatText,
  type Difficulty,
} from '../game/types';
import {
  createGearKnightState,
  startGearAttack,
  spawnThrowWave,
  stepGearKnight,
  gearKnightHitTest,
  gearRotorAt,
  type GearAttackKind,
  type GearMods,
} from '../game/gearKnight';
import { drawGearKnightBoss, drawGearStructures, drawCycleAura, drawCycleBanner, type CycleBanner } from '../game/gearKnightRender';
import {
  cycleAccent,
  cycleHeadline,
  endlessCycleRow,
  endlessMods,
  endlessSequence,
} from '../game/gearKnightCurve';
import { drawArenaCached, drawPlayer, drawParticles, drawFloats } from '../game/render';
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
import { saveRecord } from '../lib/records';
import { createGameClock } from '../lib/gameClock';
import { createFramePacer } from '../lib/framePacer';
import { formatDuration, formatReach, type BattleLaunch, type RunMode } from '../game/modes';
import { practiceHeaderLabel, practiceIntroText, practicePrimaryLabel, practiceTierStatusLabel, type PracticeUiConfig } from '../game/practiceUi';
import { ACHIEVEMENT_THRESHOLDS, createRotorTracker, evaluateGearRotorAchievement } from '../game/achievementTrackers';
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
const RAMPAGE_WARNING_DURATION = 120; // 2초 예열
const RAMPAGE_DURATION = 22 * 60; // 22초 폭주
const IMPOSSIBLE_STAGE3_PHASE_TICK = 270; // 불가능 3단계 제한적 2부 시간표 전환(4.5초): 회전기어+투척 → 투척+검격+톱니
const TRANSITION_MS = 900;
/** CMD-20261225-054 반격 타이밍 전용 연습 창 안내 문구(기어 나이트 완벽 구간 색에 맞춘 표현). */
const COUNTER_WINDOW_MESSAGE = '반격 타이밍 연습 — 청록 구간에서 공격하세요.';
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

const KIND_MSG: Record<GearAttackKind, string> = {
  throw: '기어 나이트가 톱니바퀴를 던진다! 되돌아오는 궤적까지 조심하라!',
  rotor: '거대 기어가 회전하기 시작한다! 이빨 사이의 통로를 찾아라!',
  slash: '기어 검을 들어 올린다… 검격의 준비 동작을 보고 피하라!',
  chain: '기어가 하나하나 맞물린다… 다음 공격을 예측하라!',
};

/** 단계 전환: 강철 충격파와 짧은 화면 흔들림. */
function gearPhaseBurst(fx: FxState, x: number, y: number): void {
  addFlash(fx, 8, 'rgba(191, 219, 254, 1)', 0.3);
  addShake(fx, 11, 3.4);
  addFreeze(fx, 4);
  addWave(fx, { x, y, r0: 26, r1: 186, life: 24, color: 'rgba(226, 232, 240, 0.85)', width: 5 });
  addWave(fx, { x, y, r0: 14, r1: 132, life: 32, color: 'rgba(103, 232, 249, 0.55)', width: 2.5 });
}

/** 최종 폭주 시작: 붉은 섬광과 큰 충격파. */
function gearRampageBurst(fx: FxState, x: number, y: number): void {
  addFlash(fx, 13, 'rgba(248, 113, 113, 1)', 0.46);
  addShake(fx, 22, 6.5);
  addFreeze(fx, 7);
  addWave(fx, { x, y, r0: 20, r1: 280, life: 30, color: 'rgba(248, 113, 113, 0.85)', width: 7 });
  addWave(fx, { x, y, r0: 60, r1: 220, life: 38, color: 'rgba(203, 213, 225, 0.6)', width: 3 });
}

/** 사이클 진입: 단계 전환과 구분되는 큰 충격파·긴 잔광. */
function gearCycleBurst(fx: FxState, x: number, y: number, cycle: number): void {
  const accent = cycleAccent(cycle);
  addFlash(fx, 12, accent.main, 0.34);
  addShake(fx, 16, 5.2);
  addFreeze(fx, 6);
  addWave(fx, { x, y, r0: 18, r1: 300, life: 34, color: accent.main, width: 6 });
  addWave(fx, { x, y, r0: 70, r1: 250, life: 44, color: 'rgba(226, 232, 240, 0.55)', width: 2.5 });
  addWave(fx, { x, y, r0: 110, r1: 190, life: 52, color: accent.soft, width: 8 });
}

type RampagePhase = {
  duration: number;
  patterns: GearAttackKind[];
  enhancedSlash?: boolean;
  mods?: GearMods;
  message: string;
};

/**
 * 최종 폭주 22초 시간표.
 * 0~3.5초 투척·톱니 → 3.5~10초 회전기어 → 10~15.5초 연속 검격 →
 * 15.5~19.5초 투척·톱니 → 19.5~22초 마지막 검격.
 * 회전기어 구간에는 검격을 넣지 않아 안전 통로와 예고선이 겹치지 않는다.
 */
const RAMPAGE_PHASES: RampagePhase[] = [
  {
    duration: 210,
    patterns: ['throw', 'chain'],
    mods: { forceThrows: 2 },
    message: '폭주! 톱니가 사방에서 튀어나온다!',
  },
  {
    duration: 390,
    patterns: ['rotor', 'throw'],
    mods: { forceThrows: 2 },
    message: '거대 기어가 경기장을 갈아버린다! 안전 통로를 사수하라!',
  },
  {
    duration: 330,
    patterns: ['slash', 'chain'],
    enhancedSlash: true,
    message: '연속 검격이 몰아친다! 경고선을 읽어라!',
  },
  {
    duration: 240,
    patterns: ['throw', 'chain'],
    mods: { forceThrows: 3 },
    message: '기어가 다시 쏟아진다!',
  },
  {
    duration: 150,
    patterns: ['slash'],
    message: '마지막 검격이다! 전부 피해라!',
  },
];
const RAMPAGE_STARTS: number[] = RAMPAGE_PHASES.map((_, index) =>
  RAMPAGE_PHASES.slice(0, index).reduce((sum, phase) => sum + phase.duration, 0),
);

function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** 단계가 오를수록 더 많은 패턴을 무작위로 조합한다. */
function pickGearSequence(stage: number, difficulty: Difficulty): GearAttackKind[] {
  const three: GearAttackKind[] = ['throw', 'slash', 'chain'];

  if (difficulty === 'impossible') {
    // 불가능: 단계마다 요소를 하나씩 더한다. 이미 익힌 네 패턴만 조합한다.
    if (stage === 1) return ['throw', 'chain'];
    if (stage === 2) return shuffle(three);
    if (stage === 3) return ['rotor', 'throw'];
    // 4단계는 회전기어 + 던지기 + 톱니. 검격은 회전기어와 겹치지 않는다.
    return ['rotor', 'throw', 'chain'];
  }

  if (stage === 1) return ['throw'];

  // 어려움 1~3단계에서는 회전기어를 조합에서 완전히 제외한다.
  if (difficulty === 'hard' && stage <= 3) {
    if (stage === 2) return shuffle(three).slice(0, 2);
    return shuffle(three);
  }

  // 2단계는 회전기어 없이 두 패턴을 조합한다.
  if (stage === 2) return shuffle(three).slice(0, 2);

  // 어려움 4단계는 회전기어 + 나머지 패턴 중 하나만 조합한다.
  if (stage === 4 && difficulty === 'hard') {
    return shuffle([...shuffle(three).slice(0, 1), 'rotor']);
  }

  // CMD-20261225-019 후보 A(격리 실험): 쉬움·보통은 3단계에서 회전기어를 단독으로 익히고,
  // 4단계에서는 회전기어 없이 남은 세 패턴(던지기·검격·톱니)을 모두 조합한다.
  // 회전기어와 다른 활성 공격의 불필요한 중첩을 없애고 3단계·4단계의 동일 구성을 해소한다.
  // 공격 수치·판정·이동 속도는 바꾸지 않는다.
  if (stage === 3) return ['rotor'];
  return shuffle(three);
}

function attackDurationFor(mode: RunMode, cycle: number): number {
  if (mode === 'endless') return endlessCycleRow(cycle).attackDuration;
  if (mode === 'impossible') return IMPOSSIBLE_ATTACK_DURATION;
  return ATTACK_DURATION;
}

export default function GearKnightBattle({ onExit, launch, onPracticeSelect }: { onExit: () => void; launch: BattleLaunch; onPracticeSelect?: () => void }) {
  const { mode, difficulty } = launch;
  const isPractice = mode === 'practice';
  // CMD-20261225-054 — 3보스 반격 타이밍 전용 연습(연습 모드이고 practice.counterOnly === true일 때만 진입).
  const practiceCounterOnly = isCounterPracticeEntry(isPractice, launch.practice);
  const practicePattern = isPractice ? (launch.practice?.pattern as GearAttackKind | undefined) : undefined;
  const practiceTier = launch.practice?.tier ?? 'basic';
  const practiceUi: PracticeUiConfig | null = isPractice
    ? { bossId: 'gearknight', pattern: practicePattern ?? 'throw', tier: practiceTier, counterOnly: practiceCounterOnly }
    : null;
  const practiceHeader = practiceUi ? practiceHeaderLabel(practiceUi) : '';
  const practicePrimary = practiceUi ? practicePrimaryLabel(practiceUi) : '';
  const practiceTierStatus = practiceUi ? practiceTierStatusLabel(practiceUi) : '';
  const practiceIntro = practiceUi ? practiceIntroText(practiceUi) : '';
  // 테스트 진입(?playtest=8|10|12): 기록·업적·통계에 반영하지 않는 관찰 전용 실행.
  // 무한모드와 같은 엔진 경로를 쓰되 시작 사이클만 8·10·12로 올린다.
  const isPlaytest = launch.playtest?.kind === 'gearknight-cycle';
  const playtestStartCycle = launch.playtest?.kind === 'gearknight-cycle' ? launch.playtest.startCycle : 1;
  // 무한모드·불가능은 불가능 기본 수치(넓은 안전 통로, 느린 회전)에서 시작한다.
  // 일반·연습은 선택한 난이도를 그대로 쓴다.
  const gearDifficulty: Difficulty = mode === 'normal' || mode === 'practice' ? difficulty : 'impossible';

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
  // 최고 기록을 실제로 넘어선 순간에만 잠깐 뜨는 알림(GPT 검수 P2: 상시 표시 금지)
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
  const [message, setMessage] = useState('기계 탑의 수호자 기어 나이트가 나타났다!');
  const savedRef = useRef(false);
  const bestRecordRef = useRef<BestEntry | null>(null);
  const surpassShownRef = useRef(false);
  const clockRef = useRef(createGameClock());
  const pacerRef = useRef(createFramePacer());
  const rotorTrackerRef = useRef(createRotorTracker());
  const pausedFromRef = useRef<'bossTurn' | 'playerTurn' | 'transition'>('bossTurn');
  const announcedStageRef = useRef(1);
  const { joystickMode } = useGameSettings();
  const showTouchControls = useTouchControls(joystickMode);

  const stateRef = useRef<{
    player: PlayerState;
    boss: { x: number; y: number; hp: number; attackTimer: number | undefined; patternTick: number };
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
    gk: ReturnType<typeof createGearKnightState>;
    currentKind: GearAttackKind;
    attackSequence: GearAttackKind[];
    segmentTick: number;
    attackDuration: number;
    throwInterval: number;
    restartInterval: number;
    mods: GearMods;
    stageNo: number;
    cycle: number;
    enhancedThrow: boolean;
    enhancedSlash: boolean;
    enhancedSlashSecondWaveStarted: boolean;
    /** 강화 검격 묶음이 시작된 segmentTick. 2차 묶음은 이 값 + 138에 시작한다. */
    slashStartTick: number;
    enhancedSlashSecondOrientation: 'h' | 'v';
    rampageActive: boolean;
    rampageStarted: boolean;
    rampagePhase: number;
    rampageTick: number;
    cycleBanner: CycleBanner | null;
    fx: FxState;
  }>({
    player: { x: ARENA.w / 2, y: ARENA.h - 70, hp: PLAYER_MAX_HP, invuln: 0 },
    boss: { x: ARENA.w / 2, y: 110, hp: BOSS_MAX_HP, attackTimer: undefined as number | undefined, patternTick: 0 },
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
    gk: createGearKnightState(),
    currentKind: 'throw',
    attackSequence: ['throw'],
    segmentTick: 0,
    attackDuration: ATTACK_DURATION,
    throwInterval: 100,
    restartInterval: 150,
    mods: {},
    stageNo: 1,
    cycle: 1,
    enhancedThrow: false,
    enhancedSlash: false,
    enhancedSlashSecondWaveStarted: false,
    slashStartTick: 0,
    enhancedSlashSecondOrientation: 'h',
    rampageActive: false,
    rampageStarted: false,
    rampagePhase: -1,
    rampageTick: 0,
    cycleBanner: null,
    fx: createFx(),
  });

  useEffect(() => {
    stateRef.current.overlay = overlay;
  }, [overlay]);

  // 무한모드 최고 기록(HUD·결과 표시용). 테스트 진입은 최고 기록을 읽지도 쓰지도 않는다.
  useEffect(() => {
    if (mode === 'endless' && !isPlaytest) setBestRecord(getBestRecord('gearknight', 'endless', 'impossible'));
  }, [mode, isPlaytest]);

  // rAF 루프가 최신 최고 기록과 돌파 알림 상태를 읽을 수 있게 미러링한다.
  useEffect(() => {
    bestRecordRef.current = bestRecord;
  }, [bestRecord]);

  // 탭이 백그라운드로 가면 게임 시간을 멈춘다(B-01). 복귀 후 직접 재개한다.
  // 화면 전환·알림 예약 타이머. 타이틀로 나가 컴포넌트가 사라진 뒤에도 콜백이 실행되던 문제를 막는다.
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

  // 무한모드 진행 중 이탈은 기록되지 않는다(R8). 한 번 더 눌러야 나간다.
  // 전환 연출 중도 진행 중이다. 여기서 빠지면 전환 중 첫 클릭이 확인 없이 바로 나간다(CMD-20261211-003).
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
    s.gk = createGearKnightState();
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

  const startBossTurn = useCallback((sequence: GearAttackKind[], stageOverride?: number, cycleOverride?: number) => {
    const s = stateRef.current;
    const stage = stageOverride ?? hpToStage(Math.max(BOSS_MAX_HP - s.bossHits * 4, 1));
    const currentCycle = cycleOverride ?? s.cycle;
    s.turn = 'boss';
    s.overlay = 'bossTurn';
    s.gk = createGearKnightState();
    s.attackSequence = sequence;
    s.segmentTick = 0;
    s.currentKind = sequence[0] ?? 'throw';
    s.stageNo = stage;
    s.cycle = currentCycle;
    s.mods = mode === 'endless'
      ? endlessMods(currentCycle, sequence)
      : mode === 'impossible' && stage === 4
        ? { forceThrows: 3, rotorGapDeg: 50 }
        : {};
    s.throwInterval = mode === 'endless'
      ? endlessCycleRow(currentCycle).throwInterval
      : mode === 'impossible' ? 90 : 100;
    s.restartInterval = 150;
    s.enhancedThrow = isPractice && practicePattern === 'throw' && practiceTier === 'enhanced';
    s.enhancedSlash = isPractice && practicePattern === 'slash' && practiceTier === 'enhanced'
      || (mode === 'endless' && endlessCycleRow(currentCycle).enhancedSlash && sequence.includes('slash'));
    s.enhancedSlashSecondWaveStarted = false;
    s.slashStartTick = 0;
    s.attackDuration = isPractice ? ATTACK_DURATION : attackDurationFor(mode, currentCycle);
    s.boss.attackTimer = s.attackDuration;
    s.boss.patternTick = 0;
    s.rampageActive = false;
    // 단계가 바뀔 때만 페이즈 전환음과 연출을 낸다.
    if (stage !== announcedStageRef.current) {
      announcedStageRef.current = stage;
      sfx.gearPhase();
      gearPhaseBurst(s.fx, s.boss.x, s.boss.y);
    }
    // 모든 선택 패턴을 공격 시작 프레임에 함께 가동한다.
    for (const kind of sequence) {
      startGearAttack(s.gk, kind, gearDifficulty, stage, s.player.x, kind === 'slash' && s.enhancedSlash, undefined, s.mods);
      if (kind === 'throw') sfx.gearThrow();
      else if (kind === 'rotor') sfx.rotorStart();
      else if (kind === 'slash') sfx.slashWarn();
      else sfx.gearChain();
      if (kind === 'slash' && s.enhancedSlash) {
        s.enhancedSlashSecondOrientation = s.gk.slashes[0]?.orientation === 'h' ? 'v' : 'h';
      }
      if (kind === 'throw') {
        spawnThrowWave(s.gk, gearDifficulty, stage, s.boss.x, s.boss.y, s.player.x, s.player.y, s.enhancedThrow, s.enhancedThrow ? -0.22 : 0, s.mods);
      }
    }
    setTurn('boss');
    setOverlay('bossTurn');
    setStageNo(stage);
    setCycle(currentCycle);
    if (mode === 'impossible' && stage === 4) {
      setMessage('마지막 고리다. 회전기어와 기어 톱니가 함께 몰아친다!');
    } else if (sequence.length > 1) {
      setMessage('기어 나이트가 복합 공격을 시작한다! 모든 패턴을 동시에 피하라!');
    } else {
      setMessage(KIND_MSG[s.currentKind]);
    }
  }, [gearDifficulty, isPractice, mode, practicePattern, practiceTier]);
  const startBossTurnRef = useRef<(sequence: GearAttackKind[], stageOverride?: number, cycleOverride?: number) => void>(() => {});
  startBossTurnRef.current = startBossTurn;

  // 전투 시작: 모드별 1단계 구성으로 연다.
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
    rotorTrackerRef.current = createRotorTracker();
    surpassShownRef.current = false;
    setSurpassFlash(false);
    if (practiceCounterOnly) {
      // CMD-20261225-054 반격 타이밍 전용: 공격 창 없이 첫 반격 창(270)을 연다.
      const s = stateRef.current;
      s.cp = createCounterPracticeState();
      s.counterTimer = s.cp.timer;
      s.counterFlash = 0;
      s.gk = createGearKnightState();
      s.overlay = 'playerTurn';
      s.turn = 'player';
      setOverlay('playerTurn');
      setTurn('player');
      setMessage(COUNTER_WINDOW_MESSAGE);
      sfx.counterReady();
      return;
    }
    const first = isPractice
      ? [practicePattern ?? 'throw']
      : mode === 'endless'
        ? endlessSequence(1, playtestStartCycle)
        : pickGearSequence(1, gearDifficulty);
    startBossTurnRef.current(first, 1, playtestStartCycle);
    if (mode === 'endless') {
      // 무한모드 시작에도 같은 배너로 "사이클" 개념을 먼저 보여 준다.
      const accent = cycleAccent(playtestStartCycle);
      stateRef.current.cycleBanner = {
        text: `CYCLE ${playtestStartCycle}`,
        sub: `${playtestStartCycle}사이클 · ${cycleHeadline(playtestStartCycle)}`,
        life: 60,
        maxLife: 60,
        accent: accent.main,
        soft: accent.soft,
      };
    }
  }, [gearDifficulty, isPractice, mode, practiceCounterOnly, practicePattern, playtestStartCycle]);
  const startBattleRef = useRef(startBattle);
  startBattleRef.current = startBattle;

  const startRampage = useCallback(() => {
    const s = stateRef.current;
    s.turn = 'boss';
    s.overlay = 'bossTurn';
    s.gk = createGearKnightState();
    s.attackSequence = [];
    s.segmentTick = 0;
    s.rampageActive = true;
    s.rampageStarted = true;
    s.rampagePhase = -1;
    s.rampageTick = 0;
    s.boss.attackTimer = RAMPAGE_WARNING_DURATION + RAMPAGE_DURATION;
    s.boss.patternTick = 0;
    setTurn('boss');
    setOverlay('bossTurn');
    setRampageOn(true);
    setMessage('기어의 심장이 한계를 넘었다… 폭주를 견뎌라!');
    gearRampageBurst(s.fx, s.boss.x, s.boss.y);
    sfx.gearRampage();
  }, []);
  const startRampageRef = useRef(startRampage);
  startRampageRef.current = startRampage;

  const advanceEndless = useCallback(() => {
    const s = stateRef.current;
    const nextStage = s.stageNo >= 4 ? 1 : s.stageNo + 1;
    const nextCycle = s.stageNo >= 4 ? s.cycle + 1 : s.cycle;
    const row = endlessCycleRow(nextCycle);
    s.overlay = 'transition';
    s.turn = 'boss';
    s.boss.attackTimer = undefined;
    s.gk = createGearKnightState();
    // B-05: 전환 연출이 시작되는 순간 헤더 단계·사이클을 먼저 맞춘다.
    // (연출이 끝날 때까지 이전 단계로 남는 문제를 없앤다)
    s.stageNo = nextStage;
    s.cycle = nextCycle;
    announcedStageRef.current = nextStage;
    setOverlay('transition');
    setTurn('boss');
    setStageNo(nextStage);
    setCycle(nextCycle);
    if (nextStage === 1) {
      // 사이클 전환: 단계 전환과 구분되는 전용 배너·색조·효과음.
      s.bossHits = 0;
      s.boss.hp = BOSS_MAX_HP;
      setBossHits(0);
      const accent = cycleAccent(nextCycle);
      s.cycleBanner = {
        text: `CYCLE ${nextCycle}`,
        sub: `${nextCycle}사이클 · ${cycleHeadline(nextCycle)}`,
        life: 78,
        maxLife: 78,
        accent: accent.main,
        soft: accent.soft,
      };
      gearCycleBurst(s.fx, s.boss.x, s.boss.y, nextCycle);
      sfx.gearCycle();
      setMessage(`사이클 ${nextCycle} — 기어가 다시 맞물린다! ${cycleHeadline(nextCycle)} 구간이다.`);
    } else {
      gearPhaseBurst(s.fx, s.boss.x, s.boss.y);
      sfx.gearPhase();
      setMessage(`${nextStage}단계 — 기어 나이트의 공격이 이어진다!`);
    }
    scheduleTransition(() => {
      if (stateRef.current.overlay !== 'transition') return;
      startBossTurnRef.current(endlessSequence(nextStage, nextCycle), nextStage, nextCycle);
    }, row.transitionMs);
  }, [scheduleTransition]);
  const advanceEndlessRef = useRef(advanceEndless);
  advanceEndlessRef.current = advanceEndless;

  const dealDamageToBoss = useCallback((perfect: boolean) => {
    const s = stateRef.current;
    s.bossHits += 1;
    s.boss.hp = Math.max(0, BOSS_MAX_HP - s.bossHits * 4);
    s.hurtFlash = perfect ? 34 : 24;
    if (perfect) {
      s.counterFlash = 16;
      addFreeze(s.fx, 7);
      addFlash(s.fx, 7, 'rgba(165, 243, 252, 1)', 0.3);
      addShake(s.fx, 10, 3.6);
      addWave(s.fx, { x: s.boss.x, y: s.boss.y, r0: 18, r1: 170, life: 22, color: 'rgba(165, 243, 252, 0.95)', width: 5 });
      addWave(s.fx, { x: s.boss.x, y: s.boss.y, r0: 30, r1: 110, life: 30, color: 'rgba(226, 232, 240, 0.5)', width: 2 });
      spawnBurst(s.boss.x, s.boss.y - 12, '#a5f3fc', 46, s.particles);
      s.floats.push({ x: s.boss.x, y: s.boss.y - 88, text: '완벽한 반격!', life: 60, color: '#a5f3fc' });
    } else {
      addShake(s.fx, 6, 2);
      addWave(s.fx, { x: s.boss.x, y: s.boss.y, r0: 14, r1: 96, life: 18, color: 'rgba(226, 232, 240, 0.7)', width: 3 });
      spawnBurst(s.boss.x, s.boss.y - 12, '#fbbf24', 30, s.particles);
    }
    s.floats.push({ x: s.boss.x, y: s.boss.y - 60, text: '강타!', life: 50, color: '#fbbf24' });
    setBossHits(s.bossHits);
    if (perfect) sfx.perfectCounter();
    else sfx.counterHit();
    if (s.bossHits >= BOSS_HITS_TO_WIN) {
      s.boss.hp = 0;
      s.overlay = 'victory';
      setOverlay('victory');
      sfx.victory();
      setMessage(mode === 'impossible'
        ? '폭주까지 견디고 기계 탑의 수호자 기어 나이트를 쓰러뜨렸다!'
        : '기계 탑의 수호자 기어 나이트를 쓰러뜨렸다!');
      // 히든 업적 「완벽한 톱니바퀴」: 불가능 · 회전기어 내부 유효 누적 10초 · 이번 전투 클리어
      const rotorResult = rotorTrackerRef.current.result();
      if (!isPlaytest && evaluateGearRotorAchievement({ isPractice, outcome: 'victory', difficulty: gearDifficulty }, rotorResult.insideMs)) {
        const granted = grantAchievement({
          id: 'gear.rotorPerfect',
          bossId: 'gearknight',
          difficulty: gearDifficulty,
          metric: {
            key: 'rotorInsideMs',
            value: rotorResult.insideMs,
            threshold: ACHIEVEMENT_THRESHOLDS.gearRotorInsideMs,
          },
          run: { survivalMs: clockRef.current.elapsedMs(), cycle: 1, stage: 4, outcome: 'victory' },
        });
        if (granted.granted) {
          hiddenGrantedRef.current = true;
          setHiddenSaveHint(achievementSaveStateLabel(granted));
          setHiddenSaveLimitHint(achievementSaveLimitHint(granted));
          setUnlockedHidden((prev) => [...prev, achievementName('gear.rotorPerfect')]);
        }
      }
      if (!isPractice && (mode === 'normal' || mode === 'impossible') && !savedRef.current) {
        savedRef.current = true;
        saveRecord({ result: 'victory', boss_id: 'gearknight', maze_seconds: Math.floor(clockRef.current.elapsedMs() / 1000), hp_left: s.playerHp }).catch(() => {});
      }
    } else {
      const nextStage = hpToStage(BOSS_MAX_HP - s.bossHits * 4);
      // 단계 전환 대기 중에는 보스 공격 루프와 기존 패턴 갱신을 완전히 멈춘다.
      // B-05: 대기 시작과 동시에 헤더 단계를 새 단계로 바꿔 메시지와 어긋나지 않게 한다.
      s.overlay = 'transition';
      s.turn = 'boss';
      s.stageNo = nextStage;
      s.boss.attackTimer = undefined;
      s.gk = createGearKnightState();
      setOverlay('transition');
      setTurn('boss');
      setStageNo(nextStage);
      setMessage(`${perfect ? '완벽한 반격!' : '유효타!'} 기어 나이트의 장갑이 벗겨졌다. (${s.bossHits}/${BOSS_HITS_TO_WIN})`);
      scheduleTransition(() => {
        if (stateRef.current.overlay !== 'transition') return;
        startBossTurnRef.current(pickGearSequence(nextStage, gearDifficulty), nextStage);
      }, TRANSITION_MS);
    }
  }, [gearDifficulty, isPractice, mode, isPlaytest, scheduleTransition]);

  const damagePlayer = useCallback((amount: number) => {
    const s = stateRef.current;
    // 패배가 확정된 뒤의 같은 프레임/후속 충돌에서 추가 피해가 처리되지 않게 한다.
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
      s.boss.attackTimer = undefined;
      setOverlay('defeat');
      sfx.defeat();
      const survivalMs = clockRef.current.elapsedMs();
      setSurvivalMs(survivalMs);
      if (mode === 'endless') {
        // 무한모드는 승리가 없다. 생존 기록만 최고 기록 저장소에 남긴다.
        const cycle = s.cycle;
        const stage = Math.min(4, Math.max(1, s.stageNo)) as 1 | 2 | 3 | 4;
        if (isPlaytest) {
          // 테스트 진입은 저장·비교·돌파 표시를 모두 건너뛴다(recordTarget 'none').
          setRunOutcome({ key: '', submittedSyncId: null, best: null, isNewBest: false, pendingSave: false, storage: 'local', readOnly: false, survivalMs, cycle, stage });
          setMessage(`[TEST] 생존 ${formatDuration(survivalMs)} · ${formatReach('gearknight', cycle, stage)}`);
        } else {
          const submitted = submitRun({ bossId: 'gearknight', mode, difficulty, outcome: 'defeat', survivalMs, hpLeft: 0, cycle, stage });
          setBestRecord(submitted.best);
          setRunOutcome({ ...outcomeFromSubmit(submitted, bestKey('gearknight', 'endless', difficulty)), survivalMs, cycle, stage });
          setMessage(`기어의 톱니에 갇혔다... 생존 ${formatDuration(survivalMs)} · ${formatReach('gearknight', cycle, stage)}`);
        }
      } else {
        setMessage('기어의 톱니 사이에 갇혔다... 다시 도전하자.');
        if (!isPractice && !savedRef.current) {
          savedRef.current = true;
          saveRecord({ result: 'defeat', boss_id: 'gearknight', maze_seconds: Math.floor(survivalMs / 1000), hp_left: 0 }).catch(() => {});
        }
      }
    }
  }, [difficulty, isPractice, mode, isPlaytest]);
  const damagePlayerRef = useRef(damagePlayer);
  damagePlayerRef.current = damagePlayer;

  /**
   * CMD-20261225-054 — 반격 전용 연습 결과 연출(완벽·정상).
   * 실전 `dealDamageToBoss`의 연출·효과음만 그대로 쓰고, 보스 피해·단계·승리·업적·기록 제출 경로는 타지 않는다.
   */
  const playCounterPracticeHit = useCallback((perfect: boolean) => {
    const s = stateRef.current;
    s.hurtFlash = perfect ? 34 : 24;
    if (perfect) {
      s.counterFlash = 16;
      addFreeze(s.fx, 7);
      addFlash(s.fx, 7, 'rgba(165, 243, 252, 1)', 0.3);
      addShake(s.fx, 10, 3.6);
      addWave(s.fx, { x: s.boss.x, y: s.boss.y, r0: 18, r1: 170, life: 22, color: 'rgba(165, 243, 252, 0.95)', width: 5 });
      addWave(s.fx, { x: s.boss.x, y: s.boss.y, r0: 30, r1: 110, life: 30, color: 'rgba(226, 232, 240, 0.5)', width: 2 });
      spawnBurst(s.boss.x, s.boss.y - 12, '#a5f3fc', 46, s.particles);
      s.floats.push({ x: s.boss.x, y: s.boss.y - 88, text: '완벽한 반격!', life: 60, color: '#a5f3fc' });
    } else {
      addShake(s.fx, 6, 2);
      addWave(s.fx, { x: s.boss.x, y: s.boss.y, r0: 14, r1: 96, life: 18, color: 'rgba(226, 232, 240, 0.7)', width: 3 });
      spawnBurst(s.boss.x, s.boss.y - 12, '#fbbf24', 30, s.particles);
    }
    s.floats.push({ x: s.boss.x, y: s.boss.y - 60, text: '강타!', life: 50, color: '#fbbf24' });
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
    // 반격 직후에는 다음 패턴이 시작될 때까지 transition 상태를 유지한다.
    s.overlay = 'transition';
    s.turn = 'boss';
    setOverlay('transition');
    setTurn('boss');
  }, [dealDamageToBoss, playCounterPracticeHit, practiceCounterOnly]);

  // 반격 제한 시간을 넘기면 공격 기회를 놓치고 보스가 다시 공격해 온다.
  const missCounter = useCallback(() => {
    const s = stateRef.current;
    if (s.overlay !== 'playerTurn' || s.turn !== 'player') return;
    const stage = hpToStage(Math.max(BOSS_MAX_HP - s.bossHits * 4, 1));
    s.floats.push({ x: s.boss.x, y: s.boss.y - 60, text: '타이밍 놓침', life: 45, color: '#94a3b8' });
    startBossTurn(pickGearSequence(stage, gearDifficulty), stage);
    setMessage('반격 타이밍을 놓쳤다! 기어 나이트가 다시 움직인다.');
    sfx.miss();
  }, [gearDifficulty, startBossTurn]);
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
        if (s.overlay === 'intro') {
          startBattleRef.current();
        } else if (s.overlay === 'playerTurn') {
          attackBoss();
        }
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
    rotorTrackerRef.current = createRotorTracker();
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
    setMessage('기계 탑의 수호자 기어 나이트가 나타났다!');
    clockRef.current.reset();
    stateRef.current.player = { x: ARENA.w / 2, y: ARENA.h - 70, hp: PLAYER_MAX_HP, invuln: 0 };
    stateRef.current.boss.hp = BOSS_MAX_HP;
    stateRef.current.boss.attackTimer = undefined;
    stateRef.current.boss.patternTick = 0;
    stateRef.current.bossHits = 0;
    stateRef.current.playerHp = PLAYER_MAX_HP;
    stateRef.current.overlay = 'intro';
    stateRef.current.turn = 'boss';
    stateRef.current.gk = createGearKnightState();
    stateRef.current.particles = [];
    stateRef.current.floats = [];
    stateRef.current.keys.clear();
    stateRef.current.joystick = { x: 0, y: 0 };
    stateRef.current.attackSequence = [];
    stateRef.current.segmentTick = 0;
    stateRef.current.mods = {};
    stateRef.current.stageNo = 1;
    stateRef.current.cycle = 1;
    stateRef.current.enhancedThrow = false;
    stateRef.current.enhancedSlash = false;
    stateRef.current.enhancedSlashSecondWaveStarted = false;
    stateRef.current.slashStartTick = 0;
    stateRef.current.rampageActive = false;
    stateRef.current.rampageStarted = false;
    stateRef.current.rampagePhase = -1;
    stateRef.current.rampageTick = 0;
    stateRef.current.cycleBanner = null;
    stateRef.current.hurtFlash = 0;
    stateRef.current.counterTimer = 0;
    stateRef.current.counterFlash = 0;
    stateRef.current.fx = createFx();
    stateRef.current.tick = 0;
    setGameKey((k) => k + 1);
  };
  resetGameRef.current = resetGame;

  /**
   * CMD-20261225-051 PC-03 — 연습 전용 '패턴 다시'.
   * 같은 보스·패턴·티어 유지 · HP/위치/무적 복구 · 구조물·탄환·예약 타이머 초기화 · 인트로 생략 즉시 시작 ·
   * gameKey 유지(rAF 재생성 0) · 기록·업적 경로 없음(미러 restartPattern 계약).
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
    rotorTrackerRef.current = createRotorTracker();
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
    s.player = { x: ARENA.w / 2, y: ARENA.h - 70, hp: PLAYER_MAX_HP, invuln: 0 };
    s.boss.hp = BOSS_MAX_HP;
    s.boss.attackTimer = undefined;
    s.boss.patternTick = 0;
    s.bossHits = 0;
    s.playerHp = PLAYER_MAX_HP;
    s.turn = 'boss';
    s.gk = createGearKnightState();
    s.particles = [];
    s.floats = [];
    s.keys.clear();
    s.joystick = { x: 0, y: 0 };
    s.attackSequence = [];
    s.segmentTick = 0;
    s.mods = {};
    s.stageNo = 1;
    s.cycle = 1;
    s.enhancedThrow = false;
    s.enhancedSlash = false;
    s.enhancedSlashSecondWaveStarted = false;
    s.slashStartTick = 0;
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

    /** 현재 공격 창의 패턴을 유지한다. 사라진 패턴은 일정 간격으로 다시 시작한다. */
    const maintainPatterns = (stage: number) => {
      // CMD-20261225-019 후보 C(격리 실험): 불가능 3단계는 제한적 2부 시간표로 진행한다.
      // 0~270f 회전기어+투척(기존과 동일) → 270f에 구조를 비우고 투척+검격+톱니 2부를 연다.
      // 회전기어가 사라진 뒤 검격이 시작되므로 안전 통로와 예고선이 겹치지 않는다.
      // 공격 수치·판정·이동 속도는 바꾸지 않는다(발동 시점만 나눈다).
      if (mode === 'impossible' && stage === 3 && s.segmentTick === IMPOSSIBLE_STAGE3_PHASE_TICK) {
        s.gk = createGearKnightState();
        s.attackSequence = ['throw', 'slash', 'chain'];
        s.enhancedSlashSecondWaveStarted = false;
        s.slashStartTick = s.segmentTick;
        startGearAttack(s.gk, 'slash', gearDifficulty, stage, s.player.x, false, undefined, s.mods);
        startGearAttack(s.gk, 'chain', gearDifficulty, stage, s.player.x, false, undefined, s.mods);
        sfx.slashWarn();
        sfx.gearChain();
        setMessage('기어 나이트가 검격과 톱니로 공세를 바꾼다! 경고선을 읽어라!');
      }
      if (s.attackSequence.includes('throw')) {
        if (s.enhancedThrow) {
          // 강화형: 0.8초 간격으로 교차 방향의 두 번째 투척을 보내고, 3초 주기로 반복한다.
          if (s.segmentTick > 0 && (s.segmentTick - 48) % 180 === 0) {
            spawnThrowWave(s.gk, gearDifficulty, stage, s.boss.x, s.boss.y, s.player.x, s.player.y, true, 0.22, s.mods);
            sfx.gearThrow(1);
          } else if (s.segmentTick > 0 && s.segmentTick % 180 === 0) {
            spawnThrowWave(s.gk, gearDifficulty, stage, s.boss.x, s.boss.y, s.player.x, s.player.y, true, -0.22, s.mods);
            sfx.gearThrow(0);
          }
        } else if (s.segmentTick > 0 && s.segmentTick % s.throwInterval === 0) {
          spawnThrowWave(s.gk, gearDifficulty, stage, s.boss.x, s.boss.y, s.player.x, s.player.y, false, 0, s.mods);
          sfx.gearThrow(s.segmentTick % 4);
        }
      }
      if (s.segmentTick > 0 && s.segmentTick % s.restartInterval === 0) {
        for (const kind of s.attackSequence) {
          if (kind === 'throw') continue;
          const stillActive =
            kind === 'rotor' ? s.gk.rotors.length > 0 :
            kind === 'slash' ? s.gk.slashes.length > 0 :
            s.gk.chainGears.some((gear) => gear.active);
          if (!stillActive) {
            startGearAttack(s.gk, kind, gearDifficulty, stage, s.player.x, kind === 'slash' && s.enhancedSlash, undefined, s.mods);
            if (kind === 'slash') sfx.slashWarn();
            if (kind === 'slash' && s.enhancedSlash) {
              s.enhancedSlashSecondWaveStarted = false;
              // 재시작한 묶음의 2차 검격은 이 시점부터 138f 뒤에 나온다(같은 프레임 중복 생성 방지).
              s.slashStartTick = s.segmentTick;
              s.enhancedSlashSecondOrientation = s.gk.slashes[0]?.orientation === 'h' ? 'v' : 'h';
            }
          }
        }
      }
      // 강화 검격은 첫 3연격과 두 번째 3연격 사이에 더 긴 회피 시간을 둔다.
      // 2차 묶음 기준은 전역 segmentTick이 아니라 **묶음 시작 tick + 138f**다(CMD-20261211-006).
      if (s.enhancedSlash && !s.enhancedSlashSecondWaveStarted && s.segmentTick >= s.slashStartTick + 138) {
        startGearAttack(s.gk, 'slash', gearDifficulty, stage, s.player.x, true, s.enhancedSlashSecondOrientation, s.mods);
        s.enhancedSlashSecondWaveStarted = true;
        sfx.slashWarn();
      }
    };

    const stepStructures = () => {
      stepGearKnight(s.gk, gearDifficulty, (event) => {
        if (event === 'gearReturn') sfx.gearReturn();
        else if (event === 'slashFire') sfx.slashHit();
        else sfx.gearChain(2);
      });
      // 회전기어가 도는 동안 일정한 간격으로 기계 회전음을 깔아준다.
      if (s.gk.rotors.length > 0 && s.tick % 42 === 0) sfx.rotorLoop();
      const dmg = gearKnightHitTest(s.gk, s.player.x, s.player.y, 7);
      if (dmg > 0) damagePlayerRef.current(dmg);
    };

    const endAttackWindow = () => {
      s.boss.attackTimer = undefined;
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

    /** 최종 폭주: 시간표에 따라 구간을 바꾸며 22초 동안 공격을 이어간다. */
    const stepRampage = () => {
      s.rampageTick += 1;
      const total = RAMPAGE_WARNING_DURATION + RAMPAGE_DURATION;
      s.boss.attackTimer = Math.max(0, total - s.rampageTick);
      if (s.rampageTick < RAMPAGE_WARNING_DURATION) return; // 예열: 공격 없음
      const run = s.rampageTick - RAMPAGE_WARNING_DURATION;
      if (run >= RAMPAGE_DURATION) {
        s.rampageActive = false;
        s.gk = createGearKnightState();
        s.attackSequence = [];
        beginPlayerTurnRef.current();
        return;
      }
      const phaseIndex = RAMPAGE_PHASES.findIndex((phase, index) =>
        run >= RAMPAGE_STARTS[index] && run < RAMPAGE_STARTS[index] + phase.duration,
      );
      if (phaseIndex >= 0 && phaseIndex !== s.rampagePhase) {
        s.rampagePhase = phaseIndex;
        s.segmentTick = 0;
        s.gk = createGearKnightState();
        const phase = RAMPAGE_PHASES[phaseIndex];
        s.attackSequence = phase.patterns;
        s.enhancedSlash = Boolean(phase.enhancedSlash);
        s.enhancedSlashSecondWaveStarted = false;
        s.slashStartTick = s.segmentTick;
        s.throwInterval = 70;
        s.restartInterval = 240;
        s.mods = phase.mods ?? {};
        for (const kind of phase.patterns) {
          startGearAttack(s.gk, kind, 'impossible', 4, s.player.x, kind === 'slash' && s.enhancedSlash, undefined, s.mods);
          if (kind === 'throw') sfx.gearThrow();
          else if (kind === 'rotor') sfx.rotorStart();
          else if (kind === 'slash') sfx.slashWarn();
          else sfx.gearChain();
          if (kind === 'slash' && s.enhancedSlash) {
            s.enhancedSlashSecondOrientation = s.gk.slashes[0]?.orientation === 'h' ? 'v' : 'h';
          }
          if (kind === 'throw') {
            spawnThrowWave(s.gk, 'impossible', 4, s.boss.x, s.boss.y, s.player.x, s.player.y, false, 0, s.mods);
          }
        }
        setMessage(phase.message);
      }
      maintainPatterns(4);
      stepStructures();
      s.segmentTick += 1;
    };

    const loop = (now: number) => {
      if (!pacerRef.current.shouldStep(now)) {
        raf = requestAnimationFrame(loop);
        return;
      }
      s.tick += 1;
      // 프레임 시작 시점 HP. 히든 업적 판정에서 "이번 프레임 피해"를 구분하는 기준이다.
      const hpBefore = s.playerHp;
      const fx = s.fx;
      stepFx(fx);
      const frozen = fx.freeze > 0;
      if (frozen) fx.freeze -= 1;
      const stage = s.stageNo;
      const inPlay = s.overlay === 'bossTurn' || s.overlay === 'playerTurn';
      // 게임이 실제로 한 프레임 진행된 경우에만 게임 시간을 센다(히트스톱·전환·일시정지 제외).
      clockRef.current.advance(inPlay && !frozen);

      // CMD-20261225-054 — 반격 타이밍 전용 연습: 활성 게임 틱(히트스톱·일시정지 제외)에서만 공통 상태 기계를 진행한다.
      if (practiceCounterOnly && !frozen && (s.overlay === 'playerTurn' || s.overlay === 'transition')) {
        const step = stepCounterPractice(s.cp);
        s.cp = step.state;
        s.counterTimer = step.state.timer;
        if (step.event === 'miss') {
          s.floats.push({ x: s.boss.x, y: s.boss.y - 60, text: '타이밍 놓침', life: 45, color: '#94a3b8' });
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
          // 선택된 패턴은 전투 시작부터 동시에 유지한다.
          maintainPatterns(stage);
          stepStructures();

          if (s.boss.attackTimer === undefined) s.boss.attackTimer = s.attackDuration;
          s.boss.attackTimer -= 1;
          s.boss.patternTick += 1;
          s.segmentTick += 1;

          // The whole attack window has a fixed duration; all patterns run together.
          if (s.boss.attackTimer <= 0 && s.player.hp > 0) {
            endAttackWindow();
          }
        }
      }

      if (inPlay && !frozen) {
        if (!practiceCounterOnly && s.overlay === 'playerTurn') {
          s.counterTimer -= 1;
          if (s.counterTimer <= 0) missCounterRef.current();
        }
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
          s.player.x = Math.min(ARENA.w - 14, Math.max(14, s.player.x + dx));
          s.player.y = Math.min(ARENA.h - 14, Math.max(14, s.player.y + dy));
        }
        if (s.player.invuln > 0) s.player.invuln -= 1;
        if (s.hurtFlash > 0) s.hurtFlash -= 1;
      }

      // 히든 업적 「완벽한 톱니바퀴」: 이동이 끝난 프레임 좌표로 실제 회전기어 내부 체류만 누적한다.
      // 회전기어 객체 자체를 구간 식별자로 넘기면, 피해 무효 범위가 "그 회전기어 구간"으로 한정된다.
      const insideRotor = gearRotorAt(s.gk, s.player.x, s.player.y, 7);
      rotorTrackerRef.current.step({
        inside: insideRotor !== null,
        active: s.overlay === 'bossTurn' && !frozen,
        segmentKey: insideRotor ?? (s.gk.rotors.length === 1 ? s.gk.rotors[0] : null),
        hpLostThisFrame: s.playerHp < hpBefore,
      });

      if (s.counterFlash > 0) s.counterFlash -= 1;
      stepParticles(s.particles);
      s.particles = s.particles.filter((p) => p.life > 0);
      stepFloats(s.floats);
      s.floats = s.floats.filter((f) => f.life > 0);

      // ---- draw ----
      // CMD-20261225-008 후보 B: 크로노 아레나 정적 하단 캐시(480×480 비표시 캔버스)를 기어 나이트 전투에서도 재사용.
      // 분침·초침·상단은 기존과 같은 실시간 경로이며 픽셀 동등성은 동일 tick 캡처로 검증한다.
      drawArenaCached(ctx, s.tick);

      // 무한모드 분위기: 사이클 색 테두리·모서리·눈금. 그리기 전용이며 판정은 그대로다.
      if (mode === 'endless' && s.overlay !== 'intro' && fxEnabled()) {
        drawCycleAura(ctx, s.cycle, s.tick, cycleAccent(s.cycle), s.cycleBanner ? 1 : 0.7);
      }

      const rageLevel = s.rampageActive ? Math.min(1, s.rampageTick / 60) : 0;

      // 폭주 중에는 화면 테두리가 붉게 맥동해 위험 상태를 알린다.
      if (s.rampageActive && fxEnabled()) {
        const pulse = 0.22 + 0.14 * Math.sin(s.tick * 0.16);
        const gradient = ctx.createRadialGradient(ARENA.w / 2, ARENA.h / 2, 120, ARENA.w / 2, ARENA.h / 2, 360);
        gradient.addColorStop(0, 'rgba(127, 29, 29, 0)');
        gradient.addColorStop(1, `rgba(190, 18, 60, ${pulse})`);
        ctx.save();
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, ARENA.w, ARENA.h);
        ctx.restore();
      }

      // 폭주 예열 2초: 보스 주위로 붉은 고리가 모이며 공격이 시작될 것을 알린다.
      if (s.rampageActive && s.rampageTick < RAMPAGE_WARNING_DURATION) {
        const warningProgress = s.rampageTick / RAMPAGE_WARNING_DURATION;
        // CMD-20261222-006 P0-A: sin(tick*0.35) ≈ 3.34Hz → 0.2(≈1.91Hz) 완만한 예열 링
        const glow = 0.45 + 0.4 * (0.5 + 0.5 * Math.sin(s.tick * 0.2));
        ctx.save();
        ctx.strokeStyle = `rgba(248, 113, 113, ${glow})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(s.boss.x, s.boss.y, 96 - 34 * warningProgress, 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = 0.75;
        ctx.strokeStyle = 'rgba(254, 202, 202, 0.9)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(s.boss.x, s.boss.y, 76 * warningProgress + 22, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }

      const shake = shakeOffset(fx, s.tick);
      ctx.save();
      ctx.translate(shake.x, shake.y);

      drawGearKnightBoss(ctx, s.boss.x, s.boss.y, s.tick, s.hurtFlash, rageLevel, s.gk.slashes);
      drawGearStructures(ctx, s.gk, s.tick);

      drawPlayer(ctx, s.player.x, s.player.y, s.player.invuln);
      if (s.overlay === 'playerTurn' && s.turn === 'player') {
        drawCounterTiming(ctx, {
          timer: s.counterTimer,
          tick: s.tick,
          target: { x: s.boss.x, y: s.boss.y, radius: 64 },
          accent: { line: 'rgba(148, 163, 184, 0.95)', perfect: '#67e8f9', label: '#a5f3fc' },
        });
      }
      if (s.counterFlash > 0 && fxEnabled()) {
        const alpha = Math.min(1, s.counterFlash / 16);
        const flash = ctx.createRadialGradient(s.boss.x, s.boss.y, 10, s.boss.x, s.boss.y, 140);
        flash.addColorStop(0, `rgba(165, 243, 252, ${0.5 * alpha})`);
        flash.addColorStop(1, 'rgba(165, 243, 252, 0)');
        ctx.save();
        ctx.fillStyle = flash;
        ctx.fillRect(s.boss.x - 140, s.boss.y - 140, 280, 280);
        ctx.restore();
      }
      drawParticles(ctx, s.particles);
      drawFloats(ctx, s.floats);
      drawFx(ctx, fx);
      ctx.restore();

      // 사이클 전환 배너는 화면 흔들림과 무관하게 고정 위치에 그린다.
      if (s.cycleBanner) {
        drawCycleBanner(ctx, s.cycleBanner);
        s.cycleBanner.life -= 1;
        if (s.cycleBanner.life <= 0) s.cycleBanner = null;
      }

      if (mode === 'endless' && s.overlay !== 'intro' && s.overlay !== 'defeat' && s.tick % 30 === 0) {
        const ms = clockRef.current.elapsedMs();
        setSurvivalMs(ms);
        // 최고 생존 시간을 실제로 넘어선 첫 순간에만 3.2초 알림을 띄운다.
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
  }, [gameKey, gearDifficulty, isPractice, mode, practiceCounterOnly, practicePattern, scheduleTimer]);

  const bossHpPercent = Math.max(0, 100 - (bossHits / BOSS_HITS_TO_WIN) * 100);
  // G1-06: 현재 생존 시간이 최고 기록의 어디쯤인지 같은 숫자 규칙으로 보여 준다.
  const bestProgress = bestRecord && bestRecord.survivalMs > 0
    ? Math.max(0, Math.min(100, (survivalMs / bestRecord.survivalMs) * 100))
    : 0;
  const headerLabel = isPlaytest
    ? `[TEST] 사이클 ${cycle} · ${stageNo}단계`
    : isPractice
      ? practiceHeader
      : mode === 'endless'
        ? `사이클 ${cycle} · ${stageNo}단계`
        : mode === 'impossible'
          ? (rampageOn ? '최종 폭주' : `${stageNo}단계 · 불가능`)
          : `${stageNo}단계 패턴`;
  const introText = isPlaytest
    ? `[TEST] ${playtestStartCycle}사이클부터 시작하는 관찰 전용 모드입니다. 기록·최고 기록·업적·통계에 반영되지 않습니다.`
    : isPractice
    ? practiceIntro
    : mode === 'endless'
      ? '반격 없이 이어지는 공격을 버티며 생존 시간을 기록합니다. 승리는 없고, 4단계를 마치면 사이클이 오르며 기어가 거세집니다.'
      : mode === 'impossible'
        ? '4단계를 모두 넘기면 기어의 심장이 폭주합니다. 최종 폭주 22초를 버티면 마지막 반격 기회가 열립니다.'
        : '방향키로 하트를 움직여 기어 공격을 피하세요. 반격 기회에 금빛 구간을 노려 기어 나이트를 4번 맞히면 승리!';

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
      className="flex min-h-[100dvh] flex-col items-center justify-center gap-1.5 bg-slate-950 px-4 py-2 text-amber-50 [@media(max-height:760px)]:h-[100dvh]"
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
            className="inline-flex min-h-[44px] items-center whitespace-nowrap text-sm text-amber-200/80 underline underline-offset-4 hover:text-amber-100"
          >
            {exitArmed ? '기록 없이 나가기' : '타이틀로'}
          </button>
          <SoundControls compact />
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <h1 className="min-w-0 flex-1 truncate font-bold tracking-wide text-amber-200">기계 탑의 수호자 기어 나이트</h1>
          <span className="shrink-0 whitespace-nowrap text-xs text-amber-200/60">{headerLabel}</span>
        </div>
      </div>

      {isPractice && practiceUi && (
        <div
          role="status"
          aria-label="연습 상태"
          className="flex w-full max-w-[520px] flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg border border-cyan-400/25 bg-slate-900/80 px-3 py-1 text-[11px] leading-snug text-slate-200/75"
        >
          <span className="font-bold text-cyan-200">{practicePrimary}</span>
          <span>{practiceTierStatus}</span>
          <span className="ml-auto shrink-0 font-bold text-amber-300">기록 미저장</span>
        </div>
      )}

      {!isPractice && mode !== 'endless' && <div className="w-full max-w-[520px]">
        <div className="h-4 bg-slate-800 rounded-full overflow-hidden border border-amber-500/30">
          <div
            className="h-full bg-gradient-to-r from-slate-400 via-slate-200 to-amber-300 transition-all duration-500"
            style={{ width: `${bossHpPercent}%` }}
          />
        </div>
      </div>}

      <div ref={arenaWrapRef} className="flex min-h-0 w-full max-w-[520px] flex-1 items-center justify-center" style={{ maxHeight: ARENA.w }}>
        <div className="relative shrink-0" style={{ width: arenaPx, height: arenaPx }}>
          <canvas
            ref={canvasRef}
            width={ARENA.w}
            height={ARENA.h}
            style={{ width: arenaPx, height: arenaPx }}
            className="rounded-lg shadow-[0_0_40px_rgba(148,163,184,0.2)]"
            onPointerDown={(event) => {
              event.preventDefault();
              // CMD-20261225-055 P0-A: 반격 전용 연습에서 Canvas를 누르면 버튼 포커스를 해제해 다음 Space가 버튼이 아닌 전투 영역 입력이 되게 한다.
              if (practiceCounterOnly && document.activeElement instanceof HTMLElement) document.activeElement.blur();
              sound.init();
              const s = stateRef.current;
              if (s.overlay === 'intro') {
                startBattleRef.current();
              } else if (s.overlay === 'playerTurn') {
                attackBoss();
              }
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
        <div className="w-full max-w-[520px] space-y-1 rounded-lg border border-cyan-400/25 bg-slate-900/80 px-3 py-1">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-black tracking-wide text-cyan-200">
              CYCLE {cycle}
              {isPlaytest && (
                <span className="rounded-sm border border-amber-400/70 bg-amber-400/15 px-1 py-0.5 text-[10px] font-black tracking-widest text-amber-300">
                  TEST
                </span>
              )}
              <span className="flex gap-0.5" aria-hidden>
                {[1, 2, 3, 4].map((n) => (
                  <span
                    key={n}
                    className={`inline-block h-1.5 w-3 rounded-sm ${n <= stageNo ? 'bg-cyan-300' : 'bg-slate-700'}`}
                  />
                ))}
              </span>
              <span className="font-semibold text-cyan-100/70">{stageNo}단계</span>
            </span>
            <span className="shrink-0 text-xs text-cyan-300" title="게임 진행 프레임 기준(60fps 환산)">
              생존 {formatDuration(survivalMs)} <span className="text-cyan-100/30">/</span> 최고 {bestRecord ? formatDuration(bestRecord.survivalMs) : '—'}
            </span>
          </div>
          {bestRecord && (
            <div className="flex items-center gap-2">
              <span className="shrink-0 text-[10px] text-cyan-100/40">최고 대비</span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-cyan-500 via-cyan-300 to-amber-200"
                  style={{ width: `${bestProgress}%` }}
                />
              </div>
            </div>
          )}
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="text-amber-100/60">도달 {formatReach('gearknight', cycle, stageNo)}</span>
            <span className={surpassFlash ? 'font-bold text-amber-300' : bestRecord ? 'text-amber-100/60' : 'text-amber-100/40'}>
              {isPlaytest
                ? 'TEST · 기록 미저장'
                : surpassFlash
                  ? '최고 기록 돌파!'
                  : bestRecord
                    ? `최고 ${formatReach('gearknight', bestRecord.cycle, bestRecord.stage)}`
                    : '첫 기록에 도전 중'}
            </span>
          </div>
        </div>
      )}

      <div className="w-full max-w-[520px] min-h-[44px] flex items-center justify-between gap-3 bg-slate-900/80 border border-amber-500/20 rounded-lg px-3 py-1">
        <p className="min-w-0 flex-1 text-sm text-amber-100/90 break-keep leading-snug">{message}</p>
        {mode === 'impossible' && rampageOn && overlay === 'bossTurn' && (
          <span className="text-xs shrink-0 text-rose-300">폭주 {Math.ceil(Math.max(0, stateRef.current.boss.attackTimer ?? 0) / 60)}s</span>
        )}
        {turn === 'boss' && overlay === 'bossTurn' && !(mode === 'impossible' && rampageOn) && (
          <span className="text-xs shrink-0 text-cyan-300">회피 중... {Math.ceil(Math.max(0, stateRef.current.boss.attackTimer ?? 0) / 60)}s</span>
        )}
        {overlay === 'playerTurn' && (
          <button
            type="button"
            onPointerDown={(event) => { event.preventDefault(); attackBoss(); }}
            onClick={(event) => {
              // CMD-20261225-055 P0-A: 반격 전용 연습에서 공격! 버튼의 키보드 활성화(Space·Enter → click detail 0)만 반격 1회.
              if (isCounterPracticeKeyboardClick(practiceCounterOnly, event.detail)) attackBoss();
            }}
            className="inline-flex min-h-[44px] shrink-0 items-center rounded-full bg-slate-200 px-4 text-sm font-black text-slate-950 shadow-[0_0_18px_rgba(148,163,184,0.35)] transition-transform hover:bg-white active:scale-95"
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
            className="inline-flex min-h-[44px] shrink-0 items-center rounded-lg border border-cyan-400/40 px-3 text-xs font-bold text-cyan-100 hover:bg-cyan-400/10"
          >
            {practiceCounterOnly ? '다시 시작' : '패턴 다시'}
          </button>
          <button
            type="button"
            onClick={togglePracticePause}
            className="inline-flex min-h-[44px] shrink-0 items-center rounded-lg border border-cyan-400/40 px-3 text-xs font-bold text-cyan-100 hover:bg-cyan-400/10"
          >
            {overlay === 'paused' ? '재개' : '일시정지'}
          </button>
          {practiceCounterOnly && (
            <button
              type="button"
              onClick={() => onPracticeSelect?.()}
              className="inline-flex min-h-[44px] shrink-0 items-center rounded-lg border border-cyan-400/40 px-3 text-xs font-bold text-cyan-100 hover:bg-cyan-400/10"
            >
              연습 선택으로
            </button>
          )}
          <span className="ml-auto shrink-0 text-[11px] text-amber-300">연습 · 기록 미저장</span>
        </div>
      )}

      {overlay === 'intro' && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm">
          <div className="text-center space-y-4 p-6">
            <p className="text-3xl font-bold text-slate-200">기계 탑의 수호자</p>
            <h2 className="text-5xl font-black text-slate-300 tracking-widest">기어 나이트</h2>
            <p className="text-sm text-amber-100/70 max-w-xs mx-auto leading-relaxed">
              {introText}
            </p>
            <button
              onClick={() => startBattleRef.current()}
              className="px-8 py-3 rounded-full bg-slate-300 text-slate-950 font-bold hover:bg-white transition-colors"
            >
              {isPractice ? '연습 시작' : '전투 시작'}
            </button>
          </div>
        </div>
      )}

      {(overlay === 'paused') && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm">
          <div className="text-center space-y-4 p-6">
            <h2 className="text-3xl font-black text-cyan-200">일시정지</h2>
            <p className="text-xs text-amber-100/70 max-w-xs mx-auto leading-relaxed">게임 시간과 공격 타이머가 멈췄습니다. 계속하면 잠깐의 무적이 주어집니다.</p>
            <div className="flex gap-3 justify-center">
              <button
                onClick={resumeRun}
                className="px-6 py-2.5 rounded-full bg-cyan-400 text-slate-950 font-bold hover:bg-cyan-300 transition-colors"
              >
                계속하기
              </button>
              <button
                onClick={onExit}
                className="px-6 py-2.5 rounded-full border border-amber-500/40 text-amber-200 hover:bg-amber-500/10 transition-colors"
              >
                기록 없이 타이틀로
              </button>
            </div>
          </div>
        </div>
      )}

      {(overlay === 'victory' || overlay === 'defeat') && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm">
          <div className="text-center space-y-4 p-6">
            <h2 className={`text-4xl font-black ${overlay === 'victory' ? 'text-amber-300' : 'text-rose-400'}`}>
              {overlay === 'victory' ? '승리!' : '패배...'}
            </h2>
            <p className="text-amber-100/80 text-sm">{message}</p>
            {runOutcome && (
              <div className="text-sm text-cyan-200 space-y-1">
                <p>생존 {formatDuration(runOutcome.survivalMs)} · {formatReach('gearknight', runOutcome.cycle, runOutcome.stage)}</p>
                {isPlaytest ? (
                  <p className="font-bold text-amber-300">TEST 모드 · 기록 미저장</p>
                ) : (
                  <>
                    <p className={runOutcome.isNewBest ? 'font-bold text-amber-300' : 'text-amber-100/70'}>
                      {runOutcome.isNewBest ? '최고 기록 갱신!' : `최고 기록 ${runOutcome.best ? formatDuration(runOutcome.best.survivalMs) : '—'}`}
                    </p>
                    {runOutcome.best && (
                      <p className="text-xs text-cyan-200/70">
                        최고 도달 {formatReach('gearknight', runOutcome.best.cycle, runOutcome.best.stage)}
                        {runOutcome.isNewBest ? ' · 이번 판이 최고!' : ''}
                      </p>
                    )}
                    {runOutcome.readOnly && (
                      <p className="text-xs font-normal text-amber-200/70">{BEST_RECORD_READ_ONLY_MESSAGE}</p>
                    )}
                    {bestSaveStateLabel(runOutcome) && (
                      <p className="text-xs font-normal text-amber-200/70">{bestSaveStateLabel(runOutcome)}</p>
                    )}
                  </>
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
            {!isPractice && !isPlaytest && <StorageLimitNotice className="mx-auto max-w-sm" />}
            {isPractice ? (
              <div className="flex flex-wrap justify-center gap-2 sm:gap-3">
                <button
                  onClick={restartPractice}
                  className="min-h-[44px] rounded-full bg-slate-200 px-5 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-white"
                >
                  같은 패턴 다시
                </button>
                <button
                  onClick={() => onPracticeSelect?.()}
                  className="min-h-[44px] rounded-full border border-cyan-400/60 bg-cyan-400/10 px-5 py-2.5 text-sm font-bold text-cyan-100 transition-colors hover:bg-cyan-400/20"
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
                  className="px-6 py-2.5 rounded-full bg-slate-300 text-slate-950 font-bold hover:bg-white transition-colors"
                >
                  다시 도전
                </button>
                <button
                  onClick={onExit}
                  className="px-6 py-2.5 rounded-full border border-amber-500/40 text-amber-200 hover:bg-amber-500/10 transition-colors"
                >
                  타이틀로
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MH-01: 가로·저높이 화면에서는 잘린 아레나 대신 세로 전환 안내만 보여 준다. */}
      {landscapeGate && <RotateNotice />}
    </div>
  );
}
