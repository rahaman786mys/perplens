# PerpLens — liquidation X-ray & cascade simulator for Solana perps

**Who gets liquidated first?** PerpLens reads live Solana perp accounts, ranks them by how little price pain they can absorb, and lets you stress-test any of them — before the market does. The cascade simulator shows how much notional dies at each 1% move, so you can see liquidation walls before the market hits them.

Built for the Solana Foundation *Perps and Prediction Markets* hackathon (Dec 2026).

## Demo

▶ **[Watch the 40-second demo (mp4)](docs/demo.mp4)** · **Live demo:** https://rahaman786mys.github.io/perplens/

![PerpLens demo preview](docs/preview.gif)

![PerpLens dashboard](docs/screenshot-xray.png)

![Cascade simulator](docs/screenshot-cascade.png)

## What it does

- **Fragility board** — every tracked perp account ranked by distance to its first liquidation. Smallest shock to death at the top.
- **Account X-ray** — side, size, collateral, notional, entry vs oracle, uPnL, liquidation price and distance-to-liq per position.
- **Stress test** — shove SOL / BTC / ETH / alts by −60%…+30% and watch equity, loss room and the liquidation tripwire (real liq prices, not an approximation) update per position.
- **Cascade simulator** — for any market, aggregate tracked positions by the move that liquidates them: notional liquidated per 1% step, cumulative walls at −20% / −40%, and the "first to die" list.
- **Live data pipeline** — active traders discovered from on-chain Jupiter Perps program activity (Helius RPC), positions enriched from the public perps API (mark price, liquidation price, PnL after fees). One command to refresh.

## Why it belongs on Solana

Perp accounts are public chain state. Solana's single shared state machine means a risk lens can discover traders and recompute every account at slot speed, without a private indexer. On a venue like Jupiter Perps, positions die one by one — PerpLens shows where the bodies will pile up.

## Architecture

```
scripts/jupiter-snapshot.mjs   Helius trader discovery → perps API → snapshot
src/data/snapshot.json         committed snapshot (demo data → replace with live run)
src/lib/risk.ts                liq thresholds, death shock, stress math, cascade inputs
src/components/Cascade.tsx     cascade simulator (liquidation walls per price move)
src/App.tsx                    dashboard: fragility board, stress tester, position X-ray
```

### Run the app

```bash
npm install
npm run dev
```

### Refresh the snapshot (live data)

Needs a Solana RPC that allows `getSignaturesForAddress`/`getTransaction` at scale (Helius free plan works):

```bash
RPC_URL="https://mainnet.helius-rpc.com/?api-key=YOUR_KEY" npm run snapshot
npm run build
```

The committed snapshot ships in the repo so the demo runs without any API key.

## Limitations (disclosed by design)

- Coverage is the set of recently active traders discovered on-chain (variable per run); cascade totals are "tracked notional", not full market open interest.
- Stress PnL is first-order linear in notional; funding accrual between snapshot and scenario is not simulated. Liquidation checks use the venue's reported liquidation prices.
- Jupiter Perps positions are isolated per position; liquidation of one position does not cascade within an account on-chain. The simulator's "cascade" is market-level clustering, clearly labeled.
- Not financial advice.

## License

MIT
