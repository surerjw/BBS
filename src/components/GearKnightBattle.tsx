import { useEffect, useRef, useState, useCallback } from 'react';
import {
  ARENA,
  hpToStage,
  type PlayerState,
  type GearOrbit,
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
  drawGearStructures,
  type GearAttackKind,
  type PracticeTier,
} from '../game/gearKnight';
import { drawGearKnightBoss } from '../game/gearKnightRender';
import { drawArena, drawPlayer, drawParticles, drawFloats } from '../game/render';
import { spawnBurst, stepParticles, stepFloats } from '../game/bullets';
import { COUNTER_WINDOW, drawCounterTiming, isPerfectTiming } from '../game/counter';
import { saveRecord } from '../lib/records';
import { useTouchControls } from '../lib/useTouchControls';
import TouchJoystick from './TouchJoystick';

type Turn = 'boss' | 'player';

const PLAYER_MAX_HP = 5;
const BOSS_MAX_HP = 16;
const BOSS_HITS_TO_WIN = 4;
const ATTACK_DURATION = 450;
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

/** 단계가 오를수록 더 많은 패턴을 무작위로 조합한다. */
function pickGearSequence(stage: number, difficulty: Difficulty): GearAttackKind[] {
  const shuffle = <T,>(items: T[]): T[] => {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  };

  if (stage === 1) return ['throw'];

  // 어려움 1~3단계에서는 회전기어를 조합에서 완전히 제외한다.
  if (difficulty === 'hard' && stage <= 3) {
    if (stage === 1) return ['throw'];
    if (stage === 2) return shuffle(['throw', 'slash', 'chain'] as GearAttackKind[]).slice(0, 2);
    return shuffle(['throw', 'slash', 'chain'] as GearAttackKind[]);
  }

  // 다른 난이도의 1단계는 기어 던지기로 시작한다.
  if (stage === 1) return ['throw'];

  // 2단계는 회전기어 없이 두 패턴을 조합한다.
  if (stage === 2) return shuffle(['throw', 'slash', 'chain'] as GearAttackKind[]).slice(0, 2);

  // 어려움 4단계는 회전기어 + 나머지 패턴 중 하나만 조합한다.
  if (stage === 4 && difficulty === 'hard') {
    return shuffle([
      ...shuffle(['throw', 'slash', 'chain'] as GearAttackKind[]).slice(0, 1),
      'rotor',
    ]);
  }

  // 보통/쉬움의 후반 단계는 기존 세 패턴 무작위 조합을 유지한다.
  return shuffle(['throw', 'rotor', 'slash', 'chain'] as GearAttackKind[]).slice(0, 3);
}

