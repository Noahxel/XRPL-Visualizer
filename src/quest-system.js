/* ═══════════════════════════════════════════════════════════════════════════
   QUEST SYSTEM — 30 Quests to Master XRPL
   Learn everything about the XRP Ledger through interactive challenges.
   ═══════════════════════════════════════════════════════════════════════════ */

/* ── CSS Injection ────────────────────────────────────────────────────── */
const _css = document.createElement("style");
_css.textContent = `
/* ─── Quest Button ─────────────────────────────────────────────────── */
#quest-btn {
  position: fixed;
  bottom: 24px;
  left: 24px;
  z-index: 40;
  background: linear-gradient(135deg, rgba(255,170,0,0.12), rgba(255,215,0,0.10));
  border: 1px solid rgba(255,170,0,0.35);
  color: #FFD700;
  font-family: var(--font);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 2px;
  text-transform: uppercase;
  cursor: pointer;
  backdrop-filter: var(--blur);
  border-radius: var(--radius);
  height: 36px;
  padding: 0 16px;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  transition: all 0.25s ease;
  box-shadow: 0 0 14px rgba(255,170,0,0.1);
  animation: questBtnPulse 3s ease-in-out infinite;
}
#quest-btn:hover {
  background: linear-gradient(135deg, rgba(255,170,0,0.22), rgba(255,215,0,0.18));
  border-color: rgba(255,215,0,0.6);
  box-shadow: 0 0 24px rgba(255,215,0,0.2);
}
#quest-btn.panel-open {
  border-color: rgba(255,215,0,0.7);
  box-shadow: 0 0 30px rgba(255,215,0,0.2);
  animation: none;
}
@keyframes questBtnPulse {
  0%,100% { box-shadow: 0 0 14px rgba(255,170,0,0.1); }
  50% { box-shadow: 0 0 24px rgba(255,215,0,0.25); }
}
#quest-btn .qb-level {
  background: rgba(255,215,0,0.18);
  border-radius: 3px;
  padding: 2px 7px;
  font-size: 10px;
  letter-spacing: 1px;
}

/* ─── Quest Panel ──────────────────────────────────────────────────── */
#quest-panel {
  position: fixed;
  left: 20px;
  bottom: 72px;
  background: rgba(0,5,18,0.94);
  border: 1px solid rgba(255,170,0,0.18);
  border-radius: 6px;
  color: var(--text);
  font-family: var(--font);
  font-size: 12px;
  padding: 0;
  z-index: 41;
  width: 400px;
  max-height: 75vh;
  overflow-y: auto;
  overflow-x: hidden;
  backdrop-filter: blur(20px);
  box-shadow: 0 0 40px rgba(255,170,0,0.06), 0 8px 30px rgba(0,0,0,0.5);
  opacity: 0;
  pointer-events: none;
  transform: translateY(10px);
  transition: opacity 0.25s ease, transform 0.25s ease;
}
#quest-panel.visible {
  opacity: 1;
  pointer-events: all;
  transform: translateY(0);
}
#quest-panel::-webkit-scrollbar { width: 4px; }
#quest-panel::-webkit-scrollbar-track { background: transparent; }
#quest-panel::-webkit-scrollbar-thumb {
  background: rgba(255,170,0,0.2);
  border-radius: 2px;
}

/* Panel header */
.qp-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 18px 10px;
  border-bottom: 1px solid rgba(255,170,0,0.1);
}
.qp-header h3 {
  font-size: 13px;
  font-weight: 700;
  color: #FFD700;
  letter-spacing: 3px;
  text-transform: uppercase;
  margin: 0;
  text-shadow: 0 0 12px rgba(255,215,0,0.3);
}
.qp-close {
  background: none;
  border: none;
  color: rgba(255,170,0,0.35);
  font-size: 18px;
  cursor: pointer;
  font-family: var(--font);
  padding: 2px 4px;
  transition: color 0.15s;
}
.qp-close:hover { color: #FFD700; }

/* Progress bar */
.qp-progress {
  padding: 8px 18px;
  border-bottom: 1px solid rgba(255,170,0,0.06);
}
.qp-progress-label {
  display: flex;
  justify-content: space-between;
  font-size: 10px;
  color: rgba(255,170,0,0.5);
  letter-spacing: 1px;
  margin-bottom: 6px;
}
.qp-progress-bar {
  height: 4px;
  background: rgba(255,170,0,0.08);
  border-radius: 2px;
  overflow: hidden;
}
.qp-progress-fill {
  height: 100%;
  background: linear-gradient(90deg, #FFD700, #FFA500);
  border-radius: 2px;
  transition: width 0.5s ease;
  box-shadow: 0 0 8px rgba(255,215,0,0.3);
}

/* Phase dots */
.qp-dots {
  display: flex;
  gap: 3px;
  padding: 6px 18px;
  flex-wrap: wrap;
}
.qp-dot {
  width: 9px;
  height: 9px;
  border-radius: 2px;
  background: rgba(255,170,0,0.08);
  border: 1px solid rgba(255,170,0,0.12);
  transition: all 0.3s ease;
}
.qp-dot.done {
  background: rgba(255,215,0,0.35);
  border-color: rgba(255,215,0,0.5);
  box-shadow: 0 0 4px rgba(255,215,0,0.2);
}
.qp-dot.current {
  background: rgba(255,215,0,0.2);
  border-color: #FFD700;
  box-shadow: 0 0 8px rgba(255,215,0,0.4);
  animation: dotPulse 1.5s ease-in-out infinite;
}
@keyframes dotPulse {
  0%,100% { box-shadow: 0 0 4px rgba(255,215,0,0.2); }
  50% { box-shadow: 0 0 12px rgba(255,215,0,0.5); }
}

/* Quest card */
.qp-card {
  padding: 16px 18px;
}
.qp-phase-tag {
  display: inline-block;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 2px;
  text-transform: uppercase;
  color: #FFD700;
  background: rgba(255,215,0,0.08);
  border: 1px solid rgba(255,215,0,0.15);
  border-radius: 3px;
  padding: 3px 10px;
  margin-bottom: 10px;
}
.qp-quest-title {
  font-size: 16px;
  font-weight: 700;
  color: var(--cyan);
  letter-spacing: 1.5px;
  margin: 0 0 10px;
  text-shadow: 0 0 10px rgba(0,229,255,0.25);
}
.qp-quest-desc {
  font-size: 12px;
  line-height: 1.7;
  color: rgba(180,212,228,0.65);
  margin-bottom: 14px;
}
.qp-quest-desc strong { color: var(--mint); }
.qp-quest-desc em { color: rgba(0,229,255,0.6); font-style: italic; }

/* Objective */
.qp-objective {
  background: rgba(255,170,0,0.04);
  border: 1px solid rgba(255,170,0,0.1);
  border-radius: 4px;
  padding: 10px 14px;
  margin-bottom: 12px;
}
.qp-objective-label {
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 2px;
  color: rgba(255,170,0,0.5);
  text-transform: uppercase;
  margin-bottom: 6px;
}
.qp-objective-text {
  font-size: 12px;
  color: var(--text);
  line-height: 1.5;
}
.qp-waiting {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: rgba(255,170,0,0.4);
  margin-top: 8px;
}
.qp-waiting::before {
  content: "";
  width: 8px;
  height: 8px;
  border: 2px solid rgba(255,170,0,0.3);
  border-top-color: #FFD700;
  border-radius: 50%;
  animation: waitSpin 1s linear infinite;
}
@keyframes waitSpin { to { transform: rotate(360deg); } }

/* Quiz options */
.qp-question {
  font-size: 13px;
  font-weight: 700;
  color: var(--text);
  margin-bottom: 12px;
  line-height: 1.5;
}
.qp-options {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 12px;
}
.qp-option {
  background: rgba(0,229,255,0.04);
  border: 1px solid rgba(0,229,255,0.12);
  border-radius: 4px;
  padding: 10px 14px;
  font-family: var(--font);
  font-size: 12px;
  color: var(--text);
  cursor: pointer;
  transition: all 0.2s ease;
  text-align: left;
}
.qp-option:hover {
  background: rgba(0,229,255,0.08);
  border-color: rgba(0,229,255,0.3);
}
.qp-option.correct {
  background: rgba(0,255,179,0.12) !important;
  border-color: rgba(0,255,179,0.5) !important;
  color: var(--mint) !important;
  box-shadow: 0 0 14px rgba(0,255,179,0.15);
}
.qp-option.wrong {
  background: rgba(255,68,100,0.08) !important;
  border-color: rgba(255,68,100,0.3) !important;
  color: var(--red) !important;
  animation: optionShake 0.4s ease;
}
@keyframes optionShake {
  0%,100% { transform: translateX(0); }
  20% { transform: translateX(-6px); }
  40% { transform: translateX(6px); }
  60% { transform: translateX(-4px); }
  80% { transform: translateX(4px); }
}
.qp-wrong-msg {
  color: rgba(255,68,100,0.6);
  font-size: 11px;
  margin-top: 4px;
  display: none;
}
.qp-wrong-msg.show { display: block; }

/* Hint */
.qp-hint-toggle {
  background: none;
  border: none;
  color: rgba(255,170,0,0.4);
  font-family: var(--font);
  font-size: 11px;
  cursor: pointer;
  padding: 4px 0;
  transition: color 0.15s;
}
.qp-hint-toggle:hover { color: #FFD700; }
.qp-hint-text {
  font-size: 11px;
  color: rgba(255,170,0,0.5);
  line-height: 1.6;
  margin-top: 6px;
  padding: 8px 12px;
  background: rgba(255,170,0,0.04);
  border-radius: 3px;
  border-left: 2px solid rgba(255,170,0,0.2);
  display: none;
}
.qp-hint-text.show { display: block; }

/* All complete */
.qp-complete {
  padding: 30px 18px;
  text-align: center;
}
.qp-complete-icon {
  font-size: 48px;
  display: block;
  margin-bottom: 12px;
}
.qp-complete h3 {
  font-size: 18px;
  color: #FFD700;
  letter-spacing: 2px;
  margin: 0 0 8px;
  text-shadow: 0 0 20px rgba(255,215,0,0.3);
}
.qp-complete p {
  font-size: 12px;
  color: rgba(180,212,228,0.5);
  line-height: 1.6;
}
.qp-reset-btn {
  margin-top: 16px;
  background: rgba(255,68,100,0.06);
  border: 1px solid rgba(255,68,100,0.2);
  color: rgba(255,68,100,0.5);
  font-family: var(--font);
  font-size: 10px;
  letter-spacing: 1px;
  text-transform: uppercase;
  cursor: pointer;
  border-radius: 3px;
  padding: 6px 14px;
  transition: all 0.2s ease;
}
.qp-reset-btn:hover {
  color: var(--red);
  border-color: rgba(255,68,100,0.4);
  background: rgba(255,68,100,0.1);
}

/* ─── Level Up Overlay ─────────────────────────────────────────────── */
#quest-levelup {
  position: fixed;
  bottom: 80px;
  right: 24px;
  z-index: 300;
  width: 320px;
  pointer-events: none;
  animation: levelupFade 2.8s ease forwards;
}
@keyframes levelupFade {
  0% { opacity: 0; transform: translateY(20px) scale(0.9); }
  6% { opacity: 1; transform: translateY(0) scale(1); }
  75% { opacity: 1; transform: translateY(0) scale(1); }
  100% { opacity: 0; transform: translateY(-10px) scale(0.95); }
}
#quest-levelup canvas {
  position: absolute;
  inset: -40px;
  width: calc(100% + 80px);
  height: calc(100% + 80px);
  pointer-events: none;
}
.lu-card {
  position: relative;
  z-index: 1;
  background: rgba(0,5,18,0.95);
  border: 1px solid rgba(255,215,0,0.4);
  border-radius: 6px;
  padding: 16px 20px;
  backdrop-filter: blur(20px);
  box-shadow: 0 0 30px rgba(255,215,0,0.15), 0 4px 20px rgba(0,0,0,0.4);
  font-family: var(--font);
  text-align: center;
}
.lu-card-top {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 8px;
}
.lu-level {
  font-size: 32px;
  font-weight: 700;
  color: #FFD700;
  text-shadow: 0 0 20px rgba(255,215,0,0.5);
  line-height: 1;
  animation: luLevelPop 0.6s cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
  opacity: 0;
}
@keyframes luLevelPop {
  0% { transform: scale(0.3); opacity: 0; }
  100% { transform: scale(1); opacity: 1; }
}
.lu-card-info {
  text-align: left;
  flex: 1;
  min-width: 0;
}
.lu-label {
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 4px;
  text-transform: uppercase;
  color: #FFD700;
  opacity: 0;
  animation: luTextIn 0.4s ease 0.2s forwards;
}
@keyframes luTextIn {
  from { transform: translateY(4px); opacity: 0; }
  to   { transform: translateY(0); opacity: 1; }
}
.lu-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--cyan);
  letter-spacing: 1px;
  margin-top: 2px;
  opacity: 0;
  animation: luTextIn 0.4s ease 0.35s forwards;
  text-shadow: 0 0 10px rgba(0,229,255,0.25);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.lu-reward {
  font-size: 11px;
  color: rgba(180,212,228,0.55);
  line-height: 1.55;
  margin-top: 6px;
  opacity: 0;
  animation: luTextIn 0.4s ease 0.5s forwards;
}

/* ─── Quest Toast (for action quest completion) ────────────────────── */
.quest-toast {
  position: fixed;
  top: 45%;
  left: 50%;
  transform: translate(-50%, -50%);
  background: rgba(0,5,18,0.95);
  border: 1px solid rgba(255,215,0,0.4);
  border-radius: 6px;
  padding: 14px 28px;
  font-family: var(--font);
  font-size: 14px;
  font-weight: 700;
  color: #FFD700;
  letter-spacing: 2px;
  z-index: 280;
  text-shadow: 0 0 10px rgba(255,215,0,0.3);
  box-shadow: 0 0 30px rgba(255,215,0,0.15);
  pointer-events: none;
  animation: toastIn 0.5s ease forwards, toastOut 0.4s ease 1.2s forwards;
}
@keyframes toastIn {
  from { transform: translate(-50%, -50%) scale(0.7); opacity: 0; }
  to   { transform: translate(-50%, -50%) scale(1); opacity: 1; }
}
@keyframes toastOut {
  to { transform: translate(-50%, -60%) scale(0.9); opacity: 0; }
}

/* ─── Quest Mobile Responsive ──────────────────────────────────────── */
@media (max-width: 768px) {
  #quest-panel { width: min(380px, 92vw); left: 50%; transform: translateX(-50%) translateY(10px); }
  #quest-panel.visible { transform: translateX(-50%) translateY(0); }
  #quest-levelup { width: 280px; right: 50%; transform: translateX(50%); }
  .quest-toast { font-size: 12px; padding: 10px 20px; }
}
@media (max-width: 480px) {
  #quest-btn { font-size: 9px; height: 28px; padding: 0 8px; letter-spacing: 1px; left: 8px; bottom: 42px; }
  #quest-btn .qb-level { font-size: 8px; padding: 1px 4px; }
  #quest-panel { width: 94vw; left: 3vw; bottom: 76px; max-height: 55vh; font-size: 11px; transform: translateY(10px); }
  #quest-panel.visible { transform: translateY(0); }
  .qp-header { padding: 10px 14px 8px; }
  .qp-header h3 { font-size: 11px; letter-spacing: 2px; }
  .qp-card { padding: 12px 14px; }
  .qp-quest-title { font-size: 14px; }
  .qp-quest-desc { font-size: 11px; }
  .qp-option { padding: 8px 10px; font-size: 11px; }
  .qp-question { font-size: 12px; }
  #quest-levelup { width: 260px; bottom: 70px; }
  .lu-level { font-size: 26px; }
  .lu-title { font-size: 12px; }
  .lu-card { padding: 12px 14px; }
  .quest-toast { font-size: 11px; padding: 8px 16px; letter-spacing: 1.5px; }
}
`;
document.head.appendChild(_css);

