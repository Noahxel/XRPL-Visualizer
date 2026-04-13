/* eslint-disable @typescript-eslint/no-explicit-any */
import { create } from "zustand";
import type { StoredTx, BlockData, Filters, NetworkKey } from "@/lib/types";
import { XRPLClient, parseTx, NETWORKS } from "@/lib/xrpl-client";
import { XRPLInteract } from "@/lib/xrpl-interact";
import * as THREE from "three";

/* ── Block-level data stored in the ring ── */
export interface RingBlock {
  data: BlockData;
  angle: number;
  progress: number;
  age: number;
}

/* ── Store shape ── */
interface AppState {
  /* Network & connection */
  network: NetworkKey;
  connected: boolean;
  ledgerIndex: number;
  txCount: string;

  /* Filters — FIX: ALL txs are stored; filter is display only */
  filters: Filters;
  totalTxTypes: number;

  /* Pending transactions for the current in-progress block */
  pendingTxs: StoredTx[];
  /* All pending txs (unfiltered) for block creation */
  allPendingTxs: StoredTx[];

  /* Blocks on the ring */
  blocks: RingBlock[];

  /* Ring state (shared between R3F components) */
  ringProgress: number;
  headAngle: number;
  headWorldPos: THREE.Vector3;

  /* UI panel visibility */
  blockPanelData: BlockData | null;
  filterPanelOpen: boolean;
  historyOpen: boolean;
  interactOpen: boolean;
  landingVisible: boolean;

  /* Camera */
  cameraLocked: boolean;
  paused: boolean;

  /* City view */
  cityBlock: BlockData | null;
  cityActive: boolean;

  /* Tooltip */
  tooltipTx: any;
  tooltipPos: { x: number; y: number } | null;

  /* Interact module (singleton, mutable) */
  interact: XRPLInteract;
  interactConnected: boolean;

  /* XRPL client (singleton, mutable) */
  xrplClient: XRPLClient;

  /* Actions */
  setNetwork: (n: NetworkKey) => void;
  setConnected: (v: boolean) => void;
  setLedgerIndex: (i: number) => void;
  setTxCount: (s: string) => void;
  setFilters: (f: Partial<Filters>) => void;
  toggleTxType: (type: string) => void;
  toggleAllTxTypes: () => void;
  setCurrency: (c: string) => void;
  addPendingTx: (tx: StoredTx) => void;
  snapshotPending: () => StoredTx[];
  addBlock: (b: RingBlock) => void;
  removeBlock: (index: number) => void;
  setRingProgress: (p: number) => void;
  setHeadAngle: (a: number) => void;
  setHeadWorldPos: (v: THREE.Vector3) => void;
  setBlockPanelData: (d: BlockData | null) => void;
  setFilterPanelOpen: (v: boolean) => void;
  setHistoryOpen: (v: boolean) => void;
  setInteractOpen: (v: boolean) => void;
  setLandingVisible: (v: boolean) => void;
  setCameraLocked: (v: boolean) => void;
  setPaused: (v: boolean) => void;
  setCityBlock: (d: BlockData | null) => void;
  setCityActive: (v: boolean) => void;
  setTooltip: (tx: any, pos: { x: number; y: number } | null) => void;
  setInteractConnected: (v: boolean) => void;
}

/* ── All TX type names used for filter checkboxes ── */
const ALL_TX_TYPES = [
  "Payment", "OfferCreate", "OfferCancel", "TrustSet", "AccountSet",
  "EscrowCreate", "EscrowFinish", "EscrowCancel",
  "NFTokenMint", "NFTokenBurn", "NFTokenCreateOffer", "NFTokenAcceptOffer",
  "URITokenMint", "SetRegularKey", "SignerListSet", "DepositPreauth",
  "CheckCreate", "CheckCash", "CheckCancel",
  "PaymentChannelCreate", "PaymentChannelClaim", "PaymentChannelFund",
  "AMMCreate", "AMMDeposit", "AMMWithdraw", "AMMVote", "Clawback",
  "AccountDelete", "EnableAmendment", "SetFee", "UNLModify",
];