export default function GearKnightBattle({ onExit, difficulty = 'normal', practicePattern, practiceTier = 'basic' }: { onExit: () => void; difficulty?: Difficulty; practicePattern?: GearAttackKind; practiceTier?: PracticeTier }) {
  const isPractice = practicePattern !== undefined;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [gameKey, setGameKey] = useState(0);
  const [overlay, setOverlay] = useState<'intro' | 'bossTurn' | 'playerTurn' | 'transition' | 'victory' | 'defeat'>('intro');
  const [playerHp, setPlayerHp] = useState(PLAYER_MAX_HP);
  const [bossHits, setBossHits] = useState(0);
  const [turn, setTurn] = useState<Turn>('boss');
  const [message, setMessage] = useState('기계 탑의 수호자 기어 나이트가 나타났다!');
  const savedRef = useRef(false);
  const startedAtRef = useRef(Date.now());
  const showTouchControls = useTouchControls();

  const stateRef = useRef<{
    player: PlayerState;
    boss: { x: number; y: number; hp: number; attackTimer: number | undefined; patternTick: number };
    gears: GearOrbit[];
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
    gk: ReturnType<typeof createGearKnightState>;
    throwCooldown: number;
    throwWavesRemaining: number;
    currentKind: GearAttackKind;
    attackSequence: GearAttackKind[];
    attackIndex: number;
    segmentTick: number;
    enhancedThrow: boolean;
    enhancedSlash: boolean;
    enhancedSlashSecondWaveStarted: boolean;
    enhancedSlashSecondOrientation: 'h' | 'v';
  }>({
    player: { x: ARENA.w / 2, y: ARENA.h - 70, hp: PLAYER_MAX_HP, invuln: 0 },
    boss: { x: ARENA.w / 2, y: 110, hp: BOSS_MAX_HP, attackTimer: undefined as number | undefined, patternTick: 0 },
    gears: [],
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
    gk: createGearKnightState(),
    throwCooldown: 0,
    throwWavesRemaining: 0,
    currentKind: 'throw',
    attackSequence: ['throw'],
    attackIndex: 0,
    segmentTick: 0,
    enhancedThrow: false,
    enhancedSlash: false,
    enhancedSlashSecondWaveStarted: false,
    enhancedSlashSecondOrientation: 'h',
  });

  useEffect(() => {
    stateRef.current.overlay = overlay;
  }, [overlay]);

  const beginPlayerTurn = useCallback(() => {
    const s = stateRef.current;
    s.turn = 'player';
    s.overlay = 'playerTurn';
    s.gk = createGearKnightState();
    s.counterTimer = COUNTER_WINDOW;
    s.counterFlash = 0;
    setTurn('player');
    setOverlay('playerTurn');
    setMessage('공격 기회! 스페이스바 또는 클릭으로 공격하세요.');
  }, []);
  const beginPlayerTurnRef = useRef(beginPlayerTurn);
  beginPlayerTurnRef.current = beginPlayerTurn;

  const startBossTurn = useCallback((sequence: GearAttackKind[]) => {
    const s = stateRef.current;
    s.turn = 'boss';
    s.overlay = 'bossTurn';
    s.gk = createGearKnightState();
    s.attackSequence = sequence;
    s.attackIndex = 0;
    s.segmentTick = 0;
    s.currentKind = sequence[0] ?? 'throw';
    s.throwCooldown = 0;
    s.throwWavesRemaining = 0;
    s.enhancedThrow = isPractice && practicePattern === 'throw' && practiceTier === 'enhanced';
    s.enhancedSlash = isPractice && practicePattern === 'slash' && practiceTier === 'enhanced';
    s.enhancedSlashSecondWaveStarted = false;
    s.boss.attackTimer = ATTACK_DURATION;
    s.boss.patternTick = 0;
    const stage = hpToStage(Math.max(BOSS_MAX_HP - s.bossHits * 4, 1));
    // 모든 선택 패턴을 공격 시작 프레임에 함께 가동한다.
    for (const kind of sequence) {
      startGearAttack(s.gk, kind, difficulty, stage, s.player.x, kind === 'slash' && s.enhancedSlash);
      if (kind === 'slash' && s.enhancedSlash) {
        s.enhancedSlashSecondOrientation = s.gk.slashes[0]?.orientation === 'h' ? 'v' : 'h';
      }
      if (kind === 'throw') {
        spawnThrowWave(s.gk, difficulty, stage, s.boss.x, s.boss.y, s.player.x, s.player.y, s.enhancedThrow, s.enhancedThrow ? -0.22 : 0);
      }
    }
    setTurn('boss');
    setOverlay('bossTurn');
    setMessage(sequence.length > 1 ? '기어 나이트가 복합 공격을 시작한다! 모든 패턴을 동시에 피하라!' : KIND_MSG[s.currentKind]);
  }, [difficulty, isPractice, practicePattern, practiceTier]);
  const startBossTurnRef = useRef<(sequence: GearAttackKind[]) => void>(() => {});
  startBossTurnRef.current = startBossTurn;

  const dealDamageToBoss = useCallback((perfect: boolean) => {
    const s = stateRef.current;
    s.bossHits += 1;
    s.boss.hp = Math.max(0, BOSS_MAX_HP - s.bossHits * 4);
    s.hurtFlash = perfect ? 34 : 24;
    if (perfect) {
      s.counterFlash = 16;
      spawnBurst(s.boss.x, s.boss.y - 12, '#a5f3fc', 46, s.particles);
      s.floats.push({ x: s.boss.x, y: s.boss.y - 88, text: '완벽한 반격!', life: 60, color: '#a5f3fc' });
    } else {
      spawnBurst(s.boss.x, s.boss.y - 12, '#fbbf24', 30, s.particles);
    }
    s.floats.push({ x: s.boss.x, y: s.boss.y - 60, text: '강타!', life: 50, color: '#fbbf24' });
    setBossHits(s.bossHits);
    if (s.bossHits >= BOSS_HITS_TO_WIN) {
      s.boss.hp = 0;
      s.overlay = 'victory';
      setOverlay('victory');
      setMessage('기계 탑의 수호자 기어 나이트를 쓰러뜨렸다!');
      if (!isPractice && !savedRef.current) {
        savedRef.current = true;
        saveRecord({ result: 'victory', boss_id: 'gearknight', maze_seconds: Math.round((Date.now() - startedAtRef.current) / 1000), hp_left: s.playerHp }).catch(() => {});
      }
    } else {
      const nextStage = hpToStage(BOSS_MAX_HP - s.bossHits * 4);
      // 단계 전환 대기 중에는 보스 공격 루프와 기존 패턴 갱신을 완전히 멈춘다.
      s.overlay = 'transition';
      s.turn = 'boss';
      s.boss.attackTimer = undefined;
      s.gk = createGearKnightState();
      s.throwCooldown = 0;
      s.throwWavesRemaining = 0;
      setOverlay('transition');
      setTurn('boss');
      setMessage(`${perfect ? '완벽한 반격!' : '유효타!'} 기어 나이트의 장갑이 벗겨졌다. (${s.bossHits}/${BOSS_HITS_TO_WIN})`);
      window.setTimeout(() => {
        if (stateRef.current.overlay !== 'transition') return;
        startBossTurnRef.current(pickGearSequence(nextStage, difficulty));
      }, 900);
    }
  }, [difficulty]);

  const damagePlayer = useCallback((amount: number) => {
    const s = stateRef.current;
    // 패배가 확정된 뒤의 같은 프레임/후속 충돌에서 추가 피해가 처리되지 않게 한다.
    if (s.player.hp <= 0 || s.overlay === 'defeat' || s.player.invuln > 0) return;
    s.player.hp = Math.max(0, s.player.hp - amount);
    s.playerHp = s.player.hp;
    s.player.invuln = 90;
    setPlayerHp(s.player.hp);
    spawnBurst(s.player.x, s.player.y, '#f43f5e', 16, s.particles);
    s.floats.push({ x: s.player.x, y: s.player.y - 20, text: amount > 1 ? '큰 피해!' : '피해!', life: 40, color: '#f43f5e' });
    if (s.player.hp <= 0) {
      s.overlay = 'defeat';
      s.boss.attackTimer = undefined;
      setOverlay('defeat');
      setMessage('기어의 톱니 사이에 갇혔다... 다시 도전하자.');
      if (!isPractice && !savedRef.current) {
        savedRef.current = true;
        saveRecord({ result: 'defeat', boss_id: 'gearknight', maze_seconds: Math.round((Date.now() - startedAtRef.current) / 1000), hp_left: 0 }).catch(() => {});
      }
    }
  }, []);
  const damagePlayerRef = useRef(damagePlayer);
  damagePlayerRef.current = damagePlayer;

  const attackBoss = useCallback(() => {
    const s = stateRef.current;
    if (s.overlay !== 'playerTurn' || s.turn !== 'player') return;
    dealDamageToBoss(isPerfectTiming(s.counterTimer));
    if (s.bossHits >= BOSS_HITS_TO_WIN) return;
    // 반격 직후에는 다음 패턴이 시작될 때까지 transition 상태를 유지한다.
    s.overlay = 'transition';
    s.turn = 'boss';
    setOverlay('transition');
    setTurn('boss');
  }, [dealDamageToBoss]);

  // 반격 제한 시간을 넘기면 공격 기회를 놓치고 보스가 다시 공격해 온다.
  const missCounter = useCallback(() => {
    const s = stateRef.current;
    if (s.overlay !== 'playerTurn' || s.turn !== 'player') return;
    const stage = hpToStage(Math.max(BOSS_MAX_HP - s.bossHits * 4, 1));
    s.floats.push({ x: s.boss.x, y: s.boss.y - 60, text: '타이밍 놓침', life: 45, color: '#94a3b8' });
    startBossTurn(pickGearSequence(stage, difficulty));
    setMessage('반격 타이밍을 놓쳤다! 기어 나이트가 다시 움직인다.');
  }, [difficulty, startBossTurn]);
  const missCounterRef = useRef(missCounter);
  missCounterRef.current = missCounter;

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (KEYS[e.code]) {
        stateRef.current.keys.add(e.code);
        e.preventDefault();
      }
      if (e.code === 'Space') {
        e.preventDefault();
        const s = stateRef.current;
        if (s.overlay === 'intro') {
          startedAtRef.current = Date.now();
          startBossTurnRef.current([practicePattern ?? 'throw']);
        } else if (s.overlay === 'playerTurn') {
          attackBoss();
        }
      }
      if (e.code === 'Enter' && (stateRef.current.overlay === 'victory' || stateRef.current.overlay === 'defeat')) {
        resetGameRef.current();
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

  const resetGame = () => {
    savedRef.current = false;
    setPlayerHp(PLAYER_MAX_HP);
    setBossHits(0);
    setTurn('boss');
    setOverlay('intro');
    setMessage('기계 탑의 수호자 기어 나이트가 나타났다!');
    startedAtRef.current = Date.now();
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
    stateRef.current.throwCooldown = 0;
    stateRef.current.throwWavesRemaining = 0;
    stateRef.current.enhancedThrow = false;
    stateRef.current.enhancedSlash = false;
    stateRef.current.enhancedSlashSecondWaveStarted = false;
    stateRef.current.hurtFlash = 0;
    stateRef.current.counterTimer = 0;
    stateRef.current.counterFlash = 0;
    stateRef.current.tick = 0;
    setGameKey((k) => k + 1);
  };
  resetGameRef.current = resetGame;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const s = stateRef.current;

    const loop = () => {
      s.tick += 1;
      const stage = hpToStage(Math.max(BOSS_MAX_HP - s.bossHits * 4, 1));
      const inPlay = s.overlay === 'bossTurn' || s.overlay === 'playerTurn';

      if (s.overlay === 'bossTurn') {
        // 선택된 패턴은 전투 시작부터 동시에 유지한다.
        // 각 패턴이 화면에서 사라지면 일정 간격으로 다시 시작해 공격 흐름을 끊지 않는다.
        if (s.attackSequence.includes('throw')) {
          if (s.enhancedThrow) {
            // 강화형: 0.8초 간격으로 교차 방향의 두 번째 투척을 보내고, 3초 주기로 반복한다.
            if (s.segmentTick > 0 && (s.segmentTick - 48) % 180 === 0) {
              spawnThrowWave(s.gk, difficulty, stage, s.boss.x, s.boss.y, s.player.x, s.player.y, true, 0.22);
            } else if (s.segmentTick > 0 && s.segmentTick % 180 === 0) {
              spawnThrowWave(s.gk, difficulty, stage, s.boss.x, s.boss.y, s.player.x, s.player.y, true, -0.22);
            }
          } else if (s.segmentTick > 0 && s.segmentTick % 100 === 0) {
            spawnThrowWave(s.gk, difficulty, stage, s.boss.x, s.boss.y, s.player.x, s.player.y);
          }
        }
        if (s.segmentTick > 0 && s.segmentTick % 150 === 0) {
          for (const kind of s.attackSequence) {
            if (kind === 'throw') continue;
            const stillActive =
              kind === 'rotor' ? s.gk.rotors.length > 0 :
              kind === 'slash' ? s.gk.slashes.length > 0 :
              s.gk.chainGears.some((gear) => gear.active);
            if (!stillActive) {
              startGearAttack(s.gk, kind, difficulty, stage, s.player.x, kind === 'slash' && s.enhancedSlash);
              if (kind === 'slash' && s.enhancedSlash) {
                s.enhancedSlashSecondWaveStarted = false;
                s.enhancedSlashSecondOrientation = s.gk.slashes[0]?.orientation === 'h' ? 'v' : 'h';
              }
            }
          }
        }

        // 강화 검격은 첫 3연격과 두 번째 3연격 사이에 더 긴 회피 시간을 둔다.
        if (s.enhancedSlash && !s.enhancedSlashSecondWaveStarted && s.segmentTick >= 138) {
          startGearAttack(s.gk, 'slash', difficulty, stage, s.player.x, true, s.enhancedSlashSecondOrientation);
          s.enhancedSlashSecondWaveStarted = true;
        }

        stepGearKnight(s.gk, difficulty);
        const dmg = gearKnightHitTest(s.gk, s.player.x, s.player.y, 7);
        if (dmg > 0) damagePlayerRef.current(dmg);

        if (s.boss.attackTimer === undefined) s.boss.attackTimer = ATTACK_DURATION;
        s.boss.attackTimer -= 1;
        s.boss.patternTick += 1;
        s.segmentTick += 1;

        // The whole attack window has a fixed duration; all patterns run together.
        if (s.boss.attackTimer <= 0 && s.player.hp > 0) {
          s.boss.attackTimer = undefined;
          if (isPractice && practicePattern) {
            startBossTurnRef.current([practicePattern]);
          } else {
            beginPlayerTurnRef.current();
          }
        }
      }

      if (inPlay) {
        if (s.overlay === 'playerTurn') {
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

      if (s.counterFlash > 0) s.counterFlash -= 1;
      stepParticles(s.particles);
      s.particles = s.particles.filter((p) => p.life > 0);
      stepFloats(s.floats);
      s.floats = s.floats.filter((f) => f.life > 0);

      // ---- draw ----
      drawArena(ctx, s.tick);
      drawGearKnightBoss(ctx, s.boss.x, s.boss.y, s.tick, s.hurtFlash);
      drawGearStructures(ctx, s.gk);
      drawPlayer(ctx, s.player.x, s.player.y, s.player.invuln);
      if (s.overlay === 'playerTurn' && s.turn === 'player') {
        drawCounterTiming(ctx, {
          timer: s.counterTimer,
          tick: s.tick,
          target: { x: s.boss.x, y: s.boss.y, radius: 64 },
          accent: { line: 'rgba(148, 163, 184, 0.95)', perfect: '#67e8f9', label: '#a5f3fc' },
        });
      }
      if (s.counterFlash > 0) {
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

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [gameKey, difficulty, isPractice, practicePattern]);

  const bossHpPercent = Math.max(0, 100 - (bossHits / BOSS_HITS_TO_WIN) * 100);
  const stage = hpToStage(Math.max(BOSS_MAX_HP - bossHits * 4, 1));

  return (
    <div className="min-h-screen bg-slate-950 text-amber-50 flex flex-col items-center justify-center p-4 gap-3">
      <div className="w-full max-w-[520px] flex items-center justify-between">
        <button
          onClick={onExit}
          className="text-amber-200/80 hover:text-amber-100 text-sm underline underline-offset-4"
        >
          타이틀로
        </button>
        <h1 className="font-bold tracking-wide text-amber-200">기계 탑의 수호자 기어 나이트</h1>
        <span className="text-xs text-amber-200/60">{isPractice ? '연습모드' : `${stage}단계 패턴`}</span>
      </div>

      {!isPractice && <div className="w-full max-w-[520px]">
        <div className="h-4 bg-slate-800 rounded-full overflow-hidden border border-amber-500/30">
          <div
            className="h-full bg-gradient-to-r from-slate-400 via-slate-200 to-amber-300 transition-all duration-500"
            style={{ width: `${bossHpPercent}%` }}
          />
        </div>
      </div>}

      <div className="relative">
        <canvas
          ref={canvasRef}
          width={ARENA.w}
          height={ARENA.h}
          className="rounded-lg shadow-[0_0_40px_rgba(148,163,184,0.2)] max-w-full"
          onPointerDown={(event) => {
            event.preventDefault();
            const s = stateRef.current;
            if (s.overlay === 'intro') {
              startedAtRef.current = Date.now();
              startBossTurnRef.current([practicePattern ?? 'throw']);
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

      {showTouchControls && (
        <div className="w-full max-w-[520px] flex justify-start px-2">
          <TouchJoystick onMove={(x, y) => { stateRef.current.joystick = { x, y }; }} />
        </div>
      )}

      <div className="w-full max-w-[520px] min-h-[48px] flex items-center justify-between gap-3 bg-slate-900/80 border border-amber-500/20 rounded-lg px-4 py-2">
        <p className="text-sm text-amber-100/90 break-keep leading-snug">{message}</p>
        {turn === 'boss' && overlay === 'bossTurn' && (
          <span className="text-xs shrink-0 text-cyan-300">회피 중... {Math.ceil(Math.max(0, stateRef.current.boss.attackTimer ?? 0) / 60)}s</span>
        )}
        {overlay === 'playerTurn' && (
          <button
            type="button"
            onPointerDown={(event) => { event.preventDefault(); attackBoss(); }}
            className="shrink-0 rounded-full bg-slate-200 px-4 py-1.5 text-sm font-black text-slate-950 shadow-[0_0_18px_rgba(148,163,184,0.35)] transition-transform hover:bg-white active:scale-95"
          >
            공격!
          </button>
        )}
      </div>

      {overlay === 'intro' && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm">
          <div className="text-center space-y-4 p-6">
            <p className="text-3xl font-bold text-slate-200">기계 탑의 수호자</p>
            <h2 className="text-5xl font-black text-slate-300 tracking-widest">기어 나이트</h2>
            <p className="text-sm text-amber-100/70 max-w-xs mx-auto leading-relaxed">
              {isPractice ? `연습모드 · ${practicePattern === 'throw' ? '기어 던지기' : practicePattern === 'slash' ? '검격' : practicePattern === 'rotor' ? '회전기어' : '기어 톱니'} ${practiceTier === 'enhanced' ? '강화형' : '기본형'}만 반복합니다.` : '방향키로 하트를 움직여 기어 공격을 피하세요. 반격 기회에 금빛 구간을 노려 기어 나이트를 4번 맞히면 승리!'}
            </p>
            <button
              onClick={() => {
                startedAtRef.current = Date.now();
                startBossTurnRef.current([practicePattern ?? 'throw']);
              }}
              className="px-8 py-3 rounded-full bg-slate-300 text-slate-950 font-bold hover:bg-white transition-colors"
            >
              {isPractice ? '연습 시작' : '전투 시작'}
            </button>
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
          </div>
        </div>
      )}
    </div>
  );
}
