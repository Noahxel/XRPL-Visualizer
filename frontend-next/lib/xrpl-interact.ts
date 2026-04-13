/* eslint-disable @typescript-eslint/no-explicit-any */
import { Client, Wallet, xrpToDrops, dropsToXrp } from "xrpl";

const TESTNET_URL = "wss://s.altnet.rippletest.net:51233";

export interface ProfileData {
  id: string;
  label: string;
  color: string;
  address: string;
  balance: string;
  txHistory: TxEntry[];
}

export interface TxEntry {
  hash: string | null;
  type: string;
  label: string;
  status: string;
  time: number;
  account: string;
}

type ProfileEventCb = (data: any) => void;

class Profile {
  id: string;
  label: string;
  color: string;
  wallet: Wallet | null = null;
  address = "";
  balance = "0";
  txHistory: TxEntry[] = [];
  private listeners: Record<string, ProfileEventCb[]> = {};

  constructor(id: string, label: string, color: string) {
    this.id = id;
    this.label = label;
    this.color = color;
  }

  on(event: string, cb: ProfileEventCb) {
    if (!this.listeners[event]) this.listeners[event] = [];
    this.listeners[event].push(cb);
  }

  emit(event: string, data?: any) {
    (this.listeners[event] || []).forEach((cb) => cb(data));
  }
}

export class XRPLInteract {
  client: Client | null = null;
  private _connected = false;
  private _initialized = false;
  profileA: Profile;
  profileB: Profile;
  private listeners: Record<string, ProfileEventCb[]> = {};

  constructor() {
    this.profileA = new Profile("a", "Alice", "#00ccff");
    this.profileB = new Profile("b", "Bob", "#ff00ff");
  }

  on(event: string, cb: ProfileEventCb) {
    if (!this.listeners[event]) this.listeners[event] = [];
    this.listeners[event].push(cb);
  }

  emit(event: string, data?: any) {
    (this.listeners[event] || []).forEach((cb) => cb(data));
  }

  async init() {
    if (this._initialized) return {
      a: { address: this.profileA.address, balance: this.profileA.balance },
      b: { address: this.profileB.address, balance: this.profileB.balance },
    };

    try {
      this.emit("status", "Connecting to Testnet...");
      this.client = new Client(TESTNET_URL);
      await this.client.connect();
      this._connected = true;

      this.profileA.emit("status", "Requesting wallet from faucet...");
      const fundA = await this.client.fundWallet();
      this.profileA.wallet = fundA.wallet;
      this.profileA.address = fundA.wallet.address;
      this.profileA.balance = String(fundA.balance);
      this.profileA.emit("status", "Ready");
      this.profileA.emit("wallet-ready", { address: this.profileA.address, balance: this.profileA.balance });

      this.profileB.emit("status", "Requesting wallet from faucet...");
      const fundB = await this.client.fundWallet();
      this.profileB.wallet = fundB.wallet;
      this.profileB.address = fundB.wallet.address;
      this.profileB.balance = String(fundB.balance);
      this.profileB.emit("status", "Ready");
      this.profileB.emit("wallet-ready", { address: this.profileB.address, balance: this.profileB.balance });

      this._initialized = true;
      this.emit("status", "Both wallets ready");
      return {
        a: { address: this.profileA.address, balance: this.profileA.balance },
        b: { address: this.profileB.address, balance: this.profileB.balance },
      };
    } catch (err: any) {
      this.emit("status", `Error: ${err.message}`);
      throw err;
    }
  }

  async refreshBalance(profile: Profile) {
    if (!this._connected || !profile.address) return profile.balance;
    try {
      const resp = await this.client!.request({
        command: "account_info",
        account: profile.address,
        ledger_index: "validated",
      });
      profile.balance = String(dropsToXrp((resp.result as any).account_data.Balance));
      profile.emit("balance", profile.balance);
      return profile.balance;
    } catch { return profile.balance; }
  }

