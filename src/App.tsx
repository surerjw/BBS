import {
  Component,
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type ErrorInfo,
  type LazyExoticComponent,
  type ReactNode,
} from 'react';
import TitleScreen from './components/TitleScreen';
import { sound } from './game/sound';
import type { BossId } from './game/types';
import { toOption, type BattleLaunch, type DifficultyOption, type PracticeConfig } from './game/modes';
import { parsePlaytestLaunch } from './game/playtest';

const BOSS_CHUNK_PREFIX: Record<BossId, string> = {
  chrono: 'BossBattle',
  gearknight: 'GearKnightBattle',
  void: 'VoidBattle',
  mirror: 'MirrorBattle',
};

/**
 * 동적 import 실패에서 청크 URL을 찾는다. Chrome·Firefox는 오류 메시지에 URL을 담아 준다.
 * URL이 없는 브라우저는 Resource Timing의 실패 항목(responseStatus 0)에서 보스 청크 이름으로 찾는다.
 */
function extractChunkUrl(error: unknown, boss: BossId): string | null {
  const message = error instanceof Error ? error.message : String(error ?? '');
  const patterns = [
    /Failed to fetch dynamically imported module:\s*(\S+)/,
    /error loading dynamically imported module:\s*(\S+)/,
    /Importing a module script failed[^:]*:\s*(\S+)/,
  ];
  for (const re of patterns) {
    const m = message.match(re);
    if (m && /^https?:\/\//.test(m[1])) return m[1].split('?')[0];
  }
  if (typeof performance !== 'undefined') {
    const prefix = `/assets/${BOSS_CHUNK_PREFIX[boss]}-`;
    const entries = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    for (let i = entries.length - 1; i >= 0; i -= 1) {
      const name = entries[i].name;
      if (name.includes(prefix) && /\.js(\?|$)/.test(name)) return name.split('?')[0];
    }
  }
  return null;
}

type BattleProps = { onExit: () => void; launch: BattleLaunch; onPracticeSelect?: () => void };
type BattleComponent = ComponentType<BattleProps>;
type BattleModule = { default: BattleComponent };

/** 선택 보스 사전 로딩 디바운스(ms) — 빠른 보스 전환 중간 보스 요청을 줄인다(CMD-20261224-004). */
const PRELOAD_DEBOUNCE_MS = 200;
/** 첫 타이틀 진입: 조작 가능해진 뒤 유휴 시점에 예약한다. 유휴가 늦으면 이 시간 뒤 실행. */
const PRELOAD_IDLE_TIMEOUT_MS = 600;

const BOSS_NAME: Record<BossId, string> = {
  chrono: '크로노',
  gearknight: '기어 나이트',
  void: '보이드',
  mirror: '미러',
};

/**
 * 전투 컴포넌트 4종을 보스별 동적 import 청크로 분리한다(CMD-20261224-003 P1).
 * Vite가 청크를 나누려면 import 안의 경로가 리터럴이어야 하므로 보스별로 따로 적는다.
 * 타이틀 번들에는 전투 컴포넌트가 들어가지 않고, 선택한 보스의 청크만 그때 내려받는다.
 */
const BATTLE_LOADERS: Record<BossId, () => Promise<{ default: BattleComponent }>> = {
  chrono: () => import('./components/BossBattle'),
  gearknight: () => import('./components/GearKnightBattle'),
  void: () => import('./components/VoidBattle'),
  mirror: () => import('./components/MirrorBattle'),
};
/** 로딩 중 화면 — 전투 컴포넌트가 마운트되기 전이라 입력·공격·전투 시계는 아직 시작되지 않는다. */
function BattleLoading({ boss, onCancel }: { boss: BossId; onCancel: () => void }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="min-h-screen w-full bg-slate-950 text-slate-100 flex items-center justify-center px-6 py-10"
    >
      <div className="flex w-full max-w-sm flex-col items-center gap-4 text-center">
        <div
          aria-hidden="true"
          className="h-10 w-10 rounded-full border-2 border-amber-300/25 border-t-amber-300 animate-spin"
        />
        <p className="text-[11px] tracking-[0.32em] text-amber-200/60 uppercase">Now Loading</p>
        <h1 className="text-2xl font-black break-keep">
          {BOSS_NAME[boss]} <span className="text-amber-400">전투 준비 중</span>
        </h1>
        <p className="text-sm leading-relaxed text-slate-400 break-keep">
          전투 화면을 불러오고 있습니다. 로딩이 끝나면 전투 시작 버튼이 나타납니다.
        </p>
        <button
          type="button"
          onClick={onCancel}
          className="mt-2 inline-flex items-center justify-center rounded-xl border border-slate-700 bg-slate-900/80 px-5 py-2.5 text-sm font-bold text-slate-300 transition-colors hover:border-amber-500/50 hover:text-amber-200"
        >
          취소하고 타이틀로
        </button>
      </div>
    </div>
  );
}

