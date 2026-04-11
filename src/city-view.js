import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { TX_COLORS, DEFAULT_COLOR } from "./tx-lasers.js";

/* ═══════════════════════════════════════════════════════════════════════════
   CONSTANTS
   ═══════════════════════════════════════════════════════════════════════════ */
const CELL      = 14;
const GAP       = 1.5;
const FULL      = CELL + GAP;
const MIN_H     = 12;
const MAX_H     = 110;
const BUILD_DUR = 2.0;
const FILTER_DUR = 0.45; // seconds to shrink/grow when filtering

/* ── Helpers ── */
function amtDrops(a) {
  if (!a) return 1e6;
  if (typeof a === "string") return parseInt(a, 10) || 1e6;
  return 5e6;
}
function dropsT(d) {
  return Math.min(1, Math.max(0, (Math.log10(Math.max(d, 1000)) - 3) / 9));
}
function esc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function fmtXRP(drops) {
  return (parseInt(drops, 10) / 1e6).toFixed(6) + " XRP";
}
function fmtAmount(a) {
  if (!a || a === "--") return "--";
  if (typeof a === "string") return fmtXRP(a);
  if (a.value && a.currency) return esc(a.value) + " " + esc(a.currency);
  return "--";
}

/* ═══════════════════════════════════════════════════════════════════════════
   TRANSACTION TYPE DESCRIPTIONS  (info-bubble content)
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

const FIELD_DESCRIPTIONS = {
  "Transaction Type": "The kind of operation this transaction performs on the XRPL. Each type has specific rules and effects.",
  "Hash":             "A unique 64-character hexadecimal identifier (SHA-512Half) that uniquely identifies this transaction on the ledger.",
  "Account":          "The XRPL account (r-address) that initiated and signed this transaction.",
  "Destination":      "The target account that will receive the payment, escrow, check, or other delivered value.",
  "Amount":           "The value being transferred. Shown in XRP (drops ÷ 1,000,000) or as issued currency value + code.",
  "Fee":              "The network fee paid in XRP to submit this transaction. Fees are burned (destroyed), reducing total XRP supply. Minimum is typically 12 drops (0.000012 XRP).",
  "Result":           "The engine result code from the XRPL node. 'tesSUCCESS' means the transaction was applied successfully.",
  "Building Height":  "The 3D building height represents the transaction amount on a logarithmic scale. Taller = higher value.",
};

/* ═══════════════════════════════════════════════════════════════════════════
   AXIS LABEL DESCRIPTIONS
   ═══════════════════════════════════════════════════════════════════════════ */
const AXIS_DESCRIPTIONS = {
  x: "Transactions are placed along the X axis by grid column. Larger transactions occupy more columns.",
  y: "The Y axis (height) represents the transaction amount on a logarithmic scale. Taller buildings = higher value transfers.",
  z: "Transactions are placed along the Z axis by grid row. The layout fills rows front-to-back, largest first.",
};

