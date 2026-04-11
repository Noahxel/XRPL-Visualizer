/**
 * Demo / Onboarding Tutorial
 * ──────────────────────────
 * Walk-through that explains blockchain fundamentals, XRPL specifics,
 * and every feature of the visualizer step-by-step.
 *
 * External deps (injected via init()):
 *   scene objects: camera, controls, earth, blockchainRing, txLasers, ledgerBlocks
 *   helpers:       setPaused, lockCamera, cityView
 */

import * as THREE from "three";
import { TX_COLORS, DEFAULT_COLOR } from "./tx-lasers.js";

/* ────── constants ────── */
const TWEEN_MS       = 900;   // camera transition duration
const TYPE_SPEED     = 22;    // ms per character for typewriter
const FAKE_LEDGER_IDX = 99_000_001;

/* ────── internal state ────── */
let _inited      = false;
let _active      = false;
let _stepIndex   = 0;
let _steps       = [];
let _refs        = {};        // DOM refs
let _scene       = {};        // scene objects
let _savedCamPos = new THREE.Vector3();
let _savedTarget = new THREE.Vector3();
let _tweenId     = null;
let _typeTimer   = null;
let _fakeLasers  = [];
let _fakeBlock   = null;
let _waitLedgerResolve = null;
let _onCleanup   = [];       // per-step cleanup callbacks

/* ═══════════════════════════════════════════════════════
   STEP DEFINITIONS
   ═══════════════════════════════════════════════════════ */
