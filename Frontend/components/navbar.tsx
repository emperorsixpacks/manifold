'use client';

import { useState, useEffect, useCallback } from 'react';
import { ChevronDown, LogOut, Copy, Check, Search, X, Settings, BarChart3, Wallet, Trophy } from 'lucide-react';
import { NotificationBell } from '@/components/notification-bell';
import { ManifoldLogo } from '@/components/ui/logo';
import Link from 'next/link';
import { useWallet } from '@provablehq/aleo-wallet-adaptor-react';
import { WalletReadyState, WalletName, WalletDecryptPermission } from '@provablehq/aleo-wallet-standard';
import { Network } from '@provablehq/aleo-types';
import { cn, truncateAddress } from '@/lib/utils';
import { useWalletBalance } from '@/hooks/use-wallet-balance';
import { useWalletReconnect } from '@/components/providers';

const PROGRAMS = ['manifoldpredictionv9.aleo', 'credits.aleo'];

interface NavbarProps {
  activeTab: 'market' | 'portfolio';
  onTabChange: (tab: 'market' | 'portfolio') => void;
  onLogoClick?: () => void;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
}

const ADMIN_ADDRESS = process.env.NEXT_PUBLIC_ADMIN_ADDRESS || 'aleo12zz8gkxwgnqfhyaryyauvvsyvw0mnfzs2eu6scrt5jsv2f9klqxqcsa9sd';

