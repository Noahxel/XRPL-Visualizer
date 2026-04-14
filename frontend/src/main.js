import * as THREE from "three";
import { createScene } from "./scene.js";
import { XRPLClient, NETWORKS } from "./xrpl-client.js";
import { TX_COLORS, DEFAULT_COLOR } from "./tx-lasers.js";
import { CityView } from "./city-view.js";
import { CourseEscrow } from "./course-escrow.js";
import { CoursePayments } from "./course-payments.js";
import { XRPLInteract } from "./xrpl-interact.js";
import { initTutorial, openTutorial, notifyLedger, isTutorialActive } from "./demo-tutorial.js";
import { initQuestSystem, notifyQuestEvent } from "./quest-system.js";
import { api } from "./api.js";
import { openModal } from "./landing-auth.js";

// City view instance
const cityCanvas  = document.getElementById("city-canvas");
const cityOverlay = document.getElementById("city-overlay");
const cityView    = new CityView(cityCanvas, cityOverlay);

// Course view instances
const courseCanvas  = document.getElementById("course-canvas");
const courseOverlay = document.getElementById("course-overlay");
const courseView    = new CourseEscrow(courseCanvas, courseOverlay);
const paymentView  = new CoursePayments(courseCanvas, courseOverlay);

/* ═══════════════════════════════════════════════════════════════════════════
   CITY TRANSITION — zoom into / out of Earth surface
   ═══════════════════════════════════════════════════════════════════════════ */
const RIPPLE_EPOCH = 946684800;
const transitionOverlay = document.getElementById("city-transition");
const transitionText    = transitionOverlay.querySelector(".transition-text");
let _currentCityBlock   = null;      // currently displayed block data
let _savedCamPos        = null;      // camera position before entering city
let _savedCamTarget     = null;      // controls target before entering city
let _cityTransitioning  = false;

function rippleTimeToDate(t) {
  return new Date((t + RIPPLE_EPOCH) * 1000);
}

function formatBlockTime(closeTime) {
  if (!closeTime) return "";
  const d = (typeof closeTime === "number" && closeTime < 1e12)
    ? rippleTimeToDate(closeTime)
    : new Date(closeTime);
  if (isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/** Animate camera with custom easing */
function tweenCamera(cam, ctrl, toPos, toLook, duration, easing = "easeInOutCubic") {
  return new Promise((resolve) => {
    const from = cam.position.clone();
    const fromTarget = ctrl.target.clone();
    const start = performance.now();
    function ease(raw) {
      if (easing === "easeInCubic") return raw * raw * raw;
      if (easing === "easeOutCubic") return 1 - Math.pow(1 - raw, 3);
      // easeInOutCubic
      return raw < 0.5
        ? 4 * raw * raw * raw
        : 1 - Math.pow(-2 * raw + 2, 3) / 2;
    }
    function tick() {
      const raw = Math.min(1, (performance.now() - start) / duration);
      const t = ease(raw);
      cam.position.lerpVectors(from, toPos, t);
      ctrl.target.lerpVectors(fromTarget, toLook, t);
      ctrl.update();
      if (raw < 1) requestAnimationFrame(tick);
      else resolve();
    }
    tick();
  });
}

/** Open city view with a cinematic dive-into-earth transition */
async function enterCity(blockData, globeCamera, globeControls) {
  if (_cityTransitioning) return;
  _cityTransitioning = true;
  _currentCityBlock = blockData;

  // Save camera state for later restoration
  _savedCamPos    = globeCamera.position.clone();
  _savedCamTarget = globeControls.target.clone();

  // Direction from Earth center towards camera
  const camDir = globeCamera.position.clone().normalize();

  // Phase 1: Gentle approach — zoom from current pos to close orbit (1000ms)
  const approachPos = camDir.clone().multiplyScalar(1.6);
  const approachLook = camDir.clone().multiplyScalar(0.5);
  transitionText.textContent = `LEDGER #${blockData.ledger_index}`;
  await tweenCamera(globeCamera, globeControls, approachPos, approachLook, 1000, "easeInOutCubic");

  // Phase 2: Accelerating dive into surface (700ms) — camera rushes towards earth
  const surfacePos = camDir.clone().multiplyScalar(1.01);
  const surfaceLook = new THREE.Vector3(0, 0, 0);
  transitionOverlay.classList.add("active");
  await tweenCamera(globeCamera, globeControls, surfacePos, surfaceLook, 700, "easeInCubic");

  // Phase 3: Open city while fully obscured
  await new Promise(r => setTimeout(r, 300));
  updateCityInfo(blockData);
  cityView.open(blockData);
  notifyQuestEvent("city-open", { txCount: blockData.txn_count });
  notifyQuestEvent("city-block-loaded", { txCount: blockData.txn_count });

  // Phase 4: Fade out overlay — city's own dive animation takes over
  await new Promise(r => setTimeout(r, 200));
  transitionOverlay.classList.remove("active");
  _cityTransitioning = false;
}

/** Close city view with a dramatic pull-out transition */
async function exitCity(globeCamera, globeControls) {
  if (_cityTransitioning || !cityView.active) return;
  _cityTransitioning = true;

  // Phase 1: Flash transition overlay
  transitionText.textContent = "RETURNING TO GLOBE";
  transitionOverlay.classList.add("active");
  await new Promise(r => setTimeout(r, 400));

  // Phase 2: Close city behind overlay
  cityView.close();
  notifyQuestEvent("city-close");

  // Phase 3: Position camera right at earth's surface
  const restorePos = _savedCamPos || new THREE.Vector3(0, 0, 3);
  const restoreTarget = _savedCamTarget || new THREE.Vector3(0, 0, 0);
  const surfaceDir = restorePos.clone().normalize();
  globeCamera.position.copy(surfaceDir.clone().multiplyScalar(1.01));
  globeControls.target.set(0, 0, 0);
  globeControls.update();

  // Fade out overlay
  await new Promise(r => setTimeout(r, 100));
  transitionOverlay.classList.remove("active");

  // Phase 4: Pull camera out from surface to original pos (1200ms) — decelerating zoom out
  await tweenCamera(globeCamera, globeControls, restorePos, restoreTarget, 1200, "easeOutCubic");
  _cityTransitioning = false;
}

function updateCityInfo(blockData) {
  const cityInfoEl = document.getElementById("city-ledger-info");
  const cityTimeEl = document.getElementById("city-block-time");
  if (cityInfoEl) {
    cityInfoEl.innerHTML = `
      <div style="color:var(--cyan);font-weight:700;letter-spacing:2px;margin-bottom:4px;">LEDGER #${blockData.ledger_index}</div>
      <div>${blockData.txn_count} transactions</div>
      <div style="color:var(--text-dim);font-size:11px;">${blockData.dominantType}</div>
    `;
  }
  if (cityTimeEl) {
    cityTimeEl.textContent = formatBlockTime(blockData.close_time);
  }
}

// Back button — with transition
document.getElementById("city-back-btn").addEventListener("click", () => {
  exitCity(camera, controls);
});

// Escape to close city — with transition
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && cityView.active) {
    exitCity(camera, controls);
  }
});

