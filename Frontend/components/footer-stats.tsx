import { formatNumber } from '@/lib/utils';
import Link from 'next/link';

interface FooterStatsProps {
  totalVolume: string;
  activeTraders: number;
  totalMarkets: number;
  zkPrivacy: string;
}

export function FooterStats({ totalVolume, activeTraders, totalMarkets, zkPrivacy }: FooterStatsProps) {
  return (
    <footer className="mt-12 border-t border-[#1a1a1e]">
      <div className="py-6 grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="text-center">
          <div className="text-base font-bold text-white font-mono tabular-nums">{totalVolume}</div>
          <div className="text-[11px] text-[#3a3a3e] mt-0.5">Volume</div>
        </div>
        <div className="text-center">
          <div className="text-base font-bold text-white font-mono tabular-nums">{formatNumber(activeTraders)}</div>
          <div className="text-[11px] text-[#3a3a3e] mt-0.5">Traders</div>
        </div>
        <div className="text-center">
          <div className="text-base font-bold text-white font-mono tabular-nums">{totalMarkets}</div>
          <div className="text-[11px] text-[#3a3a3e] mt-0.5">Markets</div>
        </div>
        <div className="text-center">
          <div className="text-base font-bold text-white font-mono tabular-nums">{zkPrivacy}</div>
          <div className="text-[11px] text-[#3a3a3e] mt-0.5">ZK Private</div>
        </div>
      </div>

      <div className="py-3 border-t border-[#1a1a1e] flex flex-col sm:flex-row items-center justify-between gap-2">
        <span className="text-[11px] text-[#1e1e21]">Manifold v8 · Aleo</span>
        <div className="flex items-center gap-4 text-[11px] text-[#3a3a3e]">
          <Link href="/leaderboard" className="hover:text-[#6b6d75] transition-colors">Leaderboard</Link>
          <Link href="/create" className="hover:text-[#6b6d75] transition-colors">Create</Link>
        </div>
      </div>
    </footer>
  );
}
