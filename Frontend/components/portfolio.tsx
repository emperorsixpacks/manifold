'use client';

import { useState, useMemo, useCallback } from 'react';
import Link from 'next/link';
import {
  Wallet,
  BarChart3,
  Search,
  X,
  RefreshCw,
  Loader2,
  Activity,
  ArrowUpRight,
  ArrowDownRight,
  CheckCircle2,
  Zap,
  Eye,
  EyeOff,
  ExternalLink,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useUserPredictions } from '@/hooks/use-user-predictions';

// ─── Types ────────────────────────────────────────────────────────────────────

interface PortfolioStats {
  totalValue: number;
  netPL: number;
  netPLPercent: number;
  totalVolume: number;
  biggestWin: number;
  totalTrades: number;
  activePositions: number;
  closedPositions: number;
}

interface Position {
  id: string;
  marketId: string;
  market: string;
  outcome: 'Yes' | 'No';
  shares: number;
  avgPrice: number;
  currentPrice: number;
  value: number;
  pl: number;
  plPercent: number;
  status: 'active' | 'closed';
  result?: 'won' | 'lost' | 'pending';
  closedAt?: string;
  tokenSymbol: string;
  isCancelled: boolean;
  isClaimable: boolean;
}

interface PortfolioProps {
  isConnected?: boolean;
}

type TabType = 'active' | 'closed';

// ─── Empty state ──────────────────────────────────────────────────────────────

const emptyStats: PortfolioStats = {
  totalValue: 0,
  netPL: 0,
  netPLPercent: 0,
  totalVolume: 0,
  biggestWin: 0,
  totalTrades: 0,
  activePositions: 0,
  closedPositions: 0,
};

// ─── Data conversion ──────────────────────────────────────────────────────────

function predictionsToPositions(
  predictions: ReturnType<typeof useUserPredictions>['predictions']
): Position[] {
  return predictions.map((pred) => {
    const isResolved = pred.marketStatus === 'resolved';
    const status: 'active' | 'closed' = isResolved ? 'closed' : 'active';

    let result: 'won' | 'lost' | 'pending';
    if (!isResolved) {
      result = 'pending';
    } else if (pred.profit > 0) {
      result = 'won';
    } else {
      result = 'lost';
    }

    const value = isResolved
      ? Math.max(0, pred.amount + pred.profit)
      : pred.amount;

    return {
      id: pred.id,
      marketId: pred.poolId,
      market: pred.marketTitle,
      outcome: pred.outcome,
      shares: 0,
      avgPrice: 0.5,
      currentPrice: 0.5,
      value,
      pl: pred.profit,
      plPercent: pred.profitPercent,
      status,
      result,
      tokenSymbol: pred.tokenSymbol,
      isCancelled: pred.isCancelled,
      isClaimable: pred.isClaimable,
    };
  });
}

// ─── Position accent color helper ─────────────────────────────────────────────

function getPositionAccent(position: Position): string {
  if (position.isClaimable) return '#00c278';
  if (position.isCancelled) return '#0891b2';
  if (position.status === 'active') return '#00c278';
  if (position.result === 'won') return '#00c278';
  if (position.result === 'lost') return '#ff4d4d';
  return '#1a1d24';
}

// ─── Portfolio Component ──────────────────────────────────────────────────────

