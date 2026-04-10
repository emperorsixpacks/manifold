'use client';

import { useState, useCallback } from 'react';
import { useWallet } from '@provablehq/aleo-wallet-adaptor-react';

const PROGRAM_ID = 'manifoldpredictionv9.aleo';
const CREATE_FEE = 2_000_000; // 2 ALEO fee for create_pool_public (cross-program ZK proof)
const RECORD_FETCH_TIMEOUT = 15_000;
const TX_POLL_INTERVAL = 3000;
const TX_POLL_MAX_ATTEMPTS = 60; // 3 minutes max (deployment is slow)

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

/** Convert a string to a field value (matching Oracle's stringToField) */
function stringToField(str: string): string {
  const encoder = new TextEncoder();
  const bytes = encoder.encode(str);
  const limited = bytes.length > 31 ? bytes.slice(0, 31) : bytes;
  let hex = '';
  for (let i = 0; i < limited.length; i++) hex += limited[i].toString(16).padStart(2, '0');
  const bigInt = BigInt('0x' + hex);
  return `${bigInt}field`;
}

interface CreateMarketParams {
  title: string;
  description: string;
  category: string;
  imageUrl?: string;
  optionLabels: string[];
  numOptions: number;
  deadline: number; // Unix timestamp
  bondAmount: number; // In whole ALEO (e.g. 10)
  tokenId: string;
  onProgress?: (message: string) => void;
}

interface CreateMarketResult {
  transactionId: string | undefined;
  marketId: string | undefined;
  status: 'pending' | 'success' | 'error';
  error?: string;
}