export const useStore = create<AppState>((set, get) => ({
  network: "mainnet",
  connected: false,
  ledgerIndex: 0,
  txCount: "--",

  filters: { txTypes: new Set(ALL_TX_TYPES), currency: "" },
  totalTxTypes: ALL_TX_TYPES.length,

  pendingTxs: [],
  allPendingTxs: [],
  blocks: [],

  ringProgress: 0,
  headAngle: 0,
  headWorldPos: new THREE.Vector3(),

  blockPanelData: null,
  filterPanelOpen: false,
  historyOpen: false,
  interactOpen: false,
  landingVisible: true,

  cameraLocked: true,
  paused: false,

  cityBlock: null,
  cityActive: false,

  tooltipTx: null,
  tooltipPos: null,

  interact: new XRPLInteract(),
  interactConnected: false,

  xrplClient: new XRPLClient(),

  /* Actions */
  setNetwork: (n) => set({ network: n }),
  setConnected: (v) => set({ connected: v }),
  setLedgerIndex: (i) => set({ ledgerIndex: i }),
  setTxCount: (s) => set({ txCount: s }),

  setFilters: (f) => set((s) => ({
    filters: { ...s.filters, ...f },
  })),

  toggleTxType: (type) => set((s) => {
    const next = new Set(s.filters.txTypes);
    if (next.has(type)) next.delete(type);
    else next.add(type);
    return { filters: { ...s.filters, txTypes: next } };
  }),

  toggleAllTxTypes: () => set((s) => {
    const allOn = s.filters.txTypes.size === ALL_TX_TYPES.length;
    return {
      filters: {
        ...s.filters,
        txTypes: allOn ? new Set<string>() : new Set(ALL_TX_TYPES),
      },
    };
  }),

  setCurrency: (c) => set((s) => ({
    filters: { ...s.filters, currency: c.trim().toUpperCase() },
  })),

  /**
   * FIX (P1): Store ALL transactions regardless of filter.
   * Filtering is display-only — in BlockPanel and CityView.
   */
  addPendingTx: (tx) => set((s) => ({
    allPendingTxs: [...s.allPendingTxs, tx],
  })),

  snapshotPending: () => {
    const txs = get().allPendingTxs;
    set({ allPendingTxs: [] });
    return txs;
  },

  addBlock: (b) => set((s) => {
    const blocks = [...s.blocks, b];
    // Remove oldest blocks if over limit
    while (blocks.length > 200) blocks.shift();
    return { blocks };
  }),

  removeBlock: (index) => set((s) => ({
    blocks: s.blocks.filter((_, i) => i !== index),
  })),

  setRingProgress: (p) => set({ ringProgress: p }),
  setHeadAngle: (a) => set({ headAngle: a }),
  setHeadWorldPos: (v) => set({ headWorldPos: v }),
  setBlockPanelData: (d) => set({ blockPanelData: d }),
  setFilterPanelOpen: (v) => set({ filterPanelOpen: v }),
  setHistoryOpen: (v) => set({ historyOpen: v }),
  setInteractOpen: (v) => set({ interactOpen: v }),
  setLandingVisible: (v) => set({ landingVisible: v }),
  setCameraLocked: (v) => set({ cameraLocked: v }),
  setPaused: (v) => set({ paused: v }),
  setCityBlock: (d) => set({ cityBlock: d }),
  setCityActive: (v) => set({ cityActive: v }),
  setTooltip: (tx, pos) => set({ tooltipTx: tx, tooltipPos: pos }),
  setInteractConnected: (v) => set({ interactConnected: v }),
}));

/* ── TX filter helpers ── */
export function passesTxFilter(filters: Filters, tx: any): boolean {
  const inner = tx.tx_json || tx.transaction || tx;
  const txType = inner.TransactionType || "Payment";
  if (!filters.txTypes.has(txType)) return false;
  if (filters.currency) {
    const currencies = getTxCurrencies(tx);
    if (!currencies.has(filters.currency)) return false;
  }
  return true;
}

export function getTxCurrencies(tx: any): Set<string> {
  const currencies = new Set<string>();
  const raw = tx.tx_json || tx.transaction || tx;
  for (const field of ["Amount", "DeliverMax", "SendMax", "TakerGets", "TakerPays", "LimitAmount"]) {
    const val = raw[field];
    if (!val) continue;
    if (typeof val === "string") currencies.add("XRP");
    else if (val.currency) currencies.add(val.currency.toUpperCase());
  }
  if (currencies.size === 0) currencies.add("XRP");
  return currencies;
}

export function blockTxMatchesFilter(filters: Filters, tx: StoredTx): boolean {
  if (!filters.txTypes.has(tx.type)) return false;
  if (filters.currency) {
    const currencies = new Set<string>();
    const amt = tx.amount;
    if (!amt || amt === "--") currencies.add("XRP");
    else if (typeof amt === "string") currencies.add("XRP");
    else if (amt.currency) currencies.add(amt.currency.toUpperCase());
    if (!currencies.has(filters.currency)) return false;
  }
  return true;
}

export { ALL_TX_TYPES, parseTx };