/* ═══════════════════════════════════════════════════════════════════════════
   COURSE SYSTEM — list panel + launch course views
   ═══════════════════════════════════════════════════════════════════════════ */
const courseBtn       = document.getElementById("course-btn");
const courseListPanel = document.getElementById("course-list-panel");
const courseListClose = document.getElementById("course-list-close");
const courseListBg    = document.getElementById("course-list-backdrop");

function openCourseList() {
  courseListPanel.classList.add("open");
  courseListBg.classList.add("open");
}
function closeCourseList() {
  courseListPanel.classList.remove("open");
  courseListBg.classList.remove("open");
}

courseBtn?.addEventListener("click", () => openCourseList());
courseListClose?.addEventListener("click", () => closeCourseList());
courseListBg?.addEventListener("click", () => closeCourseList());

// Course card click — launch escrow course
document.querySelector('[data-course="escrow"]')?.addEventListener("click", () => {
  closeCourseList();
  if (paymentView.active) paymentView.close();
  courseView.open();
});

// Course card click — launch payments course
document.querySelector('[data-course="payments"]')?.addEventListener("click", () => {
  closeCourseList();
  if (courseView.active) courseView.close();
  paymentView.open();
});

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
  setCameraLocked,
  animate,
  setPaused,
  isPaused,
  setOnBlockClick,
  setOnLaserClick,
  setOnLaserHover,
} = createScene();

// Globe drag detection for quest system
let _questDragFired = false;
renderer.domElement.addEventListener("pointermove", (e) => {
  if (e.buttons > 0 && !_questDragFired) {
    _questDragFired = true;
    notifyQuestEvent("globe-drag");
  }
});

// Lock button
document
  .getElementById("lock-btn")
  .addEventListener("click", () => lockCamera());

// Pause button
const pauseBtn = document.getElementById("pause-btn");
pauseBtn.addEventListener("click", () => {
  const next = !isPaused();
  setPaused(next);
  pauseBtn.textContent = next ? "\u25b6" : "\u23f8";
  pauseBtn.classList.toggle("paused", next);
  if (next) notifyQuestEvent("pause");
});

// Spacebar pause/resume
window.addEventListener("keydown", (e) => {
  if (e.code === "Space" && e.target === document.body) {
    e.preventDefault();
    pauseBtn.click();
  }
});

// TX detail tooltip (hover on flying lasers)
const txPanel = document.getElementById("tx-panel");
const txTitle = document.getElementById("tx-title");
const txContent = document.getElementById("tx-content");

function formatAmount(amount) {
  if (!amount) return "--";
  if (typeof amount === "string") {
    const xrp = (parseInt(amount, 10) / 1_000_000).toFixed(6);
    return `${xrp} XRP`;
  }
  if (amount.value && amount.currency) {
    return `${amount.value} ${amount.currency}`;
  }
  return JSON.stringify(amount);
}

setOnLaserHover((txRaw, screenX, screenY) => {
  if (!txRaw) {
    txPanel.classList.remove("visible");
    return;
  }
  const inner = txRaw.tx_json || txRaw.transaction || txRaw;
  const txType = inner.TransactionType || "Unknown";
  const color = TX_COLORS[txType] || DEFAULT_COLOR;
  const hex = "#" + color.getHexString();

  const hash = txRaw.hash || inner.hash || inner.Hash || "--";
  const account = inner.Account || "--";
  const dest = inner.Destination || "--";
  const amount = inner.Amount || inner.DeliverMax || "--";
  const fee = inner.Fee || "--";
  const feeXRP =
    fee !== "--" ? (parseInt(fee, 10) / 1_000_000).toFixed(6) + " XRP" : "--";

  txTitle.textContent = txType;
  txTitle.style.color = hex;
  let html = `
    <div class="field"><span class="label">Hash:</span> ${hash.substring(0, 16)}...</div>
    <div class="field"><span class="label">Account:</span> ${account.substring(0, 16)}...</div>
  `;
  if (dest !== "--") {
    html += `<div class="field"><span class="label">Dest:</span> ${dest.substring(0, 16)}...</div>`;
  }
  html += `
    <div class="field"><span class="label">Amount:</span> ${formatAmount(amount)}</div>
    <div class="field"><span class="label">Fee:</span> ${feeXRP}</div>
  `;
  txContent.innerHTML = html;

  // Position above the transaction with offset, clamped to viewport
  const panelW = 280;
  const clampedX = Math.max(panelW / 2 + 4, Math.min(screenX, window.innerWidth - panelW / 2 - 4));
  const clampedY = Math.max(60, screenY - 16);
  txPanel.style.left = clampedX + "px";
  txPanel.style.top = clampedY + "px";
  txPanel.classList.add("visible");
});

// --- Filter panel ---
const filterBtn = document.getElementById("filter-btn");
const filterPanel = document.getElementById("filter-panel");
document.getElementById("filter-panel-close").addEventListener("click", () => {
  filterPanel.classList.remove("visible");
});
filterBtn.addEventListener("click", () => {
  filterPanel.classList.toggle("visible");
  // Hide detail panels when opening filters
  if (filterPanel.classList.contains("visible")) {
    txPanel.classList.remove("visible");
    blockPanel.classList.remove("visible");
  }
});

// Active filter state
const filters = {
  txTypes: new Set(
    Array.from(document.querySelectorAll(".tx-type-cb:checked")).map(
      (el) => el.value,
    ),
  ),
  currency: "",
};

// TX type checkboxes
document.querySelectorAll(".tx-type-cb").forEach((cb) => {
  cb.addEventListener("change", () => {
    if (cb.checked) filters.txTypes.add(cb.value);
    else filters.txTypes.delete(cb.value);
    updateFilterTags();
    notifyQuestEvent("filter-change", { activeTypes: [...filters.txTypes] });
  });
});

// Toggle all TX types
const toggleAllEl = document.getElementById("toggle-tx-types");
toggleAllEl.addEventListener("click", () => {
  const cbs = document.querySelectorAll(".tx-type-cb");
  const allChecked = filters.txTypes.size === cbs.length;
  cbs.forEach((cb) => {
    cb.checked = !allChecked;
    if (!allChecked) filters.txTypes.add(cb.value);
    else filters.txTypes.delete(cb.value);
  });
  toggleAllEl.textContent = allChecked ? "[all]" : "[none]";
  updateFilterTags();
});

// Currency filter
const currencyInput = document.getElementById("currency-filter");
currencyInput.addEventListener("input", () => {
  filters.currency = currencyInput.value.trim().toUpperCase();
  updateFilterTags();
});