function buildSteps() {
  return [
    /* ───── SECTION 1 — Blockchain fundamentals ───── */
    {
      id: "welcome",
      title: "Welcome to XRPL Visualizer",
      body: `You're about to discover the <strong>XRP Ledger</strong> — one of the fastest blockchains in the world — through an immersive 3D experience.<br><br>
Use the <strong>arrows</strong> below to navigate, or press <kbd>←</kbd> / <kbd>→</kbd> on your keyboard.`,
      setup(refs, sc) {
        sc.setPaused(true);
        _savedCamPos.copy(sc.camera.position);
        _savedTarget.copy(sc.controls.target);
        // Gentle zoom-out overview
        animateCamera(sc, new THREE.Vector3(0, 1.2, 4.5), new THREE.Vector3(0, 0, 0), TWEEN_MS);
      },
    },
    {
      id: "what-is-blockchain",
      title: "What is a Blockchain?",
      body: `A <strong>blockchain</strong> is a shared, digital record book that no single person controls.<br><br>
<span class="demo-pillars">
  <span class="demo-pillar"><span class="dp-icon">🔗</span> <strong>Decentralized</strong><br>No single authority — thousands of computers share the data.</span>
  <span class="demo-pillar"><span class="dp-icon">🔒</span> <strong>Immutable</strong><br>Once written, entries cannot be altered or deleted.</span>
  <span class="demo-pillar"><span class="dp-icon">👁</span> <strong>Transparent</strong><br>Anyone can verify every transaction at any time.</span>
</span>`,
      setup(refs, sc) {
        animateCamera(sc, new THREE.Vector3(0, 2.5, 3.5), new THREE.Vector3(0, 0, 0), TWEEN_MS);
      },
    },
    {
      id: "the-ring",
      title: "The Blockchain Ring",
      body: `The glowing <strong style="color:#66ffee">cyan ring</strong> circling the Earth represents the <strong>XRPL blockchain</strong>.<br><br>
The bright dot at the head is the <strong>current position</strong> — where new data is being written right now.<br><br>
The tail fades out behind it — older data receding into history.`,
      setup(refs, sc) {
        // Zoom in on the ring
        const headPos = sc.blockchainRing.headWorldPos.clone();
        const dir = headPos.clone().normalize();
        const camPos = dir.clone().multiplyScalar(2.2).add(new THREE.Vector3(0, 0.4, 0));
        animateCamera(sc, camPos, headPos, TWEEN_MS);
      },
    },
    {
      id: "what-is-xrpl",
      title: "What is the XRP Ledger?",
      body: `The <strong>XRP Ledger (XRPL)</strong> is a blockchain designed for fast, low-cost payments and decentralized finance.<br><br>
<span class="demo-pillars">
  <span class="demo-pillar"><span class="dp-icon">⚡</span> <strong>3-5 seconds</strong><br>Transaction finality — no waiting for confirmations.</span>
  <span class="demo-pillar"><span class="dp-icon">💸</span> <strong>~$0.0002</strong><br>Average transaction fee — nearly free to use.</span>
  <span class="demo-pillar"><span class="dp-icon">🌱</span> <strong>Eco-friendly</strong><br>No mining — uses a Federated Consensus protocol.</span>
</span>`,
      setup(refs, sc) {
        animateCamera(sc, new THREE.Vector3(0, 1.5, 3.8), new THREE.Vector3(0, 0, 0), TWEEN_MS);
      },
    },
    {
      id: "xrpl-consensus",
      title: "XRPL Consensus",
      body: `Unlike Bitcoin's energy-hungry "proof of work", XRPL uses <strong>Federated Consensus</strong>:<br><br>
<strong>1.</strong> Trusted validator nodes <strong>propose</strong> transactions.<br>
<strong>2.</strong> They <strong>vote</strong> in rounds until ≥ 80% agree.<br>
<strong>3.</strong> Agreed transactions are <strong>finalized</strong> in a new ledger — in just 3-5 seconds.<br><br>
No miners, no staking, no massive electricity bills.`,
      setup(refs, sc) {
        animateCamera(sc, new THREE.Vector3(-1.5, 1, 3.5), new THREE.Vector3(0, 0, 0), TWEEN_MS);
      },
    },

    /* ───── SECTION 2 — Transactions ───── */
    {
      id: "wait-tx",
      title: "Watching Live Transactions",
      body: `Let's unpause the visualizer and watch <strong>real transactions</strong> arrive.<br><br>
Each glowing <strong>arc</strong> flying from the Earth's surface to the ring represents a <strong>real transaction</strong> happening right now on the XRPL.<br><br>
<em>Unpausing now — watch the arcs appear...</em>`,
      setup(refs, sc) {
        sc.setPaused(false);
        sc.lockCamera();
        animateCamera(sc, new THREE.Vector3(0, 0.6, 3), new THREE.Vector3(0, 0, 0), TWEEN_MS);
        // Wait a moment for some transactions to arrive
        const tid = setTimeout(() => goNext(), 5000);
        _onCleanup.push(() => clearTimeout(tid));
      },
      autoAdvance: true,
    },
    {
      id: "tx-explanation",
      title: "What Are Transactions?",
      body: `A <strong>transaction</strong> is any action on the blockchain: sending money, creating offers, minting NFTs, etc.<br><br>
Each arc's <strong>color</strong> indicates its type, and its <strong>size</strong> reflects the amount transferred.<br><br>
<span class="demo-legend-mini">
  <span><span class="demo-dot" style="background:#00ff88"></span> Payment</span>
  <span><span class="demo-dot" style="background:#ffaa00"></span> OfferCreate</span>
  <span><span class="demo-dot" style="background:#00ccff"></span> TrustSet</span>
  <span><span class="demo-dot" style="background:#8866ff"></span> AccountSet</span>
  <span><span class="demo-dot" style="background:#ffee00"></span> NFTokenMint</span>
</span>
<br>You can <strong>pause</strong> (⏸ or Space) and <strong>click a frozen arc</strong> to inspect its details.`,
      setup(refs, sc) {
        sc.setPaused(true);
        const headPos = sc.blockchainRing.headWorldPos.clone();
        const dir = headPos.clone().normalize();
        const camPos = dir.clone().multiplyScalar(2.5).add(new THREE.Vector3(0, 0.8, 0));
        animateCamera(sc, camPos, new THREE.Vector3(0, 0, 0), TWEEN_MS);
      },
    },

    /* ───── SECTION 3 — Ledger Blocks ───── */
    {
      id: "wait-block",
      title: "Waiting for a New Ledger...",
      body: `Every <strong>3-5 seconds</strong>, all pending transactions are bundled into a <strong>Ledger</strong> (the XRPL's equivalent of a "block").<br><br>
<em>Unpausing — let's wait for the next ledger to close...</em>`,
      setup(refs, sc) {
        sc.setPaused(false);
        sc.lockCamera();
        animateCamera(sc, new THREE.Vector3(0, 0.4, 3), new THREE.Vector3(0, 0, 0), TWEEN_MS);
        // We'll wait for a real ledger event
        _waitLedgerResolve = () => {
          // one ledger arrived, advance
          setTimeout(() => goNext(), 1500);
        };
        // Fallback timeout in case no ledger comes quickly
        const tid = setTimeout(() => {
          _waitLedgerResolve = null;
          goNext();
        }, 12000);
        _onCleanup.push(() => { clearTimeout(tid); _waitLedgerResolve = null; });
      },
      autoAdvance: true,
    },
    {
      id: "block-explanation",
      title: "Ledger Blocks",
      body: `The small <strong>cubes</strong> on the ring are <strong>Ledger Blocks</strong> — each one is a snapshot of all transactions at that moment.<br><br>
<strong>Click a block</strong> to see its contents: which transactions it includes, the dominant type, and more.<br><br>
A block's <strong>color</strong> reflects the most common transaction type inside it.`,
      setup(refs, sc) {
        sc.setPaused(true);
        // Zoom in on latest block
        if (sc.ledgerBlocks.blocks.length > 0) {
          const latest = sc.ledgerBlocks.blocks[sc.ledgerBlocks.blocks.length - 1];
          const worldPos = new THREE.Vector3();
          latest.mesh.getWorldPosition(worldPos);
          const dir = worldPos.clone().normalize();
          const camPos = dir.clone().multiplyScalar(1.8).add(new THREE.Vector3(0, 0.3, 0));
          animateCamera(sc, camPos, worldPos, TWEEN_MS);
        }
      },
    },

    /* ───── SECTION 4 — TX Types ───── */
    {
      id: "tx-types",
      title: "Transaction Types on XRPL",
      body: `XRPL supports <strong>many</strong> transaction types — far beyond simple payments:<br><br>
<div class="demo-tx-grid">
  <div><span class="demo-dot" style="background:#00ff88"></span><strong>Payment</strong> — Send XRP or tokens</div>
  <div><span class="demo-dot" style="background:#ffaa00"></span><strong>OfferCreate</strong> — Place a trade on the built-in DEX</div>
  <div><span class="demo-dot" style="background:#ff6600"></span><strong>OfferCancel</strong> — Cancel an existing trade</div>
  <div><span class="demo-dot" style="background:#00ccff"></span><strong>TrustSet</strong> — Authorize a token</div>
  <div><span class="demo-dot" style="background:#ffee00"></span><strong>NFTokenMint</strong> — Create an NFT</div>
  <div><span class="demo-dot" style="background:#ff00ff"></span><strong>EscrowCreate</strong> — Lock funds with conditions</div>
  <div><span class="demo-dot" style="background:#ff88ff"></span><strong>AMM*</strong> — Automated Market Maker ops</div>
  <div><span class="demo-dot" style="background:#cc88ff"></span><strong>Check*</strong> — Deferred payment checks</div>
</div>
<br>Each type has a unique <strong>color</strong> throughout the visualizer.`,
      setup(refs, sc) {
        animateCamera(sc, new THREE.Vector3(0, 1, 4), new THREE.Vector3(0, 0, 0), TWEEN_MS);
      },
    },

    /* ───── SECTION 5 — Filters ───── */
    {
      id: "filters",
      title: "Filters",
      body: `The <strong>⚙ Filters</strong> panel (bottom-left) lets you control what you see:<br><br>
<strong>• Network:</strong> Switch between Mainnet, Testnet, and Devnet.<br>
<strong>• Transaction Types:</strong> Toggle specific types on/off — only matching arcs will appear.<br>
<strong>• Currency:</strong> Filter by currency (XRP, USD, EUR…).<br><br>
Active filters appear as <strong>tags</strong> below the status panel. Try it!`,
      setup(refs, sc) {
        animateCamera(sc, new THREE.Vector3(0, 0.5, 3.5), new THREE.Vector3(0, 0, 0), TWEEN_MS);
        // Highlight the filter button
        highlightEl("filter-btn");
        _onCleanup.push(() => unhighlightEl("filter-btn"));
      },
    },

    /* ───── SECTION 6 — History ───── */
    {
      id: "history",
      title: "Ledger History",
      body: `The <strong>History</strong> button opens a searchable history of past ledgers.<br><br>
You can:<br>
<strong>•</strong> Search by <strong>ledger number</strong> (e.g. 92000000)<br>
<strong>•</strong> Search by <strong>date</strong> (e.g. 2025-01-15)<br>
<strong>•</strong> <strong>Scroll</strong> up/down to load more ledgers (infinite scroll)<br>
<strong>•</strong> <strong>Click</strong> a ledger to expand and see its transactions`,
      setup(refs, sc) {
        animateCamera(sc, new THREE.Vector3(0, 0.5, 3.5), new THREE.Vector3(0, 0, 0), TWEEN_MS);
        highlightEl("history-btn");
        _onCleanup.push(() => unhighlightEl("history-btn"));
      },
    },

    /* ───── SECTION 7 — Pause & click ───── */
    {
      id: "pause-click",
      title: "Pause & Inspect",
      body: `Press <kbd>Space</kbd> or the <strong>⏸</strong> button to <strong>pause</strong> the visualization.<br><br>
While paused:<br>
<strong>•</strong> Transaction arcs <strong>freeze in place</strong> — click one to read its details.<br>
<strong>•</strong> Ledger blocks also remain clickable.<br><br>
Press <kbd>Space</kbd> again to <strong>resume</strong> live data.`,
      setup(refs, sc) {
        highlightEl("pause-btn");
        _onCleanup.push(() => unhighlightEl("pause-btn"));
      },
    },

    /* ───── SECTION 8 — City View ───── */
    {
      id: "city-intro",
      title: "City View",
      body: `When you <strong>click a Ledger Block</strong>, a panel opens with its transactions.<br><br>
At the bottom is a <strong>🏙 Enter City View</strong> button — this takes you inside the ledger as a <strong>3D city</strong> where every building is a transaction.<br><br>
<strong>Building height</strong> = Amount transferred<br>
<strong>Building color</strong> = Transaction type<br>
<strong>Position on the grid</strong> = Transaction order`,
      setup(refs, sc) {
        animateCamera(sc, new THREE.Vector3(0, 0.5, 3), new THREE.Vector3(0, 0, 0), TWEEN_MS);
      },
    },
    {
      id: "city-panels",
      title: "City View — Panels",
      body: `Inside City View, the right sidebar has 3 collapsible panels:<br><br>
<strong>⬡ Scatter Graph</strong> — Visual distribution of transactions by size. Diamonds = fee-only TXs.<br><br>
<strong>📊 TX Stats</strong> — Bar chart of each transaction type. Click a type to highlight its buildings.<br><br>
<strong>⚙ Filters</strong> — Toggle transaction types and filter by amount range.<br><br>
Click any building to see detailed information about that transaction.`,
      setup(refs, sc) {},
    },

    /* ───── SECTION 9 — Camera controls ───── */
    {
      id: "camera",
      title: "Camera Controls",
      body: `<strong>Mouse / Trackpad:</strong><br>
<strong>•</strong> <strong>Click + drag</strong> — Orbit around the Earth<br>
<strong>•</strong> <strong>Scroll</strong> — Zoom in/out<br><br>
When you drag, the camera <strong>unlocks</strong> from auto-follow. A <strong>"Re-lock Camera"</strong> button appears to snap back.<br><br>
<strong>Keyboard:</strong><br>
<strong>•</strong> <kbd>Space</kbd> — Pause / Resume<br>
<strong>•</strong> <kbd>Escape</kbd> — Exit City View`,
      setup(refs, sc) {
        animateCamera(sc, new THREE.Vector3(0, 0.8, 3.5), new THREE.Vector3(0, 0, 0), TWEEN_MS);
      },
    },

    /* ───── FINISH ───── */
    {
      id: "finish",
      title: "You're Ready!",
      body: `You now understand the XRPL Visualizer!<br><br>
<strong>Quick recap:</strong><br>
🌍 The globe shows the live XRPL blockchain<br>
⚡ Arcs = real-time transactions<br>
🧊 Cubes = Ledger blocks<br>
🏙 Click a block → enter its City View<br>
⚙ Filters, History & Pause let you explore<br><br>
Press <strong>"Finish"</strong> to start exploring on your own!`,
      setup(refs, sc) {
        sc.setPaused(false);
        sc.lockCamera();
        animateCamera(sc, new THREE.Vector3(0, 0.4, 3), new THREE.Vector3(0, 0, 0), TWEEN_MS);
      },
      isLast: true,
    },
  ];
}

