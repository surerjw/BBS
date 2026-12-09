import { useEffect, useState } from 'react';
import { Clock, Swords, History, Leaf, Flame } from 'lucide-react';
import type { Difficulty } from '../game/types';
import { fetchRecords, type TowerRecord } from '../lib/records';

type DifficultyOption = Difficulty | 'impossible' | 'infinite';

const DIFFICULTIES: { value: DifficultyOption; label: string; desc: string; icon: typeof Leaf }[] = [
  { value: 'easy', label: '쉬움', desc: '4단계 · 느린 탄막', icon: Leaf },
  { value: 'normal', label: '보통', desc: '4단계 · 기본 패턴', icon: Swords },
  { value: 'hard', label: '어려움', desc: '4단계 · 복합 패턴', icon: Flame },
  { value: 'impossible', label: '불가능', desc: '4단계 · 교차 탄막', icon: Flame },
  { value: 'infinite', label: '무한', desc: '준비 중', icon: Clock },
];

export default function TitleScreen({ onStart }: { onStart: (d: Difficulty) => void }) {
  const [records, setRecords] = useState<TowerRecord[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [difficulty, setDifficulty] = useState<DifficultyOption>('normal');
  const isImplementedDifficulty = difficulty !== 'infinite';

  useEffect(() => {
    fetchRecords()
      .then(setRecords)
      .catch(() => setLoadFailed(true));
  }, []);

  return (
    <div className="min-h-screen bg-slate-950 text-amber-50 flex flex-col items-center justify-center p-6 relative overflow-hidden">
      {/* giant dim clock backdrop */}
      <div className="absolute -top-40 -right-40 w-[500px] h-[500px] rounded-full border-[24px] border-amber-500/10 pointer-events-none" />
      <div className="absolute -bottom-52 -left-52 w-[560px] h-[560px] rounded-full border-[20px] border-teal-500/10 pointer-events-none" />

      <div className="relative z-10 flex flex-col items-center gap-8 max-w-md w-full text-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-20 h-20 rounded-full bg-gradient-to-b from-amber-300 to-amber-600 flex items-center justify-center shadow-[0_0_50px_rgba(251,191,36,0.35)]">
            <Clock className="w-10 h-10 text-slate-950" strokeWidth={2.5} />
          </div>
          <p className="text-amber-200/70 text-sm tracking-[0.3em] uppercase">Clock Tower</p>
          <h1 className="text-4xl font-black tracking-wide">
            시계탑의 관리자 <span className="text-amber-400">크로노</span>
          </h1>
          <p className="text-sm text-amber-100/60 leading-relaxed">
            시계탑 꼭대기에서 시간을 지배하는 관리자, 크로노.
            <br />
            탄막을 피하고 반격으로 탑의 주인을 쓰러뜨리세요.
          </p>
        </div>

        <div className="w-full">
          <p className="text-xs text-amber-200/60 mb-2">난이도 선택</p>
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
            {DIFFICULTIES.map(({ value, label, desc, icon: Icon }) => (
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
        {!isImplementedDifficulty && (
          <p className="text-xs text-amber-200/60">무한 난이도는 아직 준비 중입니다.</p>
        )}

        <button
          onClick={() => {
            if (isImplementedDifficulty) onStart(difficulty);
          }}
          disabled={!isImplementedDifficulty}
          className="group flex items-center gap-3 px-10 py-4 rounded-full bg-amber-500 text-slate-950 font-bold text-lg shadow-lg shadow-amber-500/25 hover:bg-amber-400 hover:scale-[1.03] active:scale-95 transition-all disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:scale-100"
        >
          <Swords className="w-5 h-5" />
          {isImplementedDifficulty ? '보스전 도전' : '난이도 준비 중'}
        </button>

        <div className="w-full text-left">
          <h2 className="flex items-center gap-2 text-sm text-amber-200/70 mb-2">
            <History className="w-4 h-4" /> 최근 전투 기록
          </h2>
          {loadFailed ? (
            <p className="text-xs text-slate-500">기록을 불러올 수 없습니다.</p>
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
                    {r.result === 'victory' ? '승리' : '패배'}
                  </span>
                  <span className="text-amber-100/60">전투 {r.maze_seconds}초 · 남은 하트 {r.hp_left}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="text-[11px] text-slate-500 leading-relaxed">
          방향키 / WASD로 이동 · Space 또는 클릭으로 공격 · 특수 탄환은 피해가 2배다
        </div>
      </div>

      <span className="absolute bottom-3 right-4 z-10 text-[10px] text-slate-500/80 tracking-wider">
        Beta 2.1.0
      </span>
    </div>
  );
}
