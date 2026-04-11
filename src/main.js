import { createScene } from "./scene.js";
import { XRPLClient } from "./xrpl-client.js";

const { scene, camera, renderer, earth, atmosphere, controls, animate } =
  createScene();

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
});

// Start
animate();
xrplClient.connect();