// Network switching
document.querySelectorAll('input[name="network"]').forEach((radio) => {
  radio.addEventListener("change", async () => {
    const net = radio.value;
    const label = NETWORKS[net]?.label || net;
    infoEl.textContent = `Switching to ${label}...`;
    ledgerStatusEl.textContent = "SWITCHING...";
    ledgerStatusEl.className = "disconnected";
    updateFilterTags();
    notifyQuestEvent("network-change", { network: net });
    await xrplClient.switchNetwork(net);
  });
});

// Helper: extract currencies from a transaction
function getTxCurrencies(tx) {
  const currencies = new Set();
  const raw = tx.tx_json || tx.transaction || tx;
  // Check common amount fields
  for (const field of [
    "Amount",
    "DeliverMax",
    "SendMax",
    "TakerGets",
    "TakerPays",
    "LimitAmount",
  ]) {
    const val = raw[field];
    if (!val) continue;
    if (typeof val === "string") {
      currencies.add("XRP");
    } else if (val.currency) {
      currencies.add(val.currency.toUpperCase());
    }
  }
  if (currencies.size === 0) currencies.add("XRP"); // default
  return currencies;
}

// Check if a transaction passes the active filters
function passesTxFilter(tx) {
  const inner = tx.tx_json || tx.transaction || tx;
  const txType = inner.TransactionType || "Payment";
  if (!filters.txTypes.has(txType)) return false;
  if (filters.currency) {
    const currencies = getTxCurrencies(tx);
    if (!currencies.has(filters.currency)) return false;
  }
  return true;
}

// Block panel
const blockPanel = document.getElementById("block-panel");
const blockTitle = document.getElementById("block-title");
const blockContent = document.getElementById("block-content");
document.getElementById("block-panel-close").addEventListener("click", () => {
  blockPanel.classList.remove("visible");
});

/** Check if a stored block tx matches the current active filters */
function blockTxMatchesFilter(tx) {
  if (!filters.txTypes.has(tx.type)) return false;
  if (filters.currency) {
    // Build currencies from the stored amount
    const currencies = new Set();
    const amt = tx.amount;
    if (!amt || amt === "--") {
      currencies.add("XRP");
    } else if (typeof amt === "string") {
      currencies.add("XRP");
    } else if (amt.currency) {
      currencies.add(amt.currency.toUpperCase());
    }
    if (!currencies.has(filters.currency)) return false;
  }
  return true;
}

function hasActiveFilters() {
  return filters.txTypes.size < TOTAL_TX_TYPES || filters.currency !== "";
}

/* ── TX type descriptions & example JSONs for info bubbles ── */
const TX_TYPE_INFO = {
  Payment: { desc: "Transfer XRP or issued tokens from one account to another.", example: '{\n  "TransactionType": "Payment",\n  "Account": "rSender...",\n  "Destination": "rReceiver...",\n  "Amount": "1000000",\n  "Fee": "12"\n}' },
  OfferCreate: { desc: "Place an order on the XRPL decentralized exchange (DEX) to trade currencies.", example: '{\n  "TransactionType": "OfferCreate",\n  "TakerPays": {"currency":"USD","value":"100","issuer":"r..."},\n  "TakerGets": "50000000"\n}' },
  OfferCancel: { desc: "Cancel an existing DEX order previously placed with OfferCreate.", example: '{\n  "TransactionType": "OfferCancel",\n  "OfferSequence": 7\n}' },
  TrustSet: { desc: "Create or modify a trust line, allowing the account to hold issued tokens.", example: '{\n  "TransactionType": "TrustSet",\n  "LimitAmount": {"currency":"USD","value":"1000","issuer":"r..."}\n}' },
  AccountSet: { desc: "Modify properties and flags of the sending account (domain, email hash, etc.).", example: '{\n  "TransactionType": "AccountSet",\n  "SetFlag": 8,\n  "Domain": "6578616D706C65"\n}' },
  EscrowCreate: { desc: "Lock XRP in escrow, to be released when conditions are met.", example: '{\n  "TransactionType": "EscrowCreate",\n  "Destination": "rReceiver...",\n  "Amount": "10000000",\n  "FinishAfter": 533257958\n}' },
  EscrowFinish: { desc: "Complete an escrow and deliver the locked XRP to the destination.", example: '{\n  "TransactionType": "EscrowFinish",\n  "Owner": "rOwner...",\n  "OfferSequence": 7\n}' },
  EscrowCancel: { desc: "Cancel an expired escrow and return the XRP to the creator.", example: '{\n  "TransactionType": "EscrowCancel",\n  "Owner": "rOwner...",\n  "OfferSequence": 7\n}' },
  NFTokenMint: { desc: "Mint a new Non-Fungible Token (NFT) on the XRPL.", example: '{\n  "TransactionType": "NFTokenMint",\n  "NFTokenTaxon": 0,\n  "TransferFee": 5000,\n  "Flags": 8\n}' },
  NFTokenBurn: { desc: "Permanently destroy an NFT owned by the account.", example: '{\n  "TransactionType": "NFTokenBurn",\n  "NFTokenID": "000100001E..."\n}' },
  NFTokenCreateOffer: { desc: "Create a buy or sell offer for an NFT.", example: '{\n  "TransactionType": "NFTokenCreateOffer",\n  "NFTokenID": "000100001E...",\n  "Amount": "1000000"\n}' },
  NFTokenAcceptOffer: { desc: "Accept an existing buy or sell offer for an NFT.", example: '{\n  "TransactionType": "NFTokenAcceptOffer",\n  "NFTokenSellOffer": "AAB092..."\n}' },
  SetRegularKey: { desc: "Assign or remove a regular key pair for signing future transactions.", example: '{\n  "TransactionType": "SetRegularKey",\n  "RegularKey": "rRegular..."\n}' },
  SignerListSet: { desc: "Set up multi-signing by defining a list of signers and quorum.", example: '{\n  "TransactionType": "SignerListSet",\n  "SignerQuorum": 2,\n  "SignerEntries": [...]\n}' },
  AccountDelete: { desc: "Delete an account from the ledger and send remaining XRP to a destination.", example: '{\n  "TransactionType": "AccountDelete",\n  "Destination": "rDest..."\n}' },
  EnableAmendment: { desc: "Validator vote for or against a protocol amendment (pseudo-transaction).", example: '{\n  "TransactionType": "EnableAmendment",\n  "Amendment": "42426C4D4F1...",\n  "Flags": 65536\n}' },
  SetFee: { desc: "Record a new base transaction fee set by validators (pseudo-transaction).", example: '{\n  "TransactionType": "SetFee",\n  "BaseFee": "A",\n  "ReferenceFeeUnits": 10\n}' },
  UNLModify: { desc: "Modify the Unique Node List for negative UNL management (pseudo-transaction).", example: '{\n  "TransactionType": "UNLModify",\n  "UNLModifyDisabling": 1\n}' },
  CheckCreate: { desc: "Create a check that the destination can cash later.", example: '{\n  "TransactionType": "CheckCreate",\n  "Destination": "rDest...",\n  "SendMax": "10000000"\n}' },
  CheckCash: { desc: "Redeem a check, receiving up to the specified amount.", example: '{\n  "TransactionType": "CheckCash",\n  "CheckID": "49647F0D748DC...",\n  "Amount": "10000000"\n}' },
  DepositPreauth: { desc: "Pre-authorize an account to deliver payments to this account.", example: '{\n  "TransactionType": "DepositPreauth",\n  "Authorize": "rAuthorized..."\n}' },
  AMMCreate: { desc: "Create an Automated Market Maker (AMM) instance for a token pair.", example: '{\n  "TransactionType": "AMMCreate",\n  "Amount": "10000000",\n  "Amount2": {"currency":"USD","value":"100","issuer":"r..."}\n}' },
  AMMDeposit: { desc: "Deposit assets into an existing AMM pool.", example: '{\n  "TransactionType": "AMMDeposit",\n  "Asset": {"currency":"XRP"},\n  "Amount": "5000000"\n}' },
  AMMWithdraw: { desc: "Withdraw assets from an AMM pool.", example: '{\n  "TransactionType": "AMMWithdraw",\n  "Asset": {"currency":"XRP"},\n  "Amount": "5000000"\n}' },
  Clawback: { desc: "Claw back issued tokens from a holder (issuer only).", example: '{\n  "TransactionType": "Clawback",\n  "Amount": {"currency":"USD","value":"50","issuer":"r..."}\n}' },
};

