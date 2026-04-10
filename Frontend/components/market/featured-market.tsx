'use client';

import Link from 'next/link';
import { Market } from '@/types';
import { Clock } from 'lucide-react';

interface FeaturedMarketProps {
  markets: Market[];
}

export function FeaturedMarket({ markets: _markets }: FeaturedMarketProps) {
  return null;
}

export function LiveMarketMini({ market }: { market: Market }) {
  const leadIdx = market.optionPrices.indexOf(Math.max(...market.optionPrices));
  const leadLabel = market.optionLabels[leadIdx] || 'Option';
  const leadPct = market.optionPrices[leadIdx] || 50;

  return (
    <Link
      href={`/market/${market.id}`}
      className="flex items-center justify-between gap-3 py-2 px-4 hover:bg-[#151518] transition-colors group"
    >
      <div className="flex-1 min-w-0">
        <p className="text-[12px] text-[#8b8d97] truncate group-hover:text-white transition-colors">
          {market.title}
        </p>
        <p className="text-[11px] text-[#3a3a3e] mt-0.5">{market.volume}</p>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <span className="text-[12px] font-semibold font-mono text-[#22c55e]">{leadPct}%</span>
        <span className="text-[10px] text-[#3a3a3e]">{leadLabel}</span>
      </div>
    </Link>
  );
}

export function NewMarketMini({ market }: { market: Market }) {
  return (
    <Link
      href={`/market/${market.id}`}
      className="flex items-center justify-between gap-3 py-2 px-4 hover:bg-[#151518] transition-colors group"
    >
      <div className="flex-1 min-w-0">
        <p className="text-[12px] text-[#8b8d97] truncate group-hover:text-white transition-colors">
          {market.title}
        </p>
        <div className="flex items-center gap-1.5 mt-0.5">
          <Clock className="w-2.5 h-2.5 text-[#3a3a3e]" />
          <span className="text-[10px] text-[#3a3a3e]">{market.endDate}</span>
        </div>
      </div>
    </Link>
  );
}
