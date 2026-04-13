"use client";
import { useStore } from "@/stores/useStore";
import { TX_COLORS, DEFAULT_COLOR } from "@/lib/constants";

function formatAmount(amount: unknown): string {
  if (!amount) return "--";
  if (typeof amount === "string") {
    const xrp = (parseInt(amount, 10) / 1_000_000).toFixed(6);
    return `${xrp} XRP`;
  }
  if (typeof amount === "object" && amount !== null) {
    const a = amount as { value?: string; currency?: string };
    if (a.value && a.currency) return `${a.value} ${a.currency}`;
  }
  return JSON.stringify(amount);
}

export default function TxTooltip() {
  const tooltipTx = useStore((s) => s.tooltipTx);
  const tooltipPos = useStore((s) => s.tooltipPos);

  if (!tooltipTx || !tooltipPos) return null;

  const inner = tooltipTx.tx_json || tooltipTx.transaction || tooltipTx;
  const txType = inner.TransactionType || "Unknown";
  const color = TX_COLORS[txType] || DEFAULT_COLOR;
  const hex = "#" + color.getHexString();
  const hash = (tooltipTx.hash || inner.hash || inner.Hash || "--");
  const account = inner.Account || "--";
  const dest = inner.Destination || "--";
  const amount = inner.Amount || inner.DeliverMax || "--";
  const fee = inner.Fee || "--";
  const feeXRP = fee !== "--" ? (parseInt(fee, 10) / 1_000_000).toFixed(6) + " XRP" : "--";

  const panelW = 280;
  const clampedX = Math.max(panelW / 2 + 4, Math.min(tooltipPos.x, window.innerWidth - panelW / 2 - 4));
  const clampedY = Math.max(60, tooltipPos.y - 16);

  return (
    <div
      className="tx-panel visible"
      style={{ left: clampedX, top: clampedY }}
    >
      <div className="tx-title" style={{ color: hex }}>{txType}</div>
      <div className="tx-content">
        <div className="field"><span className="label">Hash:</span> {hash.substring(0, 16)}...</div>
        <div className="field"><span className="label">Account:</span> {account.substring(0, 16)}...</div>
        {dest !== "--" && (
          <div className="field"><span className="label">Dest:</span> {dest.substring(0, 16)}...</div>
        )}
        <div className="field"><span className="label">Amount:</span> {formatAmount(amount)}</div>
        <div className="field"><span className="label">Fee:</span> {feeXRP}</div>
      </div>
    </div>
  );
}
