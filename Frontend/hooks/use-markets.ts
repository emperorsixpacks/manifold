'use client';

import { useState, useMemo } from 'react';
import { Market, MarketFilter, MarketCategory, MarketSort } from '@/types';
import { filterMarkets, sortMarkets, countMarketsByStatus } from '@/lib/utils';

export function useMarkets(initialMarkets: Market[]) {
  const [filter, setFilter] = useState<MarketFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<MarketCategory | 'all' | 'trending' | 'breaking' | 'new'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sort, setSort] = useState<MarketSort>('volume');

  const filteredMarkets = useMemo(() => {
    let markets = filterMarkets(initialMarkets, filter);

    // Hide expired/resolved markets unless explicitly viewing "resolved" or "all"
    const nowSec = Math.floor(Date.now() / 1000);
    if (filter !== 'resolved') {
      markets = markets.filter((m) =>
        m.status !== 'resolved' && (m.endTimestamp === 0 || m.endTimestamp > nowSec)
      );
    }

    if (categoryFilter === 'trending') {
      markets = markets.filter((m) => m.traders >= 3 || m.volumeRaw >= 5_000_000);
    } else if (categoryFilter === 'breaking') {
      markets = markets.filter((m) => m.status === 'live' && m.change !== 0);
    } else if (categoryFilter === 'new') {
      const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
      markets = markets.filter((m, i) => m.endTimestamp > oneDayAgo / 1000 || i < 3);
    } else if (categoryFilter !== 'all') {
      markets = markets.filter((m) => m.category === categoryFilter);
    }

    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      markets = markets.filter(
        (market) =>
          market.title.toLowerCase().includes(query) ||
          market.description?.toLowerCase().includes(query) ||
          market.category?.toLowerCase().includes(query)
      );
    }

    return sortMarkets(markets, sort);
  }, [initialMarkets, filter, categoryFilter, searchQuery, sort]);

  const counts = useMemo(
    () => countMarketsByStatus(initialMarkets),
    [initialMarkets]
  );

  return {
    filter,
    setFilter,
    categoryFilter,
    setCategoryFilter,
    searchQuery,
    setSearchQuery,
    filteredMarkets,
    sort,
    setSort,
    liveCount: counts.live,
    upcomingCount: counts.upcoming,
    resolvedCount: counts.resolved,
  };
}
