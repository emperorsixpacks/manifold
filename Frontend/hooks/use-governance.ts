'use client';

import { useState, useEffect, useCallback } from 'react';
import { useWallet } from '@provablehq/aleo-wallet-adaptor-react';
import { getMappingValue, parseU64, parseU8 } from '@/lib/aleo-client';

const PROGRAM_ID = 'manifoldpredictionv9.aleo';
const CREATE_FEE = 2_000_000; // 2 ALEO fee for cross-program ZK proof
const RECORD_FETCH_TIMEOUT = 15_000;
const TX_POLL_INTERVAL = 3000;
const TX_POLL_MAX_ATTEMPTS = 60;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type RecordItem = Record<string, any>;

function parseMicrocredits(record: RecordItem): number {
  const sources = [record, record.data, record.plaintext, record.recordPlaintext];
  for (const src of sources) {
    if (!src || typeof src !== 'object') continue;
    const raw = src.microcredits;
    if (raw != null) {
      return parseInt(
        String(raw).replace(/u64\.private|u64\.public|u64/g, '').trim(),
        10,
      ) || 0;
    }
  }
  const plaintextStr = record.plaintext || record.recordPlaintext;
  if (typeof plaintextStr === 'string') {
    const match = plaintextStr.match(/microcredits:\s*(\d+)u64/);
    if (match) return parseInt(match[1], 10) || 0;
  }
  return 0;
}

function extractRecordInput(record: RecordItem): string | null {
  const plaintextStr = record.plaintext || record.recordPlaintext;
  if (typeof plaintextStr === 'string' && plaintextStr.includes('microcredits')) {
    return plaintextStr;
  }
  if (typeof record.ciphertext === 'string' || typeof record.recordCiphertext === 'string') {
    return record.ciphertext || record.recordCiphertext;
  }
  if (record.owner && record.microcredits != null) {
    return JSON.stringify(record);
  }
  return null;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`${label} timed out after ${ms / 1000}s`)), ms),
    ),
  ]);
}

export interface ProtocolParams {
  feeBps: number;       // protocol_params[1] — default 200
  disputeWindow: number; // protocol_params[2] — default 2880
  minBond: number;       // protocol_params[3] — default 10_000_000 microcredits
}

export interface GovernanceData {
  params: ProtocolParams;
  paused: boolean;
  resolverCount: number;
  govTokenBalance: number; // user's gov token balance
  isLoading: boolean;
  error: string | null;
  refetch: () => void;
}

/** Parse a boolean mapping value from Aleo (e.g. "true", "false") */
function parseBool(value: string | null): boolean {
  if (!value) return false;
  return value.replace(/["\s]/g, '') === 'true';
}

/**
 * Hook to read live governance data from on-chain mappings.
 *
 * Reads:
 * - protocol_params[1u8] → fee_bps
 * - protocol_params[2u8] → dispute_window
 * - protocol_params[3u8] → min_bond
 * - paused[0u8] → bool
 * - resolver_count[0u8] → u64
 * - gov_token_bal[address] → u64
 */
export function useGovernance(): GovernanceData {
  const { address } = useWallet();
  const [params, setParams] = useState<ProtocolParams>({
    feeBps: 200,
    disputeWindow: 2880,
    minBond: 10_000_000,
  });
  const [paused, setPaused] = useState(false);
  const [resolverCount, setResolverCount] = useState(0);
  const [govTokenBalance, setGovTokenBalance] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      // Fetch all governance mappings in parallel
      const [feeRaw, disputeRaw, bondRaw, pausedRaw, resolversRaw, govBalRaw] =
        await Promise.all([
          getMappingValue('protocol_params', '1u8'),
          getMappingValue('protocol_params', '2u8'),
          getMappingValue('protocol_params', '3u8'),
          getMappingValue('paused', '0u8'),
          getMappingValue('resolver_count', '0u8'),
          address ? getMappingValue('gov_token_bal', address) : Promise.resolve(null),
        ]);

      setParams({
        feeBps: feeRaw ? parseU64(feeRaw) : 200,
        disputeWindow: disputeRaw ? parseU64(disputeRaw) : 2880,
        minBond: bondRaw ? parseU64(bondRaw) : 10_000_000,
      });
      setPaused(parseBool(pausedRaw));
      setResolverCount(resolversRaw ? parseU64(resolversRaw) : 0);
      setGovTokenBalance(govBalRaw ? parseU64(govBalRaw) : 0);
    } catch (err) {
      console.error('[useGovernance] fetch error:', err);
      setError('Failed to fetch governance data');
    } finally {
      setIsLoading(false);
    }
  }, [address]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return {
    params,
    paused,
    resolverCount,
    govTokenBalance,
    isLoading,
    error,
    refetch: fetchData,
  };
}

// ────────────────────────────────────────────────────────────────
// Create Proposal hook
// ────────────────────────────────────────────────────────────────

export interface CreateProposalParams {
  paramType: number; // 1=fee_bps, 2=dispute_window, 3=min_bond
  newValue: number;  // u64 raw value
  deadline: number;  // block height
  bondAmount: number; // microcredits
  onProgress?: (message: string) => void;
}

export interface CreateProposalResult {
  transactionId: string | undefined;
  status: 'pending' | 'success' | 'error';
  error?: string;
}