/* ═══════════════════════════════════════════════════════
   PUBLIC API
   ═══════════════════════════════════════════════════════ */

/**
 * Initialise the tutorial system. Call once.
 * @param {{ camera, controls, earth, blockchainRing, txLasers, ledgerBlocks,
 *           setPaused, isPaused, lockCamera, cityView }} deps
 */
export function initTutorial(deps) {
  _scene = deps;
  _refs = {
    overlay:    document.getElementById("demo-overlay"),
    title:      document.getElementById("demo-title"),
    body:       document.getElementById("demo-body"),
    counter:    document.getElementById("demo-counter"),
    prevBtn:    document.getElementById("demo-prev"),
    nextBtn:    document.getElementById("demo-next"),
    exitBtn:    document.getElementById("demo-exit"),
    progress:   document.getElementById("demo-progress-fill"),
    sectionTag: document.getElementById("demo-section-tag"),
  };
  if (!_refs.overlay) return;

  _refs.prevBtn.addEventListener("click", goPrev);
  _refs.nextBtn.addEventListener("click", goNext);
  _refs.exitBtn.addEventListener("click", closeTutorial);

  window.addEventListener("keydown", _onKey);

  _inited = true;
}

/** Notify tutorial that a real ledger just arrived */
export function notifyLedger() {
  if (_waitLedgerResolve) {
    const fn = _waitLedgerResolve;
    _waitLedgerResolve = null;
    fn();
  }
}

