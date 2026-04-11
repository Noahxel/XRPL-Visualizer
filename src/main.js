import { createScene } from "./scene.js";
import { XRPLClient } from "./xrpl-client.js";
import { TX_COLORS, DEFAULT_COLOR } from "./tx-lasers.js";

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

// Lock button
document
  .getElementById("lock-btn")
  .addEventListener("click", () => lockCamera());

// Block panel
const blockPanel = document.getElementById("block-panel");
const blockTitle = document.getElementById("block-title");
const blockContent = document.getElementById("block-content");
document.getElementById("block-panel-close").addEventListener("click", () => {
  blockPanel.classList.remove("visible");
});

setOnBlockClick((data) => {
  blockTitle.textContent = `LEDGER #${data.ledger_index}`;

  const txCount = data.transactions.length;
  const typeSummary = {};
  for (const tx of data.transactions) {
    typeSummary[tx.type] = (typeSummary[tx.type] || 0) + 1;
  }

  let html = `
    <div class="field"><span class="label">Transactions:</span> ${data.txn_count}</div>
    <div class="field"><span class="label">Dominant Type:</span> ${data.dominantType}</div>
  `;

  if (txCount > 0) {
    html += `<div class="tx-list"><div class="field"><span class="label">Captured TXs (${txCount}):</span></div>`;

    // Type summary
    for (const [type, count] of Object.entries(typeSummary)) {
      const color = TX_COLORS[type] || DEFAULT_COLOR;
      const hex = "#" + color.getHexString();
      html += `<div class="field" style="color:${hex}">  ${type}: ${count}</div>`;
    }

    // Individual transactions (show up to 20)
    const shown = data.transactions.slice(0, 20);
    for (const tx of shown) {
      const color = TX_COLORS[tx.type] || DEFAULT_COLOR;
      const hex = "#" + color.getHexString();
      const shortHash = tx.hash.substring(0, 12) + "...";
      const shortAccount = tx.account.substring(0, 10) + "...";
      html += `<div class="tx-item" style="border-color:${hex}">
        <div><span class="label">Type:</span> <span style="color:${hex}">${tx.type}</span></div>
        <div><span class="label">Hash:</span> ${shortHash}</div>
        <div><span class="label">Account:</span> ${shortAccount}</div>
      </div>`;
    }
    if (data.transactions.length > 20) {
      html += `<div class="field">... and ${data.transactions.length - 20} more</div>`;
    }
    html += "</div>";
  }

  blockContent.innerHTML = html;
  blockPanel.classList.add("visible");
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
});

// Start
animate();
xrplClient.connect();
