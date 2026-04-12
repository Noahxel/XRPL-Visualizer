/**
 * Demo / Onboarding Tutorial  — v2
 * ─────────────────────────────────
 * Complete guided tour: blockchain basics → XRPL → live data → city view deep-dive.
 * Never auto-advances — the user always decides when to go next.
 *
 * External deps (injected via init()):
 *   scene objects: camera, controls, earth, blockchainRing, txLasers, ledgerBlocks
 *   helpers:       setPaused, isPaused, lockCamera, cityView
 */

import * as THREE from "three";
import { TX_COLORS, DEFAULT_COLOR } from "./tx-lasers.js";

/* ────── constants ────── */
const TWEEN_MS = 1000;

/* ────── internal state ────── */
let _inited = false;
let _active = false;
let _stepIndex = 0;
let _steps = [];
let _refs = {};
let _scene = {};
let _savedCamPos = new THREE.Vector3();
let _savedTarget = new THREE.Vector3();
let _tweenId = null;
let _typeTimer = null;
let _waitLedgerResolve = null;
let _onCleanup = [];
let _headGlow = null;          // glow sphere around blockchain ring head
let _inCityDemo = false;       // true when city view is open inside demo

/* ═══════════════════════════════════════════════════════════════════════════
   FAKE BLOCK DATA — showcases every major TX type
   ═══════════════════════════════════════════════════════════════════════════ */
function buildFakeBlock() {
  const txs = [
    { type: "Payment",             hash: "A1B2C3D4E5F60001", account: "rDemoAlice11111111", destination: "rDemoBob22222222222", amount: "50000000",  fee: "12" },
    { type: "Payment",             hash: "A1B2C3D4E5F60002", account: "rDemoCharlie33333", destination: "rDemoDiana4444444",  amount: "120000000", fee: "12" },
    { type: "Payment",             hash: "A1B2C3D4E5F60003", account: "rDemoEve555555555", destination: "rDemoFrank6666666",  amount: { value: "250.00", currency: "USD" }, fee: "12" },
    { type: "OfferCreate",         hash: "A1B2C3D4E5F60004", account: "rDemoTrader777777", destination: "--", amount: "--", fee: "15" },
    { type: "OfferCreate",         hash: "A1B2C3D4E5F60005", account: "rDemoMaker8888888", destination: "--", amount: "--", fee: "15" },
    { type: "OfferCancel",         hash: "A1B2C3D4E5F60006", account: "rDemoTrader777777", destination: "--", amount: "--", fee: "12" },
    { type: "TrustSet",            hash: "A1B2C3D4E5F60007", account: "rDemoUser999999999", destination: "--", amount: "--", fee: "12" },
    { type: "AccountSet",          hash: "A1B2C3D4E5F60008", account: "rDemoAdmin0000000", destination: "--", amount: "--", fee: "12" },
    { type: "NFTokenMint",         hash: "A1B2C3D4E5F60009", account: "rDemoArtist111111", destination: "--", amount: "--", fee: "12" },
    { type: "NFTokenBurn",         hash: "A1B2C3D4E5F6000A", account: "rDemoArtist111111", destination: "--", amount: "--", fee: "12" },
    { type: "NFTokenCreateOffer",  hash: "A1B2C3D4E5F6000B", account: "rDemoBuyer2222222", destination: "rDemoArtist111111", amount: "30000000",  fee: "12" },
    { type: "NFTokenAcceptOffer",  hash: "A1B2C3D4E5F6000C", account: "rDemoArtist111111", destination: "--", amount: "--", fee: "12" },
    { type: "EscrowCreate",        hash: "A1B2C3D4E5F6000D", account: "rDemoEscrow333333", destination: "rDemoVendor4444444", amount: "500000000", fee: "12" },
    { type: "EscrowFinish",        hash: "A1B2C3D4E5F6000E", account: "rDemoVendor4444444", destination: "--", amount: "--", fee: "12" },
    { type: "EscrowCancel",        hash: "A1B2C3D4E5F6000F", account: "rDemoEscrow333333", destination: "--", amount: "--", fee: "12" },
    { type: "CheckCreate",         hash: "A1B2C3D4E5F60010", account: "rDemoSender555555", destination: "rDemoRecv666666666", amount: "75000000",  fee: "12" },
    { type: "CheckCash",           hash: "A1B2C3D4E5F60011", account: "rDemoRecv666666666", destination: "--", amount: "75000000",  fee: "12" },
    { type: "PaymentChannelCreate",hash: "A1B2C3D4E5F60012", account: "rDemoStream777777", destination: "rDemoWatch8888888", amount: "200000000", fee: "12" },
    { type: "AMMCreate",           hash: "A1B2C3D4E5F60013", account: "rDemoLP999999999",  destination: "--", amount: "1000000000", fee: "15" },
    { type: "AMMDeposit",          hash: "A1B2C3D4E5F60014", account: "rDemoLP999999999",  destination: "--", amount: "500000000",  fee: "12" },
    { type: "AMMWithdraw",         hash: "A1B2C3D4E5F60015", account: "rDemoLP999999999",  destination: "--", amount: "250000000",  fee: "12" },
    { type: "AMMVote",             hash: "A1B2C3D4E5F60016", account: "rDemoVoter000000",  destination: "--", amount: "--", fee: "12" },
    { type: "SetRegularKey",       hash: "A1B2C3D4E5F60017", account: "rDemoSecure111111", destination: "--", amount: "--", fee: "12" },
    { type: "SignerListSet",       hash: "A1B2C3D4E5F60018", account: "rDemoMulti2222222", destination: "--", amount: "--", fee: "12" },
    { type: "DepositPreauth",      hash: "A1B2C3D4E5F60019", account: "rDemoAuth33333333", destination: "--", amount: "--", fee: "12" },
    { type: "Clawback",            hash: "A1B2C3D4E5F6001A", account: "rDemoIssuer444444", destination: "rDemoHolder5555555", amount: "10000000",  fee: "12" },
    { type: "URITokenMint",        hash: "A1B2C3D4E5F6001B", account: "rDemoCreator66666", destination: "--", amount: "--", fee: "12" },
  ];
  return {
    ledger_index: 99_000_001,
    txn_count: txs.length,
    close_time: Math.floor(Date.now() / 1000) - 946684800,
    transactions: txs,
    dominantType: "Payment",
  };
}

