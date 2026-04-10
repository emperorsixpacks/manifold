'use client';

import { useMemo, useState, useCallback, createContext, useContext } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AleoWalletProvider } from '@provablehq/aleo-wallet-adaptor-react';
import { WalletAdapter, WalletDecryptPermission } from '@provablehq/aleo-wallet-standard';
import { Network } from '@provablehq/aleo-types';
import { LeoWalletAdapter } from '@provablehq/aleo-wallet-adaptor-leo';
import { PuzzleWalletAdapter } from '@provablehq/aleo-wallet-adaptor-puzzle';
import { ShieldWalletAdapter } from '@provablehq/aleo-wallet-adaptor-shield';
import { GalileoWalletAdapter } from '@provablehq/aleo-wallet-adaptor-prove-alpha';

const PROGRAM_ID = 'manifoldpredictionv9.aleo';
const CREDITS_PROGRAM = 'credits.aleo';
const PROGRAMS = [PROGRAM_ID, CREDITS_PROGRAM];

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      refetchOnWindowFocus: false,
    },
  },
});

const WalletReconnectContext = createContext<() => void>(() => {});
export const useWalletReconnect = () => useContext(WalletReconnectContext);

export function Providers({ children }: { children: React.ReactNode }) {
  const [providerKey, setProviderKey] = useState(0);

  const wallets = useMemo(
    () => [
      new GalileoWalletAdapter(),
      new ShieldWalletAdapter(),
      new LeoWalletAdapter(),
      new PuzzleWalletAdapter(),
    ] as WalletAdapter[],
    []
  );

  const reconnectWallet = useCallback(() => {
    setProviderKey((k) => k + 1);
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <WalletReconnectContext.Provider value={reconnectWallet}>
        <AleoWalletProvider
          key={providerKey}
          wallets={wallets}
          decryptPermission={WalletDecryptPermission.OnChainHistory}
          network={Network.TESTNET}
          programs={PROGRAMS}
        >
          {children}
        </AleoWalletProvider>
      </WalletReconnectContext.Provider>
    </QueryClientProvider>
  );
}
