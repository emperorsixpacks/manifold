'use client';

import { useState, useMemo, useEffect, useCallback } from 'react';
import { useWallet } from '@provablehq/aleo-wallet-adaptor-react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Navbar } from '@/components/navbar';
import { Portfolio } from '@/components/portfolio';
import { MarketCard, MarketCardSkeleton, MarketSidebar } from '@/components/market';
import { LiveMarketMini, NewMarketMini } from '@/components/market/featured-market';
import { useMarkets, useAleoPools } from '@/hooks';
import { MarketCategory } from '@/types';
import { Zap, Sparkles } from 'lucide-react';

export default function HomePage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const initialTab = searchParams?.get('tab') === 'portfolio' ? 'portfolio' : 'market';
  const [activeTab, setActiveTab] = useState<'market' | 'portfolio'>(initialTab);

  useEffect(() => {
    const tab = searchParams?.get('tab');
    if (tab === 'portfolio') {
      setActiveTab('portfolio');
    } else {
      setActiveTab('market');
    }
  }, [searchParams]);
  const { connected: isConnected } = useWallet();

  const { pools, isLoading: isLoadingPools, error } = useAleoPools();

  const {
    categoryFilter,
    setCategoryFilter,
    searchQuery,
    setSearchQuery,
    filteredMarkets,
    sort,
    setSort,
  } = useMarkets(pools);

  const categoryCounts = useMemo(() => {
    const now = Date.now();
    const oneDayAgo = now - 24 * 60 * 60 * 1000;
    const counts: Record<string, number> = {
      all: pools.length,
      trending: pools.filter((m) => m.traders >= 3 || m.volumeRaw >= 5_000_000).length,
      breaking: pools.filter((m) => m.status === 'live' && m.change !== 0).length,
      new: pools.filter((m) => m.endTimestamp > oneDayAgo / 1000 || pools.indexOf(m) < 3).length,
      Crypto: 0, DeFi: 0, Tech: 0, AI: 0, Finance: 0,
      Politics: 0, Sports: 0, Iran: 0, Oil: 0, Culture: 0, Climate: 0, Science: 0,
    };
    pools.forEach((m) => {
      if (counts[m.category] !== undefined) {
        counts[m.category]++;
      }
    });
    return counts;
  }, [pools]);

  const handleLogoClick = useCallback(() => {
    router.push('/', { scroll: false });
  }, [router]);

  const handleTabChange = useCallback((tab: 'market' | 'portfolio') => {
    if (tab === 'portfolio') {
      router.push('/?tab=portfolio', { scroll: false });
    } else {
      router.push('/', { scroll: false });
    }
  }, [router]);

  const liveMarkets = useMemo(
    () => pools.filter((m) => m.status === 'live'),
    [pools]
  );

  const newMarkets = useMemo(
    () => [...pools].sort((a, b) => b.endTimestamp - a.endTimestamp).slice(0, 5),
    [pools]
  );

  const sidebarProps = {
    categoryFilter,
    onCategoryChange: setCategoryFilter,
    sort,
    onSortChange: setSort,
    categoryCounts,
  };

  return (
    <>
      <Navbar
        activeTab={activeTab}
        onTabChange={handleTabChange}
        onLogoClick={handleLogoClick}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
      />

      <main className="max-w-[1400px] mx-auto px-4 sm:px-6 py-5">
        {activeTab === 'portfolio' ? (
          <Portfolio isConnected={isConnected} />
        ) : (
          <div className="animate-fade-in">
            {error && (
              <div className="flex items-center gap-3 mb-4">
                <p className="text-[#ef4444]/70 text-[13px]">Error loading markets: {error}</p>
                <button
                  onClick={() => window.location.reload()}
                  className="text-[13px] text-[#0891b2] hover:text-[#3a7bf0] underline underline-offset-2"
                >
                  Retry
                </button>
              </div>
            )}

            {/* Category bar */}
            <div className="mb-5">
              <MarketSidebar {...sidebarProps} />
            </div>

            {/* Grid + Sidebar */}
            <div className="flex gap-6">
              <div className="flex-1 min-w-0">
                {isLoadingPools ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <MarketCardSkeleton key={i} />
                    ))}
                  </div>
                ) : filteredMarkets.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-20 text-center">
                    <p className="text-[#6b6d75] text-base mb-1">No markets found</p>
                    <p className="text-[#3a3a3e] text-[13px]">
                      {categoryFilter !== 'all' || searchQuery.trim()
                        ? 'Try a different filter.'
                        : 'No prediction markets available yet.'}
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                    {filteredMarkets.map((market) => (
                      <MarketCard key={market.id} market={market} />
                    ))}
                  </div>
                )}
              </div>

              {/* Right sidebar */}
              <aside className="hidden xl:block w-[280px] shrink-0 space-y-4">
                {newMarkets.length > 0 && (
                  <div className="rounded-xl border border-[#1a1a1e] bg-[#111113] overflow-hidden">
                    <div className="flex items-center gap-2 px-4 py-2.5 border-b border-[#1a1a1e]">
                      <Sparkles className="w-3.5 h-3.5 text-[#0891b2]" />
                      <span className="text-[13px] font-medium text-white">New Markets</span>
                    </div>
                    <div className="divide-y divide-[#1a1a1e]/50">
                      {newMarkets.map((market) => (
                        <NewMarketMini key={market.id} market={market} />
                      ))}
                    </div>
                  </div>
                )}

                {liveMarkets.length > 0 && (
                  <div className="rounded-xl border border-[#1a1a1e] bg-[#111113] overflow-hidden">
                    <div className="flex items-center gap-2 px-4 py-2.5 border-b border-[#1a1a1e]">
                      <Zap className="w-3.5 h-3.5 text-[#22c55e]" />
                      <span className="text-[13px] font-medium text-white">Live</span>
                      <span className="relative flex h-1.5 w-1.5 ml-0.5">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#22c55e] opacity-40" />
                        <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-[#22c55e]" />
                      </span>
                    </div>
                    <div className="divide-y divide-[#1a1a1e]/50">
                      {liveMarkets.slice(0, 5).map((market) => (
                        <LiveMarketMini key={market.id} market={market} />
                      ))}
                    </div>
                  </div>
                )}
              </aside>
            </div>
          </div>
        )}
      </main>
    </>
  );
}