function escapeHtml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function formatTxValue(key, val) {
  if (val === undefined || val === null) return String(val);
  if (typeof val === "object") {
    if (val.currency) return `${val.value} ${val.currency}`;
    return JSON.stringify(val, null, 1);
  }
  if ((key === "Amount" || key === "DeliverMax" || key === "Fee" || key === "SendMax") && /^\d+$/.test(val)) {
    return `${(parseInt(val) / 1e6).toFixed(6)} XRP (${val} drops)`;
  }
  return String(val);
}

setOnBlockClick((data) => {
  blockTitle.textContent = `LEDGER #${data.ledger_index}`;

  const allTxs = data.transactions;
  const matched = allTxs.filter(blockTxMatchesFilter);
  const other = allTxs.filter((tx) => !blockTxMatchesFilter(tx));
  const showFiltered = hasActiveFilters() && other.length > 0;

  let html = `
    <div class="field"><span class="label">Transactions:</span> ${data.txn_count}</div>
    <div class="field"><span class="label">Dominant Type:</span> ${data.dominantType}</div>
  `;

  function renderTxSection(txs, label, limit) {
    if (txs.length === 0) return "";
    let out = "";
    const typeSummary = {};
    for (const tx of txs) {
      typeSummary[tx.type] = (typeSummary[tx.type] || 0) + 1;
    }
    out += `<div class="tx-list"><div class="field"><span class="label">${label} (${txs.length}):</span></div>`;
    for (const [type, count] of Object.entries(typeSummary)) {
      const color = TX_COLORS[type] || DEFAULT_COLOR;
      const hex = "#" + color.getHexString();
      const info = TX_TYPE_INFO[type];
      const infoBubble = info
        ? `<span class="tx-type-info-btn">ⓘ<span class="tx-type-tooltip"><div class="tooltip-title">${escapeHtml(type)}</div><div class="tooltip-desc">${escapeHtml(info.desc)}</div><div class="tooltip-json-label">EXAMPLE JSON</div><pre>${escapeHtml(info.example)}</pre></span></span>`
        : "";
      out += `<div class="field" style="color:${hex}">  ${escapeHtml(type)}: ${count} ${infoBubble}</div>`;
    }
    const shown = txs.slice(0, limit);
    for (const tx of shown) {
      const color = TX_COLORS[tx.type] || DEFAULT_COLOR;
      const hex = "#" + color.getHexString();
      const shortHash = tx.hash.substring(0, 12) + "...";
      const shortAccount = tx.account.substring(0, 10) + "...";
      const ownClass = tx.ownTag ? " own-tx" : "";
      const ownLabel = tx.ownTag === "alice"
        ? '<span class="own-label alice-own">Alice</span>'
        : tx.ownTag === "bob"
        ? '<span class="own-label bob-own">Bob</span>'
        : "";

      // Build detail rows from raw TX JSON
      const skipKeys = new Set(["TransactionType", "hash", "Hash"]);
      let detailRows = "";
      if (tx.raw) {
        for (const [k, v] of Object.entries(tx.raw)) {
          if (skipKeys.has(k)) continue;
          const isAmount = ["Amount", "DeliverMax", "Fee", "SendMax", "TakerPays", "TakerGets"].includes(k);
          const valClass = isAmount ? " amount-val" : "";
          const formatted = formatTxValue(k, v);
          detailRows += `<div class="tx-detail-row"><span class="detail-key">${escapeHtml(k)}</span><span class="detail-val${valClass}">${escapeHtml(formatted)}</span></div>`;
        }
      }

      out += `<div class="tx-item${ownClass}" style="border-color:${hex}">
        <span class="tx-expand-arrow">▸</span>
        <div><span class="label">Type:</span> <span style="color:${hex}">${escapeHtml(tx.type)}</span>${ownLabel}</div>
        <div><span class="label">Hash:</span> ${escapeHtml(shortHash)}</div>
        <div><span class="label">Account:</span> ${escapeHtml(shortAccount)}</div>
        <div class="tx-detail">${detailRows}</div>
      </div>`;
    }
    if (txs.length > limit) {
      out += `<div class="field">... and ${txs.length - limit} more</div>`;
    }
    out += "</div>";
    return out;
  }

  if (showFiltered) {
    html += renderTxSection(matched, "Matching Filters", 15);
    html += renderTxSection(other, "Other TXs", 10);
  } else {
    html += renderTxSection(allTxs, "Captured TXs", 20);
  }

  blockContent.innerHTML = html;

  // Click-to-expand individual TX items
  blockContent.querySelectorAll(".tx-item").forEach((item) => {
    item.addEventListener("click", () => item.classList.toggle("expanded"));
  });

  blockPanel.classList.add("visible");
  notifyQuestEvent("block-click", data);

  // "Enter City" button at top of block panel
  const enterBtn = document.createElement("button");
  enterBtn.className = "ui-btn";
  enterBtn.style.cssText = "margin-bottom:10px;width:100%;pointer-events:all;";
  enterBtn.textContent = "\uD83C\uDFD9 ENTER CITY VIEW";
  enterBtn.addEventListener("click", () => {
    blockPanel.classList.remove("visible");
    enterCity(data, camera, controls);
  });
  blockContent.insertBefore(enterBtn, blockContent.firstChild);
});

