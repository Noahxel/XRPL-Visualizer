"use client";
import { useStore, blockTxMatchesFilter } from "@/stores/useStore";
import { TX_COLORS, DEFAULT_COLOR, TX_TYPE_INFO } from "@/lib/constants";
import type { StoredTx } from "@/lib/types";

function escapeHtml(s: string) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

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

function formatTxValue(key: string, val: unknown): string {
  if (val === undefined || val === null) return String(val);
  if (typeof val === "object" && val !== null) {
    const a = val as { currency?: string; value?: string };
    if (a.currency) return `${a.value} ${a.currency}`;
    return JSON.stringify(val, null, 1);
  }
  if (["Amount", "DeliverMax", "Fee", "SendMax"].includes(key) && typeof val === "string" && /^\d+$/.test(val)) {
    return `${(parseInt(val) / 1e6).toFixed(6)} XRP (${val} drops)`;
  }
  return String(val);
}

function TxItem({ tx }: { tx: StoredTx }) {
  const color = TX_COLORS[tx.type] || DEFAULT_COLOR;
  const hex = "#" + color.getHexString();
  const shortHash = tx.hash.substring(0, 12) + "...";
  const shortAccount = tx.account.substring(0, 10) + "...";

  const skipKeys = new Set(["TransactionType", "hash", "Hash"]);
  const detailRows = tx.raw
    ? Object.entries(tx.raw).filter(([k]) => !skipKeys.has(k))
    : [];

  return (
    <details className={`tx-item ${tx.ownTag ? "own-tx" : ""}`} style={{ borderColor: hex }}>
      <summary>
        <span className="tx-expand-arrow">▸</span>
        <span className="label">Type:</span>{" "}
        <span style={{ color: hex }}>{tx.type}</span>
        {tx.ownTag === "alice" && <span className="own-label alice-own">Alice</span>}
        {tx.ownTag === "bob" && <span className="own-label bob-own">Bob</span>}
        <div><span className="label">Hash:</span> {shortHash}</div>
        <div><span className="label">Account:</span> {shortAccount}</div>
      </summary>
      <div className="tx-detail">
        {detailRows.map(([k, v]) => (
          <div key={k} className="tx-detail-row">
            <span className="detail-key">{escapeHtml(k)}</span>
            <span className={`detail-val ${["Amount", "DeliverMax", "Fee", "SendMax", "TakerPays", "TakerGets"].includes(k) ? "amount-val" : ""}`}>
              {escapeHtml(formatTxValue(k, v))}
            </span>
          </div>
        ))}
      </div>
    </details>
  );
}

export default function BlockPanel() {
  const data = useStore((s) => s.blockPanelData);
  const setData = useStore((s) => s.setBlockPanelData);
  const filters = useStore((s) => s.filters);
  const setCityBlock = useStore((s) => s.setCityBlock);
  const setCityActive = useStore((s) => s.setCityActive);

  if (!data) return null;

  const allTxs = data.transactions;
  const hasActiveFilters = filters.txTypes.size < 31 || filters.currency !== "";
  const matched = allTxs.filter((tx) => blockTxMatchesFilter(filters, tx));
  const other = allTxs.filter((tx) => !blockTxMatchesFilter(filters, tx));
  const showFiltered = hasActiveFilters && other.length > 0;

  const handleEnterCity = () => {
    setData(null);
    setCityBlock(data);
    setCityActive(true);
  };

  return (
    <div className="block-panel visible">
      <div className="panel-header">
        <span>LEDGER #{data.ledger_index}</span>
        <button className="panel-close" onClick={() => setData(null)}>×</button>
      </div>
      <div className="block-content">
        <button className="ui-btn city-enter-btn" onClick={handleEnterCity}>
          🏙 ENTER CITY VIEW
        </button>

        <div className="field">
          <span className="label">Transactions:</span> {data.txn_count}
        </div>
        <div className="field">
          <span className="label">Dominant Type:</span> {data.dominantType}
        </div>

        {showFiltered ? (
          <>
            <TxSection txs={matched} label="Matching Filters" limit={15} />
            <TxSection txs={other} label="Other TXs" limit={10} />
          </>
        ) : (
          <TxSection txs={allTxs} label="Captured TXs" limit={20} />
        )}
      </div>
    </div>
  );
}

function TxSection({ txs, label, limit }: { txs: StoredTx[]; label: string; limit: number }) {
  if (txs.length === 0) return null;

  const typeSummary: Record<string, number> = {};
  for (const tx of txs) typeSummary[tx.type] = (typeSummary[tx.type] || 0) + 1;

  const shown = txs.slice(0, limit);

  return (
    <div className="tx-list">
      <div className="field">
        <span className="label">{label} ({txs.length}):</span>
      </div>

      {/* Type summary with info bubbles */}
      {Object.entries(typeSummary).map(([type, count]) => {
        const color = TX_COLORS[type] || DEFAULT_COLOR;
        const hex = "#" + color.getHexString();
        const info = TX_TYPE_INFO[type];
        return (
          <div key={type} className="field" style={{ color: hex }}>
            {type}: {count}
            {info && (
              <span className="tx-type-info-btn">
                ⓘ
                <span className="tx-type-tooltip">
                  <div className="tooltip-title">{type}</div>
                  <div className="tooltip-desc">{info.desc}</div>
                  <div className="tooltip-json-label">EXAMPLE JSON</div>
                  <pre>{info.example}</pre>
                </span>
              </span>
            )}
          </div>
        );
      })}

      {/* Individual TX items */}
      {shown.map((tx, i) => (
        <TxItem key={`${tx.hash}-${i}`} tx={tx} />
      ))}

      {txs.length > limit && (
        <div className="field">... and {txs.length - limit} more</div>
      )}
    </div>
  );
}