export function useCreateProposal() {
  const { address, executeTransaction, requestRecords, transactionStatus } = useWallet();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pollTransactionStatus = useCallback(
    async (tempTxId: string): Promise<{ confirmed: boolean; onChainId?: string; error?: string }> => {
      if (!transactionStatus) return { confirmed: false, onChainId: tempTxId };
      for (let attempt = 0; attempt < TX_POLL_MAX_ATTEMPTS; attempt++) {
        try {
          const status = await transactionStatus(tempTxId);
          if (status.status === 'accepted') return { confirmed: true, onChainId: status.transactionId };
          if (status.status === 'failed' || status.status === 'rejected') {
            return { confirmed: false, error: status.error || `Transaction ${status.status}` };
          }
        } catch (e) {
          console.warn('[create-proposal] Status poll error:', e);
        }
        await new Promise((r) => setTimeout(r, TX_POLL_INTERVAL));
      }
      return { confirmed: false };
    },
    [transactionStatus],
  );

  const createProposal = useCallback(
    async (params: CreateProposalParams): Promise<CreateProposalResult> => {
      const progress = params.onProgress || (() => {});

      if (!address) return { transactionId: undefined, status: 'error', error: 'Wallet not connected' };
      if (!executeTransaction) return { transactionId: undefined, status: 'error', error: 'Wallet does not support transactions' };

      setIsLoading(true);
      setError(null);

      try {
        // Generate a unique proposal ID from param_type + new_value + timestamp
        const proposalIdNum = BigInt(params.paramType) * BigInt(1e15) + BigInt(Date.now());
        const proposalId = `${proposalIdNum}field`;

        // Fetch credits record for bond
        progress('Fetching wallet records...');
        let records: RecordItem[];
        try {
          records = await withTimeout(
            requestRecords!('credits.aleo', true) as Promise<RecordItem[]>,
            RECORD_FETCH_TIMEOUT,
            'Record fetch',
          );
        } catch (e) {
          throw new Error(`Failed to fetch wallet records: ${(e as Error).message}`);
        }

        const totalNeeded = params.bondAmount + CREATE_FEE;
        const usableRecords = records
          .filter((r: RecordItem) => !r.spent)
          .map((r: RecordItem) => ({ record: r, balance: parseMicrocredits(r) }))
          .filter((r: { balance: number }) => r.balance > 0)
          .sort((a: { balance: number }, b: { balance: number }) => b.balance - a.balance);

        if (usableRecords.length === 0 || usableRecords[0].balance < totalNeeded) {
          const needed = totalNeeded / 1_000_000;
          throw new Error(
            `Insufficient balance. Need ${needed} ALEO (${params.bondAmount / 1_000_000} bond + ${CREATE_FEE / 1_000_000} fee). ` +
            `Largest record: ${usableRecords.length > 0 ? (usableRecords[0].balance / 1_000_000).toFixed(2) : '0'} ALEO.`,
          );
        }

        const creditRecord = extractRecordInput(usableRecords[0].record);
        if (!creditRecord) throw new Error('Could not extract record data from wallet.');

        // create_gov_prop(proposal_id, param_type, new_value, deadline, bond_amount, user_credit)
        const inputs = [
          proposalId,                           // proposal_id: field
          `${params.paramType}u8`,              // param_type: u8
          `${params.newValue}u64`,              // new_value: u64
          `${params.deadline}u64`,              // deadline: u64 (block height)
          `${params.bondAmount}u64`,            // bond_amount: u64
          creditRecord,                          // user_credit: credits.aleo/credits
        ];

        progress('Submitting proposal to wallet...');

        let txResult;
        try {
          txResult = await executeTransaction({
            program: PROGRAM_ID,
            function: 'create_gov_prop',
            inputs: inputs as string[],
            fee: CREATE_FEE,
            privateFee: false,
            recordIndices: [5], // index 5 = user_credit record
          });
        } catch (walletErr) {
          const msg = (walletErr as Error)?.message || 'Transaction rejected';
          if (msg.toLowerCase().includes('reject') || msg.toLowerCase().includes('cancel') || msg.toLowerCase().includes('denied')) {
            throw new Error('Transaction rejected by wallet.');
          }
          throw walletErr;
        }

        const tempTxId = typeof txResult === 'string' ? txResult : txResult?.transactionId;
        if (!tempTxId) throw new Error('Wallet did not return a transaction ID.');

        progress('Transaction submitted. Waiting for confirmation...');
        const result = await pollTransactionStatus(tempTxId);
        if (result.error) throw new Error(result.error);

        setIsLoading(false);
        return {
          transactionId: result.onChainId || tempTxId,
          status: result.confirmed ? 'success' : 'pending',
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to create proposal';
        setError(msg);
        setIsLoading(false);
        return { transactionId: undefined, status: 'error', error: msg };
      }
    },
    [address, executeTransaction, requestRecords, pollTransactionStatus],
  );

  return { createProposal, isLoading, error };
}

// ────────────────────────────────────────────────────────────────
// Vote on Proposal hook
// ────────────────────────────────────────────────────────────────

export function useVoteProposal() {
  const { address, executeTransaction } = useWallet();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const vote = useCallback(
    async (proposalId: string, support: boolean): Promise<{ transactionId?: string; error?: string }> => {
      if (!address) return { error: 'Wallet not connected' };
      if (!executeTransaction) return { error: 'Wallet does not support transactions' };

      setIsLoading(true);
      setError(null);

      try {
        const formattedId = proposalId.endsWith('field') ? proposalId : `${proposalId}field`;

        const txResult = await executeTransaction({
          program: PROGRAM_ID,
          function: 'vote_gov_prop',
          inputs: [formattedId, `${support}`],
          fee: CREATE_FEE,
          privateFee: false,
        });

        const txId = typeof txResult === 'string' ? txResult : txResult?.transactionId;
        setIsLoading(false);
        return { transactionId: txId };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Vote failed';
        setError(msg);
        setIsLoading(false);
        return { error: msg };
      }
    },
    [address, executeTransaction],
  );

  return { vote, isLoading, error };
}
