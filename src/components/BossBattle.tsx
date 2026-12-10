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
  drawArena,
  drawPlayer,
  drawBoss,
  drawBullets,
  drawBlades,
  drawParticles,
  drawFloats,
} from '../game/render';
import { COUNTER_WINDOW, drawCounterTiming, isPerfectTiming } from '../game/counter';
import { saveRecord } from '../lib/records';
import { useTouchControls } from '../lib/useTouchControls';
import { sfx, sound } from '../game/sound';
import TouchJoystick from './TouchJoystick';
import SoundControls from './SoundControls';

type Turn = 'boss' | 'player';

const PLAYER_MAX_HP = 5;
const BOSS_MAX_HP = 16; // four boss attack stages before victory
const BOSS_HITS_TO_WIN = 4;
const ATTACK_DURATION = 450; // 7.5 seconds for regular difficulties
const IMPOSSIBLE_ATTACK_DURATION = 540; // 9 seconds per regular impossible stage
const INFINITE_REVERSAL_DURATION = 180;
const RAMPAGE_WARNING_DURATION = 120; // 2 seconds to telegraph the final phase
const RAMPAGE_DURATION = 22 * 60; // 22 seconds of escalating attack patterns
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

export default function BossBattle({ onExit, difficulty = 'normal', practicePattern, practiceTier = 'basic' }: { onExit: () => void; difficulty?: Difficulty | 'infinite'; practicePattern?: AttackKind; practiceTier?: 'basic' | 'enhanced' }) {
  const isPractice = practicePattern !== undefined;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [gameKey, setGameKey] = useState(0);
  const [overlay, setOverlay] = useState<'intro' | 'bossTurn' | 'playerTurn' | 'victory' | 'defeat'>('intro');
  const [playerHp, setPlayerHp] = useState(PLAYER_MAX_HP);
  const [survivalSeconds, setSurvivalSeconds] = useState(0);
  const [bossHits, setBossHits] = useState(0);
  const [turn, setTurn] = useState<Turn>('boss');
  const [message, setMessage] = useState('시계탑의 관리자 크로노가 나타났다!');
  const savedRef = useRef(false);
  const startedAtRef = useRef(Date.now());
  const announcedStageRef = useRef(1);
  const showTouchControls = useTouchControls();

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
    counterFlash: number;
    lastAttackTick: number;
    rampageActive: boolean;
    rampageStarted: boolean;
    attackDuration: number;
    infiniteLoop: number;
    timeReverseTimer: number;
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
    counterFlash: 0,
    lastAttackTick: 0,
    rampageActive: false,
    rampageStarted: false,
    attackDuration: ATTACK_DURATION,
    infiniteLoop: 0,
    timeReverseTimer: 0,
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

  const beginPlayerTurn = useCallback(() => {
    const s = stateRef.current;
    s.turn = 'player';
    s.bullets = [];
    s.boss.blades = [];
    s.counterTimer = COUNTER_WINDOW;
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
    sfx.chronoRampage();
  }, []);
  const startRampageRef = useRef(startRampage);
  startRampageRef.current = startRampage;

  const startBossTurn = useCallback((kind: AttackKind) => {
    const s = stateRef.current;
    s.turn = 'boss';
    s.boss.attackKind = kind;
    const stage = hpToStage(Math.max(BOSS_MAX_HP - s.bossHits * 4, 1));
    const attackDuration = difficulty === 'infinite'
      ? (stage === 4 ? Math.min(20 + 2 * s.infiniteLoop, 28) * 60 : (10 + stage * 2) * 60)
      : difficulty === 'impossible' ? IMPOSSIBLE_ATTACK_DURATION : ATTACK_DURATION;
    s.boss.attackDuration = attackDuration;
    s.boss.attackTimer = attackDuration;
    s.timeReverseTimer = 0;
    s.boss.patternTick = 0;
    s.boss.attackedThisTurn = false;
    s.rampageActive = false;
    s.lastAttackTick = s.tick;
    setTurn('boss');
    setOverlay('bossTurn');
    // 단계가 바뀔 때만 페이즈 전환음을 낸다.
    if (stage !== announcedStageRef.current) {
      announcedStageRef.current = stage;
      if (s.bossHits > 0) sfx.chronoPhase();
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
    if (difficulty === 'impossible' && kind === 'mixed') {
      const stage = hpToStage(Math.max(BOSS_MAX_HP - s.bossHits * 4, 1));
      const impossibleLines = [
        '첫 번째 시간의 고리다. 내 공격을 읽어라.',
        '두 번째 고리다. 되돌아오는 흐름까지 피할 수 있겠는가?',
        '세 번째 고리다. 기어가 맞물리며 공격이 겹친다!',
        '마지막 고리다. 이 시련을 넘어서 보아라!',
      ];
      setMessage(impossibleLines[stage - 1]);
    } else {
      setMessage(msg[kind]);
    }
  }, [difficulty]);
  const startBossTurnRef = useRef(startBossTurn);
  startBossTurnRef.current = startBossTurn;

  const dealDamageToBoss = useCallback((perfect: boolean) => {
    const s = stateRef.current;
    s.bossHits += 1;
    s.boss.hp = Math.max(0, BOSS_MAX_HP - s.bossHits * 4);
    s.hurtFlash = perfect ? 34 : 24;
    if (perfect) {
      s.counterFlash = 16;
      spawnBurst(s.boss.x, s.boss.y - 12, '#fde68a', 46, s.particles);
      s.floats.push({ x: s.boss.x, y: s.boss.y - 88, text: '완벽한 반격!', life: 60, color: '#fde68a' });
    } else {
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
      if (!isPractice && !savedRef.current) {
        savedRef.current = true;
        saveRecord({ result: 'victory', boss_id: 'chrono', maze_seconds: Math.round((Date.now() - startedAtRef.current) / 1000), hp_left: s.playerHp }).catch(() => {});
      }
    } else {
      const nextStage = hpToStage(BOSS_MAX_HP - s.bossHits * 4);
      setMessage(`${perfect ? '완벽한 반격!' : '유효타!'} 크로노에게 피해를 입혔다. (${s.bossHits}/${BOSS_HITS_TO_WIN})`);
      // brief pause then begin the next of four attack stages
      window.setTimeout(() => startBossTurn(pickAttack(s.boss.attackKind, nextStage, difficulty === 'infinite' ? 'hard' : difficulty)), 900);
    }
  }, [difficulty, pickAttack, startBossTurn]);

  const damagePlayer = useCallback((amount: number) => {
    const s = stateRef.current;
    if (s.player.invuln > 0) return;
    s.player.hp -= amount;
    s.player.invuln = 90;
    setPlayerHp(s.player.hp);
    spawnBurst(s.player.x, s.player.y, '#f43f5e', 16, s.particles);
    s.floats.push({ x: s.player.x, y: s.player.y - 20, text: amount > 1 ? '큰 피해!' : '피해!', life: 40, color: '#f43f5e' });
    sfx.playerHit();
    if (s.player.hp <= 0) {
      s.player.hp = 0;
      s.boss.phase = 'defeat';
      setOverlay('defeat');
      setMessage('크로노의 시간 속에 갇혔다... 다시 도전하자.');
      sfx.defeat();
      if (!isPractice && !savedRef.current) {
        savedRef.current = true;
        saveRecord({ result: 'defeat', boss_id: 'chrono', maze_seconds: Math.round((Date.now() - startedAtRef.current) / 1000), hp_left: 0 }).catch(() => {});
      }
    }
  }, []);

  const attackBoss = useCallback(() => {
    const s = stateRef.current;
    if (s.overlay !== 'playerTurn' || s.turn !== 'player') return;
    dealDamageToBoss(isPerfectTiming(s.counterTimer));
    if (s.bossHits >= BOSS_HITS_TO_WIN) return;
    s.boss.attackTimer = ATTACK_DURATION;
    setOverlay('bossTurn');
    setTurn('boss');
  }, [dealDamageToBoss]);

  // 반격 제한 시간을 넘기면 공격 기회를 놓치고 보스가 다시 공격해 온다.
  const missCounter = useCallback(() => {
    const s = stateRef.current;
    if (s.overlay !== 'playerTurn' || s.turn !== 'player') return;
    const stage = hpToStage(Math.max(BOSS_MAX_HP - s.bossHits * 4, 1));
    s.overlay = 'bossTurn';
    s.floats.push({ x: s.boss.x, y: s.boss.y - 60, text: '타이밍 놓침', life: 45, color: '#94a3b8' });
    startBossTurn(pickAttack(s.boss.attackKind, stage, difficulty === 'infinite' ? 'hard' : difficulty));
    setMessage('반격 타이밍을 놓쳤다! 크로노가 다시 공격해 온다.');
    sfx.miss();
  }, [difficulty, pickAttack, startBossTurn]);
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
        e.preventDefault();
        const s = stateRef.current;
        if (s.overlay === 'intro') {
          startedAtRef.current = Date.now();
          setSurvivalSeconds(0);
          sound.init();
          sfx.battleStart();
          startBossTurnRef.current(practicePattern ?? (difficulty === 'impossible' || difficulty === 'infinite' ? 'mixed' : 'hands'));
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
    setMessage('시계탑의 관리자 크로노가 나타났다!');
    startedAtRef.current = Date.now();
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
    stateRef.current.infiniteLoop = 0;
    stateRef.current.timeReverseTimer = 0;
    stateRef.current.counterTimer = 0;
    stateRef.current.counterFlash = 0;
    setSurvivalSeconds(0);
    stateRef.current.tick = 0;
    setGameKey((k) => k + 1);
  };
  resetGameRef.current = resetGame;

  // main loop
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
      const attackPatternStage = difficulty === 'infinite' ? Math.min(stage, 3) : stage;

      // gears orbit
      for (const g of s.gears) g.angle += g.speed;

      const inPlay = s.overlay === 'bossTurn' || s.overlay === 'playerTurn';

      if (s.overlay === 'bossTurn') {
        if (s.timeReverseTimer > 0) {
          s.timeReverseTimer -= 1;
          s.boss.attackTimer = s.timeReverseTimer;
          if (s.timeReverseTimer === 0) startBossTurnRef.current('mixed');
        } else {
        s.boss.attackTimer -= 1;
        s.boss.patternTick += 1;

        // Rampage is a separate phase, triggered only after regular stage 4 ends.
        const isRampage = difficulty === 'impossible' && s.rampageActive;
        const rampageElapsed = s.boss.patternTick - RAMPAGE_WARNING_DURATION;
        if (isRampage && rampageElapsed === 18 * 60) {
          setMessage('시간 붕괴! 모든 패턴이 동시에 몰아친다!');
        }
        const interval = isRampage
          ? (rampageElapsed >= 1020 ? 110 : 105)
          : Math.round(Math.max(96 - attackPatternStage * 8, 64) * (difficulty === 'impossible' ? IMPOSSIBLE_ATTACK_DURATION / ATTACK_DURATION : difficulty === 'infinite' ? (s.boss.attackDuration ?? ATTACK_DURATION) / ATTACK_DURATION : 1));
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
            difficulty === 'infinite' ? 'impossible' : difficulty,
          );
          s.bullets.push(...bullets);
          s.boss.blades.push(...blades);
          // 탄환 하나하나가 아니라 공격 웨이브 단위로 소리를 낸다.
          if (isRampage) sfx.chronoRadial();
          else if (s.boss.attackKind === 'hands') sfx.chronoHand(s.boss.patternTick % 4);
          else if (s.boss.attackKind === 'radial') sfx.chronoRadial();
          else if (s.boss.attackKind === 'hourglass') {
            if (progress < 0.5) sfx.chronoHourglass();
            else sfx.hourglassFlip();
          } else if (s.boss.attackKind === 'blades') sfx.chronoBladeWarn();
          else sfx.chronoRadial();
        }

        // blade strikes can hit the player
        stepBlades(s.boss.blades, (l) => {
          sfx.chronoLaser();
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
          } else if (difficulty === 'infinite' && stage === 4) {
            s.infiniteLoop += 1;
            s.timeReverseTimer = INFINITE_REVERSAL_DURATION;
            s.boss.attackTimer = INFINITE_REVERSAL_DURATION;
            s.boss.patternTick = 0;
            s.bullets = [];
            s.boss.blades = [];
            sfx.timeReverse();
            setMessage('시간이 역행한다… 시곗바늘이 되돌아간다!');
          } else if (difficulty === 'impossible' && stage === 4 && !s.rampageStarted) {
            // Finish the ordinary fourth pattern first; then start the separate final phase.
            startRampageRef.current();
          } else {
            s.rampageActive = false;
            beginPlayerTurnRef.current();
          }
        }
        }
      }

      if (inPlay && s.timeReverseTimer <= 0) {
        if (s.overlay === 'playerTurn') {
          s.counterTimer -= 1;
          if (s.counterTimer <= 0) missCounterRef.current();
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
      stepParticles(s.particles);
      s.particles = s.particles.filter((p) => p.life > 0);
      stepFloats(s.floats);
      s.floats = s.floats.filter((f) => f.life > 0);

      // ---- draw ----
      drawArena(ctx, s.tick);
      drawBoss(ctx, s.boss.x, s.boss.y, s.boss.hp, s.tick, s.gears, s.hurtFlash);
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
      drawParticles(ctx, s.particles);
      drawFloats(ctx, s.floats);
      if (s.timeReverseTimer > 0) {
        const cx = ARENA.w / 2, cy = ARENA.h / 2;
        ctx.save();
        ctx.fillStyle = 'rgba(8, 12, 28, 0.78)'; ctx.fillRect(0, 0, ARENA.w, ARENA.h);
        ctx.strokeStyle = 'rgba(103, 232, 249, 0.8)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(cx, cy, 94, 0, Math.PI * 2); ctx.stroke();
        const angle = -Math.PI / 2 - (1 - s.timeReverseTimer / INFINITE_REVERSAL_DURATION) * Math.PI * 2;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(angle) * 82, cy + Math.sin(angle) * 82); ctx.stroke();
        ctx.fillStyle = '#a5f3fc'; ctx.font = 'bold 24px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('TIME REWIND', cx, cy + 132); ctx.restore();
      }
      if (difficulty === 'infinite' && s.overlay !== 'intro' && s.overlay !== 'defeat' && s.tick % 30 === 0) {
        setSurvivalSeconds(Math.floor((Date.now() - startedAtRef.current) / 1000));
      }

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [gameKey, isPractice, practicePattern]);

  const bossHpPercent = Math.max(0, 100 - (bossHits / BOSS_HITS_TO_WIN) * 100);
  const stage = hpToStage(Math.max(BOSS_MAX_HP - bossHits * 4, 1));
  const infiniteStageLabel = difficulty === 'infinite' && stage === 4
    ? `4단계 · 반복 ${stateRef.current.infiniteLoop + 1}`
    : `${stage}단계 패턴`;

  return (
    <div
      className="min-h-screen bg-slate-950 text-amber-50 flex flex-col items-center justify-center p-4 gap-3"
      onPointerDownCapture={(event) => {
        if ((event.target as HTMLElement).closest('button')) sfx.uiClick();
      }}
    >
      <div className="w-full max-w-[520px] flex items-center justify-between">
        <button
          onClick={onExit}
          className="text-amber-200/80 hover:text-amber-100 text-sm underline underline-offset-4"
        >
          타이틀로
        </button>
        <h1 className="font-bold tracking-wide text-amber-200">시계탑의 관리자 크로노</h1>
        <div className="flex items-center gap-2">
          <SoundControls compact />
          <span className="text-xs text-amber-200/60">{isPractice ? '연습모드' : infiniteStageLabel}</span>
        </div>
      </div>

      {difficulty !== 'infinite' && !isPractice && (
        <div className="w-full max-w-[520px]">
          <div className="h-4 bg-slate-800 rounded-full overflow-hidden border border-amber-500/30">
            <div
              className="h-full bg-gradient-to-r from-amber-600 via-amber-400 to-amber-200 transition-all duration-500"
              style={{ width: `${bossHpPercent}%` }}
            />
          </div>
        </div>
      )}

      <div className="relative">
        <canvas
          ref={canvasRef}
          width={ARENA.w}
          height={ARENA.h}
          className="rounded-lg shadow-[0_0_40px_rgba(251,191,36,0.15)] max-w-full"
          onPointerDown={(event) => {
            event.preventDefault();
            const s = stateRef.current;
            if (s.overlay === 'intro') {
              startedAtRef.current = Date.now();
              setSurvivalSeconds(0);
              sound.init();
              sfx.battleStart();
              startBossTurnRef.current(practicePattern ?? (difficulty === 'impossible' || difficulty === 'infinite' ? 'mixed' : 'hands'));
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

      {showTouchControls && (
        <div className="w-full max-w-[520px] flex justify-start px-2">
          <TouchJoystick onMove={(x, y) => { stateRef.current.joystick = { x, y }; }} />
        </div>
      )}

      <div className="w-full max-w-[520px] min-h-[48px] flex items-center justify-between gap-3 bg-slate-900/80 border border-amber-500/20 rounded-lg px-4 py-2">
        <p className="text-sm text-amber-100/90 break-keep leading-snug">{message}</p>
        {difficulty === 'infinite' && overlay !== 'intro' && <span className="text-xs shrink-0 text-cyan-300">생존 {survivalSeconds}s</span>}
        {turn === 'boss' && overlay === 'bossTurn' && (
          <span className="text-xs shrink-0 text-cyan-300">{stateRef.current.timeReverseTimer > 0 ? '시간 역행 중...' : `회피 중... ${Math.ceil(stateRef.current.boss.attackTimer / 60)}s`}</span>
        )}
        {overlay === 'playerTurn' && (
          <button
            type="button"
            onPointerDown={(event) => { event.preventDefault(); attackBoss(); }}
            className="shrink-0 rounded-full bg-amber-400 px-4 py-1.5 text-sm font-black text-slate-950 shadow-[0_0_18px_rgba(251,191,36,0.35)] transition-transform hover:bg-amber-300 active:scale-95"
          >
            공격!
          </button>
        )}
      </div>

      {/* overlays */}
      {overlay === 'intro' && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm">
          <div className="text-center space-y-4 p-6">
            <p className="text-3xl font-bold text-amber-200">시계탑의 마지막 관리자</p>
            <h2 className="text-5xl font-black text-amber-400 tracking-widest">크로노</h2>
            <p className="text-sm text-amber-100/70 max-w-xs mx-auto leading-relaxed">
              {isPractice ? `연습모드 · ${practicePattern === 'hands' ? '시곗바늘' : practicePattern === 'radial' ? '방사형 탄막' : practicePattern === 'hourglass' ? '모래시계' : '검격 레이저'} ${practiceTier === 'enhanced' ? '강화형' : '기본형'}만 반복합니다.` : difficulty === 'infinite' ? '방향키로 하트를 움직여 탄막을 피하세요. 1~3단계는 공격 후 반격하고, 4단계는 시간 역행으로 반복됩니다. 생존 시간을 기록하세요.' : '방향키로 하트를 움직여 탄막을 피하세요. 반격 기회에 금빛 구간을 노려 크로노를 4번 맞히면 승리!'}
            </p>
            <button
              onClick={() => {
                startedAtRef.current = Date.now();
                setSurvivalSeconds(0);
                sound.init();
                sfx.battleStart();
                startBossTurnRef.current(practicePattern ?? (difficulty === 'impossible' || difficulty === 'infinite' ? 'mixed' : 'hands'));
              }}
              className="px-8 py-3 rounded-full bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 transition-colors"
            >
              전투 시작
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
          </div>
        </div>
      )}
    </div>
  );
}
