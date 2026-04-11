const WHALE_THRESHOLD_XRP = 100_000; // 100 000 XRP
const TOAST_DURATION = 6000;

/**
 * Monitors incoming transactions for large amounts and displays
 * a dramatic toast notification when a "whale" transaction is detected.
 */
export class WhaleAlerts {
  constructor() {
    this.container = document.getElementById("whale-toasts");
  }

  check(tx) {
    let xrpValue = 0;
    const raw = tx.transaction || {};

    // Check Amount
    if (typeof raw.Amount === "string")
      xrpValue = parseInt(raw.Amount) / 1_000_000;
    else if (typeof raw.Amount === "object")
      xrpValue = Math.abs(parseFloat(raw.Amount?.value) || 0);

    // Check TakerGets / TakerPays for offers
    if (typeof raw.TakerGets === "string")
      xrpValue = Math.max(xrpValue, parseInt(raw.TakerGets) / 1_000_000);
    if (typeof raw.TakerPays === "string")
      xrpValue = Math.max(xrpValue, parseInt(raw.TakerPays) / 1_000_000);

    if (xrpValue >= WHALE_THRESHOLD_XRP) {
      this._showToast({
        type: raw.TransactionType || "Unknown",
        amount: xrpValue,
        account: raw.Account,
        destination: raw.Destination,
        hash: raw.hash,
      });
    }
  }

  _showToast(data) {
    const el = document.createElement("div");
    el.className = "whale-toast";

    const shortAcc = data.account ? data.account.substring(0, 12) + "…" : "";
    const shortDst = data.destination
      ? data.destination.substring(0, 12) + "…"
      : "";

    el.innerHTML = `
      <div class="whale-icon">🐋</div>
      <div class="whale-info">
        <div class="whale-title">WHALE ALERT</div>
        <div class="whale-amount">${data.amount.toLocaleString()} XRP</div>
        <div class="whale-type">${data.type}</div>
        <div class="whale-accounts">${shortAcc}${shortDst ? " → " + shortDst : ""}</div>
      </div>
    `;

    this.container.appendChild(el);
    requestAnimationFrame(() => el.classList.add("visible"));

    setTimeout(() => {
      el.classList.add("fading");
      setTimeout(() => el.remove(), 500);
    }, TOAST_DURATION);
  }
}
