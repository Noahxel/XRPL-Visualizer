/* eslint-disable @typescript-eslint/no-explicit-any */

/** Shared transaction & block data types */

export interface StoredTx {
  type: string;
  hash: string;
  account: string;
  destination: string;
  amount: any;
  fee: string;
  ownTag: "alice" | "bob" | null;
  raw: Record<string, any>;
}

export interface BlockData {
  ledger_index: number;
  txn_count: number;
  close_time: number;
  transactions: StoredTx[];
  dominantType: string;
}

export interface Filters {
  txTypes: Set<string>;
  currency: string;
}

export type NetworkKey = "mainnet" | "testnet" | "devnet";

export interface NetworkConfig {
  url: string;
  label: string;
}
