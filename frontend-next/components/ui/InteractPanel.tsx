"use client";
import { useState, useEffect, useCallback } from "react";
import { useStore } from "@/stores/useStore";
import type { TxEntry } from "@/lib/xrpl-interact";

function ProfileCard({ suffix, label, color }: { suffix: "a" | "b"; label: string; color: string }) {
  const interact = useStore((s) => s.interact);
  const profile = suffix === "a" ? interact.profileA : interact.profileB;

  const [status, setStatus] = useState("Waiting...");
  const [address, setAddress] = useState("");
  const [balance, setBalance] = useState("0");
  const [txLog, setTxLog] = useState<TxEntry[]>([]);
  const [dest, setDest] = useState("");
  const [amount, setAmount] = useState("10");

  useEffect(() => {
    const onStatus = (msg: string) => setStatus(msg);
    const onWallet = ({ address: addr, balance: bal }: { address: string; balance: string }) => {
      setAddress(addr);
      setBalance(bal);
      const other = interact.otherProfile(profile);
      setDest(other.address);
    };
    const onBalance = (bal: string) => setBalance(bal);
    const onTxUpdate = (entry: TxEntry) => {
      setTxLog((prev) => {
        const filtered = prev.filter((e) => e.time !== entry.time);
        return [entry, ...filtered];
      });
    };

    profile.on("status", onStatus);
    profile.on("wallet-ready", onWallet);
    profile.on("balance", onBalance);
    profile.on("tx-update", onTxUpdate);
  }, [profile]);

  const handleSend = async () => {
    if (!dest.trim() || !amount.trim()) return;
    try { await interact.sendPayment(profile, dest.trim(), amount.trim()); } catch { /* handled by event */ }
  };

  const handleReset = () => {
    const other = interact.otherProfile(profile);
    setDest(other.address);
    setAmount("10");
  };

  return (
    <div className={`profile-card profile-${suffix}`}>
      <div className="profile-header" style={{ color }}>
        <span className={`status-dot ${status.includes("Ready") || status.includes("Validated") ? "ready" : ""}`} />
        <span className="profile-label">{label}</span>
        <span className="profile-status">{status}</span>
      </div>

      {address && (
        <div className="profile-info">
          <div className="field"><span className="label">Address:</span> <span className="mono">{address}</span></div>
          <div className="field"><span className="label">Balance:</span> {balance} XRP</div>
        </div>
      )}

      {address && (
        <div className="profile-actions">
          <input
            className="interact-input"
            placeholder="Destination"
            value={dest}
            onChange={(e) => setDest(e.target.value)}
          />
          <input
            className="interact-input"
            placeholder="Amount (XRP)"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <div className="interact-btns">
            <button className="ui-btn" onClick={handleSend}>Send Payment</button>
            <button className="ui-btn secondary" onClick={handleReset}>Reset</button>
          </div>
        </div>
      )}

      {/* TX log */}
      <div className="tx-log">
        {txLog.length === 0 && (
          <div className="tx-log-empty">No transactions yet</div>
        )}
        {txLog.map((entry, i) => (
          <div
            key={`${entry.time}-${i}`}
            className={`interact-tx-entry ${
              entry.status === "validated" ? "validated" :
              entry.status.startsWith("failed") || entry.status.startsWith("error") ? "failed" : ""
            }`}
          >
            <span className="tx-entry-type">{entry.type}</span>
            <span className="tx-entry-status">{entry.status}</span>
            <div className="tx-entry-label">{entry.label}</div>
            {entry.hash && (
              <div className="tx-entry-hash" title={entry.hash}>
                {entry.hash.slice(0, 12)}...
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function InteractPanel() {
  const open = useStore((s) => s.interactOpen);
  const setOpen = useStore((s) => s.setInteractOpen);
  const interact = useStore((s) => s.interact);
  const interactConnected = useStore((s) => s.interactConnected);
  const setInteractConnected = useStore((s) => s.setInteractConnected);

  const [connecting, setConnecting] = useState(false);

  const handleConnect = async () => {
    setConnecting(true);
    try {
      await interact.init();
      setInteractConnected(true);
    } catch {
      setConnecting(false);
    }
  };

  if (!open) return null;

  return (
    <div className="interact-panel visible">
      <div className="panel-header">
        <span>⚡ INTERACT (TESTNET)</span>
        <button className="panel-close" onClick={() => setOpen(false)}>×</button>
      </div>

      {!interactConnected ? (
        <div className="interact-pre-connect">
          <p>Connect to the XRPL Testnet to send real transactions with two funded wallets (Alice &amp; Bob).</p>
          <button
            className="ui-btn connect-btn"
            onClick={handleConnect}
            disabled={connecting}
          >
            {connecting ? "Connecting..." : "⚡ Connect to Testnet"}
          </button>
        </div>
      ) : (
        <div className="interact-connected">
          <ProfileCard suffix="a" label="Alice" color="#00ccff" />
          <ProfileCard suffix="b" label="Bob" color="#ff00ff" />
        </div>
      )}
    </div>
  );
}
