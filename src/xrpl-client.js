import { Client } from "xrpl";

export const NETWORKS = {
  mainnet: { url: "wss://s2.ripple.com", label: "Mainnet" },
  testnet: { url: "wss://s.altnet.rippletest.net:51233", label: "Testnet" },
  devnet: { url: "wss://s.devnet.rippletest.net:51233", label: "Devnet" },
};

/**
 * Read-only XRPL client for subscribing to ledger data.
 * Emits events: 'connected', 'disconnected', 'ledger', 'transaction'
 */
export class XRPLClient {
  constructor(url = "wss://s2.ripple.com") {
    this.url = url;
    this.client = new Client(url);
    this.listeners = {};
    this._switching = false;
  }

  on(event, callback) {
    if (!this.listeners[event]) this.listeners[event] = [];
    this.listeners[event].push(callback);
  }

  emit(event, data) {
    (this.listeners[event] || []).forEach((cb) => cb(data));
  }

  async connect() {
    try {
      await this.client.connect();
      this.emit("connected");

      // Subscribe to ledger close events and all transactions
      await this.client.request({
        command: "subscribe",
        streams: ["ledger", "transactions"],
      });

      // Listen for ledger close
      this.client.on("ledgerClosed", (ledger) => {
        this.emit("ledger", ledger);
      });

      // Listen for validated transactions
      this.client.on("transaction", (tx) => {
        this.emit("transaction", tx);
      });

      this.client.on("disconnected", () => {
        this.emit("disconnected");
        // Auto-reconnect after 3s (unless we're switching networks)
        if (!this._switching) {
          setTimeout(() => this.connect(), 3000);
        }
      });

      // Fetch initial ledger info
      const serverInfo = await this.client.request({ command: "server_info" });
      const ledgerIndex = serverInfo.result.info.validated_ledger?.seq;
      if (ledgerIndex) {
        this.emit("ledger", { ledger_index: ledgerIndex });
      }
    } catch (err) {
      console.error("XRPL connection failed:", err.message);
      this.emit("disconnected");
      // Retry
      setTimeout(() => this.connect(), 5000);
    }
  }

  async getLatestLedger() {
    const response = await this.client.request({
      command: "ledger",
      ledger_index: "validated",
    });
    return response.result.ledger;
  }

  async getTransaction(hash) {
    const response = await this.client.request({
      command: "tx",
      transaction: hash,
    });
    return response.result;
  }

  async getAccountInfo(address) {
    const response = await this.client.request({
      command: "account_info",
      account: address,
    });
    return response.result;
  }

  /** Fetch a ledger by index, with transactions expanded */
  async getLedger(ledgerIndex) {
    const response = await this.client.request({
      command: "ledger",
      ledger_index: ledgerIndex,
      transactions: true,
      expand: true,
    });
    return response.result.ledger;
  }

  /** Fetch a range of ledgers around a target (returns array of ledger objects) */
  async getLedgerRange(centerIndex, count = 5) {
    const start = Math.max(1, centerIndex - Math.floor(count / 2));
    const promises = [];
    for (let i = 0; i < count; i++) {
      promises.push(this.getLedger(start + i).catch(() => null));
    }
    const results = await Promise.all(promises);
    return results.filter(Boolean);
  }

  /** Find the closest ledger index to a given date (binary search via close_time) */
  async ledgerIndexForDate(targetDate) {
    // XRPL epoch: 2000-01-01T00:00:00Z
    const RIPPLE_EPOCH = 946684800;
    const targetRippleTime =
      Math.floor(targetDate.getTime() / 1000) - RIPPLE_EPOCH;

    // Get current validated ledger as upper bound
    const serverInfo = await this.client.request({ command: "server_info" });
    let high = serverInfo.result.info.validated_ledger?.seq || 90000000;
    let low = 32570; // first available ledger on mainnet

    // Binary search (~20 iterations for a range of 90M)
    for (let i = 0; i < 25; i++) {
      const mid = Math.floor((low + high) / 2);
      try {
        const resp = await this.client.request({
          command: "ledger",
          ledger_index: mid,
          transactions: false,
        });
        const closeTime = resp.result.ledger.close_time;
        if (closeTime < targetRippleTime) {
          low = mid + 1;
        } else {
          high = mid;
        }
      } catch (_) {
        // Ledger not available, shift up
        low = mid + 1;
      }
      if (high - low <= 1) break;
    }
    return high;
  }

  async switchNetwork(networkKey) {
    const network = NETWORKS[networkKey];
    if (!network) return;
    this._switching = true;
    try {
      if (this.client.isConnected()) {
        await this.client.disconnect();
      }
    } catch (_) {
      /* ignore */
    }
    this.url = network.url;
    this.client = new Client(network.url);
    this._switching = false;
    await this.connect();
  }

  disconnect() {
    this.client.disconnect();
  }
}
