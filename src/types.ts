export type Position = {
  market: string;
  marketIndex: number | null;
  baseUi: number;
  notionalUsd: number;
  entryPrice: number;
  oraclePrice: number;
  pnlUsd: number;
  liqPrice: number | null;
  maintWeightPct: number;
  collateralUsd?: number;
};

export type SpotBalance = {
  symbol: string;
  amountUi: number;
  priceUsd: number;
  netUsd: number;
};

export type AccountSnapshot = {
  address: string;
  owner: string;
  equityUsd: number;
  healthMaintUsd: number;
  healthInitUsd: number;
  liabilitiesUsd: number;
  assetsUsd: number;
  leverage: number;
  positions: Position[];
  spot: SpotBalance[];
};

export type Snapshot = {
  generatedAt: string;
  slot: number;
  source: string;
  accounts: AccountSnapshot[];
  markets: Record<string, { oraclePrice: number }>;
};

export const underlier = (market: string): string =>
  market.replace(/-PERP$/i, "").toUpperCase();
