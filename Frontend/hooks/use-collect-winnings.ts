'use client';

import { useState, useCallback } from 'react';
import { useWallet } from '@provablehq/aleo-wallet-adaptor-react';

const PROGRAM_ID = 'manifoldpredictionv9.aleo';
const COLLECT_FEE = 1_500_000; // 1.5 ALEO in microcredits
const TX_POLL_INTERVAL = 3000;
const TX_POLL_MAX_ATTEMPTS = 40;

interface CollectParams {
  winningOption: number; // 1-4
  totalStaked: number; // microcredits
  optionAStakes: number;
  optionBStakes: number;
  optionCStakes: number;
  optionDStakes: number;
  predictionRecord: string; // plaintext record input
  onProgress?: (msg: string) => void;
}

export function useCollectWinnings() {
  const { address, executeTransaction, transactionStatus } = useWallet();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pollTxStatus = useCallback(
    async (tempTxId: string): Promise<{ confirmed: boolean; onChainId?: string; error?: string }> => {
      if (!transactionStatus) return { confirmed: false, onChainId: tempTxId };
      for (let attempt = 0; attempt < TX_POLL_MAX_ATTEMPTS; attempt++) {
        try {
          const status = await transactionStatus(tempTxId);
          if (status.status === 'accepted') return { confirmed: true, onChainId: status.transactionId };
          if (status.status === 'failed' || status.status === 'rejected') {
            return { confirmed: false, error: status.error || `Transaction ${status.status}` };
          }
        } catch { /* ignore */ }
        await new Promise((r) => setTimeout(r, TX_POLL_INTERVAL));
      }
      return { confirmed: false };
    },
    [transactionStatus],
  );

  const collectWinnings = useCallback(
    async (params: CollectParams) => {
      const { winningOption, totalStaked, optionAStakes, optionBStakes, optionCStakes, optionDStakes, predictionRecord, onProgress } = params;
      const progress = onProgress || (() => {});

      if (!address || !executeTransaction) {
        setError('Wallet not connected');
        return false;
      }

      // Pre-flight validation — reject obviously invalid claims before spending TX fees
      if (winningOption < 1 || winningOption > 4) {
        setError('Market has not been resolved yet.');
        return false;
      }
      if (totalStaked <= 0) {
        setError('Pool has no stakes — nothing to claim.');
        return false;
      }
      const winningStakes = [0, optionAStakes, optionBStakes, optionCStakes, optionDStakes][winningOption] ?? 0;
      if (winningStakes <= 0) {
        setError('Winning option has zero stakes — claim would fail on-chain.');
        return false;
      }

      setIsLoading(true);
      setError(null);

      try {
        progress('Submitting collect_winnings transaction...');

        const inputs = [
          `${winningOption}u64`,
          `${totalStaked}u64`,
          `${optionAStakes}u64`,
          `${optionBStakes}u64`,
          `${optionCStakes}u64`,
          `${optionDStakes}u64`,
          '200u64', // fee_bps — verified on-chain against governance params
          predictionRecord,
        ];

        const result = await executeTransaction({
          program: PROGRAM_ID,
          function: 'collect_winnings',
          inputs,
          fee: COLLECT_FEE,
          recordIndices: [7],
          privateFee: false,
        });

        const tempTxId = typeof result === 'string' ? result : result?.transactionId;
        if (!tempTxId) throw new Error('Wallet did not return a transaction ID');

        progress('Transaction submitted. Waiting for confirmation...');
        const txResult = await pollTxStatus(tempTxId);

        if (txResult.error) {
          setError(txResult.error);
          setIsLoading(false);
          return false;
        }

        const finalTxId = txResult.onChainId || tempTxId;
        progress(txResult.confirmed
          ? `Winnings collected! TX: ${finalTxId.slice(0, 16)}...`
          : `TX submitted: ${finalTxId.slice(0, 16)}... Check explorer.`);
        setIsLoading(false);
        return true;
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Failed to collect winnings';
        setError(msg);
        setIsLoading(false);
        return false;
      }
    },
    [address, executeTransaction, pollTxStatus],
  );

  return { collectWinnings, isLoading, error };
}