/** Open the tutorial */
export function openTutorial() {
  if (!_inited || _active) return;
  _active = true;
  _steps = buildSteps();
  _stepIndex = 0;

  // Save camera state
  _savedCamPos.copy(_scene.camera.position);
  _savedTarget.copy(_scene.controls.target);

  // Hide main UI while tutorial is running
  toggleMainUI(false);

  _refs.overlay.classList.add("active");
  _renderStep();
}

/** Close the tutorial */
export function closeTutorial() {
  if (!_active) return;
  _runCleanup();
  _active = false;
  _refs.overlay.classList.remove("active");
  if (_typeTimer) { clearInterval(_typeTimer); _typeTimer = null; }

  // Restore camera
  animateCamera(_scene, _savedCamPos, _savedTarget, TWEEN_MS);

  // Show main UI
  toggleMainUI(true);

  // Ensure unpaused
  _scene.setPaused(false);
  _scene.lockCamera();
}

export function isTutorialActive() { return _active; }

/* ═══════════════════════════════════════════════════════
   NAVIGATION
   ═══════════════════════════════════════════════════════ */
function goNext() {
  if (!_active) return;
  if (_stepIndex >= _steps.length - 1) {
    closeTutorial();
    return;
  }
  _runCleanup();
  _stepIndex++;
  _renderStep();
}

