'use client';

import { Activity } from '@/types';
import { cn } from '@/lib/utils';
import { useState, useEffect, useRef } from 'react';
import { ArrowUpRight, ArrowDownRight, Zap, TrendingUp } from 'lucide-react';
import { useActivityFeed } from '@/hooks/use-activity-feed';

interface ActivityFeedProps {
  activities?: Activity[];
  marketId?: string;
}

export function ActivityFeed({ activities: propActivities, marketId }: ActivityFeedProps) {
  const { activities: wsActivities, isConnected } = useActivityFeed(marketId);
  const activities = propActivities || wsActivities;

  const [displayedActivities, setDisplayedActivities] = useState<(Activity & { _id: number })[]>([]);
  const [newItemIds, setNewItemIds] = useState<Set<number>>(new Set());
  const idCounter = useRef(0);
  const isInitialMount = useRef(true);

  // Initialize activities on mount
  useEffect(() => {
    const initial = activities.map((a) => ({ ...a, _id: idCounter.current++ }));
    setDisplayedActivities(initial);
    isInitialMount.current = false;
  }, []);

  // Detect new activities added after initial mount
  useEffect(() => {
    if (isInitialMount.current) return;

    const currentCount = displayedActivities.length;
    if (activities.length > currentCount) {
      const newActivities = activities.slice(0, activities.length - currentCount).map((a) => ({
        ...a,
        _id: idCounter.current++,
      }));

      const newIdList = newActivities.map((a) => a._id);
      setNewItemIds((prev) => {
        const next = new Set(prev);
        newIdList.forEach((id) => next.add(id));
        return next;
      });
      setDisplayedActivities((prev) => [...newActivities, ...prev]);

      setTimeout(() => {
        setNewItemIds((prev) => {
          const next = new Set(prev);
          newIdList.forEach((id) => next.delete(id));
          return next;
        });
      }, 1200);
    }
  }, [activities.length]);

  return (
    <div className="rounded-xl bg-[#0f1114] border border-[#1a1d24] overflow-hidden">
      <div className="p-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2.5">
            <Zap className="w-4 h-4 text-[#0891b2]" />
            <h2 className="text-base font-semibold text-white tracking-tight">Live Activity</h2>
            <div className={cn(
              "flex items-center gap-1.5 ml-2 px-2 py-0.5 rounded-full border",
              isConnected
                ? "bg-[#00c278]/10 border-[#00c278]/20"
                : "bg-[#5a5c66]/10 border-[#5a5c66]/20"
            )}>
              <div className={cn(
                "w-1.5 h-1.5 rounded-full",
                isConnected ? "bg-[#00c278] animate-pulse" : "bg-[#5a5c66]"
              )} />
              <span className={cn(
                "text-[10px] font-medium uppercase tracking-wider",
                isConnected ? "text-[#00c278]" : "text-[#5a5c66]"
              )}>
                {isConnected ? 'Live' : 'Paused'}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-[#5a5c66]">
            <TrendingUp className="w-3 h-3" />
            <span>{activities.length} trades</span>
          </div>
        </div>

        {/* Activity list */}
        <div className="space-y-1">
          {displayedActivities.map((activity) => (
            <ActivityItem
              key={activity._id}
              activity={activity}
              isNew={newItemIds.has(activity._id)}
            />
          ))}

          {displayedActivities.length === 0 && (
            <div className="flex items-center justify-center py-8 text-[#5a5c66] text-sm">
              No activity yet
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ActivityItem({
  activity,
  isNew,
}: {
  activity: Activity;
  isNew: boolean;
}) {
  const isBuy = activity.action === 'bought';
  const isYes = activity.type === 'yes';

  const userHash = activity.user.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
  const hue1 = userHash % 360;

  return (
    <div
      className={cn(
        'group flex items-center justify-between py-3 px-3 -mx-3 rounded-xl',
        'transition-colors duration-200 hover:bg-[#151820]',
        isNew && 'bg-[#0f1114]'
      )}
    >
      <div className="flex items-center gap-3">
        {/* Avatar */}
        <div
          className="w-9 h-9 rounded-full p-[2px]"
          style={{
            background: `linear-gradient(135deg, hsl(${hue1}, 70%, 55%), hsl(${(hue1 + 60) % 360}, 70%, 55%))`,
          }}
        >
          <div className="w-full h-full rounded-full bg-[#0f1114] flex items-center justify-center">
            <span
              className="text-[10px] font-bold tracking-wide"
              style={{ color: `hsl(${hue1}, 60%, 70%)` }}
            >
              {activity.user.slice(0, 2).toUpperCase()}
            </span>
          </div>
        </div>

        {/* Action info */}
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-1.5">
            <div
              className={cn(
                'flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider',
                isBuy
                  ? 'bg-[#00c278]/10 text-[#00c278] border border-[#00c278]/20'
                  : 'bg-[#ff4d4d]/10 text-[#ff4d4d] border border-[#ff4d4d]/20'
              )}
            >
              {isBuy ? (
                <ArrowUpRight className="w-2.5 h-2.5" />
              ) : (
                <ArrowDownRight className="w-2.5 h-2.5" />
              )}
              {isBuy ? 'Buy' : 'Sell'}
            </div>
            <span
              className={cn(
                'text-sm font-medium',
                isYes ? 'text-[#0891b2]' : 'text-[#8b8d97]'
              )}
            >
              {activity.type.charAt(0).toUpperCase() + activity.type.slice(1)}
            </span>
          </div>
          <span className="text-[11px] text-[#5a5c66]">{activity.time}</span>
        </div>
      </div>

      {/* Amount */}
      <span className="text-sm font-semibold tabular-nums text-[#e8e9ed]">
        {activity.amount}
      </span>
    </div>
  );
}