/* ── Phase & Quest Definitions ────────────────────────────────────── */
const PHASES = [
  { name: "Getting Started", icon: "🚀" },
  { name: "Navigation",      icon: "🧭" },
  { name: "Speed & Efficiency", icon: "⚡" },
  { name: "Architecture",    icon: "🏛️" },
  { name: "TX Exploration",   icon: "🔍" },
  { name: "Mastery",         icon: "🎓" },
];

const QUESTS = [
  /* ── Phase 1: Getting Started (0-4) ────────────────────────── */
  {
    title: "First Contact",
    phase: 0,
    type: "action",
    event: "globe-drag",
    desc: "The XRPL Visualizer renders the <strong>XRP Ledger</strong> as a real-time 3D globe. Transactions fly across it as glowing laser arcs. The blockchain ring around Earth's equator records every closed ledger.",
    objective: "Click and drag on the globe to rotate your view.",
    hint: "Click anywhere on the 3D canvas and drag your mouse. You can also scroll to zoom.",
    reward: "You've discovered orbital control! The entire XRPL is at your fingertips.",
  },
  {
    title: "Live Wire",
    phase: 0,
    type: "quiz",
    desc: "Every few seconds, real transactions are broadcast across the XRP Ledger. Each one fires as a colorful <strong>laser arc</strong> from Earth's surface to the blockchain ring. Different colors represent different transaction types — Payments, DEX trades, NFT mints, and more.",
    question: "What do the colored laser arcs shooting from the globe represent?",
    options: ["Weather patterns", "Real XRP Ledger transactions", "Random visual effects", "Network latency pings"],
    answer: 1,
    hint: "Watch the globe — those streaks of light are not decorative. Each one corresponds to something happening on the real XRPL.",
    reward: "Every laser is a real transaction! You're watching live blockchain activity.",
  },
  {
    title: "Heartbeat",
    phase: 0,
    type: "quiz",
    desc: "The XRPL closes a new <strong>ledger</strong> every 3–5 seconds. When it does, the blockchain ring's head advances and all pending transactions are sealed into a block. Watch the <strong>LEDGER #</strong> counter in the top-right — it ticks up with every new ledger.",
    question: "What happens when the XRPL closes a new ledger?",
    options: ["Old transactions are deleted", "Pending transactions are sealed into a new block", "The network restarts", "Validators are rewarded with XRP"],
    answer: 1,
    hint: "Think about what a 'ledger close' means — it's the moment pending transactions become permanent.",
    reward: "The heartbeat of the blockchain — every 3-5 seconds, like clockwork.",
  },
  {
    title: "Block Inspector",
    phase: 0,
    type: "action",
    event: "block-click",
    desc: "Ledger blocks appear as <strong>glowing cubes</strong> on the blockchain ring. Each block contains every transaction from one ledger close. You can click them to see what's inside — transaction types, counts, and details.",
    objective: "Click on any ledger block on the ring.",
    hint: "Look for the colored cubes drifting along the equatorial ring. Click one to open its detail panel on the right.",
    reward: "You cracked open a block! Each one is a snapshot of blockchain activity.",
  },
  {
    title: "Deep Dive",
    phase: 0,
    type: "action",
    event: "city-open",
    desc: "City View transforms a ledger block into a <strong>neon cityscape</strong>. Each building is a transaction — taller buildings mean higher-value transfers. You can hover, click, filter, and analyze every transaction visually.",
    objective: "Enter City View from any block's detail panel.",
    hint: "Click a block on the ring, then click the '🏙 ENTER CITY VIEW' button in the panel that appears.",
    reward: "Welcome to the city! Each building is a transaction, height = value.",
  },

  {
    title: "Transaction Rainbow",
    phase: 0,
    type: "quiz",
    desc: "Each laser arc on the globe has a different <strong>color</strong> based on its transaction type. Payments glow green, OfferCreate (DEX trades) are orange, TrustSet is purple, and more. The colors help you instantly identify network activity patterns.",
    question: "Why do the laser arcs on the globe have different colors?",
    options: ["Random visual decoration", "Each color represents a different transaction type", "Colors indicate transaction value", "They change based on network congestion"],
    answer: 1,
    hint: "Open the filter panel — each transaction type has its own color.",
    reward: "Color-coded transactions! Green for Payments, orange for DEX trades, purple for TrustSet.",
  },

  /* ── Phase 2: Navigation (5-9) ─────────────────────────────── */
  {
    title: "Safe Return",
    phase: 1,
    type: "action",
    event: "city-close",
    desc: "You can always return to the orbital globe view. The transition zooms you back out through the atmosphere. You'll keep your navigation state — blocks explored, filters applied.",
    objective: "Exit City View and return to the globe.",
    hint: "Press Escape or click '← Back to Globe' in the top-left of City View.",
    reward: "You know the way home. Globe and City are always one click apart.",
  },
  {
    title: "Selective Vision",
    phase: 1,
    type: "action",
    event: "filter-change",
    validate: (d) => d && d.activeTypes && d.activeTypes.length === 1 && d.activeTypes[0] === "Payment",
    desc: "XRPL supports <strong>27+ transaction types</strong> — Payments, DEX trades, NFT mints, escrows, and more. Filters let you focus on exactly what you want to see. Only matching transactions will appear as lasers.",
    objective: "Open Filters and enable ONLY Payment transactions.",
    hint: "Click '⚙ Filters' at the bottom-left. Under 'Transaction Types', click '[none]' to uncheck all, then check only 'Payment'.",
    reward: "Laser focus! Now you see only XRP transfers across the globe.",
  },
  {
    title: "Time Machine",
    phase: 1,
    type: "action",
    event: "history-search",
    desc: "The XRPL has been running since 2012 with over <strong>90 million ledgers</strong>. The History browser lets you jump to any moment in blockchain time — search by date or ledger number to explore the past.",
    objective: "Open History and search for a past ledger.",
    hint: "Click 'History' at the bottom-right. Type a date like 2024-01-01 or a ledger number and click Search.",
    reward: "Time traveler! You can now explore any moment in XRPL history.",
  },
  {
    title: "Block Surfer",
    phase: 1,
    type: "action",
    event: "city-nav",
    desc: "In City View, the <strong>◀ ▶ arrows</strong> jump to adjacent ledger blocks. Each block is a different city — different transaction mix, different skyline. Surfing through blocks reveals patterns in blockchain activity.",
    objective: "Navigate to the previous or next block while in City View.",
    hint: "Enter City View on any block, then click the ◀ or ▶ arrow buttons in the top bar.",
    reward: "Block surfer! Each ledger tells a different story in its skyline.",
  },
  {
    title: "Freeze Frame",
    phase: 1,
    type: "action",
    event: "pause",
    desc: "Pausing freezes everything — no new transactions will appear, the ring stops, time stands still. This is useful when you want to <strong>study the current state</strong> without new data arriving.",
    objective: "Pause the visualization.",
    hint: "Press Spacebar or click the ⏸ button at the bottom-right.",
    reward: "Time frozen! Perfect for analysis and screenshots.",
  },

  {
    title: "Account Reserves",
    phase: 1,
    type: "quiz",
    desc: "To prevent spam, every XRPL account must maintain a <strong>base reserve</strong> of XRP. Additionally, each object owned by the account (trust lines, offers, escrows) adds an <strong>owner reserve</strong>. This makes flooding the ledger with empty accounts economically impractical.",
    question: "Why does XRPL require accounts to hold a minimum amount of XRP?",
    options: ["To generate interest for the network", "To prevent spam and resource abuse", "To fund validator rewards", "It's a temporary policy that will be removed"],
    answer: 1,
    hint: "Think about prevention — what would happen if creating accounts was completely free?",
    reward: "Reserves prevent spam! Currently 10 XRP base + 2 XRP per owned object.",
  },
  {
    title: "Validators Unite",
    phase: 1,
    type: "quiz",
    desc: "XRPL validators participate in consensus but <strong>earn no direct rewards</strong>. Unlike miners or stakers, they run for the health of the network. Anyone can run a validator — universities, exchanges, and individuals all contribute.",
    question: "How are XRPL validators compensated for their work?",
    options: ["They earn transaction fees", "They receive newly minted XRP", "They are not directly compensated", "They earn governance tokens"],
    answer: 2,
    hint: "XRPL validators are altruistic participants — they gain reliability and influence, not money.",
    reward: "Validators run for free! They gain trust and network influence, not financial rewards.",
  },

  /* ── Phase 3: Speed & Efficiency (10-14) ────────────────────── */
  {
    title: "Lightning Ledger",
    phase: 2,
    type: "quiz",
    desc: "The XRPL closes new ledgers at incredible speed. Unlike Bitcoin (10 min) or Ethereum (~12 sec), XRPL's <strong>consensus protocol</strong> reaches agreement almost instantly. You can observe this live — watch the ledger counter tick up.",
    question: "How many seconds does the XRPL take to close a new ledger?",
    options: ["1–2 seconds", "3–5 seconds", "10–15 seconds", "~60 seconds"],
    answer: 1,
    hint: "Watch the 'LEDGER #' counter — time the gap between updates.",
    reward: "3-5 seconds! That's 120-200x faster than Bitcoin's 10-minute blocks.",
  },
  {
    title: "Green Machine",
    phase: 2,
    type: "quiz",
    desc: "XRPL doesn't use <strong>energy-hungry mining</strong>. Its validators run on standard servers — no GPU farms, no proof-of-work. This makes each transaction incredibly light on the planet.",
    question: "Approximately how much energy (kWh) does a single XRP transaction consume?",
    options: ["0.0079 kWh", "0.5 kWh", "7 kWh", "707 kWh"],
    answer: 0,
    hint: "XRPL is one of the most energy-efficient blockchains. Think tiny — less than a lightbulb for a second.",
    reward: "0.0079 kWh — less than charging your phone for 30 seconds!",
  },
  {
    title: "Power Gap",
    phase: 2,
    type: "quiz",
    desc: "Bitcoin's proof-of-work consumes <strong>~707 kWh per transaction</strong> — enough to power a US household for 24 days. XRPL's consensus needs just 0.0079 kWh. The difference is staggering.",
    question: "One Bitcoin transaction uses ~707 kWh. How many XRP transactions could that same energy power?",
    options: ["~100", "~1,000", "~10,000", "~89,000"],
    answer: 3,
    hint: "Divide 707 by 0.0079. The result might surprise you.",
    reward: "~89,000 XRP transactions for the energy cost of ONE Bitcoin transaction!",
  },
  {
    title: "Maximum Speed",
    phase: 2,
    type: "quiz",
    desc: "Throughput is measured in <strong>transactions per second (TPS)</strong>. Bitcoin manages ~7 TPS, Ethereum ~30 TPS. XRPL was designed for high-frequency financial operations from the start.",
    question: "What is XRPL's maximum transaction throughput?",
    options: ["7 TPS", "100 TPS", "1,500 TPS", "100,000 TPS"],
    answer: 2,
    hint: "Think about XRPL closing ledgers every 3-5 seconds with hundreds of transactions each.",
    reward: "1,500 TPS — more than 200x Bitcoin's capacity!",
  },
  {
    title: "Instant Finality",
    phase: 2,
    type: "quiz",
    desc: "Traditional bank wires take <strong>3-5 business days</strong> for settlement. Even 'fast' crypto like Bitcoin needs ~60 minutes for confidence. XRPL transactions are <strong>final</strong> once the ledger closes — no rollbacks, no wait.",
    question: "How long does final settlement take on XRPL?",
    options: ["3–5 seconds", "1–2 minutes", "10 minutes", "1 hour"],
    answer: 0,
    hint: "Same speed as the ledger close time — once it's in a ledger, it's done.",
    reward: "3-5 seconds to final settlement. Banks take 3-5 DAYS for the same thing.",
  },

  /* ── Phase 4: Architecture (15-19) ──────────────────────────── */
  {
    title: "Micro Fees",
    phase: 3,
    type: "quiz",
    desc: "XRPL transaction fees are measured in <strong>drops</strong> (1 drop = 0.000001 XRP). The base fee is just 10 drops — fractions of a cent. And fees aren't paid to anyone — they're permanently <strong>burned</strong>.",
    question: "What is the standard minimum transaction fee on XRPL?",
    options: ["Free (0 XRP)", "0.00001 XRP (10 drops)", "0.01 XRP", "1 XRP"],
    answer: 1,
    hint: "Check the Fee field when clicking on any transaction laser on the globe.",
    reward: "10 drops = 0.00001 XRP. At $2/XRP that's $0.00002 per transaction!",
  },
  {
    title: "Consensus Engine",
    phase: 3,
    type: "quiz",
    desc: "Instead of wasting energy on mining, XRPL uses a <strong>Federated Byzantine Agreement</strong>. Each validator maintains a list of trusted validators (UNL). When enough of them agree on a ledger version, it's confirmed — fast and final.",
    question: "What consensus mechanism does XRPL use?",
    options: ["Proof of Work", "Proof of Stake", "Federated Byzantine Agreement", "Delegated Proof of Stake"],
    answer: 2,
    hint: "It's not mining (PoW) and not staking (PoS). Think 'federation' and 'Byzantine fault tolerance'.",
    reward: "Federated Byzantine Agreement — no mining, no staking, just trusted consensus.",
  },
  {
    title: "Genesis Supply",
    phase: 3,
    type: "quiz",
    desc: "At the very first XRPL ledger, all XRP that will <strong>ever exist</strong> was created. No mining, no inflation, no new tokens. Some are held by Ripple in cryptographic escrow, released monthly. Burned fees slowly reduce the total supply.",
    question: "How many XRP were created at the genesis ledger?",
    options: ["21 million", "1 billion", "100 billion", "Unlimited"],
    answer: 2,
    hint: "It's a round number in the billions — much larger than Bitcoin's 21 million.",
    reward: "100 billion XRP — all created at launch, slowly decreasing as fees are burned.",
  },
  {
    title: "Super Majority",
    phase: 3,
    type: "quiz",
    desc: "For a ledger to be validated, validators on each node's UNL must reach <strong>supermajority agreement</strong>. This threshold is high enough to prevent attacks but allows some validators to be temporarily offline.",
    question: "What percentage of UNL validators must agree for a ledger to be validated?",
    options: ["51%", "66%", "80%", "100%"],
    answer: 2,
    hint: "Higher than a simple majority, lower than unanimity. Think 4 out of 5.",
    reward: "80% supermajority — strong enough to resist attacks, flexible enough for uptime.",
  },
  {
    title: "Burn Notice",
    phase: 3,
    type: "quiz",
    desc: "On most blockchains, fees go to miners or validators. XRPL is different — transaction fees are <strong>permanently destroyed</strong>. No one profits from fees. This makes XRP slightly <strong>deflationary</strong> over time.",
    question: "What happens to transaction fees on XRPL?",
    options: ["Paid to validators", "Returned to sender after confirmation", "Permanently burned (destroyed)", "Pooled for network maintenance"],
    answer: 2,
    hint: "The fees don't go to anyone. They simply cease to exist.",
    reward: "Burned forever! Starting from 100 billion XRP, the supply only shrinks.",
  },

  /* ── Phase 5: TX Exploration (20-24) ────────────────────────── */
  {
    title: "Payment Tracker",
    phase: 4,
    type: "find",
    findType: "Payment",
    desc: "<strong>Payment</strong> is the most common XRPL transaction type. It's used to send XRP between accounts or deliver issued currencies. In City View, Payment buildings are the backbone of most cityscapes.",
    objective: "Find and click on a Payment transaction in City View.",
    hint: "Enter City View on any block. Hover over buildings — they show the type. Click a green one (Payment) for full details.",
    reward: "Payments are the heartbeat of XRPL — simple value transfer, done in seconds.",
  },
  {
    title: "Trust Line Scout",
    phase: 4,
    type: "find",
    findType: "TrustSet",
    desc: "<strong>TrustSet</strong> creates a trust line — explicit permission to hold a currency issued by another account. Without a trust line, you can't receive non-XRP tokens. This opt-in model gives users complete control over what they hold.",
    objective: "Find and click on a TrustSet transaction in City View.",
    hint: "TrustSet transactions may be less common. Try navigating through several blocks using ◀ ▶ arrows until you find one.",
    reward: "Trust lines are the foundation of XRPL's multi-currency system!",
  },
  {
    title: "DEX Explorer",
    phase: 4,
    type: "find",
    findType: "OfferCreate",
    desc: "XRPL has a <strong>built-in decentralized exchange</strong> (DEX) at the protocol level. OfferCreate places a trade order — no CEX, no intermediary, no counterparty risk. Orders match automatically and settle atomically.",
    objective: "Find and click on an OfferCreate transaction in City View.",
    hint: "OfferCreate is quite common on mainnet. Navigate blocks and look for this type in the buildings.",
    reward: "The XRPL DEX — trustless trading built into the blockchain itself!",
  },
  {
    title: "Block Whale",
    phase: 4,
    type: "action",
    event: "city-block-loaded",
    validate: (d) => d && d.txCount >= 30,
    desc: "Blockchain activity varies over time. Some ledgers are quiet, others are packed with transactions. Busy blocks create <strong>dense city skylines</strong> with many buildings. Finding a busy block reveals how active the network can be.",
    objective: "Find a ledger block with 30 or more transactions.",
    hint: "Navigate blocks with ◀ ▶ in City View. The block info shows the transaction count. Recent mainnet blocks are often busy.",
    reward: "Block whale! Busy blocks show XRPL handling high throughput effortlessly.",
  },
  {
    title: "The Merchant",
    phase: 4,
    type: "quiz",
    desc: "Imagine a merchant in Japan needs to pay a supplier in Brazil <strong>instantly</strong>. Traditional banking would take days and charge heavy fees. XRPL's DEX can auto-bridge through XRP — JPY → XRP → BRL in 3-5 seconds.",
    question: "Which XRPL feature enables instant cross-currency payments?",
    options: ["Escrow", "Cross-currency payments via the DEX", "NFT Trading", "Payment Channels"],
    answer: 1,
    hint: "The built-in exchange can automatically convert currencies through XRP as a bridge.",
    reward: "XRPL's DEX enables trustless cross-currency payments in seconds!",
  },

  {
    title: "Bridge Currency",
    phase: 4,
    type: "quiz",
    desc: "XRP serves as a <strong>bridge currency</strong> on the DEX. When no direct market exists between two tokens (e.g., USD → EUR), the DEX can auto-route through XRP: USD → XRP → EUR. This creates instant liquidity for every possible token pair.",
    question: "How does XRP act as a bridge currency on the built-in DEX?",
    options: ["It replaces both currencies in the trade", "It auto-routes trades through XRP when no direct pair exists", "It provides insurance for failed trades", "It locks both currencies in escrow first"],
    answer: 1,
    hint: "Think of XRP as the universal connector — any currency can reach any other through it.",
    reward: "XRP bridges ANY currency pair! USD→XRP→EUR in seconds, no intermediary.",
  },
  {
    title: "Ledger Objects",
    phase: 4,
    type: "quiz",
    desc: "The XRPL state tree stores various <strong>ledger objects</strong>: AccountRoot (accounts), RippleState (trust lines), Offer (DEX orders), Escrow, PayChannel, NFTokenPage, and more. Each object occupies space and requires an owner reserve.",
    question: "What is stored in the XRPL's state tree alongside account balances?",
    options: ["Only XRP balances", "Smart contract bytecode", "Trust lines, DEX offers, escrows, NFTs, and more", "Transaction history only"],
    answer: 2,
    hint: "The state tree holds everything that currently exists on the ledger, not just balances.",
    reward: "The state tree holds ALL ledger objects — accounts, trust lines, offers, escrows, NFTs!",
  },

  /* ── Phase 6: Mastery (25-29) ───────────────────────────────── */
  {
    title: "Escrow Expert",
    phase: 5,
    type: "quiz",
    desc: "XRPL <strong>Escrow</strong> locks XRP until conditions are met — a specific time, a crypto-condition, or both. Ripple uses escrow to release XRP from their holdings monthly, ensuring predictable supply.",
    question: "What XRPL feature locks XRP until a specific date or cryptographic condition is met?",
    options: ["Payment Channel", "Escrow", "Trust Line", "Offer"],
    answer: 1,
    hint: "Think of it as a time-locked safe built into the blockchain.",
    reward: "Escrow — programmable money locks at the protocol level!",
  },
  {
    title: "Token Economics",
    phase: 5,
    type: "quiz",
    desc: "A startup wants to issue a loyalty token on XRPL. Before any user can <strong>hold</strong> these tokens, they need explicit permission. This <strong>opt-in mechanism</strong> prevents spam and gives users sovereign control.",
    question: "What must users create before they can hold an issued token on XRPL?",
    options: ["A new XRPL account", "A Trust Line (TrustSet)", "An Escrow contract", "A Payment Channel"],
    answer: 1,
    hint: "Users must explicitly agree to hold a specific issuer's tokens.",
    reward: "Trust Lines = consent-based tokenomics. No unwanted tokens in your wallet!",
  },
  {
    title: "Protocol Evolution",
    phase: 5,
    type: "quiz",
    desc: "XRPL evolves through an <strong>amendment system</strong>. Proposed changes are voted on by validators. If enough support is sustained, the amendment activates automatically — no hard fork, no chain split, no drama.",
    question: "How are protocol upgrades approved on XRPL?",
    options: ["Core team decides unilaterally", "80% of validators for 2 continuous weeks", "Token holder popular vote", "Hard fork and community chooses"],
    answer: 1,
    hint: "Same percentage as consensus, but sustained over a longer period.",
    reward: "80% for 2 weeks — decentralized governance without the chaos of hard forks!",
  },
  {
    title: "Digital Art",
    phase: 5,
    type: "quiz",
    desc: "An artist wants to sell digital art on XRPL with a <strong>5% royalty on every resale</strong>. XRPL NFTs enforce royalties at the protocol level — they can't be bypassed by marketplaces or smart contract tricks.",
    question: "Which transaction creates an NFT on XRPL?",
    options: ["NFTokenMint", "NFTokenCreateOffer", "Payment", "TrustSet"],
    answer: 0,
    hint: "Minting creates the token. The other NFT transactions are for trading it.",
    reward: "NFTokenMint — protocol-enforced royalties that actually work!",
  },
  {
    title: "XRPL Master",
    phase: 5,
    type: "quiz",
    desc: "You've journeyed through 34 quests. You've explored the globe, dove into cities, learned about consensus, fees, energy efficiency, DEX trading, escrows, NFTs, and governance. <strong>One final question stands between you and mastery.</strong>",
    question: "Which of these statements about XRPL is TRUE?",
    options: [
      "XRP is mined using proof-of-work",
      "Ledger closes in 3–5 seconds with 80% consensus",
      "Transaction fees are paid to validators as rewards",
      "The total XRP supply increases over time",
    ],
    answer: 1,
    hint: "Think about everything you've learned. Only one fact is correct.",
    reward: "🏆 XRPL MASTER! You've completed all 30 quests and truly understand the XRP Ledger!",
  },
];

