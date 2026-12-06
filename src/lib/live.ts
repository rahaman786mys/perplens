import type { AccountSnapshot, Position } from "../types";

const MINT_SYMBOL: Record<string, string> = {
  So11111111111111111111111111111111111111112: "SOL",
  "3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh": "BTC",
  "7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs": "ETH",
};

const num = (s: unknown, fallback = 0): number => {
  const v = typeof s === "number" ? s : parseFloat(String(s));
  return Number.isFinite(v) ? v : fallback;
};

type ApiPosition = {
  side?: string;
  marketMint?: string;
  sizeUsdDelta?: string | number;
  markPrice?: string | number;
  entryPrice?: string | number;
  liquidationPrice?: string | number;
  pnlAfterFeesUsd?: string | number;
  collateralUsd?: string | number;
};

export async function fetchLiveAccount(wallet: string): Promise<AccountSnapshot | null> {
  const r = await fetch(
    `https://perps-api.jup.ag/v1/positions?walletAddress=${encodeURIComponent(wallet)}`,
    { headers: { Accept: "application/json" } }
  );
  if (!r.ok) throw new Error(`perps API ${r.status}`);
  const j = await r.json();
  const open = ((j.dataList ?? []) as ApiPosition[]).filter(
    (p) => num(p.sizeUsdDelta) > 0 && (p.side === "long" || p.side === "short")
  );
  if (open.length === 0) return null;

  const positions: Position[] = open.map((p) => {
    const mark = num(p.markPrice);
    const sizeUsd = num(p.sizeUsdDelta) / 1e6;
    const sign = p.side === "long" ? 1 : -1;
    const liq = num(p.liquidationPrice);
    const sym = MINT_SYMBOL[p.marketMint ?? ""] ?? "ALT";
    return {
      market: `${sym}-PERP`,
      marketIndex: null,
      baseUi: mark > 0 ? (sizeUsd / mark) * sign : 0,
      notionalUsd: sizeUsd * sign,
      entryPrice: num(p.entryPrice),
      oraclePrice: mark,
      pnlUsd: num(p.pnlAfterFeesUsd) / 1e6,
      liqPrice: liq > 0 ? liq : null,
      maintWeightPct: 100,
      collateralUsd: num(p.collateralUsd) / 1e6,
    };
  });

  const gross = positions.reduce((s, x) => s + Math.abs(x.notionalUsd), 0);
  const equity = positions.reduce((s, x) => s + (x.collateralUsd ?? 0) + x.pnlUsd, 0);
  const room = positions.reduce((s, x) => {
    if (!x.liqPrice) return s;
    return s + Math.abs(x.oraclePrice - x.liqPrice) * Math.abs(x.baseUi);
  }, 0);

  return {
    address: wallet,
    owner: wallet,
    equityUsd: equity,
    healthMaintUsd: room,
    healthInitUsd: room,
    liabilitiesUsd: Math.max(0, gross - equity),
    assetsUsd: positions.reduce((s, x) => s + (x.collateralUsd ?? 0), 0),
    leverage: equity > 0 ? gross / equity : 0,
    positions,
    spot: [],
  };
}