  async sendPayment(profile: Profile, destination: string, amountXRP: string) {
    this._assertReady(profile);
    const tx = {
      TransactionType: "Payment" as const,
      Account: profile.address,
      Destination: destination,
      Amount: xrpToDrops(amountXRP),
    };
    return this._submitTx(profile, tx, `${amountXRP} XRP → ${destination.slice(0, 8)}...`);
  }

  async setTrustLine(profile: Profile, currency: string, issuer: string, limit = "1000000") {
    this._assertReady(profile);
    const tx = {
      TransactionType: "TrustSet" as const,
      Account: profile.address,
      LimitAmount: { currency: currency.toUpperCase(), issuer, value: limit },
    };
    return this._submitTx(profile, tx, `TrustSet: ${currency}`);
  }

  async createXRPOffer(profile: Profile, sellXRP: string, buyCurrency: string, buyIssuer: string, buyAmount: string) {
    this._assertReady(profile);
    const tx = {
      TransactionType: "OfferCreate" as const,
      Account: profile.address,
      TakerGets: xrpToDrops(sellXRP),
      TakerPays: { currency: buyCurrency, issuer: buyIssuer, value: buyAmount },
    };
    return this._submitTx(profile, tx, `${sellXRP} XRP → ${buyCurrency}`);
  }

  async setAccountFlag(profile: Profile, flag: number) {
    this._assertReady(profile);
    const tx = {
      TransactionType: "AccountSet" as const,
      Account: profile.address,
      SetFlag: flag,
    };
    return this._submitTx(profile, tx, `AccountSet: flag ${flag}`);
  }

  async createEscrow(profile: Profile, destination: string, amountXRP: string, finishAfterSeconds = 60) {
    this._assertReady(profile);
    const now = Math.floor(Date.now() / 1000) - 946684800;
    const tx = {
      TransactionType: "EscrowCreate" as const,
      Account: profile.address,
      Destination: destination,
      Amount: xrpToDrops(amountXRP),
      FinishAfter: now + finishAfterSeconds,
    };
    return this._submitTx(profile, tx, `Escrow: ${amountXRP} XRP → ${destination.slice(0, 8)}...`);
  }

  async selfPayment(profile: Profile, amountXRP = "1") {
    return this.sendPayment(profile, profile.address, amountXRP);
  }

  otherProfile(profile: Profile) {
    return profile === this.profileA ? this.profileB : this.profileA;
  }

  isOwnTx(txRaw: any): boolean {
    const inner = txRaw?.tx_json || txRaw?.transaction || txRaw || {};
    const addrA = this.profileA.address;
    const addrB = this.profileB.address;
    if (!addrA && !addrB) return false;
    return (
      inner.Account === addrA || inner.Destination === addrA ||
      inner.Account === addrB || inner.Destination === addrB
    );
  }

  getOwnTag(txRaw: any): "alice" | "bob" | null {
    const inner = txRaw?.tx_json || txRaw?.transaction || txRaw || {};
    const addrA = this.profileA.address;
    const addrB = this.profileB.address;
    if (addrA && (inner.Account === addrA || inner.Destination === addrA)) return "alice";
    if (addrB && (inner.Account === addrB || inner.Destination === addrB)) return "bob";
    return null;
  }

  private _assertReady(profile: Profile) {
    if (!this._connected) throw new Error("Not connected to Testnet");
    if (!profile.wallet) throw new Error("No wallet loaded");
  }

  private async _submitTx(profile: Profile, txJson: any, label: string) {
    const entry: TxEntry = {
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
      const prepared = await this.client!.autofill(txJson);
      const signed = profile.wallet!.sign(prepared);
      entry.hash = signed.hash;
      profile.emit("tx-update", entry);

      const result = await this.client!.submitAndWait(signed.tx_blob);
      const meta = (result.result as any).meta || (result.result as any).meta_blob;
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
    } catch (err: any) {
      entry.status = `error: ${err.message}`;
      profile.emit("status", `Error: ${err.message}`);
      profile.emit("tx-update", entry);
      return entry;
    }
  }

  async disconnect() {
    try {
      if (this.client?.isConnected()) await this.client.disconnect();
    } catch { /* ignore */ }
    this._connected = false;
  }
}