/* ── State ────────────────────────────────────────────────────────── */
const STORAGE_KEY = "xrpl-quest-v1";
let _idx = 0;        // current quest index
let _done = [];      // array of booleans, length 30
let _panelOpen = false;
let _completing = false;  // prevents double-completion
let _apiRef = null;  // injected api module reference

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ idx: _idx, done: _done }));
  } catch (_) { /* localStorage unavailable */ }
  // Sync the just-completed quest to backend if logged in
  if (_apiRef?.isLoggedIn && _idx > 0) {
    _apiRef.markQuestComplete(_idx - 1).catch(() => {});
  }
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const data = JSON.parse(raw);
      if (Array.isArray(data.done)) {
        _done = data.done;
        _idx = typeof data.idx === "number" ? data.idx : 0;
      }
    }
  } catch (_) { /* ignore */ }
  // Ensure proper length
  while (_done.length < QUESTS.length) _done.push(false);
  // Advance idx to first incomplete quest
  while (_idx < QUESTS.length && _done[_idx]) _idx++;
}

function resetProgress() {
  _idx = 0;
  _done = QUESTS.map(() => false);
  _completing = false;
  save();
  render();
}

/* ── DOM Elements ─────────────────────────────────────────────────── */
let _btn, _panel;

function createDOM() {
  // Quest button
  _btn = document.createElement("button");
  _btn.id = "quest-btn";
  _btn.className = "globe-ui-hidden";
  _btn.innerHTML = `🏆 Quests <span class="qb-level">LV ${_idx + 1}</span>`;
  _btn.addEventListener("click", togglePanel);
  document.body.appendChild(_btn);

  // Quest panel
  _panel = document.createElement("div");
  _panel.id = "quest-panel";
  document.body.appendChild(_panel);
}

