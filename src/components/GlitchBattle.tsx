import { useCallback, useEffect, useRef, useState } from 'react';
import { ARENA } from '../game/types';
import { createGameClock } from '../lib/gameClock';
import { getGameSettings, useGameSettings } from '../lib/settings';
import { useTouchControls } from '../lib/useTouchControls';
import TouchJoystick from './TouchJoystick';
import { sfx, sound } from '../game/sound';
import { drawPlayer } from '../game/render';
import {
  GLITCH_BOSS_HP,
  GLITCH_HITS_TO_WIN,
  GLITCH_INVULN_FRAMES,
  GLITCH_PLAYER_MAX_HP,
  GLITCH_PLAYER_SPAWN,
  GLITCH_TRANSITION_FRAMES,
  glitchHitTest,
  glitchProgram,
  glitchWarningStarts,
  type GlitchProgram,
} from '../game/glitchBoss';
import { drawGlitchCard, drawGlitchScene, drawGlitchWarnings } from '../game/glitchRender';
import type { BattleLaunch } from '../game/modes';
import { submitRun } from '../lib/bestRecords';

const KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
  KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, -1], KeyS: [0, 1],
};
const MOVE_SPEED_BOSS = 2.6;
const MOVE_SPEED_PLAYER = 4.2;

type Overlay = 'intro' | 'bossTurn' | 'playerTurn' | 'transition' | 'paused' | 'victory' | 'defeat';
interface FlowState {
  overlay: Overlay;
  stage: 1 | 2 | 3 | 4;
  hp: number;
  hits: number;
  counterTimer: number;
  pausedFrom?: Overlay;
}
interface SceneState {
  player: { x: number; y: number; hp: number; invuln: number };
  program: GlitchProgram;
  clock: number;
  tick: number;
  keys: Set<string>;
  joystick: { x: number; y: number };
  hurtFlash: number;
  counterFlash: number;
  counterTimer: number;
  transitionFrames: number;
  warnStarts: number[];
  warnCursor: number;
  fired: Set<number>;
}

const STAGE_HINT: Record<1 | 2 | 3 | 4, string> = {
  1: '깨진 신호 — 끊겨 그려지는 띠. 위치는 변하지 않는다.',
  2: '규칙 카드를 읽어라. 카드가 말한 규칙이 이 창 내내 적용된다.',
  3: '타일과 늦게 생기는 탄 — 예고 도형을 보고 자리를 잡아라.',
  4: '규칙 카드가 바뀐다. 읽고, 피하고, 반격하라.',
};