/* ═══════════════════════════════════════════════════════════════════════════
   STEP DEFINITIONS
   ═══════════════════════════════════════════════════════════════════════════ */
function buildSteps() {
  return [
    /* ─── 1 · Welcome ─────────────────────────────── */
    {
      id: "welcome",
      section: "INTRODUCTION",
      title: "Welcome to XRPL Visualizer",
      body: `You're about to discover the <strong>XRP Ledger</strong> — one of the fastest blockchains in the world — through an immersive 3D experience.<br><br>
Use the <strong>arrows</strong> below (or <kbd>←</kbd> / <kbd>→</kbd> keys) to navigate at your own pace.`,
      setup(sc) {
        sc.setPaused(true);
        _savedCamPos.copy(sc.camera.position);
        _savedTarget.copy(sc.controls.target);
        animateCamera(sc, new THREE.Vector3(0, 1.2, 4.5), new THREE.Vector3(0, 0, 0));
      },
    },

    /* ─── 2 · What is a Blockchain ─────────────────── */
    {
      id: "what-is-blockchain",
      section: "BLOCKCHAIN",
      title: "What is a Blockchain?",
      body: `A <strong>blockchain</strong> is a shared, digital ledger that no single person controls.<br><br>
<span class="demo-pillars">
  <span class="demo-pillar"><span class="dp-icon">🔗</span><strong>Decentralized</strong><br>No central authority — thousands of computers maintain identical copies.</span>
  <span class="demo-pillar"><span class="dp-icon">🔒</span><strong>Immutable</strong><br>Once recorded, data cannot be altered or deleted.</span>
  <span class="demo-pillar"><span class="dp-icon">👁</span><strong>Transparent</strong><br>Anyone can verify every single transaction, at any time.</span>
</span>`,
      setup(sc) {
        animateCamera(sc, new THREE.Vector3(0, 2.5, 3.5), new THREE.Vector3(0, 0, 0));
      },
    },

    /* ─── 3 · The Ring — camera shows the head dot ── */
    {
      id: "the-ring",
      section: "BLOCKCHAIN",
      title: "The Blockchain Ring",
      body: `The glowing <strong style="color:#66ffee">cyan ring</strong> circling Earth represents the <strong>XRPL blockchain</strong>.<br><br>
The <strong style="color:#00ffcc">bright pulsing dot</strong> is the <em>head</em> — where new data is being written right now.<br><br>
The tail fades out behind it, representing older data receding into history.`,
      setup(sc) {
        // Position camera to the SIDE so the head dot is centered & visible
        const head = sc.blockchainRing.headWorldPos.clone();
        const dir = head.clone().normalize();
        // Put camera perpendicular to head direction, slightly above
        const side = new THREE.Vector3(-dir.z, 0, dir.x).normalize();
        const camPos = head.clone()
          .add(side.clone().multiplyScalar(1.2))
          .add(new THREE.Vector3(0, 0.35, 0));
        animateCamera(sc, camPos, head);
        // Add glow highlight on the head dot
        showHeadGlow(sc);
        _onCleanup.push(() => hideHeadGlow(sc));
      },
    },

    /* ─── 4 · What is XRPL ────────────────────────── */
    {
      id: "what-is-xrpl",
      section: "XRPL",
      title: "What is the XRP Ledger?",
      body: `The <strong>XRP Ledger (XRPL)</strong> is a blockchain built for fast, low-cost payments and decentralized finance.<br><br>
<span class="demo-pillars">
  <span class="demo-pillar"><span class="dp-icon">⚡</span><strong>3-5 seconds</strong><br>Transaction finality — no waiting for confirmations.</span>
  <span class="demo-pillar"><span class="dp-icon">💸</span><strong>~$0.0002</strong><br>Average transaction fee — virtually free.</span>
  <span class="demo-pillar"><span class="dp-icon">🌱</span><strong>Eco-friendly</strong><br>No mining — uses a Federated Consensus protocol.</span>
</span>`,
      setup(sc) {
        animateCamera(sc, new THREE.Vector3(0, 1.5, 3.8), new THREE.Vector3(0, 0, 0));
      },
    },

    /* ─── 5 · Consensus ───────────────────────────── */
    {
      id: "xrpl-consensus",
      section: "XRPL",
      title: "XRPL Consensus",
      body: `Unlike Bitcoin's energy-hungry "proof of work", XRPL uses <strong>Federated Consensus</strong>:<br><br>
<strong>1.</strong> Trusted validator nodes <strong>propose</strong> transactions to include.<br>
<strong>2.</strong> They <strong>vote</strong> in rapid rounds until ≥ 80 % agree on the same set.<br>
<strong>3.</strong> Agreed transactions are <strong>finalized</strong> in a new ledger — in just 3-5 seconds.<br><br>
No miners, no staking, no massive electricity bills. The network remains fast and lightweight.`,
      setup(sc) {
        animateCamera(sc, new THREE.Vector3(-1.5, 1, 3.5), new THREE.Vector3(0, 0, 0));
      },
    },

    /* ─── 6 · Watch live TX ───────────────────────── */
    {
      id: "watch-tx",
      section: "TRANSACTIONS",
      title: "Watching Live Transactions",
      body: `Let's unpause and watch <strong>real transactions arrive</strong>.<br><br>
Each glowing <strong>arc</strong> flying from Earth's surface to the ring is a <strong>real transaction</strong> happening right now on the XRPL mainnet.<br><br>
<em>Watch the arcs for a moment, then press <strong>→</strong> when you're ready.</em>`,
      setup(sc) {
        sc.setPaused(false);
        sc.lockCamera();
        const head = sc.blockchainRing.headWorldPos.clone();
        const dir = head.clone().normalize();
        const camPos = dir.clone().multiplyScalar(2.8).add(new THREE.Vector3(0, 0.6, 0));
        animateCamera(sc, camPos, new THREE.Vector3(0, 0, 0));
      },
    },

    /* ─── 7 · TX explanation ──────────────────────── */
    {
      id: "tx-explanation",
      section: "TRANSACTIONS",
      title: "What Are Transactions?",
      body: `A <strong>transaction</strong> is any action recorded on the blockchain: sending money, placing a trade, minting an NFT…<br><br>
Each arc's <strong>color</strong> = its type, and its <strong>size</strong> = the amount involved.<br><br>
<span class="demo-legend-mini">
  <span><span class="demo-dot" style="background:#00ff88"></span> Payment</span>
  <span><span class="demo-dot" style="background:#ffaa00"></span> OfferCreate</span>
  <span><span class="demo-dot" style="background:#00ccff"></span> TrustSet</span>
  <span><span class="demo-dot" style="background:#8866ff"></span> AccountSet</span>
  <span><span class="demo-dot" style="background:#ffee00"></span> NFTokenMint</span>
</span><br>
You can <strong>pause</strong> (⏸ / Space) and <strong>click a frozen arc</strong> to inspect its details.`,
      setup(sc) {
        sc.setPaused(true);
        const head = sc.blockchainRing.headWorldPos.clone();
        const dir = head.clone().normalize();
        const side = new THREE.Vector3(-dir.z, 0, dir.x).normalize();
        const camPos = head.clone().add(side.multiplyScalar(1.5)).add(new THREE.Vector3(0, 0.8, 0));
        animateCamera(sc, camPos, new THREE.Vector3(0, 0, 0));
      },
    },

    /* ─── 8 · Wait for ledger ─────────────────────── */
    {
      id: "wait-block",
      section: "LEDGERS",
      title: "Waiting for a New Ledger…",
      body: `Every <strong>3-5 seconds</strong>, all pending transactions are bundled into a <strong>Ledger</strong> — the XRPL's equivalent of a "block".<br><br>
<em>Unpausing… watch the live data and wait for a new cube to appear on the ring, then press <strong>→</strong>.</em>`,
      setup(sc) {
        sc.setPaused(false);
        sc.lockCamera();
        animateCamera(sc, new THREE.Vector3(0, 0.5, 3), new THREE.Vector3(0, 0, 0));
      },
    },

    /* ─── 9 · Block explanation ───────────────────── */
    {
      id: "block-explanation",
      section: "LEDGERS",
      title: "Ledger Blocks",
      body: `The small <strong>cubes</strong> glowing on the ring are <strong>Ledger Blocks</strong>.<br><br>
Each cube is a snapshot of every transaction that was finalized at that instant. <strong>Click a block</strong> to open a detail panel showing all its contents.<br><br>
The block's <strong>color</strong> reflects the most common transaction type inside it.`,
      setup(sc) {
        sc.setPaused(true);
        if (sc.ledgerBlocks.blocks.length > 0) {
          const latest = sc.ledgerBlocks.blocks[sc.ledgerBlocks.blocks.length - 1];
          const wp = new THREE.Vector3();
          latest.mesh.getWorldPosition(wp);
          const dir = wp.clone().normalize();
          const side = new THREE.Vector3(-dir.z, 0, dir.x).normalize();
          const camPos = wp.clone().add(side.multiplyScalar(0.5)).add(new THREE.Vector3(0, 0.25, 0));
          animateCamera(sc, camPos, wp);
        }
      },
    },

    /* ─── 10 · TRANSITION — "Let's go inside" ────── */
    {
      id: "dive-in",
      section: "CITY VIEW",
      title: "Let's See What's Inside",
      body: `Every block contains dozens of transactions. But <strong>how does that look up close?</strong><br><br>
Let's <strong>dive inside a ledger</strong> and explore it as a <strong>3D city</strong> where each building represents one transaction.<br><br>
<em>Press <strong>→</strong> to plunge into the City View…</em>`,
      setup(sc) {
        sc.setPaused(true);
        // Zoom very close to the latest block for a dramatic transition
        if (sc.ledgerBlocks.blocks.length > 0) {
          const latest = sc.ledgerBlocks.blocks[sc.ledgerBlocks.blocks.length - 1];
          const wp = new THREE.Vector3();
          latest.mesh.getWorldPosition(wp);
          const dir = wp.clone().normalize();
          const camPos = dir.clone().multiplyScalar(1.35).add(new THREE.Vector3(0, 0.1, 0));
          animateCamera(sc, camPos, wp);
        }
      },
    },

    /* ─── 11 · CITY — overview ────────────────────── */
    {
      id: "city-overview",
      section: "CITY VIEW",
      title: "Welcome to the City",
      body: `You're now inside a ledger — visualized as a <strong>3D city</strong>.<br><br>
<strong>Each building</strong> = one transaction.<br>
<strong>Building height</strong> = amount transferred (taller = more XRP).<br>
<strong>Building color</strong> = transaction type.<br>
<strong>Grid position</strong> = order in the ledger.<br><br>
Click any building to see its full details in the popup at the bottom-left.`,
      setup(sc) {
        // Open city view with fake data
        _inCityDemo = true;
        toggleMainUI(false);
        const fakeBlock = buildFakeBlock();
        // Update the city ledger info
        const cityInfoEl = document.getElementById("city-ledger-info");
        if (cityInfoEl) {
          cityInfoEl.innerHTML = `
            <div style="color:var(--cyan);font-weight:700;letter-spacing:2px;margin-bottom:4px;">DEMO LEDGER</div>
            <div>${fakeBlock.txn_count} transactions</div>
            <div style="color:var(--text-dim);font-size:11px;">All TX types showcase</div>
          `;
        }
        sc.cityView.open(fakeBlock);
        // Hide the back button during demo
        const backBtn = document.getElementById("city-back-btn");
        if (backBtn) backBtn.style.display = "none";
        _onCleanup.push(() => { if (backBtn) backBtn.style.removeProperty("display"); });
      },
    },

    /* ─── 12 · City — Payments ────────────────────── */
    {
      id: "city-payment",
      section: "CITY VIEW",
      title: "💳 Payment",
      body: `<div><span class="demo-dot" style="background:#00ff88"></span> <strong style="color:#00ff88">Payment</strong> — the most common transaction type.</div><br>
Sends <strong>XRP</strong> or any <strong>issued token</strong> (USD, EUR…) from one account to another.<br><br>
These are the <strong style="color:#00ff88">green buildings</strong> — usually the tallest, since they carry the most value.`,
      setup() {},
    },

    /* ─── 13 · City — DEX (Offers) ────────────────── */
    {
      id: "city-offers",
      section: "CITY VIEW",
      title: "📈 OfferCreate & OfferCancel",
      body: `<div><span class="demo-dot" style="background:#ffaa00"></span> <strong style="color:#ffaa00">OfferCreate</strong> — Places a trade order on XRPL's <strong>built-in decentralized exchange (DEX)</strong>.</div><br>
<div><span class="demo-dot" style="background:#ff6600"></span> <strong style="color:#ff6600">OfferCancel</strong> — Cancels an existing order.</div><br>
XRPL has a native orderbook exchange — no external app needed. These appear as <strong>short, flat "plaza" buildings</strong> since they don't transfer amounts directly (fee-only transactions).`,
      setup() {},
    },

    /* ─── 14 · City — TrustSet ────────────────────── */
    {
      id: "city-trust",
      section: "CITY VIEW",
      title: "🤝 TrustSet & AccountSet",
      body: `<div><span class="demo-dot" style="background:#00ccff"></span> <strong style="color:#00ccff">TrustSet</strong> — Authorizes your account to hold a specific token (e.g. USD from a gateway).</div><br>
<div><span class="demo-dot" style="background:#8866ff"></span> <strong style="color:#8866ff">AccountSet</strong> — Modifies account settings (email hash, flags, transfer rate…).</div><br>
These are <strong>configuration</strong> transactions — no value is transferred, so they appear as small buildings based on fee alone.`,
      setup() {},
    },

    /* ─── 15 · City — NFTs ────────────────────────── */
    {
      id: "city-nft",
      section: "CITY VIEW",
      title: "🎨 NFTokens",
      body: `<div><span class="demo-dot" style="background:#ffee00"></span> <strong style="color:#ffee00">NFTokenMint</strong> — Creates a new NFT on-chain.</div>
<div><span class="demo-dot" style="background:#ff4400"></span> <strong style="color:#ff4400">NFTokenBurn</strong> — Permanently destroys an NFT.</div>
<div><span class="demo-dot" style="background:#ffcc44"></span> <strong style="color:#ffcc44">NFTokenCreateOffer</strong> — Lists an NFT for sale or makes a buy offer.</div>
<div><span class="demo-dot" style="background:#44ff88"></span> <strong style="color:#44ff88">NFTokenAcceptOffer</strong> — Accepts a buy/sell offer.</div><br>
XRPL's NFT system is <strong>native</strong> — no smart contracts needed. Minting, trading, and burning are all first-class operations.`,
      setup() {},
    },

    /* ─── 16 · City — Escrows ─────────────────────── */
    {
      id: "city-escrow",
      section: "CITY VIEW",
      title: "🔐 Escrows",
      body: `<div><span class="demo-dot" style="background:#ff00ff"></span> <strong style="color:#ff00ff">EscrowCreate</strong> — Locks XRP with time or crypto conditions.</div>
<div><span class="demo-dot" style="background:#ff44aa"></span> <strong style="color:#ff44aa">EscrowFinish</strong> — Releases the funds when conditions are met.</div>
<div><span class="demo-dot" style="background:#ff2244"></span> <strong style="color:#ff2244">EscrowCancel</strong> — Cancels and returns funds if conditions expire.</div><br>
Escrows are like <strong>smart safes</strong>: you lock funds and they're only released when specific rules are satisfied (e.g. a date or a cryptographic proof).`,
      setup() {},
    },

    /* ─── 17 · City — Checks & PayChannels ────────── */
    {
      id: "city-checks",
      section: "CITY VIEW",
      title: "📝 Checks & Payment Channels",
      body: `<div><span class="demo-dot" style="background:#cc88ff"></span> <strong style="color:#cc88ff">CheckCreate</strong> — Creates a deferred payment (like a paper check).</div>
<div><span class="demo-dot" style="background:#aa66ff"></span> <strong style="color:#aa66ff">CheckCash</strong> — The recipient cashes the check.</div><br>
<div><span class="demo-dot" style="background:#00ffcc"></span> <strong style="color:#00ffcc">PaymentChannelCreate</strong> — Opens a streaming micropayment channel.</div><br>
Payment channels allow <strong>thousands of tiny payments off-chain</strong>, settling the final balance on-chain — ideal for streaming services and pay-per-use.`,
      setup() {},
    },

    /* ─── 18 · City — AMM ─────────────────────────── */
    {
      id: "city-amm",
      section: "CITY VIEW",
      title: "🏦 AMM (Automated Market Maker)",
      body: `<div><span class="demo-dot" style="background:#ff88ff"></span> <strong style="color:#ff88ff">AMMCreate</strong> — Creates a liquidity pool on-chain.</div>
<div><span class="demo-dot" style="background:#88ffcc"></span> <strong style="color:#88ffcc">AMMDeposit</strong> — Adds liquidity to a pool.</div>
<div><span class="demo-dot" style="background:#ff8844"></span> <strong style="color:#ff8844">AMMWithdraw</strong> — Removes liquidity from a pool.</div>
<div><span class="demo-dot" style="background:#88aaff"></span> <strong style="color:#88aaff">AMMVote</strong> — Votes on trading fees for a pool.</div><br>
XRPL's AMM is <strong>built into the protocol</strong>. Liquidity pools work alongside the order-book DEX, giving traders the best of both worlds.`,
      setup() {},
    },

    /* ─── 19 · City — Security & Extra ────────────── */
    {
      id: "city-security",
      section: "CITY VIEW",
      title: "🛡 Security & Governance",
      body: `<div><span class="demo-dot" style="background:#6688ff"></span> <strong style="color:#6688ff">SetRegularKey</strong> — Assigns a secondary signing key for safety.</div>
<div><span class="demo-dot" style="background:#4466cc"></span> <strong style="color:#4466cc">SignerListSet</strong> — Configures multi-signature (requires N-of-M signers).</div>
<div><span class="demo-dot" style="background:#44aaff"></span> <strong style="color:#44aaff">DepositPreauth</strong> — Pre-authorizes an account to send you funds.</div>
<div><span class="demo-dot" style="background:#ff0044"></span> <strong style="color:#ff0044">Clawback</strong> — Issuer recalls tokens from a holder.</div>
<div><span class="demo-dot" style="background:#ddff00"></span> <strong style="color:#ddff00">URITokenMint</strong> — Mints a URI-based token.</div><br>
These ensure <strong>security and compliance</strong> at the protocol level — no external smart contracts needed.`,
      setup() {},
    },

    /* ─── 20 · City — Scatter Graph ───────────────── */
    {
      id: "city-scatter",
      section: "CITY VIEW",
      title: "⬡ Scatter Graph",
      body: `The <strong>Scatter Graph</strong> panel (top-right) shows the <strong>distribution</strong> of every transaction in the ledger.<br><br>
<strong>Y-axis</strong> = amount (logarithmic scale)<br>
<strong>X-axis</strong> = transaction index<br><br>
<strong>Circles ●</strong> = transactions with a real amount.<br>
<strong>Diamonds ◆</strong> = "fee-only" transactions (like OfferCreate, AccountSet…).<br><br>
<strong>Hover</strong> over a dot to see its details. <strong>Click</strong> to highlight the corresponding building in the 3D city.`,
      setup() {},
    },

    /* ─── 21 · City — Stats ───────────────────────── */
    {
      id: "city-stats",
      section: "CITY VIEW",
      title: "📊 TX Stats",
      body: `The <strong>TX Stats</strong> panel shows a <strong>bar chart</strong> of each transaction type in the current ledger.<br><br>
For each type, you see:<br>
<strong>•</strong> Number of transactions (count)<br>
<strong>•</strong> Total amount in XRP<br>
<strong>•</strong> A <span style="font-size:8px;background:rgba(255,170,0,0.15);color:var(--amber);padding:1px 5px;border-radius:2px;">FEE</span> tag for fee-only types<br><br>
<strong>Click a row</strong> to highlight only buildings of that type in the 3D view — useful for visual comparison.`,
      setup() {},
    },

    /* ─── 22 · City — Filters ─────────────────────── */
    {
      id: "city-filters",
      section: "CITY VIEW",
      title: "⚙ City Filters",
      body: `The <strong>Filters</strong> panel at the bottom-right lets you refine what's visible in the city:<br><br>
<strong>• Transaction Types:</strong> Toggle individual types on/off. Buildings of disabled types will fade out.<br>
<strong>• Amount Range:</strong> Set min/max XRP to show only buildings within a range.<br><br>
The <span style="color:var(--cyan)">[all] / [none]</span> toggle quickly selects or deselects every type. The counter shows how many types are active.`,
      setup() {},
    },

    /* ─── 23 · EXIT CITY — transition back ────────── */
    {
      id: "exit-city",
      section: "CITY VIEW",
      title: "Back to the Globe",
      body: `You've now explored a full ledger from the inside!<br><br>
Normally, you'd press <strong>"← Back to Globe"</strong> to return to the planet view.<br><br>
<em>Press <strong>→</strong> to exit the city and return to the globe…</em>`,
      setup(sc) {
        // We'll close city on the NEXT step's setup
      },
    },

    /* ─── 24 · Globe — Filters ────────────────────── */
    {
      id: "globe-filters",
      section: "CONTROLS",
      title: "⚙ Globe Filters",
      body: `On the globe view, the <strong>⚙ Filters</strong> button (bottom-left) opens a panel where you can:<br><br>
<strong>• Switch network:</strong> Mainnet (live), Testnet or Devnet (test environments).<br>
<strong>• Filter transaction types:</strong> Only matching arcs and blocks will appear.<br>
<strong>• Filter by currency:</strong> Show only XRP, USD, EUR, etc.<br><br>
Active filters appear as colored <strong>tags</strong> below the status panel.`,
      setup(sc) {
        // Close city view if still open
        if (_inCityDemo) {
          sc.cityView.close();
          _inCityDemo = false;
        }
        sc.setPaused(false);
        sc.lockCamera();
        toggleMainUI(false);
        animateCamera(sc, new THREE.Vector3(0, 0.5, 3.5), new THREE.Vector3(0, 0, 0));
        highlightEl("filter-btn");
        _onCleanup.push(() => unhighlightEl("filter-btn"));
      },
    },

    /* ─── 25 · Globe — History ────────────────────── */
    {
      id: "globe-history",
      section: "CONTROLS",
      title: "📜 Ledger History",
      body: `The <strong>History</strong> button (bottom-right area) opens a full-screen modal with a searchable ledger history.<br><br>
<strong>•</strong> Search by <strong>ledger number</strong> (e.g. 92000000)<br>
<strong>•</strong> Search by <strong>date</strong> (e.g. 2025-01-15)<br>
<strong>•</strong> <strong>Scroll</strong> to load more ledgers in both directions (infinite scroll).<br>
<strong>•</strong> <strong>Click</strong> a ledger card to expand and see all its transactions.`,
      setup(sc) {
        highlightEl("history-btn");
        _onCleanup.push(() => unhighlightEl("history-btn"));
      },
    },

    /* ─── 26 · Globe — Pause & Click ──────────────── */
    {
      id: "globe-pause",
      section: "CONTROLS",
      title: "⏸ Pause & Inspect",
      body: `Press <kbd>Space</kbd> or the <strong>⏸</strong> button to <strong>pause</strong> everything.<br><br>
While paused:<br>
<strong>•</strong> Transaction arcs <strong>freeze</strong> — click one to see its full details.<br>
<strong>•</strong> Ledger blocks remain clickable — open them to enter City View.<br><br>
Press <kbd>Space</kbd> again to resume the live feed.`,
      setup(sc) {
        highlightEl("pause-btn");
        _onCleanup.push(() => unhighlightEl("pause-btn"));
      },
    },

    /* ─── 27 · Camera controls ────────────────────── */
    {
      id: "camera",
      section: "CONTROLS",
      title: "🎥 Camera Controls",
      body: `<strong>Mouse / Trackpad:</strong><br>
<strong>•</strong> <strong>Click + drag</strong> — Orbit around the globe or city<br>
<strong>•</strong> <strong>Scroll</strong> — Zoom in/out<br><br>
When you drag, the camera <strong>unlocks</strong>. A <strong>"Re-lock Camera"</strong> button appears so you can snap back to auto-follow.<br><br>
<strong>Keyboard shortcuts:</strong><br>
<strong>•</strong> <kbd>Space</kbd> — Pause / Resume<br>
<strong>•</strong> <kbd>Escape</kbd> — Exit City View or close the tutorial`,
      setup(sc) {
        animateCamera(sc, new THREE.Vector3(0, 0.8, 3.5), new THREE.Vector3(0, 0, 0));
      },
    },

    /* ─── 28 · Finish ─────────────────────────────── */
    {
      id: "finish",
      section: "READY!",
      title: "You're Ready to Explore!",
      body: `You now understand the XRPL and this visualizer!<br><br>
<strong>Quick recap:</strong><br>
🌍 Globe = live XRPL blockchain<br>
⚡ Arcs = real-time transactions<br>
🧊 Cubes = Ledger blocks (click to inspect)<br>
🏙 City View = detailed 3D exploration of a block<br>
⚙ Filters, History & Pause = full control<br><br>
Press <strong>"Finish"</strong> to start exploring on your own!`,
      setup(sc) {
        sc.setPaused(false);
        sc.lockCamera();
        animateCamera(sc, new THREE.Vector3(0, 0.4, 3), new THREE.Vector3(0, 0, 0));
      },
      isLast: true,
    },
  ];
}