// UI refs
const infoEl = document.getElementById("info");
const ledgerStatusEl = document.getElementById("ledger-status");
const ledgerIndexEl = document.getElementById("ledger-index");
const txCountEl = document.getElementById("tx-count");
const netLabelEl = document.getElementById("net-label");
const filterTagsEl = document.getElementById("filter-tags");

// Total TX types count for "all" detection
const TOTAL_TX_TYPES = document.querySelectorAll(".tx-type-cb").length;

function updateFilterTags() {
  let html = "";
  // Network tag
  const checkedNet = document.querySelector('input[name="network"]:checked');
  const netKey = checkedNet?.value || "mainnet";
  const netName = NETWORKS[netKey]?.label || "Mainnet";
  netLabelEl.textContent = netName.toUpperCase();
  html += `<span class="filter-tag tag-net">${netName}</span>`;

  // Currency tag
  if (filters.currency) {
    html += `<span class="filter-tag tag-currency">${filters.currency}</span>`;
  }

  // TX type tags — show excluded types if few are off, or count if many are off
  const offCount = TOTAL_TX_TYPES - filters.txTypes.size;
  if (offCount === 0) {
    // all on — no tag needed
  } else if (filters.txTypes.size === 0) {
    html += `<span class="filter-tag tag-off">ALL TYPES OFF</span>`;
  } else if (offCount <= 4) {
    // Show which types are excluded
    const allCbs = document.querySelectorAll(".tx-type-cb");
    allCbs.forEach((cb) => {
      if (!cb.checked) {
        html += `<span class="filter-tag tag-off">−${cb.value}</span>`;
      }
    });
  } else {
    html += `<span class="filter-tag">${filters.txTypes.size}/${TOTAL_TX_TYPES} types</span>`;
  }

  filterTagsEl.innerHTML = html;
}

// Run once on init
updateFilterTags();

// XRPL client - read only
const xrplClient = new XRPLClient();

/* ═══════════════════════════════════════════════════════════════════════════
   CITY BLOCK NAVIGATION — prev / next arrows + search
   ═══════════════════════════════════════════════════════════════════════════ */
const cityPrevBtn       = document.getElementById("city-prev-block");
const cityNextBtn       = document.getElementById("city-next-block");
const citySearchInput   = document.getElementById("city-search-input");
const citySearchGo      = document.getElementById("city-search-go");
const citySearchStatus  = document.getElementById("city-search-status");

let _cityNavBusy = false;

/** Convert raw ledger response to the blockData format CityView expects */
function ledgerToBlockData(ledger) {
  const txs = (ledger.transactions || []).map((raw) => {
    const inner = typeof raw === "object" ? (raw.tx_json || raw.tx || raw) : {};
    const txType = inner.TransactionType || "Payment";
    return {
      type:        txType,
      hash:        raw.hash || inner.hash || inner.Hash || "unknown",
      account:     inner.Account || "unknown",
      destination: inner.Destination || "",
      amount:      inner.Amount || inner.DeliverMax || "--",
      fee:         inner.Fee || "12",
      raw:         inner,
      ownTag:      interact.getOwnTag({ tx_json: inner }),
    };
  });
  const typeCounts = {};
  for (const tx of txs) typeCounts[tx.type] = (typeCounts[tx.type] || 0) + 1;
  let dominantType = "Payment", maxC = 0;
  for (const [t, c] of Object.entries(typeCounts)) { if (c > maxC) { dominantType = t; maxC = c; } }

  return {
    ledger_index: ledger.ledger_index,
    txn_count:    txs.length,
    close_time:   ledger.close_time,
    transactions: txs,
    dominantType,
  };
}

/** Navigate to an adjacent block */
async function navigateCityBlock(delta) {
  if (_cityNavBusy || !_currentCityBlock) return;
  const targetIdx = _currentCityBlock.ledger_index + delta;
  if (targetIdx < 1) return;
  _cityNavBusy = true;
  const btn = delta < 0 ? cityPrevBtn : cityNextBtn;
  btn.classList.add("loading");
  citySearchStatus.textContent = "";
  try {
    const ledger = await xrplClient.getLedger(targetIdx);
    if (!ledger) throw new Error("Ledger not found");
    const blockData = ledgerToBlockData(ledger);
    _currentCityBlock = blockData;
    updateCityInfo(blockData);
    cityView.close();
    cityView.open(blockData);
    notifyQuestEvent("city-nav");
    notifyQuestEvent("city-block-loaded", { txCount: blockData.txn_count });
  } catch (err) {
    console.error("Block nav error:", err);
    citySearchStatus.textContent = `Ledger #${targetIdx} not available`;
    setTimeout(() => { citySearchStatus.textContent = ""; }, 3000);
  }
  btn.classList.remove("loading");
  _cityNavBusy = false;
}

cityPrevBtn.addEventListener("click", () => navigateCityBlock(-1));
cityNextBtn.addEventListener("click", () => navigateCityBlock(1));

/** Search for a specific block from city view */
async function citySearch() {
  const val = citySearchInput.value.trim();
  if (!val || _cityNavBusy) return;
  _cityNavBusy = true;
  citySearchStatus.textContent = "";

  try {
    let targetIdx;
    // Pure number → ledger index
    if (/^\d+$/.test(val)) {
      targetIdx = parseInt(val, 10);
    } else {
      // Try date
      let dateStr = val;
      if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) dateStr += "T00:00:00";
      const date = new Date(dateStr);
      if (isNaN(date.getTime())) {
        citySearchStatus.textContent = "Invalid format";
        _cityNavBusy = false;
        return;
      }
      if (date > new Date()) {
        citySearchStatus.textContent = "Future date";
        _cityNavBusy = false;
        return;
      }
      citySearchStatus.textContent = "Searching...";
      targetIdx = await xrplClient.ledgerIndexForDate(date);
    }

    citySearchStatus.textContent = "Loading...";
    const ledger = await xrplClient.getLedger(targetIdx);
    if (!ledger) throw new Error("Not found");
    const blockData = ledgerToBlockData(ledger);
    _currentCityBlock = blockData;
    updateCityInfo(blockData);
    cityView.close();
    cityView.open(blockData);
    notifyQuestEvent("city-block-loaded", { txCount: blockData.txn_count });
    citySearchStatus.textContent = "";
    citySearchInput.value = "";
  } catch (err) {
    console.error("City search error:", err);
    citySearchStatus.textContent = "Not found";
    setTimeout(() => { citySearchStatus.textContent = ""; }, 3000);
  }
  _cityNavBusy = false;
}

citySearchGo.addEventListener("click", citySearch);
citySearchInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") citySearch();
});

// ========= HISTORY MODAL =========
const historyBtn = document.getElementById("history-btn");
const historyBackdrop = document.getElementById("history-backdrop");
const historyModal = document.getElementById("history-modal");
const historyClose = document.getElementById("history-close");
const historyInput = document.getElementById("history-input");
const historyGo = document.getElementById("history-go");
const historyStatus = document.getElementById("history-status");
const historyList = document.getElementById("history-list");
const historyLoading = document.getElementById("history-loading");

