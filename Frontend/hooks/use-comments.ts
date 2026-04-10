'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

export interface Comment {
  id: number;
  market_id: string;
  wallet_address: string;
  content: string;
  sentiment: 'bullish' | 'bearish' | null;
  parent_id: number | null;
  created_at: string;
}

async function fetchComments(marketId: string): Promise<Comment[]> {
  const response = await fetch(`/api/comments?marketId=${encodeURIComponent(marketId)}`);
  if (!response.ok) throw new Error('Failed to fetch comments');
  return response.json();
}

async function postComment(
  marketId: string,
  walletAddress: string,
  content: string,
  sentiment: string | null = null,
  parentId: number | null = null
): Promise<Comment> {
  const response = await fetch('/api/comments', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ marketId, wallet_address: walletAddress, content, sentiment, parent_id: parentId }),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to post comment');
  }
  return response.json();
}

export function useComments(marketId: string) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['comments', marketId],
    queryFn: () => fetchComments(marketId),
    refetchInterval: 30000,
    enabled: !!marketId,
  });

  const mutation = useMutation({
    mutationFn: ({ walletAddress, content, sentiment, parentId }: {
      walletAddress: string;
      content: string;
      sentiment?: string | null;
      parentId?: number | null;
    }) => postComment(marketId, walletAddress, content, sentiment || null, parentId || null),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['comments', marketId] });
    },
  });

  return {
    comments: query.data || [],
    isLoading: query.isLoading,
    error: query.error,
    postComment: mutation.mutate,
    isPosting: mutation.isPending,
    postError: mutation.error,
  };
}