export function Navbar({
  activeTab,
  onTabChange,
  onLogoClick,
  searchQuery = '',
  onSearchChange,
}: NavbarProps) {
  const [showAccountMenu, setShowAccountMenu] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const { address: walletAddress, connected, connecting, disconnect, wallets, selectWallet, connect } = useWallet();
  const reconnectWallet = useWalletReconnect();
  const [showWalletModal, setShowWalletModal] = useState(false);
  const { balance: privateBalance, isLoading: balanceLoading } = useWalletBalance();
  const address = walletAddress || '';

  // Fetch public ALEO balance from credits.aleo/account mapping
  const [publicBalance, setPublicBalance] = useState(0);
  useEffect(() => {
    if (!address) { setPublicBalance(0); return; }
    const url = `https://api.explorer.provable.com/v1/testnet/program/credits.aleo/mapping/account/${address}`;
    fetch(url, { signal: AbortSignal.timeout(10000) })
      .then(res => res.ok ? res.text() : Promise.reject())
      .then(text => {
        const cleaned = text.replace(/["\s]/g, '').replace(/u64$/, '');
        const microcredits = parseInt(cleaned, 10) || 0;
        setPublicBalance(microcredits / 1_000_000);
      })
      .catch(() => setPublicBalance(0));
  }, [address]);

  const walletBalance = privateBalance + publicBalance;

  // Respect portfolio privacy toggle from localStorage
  const [privacyMode, setPrivacyMode] = useState(false);
  useEffect(() => {
    const stored = localStorage.getItem('portfolio_privacy');
    setPrivacyMode(stored === 'true');
    // Listen for same-tab toggle events from portfolio component
    const handlePrivacyToggle = (e: Event) => {
      setPrivacyMode((e as CustomEvent).detail as boolean);
    };
    // Listen for cross-tab changes
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'portfolio_privacy') setPrivacyMode(e.newValue === 'true');
    };
    window.addEventListener('privacy-toggle', handlePrivacyToggle);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('privacy-toggle', handlePrivacyToggle);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const [connectingTimedOut, setConnectingTimedOut] = useState(false);
  useEffect(() => {
    if (connecting) {
      setConnectingTimedOut(false);
      const timer = setTimeout(() => setConnectingTimedOut(true), 4000);
      return () => clearTimeout(timer);
    }
  }, [connecting]);

  const showConnecting = connecting && !connectingTimedOut && !connected;

  const [connectStatus, setConnectStatus] = useState<string | null>(null);

  const handleConnect = () => setShowWalletModal(true);

  const installedWallets = wallets.filter(w => w.readyState === WalletReadyState.INSTALLED);
  const otherWallets = wallets.filter(w => w.readyState !== WalletReadyState.INSTALLED);
  const allDisplayWallets = [...installedWallets, ...otherWallets];

  const handleSelectWallet = async (walletName: WalletName) => {
    setShowWalletModal(false);
    setConnectStatus(`Connecting to ${walletName}...`);

    // Find the actual adapter instance from the wallets array
    const targetWallet = wallets.find(w => w.adapter.name === walletName);
    if (!targetWallet) {
      setConnectStatus('Wallet not found. Please install it.');
      setTimeout(() => setConnectStatus(null), 4000);
      return;
    }

    // If stuck in connecting state, remount to reset internal isConnecting ref
    if (connecting) {
      reconnectWallet();
      // After remount this handler dies. Store name so we can retry.
      try { localStorage.setItem('walletName', JSON.stringify(walletName)); } catch {}
      return;
    }

    // Tell the library which wallet we picked (updates React state + localStorage)
    selectWallet(walletName);

    // Call adapter.connect() DIRECTLY on the adapter instance.
    // We cannot rely on the library's connect() because selectWallet() updates
    // React state asynchronously — when connect() runs, the library's internal
    // `wallet` ref is still null, so it silently does nothing.
    // Calling adapter.connect() directly bypasses this race condition and
    // triggers the wallet extension popup from this click handler (user gesture).
    try {
      await targetWallet.adapter.connect(
        Network.TESTNET,
        WalletDecryptPermission.OnChainHistory,
        PROGRAMS
      );
      console.log('[Wallet] Connected via adapter.connect()!');
      setConnectStatus(null);
    } catch (err: any) {
      console.error('[Wallet] adapter.connect() failed:', err);
      setConnectStatus(`Failed to connect. Try again.`);
      setTimeout(() => setConnectStatus(null), 5000);
    }
  };

  // Clear status when connected
  useEffect(() => {
    if (connected && connectStatus) {
      setConnectStatus(null);
    }
  }, [connected, connectStatus]);

  const handleCopyAddress = () => {
    if (address) {
      navigator.clipboard.writeText(address);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (!showAccountMenu) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowAccountMenu(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [showAccountMenu]);

  const closeAccountMenu = useCallback(() => setShowAccountMenu(false), []);

  return (
    <>
      <nav
        className={cn(
          'sticky top-0 z-50 transition-all duration-200',
          'border-b border-[#151518]',
          'bg-[#090909]/95 backdrop-blur-sm',
          scrolled && 'shadow-lg shadow-black/20'
        )}
      >
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6">
          <div className="flex items-center h-14 gap-4">
            {/* Left: Logo + Nav */}
            <div className="flex items-center gap-7 shrink-0">
              <div className="flex items-center gap-2 cursor-pointer" onClick={onLogoClick}>
                <ManifoldLogo size={24} />
                <span className="text-sm font-bold tracking-wide text-white hidden sm:inline uppercase">
                  Manifold
                </span>
              </div>

              <div className="hidden md:flex items-center gap-5">
                <button
                  onClick={() => onTabChange('market')}
                  className={cn(
                    'text-[13px] transition-colors',
                    activeTab === 'market'
                      ? 'text-white font-semibold'
                      : 'text-[#6b6d75] hover:text-white font-medium'
                  )}
                >
                  Markets
                </button>
                <button
                  onClick={() => onTabChange('portfolio')}
                  className={cn(
                    'text-[13px] transition-colors',
                    activeTab === 'portfolio'
                      ? 'text-white font-semibold'
                      : 'text-[#6b6d75] hover:text-white font-medium'
                  )}
                >
                  Portfolio
                </button>
                <Link
                  href="/leaderboard"
                  className="text-[13px] font-medium text-[#6b6d75] hover:text-white transition-colors no-underline"
                >
                  Leaderboard
                </Link>
                <Link
                  href="/govern"
                  className="text-[13px] font-medium text-[#6b6d75] hover:text-white transition-colors no-underline"
                >
                  Govern
                </Link>
              </div>
            </div>

            {/* Center: Search */}
            <div className="hidden lg:flex flex-1 max-w-lg mx-auto">
              <div className="relative w-full">
                <Search
                  className={cn(
                    'absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 transition-colors',
                    isSearchFocused ? 'text-[#0891b2]' : 'text-[#3a3a3e]'
                  )}
                />
                <input
                  type="text"
                  placeholder="Search Markets"
                  value={searchQuery}
                  onChange={(e) => onSearchChange?.(e.target.value)}
                  onFocus={() => setIsSearchFocused(true)}
                  onBlur={() => setIsSearchFocused(false)}
                  className={cn(
                    'w-full rounded-full pl-9 pr-10 py-[7px] text-[13px] text-white transition-all',
                    'placeholder:text-[#3a3a3e] focus:outline-none',
                    isSearchFocused
                      ? 'bg-[#111113] border border-[#2a2a2e]'
                      : 'bg-[#111113] border border-[#1a1a1e] hover:border-[#222]'
                  )}
                />
                {searchQuery ? (
                  <button
                    onClick={() => onSearchChange?.('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#3a3a3e] hover:text-[#8b8d97]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <kbd className="absolute right-3 top-1/2 -translate-y-1/2 text-[9px] text-[#3a3a3e] border border-[#1e1e21] rounded px-1.5 py-0.5 font-mono">/</kbd>
                )}
              </div>
            </div>

            {/* Right */}
            <div className="flex items-center gap-3 shrink-0">
              {connected && address ? (
                <>
                  <div className="hidden lg:flex items-center gap-1.5 text-[13px] text-[#6b6d75]">
                    <span>Balance</span>
                    <span className="font-mono text-white text-xs tabular-nums">
                      {balanceLoading ? '--' : privacyMode ? '•••••' : `${walletBalance.toFixed(2)} ALEO`}
                    </span>
                  </div>

                  <NotificationBell />

                  <div className="relative">
                    <button
                      onClick={() => setShowAccountMenu(!showAccountMenu)}
                      className="w-7 h-7 rounded-full bg-gradient-to-br from-[#0891b2] to-[#7c5cf6] flex items-center justify-center hover:opacity-90 transition-opacity"
                    >
                      <span className="text-[9px] font-bold text-white">{address.slice(4, 6).toUpperCase()}</span>
                    </button>

                    {showAccountMenu && (
                      <>
                        <div className="fixed inset-0 z-40" onClick={closeAccountMenu} />
                        <div className="absolute right-0 mt-2 w-56 z-50 rounded-xl border border-[#1a1a1e] bg-[#111113] shadow-2xl shadow-black/50">
                          <div className="px-4 py-3 border-b border-[#1a1a1e]">
                            <p className="text-[10px] uppercase tracking-wider text-[#3a3a3e] mb-1">Connected</p>
                            <p className="text-xs font-mono text-white">{truncateAddress(address)}</p>
                          </div>
                          <div className="p-1">
                            <button
                              onClick={handleCopyAddress}
                              className="w-full flex items-center gap-2.5 px-3 py-2 text-[13px] text-[#6b6d75] hover:bg-[#1a1a1e] rounded-lg transition-colors"
                            >
                              {copied ? <Check className="w-3.5 h-3.5 text-[#22c55e]" /> : <Copy className="w-3.5 h-3.5" />}
                              {copied ? 'Copied!' : 'Copy Address'}
                            </button>
                            {address === ADMIN_ADDRESS && (
                              <>
                                <Link
                                  href="/admin"
                                  onClick={closeAccountMenu}
                                  className="w-full flex items-center gap-2.5 px-3 py-2 text-[13px] text-[#0891b2] hover:bg-[#1a1a1e] rounded-lg transition-colors"
                                >
                                  <Settings className="w-3.5 h-3.5" />
                                  Admin Panel
                                </Link>
                                <Link
                                  href="/admin/dashboard"
                                  onClick={closeAccountMenu}
                                  className="w-full flex items-center gap-2.5 px-3 py-2 text-[13px] text-[#0891b2] hover:bg-[#1a1a1e] rounded-lg transition-colors"
                                >
                                  <BarChart3 className="w-3.5 h-3.5" />
                                  Dashboard
                                </Link>
                              </>
                            )}
                            <div className="my-0.5 border-t border-[#1a1a1e]" />
                            <button
                              onClick={() => { disconnect(); closeAccountMenu(); }}
                              className="w-full flex items-center gap-2.5 px-3 py-2 text-[13px] text-[#ef4444] hover:bg-[#ef4444]/5 rounded-lg transition-colors"
                            >
                              <LogOut className="w-3.5 h-3.5" />
                              Disconnect
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                </>
              ) : (
                <button
                  onClick={handleConnect}
                  className={cn(
                    'flex items-center gap-2 px-4 py-[7px] rounded-full text-[13px] font-medium transition-all',
                    'bg-[#0891b2] text-white hover:bg-[#3a7bf0]',
                    showConnecting && 'opacity-70 cursor-wait'
                  )}
                >
                  {showConnecting ? (
                    <>
                      <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                      Connecting...
                    </>
                  ) : (
                    'Connect Wallet'
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Mobile Search */}
          {activeTab === 'market' && (
            <div className="lg:hidden pb-2.5">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#3a3a3e]" />
                <input
                  type="text"
                  placeholder="Search Markets"
                  value={searchQuery}
                  onChange={(e) => onSearchChange?.(e.target.value)}
                  className="w-full rounded-full pl-9 pr-9 py-[7px] text-[13px] text-white bg-[#111113] border border-[#1a1a1e] placeholder:text-[#3a3a3e] focus:outline-none focus:border-[#2a2a2e]"
                />
                {searchQuery && (
                  <button
                    onClick={() => onSearchChange?.('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#3a3a3e] hover:text-[#8b8d97]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </nav>

      {/* Connection status banner */}
      {connectStatus && (
        <div className="sticky top-14 z-40 bg-[#0891b2]/10 border-b border-[#0891b2]/20 px-4 py-2 flex items-center justify-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-[#0891b2] animate-pulse" />
          <span className="text-[12px] text-[#0891b2] font-medium">{connectStatus}</span>
          <span className="text-[10px] text-[#0891b2]/50">Check your wallet extension popup</span>
        </div>
      )}

      {/* Mobile Bottom Tab */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-50 border-t border-[#151518] bg-[#090909]/95 backdrop-blur-sm">
        <div className="flex items-center justify-around h-13">
          <button
            onClick={() => onTabChange('market')}
            className={cn(
              'flex flex-col items-center gap-0.5 px-6 py-2',
              activeTab === 'market' ? 'text-[#0891b2]' : 'text-[#3a3a3e]'
            )}
          >
            <BarChart3 className="w-4.5 h-4.5" />
            <span className="text-[10px] font-medium">Markets</span>
          </button>
          <button
            onClick={() => onTabChange('portfolio')}
            className={cn(
              'flex flex-col items-center gap-0.5 px-6 py-2',
              activeTab === 'portfolio' ? 'text-[#0891b2]' : 'text-[#3a3a3e]'
            )}
          >
            <Wallet className="w-4.5 h-4.5" />
            <span className="text-[10px] font-medium">Portfolio</span>
          </button>
          <Link
            href="/leaderboard"
            className="flex flex-col items-center gap-0.5 px-6 py-2 text-[#3a3a3e]"
          >
            <Trophy className="w-4.5 h-4.5" />
            <span className="text-[10px] font-medium">Leaders</span>
          </Link>
        </div>
      </div>

      {/* Custom Wallet Connect Modal */}
      {showWalletModal && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/70" onClick={() => setShowWalletModal(false)} />
          <div className="relative z-[10000] w-full max-w-sm bg-[#111113] border border-[#1a1a1e] rounded-xl shadow-2xl shadow-black/60">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#1a1a1e]">
              <h3 className="text-[15px] font-semibold text-white">Connect an Aleo Wallet</h3>
              <button
                onClick={() => setShowWalletModal(false)}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-[#3a3a3e] hover:text-white hover:bg-[#1a1a1e] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 space-y-1">
              {allDisplayWallets.length === 0 && (
                <div className="py-8 text-center">
                  <Wallet className="w-8 h-8 text-[#1a1a1e] mx-auto mb-3" />
                  <p className="text-[13px] text-[#8b8d97] mb-1">No wallets detected</p>
                  <p className="text-[11px] text-[#3a3a3e]">Install Shield, Leo, Puzzle, or Galileo wallet extension</p>
                </div>
              )}
              {allDisplayWallets.map((w) => {
                const installed = w.readyState === WalletReadyState.INSTALLED;
                return (
                  <button
                    key={w.adapter.name}
                    onClick={() => handleSelectWallet(w.adapter.name)}
                    className="w-full flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-[#1a1a1e] transition-colors group"
                  >
                    {w.adapter.icon && (
                      <img src={w.adapter.icon} alt={w.adapter.name} className="w-8 h-8 rounded-lg" />
                    )}
                    <div className="flex-1 text-left">
                      <span className="text-[13px] font-medium text-white group-hover:text-white">{w.adapter.name}</span>
                    </div>
                    {installed ? (
                      <span className="text-[10px] font-medium text-[#22c55e] bg-[#22c55e]/10 px-2 py-0.5 rounded-full">Detected</span>
                    ) : (
                      <span className="text-[10px] font-medium text-[#3a3a3e]">Not installed</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
