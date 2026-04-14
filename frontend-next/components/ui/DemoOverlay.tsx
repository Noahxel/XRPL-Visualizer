"use client";
import { useState, useCallback, useEffect, useRef } from "react";
import { useStore } from "@/stores/useStore";
import type { BlockData } from "@/lib/types";

/* ═══════════════════════════════════════════════════════════════════
   FAKE BLOCK DATA — showcases every major TX type
   ═══════════════════════════════════════════════════════════════════ */
function buildFakeBlock(): BlockData {
  const txs = [
    { type: "Payment",             hash: "A1B2C3D4E5F60001", account: "rDemoAlice11111111", destination: "rDemoBob22222222222", amount: "50000000",  fee: "12", ownTag: null, raw: {} },
    { type: "Payment",             hash: "A1B2C3D4E5F60002", account: "rDemoCharlie33333", destination: "rDemoDiana4444444",  amount: "120000000", fee: "12", ownTag: null, raw: {} },
    { type: "Payment",             hash: "A1B2C3D4E5F60003", account: "rDemoEve555555555", destination: "rDemoFrank6666666",  amount: "15000000",  fee: "12", ownTag: null, raw: {} },
    { type: "OfferCreate",         hash: "A1B2C3D4E5F60004", account: "rDemoTrader777777", destination: "--", amount: "--", fee: "15", ownTag: null, raw: {} },
    { type: "OfferCreate",         hash: "A1B2C3D4E5F60005", account: "rDemoMaker8888888", destination: "--", amount: "--", fee: "15", ownTag: null, raw: {} },
    { type: "OfferCancel",         hash: "A1B2C3D4E5F60006", account: "rDemoTrader777777", destination: "--", amount: "--", fee: "12", ownTag: null, raw: {} },
    { type: "TrustSet",            hash: "A1B2C3D4E5F60007", account: "rDemoUser999999999", destination: "--", amount: "--", fee: "12", ownTag: null, raw: {} },
    { type: "AccountSet",          hash: "A1B2C3D4E5F60008", account: "rDemoAdmin0000000", destination: "--", amount: "--", fee: "12", ownTag: null, raw: {} },
    { type: "NFTokenMint",         hash: "A1B2C3D4E5F60009", account: "rDemoArtist111111", destination: "--", amount: "--", fee: "12", ownTag: null, raw: {} },
    { type: "NFTokenBurn",         hash: "A1B2C3D4E5F6000A", account: "rDemoArtist111111", destination: "--", amount: "--", fee: "12", ownTag: null, raw: {} },
    { type: "NFTokenCreateOffer",  hash: "A1B2C3D4E5F6000B", account: "rDemoBuyer2222222", destination: "rDemoArtist111111", amount: "30000000",  fee: "12", ownTag: null, raw: {} },
    { type: "NFTokenAcceptOffer",  hash: "A1B2C3D4E5F6000C", account: "rDemoArtist111111", destination: "--", amount: "--", fee: "12", ownTag: null, raw: {} },
    { type: "EscrowCreate",        hash: "A1B2C3D4E5F6000D", account: "rDemoEscrow333333", destination: "rDemoVendor4444444", amount: "500000000", fee: "12", ownTag: null, raw: {} },
    { type: "EscrowFinish",        hash: "A1B2C3D4E5F6000E", account: "rDemoVendor4444444", destination: "--", amount: "--", fee: "12", ownTag: null, raw: {} },
    { type: "EscrowCancel",        hash: "A1B2C3D4E5F6000F", account: "rDemoEscrow333333", destination: "--", amount: "--", fee: "12", ownTag: null, raw: {} },
    { type: "CheckCreate",         hash: "A1B2C3D4E5F60010", account: "rDemoSender555555", destination: "rDemoRecv666666666", amount: "75000000",  fee: "12", ownTag: null, raw: {} },
    { type: "CheckCash",           hash: "A1B2C3D4E5F60011", account: "rDemoRecv666666666", destination: "--", amount: "75000000",  fee: "12", ownTag: null, raw: {} },
    { type: "PaymentChannelCreate",hash: "A1B2C3D4E5F60012", account: "rDemoStream777777", destination: "rDemoWatch8888888", amount: "200000000", fee: "12", ownTag: null, raw: {} },
    { type: "AMMCreate",           hash: "A1B2C3D4E5F60013", account: "rDemoLP999999999",  destination: "--", amount: "1000000000", fee: "15", ownTag: null, raw: {} },
    { type: "AMMDeposit",          hash: "A1B2C3D4E5F60014", account: "rDemoLP999999999",  destination: "--", amount: "500000000",  fee: "12", ownTag: null, raw: {} },
    { type: "AMMWithdraw",         hash: "A1B2C3D4E5F60015", account: "rDemoLP999999999",  destination: "--", amount: "250000000",  fee: "12", ownTag: null, raw: {} },
    { type: "AMMVote",             hash: "A1B2C3D4E5F60016", account: "rDemoVoter000000",  destination: "--", amount: "--", fee: "12", ownTag: null, raw: {} },
    { type: "SetRegularKey",       hash: "A1B2C3D4E5F60017", account: "rDemoSecure111111", destination: "--", amount: "--", fee: "12", ownTag: null, raw: {} },
    { type: "SignerListSet",       hash: "A1B2C3D4E5F60018", account: "rDemoMulti2222222", destination: "--", amount: "--", fee: "12", ownTag: null, raw: {} },
    { type: "DepositPreauth",      hash: "A1B2C3D4E5F60019", account: "rDemoAuth33333333", destination: "--", amount: "--", fee: "12", ownTag: null, raw: {} },
    { type: "Clawback",            hash: "A1B2C3D4E5F6001A", account: "rDemoIssuer444444", destination: "rDemoHolder5555555", amount: "10000000",  fee: "12", ownTag: null, raw: {} },
    { type: "URITokenMint",        hash: "A1B2C3D4E5F6001B", account: "rDemoCreator66666", destination: "--", amount: "--", fee: "12", ownTag: null, raw: {} },
  ] as BlockData["transactions"];
  return {
    ledger_index: 99_000_001,
    txn_count: txs.length,
    close_time: Math.floor(Date.now() / 1000) - 946684800,
    transactions: txs,
    dominantType: "Payment",
  };
}

