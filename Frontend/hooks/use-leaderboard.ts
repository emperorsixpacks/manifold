'use client';

import { useQuery } from '@tanstack/react-query';

export interface LeaderboardEntry {
  wallet_address: string;
  total_volume: string;
  win_count: number;
  total_predictions: number;
  markets_created: number;
  win_rate: number;
}

async function fetchLeaderboard(sort: string, limit: number): Promise<LeaderboardEntry[]> {
  const response = await fetch(`/api/leaderboard?sort=${sort}&limit=${limit}`);
  if (!response.ok) throw new Error('Failed to fetch leaderboard');
  return response.json();
}

export function useLeaderboard(sort: string = 'volume', limit: number = 20) {
  const query = useQuery({
    queryKey: ['leaderboard', sort, limit],
    queryFn: () => fetchLeaderboard(sort, limit),
    refetchInterval: 60000,
  });

  return {
    entries: query.data || [],
    isLoading: query.isLoading,
    error: query.error,
  };
}
