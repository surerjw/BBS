import { useEffect, useRef, useState, useCallback } from 'react';
import {
  ARENA,
  hpToStage,
  type BossState,
  type PlayerState,
  type GearOrbit,
  type Particle,
  type FloatText,
  type Bullet,
  type AttackKind,
  type Difficulty,
} from '../game/types';
import {
  spawnAttack,
  stepBullets,
  stepBlades,
  offscreen,
  hitsPlayer,
  spawnBurst,
  stepParticles,
  stepFloats,
} from '../game/bullets';
import {
  drawArenaCached,
  drawPlayer,
  drawBoss,
  drawBullets,
  drawBlades,
  drawParticles,
  drawFloats,
} from '../game/render';
import { drawCycleBanner, type CycleBanner } from '../game/gearKnightRender';
import { cycleAccent } from '../game/gearKnightCurve';
import {
  chronoCycleHeadline,
  chronoStageSpec,
  initialChronoProgress,
  onAttackWindowEnd,
  onCounterResolved,
  onReversalEnd,
  type ChronoStageSpec,
} from '../game/chronoCurve';
import {
  ACHIEVEMENT_THRESHOLDS,
  createChronoRampageTracker,
  evaluateChronoAchievement,
} from '../game/achievementTrackers';
import { achievementName, achievementSaveLimitHint, achievementSaveStateLabel, grantAchievement, subscribeAchievements } from '../lib/achievements';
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
import { saveRecord } from '../lib/records';
import { createGameClock } from '../lib/gameClock';
import { createFramePacer } from '../lib/framePacer';
import { formatDuration, formatReach, type BattleLaunch } from '../game/modes';
import { practiceHeaderLabel, practiceIntroText, practicePrimaryLabel, practiceTierStatusLabel, type PracticeUiConfig } from '../game/practiceUi';
import { bestKey, bestSaveStateLabel, getBestRecord, outcomeFromSubmit, reconcileBestOutcome, submitRun, subscribeBestRecords, BEST_RECORD_READ_ONLY_MESSAGE, type BestEntry, type BestRecordOutcome } from '../lib/bestRecords';
import StorageLimitNotice from './StorageLimitNotice';
import ResultGrowth from './ResultGrowth';
import { useTouchControls } from '../lib/useTouchControls';
import { useGameSettings } from '../lib/settings';
import { sfx, sound } from '../game/sound';
import TouchJoystick from './TouchJoystick';
import SoundControls from './SoundControls';
import { useLandscapeGate } from '../lib/useLandscapeGate';
import RotateNotice from './RotateNotice';

type Turn = 'boss' | 'player';

const PLAYER_MAX_HP = 5;
const BOSS_MAX_HP = 16; // four boss attack stages before victory
const BOSS_HITS_TO_WIN = 4;
const ATTACK_DURATION = 450; // 7.5 seconds for regular difficulties
const IMPOSSIBLE_ATTACK_DURATION = 540; // 9 seconds per regular impossible stage
const INFINITE_REVERSAL_DURATION = 180;
const RAMPAGE_WARNING_DURATION = 120; // 2 seconds to telegraph the final phase
const RAMPAGE_DURATION = 22 * 60; // 22 seconds of escalating attack patterns
const TAU = Math.PI * 2;
/** CMD-20261225-054 반격 타이밍 전용 연습 창 안내 문구(크로노 완벽 구간 색에 맞춘 표현). */
const COUNTER_WINDOW_MESSAGE = '반격 타이밍 연습 — 금빛 구간에서 공격하세요.';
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

/** 페이즈 전환: 시간이 한 번 뒤틀리듯 금빛 충격파가 퍼진다. */
function chronoPhaseBurst(fx: FxState, x: number, y: number): void {
  addFlash(fx, 9, 'rgba(253, 230, 138, 1)', 0.38);
  addShake(fx, 13, 4);
  addFreeze(fx, 4);
  addWave(fx, { x, y, r0: 24, r1: 200, life: 26, color: 'rgba(253, 230, 138, 0.9)', width: 6 });
  addWave(fx, { x, y, r0: 12, r1: 148, life: 34, color: 'rgba(251, 191, 36, 0.7)', width: 3 });
  addWave(fx, { x: ARENA.w / 2, y: ARENA.h / 2, r0: 40, r1: 300, life: 40, color: 'rgba(99, 214, 194, 0.45)', width: 2 });
}

/** 최종 폭주 시작: 화면이 붉게 번쩍이고 큰 충격파가 몰아친다. */
function chronoRampageBurst(fx: FxState, x: number, y: number): void {
  addFlash(fx, 13, 'rgba(248, 113, 113, 1)', 0.46);
  addShake(fx, 22, 6.5);
  addFreeze(fx, 7);
  addWave(fx, { x, y, r0: 20, r1: 280, life: 30, color: 'rgba(248, 113, 113, 0.85)', width: 7 });
  addWave(fx, { x, y, r0: 60, r1: 220, life: 38, color: 'rgba(251, 191, 36, 0.65)', width: 3 });
}

