import { useMemo, useState } from "react";
import type { AccountSnapshot, Position } from "../types";
import { fmtPct, fmtUsd, liqThreshold } from "../lib/risk";

type Row = { account: AccountSnapshot; position: Position; threshold: number };

export default function Cascade({ accounts }: { accounts: AccountSnapshot[] }) {
  const markets = useMemo(() => {
    const oi = new Map<string, number>();
    for (const a of accounts)
      for (const p of a.positions) oi.set(p.market, (oi.get(p.market) ?? 0) + Math.abs(p.notionalUsd));
    return [...oi.entries()].sort((a, b) => b[1] - a[1]).map(([m]) => m);
  }, [accounts]);
  const [market, setMarket] = useState(markets[0] ?? "SOL-PERP");

  const rows: Row[] = useMemo(() => {
    const out: Row[] = [];
    for (const account of accounts) {
      for (const position of account.positions) {
        if (position.market !== market) continue;
        const t = liqThreshold(position);
        if (t == null) continue;
        out.push({ account, position, threshold: t });
      }
    }
    return out;
  }, [accounts, market]);

  const MIN = -60;
  const MAX = 30;
  const buckets = useMemo(() => {
    const inc = new Array(MAX - MIN + 1).fill(0);
    for (const r of rows) {
      const b = Math.max(MIN, Math.min(MAX, Math.round(r.threshold * 100)));
      inc[b - MIN] += Math.abs(r.position.notionalUsd);
    }
    return inc;
  }, [rows]);

  const maxInc = Math.max(1, ...buckets);
  const total = rows.reduce((s, r) => s + Math.abs(r.position.notionalUsd), 0);
  const first = [...rows].sort((a, b) => Math.abs(a.threshold) - Math.abs(b.threshold)).slice(0, 10);
  const keeper = useMemo(() => {
    const all: Row[] = [];
    for (const account of accounts) {
      for (const position of account.positions) {
        const t = liqThreshold(position);
        if (t == null) continue;
        all.push({ account, position, threshold: t });
      }
    }
    return all.sort((a, b) => Math.abs(a.threshold) - Math.abs(b.threshold)).slice(0, 12);
  }, [accounts]);

  const cumulativeAt = (pct: number) => {
    let sum = 0;
    for (const r of rows) {
      const t = Math.round(r.threshold * 100);
      const isDown = r.position.baseUi >= 0;
      if (isDown && t >= MIN && t >= pct) sum += Math.abs(r.position.notionalUsd);
      if (!isDown && t <= MAX && t <= pct) sum += Math.abs(r.position.notionalUsd);
    }
    return sum;
  };

  const W = 1000;
  const H = 220;
  const x = (bucket: number) => ((bucket - MIN) / (MAX - MIN)) * W;

  return (
    <div className="panel cascade">
      <div className="panel-title">
        Cascade simulator <span className="hint">tracked positions that die as {market.replace("-PERP", "")} moves</span>
      </div>
      <div className="chips market-chips">
        {markets.map((m) => (
          <button key={m} className={`chip ${m === market ? "chip-active" : ""}`} onClick={() => setMarket(m)}>
            {m}
          </button>
        ))}
      </div>

      <div className="cascade-stats">
        <div>
          <span className="k">tracked notional</span> {fmtUsd(total)}
        </div>
        <div>
          <span className="k">first liquidation</span>{" "}
          {first.length ? fmtPct(first[0].threshold * 100) : "—"}
        </div>
        <div>
          <span className="k">liquidated at −20%</span> {fmtUsd(cumulativeAt(-20))}
        </div>
        <div>
          <span className="k">liquidated at −40%</span> {fmtUsd(cumulativeAt(-40))}
        </div>
      </div>

      <svg viewBox={`0 0 ${W} ${H + 26}`} className="cascade-chart" role="img">
        <line x1={0} x2={W} y1={H} y2={H} stroke="rgba(140,160,190,0.25)" />
        {[-60, -40, -20, 0, 20, 30].map((tick) => (
          <g key={tick}>
            <line x1={x(tick)} x2={x(tick)} y1={0} y2={H} stroke="rgba(140,160,190,0.10)" />
            <text
              x={Math.min(W - 26, Math.max(26, x(tick)))}
              y={H + 18}
              textAnchor="middle"
              className="axis"
            >
              {fmtPct(tick, 0)}
            </text>
          </g>
        ))}
        {buckets.map((v, i) => {
          const b = i + MIN;
          if (v <= 0) return null;
          const h = (v / maxInc) * (H - 8);
          const isDown = b < 0;
          return (
            <rect
              key={b}
              x={x(b) + 1}
              y={H - h}
              width={Math.max(2, W / (MAX - MIN) - 2)}
              height={h}
              fill={isDown ? "rgba(255,93,93,0.75)" : "rgba(61,220,151,0.6)"}
            />
          );
        })}
        <text x={4} y={12} className="axis" textAnchor="start">
          notional liquidated per 1% move →
        </text>
      </svg>

      <div className="panel-sub">Keeper radar <span className="hint">closest liquidations across all tracked markets</span></div>
      <table>
        <thead>
          <tr>
            <th>Market</th>
            <th>Account</th>
            <th>Side</th>
            <th>Notional</th>
            <th>Liq. price</th>
            <th>Death shock</th>
          </tr>
        </thead>
        <tbody>
          {keeper.map((r) => (
            <tr key={`k-${r.account.address}-${r.position.market}-${r.position.entryPrice}`}>
              <td className="mono">{r.position.market}</td>
              <td className="mono">{r.account.owner.slice(0, 4)}…{r.account.owner.slice(-4)}</td>
              <td>
                <span className={r.position.baseUi >= 0 ? "side long" : "side short"}>
                  {r.position.baseUi >= 0 ? "LONG" : "SHORT"}
                </span>
              </td>
              <td className="mono">{fmtUsd(Math.abs(r.position.notionalUsd))}</td>
              <td className="mono">{r.position.liqPrice?.toFixed(2)}</td>
              <td className="mono neg">{fmtPct(r.threshold * 100, 1)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="panel-sub">First to die in {market}</div>
      <table>
        <thead>
          <tr>
            <th>Account</th>
            <th>Side</th>
            <th>Size</th>
            <th>Mark</th>
            <th>Liq. price</th>
            <th>Death shock</th>
          </tr>
        </thead>
        <tbody>
          {first.map((r) => (
            <tr key={`${r.account.address}-${r.position.market}-${r.position.entryPrice}`}>
              <td className="mono">{r.account.owner.slice(0, 4)}…{r.account.owner.slice(-4)}</td>
              <td>
                <span className={r.position.baseUi >= 0 ? "side long" : "side short"}>
                  {r.position.baseUi >= 0 ? "LONG" : "SHORT"}
                </span>
              </td>
              <td className="mono">{fmtUsd(Math.abs(r.position.notionalUsd))}</td>
              <td className="mono dim">{r.position.oraclePrice.toFixed(2)}</td>
              <td className="mono">{r.position.liqPrice?.toFixed(2)}</td>
              <td className="mono neg">{fmtPct(r.threshold * 100, 1)}</td>
            </tr>
          ))}
          {first.length === 0 && (
            <tr>
              <td colSpan={6} className="dim">
                No liquidation prices tracked for {market}.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