/* ═══════════════════════════════════════════════════════════════════════════
   PUBLIC API
   ═══════════════════════════════════════════════════════════════════════════ */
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
  _inCityDemo = false;
  _steps = buildSteps();
  _stepIndex = 0;
  _savedCamPos.copy(_scene.camera.position);
  _savedTarget.copy(_scene.controls.target);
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

  // Close city if demo had it open
  if (_inCityDemo) {
    _scene.cityView.close();
    _inCityDemo = false;
  }

  // Restore camera
  animateCamera(_scene, _savedCamPos, _savedTarget);

  // Restore UI
  toggleMainUI(true);
  _scene.setPaused(false);
  _scene.lockCamera();
}

export function isTutorialActive() { return _active; }

/* ═══════════════════════════════════════════════════════════════════════════
   NAVIGATION
   ═══════════════════════════════════════════════════════════════════════════ */
function goNext() {
  if (!_active) return;
  if (_stepIndex >= _steps.length - 1) { closeTutorial(); return; }
  _runCleanup();
  _stepIndex++;
  _renderStep();
}

function goPrev() {
  if (!_active || _stepIndex <= 0) return;
  _runCleanup();
  _stepIndex--;
  const newStep = _steps[_stepIndex];

  // If going back into a city section step and city is not open, re-open it
  const cityStepIds = new Set([
    "city-overview","city-payment","city-offers","city-trust","city-nft",
    "city-escrow","city-checks","city-amm","city-security",
    "city-scatter","city-stats","city-filters","exit-city"
  ]);
  if (cityStepIds.has(newStep.id) && !_inCityDemo) {
    _inCityDemo = true;
    const fakeBlock = buildFakeBlock();
    const cityInfoEl = document.getElementById("city-ledger-info");
    if (cityInfoEl) {
      cityInfoEl.innerHTML = `
        <div style="color:var(--cyan);font-weight:700;letter-spacing:2px;margin-bottom:4px;">DEMO LEDGER</div>
        <div>${fakeBlock.txn_count} transactions</div>
        <div style="color:var(--text-dim);font-size:11px;">All TX types showcase</div>
      `;
    }
    _scene.cityView.open(fakeBlock);
    const backBtn = document.getElementById("city-back-btn");
    if (backBtn) backBtn.style.display = "none";
    _onCleanup.push(() => { if (backBtn) backBtn.style.removeProperty("display"); });
  }

  // If leaving city section backward (going to dive-in or earlier), close city
  if (_inCityDemo && newStep.id === "dive-in") {
    _scene.cityView.close();
    _inCityDemo = false;
  }

  _renderStep();
}

