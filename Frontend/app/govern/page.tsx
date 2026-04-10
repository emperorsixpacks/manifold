'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useWallet } from '@provablehq/aleo-wallet-adaptor-react';
import { Navbar } from '@/components/navbar';
import { useWalletBalance } from '@/hooks/use-wallet-balance';
import { useGovernance, useCreateProposal } from '@/hooks/use-governance';
import {
  Vote,
  Gavel,
  Clock,
  CheckCircle2,
  XCircle,
  Plus,
  ArrowRight,
  Zap,
  Lock,
  Users,
  AlertTriangle,
  ChevronDown,
  ExternalLink,
  Coins,
  Scale,
  ShieldCheck,
  Activity,
  Loader2,
  X,
  RefreshCw,
  Circle,
  Sparkles,
  ChevronRight,
} from 'lucide-react';
import { cn, truncateAddress } from '@/lib/utils';

const PROGRAM_ID = 'manifoldpredictionv9.aleo';
const ALEO_EXPLORER = 'https://testnet.aleo.info/program';

const GOV_LIFECYCLE = [
  { label: 'Create', desc: 'Bond ALEO to propose', fn: 'create_gov_prop', icon: Plus },
  { label: 'Vote', desc: 'Token holders vote', fn: 'vote_gov_prop', icon: Vote },
  { label: 'Tally', desc: 'End after deadline', fn: 'end_gov_prop', icon: Scale },
  { label: 'Execute', desc: 'Apply to protocol', fn: 'exec_gov_prop', icon: Zap },
  { label: 'Reclaim', desc: 'Get bond back', fn: 'claim_prop_bond', icon: Coins },
];

const PROPOSAL_FILTERS = ['All', 'Active', 'Passed', 'Executed', 'Rejected'] as const;
type ProposalFilter = typeof PROPOSAL_FILTERS[number];

const PARAM_OPTIONS = [
  { value: 1, label: 'Protocol Fee', placeholder: '200', unit: 'BPS', description: 'Fee in basis points (200 = 2%)' },
  { value: 2, label: 'Dispute Window', placeholder: '2880', unit: 'blocks', description: 'Dispute window in blocks (~24h at 30s/block)' },
  { value: 3, label: 'Min Bond', placeholder: '10000000', unit: 'μcredits', description: 'Min bond in microcredits (10M = 10 ALEO)' },
];

function formatParam(key: number, raw: number): { display: string; detail: string } {
  switch (key) {
    case 1: return { display: `${(raw / 100).toFixed(2)}%`, detail: `${raw} BPS` };
    case 2: return { display: `~${Math.round(raw * 30 / 3600)}h`, detail: `${raw.toLocaleString()} blocks` };
    case 3: return { display: `${(raw / 1_000_000).toFixed(0)} ALEO`, detail: `${raw.toLocaleString()} μcredits` };
    default: return { display: String(raw), detail: '' };
  }
}

