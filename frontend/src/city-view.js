import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { TX_COLORS, DEFAULT_COLOR } from "./tx-lasers.js";

/* ═══════════════════════════════════════════════════════════════════════════
   CONSTANTS
   ═══════════════════════════════════════════════════════════════════════════ */
const CELL       = 14;
const GAP        = 1.5;
const FULL       = CELL + GAP;
const MIN_H      = 12;
const MAX_H      = 110;
const BUILD_DUR  = 2.0;
const FILTER_DUR = 0.45;

/* ═══════════════════════════════════════════════════════════════════════════
   AMOUNT HELPERS
   ═══════════════════════════════════════════════════════════════════════════ */
function amtDrops(a) {
  if (!a || a === "--") return 0;
  if (typeof a === "string") return Math.max(0, parseInt(a, 10) || 0);
  if (a.value != null) {
    const v = parseFloat(a.value);
    return isFinite(v) ? Math.abs(v) * 1e6 : 0;
  }
  return 0;
}

/** For fee-only TX types, use thr fee as a building-height proxy */
function effectiveDrops(tx) {
  const d = amtDrops(tx.amount);
  if (d > 0) return d;
  const f = parseInt(tx.fee, 10);
  return isFinite(f) && f > 0 ? f : 12;
}

function dropsT(d) {
  if (d <= 0) return 0;
  return Math.min(1, Math.max(0, (Math.log10(Math.max(d, 1000)) - 3) / 9));
}

function esc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function fmtAmount(a) {
  if (!a || a === "--") return "—";
  if (typeof a === "string") {
    const d = parseInt(a, 10);
    if (!isFinite(d)) return "—";
    return (d / 1e6).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 6 }) + " XRP";
  }
  if (a.value != null && a.currency) {
    const v = parseFloat(a.value);
    if (!isFinite(v)) return esc(a.currency);
    return v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 6 }) + " " + esc(a.currency);
  }
  return "—";
}

function fmtFee(fee) {
  if (!fee || fee === "--") return "—";
  const d = parseInt(fee, 10);
  if (!isFinite(d)) return "—";
  return (d / 1e6).toFixed(6) + " XRP (" + d.toLocaleString() + " drops)";
}

function fmtDropsShort(d) {
  if (d <= 0) return "0";
  const xrp = d / 1e6;
  if (xrp >= 1e6) return (xrp / 1e6).toFixed(1) + "M";
  if (xrp >= 1e3) return (xrp / 1e3).toFixed(1) + "K";
  return xrp.toFixed(2);
}

/* ═══════════════════════════════════════════════════════════════════════════
   TX TYPE KNOWLEDGE BASE
   ═══════════════════════════════════════════════════════════════════════════ */
const TX_DESCRIPTIONS = {
  Payment:              "Transfers XRP or issued tokens from one account to another. The most common transaction on the XRPL.",
  OfferCreate:          "Places a trade order on the XRPL's built-in decentralized exchange (DEX) to buy or sell tokens.",
  OfferCancel:          "Cancels an existing trade order previously placed on the DEX.",
  TrustSet:             "Creates or modifies a trust line, which authorizes an account to hold a specific issued token.",
  AccountSet:           "Modifies properties of the sending account, such as email hash, domain, or flags like RequireAuth.",
  NFTokenMint:          "Creates (mints) a new non-fungible token (NFT) on the XRPL.",
  NFTokenBurn:          "Permanently destroys an NFT, removing it from the ledger.",
  NFTokenCreateOffer:   "Creates a buy or sell offer for an NFT on the XRPL's native NFT marketplace.",
  NFTokenAcceptOffer:   "Accepts an existing buy or sell offer for an NFT, completing the trade.",
  URITokenMint:         "Mints a URI token — an NFT variant that includes an on-ledger URI pointing to metadata.",
  EscrowCreate:         "Locks XRP in escrow with time-based or crypto-condition release requirements.",
  EscrowFinish:         "Completes an escrow, releasing the locked XRP to the destination once conditions are met.",
  EscrowCancel:         "Cancels an expired or unfinished escrow, returning the XRP to the original sender.",
  CheckCreate:          "Creates a deferred payment (check) that the destination can cash later.",
  CheckCash:            "Cashes a check, receiving the XRP or token payment from the check creator.",
  CheckCancel:          "Cancels an outstanding check before it has been cashed.",
  PaymentChannelCreate: "Opens a payment channel for fast, off-ledger micro-payments between two accounts.",
  PaymentChannelClaim:  "Claims XRP from a payment channel using a signed authorization from the channel owner.",
  PaymentChannelFund:   "Adds more XRP to an existing payment channel, extending its capacity.",
  AMMCreate:            "Creates a new Automated Market Maker (AMM) pool for a token pair on the DEX.",
  AMMDeposit:           "Deposits tokens into an existing AMM pool in exchange for LP tokens.",
  AMMWithdraw:          "Withdraws tokens from an AMM pool by redeeming LP tokens.",
  AMMVote:              "Votes on the trading fee for an AMM pool. LPs with larger stakes have more voting power.",
  SetRegularKey:        "Assigns a secondary key pair (regular key) that can authorize future transactions for the account.",
  SignerListSet:        "Configures multi-signing for an account by setting a list of authorized signer addresses and weights.",
  DepositPreauth:       "Pre-authorizes a specific account to send payments, useful when the account requires deposit authorization.",
  Clawback:             "Allows a token issuer to claw back (reclaim) tokens from a holder's account.",
};

/** TX types that typically carry no direct Amount field */
const TX_NO_AMOUNT = new Set([
  "OfferCreate", "OfferCancel", "AccountSet", "TrustSet",
  "NFTokenMint", "NFTokenBurn", "URITokenMint",
  "SetRegularKey", "SignerListSet", "DepositPreauth", "AMMVote",
]);

/** Short explanation shown on popup / scatter for fee-only TXs */
const TX_VALUE_NOTE = {
  OfferCreate:    "DEX trade order — value is in TakerGets/TakerPays, not Amount.",
  OfferCancel:    "Cancels a DEX order — no direct value transferred.",
  AccountSet:     "Account setting change — no value transferred.",
  TrustSet:       "Trust line limit — no direct transfer.",
  NFTokenMint:    "Mints an NFT — no direct value transfer.",
  NFTokenBurn:    "Burns an NFT — no direct value transfer.",
  URITokenMint:   "Mints a URI token — no direct value transfer.",
  SetRegularKey:  "Key management — no value transferred.",
  SignerListSet:  "Multi-sig setup — no value transferred.",
  DepositPreauth: "Deposit authorization — no value transferred.",
  AMMVote:        "AMM fee vote — no value transferred.",
};

