import { createScene } from "./scene.js";
import { XRPLClient } from "./xrpl-client.js";
import { TX_COLORS, DEFAULT_COLOR } from "./tx-lasers.js";
import { BlockMap } from "./block-map.js";
import { WhaleAlerts } from "./whale-alerts.js";
import { EscrowTracker } from "./escrow-tracker.js";

const {
  scene,
  camera,
  renderer,
  earth,
  atmosphere,
  blockchainRing,
  txLasers,
  ledgerBlocks,
  controls,
  lockCamera,
  animate,
  setOnBlockClick,
} = createScene();

// ── New modules ──────────────────────────────────────────
const blockMap = new BlockMap();
const whaleAlerts = new WhaleAlerts();
const escrowTracker = new EscrowTracker();

// Lock button
document
  .getElementById("lock-btn")
  .addEventListener("click", () => lockCamera());

// Block panel (kept as secondary info when map is not open)
const blockPanel = document.getElementById("block-panel");
const blockTitle = document.getElementById("block-title");
const blockContent = document.getElementById("block-content");
document.getElementById("block-panel-close").addEventListener("click", () => {
  blockPanel.classList.remove("visible");
});

// ── Block click → open fullscreen map ────────────────────
setOnBlockClick((data) => {
  blockMap.open(data);
});

// UI refs
const infoEl = document.getElementById("info");
const ledgerStatusEl = document.getElementById("ledger-status");
const ledgerIndexEl = document.getElementById("ledger-index");
const txCountEl = document.getElementById("tx-count");

// XRPL client - read only
const xrplClient = new XRPLClient();

xrplClient.on("connected", () => {
  ledgerStatusEl.textContent = "CONNECTED";
  ledgerStatusEl.className = "connected";
  infoEl.textContent = "XRPL Mainnet connected";
});

xrplClient.on("disconnected", () => {
  ledgerStatusEl.textContent = "DISCONNECTED";
  ledgerStatusEl.className = "disconnected";
});

xrplClient.on("ledger", (ledger) => {
  ledgerIndexEl.textContent = `LEDGER #${ledger.ledger_index}`;
  txCountEl.textContent = `TX: ${ledger.txn_count ?? "--"}`;

  // Snapshot pending txs now, but delay block creation until lasers arrive (~1.3s)
  const pendingSnapshot = ledgerBlocks.snapshotPending();
  setTimeout(() => {
    ledgerBlocks.createBlock(
      ledger,
      blockchainRing.getHeadAngle(),
      blockchainRing.progress,
      pendingSnapshot,
    );
  }, 1300);
});

// Fire a laser for each incoming transaction + accumulate for next block
xrplClient.on("transaction", (tx) => {
  const txType = tx.transaction?.TransactionType || "Payment";
  txLasers.fire(blockchainRing.headWorldPos, txType);
  ledgerBlocks.addTransaction(tx);

  // Whale detection
  whaleAlerts.check(tx);

  // Escrow tracking
  escrowTracker.processTransaction(tx);
});

// Start
animate();
xrplClient.connect();