export default function GovernPage() {
  const router = useRouter();
  const { connected, address } = useWallet();
  const { balance: privateBalance, isLoading: balanceLoading } = useWalletBalance();
  const gov = useGovernance();
  const { createProposal, isLoading: proposalLoading, error: proposalError } = useCreateProposal();

  const [activeTab, setActiveTab] = useState<'proposals' | 'disputes' | 'resolvers'>('proposals');
  const [proposalFilter, setProposalFilter] = useState<ProposalFilter>('All');
  const [showLifecycle, setShowLifecycle] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [cpParamType, setCpParamType] = useState(1);
  const [cpNewValue, setCpNewValue] = useState('');
  const [cpDeadline, setCpDeadline] = useState('');
  const [cpBond, setCpBond] = useState('10');
  const [cpProgress, setCpProgress] = useState('');
  const [cpSuccess, setCpSuccess] = useState<string | null>(null);

  const [publicBalance, setPublicBalance] = useState(0);
  useState(() => {
    if (!address) return;
    fetch(`https://api.explorer.provable.com/v1/testnet/program/credits.aleo/mapping/account/${address}`, { signal: AbortSignal.timeout(10000) })
      .then(res => res.ok ? res.text() : Promise.reject())
      .then(text => { setPublicBalance((parseInt(text.replace(/["\s]/g, '').replace(/u64$/, ''), 10) || 0) / 1_000_000); })
      .catch(() => setPublicBalance(0));
  });
  const totalBalance = privateBalance + publicBalance;
  const fee = formatParam(1, gov.params.feeBps);
  const dispute = formatParam(2, gov.params.disputeWindow);
  const bond = formatParam(3, gov.params.minBond);

  const handleCreateProposal = async () => {
    if (!cpNewValue || !cpDeadline) return;
    const newVal = parseInt(cpNewValue, 10);
    if (isNaN(newVal) || newVal <= 0) return;
    const hours = parseFloat(cpDeadline);
    if (isNaN(hours) || hours <= 0) return;
    const bondMc = Math.floor(parseFloat(cpBond) * 1_000_000);
    if (bondMc < gov.params.minBond) { setCpProgress(`Min bond: ${gov.params.minBond / 1_000_000} ALEO`); return; }
    setCpSuccess(null);
    const res = await createProposal({ paramType: cpParamType, newValue: newVal, deadline: Math.ceil(hours * 120), bondAmount: bondMc, onProgress: setCpProgress });
    if (res.status === 'success' || res.status === 'pending') { setCpSuccess(res.transactionId || 'ok'); setCpProgress(''); setTimeout(() => gov.refetch(), 5000); }
    else setCpProgress(res.error || 'Failed');
  };

  return (
    <div className="min-h-screen">
      <Navbar activeTab="market" onTabChange={(tab) => router.push(tab === 'portfolio' ? '/?tab=portfolio' : '/')} onLogoClick={() => router.push('/')} searchQuery="" onSearchChange={() => {}} />

      <main className="max-w-[1400px] mx-auto px-4 sm:px-6 py-6">

        {/* ── Page Header ──────────────────────────────────── */}
        <div className="flex items-start justify-between mb-5">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <h1 className="text-lg font-bold text-white">Governance</h1>
              <div className={cn(
                'flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold',
                gov.paused
                  ? 'bg-[#ef4444]/10 text-[#ef4444]'
                  : 'bg-[#22c55e]/10 text-[#22c55e]'
              )}>
                <Circle className={cn('w-1.5 h-1.5 fill-current', !gov.paused && 'animate-pulse')} />
                {gov.paused ? 'Paused' : 'Live'}
              </div>
              {gov.isLoading && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#3a3a3e]" />}
            </div>
            <p className="text-[13px] text-[#5a5c66]">
              Propose parameter changes, vote on-chain with ZK proofs, and manage the resolver quorum.
            </p>
          </div>
          {connected && (
            <button
              onClick={() => setShowCreateModal(true)}
              className="flex items-center gap-2 px-4 py-[7px] rounded-full text-[13px] font-medium bg-[#0891b2] text-white hover:bg-[#0891b2]/85 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              New Proposal
            </button>
          )}
        </div>

        {/* ── Metrics Row ──────────────────────────────────── */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5 mb-5">
          {[
            { label: 'Protocol Fee', value: gov.isLoading ? '--' : fee.display, sub: fee.detail, icon: Coins, color: '#22c55e' },
            { label: 'Dispute Window', value: gov.isLoading ? '--' : dispute.display, sub: dispute.detail, icon: Clock, color: '#0891b2' },
            { label: 'Min Bond', value: gov.isLoading ? '--' : bond.display, sub: bond.detail, icon: Lock, color: '#ff9800' },
            { label: 'Resolvers', value: gov.isLoading ? '--' : String(gov.resolverCount), sub: 'on-chain', icon: Users, color: '#0891b2' },
            { label: 'Voting Power', value: gov.isLoading ? '--' : String(gov.govTokenBalance), sub: 'gov tokens', icon: Vote, color: '#8b5cf6' },
            { label: 'Status', value: gov.isLoading ? '--' : gov.paused ? 'Paused' : 'Active', sub: gov.paused ? 'emergency' : 'operational', icon: Activity, color: gov.paused ? '#ef4444' : '#22c55e' },
          ].map((m) => (
            <div key={m.label} className="bg-[#111113] border border-[#1a1a1e] rounded-xl p-3.5">
              <div className="flex items-center gap-1.5 mb-2">
                <m.icon className="w-3 h-3" style={{ color: `${m.color}60` }} />
                <span className="text-[10px] text-[#5a5c66] font-medium">{m.label}</span>
              </div>
              <div className="text-[15px] font-mono font-bold text-white leading-none" style={m.label === 'Status' ? { color: m.color } : undefined}>
                {m.value}
              </div>
              <div className="text-[9px] text-[#3a3a3e] font-mono mt-1">{m.sub}</div>
            </div>
          ))}
        </div>

        {/* ── Tabs ─────────────────────────────────────────── */}
        <div className="flex items-center gap-1 border-b border-[#1a1a1e] mb-4">
          {([
            { key: 'proposals' as const, label: 'Proposals', icon: Vote },
            { key: 'disputes' as const, label: 'Disputes', icon: AlertTriangle },
            { key: 'resolvers' as const, label: 'Resolvers', count: gov.resolverCount, icon: Gavel },
          ]).map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={cn(
                'flex items-center gap-1.5 px-4 py-2.5 text-[13px] font-medium transition-colors -mb-px border-b-2',
                activeTab === tab.key
                  ? 'text-white border-[#0891b2]'
                  : 'text-[#3a3a3e] border-transparent hover:text-[#6b6d75]'
              )}
            >
              <tab.icon className="w-3.5 h-3.5" />
              {tab.label}
              {tab.count != null && tab.count > 0 && (
                <span className="ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-[#1a1a1e] text-[#6b6d75]">{tab.count}</span>
              )}
            </button>
          ))}
          <div className="ml-auto">
            <button onClick={gov.refetch} disabled={gov.isLoading} className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] text-[#3a3a3e] hover:text-[#6b6d75] transition-colors disabled:opacity-40">
              <RefreshCw className={cn('w-3 h-3', gov.isLoading && 'animate-spin')} />
              Refresh
            </button>
          </div>
        </div>

        {/* ── Content ──────────────────────────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">

          {/* Main Panel (2 cols) */}
          <div className="lg:col-span-2 space-y-4">

            {/* Proposals Tab */}
            {activeTab === 'proposals' && (
              <>
                {/* How it works */}
                <button
                  onClick={() => setShowLifecycle(!showLifecycle)}
                  className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-[#111113] border border-[#1a1a1e] text-[13px] font-medium text-[#8b8d97] hover:text-white hover:border-[#252529] transition-all"
                >
                  <span className="flex items-center gap-2">
                    <Activity className="w-3.5 h-3.5 text-[#0891b2]" />
                    How governance works
                  </span>
                  <ChevronDown className={cn('w-3.5 h-3.5 transition-transform duration-200', showLifecycle && 'rotate-180')} />
                </button>

                {showLifecycle && (
                  <div className="bg-[#111113] border border-[#1a1a1e] rounded-xl p-5">
                    <div className="flex items-start">
                      {GOV_LIFECYCLE.map((step, i) => (
                        <div key={step.label} className="flex items-start flex-1">
                          <div className="flex flex-col items-center text-center flex-1">
                            <div className="w-9 h-9 rounded-lg bg-[#0891b2]/10 border border-[#0891b2]/15 flex items-center justify-center mb-2">
                              <step.icon className="w-4 h-4 text-[#0891b2]" />
                            </div>
                            <span className="text-[12px] font-semibold text-white">{step.label}</span>
                            <span className="text-[10px] text-[#5a5c66] mt-0.5 max-w-[85px] leading-snug">{step.desc}</span>
                            <code className="text-[8px] font-mono text-[#3a3a3e] mt-1.5">{step.fn}</code>
                          </div>
                          {i < GOV_LIFECYCLE.length - 1 && (
                            <ChevronRight className="w-3.5 h-3.5 text-[#1a1a1e] mt-3 shrink-0" />
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Proposal Feed */}
                <div className="bg-[#111113] border border-[#1a1a1e] rounded-xl overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-[#1a1a1e]">
                    <span className="text-[13px] font-semibold text-white">Proposal Feed</span>
                    <div className="flex items-center gap-3 text-[10px] font-mono text-[#3a3a3e]">
                      <span>Resolvers <span className="text-[#8b8d97]">{gov.resolverCount}</span></span>
                      <span>Quorum <span className="text-[#8b8d97]">&gt;50%</span></span>
                    </div>
                  </div>

                  <div className="px-4 py-2 border-b border-[#1a1a1e] flex gap-1">
                    {PROPOSAL_FILTERS.map((f) => (
                      <button
                        key={f}
                        onClick={() => setProposalFilter(f)}
                        className={cn(
                          'px-3 py-1 rounded-lg text-[11px] font-medium transition-all',
                          proposalFilter === f
                            ? 'bg-[#0891b2]/10 text-[#0891b2]'
                            : 'text-[#3a3a3e] hover:text-[#6b6d75]'
                        )}
                      >
                        {f}
                      </button>
                    ))}
                  </div>

                  {/* Empty */}
                  <div className="px-4 py-14 text-center">
                    <Vote className="w-8 h-8 text-[#1a1a1e] mx-auto mb-3" />
                    <p className="text-[13px] text-[#8b8d97] mb-1">No proposals yet</p>
                    <p className="text-[11px] text-[#3a3a3e] mb-4">
                      Be the first to propose a parameter change.
                    </p>
                    {connected && (
                      <button
                        onClick={() => setShowCreateModal(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0891b2]/10 border border-[#0891b2]/20 text-[#0891b2] text-[12px] font-semibold hover:bg-[#0891b2]/15 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Create Proposal
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}

            {/* Disputes Tab */}
            {activeTab === 'disputes' && (
              <div className="space-y-4">
                <div className="bg-[#111113] border border-[#1a1a1e] rounded-xl p-4">
                  <h3 className="text-[13px] font-semibold text-[#ff9800] mb-3 flex items-center gap-2">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Bonded Dispute Escalation
                  </h3>
                  <div className="grid grid-cols-3 gap-2.5">
                    {[
                      { n: '1', title: 'Dispute', desc: 'Challenge with ALEO bond', fn: 'dispute_bonded' },
                      { n: '2', title: 'Appeal', desc: 'Counter with 2x bond', fn: 'appeal_dispute' },
                      { n: '3', title: 'Reward', desc: 'Correct party wins bonds', fn: 'reward_disputer' },
                    ].map((s) => (
                      <div key={s.n} className="bg-[#0f1114] rounded-lg p-3 border border-[#1a1a1e]">
                        <div className="flex items-center gap-1.5 mb-1">
                          <span className="w-4 h-4 rounded bg-[#ff9800]/10 flex items-center justify-center text-[9px] font-bold text-[#ff9800]">{s.n}</span>
                          <span className="text-[12px] font-semibold text-[#e8e9ed]">{s.title}</span>
                        </div>
                        <p className="text-[10px] text-[#5a5c66] mb-1.5">{s.desc}</p>
                        <code className="text-[9px] font-mono text-[#3a3a3e]">{s.fn}</code>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-[#111113] border border-[#1a1a1e] rounded-xl px-4 py-12 text-center">
                  <ShieldCheck className="w-8 h-8 text-[#1a1a1e] mx-auto mb-3" />
                  <p className="text-[13px] text-[#8b8d97] mb-1">No active disputes</p>
                  <p className="text-[11px] text-[#3a3a3e]">All resolutions unchallenged.</p>
                </div>
              </div>
            )}

            {/* Resolvers Tab */}
            {activeTab === 'resolvers' && (
              <div className="space-y-4">
                <div className="bg-[#111113] border border-[#1a1a1e] rounded-xl p-4">
                  <h3 className="text-[13px] font-semibold text-[#0891b2] mb-3 flex items-center gap-2">
                    <Users className="w-3.5 h-3.5" />
                    Multi-Resolver Quorum
                    <span className="ml-auto text-[10px] font-mono text-[#3a3a3e] font-normal">threshold &gt;50%</span>
                  </h3>
                  <div className="grid grid-cols-4 gap-2.5">
                    {[
                      { title: 'Register', desc: 'Admin adds resolver', fn: 'register_resolver' },
                      { title: 'Vote', desc: 'Each votes on outcome', fn: 'submit_res_vote' },
                      { title: 'Finalize', desc: '>50% resolves market', fn: 'finalize_res' },
                      { title: 'Remove', desc: 'Admin deregisters', fn: 'remove_resolver' },
                    ].map((s) => (
                      <div key={s.fn} className="bg-[#0f1114] rounded-lg p-3 border border-[#1a1a1e]">
                        <span className="text-[12px] font-semibold text-[#e8e9ed]">{s.title}</span>
                        <p className="text-[10px] text-[#5a5c66] mt-0.5 mb-1.5">{s.desc}</p>
                        <code className="text-[9px] font-mono text-[#3a3a3e]">{s.fn}</code>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-[#111113] border border-[#1a1a1e] rounded-xl px-4 py-12 text-center">
                  <Gavel className="w-8 h-8 text-[#1a1a1e] mx-auto mb-3" />
                  <p className="text-[13px] text-[#8b8d97] mb-1">
                    {gov.resolverCount > 0 ? `${gov.resolverCount} resolver${gov.resolverCount > 1 ? 's' : ''} active` : 'No resolvers yet'}
                  </p>
                  <p className="text-[11px] text-[#3a3a3e]">Quorum requires &gt;50% agreement to resolve markets.</p>
                </div>
              </div>
            )}
          </div>

          {/* ── Sidebar ────────────────────────────────────── */}
          <div className="space-y-4">

            {/* Protocol Snapshot */}
            <div className="bg-[#111113] border border-[#1a1a1e] rounded-xl">
              <div className="flex items-center justify-between px-4 py-3 border-b border-[#1a1a1e]">
                <span className="text-[12px] font-semibold text-white">Protocol Snapshot</span>
                <div className={cn('w-2 h-2 rounded-full', gov.paused ? 'bg-[#ef4444]' : 'bg-[#22c55e] animate-pulse')} />
              </div>
              <div className="divide-y divide-[#1a1a1e]">
                {[
                  { label: 'Protocol fee', val: gov.isLoading ? '...' : fee.display },
                  { label: 'Dispute window', val: gov.isLoading ? '...' : dispute.display },
                  { label: 'Min bond', val: gov.isLoading ? '...' : bond.display },
                  { label: 'Quorum', val: '>50%' },
                  { label: 'State', val: gov.isLoading ? '...' : gov.paused ? 'Paused' : 'Active', color: gov.paused ? '#ef4444' : '#22c55e' },
                ].map((row) => (
                  <div key={row.label} className="flex justify-between px-4 py-2.5">
                    <span className="text-[11px] text-[#5a5c66]">{row.label}</span>
                    <span className="text-[11px] font-mono font-semibold" style={{ color: row.color || '#e8e9ed' }}>{row.val}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Connected wallet info */}
            {connected && (
              <div className="bg-[#111113] border border-[#1a1a1e] rounded-xl">
                <div className="px-4 py-3 border-b border-[#1a1a1e]">
                  <span className="text-[12px] font-semibold text-white">Your Wallet</span>
                </div>
                <div className="divide-y divide-[#1a1a1e]">
                  <div className="flex justify-between px-4 py-2.5">
                    <span className="text-[11px] text-[#5a5c66]">Address</span>
                    <span className="text-[11px] font-mono text-[#8b8d97]">{truncateAddress(address || '')}</span>
                  </div>
                  <div className="flex justify-between px-4 py-2.5">
                    <span className="text-[11px] text-[#5a5c66]">Balance</span>
                    <span className="text-[11px] font-mono font-semibold text-white">
                      {balanceLoading ? '...' : `${totalBalance.toFixed(2)} ALEO`}
                    </span>
                  </div>
                  <div className="flex justify-between px-4 py-2.5">
                    <span className="text-[11px] text-[#5a5c66]">Gov tokens</span>
                    <span className="text-[11px] font-mono font-semibold text-[#8b5cf6]">{gov.govTokenBalance}</span>
                  </div>
                </div>
              </div>
            )}

            {/* Contract */}
            <div className="bg-[#111113] border border-[#1a1a1e] rounded-xl">
              <div className="px-4 py-3 border-b border-[#1a1a1e]">
                <span className="text-[12px] font-semibold text-white">Contract</span>
              </div>
              <div className="p-4 space-y-3">
                <a
                  href={`${ALEO_EXPLORER}/${PROGRAM_ID}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#0f1114] border border-[#1a1a1e] hover:border-[#252529] transition-colors group"
                >
                  <span className="text-[10px] font-mono text-[#5a5c66] group-hover:text-white transition-colors">{PROGRAM_ID}</span>
                  <ExternalLink className="w-3 h-3 text-[#3a3a3e] group-hover:text-[#0891b2] transition-colors" />
                </a>

                {[
                  { title: 'Governance', fns: ['create_gov_prop', 'vote_gov_prop', 'end_gov_prop', 'exec_gov_prop', 'claim_prop_bond', 'mint_gov_token'] },
                  { title: 'Resolvers', fns: ['register_resolver', 'remove_resolver', 'submit_res_vote', 'finalize_res'] },
                  { title: 'Disputes', fns: ['dispute_bonded', 'appeal_dispute', 'reward_disputer'] },
                ].map((section) => (
                  <div key={section.title}>
                    <div className="text-[9px] uppercase tracking-[0.12em] font-semibold text-[#3a3a3e] mb-1">{section.title}</div>
                    {section.fns.map((fn) => (
                      <div key={fn} className="text-[10px] font-mono text-[#5a5c66] pl-2 border-l border-[#1a1a1e] py-0.5">{fn}</div>
                    ))}
                  </div>
                ))}
              </div>
            </div>

            {/* Rewards */}
            <div className="bg-[#111113] border border-[#1a1a1e] rounded-xl">
              <div className="px-4 py-3 border-b border-[#1a1a1e]">
                <span className="text-[12px] font-semibold text-white flex items-center gap-1.5">
                  Rewards
                  <Sparkles className="w-3 h-3 text-[#22c55e]" />
                </span>
              </div>
              <div className="p-4">
                <p className="text-[11px] text-[#5a5c66] mb-3">Bond reclamation and dispute rewards via ZK proofs.</p>
                <div className="flex justify-between px-3 py-2 bg-[#0f1114] rounded-lg border border-[#1a1a1e]">
                  <span className="text-[11px] text-[#5a5c66]">Claimable</span>
                  <span className="text-[11px] font-mono font-semibold text-white">0 ALEO</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* ── Create Proposal Modal ──────────────────────────── */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/70" onClick={() => !proposalLoading && setShowCreateModal(false)} />
          <div className="relative z-50 w-full max-w-md bg-[#111113] border border-[#1a1a1e] rounded-xl shadow-2xl shadow-black/50">
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#1a1a1e]">
              <div>
                <h3 className="text-[15px] font-semibold text-white">New Proposal</h3>
                <p className="text-[11px] text-[#5a5c66] mt-0.5">Change a protocol parameter via governance vote</p>
              </div>
              <button onClick={() => !proposalLoading && setShowCreateModal(false)} className="w-7 h-7 rounded-lg flex items-center justify-center text-[#3a3a3e] hover:text-white hover:bg-[#1a1a1e] transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="px-5 py-4 space-y-4">
              {/* Parameter */}
              <div>
                <label className="text-[11px] font-semibold text-[#8b8d97] block mb-1.5">Parameter</label>
                <div className="grid grid-cols-3 gap-2">
                  {PARAM_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => setCpParamType(opt.value)}
                      className={cn(
                        'py-2 rounded-lg text-[12px] font-semibold border transition-all',
                        cpParamType === opt.value
                          ? 'bg-[#0891b2]/10 border-[#0891b2]/25 text-[#0891b2]'
                          : 'bg-[#0f1114] border-[#1a1a1e] text-[#5a5c66] hover:text-[#8b8d97] hover:border-[#252529]'
                      )}
                    >
                      {opt.value === 1 ? 'Fee' : opt.value === 2 ? 'Dispute' : 'Bond'}
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-[#3a3a3e] mt-1.5">
                  {PARAM_OPTIONS.find(o => o.value === cpParamType)?.description}
                  {' · Current: '}{cpParamType === 1 ? fee.detail : cpParamType === 2 ? dispute.detail : bond.detail}
                </p>
              </div>

              {/* Value */}
              <div>
                <label className="text-[11px] font-semibold text-[#8b8d97] block mb-1.5">
                  New Value ({PARAM_OPTIONS.find(o => o.value === cpParamType)?.unit})
                </label>
                <input
                  type="number" value={cpNewValue} onChange={(e) => setCpNewValue(e.target.value)}
                  placeholder={PARAM_OPTIONS.find(o => o.value === cpParamType)?.placeholder}
                  className="w-full px-3 py-2.5 rounded-lg bg-[#0f1114] border border-[#1a1a1e] text-white text-[13px] font-mono placeholder:text-[#1a1a1e] focus:outline-none focus:border-[#252529] transition-colors"
                />
              </div>

              {/* Duration + Bond */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-semibold text-[#8b8d97] block mb-1.5">Vote Period</label>
                  <div className="relative">
                    <input type="number" value={cpDeadline} onChange={(e) => setCpDeadline(e.target.value)} placeholder="24"
                      className="w-full px-3 py-2.5 pr-10 rounded-lg bg-[#0f1114] border border-[#1a1a1e] text-white text-[13px] font-mono placeholder:text-[#1a1a1e] focus:outline-none focus:border-[#252529] transition-colors" />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-[#3a3a3e]">hrs</span>
                  </div>
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-[#8b8d97] block mb-1.5">Bond</label>
                  <div className="relative">
                    <input type="number" value={cpBond} onChange={(e) => setCpBond(e.target.value)} placeholder="10" min={gov.params.minBond / 1_000_000}
                      className="w-full px-3 py-2.5 pr-14 rounded-lg bg-[#0f1114] border border-[#1a1a1e] text-white text-[13px] font-mono placeholder:text-[#1a1a1e] focus:outline-none focus:border-[#252529] transition-colors" />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-[#3a3a3e]">ALEO</span>
                  </div>
                </div>
              </div>

              {/* Cost warning */}
              <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-[#ff9800]/5 border border-[#ff9800]/10">
                <AlertTriangle className="w-3.5 h-3.5 text-[#ff9800] shrink-0" />
                <p className="text-[10px] text-[#ff9800]/70">
                  Total: <span className="font-semibold font-mono">{(parseFloat(cpBond || '10') + 2).toFixed(1)} ALEO</span> ({cpBond || '10'} bond + 2 fee)
                </p>
              </div>

              {/* Status */}
              {cpProgress && (
                <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-[#0891b2]/5 border border-[#0891b2]/10">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0891b2]" />
                  <p className="text-[11px] text-[#0891b2]">{cpProgress}</p>
                </div>
              )}
              {proposalError && (
                <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-[#ef4444]/5 border border-[#ef4444]/10">
                  <XCircle className="w-3.5 h-3.5 text-[#ef4444]" />
                  <p className="text-[11px] text-[#ef4444]">{proposalError}</p>
                </div>
              )}
              {cpSuccess && (
                <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-[#22c55e]/5 border border-[#22c55e]/10">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#22c55e]" />
                  <p className="text-[11px] text-[#22c55e]">Submitted! TX: {cpSuccess.slice(0, 16)}...</p>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-5 py-4 border-t border-[#1a1a1e] flex gap-3">
              <button onClick={() => !proposalLoading && setShowCreateModal(false)} className="flex-1 py-2.5 rounded-lg text-[13px] font-medium text-[#5a5c66] border border-[#1a1a1e] hover:border-[#252529] transition-colors">
                Cancel
              </button>
              <button
                onClick={handleCreateProposal}
                disabled={proposalLoading || !cpNewValue || !cpDeadline || !!cpSuccess}
                className="flex-1 py-2.5 rounded-lg text-[13px] font-semibold text-white bg-[#0891b2] hover:bg-[#0891b2]/85 transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {proposalLoading ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Submitting...</>
                  : cpSuccess ? <><CheckCircle2 className="w-3.5 h-3.5" /> Done</>
                  : <>Submit Proposal</>}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
