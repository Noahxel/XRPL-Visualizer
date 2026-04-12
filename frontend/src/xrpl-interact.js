/**
 * XRPL Testnet Interaction Module — Dual Profile
 * Manages TWO testnet wallets on one shared client connection.
 * All transactions go through the XRPL Testnet.
 */
import { Client, Wallet, xrpToDrops, dropsToXrp } from "xrpl";

const TESTNET_URL = "wss://s.altnet.rippletest.net:51233";

class Profile {
  constructor(id, label, color) {
    this.id = id;
    this.label = label;
    this.color = color;
    this.wallet = null;
    this.address = null;
    this.balance = "0";
    this.txHistory = [];
    this.listeners = {};
  }

  on(event, cb) {
    if (!this.listeners[event]) this.listeners[event] = [];
    this.listeners[event].push(cb);
  }

  emit(event, data) {
    (this.listeners[event] || []).forEach((cb) => cb(data));
  }
}

export class XRPLInteract {
  constructor() {
    this.client = null;
    this._connected = false;
    this.profileA = new Profile("a", "Alice", "#00ccff");
    this.profileB = new Profile("b", "Bob", "#ff00ff");
    this.listeners = {};
  }

  on(event, cb) {
    if (!this.listeners[event]) this.listeners[event] = [];
    this.listeners[event].push(cb);
  }

  emit(event, data) {
    (this.listeners[event] || []).forEach((cb) => cb(data));
  }

  /** Connect to testnet (shared client) and fund both wallets */
  async init() {
    try {
      this.emit("status", "Connecting to Testnet...");
      this.client = new Client(TESTNET_URL);
      await this.client.connect();
      this._connected = true;

      // Fund wallet A
      this.profileA.emit("status", "Requesting wallet from faucet...");
      const fundA = await this.client.fundWallet();
      this.profileA.wallet = fundA.wallet;
      this.profileA.address = fundA.wallet.address;
      this.profileA.balance = String(fundA.balance);
      this.profileA.emit("status", "Ready");
      this.profileA.emit("wallet-ready", {
        address: this.profileA.address,
        balance: this.profileA.balance,
      });

      // Fund wallet B
      this.profileB.emit("status", "Requesting wallet from faucet...");
      const fundB = await this.client.fundWallet();
      this.profileB.wallet = fundB.wallet;
      this.profileB.address = fundB.wallet.address;
      this.profileB.balance = String(fundB.balance);
      this.profileB.emit("status", "Ready");
      this.profileB.emit("wallet-ready", {
        address: this.profileB.address,
        balance: this.profileB.balance,
      });

      this.emit("status", "Both wallets ready");
      return {
        a: { address: this.profileA.address, balance: this.profileA.balance },
        b: { address: this.profileB.address, balance: this.profileB.balance },
      };
    } catch (err) {
      this.emit("status", `Error: ${err.message}`);
      throw err;
    }
  }

  /** Refresh a profile's balance */
  async refreshBalance(profile) {
    if (!this._connected || !profile.address) return profile.balance;
    try {
      const resp = await this.client.request({
        command: "account_info",
        account: profile.address,
        ledger_index: "validated",
      });
      profile.balance = dropsToXrp(resp.result.account_data.Balance);
      profile.emit("balance", profile.balance);
      return profile.balance;
    } catch {
      return profile.balance;
    }
  }

  /** Send XRP payment from a profile */
  async sendPayment(profile, destination, amountXRP) {
    this._assertReady(profile);
    const tx = {
      TransactionType: "Payment",
      Account: profile.address,
      Destination: destination,
      Amount: xrpToDrops(amountXRP),
    };
    return this._submitTx(profile, tx, `${amountXRP} XRP → ${destination.slice(0, 8)}...`);
  }

  /** Set a trust line */
  async setTrustLine(profile, currency, issuer, limit = "1000000") {
    this._assertReady(profile);
    const tx = {
      TransactionType: "TrustSet",
      Account: profile.address,
      LimitAmount: {
        currency: currency.toUpperCase(),
        issuer,
        value: limit,
      },
    };
    return this._submitTx(profile, tx, `TrustSet: ${currency}`);
  }