let historyOpen = false;
let historyHighestIndex = null; // newest loaded (top of list)
let historyLowestIndex = null; // oldest loaded (bottom of list)
let historySelectedIndex = null;
let historyFetchingUp = false;
let historyFetchingDown = false;

function rippleTimeToStr(t) {
  const d = new Date((t + RIPPLE_EPOCH) * 1000);
  const pad = (n) => String(n).padStart(2, "0");
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
    `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
  );
}

function openHistory() {
  if (historyOpen) return;
  historyOpen = true;
  historyBackdrop.classList.add("active");
  historyModal.classList.add("active");
  // If list is empty, load current ledgers
  if (historyList.children.length === 0) {
    const latestMatch = ledgerIndexEl.textContent.match(/#(\d+)/);
    if (latestMatch) {
      const idx = parseInt(latestMatch[1], 10);
      loadLedgersAround(idx);
    }
  }
}

function closeHistory() {
  if (!historyOpen) return;
  historyModal.classList.remove("active");
  historyBackdrop.classList.remove("active");
  historyOpen = false;
}

historyBtn.addEventListener("click", openHistory);
historyClose.addEventListener("click", closeHistory);
historyBackdrop.addEventListener("click", (e) => {
  if (e.target === historyBackdrop) closeHistory();
});
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && historyOpen) closeHistory();
});

/** Render a single ledger card element */
function renderLedgerCard(ledger, highlight = false) {
  const el = document.createElement("div");
  el.className = "history-ledger";
  el.dataset.ledgerIndex = ledger.ledger_index;
  if (highlight) el.classList.add("selected");

  const txs = ledger.transactions || [];
  const dateStr = ledger.close_time
    ? rippleTimeToStr(ledger.close_time)
    : "Unknown";

  el.innerHTML = `
    <div class="ledger-head">
      <span class="ledger-idx">LEDGER #${ledger.ledger_index}</span>
      <span class="ledger-date">${dateStr}</span>
    </div>
    <div class="ledger-txcount">${txs.length} transaction${txs.length !== 1 ? "s" : ""}</div>
    <div class="tx-details"></div>
  `;

  el.addEventListener("click", () => {
    const isExpanded = el.classList.contains("expanded");
    if (isExpanded) {
      el.classList.remove("expanded");
      return;
    }
    el.classList.add("expanded");
    const detailsEl = el.querySelector(".tx-details");
    if (detailsEl.children.length > 0) return;

    if (txs.length === 0) {
      detailsEl.innerHTML =
        '<div style="color:#6699aa;font-size:10px;">No transactions in this ledger</div>';
      return;
    }

    let html = "";
    const shown = txs.slice(0, 50);
    for (const raw of shown) {
      const inner = typeof raw === "object" ? raw.tx_json || raw.tx || raw : {};
      const txType = inner.TransactionType || "Unknown";
      const color = TX_COLORS[txType] || DEFAULT_COLOR;
      const hex = "#" + color.getHexString();
      const hash = (raw.hash || inner.hash || "--").substring(0, 16) + "...";
      const account = (inner.Account || "--").substring(0, 14) + "...";
      const dest = inner.Destination
        ? inner.Destination.substring(0, 14) + "..."
        : "";
      const amt = inner.Amount || inner.DeliverMax || "";
      let amtStr = "";
      if (typeof amt === "string" && amt !== "--" && amt) {
        amtStr = (parseInt(amt, 10) / 1_000_000).toFixed(2) + " XRP";
      } else if (amt && amt.value) {
        amtStr = amt.value + " " + amt.currency;
      }
      html += `<div class="tx-row">
        <span class="tx-type" style="color:${hex}">${txType}</span>
        <span class="tx-hash">${hash}</span>
        <span class="tx-acct">${account}</span>
        ${dest ? `<span class="tx-acct">${dest}</span>` : ""}
        ${amtStr ? `<span style="color:#aaddcc">${amtStr}</span>` : ""}
      </div>`;
    }
    if (txs.length > 50) {
      html += `<div style="color:#6699aa;padding:4px;font-size:10px;">... and ${txs.length - 50} more</div>`;
    }
    detailsEl.innerHTML = html;
  });

  return el;
}

/** Fetch a batch of ledgers and insert them into the list.
 *  position: "top" = prepend (newer), "bottom" = append (older), "replace" = clear and center */
async function fetchAndInsert(centerIdx, count, position) {
  historyLoading.classList.add("active");
  historyStatus.textContent = "Fetching...";
  try {
    const ledgers = await xrplClient.getLedgerRange(centerIdx, count);
    if (ledgers.length === 0) {
      historyStatus.textContent = "No ledgers found";
      historyLoading.classList.remove("active");
      return;
    }
    // Sort descending (newest first)
    ledgers.sort((a, b) => b.ledger_index - a.ledger_index);

    // Deduplicate against what's already in the list
    const existing = new Set(
      Array.from(historyList.querySelectorAll(".history-ledger")).map(
        (el) => el.dataset.ledgerIndex,
      ),
    );

    const fragment = document.createDocumentFragment();
    for (const ledger of ledgers) {
      if (existing.has(String(ledger.ledger_index))) continue;
      const isSelected = ledger.ledger_index === historySelectedIndex;
      const card = renderLedgerCard(ledger, isSelected);
      fragment.appendChild(card);

      if (!historyHighestIndex || ledger.ledger_index > historyHighestIndex) {
        historyHighestIndex = ledger.ledger_index;
      }
      if (!historyLowestIndex || ledger.ledger_index < historyLowestIndex) {
        historyLowestIndex = ledger.ledger_index;
      }
    }

    if (position === "replace") {
      historyList.innerHTML = "";
      historyHighestIndex = null;
      historyLowestIndex = null;
      for (const ledger of ledgers) {
        if (!historyHighestIndex || ledger.ledger_index > historyHighestIndex)
          historyHighestIndex = ledger.ledger_index;
        if (!historyLowestIndex || ledger.ledger_index < historyLowestIndex)
          historyLowestIndex = ledger.ledger_index;
      }
      // Re-render all since we cleared
      for (const ledger of ledgers) {
        const isSelected = ledger.ledger_index === historySelectedIndex;
        historyList.appendChild(renderLedgerCard(ledger, isSelected));
      }
    } else if (position === "top") {
      const scrollHeightBefore = historyList.scrollHeight;
      historyList.prepend(fragment);
      // Preserve scroll position after prepending
      historyList.scrollTop += historyList.scrollHeight - scrollHeightBefore;
    } else {
      historyList.appendChild(fragment);
    }

    historyStatus.textContent = "";
  } catch (err) {
    console.error("History fetch error:", err);
    historyStatus.textContent = "Error fetching ledgers";
  }
  historyLoading.classList.remove("active");
}

/** Load ledgers around a target index, highlight it, scroll to center */
async function loadLedgersAround(targetIdx, highlight = false) {
  historySelectedIndex = highlight ? targetIdx : null;
  await fetchAndInsert(targetIdx, 15, "replace");
  // Scroll to the selected card
  if (highlight) {
    requestAnimationFrame(() => {
      const sel = historyList.querySelector(".history-ledger.selected");
      if (sel) sel.scrollIntoView({ block: "center", behavior: "instant" });
    });
  }
}

/** Infinite scroll — both directions */
historyList.addEventListener("scroll", async () => {
  const { scrollTop, scrollHeight, clientHeight } = historyList;

  // Scroll near bottom → load older (lower index)
  if (
    scrollHeight - scrollTop - clientHeight < 100 &&
    !historyFetchingDown &&
    historyLowestIndex
  ) {
    historyFetchingDown = true;
    await fetchAndInsert(historyLowestIndex - 5, 10, "bottom");
    historyFetchingDown = false;
  }

  // Scroll near top → load newer (higher index)
  if (scrollTop < 100 && !historyFetchingUp && historyHighestIndex) {
    historyFetchingUp = true;
    await fetchAndInsert(historyHighestIndex + 5, 10, "top");
    historyFetchingUp = false;
  }
});

/** Search handler */
historyGo.addEventListener("click", async () => {
  const val = historyInput.value.trim();
  if (!val) return;

  // Pure number → ledger index
  if (/^\d+$/.test(val)) {
    const idx = parseInt(val, 10);
    if (idx > 0) {
      await loadLedgersAround(idx, true);
      notifyQuestEvent("history-search");
    }
    return;
  }

  // Try date/time — append T00:00:00 to date-only strings so JS parses as local time, not UTC
  let dateStr = val;
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) dateStr += "T00:00:00";
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) {
    historyStatus.textContent =
      "Invalid format — use YYYY-MM-DD or YYYY-MM-DD HH:MM";
    return;
  }
  if (date > new Date()) {
    historyStatus.textContent = "Cannot search the future";
    return;
  }

  historyStatus.textContent = "Searching for ledger at that date...";
  try {
    const idx = await xrplClient.ledgerIndexForDate(date);
    await loadLedgersAround(idx, true);
    notifyQuestEvent("history-search");
  } catch (err) {
    console.error("Date lookup error:", err);
    historyStatus.textContent = "Failed to find ledger for that date";
  }
});

historyInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") historyGo.click();
});

xrplClient.on("connected", () => {
  ledgerStatusEl.textContent = "CONNECTED";
  ledgerStatusEl.className = "connected";
  // Show current network
  const checkedNet = document.querySelector('input[name="network"]:checked');
  const label = NETWORKS[checkedNet?.value]?.label || "Mainnet";
  infoEl.textContent = `XRPL ${label} connected`;
});

xrplClient.on("disconnected", () => {
  ledgerStatusEl.textContent = "DISCONNECTED";
  ledgerStatusEl.className = "disconnected";
});

xrplClient.on("ledger", (ledger) => {
  ledgerIndexEl.textContent = `LEDGER #${ledger.ledger_index}`;
  txCountEl.textContent = `TX: ${ledger.txn_count ?? "--"}`;

  // The initial server_info emit has no txn_count — skip block creation for it
  // so it doesn't steal pending transactions from the first real ledger close.
  if (ledger.txn_count == null) return;

  // Notify tutorial of new ledger
  notifyLedger();
  notifyQuestEvent("ledger", ledger);

  // Snapshot pending txs now, but delay block creation until all laser
  // animations for this ledger have completed (LASER_LIFETIME = 2000ms + buffer).
  const pendingSnapshot = ledgerBlocks.snapshotPending();
  setTimeout(() => {
    ledgerBlocks.createBlock(
      ledger,
      blockchainRing.getHeadAngle(),
      blockchainRing.progress,
      pendingSnapshot,
    );
  }, 2200);
});

