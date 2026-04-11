/**
 * Tracks EscrowCreate / EscrowFinish / EscrowCancel on the live stream
 * and displays an interactive timeline panel.
 */
export class EscrowTracker {
  constructor() {
    this.escrows = [];
    this.container = document.getElementById("escrow-timeline");
    this.toggleBtn = document.getElementById("escrow-toggle");
    this.isVisible = false;

    this.toggleBtn.addEventListener("click", () => this.toggle());
  }

  processTransaction(tx) {
    const type = tx.transaction?.TransactionType;

    if (type === "EscrowCreate") {
      this.escrows.push({
        account: tx.transaction.Account,
        destination: tx.transaction.Destination,
        amount: tx.transaction.Amount,
        createTime: Date.now(),
        finishAfter: tx.transaction.FinishAfter,
        cancelAfter: tx.transaction.CancelAfter,
        condition: !!tx.transaction.Condition,
        status: "active",
        txHash: tx.transaction.hash,
        sequence: tx.transaction.Sequence,
      });
      this._render();
    } else if (type === "EscrowFinish") {
      const match = this.escrows.find(
        (e) =>
          e.account === tx.transaction.Owner &&
          e.sequence === tx.transaction.OfferSequence &&
          e.status === "active",
      );
      if (match) {
        match.status = "finished";
        match.finishTime = Date.now();
      } else {
        // Escrow created before we started listening
        this.escrows.push({
          account: tx.transaction.Owner || tx.transaction.Account,
          destination: tx.transaction.Destination || "--",
          amount: tx.transaction.Amount || "--",
          createTime: null,
          status: "finished",
          finishTime: Date.now(),
          txHash: tx.transaction.hash,
          condition: false,
          sequence: tx.transaction.OfferSequence,
        });
      }
      this._render();
    } else if (type === "EscrowCancel") {
      const match = this.escrows.find(
        (e) =>
          e.account === tx.transaction.Owner &&
          e.sequence === tx.transaction.OfferSequence &&
          e.status === "active",
      );
      if (match) {
        match.status = "cancelled";
        match.cancelTime = Date.now();
      } else {
        this.escrows.push({
          account: tx.transaction.Owner || tx.transaction.Account,
          destination: "--",
          amount: "--",
          createTime: null,
          status: "cancelled",
          cancelTime: Date.now(),
          txHash: tx.transaction.hash,
          condition: false,
          sequence: tx.transaction.OfferSequence,
        });
      }
      this._render();
    }
  }

  toggle() {
    this.isVisible = !this.isVisible;
    this.container.classList.toggle("visible", this.isVisible);
    this.toggleBtn.classList.toggle("active", this.isVisible);
    this._render();
  }

  _render() {
    if (!this.isVisible) return;

    const active = this.escrows.filter((e) => e.status === "active");
    const finished = this.escrows.filter((e) => e.status === "finished");
    const cancelled = this.escrows.filter((e) => e.status === "cancelled");

    let html = `<div class="escrow-stats">
      <span class="es-stat es-active">${active.length} Active</span>
      <span class="es-stat es-finished">${finished.length} Finished</span>
      <span class="es-stat es-cancelled">${cancelled.length} Cancelled</span>
    </div>`;

    html += '<div class="escrow-items">';

    for (const esc of this.escrows.slice(-30).reverse()) {
      const amount = this._fmtAmount(esc.amount);
      const shortAcc = esc.account ? esc.account.substring(0, 10) + "…" : "--";
      const shortDest = esc.destination
        ? esc.destination.substring(0, 10) + "…"
        : "--";
      const age = esc.createTime ? this._fmtAge(Date.now() - esc.createTime) : "pre-stream";

      html += `<div class="escrow-item ${esc.status}">
        <div class="es-dot"></div>
        <div class="es-info">
          <div class="es-amount">${amount}</div>
          <div class="es-parties">${shortAcc} → ${shortDest}</div>
          <div class="es-time">${age}${esc.condition ? " • 🔐 Conditional" : " • ⏰ Time-locked"}</div>
        </div>
        <div class="es-label">${esc.status.toUpperCase()}</div>
      </div>`;
    }

    html += "</div>";

    if (!this.escrows.length) {
      html +=
        '<div class="es-empty">Listening for escrow transactions…</div>';
    }

    this.container.innerHTML = html;
  }

  _fmtAmount(amount) {
    if (typeof amount === "string") {
      const xrp = parseInt(amount) / 1_000_000;
      return (
        xrp.toLocaleString(undefined, { maximumFractionDigits: 2 }) + " XRP"
      );
    }
    if (typeof amount === "object" && amount !== null)
      return parseFloat(amount.value).toLocaleString() + " " + amount.currency;
    return "--";
  }

  _fmtAge(ms) {
    if (ms < 60_000) return Math.floor(ms / 1000) + "s ago";
    if (ms < 3_600_000) return Math.floor(ms / 60_000) + "m ago";
    return Math.floor(ms / 3_600_000) + "h ago";
  }
}