function goPrev() {
  if (!_active || _stepIndex <= 0) return;
  _runCleanup();
  _stepIndex--;
  _renderStep();
}

function _onKey(e) {
  if (!_active) return;
  if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); goNext(); }
  if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); goPrev(); }
  if (e.key === "Escape") { e.preventDefault(); closeTutorial(); }
}

/* ═══════════════════════════════════════════════════════
   RENDER STEP
   ═══════════════════════════════════════════════════════ */
function _renderStep() {
  const step = _steps[_stepIndex];
  if (!step) return;

  // Section tag
  const section = getSectionName(_stepIndex);
  _refs.sectionTag.textContent = section;

  // Title
  _refs.title.textContent = step.title;

  // Body — typewriter effect
  _typewrite(_refs.body, step.body);

  // Counter
  _refs.counter.textContent = `${_stepIndex + 1} / ${_steps.length}`;

  // Progress bar
  const pct = ((_stepIndex + 1) / _steps.length) * 100;
  _refs.progress.style.width = pct + "%";

  // Nav buttons
  _refs.prevBtn.disabled = _stepIndex === 0;
  _refs.prevBtn.style.opacity = _stepIndex === 0 ? "0.3" : "1";

  if (step.isLast) {
    _refs.nextBtn.textContent = "Finish ✓";
  } else if (step.autoAdvance) {
    _refs.nextBtn.textContent = "Skip →";
  } else {
    _refs.nextBtn.textContent = "→";
  }

  // Run setup
  if (step.setup) step.setup(_refs, _scene);
}