const FIELD_DESCRIPTIONS = {
  "Transaction Type": "The kind of operation this transaction performs. Each type has specific rules and effects on the XRP Ledger.",
  "Hash":             "Unique 64-character identifier (SHA-512Half) for this transaction — like a fingerprint.",
  "Account":          "The XRPL account (r-address) that initiated and signed this transaction.",
  "Destination":      "The receiving account. Not all transaction types have a destination (e.g. DEX orders, account settings).",
  "Amount":           "The value being transferred. XRP amounts are in drops (1 XRP = 1,000,000 drops). Some TX types don't transfer value directly.",
  "Fee":              "Network fee paid in XRP. Fees are burned forever, reducing the total XRP supply. Minimum is ~12 drops (0.000012 XRP).",
  "Building Height":  "Building height = transaction value on a log scale. Taller = higher value. Fee-only TXs show as short buildings.",
};

const AXIS_DESCRIPTIONS = {
  x: "Transactions are placed along the X axis by grid column. Larger transactions occupy more columns.",
  y: "The Y axis (height) = transaction amount on a logarithmic scale. Taller buildings = larger transfers.",
  z: "Transactions are placed along the Z axis by grid row. The layout fills rows front-to-back, largest first.",
};

const PANEL_DESCRIPTIONS = {
  scatter: "Scatter plot — each dot is a transaction. Y-axis = value (log scale). Color = TX type. Hover to highlight the 3D building. Click for details.",
  stats:   "Breakdown of transaction types in this ledger. Bars show count relative to the most frequent type. Amounts in XRP.",
  filter:  "Show/hide transaction types and filter by amount range. Changes apply to the 3D city, stats, and scatter graph.",
};

/* ═══════════════════════════════════════════════════════════════════════════
   GROUND GRID SHADER
   ═══════════════════════════════════════════════════════════════════════════ */
const GRID_V = /* glsl */ `
  varying vec2 vWorld;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;
const GRID_F = /* glsl */ `
  uniform float uFull;
  uniform float uReveal;
  varying vec2 vWorld;
  void main() {
    float dist = length(vWorld);
    float reveal = smoothstep(uReveal - 30.0, uReveal, dist);
    if (reveal > 0.99) discard;
    vec2 g = abs(fract(vWorld / uFull) - 0.5) * 2.0;
    float lineX = 1.0 - smoothstep(0.0, 0.02, 1.0 - g.x);
    float lineZ = 1.0 - smoothstep(0.0, 0.02, 1.0 - g.y);
    float line = max(lineX, lineZ);
    float fade = 1.0 - smoothstep(0.0, 450.0, dist);
    float intensity = line * fade * (1.0 - reveal);
    vec3 col = vec3(0.10, 0.14, 0.22);
    gl_FragColor = vec4(col * intensity, intensity * 0.5);
  }