// ── Interact module (must be created before xrplClient.connect fires events) ─
const interact = new XRPLInteract();

// Fire a laser for each incoming transaction + accumulate for next block
xrplClient.on("transaction", (tx) => {
  if (!passesTxFilter(tx)) return;
  const inner = tx.tx_json || tx.transaction || tx;
  const txType = inner.TransactionType || "Payment";
  const isOwn = interact.isOwnTx(tx);
  const ownTag = interact.getOwnTag(tx);
  txLasers.fire(blockchainRing.headWorldPos, txType, tx, isOwn);
  ledgerBlocks.addTransaction(tx, ownTag);
  notifyQuestEvent("transaction", tx);
});

// Start
animate();
xrplClient.connect();

/* ═══════════════════════════════════════════════════════════════════════════
   LANDING PAGE
   ═══════════════════════════════════════════════════════════════════════════ */
const landingEl = document.getElementById("landing");
let _landingActive = true;

// Disable orbit controls and camera follow while landing is shown
controls.enabled = false;
setCameraLocked(false);

/** Reveal all globe UI elements */
function showGlobeUI() {
  document.querySelectorAll(".globe-ui-hidden").forEach(el => {
    el.classList.remove("globe-ui-hidden");
  });
}

/** Dismiss landing page + zoom camera into the globe */
async function dismissLanding() {
  if (!_landingActive) return;
  _landingActive = false;

  // Push globe route to history (preserves '/' so back button works)
  if (window.location.hash !== "#app") {
    history.pushState(null, "", "/#app");
  }

  // Fade out landing
  landingEl.classList.add("hidden");

  // Zoom camera from far (8) to normal orbit over 2s
  const targetPos = new THREE.Vector3(0, 0.15, 4.5);
  const targetLook = new THREE.Vector3(0, 0, 0);
  controls.enabled = false;
  await tweenCamera(camera, controls, targetPos, targetLook, 2000, "easeInOutCubic");

  // Enable controls + camera follow + show UI
  controls.enabled = true;
  setCameraLocked(true);
  showGlobeUI();

  // Remove landing from DOM after fade
  setTimeout(() => { landingEl.remove(); }, 800);
}

/** Dismiss landing and immediately start the demo */
async function dismissLandingAndDemo() {
  if (!_landingActive) return;
  _landingActive = false;

  if (window.location.hash !== "#app") {
    history.pushState(null, "", "/#app");
  }
  landingEl.classList.add("hidden");

  const targetPos = new THREE.Vector3(0, 0.15, 4.5);
  const targetLook = new THREE.Vector3(0, 0, 0);
  controls.enabled = false;
  await tweenCamera(camera, controls, targetPos, targetLook, 1800, "easeInOutCubic");

  controls.enabled = true;
  setCameraLocked(true);
  showGlobeUI();
  setTimeout(() => { landingEl.remove(); }, 800);

  // Start demo tutorial
  openTutorial();
}

// ── Auth guard — only logged-in users can enter the globe ────────────────────
let _pendingEntry = null;

function guardedEnter(action) {
  if (api.isLoggedIn) {
    action();
  } else {
    _pendingEntry = action;
    openModal("login");
  }
}

