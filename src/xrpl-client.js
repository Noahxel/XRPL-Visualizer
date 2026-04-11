import { Client } from "xrpl";

/**
 * Read-only XRPL client for subscribing to ledger data.
 * Emits events: 'connected', 'disconnected', 'ledger', 'transaction'
 */
export class XRPLClient {
  constructor(url = "wss://xrplcluster.com") {
    this.url = url;
    this.client = new Client(url);
    this.listeners = {};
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
        // Auto-reconnect after 3s
        setTimeout(() => this.connect(), 3000);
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

  disconnect() {
    this.client.disconnect();
  }
}
