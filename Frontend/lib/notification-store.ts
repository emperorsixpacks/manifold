export interface Notification {
  id: string;
  type: 'reveal_opening' | 'reveal_closing_soon' | 'market_resolved' | 'winnings_claimable' | 'dispute_filed';
  title: string;
  message: string;
  marketId: string;
  timestamp: number;
  read: boolean;
}

const STORAGE_KEY = 'blockseer_notifications';
const MAX_NOTIFICATIONS = 50;

export function getNotifications(): Notification[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function addNotification(notification: Omit<Notification, 'id' | 'timestamp' | 'read'>): Notification {
  const newNotif: Notification = {
    ...notification,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: Date.now(),
    read: false,
  };
  const existing = getNotifications();
  // Dedupe by type+marketId within last 5 minutes
  const isDuplicate = existing.some(
    n => n.type === newNotif.type && n.marketId === newNotif.marketId && Date.now() - n.timestamp < 300000
  );
  if (isDuplicate) return newNotif;

  const updated = [newNotif, ...existing].slice(0, MAX_NOTIFICATIONS);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  return newNotif;
}

export function markAsRead(id: string): void {
  const notifications = getNotifications();
  const updated = notifications.map(n => n.id === id ? { ...n, read: true } : n);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
}

export function markAllAsRead(): void {
  const notifications = getNotifications();
  const updated = notifications.map(n => ({ ...n, read: true }));
  localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
}

export function getUnreadCount(): number {
  return getNotifications().filter(n => !n.read).length;
}