export default function BossBattle({ onExit, launch, onPracticeSelect }: { onExit: () => void; launch: BattleLaunch; onPracticeSelect?: () => void }) {
  const { mode, difficulty } = launch;
  const isPractice = mode === 'practice';
  // CMD-20261225-054 — 3보스 반격 타이밍 전용 연습(연습 모드이고 practice.counterOnly === true일 때만 진입).
  const practiceCounterOnly = isCounterPracticeEntry(isPractice, launch.practice);
  const practicePattern = isPractice ? (launch.practice?.pattern as AttackKind | undefined) : undefined;
  const practiceTier = launch.practice?.tier ?? 'basic';
  const practiceUi: PracticeUiConfig | null = isPractice
    ? { bossId: 'chrono', pattern: practicePattern ?? 'hands', tier: practiceTier, counterOnly: practiceCounterOnly }
    : null;
  const practiceHeader = practiceUi ? practiceHeaderLabel(practiceUi) : '';
  const practicePrimary = practiceUi ? practicePrimaryLabel(practiceUi) : '';
  const practiceTierStatus = practiceUi ? practiceTierStatusLabel(practiceUi) : '';
  const practiceIntro = practiceUi ? practiceIntroText(practiceUi) : '';
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [gameKey, setGameKey] = useState(0);
  const [overlay, setOverlay] = useState<'intro' | 'bossTurn' | 'playerTurn' | 'transition' | 'paused' | 'victory' | 'defeat'>('intro');
  const [playerHp, setPlayerHp] = useState(PLAYER_MAX_HP);
  const [survivalMs, setSurvivalMs] = useState(0);
  const [bestRecord, setBestRecord] = useState<BestEntry | null>(null);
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
  const [bossHits, setBossHits] = useState(0);
  // 크로노 무한모드 진행 표시용(사이클/단계). 실제 판정 값은 stateRef가 갖는다.
  const [progress, setProgress] = useState<{ cycle: number; stageNo: 1 | 2 | 3 | 4 }>({ cycle: 1, stageNo: 1 });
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
  const [turn, setTurn] = useState<Turn>('boss');
  const [message, setMessage] = useState('시계탑의 관리자 크로노가 나타났다!');
  const savedRef = useRef(false);
  const [exitArmed, setExitArmed] = useState(false);
  const clockRef = useRef(createGameClock());
  const pacerRef = useRef(createFramePacer());
  const chronoTrackerRef = useRef(createChronoRampageTracker());
  const cycle12ClearedRef = useRef(false);
  const pausedFromRef = useRef<'bossTurn' | 'playerTurn' | 'transition'>('bossTurn');
  const announcedStageRef = useRef(1);

  // 화면 전환 예약 타이머 수명주기(CMD-20261211-011).
  // 일반·불가능 모드의 900ms 대기는 window 타이머를 쓰므로, 언마운트·일시정지 시 반드시 정리한다.
  const pendingTimersRef = useRef<number[]>([]);
  /** 다음 공격 예약. 일시정지 중에는 발동하지 않고, 재개 시 남은 시간으로 다시 예약한다. */
  const nextAttackRef = useRef<{ kind: AttackKind; remaining: number; dueAt: number; id: number | null } | null>(null);

  const scheduleNextAttack = useCallback((kind: AttackKind, ms: number) => {
    const prev = nextAttackRef.current;
    if (prev?.id != null) {
      window.clearTimeout(prev.id);
      pendingTimersRef.current = pendingTimersRef.current.filter((timerId) => timerId !== prev.id);
    }
    const entry = { kind, remaining: ms, dueAt: Date.now() + ms, id: null as number | null };
    const id = window.setTimeout(() => {
      pendingTimersRef.current = pendingTimersRef.current.filter((timerId) => timerId !== id);
      if (nextAttackRef.current !== entry) return;
      nextAttackRef.current = null;
      // 발동 직전 상태 확인: 일시정지·종료 상태를 덮어쓰지 않는다.
      const overlay = stateRef.current.overlay;
      if (overlay !== 'bossTurn') return;
      startBossTurnRef.current(kind);
    }, ms);
    entry.id = id;
    nextAttackRef.current = entry;
    pendingTimersRef.current.push(id);
  }, []);

  /** 일시정지: 예약된 다음 공격을 보류하고 남은 시간을 기억한다. */
  const holdNextAttack = useCallback(() => {
    const entry = nextAttackRef.current;
    if (!entry) return;
    if (entry.id != null) {
      window.clearTimeout(entry.id);
      pendingTimersRef.current = pendingTimersRef.current.filter((timerId) => timerId !== entry.id);
    }
    entry.remaining = Math.max(0, entry.dueAt - Date.now());
    entry.id = null;
  }, []);

  /** 재개: 보류된 다음 공격을 남은 시간으로 다시 예약한다(중복 예약 방지). */
  const resumeNextAttack = useCallback(() => {
    const entry = nextAttackRef.current;
    if (!entry || entry.id != null) return;
    scheduleNextAttack(entry.kind, entry.remaining);
  }, [scheduleNextAttack]);

  useEffect(() => () => {
    for (const id of pendingTimersRef.current) window.clearTimeout(id);
    pendingTimersRef.current = [];
    nextAttackRef.current = null;
  }, []);
  const { joystickMode } = useGameSettings();
  const showTouchControls = useTouchControls(joystickMode);

  // refs for the animation loop
  const stateRef = useRef<{
    player: PlayerState;
    boss: BossState;
    bullets: Bullet[];
    particles: Particle[];
    floats: FloatText[];
    gears: GearOrbit[];
    keys: Set<string>;
    joystick: { x: number; y: number };
    tick: number;
    turn: Turn;
    playerHp: number;
    bossHits: number;
    hurtFlash: number;
    overlay: string;
    counterTimer: number;
    /** CMD-20261222-006 P0-B: 이번 반격 기회를 이미 동기 소비했는지(React state flush와 무관한 단일 소비 잠금) */
    counterConsumed: boolean;
    counterFlash: number;
    /** 반격 결과 연출 후 다음 공격 창까지의 프레임 잠금(일시정지·탭 비활성에서 자연히 멈춘다) */
    counterHold: number;
    /** CMD-20261225-054 반격 타이밍 전용 연습 상태 기계(연습 + counterOnly일 때만 진행) */
    cp: CounterPracticeState;
    lastAttackTick: number;
    rampageActive: boolean;
    rampageStarted: boolean;
    attackDuration: number;
    timeReverseTimer: number;
    /** 무한모드 사이클/단계 명시 상태(CMD-20261211-008) */
    cycle: number;
    stageNo: 1 | 2 | 3 | 4;
    reversalArmed: boolean;
    cycleBanner: CycleBanner | null;
    fx: FxState;
    counterSpin: number;
  }>({
    player: { x: ARENA.w / 2, y: ARENA.h - 70, hp: PLAYER_MAX_HP, invuln: 0 },
    boss: {
      x: ARENA.w / 2,
      y: 110,
      hp: BOSS_MAX_HP,
      phase: 'intro',
      attackTimer: 0,
      attackKind: 'hands',
      patternTick: 0,
      blades: [],
      attackedThisTurn: false,
    },
    bullets: [],
    particles: [],
    floats: [],
    gears: [
      { angle: 0, dist: 62, speed: 0.02, radius: 12 },
      { angle: 2.1, dist: 70, speed: -0.015, radius: 9 },
      { angle: 4.2, dist: 66, speed: 0.017, radius: 10 },
    ],
    keys: new Set<string>(),
    joystick: { x: 0, y: 0 },
    tick: 0,
    turn: 'boss',
    playerHp: PLAYER_MAX_HP,
    bossHits: 0,
    hurtFlash: 0,
    overlay: 'intro',
    counterTimer: 0,
    counterConsumed: false,
    counterFlash: 0,
    counterHold: 0,
    cp: createCounterPracticeState(),
    lastAttackTick: 0,
    rampageActive: false,
    rampageStarted: false,
    attackDuration: ATTACK_DURATION,
    timeReverseTimer: 0,
    cycle: 1,
    stageNo: 1,
    reversalArmed: false,
    cycleBanner: null,
    fx: createFx(),
    counterSpin: 0,
  });

  const pickAttack = useCallback((prev: AttackKind, stage: number, level: Difficulty): AttackKind => {
    // Impossible always uses the composite attack controller, including stage 1.
    if (level === 'impossible') return 'mixed';
    const pool: AttackKind[] = stage >= 2
      ? ['hands', 'radial', 'hourglass', 'blades']
      : ['hands', 'radial', 'hourglass'];
    const canMix = level === 'hard' ? stage >= 3 : level === 'normal' ? stage >= 4 : false;
    if (canMix) pool.push('mixed');
    const options = pool.filter((k) => k !== prev);
    return options[Math.floor(Math.random() * options.length)];
  }, []);

  // sync overlay into ref for the loop
  useEffect(() => {
    stateRef.current.overlay = overlay;
  }, [overlay]);

  // 무한모드 최고 기록(HUD·결과 표시용)
  useEffect(() => {
    if (mode === 'endless') setBestRecord(getBestRecord('chrono', 'endless', 'impossible'));
  }, [mode]);

  // 탭이 백그라운드로 가면 게임 시간을 멈춘다(B-01). 복귀 후 직접 재개한다.
  const pauseIfPlaying = useCallback((reason: 'tab' | 'rotate' = 'tab') => {
    const s = stateRef.current;
    if (s.overlay !== 'bossTurn' && s.overlay !== 'playerTurn' && s.overlay !== 'transition') return false;
    pausedFromRef.current = s.overlay;
    s.cp = pauseCounterPractice(s.cp);
    // CMD-20261222-006 P1-A: 일시정지(탭 전환·가로 잠금) 시 잔여 이동 입력을 비운다(복귀 후 새 입력부터만 이동).
    s.keys.clear();
    s.joystick = { x: 0, y: 0 };
    // 일반·불가능 모드의 900ms 대기 중이면 예약을 보류한다(재개 시 남은 시간만 기다린다).
    holdNextAttack();
    clockRef.current.pause();
    s.overlay = 'paused';
    setOverlay('paused');
    setMessage(reason === 'rotate'
      ? '가로 화면 — 세로로 돌리면 멈춘 자리에서 이어집니다.'
      : '일시정지 — 다른 탭에 다녀왔습니다. 계속하려면 아래 버튼을 누르세요.');
    return true;
  }, [holdNextAttack]);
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
    // 재개 직후 즉사하지 않도록 잠깐의 무적을 준다.
    s.player.invuln = Math.max(s.player.invuln, 90);
    s.cp = resumeCounterPractice(s.cp);
    s.overlay = pausedFromRef.current;
    setOverlay(pausedFromRef.current);
    setMessage('전투를 재개한다!');
    // 대기 중이던 다음 공격을 남은 시간으로 다시 예약한다.
    resumeNextAttack();
  }, [resumeNextAttack]);

  /**
   * CMD-20261225-051 PC-03 — 연습 전용 수동 일시정지/재개.
   * 탭 숨김·회전 자동 일시정지와 같은 paused 상태를 쓰되, 수동 일시정지는 rotatedPauseRef를
   * 세우지 않으므로 탭 가시성 회복·회전 복귀로 자동 재개되지 않는다(재개는 버튼으로만).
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
    holdNextAttack();
    clockRef.current.pause();
    s.cp = pauseCounterPractice(s.cp);
    s.overlay = 'paused';
    setOverlay('paused');
    setMessage('일시정지 — 패턴을 멈췄습니다. 재개를 누르면 이어집니다.');
  }, [holdNextAttack, resumeRun]);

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
  const requestExit = useCallback(() => {
    const s = stateRef.current;
    const inProgress = mode === 'endless' && (s.overlay === 'bossTurn' || s.overlay === 'playerTurn' || s.overlay === 'paused');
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
    s.bullets = [];
    s.boss.blades = [];
    s.counterTimer = COUNTER_WINDOW;
    s.counterConsumed = false; // 새 반격 기회 열림 — 이번 턴에 1회만 소비 가능
    s.counterFlash = 0;
    setTurn('player');
    setOverlay('playerTurn');
    setMessage('공격 기회! 스페이스바 또는 클릭으로 공격하세요.');
    sfx.counterReady();
  }, []);

  const startRampage = useCallback(() => {
    const s = stateRef.current;
    s.turn = 'boss';
    s.rampageActive = true;
    s.rampageStarted = true;
    // 히든 업적 「시간의 틈새」: 폭주 진입 시점의 HP를 정확히 1회만 캡처한다.
    chronoTrackerRef.current.onRampageEntry(s.player.hp);
    s.bullets = [];
    s.boss.blades = [];
    s.boss.attackKind = 'rampage';
    s.boss.attackDuration = RAMPAGE_WARNING_DURATION + RAMPAGE_DURATION;
    s.boss.attackTimer = s.boss.attackDuration;
    s.boss.patternTick = 0;
    s.boss.attackedThisTurn = false;
    s.lastAttackTick = s.tick;
    setTurn('boss');
    setOverlay('bossTurn');
    setMessage('시계탑이 한계에 도달했다… 폭주를 견뎌라!');
    chronoRampageBurst(s.fx, s.boss.x, s.boss.y);
    sfx.chronoRampage();
  }, []);
  const startRampageRef = useRef(startRampage);
  startRampageRef.current = startRampage;

  const startBossTurn = useCallback((kind: AttackKind) => {
    const s = stateRef.current;
    s.turn = 'boss';
    s.counterConsumed = true; // 보스 턴 시작 = 이전 반격 기회 닫힘
    s.boss.attackKind = kind;
    // 무한모드는 HP 파생이 아니라 명시 상태(`stageNo`)가 단계의 유일한 출처다.
    const stage = mode === 'endless' ? s.stageNo : hpToStage(Math.max(BOSS_MAX_HP - s.bossHits * 4, 1));
    const endlessSpec: ChronoStageSpec | null = mode === 'endless' ? chronoStageSpec(s.cycle, s.stageNo) : null;
    const attackDuration = endlessSpec
      ? endlessSpec.duration
      : mode === 'impossible' ? IMPOSSIBLE_ATTACK_DURATION : ATTACK_DURATION;
    if (endlessSpec) {
      // 보스 그림은 HP에서 단계를 다시 파생하므로, 단계와 HP를 항상 같이 맞춘다(표시 전용).
      s.boss.hp = Math.max(4, BOSS_MAX_HP - (s.stageNo - 1) * 4);
      setProgress({ cycle: s.cycle, stageNo: s.stageNo });
    }
    s.boss.attackDuration = attackDuration;
    s.boss.attackTimer = attackDuration;
    s.timeReverseTimer = 0;
    s.boss.patternTick = 0;
    s.boss.attackedThisTurn = false;
    s.rampageActive = false;
    s.lastAttackTick = s.tick;
    setTurn('boss');
    setOverlay('bossTurn');
    // 단계가 바뀔 때만 페이즈 전환음과 연출을 낸다.
    if (stage !== announcedStageRef.current) {
      announcedStageRef.current = stage;
      if (s.bossHits > 0) {
        sfx.chronoPhase();
        chronoPhaseBurst(s.fx, s.boss.x, s.boss.y);
      }
    }
    const cue: Record<AttackKind, () => void> = {
      hands: () => sfx.chronoHand(0),
      radial: () => sfx.chronoRadial(),
      hourglass: () => sfx.chronoHourglass(),
      blades: () => sfx.chronoBladeWarn(),
      mixed: () => sfx.chronoPhase(),
      rampage: () => sfx.chronoRampage(),
    };
    cue[kind]();
    const msg: Record<AttackKind, string> = {
      hands: '시곗바늘 탄환이 양쪽에서 날아온다!',
      radial: '크로노가 사방으로 탄환을 쏜다!',
      hourglass: '모래시계 탄환의 방향이 바뀐다!',
      blades: '경고선을 피하라!',
      mixed: '크로노가 분노한다! 여러 공격을 조합한다!',
      rampage: '폭주 패턴이 시작된다!',
    };
    if (mode === 'impossible' && kind === 'mixed') {
      const stage = hpToStage(Math.max(BOSS_MAX_HP - s.bossHits * 4, 1));
      const impossibleLines = [
        '첫 번째 시간의 고리다. 내 공격을 읽어라.',
        '두 번째 고리다. 되돌아오는 흐름까지 피할 수 있겠는가?',
        '세 번째 고리다. 기어가 맞물리며 공격이 겹친다!',
        '마지막 고리다. 이 시련을 넘어서 보아라!',
      ];
      setMessage(impossibleLines[stage - 1]);
    } else if (mode === 'endless' && endlessSpec) {
      const patternName: Record<AttackKind, string> = {
        hands: '시곗바늘',
        radial: '방사형',
        hourglass: '모래시계',
        blades: '검격',
        mixed: '복합',
        rampage: '폭주',
      };
      const label = endlessSpec.combo.map((part) => patternName[part]).join(' + ');
      setMessage(`${s.cycle}사이클 ${s.stageNo}단계 — ${label} 공격이 몰아친다!`);
    } else {
      setMessage(msg[kind]);
    }
  }, [mode]);
  const startBossTurnRef = useRef(startBossTurn);
  startBossTurnRef.current = startBossTurn;

  /**
   * 4단계 공격 창 종료 → 시간 역행 예약. 사이클 증가는 **역행 종료(`completeReversal`) 한 곳에서만** 일어난다.
   * 12사이클 4단계를 넘긴 순간(13진입 직전)이 12클리어 기준이다(D5).
   */
  const endCycle = useCallback(() => {
    const s = stateRef.current;
    const transition = onAttackWindowEnd({ cycle: s.cycle, stageNo: s.stageNo, reversalArmed: s.reversalArmed });
    if (transition.kind !== 'endCycle') return;
    s.reversalArmed = transition.progress.reversalArmed;
    s.timeReverseTimer = INFINITE_REVERSAL_DURATION;
    s.boss.attackTimer = INFINITE_REVERSAL_DURATION;
    s.boss.patternTick = 0;
    s.bullets = [];
    s.boss.blades = [];
    sfx.timeReverse();
    if (transition.cycle12Cleared && !cycle12ClearedRef.current) {
      cycle12ClearedRef.current = true;
      const survivalMs = clockRef.current.elapsedMs();
      const granted = grantAchievement({
        id: 'chrono.cycle12.cleared',
        bossId: 'chrono',
        difficulty,
        metric: { key: 'cycle12SurvivalMs', value: survivalMs, threshold: 12 },
        run: { survivalMs, cycle: 12, stage: 4, outcome: 'victory' },
      });
      if (granted.granted) {
        hiddenGrantedRef.current = true;
        setHiddenSaveHint(achievementSaveStateLabel(granted));
        setHiddenSaveLimitHint(achievementSaveLimitHint(granted));
        setUnlockedHidden((prev) => [...prev, achievementName('chrono.cycle12.cleared')]);
        sfx.victory();
      }
      setMessage('12사이클을 넘어섰다! 시계탑은 멈추지 않는다 — 히든 업적 · 영원의 지배자');
    } else {
      setMessage('시간이 한 바퀴 돌아간다… 다음 고리로.');
    }
  }, [difficulty]);
  const endCycleRef = useRef(endCycle);
  endCycleRef.current = endCycle;

  /** 역행 연출 종료 → 다음 사이클 1단계. `reversalArmed` 잠금으로 정확히 1회만 진행한다. */
  const completeReversal = useCallback(() => {
    const s = stateRef.current;
    if (!s.reversalArmed) return;
    const next = onReversalEnd({ cycle: s.cycle, stageNo: s.stageNo, reversalArmed: s.reversalArmed });
    s.cycle = next.cycle;
    s.stageNo = next.stageNo;
    s.reversalArmed = next.reversalArmed;
    s.bossHits = 0;
    s.boss.hp = BOSS_MAX_HP;
    s.rampageActive = false;
    s.rampageStarted = false;
    setBossHits(0);
    announcedStageRef.current = 1;
    const accent = cycleAccent(next.cycle);
    s.cycleBanner = {
      text: `CYCLE ${next.cycle}`,
      sub: `${next.cycle}사이클 · ${chronoCycleHeadline(next.cycle)}`,
      life: 78,
      maxLife: 78,
      accent: accent.main,
      soft: accent.soft,
    };
    chronoPhaseBurst(s.fx, s.boss.x, s.boss.y);
    sfx.chronoPhase();
    setProgress({ cycle: next.cycle, stageNo: next.stageNo });
    setMessage(next.cycle === 12
      ? '마지막 고리다. 시계탑이 멈추지 않는다.'
      : `시간이 한 바퀴 돌아 ${next.cycle}번째 고리로 간다!`);
    startBossTurnRef.current('mixed');
  }, []);
  const completeReversalRef = useRef(completeReversal);
  completeReversalRef.current = completeReversal;

  /**
   * 무한모드 사이클당 1회 반격(D1 C안)의 결과 처리.
   * 반격 성공·실패는 보스 HP가 아니라 연출·문구·효과음으로만 피드백한다.
   */
  const resolveEndlessCounter = useCallback((perfect: boolean) => {
    const s = stateRef.current;
    s.hurtFlash = perfect ? 34 : 24;
    if (perfect) {
      s.counterFlash = 16;
      s.counterSpin = 20;
      addFreeze(s.fx, 7);
      addFlash(s.fx, 7, 'rgba(254, 240, 138, 1)', 0.32);
      addShake(s.fx, 10, 3.6);
      addWave(s.fx, { x: s.boss.x, y: s.boss.y, r0: 18, r1: 170, life: 22, color: 'rgba(253, 230, 138, 0.95)', width: 5 });
      spawnBurst(s.boss.x, s.boss.y - 12, '#fde68a', 46, s.particles);
      s.floats.push({ x: s.boss.x, y: s.boss.y - 88, text: '완벽한 반격!', life: 60, color: '#fde68a' });
    } else {
      s.counterSpin = 10;
      addShake(s.fx, 6, 2);
      addWave(s.fx, { x: s.boss.x, y: s.boss.y, r0: 14, r1: 98, life: 18, color: 'rgba(251, 191, 36, 0.8)', width: 3 });
      spawnBurst(s.boss.x, s.boss.y - 12, '#fbbf24', 30, s.particles);
    }
    s.floats.push({ x: s.boss.x, y: s.boss.y - 60, text: '강타!', life: 50, color: '#fbbf24' });
    if (perfect) sfx.perfectCounter();
    else sfx.counterHit();
    const next = onCounterResolved({ cycle: s.cycle, stageNo: s.stageNo, reversalArmed: s.reversalArmed });
    s.stageNo = next.stageNo;
    setProgress({ cycle: next.cycle, stageNo: next.stageNo });
    // 다음 공격 창이 열릴 때까지는 "반격 연출" 상태로 둔다.
    // 보스 턴으로 바꾸면 즉시 4단계 종료 판정(attackTimer<=0)이 다시 돌기 때문이다.
    s.turn = 'boss';
    s.counterTimer = 0;
    s.counterHold = 54;
    setTurn('boss');
    setMessage(perfect ? '완벽한 반격! 마지막 4단계로 넘어간다.' : '반격 성공! 마지막 4단계로 넘어간다.');
  }, []);
  const resolveEndlessCounterRef = useRef(resolveEndlessCounter);
  resolveEndlessCounterRef.current = resolveEndlessCounter;

  // 전투 시작: 게임 시간 계측을 0으로 되돌리고 첫 공격을 연다.
  const beginRun = useCallback(() => {
    sound.init();
    sfx.battleStart();
    clockRef.current.start();
    setSurvivalMs(0);
    setRunOutcome(null);
    setUnlockedHidden([]);
    hiddenGrantedRef.current = false;
    setHiddenSaveHint(null);
    setHiddenSaveLimitHint(null);
    chronoTrackerRef.current = createChronoRampageTracker();
    cycle12ClearedRef.current = false;
    stateRef.current.counterConsumed = false;
    if (mode === 'endless') {
      const start = initialChronoProgress();
      const s = stateRef.current;
      s.cycle = start.cycle;
      s.stageNo = start.stageNo;
      s.reversalArmed = start.reversalArmed;
      s.bossHits = 0;
      s.boss.hp = BOSS_MAX_HP;
      s.cycleBanner = {
        text: 'CYCLE 1',
        sub: `1사이클 · ${chronoCycleHeadline(1)}`,
        life: 66,
        maxLife: 66,
        accent: cycleAccent(1).main,
        soft: cycleAccent(1).soft,
      };
      setBossHits(0);
      setProgress({ cycle: start.cycle, stageNo: start.stageNo });
    }
    if (practiceCounterOnly) {
      // CMD-20261225-054 반격 타이밍 전용: 공격 창 없이 첫 반격 창(270)을 연다.
      const s = stateRef.current;
      s.cp = createCounterPracticeState();
      s.counterTimer = s.cp.timer;
      s.counterFlash = 0;
      s.turn = 'player';
      s.overlay = 'playerTurn';
      setTurn('player');
      setOverlay('playerTurn');
      setMessage(COUNTER_WINDOW_MESSAGE);
      sfx.counterReady();
      return;
    }
    startBossTurnRef.current(practicePattern ?? (mode === 'endless' || mode === 'impossible' ? 'mixed' : 'hands'));
  }, [mode, practiceCounterOnly, practicePattern]);
  const beginRunRef = useRef(beginRun);
  beginRunRef.current = beginRun;

  const dealDamageToBoss = useCallback((perfect: boolean) => {
    const s = stateRef.current;
    s.bossHits += 1;
    s.boss.hp = Math.max(0, BOSS_MAX_HP - s.bossHits * 4);
    s.hurtFlash = perfect ? 34 : 24;
    if (perfect) {
      s.counterFlash = 16;
      s.counterSpin = 20;
      addFreeze(s.fx, 7);
      addFlash(s.fx, 7, 'rgba(254, 240, 138, 1)', 0.32);
      addShake(s.fx, 10, 3.6);
      addWave(s.fx, { x: s.boss.x, y: s.boss.y, r0: 18, r1: 170, life: 22, color: 'rgba(253, 230, 138, 0.95)', width: 5 });
      addWave(s.fx, { x: s.boss.x, y: s.boss.y, r0: 30, r1: 112, life: 30, color: 'rgba(99, 214, 194, 0.55)', width: 2 });
      spawnBurst(s.boss.x, s.boss.y - 12, '#fde68a', 46, s.particles);
      s.floats.push({ x: s.boss.x, y: s.boss.y - 88, text: '완벽한 반격!', life: 60, color: '#fde68a' });
    } else {
      s.counterSpin = 10;
      addShake(s.fx, 6, 2);
      addWave(s.fx, { x: s.boss.x, y: s.boss.y, r0: 14, r1: 98, life: 18, color: 'rgba(251, 191, 36, 0.8)', width: 3 });
      spawnBurst(s.boss.x, s.boss.y - 12, '#fbbf24', 30, s.particles);
    }
    s.floats.push({ x: s.boss.x, y: s.boss.y - 60, text: '강타!', life: 50, color: '#fbbf24' });
    setBossHits(s.bossHits);
    if (perfect) sfx.perfectCounter();
    else sfx.counterHit();
    if (s.bossHits >= BOSS_HITS_TO_WIN) {
      s.boss.phase = 'victory';
      setOverlay('victory');
      setMessage('시계탑의 관리자 크로노를 쓰러뜨렸다!');
      sfx.victory();
      // 히든 업적 「시간의 틈새」: 불가능 · 폭주 진입 HP 1 · 이번 전투 클리어
      const hpAtRampageEntry = chronoTrackerRef.current.result().hpAtRampageEntry;
      if (evaluateChronoAchievement({ isPractice, outcome: 'victory', difficulty }, hpAtRampageEntry)) {
        const granted = grantAchievement({
          id: 'chrono.hp1RampageClear',
          bossId: 'chrono',
          difficulty,
          metric: {
            key: 'hpAtRampageEntry',
            value: hpAtRampageEntry ?? 0,
            threshold: ACHIEVEMENT_THRESHOLDS.chronoHpAtRampageEntry,
          },
          run: { survivalMs: clockRef.current.elapsedMs(), cycle: 1, stage: 4, outcome: 'victory' },
        });
        if (granted.granted) {
          hiddenGrantedRef.current = true;
          setHiddenSaveHint(achievementSaveStateLabel(granted));
          setHiddenSaveLimitHint(achievementSaveLimitHint(granted));
          setUnlockedHidden((prev) => [...prev, achievementName('chrono.hp1RampageClear')]);
        }
      }
      if (!isPractice && (mode === 'normal' || mode === 'impossible') && !savedRef.current) {
        savedRef.current = true;
        saveRecord({ result: 'victory', boss_id: 'chrono', maze_seconds: Math.floor(clockRef.current.elapsedMs() / 1000), hp_left: s.playerHp }).catch(() => {});
      }
    } else {
      const nextStage = hpToStage(BOSS_MAX_HP - s.bossHits * 4);
      setMessage(`${perfect ? '완벽한 반격!' : '유효타!'} 크로노에게 피해를 입혔다. (${s.bossHits}/${BOSS_HITS_TO_WIN})`);
      // brief pause then begin the next of four attack stages
      scheduleNextAttack(pickAttack(s.boss.attackKind, nextStage, mode === 'endless' ? 'hard' : difficulty), 900);
    }
  }, [difficulty, isPractice, mode, pickAttack, scheduleNextAttack]);

  const damagePlayer = useCallback((amount: number) => {
    const s = stateRef.current;
    if (s.player.invuln > 0) return;
    s.player.hp -= amount;
    s.player.invuln = 90;
    setPlayerHp(s.player.hp);
    addShake(s.fx, 8, 3);
    addFlash(s.fx, 5, 'rgba(244, 63, 94, 1)', 0.2);
    spawnBurst(s.player.x, s.player.y, '#f43f5e', 16, s.particles);
    s.floats.push({ x: s.player.x, y: s.player.y - 20, text: amount > 1 ? '큰 피해!' : '피해!', life: 40, color: '#f43f5e' });
    sfx.playerHit();
    if (s.player.hp <= 0) {
      s.player.hp = 0;
      s.boss.phase = 'defeat';
      setOverlay('defeat');
      sfx.defeat();
      const survivalMs = clockRef.current.elapsedMs();
      setSurvivalMs(survivalMs);
      if (mode === 'endless') {
        // 무한모드는 승리가 없다. 생존 기록만 최고 기록 저장소에 남긴다(전투 기록 테이블에는 쓰지 않음).
        const stage = s.stageNo;
        const cycle = s.cycle;
        const submitted = submitRun({ bossId: 'chrono', mode, difficulty, outcome: 'defeat', survivalMs, hpLeft: 0, cycle, stage, reachVersion: 2 });
        setBestRecord(submitted.best);
        setRunOutcome({ ...outcomeFromSubmit(submitted, bestKey('chrono', 'endless', difficulty)), survivalMs, cycle, stage });
        setMessage(`크로노의 시간 속에 갇혔다... 생존 ${formatDuration(survivalMs)} · ${formatReach('chrono', cycle, stage, 2)}`);
      } else {
        setMessage('크로노의 시간 속에 갇혔다... 다시 도전하자.');
        if (!isPractice && !savedRef.current) {
          savedRef.current = true;
          saveRecord({ result: 'defeat', boss_id: 'chrono', maze_seconds: Math.floor(survivalMs / 1000), hp_left: 0 }).catch(() => {});
        }
      }
    }
  }, [difficulty, isPractice, mode]);

  /**
   * CMD-20261225-054 — 반격 전용 연습 결과 연출(완벽·정상).
   * 실전 `dealDamageToBoss`의 연출·효과음만 그대로 쓰고, 보스 피해·단계·승리·업적·기록 제출 경로는 타지 않는다.
   */
  const playCounterPracticeHit = useCallback((perfect: boolean) => {
    const s = stateRef.current;
    s.hurtFlash = perfect ? 34 : 24;
    if (perfect) {
      s.counterFlash = 16;
      s.counterSpin = 20;
      addFreeze(s.fx, 7);
      addFlash(s.fx, 7, 'rgba(254, 240, 138, 1)', 0.32);
      addShake(s.fx, 10, 3.6);
      addWave(s.fx, { x: s.boss.x, y: s.boss.y, r0: 18, r1: 170, life: 22, color: 'rgba(253, 230, 138, 0.95)', width: 5 });
      addWave(s.fx, { x: s.boss.x, y: s.boss.y, r0: 30, r1: 112, life: 30, color: 'rgba(99, 214, 194, 0.55)', width: 2 });
      spawnBurst(s.boss.x, s.boss.y - 12, '#fde68a', 46, s.particles);
      s.floats.push({ x: s.boss.x, y: s.boss.y - 88, text: '완벽한 반격!', life: 60, color: '#fde68a' });
    } else {
      s.counterSpin = 10;
      addShake(s.fx, 6, 2);
      addWave(s.fx, { x: s.boss.x, y: s.boss.y, r0: 14, r1: 98, life: 18, color: 'rgba(251, 191, 36, 0.8)', width: 3 });
      spawnBurst(s.boss.x, s.boss.y - 12, '#fbbf24', 30, s.particles);
    }
    s.floats.push({ x: s.boss.x, y: s.boss.y - 60, text: '강타!', life: 50, color: '#fbbf24' });
    if (perfect) sfx.perfectCounter();
    else sfx.counterHit();
    s.turn = 'boss';
    s.overlay = 'transition';
    setTurn('boss');
    setOverlay('transition');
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
    // CMD-20261222-006 P0-B: 유효성 검사를 통과한 직후 이번 반격 기회를 동기적으로 1회만 소비한다.
    // React 렌더/effect의 overlay 동기화를 기다리지 않으므로 같은 프레임의 두 번째 Space·버튼·자동 반복은
    // 여기서 막히고, 피해·효과음·전환·타이머·저장은 정확히 1회만 일어난다.
    // 잘못된 입력(보스 턴·일시정지·인트로·다른 턴)은 위에서 이미 반환되어 기회를 소비하지 않는다.
    if (s.counterConsumed) return;
    const perfect = isPerfectTiming(s.counterTimer);
    s.counterConsumed = true;
    sound.init();
    if (mode === 'endless') {
      // 무한모드의 반격은 사이클당 1회이며 보스 HP·승리 판정에 쓰지 않는다.
      resolveEndlessCounterRef.current(perfect);
      return;
    }
    dealDamageToBoss(perfect);
    if (s.bossHits >= BOSS_HITS_TO_WIN) {
      s.turn = 'boss';
      s.overlay = 'victory';
      return;
    }
    s.boss.attackTimer = ATTACK_DURATION;
    s.turn = 'boss';
    s.overlay = 'bossTurn';
    setOverlay('bossTurn');
    setTurn('boss');
  }, [dealDamageToBoss, mode, playCounterPracticeHit, practiceCounterOnly]);

  // 반격 제한 시간을 넘기면 공격 기회를 놓치고 보스가 다시 공격해 온다.
  const missCounter = useCallback(() => {
    const s = stateRef.current;
    if (s.overlay !== 'playerTurn' || s.turn !== 'player') return;
    s.counterConsumed = true; // 시간 초과로 닫힌 기회는 소비 처리
    if (mode === 'endless') {
      // 놓쳐도 3단계를 반복하지 않고 곧바로 4단계로 넘어간다(사이클 길이 예측 가능성).
      s.floats.push({ x: s.boss.x, y: s.boss.y - 60, text: '타이밍 놓침', life: 45, color: '#94a3b8' });
      sfx.miss();
      const next = onCounterResolved({ cycle: s.cycle, stageNo: s.stageNo, reversalArmed: s.reversalArmed });
      s.stageNo = next.stageNo;
      setProgress({ cycle: next.cycle, stageNo: next.stageNo });
      s.turn = 'boss';
      s.counterTimer = 0;
      s.counterHold = 42;
      setTurn('boss');
      setMessage('반격 타이밍을 놓쳤다! 그래도 마지막 4단계로 넘어간다.');
      return;
    }
    const stage = hpToStage(Math.max(BOSS_MAX_HP - s.bossHits * 4, 1));
    s.overlay = 'bossTurn';
    s.floats.push({ x: s.boss.x, y: s.boss.y - 60, text: '타이밍 놓침', life: 45, color: '#94a3b8' });
    startBossTurn(pickAttack(s.boss.attackKind, stage, difficulty));
    setMessage('반격 타이밍을 놓쳤다! 크로노가 다시 공격해 온다.');
    sfx.miss();
  }, [difficulty, mode, pickAttack, startBossTurn]);
  const missCounterRef = useRef(missCounter);
  missCounterRef.current = missCounter;

  const damagePlayerRef = useRef(damagePlayer);
  damagePlayerRef.current = damagePlayer;
  const beginPlayerTurnRef = useRef(beginPlayerTurn);
  beginPlayerTurnRef.current = beginPlayerTurn;

  // keyboard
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
          beginRunRef.current();
        } else if (s.overlay === 'playerTurn') {
          attackBoss();
        }
      }
      if (e.code === 'Enter' && !e.repeat && (stateRef.current.overlay === 'victory' || stateRef.current.overlay === 'defeat')) {
        // CMD-20261225-059 P5: 결과 오버레이에서 포커스된 버튼은 네이티브 Enter 활성화를 따른다(다시 도전·타이틀로).
        const target = e.target;
        if (target instanceof HTMLElement && target.closest('button') !== null) return;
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
    setPlayerHp(PLAYER_MAX_HP);
    setBossHits(0);
    setTurn('boss');
    setOverlay('intro');
    setMessage('시계탑의 관리자 크로노가 나타났다!');
    clockRef.current.reset();
    setSurvivalMs(0);
    setRunOutcome(null);
    setUnlockedHidden([]);
    hiddenGrantedRef.current = false;
    setHiddenSaveHint(null);
    setHiddenSaveLimitHint(null);
    setProgress({ cycle: 1, stageNo: 1 });
    chronoTrackerRef.current = createChronoRampageTracker();
    cycle12ClearedRef.current = false;
    announcedStageRef.current = 1;
    stateRef.current.player = { x: ARENA.w / 2, y: ARENA.h - 70, hp: PLAYER_MAX_HP, invuln: 0 };
    stateRef.current.boss.hp = BOSS_MAX_HP;
    stateRef.current.boss.phase = 'intro';
    stateRef.current.bullets = [];
    stateRef.current.boss.blades = [];
    stateRef.current.bossHits = 0;
    stateRef.current.playerHp = PLAYER_MAX_HP;
    stateRef.current.rampageActive = false;
    stateRef.current.rampageStarted = false;
    stateRef.current.attackDuration = ATTACK_DURATION;
    stateRef.current.cycle = 1;
    stateRef.current.stageNo = 1;
    stateRef.current.reversalArmed = false;
    stateRef.current.cycleBanner = null;
    stateRef.current.timeReverseTimer = 0;
    stateRef.current.counterTimer = 0;
    stateRef.current.counterConsumed = false;
    stateRef.current.counterFlash = 0;
    stateRef.current.counterHold = 0;
    stateRef.current.counterSpin = 0;
    // CMD-20261222-006 P1-A: 재시작 시 잔여 이동 입력 0
    stateRef.current.keys.clear();
    stateRef.current.joystick = { x: 0, y: 0 };
    stateRef.current.fx = createFx();
    setSurvivalMs(0);
    stateRef.current.tick = 0;
    setGameKey((k) => k + 1);
  };
  resetGameRef.current = resetGame;

  /**
   * CMD-20261225-051 PC-03 — 연습 전용 '패턴 다시'.
   * 미러 `restartPattern` 계약을 따른다: 같은 보스·패턴·티어를 유지하고, 플레이어 HP·위치·무적·
   * 탄환·예고선·연출·예약 타이머를 모두 초기화한 뒤 인트로 없이 같은 패턴을 즉시 시작한다.
   * rAF 루프는 새로 만들지 않는다(gameKey 유지) — 중복 루프 0. 기록·업적 저장 경로 없음.
   */
  const restartPractice = useCallback(() => {
    if (!isPractice || !practicePattern) return;
    const s = stateRef.current;
    for (const id of pendingTimersRef.current) window.clearTimeout(id);
    pendingTimersRef.current = [];
    nextAttackRef.current = null;
    sound.init();
    savedRef.current = false;
    setPlayerHp(PLAYER_MAX_HP);
    setBossHits(0);
    setTurn('boss');
    setSurvivalMs(0);
    setRunOutcome(null);
    setUnlockedHidden([]);
    hiddenGrantedRef.current = false;
    setHiddenSaveHint(null);
    setHiddenSaveLimitHint(null);
    setProgress({ cycle: 1, stageNo: 1 });
    chronoTrackerRef.current = createChronoRampageTracker();
    cycle12ClearedRef.current = false;
    announcedStageRef.current = 1;
    clockRef.current.reset();
    clockRef.current.start();
    s.player = { x: ARENA.w / 2, y: ARENA.h - 70, hp: PLAYER_MAX_HP, invuln: 0 };
    s.boss.hp = BOSS_MAX_HP;
    s.boss.phase = 'intro';
    s.bullets = [];
    s.boss.blades = [];
    s.particles = [];
    s.floats = [];
    s.bossHits = 0;
    s.playerHp = PLAYER_MAX_HP;
    s.rampageActive = false;
    s.rampageStarted = false;
    s.attackDuration = ATTACK_DURATION;
    s.cycle = 1;
    s.stageNo = 1;
    s.reversalArmed = false;
    s.cycleBanner = null;
    s.timeReverseTimer = 0;
    s.counterTimer = 0;
    s.counterConsumed = false;
    s.counterFlash = 0;
    s.counterHold = 0;
    s.counterSpin = 0;
    s.hurtFlash = 0;
    s.keys.clear();
    s.joystick = { x: 0, y: 0 };
    s.fx = createFx();
    s.tick = 0;
    if (practiceCounterOnly) {
      // CMD-20261225-054: 반격 전용 다시 시작 — 상태 기계를 새 첫 창(270)으로 초기화하고 바로 연다.
      s.cp = resetCounterPracticeState();
      s.counterTimer = s.cp.timer;
      s.turn = 'player';
      s.overlay = 'playerTurn';
      setTurn('player');
      setOverlay('playerTurn');
      sfx.battleStart();
      sfx.counterReady();
      setMessage(COUNTER_WINDOW_MESSAGE);
      return;
    }
    sfx.battleStart();
    startBossTurnRef.current(practicePattern);
    setMessage(`${practicePrimary} — 패턴을 처음부터 다시 시작합니다.`);
  }, [isPractice, practiceCounterOnly, practicePattern, practicePrimary]);
  restartPracticeRef.current = restartPractice;

  // main loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const s = stateRef.current;

    const loop = (now: number) => {
      if (!pacerRef.current.shouldStep(now)) {
        raf = requestAnimationFrame(loop);
        return;
      }
      s.tick += 1;
      const fx = s.fx;
      stepFx(fx);
      const frozen = fx.freeze > 0;
      if (frozen) fx.freeze -= 1;
      const stage = mode === 'endless' ? s.stageNo : hpToStage(Math.max(BOSS_MAX_HP - s.bossHits * 4, 1));
      // 무한모드는 사이클 표가 강도·간격·조합을 지정한다(탄속 배율은 1.00 고정).
      const chronoSpec: ChronoStageSpec | null = mode === 'endless' ? chronoStageSpec(s.cycle, s.stageNo) : null;
      const attackPatternStage = chronoSpec ? chronoSpec.intensity : stage;

      // gears orbit
      for (const g of s.gears) g.angle += g.speed;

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
          s.turn = 'boss';
          s.overlay = 'transition';
          setTurn('boss');
          setOverlay('transition');
          setMessage('타이밍을 놓쳤다 — 다시 시도합니다.');
          sfx.miss();
        } else if (step.event === 'reopen') {
          s.turn = 'player';
          s.overlay = 'playerTurn';
          setTurn('player');
          setOverlay('playerTurn');
          setMessage(COUNTER_WINDOW_MESSAGE);
          sfx.counterReady();
        }
      }

      if (!practiceCounterOnly && s.overlay === 'bossTurn' && !frozen) {
        if (s.timeReverseTimer > 0) {
          s.timeReverseTimer -= 1;
          s.boss.attackTimer = s.timeReverseTimer;
          if (s.timeReverseTimer === 0) completeReversalRef.current();
        } else if (nextAttackRef.current == null) {
        // CMD-20261225-016: 반격 성공 후 다음 공격이 예약된 900ms 전환 대기(nextAttackRef) 동안에는
        // 이전 공격 창의 타이머·패턴 진행·스폰·판정(검격/탄환)을 진행하지 않는다.
        // inPlay·이동·게임 시계·연출은 그대로 두고 공격 진행 경로만 제한한다.
        s.boss.attackTimer -= 1;
        s.boss.patternTick += 1;

        // Rampage is a separate phase, triggered only after regular stage 4 ends.
        const isRampage = mode === 'impossible' && s.rampageActive;
        const rampageElapsed = s.boss.patternTick - RAMPAGE_WARNING_DURATION;
        if (isRampage && rampageElapsed === 18 * 60) {
          setMessage('시간 붕괴! 모든 패턴이 동시에 몰아친다!');
        }
        const interval = isRampage
          ? (rampageElapsed >= 1020 ? 110 : 105)
          : chronoSpec
            ? chronoSpec.waveInterval
            : Math.round(Math.max(96 - attackPatternStage * 8, 64) * (mode === 'impossible' ? IMPOSSIBLE_ATTACK_DURATION / ATTACK_DURATION : 1));
        const shouldSpawn = !isRampage || rampageElapsed >= 0;
        if (shouldSpawn && s.boss.patternTick % interval === 1) {
          const progress = isRampage
            ? Math.max(0, rampageElapsed / RAMPAGE_DURATION)
            : 1 - s.boss.attackTimer / Math.max(1, s.boss.attackDuration ?? ATTACK_DURATION);
          const { bullets, blades } = spawnAttack(
            isRampage ? 'rampage' : s.boss.attackKind,
            s.boss.patternTick,
            s.boss.x,
            s.boss.y,
            s.player.x,
            s.player.y,
            attackPatternStage,
            progress,
            mode === 'endless' ? 'impossible' : difficulty,
            chronoSpec && !isRampage ? chronoSpec.combo : undefined,
          );
          s.bullets.push(...bullets);
          s.boss.blades.push(...blades);
          // 탄환 하나하나가 아니라 공격 웨이브 단위로 소리를 낸다.
          const cueKind: AttackKind = chronoSpec && !isRampage ? chronoSpec.combo[0] : s.boss.attackKind;
          if (isRampage) sfx.chronoRadial();
          else if (cueKind === 'hands') sfx.chronoHand(s.boss.patternTick % 4);
          else if (cueKind === 'radial') sfx.chronoRadial();
          else if (cueKind === 'hourglass') {
            if (progress < 0.5) sfx.chronoHourglass();
            else sfx.hourglassFlip();
          } else if (cueKind === 'blades') sfx.chronoBladeWarn();
          else sfx.chronoRadial();
          if (!isRampage && cueKind === 'radial') {
            addWave(s.fx, { x: s.boss.x, y: s.boss.y, r0: 10, r1: 86, life: 16, color: 'rgba(99, 214, 194, 0.45)', width: 2 });
          }
        }

        // blade strikes can hit the player
        stepBlades(s.boss.blades, (l) => {
          sfx.chronoLaser();
          addShake(s.fx, 5, 2.2);
          addFlash(s.fx, 3, 'rgba(253, 230, 138, 1)', 0.12);
          const half = l.width / 2 + 6;
          let inBand = false;
          if (l.orientation === 'h') {
            inBand = Math.abs(s.player.y - l.pos) < half;
          } else if (l.orientation === 'v') {
            inBand = Math.abs(s.player.x - l.pos) < half;
          } else if (l.orientation === 'd1') {
            inBand = Math.abs(s.player.y - s.player.x) / Math.SQRT2 < half;
          } else {
            inBand = Math.abs(s.player.x + s.player.y - ARENA.w) / Math.SQRT2 < half;
          }
          if (inBand) damagePlayerRef.current(2);
        });

        stepBullets(s.bullets, s.player.x, s.player.y);
        s.bullets = s.bullets.filter((b) => !offscreen(b));

        // bullet collisions
        for (const b of s.bullets) {
          if (hitsPlayer(b, s.player.x, s.player.y, 7)) {
            const dmg = b.kind === 'heavy' ? 2 : 1;
            damagePlayer(dmg);
            b.x = -999;
            b.y = -999;
          }
        }
        s.bullets = s.bullets.filter((b) => b.x > -500);

        if (s.boss.attackTimer <= 0 && s.player.hp > 0) {
          if (isPractice && practicePattern) {
            startBossTurnRef.current(practicePattern);
          } else if (mode === 'endless') {
            // 전이는 `chronoCurve`의 순수 함수가 결정한다. 사이클 증가는 endCycle→역행 종료 한 곳에서만.
            const transition = onAttackWindowEnd({ cycle: s.cycle, stageNo: s.stageNo, reversalArmed: s.reversalArmed });
            if (transition.kind === 'nextStage') {
              s.stageNo = transition.progress.stageNo;
              setProgress({ cycle: s.cycle, stageNo: s.stageNo });
              startBossTurnRef.current('mixed');
            } else if (transition.kind === 'counter') {
              beginPlayerTurnRef.current();
              setMessage('사이클의 마지막 반격 기회! 크로노의 시곗바늘을 되돌려라.');
            } else {
              endCycleRef.current();
            }
          } else if (mode === 'impossible' && stage === 4 && !s.rampageStarted) {
            // Finish the ordinary fourth pattern first; then start the separate final phase.
            startRampageRef.current();
          } else {
            s.rampageActive = false;
            beginPlayerTurnRef.current();
          }
        }
        }
      }

      if (inPlay && s.timeReverseTimer <= 0 && !frozen) {
        if (!practiceCounterOnly && s.overlay === 'playerTurn') {
          s.counterTimer -= 1;
          if (s.counterTimer <= 0) missCounterRef.current();
        }
        // 반격 결과 연출이 끝나면 다음 공격 창(4단계)을 연다. 프레임 기반이라 일시정지에서 안전하다.
        if (!practiceCounterOnly && s.counterHold > 0) {
          s.counterHold -= 1;
          if (s.counterHold === 0) startBossTurnRef.current('mixed');
        }
        // player movement (slower while boss attacks, focus move on arrows)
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

      if (s.counterFlash > 0) s.counterFlash -= 1;
      if (s.counterSpin > 0) s.counterSpin -= 1;
      stepParticles(s.particles);
      s.particles = s.particles.filter((p) => p.life > 0);
      stepFloats(s.floats);
      s.floats = s.floats.filter((f) => f.life > 0);

      // ---- draw ----
      drawArenaCached(ctx, s.tick);

      const rageLevel = s.rampageActive ? Math.min(1, s.boss.patternTick / 60) : 0;
      const rampageWarning = s.rampageActive && s.boss.patternTick <= RAMPAGE_WARNING_DURATION;

      // 폭주 중에는 화면 테두리가 붉게 맥동해 위험 상태를 알린다.
      if (s.rampageActive && fxEnabled()) {
        const pulse = (rampageWarning ? 0.1 : 0.2) + 0.1 * Math.sin(s.tick * 0.18);
        const rim = ctx.createRadialGradient(ARENA.w / 2, ARENA.h / 2, 130, ARENA.w / 2, ARENA.h / 2, 350);
        rim.addColorStop(0, 'rgba(127, 29, 29, 0)');
        rim.addColorStop(1, `rgba(190, 18, 60, ${pulse})`);
        ctx.save();
        ctx.fillStyle = rim;
        ctx.fillRect(0, 0, ARENA.w, ARENA.h);
        ctx.restore();
      }

      // 폭주 예열 2초: 수축하는 시계 링과 순차 점등되는 눈금
      if (rampageWarning) {
        const p = Math.max(0, Math.min(1, s.boss.patternTick / RAMPAGE_WARNING_DURATION));
        // CMD-20261222-006 P0-A: sin(tick*0.32) ≈ 3.06Hz → 0.2(≈1.91Hz) 완만한 예열 링
        const glow = 0.45 + 0.35 * (0.5 + 0.5 * Math.sin(s.tick * 0.2));
        ctx.save();
        ctx.translate(s.boss.x, s.boss.y - 8);
        ctx.strokeStyle = `rgba(251, 191, 36, ${glow})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, 102 - 34 * p, 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = 0.6;
        ctx.strokeStyle = 'rgba(254, 202, 202, 0.9)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, 58 + 26 * p, 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = 1;
        for (let i = 0; i < 24; i += 1) {
          const a = (i / 24) * TAU - Math.PI / 2;
          const on = i / 24 <= p;
          ctx.strokeStyle = on ? `rgba(253, 230, 138, ${glow})` : 'rgba(148, 163, 184, 0.18)';
          ctx.lineWidth = on ? 2.6 : 1.2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * 86, Math.sin(a) * 86);
          ctx.lineTo(Math.cos(a) * 98, Math.sin(a) * 98);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 화면 흔들림은 배경을 고정한 채 전투 요소만 흔들어 가장자리 빈틈을 피한다.
      const shake = shakeOffset(fx, s.tick);
      ctx.save();
      ctx.translate(shake.x, shake.y);

      drawBoss(ctx, s.boss.x, s.boss.y, s.boss.hp, s.tick, s.gears, s.hurtFlash, rageLevel);
      drawBlades(ctx, s.boss.blades);
      drawBullets(ctx, s.bullets);
      drawPlayer(ctx, s.player.x, s.player.y, s.player.invuln);
      if (s.overlay === 'playerTurn' && s.turn === 'player') {
        drawCounterTiming(ctx, {
          timer: s.counterTimer,
          tick: s.tick,
          target: { x: s.boss.x, y: s.boss.y - 12, radius: 52 },
          accent: { line: 'rgba(251, 191, 36, 0.9)', perfect: '#fef08a', label: '#fde68a' },
        });
      }
      if (s.counterFlash > 0) {
        const alpha = Math.min(1, s.counterFlash / 16);
        const flash = ctx.createRadialGradient(s.boss.x, s.boss.y, 10, s.boss.x, s.boss.y, 130);
        flash.addColorStop(0, `rgba(254, 240, 138, ${0.55 * alpha})`);
        flash.addColorStop(1, 'rgba(254, 240, 138, 0)');
        ctx.save();
        ctx.fillStyle = flash;
        ctx.fillRect(s.boss.x - 130, s.boss.y - 130, 260, 260);
        ctx.restore();
      }
      // 반격 성공 순간 보스 주위에서 역회전하는 시계 문양
      if (s.counterSpin > 0) {
        const k = s.counterSpin / 20;
        ctx.save();
        ctx.translate(s.boss.x, s.boss.y - 42);
        ctx.rotate(-(1 - k) * Math.PI * 1.6);
        ctx.globalAlpha = Math.min(1, k * 1.6);
        ctx.strokeStyle = 'rgba(253, 230, 138, 0.9)';
        ctx.lineWidth = 2;
        const ring = 46 + (1 - k) * 12;
        ctx.beginPath();
        ctx.arc(0, 0, ring, 0, TAU);
        ctx.stroke();
        for (let i = 0; i < 12; i += 1) {
          const a = (i / 12) * TAU;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * ring, Math.sin(a) * ring);
          ctx.lineTo(Math.cos(a) * (ring + 6), Math.sin(a) * (ring + 6));
          ctx.stroke();
        }
        ctx.restore();
      }
      drawParticles(ctx, s.particles);
      drawFloats(ctx, s.floats);
      drawFx(ctx, fx);
      ctx.restore();

      if (s.timeReverseTimer > 0) {
        const cx = ARENA.w / 2, cy = ARENA.h / 2;
        ctx.save();
        ctx.fillStyle = 'rgba(8, 12, 28, 0.78)'; ctx.fillRect(0, 0, ARENA.w, ARENA.h);
        ctx.strokeStyle = 'rgba(103, 232, 249, 0.8)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(cx, cy, 94, 0, Math.PI * 2); ctx.stroke();
        const angle = -Math.PI / 2 - (1 - s.timeReverseTimer / INFINITE_REVERSAL_DURATION) * Math.PI * 2;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(angle) * 82, cy + Math.sin(angle) * 82); ctx.stroke();
        ctx.fillStyle = '#a5f3fc'; ctx.font = 'bold 24px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('TIME REWIND', cx, cy + 132);
        if (mode === 'endless') {
          ctx.font = 'bold 14px sans-serif';
          ctx.fillStyle = 'rgba(165, 243, 252, 0.85)';
          ctx.fillText('시간이 한 바퀴 돌아 다음 고리로', cx, cy + 158);
        }
        ctx.restore();
      }
      // 사이클 전환 배너는 화면 흔들림과 무관하게 고정 위치에 그린다(기어 나이트와 같은 컴포넌트).
      if (s.cycleBanner) {
        drawCycleBanner(ctx, s.cycleBanner);
        s.cycleBanner.life -= 1;
        if (s.cycleBanner.life <= 0) s.cycleBanner = null;
      }
      if (mode === 'endless' && s.overlay !== 'intro' && s.overlay !== 'defeat' && s.tick % 30 === 0) {
        setSurvivalMs(clockRef.current.elapsedMs());
      }

      raf = requestAnimationFrame(loop);
    };

    pacerRef.current.reset();
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [gameKey, isPractice, practiceCounterOnly, practicePattern]);

  const bossHpPercent = Math.max(0, 100 - (bossHits / BOSS_HITS_TO_WIN) * 100);
  const stage = hpToStage(Math.max(BOSS_MAX_HP - bossHits * 4, 1));
  const infiniteStageLabel = mode === 'endless'
    ? `${progress.cycle}사이클 · ${progress.stageNo}단계`
    : `${stage}단계 패턴`;
  // MH-04: 생존·최고 타이머를 CYCLE 패널로 옮기면서 남은 시간 대비 진행률을 같은 규칙으로 보여 준다.
  const bestProgress = bestRecord && bestRecord.survivalMs > 0
    ? Math.max(0, Math.min(100, (survivalMs / bestRecord.survivalMs) * 100))
    : 0;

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
      {/* MH-03: 1행은 나가기·사운드, 2행은 제목·단계 라벨로 분리해 좁은 화면에서도 서로 붙지 않는다. */}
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
          <h1 className="min-w-0 flex-1 truncate font-bold tracking-wide text-amber-200">시계탑의 관리자 크로노</h1>
          <span className="shrink-0 whitespace-nowrap text-xs text-amber-200/60">{isPractice ? practiceHeader : infiniteStageLabel}</span>
        </div>
      </div>

      {isPractice && practiceUi && (
        <div
          role="status"
          aria-label="연습 상태"
          className="flex w-full max-w-[520px] flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg border border-amber-500/30 bg-slate-900/80 px-3 py-1 text-[11px] leading-snug text-amber-100/75"
        >
          <span className="font-bold text-amber-200">{practicePrimary}</span>
          <span>{practiceTierStatus}</span>
          <span className="ml-auto shrink-0 font-bold text-amber-300">기록 미저장</span>
        </div>
      )}

      {mode !== 'endless' && !isPractice && (
        <div className="w-full max-w-[520px]">
          <div className="h-4 bg-slate-800 rounded-full overflow-hidden border border-amber-500/30">
            <div
              className="h-full bg-gradient-to-r from-amber-600 via-amber-400 to-amber-200 transition-all duration-500"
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
            className="rounded-lg shadow-[0_0_40px_rgba(251,191,36,0.15)]"
          onPointerDown={(event) => {
            event.preventDefault();
            // CMD-20261225-055 P0-A: 반격 전용 연습에서 Canvas를 누르면 버튼 포커스를 해제해 다음 Space가 버튼이 아닌 전투 영역 입력이 되게 한다.
            if (practiceCounterOnly && document.activeElement instanceof HTMLElement) document.activeElement.blur();
            sound.init();
            const s = stateRef.current;
            if (s.overlay === 'intro') {
              beginRunRef.current();
            } else if (s.overlay === 'playerTurn') {
              attackBoss();
            }
          }}
        />

          {/* player hearts */}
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
        <div className="w-full max-w-[520px] space-y-1 rounded-lg border border-amber-400/25 bg-slate-900/80 px-3 py-1">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-black tracking-wide text-amber-200">
              CYCLE {progress.cycle}
              <span className="flex gap-0.5" aria-hidden>
                {[1, 2, 3, 4].map((n) => (
                  <span
                    key={n}
                    className={`inline-block h-1.5 w-3 rounded-sm ${n <= progress.stageNo ? 'bg-amber-300' : 'bg-slate-700'}`}
                  />
                ))}
              </span>
              <span className="font-semibold text-amber-100/70">{progress.stageNo}단계</span>
            </span>
            <span className="shrink-0 text-xs text-amber-300" title="게임 진행 프레임 기준(60fps 환산)">
              생존 {formatDuration(survivalMs)} <span className="text-amber-100/30">/</span> 최고 {bestRecord ? formatDuration(bestRecord.survivalMs) : '—'}
            </span>
          </div>
          {bestRecord && (
            <div className="flex items-center gap-2">
              <span className="shrink-0 text-[10px] text-amber-100/40">최고 대비</span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-500 via-amber-300 to-cyan-200"
                  style={{ width: `${bestProgress}%` }}
                />
              </div>
            </div>
          )}
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="text-amber-100/60">도달 {formatReach('chrono', progress.cycle, progress.stageNo, 2)}</span>
            <span className={bestRecord ? 'text-amber-100/60' : 'text-amber-100/40'}>
              {bestRecord
                ? `최고 ${formatReach('chrono', bestRecord.cycle, bestRecord.stage, bestRecord.reachVersion)}`
                : '첫 기록에 도전 중'}
            </span>
          </div>
        </div>
      )}

      <div className="w-full max-w-[520px] min-h-[44px] flex items-center justify-between gap-3 bg-slate-900/80 border border-amber-500/20 rounded-lg px-3 py-1">
        <p className="min-w-0 flex-1 text-sm text-amber-100/90 break-keep leading-snug">{message}</p>
        {turn === 'boss' && overlay === 'bossTurn' && (
          <span className="text-xs shrink-0 text-cyan-300">{stateRef.current.timeReverseTimer > 0 ? '시간 역행 중...' : `회피 중... ${Math.ceil(stateRef.current.boss.attackTimer / 60)}s`}</span>
        )}
        {overlay === 'playerTurn' && (
          <button
            type="button"
            onPointerDown={(event) => { event.preventDefault(); attackBoss(); }}
            onClick={(event) => {
              // CMD-20261225-055 P0-A: 반격 전용 연습에서 공격! 버튼의 키보드 활성화(Space·Enter → click detail 0)만 반격 1회.
              if (isCounterPracticeKeyboardClick(practiceCounterOnly, event.detail)) attackBoss();
            }}
            className="inline-flex min-h-[44px] shrink-0 items-center rounded-full bg-amber-400 px-4 text-sm font-black text-slate-950 shadow-[0_0_18px_rgba(251,191,36,0.35)] transition-transform hover:bg-amber-300 active:scale-95"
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
            className="inline-flex min-h-[44px] shrink-0 items-center rounded-lg border border-amber-500/40 px-3 text-xs font-bold text-amber-200 hover:bg-amber-500/10"
          >
            {practiceCounterOnly ? '다시 시작' : '패턴 다시'}
          </button>
          <button
            type="button"
            onClick={togglePracticePause}
            className="inline-flex min-h-[44px] shrink-0 items-center rounded-lg border border-amber-500/40 px-3 text-xs font-bold text-amber-200 hover:bg-amber-500/10"
          >
            {overlay === 'paused' ? '재개' : '일시정지'}
          </button>
          {practiceCounterOnly && (
            <button
              type="button"
              onClick={() => onPracticeSelect?.()}
              className="inline-flex min-h-[44px] shrink-0 items-center rounded-lg border border-amber-500/40 px-3 text-xs font-bold text-amber-200 hover:bg-amber-500/10"
            >
              연습 선택으로
            </button>
          )}
          <span className="ml-auto shrink-0 text-[11px] text-amber-300">연습 · 기록 미저장</span>
        </div>
      )}

      {/* overlays */}
      {overlay === 'intro' && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm">
          <div className="text-center space-y-4 p-6">
            <p className="text-3xl font-bold text-amber-200">시계탑의 마지막 관리자</p>
            <h2 className="text-5xl font-black text-amber-400 tracking-widest">크로노</h2>
            <p className="text-sm text-amber-100/70 max-w-xs mx-auto leading-relaxed">
              {isPractice ? practiceIntro : mode === 'endless' ? '방향키로 하트를 움직여 탄막을 피하세요. 1~3단계를 버티고 반격한 뒤, 4단계를 넘기면 시간이 역행해 다음 사이클로 갑니다. 승리 없이 생존 시간만 겨룹니다.' : '방향키로 하트를 움직여 탄막을 피하세요. 반격 기회에 금빛 구간을 노려 크로노를 4번 맞히면 승리!'}
            </p>
            <button
              onClick={() => {
                beginRunRef.current();
              }}
              className="px-8 py-3 rounded-full bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 transition-colors"
            >
              {isPractice ? '연습 시작' : '전투 시작'}
            </button>
          </div>
        </div>
      )}

      {overlay === 'paused' && (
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
                <p>생존 {formatDuration(runOutcome.survivalMs)} · {formatReach('chrono', runOutcome.cycle, runOutcome.stage, 2)}</p>
                <ResultGrowth bossId="chrono" outcome={runOutcome} idleClassName="text-amber-100/70" />
                {runOutcome.readOnly && (
                  <p className="text-xs font-normal text-amber-200/70">{BEST_RECORD_READ_ONLY_MESSAGE}</p>
                )}
                {bestSaveStateLabel(runOutcome) && (
                  <p className="text-xs font-normal text-amber-200/70">{bestSaveStateLabel(runOutcome)}</p>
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
            {!isPractice && <StorageLimitNotice className="mx-auto max-w-sm" />}
            {isPractice ? (
              <div className="flex flex-wrap justify-center gap-2 sm:gap-3">
                <button
                  onClick={restartPractice}
                  className="min-h-[44px] rounded-full bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400"
                >
                  같은 패턴 다시
                </button>
                <button
                  onClick={() => onPracticeSelect?.()}
                  className="min-h-[44px] rounded-full border border-amber-400/60 bg-amber-500/10 px-5 py-2.5 text-sm font-bold text-amber-100 transition-colors hover:bg-amber-500/20"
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
                  className="px-6 py-2.5 rounded-full bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 transition-colors"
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