  /** Simple DEX offer: sell XRP for a token */
  async createXRPOffer(profile, sellXRP, buyCurrency, buyIssuer, buyAmount) {
    this._assertReady(profile);
    const tx = {
      TransactionType: "OfferCreate",
      Account: profile.address,
      TakerGets: xrpToDrops(sellXRP),
      TakerPays: { currency: buyCurrency, issuer: buyIssuer, value: buyAmount },
    };
    return this._submitTx(profile, tx, `${sellXRP} XRP → ${buyCurrency}`);
  }

  /** AccountSet */
  async setAccountFlag(profile, flag) {
    this._assertReady(profile);
    const tx = {
      TransactionType: "AccountSet",
      Account: profile.address,
      SetFlag: flag,
    };
    return this._submitTx(profile, tx, `AccountSet: flag ${flag}`);
  }

  /** Create an escrow */
  async createEscrow(profile, destination, amountXRP, finishAfterSeconds = 60) {
    this._assertReady(profile);
    const now = Math.floor(Date.now() / 1000) - 946684800;
    const tx = {
      TransactionType: "EscrowCreate",
      Account: profile.address,
      Destination: destination,
      Amount: xrpToDrops(amountXRP),
      FinishAfter: now + finishAfterSeconds,
    };
    return this._submitTx(profile, tx, `Escrow: ${amountXRP} XRP → ${destination.slice(0, 8)}...`);
  }

  /** Self-payment */
  async selfPayment(profile, amountXRP = "1") {
    return this.sendPayment(profile, profile.address, amountXRP);
  }

  /** Get the other profile */
  otherProfile(profile) {
    return profile === this.profileA ? this.profileB : this.profileA;
  }

  // ─────── Internals ───────

  _assertReady(profile) {
    if (!this._connected) throw new Error("Not connected to Testnet");
    if (!profile.wallet) throw new Error("No wallet loaded");
  }

  async _submitTx(profile, txJson, label) {
    const entry = {
      hash: null,
      type: txJson.TransactionType,
      label,
      status: "submitting",
      time: Date.now(),
      account: profile.address,
    };
    profile.txHistory.unshift(entry);
    profile.emit("tx-update", entry);

    try {
      profile.emit("status", `Submitting ${txJson.TransactionType}...`);
      const prepared = await this.client.autofill(txJson);
      const signed = profile.wallet.sign(prepared);
      entry.hash = signed.hash;
      profile.emit("tx-update", entry);

      const result = await this.client.submitAndWait(signed.tx_blob);
      const meta = result.result.meta || result.result.meta_blob;
      const engineResult = typeof meta === "object" ? meta.TransactionResult : "unknown";

      if (engineResult === "tesSUCCESS") {
        entry.status = "validated";
        profile.emit("status", "Validated ✓");
      } else {
        entry.status = `failed: ${engineResult}`;
        profile.emit("status", `Failed: ${engineResult}`);
      }
      profile.emit("tx-update", entry);
      await this.refreshBalance(profile);
      await this.refreshBalance(this.otherProfile(profile));
      return entry;
    } catch (err) {
      entry.status = `error: ${err.message}`;
      profile.emit("status", `Error: ${err.message}`);
      profile.emit("tx-update", entry);
      return entry;
    }
  }

  /** Check if a raw transaction belongs to either of our wallets */
  isOwnTx(txRaw) {
    const inner = txRaw?.tx_json || txRaw?.transaction || txRaw || {};
    const addrA = this.profileA.address;
    const addrB = this.profileB.address;
    if (!addrA && !addrB) return false;
    return (
      inner.Account === addrA || inner.Destination === addrA ||
      inner.Account === addrB || inner.Destination === addrB
    );
  }

  /** Return "alice" or "bob" if the tx involves that profile, or null */
  getOwnTag(txRaw) {
    const inner = txRaw?.tx_json || txRaw?.transaction || txRaw || {};
    const addrA = this.profileA.address;
    const addrB = this.profileB.address;
    if (addrA && (inner.Account === addrA || inner.Destination === addrA)) return "alice";
    if (addrB && (inner.Account === addrB || inner.Destination === addrB)) return "bob";
    return null;
  }
}