function togglePanel() {
  _panelOpen = !_panelOpen;
  _panel.classList.toggle("visible", _panelOpen);
  _btn.classList.toggle("panel-open", _panelOpen);
  if (_panelOpen) render();
}

/* ── Rendering ────────────────────────────────────────────────────── */
function render() {
  const doneCount = _done.filter(Boolean).length;
  const allDone = _idx >= QUESTS.length;

  // Update button label
  if (allDone) {
    _btn.innerHTML = `🏆 Complete! <span class="qb-level">30/30</span>`;
  } else {
    _btn.innerHTML = `🏆 Quests <span class="qb-level">LV ${_idx + 1}</span>`;
  }

  let html = "";

  // Header
  html += `<div class="qp-header">
    <h3>🏆 Quests</h3>
    <button class="qp-close" id="qp-close">&times;</button>
  </div>`;

  // Progress bar
  const pct = Math.round((doneCount / QUESTS.length) * 100);
  html += `<div class="qp-progress">
    <div class="qp-progress-label">
      <span>LEVEL ${Math.min(doneCount + 1, 30)} / 30</span>
      <span>${pct}%</span>
    </div>
    <div class="qp-progress-bar">
      <div class="qp-progress-fill" style="width:${pct}%"></div>
    </div>
  </div>`;

  // Phase dots
  html += `<div class="qp-dots">`;
  for (let i = 0; i < QUESTS.length; i++) {
    const cls = _done[i] ? "done" : (i === _idx ? "current" : "");
    html += `<div class="qp-dot ${cls}" title="Quest ${i + 1}: ${QUESTS[i].title}"></div>`;
  }
  html += `</div>`;

  // Quest card
  if (allDone) {
    html += `<div class="qp-complete">
      <span class="qp-complete-icon">🏆</span>
      <h3>XRPL MASTER</h3>
      <p>Congratulations! You've completed all 30 quests and earned deep knowledge of the XRP Ledger — its speed, efficiency, architecture, and features.</p>
      <button class="qp-reset-btn" id="qp-reset">↺ Reset Progress</button>
    </div>`;
  } else {
    const q = QUESTS[_idx];
    const phase = PHASES[q.phase];

    html += `<div class="qp-card">`;
    html += `<span class="qp-phase-tag">${phase.icon} ${phase.name}</span>`;
    html += `<h2 class="qp-quest-title">${q.title}</h2>`;
    html += `<div class="qp-quest-desc">${q.desc}</div>`;

    if (q.type === "quiz") {
      // Question + options
      html += `<div class="qp-question">❓ ${q.question}</div>`;
      html += `<div class="qp-options">`;
      q.options.forEach((opt, i) => {
        html += `<button class="qp-option" data-opt="${i}">${opt}</button>`;
      });
      html += `</div>`;
      html += `<div class="qp-wrong-msg" id="qp-wrong">✗ Not quite — try again!</div>`;
    } else {
      // Objective for action / find
      const objText = q.type === "find"
        ? `Find and click on a <strong>${q.findType}</strong> transaction in City View.`
        : q.objective;
      html += `<div class="qp-objective">
        <div class="qp-objective-label">🎯 objective</div>
        <div class="qp-objective-text">${objText}</div>
        <div class="qp-waiting">Waiting for completion…</div>
      </div>`;
    }

    // Hint
    html += `<button class="qp-hint-toggle" id="qp-hint-btn">💡 Show Hint</button>`;
    html += `<div class="qp-hint-text" id="qp-hint">${q.hint}</div>`;

    html += `</div>`; // .qp-card
  }

  _panel.innerHTML = html;

  // Wire close button
  const closeBtn = _panel.querySelector("#qp-close");
  if (closeBtn) closeBtn.addEventListener("click", togglePanel);

  // Wire reset button
  const resetBtn = _panel.querySelector("#qp-reset");
  if (resetBtn) resetBtn.addEventListener("click", resetProgress);

  // Wire hint toggle
  const hintBtn = _panel.querySelector("#qp-hint-btn");
  const hintText = _panel.querySelector("#qp-hint");
  if (hintBtn && hintText) {
    hintBtn.addEventListener("click", () => {
      const showing = hintText.classList.toggle("show");
      hintBtn.textContent = showing ? "💡 Hide Hint" : "💡 Show Hint";
    });
  }

  // Wire quiz options
  if (!allDone && QUESTS[_idx].type === "quiz") {
    _panel.querySelectorAll(".qp-option").forEach((btn) => {
      btn.addEventListener("click", () => handleQuizAnswer(parseInt(btn.dataset.opt, 10)));
    });
  }
}

