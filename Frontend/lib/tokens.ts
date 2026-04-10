// Token configuration for supported pool denominations
// Maps on-chain token_id (field) to display metadata

export interface TokenConfig {
  symbol: string;
  name: string;
  decimals: number; // microcredits for ALEO (6), varies for ARC-21
}

// Known token IDs on Aleo testnet
// Keys are stored WITHOUT the 'field' suffix since getTokenConfig() strips it before lookup
const TOKEN_MAP: Record<string, TokenConfig> = {
  '0': { symbol: 'ALEO', name: 'Aleo Credits', decimals: 6 },
  '3443843282313283355522573239085696902919850365217539366784739393210722344986': {
    symbol: 'USDCx',
    name: 'USD Coin (Bridged)',
    decimals: 6,
  },
  '1720656054148968416707556309956890880948256853809961073853568298182367621055': {
    symbol: 'USAD',
    name: 'Aleo Dollar',
    decimals: 6,
  },
};

/**
 * Look up token config by on-chain token_id.
 * Returns ALEO config for unknown tokens (safe fallback).
 */
export function getTokenConfig(tokenId: string): TokenConfig {
  // Normalize: strip 'field' suffix if present
  const normalized = tokenId.replace('field', '').trim();
  return TOKEN_MAP[normalized] || TOKEN_MAP['0'];
}

/**
 * Get display symbol for a token_id.
 */
export function getTokenSymbol(tokenId: string): string {
  return getTokenConfig(tokenId).symbol;
}

/**
 * Convert raw on-chain amount to human-readable value.
 */
export function formatTokenAmount(amount: number, tokenId: string): number {
  const config = getTokenConfig(tokenId);
  return amount / Math.pow(10, config.decimals);
}