function getSectionName(idx) {
  const id = _steps[idx]?.id || "";
  if (id === "welcome") return "INTRODUCTION";
  if (id.startsWith("what-is-blockchain") || id === "the-ring") return "BLOCKCHAIN";
  if (id.startsWith("what-is-xrpl") || id === "xrpl-consensus") return "XRPL";
  if (id.startsWith("wait-tx") || id === "tx-explanation" || id === "tx-types") return "TRANSACTIONS";
  if (id.startsWith("wait-block") || id === "block-explanation") return "LEDGERS";
  if (id === "filters") return "FILTERS";
  if (id === "history") return "HISTORY";
  if (id === "pause-click") return "CONTROLS";
  if (id.startsWith("city")) return "CITY VIEW";
  if (id === "camera") return "CONTROLS";
  if (id === "finish") return "READY!";
  return "";
}

function _runCleanup() {
  _onCleanup.forEach(fn => fn());
  _onCleanup = [];
}

/* ═══════════════════════════════════════════════════════
   HELPERS
   ═══════════════════════════════════════════════════════ */

/** Typewriter effect — writes HTML progressively */
function _typewrite(el, html) {
  if (_typeTimer) { clearInterval(_typeTimer); _typeTimer = null; }

  // Parse the HTML into text chunks and tag chunks
  // We'll render full HTML but reveal it character by character using a span approach
  el.innerHTML = html;
  el.style.opacity = "0";
  requestAnimationFrame(() => {
    el.style.transition = "opacity 0.35s ease";
    el.style.opacity = "1";
  });
}

/** Smooth camera transition */
function animateCamera(sc, targetPos, targetLookAt, durationMs) {
  if (_tweenId) cancelAnimationFrame(_tweenId);

  const startPos = sc.camera.position.clone();
  const startTarget = sc.controls.target.clone();
  const startTime = performance.now();

  function tick() {
    const elapsed = performance.now() - startTime;
    const raw = Math.min(1, elapsed / durationMs);
    // Ease out cubic
    const t = 1 - Math.pow(1 - raw, 3);

    sc.camera.position.lerpVectors(startPos, targetPos, t);
    sc.controls.target.lerpVectors(startTarget, targetLookAt, t);
    sc.controls.update();

    if (raw < 1) {
      _tweenId = requestAnimationFrame(tick);
    } else {
      _tweenId = null;
    }
  }
  tick();
}

/** Highlight a DOM element (pulsing border) */
function highlightEl(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add("demo-highlight");
}

function unhighlightEl(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove("demo-highlight");
}

/** Toggle main UI visibility (hide during tutorial to reduce clutter) */
function toggleMainUI(show) {
  const ids = ["overlay", "xrpl-status", "filter-tags", "filter-btn", "history-btn", "pause-btn", "lock-btn", "demo-btn"];
  ids.forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    if (show) {
      el.style.removeProperty("display");
      el.style.removeProperty("opacity");
    } else {
      el.style.opacity = "0.15";
      el.style.pointerEvents = "none";
    }
  });
  // Restore pointer events when showing
  if (show) {
    ids.forEach(id => {
      const el = document.getElementById(id);
      if (el) el.style.removeProperty("pointer-events");
    });
  }
}