/* ── Quiz Handling ────────────────────────────────────────────────── */
function handleQuizAnswer(optionIdx) {
  if (_completing || _idx >= QUESTS.length) return;
  const q = QUESTS[_idx];
  if (q.type !== "quiz") return;

  const options = _panel.querySelectorAll(".qp-option");
  const wrongMsg = _panel.querySelector("#qp-wrong");

  if (optionIdx === q.answer) {
    // Correct!
    options[optionIdx].classList.add("correct");
    options.forEach((b) => { b.style.pointerEvents = "none"; });
    if (wrongMsg) wrongMsg.classList.remove("show");
    setTimeout(() => completeCurrentQuest(), 600);
  } else {
    // Wrong
    options[optionIdx].classList.add("wrong");
    if (wrongMsg) wrongMsg.classList.add("show");
    setTimeout(() => { options[optionIdx].classList.remove("wrong"); }, 500);
  }
}

/* ── Quest Completion ─────────────────────────────────────────────── */
function completeCurrentQuest() {
  if (_completing || _idx >= QUESTS.length) return;
  _completing = true;

  const questIdx = _idx;
  _done[questIdx] = true;

  // Show toast for action/find quests
  if (QUESTS[questIdx].type !== "quiz") {
    showToast("✓ Objective Complete!");
  }

  // Slight delay then level up
  setTimeout(() => {
    showLevelUp(questIdx);
  }, QUESTS[questIdx].type === "quiz" ? 200 : 800);

  // Advance after animation
  setTimeout(() => {
    _idx = questIdx + 1;
    // Skip any already-done quests (shouldn't happen normally)
    while (_idx < QUESTS.length && _done[_idx]) _idx++;
    _completing = false;
    save();
    render();
  }, 2800);
}

