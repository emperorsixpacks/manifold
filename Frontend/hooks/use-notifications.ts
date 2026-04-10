'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useAleoPools } from '@/hooks';
import { useWallet } from '@provablehq/aleo-wallet-adaptor-react';
import {
  Notification,
  getNotifications,
  addNotification,
  markAsRead,
  markAllAsRead,
  getUnreadCount,
} from '@/lib/notification-store';
import type { Market } from '@/types';

export function useNotifications() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const { pools } = useAleoPools();
  const { connected } = useWallet();
  const prevPoolsRef = useRef<Map<string, Market>>(new Map());

  // Refresh from localStorage
  const refresh = useCallback(() => {
    setNotifications(getNotifications());
    setUnreadCount(getUnreadCount());
  }, []);

  // Initial load
  useEffect(() => {
    refresh();
  }, [refresh]);

  // Detect market state changes
  useEffect(() => {
    if (!connected || pools.length === 0) return;

    const prevPools = prevPoolsRef.current;
    const currentPools = new Map(pools.map(p => [p.id, p]));

    for (const pool of pools) {
      const prev = prevPools.get(pool.id);
      if (!prev) continue; // First time seeing this market

      // Reveal window opened
      if (!prev.isInRevealWindow && pool.isInRevealWindow) {
        addNotification({
          type: 'reveal_opening',
          title: 'Reveal Window Open',
          message: `"${pool.title}" is now in reveal window`,
          marketId: pool.id,
        });
      }

      // Reveal window closing soon (< 5 min left)
      if (pool.isInRevealWindow && pool.revealWindowEnd) {
        const timeLeft = pool.revealWindowEnd * 1000 - Date.now();
        if (timeLeft > 0 && timeLeft < 300000 && !prev.isInRevealWindow) {
          addNotification({
            type: 'reveal_closing_soon',
            title: 'Reveal Closing Soon',
            message: `"${pool.title}" reveal window closes in ${Math.ceil(timeLeft / 60000)} minutes`,
            marketId: pool.id,
          });
        }
      }

      // Market resolved
      if (prev.status !== 'resolved' && pool.status === 'resolved') {
        addNotification({
          type: 'market_resolved',
          title: 'Market Resolved',
          message: `"${pool.title}" has been resolved`,
          marketId: pool.id,
        });
      }

      // Winnings claimable (resolved + dispute window passed)
      if (!prev.isClaimable && pool.isClaimable) {
        addNotification({
          type: 'winnings_claimable',
          title: 'Winnings Claimable',
          message: `You can now claim winnings from "${pool.title}"`,
          marketId: pool.id,
        });
      }

      // Dispute filed
      if (pool.isInDisputeWindow && !prev.isInDisputeWindow) {
        addNotification({
          type: 'dispute_filed',
          title: 'Dispute Filed',
          message: `"${pool.title}" has been disputed`,
          marketId: pool.id,
        });
      }
    }

    prevPoolsRef.current = currentPools;
    refresh();
  }, [pools, connected, refresh]);

  const handleMarkAsRead = useCallback((id: string) => {
    markAsRead(id);
    refresh();
  }, [refresh]);

  const handleMarkAllAsRead = useCallback(() => {
    markAllAsRead();
    refresh();
  }, [refresh]);

  return {
    notifications,
    unreadCount,
    markAsRead: handleMarkAsRead,
    markAllAsRead: handleMarkAllAsRead,
    refresh,
  };
}
