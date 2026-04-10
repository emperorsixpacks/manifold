'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { getSocket } from '@/lib/websocket-client';
import type { Activity } from '@/types';

interface WSEvent {
  type: string;
  marketId: string;
  data: Record<string, unknown>;
  timestamp: number;
}

// Bucket exact amounts into ranges to preserve privacy
function bucketAmount(microcredits: number): string {
  const aleo = microcredits / 1_000_000;
  if (aleo < 1) return '<1 ALEO';
  if (aleo < 5) return '1-5 ALEO';
  if (aleo < 25) return '5-25 ALEO';
  if (aleo < 100) return '25-100 ALEO';
  return '100+ ALEO';
}

function wsEventToActivity(event: WSEvent): Activity | null {
  if (event.type === 'prediction_placed') {
    const option = event.data.option as number;
    const amount = event.data.amount as number;

    // Use anonymous label instead of prediction ID to avoid leaking identifiers
    return {
      user: 'Trader',
      action: 'bought',
      type: option === 1 ? 'Yes' : option === 2 ? 'No' : `Option ${option}`,
      amount: bucketAmount(amount),
      time: new Date(event.timestamp).toLocaleTimeString(),
    };
  }
  return null;
}

const MAX_EVENTS = 50;

export function useActivityFeed(marketId?: string) {
  const [activities, setActivities] = useState<Activity[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const activitiesRef = useRef<Activity[]>([]);

  const addActivity = useCallback((activity: Activity) => {
    activitiesRef.current = [activity, ...activitiesRef.current].slice(0, MAX_EVENTS);
    setActivities([...activitiesRef.current]);
  }, []);

  useEffect(() => {
    const socket = getSocket();

    const handleConnect = () => setIsConnected(true);
    const handleDisconnect = () => setIsConnected(false);

    const handleEvent = (event: WSEvent) => {
      if (marketId && event.marketId !== marketId) return;

      const activity = wsEventToActivity(event);
      if (activity) {
        addActivity(activity);
      }
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('market_event', handleEvent);

    setIsConnected(socket.connected);

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('market_event', handleEvent);
    };
  }, [marketId, addActivity]);

  return {
    activities,
    isConnected,
  };
}