function _onKey(e) {
  if (!_active) return;
  if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); goNext(); }
  if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); goPrev(); }
  if (e.key === "Escape") { e.preventDefault(); closeTutorial(); }
}

/* ═══════════════════════════════════════════════════════════════════════════
   RENDER STEP
   ═══════════════════════════════════════════════════════════════════════════ */
function _renderStep() {
  const step = _steps[_stepIndex];
  if (!step) return;

  // Section & title
  _refs.sectionTag.textContent = step.section || "";
  _refs.title.textContent = step.title;

  // Body — fade in
  _refs.body.innerHTML = step.body;
  _refs.body.style.opacity = "0";
  requestAnimationFrame(() => {
    _refs.body.style.transition = "opacity 0.35s ease";
    _refs.body.style.opacity = "1";
  });

  // Counter & progress
  _refs.counter.textContent = `${_stepIndex + 1} / ${_steps.length}`;
  _refs.progress.style.width = ((_stepIndex + 1) / _steps.length * 100) + "%";

  // Prev button
  _refs.prevBtn.disabled = _stepIndex === 0;
  _refs.prevBtn.style.opacity = _stepIndex === 0 ? "0.3" : "1";

  // Next button label
  _refs.nextBtn.textContent = step.isLast ? "Finish ✓" : "→";

  // Run setup
  if (step.setup) step.setup(_scene);
}