/* ═══════════════════════════════════════════════════════════════════
   STEP DEFINITIONS — 28 rich interactive steps
   ═══════════════════════════════════════════════════════════════════ */
interface DemoStep {
  id: string;
  section: string;
  title: string;
  body: string;
  isLast?: boolean;
  highlightEls?: string[];
  openCity?: boolean;
  closeCity?: boolean;
  pause?: boolean;
  unpause?: boolean;
}

const DEMO_STEPS: DemoStep[] = [
  { id: "welcome", section: "INTRODUCTION", title: "Welcome to XRPL Visualizer",
    body: `You're about to discover the <strong>XRP Ledger</strong> — one of the fastest blockchains in the world — through an immersive 3D experience.<br><br>Use the <strong>arrows</strong> below (or <kbd>←</kbd> / <kbd>→</kbd> keys) to navigate at your own pace.`,
    pause: true },
  { id: "what-is-blockchain", section: "BLOCKCHAIN", title: "What is a Blockchain?",
    body: `A <strong>blockchain</strong> is a shared, digital ledger that no single person controls.<br><br><span class="demo-pillars"><span class="demo-pillar"><span class="dp-icon">🔗</span><strong>Decentralized</strong><br>No central authority — thousands of computers maintain identical copies.</span><span class="demo-pillar"><span class="dp-icon">🔒</span><strong>Immutable</strong><br>Once recorded, data cannot be altered or deleted.</span><span class="demo-pillar"><span class="dp-icon">👁</span><strong>Transparent</strong><br>Anyone can verify every single transaction, at any time.</span></span>` },
  { id: "the-ring", section: "BLOCKCHAIN", title: "The Blockchain Ring",
    body: `The glowing <strong style="color:#66ffee">cyan ring</strong> circling Earth represents the <strong>XRPL blockchain</strong>.<br><br>The <strong style="color:#00ffcc">bright pulsing dot</strong> is the <em>head</em> — where new data is being written right now.<br><br>The tail fades out behind it, representing older data receding into history.` },
  { id: "what-is-xrpl", section: "XRPL", title: "What is the XRP Ledger?",
    body: `The <strong>XRP Ledger (XRPL)</strong> is a blockchain built for fast, low-cost payments and decentralized finance.<br><br><span class="demo-pillars"><span class="demo-pillar"><span class="dp-icon">⚡</span><strong>3-5 seconds</strong><br>Transaction finality.</span><span class="demo-pillar"><span class="dp-icon">💸</span><strong>~$0.0002</strong><br>Average transaction fee.</span><span class="demo-pillar"><span class="dp-icon">🌱</span><strong>Eco-friendly</strong><br>No mining — uses Federated Consensus.</span></span>` },
  { id: "xrpl-consensus", section: "XRPL", title: "XRPL Consensus",
    body: `Unlike Bitcoin's energy-hungry "proof of work", XRPL uses <strong>Federated Consensus</strong>:<br><br><strong>1.</strong> Trusted validator nodes <strong>propose</strong> transactions to include.<br><strong>2.</strong> They <strong>vote</strong> in rapid rounds until ≥ 80% agree on the same set.<br><strong>3.</strong> Agreed transactions are <strong>finalized</strong> in a new ledger — in just 3-5 seconds.<br><br>No miners, no staking, no massive electricity bills.` },
  { id: "watch-tx", section: "TRANSACTIONS", title: "Watching Live Transactions",
    body: `Let's unpause and watch <strong>real transactions arrive</strong>.<br><br>Each glowing <strong>arc</strong> flying from Earth's surface to the ring is a <strong>real transaction</strong> happening right now on the XRPL mainnet.<br><br><em>Watch the arcs for a moment, then press <strong>→</strong> when you're ready.</em>`,
    unpause: true },
  { id: "tx-explanation", section: "TRANSACTIONS", title: "What Are Transactions?",
    body: `A <strong>transaction</strong> is any action recorded on the blockchain: sending money, placing a trade, minting an NFT…<br><br>Each arc's <strong>color</strong> = its type, and its <strong>size</strong> = the amount involved.<br><br><span class="demo-legend-mini"><span><span class="demo-dot" style="background:#00ff88"></span> Payment</span><span><span class="demo-dot" style="background:#ffaa00"></span> OfferCreate</span><span><span class="demo-dot" style="background:#00ccff"></span> TrustSet</span><span><span class="demo-dot" style="background:#8866ff"></span> AccountSet</span><span><span class="demo-dot" style="background:#ffee00"></span> NFTokenMint</span></span>`,
    pause: true },
  { id: "wait-block", section: "LEDGERS", title: "Waiting for a New Ledger…",
    body: `Every <strong>3-5 seconds</strong>, all pending transactions are bundled into a <strong>Ledger</strong> — the XRPL's equivalent of a "block".<br><br><em>Unpausing… watch the live data and wait for a new cube to appear on the ring, then press <strong>→</strong>.</em>`,
    unpause: true },
  { id: "block-explanation", section: "LEDGERS", title: "Ledger Blocks",
    body: `The small <strong>cubes</strong> glowing on the ring are <strong>Ledger Blocks</strong>.<br><br>Each cube is a snapshot of every transaction that was finalized at that instant. <strong>Click a block</strong> to open a detail panel.<br><br>The block's <strong>color</strong> reflects the most common transaction type inside it.`,
    pause: true },
  { id: "dive-in", section: "CITY VIEW", title: "Let's See What's Inside",
    body: `Every block contains dozens of transactions. But <strong>how does that look up close?</strong><br><br>Let's <strong>dive inside a ledger</strong> and explore it as a <strong>3D city</strong> where each building represents one transaction.<br><br><em>Press <strong>→</strong> to plunge into the City View…</em>` },
  { id: "city-overview", section: "CITY VIEW", title: "Welcome to the City",
    body: `You're now inside a ledger — visualized as a <strong>3D city</strong>.<br><br><strong>Each building</strong> = one transaction.<br><strong>Building height</strong> = amount transferred (taller = more XRP).<br><strong>Building color</strong> = transaction type.<br><strong>Grid position</strong> = order in the ledger.<br><br>Click any building to see its full details.`,
    openCity: true },
  { id: "city-payment", section: "CITY VIEW", title: "💳 Payment",
    body: `<div><span class="demo-dot" style="background:#00ff88"></span> <strong style="color:#00ff88">Payment</strong> — the most common transaction type.</div><br>Sends <strong>XRP</strong> or any <strong>issued token</strong> from one account to another.<br><br>These are the <strong style="color:#00ff88">green buildings</strong> — usually the tallest, since they carry the most value.` },
  { id: "city-offers", section: "CITY VIEW", title: "📈 OfferCreate & OfferCancel",
    body: `<div><span class="demo-dot" style="background:#ffaa00"></span> <strong style="color:#ffaa00">OfferCreate</strong> — Places a trade order on XRPL's <strong>built-in DEX</strong>.</div><br><div><span class="demo-dot" style="background:#ff6600"></span> <strong style="color:#ff6600">OfferCancel</strong> — Cancels an existing order.</div><br>XRPL has a native orderbook exchange — no external app needed. These appear as <strong>short, flat "plaza" buildings</strong>.` },
  { id: "city-trust", section: "CITY VIEW", title: "🤝 TrustSet & AccountSet",
    body: `<div><span class="demo-dot" style="background:#00ccff"></span> <strong style="color:#00ccff">TrustSet</strong> — Authorizes your account to hold a specific token.</div><br><div><span class="demo-dot" style="background:#8866ff"></span> <strong style="color:#8866ff">AccountSet</strong> — Modifies account settings.</div><br>These are <strong>configuration</strong> transactions — no value is transferred.` },
  { id: "city-nft", section: "CITY VIEW", title: "🎨 NFTokens",
    body: `<div><span class="demo-dot" style="background:#ffee00"></span> <strong style="color:#ffee00">NFTokenMint</strong> — Creates a new NFT on-chain.</div><div><span class="demo-dot" style="background:#ff4400"></span> <strong style="color:#ff4400">NFTokenBurn</strong> — Permanently destroys an NFT.</div><div><span class="demo-dot" style="background:#ffcc44"></span> <strong style="color:#ffcc44">NFTokenCreateOffer</strong> — Lists an NFT for sale.</div><div><span class="demo-dot" style="background:#44ff88"></span> <strong style="color:#44ff88">NFTokenAcceptOffer</strong> — Accepts a buy/sell offer.</div><br>XRPL's NFT system is <strong>native</strong> — no smart contracts needed.` },
  { id: "city-escrow", section: "CITY VIEW", title: "🔐 Escrows",
    body: `<div><span class="demo-dot" style="background:#ff00ff"></span> <strong style="color:#ff00ff">EscrowCreate</strong> — Locks XRP with time or crypto conditions.</div><div><span class="demo-dot" style="background:#ff44aa"></span> <strong style="color:#ff44aa">EscrowFinish</strong> — Releases the funds when conditions are met.</div><div><span class="demo-dot" style="background:#ff2244"></span> <strong style="color:#ff2244">EscrowCancel</strong> — Returns funds if conditions expire.</div><br>Escrows are like <strong>smart safes</strong> built into the protocol.` },
  { id: "city-checks", section: "CITY VIEW", title: "📝 Checks & Payment Channels",
    body: `<div><span class="demo-dot" style="background:#cc88ff"></span> <strong style="color:#cc88ff">CheckCreate</strong> — Creates a deferred payment.</div><div><span class="demo-dot" style="background:#aa66ff"></span> <strong style="color:#aa66ff">CheckCash</strong> — The recipient cashes the check.</div><br><div><span class="demo-dot" style="background:#00ffcc"></span> <strong style="color:#00ffcc">PaymentChannelCreate</strong> — Opens a streaming micropayment channel.</div><br>Payment channels allow <strong>thousands of tiny payments off-chain</strong>.` },
  { id: "city-amm", section: "CITY VIEW", title: "🏦 AMM (Automated Market Maker)",
    body: `<div><span class="demo-dot" style="background:#ff88ff"></span> <strong style="color:#ff88ff">AMMCreate</strong> — Creates a liquidity pool on-chain.</div><div><span class="demo-dot" style="background:#88ffcc"></span> <strong style="color:#88ffcc">AMMDeposit</strong> — Adds liquidity to a pool.</div><div><span class="demo-dot" style="background:#ff8844"></span> <strong style="color:#ff8844">AMMWithdraw</strong> — Removes liquidity from a pool.</div><div><span class="demo-dot" style="background:#88aaff"></span> <strong style="color:#88aaff">AMMVote</strong> — Votes on trading fees.</div><br>XRPL's AMM is <strong>built into the protocol</strong>.` },
  { id: "city-security", section: "CITY VIEW", title: "🛡 Security & Governance",
    body: `<div><span class="demo-dot" style="background:#6688ff"></span> <strong style="color:#6688ff">SetRegularKey</strong> — Assigns a secondary signing key.</div><div><span class="demo-dot" style="background:#4466cc"></span> <strong style="color:#4466cc">SignerListSet</strong> — Configures multi-signature.</div><div><span class="demo-dot" style="background:#44aaff"></span> <strong style="color:#44aaff">DepositPreauth</strong> — Pre-authorizes a sender.</div><div><span class="demo-dot" style="background:#ff0044"></span> <strong style="color:#ff0044">Clawback</strong> — Issuer recalls tokens.</div><div><span class="demo-dot" style="background:#ddff00"></span> <strong style="color:#ddff00">URITokenMint</strong> — Mints a URI-based token.</div><br>These ensure <strong>security and compliance</strong> at the protocol level.` },
  { id: "city-scatter", section: "CITY VIEW", title: "⬡ Scatter Graph",
    body: `The <strong>Scatter Graph</strong> panel shows the <strong>distribution</strong> of every transaction in the ledger.<br><br><strong>Y-axis</strong> = amount (logarithmic scale)<br><strong>X-axis</strong> = transaction index<br><br><strong>Circles ●</strong> = transactions with a real amount.<br><strong>Diamonds ◆</strong> = "fee-only" transactions.<br><br><strong>Hover</strong> over a dot to see its details.` },
  { id: "city-stats", section: "CITY VIEW", title: "📊 TX Stats",
    body: `The <strong>TX Stats</strong> panel shows a <strong>bar chart</strong> of each transaction type in the current ledger.<br><br>For each type, you see:<br><strong>•</strong> Number of transactions (count)<br><strong>•</strong> Total amount in XRP<br><strong>•</strong> A <span style="font-size:8px;background:rgba(255,170,0,0.15);color:var(--amber);padding:1px 5px;border-radius:2px;">FEE</span> tag for fee-only types` },
  { id: "city-filters", section: "CITY VIEW", title: "⚙ City Filters",
    body: `The <strong>Filters</strong> panel lets you refine what's visible:<br><br><strong>• Transaction Types:</strong> Toggle individual types on/off.<br><strong>• Amount Range:</strong> Set min/max XRP to filter buildings.<br><br>The <span style="color:var(--cyan)">[all] / [none]</span> toggle quickly selects or deselects every type.` },
  { id: "exit-city", section: "CITY VIEW", title: "Back to the Globe",
    body: `You've explored a full ledger from the inside!<br><br>Normally, you'd press <strong>"← Back to Globe"</strong> to return to the planet view.<br><br><em>Press <strong>→</strong> to exit the city and return to the globe…</em>`,
    closeCity: true },
  { id: "globe-filters", section: "CONTROLS", title: "⚙ Globe Filters",
    body: `The <strong>⚙ Filters</strong> button opens a panel where you can:<br><br><strong>• Switch network:</strong> Mainnet (live), Testnet or Devnet.<br><strong>• Filter transaction types:</strong> Only matching arcs and blocks will appear.<br><strong>• Filter by currency:</strong> Show only XRP, USD, EUR, etc.<br><br>Active filters appear as colored <strong>tags</strong> below the status panel.`,
    highlightEls: ["filter-btn"] },
  { id: "globe-history", section: "CONTROLS", title: "📜 Ledger History",
    body: `The <strong>History</strong> button opens a full-screen modal with searchable ledger history.<br><br><strong>•</strong> Search by <strong>ledger number</strong> (e.g. 92000000)<br><strong>•</strong> Search by <strong>date</strong> (e.g. 2025-01-15)<br><strong>•</strong> <strong>Scroll</strong> to load more ledgers in both directions.<br><strong>•</strong> <strong>Click</strong> a ledger card to expand and see all transactions.`,
    highlightEls: ["history-btn"] },
  { id: "globe-pause", section: "CONTROLS", title: "⏸ Pause & Inspect",
    body: `Press <kbd>Space</kbd> or the <strong>⏸</strong> button to <strong>pause</strong> everything.<br><br>While paused:<br><strong>•</strong> Transaction arcs <strong>freeze</strong> — click one to see details.<br><strong>•</strong> Ledger blocks remain clickable — open for City View.<br><br>Press <kbd>Space</kbd> again to resume.`,
    highlightEls: ["pause-btn"] },
  { id: "camera", section: "CONTROLS", title: "🎥 Camera Controls",
    body: `<strong>Mouse / Trackpad:</strong><br><strong>•</strong> <strong>Click + drag</strong> — Orbit around the globe or city<br><strong>•</strong> <strong>Scroll</strong> — Zoom in/out<br><br>When you drag, the camera <strong>unlocks</strong>. A <strong>"Re-lock Camera"</strong> button appears so you can snap back to auto-follow.<br><br><strong>Keyboard:</strong><br><strong>•</strong> <kbd>Space</kbd> — Pause / Resume<br><strong>•</strong> <kbd>Escape</kbd> — Exit City View or close tutorial` },
  { id: "finish", section: "READY!", title: "You're Ready to Explore!",
    body: `You now understand the XRPL and this visualizer!<br><br><strong>Quick recap:</strong><br>🌍 Globe = live XRPL blockchain<br>⚡ Arcs = real-time transactions<br>🧊 Cubes = Ledger blocks (click to inspect)<br>🏙 City View = detailed 3D exploration of a block<br>⚙ Filters, History & Pause = full control<br><br>Press <strong>"Finish"</strong> to start exploring on your own!`,
    isLast: true, unpause: true },
];