// Execute pending entry as soon as the user authenticates
window.addEventListener("auth-change", (e) => {
  if (e.detail?.user && _pendingEntry) {
    const action = _pendingEntry;
    _pendingEntry = null;
    action();
  }
});

document.getElementById("landing-start").addEventListener("click", () => guardedEnter(dismissLanding));
document.getElementById("landing-demo").addEventListener("click",  () => guardedEnter(dismissLandingAndDemo));

// Auto-enter globe on reload if the user was already on /#app
if (window.location.hash === "#app") {
  api.init().then(() => {
    if (api.isLoggedIn) {
      dismissLanding();
    } else {
      // Not logged in — clear hash and show landing with auth prompt
      history.replaceState(null, "", "/");
      openModal("login");
    }
  });
}

// ========= PLANET VIEW INFO BUBBLES =========
const PLANET_INFO = {
  app: "XRPL Visualizer displays the XRP Ledger in real-time 3D. Watch transactions fly as glowing arcs, see ledger blocks form on the blockchain ring, and dive into City View for a detailed look inside each block.",
  network: "The XRPL network you're connected to. Mainnet is the real, live blockchain. Testnet and Devnet are testing environments with no real value.",
  "tx-count": "Number of transactions in the latest closed ledger. The XRPL processes thousands of transactions every few seconds.",
};

const planetBubble = document.getElementById("planet-info-bubble");

document.addEventListener("mouseenter", (e) => {
  if (!(e.target instanceof Element)) return;
  const icon = e.target.closest("[data-planet-info]");
  if (!icon || !planetBubble) return;
  const key = icon.dataset.planetInfo;
  const text = PLANET_INFO[key];
  if (!text) return;

  planetBubble.textContent = text;
  planetBubble.style.display = "block";
  const r = icon.getBoundingClientRect();
  let left = r.right + 8;
  let top = r.top - 4;
  // If it overflows the right edge, flip left
  if (left + 260 > window.innerWidth) left = r.left - 268;
  if (top + 60 > window.innerHeight) top = window.innerHeight - 70;
  if (top < 8) top = 8;
  planetBubble.style.left = left + "px";
  planetBubble.style.top = top + "px";
}, true);

document.addEventListener("mouseleave", (e) => {
  if (!(e.target instanceof Element)) return;
  if (e.target.closest("[data-planet-info]") && planetBubble) {
    planetBubble.style.display = "none";
  }
}, true);

// ========= DEMO / ONBOARDING =========
initTutorial({
  camera,
  controls,
  earth,
  blockchainRing,
  txLasers,
  ledgerBlocks,
  setPaused,
  isPaused,
  lockCamera,
  cityView,
});

document.getElementById("demo-btn").addEventListener("click", () => {
  openTutorial();
});

// ========= QUEST SYSTEM =========
initQuestSystem(api);

// ========= INTERACT PANEL (Dual Profiles) =========
// (interact was created earlier, before xrplClient.connect)

const interactBtn   = document.getElementById("interact-btn");
const interactPanel = document.getElementById("interact-panel");
const interactClose = document.getElementById("interact-panel-close");
const interactConn  = document.getElementById("interact-connect-btn");
const preConnect    = document.getElementById("interact-pre-connect");
const postConnect   = document.getElementById("interact-connected");

let _interactOpen = false;
function toggleInteractPanel(force) {
  _interactOpen = force !== undefined ? force : !_interactOpen;
  interactPanel.classList.toggle("visible", _interactOpen);
}
interactBtn.addEventListener("click", () => toggleInteractPanel());
interactClose.addEventListener("click", () => toggleInteractPanel(false));

// ── Wire each profile (Alice=a, Bob=b) ──
function wireProfile(profile, suffix) {
  const statusDot = document.getElementById(`status-dot-${suffix}`);
  const statusTxt = document.getElementById(`status-text-${suffix}`);
  const addressEl = document.getElementById(`address-${suffix}`);
  const balanceEl = document.getElementById(`balance-${suffix}`);
  const txLogEl   = document.getElementById(`tx-log-${suffix}`);
  const destInput = document.getElementById(`pay-dest-${suffix}`);
  const amtInput  = document.getElementById(`pay-amount-${suffix}`);
  const resetBtn  = document.getElementById(`reset-${suffix}`);

  // Store defaults after wallet is ready
  let defaultDest = "";
  const defaultAmount = "10";

  profile.on("status", (msg) => {
    statusTxt.textContent = msg;
    if (msg.includes("Ready") || msg.includes("Validated")) {
      statusDot.classList.add("ready");
    }
  });

  profile.on("wallet-ready", ({ address, balance }) => {
    addressEl.textContent = address;
    balanceEl.textContent = `${balance} XRP`;
    // Pre-fill destination with the other profile's address
    const other = interact.otherProfile(profile);
    defaultDest = other.address;
    destInput.value = defaultDest;
  });

  profile.on("balance", (bal) => {
    balanceEl.textContent = `${bal} XRP`;
  });

  profile.on("tx-update", (entry) => {
    const empty = txLogEl.querySelector(".tx-log-empty");
    if (empty) empty.remove();
    const existingId = `tx-${suffix}-${entry.time}`;
    const existing = document.getElementById(existingId);
    if (existing) existing.remove();

    const el = document.createElement("div");
    el.id = existingId;
    el.className = `interact-tx-entry ${entry.status === "validated" ? "validated" : entry.status.startsWith("failed") || entry.status.startsWith("error") ? "failed" : ""}`;
    el.innerHTML = `
      <span class="tx-entry-type">${entry.type}</span>
      <span class="tx-entry-status">${entry.status}</span>
      <div class="tx-entry-label">${entry.label}</div>
      ${entry.hash ? `<div class="tx-entry-hash" title="${entry.hash}">${entry.hash.slice(0, 12)}...</div>` : ""}
    `;
    txLogEl.prepend(el);
  });

  // Reset to defaults
  resetBtn.addEventListener("click", () => {
    destInput.value = defaultDest;
    amtInput.value = defaultAmount;
  });

  // Send payment (uses the editable dest field)
  document.getElementById(`pay-send-${suffix}`).addEventListener("click", async () => {
    const dest = destInput.value.trim();
    const amount = amtInput.value.trim();
    if (!dest || !amount) return;
    try { await interact.sendPayment(profile, dest, amount); } catch {}
  });
}

wireProfile(interact.profileA, "a");
wireProfile(interact.profileB, "b");

// Connect both wallets
interactConn.addEventListener("click", async () => {
  interactConn.disabled = true;
  interactConn.textContent = "Connecting...";
  try {
    await interact.init();
    preConnect.style.display = "none";
    postConnect.style.display = "block";
    interactBtn.classList.add("connected");
  } catch {
    interactConn.disabled = false;
    interactConn.textContent = "⚡ Retry Connection";
  }
});
