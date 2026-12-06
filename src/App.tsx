import { useEffect, useMemo, useRef, useState } from "react";
import raw from "./data/snapshot.json";
import type { AccountSnapshot, Snapshot } from "./types";
import {
  ZERO_SHOCK,
  bufferPct,
  deathShock,
  distanceToLiq,
  equityUnderShock,
  fmtPct,
  fmtUsd,
  grossNotional,
  healthClass,
  healthUnderShock,
  liquidatedPositions,
  shockFor,
} from "./lib/risk";
import type { Shock } from "./lib/risk";
import { fetchLiveAccount } from "./lib/live";
import Cascade from "./components/Cascade";
import RiskCurve from "./components/RiskCurve";

const snapshot = raw as unknown as Snapshot;
const isSample = snapshot.source.toLowerCase().includes("sample");
const short = (a: string, n = 4) => `${a.slice(0, n)}…${a.slice(-n)}`;

function HealthPill({ health, liqs }: { health: number; liqs: number }) {
  const danger = liqs > 0;
  return (
    <span className={`pill ${danger ? "danger" : health > 0 ? "ok" : "danger"}`}>
      {danger ? `${liqs} LIQUIDATABLE` : "SAFE"}
    </span>
  );
}

function BufferBar({ account }: { account: AccountSnapshot }) {
  const b = bufferPct(account);
  const capped = Math.max(0, Math.min(100, b));
  const tone = account.healthMaintUsd <= 0 ? "dead" : b < 5 ? "hot" : b < 15 ? "warm" : "cool";
  return (
    <div className={`bar ${tone}`}>
      <div className="bar-fill" style={{ width: `${capped}%` }} />
      <span className="bar-label">{isFinite(b) ? `${b.toFixed(1)}%` : "—"}</span>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className={`stat ${tone || ""}`}>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
    </div>
  );
}

