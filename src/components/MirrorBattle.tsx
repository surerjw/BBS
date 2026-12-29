import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ARENA,
  type PlayerState,
  type Particle,
  type FloatText,
} from '../game/types';
import {
  MIRROR_RAMPAGE_WARMUP,
  MIRROR_RAMPAGE_WINDOW,
  mirrorHitTest,
  mirrorWarningStarts,
  type MirrorAttackId,
  type MirrorProgram,
  type MirrorUnit,
} from '../game/mirrorBoss';
import { drawMirrorScene, drawMirrorWarnings } from '../game/mirrorRender';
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
import { drawCounterTiming, isPerfectTiming } from '../game/counter';
import { MIRROR_DB_ENABLED, saveRecord } from '../lib/records';
import { supabase } from '../lib/supabaseClient';
import { createGameClock } from '../lib/gameClock';
import { createFramePacer } from '../lib/framePacer';
import { formatDuration, formatReach, type BattleLaunch } from '../game/modes';
import { practiceIntroText, practicePrimaryLabel, practiceTierStatusLabel, type PracticeUiConfig } from '../game/practiceUi';
import { bestKey, bestSaveStateLabel, getBestRecord, outcomeFromSubmit, reconcileBestOutcome, submitRun, subscribeBestRecords, BEST_RECORD_READ_ONLY_MESSAGE, type BestEntry, type BestRecordOutcome } from '../lib/bestRecords';
import StorageLimitNotice from './StorageLimitNotice';
import ResultGrowth from './ResultGrowth';
import { useTouchControls } from '../lib/useTouchControls';
import { sfx, sound } from '../game/sound';
import TouchJoystick from './TouchJoystick';
import SoundControls from './SoundControls';
import { useLandscapeGate } from '../lib/useLandscapeGate';
import RotateNotice from './RotateNotice';
import {
  MIRROR_HITS_TO_WIN,
  MIRROR_INVULN_FRAMES,
  MIRROR_PLAYER_MAX_HP,
  MIRROR_TRANSITION_MS,
  createMirrorFlow,
  mirrorCounterTarget,
  mirrorCounterWindow,
  mirrorFlowCounterHit,
  mirrorFlowCounterMiss,
  mirrorFlowPause,
  mirrorFlowPlayerHit,
  mirrorFlowReset,
  mirrorFlowResume,
  mirrorFlowStart,
  mirrorFlowTransitionEnd,
  mirrorFlowWindowEnd,
  mirrorPracticeProgramFor,
  mirrorProgramFor,
  mirrorReach,
  type MirrorPracticeConfig,
  type MirrorFlowState,
} from '../game/mirrorBattleFlow';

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

/** 전환 연출을 **프레임**으로 센다(탭 전환·일시정지에서 함께 멈춘다). */
const TRANSITION_FRAMES = Math.round((MIRROR_TRANSITION_MS / 1000) * 60);

/**
 * 이 프레임(clock)에 발사음이 울려야 하는 **활성 시작 이벤트**의 키(없으면 -1).
 *
 * - 각 활성 구간(activation)의 **시작 프레임**에만 1회 울린다(활성 유지 전체를 대상으로 하지 않는다).
 *   G1은 검격 띠마다 활성 시작이 12f 간격으로 겹치지만, 띠가 시작되는 프레임에 각각 1회 울린다.
 * - 같은 유닛에서 같은 시작 프레임에 겹치는 활성(예: V1 폭발탄·파편)은 하나의 사건으로 묶어 1회만 울린다.
 * - 키 = uid*10 + 첫 활성 인덱스(유닛당 활성은 최대 4개 — G1 띠 4개).
 * - 호출부는 `s.fired` Set으로 활성 시작마다 1회를 보장하고, 일시정지·히트스톱 동안에는 `s.clock`이
 *   전진하지 않으며, 재도전·단계 전환·연습 재시작 때 `s.fired`를 새로 만든다.
 */
function mirrorFireEventKey(unit: MirrorUnit, clock: number): number {
  const activations = unit.activations;
  for (let i = 0; i < activations.length; i += 1) {
    const start = activations[i].start;
    if (start !== clock) continue;
    // 같은 시작 프레임을 공유하는 첫 인덱스만 사건으로 인정한다(V1 폭발탄·파편 = 폭발 1회).
    let first = i;
    for (let j = 0; j < i; j += 1) {
      if (activations[j].start === start) {
        first = j;
        break;
      }
    }
    return first === i ? unit.uid * 10 + i : -1;
  }
  return -1;
}

/** 반격 창 이동 속도 — 기존 보스와 같은 값(공격 창 2.6 / 반격 창 4.2). */
const MOVE_SPEED_BOSS = 2.6;
const MOVE_SPEED_PLAYER = 4.2;

const ACCENT = {
  line: 'rgba(148, 163, 184, 0.95)',
  perfect: '#5eead4',
  label: '#ccfbf1',
};

/** 단계 진입 메시지 — 새 공격을 설명하지 않고 **읽는 법**만 알려 준다. */
const STAGE_HINT: Record<1 | 2 | 3 | 4, string> = {
  1: '크로노의 원형 탄막을 그대로 복사한다. 분신이 반 박자(Δ) 늦게 같은 링을 쏜다.',
  2: '기어 나이트의 검격. 띠가 지나간 뒤에도 30~45f 동안 판정이 남는다.',
  3: '보이드의 특이점. 2초 차지 링이 끝나면 4방향 대각선 통로로만 빠져나간다.',
  4: '거울이 반으로 갈라진다. 반대편 금을 보면 내 쪽이 어디서 깨질지 보인다.',
};

interface MirrorSceneState {
  player: PlayerState;
  program: MirrorProgram;
  /** 공격 창 기준 프레임(엔진 시계). */
  clock: number;
  /** 그리기·연출용 누적 프레임. */
  tick: number;
  particles: Particle[];
  floats: FloatText[];
  keys: Set<string>;
  joystick: { x: number; y: number };
  hurtFlash: number;
  counterTimer: number;
  counterFlash: number;
  transitionFrames: number;
  /** 이번 프로그램의 예고 시작 프레임과 재생 커서(중복 재생 방지). */
  warnStarts: number[];
  warnCursor: number;
  /** 발사음을 이미 낸 유닛(활성 시작 1회만). */
  fired: Set<number>;
  fx: FxState;
}