/** 로딩 실패(청크 요청 오류 포함) 화면 — 흰 화면에 갇히지 않도록 타이틀 복귀·재시도·새로고침을 제공한다. */
function BattleErrorScreen({
  boss,
  failedCount,
  onRetry,
  onExit,
}: {
  boss: BossId;
  failedCount: number;
  onRetry: () => void;
  onExit: () => void;
}) {
  return (
    <div
      role="alert"
      className="min-h-screen w-full bg-slate-950 text-slate-100 flex items-center justify-center px-6 py-10"
    >
      <div className="flex w-full max-w-md flex-col items-center gap-4 text-center">
        <p className="text-[11px] tracking-[0.32em] text-rose-300/70 uppercase">Load Failed</p>
        <h1 className="text-2xl font-black break-keep">
          <span className="text-rose-300">{BOSS_NAME[boss]}</span> 전투를 불러오지 못했습니다
        </h1>
        <p className="text-sm leading-relaxed text-slate-400 break-keep">
          전투 코드를 내려받는 중 문제가 발생했습니다. 네트워크 연결을 확인한 뒤 다시 시도해 주세요.
          {failedCount >= 2 && (
            <>
              {' '}여러 번 실패했다면 페이지를 새로고침해 최신 버전을 받아 주세요.
            </>
          )}
        </p>
        <div className="mt-2 flex w-full flex-col gap-2 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center justify-center rounded-xl border border-amber-400/60 bg-amber-500/15 px-5 py-2.5 text-sm font-bold text-amber-100 transition-colors hover:border-amber-300 hover:bg-amber-500/25"
          >
            다시 시도
          </button>
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center justify-center rounded-xl border border-slate-700 bg-slate-900/80 px-5 py-2.5 text-sm font-bold text-slate-300 transition-colors hover:border-amber-500/50 hover:text-amber-200"
          >
            타이틀로 돌아가기
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center justify-center rounded-xl border border-slate-700 bg-slate-900/80 px-5 py-2.5 text-sm font-bold text-slate-300 transition-colors hover:border-amber-500/50 hover:text-amber-200"
          >
            페이지 새로고침
          </button>
        </div>
      </div>
    </div>
  );
}

type BattleErrorBoundaryProps = {
  boss: BossId;
  failedCount: number;
  onRetry: () => void;
  onExit: () => void;
  onFailure: () => void;
  children: ReactNode;
};

type BattleErrorBoundaryState = { error: Error | null };

/**
 * 동적 import 실패·전투 렌더 오류를 잡는다. 부모가 key를 바꾸면 새로 마운트되며,
 * 재시도 시에는 새 `lazy()` 컴포넌트가 만들어져 실패한 import를 다시 요청한다
 * (React.lazy는 한 컴포넌트 인스턴스의 거부된 약속을 캐시하므로 그대로 다시 쓰면 안 된다).
 */
class BattleErrorBoundary extends Component<BattleErrorBoundaryProps, BattleErrorBoundaryState> {
  state: BattleErrorBoundaryState = { error: null };
  private reported = false;

