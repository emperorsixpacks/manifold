'use client';

import Link from 'next/link';
import { Market } from '@/types';
import { cn } from '@/lib/utils';
import { CATEGORY_ICONS } from '@/lib/market-constants';

export function MarketCardSkeleton() {
  return (
    <div className="block w-full h-full">
      <div className="flex flex-col h-full rounded-xl p-4 bg-[#111113] border border-[#1a1a1e] animate-pulse">
        <div className="flex items-start gap-3 mb-3">
          <div className="w-8 h-8 rounded-lg bg-[#1a1a1e]" />
          <div className="flex-1">
            <div className="h-4 w-3/4 rounded bg-[#1a1a1e] mb-1.5" />
            <div className="h-3 w-1/2 rounded bg-[#1a1a1e]" />
          </div>
        </div>
        <div className="space-y-2 mb-3 flex-1">
          <div className="h-8 rounded-lg bg-[#1a1a1e]" />
          <div className="h-8 rounded-lg bg-[#1a1a1e]" />
        </div>
        <div className="pt-3 border-t border-[#1a1a1e]">
          <div className="h-3 w-24 rounded bg-[#1a1a1e]" />
        </div>
      </div>
    </div>
  );
}

function MarketIcon({ market }: { market: Market }) {
  if (market.imageUrl) {
    return (
      <div className="w-8 h-8 rounded-lg overflow-hidden shrink-0">
        <img src={market.imageUrl} alt={market.title} className="w-full h-full object-cover" />
      </div>
    );
  }
  const cat = CATEGORY_ICONS[market.category] || CATEGORY_ICONS.Crypto;
  const Icon = cat.icon;
  return (
    <div
      className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
      style={{ backgroundColor: `${cat.color}10` }}
    >
      <Icon className="w-4 h-4" style={{ color: cat.color }} />
    </div>
  );
}

interface MarketCardProps {
  market: Market;
}

export function MarketCard({ market }: MarketCardProps) {
  const isResolved = market.status === 'resolved';

  return (
    <Link href={`/market/${market.id}`} className="group block w-full h-full">
      <div
        className={cn(
          'flex flex-col h-full rounded-xl',
          'bg-[#111113] border border-[#1a1a1e]',
          'transition-all duration-150 hover:border-[#252529] hover:bg-[#131316]',
          isResolved && 'opacity-50'
        )}
      >
        {/* Header */}
        <div className="p-4 pb-2 flex items-start gap-3">
          <MarketIcon market={market} />
          <h3 className="text-[13px] font-medium text-[#c8c9cd] leading-snug group-hover:text-white transition-colors line-clamp-2 flex-1">
            {market.title}
          </h3>
        </div>

        {/* Options — scrollable for multi-outcome */}
        <div
          className={cn(
            'px-4 flex-1',
            market.numOptions > 2 && 'max-h-[82px] overflow-y-auto scrollbar-thin'
          )}
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => {
            // Allow scroll dragging without navigating
            if (market.numOptions > 2) e.stopPropagation();
          }}
        >
          {market.optionLabels
            .slice(0, Math.min(market.numOptions, 4))
            .map((label, i) => {
              const pct = market.optionPrices[i] || 0;
              const noPct = 100 - pct;
              return (
                <div
                  key={i}
                  className={cn(
                    'flex items-center justify-between py-2',
                    i > 0 && 'border-t border-[#1a1a1e]/50'
                  )}
                >
                  <span className="text-[13px] text-[#8b8d97] truncate flex-1">{label}</span>
                  {market.numOptions <= 2 ? (
                    <span
                      className="text-[13px] font-semibold font-mono shrink-0"
                      style={{ color: i === 0 ? '#22c55e' : '#ef4444' }}
                    >
                      {pct}¢
                    </span>
                  ) : (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className="px-1.5 py-0.5 rounded text-[10px] font-semibold font-mono bg-[#22c55e]/10 text-[#22c55e]"
                      >
                        Yes {pct}¢
                      </span>
                      <span
                        className="px-1.5 py-0.5 rounded text-[10px] font-semibold font-mono bg-[#ef4444]/10 text-[#ef4444]"
                      >
                        No {noPct}¢
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
        </div>

        {/* Footer */}
        <div className="flex items-center px-4 py-2.5 mt-auto border-t border-[#1a1a1e]/50">
          <span className="text-[11px] text-[#3a3a3e]">{market.volume} Vol</span>
          <span className="ml-auto text-[11px] text-[#3a3a3e]">{market.endDate}</span>
        </div>
      </div>
    </Link>
  );
}
