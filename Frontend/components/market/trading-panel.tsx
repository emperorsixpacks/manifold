'use client';

import { useState, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Market } from '@/types';
import { cn, calculateOrderSummary, calculateOdds } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { usePrediction } from '@/hooks/use-prediction';
import { useOnChainPool } from '@/hooks/use-on-chain-pool';
import { useWallet } from '@provablehq/aleo-wallet-adaptor-react';
import { useWalletModal } from '@provablehq/aleo-wallet-adaptor-react-ui';
import { Loader2, BarChart3, ArrowDownToLine, AlertTriangle, RefreshCw, Eye, Timer, Trophy, ShieldAlert, Undo2, CheckCircle2, XCircle, Shield, ChevronDown, Minus, Plus, Lock } from 'lucide-react';
import { useRevealPrediction } from '@/hooks/use-reveal-prediction';
import { useCollectWinnings } from '@/hooks/use-collect-winnings';
import { useDispute } from '@/hooks/use-dispute';
import { useRefund } from '@/hooks/use-refund';
import { formatTokenAmount } from '@/lib/tokens';

const PROGRAM_ID = 'manifoldpredictionv9.aleo';
import { OPTION_COLORS } from '@/lib/market-constants';
const ADMIN_ADDRESS = process.env.NEXT_PUBLIC_ADMIN_ADDRESS || 'aleo12zz8gkxwgnqfhyaryyauvvsyvw0mnfzs2eu6scrt5jsv2f9klqxqcsa9sd';
const CREATE_POOL_FEE = 2_000_000;

interface TradingPanelProps {
  market: Market;
}

