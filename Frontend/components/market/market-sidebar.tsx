'use client';

import { MarketCategory, MarketSort } from '@/types';
import { cn } from '@/lib/utils';
import { CATEGORY_ICONS } from '@/lib/market-constants';
import { Flame, LayoutGrid, ArrowDownUp, Plus } from 'lucide-react';
import Link from 'next/link';

interface CategoryCounts {
  [key: string]: number;
}

interface MarketSidebarProps {
  categoryFilter: MarketCategory | 'all' | 'trending' | 'breaking' | 'new';
  onCategoryChange: (category: MarketCategory | 'all' | 'trending' | 'breaking' | 'new') => void;
  sort: MarketSort;
  onSortChange: (sort: MarketSort) => void;
  categoryCounts: CategoryCounts;
  className?: string;
}

const CATEGORIES: { key: string; label: string; color?: string; icon?: React.ElementType }[] = [
  { key: 'trending', label: 'Trending', color: '#f97316', icon: Flame },
  { key: 'Crypto', label: 'Crypto' },
  { key: 'DeFi', label: 'DeFi' },
  { key: 'Tech', label: 'Tech' },
  { key: 'AI', label: 'AI' },
  { key: 'Finance', label: 'Finance' },
  { key: 'Politics', label: 'Politics' },
  { key: 'Sports', label: 'Sports' },
  { key: 'Iran', label: 'Iran' },
  { key: 'Oil', label: 'Oil' },
  { key: 'Culture', label: 'Culture' },
  { key: 'Climate', label: 'Climate' },
  { key: 'Science', label: 'Science' },
  { key: 'all', label: 'All', color: '#8b8d97', icon: LayoutGrid },
];

const SORT_OPTIONS: { key: MarketSort; label: string }[] = [
  { key: 'volume', label: 'Volume' },
  { key: 'ending_soon', label: 'Ending Soon' },
  { key: 'newest', label: 'Newest' },
];

export function MarketSidebar({
  categoryFilter,
  onCategoryChange,
  sort,
  onSortChange,
  categoryCounts,
  className,
}: MarketSidebarProps) {
  return (
    <div className={cn('flex flex-col gap-3', className)}>
      {/* Category pills row */}
      <div className="flex items-center gap-2 overflow-x-auto scrollbar-hide scroll-fade pb-1">
        {CATEGORIES.map(({ key, label, color: customColor, icon: CustomIcon }) => {
          const isActive = categoryFilter === key;
          const catInfo = CATEGORY_ICONS[key];
          const color = customColor || catInfo?.color || '#6b6d75';
          const Icon = CustomIcon || catInfo?.icon;
          const count = categoryCounts[key] || 0;

          return (
            <button
              key={key}
              onClick={() => onCategoryChange(key as MarketCategory | 'all' | 'trending' | 'breaking' | 'new')}
              className={cn(
                'flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-medium whitespace-nowrap transition-all shrink-0 border',
                isActive
                  ? 'text-white border-transparent'
                  : 'text-[#6b6d75] border-[#1a1a1e] hover:border-[#2a2a2e] hover:text-white bg-[#111113]'
              )}
              style={isActive ? { backgroundColor: `${color}15`, borderColor: `${color}30`, color: color } : undefined}
            >
              {Icon && <Icon className="w-3.5 h-3.5" style={isActive ? { color } : undefined} />}
              {label}
              {count > 0 && isActive && (
                <span
                  className="text-[10px] font-mono px-1.5 py-0.5 rounded-full"
                  style={{ backgroundColor: `${color}20`, color }}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Sort row + Create */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <ArrowDownUp className="w-3.5 h-3.5 text-[#3a3a3e] mr-1" />
          {SORT_OPTIONS.map(({ key, label }) => {
            const isActive = sort === key;
            return (
              <button
                key={key}
                onClick={() => onSortChange(key)}
                className={cn(
                  'px-3 py-1 rounded-full text-[11px] font-medium whitespace-nowrap transition-all border',
                  isActive
                    ? 'bg-white text-black border-white'
                    : 'text-[#4a4a4e] border-[#1a1a1e] hover:text-[#8b8d97] hover:border-[#2a2a2e]'
                )}
              >
                {label}
              </button>
            );
          })}
        </div>

        <Link
          href="/create"
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[12px] font-semibold whitespace-nowrap transition-all bg-[#0891b2]/10 text-[#0891b2] border border-[#0891b2]/20 hover:bg-[#0891b2]/20 hover:border-[#0891b2]/30 no-underline"
        >
          <Plus className="w-3.5 h-3.5" />
          Create Market
        </Link>
      </div>
    </div>
  );
}
