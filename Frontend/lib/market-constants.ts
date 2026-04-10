import { TrendingUp, Wallet, Cpu, Brain, Landmark, Globe, Droplets, Trophy, Palette, CloudSun, FlaskConical } from 'lucide-react';

export const OPTION_COLORS = ['#00c278', '#ff4d4d', '#0891b2', '#8b5cf6'];

export const CATEGORY_ICONS: Record<string, { icon: React.ElementType; color: string; bg: string }> = {
  Crypto: { icon: TrendingUp, color: '#00c278', bg: '#00c278' },
  DeFi: { icon: Wallet, color: '#0891b2', bg: '#0891b2' },
  Tech: { icon: Cpu, color: '#8b5cf6', bg: '#8b5cf6' },
  AI: { icon: Brain, color: '#ff9800', bg: '#ff9800' },
  Finance: { icon: Landmark, color: '#0891b2', bg: '#0891b2' },
  Politics: { icon: Landmark, color: '#ef4444', bg: '#ef4444' },
  Sports: { icon: Trophy, color: '#f59e0b', bg: '#f59e0b' },
  Iran: { icon: Globe, color: '#10b981', bg: '#10b981' },
  Oil: { icon: Droplets, color: '#6366f1', bg: '#6366f1' },
  Culture: { icon: Palette, color: '#ec4899', bg: '#ec4899' },
  Climate: { icon: CloudSun, color: '#06b6d4', bg: '#06b6d4' },
  Science: { icon: FlaskConical, color: '#a855f7', bg: '#a855f7' },
};