export default function App() {
  const accounts = useMemo(
    () => [...snapshot.accounts].sort((a, b) => bufferPct(a) - bufferPct(b)),
    []
  );
  const initialSelected = useMemo(() => {
    const bySize = [...snapshot.accounts].sort((a, b) => grossNotional(b) - grossNotional(a));
    return bySize[0]?.address ?? accounts[0]?.address ?? "";
  }, []);
  const [selected, setSelected] = useState(initialSelected);
  const [live, setLive] = useState<AccountSnapshot | null>(null);
  const [liveStatus, setLiveStatus] = useState<"idle" | "loading" | "error" | "empty">("idle");
  const [shock, setShock] = useState<Shock>(ZERO_SHOCK);
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"xray" | "cascade">("xray");
  const [crashing, setCrashing] = useState(false);
  const crashRef = useRef<number | null>(null);

  const account = live ?? accounts.find((a) => a.address === selected) ?? accounts[0];
  const projectedHealth = account ? healthUnderShock(account, shock) : 0;
  const projectedEquity = account ? equityUnderShock(account, shock) : 0;
  const liquidated = account ? liquidatedPositions(account, shock) : [];
  const death = account ? deathShock(account) : null;
  const totalNotional = snapshot.accounts.reduce((s, a) => s + grossNotional(a), 0);
  const totalEquity = snapshot.accounts.reduce((s, a) => s + a.equityUsd, 0);
  const fragileCount = snapshot.accounts.filter((a) => bufferPct(a) < 10).length;
  const showCollateral = !!account?.positions.some((p) => (p.collateralUsd ?? 0) > 0);

  const tiles = useMemo(() => {
    const map = new Map<string, { oi: number; count: number; nearest: number }>();
    for (const a of snapshot.accounts) {
      for (const p of a.positions) {
        const cls = p.market.replace(/-PERP$/, "");
        const key = ["SOL", "BTC", "ETH"].includes(cls) ? cls : "ALT";
        const cur = map.get(key) ?? { oi: 0, count: 0, nearest: Infinity };
        cur.oi += Math.abs(p.notionalUsd);
        cur.count += 1;
        const t = deathShock(a);
        if (t != null) cur.nearest = Math.min(cur.nearest, Math.abs(t) * 100);
        map.set(key, cur);
      }
    }
    return [...map.entries()].sort((a, b) => b[1].oi - a[1].oi).slice(0, 4);
  }, []);

  const addressMatch = useMemo(() => {
    if (!query.trim()) return null;
    const q = query.trim().toLowerCase();
    return (
      snapshot.accounts.find((a) => a.address.toLowerCase() === q || a.owner.toLowerCase() === q) ??
      null
    );
  }, [query]);

  const selectSnapshot = (addr: string) => {
    setLive(null);
    setLiveStatus("idle");
    setSelected(addr);
    const url = new URL(window.location.href);
    url.searchParams.delete("w");
    url.searchParams.set("a", addr);
    history.replaceState(null, "", url);
  };

  const analyze = async () => {
    const q = query.trim();
    if (!q) return;
    setLive(null);
    if (addressMatch) {
      selectSnapshot(addressMatch.address);
      return;
    }
    setLiveStatus("loading");
    try {
      const acc = await fetchLiveAccount(q);
      if (acc) {
        setLive(acc);
        setLiveStatus("idle");
        const url = new URL(window.location.href);
        url.searchParams.delete("a");
        url.searchParams.set("w", q);
        history.replaceState(null, "", url);
      } else {
        setLiveStatus("empty");
      }
    } catch {
      setLiveStatus("error");
    }
  };

  const startCrash = () => {
    if (crashing) {
      if (crashRef.current != null) cancelAnimationFrame(crashRef.current);
      crashRef.current = null;
      setCrashing(false);
      return;
    }
    setCrashing(true);
    const t0 = performance.now();
    const dur = 4500;
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / dur);
      const eased = 1 - Math.pow(1 - k, 3);
      const v = -0.45 * eased;
      setShock({ sol: v, btc: v, eth: v, alt: v });
      if (k < 1) crashRef.current = requestAnimationFrame(tick);
      else {
        crashRef.current = null;
        setCrashing(false);
      }
    };
    crashRef.current = requestAnimationFrame(tick);
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const a = params.get("a");
    if (a && snapshot.accounts.some((x) => x.address === a)) setSelected(a);
    const w = params.get("w");
    if (w) {
      setLiveStatus("loading");
      fetchLiveAccount(w)
        .then((acc) => {
          if (acc) {
            setLive(acc);
            setLiveStatus("idle");
          } else setLiveStatus("empty");
        })
        .catch(() => setLiveStatus("error"));
    }
    return () => {
      if (crashRef.current != null) cancelAnimationFrame(crashRef.current);
    };
  }, []);

  const copyLink = () => {
    const url = new URL(window.location.href);
    if (live) {
      url.searchParams.delete("a");
      url.searchParams.set("w", live.owner);
    } else if (account) {
      url.searchParams.delete("w");
      url.searchParams.set("a", account.address);
    }
    navigator.clipboard?.writeText(url.toString());
  };

  return (
    <div className="wrap">
      <header className="top">
        <div className="brand">
          <div className="logo">◈</div>
          <div>
            <div className="name">PerpLens</div>
            <div className="tag">Liquidation X-ray for Solana perps</div>
          </div>
        </div>
        <nav className="tabs">
          <button className={view === "xray" ? "tab active" : "tab"} onClick={() => setView("xray")}>
            X-ray
          </button>
          <button
            className={view === "cascade" ? "tab active" : "tab"}
            onClick={() => setView("cascade")}
          >
            Cascade simulator
          </button>
        </nav>
        <div className="meta">
          <div>
            <span className="k">source</span> {isSample ? "SAMPLE" : "Jupiter Perps · mainnet"}
          </div>
          <div>
            <span className="k">snapshot</span> {new Date(snapshot.generatedAt).toUTCString()}
          </div>
        </div>
      </header>

      {view === "xray" ? (
        <>
          <section className="hero">
            <div className="live-pill">
              <span className="dot" /> LIVE · Jupiter Perps
            </div>
            <h1>
              Who gets liquidated <span>first</span>?
            </h1>
            <p>
              PerpLens reads live perp accounts on Solana, ranks them by how little price pain they
              can absorb, and lets you stress-test any of them — before the market does.
            </p>
            <div className="scan">
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && analyze()}
                placeholder="Paste any Solana wallet — snapshot or live analysis…"
              />
              <button onClick={analyze} disabled={liveStatus === "loading"}>
                {liveStatus === "loading" ? "Loading…" : addressMatch ? "Analyze" : "Analyze live"}
              </button>
            </div>
            {liveStatus === "error" && <div className="scan-note neg">Live fetch failed — try again.</div>}
            {liveStatus === "empty" && (
              <div className="scan-note dim">No open Jupiter Perps positions for that wallet.</div>
            )}
            <div className="feed">
              <span>{snapshot.accounts.length} perp accounts</span>
              <span>{fmtUsd(totalNotional)} gross notional</span>
              <span>{fmtUsd(totalEquity)} equity</span>
              <span className="hot-text">{fragileCount} under 10% buffer</span>
            </div>
            <div className="market-tiles">
              {tiles.map(([key, t]) => (
                <div key={key} className={`mtile ${key.toLowerCase()}`}>
                  <div className="mtile-name">{key}</div>
                  <div className="mtile-oi">{fmtUsd(t.oi)}</div>
                  <div className="mtile-sub">
                    {t.count} positions · nearest {isFinite(t.nearest) ? `${t.nearest.toFixed(1)}%` : "—"}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {account && (
            <main className="grid">
              <aside className="panel board">
                <div className="panel-title">
                  Fragility board <span className="hint">shock to first liq</span>
                </div>
                <div className="rows">
                  {accounts.map((a) => {
                    const d = deathShock(a);
                    return (
                      <button
                        key={a.address}
                        className={`row ${!live && a.address === account.address ? "active" : ""}`}
                        onClick={() => selectSnapshot(a.address)}
                      >
                        <div className="row-top">
                          <span className="mono">{short(a.owner)}</span>
                          <span className={`delta ${a.healthMaintUsd <= 0 ? "neg" : ""}`}>
                            {d == null ? "—" : fmtPct(d * 100)}
                          </span>
                        </div>
                        <BufferBar account={a} />
                        <div className="row-sub">
                          <span>{fmtUsd(a.equityUsd)} equity</span>
                          <span>{a.leverage.toFixed(1)}x</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </aside>

              <section className="panel detail">
                <div className="panel-title">
                  {live ? (
                    <span className="live-badge">
                      <span className="dot" /> LIVE WALLET
                    </span>
                  ) : (
                    "Account"
                  )}
                  <span className="mono addr">{account.address}</span>
                  <button className="copy-btn" title="Copy share link" onClick={copyLink}>
                    ⧉
                  </button>
                  <HealthPill health={projectedHealth} liqs={liquidated.length} />
                </div>

                <div className="stats">
                  <Stat label="Equity" value={fmtUsd(projectedEquity)} />
                  <Stat
                    label="Loss room"
                    value={fmtUsd(Math.max(0, projectedHealth))}
                    tone={healthClass(projectedHealth)}
                  />
                  <Stat label="Leverage" value={`${account.leverage.toFixed(2)}x`} />
                  <Stat
                    label="Death shock"
                    value={death == null ? "—" : fmtPct(death * 100, 1)}
                    tone={death != null && death > -0.1 ? "danger" : ""}
                  />
                </div>

                <RiskCurve account={account} />

                <div className="stress">
                  <div className="stress-head">
                    <div className="panel-sub">Stress test</div>
                    <div className="presets">
                      <button className={`preset crash ${crashing ? "on" : ""}`} onClick={startCrash}>
                        {crashing ? "crashing…" : "▶ simulate crash"}
                      </button>
                      {[-0.5, -0.3, -0.2, -0.1, 0, 0.1].map((v) => (
                        <button
                          key={v}
                          className="preset"
                          onClick={() => setShock({ sol: v, btc: v, eth: v, alt: v })}
                        >
                          {v === 0 ? "reset" : fmtPct(v * 100, 0)}
                        </button>
                      ))}
                    </div>
                  </div>
                  {(["sol", "btc", "eth", "alt"] as const).map((k) => (
                    <label key={k} className="slider">
                      <span className="k">{k.toUpperCase()}</span>
                      <input
                        type="range"
                        min={-60}
                        max={30}
                        step={1}
                        value={Math.round(shock[k] * 100)}
                        onChange={(e) => setShock({ ...shock, [k]: Number(e.target.value) / 100 })}
                      />
                      <span className={`mono val ${shock[k] < 0 ? "neg" : "pos"}`}>
                        {fmtPct(shock[k] * 100, 0)}
                      </span>
                    </label>
                  ))}
                  <div className={`stress-out ${liquidated.length > 0 ? "dead" : ""}`}>
                    {liquidated.length > 0
                      ? `${liquidated.length} position${liquidated.length > 1 ? "s" : ""} past liquidation under this scenario`
                      : `Survives — ${fmtUsd(Math.max(0, projectedHealth))} of loss room left`}
                  </div>
                </div>

                <div className="positions">
                  <div className="panel-sub">Positions</div>
                  <table>
                    <thead>
                      <tr>
                        <th>Market</th>
                        <th>Side</th>
                        <th>Size</th>
                        {showCollateral && <th>Collateral</th>}
                        <th>Notional</th>
                        <th>Entry → Oracle</th>
                        <th>uPnL</th>
                        <th>Liq. price</th>
                        <th>Liq. distance</th>
                      </tr>
                    </thead>
                    <tbody>
                      {account.positions.map((p, idx) => {
                        const d = distanceToLiq(p);
                        const s = shockFor(p.market, shock);
                        const scenarioPnl = p.notionalUsd * s;
                        return (
                          <tr key={`${p.market}-${idx}`}>
                            <td className="mono">{p.market}</td>
                            <td>
                              <span className={p.baseUi >= 0 ? "side long" : "side short"}>
                                {p.baseUi >= 0 ? "LONG" : "SHORT"}
                              </span>
                            </td>
                            <td className="mono">{Math.abs(p.baseUi).toFixed(3)}</td>
                            {showCollateral && (
                              <td className="mono">{fmtUsd(p.collateralUsd ?? 0)}</td>
                            )}
                            <td className="mono">{fmtUsd(Math.abs(p.notionalUsd))}</td>
                            <td className="mono dim">
                              {p.entryPrice.toFixed(2)} → {p.oraclePrice.toFixed(2)}
                            </td>
                            <td className={`mono ${p.pnlUsd >= 0 ? "pos" : "neg"}`}>
                              {fmtUsd(p.pnlUsd)}
                              {s !== 0 && (
                                <span className="scenario">
                                  {" "}
                                  {scenarioPnl >= 0 ? "+" : ""}
                                  {fmtUsd(scenarioPnl)}
                                </span>
                              )}
                            </td>
                            <td className="mono">{p.liqPrice?.toFixed(2) ?? "—"}</td>
                            <td>
                              {d == null ? (
                                <span className="dim">—</span>
                              ) : (
                                <div className="liqbar">
                                  <div
                                    className={`liqbar-fill ${Math.abs(d) < 5 ? "hot" : Math.abs(d) < 15 ? "warm" : "cool"}`}
                                    style={{ width: `${Math.max(2, Math.min(100, Math.abs(d) * 2))}%` }}
                                  />
                                  <span>{fmtPct(d, 1)}</span>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {account.spot.length > 0 && (
                  <div className="spot">
                    <div className="panel-sub">Collateral</div>
                    <div className="chips">
                      {account.spot.map((s) => (
                        <span key={s.symbol} className="chip">
                          {s.symbol} <b>{fmtUsd(s.netUsd)}</b>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            </main>
          )}
        </>
      ) : (
        <Cascade accounts={snapshot.accounts} />
      )}

      <footer>
        <div>
          Methodology: Jupiter Perps positions from the public perps API (mark price, liquidation
          price, PnL after fees); trader discovery from recent on-chain program activity. Stress PnL
          is first-order linear in notional; liquidation checks use the venue-reported liquidation
          prices. Not financial advice — a risk lens, not a margin engine.
        </div>
        <div className="mono">PerpLens · open source · built for the Solana perps hackathon</div>
      </footer>
    </div>
  );
}
