'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Trophy } from 'lucide-react';
import { Navbar } from '@/components/navbar';
import { useLeaderboard } from '@/hooks/use-leaderboard';
import { cn } from '@/lib/utils';

type SortTab = 'pnl' | 'volume' | 'winrate';
type TimePeriod = 'all' | '30d' | '7d' | '24h';

function truncateAddress(address: string): string {
  if (address.length <= 14) return address;
  return `${address.slice(0, 8)}...${address.slice(-4)}`;
}

function formatVolume(microcredits: string): string {
  const aleo = parseInt(microcredits) / 1_000_000;
  if (aleo >= 1_000_000) return `${(aleo / 1_000_000).toFixed(1)}M`;
  if (aleo >= 1_000) return `${(aleo / 1_000).toFixed(1)}K`;
  return aleo.toFixed(2);
}

const SORT_TABS: { key: SortTab; label: string }[] = [
  { key: 'volume', label: 'Volume' },
  { key: 'pnl', label: 'P&L' },
  { key: 'winrate', label: 'Win Rate' },
];

const TIME_PERIODS: { key: TimePeriod; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: '30d', label: '30d' },
  { key: '7d', label: '7d' },
  { key: '24h', label: '24h' },
];

const RANK_MEDALS: Record<number, string> = { 1: '🥇', 2: '🥈', 3: '🥉' };

export default function LeaderboardPage() {
  const [sort, setSort] = useState<SortTab>('volume');
  const [timePeriod, setTimePeriod] = useState<TimePeriod>('all');
  const { entries, isLoading } = useLeaderboard(sort);
  const router = useRouter();

  return (
    <>
      <Navbar
        activeTab="market"
        onTabChange={(tab) => router.push(tab === 'portfolio' ? '/?tab=portfolio' : '/')}
        onLogoClick={() => router.push('/')}
      />

      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-6">
        <h1 className="text-lg font-bold text-white mb-5">Leaderboard</h1>

        {/* Sort tabs */}
        <div className="flex items-center gap-5 mb-3 border-b border-[#1a1a1e]">
          {SORT_TABS.map(({ key, label }) => (
            <button
              key={key}
              onClick={() => setSort(key)}
              className={cn(
                'pb-2.5 text-[13px] font-medium transition-colors border-b-2',
                sort === key
                  ? 'text-white border-[#0891b2]'
                  : 'text-[#3a3a3e] border-transparent hover:text-[#6b6d75]'
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Time chips */}
        <div className="flex items-center gap-1.5 mb-5">
          {TIME_PERIODS.map(({ key, label }) => (
            <button
              key={key}
              onClick={() => setTimePeriod(key)}
              className={cn(
                'px-2.5 py-1 rounded-md text-[11px] font-medium transition-all',
                timePeriod === key
                  ? 'bg-[#151518] text-white'
                  : 'text-[#3a3a3e] hover:text-[#6b6d75]'
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Table */}
        <div className="rounded-xl bg-[#111113] border border-[#1a1a1e] overflow-hidden">
          <div className="overflow-x-auto scroll-hint">
            <div className="grid grid-cols-[50px_1fr_90px_80px_70px] gap-2 px-4 py-2.5 border-b border-[#1a1a1e] text-[11px] text-[#3a3a3e] uppercase tracking-wider font-medium min-w-[480px]">
              <span>Rank</span>
              <span>Trader</span>
              <span className="text-right">Volume</span>
              <span className="text-right">Win %</span>
              <span className="text-right">Trades</span>
            </div>

            {isLoading ? (
              <div className="py-10 text-center text-[13px] text-[#3a3a3e]">Loading...</div>
            ) : entries.length === 0 ? (
              <div className="py-14 text-center">
                <Trophy className="w-5 h-5 text-[#3a3a3e] mx-auto mb-3" />
                <p className="text-[13px] text-[#6b6d75] mb-1">No data yet</p>
                <p className="text-[11px] text-[#3a3a3e]">Rankings appear after on-chain reveals.</p>
              </div>
            ) : (
              entries.map((entry, index) => {
                const rank = index + 1;
                const userHash = entry.wallet_address.split('').reduce((acc: number, c: string) => acc + c.charCodeAt(0), 0);
                const hue = userHash % 360;
                return (
                  <div
                    key={entry.wallet_address}
                    className={cn(
                      'grid grid-cols-[50px_1fr_90px_80px_70px] gap-2 px-4 py-3 items-center min-w-[480px]',
                      'border-b border-[#1a1a1e]/50 last:border-b-0',
                      'hover:bg-[#151518] transition-colors'
                    )}
                  >
                    <span className="text-[13px] font-bold tabular-nums text-[#6b6d75]">
                      {RANK_MEDALS[rank] || `#${rank}`}
                    </span>
                    <div className="flex items-center gap-2.5">
                      <div
                        className="w-6 h-6 rounded-full p-[1.5px] shrink-0"
                        style={{ background: `linear-gradient(135deg, hsl(${hue}, 70%, 55%), hsl(${(hue + 60) % 360}, 70%, 55%))` }}
                      >
                        <div className="w-full h-full rounded-full bg-[#111113] flex items-center justify-center">
                          <span className="text-[7px] font-bold" style={{ color: `hsl(${hue}, 60%, 70%)` }}>
                            {entry.wallet_address.slice(0, 2).toUpperCase()}
                          </span>
                        </div>
                      </div>
                      <span className="text-[13px] font-mono text-[#c8c9cd]">{truncateAddress(entry.wallet_address)}</span>
                    </div>
                    <span className="text-[13px] text-right font-mono tabular-nums text-[#c8c9cd]">
                      {formatVolume(entry.total_volume)}
                    </span>
                    <span className={cn(
                      'text-[13px] text-right font-mono tabular-nums',
                      entry.win_rate >= 60 ? 'text-[#22c55e]' : entry.win_rate >= 40 ? 'text-[#c8c9cd]' : 'text-[#ef4444]'
                    )}>
                      {entry.win_rate}%
                    </span>
                    <span className="text-[13px] text-right font-mono tabular-nums text-[#3a3a3e]">
                      {entry.total_predictions}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </main>
    </>
  );
}
