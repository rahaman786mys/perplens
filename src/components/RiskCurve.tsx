import type { AccountSnapshot } from "../types";
import { healthUnderShock } from "../lib/risk";

/** Loss room across a uniform market move from +20% to −60%. */
export default function RiskCurve({ account }: { account: AccountSnapshot }) {
  const W = 560;
  const H = 150;
  const from = 0.2;
  const to = -0.6;
  const steps = 80;
  const pts: { x: number; y: number; shock: number; room: number }[] = [];
  let maxAbs = 1;
  for (let i = 0; i <= steps; i++) {
    const shock = from + ((to - from) * i) / steps;
    const room = healthUnderShock(account, {
      sol: shock,
      btc: shock,
      eth: shock,
      alt: shock,
    });
    maxAbs = Math.max(maxAbs, Math.abs(room));
    pts.push({ x: 0, y: 0, shock, room });
  }
  const xMap = (shock: number) => ((from - shock) / (from - to)) * W;
  const yMap = (room: number) => H / 2 - (room / maxAbs) * (H / 2 - 12);
  for (const p of pts) {
    p.x = xMap(p.shock);
    p.y = yMap(p.room);
  }
  const line = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const zeroY = yMap(0);
  const death = pts.find((p) => p.room <= 0);
  const deathX = death ? death.x : null;

  return (
    <div className="riskcurve">
      <div className="riskcurve-head">
        <span className="panel-sub">Risk profile</span>
        <span className="hint">loss room vs uniform market move</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" className="riskcurve-svg">
        <defs>
          <linearGradient id="rcFill" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="rgba(61,220,151,0.18)" />
            <stop offset="100%" stopColor="rgba(255,93,93,0.10)" />
          </linearGradient>
        </defs>
        {/* death zone shading */}
        {deathX != null && (
          <rect x={deathX} y={0} width={W - deathX} height={H} fill="rgba(255,93,93,0.09)" />
        )}
        <rect x={0} y={0} width={W} height={H} fill="none" />
        <path d={`${line} L${W},${H / 2} L0,${H / 2} Z`} fill="url(#rcFill)" opacity={0.5} />
        <line x1={0} x2={W} y1={zeroY} y2={zeroY} stroke="rgba(255,93,93,0.5)" strokeDasharray="4 4" />
        <path d={line} fill="none" stroke="#3ddc97" strokeWidth={2.2} />
        {/* zero marker */}
        <line
          x1={xMap(0)}
          x2={xMap(0)}
          y1={8}
          y2={H - 8}
          stroke="rgba(140,160,190,0.35)"
          strokeDasharray="2 4"
        />
        {deathX != null && (
          <g>
            <circle cx={deathX} cy={zeroY} r={4} fill="#ff5d5d" />
            <text x={Math.min(W - 60, deathX + 8)} y={zeroY - 8} className="axis" fill="#ff8a8a">
              liquidation
            </text>
          </g>
        )}
        {[-60, -40, -20, 0, 20].map((tick) => (
          <text
            key={tick}
            x={Math.min(W - 26, Math.max(26, xMap(tick / 100)))}
            y={H - 2}
            textAnchor="middle"
            className="axis"
          >
            {tick > 0 ? `+${tick}%` : `${tick}%`}
          </text>
        ))}
        <text x={4} y={12} className="axis">
          loss room →
        </text>
      </svg>
    </div>
  );
}