/* ── Toast ─────────────────────────────────────────────────────────── */
function showToast(text) {
  const el = document.createElement("div");
  el.className = "quest-toast";
  el.textContent = text;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2000);
}

/* ── Level Up Animation ───────────────────────────────────────────── */
function showLevelUp(questIdx) {
  const quest = QUESTS[questIdx];
  const level = questIdx + 1;

  const overlay = document.createElement("div");
  overlay.id = "quest-levelup";
  overlay.innerHTML = `
    <canvas></canvas>
    <div class="lu-card">
      <div class="lu-card-top">
        <div class="lu-level">${level}</div>
        <div class="lu-card-info">
          <div class="lu-label">quest complete</div>
          <div class="lu-title">${quest.title}</div>
        </div>
      </div>
      <div class="lu-reward">${quest.reward}</div>
    </div>
  `;
  document.body.appendChild(overlay);

  // Particle canvas
  const canvas = overlay.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  const rect = overlay.getBoundingClientRect();
  canvas.width = rect.width + 80;
  canvas.height = rect.height + 80;
  const cx = canvas.width / 2;
  const cy = canvas.height / 2;

  const particles = [];
  const COLORS = ["#FFD700", "#FFA500", "#00e5ff", "#00ffb3", "#fff"];

  // Burst particles from center
  for (let i = 0; i < 40; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 1 + Math.random() * 4;
    particles.push({
      x: cx, y: cy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 0.5,
      size: 1 + Math.random() * 3,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      alpha: 1,
      gravity: 0.02 + Math.random() * 0.02,
      friction: 0.985,
      shape: Math.random() > 0.5 ? "square" : "circle",
      rotation: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.1,
    });
  }

  let frame = 0;
  function animateParticles() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const p of particles) {
      p.vx *= p.friction;
      p.vy *= p.friction;
      p.vy += p.gravity;
      p.x += p.vx;
      p.y += p.vy;
      p.rotation += p.rotSpeed;
      p.alpha -= 0.008;
      if (p.alpha <= 0) continue;

      ctx.save();
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.fillStyle = p.color;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      if (p.shape === "square") {
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    frame++;
    if (frame < 150) requestAnimationFrame(animateParticles);
  }
  animateParticles();

  setTimeout(() => { if (overlay.parentNode) overlay.remove(); }, 2800);
}

