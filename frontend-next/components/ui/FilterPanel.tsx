"use client";
import { useStore, ALL_TX_TYPES } from "@/stores/useStore";
import { TX_COLORS, DEFAULT_COLOR } from "@/lib/constants";
import { NETWORKS } from "@/lib/xrpl-client";
import type { NetworkKey } from "@/lib/types";

export default function FilterPanel() {
  const open = useStore((s) => s.filterPanelOpen);
  const setOpen = useStore((s) => s.setFilterPanelOpen);
  const filters = useStore((s) => s.filters);
  const toggleTxType = useStore((s) => s.toggleTxType);
  const toggleAllTxTypes = useStore((s) => s.toggleAllTxTypes);
  const setCurrency = useStore((s) => s.setCurrency);
  const network = useStore((s) => s.network);
  const setNetwork = useStore((s) => s.setNetwork);
  const xrplClient = useStore((s) => s.xrplClient);

  if (!open) return null;

  const allChecked = filters.txTypes.size === ALL_TX_TYPES.length;

  const handleNetworkChange = async (net: NetworkKey) => {
    setNetwork(net);
    await xrplClient.switchNetwork(net);
  };

  return (
    <div className="filter-panel visible">
      <div className="panel-header">
        <span>FILTERS</span>
        <button className="panel-close" onClick={() => setOpen(false)}>×</button>
      </div>

      {/* Network */}
      <div className="filter-section">
        <div className="filter-label">NETWORK</div>
        {(Object.keys(NETWORKS) as NetworkKey[]).map((key) => (
          <label key={key} className="radio-label">
            <input
              type="radio"
              name="network"
              value={key}
              checked={network === key}
              onChange={() => handleNetworkChange(key)}
            />
            {NETWORKS[key].label}
          </label>
        ))}
      </div>

      {/* Currency */}
      <div className="filter-section">
        <div className="filter-label">CURRENCY</div>
        <input
          className="filter-input"
          type="text"
          placeholder="e.g. USD, XRP"
          value={filters.currency}
          onChange={(e) => setCurrency(e.target.value)}
        />
      </div>

      {/* TX Types */}
      <div className="filter-section">
        <div className="filter-label">
          TX TYPES{" "}
          <button className="toggle-all" onClick={toggleAllTxTypes}>
            [{allChecked ? "none" : "all"}]
          </button>
        </div>
        <div className="tx-type-list">
          {ALL_TX_TYPES.map((type) => {
            const color = TX_COLORS[type] || DEFAULT_COLOR;
            const hex = "#" + color.getHexString();
            return (
              <label key={type} className="tx-type-label" style={{ color: hex }}>
                <input
                  type="checkbox"
                  className="tx-type-cb"
                  checked={filters.txTypes.has(type)}
                  onChange={() => toggleTxType(type)}
                />
                {type}
              </label>
            );
          })}
        </div>
      </div>
    </div>
  );
}
