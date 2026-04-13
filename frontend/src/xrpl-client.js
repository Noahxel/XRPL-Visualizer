import { Client } from "xrpl";

export const NETWORKS = {
  mainnet: { url: "wss://xrplcluster.com",                label: "Mainnet" },
  testnet: { url: "wss://s.altnet.rippletest.net:51233",  label: "Testnet" },
  devnet:  { url: "wss://s.devnet.rippletest.net:51233",  label: "Devnet"  },
};

/**
 * Read-only XRPL client for subscribing to ledger data.
 * Emits events: 'connected', 'disconnected', 'ledger', 'transaction'
 */
export class XRPLClient {
  constructor(url = "wss://xrplcluster.com") {
    this.url = url;
    this.client = new Client(url);
    this.listeners = {};
    this._listenersBound = false;
  }

  on(event, callback) {
    if (!this.listeners[event]) this.listeners[event] = [];
    this.listeners[event].push(callback);
  }

  emit(event, data) {
    (this.listeners[event] || []).forEach((cb) => cb(data));
  }

  _bindClientListeners() {
    if (this._listenersBound) return;
    this._listenersBound = true;

    this.client.on("ledgerClosed", (ledger) => {
      this.emit("ledger", ledger);
    });

    this.client.on("transaction", (tx) => {
      this.emit("transaction", tx);
    });

    this.client.on("disconnected", () => {
      this.emit("disconnected");
      setTimeout(() => this.connect(), 3000);
    });
  }

  async connect() {
    try {
      await this.client.connect();
      this.emit("connected");

      await this.client.request({
        command: "subscribe",
        streams: ["ledger", "transactions"],
      });

      this._bindClientListeners();

      // Fetch initial ledger info
      const serverInfo = await this.client.request({ command: "server_info" });
      const ledgerIndex = serverInfo.result.info.validated_ledger?.seq;
      if (ledgerIndex) {
        this.emit("ledger", { ledger_index: ledgerIndex });
      }
    } catch (err) {
      console.error("XRPL connection failed:", err.message);
      this.emit("disconnected");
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

  /** Fetch a ledger by index with transactions expanded (used by history browser) */
  async getLedger(ledgerIndex) {
    const response = await this.client.request({
      command: "ledger",
      ledger_index: ledgerIndex,
      transactions: true,
      expand: true,
    });
    return response.result.ledger;
  }

  /** Fetch a range of ledgers centred on an index */
  async getLedgerRange(centerIndex, count = 5) {
    const start = Math.max(1, centerIndex - Math.floor(count / 2));
    const results = await Promise.all(
      Array.from({ length: count }, (_, i) =>
        this.getLedger(start + i).catch(() => null)
      )
    );
    return results.filter(Boolean);
  }

  /** Binary-search for the ledger index closest to a given Date */
  async ledgerIndexForDate(targetDate) {
    const RIPPLE_EPOCH = 946684800;
    const targetRippleTime = Math.floor(targetDate.getTime() / 1000) - RIPPLE_EPOCH;
    const serverInfo = await this.client.request({ command: "server_info" });
    let high = serverInfo.result.info.validated_ledger?.seq || 90_000_000;
    let low = 32_570;
    for (let i = 0; i < 25; i++) {
      const mid = Math.floor((low + high) / 2);
      const ledger = await this.getLedger(mid).catch(() => null);
      if (!ledger) break;
      if (ledger.close_time < targetRippleTime) low = mid + 1;
      else high = mid;
    }
    return Math.floor((low + high) / 2);
  }

  async switchNetwork(networkKey) {
    const net = NETWORKS[networkKey];
    if (!net) throw new Error(`Unknown network: ${networkKey}`);
    this.url = net.url;
    try { await this.client.disconnect(); } catch {}
    this.client = new Client(this.url);
    this._listenersBound = false;
    await this.connect();
  }

  disconnect() {
    this.client.disconnect();
  }
}