function _runCleanup() {
  _onCleanup.forEach(fn => fn());
  _onCleanup = [];
}

/* ═══════════════════════════════════════════════════════════════════════════
   HELPERS
   ═══════════════════════════════════════════════════════════════════════════ */

/** Smooth camera transition (ease-out cubic) */
function animateCamera(sc, targetPos, targetLookAt, durationMs) {
  if (_tweenId) cancelAnimationFrame(_tweenId);
  const dur = durationMs || TWEEN_MS;
  const startPos = sc.camera.position.clone();
  const startTarget = sc.controls.target.clone();
  const startTime = performance.now();

  function tick() {
    const raw = Math.min(1, (performance.now() - startTime) / dur);
    const t = 1 - Math.pow(1 - raw, 3);
    sc.camera.position.lerpVectors(startPos, targetPos, t);
    sc.controls.target.lerpVectors(startTarget, targetLookAt, t);
    sc.controls.update();
    if (raw < 1) _tweenId = requestAnimationFrame(tick);
    else _tweenId = null;
  }
  tick();
}

/** Add pulsing glow sphere on the blockchain ring head */
function showHeadGlow(sc) {
  if (_headGlow) return;
  const geo = new THREE.SphereGeometry(0.04, 16, 16);
  const mat = new THREE.MeshBasicMaterial({
    color: 0x00ffcc,
    transparent: true,
    opacity: 0.7,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  _headGlow = new THREE.Mesh(geo, mat);
  sc.earth.add(_headGlow);

  // Animate pulse
  let frame;
  const pulse = () => {
    if (!_headGlow) return;
    const headLocal = sc.blockchainRing.headDot.position;
    _headGlow.position.copy(headLocal);
    const s = 1 + 0.3 * Math.sin(performance.now() * 0.005);
    _headGlow.scale.setScalar(s);
    _headGlow.material.opacity = 0.5 + 0.3 * Math.sin(performance.now() * 0.004);
    frame = requestAnimationFrame(pulse);
  };
  pulse();
  _onCleanup.push(() => { cancelAnimationFrame(frame); });
}

function hideHeadGlow(sc) {
  if (!_headGlow) return;
  sc.earth.remove(_headGlow);
  _headGlow.geometry.dispose();
  _headGlow.material.dispose();
  _headGlow = null;
}

/** Highlight a button with pulsing green border */
function highlightEl(id) {
  const el = document.getElementById(id);
  if (el) { el.classList.add("demo-highlight"); el.style.pointerEvents = "none"; }
}
function unhighlightEl(id) {
  const el = document.getElementById(id);
  if (el) { el.classList.remove("demo-highlight"); el.style.removeProperty("pointer-events"); }
}

/** Toggle main UI visibility */
function toggleMainUI(show) {
  const ids = ["overlay", "xrpl-status", "filter-tags", "filter-btn", "history-btn", "pause-btn", "lock-btn", "demo-btn"];
  ids.forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    if (show) {
      el.style.removeProperty("opacity");
      el.style.removeProperty("pointer-events");
    } else {
      el.style.opacity = "0.15";
      el.style.pointerEvents = "none";
    }
  });
}
