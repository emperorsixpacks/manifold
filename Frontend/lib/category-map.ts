import { MarketCategory } from '@/types';

const METRIC_TYPE_MAP: Record<string, MarketCategory> = {
  eth_price: 'Crypto',
  btc_dominance: 'Crypto',
  eth_staking_rate: 'DeFi',
  eth_gas_price: 'Crypto',
  stablecoin_peg: 'DeFi',
  fear_greed: 'Crypto',
};

// Order matters: more specific patterns first, broader ones last
const KEYWORD_MAP: [RegExp, MarketCategory][] = [
  [/\b(iran|israel|hamas|hezbollah|middle\s*east|conflict|ceasefire|war|military|sanctions)\b/i, 'Iran'],
  [/\b(oil|opec|crude|barrel|petroleum|brent|wti|energy\s*price)\b/i, 'Oil'],
  [/\b(climate|carbon|emissions|temperature|global\s*warming|renewable|solar|wind\s*energy|esg)\b/i, 'Climate'],
  [/\b(defi|tvl|uniswap|aave|lido|staking|swap|liquidity|yield|amm|apr)\b/i, 'DeFi'],
  [/\b(ai|artificial intelligence|machine learning|gpt|llm|neural|openai|claude|gemini|model)\b/i, 'AI'],
  [/\b(election|president|congress|senate|vote|political|government|policy|regulation|democrat|republican)\b/i, 'Politics'],
  [/\b(nfl|nba|soccer|football|world\s*cup|olympics|tennis|sports|championship|league|team|player)\b/i, 'Sports'],
  [/\b(finance|stock|market\s*cap|s&p|nasdaq|dow|fed|interest\s*rate|inflation|gdp|economy|company|revenue)\b/i, 'Finance'],
  [/\b(culture|music|movie|film|art|fashion|celebrity|award|oscar|grammy|viral|trend|meme)\b/i, 'Culture'],
  [/\b(science|research|discovery|space|nasa|mars|physics|biology|medical|vaccine|drug|study)\b/i, 'Science'],
  [/\b(tech|software|hardware|computing|quantum|proof|proving|apple|google|microsoft|launch|release)\b/i, 'Tech'],
  [/\b(bitcoin|btc|ethereum|eth|solana|sol|aleo|token|chain|l2|layer\s*2|zk|blockchain|crypto|nft|web3)\b/i, 'Crypto'],
];

export function inferCategory(metricType: string, title: string): MarketCategory {
  if (metricType && METRIC_TYPE_MAP[metricType]) {
    return METRIC_TYPE_MAP[metricType];
  }

  for (const [pattern, category] of KEYWORD_MAP) {
    if (pattern.test(title)) {
      return category;
    }
  }

  return 'Crypto';
}

export const ALL_CATEGORIES: MarketCategory[] = [
  'Crypto', 'DeFi', 'Tech', 'AI', 'Finance', 'Politics',
  'Sports', 'Iran', 'Oil', 'Culture', 'Climate', 'Science',
];