/* ═══════════════════════════════════════════════════════════════════════════
   SUBTLE GROUND GRID SHADER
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
  const geo = new THREE.BoxGeometry(w, h, d);
  geo.translate(0, h / 2, 0);
  return [geo];
}
function makeSteppedTower(w, d, h) {
  const steps = h > 65 ? 3 : 2;
  const fracs = steps === 3 ? [0.38, 0.32, 0.30] : [0.48, 0.52];
  const shrink = steps === 3 ? [1.0, 0.72, 0.48] : [1.0, 0.65];
  const parts = [];
  let y = 0;
  for (let s = 0; s < steps; s++) {
    const sh = h * fracs[s];
    const geo = new THREE.BoxGeometry(w * shrink[s], sh, d * shrink[s]);
    geo.translate(0, y + sh / 2, 0);
    parts.push(geo);
    y += sh;
  }
  return parts;
}
function makePodiumTower(w, d, h) {
  const podH = h * 0.22, tH = h - podH;
  const pod = new THREE.BoxGeometry(w * 1.2, podH, d * 1.2);
  pod.translate(0, podH / 2, 0);
  const tower = new THREE.BoxGeometry(w * 0.52, tH, d * 0.52);
  tower.translate(0, podH + tH / 2, 0);
  return [pod, tower];
}
function makeLShape(w, d, h) {
  const wingH = h * (0.3 + Math.random() * 0.2);
  const main = new THREE.BoxGeometry(w * 0.45, h, d * 0.85);
  main.translate(-w * 0.2, h / 2, 0);
  const wing = new THREE.BoxGeometry(w * 0.85, wingH, d * 0.4);
  wing.translate(0, wingH / 2, -d * 0.22);
  return [main, wing];
}
function makeCylindricalTower(w, d, h) {
  const r = Math.min(w, d) * 0.42;
  const geo = new THREE.CylinderGeometry(r * 0.88, r, h, 16);
  geo.translate(0, h / 2, 0);
  return [geo];
}
function makeTowerWithSpire(w, d, h) {
  const bodyH = h * 0.8, spH = h * 0.28;
  const body = new THREE.BoxGeometry(w, bodyH, d);
  body.translate(0, bodyH / 2, 0);
  const spire = new THREE.CylinderGeometry(0.2, w * 0.1, spH, 6);
  spire.translate(0, bodyH + spH / 2, 0);
  return [body, spire];
}
function makeTwinTower(w, d, h) {
  const gap = w * 0.1, tw = (w - gap) / 2;
  const h2 = h * (0.72 + Math.random() * 0.2);
  const podH = Math.min(h, h2) * 0.12;
  const pod = new THREE.BoxGeometry(w * 0.95, podH, d * 0.95);
  pod.translate(0, podH / 2, 0);
  const t1 = new THREE.BoxGeometry(tw * 0.9, h - podH, d * 0.75);
  t1.translate(-tw / 2 - gap / 2, podH + (h - podH) / 2, 0);
  const t2 = new THREE.BoxGeometry(tw * 0.9, h2 - podH, d * 0.75);
  t2.translate(tw / 2 + gap / 2, podH + (h2 - podH) / 2, 0);
  return [pod, t1, t2];
}
function makeBuildingParts(w, d, h) {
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
    this.canvas   = canvas;
    this.overlay  = overlay;
    this.active   = false;
    this.buildings = [];
    this.popupEl  = document.getElementById("city-popup");
    this.gridCols = 0;
    this.gridRows = 0;
    this._clock   = new THREE.Clock(false);
    this._animId  = null;
    this._hovered = null;
    this._gridReveal = 0;
    this._allMeshes  = [];

    /* Filter state */
    this._filters = {
      types: new Set(),   // empty = all pass
      minAmount: 0,
      maxAmount: Infinity,
    };
    this._allTxTypes = [];

    this._setupRenderer();
    this._setupScene();
    this._setupCamera();
    this._setupPost();
    this._setupControls();
    this._setupRaycast();
    this._setupFilterUI();
  }

  /* ── Renderer ─────────────────────────────────────────────────────────── */
  _setupRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas, antialias: true, alpha: false,
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
  }

  /* ── Scene + Stars (same as globe) ────────────────────────────────────── */
  _setupScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x000000);
    this._addStars();
  }

  _addStars() {
    const count = 8000;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count * 3; i += 3) {
      const r = 50 + Math.random() * 200;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      pos[i]     = r * Math.sin(phi) * Math.cos(theta);
      pos[i + 1] = r * Math.sin(phi) * Math.sin(theta);
      pos[i + 2] = r * Math.cos(phi);
    }
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.scene.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.15 })));
  }

  /* ── Camera ───────────────────────────────────────────────────────────── */
  _setupCamera() {
    this.camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.5, 2000);
  }

  /* ── Post-processing ──────────────────────────────────────────────────── */
  _setupPost() {
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight), 0.3, 0.6, 0.55,
    );
    this.composer.addPass(this.bloom);
  }

  /* ── Controls ─────────────────────────────────────────────────────────── */
  _setupControls() {
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 25;
    this.controls.maxDistance = 700;
    this.controls.maxPolarAngle = Math.PI * 0.48;
    this.controls.minPolarAngle = Math.PI * 0.02;
    this.controls.target.set(0, 20, 0);
    this.controls.enabled = false;
  }

  /* ── Raycaster ────────────────────────────────────────────────────────── */
  _setupRaycast() {
    this._ray   = new THREE.Raycaster();
    this._mouse = new THREE.Vector2();
    this.canvas.addEventListener("click",     e => this._onClick(e));
    this.canvas.addEventListener("mousemove", e => this._onHover(e));
  }

  /* ═════════════════════════════════════════════════════════════════════════
     FILTER UI  (created in JS, injected into #city-overlay)
     ═════════════════════════════════════════════════════════════════════════ */
  _setupFilterUI() {
    const panel = document.getElementById("city-filter-panel");
    if (!panel) return;
    this._filterPanel = panel;

    // Toggle
    const toggleBtn = document.getElementById("city-filter-btn");
    if (toggleBtn) {
      toggleBtn.addEventListener("click", () => {
        panel.classList.toggle("visible");
      });
    }

    // Close
    const closeBtn = document.getElementById("city-filter-close");
    if (closeBtn) {
      closeBtn.addEventListener("click", () => {
        panel.classList.remove("visible");
      });
    }

    // Axis info bubbles
    document.querySelectorAll("[data-axis-info]").forEach(el => {
      const key = el.getAttribute("data-axis-info");
      el.addEventListener("mouseenter", () => this._showInfoBubble(el, AXIS_DESCRIPTIONS[key]));
      el.addEventListener("mouseleave", () => this._hideInfoBubble());
    });
  }

  /** Populate filter checkboxes from actual tx data */
  _populateFilters(txs) {
    const types = new Set(txs.map(tx => tx.type || "Payment"));
    this._allTxTypes = [...types].sort();

    const container = document.getElementById("city-type-filters");
    if (!container) return;
    container.innerHTML = "";

    for (const t of this._allTxTypes) {
      const color = TX_COLORS[t] || DEFAULT_COLOR;
      const hex   = "#" + color.getHexString();
      const lbl   = document.createElement("label");
      lbl.className = "city-filter-label";
      lbl.innerHTML = `<input type="checkbox" class="city-type-cb" value="${esc(t)}" checked />
        <span style="color:${hex}">${esc(t)}</span>`;

      // Info icon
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

    // Wire up checkboxes
    container.querySelectorAll(".city-type-cb").forEach(cb => {
      cb.addEventListener("change", () => this._applyFilters());
    });

    // Toggle all
    const toggleAll = document.getElementById("city-toggle-types");
    if (toggleAll) {
      toggleAll.addEventListener("click", () => {
        const cbs = container.querySelectorAll(".city-type-cb");
        const allChecked = [...cbs].every(c => c.checked);
        cbs.forEach(c => { c.checked = !allChecked; });
        toggleAll.textContent = allChecked ? "[all]" : "[none]";
        this._applyFilters();
      });
    }

    // Amount range
    const minIn = document.getElementById("city-min-amount");
    const maxIn = document.getElementById("city-max-amount");
    if (minIn) minIn.addEventListener("input", () => this._applyFilters());
    if (maxIn) maxIn.addEventListener("input", () => this._applyFilters());

    // Field info bubbles
    document.querySelectorAll("[data-field-info]").forEach(el => {
      const key = el.getAttribute("data-field-info");
      if (FIELD_DESCRIPTIONS[key]) {
        el.addEventListener("mouseenter", () => this._showInfoBubble(el, FIELD_DESCRIPTIONS[key]));
        el.addEventListener("mouseleave", () => this._hideInfoBubble());
      }
    });

    this._filters.types.clear();
    this._filters.minAmount = 0;
    this._filters.maxAmount = Infinity;
  }

  _applyFilters() {
    const container = document.getElementById("city-type-filters");
    if (!container) return;

    const checked = new Set(
      [...container.querySelectorAll(".city-type-cb:checked")].map(c => c.value),
    );
    this._filters.types = checked.size === this._allTxTypes.length ? new Set() : checked;

    const minIn = document.getElementById("city-min-amount");
    const maxIn = document.getElementById("city-max-amount");
    this._filters.minAmount = minIn && minIn.value ? parseFloat(minIn.value) * 1e6 : 0;
    this._filters.maxAmount = maxIn && maxIn.value ? parseFloat(maxIn.value) * 1e6 : Infinity;

    // Update each building's filter target
    for (const b of this.buildings) {
      b.filterTarget = this._txPassesFilter(b.data) ? 1 : 0;
    }

    this._updateFilterCount();
  }

  _txPassesFilter(tx) {
    const t = tx.type || "Payment";
    if (this._filters.types.size > 0 && !this._filters.types.has(t)) return false;
    const drops = amtDrops(tx.amount);
    if (drops < this._filters.minAmount) return false;
    if (drops > this._filters.maxAmount) return false;
    return true;
  }

  _updateFilterCount() {
    const el = document.getElementById("city-filter-count");
    if (!el) return;
    const visible = this.buildings.filter(b => b.filterTarget === 1).length;
    el.textContent = `${visible} / ${this.buildings.length}`;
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

    // Clamp to viewport
    requestAnimationFrame(() => {
      const br = bubble.getBoundingClientRect();
      if (br.right > window.innerWidth - 10) {
        bubble.style.left = (window.innerWidth - br.width - 10) + "px";
      }
      if (br.bottom > window.innerHeight - 10) {
        bubble.style.top = (rect.top - br.height - 6) + "px";
      }
    });
  }

  _hideInfoBubble() {
    const bubble = document.getElementById("city-info-bubble");
    if (bubble) bubble.style.display = "none";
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
    this.controls.target.set(cx, 15, cz);

    // Less zoomed-in: camera farther away
    this._dive = {
      active: true, t: 0,
      from: new THREE.Vector3(cx, 450, cz + 15),
      to:   new THREE.Vector3(cx + 90, 100, cz + 120),
      look: new THREE.Vector3(cx, 10, cz),
    };
    this.camera.position.copy(this._dive.from);
    this.camera.lookAt(this._dive.look);
    this.controls.enabled = false;

    this._gridReveal = 0;
    this._clock.start();
    this._animate();

    this._resizeH = () => this._resize();
    window.addEventListener("resize", this._resizeH);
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

    // Hide filter panel
    const fp = document.getElementById("city-filter-panel");
    if (fp) fp.classList.remove("visible");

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
    this.buildings  = [];
    this._allMeshes = [];
    this._hovered   = null;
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

  /* ─── Grid allocation with multi-cell ───────────────────────────────── */
  _allocateGrid(txs) {
    const n = txs.length;
    const totalCells = Math.ceil(n * 1.35);
    this.gridCols = Math.max(3, Math.ceil(Math.sqrt(totalCells * 1.15)));
    this.gridRows = Math.max(3, Math.ceil(totalCells / this.gridCols));
    const occupied = Array.from({ length: this.gridRows }, () => new Array(this.gridCols).fill(false));
    const items = txs.map(tx => {
      const drops = amtDrops(tx.amount);
      return { tx, drops, t: dropsT(drops) };
    });
    items.sort((a, b) => b.drops - a.drops);
    const placements = [];
    for (const item of items) {
      let placed = false;
      if (item.t > 0.75)
        placed = this._tryPlace(occupied, 2, 2, item, placements);
      if (!placed && item.t > 0.45)
        placed = this._tryPlace(occupied, 2, 1, item, placements)
              || this._tryPlace(occupied, 1, 2, item, placements);
      if (!placed)
        this._tryPlace(occupied, 1, 1, item, placements);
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

  /* ─── Ground Grid ────────────────────────────────────────────────────── */
  _addGround(tw, td) {
    const pad = 120;
    const cx = (this.gridCols - 1) * FULL / 2;
    const cz = (this.gridRows - 1) * FULL / 2;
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

  /* ─── Buildings ──────────────────────────────────────────────────────── */
  _addBuildings(placements) {
    const cx = (this.gridCols - 1) * FULL / 2;
    const cz = (this.gridRows - 1) * FULL / 2;

    for (let i = 0; i < placements.length; i++) {
      const p  = placements[i];
      const tx = p.tx;
      const t  = p.t;
      const fw = p.cellW * CELL + Math.max(0, p.cellW - 1) * GAP;
      const fd = p.cellH * CELL + Math.max(0, p.cellH - 1) * GAP;
      const px = p.col * FULL + fw / 2;
      const pz = p.row * FULL + fd / 2;
      const h  = MIN_H + t * (MAX_H - MIN_H) * (0.78 + Math.random() * 0.44);
      const txType = tx.type || "Payment";
      const color  = (TX_COLORS[txType] || DEFAULT_COLOR).clone();
      const fill = 0.82 + Math.random() * 0.14;
      const geos = makeBuildingParts(fw * fill, fd * fill, h);

      const bodyMat = new THREE.MeshStandardMaterial({
        color: 0x0a0a12, emissive: color, emissiveIntensity: 0.04,
        metalness: 0.7, roughness: 0.45, transparent: true, opacity: 0.92,
      });
      const wireMat = new THREE.LineBasicMaterial({
        color: color.clone().multiplyScalar(0.45), transparent: true, opacity: 0.75,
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
        group, meshes, data: tx, height: h, color,
        bodyMat, wireMat,
        delay: 0.5 + (dist / maxDist) * 1.5,
        buildT: 0, hoverT: 0, hoverTarget: 0,
        filterT: 1, filterTarget: 1,   // 1 = visible, 0 = hidden
        drops: amtDrops(tx.amount),
      });
    }
    this._allMeshes = this.buildings.flatMap(b => b.meshes);
  }

  /* ─── Lighting ───────────────────────────────────────────────────────── */
  _addLights() {
    const amb = new THREE.AmbientLight(0x121220, 0.5);
    this._tag(amb);
    this.scene.add(amb);
    const dir = new THREE.DirectionalLight(0x334466, 0.35);
    dir.position.set(50, 100, 30);
    this._tag(dir);
    this.scene.add(dir);
  }

  /* ═════════════════════════════════════════════════════════════════════════
     ANIMATION
     ═════════════════════════════════════════════════════════════════════════ */
  _animate() {
    if (!this.active) return;
    this._animId = requestAnimationFrame(() => this._animate());
    const dt = this._clock.getDelta();
    const el = this._clock.elapsedTime;

    /* Camera dive */
    if (this._dive.active) {
      this._dive.t += dt * 0.28;
      const raw = Math.min(this._dive.t, 1);
      const ease = 1 - Math.pow(1 - raw, 3);
      this.camera.position.lerpVectors(this._dive.from, this._dive.to, ease);
      this.camera.lookAt(this._dive.look);
      if (raw >= 1) { this._dive.active = false; this.controls.enabled = true; }
    }

    /* Grid reveal */
    this._gridReveal += dt * 100;
    if (this._gridMat) this._gridMat.uniforms.uReveal.value = this._gridReveal;

    /* Buildings */
    for (const b of this.buildings) {
      // Rise
      const since = el - b.delay;
      if (since < 0) b.buildT = 0;
      else b.buildT = Math.min(1, 1 - Math.pow(1 - Math.min(since / BUILD_DUR, 1), 3.5));

      // Filter animation (smooth shrink / grow)
      const filterSpeed = dt / FILTER_DUR;
      if (b.filterTarget === 0) {
        b.filterT = Math.max(0, b.filterT - filterSpeed);
      } else {
        b.filterT = Math.min(1, b.filterT + filterSpeed);
      }

      // Hover
      b.hoverT += (b.hoverTarget - b.hoverT) * Math.min(1, dt * 10);

      // Combined scale
      const vis = b.buildT * b.filterT;
      b.group.scale.set(
        (1 + b.hoverT * 0.025) * Math.max(vis, 0.001),
        vis * (1 + b.hoverT * 0.02),
        (1 + b.hoverT * 0.025) * Math.max(vis, 0.001),
      );
      b.group.visible = b.filterT > 0.005;

      // Hover material
      b.bodyMat.emissiveIntensity = 0.04 + b.hoverT * 0.12;
      b.wireMat.color.copy(b.color).multiplyScalar(0.45 + b.hoverT * 0.55);
    }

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
    const visible = this.buildings.filter(b => b.filterT > 0.5).flatMap(b => b.meshes);
    const hits = this._ray.intersectObjects(visible, false);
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
    const visible = this.buildings.filter(b => b.filterT > 0.5).flatMap(b => b.meshes);
    const hits = this._ray.intersectObjects(visible, false);
    const prev = this._hovered;
    this._hovered = null;
    if (hits.length) {
      const idx = hits[0].object.userData.buildingIdx;
      if (idx !== undefined) {
        this._hovered = this.buildings[idx];
        this._hovered.hoverTarget = 1;
      }
    }
    if (prev && prev !== this._hovered) prev.hoverTarget = 0;
    this.canvas.style.cursor = this._hovered ? "pointer" : "default";
  }

  /* ─── Enhanced popup ─────────────────────────────────────────────────── */
  _showPopup(b) {
    if (!this.popupEl) return;
    const tx     = b.data;
    const txType = tx.type || "Unknown";
    const color  = TX_COLORS[txType] || DEFAULT_COLOR;
    const hex    = "#" + color.getHexString();
    const hash    = tx.hash        || "--";
    const account = tx.account     || "--";
    const dest    = tx.destination || "--";
    const amount  = tx.amount      || "--";
    const fee     = tx.fee         || "--";

    const amtS = fmtAmount(amount);
    const feeS = fee !== "--" ? fmtXRP(fee) : "--";
    const dropsRaw = amtDrops(amount);
    const dropsXRP = (dropsRaw / 1e6).toFixed(2);
    const desc = TX_DESCRIPTIONS[txType] || "A transaction on the XRP Ledger.";

    this.popupEl.innerHTML = `
      <button class="close-btn" id="city-popup-close">&times;</button>
      <h3 style="color:${hex};margin:0 0 6px;font-size:13px;letter-spacing:2px;
          border-bottom:1px solid ${hex}33;padding-bottom:8px;text-transform:uppercase;">
        ${esc(txType)}</h3>
      <div class="city-popup-desc">${esc(desc)}</div>
      <div class="city-popup-fields">
        <div class="field"><span class="label" data-popup-info="Hash">Hash ⓘ</span> ${esc(hash.substring(0, 16))}...</div>
        <div class="field"><span class="label" data-popup-info="Account">Account ⓘ</span> ${esc(account.substring(0, 20))}...</div>
        ${dest !== "--" ? `<div class="field"><span class="label" data-popup-info="Destination">Dest ⓘ</span> ${esc(dest.substring(0, 20))}...</div>` : ""}
        <div class="field"><span class="label" data-popup-info="Amount">Amount ⓘ</span> ${amtS}</div>
        <div class="field"><span class="label" data-popup-info="Fee">Fee ⓘ</span> ${feeS}</div>
        <div class="field"><span class="label" data-popup-info="Building Height">Height ⓘ</span> ${b.height.toFixed(0)}u (~${dropsXRP} XRP)</div>
      </div>`;

    this.popupEl.classList.add("visible");

    document.getElementById("city-popup-close")?.addEventListener("click", () => {
      this.popupEl.classList.remove("visible");
    });

    // Info bubbles on popup fields
    this.popupEl.querySelectorAll("[data-popup-info]").forEach(el => {
      const key = el.getAttribute("data-popup-info");
      if (FIELD_DESCRIPTIONS[key]) {
        el.style.cursor = "help";
        el.addEventListener("mouseenter", () => this._showInfoBubble(el, FIELD_DESCRIPTIONS[key]));
        el.addEventListener("mouseleave", () => this._hideInfoBubble());
      }
    });
  }
}