export function useCreateMarket() {
  const {
    address,
    executeTransaction,
    requestRecords,
    transactionStatus,
  } = useWallet();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pollTransactionStatus = useCallback(
    async (tempTxId: string): Promise<{ confirmed: boolean; onChainId?: string; error?: string }> => {
      if (!transactionStatus) {
        return { confirmed: false, onChainId: tempTxId };
      }
      for (let attempt = 0; attempt < TX_POLL_MAX_ATTEMPTS; attempt++) {
        try {
          const status = await transactionStatus(tempTxId);
          if (status.status === 'accepted') {
            return { confirmed: true, onChainId: status.transactionId };
          }
          if (status.status === 'failed' || status.status === 'rejected') {
            return { confirmed: false, error: status.error || `Transaction ${status.status}` };
          }
        } catch (e) {
          console.warn('[create-market] Status poll error:', e);
        }
        await new Promise((r) => setTimeout(r, TX_POLL_INTERVAL));
      }
      return { confirmed: false };
    },
    [transactionStatus],
  );

  const createMarket = useCallback(
    async (params: CreateMarketParams): Promise<CreateMarketResult> => {
      const progress = params.onProgress || (() => {});

      if (!address) {
        return { transactionId: undefined, marketId: undefined, status: 'error', error: 'Wallet not connected' };
      }
      if (!executeTransaction) {
        return { transactionId: undefined, marketId: undefined, status: 'error', error: 'Wallet does not support transactions' };
      }

      setIsLoading(true);
      setError(null);

      try {
        // 1. Convert inputs to field format
        progress('Preparing market data...');
        const titleField = stringToField(params.title);
        const descField = stringToField(params.description || 'Prediction market');
        const optionFields = [
          stringToField(params.optionLabels[0] || 'Yes'),
          stringToField(params.optionLabels[1] || 'No'),
          params.numOptions >= 3 ? stringToField(params.optionLabels[2] || '') : '0field',
          params.numOptions >= 4 ? stringToField(params.optionLabels[3] || '') : '0field',
        ];
        const tokenIdField = params.tokenId.endsWith('field') ? params.tokenId : `${params.tokenId}field`;
        const bondMicrocredits = Math.floor(params.bondAmount * 1_000_000);

        // Pool ID = hash of title field (same as Oracle's generateMarketId)
        const poolId = titleField;

        // 2. Fetch credits records for bond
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

        // Find a record with enough balance for bond + fee
        const totalNeeded = bondMicrocredits + CREATE_FEE;
        const usableRecords = records
          .filter((r: RecordItem) => !r.spent)
          .map((r: RecordItem) => ({ record: r, balance: parseMicrocredits(r) }))
          .filter((r: { balance: number }) => r.balance > 0)
          .sort((a: { balance: number }, b: { balance: number }) => b.balance - a.balance);

        if (usableRecords.length === 0 || usableRecords[0].balance < totalNeeded) {
          const needed = totalNeeded / 1_000_000;
          throw new Error(
            `Insufficient balance. Need ${needed} ALEO (${params.bondAmount} bond + ${CREATE_FEE / 1_000_000} fee). ` +
            `Largest record: ${usableRecords.length > 0 ? (usableRecords[0].balance / 1_000_000).toFixed(2) : '0'} ALEO.`,
          );
        }

        const bondRecord = extractRecordInput(usableRecords[0].record);
        if (!bondRecord) {
          throw new Error('Could not extract record data from wallet.');
        }

        // 3. Build transaction inputs for create_pool_public
        // Signature: create_pool_public(pool_id, title, description, options, num_options, deadline, token_id, user_credit, bond_amount)
        const inputs = [
          poolId,                                         // pool_id: field
          titleField,                                     // title: field
          descField,                                      // description: field
          `[${optionFields.join(', ')}]`,                 // options: [field; 4]
          `${params.numOptions}u8`,                       // num_options: u8
          `${params.deadline}u64`,                        // deadline: u64
          tokenIdField,                                   // token_id: field
          bondRecord,                                     // user_credit: credits.aleo/credits (private record)
          `${bondMicrocredits}u64`,                       // bond_amount: u64
        ];

        progress('Submitting transaction to wallet...');

        // 4. Execute transaction
        let txResult;
        try {
          txResult = await executeTransaction({
            program: PROGRAM_ID,
            function: 'create_pool_public',
            inputs: inputs as string[],
            fee: CREATE_FEE,
            privateFee: false,
            recordIndices: [7], // index 7 = user_credit record
          });
        } catch (walletErr) {
          // Wallet rejected or user cancelled
          const msg = (walletErr as Error)?.message || 'Transaction rejected';
          if (msg.toLowerCase().includes('reject') || msg.toLowerCase().includes('cancel') || msg.toLowerCase().includes('denied') || msg.toLowerCase().includes('user')) {
            throw new Error('Transaction rejected by wallet. Market was not created.');
          }
          throw walletErr;
        }

        const tempTxId = typeof txResult === 'string' ? txResult : txResult?.transactionId;
        if (!tempTxId) {
          throw new Error('Wallet did not return a transaction ID. Market was not created.');
        }

        progress('Transaction submitted. Waiting for confirmation...');

        // 5. Poll for confirmation
        const result = await pollTransactionStatus(tempTxId);
        if (result.error) {
          throw new Error(result.error);
        }

        const finalTxId = result.onChainId || tempTxId;

        // 6. Only register with Oracle if transaction was confirmed or at least not rejected
        if (result.confirmed || !result.error) {
          progress('Registering market with Oracle...');
          try {
            await fetch('/api/markets/public', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                title: params.title.trim(),
                description: params.description.trim(),
                option_a_label: params.optionLabels[0] || 'Yes',
                option_b_label: params.optionLabels[1] || 'No',
                option_c_label: params.numOptions >= 3 ? params.optionLabels[2] : '',
                option_d_label: params.numOptions >= 4 ? params.optionLabels[3] : '',
                category: params.category || 'Crypto',
                image_url: params.imageUrl || '',
                num_options: params.numOptions,
                deadline: params.deadline,
                token_id: params.tokenId,
                creator_address: address,
                bond_amount: bondMicrocredits,
                tx_id: finalTxId,
              }),
            });
          } catch (e) {
            console.warn('[create-market] Oracle registration failed (market is on-chain):', e);
          }
        }

        setIsLoading(false);
        return {
          transactionId: finalTxId,
          marketId: poolId,
          status: result.confirmed ? 'success' : 'pending',
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to create market';
        setError(msg);
        setIsLoading(false);
        return { transactionId: undefined, marketId: undefined, status: 'error', error: msg };
      }
    },
    [address, executeTransaction, requestRecords, pollTransactionStatus],
  );

  return { createMarket, isLoading, error };
}