export default function DemoOverlay() {
  const [active, setActive] = useState(false);
  const [step, setStep] = useState(0);
  const setPaused = useStore((s) => s.setPaused);
  const setCityBlock = useStore((s) => s.setCityBlock);
  const setCityActive = useStore((s) => s.setCityActive);
  const inCityRef = useRef(false);

  const current = DEMO_STEPS[step];
  const total = DEMO_STEPS.length;

  const cleanupHighlights = useCallback(() => {
    document.querySelectorAll(".demo-highlight").forEach((el) => {
      el.classList.remove("demo-highlight");
      (el as HTMLElement).style.removeProperty("pointer-events");
    });
  }, []);

  const applyStep = useCallback((s: DemoStep) => {
    cleanupHighlights();
    if (s.pause) setPaused(true);
    if (s.unpause) setPaused(false);
    if (s.openCity && !inCityRef.current) {
      inCityRef.current = true;
      setCityBlock(buildFakeBlock());
      setCityActive(true);
    }
    if (s.closeCity && inCityRef.current) {
      inCityRef.current = false;
      setCityActive(false);
      setCityBlock(null);
    }
    if (s.highlightEls) {
      s.highlightEls.forEach((id) => {
        const el = document.getElementById(id);
        if (el) {
          el.classList.add("demo-highlight");
          el.style.pointerEvents = "none";
        }
      });
    }
  }, [setPaused, setCityBlock, setCityActive, cleanupHighlights]);

  const exit = useCallback(() => {
    cleanupHighlights();
    if (inCityRef.current) {
      inCityRef.current = false;
      setCityActive(false);
      setCityBlock(null);
    }
    setPaused(false);
    setActive(false);
    setStep(0);
  }, [setPaused, setCityBlock, setCityActive, cleanupHighlights]);

  const prev = useCallback(() => {
    if (step <= 0) return;
    cleanupHighlights();
    const newStep = step - 1;
    setStep(newStep);
    // If going back into city section and city is closed, reopen
    const cityStepIds = new Set(["city-overview","city-payment","city-offers","city-trust","city-nft","city-escrow","city-checks","city-amm","city-security","city-scatter","city-stats","city-filters","exit-city"]);
    if (cityStepIds.has(DEMO_STEPS[newStep].id) && !inCityRef.current) {
      inCityRef.current = true;
      setCityBlock(buildFakeBlock());
      setCityActive(true);
    }
    applyStep(DEMO_STEPS[newStep]);
  }, [step, applyStep, setCityBlock, setCityActive, cleanupHighlights]);

  const next = useCallback(() => {
    if (step >= total - 1) { exit(); return; }
    cleanupHighlights();
    const newStep = step + 1;
    setStep(newStep);
    applyStep(DEMO_STEPS[newStep]);
  }, [step, total, exit, applyStep, cleanupHighlights]);

  // Keyboard navigation
  useEffect(() => {
    if (!active) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); next(); }
      if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); prev(); }
      if (e.key === "Escape") { e.preventDefault(); exit(); }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, next, prev, exit]);

  // Apply first step when opening
  useEffect(() => {
    if (active) applyStep(DEMO_STEPS[0]);
  }, [active, applyStep]);

  /* Wire the demo-btn click */
  useEffect(() => {
    const btn = document.getElementById("demo-btn");
    if (!btn) return;
    const handler = () => { setActive(true); setStep(0); };
    btn.addEventListener("click", handler);
    return () => btn.removeEventListener("click", handler);
  }, []);

  if (!active) return <div id="demo-overlay" />;

  return (
    <div id="demo-overlay" className="active">
      <div id="demo-card">
        <div id="demo-progress">
          <div id="demo-progress-fill" style={{ width: `${((step + 1) / total) * 100}%` }} />
        </div>
        <div id="demo-header">
          <span id="demo-section-tag">{current.section}</span>
          <button id="demo-exit" onClick={exit}>✕ Quit</button>
        </div>
        <div id="demo-content">
          <h2 id="demo-title">{current.title}</h2>
          <div id="demo-body" dangerouslySetInnerHTML={{ __html: current.body }} />
        </div>
        <div id="demo-footer">
          <span id="demo-counter">{step + 1} / {total}</span>
          <div id="demo-nav">
            <button
              className="demo-nav-btn"
              id="demo-prev"
              onClick={prev}
              disabled={step === 0}
              style={step === 0 ? { opacity: 0.3 } : undefined}
            >
              ←
            </button>
            <button className="demo-nav-btn" id="demo-next" onClick={next}>
              {current.isLast ? "Finish ✓" : "→"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
