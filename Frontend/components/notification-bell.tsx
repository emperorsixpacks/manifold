'use client';

import { useState, useRef, useEffect } from 'react';
import { Bell } from 'lucide-react';
import { useNotifications } from '@/hooks/use-notifications';
import { cn } from '@/lib/utils';
import Link from 'next/link';

const NOTIFICATION_ICONS: Record<string, string> = {
  reveal_opening: '\u{1F513}',
  reveal_closing_soon: '\u23F0',
  market_resolved: '\u2705',
  winnings_claimable: '\u{1F4B0}',
  dispute_filed: '\u26A0\uFE0F',
};

function formatTimeAgo(timestamp: number): string {
  const seconds = Math.floor((Date.now() - timestamp) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function NotificationBell() {
  const [isOpen, setIsOpen] = useState(false);
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close on click outside
  useEffect(() => {
    if (!isOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [isOpen]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          'relative p-2 rounded-lg transition-colors duration-200',
          'hover:bg-[#1c1f2a]',
          isOpen ? 'bg-[#1c1f2a]' : 'bg-transparent'
        )}
      >
        <Bell className="w-5 h-5 text-[#8b8d97]" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[#ff4d4d] text-white text-[10px] font-bold">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 z-50 overflow-hidden rounded-xl border border-[#23262f] bg-[#161820] shadow-xl shadow-black/40">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-[#23262f]">
            <h3 className="text-sm font-semibold text-white">Notifications</h3>
            {unreadCount > 0 && (
              <button
                onClick={markAllAsRead}
                className="text-xs text-[#0891b2] hover:text-[#3a7bf0] transition-colors"
              >
                Mark all read
              </button>
            )}
          </div>

          {/* Notification list */}
          <div className="max-h-80 overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="py-8 text-center text-sm text-[#5a5c66]">
                No notifications yet
              </div>
            ) : (
              notifications.slice(0, 20).map((notification) => (
                <Link
                  key={notification.id}
                  href={`/market/${notification.marketId}`}
                  onClick={() => {
                    markAsRead(notification.id);
                    setIsOpen(false);
                  }}
                  className={cn(
                    'flex items-start gap-3 px-4 py-3 transition-colors duration-200 hover:bg-[#1c1f2a]',
                    !notification.read && 'bg-[#0891b2]/5'
                  )}
                >
                  <span className="text-lg shrink-0 mt-0.5">
                    {NOTIFICATION_ICONS[notification.type] || '\u{1F4E2}'}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className={cn(
                        'text-sm truncate',
                        notification.read ? 'text-[#8b8d97]' : 'text-white font-medium'
                      )}>
                        {notification.title}
                      </p>
                      {!notification.read && (
                        <span className="w-2 h-2 rounded-full bg-[#0891b2] shrink-0" />
                      )}
                    </div>
                    <p className="text-xs text-[#5a5c66] truncate mt-0.5">{notification.message}</p>
                    <p className="text-[10px] text-[#5a5c66] mt-1">{formatTimeAgo(notification.timestamp)}</p>
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