`;

/* ═══════════════════════════════════════════════════════════════════════════
   BUILDING SHAPE GENERATORS
   ═══════════════════════════════════════════════════════════════════════════ */
function makeSimpleTower(w, d, h) {
  const g = new THREE.BoxGeometry(w, h, d); g.translate(0, h / 2, 0); return [g];
}
function makeSteppedTower(w, d, h) {
  const steps = h > 65 ? 3 : 2;
  const fracs = steps === 3 ? [0.38, 0.32, 0.30] : [0.48, 0.52];
  const shrink = steps === 3 ? [1.0, 0.72, 0.48] : [1.0, 0.65];
  const parts = []; let y = 0;
  for (let s = 0; s < steps; s++) {
    const sh = h * fracs[s];
    const g = new THREE.BoxGeometry(w * shrink[s], sh, d * shrink[s]);
    g.translate(0, y + sh / 2, 0); parts.push(g); y += sh;
  }
  return parts;
}
function makePodiumTower(w, d, h) {
  const pH = h * 0.22, tH = h - pH;
  const p = new THREE.BoxGeometry(w * 1.2, pH, d * 1.2); p.translate(0, pH / 2, 0);
  const t = new THREE.BoxGeometry(w * 0.52, tH, d * 0.52); t.translate(0, pH + tH / 2, 0);
  return [p, t];
}
function makeLShape(w, d, h) {
  const wH = h * (0.3 + Math.random() * 0.2);
  const m = new THREE.BoxGeometry(w * 0.45, h, d * 0.85); m.translate(-w * 0.2, h / 2, 0);
  const wg = new THREE.BoxGeometry(w * 0.85, wH, d * 0.4); wg.translate(0, wH / 2, -d * 0.22);
  return [m, wg];
}
function makeCylindricalTower(w, d, h) {
  const r = Math.min(w, d) * 0.42;
  const g = new THREE.CylinderGeometry(r * 0.88, r, h, 16); g.translate(0, h / 2, 0); return [g];
}
function makeTowerWithSpire(w, d, h) {
  const bH = h * 0.8, sH = h * 0.28;
  const b = new THREE.BoxGeometry(w, bH, d); b.translate(0, bH / 2, 0);
  const s = new THREE.CylinderGeometry(0.2, w * 0.1, sH, 6); s.translate(0, bH + sH / 2, 0);
  return [b, s];
}
function makeTwinTower(w, d, h) {
  const gap = w * 0.1, tw = (w - gap) / 2, h2 = h * (0.72 + Math.random() * 0.2);
  const pH = Math.min(h, h2) * 0.12;
  const p = new THREE.BoxGeometry(w * 0.95, pH, d * 0.95); p.translate(0, pH / 2, 0);
  const t1 = new THREE.BoxGeometry(tw * 0.9, h - pH, d * 0.75); t1.translate(-tw / 2 - gap / 2, pH + (h - pH) / 2, 0);
  const t2 = new THREE.BoxGeometry(tw * 0.9, h2 - pH, d * 0.75); t2.translate(tw / 2 + gap / 2, pH + (h2 - pH) / 2, 0);
  return [p, t1, t2];
}
/** Flat, wide "plaza" for fee-only transactions */
function makePlaza(w, d, h) {
  const g = new THREE.BoxGeometry(w * 0.9, Math.max(h, 3), d * 0.9);
  g.translate(0, Math.max(h, 3) / 2, 0);
  return [g];
}
function makeBuildingParts(w, d, h, isFeeOnly) {
  if (isFeeOnly) return makePlaza(w, d, h);
  const r = Math.random();
  if (h > 75) {
    if (r > 0.82) return makeTwinTower(w, d, h);
    if (r > 0.58) return makeSteppedTower(w, d, h);
    if (r > 0.32) return makeTowerWithSpire(w, d, h);
    return makePodiumTower(w, d, h);
  }
  if (h > 40) {
    if (r > 0.72) return makeSteppedTower(w, d, h);
    if (r > 0.48) return makePodiumTower(w, d, h);
    if (r > 0.22) return makeLShape(w, d, h);
    return makeSimpleTower(w, d, h);
  }
  if (r > 0.65) return makeLShape(w, d, h);
  if (r > 0.35) return makeCylindricalTower(w, d, h);
  return makeSimpleTower(w, d, h);
}

/* ═══════════════════════════════════════════════════════════════════════════
   CityView
   ═══════════════════════════════════════════════════════════════════════════ */
export class CityView {
  constructor(canvas, overlay) {
    this.canvas    = canvas;
    this.overlay   = overlay;
    this.active    = false;
    this.buildings = [];
    this.popupEl   = document.getElementById("city-popup");
    this.gridCols  = 0;
    this.gridRows  = 0;
    this._clock    = new THREE.Clock(false);
    this._animId   = null;
    this._hovered  = null;
    this._hoveredIdx  = -1;
    this._gridReveal  = 0;
    this._allMeshes   = [];
    this._starsObj    = null;
    this._scatterHovered = -1;
    this._scatterDots = [];

    this._filters    = { types: new Set(), minAmount: 0, maxAmount: Infinity };
    this._allTxTypes = [];

    this._setupRenderer();
    this._setupScene();
    this._setupCamera();
    this._setupPost();
    this._setupControls();
    this._setupRaycast();
    this._setupSidebar();
    this._setupFilterUI();
    this._setupScatterCanvas();
  }

  /* ── Renderer ─────────────────────────────────────────────────────────── */
  _setupRenderer() {
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: false });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
  }

  _setupScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x000000);
  }

  _addStars(cx, cz) {
    if (this._starsObj) {
      this.scene.remove(this._starsObj);
      this._starsObj.geometry.dispose();
      this._starsObj.material.dispose();
      this._starsObj = null;
    }
    const count = 8000;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count * 3; i += 3) {
      const r     = 600 + Math.random() * 1200;
      const theta = Math.random() * Math.PI * 2;
      const phi   = Math.acos(2 * Math.random() - 1);
      pos[i]     = cx + r * Math.sin(phi) * Math.cos(theta);
      pos[i + 1] = r * Math.sin(phi) * Math.sin(theta);
      pos[i + 2] = cz + r * Math.cos(phi);
    }
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this._starsObj = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.15 }));
    this.scene.add(this._starsObj);
  }

  _setupCamera() {
    this.camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.5, 4000);
  }

  _setupPost() {
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight), 0.3, 0.6, 0.55,
    );
    this.composer.addPass(this.bloom);
  }

  _setupControls() {
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 25;
    this.controls.maxDistance = 900;
    this.controls.maxPolarAngle = Math.PI * 0.48;
    this.controls.minPolarAngle = Math.PI * 0.02;
    this.controls.target.set(0, 20, 0);
    this.controls.enabled = false;
  }

  _setupRaycast() {
    this._ray   = new THREE.Raycaster();
    this._mouse = new THREE.Vector2();
    this.canvas.addEventListener("click",     e => this._onClick(e));
    this.canvas.addEventListener("mousemove", e => this._onHover(e));
  }

  /* ═════════════════════════════════════════════════════════════════════════
     SIDEBAR  — collapsible panels, no overlap
     ═════════════════════════════════════════════════════════════════════════ */
  _setupSidebar() {
    this._sidebar = document.getElementById("city-sidebar");
    this._sidebarToggle = document.getElementById("city-sidebar-toggle");

    // Sidebar toggle button — show/hide the whole sidebar
    if (this._sidebarToggle && this._sidebar) {
      this._sidebarToggle.addEventListener("click", () => {
        const collapsed = this._sidebar.classList.toggle("collapsed");
        this._sidebarToggle.classList.toggle("shifted", collapsed);
        this._sidebarToggle.textContent = collapsed ? "▶" : "◀";
        // On mobile the arrow directions are vertical
        const isMobile = window.innerWidth <= 768;
        if (isMobile) {
          this._sidebarToggle.textContent = collapsed ? "▲" : "▼";
        }
        // Re-render scatter when opening (delay to let CSS transition finish)
        if (!collapsed) {
          setTimeout(() => { this._renderScatter(); this._renderStats(); }, 350);
        }
      });
    }

    document.querySelectorAll(".city-panel-header").forEach(header => {
      header.addEventListener("click", () => {
        const panel = header.closest(".city-panel");
        panel.classList.toggle("minimized");
        const toggle = header.querySelector(".city-panel-toggle");
        if (toggle) toggle.textContent = panel.classList.contains("minimized") ? "+" : "−";
        // re-render scatter if opening that panel
        if (panel.id === "city-scatter-section" && !panel.classList.contains("minimized")) {
          requestAnimationFrame(() => this._renderScatter());
        }
      });
      // Panel description tooltip
      const key = header.dataset.panel;
      if (PANEL_DESCRIPTIONS[key]) {
        header.addEventListener("mouseenter", () => this._showInfoBubble(header, PANEL_DESCRIPTIONS[key]));
        header.addEventListener("mouseleave", () => this._hideInfoBubble());
      }
    });
    // axis legend tooltips
    document.querySelectorAll("[data-axis-info]").forEach(el => {
      const k = el.getAttribute("data-axis-info");
      if (AXIS_DESCRIPTIONS[k]) {
        el.addEventListener("mouseenter", () => this._showInfoBubble(el, AXIS_DESCRIPTIONS[k]));
        el.addEventListener("mouseleave", () => this._hideInfoBubble());
      }
    });
  }

  _openAllPanels() {
    document.querySelectorAll(".city-panel").forEach(p => {
      p.classList.remove("minimized");
      const t = p.querySelector(".city-panel-toggle");
      if (t) t.textContent = "−";
    });
  }

  /* ═════════════════════════════════════════════════════════════════════════
     FILTER UI
     ═════════════════════════════════════════════════════════════════════════ */
  _setupFilterUI() {
    document.querySelectorAll("[data-field-info]").forEach(el => {
      const k = el.getAttribute("data-field-info");
      if (FIELD_DESCRIPTIONS[k]) {
        el.addEventListener("mouseenter", () => this._showInfoBubble(el, FIELD_DESCRIPTIONS[k]));
        el.addEventListener("mouseleave", () => this._hideInfoBubble());
      }
    });
  }

  _populateFilters(txs) {
    const types = new Set(txs.map(tx => tx.type || "Payment"));
    this._allTxTypes = [...types].sort();
    const container = document.getElementById("city-type-filters");
    if (!container) return;
    container.innerHTML = "";
    for (const t of this._allTxTypes) {
      const color = TX_COLORS[t] || DEFAULT_COLOR;
      const hex   = "#" + color.getHexString();
      const isFeeOnly = TX_NO_AMOUNT.has(t);
      const lbl = document.createElement("label");
      lbl.className = "city-filter-label";
      lbl.innerHTML = `<input type="checkbox" class="city-type-cb" value="${esc(t)}" checked />
        <span style="color:${hex}">${esc(t)}</span>
        ${isFeeOnly ? '<span class="city-fee-badge" title="This type has no direct transfer amount">FEE</span>' : ""}`;
      if (TX_DESCRIPTIONS[t]) {
        const info = document.createElement("span");
        info.className = "city-info-icon";
        info.textContent = "ⓘ";
        info.addEventListener("mouseenter", () => this._showInfoBubble(info, TX_DESCRIPTIONS[t]));
        info.addEventListener("mouseleave", () => this._hideInfoBubble());
        lbl.appendChild(info);
      }
      container.appendChild(lbl);
    }
    container.querySelectorAll(".city-type-cb").forEach(cb =>
      cb.addEventListener("change", () => this._applyFilters()),
    );
    const toggleAll = document.getElementById("city-toggle-types");
    if (toggleAll) {
      toggleAll.onclick = () => {
        const cbs = container.querySelectorAll(".city-type-cb");
        const allOn = [...cbs].every(c => c.checked);
        cbs.forEach(c => { c.checked = !allOn; });
        toggleAll.textContent = allOn ? "[all]" : "[none]";
        this._applyFilters();
      };
    }
    const minIn = document.getElementById("city-min-amount");
    const maxIn = document.getElementById("city-max-amount");
    if (minIn) minIn.oninput = () => this._applyFilters();
    if (maxIn) maxIn.oninput = () => this._applyFilters();

    this._filters.types.clear();
    this._filters.minAmount = 0;
    this._filters.maxAmount = Infinity;
  }

  _applyFilters() {
    const container = document.getElementById("city-type-filters");
    if (!container) return;
    const checked = new Set([...container.querySelectorAll(".city-type-cb:checked")].map(c => c.value));
    this._filters.types = checked.size === this._allTxTypes.length ? new Set() : checked;
    const minIn = document.getElementById("city-min-amount");
    const maxIn = document.getElementById("city-max-amount");
    this._filters.minAmount = minIn?.value ? parseFloat(minIn.value) * 1e6 : 0;
    this._filters.maxAmount = maxIn?.value ? parseFloat(maxIn.value) * 1e6 : Infinity;
    for (const b of this.buildings) b.filterTarget = this._txPassesFilter(b.data) ? 1 : 0;
    this._updateFilterCount();
    this._renderStats();
    this._renderScatter();
  }

  _txPassesFilter(tx) {
    const t = tx.type || "Payment";
    if (this._filters.types.size > 0 && !this._filters.types.has(t)) return false;
    const d = amtDrops(tx.amount);
    if (d < this._filters.minAmount) return false;
    if (d > this._filters.maxAmount) return false;
    return true;
  }

  _updateFilterCount() {
    const el = document.getElementById("city-filter-count");
    if (!el) return;
    const vis = this.buildings.filter(b => b.filterTarget === 1).length;
    el.textContent = `${vis} / ${this.buildings.length}`;
  }

  /* ── Info bubble ──────────────────────────────────────────────────────── */
  _showInfoBubble(anchor, text) {
    let bubble = document.getElementById("city-info-bubble");
    if (!bubble) {
      bubble = document.createElement("div");
      bubble.id = "city-info-bubble";
      document.body.appendChild(bubble);
    }
    bubble.textContent = text;
    bubble.style.display = "block";
    const rect = anchor.getBoundingClientRect();
    bubble.style.left = rect.left + "px";
    bubble.style.top  = (rect.bottom + 6) + "px";
    requestAnimationFrame(() => {
      const br = bubble.getBoundingClientRect();
      if (br.right > window.innerWidth - 10) bubble.style.left = (window.innerWidth - br.width - 10) + "px";
      if (br.bottom > window.innerHeight - 10) bubble.style.top = (rect.top - br.height - 6) + "px";
    });
  }
  _hideInfoBubble() {
    const b = document.getElementById("city-info-bubble");
    if (b) b.style.display = "none";
  }

  /* ═════════════════════════════════════════════════════════════════════════
     STATS PANEL
     ═════════════════════════════════════════════════════════════════════════ */
  _renderStats() {
    const el = document.getElementById("city-stats-content");
    if (!el) return;
    const visible = this.buildings.filter(b => b.filterTarget === 1);
    const map = {};
    for (const b of visible) {
      const t = b.data.type || "Payment";
      if (!map[t]) map[t] = { count: 0, drops: 0, fees: 0, feeOnly: TX_NO_AMOUNT.has(t) };
      map[t].count++;
      map[t].drops += b.drops;
      const f = parseInt(b.data.fee, 10);
      if (isFinite(f)) map[t].fees += f;
    }
    const entries = Object.entries(map).sort((a, b) => b[1].count - a[1].count);
    const maxCount = entries.reduce((m, e) => Math.max(m, e[1].count), 1);
    const totalTx  = visible.length;
    const totalAmt = visible.reduce((s, b) => s + b.drops, 0);

    let html = `<div class="stats-summary">
      <span>${totalTx} transaction${totalTx !== 1 ? "s" : ""}</span>
      <span class="stats-summary-amt">${fmtDropsShort(totalAmt)} XRP total</span>
    </div>`;

    for (const [type, data] of entries) {
      const color = TX_COLORS[type] || DEFAULT_COLOR;
      const hex = "#" + color.getHexString();
      const pct = (data.count / maxCount * 100).toFixed(0);
      const amtLabel = data.feeOnly
        ? `<span class="stats-fee-tag">FEE ONLY</span> ${fmtDropsShort(data.fees)}`
        : fmtDropsShort(data.drops) + " XRP";
      html += `<div class="stats-row" title="${esc(TX_DESCRIPTIONS[type] || "")}">
        <div class="stats-label" style="color:${hex}">${esc(type)}</div>
        <div class="stats-bar-wrap">
          <div class="stats-bar" style="width:${pct}%;background:${hex}"></div>
        </div>
        <div class="stats-nums">
          <span class="stats-count">${data.count}</span>
          <span class="stats-sep">·</span>
          <span class="stats-amt">${amtLabel}</span>
        </div>
      </div>`;
    }
    el.innerHTML = html;
  }

  /* ═════════════════════════════════════════════════════════════════════════
     SCATTER GRAPH — log scale, fee-only markers, tooltips
     ═════════════════════════════════════════════════════════════════════════ */
  _setupScatterCanvas() {
    this._scatterCanvas = document.getElementById("city-scatter-canvas");
    this._scatterWrap   = document.getElementById("city-scatter-section");
    if (this._scatterCanvas) {
      this._scatterCanvas.addEventListener("mousemove", e => this._onScatterHover(e));
      this._scatterCanvas.addEventListener("mouseleave", () => this._onScatterLeave());
      this._scatterCanvas.addEventListener("click",     e => this._onScatterClick(e));
    }
  }

  _renderScatter() {
    const canvas = this._scatterCanvas;
    if (!canvas) return;
    const section = this._scatterWrap;
    if (!section || section.classList.contains("minimized")) return;

    const dpr  = Math.min(window.devicePixelRatio, 2);
    const rect = canvas.getBoundingClientRect();
    const W = rect.width;
    const H = rect.height;
    if (W < 10 || H < 10) return;
    canvas.width  = W * dpr;
    canvas.height = H * dpr;
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, W, H);

    const visible = this.buildings.filter(b => b.filterTarget === 1);
    // Sort by original transaction order (time) for X axis
    const sorted = [...visible].sort((a, b) => a.origIdx - b.origIdx);
    this._scatterDots = [];
    if (sorted.length === 0) {
      ctx.fillStyle = "rgba(180,212,228,0.25)";
      ctx.font = "11px 'Space Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText("No transactions", W / 2, H / 2);
      return;
    }

    // Log-scale Y axis based on effective drops
    const effDrops = sorted.map(b => b.effDrops);
    const maxEff   = Math.max(...effDrops, 1);
    const logMax   = Math.log10(Math.max(maxEff, 10));

    const pad = { l: 56, r: 16, t: 16, b: 28 };
    const pw = W - pad.l - pad.r;
    const ph = H - pad.t - pad.b;

    // Axes
    ctx.strokeStyle = "rgba(0,229,255,0.15)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad.l, pad.t);
    ctx.lineTo(pad.l, H - pad.b);
    ctx.lineTo(W - pad.r, H - pad.b);
    ctx.stroke();

    // Y-axis labels (log scale)
    ctx.fillStyle = "rgba(180,212,228,0.4)";
    ctx.font = "9px 'Space Mono', monospace";
    ctx.textAlign = "right";
    const ySteps = 5;
    for (let i = 0; i <= ySteps; i++) {
      const frac = i / ySteps;
      const y = pad.t + ph * (1 - frac);
      const logVal = logMax * frac;
      const val = Math.pow(10, logVal);
      ctx.fillText(fmtDropsShort(val), pad.l - 6, y + 3);
      if (i > 0 && i < ySteps) {
        ctx.save();
        ctx.strokeStyle = "rgba(0,229,255,0.05)";
        ctx.beginPath();
        ctx.moveTo(pad.l, y);
        ctx.lineTo(W - pad.r, y);
        ctx.stroke();
        ctx.restore();
      }
    }

    // X-axis label
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(180,212,228,0.3)";
    ctx.fillText("Sequence (time →)", pad.l + pw / 2, H - 4);

    // Y-axis label
    ctx.save();
    ctx.translate(10, pad.t + ph / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText("Value (log)", 0, 0);
    ctx.restore();

    // Dots
    for (let i = 0; i < sorted.length; i++) {
      const b   = sorted[i];
      const idx = b.idx;
      const ed  = b.effDrops;
      const logEd = ed > 0 ? Math.log10(Math.max(ed, 1)) : 0;
      const x = pad.l + (i / Math.max(sorted.length - 1, 1)) * pw;
      const y = pad.t + ph * (1 - logEd / logMax);
      const color = TX_COLORS[b.data.type || "Payment"] || DEFAULT_COLOR;
      const hex   = "#" + color.getHexString();
      const isHov = idx === this._hoveredIdx || idx === this._scatterHovered;
      const radius = isHov ? 6 : 3;

      ctx.beginPath();
      if (b.isFeeOnly) {
        // Diamond shape for fee-only TXs
        ctx.moveTo(x, y - radius);
        ctx.lineTo(x + radius, y);
        ctx.lineTo(x, y + radius);
        ctx.lineTo(x - radius, y);
        ctx.closePath();
      } else {
        ctx.arc(x, y, radius, 0, Math.PI * 2);
      }
      ctx.fillStyle = isHov ? hex : hex + "88";
      ctx.fill();
      if (isHov) { ctx.strokeStyle = hex; ctx.lineWidth = 2; ctx.stroke(); }

      this._scatterDots.push({ x, y, idx, bIdx: i });
    }

    // Legend at top-right
    ctx.font = "8px 'Space Mono', monospace";
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(180,212,228,0.35)";
    // Circle = has value
    ctx.beginPath(); ctx.arc(W - pad.r - 80, pad.t + 6, 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillText("= value TX", W - pad.r - 74, pad.t + 9);
    // Diamond = fee only
    ctx.beginPath();
    const dx = W - pad.r - 80, dy = pad.t + 20;
    ctx.moveTo(dx, dy - 3); ctx.lineTo(dx + 3, dy); ctx.lineTo(dx, dy + 3); ctx.lineTo(dx - 3, dy);
    ctx.closePath(); ctx.fill();
    ctx.fillText("= fee only", W - pad.r - 74, pad.t + 23);
  }

  _onScatterHover(e) {
    if (!this._scatterDots || !this._scatterCanvas) return;
    const rect = this._scatterCanvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    let closest = -1, bestDist = 14;
    for (const dot of this._scatterDots) {
      const d = Math.hypot(dot.x - mx, dot.y - my);
      if (d < bestDist) { bestDist = d; closest = dot.idx; }
    }
    if (closest !== this._scatterHovered) {
      if (this._scatterHovered >= 0 && this._scatterHovered !== this._hoveredIdx) {
        const pb = this.buildings[this._scatterHovered];
        if (pb) pb.hoverTarget = 0;
      }
      this._scatterHovered = closest;
      if (closest >= 0) {
        this.buildings[closest].hoverTarget = 1;
        this._scatterCanvas.style.cursor = "pointer";
        this._showScatterTip(closest, mx, my);
      } else {
        this._scatterCanvas.style.cursor = "default";
        this._hideScatterTip();
      }
      this._renderScatter();
    } else if (closest >= 0) {
      this._showScatterTip(closest, mx, my);
    }
  }

  _onScatterLeave() {
    if (this._scatterHovered >= 0) {
      const pb = this.buildings[this._scatterHovered];
      if (pb && this._scatterHovered !== this._hoveredIdx) pb.hoverTarget = 0;
      this._scatterHovered = -1;
      this._renderScatter();
    }
    this._hideScatterTip();
    if (this._scatterCanvas) this._scatterCanvas.style.cursor = "default";
  }

  _onScatterClick(e) {
    if (!this._scatterDots || !this._scatterCanvas) return;
    const rect = this._scatterCanvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    let closest = -1, bestDist = 14;
    for (const dot of this._scatterDots) {
      const d = Math.hypot(dot.x - mx, dot.y - my);
      if (d < bestDist) { bestDist = d; closest = dot.idx; }
    }
    if (closest >= 0) this._showPopup(this.buildings[closest]);
  }

  _showScatterTip(idx, mx, my) {
    let tip = document.getElementById("city-scatter-tip");
    if (!tip) {
      tip = document.createElement("div");
      tip.id = "city-scatter-tip";
      (this._scatterWrap || document.body).appendChild(tip);
    }
    const b = this.buildings[idx];
    const type = b.data.type || "Payment";
    const hex = "#" + (TX_COLORS[type] || DEFAULT_COLOR).getHexString();
    const val = b.isFeeOnly
      ? "Fee only: " + fmtFee(b.data.fee)
      : fmtAmount(b.data.amount);
    tip.innerHTML = `<span style="color:${hex};font-weight:700">${esc(type)}</span><br>${val}`;
    tip.style.display = "block";
    tip.style.left = Math.min(mx + 12, (this._scatterCanvas?.offsetWidth || 300) - 150) + "px";
    tip.style.top  = Math.max(0, my - 40) + "px";
  }
  _hideScatterTip() {
    const t = document.getElementById("city-scatter-tip");
    if (t) t.style.display = "none";
  }

  /* ═════════════════════════════════════════════════════════════════════════
     PUBLIC API
     ═════════════════════════════════════════════════════════════════════════ */
  open(blockData) {
    if (this.active) this._teardown();
    this.active = true;
    this.canvas.style.display  = "block";
    this.overlay.style.display = "block";
    this.overlay.classList.add("active");

    this._resize();
    this._build(blockData.transactions);
    this._populateFilters(blockData.transactions);
    this._updateFilterCount();

    const cx = ((this.gridCols - 1) * FULL) / 2;
    const cz = ((this.gridRows - 1) * FULL) / 2;

    this._addStars(cx, cz);

    /* ── Camera zoom based on city size ───────────────────────────────── */
    const cityW = this.gridCols * FULL;
    const cityD = this.gridRows * FULL;
    const maxH  = this.buildings.reduce((m, b) => Math.max(m, b.height), MIN_H);
    const diagonal = Math.sqrt(cityW * cityW + cityD * cityD);
    const fovRad   = this.camera.fov * Math.PI / 180;
    const fitDist  = Math.max(diagonal * 0.7, maxH * 2.5) / (2 * Math.tan(fovRad / 2));
    const camDist  = Math.max(80, Math.min(fitDist * 1.15, 600));

    this.controls.target.set(cx, maxH * 0.15, cz);
    this._dive = {
      active: true, t: 0,
      from: new THREE.Vector3(cx, camDist * 1.8, cz + 15),
      to:   new THREE.Vector3(cx + camDist * 0.55, camDist * 0.5, cz + camDist * 0.65),
      look: new THREE.Vector3(cx, maxH * 0.12, cz),
    };
    this.camera.position.copy(this._dive.from);
    this.camera.lookAt(this._dive.look);
    this.controls.enabled = false;

    this._gridReveal = 0;
    this._clock.start();
    this._animate();

    this._resizeH = () => this._resize();
    window.addEventListener("resize", this._resizeH);

    // Open all sidebar panels & render after layout settles
    this._openAllPanels();
    // Ensure sidebar starts visible (not collapsed)
    if (this._sidebar) this._sidebar.classList.remove("collapsed");
    if (this._sidebarToggle) {
      this._sidebarToggle.classList.remove("shifted");
      const isMobile = window.innerWidth <= 768;
      this._sidebarToggle.textContent = isMobile ? "▼" : "◀";
    }
    setTimeout(() => { this._renderStats(); this._renderScatter(); }, 120);
  }

  close() {
    this.active = false;
    if (this._animId) cancelAnimationFrame(this._animId);
    this._animId = null;
    this._clock.stop();
    this.canvas.style.display  = "none";
    this.overlay.classList.remove("active");
    this.overlay.style.display = "none";
    if (this.popupEl) this.popupEl.classList.remove("visible");
    if (this._resizeH) window.removeEventListener("resize", this._resizeH);
    this._hideInfoBubble();
    this._hideScatterTip();
    this._teardown();
  }

  /* ═════════════════════════════════════════════════════════════════════════
     INTERNAL
     ═════════════════════════════════════════════════════════════════════════ */
  _resize() {
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.composer.setSize(window.innerWidth, window.innerHeight);
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
  }

  _teardown() {
    const rm = [];
    this.scene.traverse(c => { if (c.userData._c) rm.push(c); });
    for (const o of rm) {
      if (o.parent) o.parent.remove(o);
      o.traverse(child => {
        if (child.geometry) child.geometry.dispose();
        if (child.material) {
          if (Array.isArray(child.material)) child.material.forEach(m => m.dispose());
          else child.material.dispose();
        }
      });
    }
    this.buildings   = [];
    this._allMeshes  = [];
    this._hovered    = null;
    this._hoveredIdx = -1;
    this._scatterHovered = -1;
    this._scatterDots = [];
  }

  _tag(o) { o.userData._c = true; return o; }

  /* ─── Build ──────────────────────────────────────────────────────────── */
  _build(txs) {
    const placements = this._allocateGrid(txs);
    const tw = this.gridCols * FULL;
    const td = this.gridRows * FULL;
    this._addGround(tw, td);
    this._addBuildings(placements);
    this._addLights();
  }

  _allocateGrid(txs) {
    const n = txs.length;
    const totalCells = Math.ceil(n * 1.35);
    this.gridCols = Math.max(3, Math.ceil(Math.sqrt(totalCells * 1.15)));
    this.gridRows = Math.max(3, Math.ceil(totalCells / this.gridCols));
    const occupied = Array.from({ length: this.gridRows }, () => new Array(this.gridCols).fill(false));
    const items = txs.map((tx, origIdx) => {
      const ed = effectiveDrops(tx);
      return { tx, drops: amtDrops(tx.amount), effDrops: ed, t: dropsT(ed), origIdx };
    });
    items.sort((a, b) => b.effDrops - a.effDrops);
    const placements = [];
    for (const item of items) {
      let placed = false;
      if (item.t > 0.75) placed = this._tryPlace(occupied, 2, 2, item, placements);
      if (!placed && item.t > 0.45)
        placed = this._tryPlace(occupied, 2, 1, item, placements) || this._tryPlace(occupied, 1, 2, item, placements);
      if (!placed) this._tryPlace(occupied, 1, 1, item, placements);
    }
    return placements;
  }

  _tryPlace(occ, cw, ch, item, out) {
    for (let r = 0; r <= this.gridRows - ch; r++) {
      for (let c = 0; c <= this.gridCols - cw; c++) {
        let free = true;
        for (let dr = 0; dr < ch && free; dr++)
          for (let dc = 0; dc < cw && free; dc++)
            if (occ[r + dr][c + dc]) free = false;
        if (free) {
          for (let dr = 0; dr < ch; dr++)
            for (let dc = 0; dc < cw; dc++)
              occ[r + dr][c + dc] = true;
          out.push({ ...item, col: c, row: r, cellW: cw, cellH: ch });
          return true;
        }
      }
    }
    return false;
  }

  _addGround(tw, td) {
    const pad = 120, cx = (this.gridCols - 1) * FULL / 2, cz = (this.gridRows - 1) * FULL / 2;
    const geo = new THREE.PlaneGeometry(tw + pad * 2, td + pad * 2);
    this._gridMat = new THREE.ShaderMaterial({
      uniforms: { uFull: { value: FULL }, uReveal: { value: 0 } },
      vertexShader: GRID_V, fragmentShader: GRID_F,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, this._gridMat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(cx, 0, cz);
    this.scene.add(this._tag(mesh));
  }

  _addBuildings(placements) {
    const cx = (this.gridCols - 1) * FULL / 2;
    const cz = (this.gridRows - 1) * FULL / 2;
    for (let i = 0; i < placements.length; i++) {
      const p  = placements[i];
      const tx = p.tx;
      const t  = p.t;
      const isFeeOnly = TX_NO_AMOUNT.has(tx.type || "Payment") && p.drops === 0;
      const fw = p.cellW * CELL + Math.max(0, p.cellW - 1) * GAP;
      const fd = p.cellH * CELL + Math.max(0, p.cellH - 1) * GAP;
      const px = p.col * FULL + fw / 2;
      const pz = p.row * FULL + fd / 2;
      const h  = isFeeOnly
        ? MIN_H * (0.25 + Math.random() * 0.35)
        : Math.max(MIN_H, MIN_H + t * (MAX_H - MIN_H) * (0.78 + Math.random() * 0.44));
      const txType = tx.type || "Payment";
      const color  = (TX_COLORS[txType] || DEFAULT_COLOR).clone();
      const fill   = 0.82 + Math.random() * 0.14;
      const geos   = makeBuildingParts(fw * fill, fd * fill, h, isFeeOnly);

      const bodyMat = new THREE.MeshStandardMaterial({
        color: isFeeOnly ? 0x080818 : 0x0a0a12,
        emissive: color,
        emissiveIntensity: isFeeOnly ? 0.08 : 0.04,
        metalness: 0.7, roughness: 0.45,
        transparent: true, opacity: isFeeOnly ? 0.7 : 0.92,
      });
      const wireMat = new THREE.LineBasicMaterial({
        color: color.clone().multiplyScalar(isFeeOnly ? 0.6 : 0.45),
        transparent: true, opacity: isFeeOnly ? 0.5 : 0.75,
      });

      const group = new THREE.Group();
      group.position.set(px, 0, pz);
      this._tag(group);
      const meshes = [];
      for (const geo of geos) {
        const mesh = new THREE.Mesh(geo, bodyMat);
        mesh.userData.buildingIdx = i;
        group.add(mesh);
        meshes.push(mesh);
        group.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 15), wireMat));
      }
      this.scene.add(group);
      const dist    = Math.sqrt((px - cx) ** 2 + (pz - cz) ** 2);
      const maxDist = Math.sqrt(cx ** 2 + cz ** 2) || 1;
      this.buildings.push({
        idx: i, group, meshes, data: tx, height: h, color, bodyMat, wireMat,
        delay: 0.5 + (dist / maxDist) * 1.5,
        buildT: 0, hoverT: 0, hoverTarget: 0,
        filterT: 1, filterTarget: 1,
        drops: p.drops,
        effDrops: p.effDrops,
        isFeeOnly,
        origIdx: p.origIdx,
      });
    }
    this._allMeshes = this.buildings.flatMap(b => b.meshes);
  }

  _addLights() {
    const a = new THREE.AmbientLight(0x121220, 0.5); this._tag(a); this.scene.add(a);
    const d = new THREE.DirectionalLight(0x334466, 0.35); d.position.set(50, 100, 30);
    this._tag(d); this.scene.add(d);
  }

  /* ═════════════════════════════════════════════════════════════════════════
     ANIMATION
     ═════════════════════════════════════════════════════════════════════════ */
  _animate() {
    if (!this.active) return;
    this._animId = requestAnimationFrame(() => this._animate());
    const dt = this._clock.getDelta();
    const el = this._clock.elapsedTime;

    if (this._dive.active) {
      this._dive.t += dt * 0.28;
      const raw  = Math.min(this._dive.t, 1);
      const ease = 1 - Math.pow(1 - raw, 3);
      this.camera.position.lerpVectors(this._dive.from, this._dive.to, ease);
      this.camera.lookAt(this._dive.look);
      if (raw >= 1) { this._dive.active = false; this.controls.enabled = true; }
    }

    this._gridReveal += dt * 100;
    if (this._gridMat) this._gridMat.uniforms.uReveal.value = this._gridReveal;

    let needScatterUpdate = false;
    for (const b of this.buildings) {
      const since = el - b.delay;
      b.buildT = since < 0 ? 0 : Math.min(1, 1 - Math.pow(1 - Math.min(since / BUILD_DUR, 1), 3.5));
      const fs = dt / FILTER_DUR;
      b.filterT = b.filterTarget === 0
        ? Math.max(0, b.filterT - fs)
        : Math.min(1, b.filterT + fs);
      const prevHoverT = b.hoverT;
      b.hoverT += (b.hoverTarget - b.hoverT) * Math.min(1, dt * 10);
      if (Math.abs(b.hoverT - prevHoverT) > 0.01) needScatterUpdate = true;
      const vis = b.buildT * b.filterT;
      b.group.scale.set(
        (1 + b.hoverT * 0.025) * Math.max(vis, 0.001),
        vis * (1 + b.hoverT * 0.02),
        (1 + b.hoverT * 0.025) * Math.max(vis, 0.001),
      );
      b.group.visible = b.filterT > 0.005;
      b.bodyMat.emissiveIntensity = (b.isFeeOnly ? 0.08 : 0.04) + b.hoverT * 0.14;
      b.wireMat.color.copy(b.color).multiplyScalar(0.45 + b.hoverT * 0.55);
    }

    if (needScatterUpdate) this._renderScatter();
    this.controls.update();
    this.composer.render();
  }

  /* ═════════════════════════════════════════════════════════════════════════
     INTERACTION
     ═════════════════════════════════════════════════════════════════════════ */
  _updateMouse(e) {
    this._mouse.x =  (e.clientX / window.innerWidth)  * 2 - 1;
    this._mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
  }

  _onClick(e) {
    if (!this.active || this._dive?.active) return;
    this._updateMouse(e);
    this._ray.setFromCamera(this._mouse, this.camera);
    const vis  = this.buildings.filter(b => b.filterT > 0.5).flatMap(b => b.meshes);
    const hits = this._ray.intersectObjects(vis, false);
    if (hits.length) {
      const idx = hits[0].object.userData.buildingIdx;
      if (idx !== undefined) this._showPopup(this.buildings[idx]);
    } else {
      if (this.popupEl) this.popupEl.classList.remove("visible");
    }
  }

  _onHover(e) {
    if (!this.active || this._dive?.active) return;
    this._updateMouse(e);
    this._ray.setFromCamera(this._mouse, this.camera);
    const vis  = this.buildings.filter(b => b.filterT > 0.5).flatMap(b => b.meshes);
    const hits = this._ray.intersectObjects(vis, false);
    const prev    = this._hovered;
    const prevIdx = this._hoveredIdx;
    this._hovered    = null;
    this._hoveredIdx = -1;
    if (hits.length) {
      const idx = hits[0].object.userData.buildingIdx;
      if (idx !== undefined) {
        this._hovered    = this.buildings[idx];
        this._hoveredIdx = idx;
        this._hovered.hoverTarget = 1;
      }
    }
    if (prev && prev !== this._hovered) prev.hoverTarget = 0;
    this.canvas.style.cursor = this._hovered ? "pointer" : "default";
    if (prevIdx !== this._hoveredIdx) this._renderScatter();
  }

  /* ─── Popup — enhanced for missing values ────────────────────────────── */
  _showPopup(b) {
    if (!this.popupEl) return;
    const tx       = b.data;
    const txType   = tx.type || "Unknown";
    const color    = TX_COLORS[txType] || DEFAULT_COLOR;
    const hex      = "#" + color.getHexString();
    const hash     = tx.hash        || "—";
    const account  = tx.account     || "—";
    const dest     = tx.destination || "";
    const amount   = tx.amount;
    const fee      = tx.fee;
    const desc     = TX_DESCRIPTIONS[txType] || "A transaction on the XRP Ledger.";
    const valNote  = TX_VALUE_NOTE[txType] || "";

    let amountHtml;
    if (b.isFeeOnly) {
      amountHtml = `<span class="city-popup-na">N/A</span>
        <span class="city-popup-note" title="${esc(valNote)}">${esc(valNote)}</span>`;
    } else {
      amountHtml = fmtAmount(amount);
    }

    let destHtml;
    if (dest) {
      destHtml = `<div class="field"><span class="label" data-popup-info="Destination">Destination ⓘ</span> ${esc(dest.substring(0, 20))}…</div>`;
    } else if (TX_NO_AMOUNT.has(txType)) {
      destHtml = `<div class="field"><span class="label">Destination</span> <span class="city-popup-na">N/A — ${esc(txType)} has no recipient</span></div>`;
    } else {
      destHtml = "";
    }

    this.popupEl.innerHTML = `
      <button class="close-btn" id="city-popup-close">&times;</button>
      <h3 style="color:${hex};margin:0 0 6px;font-size:13px;letter-spacing:2px;
          border-bottom:1px solid ${hex}33;padding-bottom:8px;text-transform:uppercase;">
        ${esc(txType)}
        ${b.isFeeOnly ? '<span class="city-popup-fee-badge">FEE ONLY</span>' : ""}
      </h3>
      <div class="city-popup-desc">${esc(desc)}</div>
      <div class="city-popup-fields">
        <div class="field"><span class="label" data-popup-info="Hash">Hash ⓘ</span> ${esc(hash.substring(0, 16))}…</div>
        <div class="field"><span class="label" data-popup-info="Account">Account ⓘ</span> ${esc(account.substring(0, 20))}…</div>
        ${destHtml}
        <div class="field"><span class="label" data-popup-info="Amount">Amount ⓘ</span> ${amountHtml}</div>
        <div class="field"><span class="label" data-popup-info="Fee">Fee ⓘ</span> ${fmtFee(fee)}</div>
        <div class="field"><span class="label" data-popup-info="Building Height">Building ⓘ</span> ${b.height.toFixed(1)}u${b.isFeeOnly ? " (scaled by fee)" : ""}</div>
      </div>`;

    this.popupEl.classList.add("visible");
    document.getElementById("city-popup-close")?.addEventListener("click", () =>
      this.popupEl.classList.remove("visible"),
    );
    this.popupEl.querySelectorAll("[data-popup-info]").forEach(el => {
      const k = el.getAttribute("data-popup-info");
      if (FIELD_DESCRIPTIONS[k]) {
        el.style.cursor = "help";
        el.addEventListener("mouseenter", () => this._showInfoBubble(el, FIELD_DESCRIPTIONS[k]));
        el.addEventListener("mouseleave", () => this._hideInfoBubble());
      }
    });
  }
}