  static getDerivedStateFromError(error: Error): BattleErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    if (!this.reported) {
      this.reported = true;
      this.props.onFailure();
    }
    console.error('[battle-load] 전투 화면 오류', error, info.componentStack);
  }

  render(): ReactNode {
    if (this.state.error) {
      return (
        <BattleErrorScreen
          boss={this.props.boss}
          failedCount={this.props.failedCount}
          onRetry={this.props.onRetry}
          onExit={this.props.onExit}
        />
      );
    }
    return this.props.children;
  }
}

function App() {
  // `?playtest=8|10|12`로 들어오면 타이틀을 건너뛰고 Gear Knight 관찰 모드로 바로 시작한다.
  // 그 밖의 값·파라미터 없음이면 `null`이라 기존 동작과 완전히 같다.
  const [playtestLaunch] = useState<BattleLaunch | null>(() => parsePlaytestLaunch(window.location.search));
  const [screen, setScreen] = useState<'title' | BossId>(playtestLaunch ? playtestLaunch.bossId : 'title');
  // 실행 기술서 하나로 난이도·모드·연습 설정을 넘긴다(B-07 캐스팅 제거).
  const [launch, setLaunch] = useState<BattleLaunch>(
    playtestLaunch ?? { bossId: 'chrono', mode: 'normal', difficulty: 'normal' },
  );
  // 타이틀로 돌아왔을 때 직전 선택(난이도 카드)을 그대로 복원한다(B-04).
  const [option, setOption] = useState<DifficultyOption>('normal');
  // CMD-20261225-051 PC-04 — 연습 패배 화면의 '패턴 선택으로' 복귀 시 보스·패턴·티어·미러 옵션을 유지한다.
  const [practiceReturn, setPracticeReturn] = useState<{ bossId: BossId; practice: PracticeConfig } | null>(null);
  // 로딩 실패 후 "다시 시도" 횟수. 값이 바뀌면 새 lazy 컴포넌트와 새 에러 바운더리를 만든다.
  const [loadAttempt, setLoadAttempt] = useState(0);
  // 보스별 누적 실패 횟수 — 같은 보스가 다시 실패하면(타이틀 복귀 후 포함) 새로고침 안내를 보여 준다.
  const [failureCounts, setFailureCounts] = useState<Partial<Record<BossId, number>>>({});
  // 타이틀 화면에서 현재 선택된 보스 — 이 보스 1종만 사전 로딩한다.
  const [titleBoss, setTitleBoss] = useState<BossId>(launch.bossId);
  // 같은 화면 전환을 연달아 두 번 처리하지 않도록(빠른 연속 클릭 이중 시작 방지) 현재 화면을 즉시 반영한다.
  const screenRef = useRef<'title' | BossId>(screen);
  const lazyCacheRef = useRef<{ key: string; component: LazyExoticComponent<BattleComponent> } | null>(null);
  // 보스별 전투 모듈 로딩 Promise 캐시 — 사전 로딩과 실제 진입이 같은 Promise를 재사용한다(중복 다운로드 0).
  const battleLoadRef = useRef<Partial<Record<BossId, Promise<BattleModule>>>>({});
  // 한번 실패한 모듈 URL은 브라우저 모듈 맵에 남아 같은 URL 재요청이 즉시 거부될 수 있어(Chrome),
  // 실패를 본 보스는 이후 캐시 회피 쿼리(?retry=N)를 붙여 다시 내려받는다. 기저 URL은 여기 보관한다.
  const chunkFallbackRef = useRef<Partial<Record<BossId, { baseUrl: string; nonce: number }>>>({});
  // 사전 로딩이 실패한 보스는 타이틀에서 자동으로 다시 시도하지 않는다(게임 진행을 막지 않는다).
  const preloadFailedRef = useRef<Set<BossId>>(new Set());
  const initialIdleScheduledRef = useRef(false);

  /** 보스 전투 모듈을 한 번만 내려받도록 Promise를 캐시한다. 실패하면 캐시에서 지워 재시도가 새로 요청하게 한다. */
  const startBattleLoad = useCallback((boss: BossId): Promise<BattleModule> => {
    const cached = battleLoadRef.current[boss];
    if (cached) return cached;
    const promise = BATTLE_LOADERS[boss]().catch((err: unknown) => {
      if (battleLoadRef.current[boss] === promise) delete battleLoadRef.current[boss];
      const baseUrl = extractChunkUrl(err, boss);
      if (baseUrl) chunkFallbackRef.current[boss] = { baseUrl, nonce: 0 };
      throw err;
    });
    battleLoadRef.current[boss] = promise;
    return promise;
  }, []);

  const handleBossSelect = useCallback((boss: BossId) => {
    setTitleBoss(boss);
  }, []);

  // 실험 A(CMD-20261224-014) — 도전 버튼에 명확한 전투 진입 입력(포인터다운·터치 시작·Enter/Space·포커스)이 들어오면
  // 선택 보스 사전 로딩(200ms 디바운스)을 기다리지 않고 그 보스 1종의 청크 로딩만 앞당긴다.
  // 전투 화면을 마운트하지 않으므로 공격·기록·DB·BGM은 일어나지 않고, startBattleLoad의 Promise 캐시를 공유하므로
  // 사전 로딩·실제 진입과 겹쳐도 중복 요청은 0이다. 사전 로딩이 실패한 보스는 여기서 다시 시도하지 않는다
  // (진입 시 ?retry= 쿼리 자동 복구 경로 유지).
  const preloadOnEntryIntent = useCallback((boss: BossId) => {
    if (screenRef.current !== 'title') return;
    if (battleLoadRef.current[boss] || preloadFailedRef.current.has(boss)) return;
    startBattleLoad(boss).catch(() => {
      preloadFailedRef.current.add(boss);
    });
  }, [startBattleLoad]);

  const goTitle = useCallback(() => {
    screenRef.current = 'title';
    lazyCacheRef.current = null;
    setLoadAttempt(0);
    setPracticeReturn(null);
    setScreen('title');
  }, []);

  /** CMD-20261225-051 PC-04 — 연습 패배 후 '패턴 선택으로': 같은 보스·패턴·티어로 연습 선택 화면을 다시 연다. */
  const returnToPracticeSelect = useCallback(() => {
    if (!launch.practice) {
      goTitle();
      return;
    }
    screenRef.current = 'title';
    lazyCacheRef.current = null;
    setLoadAttempt(0);
    setPracticeReturn({ bossId: launch.bossId, practice: { ...launch.practice } });
    setScreen('title');
  }, [goTitle, launch]);

  // 선택 보스 1종 사전 로딩. 타이틀이 조작 가능해진 뒤(첫 진입은 유휴 시점, 이후는 디바운스) 동적 import만 한다.
  // 전투 컴포넌트를 마운트하지 않으므로 공격·기록·DB 요청·BGM 전환은 일어나지 않는다.
  useEffect(() => {
    if (screen !== 'title') return;
    if (battleLoadRef.current[titleBoss] || preloadFailedRef.current.has(titleBoss)) return;
    let cancelled = false;
    let timer: number | null = null;
    let idleId: number | null = null;
    const schedule = () => {
      timer = window.setTimeout(() => {
        if (cancelled) return;
        if (battleLoadRef.current[titleBoss] || preloadFailedRef.current.has(titleBoss)) return;
        startBattleLoad(titleBoss).catch(() => {
          preloadFailedRef.current.add(titleBoss);
        });
      }, PRELOAD_DEBOUNCE_MS);
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (!initialIdleScheduledRef.current && typeof w.requestIdleCallback === 'function') {
      initialIdleScheduledRef.current = true;
      idleId = w.requestIdleCallback(schedule, { timeout: PRELOAD_IDLE_TIMEOUT_MS });
    } else {
      schedule();
    }
    return () => {
      cancelled = true;
      if (timer !== null) window.clearTimeout(timer);
      if (idleId !== null && typeof w.cancelIdleCallback === 'function') w.cancelIdleCallback(idleId);
    };
  }, [screen, titleBoss, startBattleLoad]);

  // 화면마다 다른 BGM. 같은 곡이면 엔진이 무시하고, 곡이 바뀌면 크로스페이드한다.
  useEffect(() => {
    sound.setBgm(
      screen === 'title'
        ? 'title'
        : screen === 'chrono'
          ? 'chrono'
          : screen === 'gearknight'
            ? 'gearknight'
            : screen === 'void'
              ? 'void'
              : 'mirror',
    );
  }, [screen]);

  const start = useCallback((next: BattleLaunch) => {
    // 타이틀에서만 출발한다. 로딩 중이거나 이미 전투 화면이면 무시해 이중 시작을 막는다.
    if (screenRef.current !== 'title') return;
    screenRef.current = next.bossId;
    lazyCacheRef.current = null;
    setLoadAttempt(0);
    setPracticeReturn(null);
    setLaunch(next);
    setOption(toOption(next));
    setScreen(next.bossId);
  }, []);

  const retryLoad = useCallback(() => {
    if (screenRef.current === 'title') return;
    setLoadAttempt((n) => n + 1);
  }, []);

  const activeBoss = screen === 'title' ? null : screen;
  const noteFailure = useCallback(() => {
    if (activeBoss) {
      setFailureCounts((c) => ({ ...c, [activeBoss]: (c[activeBoss] ?? 0) + 1 }));
    }
  }, [activeBoss]);
  // (보스, 시도)마다 새 lazy 컴포넌트 — 재시도가 실패한 import를 다시 요청한다.
  let LazyBattle: LazyExoticComponent<BattleComponent> | null = null;
  if (activeBoss) {
    const key = `${activeBoss}:${loadAttempt}`;
    if (!lazyCacheRef.current || lazyCacheRef.current.key !== key) {
      const cached = battleLoadRef.current[activeBoss];
      let loader: () => Promise<BattleModule>;
      if (cached) {
        // 사전 로딩(또는 직전 로딩)과 같은 Promise를 재사용한다 — 추가 다운로드 0.
        loader = () => cached;
      } else {
        const fallback = chunkFallbackRef.current[activeBoss];
        if (fallback) {
          fallback.nonce += 1;
          const url = `${fallback.baseUrl}${fallback.baseUrl.includes('?') ? '&' : '?'}retry=${fallback.nonce}`;
          loader = () =>
            (import(/* @vite-ignore */ url) as Promise<BattleModule>).then((mod) => {
              // 재시도 성공 결과는 캐시에 남겨, 이후 재입장에서 같은 청크를 다시 받지 않는다.
              if (!battleLoadRef.current[activeBoss]) battleLoadRef.current[activeBoss] = Promise.resolve(mod);
              return mod;
            });
        } else {
          loader = () => startBattleLoad(activeBoss);
        }
      }
      lazyCacheRef.current = { key, component: lazy(loader) };
    }
    LazyBattle = lazyCacheRef.current.component;
  }

  return screen === 'title' || !LazyBattle || !activeBoss ? (
    <TitleScreen
      initialBoss={launch.bossId}
      initialOption={option}
      initialPractice={practiceReturn}
      onStart={start}
      onBossSelect={handleBossSelect}
      onStartIntent={preloadOnEntryIntent}
    />
  ) : (
    <BattleErrorBoundary
      key={`${activeBoss}:${loadAttempt}`}
      boss={activeBoss}
      failedCount={failureCounts[activeBoss] ?? 0}
      onRetry={retryLoad}
      onExit={goTitle}
      onFailure={noteFailure}
    >
      <Suspense fallback={<BattleLoading boss={activeBoss} onCancel={goTitle} />}>
        <LazyBattle onExit={goTitle} launch={launch} onPracticeSelect={returnToPracticeSelect} />
      </Suspense>
    </BattleErrorBoundary>
  );
}

export default App;