export default function GlitchBattle({ onExit, launch }: { onExit: () => void; launch: BattleLaunch }) {
  const { difficulty } = launch;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [flow, setFlow] = useState<FlowState>({ overlay: 'intro', stage: 1, hp: GLITCH_PLAYER_MAX_HP, hits: 0, counterTimer: 0 });
  const flowRef = useRef<FlowState>(flow);
  const [message, setMessage] = useState('깨진 신호의 수호자, 글리치가 모습을 드러냈다!');
  const [hudTick, setHudTick] = useState(0);
  const [paused, setPaused] = useState(false);
  const savedRef = useRef(false);
  const clockRef = useRef(createGameClock());
  const { joystickMode } = useGameSettings();
  const showTouchControls = useTouchControls(joystickMode);

  const stateRef = useRef<SceneState>({
    player: { x: GLITCH_PLAYER_SPAWN.x, y: GLITCH_PLAYER_SPAWN.y, hp: GLITCH_PLAYER_MAX_HP, invuln: 0 },
    program: glitchProgram(difficulty, 1, GLITCH_PLAYER_SPAWN),
    clock: 0,
    tick: 0,
    keys: new Set(),
    joystick: { x: 0, y: 0 },
    hurtFlash: 0,
    counterFlash: 0,
    counterTimer: 0,
    transitionFrames: 0,
    warnStarts: [],
    warnCursor: 0,
    fired: new Set(),
  });

  const commitFlow = useCallback((next: FlowState) => {
    flowRef.current = next;
    setFlow(next);
  }, []);

  useEffect(() => { flowRef.current = flow; }, [flow]);

  useEffect(() => {
    const playing = flow.overlay === 'bossTurn' || flow.overlay === 'playerTurn' || flow.overlay === 'transition';
    if (!playing) return;
    const id = window.setInterval(() => setHudTick((t) => t + 1), 200);
    return () => window.clearInterval(id);
  }, [flow.overlay]);
  void hudTick;

  const openAttackWindow = useCallback((next: FlowState) => {
    const s = stateRef.current;
    s.program = glitchProgram(difficulty, next.stage, { x: s.player.x, y: s.player.y });
    s.clock = 0;
    s.warnStarts = glitchWarningStarts(s.program);
    s.warnCursor = 0;
    s.fired = new Set();
    commitFlow({ ...next, overlay: 'bossTurn', counterTimer: 0, pausedFrom: undefined });
    setMessage(`${next.stage}단계 — ${STAGE_HINT[next.stage]}`);
  }, [commitFlow, difficulty]);
  const openAttackWindowRef = useRef(openAttackWindow);
  openAttackWindowRef.current = openAttackWindow;

  const startBattle = useCallback(() => {
    sound.init();
    sfx.battleStart();
    clockRef.current.start();
    savedRef.current = false;
    setPaused(false);
    const s = stateRef.current;
    s.player = { x: GLITCH_PLAYER_SPAWN.x, y: GLITCH_PLAYER_SPAWN.y, hp: GLITCH_PLAYER_MAX_HP, invuln: 0 };
    s.transitionFrames = 0;
    s.hurtFlash = 0;
    s.counterFlash = 0;
    openAttackWindowRef.current({ overlay: 'bossTurn', stage: 1, hp: GLITCH_PLAYER_MAX_HP, hits: 0, counterTimer: 0 });
  }, []);
  const startBattleRef = useRef(startBattle);
  startBattleRef.current = startBattle;

  const writeRecords = useCallback((current: FlowState, outcome: 'victory' | 'defeat') => {
    if (savedRef.current) return;
    savedRef.current = true;
    // 1차 구현은 로컬 기록만 — DB 저장 없음(GLITCH_DB_ENABLED=false과 같은 정책).
    submitRun({
      bossId: 'glitch',
      mode: 'normal',
      difficulty,
      outcome,
      survivalMs: clockRef.current.elapsedMs(),
      hpLeft: current.hp,
      cycle: 1,
      stage: current.stage,
    });
  }, [difficulty]);

  const damagePlayer = useCallback((damage: number) => {
    const s = stateRef.current;
    if (s.player.invuln > 0 || damage <= 0) return;
    const current = flowRef.current;
    if (current.overlay !== 'bossTurn') return;
    const hp = Math.max(0, current.hp - damage);
    s.player.hp = hp;
    s.player.invuln = GLITCH_INVULN_FRAMES;
    s.hurtFlash = 12;
    sfx.playerHit();
    if (hp <= 0) {
      const next: FlowState = { ...current, hp: 0, overlay: 'defeat' };
      commitFlow(next);
      sfx.defeat();
      setMessage('신호가 끊겼다... 다시 도전하자.');
      writeRecords(next, 'defeat');
      return;
    }
    commitFlow({ ...current, hp });
    setMessage(`피해! 남은 하트 ${hp}/${GLITCH_PLAYER_MAX_HP}`);
  }, [commitFlow, writeRecords]);
  const damagePlayerRef = useRef(damagePlayer);
  damagePlayerRef.current = damagePlayer;

  const landCounter = useCallback((perfect: boolean) => {
    const s = stateRef.current;
    const current = flowRef.current;
    if (current.overlay !== 'playerTurn') return;
    sfx.counterHit();
    const hits = current.hits + 1;
    if (hits >= GLITCH_HITS_TO_WIN) {
      const next: FlowState = { ...current, hits, overlay: 'victory' };
      commitFlow(next);
      sfx.victory();
      setMessage('글리치의 신호를 정면으로 끊었다!');
      writeRecords(next, 'victory');
      return;
    }
    const nextStage = Math.min(4, current.stage + 1) as 1 | 2 | 3 | 4;
    s.transitionFrames = GLITCH_TRANSITION_FRAMES;
    pendingStageRef.current = nextStage;
    commitFlow({ ...current, hits, overlay: 'transition', counterTimer: 0 });
    setMessage(`${perfect ? '완벽한 반격!' : '유효타!'} 신호가 흔들린다. (${hits}/${GLITCH_HITS_TO_WIN})`);
  }, [commitFlow, writeRecords]);
  const pendingStageRef = useRef<1 | 2 | 3 | 4>(1);

  const endAttackWindow = useCallback(() => {
    const current = flowRef.current;
    const s = stateRef.current;
    const counterLen = difficulty === 'easy' ? 300 : 270;
    s.counterTimer = counterLen;
    commitFlow({ ...current, overlay: 'playerTurn', counterTimer: counterLen });
    s.counterFlash = 0;
    setMessage('반격 기회! 스페이스바·탭으로 공격하세요.');
    sfx.counterReady();
  }, [commitFlow, difficulty]);

  const resetGame = useCallback(() => {
    clockRef.current.reset();
    savedRef.current = false;
    setPaused(false);
    const s = stateRef.current;
    s.player = { x: GLITCH_PLAYER_SPAWN.x, y: GLITCH_PLAYER_SPAWN.y, hp: GLITCH_PLAYER_MAX_HP, invuln: 0 };
    s.program = glitchProgram(difficulty, 1, GLITCH_PLAYER_SPAWN);
    s.clock = 0;
    s.transitionFrames = 0;
    s.counterFlash = 0;
    s.hurtFlash = 0;
    commitFlow({ overlay: 'intro', stage: 1, hp: GLITCH_PLAYER_MAX_HP, hits: 0, counterTimer: 0 });
    setMessage('깨진 신호의 수호자, 글리치가 모습을 드러냈다!');
  }, [commitFlow, difficulty]);

  const resumeRun = useCallback(() => {
    const current = flowRef.current;
    if (current.overlay !== 'paused') return;
    clockRef.current.resume();
    stateRef.current.player.invuln = GLITCH_INVULN_FRAMES;
    commitFlow({ ...current, overlay: current.pausedFrom ?? 'bossTurn', pausedFrom: undefined });
    setPaused(false);
    setMessage('계속한다 — 재개 직후 잠깐 무적이다.');
  }, [commitFlow]);

  // 입력 — 키보드
  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (KEYS[event.code]) { stateRef.current.keys.add(event.code); event.preventDefault(); }
      if (event.code === 'Space') {
        event.preventDefault();
        const cur = flowRef.current;
        if (cur.overlay === 'intro') startBattleRef.current();
        else if (cur.overlay === 'playerTurn') {
          const s = stateRef.current;
          const perfect = s.counterTimer > 100 && s.counterTimer < 240;
          landCounterRef.current(perfect);
        } else if (cur.overlay === 'victory' || cur.overlay === 'defeat') resetRef.current();
      }
    };
    const up = (event: KeyboardEvent) => stateRef.current.keys.delete(event.code);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, []);
  // landCounter를 키보드 핸들러에서도 최신으로 부르기 위한 ref
  const landCounterRef = useRef(landCounter);
  landCounterRef.current = landCounter;
  const resetRef = useRef(resetGame);
  resetRef.current = resetGame;

  // 탭 전환 자동 일시정지
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState !== 'hidden') return;
      const cur = flowRef.current;
      if (cur.overlay !== 'bossTurn' && cur.overlay !== 'playerTurn' && cur.overlay !== 'transition') return;
      clockRef.current.pause();
      commitFlow({ ...cur, overlay: 'paused', pausedFrom: cur.overlay });
      setPaused(true);
      setMessage('일시정지 — 계속하려면 아래 버튼을 누르세요.');
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [commitFlow]);

  // QA·진단용 읽기 전용 핸들
  useEffect(() => {
    const read = () => ({
      overlay: flowRef.current.overlay,
      clock: stateRef.current.clock,
      window: stateRef.current.program.window,
      counterTimer: stateRef.current.counterTimer,
      hp: flowRef.current.hp,
      hits: flowRef.current.hits,
      stage: flowRef.current.stage,
      cycle: 1,
      card: stateRef.current.program.card?.rule ?? null,
    });
    (window as unknown as Record<string, unknown>).__glitchBattle = { read };
    return () => { delete (window as unknown as Record<string, unknown>).__glitchBattle; };
  }, []);

  // 메인 루프
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    const s = stateRef.current;
    const loop = () => {
      s.tick += 1;
      const current = flowRef.current;
      const live = current.overlay === 'bossTurn' || current.overlay === 'playerTurn';
      const pausedNow = current.overlay === 'paused';
      clockRef.current.advance(live);

      if (current.overlay === 'bossTurn') {
        s.clock += 1;
        while (s.warnCursor < s.warnStarts.length && s.warnStarts[s.warnCursor] <= s.clock) {
          s.warnCursor += 1;
          sfx.chronoRadial();
        }
        for (const u of s.program.units) {
          if (s.clock === u.resolveStart && !s.fired.has(u.uid)) {
            s.fired.add(u.uid);
            if (u.id === 'G1') sfx.slashHit();
            else if (u.id === 'G3') sfx.voidCollapseBlast();
            else sfx.gearChain();
          }
        }
        const hit = glitchHitTest(s.program, s.clock, s.player.x, s.player.y);
        if (hit.damage > 0) damagePlayerRef.current(hit.damage);
        if (flowRef.current.overlay === 'bossTurn' && s.clock >= s.program.window) endAttackWindowRef.current();
      } else if (current.overlay === 'transition') {
        s.transitionFrames -= 1;
        if (s.transitionFrames <= 0) {
          const nextStage = pendingStageRef.current;
          openAttackWindowRef.current({ overlay: 'bossTurn', stage: nextStage, hp: current.hp, hits: current.hits, counterTimer: 0 });
        }
      } else if (current.overlay === 'playerTurn') {
        s.counterTimer -= 1;
        if (s.counterTimer <= 0) {
          s.fired = new Set();
          s.transitionFrames = GLITCH_TRANSITION_FRAMES;
          pendingStageRef.current = current.stage;
          commitFlow({ ...current, overlay: 'transition', counterTimer: 0 });
          setMessage('반격 타이밍을 놓쳤다! 신호가 다시 흐른다.');
          sfx.miss();
        }
      }

      // 이동
      if (live && !pausedNow) {
        const speed = current.overlay === 'playerTurn' ? MOVE_SPEED_PLAYER : MOVE_SPEED_BOSS;
        let dx = s.joystick.x;
        let dy = s.joystick.y;
        for (const key of s.keys) {
          const v = KEYS[key];
          if (v) { dx += v[0]; dy += v[1]; }
        }
        const len = Math.hypot(dx, dy);
        if (len > 0) {
          const strength = Math.min(1, len);
          dx = (dx / len) * speed * strength;
          dy = (dy / len) * speed * strength;
        } else { dx = 0; dy = 0; }
        s.player.x = Math.min(ARENA.w - 14, Math.max(14, s.player.x + dx));
        s.player.y = Math.min(ARENA.h - 14, Math.max(14, s.player.y + dy));
        if (s.player.invuln > 0) s.player.invuln -= 1;
        if (s.hurtFlash > 0) s.hurtFlash -= 1;
      }
      if (s.counterFlash > 0) s.counterFlash -= 1;

      // 그리기
      const fxEnabled = getGameSettings().screenEffects;
      ctx.save();
      drawGlitchScene(ctx, s.program, s.clock, { background: true, showHazards: true, fx: fxEnabled });
      // 플레이어·예고 위에 무엇도 덮지 않는다 — 예고는 최상위.
      drawPlayer(ctx, s.player.x, s.player.y, s.player.invuln);
      if (current.overlay === 'bossTurn' || current.overlay === 'transition') {
        drawGlitchWarnings(ctx, s.program, s.clock);
      }
      // 규칙 카드는 공격 창(bossTurn)에서만 — 반격·전환·결과 화면에는 표시하지 않는다(CMD-20261221-005).
      // 공격 창 안에서는 최상위 레이어 — 예고 도형이 카드 문구를 덮지 않는다.
      if (current.overlay === 'bossTurn') {
        drawGlitchCard(ctx, s.program, s.clock);
      }
      if (s.hurtFlash > 0) {
        ctx.fillStyle = `rgba(244, 63, 94, ${0.12 * (s.hurtFlash / 12)})`;
        ctx.fillRect(0, 0, ARENA.w, ARENA.h);
      }
      ctx.restore();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [commitFlow]);

  const endAttackWindowRef = useRef(endAttackWindow);
  endAttackWindowRef.current = endAttackWindow;

  const remainingSec = Math.ceil(Math.max(0, stateRef.current.program.window - stateRef.current.clock) / 60);
  const counterSec = Math.ceil(Math.max(0, stateRef.current.counterTimer) / 60);

  return (
    <div className="min-h-screen w-full bg-[#050810] py-3 text-slate-100">
    <div className="mx-auto flex w-full max-w-[520px] flex-col items-center gap-2 px-2">
      <div className="flex w-full items-center justify-between gap-2">
        <button type="button" onClick={onExit} className="rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-2 text-xs font-bold text-slate-300 hover:border-amber-400 hover:text-amber-200">타이틀로</button>
        <h1 className="min-w-0 truncate text-base font-black text-teal-200">깨진 신호의 수호자 · 글리치</h1>
        <span className="shrink-0 rounded-lg border border-teal-500/40 bg-teal-500/10 px-2 py-1 text-xs font-bold text-teal-200">{flow.stage}단계</span>
      </div>

      <div className="relative w-full overflow-hidden rounded-xl border border-slate-700 bg-[#050a12]">
        <canvas ref={canvasRef} width={ARENA.w} height={ARENA.h} className="block aspect-square w-full" />

        {flow.overlay === 'intro' && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#050810]/78 backdrop-blur-sm">
            <div className="space-y-3 px-4 text-center">
              <p className="text-xs tracking-[0.25em] text-teal-300/70">GLITCH</p>
              <h2 className="text-2xl font-black text-teal-200">깨진 신호의 수호자</h2>
              <p className="text-xs leading-relaxed text-slate-300">창이 열릴 때 <b className="text-teal-200">규칙 카드</b>가 뜹니다.<br />카드가 말한 규칙만 그 창에서 바뀝니다.<br />화면이 이상해 보여도 판정은 정직합니다.</p>
              <button type="button" onClick={() => startBattleRef.current()} className="rounded-full bg-teal-300 px-6 py-2.5 text-sm font-black text-slate-950 hover:bg-white">전투 시작</button>
            </div>
          </div>
        )}

        {flow.overlay === 'paused' && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#050810]/78 backdrop-blur-sm">
            <div className="space-y-3 text-center">
              <h2 className="text-2xl font-black text-amber-200">일시정지</h2>
              <button type="button" onClick={resumeRun} className="rounded-full bg-teal-300 px-6 py-2.5 text-sm font-black text-slate-950 hover:bg-white">계속하기</button>
            </div>
          </div>
        )}

        {(flow.overlay === 'victory' || flow.overlay === 'defeat') && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#050810]/78 backdrop-blur-sm">
            <div className="space-y-3 p-4 text-center">
              <h2 className={`text-3xl font-black ${flow.overlay === 'victory' ? 'text-amber-300' : 'text-rose-400'}`}>{flow.overlay === 'victory' ? '승리!' : '패배...'}</h2>
              <p className="text-xs text-teal-100/80">{message}</p>
              <div className="flex justify-center gap-2">
                <button type="button" onClick={resetGame} className="rounded-full bg-teal-300 px-5 py-2 text-sm font-black text-slate-950 hover:bg-white">다시 도전</button>
                <button type="button" onClick={onExit} className="rounded-full border border-teal-500/40 px-5 py-2 text-sm font-bold text-teal-200 hover:bg-teal-500/10">타이틀로</button>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="flex w-full items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="shrink-0 font-bold text-slate-300">♥ {flow.hp}/{GLITCH_PLAYER_MAX_HP}</span>
          <span className="flex gap-0.5">
            {Array.from({ length: GLITCH_PLAYER_MAX_HP }, (_, i) => (
              <span key={i} className={i < flow.hp ? 'text-rose-500' : 'text-slate-700'}>♥</span>
            ))}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {flow.overlay === 'bossTurn' && <span className="text-teal-300">회피 중... {remainingSec}s</span>}
          {flow.overlay === 'playerTurn' && (
            <button type="button" onPointerDown={(e) => { e.preventDefault(); landCounter(counterSec <= 1 || counterSec >= 3); }} className="min-h-[44px] rounded-full bg-teal-200 px-4 text-sm font-black text-slate-950">공격! · {counterSec}s</button>
          )}
        </div>
      </div>

      <p className="min-h-[2.5rem] w-full rounded-lg bg-slate-900/60 px-3 py-2 text-center text-xs text-slate-200">{message}</p>

      {showTouchControls && flow.overlay !== 'intro' && (
        <div className="flex w-full items-center justify-start">
          <TouchJoystick onMove={(x, y) => { stateRef.current.joystick = { x, y }; }} />
        </div>
      )}
      <p className="w-full text-center text-[11px] text-slate-500">도전 {flow.hits}/{GLITCH_HITS_TO_WIN} · 보스 {GLITCH_BOSS_HP - flow.hits * 4}/{GLITCH_BOSS_HP} · {paused ? '일시정지' : '진행 중'}</p>
    </div>
    </div>
  );
}