export default function MirrorBattle({ onExit, launch, onPracticeSelect }: { onExit: () => void; launch: BattleLaunch; onPracticeSelect?: () => void }) {
  const { mode, difficulty } = launch;
  const isPractice = mode === 'practice';
  const isEndless = mode === 'endless';
  const isImpossible = mode === 'impossible';
  // 테스트 진입(?playtest=mirror-rampage): 폭주만 관찰한다. 기록·최고 기록에 반영하지 않는다.
  const isPlaytestRampage = launch.playtest?.kind === 'mirror-rampage';
  // 연습 모드: 고른 패턴·단계·사이클만 반복한다(`mirrorPracticeProgramFor`, 기록 저장 없음).
  const practiceConfig: MirrorPracticeConfig | null = useMemo(
    () => (isPractice && launch.practice
      ? {
        pattern: launch.practice.pattern as MirrorAttackId,
        tier: launch.practice.tier,
        stage: launch.practice.mirrorStage,
        cycle: launch.practice.mirrorCycle,
        counterOnly: launch.practice.mirrorCounterOnly,
        rampage: launch.practice.mirrorRampage,
      }
      : null),
    [isPractice, launch.practice],
  );
  const practiceUi: PracticeUiConfig | null = isPractice && practiceConfig
    ? {
      bossId: 'mirror',
      pattern: practiceConfig.pattern,
      tier: practiceConfig.tier,
      mirrorStage: practiceConfig.stage,
      mirrorCycle: practiceConfig.cycle,
      mirrorCounterOnly: practiceConfig.counterOnly,
      mirrorRampage: practiceConfig.rampage,
    }
    : null;
  const practiceLabel = practiceUi ? practicePrimaryLabel(practiceUi) : '';
  const practiceTierStatus = practiceUi ? practiceTierStatusLabel(practiceUi) : '';
  const practiceIntro = practiceUi ? practiceIntroText(practiceUi) : '';

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [gameKey, setGameKey] = useState(0);
  const [flow, setFlow] = useState<MirrorFlowState>(() => createMirrorFlow(mode, difficulty));
  const flowRef = useRef<MirrorFlowState>(flow);
  const [message, setMessage] = useState('거울의 수호자 미러가 모습을 드러냈다!');
  const [survivalMs, setSurvivalMs] = useState(0);
  const [bestRecord, setBestRecord] = useState<BestEntry | null>(null);
  const [runOutcome, setRunOutcome] = useState<(BestRecordOutcome & {
    survivalMs: number;
    cycle: number;
    stage: number;
  }) | null>(null);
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
  const [exitArmed, setExitArmed] = useState(false);
  const [surpassFlash, setSurpassFlash] = useState(false);
  /** HUD의 남은 시간·하트 표시를 주기적으로 갱신하기 위한 틱(250ms). */
  const [hudTick, setHudTick] = useState(0);

  const savedRef = useRef(false);
  const bestRecordRef = useRef<BestEntry | null>(null);
  const surpassShownRef = useRef(false);
  const clockRef = useRef(createGameClock());
  const pacerRef = useRef(createFramePacer());
  const { joystickMode } = useGameSettings();
  const showTouchControls = useTouchControls(joystickMode);

  const stateRef = useRef<MirrorSceneState>({
    player: { x: ARENA.w / 2, y: ARENA.h - 84, hp: MIRROR_PLAYER_MAX_HP, invuln: 0 },
    program: mirrorProgramFor(createMirrorFlow(mode, difficulty), {
      x: ARENA.w / 2,
      y: ARENA.h - 84,
    }),
    clock: 0,
    tick: 0,
    particles: [],
    floats: [],
    keys: new Set<string>(),
    joystick: { x: 0, y: 0 },
    hurtFlash: 0,
    counterTimer: 0,
    counterFlash: 0,
    transitionFrames: 0,
    warnStarts: [],
    warnCursor: 0,
    fired: new Set<number>(),
    fx: createFx(),
  });

  const commitFlow = useCallback((next: MirrorFlowState) => {
    flowRef.current = next;
    setFlow(next);
  }, []);

  useEffect(() => {
    flowRef.current = flow;
  }, [flow]);

  useEffect(() => {
    if (isEndless) setBestRecord(getBestRecord('mirror', 'endless', 'impossible'));
  }, [isEndless]);

  // 남은 시간·하트는 ref 값이라 React가 저절로 다시 그리지 않는다 — 250ms 틱으로 반영한다.
  useEffect(() => {
    const playing = flow.overlay === 'bossTurn' || flow.overlay === 'playerTurn' || flow.overlay === 'transition';
    if (!playing) return;
    const id = window.setInterval(() => setHudTick((tick) => tick + 1), 250);
    return () => window.clearInterval(id);
  }, [flow.overlay]);
  void hudTick;

  useEffect(() => {
    bestRecordRef.current = bestRecord;
  }, [bestRecord]);

  // 화면 전환 뒤 늦게 도착하는 알림 타이머가 남지 않게 모아서 정리한다.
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

  /** 공격 창을 연다 — 프로그램을 새로 만들고 엔진 시계를 0으로 되돌린다. */
  const openAttackWindow = useCallback((next: MirrorFlowState) => {
    const s = stateRef.current;
    s.program = practiceConfig
      ? mirrorPracticeProgramFor(practiceConfig, s.player)
      : mirrorProgramFor(next, s.player);
    s.clock = 0;
    s.counterTimer = 0;
    s.floats = [];
    s.warnStarts = mirrorWarningStarts(s.program);
    s.warnCursor = 0;
    s.fired = new Set<number>();
    // 반격 타이밍 연습: 공격 창 없이 바로 반격 창을 연다(엔진 판정·창 길이는 실제와 같다).
    if (practiceConfig?.counterOnly) {
      s.counterTimer = mirrorCounterWindow(next);
      s.counterFlash = 0;
      commitFlow({ ...next, overlay: 'playerTurn', pausedFrom: 'playerTurn' });
      setMessage('반격 타이밍 연습 — 금빛 구간에서 공격하세요.');
      sfx.counterReady();
      return;
    }
    commitFlow(next);
    if (next.rampage === 'running') {
      setMessage('거울이 깨진다 — 폭주를 견뎌라! 마지막 90f 뒤 반격 기회가 열린다.');
      sfx.voidRampage();
      addFlash(s.fx, 12, 'rgba(94, 234, 212, 1)', 0.32);
      addShake(s.fx, 16, 4.5);
      return;
    }
    if (!isPractice && (next.stage > 1 || next.cycle > 1)) sfx.mirrorPhase();
    const stageLabel = next.mode === 'endless' ? `사이클 ${next.cycle}` : `${next.stage}단계`;
    setMessage(next.mode === 'endless'
      ? `사이클 ${next.cycle} — 거울이 다시 겹친다.`
      : `${stageLabel} — ${isPractice ? `${practiceLabel} 반복` : STAGE_HINT[next.stage]}`);
  }, [commitFlow, isPractice, practiceConfig, practiceLabel]);

  const openAttackWindowRef = useRef(openAttackWindow);
  openAttackWindowRef.current = openAttackWindow;

  const startBattle = useCallback(() => {
    sound.init();
    sfx.battleStart();
    clockRef.current.start();
    setSurvivalMs(0);
    setRunOutcome(null);
    savedRef.current = false;
    surpassShownRef.current = false;
    setSurpassFlash(false);
    const s = stateRef.current;
    const start = mirrorFlowStart(
      isPlaytestRampage
        ? {
          ...mirrorFlowReset(flowRef.current),
          hp: MIRROR_PLAYER_MAX_HP,
          hits: MIRROR_HITS_TO_WIN - 1,
          stage: 4 as const,
          cycle: 1,
          rampage: 'running' as const,
        }
        : {
          ...mirrorFlowReset(flowRef.current),
          hp: MIRROR_PLAYER_MAX_HP,
          hits: 0,
          stage: 1 as const,
          cycle: 1,
        },
    );
    s.player = { x: ARENA.w / 2, y: ARENA.h - 84, hp: MIRROR_PLAYER_MAX_HP, invuln: 0 };
    s.particles = [];
    s.floats = [];
    s.transitionFrames = 0;
    s.counterFlash = 0;
    s.hurtFlash = 0;
    openAttackWindowRef.current(start.state);
  }, [isPlaytestRampage]);
  const startBattleRef = useRef(startBattle);
  startBattleRef.current = startBattle;

  /** 기록 — 일반·불가능은 localStorage + DB(S5-B 승인), 무한은 생존 최고 기록. */
  const writeRecords = useCallback((current: MirrorFlowState, outcome: 'victory' | 'defeat') => {
    if (isPractice || isPlaytestRampage || savedRef.current) return;
    savedRef.current = true;
    const survivalMsValue = clockRef.current.elapsedMs();
    const reach = mirrorReach(current);
    if (isEndless) {
      const submitted = submitRun({
        bossId: 'mirror',
        mode,
        difficulty,
        outcome,
        survivalMs: survivalMsValue,
        hpLeft: current.hp,
        cycle: reach.cycle,
        stage: reach.stage,
      });
      setBestRecord(submitted.best);
      setRunOutcome({
        ...outcomeFromSubmit(submitted, bestKey('mirror', 'endless', difficulty)),
        survivalMs: survivalMsValue,
        cycle: reach.cycle,
        stage: reach.stage,
      });
      return;
    }
    submitRun({
      bossId: 'mirror',
      mode,
      difficulty,
      outcome,
      survivalMs: survivalMsValue,
      hpLeft: current.hp,
      cycle: reach.cycle,
      stage: reach.stage,
    });
    // 로컬 빌드(테스트·QA)에는 Supabase 설정이 없어 `supabase`가 null이다 — 그때는 호출하지 않는다.
    if (MIRROR_DB_ENABLED && supabase) {
      // S5-B 승인(2026-12-13)으로 열린 경로. `lib/records.ts`의 이중 가드를 통과한다.
      saveRecord({
        result: outcome,
        boss_id: 'mirror',
        maze_seconds: Math.floor(survivalMsValue / 1000),
        hp_left: current.hp,
      }).catch((error: unknown) => console.error('[Mirror DB] 기록 저장 실패:', error));
    }
  }, [difficulty, isEndless, isPractice, isPlaytestRampage, mode]);
  const writeRecordsRef = useRef(writeRecords);
  writeRecordsRef.current = writeRecords;

  /** 유효 반격 1회 — 본체에만 꽂힌다(분신 반격 경로 없음). */
  const landCounter = useCallback((perfect: boolean) => {
    const s = stateRef.current;
    const current = flowRef.current;
    if (current.overlay !== 'playerTurn') return;
    const { state: next, outcome } = mirrorFlowCounterHit(current);
    s.hurtFlash = perfect ? 34 : 24;
    if (perfect) {
      s.counterFlash = 16;
      addFreeze(s.fx, 7);
      addFlash(s.fx, 7, 'rgba(94, 234, 212, 1)', 0.3);
      addShake(s.fx, 10, 3.4);
      addWave(s.fx, { x: 240, y: 120, r0: 16, r1: 170, life: 22, color: 'rgba(94, 234, 212, 0.95)', width: 5 });
      spawnBurst(240, 120, '#5eead4', 44, s.particles);
      s.floats.push({ x: 240, y: 60, text: '완벽한 반격!', life: 60, color: '#5eead4' });
    } else {
      addShake(s.fx, 6, 2);
      addWave(s.fx, { x: 240, y: 120, r0: 12, r1: 96, life: 18, color: 'rgba(226, 232, 240, 0.7)', width: 3 });
      spawnBurst(240, 120, '#fbbf24', 30, s.particles);
    }
    s.floats.push({ x: 240, y: 84, text: '유효타!', life: 50, color: '#fbbf24' });
    if (perfect) sfx.perfectCounter();
    else sfx.counterHit();

    if (outcome === 'victory') {
      commitFlow(next);
      setMessage('거울의 수호자 미러를 쓰러뜨렸다!');
      sfx.victory();
      writeRecordsRef.current(next, 'victory');
      return;
    }
    s.transitionFrames = TRANSITION_FRAMES;
    commitFlow(next);
    setMessage(`${perfect ? '완벽한 반격!' : '유효타!'} 거울이 흔들린다. (${next.hits}/${MIRROR_HITS_TO_WIN})`);
  }, [commitFlow]);

  const damagePlayer = useCallback((damage: number) => {
    const s = stateRef.current;
    if (s.player.invuln > 0 || damage <= 0) return;
    const current = flowRef.current;
    if (current.overlay !== 'bossTurn') return;
    const { state: next, outcome } = mirrorFlowPlayerHit(current, damage);
    s.player.hp = next.hp;
    s.player.invuln = MIRROR_INVULN_FRAMES;
    s.hurtFlash = 12;
    addShake(s.fx, 8, 3);
    addFlash(s.fx, 5, 'rgba(244, 63, 94, 1)', 0.2);
    spawnBurst(s.player.x, s.player.y, '#f43f5e', 16, s.particles);
    s.floats.push({
      x: s.player.x,
      y: s.player.y - 20,
      text: damage > 1 ? '큰 피해!' : '피해!',
      life: 40,
      color: '#f43f5e',
    });
    sfx.playerHit();
    if (outcome === 'defeat') {
      const survivalMsValue = clockRef.current.elapsedMs();
      setSurvivalMs(survivalMsValue);
      commitFlow(next);
      sfx.defeat();
      setMessage(isEndless
        ? `거울에 삼켜졌다... 생존 ${formatDuration(survivalMsValue)} · ${formatReach('mirror', next.cycle, next.stage)}`
        : '거울 속에 갇혔다... 다시 도전하자.');
      writeRecords(next, 'defeat');
      return;
    }
    commitFlow(next);
    setMessage(`피해! 남은 하트 ${next.hp}/${MIRROR_PLAYER_MAX_HP}`);
  }, [commitFlow, isEndless, writeRecords]);

  const damagePlayerRef = useRef(damagePlayer);
  damagePlayerRef.current = damagePlayer;

  const requestExit = useCallback(() => {
    const current = flowRef.current;
    const inProgress = isEndless
      && (current.overlay === 'bossTurn' || current.overlay === 'playerTurn'
        || current.overlay === 'transition' || current.overlay === 'paused');
    if (!inProgress || exitArmed) {
      onExit();
      return;
    }
    setExitArmed(true);
    setMessage('이번 판 기록은 저장되지 않습니다. 한 번 더 누르면 기록 없이 나갑니다.');
  }, [exitArmed, isEndless, onExit]);

  const pauseIfPlaying = useCallback(() => {
    const current = flowRef.current;
    if (current.overlay !== 'bossTurn' && current.overlay !== 'playerTurn' && current.overlay !== 'transition') {
      return false;
    }
    clockRef.current.pause();
    commitFlow(mirrorFlowPause(current).state);
    setMessage('일시정지 — 다른 탭에 다녀왔습니다. 계속하려면 아래 버튼을 누르세요.');
    return true;
  }, [commitFlow]);
  const pauseIfPlayingRef = useRef(pauseIfPlaying);
  pauseIfPlayingRef.current = pauseIfPlaying;

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') pauseIfPlayingRef.current();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // 탭 전환·창 흔들림 중에 놓친 keyup/포인터 해제로 이동 입력이 고착되지 않게 비운다.
  useEffect(() => {
    const releaseInput = () => {
      stateRef.current.keys.clear();
      stateRef.current.joystick = { x: 0, y: 0 };
    };
    const onHidden = () => { if (document.visibilityState === 'hidden') releaseInput(); };
    window.addEventListener('blur', releaseInput);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      window.removeEventListener('blur', releaseInput);
      document.removeEventListener('visibilitychange', onHidden);
    };
  }, []);

  const resumeRun = useCallback(() => {
    const current = flowRef.current;
    if (current.overlay !== 'paused') return;
    clockRef.current.resume();
    stateRef.current.player.invuln = Math.max(stateRef.current.player.invuln, MIRROR_INVULN_FRAMES);
    commitFlow(mirrorFlowResume(current).state);
    setMessage('전투를 재개한다!');
  }, [commitFlow]);

  // MH-01: 가로·저높이 화면에서는 전투를 멈추고 세로 전환 안내만 보여 준다.
  const landscapeGate = useLandscapeGate();
  const rotatedPauseRef = useRef(false);
  useEffect(() => {
    if (landscapeGate) {
      if (pauseIfPlaying()) rotatedPauseRef.current = true;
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

  const resetGame = useCallback(() => {
    sound.init();
    savedRef.current = false;
    setSurvivalMs(0);
    setRunOutcome(null);
    setSurpassFlash(false);
    surpassShownRef.current = false;
    clockRef.current.reset();
    const s = stateRef.current;
    s.player = { x: ARENA.w / 2, y: ARENA.h - 84, hp: MIRROR_PLAYER_MAX_HP, invuln: 0 };
    const fresh = createMirrorFlow(mode, difficulty);
    s.program = practiceConfig ? mirrorPracticeProgramFor(practiceConfig, s.player) : mirrorProgramFor(fresh, s.player);
    s.warnStarts = mirrorWarningStarts(s.program);
    s.warnCursor = 0;
    s.fired = new Set<number>();
    s.clock = 0;
    s.tick = 0;
    s.particles = [];
    s.floats = [];
    s.keys.clear();
    s.joystick = { x: 0, y: 0 };
    s.hurtFlash = 0;
    s.counterTimer = 0;
    s.counterFlash = 0;
    s.transitionFrames = 0;
    s.fx = createFx();
    commitFlow(fresh);
    setMessage('거울의 수호자 미러가 모습을 드러냈다!');
    setGameKey((key) => key + 1);
  }, [commitFlow, difficulty, mode, practiceConfig]);

  const resetGameRef = useRef(resetGame);
  resetGameRef.current = resetGame;

  /** 연습 전용 — 현재 패턴을 처음부터 다시 시작한다(전투를 나가지 않는다). */
  const restartPattern = useCallback(() => {
    const s = stateRef.current;
    const base = mirrorFlowReset(flowRef.current);
    s.player = { x: ARENA.w / 2, y: ARENA.h - 84, hp: MIRROR_PLAYER_MAX_HP, invuln: 0 };
    s.particles = [];
    s.floats = [];
    s.transitionFrames = 0;
    s.counterTimer = 0;
    s.counterFlash = 0;
    s.hurtFlash = 0;
    s.clock = 0;
    openAttackWindowRef.current({ ...base, overlay: 'bossTurn', pausedFrom: 'bossTurn' });
    setMessage(`${practiceLabel} — 패턴을 처음부터 다시 시작합니다.`);
  }, [practiceLabel]);

  /** 연습 전용 — 일시정지/재개(관찰용). */
  const togglePracticePause = useCallback(() => {
    const current = flowRef.current;
    if (current.overlay === 'paused') {
      resumeRun();
      return;
    }
    if (current.overlay !== 'bossTurn' && current.overlay !== 'playerTurn' && current.overlay !== 'transition') return;
    clockRef.current.pause();
    commitFlow(mirrorFlowPause(current).state);
    setMessage('일시정지 — 아래 +1f 버튼으로 프레임을 한 칸씩 넘겨 볼 수 있습니다.');
  }, [commitFlow, resumeRun]);

  /**
   * 연습 전용 — 프레임 1칸 진행(관찰).
   * 클록·연출만 1프레임 넘기고 **피해는 주지 않는다**(판정 도형·활성 구간은 실제 값 그대로 보인다).
   */
  const stepFrame = useCallback(() => {
    const s = stateRef.current;
    if (flowRef.current.overlay !== 'paused') return;
    s.clock = Math.min(s.program.window, s.clock + 1);
    s.tick += 1;
    setMessage(`프레임 ${s.clock}/${s.program.window} — 활성 판정은 화면 표시로 확인합니다.`);
  }, []);

  // 반격 입력 — 반격 창에서 스페이스/탭/버튼.
  const attackBoss = useCallback(() => {
    const current = flowRef.current;
    if (current.overlay !== 'playerTurn') return;
    sound.init();
    landCounter(isPerfectTiming(stateRef.current.counterTimer, mirrorCounterWindow(current)));
  }, [landCounter]);

  const resultEnterRef = useRef<() => void>(() => {});
  resultEnterRef.current = isPractice ? restartPattern : resetGame;

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (KEYS[event.code]) {
        stateRef.current.keys.add(event.code);
        event.preventDefault();
      }
      if (event.code === 'Space') {
        event.preventDefault();
        // CMD-20261222-007 P0-B 경계 ①: OS 키 자동 반복(repeat)은 새 반격 입력이 아니다.
        if (event.repeat) return;
        const current = flowRef.current;
        if (current.overlay === 'intro') startBattleRef.current();
        else if (current.overlay === 'playerTurn') attackBoss();
      }
      if (event.code === 'Enter' && !event.repeat && (flowRef.current.overlay === 'victory' || flowRef.current.overlay === 'defeat')) {
        // CMD-20261225-059 P5: 결과 오버레이에서 포커스된 버튼은 네이티브 Enter 활성화를 따른다(다시 도전·타이틀로).
        const target = event.target;
        if (target instanceof HTMLElement && target.closest('button') !== null) return;
        resultEnterRef.current();
      }
    };
    const up = (event: KeyboardEvent) => stateRef.current.keys.delete(event.code);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [attackBoss]);

  // QA·진단용 읽기 전용 핸들(게임 동작에 영향 없음) — 일시정지 중 프레임 정지 검증에 쓴다.
  useEffect(() => {
    const read = () => ({
      overlay: flowRef.current.overlay,
      clock: stateRef.current.clock,
      window: stateRef.current.program.window,
      counterTimer: stateRef.current.counterTimer,
      hp: flowRef.current.hp,
      hits: flowRef.current.hits,
      stage: flowRef.current.stage,
      cycle: flowRef.current.cycle,
      pausedFrames: 0,
      pausedFrom: flowRef.current.pausedFrom,
      transitionFrames: stateRef.current.transitionFrames,
      px: stateRef.current.player.x,
      py: stateRef.current.player.y,
      keys: stateRef.current.keys.size,
      joystick: stateRef.current.joystick,
    });
    (window as unknown as Record<string, unknown>).__mirrorBattle = { read };
    return () => { delete (window as unknown as Record<string, unknown>).__mirrorBattle; };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const s = stateRef.current;

    /** 공격 창 종료 처리 — 반격/다음 사이클/연습 반복. */
    const endAttackWindow = () => {
      const current = flowRef.current;
      const { state: next, action } = mirrorFlowWindowEnd(current);
      s.transitionFrames = TRANSITION_FRAMES;
      commitFlow(next);
      if (action === 'rampage') {
        setMessage('거울의 4단계가 끝났다… 폭주가 시작된다!');
        return;
      }
      if (next.overlay === 'playerTurn') {
        s.counterTimer = mirrorCounterWindow(next);
        s.counterFlash = 0;
        s.floats = [];
        setMessage('반격 기회! 본체를 노려 스페이스바 또는 클릭으로 공격하세요.');
        sfx.counterReady();
        return;
      }
      setMessage(next.mode === 'endless'
        ? `사이클 ${next.cycle - 1} 종료 — 거울이 다시 겹친다.`
        : '공격이 끝났다. 다음 움직임을 준비하라.');
    };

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
      const current = flowRef.current;
      const inPlay = current.overlay === 'bossTurn' || current.overlay === 'playerTurn';
      clockRef.current.advance(inPlay && !frozen);

      // ---- 공격 창 진행 ----
      if (current.overlay === 'bossTurn' && !frozen) {
        s.clock += 1;
        // 예고 시작음 — 본체 1040Hz / 분신 780Hz(+에코). 같은 프레임에 둘이면 두 음이 함께 난다.
        while (s.warnCursor < s.warnStarts.length && s.warnStarts[s.warnCursor] <= s.clock) {
          const at = s.warnStarts[s.warnCursor];
          const starting = s.program.units.filter((u) => u.warnStart === at);
          const bodyWarn = starting.some((u) => u.entity === 'body');
          const cloneWarn = starting.some((u) => u.entity !== 'body');
          if (bodyWarn) sfx.mirrorWarnBody();
          if (cloneWarn) {
            sfx.mirrorWarnClone();
            sfx.mirrorClone();
          }
          s.warnCursor += 1;
        }
        // 발사음 — 각 활성 구간이 **시작되는 프레임**에 1회(활성 유지 전체가 아님). V1 폭발탄·파편처럼
        // 같은 시작 프레임의 활성은 한 사건으로 묶어 1회만 울린다. 본체/분신은 다른 음을 쓴다.
        for (const unit of s.program.units) {
          const key = mirrorFireEventKey(unit, s.clock);
          if (key < 0) continue;
          if (s.fired.has(key)) continue;
          s.fired.add(key);
          if (unit.entity === 'body') sfx.mirrorFire();
          else sfx.mirrorFireClone();
        }
        const hit = mirrorHitTest(s.program, s.clock, s.player.x, s.player.y);
        if (hit.damage > 0) damagePlayerRef.current(hit.damage);
        const afterHit = flowRef.current;
        if (afterHit.overlay === 'bossTurn' && s.clock >= s.program.window) endAttackWindow();
      }

      // ---- 전환 연출(프레임 기반) ----
      if (current.overlay === 'transition' && !frozen) {
        s.transitionFrames -= 1;
        if (s.transitionFrames <= 0) {
          const { state: next } = mirrorFlowTransitionEnd(flowRef.current);
          openAttackWindowRef.current(next);
        }
      }

      // ---- 반격 창 ----
      if (current.overlay === 'playerTurn' && !frozen) {
        s.counterTimer -= 1;
        if (s.counterTimer <= 0) {
          const { state: next } = mirrorFlowCounterMiss(flowRef.current);
          s.floats.push({ x: 240, y: 84, text: '타이밍 놓침', life: 45, color: '#94a3b8' });
          s.transitionFrames = TRANSITION_FRAMES;
          commitFlow(next);
          setMessage('반격 타이밍을 놓쳤다! 거울이 다시 움직인다.');
          sfx.miss();
        }
      }

      // ---- 이동·무적 ----
      {
        const liveOverlay = flowRef.current.overlay;
        const livePlaying = liveOverlay === 'bossTurn' || liveOverlay === 'playerTurn';
        if (livePlaying && !frozen) {
        const speed = liveOverlay === 'playerTurn' ? MOVE_SPEED_PLAYER : MOVE_SPEED_BOSS;
        let dx = s.joystick.x;
        let dy = s.joystick.y;
        for (const key of s.keys) {
          const v = KEYS[key];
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
        s.player.x = Math.min(ARENA.w - 14, Math.max(14, s.player.x + dx));
        s.player.y = Math.min(ARENA.h - 14, Math.max(14, s.player.y + dy));
        if (s.player.invuln > 0) s.player.invuln -= 1;
        if (s.hurtFlash > 0) s.hurtFlash -= 1;
        }
      }
      if (s.counterFlash > 0) s.counterFlash -= 1;
      stepParticles(s.particles);
      s.particles = s.particles.filter((p) => p.life > 0);
      stepFloats(s.floats);
      s.floats = s.floats.filter((f) => f.life > 0);

      // ---- 그리기 ----
      const shake = shakeOffset(fx, s.tick);
      ctx.save();
      ctx.translate(shake.x, shake.y);
      const scaleFix = ARENA.w / Math.max(1, canvas.clientWidth || ARENA.w);
      drawMirrorScene(ctx, s.program, s.clock, {
        fx: fxEnabled(),
        skipWarnings: true,
        lineScale: scaleFix,
        showHazards: true,
      });
      drawPlayer(ctx, s.player.x, s.player.y, s.player.invuln);
      // 예고는 최상위 레이어(§7-3) — 플레이어·이펙트를 덮어도 예고가 먼저 읽힌다.
      drawMirrorWarnings(ctx, s.program, s.clock, { fx: fxEnabled(), lineScale: scaleFix });
      if (flowRef.current.overlay === 'playerTurn') {
        drawCounterTiming(ctx, {
          timer: s.counterTimer,
          tick: s.tick,
          target: mirrorCounterTarget(),
          accent: ACCENT,
          window: mirrorCounterWindow(flowRef.current),
        });
      }
      if (s.counterFlash > 0 && fxEnabled()) {
        const alpha = Math.min(1, s.counterFlash / 16);
        const flash = ctx.createRadialGradient(240, 120, 10, 240, 120, 150);
        flash.addColorStop(0, `rgba(94, 234, 212, ${0.45 * alpha})`);
        flash.addColorStop(1, 'rgba(94, 234, 212, 0)');
        ctx.save();
        ctx.fillStyle = flash;
        ctx.fillRect(90, -30, 300, 300);
        ctx.restore();
      }
      drawParticles(ctx, s.particles);
      drawFloats(ctx, s.floats);
      drawFx(ctx, fx);
      ctx.restore();

      if (isEndless && flowRef.current.overlay !== 'intro' && flowRef.current.overlay !== 'defeat' && s.tick % 30 === 0) {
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
  }, [gameKey, isEndless, scheduleTimer, commitFlow]);

  const bossHpPercent = Math.max(0, 100 - (flow.hits / MIRROR_HITS_TO_WIN) * 100);
  const bestProgress = bestRecord && bestRecord.survivalMs > 0
    ? Math.max(0, Math.min(100, (survivalMs / bestRecord.survivalMs) * 100))
    : 0;
  const headerLabel = isPractice
    ? `연습 · ${practiceLabel}`
    : isEndless
      ? `사이클 ${flow.cycle} · ${flow.stage}단계`
      : isImpossible
        ? (flow.rampage === 'running' ? '최종 폭주 · 불가능' : flow.rampage === 'done' ? '마지막 반격 · 불가능' : `${flow.stage}단계 · 불가능`)
        : `${flow.stage}단계 패턴`;
  const introText = isPlaytestRampage
    ? '불가능 4단계를 통과한 것으로 처리하지 않고 최종 폭주만 바로 시작합니다. 2초 예열 뒤 22초 폭주가 이어지고, 끝나면 마지막 반격 1회가 열립니다. 기록·업적·통계에 반영되지 않습니다.'
    : isPractice
    ? practiceIntro
    : isEndless
      ? '반격 없이 이어지는 복제 공격을 버티며 생존 시간을 기록합니다. 한 사이클을 넘기면 거울이 더 겹칩니다.'
      : '분신의 공격도 아프다. 순서를 봐 — 먼저 움직인 쪽이 본체다. 반격 창에는 본체만 유효하다.';
  const nextStagePreview = Math.min(4, flow.hits + 1);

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
      className="flex min-h-[100dvh] flex-col items-center justify-center gap-1.5 bg-[#050810] px-4 py-2 text-slate-100 [@media(max-height:760px)]:h-[100dvh]"
      onPointerDownCapture={(event) => {
        sound.init();
        if ((event.target as HTMLElement).closest('button')) sfx.uiClick();
      }}
    >
      <div className="w-full max-w-[520px] flex flex-col gap-0.5">
        <div className="flex items-center justify-between gap-2">
          <button
            onClick={requestExit}
            className="inline-flex min-h-[44px] items-center whitespace-nowrap text-sm text-teal-200/80 underline underline-offset-4 hover:text-teal-100"
          >
            {exitArmed ? '기록 없이 나가기' : '타이틀로'}
          </button>
          <SoundControls compact />
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <h1 className="min-w-0 flex-1 truncate font-bold tracking-wide text-teal-200">거울의 수호자 미러</h1>
          <span className="shrink-0 whitespace-nowrap text-xs text-teal-200/60">{headerLabel}</span>
          {isPlaytestRampage && (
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
          className="flex w-full max-w-[520px] flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg border border-teal-400/30 bg-slate-950/80 px-3 py-1 text-[11px] leading-snug text-teal-100/75"
        >
          <span className="font-bold text-teal-200">{practiceLabel}</span>
          <span>{practiceTierStatus}</span>
          <span className="ml-auto shrink-0 font-bold text-amber-300">기록 미저장</span>
        </div>
      )}

      {!isPractice && !isEndless && (
        <div className="w-full max-w-[520px]">
          <div className="h-4 overflow-hidden rounded-full border border-teal-500/30 bg-slate-900">
            <div
              className="h-full bg-gradient-to-r from-teal-400 via-cyan-300 to-fuchsia-300 transition-all duration-500"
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
            className="rounded-lg shadow-[0_0_40px_rgba(94,234,212,0.18)]"
            onPointerDown={(event) => {
              event.preventDefault();
              sound.init();
              const current = flowRef.current;
              if (current.overlay === 'intro') startBattleRef.current();
              else if (current.overlay === 'playerTurn') attackBoss();
            }}
          />
          <div className="absolute bottom-2 left-2 flex gap-1">
            {Array.from({ length: MIRROR_PLAYER_MAX_HP }).map((_, i) => (
              <span key={i} className={i < flow.hp ? 'text-rose-500' : 'text-slate-600'}>
                ♥
              </span>
            ))}
          </div>
        </div>
      </div>

      {showTouchControls && (
        <div className="flex w-full max-w-[520px] shrink-0 justify-start px-2">
          <TouchJoystick onMove={(x, y) => { stateRef.current.joystick = { x, y }; }} />
        </div>
      )}

      {isEndless && (
        <div className="w-full max-w-[520px] space-y-1 rounded-lg border border-teal-400/25 bg-slate-950/80 px-3 py-1">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-black tracking-wide text-teal-200">
              CYCLE {flow.cycle}
              <span className="flex gap-0.5" aria-hidden>
                {[1, 2, 3, 4].map((n) => (
                  <span
                    key={n}
                    className={`inline-block h-1.5 w-3 rounded-sm ${n <= flow.stage ? 'bg-teal-300' : 'bg-slate-700'}`}
                  />
                ))}
              </span>
              <span className="font-semibold text-teal-100/70">{flow.stage}단계</span>
            </span>
            <span className="shrink-0 text-xs text-teal-300" title="게임 진행 프레임 기준(60fps 환산)">
              생존 {formatDuration(survivalMs)} <span className="text-teal-100/30">/</span> 최고 {bestRecord ? formatDuration(bestRecord.survivalMs) : '—'}
            </span>
          </div>
          {bestRecord && (
            <div className="flex items-center gap-2">
              <span className="shrink-0 text-[10px] text-teal-100/40">최고 대비</span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-teal-400 via-cyan-300 to-amber-200"
                  style={{ width: `${bestProgress}%` }}
                />
              </div>
            </div>
          )}
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="text-teal-100/60">도달 {formatReach('mirror', flow.cycle, flow.stage)}</span>
            <span className={surpassFlash ? 'font-bold text-amber-300' : bestRecord ? 'text-teal-100/60' : 'text-teal-100/40'}>
              {surpassFlash
                ? '최고 기록 돌파!'
                : bestRecord
                  ? `최고 ${formatReach('mirror', bestRecord.cycle, bestRecord.stage)}`
                  : '첫 기록에 도전 중'}
            </span>
          </div>
        </div>
      )}

      <div className="flex min-h-[44px] w-full max-w-[520px] items-center justify-between gap-3 rounded-lg border border-teal-500/20 bg-slate-950/80 px-3 py-1">
        <p className="min-w-0 flex-1 text-sm leading-snug text-teal-100/90 break-keep">{message}</p>
        {flow.overlay === 'bossTurn' && flow.rampage === 'running' && (
          stateRef.current.clock < MIRROR_RAMPAGE_WARMUP ? (
            <span className="shrink-0 text-xs text-amber-300" title="폭주 예열 2초 — 아직 공격이 없습니다">
              폭주 준비 {Math.max(1, Math.ceil((MIRROR_RAMPAGE_WARMUP - stateRef.current.clock) / 60))}s
            </span>
          ) : (
            <span className="shrink-0 text-xs text-rose-300" title="폭주 본편 22초 중 남은 시간">
              폭주 {Math.max(0, Math.ceil((MIRROR_RAMPAGE_WINDOW - stateRef.current.clock) / 60))}s
            </span>
          )
        )}
        {flow.overlay === 'bossTurn' && flow.rampage !== 'running' && (
          <span className="shrink-0 text-xs text-teal-300">
            회피 중... {Math.ceil(Math.max(0, stateRef.current.program.window - stateRef.current.clock) / 60)}s
          </span>
        )}
        {flow.overlay === 'playerTurn' && (
          <button
            type="button"
            onPointerDown={(event) => { event.preventDefault(); attackBoss(); }}
            className="inline-flex min-h-[44px] shrink-0 items-center rounded-full bg-teal-200 px-4 text-sm font-black text-slate-950 shadow-[0_0_18px_rgba(94,234,212,0.35)] transition-transform hover:bg-white active:scale-95"
          >
            공격!
          </button>
        )}
      </div>

      {isPractice && flow.overlay !== 'intro' && (
        <div className="flex w-full max-w-[520px] flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={restartPattern}
            className="inline-flex min-h-[44px] shrink-0 items-center rounded-lg border border-teal-500/40 px-3 text-xs font-bold text-teal-200 hover:bg-teal-500/10"
          >
            패턴 다시
          </button>
          <button
            type="button"
            onClick={togglePracticePause}
            className="inline-flex min-h-[44px] shrink-0 items-center rounded-lg border border-teal-500/40 px-3 text-xs font-bold text-teal-200 hover:bg-teal-500/10"
          >
            {flow.overlay === 'paused' ? '재개' : '일시정지'}
          </button>
          <button
            type="button"
            onClick={stepFrame}
            disabled={flow.overlay !== 'paused'}
            className="inline-flex min-h-[44px] shrink-0 items-center rounded-lg border border-teal-500/40 px-3 text-xs font-bold text-teal-200 hover:bg-teal-500/10 disabled:opacity-40"
          >
            +1f
          </button>
          <span className="shrink-0 text-[11px] text-teal-100/60">
            프레임 {stateRef.current.clock}/{stateRef.current.program.window}
          </span>
          <span className="ml-auto shrink-0 text-[11px] text-amber-300">연습 · 기록 미저장</span>
        </div>
      )}

      {flow.overlay === 'intro' && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#050810]/70 backdrop-blur-sm">
          <div className="space-y-2 p-3 text-center sm:space-y-4 sm:p-6">
            <p className="text-2xl font-bold text-teal-200 sm:text-3xl">거울의 수호자</p>
            <h2 className="text-4xl font-black tracking-widest text-teal-300 sm:text-5xl">미러</h2>
            <p className="mx-auto max-w-xs text-sm leading-relaxed text-teal-100/70">{introText}</p>
            <p className="text-xs text-slate-400">
              다음: {nextStagePreview}단계 · 이번 판 {flow.hits}/{MIRROR_HITS_TO_WIN} 반격
            </p>
            <button
              onClick={() => startBattleRef.current()}
              className="rounded-full bg-teal-300 px-8 py-3 font-bold text-slate-950 transition-colors hover:bg-white"
            >
              {isPractice ? '연습 시작' : '전투 시작'}
            </button>
          </div>
        </div>
      )}

      {flow.overlay === 'paused' && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#050810]/70 backdrop-blur-sm">
          <div className="space-y-4 p-6 text-center">
            <h2 className="text-3xl font-black text-teal-200">일시정지</h2>
            <p className="mx-auto max-w-xs text-xs leading-relaxed text-teal-100/70">
              탭을 떠난 동안 게임 시간과 공격 창이 멈췄습니다. 계속하면 잠깐의 무적이 주어집니다.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <button
                onClick={resumeRun}
                className="rounded-full bg-teal-400 px-6 py-2.5 font-bold text-slate-950 transition-colors hover:bg-teal-300"
              >
                계속하기
              </button>
              {isPractice && (
                <button
                  onClick={stepFrame}
                  className="rounded-full border border-teal-400/60 bg-teal-500/10 px-5 py-2.5 font-bold text-teal-100 hover:bg-teal-500/20"
                >
                  +1f
                </button>
              )}
              <button
                onClick={onExit}
                className="rounded-full border border-teal-500/40 px-6 py-2.5 text-teal-200 transition-colors hover:bg-teal-500/10"
              >
                기록 없이 타이틀로
              </button>
            </div>
          </div>
        </div>
      )}

      {(flow.overlay === 'victory' || flow.overlay === 'defeat') && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#050810]/75 backdrop-blur-sm">
          <div className="space-y-4 p-6 text-center">
            <h2 className={`text-4xl font-black ${flow.overlay === 'victory' ? 'text-amber-300' : 'text-rose-400'}`}>
              {flow.overlay === 'victory' ? '승리!' : '패배...'}
            </h2>
            <p className="text-sm text-teal-100/80">{message}</p>
            {runOutcome && (
              <div className="space-y-1 text-sm text-teal-200">
                <p>생존 {formatDuration(runOutcome.survivalMs)} · {formatReach('mirror', runOutcome.cycle, runOutcome.stage)}</p>
                <ResultGrowth bossId="mirror" outcome={runOutcome} idleClassName="text-teal-100/70" />
                {runOutcome.readOnly && (
                  <p className="text-xs font-normal text-amber-200/70">{BEST_RECORD_READ_ONLY_MESSAGE}</p>
                )}
                {bestSaveStateLabel(runOutcome) && (
                  <p className="text-xs font-normal text-amber-200/70">{bestSaveStateLabel(runOutcome)}</p>
                )}
              </div>
            )}
            {isPractice && <p className="text-sm font-bold text-amber-300">연습 모드 · 기록 미저장</p>}
            {/* CMD-20261225-028: Web Locks 명확히 미지원 환경에서만 결과 화면에 저장 한계 안내 */}
            {!isPractice && <StorageLimitNotice className="mx-auto max-w-sm" />}
            {isPractice ? (
              <div className="flex flex-wrap justify-center gap-2 sm:gap-3">
                <button
                  onClick={restartPattern}
                  className="min-h-[44px] rounded-full bg-teal-300 px-5 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-white"
                >
                  같은 패턴 다시
                </button>
                <button
                  onClick={() => onPracticeSelect?.()}
                  className="min-h-[44px] rounded-full border border-teal-400/60 bg-teal-400/10 px-5 py-2.5 text-sm font-bold text-teal-100 transition-colors hover:bg-teal-400/20"
                >
                  패턴 선택으로
                </button>
                <button
                  onClick={onExit}
                  className="min-h-[44px] rounded-full border border-teal-500/40 px-5 py-2.5 text-sm text-teal-200 transition-colors hover:bg-teal-500/10"
                >
                  타이틀로
                </button>
              </div>
            ) : (
              <div className="flex justify-center gap-3">
                <button
                  onClick={resetGame}
                  className="rounded-full bg-teal-300 px-6 py-2.5 font-bold text-slate-950 transition-colors hover:bg-white"
                >
                  다시 도전
                </button>
                <button
                  onClick={onExit}
                  className="rounded-full border border-teal-500/40 px-6 py-2.5 text-teal-200 transition-colors hover:bg-teal-500/10"
                >
                  타이틀로
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {landscapeGate && <RotateNotice tone="violet" />}
    </div>
  );
}
