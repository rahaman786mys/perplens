# Demo script (2 minutes, screen recording)

Record with OBS/Loom at 1440p. Warm the app once before recording (open both tabs).

1. **Cold open (0:00–0:10)**
   Open the app. "On Solana, every perp account is one candle away from liquidation. Nobody can see who dies first — until now."

2. **Hero + stats (0:10–0:25)**
   Point at the headline and stats line: "PerpLens reads live perp accounts from chain state and ranks them by how small a shock they can survive — right now N accounts, $X of notional."

3. **Fragility board (0:25–0:45)**
   Hover the top row. "This account liquidates on a X% move. The board is sorted by that number, so the top of the list is who dies first."

4. **Stress test (0:45–1:15)**
   Click a fragile account. Drag SOL to −20%, then −40%. "Equity, loss room and the liquidation tripwire recompute per position — watch it flip to LIQUIDATABLE before the market does."

5. **Cascade simulator (1:15–1:45)**
   Switch to the Cascade tab. "This is the part nobody has: every tracked position bucketed by the move that liquidates it. At −20% this much notional dies; at −40% this much. These are the liquidation walls before the market hits them." Point at bars and the 'first to die' table.

6. **Why Solana + close (1:45–2:00)**
   "Accounts are public state on one shared machine — anyone can recompute this without trusting an indexer. Data refreshes with one command. Open source, MIT. The repo is at github.com/rahaman786mys/perplens."

## Submission copy

Title: **PerpLens — liquidation X-ray + cascade simulator for Solana perps**
Live demo: https://rahaman786mys.github.io/perplens/
Repo: https://github.com/rahaman786mys/perplens
Video: docs/demo.mp4 in the repo

One-liner: Live fragility ranking, stress testing and liquidation-wall simulation for Solana perp accounts.

Description:
Perps on Solana are growing fast, but risk is invisible: nobody knows which accounts are one candle from liquidation, or where the liquidation walls are. PerpLens discovers live traders from on-chain Jupiter Perps activity, enriches every open position with mark price, liquidation price and PnL, then gives you: a fragility board (distance to first liquidation), a per-account stress tester with real liquidation tripwires, and a cascade simulator that shows notional liquidated per 1% move — the "who dies at what price" map.

Why Solana: perp accounts are public state on one shared machine; a risk lens can discover and recompute every account at slot speed without a private indexer.

What's new (built during the hackathon): the on-chain trader discovery pipeline, the liquidation-threshold risk engine, the fragility ranking, the stress tester and the cascade simulator — all open source (MIT), one command to refresh the snapshot.

Links: GitHub repo / live demo / video (fill in on submit).
