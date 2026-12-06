import type { AccountSnapshot, Position } from "../types";

export type Shock = { sol: number; btc: number; eth: number; alt: number };

export const ZERO_SHOCK: Shock = { sol: 0, btc: 0, eth: 0, alt: 0 };

const classOf = (market: string): keyof Shock => {
  const u = market.toUpperCase();
  if (u.startsWith("SOL")) return "sol";
  if (u.startsWith("BTC")) return "btc";
  if (u.startsWith("ETH")) return "eth";
  return "alt";
};

export const shockFor = (market: string, s: Shock): number => s[classOf(market)];

/** Signed % move at which a position hits its liquidation price (null if unknown). */
export const liqThreshold = (p: Position): number | null => {
  if (p.liqPrice == null || p.liqPrice <= 0 || p.oraclePrice <= 0) return null;
  return (p.liqPrice - p.oraclePrice) / p.oraclePrice;
};

export const positionPnlUnderShock = (p: Position, s: Shock): number =>
  p.notionalUsd * shockFor(p.market, s);

/** Signed uniform shock that first liquidates any position in the account. */
export const deathShock = (a: AccountSnapshot): number | null => {
  const thresholds = a.positions.map(liqThreshold).filter((t): t is number => t != null);
  if (thresholds.length > 0) {
    let best = thresholds[0];
    for (const t of thresholds) if (Math.abs(t) < Math.abs(best)) best = t;
    return best;
  }
  const net = a.positions.reduce((acc, p) => acc + p.notionalUsd, 0);
  if (net === 0) return null;
  const s = -a.healthMaintUsd / net;
  if (!isFinite(s)) return null;
  if (net > 0 && s >= 0) return null;
  if (net < 0 && s <= 0) return null;
  return s;
};

/** Positions that would be liquidated under a scenario. */
export const liquidatedPositions = (a: AccountSnapshot, s: Shock): Position[] =>
  a.positions.filter((p) => {
    const t = liqThreshold(p);
    if (t == null) return false;
    const shock = shockFor(p.market, s);
    return p.baseUi >= 0 ? shock <= t : shock >= t;
  });

/** Loss room (USD) left after the adverse part of a scenario. */
export const healthUnderShock = (a: AccountSnapshot, s: Shock): number => {
  let room = a.healthMaintUsd;
  for (const p of a.positions) {
    const shock = shockFor(p.market, s);
    const adverse = p.baseUi >= 0 ? -Math.min(0, shock) : Math.max(0, shock);
    room -= Math.abs(p.notionalUsd) * adverse;
  }
  return room;
};

export const equityUnderShock = (a: AccountSnapshot, s: Shock): number => {
  let pnl = 0;
  for (const p of a.positions) pnl += positionPnlUnderShock(p, s);
  return a.equityUsd + pnl;
};

export const grossNotional = (a: AccountSnapshot): number =>
  a.positions.reduce((acc, p) => acc + Math.abs(p.notionalUsd), 0);

/** Buffer in % — distance to the first liquidation if known, else health/notional. */
export const bufferPct = (a: AccountSnapshot): number => {
  const d = deathShock(a);
  if (d != null && a.positions.some((p) => liqThreshold(p) != null)) return Math.abs(d) * 100;
  const g = grossNotional(a);
  if (g === 0) return a.healthMaintUsd > 0 ? 999 : 0;
  return (a.healthMaintUsd / g) * 100;
};

export const fmtUsd = (v: number): string => {
  const a = Math.abs(v);
  const sign = v < 0 ? "-" : "";
  if (a >= 1e9) return `${sign}$${(a / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${sign}$${(a / 1e6).toFixed(2)}M`;
  if (a >= 1e3) return `${sign}$${(a / 1e3).toFixed(1)}K`;
  return `${sign}$${a.toFixed(2)}`;
};

export const fmtPct = (v: number, digits = 1): string =>
  `${v > 0 ? "+" : ""}${v.toFixed(digits)}%`;

export const healthClass = (health: number): "ok" | "warn" | "danger" =>
  health > 0 ? (health > 1000 ? "ok" : "warn") : "danger";

export const distanceToLiq = (p: Position): number | null => {
  const t = liqThreshold(p);
  return t == null ? null : t * 100;
};
