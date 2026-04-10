'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Lock, CheckCircle2, AlertTriangle, XCircle, LogIn, RefreshCw,
  ImageIcon, X, Shield, Clock, Users, BarChart3, Trash2,
  ChevronDown, Upload, Search, ArrowLeft,
} from 'lucide-react';
import Link from 'next/link';

interface Market {
  market_id: string;
  title: string;
  status: string;
  deadline: number;
  option_a_label: string;
  option_b_label: string;
  option_c_label: string;
  option_d_label: string;
  option_a_stakes: string;
  option_b_stakes: string;
  option_c_stakes: string;
  option_d_stakes: string;
  num_options: number;
  winning_option: number | null;
  creator_address: string | null;
  image_url?: string;
}

type Tab = 'all' | 'pending' | 'needs_resolution' | 'resolved' | 'disputed';

export default function AdminDashboard() {
  const [authenticated, setAuthenticated] = useState(false);
  const [checking, setChecking] = useState(true);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  const [markets, setMarkets] = useState<Market[]>([]);
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, number>>({});
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>('all');
  const [search, setSearch] = useState('');
  const [expandedMarket, setExpandedMarket] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/admin/session')
      .then((r) => r.json())
      .then((d) => setAuthenticated(d.authenticated))
      .catch(() => setAuthenticated(false))
      .finally(() => setChecking(false));
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoggingIn(true);
    setLoginError('');
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      if (res.ok) setAuthenticated(true);
      else setLoginError('Invalid credentials');
    } catch {
      setLoginError('Login failed');
    } finally {
      setLoggingIn(false);
    }
  };

  const fetchMarkets = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/markets');
      const data = await res.json();
      setMarkets(Array.isArray(data) ? data : []);
    } catch {
      setMessage({ type: 'error', text: 'Failed to fetch markets' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authenticated) fetchMarkets();
  }, [authenticated, fetchMarkets]);

  const handleAction = async (marketId: string, action: string, body: Record<string, unknown> = {}) => {
    setActionLoading(marketId);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/markets/${marketId}/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (res.ok) {
        setMessage({ type: 'success', text: data.message || `${action} succeeded` });
        fetchMarkets();
      } else {
        setMessage({ type: 'error', text: data.error || `${action} failed` });
      }
    } catch {
      setMessage({ type: 'error', text: 'Network error' });
    } finally {
      setActionLoading(null);
    }
  };

  const handleImageUpdate = useCallback((marketId: string, imageUrl: string) => {
    setMarkets((prev) => prev.map((m) => m.market_id === marketId ? { ...m, image_url: imageUrl || undefined } : m));
  }, []);

  const now = Math.floor(Date.now() / 1000);
  const counts = {
    all: markets.length,
    pending: markets.filter((m) => m.status === 'pending').length,
    needs_resolution: markets.filter((m) => m.status === 'locked' && m.deadline < now).length,
    resolved: markets.filter((m) => m.status === 'resolved').length,
    disputed: markets.filter((m) => m.status === 'disputed').length,
  };

  const filtered = markets.filter((m) => {
    const matchesSearch = !search || m.title.toLowerCase().includes(search.toLowerCase());
    if (!matchesSearch) return false;
    if (activeTab === 'all') return true;
    if (activeTab === 'pending') return m.status === 'pending';
    if (activeTab === 'needs_resolution') return m.status === 'locked' && m.deadline < now;
    if (activeTab === 'resolved') return m.status === 'resolved';
    if (activeTab === 'disputed') return m.status === 'disputed';
    return true;
  });

  const getOptionLabels = (m: Market): string[] => {
    const labels = [m.option_a_label, m.option_b_label];
    if (m.num_options >= 3 && m.option_c_label) labels.push(m.option_c_label);
    if (m.num_options >= 4 && m.option_d_label) labels.push(m.option_d_label);
    return labels;
  };

  const getOptionStakes = (m: Market): string[] => {
    const stakes = [m.option_a_stakes, m.option_b_stakes];
    if (m.num_options >= 3) stakes.push(m.option_c_stakes);
    if (m.num_options >= 4) stakes.push(m.option_d_stakes);
    return stakes;
  };

  const formatStake = (v: string) => (parseInt(v || '0') / 1_000_000).toFixed(2);

  const getStatusConfig = (m: Market) => {
    if (m.status === 'disputed') return { label: 'Disputed', color: '#ef4444', bg: '#ef4444' };
    if (m.status === 'resolved') return { label: 'Resolved', color: '#22c55e', bg: '#22c55e' };
    if (m.status === 'locked' && m.deadline < now) return { label: 'Needs Resolution', color: '#ff9800', bg: '#ff9800' };
    if (m.status === 'locked') return { label: 'Locked', color: '#ff9800', bg: '#ff9800' };
    return { label: 'Pending', color: '#0891b2', bg: '#0891b2' };
  };

  // === LOGIN SCREEN ===
  if (checking) {
    return (
      <div className="min-h-screen bg-[#090909] flex items-center justify-center">
        <div className="w-5 h-5 border-2 border-[#0891b2] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="min-h-screen bg-[#090909] flex items-center justify-center px-4">
        <div className="w-full max-w-[380px]">
          <div className="text-center mb-8">
            <div className="w-12 h-12 rounded-2xl bg-[#0891b2]/10 border border-[#0891b2]/20 flex items-center justify-center mx-auto mb-4">
              <Shield className="w-6 h-6 text-[#0891b2]" />
            </div>
            <h1 className="text-xl font-bold text-white">Admin Dashboard</h1>
            <p className="text-[12px] text-[#4a4a4e] mt-1">Sign in to manage markets</p>
          </div>

          <form onSubmit={handleLogin} className="rounded-2xl border border-[#2a2a2e] bg-[#111113] p-6 space-y-4">
            {loginError && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-[#ef4444]/5 border border-[#ef4444]/10">
                <XCircle className="w-3.5 h-3.5 text-[#ef4444] shrink-0" />
                <span className="text-[12px] text-[#ef4444]">{loginError}</span>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-medium text-[#6b6d75] mb-1.5">Username</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a0a0a] border border-[#2a2a2e] text-[13px] text-white focus:outline-none focus:border-[#0891b2]/40 transition-colors"
                autoFocus
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#6b6d75] mb-1.5">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a0a0a] border border-[#2a2a2e] text-[13px] text-white focus:outline-none focus:border-[#0891b2]/40 transition-colors"
              />
            </div>

            <button
              type="submit"
              disabled={loggingIn}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0891b2] text-white text-[13px] font-semibold hover:bg-[#0891b2]/80 disabled:opacity-50 transition-all active:scale-[0.98]"
            >
              {loggingIn ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <LogIn className="w-4 h-4" />
              )}
              {loggingIn ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // === MAIN DASHBOARD ===
  const TABS: { key: Tab; label: string; icon: React.ReactNode; color: string }[] = [
    { key: 'all', label: 'All Markets', icon: <BarChart3 className="w-3.5 h-3.5" />, color: '#8b8d97' },
    { key: 'needs_resolution', label: 'Needs Resolution', icon: <AlertTriangle className="w-3.5 h-3.5" />, color: '#ff9800' },
    { key: 'pending', label: 'Pending', icon: <Clock className="w-3.5 h-3.5" />, color: '#0891b2' },
    { key: 'resolved', label: 'Resolved', icon: <CheckCircle2 className="w-3.5 h-3.5" />, color: '#22c55e' },
    { key: 'disputed', label: 'Disputed', icon: <XCircle className="w-3.5 h-3.5" />, color: '#ef4444' },
  ];

  return (
    <div className="min-h-screen bg-[#090909]">
      {/* Header */}
      <div className="border-b border-[#1a1a1e] bg-[#0e0e10]">
        <div className="max-w-[1200px] mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#0891b2]/10 border border-[#0891b2]/20 flex items-center justify-center">
                <Shield className="w-4.5 h-4.5 text-[#0891b2]" />
              </div>
              <div>
                <h1 className="text-[15px] font-bold text-white">Admin Dashboard</h1>
                <p className="text-[11px] text-[#4a4a4e]">Manage and resolve prediction markets</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href="/"
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-[12px] text-[#6b6d75] hover:text-white border border-[#1a1a1e] hover:border-[#2a2a2e] bg-[#111113] transition-all no-underline"
              >
                <ArrowLeft className="w-3 h-3" />
                Back to App
              </Link>
              <button
                onClick={fetchMarkets}
                disabled={loading}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-[12px] text-white border border-[#1a1a1e] hover:border-[#2a2a2e] bg-[#111113] transition-all"
              >
                <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-[1200px] mx-auto px-6 py-5">
        {/* Stats cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
          {[
            { label: 'Total Markets', value: counts.all, color: '#8b8d97', icon: BarChart3 },
            { label: 'Needs Resolution', value: counts.needs_resolution, color: '#ff9800', icon: AlertTriangle },
            { label: 'Pending', value: counts.pending, color: '#0891b2', icon: Clock },
            { label: 'Disputed', value: counts.disputed, color: '#ef4444', icon: XCircle },
          ].map((stat) => (
            <div key={stat.label} className="rounded-xl border border-[#1a1a1e] bg-[#111113] p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] text-[#4a4a4e]">{stat.label}</span>
                <stat.icon className="w-3.5 h-3.5" style={{ color: stat.color }} />
              </div>
              <p className="text-2xl font-bold font-mono text-white">{stat.value}</p>
            </div>
          ))}
        </div>

        {/* Message banner */}
        {message && (
          <div
            className={`mb-4 flex items-center gap-2 p-3 rounded-xl text-[12px] ${
              message.type === 'success'
                ? 'bg-[#22c55e]/5 border border-[#22c55e]/10 text-[#22c55e]'
                : 'bg-[#ef4444]/5 border border-[#ef4444]/10 text-[#ef4444]'
            }`}
          >
            {message.type === 'success' ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> : <XCircle className="w-3.5 h-3.5 shrink-0" />}
            {message.text}
            <button onClick={() => setMessage(null)} className="ml-auto opacity-50 hover:opacity-100"><X className="w-3 h-3" /></button>
          </div>
        )}

        {/* Tabs + Search */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-4">
          <div className="flex items-center gap-1 flex-1 overflow-x-auto scrollbar-thin">
            {TABS.map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-[12px] font-medium whitespace-nowrap transition-all ${
                  activeTab === tab.key
                    ? 'bg-white text-black'
                    : 'text-[#4a4a4e] hover:text-[#8b8d97] hover:bg-[#111113]'
                }`}
              >
                {tab.icon}
                {tab.label}
                {counts[tab.key] > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${
                      activeTab === tab.key ? 'bg-black/10 text-black' : ''
                    }`}
                    style={activeTab !== tab.key ? { backgroundColor: `${tab.color}15`, color: tab.color } : undefined}
                  >
                    {counts[tab.key]}
                  </span>
                )}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#3a3a3e]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search markets..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#111113] border border-[#1a1a1e] text-[12px] text-white placeholder:text-[#3a3a3e] focus:outline-none focus:border-[#2a2a2e] transition-colors"
            />
          </div>
        </div>

        {/* Market list */}
        <div className="rounded-xl border border-[#1a1a1e] bg-[#111113] overflow-hidden">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="w-10 h-10 rounded-xl bg-[#1a1a1e] flex items-center justify-center mb-3">
                <BarChart3 className="w-5 h-5 text-[#3a3a3e]" />
              </div>
              <p className="text-[13px] text-[#4a4a4e]">No markets found</p>
              <p className="text-[11px] text-[#2a2a2e] mt-0.5">
                {search ? 'Try a different search term' : 'Markets will appear here once created'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#1a1a1e]">
              {filtered.map((m) => {
                const status = getStatusConfig(m);
                const labels = getOptionLabels(m);
                const stakes = getOptionStakes(m);
                const isExpanded = expandedMarket === m.market_id;
                const totalStaked = stakes.reduce((sum, s) => sum + parseInt(s || '0'), 0);

                return (
                  <div key={m.market_id} className="group">
                    {/* Main row */}
                    <div
                      className="flex items-center gap-4 px-5 py-4 cursor-pointer hover:bg-[#0e0e10] transition-colors"
                      onClick={() => setExpandedMarket(isExpanded ? null : m.market_id)}
                    >
                      {/* Image */}
                      <MarketImageBadge
                        imageUrl={m.image_url}
                        marketId={m.market_id}
                        onImageUpdate={handleImageUpdate}
                      />

                      {/* Title + meta */}
                      <div className="flex-1 min-w-0">
                        <h3 className="text-[13px] font-medium text-white truncate">{m.title}</h3>
                        <div className="flex items-center gap-3 mt-1">
                          <span className="text-[11px] text-[#3a3a3e]">
                            {new Date(m.deadline * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                          </span>
                          {m.creator_address && (
                            <span className="text-[11px] text-[#3a3a3e]">
                              {m.creator_address.slice(0, 8)}...
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Stakes summary */}
                      <div className="hidden sm:flex items-center gap-3 shrink-0">
                        {labels.slice(0, 2).map((label, i) => (
                          <div key={i} className="text-right">
                            <div className="text-[10px] text-[#4a4a4e] uppercase">{label}</div>
                            <div className="text-[12px] font-mono font-semibold text-white">{formatStake(stakes[i])}</div>
                          </div>
                        ))}
                        {labels.length > 2 && (
                          <span className="text-[10px] text-[#3a3a3e]">+{labels.length - 2}</span>
                        )}
                      </div>

                      {/* Status badge */}
                      <span
                        className="px-2.5 py-1 rounded-full text-[10px] font-semibold shrink-0"
                        style={{ backgroundColor: `${status.bg}10`, color: status.color }}
                      >
                        {status.label}
                      </span>

                      {/* Expand arrow */}
                      <ChevronDown className={`w-4 h-4 text-[#3a3a3e] transition-transform shrink-0 ${isExpanded ? 'rotate-180' : ''}`} />
                    </div>

                    {/* Expanded detail */}
                    {isExpanded && (
                      <div className="px-5 pb-4 pt-0 border-t border-[#1a1a1e] bg-[#0c0c0e]">
                        {/* Stakes breakdown */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 py-4">
                          {labels.map((label, i) => {
                            const stakeNum = parseInt(stakes[i] || '0');
                            const pct = totalStaked > 0 ? ((stakeNum / totalStaked) * 100).toFixed(1) : '0.0';
                            return (
                              <div key={i} className="rounded-lg bg-[#111113] border border-[#1a1a1e] p-3">
                                <div className="flex items-center justify-between mb-1.5">
                                  <span className="text-[11px] text-[#6b6d75]">{label}</span>
                                  <span className="text-[10px] text-[#3a3a3e]">{pct}%</span>
                                </div>
                                <p className="text-[14px] font-bold font-mono text-white">{formatStake(stakes[i])}</p>
                                {/* Bar */}
                                <div className="mt-2 h-1 rounded-full bg-[#1a1a1e] overflow-hidden">
                                  <div
                                    className="h-full rounded-full transition-all"
                                    style={{
                                      width: `${totalStaked > 0 ? (stakeNum / totalStaked) * 100 : 0}%`,
                                      backgroundColor: ['#22c55e', '#ef4444', '#0891b2', '#8b5cf6'][i],
                                    }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Actions */}
                        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#1a1a1e]">
                          {/* Resolve — for locked past deadline */}
                          {m.status === 'locked' && m.deadline < now && (
                            <>
                              <span className="text-[11px] text-[#4a4a4e] mr-1">Resolve as:</span>
                              {labels.map((label, i) => (
                                <button
                                  key={i}
                                  onClick={(e) => { e.stopPropagation(); setSelectedOptions((prev) => ({ ...prev, [m.market_id]: i + 1 })); }}
                                  className={`px-3 py-1.5 rounded-lg text-[11px] font-medium transition-all border ${
                                    selectedOptions[m.market_id] === i + 1
                                      ? 'bg-white text-black border-white'
                                      : 'text-[#6b6d75] border-[#1a1a1e] hover:border-[#2a2a2e] hover:text-white'
                                  }`}
                                >
                                  {label}
                                </button>
                              ))}
                              <button
                                onClick={(e) => { e.stopPropagation(); handleAction(m.market_id, 'resolve', { winning_option: selectedOptions[m.market_id] }); }}
                                disabled={!selectedOptions[m.market_id] || actionLoading === m.market_id}
                                className="ml-auto px-4 py-1.5 rounded-lg bg-[#22c55e] text-white text-[11px] font-semibold hover:bg-[#22c55e]/80 disabled:opacity-30 transition-all"
                              >
                                {actionLoading === m.market_id ? 'Resolving...' : 'Resolve'}
                              </button>
                            </>
                          )}

                          {/* Pending actions */}
                          {m.status === 'pending' && (
                            <>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (confirm(`Delete "${m.title}"? This cannot be undone.`)) handleAction(m.market_id, 'delete');
                                }}
                                disabled={actionLoading === m.market_id}
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium text-[#ef4444] border border-[#ef4444]/15 hover:bg-[#ef4444]/5 disabled:opacity-30 transition-all"
                              >
                                <Trash2 className="w-3 h-3" />
                                Delete
                              </button>
                              <button
                                onClick={(e) => { e.stopPropagation(); handleAction(m.market_id, 'lock'); }}
                                disabled={actionLoading === m.market_id}
                                className="ml-auto flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#ff9800] text-white text-[11px] font-semibold hover:bg-[#ff9800]/80 disabled:opacity-30 transition-all"
                              >
                                <Lock className="w-3 h-3" />
                                {actionLoading === m.market_id ? 'Locking...' : 'Lock Market'}
                              </button>
                            </>
                          )}

                          {/* Resolved — show winner */}
                          {m.status === 'resolved' && m.winning_option && (
                            <div className="flex items-center gap-2">
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#22c55e]" />
                              <span className="text-[12px] text-[#22c55e] font-medium">
                                Winner: {labels[m.winning_option - 1] || `Option ${m.winning_option}`}
                              </span>
                            </div>
                          )}

                          {/* Disputed — cancel */}
                          {m.status === 'disputed' && (
                            <button
                              onClick={(e) => { e.stopPropagation(); handleAction(m.market_id, 'cancel'); }}
                              disabled={actionLoading === m.market_id}
                              className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#ef4444] text-white text-[11px] font-semibold hover:bg-[#ef4444]/80 disabled:opacity-30 transition-all"
                            >
                              <XCircle className="w-3 h-3" />
                              {actionLoading === m.market_id ? 'Cancelling...' : 'Cancel Market'}
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between mt-4 px-1">
          <span className="text-[11px] text-[#3a3a3e]">
            Showing {filtered.length} of {markets.length} markets
          </span>
          <span className="text-[11px] text-[#1a1a1e]">BlockSeer Admin</span>
        </div>
      </div>
    </div>
  );
}

function MarketImageBadge({
  imageUrl,
  marketId,
  onImageUpdate,
}: {
  imageUrl?: string;
  marketId: string;
  onImageUpdate: (marketId: string, imageUrl: string) => void;
}) {
  const [showUpload, setShowUpload] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFile = (file: File) => {
    if (!file.type.startsWith('image/') || file.size > 2 * 1024 * 1024) return;
    setUploading(true);
    const reader = new FileReader();
    reader.onload = async (e) => {
      const dataUrl = e.target?.result as string;
      try {
        const res = await fetch(`/api/admin/markets/${marketId}/update-image`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ image_url: dataUrl }),
        });
        if (res.ok) onImageUpdate(marketId, dataUrl);
      } catch { /* ignore */ }
      setUploading(false);
      setShowUpload(false);
    };
    reader.readAsDataURL(file);
  };

  if (imageUrl) {
    return (
      <div className="relative group/img w-10 h-10 rounded-xl overflow-hidden shrink-0 border border-[#1a1a1e]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={imageUrl} alt="" className="w-full h-full object-cover" />
        <button
          onClick={(e) => {
            e.stopPropagation();
            setUploading(true);
            fetch(`/api/admin/markets/${marketId}/update-image`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ image_url: '' }),
            }).then(() => { onImageUpdate(marketId, ''); setUploading(false); }).catch(() => setUploading(false));
          }}
          className="absolute inset-0 bg-black/60 opacity-0 group-hover/img:opacity-100 transition-opacity flex items-center justify-center"
        >
          <X className="w-3.5 h-3.5 text-white" />
        </button>
      </div>
    );
  }

  if (showUpload) {
    return (
      <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
        />
        <button
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
          className="px-2.5 py-1.5 rounded-lg text-[10px] font-medium bg-[#0891b2]/10 text-[#0891b2] border border-[#0891b2]/20 hover:bg-[#0891b2]/20 transition-colors disabled:opacity-50"
        >
          {uploading ? '...' : 'Browse'}
        </button>
        <button onClick={() => setShowUpload(false)} className="text-[#4a4a4e] hover:text-white">
          <X className="w-3 h-3" />
        </button>
      </div>
    );
  }

  return (
    <button
      onClick={(e) => { e.stopPropagation(); setShowUpload(true); }}
      className="w-10 h-10 rounded-xl bg-[#0a0a0a] border border-dashed border-[#2a2a2e] flex items-center justify-center shrink-0 hover:border-[#0891b2]/30 hover:bg-[#0891b2]/5 transition-colors"
      title="Add image"
    >
      <ImageIcon className="w-4 h-4 text-[#3a3a3e]" />
    </button>
  );
}
