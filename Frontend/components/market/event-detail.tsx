'use client';

import { useState, useCallback } from 'react';
import {
  ArrowLeft,
  TrendingUp,
  TrendingDown,
  Clock,
  Users,
  BarChart3,
  ChevronDown,
  ShieldAlert,
  Unlock,
  CheckCircle2,
  RefreshCw,
  Brain,
} from 'lucide-react';
import { Market } from '@/types';
import { Badge } from '@/components/ui';
import { TradingPanel } from './trading-panel';
import { Comments } from './comments';
import { formatNumber } from '@/lib/utils';
import { useOnChainPool } from '@/hooks/use-on-chain-pool';
import { formatTokenAmount } from '@/lib/tokens';

import { OPTION_COLORS } from '@/lib/market-constants';

interface EventDetailProps {
  market: Market;
  onBack: () => void;
}

export function EventDetail({ market, onBack }: EventDetailProps) {
  const isPositive = market.change >= 0;
  const { pool: onChainPool } = useOnChainPool(market.id);
  const [activeTab, setActiveTab] = useState<'chart' | 'rules' | 'sentiment'>('chart');

  const numOptions = market.numOptions || market.optionLabels.length;
  const isPendingPhase = market.status === 'live';
  const traderCount = isPendingPhase
    ? market.traders
    : (onChainPool ? onChainPool.total_no_of_stakes : market.traders);
  const volume = isPendingPhase
    ? market.volume
    : (onChainPool
      ? `${formatTokenAmount(onChainPool.total_staked, market.tokenId).toFixed(2)} ${market.tokenSymbol}`
      : market.volume);

  return (
    <div className="animate-fade-in">
      <button
        onClick={onBack}
        className="group flex items-center gap-1.5 text-[#6b6d75] hover:text-white mb-5 transition-colors"
      >
        <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5" />
        <span className="text-[13px] font-medium">Back</span>
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 space-y-5">

          {/* Market Header Card */}
          <div className="bg-[#111113] rounded-xl border border-[#2a2a2e] overflow-hidden">
            {/* Cover image */}
            {market.imageUrl && (
              <div className="w-full h-40 sm:h-52 relative bg-[#0a0a0a]">
                <img
                  src={market.imageUrl}
                  alt=""
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#111113] via-transparent to-transparent" />
              </div>
            )}
            <div className="p-5">
            {/* Top row: badges + change */}
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Badge>{market.category}</Badge>
                {market.tokenSymbol && market.tokenSymbol !== 'ALEO' && (
                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border border-violet-500/20 bg-violet-500/5 text-violet-400">
                    {market.tokenSymbol}
                  </span>
                )}
                {market.status === 'live' && (
                  <span className="flex items-center gap-1 text-[11px] font-medium text-[#22c55e]">
                    <span className="relative flex h-1.5 w-1.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#22c55e] opacity-40" />
                      <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-[#22c55e]" />
                    </span>
                    Live
                  </span>
                )}
                {market.isCancelled && (
                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border border-[#ef4444]/20 bg-[#ef4444]/5 text-[#ef4444]">
                    Cancelled
                  </span>
                )}
                {market.isInDisputeWindow && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold border border-[#ef4444]/20 bg-[#ef4444]/5 text-[#ef4444]">
                    <ShieldAlert className="w-2.5 h-2.5" />
                    Dispute
                  </span>
                )}
              </div>
              <span
                className={`text-[13px] font-medium flex items-center gap-1 ${
                  isPositive ? 'text-[#22c55e]' : 'text-[#ef4444]'
                }`}
              >
                {isPositive ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                {isPositive ? '+' : ''}{market.change}%
              </span>
            </div>

            {/* Title */}
            <h1 className="text-xl md:text-2xl font-bold text-white leading-tight mb-4">
              {market.title}
            </h1>

            {/* Status banner */}
            {market.status === 'resolved' ? (
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-[#22c55e]/15 bg-[#22c55e]/5 mb-4">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#22c55e] flex-shrink-0" />
                <span className="text-[13px] text-[#22c55e]">Resolved — predictions verified on-chain</span>
              </div>
            ) : market.isInRevealWindow ? (
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-[#0891b2]/15 bg-[#0891b2]/5 mb-4">
                <Unlock className="w-3.5 h-3.5 text-[#0891b2] flex-shrink-0" />
                <span className="text-[13px] text-[#0891b2]">Reveal window open</span>
              </div>
            ) : null}

            {/* Stats row */}
            <div className="flex flex-wrap items-center gap-3 py-3 border-t border-[#1a1a1e]">
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0a0a0a] border border-[#1a1a1e]">
                <Clock className="w-3 h-3 text-[#4a4a4e]" />
                <span className="text-[12px] font-mono text-[#c8c9cd]">{market.endDate}</span>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0a0a0a] border border-[#1a1a1e]">
                <Users className="w-3 h-3 text-[#4a4a4e]" />
                <span className="text-[12px] font-mono text-[#c8c9cd]">{formatNumber(traderCount)}</span>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0a0a0a] border border-[#1a1a1e]">
                <BarChart3 className="w-3 h-3 text-[#4a4a4e]" />
                <span className="text-[12px] font-mono text-[#c8c9cd]">{volume}</span>
              </div>
              <span className="text-[11px] text-[#3a3a3e] px-2 py-1">2% fee</span>
            </div>
            </div>
          </div>

          {/* Outcome Options Card */}
          <div className="bg-[#111113] rounded-xl border border-[#2a2a2e] p-4">
            <div className={`grid gap-2 ${numOptions === 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'}`}>
              {market.optionLabels.map((label, i) => {
                const pct = market.optionPrices[i] || 0;
                const noPct = 100 - pct;
                return (
                  <div
                    key={i}
                    className="flex items-center gap-2 px-3 py-2.5 rounded-lg border border-[#1a1a1e] bg-[#0a0a0a]"
                  >
                    <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: OPTION_COLORS[i] }} />
                    <div className="flex-1 min-w-0">
                      <div className="text-[12px] text-[#8b8d97] truncate">{label}</div>
                      {numOptions === 2 ? (
                        <span className="text-[13px] font-mono font-semibold mt-0.5" style={{ color: OPTION_COLORS[i] }}>
                          {pct}%
                        </span>
                      ) : (
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="text-[10px] font-mono font-semibold text-[#22c55e]">Yes {pct}%</span>
                          <span className="text-[10px] text-[#3a3a3e]">&middot;</span>
                          <span className="text-[10px] font-mono font-semibold text-[#ef4444]">No {noPct}%</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Chart / Rules Card */}
          <div className="bg-[#111113] rounded-xl border border-[#2a2a2e] overflow-hidden">
            {/* Tabs */}
            <div className="flex border-b border-[#2a2a2e]">
              {(['chart', 'rules', 'sentiment'] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`px-5 py-3 text-[13px] font-medium capitalize transition-colors flex items-center gap-1.5 ${
                    activeTab === tab
                      ? 'text-white border-b-2 border-[#0891b2] -mb-px'
                      : 'text-[#4a4a4e] hover:text-[#8b8d97]'
                  }`}
                >
                  {tab === 'sentiment' && <Brain className="w-3.5 h-3.5" />}
                  {tab === 'chart' ? 'Chart' : tab === 'rules' ? 'Rules' : 'Sentiment'}
                </button>
              ))}
            </div>

            <div className="p-5 relative">
              <TabContent active={activeTab === 'chart'}>
                <OutcomeChart
                  optionLabels={market.optionLabels}
                  optionPrices={market.optionPrices}
                  numOptions={market.numOptions}
                />
              </TabContent>
              <TabContent active={activeTab === 'rules'}>
                <RulesSection description={market.description} resolution={market.resolution} />
              </TabContent>
              <TabContent active={activeTab === 'sentiment'}>
                <SentimentPanel
                  title={market.title}
                  description={market.description}
                  category={market.category}
                />
              </TabContent>
            </div>
          </div>

          {/* Resolved stakes */}
          {market.status === 'resolved' && onChainPool && (
            <div className="bg-[#111113] rounded-xl border border-[#2a2a2e] p-5">
              <h3 className="text-[14px] font-semibold text-white mb-3">Final Stakes</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {market.optionLabels.map((label, i) => (
                  <div key={i} className="bg-[#0a0a0a] border border-[#1a1a1e] rounded-lg p-3">
                    <p className="text-[11px] text-[#4a4a4e] mb-1">{label}</p>
                    <p className="text-base font-bold font-mono" style={{ color: OPTION_COLORS[i] }}>
                      {formatTokenAmount(market.optionStakes[i] || 0, market.tokenId).toFixed(2)}
                    </p>
                    <p className="text-[10px] text-[#3a3a3e]">{market.tokenSymbol}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-1 space-y-4">
          <TradingPanel market={market} />
          <Comments marketId={market.id} compact />
        </div>
      </div>
    </div>
  );
}

function TabContent({ active, children }: { active: boolean; children: React.ReactNode }) {
  return (
    <div className={`transition-all duration-200 ${
      active ? 'opacity-100 relative' : 'opacity-0 absolute inset-0 pointer-events-none'
    }`}>
      {children}
    </div>
  );
}

// Generate simulated history that converges to current price
function generateHistory(currentPrice: number, points: number, seed: number): number[] {
  const history: number[] = [];
  // Start from a different point and converge to current
  const startPrice = Math.max(5, Math.min(95, currentPrice + (seed % 2 === 0 ? -15 : 15)));
  for (let i = 0; i < points; i++) {
    const t = i / (points - 1);
    // Lerp from start to current with some noise
    const base = startPrice + (currentPrice - startPrice) * t;
    // Deterministic noise based on seed + index
    const noise = Math.sin(seed * 7.3 + i * 2.1) * 6 * (1 - t * 0.5);
    history.push(Math.max(1, Math.min(99, Math.round(base + noise))));
  }
  // Ensure last point is exactly current price
  history[points - 1] = currentPrice;
  return history;
}

function OutcomeChart({ optionLabels, optionPrices, numOptions }: {
  optionLabels: string[];
  optionPrices: number[];
  numOptions: number;
}) {
  const width = 100;
  const height = 100;
  const padding = 4;
  const dataPoints = 20;
  const colors = OPTION_COLORS;

  const activeOptions = optionLabels.slice(0, numOptions);
  const activePrices = optionPrices.slice(0, numOptions);

  // Generate history for each outcome
  const histories = activePrices.map((price, i) => generateHistory(price, dataPoints, i * 31 + 7));

  // Find global min/max across all histories
  const allValues = histories.flat();
  const globalMin = Math.max(0, Math.min(...allValues) - 3);
  const globalMax = Math.min(100, Math.max(...allValues) + 3);
  const range = globalMax - globalMin || 1;

  function toPoints(data: number[]): string {
    return data.map((val, i) => {
      const x = padding + (i / (data.length - 1)) * (width - padding * 2);
      const y = padding + (1 - (val - globalMin) / range) * (height - padding * 2);
      return `${x},${y}`;
    }).join(' ');
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-[13px] font-medium text-white">Probability</h3>
        <span className="text-[11px] text-[#3a3a3e]">Last 30 days</span>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-44" preserveAspectRatio="none">
        <defs>
          {activeOptions.map((_, i) => (
            <linearGradient key={i} id={`outcomeGrad-${i}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={colors[i]} stopOpacity="0.08" />
              <stop offset="100%" stopColor={colors[i]} stopOpacity="0" />
            </linearGradient>
          ))}
        </defs>

        {/* Grid lines */}
        {[0.25, 0.5, 0.75].map((frac) => (
          <line
            key={frac}
            x1={padding} x2={width - padding}
            y1={padding + frac * (height - padding * 2)}
            y2={padding + frac * (height - padding * 2)}
            stroke="#1a1a1e" strokeWidth="0.5" vectorEffect="non-scaling-stroke"
          />
        ))}

        {/* Area fills (render first so lines are on top) */}
        {histories.map((data, i) => {
          const linePoints = toPoints(data);
          const areaPoints = `${padding},${height - padding} ${linePoints} ${width - padding},${height - padding}`;
          return (
            <polygon key={`area-${i}`} points={areaPoints} fill={`url(#outcomeGrad-${i})`} />
          );
        })}

        {/* Lines */}
        {histories.map((data, i) => (
          <polyline
            key={`line-${i}`}
            points={toPoints(data)}
            fill="none"
            stroke={colors[i]}
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
      </svg>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-3 pt-3 border-t border-[#1a1a1e]">
        {activeOptions.map((label, i) => (
          <div key={i} className="flex items-center gap-1.5">
            <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: colors[i] }} />
            <span className="text-[11px] text-[#4a4a4e]">{label}</span>
            <span className="text-[13px] font-mono font-semibold text-white">{activePrices[i]}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}

interface SentimentData {
  sentiment: 'Bullish' | 'Bearish' | 'Neutral';
  confidence: number;
  summary: string;
  signals: string[];
  cachedAt: number;
}

function SentimentPanel({ title, description, category }: { title: string; description: string; category: string }) {
  const [data, setData] = useState<SentimentData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasFetched, setHasFetched] = useState(false);

  const fetchSentiment = useCallback(async (force = false) => {
    if (loading) return;
    if (!force && hasFetched && data) return;

    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/sentiment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, description, category }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: 'Request failed' }));
        throw new Error(err.error || `Error ${res.status}`);
      }

      const result: SentimentData = await res.json();
      setData(result);
      setHasFetched(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load sentiment');
    } finally {
      setLoading(false);
    }
  }, [title, description, category, loading, hasFetched, data]);

  // Fetch on first render of this component
  if (!hasFetched && !loading && !error) {
    fetchSentiment();
  }

  const sentimentColor = data?.sentiment === 'Bullish' ? '#00c278' : data?.sentiment === 'Bearish' ? '#ff4d4d' : '#8b8d97';
  const timeAgo = data ? Math.round((Date.now() - data.cachedAt) / 60000) : 0;

  if (loading && !data) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="flex items-center gap-3">
          <div className="h-7 w-20 rounded-md bg-[#1a1a1e]" />
          <div className="h-4 w-32 rounded bg-[#1a1a1e]" />
        </div>
        <div className="h-2 w-full rounded bg-[#1a1a1e]" />
        <div className="space-y-2 mt-4">
          <div className="h-3 w-full rounded bg-[#1a1a1e]" />
          <div className="h-3 w-4/5 rounded bg-[#1a1a1e]" />
          <div className="h-3 w-3/5 rounded bg-[#1a1a1e]" />
        </div>
        <div className="space-y-2 mt-4">
          <div className="h-3 w-3/4 rounded bg-[#1a1a1e]" />
          <div className="h-3 w-2/3 rounded bg-[#1a1a1e]" />
          <div className="h-3 w-1/2 rounded bg-[#1a1a1e]" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-8">
        <Brain className="w-8 h-8 text-[#3a3a3e] mx-auto mb-3" />
        <p className="text-[13px] text-[#6b6d75] mb-3">{error}</p>
        <button
          onClick={() => { setError(null); fetchSentiment(true); }}
          className="text-[12px] text-[#0891b2] hover:text-white transition-colors"
        >
          Try again
        </button>
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="space-y-4">
      {/* Header: sentiment badge + confidence */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span
            className="inline-flex items-center px-2.5 py-1 rounded-md text-[13px] font-semibold border"
            style={{
              color: sentimentColor,
              borderColor: `${sentimentColor}20`,
              backgroundColor: `${sentimentColor}08`,
            }}
          >
            {data.sentiment}
          </span>
          <span className="text-[12px] font-mono text-[#8b8d97]">
            {data.confidence}% confidence
          </span>
        </div>
        <button
          onClick={() => fetchSentiment(true)}
          disabled={loading}
          className="flex items-center gap-1 text-[11px] text-[#4a4a4e] hover:text-[#8b8d97] transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Confidence bar */}
      <div className="w-full h-1.5 rounded-full bg-[#1a1a1e] overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${data.confidence}%`, backgroundColor: sentimentColor }}
        />
      </div>

      {/* Summary */}
      <div>
        <h3 className="text-[13px] font-medium text-white mb-2">Analysis</h3>
        <p className="text-[13px] text-[#6b6d75] leading-relaxed">{data.summary}</p>
      </div>

      {/* Signals */}
      {data.signals.length > 0 && (
        <div className="border-t border-[#1a1a1e] pt-4">
          <h3 className="text-[13px] font-medium text-white mb-2">Key Signals</h3>
          <ul className="space-y-1.5">
            {data.signals.map((signal, i) => (
              <li key={i} className="flex items-start gap-2 text-[13px] text-[#6b6d75]">
                <span className="w-1 h-1 rounded-full mt-1.5 shrink-0" style={{ backgroundColor: sentimentColor }} />
                {signal}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Footer */}
      <div className="flex items-center justify-between pt-2 border-t border-[#1a1a1e]">
        <span className="text-[11px] text-[#3a3a3e]">
          Powered by Grok
        </span>
        <span className="text-[11px] text-[#3a3a3e]">
          {timeAgo < 1 ? 'Just now' : `${timeAgo} min ago`}
        </span>
      </div>
    </div>
  );
}

function RulesSection({ description, resolution }: { description: string; resolution: string }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-[13px] font-medium text-white mb-2">Description</h3>
        <p className={`text-[13px] text-[#6b6d75] leading-relaxed ${expanded ? '' : 'line-clamp-3'}`}>
          {description}
        </p>
        <button
          onClick={() => setExpanded(!expanded)}
          className="text-[11px] text-[#0891b2] hover:text-[#3a7bf0] transition-colors mt-2 flex items-center gap-0.5"
        >
          {expanded ? 'Less' : 'More'}
          <ChevronDown className={`w-2.5 h-2.5 transition-transform ${expanded ? 'rotate-180' : ''}`} />
        </button>
      </div>

      <div className="border-t border-[#1a1a1e] pt-4">
        <h3 className="text-[13px] font-medium text-white mb-2">Resolution</h3>
        <p className="text-[13px] text-[#4a4a4e] leading-relaxed">{resolution}</p>
      </div>
    </div>
  );
}