/* ── City Popup Observer (for "find" quests) ──────────────────────── */
const TX_TYPES_TO_FIND = ["Payment", "TrustSet", "OfferCreate", "OfferCancel", "AccountSet",
  "NFTokenMint", "NFTokenBurn", "NFTokenCreateOffer", "NFTokenAcceptOffer",
  "EscrowCreate", "EscrowFinish", "EscrowCancel", "CheckCreate", "CheckCash",
  "AMMCreate", "AMMDeposit", "AMMWithdraw"];

function setupCityObserver() {
  const popup = document.getElementById("city-popup");
  if (!popup) return;

  const observer = new MutationObserver(() => {
    if (_idx >= QUESTS.length || _completing) return;
    const q = QUESTS[_idx];
    if (q.type !== "find") return;

    const text = popup.textContent || "";
    if (text.includes(q.findType)) {
      completeCurrentQuest();
    }
  });

  observer.observe(popup, { childList: true, subtree: true, characterData: true });
}

/* ── Event Handling ───────────────────────────────────────────────── */
export function notifyQuestEvent(type, data) {
  if (_idx >= QUESTS.length || _completing) return;
  const q = QUESTS[_idx];

  // Action quests
  if (q.type === "action" && q.event === type) {
    if (q.validate) {
      if (q.validate(data)) completeCurrentQuest();
    } else {
      completeCurrentQuest();
    }
  }
}

/* ── Initialization ───────────────────────────────────────────────── */
export function initQuestSystem(apiModule) {
  _apiRef = apiModule || null;
  load();
  createDOM();
  render();
  setupCityObserver();

  // If logged in, pull server progress and merge (server wins for completed)
  if (_apiRef?.isLoggedIn) {
    _apiRef.getProgress().then((rows) => {
      rows.forEach(({ quest_index, completed }) => {
        if (completed && quest_index < _done.length) {
          _done[quest_index] = true;
        }
      });
      // Re-compute _idx
      _idx = 0;
      while (_idx < QUESTS.length && _done[_idx]) _idx++;
      save();
      render();
    }).catch(() => {});
  }
}
