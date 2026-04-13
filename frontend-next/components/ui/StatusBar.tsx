"use client";
import { useStore } from "@/stores/useStore";
import { NETWORKS } from "@/lib/xrpl-client";

export default function StatusBar() {
  const connected = useStore((s) => s.connected);
  const ledgerIndex = useStore((s) => s.ledgerIndex);
  const txCount = useStore((s) => s.txCount);
  const network = useStore((s) => s.network);
  const paused = useStore((s) => s.paused);
  const setPaused = useStore((s) => s.setPaused);
  const cameraLocked = useStore((s) => s.cameraLocked);
  const setCameraLocked = useStore((s) => s.setCameraLocked);
  const setFilterPanelOpen = useStore((s) => s.setFilterPanelOpen);
  const setHistoryOpen = useStore((s) => s.setHistoryOpen);
  const setInteractOpen = useStore((s) => s.setInteractOpen);
  const filters = useStore((s) => s.filters);
  const totalTxTypes = useStore((s) => s.totalTxTypes);
  const landingVisible = useStore((s) => s.landingVisible);

  if (landingVisible) return null;

  const netLabel = NETWORKS[network]?.label || "Mainnet";
  const offCount = totalTxTypes - filters.txTypes.size;

  return (
    <div className="status-bar">
      {/* Top left info */}
      <div className="status-top-left">
        <div className="app-title">XRPL VISUALIZER</div>
        <div className="status-row">
          <span className={`led ${connected ? "connected" : "disconnected"}`}>
            {connected ? "CONNECTED" : "DISCONNECTED"}
          </span>
          <span className="net-label">{netLabel.toUpperCase()}</span>
        </div>
        <div className="status-row">
          <span className="ledger-idx">LEDGER #{ledgerIndex || "--"}</span>
          <span className="tx-count">{txCount}</span>
        </div>

        {/* Filter tags */}
        <div className="filter-tags">
          <span className="filter-tag tag-net">{netLabel}</span>
          {filters.currency && (
            <span className="filter-tag tag-currency">{filters.currency}</span>
          )}
          {offCount > 0 && offCount < totalTxTypes && (
            <span className="filter-tag">
              {filters.txTypes.size}/{totalTxTypes} types
            </span>
          )}
          {filters.txTypes.size === 0 && (
            <span className="filter-tag tag-off">ALL TYPES OFF</span>
          )}
        </div>
      </div>

      {/* Control buttons */}
      <div className="status-buttons">
        <button className="ui-btn" onClick={() => setFilterPanelOpen(true)} title="Filters">
          🔍
        </button>
        <button className="ui-btn" onClick={() => setHistoryOpen(true)} title="History">
          📜
        </button>
        <button className="ui-btn" onClick={() => setInteractOpen(true)} title="Interact">
          ⚡
        </button>
        <button
          className={`ui-btn ${paused ? "paused" : ""}`}
          onClick={() => setPaused(!paused)}
          title={paused ? "Resume" : "Pause"}
        >
          {paused ? "▶" : "⏸"}
        </button>
        {!cameraLocked && (
          <button
            className="ui-btn lock-btn"
            onClick={() => setCameraLocked(true)}
            title="Lock Camera"
          >
            🔒
          </button>
        )}
      </div>
    </div>
  );
}
