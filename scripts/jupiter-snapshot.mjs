#!/usr/bin/env node
/**
 * PerpLens snapshot generator — Jupiter Perps (Solana mainnet).
 *
 * 1) Discovers recently active traders from Jupiter Perps program transactions (Helius RPC).
 * 2) Pulls each wallet's open positions from the public perps API (mark price, liq price, pnl).
 * 3) Writes a compact snapshot for the dashboard.
 *
 * Usage: RPC_URL="https://mainnet.helius-rpc.com/?api-key=..." node scripts/jupiter-snapshot.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import web3Pkg from "@solana/web3.js";

const { Connection, PublicKey } = web3Pkg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outPath = process.argv[2] || path.join(__dirname, "..", "src", "data", "snapshot.json");
const rpc = process.env.RPC_URL;
if (!rpc) {
  console.error("RPC_URL is required");
  process.exit(1);
}

const PERPS_PROGRAM = new PublicKey("PERPHjGBqRHArX4DySjwM6UJHiR3sWAatqfdBS2qQJu");
const TX_SCAN = Number(process.env.TX_SCAN || 160);
const MAX_WALLETS = Number(process.env.MAX_WALLETS || 260);
const API = "https://perps-api.jup.ag/v1/positions";
const UA = { "User-Agent": "Mozilla/5.0", Accept: "application/json" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const KNOWN_MINTS = {
  So11111111111111111111111111111111111111112: "SOL",
  EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: "USDC",
  "3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh": "BTC",
  "7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs": "ETH",
};

const symbolCache = new Map();
async function mintSymbol(mint) {
  if (KNOWN_MINTS[mint]) return KNOWN_MINTS[mint];
  if (symbolCache.has(mint)) return symbolCache.get(mint);
  try {
    const r = await fetch(`https://tokens.jup.ag/token/${mint}`, { headers: UA });
    if (r.ok) {
      const j = await r.json();
      const s = j?.symbol || "ALT";
      symbolCache.set(mint, s);
      return s;
    }
  } catch {}
  symbolCache.set(mint, "TOKEN");
  return "TOKEN";
}

async function apiPositions(wallet) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(`${API}?walletAddress=${wallet}`, { headers: UA });
      if (r.status === 429) {
        await sleep(1200);
        continue;
      }
      if (!r.ok) return null;
      const j = await r.json();
      return Array.isArray(j.dataList) ? j.dataList : [];
    } catch {
      await sleep(500);
    }
  }
  return null;
}

const num = (s, fallback = 0) => {
  const v = typeof s === "number" ? s : parseFloat(s);
  return Number.isFinite(v) ? v : fallback;
};

console.log("discovering active traders via", rpc.replace(/api-key=[^&]+/, "api-key=***"));
const connection = new Connection(rpc, { commitment: "confirmed" });
const SKIP = Number(process.env.SKIP_SIGS || 0);
let allSigs = [];
let before;
while (allSigs.length < SKIP + TX_SCAN) {
  const page = await connection.getSignaturesForAddress(PERPS_PROGRAM, {
    limit: Math.min(1000, SKIP + TX_SCAN - allSigs.length),
    before,
  });
  if (!page.length) break;
  allSigs = allSigs.concat(page);
  before = page[page.length - 1].signature;
  if (page.length < 1000) break;
}
const sigs = allSigs.slice(SKIP, SKIP + TX_SCAN);
console.log("program signatures:", sigs.length);

const signers = new Map();
let scanned = 0;
for (const s of sigs) {
  scanned++;
  if (scanned > TX_SCAN) break;
  try {
    const tx = await connection.getTransaction(s.signature, {
      maxSupportedTransactionVersion: 0,
      commitment: "confirmed",
    });
    const msg = tx?.transaction?.message;
    const nSig = msg?.header?.numRequiredSignatures ?? 0;
    const keys = msg?.staticAccountKeys ?? [];
    for (const k of keys.slice(0, nSig)) {
      const a = k.toBase58();
      if (a.startsWith("perp") || a.startsWith("JUP")) continue;
      signers.set(a, (signers.get(a) || 0) + 1);
    }
  } catch {}
  await sleep(90);
  if (scanned % 50 === 0) console.log(`  txs ${scanned}/${Math.min(130, sigs.length)} signers ${signers.size}`);
}
const wallets = [...signers.entries()].sort((a, b) => b[1] - a[1]).slice(0, MAX_WALLETS).map(([w]) => w);
console.log("candidate wallets:", wallets.length);

const byWallet = [];
for (const w of wallets) {
  const positions = await apiPositions(w);
  await sleep(60);
  if (!positions || positions.length === 0) continue;
  const open = positions.filter((p) => num(p.sizeUsdDelta) > 0 && (p.side === "long" || p.side === "short"));
  if (open.length === 0) continue;
  byWallet.push({ wallet: w, positions: open });
}
console.log("wallets with open positions:", byWallet.length);

const accounts = [];
for (const { wallet, positions } of byWallet) {
  const pos = [];
  for (const p of positions) {
    const mark = num(p.markPrice);
    const sizeUsd = num(p.sizeUsdDelta) / 1e6;
    const side = p.side === "long" ? 1 : -1;
    const base = mark > 0 ? (sizeUsd / mark) * side : 0;
    const liq = num(p.liquidationPrice, 0);
    const sym = await mintSymbol(p.marketMint);
    pos.push({
      market: `${sym}-PERP`,
      marketIndex: null,
      baseUi: base,
      notionalUsd: sizeUsd * side,
      entryPrice: num(p.entryPrice),
      oraclePrice: mark,
      pnlUsd: num(p.pnlAfterFeesUsd) / 1e6,
      liqPrice: liq > 0 ? liq : null,
      maintWeightPct: 100,
      collateralUsd: num(p.collateralUsd) / 1e6,
    });
  }
  const gross = pos.reduce((s, x) => s + Math.abs(x.notionalUsd), 0);
  const equity = pos.reduce((s, x) => s + x.collateralUsd + x.pnlUsd, 0);
  // Loss room: USD the position can absorb before hitting its liquidation price.
  const room = pos.reduce((s, x) => {
    if (!x.liqPrice) return s;
    return s + Math.abs(x.oraclePrice - x.liqPrice) * Math.abs(x.baseUi);
  }, 0);
  if (gross < 500) continue;
  accounts.push({
    address: wallet,
    owner: wallet,
    equityUsd: equity,
    healthMaintUsd: room,
    healthInitUsd: room,
    liabilitiesUsd: Math.max(0, gross - equity),
    assetsUsd: pos.reduce((s, x) => s + x.collateralUsd, 0),
    leverage: equity > 0 ? gross / equity : 0,
    positions: pos,
    spot: [],
  });
}

accounts.sort((a, b) => {
  const gx = a.positions.reduce((s, p) => s + Math.abs(p.notionalUsd), 0);
  const gy = b.positions.reduce((s, p) => s + Math.abs(p.notionalUsd), 0);
  return gy - gx;
});
const top = accounts.slice(0, 90);
const markets = {};
for (const a of top) for (const p of a.positions) markets[p.market] = { oraclePrice: p.oraclePrice };

const snapshot = {
  generatedAt: new Date().toISOString(),
  slot: await connection.getSlot().catch(() => 0),
  source: "jupiter-perps (public API) + helius trader discovery",
  accounts: top,
  markets,
};
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(snapshot, null, 1));
console.log(
  `wrote ${top.length} accounts -> ${outPath} | gross notional $${(
    top.reduce((s, a) => s + a.positions.reduce((x, p) => x + Math.abs(p.notionalUsd), 0), 0) / 1e6
  ).toFixed(2)}M | equity $${(top.reduce((s, a) => s + a.equityUsd, 0) / 1e6).toFixed(2)}M`
);