export function TradingPanel({ market }: TradingPanelProps) {
  const [selectedOption, setSelectedOption] = useState<number>(1);
  const [betDirection, setBetDirection] = useState<'yes' | 'no'>('yes');
  const [amount, setAmount] = useState('');
  const [txStatus, setTxStatus] = useState<'idle' | 'pending' | 'success' | 'error'>('idle');
  const [txMessage, setTxMessage] = useState<string>('');

  const [isConverting, setIsConverting] = useState(false);
  const [isRenewing, setIsRenewing] = useState(false);
  const [whyPrivateOpen, setWhyPrivateOpen] = useState(false);

  const queryClient = useQueryClient();
  const { connected, address, connecting, executeTransaction } = useWallet();
  const { setVisible: setWalletModalVisible } = useWalletModal();

  const [connectingTimedOut, setConnectingTimedOut] = useState(false);
  useEffect(() => {
    if (connecting) {
      setConnectingTimedOut(false);
      const timer = setTimeout(() => setConnectingTimedOut(true), 4000);
      return () => clearTimeout(timer);
    }
  }, [connecting]);
  const showConnecting = connecting && !connectingTimedOut && !connected;
  const { makePrediction, isLoading, error } = usePrediction();
  const { pool: onChainPool, totalPredictions, isLoading: poolLoading } = useOnChainPool(market.id);
  const {
    getPredictionsForPool,
    revealPrediction,
    isRevealing,
    revealingId,
    txMessage: revealTxMessage,
  } = useRevealPrediction();
  const { collectWinnings, isLoading: isCollecting, error: collectError } = useCollectWinnings();
  const { disputePool, isLoading: isDisputing, error: disputeError } = useDispute();
  const { refundPrediction, isLoading: isRefunding, error: refundError } = useRefund();

  const [revealCountdown, setRevealCountdown] = useState<string>('');
  useEffect(() => {
    if (!market.isInRevealWindow || !market.revealWindowEnd) return;
    const tick = () => {
      const now = Math.floor(Date.now() / 1000);
      const remaining = market.revealWindowEnd! - now;
      if (remaining <= 0) { setRevealCountdown('Ended'); return; }
      const mins = Math.floor(remaining / 60);
      const secs = remaining % 60;
      setRevealCountdown(`${mins}m ${secs.toString().padStart(2, '0')}s`);
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [market.isInRevealWindow, market.revealWindowEnd]);

  const [disputeCountdown, setDisputeCountdown] = useState<string>('');
  useEffect(() => {
    if (!market.isInDisputeWindow || !market.disputeWindowEnd) return;
    const tick = () => {
      const now = Math.floor(Date.now() / 1000);
      const remaining = market.disputeWindowEnd! - now;
      if (remaining <= 0) { setDisputeCountdown('Ended'); return; }
      const hours = Math.floor(remaining / 3600);
      const mins = Math.floor((remaining % 3600) / 60);
      setDisputeCountdown(`${hours}h ${mins}m`);
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [market.isInDisputeWindow, market.disputeWindowEnd]);

  const poolPredictions = getPredictionsForPool(market.id);

  const handleConnectWallet = () => { setWalletModalVisible(true); };

  const handleConvertToPrivate = async () => {
    if (!connected || !address || !executeTransaction) return;
    const stakeAmount = amount ? parseFloat(amount) : 5;
    const convertAmount = stakeAmount + 2;
    const microcredits = Math.floor(convertAmount * 1_000_000);

    setIsConverting(true);
    setTxStatus('pending');
    setTxMessage(`Converting ${convertAmount} ALEO to private...`);

    try {
      const result = await executeTransaction({
        program: 'credits.aleo',
        function: 'transfer_public_to_private',
        inputs: [address, `${microcredits}u64`],
        fee: 1_000_000,
        privateFee: false,
      });
      const txId = typeof result === 'string' ? result : result?.transactionId;
      if (txId) {
        setTxStatus('success');
        setTxMessage(`Conversion submitted (TX: ${txId.slice(0, 16)}...). Wait ~30s, then retry.`);
      } else {
        setTxStatus('error');
        setTxMessage('Conversion failed — no transaction ID returned.');
      }
    } catch (e) {
      setTxStatus('error');
      setTxMessage(e instanceof Error ? e.message : 'Failed to convert credits');
    } finally {
      setIsConverting(false);
    }
  };

  const showConvertButton = txStatus === 'error' && txMessage.includes('private credits balance');
  const isAdmin = address === ADMIN_ADDRESS;
  const poolExpired = onChainPool && onChainPool.deadline > 0 && onChainPool.deadline < Math.floor(Date.now() / 1000);

  const handleRenewPool = async () => {
    if (!connected || !address || !executeTransaction || !onChainPool) return;
    setIsRenewing(true);
    setTxStatus('pending');
    setTxMessage('Renewing pool...');
    try {
      const newDeadline = Math.floor(Date.now() / 1000) + 365 * 24 * 3600;
      const result = await executeTransaction({
        program: PROGRAM_ID,
        function: 'create_pool',
        inputs: [
          `${onChainPool.title}field`,
          `${onChainPool.description}field`,
          `[${onChainPool.options[0]}field, ${onChainPool.options[1]}field]`,
          `${newDeadline}u64`,
        ],
        fee: CREATE_POOL_FEE,
        privateFee: false,
      });
      const txId = typeof result === 'string' ? result : result?.transactionId;
      if (txId) {
        setTxStatus('success');
        setTxMessage(`Pool renewed! TX: ${txId.slice(0, 16)}...`);
      } else {
        setTxStatus('error');
        setTxMessage('Failed to renew pool.');
      }
    } catch (e) {
      setTxStatus('error');
      setTxMessage(e instanceof Error ? e.message : 'Failed to renew pool');
    } finally {
      setIsRenewing(false);
    }
  };

  const onChainStakes = onChainPool
    ? {
        optionAStakes: onChainPool.option_a_stakes,
        optionBStakes: onChainPool.option_b_stakes,
        optionCStakes: onChainPool.option_c_stakes,
        optionDStakes: onChainPool.option_d_stakes,
      }
    : undefined;
  const oddsInfo = onChainStakes
    ? calculateOdds(onChainStakes.optionAStakes, onChainStakes.optionBStakes, onChainStakes.optionCStakes, onChainStakes.optionDStakes)
    : null;
  const orderSummary = calculateOrderSummary(amount, selectedOption, market, onChainStakes, betDirection);
  const numOptions = market.numOptions || market.optionLabels.length;
  const isNoBet = betDirection === 'no';
  const quickAmounts = [10, 50, 100];

  // Number of on-chain transactions required for this bet
  const noTxCount = (betDirection === 'no' && numOptions > 2) ? numOptions - 1 : 1;
  const totalFeeAleo = noTxCount * 1.5;

  const handleTrade = async () => {
    if (!connected || !amount) return;
    setTxStatus('pending');
    setTxMessage('Preparing transaction...');
    const amountInAleo = parseFloat(amount);
    if (isNaN(amountInAleo) || amountInAleo <= 0) {
      setTxStatus('error');
      setTxMessage('Enter a valid amount');
      return;
    }

    // YES bet or binary NO: single transaction
    if (betDirection === 'yes' || numOptions === 2) {
      const option = (betDirection === 'no' && numOptions === 2)
        ? (selectedOption === 1 ? 2 : 1)
        : selectedOption;

      try {
        const result = await makePrediction({
          poolId: market.id,
          option: option as 1 | 2 | 3 | 4,
          amount: amountInAleo,
          onProgress: (msg) => setTxMessage(msg),
        });
        if (result.status === 'success') {
          setTxStatus('success');
          setTxMessage(`Confirmed! TX: ${result.transactionId?.slice(0, 16)}...`);
          setAmount('');
          queryClient.invalidateQueries({ queryKey: ['markets'] });
          queryClient.invalidateQueries({ queryKey: ['onChainPool', market.id] });
        } else if (result.status === 'pending') {
          setTxStatus('success');
          setTxMessage(`Submitted (TX: ${result.transactionId?.slice(0, 16)}...). Confirming...`);
          setAmount('');
          queryClient.invalidateQueries({ queryKey: ['markets'] });
          queryClient.invalidateQueries({ queryKey: ['onChainPool', market.id] });
        } else {
          setTxStatus('error');
          setTxMessage(result.error || 'Transaction failed');
        }
        if ((result.status === 'success' || result.status === 'pending') && result.transactionId && address) {
          fetch(`/api/predictions/wallet/${address}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ prediction_ids: [result.transactionId] }),
          }).catch(() => {});
        }
      } catch (e) {
        setTxStatus('error');
        setTxMessage(e instanceof Error ? e.message : 'Transaction failed');
      }
      return;
    }

    // MULTI-OUTCOME NO BET: split proportionally across all other options
    // "No on Anthropic" = bet on Google + OpenAI + xAi proportionally
    const otherOptions: number[] = [];
    for (let i = 1; i <= numOptions; i++) {
      if (i !== selectedOption) otherOptions.push(i);
    }

    // Calculate proportional split using current stakes
    const stakes = market.optionStakes || [];
    const otherStakes = otherOptions.map((opt) => stakes[opt - 1] || 0);
    const totalOtherStakes = otherStakes.reduce((s, v) => s + v, 0);

    // Allocate amounts: proportional by existing stakes, or equal if no stakes
    const allocations: { option: number; amount: number }[] = [];
    let allocatedTotal = 0;
    for (let j = 0; j < otherOptions.length; j++) {
      const fraction = totalOtherStakes > 0
        ? otherStakes[j] / totalOtherStakes
        : 1 / otherOptions.length;
      // Last allocation gets the remainder to avoid rounding loss
      const isLast = j === otherOptions.length - 1;
      const alloc = isLast
        ? amountInAleo - allocatedTotal
        : Math.floor(amountInAleo * fraction * 1_000_000) / 1_000_000; // round to microcredits
      allocations.push({ option: otherOptions[j], amount: alloc });
      allocatedTotal += alloc;
    }

    // Execute sequential transactions
    const txIds: string[] = [];
    let failed = false;
    for (let k = 0; k < allocations.length; k++) {
      const { option, amount: subAmount } = allocations[k];
      const label = market.optionLabels[option - 1] || `Option ${option}`;
      setTxMessage(`Placing No bet (${k + 1}/${allocations.length}): ${subAmount.toFixed(4)} ALEO on ${label}...`);

      try {
        const result = await makePrediction({
          poolId: market.id,
          option: option as 1 | 2 | 3 | 4,
          amount: subAmount,
          onProgress: (msg) => setTxMessage(`(${k + 1}/${allocations.length}) ${msg}`),
        });

        if (result.status === 'error') {
          setTxStatus('error');
          setTxMessage(`Failed on ${label} (${k + 1}/${allocations.length}): ${result.error}${txIds.length > 0 ? ` — ${txIds.length} sub-bet(s) already placed.` : ''}`);
          failed = true;
          break;
        }

        if (result.transactionId) {
          txIds.push(result.transactionId);
          if (address) {
            fetch(`/api/predictions/wallet/${address}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ prediction_ids: [result.transactionId] }),
            }).catch(() => {});
          }
        }
      } catch (e) {
        setTxStatus('error');
        setTxMessage(`Failed on ${label} (${k + 1}/${allocations.length}): ${e instanceof Error ? e.message : 'Transaction failed'}${txIds.length > 0 ? ` — ${txIds.length} sub-bet(s) already placed.` : ''}`);
        failed = true;
        break;
      }
    }

    if (!failed) {
      setTxStatus('success');
      setTxMessage(`No bet confirmed! ${allocations.length} transactions completed.`);
      setAmount('');
      queryClient.invalidateQueries({ queryKey: ['markets'] });
      queryClient.invalidateQueries({ queryKey: ['onChainPool', market.id] });
    }
  };

  const adjustAmount = (delta: number) => {
    const current = parseFloat(amount) || 0;
    const next = Math.max(0, current + delta);
    setAmount(next > 0 ? next.toString() : '');
  };

  return (
    <div className="bg-[#111113] border border-[#1a1a1e] rounded-xl overflow-hidden sticky top-[72px]">
      {/* Header */}
      <div className="px-4 py-3 border-b border-[#1a1a1e]">
        <h2 className="text-[13px] font-semibold text-white">Place Order</h2>
      </div>

      <div className="p-4 space-y-3">
        {/* Token badge */}
        {market.tokenSymbol && market.tokenSymbol !== 'ALEO' && (
          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border border-violet-500/20 bg-violet-500/5 text-violet-400">
            {market.tokenSymbol}
          </span>
        )}

        {/* On-chain stats */}
        {onChainPool && (
          <div className="bg-[#0a0a0a] rounded-lg p-3 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] text-[#3a3a3e] mb-1">
              <BarChart3 className="w-2.5 h-2.5" />
              On-Chain
            </div>
            <div className="flex justify-between text-[11px]">
              <span className="text-[#3a3a3e]">Total</span>
              <span className="text-[#c8c9cd] font-mono">{formatTokenAmount(onChainPool.total_staked, market.tokenId).toFixed(2)} {market.tokenSymbol}</span>
            </div>
            {market.optionLabels.map((label, i) => (
              <div key={i} className="flex justify-between text-[11px]">
                <span className="text-[#3a3a3e]">{label}</span>
                <span className="font-mono" style={{ color: OPTION_COLORS[i] }}>
                  {formatTokenAmount(market.optionStakes[i] || 0, market.tokenId).toFixed(2)}
                </span>
              </div>
            ))}
            <div className="flex justify-between text-[11px]">
              <span className="text-[#3a3a3e]">Predictions</span>
              <span className="text-[#c8c9cd] font-mono">{totalPredictions}</span>
            </div>
          </div>
        )}

        {/* Outcome selection */}
        <div>
          <label className="text-[11px] text-[#3a3a3e] mb-1.5 block">Outcome</label>
          {numOptions === 2 ? (
            /* Binary market: simple Yes / No toggle */
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => { setSelectedOption(1); setBetDirection('yes'); }}
                className={cn(
                  'flex flex-col items-center justify-center py-3 rounded-lg border transition-all font-semibold',
                  selectedOption === 1 && betDirection === 'yes'
                    ? 'bg-[#22c55e]/10 border-[#22c55e]/40 text-[#22c55e]'
                    : 'bg-[#0a0a0a] border-[#1a1a1e] text-[#3a3a3e] hover:border-[#22c55e]/30 hover:text-[#22c55e]/70'
                )}
              >
                <span className="text-[13px]">Yes</span>
                <span className="text-[11px] font-mono mt-0.5">
                  {oddsInfo ? `${oddsInfo.prices?.[0] ?? market.optionPrices[0]}¢` : `${market.optionPrices[0]}¢`}
                </span>
              </button>
              <button
                onClick={() => { setSelectedOption(1); setBetDirection('no'); }}
                className={cn(
                  'flex flex-col items-center justify-center py-3 rounded-lg border transition-all font-semibold',
                  betDirection === 'no'
                    ? 'bg-[#ef4444]/10 border-[#ef4444]/40 text-[#ef4444]'
                    : 'bg-[#0a0a0a] border-[#1a1a1e] text-[#3a3a3e] hover:border-[#ef4444]/30 hover:text-[#ef4444]/70'
                )}
              >
                <span className="text-[13px]">No</span>
                <span className="text-[11px] font-mono mt-0.5">
                  {oddsInfo ? `${oddsInfo.noPrices?.[0] ?? (100 - market.optionPrices[0])}¢` : `${100 - market.optionPrices[0]}¢`}
                </span>
              </button>
            </div>
          ) : (
            /* Multi-outcome market: Yes/No sub-buttons per option */
            <div className="space-y-1">
              {market.optionLabels.map((label, i) => {
                const optionNum = i + 1;
                const color = OPTION_COLORS[i];
                const yesPrice = oddsInfo ? (oddsInfo.prices?.[i] ?? market.optionPrices[i]) : market.optionPrices[i];
                const noPrice = oddsInfo ? (oddsInfo.noPrices?.[i] ?? (100 - market.optionPrices[i])) : (100 - market.optionPrices[i]);
                const isYesSelected = selectedOption === optionNum && betDirection === 'yes';
                const isNoSelected = selectedOption === optionNum && betDirection === 'no';
                return (
                  <div
                    key={i}
                    className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#0a0a0a] border border-[#1a1a1e]"
                  >
                    <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
                    <span className="text-[13px] text-[#8b8d97] truncate flex-1">{label}</span>
                    <button
                      onClick={() => { setSelectedOption(optionNum); setBetDirection('yes'); }}
                      className={cn(
                        'px-2.5 py-1 rounded text-[11px] font-semibold font-mono transition-all border',
                        isYesSelected
                          ? 'bg-[#22c55e]/15 border-[#22c55e]/40 text-[#22c55e]'
                          : 'bg-transparent border-[#1a1a1e] text-[#3a3a3e] hover:border-[#22c55e]/30 hover:text-[#22c55e]/70'
                      )}
                    >
                      Yes {yesPrice != null ? `${yesPrice}¢` : ''}
                    </button>
                    <button
                      onClick={() => { setSelectedOption(optionNum); setBetDirection('no'); }}
                      className={cn(
                        'px-2.5 py-1 rounded text-[11px] font-semibold font-mono transition-all border',
                        isNoSelected
                          ? 'bg-[#ef4444]/15 border-[#ef4444]/40 text-[#ef4444]'
                          : 'bg-transparent border-[#1a1a1e] text-[#3a3a3e] hover:border-[#ef4444]/30 hover:text-[#ef4444]/70'
                      )}
                    >
                      No {noPrice != null ? `${noPrice}¢` : ''}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Amount */}
        <div>
          <label className="text-[11px] text-[#3a3a3e] mb-1.5 block">Amount</label>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => adjustAmount(-1)}
              className="w-9 h-9 rounded-lg bg-[#0a0a0a] border border-[#1a1a1e] flex items-center justify-center text-[#3a3a3e] hover:text-white hover:border-[#222] transition-colors shrink-0"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <div className="relative flex-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#3a3a3e] text-[13px]">$</span>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                min="0"
                step="0.01"
                className="w-full bg-[#0a0a0a] border border-[#1a1a1e] rounded-lg py-2 pl-7 pr-3 text-white text-center text-[13px] font-mono placeholder-[#1e1e21] focus:outline-none focus:border-[#252529] transition-all"
              />
            </div>
            <button
              onClick={() => adjustAmount(1)}
              className="w-9 h-9 rounded-lg bg-[#0a0a0a] border border-[#1a1a1e] flex items-center justify-center text-[#3a3a3e] hover:text-white hover:border-[#222] transition-colors shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex gap-1.5 mt-1.5">
            {quickAmounts.map((val) => (
              <button
                key={val}
                onClick={() => setAmount(val.toString())}
                className="flex-1 py-1 text-[11px] font-medium bg-[#0a0a0a] hover:bg-[#151518] text-[#3a3a3e] hover:text-white rounded-md border border-[#1a1a1e] transition-all"
              >
                {val}
              </button>
            ))}
            <button
              onClick={() => setAmount('500')}
              className="flex-1 py-1 text-[11px] font-medium bg-[#0a0a0a] hover:bg-[#151518] text-[#3a3a3e] hover:text-white rounded-md border border-[#1a1a1e] transition-all"
            >
              Max
            </button>
          </div>
        </div>

        {/* Order summary */}
        <div className="bg-[#0a0a0a] rounded-lg p-3 space-y-1.5">
          <div className="flex justify-between text-[11px]">
            <span className="text-[#3a3a3e]">Odds</span>
            <span className="text-[#c8c9cd] font-mono">{orderSummary.odds}x</span>
          </div>
          <div className="flex justify-between text-[11px]">
            <span className="text-[#3a3a3e]">Probability</span>
            <span className="text-[#c8c9cd] font-mono">{orderSummary.avgPrice}%</span>
          </div>
          <div className="border-t border-[#1a1a1e] pt-1.5 space-y-1">
            <div className="flex justify-between text-[13px]">
              <span className="text-[#6b6d75]">To Win</span>
              <span className="text-[#22c55e] font-semibold font-mono">{orderSummary.potentialReturn} {market.tokenSymbol}</span>
            </div>
            <div className="flex justify-between text-[11px]">
              <span className="text-[#3a3a3e]">Fee</span>
              <span className="text-[#3a3a3e] font-mono">2%</span>
            </div>
          </div>
        </div>

        {/* Multi-outcome No bet warning */}
        {isNoBet && numOptions > 2 && (
          <div className="p-2.5 rounded-lg bg-[#ff9800]/5 border border-[#ff9800]/10">
            <div className="flex items-center gap-1.5 mb-1">
              <AlertTriangle className="w-3 h-3 text-[#ff9800]" />
              <span className="text-[11px] font-semibold text-[#ff9800]">Multi-transaction No bet</span>
            </div>
            <p className="text-[10px] text-[#ff9800]/70">
              No bets on multi-outcome markets require {noTxCount} transactions (one per alternative outcome), split proportionally. Total network fee: ~{totalFeeAleo.toFixed(1)} ALEO.
            </p>
          </div>
        )}

        {/* Tx Status */}
        {txStatus !== 'idle' && (
          <div className={cn(
            'p-2.5 rounded-lg text-[13px]',
            txStatus === 'pending' && 'bg-[#0891b2]/5 text-[#0891b2] border border-[#0891b2]/10',
            txStatus === 'success' && 'bg-[#22c55e]/5 text-[#22c55e] border border-[#22c55e]/10',
            txStatus === 'error' && 'bg-[#ef4444]/5 text-[#ef4444] border border-[#ef4444]/10'
          )}>
            {txStatus === 'pending' && (
              <span className="flex items-center gap-2">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />{txMessage}
              </span>
            )}
            {txStatus === 'success' && (
              <span className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 flex-shrink-0" />{txMessage}
              </span>
            )}
            {txStatus === 'error' && (
              <div>
                <span className="flex items-center gap-2">
                  <XCircle className="h-3.5 w-3.5 flex-shrink-0" />{txMessage}
                </span>
                {!showConvertButton && (
                  <button
                    onClick={() => { setTxStatus('idle'); setTxMessage(''); }}
                    className="mt-1.5 w-full py-1 text-[11px] font-medium rounded-md bg-[#ef4444]/10 hover:bg-[#ef4444]/15 text-[#ef4444] transition-colors"
                  >
                    Dismiss
                  </button>
                )}
              </div>
            )}
            {showConvertButton && (
              <button
                onClick={handleConvertToPrivate}
                disabled={isConverting}
                className="mt-1.5 w-full flex items-center justify-center gap-1.5 py-1.5 rounded-md bg-[#0891b2]/10 hover:bg-[#0891b2]/15 text-[#0891b2] text-[13px] font-medium transition-colors disabled:opacity-50"
              >
                {isConverting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ArrowDownToLine className="h-3.5 w-3.5" />}
                Convert {amount || '5'} to Private
              </button>
            )}
          </div>
        )}

        {/* Reveal Window */}
        {market.isInRevealWindow && (
          <div className="p-2.5 rounded-lg bg-violet-500/5 border border-violet-500/10">
            <div className="flex items-center gap-1.5 mb-1.5">
              <Timer className="w-3.5 h-3.5 text-violet-400" />
              <span className="text-[13px] font-semibold text-violet-400">Reveal Window</span>
              <span className="ml-auto text-[11px] font-mono text-violet-400/70">{revealCountdown}</span>
            </div>
            <p className="text-[11px] text-violet-400/50 mb-2">
              Reveal predictions to claim. Unrevealed = forfeited.
            </p>
            {poolPredictions.length > 0 ? (
              <div className="space-y-1">
                {poolPredictions.map((pred) => (
                  <button
                    key={pred.id}
                    onClick={() => revealPrediction(pred)}
                    disabled={isRevealing}
                    className="w-full flex items-center gap-1.5 py-1.5 px-2.5 rounded-md bg-violet-500/10 hover:bg-violet-500/15 text-violet-300 text-[13px] font-medium border border-violet-500/10 transition-colors disabled:opacity-50"
                  >
                    {isRevealing && revealingId === pred.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Eye className="h-3.5 w-3.5" />}
                    Reveal: {market.optionLabels[pred.option - 1] || `Option ${pred.option}`} — {formatTokenAmount(pred.amount, market.tokenId).toFixed(2)}
                  </button>
                ))}
                {revealTxMessage && <p className="text-[11px] text-violet-400/60 mt-1">{revealTxMessage}</p>}
              </div>
            ) : connected ? (
              <p className="text-[11px] text-violet-400/40">No predictions found.</p>
            ) : (
              <p className="text-[11px] text-violet-400/40">Connect wallet to reveal.</p>
            )}
          </div>
        )}

        {/* Pool Expired */}
        {poolExpired && (
          <div className="p-2.5 rounded-lg bg-[#ef4444]/5 text-[#ef4444] border border-[#ef4444]/10 text-[13px]">
            <p className="font-medium mb-1 flex items-center gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5" />Pool Expired
            </p>
            <p className="text-[#ef4444]/60 text-[11px]">Deadline has passed.</p>
            {isAdmin && (
              <button
                onClick={handleRenewPool}
                disabled={isRenewing}
                className="mt-1.5 w-full flex items-center justify-center gap-1.5 py-1.5 rounded-md bg-[#ef4444]/10 hover:bg-[#ef4444]/15 text-[#ef4444] text-[13px] font-medium transition-colors disabled:opacity-50"
              >
                {isRenewing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                Renew (Admin)
              </button>
            )}
          </div>
        )}

        {/* Claim */}
        {market.isClaimable && connected && poolPredictions.length > 0 && onChainPool && (
          <div className="p-2.5 rounded-lg bg-[#22c55e]/5 border border-[#22c55e]/10">
            <div className="flex items-center gap-1.5 mb-1.5">
              <Trophy className="w-3.5 h-3.5 text-[#22c55e]" />
              <span className="text-[13px] font-semibold text-[#22c55e]">Claim Winnings</span>
            </div>
            <div className="space-y-1">
              {poolPredictions.map((pred) => (
                <button
                  key={pred.id}
                  onClick={() => collectWinnings({
                    winningOption: onChainPool.winning_option,
                    totalStaked: onChainPool.total_staked,
                    optionAStakes: onChainPool.option_a_stakes,
                    optionBStakes: onChainPool.option_b_stakes,
                    optionCStakes: onChainPool.option_c_stakes,
                    optionDStakes: onChainPool.option_d_stakes,
                    predictionRecord: pred.recordInput,
                    onProgress: (msg) => setTxMessage(msg),
                  })}
                  disabled={isCollecting}
                  className="w-full flex items-center gap-1.5 py-1.5 px-2.5 rounded-md bg-[#22c55e]/10 hover:bg-[#22c55e]/15 text-[#22c55e] text-[13px] font-medium border border-[#22c55e]/10 transition-colors disabled:opacity-50"
                >
                  {isCollecting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trophy className="h-3.5 w-3.5" />}
                  Claim: {market.optionLabels[pred.option - 1] || `Option ${pred.option}`} — {formatTokenAmount(pred.amount, market.tokenId).toFixed(2)}
                </button>
              ))}
              {collectError && <p className="text-[11px] text-[#ef4444]/70 mt-1">{collectError}</p>}
            </div>
          </div>
        )}

        {/* Dispute */}
        {market.isInDisputeWindow && connected && (
          <div className="p-2.5 rounded-lg bg-[#ef4444]/5 border border-[#ef4444]/10">
            <div className="flex items-center gap-1.5 mb-1.5">
              <ShieldAlert className="w-3.5 h-3.5 text-[#ef4444]" />
              <span className="text-[13px] font-semibold text-[#ef4444]">Dispute Window</span>
              <span className="ml-auto text-[11px] font-mono text-[#ef4444]/70">{disputeCountdown}</span>
            </div>
            <button
              onClick={() => disputePool(market.id, (msg) => setTxMessage(msg))}
              disabled={isDisputing}
              className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-md bg-[#ef4444]/10 hover:bg-[#ef4444]/15 text-[#ef4444] text-[13px] font-medium transition-colors disabled:opacity-50"
            >
              {isDisputing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldAlert className="h-3.5 w-3.5" />}
              Dispute
            </button>
            {disputeError && <p className="text-[11px] text-[#ef4444]/70 mt-1">{disputeError}</p>}
          </div>
        )}

        {/* Refund */}
        {market.isCancelled && connected && poolPredictions.length > 0 && (
          <div className="p-2.5 rounded-lg bg-[#ef4444]/5 border border-[#ef4444]/10">
            <div className="flex items-center gap-1.5 mb-1.5">
              <Undo2 className="w-3.5 h-3.5 text-[#ef4444]" />
              <span className="text-[13px] font-semibold text-[#ef4444]">Cancelled — Refund</span>
            </div>
            <div className="space-y-1">
              {poolPredictions.map((pred) => (
                <button
                  key={pred.id}
                  onClick={() => refundPrediction(pred.recordInput, (msg) => setTxMessage(msg))}
                  disabled={isRefunding}
                  className="w-full flex items-center gap-1.5 py-1.5 px-2.5 rounded-md bg-[#ef4444]/10 hover:bg-[#ef4444]/15 text-[#ef4444] text-[13px] font-medium border border-[#ef4444]/10 transition-colors disabled:opacity-50"
                >
                  {isRefunding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Undo2 className="h-3.5 w-3.5" />}
                  Refund: {market.optionLabels[pred.option - 1]} — {formatTokenAmount(pred.amount, market.tokenId).toFixed(2)}
                </button>
              ))}
              {refundError && <p className="text-[11px] text-[#ef4444]/70 mt-1">{refundError}</p>}
            </div>
          </div>
        )}

        {/* CTA */}
        {connected ? (
          <Button
            onClick={handleTrade}
            disabled={isLoading || !amount || parseFloat(amount) <= 0 || !!poolExpired}
            className="w-full py-4 text-[13px] font-semibold disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-lg"
            style={{ backgroundColor: isNoBet ? '#ef4444' : '#22c55e' }}
          >
            {isLoading ? (
              <span className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />Processing...</span>
            ) : (
              `Buy ${isNoBet ? 'No' : 'Yes'} ${market.optionLabels[selectedOption - 1] || `Option ${selectedOption}`}${amount ? ` — ${amount} ${market.tokenSymbol}` : ''}${noTxCount > 1 ? ` (${noTxCount} txs)` : ''}`
            )}
          </Button>
        ) : (
          <Button
            onClick={handleConnectWallet}
            className={cn("w-full py-4 text-[13px] font-semibold bg-[#0891b2] hover:bg-[#3a7bf0] text-white rounded-lg", showConnecting && "opacity-50")}
          >
            {showConnecting ? (
              <span className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />Connecting...</span>
            ) : 'Connect Wallet'}
          </Button>
        )}

        {/* Info accordions */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 px-1">
            <Lock className="w-3 h-3 text-[#3a3a3e]" />
            <span className="text-[10px] text-[#3a3a3e]">
              Positions are locked until market resolves — pari-mutuel model
            </span>
          </div>
          <div className="border border-[#1a1a1e] rounded-lg overflow-hidden">
            <button
              onClick={() => setWhyPrivateOpen(!whyPrivateOpen)}
              className="w-full flex items-center justify-between gap-2 px-3 py-2 text-[11px] text-[#3a3a3e] hover:text-[#6b6d75] transition-colors"
            >
              <span className="flex items-center gap-1.5">
                <Shield className="w-3 h-3 text-[#7c5cf6]" />
                <span className="font-medium">Why private?</span>
              </span>
              <ChevronDown className={cn('w-3 h-3 transition-transform', whyPrivateOpen && 'rotate-180')} />
            </button>
            {whyPrivateOpen && (
              <div className="px-3 pb-2">
                <p className="text-[11px] text-[#3a3a3e] leading-relaxed">
                  Your prediction is encrypted with a ZK proof. No one sees your bet until reveal, preventing frontrunning.
                </p>
              </div>
            )}
          </div>
        </div>

        <p className="text-[10px] text-[#1e1e21] text-center">Aleo ZK Proofs</p>
      </div>
    </div>
  );
}