export function Portfolio({ isConnected = false }: PortfolioProps) {
  const [activeTab, setActiveTab] = useState<TabType>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [syncSuccess, setSyncSuccess] = useState(false);
  const [privacyMode, setPrivacyMode] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('portfolio_privacy') === 'true';
    }
    return false;
  });

  const togglePrivacy = useCallback(() => {
    setPrivacyMode(prev => {
      const next = !prev;
      localStorage.setItem('portfolio_privacy', String(next));
      window.dispatchEvent(new CustomEvent('privacy-toggle', { detail: next }));
      return next;
    });
  }, []);

  const mask = (value: string) => privacyMode ? '•••••' : value;

  const {
    predictions: userPredictions,
    isLoading: isLoadingPredictions,
    hasPredictions,
    refetch: refetchPredictions,
  } = useUserPredictions();

  const realPositions = useMemo(
    () => predictionsToPositions(userPredictions),
    [userPredictions]
  );

  const activePositions = realPositions.filter((p) => p.status === 'active');
  const closedPositions = realPositions.filter((p) => p.status === 'closed');

  const stats = useMemo(() => {
    if (!hasPredictions) return emptyStats;

    const totalStaked = userPredictions.reduce((sum, p) => sum + p.amount, 0);
    const totalValue = realPositions.reduce((sum, p) => sum + p.value, 0);
    const netPL = realPositions.reduce((sum, p) => sum + p.pl, 0);
    const netPLPercent = totalStaked > 0 ? (netPL / totalStaked) * 100 : 0;
    const biggestWin = realPositions.reduce(
      (max, p) => (p.pl > max ? p.pl : max),
      0
    );

    return {
      totalValue,
      netPL,
      netPLPercent,
      totalVolume: totalStaked,
      biggestWin,
      totalTrades: realPositions.length,
      activePositions: activePositions.length,
      closedPositions: closedPositions.length,
    };
  }, [hasPredictions, userPredictions, realPositions, activePositions.length, closedPositions.length]);

  const filteredPositions = useMemo(() => {
    const positions = activeTab === 'active' ? activePositions : closedPositions;
    if (!searchQuery.trim()) return positions;
    const query = searchQuery.toLowerCase();
    return positions.filter(
      (position) =>
        position.market.toLowerCase().includes(query) ||
        position.outcome.toLowerCase().includes(query)
    );
  }, [activeTab, searchQuery, activePositions, closedPositions]);

  const handleSync = useCallback(() => {
    setSyncSuccess(false);
    refetchPredictions();
    setTimeout(() => setSyncSuccess(true), 1500);
  }, [refetchPredictions]);

  const primaryToken = userPredictions.length > 0 ? userPredictions[0].tokenSymbol : 'ALEO';

  return (
    <div>
      {/* Header */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-white mb-1">Portfolio</h1>
            <button
              onClick={togglePrivacy}
              className="p-1 rounded-md text-[#5a5c66] hover:text-white transition-colors"
              title={privacyMode ? 'Show values' : 'Hide values'}
            >
              {privacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <p className="text-[#5a5c66] text-sm">
            Track your predictions and performance.
          </p>
          {!hasPredictions && isConnected && !isLoadingPredictions && (
            <p className="text-[#5a5c66] text-sm mt-2">
              Sync your wallet to load your predictions.
            </p>
          )}
        </div>

        {isConnected && (
          <button
            onClick={handleSync}
            disabled={isLoadingPredictions}
            className={cn(
              'flex items-center gap-2.5 px-5 py-2.5 rounded-lg text-sm font-semibold transition-colors duration-200',
              syncSuccess
                ? 'bg-[#00c278]/20 border border-[#00c278]/30 text-[#00c278]'
                : isLoadingPredictions
                  ? 'bg-[#151820] border border-[#1a1d24] text-[#8b8d97]'
                  : 'bg-[#0891b2]/20 border border-[#0891b2]/20 text-white hover:border-[#0891b2]/40'
            )}
          >
            {isLoadingPredictions ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : syncSuccess ? (
              <CheckCircle2 className="w-4 h-4 text-[#00c278]" />
            ) : (
              <RefreshCw className="w-4 h-4" />
            )}
            {syncSuccess ? 'Synced' : isLoadingPredictions ? 'Syncing...' : 'Sync Wallet'}
          </button>
        )}
      </div>

      {/* Stats — 3 wide cards with paired metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
        {/* Card 1: Total Staked + Volume Traded */}
        <div className="bg-[#0f1114] rounded-xl border border-[#1a1d24] p-4">
          <div className="text-[11px] font-medium text-[#5a5c66] mb-1">Total Staked</div>
          <div className="text-lg font-bold font-mono text-white tracking-tight">
            {mask(`${stats.totalValue.toFixed(2)} ${primaryToken}`)}
          </div>
          <div className="mt-3 pt-3 border-t border-[#1a1d24]">
            <div className="text-[11px] font-medium text-[#5a5c66] mb-0.5">Volume Traded</div>
            <div className="text-sm font-mono text-[#8b8d97]">
              {mask(`${stats.totalVolume.toFixed(2)} ${primaryToken}`)}
            </div>
          </div>
        </div>

        {/* Card 2: Net P&L + Biggest Win */}
        <div className="bg-[#0f1114] rounded-xl border border-[#1a1d24] p-4">
          <div className="text-[11px] font-medium text-[#5a5c66] mb-1">Net P&L</div>
          <div className="flex items-center gap-2">
            <div className={cn(
              'text-lg font-bold font-mono tracking-tight',
              stats.netPL >= 0 ? 'text-[#00c278]' : 'text-[#ff4d4d]'
            )}>
              {mask(`${stats.netPL >= 0 ? '+' : ''}${stats.netPL.toFixed(2)} ${primaryToken}`)}
            </div>
            {!privacyMode && (
              <span className={cn(
                'text-xs font-mono',
                stats.netPL >= 0 ? 'text-[#00c278]/70' : 'text-[#ff4d4d]/70'
              )}>
                ({stats.netPLPercent >= 0 ? '+' : ''}{stats.netPLPercent.toFixed(1)}%)
              </span>
            )}
          </div>
          <div className="mt-3 pt-3 border-t border-[#1a1d24]">
            <div className="text-[11px] font-medium text-[#5a5c66] mb-0.5">Biggest Win</div>
            <div className="text-sm font-mono text-[#00c278]">
              {mask(`+${stats.biggestWin.toFixed(2)} ${primaryToken}`)}
            </div>
          </div>
        </div>

        {/* Card 3: Active Positions + Total Trades */}
        <div className="bg-[#0f1114] rounded-xl border border-[#1a1d24] p-4">
          <div className="text-[11px] font-medium text-[#5a5c66] mb-1">Active Positions</div>
          <div className="text-lg font-bold font-mono text-white tracking-tight">
            {stats.activePositions}
          </div>
          <div className="mt-3 pt-3 border-t border-[#1a1d24]">
            <div className="text-[11px] font-medium text-[#5a5c66] mb-0.5">Total Trades</div>
            <div className="text-sm font-mono text-[#8b8d97]">
              {stats.totalTrades}
            </div>
          </div>
        </div>
      </div>

      {/* Positions Section */}
      <div>
        {/* Tabs and Search */}
        <div className="py-3 border-b border-[#1a1d24]">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="flex items-center gap-1 bg-[#151820] rounded-lg p-1">
              {(['active', 'closed'] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={cn(
                    'px-4 py-2 rounded-md text-sm font-medium transition-colors duration-200',
                    activeTab === tab
                      ? 'bg-[#1a1d24] text-white shadow-sm'
                      : 'text-[#8b8d97] hover:text-white'
                  )}
                >
                  {tab === 'active' ? 'Active' : 'Closed'}
                  <span
                    className={cn(
                      'ml-2 px-1.5 py-0.5 rounded text-xs',
                      activeTab === tab
                        ? tab === 'active'
                          ? 'bg-[#0891b2]/20 text-[#0891b2]'
                          : 'bg-[#1a1d24] text-[#8b8d97]'
                        : 'bg-[#151820] text-[#5a5c66]'
                    )}
                  >
                    {tab === 'active' ? stats.activePositions : stats.closedPositions}
                  </span>
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-72 sm:mx-auto group">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#5a5c66] transition-colors group-focus-within:text-[#0891b2]" />
              <input
                type="text"
                placeholder="Search positions..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-[#151820] border border-[#1a1d24] rounded-lg pl-10 pr-10 py-2 text-sm text-white placeholder:text-[#5a5c66] focus:outline-none focus:border-[#0891b2]/30 transition-colors"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5a5c66] hover:text-[#8b8d97] transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Positions — Card-based list */}
        {!isConnected ? (
          <div className="px-4 py-10 text-center">
            <div className="w-12 h-12 rounded-lg bg-[#151820] flex items-center justify-center mx-auto mb-3">
              <Wallet className="w-5 h-5 text-[#5a5c66]" />
            </div>
            <p className="text-sm text-[#8b8d97] mb-1">
              Connect your wallet to view positions
            </p>
            <p className="text-xs text-[#5a5c66]">
              Your portfolio data will appear here
            </p>
          </div>
        ) : filteredPositions.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <div className="w-14 h-14 rounded-xl bg-[#151820] flex items-center justify-center mx-auto mb-4">
              {searchQuery ? (
                <Search className="w-6 h-6 text-[#5a5c66]" />
              ) : !hasPredictions ? (
                <BarChart3 className="w-6 h-6 text-[#5a5c66]" />
              ) : activeTab === 'closed' ? (
                <Activity className="w-6 h-6 text-[#5a5c66]" />
              ) : (
                <Zap className="w-6 h-6 text-[#5a5c66]" />
              )}
            </div>
            <p className="text-sm font-medium text-[#e8e9ed] mb-1.5">
              {searchQuery
                ? 'No positions match your search'
                : !hasPredictions
                  ? 'No predictions yet'
                  : activeTab === 'closed'
                    ? 'No closed positions'
                    : 'No active positions'}
            </p>
            <p className="text-xs text-[#5a5c66] mb-4 max-w-xs mx-auto leading-relaxed">
              {searchQuery
                ? 'Try a different search term or clear the filter.'
                : !hasPredictions
                  ? 'Sync your wallet to load on-chain predictions, or browse markets to place your first bet.'
                  : activeTab === 'closed'
                    ? 'Resolved market positions and their outcomes will appear here.'
                    : 'Your open predictions on live markets will appear here.'}
            </p>
            {!hasPredictions && !searchQuery ? (
              <div className="flex items-center justify-center gap-3">
                <button
                  onClick={handleSync}
                  disabled={isLoadingPredictions}
                  className={cn(
                    'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors',
                    isLoadingPredictions
                      ? 'bg-[#151820] border border-[#1a1d24] text-[#8b8d97]'
                      : 'bg-[#0891b2]/20 border border-[#0891b2]/20 text-white hover:border-[#0891b2]/40'
                  )}
                >
                  {isLoadingPredictions ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  {isLoadingPredictions ? 'Syncing...' : 'Sync Wallet'}
                </button>
                <Link
                  href="/"
                  className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-[#151820] border border-[#1a1d24] text-[#8b8d97] hover:text-white hover:border-[#252830] transition-colors"
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  Browse Markets
                </Link>
              </div>
            ) : hasPredictions && !searchQuery ? (
              <Link
                href="/"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-[#151820] border border-[#1a1d24] text-[#8b8d97] hover:text-white hover:border-[#252830] transition-colors"
              >
                <BarChart3 className="w-3.5 h-3.5" />
                Browse Markets
              </Link>
            ) : null}
          </div>
        ) : (
          <div className="mt-4 space-y-2">
            {filteredPositions.map((position) => {
              const accent = getPositionAccent(position);
              const isClaimablePulse = position.isClaimable;

              return (
                <Link
                  key={position.id}
                  href={`/market/${position.marketId}`}
                  className={cn(
                    'block rounded-lg border border-[#1a1d24] transition-colors duration-200',
                    'hover:bg-[#151820] group'
                  )}
                  style={{ borderLeftWidth: '3px', borderLeftColor: accent }}
                >
                  {isClaimablePulse && (
                    <style>{`
                      @keyframes pulse-border {
                        0%, 100% { border-left-color: #00c278; }
                        50% { border-left-color: #00c278aa; }
                      }
                    `}</style>
                  )}
                  <div
                    className="flex flex-col sm:flex-row sm:items-center gap-3 px-4 py-3.5"
                    style={isClaimablePulse ? { animation: 'pulse-border 2s ease-in-out infinite' } : undefined}
                  >
                    {/* Left: Market title + outcome badge */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-sm text-white font-medium truncate group-hover:text-[#0891b2] transition-colors">
                          {position.market}
                        </span>
                        <ExternalLink className="w-3 h-3 text-[#3a3a3e] opacity-0 group-hover:opacity-100 shrink-0 transition-opacity" />
                      </div>
                      <span
                        className={cn(
                          'inline-flex px-2 py-0.5 rounded text-[11px] font-semibold',
                          position.outcome === 'Yes'
                            ? 'bg-[#00c278]/10 text-[#00c278]'
                            : 'bg-[#ff4d4d]/10 text-[#ff4d4d]'
                        )}
                      >
                        {position.outcome}
                      </span>
                    </div>

                    {/* Center: Staked + Current Value */}
                    <div className="flex items-center gap-6 sm:gap-8">
                      <div>
                        <div className="text-[10px] text-[#5a5c66] uppercase tracking-wider mb-0.5">Staked</div>
                        <div className="text-sm font-mono text-[#8b8d97]">
                          {mask(`${position.value.toFixed(2)} ${position.tokenSymbol}`)}
                        </div>
                      </div>

                      {/* Right: P&L + result badge */}
                      <div className="text-right">
                        <div className="text-[10px] text-[#5a5c66] uppercase tracking-wider mb-0.5">P&L</div>
                        <div className={cn(
                          'text-sm font-mono font-medium flex items-center justify-end gap-1',
                          position.pl >= 0 ? 'text-[#00c278]' : 'text-[#ff4d4d]'
                        )}>
                          {!privacyMode && position.pl > 0 && <ArrowUpRight className="w-3 h-3" />}
                          {!privacyMode && position.pl < 0 && <ArrowDownRight className="w-3 h-3" />}
                          <span>
                            {mask(`${position.pl >= 0 ? '+' : ''}${position.pl.toFixed(2)} ${position.tokenSymbol}`)}
                          </span>
                        </div>
                        {!privacyMode && (
                          <div className={cn(
                            'text-[10px] font-mono',
                            position.pl >= 0 ? 'text-[#00c278]/60' : 'text-[#ff4d4d]/60'
                          )}>
                            ({position.plPercent >= 0 ? '+' : ''}{position.plPercent.toFixed(1)}%)
                          </div>
                        )}
                      </div>

                      {/* Result badge (closed positions) */}
                      {activeTab === 'closed' && (
                        <div className="flex flex-col items-end gap-1">
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold',
                              position.isCancelled
                                ? 'bg-[#ff4d4d]/10 text-[#ff4d4d]'
                                : position.result === 'won'
                                  ? 'bg-[#00c278]/10 text-[#00c278]'
                                  : position.result === 'lost'
                                    ? 'bg-[#ff4d4d]/10 text-[#ff4d4d]'
                                    : 'bg-[#151820] text-[#8b8d97]'
                            )}
                          >
                            {position.isCancelled
                              ? 'Cancelled'
                              : position.result === 'won'
                                ? <><CheckCircle2 className="w-3 h-3" /> Won</>
                                : position.result === 'lost'
                                  ? 'Lost'
                                  : 'Pending'}
                          </span>
                          {position.isClaimable && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-[#00c278]/20 text-[#00c278] border border-[#00c278]/30">
                              Claimable
                            </span>
                          )}
                          {position.isCancelled && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-[#0891b2]/20 text-[#0891b2] border border-[#0891b2]/30">
                              Refundable
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
