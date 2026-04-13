/* eslint-disable @typescript-eslint/no-explicit-any */
import { Client } from "xrpl";
import type { NetworkKey, NetworkConfig, StoredTx } from "./types";

export const NETWORKS: Record<NetworkKey, NetworkConfig> = {
  mainnet: { url: "wss://xrplcluster.com", label: "Mainnet" },
  testnet: { url: "wss://s.altnet.rippletest.net:51233", label: "Testnet" },
  devnet:  { url: "wss://s.devnet.rippletest.net:51233", label: "Devnet" },
};

type EventName = "connected" | "disconnected" | "ledger" | "transaction";

/**
 * Read-only XRPL client. Subscribes to ledger + transaction streams.
 *
 * Fixes from audit:
 * - Listeners are registered once (not in connect), preventing exponential duplication
 * - switchNetwork() properly disconnects old client before creating new one
 * - Unsubscribes before disconnect
 */
export class XRPLClient {
  private client: Client;
  private listeners: Record<string, Array<(data: any) => void>> = {};
  private _listenersBound = false;
  private _reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(url = "wss://xrplcluster.com") {
    this.client = new Client(url);
  }

  on(event: EventName, callback: (data: any) => void) {
    if (!this.listeners[event]) this.listeners[event] = [];
    this.listeners[event].push(callback);
  }

  off(event: EventName, callback: (data: any) => void) {
    const list = this.listeners[event];
    if (list) this.listeners[event] = list.filter((cb) => cb !== callback);
  }

  private emit(event: string, data?: any) {
    (this.listeners[event] || []).forEach((cb) => cb(data));
  }

  /** Bind client event listeners exactly once */
  private _bindListeners() {
    if (this._listenersBound) return;
    this._listenersBound = true;

    this.client.on("ledgerClosed", (ledger: any) => {
      this.emit("ledger", ledger);
    });

    this.client.on("transaction", (tx: any) => {
      this.emit("transaction", tx);
    });

    this.client.on("disconnected", () => {
      this.emit("disconnected");
      if (this._reconnectTimer) clearTimeout(this._reconnectTimer);
      this._reconnectTimer = setTimeout(() => this.connect(), 3000);
    });
  }

  async connect() {
    try {
      if (!this.client.isConnected()) {
        await this.client.connect();
      }

      this._bindListeners();

      await this.client.request({
        command: "subscribe",
        streams: ["ledger", "transactions"],
      });

      this.emit("connected");

      const serverInfo = await this.client.request({ command: "server_info" });
      const ledgerIndex = serverInfo.result.info.validated_ledger?.seq;
      if (ledgerIndex) {
        this.emit("ledger", { ledger_index: ledgerIndex });
      }
    } catch (err: any) {
      console.error("XRPL connection failed:", err.message);
      this.emit("disconnected");
      if (this._reconnectTimer) clearTimeout(this._reconnectTimer);
      this._reconnectTimer = setTimeout(() => this.connect(), 5000);
    }
  }

  /** Switch to a different network, properly cleaning up the old connection */
  async switchNetwork(networkKey: NetworkKey) {
    const config = NETWORKS[networkKey];
    if (!config) return;

    // Clean up old client
    if (this._reconnectTimer) {
      clearTimeout(this._reconnectTimer);
      this._reconnectTimer = null;
    }

    try {
      if (this.client.isConnected()) {
        await this.client.request({ command: "unsubscribe", streams: ["ledger", "transactions"] }).catch(() => {});
        await this.client.disconnect();
      }
    } catch { /* ignore disconnect errors */ }

    // Create fresh client
    this._listenersBound = false;
    this.client = new Client(config.url);
    await this.connect();
  }

  async getLedger(ledgerIndex: number) {
    const response = await this.client.request({
      command: "ledger",
      ledger_index: ledgerIndex,
      transactions: true,
      expand: true,
    });
    return response.result.ledger;
  }

  async getLedgerRange(centerIndex: number, count = 5) {
    const start = Math.max(1, centerIndex - Math.floor(count / 2));
    const results = await Promise.all(
      Array.from({ length: count }, (_, i) =>
        this.getLedger(start + i).catch(() => null)
      )
    );
    return results.filter(Boolean);
  }

  async ledgerIndexForDate(targetDate: Date): Promise<number> {
    const targetRippleTime = Math.floor(targetDate.getTime() / 1000) - 946684800;
    const serverInfo = await this.client.request({ command: "server_info" });
    let high = serverInfo.result.info.validated_ledger?.seq || 90_000_000;
    let low = 32_570;
    for (let i = 0; i < 25; i++) {
      const mid = Math.floor((low + high) / 2);
      const ledger = await this.getLedger(mid).catch(() => null);
      if (!ledger) break;
      if ((ledger as any).close_time < targetRippleTime) low = mid + 1;
      else high = mid;
    }
    return Math.floor((low + high) / 2);
  }

  async disconnect() {
    if (this._reconnectTimer) {
      clearTimeout(this._reconnectTimer);
      this._reconnectTimer = null;
    }
    try {
      if (this.client.isConnected()) {
        await this.client.request({ command: "unsubscribe", streams: ["ledger", "transactions"] }).catch(() => {});
        await this.client.disconnect();
      }
    } catch { /* ignore */ }
  }
}

/**
 * Parse a raw ledger response into our BlockData format.
 *
 * Fix from audit: now includes `raw` field and consistent defaults for all fields.
 */
export function ledgerToBlockData(ledger: any): import("./types").BlockData {
  const txs: StoredTx[] = (ledger.transactions || []).map((raw: any) => {
    const inner = typeof raw === "object" ? (raw.tx_json || raw.tx || raw) : {};
    return {
      type:        inner.TransactionType || "Unknown",
      hash:        raw.hash || inner.hash || inner.Hash || "--",
      account:     inner.Account || "--",
      destination: inner.Destination || "--",
      amount:      inner.Amount || inner.DeliverMax || "--",
      fee:         inner.Fee || "--",
      ownTag:      null,
      raw:         inner,
    };
  });

  const typeCounts: Record<string, number> = {};
  for (const tx of txs) typeCounts[tx.type] = (typeCounts[tx.type] || 0) + 1;
  let dominantType = "Payment", maxC = 0;
  for (const [t, c] of Object.entries(typeCounts)) {
    if (c > maxC) { dominantType = t; maxC = c; }
  }

  return {
    ledger_index: ledger.ledger_index,
    txn_count:    txs.length,
    close_time:   ledger.close_time,
    transactions: txs,
    dominantType,
  };
}

/**
 * Parse a raw incoming transaction into StoredTx format.
 */
export function parseTx(tx: any, ownTag: "alice" | "bob" | null = null): StoredTx {
  const inner = tx.tx_json || tx.transaction || tx;
  return {
    type:        inner.TransactionType || "Unknown",
    hash:        tx.hash || inner.hash || inner.Hash || "--",
    account:     inner.Account || "--",
    destination: inner.Destination || "--",
    amount:      inner.Amount || inner.DeliverMax || "--",
    fee:         inner.Fee || "--",
    ownTag,
    raw:         inner,
  };
}
