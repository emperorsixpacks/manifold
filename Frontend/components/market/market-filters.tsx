'use client';

import { LayoutGrid, Clock, CheckCircle2 } from 'lucide-react';
import { MarketFilter, MarketCategory } from '@/types';
import { ALL_CATEGORIES } from '@/lib/category-map';
import { cn } from '@/lib/utils';

interface MarketFiltersProps {
  activeFilter: MarketFilter;
  onFilterChange: (filter: MarketFilter) => void;
  liveCount: number;
  upcomingCount: number;
  resolvedCount: number;
  categoryFilter: MarketCategory | 'all';
  onCategoryChange: (category: MarketCategory | 'all') => void;
}

export function MarketFilters({
  activeFilter,
  onFilterChange,
  liveCount,
  upcomingCount,
  resolvedCount,
  categoryFilter,
  onCategoryChange,
}: MarketFiltersProps) {
  return (
    <div className="space-y-4 mb-8">
      {/* Status filters */}
      <div className="flex flex-wrap items-center gap-3">
        <FilterButton
          isActive={activeFilter === 'all'}
          onClick={() => onFilterChange('all')}
          icon={<LayoutGrid className="w-4 h-4" />}
          label="All Markets"
        />
        <FilterButton
          isActive={activeFilter === 'live'}
          onClick={() => onFilterChange('live')}
          variant="success"
          icon={<span className="w-1.5 h-1.5 rounded-full bg-[#00c278] animate-pulse" />}
          label="Live Markets"
          count={liveCount}
        />
        <FilterButton
          isActive={activeFilter === 'upcoming'}
          onClick={() => onFilterChange('upcoming')}
          variant="warning"
          icon={<Clock className="w-4 h-4" />}
          label="Upcoming"
          count={upcomingCount}
        />
        <FilterButton
          isActive={activeFilter === 'resolved'}
          onClick={() => onFilterChange('resolved')}
          variant="muted"
          icon={<CheckCircle2 className="w-4 h-4" />}
          label="Ended"
          count={resolvedCount}
        />
      </div>

      {/* Category chips */}
      <div className="flex flex-wrap items-center gap-2">
        <CategoryChip
          label="All"
          isActive={categoryFilter === 'all'}
          onClick={() => onCategoryChange('all')}
        />
        {ALL_CATEGORIES.map((cat) => (
          <CategoryChip
            key={cat}
            label={cat}
            isActive={categoryFilter === cat}
            onClick={() => onCategoryChange(cat)}
          />
        ))}
      </div>
    </div>
  );
}

interface FilterButtonProps {
  isActive: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  count?: number;
  variant?: 'default' | 'success' | 'warning' | 'muted';
}

function FilterButton({ isActive, onClick, icon, label, count, variant = 'default' }: FilterButtonProps) {
  const activeStyles = {
    default: 'bg-[#0891b2]/15 border-[#0891b2]/30 text-[#0891b2] shadow-[0_0_12px_hsla(217,91%,60%,0.15)]',
    success: 'bg-[#00c278]/15 border-[#00c278]/30 text-[#00c278] shadow-[0_0_12px_hsla(160,84%,39%,0.15)]',
    warning: 'bg-[#ff4d4d]/15 border-[#ff4d4d]/30 text-[#ff4d4d] shadow-[0_0_12px_hsla(0,100%,65%,0.15)]',
    muted: 'bg-[#5a5c66]/15 border-[#5a5c66]/30 text-[#8b8d97] shadow-[0_0_12px_hsla(0,0%,50%,0.1)]',
  };

  return (
    <button
      onClick={onClick}
      className={cn(
        'px-4 py-2 rounded-xl text-sm font-medium transition-all duration-200 flex items-center gap-2 border',
        isActive ? activeStyles[variant] : 'bg-[#1c1f2a] border-[#23262f] text-[#8b8d97] hover:text-white hover:border-[#2f3340]'
      )}
    >
      {icon}
      {label}
      {count !== undefined && (
        <span className="text-xs bg-[#1c1f2a] px-2 py-0.5 rounded-full">{count}</span>
      )}
    </button>
  );
}

interface CategoryChipProps {
  label: string;
  isActive: boolean;
  onClick: () => void;
}

function CategoryChip({ label, isActive, onClick }: CategoryChipProps) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'px-3 py-1 rounded-full text-xs font-medium transition-all duration-200 border',
        isActive
          ? 'bg-[#0891b2]/15 border-[#0891b2]/30 text-white'
          : 'bg-[#161820] border-[#23262f] text-[#8b8d97] hover:text-[#e8e9ed] hover:border-[#2f3340]'
      )}
    >
      {label}
    </button>
  );
}
