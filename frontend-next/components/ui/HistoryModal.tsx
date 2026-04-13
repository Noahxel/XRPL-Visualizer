"use client";
import { useState, useRef, useCallback, useEffect } from "react";
import { useStore } from "@/stores/useStore";
import { TX_COLORS, DEFAULT_COLOR, RIPPLE_EPOCH } from "@/lib/constants";

function rippleTimeToStr(t: number) {
  const d = new Date((t + RIPPLE_EPOCH) * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

interface LedgerEntry {
  ledger_index: number;
  close_time?: number;
  transactions?: unknown[];
}

export default function HistoryModal() {
  const open = useStore((s) => s.historyOpen);
  const setOpen = useStore((s) => s.setHistoryOpen);
  const xrplClient = useStore((s) => s.xrplClient);
  const ledgerIndex = useStore((s) => s.ledgerIndex);

  const [ledgers, setLedgers] = useState<LedgerEntry[]>([]);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);
  const [searchVal, setSearchVal] = useState("");
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null);

  const listRef = useRef<HTMLDivElement>(null);
  const highestRef = useRef<number | null>(null);
  const lowestRef = useRef<number | null>(null);
  const fetchingUpRef = useRef(false);
  const fetchingDownRef = useRef(false);

  const fetchRange = useCallback(async (center: number, count: number, mode: "replace" | "top" | "bottom") => {
    setLoading(true);
    setStatus("Fetching...");
    try {
      const results = await xrplClient.getLedgerRange(center, count);
      if (results.length === 0) {
        setStatus("No ledgers found");
        setLoading(false);
        return;
      }
      const sorted = results.sort((a: any, b: any) => b.ledger_index - a.ledger_index);
      if (sorted.length === 0) {
        setLoading(false);
        return;
      }

      setLedgers((prev) => {
        if (mode === "replace") {
          highestRef.current = sorted[0]!.ledger_index;
          lowestRef.current = sorted[sorted.length - 1]!.ledger_index;
          return sorted as LedgerEntry[];
        }

        const existing = new Set(prev.map((l) => l.ledger_index));
        const newOnes = (sorted as LedgerEntry[]).filter((l) => !existing.has(l.ledger_index));

        for (const l of newOnes) {
          if (!highestRef.current || l.ledger_index > highestRef.current) highestRef.current = l.ledger_index;
          if (!lowestRef.current || l.ledger_index < lowestRef.current) lowestRef.current = l.ledger_index;
        }

        if (mode === "top") return [...newOnes, ...prev];
        return [...prev, ...newOnes];
      });

      setStatus("");
    } catch {
      setStatus("Error fetching ledgers");
    }
    setLoading(false);
  }, [xrplClient]);

  // Load initial data when opened
  useEffect(() => {
    if (open && ledgers.length === 0 && ledgerIndex > 0) {
      fetchRange(ledgerIndex, 15, "replace");
    }
  }, [open, ledgerIndex]);

  // Infinite scroll
  const handleScroll = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    const { scrollTop, scrollHeight, clientHeight } = el;

    if (scrollHeight - scrollTop - clientHeight < 100 && !fetchingDownRef.current && lowestRef.current) {
      fetchingDownRef.current = true;
      fetchRange(lowestRef.current - 5, 10, "bottom").then(() => { fetchingDownRef.current = false; });
    }

    if (scrollTop < 100 && !fetchingUpRef.current && highestRef.current) {
      fetchingUpRef.current = true;
      fetchRange(highestRef.current + 5, 10, "top").then(() => { fetchingUpRef.current = false; });
    }
  }, [fetchRange]);

  const handleSearch = async () => {
    if (!searchVal.trim()) return;
    const val = searchVal.trim();

    if (/^\d+$/.test(val)) {
      const idx = parseInt(val, 10);
      if (idx > 0) await fetchRange(idx, 15, "replace");
      return;
    }

    let dateStr = val;
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) dateStr += "T00:00:00";
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) {
      setStatus("Invalid format — use YYYY-MM-DD or YYYY-MM-DD HH:MM");
      return;
    }
    if (date > new Date()) {
      setStatus("Cannot search the future");
      return;
    }

    setStatus("Searching for ledger at that date...");
    try {
      const idx = await xrplClient.ledgerIndexForDate(date);
      await fetchRange(idx, 15, "replace");
    } catch {
      setStatus("Failed to find ledger for that date");
    }
  };

  if (!open) return null;

  return (
    <div className="history-backdrop active" onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
      <div className="history-modal active">
        <div className="panel-header">
          <span>LEDGER HISTORY</span>
          <button className="panel-close" onClick={() => setOpen(false)}>×</button>
        </div>

        {/* Search */}
        <div className="history-search">
          <input
            className="history-input"
            placeholder="Ledger # or date (YYYY-MM-DD)"
            value={searchVal}
            onChange={(e) => setSearchVal(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") handleSearch(); }}
          />
          <button className="ui-btn" onClick={handleSearch}>GO</button>
        </div>
        {status && <div className="history-status">{status}</div>}
        {loading && <div className="history-loading active">Loading...</div>}

        {/* Ledger list */}
        <div className="history-list" ref={listRef} onScroll={handleScroll}>
          {ledgers.map((ledger) => {
            const txs = (ledger.transactions || []) as any[];
            const dateStr = ledger.close_time ? rippleTimeToStr(ledger.close_time) : "Unknown";
            const isExpanded = expandedIdx === ledger.ledger_index;

            return (
              <div
                key={ledger.ledger_index}
                className={`history-ledger ${isExpanded ? "expanded" : ""}`}
                onClick={() => setExpandedIdx(isExpanded ? null : ledger.ledger_index)}
              >
                <div className="ledger-head">
                  <span className="ledger-idx">LEDGER #{ledger.ledger_index}</span>
                  <span className="ledger-date">{dateStr}</span>
                </div>
                <div className="ledger-txcount">
                  {txs.length} transaction{txs.length !== 1 ? "s" : ""}
                </div>
                {isExpanded && (
                  <div className="tx-details">
                    {txs.length === 0 ? (
                      <div style={{ color: "#6699aa", fontSize: 10 }}>No transactions</div>
                    ) : (
                      txs.slice(0, 50).map((raw: any, i: number) => {
                        const inner = typeof raw === "object" ? (raw.tx_json || raw.tx || raw) : {};
                        const txType = inner.TransactionType || "Unknown";
                        const color = TX_COLORS[txType] || DEFAULT_COLOR;
                        const hex = "#" + color.getHexString();
                        const hash = (raw.hash || inner.hash || "--").substring(0, 16) + "...";
                        const account = (inner.Account || "--").substring(0, 14) + "...";
                        const amt = inner.Amount || inner.DeliverMax || "";
                        let amtStr = "";
                        if (typeof amt === "string" && amt !== "--" && amt) {
                          amtStr = (parseInt(amt, 10) / 1_000_000).toFixed(2) + " XRP";
                        } else if (amt && amt.value) {
                          amtStr = amt.value + " " + amt.currency;
                        }
                        return (
                          <div key={i} className="tx-row">
                            <span className="tx-type" style={{ color: hex }}>{txType}</span>
                            <span className="tx-hash">{hash}</span>
                            <span className="tx-acct">{account}</span>
                            {amtStr && <span style={{ color: "#aaddcc" }}>{amtStr}</span>}
                          </div>
                        );
                      })
                    )}
                    {txs.length > 50 && (
                      <div style={{ color: "#6699aa", padding: 4, fontSize: 10 }}>
                        ... and {txs.length - 50} more
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
